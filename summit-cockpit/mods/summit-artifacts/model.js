// The Claude artifacts list's model, with no Herdr imports so tests can run it with node.
// The index (data/summit-artifacts/index.jsonl in the Herdr home) holds one JSON object per line:
// { url, title, folder (where the agent that published it was working), repo (that folder's git
// top level, or null), at (ms) }. bin/summit-artifact-hook appends a line each time an agent
// publishes; a later line for the same url replaces the earlier one.

export function parse(text) {
  const byUrl = new Map();
  for (const line of (text ?? "").split("\n")) {
    if (!line.trim()) continue;
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    if (!e || typeof e.url !== "string" || !/^https:\/\/claude\.ai\//.test(e.url)) continue;
    const before = byUrl.get(e.url);
    byUrl.set(e.url, { url: e.url, title: String(e.title || before?.title || "Untitled"), folder: e.folder ?? before?.folder ?? null, repo: e.repo ?? before?.repo ?? null, at: Number(e.at) || before?.at || 0 });
  }
  return [...byUrl.values()].sort((a, b) => b.at - a.at);
}

const within = (path, dir) => Boolean(path && dir) && (path === dir || path.startsWith(dir.replace(/\/+$/, "") + "/"));

// The entries of the shown space (published from its repository, or from its folder or one inside
// it), and the rest. `folder`: where the space is; `repo`: its git top level, or null.
export function split(entries, { folder, repo }) {
  const here = [], other = [];
  for (const e of entries) {
    const mine = (repo && (e.repo === repo || within(e.folder, repo))) || within(e.folder, folder);
    (mine ? here : other).push(e);
  }
  return { here, other };
}

export function age(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

// What the folder of an entry is called in the list of other spaces' artifacts.
export const place = (e) => (e.repo ?? e.folder ?? "").replace(/\/+$/, "").split("/").pop() || "";
