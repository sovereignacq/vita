// VITA prototype — the shared state and every system that reads/writes it (the Mesh Rule: one state, no private machinery).
import * as M from './map.js';
import { citizens, TRAITS, PROFILES, CARS, carById, parked } from './people.js';
import { rng, hash2 } from './rand.js';
import * as N from './nemesis.js';
import * as EM from './empire.js';
import * as CO from './coherence.js';
import { lastCoherence, affiliations, restoreAffiliations } from './gangs.js';
import * as SV from './saves.js';

export const hooks = { notify: () => {}, event: () => {}, feed: () => {}, copSaw: () => {}, say: () => {}, text: () => {}, mail: () => {}, pay: (a, w) => pay(a, w) };
export const SKILLS = ['Cooking', 'Repair', 'Social', 'Music & Art', 'Driving', 'Street Smarts', 'Tech', 'Marksmanship', 'Hand-to-Hand', 'Movement'];
export const STATS = ['Strength', 'Stamina', 'Speed', 'Agility', 'Condition'];
export const NEEDS = ['hunger', 'energy', 'hygiene', 'social', 'fun', 'warmth'];
export const DAY0 = 338; // Dec 5, 2026 (day-of-year, 0-based)
const MONTHS = [['January', 31], ['February', 28], ['March', 31], ['April', 30], ['May', 31], ['June', 30], ['July', 31], ['August', 31], ['September', 30], ['October', 31], ['November', 30], ['December', 31]];
const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export let S = null;
export function setState(s) { S = s; }

// ---------- Calendar (10:1 clock: 1 game minute = 6 real seconds at 1x) ----------
export const dayIndex = (t = S.t) => Math.floor(t / 1440);
export const hourOf = (t = S.t) => (t % 1440) / 60;
export function dateOf(t = S.t) { let d = dayIndex(t) + DAY0; const year = 2026 + Math.floor(d / 365); d %= 365; let m = 0; while (d >= MONTHS[m][1]) { d -= MONTHS[m][1]; m++; } return { year, month: m, dom: d + 1, wd: (4 + dayIndex(t) + DAY0 + (year - 2026) * 0) % 7, mname: MONTHS[m][0], wname: WEEK[(4 + dayIndex(t) + DAY0) % 7] }; }
export function clockText(t = S.t) { const h = hourOf(t); const hh = Math.floor(h), mm = Math.floor((h - hh) * 60); return `${hh % 12 || 12}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`; }
export const fmtMoney = n => (n < 0 ? '−$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');

// ---------- Weather & light (Port Sterling December) ----------
export function weatherOf(day = dayIndex()) { const r = rng(hash2(day, 777))(); const kinds = [['Clear', 0, -4], ['Overcast', 0, -2], ['Flurries', .5, -3], ['Snow', 1, -5], ['Lake-effect storm', 1.6, -9]]; const k = r < .25 ? 0 : r < .5 ? 1 : r < .72 ? 2 : r < .93 ? 3 : 4; return { name: kinds[k][0], snow: kinds[k][1], base: kinds[k][2] }; }
export function tempC(t = S.t) { const w = weatherOf(dayIndex(t)); const h = hourOf(t); return Math.round(w.base + 4 * Math.sin((h - 9) / 24 * Math.PI * 2)); }
export function sunInfo(t = S.t) { const h = hourOf(t); const rise = 7.2, set = 16.35; const dayF = (h - rise) / (set - rise); const el = dayF > 0 && dayF < 1 ? Math.sin(dayF * Math.PI) * .45 : -.25 - .2 * Math.sin(Math.min(Math.abs(dayF), 1)); const az = (dayF - .5) * Math.PI * .9; return { el, az, night: Math.max(0, Math.min(1, (-el + .05) / .2)) }; }

