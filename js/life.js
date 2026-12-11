// LIFE — the shared state of people's bodies and belongings, what happened to them, who saw it, and who answers.
// Design: §2 Mesh Rule (one shared state), §12/§41 Healthcare & Patient Simulation, §15 Crime (no automatic police,
// identity is a description until it isn't), §22 bodies are physical, §23 grudge memory, §29 break-ins, §34 temperament
// (Heat · Nerve · Pride · Conscience), §37 Awareness (perception, not omniscience).
//
// Authority: this module owns, for every citizen, `health` (state machine + bleed clock), `inv` (personal possessions),
// `down` (where their body lies while it can't move), `duty` (officers' current job), and the incident memories it adds to
// `mem`. It owns S.life: incidents, responder units, home inventories, and scheduled reactions. game.js renders what this
// module says (walkers, vehicles, crews) and reports physical facts back (positions, LOS, who is standing where).
// Nothing here polls 1,400 files: it touches only the people in S.life.active and the units with work to do.
import { S, hooks as SH, dayIndex, sunInfo, addEvidence } from './sim.js';
import { citizens } from './people.js';
import * as M from './map.js';
import * as N from './nemesis.js';
import { rng, hash2 } from './rand.js';

// The renderer plugs in here. Defaults make the module run headless (node tests, far-away simulation).
export const host = {
  observers: (x, z, r) => [],          // [{ cit, x, z, rot (facing, radians), busy: 'phone'|'talk'|null, indoor:boolean }]
  los: (ax, az, bx, bz) => true,       // line of sight at eye height
  near: (x, z) => false,               // is this point inside the rendered bubble (bodies and units drawn)?
  notify: (msg, kind) => {}, feed: (o) => {}, say: (c, line) => {},
  react: (c, action, ev) => {},        // a perceiver chose a reaction: the walker should flee/approach/phone…
  unit: (u, phase) => {},              // a unit changed phase: the renderer moves crews/vehicles to match
  body: (c, what) => {},               // a body was loaded into an ambulance / recovered / woke up: update the scene
  playerPos: () => ({ x: 0, z: 0 }),
  called: (c, I) => {},                // someone is on the phone to emergency services right now
  engaged: (u) => false,               // is this unit already busy with something its own crew saw (a patrol car stopped for it)? not dispatchable
  around: (c) => null,                 // what someone standing where c is can perceive: { attacker: { seen, d } | null, officers: n } (null = not drawn)
};

// ---------- state ----------
export function L() { if (!S.life) S.life = { inc: [], nextInc: 1, nextItem: 1, units: null, props: {}, pend: [], active: [], log: [], lastT: S.t }; return S.life; }
const cit = id => citizens[id];
const gmin = () => S.t; // game minutes since the start (10:1 clock: 6 real seconds per game minute)
export const ALIVE_STATES = ['ok', 'hurt', 'severe', 'down', 'out', 'critical', 'care', 'transport', 'hospital', 'recovering'];
const CANT_MOVE = new Set(['down', 'out', 'critical', 'care']);         // on the ground: body stays where it fell
const OFF_STREET = new Set(['transport', 'hospital']);                    // with responders or in a ward
export const health = c => c.health || (c.alive === false ? { state: 'dead' } : { state: 'ok' });
export const isDown = c => CANT_MOVE.has(health(c).state) || (health(c).state === 'dead' && !health(c).recovered);
export const conscious = c => !['out', 'critical', 'dead'].includes(health(c).state);
export const canAct = c => ['ok', 'hurt', 'recovering'].includes(health(c).state);
function touch(c) { c.touched = true; const A = L().active; if (!A.includes(c.id)) A.push(c.id); }
// A person's file holds 16 memories. The same thing noticed again about the same incident within the hour (a burst of gunfire)
// is one memory seen more often, not sixteen; and when the file is full, what happened TO them (assault, care, a loss) is the
// last to fade: passing things go first. (Phase 3: a firefight's "heard shots fired" used to push out "who knocked me down".)
const LASTING = new Set(['victim', 'care', 'bereaved', 'family']);
export function note(c, what, o = {}) { c.mem = c.mem || []; const t = gmin();
  const same = c.mem.findLast(m => m.what === what && (m.inc ?? null) === (o.inc ?? null) && t - (m.t ?? -1e9) < 60);
  if (same) { same.n = (same.n || 1) + 1; same.t = t; same.day = dayIndex(); if (o.perp && !same.perp) same.perp = o.perp; touch(c); return; }
  c.mem.push({ day: dayIndex(), t, what, ...o });
  while (c.mem.length > 16) { const i = c.mem.findIndex(m => !LASTING.has(m.kind)); c.mem.splice(i >= 0 ? i : 0, 1); }
  touch(c); }
export function remembers(c, pred) { return (c.mem || []).filter(pred); }
function log(s) { const A = L().log; A.push(`[${Math.round(gmin())}] ${s}`); if (A.length > 120) A.shift(); }

// ---------- temperament (§34): the four dials, read off the file ----------
export function dials(c) { const D = N.dials(c); return { heat: D.heat, nerve: D.nerve, pride: D.pride, conscience: D.conscience }; }

// ---------- possessions: generated once from the seed and the life, then they are facts ----------
const ITEM_W = { cash: 0, wallet: .2, phone: .2, keys: .1, jewelry: .1, watch: .1, documents: .3, laptop: 2, tablet: 1, console: 3, tv: 6, collectible: 1, clothes: 1.5, gun: 1.2, bag: 1 };
export const weightOf = it => ITEM_W[it.kind] ?? 1;
function mk(kind, name, value, owner, extra = {}) { const Lf = L(); return { id: Lf.nextItem++, kind, name, value: Math.round(value), owner, ...extra }; }
export function inventoryOf(c) { if (c.inv) return c.inv; const r = rng(hash2(c.id, 2024)), w = c.wealth ?? .4, inv = [];
  const cash = c.role === 'unhoused' ? r() * 12 : c.role === 'student' ? 5 + r() * 40 : 15 + r() * 90 * (.5 + w * 2.2);
  inv.push(mk('wallet', 'Wallet', 5, c.id, { cash: Math.round(cash), id_card: true }));
  if (c.role !== 'unhoused' || r() < .5) inv.push(mk('phone', r() < .3 + w * .5 ? 'Smartphone (new)' : 'Smartphone', r() < .3 + w * .5 ? 520 : 140, c.id));
  if (c.role !== 'unhoused') inv.push(mk('keys', 'House keys', 0, c.id, { lot: c.home }));
  if (r() < .1 + w * .45) inv.push(mk('jewelry', r() < .5 ? 'Gold chain' : 'Ring', 90 + r() * 900 * w, c.id));
  if (r() < .15 + w * .4) inv.push(mk('watch', w > .65 && r() < .4 ? 'Luxury watch' : 'Watch', w > .65 ? 400 + r() * 2600 : 40 + r() * 160, c.id));
  if (c.job === 'officer') inv.push(mk('gun', 'Service pistol (Glock 19)', 0, c.id, { gun: 'g19', police: true }));
  // some adults in the life carry (the street guns game.js used to hand out on the spot): now a real, lootable item they own
  if (c.gang && c.age >= 18 && r() < (['Hothead', 'Bruiser', 'Wildcard', 'Protector'].includes(c.profile) ? .7 : .2)) { const id = ['g19', 'g19', 'j642', 'm9'][c.id % 4]; inv.push(mk('gun', { g19: 'Glock 19', j642: 'S&W 642 revolver', m9: 'Beretta M9' }[id], 300, c.id, { gun: id, street: true })); }
  c.inv = inv; touch(c); return inv; }
export const cashOf = c => (inventoryOf(c).find(i => i.kind === 'wallet') || {}).cash || 0;
// The gun this person actually carries (an item in their inventory), or null. No inventory gun, no gunfire (Phase 3 §4).
export const sidearm = c => { const g = c && inventoryOf(c).find(i => i.kind === 'gun'); return g ? (g.gun || 'g19') : null; };

