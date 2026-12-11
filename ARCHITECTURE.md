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
| `sim.js` | Player state `S`, the clock, money, jobs, crimes and cases, the day tick, save/load, households and relationships (Phase 4) | `S`, citizens |
| `saves.js` | Save storage (Phase 4): checked writes, generations, slots, archives, metadata, export/import | localStorage |
| `nemesis.js`, `gangs.js`, `empire.js`, `guns.js` | Nemesis records, gang territory, the drug trade, firearms | `S`, citizens |
| `coherence.js` | Character coherence (Phase 3): one deterministic validator for job / age / gang combinations, run before the population is final (`finalize`) and on old saves (`migrate`). Never reads heritage, sex, neighbourhood or income | citizens |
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

- Key `vita_save_v2`: `{ S, cit: [changed citizens], stolen: [parked ids] }`; since Phase 4 also `schema: 3`, `savedAt` and `gangs` (see §9.1 for generations, slots, archives and the metadata record). Written on inventory change (checked every second),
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
| Save/load, backup, recovery | Verified Working | `tests/startup.cjs` existing, oldsave, safeguards; `phase2.cjs` persistence; Phase 4 storage in §9.1 |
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
| Gangs and territory | Implemented — Untested | Pre-git build-out; membership now passes `coherence.js` (`phase3_core.mjs`); territory itself has no dedicated test |
| NPC combat lifecycle (who may fire; knockdown, recovery, despawn, reload) | Verified Working | `combatOK` gate; `phase3.cjs` (browser, every NPC shot audited), VITA-BUG-0062 |
| Officer injury and recovery (duty phases) | Verified Working | `phase3_core.mjs`, `phase3.cjs` §1–2, §6 (VITA-BUG-0063) |
| Faction-aware witness and victim decisions | Verified Working | `phase3_core.mjs` faction sections (VITA-BUG-0064) |
| Character coherence validator and save migration | Verified Working | `phase3_core.mjs` coherence and migration sections (VITA-BUG-0065, 0066) |
| Nemesis, identity and concealment | Implemented — Untested | Pre-git; partial coverage via scenarios |
| Drug trade and empire | Known Issues | Off-screen raids (VITA-BUG-0050); no dedicated test |
| Jobs, money, business ownership | Implemented — Untested | Pre-git; no dedicated test |
| Loop fame and castings | Implemented — Untested | Pre-git |
| Interiors and seamless entry | Verified Working | scenarios, `phase2.cjs` |
| Schedules and roles | Known Issues | No wrap past midnight (VITA-BUG-0024) |
| Character visual patch (clothes edges, hairline, coats) | Not Started | Pending from the pre-git task list |
| De-block visuals (rounded buildings and cars, Drive models) | Partially Implemented | In progress before version control |
| Evidence ledger, physical raids, officer escalation | Not Started | ROADMAP B2, C2, C4 |
| Save storage, pause menu, export/import (Phase 4) | Verified Working (automated) | `phase4_save.cjs`; the real-device cause of VITA-BUG-0076 is not yet confirmed |
| Households from character creation; dating → move-in → engaged → married | Verified Working (headless) | `phase4_family.mjs` 38/38 (VITA-BUG-0081, 0088); intake screens not browser-driven |
| Walker destinations, separation, persistent staffing | Verified Working | `phase4_world.mjs`, `phase4_e2e.cjs` B, C, H (VITA-BUG-0083, 0084, 0093) |
| Police perception: walking and driving officers | Verified Working | `phase4_police.cjs` 10/10 (VITA-BUG-0078, 0079, 0073) |
| Conversations (diminishing returns, context, memory) | Verified Working | `phase4_world.mjs`, `phase4_e2e.cjs` F (VITA-BUG-0085) |
| College courses | Verified Working | `phase4_e2e.cjs` E (VITA-BUG-0087) |
| Drift rideshare (driven, not teleported) | Verified Working | `phase4_visual.cjs`, `phase4_e2e.cjs` A, D (VITA-BUG-0086) |
| Home interiors with rooms; door surrounds; water surface | Verified Working (rendered) | screenshots inspected (VITA-BUG-0089, 0090, 0091) |
| Clothing drape | Implemented — Untested (visually inconclusive) | VITA-BUG-0092 |
| Off-screen simulation levels; family routines | Partially Implemented | ARCHITECTURE §9.9 |
| Developer diagnostics (save, NPC, business, household) | Implemented — Untested | Pause menu → Diagnostics |
| GPU memory over a long session: NPC bodies and interior rooms freed when they leave | Verified Working (automated, before/after) | `phase4_leak.cjs`, `phase4_leak2.cjs`, `phase4_e2e.cjs` I (VITA-BUG-0094, 0095); a multi-hour session on a phone is not run |

