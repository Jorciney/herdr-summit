# Changelog

Versions follow [semver](https://semver.org). Tested on Herdr 0.1.20.

## Unreleased

- Screens: on a layout whose work area is one child (`work`) of a stack `center`, such as Summit Cockpit, the bar shows a button per screen (Home, Work, Inbox, To-do, Runbook). Picking a tab, Files or Git from another screen goes to Work.
- Showing another tab or space by any route (the Agents list, a key) while Inbox, To-do or Runbook is shown goes to Work. Home stays: Cockpit shows an agent beside it.
- An Artifacts button after Git, on a layout whose side panel has that view (a child `show` of `panel-body`: Summit Cockpit).

## 1.0.0 - 2026-12-10

- First release. The Summit layout's tab bar, with Files and Git buttons remembered per space.
