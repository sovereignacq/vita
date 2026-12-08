# VITA — Master Bug Tracker and Known Issues

IDs are permanent: `VITA-BUG-NNNN`, never reused, never deleted. Resolved bugs stay listed with how they were resolved.
Status values: **Open** · **In Progress** · **Fixed — Verified** (automated or input-driven test) · **Fixed — Unverified** · **Won't Fix** · **Historical — details missing**.
Severity: P0 (blocks play) · P1 (breaks a core system) · P2 (wrong or degraded behaviour) · P3 (minor).
Detailed root-cause write-ups: Phase 1 → `VITA_PROTOTYPE_AUDIT.md` §1, Phase 2 → `VITA_PROTOTYPE_AUDIT.md` P2.1.

## Open

| ID | Sev | Summary | Notes / where | Planned fix |
|---|---|---|---|---|
| VITA-BUG-0024 | P3 | Schedules can't wrap past midnight (night-shift rosters) | Pre-existing; found in the Phase 1 audit | ROADMAP B |
| VITA-BUG-0048 | P2 | Several cases ready for arrest at once: only the latest is served as a warrant (one `S.waitingArrest` slot) | P2.6 | ROADMAP B2 |
| VITA-BUG-0049 | P2 | Investigation evidence still grows from a random roll at the day tick (`sim.js`) | P2.6 | ROADMAP B2 (evidence ledger) |
| VITA-BUG-0050 | P2 | Off-screen stash raids (`empire.js`) resolve at the day tick with no dispatched unit | P2.6 | ROADMAP C2 |
| VITA-BUG-0051 | P3 | A red-light stop opens its panel without the patrol car pulling up behind you | P2.6 | ROADMAP C |
| VITA-BUG-0052 | P2 | Officers don't draw weapons or take cover when the suspect is armed | P2.6 | ROADMAP C4 |
| VITA-BUG-0053 | P3 | Knock panel: no hint while you are inside another interior during a warrant visit | P2.6 | — |
| VITA-BUG-0054 | P2 | Booking charges only the stop's case; other open cases are not added | P2.6 | ROADMAP B2 |
| VITA-BUG-0055 | P3 | No stretcher: a patient's body is removed when "loaded"; responder vehicles don't path around traffic | Phase 1 §7 (missing assets) | needs a model |
| VITA-BUG-0056 | P3 | Far-simulation vehicles move at constant speed on the road graph (no traffic or lights) | Phase 1 §7 | ROADMAP B |
| VITA-BUG-0057 | P3 | Indoor perception: everyone in a room is an observer (walls not ray-tested) | Phase 1 §7 | ROADMAP C |
| VITA-BUG-0058 | P2 | Implemented but **not verified in a browser**: sleepers waking during a night burglary, officer recognition re-opening a chase, interior bodies on re-entry, ME van collection on screen | Logic covered by `life_core.mjs` only | add browser scenarios |
| VITA-BUG-0059 | P3 | A storefront sign far from the camera shows its trade ("COFFEE", "BAR") rather than its name. Names stream in within about 130 m. | Side effect of the VITA-BUG-0044 fix, by design | — |
| VITA-BUG-0060 | P2 | Real-device coverage is partial: one real device passed, desktop GPUs, other devices and long sessions not yet covered | Environment limit. **Real-device acceptance passed on December 7, 2026** for 1796673153-086e: the user's 17 manual checks all passed (loads past the loading screen, existing character loads, guns/money/belongings intact, 10+ minutes stable, close and reopen, portrait, landscape, minigames fit, no overlapping spawns, witnesses react, police respond to witnessed crimes and to an attacked officer, arrest prompt needs a nearby officer, paramedics treat the unconscious, no duplicate map places, signs load on approach; list in DEVELOPMENT_LOG.md). Stays Open for what that pass did not cover: (1) desktop with a real GPU, (2) other phones/tablets and browsers, (3) long sessions (an hour and more, memory over time). | user: desktop real-GPU pass, a second device/browser, a long session |
| VITA-BUG-0073 | P3 | A patrol car whose officer is knocked down during a chase stays stopped with its lights on after the officer recovers (no one reclaims it) | Found in the Phase 3 audit of `endChase` (`game.js`): a downed lead is released without a boarding step; the recovered officer is off duty injured and walks to a door. The car is left until it streams out | ROADMAP C (a unit recovering its car, or a tow) |
| VITA-BUG-0075 | P3 | Intermittent: once in a startup-suite run (T7, phone portrait), after Continue the player did not move under a touch drag (0 m), with no page error, stable frames and the save intact | Seen once on December 8, 2026 in the full `startup.cjs` run on the Phase 3 build; not reproduced in the re-runs that followed. Cause not determined: the run had no diagnostic. Not known whether it is the game (input held, e.g. by a panel or a lock) or the test (touch events lost at about 1 fps). `startup.cjs` now records the player's state when a movement check fails | Investigate on next occurrence (diagnostic in place) |

