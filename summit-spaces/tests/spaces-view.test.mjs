// The Spaces list as a person sees it: spaces with their sessions, groups as folders above the rest,
// opening and closing a group, dragging a space into one, the shown space opening its group, the
// menus it opens, Herdr's order following the groups, and New space here.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { world, reset, mount, find, textOf } from "../../harness/fake/index.mjs";

const MOD = new URL("../mods/summit-spaces/main.js", import.meta.url);
beforeEach(() => reset());

const zsh = { key: "shell", name: "zsh", shell: true };
const claude = { key: "claude", name: "Claude Code", agent: true };

// Spaces by name, the first one shown; each has one tab with a shell, and "api" an agent too.
function world_(names, groups = null) {
  world.spaces = names.map((name, i) => ({ id: `s${i + 1}`, name, named: true, active: i === 0, folder: `/w/${name}`, machine: null, status: "idle",
    tabs: [{ id: `t${i + 1}`, index: 1, name: "1", named: false, active: true }] }));
  world.panes = names.map((name, i) => ({ pane: `p${i + 1}`, tab: `t${i + 1}`, space: `s${i + 1}`, terminal: `a${i + 1}`, cwd: `/w/${name}`, program: zsh, status: "idle" }));
  world.panes.push({ pane: "pa", tab: "t1", space: "s1", terminal: "ag", cwd: "/w/api", program: claude, status: "working" });
  world.agents = [{ address: "ag", tab: "t1", pane: "pa", space: "s1", program: claude, title: "✳ Fix the login", status: "working", since: Date.now() }];
  world.focused = { space: "s1", tab: "t1", pane: "p1", terminal: "a1" };
  if (groups) world.shared["summit-spaces.groups"] = groups;
}
const show = (i) => {
  world.spaces = world.spaces.map((s, k) => ({ ...s, active: k === i }));
  world.focused = { space: world.spaces[i].id, tab: `t${i + 1}`, pane: `p${i + 1}`, terminal: `a${i + 1}` };
};
const text = (view) => textOf(view.render());
// A press and release on the same element, as a click on a row or a group's header is handled.
const click = async (view, id) => { await view.trigger(id, "on_mouse_down:left"); await view.trigger(id, "on_mouse_up:left"); };

test("each space is listed with its sessions under it", async () => {
  world_(["api", "web"]);
  const view = await mount(MOD, null);
  assert.ok(find(view.render(), "space-s1") && find(view.render(), "space-s2"));
  assert.match(textOf(find(view.render(), "space-s1")), /api/);
  assert.match(text(view), /Fix the login/);
});

test("clicking the shown space folds its sessions away, and again opens them", async () => {
  world_(["api", "web"]);
  const view = await mount(MOD, null);
  await click(view, "space-s1");
  assert.doesNotMatch(text(view), /Fix the login/);
  await click(view, "space-s1");
  assert.match(text(view), /Fix the login/);
});

test("clicking another space shows it", async () => {
  world_(["api", "web"]);
  const view = await mount(MOD, null);
  await click(view, "space-s2");
  assert.deepEqual(world.runs.find((r) => r.name === "space.select")?.args, { id: "s2" });
});

const TWO = { groups: [{ id: "g1", name: "Work", machine: null }, { id: "g2", name: "Play", machine: null }], of: { s2: "g1", s3: "g2" } };

test("groups come first, with their spaces and a count, then the spaces in none", async () => {
  world_(["api", "web", "docs"], TWO);
  const view = await mount(MOD, null);
  assert.match(textOf(find(view.render(), "group-g1")), /Work\s+1/);
  assert.match(text(view), /Work.*web.*Play.*docs.*api/s);
});

test("Herdr's order follows the groups (so ⌃1… do too)", async () => {
  world_(["api", "web", "docs"], TWO);
  const view = await mount(MOD, null);
  view.render();
  assert.deepEqual(world.runs.filter((r) => r.name === "space.move").map((r) => r.args), [{ id: "s2", index: 1 }, { id: "s3", index: 2 }]);
});

test("a click on a group's header closes it, and another opens it", async () => {
  world_(["api", "web", "docs"], TWO);
  const view = await mount(MOD, null);
  await click(view, "group-g1");
  assert.equal(find(view.render(), "space-s2"), null);
  await click(view, "group-g1");
  assert.ok(find(view.render(), "space-s2"));
});

