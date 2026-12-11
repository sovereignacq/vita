# VITA — Technical Decision Log

This file records important architectural and process decisions. Each entry gives:
- the context;
- the options considered;
- the decision and its rationale;
- the consequences;
- who approved it.

**Approval status values:**
- **Approved**: Christian, the creative director and product owner, approved it; the source is given.
- **Adopted (technical)**: decided by the primary session within its delegated engineering authority. It is reversible and does not change the creative vision.
- **Proposed**: awaiting Christian's authorization; not in effect.
- **Superseded**: replaced by a later decision, which is named.
- **Recorded retroactively**: made before this log existed; the source records are named.

Entries are never deleted. A reversed decision is marked Superseded and points to the new one.

---

## DEC-001 — Native specialist agents and independent technical review
- **Date:** December 10, 2026.
- **Status:** **Approved.** Christian's assignment "Permanent Engineering Standards and Multi-Agent Configuration" (December 10, 2026), and his approval of its results the same day.
- **Context:**
  - VITA's systems interact closely: simulation, persistence, police and gameplay.
  - Defects found in Phases 1–4 often came from one change breaking a neighbouring system.
  - A single session reviewing its own work has the same blind spots as the author.
- **Options considered:**
  1. **One session does everything** (the status quo). It is cheapest, but there is no independent check.
  2. **One session role-playing several specialists in one context.** Rejected: it is not independent, and Christian ruled it out ("Do not simulate multiple agents through role-playing").
  3. **Agent teams** (`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS`). Rejected for now: it is experimental, off in this environment, uses far more tokens, and needs an interactive session.
  4. **Native Claude Code subagents defined as project agents in `.claude/agents/`**, each with its own context window, used selectively. **Chosen.**
- **Decision:**
  - Eight project agents: systems-architect, simulation-engineer, gameplay-engineer, persistence-engineer, graphics-physics-engineer, performance-engineer, qa-engineer, independent-technical-reviewer.
  - They follow the 12-step workflow in CLAUDE.md.
  - At most 2–3 run at a time (Claude Pro).
  - The primary session keeps architecture, integration and final technical decisions, and is the only one that commits, pushes or publishes.
  - Every substantial implementation gets an independent review before it is called complete.
- **Rationale:**
  - Separate contexts give real independence and keep the primary context small.
  - Specialist briefs carry the project's standards into each investigation.
  - The first trial (December 10, 2026: persistence engineer and independent reviewer, read-only, about 120k and 141k tokens) found 4 P0 save-integrity paths and 5 structural defects that earlier phases had missed (VITA-BUG-0097 to 0108).
- **Consequences:**
  - **Cost:** each investigation uses 100–150k tokens of Claude Pro usage, so specialists are called only when complexity justifies it.
  - **Discovery:** Claude Code loads project agents only when a session starts inside the repository; see DEC-002 and CLAUDE.md "Starting a session". The first trial ran as general-purpose subagents briefed with the agent files, because the session had started outside the repository.
  - **Nesting:** subagents cannot start subagents here (`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=1`).
  - **Trust:** agent reports are model output. The primary session re-checks every cited file and line before recording a finding.
  - **Enforcement:** only some agent restrictions are enforced technically; see DEC-003.

## DEC-002 — Agent model and effort settings
- **Date:** December 10, 2026.
- **Status:** Adopted (technical).
- **Decision:**
  - Every agent uses `model: inherit`, the session's model.
  - `effort: high` is set only on systems-architect and independent-technical-reviewer, whose job is deep reasoning.
  - The other agents inherit the session's effort level.
- **Options considered:**
  - A fixed model per agent: rejected, because it would break when models change.
  - `effort: max` everywhere: rejected, because of Claude Pro usage.
- **Consequences:**
  - The available effort levels depend on the model.
  - Changing the session model changes every agent's model.

## DEC-003 — Enforcing agent restrictions with tools, not instructions
- **Date:** December 10, 2026.
- **Status:** Adopted (technical). Further enforcement through hooks is Proposed (see the options below).
- **Context:** Christian asked that restrictions written as instructions not be presented as enforced.
- **What Claude Code enforces**, for an agent started as its custom type:
  - **The `tools` allowlist and the `disallowedTools` denylist.** An agent cannot call a tool it was not given. MCP tools (artifact publishing, Google Docs) are not in any allowlist, so no agent can publish or change the Google Docs.
  - **The session's permission mode.** Every call still goes through it; in auto mode, an automated check reviews each call.
