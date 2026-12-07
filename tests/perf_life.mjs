// Performance of the shared state under load (headless): per-frame update cost with many people hurt at once and every
// unit busy, route planning cost, perception cost with a big crowd. Run: node tests/perf_life.mjs
import { check, done, section } from './lib.mjs';
globalThis.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = v; } };
const P = await import('../js/people.js'); const Sim = await import('../js/sim.js'); const LF = await import('../js/life.js'); const M = await import('../js/map.js');
P.genPopulation(1400); const C = P.citizens;
const S = { t: 13 * 60 + 600 * 1440, cases: [], grudges: {}, money: 100, look: { top: '#333333', pants: '#222222', shoes: '#111111', build: 1, height: 1 }, masked: false, contacts: [], traits: [], skills: { 'Street Smarts': 0 }, notoriety: 0, record: [], misc: {} };
Sim.setState(S);
const time = (n, f) => { const t0 = performance.now(); for (let i = 0; i < n; i++) f(i); return (performance.now() - t0) / n; };

section('route planning (Dijkstra over the road graph, 6.7k nodes)');
const a = M.lots.find(l => l.name === 'Exchange General').door, far = M.lots.filter(l => l.door).sort((p, q) => Math.hypot(q.door.x - a.x, q.door.z - a.z) - Math.hypot(p.door.x - a.x, p.door.z - a.z))[0].door;
const rt = time(20, () => LF.route(a.x, a.z, far.x, far.z)); console.log(`  cross-city route: ${rt.toFixed(1)} ms (once per dispatch, not per frame)`);
check('a cross-city route plans in under 60 ms', rt < 60, rt.toFixed(1) + ' ms');

section('a bad night: 40 incidents, 120 people hurt, every unit busy');
const vict = C.filter(c => c.alive !== false && c.age > 18 && c.job !== 'officer' && c.job !== 'paramedic').slice(100, 220);
for (let k = 0; k < 40; k++) { const x = a.x + (k % 8) * 300 - 1200, z = a.z + Math.floor(k / 8) * 300 - 600; const vs = vict.slice(k * 3, k * 3 + 3);
  const I = LF.incident('Aggravated assault', { x, z, sev: 3, perp: 'player', victim: vs.map(v => v.id) }); vs.forEach((v, i) => LF.injure(v, { kind: i === 0 ? 'gunshot' : 'blunt', zone: 'limb', ko: i === 2, inc: I.id, x, z })); LF.report(I.id, 'player'); }
const busy = LF.units().filter(u => u.state !== 'available').length; console.log(`  active people: ${LF.L().active.length}, busy units: ${busy}/${LF.units().length}`);
const up = time(600, () => { S.t += .05 / 6; LF.update(.05); }); console.log(`  LF.update per frame: ${(up * 1000).toFixed(0)} µs`);
check('the per-frame update stays under 1 ms under this load', up < 1, (up * 1000).toFixed(0) + ' µs');

section('perception with a crowd of 60 observers');
const crowd = C.slice(400, 460).map((c, i) => ({ cit: c, x: a.x + Math.cos(i) * (5 + i), z: a.z + Math.sin(i) * (5 + i), rot: i, busy: null }));
LF.host.observers = (x, z, r) => crowd.filter(o => Math.hypot(o.x - x, o.z - z) < r);
const I2 = LF.incident('Shots fired', { x: a.x, z: a.z, sev: 3, perp: 'player' });
const pc = time(50, () => LF.perceive({ kind: 'gunshot', x: a.x, z: a.z, inc: I2.id, actor: 'player', loud: 160, sight: 40, weapon: true }));
console.log(`  perceive() with 60 observers: ${pc.toFixed(2)} ms (once per event)`);
check('perception of one event with 60 observers under 5 ms', pc < 5, pc.toFixed(2) + ' ms');

section('save size');
const json = JSON.stringify(S.life); console.log(`  S.life JSON: ${(json.length / 1024).toFixed(0)} KB`);
check('life state stays under 600 KB in the save', json.length < 600 * 1024, (json.length / 1024).toFixed(0) + ' KB');
done();
