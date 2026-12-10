// VITA — world invariants (Phase 4.1B, DEC-006 decision 7).
// Cheap checks of the shared world state. They are run by tests and on demand (window.__vita.invariants()), and by an
// optional debug sampler once per real second when localStorage.vita_debug_inv === '1'. Never every frame in production.
// Each check returns { name, ok, violations: [first 5], count, dependency } — `dependency` names the defect or system the
// rule depends on, so a known open violation (VITA-BUG-0099) is reported, not hidden.
// Read-only: nothing here changes the world. The host (game.js) passes accessors so this module has no renderer imports.

const first5 = a => a.slice(0, 5);
const res = (name, v, dependency = null, extra = {}) => ({ name, ok: v.length === 0, violations: first5(v), count: v.length, dependency, ...extra });

// One street representation per citizen: a walker body, a traffic seat or the Drift driver — never two at once.
export function oneStreetBody(h) { const seen = new Map(), v = [];
  const add = (id, where) => { if (id == null || id < 0) return; const w = seen.get(id); if (w) v.push({ id, a: w, b: where }); else seen.set(id, where); };
  for (const w of h.walkers().list) if (w.cit) add(w.cit.id, 'walker');
  for (const c of h.traffic().list) for (const id of c.seats || []) add(id, 'car ' + c.id);
  const r = h.ride(); if (r && r.drv && r.st !== 'gone') add(r.drv.id, 'drift');
  return res('oneStreetBody', v, 'VITA-BUG-0099 (one body per citizen)'); }
// Interior people who are also on the street (the known VITA-BUG-0099 violation; reported separately, not hidden).
export function interiorDuplicates(h) { const I = h.interior(), v = []; if (!I || !I.people) return res('interiorDuplicates', v, 'VITA-BUG-0099');
  const street = new Set(); for (const w of h.walkers().list) if (w.cit) street.add(w.cit.id); for (const c of h.traffic().list) for (const id of c.seats || []) if (id != null) street.add(id);
  for (const p of I.people) if (p.cit && street.has(p.cit.id)) v.push({ id: p.cit.id, lot: I.lot && I.lot.id });
  return res('interiorDuplicates', v, 'VITA-BUG-0099 (interiors keep their own copies)', { known: true }); }
// Vehicle seat <-> citizen.inCar agree both ways (for the cars on the street and the Drift ride).
export function seatConsistency(h) { const C = h.citizens, v = [], cars = new Map();
  for (const c of h.traffic().list) { cars.set(c.id, c); for (const id of c.seats || []) { if (id == null) continue; const q = C[id]; if (!q) v.push({ car: c.id, id, why: 'no such citizen' }); else if (q.inCar !== c.id) v.push({ car: c.id, id, why: 'seat says in car, citizen says ' + q.inCar }); } }
  const r = h.ride();
  for (const q of C) { if (q.inCar == null) continue; if (q.inCar === 'drift') { if (!r || r.drv !== q) v.push({ id: q.id, why: 'inCar drift but not the Drift driver' }); continue; }
    const car = cars.get(q.inCar); if (!car) v.push({ id: q.id, why: 'inCar ' + q.inCar + ' is not on the street' }); else if (!(car.seats || []).includes(q.id)) v.push({ id: q.id, car: q.inCar, why: 'not in any seat of that car' }); }
  return res('seatConsistency', v, 'people.js traffic seats / TH.release'); }
// Chase officers and shooters are able to act; nobody under 18 holds a gun or chases (concept: adults only, no child targets).
export function capableActors(h) { const v = [], LF = h.LF, ch = h.chase();
  const fit = w => w && !w.ko && w.cit && w.cit.alive !== false && LF.canAct(w.cit);
  if (ch) for (const w of [ch.w, ...(ch.backup || [])]) { if (!w) continue; if (!fit(w)) v.push({ id: w.cit && w.cit.id, why: 'chasing while unable to act' }); else if (!w.cop) v.push({ id: w.cit.id, why: 'chasing but not an officer' }); }
  for (const s of h.shooters()) { const w = s.w; if (!fit(w)) v.push({ id: w && w.cit && w.cit.id, why: 'shooting while unable to act' }); else if (w.cit.age < 18) v.push({ id: w.cit.id, why: 'a minor with a gun' }); }
  const a = h.aim && h.aim(); if (a && a.cit && a.cit.age < 18) v.push({ id: a.cit.id, why: 'a child is the aim target' });
  return res('capableActors', v, 'life.js canAct; combatOK'); }
