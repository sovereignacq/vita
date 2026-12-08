// Phase 4 living-world rules that can be checked without a browser: conversations can't be farmed and don't erase memories
// (VITA-BUG-0085), a shop's staff is its own persistent employee (VITA-BUG-0084), gang affiliations come back from the save
// exactly (VITA-BUG-0082). Run: node tests/phase4_world.mjs   — exits non-zero on any failed check.
import { check, done, section } from './lib.mjs';
const mem = new Map(); globalThis.localStorage = { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i] ?? null, get length() { return mem.size; }, clear: () => mem.clear() };
const P = await import('../js/people.js'); const Sim = await import('../js/sim.js'); const GG = await import('../js/gangs.js'); const M = await import('../js/map.js');
P.genPopulation(2600); GG.init(); const C = P.citizens;
const LOOK = { skin: '#8d5524', hair: '#111111', hairStyle: 'short', top: '#334455', pants: '#222222', shoes: '#111111', height: 1, build: 1, fem: false };
const s = Sim.newState({ name: 'Jordan Hale', age: 24, household: 'own', livelihood: 'working', circumstance: 'newintown', want: 'condo', traits: ['Loyal', 'Patient', 'Honest'], look: LOOK }); Sim.setState(s);

section('Conversations: repeating a line stops paying; they have somewhere to be');
const a = C.find(c => !c.met && c.age > 25 && c.age < 50 && !c.gang); a.aff = 30; a.trust = 30;
const first = Sim.talk(a, 'compliment').da; let sum = first; for (let i = 0; i < 19; i++) sum += Sim.talk(a, 'compliment').da;
check('the first compliment counts in full', first >= 7, first.toFixed(1));
check('twenty compliments in a day are worth less than two fresh ones', sum < first * 2, `total ${sum.toFixed(1)} vs first ${first.toFixed(1)}`);
const b = C.find(c => !c.met && c.age > 25 && c.age < 50 && !c.gang && c !== a); b.aff = 30; b.trust = 30; let tot = 0; for (const act of ['small', 'ask', 'joke', 'compliment', 'small', 'ask', 'joke', 'compliment', 'small', 'ask']) tot += Math.max(0, Sim.talk(b, act).da);
check('cycling through every option in one day is capped too (≤ 30 affection)', tot <= 30, tot.toFixed(1));
const j1 = Sim.talk(C.find(c => !c.met && c !== a && c !== b), 'joke'); const jc = C.find(c => c.talkLog && c.talkLog.by.joke === 1 && c !== a && c !== b); const j2 = Sim.talk(jc, 'joke');
check('the same joke twice: they have heard it', j2.da <= 0 && /told me that|heard it|Again/.test(j2.line), j2.line);
section('Conversations: a new day is a new conversation');
a.talkLog.day -= 1; const next = Sim.talk(a, 'compliment').da; check('next day, a compliment counts again', next >= 7 || next === first, next.toFixed(1));
section('Conversations: talking never erases what someone lived through');
const v = C.find(c => !c.met && c.age > 25 && !c.gang && c !== a && c !== b); v.mem = [{ day: 0, t: 0, what: 'was assaulted', kind: 'victim' }, { day: 0, t: 0, what: 'saw someone knocked out', kind: 'witness' }];
for (let i = 0; i < 40; i++) Sim.talk(v, ['small', 'ask', 'joke', 'compliment', 'gift', 'insult'][i % 6]);
check('after 40 exchanges they still remember the assault and what they saw', v.mem.some(m => m.kind === 'victim') && v.mem.some(m => m.kind === 'witness'), v.mem.map(m => m.what).join('; '));
check('a day of chatting is one memory, not forty', v.mem.filter(m => m.what === 'talked with you').length === 1, v.mem.length);
section('Small talk comes from the moment, and does not repeat back to back');
const st = C.find(c => !c.met && c.work >= 0 && !c.gang); const lines = []; for (let i = 0; i < 6; i++) { st.talkLog = st.talkLog ? { ...st.talkLog, by: {}, n: 0 } : st.talkLog; lines.push(Sim.talk(st, 'small').line); }
check('no line said twice in a row', lines.every((l, i) => i === 0 || l !== lines[i - 1]), lines.join(' | '));
check('at least three different lines in six', new Set(lines).size >= 3, new Set(lines).size);

section('Staffing: a shop with nobody on its books hires one local person, and it is the same person every visit');
const empty = M.lots.filter(L => L.kind === 'biz' && L.type === 'barber' && !C.some(c => c.work === L.id));
const shop = empty[0] || M.lots.find(L => L.kind === 'biz' && !C.some(c => c.work === L.id));
if (!shop) check('a business with no staff exists to test', false); else {
  const s1 = P.staffFor(shop, 12, 3), s2 = P.staffFor(shop, 15, 4), s3 = P.staffFor(shop, 12, 9);
  const hired = s1[0];
  check('someone is there', !!hired, shop.type + ' ' + shop.name);
  check('their own record says they work here, in this trade', hired && hired.work === shop.id && hired.job === ({ barber: 'barber' }[shop.type] || hired.job) && hired.role === 'worker', hired && `${hired.name}: ${hired.job} @${hired.work}`);
  check('the same person on later visits (or the shop\'s own roster on shift)', [s2, s3].every(x => !x.length || x.every(c => c.work === shop.id)) && [s2, s3].some(x => x.includes(hired)));
  check('they were out of work before (nobody\'s job was taken away)', hired && hired.hiredAt === shop.id);
  const rostered = M.lots.find(L => L.kind === 'biz' && C.filter(c => c.work === L.id).length >= 2); const on = P.staffFor(rostered, 12, 3);
  check('a staffed shop shows only its own people', on.every(c => c.work === rostered.id), on.map(c => c.work).join(','));
}

section('Affiliations: saved, and put back exactly on load');
Sim.save(); const saved = JSON.parse(localStorage.getItem('vita_save_v2')); const aff0 = JSON.stringify(GG.affiliations());
check('the save carries the affiliation list', Array.isArray(saved.gangs) && saved.gangs.length === GG.affiliations().length && saved.gangs.length > 10, saved.gangs && saved.gangs.length);
const m = C.find(c => c.gang), g0 = m.gang; delete m.gang; const n2 = C.find(c => !c.gang && !c.formerGang && c.age < 30); n2.gang = g0; // a rule change would do this at boot
Sim.load(); check('after load, membership is exactly the saved one', JSON.stringify(GG.affiliations()) === aff0 && m.gang === g0 && !n2.gang);
const old = JSON.parse(localStorage.getItem('vita_save_v2')); delete old.gangs; localStorage.setItem('vita_save_v2', JSON.stringify(old)); const before = JSON.stringify(GG.affiliations());
Sim.load(); check('a save from before Phase 4 (no list) keeps the generated membership', JSON.stringify(GG.affiliations()) === before);
done();
