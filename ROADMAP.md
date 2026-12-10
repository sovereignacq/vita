# VITA — Roadmap

Source of the phases: `ARCHITECTURE_GAP_ANALYSIS.md` §10, which has the full reasoning, risks and exit criteria. This file tracks their status.
Order: restore reliability → hardening (no visible behaviour change) → systems → presentation → UE5 track. No phase rewrites the project.
Each phase keeps every existing test green and adds its own.

## Now

| Item | Status |
|---|---|
| **P0 startup crash (VITA-BUG-0044) + startup safeguards** | **Done**: published in 1796671549-df56; guard message fix (VITA-BUG-0061) in 1796673153-086e |
| Master Development Log (Google Doc) + repo docs + GitHub sync | Done |
| Real-device acceptance of 1796673153-086e (17 checks) | **Passed** (December 7, 2026; recorded in DEVELOPMENT_LOG.md) |
| **Phase 3: NPC intelligence, character coherence, combat state stabilization** (VITA-BUG-0062 to 0074) | **Done**: published in 1796700742-0656 (December 8, 2026); manual acceptance checklist with the user; see CHANGELOG.md |
| **Phase 4: living world, immersion and simulation integrity** (VITA-BUG-0076 to 0095, 0073) | **Implemented and tested in software GL** (December 8, 2026); see CHANGELOG.md for the published version. Not done: off-screen simulation levels, family routines beyond home presence, services beyond barber/diner/college/Drift (ARCHITECTURE §9.9) |
| **Real-device acceptance of Phase 4**: save after closing the app, Continue, pause menu, police, family from character creation, Drift, rooms, water, clothing | Needs the user's device (checklist in DEVELOPMENT_LOG.md, Phase 4 session) |
| **A2. Real-device check** on a phone (portrait and landscape) and on a desktop with a real GPU: frame time, loading time, minigame layout, save after closing the tab | Needs the user's device (VITA-BUG-0060) |

## Deferred by decision (Christian, December 10, 2026)
- A storage-management screen (sort by size, bulk delete with confirmation, per-life folders), DEC-007. Deferred as non-critical UI; the core save hierarchy is done in Phase 4.1A.
- An optional accessibility setting so that the phone or the map pauses the game, DEC-006. To be considered later; by default the phone and the map do not pause.

## Phase 4.1 — candidates (not authorized; awaiting Christian)
Order proposed in DECISIONS.md. Each item needs authorization before work starts.

| Item | Fixes | Status |
|---|---|---|
| **Release blockers: save safety** (DEC-P04) | VITA-BUG-0103, 0104, 0105, 0106 (P0); 0107, 0108 | Not started |
| One simulation step for the game and the tests (DEC-P01) | 0097, 0098, 0102 | Not started |
| Embodiment registry and citizen locations off-screen (DEC-P02) | 0099, 0100, 0112 | Not started |
| State owners and evidence ledger (DEC-P03, roadmap B1/B2) | 0101, 0049 | Not started |
| Reproduce the user's reported items | 0109 to 0111, 0114, 0116 to 0119 | Blocked on steps or the device save |
| Localized defects | 0113, 0115 | Not started |
| Concept coverage audit, one section at a time (`CONCEPT_COVERAGE.md`) | — | Not started |

## Phase A — finish Phase 2 QA
- A1. Phase 2 desktop and mobile runs, regressions, reports, publish: **done** (1796620710-48f9).
- A2. Real-device check: **open** (above).

## Phase B — hardening (no visible behaviour change)
| Item | Fixes / enables | Status |
|---|---|---|
| B1. World invariants (`assertWorld()`) + event journal | Sequence assertions in tests | Not Started |
| B2. Evidence ledger; detective canvass visits instead of the random evidence roll | VITA-BUG-0048, 0049, 0054 | Not Started |
| B3. Wire Notoriety (recognition, doors that open and close) | — | Not Started |
| B4. Tuning tables in `js/data/tuning.js` | Shared data for the UE5 track | Not Started |
| B5. Save v3: schema version + migration chain, two-slot write, size budget test, one item model | Builds on the crash-fix safeguards (backup slot, validation) | Partially Implemented (Phase 4: schema 3, checked writes, generations, slots, archives; one item model and a size budget test remain) |
| Schedules that wrap past midnight | VITA-BUG-0024 | Not Started |
| Startup budget test in CI-style runs (memory at the title, longest task on a throttled CPU) | Prevents a repeat of VITA-BUG-0044 | Partly done (`tests/startup.cjs` T12 + memprobe) |

## Phase C — systems
| Item | Fixes | Status |
|---|---|---|
| C1. Physical evidence items (casings, blood, footage) | — | Not Started |
| C2. Physical stash raids and pulled-over traffic stops | VITA-BUG-0050, 0051 | Not Started |
| C3. Activity grammar + derived gang stance | — | Not Started |
| C4. Officer escalation (draw, cover, warn, fire; children never targets; crew adults only) | VITA-BUG-0052 | Not Started |
| C5. A unit recovers its patrol car after its officer is downed (or a tow) | VITA-BUG-0073 | Done (Phase 4) |

## Phase 4 follow-ups
| Item | Status |
|---|---|
| Off-screen simulation levels (stepped far citizens, not only schedule-derived) | Not Started |
| Family routines (shared meals, errands together, children's schedules once the city has children) | Not Started |
| Business services beyond the barber, diner, college and Drift (gym, clinic, bank…) reworked to the staffing model | Not Started |
| Profile startup at 6× CPU throttling: which task grew since 1796700742-0656 (VITA-BUG-0096) | Not Started |
| Test improvement: the GPU memory checks (`phase4_leak.cjs`, `phase4_e2e.cjs` I) count every geometry the renderer has uploaded, so new streets seen for the first time read as growth. Assert on geometry no longer reachable from the scene instead (the measure `phase4_leakdiag.cjs` reports), and keep the current checks for comparison | Not Started |

## Phase D — character and presentation
| Item | Status |
|---|---|
| Pending from the pre-git task list: character patch (clothes edges, hairline, coats) | Partially Implemented (Phase 4 garment drape, VITA-BUG-0092; hairline not touched) |
| Pending from the pre-git task list: de-block visuals (rounded buildings and cars, Drive models) | Partially Implemented |
| D1. Diet and training drive the body morphs | Not Started |
| D2. Wardrobe slots and overlays (tattoos, scars, injuries) | Not Started |
| D3. Barber and mirror; the look feeds witness descriptions | Not Started |
| D4. Trait and mood idles; per-bone layered animation | Not Started |

## Phase E — UE5 production track (separate project)
E1 port the simulation contracts and tests; E2 the character milestone; E3 StateTree for embodiment. Not started; not in this repository.

**Not planned, by design:** wanted stars, karma or global reputation, heat-driven spawn tables, police who know without being told, units that appear without travelling.
