// Phase 4 starting household (VITA-BUG-0081): character creation places real people in your home, with two-sided records,
// and they survive a save and a load. Older saves are never given invented relatives. Headless, against the game's own modules.
// Run: node tests/phase4_family.mjs   — exits non-zero on any failed check.
import { check, done, section } from './lib.mjs';
const mem = new Map(); globalThis.localStorage = { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i] ?? null, get length() { return mem.size; }, clear: () => mem.clear() };
const P = await import('../js/people.js');
const Sim = await import('../js/sim.js');
P.genPopulation(2600); const C = P.citizens;
const LOOK = { skin: '#8d5524', hair: '#111111', hairStyle: 'short', top: '#334455', pants: '#222222', shoes: '#111111', height: 1, build: 1, fem: false };
const file = (o) => ({ name: 'Jordan Hale', age: 24, household: 'own', livelihood: 'working', circumstance: 'newintown', want: 'condo', traits: ['Loyal', 'Patient', 'Honest'], look: LOOK, hh: { pstatus: 'married', psex: 'any', kids: '0', who: 'parents', sibs: '0' }, ...o });
const snap = Sim.snapCitizens();
const restore = () => Sim.undoHousehold(null, snap);
const twoSided = (s) => s.kin.every(k => { const c = C[k.id]; if (k.id === s.partner) return c.partner === Sim.PLAYER; return (c.kin || []).some(q => q.id === Sim.PLAYER); });

section('With family: parents and a sibling live in your home');
let s = Sim.newState(file({ household: 'family', hh: { who: 'parents', sibs: '1' } }));
const rels = s.kin.map(k => k.rel);
check('two parents and one sibling were placed', s.kin.length === 3 && rels.filter(r => r === 'mother' || r === 'father').length === 2 && rels.some(r => r === 'brother' || r === 'sister'), rels.join(','));
check('they all live in your home', s.home >= 0 && s.kin.every(k => C[k.id].home === s.home), s.home);
check('household record lists them', s.house && s.house.lot === s.home && s.house.members.length === 3);
check('each side points at the other (S.kin ↔ citizen kin)', twoSided(s));
check('blood relatives carry your surname', s.kin.every(k => C[k.id].name.endsWith(' Hale')), s.kin.map(k => C[k.id].name).join(', '));
check('parents are old enough to be parents (19–40 years older)', s.kin.filter(k => ['mother', 'father'].includes(k.rel)).every(k => C[k.id].age >= 24 + 19 && C[k.id].age <= 24 + 40), s.kin.map(k => C[k.id].age).join(','));
const par = s.kin.filter(k => ['mother', 'father'].includes(k.rel)).map(k => C[k.id]);
check('the parents are married to each other', par.length === 2 && par[0].partner === par[1].id && par[1].partner === par[0].id);
check('the sibling is their child in their records', (() => { const b = C[s.kin.find(k => k.rel === 'brother' || k.rel === 'sister').id]; return par.every(p => (p.kin || []).some(q => q.id === b.id && q.rel === 'child')); })());
check('lease is the family home', s.lease === 'family');
check('they share memories of you', s.kin.every(k => (C[k.id].mem || []).some(m => m.kind === 'family')));
check('every relative is a known contact', s.kin.every(k => s.contacts.includes(k.id)));
check('nobody already in another family was taken from it', s.kin.every(k => !snap.get(k.id).kin || !snap.get(k.id).kin.length));

section('The Read is thrown away when you step back: the city is exactly as before');
const famIds = s.kin.map(k => k.id); restore();
check('names, homes and ties back as generated', famIds.every(id => { const a = snap.get(id), c = C[id]; return c.name === a.name && c.home === a.home && c.partner === a.partner && JSON.stringify(c.kin) === JSON.stringify(a.kin); }));

section('With a partner, married, two kids (age 41)');
s = Sim.newState(file({ age: 41, household: 'partner', hh: { pstatus: 'married', psex: 'f', kids: '2' } }));
const p = C[s.partner];
check('a partner was placed and lives with you', s.partner >= 0 && p.home === s.home && p.partner === Sim.PLAYER && p.status === 'married', p && p.name);
check('partner is the sex chosen, an adult within 8 years', !!p.look.fem && p.age >= 18 && Math.abs(p.age - 41) <= 8, `${p.age}`);
check('the kin record calls them wife', s.kin.some(k => k.id === p.id && k.rel === 'wife'));
const kids = s.kin.filter(k => k.rel === 'son' || k.rel === 'daughter');
check('two children at home, 17 or over, child of both parents', kids.length === 2 && kids.every(k => C[k.id].age >= 17 && C[k.id].home === s.home && (C[k.id].kin || []).some(q => q.id === p.id && q.rel === 'parent')), kids.map(k => C[k.id].age).join(','));
check('two-sided records', twoSided(s));
restore();

section('Kids are not offered to a 24-year-old (no child characters in the city yet)');
s = Sim.newState(file({ age: 24, household: 'partner', hh: { pstatus: 'together', psex: 'any', kids: '2' } }));
check('partner placed as "partner" (living together), no children', s.partner >= 0 && s.kin.length === 1 && s.kin[0].rel === 'partner' && C[s.partner].status === 'together', s.kin.map(k => k.rel).join(','));
restore();

section('On your own: nobody is placed');
s = Sim.newState(file({ household: 'own' }));
check('no kin, empty household', s.kin.length === 0 && s.house.members.length === 0 && s.partner === -1);
restore();

