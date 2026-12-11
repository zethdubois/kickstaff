# KickagentListViews

Dev/agent reference for saved list-view chrome on list-detail pages.

## Purpose

Hot links (**All**, the signed-in user's views, and other users' public views) and the gear panel. Generic for every `class: list-detail` resource. View bodies are loaded by the page; this component does not call the API. Header widgets are painted above every visible table column, not configured here.

## Props / data

- `appliedColumnKeys === null` marks **All**. A saved view is marked when its id is `activeViewId` and All is not applied.
- The panel is a compact table: view name, a **Public** checkbox, then one row per configurable column (name, **Column filter**, **Visibility**). Save, Use, and Delete are callbacks. Delete is enabled only while a stored view the user owns is in the form. There is no helper paragraph. Tooltips on Column filter, Visibility, and Public are the only hints. There is no Header filter column.
- **Column filter** checked puts a checkbox for that column on the bar (the row with the gear and the status group). Unchecked leaves it off the bar. The bar checkbox shows or hides the column, the same as Visibility. It does not add the header widget. Membership is `column_filter_keys`.
- **Visibility** checked shows the column. Unchecked hides it. The stored `column_keys` are the columns that appear. The bar checkbox has that same meaning for columns on the bar.
- Every visible column has a header widget: a text box for a string, yes / any / no for a boolean. Hidden columns are not in the table, so they have no widget. Typed text stays in `uiSettings`, not on the view.
- **Public** checked stores `is_public` true. Other signed-in users can select that view. They cannot rename, overwrite, or delete it. The owner can turn Public off.
- Columns tied to a list filter are omitted (filter key equals the column key, or a presence `include<Name>` gate). Presence filters sit in a bordered **status** group. An exact filter with options is a select beside that group. The hierarchy parent column is listed. On All its Visibility starts unchecked.

## Behavior

Opening the panel on All leaves Visibility checked for every offered column except the hierarchy parent, and leaves Column filter empty. Opening it on a saved view fills that view: a key in `column_keys` has Visibility checked, and column-filter members appear on the bar as show/hide checkboxes. A view the user does not own is read-only. Escape closes the panel. Server list filters stay in the status group, with exact-option selects beside it. Save's caller stores which presence boxes are checked. The jump control still reads the parent value when that column is not visible. Sort stays in browser prefs (`uiSettings.listPrefs`), not on the view row.

## Related

- [ops-accounts-ui-map.md](ops-accounts-ui-map.md)
- `src/lib/kickagent/listViews.ts` — shown columns (`column_keys`) and column-filter-bar membership (`column_filter_keys`)
- `POST /api/list-views` — product-database storage
