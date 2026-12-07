# CLAUDE.md — working rules for VITA

Repository: https://github.com/sovereignacq/vita (the only official repository; never create another).
Playable build: https://claude.ai/artifact/UXj5a2GkV56PL1ZbcgEGNB (artifact slug `def0fd27-eb23-4f2b-8a1c-bcf2101882c0`).
Concept doc: https://docs.google.com/document/d/138WlA4exV5QBU9jeNMBkkfdMeqSlYvrMeTi1xJgBK6Y/edit.
Master Development Log (Google Doc): https://docs.google.com/document/d/1kHUfR7MVavxfWo9Ju_SqkTz6LsJCCz2hXq17g8PvxQg/edit (also in `DEVELOPMENT_LOG.md` → "Links").

## Context-recovery protocol

**At the start of every session**, before changing anything:
1. Read `DEVELOPMENT_LOG.md`: the dashboard at the top and the last session entry.
2. Read `KNOWN_ISSUES.md` (open bugs), `ROADMAP.md` (what is next) and the last entry of `CHANGELOG.md`.
3. Check `git log --oneline -10` and `git status`, and compare with the dashboard (live version, branch tips).
4. If the Google Doc log and the repo disagree, the repo is the record. Fix the Google Doc and note the fix.

**At the end of every session** (or before a long-running step that could be cut off):
1. Add a session entry to `DEVELOPMENT_LOG.md`: what was attempted, implemented, verified and left unresolved; next steps.
2. Update the dashboard, `CHANGELOG.md`, `KNOWN_ISSUES.md` and `TEST_RESULTS.md` for anything that changed.
3. Mirror the same entries into the Master Development Log Google Doc.
4. Commit, and push `develop` (and `main` when a build is published).

Maintain these records after every change, without being asked.

## Rules that do not change

- Never restart the project, discard earlier improvements, delete player saves, or revert unrelated features.
- Never fix a problem by shrinking the population, removing systems or disabling features.
- Never weaken a test assertion or bypass the real startup to make a test pass. A skipped test is reported as NOT RUN, never as passed.
- Report test-script changes separately from game fixes.
- Make a rollback checkpoint (a commit, plus a tag where the tooling allows) before every publish. Record the checkpoint in `CHANGELOG.md`.
- Git: no force-push, no rewriting published history, no deleting branches. Commit as `VITA dev <dev@localhost>`.
  Keep personal data (emails, real names) out of commits, code and docs.
- Design constraints from the concept doc:
  - no omniscient police, wanted stars or arbitrary police spawns: police act on what someone saw or reported;
  - no flattened global reputation;
  - no proprietary code or extracted copyrighted assets;
  - crew members are adults only; children are never gun targets; no selling to minors.
- Publishing to the artifact: only the game files (`index.html`, `js/`, `assets/`). Never publish `tests/`, `design/`, `tools/` or the `.md` docs.

## Practical notes

- Startup is staged (see `ARCHITECTURE.md`, "Startup sequence"). `window.__vitaBoot.report()` in the console shows stage timings, long tasks, memory samples and errors.
- Save key: `localStorage.vita_save_v2`. A backup goes to `vita_save_v2_prev`, and an unreadable save is kept in `vita_save_v2_unreadable`. Loading never deletes a save.
- Storefront signs: 7,979 unique names. Do not create one texture per name at build time (that was VITA-BUG-0044). Names are streamed near the camera by `signStream()` in `js/world.js`.
- Browser tests run on software GL at about 1 fps: use generous timeouts and log progress; never block on an indefinite wait.
