// Changed from Herdr's "tabs" mod (herdr.dev), Apache License 2.0: see LICENSE-herdr.txt. The changes are Summit's (MIT).
import { View, div, svg, image } from "gpui-kit";
import { h_flex, ScrollHandle } from "gpui-base";
import { spaces, panes, run, openOverlay, theme, window, shared, setShared, layout, settings, exec, appHome, readTextFile, watchFolder, checking } from "herdr";

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// Screens: a layout may put the work area (the tab's panes and the side panel) in a stack "center"
// as its child "work", beside other screens such as Cockpit's Home, Inbox, To-do and Runbook. The
// bar then shows a button per screen. A layout without that stack has none.
const SCREENS = "center", WORK = "work";
// The panel's Artifacts view has Cockpit's id for what an agent shows, so Cockpit opens it itself.
const ARTIFACTS = "show";
const SCREEN_NAMES = { home: "Home", work: "Work", inbox: "Inbox", todo: "To-do", runbook: "Runbook" };
const screenName = (id) => SCREEN_NAMES[id] ?? id.replace(/[-_]+/g, " ").replace(/^./, (c) => c.toUpperCase());
// The mod a screen shows, if it is one mod's view.
function modOf(node) {
  if (node?.content?.mod) return node.content.mod;
  for (const child of node?.children ?? []) { const m = modOf(child); if (m) return m; }
  return null;
}
// The layout's screens ({ id, name, on, cockpit }), or none.
function screensOf(root) {
  const stack = find(root, SCREENS);
  if (stack?.type !== "stack" || !(stack.children ?? []).some((c) => c.id === WORK)) return [];
  const active = stack.active ?? stack.children[0]?.id;
  return stack.children.filter((c) => !c.hidden).map((c) => ({ id: c.id, name: screenName(c.id), on: c.id === active, cockpit: c.id !== WORK && modOf(c) === "cockpit" }));
}
// Shows a screen. Cockpit keeps the shown one in shared "cockpit.app" and gives a view of its own
// the keyboard on `cockpit.show:<screen>`, as its own navigation does.
function showScreen(root, id) {
  const all = screensOf(root), to = all.find((x) => x.id === id);
  if (!to) return;
  run("layout.select", { stack: SCREENS, child: id });
  if (all.some((x) => x.cockpit)) setShared("cockpit.app", id);
  if (to.cockpit) run(`cockpit.show:${id}`);
}
// The tab's panes and the side panel are on Work: what acts on them goes there first.
function toWork(root) {
  const all = screensOf(root);
  if (all.length && !all.find((x) => x.id === WORK)?.on) showScreen(root, WORK);
}

// The space's avatar colors, as the Spaces list draws them (shared "space.colors" holds a
// color name or #rrggbb per space).
const MARK = { ansi6: "#22a99a", ansi3: "#e3814f", ansi4: "#5b8def", ansi5: "#8b7cf6", ansi2: "#3fae6a", ansi1: "#d9649a" };
// A leading emoji stays whole in the avatar, as in the Spaces list.
const EMOJI = /^(?:[#*0-9]\uFE0F?\u20E3|\p{Regional_Indicator}{2}|(?:\p{Emoji_Presentation}|(?=[\u{1F000}-\u{1FFFF}])\p{Extended_Pictographic}|\p{Extended_Pictographic}(?=\uFE0F)|\p{Emoji_Modifier_Base}(?=\p{Emoji_Modifier}))\uFE0F?[\p{Emoji_Modifier}\u{E0020}-\u{E007F}]*(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*)(?![\p{Grapheme_Extend}\p{Emoji_Modifier}\u200D])/u;

// The shown space, at the start of the tab bar: its letter on its sidebar color. Its name and
// branch are in the tooltip; a click opens the picker to switch.
function spaceChip(t, space, stop) {
  const color = (shared("space.colors") ?? {})[space.id] ?? "ansi6";
  const fill = color.startsWith("#") ? color : MARK[color] ?? t[color] ?? MARK.ansi6;
  const emoji = EMOJI.exec(space.name)?.[0];
  const name = emoji ? space.name.slice(emoji.length).trim() || space.name : space.name;
  const branch = space.branch && !["main", "master"].includes(space.branch) && space.branch.toLowerCase() !== name.toLowerCase() ? space.branch : null;
  return h_flex().id("space-chip").size(24).flex_none().items_center().justify_center().rounded(6)
    .bg(fill).text_size(12).font_bold().text_color("#ffffff").cursor_pointer().hover(s => s.opacity(0.85))
    .tooltip(`Space: ${space.name}${branch ? ` · ${branch}` : ""}. Click to switch.`)
    .on_mouse_down("left", stop)
    .on_click(() => run("mod.open", { name: "picker" }))
    .child(emoji ?? ([...name][0]?.toUpperCase() ?? "?"));
}

// Same as the agents mod: drops a status glyph, keeps a leading bracket or quote.
const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}\p{Ps}\p{Pi}]+/u, "").replace(/^\[ [!.] \] /, "").trim();

