# Phase 4.1R — Independent Audit Reconciliation (December 11, 2026)

Investigation, reproduction, architectural evaluation and remediation planning only. **No game file changed in this phase.** Nothing is published and nothing is merged.

## 1. Repository checkpoint

| Item | Value |
|---|---|
| Codex audited | `2be0e9b` (Phase 4.1B in progress) |
| Final game files at the end of 4.1A/B | `4bacc22` |
| Game-file changes between the two | `js/game.js` and `js/sim.js` only, about 20 lines (review fixes F1–F6 and N1, evidence-ledger rounding); `js/saves.js`, `js/life.js`, `js/people.js` and `js/story.js` are unchanged |
| Reconciliation run on | branch `claude/sweet-cray-zqn9ht`; game files `4bacc22`; records and reproduction scripts committed on top (see `CHANGELOG.md`, Phase 4.1R) |
| Live build | **1796782298-e584**, unchanged; `main` and `develop` unchanged |

**Latest verified checkpoint:** game files `4bacc22`.
- It passes its own suites (TEST_RESULTS.md, "Phase 4.1B").
- Engineering acceptance is withheld: the reproductions below show open P0 and P1 defects on it.

## 2. Evidence kinds used

- **Reproduced (Node):** a deterministic script under `tests/audit41r/` drives the real modules. It exits 1 and prints `REPRODUCED`.
  - The scripts were written by persistence-engineer (`p*_*.mjs`) and simulation-engineer (`sim_*.mjs`).
  - The primary session reran every one.
  - **Four simulation scripts exercise copies of `js/game.js` code that Node cannot load:**
    - `sim_common.mjs` copies `advance` and `lifeSkip`;
    - `sim_p2_01.mjs` hard-codes `LF.update(dt*k)`;
    - `sim_p1_03.mjs` re-implements the end of `doShift`.

    The independent review compared these with `js/game.js` 698–705, 2219, 1141–1142 and 239 and found them faithful at `4bacc22`. They are not the game itself, so step R0 must make that code loadable before any of these scripts can serve as a regression test.
  - **Rates set by the scripts:** some rates follow from the setup. `sim_p1_06` jails 1% of citizens (43 of 768 spawns follows from that); `sim_p1_07` creates the 60 incidents itself; the P0-01 title variant forces a main-write failure (the realistic trigger is a read-back failure).
- **Reproduced (browser):** headless Chromium, software GL, the real game (`tests/audit41r/browser_p1_04_pause.cjs`).
- **Source-confirmed:** read at the cited lines at `4bacc22`, not executed.
- **Not reproduced** and **unverified** are stated where they apply.
- Nothing here is real-device evidence.

## 3. Codex finding reconciliation matrix

