# VITA systems audit — working progress file

Resume point for the systems audit & overhaul (brief: "Prototype Systems Audit, Bug Fixes & Gameplay Intelligence Overhaul").
Checkpoint before any change: local git commit `5f89d27` (live artifact version 1796586584-17c9).
Final write-up goes in `VITA_PROTOTYPE_AUDIT.md`.

## How to run things
- Game: serve this folder over HTTP and open `index.html` (tests use Playwright with routes; see `tests/README.md`).
- Node simulation tests (fast, deterministic): `node tests/<name>.mjs`.
- Browser scenario tests: `node tests/browser/<name>.cjs` (Playwright + swiftshader; slow, ~1 fps).

## Phase status
| # | Phase | Status |
|---|-------|--------|
| 1 | Repository inspection & architecture audit | done (root causes below) |
| 2 | Shared entity state & event infrastructure (`js/life.js`) | in progress |
| 3 | Character generation & identity validation | pending |
| 4 | NPC awareness, decisions, memory | pending |
| 5 | Health lifecycle (injury / unconscious / death) | pending |
| 6 | Crime incidents & witness reporting | pending |
| 7 | Police intelligence & dispatch | pending |
| 8 | Vehicle occupancy & controller fixes | pending |
| 9 | Emergency medical response | pending |
| 10 | Carjacking & vehicle theft | pending |
| 11 | Burglary & property theft | pending |
| 12 | Searching & looting | pending |
| 13 | Persistence & save/load | pending |
| 14-16 | Cross-system tests, performance, regression | pending |

## Root causes found in the audit (Phase 1)
See VITA_PROTOTYPE_AUDIT.md §Root causes for the full list with file:line references.
