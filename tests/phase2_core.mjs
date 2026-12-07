// Phase 2 core checks, headless: assault as a crime with a conscious victim, the victim's own decision, the middle tier
// of the decision table, repeated attacks updating one case, officers assaulted bringing backup, warrants served by a
// unit that drives to an address, demand-placed storefronts with unique names. Run: node tests/phase2_core.mjs
import { check, done, section } from './lib.mjs';
globalThis.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = v; } };
const P = await import('../js/people.js'); const Sim = await import('../js/sim.js'); const LF = await import('../js/life.js'); const M = await import('../js/map.js');
P.genPopulation(2600); (await import('../js/gangs.js')).init(); const C = P.citizens; // the game's own population size and gang assignment
const S = { t: 13 * 60 + 600 * 1440, cases: [], grudges: {}, money: 100, look: { top: '#333333', pants: '#222222', shoes: '#111111', build: 1, height: 1 }, masked: false, contacts: [], traits: [], skills: { 'Street Smarts': 0 }, skillPeak: {}, skillXp: { 'Street Smarts': 0 }, stats: {}, record: [], nemeses: [], notoriety: 0, home: -1, couch: -1 };
Sim.setState(S);
const run = (sec, step = .5) => { for (let k = 0; k < sec / step; k++) { S.t += step / 6; LF.update(step); } };
const hosp = M.lots.find(l => l.name === 'Exchange General'); const sx = hosp.door.x + 300, sz = hosp.door.z + 60;
let obs = []; LF.host.observers = (x, z, r) => obs.filter(o => Math.hypot(o.x - x, o.z - z) < r);
const free = () => C.filter(c => c.alive !== false && c.age >= 18 && c.job !== 'officer' && !c.gang && (!c.health || c.health.state === 'ok'));

section('decision table: an assault is its own tier (not a shove, not a shooting)');
{ const pool = free().slice(100, 400); let call = 0, none = 0; const kinds = new Set();
  for (const c of pool) { const a = LF.decide(c, { kind: 'assault', x: 0, z: 0, actor: 'player', victim: null }, { saw: true, heard: false }); kinds.add(a.kind); if (a.call != null) call++; else none++; }
  check('a good share of people who saw a stranger hit someone call it in', call > pool.length * .35 && call < pool.length * .95, `${call}/${pool.length}`);
  check('some decide it is not their business (no omniscient reporting)', none > 0, none);
  check('reactions vary by temperament', kinds.size >= 3, [...kinds].join(','));
  let callMinor = 0; for (const c of pool) if (LF.decide(c, { kind: 'theft', x: 0, z: 0, actor: 'player', victim: null }, { saw: true }).call != null) callMinor++;
  check('an assault is called in more often than a petty theft', call > callMinor, `${call} vs ${callMinor}`);
  let heardCall = 0; for (const c of pool) if (LF.decide(c, { kind: 'assault', x: 0, z: 0, actor: 'player', victim: null }, { saw: false, heard: true }).call != null) heardCall++;
  check('only hearing a scuffle rarely produces a call', heardCall < call * .5, `${heardCall} vs ${call}`); }