- **What is not enforced:**
  - Path scope for Edit and Write ("only assigned files", "only `tests/`").
  - Bash commands ("read-only Bash", "never commit or push").
  - **Anything at all** when an agent is started as `general-purpose` with an agent file as its brief, as in the December 10 trial.
- **Decision:**
  - systems-architect and independent-technical-reviewer lose Bash. Their read-only role is therefore enforced: they have only Read, Grep and Glob. The primary session saves diffs and command output to files for them.
  - The implementing agents keep Bash, Edit and Write, because they need to run tests and change code. Their limits stay instructions, and each agent file says so in "What is enforced and what is not".
  - After any agent finishes, the primary session runs `git status` and `git diff` before accepting its work.
- **Options considered for stronger enforcement:**
  - **PreToolUse hooks in agent frontmatter** to reject Edit or Write outside assigned paths, and Bash commands matching `git commit|git push|rm`. Not adopted yet: it cannot be tested until the custom agent types load in a session started from the repository, and a broken hook would block legitimate work. **Proposed** for the first session in which the custom agents are shown to load.
  - **`permissionMode: plan`** for read-only agents. Not needed once Bash was removed.
  - **Worktree isolation** (`isolation: worktree`) for implementing agents. This gives each agent its own checkout and the primary session merges the result. Worth adopting when two implementers work at once. **Proposed.**

## DEC-004 — Severity scale for the bug tracker
- **Date:** December 10, 2026.
- **Status:** **Approved** (set by Christian on December 10, 2026).
- **Decision:**
  - **P0:** irreversible save loss, destructive save replacement, failed recovery mechanisms and other release-blocking data-integrity failures.
  - **P1:** major simulation, architecture, gameplay and testing-integrity defects.
  - **P2:** significant localized defects.
  - **P3:** minor defects.
- **Consequences:**
  - VITA-BUG-0103 to 0106 are P0.
  - No build may be published while any of them is open.
  - Entries before VITA-BUG-0097 keep their earlier ratings until they are next worked on.

## DEC-005 — Persistence architecture: revisioned commits in localStorage, staged imports, file export (Phase 4.1A)
- **Date:** December 10, 2026.
- **Status:** Adopted (technical), within Christian's Phase 4.1A authorization of December 10, 2026. Supersedes the proposal DEC-P04 and extends DEC-R03. No schema change, no destructive migration. **Reopened December 11, 2026 (Phase 4.1R):** the Codex audit reproduced non-atomic commit defects in this design (VITA-BUG-0137, 0138, 0139, 0150); see DEC-005R.
- **Problem:** VITA-BUG-0103 to 0108 (source-confirmed) and the reported 0076, 0109, 0110.
- **Evidence:** `KNOWN_ISSUES.md` P0/P1 entries; `js/saves.js` and `js/sim.js` 393–434 at `2f4ffcc`.

