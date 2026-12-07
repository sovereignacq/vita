# VITA tests

## Headless (Node 18+, deterministic, seconds)
These tests import the game modules directly, with no renderer.

| File | What it checks |
|---|---|
| `population.mjs` | Names: unique, sex- and heritage-consistent. Households share surnames, parents come before children, skin tones vary, faces vary, every citizen passes `validateCitizen`. Generation is deterministic (checked in a fresh process). |
| `baseline_names.mjs` | Prints the population metrics: shared names, sex mismatches, skin tones. Before/after numbers are in the audit. |
| `life_core.mjs` | `js/life.js` end to end. Shooting → perception → calls → EMS + police dispatched from real stations → treat → transport → hospital → statements. Head shot → death → no report means no response; a found-body report brings police + the Medical Examiner. KO → looting → waking with the memory. Officer KO → injured duty, suspect, report. Perception limits. Burglary transfer and discovery. JSON persistence. |
| `perf_life.mjs` | Cost of route planning, the per-frame update under load, and perception with a crowd; size of the life state in the save. |

Run with `node tests/<file>`. Exit code 0 means everything passed.

## Browser scenarios (Playwright + Chromium, software GL, minutes)
`scenarios.cjs` boots the real game and plays the audit's scenarios A–E. It uses the game's own functions (`wound`, `punch`, `koOfficer`, `breakIn`, `carjack`, `lootPanel`) and steps the world with `__vita.worldStep`, the same updates the frame loop runs. It then saves, reloads the page and continues, to check persistence.

You need `playwright` (with Chromium) and a local copy of three.js r160. Set `VITA_THREE_DIR=/path/to/three/` (trailing slash). `boot.cjs` serves the repo through Playwright routes, so no web server is needed.
