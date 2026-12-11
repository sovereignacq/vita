// P0-01: loading the previous backup (PREV) loads the wrong revision, or loses the only copy of it.
// Real modules: js/sim.js (serialize, save, load, checkSave) and js/saves.js (list, promote, setAside, writeMain).
// The in-play path is game.js chooseLoad(x) -> guardedExit('load', go) -> Sim.save() -> go() -> SV.promote(x.key).
import { reset, store, F, raw, moneyOf, holders, P, Sim, SV, fresh, file, verdict, clearFaults } from './harness.mjs';
P.genPopulation(2600);
const out = []; let bad = false;
let clock = Date.parse('2026-12-11T12:00:00Z'); Date.now = () => clock; // deterministic real-time clock (rolling generations rotate every 10 real minutes)
// one life saved three times in one page session: $100, $200, $300  ->  MAIN=$300, PREV=$200, gen_0=$100 (first rotation)
function build() { reset(); const s = Sim.newState(file({})); Sim.setState(s); SV.adopt({ key: 'vita_none', raw: null, rev: 0 });
  clock += 3600e3; for (const m of [100, 200, 300]) { clock += 60e3; s.money = m; if (!Sim.save()) throw new Error('setup save failed ' + JSON.stringify(Sim.lastSaveResult)); }
  F.log = []; return s; }
const where = () => ['vita_save_v2', 'vita_save_v2_prev', ...[...store.keys()].filter(k => k.startsWith('vita_gen_') || k.startsWith('vita_archive_')).sort()].map(k => k.replace('vita_', '') + '=$' + moneyOf(raw(k))).join(' ');

// ---- A. in play ----
build(); out.push('A setup:  ' + where());
{ const row = SV.list(Sim.checkSave).find(x => x.key === SV.PREV); out.push(`A Load game row chosen: key=${row.key} label="${row.label}" (money in the row's record now: $${moneyOf(raw(row.key))})`);
  const saved = Sim.save(); // guardedExit('load'): "Your current game is saved first"
  out.push(`A guardedExit save ok=${saved}; after it: ` + where());
  const r = SV.promote(row.key, Sim.checkSave); out.push(`A promote(${row.key}) -> ok=${r.ok} code=${r.code} archived=${r.archived}`);
  const s = Sim.load(); // reload with vita_auto -> Continue
  out.push(`A after reload + Continue: loaded $${s && s.money} (key ${Sim.lastLoadResult.key}); stores: ` + where());
  const h = holders(200); out.push(`A records holding $200 anywhere in storage: ${h.length ? h.join(',') : 'NONE'}`);
  if (r.ok && s && s.money !== 200) { bad = true; out.push('A => the player chose the $200 backup, the call reported success, and $' + s.money + ' was loaded.'); }
  if (!h.length) { bad = true; out.push('A => the $200 revision no longer exists in any key (rolling generations included).'); } }

// ---- B1. title screen (a new page session), the main write is refused (SecurityError) during promote ----
build(); { const T = await fresh(); out.push('B1 setup: ' + where());
  F.throwOn = k => k === T.MAIN ? 'SecurityError' : null;
  const r = T.promote(T.PREV, Sim.checkSave); clearFaults();
  out.push(`B1 promote(PREV) with the main write refused -> ok=${r.ok} code=${r.code} why="${r.why}"`);
  out.push('B1 after: ' + where()); const h = holders(200); out.push(`B1 records holding $200: ${h.length ? h.join(',') : 'NONE'}`);
  if (!r.ok && !h.length) { bad = true; out.push('B1 => the call failed ("nothing was overwritten") but PREV was already replaced by $300; the only $200 copy is gone.'); } }

// ---- B2. same, but the failure is a genuinely full store: right after PREV is rewritten the store has 1 char less than it holds ----
build(); { const T = await fresh();
  F.onSet = (k) => { if (k === T.PREV && F.quota === Infinity) F.quota = [...store].reduce((n, [a, b]) => n + a.length + b.length, 0) - 1; };
  const r = T.promote(T.PREV, Sim.checkSave); const log = F.log.slice(); clearFaults();
  out.push(`B2 promote(PREV) on a store that is full once PREV is rewritten -> ok=${r.ok} code=${r.code}; writes: ${log.join(' | ')}`);
  out.push('B2 after: ' + where()); const h = holders(200); out.push(`B2 records holding $200: ${h.length ? h.join(',') : 'NONE'}`);
  if (!h.length) { bad = true; out.push('B2 => $200 lost (ok=' + r.ok + ').'); } }
verdict('P0-01', bad, out);
