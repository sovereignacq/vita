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

## Proposed for Phase 4.1 (not in effect; awaiting authorization)

### DEC-P01 — One simulation step for the game and the tests
- **Status:** Proposed.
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
- **Status:** Proposed.
- **Problem:** VITA-BUG-0099, 0100 and 0112 (`ARCHITECTURE_GAP_ANALYSIS.md` §9.7).
- **Proposal:**
  - `embody(cit, where)` and `disembody(cit)` become the only way any system gives a citizen a body.
  - Each citizen keeps a far-tier location record (lot, street segment or vehicle), updated by events and written back on despawn.
  - An `assertWorld()` invariant check verifies one body per citizen.
- **Risks:**
  - This touches every spawn path.
  - Save schema: if locations are saved, a migration is needed. That makes VITA-BUG-0107 a prerequisite.

### DEC-P03 — State owners and an evidence ledger
- **Status:** Proposed.
- **Problem:** VITA-BUG-0101 and 0049 (`ARCHITECTURE_GAP_ANALYSIS.md` §9.1, roadmap B1/B2).
- **Proposal:**
  - `Sim.addEvidence(case, amount, source)` becomes the only writer of evidence, and it records the source.
  - An event journal with subscribe-by-kind replaces the single-slot hooks and the functions patched over in `game.js`.

### DEC-P04 — Save safety
- **Status:** Proposed.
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
