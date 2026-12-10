// The Nemesis System (design doc §23, AAA elevation Dec 5 2026) + Identity and Concealment (§15).
// A nemesis is made, not assigned. A grudge is a RECORD of incidents between two people, not a mood value; the holder
// acts on what they BELIEVE (perceived culprit), which can differ from what happened (actual culprit).
// Two axes: STATE over time (simmer · cold · active · vendetta · resolved) and the LADDER of behaviour inside it
// (1 friction · 2 indirect sabotage · 3 direct confrontation · 4 scorched earth). What a holder can do is read off
// their current life (institutional · street · social), never off heat alone. Nothing here is shown in a menu: the
// player reads grudges through the world — body language, people telling them, and paperwork with initials on it.
// Thin by design: reads people/cases/look through the calls below, writes only S.grudges and the player's mail.
// Event-driven: wronging, encounter, entering a district, an application, a life change, an anniversary, the day tick
// over this small set of records. The Director caps how many are awake.
import { S, hooks, dayIndex, addEvidence } from './sim.js';
import { citizens } from './people.js';
import * as M from './map.js';

// ---------- The Director: concurrency caps (per target: the player) ----------
export const ACTIVE_TARGET = 3, ACTIVE_HARD = 5, VEND_TARGET = 1, VEND_HARD = 2, ESC_COOLDOWN = 4;

// ---------- Temperament, read off the file (§34: no new meters, nobody sees the dials) ----------
const HEAT0 = { Hothead: .9, Bruiser: .8, Wildcard: .7, Protector: .5, Talker: .4, Schemer: .35, Stoic: .3, Bolter: .3, Avoider: .1, Peacemaker: .1 };
const PRIDE0 = { Hothead: .7, Bruiser: .7, Protector: .6, Schemer: .6, Talker: .5, Stoic: .55, Wildcard: .5, Bolter: .3, Avoider: .3, Peacemaker: .2 };
const has = (c, t) => c.traits.includes(t);
export function dials(c) { const p = c.profile;
  const heat = Math.max(0, Math.min(1, (HEAT0[p] ?? .4) + (has(c, 'Hot-Headed') ? .2 : 0) - (has(c, 'Patient') ? .2 : 0)));
  const pride = Math.max(0, Math.min(1, (PRIDE0[p] ?? .5) + (has(c, 'Stubborn') ? .2 : 0) + (has(c, 'Ambitious') ? .1 : 0)));
  const conscience = Math.max(0, Math.min(1, .45 + (has(c, 'Honest') ? .3 : 0) + (has(c, 'Loyal') ? .1 : 0) + (has(c, 'Generous') ? .1 : 0) - (has(c, 'Sly') ? .25 : 0) - (has(c, 'Rebellious') ? .15 : 0) + (p === 'Peacemaker' ? .2 : 0)));
  const skeptic = Math.max(0, Math.min(1, .4 + (has(c, 'Stubborn') ? .2 : 0) + (has(c, 'Cautious') ? .2 : 0) + (has(c, 'Sly') ? .1 : 0) - (has(c, 'Generous') || has(c, 'Loyal') ? .15 : 0) - (has(c, 'Honest') ? .1 : 0)));
  const rough = (p === 'Bruiser' || p === 'Hothead' || p === 'Wildcard') && (has(c, 'Hot-Headed') || has(c, 'Rebellious') || has(c, 'Sly'));
  // NERVE (§34): how much pressure they can stand before they fold, run, or break
  const nerve = Math.max(0, Math.min(1, (NERVE0[p] ?? .45) + (has(c, 'Stubborn') ? .15 : 0) - (has(c, 'Cautious') ? .12 : 0) + (has(c, 'Athletic') ? .05 : 0) + (c.job === 'officer' ? .25 : 0) + (c.gang ? .15 : 0) - (c.age >= 70 ? .1 : 0)));
  return { heat, nerve, pride, conscience, skeptic, rough }; }
const NERVE0 = { Stoic: .8, Bruiser: .8, Protector: .65, Hothead: .55, Wildcard: .5, Schemer: .5, Talker: .45, Peacemaker: .35, Avoider: .22, Bolter: .15 };

