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
| **A2. Real-device check** on a phone (portrait and landscape) and on a desktop with a real GPU: frame time, loading time, minigame layout, save after closing the tab | Needs the user's device (VITA-BUG-0060) |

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
| B5. Save v3: schema version + migration chain, two-slot write, size budget test, one item model | Builds on the crash-fix safeguards (backup slot, validation) | Not Started (partly prepared) |
| Schedules that wrap past midnight | VITA-BUG-0024 | Not Started |
| Startup budget test in CI-style runs (memory at the title, longest task on a throttled CPU) | Prevents a repeat of VITA-BUG-0044 | Partly done (`tests/startup.cjs` T12 + memprobe) |

## Phase C — systems
| Item | Fixes | Status |
|---|---|---|
| C1. Physical evidence items (casings, blood, footage) | — | Not Started |
| C2. Physical stash raids and pulled-over traffic stops | VITA-BUG-0050, 0051 | Not Started |
| C3. Activity grammar + derived gang stance | — | Not Started |
| C4. Officer escalation (draw, cover, warn, fire; children never targets; crew adults only) | VITA-BUG-0052 | Not Started |
| C5. A unit recovers its patrol car after its officer is downed (or a tow) | VITA-BUG-0073 | Not Started |

## Phase D — character and presentation
| Item | Status |
|---|---|
| Pending from the pre-git task list: character patch (clothes edges, hairline, coats) | Not Started |
| Pending from the pre-git task list: de-block visuals (rounded buildings and cars, Drive models) | Partially Implemented |
| D1. Diet and training drive the body morphs | Not Started |
| D2. Wardrobe slots and overlays (tattoos, scars, injuries) | Not Started |
| D3. Barber and mirror; the look feeds witness descriptions | Not Started |
| D4. Trait and mood idles; per-bone layered animation | Not Started |

## Phase E — UE5 production track (separate project)
E1 port the simulation contracts and tests; E2 the character milestone; E3 StateTree for embodiment. Not started; not in this repository.

**Not planned, by design:** wanted stars, karma or global reputation, heat-driven spawn tables, police who know without being told, units that appear without travelling.