section('the victim of an assault decides about the police (they were there; they need not "perceive" it)');
{ const pool = free().slice(500, 700); let calls = 0;
  for (const c of pool) { const I = LF.incident('Assault', { x: sx + c.id, z: sz, sev: 2, perp: 'player', victim: c.id, fresh: true }); LF.injure(c, { kind: 'blunt', ko: false, by: 'player', inc: I.id }); const d = LF.victimDecides(c, I.id, { saw: true, kind: 'assault' }); if (d && d.call != null) calls++; }
  check('most conscious victims report an assault', calls > pool.length * .5, `${calls}/${pool.length}`);
  check('not every victim does (some settle it themselves or keep quiet)', calls < pool.length, `${calls}/${pool.length}`);
  const v = pool[pool.length - 1]; check('the victim\'s file records the decision', (v.mem || []).some(m => /call the police|settle it/.test(m.what)), (v.mem || []).map(m => m.what).join(' | '));
  const I = LF.L().inc.find(i => i.victims.includes(v.id)); check('the victim is a witness of their own assault, with the attacker\'s face', I.witnesses.some(w => w.id === v.id && w.victim && w.saw && w.perp === 'player'));
  const gang = C.filter(c => c.gang && c.alive !== false && c.age >= 18).slice(0, 80); let gcalls = 0; for (const c of gang) { const I2 = LF.incident('Assault', { x: sx, z: sz + c.id, sev: 2, perp: 'player', victim: c.id, fresh: true }); const d = LF.victimDecides(c, I2.id, { saw: true }); if (d && d.call != null) gcalls++; }
  check('people in the life call the police far less', gang.length > 20 && gcalls / gang.length < calls / pool.length, `${gcalls}/${gang.length}`);
  const out = free().at(-11); const I3 = LF.incident('Assault', { x: sx, z: sz - 999, sev: 2, perp: 'player', victim: out.id, fresh: true }); LF.injure(out, { kind: 'blunt', ko: true, by: 'player', inc: I3.id });
  check('an unconscious victim decides nothing until they wake', LF.victimDecides(out, I3.id, { saw: true }) === null); }

section('a victim\'s call reaches dispatch with the suspect on it');
{ S.t += 30; S.life = null; /* fresh incident list and units: the section above sent every car */ const c = free().at(-3); const I = LF.incident('Assault', { x: sx, z: sz + 500, sev: 2, perp: 'player', victim: c.id, fresh: true }); LF.injure(c, { kind: 'blunt', ko: false, by: 'player', inc: I.id });
  // force the decision path deterministically: a citizen with the highest conscience we have
  const honest = free().filter(q => !q.gang).sort((a, b) => LF.dials(b).conscience - LF.dials(a).conscience).find(q => { const k = ((q.id * 2654435761 >>> 0) % 1000) / 1000; return k < .6; });
  const I2 = LF.incident('Assault', { x: sx + 40, z: sz + 520, sev: 2, perp: 'player', victim: honest.id, fresh: true }); LF.injure(honest, { kind: 'blunt', ko: false, by: 'player', inc: I2.id }); const d = LF.victimDecides(honest, I2.id, { saw: true });
  check('an honest victim schedules a call', d && d.call != null, JSON.stringify(d));
  run(60 * 6);
  check('their report went in and named the attacker (they saw your face)', I2.reports.some(r => r.by === honest.id) && I2.named, `${I2.reports.length} reports, named ${I2.named}`);
  check('a police unit was sent to the assault', I2.police.length >= 1, I2.police.join(',')); }

section('an officer assaulted: the officer radios it at once and every nearby car comes');
{ S.life = null; const off = C.find(c => c.job === 'officer' && LF.canAct(c) && !(c.duty && c.duty.busy)); const I = LF.incident('Assaulting a police officer', { x: sx - 400, z: sz, sev: 3, perp: 'player', victim: off.id, fresh: true });
  LF.injure(off, { kind: 'blunt', ko: false, by: 'player', inc: I.id }); const d = LF.victimDecides(off, I.id, { saw: true }); check('the officer reports immediately (radio)', d && d.call <= .5, JSON.stringify(d));
  run(10); check('two police units respond to an officer assaulted', I.police.length >= 2, I.police.join(',')); }