section('Save and load: the household is still there');
s = Sim.newState(file({ household: 'family', hh: { who: 'parent', sibs: '1' } })); Sim.setState(s);
const before = s.kin.map(k => ({ id: k.id, rel: k.rel, name: C[k.id].name, home: C[k.id].home, kin: JSON.stringify(C[k.id].kin) }));
Sim.save(); const raw = localStorage.getItem('vita_save_v2'); check('saved', !!raw && JSON.parse(raw).S.kin.length === 2);
restore(); // a fresh boot: the city is generated again, then the save is applied
const L = Sim.load(); Sim.setState(L); if (process.env.SHOWMIG) console.log(Sim.lastMigration);
check('loaded state has the same kin', JSON.stringify(L.kin.map(k => [k.id, k.rel])) === JSON.stringify(before.map(k => [k.id, k.rel])));
check('each relative has their name, home and family ties back', before.every(b => C[b.id].name === b.name && C[b.id].home === b.home && JSON.stringify(C[b.id].kin) === b.kin), before.map(b => C[b.id].name).join(', '));
check('household record restored', L.house && L.house.members.length === 2 && L.house.lot === L.home);
check('no household question for a save that already has its family', !(L.misc && L.misc.familyAsk));
restore(); mem.clear();

section('An older save (no household record) is never given invented relatives');
s = Sim.newState(file({ household: 'family', hh: { who: 'parents', sibs: '0' } })); const homeOld = s.home; restore();
const old = JSON.parse(JSON.stringify(s)); delete old.kin; delete old.house; old.household = 'family'; // what a pre-Phase-4 'With family' save looks like
localStorage.setItem('vita_save_v2', JSON.stringify({ S: old, cit: [], stolen: [] }));
let L2 = Sim.load(); Sim.setState(L2);
check('no relatives added on load', L2.kin.length === 0 && C.every(c => !(c.kin || []).some(q => q.id === Sim.PLAYER)));
check('the player will be asked instead (flag set, recorded in S.migrated)', L2.misc.familyAsk === true && L2.migrated.some(m => m.v === 'household' && m.ask));
const n = Sim.addFamilyNow({ who: 'parent', sibs: '0' });
check('when the player confirms, the one parent they chose moves in', n === 1 && L2.kin.length === 1 && C[L2.kin[0].id].home === homeOld && L2.migrated.some(m => m.v === 'family-confirmed'));
restore(); mem.clear();

section('An older save with a partner made in play: kept, and given the two-sided record');
const someone = C.find(c => c.age > 25 && c.partner < 0 && !(c.kin && c.kin.length));
s = Sim.newState(file({ household: 'own' })); restore(); const old2 = JSON.parse(JSON.stringify(s)); delete old2.kin; delete old2.house; old2.partner = someone.id;
localStorage.setItem('vita_save_v2', JSON.stringify({ S: old2, cit: [{ id: someone.id, status: 'married', partner: -1, met: true, aff: 90, trust: 80, rel: 'partner', home: old2.home }], stolen: [] }));
L2 = Sim.load(); Sim.setState(L2);
check('the same partner, untouched affection, now pointing back at you', L2.partner === someone.id && someone.partner === Sim.PLAYER && someone.aff === 90, `${someone.partner}`);
check('listed in kin and the household', L2.kin.some(k => k.id === someone.id) && L2.house.members.includes(someone.id));
check('nobody else was added', L2.kin.length === 1 && !L2.misc.familyAsk);
restore(); mem.clear();

section('Moving in after a proposal uses the same record');
s = Sim.newState(file({ household: 'own' })); Sim.setState(s); const date = C.find(c => c.age > 22 && c.age < 32 && c.partner < 0 && !(c.kin && c.kin.length) && c.id !== someone.id);
Sim.moveIn(date);
check('partner points at you, lives with you, listed in kin and household', date.partner === Sim.PLAYER && s.partner === date.id && (s.home < 0 || date.home === s.home) && s.kin.some(k => k.id === date.id) && s.house.members.includes(date.id));
restore();

section('Relationship steps, played through: dating → moving in → engaged → married (and it survives a save)');
mem.clear(); Sim.hooks.event = Sim.hooks.event || (() => {}); s = Sim.newState(file({ household: 'own' })); s.money = 1000; Sim.setState(s);
const lov = C.find(c => c.age > 22 && c.age < 32 && c.partner < 0 && !(c.kin && c.kin.length) && c.status === 'single' && !c.gang);
lov.met = lov.num = true; lov.aff = 60; lov.trust = 50; lov.spark = 1; Sim.talk(lov, 'date');
check('they agree to date: dating, not yet living with you', lov.datingYou && lov.status === 'dating' && lov.home !== s.home);
lov.aff = 75; lov.trust = 65; Sim.talk(lov, 'movein');
check('moving in: same home, two-sided record, "partner", not married', lov.home === s.home && lov.partner === Sim.PLAYER && s.partner === lov.id && lov.status === 'together' && s.kin.some(k => k.id === lov.id && k.rel === 'partner'), lov.status);
lov.aff = 90; lov.trust = 80; Sim.talk(lov, 'propose');
check('proposal accepted: engaged (not married yet)', lov.status === 'engaged' && s.kin.find(k => k.id === lov.id).rel === 'fiancé(e)');
const w0 = Sim.talk(lov, 'wed'); check('same day: the wedding waits a day', lov.status === 'engaged', w0.line);
s.t += 1440; const m0 = s.money; Sim.talk(lov, 'wed');
check('next day at the courthouse: married, $150 licence paid, recorded as wife/husband', lov.status === 'married' && s.money === m0 - 150 && ['wife', 'husband'].includes(s.kin.find(k => k.id === lov.id).rel), `${lov.status} ${m0 - s.money}`);
Sim.save(); restore(); const L3 = Sim.load(); Sim.setState(L3);
check('after save and load: still married, at home, pointing at each other', L3.partner === lov.id && lov.status === 'married' && lov.partner === Sim.PLAYER && lov.home === L3.home);
restore();
done();
