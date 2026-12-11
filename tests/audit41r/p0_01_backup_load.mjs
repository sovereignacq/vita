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

// ---- A. in play: the game's real order since R1 (game.js chooseLoad: bind = SV.select(x.key, checkSave, x.hash) when the
// player confirms -> guardedExit('load') -> Sim.save() -> SV.promote(sel)). This is the verdict path.
// Test-script change (R1, qa-engineer): the pre-R1 order (Sim.save, then promote(key)) is kept below as A0, information only.
build(); out.push('A setup:  ' + where());
{ const row = SV.list(Sim.checkSave).find(x => x.key === SV.PREV); const chosen = raw(row.key);
  out.push(`A Load game row chosen: key=${row.key} label="${row.label}" hash=${row.hash} (money in the row's record now: $${moneyOf(chosen)})`);
  const sel = SV.select(row.key, Sim.checkSave, row.hash); out.push(`A select -> ok=${sel.ok} code=${sel.code} copy=${sel.copy}`);
  if (!sel.ok) { bad = true; out.push('A => select refused an unchanged row: ' + sel.why); }
  const saved = Sim.save(); // guardedExit('load'): "Your current game is saved first"
  out.push(`A guardedExit save ok=${saved}; after it: ` + where());
  const r = sel.ok ? SV.promote(sel, Sim.checkSave) : { ok: false, code: 'not-selected' }; out.push(`A promote(sel) -> ok=${r.ok} code=${r.code} archived=${r.archived}`);
  const landed = raw(SV.MAIN); const same = SV.bare(landed) === SV.bare(chosen);
  out.push(`A MAIN now holds the selected bytes (modulo the rev/sid/ep envelope): ${same}`);
  if (r.ok && !same) { bad = true; out.push('A => promote reported success but MAIN does not hold the selected bytes.'); }
  if (!r.ok) { bad = true; out.push('A => the load of the chosen backup failed: ' + r.code + ' ' + r.why); }
  const s = Sim.load(); // reload with vita_auto -> Continue
  out.push(`A after reload + Continue: loaded $${s && s.money} (key ${Sim.lastLoadResult.key}); stores: ` + where());
  const h = holders(200); out.push(`A records holding $200 anywhere in storage: ${h.length ? h.join(',') : 'NONE'}`);
  if (r.ok && s && s.money !== 200) { bad = true; out.push('A => the player chose the $200 backup, the call reported success, and $' + s.money + ' was loaded.'); }
  if (!h.length) { bad = true; out.push('A => the $200 revision no longer exists in any key (rolling generations included).'); }
  const h3 = holders(300); out.push(`A records holding $300 (the game saved before the load) anywhere: ${h3.length ? h3.join(',') : 'NONE'}`);
  if (!h3.length) { bad = true; out.push('A => the $300 progress saved by the pre-load save was lost.'); }
  const sels = [...store.keys()].filter(k => k.startsWith(SV.SEL)); out.push(`A selection copies left after the load: ${sels.join(',') || 'none'}`); }

// ---- A0. in play, pre-R1 order (Sim.save, then promote(key)): INFORMATION ONLY, not part of the verdict ----
build(); out.push('A0 (info) setup:  ' + where());
{ const row = SV.list(Sim.checkSave).find(x => x.key === SV.PREV); out.push(`A0 Load game row chosen: key=${row.key} label="${row.label}" (money in the row's record now: $${moneyOf(raw(row.key))})`);
  const saved = Sim.save();
  out.push(`A0 guardedExit save ok=${saved}; after it: ` + where());
  const r = SV.promote(row.key, Sim.checkSave); out.push(`A0 promote(${row.key}) -> ok=${r.ok} code=${r.code} archived=${r.archived}`);
  const s = Sim.load();
  out.push(`A0 after reload + Continue: loaded $${s && s.money} (key ${Sim.lastLoadResult.key}); stores: ` + where());
  const h = holders(200); out.push(`A0 records holding $200 anywhere in storage: ${h.length ? h.join(',') : 'NONE'}`);
  out.push(`A0 (info) the old order ${r.ok && s && s.money !== 200 ? 'still loads $' + (s && s.money) + ' for a $200 row (expected: the binding lives in select, which this order skips)' : 'loaded $' + (s && s.money)}`); }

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