// ---------- affiliation (Phase 3 §6): who a witness is to the people involved ----------
// Read off the person's own file every time (gang, family, partner, temperament, history); nothing is stored but the
// deterministic per-person facts below. No race, heritage, sex, neighbourhood or income enters any of it.
const u01 = (id, salt) => ((Math.imul(id + 1, 2654435761) ^ Math.imul(salt, 2246822519)) >>> 0) % 1000 / 1000;
// a few people in the life quietly talk to the police: more likely the more conscience they have left
export const informant = c => !!c && !!c.gang && u01(c.id, 71) < .04 + Math.max(0, dials(c).conscience - .5) * .25;
// loyalty to their set: the 'Loyal' trait and a proud temperament bind; a sly, rebellious streak loosens it
export const loyalty = c => { if (!c || !c.gang) return 0; const D = dials(c), t = c.traits || []; return Math.max(0, Math.min(1, .45 + D.pride * .25 + (t.includes('Loyal') ? .25 : 0) - (t.includes('Sly') ? .12 : 0) - (t.includes('Rebellious') ? .05 : 0) + (u01(c.id, 73) - .5) * .2)); };
// how far this person trusts the police to help rather than hurt: their life, their record, what happened last time
export function trustsPolice(c) { if (!c) return .5; if (c.job === 'officer') return 1; let t = .62 + (dials(c).conscience - .5) * .3;
  if (c.gang) t -= .3; if (/hustler|dealer/i.test(c.role || c.job || '')) t -= .15; if (c.jailed) t -= .15;
  for (const m of c.mem || []) { if (/arrested|stopped and searched|harassed by police/.test(m.what || '')) t -= .1; if (m.kind === 'report' && /helped|came quickly/.test(m.what || '')) t += .05; }
  return Math.max(0, Math.min(1, t)); }
const kinOf = (c, id) => id != null && id !== 'player' && (c.partner === id || (c.kin || []).some(k => k.id === id));
export function affiliation(c, ev) { const off = typeof ev.actor === 'number' ? cit(ev.actor) : null, vic = ev.victim != null ? cit(ev.victim) : null; const g = c.gang || null;
  return { member: !!g, loyalty: loyalty(c), informant: informant(c), trust: trustsPolice(c),
    victimSet: !!(g && vic && vic.gang === g), victimRival: !!(g && vic && vic.gang && vic.gang !== g), victimFamily: kinOf(c, ev.victim),
    offenderSet: !!(g && off && off.gang === g), offenderRival: !!(g && off && off.gang && off.gang !== g), offenderFamily: kinOf(c, ev.actor),
    // an attack on the organisation: one of theirs hurt, or their ground hit (the renderer reports turf through ev.turf)
    onSet: !!(g && ((vic && vic.gang === g) || ev.turf === g)) }; }
// The faction layer of a decision: given the base choice from temperament, adjust the call to the police for who the
// person is to the victim and the offender. Returns the (possibly changed) action and a one-line reason for their file.
function factionLayer(c, ev, p, act) { const A = affiliation(c, ev), D = dials(c);
  // an officer with ties to a set (coherence.js archetype 'corrupt officer') looks away from that set's people — and only theirs
  if (c.ties && typeof ev.actor === 'number' && cit(ev.actor)?.gang === c.ties) return { kind: 'watch', call: null, why: 'looked the other way' };
  if (!A.member && !A.offenderFamily) return act;
  const out = { ...act }; let why = null;
  if (A.offenderFamily && !A.victimFamily) { out.call = D.conscience > .8 && SEVERE.has(ev.kind) ? out.call : null; why = 'won\'t call the police on family'; }
  else if (A.informant && p.saw) { out.call = out.call ?? 2 + u01(c.id, 79) * 4; out.quiet = true; why = 'passed it to their contact in the police'; }
  else if (A.victimFamily) { /* their own people first: a mother, a brother, a partner hurt — they get help, police or not */ if (out.call == null && (A.trust > .25 || SEVERE.has(ev.kind))) out.call = .5 + u01(c.id, 83); why = 'family was hurt'; }
  else if (A.offenderSet) { out.call = null; if (out.kind === 'confront') out.kind = 'watch'; why = 'not going to give up one of their own'; }
  else if (A.onSet) { // one of theirs was hit: the set handles it; a frightened or wavering member may still call, a loyal one tells the set instead
    if (A.loyalty > .45 || A.trust < .3) { out.call = null; out.alertSet = true; if (out.kind === 'flee' && D.nerve > .5) out.kind = 'watch'; why = 'took it to the set, not the police'; } }
  else if (A.victimRival) { out.call = null; if (out.kind === 'help') out.kind = 'watch'; why = 'not their problem: the other side'; }
  else { // a stranger hurt in front of them: their own trust in the police and their nerve decide
    if (out.call != null && A.trust < .35 && !(D.conscience > .7 && SEVERE.has(ev.kind))) { out.call = null; why = 'doesn\'t talk to the police'; } }
  if (why) out.why = why; return out; }

// Homes keep what's in them: rooms → containers → items, owned by the people who live there. Generated on first look.
export function homeProps(lot) { const Lf = L(); if (Lf.props[lot.id]) return Lf.props[lot.id];
  const r = rng(hash2(lot.id, 77)), w = M.ZONES[lot.zone]?.wealth ?? .4; const residents = citizens.filter(c => c.home === lot.id).map(c => c.id); const owner = residents[0] ?? 'landlord';
  const C = (name, items) => ({ name, items, searched: false });
  const dresser = [mk('cash', 'Cash in an envelope', 20 + r() * 300 * w, owner)]; if (r() < .35 + w * .5) dresser.push(mk('jewelry', w > .6 ? 'Diamond earrings' : 'Silver bracelet', 60 + r() * 1500 * w, owner)); if (r() < .3 + w * .4) dresser.push(mk('watch', 'Watch', 50 + r() * 700 * w, owner));
  const desk = []; if (r() < .55 + w * .4) desk.push(mk('laptop', 'Laptop', 250 + r() * 900 * w, owner)); if (r() < .4) desk.push(mk('tablet', 'Tablet', 120 + r() * 380, owner)); desk.push(mk('documents', 'Mail and papers (names, account numbers)', 0, owner, { doc: true }));
  const living = [mk('tv', 'Flat-screen TV', 180 + r() * 900 * w, owner)]; if (r() < .45) living.push(mk('console', 'Game console', 200 + r() * 250, owner));
  const closet = []; if (r() < .4 + w * .4) closet.push(mk('clothes', w > .6 ? 'Designer coat' : 'Leather jacket', 80 + r() * 900 * w, owner)); if (r() < .2) closet.push(mk('collectible', ['Signed baseball', 'Vintage vinyl', 'Sneaker collection'][(r() * 3) | 0], 100 + r() * 1200, owner));
  const P = { lot: lot.id, owner, residents, containers: [C('Bedroom dresser', dresser), C('Desk', desk), C('Living room', living), C('Closet', closet)], burgled: null };
  Lf.props[lot.id] = P; return P; }

// The player's carried things (stolen or not). Capacity is by weight: pockets and a bag carry about 14 kg of goods.
export const CARRY_MAX = 14;
export function playerItems() { if (!S.items) S.items = []; return S.items; }
export const carried = () => playerItems().reduce((a, i) => a + weightOf(i), 0);
// Move an item from a citizen / a home container to the player. One place at a time: nothing is ever copied.
export function take(item, from, how = {}) { const it = from.list.indexOf(item); if (it < 0) return { ok: false, why: 'gone' };
  if (item.kind !== 'cash' && item.kind !== 'wallet' && carried() + weightOf(item) > CARRY_MAX) return { ok: false, why: 'You can\'t carry any more.' };
  from.list.splice(it, 1); let got = item;
  if (item.kind === 'wallet' && item.cash) { S.money = (S.money || 0) + item.cash; got = { ...item, cash: 0 }; }
  if (item.kind === 'cash') { S.money = (S.money || 0) + item.value; got = null; }
  if (got) playerItems().push({ ...got, stolen: item.owner !== 'player', from: from.desc, t: gmin() });
  return { ok: true, cash: item.kind === 'cash' ? item.value : item.cash || 0 }; }