// A tab Herdr named (unnamed, or after its program) follows its agent's live
// title, as the agents list does; a name the person gave stays.
function label(tab, lead) {
  const prog = lead?.program?.name;
  const base = tab.named ? tab.name : prog ?? "Terminal";
  if (!lead?.program?.agent) return base;
  const live = clean(lead.title);
  // clean() would strip a path's leading ~ or /: test the title with only its status glyph gone.
  const path = /^[~/]|^[A-Za-z]:\\/.test((lead.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
  const telling = live && live !== lead.terminal && live !== prog && !path && !live.includes("@") && live.toLowerCase() !== lead.program.key;
  return (tab.name === prog || !tab.named) && telling ? live : base;
}

export default class Tabs extends View {
  init(_props, cx) {
    this.pressed = null;
    this.scroll = ScrollHandle.new();
    try { this.panels = JSON.parse(localStorage.getItem("panels") ?? "{}"); } catch { this.panels = {}; }
    if (!this.panels || typeof this.panels !== "object" || Array.isArray(this.panels)) this.panels = {};
    this.swipe = { acc: 0, steps: 0, at: 0, last: 0 };
    if (!checking()) this.listenForTests(cx);
  }

  // Files and Git open the side panel on their panel, or close it when it's already that one.
  togglePanel(id) {
    const root = layout(), panel = find(root, "panel"), body = find(root, "panel-body");
    const all = screensOf(root), away = all.length > 0 && !all.find((x) => x.id === WORK)?.on;
    toWork(root);
    // From another screen, the button brings the panel along: it never closes one nobody was looking at.
    if (!away && panel && !panel.hidden && body?.active === id) run("layout.hide", { id: "panel" });
    else { run("layout.select", { stack: "panel-body", child: id }); run("layout.show", { id: "panel" }); }
  }

  // The live tests can't click: when the file data/smoke/summit-tabs.on is there (not empty) as the bar
  // starts, it takes [{ op: "panel", id: "files" | "graph" } | { op: "screen", id }] from data/smoke/summit-tabs.json
  // (as a click on Files or Git, or on a screen's button, does) and writes what it shows to data/smoke-state/summit-tabs.json, from
  // the frame that draws it. Otherwise this does nothing.
  listenForTests(cx) {
    const dir = `${appHome()}/data/smoke`;
    cx.spawn(async (cx) => {
      if (!(await readTextFile(`${dir}/summit-tabs.on`).catch(() => null))) return;
      this.testing = true;
      cx.notify();
      for (;;) {
        const r = await exec("sh", ["-c", 'mv "$1/summit-tabs.json" "$1/summit-tabs.taken" 2>/dev/null && cat "$1/summit-tabs.taken" && rm -f "$1/summit-tabs.taken"', "take", dir]).catch(() => null);
        let ops = [];
        try { ops = r?.code === 0 && r.stdout.trim() ? JSON.parse(r.stdout) : []; } catch {}
        for (const op of Array.isArray(ops) ? ops : [ops]) {
          if (op?.op === "panel" && ["files", "graph", ARTIFACTS].includes(op.id)) this.togglePanel(op.id);
          // { op: "screen", id }: as a click on that screen's button.
          else if (op?.op === "screen") showScreen(layout(), op.id);
        }
        cx.notify();
        try { await watchFolder(dir); } catch { return; }
      }
    });
  }

  publish(cx, state) {
    if (!this.testing) return;
    const text = JSON.stringify(state);
    if (text === this.published) return;
    this.published = text;
    cx.timer.after(1, () => exec("sh", ["-c", 'mkdir -p "$(dirname "$2")" && printf %s "$1" > "$2"', "state", text, `${appHome()}/data/smoke-state/summit-tabs.json`]).catch(() => null));
  }

  // One tab per wheel notch. A touchpad or smooth-scrolling mouse sends many
  // small events per gesture: a short swipe or one smoothed notch (about
  // 25 px) switches one tab, a longer swipe keeps going a tab per 60 px, at
  // most one every 100 ms so each shows.
  wheel(e) {
    if (e.delta_lines) {
      if (e.delta_lines.y) run(e.delta_lines.y > 0 ? "tab.prev" : "tab.next");
      return;
    }
    const s = this.swipe, now = Date.now();
    // Phases often arrive only as moves (a macOS touchpad included): a pause
    // or a turn starts a new gesture.
    if (e.touch_phase === "started" || now - s.at > 250 || e.delta.y * s.acc < 0) Object.assign(s, { acc: 0, steps: 0 });
    s.at = now;
    s.acc += e.delta.y;
    const need = s.steps ? 60 : 20;
    if (Math.abs(s.acc) < need || now - s.last < 100) return;
    s.acc -= Math.sign(s.acc) * need;
    s.steps++;
    s.last = now;
    run(e.delta.y > 0 ? "tab.prev" : "tab.next");
  }

  // The side panel is remembered per space: switching shows that space's choice
  // (closed if it never had one), and opening or closing it records it.
  syncPanel(space, panel, body, enabled) {
    if (!space || !panel) return;
    const now = panel.hidden ? null : body?.active ?? null;
    if (space.id !== this.space) {
      const first = this.space === undefined;
      this.space = space.id; this.pending = null;
      if (!(first && !(space.id in this.panels))) {
        const stored = this.panels[space.id] ?? null, want = enabled.includes(stored) ? stored : null;
        if (want !== now) {
          this.pending = { want, until: Date.now() + 1000 };
          if (want) { run("layout.select", { stack: "panel-body", child: want }); run("layout.show", { id: "panel" }); }
          else run("layout.hide", { id: "panel" });
          return;
        }
      }
    }
    // Until the restore lands (or something else won), the old state isn't a choice.
    if (this.pending) {
      if (this.pending.want !== now && Date.now() < this.pending.until) return;
      this.pending = null;
    }
    if (this.panels[space.id] === now) return;
    this.panels[space.id] = now;
    localStorage.setItem("panels", JSON.stringify(this.panels));
  }

  render(cx) {
    const t = theme();
    const space = spaces().find(p => p.active);
    const shown = space?.tabs ?? [];
    const active = shown.findIndex(tab => tab.active);
    const selected = shown[active]?.id;
    if (selected !== this.selected || active !== this.selectedIndex) {
      this.selected = selected;
      this.selectedIndex = active;
      if (active >= 0) this.scroll.scroll_to_item(active);
    }
    const stop = (_e, cx) => cx.stop_propagation();
    const button = (id, label, action) => div().id(id).size(26).flex_none().flex().items_center().justify_center().rounded(6).text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
      .on_mouse_down("left", stop).on_click(action).child(label);
    const item = (c, i) => {
      const lead = panes().find(p => p.tab === c.id && p.program?.agent) ?? panes().find(p => p.tab === c.id);
      const program = lead?.program;
      const name = label(c, lead);
      return h_flex().id(`tab-${c.id}`).h(29).px(10).gap(7).rounded(7).items_center().flex_none().text_size(12.8)
        // A rename or status dot on this or an earlier tab can push the active one out.
        .when(i <= active, el => el.on_size_change((_size, cx) => { this.scroll.scroll_to_item(active); cx.notify(); }))
        .border(1).border_color(c.active ? t.border : t.chrome).bg(c.active ? t.raised : t.chrome).text_color(c.active ? t.foreground : t.muted)
        .hover(s => s.bg(t.hover))
        .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); this.pressed = i; if (e.click_count === 2) run("tab.rename", { id: c.id }); })
        .on_mouse_up("left", () => {
          const from = this.pressed; this.pressed = null;
          if (from !== null && from !== i) run("tab.move", { id: shown[from].id, index: space.tabs.findIndex(x => x.id === c.id) + 1 });
          else { run("tab.select", { id: c.id }); toWork(layout()); }
        })
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: c.id, space: space.id } } }); })
        .when(Boolean(program?.icon), el => el.child(program.tint ? svg(program.icon).size(14).text_color(t.muted) : image(program.icon).size(14)))
        .child(div().max_w(170).truncate().child(c.zoomed ? `${name} Z` : name))
        .when(c.status === "working", el => el.child(svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900)))
        .when(c.status === "blocked" || c.status === "done", el => el.child(div().size(6).rounded(3).bg(t[c.status])))
        .when(c.active, el => el.child(div().id(`close-${c.id}`).text_color(t.dim).on_mouse_down("left", stop).on_click((_e, cx) => { cx.stop_propagation(); run("tab.close", { id: c.id }); }).child(svg("mods/pane/close.svg").size(12))));
    };
    const root = layout(), sidebar = find(root, "sidebar"), w = window();
    // Old saved rails and a dragged-narrow sidebar can be smaller than the window buttons.
    const lightsPadding = w?.platform === "macos" && w.titlebar === "none" && !w.fullscreen && root?.traffic_lights
      ? Math.max(10, (root.traffic_lights[0] + 64) / settings().zoom - (sidebar?.hidden ? 0 : sidebar?.size?.px ?? 0))
      : 10;
    const panel = find(root, "panel"), body = find(root, "panel-body");
    // Changes is gone: the Git panel (summit-git) shows uncommitted changes and commits them.
    // Artifacts: a third panel, on a layout whose panel has one (a child "show" of panel-body: Summit Cockpit).
    const artifacts = (body?.children ?? []).some((c) => c.id === ARTIFACTS);
    const enabled = [...(shared("workspace.panels") ?? ["files"]).filter(id => id !== "changes"), "graph", ...(artifacts ? [ARTIFACTS] : [])];
    this.syncPanel(space, panel, body, enabled);
    const panelButton = (id, label, icon) => {
      const on = panel && !panel.hidden && body?.active === id;
      return h_flex().id(`panel-${id}`).h(26).px(8).gap(5).flex_none().items_center().rounded(6)
        .text_size(12).bg(on ? t.selected : t.chrome).text_color(on ? t.foreground : t.muted)
        .hover(s => s.bg(t.hover)).on_mouse_down("left", stop)
        .on_click(() => this.togglePanel(id)).child(svg(icon).size(14)).child(label);
    };
    const screens = screensOf(root);
    // Another tab or space shown by any route (the Agents list, a key, a command) means its terminals:
    // Work is shown. Not from Home: Cockpit shows an agent beside it, and goes to Work itself.
    const front = `${space?.id} ${selected}`, on = screens.find((x) => x.on)?.id;
    if (this.front !== undefined && front !== this.front && screens.length && on !== WORK && on !== "home") showScreen(root, WORK);
    this.front = front;
    const screenButton = (x) => h_flex().id(`screen-${x.id}`).h(26).px(8).flex_none().items_center().rounded(6)
      .text_size(12).bg(x.on ? t.selected : t.chrome).text_color(x.on ? t.foreground : t.muted)
      .hover(s => s.bg(t.hover)).on_mouse_down("left", stop)
      .on_click(() => showScreen(layout(), x.id)).child(x.name);
    if (this.testing) this.publish(cx, { screens: screens.map((x) => x.id), screen: screens.find((x) => x.on)?.id ?? null, space: space?.name ?? null, tabs: shown.map((c) => label(c, panes().find(p => p.tab === c.id && p.program?.agent) ?? panes().find(p => p.tab === c.id))),
      panel: panel && !panel.hidden ? body?.active ?? null : null, buttons: [...(enabled.includes("files") ? ["files"] : []), "graph", ...(artifacts ? [ARTIFACTS] : [])] });
    return h_flex().size_full().min_w(0).px(10).pl(lightsPadding).gap(3).items_center().bg(t.chrome).border_b(1).border_color(t.border)
      .on_mouse_up("left", () => { this.pressed = null; })
      .on_scroll_wheel(e => this.wheel(e))
      .when(Boolean(space), el => el.child(spaceChip(t, space, stop))
        .child(div().w(1).h(18).mx(5).flex_none().bg(t.border)))
      .when(screens.length > 0, el => el.children(screens.map(screenButton))
        .child(div().w(1).h(18).mx(5).flex_none().bg(t.border)))
      .child(h_flex().id("tab-scroll").flex_1().min_w(0).h_full().items_center().gap(3).overflow_x_scrollbar().track_scroll(this.scroll)
        .on_size_change((_size, cx) => { if (active >= 0) { this.scroll.scroll_to_item(active); cx.notify(); } })
        .children(shown.map(item)))
      .child(button("tab-new", "+", () => openOverlay({ mod: "new-menu", kind: "popup", width: 250, height: 512 })))
      .when(enabled.includes("files"), el => el.child(panelButton("files", "Files", "mods/files/file.svg")))
      .child(panelButton("graph", "Git", "mods/summit-git/icons/graph.svg"))
      .when(artifacts, el => el.child(panelButton(ARTIFACTS, "Artifacts", "mods/summit-tabs/artifacts.svg")))
      .when(w?.buttons, el => el.child(button("minimize", w.platform === "windows" ? svg("mods/summit-tabs/win-min.svg").size(16) : "−", () => run("window.minimize")))
        .child(button("maximize", w.platform === "windows" ? svg(`mods/summit-tabs/${w.maximized ? "win-restore" : "win-max"}.svg`).size(16) : "□", () => run("window.maximize")))
        .child(button("close-window", w.platform === "windows" ? svg("mods/summit-tabs/win-close.svg").size(16) : svg("mods/pane/close.svg").size(13), () => run("window.close"))));
  }
}
