# VITA — Prototype Systems Audit, Bug Fixes & Gameplay Intelligence Overhaul

Status labels used throughout:
**Implemented** = code is in. **Tested** = an automated test exercises it and passes (named). **Partial** = works, with a named gap. **Blocked** = can't be done in this repo/session (reason given). **Unverified** = written but no test has run it yet.

Checkpoint before any change: local git commit `5f89d27`. All work since is in local commits after it (see `git log`).
Working notes and phase status: `PROGRESS.md`.

---

## 1. Root causes (Phase 1 audit)

Line numbers refer to the checkpoint `5f89d27`.

| # | Reported issue | Root cause |
|---|---|---|
| 1 | Poor NPC intelligence | No perception model: `Walkers.witnesses()` (people.js:397) was "everyone within 35 m", with no sight lines, no facing, no light. No decision model: every bystander reacted with the same `flee` timer. Temperament existed (nemesis.js `dials`) but had no **Nerve** dial and drove nothing except grudges. |
| 2 | Burglary can't steal property | `doAct('valuables')` (game.js:628) added a random number to an abstract `S.misc.loot` counter. It could be repeated without limit, and no item, owner or container existed. A burglar got an empty interior (`populateInterior(…, burglar)`), so occupants could never be home. |
| 3 | Can't carjack occupied vehicles | Traffic cars had no occupants. `carjack()` invented a random driver from the whole city (game.js:952). The prompt needed `c.cur <= 3` within 3.4 m (game.js:517), so cars stopped at a light were often just out of range. |
| 4 | Injured NPCs disappear | `Walkers.update` deleted a body that was down and `stay` after 14 s (people.js:338). Bodies were also dropped with no record when the player walked away or entered a building (`walkers.clear()`, game.js:585). |
| 5 | Dead NPCs disappear | The same walker code removed anyone with `!w.cit.alive` immediately (people.js:371). Deaths set `c.alive=false` directly (game.js:859); there was no health state machine. |
| 6 | No paramedic response | No dispatch system existed. Nothing could send an ambulance anywhere. |
| 7 | Witnesses don't call police on murder | No reporting existed. `Sim.crime` rolled random "witnesses" into case evidence (sim.js:265). Police acted only if an officer personally saw it (`hooks.copSaw`, sim.js:271), found by an omniscient 40 m radius (`nearestCop`, game.js:510). |
| 8 | Police forget assaults after waking | A knocked-out officer was an ordinary walker. On `r === 'up'` they got `flee = 7` and rejoined the walk loop (people.js:339). Only a nemesis record was written; police behaviour never read it. |
| 9 | Police resume patrol after a KO | Same as #8. There was no duty state. |
| 10 | Police cars keep driving after officers exit | `copSaw` spawned the officer beside a car still moving at speed. `endChase` set `setTimeout(() => car.halt = false, 8000)` (game.js:1008), so the empty car drove off on a timer whether or not anyone was in it. |
| 11 | Can't loot unconscious NPCs | No looting interaction or NPC inventory existed. |
| 12 | Can't loot dead NPCs | Same as #11. The body was also deleted (#5). |
| 13 | Identical appearances | 6 skin tones, one shared palette, no ancestry input to the face generator, and few face axes. |
| 14 | Identical names | 60 first names × 30 surnames drawn independently: 741 people shared a full name (tests/baseline_names.mjs). |
| 15 | Names inconsistent with profiles | First names were drawn without sex or heritage: 659 sex mismatches. |
| 16 | Clothing inconsistent with presentation/body | Officers were drafted at random from the population (`pickOfficer`, people.js:326), so anyone could appear in uniform. No validation existed. |
| 17 | Wrong body models | Height and build were not tied to sex. The face model ignored ancestry. |
| 18 | Disconnected systems | Health, crime, police, vehicles and property lived in separate ad-hoc fields (`c.injured`, `c.shot`, `S.misc.loot`, `S.cases`) with no shared event flow. Saves omitted injury and possession state. |

Adjacent defects found during the audit (fixed unless marked):
- Hospital "care" reset the player's injuries to zero instantly (game.js:643).
- Bodies inside buildings vanished on exit. Interior victims got back up after a fixed timer.
- Dispatch could assign an injured officer to their own incident. Found by `tests/life_core.mjs`; fixed with `fit()` in life.js.
- The schedule ignored health: someone in hospital could be generated at work or walking the street. Fixed in `citizenState`.
- Schedules can't wrap past midnight. **Not fixed** (noted; affects night-shift rosters only).

---

## 2. Architecture after the overhaul

