// FILE: js/entry-list.js
// Renders the list of entries stored in IndexedDB into the page.
// Plain ES module; no bundler or transpiler required.

import { getAllEntries } from "./db.js";

const LIST_ID = "entry-list";

/**
 * Pulls the text to display from an entry. Entries are objects with an
 * auto-generated id; the user-typed content is expected in `text`.
 * @param {object} entry
 * @returns {string}
 */
function getEntryText(entry) {
  if (entry && typeof entry.text === "string") {
    return entry.text;
  }
  return "";
}

/**
 * Builds the empty-state element shown when there are no entries.
 * @returns {HTMLElement}
 */
function createEmptyState() {
  const p = document.createElement("p");
  p.className = "entry-list-empty";
  p.textContent = "No entries yet.";
  return p;
}

/**
 * Builds the <ul> element for the given entries.
 * @param {Array<object>} entries
 * @returns {HTMLUListElement}
 */
function createList(entries) {
  const ul = document.createElement("ul");
  ul.className = "entry-list-items";

  for (const entry of entries) {
    const li = document.createElement("li");
    li.className = "entry-list-item";
    li.dataset.id = String(entry.id);
    // textContent keeps user-entered content from being parsed as HTML.
    li.textContent = getEntryText(entry);
    ul.appendChild(li);
  }

  return ul;
}

/**
 * Loads all entries from IndexedDB and renders them into the list
 * container, replacing whatever was there before. Safe to call again
 * to refresh the list.
 * @param {HTMLElement} [container] Defaults to the element with id "entry-list".
 * @returns {Promise<void>}
 */
export async function renderEntryList(container = document.getElementById(LIST_ID)) {
  if (!container) {
    console.error(`Context-Prompter: #${LIST_ID} container not found.`);
    return;
  }

  let entries;
  try {
    entries = await getAllEntries();
  } catch (err) {
    console.error("Context-Prompter: failed to load entries.", err);
    const p = document.createElement("p");
    p.className = "entry-list-error";
    p.textContent = "Could not load entries.";
    container.replaceChildren(p);
    return;
  }

  if (!entries.length) {
    container.replaceChildren(createEmptyState());
    return;
  }

  container.replaceChildren(createList(entries));
}