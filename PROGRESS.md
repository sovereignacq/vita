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

Published: artifact version 1796595803-6cfd (game JS only). Phase 1 work committed in `a2bd213`.

## Phase 2: manual gameplay QA and system integration corrections
Rollback checkpoint: commit `a2bd213` (= live version 1796595803-6cfd). Write-up: VITA_PROTOTYPE_AUDIT.md, "Phase 2" section.
| Priority | Item | Status |
|---|---|---|
| P0 | Police awareness of assaults; witness and victim reporting; suspect identification on scene | done; browser-tested by real key presses (phase2.cjs) |
| P0 | Officers react to an assault on police at the first hit; colleagues who saw or heard join | done, browser-tested |
| P0 | Phantom "Two detectives" prompt → warrant served by a real unit at the address on file | done, browser-tested (away: nobody home + neighbour message; at home: stop, run, outrun) |
| P0 | Weapon and inventory persistence (wall-clock autosave, save on hide/close, gun HUD at load) | done, browser-tested through the counter UI, refresh and close-reopen |
| P0 | Stop prompt outliving its officer (found by the tests) | done |
| P1 | NPC spawn clustering (interiors, doors, crews, street) | done; 8 browser loads with 0 overlaps |
| P1 | Mobile landscape minigames and prompts | done; emulated touch at 844×390 and 390×844, rotation mid-game |
| P1 | Emergency response ↔ investigation (on-scene identification) | done |
| P2 | Duplicate map names and markers; facility distribution | done; 0 repeated names, markers stable across reloads |
| — | Architecture review of the external blueprint | ARCHITECTURE_GAP_ANALYSIS.md (gap analysis and roadmap; no refactor started) |

**Published: artifact version 1796620710-48f9** (commit 24a90ac). Final results: desktop 61/61, phone 16/16, scenarios 57/57, phase2_core 31/31, life_core 50/50, population 25/25, perf 4/4, legacy browser scripts 16 clean + money3 (a script assumption, explained in the audit).

Tests: `node tests/phase2_core.mjs` (headless) and `node tests/phase2.cjs [desktop|mobile]` (browser, real input; `P2_FROM=assault` resumes at the police sections).

## Root causes found in the audit (Phase 1)
See VITA_PROTOTYPE_AUDIT.md §Root causes for the full list with file:line references.
