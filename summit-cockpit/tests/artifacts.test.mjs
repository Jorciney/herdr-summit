// The Claude artifacts list as a person sees it, and the hook that fills its index.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { world, reset, mount, find, textOf } from "../../harness/fake/index.mjs";
import { parse, split } from "../mods/summit-artifacts/model.js";

const MOD = new URL("../mods/summit-artifacts/main.js", import.meta.url);
const HOOK = fileURLToPath(new URL("../mods/summit-artifacts/bin/summit-artifact-hook", import.meta.url));
const line = (o) => JSON.stringify(o);
const INDEX = [
  line({ url: "https://claude.ai/artifact/aaa", title: "Upgrade plan", folder: "/w/api/docs", repo: "/w/api", at: Date.now() - 3600000 }),
  line({ url: "https://claude.ai/artifact/bbb", title: "Old title", folder: "/w/web", repo: "/w/web", at: Date.now() - 7200000 }),
  "not json",
  line({ url: "https://evil.example/x", title: "Not an artifact", folder: "/w/api", at: 1 }),
  line({ url: "https://claude.ai/artifact/bbb", title: "Bundle sizes", folder: "/w/web", repo: "/w/web", at: Date.now() - 60000 }),
].join("\n");

beforeEach(() => {
  reset();
  world.spaces = [{ id: "s1", name: "api", active: true, folder: "/w/api", tabs: [{ id: "t1" }] }, { id: "s2", name: "web", active: false, folder: "/w/web", tabs: [{ id: "t2" }] }];
  world.panes = [{ pane: "p1", tab: "t1", terminal: "a1", cwd: "/w/api/src" }, { pane: "p2", tab: "t2", terminal: "a2", cwd: "/w/web" }];
  world.files[`${world.home}/data/summit-artifacts/index.jsonl`] = INDEX;
  world.exec = (cmd, args, o) => (cmd === "git" ? { code: 0, stdout: `${o.cwd.split("/").slice(0, 3).join("/")}\n`, stderr: "" } : null);
});

test("the index: a later line for a page replaces the earlier one; other lines are skipped; newest first", () => {
  assert.deepEqual(parse(INDEX).map((e) => e.title), ["Bundle sizes", "Upgrade plan"]);
});

test("a space's artifacts are those published from its repository or its folder", () => {
  const all = parse(INDEX);
  assert.deepEqual(split(all, { folder: "/w/api/src", repo: "/w/api" }).here.map((e) => e.title), ["Upgrade plan"]);
  assert.deepEqual(split(all, { folder: "/w/api", repo: null }).here.map((e) => e.title), ["Upgrade plan"]);
  assert.deepEqual(split(all, { folder: "/w/apix", repo: null }).here, []);
});

test("it lists the shown space's artifacts, and the others only when asked", async () => {
  const view = await mount(MOD, null);
  view.render(); await view.settle();
  assert.match(textOf(view.render()), /Upgrade plan/);
  assert.doesNotMatch(textOf(view.render()), /Bundle sizes/);
  await view.click("artifacts-others");
  assert.match(textOf(view.render()), /Bundle sizes/);
});

test("a click opens the page in the browser", async () => {
  const view = await mount(MOD, null);
  view.render(); await view.settle();
  await view.click("artifact-here-0");
  assert.deepEqual(world.execs.find((e) => e.cmd === "open")?.args, ["https://claude.ai/artifact/aaa"]);
});

test("with nothing published it says so", async () => {
  world.files = {};
  const view = await mount(MOD, null);
  assert.match(textOf(view.render()), /None yet/);
});

test("the hook records a published page with its title and where the agent was working", () => {
  const home = mkdtempSync(join(tmpdir(), "summit-artifacts-"));
  try {
    const run = (input) => execFileSync(HOOK, { input: JSON.stringify(input), env: { ...process.env, HERDR_APP_HOME: home }, encoding: "utf8" });
    run({ tool_name: "mcp__claude-artifacts__publish_version", cwd: home, tool_input: { title: "Upgrade plan", content: "<!DOCTYPE html>" },
      tool_response: [{ type: "text", text: '{"slug":"x","url":"https://claude.ai/artifact/CsRgnabHiwFx","read":"owner"}' }] });
    run({ tool_name: "mcp__claude-artifacts__get_artifact", cwd: home, tool_input: {}, tool_response: "nothing published" });
    run("not what a hook sends");
    const lines = readFileSync(join(home, "data/summit-artifacts/index.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(lines.length, 1);
    assert.equal(lines[0].url, "https://claude.ai/artifact/CsRgnabHiwFx");
    assert.equal(lines[0].title, "Upgrade plan");
    assert.equal(lines[0].folder, home);
    assert.ok(lines[0].at > 0);
  } finally { rmSync(home, { recursive: true, force: true }); }
});
