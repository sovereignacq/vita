// COHERENCE — one place that decides whether a person's file hangs together (Phase 3 §7).
// A citizen is generated in passes (people.js: age, role, work, households, names, civic rosters; gangs.js: membership).
// Each pass used to write its own attribute without reading the others, so a precinct officer could be drafted into a
// set, and a 17-year-old could be an office analyst. Every pass now asks this module, and a final pass checks everyone.
//
// Rules come in three kinds:
//   hard  — never true of a real person in this city (a sworn officer who is an active gang member; a 17-year-old
//           bartender). Corrected by changing the one conflicting attribute, never by regenerating the person.
//   soft  — unusual, allowed only when the person's history explains it (a gang member who is also a hospital nurse).
//           Without such history the conflicting attribute is corrected; with it, the person carries an archetype.
//   archetype — a named exception with its own history line: 'corrupt officer' (an officer with ties to a set, not a
//           member and never in the colors), 'former member' (grew up in a set, left for a career),
//           'member with a qualified career' (an active member who also holds a professional job).
// Nothing here reads heritage, skin, sex, neighbourhood or income. Decisions are deterministic per citizen id, so the
// same person comes out the same on every boot and in every save.
import * as M from './map.js';

const u01 = (id, salt) => ((Math.imul(id + 1, 2654435761) ^ Math.imul(salt, 2246822519)) >>> 0) % 1000 / 1000;

// minimum age for a job title, and the title a younger person at the same workplace actually holds
export const AGE_RULES = {
  analyst: [21, 'office assistant'], instructor: [24, 'teaching assistant'], caseworker: [21, 'intake aide'],
  bartender: [21, 'barback'], bouncer: [21, 'coat check'], budtender: [21, 'stock clerk'], pawnbroker: [21, 'counter assistant'],
  'counter clerk': [21, 'stock clerk'], 'range officer': [21, 'range attendant'], guard: [21, 'kitchen staff'],
  officer: [21, null], nurse: [21, null], paramedic: [20, null], medic: [20, null], owner: [21, null] };
// the courthouse clerk is a justice-system job; the bodega clerk is not — the workplace decides
const lotType = c => c.work >= 0 ? M.lots[c.work]?.type : null;
// sworn or justice-system work: incompatible with active membership in a set (hard)
export const sworn = c => c.job === 'officer' || c.job === 'guard' || c.job === 'range officer' || ['precinct', 'courthouse', 'jail'].includes(lotType(c));
// professional work that needs years of training: unusual for an active member (soft — allowed with history)
export const professional = c => ['analyst', 'instructor', 'caseworker', 'nurse', 'paramedic', 'medic'].includes(c.job) || ['hospital', 'clinic', 'college', 'shelter'].includes(lotType(c));
export const gangAgeOK = (c, g) => g.kind === 'mc' ? c.age >= 24 && c.age <= 62 : c.age >= 16 && c.age <= 38;

// May this person be an active member of set g? → { join, arch?, ties?, former? }
// Called by gangs.js for every person its selection picks, before anything is written to their file.
export function mayJoin(c, g) {
  if (!gangAgeOK(c, g)) return { join: false };
  if (c.jailed) return { join: false };
  if (sworn(c)) { // an officer from those blocks is not in the set; a rare one keeps their ties and looks the other way
    return c.job === 'officer' && u01(c.id, 91) < .12 ? { join: false, ties: g.id, arch: 'corrupt officer' } : { join: false, former: c.age >= 24 }; }
  if (professional(c)) { // years of school and a hospital shift do not usually go with the corner — but some people do both
    if (c.age >= 23 && u01(c.id, 93) < .12) return { join: true, arch: 'member with a qualified career' };
    return { join: false, former: c.age >= 26 }; }
  return { join: true }; }

