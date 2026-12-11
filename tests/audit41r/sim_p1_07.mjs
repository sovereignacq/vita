// P1-07 (Phase 4.1R audit): open incidents disappear; a pending witness call is lost; hourly discovery invents a witness.
// Real life.js / people.js / sim.js, headless. Run: node tests/audit41r/sim_p1_07.mjs — REPRODUCED / NOT REPRODUCED, exit 1 if reproduced.
import { boot, file, verdict } from './sim_common.mjs';
const { P, Sim, LF, M, C } = await boot({ seed: 2024 });
const S = Sim.newState(file()); Sim.setState(S); S.t = 3 * 1440 + 14 * 60; LF.update(0);
const out = {};
// (a) the 60-incident cap: 60 incidents, one closed at index 51, then a 61st
{ const Lf = LF.L(); Lf.inc.length = 0; for (let k = 0; k < 60; k++) LF.incident('Theft', { x: k * 100, z: 0, perp: 'npc' + k, fresh: true });
  Lf.inc[51].open = false; const openBefore = Lf.inc.filter(i => i.open).length; const ids0 = new Set(Lf.inc.filter(i => i.open).map(i => i.id));
  LF.incident('Theft', { x: 99999, z: 0, perp: 'npc60', fresh: true }); const openAfter = Lf.inc.filter(i => i.open).length;
  out.cap = { openBefore, openAfter, openRemoved: [...ids0].filter(id => !LF.incById(id)).length, total: Lf.inc.length }; Lf.inc.length = 0; }
// (b) a witness scheduled to call is knocked out before the call is due: the pending call is spliced and never comes back
{ const w = C.find(c => c.role === 'worker' && c.job !== 'officer' && c.alive !== false && !c.health); const v = C.find(c => c.role === 'worker' && c.job !== 'officer' && c.alive !== false && c !== w && !c.health);
  const I = LF.incident('Aggravated assault with a firearm', { x: 5000, z: 5000, sev: 4, perp: 'player', victim: v.id, fresh: true });
  LF.injure(v, { kind: 'gunshot', zone: 'limb', dmg: 1.2, by: 'player', inc: I.id, x: 5000, z: 5000 });
  LF.schedule(2, 'call', { by: w.id, inc: I.id, about: 'gunshot', saw: true }); const pend0 = LF.L().pend.filter(p => p.by === w.id).length;
  const I2 = LF.incident('Assault', { x: 9000, z: 9000, sev: 2, perp: 'npcX', victim: w.id, fresh: true }); LF.injure(w, { kind: 'blunt', ko: true, by: 'npcX', inc: I2.id, x: 9000, z: 9000 });
  for (let k = 0; k < 6 * 60 * 2; k++) { S.t += .5 / 6; LF.update(.5); } // 60 game minutes at ×1
  out.call = { pendingBefore: pend0, witnessState: LF.health(w).state, pendingAfter: LF.L().pend.filter(p => p.by === w.id && p.inc === I.id).length, reportsByWitness: I.reports.filter(r => r.by === w.id).length, totalReports: I.reports.length }; }
// (c) hourly discovery: an unreported casualty, nobody near; LF.hourTick picks "whoever walks past next"
{ const v = C.find(c => c.role === 'worker' && c.job !== 'officer' && c.alive !== false && !c.health); const L0 = M.lots.find(l => l.kind === 'res' && l.door);
  const I = LF.incident('Assault', { x: L0.door.x, z: L0.door.z, sev: 3, perp: 'npcY', victim: v.id, fresh: true }); LF.injure(v, { kind: 'blunt', ko: true, by: 'npcY', inc: I.id, x: L0.door.x, z: L0.door.z }); LF.health(v).out = 1e6;
  S.t += 30; let f = null; for (let h = 0; h < 24 && !f; h++) { LF.hourTick(c => c ? P.citizenState(c, Sim.hourOf(), Sim.dayIndex()) : null); f = I.witnesses.find(q => q.found); if (!f) S.t += 60; }
  if (f) { const c = C[f.id], st = P.citizenState(c, Sim.hourOf(), Sim.dayIndex()); const dist = L => L ? Math.round(Math.hypot(L.door.x - I.x, L.door.z - I.z)) : null;
    out.discover = { finder: c.id, finderStateAtThatHour: st, metresFromHome: dist(M.lots[c.home]), metresFromWork: c.work >= 0 ? dist(M.lots[c.work]) : null, hadBodyOnStreet: !!c.body }; } }
console.log(JSON.stringify(out));
const a = out.cap.openRemoved > 0, b = out.call.pendingAfter === 0 && out.call.reportsByWitness === 0, c = !!out.discover && out.discover.metresFromHome > 1000 && (out.discover.metresFromWork == null || out.discover.metresFromWork > 1000);
verdict(a || b || c, `(a) cap: adding #61 removed ${out.cap.openRemoved} OPEN incidents (open ${out.cap.openBefore}→${out.cap.openAfter}) [${a ? 'reproduced' : 'not'}]; (b) KO'd witness: pending call ${out.call.pendingBefore}→${out.call.pendingAfter}, their reports ${out.call.reportsByWitness}, witness now ${out.call.witnessState} [${b ? 'reproduced' : 'not'}]; (c) finder state "${out.discover?.finderStateAtThatHour}", ${out.discover?.metresFromHome} m from home, ${out.discover?.metresFromWork} m from work [${c ? 'reproduced' : 'not'}]`);
