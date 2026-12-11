# VITA — Changelog (patch history)

Newest first. Each entry separates **attempted**, **implemented**, **verified** and **unresolved** work.
"Artifact version" is the claude.ai artifact version id of the published build. Rollback checkpoints are commits; checkpoint tags
are local (`git tag -l`) because this environment's git proxy refused tag pushes (HTTP 403). The tag-to-commit map is listed under each entry.

---

## Phase 4.1R — independent audit reconciliation — December 11, 2026 (no game change; not published)
- **Live build:** unchanged, **1796782298-e584**. `main` and `develop` are unchanged. Game files are still `4bacc22`.
- **Attempted:** reconcile every Codex finding against `4bacc22`, reproduce, evaluate the architecture, and plan. Implementation was not authorized.
- **Commits** on `claude/sweet-cray-zqn9ht`:

  | Commit | What |
  |---|---|
  | `9c11a9f` | pause probe |
  | `a3e2926` | persistence reproductions |
  | `616eb12` | simulation reproductions (labelled work in progress when committed; verified afterwards, unchanged) |
  | `0bcb5a0` | bug registry |
  | `da3e83a` | report draft, 0165 |
  | `bcb79dc` | decisions and stale statuses |
  | this commit | review corrections, results, logs |

- **Verified:** see TEST_RESULTS.md "Phase 4.1R". The report is `AUDIT_RECONCILIATION_4_1R.md`; it was independently reviewed, and the corrections are applied.
- **Unresolved:** every reproduced defect stays open (P0: 0137, and 0138, which is provisional). Decisions are listed in the report, section 16.
- **Rollback:** not needed (records and tests only).

---

## Phase 4.1B — simulation kernel, and DEC-007 save hierarchy — December 10, 2026 (branch `claude/sweet-cray-zqn9ht` only; `develop` and `main` not updated; no new build, not published)
- **Live build:** unchanged, **1796782298-e584**. `main` is unchanged.
- **Commits** on `claude/sweet-cray-zqn9ht`:

  | Commit | What |
  |---|---|
  | `96d25c7` | Christian's decisions recorded (DEC-006 rules, DEC-007) |
  | `ed60213` | DEC-007 save hierarchy core (`saves.js`) |
  | `4068a0e` | work-in-progress checkpoint of the kernel |
  | `5457ecd` | 4.1B kernel: pause holds, `simStep`, `later()`, `Sim.addEvidence`, invariants, `speedCap` |
  | `7ebbf2f`, `2be0e9b` | QA kernel tests |
  | `a725d4d` | DEC-007 UI: keep-full prompt, storage line, lives count |
  | `de07453` | review fixes F1, F2, F3, F4, F6 |
  | `69809ec`, `b2b633f` | bug registry (0131–0136) |
  | `4bacc22` | re-review N1 (warrant knock at ×30) — **final game files** |
  | `f8547cf` | ARCHITECTURE section 10, ROADMAP |
  | `983cdca`, `1b40eb9` | test-script changes |
  | `03853c8` | concept coverage |
  | this commit | results and records |

- **Implemented:**
  - Named pause holds (menu, minigame, skip, user, test).
  - One `simStep` for the frame loop and `worldStep`.
  - The street runs at ×1 at every speed; the clock and the far tier are scaled.
  - Drawn units step at street dt.
  - Simulation-time timers (`later()`).
  - `Sim.addEvidence` is the only writer of case evidence.
  - Invariant framework (`js/invariants.js`; debug sampler only).
  - Automatic ×1 (`speedCap`) with the HUD tag, per DEC-006.
  - The phone and map do not pause.
  - DEC-007: kept progress for the same life (10 per life), Earlier Lives counted by distinct lives (6), a storage-used line, and nothing protected is deleted automatically.
- **Bugs:**
  - 0097, 0098, 0102 and 0123 are implemented and automatically verified (TEST_RESULTS.md "Phase 4.1B"). They are not accepted on a device.
  - 0101: first step only (evidence ownership).
  - 0130: core implemented and automatically verified; the storage-management screen is Deferred.
  - 0099 and 0100 are not started: they were dependencies only, now 4.1C.
  - New bugs 0131–0136 are registered.