## 8. NPC combat, duty phases, faction decisions and character coherence (Phase 3, December 2026)

All four parts extend the existing shared state (citizens, incidents, `S`); none keeps a private copy (Mesh Rule).

### 8.1 One gate for every NPC attack (`game.js`)
- `combatOK(w)`: the walker is in `walkers.list`, in the scene, not knocked down, alive, able to act (`LF.canAct`), not hurt on duty,
  carries a gun item (`LF.sidearm`, read from the citizen's inventory) and the player is not inside an interior.
- It is checked when combat starts (`startShooter`, `copEngage`, the gang reply in `gunNoise`), on every frame of `updateShooters`
  (a failing shooter stands down: the gun model leaves the hand, the item stays in the inventory), and again inside `npcShot`.
- `npcShot` fires only from the muzzle of the gun on the owner's body (within 1.6 m); there is no fallback position. A refused shot
  increments `ghostShots` (should stay 0; `__vita.integrity()`).
- Controllers: a walker under `ctl` is held by exactly one controller (the chase lead or backup, or a confront). `unclaim(w)` hands
  a walker back to the street (re-anchored where they stand). `lifeFrame` sweeps once a second for a walker under `ctl` that no
  controller holds, releases it and counts it in `orphanCtl`.
- Getting up (`people.js` → `WH.up`) clears every combat and controller slot and re-reads the person's state.

### 8.2 Officer duty phases (`life.js`)
- `c.duty = { state: 'injured', phase, inc, suspect, since, at, assess, trail[] }` while an officer is hurt; `LF.dutyPhase(c)`.
- Phases: incapacitated (knocked down) → on waking, `assess(c)` (injuries, mobility, weapon, can defend, attacker known / near,
  officers near, need medical, need assistance) → requesting assistance or awaiting medical → receiving medical help (EMS treating)
  → transported (hospital) or off duty injured (treated and released) → returning to duty (healthy, after 4 h) → on duty (after 1 h).
- What the officer knows is what they perceived: `koOfficer` records the attacker only if the player was inside their field of view;
  `assess` reads `attackerNear` from `host.around` (line of sight, 30 m). No supernatural knowledge.
- On the street, `injuredOfficer(w)` keeps a waiting officer where they are (on the radio, backing away from a visible attacker)
  and sends an off-duty-injured officer to the nearest door. They do not fire, chase or patrol.

### 8.3 Faction layer on witness and victim decisions (`life.js`)
- `decide(c, ev, p) = factionLayer(c, ev, p, decideBase(...))`: the existing decision table first, then affiliation adjusts it.
- `affiliation(c, ev)` reads: membership and loyalty, informant status, trust in police (conscience, gang, hustling, jail, past
  arrests), the victim's and offender's sets, family ties (`kinOf`), and whether this is on their set's ground.
- Outcomes include: no call on one of their own or on family; help for family; informants pass it on quietly; an attack on their set
  may be handled by the set (`I.setAlerted`); a corrupt officer with ties looks the other way; a stranger with very low trust in
  police stays out of it. Individual dials still vary the result. The base table's perception rules (saw / heard) are unchanged.
- Victims: `victimDecides` uses the same trust and loyalty values instead of a flat penalty for membership.

### 8.4 Character coherence (`coherence.js`)
- Hard constraints: minimum age per job (the junior title is used below it), workers have a workplace, sworn staff (officers,
  guards, court and jail workers) are not active members, nobody is both a former and a current member.
- Soft constraints: professionals (analyst, instructor, caseworker, nurse, paramedic, medic) as members; ties without a badge.
- Exceptional archetypes, kept rare and deterministic (`u01(id, salt)`): corrupt officer (`ties`), member with a qualified career,
  former member (`formerGang`).
- `mayJoin(c, g)` is consulted while gangs recruit (`gangs.js`); a refused pick keeps its slot and is filled later from eligible
  people, so set sizes stay the same. `finalize()` then checks everyone and corrects only the conflicting attribute (a title, or
  membership with its colours); names, homes, relationships, inventories and memories are never touched.
- Old saves: `Sim.applySave` builds the generated jobs map before applying the save, then `CO.migrate` restores roster jobs that the old
  gang pass had overwritten and applies the same corrections. Each change is logged in `S.migrated`.
- `coherence.js` never reads heritage, sex, neighbourhood or income (`phase3_core.mjs`: the same person with any heritage, sex or
  wealth gets the same answer). Reviewed and kept, to preserve existing identities: the pre-existing recruitment draw in `gangs.js`
  combines living in the set's territory, the set's age range (`fits`) and a per-person hash against a base rate that is higher for
  men (0.20) than women (0.07). No single attribute decides membership; this is recorded so it can be revisited.


## 9. Saves, households, a living street and immersion (Phase 4, December 2026)

Bug IDs: VITA-BUG-0076 to 0095 and 0073 (`KNOWN_ISSUES.md`, Phase 4). Tests: `TEST_RESULTS.md` (Phase 4).

### 9.1 Save storage (`saves.js`, new)
- One module decides how a save reaches the browser's storage and comes back. `Sim.save()` builds the JSON; `SV.writeMain` checks it with
  `checkSave` **before** storing, stores it, and reads it back. A save that would not load is never written over a good one.
- Keys: `vita_save_v2` (main, unchanged so every older save loads), `vita_save_v2_prev`, rolling generations `vita_gen_0..2` (at most one
  every 10 real minutes), manual slots `vita_slot_1..3`, earlier lives `vita_archive_<time>` (a new life never overwrites the old one),
  and `vita_save_meta` (what was saved, when, the last error). Nothing here deletes a main save, slot or archive; when storage is full the
  oldest generation goes first, then the old backup; if it still does not fit, the save is refused and the player is told.
- Save JSON: `{ schema: 3, savedAt, S, cit, stolen, gangs }`. `schema` and `gangs` are new; saves without them load (migrations are
  recorded in `S.migrated`).
- The title screen uses `vita_save_meta` to say *why* Continue is off: nothing saved in this browser yet, storage blocked, or "a save for X
  was written on … and is gone" (cleared by the browser). Storage is per browser/app and per profile, so a save code (`VITA1:` + JSON)
  moves a life between them (pause menu → Export or import).
- Saves happen every 30 s, on inventory change, on `pagehide`, `visibilitychange` (hidden) and `beforeunload`, on Save game, and on Save
  and exit.

### 9.2 Pause menu and diagnostics (`game.js`)
- Esc or the Menu button: time and the player stop (`menuPause`). Options: Resume, Save game, Save to a slot, Load game, Export or import,
  Settings, Controls, Diagnostics, Return to title, Save and exit.
- **Diagnostics** (developer-facing, separate from the HUD), four tabs:
  - save: storage availability, sizes, schema, generations, last save, last error, migrations;
  - NPC: walkers near you with id, job, workplace, state and destination, the separation count;
  - business: the roster and who is in the room;
  - household: your household and courses.

### 9.3 Households and relationships (`sim.js`)
- `PLAYER = -2` is the id a citizen's `partner` or `kin` entry uses to point at the player.
- `buildHousehold(s, file, R)` turns the character-creation answers into real citizens:
  - who is chosen: people without kin or a partner first; never gang members, business owners or unhoused people;
  - blood relatives are the closest in skin tone, and take the player's surname when the name stays unique;
  - links run both ways: `kin [{id, rel}]`, `kinRel`, `partner = PLAYER`, with family memories;
  - `S.house = { lot, members, since, origin }` records the household.
- `snapCitizens` / `undoHousehold` let "The Read" preview a household and step back without leaving changes.
- `householdMigrate` (on load):
  - a partner from an older save gets the two-sided record;
  - a "with family" save with no relatives gets a one-time question ("My parents / One parent / … / Nobody / Ask me later");
  - nothing is invented without the player's answer.
- `moveIn`, propose (`engagedDay`) and wed use the same record. Kids are offered only to players aged 35 and over: the city has no child
  characters yet, so children are 17–25.
- Interiors: household members are at home when their schedule says so (`citizenState === 'home'`) and they are not on the street; at night
  they sleep.

### 9.4 Gang affiliations persist (`gangs.js`)
`affiliations()` → rows `[id, gang, formerGang, ties, archetype, home]`; `restoreAffiliations(list)` puts membership back exactly before
anything else loads.

### 9.5 Living street (`people.js`)
- **Destinations:**
  - `destFor(c, x, z, hour, day)` gives each walker a destination from their schedule (work, an errand, a leisure place, home);
  - `pickNext` heads toward it 88 % of the time at a corner;
  - within 14 m of the door they go in (`w.enter`); they give up after 420 s.
- **Separation:** `walkers.separate()` runs every frame on a spatial hash; two people closer than 0.75 m are pushed apart.
- **Staffing:** `staffFor(L, hour, day)` picks whoever is on shift, else a roster member covering. If neither exists, one unemployed adult
  nearby is hired: their workplace, job title, shift and hire date are saved, so it is the same person next time.

### 9.6 Police perception (`game.js` `Sim.hooks.perceive`, `life.js`)
- **Walking officer:** an officer within 12 m with a clear line of sight who hears a violent act turns to it. Their witness record becomes
  "saw, turned", and they can lead the response, ranked after anyone who saw it directly (VITA-BUG-0078).
- **Driving officer:** a patrol-car driver who sees an assault makes the car stop with its lights on (`waitCar`); once it is secured, the
  officer gets out.
  - `LF.host.engaged(u)` keeps dispatch (`nearestFree`) from taking that same car for the officer's own call (VITA-BUG-0079).
  - A stranded patrol car (its officer down) is reclaimed: by the officer when fit, otherwise by a colleague after 45 s, out of the player's
    sight (VITA-BUG-0073).

### 9.7 Conversations, education and rideshare
- **Talk** (`sim.js`):
  - a per-day `talkLog` gives diminishing returns, a cap, and a "somewhere to be" ending;
  - a repeated joke is called out;
  - small talk is built from the moment;
  - a day's chat is merged into one memory;
  - important memories (`KEEP_MEM`) are never pruned.
- **College** (`game.js`):
  - `courseMenu` / `attendClass`: questions in every session, XP from the marks;
  - six sessions unlock a final exam, and passing it gives a certificate (`S.edu`).
- **Drift** (`game.js`):
  - `requestRide`: a driver citizen starts 260–420 m away, out of view;
  - `rideFrame` moves through the states coming → waiting → riding → leaving;
  - the car drives the road route at 13 m/s;
  - you can skip ahead, but the ride is still driven;
  - the fare is paid at drop-off, and a no-show costs $3.

### 9.8 Presentation
- **Interiors** (`interiors.js`): rooms by kind of home.
  - `part()` builds inner walls with 0.95 m doorways and colliders.
  - `cutaway()` folds an inner wall down when it stands between the camera and the player.
- **World** (`world.js`):
  - a door surround is an instanced mesh in front of the facade, so windows painted on the texture no longer show around doors;
  - water uses one shared canvas ripple normal map (`world.waterTex`), scrolled with time and the camera.
- **Clothing** (`human.js`): the top garment's offset grows below the waist (it drapes), so tops no longer read as painted skin.
- **Body lifetime** (`human.js` `disposeCitizen`, called through `people.js` `disposeBody`; VITA-BUG-0094):
  - every body built by `makeCitizen` marks its own geometries (`userData.own`: `'skin'` for skinned layers, `'all'` for hats and buns);
  - when a body leaves the world (`walkers.remove`), an interior's people are replaced, the intake preview is rebuilt, or the look editor
    rebuilds the player, its own geometries and its skeleton (bone texture) are disposed;
  - the uv, skinIndex and skinWeight attributes are shared by every body: they are taken off the geometry for the dispose and put back,
    so their GL buffers are never deleted under another body;
  - materials are not disposed: they are shared through `matCache` and bounded by the number of colours.
- **Interior lifetime** (`game.js` `cachedInterior` / `cacheInterior`, `interiors.js` `disposeInterior`; VITA-BUG-0095):
  - walk-in rooms (`'s' + id`, built when the player nears an open door) and loaded rooms (keyed by id) share one map, kept
    most-recently-used first, bounded at 6 and 4;
  - a room that falls out is freed: its people's bodies, then its own geometry, materials, canvas textures and light shadows; the unit box,
    the colour-material cache and showroom cars stay (shared);
  - the room the player is in, and the open walk-in room, are never dropped.

### 9.9 What is not built (stated, not hidden)
- Off-screen simulation levels beyond the existing near/far split: far citizens are still derived from their schedule when needed, not
  stepped.
- Family routines beyond "at home when the schedule says so".
- Services beyond the barber, diner, college and Drift were not reworked.

## 10. Phase 4.1 foundations (December 10, 2026): persistence and the simulation kernel

### 10.1 Save commit protocol (`saves.js`, DEC-005)
- **Envelope.** Every committed record starts `{"rev":N,"sid":"…",`. `rev` increases with each commit, and `sid` identifies the page session that made it. `S.lifeId` identifies the character. Schema stays 3; these fields are additive, and the live build ignores them.
- **`writeMain(text, check)`** runs these steps in order:
  1. validate the full structure (`Sim.checkSave`);
  2. if the main save is protected (could not be set aside), keep it first or refuse;
  3. compare-and-swap: a newer record from another window makes this window *stale*, and it refuses;
  4. refuse to overwrite a newer schema;
  5. keep the pre-migration copy;
  6. write the previous main to PREV (always), plus a rolling generation every 10 minutes;
  7. write main and read it back, restoring the old main on a mismatch;
  8. write `vita_rev` and the advisory meta.
- **Quota.** Only redundant rolling generations may be evicted, and only when evicting them can make room. If the write still fails, they are put back.
- **Continue (`pickContinue`).** The highest `rev` wins. If `rev` is absent, the newest `savedAt` wins. A tie goes to main. Records that failed to start in this tab (`vita_skip`) are skipped.
- **Import.** The code is normalised, validated and staged (`vita_import_staged`). The page then reloads and starts the staged save for real, and only then commits it.
- **Exits.** Every exit goes through `guardedExit`: Stay, Export or Leave without saving. Export uses the game in memory.

### 10.2 Save hierarchy (`saves.js`, DEC-007)

| Tier | Keys | Removed automatically? |
|---|---|---|
| **Current progress** | main | never; only replaced by a verified commit |
| **Autosave backups** | PREV, `vita_gen_0..2` | rolling generations only |
| **Manual saves** | `vita_slot_*` | never |
| **Kept progress** (archives of the current life) | `vita_archive_*` | never; 10 per life, then `keep-full` asks the player |
| **Earlier lives** (archives of other lives) | `vita_archive_*` | never; 6 distinct lives, then `archive-full` asks the player |
| **Recovery** | unreadable copies, pre-migration copies, a staged import | never |

`usage()` reports storage use by tier against a budget of 5,000,000 characters. Load game shows it.

### 10.3 Simulation kernel (`game.js`, DEC-006)
- **Pause holds.** `Pause.hold(reason)` returns a token; `release(token)` is idempotent. The reasons are `menu`, `minigame`, `skip`, `user` (speed 0) and `test`. The world is frozen while any hold is held, or while `mode !== 'play'`.
  - Closing a panel never releases a hold.
  - Esc, pad B and the touch close button resume only from the pause menu itself.
- **`simStep(realDt, caller)`.** This is the one simulation step. The frame calls it with `frame`, and `worldStep` calls it with `test`. The order is:
  1. clock (`advance`, game minutes);
  2. far tier (`LF.update`);
  3. player, ride, guns and effects;
  4. `later()` timers (simulation time);
  5. drawn units (`unitFrame`, street dt);
  6. street tier: signals, walkers, traffic and police, in substeps of at most 1/30 s for frames longer than .05 s;
  7. rules, in every interior: warrant, stale stop, alarm, perception, castings, collapse.
- **What the frame keeps.** `frameInner` keeps only presentation: camera, streaming, render, HUD and audio.
- **Test hold.** With the `test` hold taken, real frames do not step the world, so tests never double-step.
- **Time domains.** The street runs at ×1 real time at every speed. The clock and the far tier scale by `min(chosen speed, speedCap())`.
- **`speedCap()`** (Christian, December 10, 2026) gives automatic ×1 for:
  - combat (10 s window);
  - a chase or police stop, or drawn police near the player;
  - driving;
  - an encounter panel;
  - an emergency involving the player.

  The chosen speed comes back 3 s after the reason clears. Inside non-seamless interiors, street-only state is ignored.
- **Evidence.** `Sim.addEvidence(case, n, src)` is the only writer of `ev`. Its ledger holds the last 12 entries, and repeated sources merge.
- **Invariants.** `js/invariants.js` checks:
  - one street body per citizen (interior duplicates are reported as the known VITA-BUG-0099);
  - seats against `inCar`;
  - capable actors (no minors);
  - household coherence;
  - reciprocal partners;
  - that a failed save keeps the last commit;
  - that the world stays frozen.

  Tests run them on demand (`__vita.invariants()`). A 1/s sampler runs only with `localStorage.vita_debug_inv = '1'`.
- **Not done in 4.1B** (Phase 4.1C or later):
  - full off-screen citizen simulation;
  - a citizen location record (`cit.loc`, `whereIs`; VITA-BUG-0100);
  - one body per citizen (VITA-BUG-0099);
  - ownership contracts for households and businesses (VITA-BUG-0121, 0122);
  - the event bus.


## 11. Permanent architecture contracts (Controlled Architectural Reconstruction, December 11, 2026)
Approved direction: DEC-005R, DEC-008, DEC-009, DEC-010, DEC-011 (refined), DEC-012 to DEC-015. These are the contracts every
reconstruction step (R0–R8) builds toward. They are requirements, not a description of the current code; the "Now" column says
how far the code is.

| # | Contract | Now (after R0/R1) |
|---|---|---|
| C1 | **Layers.** State, commands, events, scheduling, persistence, rendering and platform adapters are separate. The simulation core imports nothing from three.js, the DOM or the UI. | Partly: `js/rand.js` and `js/clock.js` are pure of rendering; `people.js` (three, human, anim) and `story.js` (three) still are not (VITA-BUG-0151). Import lint reports it. |
| C2 | **One owner per state domain** (ARCHITECTURE §2 table). Only the owner mutates; others ask through its API. No indiscriminate global event bus: events are typed and routed to declared subscribers. | Partly (Sim.addEvidence; DEC-006 kernel). Citizen mutation API is R3. |
| C3 | **Commands are admitted at one boundary.** Input becomes commands, admitted at tick start against the pause state (DEC-011): full pause admits read-only and save-management commands only. | Not started (R2). |
| C4 | **Time is ordered.** One tick and an event queue keyed `(t, seq)`; a skip processes the same events in the same order as stepping; saves only at commit points. | Not started (R2). The clock advance is one function (`js/clock.js`) shared by the game and the tests. |
| C5 | **Randomness is seeded and named.** Each system draws from its own stream, saved with the state; no `Math.random` in the core. | Started: tests seed `Math.random` (R0); streams are R6. |
| C6 | **Identity is stable.** A citizen id never changes meaning; growing the population keeps every identity, relationship, location, history and save (DEC-014). | Not started (R3; VITA-BUG-0149 open). |
| C7 | **Knowledge is earned and kept separately**: world truth, citizen knowledge, police knowledge and player knowledge (DEC-013). | Partly (Phase 3/4 perception); retention and provenance are R3/R5. |
| C8 | **One writer per save profile** (DEC-012); commits are acknowledged only when durable; a selected revision loads exactly; a failed operation keeps every acknowledged and selected record. | R1 (localStorage stage P). Full fencing and transactions: R4 (IndexedDB). |
| C9 | **Migrations never destroy originals**: localStorage records stay readable for a defined compatibility window; no indefinitely writable legacy mirror; export and recovery always available; migration gates in DEC-005R. | Designed (R4). |
| C10 | **Portability** is specifications, data, tests and a reference implementation; a canonical snapshot hash is the parity contract. No promise of literal code compatibility with Unreal. | Designed (R6, R8). |
| C11 | **Tests are honest**: real modules, seeded, mandatory checks never skipped with exit 0, expected failures separated from regression checks. | R0 (`tests/run_all.mjs`). |
