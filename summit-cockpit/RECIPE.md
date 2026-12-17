# Summit Cockpit

Summit's window with Cockpit's screens in it. The sidebar (spaces with their sessions, agents), the tab bar and the status row are Summit's. The area between them shows one of five screens, picked with five buttons at the start of the tab bar: Home (Cockpit's dashboard: a greeting, today's numbers, the agents and their pull requests in columns by whose move it is), Work (the shown tab's terminals with Summit's Files or Git panel), Inbox, To-do and Runbook (Cockpit's views of those names). macOS only.

## Install

For the agent adding the layout to the Herdr home (`~/.config/herdr-app`). The package is one layout file with its picture and one small mod, `summit-artifacts`: no keys.

1. **Tell the person first.** The layout runs nothing itself. It places mods that are already installed: Summit's (what they run is in `../summit/RECIPE.md`, step 1) and Cockpit's `cockpit` mod (what it runs and reaches is Cockpit's own: its hub, the person's tickets, pull requests and so on). The package's own mod, `summit-artifacts`, runs `git rev-parse --show-toplevel` in the shown space's folder and `open <link>` when the person clicks a page, reads and watches `data/summit-artifacts/` in the Herdr home, and makes no web requests. Its `bin/summit-artifact-hook` (optional, step 5) is a `python3` script that runs `git rev-parse --show-toplevel` and appends to `data/summit-artifacts/index.jsonl`.
2. **Check what it needs.** All of these must be under `mods/` in the Herdr home; stop and say which is missing otherwise:
   - `summit-viewer`, `summit-file-link`, `summit-files`, `summit-git`, `summit-spaces`, `summit-tabs`: install Summit first, from `../summit/RECIPE.md`.
   - `summit-tabs` must have the screen buttons: its `main.js` contains `screensOf`. An older one shows the layout without a way to switch screens: update it from `../summit-tabs/`.
   - `cockpit`, with `cockpit.json` in the Herdr home (written by `cockpit app install`). Without the mod the four screens are empty; without `cockpit.json` they say Cockpit isn't set up. Don't install Cockpit yourself: point the person to https://github.com/quaresc/cockpit#install.