// ---------- health: one lifecycle for everyone ----------
// states: ok · hurt (walking wounded) · severe (can't run, needs care) · down (incapacitated, conscious) · out (unconscious)
// · critical (unconscious and bleeding out) · care (being treated where they lie) · transport · hospital · recovering · dead
function H(c) { if (!c.health) c.health = { state: c.alive === false ? 'dead' : 'ok' }; return c.health; }
function setState(c, s, why) { const h = H(c), was = h.state; h.state = s; h.since = gmin(); touch(c); log(`${c.name}: ${was} → ${s}${why ? ' (' + why + ')' : ''}`); return was; }
// o: { kind: 'blunt'|'gunshot'|'vehicle'|'fall', zone, dmg, ko:boolean, by: 'player'|citizenId, inc, x, z, speed }
export function injure(c, o) { const h = H(c); if (h.state === 'dead') return 'dead'; const r = Math.random; let s = h.state;
  h.wounds = h.wounds || []; h.wounds.push({ kind: o.kind, zone: o.zone || null, t: gmin(), by: o.by ?? null }); h.inc = o.inc ?? h.inc; h.by = o.by ?? h.by;
  // the victim's own file: what happened to them, and who they'd say did it (a face, or only a description if masked)
  const perp = o.by === 'player' ? (o.seen === false ? null : S.masked ? 'desc:' + N.description().key : 'player') : o.by ?? null; // seen:false — hit from behind, no face to remember
  note(c, { gunshot: o.zone === 'head' ? 'was shot in the head' : 'was shot', blunt: o.ko ? 'was knocked out' : 'was hit', vehicle: 'was hit by a car', fall: 'had a bad fall' }[o.kind] || 'was hurt', { kind: 'victim', inc: o.inc ?? null, perp });
  if (o.x != null) c.down = { x: o.x, z: o.z, rot: c.down?.rot || 0 };
  if (o.kind === 'gunshot') { const z = o.zone, d = o.dmg || 1;
    if (z === 'head' && d >= 3.5 || o.fatal) return die(c, 'gunshot wound', o);
    if (z === 'head' || z === 'torso') { h.bleed = Math.min(h.bleed ?? 1e9, z === 'head' ? 6 + r() * 8 : (d >= 3 ? 12 : 25) + r() * 30); s = 'critical'; }
    else { h.bleed = Math.min(h.bleed ?? 1e9, 60 + r() * 120); s = rank(s) < rank('severe') ? 'severe' : s; } }
  else if (o.kind === 'vehicle') { const v = o.speed || 8; if (v > 22 && r() < .5) return die(c, 'struck by a vehicle', o);
    if (v > 14) { h.bleed = Math.min(h.bleed ?? 1e9, 25 + r() * 40); s = 'critical'; } else if (v > 7) { h.out = 4 + r() * 10; s = rank(s) < rank('out') ? 'out' : s; } else s = rank(s) < rank('hurt') ? 'hurt' : s; }
  else if (o.kind === 'blunt') { if (o.ko) { h.out = Math.max(h.out || 0, 3 + r() * 9); s = rank(s) < rank('out') ? 'out' : s; } else s = rank(s) < rank('hurt') ? 'hurt' : s; }
  setState(c, s, o.kind); if (c.job === 'officer' && rank(s) >= rank('down')) offDuty(c, 'incapacitated', o.inc); return s; }
// An officer who goes down is out of the fight from that moment: duty.state 'injured' (every 'can this officer work'
// check reads it) and duty.phase saying where they are in it. Phases: incapacitated → (comes to) requesting assistance /
// awaiting medical → receiving medical help → transported | off duty injured → returning to duty → on duty.
function offDuty(c, phase, inc) { const d = c.duty && c.duty.state === 'injured' ? c.duty : null;
  c.duty = { state: 'injured', phase, inc: inc ?? d?.inc ?? null, busy: true, suspect: d?.suspect ?? null, since: d?.since ?? gmin(), at: gmin(), assess: d?.assess, trail: [...(d?.trail || []), phase].slice(-12) }; touch(c); } // trail: the phases they went through, for their record
export const dutyPhase = c => c && c.duty ? (c.duty.state === 'injured' ? c.duty.phase || 'off duty injured' : c.duty.state) : null;
// conscious but can't get up (a leg wound, a bad fall): the body stays where it is until help comes
// a bystander kneels and presses on the wound: the bleed slows to half (§41: what people around you do matters)
export function firstAid(c, by) { const h = H(c); if (h.bleed == null || h.pressure || h.state === 'dead') return false; h.pressure = by ?? true; if (by != null && cit(by)) note(cit(by), `kept pressure on ${c.name.split(' ')[0]}'s wound`, { kind: 'helped', who: c.id, inc: h.inc ?? null }); return true; }
export function incapacitate(c) { const h = H(c); if (rank(h.state) >= 0 && rank(h.state) < rank('down')) setState(c, 'down', 'can\'t stand'); return h.state; }
// Someone took something off this person. Unconscious: they find out when they wake. Dead: it's evidence (a robbed body).
export function robbed(c, item, by = 'player') { const h = H(c); if (h.state === 'dead') { const I = h.inc != null ? incById(h.inc) : null; if (I && !I.evidence.includes('the body was robbed')) I.evidence.push('the body was robbed'); }
  else if (!conscious(c)) { h.lostWhileOut = [...(h.lostWhileOut || []), item.name]; }
  else note(c, `was robbed (${item.name})`, { kind: 'victim', inc: h.inc ?? null, perp: by === 'player' ? (S.masked ? 'desc:' + N.description().key : 'player') : by }); touch(c); }
const ORDER = ['ok', 'recovering', 'hurt', 'severe', 'down', 'out', 'critical'];
const rank = s => ORDER.indexOf(s);
export function die(c, cause, o = {}) { const h = H(c); if (h.state === 'dead') return 'dead'; setState(c, 'dead', cause); h.cause = cause; h.recovered = false; h.diedAt = gmin(); h.bleed = null;
  c.alive = false; c.deadDay = dayIndex(); try { N.onDeath(c); } catch (e) {}
  // the people in their life hear of it: partner, household, kin — the record carries it, the Wire reports it
  for (const k of [c.partner >= 0 ? cit(c.partner) : null, ...(c.kin || []).map(q => cit(q.id)), ...citizens.filter(q => q.home === c.home && q !== c && q.alive !== false).slice(0, 3)]) if (k && k.alive !== false) note(k, `lost ${c.name.split(' ')[0]}`, { kind: 'bereaved', who: c.id });
  if (c.partner >= 0 && cit(c.partner)) { cit(c.partner).status = 'widowed'; }
  if (c.work >= 0) note(c, 'left their job (died)', { kind: 'record' });
  const inc = o.inc != null ? incById(o.inc) : null; if (inc) { inc.dead = [...new Set([...(inc.dead || []), c.id])]; if (inc.type !== 'Homicide' && inc.perp) inc.type = c.job === 'officer' ? 'Murder of a police officer' : 'Homicide'; inc.sev = 5; }
  return 'dead'; }

