// Phase 4 diagnostic (not a pass/fail suite): where does GPU geometry go on a repeated route?
// The same route as phase4_leak.cjs, for LAPS laps (default 6). Every geometry the renderer registers after boot is tracked
// (by hooking its 'dispose' listener, which the renderer adds on first upload), and every second the page records where each
// geometry was last seen in the scene (its top-level ancestor and a short path). At each lap it reports:
//   geo / bodyGeo / nonBody          renderer.info.memory.geometries, walker bodies, the rest
//   walkIn / loaded                  cached interior rooms (interiorCount)
//   tracked                          geometries registered since boot and not disposed
//   unreachable                      tracked geometries not in the scene, the current interior or the open walk-in room now
//   unreachable by last-seen group   so cached rooms (bounded) can be told apart from orphans (a leak)
// Usage: LAPS=6 node tests/phase4_leakdiag.cjs   |   MODE=across MOVES=12 node tests/phase4_leakdiag.cjs (scenario I's route, always new streets)
const boot = require('./boot.cjs');
const t0 = Date.now(); const log = (...a) => console.log(`[${((Date.now() - t0) / 1000) | 0}s]`, ...a);
const LAPS = +process.env.LAPS || 6;
(async () => {
  const { b, p, errs } = await boot(); log('booted', process.env.VITA_ROOT || 'working tree', 'laps', LAPS);
  const settle = ms => p.waitForTimeout(ms);
  await p.evaluate(() => { const v = window.__vita; if (v.interior()) v.exitLot(); v.S.t = Math.floor(v.S.t / 1440) * 1440 + 12 * 60; });
  await p.evaluate(() => {
    const v = window.__vita; let G = null; v.scene.traverse(o => { if (!G && o.geometry) G = Object.getPrototypeOf(o.geometry); });
    while (G && !Object.prototype.hasOwnProperty.call(G, 'computeBoundingBox')) G = Object.getPrototypeOf(G);
    const live = new Set(), seen = new Map(); window.__diag = { live, seen };
    const add = G.addEventListener;
    G.addEventListener = function (type, fn) { if (type === 'dispose' && !live.has(this)) { live.add(this); const self = this; add.call(this, 'dispose', () => live.delete(self)); } return add.call(this, type, fn); };
    const tag = o => { const path = []; let top = o; for (let q = o; q && q !== v.scene && path.length < 12; q = q.parent) { path.push(q.name || q.type); if (q.parent === v.scene || !q.parent) top = q; }
      return (top.parent === v.scene ? 'scene>' : 'detached>') + (top.name || top.type) + '#' + (top.id) + ' ' + path.slice(0, 4).reverse().join('/'); };
    const sample = () => { const roots = [v.scene]; const I = v.interior(); if (I && I.scene) roots.push(I.scene); const s = v.seam(); if (s && s.I && s.I.scene) roots.push(s.I.scene);
      for (const r of roots) r.traverse(o => { if (o.geometry && live.has(o.geometry)) seen.set(o.geometry, tag(o)); }); };
    window.__diag.sample = sample; setInterval(sample, 1000);
    window.__diag.report = () => { sample(); const reach = new Set(); const roots = [v.scene]; const I = v.interior(); if (I && I.scene) roots.push(I.scene); const s = v.seam(); if (s && s.I && s.I.scene) roots.push(s.I.scene);
      for (const r of roots) r.traverse(o => o.geometry && reach.add(o.geometry));
      const groups = {}; let un = 0; for (const g of live) if (!reach.has(g)) { un++; const k = (seen.get(g) || 'never seen in scene: ' + g.type + (g.userData.own ? ' own=' + g.userData.own : '')); groups[k] = (groups[k] || 0) + 1; }
      const body = new Set(); v.walkers.list.forEach(w => w.g.traverse(o => o.geometry && body.add(o.geometry)));
      const r = v.renderer.info.memory;
      return { geo: r.geometries, tex: r.textures, bodyGeo: body.size, nonBody: r.geometries - body.size, ...v.interiorCount(), tracked: live.size, unreachable: un,
        groups: Object.entries(groups).sort((a, b) => b[1] - a[1]).slice(0, 16), groupCount: Object.keys(groups).length }; };
  });
  await settle(5000); const start = await p.evaluate(() => { const pl = window.__vita.player(); return { x: pl.x, z: pl.z }; });
  log('start', JSON.stringify(start), JSON.stringify(await p.evaluate(() => window.__diag.report())));
  if (process.env.MODE === 'across') { // scenario I's route (phase4_e2e.cjs): keep moving into new parts of town, +140 m east and ±60 m each step
    const MOVES = +process.env.MOVES || 12;
    for (let k = 0; k < MOVES; k++) { await p.evaluate(k => { const v = window.__vita, pl = v.player(); pl.x += 140; pl.z += (k % 2 ? 60 : -60); pl.g.position.set(pl.x, 0, pl.z); }, k); await settle(6000);
      log(`move ${k + 1}`, JSON.stringify(await p.evaluate(() => window.__diag.report()))); }
    log('page errors', errs.length, errs.slice(0, 3).join(' | ').slice(0, 600)); await b.close(); process.exit(0); }
  for (let lap = 0; lap < LAPS; lap++) for (const dir of [1, -1]) {
    for (let k = 0; k < 4; k++) { await p.evaluate(([dir, k, s]) => { const pl = window.__vita.player(); pl.x = s.x + (dir > 0 ? (k + 1) : (3 - k)) * 150; pl.z = s.z; pl.g.position.set(pl.x, 0, pl.z); }, [dir, k, start]); await settle(5000); }
    log(`lap ${lap + 1} ${dir > 0 ? 'out' : 'back'}`, JSON.stringify(await p.evaluate(() => window.__diag.report())));
  }
  log('page errors', errs.length, errs.slice(0, 3).join(' | ').slice(0, 600));
  await b.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
