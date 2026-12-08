// IndexedDB helper for Context-Prompter.
// Plain ES module; no bundler or transpiler required.

const DB_NAME = "context-prompter";
const DB_VERSION = 3;
const STORE_NAME = "entries";

// Stores holding items extracted from entries by the AI. Every record has an
// `entryId` pointing at its source entry. Associations between items:
//   subjects/objects -> entityId (the entity they refer to, or null)
//   actions          -> subjectId and objectId (or null)
const ENTITIES_STORE = "entities";
const SUBJECTS_STORE = "subjects";
const OBJECTS_STORE = "objects";
const ACTIONS_STORE = "actions";
const EXTRACTED_STORES = [ENTITIES_STORE, SUBJECTS_STORE, OBJECTS_STORE, ACTIONS_STORE];

// Stores for captured form data. These are keyed by normalized entity type and
// entity name rather than by entity record id, because re-importing an entry
// recreates entity records and must not lose what the user has captured.
//   form-schemas   -> one record per entity type, keyPath `typeKey`
//   entity-details -> one record per entity, keyPath `key` (`typeKey::nameKey`)
const FORM_SCHEMAS_STORE = "form-schemas";
const ENTITY_DETAILS_STORE = "entity-details";
const FALLBACK_TYPE = "other";

let dbPromise = null;

/**
 * Opens (and lazily creates) the database. The connection is cached so
 * repeated calls reuse the same open request.
 * @returns {Promise<IDBDatabase>}
 */
export function openDb() {
  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("IndexedDB is not supported in this browser."));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id", autoIncrement: true });
      }
      for (const name of EXTRACTED_STORES) {
        if (!db.objectStoreNames.contains(name)) {
          const store = db.createObjectStore(name, { keyPath: "id", autoIncrement: true });
          store.createIndex("entryId", "entryId", { unique: false });
        }
      }
      if (!db.objectStoreNames.contains(FORM_SCHEMAS_STORE)) {
        db.createObjectStore(FORM_SCHEMAS_STORE, { keyPath: "typeKey" });
      }
      if (!db.objectStoreNames.contains(ENTITY_DETAILS_STORE)) {
        const store = db.createObjectStore(ENTITY_DETAILS_STORE, { keyPath: "key" });
        store.createIndex("typeKey", "typeKey", { unique: false });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      // If another tab upgrades the database, close this connection and
      // drop the cache so the next call reopens it.
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error);
    };

    request.onblocked = () => {
      dbPromise = null;
      reject(new Error("Opening the database was blocked by another connection."));
    };
  });

  return dbPromise;
}

/**
 * Saves a new entry to the entries object store.
 * @param {string} text The user-typed entry content.
 * @returns {Promise<number>} The auto-generated id of the saved entry.
 */