- **Verified:** kernel suite 71/0 with 1 NOT RUN. Regression suites pass after three reviewed test-script changes.
- **Unresolved:**
  - VITA-BUG-0131 to 0136, and 0121, 0122, 0124 to 0129;
  - ×30 recovery after firing is not measured;
  - real-device acceptance.
- **Rollback:**
  - Revert 4.1B with `git revert` of `4bacc22`, `de07453`, `a725d4d` and `5457ecd`, or restore `js/` from `3a788f3`, the 4.1A gate.
  - Restoring `js/` from `2f4ffcc` removes all of Phase 4.1.
  - Saves written by 4.1B use schema 3 with additive fields and load in the live build. The saves tests confirm that for 4.1A records; the format did not change in 4.1B apart from `S.lifeId`, which is additive.

---

## Phase 4.1A — persistence foundation — December 10, 2026 (branch `claude/sweet-cray-zqn9ht` only; `develop` and `main` not updated; no new build, not published)
- **Live build:** unchanged, **1796782298-e584**. `main` is unchanged.
- **Commits** on `claude/sweet-cray-zqn9ht` (pushed; not merged into `develop`):

  | Commit | What |
  |---|---|
  | `23d9621` | perf probe |
  | `ccbbec3` | 4.1A implementation and DEC-005 |
  | `b87ae8d` | baseline results and QA tests (work in progress) |
  | `2385898` | QA fixes |
  | `accc7a5` | review fixes and tests |
  | `5d89fea` | bug registry and DEC-006 |
  | `3a788f3` | re-review fixes |
  | `6de825d` | gate evidence |

- **Implemented:**
  - revisioned compare-and-swap commits, with read-back;
  - PREV is always the previous save, and rolling generations are kept;
  - quota eviction is limited to redundant generations, with undo;
  - archives are capped at 6;
  - staged import with a trial start, plus file import and export;
  - `guardedExit` on every exit path;
  - stale-window detection;
  - newer-schema refusal;
  - protection of a save that could not be set aside;
  - number repair before saving;
  - diagnostics.
- **Schema:** stays 3. The new fields `rev`, `sid` and `S.lifeId` are additive. The live build reads the new records (tested).
- **Bugs:**
  - 0103–0108 are Fixed — Verified (automated).
  - 0076, 0109 and 0110 are **not confirmed fixed**; they need real-device acceptance or the user's steps.
  - New bugs 0120–0130 are registered.
- **Verified:** see TEST_RESULTS.md, "Phase 4.1A".
- **Unresolved:** VITA-BUG-0124 to 0130, including 0130, which needs Christian's decision.
- **Rollback:** `git revert` of the 4.1A commits, or restore `js/` from `2f4ffcc`. Saves written by 4.1A load in the live build.

---

## Records and configuration only — December 10, 2026 (no new build)
- **Live build:** unchanged, **1796782298-e584**. `main` is unchanged; `develop` only.
- **Commits:**
  - `f1c316c`: CLAUDE.md engineering standards and eight project agents;
  - the records commit that adds this entry: findings, `CONCEPT_COVERAGE.md`, `DECISIONS.md`, agent enforcement, session-start instructions.
- **Game code:** not changed. **Tests:** not changed, not run.
- **Bugs registered:** VITA-BUG-0097 to 0119. P0: 0103, 0104, 0105, 0106. None fixed.
- **Rollback checkpoint:** not needed; no publish.

---

## 1796782298-e584 — Phase 4: saves you can trust, police who act on what they see, households, a living street, services played through
- **Date:** December 9, 2026, 02:11 UTC
- **Commits on `develop`:**
  - game changes: `73d5953`, `8a9c763`, `7a05db8`, `2fe6f71`, `99ff497`;
  - test scripts only: `cb08345`, `77e06a5`, `f6d946e`, `fae7bd1`, `56f1972`, `8bbf7f2`, `318ff85`, `c4baa52`, `6341c5d`;
  - records: `bac15f9`, `df214d5`, and the records commit that adds this entry.
  - Correction: the message of `8a9c763` names VITA-BUG-0078. The bug that commit fixes, dispatch taking the officer's own patrol car, is
    **VITA-BUG-0079**. 0078 (an officer who only heard the fight) was fixed in `73d5953`. History is not rewritten; the mapping is recorded here.
