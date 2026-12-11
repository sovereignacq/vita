# VITA — Concept Coverage Matrix

This file maps each approved requirement of the VITA Concept Document to:
- its implementation;
- its dependencies;
- its verification status;
- its acceptance criteria.

Concept Document: https://docs.google.com/document/d/138WlA4exV5QBU9jeNMBkkfdMeqSlYvrMeTi1xJgBK6Y/edit. Section numbers (§) follow that document.

**State of this file (December 10, 2026): structure and initial entries only.**
- No full concept audit has been done yet (none was authorized).
- The rows below come only from findings already verified in the repository records: `KNOWN_ISSUES.md`, `TEST_RESULTS.md`, `DEVELOPMENT_LOG.md`, and the read-only specialist reviews of December 10, 2026.
- Every section not yet audited is marked **Not audited** in the section index. That means its coverage is unknown, not that it is missing.

## Rules
1. **Status words** (from CLAUDE.md, exactly):
   - Not started
   - Designed
   - Implemented
   - Partially functional
   - Automatically verified
   - Manually verified
   - Accepted
   - Deferred
   - Blocked
2. **No status without evidence.** Each status cites a test file and result, a log entry, an inspected screenshot, or an acceptance report.
   - *Implemented* only means the code exists.
   - *Accepted* means Christian accepted it on a real device, for a named build. Acceptance of an older build does not carry over to a later build that changed the behaviour.
3. **Open defects keep a row from being complete.** A row with an open P0 or P1 defect cannot be *Accepted*.
4. **Never delete a row.** A requirement that is dropped or postponed becomes *Deferred*, with whose decision it was and why.
5. **Concept changes come first.** When the Concept Document changes, update the affected rows in the same session.
6. **Row IDs are permanent:** `CC-NNN` for concept requirements, `ENG-NN` for engineering requirements from CLAUDE.md.

## Requirement matrix

Columns:
- **ID** and **§**: the row ID and its Concept Document section.
- **Requirement**: what the concept asks for.
- **Implementation**: where it lives in the code.
- **Depends on**: other rows or systems it needs.
- **Status**: one of the status words above.
- **Evidence**: what supports the status.
- **Acceptance criteria**: what must be true to accept it.
- **Open defects**: related open `VITA-BUG-` entries.

| ID | § | Requirement | Implementation | Depends on | Status | Evidence | Acceptance criteria | Open defects |
|---|---|---|---|---|---|---|---|---|
| CC-001 | 2 | **Mesh Rule.** Everything meshes: one shared world, systems connected, nothing contradictory | All modules; `ARCHITECTURE.md` §2 lists ownership | All | Partially functional | Phase 2 shared-state audit (`VITA_PROTOTYPE_AUDIT.md` P2.2); `ARCHITECTURE_GAP_ANALYSIS.md` §9.1; independent review of December 10, 2026 | Each kind of state has one owner and one writer API. Cross-system events go through one journal. An invariant check (`assertWorld`) passes in long soak tests | 0097, 0098, 0099, 0100, 0101 |
| CC-002 | 15 | **Police act on what someone saw or reported.** No omniscient police, wanted stars or arbitrary spawns | `js/life.js` (perception, dispatch); `js/game.js` `Sim.hooks.perceive`, `updatePolice` | CC-001, CC-005 | Automatically verified (build 1796782298-e584) | `tests/phase4_police.cjs` A–E (VITA-BUG-0078, 0079 Fixed — Verified). Accepted on a real device for **1796673153-086e** (December 7, 2026: witnesses react; police respond to witnessed crimes and to an attacked officer). The later regressions 0078/0079 were fixed afterwards; **not re-accepted on a device since** | Officers respond only to perceived or reported events, on foot and in cars. Behaviour stays correct across pause and save/load. Real-device acceptance of the current build | 0097 (chases keep running while paused), 0101 (evidence writers) |
| CC-003 | 9 | **Relationships run on two meters, affection and trust,** earned through play and not exploitable | `js/sim.js` `talk()`, social acts | CC-001 | Partially functional | Conversation farming fixed: VITA-BUG-0085 Fixed — Verified (`phase4_world.mjs`, `phase4_e2e.cjs` F) | Repeated acts have diminishing returns. No money loop through relationships. Verified by an adversarial test | 0115 (gift exploit) |
| CC-004 | 9, 14 | **The household chosen at character creation exists in play** (partner, family, home) | `js/sim.js` `buildHousehold`, household code (lines 62–127) | CC-005 | Partially functional | VITA-BUG-0081 Fixed — Verified headless only (`phase4_family.mjs` 38/38). The character-creation screens were not driven in a browser | Household members exist, persist, live in a home that fits the household, and follow routines. Real-device acceptance | 0111, 0112, 0113, 0114 |
| CC-005 | 34 | **The people of Sterling are persistent.** NPC existence does not depend on rendering distance (also CLAUDE.md "Simulation intelligence") | `js/people.js` (walkers, `citizenState`), `js/life.js` (far units), `js/game.js` interiors | CC-001 | Partially functional | Population exists before arrival (Phase 1). Life-simulation units keep a continuous position (`life.js` `travel`). Walkers do not: independent review of December 10, 2026 | One body per citizen at all times. A citizen followed off-screen is where the simulation says. Interiors hold the people who went in | 0099, 0100, 0112 |
| CC-006 | 10 | **School is played,** not a rabbit hole | Education course (Phase 4) | — | Automatically verified | VITA-BUG-0087 Fixed — Verified (`phase4_e2e.cjs` E) | Sessions with questions; XP from marks; unlock rules hold. Real-device acceptance | — |
| CC-007 | 13 | **Drift rideshare on the phone**, with a real driver and car | Drift driver (Phase 4, VITA-BUG-0086) | CC-005, traffic | Partially functional | VITA-BUG-0086 Fixed — Verified (`phase4_visual.cjs`; `phase4_e2e.cjs` A, D; screenshots inspected). The user reports the car passing through objects (0117, not reproduced) | The driver comes from off-screen, waits, and drives without passing through objects. Real-device acceptance | 0117 |
| CC-008 | 28 | **Gangs form a relationship web** with colours, and membership persists | `js/gangs.js` `affiliations()` / `restoreAffiliations()` | Persistence (ENG-01) | Automatically verified (persistence of membership only) | VITA-BUG-0082 Fixed — Verified (`phase4_world.mjs`) | The rest of §28 is **not audited** | — |

