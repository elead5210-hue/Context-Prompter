// FILE: js/schema-validator.js
// Parses and validates the AI's form schema JSON before it is saved.
// Plain ES module; no bundler or transpiler required.
//
// The accepted shape matches SCHEMA_RESPONSE_SHAPE in schema-prompt-builder.js:
//   { type, fields: [{ key, label, inputType, required, options? }] }

import { INPUT_TYPES, CHOICE_INPUT_TYPES } from "./schema-prompt-builder.js";

const MAX_ERRORS = 10;

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalize(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

/**
 * Removes a surrounding code fence, including any chatter around it. Text
 * that already starts with "{" is left alone, so backticks inside JSON
 * strings are never treated as a fence.
 * @param {string} input
 * @returns {string}
 */
function stripCodeFence(input) {
  const text = input.trim();
  if (text.startsWith("{")) {
    return text;
  }

  const match = text.match(/```[\w-]*[ \t]*\r?\n?([\s\S]*?)```/);
  return match ? match[1].trim() : text;
}

function failure(errors) {
  const shown = errors.slice(0, MAX_ERRORS);
  if (errors.length > MAX_ERRORS) {
    shown.push(`...and ${errors.length - MAX_ERRORS} more problems.`);
  }
  return { ok: false, errors: shown };
}

/**
 * Validates one field and returns a cleaned copy, or null if it is unusable.
 * Strings are trimmed, `required` defaults to false, and unknown properties
 * are dropped.
 * @param {unknown} field
 * @param {number} index
 * @param {Set<string>} seenKeys Keys already used, updated as keys are accepted.
 * @param {string[]} errors Collects readable messages.
 * @returns {object|null}
 */
function cleanField(field, index, seenKeys, errors) {
  const where = `fields[${index}]`;

  if (!isPlainObject(field)) {
    errors.push(`${where} must be an object.`);
    return null;
  }

  const startErrors = errors.length;

  const key = typeof field.key === "string" ? field.key.trim() : "";
  if (!key) {
    errors.push(`${where} needs a non-empty "key" string.`);
  } else if (seenKeys.has(key.toLowerCase())) {
    errors.push(`${where} has the key "${key}", which is already used by another field.`);
  } else {
    seenKeys.add(key.toLowerCase());
  }

  const label = typeof field.label === "string" ? field.label.trim() : "";
  if (!label) {
    errors.push(`${where} needs a non-empty "label" string.`);
  }

  const inputType = typeof field.inputType === "string" ? field.inputType.trim().toLowerCase() : "";
  if (!INPUT_TYPES.includes(inputType)) {
    errors.push(
      `${where} has an unsupported "inputType"${
        field.inputType === undefined ? "" : ` "${field.inputType}"`
      }. Use one of: ${INPUT_TYPES.join(", ")}.`
    );
  }

  let required = false;
  if (field.required !== undefined && field.required !== null) {
    if (typeof field.required === "boolean") {
      required = field.required;
    } else {
      errors.push(`${where}.required must be true or false.`);
    }
  }

  const record = { key, label, inputType, required };

  const isChoice = CHOICE_INPUT_TYPES.includes(inputType);
  if (isChoice) {
    if (!Array.isArray(field.options)) {
      errors.push(`${where} is a ${inputType} field, so it needs an "options" array.`);
    } else {
      const options = [];
      const seenOptions = new Set();
      for (const option of field.options) {
        const text = typeof option === "string" ? option.trim() : "";
        if (!text) {
          errors.push(`${where}.options must contain only non-empty strings.`);
          break;
        }
        if (!seenOptions.has(text.toLowerCase())) {
          seenOptions.add(text.toLowerCase());
          options.push(text);
        }
      }
      if (options.length < 2) {
        errors.push(`${where}.options needs at least two different choices.`);
      }
      record.options = options;
    }
  }
  // Options on a non-choice field are ignored rather than rejected.

  return errors.length === startErrors ? record : null;
}

/**
 * Parses and validates a pasted AI form schema response.
 * @param {string} input Raw pasted text.
 * @param {string} expectedType The entity type the schema was requested for.
 * @returns {{ok: true, schema: {type: string, fields: Array<object>}} | {ok: false, errors: string[]}}
 */
export function validateSchema(input, expectedType) {
  const text = typeof input === "string" ? stripCodeFence(input) : "";
  if (!text) {
    return failure(["Paste the AI's JSON response first."]);
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    return failure([`The response is not valid JSON: ${err.message}`]);
  }

  if (!isPlainObject(data)) {
    return failure(["The response must be a single JSON object."]);
  }

  const errors = [];

  const type = typeof data.type === "string" ? data.type.trim() : "";
  if (!type) {
    errors.push('The response needs a non-empty "type" string.');
  } else if (normalize(expectedType) && normalize(type) !== normalize(expectedType)) {
    errors.push(`The response is for type "${type}", but this form is for "${expectedType}".`);
  }

  const fields = [];
  if (!Array.isArray(data.fields)) {
    errors.push('"fields" must be an array.');
  } else if (!data.fields.length) {
    errors.push('"fields" must contain at least one field.');
  } else {
    const seenKeys = new Set();
    data.fields.forEach((field, index) => {
      const cleaned = cleanField(field, index, seenKeys, errors);
      if (cleaned) {
        fields.push(cleaned);
      }
    });
  }

  if (errors.length) {
    return failure(errors);
  }

  // Store the type as requested so later lookups use the same wording.
  const savedType = typeof expectedType === "string" && expectedType.trim() ? expectedType.trim() : type;
  return { ok: true, schema: { type: savedType, fields } };
}