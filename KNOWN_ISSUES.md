# VITA — Master Bug Tracker and Known Issues

IDs are permanent: `VITA-BUG-NNNN`, never reused, never deleted. Resolved bugs stay listed with how they were resolved.
Status values: **Open** · **In Progress** · **Fixed — Verified** (automated or input-driven test) · **Fixed — Unverified** · **Won't Fix** · **Historical — details missing**.
Severity (scale set by the creative director on December 10, 2026):
- **P0**: irreversible save loss, destructive save replacement, failed recovery mechanisms and other release-blocking data-integrity failures; also anything that blocks play.
- **P1**: major simulation, architecture, gameplay and testing-integrity defects.
- **P2**: significant localized defects.
- **P3**: minor defects.

Entries before VITA-BUG-0097 were rated on the earlier scale (P0 = blocks play); they are re-rated when next worked on.

Verification terms for open entries: **source-confirmed** (visible in the code at the cited lines), **reproduced** (made to happen in the game or a test), **reported** (seen by the user, not yet confirmed).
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
| VITA-BUG-0075 | P3 | Intermittent: once in a startup-suite run (T7, phone portrait), after Continue the player did not move under a touch drag (0 m), with no page error, stable frames and the save intact | Seen once on December 8, 2026 in the full `startup.cjs` run on the Phase 3 build; not reproduced in the re-runs that followed. Cause not determined: the run had no diagnostic. Not known whether it is the game (input held, e.g. by a panel or a lock) or the test (touch events lost at about 1 fps). `startup.cjs` now records the player's state when a movement check fails | Investigate on next occurrence (diagnostic in place) |
| VITA-BUG-0076 | **P0** | After exiting, the save was not recognised and Continue was disabled (Phase 4 obs. 6) | In Progress: resilient saves, generations, backups, export/import and a title screen that says *why* there is no save are built and tested (`phase4_save.cjs` 23/23); the device-side cause is **not confirmed**. Full entry: Resolved → Phase 4 | Phase 4.1A (December 10, 2026): the persistence foundation is rebuilt and automatically verified (see 0103–0108, DEC-005). **Not confirmed fixed on a device**: real-device acceptance by Christian is required; the cause on the device (origin change on republish, storage clearing, two copies of the app) is still a hypothesis (DEC-005 H1–H4). |
| VITA-BUG-0096 | P3 | Startup at the slowest CPU setting (6× throttled, phone landscape) is slower than 1796700742-0656: title +0.6 to +5.6 s, longest task +0.5 to +2.7 s across three comparisons; desktop and 4× unchanged | Found by the Phase 4 before/after timings (TEST_RESULTS Phase 4 §4). Cause not investigated; the stage timings at normal speed are within 100 ms of the live build. Every 6× run still passes its startup checks. Not a real-device observation | Profile the 6× startup (which task grew); ROADMAP B |
| VITA-BUG-0097 | P1 | The pause menu and speed 0 freeze only part of the world: walkers, traffic, police, arrests, grudges, red lights and gig checks keep running; at ×6/×30 police units move faster but walkers and traffic stay at ×1 | Source-confirmed, not reproduced. `js/game.js` `frameInner` 1818, 1848–1852; `updatePolice` 1318–1337. Includes the user's audit observation 4. Details below | Phase 4.1B (DEC-006): named pause holds; one `simStep` stops everything while frozen; the street runs at ×1 at every speed with the clock and far tier scaled; drawn units at street dt. Automatically verified: `tests/phase41_kernel.cjs` K1–K5, K7, 71 passed, 0 failed, 1 NOT RUN (`tests/phase41_kernel-results-41b.log`). Not accepted on a device |
| VITA-BUG-0098 | P1 | Test-integrity: the step the browser tests drive (`worldStep`) is not the loop the game runs (ignores the pause menu, skips grudge, red-light and gig checks, scales arrests differently) | Source-confirmed. `js/game.js` `worldStep` 2010–2013 vs `frameInner` 1818–1852. Details below | Phase 4.1B: `frameInner` and `worldStep` call the same `simStep` (`__vita.simCalls()`), and a test hold stops the real loop from double-stepping. Automatically verified by `phase41_kernel.cjs` K5 (clean run, `tests/phase41_kernel-results-41b.log`). Older suites are now driven through the real path; their test-script consequences are listed in TEST_RESULTS.md |
| VITA-BUG-0099 | P1 | One citizen can have two bodies: people placed in an interior never get `cit.body`, so the street can draw the same person as a walker, and two cached rooms can hold the same person | Source-confirmed, not reproduced. `js/game.js` `populateInterior` `add()` 757; `js/people.js` `spawnNear` 410–411. Details below. Codex P1-06 (December 11): interior bodies never claim `cit.body` re-confirmed at HEAD (`js/game.js` ~963); street spawning of jailed citizens is VITA-BUG-0145 | Embodiment registry (ARCH GAP §9.7)  |
| VITA-BUG-0100 | P1 | A citizen's whereabouts are not kept off-screen: a walker removed from view forgets where they were, and who is inside a building follows the timetable, not who walked in | Source-confirmed, not reproduced. `js/people.js` `remove` 524, `spawnNear` 402–411, `w.arrived` 450 never read. Breaks the CLAUDE.md simulation-intelligence rule. Details below. Codex P1-06 (December 11): `remove()` discards the destination and the respawn rolls a new one, re-confirmed by `tests/audit41r/sim_p1_06.mjs` (destination lost) | Far-tier location record  |
| VITA-BUG-0101 | P1 | Shared state has no owners: case evidence `ev` is written at 14 places in 5 modules; systems are joined by 27 single-slot callbacks and 8 functions patched over in `game.js` | Source-confirmed. Details below | Phase 4.1B, first step: `Sim.addEvidence` is the only writer of case `ev`, with a capped ledger (`tests/kernel_core.mjs` grep proof). The other ownership contracts and the event bus remain open (Phase 4.1C) |
| VITA-BUG-0102 | P3 | Closing any panel clears the pause (`closePanel` sets `menuPause = false`) | Source-confirmed. `js/game.js` 336. Details below | Phase 4.1B: `closePanel` never releases a hold; Esc, pad B and touch close resume only from the pause menu itself (review F1). Automatically verified by `phase41_kernel.cjs` K4a–K4d (clean run, `tests/phase41_kernel-results-41b.log`) |
| VITA-BUG-0103 | **P0** | A failed save is ignored on three exits: Load game (which promises the game "is saved first and kept"), Settings → Save & quit, and Export. Progress since the last good save is lost without warning | Source-confirmed, not reproduced (needs a storage failure). `js/game.js` `chooseLoad` 390, `sQuit` 1538, `exportMenu` 395. Details below | **Fixed — Verified (automated, Phase 4.1A, commit 3a788f3)**: every exit goes through `guardedExit` (Stay / Export / Leave without saving); `tests/phase41_save.cjs` failexit (software GL) and `tests/persist_core.mjs`. Real-device acceptance pending. |
| VITA-BUG-0104 | **P0** | A full store deletes every rolling backup and the previous save, and the save still fails; earlier-life archives are never cleaned up | Source-confirmed, not reproduced. `js/saves.js` `put` 32–35, `writeMain` 44–46, `archive` 73–74. Details below | **Fixed — Verified (automated, Phase 4.1A)**: only redundant rolling generations may be evicted, only when that can make room, and evictions are undone if the write still fails; PREV and archives are never evicted; archives capped at 6 (`archive-full`). `persist_core.mjs` C/D sections, R. Not tested against real Chromium/Safari quota. |
| VITA-BUG-0105 | **P0** | An imported code that is valid JSON but malformed passes `checkSave`, becomes the main save, then fails to load; automatic recovery is never tried and the error panel says the save "has not been changed" | Source-confirmed, not reproduced. `js/sim.js` `checkSave` 408–414, `applySave` 424; `js/saves.js` `importText` 78–80; `js/game.js` 117–121. Details below | **Fixed — Verified (automated, Phase 4.1A)**: full structural `checkSave` with field paths; imports are staged, started for real, and committed only after a successful start. `phase41_save.cjs` import; `persist_core.mjs`. |
| VITA-BUG-0106 | **P0** | Two open copies of the game (tabs or windows of one origin) overwrite each other: the last one to save or close wins, with no warning | Source-confirmed, not reproduced. `js/game.js` 1272–1278; `js/saves.js` `writeMain` 41–49; no `storage` listener or lock in `js/`. Details below | **Fixed — Verified (automated, Phase 4.1A)**: revisioned compare-and-swap commits, `storage` event marks a stale window, which cannot overwrite; `phase41_save.cjs` twotabs. Limit: a window of the old live build writes no session id and cannot be detected. |
| VITA-BUG-0107 | P1 | A save made by a newer build is silently relabelled as the current schema, and the next autosave drops the fields this build does not know | Source-confirmed, latent (no schema-4 build exists). `js/sim.js` `migrate` 434. **Must be fixed before the first build that raises `SCHEMA`.** Details below | **Fixed — Verified (automated, Phase 4.1A)**: a newer-schema save is refused, never relabelled or overwritten; `phase41_save.cjs` newer. |
| VITA-BUG-0108 | P1 | The copy of an unreadable save is kept only once, bypasses `saves.js`, ignores a failed write, and still says "The unreadable copy was kept" | Source-confirmed, not reproduced. `js/sim.js` `load` 428–430. Weakens the VITA-BUG-0046 guarantee. Details below | **Fixed — Verified (automated, Phase 4.1A)**: unreadable copies go through `saves.js` with a verified write (up to 2), the message says truthfully whether it was kept, and a main that could not be kept aside is protected from being saved over. `persist_core.mjs` E9, R1. |
| VITA-BUG-0109 | P1 (provisional) | Failed backup imports (user, audit request, obs. 2) | Reported, not reproduced. Import was only tested with codes the game exported itself. Details below | Phase 4.1A: import now normalises paste debris, accepts files, reports field paths and is staged before commit (automated, simulated mobile). The user's failing code has not been supplied, so the reported failure is **not reproduced and not confirmed fixed**. |
| VITA-BUG-0110 | P1 (provisional) | Autosave selection problems (user, audit request, obs. 3) | Reported, not reproduced. Possible contributors: 0106, 0107. Details below | Phase 4.1A: Continue now picks the highest committed revision, with recovery and skip rules (automated). **Not confirmed fixed**: the reported steps are still unknown. |
| VITA-BUG-0111 | P1 (provisional) | Starting partners disappear (user, audit request, obs. 5) | Reported after the VITA-BUG-0081 fix, not reproduced; verified headless only. Possible regression of 0081. Details below | Needs steps |
| VITA-BUG-0112 | P2 | Family members stay where they are (user, audit request, obs. 6) | Confirmed gap: family routines were never built (`ARCHITECTURE.md` §9.9); the missing far-tier location (0100) is the underlying cause. Details below | ROADMAP Phase 4 follow-ups |
| VITA-BUG-0113 | P2 | A "With family" start can put five people in a one-bedroom home (user, audit request, obs. 7) | Source-confirmed. `js/sim.js` 64: the home is picked only from `projects` or `apartment` lots, regardless of household size | — |
| VITA-BUG-0114 | P3 | Who owns or rents the household home is unclear in play (user, audit request, obs. 8) | Reported. `S.house` and `S.lease` are separate fields, and nothing in the game explains them | — |
| VITA-BUG-0115 | P2 | Relationships can be bought: "Give them $50" adds affection and trust on every use with no limit, and "help" can then pay more than the gift cost (user, audit request, obs. 9) | Source-confirmed. `js/sim.js` `gift` 314, `help` 316–317; `gift` is not in `SOCIAL_ACTS` (334) | — |
| VITA-BUG-0116 | P3 | Apartments have no walled bathroom (user, audit request, obs. 11) | Partly a confirmed gap: houses, condos, ranches and mansions get one (`js/interiors.js` 93–95), apartments do not | — |
| VITA-BUG-0117 | P2 | The Drift car passes through objects (user, audit request, obs. 12) | Reported, not reproduced. The Drift car follows the road graph; its collision with parked cars and props is not tested | Needs steps |
| VITA-BUG-0118 | P2 | The player can walk on water (user, audit request, obs. 13) | Reported, not reproduced. Walking checks `M.walkable` (`js/game.js` 544), and the water plane is at y = −0.6 (`js/world.js` 160) | Needs a location |
| VITA-BUG-0119 | P2 | Entering and leaving buildings behaves inconsistently (user, audit request, obs. 14) | Reported, not reproduced. There are two entry systems: seamless walk-in rooms (`updateSeam`) and loaded interiors with a cut. Related to 0099 | Needs steps |
| VITA-BUG-0120 | **P1** | A warrant is never served while the player is inside a non-seamless interior (projects, mansions, small lots); tests could not see it | Source-confirmed by the primary session, not reproduced: in the live frame `checkArrest` runs only in the street branch (`js/game.js` 1969, inside the `else` at 1933); the test helper `worldStep` calls it unconditionally (2123). A production/test divergence (VITA-BUG-0098 class) | Phase 4.1B: the warrant check runs in every interior (`phase41_kernel.cjs` K6 PASS in a real frame). **Still open (partial)**: a warrant visit during sleep or skip resolves as "nobody home" while the player is asleep there, and the neighbour message compares interior-local and world coordinates (`game.js` ~1632; review F5, source-confirmed, not reproduced). Also (re-review N1, P2, source-confirmed, not reproduced): at ×30 the warrant officer stays on scene for about 1.2 real seconds and `checkArrest` checks every 2 s, so the knock at home is missed about 40% of the time. Fix: check at once while an open warrant incident is on scene at the player's lot (an LF host hook), and test K6 at ×30 |
| VITA-BUG-0121 | P2 | Household drift: moving in rehouses only the partner; an eviction leaves members' homes unchanged | Found by systems-architect (December 10, 2026), not re-verified by the primary session and not reproduced. Mesh Rule: `S.house` and members' `home` can disagree | Phase 4.1C ownership contracts |
| VITA-BUG-0122 | P2 | Business ownership (`L.owner`) is regenerated at boot (`js/people.js` ~313), so ownership changes made in play may not survive a reload | Found by systems-architect, not re-verified, not reproduced | Phase 4.1C ownership contracts |
| VITA-BUG-0123 | P2 | Simulation effects scheduled with wall-clock `setTimeout` (e.g. `js/game.js` 837/850 masked arrival, and several more listed in DEC-006) run during pause and ignore time acceleration | Source-confirmed (systems-architect line list; 837/850 checked by the primary session). VITA-BUG-0097 class | Phase 4.1B: about 12 wall-clock effects are converted to `later()`/`simWait` on simulation time; visual-only timers are kept. Automatically verified by `phase41_kernel.cjs` K8, where the masked arrival waits through pause (`tests/phase41_kernel-results-41b.log`) |
| VITA-BUG-0124 | P3 | A window that set the current main aside for a new life is told "this life was saved in another window" when another tab saves the old life during intake; nothing is lost, the wording is wrong | Found by independent review of 4.1A (F7.1), source-confirmed by the reviewer | Word the stale panel by lifeId |
| VITA-BUG-0125 | P3 | During an import trial, the story's `startStep` save shows a "Couldn't save … still being tried" toast although the import then commits | Review F7.2 (`js/story.js` 68), source-confirmed by the reviewer | Suppress the toast for the `trial` code |
| VITA-BUG-0126 | P3 | Deleting the "Import not started yet" row while its commit is pending leaves the window unable to save until reload | Review F7.3 (`js/saves.js` remove/STAGED), source-confirmed by the reviewer | Refuse deleting STAGED while a trial is running |
| VITA-BUG-0127 | P3 | Save I/O per autosave roughly doubled (PREV written and read back on every commit); opening the pause menu fully validates every stored record | Review F6. Measured in software-GL Chromium (`tests/perf_kernel.cjs`): `Sim.save` mean 2.4 ms, max 5.5 ms (base 1.1 / 1.7 ms). Not measured on a phone | Coalesce commits < 1 s apart; cache list validation by hash |
| VITA-BUG-0128 | P3 | The write check is partial (only name, look, t required), so a record the load check would reject can be committed; the partial mode exists for test harnesses | Review F3 (`js/sim.js` checkWrite), source-confirmed. Testing-integrity smell | Make test harnesses build full states; one rule for read and write |
| VITA-BUG-0129 | P3 | A zero-width space pasted *inside* a quoted value (e.g. a name) survives import; the name differs invisibly | Primary session, by design of the emoji-safe `normaliseCode` | Accept, or strip only U+200B/FEFF inside strings |
| VITA-BUG-0130 | P2 | Loading a slot or backup always files the current game under "Earlier lives" (at most 6), so a player who loads slots often is soon asked to delete one before loading again | Found by independent review of 4.1A (F2), source-confirmed and reproduced in Node (`tests/persist_core.mjs` R5b). Deliberately left this way: an attempted fix (rotating same-life copies through the rolling backups) deleted saves automatically and broke the promise "your current game is kept" (re-review N1), so it was withdrawn. Nothing is lost; the cap asks the player to choose | **Decided by Christian (December 10, 2026), DEC-007:** lives are separated from the saves of one life. Implemented in `ed60213`/`a725d4d`: same-life loads go to Kept progress (10 per life, keep-full prompt); the Earlier Lives limit counts other lives; storage use is shown. Automatically verified in Node (`persist_core.mjs` R2, R5, R8). The storage-management screen is Deferred by his decision |
| VITA-BUG-0131 | P2 | While the world is frozen, `ST.update` (wants), `updateSeam` and the HUD arrival check still run, so a want can be granted during pause (for example after a phone purchase) | Independent review of 4.1B, source-confirmed, not reproduced | Move into `simStep` or gate them on `Pause.frozen()` Raised to P2 by Codex P1-04 (story progression runs in the render path outside the held step); part of the command-admission work |
| VITA-BUG-0132 | P1 | At speed 0 (the `user` hold) Q (punch), E (enter or interact) and G (mask) still act, and `Sim.crime` can be recorded while the world is frozen. The player can no longer walk at speed 0 (a behaviour change) | Independent review of 4.1B, source-confirmed | Gate the action keys on `Pause.frozen()`, or decide that speed 0 is a pause like the menu **Decided by Christian (December 11, 2026, Phase 4.1R directive): speed 0 is a full simulation pause** (movement, combat, interactions, physics, NPCs, needs, progression and timers frozen; camera, settings, save management and permitted interface operations stay available), enforced by gameplay command admission and pending-effect execution. Reproduced in the browser: jump at speed 0 sets vy 4.2 and awards 0.2 Movement XP (`tests/audit41r/browser_p1_04_pause.cjs` P1-04a) Because `updatePlayer` does not run at speed 0, `player.y` stays 0 and every press pays: **unlimited Movement XP farming** (exploit) |
| VITA-BUG-0133 | P3 | `updateSeam` runs outside `simStep`, so the tests cannot drive seamless interiors through `worldStep` | Independent review of 4.1B | Move it into `simStep` when it is safe for streaming |
| VITA-BUG-0134 | P2 | A chase or confrontation that started in the street stays unresolved while the player is in a non-seamless interior (the street tier is not stepped there); the cap now ignores it, but the chase itself resumes when the player leaves | Review F2, source-confirmed. The behaviour is older than 4.1B; the cap side is fixed in `de07453` | Settle the chase (escaped, with evidence) and the confrontations on entering |
| VITA-BUG-0135 | P3 | A minigame refused because another is running returns `null`, which callers read as "take it straight"; on a police stop's "Twist free" that means an arrest without input from the player (`js/game.js` ~1563) | Re-review of the 4.1B fixes, source-confirmed, rare | Return a distinct "busy" value and let callers retry |
| VITA-BUG-0136 | P3 | Esc on the "Imported" panel or on a stale-window panel that appears unprompted now opens the pause menu instead of resuming play | Re-review of the 4.1B fixes, source-confirmed | Release the menu hold when such a panel is closed by Esc |
| VITA-BUG-0137 | P0 | Loading the Backup (PREV) or an Older backup loads a different save or destroys the chosen one: the pre-load save rotates PREV, then `promote` re-reads the key; with the main write failing, MAIN and PREV both end on the newer save and no copy of the chosen one remains, while the message says nothing was overwritten (Codex P0-01) | Reproduced (Node, real modules): `tests/audit41r/p0_01_backup_load.mjs` ($200 chosen, $300 loaded; $200 nowhere). `js/game.js` `chooseLoad` ~569-574, `js/saves.js` `promote` 220, `put(PREV)` 129 before MAIN 133 | Bind the choice to the record's text/hash; refuse if changed; copy a PREV/generation source aside before rotating; long term DEC-005R immutable revisions |
| VITA-BUG-0138 | P0 | Two windows can both report a successful save while one window's progress survives nowhere: the conflict check and the MAIN write are separate steps (Codex P0-02) | Reproduced at protocol level (Node, two module instances, interleaved): `tests/audit41r/p0_02_concurrent_windows.mjs`. Whether real browsers interleave this way is a hypothesis (per-renderer storage caches). `js/saves.js` 115-133 | Re-read MAIN and `vita_rev` immediately before writing (narrows); single-writer lock (Web Locks) or IndexedDB transaction (closes) — DEC-005R |
| VITA-BUG-0139 | P1 | Import: one shared staging key lets one window commit another window's import; nested state is validated only shallowly (`S.life.pend:[null]` passes, commits, then `Life.update` throws every frame, a permanently broken life) (Codex P1-01) | Reproduced (Node): `tests/audit41r/p1_01_import_staging.mjs`. `js/saves.js` STAGED 22, `commitImport` 259; `js/sim.js` `checkSave` 478; `js/life.js` 375 | Per-session staging token/hash; element-level validation; a detached simulation tick before promotion |
| VITA-BUG-0140 | P1 | A time skip changes causal outcomes: the clock (and hourly ticks, autosaves) advance over the whole span before life events run, so a casualty reported in 1.75 min by stepping is reported after 180 min by a skip and dies (Codex P1-02) | Reproduced (Node, seeded): `tests/audit41r/sim_p1_02.mjs`. `js/game.js` `advance` 698-701, `skip` 705, `lifeSkip` ~2219; `js/life.js` 364-378 | Ordered event processing: advance to min(next event, target); life update inside each slice (DEC-008 proposal) |
| VITA-BUG-0141 | P1 | Overnight shifts: a player working a valid 23:00 shift is fired at midnight (third strike) and an on-time overnight shift with 0 strikes still earns a strike; a mid-shift save holds 0 jobs while the shift still pays (Codex P1-03, plus case 2) | Reproduced (Node): `tests/audit41r/sim_p1_03.mjs`. `js/sim.js` 171-176, 265-266; `js/game.js` `doShift` ~1139-1143 | Shift occurrence identity (shiftDay, in-progress flag); pay against the job id; settle in one step |
| VITA-BUG-0142 | P1 | Arrest is not atomic: the case is closed and the warrant cleared before the 6-hour skip that autosaves; a reload at that point leaves the player free, with no sentence, job loss or fine (Codex P1-03) | Source-confirmed (browser-only path). `js/game.js` ~1491-1493 | Pending-sentence record committed first and resumed on load |
| VITA-BUG-0143 | P1 | Command admission: an activity time skip (TV, sleep…) runs while the pause-menu hold is active; the clock advanced 60 min with the menu open (Codex P1-04) | Reproduced through a test hook (software-GL browser; `doAct` called directly with the menu open): `tests/audit41r/browser_p1_04_pause.cjs` P1-04b. Keyboard and gamepad are blocked while a panel is open (`js/game.js` 257, 319). Plausible player paths, not reproduced: Escape during the 500 ms fade; touch buttons (`js/game.js` 279 has no panel check). `js/game.js` `skip` 705 takes its own hold without checking existing holds | Gameplay command admission layer: refuse or queue time-advancing commands while any hold other than their own is active |
| VITA-BUG-0144 | P1 | Autonomous citizen changes are lost on save/reload: only a sparse set of citizens is saved, and `storyProgression`/birthdays do not mark changes (job, breakup, age revert) (Codex P1-05) | Reproduced (Node, fresh process): `tests/audit41r/sim_p1_05.mjs`: 2,371 of 2,600 changes lost (26 jobs, 4 breakups, 2,341 ages). `js/sim.js` 276, 389-396, 413 | Authoritative citizen store with dirty tracking; age derived from a birth day (DEC-009 proposal) |
| VITA-BUG-0145 | P1 | Street spawning embodies citizens who are in jail or at work: the `spawnNear` fallback accepts any non-home state (Codex P1-06) | Reproduced (Node): `tests/audit41r/sim_p1_06.mjs` (43 of 768 spawns were jailed). `js/people.js` 410 (`spawnFromDoor` 420 checks `jailed`) | Shared eligibility rules in the embodiment registry (with 0099, 0100) |
| VITA-BUG-0146 | P1 | The incident list cap deletes open incidents: adding #61 when the first closed entry is at index 51 removed 51 open incidents (Codex P1-07) | Reproduced (Node): `tests/audit41r/sim_p1_07.mjs` (a). `js/life.js` 192 | Evict only closed, unreferenced incidents, oldest first |
| VITA-BUG-0147 | P2 | A witness's pending call is dropped if they are knocked out before it falls due and never comes back (Codex P1-07) | Reproduced (Node): `tests/audit41r/sim_p1_07.mjs` (b). `js/life.js` 376-377, `wake` 384-388. Whether they should call after waking is partly a design question | Defer the call while unconscious |
| VITA-BUG-0148 | P1 | Omniscient discovery: the hourly finder of an unreported casualty is drawn from the whole city (a citizen at home 4 km away) (Codex P1-07; concept rule: knowledge is earned) | Reproduced (Node): `tests/audit41r/sim_p1_07.mjs` (c). `js/life.js` 412-415 | Finders only from citizens whose schedule/journey puts them near the scene (spatial index) |
| VITA-BUG-0149 | P1 | Population size is not identity-stable: generating 10,000 instead of 2,600 changes names, homes, workplaces, jobs and kinship of existing ids; saves overlay citizens by array index (Codex P1-08) | Reproduced (Node): `tests/audit41r/sim_p1_08.mjs` (320 names, 306 homes, 339 workplaces, 334 jobs, 664 kin). Latent while the population is fixed at 2,600 (`js/game.js` 95). `js/people.js` 310-338; `js/sim.js` 495-498 | Stable persistent ids, seeded per id/lot, city seed and size in the save; refuse or migrate a mismatched save |
| VITA-BUG-0150 | P1 | Saves fail at intended scale: one whole-world localStorage record must fit twice (MAIN + PREV) in ~5 M chars; 10,000 citizens × 1 memory (3.0 M) or 2,600 × 16 memories (3.7 M) cannot save a second time (Codex P1-09) | Reproduced (Node, real serializer, 5 M quota model): `tests/audit41r/p1_09_scale.mjs`. At 2,600 × 1 memory saves work (0.78 M). Not measured in a real browser in this session (Codex reports real Chromium) | Incremental citizen storage; DEC-005R |
| VITA-BUG-0151 | P1 | Unreal portability is unproven: simulation modules import three.js/DOM-bound code, gameplay uses unseeded `Math.random`, near and far responders advance in different modules and time domains (Codex P1-10) | Source-confirmed (`js/sim.js` imports 2-20; `js/people.js` 2-26; `js/life.js`). See the 4.1R architecture evaluation | Engine-independent simulation core boundary (DEC-010 proposal) |
| VITA-BUG-0152 | P1 | Test integrity: the kernel pause suite labels `S.stats` as `needs` (needs were never asserted) and does not assert injury or health while frozen (Codex P1-11) | Source-confirmed: `tests/phase41_kernel.cjs` `Q.snap` 42, `CATS` 99. A corrected copy was run (results in TEST_RESULTS.md Phase 4.1R) | Snapshot `S.needs`, add stats/injury/health to the frozen categories, with a moving control |
| VITA-BUG-0153 | P1 | Test integrity: `tests/persist_core.mjs` exits 0 when fixture groups are NOT RUN, and its real-save fixtures (live build e584, a2bd213) live only in a session scratchpad, so a fresh checkout skips them and still passes (Codex P1-11) | Source-confirmed: `tests/persist_core.mjs` 33, 338, 408-410 | Commit the fixtures under `tests/fixtures/`; exit non-zero when a required group is NOT RUN |
| VITA-BUG-0154 | P2 | Test integrity: the warrant check stops at the knock (K6/K6b); the execution (arrest or no-show outcome) is never asserted (Codex P1-11) | Source-confirmed: `tests/phase41_kernel.cjs` K6 | Assert the warrant's outcome |
| VITA-BUG-0155 | P2 | Drawn responders' phase timers run at ×speed: an officer goes investigating→securing after 70 street s at ×1 but 2.4 s at ×30, contrary to DEC-006 (Codex P2-01) | Reproduced (Node): `tests/audit41r/sim_p2_01.mjs`. `js/game.js` 410 passes `dt*k` to `LF.update` for every unit | `LF.update(farDt, streetDt)`; drawn units on street dt |
| VITA-BUG-0156 | P2 | One legacy character fills several Earlier Lives places: each load of a pre-4.1 record assigns a new random `lifeId`, while older records group by a name+look fingerprint (Codex P2-02) | Reproduced (Node): `tests/audit41r/p2_02_legacy_lives.mjs`. `js/sim.js` 534; `js/saves.js` `lifeOf` 104 | Deterministic legacy id equal to the fingerprint |
| VITA-BUG-0157 | P2 | Completed Wants saved before their 2.5 s replacement timer runs block all three slots after reload (Codex P2-03) | Reproduced (Node, real story.js): `tests/audit41r/sim_p2_03.mjs` (0 active Wants). `js/story.js` 99-100, 108 | Prune done Wants on load/roll, or expire them by game time |
| VITA-BUG-0158 | P2 | A deceased partner of the player stays married and keeps contributing household income ($216 next day) (Codex P2-04) | Reproduced (Node): `tests/audit41r/sim_p2_04.mjs`. `js/life.js` 181 (player partner id −2 not handled); `js/sim.js` 273 | One `endPartnership` transition for both sides, including the player |
| VITA-BUG-0159 | P2 | Performance is not qualified at population scale: `tests/perf_life.mjs` uses 1,400 citizens (the game boots 2,600); synchronous route searches, whole-world save serialization and full-population scans are unmeasured at 2,600 and 10,000; frames over 66 ms lose simulated time (Codex P2-05) | Source-confirmed (`tests/perf_life.mjs` 6; `js/game.js` 2019 clamp) | Qualification suite at 120/1,000/2,600/10,000 citizens (TEST_RESULTS / ROADMAP 4.1R) |
| VITA-BUG-0160 | P2 | Second death path: `storyProgression` sets `alive=false` without `die()`: no health record, widowing or bereavement | Source-confirmed by simulation-engineer (4.1R); `js/sim.js` 396 | One death transition |
| VITA-BUG-0161 | P2 | A `storyProgression` job change can take an officer or paramedic off their roster while saved unit crews still list them | Source-confirmed by simulation-engineer (4.1R); `js/life.js` 284-289 | Citizen store mutation API updates rosters |
| VITA-BUG-0162 | P3 | `storyProgression` gives a retired 77-year-old the job 'staff' while the role stays 'retired' | Source-confirmed by simulation-engineer (4.1R) | Same mutation API |
| VITA-BUG-0163 | P3 | `doShift` lateness line `j.misses = Math.max(0, j.misses)` has no effect | Source-confirmed by simulation-engineer (4.1R); `js/game.js` ~1141 | Decide the intended lateness rule |
| VITA-BUG-0164 | P3 | Dating pairs ignore kinship, so siblings placed for the player could be paired | Source reading only (simulation-engineer), not reproduced | Exclude kin in pairing |
| VITA-BUG-0165 | P2 | `Sim.save()` runs inside `advance()`, so a time skip commits a snapshot with the clock and needs advanced but the life tier not. After a reload, hourly ticks do not repeat (`lastHourAbs` is reset at `js/game.js` 239), but the first `LF.update` applies the gap in one lump, so responder movement during the skip is lost. Exposed only if the page dies before the next save (`advance` and `lifeSkip` run in the same task) | systems-architect (4.1R), source-confirmed at `js/game.js` 700; severity and wording corrected by independent review | Save only at commit points between events (DEC-008 proposal) |

