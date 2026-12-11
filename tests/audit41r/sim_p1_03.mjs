// P1-03 (Phase 4.1R audit): fired while working an overnight shift. Mirrors game.js doShift (js/game.js:1139-1143 at 4bacc22):
// skip(def.hours*60) = advance + lifeSkip, then Sim.completeShift(j). Clerk, 23:00 start, on a workday, two prior strikes.
// Also: one 23:00 shift with ZERO prior strikes, worked on time, to see whether working it is itself counted as a miss.
// Run: node tests/audit41r/sim_p1_03.mjs   — prints REPRODUCED / NOT REPRODUCED, exits 1 if reproduced.
import { boot, makeAdvance, lifeSkip, file, verdict } from './sim_common.mjs';
const { P, Sim, LF, M } = await boot({ seed: 777 });
const clerk = Sim.JOBS.find(j => j.id === 'clerk'); const venue = M.lots.find(L => clerk.venues.includes(L.type));
function setup(misses) { const S = Sim.newState(file()); Sim.setState(S); S.jobs = []; Sim.hire(S, clerk, venue, true); const j = S.jobs[0]; j.start = 23; j.misses = misses;
  let d = 3; while (!Sim.isWorkday(j, d) || !Sim.isWorkday(j, d - 1)) d++; S.t = d * 1440 + 23 * 60 - 10; // 22:50, inside the clock-in window
  j.lastPaid = d - 1; // worked yesterday's shift too (no stale miss from yesterday)
  return { S, j, d }; }
// --- case 1: two prior strikes
let { S, j, d } = setup(2); const advance = makeAdvance(Sim, LF, P);
const window = Sim.shiftWindow(j); const money0 = S.money;
advance(clerk.hours * 60, { outside: false, moving: true }); lifeSkip(LF, clerk.hours * 60);
const saved = JSON.parse(localStorage.getItem('vita_save_v2')); const savedJobs = saved.S.jobs.length, savedT = saved.S.t;
Sim.completeShift(j, false, 0); const paid = S.money - money0;
const c1 = { inWindow: window, jobsAfter: S.jobs.length, savedJobs, savedAtHour: +(savedT % 1440 / 60).toFixed(2), paid, notifyFired: !S.jobs.includes(j) };
console.log('case 1 (two prior strikes):', JSON.stringify(c1));
// --- case 2: zero prior strikes, a single on-time 23:00 shift
({ S, j, d } = setup(0)); const adv2 = makeAdvance(Sim, LF, P);
adv2(clerk.hours * 60, { outside: false, moving: true }); lifeSkip(LF, clerk.hours * 60); const missesMid = j.misses; Sim.completeShift(j, false, 0); j.misses = Math.max(0, j.misses - (j.att % 5 === 0 ? 1 : 0));
const c2 = { strikesAfterWorkedShift: j.misses, strikesAtMidnight: missesMid, lastPaid: j.lastPaid, shiftDay: d };
console.log('case 2 (no prior strikes):', JSON.stringify(c2));
verdict(c1.jobsAfter === 0 && c1.paid > 0 || c2.strikesAtMidnight > 0,
  `case 1: in clock-in window=${c1.inWindow}; mid-shift save holds ${savedJobs} job(s) (saved at ${c1.savedAtHour}h); completeShift still paid $${paid}; jobs after shift=${c1.jobsAfter} (fired while working). case 2: an on-time 23:00 shift with 0 strikes gives ${c2.strikesAtMidnight} strike(s) at midnight; lastPaid=${c2.lastPaid} credits day ${c2.lastPaid}, not the shift day ${c2.shiftDay}`);
