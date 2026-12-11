# VITA — Testing and QA Record

Rules for this record:
- A skipped test is **NOT RUN**, never "passed".
- Changes to test scripts are listed separately from game fixes.
- Every browser result comes from headless Chromium with software GL (swiftshader) in a container. There is no real GPU and no real phone (see "Environment limits").

## Phase 4.1R — independent audit reconciliation (December 11, 2026; investigation only, no game change)

Game files under test: `4bacc22`. All results are automated (Node, or software-GL Chromium). **None is real-device evidence.**

**Reproduction scripts** (`tests/audit41r/`; exit 1 means the defect reproduced; the primary session reran every one):

| Script | Finding | Bug | Result |
|---|---|---|---|
| `p0_01_backup_load.mjs` | Codex P0-01 | 0137 | REPRODUCED |
| `p0_02_concurrent_windows.mjs` | P0-02 | 0138 | REPRODUCED (protocol level) |
| `p1_01_import_staging.mjs` | P1-01 | 0139 | REPRODUCED |
| `p1_09_scale.mjs` | P1-09 | 0150 | REPRODUCED at 10,000×1 and 2,600×16; NOT REPRODUCED at 2,600×1 |
| `p2_02_legacy_lives.mjs` | P2-02 | 0156 | REPRODUCED |
| `sim_p1_02.mjs` (uses copied `advance`/`lifeSkip`) | P1-02 | 0140 | REPRODUCED |
| `sim_p1_03.mjs` (uses copied `doShift` end) | P1-03 | 0141 | REPRODUCED |
| `sim_p1_05.mjs` | P1-05 | 0144 | REPRODUCED |
| `sim_p1_06.mjs` | P1-06 | 0145 | REPRODUCED |
| `sim_p1_07.mjs` | P1-07 | 0146–0148 | REPRODUCED |
| `sim_p1_08.mjs` | P1-08 | 0149 | REPRODUCED |
| `sim_p2_01.mjs` (hard-codes `LF.update(dt*k)`) | P2-01 | 0155 | REPRODUCED |
| `sim_p2_03.mjs` | P2-03 | 0157 | REPRODUCED |
| `sim_p2_04.mjs` | P2-04 | 0158 | REPRODUCED |
| `browser_p1_04_pause.cjs` (browser; log `browser_p1_04_pause-results.log`) | P1-04 | 0132; 0143 | REPRODUCED: jump at speed 0 through player input; skip under the menu hold through a test hook |

Four scripts exercise copies of `js/game.js` code. The independent review compared them with the source and found them faithful at `4bacc22`. They must be rewritten against the real code (R0) before they can serve as regression tests.

**Corrected pause checks (VITA-BUG-0152):**
- `tests/audit41r/kernel_corrected_probe.cjs` is a copy of `phase41_kernel.cjs` with `S.needs` captured as needs, and stats, injury and health added. It was run with `QA_ONLY=K1,K2,K3,K4`.
- Result: **56 passed, 0 failed, 10 NOT RUN** (log `tests/audit41r/kernel_corrected_K1-K4-results.log`).
- Needs and stats are frozen under the pause menu, speed 0, a minigame and K4a/K4b.
- Injury and health are NOT RUN in every case: they did not change in the unheld control frames either. A moving control is needed (R0).
- So the earlier "needs frozen" passes were measuring `S.stats`. Needs are now shown to freeze as well.

**Intermittent `phase41_save` failure:**
- The root cause is test over-specification: tab B committed again (rev 12 → 13, same sid, same money).
- Which trigger made it commit is not proven: the hidden-tab save or the 30 s autosave.

**K9 NOT RUN:** unverified. A controlled scene is planned in R2.

**Test-integrity findings, open:**
- 0152: the kernel suite labels `S.stats` as needs. Corrected by probe; the suite itself is not yet changed.
- 0153: `persist_core` exits 0 on NOT RUN, and its fixtures are outside the repo.
- 0154: the warrant outcome is never asserted.

## Phase 4.1B — simulation kernel (December 10, 2026; branch `claude/sweet-cray-zqn9ht` only, `develop` not updated, not published)