## Resolved

### Phase 3 — NPC intelligence, character coherence, combat state (December 7–8, 2026)

Reported by the user after real-device play of 1796673153-086e (0062–0065); the rest were found while investigating them. Details in
`DEVELOPMENT_LOG.md` (Phase 3 session) and `ARCHITECTURE.md` §8. Test evidence: `TEST_RESULTS.md` (Phase 3).

| ID | Sev | Summary | Root cause | Resolution | Status |
|---|---|---|---|---|---|
| VITA-BUG-0062 | **P1** | An invisible weapon kept shooting from where a knocked-out officer had lain | Reproduced (`ghost_probe`). (1) A chase backup who was shot down kept `ctl` (only the lead was released), and the ctl branch of `walkers.update` skips streaming, so the walker was never unloaded. (2) The fire gate only checked `w.ko`; the gun model and shooter entry outlived the knockdown. (3) `gunNoise` re-engaged officers who could not act. (4) `npcShot` fell back to a fixed point when the muzzle could not be found, so a shot could come from where no gun was | One gate, `combatOK`, at start, every frame and at the trigger; stand-down drops the gun model and keeps the item; no fallback muzzle; `unclaim` for every controller exit; once-a-second orphan sweep; `WH.up` clears all slots on getting up | Fixed — Verified (`phase3.cjs` §1, §3–6 and the per-shot audit: 0 bad shots, 0 refused shots) |
| VITA-BUG-0063 | **P1** | A knocked-out officer woke and walked away as if nothing had happened | 'woke' was ignored for officers: the only reaction was a 25 s radio-then-door routine; the return-to-duty rule accepted 'recovering'; no assessment, no medical wait, no record of the injury on duty | Duty phases (incapacitated → assessment → requesting assistance / awaiting medical → receiving medical help → transported / off duty injured → returning to duty → on duty), `assess()` on waking, perception-based identification of the attacker, `injuredOfficer()` behaviour, saved with the citizen | Fixed — Verified (`phase3_core.mjs` police sections; `phase3.cjs` §2, §6) |
| VITA-BUG-0064 | P2 | Gang members reported crimes to police with no regard to their affiliation | `decide()` (life.js) had no input for membership, loyalty, family or the offender's and victim's sets; victims had a flat membership penalty | `factionLayer` on top of the same decision table, using affiliation, loyalty, informant status, trust in police and family ties; victims use the same values. Not a blanket rule: individual variation stays | Fixed — Verified (`phase3_core.mjs` faction and victim sections) |
| VITA-BUG-0065 | P2 | Gang members held incoherent legitimate careers (a police officer, an analyst) | `gangs.js` recruited by residence, age and a hash with no regard to occupation, and then overwrote some jobs ("between jobs", hustler), including officers taken off the precinct roster | `coherence.js`: `mayJoin` during recruitment (sworn staff refused, rare deterministic archetypes: corrupt officer, member with a qualified career, former member), refused picks replaced so set sizes stay the same, `finalize` validator, `migrate` for old saves | Fixed — Verified (`phase3_core.mjs` coherence and migration) |
| VITA-BUG-0066 | P2 | Under-age job titles (52 analysts under 21, under-age bartenders, a 17-year-old bouncer) | Job assignment had no minimum age per title | The validator's age rules: the junior title for that workplace (office assistant, barback…) below the minimum age; only the title changes | Fixed — Verified (`phase3_core.mjs`) |
| VITA-BUG-0067 | P2 | Gang members fired guns they did not own | Gang shooters were given a gun model on the spot; no gun item existed in their inventory, so nothing could be dropped, looted or checked | Some adult members carry a street gun item (`inventoryOf`); a member without one does not shoot | Fixed — Verified (`phase3.cjs` §4–5) |
| VITA-BUG-0068 | P2 | A person knocked down during a confrontation stayed under its controller | The confront entry was removed without releasing `ctl` | `ctl` released before the entry goes; the orphan sweep catches any other case | Fixed — Verified (`phase3.cjs` integrity: 0 orphans) |
| VITA-BUG-0069 | P2 | Officers who could not act were still picked for stops and gunfire | `nearestCop` and the officer branch of `gunNoise` did not check `canAct` or injured duty | Both now use the same fitness test as the chase (`copFit` / `combatOK`) | Fixed — Verified (`phase3.cjs` §2, §6) |
| VITA-BUG-0070 | P2 | A knocked-out officer always knew who hit them, even from behind | `koOfficer` noted the player as the attacker regardless of facing | Identification only if the player was inside the officer's field of view (1.92 rad); otherwise "never saw who" and no suspect | Fixed — Verified (`phase3_core.mjs`: an unseen attacker stays unknown; `phase3.cjs` §2) |
| VITA-BUG-0071 | P2 | An injured officer dropped out of the life simulation's active list, so their recovery was never advanced | `hourTick` removed people from `active` once they could act, without looking at duty | An officer stays active while their duty is injured | Fixed — Verified (`phase3_core.mjs` police cycle) |
| VITA-BUG-0072 | P2 | Repeated trivial memories pushed out important ones: after a firefight an officer forgot being assaulted and by whom | `note()` kept the last 16 memories; each shot heard added one | The same thing about the same incident within an hour is one memory with a count; when full, passing memories fade before what happened to the person (victim, care, loss) | Fixed — Verified (`phase3_core.mjs` memory section; `phase3.cjs` §6 after reload) |
| VITA-BUG-0074 | P3 | For one frame after being shot, a body's recorded place was the shooter's position | `wound()` passed the player's position to `LF.injure` | The body's own position (interior positions unchanged) | Fixed — Verified (`phase3.cjs` §5: restored within 3 m) |

