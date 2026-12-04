# Now

**Updated:** 2026-12-04  
**Focus:** Finish [H1](plan.md) — GL list-detail host, including Klio on the chart. Do not close H1 until the Klio function feedback is built and tested.

**Kickstaff** is the default frontend. Contract: [frontend-guide.md](../../kickagent/docs/kickagent/architecture/frontend-guide.md). Klio host contract: [klio-host.md](../../kickagent/docs/kickagent/architecture/klio-host.md). Phase outcomes: [plan.md](plan.md). Publisher queue is Kickagent **1b** (rentable units); this host still has to finish H1 first.

## This week

- [x] **Klio panel salience (2026-12-04):** her bubbles use a stronger green, yours use yellow, and a small copy icon sits on each bubble and on the transcript. Hover states the intent. More function feedback, if any, still blocks the H1 Klio outcome.
- [ ] **Human smoke:** `/ops/gl` list, include filters, open a row, and save, against the loaded manifest. The 2026-11-03 list-and-open smoke does not count.
- [ ] **Then close H1:** tick the open outcomes in [plan.md](plan.md), mark H1 **Done**, and rewrite this file. H2 (rentable units) waits on Kickagent’s 1b note; do not start it from here.

Keep ≤7 active bullets.

## Blocked

*(none)*

## Done recently

- **Klio host (2026-11-04 – 11-09):** `klio` namespace, panel, streaming `/api/klio` proxy, product-database transcripts and plans, Confirm/Save/Cancel, chats/actions, R badge, console echo. An ask’s context is still only the page label.
- **Ops list store (2026-11-09):** `/ops/gl`, `/ops/sites`, and `/ops/units` redraw from memory. A cached detail is dropped when a later write or a refreshed list row disagrees with it. Console **writes** pages `write-audit-list`.
- **Product database slice (closed 2026-10-30):** `DATABASE_URL` / `DATABASE_URL_DEV` are the product DB. Ops datasets are table rows; `/api/kickagent/run` injects `opsDatabase`. Prod product DB migrated through `0024`. Wiki and progress proxy to Kickagent. See [data-ops-log](data-ops-log.md).

## How to use this file

| Who | Habit |
| --- | --- |
| **Human** | Open this file first; keep ≤7 active bullets. Follow [AGENTS.md](../AGENTS.md) and [.agent/SOP.md](../.agent/SOP.md). |
| **Agent** | Standing aim: [host-mission.md](guides/host-mission.md). Contract: [frontend-guide.md](../../kickagent/docs/kickagent/architecture/frontend-guide.md). Do the first unchecked item. Tick a [plan.md](plan.md) box only when that **phase outcome** is done. |

`now.md` = this slice’s commands. `plan.md` = phase outcomes.

**When This week is all checked:** close the phase — [.agent/SOP.md — Closing a phase](../.agent/SOP.md#closing-a-phase). Rewrite this list for the next phase; do not leave a fully-checked queue.

## Standing list

Low-priority. Not this week’s queue.

- [x] Smoke `/ops/gl` and `/ops/sites` against the current manifest after `load kickagent` (2026-11-03: both list and open detail; sites has no save)
- [x] Ops list rows stay in a memory store so a return visit paints without another command (2026-11-09). Column filters and sort read that store. Pending edits are still out — [client-data-cache-story.md](guides/client-data-cache-story.md) slices B–D.
- [ ] Keep `/ops/units` on thin v1 until kickagent lifts units to list-detail
- [ ] `kam:history` — collapse consecutive duplicates
- [ ] After units are list-detail: drop thin v1 parser path
- [x] Shared list-detail ops chrome: `/ops/[resource]` (`/ops/gl`, `/ops/sites`). Units stays on its own route.
- [x] List-toolbar button from `commands[].params` (2026-12-04, kickagent 0.10.0). `gl-create` on `/ops/gl`. A structural command with no `params` stays off the page.
