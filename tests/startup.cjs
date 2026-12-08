// Startup test suite (P0 loading crash). Every scenario goes through the real startup: index.html → loading stages → title →
// New character or Continue → in the world. Each passes only if the game gets past loading, enters the world, answers real
// input (keyboard on desktop, the on-screen stick by touch on phones) and stays stable (frames keep coming, no page errors,
// no renderer crash). Saves are compared field by field before and after. Nothing here skips a stage or writes game state
// except where a scenario says so (building a rich save to carry across launches; a deliberately damaged save).
//
// usage: node tests/startup.cjs [scenario ...]        (default: all)
//   VITA_ROOT      build to test (default: this repo)
//   VITA_OLD_ROOT  previous published build, for the old-save scenario (default: the dev worktree of commit a2bd213)
//   VITA_THREE_DIR local three@0.160.0 (default: the dev scratchpad's node_modules)
// Results: one line per check, a summary table, and tests/startup-results.json.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.env.VITA_ROOT || path.join(__dirname, '..')) + '/';
const OLD_ROOT = path.resolve(process.env.VITA_OLD_ROOT || '/tmp/claude-0/s/538562594050/scratchpad/old6cfd') + '/';
const THREE_DIR = process.env.VITA_THREE_DIR || '/tmp/claude-0/s/538562594050/scratchpad/node_modules/three/';
const T0 = Date.now(), ts = () => `[${String(Math.round((Date.now() - T0) / 1000)).padStart(4)}s]`;
const log = (...a) => console.log(ts(), ...a);
const results = [];
const DEV = {
  desktop: { viewport: { width: 1100, height: 700 } },
  portrait: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 },
  landscape: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 },
};

