{
  "tasks": [
    {
      "path": "js/prompt-builder.js",
      "action": "create",
      "description": "Add a module that builds the AI prompt text from an entry: the entity-extraction instruction, the entry text as context, and the required JSON response schema",
      "needsFileContent": true,
      "needsMetadata": false,
      "confident": true
    },
    {
      "path": "js/prompt-dialog.js",
      "action": "create",
      "description": "Add a module that shows a generated prompt in a dialog with a read-only text area, a copy-to-clipboard button with feedback, and a close button",
      "needsFileContent": true,
      "needsMetadata": false,
      "confident": true
    },
    {
      "path": "js/entry-list.js",
      "action": "modify",
      "description": "Add a generate-prompt button to each entry card's actions area that builds the prompt for that entry and opens the prompt dialog",
      "needsFileContent": true,
      "needsMetadata": false,
      "confident": true
    },
    {
      "path": "css/styles.css",
      "action": "modify",
      "description": "Add styles for the generate-prompt button, the prompt dialog, its read-only text area and its action buttons",
      "needsFileContent": true,
      "needsMetadata": false,
      "confident": true
    }
  ]
}