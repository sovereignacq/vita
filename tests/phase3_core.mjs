// Phase 3, headless: faction-aware witness decisions, the officer injury/recovery cycle, and character coherence.
// Real population (2600, the game's size) and real gang assignment; decisions go through life.js's one decision table.
// Run: node tests/phase3_core.mjs   — exits non-zero on any failed check.
import { check, done, section } from './lib.mjs';
globalThis.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = v; } };
const P = await import('../js/people.js'); const Sim = await import('../js/sim.js'); const LF = await import('../js/life.js'); const M = await import('../js/map.js');
const GG = await import('../js/gangs.js'); const CO = await import('../js/coherence.js');
P.genPopulation(2600); GG.init(); const C = P.citizens;
const S = { t: 9 * 60 + 600 * 1440, cases: [], grudges: {}, money: 100, look: { top: '#333333', pants: '#222222', shoes: '#111111', build: 1, height: 1 }, masked: false, contacts: [], traits: [], skills: { 'Street Smarts': 0 }, notoriety: 0, record: [], misc: {} };
Sim.setState(S);
const used = new Set(); const freshOfficer = () => { const c = C.find(c => c.job === 'officer' && !c.gang && !used.has(c.id) && LF.health(c).state === 'ok' && !(c.duty && c.duty.busy) && !(c.mem || []).length); used.add(c.id); return c; };
const untilAwake = c => { for (let k = 0; k < 2000 && LF.health(c).state === 'out'; k++) run(1); };
const run = (sec, step = .5) => { for (let k = 0; k < sec / step; k++) { S.t += step / 6; LF.update(step); } };
const hours = n => { for (let k = 0; k < n; k++) { S.t += 60; LF.update(.5); LF.hourTick(() => 'out'); } };
const ev0 = (o = {}) => ({ kind: 'assault', x: 0, z: 0, inc: null, actor: 'player', loud: 30, sight: 38, ...o });
const saw = { saw: true, heard: false };
const calls = (c, ev) => LF.decide(c, ev, saw).call != null;
const members = C.filter(c => c.gang && c.age >= 18), civ = C.filter(c => !c.gang && !c.ties && c.age >= 18 && c.job !== 'officer');

section('faction: a member does not report one of their own (offender in the same set)');
{ const pairs = []; for (const a of members) { const b = members.find(x => x !== a && x.gang === a.gang); if (b) pairs.push([a, b]); }
  const n = pairs.filter(([a, b]) => !LF.informant(a) && calls(a, ev0({ actor: b.id, victim: civ[0].id }))).length;
  check('loyal members never call the police on a fellow member', n === 0, `${n}/${pairs.length} called`);
  const why = pairs.map(([a, b]) => LF.decide(a, ev0({ actor: b.id, victim: civ[0].id }), saw).why).filter(Boolean); check('the reason is recorded for their file', why.length > 0, why[0]); }

section('faction: an attack on a member\'s own family brings help (police or not)');
{ const withKin = members.filter(c => (c.kin && c.kin.length) || c.partner >= 0);
  const r = withKin.map(c => { const fam = c.partner >= 0 ? c.partner : c.kin[0].id; return LF.decide(c, ev0({ kind: 'assault-ko', victim: fam }), saw); });
  check('members with family exist in the city', withKin.length >= 3, withKin.length);
  check('most members call for help when family is hurt (trust allowing)', r.filter(a => a.call != null).length >= Math.ceil(r.length * .5), `${r.filter(a => a.call != null).length}/${r.length}`);
  check('the family reason is what they act on', r.some(a => a.why === 'family was hurt')); }

section('faction: one of theirs hurt by an outsider — the set handles it');
{ const pairs = []; for (const a of members) { const b = members.find(x => x !== a && x.gang === a.gang && !(a.kin || []).some(k => k.id === x.id) && a.partner !== x.id); if (b) pairs.push([a, b]); }
  const r = pairs.map(([a, b]) => [a, LF.decide(a, ev0({ victim: b.id }), saw)]);
  const loyalNoCall = r.filter(([a, x]) => LF.loyalty(a) > .45 && !LF.informant(a)).every(([, x]) => x.call == null);
  check('loyal members take it to the set instead of the police', loyalNoCall);
  check('the set is alerted', r.some(([, x]) => x.alertSet)); }