### Startup crash (December 7, 2026)

| ID | Sev | Summary | Root cause | Resolution | Status |
|---|---|---|---|---|---|
| VITA-BUG-0044 | **P0** | Game crashes or hangs during loading ("Building Port Sterling…") in live version 1796620710-48f9 | Phase 2 gave every storefront a unique name (7,979). `world.js` drew one 512×96 glow-blurred canvas texture per sign name at build time: 72 distinct textures before, 7,979 after. That is about 1.5 GB of canvas memory (browser RSS at the title went from 1.25 GB to 4.4 GB) plus a 23 s single blocking task on a phone-class CPU, enough to kill the tab on phones and weaker PCs. Saves, map and population costs were unchanged (measured). | Signs start on a shared plate per trade (about 30 textures). `signStream()` gives signs within 130 m their real name, nearest first, within a time budget per tick, capped at 240 live name textures (least recently used ones are freed). Unique names kept, population unchanged. | Fixed — Verified (see TEST_RESULTS.md, Startup); published in 1796671549-df56 |
| VITA-BUG-0045 | P1 | If three.js (CDN) or a game module failed to load, the loading bar sat frozen with no message | No error handling outside the module graph | Startup guard (`index.html`): catches script and module failures, uncaught errors and stalls; shows the cause and a "Try again" button; the watchdog reports a stalled stage | Fixed — Verified |
| VITA-BUG-0061 | P2 | In the artifact viewer, a failed game file would be reported as "Could not load the 3D engine" | The guard probed the engine with `fetch()`; the viewer's CSP `connect-src` does not list the CDN (its `script-src` does), so the probe always failed there. Found by the viewer check of 1796671549-df56. | Probe with a module `<script>` instead (`cab8856`) | Fixed — Verified (SG missing-file check; viewer emulator); published in 1796673153-086e |
| VITA-BUG-0046 | P1 | A damaged save showed "No save found", and a save with a citizen id missing from the current city failed to load entirely | `Sim.load()` swallowed every error; `Object.assign(citizens[id])` threw on a missing id | `checkSave()` validation. Missing ids are skipped and counted. A rolling backup (`vita_save_v2_prev`) is used if the main save is unreadable. The unreadable save is kept in `vita_save_v2_unreadable`. A clear message is shown. Nothing is deleted. | Fixed — Verified |
| VITA-BUG-0047 | P3 | A new "NOW HIRING" canvas texture was created on every visit to a hiring venue | Uncached `signTex` call in `game.js` | One shared texture | Fixed — Unverified (no dedicated test; covered by regressions) |