async function launch(o = {}) {
  const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'];
  if (o.heapMB) args.push(`--js-flags=--max-old-space-size=${o.heapMB}`);
  const b = await chromium.launch({ args }); const ctx = await b.newContext(DEV[o.dev || 'desktop']); return { b, ctx };
}
async function wire(p, errs, root = ROOT, o = {}) {
  p.on('pageerror', e => errs.push('PAGEERR: ' + e.message + ' @ ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
  p.on('console', m => { if (m.type() === 'error' && !m.text().includes('GPU stall') && !(o.allow || []).some(r => r.test(m.text()))) errs.push('console: ' + m.text().slice(0, 300)); });
  p.on('crash', () => errs.push('RENDERER CRASHED'));
  await p.route('**/three@0.160.0/**', r => o.blockCdn ? r.abort('connectionrefused') : r.fulfill({ path: THREE_DIR + r.request().url().split('three@0.160.0/')[1], contentType: 'application/javascript' }));
  await p.route('http://localhost:8765/**', r => { const u = new URL(r.request().url()); if (o.missing && u.pathname.endsWith(o.missing)) return r.fulfill({ status: 404, body: 'not found' }).catch(() => {}); r.fulfill({ path: root + decodeURIComponent(u.pathname) }).catch(() => r.fulfill({ status: 404, body: 'not found' }).catch(() => {})); });
  await p.route('**fonts.googleapis.com**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  if (o.throttle > 1) { const cdp = await p.context().newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: o.throttle }); }
}
const bootInfo = p => p.evaluate(() => { const B = window.__vitaBoot; return B ? { stage: B.stage, ready: B.ready, failed: B.failed, readyMs: B.readyMs, stages: B.stages.map(s => s.stage + '@' + s.ms), longest: Math.round(B.longestTask), err: !document.getElementById('bootErr').classList.contains('hide') ? document.getElementById('bootErr').innerText.slice(0, 300) : null } : null; }).catch(() => null);
// open the game, log the loading stage every 10 s, wait for the title (the timeout is generous for software GL + throttling)
async function open(ctx, errs, o = {}) {
  const p = await ctx.newPage(); await wire(p, errs, o.root || ROOT, o); const t = Date.now();
  await p.goto('http://localhost:8765/index.html');
  const iv = setInterval(async () => { const i = await bootInfo(p); if (i && !i.ready) log(`   … loading: stage ${i.stage} (${Math.round((Date.now() - t) / 1000)} s)`); }, 10000);
  try { await p.waitForSelector('#title:not(.hide)', { timeout: o.timeout || 300000 }); } finally { clearInterval(iv); }
  return { p, titleSec: +((Date.now() - t) / 1000).toFixed(1) };
}
async function newChar(p, name = 'Jordan Hale') {
  await p.click('#bNew'); await p.fill('#fName', name); await p.click('#iNext'); await p.click('#iNext');
  for (let i = 0; i < 3; i++) await (await p.$$('#ipane .chip[data-k=trait]'))[i].click();
  await p.click('#iNext'); await p.click('#iNext'); await p.click('#iNext');
}
async function cont(p) { await p.waitForFunction(() => !document.getElementById('bCont').disabled, null, { timeout: 30000 }); await p.click('#bCont'); }
// in the world: HUD up, a player, the title and intake gone; then intro calls answered the way a player would (their buttons)
async function inWorld(p, timeout = 180000) {
  await p.waitForFunction(() => { const v = window.__vita, vis = id => !document.getElementById(id).classList.contains('hide'); return v && v.player && v.player() && vis('hud') && !vis('title') && !vis('intake'); }, null, { timeout });
  for (let i = 0; i < 4; i++) { const bs = await p.$$('#call:not(.hide) #callBtns button'); if (!bs.length) break; await bs[bs.length - 1].click({ timeout: 60000 }); await p.waitForTimeout(500); }
  await p.evaluate(() => { document.querySelectorAll('#panel:not(.hide) .opts button').forEach(() => {}); });
}
const pos = p => p.evaluate(() => { const pl = window.__vita.player(); return { x: +pl.x.toFixed(2), z: +pl.z.toFixed(2) }; });
// real input: hold W (desktop) or drag the on-screen stick up by touch (phone); the player must move at least a metre
async function input(p, touch) {
  // close anything modal a fresh game can open (a panel answered by its own last button, like a player closing it)
  for (let i = 0; i < 3; i++) { const open = await p.evaluate(() => !document.getElementById('panel').classList.contains('hide')); if (!open) break; await p.keyboard.press('Escape'); await p.waitForTimeout(400); }
  // software GL runs about 1 frame a second and the game clamps each frame's step, so walking covers well under a metre in a few seconds:
  // measure the drift with no input first, then require the input to move the player clearly (>= 0.25 m and 5x the idle drift)
  const z0 = await pos(p); await p.waitForTimeout(4000); const z1 = await pos(p); const idle = Math.hypot(z1.x - z0.x, z1.z - z0.z);
  const a = await pos(p);
  if (!touch) { await p.keyboard.down('w'); await p.waitForTimeout(9000); await p.keyboard.up('w'); }
  else { const r = await p.evaluate(() => { const e = document.getElementById('stick').getBoundingClientRect(); return { x: e.left + e.width / 2, y: e.top + e.height / 2, w: e.width }; });
    if (!r.w) throw new Error('on-screen stick not visible');
    const cdp = await p.context().newCDPSession(p); const tp = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: r.x, y, id: 1 }] });
    await tp('touchStart', r.y); for (let k = 1; k <= 6; k++) { await tp('touchMove', r.y - k * 10); await p.waitForTimeout(80); }
    for (let k = 0; k < 18; k++) { await tp('touchMove', r.y - 60 - (k % 2)); await p.waitForTimeout(500); } await tp('touchEnd'); }
  const b = await pos(p); const moved = Math.hypot(b.x - a.x, b.z - a.z); const ok = moved >= .25 && moved > idle * 5;
  // diagnostic only (does not change the verdict): what could have held the player still
  const why = ok ? '' : ' ' + JSON.stringify(await p.evaluate(b => { const v = window.__vita, pl = v.player(), pn = document.getElementById('panel'), $ = id => document.getElementById(id);
    return { panel: pn.classList.contains('hide') ? null : (pn.querySelector('h3') || {}).textContent, ko: !!pl.ko, lock: pl.lock, interior: !!(v.interior && v.interior()), fade: $('fade') && $('fade').classList.contains('on'), mg: $('mg') && !$('mg').classList.contains('hide'), driving: !!(v.driving && v.driving()), spd: pl.spd, at: [b.x, b.z] }; }, b).catch(e => String(e)));
  return { moved: +moved.toFixed(2) + ' (idle ' + idle.toFixed(2) + ')' + why, ok };
}
// stability: frames keep coming for `sec` seconds (software GL is slow: at least a few frames), page answers, no errors
async function stable(p, errs, sec = 12) {
  const n0 = errs.length; const fr = await p.evaluate(s => new Promise(res => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t < s * 1000) requestAnimationFrame(f); else res(n); }; requestAnimationFrame(f); }), sec);
  const heap = await p.evaluate(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null);
  return { frames: fr, heapMB: heap, newErrors: errs.length - n0, ok: fr >= 3 && errs.length === n0 };
}
// what a save holds that a player would notice losing
const digestOf = (S, cit) => ({ name: S.name, money: S.money, t: S.t, home: S.home, guns: (S.guns || []).map(g => g.id + ':' + g.loaded), ammo: JSON.stringify(S.ammo || {}), items: (S.items || []).map(i => i.id || i.name),
  car: S.car ? S.car.spec + '/' + S.car.color : null, cases: (S.cases || []).length, record: (S.record || []).length, jobs: (S.jobs || []).map(j => j.id + '@' + j.venue),   rels: (cit || []).filter(c => c.met || c.aff || c.rel).map(c => `${c.id}:${c.aff | 0}/${c.trust | 0}/${c.rel || ''}`).sort().join(','), skills: S.skills, stats: S.stats });