```
            ┌──────────── js/life.js  (single authority, headless-testable) ────────────┐
 combat ──▶ │ injure/die ─▶ health state machine (ok·hurt·severe·down·out·critical·care· │
 (game.js)  │               transport·hospital·recovering·dead) + bleed clock            │
            │ incident(type,…) ─▶ perceive(ev) ─▶ witness memory + decide() ─▶ react   │──▶ host.react (walker goals)
            │ schedule('call') ─▶ report() ─▶ dispatch() ─▶ units (police/EMS/ME)       │──▶ host.unit / unitFrame (vehicles, crews)
            │ inventoryOf / homeProps / take / robbed / burgled / discoverBurglary     │──▶ loot / burglary / pawn panels
            └───────────────────────────── S.life + citizen records ─────────────────────┘
                                   ▲ saved with the game (sim.js save/load)
```

- **One state.** For each citizen, life.js owns `health`, `inv`, `down` (where the body lies), `duty` (police and EMS crew) and incident memories in `mem`. In `S.life` it owns incidents, units, home inventories, scheduled reactions, the active list and a log. Everything is in the save.
- **Events, not polling.** Only citizens in `S.life.active` and units with work have clocks. Reports and burglary discoveries are scheduled due-times.
- **Renderer contract.** game.js plugs in `LF.host` hooks: observers (who is standing where, facing which way, and whether they are on a phone or talking), line of sight via `losClear`, react, body events and notifications. people.js asks through `WH` (may this body get up, which bodies lie nearby) and `TH` (who drives this car; adopt a patrol unit). Far from the player, units move with `travel()`. Near the player, `unitFrame` drives the same route and sets `u.arrived`.
- **Perception (§37).** Sight radius 38 m by day and ×0.55 at night, ±110° field of view, line of sight, reduced attention on a phone or in conversation, and a hearing radius per event (gunfire 160 m). `Sim.crime` now gets its witnesses and police observer from perception (`Sim.hooks.perceive`) instead of a radius roll.
- **Decision table (§34).** One function, `decide()`, driven by Heat, Nerve, Pride and Conscience, the observer's relationship to the victim, their occupation and their own health. The outcomes are flee, shelter, help, confront, watch, film, respond or ignore, plus whether and when they call.
- **Memory.** `note()` writes to `c.mem`, which is saved. Officers carry `duty.suspect`. The memory key is the player, or the player's masked description: what was perceived, not who it actually was.

---

## 3. What changed, issue by issue

| # | Fix | Status |
|---|---|---|
| 1 | Perception model plus the temperament decision table drive walker behaviour: flee, shelter in a doorway, run to help and kneel, confront the player, stop and watch, film, or call. Callers take out a phone; the incident records each witness, what they saw and the suspect description they can give. | Implemented. Tested (life_core: perception limits, temperament variety, calls). Browser scenario A checks witnesses. |
| 2 | Homes have rooms → containers → owned items (`homeProps`). The burglary panel moves real items, once (`take`). The property records what was taken. Residents who come home discover it, remember it and report it on the same incident. Occupants can be home (awake by day, asleep at night and waking to noise) and react by temperament (home invasion: stand their ground or lock themselves in and call). Pawn shops buy the actual items. | Implemented. Tested (life_core burglary; scenario C). Occupant reaction is unverified in the browser. |
| 3 | Every traffic car has a driver citizen (`seats`) or a precinct patrol unit. The prompt works on occupied cars under 4 m/s within 4.2 m. The driver reacts: complies (especially at gunpoint), bolts, or fights. The vehicle record keeps its owner (`S.hot.owner`, `incident.vehicle`). Tier-3+ cars carry a tracker. The victim remembers and calls. | Implemented. Tested (scenario D). |
| 4 / 5 | Bodies never time out. Health decides who may get up. Far or indoor bodies are written to `c.down` and streamed back exactly where they lay (`placeBody`), outdoors and inside buildings. Bodies are removed only when life.js says so: loaded into an ambulance, or recovered by the Medical Examiner. | Implemented. Tested (life_core; scenarios A and E). Interior re-entry is unverified in the browser. |
| 6 | EMS units at real hospitals and clinics, crewed by real paramedics, respond to reports. They drive the road graph and stop. The crew kneels and treats (the bleed stops during care) and loads the patient. They transport to the nearest hospital, hand off and return. The patient's stay length depends on wounds, then discharge, then recovering. No instant heal. A body gets police plus the ME van, not an ambulance. | Implemented. Tested (life_core end-to-end; scenario A on screen). |
| 7 | Witnesses who perceive a crime call it in after a delay set by temperament. A body nobody reported is found by a passer-by within hours (`hourTick`). | Implemented. Tested (life_core, scenario A). |
| 8 / 9 | A knocked-out officer is `out`. On waking they go to `duty.state = 'injured'` with `suspect` set if they saw an unmasked face, report the assault, radio in and leave the street. They are off patrol until healed. Officers who later see the remembered face act on it (recognition re-opens a chase on the linked case). | Implemented. Tested (life_core; scenario B). Recognition is unverified in the browser. |
| 10 | Police cars stop first (`car.secured`). Only then does the officer, the car's actual seat occupant, get out. An empty car never drives: traffic gives no throttle without a driver. After a chase the officer walks back and gets in, and only then does the car move. The 8 s timer was removed. | Implemented. Tested (scenario B). |
| 11 / 12 | "Search …" prompt on any down or dead body, indoors or out. The panel lists the person's actual inventory, generated once from their seed and then fixed. Items move once. An unconscious victim learns on waking. A robbed body becomes evidence. Taking an officer's pistol gives the gun and is a serious crime. | Implemented. Tested (scenario E). |
| 13–17 | Heritage-driven names and looks (`js/names.js`): 12 skin tones; ancestry blended into the face generator; more face axes; family resemblance; households share surnames; sex-consistent first names, heights and builds; a visible-look uniqueness pass; `validateCitizen`. Precincts, hospitals and clinics are staffed at generation; uniforms only on rostered staff. | Implemented. Tested (tests/population.mjs: 0 shared names, 0 sex mismatches, 12 tones, all validated). |
| 18 | All of the above share one state and one event flow, saved with the game. | Implemented. Tested (life_core persistence; scenario save → reload → continue). |