// ---------- Archetype: what their life gives them right now (re-read every time) ----------
const DESK_JOBS = ['officer', 'clerk', 'caseworker', 'instructor', 'guard', 'nurse', 'analyst', 'salesperson', 'pawnbroker'];
export function archetype(c) { const w = c.work >= 0 ? M.lots[c.work] : null, home = M.lots[c.home]; const zw = M.ZONES[home?.zone]?.wealth ?? .4;
  if (c.job === 'officer' || w && (w.type === 'courthouse' || w.type === 'precinct' || w.type === 'office' || w.type === 'college' || w.type === 'shelter')) return 'institutional';
  if (w && DESK_JOBS.includes(c.job)) return 'institutional';
  if (zw < .35 || !w && (c.profile === 'Bruiser' || c.profile === 'Wildcard')) return 'street';
  return 'social'; }

// ---------- Records ----------
// rec = { id, state, tier, inc: [{ type, sev, day, t, perceived, actual, traces: [caseIds] }], since, last, esc, named, desc, descText,
//         wrongful, truce, queued, inherited, injured, allies: [], hits: {}, proof }
// perceived: 'player' | 'desc:<key>' ; actual: 'player' | 'other'
export function rec(id) { return (S.grudges || {})[id] || null; }
export function live(r) { return !!r && r.state !== 'resolved'; }
export function all() { return Object.values(S.grudges || {}); }
export function awake(r) { return live(r) && r.state !== 'cold'; }
export function holds(id) { const r = rec(id); return awake(r) && r.named; }
const cnt = st => all().filter(r => r.state === st).length;
function sync() { S.nemeses = all().filter(r => awake(r) && r.named).map(r => r.id); } // internal list for systems that need "acts against you" (never shown)
export function migrate() { S.grudges = S.grudges || {}; for (const r of all()) { if (!r.inc) { r.inc = (r.why || ['an old wrong']).map(w => ({ type: w, sev: 2, day: r.since ?? dayIndex(), t: 0, perceived: r.named === false ? 'desc:' + r.desc : 'player', actual: r.wrongful ? 'other' : 'player', traces: [] })); } r.tier = r.tier || 1; r.allies = r.allies || []; r.hits = r.hits || {}; }
  for (const id of S.nemeses || []) if (!S.grudges[id] && citizens[id]) S.grudges[id] = { id, state: 'simmer', tier: 1, inc: [{ type: citizens[id].grudgeWhy || 'an old wrong', sev: 3, day: dayIndex(), t: 0, perceived: 'player', actual: 'player', traces: [] }], since: dayIndex(), last: dayIndex(), esc: -99, named: true, allies: [], hits: {} };
  S.mail = S.mail || []; sync(); }
export const why = r => r.inc[r.inc.length - 1].type, firstWhy = r => r.inc[0].type;

// memory decays like memory: what fades is ACCESS to older incidents, not the record
export function depth(r, d = dayIndex()) { let s = 0; for (const i of r.inc) { const age = Math.max(0, d - i.day); let a = Math.exp(-age / 45); if (r.state === 'cold' && age > 30) a = Math.min(a, .15); if (i.inherited) a *= .5; s += i.sev * Math.max(.12, a); } return s; }

// what a witness can describe about you right now (§15: what's left showing IS the description)
export function description() { const L = S.look || {}; const tone = h => { const n = parseInt(String(h || '#777').slice(1), 16), r = n >> 16, g = n >> 8 & 255, b = n & 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx < 60) return 'black'; if (mn > 200) return 'white'; if (mx - mn < 25) return mx > 150 ? 'light grey' : 'grey'; return r >= g && r >= b ? (g > 140 ? 'tan' : 'red') : g >= b ? 'green' : 'blue'; };
  const build = (L.build || 1) > 1.08 ? 'heavyset' : (L.build || 1) < .95 ? 'slim' : 'medium-build', tall = (L.height || 1) > 1.04 ? 'tall' : (L.height || 1) < .97 ? 'short' : '';
  return { key: [tone(L.top), tone(L.pants), tone(L.shoes), build].join('|'), text: `a ${tall ? tall + ', ' : ''}${build} figure in a ${tone(L.top)} top and ${tone(L.pants)} pants${S.masked ? ', face covered' : ''}` }; }
export function recognises(c) { if (!S.masked) return true; const close = c.id === S.partner || c.rel === 'family' || (S.contacts || []).includes(c.id); const know = close ? .7 : c.met && (c.aff > 30 || c.trust > 30) ? .4 : c.met ? .12 : 0; return Math.random() < know; }