// ---------- incidents: what happened, where, to whom, who saw, who called ----------
export const incById = id => L().inc.find(i => i.id === id);
// Create (or merge into) an incident. Same perpetrator, same place, within a few game minutes = the same incident.
export function incident(type, o) { const Lf = L(); const t = gmin();
  let I = o.fresh ? null : Lf.inc.find(i => i.open && i.perp === (o.perp ?? null) && t - i.t < 4 && Math.hypot(i.x - o.x, i.z - o.z) < 45 && (o.perp != null || i.type === type) && (i.lot ?? null) === (o.lot ?? null)); // never merge across two properties
  if (!I) { I = { id: Lf.nextInc++, type, types: [type], x: o.x, z: o.z, t, day: dayIndex(), where: o.where || '', district: o.district || '', lot: o.lot ?? null, victims: [], dead: [], perp: o.perp ?? null, sev: o.sev || 2,
      desc: o.desc || null, named: !!o.named, witnesses: [], reports: [], status: 'unreported', police: [], ems: [], coroner: null, caseId: o.caseId ?? null, open: true, evidence: [] }; Lf.inc.push(I); if (Lf.inc.length > 60) Lf.inc.splice(0, Lf.inc.findIndex(i => !i.open) + 1 || 1); log(`incident #${I.id} ${type}`); }
  else { if (!I.types.includes(type)) I.types.push(type); if ((o.sev || 0) > I.sev) { I.sev = o.sev; I.type = type; } if (o.caseId != null && I.caseId == null) I.caseId = o.caseId; }
  for (const v of [].concat(o.victim ?? [])) if (v != null && !I.victims.includes(v)) I.victims.push(v);
  if (o.named) I.named = true; return I; }

// ---------- perception (§37): who could know, given distance, light, sound, sight lines, and what they were doing ----------
// ev: { kind, x, z, inc, actor: 'player'|id, victim, loud (m of sound), sight (m of sight), weapon }
const SEVERE = new Set(['gunshot', 'shooting', 'murder', 'death', 'stabbing', 'body', 'assault-ko', 'carjack', 'hit', 'invasion']);
const MID = new Set(['assault', 'robbery']); // violence against a person that nobody could mistake for anything else
export function perceive(ev) { const night = sunInfo().night > .5; const sightR = (ev.sight ?? 38) * (night ? .55 : 1); const R = Math.max(sightR, ev.loud || 0); const out = [];
  const I0 = ev.inc != null ? incById(ev.inc) : null;
  for (const o of host.observers(ev.x, ev.z, R)) { const c = o.cit; if (!c || c.id === ev.victim || c.id === ev.actor || !conscious(c)) continue;
    const prev = I0 ? I0.witnesses.find(w => w.id === c.id) : null;
    if (ev.again && prev && !(ev.escalate && !prev.sev && SEVERE.has(ev.kind))) continue; /* a body on the ground is news once per person; a fight that turns into a knockout is news again */ const d = Math.hypot(o.x - ev.x, o.z - ev.z);
    let saw = false, heard = false;
    if (d < sightR && (o.indoor === ev.indoor || ev.indoor == null)) { const ang = Math.abs(Math.atan2(Math.sin(Math.atan2(ev.x - o.x, ev.z - o.z) - (o.rot || 0)), Math.cos(Math.atan2(ev.x - o.x, ev.z - o.z) - (o.rot || 0))));
      const fov = ang < 1.92; /* ~110° each side: what's in front and to the side */ const attn = o.busy === 'phone' ? .45 : o.busy === 'talk' ? .7 : 1;
      if ((fov || d < 4) && host.los(o.x, o.z, ev.x, ev.z) && Math.random() < attn * (1 - d / sightR * .5)) saw = true; }
    if (!saw && ev.loud && d < ev.loud) heard = (c.job === 'officer' && d < ev.loud * .75 && host.los(o.x, o.z, ev.x, ev.z)) || Math.random() < 1 - d / ev.loud * .4; /* a trained officer close by, with nothing in the way, doesn't miss a fight */
    if (!saw && !heard) continue; const p = { cit: c, o, d, saw, heard }; out.push(p); witness(ev, p); }
  return out; }
// A perceiver commits it to memory and to the incident, then decides what to do (one decision table for everyone).
function witness(ev, p) { const c = p.cit, I = ev.inc != null ? incById(ev.inc) : null;
  const perp = ev.actor === 'player' ? (p.saw ? (S.masked ? 'desc:' + N.description().key : 'player') : null) : ev.actor ?? null;
  const had = I ? I.witnesses.find(w => w.id === c.id) : null; if (I && !had) I.witnesses.push({ id: c.id, saw: p.saw, heard: p.heard, perp, t: gmin(), sev: SEVERE.has(ev.kind) || !!ev.weapon, officer: c.job === 'officer' });
  else if (had) { had.sev = had.sev || SEVERE.has(ev.kind); if (p.saw && !had.saw) { had.saw = true; had.perp = perp; } }
  if (SEVERE.has(ev.kind) || p.saw) note(c, p.saw ? `saw ${ev.what || ev.kind}` : `heard ${ev.what || ev.kind}`, { kind: 'witness', inc: ev.inc ?? null, perp });
  const act = decide(c, ev, p); p.action = act; host.react(c, act, ev, p);
  if (act.why) note(c, act.why, { kind: 'witness', inc: ev.inc ?? null, perp }); if (act.alertSet && I) { I.setAlerted = I.setAlerted || []; if (!I.setAlerted.includes(c.gang)) I.setAlerted.push(c.gang); }
  if (act.call != null && I) schedule(act.call, 'call', { by: c.id, inc: I.id, about: ev.kind, saw: p.saw });
  return act; }
// The decision table (§34 Integration: one brain, many bodies). Returns { kind, call: delay in game minutes | null }.
export function decide(c, ev, p) { return factionLayer(c, ev, p, decideBase(c, ev, p)); }
function decideBase(c, ev, p) { const D = dials(c), sev = SEVERE.has(ev.kind) || ev.weapon; const knowsVictim = ev.victim != null && (c.partner === ev.victim || (c.kin || []).some(k => k.id === ev.victim) || (c.home === cit(ev.victim)?.home));
  const officer = c.job === 'officer', medic = ['paramedic', 'nurse', 'medic'].includes(c.job), hurt = !canAct(c);
  // a stable per-person roll so the same person behaves consistently, mixed with a little of the moment
  const k = ((hash2(c.id, Math.floor(gmin())) >>> 0) % 1000) / 1000 * .35 + ((c.id * 2654435761 >>> 0) % 1000) / 1000 * .65;
  if (hurt) return { kind: 'flee', call: D.conscience > .5 ? 2 + k * 4 : null };
  if (officer && ev.kind !== 'body') return { kind: 'respond', call: 0 }; // an officer who sees it acts and radios it in at once
  const danger = ev.weapon || ev.kind === 'gunshot' || ev.kind === 'shooting';
  if (danger) { // a gun changes everything: Nerve decides whether you freeze, run, or move toward it
    if (knowsVictim && D.nerve > .55) return { kind: 'help', call: .5 }; if (D.nerve > .8 && D.heat > .6 && !p.heard) return { kind: 'confront', call: 2 };
    return { kind: D.nerve < .35 ? 'flee' : 'shelter', call: D.conscience > .3 || p.saw ? 1 + k * 3 : null }; }
  if (ev.kind === 'invasion') return D.heat > .6 && D.nerve > .55 ? { kind: 'confront', call: 1 } : { kind: 'shelter', call: .5 }; // a stranger in your home: stand your ground or lock yourself in and call
  if (ev.kind === 'body' || ev.kind === 'death' || ev.kind === 'down') { // someone lying on the ground
    if (medic || knowsVictim || D.conscience > .62) return { kind: 'help', call: .3 + k };
    if (D.conscience > .35) return { kind: 'watch', call: 1 + k * 3 }; return { kind: D.nerve < .4 ? 'flee' : 'ignore', call: k < .3 ? 4 : null }; }
  if (knowsVictim) return D.heat > .5 && D.nerve > .45 ? { kind: 'confront', call: 1 } : { kind: 'help', call: .5 };
  if (sev) { if (D.heat > .7 && D.pride > .55 && D.nerve > .5 && k > .5) return { kind: 'confront', call: D.conscience > .5 ? 2 : null };
    if (D.nerve < .3) return { kind: 'flee', call: D.conscience > .4 ? 2 + k * 4 : null }; if (k > .7 && D.conscience < .5) return { kind: 'film', call: null };
    return { kind: 'watch', call: D.conscience > .3 ? 1 + k * 3 : null }; }
  // someone hitting another person in front of you: not a gunfight, not nothing. The honest and the scared call it in,
  // the hot-headed step in, a few film it, and plenty decide it isn't their business (§34: the dials decide, not a dice roll)
  if (MID.has(ev.kind)) { if (!p.saw) return { kind: D.conscience > .65 && k > .5 ? 'watch' : 'ignore', call: D.conscience > .75 ? 3 + k * 4 : null };
    if (D.heat > .62 && D.pride > .5 && D.nerve > .5 && k > .45) return { kind: 'confront', call: D.conscience > .55 ? 2 + k * 3 : null };
    if (D.nerve < .33) return { kind: 'flee', call: D.conscience > .35 ? 2 + k * 4 : null };
    if (D.conscience > .45) return { kind: k > .75 ? 'film' : 'watch', call: 1 + k * 4 };
    return { kind: k > .7 ? 'film' : k > .35 ? 'watch' : 'ignore', call: null }; }
  // minor stuff (a shove, a lifted wallet, a car broken into): most people let it go; the honest call it in
  if (D.conscience > .7 && p.saw) return { kind: 'watch', call: 2 + k * 5 }; if (D.heat > .75 && D.pride > .6 && p.saw && k > .6) return { kind: 'confront', call: null };
  return { kind: D.nerve < .35 && p.saw ? 'flee' : 'ignore', call: null }; }

