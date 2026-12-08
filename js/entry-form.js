// FILE: js/entry-form.js
// Wires the "Add entry" button to show and hide the entry form.
// Plain ES module; no bundler or transpiler required.

import { addEntry } from "./db.js";

const BUTTON_ID = "add-entry-button";
const CONTAINER_ID = "entry-form-container";

/**
 * Builds the entry form. Saving is handled by a later goal; for now the
 * form only needs to be revealed by the button.
 * @returns {HTMLFormElement}
 */
function createForm() {
  const form = document.createElement("form");
  form.id = "entry-form";
  form.className = "entry-form";

  const label = document.createElement("label");
  label.htmlFor = "entry-text";
  label.textContent = "New entry";

  const textarea = document.createElement("textarea");
  textarea.id = "entry-text";
  textarea.name = "text";
  textarea.rows = 4;
  textarea.required = true;

  const error = document.createElement("p");
  error.className = "entry-form-error";
  error.setAttribute("role", "alert");
  error.hidden = true;

  const actions = document.createElement("div");
  actions.className = "entry-form-actions";

  const saveButton = document.createElement("button");
  saveButton.type = "submit";
  saveButton.textContent = "Save";

  actions.appendChild(saveButton);
  form.append(label, textarea, error, actions);

  return form;
}

/**
 * Shows or hides the form container and keeps the button's
 * aria-expanded state in sync.
 * @param {HTMLButtonElement} button
 * @param {HTMLElement} container
 * @param {boolean} show
 */
function setFormVisible(button, container, show) {
  container.hidden = !show;
  button.setAttribute("aria-expanded", String(show));

  if (show) {
    const field = container.querySelector("textarea");
    if (field) {
      field.focus();
    }
  }
}

/**
 * Handles form submission: validates the text, saves it to IndexedDB,
 * resets and hides the form, and dispatches an "entry-saved" event on
 * the document so the page can react to the new entry.
 * @param {SubmitEvent} event
 * @param {HTMLButtonElement} button
 * @param {HTMLElement} container
 */
async function handleSubmit(event, button, container) {
  event.preventDefault();

  const form = event.currentTarget;
  const textarea = form.elements.text;
  const error = form.querySelector(".entry-form-error");
  const saveButton = form.querySelector("button[type=submit]");
  const text = textarea.value.trim();

  error.hidden = true;
  error.textContent = "";

  if (!text) {
    error.textContent = "Please type an entry before saving.";
    error.hidden = false;
    textarea.focus();
    return;
  }

  saveButton.disabled = true;
  try {
    await addEntry(text);
    form.reset();
    setFormVisible(button, container, false);
    document.dispatchEvent(new CustomEvent("entry-saved"));
  } catch (err) {
    console.error("Context-Prompter: failed to save entry.", err);
    error.textContent = "Could not save the entry. Please try again.";
    error.hidden = false;
  } finally {
    saveButton.disabled = false;
  }
}

/**
 * Initializes the add-entry button so that clicking it toggles the form.
 * The form is created once, on first reveal.
 */
export function initEntryForm() {
  const button = document.getElementById(BUTTON_ID);
  const container = document.getElementById(CONTAINER_ID);

  if (!button || !container) {
    console.error(
      `Context-Prompter: #${BUTTON_ID} or #${CONTAINER_ID} not found.`
    );
    return;
  }

  button.addEventListener("click", () => {
    if (!container.firstElementChild) {
      const form = createForm();
      form.addEventListener("submit", (event) =>
        handleSubmit(event, button, container)
      );
      container.appendChild(form);
    }
    setFormVisible(button, container, container.hidden);
  });
}