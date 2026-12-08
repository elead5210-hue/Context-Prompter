// FILE: js/entity-state.js
// Shared entity state helper. An entity is in one of three states, based on
// whether its type has a saved form schema and whether the saved details
// complete that form:
//   1 - Unprocessed       the type has no schema
//   2 - Form available    the type has a schema, but the details are not complete
//   3 - Details Captured  every field in the current schema has an answer
// Plain ES module; no bundler or transpiler required.

import { normalizeTypeKey } from "./db.js";

export const STATE_UNPROCESSED = 1;
export const STATE_FORM_AVAILABLE = 2;
export const STATE_DETAILS_CAPTURED = 3;

/** Display label for each state. */
export const ENTITY_STATE_LABELS = {
  [STATE_UNPROCESSED]: "1 - Unprocessed",
  [STATE_FORM_AVAILABLE]: "2 - Form available",
  [STATE_DETAILS_CAPTURED]: "3 - Details Captured",
};

/**
 * Builds the key that details records are stored under. Must match the key
 * saveEntityDetails() in db.js uses: normalized type and entity name.
 * @param {string} type
 * @param {string} name
 * @returns {string}
 */
export function entityDetailsKey(type, name) {
  const nameKey = typeof name === "string" ? name.trim().toLowerCase() : "";
  return `${normalizeTypeKey(type)}::${nameKey}`;
}

/**
 * Indexes schema records by their normalized type key.
 * @param {Array<object>} records From getAllFormSchemas().
 * @returns {Map<string, object>}
 */
export function indexSchemas(records) {
  return new Map((records ?? []).map((record) => [record.typeKey, record]));
}

/**
 * Indexes details records by their stored key (`typeKey::nameKey`).
 * @param {Array<object>} records From getAllEntityDetails().
 * @returns {Map<string, object>}
 */
export function indexDetails(records) {
  return new Map((records ?? []).map((record) => [record.key, record]));
}

/**
 * Whether a field has an answer. A checkbox counts as answered whenever it
 * holds a boolean, so an unchecked box is a valid answer. Every other input
 * needs a non-blank value (the number 0 counts as filled).
 * @param {{ inputType?: string }} field A schema field.
 * @param {unknown} value The saved value for that field.
 * @returns {boolean}
 */
export function isFieldFilled(field, value) {
  if (field?.inputType === "checkbox") {
    return typeof value === "boolean";
  }
  if (typeof value === "number") {
    return Number.isFinite(value);
  }
  if (typeof value === "string") {
    return value.trim() !== "";
  }
  return false;
}

/**
 * Whether the saved values answer every field of the schema.
 * @param {{ fields?: Array<object> }} schema
 * @param {object} [values] Saved values keyed by field key.
 * @returns {boolean}
 */
export function areDetailsComplete(schema, values) {
  const fields = Array.isArray(schema?.fields) ? schema.fields : [];
  if (!fields.length) {
    return false;
  }
  return fields.every((field) => isFieldFilled(field, values?.[field.key]));
}

/**
 * Works out an entity's state. Details saved against an older version of the
 * form only count if they still answer every field of the current schema.
 * @param {object|null|undefined} schemaRecord The saved schema record for the
 *   entity's type (from getFormSchema / getAllFormSchemas), if any.
 * @param {object|null|undefined} detailsRecord The saved details record for the
 *   entity (from getEntityDetails / getAllEntityDetails), if any.
 * @returns {1 | 2 | 3}
 */
export function getEntityState(schemaRecord, detailsRecord) {
  if (!schemaRecord?.schema) {
    return STATE_UNPROCESSED;
  }
  return areDetailsComplete(schemaRecord.schema, detailsRecord?.values)
    ? STATE_DETAILS_CAPTURED
    : STATE_FORM_AVAILABLE;
}