// The person who was hit is a witness to their own assault (they are never in the perceivers list: they don't need to
// notice it). Conscious victims decide, like everyone else, by temperament: most report it; people in the life (a gang,
// a hustle) and the proud-and-hot often don't; being badly hurt or knowing who did it makes a call likelier.
// o: { saw: did they see who did it (false if hit from behind / out cold first), knows: they know the attacker by name }
export function victimDecides(c, incId, o = {}) { const I = incById(incId); if (!I || !conscious(c) || c.alive === false) return null; const D = dials(c); const h = H(c);
  const perp = I.perp === 'player' ? (o.saw === false ? null : S.masked ? 'desc:' + N.description().key : 'player') : I.perp;
  const w = I.witnesses.find(q => q.id === c.id); if (!w) I.witnesses.push({ id: c.id, saw: o.saw !== false, heard: true, perp, t: gmin(), victim: true, sev: SEVERE.has(o.kind) });
  else { w.victim = true; if (perp) { w.saw = true; w.perp = perp; } }
  if (!I.victims.includes(c.id)) I.victims.push(c.id);
  if (c.job === 'officer') { schedule(.2, 'call', { by: c.id, inc: I.id, about: 'officer assaulted', saw: true }); return { call: .2, why: 'radio' }; }
  const k = ((c.id * 2654435761 >>> 0) % 1000) / 1000; let p = .4 + D.conscience * .45 + (rank(h.state) >= rank('severe') ? .2 : rank(h.state) >= rank('hurt') ? .08 : 0) + (o.knows ? .1 : 0) + (o.repeat ? .1 : 0);
  { const A = affiliation(c, { victim: c.id, actor: I.perp }); // in the life: trust in the police, loyalty and who did it decide, not membership alone
    if (A.member || /hustler|dealer/i.test(c.role || c.job || '')) p -= (1 - A.trust) * .55 + (A.member ? A.loyalty * .15 : 0); if (A.offenderSet || A.offenderFamily) p -= .3; if (A.informant) p += .35; }
  if (D.heat > .7 && D.pride > .6) p -= .25; // handle it themselves
  if (k < p) { const at = 1 + (1 - D.nerve) * 2 + k * 3; schedule(at, 'call', { by: c.id, inc: I.id, about: I.type, saw: true, victim: true }); note(c, 'decided to call the police', { kind: 'victim', inc: I.id, perp }); return { call: at }; }
  note(c, D.heat > .6 ? 'decided to settle it themselves' : 'decided not to call the police', { kind: 'victim', inc: I.id, perp }); return { call: null }; }

// A warrant is served by people, not by a prompt: a police unit drives to the address on file and looks for the
// suspect there. (The renderer puts the crew on the street; they only approach someone they can actually see.)
export function serveWarrant(caseId, lot, kind) { const Lt = M.lots[lot]; if (!Lt || !Lt.door) return null; const open = L().inc.find(i => i.open && i.warrant && i.caseId === caseId); if (open) return open;
  const I = incident('Arrest warrant', { x: Lt.door.x + Lt.door.nx * 3, z: Lt.door.z + Lt.door.nz * 3, where: Lt.name, district: Lt.district, lot: null, perp: 'player', sev: 2, caseId, named: true, fresh: true });
  I.warrant = true; I.about = kind; I.reports.push({ by: 'court', t: gmin(), what: 'warrant' }); I.status = 'reported'; I.reportedAt = gmin(); log(`warrant #${I.id} for case ${caseId} → ${Lt.name}`); dispatch(I); return I; }

// ---------- scheduled reactions (event-driven: a list of due times, not a sweep) ----------
export function schedule(dt, what, data) { L().pend.push({ ...data, at: gmin() + dt, what }); }
// An emergency report. The first actionable report starts dispatch (§12 Dispatch: "the first request with a usable location").
export function report(incId, by, o = {}) { const I = incById(incId); if (!I || !I.open) return null; const c = by != null && by !== 'player' ? cit(by) : null;
  if (c && !conscious(c)) return null; I.reports.push({ by, t: gmin(), what: o.what || I.type });
  if (c) { note(c, `called ${I.dead.length ? 'in a body' : 'it in'} (${I.type.toLowerCase()})`, { kind: 'report', inc: I.id }); host.called(c, I); }
  // the caller's description goes into the case: a name only if they actually knew who it was
  const w = I.witnesses.find(q => q.id === by); if (w && w.saw && w.perp) { if (w.perp === 'player') I.named = true; else if (!I.desc && String(w.perp).startsWith('desc:')) I.desc = w.perp.slice(5); }
  if (I.caseId != null) { const cs = (S.cases || []).find(x => x.id === I.caseId); if (cs) { addEvidence(cs, w && w.saw ? 1 : .4, w && w.saw ? 'report: eyewitness' : 'report');  if (I.named && w && w.perp === 'player') cs.named = true; cs.reported = true; } }
  const first = I.status === 'unreported'; if (first) { I.status = 'reported'; I.reportedAt = gmin(); log(`incident #${I.id} reported by ${by === 'player' ? 'the player' : c ? c.name : by}`); }
  dispatch(I); return I; }

// ---------- responders: police cars from the precincts, ambulances from the hospitals, the medical examiner ----------
function mkUnits() { const U = []; for (const Lt of M.lots) { if (!Lt.door) continue; const roster = job => citizens.filter(c => c.work === Lt.id && c.job === job).map(c => c.id);
    const at = { x: Lt.door.x + Lt.door.nx * 6, z: Lt.door.z + Lt.door.nz * 6 };
    if (Lt.type === 'precinct') { const ro = roster('officer'); for (let k = 0; k < 2; k++) U.push({ id: `P${Lt.id}-${k}`, kind: 'police', home: Lt.id, name: `${Lt.name} car ${k + 1}`, crew: ro.slice(k * 2, k * 2 + 2), state: 'available', ...at, inc: null }); }
    if (Lt.type === 'hospital' || Lt.type === 'clinic') { const ro = roster('paramedic'); for (let k = 0; k < (Lt.type === 'hospital' ? 2 : 1); k++) U.push({ id: `A${Lt.id}-${k}`, kind: 'ems', home: Lt.id, name: `${Lt.name} ambulance ${k + 1}`, crew: ro.slice(k * 2, k * 2 + 2).length ? ro.slice(k * 2, k * 2 + 2) : ro.slice(0, 1), state: 'available', ...at, inc: null, clinic: Lt.type === 'clinic' }); }
    if (Lt.name === 'Exchange General') U.push({ id: `ME${Lt.id}`, kind: 'coroner', home: Lt.id, name: 'Medical Examiner van', crew: roster('nurse').slice(0, 1), state: 'available', ...at, inc: null }); }
  return U; }
