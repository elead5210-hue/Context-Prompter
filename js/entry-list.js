// Renders the list of entries stored in IndexedDB into the page.
// Plain ES module; no bundler or transpiler required.

import { getAllEntries } from "./db.js";
import { buildPrompt } from "./prompt-builder.js";
import { showPromptDialog } from "./prompt-dialog.js";
import { showImportDialog } from "./import-dialog.js";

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
    // Fixed top-right actions area; later goals add buttons here.
    const actions = document.createElement("div");
    actions.className = "entry-list-item-actions";

    const promptButton = document.createElement("button");
    promptButton.type = "button";
    promptButton.className = "entry-prompt-button";
    promptButton.textContent = "Prompt";
    promptButton.title = "Generate an AI prompt to extract entities from this entry";
    promptButton.setAttribute("aria-label", "Generate AI prompt for this entry");
    promptButton.addEventListener("click", () => {
      showPromptDialog(buildPrompt(entry));
    });
    actions.appendChild(promptButton);

    const importButton = document.createElement("button");
    importButton.type = "button";
    importButton.className = "entry-import-button";
    importButton.textContent = "Import";
    importButton.title = "Import the AI's JSON response for this entry";
    importButton.setAttribute("aria-label", "Import AI response for this entry");
    importButton.addEventListener("click", () => {
      showImportDialog(entry);
    });
    actions.appendChild(importButton);

    // Scrollable text body, kept separate so the actions stay fixed.
    const body = document.createElement("div");
    body.className = "entry-list-item-body";
    // textContent keeps user-entered content from being parsed as HTML.
    body.textContent = getEntryText(entry);

    li.append(actions, body);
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