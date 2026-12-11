# Test fixtures

Committed in Phase 4.1R step R0 (VITA-BUG-0153) so that `tests/persist_core.mjs` section M runs on a fresh checkout.
Before R0 these files lived only in a session scratchpad, and a checkout without them printed NOT RUN and still exited 0.
`persist_core.mjs` now reads this folder by default (`QA_SAVE_DIR` overrides it; `QA_LIVE_SIM` overrides the live `sim.js`)
and exits 1 when any of its fixture groups is NOT RUN.

| File | What it is | Origin | SHA-256 |
|---|---|---|---|
| `save_live_e584.json` | A main save (`localStorage.vita_save_v2`, schema 3, 221 citizen records) written by the live build **1796782298-e584** (game files of `99ff497`) | Made in an earlier session by booting that build headless (software GL) through `tests/boot.cjs`, adding $777 and stepping the world briefly, then `Sim.save()` and reading the key back | `eddbd0083adf4ca3949fca1e9e38d2cc395f92f959d5ec769961ddb7fd05de44` |
| `save_old_a2bd213.json` | A main save from the older build `a2bd213` (live 1796595803-6cfd), before `schema` existed (schema 2 by migration rules) | Same procedure on that build | `34077434306f1fd07779fd7f71eff16db6014337b63a28b3d6d8f0f4b081640f` |
| `live_e584_sim.js` | `js/sim.js` of the live build, byte-identical to `git show 99ff497:js/sim.js`. `persist_core.mjs` M1 extracts the live `checkSave` from it, to check that the live build accepts records written by the new code | `git show 99ff497:js/sim.js` | `6a26810c6f53ec8e33ed7aed381606ef6e3d066a3c21e03d9f3422d850f28a89` |

## Personal data check (R0)
Both saves were inspected before committing: every string value was listed and reviewed. They hold only game-generated data:
the character "Jordan Hale" (`@jordanhale`, fictional, made by the test), generated citizen names, place, business and unit names,
colours, job and state words, ids and numbers. No email addresses, real people's surnames, account names, device names, file
paths or URLs were found. **Nothing was scrubbed**; the files are byte-identical to the originals.
(`savedAt` in the e584 save is a game timestamp, not personal data.)

## Rules
- These are fixtures: tests may read them, never rewrite them. A new fixture gets a row here with its origin and hash.
- Never add a save taken from a real player's device without removing personal data first and saying so here.
