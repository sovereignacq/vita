# VITA — Changelog (patch history)

Newest first. Each entry separates **attempted**, **implemented**, **verified** and **unresolved** work.
"Artifact version" is the claude.ai artifact version id of the published build. Rollback checkpoints are commits; checkpoint tags
are local (`git tag -l`) because this environment's git proxy refused tag pushes (HTTP 403). The tag-to-commit map is listed under each entry.

---

## [Unreleased → next publish] Startup crash fix and startup safeguards — VITA-BUG-0044 (P0)
- **Date:** December 7, 2026
- **Branch / commit:** `develop` (commit hash in `DEVELOPMENT_LOG.md` once committed)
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
- **Missing information:** the artifact version ids published before 1796586584-17c9, their dates, and per-change test results were not recorded in any surviving file, so they are not listed here.