- **Rollback checkpoint:** the live build before this one, `c887415` (local tag `checkpoint-v1796700742-0656`); local tag `checkpoint-pre-phase4` =
  `a640bae` (records only, same game files as `c887415`).
- **Checkpoint of this build:** commit `6c72294`, local tag `checkpoint-v1796782298-e584` (the published game files are those of `99ff497`).
- **Before this:** the user played 1796700742-0656 on a real device and reported the 15 observations in the Phase 4 brief. No pass/fail
  result for the Phase 3 manual checklist was reported: [missing].
- **Fixed (reported by the user):** VITA-BUG-0076 (code side only, In Progress), 0077, 0078, 0079, 0081, 0083 to 0093. See KNOWN_ISSUES.md (Phase 4).
- **Fixed (found while investigating):** VITA-BUG-0080 (stale seat record); 0082 (gang affiliations regenerated at load); **0094** (NPC bodies
  kept their geometry and bone texture on the GPU after leaving the world) and **0095** (walk-in rooms cached forever, loaded rooms dropped
  without being freed); both found by the extended-session scenario.
- **Also resolved:** VITA-BUG-0073 (open since Phase 3). **Reopened and resolved again:** VITA-BUG-0025 (new root causes 0078, 0079).
- **Left open:** VITA-BUG-0076 real-device cause; VITA-BUG-0092 not confirmed by eye; VITA-BUG-0060 (real-device coverage); **VITA-BUG-0096** (new: startup at 6× CPU throttling slower than the live build by 0.6–5.6 s; desktop and 4× unchanged; cause not investigated). Found after publishing, by the same-host timing comparison; not critical (every 6× run passes its startup checks).
- **Implemented:**
  - `js/saves.js` (checked saves, rolling generations, slots, archives, metadata, export and import) and a pause menu with diagnostics;
  - perception for officers who heard a fight and turned; dispatch leaves an engaged patrol car alone;
  - households from character creation, the two-sided partner and kin record, moving in, engagement and marriage;
  - persistent gang affiliations and staffing, pedestrian separation, schedule-driven walker destinations;
  - Drift rides driven by a real driver; conversations with diminishing returns and memory; college courses with questions and marks;
  - rooms in homes, door surrounds, water surface, clothing drape;
  - body disposal when an NPC leaves the world; bounded interior caches that free the rooms they drop.
  - Details: ARCHITECTURE.md §9.
- **Not built (stated):** off-screen simulation levels beyond near/far; family routines beyond being at home on schedule; services beyond
  barber, diner, college and Drift (ARCHITECTURE §9.9, ROADMAP "Phase 4 follow-ups").