| Codex | Bug ID | Status at `4bacc22` | Evidence | Root cause (summary) | Resolved since audit? |
|---|---|---|---|---|---|
| P0-01 backup load destroys selection | **0137** (P0) | **Reproduced** | `p0_01_backup_load.mjs`: $200 chosen, $300 loaded, success reported, no key holds $200. Title variant with a refused main write: the same loss, while the message says "nothing was overwritten". With a real quota, the chosen save is loaded (not lost) | The selection is bound to a key, not to content. The pre-load save rotates PREV, `promote` re-reads by key, and `put(PREV)` runs before the MAIN write (`saves.js` 129–133, 220; `game.js` `chooseLoad`) | No |
| P0-02 concurrent windows | **0138** (P0) | **Reproduced at protocol level**; real-browser interleaving is a hypothesis | `p0_02_concurrent_windows.mjs`: both report ok, rev 2 ($2222) survives nowhere | Check-then-act on mutable keys; MAIN is not re-read before writing; no lock (`saves.js` 115–133) | No. The browser two-tab test covers only sequential writers. **P0 is provisional** until a two-context browser test shows the interleaving |
| P1-01 import | **0139** | **Reproduced** (both parts) | `p1_01_import_staging.mjs`: A commits B's import; `pend:[null]` commits, then `Life.update` throws every frame | One shared STAGED key; shallow nested validation (`saves.js` 22, 259; `sim.js` 478; `life.js` 375) | No |
| P1-02 skip changes survival | **0140** | **Reproduced** | `sim_p1_02.mjs`: stepping reports in 1.75 min and the victim reaches hospital; a skip reports at 180 min and the victim dies | The clock, hourly ticks and autosaves advance over the whole span before `lifeSkip`, which takes the bleed in one lump (`game.js` 698–705, ~2219; `life.js` 364–378) | No |
| P1-03 fired while working | **0141**, **0142** | 0141 **reproduced**, plus a wider case: every on-time overnight shift earns a strike. 0142 (arrest gap) **source-confirmed** | `sim_p1_03.mjs` | No shift occurrence identity; settlement at the midnight `dayTick`; the arrest is not atomic across an autosaving skip | No |
| P1-04 pause admits mutations | **0132** (decided, P1), **0131** (P2), **0143** | **0132 reproduced through player input (browser):** jump at speed 0 sets vy 4.2 and awards +0.2 Movement XP. Because `updatePlayer` does not run at speed 0, `player.y` stays 0, so every press pays: **unlimited XP farming**. **0143 reproduced through a test hook only:** `doAct` was called directly with the menu open, and the clock advanced 60 min. Keyboard and gamepad are blocked while a panel is open (`game.js` 257, 319). Two player paths are plausible but not reproduced: Escape during the 500 ms fade, and touch buttons (`game.js` 279 has no panel check). ST.update in the render path is source-confirmed | `browser_p1_04_pause.cjs` | Input handlers mutate state directly; `skip()` takes its own hold without checking others; story derives events in the render path | No. Christian's decision: speed 0 is a full pause |
| P1-05 autonomous changes lost | **0144** | **Reproduced** | `sim_p1_05.mjs`: 26 job changes and 4 breakups reverted after a fresh-process reload; ages also revert (2,341, the bulk of the 2,371 lost changes) | Sparse save filter (`sim.js` 413); mutations do not mark records; age stored as a counter | No |
| P1-06 location / embodiment | **0099**, **0100**, **0145** | Street part **reproduced** (43 of 768 spawns were jailed); interior body claim and lost journey **source-confirmed** (journey loss also shown) | `sim_p1_06.mjs` | No registry; the `spawnNear` fallback ignores custody | No (4.1C scope) |
| P1-07 incidents / witnesses | **0146**, **0147**, **0148** | **Reproduced** (all three) | `sim_p1_07.mjs`: 51 open incidents deleted; pending call dropped; finder 4 km away at home | `splice` compaction (`life.js` 192); calls dropped on KO; discovery pool is the whole city | No |
| P1-08 identity under growth | **0149** | **Reproduced** (latent: population is fixed at 2,600) | `sim_p1_08.mjs`: 320 names, 306 homes, 339 workplaces, 664 kin changed | Shared generation streams in array order; saves overlay citizens by index | No |
| P1-09 persistence at scale | **0150** | **Reproduced (Node, 5 M quota model)**; real-Chromium capacity not re-run here (Codex reports it) | `p1_09_scale.mjs`: 10,000×1 memory gives 3.0 M chars, second save fails; 2,600×16 memories gives 3.7 M, fails. 2,600×1 works (0.78 M) | One whole-world record that must fit twice (MAIN + PREV) | No |
| P1-10 Unreal portability | **0151** | **Source-confirmed** | Every simulation module reaches three.js through `tex.js`/`people.js`; 116 textual `Math.random` uses in people, nemesis, sim, empire and life; three time domains; index IDs | No engine-independent core | No |
| P1-11 test integrity | **0152**, **0153**, **0154**; phase3 double step | Phase3 double gun step: **resolved with evidence** (`1b40eb9`; phase3 27/27 on `4bacc22`). Kernel `needs` mislabel and missing injury/health assertions: **source-confirmed**, corrected run in TEST_RESULTS "Phase 4.1R". `persist_core` exit 0 on NOT RUN, fixtures outside the repo: **source-confirmed**. Warrant execution never asserted: **partly addressed** (K6b asserts the knock, not the outcome) | — | — | Partly |
| P2-01 responder timing | **0155** | **Reproduced** | `sim_p2_01.mjs`: 70.03 s at ×1 vs 2.37 s at ×30 | `LF.update(dt*k)` for drawn units' phase timers (`game.js` 410) contradicts DEC-006 | No |
| P2-02 legacy lives | **0156** | **Reproduced** | `p2_02_legacy_lives.mjs` | New random `lifeId` per legacy load (`sim.js` 534) vs fingerprint grouping | No |
| P2-03 Wants slots | **0157** | **Reproduced** | `sim_p2_03.mjs`: 0 active Wants after reload | Replacement lives only in the unsaved timer queue | No |
| P2-04 dead partner income | **0158** | **Reproduced** | `sim_p2_04.mjs`: still married, $216 next day | Widowing ignores the player partner id; income never checks `alive` | No |
| P2-05 performance | **0159** | **Source-confirmed** | `perf_life.mjs` uses 1,400 citizens; no 2,600 or 10,000 measurement; frames over 66 ms lose sim time | — | No |
| Documentation discrepancy | — | Reconciled in this phase (section 17) | — | — | Yes (records) |
| Intermittent `phase41_save` failure | — | **Root cause established (test over-specification), trigger unconfirmed** | The rerun log shows tab B committed again (rev 12 → 13, same sid, same money). The old check compared bytes. The game behaved correctly. Which trigger made B commit (hidden-tab `saveNow` or the 30 s autosave) is not proven | — | Test changed in `1b40eb9` (reviewed) |
| K9 NOT RUN (×30 after firing) | — | **Unverified** | The combat reason stays live because nearby armed NPCs answer the gunfire they hear (`shooters: 1`). Recovery needs a controlled scene with no armed NPC in earshot | — | No |

