// VITA-BUG-0160 (Phase 4.1R, R0 reproduction): storyProgression kills a citizen (alive = false) without life.js die(), so the
// death has no health record (no state 'dead', cause or diedAt), no deadDay, and no widowing/bereavement. Real dayTick.
// Expected (one death transition): every citizen who stops being alive went through die(): health.state 'dead', deadDay set.
// Run: node tests/audit41r/sim_bug0160_story_death.mjs — REPRODUCED / NOT REPRODUCED, exit 1 if reproduced.
import { runDays } from './story_common.mjs'; import { verdict } from './sim_common.mjs';
const found = []; let dieDeaths = 0;
await runDays({ seed: 160, days: 800, onDay: ({ d, before, C }) => { C.forEach((c, i) => { if (before[i].alive === false || c.alive !== false) return;
  const viaDie = !!(c.health && c.health.state === 'dead') && c.deadDay != null; if (viaDie) { dieDeaths++; return; }
  const p = before[i].partner >= 0 ? C[before[i].partner] : null;
  found.push({ day: d, id: c.id, age: c.age, health: c.health ? c.health.state : null, deadDay: c.deadDay ?? null, partnerBefore: before[i].partner, partnerStatusNow: p ? p.status : null }); });
  return found.length >= 3; } });
console.log(JSON.stringify({ deathsWithoutDie: found, deathsThroughDie: dieDeaths }));
verdict(found.length > 0, `${found.length} citizen(s) stopped being alive without die(): e.g. id ${found[0]?.id} (age ${found[0]?.age}) on day ${found[0]?.day}: health record ${JSON.stringify(found[0]?.health)}, deadDay ${found[0]?.deadDay}${found.some(f => f.partnerBefore >= 0) ? '; a partner left with status "' + found.find(f => f.partnerBefore >= 0).partnerStatusNow + '"' : '; none of these had a partner, so widowing was not exercised'}`);
