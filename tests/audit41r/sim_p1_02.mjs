// P1-02 (Phase 4.1R audit, VITA-BUG-0140): does a time skip change who survives? Same seed, same start, same final clock.
// R0: both paths run the REAL game clock (js/clock.js advance / lifeCatchUp, the code game.js calls), not a copy.
// Path A steps the world the way game.js simStep does at x1 (clock advance(dt/6), then LF.update(dt)); the per-frame call
// order is taken from simStep, which itself needs a DOM. Path B is exactly what game.js skip() runs: advance(mins) for the
// whole span, then lifeCatchUp(mins). Each path runs in its own process so both start from identical module state.
// Run: node tests/audit41r/sim_p1_02.mjs   — prints REPRODUCED / NOT REPRODUCED, exits 1 if reproduced.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const mode = process.argv[2];
if (!mode) {
  const run = m => JSON.parse(execFileSync(process.execPath, [fileURLToPath(import.meta.url), m], { encoding: 'utf8', maxBuffer: 1 << 26 }).trim().split('\n').pop());
  const A = run('step'), B = run('skip');
  console.log('ordinary stepping:', JSON.stringify(A)); console.log('time skip        :', JSON.stringify(B));
  const diff = A.fate !== B.fate || A.firstReport !== B.firstReport;
  const { verdict } = await import('./sim_common.mjs');
  verdict(diff, `same start, same end clock (${A.endT} vs ${B.endT}): step → first report at game minute ${A.firstReport} (${A.minutesAfter} min after the shooting), victim ${A.fate}; skip → first report at ${B.firstReport} (${B.minutesAfter} min after), victim ${B.fate}${B.diedAt != null ? ', died at ' + B.diedAt : ''}`);
} else {
  const { boot } = await import('./sim_common.mjs');
  const { Sim, LF, M, C, CL } = await boot({ seed: 4242 });
  const { file } = await import('./sim_common.mjs');
  const S = Sim.newState(file()); Sim.setState(S); S.t = Math.floor(S.t / 1440) * 1440 + 22 * 60; // 22:00 — going to bed
  const hosp = M.lots.find(l => l.name === 'Exchange General'); const sx = hosp.door.x + 260, sz = hosp.door.z + 40;
  const crowd = C.filter(c => c.role === 'worker' && c.job !== 'officer' && c.job !== 'paramedic' && c.alive !== false).slice(40, 46);
  const obs = crowd.map((c, i) => ({ cit: c, x: sx + 10 + i * 3, z: sz + 5, rot: Math.PI, busy: null }));
  LF.host.observers = (x, z, r) => obs.filter(o => Math.hypot(o.x - x, o.z - z) < r);
  const victim = C.find(c => c.role === 'worker' && c.age < 50 && !crowd.includes(c) && c.job !== 'officer' && c.alive !== false);
  LF.update(0); const t0 = S.t;
  const I = LF.incident('Aggravated assault with a firearm', { x: sx, z: sz, sev: 4, perp: 'player', victim: victim.id });
  LF.injure(victim, { kind: 'gunshot', zone: 'torso', dmg: 2.4, by: 'player', inc: I.id, x: sx, z: sz });
  LF.perceive({ kind: 'gunshot', x: sx, z: sz, inc: I.id, actor: 'player', victim: victim.id, loud: 160, sight: 40, weapon: true, what: 'a shooting' });
  CL.syncHour(S.t); const MINS = 600; // game.js syncs the clock's hour counter on start/load
  if (mode === 'step') { const dt = .5; for (let k = 0; k < MINS * 6 / dt; k++) { CL.advance(dt / 6, { outside: false }); LF.update(dt); } }
  else { CL.advance(MINS, { outside: false, sleeping: true }); CL.lifeCatchUp(MINS); }
  const h = LF.health(victim);
  console.log(JSON.stringify({ endT: S.t, firstReport: I.reports[0]?.t ?? null, minutesAfter: I.reports[0] ? +(I.reports[0].t - t0).toFixed(2) : null, reports: I.reports.length, fate: h.state, diedAt: h.diedAt ?? null, cause: h.cause ?? null }));
}