**Additional defects found during reconciliation:**

| Bug | Sev | Defect | Found by |
|---|---|---|---|
| 0160 | P2 | Second death path that skips `die()` | simulation-engineer, source |
| 0161 | P2 | Roster drift on job change | simulation-engineer, source |
| 0162 | P3 | Retired citizen given job 'staff' | simulation-engineer, source |
| 0163 | P3 | No-op lateness line | simulation-engineer, source |
| 0164 | P3 | Kin can be paired | simulation-engineer, source only |
| 0165 | P2 | `Sim.save()` runs inside `advance()`, so a time skip commits a snapshot with the clock and needs advanced but the life tier not. After a reload, hourly ticks are not repeated: `lastHourAbs` is reset at `game.js` 239. The first `LF.update` then applies the gap in one lump, so responder movement during the skip is lost. Exposure is limited: `advance` and `lifeSkip` run in the same task, and a later save replaces the record, so the torn record persists only if the page dies before the next save | systems-architect, source-confirmed at `js/game.js` 700; wording and severity corrected after independent review |

## 4. Remaining P0 / P1 defects (all open)

- **P0 (release blockers):**
  - 0137;
  - 0138, which is provisional (see the matrix).
- **0139 is P1.** It archives the current life rather than destroying it. A broken import does not crash the game every frame (`game.js` 410 catches the per-frame error). A time skip that throws in `lifeSkip` (`game.js` 2219, reached from 705) leaves the fade on.
- **P1 simulation:**
  - 0140, 0141, 0142, 0143, 0144, 0145, 0146, 0148, 0149;
  - 0099 and 0100;
  - 0132 (now P1 by decision).
- **P1 persistence:** 0150.
- **P1 architecture:** 0151; 0101 (the ownership remainder).
- **P1 testing:** 0152, 0153.

The Phase 4.1A fixes for 0103–0108 stay automatically verified for the paths they covered. 0137 and 0138 are new paths in the same defect class: non-atomic persistence.

## 5. Persistence architecture recommendation (DEC-005R, proposed)

