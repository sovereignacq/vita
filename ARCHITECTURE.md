# VITA — Technical Architecture Record

Repository: https://github.com/sovereignacq/vita · Build: Three.js r160, ES modules, no bundler, no server code.
Detailed design review: `ARCHITECTURE_GAP_ANALYSIS.md` (blueprint verification, gaps, supplementary architecture §9).
Audit-era architecture notes: `VITA_PROTOTYPE_AUDIT.md` §2.

## 1. Runtime shape

- One static page (`index.html`). three.js and its addons come from `cdn.jsdelivr.net` (import map); everything else is local.
- About 5,650 lines of game code in `js/`, plus about 12 MB of base64 asset bundles in `assets/`, loaded as modules.
- Single thread. One `requestAnimationFrame` loop (`frame()` in `game.js`), wrapped in try/catch. A frame error is reported in
  the HUD ("Glitch (game kept running)") and the loop continues.
- Persistence: `localStorage` only (see §4).

## 2. Modules

| Module | Responsibility | Reads / writes |
|---|---|---|
| `map.js` | Port Sterling layout: 16 districts on a 32×32 km design map, built at 8 km browser scale; roads, lots, 7,979 named businesses and civic sites, El stations | static, seeded |
| `world.js` | City meshes (instanced), chunk streaming (`updateChunks`), colliders and the door grid, signs (`signStream`), day/night materials | `M.lots` |
| `streets.js`, `props.js`, `tex.js`, `atlas.js` | Street signs, CC0 props, procedural and photo textures, atlas data | — |
| `people.js` | `citizens[]` (2,600 generated, seeded), walkers (near people on foot), traffic, parked cars | citizens |
| `human.js`, `anim.js` | Skinned citizen bodies (MakeHuman CC0 kit), retargeted animation clips | — |
| `life.js` | Shared life state: health lifecycle, inventories, incidents, perception (sight lines, hearing), decisions (Heat/Nerve/Pride/Conscience), reports, unit dispatch (police, EMS, medical examiner) | citizens, incidents, units |
| `sim.js` | Player state `S`, the clock, money, jobs, crimes and cases, the day tick, save/load | `S`, citizens |
| `nemesis.js`, `gangs.js`, `empire.js`, `guns.js` | Nemesis records, gang territory, the drug trade, firearms | `S`, citizens |
| `interiors.js` | Interior generation, seamless entry | lots |
| `story.js`, `audio.js` | Intro, calls, sound | — |
| `game.js` | Boot, input (keyboard, mouse, touch, gamepad), camera, HUD and panels, interaction glue between all of the above | everything |

Rule (the Mesh Rule, concept doc §2): systems share one state (citizens, incidents, `S`) instead of keeping private copies.
Police act only on what someone perceived or reported (no omniscient police, no wanted stars).

## 3. Startup sequence

Added in the crash fix (VITA-BUG-0044/0045). Each stage marks `window.__vitaBoot` and moves the loading bar. The page yields a frame between stages so the bar paints.

| Stage | What runs | Failure handling |
|---|---|---|
| `engine` | `index.html` guard starts; the module graph loads (three.js from the CDN, game modules, asset bundles) | Script/module load error → "Could not load the 3D engine" + Try again. Nothing after 30 s → "Still waiting" + Try again / Keep waiting. WebGL creation error → "3D graphics are unavailable". |
| (checks) | three.js revision, WebGL context, storage probe | Wrong revision → warning; no storage → playable, with a notice that progress can't be saved |
| `people` | `HB.load()` body kit | Falls back to simple figures (warning recorded) |
| `city` | `W.build()` meshes, colliders, sign plates | Error → "VITA could not finish loading — city stage failed" + Try again |
| `surfaces` | Photo surfaces (decoded in parallel since boot) | Falls back to drawn textures |
| `streets` | `SG.build()` street signs | fatal, reported |
| (async) | `PR.load()` CC0 props | Falls back silently (warning recorded) |
| `population` | `P.genPopulation(2600)` | fatal, reported |
| `gangs` | `GG.init()`, `P.genParked()` | fatal, reported |
| `maps` | Region and big map canvases | fatal, reported |
| `ready` | Title screen; `BOOT.done()` logs total time, stage times, JS heap and long tasks; memory sampling starts (once a minute) | — |

- **Duplicate-init guard:** `boot()` runs once per page, and a second copy of the guard script does nothing.
- **Stall watchdog:** reports, never kills: a slow phone may just be slow.
- **Entering the world** (Continue or New Character) is wrapped too. A failure there shows a panel, keeps the save and offers a reload.

## 4. Save format and compatibility

- Key `vita_save_v2`: `{ S, cit: [changed citizens], stolen: [parked ids] }`. Written on inventory change (checked every second),
  every 30 s while playing, and when the page is hidden or closed.
- **Validation (`checkSave`)** requires JSON, `S.name` (string), `S.look`, a finite `S.t`, and `cit` as an array if present.
- **Backward compatibility:**
  - saves from versions 6cfd and 48f9 load unchanged (verified by `tests/startup.cjs` oldsave);
  - saved citizen ids missing from the current city are skipped and counted rather than failing the load;
  - `migrateLots`, `N.migrate` and `GN.bind` upgrade older fields at `beginPlay`.
