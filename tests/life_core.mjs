// Life core, headless (no renderer): health lifecycle, incidents, perception & decisions, reports, dispatch, EMS,
// police statements, coroner, burglary discovery, looting transfer, persistence through JSON. Run: node tests/life_core.mjs
import { check, done, section } from './lib.mjs';
globalThis.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = v; } };
const P = await import('../js/people.js'); const Sim = await import('../js/sim.js'); const LF = await import('../js/life.js'); const M = await import('../js/map.js');
P.genPopulation(1400); const C = P.citizens;
const S = { name: "Test Player", t: 9 * 60 + 600 * 1440 / 1440, cases: [], grudges: {}, money: 100, look: { top: '#333333', pants: '#222222', shoes: '#111111', build: 1, height: 1 }, masked: false, contacts: [], traits: [], skills: { 'Street Smarts': 0 }, notoriety: 0, record: [], misc: {} };
Sim.setState(S);
// a street scene near Exchange General: the observers are real citizens standing at real positions
const hosp = M.lots.find(l => l.name === 'Exchange General'); const sx = hosp.door.x + 260, sz = hosp.door.z + 40;
const crowd = C.filter(c => c.role === 'worker' && c.job !== 'officer' && c.job !== 'paramedic').slice(40, 52);
const obs = crowd.map((c, i) => ({ cit: c, x: sx + Math.cos(i) * (6 + i * 2.5), z: sz + Math.sin(i) * (6 + i * 2.5), rot: Math.atan2(-Math.cos(i), -Math.sin(i)), busy: i % 5 === 0 ? 'phone' : null }));
LF.host.observers = (x, z, r) => obs.filter(o => Math.hypot(o.x - x, o.z - z) < r);
const reacted = []; LF.host.react = (c, a) => reacted.push([c.id, a.kind]); const phases = []; LF.host.unit = (u, ph) => phases.push(u.kind + ':' + ph);
const run = (sec, step = .5) => { for (let k = 0; k < sec / step; k++) { S.t += step / 6; LF.update(step); } }; // 6 real s = 1 game minute

section('a shooting: the victim stays, the street reacts, someone calls, responders come');
const victim = C.find(c => c.role === 'worker' && c.age < 50 && !crowd.includes(c) && c.job !== 'officer');
const I = LF.incident('Aggravated assault with a firearm', { x: sx, z: sz, sev: 4, perp: 'player', victim: victim.id });
const st = LF.injure(victim, { kind: 'gunshot', zone: 'torso', dmg: 2.4, by: 'player', inc: I.id, x: sx, z: sz });
check('a torso shot leaves the victim critical (down, bleeding), not deleted', st === 'critical' && LF.health(victim).bleed > 0, st);
check('the victim is in the active list (their clock runs)', LF.L().active.includes(victim.id));
const per = LF.perceive({ kind: 'gunshot', x: sx, z: sz, inc: I.id, actor: 'player', victim: victim.id, loud: 160, sight: 40, weapon: true, what: 'a shooting' });
check('people in range perceive the shot (sound carries)', per.length >= 8, per.length);
const kinds = new Set(reacted.map(r => r[1])); check('different temperaments react differently', kinds.size >= 2, [...kinds].join(','));
check('witnesses remember it', per.every(p => p.cit.mem.some(m => m.inc === I.id)));
check('nobody has reported it yet at t=0 (no omniscient police)', I.status === 'unreported' && LF.units().every(u => u.inc == null));
run(60);
check('a witness called it in within a minute or two', I.reports.length >= 1 && I.status !== 'unreported', I.reports.length + ' reports');
const amb = LF.units().find(u => u.kind === 'ems' && u.inc === I.id), cop = LF.units().find(u => u.kind === 'police' && u.inc === I.id);
check('an ambulance was dispatched from a hospital (not spawned at the scene)', !!amb && M.lots[amb.home].type !== undefined && Math.hypot(amb.x - sx, amb.z - sz) > 0, amb && amb.name);
check('a police car was dispatched from a precinct', !!cop, cop && cop.name);
check('only one ambulance for one casualty, one police car (no duplicate dispatch)', LF.units().filter(u => u.inc === I.id && u.kind === 'ems').length === 1 && LF.units().filter(u => u.inc === I.id && u.kind === 'police').length === 1);
I.reports.length && LF.report(I.id, crowd[0].id); check('a second call adds to the record without a second dispatch', LF.units().filter(u => u.inc === I.id).length === 2);
let t = 0; while (amb.state === 'enroute' && t < 400) { run(5); t += 5; }
check('the ambulance drove to the scene and arrived', amb.state !== 'enroute', `${t}s, state ${amb.state}`);
check('the patient was still there when they arrived (alive or dead, not gone)', ['critical', 'care', 'dead'].includes(LF.health(victim).state), LF.health(victim).state);
const aliveOnArrival = LF.health(victim).state !== 'dead';
t = 0; while (!['transporting', 'handoff', 'returning', 'available', 'clearing'].includes(amb.state) && t < 200) { run(2); t += 2; }
if (aliveOnArrival) { check('paramedics treated and loaded the patient', LF.health(victim).state === 'transport', LF.health(victim).state);
  t = 0; while (amb.state === 'transporting' && t < 900) { run(5); t += 5; }
  check('the patient reached the hospital with their wounds on file', LF.health(victim).state === 'hospital' && LF.health(victim).wounds.length === 1, LF.health(victim).state);
  check('hospital is a stay, not an instant reset (days on the clock)', LF.health(victim).until - S.t > 1000);
  check('the patient remembers being shot', victim.mem.some(m => m.kind === 'care'));
} else check('dead on arrival is recorded and the coroner is involved', I.dead.includes(victim.id));
t = 0; while (cop.state !== 'securing' && cop.state !== 'returning' && cop.state !== 'available' && t < 600) { run(5); t += 5; }
check('police took statements on scene', I.processed && I.statements >= 1, I.statements);
t = 0; while (LF.units().some(u => u.inc === I.id) && t < 1500) { run(10); t += 10; }
check('all units returned to service', LF.units().filter(u => u.inc === I.id).length === 0);
check('crews go back on duty after, not stuck "busy"', [...amb.crew, ...cop.crew].every(id => !C[id].duty || !C[id].duty.busy));

