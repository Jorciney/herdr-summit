// The Summit Cockpit layout: Summit's window with its work area as one screen among Cockpit's.
// It must stay Summit's (same sidebar, tab bar, panes, panel and status row), and keep the ids
// that the tab bar (summit-tabs) and Cockpit's own navigation go by.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const load = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const layout = load("../layouts/summit-cockpit.json"), summit = load("../../summit/layouts/summit.json");
const find = (node, id) => (node?.id === id ? node : (node?.children ?? []).map((c) => find(c, id)).find(Boolean) ?? null);

test("the sidebar, tab bar, panes, side panel and status row are Summit's own", () => {
  for (const id of ["sidebar", "tabs", "main", "files", "graph", "status"]) assert.deepEqual(find(layout, id), find(summit, id), id);
  // The panel is Summit's, with one more view: Artifacts.
  const without = (panel) => JSON.parse(JSON.stringify(panel, (k, v) => (k === "children" && Array.isArray(v) ? v.filter((c) => c.id !== "show") : v)));
  assert.deepEqual(without(find(layout, "panel")), find(summit, "panel"));
  for (const key of ["link_handlers", "terminal_padding", "titlebar", "traffic_lights", "divider", "background", "cloned_from"]) assert.deepEqual(layout[key], summit[key], key);
});

test("the screens are a stack `center`: Home first, Work with the panes and the panel, then Inbox, To-do and Runbook", () => {
  const center = find(layout, "center");
  assert.equal(center.type, "stack");
  assert.deepEqual(center.children.map((c) => c.id), ["home", "work", "inbox", "todo", "runbook"]);
  assert.equal(center.active, "home");
  assert.deepEqual(find(layout, "work").children.map((c) => c.id), ["main", "panel"]);
});

test("each Cockpit screen is Cockpit's view of that name", () => {
  assert.deepEqual(find(layout, "home-board").content, { mod: "cockpit", props: { app: "home" } });
  for (const app of ["inbox", "todo", "runbook"]) assert.deepEqual(find(layout, app).content, { mod: "cockpit", props: { app } });
});

test("the panel's third view, Artifacts: what the agent shows (Cockpit's Show, under Cockpit's id) over the Claude artifacts list", () => {
  assert.deepEqual(find(layout, "panel-body").children.map((c) => c.id), ["files", "graph", "show"]);
  assert.deepEqual(find(layout, "show").children.map((c) => c.content), [{ mod: "cockpit", props: { app: "show" } }, { mod: "summit-artifacts" }]);
});

test("it has its own title and picture, and every id is used once", () => {
  assert.equal(layout.title, "Summit Cockpit");
  assert.equal(layout.preview, "layouts/summit-cockpit.svg");
  const ids = [];
  (function walk(n) { ids.push(n.id); (n.children ?? []).forEach(walk); })(layout);
  assert.equal(new Set(ids).size, ids.length);
});
