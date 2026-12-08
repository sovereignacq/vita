// Phase 4 rendered checks, part 2: house and apartment fronts (doors against facade windows, VITA-BUG-0090) and people's
// clothes close up (VITA-BUG-0092). Pictures go to VITA_SHOTS; they are for looking at — the script only checks that each
// scene was set up. Usage: node tests/phase4_visual2.cjs   (about 6 min)
const boot = require('./boot.cjs'); const fs = require('fs');
const OUT = process.env.VITA_SHOTS || '/tmp/claude-0/s/538562594050/scratchpad/p4/shots'; fs.mkdirSync(OUT, { recursive: true });
const t0 = Date.now(); const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);
const checks = []; const check = (what, ok, detail = '') => { checks.push({ what, ok: !!ok }); log((ok ? 'PASS ' : 'FAIL ') + what + (detail ? ' — ' + JSON.stringify(detail) : '')); };
(async () => {
  const { b, p, errs } = await boot({ viewport: { width: 1000, height: 640 } }); log('booted');
  const ev = (f, a) => p.evaluate(f, a); const settle = ms => p.waitForTimeout(ms);
  await ev(() => { const v = window.__vita; v.S.t = Math.floor(v.S.t / 1440) * 1440 + 13 * 60; });
  const front = (types, k) => ev(([types, k]) => { const v = window.__vita, M = v.M, pl = v.player(); const Ls = M.lots.filter(L => L.kind === 'res' && types.includes(L.type) && L.door).sort((a, b) => Math.hypot(a.door.x - pl.x, a.door.z - pl.z) - Math.hypot(b.door.x - pl.x, b.door.z - pl.z)); const L = Ls[k]; if (!L) return null;
    const d = L.door, x = d.x + d.nx * 7, z = d.z + d.nz * 7; pl.x = x; pl.z = z; pl.g.position.set(x, 0, z); pl.rot = Math.atan2(-d.nx, -d.nz); v.yaw = Math.atan2(d.nx, d.nz); return { type: L.type, name: L.name }; }, [types, k]);
  for (const [i, types] of [[1, ['house', 'ranch']], [2, ['house', 'condo']], [3, ['apartment', 'projects']]]) { const r = await front(types, i); await settle(8000); await p.screenshot({ path: `${OUT}/9-front-${i}.png` }); check(`home front ${i} framed`, !!r, r); }
  // clothes close up: three people two and a half metres in front of the player, facing the camera
  const r = await ev(() => { const v = window.__vita, pl = v.player(); const fx = Math.sin(pl.rot), fz = Math.cos(pl.rot); let n = 0; const used = new Set();
    for (const want of [c => !c.look.fem, c => c.look.fem, c => true]) { const c = v.P.citizens.find(c => !c.body && !used.has(c.id) && c.alive !== false && c.age >= 20 && !c.inCar && want(c)); if (!c) continue; used.add(c.id);
      const w = v.walkers.addAt(c, pl.x + fx * 2.6 + (n - 1) * .9 * fz, pl.z + fz * 2.6 - (n - 1) * .9 * fx); if (w) { w.stop = 60; w.face = { r: pl.rot + Math.PI, t: 60 }; w.rot = pl.rot + Math.PI; w.g.rotation.y = w.rot; n++; } } return n; });
  await settle(6000); await p.screenshot({ path: `${OUT}/10-clothes-close.png` }); check('three people placed close for the clothes check', r === 3, r);
  const pe = errs.filter(e => e.startsWith('PAGEERR')); check('no page errors', pe.length === 0, pe.slice(0, 3).join(' | '));
  const pass = checks.filter(c => c.ok).length; log(`RESULT ${pass}/${checks.length} PASS`); await b.close(); process.exit(pass === checks.length ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(2); });
