#!/usr/bin/env bash
# summit-spaces' live tests, in a private Herdr (harness/live) with only summit-spaces installed, on a
# small layout of its own (Spaces as the sidebar, the tab beside it): groups made, renamed, filled,
# reordered, closed and deleted, Herdr's order following them, showing a space opening its group,
# and a session moved to another space (as a drag does), its terminal still running.
# A script can't right-click or drag: the group actions and the move go through data/smoke/summit-spaces.json
# (harness/live turns its test hooks on).
ART=${ART:-${TMPDIR:-/tmp}/summit-live/summit-spaces}
. "$(dirname "$0")/../../harness/live/lib.sh"

start_herdr summit-spaces
mkdir -p "$HERDR_APP_HOME/data/smoke" "$HERDR_APP_HOME/layouts"
cat > "$HERDR_APP_HOME/layouts/spaces-live.json" <<'JSON'
{ "id": "root", "type": "row", "title": "Spaces live test", "divider": { "width": 1, "color": "border" },
  "children": [
    { "id": "sidebar", "type": "block", "size": { "px": 280 }, "content": { "mod": "summit-spaces" } },
    { "id": "main", "type": "block", "content": { "tab": "active" } } ] }
JSON
herdr-app do layout.switch --name spaces-live >/dev/null
for n in alpha beta gamma; do mkdir -p "$LIVE_BASE/$n"; done
# space <name>: a space on a folder of that name; prints its id.
space() { herdr-app do space.new --name "$1" --folder "$(cd "$LIVE_BASE/$1" && pwd -P)" | json 'd["space"]'; }
alpha=$(space alpha); beta=$(space beta); gamma=$(space gamma)
herdr-app do space.select --id "$alpha" >/dev/null; sleep 1
step "Spaces"
[ "$(herdr-app status | json 'd.get("layout")')" = spaces-live ] && ok "the test layout is shown" || bad "the test layout isn't shown: $(cat "$HERDR_APP_HOME/layout.error" 2>/dev/null)"
expect "it lists the three spaces" summit-spaces '" ".join(n for n in d.get("loose", []) if n in ("alpha","beta","gamma"))' "alpha beta gamma"

# ask '<json list of ops>': what a menu or a drag would do; waits until the panel took it.
ask() {
  printf '%s' "$1" > "$HERDR_APP_HOME/data/smoke/summit-spaces.tmp"
  mv "$HERDR_APP_HOME/data/smoke/summit-spaces.tmp" "$HERDR_APP_HOME/data/smoke/summit-spaces.json"
  local i=0; while [ -e "$HERDR_APP_HOME/data/smoke/summit-spaces.json" ] && [ $i -lt 20 ]; do sleep 0.25; i=$((i + 1)); done
}
# Herdr's own order of the three test spaces (⌃1… and space.next follow it).
order() {
  local i=0 want=$1 got
  got=$(herdr-app ls | json '" ".join(s["name"] for s in d["spaces"] if s["name"] in ("alpha","beta","gamma"))')
  while [ "$got" != "$want" ] && [ $i -lt 16 ]; do draw; sleep 0.5; i=$((i + 1)); got=$(herdr-app ls | json '" ".join(s["name"] for s in d["spaces"] if s["name"] in ("alpha","beta","gamma"))'); done
  printf '%s' "$got"
}
groups() { printf '%s' "f\"{' | '.join(g['name'] + ': ' + ' '.join(g['spaces']) for g in d.get('groups', []))}\""; }

step "Groups"
ask '[{"op": "new", "name": "Work", "space": "beta"}]'
expect "New group from beta's menu: Work holds beta" summit-spaces "$(groups)" "Work: beta"
same "Herdr's order follows: the group first" "$(order "beta alpha gamma")" "beta alpha gamma"
ask '[{"op": "rename", "group": "Work", "name": "Clients"}]'
expect "Rename: Work is Clients" summit-spaces "$(groups)" "Clients: beta"
ask '[{"op": "fill", "group": "Clients", "space": "gamma"}]'
expect "gamma dragged into Clients" summit-spaces "$(groups)" "Clients: beta gamma"
same "Herdr's order: Clients' spaces, then alpha" "$(order "beta gamma alpha")" "beta gamma alpha"
ask '[{"op": "new", "name": "Later"}, {"op": "move", "group": "Later", "by": -1}, {"op": "fill", "group": "Later", "space": "alpha"}]'
expect "a second group, moved up and filled" summit-spaces "$(groups)" "Later: alpha | Clients: beta gamma"
same "Herdr's order: Later's space first now" "$(order "alpha beta gamma")" "alpha beta gamma"
noerr "two groups without errors" groups

step "Closed groups"
ask '[{"op": "fold", "group": "Clients", "folded": true}]'
expect "Clients closed" summit-spaces '[g["folded"] for g in d.get("groups", []) if g["name"] == "Clients"][0]' True
noerr "a closed group" closed
herdr-app do space.select --id "$beta" >/dev/null
expect "showing beta opens Clients" summit-spaces "f\"{d.get('shown')} {[g['folded'] for g in d.get('groups', []) if g['name'] == 'Clients'][0]}\"" "beta False"

step "Deleting a group"
ask '[{"op": "delete", "group": "Clients"}]'
expect "Delete: Clients goes" summit-spaces "$(groups)" "Later: alpha"
same "its spaces stay, in no group" "$(state summit-spaces '" ".join(n for n in d.get("loose", []) if n in ("alpha","beta","gamma"))')" "beta gamma"
noerr "after deleting a group" deleted

step "Moving a session to another space"
herdr-app do tab.new --space "$alpha" --name mover --focus false >/dev/null
sessions() { printf '%s' "' '.join(d.get('sessions', {}).get('$1', []))"; }
expect "alpha has a second session, mover" summit-spaces "'mover' in d.get('sessions', {}).get('alpha', [])" True
mover=$(herdr-app ls | json '[x["terminal"] for s in d["spaces"] for t in s["tabs"] if t["name"] == "mover" for x in t["terminals"]][0]')
ask '[{"op": "session", "session": "mover", "space": "beta"}]'
expect "mover dragged onto beta: it is under beta" summit-spaces "'mover' in d.get('sessions', {}).get('beta', [])" True
expect "and no longer under alpha" summit-spaces "'mover' in d.get('sessions', {}).get('alpha', [])" False
same "it is the same terminal, still running" "$(hc get "$mover" --json | json 'd["state"]')" live
same "in a tab of beta that kept its name" "$(herdr-app ls | json '[s["name"] for s in d["spaces"] for t in s["tabs"] if t["name"] == "mover" and any(x["terminal"] == "'"$mover"'" for x in t["terminals"])]')" "['beta']"
noerr "after moving a session" moved

step "Moving a space's only session"
delta=$(herdr-app do space.new --name delta --tab only --folder "$(cd "$LIVE_BASE/alpha" && pwd -P)" --focus false | json 'd["space"]')
expect "delta has one session, only" summit-spaces "'only' in d.get('sessions', {}).get('delta', [])" True
ask '[{"op": "session", "session": "only", "space": "beta"}]'
expect "only dragged onto beta: it is under beta" summit-spaces "'only' in d.get('sessions', {}).get('beta', [])" True
same "delta, left without a tab, closed as Herdr closes a space with its last tab" "$(herdr-app ls | json '"delta" in [s["name"] for s in d["spaces"]]')" False
noerr "after moving a space's only session" emptied
finish