const savedDigest = p => p.evaluate(dg => { const raw = localStorage.getItem('vita_save_v2'); if (!raw) return null; const d = JSON.parse(raw); return (new Function('return ' + dg))()(d.S, d.cit); }, digestOf.toString());
const liveDigest = p => p.evaluate(dg => { const v = window.__vita, S = v.S; const cit = v.P.citizens; return (new Function('return ' + dg))()(S, cit && cit.filter(c => c.met || c.aff || c.rel)); }, digestOf.toString());
// give the character things a long-time player has: money, two guns and ammo, an item, a friend, an open case, a car
const ENRICH = () => { const v = window.__vita, S = v.S; S.money = 4321.5; S.guns = S.guns || []; S.guns.push({ id: 'g19', cond: 1, hist: false, street: false, loaded: 12 }, { id: 'm500', cond: .8, hist: true, street: true, loaded: 3 });
  S.ammo = Object.assign(S.ammo || {}, { '9mm': 37, '12 ga': 9 }); S.items = S.items || []; S.items.push({ id: 'it_test_watch', name: 'Gold watch', value: 180, stolen: true });
  const c = v.P.citizens.find(x => x.alive && x.age >= 21 && !x.met && x.job !== 'officer'); c.met = true; c.aff = 42; c.trust = 31; c.rel = 'friend'; c.num = true; c.touched = true;
  (S.cases ||= []).push({ id: S.cases.length + 1, kind: 'Assault', sev: 2, victim: null, day: 1, ev: .4, where: 'the street', closed: false, t: S.t });
  return c.id; };
