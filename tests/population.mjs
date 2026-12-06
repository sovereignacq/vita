// Character generation checks (§34 Population / Faces, §35 Style). Deterministic: same seed → same people.
// Run: node tests/population.mjs   — exits non-zero on any failed check.
import { check, done, section } from './lib.mjs';
globalThis.localStorage = { getItem() { return null; }, setItem() {} };
const P = await import('../js/people.js');
const NM = await import('../js/names.js');
const HB = await import('../js/human.js');
P.genPopulation(1400); const C = P.citizens;

section('names');
const names = new Map(); for (const c of C) names.set(c.name, (names.get(c.name) || 0) + 1);
check('every full name is unique', [...names.values()].every(n => n === 1), `${C.length - names.size} repeats`);
const mis = C.filter(c => { const s = NM.firstNameSex(c.name.split(' ')[0]); return s !== 'u' && (s === 'f') !== !!c.look.fem; });
check('first names fit the citizen\'s sex (unisex names allowed)', mis.length === 0, mis.slice(0, 3).map(c => c.name).join(', '));
const firsts = new Map(); for (const c of C) { const f = c.name.split(' ')[0]; firsts.set(f, (firsts.get(f) || 0) + 1); }
check('no first name used by more than 2% of the city', Math.max(...firsts.values()) <= C.length * .02, 'max ' + Math.max(...firsts.values()));
check('at least 400 distinct first names', firsts.size >= 400, firsts.size);
const uni = C.filter(c => NM.firstNameSex(c.name.split(' ')[0]) === 'u').length; check('unisex names occur (5-20%)', uni > C.length * .05 && uni < C.length * .2, uni);
// surname follows heritage most of the time (mixed families allowed)
const herMatch = C.filter(c => NM.surnameHeritage(c.name.split(' ').slice(-1)[0]) === c.her).length;
check('surname heritage matches the person ~70-95% (mixed families exist)', herMatch / C.length > .7 && herMatch / C.length < .97, (herMatch / C.length).toFixed(2));

section('households');
const sur = c => c.name.split(' ').slice(-1)[0];
const kids = C.filter(c => c.kin && c.kin.some(k => k.rel === 'parent'));
check('some young adults live with a parent', kids.length > 30, kids.length);
check('children share the parent\'s surname, home and heritage', kids.every(c => { const p = C[c.kin.find(k => k.rel === 'parent').id]; return sur(p) === sur(c) && p.home === c.home && p.her === c.her && c.look.parentSeed === p.look.seed; }));
check('parents are 18-40 years older', kids.every(c => { const p = C[c.kin.find(k => k.rel === 'parent').id]; return p.age - c.age >= 18 && p.age - c.age <= 40; }));
const couples = C.filter(c => c.partner >= 0 && c.id < c.partner);
const shareS = couples.filter(c => sur(c) === sur(C[c.partner])).length;
check('married couples share a home', couples.every(c => C[c.partner].home === c.home));
check('a majority of couples share a surname, not all', shareS / couples.length > .4 && shareS / couples.length < .9, `${shareS}/${couples.length}`);

section('looks');
const bad = C.map(c => [c, P.validateCitizen(c)]).filter(([, b]) => b.length);
check('every citizen passes look/identity validation', bad.length === 0, bad.slice(0, 3).map(([c, b]) => c.name + ': ' + b.join('; ')).join(' | '));
check('twelve skin tones in use', new Set(C.map(c => c.look.skin)).size === 12);
const her = {}; for (const c of C) her[c.her] = (her[c.her] || 0) + 1; check('all six heritages present', Object.keys(her).length === 6, JSON.stringify(her));
let clash = 0;
{ const M = await import('../js/map.js'); const seen = new Map(); for (const c of C) { const h = M.lots[c.home], k = (h.r >> 3) + ',' + (h.c >> 3); const s = [c.look.skin, c.look.hair, c.look.hairStyle, c.look.top, c.look.pants, !!c.look.coat, !!c.look.fem].join('|'); if (!seen.has(k)) seen.set(k, new Set()); if (seen.get(k).has(s)) clash++; seen.get(k).add(s); } }
check('no two people in a neighbourhood share a visible look', clash === 0, clash);
check('women are shorter than men on average', avg(C.filter(c => c.look.fem).map(c => c.look.height)) < avg(C.filter(c => !c.look.fem).map(c => c.look.height)) - .04);
check('nobody under 40 is grey', C.every(c => c.age >= 40 || !['#8c8c8c', '#b9b6b0', '#6e6a66'].includes(c.look.hair)));
check('grey hair is common past 65', C.filter(c => c.age >= 65 && ['#8c8c8c', '#b9b6b0', '#6e6a66'].includes(c.look.hair)).length / C.filter(c => c.age >= 65).length > .4);
// face parameters: distinct across the city (the face is a recipe from the seed)
const faces = new Set(C.slice(0, 400).map(c => JSON.stringify(Object.entries(HB.paramsFromLook(c.look).face).map(([k, v]) => [k, +v.toFixed(2)]).sort())));
check('400 sampled faces are all distinct recipes', faces.size === 400, faces.size);
const p0 = HB.paramsFromLook(C[5].look), p1 = HB.paramsFromLook(C[5].look);
check('face recipe is deterministic', JSON.stringify(p0) === JSON.stringify(p1));
const kid = kids[0], par = C[kid.kin[0].id]; const fk = HB.paramsFromLook(kid.look).face, fp = HB.paramsFromLook(par.look).face, fo = HB.paramsFromLook(C[(kid.id + 37) % C.length].look).face;
const dist = (a, b) => { let d = 0; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) d += Math.abs((a[k] || 0) - (b[k] || 0)); return d; };
check('a child\'s face is closer to their parent\'s than to a stranger\'s', dist(fk, fp) < dist(fk, fo), `${dist(fk, fp).toFixed(2)} vs ${dist(fk, fo).toFixed(2)}`);
check('heritage drives the face generator (anc weights)', HB.paramsFromLook(C.find(c => c.her === 'eastasian').look).race.asian > .7);

section('determinism');
const snap = JSON.stringify(C.map(c => [c.name, c.look, c.home, c.job, c.her]));
const { execFileSync } = await import('child_process'); const { createHash } = await import('crypto'); const hash = x => createHash('sha1').update(x).digest('hex');
const other = execFileSync(process.execPath, ['--input-type=module', '-e', `globalThis.localStorage={getItem(){return null},setItem(){}}; const P=await import('${new URL('../js/people.js', import.meta.url).href}'); P.genPopulation(1400); const {createHash}=await import('crypto'); console.log(createHash('sha1').update(JSON.stringify(P.citizens.map(c => [c.name, c.look, c.home, c.job, c.her]))).digest('hex')); process.exit(0);`]).toString().trim();
check('a fresh process generates the identical city (same seed, same people)', other === hash(snap), other.slice(0, 8) + ' vs ' + hash(snap).slice(0, 8));
check('paramedics exist on hospital staff', P.citizens.filter(c => c.job === 'paramedic').length >= 2, P.citizens.filter(c => c.job === 'paramedic').length);
check('police officers exist', P.citizens.filter(c => c.job === 'officer').length >= 10, P.citizens.filter(c => c.job === 'officer').length);
function avg(a) { return a.reduce((x, y) => x + y, 0) / a.length; }
done();
