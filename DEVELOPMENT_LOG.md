# VITA — Development Log

Chronological record of the browser prototype. Newest session first. Each entry says what was **attempted**, **implemented**,
**verified** and left **unresolved**, including failed attempts. Missing information is marked **[missing]**, never filled in by guesswork.
This file replaces the old `PROGRESS.md`, whose content is preserved below in "Phase tables (from PROGRESS.md)".

## Links

| What | URL |
|---|---|
| Repository | https://github.com/sovereignacq/vita (branches `main` = production, `develop` = development) |
| Playable build (artifact) | https://claude.ai/artifact/UXj5a2GkV56PL1ZbcgEGNB |
| Concept / design doc | https://docs.google.com/document/d/138WlA4exV5QBU9jeNMBkkfdMeqSlYvrMeTi1xJgBK6Y/edit |
| Master Development Log (Google Doc) | https://docs.google.com/document/d/1kHUfR7MVavxfWo9Ju_SqkTz6LsJCCz2hXq17g8PvxQg/edit |

## Dashboard

| Item | Value |
|---|---|
| Live artifact version | **1796782298-e584** (game files of `99ff497`): Phase 4, saves and pause menu, police perception, households, a living street, Drift, college, rooms, water, door surrounds, GPU memory fixes (VITA-BUG-0076 to 0095, 0073) |
| Previous versions | 1796700742-0656 (`c887415`, Phase 3); 1796673153-086e (`cab8856`, passed the user's 17 real-device checks); 1796671549-df56 (`b05318a`, crash fix); 1796620710-48f9 (`a88039f`, had the crash). Full list: `CHANGELOG.md` |
| Current priority | **Phase 4.1R reconciliation is complete (investigation only).** Engineering acceptance of 4.1A/4.1B is withheld: the Codex audit findings are reproduced on `4bacc22` (P0: VITA-BUG-0137, and 0138, which is provisional). Awaiting Christian's authorization of the remediation plan (`AUDIT_RECONCILIATION_4_1R.md` section 16). Nothing is published; `main` and `develop` are unchanged |
| Rollback checkpoint | Phase 4.1 work (not published): before 4.1 `2f4ffcc`; 4.1A gate `3a788f3`; final 4.1B game files `4bacc22`. | live build: commit `6c72294` (local tag `checkpoint-v1796782298-e584`); previous live build `c887415` (`checkpoint-v1796700742-0656`, the one to roll back to); `cab8856` (`checkpoint-v1796673153-086e`); `b05318a` (`checkpoint-v1796671549-df56`); before the crash fix `a88039f` (`checkpoint-v1796620710-48f9`) |
| GitHub | `main` = production (the published build), `develop` = development. Phase 4.1 is on `claude/sweet-cray-zqn9ht` (pushed); `develop` and `main` are not updated with it until authorized. Tags are local only (proxy 403) |
| Open bugs | see `KNOWN_ISSUES.md` (Open section) |
| Next steps | Executive decisions on the 4.1R report (section 16) → R0 harness and R1 persistence stage P (recommended first) → R2 commands and ordered events → R3 citizen store → R4 IndexedDB (if approved) → R5 embodiment (former 4.1C) → R6 → R7 qualification and real-device acceptance |

---

## Session — December 11, 2026: Phase 4.1R, independent audit reconciliation (investigation and planning only; no game change)

### Input
Christian's executive directive "Phase 4.1R — Independent Audit Reconciliation":
- Engineering acceptance of 4.1A and 4.1B is withheld after the Codex audit (scored 41/100 on `2be0e9b`).
- Reconcile every finding against the latest code, and reopen DEC-005.
- Evaluate controlled reconstruction.
- No implementation, publishing or merging; 4.1C withheld.
- **His decision:** speed 0 is a full simulation pause (VITA-BUG-0132), recorded as DEC-011.

### Checkpoint
Game files `4bacc22`, unchanged in this phase. Records and test files are committed on `claude/sweet-cray-zqn9ht` (see CHANGELOG.md "Phase 4.1R").

### Attempted, implemented, verified
- **Reproduction** (`tests/audit41r/`):
  - persistence-engineer reproduced P0-01, P0-02, P1-01, P1-09 and P2-02 in Node;
  - simulation-engineer reproduced P1-02, P1-03, P1-05, P1-06 (street), P1-07, P1-08, P2-01, P2-03 and P2-04 in Node;
  - the primary session reproduced P1-04 in the browser and reran every script.
- **Classification:**
  - Four scripts exercise faithful copies of `js/game.js` code, so they are not yet regression tests.
  - 0143 (skip under the menu hold) was reproduced through a test hook only.
  - 0138 (two windows) is reproduced at protocol level and stays a provisional P0.
- **Test integrity:**
  - The corrected pause probe shows needs and stats do freeze: 56 passed, 0 failed, 10 NOT RUN (injury and health have no moving control).
  - 0152 and 0153 are open.
  - The intermittent two-tab failure has its root cause established; its trigger is unconfirmed.
- **Architecture:**
  - systems-architect: portability assessment and the retain/refactor/replace/reserve matrix. Its key claims were checked in the code: three.js reaches every simulation module through `tex.js`, and `Math.random` has 116 textual uses.
  - It also found 0165 (a save inside `advance`).
- **Report:** `AUDIT_RECONCILIATION_4_1R.md`, reviewed by independent-technical-reviewer.
  - Verdict: not ready, with 3 blocking findings: determinism gates came before seeded runs; copy-based scripts; missing evidence records.
  - All corrections were applied.
- **Bug registry:**
  - VITA-BUG-0137 to 0165 registered;
  - 0132 raised to P1 (decided; includes unlimited XP farming at speed 0);
  - 0131 raised to P2.
- **Records:**
  - DECISIONS: DEC-011; proposals DEC-005R, DEC-008, DEC-009, DEC-010.
  - Stale statuses reconciled in ROADMAP, CHANGELOG, TEST_RESULTS, CONCEPT_COVERAGE and DECISIONS. "develop only" was wrong: nothing was merged into `develop`.

### Unresolved
- Every reproduced defect is open. The release blockers are P0 0137 and the provisional P0 0138.
- No real-device evidence.
- Unreal parity is unverified.
- Performance is unqualified at population scale.

### Next steps
Stop for executive authorization. The decisions are in `AUDIT_RECONCILIATION_4_1R.md` section 16. The recommended first steps are R0 (harness, seeded runs, real fixtures) and R1 (localStorage stage P, closing P0 0137).

---

## Session — December 10, 2026: Phase 4.1A persistence foundation and Phase 4.1B simulation kernel (develop only; nothing published)

### Input
- Christian authorized Phase 4.1A (persistence) and 4.1B (simulation kernel), with at most 2 concurrent agents, independent review, and no publish or merge to `main`.
- His decisions of December 10:
  - DEC-007: lives are separate from saves of one life;
  - DEC-006: automatic ×1 in combat, pursuits, driving and encounters; the phone and map do not pause; the pause menu freezes everything.
- After a usage-limit interruption: resume, complete review, regression, records and handover, then stop for executive review. An independent audit by Codex will follow.

### Checkpoint
- Baseline: `2f4ffcc`, live build 1796782298-e584.
- 4.1A gate: `3a788f3`.
- Final 4.1B game files: `4bacc22`.
- Branch: `claude/sweet-cray-zqn9ht` (pushed).

### Attempted, implemented, verified
- **4.1A (persistence), gate `3a788f3`:**
  - revisioned compare-and-swap commits with read-back;
  - PREV is always the previous save, and rolling generations are kept;
  - quota eviction only of redundant generations, with undo;
  - staged import (code, file, mobile paste) with a trial start;
  - guarded exits;
  - stale-window detection;
  - newer-schema refusal;
  - protection of a save that could not be set aside;
  - number repair;
  - diagnostics.

  The DEC-005 work went through QA, a review and a re-review, and every finding was fixed. Evidence:
  - `persist_core.mjs` 194/0;
  - `phase41_save.cjs` 53/0 at the gate;
  - `phase4_save.cjs` 24/24.
- **DEC-007** (`ed60213`, `a725d4d`):
  - Kept progress per life (10);
  - Earlier Lives counted by distinct lives (6);
  - a storage-used line;
  - nothing protected is deleted automatically.

  Automatically verified in Node (R2, R5, R8).
- **4.1B (kernel), implemented by simulation-engineer and fixed after review by the primary session:**
  - named pause holds;
  - one `simStep` for the frame and the tests;
  - the street at ×1, with the clock and far tier scaled;
  - `later()` timers;
  - `Sim.addEvidence` as the only evidence writer;
  - `js/invariants.js`;
  - `speedCap()`, with the HUD tag.

  The independent review produced F1–F6, all fixed (`de07453`). The re-review produced N1, fixed in `4bacc22`.
- **Regression on the final files:**
  - `phase41_kernel.cjs` **71 passed, 0 failed, 1 NOT RUN** (clean run);
  - `phase4_save` 23/23;
  - `phase4_police` 10/10;
  - `phase3` 27/27 and the `phase41_save` twotabs step 6/0, both after reviewed test-script changes (`1b40eb9`);
  - all Node suites pass.

  Details: TEST_RESULTS.md "Phase 4.1B".
- **Performance** (software GL):
  - save mean 1.64 ms (baseline 1.11);
  - worldStep p95 1.5 ms;
  - heap flat.
- **Disclosed:**
  - The first kernel chain log was contaminated by two concurrent runs and is not used.
  - Recovery of ×30 after the player fires is NOT RUN, because a street shooter kept the combat reason live.

- **Master Development Log Google Doc:** this entry and the dashboard state were appended at the end of the document, mirroring commit `17e3544`.

### Unresolved
- **Real-device acceptance of everything** (checklist below).
- The VITA1 fixture from the device was not supplied, so VITA-BUG-0109 is not confirmed fixed. 0076 and 0110 are not confirmed either.
- Open bugs:
  - 0131 to 0136, including 0134 (P2: chase unresolved indoors);
  - 0121 and 0122 (P2);
  - 0124 to 0129 (P3).
- Not started (now 4.1C):
  - 0099 and 0100, the embodiment registry and citizen locations;
  - the remaining ownership contracts and the event bus under 0101.
- Not verified: who the street shooter was after the player's shots in K9, and whether that police response had a witness or report as its source.

### Next steps
Stop for executive review and the Codex audit findings. Then:
1. Christian's real-device acceptance;
2. a decision on 0132 (whether speed 0 counts as a pause);
3. authorization of 4.1C (embodiment registry, citizen locations, ownership contracts);
4. only after acceptance and authorization, merging into `develop`/`main` and publishing.

#### Real-device acceptance checklist (Christian; Phase 4.1A and 4.1B; build from `develop`, not published)
Use the same device and app you normally play on. Note the device, browser or app, and what you saw for each step.

**Saves (4.1A)**
1. **Exit with the app.** Play two minutes, then close the app or tab the way you normally do. Reopen it: Continue is enabled and loads where you were (money, place, time).
2. **Two windows.** Open the game in a second tab or window and play there. Go back to the first window: it says the game was saved elsewhere and offers to reload or keep its game. Choose reload; you are in the second window's game.
3. **Export as a file.** Pause → Export or import → save the file. Then import that file. The game restarts into the imported save, says "Imported", and the earlier game is listed in Load game.
4. **Paste a code.** Import a VITA1 code by pasting it on the phone. Use the real code from the device that failed before (VITA-BUG-0109), if you still have it.
5. **Load your own earlier save.** Load a slot of the same character several times (more than 6). It is never blocked by "Earlier lives are full". The game you left shows under "This life → Kept progress".
6. **Storage line.** Load game shows "Storage used … %". The number looks sensible.
7. **Republished build.** After the next publish, open the artifact again and check that Continue still finds your save (hypothesis H1: the origin changes on republish).
8. **Old saves.** Your existing save from build e584 loads after the update, and nothing is lost.

**Pause, speed and police (4.1B)**

9. **Pause freezes everything.** Pause on a busy street (Esc or the menu button): people, cars, traffic lights and police stop.
10. **Panels over pause.** Open the phone from the pause menu, then press Esc or ✕: you are back on the pause menu, still paused. Resume continues play.
11. **Phone and map don't pause.** Open the phone or the map during play: the world keeps moving.
12. **Automatic ×1.** Set ×30, then do each of these: get in a car, start a fight, or get stopped by police. The HUD shows "×1 (reason)", and ×30 comes back about 3 seconds after it ends. Walking, at home or at work keeps ×30.
13. **Police at ×30.** Police cars driving to a scene at ×30 move at normal street speed, not racing.
14. **Warrant at home.** With a warrant open, wait at home at ×30. The officers knock (a "Knocking at the door" panel). They do not leave as "nobody home" while you are inside.
15. **Speed 0.** Speed 0 stops the world. The player cannot walk; the action keys still work (VITA-BUG-0132, a decision is pending).
16. **Responsiveness.** On your phone, play for 10 minutes. The game feels as smooth as e584 or better, and autosaves cause no hitches.

---

## Session — December 10, 2026: engineering standards, specialist agents, findings registered (no game changes)

### Input
Two assignments from Christian, the creative director:
1. **"Permanent Engineering Standards and Multi-Agent Configuration"**: extend CLAUDE.md, create eight project agents, verify native subagents with two read-only investigations, and commit only configuration.
2. **Follow-up approval:**
   - register every finding and reconcile it with existing IDs, under a new severity scale;
   - create `CONCEPT_COVERAGE.md` and `DECISIONS.md`;
   - state which agent restrictions are actually enforced;
   - write session-start instructions;
   - sync the records.

   No gameplay code, no test changes, no publish, no Phase 4.1.

### Attempted and implemented
- **CLAUDE.md**, with every earlier rule kept. Added:
  - roles;
  - engineering standards (investigation, Mesh Rule, simulation intelligence, gameplay quality, defect discovery, testing integrity, independent review);
  - the status vocabulary, the documentation map and release discipline;
  - the agent roster with enforced and unenforced limits;
  - the 12-step workflow;
  - delegation rules (at most 2–3 agents at a time on Claude Pro);
  - how to start a session so the agents load.
- **`.claude/agents/`:** eight project agents (commit `f1c316c`).
  - All use `model: inherit`; `effort: high` on the architect and the reviewer only.
  - The architect and the reviewer were then reduced to Read, Grep and Glob, so their read-only role is enforced (DECISIONS.md DEC-003).
- **Native subagent check:**
  - Asking for the custom types failed with "Agent type 'persistence-engineer' not found". The session had started in `/home/user`, and project agents are discovered upward from the starting folder.
  - The two investigations ran as real `general-purpose` subagents, each told to load its agent file. They ran in parallel, about 119k and 141k tokens, read-only.
  - `git status` was clean afterwards.
- **Findings registered:** VITA-BUG-0097 to 0119 in `KNOWN_ISSUES.md`.
  - From the agents: 0097 to 0108 (four P0: 0103 to 0106).
  - From the user's audit-request observations of December 9: 0109 to 0119.
  - The audit request's pause observation was merged into 0097; "disappearing saves" went to 0076, and clothing to 0092.
  - The primary session re-read every cited line before recording.
- **New records:**
  - `CONCEPT_COVERAGE.md`: structure, 8 concept rows and 2 engineering rows; every other section marked "Not audited".
  - `DECISIONS.md`: DEC-001 to DEC-004; the proposals DEC-P01 to P04 for Phase 4.1; DEC-R01 to R04 recorded retroactively.

- **Master Development Log Google Doc:** mirrored the same day. That covered the dashboard (current priority, next steps), this session entry, the bug-tracker block for VITA-BUG-0097 to 0119, the Phase 4.1 candidates in the roadmap, and a maintenance-protocol note. The doc was re-read afterwards to check placement.

### Verified
- **Every agent finding is source-confirmed:** the cited lines were re-read in the code at `eabba12`.
- **None was reproduced:** no game or test was run in this session.
- **The custom agent types have not been shown to load.** This needs a session started in the repository.

### Unresolved
- The four P0 save defects, 0103 to 0106, block any publish.
- 0109 to 0119 need reproduction steps, or the user's device save, which was not available to the audit.
- Hook-based path enforcement and worktree isolation for implementing agents are proposed (DEC-003) but not built.
- The full concept audit has not been done.

### Next steps
Wait for Christian's authorization. Then:
1. start a session in the repository and run the agent-loading check;
2. Phase 4.1, beginning with save safety.

---

## Session — December 8–9, 2026: Phase 4 (living world, immersion and simulation integrity; character origins and households)

### Input
The user played 1796700742-0656 on a real device and reported 15 observations (Phase 4 brief plus the supplement on character
origins, relationships, family and households):
1. water looks like recoloured ground;
2. NPCs stand on top of each other;
3. a house uses a studio interior;
4. windows intersect doors;
5. clothes look like leotards;
6. the save was not recognised after exit and Continue was disabled;
7. NPCs wander aimlessly;
8. a driving officer ignored a witnessed assault;
9. a walking officer ignored a witnessed assault;
10. rideshare teleports;
11. there is no save or pause menu;
12. education is automatic;
13. conversations are repetitive and can be farmed;
14. a barbershop employee's identity is inconsistent;
15. the partner or family from character creation does not exist in play (dating, proposal, marriage and moving in to be tested).

No pass/fail result for the Phase 3 manual checklist was reported with them: **[missing]**. The earlier real-device acceptance
(17/17 on 1796673153-086e, December 7) stands as recorded above.

### Checkpoint
Local tag `checkpoint-pre-phase4` = `a640bae` (records only; same game files as the live build `c887415`).

### Attempted, implemented, verified (in the brief's order)
**4A: saves, pause menu, police, households.**
- **Saves (VITA-BUG-0076, 0077):**
  - built `js/saves.js` and the pause menu (ARCHITECTURE §9.1–9.2);
  - `phase4_save.cjs` **23/23** (third run; runs 1–2 failed on test-script faults, listed in TEST_RESULTS);
  - **the real-device cause is not confirmed**: the code now tells the player why Continue is off and offers an export code, so the user's
    next report will show which case it is.
- **Police (VITA-BUG-0078, 0079, 0073):** `phase4_police.cjs` **10/10**.
  - Run 3 found that the driving officer *did* see the assault: their own call to dispatch took their car off the street. This was a second
    root cause, fixed the same day as VITA-BUG-0079.
  - VITA-BUG-0080, a stale seat record, was found alongside it.
- **Household from character creation (VITA-BUG-0081):** `phase4_family.mjs` **38/38** (headless).
  - The intake screens with family selected were **not** driven in a browser.
  - Older saves are never given invented relatives: they get a question instead.

**4B: living world.**
- Persistent gang affiliations (VITA-BUG-0082).
- Pedestrian separation (0083).
- Persistent staffing (0084).
- Schedule-driven walker destinations (0093).
- **Not done:**
  - off-screen simulation levels beyond the existing near/far split;
  - family routines beyond "at home when the schedule says so" (ARCHITECTURE §9.9).

**4C: services and relationships.**
- Drift rides driven, not teleported (VITA-BUG-0086).
- Conversations (0085).
- College courses (0087).
- Dating → moving in → engaged → married (0088).
- Business services beyond barber, diner, college and Drift were **not** reworked.

**4D: presentation.**
- Rooms in homes (VITA-BUG-0089).
- Door surrounds (0090).
- Water (0091): rendered screenshots inspected and fixed.
- Clothing drape (0092) is **not visually confirmed**.

**4E: integration.**
- `phase4_e2e.cjs` covers scenarios A–F, part of H, and I. Run 3 found a real leak (**VITA-BUG-0094**): NPC bodies that left the world kept
  their geometry and bone texture on the GPU. It was fixed with `disposeCitizen()` and measured before and after with `phase4_leak.cjs` (on the
  same route: +642 geometries and +104 textures before the fix, +99 and +1 after).
- Run 5 (27/28) left a step in non-body geometry after 0094. Investigating it found a second leak (**VITA-BUG-0095**): walk-in rooms,
  built whenever the player passes an open shop's door, were cached forever, and loaded rooms past four were dropped without being freed. Both
  caches are now bounded and free what falls out. `phase4_leak2.cjs` (40 different shops): before +232 geometries and +104 textures from door
  16 to 40, one room kept per shop; after +18 and +27, with 6 rooms cached throughout. Its first two designs could not tell the builds apart
  (the second one even passed on the old build); both are recorded in TEST_RESULTS.
- While the regression chain ran, I edited game files twice. Each time I stopped the suite that was running, because it may have loaded a mix of
  old and new modules, discarded its result, and ran the whole chain again on the final files.
- The other run 3 failures were test-side: the wrong staff field, following an NPC from inside the home, a short ride wait, and comparing skill
  levels instead of XP. They are listed in TEST_RESULTS.
- The regression suites and the performance comparison are in TEST_RESULTS.md (Phase 4).
- **Final-files runs (game files of `99ff497`).** All pass: police 10/10, scenarios 57/57, phase3 27/27, phase2 61/61 desktop and 16/16
  phone, save 23/23, visual 8/8 (screenshots inspected again), startup 11/11, headless 50/25/31/51/38/17.
  - The machine running the tests restarted every 30–40 minutes, killing whatever was running. Each killed run was started again from
    the beginning and its partial result discarded. The hour-long startup suite was run in four parts.
  - `phase4_leak.cjs` failed once (+144 geometries on a busier route) and passed once (+56).
  - `phase4_e2e.cjs` ended at 27/28 with 2 NOT RUN. Scenario I's "everything else within 25%" check fails: it counts every geometry the
    renderer has uploaded, and walking into new streets uploads the city's own geometry the first time it is drawn.
  - I wrote a diagnostic (`phase4_leakdiag.cjs`) that tracks each uploaded geometry and whether anything still reaches it. On a repeated
    route (6 laps) and on scenario I's route (12 steps), orphaned geometry stayed at 0–19 and 0–4 and did not accumulate.
  - No third leak was found, so no game change was made. The failing checks are recorded as FAIL with this diagnosis, and their
    assertions were not changed after the fact. A reachability-based check is on the ROADMAP.

**Developer diagnostics:** pause menu → Diagnostics has four tabs: save, NPC, business and household.

### Unresolved
- **VITA-BUG-0076, real-device cause.** Needs the user's check: the same browser or app, same profile, not private, site data not cleared.
- **VITA-BUG-0092, clothing.** Needs the user's eye.
- **Off-screen simulation levels, family routines, and the remaining business services.** On the ROADMAP under Phase 4 follow-ups.
- **VITA-BUG-0060.** Real-device coverage is still partial.
- **GPU memory checks.** `phase4_e2e.cjs` I fails and `phase4_leak.cjs` failed once, both diagnosed as first-drawn city geometry, not orphans (TEST_RESULTS §3). A multi-hour session on a phone was not run.
- **VITA-BUG-0096 (new, P3, Open).** Startup at 6× CPU throttling is slower than the live build in every comparison (title +0.6 to +5.6 s, longest task +0.5 to +2.7 s). Desktop and 4× are unchanged. Cause not investigated (TEST_RESULTS §4).

### Published
- **1796782298-e584**, December 9, 2026, 02:11 UTC.
- Patch publish over 1796700742-0656 of `index.html` and 9 files in `js/` (`saves.js` is new). Nothing from `tests/`, `design/`,
  `tools/` or the `.md` docs was published.
- After publishing, every live file's sha256 was compared with the tested files, and all match. The game files equal those of `99ff497`,
  which the final regression runs used.
- Rollback checkpoint: commit `6c72294`, local tag `checkpoint-v1796782298-e584`. The build to roll back to is the previous live build,
  `c887415` (`checkpoint-v1796700742-0656`).
- Master Development Log (Google Doc) mirrored on December 9: dashboard, this session entry, the changelog entry and version table,
  the open-bug table (VITA-BUG-0096 added), the bug tracker and registry rows, the Phase 4 testing record (§8, Phase 3 renamed
  "Earlier"), architecture §9 and the roadmap follow-ups. Each edit was checked by reading the Doc back.

### Manual acceptance checklist for the Phase 4 build (on your device)
Use the same browser or app each time, and not a private window.

| # | Check | How |
|---|---|---|
| 1 | Save and exit, then Continue | Menu → Save and exit. Close the app completely, reopen it, then press Continue. You should be in the same place, with the same money and time. |
| 2 | If Continue is greyed out | Read the line under it on the title screen and tell me what it says. It now names the reason. |
| 3 | Pause menu | Press Esc or Menu. Time should stop, and Resume, Save game, Save to a slot, Load game, Export or import, and Save and exit should all be there. |
| 4 | Export a save code | Menu → Export. Copy the code somewhere safe; it moves a life between browsers. |
| 5 | Walking officer | Punch someone a few metres from an officer whose back is turned. The officer should turn and come after you. |
| 6 | Driving officer | Punch someone in front of a patrol car. The car should brake with its lights on, and the officer should get out. |
| 7 | Far officer | Do the same 40 m or more from an officer who is facing away. That officer should not come for you. |
| 8 | Family from character creation | Start a new life with "With family" or "With a partner". At home, those people should be there and show up in the relationship list. |
| 9 | Relationship steps | Date someone, ask them to move in, propose, then marry at the courthouse. After a reload, they should still be your spouse and live with you. |
| 10 | Drift | Request a Drift. A car should drive up and wait. Get in; it drives you there, charges you, and drives off. |
| 11 | College | Take a class. It should ask questions, and your marks should change how much you learn. |
| 12 | Conversations | Talk to the same person many times. The gains should fall off, lines should vary, and they should end the chat. |
| 13 | Barbershop | Visit twice. The same staff member should be there, and a haircut should charge you. At 3 AM the shop should be closed. |
| 14 | Street life | Watch pedestrians for a minute. Nobody should stand inside anybody else, and people should walk somewhere and go in at doors. |
| 15 | Home interior | A house should have a bedroom and bathroom behind walls with doorways. Walls should fold down when they block the view. |
| 16 | Doors and windows | No window should cross a door on houses, apartments or shops. |
| 17 | Water | It should look like water: ripples and reflections, not flat ground. |
| 18 | Clothes | Tops should look like garments that hang, not painted on. Tell me if any still look like a leotard. |
| 19 | Long session | Play for 30 minutes or more, crossing town and passing many open shops. It should stay as smooth as at the start, with no crash, reload or growing stutter. |
| 20 | Earlier checks | Repeat any of the 17 checks from December 7 (loading, portrait and landscape, minigames, stability for 10+ minutes). |

## Session — December 7–8, 2026: real-device acceptance recorded; Phase 3 (NPC intelligence, character coherence, combat state)

### Real-device acceptance of 1796673153-086e (reported by the user, December 7, 2026)
The user ran manual acceptance checks on a real device against **1796673153-086e** (commit `cab8856`). All 17 passed:

| # | Check | Result |
|---|---|---|
| 1 | The game loads past the loading screen | Pass |
| 2 | The existing character loads | Pass |
| 3 | Owned weapons are in the inventory | Pass |
| 4 | Money and belongings are intact | Pass |
| 5 | Stable for 10+ minutes of play | Pass |
| 6 | Closing and reopening works | Pass |
| 7 | Portrait layout | Pass |
| 8 | Landscape layout | Pass |
| 9 | Minigames fit the screen | Pass |
| 10 | NPCs do not spawn in overlapping groups | Pass |
| 11 | Witnesses react to assaults | Pass |
| 12 | Police respond to witnessed crimes | Pass |
| 13 | Police react when an officer is attacked | Pass |
| 14 | The arrest prompt needs a nearby officer | Pass |
| 15 | Paramedics treat unconscious NPCs | Pass |
| 16 | Map locations are not duplicated | Pass |
| 17 | Business signs load when approached | Pass |

Device model, browser and OS version were not reported: **[missing]**. VITA-BUG-0060 was updated: the real-device pass is recorded, and the
bug stays Open for what it did not cover (desktop with a real GPU, other devices and browsers, sessions of an hour or more).

### Phase 3 — attempted, implemented, verified
**Reported by the user during play (all four investigated from the code and reproduced or traced; none assumed):**
1. Gang members reported crimes to police regardless of affiliation → **VITA-BUG-0064**. Root cause: the single decision table
   (`life.js` `decide`) had no input for membership, loyalty, family or the sets involved.
2. Gang members held incoherent legitimate careers (an analyst, a police officer) → **VITA-BUG-0065**. Root cause: `gangs.js`
   recruited by residence, age and a hash without looking at occupation, and overwrote some jobs, including officers on precinct rosters.
3. A knocked-out officer woke and walked away as if nothing had happened → **VITA-BUG-0063**. Root cause: no reaction to waking; a
   25-second radio-then-door routine; the return-to-duty rule accepted "recovering"; no assessment or medical wait.
4. **Critical:** an invisible weapon kept shooting from where an officer had lain → **VITA-BUG-0062**. Reproduced with a probe. Root
   cause: a chase backup who was shot down kept its controller flag, and controlled walkers skip streaming, so it was never unloaded; the
   fire gate checked only `w.ko`; `gunNoise` re-engaged officers who could not act; `npcShot` had a fallback firing point.

**Found while investigating (proactive):**
- VITA-BUG-0066 under-age job titles;
- VITA-BUG-0067 gang members fired guns they did not own;
- VITA-BUG-0068 confrontation controller left on a downed person;
- VITA-BUG-0069 unfit officers picked for stops and gunfire;
- VITA-BUG-0070 an officer always knew who hit them;
- VITA-BUG-0071 an injured officer dropped from the active list;
- VITA-BUG-0072 memories pushed out by repeated trivial ones (found by `phase3.cjs` run 3);
- VITA-BUG-0074 a shot body's recorded place was the shooter's position for one frame.

Open, not fixed (out of scope):
- VITA-BUG-0073: a patrol car stays stopped with its lights on after its officer is knocked down in a chase.

**Implemented** (details: `ARCHITECTURE.md` §8; per-bug entries: `KNOWN_ISSUES.md`):
- `game.js`:
  - one combat gate (`combatOK`) at start, every frame and at the trigger;
  - stand-down keeps the gun item and removes the model;
  - no fallback muzzle;
  - `unclaim` for every controller exit;
  - an orphan sweep once a second;
  - perception-based attacker identification on knockouts;
  - `injuredOfficer` street behaviour;
  - test hooks.
- `life.js`:
  - duty phases, `assess()` on waking, `offDuty`;
  - the faction layer for witnesses and victims;
  - street gun items for some gang adults;
  - memory retention.
- `coherence.js` (new): validator, archetypes, migration.
- `gangs.js`: recruitment consults `mayJoin`; refused picks are replaced, so set sizes are unchanged.
- `sim.js`: old saves get a targeted migration.
- `people.js`: clean get-up hook.

**Save compatibility:**
- Saves load unchanged; nothing is deleted.
- The population is generated from the same seed. Gang membership is recomputed at every boot (it was never saved), and 52 of 82 members are the same people as before.
- The other 30 seats went to new eligible people. The 30 who left were officers or analysts refused by the new rules, or people the old pass had turned into "between jobs".
- A saved citizen keeps their name, home, relationships, inventory and memories.
- Only conflicting fields are corrected:
  - a roster job (officer, paramedic, nurse, medic) that the old gang pass had overwritten is restored;
  - an under-age title becomes the junior title.
- Each change is listed in `S.migrated` and in the console.
- The new `duty` fields of injured officers are saved with the citizen.

**Verified** (details and every test-script change: `TEST_RESULTS.md`, Phase 3):
- `tests/phase3_core.mjs` 51/51. `tests/phase3.cjs` 27/27 in the browser: every NPC shot audited; 0 bad shots, 0 refused shots,
  0 orphaned controllers, 0 page errors.
- Regressions:
  - population 25/25, life_core 50/50, phase2_core 31/31, perf_life 4/4, baseline names clean;
  - scenarios 57/57; phase2 mobile 16/16;
  - phase2 desktop 61/61 on the third run: runs 1–2 each had a different intermittent failure; each check passed in the other runs;
  - startup 10/11, then T7 alone 3/3; old save from the live build `cab8856` loads intact;
  - legacy diagnostic scripts 17/17 exited 0 with 0 page errors (they print diagnostics; few assertions).
- Performance: gang setup +6 ms once at boot; witness decision about +1 µs; no new per-frame cost beyond a once-a-second sweep.

**Failed attempts and corrections during the session** (all in the new test, `phase3.cjs`, not the game, except where noted):
- Run 1 (22/27): NPC fire knocked the player down, and the hospital time skip healed the officer under test → player injury held.
- Run 2 (23/27): the game's collapse (Condition 0.2) skipped 12 hours → Condition held too.
- Run 3: my own edit broke `game.js` (a `//` comment mid-line); caught by the boot timeout, fixed, all modules syntax-checked.
- Run 3 again (24/27): found VITA-BUG-0072 (a game defect: memory pushed out by repeated noise), fixed.
- Runs 4–5: the player's knockdown is stepped only by real frames → the test waits for real frames.
- Run 5: waiting in simulated time let paramedics arrive → dropped.
- Run 6: 27/27.

**Unresolved:**
- VITA-BUG-0073 (patrol car left stopped);
- VITA-BUG-0075 (one unexplained 0 m Continue in a portrait startup run; diagnostic added);
- VITA-BUG-0060 (desktop GPU, other devices, long sessions);
- the recruitment base rate by sex in `gangs.js` (reviewed and kept to preserve identities; ARCHITECTURE.md §8.4).

**Published:** **1796700742-0656** on December 8, 2026, 03:32 UTC, from commit `c887415`.
- Changed files: `js/coherence.js` (new), `js/game.js`, `js/gangs.js`, `js/life.js`, `js/people.js`, `js/sim.js`.
- After publishing, all 27 served files' sha256 were compared with the repo: 27/27 match. `index.html` and the 5 assets are unchanged.
- Rollback: republish commit `cab8856` (1796673153-086e).
- Master Development Log (Google Doc) synced in place, same link: dashboard, this session, patch entry, registry rows, bug tracker
  (0060 row, Open 0073/0075, Phase 3 resolved), architecture §8, testing section, roadmap rows. Read back and checked afterwards.

**Resume point (next session):** start from the user's results on the checklist below. Record each problem as a new bug from
VITA-BUG-0076 on, with device, browser, orientation and steps.

**Next steps:**
1. The user's manual acceptance checklist for the Phase 3 build (in the session report and the Google Doc).
2. VITA-BUG-0073 (ROADMAP C5).
3. Phase B hardening.

### Manual acceptance checklist for the Phase 3 build (for the user, on a real device)
1. Continue your existing character: same name, money, weapons, belongings, relationships. Nobody you know has changed name or face.
2. Hit an officer from behind until they go down: they do not fire while down; no shots come from where they lie.
3. Wait near them until they come to: they stay put on the radio (or back away from you), and do not walk back to patrol. If they never saw you, they do not name you.
4. Fire a gun near a downed or recovering officer: they do not draw or fire.
5. Start a chase, then put the backup officer down: after they get up, they leave (a door) or wait; no invisible gun keeps firing.
6. Walk well away from a downed person and come back: the body is where it was, still down, not shooting.
7. Save (or close the tab) in the middle of a fight, then Continue: nobody resumes shooting; a hurt officer is still hurt.
8. Assault a gang member near their own set: they may not call the police; members of the same set act on their own (they do not all call).
9. Assault an ordinary civilian in front of witnesses: police are still called as before.
10. Look at gang members' jobs (talk to them): no police officers or analysts among active members; no under-age bartenders or bouncers.
11. Play 10+ minutes in portrait and landscape: no freeze, minigames fit, signs load.

## Session — December 7, 2026 (evening): handover for real-device acceptance testing (no new development)

**Status:** the user is running real-device manual acceptance tests on **1796673153-086e** (commit `cab8856`).
- **No new major development phase starts until the user's gameplay test results arrive** (user instruction).
- **VITA-BUG-0060 stays Open** until real-device testing confirms reliable startup and gameplay stability.
  The automated passes recorded in `TEST_RESULTS.md` do **not** count as final player acceptance.

**Resume point (next session):**
1. Start from the user's real-device test results. Do not repeat the completed crash work or its test runs.
2. Record each problem the user reports as a new bug from VITA-BUG-0062 on, with device, browser, orientation and steps.
3. Triage the reports, fix them, then republish. Each publish needs a checkpoint first (current one: `cab8856` / tag `checkpoint-v1796673153-086e`).
4. Close VITA-BUG-0060 only when the user confirms startup and gameplay are stable on their devices.

**Checkpoint (unchanged since the publish):**
- Live build 1796673153-086e = commit `cab8856`. Its 26 published files are byte-identical to the repo.
- GitHub `main` = `develop` = the latest records commit (this entry's commit), with no game code changes after `cab8856`.
- Rollback targets:

| Tag (local only) | Commit | Build |
|---|---|---|
| `checkpoint-v1796673153-086e` | `cab8856` | live: crash fix + guard message fix |
| `checkpoint-v1796671549-df56` | `b05318a` | crash fix |
| `checkpoint-v1796620710-48f9` | `a88039f` | Phase 2 (has the loading crash) |
| `checkpoint-v1796595803-6cfd` | `a2bd213` | Phase 1 |
| `checkpoint-v1796586584-17c9` | `5f89d27` | first commit |

### Remaining performance limitations (measured in this session; not real devices)
- **Loading time on slow CPUs:**
  - phone profile with the CPU 4× slower: title in about 19 s, and the longest single blocking step during loading is 4.5–5.0 s;
  - CPU 6× slower with the JS heap capped at 512 MB: title in 23.1 s, longest step 6.1 s.
  - The screen does not update during such a step. The startup guard tolerates it: the watchdog only warns after 90 s with no progress.
- **Memory:** the whole browser uses about 1.2 GB at the title (peak 1.25 GB), with software rendering on a desktop container.
  - Phone tab limits (iOS Safari especially) were not reproduced. A real phone may still run out of memory. This is the main thing the device test should show.
- **Download size:**
  - about 10.6 MB of game assets: `human.js` 5.3 MB, `props.js` 2.1 MB, `surfaces.js` 1.5 MB, `anims.js` 1.4 MB, `city.js` 0.2 MB;
  - plus the game code and three.js from `cdn.jsdelivr.net`.
  - The first load on a slow mobile connection may be long. If the CDN is blocked or offline, the game shows the error box with "Try again".
- **Frame rate:** not measured on a real GPU. The test container renders at about 1–40 fps in software, so it says nothing about real devices.
- **Far signs:** storefront signs beyond about 130 m show their trade word (VITA-BUG-0059, by design). Names stream in as you approach. On a slow device they may visibly appear a moment late.

### Modified test assertions and test-script changes (separate from game fixes)
- **No pre-existing test or assertion in the repository was changed, weakened or skipped.** The older suites (`population`, `life_core`,
  `phase2_core`, `perf_life`, `scenarios`, `phase2`) ran unchanged.
- **The new `tests/startup.cjs`** was adjusted while it was being written, each time after a failing run. The full list is in `TEST_RESULTS.md` §5:
  1. **Movement threshold.** Before: at least 1 m in 6 s. After: the input is held for 9 s, and the player must move at least 0.25 m **and** at least 5× the idle drift measured first.
     - Reason: software rendering runs at about 1 fps, and the game clamps each frame's step.
     - This is a looser number than the first draft. Real input is still required.
  2. **Save comparison.** Before: exact equality. After:
     - the game clock may only move forward, by less than 2 game hours;
     - continuously trained stats and skills may differ by less than 0.05;
     - every other field (money, guns, ammo, items, relationships, cases) must still be identical.
     - Reason: the game keeps running between the save and the check. This is also looser than the first draft.
  3. **Stage detection** for the refresh-during-loading test. It now watches the loading message with a MutationObserver instead of polling. This is a method change, not a looser check.
  4. **A missing file** now gets a 404 from the test server instead of crashing the test runner. This is test infrastructure only.
  5. **The old-build save step** also calls the game's own `Sim.save()`, because builds before Phase 2 had no save on close.
  6. **Added (stricter):** a missing game file while the engine loads must show "Could not load the game files" (VITA-BUG-0061).
- **Legacy diagnostic scripts:** these live in the session scratchpad, not in the repository, and were not changed.
  - `money3` stopped on its own known flaw: it clicks a sell button the game correctly hides for under-18s and hustlers.
  - A separate scratch copy that skips people without the button was used to show the selling flow works. That copy is not a repository test.
  - `ui` timed out under CPU contention and was re-run alone.

### GitHub tag permission issue
- Pushing the checkpoint tags was refused by this environment's git connection with **HTTP 403**. Branch pushes work.
- The tags exist **only in this session's container**, which is temporary, so they will be lost when it is reclaimed.
  - The durable record of each checkpoint is the commit hash in the table above and in `CHANGELOG.md`. Those commits are on GitHub.
- To put the tags on GitHub, either:
  - allow tag pushes for this environment's GitHub access; or
  - from your own clone, run `git fetch origin`, create each tag with `git tag <tag> <commit>` using the table above, then `git push origin --tags`.
- Blocked: tags on GitHub. Not blocked: rollback. Any commit above can be checked out or republished by hash.

### Mixamo licensing concern
- `assets/anims.js` holds animation data baked from Mixamo animations and retargeted onto the citizen rig (task record: "Mixamo animations: bake + retarget").
- The repository `sovereignacq/vita` is **public**, so this baked data is publicly downloadable from GitHub, as well as being served with the game.
- Whether Mixamo's terms allow redistributing animation data this way (as opposed to using it inside a game) has **not been verified**.
- Nothing was changed. **This is the user's decision.** Options:
  - confirm the terms allow it;
  - make the repository private;
  - keep `assets/anims.js` out of the public repository;
  - replace the animations with self-made or CC0 ones before any wider release.
- The concept document's rule "no proprietary code or extracted copyrighted assets" applies.

### Master Development Log (Google Doc) repair
- **Found while mirroring this entry:** the first build of the Doc had two formatting defects. The Doc's text was otherwise complete.
  1. The dashboard table was missing. The builder cut the dashboard section at the first `---`, which was the table's separator row.
  2. Twelve lists ran into the paragraph before them: seven in the afternoon session entry, three in the Testing and QA record and two in the maintenance protocol.
     Python-Markdown needs a blank line before a list.
- **Fixed in place:** same Doc and same link, with revision-guarded edits and no new file. Read back and checked afterwards.
- **Builder fixed and kept in the repo:** `tools/build_devlog_html.py`. It ends the dashboard at a line holding only `---` and adds the missing blank line before lists.
  - It is only for building a new copy. The live Doc is kept in step by editing it in place, so its link never changes.

---

## Session — December 7, 2026 (afternoon): P0 loading crash, startup safeguards, GitHub, documentation

**Reported:** the game crashes during loading.

**Investigation (attempted and verified):**
1. Ran the published file set against the artifact viewer emulator in this session. It could not load three.js from `cdn.jsdelivr.net` (session network limit, `ERR_TUNNEL_CONNECTION_FAILED`), so the published artifact could not be checked here. It did expose a real gap: with the engine missing, the loader sat forever with no message (VITA-BUG-0045).
2. Old save → new build (`oldsave.cjs`): a save made in 6cfd loads fine in 48f9. Saves were **ruled out**.
3. Headless map and population timing (`bootcost.mjs`): unchanged between builds, so they were **ruled out**.
4. Counted distinct sign textures: 72 (6cfd) vs 7,979 (48f9). Canvas memory: 14 MB vs 1,496 MB.
5. Whole-browser RSS at the title (`memprobe.cjs`): 1,253 MB (6cfd) vs 4,411 MB (48f9).
6. Phone profile at 4× CPU (`profile.cjs`): time to title 19 s vs 57 s; longest blocking task 5.3 s vs 23.4 s.
   → **Root cause:** one glow-blurred canvas texture per unique business name, all drawn synchronously during "Building Port Sterling…" (VITA-BUG-0044). It was introduced by the Phase 2 unique-names fix (VITA-BUG-0042).

**Implemented:**
- Sign streaming: shared trade plates, plus near-camera name textures with a time budget and an LRU cap.
- Startup guard: real stages, errors with retry, watchdog, duplicate-init guard, dependency checks, memory and long-task monitoring.
- Save validation, rolling backup, and non-destructive recovery.
- A shared "NOW HIRING" texture.
- See `CHANGELOG.md` → 1796671549-df56.

**Verified:**
- After the fix: browser RSS at the title 1,210 MB (peak 1,251 MB); desktop title in 9 s.
- Phone at 4× throttle: title in 19 s, longest task 4.5 s, peak heap 191 MB, 0 errors through character creation and 30 s of play.
- Startup suite: see `TEST_RESULTS.md`.

**Failed attempts / corrections during the session (test scripts, not the game):**
- First startup-suite input check required 1 m of movement in 6 s. Software GL runs at about 1 fps, and the game clamps each frame's step, so the player walked 0.54 m. Changed to: measure idle drift first, hold the input 9 s, and require ≥ 0.25 m and 5× the idle drift. Real input is still required.
- First save comparison compared the live game with the save snapshot exactly. The clock (`t`) and continuously trained stats moved on by a fraction while the check ran (`t` 480.495 → 480.583). Changed to: the clock may only move forward by < 2 game hours, stats and skills may drift by < 0.05, and every other field must be identical.

**GitHub:**
- `sovereignacq/vita` held one commit (`676ff86`, README "# vita") with no common ancestor.
- Merged on `integration/github-sync` without rewriting history, then pushed `main` (fast-forward) and `develop` (`7b7b85a`).
- Checkpoint tags could not be pushed: the session git proxy answered HTTP 403. They stay local; the commit hashes are listed in `CHANGELOG.md`.
- Pre-push scan of all 74 blobs in history: no credentials, keys, tokens or e-mail addresses. The base64 assets produced false positives.
- A personal first name appeared in two code comments in `js/empire.js`. Reworded in the working tree; the older commits still contain it, because history was not rewritten.

**Published:**
- 1796671549-df56 (19:25 UTC) from `b05318a`. Rollback checkpoint `a88039f` / tag `checkpoint-v1796620710-48f9`.
- Required test 10 on df56: all 26 published sha256 equal the repo; fresh and safeguards PASS on the published bytes; the artifact viewer
  emulator showed the guard's engine box with "Try again" (the session cannot reach the CDN, and WebGL is off there).
- That viewer check found **VITA-BUG-0061**: the viewer's CSP `connect-src` blocks the guard's `fetch` probe, so a failed game file would
  have been blamed on the engine. Fixed with a module-script probe (`cab8856`), SG gained a missing-game-file check, SG and fresh
  re-run on the exact files (PASS), viewer re-checked (no CSP violation).
- 1796673153-086e (19:52 UTC) from `cab8856` (only `index.html` changed). Rollback checkpoint `b05318a` / tag `checkpoint-v1796671549-df56`.
- Created the Google Doc "VITA — Master Development Log, Patch History & Technical Progress" in My Drive, next to the concept
  document (which is unchanged): https://docs.google.com/document/d/1kHUfR7MVavxfWo9Ju_SqkTz6LsJCCz2hXq17g8PvxQg/edit. Built from the repository's markdown records by a script, so both say the same thing;
  read back and checked (all ten sections, versions 086e/df56, VITA-BUG-0001…0061).
- Legacy diagnostic browser scripts on the fixed build: 17/17 clean (details in `TEST_RESULTS.md` §3; `ui` re-run alone after a CPU-contention timeout, `money3` stopped on its known script assumption and its guarded copy ran 3× clean).
- The artifact's publish history gave every earlier version id and its publish time; recorded in `CHANGELOG.md` (feature content of
  the pre-git versions is still [missing]).

**Unresolved:**
- Real-device check (VITA-BUG-0060).
- The published game loading to the title inside the real viewer (CDN blocked and no WebGL in this session): NOT RUN.
- Pushing tags (proxy 403).
- Earlier commits still contain a personal first name in two `js/empire.js` comments (history not rewritten, by rule).
- `assets/anims.js` holds animation data derived from Mixamo in a public repository; the licence terms for redistributing it should be checked.

---

## Session — December 7, 2026 (morning): Phase 2 manual gameplay QA → version 1796620710-48f9
- Implemented and verified: VITA-BUG-0025 … 0043 (see `VITA_PROTOTYPE_AUDIT.md` → Phase 2).
- Results: desktop 61/61, phone 16/16, scenarios 57/57, phase2_core 31/31, life_core 50/50, population 25/25, perf 4/4, legacy browser scripts 16 clean + money3. money3 is a script assumption, explained in the audit.
- Architecture gap analysis against the external blueprint: `ARCHITECTURE_GAP_ANALYSIS.md` (no refactor).
- **Missed:** no startup memory test or throttled-CPU test existed, so the loading crash (VITA-BUG-0044) shipped in this version.
- Commits `24a90ac`, `a88039f`.

## Session — December 6–7, 2026: Prototype systems audit (Phase 1) → version 1796595803-6cfd
- Checkpoint before the audit: `5f89d27` (live 1796586584-17c9).
- Implemented and verified: VITA-BUG-0002 … 0023 (see `VITA_PROTOTYPE_AUDIT.md` §1–§6). Commits `a0464d4`, `d2e1852`; the published build was checkpointed as `a2bd213`.

## Sessions — before December 6, 2026: prototype build-out (no version control)
- The concept doc started December 2, 2026. The prototype was built over several sessions before the first git commit.
- Features from the task record are listed in `CHANGELOG.md` → "1796586584-17c9 and earlier".
- **[missing]** session dates, the artifact version ids published before 1796586584-17c9, test evidence, and failed attempts from those sessions. None were recorded in a surviving file.

---

## Phase tables (from PROGRESS.md, preserved)

### Systems audit phases (Phase 1)
| # | Phase | Status |
|---|-------|--------|
| 1 | Repository inspection & architecture audit | done: VITA_PROTOTYPE_AUDIT.md §1 |
| 2 | Shared entity state & event infrastructure (`js/life.js`) | done, node-tested |
| 3 | Character generation & identity validation | done, node-tested (tests/population.mjs) |
| 4 | NPC awareness, decisions, memory | done: perception and decisions node-tested; walker reactions wired |
| 5 | Health lifecycle (injury / unconscious / death) | done: bodies persist and stream back in |
| 6 | Crime incidents & witness reporting | done: Sim.crime witnesses come from perception |
| 7 | Police intelligence & dispatch | done: injured-officer state, suspect memory, recognition |
| 8 | Vehicle occupancy & controller fixes | done: seats, empty-car invariant, stop → secure → exit |
| 9 | Emergency medical response | done: drawn ambulances; crews kneel, treat, load; hospital stay |
| 10 | Carjacking & vehicle theft | done: real drivers, temperament reactions, ownership kept |
| 11 | Burglary & property theft | done: containers, transfer once, occupants, discovery, pawn |
| 12 | Searching & looting | done: down/dead bodies, real inventory, memory on waking |
| 13 | Persistence & save/load | done: life state and citizen records saved; reload in scenario test |
| 14-16 | Cross-system tests, performance, regression | done: scenarios 57/57, life_core 50/50, population 25/25, perf 4/4, legacy browser scripts 17/17 clean |

### Phase 2 items
| Priority | Item | Status |
|---|---|---|
| P0 | Police awareness of assaults; witness and victim reporting; suspect identification on scene | done; browser-tested by real key presses (phase2.cjs) |
| P0 | Officers react to an assault on police at the first hit; colleagues who saw or heard join | done, browser-tested |
| P0 | Phantom "Two detectives" prompt → warrant served by a real unit at the address on file | done, browser-tested |
| P0 | Weapon and inventory persistence (wall-clock autosave, save on hide/close, gun HUD at load) | done, browser-tested |
| P0 | Stop prompt outliving its officer (found by the tests) | done |
| P1 | NPC spawn clustering (interiors, doors, crews, street) | done; 8 browser loads with 0 overlaps |
| P1 | Mobile landscape minigames and prompts | done; emulated touch at 844×390 and 390×844, rotation mid-game |
| P1 | Emergency response ↔ investigation (on-scene identification) | done |
| P2 | Duplicate map names and markers; facility distribution | done; 0 repeated names, markers stable across reloads |