## Open findings of December 10, 2026: details

Sources:
- the two read-only specialist investigations of December 10, 2026: the persistence engineer (0103–0108) and the independent technical reviewer (0097–0102);
- the user's audit-request observations of December 9, 2026 (0109–0119), as classified in the audit package's `LATEST_GAMEPLAY_OBSERVATIONS_AND_OUTSTANDING_ISSUES.md`.

The primary session re-read the cited lines of every agent finding (game build at commit `eabba12`, live version 1796782298-e584) before recording it.

**Severity scale used here.** The scale was set on December 10, 2026. It is also given at the top of this file.

**Verification terms.**
- **Source-confirmed**: the defect is visible in the code at the cited lines.
- **Reproduced**: it has been made to happen in the running game or a test.
- **Reported**: the user saw it; it is not yet confirmed in code or reproduced.

**None of 0097–0119 has been reproduced. None is fixed.**

### Reconciliation with existing entries
| Existing | Relation |
|---|---|
| VITA-BUG-0076 (P0, In Progress, saves not recognised) | Re-reported by the user as "disappearing saves" (audit obs. 1). No new ID. 0103, 0104, 0106 and 0107 are code paths that can produce the same symptom; none is proven to be the device cause. |
| VITA-BUG-0077 (pause menu, resolved) | Its resolution says "time stops". 0097 shows only part of the simulation stops. The pause menu itself exists and works, so 0077 is not reopened; the remaining defect is 0097. |
| VITA-BUG-0081 (starting family, resolved) | 0111 is the same symptom reported after the fix. It gets a separate ID because the cause is not established; if it proves to be a regression of 0081, the two will be linked. |
| VITA-BUG-0092 (clothing, Fixed — Unverified) | Re-reported as "distorted clothing geometry" (audit obs. 10). No new ID. It stays Fixed — Unverified, and the re-report is noted here. |
| VITA-BUG-0046 (unreadable save, resolved) | 0108 is a gap in the preservation 0046 introduced. |
| VITA-BUG-0049 (random evidence growth) | It is one of the 14 uncontrolled evidence writers in 0101; 0101 is the structural defect behind it. |
| VITA-BUG-0083 / 0084 (stacking, staff identity) | These are symptoms of the same missing embodiment owner as 0099. Both stay resolved. |
| Audit obs. 4 (NPCs moving while paused) | Merged into 0097. No separate ID. |

