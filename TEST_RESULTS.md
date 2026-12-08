# VITA — Testing and QA Record

Rules for this record:
- A skipped test is **NOT RUN**, never "passed".
- Changes to test scripts are listed separately from game fixes.
- Every browser result comes from headless Chromium with software GL (swiftshader) in a container. There is no real GPU and no real phone (see "Environment limits").

## Latest: Phase 3 — NPC intelligence, character coherence, combat state (December 7–8, 2026)

All runs: this 4-core container, headless Chromium with software GL, one heavy suite at a time (no concurrent browser suites).

### 1. New suites

**`tests/phase3_core.mjs` (headless, real 2,600-person population and real gang assignment): 51/51 PASS** (48/48 three times before
the three memory checks were added, 51/51 twice after). Sections:
- faction: offender in the same set; attack on the member's own family; one of their own hurt by an outsider; rival set and unrelated
  civilians; informants, individual variation (several personalities), insufficient perception (an event outside the field of view);
- victims: membership alone does not decide whether a victim reports;
- police: knockout → incapacitated → wakes → assessment → medical → off duty → back only when healed; an attacker never seen stays
  unknown (no supernatural knowledge); waking without the service pistol → reported, cannot fight;
- memory: a burst of gunfire does not push out who knocked them down (VITA-BUG-0072);
- coherence: the generated city (no sworn officer in a set, no unexplained professional member, no under-age title, set sizes kept,
  rosters kept, a spread of ordinary occupations); synthetic seeds 1–6 × 2,000 people (the same answer for the same person with any
  heritage, sex or wealth; rare combinations still occur: corrupt officer 76/600, qualified-career member 54/650); determinism across
  two separate boots (child processes, same hash);
- save migration: an old save keeps every person; only the conflicting fields change, and each change is listed.

**`tests/phase3.cjs` (browser, the real game): 27/27 PASS** (run 6, 487 s; log `tests/phase3-results-run6.log`). The world is stepped
with the frame's own updates (`worldStep` + the gun loop), and **every NPC shot** is audited: the shooter must be in the world,
conscious, fit, holding a gun they own, with the muzzle on their body. Over the whole run: 0 bad shots, 0 shots refused at the trigger,
0 orphaned controllers, 0 page errors.
1. An armed officer in a gunfight is knocked out: combat stops at once, the gun leaves the hand and stays in the inventory, nothing fires
   while they are down.
2. The officer comes to: recovery sequence (incapacitated → requesting assistance), assessment present, no re-arming, stays near the spot.
3. The reported ghost: a chase backup shot down, treated, gets up: released, not frozen, never fires from the knockdown spot.
4. A gang shooter moved, disarmed and streamed out mid-fight: shots only from the gun on their body; none after disarm or unload.
5. A gang shooter shot down; the body is unloaded when the player leaves and restored where it lay (0.2 m), still down, not a combatant.
6. Save and reload mid-fight: the hurt officer's duty phase, health and memories survive; no combat is restored; no shots after reload.

### 2. Defects the new suites found in the game (fixed, re-verified)
- **VITA-BUG-0072:** run 3 failed §6: after reload the officer no longer remembered being assaulted. Their file (16 memories) had been
  filled by "heard shots fired". Fixed in `life.js` `note()`; §6 passes, and the saved file shows the assault kept with "×2" counts.
- **VITA-BUG-0074:** while checking §5 a probe showed the body's recorded place is the shooter's position until the next frame. Fixed.

### 3. Changes to test scripts (separate from game fixes)
All in the new `tests/phase3.cjs`; no existing test or assertion was changed.
- **Player injury and Condition held** (`Object.defineProperty`): NPC fire at the player still happens and every hit is counted, but a
  player knock-down, arrest or collapse (each a 12+ hour time skip) cannot move the clock under the NPC scenarios. Found in run 2: the
  game's `collapse()` (Condition 0.2) skipped 12 hours, so the officer under test had healed and returned to duty by §6.
- **§3 chase membership:** who saw the assault is decided by perception (`Sim.crime` replaces the test's officer with the officers who
  actually saw it), and a chase already under way is joined rather than restarted. The officer under test is whichever of the two is a
  backup; an officer who did not see it radios in through the game's own `joinChase`. The check that both are in the chase, one as
  backup, both armed, is unchanged in intent; its first form wrongly required officer A to be the lead.