export async function addEntry(text) {
  const db = await openDb();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const request = store.add({ text, createdAt: Date.now() });
    let newId;

    request.onsuccess = () => {
      newId = request.result;
    };
    request.onerror = () => reject(request.error);
    // Resolve only once the transaction has committed so a refresh
    // immediately afterwards is guaranteed to see the new entry.
    tx.oncomplete = () => resolve(newId);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function normalizeKey(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

/**
 * Saves an AI extraction result for an entry in a single transaction,
 * replacing anything previously extracted from that entry.
 * Expected result shape (items reference each other by name):
 *   {
 *     entities: [{ name, type? }],
 *     subjects: [{ name, entity? }],
 *     objects:  [{ name, entity? }],
 *     actions:  [{ verb, subject?, object?, sentence? }]
 *   }
 * @param {number} entryId Id of the source entry.
 * @param {object} result The parsed extraction result.
 * @returns {Promise<{entities: number, subjects: number, objects: number, actions: number}>}
 */
export async function saveExtraction(entryId, result) {
  const db = await openDb();
  const tx = db.transaction(EXTRACTED_STORES, "readwrite");

  const done = new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });

  const add = (storeName, record) =>
    new Promise((resolve, reject) => {
      const request = tx.objectStore(storeName).add(record);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

  const removeExisting = (storeName) =>
    new Promise((resolve, reject) => {
      const store = tx.objectStore(storeName);
      const request = store.index("entryId").getAllKeys(entryId);
      request.onsuccess = () => {
        for (const key of request.result) {
          store.delete(key);
        }
        resolve();
      };
      request.onerror = () => reject(request.error);
    });

  const entities = Array.isArray(result?.entities) ? result.entities : [];
  const subjects = Array.isArray(result?.subjects) ? result.subjects : [];
  const objects = Array.isArray(result?.objects) ? result.objects : [];
  const actions = Array.isArray(result?.actions) ? result.actions : [];
  const createdAt = Date.now();

  try {
    // Clear earlier results first; an abort below restores them.
    for (const storeName of EXTRACTED_STORES) {
      await removeExisting(storeName);
    }

    const entityIds = new Map();
    for (const item of entities) {
      const id = await add(ENTITIES_STORE, {
        entryId,
        name: item.name,
        type: item.type ?? null,
        createdAt,
      });
      entityIds.set(normalizeKey(item.name), id);
    }

    const subjectIds = new Map();
    for (const item of subjects) {
      const id = await add(SUBJECTS_STORE, {
        entryId,
        name: item.name,
        entityId: entityIds.get(normalizeKey(item.entity ?? item.name)) ?? null,
        createdAt,
      });
      subjectIds.set(normalizeKey(item.name), id);
    }

    const objectIds = new Map();
    for (const item of objects) {
      const id = await add(OBJECTS_STORE, {
        entryId,
        name: item.name,
        entityId: entityIds.get(normalizeKey(item.entity ?? item.name)) ?? null,
        createdAt,
      });
      objectIds.set(normalizeKey(item.name), id);
    }

    for (const item of actions) {
      await add(ACTIONS_STORE, {
        entryId,
        verb: item.verb,
        sentence: item.sentence ?? null,
        subjectId: subjectIds.get(normalizeKey(item.subject)) ?? null,
        objectId: objectIds.get(normalizeKey(item.object)) ?? null,
        createdAt,
      });
    }
  } catch (err) {
    try {
      tx.abort();
    } catch (_) {
      // Transaction already finished or aborted.
    }
    await done.catch(() => {});
    throw err;
  }

  await done;
  return {
    entities: entities.length,
    subjects: subjects.length,
    objects: objects.length,
    actions: actions.length,
  };
}

/**
 * Reads every extracted entity together with its source entry.
 * @returns {Promise<Array<object>>} Entities, each with an `entry` property
 *   (the source entry object, or null if it no longer exists).
 */
export async function getEntitiesWithEntries() {
  const db = await openDb();

  return new Promise((resolve, reject) => {
    const tx = db.transaction([ENTITIES_STORE, STORE_NAME], "readonly");
    const entitiesRequest = tx.objectStore(ENTITIES_STORE).getAll();
    const entriesRequest = tx.objectStore(STORE_NAME).getAll();

    tx.oncomplete = () => {
      const entriesById = new Map(entriesRequest.result.map((e) => [e.id, e]));
      resolve(
        entitiesRequest.result.map((entity) => ({
          ...entity,
          entry: entriesById.get(entity.entryId) ?? null,
        }))
      );
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/**
 * Reads everything extracted from a single entry.
 * @param {number} entryId
 * @returns {Promise<{entities: Array<object>, subjects: Array<object>, objects: Array<object>, actions: Array<object>}>}
 */
export async function getExtractionForEntry(entryId) {
  const db = await openDb();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(EXTRACTED_STORES, "readonly");
    const requests = {
      entities: tx.objectStore(ENTITIES_STORE).index("entryId").getAll(entryId),
      subjects: tx.objectStore(SUBJECTS_STORE).index("entryId").getAll(entryId),
      objects: tx.objectStore(OBJECTS_STORE).index("entryId").getAll(entryId),
      actions: tx.objectStore(ACTIONS_STORE).index("entryId").getAll(entryId),
    };

    tx.oncomplete = () =>
      resolve({
        entities: requests.entities.result,
        subjects: requests.subjects.result,
        objects: requests.objects.result,
        actions: requests.actions.result,
      });
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/**
 * Reads everything extracted from all entries in one transaction.
 * @returns {Promise<{entities: Array<object>, subjects: Array<object>, objects: Array<object>, actions: Array<object>}>}
 */
export async function getAllExtractions() {
  const db = await openDb();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(EXTRACTED_STORES, "readonly");
    const requests = {
      entities: tx.objectStore(ENTITIES_STORE).getAll(),
      subjects: tx.objectStore(SUBJECTS_STORE).getAll(),
      objects: tx.objectStore(OBJECTS_STORE).getAll(),
      actions: tx.objectStore(ACTIONS_STORE).getAll(),
    };

    tx.oncomplete = () =>
      resolve({
        entities: requests.entities.result,
        subjects: requests.subjects.result,
        objects: requests.objects.result,
        actions: requests.actions.result,
      });
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/**
 * Normalizes an entity type into a storage key. Missing or blank types fall
 * back to "other", matching how the entity tree groups untyped entities.
 * @param {string|null|undefined} type
 * @returns {string}
 */
export function normalizeTypeKey(type) {
  return normalizeKey(type) || FALLBACK_TYPE;
}

function detailsKey(typeKey, nameKey) {
  return `${typeKey}::${nameKey}`;
}

// Runs a single request against one store and resolves once the transaction
// has committed (writes) or the result is available (reads).
async function runStoreRequest(storeName, mode, makeRequest) {
  const db = await openDb();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const request = makeRequest(tx.objectStore(storeName));

    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/**
 * Reads the saved form schema for an entity type.
 * @param {string} type Entity type (normalized internally).
 * @returns {Promise<object|null>} The stored record ({typeKey, type, schema,
 *   createdAt, updatedAt}) or null if none has been saved.
 */
export async function getFormSchema(type) {
  const record = await runStoreRequest(FORM_SCHEMAS_STORE, "readonly", (store) =>
    store.get(normalizeTypeKey(type))
  );
  return record ?? null;
}

/**
 * Saves the form schema for an entity type, replacing any existing one.
 * @param {string} type Entity type (normalized internally).
 * @param {object} schema The validated schema object.
 * @returns {Promise<object>} The stored record.
 */
export async function saveFormSchema(type, schema) {
  const typeKey = normalizeTypeKey(type);
  const existing = await getFormSchema(typeKey);
  const now = Date.now();
  const record = {
    typeKey,
    type: typeof type === "string" && type.trim() ? type.trim() : typeKey,
    schema,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await runStoreRequest(FORM_SCHEMAS_STORE, "readwrite", (store) => store.put(record));
  return record;
}

/**
 * Reads every saved form schema.
 * @returns {Promise<Array<object>>} Stored schema records.
 */
export async function getAllFormSchemas() {
  return runStoreRequest(FORM_SCHEMAS_STORE, "readonly", (store) => store.getAll());
}

/**
 * Reads the captured details for an entity.
 * @param {string} type Entity type (normalized internally).
 * @param {string} name Entity name (normalized internally).
 * @returns {Promise<object|null>} The stored record ({key, typeKey, nameKey,
 *   name, values, createdAt, updatedAt}) or null if nothing has been saved.
 */
export async function getEntityDetails(type, name) {
  const key = detailsKey(normalizeTypeKey(type), normalizeKey(name));
  const record = await runStoreRequest(ENTITY_DETAILS_STORE, "readonly", (store) =>
    store.get(key)
  );
  return record ?? null;
}

/**
 * Saves captured details for an entity, replacing any existing record.
 * @param {string} type Entity type (normalized internally).
 * @param {string} name Entity name (normalized internally).
 * @param {object} values Captured values keyed by schema field key.
 * @returns {Promise<object>} The stored record.
 */
export async function saveEntityDetails(type, name, values) {
  const typeKey = normalizeTypeKey(type);
  const nameKey = normalizeKey(name);
  if (!nameKey) {
    throw new Error("An entity name is required to save details.");
  }
  const key = detailsKey(typeKey, nameKey);
  const existing = await getEntityDetails(typeKey, nameKey);
  const now = Date.now();
  const record = {
    key,
    typeKey,
    nameKey,
    name: typeof name === "string" ? name.trim() : nameKey,
    values: values ?? {},
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await runStoreRequest(ENTITY_DETAILS_STORE, "readwrite", (store) => store.put(record));
  return record;
}

/**
 * Reads every captured entity details record.
 * @returns {Promise<Array<object>>} Stored details records.
 */
export async function getAllEntityDetails() {
  return runStoreRequest(ENTITY_DETAILS_STORE, "readonly", (store) => store.getAll());
}

/**
 * Reads every entry from the entries object store.
 * @returns {Promise<Array<object>>} Entries ordered by ascending id.
 */
export async function getAllEntries() {
  const db = await openDb();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}