### P0: save integrity

**VITA-BUG-0103: failed saves ignored on three exits (P0)**
- **Why P0:** irreversible save loss, and the game says the opposite ("Your current game is saved first and kept").
- **Evidence:**
  - `js/game.js` `chooseLoad` 390: `if (mode === 'play') { notePos(); Sim.save(); }`. The result is discarded; then `SV.promote` and `location.reload()`.
  - `js/game.js` 1538: `$('sQuit').onclick = () => { Sim.save(); location.reload(); }`.
  - `js/game.js` `exportMenu` 395: `Sim.save()` is unchecked, then `SV.exportText()` exports whatever is stored, which may be the stale previous save.
  - Only `leave()` (377–381) checks the result.
- **Consequence:**
  1. Storage is full or blocked when the player loads another life or quits.
  2. Everything since the last good save is lost. A toast is shown, but the reload removes it at once.
  3. Export hands out an outdated code labelled "This save".
- **Reproduction needs:** a storage write that fails (quota filled or `setItem` blocked), then Load game, Save & quit, or Export.
- **Verification:** source-confirmed; not reproduced. No test covers a failed save on these paths.

**VITA-BUG-0104: a full store deletes every backup and still fails (P0)**
- **Why P0:** the recovery mechanism destroys itself. Backups are deleted irreversibly even when deleting them cannot make the save fit.
- **Evidence:**
  - `js/saves.js` `put` 32–35. On `QuotaExceededError`, it loops, deleting each rolling generation and then `vita_save_v2_prev` until nothing is left, then returns an error. It never checks first whether freeing space could be enough.
  - `writeMain` 44–46 calls `put(free, cur); put(PREV, cur)`. Each can evict the other copy just written, and `PREV` duplicates the newest generation.
  - `archive` 73–74: one archive is added per new life, import and promote (each Load game of a slot or backup). No archive is ever removed.