test("a closed group calls for you when a space in it is blocked", async () => {
  world_(["api", "web", "docs"], TWO);
  const view = await mount(MOD, null);
  await click(view, "group-g1");
  const quiet = textOf(find(view.render(), "group-g1"));
  world.spaces[1].status = "blocked";
  assert.notEqual(textOf(find(view.render(), "group-g1")), quiet);
});

test("showing a space opens its group", async () => {
  world_(["api", "web", "docs"], TWO);
  const view = await mount(MOD, null);
  await click(view, "group-g1");
  assert.equal(find(view.render(), "space-s2"), null);
  show(1);
  assert.ok(find(view.render(), "space-s2"));
});

test("dragging a space onto a group's header puts it in that group", async () => {
  world_(["api", "web", "docs"], TWO);
  const view = await mount(MOD, null);
  await view.trigger("space-s1", "on_mouse_down:left");
  await view.trigger("group-g2", "on_mouse_move");
  await view.trigger("group-g2", "on_mouse_up:left");
  assert.equal(world.shared["summit-spaces.groups"].of.s1, "g2");
});

test("dropping a space among another group's spaces puts it in that group too", async () => {
  world_(["api", "web", "docs"], TWO);
  const view = await mount(MOD, null);
  await view.trigger("space-s1", "on_mouse_down:left");
  await view.trigger("space-s2", "on_mouse_move");
  await view.trigger("space-s2", "on_mouse_up:left");
  assert.equal(world.shared["summit-spaces.groups"].of.s1, "g1");
  assert.ok(world.runs.some((r) => r.name === "space.move" && r.args.id === "s1"));
});

test("dragging a group onto another moves it there", async () => {
  world_(["api", "web", "docs"], TWO);
  const view = await mount(MOD, null);
  await view.trigger("group-g2", "on_mouse_down:left");
  await view.trigger("group-g1", "on_mouse_move");
  await view.trigger("group-g1", "on_mouse_up:left");
  assert.deepEqual(world.shared["summit-spaces.groups"].groups.map((g) => g.name), ["Play", "Work"]);
});

test("right-clicks open the space's and the group's menus; the folder button asks a new group's name", async () => {
  world_(["api", "web"], TWO);
  const view = await mount(MOD, null);
  await view.trigger("space-s1", "on_mouse_down:right");
  await view.trigger("group-g1", "on_mouse_down:right");
  await view.click("group-new");
  assert.deepEqual(world.overlays.map((o) => [o.mod, o.kind, o.props.view, o.props.id ?? o.props.action]),
    [["summit-spaces-menu", "popup", "space", "s1"], ["summit-spaces-menu", "popup", "group", "g1"], ["summit-spaces-menu", "dialog", "name", "new"]]);
});

test("New space here: the next new space goes into that group", async () => {
  world_(["api", "web"], TWO);
  const view = await mount(MOD, null);
  world.shared["summit-spaces.groups.pending"] = { group: "g2", known: ["s1", "s2"], at: Date.now() };
  world.spaces.push({ id: "s9", name: "fresh", active: false, folder: "/w/fresh", machine: null, status: "idle", tabs: [] });
  view.view.checkNew(view.cx);   // what its 250 ms timer does
  assert.equal(world.shared["summit-spaces.groups"].of.s9, "g2");
  assert.equal(world.shared["summit-spaces.groups.pending"], null);
});

// A press on a session, the pointer over another space, and a release there.
const dragSession = async (view, session, onto) => {
  await view.trigger(`session-${session}`, "on_mouse_down:left");
  await view.trigger(onto, "on_mouse_move");
  await view.trigger(onto, "on_mouse_up:left");
  // The fake's panes and tabs never change: the move waits its longest for both, a turn at a time.
  for (let i = 0; i < 6; i++) await view.settle();
};
const labels = () => world.execs.filter((e) => e.cmd === "hc" && e.args[0] === "label").map((e) => e.args);

test("dragging an agent onto another space moves its terminal there, as a new tab", async () => {
  world_(["api", "web"]);
  const view = await mount(MOD, null);
  await dragSession(view, "ag", "space-s2");
  assert.deepEqual(world.runs.filter((r) => r.name === "terminal.park").map((r) => r.args), [{ terminal: "ag" }]);
  assert.equal(labels().length, 1);
  const [, terminal, space, tab] = labels()[0];
  assert.equal(terminal, "ag");
  assert.equal(space, "herdr.space=s2");
  assert.match(tab, /^herdr\.tab=tb[0-9a-f]{32}$/);
});