All runs are automated, in this container: headless Chromium with software GL (about 1 fps), or Node. **None of this is real-device acceptance.**

**Final game files: commit `4bacc22`** (no file under `js/` changed after it). Every browser result below ran on those files.

| Suite | Kind | Result |
|---|---|---|
| `tests/phase41_kernel.cjs` (new; qa-engineer, plus K3b, K4d, K6b and the K9 waits by the primary session) | software-GL browser | **71 passed, 0 failed, 1 NOT RUN**, K1–K10 all run, in one clean run (log `tests/phase41_kernel-results-41b.log`). NOT RUN: "K9 firing: chosen ×30 comes back after the reason clears". The shots drew a street shooter (`shooters: 1`, cap `combat`), so the reason never cleared and recovery after firing was **not measured** |
| `tests/kernel_core.mjs` (new) | Node | 6 passed, 0 failed (`Sim.addEvidence` is the only writer of `ev`) |
| `tests/phase41_save.cjs` | software-GL browser | Chain run: 52 passed, **1 failed** (twotabs byte-equality check; see test-script changes). twotabs rerun after the change: 6 passed, 0 failed (`tests/phase41_save-results-41b-twotabs.log`) |
| `tests/phase4_save.cjs` | software-GL browser | 23/23 PASS (`tests/phase4_save-results-41b.log`) |
| `tests/phase4_police.cjs` | software-GL browser | 10/10 PASS (`tests/phase4_police-results-41b.log`) |
| `tests/phase3.cjs` | software-GL browser | Chain run: **harness error** at line 127 (the player stayed knocked down for 180 s). After the test-script change: **27 passed, 0 failed**, the same as before 4.1B (`tests/phase3-results-41b.log`) |
| `tests/persist_core.mjs` | Node | 194 passed, 0 failed |
| population, life_core, phase2_core, phase3_core, phase4_family, phase4_world | Node | 25/0, 50/0, 31/0, 51/0, 38/0, 17/0 (unchanged) |

**The new kernel tests fail on the old behaviour:** on the baseline build `2f4ffcc`, K1–K10 mostly FAIL. K4c and K5a are NOT RUN there because the old build has no Pause API and no `simCalls`.

**Contaminated log (disclosed):** the first chain kernel log, `chain_phase41_kernel.log` (69 passed, 3 failed, 1 NOT RUN), interleaves two concurrent runs, because one of the primary session's stop commands did not take effect. It is not used as evidence. The clean run above replaces it.

**Defects found along the way and their outcome:**
- Independent review of 4.1B:
  - F1: Esc and close released the pause from sub-panels;
  - F2: the cap held while indoors on street state;
  - F3: police across the city capped the clock;
  - F4: minigame re-entry;
  - F6: street substeps;
  - a P3 in the evidence ledger.

  All were fixed in `de07453`.
- Re-review N1 (P2): the warrant knock was missed at ×30. Fixed in `4bacc22` and checked by K6b.
- Registered and open: VITA-BUG-0131 to 0136.

**Test-script changes (separate from game fixes; all reviewed by independent-technical-reviewer, which required one tightening, now applied; commit `1b40eb9`):**
1. `phase3.cjs`:
   - `_run` called `worldStep` and then `gunStep`. Since 4.1B, `worldStep` is the frame's own `simStep`, which already runs the gun loop, so every gun stepped twice. The extra call is removed.
   - A `walkWhenUp` timeout now records a FAIL instead of crashing the harness.
   - The comment on knockdown stepping is corrected.
2. `phase41_save.cjs` twotabs: "main still holds tab B's progress" compared raw bytes.
   - Tab B commits again when it is hidden (`visibilitychange` → `saveNow`). The rerun shows this: rev 12 → 13, same sid, same money 11,255.
   - The check now accepts identical bytes, or the same sid with the same or a later rev and tab B's money. Any write by tab A still fails it.
3. `phase41_kernel.cjs` K9 `recover`:
   - NOT RUN only when the cap's own reason is still live: combat with street shooters or a fight pose; a chase; a stop panel; the player down; drawn police responding to the player.
   - Anything else, including a stuck latch, is a FAIL.
   - Before measuring, the firing case clears the gun, any panel and the chase.
   - **Not verified:** who the remaining street shooter was after the shots, and whether the police response came from a witness or a report. This is an open question for 4.1C.