// close-the-tab save, plus the game's own save call (what the 30 s autosave does): builds before Phase 2 (a2bd213) had no save on close
const forceSave = p => p.evaluate(() => { dispatchEvent(new Event('pagehide')); dispatchEvent(new Event('beforeunload')); const v = window.__vita; if (v && v.Sim && v.Sim.save) v.Sim.save(); });
// The game keeps running after Continue, so the clock may only move forward (by < 2 game hours) and trained stats/skills may drift
// by < 0.05 (continuous decay and training). Every other field must be identical.
const near = (x, y, tol) => typeof x === 'number' && typeof y === 'number' && Math.abs(x - y) < tol;
function diff(a, b) { const out = [], put = (k, x, y) => out.push(`${k}: ${JSON.stringify(x).slice(0, 80)} → ${JSON.stringify(y).slice(0, 80)}`); b = b || {};
  for (const k of Object.keys(a || {})) { const x = a[k], y = b[k];
    if (k === 't') { if (!(typeof y === 'number' && y >= x && y - x < 120)) put(k, x, y); continue; }
    if (k === 'stats' || k === 'skills') { const ks = new Set([...Object.keys(x || {}), ...Object.keys(y || {})]); for (const s of ks) if (!near((x || {})[s], (y || {})[s], .05)) put(k + '.' + s, (x || {})[s], (y || {})[s]); continue; }
    if (JSON.stringify(x) !== JSON.stringify(y)) put(k, x, y); }
  return out; }

function record(id, name, checks, extra = {}) { const ok = checks.every(c => c.ok); results.push({ id, name, result: ok ? 'PASS' : 'FAIL', checks, ...extra }); log(`${ok ? 'PASS' : 'FAIL'} ${id} ${name}`); for (const c of checks) log(`     ${c.ok ? 'ok ' : 'BAD'} ${c.what}${c.detail ? ' — ' + c.detail : ''}`); }
function notRun(id, name, why) { results.push({ id, name, result: 'NOT RUN', why }); log(`NOT RUN ${id} ${name} — ${why}`); }

// ---------------- scenarios ----------------
const S = {};
// 3 + 2 + 9: no save at all, a new character, desktop
S.fresh = async () => { const { b, ctx } = await launch(); const errs = [];
  try { const { p, titleSec } = await open(ctx, errs); const bi = await bootInfo(p); const contDisabled = await p.evaluate(() => document.getElementById('bCont').disabled);
    await newChar(p); await inWorld(p); const inp = await input(p, false); const st = await stable(p, errs); await forceSave(p); const saved = await savedDigest(p);
    record('T3/T2/T9', 'No save → new character (desktop)', [{ what: 'title reached', ok: true, detail: `${titleSec} s; stages ${bi.stages.join(' ')}` }, { what: 'Continue disabled with no save', ok: contDisabled },
      { what: 'entered the world', ok: true }, { what: 'keyboard input moves the player', ok: inp.ok, detail: `${inp.moved} m` }, { what: 'stable', ok: st.ok, detail: `${st.frames} frames/12 s, heap ${st.heapMB} MB, new errors ${st.newErrors}` },
      { what: 'new game saved', ok: !!saved && saved.name === 'Jordan Hale' }, { what: 'no page errors', ok: !errs.length, detail: errs.slice(0, 2).join(' || ') }], { titleSec, readyMs: bi.readyMs, longestTaskMs: bi.longest });
  } finally { await b.close(); } };

