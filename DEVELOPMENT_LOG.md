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
| Live artifact version | **1796700742-0656** (commit `c887415`): Phase 3, NPC combat state, officer recovery, faction-aware witnesses, character coherence (VITA-BUG-0062 to 0072, 0074) |
| Previous versions | 1796673153-086e (`cab8856`, passed the user's 17 real-device checks); 1796671549-df56 (`b05318a`, crash fix); 1796620710-48f9 (`a88039f`, had the crash). Full list: `CHANGELOG.md` |
| Current priority | **The user's manual acceptance of the Phase 3 build 1796700742-0656** (checklist in the latest session entry). Then VITA-BUG-0073. VITA-BUG-0060 stays Open for desktop GPU, other devices and long sessions |
| Rollback checkpoint | live build `c887415` (local tag `checkpoint-v1796700742-0656`); previous live build `cab8856` (`checkpoint-v1796673153-086e`, the one to roll back to); `b05318a` (`checkpoint-v1796671549-df56`); before the crash fix `a88039f` (`checkpoint-v1796620710-48f9`) |
| GitHub | `main` = production (the published build), `develop` = development; both pushed at the end of each session. Tags are local only (proxy 403) |
| Open bugs | see `KNOWN_ISSUES.md` (Open section) |
| Next steps | the user runs the Phase 3 manual checklist → triage any reports (new IDs from VITA-BUG-0076) → fix VITA-BUG-0073 → Phase B hardening |

---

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