// ---------- OnWronged: an incident lands on the pair's one record ----------
// sev: 1 petty · 2 real · 3 serious · 4 grave. o: { named, injured, say, face, traces:[caseId], type }
export function wrong(c, what, sev = 2, o = {}) { if (!c || c.alive === false) return null; migrate(); const d = dayIndex(); const named = o.named ?? recognises(c); const desc = description();
  let r = S.grudges[c.id]; const fresh = !live(r);
  if (fresh) r = S.grudges[c.id] = { id: c.id, state: 'simmer', tier: 1, inc: r ? r.inc : [], since: d, last: d, esc: -99, named, desc: named ? null : desc.key, descText: named ? null : desc.text, allies: [], hits: {}, injured: false };
  else if (r.state === 'cold') r.state = 'simmer';
  if (named && !r.named) { r.named = true; r.desc = null; r.reveal = true; for (const i of r.inc) if (i.perceived.startsWith('desc:')) i.perceived = 'player'; }
  r.inc.push({ type: what, sev, day: d, t: S.t, perceived: named ? 'player' : 'desc:' + desc.key, actual: 'player', traces: o.traces || [] }); if (r.inc.length > 24) r.inc.splice(1, 1);
  r.last = d; if (o.injured) r.injured = true; r.wrongful = r.inc.some(i => i.actual !== 'player') && !r.inc.some(i => i.actual === 'player' && i.perceived === 'player');
  if (r.truce) { const fr = r.truce; r.truce = null; r.state = fr.state === 'cold' ? 'simmer' : fr.state; r.tier = Math.min(4, fr.tier + 1); } // a broken truce restarts the ladder one up
  else if (!fresh) climb(r, sev); promote(r); sync(); c.grudge = Math.max(c.grudge || 0, Math.ceil(depth(r) / 2));
  return { rec: r, line: reaction(c, r, named) }; }

// the ladder: one rung at a time, only on an incident or a refresh. HEAT is the speed, PRIDE what counts, CONSCIENCE the brake
const TIER_CAP = { simmer: 3, cold: 0, active: 3, vendetta: 4, resolved: 0 };
function climb(r, sev = 1, humiliation = false) { const c = citizens[r.id], D = dials(c); if (r.truce) return; const d = dayIndex(); if (d - (r.climbed ?? -99) < 1 && sev < 3) return;
  const p = D.heat * .55 + (humiliation ? D.pride * .5 : 0) + sev * .12; if (Math.random() > p) return;
  const next = Math.min(TIER_CAP[r.state] ?? 1, r.tier + 1); if (next <= r.tier) return;
  if (next >= 3 && Math.random() < D.conscience * .7) return; // the brake: they won't go there
  if (next === 4 && !(r.state === 'vendetta' && (D.rough || archetype(c) !== 'street'))) return;
  r.tier = next; r.climbed = d; }
// states: the Director promotes by weight when slots are full; a grudge made to wait is queued, not weakened
function weight(r) { const c = citizens[r.id]; const near = S.home >= 0 && M.lots[c.home] && M.lots[S.home] && M.lots[c.home].district === M.lots[S.home].district ? 2 : 0; return depth(r) + Math.max(0, 6 - (dayIndex() - r.last)) * .5 + near; }
function promote(r) { const c = citizens[r.id], D = dials(c), d = dayIndex(); if (!r.named || r.truce) return; if (d - r.esc < ESC_COOLDOWN && r.state !== 'simmer') return; const dep = depth(r);
  if (r.state === 'simmer' && dep >= 4 && c.profile !== 'Avoider' && c.profile !== 'Peacemaker' && !r.inherited) { if (cnt('active') + cnt('vendetta') >= ACTIVE_TARGET + (dep > 8 ? ACTIVE_HARD - ACTIVE_TARGET : 0)) { r.queued = true; return; } r.state = 'active'; r.esc = d; r.queued = false; r.tier = Math.max(r.tier, 2); return; }
  if (r.state === 'active' && dep >= 9 && D.heat + D.pride > 1 && D.conscience < .7) { if (cnt('vendetta') >= VEND_TARGET + (dep > 14 ? VEND_HARD - VEND_TARGET : 0)) { r.queued = true; return; } r.state = 'vendetta'; r.esc = d; r.queued = false; } }
function freeSlot() { const q = all().filter(r => r.queued && awake(r)).sort((a, b) => weight(b) - weight(a)); if (q[0]) { q[0].esc = -99; promote(q[0]); } }