// 1 + 5 + 11 + 4 + 6: a rich save on this build → close → reopen → Continue (field-by-field); refreshes during loading; repeated launches
S.existing = async () => { const { b, ctx } = await launch(); const errs = [];
  try { let { p } = await open(ctx, errs); await newChar(p, 'Rae Okafor'); await inWorld(p); await p.evaluate(ENRICH); await forceSave(p); const before = await savedDigest(p); const rawBefore = await p.evaluate(() => localStorage.getItem('vita_save_v2'));
    await p.close(); log('   saved a rich game and closed the tab:', JSON.stringify(before).slice(0, 220));
    // close and reopen → Continue
    ({ p } = await open(ctx, errs)); const rawAtTitle = await p.evaluate(() => localStorage.getItem('vita_save_v2')); await cont(p); await inWorld(p); const live = await liveDigest(p); const d1 = diff(before, live);
    const inp = await input(p, false); const st = await stable(p, errs);
    record('T1/T5/T11', 'Existing save: close → reopen → Continue (inventory, weapons, relationships, world state)', [{ what: 'save untouched by opening the game', ok: rawAtTitle === rawBefore },
      { what: 'entered the world from the save', ok: true }, { what: 'loaded state equals the save', ok: !d1.length, detail: d1.length ? d1.join('; ') : `money ${live.money}, guns ${live.guns.join(' ')}, items ${live.items.join(' ')}, rels ${live.rels}, cases ${live.cases}` },
      { what: 'keyboard input moves the player', ok: inp.ok, detail: `${inp.moved} m` }, { what: 'stable', ok: st.ok, detail: `${st.frames} frames/12 s, heap ${st.heapMB} MB` }, { what: 'no page errors', ok: !errs.length, detail: errs.slice(0, 2).join(' || ') }]);
    await forceSave(p); const ref = await savedDigest(p); const rawRef = await p.evaluate(() => localStorage.getItem('vita_save_v2')); await p.close();
    // refresh during loading, at three different stages, then a normal launch
    // The refresh is fired the moment a stage starts. A stage like "city" blocks the page's main thread while it builds, so polling from
    // inside the page can't see it: a MutationObserver on the loading message fires in the microtask right after the stage is marked
    // (before the build starts) and tells the test through a binding, and the test reloads while that stage is running.
    const checks = []; for (const stg of ['people', 'city', 'population']) { const q = await ctx.newPage(); await wire(q, errs); let seen = null;
      const reached = new Promise(res => q.exposeBinding('__stageSeen', (src, s) => { if (s === stg && !seen) { seen = s; res(s); } }));
      await q.addInitScript(() => { document.addEventListener('DOMContentLoaded', () => { const m = document.getElementById('lmsg'); if (!m) return;
        new MutationObserver(() => { const B = window.__vitaBoot; if (B && window.__stageSeen) window.__stageSeen(B.stage); }).observe(m, { childList: true, characterData: true, subtree: true }); }); });
      await q.goto('http://localhost:8765/index.html');
      const hit = await Promise.race([reached.then(() => true), new Promise(r => setTimeout(() => r(false), 120000))]);
      await q.reload({ waitUntil: 'commit' }).catch(() => {}); await q.waitForTimeout(300); const r2 = await q.evaluate(() => localStorage.getItem('vita_save_v2')).catch(() => null); await q.waitForSelector('#title:not(.hide)', { timeout: 300000 });
      checks.push({ what: `refreshed during "${stg}" → loads to title again, save unchanged`, ok: hit && r2 === rawRef, detail: hit ? '' : 'stage not observed' }); await q.close(); }
    ({ p } = await open(ctx, errs)); await cont(p); await inWorld(p); const live2 = await liveDigest(p); const d2 = diff(ref, live2); const inp2 = await input(p, false); const st2 = await stable(p, errs, 8);
    record('T4', 'Refresh during loading (3 stages), then Continue', [...checks, { what: 'Continue after the interrupted loads: state equals the save', ok: !d2.length, detail: d2.join('; ') }, { what: 'input + stable', ok: inp2.ok && st2.ok, detail: `${inp2.moved} m, ${st2.frames} frames` }, { what: 'no page errors', ok: !errs.length, detail: errs.slice(0, 2).join(' || ') }]);
    await forceSave(p); await p.close();
    // repeated launches: five full launches in the same profile, each to the world and back out
    const runs = []; for (let k = 0; k < 5; k++) { const sv = await (async () => { const q = await ctx.newPage(); await wire(q, errs); await q.goto('http://localhost:8765/package.json').catch(() => {}); const raw = await q.evaluate(() => localStorage.getItem('vita_save_v2')).catch(() => null); await q.close(); return raw; })();
      const o = await open(ctx, errs); const atTitle = await o.p.evaluate(() => localStorage.getItem('vita_save_v2')); await cont(o.p); await inWorld(o.p); const lv = await liveDigest(o.p); const iv = await input(o.p, false); const sb = await stable(o.p, errs, 6); const bi = await bootInfo(o.p);
      runs.push({ k, titleSec: o.titleSec, readyMs: bi.readyMs, heapMB: sb.heapMB, moved: iv.moved, frames: sb.frames, saveSame: atTitle === sv, name: lv.name, money: lv.money, guns: lv.guns.length, ok: iv.ok && sb.ok && atTitle === sv && lv.guns.length === 2 });
      await forceSave(o.p); await o.p.close(); }
    record('T6', 'Repeated launches (5× title → Continue → world → close)', runs.map(r => ({ what: `launch ${r.k + 1}`, ok: r.ok, detail: `title ${r.titleSec} s, ready ${r.readyMs} ms, heap ${r.heapMB} MB, moved ${r.moved} m, ${r.frames} frames, save unchanged at title: ${r.saveSame}, guns ${r.guns}, money ${r.money}` })).concat([{ what: 'no page errors', ok: !errs.length, detail: errs.slice(0, 2).join(' || ') }]), { runs });
  } finally { await b.close(); } };