### Engineering requirements (from CLAUDE.md, not concept sections)
These are tracked here so that release readiness can be read in one place.

| ID | Requirement | Implementation | Status | Evidence | Acceptance criteria | Open defects |
|---|---|---|---|---|---|---|
| ENG-01 | **Saves are never lost or silently replaced.** Every recovery path works; loading never deletes a save | `js/saves.js`, `js/sim.js` save/load, `js/game.js` exits | Partially functional (Phase 4.1A fixed 0103–0108 for the paths tested; the Codex audit reproduced two more P0 paths, VITA-BUG-0137 and 0138, plus 0139 and 0150; December 11, 2026) | Phase 4 resilient saves (`tests/phase4_save.cjs`). Persistence review of December 10, 2026 found 4 source-confirmed P0 paths | No P0 or P1 save defect open. Failure-injection tests pass for quota, blocked storage, two tabs, malformed import and a newer schema. Real-device acceptance | **0076, 0103, 0104, 0105, 0106**, 0107, 0108, 0109, 0110 |
| ENG-02 | **Pause stops the whole simulation,** and time speed applies to every simulation tier | `js/game.js` `Pause` holds, `simStep()`, `worldStep()` | Partially functional: the frame and the tests freeze the main tiers (Phase 4.1B, `tests/phase41_kernel.cjs` K1–K5, K8), but jump and other commands act at speed 0, a time skip runs under the pause-menu hold (reproduced, `tests/audit41r/browser_p1_04_pause.cjs`) and the suite did not assert needs (VITA-BUG-0152). Christian decided speed 0 is a full pause (DEC-011). Not accepted on a device | Phase 4.1B: named pause holds; one `simStep` for the frame and the tests; street at ×1 with the clock and far tier scaled. Gaps: VITA-BUG-0131 (wants and seam still tick while frozen), 0132 (action keys at speed 0), 0133 | Nothing in the simulation changes while paused (tested). All tiers use one time scale. The tests drive the same step as the game | 0097, 0098, 0102 |
| ENG-03 | **Save hierarchy: lives are separate from one life's saves** (Christian, December 10, 2026; DEC-007). Loading an earlier save of the same character never uses an Earlier Lives place; protected progress is never deleted silently; storage use is shown | `js/saves.js` tiers, `usage()`; Load game | Automatically verified for the core (`tests/persist_core.mjs` section R: R2, R5, R8; 194 passed, 0 failed); the storage-management screen is Deferred (Christian: defer non-critical UI) | `tests/persist_core.mjs` section R | Same-life loads ×10 use no Earlier Lives place; at a limit the player chooses what to delete; only rolling generations are removed automatically | VITA-BUG-0130 |
| ENG-04 | **Time speed follows the situation** (Christian, December 10, 2026; DEC-006): automatic ×1 during combat, pursuit, driving, encounters and emergencies involving the player; acceleration kept for daily activities; the phone and map do not pause; the pause menu freezes everything | `js/game.js` `speedCap()`, pause holds | Partially functional: implemented (Phase 4.1B, `speedCap()`, HUD `#capTag`); driving, chase, police stop, firing and at-home ×30 automatically verified (K9); drawn responders' phase timers still run at ×speed (VITA-BUG-0155, reproduced); release after a firing response not measured (NOT RUN: the police response is still live); not accepted on a device | `tests/phase41_kernel.cjs` K1, K9, K10 | The rules in DEC-006, each tested | VITA-BUG-0097, 0102 |

