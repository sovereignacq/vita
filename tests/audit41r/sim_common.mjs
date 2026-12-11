// Phase 4.1R audit helpers (simulation findings). Headless: loads the real game modules (people, sim, life, clock) the way
// tests/phase4_family.mjs and tests/life_core.mjs do. Math.random is replaced by a seeded generator BEFORE the modules load,
// so every script is deterministic. Nothing here changes game code.
// Seeds (R0): each script passes its own fixed seed; the environment variable VITA_SEED, when set, overrides every seed in
// every script (one seed for the whole run). Unset = the script's documented default. tests/seed.mjs uses the same generator.
export const ENV_SEED = process.env.VITA_SEED != null && process.env.VITA_SEED !== '' ? Number(process.env.VITA_SEED) >>> 0 : null;
export const seedOf = seed => ENV_SEED != null ? ENV_SEED : seed;
export function seededRandom(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function seedRandom(seed = 12345) { const s = seedOf(seed); Math.random = seededRandom(s); globalThis.__vitaSeed = s; return s; }
export function memStorage(init) { const mem = new Map(init || []); return { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i] ?? null, get length() { return mem.size; }, clear: () => mem.clear(), _mem: mem }; }
export const LOOK = { skin: '#8d5524', hair: '#111111', hairStyle: 'short', top: '#334455', pants: '#222222', shoes: '#111111', height: 1, build: 1, fem: false };
export const file = (o = {}) => ({ name: 'Audit Player', age: 30, household: 'own', livelihood: 'working', circumstance: 'newintown', want: 'condo', traits: ['Loyal', 'Patient', 'Honest'], look: LOOK, hh: { pstatus: 'married', psex: 'any', kids: '0', who: 'parents', sibs: '0' }, ...o });
let CL = null; // js/clock.js, loaded by boot() AFTER the seed is installed (a static import would load sim.js unseeded)
export async function boot({ seed = 12345, pop = 2600, storage } = {}) {
  seedRandom(seed); globalThis.localStorage = storage || memStorage();
  const P = await import('../../js/people.js'); const Sim = await import('../../js/sim.js'); const LF = await import('../../js/life.js'); const M = await import('../../js/map.js');
  CL = await import('../../js/clock.js');
  P.genPopulation(pop); return { P, Sim, LF, M, C: P.citizens, CL };
}
// R0: the REAL game clock (js/clock.js, moved out of game.js unchanged), no longer a copy. makeAdvance keeps its old name and
// signature so the scripts keep working: it syncs the clock's hour counter to S.t (what game.js does on start/load) and returns
// clock.advance. The clock's hour counter is module state, so the latest makeAdvance call wins (as in the game: one clock).
export function makeAdvance(Sim, LF, P) { if (!CL) throw new Error('sim_common.makeAdvance: call boot() first (js/clock.js not loaded)');
  CL.syncHour(Sim.S.t); return function advance(mins, ctx = {}) { CL.advance(mins, ctx); }; }
// The real clock.lifeCatchUp (LF.update in 30-real-second chunks). game.js lifeSkip also lifts drawn units off the street
// first (dropUnit, renderer-only); headless there are no drawn units, so nothing is skipped by leaving that out.
export function lifeSkip(LF, mins) { if (!CL) throw new Error('sim_common.lifeSkip: call boot() first (js/clock.js not loaded)'); CL.lifeCatchUp(mins); }
export function verdict(reproduced, evidence) { console.log((reproduced ? 'REPRODUCED' : 'NOT REPRODUCED') + ' — ' + evidence); process.exit(reproduced ? 1 : 0); }
