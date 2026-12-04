# Plan

Living roadmap. **plan vs now:** this file is **phase outcomes** (is the phase done?). Session-level commands live in [now.md](now.md). Do not maintain the same checklist in both.

**Closing a phase:** tick outcomes here, mark the status row **Done**, then rewrite `now.md` for the next phase. Full steps: [.agent/SOP.md — Closing a phase](../.agent/SOP.md#closing-a-phase). Do not close H1 while its Klio outcome is open.

kickstaff is the **reference host** for kickagent’s command manifest. Office data and commands live in kickagent; this repo authenticates, runs `kickagent:*`, and builds UI from `resources.*` by **class**. Standing aim: [guides/host-mission.md](guides/host-mission.md). Publisher roadmap: [kickagent plan](../../kickagent/docs/plan.md).

Host phase ids use **H** so they are not confused with kickagent’s 1a/1b/… numbers. H1 tracks the host side of kickagent **1a** (GL). H2 tracks the host side of kickagent **1b** (sites, rentable units, owners). H3 is the units lift, after the publisher leaves the thin v1 path.

## Klio (cross-cutting)

**Klio** is the clerk published by Kickagent (`/klio`). She is not a host phase, not a second product, and not a `resources.*` screen. The panel, the transcript, and the action card live here. Kickagent owns the prompt, the catalog, and `write_audit`. Host contract: [klio-host.md](../../kickagent/docs/kickagent/architecture/klio-host.md). Panel behavior: [guides/KlioPanel.md](guides/KlioPanel.md).

She rides every phase below. When that phase’s records and commands exist, this host must let a person ask her and confirm her writes. The panel merely existing does not tick the box.

| Rule | Meaning |
| ---- | ------- |
| One outcome per phase | Each phase has a **Klio** checkbox. Tick it when this host can do that phase’s Klio work through the published commands. |
| Same catalog | She calls catalog commands. This repo does not map English to `gl-list` or any other command. |
| Browser talks to the host | The browser posts to `/api/klio`. The host checks the session and proxies to manifest `klio` with `opsDatabase`. No model key in this repo. |
| Writes wait on Confirm | A question runs immediately. A change is a stored plan. **Confirm** runs `plan.calls`. **Save** and **Cancel** do not. The card heading is `plan.title`. The bubble is the reply. |
| Reasoning stays separate | Tool-round sentences are not merged into the reply and are not stored on the plan. |
| Host stores the thread | The product database holds the transcript and the action row for the signed-in user and the active dataset. Kickagent writes `write_audit` when Confirm runs each call. |

Foundation already in this repo (2026-11-09) is not a substitute for the per-phase checkbox: `klio` namespace, panel, streaming proxy, product-database transcripts and plans, Confirm/Save/Cancel, chats/actions, the R badge, console echo, and the writes view. An ask’s context is still only the page label. The fuller packet in klio-host (open resource, filter, sort, derived row ids, unsaved edits) is not built.

## Phase status

| Phase | Name | Status | Proof (when Done) |
| ----- | ---- | ------ | ----------------- |
| H1 | Generic list-detail host (GL) | **In progress** — see [now.md](now.md) | — |
| H2 | Sites and rentable units | **In progress** — sites list/show landed; rest waits on kickagent 1b | — |
| H3 | Units lift to list-detail | Not started (waits on kickagent) | — |

---

## Phase H1 — Generic list-detail host (GL)

**Goal:** kickstaff consumes `resources.gl` (`class: "list-detail"`, resource version 2) with reusable builders. No accounts-only flag tables. Host side of kickagent phase **1a** (in Review there; list-detail shipped in package **0.3.0**).

**Outcomes:**

- [x] Standing host mission documented; agents read it before `resources.*` work.
- [x] Manifest parser discovers list-detail by `class` (and still accepts units v1).
- [x] `/ops/gl` list/detail/save driven from schema filters, `recordKey`, and field `flag`s. `/ops/accounts` redirects there.
- [x] One-way fields (`irreversible`) lock and confirm; command `role` parsed so shortcuts are never buttons (kickagent 0.6.0).
- [ ] Human smoke: `/ops/gl` against a live **0.3.0+** manifest (filters + save). A list-and-open smoke on 2026-11-03 does not tick this.
- [ ] **Klio:** Chart questions and proposed writes go through this panel. The card uses `plan.title` and the stored calls. Confirm runs those calls. Transcript and plan are stored for the user and dataset. Do not tick until the remaining function feedback for this phase is built and tested.

**Acceptance:** An admin can list, filter, open, and save a GL account in kickstaff without host code that names `--include-hidden` or GL edit flags outside the cached schema. The same person can ask Klio to do that chart work and confirm it on the card, with no second write path.

**Optional leftovers (do not block Done):** console polish, hub card labeling.

---

## Phase H2 — Sites and rentable units

**Goal:** Host side of kickagent **1b**. Sites already list and show through the same builders. Rentable units under a site use those builders when the publisher ships them. No sites-only form constants. (`resources.properties` was the old name; the published resource is `resources.sites`.)

**Outcomes:**

- [x] `/ops/sites` lists and shows sites from the manifest (smoke 2026-11-03). Show-only; no save.
- [ ] Rentable units under a site use the list-detail builders once kickagent publishes them. Legacy `/ops/units` stays the thin v1 mirror until that lift.
- [ ] **Klio:** Ask and confirm on sites and rentable units through the same panel and card. No second assistant. Legacy `units-*` is not that work.

**Acceptance:** A manager can open sites the same way as accounts, and can ask Klio about sites and rentable units once those commands exist. Listings and applications are not this phase.

---

## Phase H3 — Units lift to list-detail

**Goal:** Drop the thin units v1 parser path once kickagent publishes units as list-detail.

**Outcomes:**

- [ ] `/ops/units` uses the list-detail builders.
- [ ] v1-only units parse path removed or reduced to a short-lived fallback.
- [ ] **Klio:** Units asks and confirms use that list-detail resource, not a units-only chat and not the v1 screen.

**Acceptance:** One host path for every list-detail resource, including units, and Klio uses that same path.

---

## Delivered (so far)

| Artifact | Where |
| -------- | ----- |
| Host mission | [guides/host-mission.md](guides/host-mission.md) |
| list-detail builders | `KickagentListFilters`, `KickagentListDetailSplitView`, `listDetailForm.ts` |
| GL chrome | `/ops/gl` (`/ops/accounts` redirects) |
| Sites chrome | `/ops/sites` (show-only) |
| Klio panel | [guides/KlioPanel.md](guides/KlioPanel.md) — namespace `klio`, `/api/klio`, product-db transcripts and plans |
| Console text rows | `listRowLine.ts` + shared result timestamp |
| Ops list store | `opsListCache` — list snapshots, detail dropped when a write or a newer list row disagrees |
| Writes view | Console **writes** pages `write-audit-list` |