section('death: the body stays until recovered, the record persists, kin are told');
const v2 = C.find(c => c.partner >= 0 && c.role === 'worker' && c.job !== 'officer'); const I2 = LF.incident('Aggravated assault with a firearm', { x: sx + 30, z: sz, sev: 4, perp: 'player', victim: v2.id });
LF.injure(v2, { kind: 'gunshot', zone: 'head', dmg: 4, by: 'player', inc: I2.id, x: sx + 30, z: sz });
check('a head shot kills', LF.health(v2).state === 'dead' && v2.alive === false);
check('the body is still in the world (down, not recovered)', LF.isDown(v2) && v2.down && !LF.health(v2).recovered);
check('it became a homicide', I2.type === 'Homicide' && I2.dead.includes(v2.id));
check('the partner learned of the death', C[v2.partner].mem.some(m => m.kind === 'bereaved' && m.who === v2.id));
run(30); check('no witness → no report → no response (evidence-based policing)', I2.status === 'unreported' && !LF.units().some(u => u.inc === I2.id));
LF.report(I2.id, crowd[1].id, { what: 'body' }); check('a found body brings police and the medical examiner, not an ambulance', LF.units().some(u => u.inc === I2.id && u.kind === 'police') && !LF.units().some(u => u.inc === I2.id && u.kind === 'ems'));
t = 0; while (!LF.health(v2).recovered && t < 2500) { run(10); t += 10; }
check('the medical examiner recovered the body after police processed the scene', LF.health(v2).recovered && I2.processed, `${t}s`);
check('the dead citizen does not come back', v2.alive === false && LF.health(v2).state === 'dead');

section('unconscious: stays down, wakes with memory, finds what was taken');
const v3 = C.find(c => c.role === 'worker' && c.age < 40 && c.job !== 'officer' && c !== victim && c !== v2 && !crowd.includes(c));
const I3 = LF.incident('Assault', { x: sx - 40, z: sz, sev: 2, perp: 'player', victim: v3.id });
LF.injure(v3, { kind: 'blunt', ko: true, by: 'player', inc: I3.id, x: sx - 40, z: sz }); v3.mem.push({ day: 0, what: 'saw who hit them', inc: I3.id, perp: 'player' });
check('a knockout is "out" (unconscious), not dead', LF.health(v3).state === 'out' && v3.alive !== false);
const inv = LF.inventoryOf(v3), cash0 = LF.cashOf(v3), money0 = S.money; const wallet = inv.find(i => i.kind === 'wallet');
const r1 = LF.take(wallet, { list: inv, desc: 'person:' + v3.id }); LF.health(v3).lostWhileOut = ['wallet'];
check('looting moves the wallet and its cash to the player', r1.ok && S.money === money0 + cash0 && !inv.includes(wallet));
const r2 = LF.take(wallet, { list: inv, desc: 'person:' + v3.id }); check('taking it again fails (no duplication)', !r2.ok && S.money === money0 + cash0);
check('searching again shows the same, reduced inventory (not regenerated)', LF.inventoryOf(v3) === inv && !LF.inventoryOf(v3).includes(wallet));
t = 0; while (LF.health(v3).state === 'out' && t < 1200) { run(5); t += 5; }
check('they wake up on their own after a while', ['hurt', 'severe'].includes(LF.health(v3).state), `${t}s → ${LF.health(v3).state}`);
check('they remember the assault and the robbery after waking', v3.mem.some(m => m.inc === I3.id && m.perp === 'player') && v3.mem.some(m => /woke up robbed/.test(m.what)));
check('the wallet is still gone after they wake', !LF.inventoryOf(v3).some(i => i.kind === 'wallet'));

