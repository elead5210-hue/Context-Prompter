// FILE: js/prompt-dialog.js
// Shows a generated prompt in a dialog with a copy-to-clipboard action.
// Plain ES module; no bundler or transpiler required.

const DIALOG_ID = "prompt-dialog";
const COPY_LABEL = "Copy to clipboard";
const COPIED_LABEL = "Copied!";
const FAILED_LABEL = "Copy failed - select the text and copy manually";
const FEEDBACK_MS = 2000;

let copyResetTimer = null;

/**
 * Copies text to the clipboard. Uses the async Clipboard API when it is
 * available and falls back to selecting the textarea and execCommand.
 * @param {string} text
 * @param {HTMLTextAreaElement} textarea
 * @returns {Promise<boolean>} Whether the copy succeeded.
 */
async function copyText(text, textarea) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (err) {
      // Fall through to the legacy approach.
    }
  }

  try {
    textarea.focus();
    textarea.select();
    return document.execCommand("copy");
  } catch (err) {
    return false;
  }
}

/**
 * Builds the dialog element once and appends it to the body.
 * @returns {HTMLDialogElement}
 */
function createDialog() {
  const dialog = document.createElement("dialog");
  dialog.id = DIALOG_ID;
  dialog.className = "prompt-dialog";
  dialog.setAttribute("aria-labelledby", `${DIALOG_ID}-title`);

  const title = document.createElement("h2");
  title.id = `${DIALOG_ID}-title`;
  title.className = "prompt-dialog-title";
  title.textContent = "AI prompt";

  const help = document.createElement("p");
  help.className = "prompt-dialog-help";
  help.textContent = "Copy this prompt and paste it into an AI.";

  const textarea = document.createElement("textarea");
  textarea.className = "prompt-dialog-text";
  textarea.readOnly = true;
  textarea.rows = 16;
  textarea.setAttribute("aria-label", "Generated prompt");

  const status = document.createElement("p");
  status.className = "prompt-dialog-status";
  status.setAttribute("role", "status");
  status.hidden = true;

  const actions = document.createElement("div");
  actions.className = "prompt-dialog-actions";

  const copyButton = document.createElement("button");
  copyButton.type = "button";
  copyButton.className = "prompt-dialog-copy";
  copyButton.textContent = COPY_LABEL;

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "prompt-dialog-close";
  closeButton.textContent = "Close";

  actions.append(copyButton, closeButton);
  dialog.append(title, help, textarea, status, actions);

  copyButton.addEventListener("click", async () => {
    const ok = await copyText(textarea.value, textarea);
    clearTimeout(copyResetTimer);

    if (ok) {
      copyButton.textContent = COPIED_LABEL;
      status.hidden = true;
      status.textContent = "";
    } else {
      status.textContent = FAILED_LABEL;
      status.hidden = false;
    }

    copyResetTimer = setTimeout(() => {
      copyButton.textContent = COPY_LABEL;
    }, FEEDBACK_MS);
  });

  closeButton.addEventListener("click", () => dialog.close());

  // Clicking the backdrop (the dialog element itself) closes the dialog.
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      dialog.close();
    }
  });

  document.body.appendChild(dialog);
  return dialog;
}

/**
 * Opens the prompt dialog showing the given prompt text. The dialog is
 * created on first use and reused afterwards.
 * @param {string} promptText
 */
export function showPromptDialog(promptText) {
  const dialog = document.getElementById(DIALOG_ID) || createDialog();
  const textarea = dialog.querySelector(".prompt-dialog-text");
  const status = dialog.querySelector(".prompt-dialog-status");
  const copyButton = dialog.querySelector(".prompt-dialog-copy");

  clearTimeout(copyResetTimer);
  copyButton.textContent = COPY_LABEL;
  status.hidden = true;
  status.textContent = "";
  textarea.value = promptText;

  if (!dialog.open) {
    dialog.showModal();
  }

  textarea.scrollTop = 0;
  copyButton.focus();
}