// 1 + 11 (backward compatibility): a rich save made by the previous published build, continued in this one
S.oldsave = async () => { if (!fs.existsSync(OLD_ROOT + 'index.html')) return notRun('T1b/T11b', 'Save from the previous published build', 'old build not found at ' + OLD_ROOT);
  const { b, ctx } = await launch(); const errs = [], errsA = [];
  try { let { p } = await open(ctx, errsA, { root: OLD_ROOT }); await newChar(p, 'Sam Ortega'); await inWorld(p); const fid = await p.evaluate(ENRICH); await forceSave(p); const before = await savedDigest(p); await p.close();
    log('   previous build saved:', JSON.stringify(before).slice(0, 200));
    ({ p } = await open(ctx, errs)); await cont(p); await inWorld(p); const live = await liveDigest(p); const d = diff(before, live); const inp = await input(p, false); const st = await stable(p, errs);
    const friend = await p.evaluate(id => { const c = window.__vita.P.citizens[id]; return c && { met: c.met, aff: c.aff, trust: c.trust, rel: c.rel, num: c.num }; }, fid);
    record('T1b/T11b', `Save from an earlier build (${path.basename(OLD_ROOT)}) → this build`, [{ what: 'Continue enters the world', ok: true }, { what: 'state equals the old save', ok: !d.length, detail: d.length ? d.join('; ') : `guns ${live.guns.join(' ')}, ammo ${live.ammo}, items ${live.items.join(' ')}` },
      { what: 'relationship kept', ok: !!friend && friend.met && friend.aff === 42 && friend.trust === 31 && friend.rel === 'friend', detail: JSON.stringify(friend) },
      { what: 'keyboard input moves the player', ok: inp.ok, detail: `${inp.moved} m` }, { what: 'stable', ok: st.ok, detail: `${st.frames} frames/12 s, heap ${st.heapMB} MB` }, { what: 'no page errors (this build)', ok: !errs.length, detail: errs.slice(0, 2).join(' || ') }]);
  } finally { await b.close(); } };

// 7 + 8: phones, upright and sideways: new character, then close → reopen → Continue, moving by touch both times
for (const dev of ['portrait', 'landscape']) S[dev] = async () => { const { b, ctx } = await launch({ dev }); const errs = [];
  try { let { p, titleSec } = await open(ctx, errs); await newChar(p); await inWorld(p); const i1 = await input(p, true); const s1 = await stable(p, errs); await forceSave(p); const before = await savedDigest(p); await p.close();
    ({ p } = await open(ctx, errs)); await cont(p); await inWorld(p); const live = await liveDigest(p); const d = diff(before, live); const i2 = await input(p, true); const s2 = await stable(p, errs);
    record(dev === 'portrait' ? 'T7' : 'T8', `Mobile ${dev}: new character, then reopen → Continue (touch stick)`, [{ what: 'title reached', ok: true, detail: titleSec + ' s' },
      { what: 'new character: touch input moves the player', ok: i1.ok, detail: i1.moved + ' m' }, { what: 'new character: stable', ok: s1.ok, detail: `${s1.frames} frames, heap ${s1.heapMB} MB` },
      { what: 'Continue: state equals the save', ok: !d.length, detail: d.join('; ') }, { what: 'Continue: touch input moves the player', ok: i2.ok, detail: i2.moved + ' m' }, { what: 'Continue: stable', ok: s2.ok, detail: `${s2.frames} frames` },
      { what: 'no page errors', ok: !errs.length, detail: errs.slice(0, 2).join(' || ') }], { titleSec });
  } finally { await b.close(); } };