4. Earlier in 4.1B (`983cdca`), K9 "at home" waits for 3.5 s of simulation time before measuring, because the DEC-006 latch releases after 3 s.

No assertion was weakened.

**Performance** (`tests/perf_kernel.cjs`, software-GL Chromium, same machine; comparisons only, not device figures)

| Measure | Baseline `2f4ffcc` | 4.1A `3a788f3` | 4.1B `4bacc22` |
|---|---|---|---|
| `Sim.save` mean / max | 1.11 / 1.7 ms | 3.01 / 6.4 ms | 1.64 / 3.0 ms |
| Save size | 55,855 B | 56,143 B | 56,112 B |
| Parse + check p50 | 0.1 ms | 0.4 ms | 0.7 ms |
| `worldStep(.05)` mean / p95 / max | 2.34 / 19.7 / 36.6 ms | 2.22 / 13.6 / 43.8 ms | 0.76 / 1.5 / 1.9 ms |
| Frame (software GL) p50 | 1,317 ms | 1,683 ms | 1,483 ms |
| Heap over 30 save cycles | 9.5 → 9.5 MB | 9.5 → 9.5 MB | 9.5 → 9.5 MB |
| Startup ready | 2,742 ms | 3,539 ms | 3,918 ms |

Notes:
- `worldStep` is not like-for-like. Since 4.1B it is `simStep`, which also runs the player, the guns and the rules, and its street step is not split at dt ≤ .05. The lower p95 comes from removing the old per-call substeps.
- Startup and frame times on software GL vary by about ±30% between runs, so no regression is claimed or excluded.
- Nothing was measured on a phone.

**Not covered:**
- recovery of ×30 after the player fires;
- real-device play at ×6/×30;
- a long session with the invariant sampler on (`vita_debug_inv=1`);
- `updateSeam` driven through `worldStep` (VITA-BUG-0133);
- **real-device acceptance** (Christian).

## Phase 4.1A — persistence foundation (December 10, 2026; branch `claude/sweet-cray-zqn9ht` only, `develop` not updated, not published)

All runs are automated, in this container: headless Chromium with software GL (about 1 fps), or Node with a fake `localStorage`. **Neither is real-device acceptance.**

**Final code: commit `3a788f3`**

| Suite | Kind | Result |
|---|---|---|
| `tests/persist_core.mjs` (new; qa-engineer, plus section R by the primary session) | Node; fault injection; real saves of the live build e584 and of a2bd213 | **191 passed, 0 failed**. Section M ran (no NOT RUN printed) |
| `tests/phase41_save.cjs` (new; qa-engineer) | software-GL browser; the mobile step is simulated mobile (390×844, touch) | **53 passed, 0 failed, NOT RUN none**: roundtrip, failexit, twotabs, import, inside, newer, mobile. Log: `tests/phase41_save-results-41a-3a788f3.log` |
| `tests/phase4_save.cjs` (existing) | software-GL browser | **24 PASS, 0 FAIL** (23 numbered checks plus "no page errors"). Log: `tests/phase4_save-results-41a-3a788f3.log` |
| population, life_core, phase2_core, phase3_core, phase4_family, phase4_world | Node | 25/0, 50/0, 31/0, 51/0, 38/0, 17/0, the same as the baseline |

**Failures found along the way, and their outcome:**
- QA found four P3 defects. All were fixed in `2385898`.
- The independent review found:
  - F1, a P1 (Continue could let an unpreserved save be overwritten);
  - four lesser findings, F2–F5.
  All were fixed in `accc7a5`.
- The re-review found:
  - N1, a P2: the fix for F2 deleted saves automatically. That fix was withdrawn, and the underlying UX issue is VITA-BUG-0130;
  - N2–N4, all P3.
  All were fixed in `3a788f3`.
- The regression tests R1–R7 fail on the code before each fix. On the old code, saving succeeds where it must be refused.

