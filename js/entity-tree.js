// FILE: js/entity-tree.js
// Renders the extracted entities as a collapsible tree:
// type -> entity (merged by name) -> related actions and source entries.
// Plain ES module; no bundler or transpiler required.

import { getAllExtractions, getAllEntries } from "./db.js";

const TREE_ID = "entity-tree";
const HIGHLIGHT_CLASS = "entry-list-item-highlight";
const HIGHLIGHT_MS = 2000;
const PREVIEW_LENGTH = 80;
const DEFAULT_TYPE = "other";

let highlightTimer = null;
// Only the latest render may update the page.
let renderCount = 0;

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) {
    element.className = className;
  }
  if (text !== undefined) {
    element.textContent = text;
  }
  return element;
}

function toKey(value) {
  return String(value ?? "").trim().toLowerCase();
}

/**
 * Scrolls to, focuses and briefly highlights an entry's card.
 * @param {number} entryId
 */
function showEntry(entryId) {
  const card = document.querySelector(`.entry-list-item[data-id="${entryId}"]`);
  if (!card) {
    console.warn(`Context-Prompter: no card found for entry ${entryId}.`);
    return;
  }

  clearTimeout(highlightTimer);
  for (const other of document.querySelectorAll(`.${HIGHLIGHT_CLASS}`)) {
    other.classList.remove(HIGHLIGHT_CLASS);
  }

  card.tabIndex = -1;
  card.focus({ preventScroll: true });
  card.scrollIntoView({ behavior: "smooth", block: "center" });
  card.classList.add(HIGHLIGHT_CLASS);

  highlightTimer = setTimeout(() => {
    card.classList.remove(HIGHLIGHT_CLASS);
  }, HIGHLIGHT_MS);
}

/**
 * Builds a button that links back to a source entry.
 * @param {number} entryId
 * @param {Map<number, object>} entriesById
 * @returns {HTMLButtonElement}
 */
function createEntryLink(entryId, entriesById) {
  const button = createElement("button", "entity-tree-link", `Entry #${entryId}`);
  button.type = "button";

  const text = String(entriesById.get(entryId)?.text ?? "");
  button.title =
    text.length > PREVIEW_LENGTH ? `${text.slice(0, PREVIEW_LENGTH)}...` : text;

  button.addEventListener("click", () => showEntry(entryId));
  return button;
}

/**
 * Builds a collapsible branch. Its open state is looked up by key so that
 * it survives a re-render.
 * @param {string} key Unique within the tree.
 * @param {string} label
 * @param {Map<string, boolean>} openState
 * @param {boolean} openByDefault
 * @returns {HTMLDetailsElement}
 */
function createBranch(key, label, openState, openByDefault) {
  const details = createElement("details", "entity-tree-branch");
  details.dataset.key = key;
  details.open = openState.get(key) ?? openByDefault;
  details.appendChild(createElement("summary", "entity-tree-label", label));
  return details;
}

function createActionList(actions, entriesById) {
  const ul = createElement("ul", "entity-tree-list");

  for (const action of actions) {
    const li = createElement("li", "entity-tree-item");
    const phrase = [action.subjectName, action.verb, action.objectName]
      .filter(Boolean)
      .join(" ");
    const label = createElement("span", "entity-tree-action", phrase);
    if (action.sentence) {
      label.title = action.sentence;
    }
    li.append(label, " ", createEntryLink(action.entryId, entriesById));
    ul.appendChild(li);
  }

  return ul;
}

/**
 * Merges entities with the same name and attaches their actions.
 * @returns {{ groups: Map<string, Array<object>>, unlinked: Array<object> }}
 *   Entities grouped by type, and actions that belong to no entity.
 */
function buildModel({ entities, subjects, objects, actions }) {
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
    const type = node.type || DEFAULT_TYPE;
    if (!groups.has(type)) {
      groups.set(type, []);
    }
    groups.get(type).push(node);
  }

  return { groups, unlinked };
}

function createEntityNode(node, entriesById, openState) {
  const branch = createBranch(`entity:${node.key}`, node.name, openState, false);

  if (node.actions.size) {
    branch.appendChild(createActionList(node.actions, entriesById));
  }

  const sources = createElement("div", "entity-tree-sources");
  sources.appendChild(createElement("span", "entity-tree-sources-label", "Sources:"));
  for (const entryId of [...node.entryIds].sort((a, b) => a - b)) {
    sources.appendChild(createEntryLink(entryId, entriesById));
  }
  branch.appendChild(sources);

  return branch;
}

function createTree({ groups, unlinked }, entriesById, openState) {
  const root = createElement("div", "entity-tree-root");
  const types = [...groups.keys()].sort((a, b) => a.localeCompare(b));

  for (const type of types) {
    const nodes = groups.get(type);
    const label = `${type.charAt(0).toUpperCase()}${type.slice(1)} (${nodes.length})`;
    const branch = createBranch(`type:${type}`, label, openState, true);

    const ul = createElement("ul", "entity-tree-list");
    for (const node of nodes) {
      const li = createElement("li", "entity-tree-item");
      li.appendChild(createEntityNode(node, entriesById, openState));
      ul.appendChild(li);
    }

    branch.appendChild(ul);
    root.appendChild(branch);
  }

  if (unlinked.length) {
    const label = `Unlinked actions (${unlinked.length})`;
    const branch = createBranch("unlinked", label, openState, false);
    branch.appendChild(createActionList(unlinked, entriesById));
    root.appendChild(branch);
  }

  return root;
}

/**
 * Loads all extractions and renders the tree, replacing the container's
 * content. Safe to call again to refresh.
 * @param {HTMLElement} [container] Defaults to the element with id "entity-tree".
 * @returns {Promise<void>}
 */
export async function renderEntityTree(container = document.getElementById(TREE_ID)) {
  if (!container) {
    console.error(`Context-Prompter: #${TREE_ID} container not found.`);
    return;
  }

  const renderId = ++renderCount;
  let extraction;
  let entries;
  try {
    [extraction, entries] = await Promise.all([getAllExtractions(), getAllEntries()]);
  } catch (err) {
    console.error("Context-Prompter: failed to load entities.", err);
    if (renderId === renderCount) {
      container.replaceChildren(
        createElement("p", "entity-tree-error", "Could not load entities.")
      );
    }
    return;
  }

  if (renderId !== renderCount) {
    return;
  }

  const model = buildModel(extraction);
  if (!model.groups.size && !model.unlinked.length) {
    container.replaceChildren(
      createElement(
        "p",
        "entity-tree-empty",
        "No entities yet. Import an AI response for an entry to see them here."
      )
    );
    return;
  }

  const openState = new Map(
    [...container.querySelectorAll("details[data-key]")].map((details) => [
      details.dataset.key,
      details.open,
    ])
  );
  const entriesById = new Map(entries.map((entry) => [entry.id, entry]));
  container.replaceChildren(createTree(model, entriesById, openState));
}