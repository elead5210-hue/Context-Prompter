// FILE: js/prompt-builder.js
// Builds the AI prompt used to extract entities from an entry.
// Plain ES module; no bundler or transpiler required.
//
// The response schema matches what saveExtraction() in db.js expects:
// items reference each other by name.

/**
 * The JSON shape the AI must respond with.
 */
export const RESPONSE_SCHEMA = {
  entities: [
    {
      name: "string - canonical name of the entity (person, place, organization, thing, concept)",
      type: "string - short category such as person, place, organization, thing, concept, event",
    },
  ],
  subjects: [
    {
      name: "string - the subject as it appears in the sentence",
      entity: "string - name of the entity (from `entities`) this subject refers to",
    },
  ],
  objects: [
    {
      name: "string - the object as it appears in the sentence",
      entity: "string - name of the entity (from `entities`) this object refers to",
    },
  ],
  actions: [
    {
      verb: "string - the action, event or verb",
      subject: "string - name of the subject (from `subjects`) performing the action, or null",
      object: "string - name of the object (from `objects`) receiving the action, or null",
      sentence: "string - the sentence the action was taken from",
    },
  ],
};

const INSTRUCTION = [
  "You are an information extraction assistant.",
  "Read the entry provided under ENTRY and identify all of the entities it mentions.",
  "Work through the entry sentence by sentence. For each sentence, identify the subject, the object and the verb (the action or event).",
  "Record every distinct entity once in `entities`, and make each subject and object point to the entity it refers to using the `entity` field.",
  "Record each verb in `actions`, linking it to its subject and object by name. Use null when a sentence has no subject or no object.",
  "Only use information found in the entry. Do not invent entities, subjects, objects or actions.",
  "Respond with ONLY a single valid JSON object that follows the schema under RESPONSE SCHEMA. Do not include any explanation, commentary or code fence.",
].join("\n");

/**
 * Builds the full prompt for an entry.
 * @param {{ text?: string } | string} entry The entry object, or its text.
 * @returns {string} Prompt text ready to paste into an AI.
 */
export function buildPrompt(entry) {
  const text =
    typeof entry === "string"
      ? entry
      : entry && typeof entry.text === "string"
        ? entry.text
        : "";

  return [
    "INSTRUCTION",
    INSTRUCTION,
    "",
    "ENTRY",
    '"""',
    text,
    '"""',
    "",
    "RESPONSE SCHEMA",
    JSON.stringify(RESPONSE_SCHEMA, null, 2),
  ].join("\n");
}