// Household: everyone recorded as living with the player has the player's home; the player's partner points back.
export function householdCoherence(h) { const S = h.S(), C = h.citizens, v = []; if (!S) return res('householdCoherence', v);
  const mem = (S.house && S.house.members) || [];
  if (S.home >= 0) for (const id of mem) { const c = C[id]; if (!c) { v.push({ id, why: 'member does not exist' }); continue; } if (c.alive === false) continue; if (c.home !== S.home) v.push({ id, why: `member lives at ${c.home}, household is ${S.home}` }); }
  if (S.partner >= 0) { const p = C[S.partner]; if (!p) v.push({ id: S.partner, why: 'partner does not exist' }); else if (p.partner !== h.PLAYER) v.push({ id: p.id, why: 'partner does not point back at the player' }); }
  return res('householdCoherence', v, 'sim.js buildHousehold / moveIn'); }
// Partners point at each other (citizen to citizen; the player is checked above).
export function reciprocalPartners(h) { const C = h.citizens, v = [];
  for (const c of C) { if (c.partner == null || c.partner < 0) continue; const o = C[c.partner]; if (!o) v.push({ id: c.id, why: 'partner does not exist' }); else if (o.partner !== c.id) v.push({ id: c.id, other: o.id, why: 'one-sided: they point at ' + o.partner }); }
  return res('reciprocalPartners', v, 'sim.js family links'); }
// A failed save keeps the last commit: if the last save failed, the main save in storage still reads back as valid.
export function saveKeepsCommit(h) { const v = [], r = h.lastSave(); if (r && r.ok === false) { const raw = h.readMain(); if (raw != null) { const c = h.checkSave(raw); if (!c.ok) v.push({ why: 'last save failed and the stored save does not read: ' + c.why }); } }
  return res('saveKeepsCommit', v, 'saves.js (full coverage in the persistence suite)'); }

// A fingerprint of everything that must not move while the world is frozen (tests compare it across real frames).
export function stateHash(h) { const S = h.S(); if (!S) return ''; let a = 0; const mix = x => { a = (a * 31 + Math.round((+x || 0) * 1000)) | 0; };
  mix(S.t); for (const k in S.needs) mix(S.needs[k]); mix(S.injury); mix(h.simNow());
  for (const w of h.walkers().list) { mix(w.g.position.x); mix(w.g.position.z); }
  for (const c of h.traffic().list) { mix(c.x); mix(c.z); }
  for (const u of h.LF.units()) { mix(u.x); mix(u.z); mix(u.tt); }
  const ch = h.chase(); if (ch) { mix(ch.t); mix(ch.lost); }
  for (const c of S.cases || []) mix(c.ev);
  for (const id of h.LF.L().active) { const q = h.citizens[id]; if (q && q.health) { mix(q.health.bleed); mix(q.health.out); } }
  mix(h.signalClock());
  return String(a); }

// Frozen time stays frozen: between two samples taken while the same holds were held, nothing simulated may change.
let lastFrozen = null;
export function frozenStill(h) { const v = [], reasons = h.holds(), frozen = reasons.length > 0;
  if (frozen) { const key = reasons.slice().sort().join(','), hash = stateHash(h);
    if (lastFrozen && lastFrozen.key === key && lastFrozen.hash !== hash) v.push({ holds: key, why: 'the world changed while frozen' }); lastFrozen = { key, hash }; }
  else lastFrozen = null;
  return res('frozenStill', v, 'game.js simStep / Pause holds'); }

export const CHECKS = [oneStreetBody, interiorDuplicates, seatConsistency, capableActors, householdCoherence, reciprocalPartners, saveKeepsCommit, frozenStill];
export function runAll(h) { const out = []; for (const f of CHECKS) { try { out.push(f(h)); } catch (e) { out.push({ name: f.name, ok: false, violations: [{ why: 'check threw: ' + String(e && e.message || e) }], count: 1, dependency: null }); } } return out; }
// Debug sampler: once per real second, only when enabled. Logs new violations (not the known interior one) once each.
let sampleT = 0; const logged = new Set();
export function sample(h, now) { if (now - sampleT < 1000) return null; sampleT = now; const out = runAll(h);
  for (const r of out) if (!r.ok && !r.known) { const k = r.name + ':' + JSON.stringify(r.violations[0]); if (!logged.has(k)) { logged.add(k); console.warn('[VITA invariant]', r.name, r.violations); } }
  return out; }