section('one incident, one case: repeated blows make the same case worse');
{ const before = S.cases.length; const c = free().at(-7); let inc = null;
  Sim.hooks.perceive = (kind, sev, ctx) => { const I = LF.incident(kind, { x: sx + 900, z: sz, sev, perp: 'player', victim: ctx.victim }); inc = I.id; return { witnesses: [], perceived: true, inc: I.id }; };
  Sim.hooks.linkCase = (incId, caseId) => { const I = LF.incById(incId); if (I && I.caseId == null) I.caseId = caseId; };
  Sim.hooks.caseOf = incId => { const I = LF.incById(incId); return I && I.caseId != null ? S.cases.find(x => x.id === I.caseId) : null; };
  const ctx = { victim: c.id, x: sx + 900, z: sz, wealth: .4, witnesses: [], night: false, where: 'the street', district: 'Test' };
  const r1 = Sim.crime('Assault', 2, ctx); const r2 = Sim.crime('Aggravated assault', 3, ctx); const r3 = Sim.crime('Aggravated assault', 3, ctx);
  check('three blows in one fight make one case, not three', S.cases.length === before + 1 && r1.id === r2.id && r2.id === r3.id, `${S.cases.length - before} cases`);
  const cs = S.cases.find(x => x.id === r1.id); check('the case escalated to the worst charge and counts every blow', cs.kind === 'Aggravated assault' && cs.sev === 3 && cs.counts === 3, `${cs.kind} sev ${cs.sev} counts ${cs.counts}`);
  S.t += 30; const r4 = Sim.crime('Assault', 2, ctx); check('a fight half an hour later is a new incident and a new case', r4.id !== r1.id); }

section('a warrant is served by a unit that drives to the address (no prompt without officers)');
{ const home = M.lots.find(l => l.kind === 'res' && l.door && Math.hypot(l.door.x - sx, l.door.z - sz) > 1500); const cs = { id: S.cases.length + 1, kind: 'Aggravated assault', sev: 3, ev: 12, named: true, closed: false, where: 'x', day: 0 }; S.cases.push(cs);
  const I = LF.serveWarrant(cs.id, home.id, cs.kind); const u = LF.units().find(q => q.inc === I.id);
  check('a warrant incident exists and a police unit is assigned to it', I && I.warrant && u && u.kind === 'police' && u.state === 'enroute', u && u.state);
  const x0 = u.x, z0 = u.z, d0 = Math.hypot(u.x - home.door.x, u.z - home.door.z); run(20);
  check('the unit physically travels toward the address', Math.hypot(u.x - home.door.x, u.z - home.door.z) < d0 && Math.hypot(u.x - x0, u.z - z0) > 50, `${Math.round(d0)} → ${Math.round(Math.hypot(u.x - home.door.x, u.z - home.door.z))} m`);
  check('serving the same warrant twice reuses the open visit', LF.serveWarrant(cs.id, home.id, cs.kind) === I);
  run(60 * 6 * 2); check('arrived', ['onscene', 'returning', 'available'].includes(u.state), u.state);
  run(60 * 6 * 40); check('nobody home: the visit ends and the unit leaves; the case stays open', !I.open && I.served === 'nobody home' && !cs.closed, `${I.served} ${u.state}`); }

section('storefronts: demand placement, one identity per place');
{ const biz = M.lots.filter(l => l.kind === 'biz'); const names = new Set(biz.map(l => l.name));
  check('every business has its own name', names.size === biz.length, `${biz.length - names.size} repeats`);
  const near = (t, r) => { const v = biz.filter(l => l.type === t); let n = 0; for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) if (Math.hypot(v[i].door.x - v[j].door.x, v[i].door.z - v[j].door.z) < r) n++; return n; };
  check('no two corner stores within 80 m', near('bodega', 80) === 0, near('bodega', 80));
  check('no two groceries within 180 m', near('grocery', 180) === 0, near('grocery', 180));
  check('no two gun stores within 500 m', near('gunstore', 500) === 0, near('gunstore', 500));
  const ware = M.lots.filter(l => l.type === 'warehouse'); check('warehouses are numbered, not 900 copies of one name', new Set(ware.map(l => l.name)).size === ware.length);
  check('the same lots are businesses as before (population and saves unaffected)', biz.every(l => l.legacy) && biz.length === 7956, biz.length);
  check('every business still has hours (open/closed works)', biz.every(l => M.hoursText(l))); }

done();
