// Entry point for Context-Prompter.
// Loaded directly by index.html via <script type="module">; no bundler or transpiler required.

import { renderEntryList } from "./entry-list.js";
import { initEntryForm } from "./entry-form.js";
import { renderEntityTree } from "./entity-tree.js";
import { initTabs } from "./tabs.js";
import { renderEntityTypes } from "./entity-types.js";

function init() {
  const app = document.getElementById("app");
  if (!app) {
    console.error("Context-Prompter: #app container not found.");
    return;
  }

  console.log("Context-Prompter loaded.");

  initTabs();
  renderEntryList();
  renderEntityTree();
  renderEntityTypes();
  initEntryForm();

  // Re-render the list from IndexedDB whenever the form saves a new entry.
  document.addEventListener("entry-saved", () => {
    renderEntryList();
  });

  // Refresh the tree whenever an AI response is imported.
  document.addEventListener("extraction-saved", () => {
    renderEntityTree();
    renderEntityTypes();
  });

  // Refresh the Entity Types panel whenever a form schema is imported.
  // The tree's state flags also depend on schemas, so it refreshes too.
  document.addEventListener("schema-saved", () => {
    renderEntityTree();
    renderEntityTypes();
  });

  // Refresh the tree's state flags whenever entity details are saved.
  document.addEventListener("entity-details-saved", () => {
    renderEntityTree();
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}