export function units() { const Lf = L(); if (!Lf.units) Lf.units = mkUnits(); return Lf.units; }
const SPEED = { police: 15, ems: 14, coroner: 11 }; const LIGHTS = new Set(['enroute', 'transporting']); // lights and sirens: ×1.5
export const unitSpeed = u => SPEED[u.kind] * (LIGHTS.has(u.state) && u.kind !== 'coroner' ? 1.5 : 1);
const fit = id => { const c = cit(id); return c && canAct(c) && !(c.duty && c.duty.state === 'injured'); }; // a crew member who can work today
function nearestFree(kind, x, z) { let b = null, bd = 1e18; for (const u of units()) { if (u.kind !== kind || !(u.state === 'available' || u.state === 'patrol') || host.engaged(u)) continue; if (u.crew.length && !u.crew.some(fit)) continue; const d = Math.hypot(u.x - x, u.z - z); if (d < bd) { bd = d; b = u; } } return b; }
export function dispatch(I) { if (!I.open || I.status === 'unreported') return; I.types = I.types || [I.type];
  const crime = !!I.perp || I.dead.length > 0 || /assault|homicide|murder|shoot|robbery|burglary|carjack|theft/i.test(I.type);
  const want = /police officer/i.test(I.types.join(' ')) || I.backup ? 2 : 1; // an officer assaulted: every car close by comes
  while (crime && I.police.length < want) { const u = nearestFree('police', I.x, I.z); if (u) assign(u, I, 'scene'); else { I.queued = true; break; } }
  // one ambulance per living casualty who isn't already with a crew
  for (const v of I.victims) { const c = cit(v), s = health(c).state; if (!['hurt', 'severe', 'down', 'out', 'critical'].includes(s) || I.ems.some(e => e.patient === v)) continue; if (s === 'hurt' && I.ems.length) continue;
    const u = nearestFree('ems', I.x, I.z); if (u) { assign(u, I, 'patient', v); I.ems.push({ unit: u.id, patient: v }); } else I.queued = true; }
  if (I.dead.length && !I.coroner && (I.police.length || !crime)) { const u = nearestFree('coroner', I.x, I.z); if (u) { assign(u, I, 'body', I.dead[0]); I.coroner = u.id; } else I.queued = true; }
  if (I.status === 'reported' && (I.police.length || I.ems.length)) I.status = 'responding'; }
function assign(u, I, job, patient = null) { u.from = u.state === 'patrol' ? 'patrol' : 'station'; u.state = 'enroute'; u.inc = I.id; u.job = job; u.patient = patient; u.t0 = gmin(); u.dest = sceneSpot(I); u.route = route(u.x, u.z, u.dest.x, u.dest.z); u.ri = 0;
  if (u.kind === 'police') I.police.push(u.id); for (const id of u.crew) { if (!fit(id)) continue; const c = cit(id); c.duty = { state: 'responding', inc: I.id, unit: u.id, busy: true }; touch(c); }
  log(`${u.name} → #${I.id} (${job})`); host.unit(u, 'enroute'); }
// where a vehicle stops for a scene: the nearest point on the road, a few metres short of the incident
function sceneSpot(I) { const n = M.nearestNode(I.x, I.z); const [nx, nz] = M.parseNode(n); return { x: nx + (I.x - nx) * .35, z: nz + (I.z - nz) * .35 }; }
// shortest road path (Dijkstra over the road grid) → [[x,z]...]
export function route(ax, az, bx, bz) { const a = M.nearestNode(ax, az), b = M.nearestNode(bx, bz); if (!a || !b) return [[bx, bz]]; const dist = new Map([[a, 0]]), prev = new Map(), done = new Set(), hp = [[0, a]];
  const push = e => { hp.push(e); let i = hp.length - 1; while (i) { const p = (i - 1) >> 1; if (hp[p][0] <= hp[i][0]) break; [hp[p], hp[i]] = [hp[i], hp[p]]; i = p; } };
  const pop = () => { const top = hp[0], last = hp.pop(); if (hp.length) { hp[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < hp.length && hp[l][0] < hp[m][0]) m = l; if (r < hp.length && hp[r][0] < hp[m][0]) m = r; if (m === i) break; [hp[m], hp[i]] = [hp[i], hp[m]]; i = m; } } return top; };
  while (hp.length) { const [ud, u] = pop(); if (done.has(u)) continue; done.add(u); if (u === b) break; const [ux, uz] = M.parseNode(u); for (const v of M.nodes.get(u) || []) { if (done.has(v)) continue; const [vx, vz] = M.parseNode(v); const nd = ud + Math.hypot(vx - ux, vz - uz); if (nd < (dist.get(v) ?? 1e18)) { dist.set(v, nd); prev.set(v, u); push([nd, v]); } } }
  const path = []; let cur = b; while (cur && cur !== a) { path.unshift(M.parseNode(cur)); cur = prev.get(cur); } path.unshift(M.parseNode(a)); path.push([bx, bz]); return path; }
export const routeLen = p => { let d = 0; for (let i = 1; i < p.length; i++) d += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return d; };