// 12: constrained CPU (4× and 6× slower) and memory (V8 heap capped at 512 MB), phone in landscape
S.constrained = async () => { for (const thr of [4, 6]) { const { b, ctx } = await launch({ dev: 'landscape', heapMB: 512 }); const errs = [];
  try { const { p, titleSec } = await open(ctx, errs, { throttle: thr, timeout: 480000 }); const bi = await bootInfo(p); await newChar(p); await inWorld(p, 300000); const i1 = await input(p, true); const s1 = await stable(p, errs, 15);
    record(`T12-${thr}x`, `Constrained: CPU ${thr}× slower, JS heap capped at 512 MB (phone landscape)`, [{ what: 'title reached', ok: true, detail: `${titleSec} s (ready ${bi.readyMs} ms, longest task ${bi.longest} ms)` },
      { what: 'entered the world', ok: true }, { what: 'touch input moves the player', ok: i1.ok, detail: i1.moved + ' m' }, { what: 'stable', ok: s1.ok, detail: `${s1.frames} frames/15 s, heap ${s1.heapMB} MB` }, { what: 'no page errors', ok: !errs.length, detail: errs.slice(0, 2).join(' || ') }], { titleSec, readyMs: bi.readyMs, longestTaskMs: bi.longest });
  } finally { await b.close(); } } };