// All the rules for one person. → [{ rule, level: 'hard'|'soft', msg }]
export function check(c) { const out = [], v = (rule, level, msg) => out.push({ rule, level, msg });
  const ar = AGE_RULES[c.job]; if (ar && c.age < ar[0]) v('age-for-job', 'hard', `${c.job} at ${c.age}`);
  if (c.role === 'worker' && !(c.work >= 0)) v('worker-without-work', 'hard', 'worker with no workplace');
  if (['hustler', 'unemployed', 'gig', 'unhoused', 'retired'].includes(c.role) && c.work >= 0) v('jobless-with-work', 'hard', `${c.role} with a workplace`);
  if (c.job === 'officer' && lotType(c) !== 'precinct') v('officer-off-roster', 'hard', 'officer not on a precinct roster');
  if (c.gang && sworn(c)) v('sworn-member', 'hard', `${c.job} in ${c.gang}`);
  if (c.gang && professional(c) && c.arch !== 'member with a qualified career') v('professional-member', 'soft', `${c.job} in ${c.gang} with no history for it`);
  if (c.gang && c.formerGang) v('former-and-current', 'hard', 'both a member and a former member');
  if (c.ties && c.gang) v('ties-and-member', 'hard', 'ties to a set and a member');
  if (c.ties && c.job !== 'officer') v('ties-without-badge', 'soft', 'corrupt-officer ties without being an officer');
  if (c.role === 'retired' && c.age < 55) v('young-retiree', 'soft', `retired at ${c.age}`);
  if (c.role === 'student' && c.age > 34) v('old-student', 'soft', `student at ${c.age}`);
  return out; }

// Correct one person: each violation changes only the attribute in conflict. Returns the corrections made.
// restoreLook(c) is supplied by gangs.js (the set's colors come off when membership does).
export function correct(c, o = {}) { const fixes = [];
  for (const v of check(c)) {
    if (v.rule === 'age-for-job') { const t = AGE_RULES[c.job][1]; if (t) { fixes.push(`${c.job} → ${t} (age ${c.age})`); c.job = t; } }
    else if (v.rule === 'sworn-member' || v.rule === 'professional-member') { const was = c.gang; delete c.gang; if (c.age >= 24) c.formerGang = was; if (o.restoreLook) o.restoreLook(c); fixes.push(`left ${was} (${c.job})`); }
    else if (v.rule === 'former-and-current') { delete c.formerGang; fixes.push('former-member mark dropped (active member)'); }
    else if (v.rule === 'ties-and-member') { delete c.ties; fixes.push('ties dropped (active member)'); }
    else if (v.rule === 'ties-without-badge') { delete c.ties; if (c.arch === 'corrupt officer') delete c.arch; fixes.push('ties dropped (not an officer)'); } }
  return fixes; }

// The last generation pass: everyone is checked; returns statistics for tests and the boot log.
export function finalize(citizens, o = {}) { const st = { checked: 0, hard: 0, soft: 0, corrected: 0, fixes: [], arch: {} };
  for (const c of citizens) { st.checked++; const vs = check(c); for (const v of vs) st[v.level]++;
    if (vs.length) { const f = correct(c, o); if (f.length) { st.corrected++; if (st.fixes.length < 40) st.fixes.push(`#${c.id}: ${f.join('; ')}`); } }
    if (c.arch) st.arch[c.arch] = (st.arch[c.arch] || 0) + 1; }
  return st; }

// Save migration (Phase 3 §7): a save keeps each touched person's job, role and workplace. Saves written before these
// rules can hold a file the rules now reject. Only the conflicting field is changed; names, families, homes, memories,
// money and belongings are never touched. gen: Map id → { job, role, work } as generated this boot (before the save).
export function migrate(citizens, saved, gen, o = {}) { const log = [];
  for (const id of saved) { const c = citizens[id]; if (!c) continue; const g = gen.get(id);
    // an officer (or medic, nurse…) the old gang pass turned into a hustler: put them back on their roster
    if (g && ['officer', 'paramedic', 'nurse', 'medic'].includes(g.job) && c.job === 'between jobs' && c.role === 'hustler' && !c.gang && g.role === 'worker') {
      c.job = g.job; c.role = g.role; c.work = g.work; log.push(`#${id}: back on the ${M.lots[g.work]?.type || 'roster'} roster as ${g.job}`); }
    const f = correct(c, o); if (f.length) log.push(`#${id}: ${f.join('; ')}`); }
  return log; }
