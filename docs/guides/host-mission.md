# Host mission — kickstaff as a generic kickagent consumer

**Read this before** kickagent resource UI, console presentation, or any `resources.*` parse/render work. It is standing background, not the week’s queue. Session work still starts at [now.md](../now.md).

**Publisher contract (sibling wiki, when `kam:wiki` is up):** [manifest-resources.md](http://127.0.0.1:7097/kickagent/architecture/manifest-resources.md) · [CHANGELOG.md](http://127.0.0.1:7097/kickagent/CHANGELOG.md) · catalog example [gl-list.md](http://127.0.0.1:7097/kickagent/catalog/gl-list.md). If the wiki is down, the same files live under `../kickagent/docs/kickagent/`.

---

## Human summary

kickagent publishes **commands** and, when a command has a UI shape, a **`resources.<name>`** block in the manifest. kickstaff is the **reference host**: a small, working frontend that runs those commands and draws the UI the schema already describes.

The host is a **library of reusable builders**, not a folder of one-off screens per command name.

| Event | Host work |
| ----- | --------- |
| New command, **same UI class** (list table, detail form, text log) | Reload the manifest. Call the existing builder. Optional chrome (nav, title, route) is allowed. No new interpreter. |
| New command, **new UI class** (calendar, map, journal, wizard) | Add one reusable builder. Later commands of that class reuse it. |

Column lists, filter flags, field flags, and `clearValue` live in the **manifest**. The host must not own a growing map of `gl-*` or `units-*` constants. Hard-coding is allowed later as **elaboration** (prettier layout, extra actions). It is not the default path.

This repo did **not** start with that purity. Rental landings, hub cards, and some ops pages were product UI first. Treat leftover special cases as **debt**, not as the pattern to copy.

---

## 1. Kickstaff developer (this repo)

### What this frontend is

A **minimal functional consumer** of the kickagent command manifest:

- Auth and admin gate
- Palette + console (text first)
- Register `kickagent:<name>` from the catalog / plugin
- Run commands (`POST /api/kickagent/run`)
- When `presentationRef` + `resources.<name>` exist, build list/detail from **schema + `outcome.data`**
- Never parse pipe-separated `log` for layout

Product surfaces that are not command-driven (vanity rental sites, settings, users) stay ordinary SvelteKit. Do not force them through the manifest.

### Decision test (agents)

Before adding kickstaff code for a kickagent command:

1. Does `resources.<name>` (or a `presentationRef` the host already resolves) describe this UI class?
2. If **yes** — extend or call the generic builder. Do not add `src/lib/kickagent/<resource>Ops.ts` flag tables.
3. If **no** — the class is new. Add one builder and document the class. Do not invent a one-resource page that cannot be reused.

A new `resources.vendors` of the same shape as `resources.gl` is a **reload**. The page is already `/ops/vendors`. Do not add another route file.

### Field vs command (no button per command)

If the resource's save command (`detail.submitCommand`) can express an effect as an editable flag, that effect is a **field** in the detail form. It is deferred: nothing is sent until Save. Retire and Hidden on `resources.gl` are fields, not buttons.

| Manifest `role` | Host |
| --------------- | ---- |
| `query` | Not a button. Fills list/detail. |
| `write` | Run by Save. |
| `structural` (`gl-create`, `gl-import`) | A list-toolbar button when the command has `params` and its name starts with `<resource>-`. A `file` param opens a browser file picker; other params are the blank form. Empty `params` stay off the page. That prefix is temporary discovery, not a resource pointer. |
| `shortcut` (`gl-hide`, `gl-retire`; `sugarFor` names the `write` command) | **Skipped.** CLI / console only. |
| none | Unclassified. Not a button. |

One-way fields (`irreversible: true`, e.g. `retired`): the control **locks** once the saved record value is `true`; a save that newly sets it asks the user to confirm (the field's `confirmText`, else a generic line). Locked fields are never sent. See `isFieldLocked`, `irreversibleChanges` in `listDetailForm.ts`.

Detail layout: skip null / empty readonly meta (no “Retired on: —”). Record `id` sits on the title row, right-aligned (muted italic). Attribute checkboxes fill columns 1–2; **Status** (Hidden / Retired) occupies the final column as a stacked group. Fields with `group: "status"`, `irreversible`, or flag `--hidden` go there. Prefer publisher `group: "status"`; the `--hidden` match is interim until every hide field is marked.

### Console vs page

| Surface | Job |
| ------- | --- |
| **Console** | Text. Print `log`, then one line per `data.rows` when present. One timestamp per command result. |
| **Ops page** | Programmatic UI from `resources.<name>`: filters → flags, table from `list.columns` + `data[rowsKey]`, detail from `data[recordKey]` + `detail.fields`, save from changed editable `flag`s. |

The console does not mount resource widgets. The page does not parse `log`.

Saved list views are host chrome on list-detail pages, not manifest fields. A gear stores which columns are visible and which columns sit on the bar as show/hide checkboxes. Header widgets appear on every visible column and are not a saved setting. A public view is selectable by other signed-in users and editable only by its owner. List filters stay server-side: presence checkboxes in a status group, and an exact filter with options as a select. Sort and header-widget text stay in browser prefs. The built-in All view is not stored.

### Known deviations (do not copy)

These exist because the app predates this mission. Prefer the generic path on every edit that touches them.

| Deviation | Why it is here | Direction |
| --------- | -------------- | --------- |
| Parser historically required `resources.units` and treated other keys as optional extras | Host grew around units first | Cache every `resources.<name>`; discover by key |
| Page title used to say Accounts for `resources.gl` | Host alias, not a manifest field | **Done:** title and nav use the resource key |
| Units detail uses `readonlyKeys` / no per-field `flag` / no `recordKey` | Older resource shape | Prefer GL v2 as the target shape; do not fork a third schema in the host |
| `feature-flow.md` in kickagent still says a new `resources.<name>` is a host change | Written when the host special-cased keys | Treat same-class resources as reload; only a **new class** extends the host library |
| Dedicated `/ops/units` next to `/ops/[resource]` | Units is still the thin v1 shape. List-detail resources are `/ops/<name>` | Drop `/ops/units` when units becomes list-detail |

Hub cards, aliases, and rental marketing are **not** deviations from the consumer mission. They are other products in the same app.

### Agent anti-patterns

- Adding a `switch (resourceName)` that hardcodes flags already in the manifest
- Parsing `log` into columns
- Teaching the console a new widget for a command that already has a page
- Duplicating kickagent field maps “so the page works before reload”
- Opening a new ops route as the first response to a new `resources.*` key of a known class

---

## 2. Kickagent developer (roundtrip)

This section is what the **reference host** needs from the publisher so a generic frontend can stay generic. Edit the contract in the kickagent repo; this file only states the ask.

### Human summary for publishers

Ship the **command** and the **shape**. If the UI is a table and a form, publish `resources.<name>` with the same fields GL v2 already uses. Hosts should not need a prose essay per command. Changelog says “the shape moved.” The architecture page says **how any host interprets every resource**. Catalog pages are cheat sheets, not the interpreter.

### What to publish (machine)

For each UI-backed resource, one block under `manifest.resources.<name>`:

| Part | Host uses it to |
| ---- | --------------- |
| `list.columns`, `rowsKey`, `primaryKey` | Draw the table from `data[rowsKey]` |
| `list.filters[]` (`key`, `flag`, `type`, `match`, `label`) | Build filter controls and CLI args |
| `list.hierarchy` (optional `{ parentKey, labelKey?, refKey? }`) | Parent/child list: hide parent column from the table; label-cell `↳` jumps to the parent row. When absent, host uses `/^parent/i` + detail `titleKey` / `name`; ref defaults by stripping `parent` (`parentNumber` → `number`) |
| `detail.recordKey`, `titleKey`, `submitCommand`, `fields[]` | Show `data[recordKey]`; `editable` / `flag` / `options` / `clearValue` |
| `update.fields` as `{ key, flag }` | Confirm save flags (detail `flag` is enough if they match) |
| `version` on the resource block | Detect schema class (GL **v2** is the current list/detail target) |

Outcomes stay dumb: `presentationRef` + `data`. Empty list = log only, no `data`. `match: "presence"` = flag with no value.

### What to write (humans and agents)

| Artifact | Job |
| -------- | --- |
| **`manifest-resources.md` (top)** | **Universal interpreter** — closed rules for any `resources.*` key: discover by key, filter `match` vocabulary, field type → control, identity vs edit flags, save diff, `presentationRef` resolution. Instances (`units`, `gl`) are examples, not separate products. |
| **`CHANGELOG.md` + catalog Changes** | Bump signal: resource key, resource version, field names that moved, one host sentence (“rebuild list/detail from schema; stop hardcoding”). Not the full algorithm. |
| **Catalog page** | Per-command flags and columns scraped from the live manifest. |
| **`feature-flow.md`** | Split **same class → reload** from **new class → host library extension**. Do not treat every new key as a new kickstaff parser. |

Wiki URLs on port **7097** are valid targeted reads when the wiki is running. Agents in kickstaff may `curl` them. Repo files are the fallback.

### What not to do

- Leave filter/flag maps only in kickstaff “until the page exists”
- Change outcome `data` shape without a changelog bump and interpreter note
- Document units and GL as two different host protocols if they are the same class
- Require a kickstaff PR for a new resource that already fits an existing builder

### Structural params (0.10.0)

`commands[].params` is the blank form for a structural command. The host paints a left-side toolbar button when `role` is `structural`, the name starts with `<resource>-`, and `params` is non-empty. That prefix is temporary. The resource list command (`role: query`, the command that fills the table) sits on the right of that same row. `listButtonCandidateCommands` (every structural command) is not the toolbar.

Each param is `name`, `label`, `flag`, `type`, `required`, and optional `options` / `clearValue`. An empty required field blocks submit. An empty optional with `clearValue` sends that literal. An empty optional without it is omitted. A boolean is omitted until the user sets it, then `true` or `false` is sent. A param with `type: file` opens a browser file picker; the host stages the file and passes that server path as the flag value. The returned detail record is what opens and what is cached. Param `name` is not copied onto that record.

A structural command with no `params` is not a toolbar button and is not run with an empty argv. `gl-import` publishes no `params` today, so it stays off that button until the manifest marks a file param.

### Feedback this host still needs (open)

These are gaps in the **universal guide**, not missing GL column rows:

1. One written algorithm at the top of `manifest-resources.md` (discover → match → control → identity → save), including `commands[].params` for a structural blank form.
2. Lift `resources.units` toward the GL v2 field shape (`recordKey`, per-field `flag`) so one parser covers both.
3. Say explicitly that a new key of an existing class is a host **reload**.

Until (1) exists, kickstaff agents should still implement GL v2 from the published JSON + the GL section of that doc, and refuse to add more name-specific flag tables. The create button reads `commands[].params`. Do not name `gl-create` in the page.

---

## Related

| Doc | Role |
| --- | ---- |
| [kickstaff-kickagent-consumer.md](contracts/kickstaff-kickagent-consumer.md) | Phases, security, what kickstaff owns |
| [kickagent-resource-ui.md](kickagent-resource-ui.md) | How this host renders resource data today |
| [console.md](console.md) | Console is text; pages are tables |
| [register-kickagent-command.md](register-kickagent-command.md) | Catalog → KAM; usually no per-command host TS |
| kickagent `manifest-resources.md` | Publisher schema (write the interpreter there) |