- **Never destructive:**
  - `vita_save_v2_prev` is a rolling backup (the save being replaced, at most every 10 min, only if it is readable);
  - an unreadable save is copied to `vita_save_v2_unreadable` before anything could overwrite it;
  - Continue uses the backup if the main save is unreadable, and says so.

## 5. Memory and performance budget (browser)

- Storefront signs:
  - about 30 shared trade-plate textures;
  - at most 240 streamed name textures (512×96 RGBA, about 0.2 MB each, about 47 MB of canvas memory at the cap);
  - drawing is limited to about 6 ms per 250 ms tick (40 ms for the first fill).
- Measured title-screen footprint after the fix (desktop container):
  - browser RSS 1.21 GB (1.25 GB in 6cfd, 4.41 GB in 48f9);
  - JS heap about 265 MB.
- City meshes are instanced and split into 400 m chunks (far 1,250 m, near detail 420 m).
- In-game sampling: `__vitaBoot.samples` (JS heap, renderer texture and geometry counts, live sign textures).

## 6. Browser prototype vs Unreal Engine 5

| Area | Browser prototype (this repo) | UE5 production (separate future project) |
|---|---|---|
| Purpose | Playable reference for the simulation rules; fast iteration | Shipping game at the concept doc's AAA standard |
| Rendering | Three.js r160, WebGL2, optional post (GTAO, bloom); 8 km city at reduced scale | Nanite/Lumen, World Partition + Data Layers; 32 km region |
| Characters | MakeHuman CC0 skinned kit, procedural faces, retargeted clips | Modular pawns, morph targets, Chaos Cloth, Groom |
| Behaviour | Decisions in `life.js` (simulation layer); walkers embody them | StateTree/Behavior Tree for embodiment only. Decisions stay in a shared simulation layer. |
| Population | 2,600 citizens simulated; walkers near the camera | Doc target 33k+ with LOD'd simulation |
| Persistence | localStorage JSON | Save game objects, cloud saves |
| Data | Tables in JS modules | `UDataTable` / `UPrimaryDataAsset` fed from the same tables (roadmap B4) |

The UE5-only recommendations are listed in `ARCHITECTURE_GAP_ANALYSIS.md` §7. They are deliberately not built here.

## 7. Master System Registry

Statuses: Not Started · In Development · Partially Implemented · Implemented — Untested · Verified Working · Known Issues · Broken · Blocked · Requires Refactoring.
"Verified" means covered by an automated or input-driven test listed in `TEST_RESULTS.md`.

| System | Status | Evidence / notes |
|---|---|---|
| Startup and loading (staged, guarded) | Verified Working | `tests/startup.cjs` (VITA-BUG-0044/0045) |
| Save/load, backup, recovery | Verified Working | `tests/startup.cjs` existing, oldsave, safeguards; `phase2.cjs` persistence |
| City generation and map (unique names, distribution) | Verified Working | `phase2_core.mjs` map checks |
| Storefront sign streaming | Verified Working | memprobe + profile measurements; visual check in the startup runs |
| Character generation and identity | Verified Working | `population.mjs` 25/25 |
| Health lifecycle (injury, unconscious, death, bodies persist) | Verified Working | `life_core.mjs`, scenarios |
| Perception and decisions | Verified Working | `life_core.mjs`, `phase2.cjs` |
| Crime, incidents, cases, witness reporting | Known Issues | Works and is tested; evidence growth is still a random roll (VITA-BUG-0049), one warrant slot (0048), charges at booking (0054) |
| Police patrol and dispatch, arrests | Known Issues | Tested; no weapon escalation (VITA-BUG-0052); red-light stop without the car (0051) |
| EMS and medical examiner | Partially Implemented | No stretcher (VITA-BUG-0055); ME on screen not browser-verified (0058) |
| Vehicles, traffic, carjacking | Verified Working | scenarios; far-sim vehicles simplified (VITA-BUG-0056) |
| Burglary, containers, looting | Verified Working | scenarios; night sleepers waking not browser-verified (0058) |
| Guns (buy, carry, aim, fire, wounds) | Verified Working | `phase2.cjs` persistence and HUD; scenarios |
| Inventory persistence | Verified Working | `phase2.cjs`, `startup.cjs` |
| Fights and minigames (touch, keyboard, pad) | Verified Working | `phase2.cjs` desktop and phone |
| Mobile layout (portrait, landscape) | Verified Working (emulated) | `phase2.cjs`, `startup.cjs`; no real device (VITA-BUG-0060) |
| Gangs and territory | Implemented — Untested | Pre-git build-out; no dedicated test |
| Nemesis, identity and concealment | Implemented — Untested | Pre-git; partial coverage via scenarios |
| Drug trade and empire | Known Issues | Off-screen raids (VITA-BUG-0050); no dedicated test |
| Jobs, money, business ownership | Implemented — Untested | Pre-git; no dedicated test |
| Loop fame and castings | Implemented — Untested | Pre-git |
| Interiors and seamless entry | Verified Working | scenarios, `phase2.cjs` |
| Schedules and roles | Known Issues | No wrap past midnight (VITA-BUG-0024) |
| Character visual patch (clothes edges, hairline, coats) | Not Started | Pending from the pre-git task list |
| De-block visuals (rounded buildings and cars, Drive models) | Partially Implemented | In progress before version control |
| Evidence ledger, physical raids, officer escalation | Not Started | ROADMAP B2, C2, C4 |
