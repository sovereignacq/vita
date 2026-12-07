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
| Live artifact version | **1796673153-086e** (commit `cab8856`): crash fix VITA-BUG-0044 + guard fix VITA-BUG-0061 |
| Previous versions | 1796671549-df56 (`b05318a`, crash fix); 1796620710-48f9 (`a88039f`, had the crash). Full list: `CHANGELOG.md` |
| Current priority | Real-device check of the fix (VITA-BUG-0060), then Phase B hardening (`ROADMAP.md`) |
| Rollback checkpoint | `b05318a` (local tag `checkpoint-v1796671549-df56`); before the crash fix: `a88039f` (`checkpoint-v1796620710-48f9`) |
| GitHub | `main` = production (the published build), `develop` = development; both pushed at the end of each session. Tags are local only (proxy 403) |
| Open bugs | see `KNOWN_ISSUES.md` (Open section) |
| Next steps | real-device check (A2) → B1 world invariants + event journal → B5 save v3 |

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
- See `CHANGELOG.md` → Unreleased.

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
