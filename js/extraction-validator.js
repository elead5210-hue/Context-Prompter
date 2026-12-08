// FILE: js/extraction-validator.js
// Parses and validates the AI's JSON response before it is saved.
// Plain ES module; no bundler or transpiler required.
//
// The accepted shape matches RESPONSE_SCHEMA in prompt-builder.js and what
// saveExtraction() in db.js expects: items reference each other by name.

const MAX_ERRORS = 10;

// For each list: the field every item must have, the optional string fields,
// and the fields that refer by name to an item in another list.
const SECTIONS = {
  entities: { required: "name", optional: ["type"], references: {} },
  subjects: { required: "name", optional: ["entity"], references: { entity: "entities" } },
  objects: { required: "name", optional: ["entity"], references: { entity: "entities" } },
  actions: {
    required: "verb",
    optional: ["subject", "object", "sentence"],
    references: { subject: "subjects", object: "objects" },
  },
};

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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

/**
 * Validates one list and returns cleaned copies of its items. Strings are
 * trimmed; missing, null or blank optional fields become null; unknown
 * fields are dropped.
 * @param {string} section Key of SECTIONS.
 * @param {unknown} list
 * @param {string[]} errors Collects readable messages.
 * @returns {Array<object>}
 */
function cleanSection(section, list, errors) {
  const { required, optional } = SECTIONS[section];

  if (!Array.isArray(list)) {
    errors.push(`"${section}" must be an array.`);
    return [];
  }

  const cleaned = [];
  list.forEach((item, index) => {
    const where = `${section}[${index}]`;

    if (!isPlainObject(item)) {
      errors.push(`${where} must be an object.`);
      return;
    }

    const value = typeof item[required] === "string" ? item[required].trim() : "";
    if (!value) {
      errors.push(`${where} needs a non-empty "${required}" string.`);
      return;
    }

    const record = { [required]: value };
    for (const field of optional) {
      const raw = item[field];
      if (raw === undefined || raw === null) {
        record[field] = null;
      } else if (typeof raw === "string") {
        const trimmed = raw.trim();
        // Some AIs write the string "null" instead of a JSON null.
        record[field] = trimmed && trimmed.toLowerCase() !== "null" ? trimmed : null;
      } else {
        errors.push(`${where}.${field} must be a string or null.`);
        record[field] = null;
      }
    }
    cleaned.push(record);
  });

  return cleaned;
}

/**
 * Checks that every by-name reference points at an item that exists. Names
 * are compared ignoring case, as saveExtraction() does.
 * @param {object} result Cleaned result.
 * @param {string[]} errors
 */
function checkReferences(result, errors) {
  const names = {};
  for (const section of ["entities", "subjects", "objects"]) {
    names[section] = new Set(result[section].map((item) => item.name.toLowerCase()));
  }

  for (const [section, { references }] of Object.entries(SECTIONS)) {
    result[section].forEach((item) => {
      for (const [field, target] of Object.entries(references)) {
        const name = item[field];
        if (name !== null && !names[target].has(name.toLowerCase())) {
          const label = item.name ?? item.verb;
          errors.push(`"${label}" in ${section} refers to "${name}", which is not in ${target}.`);
        }
      }
    });
  }
}

function failure(errors) {
  const shown = errors.slice(0, MAX_ERRORS);
  if (errors.length > MAX_ERRORS) {
    shown.push(`...and ${errors.length - MAX_ERRORS} more problems.`);
  }
  return { ok: false, errors: shown };
}

/**
 * Parses and validates a pasted AI response.
 * @param {string} input Raw pasted text.
 * @returns {{ok: true, result: {entities: Array<object>, subjects: Array<object>, objects: Array<object>, actions: Array<object>}} | {ok: false, errors: string[]}}
 */
export function validateExtraction(input) {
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
  const result = {};
  for (const section of Object.keys(SECTIONS)) {
    result[section] = cleanSection(section, data[section], errors);
  }

  // Only check references once the items themselves are sound, so one bad
  // item does not also produce a string of "not found" messages.
  if (!errors.length) {
    checkReferences(result, errors);
  }

  // Saving replaces earlier results, so an empty response must not pass.
  if (!errors.length && Object.values(result).every((list) => !list.length)) {
    errors.push("The response contains no entities, subjects, objects or actions.");
  }

  return errors.length ? failure(errors) : { ok: true, result };
}