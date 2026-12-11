# VITA tests

## Headless (Node 18+, deterministic, seconds)
These tests import the game modules directly, with no renderer.

| File | What it checks |
|---|---|
| `population.mjs` | Names: unique, sex- and heritage-consistent. Households share surnames, parents come before children, skin tones vary, faces vary, every citizen passes `validateCitizen`. Generation is deterministic (checked in a fresh process). |
| `baseline_names.mjs` | Prints the population metrics: shared names, sex mismatches, skin tones. Before/after numbers are in the audit. |
| `life_core.mjs` | `js/life.js` end to end. Shooting → perception → calls → EMS + police dispatched from real stations → treat → transport → hospital → statements. Head shot → death → no report means no response; a found-body report brings police + the Medical Examiner. KO → looting → waking with the memory. Officer KO → injured duty, suspect, report. Perception limits. Burglary transfer and discovery. JSON persistence. |
| `phase2_core.mjs` | Phase 2 rules, headless. Who reports an assault (measured rates by temperament; seen vs. heard; victims; gang victims). A victim's call leads to a report, a named suspect and a unit. Officer assault → two units. Repeated blows → one case. Warrant units travel; nobody home leaves the case open. Storefronts: unique names, catchments, same business count. |
| `perf_life.mjs` | Cost of route planning, the per-frame update under load, and perception with a crowd; size of the life state in the save. |

Run with `node tests/<file>`. Exit code 0 means everything passed.

## Browser scenarios (Playwright + Chromium, software GL, minutes)
`scenarios.cjs` boots the real game and plays the audit's scenarios A–E. It uses the game's own functions (`wound`, `punch`, `koOfficer`, `breakIn`, `carjack`, `lootPanel`) and steps the world with `__vita.worldStep`, the same updates the frame loop runs. It then saves, reloads the page and continues, to check persistence.

You need `playwright` (with Chromium) and a local copy of three.js r160. Set `VITA_THREE_DIR=/path/to/three/` (trailing slash). `boot.cjs` serves the repo through Playwright routes, so no web server is needed.

## Manual-equivalent gameplay (Playwright, real input, minutes)
`phase2.cjs` plays the Phase 2 scenarios through the real input pipeline:
- **Desktop:** Q / E / R and arrow keys, plus mouse clicks at each button's screen position.
- **Phone:** taps on a touch viewport, in 844×390 landscape and 390×844 portrait, including a rotation in the middle of a minigame.

The test sets up but does not decide:
- It places the player and people at a spot, which avoids walking there at about 1 fps.
- It advances the clock with `__vita.worldStep`, the same per-frame update the game runs.
- Everything else is the game's own logic: who saw, who calls, who is sent, who comes for you, what a prompt says.

Commands:
- `node tests/phase2.cjs desktop`: map identity; weapon persistence (buy, refresh, close the tab); spawns over 8 loads; assault and witnesses; repeated blows; knockout and arrest; no-witness assault; striking an officer; fighting an officer; the warrant and the chase.
- `node tests/phase2.cjs mobile`: minigame fit and rotation; stop and door panels in landscape and portrait.
- `P2_FROM=assault node tests/phase2.cjs desktop`: skips the slow persistence and spawn sections, for iterating.

Timing notes (software rendering, about 1 fps):
- The test waits for each swing to finish and for the player to be free before the next press, and for the arrest fade to clear, as a player would.
- Before the phone sections it waits until the page's own timers run on time. Right after boot, a 50 ms `setTimeout` was measured at 74–105 s while shaders compile. The measured latencies are printed.
- Sections that check something must *not* happen (no phantom police, no stale prompt) close earlier sections' cases first, so a real warrant from an earlier section can't mask or cause the result. Each such setup is commented in the file.
- Unrelated life events a player would read and dismiss (an eviction notice, for example) are dismissed and logged. Police prompts are never dismissed by the test.

Each phase has a time limit, and progress lines are timestamped.

## Startup suite (Playwright, real startup, ~40 min)
- `node tests/startup.cjs [fresh existing oldsave portrait landscape constrained safeguards]` (default: all). Covers the 12 required startup cases: existing save, new character, no save, refresh during loading (fired at the start of three stages, including mid-city-build), close and reopen, five repeated launches, phone portrait and landscape by touch, desktop, inventory/weapons/relationships/world state, CPU 4× and 6× with a 512 MB heap cap, plus the save and engine safeguards.
- `VITA_OLD_ROOT=/path/to/an/older/checkout` sets the build that makes the old save (default: the dev worktree of `a2bd213`). `VITA_TAG=name` names the results file `tests/startup-results-<name>.json`.
- Movement is checked against idle drift, because software GL runs at about 1 fps and each frame's step is clamped. The live state is compared with the save while the clock runs, so the clock may only move forward and trained stats may drift by < 0.05; every other field must match exactly.
- Don't run two browser suites at once on a small machine: the gameplay scenarios have timing windows that a shared CPU can miss.

## Mandatory Node runner (Phase 4.1R R0)
`node tests/run_all.mjs [--json out.json] [--seed N] [--logs dir]` runs every Node regression suite (must pass; a missing
suite counts as NOT RUN = failure) and, separately, the `tests/audit41r` reproductions of open bugs as **expected failures**
(REPRODUCED = open, as expected; NOT REPRODUCED = needs review). Browser suites are listed, not run. Exit 1 when any
regression suite fails, times out or is NOT RUN. `tests/seed.mjs` is preloaded into every process to seed `Math.random`
(`VITA_SEED`, default 1). Real-save fixtures live in `tests/fixtures/` (see its README).