- **Consequence:**
  1. After enough lives, imports and loads, the archives fill the browser's quota (about 5 MB; a save is about 109 KB per `TEST_RESULTS.md`).
  2. The next autosave deletes all rolling backups and the previous save, then fails.
  3. Only a stale main save remains.
- **Reproduction needs:** fill `localStorage` close to its quota (or create many archives), then autosave.
- **Verification:** source-confirmed; not reproduced.

**VITA-BUG-0105: a malformed import replaces the main save and defeats recovery (P0)**
- **Why P0:** the automatic recovery fails, the game shows a false message, and Continue stops working.
  - The previous save is archived first, so it can be recovered by hand from Load game → "Earlier life". Data is not destroyed, but recovering it requires the player to know where to look.
- **Evidence:**
  - `js/sim.js` `checkSave` 408–414 checks only `S.name` (string), `S.look` (truthy), `S.t` (number) and that `cit` is an array.
  - `js/saves.js` `importText` 78–80 archives the current save and writes the import to the main key without trying to apply it.
  - `js/sim.js` `applySave` changes `citizens` and then can throw, for example `for (const id of d.stolen || [])` at 424 when `stolen` is a number.
  - `js/game.js` 117: `Sim.load()` is not wrapped in `try`, so the Continue click does nothing.
  - With a bad `look`, the failure comes later inside `beginPlay`. `startFailed` then says the save "has not been changed".
  - `SV.newestAuto` is never consulted, because `checkSave` passed.