**Evidence:**
- P0-01, P0-02 and P1-01 share one mechanism: mutable named keys, re-read by name and changed in several steps.
- P1-09 shows that a whole-world record which must fit twice cannot hold the intended population.
- Patching localStorage narrows these windows; it cannot close them.

**Recommendation, in two stages:**
1. **Stage P (short, no format change):**
   - bind the load choice to the record hash;
   - copy a PREV or generation source aside before rotating;
   - re-read MAIN and `vita_rev` immediately before the write;
   - per-session staging tokens;
   - element-level validation for imports, and commit only after N successful real trial frames of the staged game. A detached tick is not feasible yet: `life.js` mutates the global `citizens` array and `S`, so isolating it needs R3 or R6;
   - deterministic legacy life ids;
   - a single writer elected with the Web Locks API where it is available (Chrome, Firefox, Safari 15.4+, documented, not tested), with `BroadcastChannel` notice and a re-read check as the fallback.

   This closes 0137, 0139 and 0156 and mitigates 0138. It does not fix 0150.

   **Stage P risk:** whether Web Locks and `BroadcastChannel` work inside the artifact's sandboxed iframe is unverified. It needs a real-device check before stage P relies on them, and the re-read fallback must stand on its own.
2. **Stage R (needs authorization):** IndexedDB as the store of record.
   - Immutable revision records keyed `(lifeId, rev)`.
   - One `head` pointer updated in the same readwrite transaction as the conflict check, which gives real compare-and-swap.
   - Citizen state in chunks; a revision is a manifest of chunk hashes, so a save writes only what changed.
   - Bounded checkpoints (last N, hourly, daily) that are never deleted while referenced.
   - Load from backup is "move the head to an existing revision".
   - A small synchronous localStorage journal for `pagehide`, because async commits may not finish on page close.
   - `navigator.storage.persist()` and `estimate()`.
   - Portable `VITA1:` export kept; a `VITA2:` manifest export added.

**Migration:**
- First start copies every localStorage record into IndexedDB as immutable revisions, verifies by read-back and hash, then sets head.
- localStorage keys stay untouched (read-only) for at least two releases.
- A full-record mirror is dual-written to `vita_save_v2` while it fits, so a rollback to an older build loses only progress since the last fitting save.

**Risks:**
- Async exit paths.
- Behaviour inside the artifact sandbox iframe (hypothesis; needs a real-device check).
- Test infrastructure (an IndexedDB fake in Node).
- Same origin partition, so eviction risk is unchanged; export stays the only origin-independent copy.

## 6. Simulation architecture recommendation (DEC-008, proposed)

- **One authoritative tick for gameplay time**, in integer game seconds, and an **ordered event queue** keyed `(t, seq)`.
  - Ordinary play, skips, sleep, work, transit and load all run the same queue and differ only in step size.
  - `advance()` processes due events inside every slice; it never jumps the clock past them.
  - Saves are taken only at commit points between events, never inside `advance` (0165).
- **Occurrence identities** (`kind:subject:day`) for shifts, payroll, sentences and hourly settlements, idempotent across save and load (0141, 0142).
- **Command admission:** input becomes commands applied at tick start.
  - **Gameplay commands** (movement, jump, combat, interaction, activities that advance time) are refused while any hold is active.
  - **Time-advancing commands** are refused under another hold (0132, 0143).
  - **Interface operations** stay available under the speed-0 and menu holds, as DEC-011 allows: camera, settings, save management and permitted phone or map actions. Which phone actions count (for example a purchase) is a decision listed in section 16.
- **This reopens DEC-006's rejected alternative 2** (a fixed-step rewrite, DECISIONS.md, DEC-006). That was rejected because walkers would race at ×6 and ×30. Here the tick governs only the game clock, the far tier and the rules. The street tier stays ×1 presentation, exactly as DEC-006 decided, so that concern does not apply.
- **Responder phase timers** in the domain DEC-006 assigned: drawn units on street dt, far units on scaled dt (0155).
- **Story and Wants** subscribe to emitted events instead of diffing `S` in the render path (0131, 0157).

## 7. Citizen-state architecture recommendation (DEC-009, proposed)

