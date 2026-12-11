# KickagentListViews

Dev/agent reference for saved list-view chrome on list-detail pages.

## Purpose

Hot links (**All** plus the signed-in user's views), the gear panel, and boolean quick-filter chips. Generic for every `class: list-detail` resource. View bodies are loaded by the page; this component does not call the API.

## Props / data

- `appliedColumnKeys === null` marks **All**. A saved view is marked when its id is `activeViewId` and All is not applied.
- The panel edits a name, show-column checkboxes, and quick-filter checkboxes. Save, Use, and Delete are callbacks. Delete is enabled only while a stored view is in the form.
- `chips` are boolean columns the active view opted into. Tri-state is any / yes / no. A disabled chip's title explains that the matching include filter is off.

## Behavior

Opening the panel on All starts from the columns on screen, with header quick filters on non-boolean columns and no chips. Opening it on a saved view fills that view. Escape closes the panel. Include checkboxes stay in the filter row; Save's caller stores their checked state.

## Related

- [ops-accounts-ui-map.md](ops-accounts-ui-map.md)
- `src/lib/kickagent/listViews.ts` — column and chip selection
- `POST /api/list-views` — product-database storage