Health-aware schedules: people in hospital, down or recovering don't appear at work or on the street.
Hospital care for the player is treatment, not a reset: injuries drop to 35% and heal over days.

---

## 4. Files

New:
- `js/life.js`: the shared state, health, incidents, perception, decisions, dispatch, property.
- `js/names.js`: name pools, heritage, skin and hair.
- `tests/lib.mjs`, `tests/baseline_names.mjs`, `tests/population.mjs`, `tests/life_core.mjs`: headless node tests.
- `tests/boot.cjs`, `tests/scenarios.cjs`: browser scenarios A–E plus reload.
- `PROGRESS.md`, this file.

Modified:
- `js/game.js`: life wiring, unit renderer, police car sequence, carjacking, burglary, looting, pawn and care.
- `js/people.js`: persistent bodies, walker goals, kneel pose, ambulance and ME liveries, EMS and ME uniforms, traffic seats, the empty-car invariant, generation, health-aware schedule.
- `js/human.js`: face axes, ancestry, family resemblance.
- `js/nemesis.js`: the Nerve dial.
- `js/sim.js`: save fields, perception hook in `crime`, treated healing.

---

## 5. Test results

| Suite | Kind | Result |
|---|---|---|
| `tests/population.mjs` | node, deterministic | **25/25 pass** |
| `tests/life_core.mjs` | node, deterministic | **50/50 pass** |
| `tests/perf_life.mjs` | node | **4/4 pass** (numbers in §6) |
| `tests/baseline_names.mjs` | node, metrics | before: 741 shared full names, 659 sex/name mismatches, 6 skin tones → after: 0, 0, 12 |
| `tests/scenarios.cjs` | browser, real game | **57/57 pass** (final run, 443 s). Earlier runs: 47/53 → 52/53 → 53/53 → 55/57; each failure was diagnosed and fixed or the test corrected (below) |
| Legacy browser scripts (17: signals, tut3, play3, ui, mobile, phys, ko, smooth, money3, police2, carjack, nem2, rob, popin, sex, life, empire) | browser, diagnostic output | **17/17 run clean, 0 page errors.** `ui` first timed out under CPU contention (two software-GL browsers at once) and passed when re-run alone (4 layouts, no overlaps). `carjack.cjs` now ends in "they floor it": the new temperament behaviour (see §7) |