**Test-script changes (separate from game fixes):**
- `persist_core.mjs` and `phase41_save.cjs` are new; qa-engineer's corrections to them are listed in its report.
- `perf_kernel.cjs` is new: a performance probe.
- Section R was added to `persist_core.mjs`.
- No assertion was weakened.

**Performance** (`tests/perf_kernel.cjs`, software-GL Chromium; baseline `2f4ffcc` vs `3a788f3`)

| Measure | Baseline | 4.1A |
|---|---|---|
| `Sim.save` mean | 1.11 ms | 3.01 ms |
| `Sim.save` max | 1.7 ms | 6.4 ms |
| Save size | 55,855 B | 56,143 B |
| Parse + check p50 | 0.1 ms | 0.4 ms |
| Heap over 30 saves | 9.5 → 9.5 MB | 9.5 → 9.5 MB (flat) |
| worldStep mean | 2.34 ms | 2.22 ms (noise) |

The save cost increase is recorded as VITA-BUG-0127. It has not been measured on a phone.

**Not covered:**
- Safari/iOS storage behaviour;
- real quota exhaustion;
- `navigator.storage.persist` outcomes;
- bfcache restore;
- a stale window in the background;
- the real-device VITA1 fixture (not supplied);
- **real-device acceptance** (Christian).

## Latest: Phase 4 — living world, immersion and simulation integrity (December 8–9, 2026)

All runs: this 4-core container, headless Chromium with software GL (about 1 fps), one heavy browser suite at a time. **Automated
results only: none of this is real-device acceptance.** Logs are in the session scratchpad; the figures below are copied from them.

### 1. New suites (Phase 4)

