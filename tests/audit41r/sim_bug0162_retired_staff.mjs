// VITA-BUG-0162 (Phase 4.1R, R0 reproduction): storyProgression gives a retired citizen the job 'staff' (and a workplace)
// while their role stays 'retired'. Expected: job and role agree (a retiree who takes a job is no longer 'retired', or a
// retiree is not hired). Run: node tests/audit41r/sim_bug0162_retired_staff.mjs — REPRODUCED / NOT REPRODUCED, exit 1 if reproduced.
import { runDays } from './story_common.mjs'; import { verdict } from './sim_common.mjs';
const found = [];
await runDays({ seed: 162, days: 400, onDay: ({ d, before, C }) => { C.forEach((c, i) => { const b = before[i];
  if (b.role === 'retired' && b.job !== 'staff' && c.job === 'staff' && c.role === 'retired') found.push({ day: d, id: c.id, age: c.age, jobBefore: b.job, jobNow: c.job, work: c.work, role: c.role }); });
  return found.length >= 3; } });
console.log(JSON.stringify(found));
verdict(found.length > 0, `${found.length} retired citizen(s) given the job 'staff' with role still 'retired': e.g. id ${found[0]?.id}, age ${found[0]?.age}, job "${found[0]?.jobBefore}" → "${found[0]?.jobNow}" at lot ${found[0]?.work}, day ${found[0]?.day}`);
