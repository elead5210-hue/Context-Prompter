// FILE: js/main.js
// Entry point for Context-Prompter.
// Loaded directly by index.html via <script type="module">; no bundler or transpiler required.

import { renderEntryList } from "./entry-list.js";
import { initEntryForm } from "./entry-form.js";

function init() {
  const app = document.getElementById("app");
  if (!app) {
    console.error("Context-Prompter: #app container not found.");
    return;
  }

  console.log("Context-Prompter loaded.");

  renderEntryList();
  initEntryForm();

  // Re-render the list from IndexedDB whenever the form saves a new entry.
  document.addEventListener("entry-saved", () => {
    renderEntryList();
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}