### Storage durability investigation (4.1)
Each line is marked **[documented]** (browser specifications or vendor documentation, not tested here), **[source]** (read in VITA's code), **[tested]** (run in this session) or **[hypothesis]** (not verified; needs a real-device check).

| Question | Finding |
|---|---|
| Where VITA stores saves | `localStorage` of the page that runs the game **[source]**. The game runs inside the Claude artifact viewer, which shows the page in an iframe on a sandbox origin **[hypothesis: the exact origin and sandbox flags were not inspected]**. |
| Scope of `localStorage` | Per origin, and in current Chrome, Safari and Firefox also partitioned by the top-level site when the page is a third-party iframe **[documented]**. So the same build opened directly, inside claude.ai, inside the Claude app, in another browser or in a private window each has separate, initially empty storage **[documented, consistent with the 0076 report; the device cause is still not confirmed]**. |
| Origin changes | If a republished artifact is served from a different origin (or the viewer changes its sandbox domain), the old storage is not visible to the new version **[hypothesis H1: not verified; it is a candidate device cause for 0076]**. Mitigation that does not depend on any origin: export to text or file, and the diagnostic now shows the page origin so two versions can be compared on the device. |
| Quota | About 5 million characters per origin for `localStorage` in Chromium and similar in Safari/Firefox **[documented]**. A VITA save is about 110 KB; with main, backup, 3 generations, 3 slots and archives, the store can reach 1–2 MB, so archives were the unbounded part **[source; sizes measured in `TEST_RESULTS.md`]**. |
| Eviction | Browsers may evict non-persistent storage under disk pressure; Safari's Intelligent Tracking Prevention can delete script-writable storage of sites the user has not interacted with as a first party for 7 days **[documented]**. Whether this applies to the artifact iframe on the user's device is **[hypothesis H2]**. `navigator.storage.persist()` can ask the browser not to evict; it may be refused or unavailable in an iframe **[documented]**. VITA now asks once and records the answer. |
| IndexedDB | Available in the same partition as `localStorage`, larger quota, asynchronous **[documented]**. It does not survive origin changes any better, and an asynchronous write cannot be relied on to finish in `pagehide`/`visibilitychange` before a mobile browser freezes or kills the page **[documented]**. Not adopted as the commit store; possible later as a second store for archives (more room). |
| Mobile lifecycle | `visibilitychange` → hidden is the last event a mobile browser reliably delivers before freezing or killing a page; `pagehide`/`beforeunload` may not fire **[documented]**. VITA saves on all three, synchronously **[source]**. A save can still be up to 30 s (autosave interval) old after a kill **[source]**. |
| Several tabs | `localStorage` is shared by all tabs of one origin; the `storage` event tells other tabs about a change **[documented]**. VITA had no guard (0106) **[source]**. Whether the Claude app can show two copies of the artifact at once is **[hypothesis H3]**. |
| Downloads | The artifact viewer may refuse file downloads (an earlier session's note in `saves.js`) **[hypothesis H4: not re-tested]**. File export is offered with the copy-text fallback beside it. |

### Options considered
1. **Patch each P0 in place** (guards on three exits, a smaller quota loop). Cheapest, but leaves the cause: no commit protocol, no revision, no full validation. Rejected.
2. **Move the commit store to IndexedDB** with transactions. Rejected for now: asynchronous writes in `pagehide`, same partition as `localStorage`, more code and a migration of every existing save.
3. **Keep `localStorage`, add a commit protocol with revisions, full validation and staged imports** (chosen), plus text and file export as the only origin-independent copy.
4. **Server-side saves.** Rejected: VITA has no server, and Christian has not authorised spending or accounts.

### Decision
- **Record:** unchanged schema 3, plus optional `rev` (commit revision), `sid` (page session) and `S.lifeId`. Builds that do not know them ignore them, so a rollback to the live build still loads new saves.
- **Commit:** validate fully → check for a conflict (newer revision from another session, or a newer schema) → previous main copied to the backup → write main → read back → advisory metadata. An interrupted commit leaves either the old or the new main, with the old one in the backup.
- **Storage full:** only redundant rolling generations may be evicted, and only if that can free enough; the backup, slots, archives and recovery copies are never removed automatically; archives are capped and removed only by the player.
- **Validation:** every field the load path reads is type-checked, with path-specific errors; a newer schema is refused, never relabelled.
- **Continue:** the highest committed revision among the automatic saves (main, backup, rolling generations). Slots, earlier lives and imports are only used once the player loads them, which stamps a new revision.
- **Import:** parse, normalise and validate, stage, reload, run the real load and `beginPlay` as a trial, and commit only after it succeeds; the previous life is archived first.
- **Exits:** one guarded exit for every path; export always serialises the game in memory.
- **Several tabs:** compare-and-swap on the revision at every write, plus a `storage` listener; a stale window never overwrites and can keep its game as a separate earlier life.

### Consequences and limits
- Two `setItem` calls of about 110 KB per autosave instead of one (backup written on every commit). Measured cost: see `TEST_RESULTS.md` Phase 4.1.
- No browser mechanism guarantees a save survives an origin change, cleared site data or eviction. Export (text or file) is the only copy outside the browser's storage; this is stated to the player.
- **Migration:** none needed; old saves gain `lifeId` and a revision the first time they are saved again, and a pre-update copy is kept when an older schema is loaded.
- **Rollback:** reverting the 4.1A commits restores the previous code; saves written in between still load in the live build (schema 3; extra fields ignored). Rollback checkpoint: `checkpoint-v1796782298-e584` (`6c72294`).

## DEC-006 — Simulation kernel: pause holds, one shared simStep, time domains (Phase 4.1B)

Status: **Accepted and implemented** (Phase 4.1B, final game files `4bacc22`; automatically verified, not accepted on a device). Christian decided the two product questions on December 10, 2026 (below); speed 0 is refined by DEC-011. The Codex audit (Phase 4.1R) found remaining leaks and timing defects: VITA-BUG-0131, 0132, 0143, 0155, 0165 (see DEC-008).

**Problem.**
- VITA-BUG-0097: pause and speed 0 freeze only part of the world.
- VITA-BUG-0102: closing any panel clears the pause.
- VITA-BUG-0098: the browser tests drive `worldStep`, which is not the loop the game runs.
- VITA-BUG-0120: in the shipped game a warrant is never served inside non-seamless interiors.
- VITA-BUG-0123: wall-clock `setTimeout` effects run during pause.
- VITA-BUG-0101: case evidence is written at about 20 sites in five modules.

**Evidence.**
- Read-only investigation by systems-architect, December 10, 2026: 15 listed differences between `frameInner` and `worldStep`, three time domains, and about 109 `closePanel` sites.
- The primary session re-checked the warrant gap: `js/game.js` 1933/1969 vs 2123.

**Alternatives considered.**
1. *Patch each leak* (gate walkers, traffic and police on `menuPause`, fix `closePanel`). Rejected: it leaves two loops that drift apart again, and the same defect class recurs (CLAUDE.md: a recurring class triggers an architectural fix).
2. *Fixed-timestep engine rewrite* (accumulator, interpolation, every system on game time). Rejected for now: it touches every module and changes how the world looks at ×6/×30 (walkers would race). Too much regression risk for a foundation step.
3. **Selected: named pause holds plus one `simStep(realDt, view)`** called by the frame and by `worldStep`. The street tier runs at ×1 at every speed; the clock and the far tier scale. Wall-clock effects become `later()` timers on simulation time. `Sim.addEvidence` is the single evidence writer.

**Design.**
- Pause holds `menu`, `minigame`, `skip`, `user` (speed 0) and `test`, managed with `Pause.hold`, `release` and `frozen`. `closePanel` no longer touches pause.
- `simStep` order: clock, then far tier, then street tier (`!interior || seamless`), then rules (every step, in every interior).
- `worldStep` splits dt into chunks of at most .066 s, ignores only the `test` hold, and uses the same view helper as the frame.
- Drawn life units step with street dt, so police no longer race at ×30.
- `js/invariants.js` holds checks run by tests or on demand, never every frame in production.

**Dependencies.**
- 4.1A persistence is unaffected; only additive save fields are added (the evidence `ledger`).
- VITA-BUG-0099 and 0100 (one body and whereabouts per citizen) are reported by the invariant checks, not fixed here.

**Migration.** No schema change. Old cases without a `ledger` work unchanged.

**Performance.**
- `simStep` adds one function call per frame.
- Substeps are needed only when dt > 1/30 s (software GL).
- Invariants are off in production.
- Measured before and after with `tests/perf_kernel.cjs`.

**Limits.**
- The street is not simulated faster at ×6/×30. That is today's visible behaviour, recorded as a limitation.
- The far tier of citizens is still the timetable model; full off-screen simulation is Phase 4.1C or later, out of scope.

**Rollback.** Revert the 4.1B commits on `develop`. Saves stay compatible both ways, because the fields are additive.

**Decided by Christian (December 10, 2026).**
1. **Automatic return to ×1 is approved.** It applies during active combat, police pursuits, driving, and interactive activities where accelerated time would compromise gameplay or simulation integrity. Accelerated time is kept for appropriate daily activities. The exact rules:
   - **Mechanism:** one function, `speedCap()` in `js/game.js`, returns `{cap: 1, reason}` or null.
     - The effective clock and far-tier speed is min(chosen, cap).
     - The player's chosen speed is kept and comes back automatically once the reason has been clear for 3 real seconds, so the cap does not flicker.
     - The HUD shows "×1 (reason)".
   - **The cap applies while any of these holds:**
     1. **combat:** the player fired, was shot at or took damage in the last 10 real seconds, or is in a fistfight or knockout;
     2. **pursuit:** a chase is active, or police are responding to the player;
     3. **driving:** the player is driving or riding in a vehicle;
     4. **encounter:** an encounter or dialogue panel that needs the player's choice (a police stop, a knock, a traffic stop or a conversation);
     5. **emergency:** an on-screen emergency involving the player (EMS attending them, or the player down or bleeding).
   - **Acceleration is kept for** walking, being at home, sleeping or skipping time, working a shift, shopping and waiting.
   - **Holds, not caps:** minigames and the pause menu freeze the world.
   - **Tests:** `tests/phase41_kernel.cjs` K9.
2. **The phone and the map do not pause the living world.** The explicit pause menu must freeze all simulation activity (tested in K1 and K10). Optional pause-on-phone/map accessibility settings may be considered later; they are not scheduled.

## DEC-007 — Save hierarchy: lives, this life's progress, autosaves, manual saves, recovery (VITA-BUG-0130)

Status: **Decided by Christian (December 10, 2026).** He decided the direction; the primary session designed the hierarchy. The core is implemented in Phase 4.1A. The storage-management screen is deferred (see below).

**Problem.** Loading an earlier save of the same character filed the current game under "Earlier lives", which holds at most 6. A player who loads slots often was soon blocked. The attempted fix (rotating such copies through the automatic backups) deleted progress silently and was withdrawn (review N1).

**Christian's direction.**
- Separate independent character lives from the save revisions of one life.
- Loading a previous save of the same character must not use up an Earlier Lives place.
- Make the hierarchy coherent.
- Never silently delete protected progress.
- Account for real browser storage limits and make storage management transparent.
- Defer non-critical UI work rather than destabilise 4.1A.

**Hierarchy.** A *life* is one character, identified by `S.lifeId`. Records missing `lifeId` are grouped by name and look.

| Tier | Keys | Protected? | Who deletes |
|---|---|---|---|
| **Current progress** | `vita_save_v2` (main) | yes | never deleted; only replaced by a verified commit |
| **Autosave backups** | `vita_save_v2_prev` (the previous commit, always) and rolling generations `vita_gen_0..2` | PREV: yes. Generations: **no**. They are labelled "temporary automatic backups" and rotate or are evicted under quota | rotation (generations only) |
| **Manual saves** | `vita_slot_1..n` | yes | the player |
| **Kept progress of this life** | `vita_archive_*` whose `lifeId` is the current life's: the game displaced when the player loaded another save of the same life | yes | the player |
| **Earlier lives** | `vita_archive_*` of other lives | yes | the player |
| **Recovery** | unreadable copies, before-update copies, a staged import | yes | the player |

**Rules.**
1. The Earlier Lives limit (6) counts **distinct other lives**, not records. A same-life record never counts against it.
2. Kept progress has a soft limit of 10 records per life. At the limit, the load is refused ("keep-full") and the player is shown the list to choose what to delete. Nothing is deleted automatically.
3. Only rolling generations may be removed automatically. Everything else is protected, and the commit protocol of DEC-005 still applies: protect, compare-and-swap, read-back.
4. **Storage limits.** localStorage allows about 5 MB per origin in Safari (about 5 million UTF-16 characters in Chromium). A save is about 56 KB, so the room is roughly 80 records in theory. `saves.js usage()` reports the characters used, by tier, against a conservative 5,000,000-character budget. When a commit fails with `quota`, the "Couldn't save" panel already offers Stay, Export and Leave; it will also point to Load game, which shows the size of each record.
5. **Exports** (files or codes) are the durable copy, independent of the browser. Advise exporting before clearing space.

**Implemented now (Phase 4.1A, small and tested).**
- `lifeId`-aware tiering in `saves.js` (`list`, `archive` and the cap check).
- The keep-full refusal.
- `usage()`.
- Sizes and a storage line in Load game.

**Deferred** (non-critical UI, recorded on ROADMAP): a dedicated storage-management screen (sort by size, bulk delete with confirmation, per-life folders) and a pause-on-phone/map setting.

**Rollback.** These are additive keys and fields. The live build ignores `lifeId` and reads every record.

## DEC-011 — Speed 0 is a full simulation pause (VITA-BUG-0132)
- **Date:** December 11, 2026 (Phase 4.1R executive directive).
- **Status:** **Decided by Christian.** Not yet implemented.
- **Decision:**
  - Speed 0 freezes gameplay movement, combat, interactions, physics, NPC activity, needs, progression and simulation timers.
  - Camera navigation, settings, save management and permitted interface operations stay available.
- **Enforcement:** gameplay command admission and pending-effect execution, not only the frame loop. Planned in step R2 of `AUDIT_RECONCILIATION_4_1R.md`, with DEC-008.
- **Evidence it is needed:** `tests/audit41r/browser_p1_04_pause.cjs` shows that jump at speed 0 sets vy 4.2 and awards 0.2 Movement XP.
- **Relation to DEC-006:** this supersedes the earlier reading of the `user` hold as "the world stops, actions still allowed". The phone and the map still do not pause (DEC-006 is unchanged there).
- **Refinement (Christian, December 11, 2026, executive decision 8):** during a full pause the player may still move the camera,
  inspect the map, navigate the phone read-only (read messages, browse contacts and stores), change settings, manage saves,
  and plan waypoints. Anything that changes authoritative state needs the game to resume first: purchases, transfers, calls,
  sending messages, accepting jobs, combat, movement and interactions. Enforced at the command-admission boundary (R2), not per button.

## Phase 4.1R decisions (approved by Christian, December 11, 2026: "Controlled Architectural Reconstruction" directive)
Full reasoning, evidence, migration and rollback: `AUDIT_RECONCILIATION_4_1R.md`, sections 5–16. Approval authorizes the
architecture as the intended direction; implementation is authorized step by step (this directive: R0 and limited R1 only).

### DEC-005R — Persistence: close the non-atomic commit (reopens DEC-005)
- **Status:** **Approved by Christian** (December 11, 2026): IndexedDB transactional persistence (option c) is the intended
  architecture, **subject to qualification** (the migration gates in section "Migration gates" below). Stage P (option b) is
  authorized as limited R1. No indefinitely writable legacy mirror where it would create two authorities: the localStorage
  originals are preserved read-only, with a defined compatibility window, recovery and export.
- **Migration gates before any permanent migration (executive directive):** legacy readability; interrupted-migration
  recovery; transactional integrity; concurrent-session safety; nested validation; stable identity mapping; restoration after
  process termination; capacity at the qualified population levels.
- **Problem:**
  - P0 VITA-BUG-0137 (loading a backup loads a different save or destroys the chosen one);
  - P0 VITA-BUG-0138 (two windows: an acknowledged commit lost);
  - VITA-BUG-0139 (import staging and validation);
  - VITA-BUG-0150 (whole-world record cannot hold the intended population);
  - VITA-BUG-0156.
  All are reproduced in Node at `4bacc22`.
- **Options:**
  - (a) Local localStorage patches only.
  - (b) **Stage P:** hash-bound loads, copy-aside before rotation, re-read before write, per-session staging, deep validation, commit only after N real trial frames, deterministic legacy ids, and a Web Locks single writer (if the artifact sandbox allows it; unverified) with a re-read fallback. No format change.
  - (c) **Stage R:** IndexedDB immutable revisions with a transactional head pointer, chunked citizen storage, bounded checkpoints, a synchronous pagehide journal, and a migration with dual-write of a `vita_save_v2` mirror.
- **Recommendation:** (b) now, then (c) after the citizen store (DEC-009), so there is one migration.
  - (a) alone cannot close 0138 across processes and cannot fix 0150.
- **Consequences:**
  - Async exit paths.
  - A new format that older builds read only through the mirror.
  - A test fake for IndexedDB.
  - Same-origin eviction risk unchanged.
- **Rollback:** localStorage records untouched for two releases; revert commits.

### DEC-008 — Ordered simulation time and command admission
- **Status:** **Approved by Christian** (December 11, 2026). Implementation is step R2 (not authorized yet).
- **Problem:**
  - VITA-BUG-0140 (a skip changes survival);
  - 0141 and 0142 (shift and arrest settlement);
  - 0143 (a skip under the menu hold);
  - 0132 and 0131 (mutations while frozen);
  - 0155 (tier timer rates);
  - 0157 (Wants timers);
  - 0165 (a save inside `advance`).
- **Options:**
  - (a) Local fixes per call site.
  - (b) **One tick and an ordered event queue** keyed `(t, seq)`, under `simStep`:
    - skips process events in order;
    - saves only at commit points;
    - occurrence identities for shifts, payroll and sentences;
    - input as commands admitted at tick start;
    - drawn units' timers on street dt.
- **Recommendation:** (b).
  - It keeps DEC-006: the Pause holds, the ×1 street tier and Christian's automatic ×1 rules.
  - **It reopens DEC-006's rejected alternative 2** (a fixed-step rewrite). The objection then was that walkers would race at ×6 and ×30. Here the tick governs only the clock, the far tier and the rules, and the street stays ×1 presentation.
  - Interface operations stay admitted under the speed-0 and menu holds, per DEC-011. Which phone actions count needs Christian's decision.
  - R2 and R3 are gated on invariants and multi-seed outcomes. Hash parity applies after R2.
  - The defect class "mutation outside the kernel" has recurred twice.
- **Consequences:**
  - Calibrated outcomes may shift.
  - Tests that relied on particular random draws must assert properties; any failure is reported, never weakened.

### DEC-009 — Authoritative citizen store, stable identity, embodiment registry
- **Status:** **Approved by Christian** (December 11, 2026). Implementation is step R3 (not authorized yet). Embodiment
  reconstruction is on the roadmap. Population is qualified separately at 120, 1,000, 2,600 and 10,000 persistent named
  citizens; growth must keep every existing identity, relationship, location, history and saved state (DEC-014).
- **Problem:** VITA-BUG-0144, 0149, 0158, 0160–0162, 0099, 0100, 0145–0148.
- **Options:**
  - (a) Widen the sparse save filter and patch each transition.
  - (b) **A citizen store:**
    - mutation API and dirty tracking;
    - age from birth day;
    - stable persistent ids, `genVersion`, city seed and size;
    - a whereabouts and embodiment registry with shared eligibility;
    - discovery and witnesses only from nearby perceivers.
- **Recommendation:** (b), designed with DEC-005R stage R. Fixing sparse saves makes saves larger, so storage and store must be designed together.
- **Needs authorization:**
  - a citizen-id migration;
  - the target population that sets the storage budget.

### DEC-010 — Engine-independent simulation core (Unreal reference boundary)
- **Status:** **Approved by Christian** (December 11, 2026). R0 started it: `js/rand.js` (pure seeded helpers) and
  `js/clock.js` (clock advance loadable in Node). Portability means specifications, data, tests and a reference
  implementation; no literal code compatibility with Unreal is promised. R8 (Unreal portability proof) is future, not authorized.
- **Problem:** VITA-BUG-0151.
  - Simulation modules load three.js and the DOM through `tex.js` and `people.js`.
  - There are 116 textual `Math.random` uses in people, nemesis, sim, empire and life.
  - Time domains are mixed and ids are array indices.
  - Unreal parity cannot be demonstrated.
- **Proposal:**
  - a `core/` layer with an import lint;
  - seeded named RNG streams saved with the state;
  - the DEC-008 tick;
  - a units table;
  - a canonical snapshot hash as the parity contract.
- **Consequence:** the browser build becomes a reproducible gameplay reference. Rendering stays reserved for Unreal.

## Proposed for Phase 4.1 (not in effect; awaiting authorization)

### DEC-012 — One writer per save profile; read-only secondary windows; coordinated takeover
- **Date / status:** December 11, 2026. **Decided by Christian** (executive decision 9). Implementation: limited R1.
- **Decision:** a save profile has one writing window. Other windows are read-only by default. Ownership moves only by an
  explicit, confirmed takeover that asks the owner to save and yield, protects unsaved progress, detects a stale, suspended or
  crashed owner, and revokes the old writer safely. Not an advisory localStorage flag alone: Web Locks where available, with
  fencing; a documented degraded fallback elsewhere. Export and recovery are offered whenever ownership cannot be established.
- **Consequence:** the DEC-005 stale-window detection stays as a second layer. Full fencing comes with R4 (IndexedDB transactions).

### DEC-013 — Incident retention and witness provenance are authoritative architecture
- **Date / status:** December 11, 2026. **Decided by Christian** (executive decision 10). Implementation: R3/R5 (not authorized).
- **Decision:** open incidents are never compacted away (VITA-BUG-0146); witnesses keep what they actually perceived, including
  through incapacitation (0147); whether and when they report depends on consciousness and medical condition, retained memory,
  actual sensory exposure, identification confidence, opportunity to communicate, willingness, relationships, fear and personal
  circumstances. No omniscient witnesses, no guaranteed reporting (0148). World truth, citizen knowledge, police knowledge and
  player knowledge stay separate. Not to be solved by temporary patches; the R1b interim fixes in the 4.1R plan are withdrawn.

### DEC-014 — Population qualification levels and identity-preserving growth
- **Date / status:** December 11, 2026. **Decided by Christian.**
- **Decision:** separate qualification levels of 120, 1,000, 2,600 and 10,000 persistent named citizens. Expanding the population
  preserves identities, relationships, locations, histories and saved state (VITA-BUG-0149). Baselines: `tests/perf_scale.mjs` (R0).

### DEC-015 — Controlled reconstruction, feature freeze and the R0–R8 roadmap
- **Date / status:** December 11, 2026. **Decided by Christian.**
- **Decision:** controlled architectural reconstruction (no full rewrite), with a temporary freeze on new gameplay features. Roadmap:
  R0 qualification; R1 emergency save protection; R2 simulation foundation; R3 authoritative world state; R4 permanent persistence;
  R5 living world; R6 integration; R7 production qualification; R8 Unreal portability proof (future, not authorized). Each step
  needs its own authorization. No interim build is published; the live build stays an experimental reference whose reliability
  limits are stated in tester-facing documentation. Presentation keeps functional interiors, characters, movement, animation,
  controls, UI, readability and feedback; high fidelity is reserved for Unreal.

### DEC-P01 — One simulation step for the game and the tests
- **Status:** Superseded by DEC-006 (implemented in Phase 4.1B).
- **Problem:** VITA-BUG-0097, 0098, 0102.
- **Proposal:**
  - A single `simStep(simDt)` owns every simulation call, with an explicit time scale per tier.
  - `frameInner` and `worldStep` both call it; rendering stays outside.
  - Pause sets `simDt` to 0 for everything.
- **Alternative:** add `menuPause` guards to each call in the frame loop. This is cheaper, but the two loops would keep drifting apart.
- **Risks:**
  - Changing the street tier's time scale affects how traffic and walkers look at ×6 and ×30.
  - Every test that drives `worldStep` must be re-run.

### DEC-P02 — An embodiment registry and far-tier citizen locations
- **Status:** Proposed; not started. Folded into DEC-009 (Phase 4.1R).
- **Problem:** VITA-BUG-0099, 0100 and 0112 (`ARCHITECTURE_GAP_ANALYSIS.md` §9.7).
- **Proposal:**
  - `embody(cit, where)` and `disembody(cit)` become the only way any system gives a citizen a body.
  - Each citizen keeps a far-tier location record (lot, street segment or vehicle), updated by events and written back on despawn.
  - An `assertWorld()` invariant check verifies one body per citizen.
- **Risks:**
  - This touches every spawn path.
  - Save schema: if locations are saved, a migration is needed. That makes VITA-BUG-0107 a prerequisite.

### DEC-P03 — State owners and an evidence ledger
- **Status:** Partly implemented (the evidence ledger, `Sim.addEvidence`, Phase 4.1B); the rest is folded into DEC-010 and step R6 (Phase 4.1R).
- **Problem:** VITA-BUG-0101 and 0049 (`ARCHITECTURE_GAP_ANALYSIS.md` §9.1, roadmap B1/B2).
- **Proposal:**
  - `Sim.addEvidence(case, amount, source)` becomes the only writer of evidence, and it records the source.
  - An event journal with subscribe-by-kind replaces the single-slot hooks and the functions patched over in `game.js`.

### DEC-P04 — Save safety
- **Status:** Superseded by DEC-005 (December 10, 2026).
- **Problem:** VITA-BUG-0103 to 0108.
- **Proposal:**
  - Every exit goes through one checked-save guard.
  - Before deleting anything on a full store, check whether the save could fit at all.
  - Cap the number of archives, asking the player before removing any.
  - Validate the full save structure, and trial-apply an import before committing it.
  - Use single-writer ownership across tabs.
  - Refuse to overwrite a save from a newer schema.
  - Store unreadable copies through `saves.js`.
- **Order:** these go first in Phase 4.1, because they are release blockers.

## Earlier decisions (recorded retroactively)
| ID | Decision | Source records | Status |
|---|---|---|---|
| DEC-R01 | Stream storefront names near the camera; no texture per name at build time | VITA-BUG-0044; CLAUDE.md "Practical notes" | Recorded retroactively |
| DEC-R02 | Staged startup with stage timing and error reporting (`window.__vitaBoot`) | `ARCHITECTURE.md` "Startup sequence" | Recorded retroactively |
| DEC-R03 | Resilient saves: checked writes, rolling generations, backup, unreadable copy kept, slots, archives, export/import | VITA-BUG-0046, 0076; `ARCHITECTURE.md` persistence section | Recorded retroactively. Gaps: VITA-BUG-0103 to 0108 |
| DEC-R04 | No large refactor after the architecture gap analysis; sequence the gaps through the roadmap | `ARCHITECTURE_GAP_ANALYSIS.md`; `ROADMAP.md` | Recorded retroactively |
