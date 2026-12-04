# `/ops/gl` UI map

**Route:** [`src/routes/ops/[resource]/+page.svelte`](../../src/routes/ops/[resource]/+page.svelte) with `resource=gl`  
**Auth:** admin only ([`+page.server.ts`](../../src/routes/ops/[resource]/+page.server.ts) → `requireAdmin`)  
**Mission:** [host-mission.md](host-mission.md) — chrome over the list-detail builder.

The same page serves every `class: "list-detail"` resource (`/ops/gl`, `/ops/sites`, and later names). The page title and nav label are the manifest resource key. Show-only resources (no `submitCommand`) open detail with no Save.

## Layout

- Nav: one link per manifest resource that has an ops page. The text is `resources.<name>.shortLabel`, or the key when that field is absent. Current page is plain text.
- Title: `resources.<name>.label`, or the key. An `i` hover tip notes that filters, columns, and save flags come from the manifest. No inline lead or manifest URL line.
- List button: `resources.<name>.list.label` (the list command's `commands[].label`). Save button: `update.label`.
- Create: a structural command with `params` whose name starts with `<resource>-` (`gl-create` on `/ops/gl`). The button label is `commands[].label`. The form is `params`. A param with `options` is a select, and the same is true of a detail field (`accountType` on create and edit). Submit is blocked while a required field is empty. An untouched boolean is omitted; once set, `true` or `false` is sent. An empty optional with `clearValue` sends that literal. The returned detail record opens in the pane and is added to the list snapshot. `gl-import` has no `params`, so it has no button.
- Filters: [`KickagentListFilters`](../../src/lib/kickagent/KickagentListFilters.svelte) from `resources.gl.list.filters` — one horizontal row, **presence** checkboxes only (text/exact filters such as `type` are not shown; use column quick filters). Checking/unchecking an include box re-runs the list. **Refresh** (hover: `Run gl-list`) re-runs it; **Clear** resets everything below.
- Columns: [`listTable.ts`](../../src/lib/kickagent/listTable.ts). A column gated by an include filter (`hidden` ↔ *Include hidden*, `retiredAt` ↔ *Include retired*) shows only while that box is checked. Gate = column `visibleWhen` when the manifest sets it, else interim name convention (`include<Name>` ↔ key prefix).
- Header: each non-boolean column has a quick filter above its label (case-insensitive substring over raw + displayed value, all filters AND). Click a label to sort asc/desc (▲/▼); default is the first column ascending (never saved). Blanks sort last.
- Keyboard: with a row focused, ↑/↓ move the selection through the displayed (sorted/filtered) order; the detail loads after a short pause so holding the key does not spam `gl-show`.
- Preferences: include boxes, quick filters, and sort persist in `uiSettings.listPrefs.<resource>` ([`uiSettings.svelte.ts`](../../src/lib/client/uiSettings.svelte.ts), version 5). **Clear** is enabled only when something is saved; it wipes them, resets sort, and re-runs the list if the query changed.
- Split: [`KickagentListDetailSplitView`](../../src/lib/kickagent/KickagentListDetailSplitView.svelte) — list fills leftover `main` height and scrolls inside itself. Selecting a row sizes the detail to its content and shrinks the list down to a 5-row floor. `main` scrolls only when that floor plus the full detail is taller than the column. Click the row again to deselect.
- Detail: title row with muted italic id on the right; meta strip omits nulls; value fields; attribute checks in columns 1–2; **Status** (Hidden / Retired) in the final column. Save via `gl-update`. **Retired** confirms then locks. No Hide/Retire command buttons.
- Empty list: log only (`no accounts found`)

## Hub entry

Dashboard **Kickagent Resources**: one link per resource (`/ops/<name>`). The card uses `resources.<name>.label` (or the key). Running a command does not add a card. **Kickagent Docs**: `wiki` and `progress` when the publish origin serves `/wiki` and `/progress`, or when the local servers answer at `127.0.0.1:7097` and `:7095`.

## Data flow

`gl-list` → `outcomeToTableModel` (`gl.list`) → row select → `gl-show --id` → save → `gl-update` with identity + changed editable flags. The list snapshot and each opened detail record are kept in memory (`opsListCache`). A detail that was opened once for this dataset paints from that record and does not call `gl-show` again, until a later write or a refreshed list row disagrees with it. A list-row patch merges into the cached detail. A write, structural, or shortcut command drops the detail for `--id`, or every detail for that resource when there is no `--id`. The open detail follows that drop and the next open calls `gl-show`. The list is keyed by resource, active dataset, and the server args. Coming back to the same list paints that snapshot. Column quick filters and sort read it and do not call Kickagent. Include checkboxes and Refresh still run the list, because they change which rows the server returns. The table stays mounted while that runs; the new rows replace the ones on screen. A save patches the cached row. A write from Save, the console, or Klio Confirm also marks that resource's list stale. The open page reloads it with the same server args, so a row that no longer matches the filter (a hidden account while Include hidden is off) leaves the table. The rows on screen stay until that reload replaces them. `db use` clears the cache. Pending edits are not stored.
