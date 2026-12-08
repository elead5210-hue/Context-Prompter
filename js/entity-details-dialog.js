// FILE: js/entity-details-dialog.js
// A dialog for capturing details about one entity. The form is built from the
// saved form schema for the entity's type, pre-filled with any saved values.
// Plain ES module; no bundler or transpiler required.
//
// Partial saves are allowed. The entity only reaches state 3 (Details
// Captured) once every field in the schema has an answer, where an unchecked
// checkbox counts as an answer (see entity-state.js).

import { getFormSchema, getEntityDetails, saveEntityDetails, normalizeTypeKey } from "./db.js";
import { ENTITY_STATE_LABELS, getEntityState } from "./entity-state.js";
import { CHOICE_INPUT_TYPES } from "./schema-prompt-builder.js";

const DIALOG_ID = "entity-details-dialog";
const SAVE_LABEL = "Save";
const SAVING_LABEL = "Saving...";

let current = null; // { type, name, schemaRecord }
// Reads each field's current value from the form; rebuilt on every open.
let readers = [];
// Incremented on every open, so a load or save that finishes late does not
// write into a dialog that has since been reopened.
let session = 0;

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

function capitalize(text) {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

function showErrors(dialog, messages) {
  const error = dialog.querySelector(".entity-details-dialog-error");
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
  const error = dialog.querySelector(".entity-details-dialog-error");
  const success = dialog.querySelector(".entity-details-dialog-success");
  error.hidden = true;
  error.replaceChildren();
  success.hidden = true;
  success.textContent = "";
}

function createLabelText(field) {
  const label = createElement("span", "entity-details-dialog-label", field.label);
  if (field.required) {
    const mark = createElement("span", "entity-details-dialog-required", " *");
    mark.setAttribute("title", "Required");
    label.appendChild(mark);
  }
  return label;
}

/**
 * Builds the control for one field and returns its wrapper plus a function
 * that reads the field's current value (undefined when left blank).
 * @param {object} field A schema field.
 * @param {*} saved The saved value for this field, if any.
 * @param {string} id Unique id for the control.
 * @returns {{ element: HTMLElement, read: () => (string|number|boolean|undefined) }}
 */
function createControl(field, saved, id) {
  const wrapper = createElement("div", "entity-details-dialog-field");
  const inputType = field.inputType;

  if (inputType === "checkbox") {
    const label = createElement("label", "entity-details-dialog-check");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.id = id;
    input.checked = saved === true;
    label.append(input, createLabelText(field));
    wrapper.appendChild(label);
    // An unchecked box is a valid answer, so it is always saved.
    return { element: wrapper, read: () => input.checked };
  }

  if (inputType === "radio") {
    const fieldset = createElement("fieldset", "entity-details-dialog-group");
    const legend = createElement("legend");
    legend.appendChild(createLabelText(field));
    fieldset.appendChild(legend);

    const inputs = [];
    (field.options ?? []).forEach((option, index) => {
      const label = createElement("label", "entity-details-dialog-choice");
      const input = document.createElement("input");
      input.type = "radio";
      input.name = id;
      input.id = `${id}-${index}`;
      input.value = option;
      input.checked = saved === option;
      label.append(input, createElement("span", undefined, option));
      fieldset.appendChild(label);
      inputs.push(input);
    });

    wrapper.appendChild(fieldset);
    return { element: wrapper, read: () => inputs.find((input) => input.checked)?.value };
  }

  const label = createElement("label", "entity-details-dialog-name");
  label.htmlFor = id;
  label.appendChild(createLabelText(field));
  wrapper.appendChild(label);

  let control;
  if (inputType === "textarea") {
    control = document.createElement("textarea");
    control.rows = 3;
    control.value = typeof saved === "string" ? saved : "";
  } else if (inputType === "select") {
    control = document.createElement("select");
    control.appendChild(new Option("Select...", ""));
    for (const option of field.options ?? []) {
      control.appendChild(new Option(option, option));
    }
    // A value saved against an older form may no longer be a choice.
    control.value = (field.options ?? []).includes(saved) ? saved : "";
  } else {
    control = document.createElement("input");
    control.type = inputType;
    if (inputType === "number") {
      control.step = "any";
      control.value = typeof saved === "number" ? String(saved) : "";
    } else {
      control.value = typeof saved === "string" ? saved : "";
    }
  }
  control.id = id;
  control.className = "entity-details-dialog-input";
  wrapper.appendChild(control);

  const read = () => {
    const raw = control.value.trim();
    if (!raw) {
      return undefined;
    }
    if (inputType === "number") {
      const number = Number(raw);
      return Number.isFinite(number) ? number : undefined;
    }
    return raw;
  };
  return { element: wrapper, read };
}

/**
 * Fills the form body from the schema and saved values.
 * @param {HTMLElement} body
 * @param {object} schema
 * @param {object} values Saved values keyed by field key.
 */
function buildFields(body, schema, values) {
  readers = [];
  const elements = schema.fields.map((field, index) => {
    const saved = values[field.key];
    const { element, read } = createControl(field, saved, `${DIALOG_ID}-field-${index}`);
    readers.push({ key: field.key, read });
    return element;
  });
  body.replaceChildren(...elements);
}

/**
 * Collects the form's answers. Blank fields are left out.
 * @returns {object}
 */
function collectValues() {
  const values = {};
  for (const { key, read } of readers) {
    const value = read();
    if (value !== undefined) {
      values[key] = value;
    }
  }
  return values;
}

/**
 * Saves the form (a partial save is fine) and announces the change with an
 * "entity-details-saved" event on the document.
 * @param {HTMLDialogElement} dialog
 */
async function handleSave(dialog) {
  const saveButton = dialog.querySelector(".entity-details-dialog-save");
  const success = dialog.querySelector(".entity-details-dialog-success");
  const target = current;
  const startedIn = session;

  if (!target?.schemaRecord) {
    return;
  }

  clearFeedback(dialog);
  saveButton.disabled = true;
  saveButton.textContent = SAVING_LABEL;

  try {
    const record = await saveEntityDetails(target.type, target.name, collectValues());
    const state = getEntityState(target.schemaRecord, record);
    document.dispatchEvent(
      new CustomEvent("entity-details-saved", {
        detail: {
          type: target.type,
          typeKey: record.typeKey,
          name: record.name,
          nameKey: record.nameKey,
          state,
        },
      })
    );
    if (startedIn === session) {
      success.textContent = `Saved. State: ${ENTITY_STATE_LABELS[state]}.`;
      success.hidden = false;
    }
  } catch (err) {
    console.error("Context-Prompter: failed to save entity details.", err);
    if (startedIn === session) {
      showErrors(dialog, ["Could not save the details. Please try again."]);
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
  dialog.className = "entity-details-dialog";
  dialog.setAttribute("aria-labelledby", `${DIALOG_ID}-title`);

  const title = createElement("h2", "entity-details-dialog-title");
  title.id = `${DIALOG_ID}-title`;

  const subtitle = createElement("p", "entity-details-dialog-subtitle");

  const help = createElement(
    "p",
    "entity-details-dialog-help",
    "Fill in what you know. You can save a partial form and come back to it. The entity is marked Details Captured once every field has an answer."
  );

  const form = createElement("form", "entity-details-dialog-form");
  form.noValidate = true;

  const body = createElement("div", "entity-details-dialog-body");

  const error = createElement("div", "entity-details-dialog-error");
  error.setAttribute("role", "alert");
  error.hidden = true;

  const success = createElement("p", "entity-details-dialog-success");
  success.setAttribute("role", "status");
  success.hidden = true;

  const actions = createElement("div", "entity-details-dialog-actions");

  const saveButton = createElement("button", "entity-details-dialog-save", SAVE_LABEL);
  saveButton.type = "submit";

  const closeButton = createElement("button", "entity-details-dialog-close", "Close");
  closeButton.type = "button";

  actions.append(saveButton, closeButton);
  form.append(body, error, success, actions);
  dialog.append(title, subtitle, help, form);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    handleSave(dialog);
  });
  closeButton.addEventListener("click", () => dialog.close());
  // Old feedback no longer applies once the user edits the form.
  form.addEventListener("input", () => clearFeedback(dialog));
  form.addEventListener("change", () => clearFeedback(dialog));

  document.body.appendChild(dialog);
  return dialog;
}

/**
 * Opens the details form for an entity. The form is built from the type's
 * saved schema and pre-filled with the entity's saved values, so it always
 * reflects what is in the database.
 * @param {{ type: string, name: string }} entity The entity's type and name.
 * @returns {Promise<void>}
 */
export async function showEntityDetailsDialog(entity) {
  const dialog = document.getElementById(DIALOG_ID) || createDialog();
  const title = dialog.querySelector(".entity-details-dialog-title");
  const subtitle = dialog.querySelector(".entity-details-dialog-subtitle");
  const help = dialog.querySelector(".entity-details-dialog-help");
  const body = dialog.querySelector(".entity-details-dialog-body");
  const saveButton = dialog.querySelector(".entity-details-dialog-save");

  const type = typeof entity?.type === "string" ? entity.type.trim() : "";
  const name = typeof entity?.name === "string" ? entity.name.trim() : "";
  const typeName = normalizeTypeKey(type);

  session += 1;
  const startedIn = session;
  current = { type: typeName, name, schemaRecord: null };
  readers = [];

  clearFeedback(dialog);
  title.textContent = name || "Entity details";
  subtitle.textContent = `${capitalize(typeName)} entity`;
  help.hidden = false;
  body.replaceChildren(createElement("p", "entity-details-dialog-loading", "Loading..."));
  saveButton.disabled = true;
  saveButton.textContent = SAVE_LABEL;

  if (!dialog.open) {
    dialog.showModal();
  }

  let schemaRecord;
  let detailsRecord;
  try {
    [schemaRecord, detailsRecord] = await Promise.all([
      getFormSchema(typeName),
      getEntityDetails(typeName, name),
    ]);
  } catch (err) {
    console.error("Context-Prompter: failed to load entity details.", err);
    if (startedIn === session) {
      body.replaceChildren();
      showErrors(dialog, ["Could not load the form. Please try again."]);
    }
    return;
  }

  if (startedIn !== session) {
    return;
  }

  const fields = schemaRecord?.schema?.fields;
  if (!Array.isArray(fields) || !fields.length) {
    help.hidden = true;
    body.replaceChildren(
      createElement(
        "p",
        "entity-details-dialog-empty",
        `There is no form for ${typeName} yet. Generate and import one from the Entity Types tab first.`
      )
    );
    return;
  }

  current.schemaRecord = schemaRecord;
  buildFields(body, schemaRecord.schema, detailsRecord?.values ?? {});
  saveButton.disabled = false;
  body.querySelector("input, select, textarea")?.focus();
}