section('faction: rival set and unrelated civilians');
{ const pairs = []; for (const a of members) { const b = members.find(x => x.gang && x.gang !== a.gang); if (b) pairs.push([a, b]); }
  const r = pairs.filter(([a]) => !LF.informant(a)).map(([a, b]) => LF.decide(a, ev0({ victim: b.id }), saw));
  check('a rival set\'s member hurt: members do not call it in', r.every(x => x.call == null), `${r.filter(x => x.call != null).length}/${r.length}`);
  const cv = members.map(a => LF.decide(a, ev0({ kind: 'assault-ko', victim: civ[5].id }), saw)); const cc = civ.slice(0, 400).map(a => LF.decide(a, ev0({ kind: 'assault-ko', victim: civ[5].id }), saw));
  const rate = a => a.filter(x => x.call != null).length / a.length;
  check('a stranger hurt: members call less often than other people (trust in police), but some do', rate(cv) < rate(cc) && rate(cv) > 0, `members ${rate(cv).toFixed(2)} vs others ${rate(cc).toFixed(2)}`); }

section('faction: informants, individual variation, perception');
{ const inf = members.filter(LF.informant); check('informants exist and are rare', inf.length >= 1 && inf.length < members.length * .2, `${inf.length}/${members.length}`);
  const b = members.find(x => inf[0] && x.gang === inf[0].gang && x !== inf[0]); const a = inf[0] && LF.decide(inf[0], ev0({ actor: b.id, victim: civ[1].id }), saw);
  check('an informant who saw a fellow member do it passes it on', a && a.call != null, a && a.why);
  const one = ev0({ kind: 'assault-ko', victim: civ[9].id }); const kinds = new Set(members.map(c => { const x = LF.decide(c, one, saw); return x.kind + ':' + (x.call != null); }));
  check('members witnessing the same event do not all react alike', kinds.size >= 3, [...kinds].join(' '));
  // insufficient perception: an observer facing away and far, no sound — perceive() never reaches the decision
  const w = members[0]; LF.host.observers = () => [{ cit: w, x: 37, z: 0, rot: Math.PI / 2 /* facing +x: the event is directly behind them */, busy: 'phone' }];
  const I = LF.incident('Assault', { x: 0, z: 0, sev: 2, perp: 'player', victim: civ[3].id }); const per = LF.perceive({ kind: 'assault', x: 0, z: 0, inc: I.id, actor: 'player', victim: civ[3].id, loud: 0, sight: 38 });
  check('someone who neither saw nor heard it is not a witness and makes no call', per.length === 0 && !I.witnesses.some(q => q.id === w.id)); LF.host.observers = () => []; }

section('victims: membership alone does not decide whether a victim reports');
{ const rate = cs => { let n = 0; for (const c of cs) { const I = LF.incident('Assault', { x: 0, z: 0, sev: 2, perp: 'player', victim: c.id, fresh: true }); if (LF.victimDecides(c, I.id, { saw: true }).call != null) n++; } return n / cs.length; };
  const m = rate(members.slice(0, 40)), o = rate(civ.slice(100, 300));
  check('members report less often than others, and not never', m < o && m > 0, `members ${m.toFixed(2)} others ${o.toFixed(2)}`); }