- An **authoritative citizen store** behind mutation functions (`setJob`, `endPartnership`, `kill`, `jail`, `move`), with dirty tracking. The save writes exactly what changed (0144, 0158, 0160, 0161, 0162).
- **Derived values are never stored as counters:** age comes from birth day and world time.
- **Stable persistent ids**, with the city seed, generation version and population size in the save. Generation passes are seeded per id or per lot; a save whose size differs is migrated, never overlaid by index (0149).
- An **embodiment and whereabouts registry**: one location per citizen (street, lot, vehicle, jail, hospital, dead) and at most one body, through one claim/release API with shared eligibility for custody, health and occupancy (0099, 0100, 0145).
- **Knowledge stays earned.** Discovery and witnesses are queries over citizens whose location or journey puts them near the scene, through a spatial index by cell (0148).
- **Incident retention** keeps unresolved and referenced incidents; only closed, unreferenced history is compacted (0146, 0147).

## 8. Browser-to-Unreal portability assessment (DEC-010, proposed)

**Worth keeping as the reference** (the rules):
- perception and decision dials (`life.js` `dials`, `assess`);
- the dispatch and responder state machine;
- coherence;
- households;
- economy formulas;
- per-citizen generation draws;
- the save contract (`checkSave`).

**Blocking a reference today** (the foundations):
- imports: all simulation modules reach three.js and the DOM through `tex.js` and `people.js`;
- unseeded randomness;
- three time domains with mixed units (real seconds ×k vs game minutes);
- array-index identity;
- non-atomic persistence.

**Minimum boundary:**
1. A `core/` layer with no three, DOM, storage, `performance` or `Date` imports, enforced by an import-lint test.
2. Named, seeded RNG streams per system and entity, saved with the state.
3. The tick and event queue (section 6).
4. Stable ids and a generation version.
5. A units table (metres, game seconds, map scale).
6. A canonical snapshot and hash: the same seed and command log give the same hash. That hash is the parity contract Unreal tests against.
7. Input as commands.

**Status:** Unreal parity is **unverified**. The current code cannot produce a reproducible run.

## 9. Retain / refactor / replace / reserve

| Subsystem | Verdict | Why |
|---|---|---|
| Persistence (`saves.js`) | **Replace the commit layer**; keep the API, the DEC-007 tiers, the UI and export | Non-atomic, whole-world record (0137–0139, 0150) |
| Time and kernel (`simStep`, Pause holds, `speedCap`) | **Refactor**: event queue under `simStep`; keep the holds and Christian's ×1 rules | Ordering and time domains (0140, 0155, 0165) |
| Citizen state and generation (`people.js`, `sim.js` serializer) | **Refactor**: store, stable ids; keep the per-index draws and composition rules | 0144, 0149 |
| Embodiment and streaming | **Refactor** (registry; DEC-P02); body rendering reserved for Unreal | 0099, 0100, 0145 |
| Incidents, responders, police knowledge (`life.js`) | **Retain the rules; refactor** retention, discovery and tier timing | 0146–0148, 0155 |
| Economy and jobs | **Retain the rules; refactor** settlement into keyed events | 0141, 0142 |
| Story and Wants | **Retain the content; refactor** to event subscription | 0131, 0157 |
| Rendering, characters, world, interiors | **Reserve for Unreal**: bug fixes only; `map.js` generation kept as reference once rng moves out | Engine-specific |
| UI | **Retain**; input becomes commands | 0132 |
| Tests | **Retain and extend**: parity hash, interleaving storage, invariants in CI, fixtures in the repo | 0152–0154 |

**Controlled reconstruction or local fixes?**
- Five defect classes have recurred after a fix round:
  - non-atomic persistence: 0103–0108, then 0137–0139;
  - mutation outside the kernel: 0097, 0102, 0123, then 0131–0133, 0143, 0165;
  - time domains;
  - identity;
  - no single citizen record.
