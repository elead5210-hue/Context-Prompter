{
  "tasks": [
    {
      "path": "js/entry-list.js",
      "action": "modify",
      "description": "Restructure each entry card so it contains a fixed actions area and a separate scrollable text body element instead of putting the text directly in the li",
      "needsFileContent": true,
      "needsMetadata": false,
      "confident": true
    },
    {
      "path": "css/styles.css",
      "action": "modify",
      "description": "Make entry cards position: relative with a constrained text body max-height and overflow-y auto, and reserve a fixed top-right actions area",
      "needsFileContent": true,
      "needsMetadata": false,
      "confident": true
    }
  ]
}