section('police: KO → incapacitated → wakes → assessment → medical → off duty → back only when healed');
{ const off = freshOfficer(); const x = 100, z = 100;
  LF.host.around = () => ({ attacker: { seen: true, d: 6 }, officers: 0 });
  const I = LF.incident('Assaulting a police officer', { x, z, sev: 4, perp: 'player', victim: off.id }); LF.note(off, 'saw who hit them', { kind: 'victim', perp: 'player', inc: I.id });
  LF.injure(off, { kind: 'blunt', ko: true, by: 'player', inc: I.id, x, z });
  check('knocked out: off duty at once (incapacitated), not fit to work', LF.dutyPhase(off) === 'incapacitated' && off.duty.busy && LF.health(off).state === 'out', LF.dutyPhase(off));
  untilAwake(off); // the out clock runs (3-12 game minutes); checked on the step they come to
  const a = off.duty.assess || LF.health(off).assess;
  check('comes to with an assessment of their situation', !!a && 'weapon' in a && 'attackerNear' in a && 'officersNear' in a && 'needMedical' in a, a && Object.keys(a).join(','));
  check('remembers the attacker they saw, and sees them nearby', a.attackerKnown === 'player' && a.attackerNear, String(a.attackerKnown));
  check('alone with the attacker in sight: requests assistance (backup + EMS)', LF.dutyPhase(off) === 'requesting assistance' && I.reports.length >= 1, LF.dutyPhase(off));
  check('an EMS unit is sent for them', I.ems.length >= 1, I.ems.length);
  check('still remembers who did it (memory survives unconsciousness)', off.mem.some(m => m.inc === I.id && m.perp === 'player'));
  hours(1); check('does not drift back to patrol within the hour', off.duty.state === 'injured', LF.dutyPhase(off));
  run(6 * 60 * 25); const ph = LF.dutyPhase(off); check('paramedics reach and treat them (receiving help, then off duty injured or transported)', ['receiving medical help', 'off duty injured', 'transported'].includes(ph), ph);
  hours(3); check('not back on duty while still hurt', off.duty.state === 'injured' || LF.health(off).state === 'ok', `${LF.dutyPhase(off)} / ${LF.health(off).state}`);
  for (let k = 0; k < 24 * 8 && off.duty.state === 'injured'; k++) hours(1);
  check('back on duty only once healed', off.duty.state === 'on duty' && LF.health(off).state === 'ok', `${LF.dutyPhase(off)} / ${LF.health(off).state}`);
  check('their file keeps the assault and the return', off.mem.some(m => m.what === 'back on duty') && off.mem.some(m => m.inc === I.id)); }

section('police: an attacker never seen stays unknown');
{ const off = freshOfficer(); LF.host.around = () => ({ attacker: null, officers: 1 });
  const I = LF.incident('Assaulting a police officer', { x: 300, z: 300, sev: 4, perp: 'player', victim: off.id, fresh: true });
  LF.note(off, 'was hit from behind; never saw who', { kind: 'victim', perp: null, inc: I.id }); LF.injure(off, { kind: 'blunt', ko: true, by: 'player', seen: false, inc: I.id, x: 300, z: 300 });
  untilAwake(off); const a = off.duty.assess;
  check('no face in their memory → no suspect named (no supernatural knowledge)', a && a.attackerKnown == null && off.duty.suspect == null && !off.mem.some(m => m.perp === 'player'), JSON.stringify(a && a.attackerKnown));
  check('another officer nearby and no attacker in sight: awaits medical rather than calling for backup', LF.dutyPhase(off) === 'awaiting medical', LF.dutyPhase(off));
  LF.host.around = () => null; }

section('police: no weapon → reported, and they cannot fight');
{ const off = freshOfficer(); const inv = LF.inventoryOf(off); const gun = inv.find(i => i.kind === 'gun');
  check('officers carry their service pistol as an inventory item', !!gun && LF.sidearm(off) === 'g19'); inv.splice(inv.indexOf(gun), 1);
  check('a pistol taken from them is gone from their hands too', LF.sidearm(off) === null);
  const I = LF.incident('Assaulting a police officer', { x: 500, z: 500, sev: 4, perp: 'player', victim: off.id, fresh: true }); LF.injure(off, { kind: 'blunt', ko: true, by: 'player', inc: I.id, x: 500, z: 500 }); untilAwake(off);
  check('waking without it: they know and say so, and ask for help', off.duty.assess.weapon === false && off.mem.some(m => /service pistol is gone/.test(m.what)) && LF.dutyPhase(off) === 'requesting assistance'); }

