# VITA — browser prototype

VITA is a grounded life-simulation sandbox set in the fictional city of Port Sterling. This repository holds the
**browser prototype**: a Three.js (r160) build that runs in any modern browser and is published as a claude.ai artifact.
It is the playable reference for the systems in the design document. A production version in Unreal Engine 5 is a separate,
future project (see `ARCHITECTURE.md`, "Browser prototype vs UE5").

## Links (verified)

| What | Where |
|---|---|
| Repository (official) | https://github.com/sovereignacq/vita |
| Playable build (claude.ai artifact, private to its owner) | https://claude.ai/artifact/UXj5a2GkV56PL1ZbcgEGNB |
| Design document (concept doc, Google Docs) | https://docs.google.com/document/d/138WlA4exV5QBU9jeNMBkkfdMeqSlYvrMeTi1xJgBK6Y/edit |
| Master Development Log (Google Docs) | see `DEVELOPMENT_LOG.md` → "Links" (the document's URL is recorded there once created) |

Branches: `main` is the stable production branch, and its tip is the build that is published (or about to be).
`develop` is the working branch. Work lands on `develop`, is tested, and is then fast-forwarded or merged into `main`.

## Run it

```sh
python3 -m http.server 8765      # from the repo root
# open http://localhost:8765/index.html
```

three.js is loaded from `cdn.jsdelivr.net` (see the import map in `index.html`). With no internet access, the loading screen
says so and offers a retry. It does not leave the bar frozen.

## Tests

| Suite | Command | Kind |
|---|---|---|
| Population & identity | `node tests/population.mjs` | node, deterministic |
| Life systems (health, incidents, dispatch) | `node tests/life_core.mjs` | node, deterministic |
| Phase 2 core rules | `node tests/phase2_core.mjs` | node, deterministic |
| Life-system performance | `node tests/perf_life.mjs` | node |
| Browser scenarios | `node tests/scenarios.cjs` | Playwright + software GL, several minutes |
| Phase 2 gameplay (real input) | `node tests/phase2.cjs` | Playwright, desktop and phone |
| **Startup** (12 scenarios, saves, safeguards) | `node tests/startup.cjs` | Playwright, ~30–60 min |

The browser suites need Playwright with Chromium and a local three.js r160 copy (`VITA_THREE_DIR=/path/to/three/`).
See `tests/README.md` for timing notes, and `TEST_RESULTS.md` for the latest results.

## Layout

| Path | Contents |
|---|---|
| `index.html` | Page, styles, HUD markup, startup guard (loading stages, error and retry box) |
| `js/game.js` | Boot sequence, game loop, input, HUD, interactions, police and chase glue |
| `js/world.js` | City geometry, chunk streaming, storefront signs (streamed by distance) |
| `js/map.js` | Port Sterling: districts, roads, lots, businesses, stations |
| `js/people.js` | Citizens, walkers, traffic, parked cars |
| `js/life.js` | Shared health, inventory, incidents, perception, dispatch (police/EMS/ME) |
| `js/sim.js` | Player state, time, money, jobs, crime cases, save/load |
| other `js/*.js` | Interiors, guns, gangs, nemesis, drug trade, audio, textures, props, streets, story |
| `assets/*.js` | Base64 bundles: citizen body kit (MakeHuman CC0), animations, CC0 props, surfaces and HDRI (Poly Haven) |
| `design/` | Map atlas sources (not published with the game) |
| `tests/` | Test suites (not published) |
| `tools/` | Asset build scripts (not published) |

## Documentation

| File | Purpose |
|---|---|
| `CLAUDE.md` | Working rules and the session start and end protocol |
| `DEVELOPMENT_LOG.md` | Chronological history, dashboard, session notes |
| `CHANGELOG.md` | Patch history by version |
| `KNOWN_ISSUES.md` | Master Bug Tracker (`VITA-BUG-NNNN`, resolved bugs are kept) |
| `ARCHITECTURE.md` | Technical architecture, system registry, browser vs UE5 |
| `TEST_RESULTS.md` | Testing and QA record |
| `ROADMAP.md` | Planned work |
| `VITA_PROTOTYPE_AUDIT.md` | Detailed report of the Phase 1 systems audit and the Phase 2 QA fixes |
| `ARCHITECTURE_GAP_ANALYSIS.md` | Review of the external architecture blueprint and the phased roadmap behind `ROADMAP.md` |
