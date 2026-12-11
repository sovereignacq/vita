// P2-03 (Phase 4.1R audit): completed Wants after save/load. Real story.js with a stub DOM and a stub game API (G.later is
// the game's simulation timer; its queue is NOT saved: game.js later()/runTimers, js/game.js:364-366 at 4bacc22).
// Three Wants are completed, the game is saved before the 2.5 s replacement timers run, then a fresh story module begins
// from the saved state. Run: node tests/audit41r/sim_p2_03.mjs — REPRODUCED / NOT REPRODUCED, exit 1 if reproduced.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const stage = process.argv[2];
const el = () => ({ classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, textContent: '', innerHTML: '', style: {}, onclick: null });
globalThis.document = { getElementById: () => el() };
const { seedRandom, memStorage } = await import('./sim_common.mjs'); seedRandom(303); globalThis.localStorage = memStorage();
const ST = await import('../../js/story.js'); const timers = [];
ST.init({ scene: { add() {} }, player: () => ({ x: 0, z: 0 }), feed() {}, sfx() {}, later: (s, fn) => timers.push(fn), interior: () => null });
if (!stage) {
  const S = { name: 'Audit Player', tut: { step: 99, done: true }, needs: { hunger: 50, energy: 50, hygiene: 50, social: 50, fun: 50, warmth: 50 }, money: 0, jobs: [], car: null,
    wants: [{ id: 'eat', p: 0 }, { id: 'el', p: 0 }, { id: 'loop', p: 0 }] };
  ST.begin(S, false); for (const e of ['ate', 'el', 'loop']) ST.ev(e); // all three fulfilled; replacements are waiting on G.later
  const saved = JSON.stringify(S); // an autosave (every second game hour) or Save-and-exit lands here, before the timers run
  const r = JSON.parse(execFileSync(process.execPath, [fileURLToPath(import.meta.url), 'load', saved], { encoding: 'utf8' }));
  console.log(JSON.stringify({ beforeSave: S.wants.map(w => w.id + (w.done ? ':done' : '')), pendingTimersLost: timers.length, afterLoad: r.after, afterLoadPlusEvents: r.later }));
  const { verdict } = await import('./sim_common.mjs');
  verdict(r.activeAfter === 0, `3 Wants completed and saved before their replacement timers ran (${timers.length} unsaved timers); after load: ${r.activeAfter} active Wants (slots ${r.after.join(',')}); still ${r.activeLater} active after more events — the slots never free`);
} else {
  const S = JSON.parse(process.argv[3]); ST.begin(S, false); const after = S.wants.map(w => w.id + (w.done ? ':done' : '')); const activeAfter = S.wants.filter(w => !w.done).length;
  for (const e of ['ate', 'el', 'loop', 'talk', 'slept', 'act:train']) ST.ev(e); const activeLater = S.wants.filter(w => !w.done).length;
  process.stdout.write(JSON.stringify({ after, activeAfter, activeLater, later: S.wants.map(w => w.id + (w.done ? ':done' : '')) }));
}