// ---------- New state from the Intake ----------
export function newState(file) {
  const s = { v: 1, name: file.name, age: file.age, look: file.look, traits: file.traits, want: file.want, circumstance: file.circumstance, livelihood: file.livelihood, household: file.household,
    t: (DAY0 - DAY0) * 1440 + 8 * 60, money: 0, debt: 0, debts: [], home: -1, lease: 'rent', rentDay: 1, lateDays: 0, couch: -1, couchNights: 0,
    jobs: [], needs: { hunger: 80, energy: 85, hygiene: 80, social: 70, fun: 65, warmth: 100 }, stats: { Strength: 3, Stamina: 3, Speed: 3, Agility: 3, Condition: 8 }, statTrained: {},
    skills: Object.fromEntries(SKILLS.map(k => [k, 0])), skillXp: Object.fromEntries(SKILLS.map(k => [k, 0])), skillPeak: {},
    fame: 0, notoriety: 0, followers: 12, handle: '@' + file.name.toLowerCase().replace(/[^a-z]/g, '').slice(0, 12), posts: [], feed: [], ledger: [], contacts: [], partner: -1,
    cases: [], record: [], nemeses: [], grudges: {}, masked: false, injury: 0, ill: 0, intox: 0, groceries: 3, coat: true, car: null, pos: null, inside: null, bills: [], banned: [], lastDay: 0, gps: null, worked: {}, invites: [], waitingArrest: false, born: 0, misc: {} };
  // ----- The Read: deterministic placement from the file -----
  let score = { working: 2, school: 0, between: -1, hustling: 0 }[file.livelihood] + { graduated: 0, released: -2, newintown: 1, splitup: -1, caring: -1, aname: 4, nobody: 0 }[file.circumstance] + { own: 0, family: 1, partner: 1 }[file.household];
  if (file.want === 'condo') score += 0; if (file.want === 'out') score -= 1;
  const tier = score <= -1 ? 'couch' : score <= 1 ? 'A' : score <= 2 ? 'M' : score <= 3 ? 'Y' : score <= 4 ? 'N' : 'C';
  const homeLot = tier === 'couch' ? null : pickHome(tier === 'A' ? L => L.type === 'projects' : tier === 'M' ? L => L.zone === 'M' && L.type === 'apartment' : tier === 'Y' ? L => (L.zone === 'U' || L.zone === 'Y' || L.zone === 'E') && (L.type === 'house' || L.type === 'apartment') : tier === 'N' ? L => L.zone === 'N' && L.type === 'apartment' : L => L.zone === 'C' && L.type === 'condo');
  s.money = { couch: 140, A: 620, M: 1850, Y: 4200, N: 6900, C: 38000 }[tier] + (file.circumstance === 'newintown' ? 1500 : 0);
  if (file.circumstance === 'graduated') s.debts.push({ name: 'Student loan', bal: 28400, min: 290 });
  if (file.circumstance === 'splitup') s.debts.push({ name: 'Credit card', bal: 3900, min: 120 });
  if (file.circumstance === 'released') { s.record.push({ what: 'Prior conviction (burglary)', day: -400 }); s.skills['Street Smarts'] = 3; s.money = 85; }
  if (file.livelihood === 'hustling') { s.skills['Street Smarts'] += 2; s.skills['Driving'] += 1; }
  if (file.livelihood === 'school') { s.skills.Tech += 1; }
  if (file.circumstance === 'aname') { s.fame = 18; s.followers = 4200; s.skills.Social += 2; }
  if (file.traits.includes('Athletic')) { s.stats.Strength += 1; s.stats.Stamina += 2; s.stats.Speed += 1; }
  if (file.traits.includes('Bookish')) s.skills.Tech += 1; if (file.traits.includes('Creative')) s.skills['Music & Art'] += 2; if (file.traits.includes('Charmer')) s.skills.Social += 1; if (file.traits.includes('Practical')) { s.skills.Repair += 2; s.skills.Cooking += 1; }
  if (homeLot) { s.home = homeLot.id; s.lease = tier === 'C' ? 'own' : 'rent'; if (file.household === 'family') s.lease = 'family'; }
  else { s.lease = 'couch'; }
  // network: 2–3 people who already know you
  const near = citizens.filter(c => { const h = M.lots[c.home]; const ref = homeLot || M.lots.find(L => L.type === 'projects'); return Math.abs(h.r - ref.r) + Math.abs(h.c - ref.c) < 5 && c.age > 18; });
  const R = rng(hash2(file.name.length * 31, file.age));
  for (let i = 0; i < 3 && near.length; i++) { const c = near.splice((R() * near.length) | 0, 1)[0]; c.met = true; c.num = true; c.aff = 45 + (R() * 25 | 0); c.trust = 40 + (R() * 30 | 0); c.rel = i === 0 && file.household === 'family' ? 'family' : 'friend'; s.contacts.push(c.id); }
  // the household on day one: real people who live in your home (VITA-BUG-0081). Before, 'With family' only called the first
  // friend 'family', and a partner kept their own life record; nobody else lived with you.
  if (file.household === 'family' && !homeLot) { const fh = pickHome(L => L.type === 'projects' || L.type === 'apartment'); if (fh) { s.home = fh.id; s.lease = 'family'; } }
  buildHousehold(s, file, R);
  if (s.lease === 'couch' && s.contacts.length) { s.couch = citizens[s.contacts[0]].home; citizens[s.contacts[0]].trust = 70; }
  // job from livelihood
  if (file.livelihood === 'working' || file.livelihood === 'school') { const want = tier === 'C' || tier === 'N' ? 'analyst' : file.livelihood === 'school' ? 'barista' : 'crew'; const ref = homeLot || M.lots[citizens[s.contacts[0] ?? 0].home];
    const job = JOBS.find(j => j.id === want); const venue = nearestVenue(job, ref.door.x, ref.door.z); if (venue) hire(s, job, venue, true); }
  if (file.livelihood === 'school') s.misc.enrolled = true;
  const rent = homeLot ? homeLot.rent : 0;
  s.bills.push({ name: 'Phone (Loop+)', amt: 45 }); if (s.lease === 'rent') s.bills.push({ name: 'Rent — ' + homeLot.name, amt: s.household === 'partner' ? Math.round(rent / 2) : rent, rent: true });
  return s;
}
// ---------- The starting household (Phase 4) ----------
// Who lives with you is chosen from the city's own people (nobody is conjured) and made into a family: one home, one record
// on each side (S.kin for you, c.kin / c.partner on theirs), a shared surname for blood relatives, a few shared memories.
// A citizen's pointer to the player is PLAYER (-2): every citizen-side lookup already skips ids below 0.
export const PLAYER = -2;
const surOf = n => String(n || '').trim().split(/\s+/).slice(-1)[0];
const skinD = (a, b) => { const h = x => { const n = parseInt(String(x || '#888').slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }; const A = h(a), B = h(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
function freeOf(c) { // they leave the ties they had, and the other side of each tie is told (no one keeps a pointer to them)
  if (c.partner >= 0 && citizens[c.partner] && citizens[c.partner].partner === c.id) { const o = citizens[c.partner]; o.partner = -1; o.status = 'single'; o.touched = true; }
  for (const k of c.kin || []) { const o = citizens[k.id]; if (o && o.kin) { o.kin = o.kin.filter(q => q.id !== c.id); o.touched = true; } }
  c.kin = []; c.partner = -1; c.status = 'single'; }
export function householdPlan(file) { const age = file.age | 0; const hh = file.hh || {};
  if (file.household === 'partner') return { partner: { status: hh.pstatus === 'together' ? 'together' : 'married', fem: hh.psex === 'm' ? false : hh.psex === 'f' ? true : null }, kids: age >= 35 ? Math.min(2, hh.kids | 0) : 0 };
  if (file.household === 'family') return { elders: hh.who === 'parent' ? 1 : hh.who === 'grand' ? 'grand' : 2, sibs: Math.min(2, hh.sibs | 0) };
  return {}; }
function buildHousehold(s, file, R) { const plan = householdPlan(file); const sur = surOf(file.name); s.kin = s.kin || []; s.house = s.house || { lot: s.home, members: [], since: s.t, origin: 'start' };
  if (!plan.partner && !plan.elders) return;
  const used = new Set(s.contacts); const nameTaken = n => citizens.some(o => o.name === n);
  const ok = c => c && c.alive !== false && !c.body && !c.jailed && c.role !== 'unhoused' && c.role !== 'owner' && !c.gang && !used.has(c.id);
  // the pool: people with no family of their own first (nobody else's household is broken to make yours)
  const pick = (pred, blood) => { let pool = citizens.filter(c => ok(c) && pred(c) && !(c.kin && c.kin.length) && c.partner < 0); if (!pool.length) pool = citizens.filter(c => ok(c) && pred(c));
    if (!pool.length) return null; if (blood && file.look && file.look.skin) { pool.sort((a, b) => skinD(a.look.skin, file.look.skin) - skinD(b.look.skin, file.look.skin)); pool = pool.slice(0, Math.max(6, pool.length >> 3)); }
    const c = pool[(R() * pool.length) | 0]; used.add(c.id); freeOf(c); return c; };
  const join = (c, rel, theirRel, o = {}) => { c.met = c.num = true; c.touched = true; c.aff = o.aff ?? 72 + (R() * 14 | 0); c.trust = o.trust ?? 70 + (R() * 15 | 0); c.rel = o.partner ? 'partner' : 'family'; c.kinRel = rel;
    if (s.home >= 0) c.home = s.home; if (!o.partner) { (c.kin = c.kin || []).push({ id: PLAYER, rel: theirRel }); if (o.surname !== false) { const nn = c.name.split(' ')[0] + ' ' + sur; if (nn !== c.name && !nameTaken(nn)) c.name = nn; } }
    c.mem = c.mem || []; c.mem.push({ day: -1, t: -1, what: o.mem || `has lived with ${file.name.split(' ')[0]} for years`, kind: 'family' });
    s.kin.push({ id: c.id, rel }); s.house.members.push(c.id); if (!s.contacts.includes(c.id)) s.contacts.push(c.id); return c; };
  const age = file.age | 0, first = file.name.split(' ')[0];
  if (plan.partner) { const want = plan.partner.fem; const p = pick(c => c.age >= 18 && Math.abs(c.age - age) <= 8 && (want == null || !!c.look.fem === want), false);
    if (p) { join(p, plan.partner.status === 'married' ? (p.look.fem ? 'wife' : 'husband') : 'partner', 'partner', { partner: true, aff: 82, trust: 76, mem: plan.partner.status === 'married' ? `married ${first}` : `moved in with ${first}` });
      p.status = plan.partner.status === 'married' ? 'married' : 'together'; p.partner = PLAYER; s.partner = p.id;
      if (s.home < 0) { s.home = p.home; s.lease = 'partner'; s.house.lot = p.home; } // no place of your own: you live at theirs
      for (let i = 0; i < plan.kids; i++) { const k = pick(c => c.age >= 17 && c.age <= Math.min(age - 18, 25) && c.age >= 17, true); if (!k) break;
        join(k, k.look.fem ? 'daughter' : 'son', 'parent', { mem: `grew up with ${first} as a parent` }); (k.kin = k.kin || []).push({ id: p.id, rel: 'parent' }); (p.kin = p.kin || []).push({ id: k.id, rel: 'child' }); } } }
  if (plan.elders) { const grand = plan.elders === 'grand'; const lo = age + (grand ? 42 : 19), hi = Math.min(92, age + (grand ? 62 : 40)); const n = grand ? 1 : plan.elders; let first0 = null;
    for (let i = 0; i < n; i++) { const fem = n === 2 ? i === 0 : null; const e = pick(c => c.age >= lo && c.age <= hi && (fem == null || !!c.look.fem === fem), true); if (!e) break;
      join(e, grand ? (e.look.fem ? 'grandmother' : 'grandfather') : (e.look.fem ? 'mother' : 'father'), grand ? 'grandchild' : 'child', { mem: grand ? `helped raise ${first}` : `raised ${first}` });
      if (first0) { e.partner = first0.id; first0.partner = e.id; e.status = first0.status = 'married'; } first0 = first0 || e; }
    for (let i = 0; i < plan.sibs; i++) { const b = pick(c => c.age >= Math.max(17, age - 7) && c.age <= age + 7, true); if (!b) break; join(b, b.look.fem ? 'sister' : 'brother', 'sibling', { mem: `grew up with ${first}` });
      for (const q of s.kin) if (q.id !== b.id && ['mother', 'father', 'grandmother', 'grandfather'].includes(q.rel)) { const e = citizens[q.id]; (b.kin = b.kin || []).push({ id: e.id, rel: q.rel.startsWith('grand') ? 'grandparent' : 'parent' }); (e.kin = e.kin || []).push({ id: b.id, rel: q.rel.startsWith('grand') ? 'grandchild' : 'child' }); } } }
  s.house.lot = s.home; }
// A save from before Phase 4 that says 'With family' never had anyone placed: the player is asked (never assumed). This builds
// the family they confirm, into the home they have now, without touching anyone they already know.
export function addFamilyNow(hh) { if (S.home < 0) return 0; const before = (S.kin || []).length; S.house = S.house || { lot: S.home, members: [], since: S.t, origin: 'confirmed' };
  buildHousehold(S, { name: S.name, age: S.age, look: S.look, household: 'family', hh }, rng(hash2(S.name.length * 31 + 7, Math.floor(S.t)))); (S.migrated ||= []).push({ v: 'family-confirmed', t: S.t, added: S.kin.slice(before) }); return S.kin.length - before; }
// Moving in after a proposal: the same household record a starting partner has (both sides point at each other).
export function moveIn(c, married = true) { c.status = married ? 'married' : c.status === 'engaged' ? 'engaged' : 'together'; c.datingYou = false; c.rel = 'partner'; c.kinRel = married ? (c.look && c.look.fem ? 'wife' : 'husband') : c.status === 'engaged' ? 'fiancé(e)' : 'partner'; c.touched = true;
  if (c.partner >= 0 && citizens[c.partner] && citizens[c.partner].partner === c.id) { citizens[c.partner].partner = -1; citizens[c.partner].status = 'single'; citizens[c.partner].touched = true; }
  c.partner = PLAYER; S.partner = c.id; if (S.home >= 0) c.home = S.home; S.kin = (S.kin || []).filter(k => k.id !== c.id); S.kin.push({ id: c.id, rel: c.kinRel });
  S.house = S.house || { lot: S.home, members: [], since: S.t, origin: 'play' }; if (!S.house.members.includes(c.id)) S.house.members.push(c.id); }
// Household fields for a save that predates them: only what can be read from the save itself. A partner made in play gets
// the two-sided record; a 'With family' file is flagged so the game asks the player (no relatives are invented).
function householdMigrate(s) { if (!s) return; const was = !!s.house; s.kin = s.kin || []; s.house = s.house || { lot: s.home, members: [], since: s.t, origin: 'migrated' }; s.misc = s.misc || {};
  if (s.partner >= 0 && citizens[s.partner]) { const p = citizens[s.partner]; if (p.partner !== PLAYER) { if (p.partner >= 0 && citizens[p.partner] && citizens[p.partner].partner === p.id) { citizens[p.partner].partner = -1; citizens[p.partner].status = 'single'; citizens[p.partner].touched = true; } p.partner = PLAYER; p.touched = true; }
    if (!s.kin.some(k => k.id === p.id)) s.kin.push({ id: p.id, rel: p.kinRel || (p.status === 'married' ? (p.look.fem ? 'wife' : 'husband') : 'partner') }); if (p.home === s.home && !s.house.members.includes(p.id)) s.house.members.push(p.id); }
  if (!was) { if (s.household === 'family' && !s.kin.some(k => k.id !== s.partner) && !s.misc.familyAnswered) s.misc.familyAsk = true; (s.migrated ||= []).push({ v: 'household', t: s.t, partner: s.partner >= 0 ? s.partner : null, ask: !!s.misc.familyAsk }); } }
// Undo what buildHousehold did to the city (the Intake's preview is built and thrown away as you change answers).
export function undoHousehold(s, snap) { for (const [id, v] of snap) Object.assign(citizens[id], v); }
export function snapCitizens() { return new Map(citizens.map(c => [c.id, { name: c.name, home: c.home, kin: c.kin ? c.kin.map(k => ({ ...k })) : c.kin, partner: c.partner, status: c.status, rel: c.rel, kinRel: c.kinRel, met: c.met, num: c.num, aff: c.aff, trust: c.trust, mem: c.mem ? c.mem.slice() : c.mem, touched: c.touched }])); }
function pickHome(pred) { const arr = M.lots.filter(L => L.kind === 'res' && pred(L)); return arr[(Math.random() * arr.length) | 0] || M.lots.find(L => L.kind === 'res'); }

// ---------- Ledger ----------
export function pay(amt, what) { S.money -= amt; S.ledger.unshift({ t: S.t, amt: -amt, what }); S.ledger.length = Math.min(S.ledger.length, 60); }
export function earn(amt, what) { S.money += amt; S.ledger.unshift({ t: S.t, amt, what }); S.ledger.length = Math.min(S.ledger.length, 60); }
export function canPay(a) { return S.money >= a; }

// ---------- Skills & stats ----------
export function addXp(skill, xp) { if (!(skill in S.skills)) return; (S.skillUsed || (S.skillUsed = {}))[skill] = dayIndex(); const lvl = S.skills[skill]; const peak = S.skillPeak[skill] || 0; const mult = lvl < peak ? 2.2 : 1; // muscle memory: coming back is faster
  S.skillXp[skill] += xp * mult * (S.traits.includes('Bookish') && (skill === 'Tech') ? 1.3 : 1); const need = 10 + lvl * 8; if (S.skillXp[skill] >= need && lvl < 10) { S.skillXp[skill] -= need; S.skills[skill]++; S.skillPeak[skill] = Math.max(peak, S.skills[skill]); hooks.notify(`${skill} → level ${S.skills[skill]}`, 'gold'); } }
export function trainStat(stat, amt) { const mul = S.traits.includes('Athletic') ? 1.4 : 1; const tired = S.needs.energy < 25 ? .4 : 1; S.stats[stat] = Math.min(10, S.stats[stat] + amt * mul * tired); S.statTrained[stat] = dayIndex(); }

// ---------- Jobs (played careers — minigames optional, attendance always counts) ----------
export const JOBS = [
  { id: 'crew', title: 'Crew Member', ladder: ['Crew Member', 'Shift Lead', 'Store Manager'], venues: ['fastfood'], wage: 24, game: 'order', hours: 6, starts: [7, 11, 16, 20] },
  { id: 'barista', title: 'Barista', ladder: ['Barista', 'Lead Barista', 'Café Manager'], venues: ['cafe'], wage: 23, game: 'order', hours: 6, starts: [6, 10, 13] },
  { id: 'server', title: 'Server', ladder: ['Server', 'Head Server', 'Floor Manager'], venues: ['diner'], wage: 23, game: 'order', hours: 7, starts: [7, 12, 16], tips: true },
  { id: 'clerk', title: 'Store Clerk', ladder: ['Clerk', 'Senior Clerk', 'Store Manager'], venues: ['bodega', 'grocery', 'liquor', 'gas', 'pawn', 'dispensary'], wage: 22, game: 'judgment', hours: 8, starts: [7, 15, 23] },
  { id: 'bartender', title: 'Bartender', ladder: ['Barback', 'Bartender', 'Bar Manager'], venues: ['bar', 'club'], wage: 24, game: 'order', hours: 7, starts: [17, 20], tips: true, age: 21 },
  { id: 'trainer', title: 'Gym Attendant', ladder: ['Gym Attendant', 'Personal Trainer', 'Head Coach'], venues: ['gym'], wage: 25, game: 'timing', hours: 7, starts: [6, 12, 16], req: s => s.stats.Strength >= 4 || s.traits.includes('Athletic') ? '' : 'Strength 4+ or Athletic' },
  { id: 'warehouse', title: 'Warehouse Associate', ladder: ['Associate', 'Forklift Operator', 'Floor Supervisor'], venues: ['warehouse'], wage: 26, game: 'timing', hours: 8, starts: [6, 14, 22] },
  { id: 'dock', title: 'Dockworker', ladder: ['Dockhand', 'Crane Operator', 'Dock Foreman'], venues: ['port'], wage: 29, game: 'timing', hours: 8, starts: [6, 14], req: s => s.stats.Strength >= 4 ? '' : 'Strength 4+' },
  { id: 'ranch', title: 'Ranch Hand', ladder: ['Ranch Hand', 'Foreman', 'Ranch Manager'], venues: ['barn'], wage: 23, game: 'timing', hours: 8, starts: [6] },
  { id: 'analyst', title: 'Junior Analyst', ladder: ['Junior Analyst', 'Analyst', 'Senior Engineer', 'Lead Engineer'], venues: ['office'], wage: 38, game: 'typing', hours: 8, starts: [9], req: s => s.skills.Tech >= 2 ? '' : 'Tech 2+' },
  { id: 'emt', title: 'EMT', ladder: ['EMT', 'Paramedic', 'Flight Medic'], venues: ['hospital'], wage: 31, game: 'timing', hours: 10, starts: [7, 19], req: s => s.skills.Driving >= 1 ? '' : 'Driving 1+' },
  { id: 'patrol', title: 'Patrol Officer', ladder: ['Patrol Officer', 'Senior Patrol', 'Detective', 'Senior Detective'], venues: ['precinct'], wage: 34, game: 'judgment', hours: 10, starts: [7, 17], age: 21, req: s => s.record.length ? 'A clean record' : '' },
  { id: 'sales', title: 'Sales Associate', ladder: ['Sales Associate', 'Senior Associate', 'Sales Manager'], venues: ['dealer', 'clothing'], wage: 24, game: 'judgment', hours: 8, starts: [10, 13] },
  { id: 'security', title: 'Door Security', ladder: ['Door Staff', 'Head of Door', 'Security Manager'], venues: ['club', 'stadium'], wage: 25, game: 'judgment', hours: 7, starts: [21], age: 21 },
  { id: 'drift', title: 'Drift Driver (gig)', ladder: ['Drift Driver', 'Drift Pro', 'Drift Elite'], venues: [], wage: 0, game: 'drive', hours: 0, starts: [], gig: true, req: s => s.car ? '' : 'Your own car' },
];
export function nearestVenue(job, x, z) { let b = null, bd = 1e18; for (const L of M.lots) if (job.venues.includes(L.type)) { const d = (L.door.x - x) ** 2 + (L.door.z - z) ** 2; if (d < bd) { bd = d; b = L; } } return b; }
export function hire(s, job, venue, quiet) { const start = job.starts.length ? job.starts[(Math.random() * job.starts.length) | 0] : 0; const off = [(venue ? venue.id : 3) % 7, ((venue ? venue.id : 3) + 3) % 7];
  s.jobs.push({ id: job.id, venue: venue ? venue.id : -1, level: 0, att: 0, mastery: 0, misses: 0, start, off, lastPaid: -1 }); if (!quiet) hooks.notify(`Hired: ${job.title}${venue ? ' at ' + venue.name : ''}. Shifts start ${start}:00.`, 'gold'); }
export const jobDef = j => JOBS.find(x => x.id === j.id);
export function wageOf(j) { return Math.round(jobDef(j).wage * (1 + j.level * .18) * 100) / 100; }
export function isWorkday(j, d = dayIndex()) { return !j.off.includes((d + DAY0 + 4) % 7); }
export function shiftWindow(j) { const h = hourOf(); return isWorkday(j) && h >= j.start - .75 && h <= j.start + 1; }
// the end of a worked shift as the game settles it (moved from game.js doShift in Phase 4.1R R0, unchanged): pay and
// attendance, then every fifth attended shift forgives one strike
export function settleShift(j, played, score) { completeShift(j, played, score); j.misses = Math.max(0, j.misses - (j.att % 5 === 0 ? 1 : 0)); }
export function completeShift(j, played, score = 0, tipsExtra = 0) {
  const def = jobDef(j); const pay_ = Math.round(wageOf(j) * def.hours); earn(pay_, `${def.ladder[j.level]} shift (${def.hours}h × ${fmtMoney(wageOf(j))})`);
  if (def.tips) { const tip = Math.round(20 + Math.random() * 40 + score * 60 + tipsExtra); earn(tip, 'Tips'); }
  if (dayIndex() !== j.lastPaid) { j.att++; j.lastPaid = dayIndex(); } // attendance credited once
  if (played) { j.mastery += score; const sk = { order: 'Cooking', typing: 'Tech', judgment: 'Social', timing: def.id === 'emt' ? 'Driving' : 'Repair' }[def.game]; if (sk) addXp(sk, 4 + score * 8); }
  // second job: the body keeps the books
  const today = dayIndex(); S.worked[today] = (S.worked[today] || 0) + def.hours; if (S.worked[today] > 10) { S.stats.Condition = Math.max(1, S.stats.Condition - .3); S.stats.Stamina = Math.max(1, S.stats.Stamina - .1); hooks.notify('Double shift — your body is keeping the books.', 'warn'); }
  // promotions: reliable attendance, faster with mastery
  const need = 6 + j.level * 7 - Math.floor(j.mastery); if (j.att >= need && j.level < def.ladder.length - 1) { j.level++; j.att = 0; j.mastery = 0; hooks.event('promo', { title: def.ladder[j.level], wage: wageOf(j) }); }
}

// ---------- Rent, bills, eviction (a process, not a cutscene) ----------
function monthlyBills() {
  for (const b of S.bills) { if (b.rent) continue; pay(b.amt, b.name); }
  for (const d of S.debts) { const p = Math.min(d.min, d.bal); pay(p, d.name + ' payment'); d.bal -= p * .7; }
  S.debts = S.debts.filter(d => d.bal > 1);
  if (S.car && S.car.loan) { pay(S.car.loan, 'Car payment'); S.car.loanLeft--; if (S.car.loanLeft <= 0) delete S.car.loan; }
  if (S.car) pay(140, 'Car insurance');
}
function rentDue() { const b = S.bills.find(b => b.rent); if (!b || S.lease !== 'rent') return; if (S.money >= b.amt) { pay(b.amt, b.name); S.lateDays = 0; hooks.notify(`Rent paid: ${fmtMoney(b.amt)}.`); } else { S.lateDays = 1; hooks.notify(`Rent is due (${fmtMoney(b.amt)}) and you can't cover it. Late fees start in 5 days.`, 'warn'); } }
function rentLate() { if (!S.lateDays) return; const b = S.bills.find(b => b.rent); if (!b) { S.lateDays = 0; return; } S.lateDays++;
  if (S.money >= b.amt + (S.lateDays > 5 ? 75 : 0)) { pay(b.amt + (S.lateDays > 5 ? 75 : 0), b.name + (S.lateDays > 5 ? ' + late fee' : ' (late)')); S.lateDays = 0; hooks.notify('Back rent paid. The landlord relaxes.'); return; }
  if (S.lateDays === 6) hooks.notify('Late notice taped to your door. $75 fee added.', 'warn');
  if (S.lateDays === 15) hooks.event('eviction', { stage: 'filed' });
  if (S.lateDays === 30) { hooks.event('eviction', { stage: 'out' }); S.bills = S.bills.filter(x => !x.rent); S.home = -1; S.lease = 'none'; S.lateDays = 0; } }

// ---------- Needs & the body ----------
export function needsTick(hours, ctx) { // ctx: {outside, sleeping, moving}
  const n = S.needs; const loner = S.traits.includes('Loner');
  n.hunger = clamp(n.hunger - hours * 4.2); n.hygiene = clamp(n.hygiene - hours * 2.6); n.social = clamp(n.social - hours * (loner ? 1.2 : 2.6)); n.fun = clamp(n.fun - hours * 2.8);
  n.energy = clamp(n.energy + (ctx.sleeping ? hours * 12 : -hours * (3.6 + (S.ill ? 2 : 0) + (S.intox > 1 ? 1 : 0))));
  if (ctx.outside) { const t = tempC(); const loss = Math.max(0, (8 - t) * (S.coat ? .9 : 2.6)) * (ctx.moving ? .8 : 1); n.warmth = clamp(n.warmth - hours * loss); }
  else n.warmth = clamp(n.warmth + hours * 40);
  S.intox = Math.max(0, S.intox - hours * .6);
  // Condition drifts toward the life you're living
  const avg = (n.hunger + n.energy + n.hygiene + n.warmth) / 400; const target = 2 + avg * 8 - S.injury * 3 - (S.ill ? 2 : 0);
  S.stats.Condition = Math.max(0, Math.min(10, S.stats.Condition + (target - S.stats.Condition) * Math.min(1, hours * .08)));
  if (n.warmth < 15 && ctx.outside && Math.random() < hours * .08 && !S.ill) { S.ill = 1; hooks.notify('You\'ve caught something. Rest, or get to a clinic — care is free.', 'warn'); }
  if (n.hunger < 5 || n.energy < 2) S.stats.Condition = Math.max(0, S.stats.Condition - hours * .5);
}
const clamp = v => Math.max(0, Math.min(100, v));
export function mood() { const n = S.needs; const v = (n.hunger + n.energy + n.hygiene + n.social + n.fun + n.warmth) / 6; return v > 72 ? 'Good' : v > 52 ? 'Fine' : v > 32 ? 'Strained' : 'Struggling'; }

// ---------- Owning a business (doc §4: businesses you can own and run) ----------
// A business is a lot you bought. Each day it takes in money (traffic × prices) and pays its costs (staff, stock,
// utilities); the difference lands in your account. Traffic follows the district's money, the place's reputation,
// its Loop page, your prices, the day of the week — and whether anyone is minding it.
export const BIZ_VALUE = { cafe: 90000, diner: 120000, bodega: 110000, barber: 70000, clothing: 140000, bar: 160000, pawn: 120000, liquor: 150000, gym: 220000, fastfood: 260000, dispensary: 300000, club: 380000, grocery: 420000 };
export const canOwn = L => L && L.kind === 'biz' && BIZ_VALUE[L.type] != null;
export const ownedBiz = id => (S.biz || []).find(b => b.lot === id) || null;
export function bizValue(L, b) { const w = M.ZONES[L.zone]?.wealth ?? .4; return Math.round(BIZ_VALUE[L.type] * (.55 + w * 1.1) * (b ? Math.max(.6, Math.min(1.5, b.rep)) : 1) / 500) * 500; }
export const MANAGER_WAGE = 180;
export function bizForecast(b) { const L = M.lots[b.lot], w = M.ZONES[L.zone]?.wealth ?? .4, unit = bizValue(L) / 300, d = dateOf(), day = dayIndex();
  const pr = { low: [1.2, .82], fair: [1, 1], premium: [w > .6 ? .95 : .75, 1.3] }[b.price || 'fair'];
  const page = 1 + Math.log10(1 + (b.followers || 0)) / 10, wkend = (d.wname === 'Friday' || d.wname === 'Saturday') && ['bar', 'club', 'diner', 'fastfood'].includes(L.type) ? 1.2 : 1;
  const away = !b.mgr && day - (b.visit ?? day) > 3 ? .65 : 1, boost = b.shiftDay === day ? 1.15 : 1;
  const traffic = b.rep * pr[0] * page * wkend * away * boost; const rev = unit * 3 * traffic * pr[1], cost = unit * (1.2 + .8 * traffic) + (b.mgr ? MANAGER_WAGE : 0);
  return { rev, cost, net: rev - cost, away: away < 1 }; }
function bizTick(day) { for (const b of S.biz || []) { const L = M.lots[b.lot]; if (!L) continue; const f = bizForecast(b), luck = .8 + Math.random() * .4; const net = Math.round(f.rev * luck - f.cost);
    if (net >= 0) earn(net, `Business — ${L.name}`); else pay(-net, `Business loss — ${L.name}`);
    b.log = b.log || []; b.log.push({ d: day, net }); if (b.log.length > 14) b.log.shift(); b.total = (b.total || 0) + net;
    const w = M.ZONES[L.zone]?.wealth ?? .4; const target = { low: 1.12, fair: 1, premium: w > .6 ? 1.05 : .88 }[b.price || 'fair'] * (f.away ? .85 : 1);
    b.rep = Math.max(.5, Math.min(1.6, b.rep + (target - b.rep) * .05)); b.followers = Math.max(0, Math.round((b.followers || 0) * .995)); } }
// ---------- Entertainment: modeling and acting, booked through castings (doc §4: entertainment careers) ----------
// You apply to casting calls on your phone; who gets booked depends on how you look today (Condition, hygiene, a fresh
// cut or outfit), your Fame, your skills and your reputation for showing up. Book it, be there on time, do the shoot.
export const ENT = {
  model: { name: 'Modeling', ladder: ['Catalog Model', 'Commercial Model', 'Runway Model', 'Brand Face'], pay: [220, 600, 1800, 6000], fame: [0, 8, 25, 45], credits: [3, 5, 8], gigs: ['Catalog shoot', 'Commercial shoot', 'Runway show', 'Campaign shoot'] },
  actor: { name: 'Acting', ladder: ['Background Extra', 'Bit Part', 'Supporting Actor', 'Lead'], pay: [180, 500, 1600, 8000], fame: [0, 10, 28, 50], credits: [3, 5, 8], gigs: ['Background work', 'Speaking part', 'Supporting role', 'Lead role'] },
};
export function entState(k) { S.ent = S.ent || {}; return S.ent[k] = S.ent[k] || { level: 0, credits: 0, flakes: 0 }; }
export function lookScore() { const fresh = S.misc.freshDay != null && dayIndex() - S.misc.freshDay <= 3 ? .25 : 0; return Math.max(0, Math.min(1, S.needs.hygiene / 100 * .35 + S.stats.Condition / 10 * .4 + fresh + (S.traits.includes('Charmer') ? .1 : 0))); }
export function castChance(o) { const e = entState(o.kind), D = ENT[o.kind]; const fameGap = (S.fame - D.fame[o.level]) / 20;
  const skill = o.kind === 'actor' ? (S.skills.Social + S.skills['Music & Art']) / 14 : (S.stats.Agility + S.stats.Condition) / 20;
  return Math.max(.05, Math.min(.92, .32 + lookScore() * .35 + skill * .25 + Math.max(-.4, Math.min(.2, fameGap)) - (o.level > e.level ? .15 : 0) - e.flakes * .08 + (S.traits.includes('Creative') && o.kind === 'actor' ? .08 : 0))); }
export function rollCastings(day) { S.castings = (S.castings || []).filter(o => o.day > day); S.bookings = (S.bookings || []).filter(b => { if (b.day < day && !b.done) { entState(b.kind).flakes++; hooks.notify(`You missed the ${b.title.toLowerCase()} at ${M.lots[b.lot]?.name}. Word gets around.`, 'bad'); return false; } return b.day >= day; });
  const sets = M.lots.filter(L => (L.kind === 'biz' || L.kind === 'civic') && ['office', 'club', 'clothing', 'cafe', 'bar', 'gym', 'stadium', 'college'].includes(L.type) && (M.ZONES[L.zone]?.wealth ?? 0) > .45);
  while (S.castings.length < 4 && sets.length) { const kind = Math.random() < .5 ? 'model' : 'actor', e = entState(kind), D = ENT[kind]; const level = Math.max(0, Math.min(3, e.level + (Math.random() < .35 ? 1 : 0) - (Math.random() < .25 ? 1 : 0)));
    const L = sets[(Math.random() * sets.length) | 0]; S.castings.push({ id: Math.random().toString(36).slice(2, 8), kind, level, lot: L.id, day: day + 1 + (Math.random() < .5 ? 1 : 0), hour: 9 + ((Math.random() * 10) | 0), pay: Math.round(D.pay[level] * (.85 + Math.random() * .3) / 10) * 10, title: D.gigs[level] }); } }
// ---------- Day tick: rent, cases, regression, story progression ----------
export function dayTick() {
  const d = dateOf(); const day = dayIndex();
  if (d.dom === 1) monthlyBills();
  if (d.dom !== 1) rentLate();
  // stat regression: skip a month of the gym and you feel it (slow)
  for (const st of ['Strength', 'Stamina', 'Speed', 'Agility']) if (day - (S.statTrained[st] ?? -99) > 4) S.stats[st] = Math.max(1, S.stats[st] - .04);
  // skills: rust, not collapse — unused for two weeks, a level slips every ten days, never below 70% of peak
  S.skillUsed = S.skillUsed || {}; for (const k of SKILLS) { if (S.skillUsed[k] == null) { S.skillUsed[k] = day; continue; } const idle = day - S.skillUsed[k], floor = Math.ceil((S.skillPeak[k] || 0) * .7);
    if (S.skills[k] > floor && idle > 14 && (idle - 14) % 10 === 0) { S.skills[k]--; S.skillXp[k] = 0; hooks.notify(`${k} is getting rusty (level ${S.skills[k]}). Use it and it comes back fast.`, 'warn'); } }
  // a daily snapshot, so the You screen can show what's growing and what's slipping
  bizTick(day); rollCastings(day);
  try { const hk = EM.habitTick(); if (hk) hooks.notify(`You want ${EM.PRODUCTS[hk].name.toLowerCase()}. It's in your head all day.`, 'warn'); } catch (e) { console.warn(e); }
  try { const r = EM.tick(day); if (r && (r.sold || r.events.length)) { hooks.notify(`The count: ${r.sold} moved${r.mine ? `, ${fmtMoney(r.mine)} to you` : ''}.${r.events.length ? ' ' + r.events.join(' ') : ''}`, r.events.some(x => /picked up|raided|talking|hit the stash/.test(x)) ? 'bad' : 'gold'); } } catch (e) { console.warn(e); }
  S.statLog = S.statLog || []; S.statLog.push({ d: day, st: { ...S.stats }, sk: { ...S.skills } }); if (S.statLog.length > 30) S.statLog.shift();
  // jobs: missed shifts
  for (const j of S.jobs) { const def = jobDef(j); if (def.gig) continue; const yday = day - 1; if (!isWorkday(j, yday)) continue; if (j.lastPaid !== yday && yday >= 0) { j.misses++; if (j.misses >= 3) { hooks.notify(`You were let go from ${def.ladder[j.level]} — three missed shifts.`, 'bad'); S.jobs = S.jobs.filter(x => x !== j); } else hooks.notify(`Missed shift at ${M.lots[j.venue]?.name}. (${j.misses}/3 strikes)`, 'warn'); } }
  if (S.ill) { S.ill += 1; if (S.ill > 6) { S.ill = 0; hooks.notify('You\'ve shaken off the illness.'); } }
  S.injury = Math.max(0, S.injury - (S.misc.treated && day - S.misc.treated.day < 10 ? .45 : .1)); // treated wounds heal in days; untreated ones barely
  investigate();
  N.dayTick(day);
  storyProgression(day);
  if (S.couch >= 0 && S.lease === 'couch') { S.couchNights++; const host = citizens.find(c => c.home === S.couch && S.contacts.includes(c.id)); if (host) { host.trust -= 2; if (host.trust < 40) { hooks.notify(`${host.name} says it's time to find somewhere else.`, 'warn'); S.couch = -1; } } }
  if (S.partner >= 0) { const p = citizens[S.partner]; if (p.work >= 0) earn(Math.round(130 + p.wealth * 90), `${p.name.split(' ')[0]}'s contribution`); }
  { const close = citizens.filter(c => S.contacts.includes(c.id) && c.alive !== false && c.aff > 70 && !S.nemeses.includes(c.id)); if (close.length && Math.random() < .12) { const c = close[(Math.random() * close.length) | 0]; const amt = Math.round(20 + (c.wealth || .3) * 80); earn(amt, `Gift from ${c.name}`); hooks.notify(`${c.name.split(' ')[0]} sent you ${fmtMoney(amt)}. “Thinking of you.”`, 'gold'); } }
  if (S.followers > 5000 && Math.random() < .3) { const fee = Math.round(S.followers / 40); earn(fee, 'Loop sponsorship'); }
  if ((day + 1) % 365 === 0) { S.age++; hooks.notify(`Happy birthday — you're ${S.age}.`, 'gold'); for (const c of citizens) c.age++; }
}
export function hourTick() { const h = Math.floor(hourOf()); const d = dateOf(); if (d.dom === 1 && h === 9) rentDue(); if (h === 7) hooks.event('morning'); }

// ---------- Relationships: Affection & Trust; chemistry is computed ----------
const CHEM = { 'Charmer': { Loner: -1, Charmer: 1, Generous: 1 }, 'Honest': { Sly: -2, Honest: 1, Loyal: 1 }, 'Hot-Headed': { 'Hot-Headed': -2, Patient: 1, Cautious: -1 }, 'Loyal': { Loyal: 2, Sly: -1 }, 'Ambitious': { Ambitious: 1, Rebellious: -1 }, 'Creative': { Bookish: 1, Creative: 1, Practical: -1 }, 'Generous': { Generous: 1, Practical: 0 }, 'Stubborn': { Stubborn: -1 }, 'Athletic': { Athletic: 1 }, 'Rebellious': { Rebellious: 1, Cautious: -1 }, 'Loner': { Loner: 1 } };
export function chemistry(c) { let v = (hash2(c.id, S.name.length) % 5) - 2; for (const a of S.traits) for (const b of c.traits) v += (CHEM[a]?.[b] || 0) + (CHEM[b]?.[a] || 0) * .5; return Math.max(-5, Math.min(5, v)); }
export function chemWord(c) { const v = chemistry(c); return v >= 3 ? 'Electric' : v >= 1 ? 'Warm' : v >= -1 ? 'Neutral' : 'Cold'; }
export function relWord(c) { const a = c.aff, t = c.trust; const k = (S.kin || []).find(q => q.id === c.id); if (k) return k.rel[0].toUpperCase() + k.rel.slice(1) + (c.home === S.home && S.home >= 0 ? ' · lives with you' : ''); if (c.id === S.partner) return 'Partner';  if (a > 60 && t > 60) return 'Close'; if (a > 60) return 'Loved, not trusted'; if (t > 60) return 'Trusted'; if (a > 25 || t > 25) return 'Friendly'; if (a < -20) return 'Hostile'; return c.met ? 'Acquaintance' : 'Stranger'; }
export function talk(c, action) {
  const ch = chemistry(c); const soc = S.skills.Social; const has = t => S.traits.includes(t); const R = Math.random();
  const prof = c.profile; let da = 0, dt = 0, line = '';
  // one conversation log per person per day (Phase 4, VITA-BUG-0085): saying the same thing again is worth less each time, and
  // after a few exchanges they have somewhere to be. Spamming a button no longer builds a relationship.
  const today = dayIndex(); const tk = c.talkLog = c.talkLog && c.talkLog.day === today ? c.talkLog : { day: today, n: 0, by: {} };
  const social = SOCIAL_ACTS.has(action), rep = tk.by[action] || 0;
  c.met = true; if (!social || tk.n < 6) { S.needs.social = clamp(S.needs.social + (social ? Math.max(1, 8 - tk.n * 1.5) : 8)); addXp('Social', social && rep ? .3 : 1.5); }
  const famed = S.fame > 30 && !c.knowsFame && R < S.fame / 120; if (famed) { c.knowsFame = true; da += 6; line = `“Wait — you're ${S.handle}? I've seen your Loop.” `; }
  switch (action) {
    case 'small': da += 3 + ch + soc * .4; dt += 1; line += smallTalk(c, tk); break;
    case 'ask': dt += 4 + (has('Honest') ? 2 : 0); da += 1 + ch * .5; if (!rep) c.knowTraits = (c.knowTraits || 0) + 1; line += `They open up: ${c.role === 'hustler' ? 'vague about work — “I get by.”' : c.job === 'between jobs' ? 'between jobs, looking' : 'works as a ' + c.job + (c.work >= 0 ? ' at ' + M.lots[c.work].name : '')}. ${c.knowTraits >= 2 ? 'You get a read on them: ' + c.traits.join(', ').toLowerCase() + '.' : ''}`; break;
    case 'joke': { if (rep) { da -= 1; line += pick(['“You told me that one.”', 'They\'ve heard it. A thin smile.', '“Again?”']); break; } const land = ch + (has('Charmer') ? 2 : 0) + (has('Creative') ? 1 : 0) + soc * .3 + (prof === 'Stoic' ? -2 : 0) + (R * 4 - 2); da += land > 0 ? 6 + land : -4; line += land > 0 ? 'It lands. They actually laugh.' : 'It doesn\'t land. A polite, painful smile.'; S.needs.fun = clamp(S.needs.fun + 4); break; }
    case 'compliment': { const ok = c.trust > 10 || ch > 0; da += ok ? 7 : -2; dt += ok ? 0 : -3; line += ok ? 'They take it well.' : '“…Okay?” It reads as a line.'; break; }
    case 'flirt': { if (c.aff < 30) { da -= 5; dt -= 3; line += 'Too soon. They step back a little.'; break; } const land = ch * 2 + (has('Charmer') ? 3 : 0) + soc * .4 + R * 6 - 3; da += land > 0 ? 9 : -6; line += land > 0 ? 'There\'s something there. They hold eye contact a second longer.' : 'They laugh it off. Not tonight.'; if (land > 0) c.spark = (c.spark || 0) + 1; break; }
    case 'number': if (c.aff >= 18 || ch >= 2) { c.num = true; if (!S.contacts.includes(c.id)) S.contacts.push(c.id); line += 'Numbers exchanged. They\'re in your phone now.'; da += 2; } else { line += '“Maybe next time.” They don\'t know you yet.'; da -= 1; } break;
    case 'date': if (c.aff >= 55 && c.spark >= 1 && c.num) { line += 'They say yes. You\'re seeing each other now.'; c.status = 'dating'; c.datingYou = true; da += 8; dt += 5; } else { line += 'They let you down gently.'; da -= 3; } break;
    // dating → living together → engaged → married (each its own step, each kept in both records; Phase 4, VITA-BUG-0088)
    case 'movein': if ((c.datingYou || c.status === 'engaged') && c.aff >= 70 && c.trust >= 60 && S.home >= 0) { moveIn(c, false); line += `“Okay. Yes. Let's do it.” ${c.name.split(' ')[0]} moves in with you.`; da += 6; dt += 6; } else if (S.home < 0) line += '“Move in where, exactly?” You need a place first.'; else { da -= 3; dt -= 3; line += '“That\'s a big step. Not yet.”'; } break;
    case 'propose': if ((c.datingYou || c.partner === PLAYER) && c.status !== 'married' && c.aff >= 85 && c.trust >= 75) { c.status = 'engaged'; c.engagedDay = dayIndex(); c.touched = true; const k = (S.kin || []).find(q => q.id === c.id); if (k) k.rel = 'fiancé(e)'; hooks.event('proposal', { c }); return { line: 'They say yes.', da: 0, dt: 0 }; } else { da -= 6; dt -= 4; line += 'Too much, too fast. That rattled them.'; } break;
    case 'wed': if (c.status === 'engaged' && dayIndex() > (c.engagedDay ?? 0) && S.money >= 150) { pay(150, 'Marriage licence — Sterling courthouse'); moveIn(c, true); line += 'The clerk stamps it. You\'re married.'; da += 10; dt += 10; } else if (c.status === 'engaged' && dayIndex() <= (c.engagedDay ?? 0)) line += '“Not today — give it a day, let\'s tell people first.”'; else line += 'You need $150 for the licence.'; break;
    case 'borrow': if (c.trust >= 70 && c.aff >= 50) { earn(200, `Loan from ${c.name}`); c.owed = (c.owed || 0) + 200; dt -= 6; line += '“Pay me back when you can.” $200 in your hand.'; } else { dt -= 4; line += '“I don\'t really know you like that.”'; } break;
    case 'crash': if (c.trust >= 55 && c.aff >= 40 && c.status !== 'married') { S.couch = c.home; if (S.lease !== 'rent' && S.lease !== 'own') S.lease = 'couch'; dt -= 4; line += '“The couch is yours for a bit. Don\'t make it weird.”'; } else { dt -= 2; line += '“I can\'t, sorry.”'; } break;
    case 'lend': if (S.money < 200) { line += 'You don\'t have $200 to spare.'; break; } pay(200, `Lent to ${c.name}`); c.owesYou = (c.owesYou || 0) + 230; c.owesDue = dayIndex() + 4; da += 6; dt += 5; line += '“I\'ll get you $230 back by the end of the week. Swear.”'; break;
    case 'collect': if (!c.owesYou) { line += 'They don\'t owe you anything.'; break; }
      if (dayIndex() < (c.owesDue || 0)) { dt -= 1; line += `“Give me till ${dateOf(c.owesDue * 1440).wname}, like we said.”`; break; }
      { const good = c.trust + c.aff * .5 + (has('Hot-Headed') || S.stats.Strength > 6 ? 15 : 0) + R * 60; if (good > 55) { earn(c.owesYou, `Repaid by ${c.name}`); line += `They pay up — ${fmtMoney(c.owesYou)}, with the interest.`; c.owesYou = 0; dt += 6; }
        else if (good > 25) { const half = Math.round(c.owesYou / 2); earn(half, `Part repayment — ${c.name}`); c.owesYou -= half; c.owesDue = dayIndex() + 3; line += `“Here\'s half. The rest next week.” (${fmtMoney(half)})`; dt -= 2; }
        else { c.owesDue = dayIndex() + 3; dt -= 6; da -= 4; line += '“I don\'t have it. Stop asking.” They won\'t look at you.'; } } break;
    case 'gift': if (S.money < 50) { line += 'You can\'t spare $50 right now.'; break; } pay(50, `Gave ${c.name} $50`); da += 9 + ch; dt += 4; line += c.aff > 40 ? '“You didn\'t have to do that.” They\'re touched.' : 'They look surprised, then grateful.'; break;
    case 'help': if (c.helpDay === dayIndex()) { line += '“I already helped you today.”'; dt -= 2; break; }
      c.helpDay = dayIndex(); if (c.aff >= 55 || c.id === S.partner || c.rel === 'family') { const amt = Math.round(30 + (c.wealth || .3) * 120 * (.5 + R)); earn(amt, `Gift from ${c.name}`); da -= 3; line += `They hand you ${fmtMoney(amt)}. “Don\'t pay me back. Just be okay.”`; }
      else { da -= 3; dt -= 2; line += '“I\'ve got my own bills, sorry.”'; } break;
    case 'repay': if (c.owed && S.money >= c.owed) { pay(c.owed, `Repaid ${c.name}`); line += 'You pay them back. That matters.'; dt += 14; c.owed = 0; } else line += 'You don\'t owe them, or you can\'t cover it yet.'; break;
    case 'apologize': { const r = N.apologize(c, has('Honest'), soc); line += r.line; if (r.ok) dt += 6; else dt -= 1; if (!N.live(N.rec(c.id))) c.grudge = 0; break; }
    case 'makeright': { const cost = N.restitutionCost(c); if (!cost || S.money < cost) { line += 'You can\'t cover it right now.'; break; } const r = N.makeRight(c, hooks.audience ? hooks.audience() : 0); if (!r.refused) { pay(cost, `Restitution to ${c.name}`); dt += 5; da += 3; } line += r.line; break; }
    case 'truce': { const r = N.proposeTruce(c); line += r.line; if (!r.ok) dt -= 2; break; }
    case 'plead': { const r = N.plead(c, has('Honest'), soc); if (!r) { line += 'They look at you, confused.'; break; } line += r.line; if (r.ok) { dt += 10; da += 6; } else dt -= 2; break; }
    case 'insult': da -= 14; dt -= 6; c.grudge = (c.grudge || 0) + 1; line += prof === 'Hothead' || prof === 'Bruiser' ? 'Their jaw sets. That\'s going to be remembered.' : 'They walk off. That\'s going to be remembered.'; if (c.grudge >= 2) makeNemesis(c, 'insults', 1, { say: false }); break;
  }
  if (social) { const k = Math.pow(.45, rep) * Math.max(0, 1 - Math.max(0, tk.n - 3) * .34); if (da > 0) da *= k; if (dt > 0) dt *= k; tk.by[action] = rep + 1; tk.n++;
    if (tk.n > 6) { da -= 2; line += pick([' They check the time. They have somewhere to be.', ' “I should get going.”', ' They\'re looking past you now.']); } }
  c.aff = Math.max(-100, Math.min(100, c.aff + da)); c.trust = Math.max(-100, Math.min(100, c.trust + dt));
  // the conversation is one memory for the day (not one per button), and it never pushes out what matters (an assault, family)
  c.mem = c.mem || []; const mw = social ? 'talked with you' : TALK_MEM[action] || action; const same = c.mem.findLast(m => m.kind === 'talk' && m.day === today && m.what === mw); if (same) { same.n = (same.n || 1) + 1; same.t = S.t; }
  else { c.mem.push({ day: today, t: S.t, what: mw, kind: 'talk' }); while (c.mem.length > 16) { const i = c.mem.findIndex(m => !KEEP_MEM.has(m.kind)); c.mem.splice(i >= 0 ? i : 0, 1); } }
  return { line, da, dt };
}
const pick = a => a[(Math.random() * a.length) | 0];
const SOCIAL_ACTS = new Set(['small', 'ask', 'joke', 'compliment', 'flirt']);
const KEEP_MEM = new Set(['victim', 'care', 'bereaved', 'family', 'witness']);
const TALK_MEM = { movein: 'moved in with you', wed: 'married you', number: 'swapped numbers with you', date: 'you asked them out', propose: 'you proposed', borrow: 'you asked to borrow money', crash: 'you asked to stay', lend: 'you lent them money', collect: 'you came to collect', gift: 'you gave them money', help: 'you asked for help', repay: 'you paid them back', apologize: 'you apologized', makeright: 'you made it right', truce: 'you offered a truce', plead: 'you told them it wasn\'t you', insult: 'you insulted them' };
// Small talk from what is actually around: the weather today, the hour, their work, their block, what they have seen lately,
// and who you are to them. Never the same line twice running with the same person.
function smallTalk(c, tk) { const w = weatherOf(), h = hourOf(), L = M.lots[c.home], lines = [];
  const T = tempC(); lines.push(w.snow > .4 ? `${w.name} again. They\'re over it — “${T}° and it\'s still coming down.”` : T < -3 ? `“${T}°. My car wouldn\'t start this morning.”` : `${w.name} today. “Could be worse. Could be February.”`);
  lines.push(h < 11 ? 'Too early for anything but coffee, they say.' : h < 17 ? '“Long day already.” They rub their eyes.' : h < 22 ? 'They\'re heading home, or meant to be.' : '“What are you doing out this late?” Half a joke.');
  if (c.work >= 0 && M.lots[c.work]) lines.push(`They complain about ${M.lots[c.work].name} — ${c.job === 'nurse' || c.job === 'medic' ? 'short-staffed, double shifts' : 'the hours, the boss, the usual'}.`); else if (c.job === 'between jobs') lines.push('They\'re still looking for work. “Something\'ll come up.”'); else if (c.role === 'student') lines.push('Exams. They don\'t want to talk about exams.');
  if (L) lines.push(`${L.district}: rent\'s up, the El was late, a new place opened on the corner. The usual.`);
  const seen = (c.mem || []).filter(m => m.kind === 'witness').at(-1); if (seen) lines.push(`They\'re still shaken about something they ${seen.what.startsWith('heard') ? 'heard' : 'saw'} the other day.`);
  if ((S.kin || []).some(k => k.id === c.id)) lines.push('Home stuff: who left the heat on, what\'s for dinner, whose turn it is.');
  if (S.jobs && S.jobs.length) lines.push('They ask how work is going for you.');
  const fresh = lines.filter(x => x !== tk.lastLine); const out = pick(fresh.length ? fresh : lines); tk.lastLine = out; return out; }
export function makeNemesis(c, why, sev = 3, o = {}) { const last = S.cases.at(-1); if (!o.traces && last && S.t - (last.t ?? -1e9) < 30) o.traces = [last.id]; const r = N.wrong(c, why, sev, o); if (r && r.line && o.say !== false) hooks.say(c, r.line);
  if (r && r.rec.named && S.masked && o.face !== false) { const cs = S.cases.at(-1); if (cs && cs.named === false && S.t - (cs.t ?? -1e9) < 30) cs.named = true; } // the victim knew you through the mask, and says so
  return r; }

// ---------- Crime: a choice, never forced. Witnesses, cameras, the long game ----------
export function crime(kind, severity, ctx) { // ctx: {district wealth, witnesses:[citizens], night, x, z, where}
  // perception (life.js §37) decides who actually saw: those people are the witnesses, and an officer among them is ctx.cop
  if (hooks.perceive) ctx = { ...ctx, ...hooks.perceive(kind, severity, ctx) };
  const sly = S.traits.includes('Sly') ? .7 : 1, caut = S.traits.includes('Cautious') ? .85 : 1, street = 1 - S.skills['Street Smarts'] * .05;
  let ev = 0; const seen = []; const masked = !!S.masked; let named = !masked || !!ctx.cop && !masked; const desc = N.description();
  for (const w of ctx.witnesses) { const eager = N.eagerWitness(w) || ctx.perceived; const p = eager ? 1 : (ctx.night ? .35 : .65) * sly * caut * street * (masked ? 1.25 : 1); /* a masked figure is the most describable person there — but only by clothes and build */ if (Math.random() < p) { const knows = N.recognises(w); if (knows) named = true; ev += knows ? 1 : .5; seen.push(w); if (knows) { w.trust -= 15; w.aff -= 8; }
      if (w.profile === 'Protector' || w.profile === 'Hothead') { w.grudge = (w.grudge || 0) + 1; if (w.grudge >= 2 || severity >= 3) makeNemesis(w, `what they saw you do (${kind.toLowerCase()})`, 1, { named: knows, say: false, face: false }); } } }
  const camP = ctx.wealth * .8; if (Math.random() < camP) ev += 1.5; if (ctx.cop) ev += 4; // a police officer saw it themselves
  // the same incident against the same person (a second punch, the knockout that follows) is the same case, made worse — not a
  // new file. A different victim in the same scene (an officer stepping in, a bystander) is a separate charge with its own case.
  const prior0 = ctx.inc != null && hooks.caseOf ? hooks.caseOf(ctx.inc) : null; const prior = prior0 && (prior0.victim === undefined || (prior0.victim ?? null) === (ctx.victim ?? null)) ? prior0 : null;
  if (prior && !prior.closed) { addEvidence(prior, ev, 'crime:' + kind); prior.named = prior.named || named; if (severity > prior.sev) { prior.sev = severity; prior.kind = kind; } prior.counts = (prior.counts || 1) + 1; prior.t = S.t;
    if (ctx.cop) hooks.copSaw(prior, ctx.cop); return { inc: ctx.inc, ev, seen: seen.length + (ctx.cop ? 1 : 0), id: prior.id, cop: !!ctx.cop, named, merged: true }; }
  const c = { id: S.cases.length + 1, kind, sev: severity, victim: ctx.victim ?? null, day: dayIndex(), where: ctx.where, district: ctx.district, closed: false, named, desc: desc.key, descText: desc.text, t: S.t, x: ctx.x, z: ctx.z };
  addEvidence(c, ev, 'crime:' + kind); S.cases.push(c); S.notoriety = Math.min(100, S.notoriety + severity * (ev > 0 ? 2 : .5)); addXp('Street Smarts', 3 + severity);
  if (ev >= 1) hooks.feed({ who: 'The Wire', text: `${kind} reported at ${ctx.where}, ${ctx.district}. ${!named ? `Police are looking for ${desc.text}. ` : ''}${ctx.cop ? 'An officer on patrol witnessed it.' : seen.length ? seen.length + ' witness' + (seen.length > 1 ? 'es' : '') + ' gave statements.' : 'Police are reviewing footage.'}`, news: true });
  if (ctx.inc != null && hooks.linkCase) hooks.linkCase(ctx.inc, c.id);
  if (ctx.cop) hooks.copSaw(c, ctx.cop);
  return { inc: ctx.inc, ev, seen: seen.length + (ctx.cop ? 1 : 0), id: c.id, cop: !!ctx.cop, named };
}
// Phase 4.1B (DEC-006, VITA-BUG-0101): the ONLY writer of a case's evidence (`ev`). Every source names itself; the case keeps
// a short ledger of where its evidence came from (last 12 entries; a repeat of the same source merges into the last entry so
// daily investigation or decay cannot flush the record). Additive field: old saves without a ledger work unchanged.
export const LEDGER_MAX = 12;
export function addEvidence(cs, n, src) { if (!cs) return 0; cs.ev = (cs.ev ?? 0) + n;
  if (n) { const L = cs.ledger || (cs.ledger = []), last = L[L.length - 1];
    const t = S ? S.t : 0; const r = v => Math.round(v * 1000) / 1000; // ledger amounts rounded for the save (ev itself keeps full precision)
    if (last && last.src === src) { last.n = r(last.n + n); last.t = t; } else { L.push({ t, n: r(n), src: src || 'unknown' }); if (L.length > LEDGER_MAX) L.splice(0, L.length - LEDGER_MAX); } }
  return cs.ev; }
function investigate() { // no automatic police: cases are built over days
  for (const c of S.cases) { if (c.closed) continue; if (c.slow) { if (c.ev >= 6 + c.sev) S.waitingArrest = c.id; continue; } /* the conspiracy file only grows from what happens */ if (c.ev <= 0) { if (dayIndex() - c.day > 3) c.closed = true; continue; } const M2 = M.ZONES[Object.keys(M.ZONES).find(k => M.ZONES[k].name === c.district)]?.wealth ?? .4; addEvidence(c, Math.random() * (.35 + M2 * .6) * (c.sev >= 3 ? 1.4 : 1) * (c.named === false ? .5 : 1), 'investigation');
    if (c.named === false) { if (Math.random() < .025 * c.sev + (S.cases.filter(o => !o.closed && o.named === false && o.desc === c.desc).length - 1) * .02) N.identify(c.desc); if (c.named === false) { if (dayIndex() - c.day > 45) c.closed = true; continue; } }
    if (c.ev >= 6 + c.sev) { S.waitingArrest = c.id; } if (dayIndex() - c.day > 30 && c.ev < 4) c.closed = true; } }
export function sentence(c) { const prior = S.record.length; const days = Math.round({ 1: 0, 2: 3, 3: 14, 4: 45, 5: 365 }[Math.min(5, c.sev)] * (1 + prior * .5)); const fine = c.sev === 1 ? 350 * (1 + prior * .5) : 0; return { days, fine }; }

// ---------- Story progression: the town writes it ----------
function storyProgression(day) {
  const R = rng(hash2(day, 31337)); const alive = citizens.filter(c => c.alive);
  for (let k = 0; k < 3; k++) { const c = alive[(R() * alive.length) | 0]; const r = R();
    if (r < .25 && c.status === 'single') { const o = alive[(R() * alive.length) | 0]; if (o !== c && o.status === 'single' && Math.abs(o.age - c.age) < 10 && c.id !== S.partner && o.id !== S.partner) { c.status = o.status = 'dating'; c.partner = o.id; o.partner = c.id; hooks.feed({ who: c.name, text: `Soft launch 👀 me & ${o.name.split(' ')[0]}`, cid: c.id }); } }
    else if (r < .4 && c.status !== 'single' && c.partner >= 0 && c.id !== S.partner) { const o = citizens[c.partner]; if (o.id !== S.partner) { c.status = o.status = 'single'; c.partner = o.partner = -1; hooks.feed({ who: c.name, text: 'new year new me. that\'s all i\'ll say', cid: c.id }); } }
    else if (r < .55) { const works = M.lots.filter(L => L.kind === 'biz' && Math.abs(L.r - M.lots[c.home].r) < 6); const w = works[(R() * works.length) | 0]; if (w) { c.work = w.id; c.job = 'staff'; N.onLifeRole(c); hooks.feed({ who: c.name, text: `First week at ${w.name}. pray for me`, cid: c.id }); } }
    else if (r < .6 && c.age > 78 && c.id !== S.partner) { c.alive = false; N.onDeath(c); hooks.feed({ who: 'The Wire', text: `${c.name}, ${c.age}, of ${M.lots[c.home].district}, has died. A service will be held at the end of the week.`, news: true }); if (S.contacts.includes(c.id)) hooks.notify(`${c.name} has died.`, 'bad'); }
    else { const L = M.lots[c.home]; const lines = [`${L.district} at night hits different`, `the El was 20 min late AGAIN`, `who's at ${M.lots.filter(x => x.kind === 'biz')[(R() * 600) | 0].name} tonight`, `snow day. not leaving the house`, `rent went up again in ${L.district}. love that for us`, `${c.job === 'between jobs' ? 'interview tomorrow, wish me luck' : 'double shift. send coffee'}`]; hooks.feed({ who: c.name, text: lines[(R() * lines.length) | 0], cid: c.id }); } }
  // NPC agency: contacts reach out
  for (const id of S.contacts) { const c = citizens[id]; if (!c.alive) continue; if (c.aff > 40 && Math.random() < .12) { const venues = M.lots.filter(L => (L.type === 'bar' || L.type === 'diner' || L.type === 'cafe') && Math.abs(L.r - M.lots[c.home].r) + Math.abs(L.c - M.lots[c.home].c) < 5); const v = venues[(Math.random() * venues.length) | 0]; if (v) S.invites.push({ cid: id, lot: v.id, day: dayIndex(), hour: 18 + (Math.random() * 3 | 0) }), hooks.notify(`${c.name}: “${pick(['Food at', 'Drinks at', 'Come through to'])} ${v.name} tonight at ${S.invites.at(-1).hour - 12}?”`); }
    if (c.datingYou && c.aff < 20 && c.trust < 20) { c.datingYou = false; c.status = 'single'; hooks.notify(`${c.name} ended things with you.`, 'bad'); } }
  // nemesis activity lives in nemesis.js (dayTick); here the town sometimes blames you for something you didn't do
  N.maybeWrongful(day, R);
}

// ---------- Save ----------
// serialize: the whole game as one record (the in-memory state; export uses it too, so an export never depends on storage)
// numbers that went NaN/Infinity somewhere would make every save fail validation: repair them (0, needs 50) and record it
function repairNumbers() { let n = 0; const seen = new Set();
  const walk = (o, needs) => { if (!o || typeof o !== 'object' || seen.has(o)) return; seen.add(o);
    for (const k of Object.keys(o)) { const v = o[k]; if (typeof v === 'number') { if (!isFinite(v)) { o[k] = needs ? 50 : 0; n++; } } else if (v && typeof v === 'object') walk(v, o === S && k === 'needs'); } };
  walk(S, false);
  if (n) { S.repairs = (S.repairs || 0) + n; console.warn('[VITA save] repaired ' + n + ' non-finite number(s) before saving'); } }
export function serialize() { if (typeof S.lifeId !== 'string') S.lifeId = SV.newId(); repairNumbers();
  const cit = citizens.filter(c => c.met || c.status !== 'single' || !c.alive || c.grudge || c.touched).map(c => ({ id: c.id, touched: c.touched, health: c.health, inv: c.inv, down: c.down, duty: c.duty, deadDay: c.deadDay, hurt: c.hurt, hurtT: c.hurtT, hurtN: c.hurtN, injured: c.injured, shot: c.shot, aff: c.aff, trust: c.trust, met: c.met, num: c.num, mem: c.mem, status: c.status, partner: c.partner, alive: c.alive, grudge: c.grudge, home: c.home, work: c.work, job: c.job, spark: c.spark, datingYou: c.datingYou, owed: c.owed, owesYou: c.owesYou, owesDue: c.owesDue, helpDay: c.helpDay, rel: c.rel, knowTraits: c.knowTraits, knowsFame: c.knowsFame, age: c.age, jailed: c.jailed, role: c.role, name: c.name, kin: c.kin, kinRel: c.kinRel, talkLog: c.talkLog, engagedDay: c.engagedDay, shift: c.hiredAt != null ? c.shift : undefined, hiredAt: c.hiredAt }));
  return JSON.stringify({ schema: SV.SCHEMA, savedAt: Date.now(), S, cit, stolen: parked.filter(p => p.stolen).map(p => p.id), gangs: affiliations() }); }
// save: commit through saves.js. Returns true/false; lastSaveResult = { ok, code, why } says exactly what happened.
export function save() { let r; try { r = SV.writeMain(serialize(), checkWrite, { name: S.name, gameT: S.t, lifeId: S.lifeId }); } catch (e) { r = { ok: false, code: 'broken', why: String(e && e.message || e) }; try { SV.noteError(r.why, r.code); } catch (e2) {} }
  lastSaveResult = r; if (r.ok) { saveWarned = false; lastSaveError = null; return true; }
  // a failed write (storage full, private mode, blocked, another window) is never silent: the player is told once, and the pause menu shows the reason
  lastSaveError = r.why;
  if (!saveWarned) { saveWarned = true; try { hooks.notify && hooks.notify("Couldn't save: " + lastSaveError + ". Progress since the last save won't be kept until it can save again (pause menu → Export keeps a copy).", 'warn'); } catch (e2) {} } return false; }
export let lastSaveError = null, lastSaveResult = null;
const checkWrite = raw => checkSave(raw, true);
let saveWarned = false;
// Loading never deletes or rewrites a save. A save that can't be read is copied aside (verified, saves.js keepUnreadable) and
// the newest good automatic save is offered instead; lastLoadError says what went wrong in words for the player, and
// lastLoadResult = { ok, code, why, key, hash, rev } (codes: none, recovered, unrecoverable, corrupt, newer-schema, migration,
// unavailable, denied, apply). A save made by a newer version of VITA is never loaded, migrated or overwritten.
export let lastLoadError = null, lastLoadResult = null;
const SAVE_KEY = SV.MAIN;

// Structural validation of everything the load path reads (applySave, migrate, gangs restoreAffiliations, coherence migrate,
// householdMigrate, and game.js beginPlay: N.migrate, GN.bind, ST.begin, migrateLots, the spawn point, the car, the rooms).
// Present fields must have the type the game uses; unknown extra fields are allowed (a later build may add some). Required:
// the fields every save since the first build has had. partial (the write path only): just name, look and t must be present,
// as before Phase 4.1A, so a test harness with a reduced state can still save; types are checked the same. Never mutates d.
// -> { ok, d, code: 'empty'|'json'|'structure'|'newer-schema', why, errors: [up to 10 paths] }
const TY = { s: v => typeof v === 'string', n: v => typeof v === 'number' && isFinite(v), i: v => Number.isInteger(v), b: v => typeof v === 'boolean', a: v => Array.isArray(v), o: v => v !== null && typeof v === 'object' && !Array.isArray(v) };
const TYW = { s: 'text', n: 'a number', i: 'a whole number', b: 'true/false', a: 'a list', o: 'a record' };
// field → allowed types ('_' = may be null). S fields not listed are not used at load and may be anything.
const S_REQ = { name: 's', look: 'o', t: 'n', money: 'n', needs: 'o', stats: 'o', skills: 'o', jobs: 'a', traits: 'a', contacts: 'a' };
const S_OPT = { v: 'n', age: 'n', want: 's_', circumstance: 's_', livelihood: 's_', household: 's_', debt: 'n', debts: 'a', home: 'i', lease: 's_', rentDay: 'n', lateDays: 'n', couch: 'i_', couchNights: 'n',
  statTrained: 'o', skillXp: 'o', skillPeak: 'o', skillUsed: 'o', fame: 'n', notoriety: 'n', followers: 'n', handle: 's_', posts: 'a', feed: 'a', ledger: 'a', partner: 'i_', cases: 'a', record: 'a', nemeses: 'a', grudges: 'o',
  masked: 'bn', injury: 'n', ill: 'n', intox: 'n', groceries: 'n', coat: 'bn', car: 'o_', pos: 'o_', inside: 'i_', bills: 'a', banned: 'a', lastDay: 'n', gps: 'o_', worked: 'o', invites: 'a', waitingArrest: 'bn_', born: 'n', misc: 'o',
  kin: 'a', house: 'o_', life: 'o_', items: 'a', mail: 'a', guns: 'a', ammo: 'o', lic: 'o', gunSel: 'i_', edu: 'o_', emp: 'o_', tut: 'o_', wants: 'a', statLog: 'a', castings: 'a', bookings: 'a', ent: 'o', hot: 'o_', warrant: 'o_', lotPins: 'o', mapv: 'n', biz: 'a', migrated: 'a', lifeId: 's' };
const CIT = { touched: 'bn_', health: 'o_', inv: 'a_', down: 'o_', duty: 'o_', deadDay: 'n_', hurt: 'n_', hurtT: 'n_', hurtN: 'n_', injured: 'bn_', shot: 'n_', aff: 'n_', trust: 'n_', met: 'bn_', num: 'bn_', mem: 'a_', status: 's_', partner: 'i_', alive: 'bn_', grudge: 'n_',
  home: 'i_', work: 'i_', job: 's_', spark: 'n_', datingYou: 'bn_', owed: 'n_', owesYou: 'n_', owesDue: 'n_', helpDay: 'n_', rel: 's_', knowTraits: 'n_', knowsFame: 'bn_', age: 'n_', jailed: 'bn_', role: 's_', name: 's_', kin: 'a_', kinRel: 's_', talkLog: 'o_', engagedDay: 'n_', shift: 'n_', hiredAt: 'i_' };
const OBJ_LISTS = ['jobs', 'debts', 'cases', 'record', 'ledger', 'feed', 'bills', 'invites', 'castings', 'bookings', 'mail', 'items', 'guns', 'biz', 'kin'];
export function checkSave(raw, partial) {
  if (raw == null || raw === '') return { ok: false, code: 'empty', why: 'empty', errors: [] }; let d;
  try { d = JSON.parse(raw); } catch (e) { return { ok: false, code: 'json', why: 'the save file is damaged (not readable JSON)', errors: [] }; }
  const errs = [], bad = (path, want) => { if (errs.length < 10) errs.push(path + ' must be ' + want); };
  const is = (v, spec) => (v === null && spec.includes('_')) || [...spec].some(c => c !== '_' && TY[c](v));
  const field = (o, k, spec, path) => { if (o[k] !== undefined && !is(o[k], spec)) bad(path + k, spec.replace('_', '').split('').map(c => TYW[c]).join(' or ') + (spec.includes('_') ? ' (or empty)' : '')); };
  if (!TY.o(d)) return { ok: false, code: 'structure', why: 'the save has no character in it', errors: ['the save must be a record'] };
  field(d, 'schema', 'i', ''); if (Number.isInteger(d.schema) && d.schema > SV.SCHEMA) return { ok: false, code: 'newer-schema', d, why: 'it was made by a newer version of VITA (save format ' + d.schema + '; this version reads up to ' + SV.SCHEMA + ')', errors: [] };
  const S = d.S; if (!TY.o(S)) return { ok: false, code: 'structure', why: 'the save has no character in it', errors: ['S must be a record'] };
  field(d, 'savedAt', 'n_', ''); field(d, 'rev', 'i', ''); if (Number.isInteger(d.rev) && (d.rev < 0 || d.rev > SV.REV_MAX)) bad('rev', 'between 0 and 1e9'); field(d, 'sid', 's', ''); field(d, 'ep', 'i', ''); field(d, 'cit', 'a_', ''); field(d, 'stolen', 'a_', ''); field(d, 'gangs', 'a_', '');
  if (Number.isInteger(d.schema) && d.schema < 2) bad('schema', 'at least 2');
  for (const k in S_REQ) { if (S[k] === undefined) { if (!partial || k === 'name' || k === 'look' || k === 't') bad('S.' + k, 'present'); } else field(S, k, S_REQ[k], 'S.'); }
  for (const k in S_OPT) field(S, k, S_OPT[k], 'S.');
  const nC = citizens.length, nL = M.lots.length, cid = v => Number.isInteger(v) && v >= 0 && (!nC || v < nC), lot = v => Number.isInteger(v) && (v < 0 || !nL || v < nL);
  const eachNum = (o, path, nul) => { if (TY.o(o)) for (const k in o) if (!(TY.n(o[k]) || (nul && o[k] == null))) bad(path + '.' + k, 'a number'); };
  for (const k of ['needs', 'stats', 'skills', 'skillXp']) eachNum(S[k], 'S.' + k); for (const k of ['skillPeak', 'statTrained', 'skillUsed']) eachNum(S[k], 'S.' + k, true);
  for (const k of OBJ_LISTS) if (TY.a(S[k])) S[k].forEach((x, i) => { if (!TY.o(x)) bad(`S.${k}[${i}]`, 'a record'); });
  if (TY.o(S.look)) { field(S.look, 'build', 'n', 'S.look.'); field(S.look, 'height', 'n', 'S.look.'); }
  if (TY.a(S.traits)) S.traits.forEach((x, i) => { if (!TY.s(x)) bad(`S.traits[${i}]`, 'text'); });
  if (TY.a(S.contacts)) S.contacts.forEach((x, i) => { if (!cid(x)) bad(`S.contacts[${i}]`, 'a person in this city'); });
  if (TY.a(S.nemeses)) S.nemeses.forEach((x, i) => { if (!Number.isInteger(x)) bad(`S.nemeses[${i}]`, 'a whole number'); });
  if (TY.a(S.kin)) S.kin.forEach((x, i) => { if (TY.o(x) && !cid(x.id)) bad(`S.kin[${i}].id`, 'a person in this city'); });
  if (Number.isInteger(S.partner) && S.partner >= 0 && !cid(S.partner)) bad('S.partner', 'a person in this city');
  for (const k of ['home', 'couch', 'inside']) if (Number.isInteger(S[k]) && !lot(S[k])) bad('S.' + k, 'a place in this city');
  if (TY.o(S.pos)) { field(S.pos, 'x', 'n', 'S.pos.'); field(S.pos, 'z', 'n', 'S.pos.'); if (S.pos.x === undefined || S.pos.z === undefined) bad('S.pos', 'a point (x, z)'); }
  if (TY.o(S.house)) { field(S.house, 'members', 'a', 'S.house.'); field(S.house, 'lot', 'i_', 'S.house.'); if (TY.a(S.house.members)) S.house.members.forEach((x, i) => { if (!cid(x)) bad(`S.house.members[${i}]`, 'a person in this city'); }); }
  if (TY.a(S.jobs)) S.jobs.forEach((j, i) => { if (TY.o(j)) { field(j, 'off', 'a', `S.jobs[${i}].`); field(j, 'venue', 'i_', `S.jobs[${i}].`); field(j, 'start', 'n', `S.jobs[${i}].`); field(j, 'level', 'n', `S.jobs[${i}].`); field(j, 'id', 's', `S.jobs[${i}].`); } });
  if (TY.a(S.biz)) S.biz.forEach((b, i) => { if (TY.o(b) && !(Number.isInteger(b.lot) && lot(b.lot) && b.lot >= 0)) bad(`S.biz[${i}].lot`, 'a place in this city'); });
  if (TY.o(S.lotPins)) for (const k in S.lotPins) if (!TY.o(S.lotPins[k])) bad('S.lotPins.' + k, 'a record');
  if (TY.o(S.grudges)) for (const k in S.grudges) { const r = S.grudges[k]; if (!TY.o(r)) { bad('S.grudges.' + k, 'a record'); continue; } field(r, 'inc', 'a', `S.grudges.${k}.`); field(r, 'why', 'a', `S.grudges.${k}.`); field(r, 'allies', 'a', `S.grudges.${k}.`); field(r, 'hits', 'o', `S.grudges.${k}.`); }
  // S.life (life.js): the lists Life.update walks every frame are checked element by element (VITA-BUG-0139: pend [null]
  // passed and then threw on every frame). Only types of what is present; fields a record lacks are not required.
  if (TY.o(S.life)) { const L = S.life; for (const k of ['inc', 'pend', 'active', 'log']) field(L, k, 'a', 'S.life.'); field(L, 'units', 'a_', 'S.life.'); field(L, 'props', 'o', 'S.life.');
    field(L, 'nextInc', 'n', 'S.life.'); field(L, 'nextItem', 'n', 'S.life.'); field(L, 'lastT', 'n_', 'S.life.');
    if (TY.a(L.units)) L.units.forEach((u, i) => { if (!TY.o(u)) return bad(`S.life.units[${i}]`, 'a record'); for (const [k, t] of [['id', 's'], ['kind', 's'], ['state', 's'], ['crew', 'a'], ['x', 'n'], ['z', 'n'], ['home', 'i']]) field(u, k, t, `S.life.units[${i}].`); });
    if (TY.a(L.inc)) L.inc.forEach((u, i) => { if (!TY.o(u)) return bad(`S.life.inc[${i}]`, 'a record'); for (const k of ['types', 'victims', 'dead', 'witnesses', 'reports', 'police', 'ems', 'evidence']) field(u, k, 'a', `S.life.inc[${i}].`);
      for (const [k, t] of [['id', 'n'], ['x', 'n'], ['z', 'n'], ['t', 'n'], ['type', 's'], ['status', 's']]) field(u, k, t, `S.life.inc[${i}].`); });
    if (TY.a(L.pend)) L.pend.forEach((p, i) => { if (!TY.o(p)) return bad(`S.life.pend[${i}]`, 'a record'); field(p, 'at', 'n', `S.life.pend[${i}].`); field(p, 'what', 's', `S.life.pend[${i}].`); });
    if (TY.a(L.active)) L.active.forEach((x, i) => { if (!Number.isInteger(x)) bad(`S.life.active[${i}]`, 'a whole number'); });
    if (TY.a(L.log)) L.log.forEach((x, i) => { if (!TY.s(x)) bad(`S.life.log[${i}]`, 'text'); });
    if (TY.o(L.props)) for (const k in L.props) if (!TY.o(L.props[k])) bad('S.life.props.' + k, 'a record'); }
  if (TY.o(S.edu)) { field(S.edu, 'courses', 'o', 'S.edu.'); field(S.edu, 'certs', 'a', 'S.edu.'); }
  if (TY.o(S.emp)) { field(S.emp, 'stashes', 'a', 'S.emp.'); field(S.emp, 'crew', 'a', 'S.emp.'); }
  if (TY.o(S.tut)) field(S.tut, 'step', 'n', 'S.tut.');
  if (TY.o(S.car)) { field(S.car, 'x', 'n_', 'S.car.'); field(S.car, 'z', 'n_', 'S.car.'); field(S.car, 'rot', 'n_', 'S.car.'); if (S.car.spec == null) bad('S.car.spec', 'present'); }
  if (TY.a(d.cit)) d.cit.forEach((c, i) => { if (!TY.o(c)) return bad(`cit[${i}]`, 'a record'); if (!(Number.isInteger(c.id) && c.id >= 0)) bad(`cit[${i}].id`, 'a whole number');
    if (Object.prototype.hasOwnProperty.call(c, '__proto__')) bad(`cit[${i}]`, 'free of the field "__proto__"');
    for (const k in CIT) field(c, k, CIT[k], `cit[${i}].`); if (TY.a(c.kin)) c.kin.forEach((q, j) => { if (!TY.o(q) || !Number.isInteger(q.id)) bad(`cit[${i}].kin[${j}]`, 'a record with a person'); }); });
  if (TY.a(d.stolen)) d.stolen.forEach((x, i) => { if (!(Number.isInteger(x) && x >= 0)) bad(`stolen[${i}]`, 'a whole number'); });
  if (TY.a(d.gangs)) d.gangs.forEach((x, i) => { if (!TY.a(x) || !Number.isInteger(x[0])) bad(`gangs[${i}]`, 'a list starting with a person'); });
  if (errs.length) return { ok: false, code: 'structure', why: 'the save is incomplete or damaged (' + errs[0] + (errs.length > 1 ? ', and ' + (errs.length - 1) + ' more' : '') + ')', errors: errs };
  return { ok: true, d, code: 'none', errors: [] };
}
// Phase 3 save migration: the saved fields go back on as before; then only people whose saved file breaks a coherence rule
// get the one conflicting field corrected (coherence.js migrate). The list of changes is kept in S.migrated for the record.
export let lastMigration = [];
function applySave(d) { let skipped = 0; const gen = new Map(), ids = [];
  // affiliations first (a save from before Phase 4 has none: the generated membership stands, and is saved from now on)
  if (d.gangs) { try { const r = restoreAffiliations(d.gangs); if (r.changed && d.S) (d.S.migrated ||= []).push({ v: 'affiliations', t: d.S.t, changed: r.changed }); } catch (e) { console.warn('[VITA save] affiliations skipped: ' + e.message); } }
  for (const c of d.cit || []) { if (!c || !citizens[c.id]) { skipped++; continue; } const g = citizens[c.id]; gen.set(c.id, { job: g.job, role: g.role, work: g.work }); ids.push(c.id); Object.assign(g, c); }
  try { lastMigration = CO.migrate(citizens, ids, gen, { restoreLook: lastCoherence?.restoreLook }); if (lastMigration.length && d.S) { d.S.migrated = (d.S.migrated || []).concat({ v: 'phase3', t: d.S.t, changes: lastMigration.slice(0, 60) }); console.info('[VITA save] coherence migration: ' + lastMigration.length + ' file(s) corrected'); } } catch (e) { console.warn('[VITA save] migration skipped: ' + e.message); }
  try { householdMigrate(d.S); } catch (e) { console.warn('[VITA save] household record skipped: ' + e.message); }
  for (const id of d.stolen || []) if (parked[id]) parked[id].stolen = true; if (skipped) console.warn('[VITA save] ' + skipped + ' saved people no longer exist in this city build; kept the rest'); return d.S; }
const NEWER = 'This save was made by a newer version of VITA, so this version can\'t load it. It has not been loaded and has not been changed. Other saves are under Load game.';
// load(): Continue (saves.js pickContinue chooses the record). load(key): one stored record (Load game, the import trial).
export function load(key) { lastLoadError = null; lastLoadResult = null;
  const out = (code, why, x) => { lastLoadError = why; lastLoadResult = { ok: false, code, why, ...x }; return null; };
  const st = SV.storage(); if (!st.ok && !SV.any()) return out(st.code, st.code === 'denied' || st.code === 'unavailable' ? 'This browser is blocking storage, so the save can\'t be read (' + st.why + ').' : 'The browser\'s storage isn\'t working, so the save can\'t be read (' + st.why + ').');
  if (key) { const raw = SV.read(key), r = checkSave(raw); if (!r.ok) return out(r.code === 'newer-schema' ? 'newer-schema' : 'corrupt', r.code === 'newer-schema' ? NEWER : 'That save couldn\'t be read (' + r.why + ').', { key, errors: r.errors });
    return finish(key, raw, r.d, null, 'none', SV.isStagedKey(key)); }
  const raw = SV.read(SAVE_KEY), r = raw != null ? checkSave(raw) : null;
  if (r && r.code === 'newer-schema') return out('newer-schema', NEWER, { key: SAVE_KEY });
  const p = SV.pickContinue(checkSave); // the most recent committed automatic save (main, backup, rolling generations)
  if (raw != null && !r.ok) { const k = SV.keepUnreadable(raw), kept = k.ok ? 'The unreadable copy was kept (Load game → Recovery).' : 'The unreadable copy could not be set aside (' + k.why + '); it stays where it is, and the game will not save over it.';
    if (!p) return out('unrecoverable', 'Your save couldn\'t be read (' + r.why + '). ' + kept, { key: SAVE_KEY, kept: k.ok });
    return finish(p.key, p.raw, p.r.d, 'Your latest save couldn\'t be read (' + r.why + '), so the newest backup was loaded. ' + kept, 'recovered'); }
  if (!p) return out(raw == null ? 'none' : 'unrecoverable', raw == null ? null : 'The latest save failed to start earlier in this session and there is no other backup to load.');
  if (p.key !== SAVE_KEY) { let note = 'The current save was missing, so the newest backup was loaded.'; const jr = p.key.startsWith(SV.WJ); // R1: a write journal (another window took over)
    let protect = null;
    if (raw != null && SV.skips().includes(SV.hash(raw))) { const k = SV.keepUnreadable(raw); if (!k.ok) protect = 'failed'; note = 'Your latest save failed to start, so the newest backup was loaded. ' + (k.ok ? 'The save that failed was kept (Load game → Recovery).' : 'The save that failed could not be copied aside (' + k.why + '), so the game will not save over it until there is room (Load game → delete an old copy), or export this game.'); }
    else if (raw != null) { const k = SV.archive(checkSave, raw, SV.lifeOf(p.raw)); if (!k.ok) protect = 'valid'; note = (jr ? 'A window that took over this life saved more recently than the current save shows (the window it took over from wrote late), so that save was loaded. ' : 'A backup was more recent than the current save (it may have been written by another version of VITA), so the backup was loaded. ') + (k.ok ? 'The other save was kept under Earlier lives.' : 'The other save could not be kept aside (' + k.why + '), so the game will not save over it until there is room (Load game → delete an old copy).'); }
    return finish(p.key, p.raw, p.r.d, note, 'recovered', false, protect); }
  return finish(p.key, p.raw, p.r.d, null, 'none'); }
function finish(key, raw, d, note, code, trial, protect) { const v = d.schema || 2, h = SV.hash(raw), rev = Number.isInteger(d.rev) ? d.rev : 0;
  try { migrate(d); } catch (e) { lastLoadError = 'That save couldn\'t be brought up to date (' + String(e && e.message || e).slice(0, 100) + '). Nothing was changed.'; lastLoadResult = { ok: false, code: 'migration', why: lastLoadError, key, hash: h }; return null; }
  lastLoadResult = { ok: false, code: 'apply', why: 'the save failed while it was being applied', key, hash: h, rev }; // replaced below when applying succeeds
  const s = applySave(d);
  if (v < SV.SCHEMA && !trial) SV.notePremig(raw, v, d.savedAt); // the record as it was is kept before the first commit replaces it
  SV.adopt({ key, raw, rev, trial: !!trial, protect });
  lastLoadError = note; lastLoadResult = { ok: true, code, why: note, key, hash: h, rev }; return s; }
export function hasSave() { return SV.any(); }
// save schema: 2 = every save before Phase 4 (no schema field); 3 = Phase 4 (savedAt, schema). Migrations only add what is missing.
// A newer save is never migrated (it is refused before this point; the check here is a second guard).
function migrate(d) { const v = d.schema || 2; if (v > SV.SCHEMA) throw new Error('save format ' + v + ' is newer than this version');
  if (v < 3) { d.S.misc = d.S.misc || {}; (d.S.migrated ||= []).push({ v: 'schema2to3', t: d.S.t }); }
  if (typeof d.S.lifeId !== 'string') d.S.lifeId = SV.legacyLifeId(d.S); // VITA-BUG-0156: deterministic, the fingerprint saves.js lifeOf groups by
  d.schema = SV.SCHEMA; return d; }
