// FILE: js/schema-prompt-builder.js
// Builds the AI prompt used to generate a basic data capture form for an
// entity type. Plain ES module; no bundler or transpiler required.
//
// The response shape defined here is what the schema validator and the entity
// details form are expected to work with.

/**
 * Input types a form field may use.
 */
export const INPUT_TYPES = [
  "text",
  "textarea",
  "number",
  "date",
  "email",
  "url",
  "tel",
  "checkbox",
  "select",
  "radio",
];

/**
 * Input types that must supply a non-empty `options` list.
 */
export const CHOICE_INPUT_TYPES = ["select", "radio"];

/**
 * The JSON shape the AI must respond with.
 */
export const SCHEMA_RESPONSE_SHAPE = {
  type: "string - the entity type this form is for, exactly as given under ENTITY TYPE",
  fields: [
    {
      key: "string - unique, lower_snake_case identifier for the field",
      label: "string - short human-readable label shown next to the input",
      inputType: `string - one of: ${INPUT_TYPES.join(", ")}`,
      required: "boolean - true if the field is essential to describe the entity",
      options:
        "array of strings - the choices to offer; ONLY for select and radio fields, omit for every other input type",
    },
  ],
};

const INSTRUCTION = [
  "You are a form design assistant.",
  "Design a basic, generic data capture form for the entity type given under ENTITY TYPE.",
  "The form will be used to record details about individual entities of that type, so only include fields that would apply to most of them. Do not include fields that are specific to one particular entity.",
  "Keep the form short and practical: roughly 5 to 10 fields. Do not include a field for the entity's name, because it is already known.",
  `Every field must use one of these input types: ${INPUT_TYPES.join(", ")}.`,
  `Fields with input type ${CHOICE_INPUT_TYPES.join(" or ")} must include an \`options\` array of at least two short strings. Do not include \`options\` on any other field.`,
  "Every field must have a unique `key` written in lower_snake_case, a short `label`, an `inputType` and a `required` flag.",
  "Respond with ONLY a single valid JSON object that follows the shape under RESPONSE SHAPE. Do not include any explanation, commentary or code fence.",
].join("\n");

/**
 * Builds the full prompt for an entity type.
 * @param {string} type The entity type, for example "person" or "place".
 * @returns {string} Prompt text ready to paste into an AI.
 */
export function buildSchemaPrompt(type) {
  const typeName = typeof type === "string" ? type.trim() : "";

  return [
    "INSTRUCTION",
    INSTRUCTION,
    "",
    "ENTITY TYPE",
    typeName,
    "",
    "RESPONSE SHAPE",
    JSON.stringify(SCHEMA_RESPONSE_SHAPE, null, 2),
  ].join("\n");
}