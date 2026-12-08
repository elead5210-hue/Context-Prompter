// FILE: js/db.js
// IndexedDB helper for Context-Prompter.
// Plain ES module; no bundler or transpiler required.

const DB_NAME = "context-prompter";
const DB_VERSION = 1;
const STORE_NAME = "entries";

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