// safeguards: a damaged save is kept and the backup is used; a missing 3D engine is reported with a retry instead of a frozen bar
S.safeguards = async () => { const { b, ctx } = await launch(); const errs = [];
  try { let { p } = await open(ctx, errs); await newChar(p, 'Lee Varga'); await inWorld(p); await p.evaluate(ENRICH); await forceSave(p); const good = await p.evaluate(() => localStorage.getItem('vita_save_v2')); const gd = await savedDigest(p); await p.close();
    // damaged main save + a good backup
    let q = await ctx.newPage(); await wire(q, errs); await q.goto('http://localhost:8765/index.html'); await q.evaluate(g => { localStorage.setItem('vita_save_v2_prev', g); localStorage.setItem('vita_save_v2', '{"S":{"name":"Lee Varga","t":'); localStorage.removeItem('vita_save_v2_unreadable'); }, good); await q.close();
    ({ p } = await open(ctx, errs)); await cont(p); await inWorld(p); const live = await liveDigest(p); const d = diff(gd, live); const note = await p.evaluate(() => document.getElementById('notes') ? document.getElementById('notes').innerText : document.body.innerText).catch(() => '');
    const kept = await p.evaluate(() => localStorage.getItem('vita_save_v2_unreadable')); const inp = await input(p, false); await p.close();
    // damaged save with no backup: Continue explains, nothing is deleted, a new character still works
    q = await ctx.newPage(); await wire(q, errs); await q.goto('http://localhost:8765/index.html'); await q.evaluate(() => { localStorage.removeItem('vita_save_v2_prev'); for (const k of Object.keys(localStorage)) if (/^vita_gen_\d+$/.test(k)) localStorage.removeItem(k); /* Phase 4: rolling generations are backups too */ localStorage.removeItem('vita_save_v2_unreadable'); localStorage.setItem('vita_save_v2', 'garbage{'); }); await q.close();
    ({ p } = await open(ctx, errs)); await cont(p); await p.waitForTimeout(1500); const msg = await p.evaluate(() => document.body.innerText.match(/couldn.t be read[^\n]*/i)?.[0] || null); const still = await p.evaluate(() => [localStorage.getItem('vita_save_v2'), localStorage.getItem('vita_save_v2_unreadable')]);
    const onTitle = await p.evaluate(() => !document.getElementById('title').classList.contains('hide')); await p.close();
    // no 3D engine (CDN unreachable)
    const e3 = []; const c = await ctx.newPage(); await wire(c, e3, ROOT, { blockCdn: true, allow: [/ERR_CONNECTION_REFUSED|Failed to load resource/] }); await c.goto('http://localhost:8765/index.html');
    let shown = null; try { await c.waitForSelector('#bootErr:not(.hide)', { timeout: 20000 }); shown = await c.evaluate(() => document.getElementById('bootErr').innerText); } catch (e) {}
    const hasRetry = await c.evaluate(() => !!document.getElementById('bootRetry')); await c.close();
    // engine reachable but one game module missing: the box must name the game files, not the engine
    const e4 = []; const m = await ctx.newPage(); await wire(m, e4, ROOT, { missing: '/js/world.js', allow: [/404|Failed to load resource/] }); await m.goto('http://localhost:8765/index.html');
    let shownM = null; try { await m.waitForSelector('#bootErr:not(.hide)', { timeout: 20000 }); shownM = await m.evaluate(() => document.getElementById('bootErr').innerText); } catch (e) {}
    await m.close();
    record('SG', 'Startup safeguards (damaged save, backup save, engine unavailable)', [{ what: 'damaged save + backup: Continue loads the backup, state equals it', ok: !d.length, detail: d.join('; ') },
      { what: 'damaged save copied aside, not deleted', ok: kept === '{"S":{"name":"Lee Varga","t":' }, { what: 'player told the backup was used', ok: /save before it was loaded|newest backup was loaded/i.test(note), detail: (note.match(/[^\n]*backup[^\n]*/i) || [''])[0].slice(0, 160) } /* Phase 4 wording: "…so the newest backup was loaded" */,
      { what: 'game playable after recovery', ok: inp.ok, detail: inp.moved + ' m' }, { what: 'damaged save, no backup: clear message, stays on title', ok: !!msg && onTitle, detail: msg || '' },
      { what: '…and the damaged save is still there', ok: still[0] === 'garbage{' && still[1] === 'garbage{' }, { what: 'engine unreachable: error with retry, not a frozen bar', ok: !!shown && /3D engine/.test(shown) && hasRetry, detail: (shown || 'nothing shown').replace(/\n+/g, ' / ').slice(0, 160) },
      { what: 'game file missing, engine fine: says game files, not the engine', ok: !!shownM && /game files/.test(shownM) && !/3D engine/.test(shownM), detail: (shownM || 'nothing shown').replace(/\n+/g, ' / ').slice(0, 160) },
      { what: 'no page errors', ok: !errs.length, detail: errs.slice(0, 2).join(' || ') }]);
  } finally { await b.close(); } };

module.exports = { launch, wire, open, newChar, cont, inWorld, pos, input, stable, forceSave, savedDigest, liveDigest, diff };
if (require.main === module) (async () => {
  const want = process.argv.slice(2); const order = ['fresh', 'existing', 'oldsave', 'portrait', 'landscape', 'constrained', 'safeguards'];
  for (const k of want.length ? want : order) { if (!S[k]) { log('unknown scenario', k); continue; } log(`== ${k} ==`); const t = Date.now();
    try { await S[k](); } catch (e) { results.push({ id: k, name: k, result: 'FAIL', error: e.message.split('\n')[0] }); log(`FAIL ${k}: ${e.message.split('\n')[0]}`); }
    log(`   (${Math.round((Date.now() - t) / 1000)} s)`); }
  console.log('\n==== startup summary ===='); for (const r of results) console.log(`${r.result.padEnd(8)} ${r.id.padEnd(10)} ${r.name}${r.error ? ' — ' + r.error : ''}${r.why ? ' — ' + r.why : ''}`);
  const out = path.join(__dirname, 'startup-results' + (process.env.VITA_TAG ? '-' + process.env.VITA_TAG : '') + '.json'); fs.writeFileSync(out, JSON.stringify({ root: ROOT, when: new Date().toISOString(), results }, null, 1));
  process.exit(results.some(r => r.result === 'FAIL') ? 1 : 0);
})();