## Section index (coverage by Concept Document section)
"Not audited" means no requirement rows have been written for that section yet.

| § | Section | Rows | Coverage |
|---|---|---|---|
| 1 | The Pitch | — | Not audited (no testable requirement expected) |
| 2 | Pillars (Story sandbox, Mesh Rule) | CC-001 | Partial |
| 3 | The AAA Standard | — | Not audited |
| 4 | Core Systems (world, look, control, characters, build, careers, economy, played police, second jobs, crime doctrine, minigames) | — | Not audited |
| 5 | Traits, Stats, and the Body | — | Not audited |
| 6 | Survival | — | Not audited |
| 7 | In-Game Social Media | — | Not audited |
| 8 | Fame and Notoriety | — | Not audited |
| 9 | Relationships | CC-003, CC-004 | Partial |
| 10 | Education | CC-006 | Partial |
| 11 | Skills | — | Not audited |
| 12 | Healthcare | — | Not audited |
| 13 | Transit | CC-007 | Partial |
| 14 | Housing Insecurity | CC-004 | Partial |
| 15 | Crime | CC-002 | Partial |
| 16 | Online — Tiered Servers | — | Not audited (outside the browser prototype's scope unless decided otherwise) |
| 17 | Mods | — | Not audited (outside the browser prototype's scope unless decided otherwise) |
| 18 | Business Model | — | Not audited (outside the browser prototype's scope unless decided otherwise) |
| 19 | Port Sterling — The Launch City | — | Not audited |
| 20 | Why It Wins | — | Not audited (no testable requirement expected) |
| 21 | Parked Ideas | — | Not in scope (parked by the concept) |
| 22 | Physics — Natural, Not Scripted | — | Not audited |
| 23 | The Nemesis System | — | Not audited |
| 24 | Animals & Activities | — | Not audited |
| 25 | Mechanics & Controls | — | Not audited |
| 26 | Decisions — Figured Out | — | Not audited |
| 27 | The Ritual Layer | — | Not audited |
| 28 | Gangs | CC-008 | Partial |
| 29 | Commerce & Break-Ins | — | Not audited |
| 30 | The Cars — Roster | — | Not audited |
| 31 | The Weapons — Roster | — | Not audited |
| 32 | Combat — Five Schools | — | Not audited |
| 33 | Focus — Time, Trained | — | Not audited |
| 34 | The People of Sterling | CC-005 | Partial |
| 35 | Style — Wardrobe, Hair, Jewelry | — | Not audited |
| 36 | The Trained Body | — | Not audited |
| 37 | Awareness | — | Not audited |
| 38 | Sound | — | Not audited |
| 39 | Accessibility and Settings | — | Not audited |
| 40 | Photo Mode | — | Not audited |
| 41 | Patient Simulation | — | Not audited |
| 42 | The Drug Trade | — | Not audited |
| 42b | The Organization | — | Not audited |
| 43 | Incoming Ideas — Scratchpad | — | Not in scope (scratchpad) |

## How to extend this file
- Audit one section at a time. List its requirements as rows, with code references and evidence.
- A full audit is a separate, authorized assignment. The `systems-architect` agent can draft rows read-only; the primary session verifies them before recording.
