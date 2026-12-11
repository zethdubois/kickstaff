# KickagentListViewGear

Dev/agent reference for the list-view gear button.

## Purpose

Opens the saved-list-view panel on a list-detail page. It sits at the far right of the filter row.

## Props / data

- `open` — whether the panel is expanded (`aria-expanded`).
- `disabled` — true while saved views are still loading.
- `onToggle` — click handler. The button is `type="button"` so it does not submit the filter form.

## Behavior

The accessible name defaults to “Saved list views”. `label` and `controlsId` override that for another gear that uses the same button. The icon is decorative.

## Related

- [KickagentListViews.md](KickagentListViews.md)
- [ops-accounts-ui-map.md](ops-accounts-ui-map.md)