- CLAUDE.md treats a recurring class as an architectural problem.
- Local patches are cheap, but they leave the mechanisms in place: check-then-act, direct mutation from input and render, several clocks. They also cannot produce Unreal parity.
- **Recommendation: a controlled reconstruction of four foundations** (persistence commit, time and event ordering, citizen store with stable ids, event ownership) **behind the existing APIs as façades**.
- **How each switch is gated:**
  - **R2 and R3** are gated on invariants, and on outcome distributions compared across many seeds. Exact hashes cannot match, because R2 changes event order on purpose.
  - **Hash parity** (same seed and command log) becomes the gate after R2, for every later step.
- Every gameplay module and its rules is kept. **A full rewrite is not recommended.**

## 10. Dependency-ordered remediation plan

| Step | Content | Closes | Depends on |
|---|---|---|---|
| R0 Harness | Move `rng`/`hash2` to a pure module.<br>**One injected global seed for `Math.random` in tests,** so runs can be repeated before the per-system streams of R6.<br>Make `advance`, `skip` and `lifeSkip` loadable in Node, and rewrite the four copy-based scripts against them.<br>Import lint; canonical snapshot hash.<br>Commit save fixtures, **cleaned of personal data**, under `tests/fixtures/`.<br>`persist_core` fails on NOT RUN.<br>Correct the kernel pause categories, and add a moving control for injury and health.<br>Add reproduction scripts for 0160–0165 | 0152, 0153; enables every later step | — |
| R1 Persistence stage P | Hash-bound load; copy-aside before rotation; re-read before write; Web Locks single writer (if the sandbox allows it) with a re-read fallback; per-session staging; deep validation; commit after N real trial frames; deterministic legacy life ids. A two-context browser test for 0138 | 0137, 0139, 0156; mitigates 0138 | R0 |
| R1b Interim concept fixes (local, low risk) | 0146: evict only closed incidents (one line). 0148: draw the finder only from citizens currently near the scene (local walkers), until R5 provides whereabouts | 0146; 0148 (interim) | R0 |
| R2 Commands and event queue | Command admission (DEC-011); `skip` admission; ordered events inside `advance`; saves only at commit points; occurrence identities for shifts, payroll and sentences; tier-correct responder timers; Wants on events; a controlled-scene K9 test of ×30 recovery after firing | 0131, 0132, 0140–0143, 0155, 0157, 0165 | R0 |
| R3 Citizen store and identity | Mutation API, dirty tracking, birth-day age, stable ids, `genVersion`; designed together with R4 storage so there is one migration | 0144, 0149, 0158, 0160–0162 | R2 |
| R4 Persistence stage R | IndexedDB revisions, head pointer, chunked citizen storage, journal, migration with dual-write | 0138 (closes), 0150 | R1, R3 (needs authorization) |
| R5 Embodiment and whereabouts | Registry, eligibility, persistent journeys; discovery from nearby perceivers; incident retention | 0099, 0100, 0145–0148 | R3 |
| R6 RNG streams and event journal | Seeded streams in the gameplay modules; event journal (DEC-P03); retire single-slot hooks | 0101, 0151 | R2, R3 |
| R7 Qualification | Performance qualification (section 12); real-device acceptance | 0159 | all |

0134 (a chase is left unresolved indoors) and the 4.1A/B leftovers (0121, 0122, 0124–0129, 0135, 0136) are folded into R2 or R5 where they touch the same code.

## 11. Specialist ownership

| Step | Implements | Independent review | Tests |
|---|---|---|---|
| R0 | qa-engineer (tests); performance-engineer (hash, lint) | independent-technical-reviewer | qa-engineer |
| R1, R4 | persistence-engineer | independent-technical-reviewer, plus systems-architect for R4 | qa-engineer |
| R2 | simulation-engineer (kernel and queue); gameplay-engineer (shifts, arrests, Wants) | independent-technical-reviewer | qa-engineer |
| R3, R5 | simulation-engineer | systems-architect, then independent-technical-reviewer | qa-engineer |
| R6 | simulation-engineer and gameplay-engineer, split by module | independent-technical-reviewer | qa-engineer |
| R7 | performance-engineer | independent-technical-reviewer | Christian (devices) |

