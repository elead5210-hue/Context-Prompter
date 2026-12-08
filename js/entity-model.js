// FILE: js/entity-model.js
// Shared entity grouping model: merges extracted entities by name, attaches
// their actions and groups them by type. Used by the entity tree and the
// Entity Types tab so both agree on names, types and the "other" fallback.
// Plain ES module; no bundler or transpiler required.

/** Type given to entities that have no type of their own. */
export const DEFAULT_TYPE = "other";

/**
 * Normalizes a name or type into a comparison key (trimmed, lower case).
 * @param {*} value
 * @returns {string}
 */
export function toKey(value) {
  return String(value ?? "").trim().toLowerCase();
}

/**
 * Merges entities with the same name, attaches their actions and groups the
 * merged entities by type. Unlinked actions (those that belong to no entity)
 * are returned separately and are never treated as a type.
 *
 * Each merged node has the shape:
 *   { key, name, type, entryIds: Set<number>, actions: Set<object> }
 * where `type` is the normalized type, or "other" when none was given.
 *
 * @param {{entities: Array<object>, subjects: Array<object>, objects: Array<object>, actions: Array<object>}} extraction
 * @returns {{ groups: Map<string, Array<object>>, unlinked: Array<object> }}
 *   Entity nodes grouped by type (sorted by name within each type), and
 *   actions that belong to no entity.
 */
export function buildEntityModel({ entities, subjects, objects, actions }) {
  const merged = new Map();
  const nodesByEntityId = new Map();

  for (const entity of entities) {
    const key = toKey(entity.name);
    let node = merged.get(key);
    if (!node) {
      node = { key, name: entity.name, type: "", entryIds: new Set(), actions: new Set() };
      merged.set(key, node);
    }
    // The first non-empty type seen for a name wins.
    node.type = node.type || toKey(entity.type);
    node.entryIds.add(entity.entryId);
    nodesByEntityId.set(entity.id, node);
  }

  const subjectsById = new Map(subjects.map((item) => [item.id, item]));
  const objectsById = new Map(objects.map((item) => [item.id, item]));
  const unlinked = [];

  for (const action of actions) {
    const subject = subjectsById.get(action.subjectId);
    const object = objectsById.get(action.objectId);
    const view = { ...action, subjectName: subject?.name, objectName: object?.name };
    const nodes = [subject, object]
      .map((item) => nodesByEntityId.get(item?.entityId))
      .filter(Boolean);

    // A Set keeps an action from being listed twice on one entity.
    nodes.forEach((node) => node.actions.add(view));
    if (!nodes.length) {
      unlinked.push(view);
    }
  }

  const groups = new Map();
  const sorted = [...merged.values()].sort((a, b) => a.name.localeCompare(b.name));
  for (const node of sorted) {
    node.type = node.type || DEFAULT_TYPE;
    if (!groups.has(node.type)) {
      groups.set(node.type, []);
    }
    groups.get(node.type).push(node);
  }

  return { groups, unlinked };
}