# VITA systems audit — working progress file

Resume point for the systems audit & overhaul (brief: "Prototype Systems Audit, Bug Fixes & Gameplay Intelligence Overhaul").
Checkpoint before any change: local git commit `5f89d27` (live artifact version 1796586584-17c9).
Final write-up goes in `VITA_PROTOTYPE_AUDIT.md`.

## How to run things
- Game: serve this folder over HTTP and open `index.html`.
- Node simulation tests (fast, deterministic): `node tests/population.mjs`, `node tests/life_core.mjs`.
- Browser scenario tests: `node tests/scenarios.cjs` (Playwright + swiftshader; several minutes).

## Phase status
| # | Phase | Status |
|---|-------|--------|
| 1 | Repository inspection & architecture audit | done: VITA_PROTOTYPE_AUDIT.md §1 |
| 2 | Shared entity state & event infrastructure (`js/life.js`) | done, node-tested |
| 3 | Character generation & identity validation | done, node-tested (tests/population.mjs) |
| 4 | NPC awareness, decisions, memory | done: perception and decisions node-tested; walker reactions wired |
| 5 | Health lifecycle (injury / unconscious / death) | done: bodies persist and stream back in |
| 6 | Crime incidents & witness reporting | done: Sim.crime witnesses come from perception |
| 7 | Police intelligence & dispatch | done: injured-officer state, suspect memory, recognition |
| 8 | Vehicle occupancy & controller fixes | done: seats, empty-car invariant, stop → secure → exit |
| 9 | Emergency medical response | done: drawn ambulances; crews kneel, treat, load; hospital stay |
| 10 | Carjacking & vehicle theft | done: real drivers, temperament reactions, ownership kept |
| 11 | Burglary & property theft | done: containers, transfer once, occupants, discovery, pawn |
| 12 | Searching & looting | done: down/dead bodies, real inventory, memory on waking |
| 13 | Persistence & save/load | done: life state and citizen records saved; reload in scenario test |
| 14-16 | Cross-system tests, performance, regression | done: scenarios 57/57, life_core 50/50, population 25/25, perf 4/4, legacy browser scripts 17/17 clean |

Published: artifact version 1796595803-6cfd (game JS only).
Uncommitted: the game wiring after commit d2e1852. The session's permission check blocked the commit; it's waiting on the user.

## Root causes found in the audit (Phase 1)
See VITA_PROTOTYPE_AUDIT.md §Root causes for the full list with file:line references.