What the browser scenarios check:
- **A, public shooting:** victim down and bleeding, still in the world. Witnesses recorded by perception. Incident linked to a case. Someone called it in. The ambulance was dispatched from its hospital and the police car from its precinct or its patrol position, never spawned beside the player. The ambulance was drawn and driven in, the crew got out of a stopped vehicle, paramedics knelt at the patient, and the patient was treated and transported. Statements and evidence are on the incident, and the victim's own file records it.
- **B, officer KO:** the car stopped and was secured before the officer got out, and the seat is empty. The officer is unconscious and stays down. The empty car never moves. The incident names the officer as victim, and the officer remembers the suspect. On waking: injured duty (not patrol), suspect known, report filed, other units and medical dispatched. The officer radios in and leaves the street.
- **C, burglary:** real containers. One item moved; no duplication. The property records it. A resident comes home, discovers it, reports it on the same incident, and remembers.
- **C2, occupied home:** the resident is there, becomes victim and witness of a home-invasion incident, reacts by temperament (squares up or calls), and it is reported.
- **D, carjacking:** the prompt is offered on an occupied, stopped car. Control transfers. The driver is out on the street. Ownership is kept. The incident names the driver as victim, the driver remembers, and it is called in with police dispatched.
- **E, looting:** a punch knocks them out (health "out"). The body stays. A Search prompt appears, listing their actual things. The wallet moves and its cash goes to the player. They wake, the wallet is still missing, and they remember being robbed while out.
- **Persistence:** save, reload the page, Continue. Health states, a looted inventory, incidents and stolen goods all survive.
- No page errors during the run.

Bugs the tests found and fixed during this work:
- An injured officer was re-assigned to their own incident (life_core).
- The shooting victim's file didn't record being shot (scenario A).
- The ambulance arrived too late from across the city, so emergency speed was added along with bystander first aid (scenario A).
- Two places where an inline comment swallowed code. One was the home-invasion victim list (scenario C2).
- Incidents at two neighbouring properties could merge (scenario C2).
- 33 calls for one shooting; now damped, and only the first call is announced (scenario A).

---

## 6. Performance

Measured headless (`tests/perf_life.mjs`, Node 22, one core):
- `LF.update()` per frame with 177 people on active clocks and 29 of 30 units busy: **43 µs**. The design only touches active people and busy units.
- Cross-city route (Dijkstra over 6.7k road nodes): **11.6 ms**, once per dispatch or leg, never per frame.
- `perceive()` for one event with 60 observers: **0.35 ms**, once per event.
- Life state in the save after that load: **264 KB**, mostly unit routes. localStorage allows about 5 MB.

In the renderer, units and crews are drawn only within 260 m (dropped at 340 m). Bodies stream in within 200 m (checked once a second) and are written to their record beyond 235 m. Body discovery and officer recognition run once a second, not per frame.

Not measured: real-GPU frame time. This environment only has software GL (about 1 fps for everything), so frame-rate comparisons here would be meaningless.

---

## 7. Known issues and limits

- **Partial: patient transport visuals.** There is no stretcher; the body is removed when "loaded". Crews and vehicles drive the route, but responder vehicles don't avoid other traffic: traffic yields to them, but they don't path around cars.
- **Partial: vehicles in far simulation.** Units move along the road graph at a constant speed, with no traffic or lights.
- **Partial: indoor perception.** Everyone in the room is an observer; walls inside an interior are not ray-tested.
- **Unverified in browser:** sleepers waking during a night burglary, officer recognition re-opening a chase, interior bodies on re-entry, ME van collection on screen. These are implemented and the underlying logic is covered by `life_core.mjs`, but no browser scenario drives them yet.
- **Not fixed:** schedules can't wrap past midnight (night-shift rosters). Pre-existing.
- **Behaviour change** (expected; the legacy `carjack.cjs` shows it): a driver without a gun in their face may bolt (locks down, floors it). The scenario D path (gun drawn, compliant driver) is the deterministic success case.
- **Not done here:** git commits after `d2e1852`. The session's permission check refused the commit command twice. The work is in the working tree, uncommitted.

---

## 8. Missing assets

- No stretcher or gurney model: patients are "loaded" (the body is removed at the ambulance) with no carry animation.
- No kneel or CPR motion-capture clip: the kneel is a procedural pose on the rig.
- No dedicated ambulance or ME van mesh: both are the van with liveries (stripe, box body, light bar).
- No facial-hair or accessory meshes (glasses, hats), which limits visible variety beyond face shape, skin, hair and clothes.
- No interior furniture for containers: home containers are listed in the panel, not placed as objects.

---

## 9. How to run

- **Play:** serve the repo root over HTTP (for example `python3 -m http.server 8765`) and open `http://localhost:8765/index.html`. The published artifact is the same build.
- **Fast tests (node 18+):** `node tests/population.mjs`, `node tests/life_core.mjs`, `node tests/baseline_names.mjs`.
- **Browser scenarios:** `node tests/scenarios.cjs`. This needs Playwright with Chromium and a local three.js r160 copy (set `VITA_THREE_DIR` to its folder, ending in `/`). It takes several minutes on software rendering.
