// Shared driver for the storyProgression reproductions (VITA-BUG-0160, 0161, 0162). Real people.js / sim.js / life.js,
// seeded before the modules load. Runs the real Sim.dayTick (which runs storyProgression) one game day at a time and hands
// each citizen's before/after to the caller. Nothing here changes game code.
import { boot, file } from './sim_common.mjs';
export async function runDays({ seed, days = 800, onDay }) {
  const env = await boot({ seed }); const { Sim, LF, C } = env;
  const S = Sim.newState(file()); Sim.setState(S); S.t = 1 * 1440 + 8 * 60; LF.update(0); const units = LF.units(); // the responder units (and their crew rosters) exist, as in a running game
  for (let d = 2; d <= days; d++) { const before = C.map(c => ({ alive: c.alive, job: c.job, work: c.work, role: c.role, status: c.status, partner: c.partner }));
    S.t = d * 1440; Sim.dayTick(); if (onDay({ d, before, ...env, S, units }) === true) return d; }
  return null; }
