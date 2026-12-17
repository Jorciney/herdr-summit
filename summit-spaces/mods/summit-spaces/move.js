// Moving a session to another space: Herdr has no command for it, but a terminal shows where its
// labels say (herdr.space, herdr.tab), once it has no pane. So: take the pane away (terminal.park,
// the terminal keeps running), then label it for the other space and a tab id Herdr doesn't know,
// which becomes a new tab there. Every terminal of a dragged tab gets the same new tab. Labels
// hold ids of their own machine, so this moves between spaces of this computer only.

const hex = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join("");
// A tab id as Herdr makes them.
export const newTabId = () => `tb${hex(32)}`;

// Why a session of `from` can't go to `to`: null when it can.
export function refusal(from, to) {
  if (!from || !to || from.id === to.id) return "same";
  if ((from.machine ?? null) !== null || (to.machine ?? null) !== null) return "Sessions move between spaces on this computer only.";
  return null;
}

// Moves `s` (a row of sessionsOf) to the space `to`. `api`: { run, hc, panes, spaces, sleep }.
// Resolves to null, or to what went wrong after giving the terminals their panes back.
export async function moveSession(s, to, api) {
  const terminals = s.terminals ?? [], tab = newTabId();
  for (const terminal of terminals) api.run("terminal.park", { terminal });
  // Parking is acknowledged first and done after the core replies: wait until the panes are gone.
  for (let i = 0; i < 40 && api.panes().some((p) => terminals.includes(p.terminal)); i++) await api.sleep(100);
  let failed = null;
  for (const terminal of terminals) {
    const r = await api.hc(["label", terminal, `herdr.space=${to.id}`, `herdr.tab=${tab}`]).catch((e) => ({ code: 1, stderr: String(e?.message ?? e) }));
    if (r.code !== 0) { failed = (r.stderr || r.stdout || "").trim() || "herdr-core refused."; break; }
  }
  if (failed) {
    for (const terminal of terminals) api.run("terminal.keep", { terminal, place: "tab" });
    return failed;
  }
  if (s.keeps) {
    // The new tab has Herdr's name until it is there to rename.
    for (let i = 0; i < 40 && !api.spaces().some((w) => (w.tabs ?? []).some((t) => t.id === tab)); i++) await api.sleep(100);
    api.run("tab.rename", { id: tab, name: s.keeps });
  }
  return null;
}
