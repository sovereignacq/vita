// COPY-BASED UNTIL R2. This script mirrors the LF.update(dt * k) call of game.js simStep (DOM-bound, not importable in
// Node); the life.js code under test is real, the caller is a copy. Replace the copy with the real step when R2 (DEC-008)
// moves simStep out of game.js. Until then a change to simStep is NOT seen by this script.
// P2-01 (Phase 4.1R audit): responder on-scene timers for a DRAWN unit at ×1 vs ×30. DEC-006 says drawn life units step with
// street dt. game.js simStep (js/game.js:409-410 at 4bacc22) calls LF.update(dt * k) for every unit, drawn or not; life.js
// stepUnit adds that scaled dt to u.tt (life.js:~329). Mirror of the call; real life.js. Run: node tests/audit41r/sim_p2_01.mjs
import { boot, file, verdict } from './sim_common.mjs';
const { Sim, LF, M, C } = await boot({ seed: 201 });
const S = Sim.newState(file()); Sim.setState(S); S.t = 2 * 1440 + 13 * 60; LF.update(0);
function streetSecondsToSecure(k) { const v = C.find(c => c.role === 'worker' && c.job !== 'officer' && c.alive !== false && !c.health);
  const hosp = M.lots.find(l => l.name === 'Exchange General'); const x = hosp.door.x + 200 + k, z = hosp.door.z;
  const I = LF.incident('Assault', { x, z, sev: 2, perp: C[60].id, victim: v.id, fresh: true }); I.witnesses.push({ id: C[50].id, saw: true, perp: C[60].id, t: S.t });
  // NPC-on-NPC: game.js capReason (js/game.js:385 at 4bacc22) caps speed to ×1 only for drawn police at the PLAYER's incidents
  LF.report(I.id, 'player'); const u = LF.units().find(q => q.kind === 'police' && q.inc === I.id); if (!u) return null;
  u.x = u.dest.x; u.z = u.dest.z; u.ri = u.route.length; u.drawn = true; u.arrived = true; // the renderer has driven it there and is drawing it
  const dt = 1 / 30; let street = 0; while (u.state !== 'securing' && street < 600) { S.t += dt * k / 6; LF.update(dt * k); street += dt; if (u.state === 'onscene' && u.tt === 0) street = 0; }
  const out = +street.toFixed(2); u.drawn = false; while (u.inc != null && street < 5000) { S.t += 1 / 6; LF.update(1); street++; } return out; }
const x1 = streetSecondsToSecure(1), x30 = streetSecondsToSecure(30);
console.log(JSON.stringify({ x1_streetSeconds: x1, x30_streetSeconds: x30 }));
verdict(x1 != null && x30 != null && x1 / x30 > 5, `a drawn officer goes investigating→securing after ${x1} street s at ×1 but ${x30} street s at ×30 (DEC-006: drawn units step at street dt)`);
