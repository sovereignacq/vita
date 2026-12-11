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

## Controlled Architectural Reconstruction (executive directive, December 11, 2026; DEC-015)
Approved by Christian: controlled reconstruction (no full rewrite), a temporary **freeze on new gameplay features**, no interim
build (the live build stays an experimental reference, its reliability limits stated for testers), embodiment reconstruction on
the roadmap. Decisions: DEC-005R, DEC-008, DEC-009, DEC-010 approved; DEC-011 refined; DEC-012 to DEC-015 decided.
Each step needs its own executive authorization. **Authorized now: R0 and limited R1 only.**

| Step | Content | Bugs | Status |
|---|---|---|---|
| **R0 Qualification** | real code loadable in Node (`js/clock.js`, `Sim.settleShift`, pure `js/rand.js`); seeded test runs; fixtures in the repo; no exit 0 on NOT RUN; one runner separating expected failures from regression checks; kernel pause categories with moving controls; baselines at 120 / 1,000 / 2,600 / 10,000 citizens | 0152, 0153, 0154, 0159 (baseline only) | In progress (this directive) |
| **R1 Emergency save protection** (DEC-005R stage P, DEC-012) | selected-revision binding; failed loads keep current and selected progress; one writer per profile with coordinated takeover; read-only secondaries; interrupted-write recovery; import bound to the staged bytes; nested validation of the reproduced case; deterministic legacy life ids | 0137, 0138, 0139, 0156 | In progress (this directive) |
| R2 Simulation foundation (DEC-008, DEC-011) | command admission (full pause, read-only phone), ordered event queue, commit-point saves, occurrence identities, tier-correct timers, Wants on events | 0131, 0132, 0140–0143, 0155, 0157, 0163, 0165 | Designed; not authorized |
| R3 Authoritative world state (DEC-009, DEC-013, DEC-014) | citizen store with mutation API and dirty tracking, stable ids and identity-preserving growth, one death transition, incident retention, witness provenance | 0144, 0146–0149, 0158, 0160–0162, 0164 | Designed; not authorized |
| R4 Permanent persistence (DEC-005R stage R) | IndexedDB revisions with a transactional head, chunked citizens, journal, migration gates, full fencing | 0150, 0138 (full) | Designed; not authorized |
| R5 Living world (embodiment reconstruction, former 4.1C) | whereabouts and embodiment registry, eligibility, journeys, nearby discovery and reporting | 0099, 0100, 0112, 0121, 0122, 0134, 0145 | Designed; not authorized |
| R6 Integration (DEC-010) | named seeded RNG streams saved with state, event journal, canonical snapshot hash, core import lint enforced | 0151 | Designed; not authorized |
| R7 Production qualification | performance and persistence at the four population levels; real-device acceptance | 0159 | Designed; not authorized |
| R8 Unreal portability proof | specification, data and test parity against the browser reference | — | Future; not authorized |

The earlier 4.1R plan (R0–R7, with interim R1b fixes) is superseded by this table; the R1b interim fixes for 0146/0148 are
withdrawn by DEC-013 (no temporary patches for incident retention and witness provenance). Report: `AUDIT_RECONCILIATION_4_1R.md`.

## Phase 4.1 — authorized December 10, 2026 (4.1A and 4.1B implemented on branch `claude/sweet-cray-zqn9ht`, final game files `4bacc22`; `develop` and `main` not updated; not published; engineering acceptance withheld after the Codex audit, see Phase 4.1R)

| Item | Fixes | Status |
|---|---|---|
| **4.1A: persistence foundation** (DEC-005, DEC-007) | VITA-BUG-0103 to 0108; 0130 | **Automatically verified** for the paths tested (Node and software-GL browser; see TEST_RESULTS.md). **Not accepted:** the Codex audit reproduced new non-atomic paths (VITA-BUG-0137, 0138, 0139) and the scale limit (0150). Real-device acceptance: open |
| **4.1B: simulation kernel** (DEC-006) | 0097, 0098, 0102, 0123; 0120 (partial); 0101 (first step) | **Automatically verified** (kernel suite 71 passed, 0 failed, 1 NOT RUN on `4bacc22`; TEST_RESULTS.md Phase 4.1B), with a test-integrity gap (0152: needs were not asserted). **Not accepted:** remaining leaks and timing defects 0131, 0132, 0143, 0155, 0165. Real-device acceptance: open |
| Reported real-device save problems | 0076, 0109, 0110 | Need Christian's device check, steps, or the VITA1 fixture |
| **4.1C (withheld by Christian, December 11, 2026): embodiment and citizen locations** | 0099, 0100, 0112, 0121, 0122, 0134 | Not started. Proposed to be folded into step R5 of the 4.1R plan |
| Remaining localized defects | 0113, 0115, 0124 to 0129, 0131 to 0133, 0135, 0136 | Not started |
| Concept coverage audit, one section at a time (`CONCEPT_COVERAGE.md`) | — | Not started |

**Recommended prerequisites for Phase 4.1C** (primary session, December 10; superseded by the Phase 4.1R plan below — kept for the record):
1. **Real-device acceptance of 4.1A and 4.1B by Christian** (checklist in DEVELOPMENT_LOG.md, December 10 session). This includes the VITA1 fixture and the storage-durability hypotheses H1–H4 (DEC-005).
2. **Fix the rest of VITA-BUG-0120:** a warrant served during sleep or skip must be answered by the person who is inside.
3. **Write ownership contracts before writing code:** `Embody.claim/release`, a `cit.loc` record and `whereIs`, so that one record decides where a citizen is (the 0099 and 0100 interfaces sketched by systems-architect). Also make the invariant "one body per citizen" fail on purpose today, and pass after 4.1C.
4. **Settle chases and confrontations on entering an interior** (0134), and gate the action keys while frozen (0132).
5. **Profile on a throttled CPU and on a phone** (`tests/perf_kernel.cjs`): save cost (0127), and street substeps on slow frames.
6. **Decide the remaining product questions:** whether speed 0 is a full pause for actions (0132), and the storage-management screen (deferred).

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