section('memory: a burst of gunfire does not push out who knocked them down');
{ const off = freshOfficer(); LF.note(off, 'saw who hit them', { kind: 'victim', inc: 99901, perp: 'player' });
  for (let k = 0; k < 40; k++) LF.note(off, 'heard Shots fired', { kind: 'witness', inc: 99902 + (k % 3) });
  for (let k = 0; k < 20; k++) LF.note(off, `saw thing ${k}`, { kind: 'witness' });
  check('the file stays at 16 memories', off.mem.length === 16, off.mem.length);
  check('the assault and its attacker are still remembered', off.mem.some(m => m.inc === 99901 && m.perp === 'player'));
  const shots = off.mem.filter(m => /Shots fired/.test(m.what));
  check('repeated "heard shots" about one incident is one memory seen more often, not many', shots.length <= 3 && shots.every(m => (m.n || 1) >= 1), shots.map(m => m.n)); }
section('coherence: the city as generated (2600 people)');
{ const st = GG.lastCoherence; const left = C.reduce((n, c) => n + CO.check(c).length, 0);
  check('every file passes the coherence rules after generation', left === 0, `${left} left; ${st.corrected} corrected at generation`);
  check('no sworn officer (or court / jail worker) is an active gang member', C.every(c => !(c.gang && CO.sworn(c))));
  check('no professional is an active member without the archetype that explains it', C.every(c => !(c.gang && CO.professional(c)) || c.arch === 'member with a qualified career'));
  check('no one is under the age a job requires', C.every(c => !CO.AGE_RULES[c.job] || c.age >= CO.AGE_RULES[c.job][0]));
  const sizes = Object.fromEntries(GG.GANGS.map(g => [g.id, C.filter(c => c.gang === g.id).length]));
  check('every set keeps its full size (refused picks are replaced, not dropped)', GG.GANGS.every(g => sizes[g.id] === g.size), JSON.stringify(sizes));
  check('precinct rosters are untouched (officers are not drafted away)', C.filter(c => c.job === 'officer').length >= 99, C.filter(c => c.job === 'officer').length);
  const by = {}; for (const c of C.filter(c => c.gang)) by[c.job] = (by[c.job] || 0) + 1; const top = Math.max(...Object.values(by)) / C.filter(c => c.gang).length;
  check('members hold a spread of ordinary occupations (no single job dominates)', Object.keys(by).length >= 8 && top < .45, JSON.stringify(by)); }

section('coherence: deterministic, identity-preserving, rare combinations still possible (synthetic seeds)');
{ // the same rules on synthetic people across many seeds: the validator decides from the file, never from heritage/sex/income
  const jobs = ['analyst', 'officer', 'nurse', 'barista', 'clerk', 'bartender', 'paramedic', 'instructor', 'crew', 'trainer'];
  const lot = t => M.lots.findIndex(L => L.type === t); const workOf = { analyst: lot('office'), officer: lot('precinct'), nurse: lot('hospital'), paramedic: lot('hospital'), instructor: lot('college'), barista: lot('cafe'), clerk: lot('bodega'), bartender: lot('bar'), crew: lot('fastfood'), trainer: lot('gym') };
  let joined = { analyst: 0, officer: 0, nurse: 0, barista: 0 }, tried = { analyst: 0, officer: 0, nurse: 0, barista: 0 }, ties = 0, qual = 0, stable = true;
  for (let seed = 1; seed <= 6; seed++) for (let i = 0; i < 2000; i++) { const id = seed * 100000 + i, job = jobs[(i * 7 + seed) % jobs.length], age = 18 + ((i * 13 + seed * 5) % 40);
    const mk = (her, fem, wealth) => ({ id, age, job, role: 'worker', work: workOf[job], her, look: { fem }, wealth, traits: ['Loyal', 'Honest'], profile: 'Stoic' });
    const g = GG.GANGS[i % 3]; const a = CO.mayJoin(mk('A', false, .1), g), b = CO.mayJoin(mk('E', true, .9), g);
    if (JSON.stringify(a) !== JSON.stringify(b)) stable = false; // heritage, sex and wealth change nothing
    if (tried[job] != null && CO.gangAgeOK({ age }, g)) { tried[job]++; if (a.join) joined[job]++; } if (a.ties) ties++; if (a.arch === 'member with a qualified career') qual++; }
  check('same person, any heritage / sex / wealth → same answer', stable);
  check('sworn officers never join; a rare few keep ties (corrupt-officer archetype)', joined.officer === 0 && ties > 0 && ties < tried.officer * .2, `ties ${ties}/${tried.officer}`);
  check('professionals rarely join, and only as the qualified-career archetype', joined.analyst > 0 && joined.analyst < tried.analyst * .2 && qual > 0, `${joined.analyst}/${tried.analyst}`);
  check('ordinary jobs are no obstacle', joined.barista === tried.barista, `${joined.barista}/${tried.barista}`);
  // the corrector changes one field only
  const c = { id: 7, age: 18, job: 'analyst', role: 'worker', work: workOf.analyst, name: 'Kept Name', home: 3, mem: [{ what: 'x' }], inv: [1], kin: [{ id: 2, rel: 'parent' }] }; const before = JSON.stringify({ ...c, job: null });
  const f = CO.correct(c); check('an under-age analyst becomes an office assistant; nothing else in the file changes', c.job === 'office assistant' && JSON.stringify({ ...c, job: null }) === before, f.join('; '));
  const d = { id: 9, age: 30, job: 'officer', role: 'worker', work: workOf.officer, gang: 'courts', look: { top: '#7b2cbf' }, name: 'N' }; CO.correct(d, { restoreLook: x => { x.look = { ...x.look, top: '#3a3a3a' }; } });
  check('an officer found in a set leaves it (former member) and the colors come off; the badge stays', !d.gang && d.formerGang === 'courts' && d.job === 'officer' && d.look.top === '#3a3a3a'); }

