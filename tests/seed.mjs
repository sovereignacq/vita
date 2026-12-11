// VITA Node test seed (Phase 4.1R step R0, VITA-BUG-0151 test side). Preload with `node --import ./tests/seed.mjs suite.mjs`
// (tests/run_all.mjs does this for every Node suite) to replace Math.random with a seeded generator BEFORE any game module
// loads. Seed: env VITA_SEED, default 1. Same generator as tests/audit41r/sim_common.mjs seedRandom. Changes no game code.
import { seededRandom } from './audit41r/sim_common.mjs';
const env = process.env.VITA_SEED;
const seed = env != null && env !== '' ? Number(env) >>> 0 : 1;
Math.random = seededRandom(seed); globalThis.__vitaSeed = seed;