// what they say in the moment — a person talking, filtered through who they are
function reaction(c, r, named) { const n = c.name.split(' ')[0], D = dials(c);
  if (!named) return `${n}: “${pick(['Who the hell are you?', 'I saw what you were wearing. I\'ll find you.', 'Take that thing off and say that.'])}”`;
  if (r.reveal) { r.reveal = false; return `${n}: “It was YOU? After all that?”`; }
  if (D.heat > .65) return `${n}: “${depth(r) > 4 ? 'I know your face. This isn\'t over.' : 'Try that again.'}”`;
  if (c.profile === 'Avoider' || c.profile === 'Bolter') return `${n} backs off, eyes fixed on your face.`;
  if (c.profile === 'Schemer') return `${n} smiles at you. It doesn't reach their eyes.`;
  return `${n}: “${pick(['I\'ll remember this.', 'Wow. Okay.', 'Noted.'])}”`; }
const pick = a => a[(Math.random() * a.length) | 0];
const initials = c => c.name.split(' ').map(s => s[0]).join('.') + '.';

// ---------- Layer 1: in person (micro-cues, clipped talk, confrontation) ----------
// OnEncounter: returns what their body does when your paths cross: 'avoid' | 'snub' | 'confront' | 'shove' | 'ambush' | null
export function encounter(c, ctx = {}) { const r = rec(c.id); if (!live(r) || !r.named) return null; const d = dayIndex(), D = dials(c); r.lastSeen = d;
  if (r.state === 'cold') { if (Math.random() < .3) { r.state = 'simmer'; r.tier = 1; r.last = d; } else return Math.random() < .5 ? 'snub' : null; } // a cold grudge only shows as a half-second of eye contact
  r.last = d; climb(r, 0); sync(); const arch = archetype(c);
  if (r.tier >= 4 && r.state === 'vendetta' && arch === 'street' && D.rough && ctx.night && d - (r.hits.ambush ?? -99) >= 7) { r.hits.ambush = d; return 'ambush'; }
  if (r.tier >= 3 && D.rough && d - (r.hits.shove ?? -99) >= 5 && Math.random() < .4) { r.hits.shove = d; return 'shove'; }
  if (r.tier >= 3 || (D.heat > .65 && r.tier >= 2)) { if (d - (r.hits.said ?? -99) >= 2) { r.hits.said = d; return 'confront'; } return 'snub'; }
  return c.profile === 'Avoider' || c.profile === 'Bolter' || D.heat < .3 ? 'avoid' : 'snub'; }