- **Tests (new, separate from game fixes):** `phase4_save.cjs` 23/23, `phase4_police.cjs` 10/10, `phase4_family.mjs` 38/38,
  `phase4_world.mjs` 17/17, `phase4_visual.cjs` 8/8, `phase4_visual2.cjs` 5/5, `phase4_e2e.cjs` 27/28 with 2 NOT RUN (the one FAIL is scenario I's whole-geometry check, diagnosed as first-drawn city geometry with no orphans; TEST_RESULTS §3), `phase4_leak.cjs` and
  `phase4_leak2.cjs` (each: before FAIL, after PASS; `phase4_leak.cjs` on the final files: run 1 FAIL +144 geometries on a busier route, run 2 PASS; the diagnostic `phase4_leakdiag.cjs` found no orphaned geometry over 6 laps; TEST_RESULTS §3). Test-script changes: TEST_RESULTS.md (Phase 4, §2).
- **Regressions:** TEST_RESULTS.md (Phase 4, §4).
- **Save compatibility:** saves from 1796700742-0656 load (startup suite, old-save scenario, with a save written by the live build). Nobody is
  regenerated or deleted; older saves are never given invented relatives; generated gang membership is kept the first time and saved from then on.
- **Published files:** `index.html`, `js/game.js`, `js/gangs.js`, `js/human.js`, `js/interiors.js`, `js/life.js`, `js/people.js`, `js/saves.js` (new), `js/sim.js`, `js/world.js` (patch publish over 1796700742-0656; the other 18 files unchanged). After publishing, every live file's sha256 was compared with the tested files: all match, and the game files at the checkpoint equal those of `99ff497`, the commit the final regression runs used.

---

## 1796700742-0656 — Phase 3: NPC combat state, officer recovery, faction-aware witnesses, character coherence
- **Date:** December 8, 2026, 03:32 UTC
- **Commits on `develop`:** `4d0f0c5` (game fixes and new tests), `e6e0e9f` (records and test diagnostics), `c887415` (legacy regression record; the published build). **Rollback checkpoint:** `cab8856` (live build before this one, local tag
  `checkpoint-v1796673153-086e`); local tag `checkpoint-pre-phase3` = `2675d3e` (records only, same game files as `cab8856`).
- **Checkpoint of this build:** commit `c887415`, local tag `checkpoint-v1796700742-0656`.
- **Before this:** the user's real-device acceptance of 1796673153-086e passed all 17 checks (recorded in DEVELOPMENT_LOG.md;
  VITA-BUG-0060 stays Open for desktop GPU, other devices and long sessions).
- **Fixed (reported by the user):**
  - VITA-BUG-0062 (P1): ghost gunfire from a knocked-out officer's spot;
  - VITA-BUG-0063 (P1): a knocked-out officer woke and walked away;
  - VITA-BUG-0064: gang witnesses ignored affiliation;
  - VITA-BUG-0065: incoherent gang careers.
- **Fixed (found while investigating):** VITA-BUG-0066 to 0072 and 0074 (see KNOWN_ISSUES.md).
- **Left open:** VITA-BUG-0073 (patrol car left stopped after its officer is downed).
- **Implemented:**
  - `combatOK` gate; controller release on every exit and an orphan sweep;
  - officer duty phases with an assessment on waking; perception-based attacker identification;
  - a faction layer on witness and victim decisions;
  - street gun items for some gang adults; memories that matter are kept;
  - `js/coherence.js` (validator, archetypes, save migration); recruitment through `mayJoin`.
  - Details: ARCHITECTURE.md §8.
- **Tests (new, separate from game fixes):** `tests/phase3_core.mjs` 51/51, `tests/phase3.cjs` 27/27 (every NPC shot audited).
  Test-script choices are listed in TEST_RESULTS.md (Phase 3, §3).
- **Regressions:** see TEST_RESULTS.md (Phase 3, §4).
- **Save compatibility:** old saves load; no one is regenerated or deleted; only conflicting job titles and roster jobs are corrected,
  and each change is listed in `S.migrated`.
- **Published files:** `index.html`, 21 files in `js/` (new: `js/coherence.js`), 5 `assets/*.js` = 27 files.

## 1796673153-086e — Startup guard: correct "engine" vs "game files" message in the artifact viewer (VITA-BUG-0061)
- **Date:** December 7, 2026, 19:52 UTC
- **Commit:** `cab8856` on `develop`. **Rollback checkpoint:** `b05318a`, local tag `checkpoint-v1796671549-df56`.
- **Checkpoint of this build:** commit `cab8856`, local tag `checkpoint-v1796673153-086e`.
- **Acceptance:** awaiting the user's real-device test. VITA-BUG-0060 remains Open.
- **Found by:** opening the published 1796671549-df56 files in the artifact viewer emulator (required test 10). The viewer's
  Content-Security-Policy `connect-src` does not list `cdn.jsdelivr.net` (its `script-src` does), so the guard's `fetch()` probe
  of the engine always failed there: any failed game file would have been reported as "Could not load the 3D engine".
- **Implemented:** `index.html` probes the engine with a `<script type="module">` (allowed by `script-src`) instead of `fetch()`.
  Normal startup does not touch this path; it only runs after a script failed to load.
