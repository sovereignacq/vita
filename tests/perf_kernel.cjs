// Phase 4.1 performance probe (persistence + simulation step), real game in headless Chromium (software GL).
// Measures: startup (ready ms, longest task, heap), save size, Sim.save() time, save parse/check time, Sim.load() parse path,
// worldStep cost, and heap growth over repeated save cycles. Works against any build (VITA_ROOT) that exposes window.__vita.
// Usage: VITA_ROOT=/path/to/build VITA_TAG=name node tests/perf_kernel.cjs  → tests/perf-kernel-<tag>.json
// Numbers from software GL are for before/after comparison on the same machine only, never absolute device figures.
const boot = require('./boot.cjs'); const fs = require('fs'); const path = require('path');
const t0 = Date.now(); const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);
const stats = a => { const s = a.slice().sort((x, y) => x - y); const q = f => s[Math.min(s.length - 1, Math.floor(f * s.length))]; return { n: s.length, mean: +(s.reduce((x, y) => x + y, 0) / s.length).toFixed(2), p50: +q(.5).toFixed(2), p95: +q(.95).toFixed(2), max: +s[s.length - 1].toFixed(2) }; };
(async () => {
  const out = { root: process.env.VITA_ROOT || 'repo', at: new Date().toISOString() };
  const { b, p, errs } = await boot(); log('booted, new game made');
  out.boot = await p.evaluate(() => { const r = window.__vitaBoot.report(); return { readyMs: r.readyMs, longTasks: r.longTasks, longestTask: r.longestTask, heapMB: r.heapMB }; });
  await p.evaluate(() => window.__vita.setSpeed && window.__vita.setSpeed(1));
  // save: 20 timed saves
  const sv = await p.evaluate(() => { const v = window.__vita, t = []; for (let i = 0; i < 20; i++) { v.S.money += 1; const a = performance.now(); const ok = v.Sim.save(); t.push(performance.now() - a); if (!ok) return { err: v.Sim.lastSaveError }; } return { t, bytes: (localStorage.getItem('vita_save_v2') || '').length, keys: Object.keys(localStorage).length, total: Object.keys(localStorage).reduce((s, k) => s + k.length + localStorage.getItem(k).length, 0) }; });
  if (sv.err) { out.saveError = sv.err; } else { out.save = { ms: (() => { const s = sv.t.slice().sort((x, y) => x - y); return { mean: +(sv.t.reduce((x, y) => x + y, 0) / sv.t.length).toFixed(2), p50: +s[10].toFixed(2), max: +s[19].toFixed(2) }; })(), bytes: sv.bytes, storeKeys: sv.keys, storeChars: sv.total }; }
  log('save', JSON.stringify(out.save || out.saveError));
  // parse + structural check (the read half of load, without re-applying into the running world)
  out.parseCheck = await p.evaluate(() => { const v = window.__vita, raw = localStorage.getItem('vita_save_v2'), t = []; for (let i = 0; i < 10; i++) { const a = performance.now(); const r = v.Sim.checkSave(raw); t.push(performance.now() - a); if (!r.ok) return { err: r.why }; } t.sort((x, y) => x - y); return { p50: +t[5].toFixed(2), max: +t[9].toFixed(2) }; });
  log('parse+check', JSON.stringify(out.parseCheck));
  // world step cost (the step the tests drive), 60 steps of 50 ms
  const ws = await p.evaluate(() => { const v = window.__vita, t = []; for (let i = 0; i < 60; i++) { const a = performance.now(); v.worldStep(0.05); t.push(performance.now() - a); } return t; });
  out.worldStep = stats(ws); log('worldStep', JSON.stringify(out.worldStep));
  // real frames: rAF intervals over 20 s of play (software GL: comparison only)
  const fr = await p.evaluate(() => new Promise(res => { const t = []; let last = performance.now(); const end = last + 20000; const f = now => { t.push(now - last); last = now; if (now < end) requestAnimationFrame(f); else res(t); }; requestAnimationFrame(f); }));
  out.frames = stats(fr.slice(1)); log('frames', JSON.stringify(out.frames));
  // heap over 30 save cycles (leak check for the persistence path)
  out.heapCycle = await p.evaluate(async () => { const v = window.__vita, mb = () => performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null; const a = mb(); for (let i = 0; i < 30; i++) { v.Sim.save(); await new Promise(r => setTimeout(r, 30)); } if (window.gc) window.gc(); return { before: a, after: mb() }; });
  log('heap', JSON.stringify(out.heapCycle));
  out.errors = errs.slice(0, 5);
  const tag = process.env.VITA_TAG || 'run'; const f = path.join(__dirname, `perf-kernel-${tag}.json`); fs.writeFileSync(f, JSON.stringify(out, null, 1)); log('wrote ' + f);
  await b.close(); process.exit(0);
})().catch(e => { console.error('PROBE FAILED', e); process.exit(2); });