section('coherence: the same city on every boot');
{ // a boot is: generate the population, then assign gangs (once). Two separate boots must give the same files.
  const { execFileSync } = await import('node:child_process'); const url = new URL('../js/', import.meta.url).href;
  const code = `globalThis.localStorage={getItem(){return null},setItem(){}}; const P=await import('${url}people.js'); P.genPopulation(2600); (await import('${url}gangs.js')).init(); const h=(await import('node:crypto')).createHash('sha1'); h.update(JSON.stringify(P.citizens.map(c=>[c.id,c.gang||0,c.job,c.role,c.home,c.formerGang||0,c.ties||0,c.arch||0,c.name,c.look.top]))); console.log(h.digest('hex'));`;
  const a = execFileSync(process.execPath, ['--input-type=module', '-e', code]).toString().trim(), b = execFileSync(process.execPath, ['--input-type=module', '-e', code]).toString().trim();
  check('two boots give exactly the same people, jobs, memberships and archetypes', a === b && a.length === 40, a.slice(0, 12)); }

section('save migration: an old save keeps everyone; only conflicting fields change');
{ // a save written by the old build: an officer the old gang pass had turned into a hustler, and a 17-year-old analyst
  const o = C.find(c => c.job === 'officer' && !c.gang), y = C.find(c => c.job === 'office assistant' || (c.job === 'analyst' && c.age >= 21));
  const old = [{ id: o.id, job: 'between jobs', role: 'hustler', work: -1, met: true, mem: [{ what: 'met you' }], aff: 12, inv: [{ kind: 'phone', name: 'Phone' }] }, { id: y.id, job: 'analyst', age: 17, role: 'worker', work: y.work, met: true, aff: 3, mem: [{ what: 'saw you' }] }];
  const gen = new Map(old.map(x => [x.id, { job: C[x.id].job, role: C[x.id].role, work: C[x.id].work }])); const name0 = [o.name, y.name];
  for (const x of old) Object.assign(C[x.id], x); const log = CO.migrate(C, old.map(x => x.id), gen, {});
  check('the officer is back on the precinct roster', o.job === 'officer' && o.role === 'worker' && M.lots[o.work].type === 'precinct', log.join(' | '));
  check('the 17-year-old keeps their workplace as an office assistant', y.job === 'office assistant' && y.work === old[1].work);
  check('names, memories, affection and belongings are untouched', o.name === name0[0] && y.name === name0[1] && o.mem[0].what === 'met you' && o.aff === 12 && o.inv[0].kind === 'phone' && y.aff === 3);
  check('the migration is listed for the record', log.length === 2, log.length); }

done();