- **Reproduction needs:** an import code that is parseable JSON with a wrong-typed field (`"stolen":1`, `"look":1`). Such a code can come from a hand-edited code, or from a future build whose fields differ.
  - A truncated paste is **not** enough: it fails JSON parsing and is rejected safely.
- **Verification:** source-confirmed; not reproduced. `tests/phase4_save.cjs` only imports codes the game exported itself.

**VITA-BUG-0106: two open copies of the game overwrite each other (P0)**
- **Why P0:** destructive save replacement with no warning.
- **Evidence:**
  - `js/game.js` 1272 (`autosave`) and 1277–1278 (`saveNow` on `pagehide`, `visibilitychange`, `beforeunload`).
  - `js/saves.js` `writeMain` 41–49 writes unconditionally. It keeps the replaced save as a rolling generation only if more than 10 minutes have passed since that tab last made one (`GEN_EVERY`, line 16).
  - There is no `storage` event listener, `BroadcastChannel` or `navigator.locks` anywhere in `js/`.
- **Consequence:**
  1. The player plays in tab B for an hour while tab A sits in the background.
  2. Closing tab A writes its hour-old state over the main save.
  3. Continue then loads the old life. B's progress survives only if A happened to make a rolling generation at that moment.
- **Reproduction needs:** two tabs or windows of the same origin with the game loaded. It is unknown whether the Claude app's artifact viewer can hold two at once; a desktop or mobile browser can.
- **Verification:** source-confirmed; not reproduced.