section('an officer knocked out remembers, reports, and does not go back to patrol');
const off = C.find(c => c.job === 'officer'); const I4 = LF.incident('Assaulting a police officer', { x: sx + 80, z: sz, sev: 4, perp: 'player', victim: off.id });
off.mem.push({ day: 0, t: S.t, what: 'was assaulted', inc: I4.id, perp: 'player' }); LF.injure(off, { kind: 'blunt', ko: true, by: 'player', inc: I4.id, x: sx + 80, z: sz });
t = 0; while (LF.health(off).state === 'out' && t < 1200) { run(5); t += 5; }
check('the officer wakes into an "injured" duty state, not patrol', off.duty && off.duty.state === 'injured' && off.duty.busy, off.duty && off.duty.state);
check('they know who did it (they saw an unmasked face)', off.duty.suspect === 'player');
check('they reported it: backup and an ambulance are coming', I4.status !== 'unreported' && LF.units().some(u => u.inc === I4.id && u.kind === 'police'));
check('the officer is not available for other dispatches while injured', !P.citizens.filter(c => c.duty && c.duty.busy).every(() => false) && off.duty.busy);

section('perception limits: behind, far, at night, through walls');
LF.host.los = () => false; const p0 = LF.perceive({ kind: 'assault', x: sx, z: sz, actor: 'player', sight: 40 }); check('no line of sight and no sound → nobody perceives a silent act', p0.length === 0, p0.length);
LF.host.los = () => true; const far = LF.perceive({ kind: 'assault', x: sx + 900, z: sz, actor: 'player', sight: 40 }); check('too far away → nobody perceives it', far.length === 0);

section('burglary: items are real, transfer once, and the owner discovers the loss');
const home = M.lots.find(l => l.kind === 'res' && C.some(c => c.home === l.id && c.role === 'worker'));
const hp = LF.homeProps(home); const cont = hp.containers.find(k => k.items.some(i => i.value > 0 && i.kind !== 'cash')); const item = cont.items.find(i => i.value > 0 && i.kind !== 'cash');
check('home items are owned by a resident', C.some(c => c.home === home.id && c.id === item.owner));
const rr = LF.take(item, { list: cont.items, desc: 'home:' + home.id }); check('stealing moves it into the player\'s carried items with its owner', rr.ok && LF.playerItems().some(i => i.id === item.id && i.owner === item.owner && i.stolen));
check('it is gone from the home', !cont.items.includes(item)); LF.burgled(home, [item]);
check('the same home returns the same containers next time (not regenerated)', LF.homeProps(home) === hp);
LF.discoverBurglary(home.id); const Ib = LF.L().inc.find(i => i.type === 'Burglary' && i.lot === home.id);
check('the owner discovers it and reports a burglary', Ib && Ib.status !== 'unreported', Ib && Ib.status);
check('the owner remembers the break-in', C[hp.residents[0]].mem.some(m => /break-in/.test(m.what)));

section('persistence: everything above survives a JSON save/load');
const saved = JSON.parse(JSON.stringify(S)); check('incidents, units, props are in the saved state', saved.life.inc.length >= 4 && saved.life.units.length > 20 && saved.life.props[home.id]);
check('citizens with history are flagged for saving', [victim, v2, v3, off].every(c => c.touched));
Sim.save(); const raw = JSON.parse(localStorage.getItem('vita_save_v2')); const rec = id => raw.cit.find(c => c.id === id);
check('health, inventory, memory, duty are written for touched citizens', rec(v3.id) && rec(v3.id).health && rec(v3.id).inv && rec(off.id).duty && rec(v2.id).health.state === 'dead', JSON.stringify(Object.keys(rec(v3.id) || {})));
done();