### Phase 2 — manual gameplay QA (commit 24a90ac, version 1796620710-48f9)

| ID | Sev | Summary (P2.1 #) | Status |
|---|---|---|---|
| VITA-BUG-0025 | P0 | Assaulted civilians: nobody called the police; the victim never reported (#1) | Fixed — Verified |
| VITA-BUG-0026 | P1 | Repeated punches created a new case each time (#1b) | Fixed — Verified |
| VITA-BUG-0027 | P1 | An assault on a second person merged into the first case (#1c, found by tests) | Fixed — Verified |
| VITA-BUG-0028 | P0 | After a knockout, police and paramedics came and ignored the player (#2) | Fixed — Verified |
| VITA-BUG-0029 | P0 | Officers present ignored attacks on colleagues (#3) | Fixed — Verified |
| VITA-BUG-0030 | P1 | A second officer beside the first sometimes did nothing (#3b, found by tests) | Fixed — Verified |
| VITA-BUG-0031 | P0 | Hitting an officer (no knockout) drew no response (#4) | Fixed — Verified |
| VITA-BUG-0032 | P0 | Phantom "Two detectives" prompt with no officer present; Run did nothing (#5) | Fixed — Verified |
| VITA-BUG-0033 | P1 | Silent alarm spawned an officer from nowhere (#5b) | Fixed — Verified |
| VITA-BUG-0034 | P0 | Guns vanished after reload (#6) | Fixed — Verified |
| VITA-BUG-0035 | P1 | A stop prompt could outlive its officer (#6b, found by tests) | Fixed — Verified |
| VITA-BUG-0036 | P1 | Page error when the nearest police near a gunshot was a patrol car (#6c, found by tests) | Fixed — Verified |
| VITA-BUG-0037 | P2 | Neighbour's "police came by" message arrived hours late (#6d, found by tests) | Fixed — Verified |
| VITA-BUG-0038 | P1 | An officer you just assaulted arrested you for an older fight (#6e, found by tests) | Fixed — Verified |
| VITA-BUG-0039 | P1 | Landscape phones: minigames and prompts cut off (#7) | Fixed — Verified (emulated) |
| VITA-BUG-0040 | P1 | Touch buttons stayed hidden for tens of seconds after play started (#7b, found by tests) | Fixed — Verified (emulated) |
| VITA-BUG-0041 | P2 | A delayed punch could open the fight minigame over another prompt (#7c, found by tests) | Fixed — Verified |
| VITA-BUG-0042 | P2 | Duplicate map locations; same-type shops side by side (#8) | Fixed — Verified. **The fix caused VITA-BUG-0044.** |
| VITA-BUG-0043 | P2 | NPCs spawning on top of each other (#9: three causes fixed; the street case was not reproduced) | Fixed — Verified (causes found); street repro not reproduced |

### Phase 1 — systems audit (commits a0464d4, d2e1852 → a2bd213, version 1796595803-6cfd)

| ID | Sev | Summary (audit §1 #) | Status |
|---|---|---|---|
| VITA-BUG-0002 | P1 | Poor NPC intelligence: no perception or decision model (#1) | Fixed — Verified |
| VITA-BUG-0003 | P1 | Burglary couldn't steal real property (#2) | Fixed — Verified |
| VITA-BUG-0004 | P1 | Couldn't carjack occupied vehicles (#3) | Fixed — Verified |
| VITA-BUG-0005 | P1 | Injured NPCs disappeared (#4) | Fixed — Verified |
| VITA-BUG-0006 | P1 | Dead NPCs disappeared (#5) | Fixed — Verified |
| VITA-BUG-0007 | P1 | No paramedic response (#6) | Fixed — Verified |
| VITA-BUG-0008 | P1 | Witnesses didn't call police on murder (#7) | Fixed — Verified |
| VITA-BUG-0009 | P1 | Police forgot assaults after waking (#8) | Fixed — Verified |
| VITA-BUG-0010 | P1 | Police resumed patrol after a knockout (#9) | Fixed — Verified |
| VITA-BUG-0011 | P1 | Police cars kept driving after officers got out (#10) | Fixed — Verified |
| VITA-BUG-0012 | P1 | Couldn't loot unconscious NPCs (#11) | Fixed — Verified |
| VITA-BUG-0013 | P1 | Couldn't loot dead NPCs (#12) | Fixed — Verified |
| VITA-BUG-0014 | P2 | Identical appearances (#13) | Fixed — Verified |
| VITA-BUG-0015 | P2 | Identical names: 741 shared full names (#14) | Fixed — Verified |
| VITA-BUG-0016 | P2 | Names inconsistent with profiles: 659 sex mismatches (#15) | Fixed — Verified |
| VITA-BUG-0017 | P2 | Clothing inconsistent with role; anyone could be in uniform (#16) | Fixed — Verified |
| VITA-BUG-0018 | P2 | Wrong body models: height/build not tied to sex; face ignored ancestry (#17) | Fixed — Verified |
| VITA-BUG-0019 | P1 | Disconnected systems; saves omitted injury and possession state (#18) | Fixed — Verified |
| VITA-BUG-0020 | P2 | Hospital care reset injuries to zero instantly | Fixed — Verified |
| VITA-BUG-0021 | P2 | Bodies inside buildings vanished on exit; interior victims got up on a fixed timer | Fixed — Verified |
| VITA-BUG-0022 | P2 | Dispatch could assign an injured officer to their own incident (found by `life_core.mjs`) | Fixed — Verified |
| VITA-BUG-0023 | P2 | Schedule ignored health (someone in hospital shown at work) | Fixed — Verified |

### Before version control

| ID | Sev | Summary | Status |
|---|---|---|---|
| VITA-BUG-0001 | — | Bug pass before the systems audit covered fight KO, mask, clothing by sex, sleep, driving, spawn, physics, a crash and a graphics freeze. Those sessions predate the git history (first commit `5f89d27`, Dec 6, 2026). Their individual root causes, fixes and test evidence were not recorded in any surviving file. | Historical — details missing |

### Numbering

VITA-BUG-0001 to 0043 were assigned retroactively on December 7, 2026, in the order the bugs were found, when this tracker was created.
VITA-BUG-0044 onward were assigned when found.
