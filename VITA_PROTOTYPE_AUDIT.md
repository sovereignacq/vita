# VITA — Prototype Systems Audit, Bug Fixes & Gameplay Intelligence Overhaul

Status labels used throughout:
**Implemented** = code is in. **Tested** = an automated test exercises it and passes (named). **Partial** = works, with a named gap. **Blocked** = can't be done in this repo/session (reason given). **Unverified** = written but no test has run it yet.

Checkpoint before any change: local git commit `5f89d27`. All work since is in local commits after it (see `git log`).
Working notes and phase status: `PROGRESS.md`.
**Phase 2** (manual gameplay QA and system integration corrections) is the last part of this document, starting at "# Phase 2". Its rollback checkpoint is commit `a2bd213` (live version 1796595803-6cfd). The Phase 2 build is commit `24a90ac`, **published as artifact version 1796620710-48f9**. The architecture gap analysis and roadmap are in `ARCHITECTURE_GAP_ANALYSIS.md`.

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
- **Commits:** the Phase 1 work, uncommitted when this section was first written, is in local commit `a2bd213`. That is also the rollback checkpoint for Phase 2.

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


---

# Phase 2 — Manual gameplay QA corrections

Rollback checkpoint for this phase: local git commit `a2bd213` ("Checkpoint: systems audit build (live artifact version 1796595803-6cfd) before Phase 2 QA fixes"). The Phase 1 work that had been left uncommitted is in that commit.

Why the Phase 1 tests passed while these defects were live: the scenario tests called game functions (`wound`, `koOfficer`, `lootPanel`) directly and checked the state they produced. None of them pressed Q next to a person, hit an officer without knocking them out, waited for a warrant, rotated a phone, or reloaded after buying something through the counter UI. Each defect below sat on a path that only the player's own input reaches.

## P2.1 Root causes, before → after

