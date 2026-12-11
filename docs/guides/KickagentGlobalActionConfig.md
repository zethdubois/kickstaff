# KickagentGlobalActionConfig

Dev/agent reference for the global action-config panel on a list-detail page.

## Purpose

The gear at the start of the action row opens this panel. It lists manifest structural actions only (Import, Create, and the same class on other resources). The resource list command stays on the row and is not in this checklist. A checked **Show** box keeps that structural button on the row. Unchecking hides it for every signed-in admin.

## Props / data

- `actions` — structural commands in manifest order. Labels are `commands[].label`. The list command is not included.
- `hiddenCommands` — structural command names stored on the shared row. A stored list-command name is ignored.
- `onToggle` — the page saves the new hidden list immediately.
- Escape closes the panel. There is no Save or Use. This is not a list view.

## Storage

Table `global_action_configs`: `id`, `resource_key` (unique), `hidden_commands` (jsonb command names), `updated_at`. No `user_id`. One row per resource. A missing row is created on page load. For `gl`, that default hides the structural command named `gl-import` or the one whose file param flag is `--csv-path`. Other resources start with an empty hidden list.

## Related

- [ops-accounts-ui-map.md](ops-accounts-ui-map.md)
- `src/lib/kickagent/globalActionConfig.ts`
