// Claude artifacts: the pages agents published to claude.ai, those of the shown space first (the
// ones published from its repository or folder), then the rest, folded away. A click opens the
// page in the browser. The list is a file (model.js says what is in it) that
// bin/summit-artifact-hook fills as a Claude Code hook; the mod only reads it.
import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { spaces, panes, exec, theme, appHome, readTextFile, watchFolder, checking } from "herdr";
import { parse, split, age, place } from "./model.js";

const DIR = () => `${appHome()}/data/summit-artifacts`;

export default class Artifacts extends View {
  init(_props, cx) {
    this.entries = [];
    this.repos = {}; // folder -> its git top level, null: not a repository
    this.others = false; // the other spaces' artifacts are shown
    if (checking()) return;
    cx.spawn(async (cx) => {
      for (;;) {
        this.entries = parse(await readTextFile(`${DIR()}/index.jsonl`).catch(() => null));
        cx.notify();
        try { await watchFolder(DIR()); } catch { return; }
      }
    });
  }

  // Where the shown space is: its first terminal's folder, else where it was made.
  folder() {
    const s = spaces().find((x) => x.active);
    if (!s) return null;
    const tabs = new Set((s.tabs ?? []).map((t) => t.id));
    return panes().find((p) => tabs.has(p.tab) && p.cwd)?.cwd || s.folder || null;
  }

  repoOf(folder, cx) {
    if (!folder || folder in this.repos) return this.repos[folder] ?? null;
    this.repos[folder] = null;
    cx.spawn(async (cx) => {
      const r = await exec("git", ["rev-parse", "--show-toplevel"], { cwd: folder }).catch(() => null);
      if (r?.code === 0 && r.stdout.trim()) { this.repos[folder] = r.stdout.trim(); cx.notify(); }
    });
    return null;
  }

  row(t, e, i, far) {
    return h_flex().id(`artifact-${far ? "other" : "here"}-${i}`).h(28).flex_none().px(8).gap(8).items_center().rounded(7)
      .text_size(12.5).cursor_pointer().hover((s) => s.bg(t.hover))
      .tooltip(`${e.title} · ${e.url}. Click to open it in the browser.`)
      .on_click(() => { exec("open", [e.url]).catch(() => null); })
      .child(div().flex_1().min_w(0).truncate().text_color(t.foreground).child(e.title))
      .when(far && Boolean(place(e)), (el) => el.child(div().flex_none().max_w(110).truncate().text_size(11).text_color(t.dim).child(place(e))))
      .child(div().flex_none().text_size(11).text_color(t.dim).child(e.at ? age(Date.now() - e.at) : ""));
  }

  render(cx) {
    const t = theme();
    const folder = this.folder();
    const { here, other } = split(this.entries, { folder, repo: this.repoOf(folder, cx) });
    return v_flex().size_full().min_h(0).bg(t.background).text_size(13)
      .child(h_flex().h(34).flex_none().px(12).gap(6).items_center().border_b(1).border_color(t.border)
        .child(div().flex_1().font_semibold().text_size(12.5).text_color(t.foreground).child("Claude artifacts"))
        .child(div().flex_none().text_size(11).text_color(t.dim).child(String(here.length))))
      .child(v_flex().id("artifacts-list").flex_1().min_h(0).p(6).overflow_y_scrollbar()
        .when(!here.length, (el) => el.child(div().px(8).py(6).text_size(12).text_color(t.dim)
          .child(this.entries.length ? "None from this space yet." : "None yet. A page an agent publishes is listed here, under the space it was working in.")))
        .children(here.map((e, i) => this.row(t, e, i, false)))
        .when(other.length > 0, (el) => el
          .child(h_flex().id("artifacts-others").h(26).flex_none().mt(6).px(8).gap(6).items_center().rounded(7).cursor_pointer()
            .text_size(11.5).text_color(t.dim).hover((s) => s.bg(t.hover).text_color(t.foreground))
            .on_click((_e, cx) => { this.others = !this.others; cx.notify(); })
            .child(div().flex_1().child(`${this.others ? "Hide" : "Show"} other spaces'`))
            .child(String(other.length)))
          .when(this.others, (el) => el.children(other.map((e, i) => this.row(t, e, i, true))))));
  }
}