- **Tests (separate from game fixes):** `tests/startup.cjs` SG gains one check: a game module missing (404) while the engine loads
  must show "Could not load the game files", not the engine message. The wire helper gains a `missing` option. No assertion weakened.
- **Verified:** SG 9/9 checks PASS; fresh start (T3/T2/T9) PASS on the exact published files; viewer emulator shows the engine box
  with "Try again" and no CSP violation; all 26 published files' sha256 equal commit `cab8856`.
- **Only `index.html` changed**; the other 25 files are byte-identical to 1796671549-df56.

## 1796671549-df56 — Startup crash fix and startup safeguards — VITA-BUG-0044 (P0)
- **Date:** December 7, 2026, 19:25 UTC
- **Branch / commit:** `develop`, commits `4917634` (fix, docs, tests) and `b05318a` (search description meta tag); published from `b05318a`.
- **Rollback checkpoint:** commit `a88039f`, local tag `checkpoint-v1796620710-48f9` (the live build before this fix)
- **Problem:** live version 1796620710-48f9 crashed or hung on the loading screen.
- **Root cause (evidence in TEST_RESULTS.md):** Phase 2's unique storefront names (7,979) produced one glow-blurred canvas texture per name at build time.
  - Distinct sign textures went from 72 to 7,979; canvas memory from 14 MB to 1,496 MB.
  - Browser RSS at the title went from 1.25 GB to 4.41 GB.
  - On a phone profile with 4× CPU throttling: time to title went from 19 s to 57 s, and the longest blocking task from 5.3 s to 23.4 s.
- **Implemented**
  - `js/world.js`: trade plates at build time plus `signStream()`: real names within 130 m, a time budget per tick, LRU cap of 240, evicted textures and canvases freed. All 7,979 names kept.
  - `index.html`: startup guard.
    - Real loading stages drive the progress bar.
    - Script and module load failures, uncaught errors and unhandled rejections during loading are shown with a cause and "Try again".
    - A watchdog reports a stalled stage (30 s for the engine, 90 s for other stages), with "Keep waiting".
    - It records long tasks and memory; `window.__vitaBoot.report()` returns them.
    - A duplicate copy of the guard does nothing.
  - `js/game.js`:
    - staged `boot()` with a duplicate-init guard;
    - dependency checks (three.js revision, WebGL context, storage);
    - optional parts degrade with recorded warnings;
    - a memory sampler (one sample a minute);
    - Continue and New Character are wrapped: a failure while entering the world shows a message, keeps the save and offers a reload;
    - one shared "NOW HIRING" texture (VITA-BUG-0047).
  - `js/sim.js`:
    - `checkSave()` validation;
    - missing citizen ids skipped instead of failing the whole load;
    - a rolling backup `vita_save_v2_prev`, written at most every 10 minutes;
    - an unreadable save kept in `vita_save_v2_unreadable`;
    - on a quota error the backup gives way to the main save;
    - messages to the player in plain words (VITA-BUG-0046).
  - `js/empire.js`: comment wording only (personal name removed before the public push).
- **Tests (separate from game fixes):** new `tests/startup.cjs`, covering the 12 required startup scenarios plus safeguards. No existing assertion was changed.
- **Verified:** see TEST_RESULTS.md, "Startup suite".
- **Unresolved:** real-device and real-GPU verification (VITA-BUG-0060). Far signs show their trade word until the camera is within about 130 m (VITA-BUG-0059, by design).

## 7b7b85a — GitHub synchronisation (no game change)
- **Date:** December 7, 2026
- GitHub `main` held one commit (`676ff86`, README "# vita"), unrelated to the local history. Merged with `--allow-unrelated-histories` on the branch `integration/github-sync`; no history rewritten. Pushed as `main` (fast-forward) and `develop`.

