// FILE: js/tabs.js
// Accessible tab switching for the main navbar.
// Tabs are buttons with role="tab" and a data-tab name; each controls the
// role="tabpanel" element named by its aria-controls attribute.
// Plain ES module; no bundler or transpiler required.

const TAB_SELECTOR = '[role="tab"]';
const TABLIST_SELECTOR = '[role="tablist"]';

let tabs = [];

/**
 * Activates a tab by name: marks it selected, shows its panel and hides the
 * others. Dispatches a "tab-changed" event on the document with the tab name.
 * @param {string} name The tab's data-tab value (e.g. "entity-types").
 * @param {{ focus?: boolean }} [options] Set focus to move focus to the tab.
 * @returns {boolean} True if a tab with that name was found.
 */
export function activateTab(name, { focus = false } = {}) {
  const target = tabs.find((tab) => tab.dataset.tab === name);
  if (!target) {
    return false;
  }

  const changed = target.getAttribute("aria-selected") !== "true";

  for (const tab of tabs) {
    const selected = tab === target;
    tab.setAttribute("aria-selected", String(selected));
    // Roving tabindex: only the selected tab is in the page tab order.
    tab.tabIndex = selected ? 0 : -1;

    const panel = document.getElementById(tab.getAttribute("aria-controls"));
    if (panel) {
      panel.hidden = !selected;
    }
  }

  if (focus) {
    target.focus();
  }
  if (changed) {
    document.dispatchEvent(new CustomEvent("tab-changed", { detail: { tab: name } }));
  }
  return true;
}

function handleKeydown(event) {
  const index = tabs.indexOf(event.currentTarget);
  if (index === -1) {
    return;
  }

  let nextIndex;
  switch (event.key) {
    case "ArrowRight":
    case "ArrowDown":
      nextIndex = (index + 1) % tabs.length;
      break;
    case "ArrowLeft":
    case "ArrowUp":
      nextIndex = (index - 1 + tabs.length) % tabs.length;
      break;
    case "Home":
      nextIndex = 0;
      break;
    case "End":
      nextIndex = tabs.length - 1;
      break;
    default:
      return;
  }

  event.preventDefault();
  activateTab(tabs[nextIndex].dataset.tab, { focus: true });
}

/**
 * Wires up the tabs inside the tablist. Safe to call once at startup.
 * Activates the tab that is already marked aria-selected="true", or the
 * first tab if none is.
 * @param {ParentNode} [root] Where to look for the tablist. Defaults to the document.
 */
export function initTabs(root = document) {
  const tablist = root.querySelector(TABLIST_SELECTOR);
  if (!tablist) {
    console.error("Context-Prompter: tablist not found.");
    return;
  }

  tabs = [...tablist.querySelectorAll(TAB_SELECTOR)];
  if (!tabs.length) {
    console.error("Context-Prompter: no tabs found in the tablist.");
    return;
  }

  for (const tab of tabs) {
    tab.addEventListener("click", () => activateTab(tab.dataset.tab));
    tab.addEventListener("keydown", handleKeydown);
  }

  const initial = tabs.find((tab) => tab.getAttribute("aria-selected") === "true") ?? tabs[0];
  activateTab(initial.dataset.tab);
}