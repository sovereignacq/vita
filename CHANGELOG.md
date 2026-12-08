# VITA — Changelog (patch history)

Newest first. Each entry separates **attempted**, **implemented**, **verified** and **unresolved** work.
"Artifact version" is the claude.ai artifact version id of the published build. Rollback checkpoints are commits; checkpoint tags
are local (`git tag -l`) because this environment's git proxy refused tag pushes (HTTP 403). The tag-to-commit map is listed under each entry.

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
| 1796673153-086e | 2026-12-07 19:52 | `cab8856` — engine probe fix (live) |
