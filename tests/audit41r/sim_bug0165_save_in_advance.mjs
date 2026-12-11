// VITA-BUG-0165 (Phase 4.1R, R0 reproduction): Sim.save() runs inside clock.advance() (every second game hour), so a time skip
// commits a snapshot whose clock and needs have moved but whose life tier (responder units, life clock S.life.lastT) has not:
// clock.lifeCatchUp runs only after advance returns. If the page dies before the next save, a reload starts from that mixed
// snapshot and the responders' movement during the skip is lost (LF.update steps units by real dt, not by the clock gap).
// Real js/clock.js (the code game.js skip() runs), sim.js save/load, life.js. The reload is a fresh Node process.
// Expected: every committed snapshot is consistent (S.life.lastT == S.t, within one tick). Actual: checked below.
// Run: node tests/audit41r/sim_bug0165_save_in_advance.mjs — REPRODUCED / NOT REPRODUCED, exit 1 if reproduced.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { writeFileSync, readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os'; import { join } from 'node:path';
const [mode, path] = process.argv.slice(2);
const unitView = u => u && { state: u.state, x: Math.round(u.x), z: Math.round(u.z), inc: u.inc };
if (!mode) {
  const { boot, file, verdict } = await import('./sim_common.mjs');
  const { Sim, LF, M, C, CL } = await boot({ seed: 165 });
  const S = Sim.newState(file()); Sim.setState(S); S.t = 4 * 1440 + 21 * 60 + 10; LF.update(0); CL.syncHour(S.t);
  // an assault far from the nearest precinct is called in by the player: a police car is dispatched and on its way
  const v = C.find(c => c.role === 'worker' && c.job !== 'officer' && c.alive !== false && !c.health); const L0 = M.lots.filter(l => l.kind === 'res' && l.door)[200];
  const I = LF.incident('Assault', { x: L0.door.x, z: L0.door.z, sev: 2, perp: 'npcZ', victim: v.id, fresh: true }); LF.report(I.id, 'player');
  for (let k = 0; k < 4; k++) LF.update(.5); const u = LF.units().find(q => q.inc === I.id && q.kind === 'police');
  if (!u) { console.log('fixture: no police unit dispatched'); process.exit(2); }
  const atStart = { t: S.t, unit: unitView(u) };
  const MINS = 600; let saves = 0; const set0 = localStorage.setItem; localStorage.setItem = (k, val) => { if (k === 'vita_save_v2') saves++; return set0.call(localStorage, k, val); };
  CL.advance(MINS, { outside: false, sleeping: true }); // game.js skip(): advance ...
  const raw = localStorage.getItem('vita_save_v2'); const snap = JSON.parse(raw); // ... the last commit made inside advance
  CL.lifeCatchUp(MINS); // ... then lifeSkip; no save follows until the next even hour of play
  const committed = { t: snap.S.t, lifeLastT: snap.S.life.lastT, unit: unitView(snap.S.life.units.find(q => q.id === u.id)) };
  const noCrash = { t: S.t, lifeLastT: LF.L().lastT, unit: unitView(u) };
  const dir = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'vita0165-')); const f = join(dir, 'save.json'); writeFileSync(f, raw);
  const reload = JSON.parse(execFileSync(process.execPath, [fileURLToPath(import.meta.url), 'reload', f], { encoding: 'utf8' }).trim().split('\n').pop());
  const out = { atStart, savesDuringSkip: saves, committed, noCrash, reloadThenOneSecond: reload }; console.log(JSON.stringify(out));
  const gap = committed.t - committed.lifeLastT;
  verdict(gap >= 60, `a ${MINS}-minute skip made ${saves} commit(s) inside advance; the last one has clock ${committed.t} but life clock ${committed.lifeLastT} (${gap} game minutes behind) and the police unit as at the skip start (${JSON.stringify(committed.unit)}); without a crash the unit ends ${JSON.stringify(noCrash.unit)}; after a reload from that commit and 1 s of play it is ${JSON.stringify(reload.unit)}`);
} else {
  const { boot, memStorage } = await import('./sim_common.mjs'); const st = memStorage([['vita_save_v2', readFileSync(path, 'utf8')]]);
  const { Sim, LF, CL } = await boot({ seed: 165, storage: st }); const s = Sim.load(); if (!s) { console.log(JSON.stringify({ loadFailed: Sim.lastLoadResult })); process.exit(0); }
  Sim.setState(s); CL.syncHour(s.t); const id = JSON.parse(readFileSync(path, 'utf8')).S.life.units.find(q => q.inc != null && q.kind === 'police')?.id;
  LF.update(.5); LF.update(.5); const u = LF.units().find(q => q.id === id);
  console.log(JSON.stringify({ t: s.t, lifeLastT: LF.L().lastT, unit: unitView(u) }));
}
