{
  "tasks": [
    {
      "path": "js/db.js",
      "action": "modify",
      "description": "Add a getAllExtractions helper that reads all entities, subjects, objects and actions in one read-only transaction",
      "needsFileContent": true,
      "needsMetadata": false,
      "confident": true
    },
    {
      "path": "js/entity-tree.js",
      "action": "create",
      "description": "Add a module that renders a collapsible tree (type, entity merged by name, related actions, source entry links) with empty and error states, where a link scrolls to, focuses and highlights its entry card",
      "needsFileContent": true,
      "needsMetadata": false,
      "confident": true
    },
    {
      "path": "index.html",
      "action": "modify",
      "description": "Split the page into two panes, with an entity tree container on the left and the add button, entry form and entry list on the right",
      "needsFileContent": true,
      "needsMetadata": false,
      "confident": true
    },
    {
      "path": "js/main.js",
      "action": "modify",
      "description": "Render the entity tree on load and re-render it on the \"extraction-saved\" event",
      "needsFileContent": true,
      "needsMetadata": false,
      "confident": true
    },
    {
      "path": "css/styles.css",
      "action": "modify",
      "description": "Widen the app, add a responsive two-pane layout, style the tree and highlighted entry card, and keep the global ul and li styles from affecting the tree",
      "needsFileContent": true,
      "needsMetadata": false,
      "confident": true
    }
  ]
}