// Advance a unit along its route (far simulation; the renderer moves units it is drawing and sets u.drawn = true).
function travel(u, dt) { if (u.drawn) return u.arrived; let left = unitSpeed(u) * dt; while (left > 0 && u.ri < u.route.length) { const [tx, tz] = u.route[u.ri]; const d = Math.hypot(tx - u.x, tz - u.z); if (d <= left) { u.x = tx; u.z = tz; left -= d; u.ri++; } else { u.x += (tx - u.x) / d * left; u.z += (tz - u.z) / d * left; left = 0; } } return u.ri >= u.route.length; }
// What a crew does on scene runs on real-time timers whether or not anyone is watching; the renderer animates the phases.
const T = { police: { investigate: 70, secure: 40, warrant: 35 }, ems: { assess: 8, treat: 35, load: 10 }, coroner: { collect: 45 }, handoff: 12, restock: 20 };
function stepUnit(u, dt) { const I = u.inc != null ? incById(u.inc) : null; u.tt = (u.tt || 0) + dt;
  const go = (state, dest) => { u.state = state; u.tt = 0; if (dest) { u.dest = dest; u.route = route(u.x, u.z, dest.x, dest.z); u.ri = 0; u.arrived = false; } host.unit(u, state); };
  switch (u.state) {
    case 'enroute': if (travel(u, dt)) { u.arrived = false; go('onscene'); log(`${u.name} on scene #${u.inc}`); if (I && I.status === 'responding') I.status = 'onscene'; } break;
    case 'onscene': // crew out of the vehicle, vehicle secured
      if (u.kind === 'police') { if (I && I.warrant) { if (u.tt > T.police.warrant) { I.served = 'nobody home'; I.open = false; I.status = 'closed'; returnHome(u); } break; }
        if (u.tt > T.police.investigate) { if (I) { statements(I, u); if (I.dead.length && !I.coroner) dispatch(I); } go('securing'); } }
      else if (u.kind === 'ems') { const c = u.patient != null ? cit(u.patient) : null; if (!c) { go('clearing'); break; } const s = health(c).state;
        if (s === 'dead') { note(c, 'pronounced dead at the scene', { kind: 'record' }); if (I) { if (!I.dead.includes(c.id)) I.dead.push(c.id); dispatch(I); } go('clearing'); break; }
        if (u.tt > T.ems.assess) { setState(c, 'care', 'paramedics treating'); H(c).care = u.id; if (c.job === 'officer') offDuty(c, 'receiving medical help'); go('treating'); } }
      else if (u.kind === 'coroner') { const ok = !I || !I.police.length || I.police.some(id => { const p = units().find(x => x.id === id); return p && p.state !== 'enroute' && p.state !== 'onscene'; }); if (ok && u.tt > 5) go('collecting'); }
      break;
    case 'treating': if (u.tt > T.ems.treat) { const c = cit(u.patient); const h = H(c); if (h.state === 'dead') { go('clearing'); break; }
        const minor = !h.bleed && (h.wounds || []).every(w => w.kind === 'blunt') && !(h.out > 0); // a black eye and a sore jaw: patched up, released
        if (minor && conscious(c)) { setState(c, 'hurt', 'treated on scene'); note(c, 'treated by paramedics at the scene', { kind: 'care' }); if (c.job === 'officer') offDuty(c, 'off duty injured'); host.body(c, 'released'); go('clearing'); break; }
        if (c.job === 'officer') offDuty(c, 'transported'); setState(c, 'transport', 'loaded'); h.with = u.id; host.body(c, 'loaded'); const hosp = nearestHospital(u.x, u.z, u.clinic); go('transporting', door(hosp)); u.to = hosp.id; } break;
    case 'transporting': if (travel(u, dt)) { const c = cit(u.patient); const h = H(c); const Lt = M.lots[u.to]; if (h.state !== 'dead') { admit(c, Lt); } go('handoff'); } break;
    case 'handoff': if (u.tt > T.handoff) { const I2 = I; if (I2) { const e = I2.ems.find(e => e.unit === u.id); if (e) e.done = true; } returnHome(u); } break;
    case 'securing': if (u.tt > T.police.secure && (!I || !I.dead.length || I.recovered || !I.coroner || I.coroner && units().find(x => x.id === I.coroner)?.state !== 'onscene')) returnHome(u); break;
    case 'collecting': if (u.tt > T.coroner.collect) { for (const id of (I ? I.dead : [u.patient])) { const c = cit(id); if (c && !H(c).recovered) { H(c).recovered = true; H(c).where = u.home; c.down = null; host.body(c, 'recovered'); note(c, 'body recovered by the Medical Examiner', { kind: 'record' }); } } if (I) I.recovered = true; returnHome(u); } break;
    case 'clearing': if (u.tt > 6) returnHome(u); break;
    case 'returning': if (travel(u, dt)) { u.state = 'available'; u.inc = null; u.job = null; u.patient = null; for (const id of u.crew) { const c = cit(id); if (c && c.duty && c.duty.unit === u.id && c.duty.state !== 'injured') c.duty = { state: 'on duty', busy: false }; } host.unit(u, 'available'); closeIfDone(I); } break;
  } }
function returnHome(u) { const Lt = M.lots[u.home]; u.state = 'returning'; u.tt = 0; const d = door(Lt); u.route = route(u.x, u.z, d.x, d.z); u.ri = 0; u.arrived = false; host.unit(u, 'returning'); for (const id of u.crew) { const c = cit(id); if (c && c.duty && c.duty.unit === u.id && c.duty.state !== 'injured') { c.duty.state = 'returning'; } } }
function closeIfDone(I) { if (!I || !I.open) return; const busy = units().some(u => u.inc === I.id); const pending = I.victims.some(v => ['down', 'out', 'critical', 'care', 'transport'].includes(health(cit(v)).state)) || I.dead.some(d => !H(cit(d)).recovered); if (!busy && !pending) { I.open = false; I.status = 'closed'; log(`incident #${I.id} closed`); } }
const door = Lt => ({ x: Lt.door.x + Lt.door.nx * 6, z: Lt.door.z + Lt.door.nz * 6 });
export function nearestHospital(x, z, clinicOK = false) { let b = null, bd = 1e18; for (const Lt of M.lots) { if (!(Lt.type === 'hospital' || clinicOK && Lt.type === 'clinic') || !Lt.door) continue; const d = Math.hypot(Lt.door.x - x, Lt.door.z - z); if (d < bd) { bd = d; b = Lt; } } return b; }
// Police on scene take statements: each witness who saw adds to the case; the case gets the best description anyone gave
function statements(I, u) { let n = 0; for (const w of I.witnesses) { const c = cit(w.id); if (!c || !conscious(c)) continue; n++; if (w.saw && w.perp === 'player') I.named = true; if (w.saw && w.perp && String(w.perp).startsWith('desc:') && !I.desc) I.desc = String(w.perp).slice(5); }
  I.statements = n; I.processed = true; I.evidence.push(...(I.dead.length ? ['body', 'scene photographs'] : []), ...(n ? [`${n} statement${n > 1 ? 's' : ''}`] : []));
  if (I.caseId != null) { const cs = (S.cases || []).find(x => x.id === I.caseId); if (cs) { addEvidence(cs, n * .6 + (I.dead.length ? 1.5 : 0), 'statements');  if (I.named) cs.named = true; } } log(`#${I.id} statements: ${n}`); }
// Hospital: the patient keeps their file, their wounds, and a recovery clock (§41: recovery is a state, not a reset)
function admit(c, Lt) { const h = H(c); setState(c, 'hospital', 'admitted to ' + Lt.name); h.where = Lt.id; h.bleed = null; h.out = 0; h.care = null;
  const days = (h.wounds || []).reduce((a, w) => a + (w.kind === 'gunshot' ? (w.zone === 'limb' ? 2 : 5) : w.kind === 'vehicle' ? 3 : .5), 0); h.until = gmin() + Math.max(.4, days) * 1440; note(c, `admitted to ${Lt.name}`, { kind: 'care' }); c.down = null; }

// ---------- the clock: bleeding, waking, recovering, reports coming due ----------
let acc = 0;
export function update(dt) { const Lf = L(); const now = gmin(), dm = Math.max(0, now - (Lf.lastT ?? now)); Lf.lastT = now;
  // health clocks for the people who have one running
  for (let i = Lf.active.length - 1; i >= 0; i--) { const c = cit(Lf.active[i]); if (!c || !c.health) { Lf.active.splice(i, 1); continue; } const h = c.health;
    if (h.state === 'critical' || (h.bleed != null && ['severe', 'down', 'hurt'].includes(h.state))) { const rate = h.state === 'care' ? 0 : h.pressure ? .5 : h.where && M.lots[h.where]?.type === 'clinic' ? .25 : 1; h.bleed -= dm * rate;
      if (h.bleed <= 0) { die(c, 'blood loss', { inc: h.inc }); host.body(c, 'died'); continue; } if (h.state !== 'critical' && h.bleed < 12) setState(c, 'critical', 'blood loss'); }
    if (h.state === 'out') { h.out -= dm; if (h.out <= 0) wake(c); }
    if (h.state === 'transport' && h.bleed != null) { h.bleed -= dm * .25; if (h.bleed <= 0) { die(c, 'died in the ambulance', { inc: h.inc }); continue; } } // the crew keeps it slow on the ride (§41: death in care is real)
    if (h.state === 'hospital' && now >= (h.until || 0)) { setState(c, 'recovering', 'discharged'); h.until = now + 3 * 1440; h.where = null; note(c, 'discharged from hospital', { kind: 'care' }); }
    else if (h.state === 'recovering' && now >= (h.until || 0)) { setState(c, 'ok', 'recovered'); h.wounds = []; }
    else if (h.state === 'hurt' && now - (h.since || now) > 6 * 60 && !h.bleed) setState(c, 'ok', 'mended');
    if (['ok', 'dead'].includes(h.state) && !(h.state === 'dead' && !h.recovered) && !(c.duty && c.duty.state === 'injured')) Lf.active.splice(i, 1); } // an officer off duty hurt stays tracked until they're back
  // reports and other reactions coming due
  for (let i = Lf.pend.length - 1; i >= 0; i--) { const p = Lf.pend[i]; if (p.at > now) continue; Lf.pend.splice(i, 1); const c = p.by != null ? cit(p.by) : null;
    if (p.what === 'call') { if (c && conscious(c) && c.alive !== false) { const I = incById(p.inc); if (I && I.reports.length >= 3 && !p.saw && Math.random() < .85) { note(c, 'figured someone had already called it in', { kind: 'witness', inc: p.inc }); continue; } report(p.inc, p.by, { what: p.about }); } }
    else if (p.what === 'discover') discoverBurglary(p.lot); }
  // units with work to do
  acc += dt; for (const u of units()) if (u.state !== 'available' && u.state !== 'patrol') stepUnit(u, dt);
  // queued requests retry when a unit frees up
  if (acc > 1) { acc = 0; for (const I of Lf.inc) if (I.open && I.queued) { I.queued = false; dispatch(I); } } }