## 1796620710-48f9 — Phase 2: manual gameplay QA and system integration corrections
- **Commits:** `24a90ac` (code), `a88039f` (docs). **Checkpoint:** `a2bd213` / tag `checkpoint-v1796595803-6cfd`.
- **Implemented and verified:** VITA-BUG-0025 … 0043. Details: `VITA_PROTOTYPE_AUDIT.md` → "Phase 2".
- **Regression introduced:** VITA-BUG-0044 (the loading crash), caused by the VITA-BUG-0042 fix (unique names). The Phase 2 browser suites ran on a desktop-class container with plenty of memory and passed. No startup memory or phone-CPU test existed then; `tests/startup.cjs` now covers it.

## 1796595803-6cfd — Prototype systems audit and gameplay intelligence overhaul (Phase 1)
- **Commits:** `a0464d4` (character generation), `d2e1852` (life.js shared systems), `a2bd213` (checkpoint of the published build). **Checkpoint before the audit:** `5f89d27` / tag `checkpoint-v1796586584-17c9`.
- **Implemented and verified:** VITA-BUG-0002 … 0023. Details: `VITA_PROTOTYPE_AUDIT.md` §1–§6.
- **Unresolved:** VITA-BUG-0024 and the §7 limits (now VITA-BUG-0055 … 0058).

## 1796586584-17c9 and earlier — prototype build-out (before version control)
- **Commit:** `5f89d27` is the first commit and holds the state of this build.
- **Known from the task record of those sessions** (implemented; verification evidence not preserved):
  - Collision; photo-real CC0 surfaces and props; lighting and post-processing.
  - Money only from real sources; minimap facing and labels; job venues; crosswalks, street signs and traffic stops; carjacking.
  - Gangs (doc §28); smarter NPCs; patrol police; sequence minigames; the nemesis system and identity and concealment.
  - Map rebuild from the atlas (8 km browser city); a persistent population; the Wants panel; stats; tips.
  - Gang territory; owning a business; the drug trade and empire; age mix; Loop fame and castings; all walks of life.
  - Guns; seamless building entry; Mixamo animation retargeting.
- **Partially done or in progress at that time:** a character patch (clothes edges, hairline, coats) was not applied. "De-block visuals" was in progress. A general bug pass is recorded as VITA-BUG-0001, details missing.
- **Recovered (December 7, 2026):** the artifact's publish history, returned by the artifact service, lists every version id. The number in
  each id is its Unix publish time, which gives the dates below. Which features went into which pre-git version, and per-change test
  results, were not recorded anywhere and remain **[missing]**.

| Version | Published (UTC) | Commit / checkpoint |
|---|---|---|
| 1796494161-9c61 | 2026-12-05 18:09 | before version control [content per version missing] |
| 1796502576-43ac | 2026-12-05 20:29 | before version control [content per version missing] |
| 1796517155-ab05 | 2026-12-06 00:32 | before version control [content per version missing] |
| 1796534039-4994 | 2026-12-06 05:13 | before version control [content per version missing] |
| 1796542007-80d5 | 2026-12-06 07:26 | before version control [content per version missing] |
| 1796548631-fb60 | 2026-12-06 09:17 | before version control [content per version missing] |
| 1796568521-e655 | 2026-12-06 14:48 | before version control [content per version missing] |
| 1796570588-5a2d | 2026-12-06 15:23 | before version control [content per version missing] |
| 1796572885-5b02 | 2026-12-06 16:01 | before version control [content per version missing] |
| 1796582704-7e6c | 2026-12-06 18:45 | before version control [content per version missing] |
| 1796586584-17c9 | 2026-12-06 19:49 | `5f89d27` (first commit) |
| 1796595803-6cfd | 2026-12-06 22:23 | `a2bd213` — Phase 1 |
| 1796620710-48f9 | 2026-12-07 05:18 | `24a90ac` / `a88039f` — Phase 2 (had VITA-BUG-0044) |
| 1796671549-df56 | 2026-12-07 19:25 | `b05318a` — crash fix |
| 1796673153-086e | 2026-12-07 19:52 | `cab8856` — engine probe fix (passed the user's 17 real-device checks) |
| 1796700742-0656 | 2026-12-08 03:32 | `c887415` — Phase 3 (row added December 9; it was missing) |
| 1796782298-e584 | 2026-12-09 02:11 | `6c72294` (game files of `99ff497`) — Phase 4 (live) |
