// VITA-BUG-0161 (Phase 4.1R, R0 reproduction): a storyProgression job change (c.job = 'staff', c.work = a shop) takes an
// officer or paramedic off their job while the responder unit crew built from the roster (life.js mkUnits, saved in S.life)
// still lists them. Expected: a unit crew only lists citizens who still hold that job at that unit's station.
// Run: node tests/audit41r/sim_bug0161_roster.mjs — REPRODUCED / NOT REPRODUCED, exit 1 if reproduced.
import { runDays } from './story_common.mjs'; import { verdict } from './sim_common.mjs';
const found = [];
await runDays({ seed: 161, days: 800, onDay: ({ d, before, C, units }) => { for (const u of units) for (const id of u.crew) { const c = C[id], b = before[id];
  const need = u.kind === 'police' ? 'officer' : u.kind === 'ems' ? 'paramedic' : 'nurse';
  if (b.job === need && b.work === u.home && (c.job !== need || c.work !== u.home)) found.push({ day: d, unit: u.id, kind: u.kind, id, jobNow: c.job, workNow: c.work, unitHome: u.home, stillOnCrew: u.crew.includes(id) }); }
  return found.length >= 2; } });
console.log(JSON.stringify(found));
verdict(found.some(f => f.stillOnCrew), `${found.length} crew member(s) changed job by storyProgression and are still on their unit: e.g. ${found[0] ? `citizen ${found[0].id} on ${found[0].unit} (${found[0].kind}) is now "${found[0].jobNow}" at lot ${found[0].workNow}, unit home lot ${found[0].unitHome}, day ${found[0].day}` : 'none'}`);