// Waking up: the body gets back up with everything that happened still in the file (§7.2 / brief: memory survives)
export function wake(c) { const h = H(c); const st = h.bleed != null ? 'severe' : 'hurt'; setState(c, st, 'came to'); h.out = 0; h.assess = assess(c); host.body(c, 'woke');
  const lost = h.lostWhileOut || []; if (lost.length) { note(c, `woke up robbed (${lost.join(', ')})`, { kind: 'victim', inc: h.inc, perp: null }); h.lostWhileOut = []; }
  if (c.job === 'officer') onOfficerWakes(c);
  else if (h.inc != null) { const I = incById(h.inc); const D = dials(c); if (I && I.status === 'unreported' && (D.conscience > .35 || lost.length)) schedule(1 + Math.random() * 3, 'call', { by: c.id, inc: I.id }); } }
// Coming to (Phase 3 §5): what this person can tell, right now, from where they lie — their own body, what they still
// carry, who they can see. Only what they perceive: an attacker they never saw stays unknown; one who left is not 'near'.
export function assess(c) { const h = H(c), wounds = h.wounds || [], A = host.around(c) || {}, at = A.attacker || null;
  const mem = (c.mem || []).filter(m => m.inc === h.inc && m.kind === 'victim'); const known = mem.map(m => m.perp).find(p => p === 'player' || String(p || '').startsWith('desc:') || typeof p === 'number') ?? null;
  const a = { injuries: wounds.map(w => w.kind + (w.zone ? ':' + w.zone : '')), severe: h.bleed != null || wounds.some(w => w.kind !== 'blunt'), mobile: canAct(c) || h.state === 'severe',
    weapon: c.job === 'officer' ? !!sidearm(c) : null, canDefend: canAct(c) && (c.job !== 'officer' || !!sidearm(c)) && dials(c).nerve > .4,
    attackerKnown: known, attackerNear: !!(at && at.seen && at.d < 30), officersNear: A.officers || 0,
    needMedical: true /* knocked out or worse: every one of them gets looked at */, needAssist: c.job === 'officer' ? !(A.officers > 0) || !!(at && at.seen && at.d < 30) || !sidearm(c) : false, t: gmin() };
  return a; }
// An officer who was put down does not go back to patrol: they radio it in from where they are, wait for the ambulance
// and backup, and stay off the street until they have healed (brief Phase 3 §5)
function onOfficerWakes(c) { const h = H(c); const I = h.inc != null ? incById(h.inc) : null; const a = h.assess || assess(c); const perp = a.attackerKnown;
  offDuty(c, a.needAssist ? 'requesting assistance' : 'awaiting medical', I ? I.id : null); c.duty.assess = a; c.duty.suspect = perp === 'player' ? 'player' : String(perp || '').startsWith('desc:') ? 'desc' : null;
  note(c, perp ? 'came to after being assaulted on duty' : 'came to on the ground; never saw who did it', { kind: 'victim', inc: I ? I.id : null, perp: perp ?? null });
  if (!a.weapon) note(c, 'their service pistol is gone', { kind: 'victim', inc: I ? I.id : null });
  if (I) { if (a.needAssist) I.backup = true; report(I.id, c.id, { what: a.needAssist ? 'officer down, requesting assistance' : 'officer down' }); } }

// ---------- burglary: owners discover what's gone (§29, §13 of the brief) ----------
export function burgled(lot, items) { const P = homeProps(lot); P.burgled = P.burgled || { t: gmin(), items: [], discovered: false }; P.burgled.items.push(...items.map(i => i.name)); }
export function discoverBurglary(lotId) { const P = L().props[lotId]; if (!P || !P.burgled || P.burgled.discovered) return; P.burgled.discovered = true; const Lt = M.lots[lotId];
  const owner = P.residents.map(cit).find(c => c && conscious(c) && c.alive !== false); const I0 = P.burgled.inc != null ? incById(P.burgled.inc) : null; if (I0 && owner && !I0.victims.includes(owner.id)) I0.victims.push(owner.id); const I = I0 && I0.open ? I0 : incident('Burglary', { x: Lt.door.x, z: Lt.door.z, where: Lt.name, district: Lt.district, lot: lotId, sev: 3, victim: owner ? owner.id : null, perp: P.burgled.perp ?? null, caseId: P.burgled.caseId ?? null });
  if (owner) { note(owner, `came home to a break-in (${P.burgled.items.slice(0, 3).join(', ')} gone)`, { kind: 'victim', inc: I.id }); report(I.id, owner.id, { what: 'burglary' }); } }
// called each game hour by the host: residents coming home find a burgled place
export function hourTick(state) {
  // nobody called it in: a body in the street is found by whoever walks past next (a dog walker, a delivery driver)
  for (const I of L().inc) { if (!I.open || I.status !== 'unreported' || gmin() - I.t < 25) continue; const down = [...I.victims, ...I.dead].some(v => isDown(cit(v)));
    if (!down || Math.random() > (I.lot != null ? .25 : .45)) continue; const pool = citizens.filter(c => c.alive !== false && canAct(c) && c.age >= 18 && !I.victims.includes(c.id) && !c.body); const f = pool[(Math.random() * pool.length) | 0];
    if (f) { I.witnesses.push({ id: f.id, saw: false, heard: false, found: true, t: gmin() }); note(f, `found someone ${I.dead.length ? 'dead' : 'hurt'} (${I.where || 'the street'})`, { kind: 'witness', inc: I.id }); report(I.id, f.id, { what: I.dead.length ? 'body found' : 'person down' }); } }
  // officers hurt on duty stay off patrol until they've healed; the memory of who did it stays in their file
  for (const id of L().active) { const c = cit(id); if (!c || !c.duty || c.duty.state !== 'injured') continue; const st = health(c).state, ph = c.duty.phase;
    if (['requesting assistance', 'awaiting medical'].includes(ph) && canAct(c) && gmin() - (c.duty.at || 0) > 90) offDuty(c, 'off duty injured'); // nobody came: they get themselves seen and go off shift
    if (ph === 'transported' && st === 'recovering') offDuty(c, 'off duty injured');
    if (ph === 'off duty injured' && st === 'ok' && gmin() - (c.duty.since || 0) > 240) offDuty(c, 'returning to duty');
    else if (ph === 'returning to duty' && st === 'ok' && gmin() - (c.duty.at || 0) > 60) { c.duty = { state: 'on duty', busy: false, suspect: c.duty.suspect, trail: [...(c.duty.trail || []), 'on duty'].slice(-12) }; note(c, 'back on duty', { kind: 'record' }); } } for (const id in L().props) { const P = L().props[id]; if (!P.burgled || P.burgled.discovered) continue; if (P.residents.some(r => state(cit(r)) === 'home')) schedule(Math.random() * 20, 'discover', { lot: +id }); } }