export function refusesTalk(c) { const r = rec(c.id); return awake(r) && r.named; }
export function talkLine(c) { const r = rec(c.id), n = c.name.split(' ')[0], w = firstWhy(r);
  if (r.wrongful) return `${n}: “Don't act like you don't know. ${w[0].toUpperCase() + w.slice(1)}. I know it was you.”`;
  if (r.tier <= 1) return `${n}: “${pick(['I\'ve got somewhere to be.', 'Mm.', 'Not now.', 'I\'m busy.'])}”`; // clipped, formal — a warmth that isn't there any more
  if (r.tier === 2) return `${n}: “${pick(['I don\'t have anything to say to you.', 'We\'re not friends. Don\'t act like it.'])}”`;
  return `${n}: “${pick([`You've got some nerve after ${w}.`, `Still thinking about ${w}. Every day.`, 'Keep walking. I mean it.', 'People know what you are. I made sure.'])}”`; }
export const confrontLine = talkLine;

// ---------- Layer 3: receipts. OnApplicationReview: a desk they sit at, or a word they put in ----------
export function applicationReview(lotId) { migrate(); let pen = 0, who = null;
  for (const r of all()) { if (!awake(r) || !r.named) continue; const c = citizens[r.id]; if (c.work !== lotId) continue; const arch = archetype(c); const D = dials(c);
    const p = (r.tier >= 2 ? .45 : .2) * (arch === 'institutional' ? 1.3 : 1) * (1 - D.conscience * .4) * (1 + r.allies.length * .3); if (p > pen) { pen = p; who = c; } }
  return { pen: Math.min(.7, pen), who }; }
export function rejectionLetter(L, who) { const staff = citizens.filter(c => c.work === L.id); const rev = who || staff[(Math.random() * staff.length) | 0];
  mail('Applications', `${L.name}: your application`, `Thank you for applying. We won't be moving forward at this time.\n— Reviewed by ${rev ? initials(rev) : 'the hiring team'}, ${L.name}`); }
export function mail(from, subject, body) { S.mail = S.mail || []; S.mail.unshift({ t: S.t, from, subject, body, read: false }); if (S.mail.length > 60) S.mail.length = 60; hooks.mail && hooks.mail(); }

// ---------- Off-ramps ----------
export function apologize(c, honest, soc) { const r = rec(c.id); if (!live(r)) return { ok: false, line: 'They\'re not sure what you\'re sorry for.' };
  if (r.wrongful) return { ok: false, line: '“Sorry for what? For lying about it?” They\'re sure it was you.' };
  const D = dials(c); const ok = Math.random() < .2 + (honest ? .12 : 0) + soc * .03 + D.conscience * .25 - D.pride * .15 - depth(r) * .025 - (r.state === 'vendetta' ? .3 : 0);
  if (ok) { stepDown(r, 1); if (depth(r) < 1.5 && r.tier <= 1) resolve(r, 'reconciled'); sync(); return { ok: true, line: r.state === 'resolved' ? 'It\'s cold, but it\'s over. They accept it.' : 'They hear you out. It\'s a start, not the end.' }; }
  return { ok: false, line: D.heat > .6 ? '“Sorry doesn\'t cover it.”' : 'They\'re not ready to hear it.' }; }
// restitution at the scale of the wrong AS THEY COUNT IT; too public or too late can read as an insult
export function restitutionCost(c) { const r = rec(c.id); if (!live(r) || r.wrongful) return 0; const D = dials(c); return Math.round(60 + r.inc.reduce((a, i) => a + i.sev, 0) * 55 * (1 + D.pride * .6)); }
export function makeRight(c, audience = 0) { const r = rec(c.id); if (!live(r)) return { ok: false, line: 'Nothing to make right.' }; const D = dials(c), d = dayIndex();
  if (audience >= 2 && D.pride > .6) { addInc(r, 'paid them off in front of people', 1, true); return { ok: false, refused: true, line: '“In front of everybody? Keep your money.” That made it worse.' }; }
  const late = d - r.inc[r.inc.length - 1].day > 60 && r.state !== 'cold'; if (late && Math.random() < .5) return { ok: false, refused: true, line: '“Now? After all this time?” They won\'t take it.' };
  r.paid = (r.paid || 0) + 1; for (const i of r.inc) i.sev = Math.max(0, i.sev - 1.2); stepDown(r, 2); if (r.state === 'vendetta') r.state = 'active'; else if (r.state === 'active') r.state = 'simmer';
  const hard = D.pride > .65 || has(c, 'Stubborn'); if (depth(r) <= (hard ? .7 : 1.4) && r.paid >= (hard ? 2 : 1)) resolve(r, 'settled'); sync(); freeSlot();
  return { ok: true, line: r.state === 'resolved' ? 'They take it. “We\'re square.” And they mean it.' : 'They take it without a word. It helps, a little.' }; }
// the cold truce: both sides hold something the other needs intact (a debt either way, a person both protect)
export function leverage(c) { const r = rec(c.id); if (!awake(r) || r.truce) return null; if (c.owesYou > 0) return 'they still owe you money'; if (c.owed > 0) return 'you owe them'; if (c.partner >= 0 && (S.contacts || []).includes(c.partner)) return 'someone you both care about'; return null; }
export function proposeTruce(c) { const r = rec(c.id), D = dials(c); if (!leverage(c)) return { ok: false, line: 'They don\'t need anything from you.' };
  if (Math.random() < .35 + D.conscience * .3 - D.heat * .2) { r.truce = { state: r.state, tier: r.tier }; r.tier = 1; sync(); return { ok: true, line: '“Fine. You stay out of my way, I stay out of yours.” Not forgiven. Frozen.' }; }
  return { ok: false, line: '“You think that buys you something?”' }; }
// exoneration: Pride decides how being wrong lands; Skepticism decides how much proof is enough
export function plead(c, honest, soc) { const r = rec(c.id); if (!live(r) || !r.wrongful) return null; const D = dials(c);
  const need = D.skeptic > .55 ? 'proof' : 'word'; if (need === 'proof' && !r.proof) { addInc(r, 'tried to wriggle out of it', 1); return { ok: false, line: '“Words. Anybody can say words.” They\'d need to see something.' }; }
  const ok = r.proof ? Math.random() < .8 - D.skeptic * .3 : Math.random() < .25 + (honest ? .15 : 0) + soc * .03 + c.trust * .003;
  if (!ok) { addInc(r, 'tried to wriggle out of it', 1); return { ok: false, line: '“Save it.” And now they think you\'re a liar too.' }; }
  return exonerate(r, D.pride > .6 ? 'made them look a fool' : null); }
export function exonerate(r, prideInc) { const c = citizens[r.id]; for (const i of r.inc) if (i.actual !== 'player') i.closed = true; r.inc = r.inc.filter(i => !i.closed); r.wrongful = false; c.aff = Math.min(100, c.aff + 12);
  if (prideInc) { r.inc.push({ type: prideInc, sev: 1, day: dayIndex(), t: S.t, perceived: 'player', actual: 'player', traces: [] }); r.state = 'simmer'; r.tier = 1; sync(); return { ok: true, line: '“Fine. It wasn\'t you.” They say it like it costs them something. It did.' }; }
  if (!r.inc.length) resolve(r, 'cleared'); sync(); return { ok: true, line: '“…You really weren\'t there, were you.” Something in their face changes.' }; }
function addInc(r, type, sev, humiliation) { r.inc.push({ type, sev, day: dayIndex(), t: S.t, perceived: 'player', actual: 'player', traces: [] }); r.last = dayIndex(); if (r.state === 'cold') r.state = 'simmer'; climb(r, sev, humiliation); sync(); }
function stepDown(r, n = 1) { r.tier = Math.max(1, r.tier - n); }
function resolve(r, how) { r.state = 'resolved'; r.how = how; r.closed = dayIndex(); r.queued = false; r.truce = null; const c = citizens[r.id]; c.grudge = 0; freeSlot(); }

// ---------- Hooks from other systems (event-driven, never polled) ----------
// OnEnterDistrict: do paths cross? returns holders who could plausibly be out on these streets now
export function onEnterDistrict(name) { const out = []; for (const r of all()) { if (!live(r) || !r.named) continue; const c = citizens[r.id]; if (c.alive === false || c.body) continue; if (M.lots[c.home]?.district === name || c.work >= 0 && M.lots[c.work]?.district === name) out.push(c); } return out; }
// OnLifeRoleChange: the tools change when the life does — the record wakes and the archetype is re-read
export function onLifeRole(c) { const r = rec(c.id); if (!live(r)) return; if (r.state === 'cold' && Math.random() < .5) { r.state = 'simmer'; r.tier = 1; r.last = dayIndex(); } r.arch = archetype(c); sync(); }
// OnDeath: inheritance, capped at Simmer and tier 1 — the family's reading of a name, not the dead person's campaign
export function onDeath(c) { const r = rec(c.id); if (!live(r) || !r.named) return; resolve(r, 'outlived'); const kin = c.partner >= 0 ? citizens[c.partner] : citizens.find(k => k.home === c.home && k !== c && k.alive !== false);
  if (kin && !live(rec(kin.id))) { S.grudges[kin.id] = { id: kin.id, state: 'simmer', tier: 1, inherited: true, inc: r.inc.map(i => ({ ...i, inherited: true })), since: dayIndex(), last: dayIndex(), esc: -99, named: true, allies: [], hits: {} }; sync(); } }
// OnEvidenceChange: a wrongful belief meets the truth in the paper — trusting people correct themselves; skeptics need it shown
export function onTruth(r) { const c = citizens[r.id], D = dials(c); r.proof = true; if (D.skeptic < .45 && Math.random() < .7) exonerate(r, D.pride > .7 ? 'made them look a fool' : null); }

// ---------- OnDay / OnTimeSkip / OnAnniversary — the day tick over this handful of records ----------
export function dayTick(d) { migrate();
  for (const r of all()) { if (!live(r)) continue; const c = citizens[r.id]; const quiet = d - r.last, D = dials(c), arch = archetype(c);
    if (c.alive === false) { onDeath(c); continue; }
    // anniversaries refresh (a Timestamp coming round), otherwise time walks things down a rung at a time
    if (r.inc.some(i => d > i.day && (d - i.day) % 365 === 0 && i.sev >= 2)) { r.last = d; if (r.state === 'cold') { r.state = 'simmer'; r.tier = 1; } }
    else if (quiet > 6 && r.tier > 1 && quiet % 6 === 0) stepDown(r, 1);
    if (r.state === 'simmer' && quiet > 9 && !r.wrongful) r.state = 'cold';
    else if (r.state === 'active' && quiet > 24) { r.state = 'simmer'; freeSlot(); }
    else if (r.state === 'vendetta' && quiet > 70) { r.state = 'active'; freeSlot(); }
    else if (r.state === 'simmer' || r.queued) promote(r);
    if (r.state === 'cold' && quiet > 50 && depth(r) < 1 && !r.wrongful) { resolve(r, 'outlived'); continue; }
    if (!awake(r) || !r.named || r.truce && r.tier <= 1 && Math.random() < .8) continue;
    act(r, c, D, arch, d);
    if (r.wrongful && !r.proof && Math.random() < .035) { onTruth(r); hooks.feed({ who: 'The Wire', text: `Arrest made in the ${r.wrongWhat || 'neighbourhood'} case in ${M.lots[c.home].district}.`, news: true }); }
  }
  alliances(); proxy(d); sync(); }

// the retaliation matrix — a ceiling per cell; the person decides whether to pick any of it up
function act(r, c, D, arch, d) { const tier = r.tier, n = c.name, cool = k => d - (r.hits[k] ?? -99);
  if (tier >= 2 && Math.random() < .3 * (1 - D.conscience * .5)) { // indirect sabotage, deniable
    if (arch === 'social' && cool('rumour') >= 5) { r.hits.rumour = d; const mutual = (S.contacts || []).map(id => citizens[id]).filter(k => k && k.alive !== false && k.id !== c.id && (M.lots[k.home]?.district === M.lots[c.home]?.district || k.work === c.work && k.work >= 0));
      for (const k of mutual.slice(0, 3)) k.aff = Math.max(-100, k.aff - 3); if (mutual.length) echo(r, c, mutual, 'heard'); }
    if (arch === 'street' && cool('poach') >= 6) { r.hits.poach = d; S.misc.poached = S.misc.poached || {}; S.misc.poached[M.lots[c.home].district] = d; if (Math.random() < .5) echo(r, c, null, 'poach'); }
    if (arch === 'institutional' && cool('desk') >= 7 && S.jobs.some(j => j.venue === c.work)) { r.hits.desk = d; const j = S.jobs.find(j => j.venue === c.work); j.schedNote = initials(c); mail(M.lots[c.work].name, 'Schedule change', `Your shifts have been moved. Please confirm your new start time with the floor.\n— Edited by ${initials(c)}`); } }
  if (tier >= 3 && Math.random() < .2 * (1 - D.conscience * .4)) { // direct, official, or public
    if (r.injured && !r.hits.complaint) { r.hits.complaint = d; hooks.event('complaint', { c, why: firstWhy(r) }); }
    else if (cool('callout') >= 6) { r.hits.callout = d; hooks.feed({ who: n, text: pick([`since nobody else will say it: ${S.name} is not who you think. ask me how i know.`, `if you know ${S.name.split(' ')[0]}… be careful. that's all.`]), cid: c.id }); }
    if (arch === 'institutional' && c.job === 'officer' && cool('citation') >= 10) { r.hits.citation = d; const fine = 95; if (S.money >= fine) hooks.pay(fine, 'Citation — loitering'); else S.misc.fines = (S.misc.fines || 0) + fine; mail('Sterling PD', 'Citation issued', `Citation: loitering, ${M.lots[c.home].district}. Fine $${fine}.\n— Officer ${initials(c)}, badge #${1000 + c.id}`); }
    if (arch === 'street' && S.car && cool('vandal') >= 9) { r.hits.vandal = d; S.car.damage = (S.car.damage || 0) + .5; S.car.keyed = true; } }
  if (tier >= 4 && r.state === 'vendetta' && Math.random() < .15) { // scorched earth, still only what the life reaches
    if (arch === 'social' && cool('exile') >= 20) { r.hits.exile = d; const circle = (S.contacts || []).map(id => citizens[id]).filter(k => k && M.lots[k.home]?.district === M.lots[c.home]?.district); for (const k of circle) { k.aff = Math.max(-100, k.aff - 15); k.trust = Math.max(-100, k.trust - 10); } if (circle.length) echo(r, c, circle, 'exile'); }
    if (arch === 'institutional' && c.job === 'officer' && cool('case') >= 25) { r.hits.case = d; hooks.event('caseOpened', { c }); } } }

// ---------- Layer 2: secondhand echoes — people tell you, carefully, sometimes wrongly ----------
function echo(r, c, pool, kind) { const friends = (S.contacts || []).map(id => citizens[id]).filter(k => k && k.alive !== false && k.aff > 30 && k.id !== c.id); if (!friends.length || Math.random() > .6) return;
  const f = friends[(Math.random() * friends.length) | 0], wrongName = Math.random() < .12, nm = wrongName ? citizens[(c.id * 7 + 13) % citizens.length].name.split(' ')[0] : c.name.split(' ')[0];
  const allied = r.allies.length ? ` ${citizens[r.allies[0]].name.split(' ')[0]} was saying the same thing, word for word.` : '';
  const msg = kind === 'exile' ? `Hey. Just so you know, people in ${M.lots[c.home].district} are… not inviting you to stuff anymore. ${nm} has been talking.` : kind === 'poach' ? `Heads up, somebody's been working your corner in ${M.lots[c.home].district}. Sounded like ${nm}'s people.` : `Your name came up at ${c.work >= 0 ? M.lots[c.work].name : 'a thing'}. Not kindly. I think it was ${nm}.${allied}`;
  hooks.text(f, msg); }
// shared hubs make alliances: two holders at the same workplace compare notes (no faction machinery: two records that agree)
function alliances() { const byWork = {}; for (const r of all()) { if (!awake(r) || !r.named) continue; const w = citizens[r.id].work; if (w >= 0) (byWork[w] = byWork[w] || []).push(r); }
  for (const g of Object.values(byWork)) if (g.length > 1) for (const r of g) r.allies = g.filter(o => o !== r).map(o => o.id); }
// proxy pressure: a vendetta that can't reach you reroutes, weaker, to what it can — and can backfire
function proxy(d) { for (const r of all()) { if (r.state !== 'vendetta' || !r.named || d - (r.hits.proxy ?? -99) < 10) continue; const c = citizens[r.id]; const reachable = S.jobs.some(j => j.venue === c.work) || S.home >= 0 && M.lots[S.home].district === M.lots[c.home].district || d - (r.lastSeen ?? -99) < 10; if (reachable) continue;
    const targets = [S.partner, ...(S.contacts || [])].filter(id => id >= 0).map(id => citizens[id]).filter(k => k && k.alive !== false); if (!targets.length) continue; r.hits.proxy = d; const k = targets[0];
    if (Math.random() < .3) { k.aff = Math.min(100, k.aff + 6); hooks.text(k, `${c.name.split(' ')[0]} came to my work asking about you. I told them to leave. What is going on with you two?`); } else { k.aff = Math.max(-100, k.aff - 6); k.trust = Math.max(-100, k.trust - 4); } } }

// ---------- Wrongful grudges: the town sometimes blames you for something you didn't do ----------
export function maybeWrongful(d, R) { if (R() > .035) return; migrate(); const pool = citizens.filter(c => c.alive !== false && !c.body && !live(rec(c.id)) && c.id !== S.partner && !(S.contacts || []).includes(c.id)); if (!pool.length) return;
  const c = pool[(R() * pool.length) | 0]; const what = pick(['car break-in', 'stolen bike', 'smashed window', 'missing package']);
  S.grudges[c.id] = { id: c.id, state: 'simmer', tier: 1, inc: [{ type: `the ${what} on my street`, sev: 3, day: d, t: S.t, perceived: 'player', actual: 'other', traces: [] }], since: d, last: d, esc: -99, named: true, wrongful: true, wrongWhat: what, allies: [], hits: {} }; sync(); }

// ---------- Identity: descriptions become names ----------
export function unmasked(x, z, watchers, camChance) { let hit = 0;
  for (const c of S.cases || []) { if (c.closed || c.named !== false) continue; if (S.t - (c.t ?? -1e9) > 180 || Math.hypot((c.x ?? 1e9) - x, (c.z ?? 1e9) - z) > 150) continue; if (watchers > 0 || Math.random() < camChance) { identify(c.desc); hit++; break; } }
  return hit; }
// cases merge on the description first; a name lands on all of them — and on every description-grudge — at once
export function identify(descKey) { let n = 0; for (const c of S.cases || []) if (!c.closed && c.named === false && c.desc === descKey) { c.named = true; addEvidence(c, 2, 'identified from description'); n++; }
  for (const r of all()) if (live(r) && !r.named && r.desc === descKey) { r.named = true; r.reveal = true; for (const i of r.inc) if (i.perceived === 'desc:' + descKey) i.perceived = 'player'; climb(r, 3, true); promote(r); } sync(); return n; }
export function eagerWitness(c) { const r = rec(c.id); return awake(r) && r.named && r.tier >= 2; }