| Suite | Result | What it covers |
|---|---|---|
| `tests/phase4_save.cjs` (browser) | **23/23 PASS** (run 3, 1,522 s; final files, 1,717 s) | new game saved at once (schema 3); Esc pause: time and player stop, menu shows name/date/last save/status; Resume; Save game; Save to a slot; abrupt tab close → reopen → Continue (money, time, place identical); Save and exit → title, Continue on, "you can close this page"; damaged save → newest backup loads and says so, damaged copy kept; Phase 3-format save loads with the migration recorded; New life asks first and keeps the old life; Load game lists both; loading the earlier life; Export code; empty browser explains why Continue is off; import into an empty browser plays the same life; storage blocked is explained; cleared saves are named; no page errors |
| `tests/phase4_police.cjs` (browser) | **10/10 PASS** (run 4, 244 s; final files, 254 s) | A walking officer facing the assault, 7 m, day; B back turned, 6 m (the VITA-BUG-0078 case) and their statement says "saw, turned"; C night, 7 m; D 45 m with back turned does **not** know; E patrol-car driver sees it → brakes, lights → gets out and leads, seat empty (VITA-BUG-0079); F the officer is knocked out → chase ends, car stays stopped → reclaimed by a colleague out of sight, lights off (VITA-BUG-0073); no page errors |
| `tests/phase4_family.mjs` (headless) | **38/38 PASS** | households from character creation; the Read preview undone exactly; partner + two kids at 41; no kids at 24; nobody placed when "on your own"; save/load; older saves never given invented relatives; a partner made in play kept and given the two-sided record; dating → moving in → engaged → married, saved |
| `tests/phase4_world.mjs` (headless) | **17/17 PASS** | conversations (diminishing returns, cap, repeated joke, new day, memories kept, one memory per day of chat, small talk varies); staffing (one local hire, same person later, only a shop's own people); gang affiliations saved and restored exactly; older save keeps generated membership |
| `tests/phase4_visual.cjs` (browser, screenshots) | **8/8 PASS** (361 s; final files, 377 s) | water from a shore; a house interior with bedroom, bathroom and second bedroom behind 7 inner walls; a project flat stays one room; a shop door; four people for clothing; Drift: car drives to you, waits 5 m away, you get in, dropped 15 m from the destination door on foot, fare charged |
| `tests/phase4_visual2.cjs` (browser, screenshots) | **5/5 PASS** (209 s) | two house fronts and an apartment front (door against facade windows); three people close up for clothing |
| `tests/phase4_e2e.cjs` (browser, end-to-end §18) | Final files, run 2: **27/28 PASS, 2 NOT RUN** (961 s). The one FAIL is I's "everything else within 25%" (non-body geometry 921 → 1,323): diagnosed as the city's own geometry uploaded as it is first drawn, no orphans (§3). Run 1 on the final files: 26/28, the same I FAIL plus A's Save-and-exit check, which looked for the title 3 s after a page reload that takes 7–15 s here (test fixed, §2; the save itself matched). Earlier runs: 19/25 (run 3), 26/27 (run 4), 27/28 (run 5) | A ordinary working day (sleep through the bed menu, shower, Drift to work, a shift paid, a meal bought, small talk, home, sleep, Save and exit → reopen → Continue); B follow one NPC with a home and a job to their destination, and their schedule puts them home at 3 AM; C barbershop: the staff have this shop as their recorded workplace, a paid haircut, the same person on re-entry, closed at 3 AM; D Drift driver assigned and released, $3 no-show fee; E a paid class with questions, marks and XP, saved; F the person you talked to remembers you after reopening, ten compliments worth far less than ten times one; H no two pedestrians within 0.35 m; I six moves across town: caches within their caps, everything else within 25%, population within caps, no page errors |
| `tests/phase4_leak.cjs` (browser, before/after) | before **FAIL**, after **PASS**; on the final files: run 1 **FAIL** (+144 geometries), run 2 **PASS** (+56) — see §3 | the same route out and back three times; GPU geometry and textures (VITA-BUG-0094; table in §3) |
| `tests/phase4_leakdiag.cjs` (browser, diagnostic, no verdict) | 6 laps on one route: geometries nothing can reach **0–19, not growing**; 12 moves into new streets (scenario I's route): **0–4**, not growing, while the total rose 809 → 1,245 (all of it still in the scene) | tracks every geometry uploaded after boot and where it was last seen; separates orphans (a leak) from geometry still in the scene |
| `tests/phase4_leak2.cjs` (browser, before/after) | before **FAIL**, after **PASS** | the doors of 40 different open shops; how many walk-in rooms are cached, and GPU memory (VITA-BUG-0095; table in §3) |

**Screenshots inspected** (by looking at each image, not by a pixel test):
- water: rippled, reflective surface, reads as water;
- house interior: walled bedroom and bathroom with doorways;
- doors on a shop, two houses and an apartment: each door has its own surround, and no window crosses it;
- Drift: the car on a real street while riding, and the drop-off on foot beside the car with the fare notice.
- **Clothing: inconclusive.** Tops, trousers and skirts read as separate garments at street distance, but at this resolution the close-up
  cannot confirm the "leotard" complaint is gone. VITA-BUG-0092 stays Fixed — Unverified visually.
- The "car waiting at the curb" picture did not show the car (out of frame). The 5 m distance is measured, not seen.

### 2. Test-script changes (separate from game fixes)
- `phase4_police.cjs`:
  - **victims:** people who don't square up are used as victims. In run 1 a square-up opened the brawl minigame, which waits for input and
    swallowed later punches;
  - **waiting:** each punch waits until the player is free. At about 1 fps the previous punch animation was still playing, and the game
    ignores Q while it plays;
  - **officers and patrol cars:** each patrol car's driver is left free for scene E, and the patrol-car search is longer and logs what it
    saw;
  - the player's own injury is held at 0, so an arrest can't skip hours (as before).
- `phase4_save.cjs`:
  - player position is read with `player()`, not as a property (run 1);
  - the "cleared saves" check closes the game before clearing storage, because the game saves on close (run 1);
  - page loads have a 4-minute limit, like the title wait (run 2 timed out at 30 s on a page load after 20 passes).
- `life_core.mjs`: the hand-made state now has a name. Phase 4's save check rightly refuses to write a character with no name, and the old
  fixture had none. This is the only change to an existing pre-Phase-4 test.
- `phase4_e2e.cjs` (new this session; changes between its runs):
  - before run 3 (earlier runs): the shift check clicks "Ask about work / clock in" before "Work it straight"; save/continue compares the clock within one
    minute (the clock moves between save and read); F raises affection first (a stranger's compliment is rightly negative); socialise
    falls back to a walker outside when the diner is empty; the barber lot type is `'barber'`;
  - run 3 (19/25): C read the wrong staff field (`people[].role` instead of `interior.staff`); B looked for walkers while the player was
    still inside the home (none are drawn then), so it now steps outside first; the ride wait went from 2 to 6 minutes of real time and
    logs the ride state if it runs out; E compared skill *levels*, but one class adds XP and the level rises only when enough has built up,
    so it now compares the course skill's XP and level;
  - run 4 (26/27): check I ("nothing grows beyond 25% across town") failed on textures, 162 → 236. Investigated: the growth is storefront
    name textures filling their LRU cache, which is capped at 240 by design (VITA-BUG-0044), plus the bone textures of the extra people in a
    busier street. The repeated-route probe shows no leak. I now checks each part against its own limit: sign textures within the cap,
    bodies counted separately, and everything else within 25%. This is stricter for real leaks; the run-4 failure stays on record here;
  - run 6 (on the final build) stopped with an exception after the shift: the character's random job was a night shift (20:00 to 2 AM), the
    nearest diner was closed, the player never got inside, and the test called the `order` action with no room (the game only offers it inside
    an open venue). A now picks the nearest *open* diner, waiting until 8 AM if none is, and records a failure instead of crashing if it still
    can't get in; the bedtime check counts one night from the day the player went to bed (it assumed a day shift);
  - simplification, stated: A sets the clock to 36 minutes before the shift before calling the car (the clock goes back from 7:00 to 6:24
    on the same day) so the ride and the shift fit the run.
- `startup.cjs` SG (written for the Phase 3 save layout):
  - "player told the backup was used" accepts Phase 4's wording ("…so the newest backup was loaded") as well as the old one, and now prints
    the line it found;
  - "damaged save, no backup" also removes the rolling generations (`vita_gen_0..2`), so the "no backup" setup is real again. In the full
    run the game found a generation, loaded it and said so, which is the intended Phase 4 behaviour.
- `phase4_leak2.cjs` (new) went through three designs before its result was used, all recorded:
  - v1, one pass past 24 shops, GPU growth from door 8 to 24: before +163 geometries / +47 textures, after +73 / +14. It failed after the fix
    too, because new streets streaming in for the first time count as well;
  - v2, the same 24 doors twice, growth over the second pass: the **old build passed** (+35 / +9). The leak is one room per *different* shop,
    so revisiting the same doors can't show it, and v2 was dropped;
  - v3 (kept), 40 different shops, asserts the room count through a diagnostic hook (`__vita.interiorCount`, added to the game for this and for
    the Diagnostics view) and reports GPU totals for the comparison.
- `phase4_leakdiag.cjs` (new, diagnostic only, after `phase4_leak.cjs` failed once on the final files): the same route for 6 laps. It hooks the
  renderer's registration of each geometry (its `dispose` listener), records where in the scene each one was last seen, and reports how many
  are no longer reachable from the scene, the current room or the open walk-in room. It has no pass/fail; `phase4_leak.cjs` was not changed.
- `phase4_e2e.cjs` A (final-files run 1): Save and exit saves and then reloads the page, so the title only comes back after a full boot. The
  check looked 3 s after the click; on this machine the boot then took longer (title back after 7.6 s in run 2). It now waits for the title,
  up to 60 s, and logs how long it took. The assertion (title shown, Continue enabled, same name, money, time and job record) is unchanged.
- `phase4_leakdiag.cjs` `MODE=across`: scenario I's route (always new streets) for 12 steps, to diagnose I's failure.
- `boot.cjs`: `VITA_ROOT` can serve another copy of the game (used for the before/after leak probe). Default unchanged.
- Runs before the fixes: police 3/7 (run 1), 4/8 (run 2), 8/10 (run 3: the driving-officer bug, fixed in the game, VITA-BUG-0079);
  save 21/23 (run 1), 20 then a page-load timeout (run 2).

### 3. Performance (before vs after Phase 4)
Measured back to back in the same container (a browser suite was running at the same time for both, so the noise is shared):

| Measure | Before (checkpoint-pre-phase4) | After |
|---|---|---|
| `perf_life.mjs` cross-city route | 10.1 / 9.1 ms | 9.6 / 11.8 ms |
| `LF.update` per frame (40 incidents) | 31 / 31 µs | 35 / 43 µs |
| perception, one event, 60 observers | 0.34 / 0.30 ms | 0.33 / 0.38 ms |
| life state JSON | 268 KB | 267–269 KB |
| one `Sim.save()` (2,600 people, 300 with history) | 0.6 ms, 96 KB | 1.1–1.2 ms (checked and read back), 109 KB (+ gang list) |

The new per-frame work is `walkers.separate()` (spatial hash over the walkers on screen, at most a few hundred pair checks). The water uses one
shared 256 px canvas texture; door surrounds are one instanced mesh; no per-NPC textures were added.

**GPU memory over a repeated route (`tests/phase4_leak.cjs`, VITA-BUG-0094).** The player walks the same 600 m of street out and back three
times. `renderer.info.memory` after each leg (the "bodies" figure is the geometry the NPCs in the world use at that moment):

| Build | Geometries, back at the start: lap 1 / 2 / 3 | Textures: lap 1 / 2 / 3 | Growth lap 1 → lap 3 |
|---|---|---|---|
| Before (commit `fae7bd1`, served with `VITA_ROOT`) | 1,574 / 1,913 / 2,216 (bodies 102 / 125 / 129) | 228 / 284 / 332 | **+642 geometries, +104 textures: FAIL** |
| After (`2fe6f71`) | 1,079 / 1,167 / 1,178 (bodies 150 / 136 / 140) | 157 / 156 / 158 | +99 geometries, +1 texture: **PASS** |
| Final files, run 1 (game files of `99ff497`, another start point) | 1,118 / 1,169 / 1,262 (bodies 146 / 124 / 122) | 200 / 204 / 209 | **+144 geometries, +9 textures: FAIL** |
| Final files, run 2 (game files of `99ff497`, another start point) | 1,161 / 1,173 / 1,217 (bodies 124 / 122 / 143) | 167 / 170 / 168 | +56 geometries, +1 texture: **PASS** |

In the `2fe6f71` run, the remaining geometry growth came from the world (buildings and signs built the first time a street is seen). It levels off:
non-body geometry +102, then +7. The screenshot after the fixed run shows a body built after many disposals, drawn correctly with clothes
and skin, so the shared buffers survive. 0 page errors in both runs.

**The run-1 failure.** The route starts wherever the new game puts the player, so each run walks a different street. Run 1's street was
busier (18 people at the far end, against 3 in the first "after" run), and `renderer.info.memory` counts a geometry the first time it is
drawn, so world geometry seen for the first time on a later lap also counts as growth. To tell that apart from a leak,
`phase4_leakdiag.cjs` (§2) walked 6 laps on its own route: geometries no longer reachable from anything stayed at 0–19 (one set of a
person's body parts that leaves and comes back with them, never accumulating), and the total went 1,132 → 1,143 from lap 1 to lap 6.
**No orphaned geometry was found.** Run 1's own route could not be replayed (the start is not logged), so its +144 is not proven to be
first-drawn world geometry; it is recorded as a failure, with this diagnosis. Run 2 passed. The screenshot after run 2 (a body built after
many disposals) shows people drawn correctly.

**Scenario I of `phase4_e2e.cjs` on the final files.** "Everything else stays within 25% + 40" failed: non-body geometry 808 → 1,225
(limit 1,050); textures other than signs and bones fell (81 → 56). Run 5 (before 0095) was 1,032 → 1,338, 8 over. Scenario I walks
into new streets at every step, and the renderer counts a geometry the first time it is drawn. `phase4_leakdiag.cjs MODE=across`
walked the same kind of route for 12 steps: the total rose 809 → 1,245, and every one of those geometries was still in the scene;
only 0–4 were unreachable at any step, one or two meshes of a car group at a time (consistent with the per-type car shapes kept in a cache),
and they did not accumulate. **No orphaned geometry; the growth is the city's own geometry being uploaded as it is first seen.** It is
bounded by the size of the city, and Phase 4 did not change it. The check is recorded as FAIL. Its assertion was not changed after the
fact; replacing it with the reachability measure is proposed in ROADMAP (test improvement).

**Walk-in rooms (`tests/phase4_leak2.cjs` v3, VITA-BUG-0095).** The player passes the doors of 40 different open shops, without entering:

| Build | Rooms cached after 8 / 16 / 24 / 32 / 40 doors | All geometries / textures, door 16 → 40 | Result |
|---|---|---|---|
| Before (commit `56f1972`, includes the 0094 fix) | not measurable (no hook); one room was kept per shop | 1,602 → 1,834 (**+232**) / 253 → 357 (**+104**) | **FAIL** |
| After (`99ff497`) | 6 / 6 / 6 / 6 / 6 walk-in, 0 loaded | 1,408 → 1,426 (+18) / 206 → 233 (+27, storefront names streaming in; other textures 66–71) | **PASS** |

### 4. Regression suites (on the final game files, after VITA-BUG-0094 and 0095; one browser suite at a time)

| Suite | Result |
|---|---|
| `tests/life_core.mjs` | **50/50 PASS** (fixture name added, §2) |
| `tests/population.mjs` | **25/25 PASS** |
| `tests/phase2_core.mjs` | **31/31 PASS** |
| `tests/phase3_core.mjs` | **51/51 PASS** |
| `tests/scenarios.cjs` | **57/57 PASS** (392 s). An earlier run on a pre-0094 build was 43/47: B could not find a patrol car (the search is random; 8/8 found in a probe of both builds) and E's punch did not land with the cause not captured. A diagnostic was added (§2) and every run since passed; classified as intermittent, E's cause unconfirmed |
| `tests/phase3.cjs` | **27/27 PASS** (376 s) |
| `tests/phase2.cjs desktop` | **61/61 PASS** (1,272 s) |
| `tests/phase2.cjs mobile` | **16/16 PASS** (199 s) |
| `tests/startup.cjs` (11 scenarios; the old-save scenario used a save written by the **live build 1796700742-0656**) | **11/11 PASS** on the final files. The session's machine restarted every 30–40 minutes, so the hour-long suite was run in four parts (fresh/existing/refresh/launches; oldsave/portrait; landscape/constrained; safeguards), each a real start of the game. An earlier full run (before 0095) was 10/11: SG failed on two checks written for the Phase 3 save layout (§2), fixed in the test, not the game |

**Startup timings, before vs after on the same machine.** The machine changed during the session, so the comparison was redone with both builds
back to back on the final host (`startup.cjs` with `VITA_ROOT` pointing at the live build 1796700742-0656's files):

| Case | Live build 1796700742-0656 | This build | Difference |
|---|---|---|---|
| Desktop: title / ready / heap | 12.7 s / 3,917 ms / 308 MB | 13.1 s / 3,845 ms / 323 MB | within noise; every loading stage within about 100 ms |
| CPU 4× slower: title / ready / longest task (two pairs) | 22.3 and 23.1 s / 12,796 and 12,627 ms / 6,003 and 5,765 ms | 22.4 and 23.9 s / 12,882 and 13,115 ms / 6,030 and 6,107 ms | within noise (+0.1 to +0.8 s) |
| CPU 6× slower: title / ready / longest task (two pairs) | 28.5 and 28.4 s / 18,757 and 18,844 ms / 8,302 and 8,604 ms | 34.1 and 30.4 s / 22,741 and 19,765 ms / 10,959 and 9,149 ms | **slower in both pairs**: title +5.6 and +2.0 s, longest task +2.7 and +0.5 s |

The earlier host (build with 0094 only, against the Phase 3 record) showed the same shape: equal or faster everywhere except at 6×
(title 23.7 vs 23.1 s, longest task 7,537 vs 6,104 ms). The 6× case is slower in every comparison, so it is recorded as **VITA-BUG-0096**
(P3, Open): not investigated in this session, and the stage timings at normal speed do not show where the time goes. Every 6× run still
reached the title, entered the world and passed its checks. Heap after entering the world 308–352 MB (both builds).

## Earlier: Phase 3 — NPC intelligence, character coherence, combat state (December 7–8, 2026)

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
