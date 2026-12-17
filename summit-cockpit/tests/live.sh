#!/usr/bin/env bash
# Summit Cockpit's live test, in a private Herdr (harness/live): the layout shown with Summit's
# packages, the tab bar's screen buttons switching between Home, Work, Inbox, To-do and Runbook, and
# Files opening beside the terminals from another screen. Cockpit itself is not part of this repo:
# when this Mac has its mod (~/.config/herdr-app/mods/cockpit) it is copied into the private home
# without cockpit.json, so its views draw "not installed" and never reach the person's Cockpit data;
# without it, the screens are checked as layout nodes only.
ART=${ART:-${TMPDIR:-/tmp}/summit-live/summit-cockpit}
COCKPIT_MOD="$HOME/.config/herdr-app/mods/cockpit"
. "$(dirname "$0")/../../harness/live/lib.sh"

start_herdr summit-viewer summit-files summit-git summit-spaces summit-tabs summit-cockpit
if [ -f "$COCKPIT_MOD/mod.json" ]; then
  mkdir -p "$HERDR_APP_HOME/mods/cockpit"
  rsync -a --exclude '*.d.ts' --exclude jsconfig.json "$COCKPIT_MOD/" "$HERDR_APP_HOME/mods/cockpit/"
  sleep 1; LIVE_ERRORS=$(errors)
  echo "Cockpit's mod copied in, without its hub"
else
  echo "Cockpit isn't on this Mac: its screens stay empty"
fi

# ask '<json>': a click on the tab bar, through its test hook; waits until it's taken.
ask() {
  printf '%s' "$1" > "$HERDR_APP_HOME/data/smoke/summit-tabs.tmp"
  mv "$HERDR_APP_HOME/data/smoke/summit-tabs.tmp" "$HERDR_APP_HOME/data/smoke/summit-tabs.json"
  local i=0; while [ -e "$HERDR_APP_HOME/data/smoke/summit-tabs.json" ] && [ $i -lt 20 ]; do draw; sleep 0.25; i=$((i + 1)); done
}

step "The layout"
herdr-app do layout.switch --name summit-cockpit >/dev/null
fx=$(workspace "README.md=# Workspace\\n")
open_space "$fx"
[ "$(herdr-app status | json 'd.get("layout")')" = summit-cockpit ] && ok "the Summit Cockpit layout is shown" || bad "the layout isn't shown: $(cat "$HERDR_APP_HOME/layout.error" 2>/dev/null)"
[ -e "$HERDR_APP_HOME/layout.error" ] && bad "layout.error: $(cat "$HERDR_APP_HOME/layout.error")" || ok "no layout error"
expect "the tab bar has a button per screen" summit-tabs '" ".join(d.get("screens", []))' "home work inbox todo runbook"
expect "Home is shown first" summit-tabs 'd.get("screen")' home
expect "the Spaces sidebar lists the space" summit-spaces '"live" in d.get("loose", [])' True
noerr "the layout without errors" home

step "Screens"
for s in todo runbook inbox; do
  ask "[{\"op\": \"screen\", \"id\": \"$s\"}]"
  expect "its button shows $s" summit-tabs 'd.get("screen")' "$s"
  noerr "$s without errors" "$s"
done
ask '[{"op": "screen", "id": "work"}]'
expect "Work shows the terminals" summit-tabs 'd.get("screen")' work
noerr "Work without errors" work

step "Files from another screen"
ask '[{"op": "screen", "id": "home"}]'
expect "back on Home" summit-tabs 'd.get("screen")' home
ask '[{"op": "panel", "id": "files"}]'
expect "Files goes to Work" summit-tabs 'd.get("screen")' work
expect "and opens the Files panel there" summit-tabs 'd.get("panel")' files
noerr "Files beside the terminals" files

step "Artifacts"
r=$(herdr-app check "$HERDR_APP_HOME/mods/summit-artifacts" 2>&1 | grep -v '^WARN' | tail -1)
case $r in "check passed"*) ok "the Artifacts mod loads" ;; *) bad "summit-artifacts: $r" ;; esac
expect "the tab bar has an Artifacts button" summit-tabs '"show" in d.get("buttons", [])' True
ask '[{"op": "panel", "id": "show"}]'
expect "it opens the panel on Artifacts" summit-tabs 'd.get("panel")' show
noerr "the Artifacts panel without errors" artifacts
ask '[{"op": "panel", "id": "show"}]'
expect "and closes it again" summit-tabs 'd.get("panel")' None
finish