| # | Reported defect | Root cause (file: what was wrong) | Before | After |
|---|---|---|---|---|
| 1 | Assaulted civilians: nobody called the police | `life.js decide()`: an assault mapped to `'assault'`, which was not in the severe set. It fell through to the "minor stuff" branch, where only people with Conscience > .7 who saw it ever called. The **victim was excluded** from perception (`c.id === ev.victim` → skip), and no code gave a conscious victim a decision at all. | A punch in front of a crowd was usually never reported; the victim never reported their own assault. | A middle tier for violence against a person (`MID`): people who saw it call by temperament (about 44% of a random sample), others watch, film, step in or ignore it. Only hearing it rarely produces a call. `victimDecides()`: a conscious victim reports (about 63%) or doesn't. Gang members and hustlers rarely report; the proud and hot-tempered settle it themselves. Being badly hurt or knowing the attacker makes a call likelier. The decision goes in the victim's file and on the incident as their own witness statement. |
| 1b | Repeated punches made a new case each time | `sim.js crime()` always pushed a new case, although `life.js incident()` merged them into one incident. | 3 punches = 3 cases. | `Sim.hooks.caseOf(inc)`: a crime in the same incident **against the same person** updates its case: evidence adds up, the charge escalates, blows are counted. A knockout escalates the case to aggravated assault, and people already watching re-decide (`escalate`). |
| 1c | (found by the tests, a consequence of 1b's first version) An assault on a second person in the same scene vanished into the first case | The first version of 1b merged every crime in an incident into that incident's case. On equal severity it kept the old charge, so punching an officer within 4 game minutes and 45 m of an earlier fight became more counts of "Aggravated assault" on the first victim. The officer's own case never existed, and the arrest named the wrong offence. | Phone run: the officer you hit booked you for an earlier fight. | Cases record their victim. A crime merges only into a case for the same victim (old cases without the field behave as before). A different victim in the same scene gets a separate case, and a knockout escalates the case that punch was filed under, not whatever the incident links to. |
| 2 | Knocked someone out; police and paramedics came and did nothing to the player | Responding crews only ran a 70-minute "investigate" timer and took statements. Nothing connected an officer on scene to a suspect standing there. | Officers stood by the body and left. | `sceneOfficer()`: once a crew is on scene, a conscious witness or the victim who saw the attacker can point them out if they can see the player. After statements, a named suspect within 22 m is recognised. A description that came in with a call works too. The officers then walk up, and the stop is made in person. |
| 3 | Officers present ignored attacks on colleagues | `game.js Sim.hooks.perceive`: the officer-witness search skipped every crew member (`!w.crew`), i.e. every officer who arrived by car. `crimeCtx` also forced `cop: null` whenever a chase was running, and `koOfficer` passed `cop: null` explicitly. A `'respond'` decision from `decide()` had no handler on walkers, so an officer who perceived something through life.js did nothing. | Responding officers watched colleagues get knocked out. | Any officer who saw it and can act is a candidate. The nearest leads and the rest join as backup (`chase.backup`). A downed lead hands the chase to the next officer (`dropFromChase`). `respond` sends an officer toward the scene, or after the player if they saw you do it. An assault on an officer dispatches two units. |
| 4 | Hitting an officer without starting the minigame drew no response | `punch()` treated an officer like any civilian. A non-"fighter" profile was hit, "ran away", and the crime was filed as a plain Assault against a nobody. Only a knockout (`koOfficer`) was ever an assault on police. | One punch: no reaction. | `punchOfficer()`: the hit lands, is filed at once as "Assaulting a police officer" with the officer as the eyewitness, injures and records them, and the officer (plus any colleague who saw) comes for you immediately. Officers have more toughness, so it takes several blows to knock one out. |
| 5 | "Officers are approaching and want you to come in", with no officer anywhere; Run did nothing | `checkArrest()`: once a case's evidence crossed the threshold, `S.waitingArrest` was set. Every 60 s a panel titled "Two detectives" opened wherever the player was, with no officer in the world. "Run" was a minigame roll that ended the encounter. | A prompt from a number. | A threshold case becomes a **warrant**. `LF.serveWarrant()` sends a real unit to the address on file (home or couch), driving from where it is. If you're there and visible, unmasked, within 30 m, they get out and walk up; the stop says "warrant". If you're inside, they knock: open up, or keep quiet. If nobody's home they leave after 35 game minutes (a neighbour texts you) and return later. Officers on patrol who see your face within 16 m may recognise you from the warrant. Run → a real chase with the officers who are there; Go quietly → arrest. |
| 5b | Same phantom pattern: silent alarm | `checkAlarm()` spawned an officer 2 m from the shop door 3 minutes after a holdup. | An officer from nowhere. | The alarm is a report on the robbery incident; the answering unit drives over. If you are still standing there matching the clerk's description, they come for you. |
| 6 | Guns vanished after reload; reappeared after buying another | Two causes. (a) **Display:** `beginPlay()` never refreshed the gun HUD, so the touch "Gun" button stayed `display:none` until something called `updateGunHud()`, which only happened when you got or cycled a gun. The gun was in the save; on a phone there was no way to see or draw it. (b) **Save timing:** the only autosave was every 2 game hours (12 real minutes). Nothing saved on purchase, page hide or close, so a crash, disconnect or closed tab lost everything since the last save. The player's position was also never saved (`S.pos` was read on load but never written). | Gun invisible on load; a recent purchase could be lost. | `refreshGunHand()` at load. `autosave()` runs on the **wall clock**, not simulation time. The sim clock is capped at 0.066 s per frame and pauses while frames are skipped; the first Phase 2 test run caught a purchase still unsaved after 3.5 real seconds at ~1 fps. It checks an inventory signature every second (money, guns, ammo, items, car, licences, groceries, home, jobs) and saves when it changes, plus every 30 s. Saves also run on `pagehide`, `beforeunload` and `visibilitychange: hidden`. Position is written by `notePos()`; in a car, the car's own record is updated too. A failed write (storage full, private mode) used to return `false` silently; now the player is told, and the next save retries within 30 s. |
| 6b | (found by the tests) A stop prompt could outlive its officer | `copStop()` opened the panel once, and its buttons acted without re-checking. If the officer left (streamed out, downed by someone else, chase ended), the panel stayed and "Go quietly" still arrested you with nobody there. | Stale prompt; an arrest with no officer present. | The panel belongs to the officer who made the stop (`stopTok`). Every frame, `staleStop()` closes it if that chase ended or the officer is gone, unfit or more than 4 m away. Every answer re-checks that the officer is still there before acting ("The officer is no longer there."). |
| 3b | (found by the tests) A second officer standing next to the first sometimes did nothing | Seeing is a roll in `LF.perceive` (attention × distance, field of view, line of sight). A colleague a few metres away facing slightly off could fail the roll and, since only officers who *saw* were considered, stand still while their partner was hit. | 2 of 10 runs: the partner ignored the attack. | An officer within 12 m who *heard* a violent incident, with a clear line of sight to it, joins as backup. Only an officer who saw it can lead or name the attacker; hearing a fight next to you is enough to turn and help. In `LF.perceive`, an officer within ¾ of the event's hearing radius with nothing in the way always hears it: a trained officer standing a few metres from a fight doesn't miss it. This is not omniscience: it needs the officer physically there, close, with a clear line. Civilians keep the probabilistic hearing roll. |
| 6c | (found by the tests) A page error when a patrol car, not an officer on foot, was the nearest police near a gunshot | `gunFrame()` read `cop.w.g.position` for the nearest police. `nearestCop()` returns `{car}` when it is a patrol car, so `cop.w` was undefined → `TypeError` every frame while aiming near a cruiser. | Uncaught error each frame (reported to the error box) while a cruiser was nearest. | Position taken from whichever the nearest police is (officer on foot or car), then the line-of-sight check. |
| 6d | (found by the tests) The neighbour's "police came by" message arrived hours late | `checkArrest()` only sent it when the next visit was already due (10+ game hours later), so it reached you right before they came back, not after they left. | The message appeared just before the return visit. | Sent as soon as the unit's visit closes with nobody home (if you are more than 30 m away; if you are nearby you saw them yourself). |
| 6e | (found by the tests) An officer you had just assaulted arrested you for an older, unrelated fight | A stop names one main case: `copStop()` took the highest severity and, on a tie, the first case in the chase's list. When a chase from an earlier fight was still running and you hit an officer, the officer-assault case joined that chase at the same severity (3), so the arrest and the record named the earlier assault. | Officer Verma, just punched, booked you for "Aggravated assault" on someone else. | The charge the officer names is ranked: severity first, then the case this officer was the victim of or saw, then the latest. The other open cases in the chase still gain evidence (`ev += 3`) and stay open. |
| 7 | Landscape: minigames and prompts cut off | `#mg .box` had no max-height or overflow. Its content (title, hint, sequence, timer, score, a 3×3 pad, the skip button) is about 490 px tall, and the overlay centred it in a 390 px viewport, so the top and bottom were unreachable. `#panel` used `84vh`, which on mobile browsers includes the URL bar. | Rotate to portrait to play. | Landscape on short screens: the minigame lays out in two columns, the instructions and sequence on the left and the pad and Skip on the right. Panels use `100dvh` minus safe-area insets, a compact two-column option grid and contained scrolling. Rotating never resets a minigame (no resize handler touches its state), and the clock pauses for 0.9 s so the turn itself costs no time. |
| 7b | (found by the tests) Fight, Use and the other touch buttons could stay hidden for tens of seconds after play started | The touch controls are hidden while the game isn't in play or a panel is open (`#touch.busy` → `display:none`). That state was refreshed only by a 150 ms `setInterval`. Under software rendering (about 1 fps) the browser delayed the timer, and the phone run measured 25–35 s of play, with no panel open, while the controls were still marked `off busy`. A tap landed on nothing. On a real phone this needs extreme main-thread load; the browser-environment observation is what's verified. | Touch buttons could lag behind the game state whenever timers are delayed. | The same refresh also runs from the frame loop, at most every 150 ms, so the controls follow the game's own frames. The timer stays as a backup. |
| 7c | (found by the tests) A delayed punch could open the fight minigame over a different prompt | `punch()` against someone who fights back waits for the swing (`wait(170)`) and the square-up (`wait(350)`), then opened the minigame without checking that anything still held. In the phone run those timers fired about 80 s late (software rendering), so the "squares up" minigame opened over an officer's stop panel, against a person who was no longer next to you, and covered the panel's buttons. On a real device the window is half a second, but a panel opening, a knockdown or the person being gone inside that window produced the same stacking. | A minigame on top of the arrest stop; taps went to the minigame. | Before the square-up, `punch()` re-checks that it is still play, no minigame or panel is open, neither of you is down, and the person is still within 3 m. Otherwise the fight doesn't start (the blow was still struck and recorded). |
| 8 | Duplicate map locations, same-type shops side by side | `map.js`: each storefront rolled a type independently from its zone's list (with repeats in the list) and took one of 2–4 fixed names. Result: "Lakeview Coffee" ×356, "Kwik Stop" ×309, "The Copper Room" ×293. 1,077 café pairs were within 120 m of each other, with a 15 m minimum. 897 warehouses were all named "<district> Warehouse", and 4,500 "Offices" pins were on the map. IDs and door positions were already unique, so these were separate lots with the same name, not double registrations. | A map of identical pins. | **Demand placement:** each trade has a catchment (corner store 140 m, café 150 m, grocery 380 m, gun store 950 m…), tighter downtown and on nightlife strips. A storefront takes the first trade its zone supports that the neighbourhood doesn't already have. Otherwise it becomes a small office: insurance, dental, law, tax, realty. **Identity:** every business name is unique. Independents carry an owner's name ("Okafor's Market", "Rosa's Lounge"); chains carry their branch ("Kwik Stop – Ferry Row"); warehouses are numbered. The map shows real destinations; small offices and warehouses are workplaces, not pins, and named employers stay. The same lots are businesses as before, so the population and saves are unaffected. A save from before keeps its owned business and job venues exactly as they were (`S.lotPins`, `migrateLots`). |
| 9 | NPCs spawning on top of each other | I could not reproduce it on the street after 8 browser loads (4 places × inside/outside, several hours). The headless check (12 places) found no groups either. Three real causes were found and fixed. (a) **Interiors:** two residents, or a partner and a host, were both placed on `staffSpots[0]`. (b) **One person in two places:** an interior "filler" worker or manager could be a citizen already walking outside. (c) **No occupancy check anywhere:** street spawns, door spawns and responder crews (spawned ±0.5 m of the same door) never checked whether someone was already standing there. | Possible stacking indoors, at doors, at a crew's car. | Every spawn path checks occupancy: nobody within 3 m on the street, and 5 m when the street is filled on arrival. A door isn't used while someone is standing in it. Crews step out at the driver's and passenger's sides. Indoors, each person gets their own spot (nearest free space if taken), and nobody already embodied elsewhere is placed again. |

## P2.2 Shared-state audit (Mesh Rule) — what was disconnected

- **Perception ↔ police:** the officer-witness filter excluded crews (fixed). There was no handler for the `respond` decision (added).
- **Combat ↔ incident:** an officer hit without a knockout never reached the police path (fixed). Repeated blows forked cases (fixed via `caseOf`).
- **Incident ↔ case ↔ arrest:** `S.waitingArrest` was a second, disconnected route from evidence to arrest that bypassed units entirely. It now goes through `life.js` incidents and units, so a warrant is an incident with a unit like any other.
- **Inventory ↔ save ↔ UI:** the inventory lived in `S` and was saved, but the UI that exposes it wasn't refreshed on load, and saving wasn't tied to inventory changes (fixed).
- **Map registry ↔ markers:** a single registry (`M.lots`) with unique IDs. The duplicates were names and placement, not double registration. Markers are derived from the registry, and the test checks they are identical after reloads and interior trips.
- **Still separate (documented, not changed):** drug-empire stash raids (`empire.js`) resolve off-screen at the day tick; they act on stashes, not on the player. Traffic stops for running a red light use the nearest real patrol car or officer within 45 m (physical, but the stop panel opens without the car pulling up behind you).

## P2.3 Modified files

### Game

| File | What changed |
|---|---|
| `js/life.js` | Officers close to a fight with a clear line always hear it. Middle tier (`MID`) in `decide()`. `victimDecides()`. `serveWarrant()` and the warrant time-out ("nobody home"). Officer-assault dispatches two units. Escalation re-decide in `perceive()`. Witness entries carry `sev` and `officer`. `incident({fresh})`. |
| `js/sim.js` | `crime()` merges into the incident's existing case for the same victim (`hooks.caseOf`); cases record `victim`. A failed save warns the player. |
| `js/game.js` | **Perception and response:** perceive hook (crew officers count; nearest officer leads, others back up); `respond` reactions; `punchOfficer()`; `sceneOfficer()` (on-scene identification through witnesses, statements and descriptions); patrol recognition from a warrant. **Chase:** `joinChase`, `dropFromChase`, multi-officer chase, `copFit`, `copStop` checks, stop tied to its officer (`stopTok`, `staleStop`). **Warrants:** `checkArrest()` rewritten as warrant service (knock panel, neighbour message); silent alarm → report. **Saving:** `autosave()` on the wall clock with an inventory signature; `notePos()`; save on pagehide, beforeunload and hidden; `refreshGunHand()` at load. **Minigames:** hold on rotation (`holdMini`). **Map:** `migrateLots()` with `S.lotPins`; `places()` filter. **Spawning:** interior placement (free spot, nobody embodied twice); crews step out at both car sides. **Touch controls:** state refreshed from the frame loop (`touchState`). **Fights:** the square-up re-checks the moment before opening its minigame; the stop names the charge by severity, then the officer's own case, then the latest. **Crash fix:** `gunFrame()` handles a patrol car as the nearest police. **Hearing:** officers who heard a nearby violent incident join as backup. **Test hooks:** `worldStep` runs the warrant and stale-prompt checks (they used to run only in real frames, so a fast-forwarded world never served a warrant). |
| `js/people.js` | `roomAt()` occupancy; street and door spawns check free space; priming uses a 5 m gap. |
| `js/map.js` | Demand placement (`CATCH`, `DENSE`); unique names (chains by branch, independents by owner, numbered warehouses); `legacyBizType` for old saves. |
| `index.html` | Panel and minigame sizing with `dvh` and safe-area insets; contained scrolling; a two-column landscape layout for short screens. |

### Tests

| File | What changed |
|---|---|
| `tests/phase2.cjs` | New: browser, real input. |
| `tests/phase2_core.mjs` | New: headless. |
| `tests/boot.cjs` | Device options; `reopen()` for close-and-reopen persistence. |
| `tests/README.md` | Documents the new tests, their timing waits and the isolation of negative checks. |

### Documents

| File | What changed |
|---|---|
| `VITA_PROTOTYPE_AUDIT.md` | This Phase 2 section; the stale note about uncommitted work is fixed. |
| `PROGRESS.md` | Phase 2 status. |
| `ARCHITECTURE_GAP_ANALYSIS.md` | New: the blueprint review and roadmap. |

## P2.4 Test results

All results below are from the final code, the build that was published. Logs are kept outside the repo; the commands to reproduce them are in `tests/README.md`.

### Automated (headless, deterministic)

| Suite | Result |
|---|---|
| `tests/phase2_core.mjs` (Phase 2 logic: decide tiers, victim decisions, case merging, warrant units, map identity, spawn occupancy) | **31/31 pass** |
| `tests/life_core.mjs` | **50/50 pass** |
| `tests/population.mjs` | **25/25 pass** |
| `tests/perf_life.mjs` | **4/4 pass** (life state in save: 267 KB) |

### Manual-equivalent gameplay (browser, real input): `tests/phase2.cjs`

Key presses, mouse clicks and touch taps go through the game's real input handlers. The game decides everything else: who saw, who called, who drove where, who walked up, what the prompt says. Placement and time fast-forwarding are test setup, documented in the file.

| Run | Result |
|---|---|
| Desktop, 960×540, keyboard and mouse | **61/61 pass**, 0 page errors (992 s) |
| Phone, 844×390 landscape and 390×844 portrait, touch | **16/16 pass**, 0 page errors (296 s) |

Desktop sections and what they verify (each includes negative checks):
1. **Map identity:** 4,049 markers, 4,049 ids, 4,049 names; 7,956 businesses with 7,956 names; 0 repeats.
2. **Weapon persistence:**
   - E at the door goes inside, E at the counter opens it, and a click buys the shotgun.
   - The purchase is on disk within seconds, before any exit.
   - After a refresh the gun is there, nothing else was gained, the Gun control shows at once, and R draws it.
   - After closing the tab and reopening: the gun, its state (loaded, condition) and the licence are restored, not duplicated.
3. **Spawning:** 8 loads (street and inside × 9:00, 13:00, 18:00, 22:00) with 2–43 people. 0 overlaps and nobody in two places. The marker set is identical after all loads and interior trips.
4. **Assault in front of a crowd (Q):**
   - The crime is registered on a conscious victim.
   - The victim decides about the police themselves (recorded in their file).
   - 8 perceivers, 3 of whom saw it. Nobody knew instantly: a call was scheduled.
   - The call came within game minutes, and police were dispatched to the crime.
5. **Repeated attacks:**
   - A stop prompt closes by itself once its officer is out of reach.
   - Two punches are one case (2 counts) that still reads as Assault.
6. **Knockout at the scene:**
   - The victim is out and stays down; repeated blows plus the knockout are one case, escalated to aggravated assault.
   - The responding crew stops you in person (0.8 m).
   - Go quietly (mouse) arrests you: the case closes and the gun is taken. Nothing lingers.
7. **No witnesses:** only the victim knows; they decided to settle it themselves. 0 police, no chase, no prompt (negative).
8. **Striking an officer (one Q, no minigame):**
   - The hit is "Assaulting a police officer" and the chase starts at once.
   - The partner 6 m away (heard it, clear line) joins as backup.
   - The stop names the charge.
9. **Fighting the officer:**
   - The minigame is played with arrow keys and the officer goes down (out) and stays down, out of the chase.
   - The partner takes over and stops you, carrying only the officer case.
   - Surrender books "Assaulting a police officer".
10. **Warrant (no phantom police):**
    - Away from home: a unit drives to the address on file (154 m from patrol), finds nobody home and leaves. 0 prompts and 0 chases however long you wait (negative).
    - The case stays open, and a neighbour's message follows.
    - At home: a patrol officer recognises you from the warrant, walks up, and the prompt names the warrant.
    - Run → a real chase. Outrunning ends it; the case stays open with more evidence. No stale prompt afterwards (negative).

Phone sections:
- **Fight minigame:** tapping Fight starts it. Every control is on screen in landscape. Rotating mid-game keeps the same sequence and progress in one instance, and every control is on screen in portrait. It was finished by tapping the pad.
- **Officer stop:** tapping Fight brings the stop. Every option is on screen and tappable in landscape, and still is after rotating to portrait with the panel open. Tapping "Go quietly" surrenders: you are arrested for the officer assault.
- **Door panel:** tapping Use opens it. It fits at 844×390, 390×844 and 667×375, and Leave closes it.

### Mobile portrait and landscape verification

This was emulated in Chromium: touch events, `isMobile`, and viewports 844×390, 390×844 and 667×375, with rotation while a minigame and a panel were open. Every control was checked with `elementFromPoint` to confirm it is on screen and not covered. A real device was not available; see P2.5.

### Save and load verification

- The purchase is written within seconds through the wall-clock autosave.
- A page refresh restores it, and so does a closed and reopened tab in the same browser profile.
- The inventory, gun state, licence and money are identical with no duplicates, and the Gun control works immediately.
- Marker identity is stable across 8 loads and interior entries.
- The older scenario suite's persistence check (health states, a looted inventory, incidents and stolen goods after a reload) is in the regression run below.

### Regression

| Suite | Result |
|---|---|
| `tests/scenarios.cjs` (Phase 1 scenarios: shooting and EMS, officer knockout, burglary, home invasion, carjacking, looting, persistence after reload) | **57/57 pass** (385 s) |
| Legacy browser scripts (17: signals, tut3, play3, ui, mobile, phys, ko, smooth, money3, police2, carjack, nem2, rob, popin, sex, life, empire) | **16 ran clean, 0 page errors.** `ui`: 4 layouts, no overlaps. **`money3` stopped in the script itself:** it talks to walkers 2–13 and clicks "Offer them product" without checking the button exists. The game leaves that option off for anyone under 18 (a hard rule) and for hustlers, and one of the walkers drawn that run was one of them. A copy of the script that skips people without the option ran 3 times with 0 errors and dealt normally (2–5 sales out of 12 people each run, the rest refused). Not a game regression. |

### Runs that failed during the work, and why

Thirteen desktop and nine phone runs were needed. Every failure was diagnosed from captured state, and none were cleared by loosening a check.

**Game defects** (fixed in the game, listed in P2.1):
- 3b: the partner officer ignored the attack.
- 6b: a stale stop prompt.
- 6c: a crash with a patrol car as the nearest police.
- 6d: a late neighbour message.
- 6e: the wrong charge named on a tie.
- 1c: a second victim's assault was swallowed into the first case.
- 7b: touch controls stayed hidden.
- 7c: a minigame opened over a panel.

**Test-harness faults** (fixed in the test):
- Presses landed mid-swing.
- Setup was missing (an eviction notice a player would dismiss; earlier sections' warrant-ready cases interfering with an isolated negative check).
- Sampling was too coarse to see a 5-second drive.
- Waits were too short at about 1 fps.

**Expectation changes:** one check was reworded to describe what actually happens ("a return visit, or a patrol officer who recognises you"); its pass condition was made stricter (the officer must be within 4 m), not looser.

## P2.5 Environmental limitations (stated, not hidden)

- **Software rendering at about 1 fps.** Everything visual and timing-related in the browser suites runs on Chromium's software GL in a container. Walking a character across town at that frame rate takes many minutes, so:
  - The tests **place** the player and specific people at a spot (documented in `phase2.cjs`).
  - The tests **fast-forward** the world with `__vita.worldStep`, the same per-frame update.
  - The game's own logic decides everything else: who saw, who calls, who is sent, who comes, what a prompt says.
  - Key presses, mouse clicks and touch taps go through the real input pipeline.
- **Test timing matched to the game.** At 1 fps a punch animation spans several real seconds, and a knocked-down victim takes several more to get up. The tests wait for both, as a player would. Three early failures were the test pressing Q mid-swing or at someone lying on the ground; the game correctly ignored those presses.
- **Timers lag far behind at start-up.** Right after boot, software GL is compiling shaders, and the page's `setTimeout` calls run very late: a 50 ms timer took 105 s, then 16 s, then about 1 s. The game uses short timers for a swing, a square-up and the arrest fade. The phone sections therefore wait until timers run on time (three in a row under 1.5 s), log the measured latencies, and give the fade and minigame up to 60 s. That gate only checks the browser is ready; the expectations themselves are unchanged. Two real game defects surfaced because of this lag (7b, 7c).
- **No real phone.** Touch is emulated (Playwright `hasTouch`/`isMobile`) at 844×390 and 390×844. Real Safari/Chrome on a device (URL bar resizing, notch insets, the OS rotation animation) was not available. The CSS uses `dvh` and `env(safe-area-inset-*)`, but those values are only exercised on a real device.
- **No real GPU.** Frame-time budgets can't be measured here (see the roadmap, item A2).
- **One world seed.** The city population is generated from a fixed seed, so variety comes from different places, hours, saves and states, not from different cities.
- **Close-tab persistence uses a new page in the same browser profile.** That is how a reopened tab behaves. A browser crash (process killed mid-write) was not simulated; localStorage writes are atomic per key.

## P2.6 Known issues (not fixed in this phase)

- **Several cases ready for arrest at once.** Only the latest is served as a warrant (one `S.waitingArrest` slot); the others wait for the next visit. Arrest closes the main case, and the others gain evidence.
- **Abstract evidence growth.** The day tick in `sim.js` still adds investigation evidence from a random roll. The fix (an evidence ledger and detective canvassing) is roadmap item B2 in `ARCHITECTURE_GAP_ANALYSIS.md`.
- **Off-screen stash raids** (`empire.js`) resolve at the day tick without a dispatched unit.
- **The red-light stop** opens its panel without the patrol car pulling up behind you.
- **Officers don't draw weapons or take cover** when the suspect is armed.
- **Knock panel:** if you are inside an interior that isn't the warrant address, officers at your real address don't affect you (correct), but you also get no hint until the neighbour's message after they leave.
- **Charges at booking.** An arrest books you for the case the officer stopped you for (the one they saw, or the warrant). Other open cases the police have on you are not added at that booking; they stay open and can produce their own warrant. Adding them correctly needs the evidence ledger (roadmap B2): the booking officer would only charge what the police can actually tie to you, rather than everything the game knows.

## P2.7 Architecture review and what comes next

The external architecture blueprint was reviewed against the concept doc and this prototype, in `ARCHITECTURE_GAP_ANALYSIS.md`:
- Its claims and references were verified.
- What VITA already does right is noted, along with the gaps.
- Browser and UE5-only recommendations are separated, and conflicts with VITA's design are listed.
- It sets out a supplementary architecture and a phased roadmap.

No refactoring was started; this phase was bug fixing only. Several known issues above map directly to roadmap items:
- The abstract evidence roll and charges at booking → B2 (evidence ledger).
- Off-screen stash raids → C2 (physical raids).
- Officers not drawing on an armed suspect → C4 (officer escalation).
