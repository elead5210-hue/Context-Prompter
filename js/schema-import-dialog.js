// FILE: js/schema-import-dialog.js
// Lets the user paste the AI's form schema JSON for an entity type and save it.
// Plain ES module; no bundler or transpiler required.

import { saveFormSchema, normalizeTypeKey } from "./db.js";
import { validateSchema } from "./schema-validator.js";

const DIALOG_ID = "schema-import-dialog";
const SAVE_LABEL = "Save";
const SAVING_LABEL = "Saving...";

let currentType = null;
// Incremented on every open, so a save that finishes late does not write
// its feedback into a dialog that has since been reopened.
let session = 0;

function showErrors(dialog, messages) {
  const error = dialog.querySelector(".schema-import-dialog-error");
  error.replaceChildren(
    ...messages.map((message) => {
      const line = document.createElement("div");
      line.textContent = message;
      return line;
    })
  );
  error.hidden = false;
}

function clearFeedback(dialog) {
  const error = dialog.querySelector(".schema-import-dialog-error");
  const success = dialog.querySelector(".schema-import-dialog-success");
  error.hidden = true;
  error.replaceChildren();
  success.hidden = true;
  success.textContent = "";
}

/**
 * Validates the pasted text, saves it as the schema for the current type and
 * announces the change with a "schema-saved" event on the document.
 * @param {HTMLDialogElement} dialog
 */
async function handleSave(dialog) {
  const textarea = dialog.querySelector(".schema-import-dialog-text");
  const saveButton = dialog.querySelector(".schema-import-dialog-save");
  const success = dialog.querySelector(".schema-import-dialog-success");
  const type = currentType;
  const startedIn = session;

  clearFeedback(dialog);

  const validation = validateSchema(textarea.value, type);
  if (!validation.ok) {
    showErrors(dialog, validation.errors);
    textarea.focus();
    return;
  }

  saveButton.disabled = true;
  saveButton.textContent = SAVING_LABEL;

  try {
    const record = await saveFormSchema(type, validation.schema);
    document.dispatchEvent(
      new CustomEvent("schema-saved", {
        detail: { type: record.type, typeKey: record.typeKey },
      })
    );
    if (startedIn === session) {
      const count = validation.schema.fields.length;
      success.textContent = `Saved. The ${record.type} form has ${count} ${
        count === 1 ? "field" : "fields"
      }.`;
      success.hidden = false;
    }
  } catch (err) {
    console.error("Context-Prompter: failed to save form schema.", err);
    if (startedIn === session) {
      showErrors(dialog, ["Could not save the form. Please try again."]);
    }
  } finally {
    if (startedIn === session) {
      saveButton.disabled = false;
      saveButton.textContent = SAVE_LABEL;
    }
  }
}

/**
 * Builds the dialog element once and appends it to the body.
 * @returns {HTMLDialogElement}
 */
function createDialog() {
  const dialog = document.createElement("dialog");
  dialog.id = DIALOG_ID;
  dialog.className = "schema-import-dialog";
  dialog.setAttribute("aria-labelledby", `${DIALOG_ID}-title`);

  const title = document.createElement("h2");
  title.id = `${DIALOG_ID}-title`;
  title.className = "schema-import-dialog-title";
  title.textContent = "Import form schema";

  const help = document.createElement("p");
  help.className = "schema-import-dialog-help";
  help.textContent =
    "Paste the AI's JSON response for this entity type. Saving replaces any form saved for it before.";

  const typeLabel = document.createElement("p");
  typeLabel.className = "schema-import-dialog-type";

  const textarea = document.createElement("textarea");
  textarea.className = "schema-import-dialog-text";
  textarea.rows = 14;
  textarea.spellcheck = false;
  textarea.setAttribute("aria-label", "AI JSON response");

  const error = document.createElement("div");
  error.className = "schema-import-dialog-error";
  error.setAttribute("role", "alert");
  error.hidden = true;

  const success = document.createElement("p");
  success.className = "schema-import-dialog-success";
  success.setAttribute("role", "status");
  success.hidden = true;

  const actions = document.createElement("div");
  actions.className = "schema-import-dialog-actions";

  const saveButton = document.createElement("button");
  saveButton.type = "button";
  saveButton.className = "schema-import-dialog-save";
  saveButton.textContent = SAVE_LABEL;

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "schema-import-dialog-close";
  closeButton.textContent = "Close";

  actions.append(saveButton, closeButton);
  dialog.append(title, help, typeLabel, textarea, error, success, actions);

  saveButton.addEventListener("click", () => handleSave(dialog));
  closeButton.addEventListener("click", () => dialog.close());
  // Old feedback no longer applies once the text changes.
  textarea.addEventListener("input", () => clearFeedback(dialog));

  // No close-on-backdrop-click here: a stray click should not dismiss
  // the dialog while the user is working with pasted text.

  document.body.appendChild(dialog);
  return dialog;
}

/**
 * Opens the schema import dialog for an entity type. The dialog is created on
 * first use and reused afterwards. Pasted text is kept if it is reopened for
 * the same type.
 * @param {string} type The entity type the schema is for.
 */
export function showSchemaImportDialog(type) {
  const dialog = document.getElementById(DIALOG_ID) || createDialog();
  const textarea = dialog.querySelector(".schema-import-dialog-text");
  const typeLabel = dialog.querySelector(".schema-import-dialog-type");
  const saveButton = dialog.querySelector(".schema-import-dialog-save");

  const typeName = typeof type === "string" ? type.trim() : "";
  if (currentType === null || normalizeTypeKey(currentType) !== normalizeTypeKey(typeName)) {
    textarea.value = "";
  }
  currentType = typeName;
  session += 1;

  clearFeedback(dialog);
  saveButton.disabled = false;
  saveButton.textContent = SAVE_LABEL;
  typeLabel.textContent = `Entity type: ${typeName || "other"}`;

  if (!dialog.open) {
    dialog.showModal();
  }

  textarea.focus();
}