Rules for the steps:
- Implementers never review their own work.
- At most 2 agents at a time.
- The primary session integrates, verifies and commits.

## 12. Regression and acceptance criteria

- **Every `tests/audit41r/` script** becomes a regression test that must exit 0 after its fix:
  - each script's REPRODUCED condition inverts into a pass condition;
  - the scripts are reported, not edited to pass;
  - an inverted condition is reviewed by independent-technical-reviewer.
- **Persistence:**
  - loading a backup loads exactly the chosen bytes, including when the main write fails at every write boundary;
  - two interleaved writers never lose an acknowledged commit;
  - an import commits exactly the trialled hash;
  - malformed nested state is rejected;
  - three consecutive saves succeed at 2,600×16 memories and at 10,000×1;
  - a save from the live build e584 loads, with nothing lost.
- **Simulation:**
  - skip and stepping give the same fates and report times within ε for seeded fixtures (sleep, work, transit, ×30);
  - an on-time overnight shift gives 0 strikes;
  - no mid-shift or mid-arrest save loses a job or a sentence;
  - at speed 0, command spam changes nothing, and jump spam gives 0 XP;
  - a skip under the menu hold is refused;
  - after R2, the same seed and command log give the same hash across 3 runs, and the frame path and `worldStep` give the same hash. Before R2, steps are gated on invariants and multi-seed outcome statistics.
- **Citizens:**
  - autonomous changes survive a fresh-process reload, at 0 lost;
  - no citizen has two bodies, and none is embodied while in custody, hospital or dead;
  - population growth changes no existing identity.
- **Incidents:** open incidents are never compacted; the finder is always within perception range.
- **Tests:**
  - no required check may be skipped with exit 0;
  - every frozen category has a moving control.

## 13. Performance qualification strategy