### P1: save integrity (conditional or latent)

**VITA-BUG-0107: a newer build's save is silently relabelled (P1)**
- **Why P1 and not P0:** the consequence would be irreversible field loss, but the trigger cannot happen yet, because no build has `SCHEMA` above 3.
  - **Release gate:** this must be fixed before the first build that raises `SCHEMA`, or before any rollback across a schema change.
- **Evidence:**
  - `js/sim.js` `migrate` 434 sets `d.schema = SV.SCHEMA` without checking whether the save is newer.
  - `save()` (396) writes only the citizen fields this build knows.
  - `checkSave` and `SV.list` do not flag `schema > 3`.
- **Consequence:**
  1. After a rollback, the older build loads the newer save.
  2. Within 30 seconds it autosaves without the newer fields.
  3. Rolling generations push the last newer copies out after a few sessions.
- **Verification:** source-confirmed; latent.

**VITA-BUG-0108: the unreadable-save copy is kept once, and its message can be false (P1)**
- **Why P1 and not P0:**
  - It needs a second independent corruption, or a full store, on top of an existing failure.
  - The data at risk is already unreadable.
  - The main harm is the false statement "The unreadable copy was kept".
- **Evidence:** `js/sim.js` `load` 428–430.
  - It writes `vita_save_v2_unreadable` straight to `localStorage`, bypassing `saves.js`, and only if that key is empty.
  - A failed write is swallowed by `catch (e) {}`.
  - The copy is not shown in Load game, Diagnostics or Export.
- **Reproduction needs:** a corrupted main save on a nearly full store, or two corruptions in a row.
- **Verification:** source-confirmed; not reproduced.

### P1: simulation, architecture and testing integrity

**VITA-BUG-0097: pause and speed control only part of the simulation (P1)**
- **Evidence:** `js/game.js` `frameInner` 1818: `paused = mgActive || speed === 0 || menuPause` gates only `advance()` and `lifeFrame()`. Every frame, paused or not, on unscaled `dt`:
  - `walkers.update` (1848) and `traffic.update` (1850);
  - `checkArrest(dt)`, `staleStop`, `updatePolice(dt)`, `updateGrudges`, `checkRedLight` and `updateGig` (1852).
  - `updatePolice` (1318–1337) stops officers only for `mgActive`. During a chase, `chase.t` keeps counting; after 75 s the chase ends as "lost" and adds `ev += 1.5` to each case.
  - At ×6 and ×30, `lifeFrame(dt * speed)` steps life-simulation units at that speed while walkers and traffic stay at ×1.