3. **Copy the mod:** `mods/summit-artifacts/` (`main.js`, `model.js`, `mod.json`, `bin/summit-artifact-hook`, kept executable) to `mods/summit-artifacts/` in the Herdr home. `herdr-app check <Herdr home>/mods/summit-artifacts` must print `check passed: …`.
4. **Copy the layout:** `layouts/summit-cockpit.json` and `layouts/summit-cockpit.svg` (relative to this package's folder) to `layouts/` in the Herdr home. Copy nothing else.
   - If `layouts/summit-cockpit.json` exists already: when its `title` is `"Summit Cockpit"` it is an earlier one, so ask before replacing it. Anything else: stop and ask.
   - Note whether `layout.error` exists in the Herdr home before you switch.
5. **Switch.** Tell the person the window is about to change, then run `herdr-app do layout.switch --name summit-cockpit`. `herdr-app status` must then show `"layout": "summit-cockpit"`, and `layout.error` must be absent or unchanged.

6. **The hook** (optional: ask the person, it changes their Claude Code settings). To fill the Claude artifacts list, add to `hooks.PostToolUse` in `~/.claude/settings.json`, keeping what is there: `{ "matcher": "mcp__claude-artifacts__(publish_version|publish_files|edit_version|create_from_type)", "hooks": [{ "type": "command", "command": "<Herdr home>/mods/summit-artifacts/bin/summit-artifact-hook" }] }`. Without it the list stays empty.

The person's other layouts stay: `ctrl-shift-l` (`layout.switch`, unless rebound) goes on to the next, and deleting `layouts/summit-cockpit.json` removes this one.

## What you see

Summit's window (see `../summit/RECIPE.md`, "What you see"), with these differences:

- **Tab bar:** after the space's chip, five buttons, Home, Work, Inbox, To-do and Runbook; the shown one has a `selected` fill. Then the tabs, `+`, Files and Git as in Summit, and a third panel button, Artifacts.
- **The panel's Artifacts view:** Cockpit's Show view (what the agent in view shows) above a 240px list, "Claude artifacts" with a count: a 28px row per page published from the shown space's repository or folder (title, age), newest first, then "Show other spaces'" with their count, which lists the rest with their folder's name.
- **Between the tab bar and the status row,** padded 8px, one screen at a time:
  - **Home:** a card (`background`, 1px `border`, 10px corners, small shadow) with Cockpit's Home view. Beside it, hidden until Cockpit shows it, a 600px card with the focused agent's head and terminal.
  - **Work:** the shown tab's panes and, at the right, Summit's panel (Files or Git, 368px, hidden until opened), 8px apart.
  - **Inbox, To-do, Runbook:** one card each with Cockpit's view.

The window opens on Home.

## How it behaves

- **A screen's button** shows that screen and gives its view the keyboard.
- **Clicking a space or a session** in the sidebar while another screen is shown also shows Work. So does showing another space or tab by a key or the Agents list, except from Home.
- **Picking a tab** in the tab bar while another screen is shown also shows Work. So do **Files** and **Git**, which then open the panel on their view.
- **Artifacts** opens the panel on that view, and closes it when it is shown, as Files and Git do. A click on a page's row opens its link in the browser (`open`). Cockpit opens the view itself when an agent shows something (`layout.select {stack: "panel-body", child: "show"}`).
- **Cockpit's own navigation works:** clicking an agent on Home goes to its terminal on Work; Cockpit's keys and palette entries for Home, Inbox, To-do and Runbook select these screens.
- Everything else is Summit's (the sidebar, the panel each space remembers, the Viewer, the keys) and Cockpit's (inside its views).

## Built from

`layouts/summit-cockpit.json`: Summit's `layouts/summit.json` with its `work` column replaced.

```
root (as Summit's)
├─ sidebar (as Summit's)
└─ main-area (column)
   ├─ tabs (block, 42px, window_drag): summit-tabs
   ├─ center (stack, active home, padding 8)
   │  ├─ home (row, gap 8)
   │  │  ├─ home-board (block, card): cockpit {app: "home"}
   │  │  └─ home-agent (column, 600px, hidden)
   │  │     └─ home-agent-card (column, card)
   │  │        ├─ home-agent-head (block, 34px): cockpit {app: "agent-head", place: "home"}
   │  │        └─ home-agent-term (block): { agent: focused }
   │  ├─ work (row, gap 8)
   │  │  ├─ main (block): { tab: active }, pane header: pane     (Summit's)
   │  │  └─ panel (column, 368px, hidden)                        (Summit's)
   │  │     └─ panel-body (stack): files (summit-files), graph (summit-git), and
   │  │        show (column): show-view (cockpit {app: "show"}), claude-artifacts (240px): summit-artifacts
   │  ├─ inbox (block, card): cockpit {app: "inbox"}
   │  ├─ todo (block, card): cockpit {app: "todo"}
   │  └─ runbook (block, card): cockpit {app: "runbook"}
   └─ status (block, 28px): workspace-status
```

- "card" is `background: "background"`, `border: { width: 1, color: "border" }`, `radius: 10`, `shadow: "sm"`, as in Cockpit's own layout.
- The ids `center`, `home`, `work`, `inbox`, `todo`, `runbook`, `home-board`, `home-agent` and its children are those of Cockpit's `cockpit` layout. Cockpit's mod takes a layout it doesn't know for that one, so its `layout.select {stack: "center", child}` calls land here.
- `summit-tabs` draws the screen buttons from the `center` stack (it needs a child `work`) and uses `panel`, `panel-body`, `files` and `graph` as in Summit.
- **`summit-artifacts`** (`main.js`, `model.js`): reads `data/summit-artifacts/index.jsonl` in the Herdr home (one JSON object per line: `url`, `title`, `folder`, `repo`, `at`; a later line for a `url` replaces the earlier; only `https://claude.ai/` links count), watches that folder, and lists the entries whose `repo` is the shown space's git top level or whose `folder` is in the space's folder or repository. `herdr` functions: `spaces`, `panes`, `exec`, `theme`, `appHome`, `readTextFile`, `watchFolder`, `checking`.
- **`bin/summit-artifact-hook`**: a Claude Code PostToolUse hook. It reads the hook's JSON on stdin, takes every `https://claude.ai/artifact/…` link in the tool's result, the title from the tool's input (else the result) and the hook's `cwd`, and appends a line per link. It always exits 0.
- `sidebar`, `tabs`, `main`, `files`, `graph` and `status`, and the root's `link_handlers`, `terminal_padding`, `titlebar`, `traffic_lights`, `divider`, `background` and `cloned_from`, equal Summit's; `tests/layout.test.mjs` checks it.
- Not placed: Cockpit's `sidebar`, `bell`, `status`, `queue`, `agent`, `review`, `files`, `changes`, `search`, `web`, `meetings`, `monitor`, `routines` and `mail` views, and its `pane` header.

## Watch out

- **Cockpit is not part of this package** and is never installed by it. The layout loads without it; its screens are then empty.
- **Keep Cockpit's ids.** Renaming `center` or a screen breaks Cockpit's navigation and the tab bar's buttons at once.
- **Cockpit commands for parts that aren't here do nothing:** its other side panel views (`review`, `search`, `web`, …) would be children of `panel-body`, which here holds only `files`, `graph` and `show`; its queue and agent view have no node.
- **Change Summit's layout, then this one.** When `summit.json` changes, the same change goes into the nodes this layout shares with it, or the unit test fails.
- **The stack remembers.** Herdr keeps the shown screen per layout; `active: "home"` is only where a first start opens.

## Done when

**After installing:**

- `layouts/summit-cockpit.json` and `layouts/summit-cockpit.svg` are under `layouts/` in the Herdr home, and `mods/summit-artifacts/` under `mods/`, passing `herdr-app check`.
- Artifacts, in the tab bar, opens the panel with Cockpit's Show view above "Claude artifacts". With the hook on, a page an agent publishes from the shown space appears there, and a click opens it.
- `layout.error` is absent, or unchanged if it was there before.
- `herdr-app status` shows `"layout": "summit-cockpit"` and no errors from files or mods.
- `herdr-app shot` shows Summit's sidebar, the tab bar with Home, Work, Inbox, To-do and Runbook after the chip, and Cockpit's Home.
- To-do shows the person's Cockpit to-dos; Work shows the terminals; Files, pressed on Home, shows Work with the Files panel open.

**In the repo** (for maintainers, from the clone's root):

- `harness/test summit-cockpit` passes: `tests/layout.test.mjs` (the nodes shared with Summit equal Summit's, the screens and their ids, Cockpit's views, the Artifacts view, unique ids), `tests/artifacts.test.mjs` (the index, which entries are a space's, the list and its click, the hook writing a line) and `tests/live.sh` in a private Herdr (the layout shown without errors, a button per screen, each screen selected by its button, Files from Home going to Work, Artifacts opening and closing the panel). The live test copies this Mac's Cockpit mod into the private home without `cockpit.json`, so no Cockpit data is read or changed; without Cockpit on the Mac it checks the screens as layout nodes only.
