// FILE: js/entity-types.js
// Renders the Entity Types panel: each top-level entity type with its entity
// count, whether a form schema exists, and buttons to generate the schema
// prompt and import the AI's response.
// Plain ES module; no bundler or transpiler required.

import { getAllExtractions, getAllFormSchemas, normalizeTypeKey } from "./db.js";
import { buildEntityModel } from "./entity-model.js";
import { buildSchemaPrompt } from "./schema-prompt-builder.js";
import { showPromptDialog } from "./prompt-dialog.js";
import { showSchemaImportDialog } from "./schema-import-dialog.js";

const CONTAINER_ID = "entity-types";

// Only the latest render may update the page.
let renderCount = 0;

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

function createRow(type, count, hasSchema) {
  const row = createElement("li", "entity-types-row");

  const info = createElement("div", "entity-types-info");
  info.appendChild(createElement("span", "entity-types-name", capitalize(type)));
  info.appendChild(
    createElement(
      "span",
      "entity-types-count",
      `${count} ${count === 1 ? "entity" : "entities"}`
    )
  );
  info.appendChild(
    createElement(
      "span",
      hasSchema ? "entity-types-status entity-types-status-ready" : "entity-types-status",
      hasSchema ? "Form saved" : "No form yet"
    )
  );

  const actions = createElement("div", "entity-types-actions");

  const promptButton = createElement("button", "entity-types-prompt", "Generate prompt");
  promptButton.type = "button";
  promptButton.setAttribute("aria-label", `Generate form prompt for ${type}`);
  promptButton.addEventListener("click", () => showPromptDialog(buildSchemaPrompt(type)));

  const importButton = createElement(
    "button",
    "entity-types-import",
    hasSchema ? "Re-import response" : "Import response"
  );
  importButton.type = "button";
  importButton.setAttribute("aria-label", `Import form response for ${type}`);
  importButton.addEventListener("click", () => showSchemaImportDialog(type));

  actions.append(promptButton, importButton);
  row.append(info, actions);
  return row;
}

/**
 * Loads all extractions and saved schemas and renders the panel, replacing
 * the container's content. Safe to call again to refresh.
 * @param {HTMLElement} [container] Defaults to the element with id "entity-types".
 * @returns {Promise<void>}
 */
export async function renderEntityTypes(container = document.getElementById(CONTAINER_ID)) {
  if (!container) {
    console.error(`Context-Prompter: #${CONTAINER_ID} container not found.`);
    return;
  }

  const renderId = ++renderCount;
  let extraction;
  let schemas;
  try {
    [extraction, schemas] = await Promise.all([getAllExtractions(), getAllFormSchemas()]);
  } catch (err) {
    console.error("Context-Prompter: failed to load entity types.", err);
    if (renderId === renderCount) {
      container.replaceChildren(
        createElement("p", "entity-types-error", "Could not load entity types.")
      );
    }
    return;
  }

  if (renderId !== renderCount) {
    return;
  }

  // Unlinked actions are not a type, so only the groups are listed.
  const { groups } = buildEntityModel(extraction);
  if (!groups.size) {
    container.replaceChildren(
      createElement(
        "p",
        "entity-types-empty",
        "No entities yet. Import an AI response for an entry to see entity types here."
      )
    );
    return;
  }

  const schemaKeys = new Set(schemas.map((record) => record.typeKey));
  const list = createElement("ul", "entity-types-list");
  const types = [...groups.keys()].sort((a, b) => a.localeCompare(b));

  for (const type of types) {
    const hasSchema = schemaKeys.has(normalizeTypeKey(type));
    list.appendChild(createRow(type, groups.get(type).length, hasSchema));
  }

  container.replaceChildren(list);
}