- **Consequence:**
  - While "Time is stopped", people and cars keep moving (the user's audit obs. 4).
  - A chase can be lost, and evidence added, while paused.
  - At ×30, police cars race through traffic moving at ×1.
- **Reproduction needs:** open the pause menu on a street with walkers (any time), or during a chase (wait more than 75 s).
- **Verification:** source-confirmed; the user observed the moving-while-paused symptom; not reproduced in a test.

**VITA-BUG-0098: tests drive a different loop from the game (P1, testing integrity)**
- **Evidence:** `js/game.js` `worldStep` 2010–2013 is exposed as `window.__vita.worldStep` and used by `tests/phase2.cjs`, `phase3.cjs`, `phase4_e2e.cjs`, `phase4_police.cjs` and `scenarios.cjs`. Its comment says it runs "the same code the frame runs". Compared with `frameInner`, it:
  - ignores `menuPause`;
  - gates `checkArrest`/`staleStop` on `!paused` and scales them by `speed`;
  - skips `updateGrudges`, `checkRedLight` and `updateGig`.
- **Consequence:** tests can pass for behaviour the shipped loop does not have, and miss defects the shipped loop does have. No test covers pause.
- **Note:** the root cause is shared with 0097 (no single simulation-step function). It has its own ID because it is a test-integrity failure with its own acceptance check: the frame and the tests must call the same step.
- **Verification:** source-confirmed.

**VITA-BUG-0099: one citizen can have two bodies (P1)**
- **Evidence:**
  - `cit.body` is set only in `js/people.js` (`spawnNear` 411, `addAt` 514) and cleared in `remove` (524).
  - `js/game.js` `populateInterior`'s `add()` (757) builds a body with `P.makeHuman` but never sets `cit.body`.
  - Patrons come from `patronsAt` (`people.js` 377–379). The street spawners draw from the same people and check only `cc.body`, `inCar`, alive, jailed and health.
  - Seamless rooms are populated while the player is still outside (`updateSeam` → `openSeam`, 721–728). Up to 6 walk-in and 4 loaded rooms stay cached with their people (`cacheInterior` 677).
  - `avail()` (756) checks only within one interior.
- **Consequence:** the same named person can be seen seated in a diner and walking past its window, or in two nearby cached rooms.
- **Reproduction needs:** stand near an open walk-in shop with patrons; compare walker and patron identities. A headless identity check is possible.
- **Verification:** source-confirmed; not reproduced.

**VITA-BUG-0100: citizens' whereabouts are not kept off-screen (P1)**
- **Evidence:**
  - Citizens have no stored position. `js/people.js` `remove` (524) clears the body and writes nothing back, except for downed bodies (435).
  - `spawnNear` (402–411) draws a random citizen whose state is "out" and places them 140–200 m from the player.
  - `w.arrived = w.dest.id` (450) is never read. A walker entering a door is removed (457), and interiors fill from the timetable (`game.js` 764–773).
  - `ARCHITECTURE.md` §9.9 says far citizens are "derived from schedule … not stepped". Life-simulation units (`js/life.js` `travel` 324, `u.drawn`) do keep one continuous position; people do not.
- **Consequence:** someone followed into a bar is not inside, and reappears elsewhere minutes later. Witnesses, the nemesis system and household routines inherit the gap. This breaks the CLAUDE.md rule that existence never depends on rendering distance.
- **Reproduction needs:** follow one named walker to a door and enter.
- **Verification:** source-confirmed; not reproduced.

**VITA-BUG-0101: shared state with no owners or event bus (P1, architecture)**
- **Evidence:**
  - Case evidence `ev` is written directly at 14 places:
    - `js/game.js` 325, 1065, 1184, 1337, 1343, 1356, 1425, 1561 and 2038;
    - `js/life.js` 285 and 357;
    - `js/sim.js` 374;
    - `js/empire.js` 62;
    - `js/nemesis.js` 233.
  - `sim.js` `dayTick` turns `ev` into warrants, with no cap and no record of where evidence came from.
  - There are 27 single-slot callbacks (`LF.host.*`, `Sim.hooks.*`, `P.WH.*`, `P.TH.*`), all assigned in `game.js`.
  - Eight functions (`doAct`, `talkTo`, `enterLot`, `exitLot`, `togglePhone`, `enterCar`, `exitCar`, `postLoop`) are patched over at `game.js` 2085–2092 to feed the story system.
- **Consequence:**
  - Evidence that leads to a warrant cannot be traced.
  - A second listener for any hook silently replaces the first.
  - The simulation cannot run or be tested without `game.js`.
- **Verification:** source-confirmed (static count).

### P3

**VITA-BUG-0102: closing any panel unpauses (P3)**
- **Evidence:** `js/game.js` `closePanel` 336 always sets `menuPause = false`.
- **Consequence:**
  - Closing a panel reached from the pause menu, or one opened during pause, resumes the game without the player choosing Resume.
  - Combined with 0097, a police panel opened during pause (police keep running) unpauses the game when closed.
- **Verification:** source-confirmed.

### User-reported (December 9, 2026 audit request)
0109–0119 are as summarised in the Open table. For each, the next step is reproduction steps or a save from the user's device. Severities marked "provisional" will be re-rated once the cause is known.

The user's real-device save code (VITA1) was not available for the audit, so 0109–0111 cannot be investigated against it yet.

## Resolved

### Phase 4 — living world, immersion and simulation integrity (December 8, 2026)

Reported by the user after real-device play of 1796700742-0656 (the 15 observations in the Phase 4 brief); the rest were found while
investigating them. Details: `DEVELOPMENT_LOG.md` (Phase 4 session), `ARCHITECTURE.md` §9. Test evidence: `TEST_RESULTS.md` (Phase 4).
"Verified" here means automated or input-driven tests in headless Chromium (software GL) or node. **None of it is real-device acceptance yet.**

**Commits and published version.** All of these are in **1796782298-e584** (published December 9, 2026). Game commits:
- `73d5953`: VITA-BUG-0076, 0077, 0078, 0073, 0081 to 0093 (one combined Phase 4 commit);
- `8a9c763`: VITA-BUG-0079 (its message says 0078 by mistake; see CHANGELOG);
- `7a05db8`: 0080;
- `2fe6f71`: 0094;
- `99ff497`: 0095.

Test commits are listed in CHANGELOG.md.

| ID | Sev | Player observation | Root cause | Resolution | Status |
|---|---|---|---|---|---|
| VITA-BUG-0076 | **P0** | After exiting, the save was not recognised and Continue was disabled (obs. 6) | **Not confirmed on the device.** Code-side causes found: a save lives only in the storage of the browser or app that made it (the artifact viewer, another browser or a private window each start empty), and cleared site data removes it; the title screen then greyed out Continue with no explanation; a failed write was only warned about once; there was no way to move a save | `js/saves.js`: a save is checked before it is stored and read back after; rolling generations (`vita_gen_0..2`) plus `vita_save_v2_prev`; manual slots; earlier lives archived instead of overwritten; a metadata record (`vita_save_meta`) so the title screen says why there is no save (empty storage, blocked storage, or "a save for X was written on … and is gone"); saves on `pagehide`/`visibilitychange`; export/import code (`VITA1:`) | **In Progress**: code side Fixed — Verified (`phase4_save.cjs` 23/23); the real-device cause still needs the user's check |
| VITA-BUG-0077 | P1 | No save or pause menu (obs. 11) | Never built: Esc only closed panels | Pause menu (Esc or the Menu button): time stops, the player stops; Resume, Save game, Save to a slot, Load game, Export or import, Settings, Controls, Diagnostics, Return to title, Save and exit ("you can close this page") | Fixed — Verified (`phase4_save.cjs`) · December 10, 2026: the pause freezes only part of the simulation; see VITA-BUG-0097. |
| VITA-BUG-0078 | **P1** | A walking officer ignored an assault they witnessed (obs. 9) | `Sim.hooks.perceive` (game.js): an officer who only *heard* the fight (back turned, a few metres away) was added as backup but could never become the lead, because only `p.saw` could make the lead; their statement also said they had not seen who did it | An officer within 12 m with a clear line who hears a violent act turns to it: their witness record becomes "saw, turned", and they can lead (ranked after anyone who saw it directly). Officers 45 m away with their back turned still learn nothing (not omniscient) | Fixed — Verified (`phase4_police.cjs` A–D) |
| VITA-BUG-0079 | **P1** | A driving officer ignored an assault they witnessed (obs. 8) | Found by `phase4_police.cjs` E: the driver *did* see it and the car braked with lights on, but the same officer also "called it in"; dispatch picked the nearest unit on patrol, which was **their own car**, detached it from traffic to become the dispatch vehicle, and the stop ended as "lost" | `LF.host.engaged(u)`: dispatch (`nearestFree`, life.js) passes over a unit whose patrol car is stopped for its own officer (chase, boarding or stranded); the call brings the next car as backup | Fixed — Verified (`phase4_police.cjs` E: brakes, lights, officer gets out, seat empty) |
| VITA-BUG-0080 | P3 | — (found while investigating 0079) | When a patrol car detaches from traffic to answer a call, the old traffic record still listed its driver in the seat | The detached record's seats are cleared | Fixed — Unverified (one-line change; no test reads the detached record) |
| VITA-BUG-0081 | **P1** | The partner or family chosen in character creation did not exist in play (supplement) | "With family" / "With a partner" only set a label or relabelled an existing friend; no relatives were created, no two-sided partner record existed, and nothing about them was saved | `buildHousehold` (sim.js): real citizens are chosen (no one with kin or a partner first; never gang members, business owners or unhoused people), linked both ways (`kin`, `kinRel`, `partner = PLAYER`), given family memories, placed in the home (`S.house`), and saved. The Read previews and undoes exactly. Older saves are **not** given invented relatives: a "with family" life gets a one-time question instead | Fixed — Verified (`phase4_family.mjs` 38/38, headless); the intake screens with family chosen were not driven in a browser · December 9, 2026: the user reports starting partners disappearing; see VITA-BUG-0111. |
| VITA-BUG-0082 | P2 | — (found) | Gang affiliations were regenerated at every load, so a member recruited or a member who left in play reverted | `affiliations()` / `restoreAffiliations()` (gangs.js) save and restore membership exactly; a pre-Phase-4 save keeps the generated membership and records a migration | Fixed — Verified (`phase4_world.mjs`) |
| VITA-BUG-0083 | P2 | NPCs stand on top of each other (obs. 2) | Walkers on the same pavement segment were placed by path position only; nothing kept two bodies apart | `walkers.separate()` every frame (spatial hash): any two people closer than 0.75 m are pushed apart, half each; two at exactly the same spot are split in a direction fixed by their ids | Fixed — Verified (`phase4_e2e.cjs` H: 0 pairs within 0.35 m among 28–29 walkers in runs 3, 4 and 5; `phase2.cjs` overlap checks: 0 on top of each other at four loads) |
| VITA-BUG-0084 | P2 | The barbershop employee's identity was inconsistent (obs. 14) | Interior staff were taken from whoever was nearby when the roster was empty, so a different person "worked" there on each visit | `P.staffFor(L, hour, day)`: whoever is on shift → a roster member covering → otherwise one unemployed adult from nearby is **hired** (workplace, job title, shift and hire date saved), so the same person is there next time; the manager is the owner or a shift worker | Fixed — Verified (`phase4_world.mjs`; `phase4_e2e.cjs` C) |
| VITA-BUG-0085 | P2 | Conversations were repetitive and could be farmed (obs. 13) | `talk()` paid the same affection for every repeat without limit; small talk drew from a short fixed list; each exchange added a memory, pushing out important ones | Per-day talk log with diminishing returns and a cap; "you told me that one"; "somewhere to be" after a long chat; small talk from the moment (weather, hour, work, district, family, what they witnessed), never the same line twice in a row; a day's chat is one memory; memories that matter are never pruned | Fixed — Verified (`phase4_world.mjs`; `phase4_e2e.cjs` F) |
| VITA-BUG-0086 | P2 | Rideshare teleported the player (obs. 10) | Drift was a fade and a position change | A real Drift driver (a citizen with that job) drives from a few blocks away out of sight, waits at the curb (4 minutes, then a $3 no-show fee), drives you along the streets (ride along, or skip ahead with the car still driving), drops you at the curb, charges, and drives off | Fixed — Verified (`phase4_visual.cjs`, `phase4_e2e.cjs` A, D; rendered screenshots inspected) |
| VITA-BUG-0087 | P2 | Education was automatic (obs. 12) | "Take a class" skipped time and paid skill XP | A course: $60 a session (free when enrolled), questions in each session, XP from the marks (half when exhausted), six sessions with at least 50 % unlock a final exam; 75 % gives a certificate; progress is saved | Fixed — Verified (`phase4_e2e.cjs` E) |
| VITA-BUG-0088 | P2 | Dating, proposal, marriage and moving in could not be played through (supplement) | No proposal or wedding steps; moving in had no shared record | Talk options: ask them to move in, propose (engaged), marry at the courthouse; the same household record as character creation; saved | Fixed — Verified (`phase4_family.mjs`, headless) |
| VITA-BUG-0089 | P2 | A house used a studio interior (obs. 3) | One open-room layout for every home | Rooms by kind of home: an apartment has its own bedroom; a house, condo, ranch or mansion has a walled bedroom and bathroom (bigger ones a second bedroom), with doorways; project flats stay one room. Inner walls fold down when they block the camera | Fixed — Verified (rendered screenshot inspected; `phase4_visual.cjs`) |
| VITA-BUG-0090 | P3 | Windows intersected doors (obs. 4) | Windows are part of the facade texture, so they showed through around a door | Each door has a solid surround in front of the facade | Fixed — Verified (rendered screenshots of a shop, two houses and an apartment front inspected) |
| VITA-BUG-0091 | P3 | Water looked like recoloured ground (obs. 1) | A flat colour with no surface detail | A shared ripple normal map (one canvas texture), darker reflective material, scrolling with time and the camera | Fixed — Verified (rendered screenshot inspected) |
| VITA-BUG-0092 | P3 | Clothes looked like leotards (obs. 5) | Garment shells sat 4.5 mm off the body, so tops read as painted skin | Tops stand further off the body and drape below the waist (coats most) | **Fixed — Unverified visually**: rendered at street distance, tops and trousers read as separate garments, but a close inspection at this resolution was inconclusive; needs the user's eye · December 9, 2026: re-reported as "distorted clothing geometry"; still unverified. |
| VITA-BUG-0093 | P2 | NPCs wandered aimlessly (obs. 7) | At every corner a walker took a random turn | A destination from the person's schedule (work, an errand, a leisure place, home); greedy route toward it at most corners; at the door they go in; they give up after 7 minutes | Fixed — Verified (`phase4_e2e.cjs` B; logic in `people.js`) |
| VITA-BUG-0094 | P2 | — (found by `phase4_e2e.cjs` I, extended session) | NPC bodies that left the world were taken out of the scene but never disposed: each kept 6–10 geometries of its own and a bone texture (its skeleton) on the GPU, so memory grew with every person met (I: geometries 960 → 1,733, textures 181 → 294 over six moves across town) | `disposeCitizen()` (human.js) frees a body's own geometries and skeleton when it leaves the world, the interior, the character preview or the look editor; the uv / skin attributes every body shares are taken off for the dispose so their GL buffers survive | Fixed — Verified (`phase4_leak.cjs`: before FAIL, after PASS; bodies still drawn correctly, screenshot inspected) |
| VITA-BUG-0095 | P2 | — (found by `phase4_e2e.cjs` I run 5, while checking what was left after 0094) | Walk-in rooms (built when you pass an open shop's door, so you can walk in without a loading cut) were cached forever under `'s' + id`, and the loaded-interior cache dropped rooms past four without freeing them: every room kept its geometry, materials, canvas textures and its people's bodies for the rest of the session | Both caches are kept most-recently-used first and bounded (6 walk-in rooms, 4 loaded rooms); a room that falls out is freed by `disposeInterior()` (interiors.js) and its people by `disposeBody()`. The unit box, the colour-material cache and showroom cars are shared and left alone; the room you are in, or the open walk-in, is never dropped | Fixed — Verified (`phase4_leak2.cjs`: before FAIL, after PASS; 6 walk-in rooms cached after 40 different shops) |

Also resolved: **VITA-BUG-0073** (P3, open since Phase 3: patrol car left stopped after its officer is downed; found in the Phase 3 audit of `endChase`: a downed lead was released without a boarding step, and the car was left until it streamed out; planned then as ROADMAP C). A fit officer walks back and drives it; otherwise,
after 45 s out of the player's sight, a colleague collects it, lights off — never conjured in view. Fixed — Verified (`phase4_police.cjs` F).

Reopened: **VITA-BUG-0025** (Phase 2: assaulted civilians, police response) is marked *Reopened → resolved again in Phase 4* because the user saw
officers ignore a witnessed assault on 1796700742-0656. The root causes were new (0078, 0079), so they have their own IDs.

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
| VITA-BUG-0025 | P0 | Assaulted civilians: nobody called the police; the victim never reported (#1) | Fixed — Verified (Phase 2). **Reopened in Phase 4** (officers ignored a witnessed assault on 1796700742-0656); new root causes VITA-BUG-0078 and 0079, resolved again in Phase 4 |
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