test("dragging a terminal's row moves every terminal of its tab, together", async () => {
  world_(["api", "web"]);
  world.panes.push({ pane: "p2b", tab: "t2", space: "s2", terminal: "a2b", cwd: "/w/web", program: zsh, status: "idle" });
  const view = await mount(MOD, null);
  await dragSession(view, "t2", "space-s1");
  assert.deepEqual(world.runs.filter((r) => r.name === "terminal.park").map((r) => r.args.terminal).sort(), ["a2", "a2b"]);
  assert.deepEqual(labels().map((a) => a[1]).sort(), ["a2", "a2b"]);
  assert.equal(new Set(labels().map((a) => a[3])).size, 1);
  assert.ok(labels().every((a) => a[2] === "herdr.space=s1"));
});

test("a tab you named keeps its name in the other space", async () => {
  world_(["api", "web"]);
  world.spaces[1].tabs[0] = { ...world.spaces[1].tabs[0], name: "server", named: true };
  const view = await mount(MOD, null);
  await dragSession(view, "t2", "space-s1");
  const tab = labels()[0][3].slice("herdr.tab=".length);
  assert.deepEqual(world.runs.find((r) => r.name === "tab.rename")?.args, { id: tab, name: "server" });
});

test("dropping a session on another space's session moves it to that space", async () => {
  world_(["api", "web"]);
  const view = await mount(MOD, null);
  await dragSession(view, "ag", "session-t2");
  assert.equal(labels()[0]?.[2], "herdr.space=s2");
});

test("dropping a session on its own space moves nothing", async () => {
  world_(["api", "web"]);
  const view = await mount(MOD, null);
  await dragSession(view, "ag", "space-s1");
  assert.equal(world.runs.filter((r) => r.name === "terminal.park").length, 0);
  assert.equal(labels().length, 0);
});

test("a session can't be dragged to a space on another machine: it says so", async () => {
  world_(["api", "web"]);
  world.spaces[1].machine = "vps";
  const view = await mount(MOD, null);
  await dragSession(view, "ag", "space-s2");
  assert.equal(world.runs.filter((r) => r.name === "terminal.park").length, 0);
  assert.equal(world.notifications.length, 1);
});

test("when the move fails, the terminal gets its pane back and it says so", async () => {
  world_(["api", "web"]);
  world.exec = (cmd, args) => (cmd === "hc" && args[0] === "label" ? { code: 1, stdout: "", stderr: "no such terminal" } : null);
  const view = await mount(MOD, null);
  await dragSession(view, "ag", "space-s2");
  assert.deepEqual(world.runs.find((r) => r.name === "terminal.keep")?.args, { terminal: "ag", place: "tab" });
  assert.equal(world.notifications.at(-1)?.level, "error");
});

// A layout with screens (Summit Cockpit): the terminals are the child "work" of a stack "center".
const screens = (active) => { world.layout = { id: "root", type: "row", children: [{ id: "sidebar", type: "column", size: { px: 268 }, children: [] },
  { id: "center", type: "stack", active, children: [{ id: "home", type: "block", content: { mod: "cockpit" } }, { id: "work", type: "row", children: [] }, { id: "inbox", type: "block", content: { mod: "cockpit" } }] }] }; };
const selects = () => world.runs.filter((r) => r.name === "layout.select").map((r) => r.args);

test("clicking a space while another screen is shown goes to the terminals", async () => {
  world_(["api", "web"]); screens("inbox");
  const view = await mount(MOD, null);
  await click(view, "space-s2");
  assert.deepEqual(selects(), [{ stack: "center", child: "work" }]);
  assert.equal(world.shared["cockpit.app"], "work");
});

test("so does clicking the shown space, without folding its sessions", async () => {
  world_(["api", "web"]); screens("home");
  const view = await mount(MOD, null);
  await click(view, "space-s1");
  assert.deepEqual(selects(), [{ stack: "center", child: "work" }]);
  assert.match(text(view), /Fix the login/);
});

test("and clicking a session", async () => {
  world_(["api", "web"]); screens("inbox");
  const view = await mount(MOD, null);
  await view.trigger("session-ag", "on_mouse_down:left");
  await view.click("session-ag");
  assert.deepEqual(selects(), [{ stack: "center", child: "work" }]);
});

test("on Work, or on a layout without screens, a click selects no screen", async () => {
  world_(["api", "web"]); screens("work");
  const view = await mount(MOD, null);
  await click(view, "space-s2");
  assert.deepEqual(selects(), []);
});