- **Populations:** 120, 1,000, 2,600 and 10,000 citizens.
- **Each population is measured in:**
  - Node, pure core, with no rendering;
  - software-GL Chromium, the full game, as a comparison only;
  - a real phone (Christian's device), by acceptance.
- **Measures:**
  - p50, p95 and p99 of the tick, `simStep` and save;
  - an event-queue backlog over 24 game hours;
  - heap over 2 hours of simulated play;
  - storage growth per game week;
  - route-search cost;
  - a staffing scan.
- **Budgets** are proposed after the first measurement and approved by Christian.
- Theoretical estimates are never reported as measurements.

## 14. Migration and rollback strategy

- **Rollback points before each step:**
  - a commit, plus a local tag (tag pushes are refused by the git proxy);
  - each step behind a façade and, where it changes behaviour, a flag.
- **Rollback for R1–R3:** a `git revert` of the step's commits. No step deletes an existing save.
  - R2 and R3 add save fields (occurrence ids, pending sentence, ids, birth day).
  - **Every step must pass a test that the reverted build loads saves written by the new build,** with nothing lost that the older build understands.
- **R4:**
  - localStorage records stay untouched;
  - a full-record mirror is dual-written while it fits;
  - an older build still reads `vita_save_v2`;
  - the migration is tested against real saves from e584 and a2bd213, committed as fixtures in R0.
- **R3:** stable ids need a save migration from index ids, so ids equal the indices at the current population of 2,600. It is designed with R4 to avoid two migrations, and is **escalated for authorization**.

## 15. Complexity estimates

These are estimates (inferred), in working sessions of this environment:

| Step | Sessions | Notes |
|---|---|---|
| R0 | 1 | |
| R1 | 1–2 | |
| R2 | 2–3 | |
| R3 | 2 | |
| R4 | 2–3 | |
| R5 | 2 | |
| R6 | 2 | |
| R7 | 1, plus device time | |

- Foundations R0–R4: about 8–11 sessions.
- All steps: about 13–16 sessions.
- The main risks are calibration drift from the tick and RNG changes, and the async exit paths.

## 16. Decisions requiring executive authorization

1. Authorize **R0 and R1** (the harness and the localStorage persistence stage P that closes the P0 load defect). Recommended first; no format change.
2. Approve **DEC-005R stage R**: IndexedDB as the store of record, with the migration and dual-write rules in section 14. This is a format change that older builds cannot read natively (they keep reading the mirror).
3. Approve **DEC-008**: the event queue and command admission, **including that tests may need to assert properties instead of specific random outcomes** once RNG streams change. Failing tests are reported, never weakened.
4. Approve **DEC-009**: the citizen store and stable ids, including a **citizen-id migration**, and the **target population** that sets the storage budget (2,600 today, or a larger concept target).
5. Approve **DEC-010**: the engine-independent core boundary as the definition of the Unreal reference.
6. Approve **controlled reconstruction of the four foundations** (section 9) as a phase that pauses new gameplay features while it runs.
7. **Design question:** should a witness knocked out before calling still call after waking (0147)?
8. Phase 4.1C as briefed (embodiment) is folded into R5. Confirm that.
9. **Speed-0 carve-out:** which phone and map actions count as "permitted interface operations" (DEC-011), for example whether purchases are allowed while paused.
10. **Second window under the single writer:**
    - Option 1 (recommended): read-only with an export offer.
    - Option 2: it may take over the lock after confirmation.
11. **Reserve rendering, characters, world and interiors for Unreal** (bug fixes only in the browser). This is a roadmap decision.
12. **Interim local fixes** (R1b) for 0146 and 0148 ahead of the reconstruction: approve or defer.
13. **Live build e584** (section 18):
    - whether to warn players about the simulation defects present there;
    - whether any interim patch to e584 is wanted.

    Recommendation: no patch to e584. Publish only after R1 and R2.

Already decided by Christian and recorded: VITA-BUG-0132 (speed 0 is a full simulation pause).

## 17. Updated engineering records (this phase)

| Record | What changed |
|---|---|
| `KNOWN_ISSUES.md` | VITA-BUG-0137–0165 registered; 0131→P2, 0132→P1 with Christian's decision; 0099 and 0100 evidence added |
| `DECISIONS.md` | DEC-011 (decided); DEC-005R, DEC-008, DEC-009, DEC-010 (proposed); DEC-005 marked reopened; DEC-006, DEC-P01, DEC-P02, DEC-P03 statuses brought up to date |
| `ROADMAP.md` | Phase 4.1R plan R0–R7; 4.1A/B statuses corrected (branch only, acceptance withheld); 4.1C withheld |
| `CONCEPT_COVERAGE.md` | ENG-01, ENG-02, ENG-04 statuses after the audit |
| `CHANGELOG.md`, `TEST_RESULTS.md` | "develop only" wording corrected (nothing was merged into `develop`); Phase 4.1R entries |
| `DEVELOPMENT_LOG.md` and the Master Development Log | Session entry and dashboard |

Evidence files:
- `tests/audit41r/*.mjs` and `browser_p1_04_pause.cjs`;
- run logs `tests/audit41r/browser_p1_04_pause-results.log` and `tests/audit41r/kernel_corrected_K1-K4-results.log`;
- the corrected probe `tests/audit41r/kernel_corrected_probe.cjs`.

## 18. Exposure of the live build e584 (game files of `99ff497`)

This section is source inference only; nothing was run against e584.

- **Simulation defects:** `js/people.js` is unchanged since e584, `js/life.js` differs by 6 lines and `js/story.js` by 2. These defects are therefore **expected in e584**:
  - 0140, 0141, 0144, 0146, 0147, 0148, 0149 (latent), 0155, 0157, 0158;
  - 0099, 0100, 0145.

  Two other differences in e584:
  - Its `skip()` has no hold at all, so 0143 does not apply in the same form.
  - It has the older pause behaviour (0097).
- **Persistence:** 0137–0139 and 0156 are defects of the Phase 4.1A save layer, which is not in e584. e584 has the older save layer, with its own P0 defects 0103–0106, which 4.1A fixed for the paths tested. The scale limit 0150 also applies to e584's single-record design.

