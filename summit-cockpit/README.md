# Summit Cockpit

A second layout for [Summit](../): the same window, with [Cockpit](https://github.com/quaresc/cockpit)'s screens beside your terminals. The tab bar gets five buttons:

- **Home**: Cockpit's dashboard. Its greeting and today's numbers, then your agents and their pull or merge requests in four columns by whose move it is: Needs you, Working, Ready to land, Done.
- **Work**: Summit as you know it. The shown tab's terminals, with the Files or Git panel.
- **Inbox**: your pull or merge requests, review requests, tickets and alerts.
- **To-do**: Cockpit's to-do list.
- **Runbook**: Cockpit's runbooks.

For [Herdr](https://herdr.dev). macOS only. Version 0.1.0. Requires Herdr 0.1.20 or later and Cockpit; tested on Herdr 0.1.23 with Cockpit 1.10.4.

## Install

You need Summit (its seven packages, see [Getting started](../summit/README.md)) and Cockpit, installed and set up in this Herdr (`cockpit app install`, see [Cockpit's install guide](https://github.com/quaresc/cockpit#install)). Then ask your Herdr agent:

> Add the Herdr layout at https://github.com/frederikanrys/herdr-summit/tree/main/summit-cockpit

It follows [RECIPE.md](RECIPE.md). The Summit layout stays as it is: switch between the two with Herdr's layout switch (Settings → Look, or "layout" in the command palette).

## Use

- Click a screen's button in the tab bar to show it. The window opens on Home.
- Clicking an agent on Home, picking a tab, or pressing Files or Git takes you to Work.
- Cockpit's own keys for its screens keep working if you have them (by default ⌘⌥0 Home, ⌘⌥1 Inbox, ⌘⌥2 Runbook, ⌘⌥3 To-do).
- **Artifacts**, after Files and Git in the tab bar, opens the side panel on what agents made for you to look at; press it again to close the panel. On top is what the agent in view shows (Cockpit's Show: charts, diagrams, tables, plans). Below it are the Claude artifacts (pages published to claude.ai) that were published from the shown space's repository or folder, newest first; "Show other spaces'" lists the rest. A click opens the page in your browser.
- In the Spaces list, drag a session onto another space to move it there ([Summit Spaces](../summit-spaces/)).

## Needs

- Summit's packages, [Summit Tabs](../summit-tabs/) with the screen buttons among them.
- Cockpit. Without it, the four screens are empty or say that Cockpit isn't set up; Work is unaffected.

- For the Claude artifacts list: the hook below. Without it the list stays empty.

The layout is a file: it runs nothing. What Cockpit's views run and reach is Cockpit's own (see its repository). The Artifacts mod runs `git rev-parse --show-toplevel` in the shown space's folder and `open <link>` when you click a page; it reads one file in the Herdr home and makes no web requests.

### The Claude artifacts hook

Herdr can't ask claude.ai which pages belong to a repository, so the list is a local file, `data/summit-artifacts/index.jsonl` in the Herdr home, that a [Claude Code hook](https://code.claude.com/docs/en/hooks) fills. Each time an agent publishes an artifact, `mods/summit-artifacts/bin/summit-artifact-hook` appends the page's link, its title, the folder the agent was working in and that folder's repository. It sends nothing anywhere. To turn it on, add this to `~/.claude/settings.json` (with your home folder's path):

```json
{ "hooks": { "PostToolUse": [ { "matcher": "mcp__claude-artifacts__(publish_version|publish_files|edit_version|create_from_type)",
  "hooks": [ { "type": "command", "command": "/Users/you/.config/herdr-app/mods/summit-artifacts/bin/summit-artifact-hook" } ] } ] } }
```

Pages published before the hook was on aren't listed.

## Design

Why it is built this way, for whoever changes it.

**The goal.** Keep Summit's IDE-style window, and add what Cockpit does well: a dashboard of what every agent is doing and which are done, a to-do list, runbooks, and a place for merge requests.

**The choice: show Cockpit's views, don't rebuild them.** Cockpit's mod draws one view per layout block (`{ "mod": "cockpit", "props": { "app": "home" } }`), and its hub supplies the data. So this package is only a layout that places four of those views. The alternatives were to write Summit's own to-do list, dashboard and merge-request fetching (no dependency, but a second copy of the data and far more code), or to copy Cockpit's view code in (MIT allows it, but every Cockpit update would have to be ported). The cost of the choice is the dependency: Cockpit must be installed.

**A separate layout, not a change to Summit's.** `summit/layouts/summit.json` is untouched, so Summit without Cockpit stays what it was, and this layout can follow it: `tests/layout.test.mjs` fails when the sidebar, tab bar, panes, panel or status row differ from Summit's.

**Cockpit's ids.** The screens are a stack `center` with children `home`, `work`, `inbox`, `todo` and `runbook`: the ids Cockpit's own layout uses. Cockpit treats a layout it doesn't know as its own, so its navigation (an agent clicked on Home, its keys, its palette entries) selects the right screens here without any change to Cockpit.

**The switch is in the tab bar.** Summit Tabs shows a button per child of a `center` stack that has a `work` child, on any layout. Summit's own layout has no such stack, so it shows none. Showing a screen does what Cockpit's navigation does: `layout.select`, then shared `cockpit.app` and `cockpit.show:<screen>` so the view gets the keyboard.

**Artifacts are two things in one panel.** What an agent shows through Cockpit lives in Cockpit's hub, so that half is Cockpit's Show view, under Cockpit's own id (`show` in `panel-body`), which lets Cockpit open the panel itself when an agent shows something. Pages on claude.ai are tied to an account, not to a repository, and a mod has no way to ask claude.ai. So that half is a list the publishing agent's own hook writes, keyed by the folder it worked in; the mod matches it to the shown space by repository.

**Left out, on purpose:** Cockpit's sidebar, bell, status row, queue, its other side panel views, Meetings, Monitor, Routines and Mail. Summit's Spaces, Agents, Files and Git take those places. Cockpit commands that go to a part this layout doesn't have do nothing here.

## Licence

MIT, see [LICENSE](../LICENSE). Cockpit is its authors', under its own MIT licence; nothing of its code is in this package (see [NOTICE](../NOTICE)).
