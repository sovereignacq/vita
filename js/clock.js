// VITA — game clock advance, shared by the frame, time skips and the tests (Phase 4.1R step R0).
// Moved out of js/game.js unchanged in behaviour, so Node tests exercise the real code instead of a copy (VITA-BUG-0140,
// 0141, 0165 reproductions). R2 (DEC-008) replaces this with ordered event processing; until then it is the same
// 30-minute-chunk advance as before: needs, clock, then every whole hour dayTick (midnight), hourTick, LF.hourTick and an
// automatic save every second game hour.
import * as Sim from './sim.js';
import * as LF from './life.js';
import * as P from './people.js';

let lastHourAbs = 0;
// call when a game is started or loaded: hourly work begins after the hour the clock is in now
export function syncHour(t) { lastHourAbs = Math.floor(t / 60); }
export const lastHour = () => lastHourAbs;
export function advance(mins, ctx) { // used for both real-time and skips
  const S = Sim.S; let left = mins; while (left > 0) { const step = Math.min(left, 30); Sim.needsTick(step / 60, ctx); S.t += step; left -= step;
    const ha = Math.floor(S.t / 60); while (lastHourAbs < ha) { lastHourAbs++; if (lastHourAbs % 24 === 0) Sim.dayTick(); Sim.hourTick(); LF.hourTick(c => c ? P.citizenState(c, Sim.hourOf(), Sim.dayIndex()) : null); if (lastHourAbs % 2 === 0) Sim.save(); } }
}
// the life tier after a skip: LF.update in 30-second chunks for the skipped span (the game also lifts drawn units first)
export function lifeCatchUp(mins) { let s = mins * 6; while (s > 0) { const st = Math.min(s, 30); LF.update(st); s -= st; } }