- **§5 walking away:** the player's own knockdown is stepped only by the real frame loop (`updatePlayer`), not by `worldStep`; under
  fire the player was knocked down repeatedly and a teleport during a knockdown is undone by the knockdown physics. The test now waits
  (bounded, 180 s) for the real frames to put the player on their feet and moves them in that tick. A first attempt waited 120 s of
  simulated time for the shooting to stop; that let paramedics reach the body and changed the scenario, so it was dropped.
- New `window.__vita` hooks for tests (game code, no gameplay effect): `gunStep`, `combatOK`, `integrity`, `injuredOfficer`, `gunNoise`,
  `dropFromChase`, `joinChase`.
- A diagnostic field (`file`: the officer's memories) was added to §6's output.
- Existing suites, diagnostics only (no assertion or verdict changed):
  - `tests/phase2.cjs`, "Assault with no witnesses": the output also lists who the other witnesses were (`who`).
  - `tests/startup.cjs`, the movement check: on failure it also records what could hold the player (panel, knockdown, lock,
    interior, fade, minigame, driving, speed).
  - `tests/startup.cjs` was run with `VITA_OLD_ROOT` set to the live build `cab8856`, so the old-save scenario carries a save made by
    the build players have now. Its default, `a2bd213`, is unchanged.

### 4. Regression suites (after the Phase 3 changes; one at a time)

| Suite | Result |
|---|---|
| `tests/population.mjs` | 25/25 PASS |
| `tests/life_core.mjs` | 50/50 PASS |
| `tests/phase2_core.mjs` | 31/31 PASS |
| `tests/perf_life.mjs` | 4/4 PASS (route 10.6 ms; `LF.update` 28 µs per frame under 40 incidents; perception 0.34 ms with 60 observers; life state 268 KB) |
| `tests/baseline_names.mjs` | 1,400 distinct names, 0 shared, 0 sex mismatches |
| `tests/phase3_core.mjs` | 51/51 PASS |
| `tests/scenarios.cjs` | 57/57 PASS (386 s) |
| `tests/phase2.cjs mobile` | **16/16 PASS** (202 s) |
| `tests/phase2.cjs desktop` | Run 1: 59/61; run 2: 60/61; **run 3: 61/61 PASS** (1,201 s). The two failing checks were different in each run and each passed in the other runs (classified as intermittent, below) |
| `tests/startup.cjs` (all 11 scenarios; the old-save scenario used a save made by the **live build 1796673153-086e**, commit `cab8856`) | **10/11 PASS** in the full run; T7 (mobile portrait) failed once: after Continue, the touch drag moved the player 0 m (the new-character half of T7 passed, 17.9 m). T7 re-run alone: **3/3 PASS** (Continue moved 2.05 m, 2,868 m and 22.3 m; the 2,868 m run walked through a front door, where seamless interior entry switches to interior coordinates, as recorded earlier for T8). Logs: `tests/startup-results-phase3.log` |
| Legacy diagnostic browser scripts (17: signals, tut3, play3, ui, mobile, phys, ko, smooth, money3, police2, carjack, nem2, rob, popin, sex, life, empire), run one at a time with a 10-minute cap each | **17/17 exited 0, 0 page errors** (each script's own error count printed 0). These scripts print diagnostics and have few assertions of their own, so this shows no crash or page error in those flows, not that every value they print was checked (12 s to 598 s each, 4,620 s in all) |

**Failures in the regression runs, classified:**
- *phase2 desktop run 1, "Assault with no witnesses" (2 checks):* someone besides the victim perceived the punch, called it in,
  and a unit came. Classified **intermittent (test environment)**, not a Phase 3 regression:
  - the check passed in all 9 earlier recorded runs and in runs 2 and 3 here;
  - in an isolated replay (`nowit_probe`), the same victim (#82) decided not to call and no one else perceived it;
  - the most likely source is a passer-by spawning from a nearby door while the punch plays out in real frames (about 1 fps); the
    scene is cleared only once, beforehand.
  - Coherence did change which gang member the scenario picks (`citizens.find(c => c.gang …)`), and the new victim's decision
    ("decided not to call the police") is the faction layer working.
  - A diagnostic (`who`: the witnesses' ids, jobs and distance) was added to that check's output for any future occurrence.
- *phase2 desktop run 2, "a police unit was sent to the address on file and drove there (en route, then on scene)":* the dispatched
  patrol car started 7 m from the door, arrived before the first sample, and "en route" was never observed. **Intermittent
  (test sampling)**: the same failure is recorded before Phase 3 (`p2/desk9.log`, Phase 2 development). It passed in runs 1 and 3.
- *startup T7, Continue in portrait, 0 m:* **intermittent, cause not determined**. No page errors; stable frames; the saved state
  matched. A diagnostic was added to the input check (on failure it records open panel, knockdown, lock, interior, fade, minigame,
  driving and speed). This is not marked passed on the strength of the re-runs alone; it is listed in KNOWN_ISSUES (VITA-BUG-0075).

### 5. Performance (headless, same machine, median of runs; before = `2675d3e`, after = Phase 3)

| Measure | Before | After |
|---|---|---|
| Population generation (2,600) | 74–84 ms | 78–90 ms (noise) |
| Gang assignment at boot (median of 5) | 7–8 ms | 14 ms (coherence checks; once per boot) |
| One witness decision (`decide`) | 0.6–0.8 µs | 1.5–2.1 µs (faction layer; once per witness per event) |
| One memory write (`note`) | 0.2–0.3 µs | 0.4–0.8 µs |
| Node heap after the above | 39–49 MB | 41 MB |

No per-frame work was added except the once-a-second orphan sweep (a scan of the near walkers) and the shooters' `combatOK` check.

### 6. Published artifact: 1796700742-0656
- Published from commit `c887415` with 6 game files changed (`js/coherence.js` new; `game.js`, `gangs.js`, `life.js`, `people.js`, `sim.js`).
- Every served file's sha256 was read back with `list_files` and compared with the repo: **27/27 match**. `index.html` and the 5 `assets/*.js` are byte-identical to 1796673153-086e.
- **NOT RUN:** a look at the published build in the artifact viewer. The engine loads from a CDN that this session's network does not reach
  (recorded earlier), so it could not show gameplay. The startup path (`index.html`) did not change in this build.
- Real-device play of this build: **NOT RUN** (the user's manual checklist, DEVELOPMENT_LOG.md).

## Earlier: startup crash fix (December 7, 2026)

### 1. Crash evidence: before and after (same container, same method)

| Measure | 6cfd (last good) | 48f9 (live, crashing) | Fixed build |
|---|---|---|---|
| Distinct storefront sign textures built at load | 72 | 7,979 | about 30 trade plates; names stream in (31 named at the title view, cap 240) |
| Canvas memory for sign textures | 14 MB | 1,496 MB | about 6 MB at the title; at most about 47 MB at the cap |
| Whole-browser RSS at the title (`memprobe.cjs`) | 1,253 MB | 4,411 MB | **1,210 MB** (peak 1,251 MB) |
| Desktop: time to title | — | — | 8.3–9.2 s (5 launches) |
| Phone profile, 4× CPU throttle: time to title (`profile.cjs`) | 19 s | 57 s | **19 s** |
| Phone profile, 4× CPU: longest blocking task during load | 5.3 s | 23.4 s | **4.5 s** |
| Phone profile, 4× CPU: peak JS heap | 193 MB | 222 MB | 191 MB |
| Phone 4× CPU: errors through character creation and 30 s of play | — | — | 0 |

Ruled out with evidence:
- Old saves: a 6cfd save loads in 48f9.
- Map and population generation cost: unchanged between builds (`bootcost.mjs`).

Startup stage timings, desktop, ms from navigation start (`__vitaBoot`):
engine 17 → people 753 → city 1,217 → surfaces 2,396 → streets 2,445 → population 2,596 → gangs 2,712 → maps 2,734 → ready 2,792.

### 2. Startup suite: `tests/startup.cjs`

Each scenario passes only if the game:
- reaches the title through the real loading stages;
- enters the world (HUD up, player present);
- answers real input (keyboard W on desktop; a touch drag on the on-screen stick on phones);
- stays stable (frames keep coming, no page errors, no renderer crash).

Saves are compared field by field (money, guns with loaded rounds, ammo, items, car, cases, record, jobs, relationships, skills, stats, home, clock).

Final run on the code being published: 11 of 11 scenarios PASS, 0 FAIL, 0 NOT RUN. Page errors: 0 in every scenario. Raw records: `tests/startup-results-final.json`, `tests/startup-results-final48f9.json`.

| ID | Scenario | Result | Timing | Key checks |
|---|---|---|---|---|
| T3/T2/T9 | No save → new character (desktop) | **PASS** | title 9.3 s, ready 2855 ms, longest task 3059 ms | Continue disabled with no save; keyboard input moves the player (1.09 (idle 0.00) m); stable (11 frames/12 s, heap 322 MB, new errors 0); new game saved |
| T1/T5/T11 | Existing save: close → reopen → Continue (inventory, weapons, relationships, world state) | **PASS** |  | save untouched by opening the game; entered the world from the save; loaded state equals the save (money 4321.5, guns g19:12 m500:3, items it_test_watch, rels 0:42/31/friend,1016:67/63/friend,18:50/40/friend,25:64/54/friend, cases 1); keyboard input moves the player (1.09 (idle 0.00) m); stable (11 frames/12 s, heap 347 MB) |
| T4 | Refresh during loading (3 stages), then Continue | **PASS** |  | refreshed during "people" → loads to title again, save unchanged; refreshed during "city" → loads to title again, save unchanged; refreshed during "population" → loads to title again, save unchanged; Continue after the interrupted loads: state equals the save; input + stable (1.08 (idle 0.00) m, 8 frames) |
| T6 | Repeated launches (5× title → Continue → world → close) | **PASS** |  | launch 1 (title 9.3 s, ready 3200 ms, heap 343 MB, moved 1.09 (idle 0.00) m, 6 frames, save unchanged at title: true, guns 2, money 4321.5); launch 2 (title 9.9 s, ready 3114 ms, heap 317 MB, moved 1.09 (idle 0.00) m, 6 frames, save unchanged at title: true, guns 2, money 4321.5); launch 3 (title 9.9 s, ready 3210 ms, heap 318 MB, moved 1.09 (idle 0.00) m, 6 frames, save unchanged at title: true, guns 2, money 4321.5); launch 4 (title 9.7 s, ready 3010 ms, heap 330 MB, moved 0.96 (idle 0.00) m, 6 frames, save unchanged at title: true, guns 2, money 4321.5); launch 5 (title 10.1 s, ready 3524 m |
| T1b/T11b | Save from the last good build (6cfd, commit a2bd213) → this build | **PASS** |  | Continue enters the world; state equals the old save (guns g19:12 m500:3, ammo {"9mm":37,"12 ga":9}, items it_test_watch); relationship kept ({"met":true,"aff":42,"trust":31,"rel":"friend","num":true}); keyboard input moves the player (1.09 (idle 0.00) m); stable (10 frames/12 s, heap 332 MB); no page errors (this build) |
| T7 | Mobile portrait: new character, then reopen → Continue (touch stick) | **PASS** | title 7.4 s | new character: touch input moves the player (22.26 (idle 0.00) m); new character: stable (37 frames, heap 347 MB); Continue: state equals the save; Continue: touch input moves the player (2.49 (idle 0.00) m); Continue: stable (39 frames) |
| T8 | Mobile landscape: new character, then reopen → Continue (touch stick) | **PASS** | title 8.8 s | new character: touch input moves the player (20.27 (idle 0.00) m); new character: stable (28 frames, heap 323 MB); Continue: state equals the save; Continue: touch input moves the player (4.48 (idle 0.00) m); Continue: stable (29 frames) |
| T12-4x | Constrained: CPU 4× slower, JS heap capped at 512 MB (phone landscape) | **PASS** | title 19.1 s, ready 10985 ms, longest task 5018 ms | touch input moves the player (3.89 (idle 0.00) m); stable (31 frames/15 s, heap 354 MB) |
| T12-6x | Constrained: CPU 6× slower, JS heap capped at 512 MB (phone landscape) | **PASS** | title 23.1 s, ready 15157 ms, longest task 6104 ms | touch input moves the player (14.98 (idle 0.00) m); stable (23 frames/15 s, heap 341 MB) |
| SG | Startup safeguards (damaged save, backup save, engine unavailable) | **PASS** |  | damaged save + backup: Continue loads the backup, state equals it; damaged save copied aside, not deleted; player told the backup was used; game playable after recovery (1.09 (idle 0.00) m); damaged save, no backup: clear message, stays on title (couldn't be read (the save file is damaged (not readable JSON)). It has been kept, untouched, in case it can be recovered.); …and the damaged save is still there; engine unreachable: error with retry, not a frozen bar (Could not load the 3D engine / VITA loads three.js from cdn.jsdelivr.net. Check your connection (or any content blocker) and try again; game file missing, engine loads: says "Could not load the game files" (added with VITA-BUG-0061; SG re-run on `cab8856`: all checks PASS) |
| T1b/T11b | Save from the crashing live build (48f9, commit a88039f) → this build | **PASS** |  | Continue enters the world; state equals the old save (guns g19:12 m500:3, ammo {"9mm":37,"12 ga":9}, items it_test_watch); relationship kept ({"met":true,"aff":42,"trust":31,"rel":"friend","num":true}); keyboard input moves the player (1.09 (idle 0.00) m); stable (9 frames/12 s, heap 345 MB); no page errors (this build) |

Scenario coverage against the brief:

| # | Required test | Scenario(s) |
|---|---|---|
| 1 | Existing save | T1/T5/T11 (this build), T1b/T11b (saves from 6cfd and 48f9) |
| 2 | New character | T3/T2/T9, T7, T8, T12 |
| 3 | No save | T3/T2/T9 (Continue disabled, new life works) |
| 4 | Refresh during loading | T4: reload fired at the start of "people", "city" (mid-build) and "population" |
| 5 | Close and reopen | T1/T5/T11, T7, T8 (tab closed, new tab in the same profile) |
| 6 | Repeated launches | T6 (5 launches) |
| 7 | Mobile portrait | T7 (390×844, touch) |
| 8 | Mobile landscape | T8 (844×390, touch) |
| 9 | Desktop | T3/T2/T9, T1/T5/T11, T4, T6 (1100×700) |
| 10 | Published artifact | See §4 |
| 11 | Inventory, weapons, relationships, world state | T1/T5/T11, T1b/T11b |
| 12 | Constrained CPU and memory | T12-4x, T12-6x (CPU 4× and 6× slower, V8 heap capped at 512 MB, phone landscape) |
| — | Safeguards | SG: damaged save with a backup; damaged save with no backup; engine unreachable; a game file missing while the engine loads |

### 3. Regression suites (after the fix)

| Suite | Result |
|---|---|
| `tests/population.mjs` | 25/25 PASS |
| `tests/life_core.mjs` | 50/50 PASS |
| `tests/phase2_core.mjs` | 31/31 PASS |
| `tests/perf_life.mjs` | 4/4 PASS |
| `tests/baseline_names.mjs` | 1,400 distinct names, 0 shared, 0 sex mismatches |
| `tests/scenarios.cjs` | **57/57 PASS**, run alone. Two earlier runs made while another browser suite ran at the same time on the 4-core container had timing failures: 54/57 (knockout scenario E: the punch landed late) and 56/57 (scenario E: memory on waking checked before the victim woke). The run alone passed with no change to the game or the test. |
| `tests/phase2.cjs desktop` | **61/61 PASS** (956 s) |
| `tests/phase2.cjs mobile` | **16/16 PASS** (210 s) |
| Legacy diagnostic browser scripts (17) | **17/17 clean**, one at a time (10 min cap each). 15 were clean in the batch run (exit 0, 0 page errors). `ui`: the batch run hit the 10 min cap in the landscape layout while two other browser suites shared the CPU (its one "error" line was the Node exception from that kill); run alone: 4 layouts, no overlaps, 0 errors. `money3`: stopped in the script itself, the same known script assumption as in Phase 2 (it clicks "Offer them product" without checking the button exists; the game hides it for anyone under 18 and for hustlers). A scratch copy that skips people without the option ran 3 times: 0 errors, 5/3/3 sales out of 12 people, the rest refused; one person drawn was 17 and had no offer, as required. Not a game regression. |

### 4. Published artifact (required test 10)

- **Live version 1796673153-086e** (and 1796671549-df56 before it): all 26 published files listed by the artifact service have the
  same sha256 as the repo at the publish commit (`cab8856`; `b05318a` for df56).
- **The same bytes, run through the startup suite:** fresh start T3/T2/T9 **PASS** and safeguards SG **PASS** (`VITA_ROOT` pointed at
  a copy of exactly the published files; df56 also PASS on its bytes).
- **The real artifact viewer (emulator) in this session:** the page starts (viewer `ready` mark). three.js cannot be fetched because this
  session's network refuses `cdn.jsdelivr.net`, and WebGL is off in the emulator. The startup guard shows "Could not load the 3D
  engine … cdn.jsdelivr.net is unreachable" with a working "Try again" button instead of a frozen bar.
  - On df56 this check also found VITA-BUG-0061 (the viewer's CSP blocks the guard's `fetch` probe). Fixed in 086e; re-checked: no CSP
    violation, same correct message.
- **NOT RUN here:** the published game loading all the way to the title inside the real viewer, and gameplay there. They need a network
  that reaches `cdn.jsdelivr.net` and a GPU (VITA-BUG-0060). This is a limit of this session, and it is not reported as passed.

### 5. Changes to test scripts (separate from game fixes)

- **New:** `tests/startup.cjs`. No existing test file or assertion was changed.
- **Added after the first publish (with VITA-BUG-0061):** SG checks that a missing game module (404) while the engine loads is reported as
  "Could not load the game files". The `wire` helper gained a `missing` option to answer 404 for one path.
- Corrections made to the new suite while building it, each found by a failing run:
  1. Movement check. Software GL runs at about 1 fps and the game clamps each frame's step, so 6 s of W moved the player 0.54 m (requirement was 1 m). Now the suite measures idle drift first, holds the input for 9 s, and requires ≥ 0.25 m and 5× the idle drift.
  2. Save comparison. The game keeps running after Continue, so the clock and continuously trained stats moved on by fractions (`t` 480.495 → 480.583). Now the clock may only move forward (< 2 game hours) and stats and skills may differ by < 0.05; every other field must be identical.
  3. Refresh during "city". Polling from inside the page cannot run while the city build blocks the main thread, so the stage was "not observed". Now a MutationObserver on the loading message reports each stage through a binding before the stage's work begins, and the reload fires while that stage runs.
  4. A helper loaded a bad URL and the file route threw, ending the run. The route now answers 404 instead.
  5. Old build save. Builds before Phase 2 had no save on close (that was VITA-BUG-0034), so the enriched old save wasn't written. The save step now also calls the game's own `Sim.save()`, as its 30 s autosave would.
- Investigated, not a defect: during T8, the landscape Continue run "moved" 2,135 m. Position logging showed the player walking forward through their own front door, then seamless interior entry switching to interior-local coordinates (0, 0). This is expected behaviour.

### 6. Game defects found by the new suite (fixed, then re-verified)

- A damaged save with no backup: the explanation went to a toast on the title screen, where the HUD is hidden, so the player saw nothing. It is now a panel above the title.
- Loading the backup save: the notice expired before the player saw it. It is now a panel after entering the world.
- Engine unreachable: the box said "VITA hit an error". The guard now checks whether the engine's host is reachable and names it.
- VITA-BUG-0061 (found by the viewer check, not the suite): in the artifact viewer the reachability check used `fetch`, which the viewer's
  CSP blocks, so a missing game file would have been blamed on the engine. The check now loads the engine as a module script. SG has
  a new check for this case.

### 7. Environment limits (stated, not hidden)

- Software rendering only (about 1–40 fps depending on the graphics setting). No real-GPU frame times.
- Touch is emulated (Playwright `hasTouch`/`isMobile`). No real phone, Safari or iOS memory limits.
- Memory pressure is emulated with a V8 heap cap of 512 MB. A real phone's whole-tab memory limit (GPU and canvas included) was not reproduced. The browser-RSS measurement in §1 is the evidence for that part.
- The artifact viewer in this session cannot reach `cdn.jsdelivr.net` and has WebGL off, so the published page cannot be opened here end to end (see §4).

---

## Earlier results

- **Phase 2 (1796620710-48f9):**
  - phase2 desktop 61/61, phone 16/16;
  - scenarios 57/57, phase2_core 31/31, life_core 50/50, population 25/25, perf 4/4;
  - legacy browser scripts 16 clean, plus money3 (a script assumption).
  - Details: `VITA_PROTOTYPE_AUDIT.md` P2.4.
  - **Gap found later:** no startup memory or throttled-CPU test existed, and VITA-BUG-0044 shipped.
- **Phase 1 (1796595803-6cfd):** scenarios 57/57, life_core 50/50, population 25/25, perf 4/4, legacy 17/17. Details: `VITA_PROTOTYPE_AUDIT.md` §5.
- **Before version control:** results not recorded [missing].
