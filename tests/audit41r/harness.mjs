// Phase 4.1R audit harness: a fake browser storage (copied from the pattern in tests/persist_core.mjs, which cannot be
// imported because it runs its suite on import), the game's real modules, and a REPRODUCED / NOT REPRODUCED verdict.
// Quota is counted like the browser does: characters of key + value. Only in-memory fakes are touched.
export const store = new Map();
export const F = { quota: Infinity, throwOn: null, onSet: null, sets: 0, log: [] };
export const used = () => { let n = 0; for (const [k, v] of store) n += k.length + v.length; return n; };
const mkErr = name => new DOMException('injected ' + name, name);
globalThis.localStorage = {
  getItem(k) { k = String(k); return store.has(k) ? store.get(k) : null; },
  setItem(k, v) { k = String(k); v = String(v); F.sets++; const n = F.throwOn && F.throwOn(k, v); if (n) { F.log.push('THROW ' + n + ' ' + k); throw mkErr(n); }
    const after = used() - (store.has(k) ? k.length + store.get(k).length : 0) + k.length + v.length; if (after > F.quota) { F.log.push('QUOTA ' + k + ' (' + after + ' > ' + F.quota + ')'); throw mkErr('QuotaExceededError'); }
    store.set(k, v); F.log.push('SET ' + k); if (F.onSet) F.onSet(k, v); },
  removeItem(k) { store.delete(String(k)); F.log.push('DEL ' + k); }, key(i) { return [...store.keys()][i] ?? null; }, get length() { return store.size; }, clear() { store.clear(); } };
const ss = new Map(); globalThis.sessionStorage = { getItem: k => ss.has(k) ? ss.get(k) : null, setItem: (k, v) => ss.set(k, String(v)), removeItem: k => ss.delete(k) };
export const raw = k => store.has(k) ? store.get(k) : null;
export const J = t => JSON.parse(t);
export const revOf = t => { try { const d = J(t); return Number.isInteger(d.rev) ? d.rev : 0; } catch (e) { return -1; } };
export const moneyOf = t => { try { return J(t).S.money; } catch (e) { return null; } };
export const clearFaults = () => { F.quota = Infinity; F.throwOn = null; F.onSet = null; F.log = []; };
export const reset = () => { store.clear(); ss.clear(); clearFaults(); };
export const P = await import('../../js/people.js');
export const Sim = await import('../../js/sim.js');
export const SV = await import('../../js/saves.js'); // the instance sim.js uses
let nInst = 0;
export const fresh = () => import(new URL('../../js/saves.js', import.meta.url).href + '?audit' + (++nInst)); // another page session (own `session`)
export const LOOK = { skin: '#8d5524', hair: '#111111', hairStyle: 'short', top: '#334455', pants: '#222222', shoes: '#111111', height: 1, build: 1, fem: false };
export const file = o => ({ name: 'Jordan Hale', age: 24, household: 'own', livelihood: 'working', circumstance: 'newintown', want: 'condo', traits: ['Loyal', 'Patient', 'Honest'], look: LOOK, hh: { pstatus: 'married', psex: 'any', kids: '0', who: 'parents', sibs: '0' }, ...o });
export const textOf = (s, f) => { const keep = Sim.S; Sim.setState(s); let t = Sim.serialize(); Sim.setState(keep); if (f) { const d = J(t); f(d); t = JSON.stringify(d); } return t; };
export const chk = raw => Sim.checkSave(raw, true); // what Sim.save passes (checkWrite)
// every stored record whose S.money equals v
export const holders = v => [...store.keys()].filter(k => { const t = store.get(k); try { const d = J(t); return d && d.S && d.S.money === v; } catch (e) { return false; } });
export function verdict(id, reproduced, lines) { for (const l of lines) console.log('  ' + l); console.log(`\n${id}: ${reproduced ? 'REPRODUCED' : 'NOT REPRODUCED'}`); process.exit(reproduced ? 1 : 0); }
