// Phase 4 (VITA-BUG-0094): does GPU memory stay bounded while the player crosses town and comes back?
// Walks the same route out and back three times; NPC bodies that leave the world must free their own geometry and bone texture.
// Also screenshots the street at the end, so bodies built after many disposals can be inspected (shared buffers must survive).
// Usage: node tests/phase4_leak.cjs [shot.png]   (VITA_ROOT=<dir> serves another copy of the game, for a before/after)
const boot = require('./boot.cjs');
const t0 = Date.now(); const log = (...a) => console.log(`[${((Date.now() - t0) / 1000) | 0}s]`, ...a);
(async () => {
  const { b, p, errs } = await boot(); log('booted', process.env.VITA_ROOT || 'working tree');
  const settle = ms => p.waitForTimeout(ms);
  const mem = () => p.evaluate(() => { const v = window.__vita, r = v.renderer.info.memory; const live = new Set(); v.walkers.list.forEach(w => w.g.traverse(o => o.geometry && live.add(o.geometry)));
    return { geo: r.geometries, tex: r.textures, walkers: v.walkers.list.length, cars: v.traffic.list.length, bodyGeo: live.size }; });
  await p.evaluate(() => { const v = window.__vita; if (v.interior()) v.exitLot(); v.S.t = Math.floor(v.S.t / 1440) * 1440 + 12 * 60; });
  await settle(5000); const start = await p.evaluate(() => { const pl = window.__vita.player(); return { x: pl.x, z: pl.z }; });
  const rows = [['start', await mem()]];
  for (let lap = 0; lap < 3; lap++) for (const dir of [1, -1]) {
    for (let k = 0; k < 4; k++) { await p.evaluate(([dir, k, s]) => { const pl = window.__vita.player(); pl.x = s.x + dir * 0 + (dir > 0 ? (k + 1) : (3 - k)) * 150; pl.z = s.z; pl.g.position.set(pl.x, 0, pl.z); }, [dir, k, start]); await settle(5000); }
    rows.push([`lap ${lap + 1} ${dir > 0 ? 'out' : 'back'}`, await mem()]); log(rows[rows.length - 1][0], JSON.stringify(rows[rows.length - 1][1])); }
  // back where we started: frame on people for a visual check
  await p.evaluate(s => { const v = window.__vita, pl = v.player(); pl.x = s.x; pl.z = s.z; pl.g.position.set(pl.x, 0, pl.z); }, start); await settle(6000);
  const near = await p.evaluate(() => { const v = window.__vita, pl = v.player(); const w = v.walkers.list.filter(w => !w.ko).sort((a, b) => Math.hypot(a.g.position.x - pl.x, a.g.position.z - pl.z) - Math.hypot(b.g.position.x - pl.x, b.g.position.z - pl.z))[0];
    if (!w) return null; pl.x = w.g.position.x + 2.2; pl.z = w.g.position.z + 2.2; pl.g.position.set(pl.x, 0, pl.z); v.yaw = Math.atan2(2.2, 2.2); return { id: w.cit.id, d: 3.1 }; });
  await settle(3000); if (process.argv[2]) await p.screenshot({ path: process.argv[2] });
  const L = rows.map(r => r[1]), lap1 = L[2], lap3 = L[6];
  log('table', JSON.stringify(rows));
  log('growth lap1→lap3 (same route)', JSON.stringify({ geo: lap3.geo - lap1.geo, tex: lap3.tex - lap1.tex }), 'near', JSON.stringify(near));
  const ok = lap3.geo - lap1.geo <= Math.max(60, lap1.geo * .1) && lap3.tex - lap1.tex <= Math.max(12, lap1.tex * .1);
  log(ok ? 'PASS' : 'FAIL', 'GPU geometry and textures stay bounded on a repeated route'); log('page errors', errs.length, errs.slice(0, 3).join(' | ').slice(0, 600));
  await b.close(); process.exit(ok && !errs.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
