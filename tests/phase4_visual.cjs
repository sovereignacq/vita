// Phase 4 rendered checks (software GL): screenshots of the water, a house interior with rooms, a door with its surround,
// people's clothing, and a Drift ride at the curb. Pictures are written to VITA_SHOTS (default: the dev scratchpad) and are
// meant to be looked at; the script also checks the facts behind each picture (rooms built, ride reached the curb, …).
// Usage: node tests/phase4_visual.cjs   (about 15 min)
const boot = require('./boot.cjs'); const fs = require('fs');
const OUT = process.env.VITA_SHOTS || '/tmp/claude-0/s/538562594050/scratchpad/p4/shots'; fs.mkdirSync(OUT, { recursive: true });
const t0 = Date.now(); const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);
const checks = []; const check = (what, ok, detail = '') => { checks.push({ what, ok: !!ok }); log((ok ? 'PASS ' : 'FAIL ') + what + (detail ? ' — ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : '')); };
(async () => {
  const { b, p, errs } = await boot({ viewport: { width: 1000, height: 640 } }); log('booted');
  const ev = (f, a) => p.evaluate(f, a); const settle = ms => p.waitForTimeout(ms);
  const shot = async name => { await p.screenshot({ path: `${OUT}/${name}.png` }); log('shot', name); };
  await ev(() => { const v = window.__vita; v.S.t = Math.floor(v.S.t / 1440) * 1440 + 13 * 60; v.setSpeed && v.setSpeed(0); });
  // 1. water: stand on an embankment cell next to a water cell, look out over it
  let r = await ev(() => { const v = window.__vita, M = v.M; for (let r = 1; r < M.N - 1; r++) for (let c = 1; c < M.N - 1; c++) { if (M.isWaterZ(M.grid[r][c])) continue; for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) if (M.isWaterZ(M.grid[r + dr][c + dc]) && M.isWaterZ(M.grid[r + 2 * dr]?.[c + 2 * dc] || '')) {
      const x = M.cellX(c) + M.CELL / 2 + dc * (M.CELL / 2 - 6), z = M.cellZ(r) + M.CELL / 2 + dr * (M.CELL / 2 - 6); const pl = v.player(); pl.x = x; pl.z = z; pl.g.position.set(x, 0, z); v.yaw = Math.atan2(-dc, -dr); return { x, z, dir: [dr, dc] }; } } return null; });
  log('water spot', r); await settle(9000); await shot('1-water'); check('water: found a shore to look from', !!r, r);
  // 2. a house interior: enter a house lot (the game's own entry), look at its rooms
  r = await ev(() => { const v = window.__vita, M = v.M; const L = M.lots.find(L => L.kind === 'res' && L.type === 'house') || M.lots.find(L => L.kind === 'res' && L.type === 'condo'); v.enterLot(L, true); const I = v.interior(); return I ? { type: L.type, rooms: (I.rooms || []).map(r => r.name), inner: I.walls.filter(w => w.userData.inner).length, W: I.W, D: I.D } : null; });
  await settle(6000); await shot('2-house-interior'); check('house interior has a bedroom and a bathroom behind inner walls', r && r.rooms.includes('bedroom') && r.rooms.includes('bathroom') && r.inner >= 3, r);
  r = await ev(() => { const v = window.__vita, M = v.M; v.exitLot(); const L = M.lots.find(L => L.kind === 'res' && L.type === 'projects'); v.enterLot(L, true); const I = v.interior(); return I ? { type: L.type, rooms: (I.rooms || []).map(r => r.name), inner: I.walls.filter(w => w.userData.inner).length } : null; });
  await settle(5000); await shot('3-projects-interior'); check('a project flat stays one open room', r && r.inner === 0, r);
  await ev(() => window.__vita.exitLot());
  // 3. a shop door with its surround, close
  r = await ev(() => { const v = window.__vita, M = v.M; const pl = v.player(); const L = M.lots.filter(L => L.kind === 'biz').sort((a, b) => Math.hypot(a.door.x - pl.x, a.door.z - pl.z) - Math.hypot(b.door.x - pl.x, b.door.z - pl.z))[0]; const d = L.door; const x = d.x + d.nx * 5.5, z = d.z + d.nz * 5.5; pl.x = x; pl.z = z; pl.g.position.set(x, 0, z); v.yaw = Math.atan2(d.nx, d.nz); return { name: L.name, type: L.type }; });
  await settle(8000); await shot('4-door'); log('door of', r);
  // 4. clothing: four people lined up in front of the camera
  r = await ev(() => { const v = window.__vita, pl = v.player(); const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw); let n = 0; for (const c of v.P.citizens) { if (n >= 4) break; if (c.body || c.age < 20 || c.alive === false || c.inCar) continue; const w = v.walkers.addAt(c, pl.x - fx * 3.2 + (n - 1.5) * 1.1 * fz, pl.z - fz * 3.2 - (n - 1.5) * 1.1 * fx); if (w) { w.stop = 60; w.face = { r: v.yaw, t: 60 }; n++; } } return n; });
  await settle(5000); await shot('5-clothing'); check('four people placed for the clothing check', r === 4, r);
  // 5. Drift: request a ride; the car drives in; it waits at the curb
  r = await ev(() => { const v = window.__vita; v.S.money = Math.max(v.S.money, 500); const L = v.M.lots.find(L => L.kind === 'biz' && Math.hypot(L.door.x - v.player().x, L.door.z - v.player().z) > 800); window._dest = L; return v.ride ? 'ok' : 'no hook'; });
  log('ride hook', r);
  if (r === 'ok') {
    await ev(() => { const v = window.__vita, L = window._dest; v.requestRide(L.door.x, L.door.z, L.name, 20); });
    let st = null; for (let i = 0; i < 90; i++) { await ev(() => window.__vita.rideFrame(1)); st = await ev(() => { const R = window.__vita.ride(); return R ? { st: R.st, d: Math.round(Math.hypot(R.g.position.x - window.__vita.player().x, R.g.position.z - window.__vita.player().z)) } : null; }); if (st && st.st === 'waiting') break; }
    check('Drift: the car drives to you and waits at the curb', st && st.st === 'waiting' && st.d < 25, st);
    await settle(4000); await shot('6-drift-at-curb');
    st = await ev(() => { const v = window.__vita, R = v.ride(); const pl = v.player(); pl.x = R.g.position.x + 2; pl.z = R.g.position.z; pl.g.position.set(pl.x, 0, pl.z); v.boardRide(); return v.ride().st; });
    check('Drift: you get in', st === 'riding', st);
    await ev(() => { const v = window.__vita; v.closePanel && v.closePanel(); for (let i = 0; i < 6; i++) v.rideFrame(1); }); await settle(4000); await shot('7-drift-riding');
    st = await ev(() => { const v = window.__vita; for (let i = 0; i < 4000 && v.ride() && v.ride().st === 'riding'; i++) v.rideFrame(.5); const L = window._dest, pl = v.player(); return { st: v.ride() ? v.ride().st : null, d: Math.round(Math.hypot(L.door.x - pl.x, L.door.z - pl.z)), vis: pl.g.visible }; });
    check('Drift: dropped at the destination, on foot, near the door', st.vis && st.d < 60 && st.st === 'leaving', st);
    await settle(3000); await shot('8-drift-dropoff');
  } else check('Drift hooks exposed for the check', false, r);
  const pe = errs.filter(e => e.startsWith('PAGEERR')); check('no page errors', pe.length === 0, pe.slice(0, 3).join(' | '));
  const pass = checks.filter(c => c.ok).length; log(`RESULT ${pass}/${checks.length} PASS`); await b.close(); process.exit(pass === checks.length ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(2); });
