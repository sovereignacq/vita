// Phase 4.1R audit helpers (simulation findings). Headless: loads the real game modules (people, sim, life) the way
// tests/phase4_family.mjs and tests/life_core.mjs do. Math.random is replaced by a seeded generator BEFORE the modules load,
// so every script is deterministic. Nothing here changes game code.
export function seedRandom(seed = 12345) { let s = seed >>> 0; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function memStorage(init) { const mem = new Map(init || []); return { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i] ?? null, get length() { return mem.size; }, clear: () => mem.clear(), _mem: mem }; }
export const LOOK = { skin: '#8d5524', hair: '#111111', hairStyle: 'short', top: '#334455', pants: '#222222', shoes: '#111111', height: 1, build: 1, fem: false };
export const file = (o = {}) => ({ name: 'Audit Player', age: 30, household: 'own', livelihood: 'working', circumstance: 'newintown', want: 'condo', traits: ['Loyal', 'Patient', 'Honest'], look: LOOK, hh: { pstatus: 'married', psex: 'any', kids: '0', who: 'parents', sibs: '0' }, ...o });
export async function boot({ seed = 12345, pop = 2600, storage } = {}) {
  seedRandom(seed); globalThis.localStorage = storage || memStorage();
  const P = await import('../../js/people.js'); const Sim = await import('../../js/sim.js'); const LF = await import('../../js/life.js'); const M = await import('../../js/map.js');
  P.genPopulation(pop); return { P, Sim, LF, M, C: P.citizens };
}
// Mirror of game.js advance() at HEAD 4bacc22 (js/game.js:698-701): the clock moves in ≤30-minute steps; each whole hour runs
// dayTick (at midnight), Sim.hourTick, LF.hourTick, and an automatic save every second hour. Mirrored because game.js needs a DOM.
export function makeAdvance(Sim, LF, P) { let lastHourAbs = Math.floor(Sim.S.t / 60);
  return function advance(mins, ctx = {}) { let left = mins; while (left > 0) { const step = Math.min(left, 30); Sim.needsTick(step / 60, ctx); Sim.S.t += step; left -= step;
    const ha = Math.floor(Sim.S.t / 60); while (lastHourAbs < ha) { lastHourAbs++; if (lastHourAbs % 24 === 0) Sim.dayTick(); Sim.hourTick(); LF.hourTick(c => c ? P.citizenState(c, Sim.hourOf(), Sim.dayIndex()) : null); if (lastHourAbs % 2 === 0) Sim.save(); } } }; }
// Mirror of game.js lifeSkip() (js/game.js:2219): after advance() has moved the whole clock, LF.update in 30-real-second chunks.
export function lifeSkip(LF, mins) { let s = mins * 6; while (s > 0) { const st = Math.min(s, 30); LF.update(st); s -= st; } }
export function verdict(reproduced, evidence) { console.log((reproduced ? 'REPRODUCED' : 'NOT REPRODUCED') + ' — ' + evidence); process.exit(reproduced ? 1 : 0); }
