// Phase 4 (VITA-BUG-0095): walk-in rooms. Passing an open shop's door builds its room so you can walk in without a loading cut.
// Passes the doors of 40 different open businesses (no entering), sampling every 8 doors: how many rooms are cached
// (__vita.interiorCount, a diagnostic hook) and GPU memory. The leak was one room kept per different shop passed, so revisiting the same
// doors can't show it (version 2 did that, and the old build passed it). GPU totals also move with streets streaming in for the first
// time, so the assertion is on the room count; the totals are reported for the before/after comparison.
// Usage: node tests/phase4_leak2.cjs   (VITA_ROOT=<dir> serves another copy of the game, for a before/after)
const boot = require('./boot.cjs');
const t0 = Date.now(); const log = (...a) => console.log(`[${((Date.now() - t0) / 1000) | 0}s]`, ...a);
(async () => {
  const { b, p, errs } = await boot(); log('booted', process.env.VITA_ROOT || 'working tree');
  const settle = ms => p.waitForTimeout(ms);
  // bodies of people on the street and storefront name textures come and go with where you stand: they are counted apart, the rest must stay bounded
  const mem = () => p.evaluate(() => { const v = window.__vita, r = v.renderer.info.memory, sk = new Set(), bg = new Set();
    v.scene.traverse(o => { if (o.isSkinnedMesh) { if (o.skeleton && o.skeleton.boneTexture) sk.add(o.skeleton); if (o.geometry.userData.own) bg.add(o.geometry); } });
    return { rooms: v.interiorCount ? v.interiorCount() : 'no hook (older build)', geo: r.geometries - bg.size, tex: r.textures - sk.size - v.W.world.signNames.size, allGeo: r.geometries, allTex: r.textures }; });
  const shops = await p.evaluate(() => { const v = window.__vita; if (v.interior()) v.exitLot(); v.S.t = Math.floor(v.S.t / 1440) * 1440 + 13 * 60; const pl = v.player();
    const skip = new Set(['stadium', 'port', 'projects', 'warehouse', 'jail', 'barn', 'ranch', 'mansion']);
    return v.M.lots.filter(L => L.kind !== 'res' && L.door && !skip.has(L.type) && v.M.openNow(L, 13) && Math.min(L.w, L.d) >= 7)
      .sort((a, b) => Math.hypot(a.door.x - pl.x, a.door.z - pl.z) - Math.hypot(b.door.x - pl.x, b.door.z - pl.z)).slice(0, 40).map(L => L.id); });
  log('open businesses to pass', shops.length);
  const rows = [['start', await mem()]]; let opened = 0;
  for (let i = 0; i < shops.length; i++) {
    const r = await p.evaluate(id => { const v = window.__vita, L = v.M.lots[id], pl = v.player(); pl.x = L.door.x + L.door.nx * 4; pl.z = L.door.z + L.door.nz * 4; pl.g.position.set(pl.x, 0, pl.z); return L.name; }, shops[i]);
    await settle(4000); if (await p.evaluate(() => window.__vita.scene.children.some(o => o.isScene))) opened++; // a walk-in room is a scene added to the city
    if ((i + 1) % 8 === 0) { rows.push([`${i + 1} doors`, await mem()]); log(rows[rows.length - 1][0], JSON.stringify(rows[rows.length - 1][1])); }
  }
  log('table', JSON.stringify(rows), 'walk-in rooms seen open', opened, 'of', shops.length);
  const a = rows[2][1], c = rows[rows.length - 1][1]; // door 16 → door 40
  const R = c.rooms; const ok = rows.length >= 6 && opened >= 32 && typeof R === 'object' && R.walkIn <= 6 && R.loaded <= 4;
  log('GPU growth door 16 → 40 (all geometries / textures)', JSON.stringify({ geo: c.allGeo - a.allGeo, tex: c.allTex - a.allTex }), 'rooms cached at the end', JSON.stringify(R));
  log(ok ? 'PASS' : 'FAIL', 'walk-in rooms are freed when they fall out of use (at most 6 walk-in and 4 loaded rooms cached after 40 different shops)');
  log('page errors', errs.length, errs.slice(0, 3).join(' | ').slice(0, 600));
  await b.close(); process.exit(ok && !errs.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
