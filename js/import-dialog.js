// FILE: js/import-dialog.js
// Lets the user paste the AI's JSON response for an entry and save it.
// Plain ES module; no bundler or transpiler required.

import { saveExtraction } from "./db.js";
import { validateExtraction } from "./extraction-validator.js";

const DIALOG_ID = "import-dialog";
const SAVE_LABEL = "Save";
const SAVING_LABEL = "Saving...";
const PREVIEW_LENGTH = 120;

let currentEntryId = null;
// Incremented on every open, so a save that finishes late does not write
// its feedback into a dialog that has since been reopened.
let session = 0;

function showErrors(dialog, messages) {
  const error = dialog.querySelector(".import-dialog-error");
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
  const error = dialog.querySelector(".import-dialog-error");
  const success = dialog.querySelector(".import-dialog-success");
  error.hidden = true;
  error.replaceChildren();
  success.hidden = true;
  success.textContent = "";
}

function describeCounts(counts) {
  return (
    `Saved. Entities: ${counts.entities}, subjects: ${counts.subjects}, ` +
    `objects: ${counts.objects}, actions: ${counts.actions}.`
  );
}

/**
 * Validates the pasted text, saves it for the current entry and announces
 * the change with an "extraction-saved" event on the document.
 * @param {HTMLDialogElement} dialog
 */
async function handleSave(dialog) {
  const textarea = dialog.querySelector(".import-dialog-text");
  const saveButton = dialog.querySelector(".import-dialog-save");
  const success = dialog.querySelector(".import-dialog-success");
  const entryId = currentEntryId;
  const startedIn = session;

  clearFeedback(dialog);

  const validation = validateExtraction(textarea.value);
  if (!validation.ok) {
    showErrors(dialog, validation.errors);
    textarea.focus();
    return;
  }

  saveButton.disabled = true;
  saveButton.textContent = SAVING_LABEL;

  try {
    const counts = await saveExtraction(entryId, validation.result);
    document.dispatchEvent(
      new CustomEvent("extraction-saved", { detail: { entryId } })
    );
    if (startedIn === session) {
      success.textContent = describeCounts(counts);
      success.hidden = false;
    }
  } catch (err) {
    console.error("Context-Prompter: failed to save extraction.", err);
    if (startedIn === session) {
      showErrors(dialog, ["Could not save the response. Please try again."]);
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
  dialog.className = "import-dialog";
  dialog.setAttribute("aria-labelledby", `${DIALOG_ID}-title`);

  const title = document.createElement("h2");
  title.id = `${DIALOG_ID}-title`;
  title.className = "import-dialog-title";
  title.textContent = "Import AI response";

  const help = document.createElement("p");
  help.className = "import-dialog-help";
  help.textContent =
    "Paste the AI's JSON response for this entry. Saving replaces anything imported for it before.";

  const preview = document.createElement("p");
  preview.className = "import-dialog-entry";

  const textarea = document.createElement("textarea");
  textarea.className = "import-dialog-text";
  textarea.rows = 14;
  textarea.spellcheck = false;
  textarea.setAttribute("aria-label", "AI JSON response");

  const error = document.createElement("div");
  error.className = "import-dialog-error";
  error.setAttribute("role", "alert");
  error.hidden = true;

  const success = document.createElement("p");
  success.className = "import-dialog-success";
  success.setAttribute("role", "status");
  success.hidden = true;

  const actions = document.createElement("div");
  actions.className = "import-dialog-actions";

  const saveButton = document.createElement("button");
  saveButton.type = "button";
  saveButton.className = "import-dialog-save";
  saveButton.textContent = SAVE_LABEL;

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "import-dialog-close";
  closeButton.textContent = "Close";

  actions.append(saveButton, closeButton);
  dialog.append(title, help, preview, textarea, error, success, actions);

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
 * Opens the import dialog for an entry. The dialog is created on first use
 * and reused afterwards. Pasted text is kept if it is reopened for the
 * same entry.
 * @param {{ id: number, text?: string }} entry
 */
export function showImportDialog(entry) {
  const dialog = document.getElementById(DIALOG_ID) || createDialog();
  const textarea = dialog.querySelector(".import-dialog-text");
  const preview = dialog.querySelector(".import-dialog-entry");
  const saveButton = dialog.querySelector(".import-dialog-save");

  if (currentEntryId !== entry.id) {
    textarea.value = "";
    currentEntryId = entry.id;
  }
  session += 1;

  clearFeedback(dialog);
  saveButton.disabled = false;
  saveButton.textContent = SAVE_LABEL;

  const text = typeof entry.text === "string" ? entry.text.trim() : "";
  preview.textContent =
    text.length > PREVIEW_LENGTH ? `Entry: ${text.slice(0, PREVIEW_LENGTH)}...` : `Entry: ${text}`;

  if (!dialog.open) {
    dialog.showModal();
  }

  textarea.focus();
}