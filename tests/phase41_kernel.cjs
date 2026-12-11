// Phase 4.1B simulation kernel in the real game (headless Chromium, software GL): every check runs real rAF frames of the
// game's own loop (frameInner) — worldStep is only used where the check is about worldStep (K5).
// The script works on two builds:
//   - the new build (DEC-006): uses __vita.Pause / __vita.simCalls / __vita.speedCap when present (names below);
//   - the old build (e.g. VITA_ROOT=<baseline copy>): the same checks drive the old UI (pause menu, speed buttons, runMini)
//     so the OLD behaviour is measured; a check whose subject does not exist there is reported NOT RUN, never passed.
// API names assumed for the new build (report mismatches to the primary session):
//   __vita.Pause.{hold(reason)→token, release(token), frozen(), reasons()}  (also accepted: window.Pause)
//   __vita.simCalls() → { frame: n, test: n }      __vita.speedCap() → { cap: 1, reason } | null
//   __vita.invariants() → [{ name, ok, violations, dependency }]   (read only, reported as info)
// R0 (VITA-BUG-0152, 0154; test-script change, NOT yet run): the frozen categories are t, needs (S.needs), stats (S.stats),
//   injury (player S.injury/ill/intox) and health (citizen bleed / knocked-out timers), each with a moving control armed through
//   the game's own life.js injure() and the player's intoxication; K6c/K6d assert the warrant's outcome (no-show, then arrest).
//   Hooks relied on (js/game.js window.__vita): S, LF (injure, units, L, incById), M, P, Pause.reasons, setClock, interior,
//   enterLot, exitLot, closePanel, Sim.crime, crimeCtx, setSpeed, player, runMini, chase, walkers, traffic, SG, unitVis.
// Usage: VITA_THREE_DIR=…/node_modules/three/ [VITA_ROOT=…] node tests/phase41_kernel.cjs
//   QA_ONLY=K1,K6 runs only those; QA_FROM=K4 resumes from that check (keeps earlier results in QA_RESULTS);
//   QA_RESULTS=<jsonl> (default scratchpad). Exit 1 on any failure or any check NOT RUN.
const fs = require('fs');
const boot = require('./boot.cjs');
// K9 runs last: firing a gun in the street has real consequences (police, injury, arrest, a prison term) that change the life
const STEPS = ['K1', 'K2', 'K3', 'K4', 'K5', 'K7', 'K10', 'K8', 'K6', 'K9'];
const RES = process.env.QA_RESULTS || '/tmp/claude-0/s/106474429993/scratchpad/qa41b_results.jsonl';
const FROM = process.env.QA_FROM || null; if (FROM && !STEPS.includes(FROM)) { console.error('unknown QA_FROM ' + FROM); process.exit(2); }
const ONLY = process.env.QA_ONLY ? process.env.QA_ONLY.split(',') : null;
if (!FROM) { try { fs.unlinkSync(RES); } catch (e) {} }
const t0 = Date.now(); const log = (...a) => console.log(`[${new Date().toISOString().slice(11, 19)} +${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);
let STEP = null;
// ok: true = PASS, false = FAIL, null = NOT RUN (with the reason in detail)
const check = (what, ok, detail = '') => { if (ok !== null) ok = !!ok; const d = typeof detail === 'string' ? detail : JSON.stringify(detail);
  fs.appendFileSync(RES, JSON.stringify({ step: STEP, what, ok, detail: d.slice(0, 900), at: Date.now() }) + '\n');
  log((ok === null ? 'NOT RUN ' : ok ? 'PASS ' : 'FAIL ') + `[${STEP}] ` + what + (d ? ' — ' + d.slice(0, 500) : '')); return ok; };

// ---------- in-page helpers (installed once per page) ----------
const HELPERS = () => { const v = window.__vita;
  window.__qa = {};
  const Q = window.__qa;
  Q.api = () => ({ Pause: !!(v.Pause || window.Pause), simCalls: typeof v.simCalls === 'function', speedCap: typeof v.speedCap === 'function', setClock: typeof v.setClock === 'function', invariants: typeof v.invariants === 'function', addEvidence: !!(v.Sim && v.Sim.addEvidence) });
  Q.Pause = () => v.Pause || window.Pause || null;
  // wait n real frames of the page (rAF), with a wall-clock limit; returns { frames, ms }
  Q.frames = (n, maxMs = 180000) => new Promise(res => { const st = performance.now(); let k = 0; const to = setTimeout(() => res({ frames: k, ms: performance.now() - st, timeout: true }), maxMs);
    const f = () => { k++; if (k >= n) { clearTimeout(to); res({ frames: k, ms: performance.now() - st }); } else requestAnimationFrame(f); }; requestAnimationFrame(f); });
  Q.sigKeys = null;
  Q.snap = () => { const S = v.S, C = v.P.citizens, pl = v.player();
    if (!Q.sigKeys) { Q.sigKeys = [...v.SG.SIG.keys()].sort((a, b) => { const A = v.SG.SIG.get(a), B = v.SG.SIG.get(b); return Math.hypot(A.x - pl.x, A.z - pl.z) - Math.hypot(B.x - pl.x, B.z - pl.z); }).slice(0, 6); }
    const ch = v.chase(); const cs = Q.case != null ? S.cases.find(c => c.id === Q.case) : null;
    // VITA-BUG-0152 (R0): 'needs' is S.needs (it used to read S.stats); stats, the player's injury record and citizens' health
    // clocks are their own categories. Precision is kept high enough that one ×1 frame of change is visible.
    const hv = c => { const h = c.health || {}; return [c.id, h.state || 'ok', h.bleed == null ? null : +(+h.bleed).toFixed(6), h.out == null ? null : +(+h.out).toFixed(6)]; };
    const armedIds = Q.armedBody ? Q.armedBody.ids : [];
    return { t: S.t, needs: JSON.stringify(S.needs), stats: JSON.stringify(S.stats), injury: JSON.stringify([S.injury, S.ill, +(+S.intox || 0).toFixed(8)]),
      walkers: v.walkers.list.map(w => [w.cit ? w.cit.id : -1, +w.g.position.x.toFixed(4), +w.g.position.z.toFixed(4)]),
      traffic: v.traffic.list.filter(c => c.x != null).map((c, i) => [c.id ?? i, +c.x.toFixed(4), +c.z.toFixed(4)]),
      units: v.LF.units().map(u => [u.id, +u.x.toFixed(4), +u.z.toFixed(4), u.state, +(u.tt || 0).toFixed(4)]),
      signals: Q.sigKeys.map(k => { const s = v.SG.state(k, 'ns'); return [k, s.c, +(+s.left).toFixed(4)]; }),
      chase: ch ? [+ch.t.toFixed(4), +ch.lost.toFixed(4)] : null, ev: cs ? cs.ev : null,
      health: [...armedIds.map(id => C[id]), ...C.filter(c => c.health && c.health.state !== 'ok' && !armedIds.includes(c.id)).slice(0, 40)].map(hv) }; };
  // moving controls for the injury and health categories (VITA-BUG-0152): without them both stay unchanged in the unheld control
  // frames and every frozen check on them is vacuous (NOT RUN). Player: a mild intoxication (0.6, below every gameplay threshold
  // of 1) that needsTick lowers every frame; S.injury itself only heals at dayTick, so the player part moves through intox only.
  // Citizens: one shot in a limb (bleeding, state severe) and one knocked out (out timer), through the real life.js injure(),
  // far from the player and with no incident; life.update lowers bleed and out by game minutes. Re-armed when they recover.
  Q.armBody = () => { const S = v.S, C = v.P.citizens, pl = v.player(); const prev = Q.armedBody; const live = id => { const h = C[id] && C[id].health; return h && (h.bleed != null && ['severe', 'critical'].includes(h.state) || h.state === 'out'); };
    let ids = prev && prev.ids.every(live) ? prev.ids : null;
    if (!ids) { const far = v.M.lots.filter(L => L.kind === 'res' && L.door && Math.hypot(L.door.x - pl.x, L.door.z - pl.z) > 1500); const L0 = far[0]; if (!L0) return { err: 'no far lot' };
      const pick = C.filter(c => c.alive !== false && !c.body && (!c.health || c.health.state === 'ok') && c.job !== 'officer' && c.job !== 'paramedic' && c.age >= 18 && c.id !== S.partner).slice(0, 2); if (pick.length < 2) return { err: 'no citizens' };
      v.LF.injure(pick[0], { kind: 'gunshot', zone: 'limb', dmg: 1.2, by: null, inc: null, x: L0.door.x, z: L0.door.z });
      v.LF.injure(pick[1], { kind: 'blunt', ko: true, by: null, inc: null, x: L0.door.x + 2, z: L0.door.z }); ids = pick.map(c => c.id); }
    Q.armedBody = { ids, intox0: prev ? prev.intox0 : S.intox }; S.intox = Math.max(+S.intox || 0, .6);
    return { ids, states: ids.map(id => C[id].health.state), intox: S.intox }; };
  Q.disarmBody = () => { if (Q.armedBody) v.S.intox = Q.armedBody.intox0 || 0; return v.S.intox; };
  Q.diff = (a, b) => { const out = {}; for (const k of Object.keys(a)) { const A = JSON.stringify(a[k]), B = JSON.stringify(b[k]); if (A !== B) {
      if (Array.isArray(a[k]) && Array.isArray(b[k])) { const mb = new Map(b[k].map(r => [JSON.stringify(r[0]), r])); const ch = []; for (const r of a[k]) { const q = mb.get(JSON.stringify(r[0])); if (!q) ch.push(['gone', r]); else if (JSON.stringify(q) !== JSON.stringify(r)) ch.push([r, q]); } for (const r of b[k]) if (!a[k].some(x => JSON.stringify(x[0]) === JSON.stringify(r[0]))) ch.push(['new', r]); out[k] = { n: ch.length, of: a[k].length, first: ch.slice(0, 2) }; }
      else out[k] = { from: A.slice(0, 80), to: B.slice(0, 80) }; } } return out; };
  Q.clickOpt = label => { for (const b of document.querySelectorAll('#panel:not(.hide) .opts button')) if (b.textContent.trim().startsWith(label)) { b.click(); return true; } return false; };
  Q.panelTitle = () => document.querySelector('#panel:not(.hide) h3')?.textContent || null;
  Q.speedBtn = s => { const b = document.querySelector(`#speed button[data-s="${s}"]`); if (b) b.click(); else v.setSpeed(s); };
  Q.quick = k => document.querySelector(`#quick [data-q=${k}]`).click();
  Q.endChase = () => { for (let i = 0; i < 8 && v.chase(); i++) { const ch = v.chase(); if (ch.w) v.dropFromChase(ch.w); else if (ch.backup.length) v.dropFromChase(ch.backup[0]); else ch.t = 99; } return !v.chase(); };
  Q.clean = () => { const mg = document.getElementById('mgSkip'); if (mg && !document.getElementById('mg').classList.contains('hide')) mg.click();
    if (Q.tok != null && Q.Pause()) { Q.Pause().release(Q.tok); Q.tok = null; }
    if (v.driving()) v.exitCar(); if (v.interior()) v.exitLot(); v.closePanel(); if (Q.panelTitle() === 'Paused') Q.clickOpt('Resume');
    document.getElementById('phone').classList.add('hide'); document.getElementById('bigmap').classList.add('hide');
    Q.endChase(); v.S.gunSel = -1; v.setFire(false); Q.speedBtn(1); v.S.masked = false; Q.case = null;
    return { panel: Q.panelTitle(), interior: !!v.interior(), chase: !!v.chase(), reasons: Q.Pause() ? Q.Pause().reasons() : null }; };
  // a clear direction from the player at distance d (not into a building)
  Q.dirClear = d => { const pl = v.player(); for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, x = pl.x + Math.sin(a) * d, z = pl.z + Math.cos(a) * d; if (v.losClear(pl.x, pl.z, x, z)) return a; } return 0; };
  // a police unit driving on screen (drawn by unitFrame): an available police unit sent along a straight 300 m route that starts
  // 15 m beside the player and leads away (nobody in front of it, so its own "don't run anyone over" brake never engages)
  Q.armUnit = () => { const pl = v.player(); const u = v.LF.units().find(q => q.kind === 'police' && (q.state === 'available' || q.state === 'patrol') && q.crew.length) || v.LF.units().find(q => q.kind === 'police');
    if (!u) return null; const a = Q.dirClear(15) + Math.PI / 2, sx = pl.x + Math.sin(a - Math.PI / 2) * 15, sz = pl.z + Math.cos(a - Math.PI / 2) * 15;
    const R = []; for (let i = 1; i <= 30; i++) R.push([sx + Math.sin(a) * i * 10, sz + Math.cos(a) * i * 10]);
    const vis = v.unitVis.get(u.id); if (vis) { vis.v = 0; vis.rot = a; }
    Object.assign(u, { state: 'enroute', inc: null, x: sx, z: sz, route: R, ri: 0, arrived: false, tt: 0, dest: { x: R[29][0], z: R[29][1] } }); Q.unit = u.id; Q.unitStart = { x: sx, z: sz, a }; return u.id; };
  Q.resetUnit = () => { const u = v.LF.units().find(q => q.id === Q.unit); if (!u) return false; const s = Q.unitStart; u.x = s.x; u.z = s.z; u.ri = 0; u.state = 'enroute'; u.arrived = false; const vis = v.unitVis.get(u.id); if (vis) { vis.v = 0; vis.rot = s.a; } return true; };
  Q.unitPos = () => { const u = v.LF.units().find(q => q.id === Q.unit); return u ? { sim: Q.sim(), x: u.x, z: u.z, drawn: !!v.unitVis.get(u.id), state: u.state } : null; };
  // a running chase: a real case from Sim.crime, an off-duty-free officer on the street 40 m away, the game's own copSaw hook
  Q.armChase = (dist = 40) => { Q.endChase(); const pl = v.player(), C = v.P.citizens;
    const r = v.Sim.crime('Shoplifting', 1, v.crimeCtx('the street', {})); Q.case = r && r.id != null ? r.id : (v.S.cases.at(-1) || {}).id;
    const cs = v.S.cases.find(c => c.id === Q.case); if (!cs) return { err: 'no case' };
    if (!v.chase()) { const o = C.find(c => c.job === 'officer' && !c.body && c.alive !== false && !c.inCar && (!c.health || c.health.state === 'ok') && !(c.duty && c.duty.busy) && !(Q.usedO || []).includes(c.id)); if (!o) return { err: 'no officer' }; (Q.usedO ||= []).push(o.id);
      const a = Q.dirClear(dist); const w = v.walkers.addAt(o, pl.x + Math.sin(a) * dist, pl.z + Math.cos(a) * dist, { ...o.look, ...v.P.COP_LOOK }); if (!w) return { err: 'officer walker' }; w.cop = true;
      v.Sim.hooks.copSaw(cs, { w, why: 'qa', quiet: true }); }
    const ch = v.chase(); if (!ch) return { err: 'no chase' }; ch.stun = 0; return { case: Q.case, ev: cs.ev, lead: ch.w && ch.w.cit.id, d: ch.w ? +Math.hypot(ch.w.px - pl.x, ch.w.pz - pl.z).toFixed(1) : null }; };
  // put the chase right at its 'lost' edge: in the old build any stepping frame ends it as 'lost' and adds evidence to the case
  Q.edge = () => { const ch = v.chase(); if (ch) ch.t = 74.97; return !!ch; };
  // S.t per frame over n frames
  Q.capDiag = () => { const pl = v.player(); return { injury: +(+v.S.injury || 0).toFixed(3), pose: pl.pose || null, ko: !!pl.ko, shooters: typeof v.shooters === 'function' ? v.shooters().length : null, chase: !!v.chase(), interior: !!v.interior(), simNow: Q.sim() == null ? null : +Q.sim().toFixed(2), panel: Q.panelTitle() }; };
  Q.sim = () => typeof v.simNow === 'function' ? v.simNow() : null;
  // eff: the clock's effective speed = 6 · game minutes / street seconds (needs simNow; null on the old build, which then uses per-frame rates)
  Q.rate = async n => { const a = v.S.t, s0 = Q.sim(); const f = await Q.frames(n); const d = v.S.t - a, ds = s0 == null ? null : Q.sim() - s0; return { dT: d, eff: ds == null ? null : ds > 0 ? +(6 * d / ds).toFixed(3) : 'no street time passed', diag: Q.capDiag(), perFrame: d / Math.max(1, f.frames), perSec: d / Math.max(.001, f.ms / 1000), frames: f.frames, ms: Math.round(f.ms), cap: typeof v.speedCap === 'function' ? v.speedCap() : 'n/a', tag: (() => { const e = document.getElementById('capTag'); return e ? (e.offsetParent ? e.textContent : '(hidden) ' + e.textContent) : 'n/a'; })() }; };
};

let P = null, ERRS = [];
const ev = (f, a) => P.evaluate(f, a);
async function ensurePage() { if (P) return; log('booting the game (software GL; a few minutes)'); const r = await boot(); P = r.p; ERRS = r.errs; P.setDefaultTimeout(300000);
  await ev(HELPERS); log('booted; api', JSON.stringify(await ev(() => window.__qa.api()))); }
const frames = (n, maxMs) => ev(([n, m]) => window.__qa.frames(n, m), [n, maxMs || 180000]);
const api = () => ev(() => window.__qa.api());

// control (world moves when nothing holds it) + freeze under a hold: per category, so the report shows exactly what leaks
const CATS = ['t', 'needs', 'stats', 'injury', 'health', 'walkers', 'traffic', 'units', 'signals', 'chase', 'ev'];
const CAT_LABEL = { needs: 'needs (S.needs)', stats: 'stats (S.stats)', injury: 'player injury/illness/intoxication', health: 'citizen health clocks (bleed, knocked-out timer)' };
async function controlMoves(n = 5) { const a = await ev(() => window.__qa.snap()); await frames(n); const b = await ev(() => window.__qa.snap()); return await ev(([a, b]) => window.__qa.diff(a, b), [a, b]); }
async function freezeChecks(label, hold, release, n = 6) {
  await ev(() => window.__qa.clean()); await ev(() => window.__qa.armUnit()); const arm = await ev(() => window.__qa.armChase(40)); log(label + ' armed', JSON.stringify(arm));
  const body = await ev(() => window.__qa.armBody()); log(label + ' injury/health controls armed', JSON.stringify(body));
  await frames(3);
  const moved = await controlMoves(5); log(label + ' control (unheld) moved:', Object.keys(moved).join(','));
  // take the hold and put the chase at its 'lost' edge in the same task (no frame between them)
  const h = await ev(hold); const a = await ev(() => { window.__qa.edge(); return window.__qa.snap(); }); log(label + ' hold taken', JSON.stringify(h));
  const fr = await frames(n); const b = await ev(() => window.__qa.snap()); const d = await ev(([a, b]) => window.__qa.diff(a, b), [a, b]);
  check(`${label}: ${fr.frames} real frames ran while held`, fr.frames >= n && !fr.timeout, fr);
  for (const k of CATS) { const leaked = d[k]; const ctrl = k === 'chase' || k === 'ev' ? !!arm.case : !!moved[k];
    if (k === 'chase' && !a.chase) { check(`${label}: chase timer frozen`, null, 'no chase was running at the hold'); continue; }
    const name = CAT_LABEL[k] || k;
    if (!ctrl) { check(`${label}: ${name} frozen`, null, 'vacuous: did not change in the unheld control frames either' + (k === 'injury' || k === 'health' ? ' (control arming: ' + JSON.stringify(body) + ')' : '')); continue; }
    check(`${label}: ${name} frozen`, !leaked, leaked ? { changed: leaked } : ''); }
  const info = await ev(() => { const P = window.__qa.Pause(); return P ? { frozen: P.frozen(), reasons: P.reasons() } : 'no Pause API'; }); log(label + ' pause state', JSON.stringify(info));
  await ev(release); await ev(() => window.__qa.disarmBody()); return { d, info }; }

const S = {};
S.K1 = async () => { await freezeChecks('K1 pause menu', () => { window.__qa.quick('esc'); return window.__qa.panelTitle(); }, () => window.__qa.clickOpt('Resume')); };
S.K2 = async () => { await freezeChecks('K2 speed 0', () => { window.__qa.speedBtn(0); return document.querySelector('#speed button.on')?.dataset.s; }, () => window.__qa.speedBtn(1)); };
S.K3 = async () => { await freezeChecks('K3 minigame', () => { window.__vita.runMini('timing', 'QA kernel', { reps: 4 }); return !document.getElementById('mg').classList.contains('hide'); }, () => document.getElementById('mgSkip')?.click());
  // (review F4, added by the primary session) a second minigame cannot start over the first; skipping the first leaves no hold
  const A = await api(); if (!A.Pause) return check('K3b one minigame at a time; no hold left behind', null, 'Pause API absent in this build');
  const r = await ev(async () => { const v = window.__vita, P = window.__qa.Pause(); const p1 = v.runMini('timing', 'QA one', { reps: 2 }); const r2 = await Promise.race([v.runMini('timing', 'QA two', { reps: 2 }), new Promise(z => setTimeout(() => z('pending'), 1500))]);
    const during = P.reasons(); document.getElementById('mgSkip')?.click(); await p1; await new Promise(z => setTimeout(z, 600)); return { r2, during, after: P.reasons(), hidden: document.getElementById('mg').classList.contains('hide') }; });
  check('K3b a second minigame started over the first returns null at once and takes no hold', r.r2 === null && r.during.filter(x => x === 'minigame').length === 1, r);
  check('K3b after skipping, no minigame hold is left and the overlay is closed', !r.after.includes('minigame') && r.hidden, r); };
S.K4 = async () => {
  // a) the pause menu, then another panel opened and closed through the UI functions (help panel, phone): still frozen
  await freezeChecks('K4a pause menu then help panel closed + phone toggled', () => { const Q = window.__qa, v = window.__vita; Q.quick('esc'); const t1 = Q.panelTitle(); v.showHelp(); const t2 = Q.panelTitle(); v.closePanel(); Q.quick('p'); Q.quick('p'); return { t1, t2, after: Q.panelTitle() }; }, () => window.__qa.clean());
  // b) two holds (speed 0 and the pause menu): Resume releases the menu only; the world stays frozen until speed is restored
  await freezeChecks('K4b speed 0 + pause menu, Resume pressed', () => { const Q = window.__qa; Q.speedBtn(0); Q.quick('esc'); const t = Q.panelTitle(); const ok = Q.clickOpt('Resume'); return { t, resumed: ok, panel: Q.panelTitle() }; }, () => window.__qa.speedBtn(1));
  // c) the API itself (new build only)
  const A = await api();
  if (!A.Pause) check('K4c Pause API: two holds, releasing one keeps frozen()', null, 'Pause API absent in this build');
  else { const r = await ev(() => { const P = window.__qa.Pause(); const a = P.hold('test'), b = P.hold('user'); const f2 = P.frozen(); P.release(a); const f1 = P.frozen(); const rs = P.reasons(); P.release(b); P.release(b); const f0 = P.frozen(); return { f2, f1, rs, f0 }; });
    check('K4c Pause API: two holds, releasing one keeps frozen(); releasing both (one twice) unfreezes', r.f2 && r.f1 && !r.f0, r); }
  // d) (review F1, added by the primary session) the real close key: Esc from the phone or from a pause sub-menu returns to
  //    the pause menu and keeps the world frozen; Esc on the pause menu itself resumes
  if (!A.Pause) check('K4d Esc from the phone / a sub-menu keeps the pause', null, 'Pause API absent in this build');
  else { await ev(() => window.__qa.clean()); await frames(2);
    const st = () => ev(() => ({ menu: window.__qa.Pause().has('menu'), frozen: window.__qa.Pause().frozen(), panel: window.__qa.panelTitle(), phone: !document.getElementById('phone').classList.contains('hide') }));
    await P.keyboard.press('Escape'); const s0 = await st();
    await ev(() => window.__qa.quick('p')); const s1 = await st(); await P.keyboard.press('Escape'); const s2 = await st();
    await ev(() => window.__qa.clickOpt('Load game')); const s3 = await st(); await P.keyboard.press('Escape'); const s4 = await st();
    await P.keyboard.press('Escape'); const s5 = await st();
    check('K4d Esc from the phone opened over the pause menu: still paused, back on the pause menu', s0.menu && s1.phone && s2.menu && s2.frozen && s2.panel === 'Paused' && !s2.phone, { s0, s1, s2 });
    check('K4d Esc from Load game opened from the pause menu: still paused, back on the pause menu', s3.menu && s3.panel !== 'Paused' && s4.menu && s4.frozen && s4.panel === 'Paused', { s3, s4 });
    check('K4d Esc on the pause menu itself resumes', !s5.menu && !s5.frozen, s5); } };
S.K5 = async () => { await ev(() => window.__qa.clean()); await frames(3); const A = await api();
  // a) parity: both the frame loop and worldStep go through simStep
  if (!A.simCalls) check('K5a simCalls: frame loop and worldStep both call simStep', null, '__vita.simCalls absent in this build (no shared simStep to count)');
  else { const c0 = await ev(() => ({ ...window.__vita.simCalls() })); await frames(5); const c1 = await ev(() => ({ ...window.__vita.simCalls() })); await ev(() => window.__vita.worldStep(.05, 10)); const c2 = await ev(() => ({ ...window.__vita.simCalls() }));
    check('K5a real frames call simStep (frame count grows over 5 frames)', (c1.frame || 0) - (c0.frame || 0) >= 4, { c0, c1 });
    check('K5a worldStep(.05, 10) calls simStep at least 10 times as "test"', (c2.test || 0) - (c1.test || 0) >= 10, { c1, c2 }); }
  // b) no double stepping: with the test hold, real frames do not step the world; worldStep still does, by exactly its dt
  const tok = await ev(() => { const P = window.__qa.Pause(); if (!P) return null; window.__qa.tok = P.hold('test'); return window.__qa.tok; });
  if (tok == null) log('K5b: no Pause API — measuring the old build with no way to stop the real loop');
  await ev(() => { window.__qa.armUnit(); }); const a = await ev(() => window.__qa.snap()); const fr = await frames(6); const b = await ev(() => window.__qa.snap()); const d = await ev(([a, b]) => window.__qa.diff(a, b), [a, b]);
  check(`K5b while a test drives the world, ${fr.frames} real frames do not step it (S.t, walkers, traffic, units, signals unchanged)`, !d.t && !d.walkers && !d.traffic && !d.units && !d.signals, d);
  const w = await ev(() => { const v = window.__vita, t1 = v.S.t; v.worldStep(.05, 10); return { dT: v.S.t - t1, speed: document.querySelector('#speed button.on')?.dataset.s }; });
  check('K5b worldStep(.05, 10) at ×1 advances the clock by exactly 0.5 s of play (0.0833 game min, ±2%)', Math.abs(w.dT - .5 / 6) <= .02 * .5 / 6, w);
  await ev(() => window.__qa.clean()); const ctl = await controlMoves(4); check('K5b after the test hold is released, real frames step the world again', !!ctl.t, Object.keys(ctl)); };
S.K7 = async () => { await ev(() => window.__qa.clean()); const id = await ev(() => window.__qa.armUnit()); if (id == null) return check('K7 drawn police unit at ×30', null, 'no police unit');
  const run = async s => { await ev(s => { window.__qa.speedBtn(s); window.__qa.resetUnit(); }, s); await frames(2); await ev(() => window.__qa.resetUnit()); const a = await ev(() => window.__qa.unitPos()); const f = await frames(8); const b = await ev(() => window.__qa.unitPos());
    return { d: Math.hypot(b.x - a.x, b.z - a.z), dsim: a.sim == null ? null : b.sim - a.sim, frames: f.frames, ms: Math.round(f.ms), drawn: a.drawn && b.drawn, state: b.state }; };
  const r1 = await run(1), r30 = await run(30); await ev(() => window.__qa.speedBtn(1));
  const perF = r => r.dsim ? r.d / r.dsim : r.d / Math.max(1, r.frames), ratio = perF(r30) / Math.max(1e-6, perF(r1));
  log('K7', JSON.stringify({ r1, r30, ratio }));
  if (!(r1.drawn && r30.drawn)) return check('K7 drawn police unit moves at street speed at ×30', null, { why: 'unit not drawn on screen', r1, r30 });
  if (r1.d < .05) return check('K7 drawn police unit moves at street speed at ×30', null, { why: 'unit did not move at ×1 (vacuous)', r1 });
  check('K7 a drawn police unit covers about the same distance per real frame at ×30 as at ×1 (ratio < 2)', ratio < 2, { ratio: +ratio.toFixed(2), r1, r30 }); };
S.K9 = async () => { await ev(() => window.__qa.clean()); const A = await api(); const K = {};
  const rate = n => ev(n => window.__qa.rate(n), n);
  await ev(() => window.__qa.speedBtn(30)); await frames(2); const base = await rate(6); log('K9 walking on the street at ×30', JSON.stringify(base));
  if (!(base.perFrame > 0)) return check('K9 baseline ×30 clock runs', false, base);
  const capped = r => r.eff != null ? typeof r.eff === 'number' && r.eff <= 1.5 : r.perFrame < base.perFrame / 8, full = r => r.eff != null ? typeof r.eff === 'number' && r.eff >= 20 : r.perFrame > base.perFrame / 3;
  const recover = async (label, wasCapped) => { if (!wasCapped) return check(`K9 ${label}: chosen ×30 comes back after the reason clears`, null, 'vacuous: the clock was never capped'); const st = Date.now(); let r = null; await new Promise(z => setTimeout(z, 3500)); while (Date.now() - st < 300000) { r = await rate(4); if (full(r)) break; }
    // Test-script change (4.1B regression run, reported; tightened after independent review): if ×30 has not come back
    // because the cap's OWN reason is still genuinely live (DEC-006 keeps ×1 while it is), the reason never cleared and
    // recovery was not measured: NOT RUN, with the evidence. Anything else (no cap but a slow clock, a cap whose reason has
    // no live cause behind it, i.e. a stuck latch) is a FAIL.
    if (!(r && full(r))) { const live = await ev(() => { const v = window.__vita, Q = window.__qa, d = Q.capDiag(), cap = v.speedCap(), pl = v.player(); const street = !d.interior;
        const policeNear = v.LF.units().some(u => u.kind === 'police' && u.drawn && u.inc != null && ['enroute', 'onscene', 'securing'].includes(u.state) && (() => { const I = v.LF.incById(u.inc); return I && I.open && (I.perp === 'player' || I.warrant); })() && Math.hypot(u.x - pl.x, u.z - pl.z) < 150);
        const why = !cap ? null : cap.reason === 'combat' ? (street && d.shooters > 0 ? 'street shooters' : d.pose === 'fight' ? 'fight pose' : null)
          : cap.reason === 'chase' ? (street && d.chase ? 'chase' : null) : cap.reason === 'police stop' ? (d.panel ? 'stop panel: ' + d.panel : null)
          : cap.reason === 'emergency' ? (d.ko ? 'player down' : null) : cap.reason === 'police' ? (street && policeNear ? 'drawn police responding to the player' : null) : null;
        return { cap, diag: d, why }; });
      if (live.why) return check(`K9 ${label}: chosen ×30 comes back after the reason clears`, null, { why: 'the cap reason never cleared: ' + live.why + ' (DEC-006 keeps ×1 while it is live)', r, ...live }); }
    check(`K9 ${label}: chosen ×30 comes back after the reason clears`, r && full(r), { r, base: base.perFrame }); };
  // 0. walking at home keeps ×30
  const inHome = await ev(() => { const v = window.__vita, S = v.S; const L = v.M.lots[S.home >= 0 ? S.home : S.couch]; if (!L) return false; v.enterLot(L); window.__qa.speedBtn(30); return !!v.interior(); }); await frames(2);
  if (!inHome) check('K9 at home: ×30 kept', null, 'no home'); else { /* DEC-006: a cap from before clears after 3 s of street time; let it pass first (≈45 frames at software-GL rates) */ { const t0 = await ev(() => window.__qa.sim()); const st = Date.now(); while (Date.now() - st < 180000) { await frames(5); const t1 = await ev(() => window.__qa.sim()); if (t0 == null || t1 - t0 > 3.5) break; } } const r = await rate(5); check('K9 at home: ×30 kept (no cap)', full(r), { r, base: base.perFrame }); }
  await ev(() => { const v = window.__vita; if (v.interior()) v.exitLot(); window.__qa.speedBtn(30); }); await frames(2);
  // 1. driving
  const dr = await ev(() => { const v = window.__vita; v.giveCar(); v.enterOwn(); return !!v.driving(); }); await frames(2);
  if (!dr) check('K9 driving: clock drops to ×1', null, 'could not get into the own car'); else { const r = await rate(5); K.dr = check('K9 driving: clock drops to ×1 (S.t per frame ≤ 1/8 of ×30 walking)', capped(r), { r, base: base.perFrame }); }
  await ev(() => { const v = window.__vita; if (v.driving()) v.exitCar(); }); if (dr) await recover('driving', K.dr);
  // 2. an active chase, then 3. the police stop panel it leads to
  const arm = await ev(() => { window.__qa.speedBtn(30); return window.__qa.armChase(40); }); await frames(2);
  if (arm.err) check('K9 chase: clock drops to ×1', null, arm); else { const r = await rate(5); K.ch = check('K9 active chase: clock drops to ×1', capped(r), { r, base: base.perFrame }); }
  const stop = await ev(() => { const v = window.__vita, ch = v.chase(), pl = v.player(); if (!ch || !ch.w) return null; ch.w.px = pl.x + .9; ch.w.pz = pl.z; ch.w.g.position.set(pl.x + .9, 0, pl.z); ch.cool = 0; ch.stun = 0; ch.t = 1; return true; });
  let stopT = null; for (let i = 0; i < 30 && stop; i++) { await frames(1); stopT = await ev(() => window.__qa.panelTitle()); if (stopT) break; }
  if (!stopT) check('K9 encounter panel (police stop): clock drops to ×1', null, { why: 'no stop panel opened', stop });
  else { const r = await rate(5); K.st = check(`K9 encounter panel ("${stopT}"): clock drops to ×1`, capped(r), { r, base: base.perFrame }); }
  await ev(() => { window.__vita.closePanel(); window.__qa.endChase(); }); if (!arm.err) await recover('chase / stop', K.ch || K.st);
  // 4. the player firing (the 10 s window)
  const fired = await ev(async () => { const v = window.__vita; v.GN.give('g19', { loaded: 15 }); v.S.gunSel = v.S.guns.length - 1; const l0 = v.S.guns[v.S.gunSel].loaded; v.setFire(true); await window.__qa.frames(3); v.setFire(false); return { l0, l1: v.S.guns[v.S.gunSel].loaded }; });
  if (!(fired.l1 < fired.l0)) check('K9 firing: clock drops to ×1', null, { why: 'no shot fired', fired });
  else { const r = await rate(3); const ok = check('K9 firing: clock drops to ×1 within the 10 s window', capped(r), { r, base: base.perFrame, fired }); await ev(() => { const v = window.__vita; v.S.gunSel = -1; v.setFire(false); v.closePanel(); window.__qa.endChase(); /* clear what the test can clear, as the chase case does; a police response to the shots is left to the game */ }); await recover('firing (window 10 s)', ok); }
  for (let i = 0; i < 3; i++) { log('K9 after firing', JSON.stringify(await ev(() => ({ t: window.__vita.S.t, cap: window.__vita.speedCap(), diag: window.__qa.capDiag(), home: window.__vita.S.home, holds: window.__vita.Pause ? window.__vita.Pause.reasons() : null })))); await frames(5); }
  await ev(() => { window.__vita.S.gunSel = -1; window.__qa.endChase(); });
  if (A.speedCap) log('K9 speedCap now', JSON.stringify(await ev(() => window.__vita.speedCap())));
  await ev(() => window.__qa.clean()); };
S.K10 = async () => { await ev(() => window.__qa.clean()); await frames(2); const base = await ev(() => window.__qa.rate(4));
  for (const [k, name] of [['p', 'phone'], ['m', 'big map']]) { const open = await ev(k => { window.__qa.quick(k); return { phone: !document.getElementById('phone').classList.contains('hide'), map: !document.getElementById('bigmap').classList.contains('hide') }; }, k);
    const r = await ev(() => window.__qa.rate(4)); await ev(k => window.__qa.quick(k), k);
    check(`K10 with the ${name} open the clock still advances (not a pause)`, (name === 'phone' ? open.phone : open.map) && r.dT > 0 && (r.eff != null ? typeof r.eff === 'number' && r.eff >= .5 : true), { open, r, base: base.perFrame }); } };
S.K8 = async () => { await ev(() => window.__qa.clean());
  const r = await ev(() => { const v = window.__vita, Q = window.__qa, S = v.S, pl = v.player(); const L = v.M.lots.filter(l => l && l.kind === 'biz' && l.door).sort((a, b) => Math.hypot(a.door.x - pl.x, a.door.z - pl.z) - Math.hypot(b.door.x - pl.x, b.door.z - pl.z))[0];
    S.masked = true; S.misc.seenMasked = null; Q.quick('esc'); const paused = Q.panelTitle(); v.enterLot(L); const I = v.interior(); if (Q.panelTitle() !== 'Paused') Q.quick('esc'); return { lot: L.name, paused, panel: Q.panelTitle(), inside: !!I, seamless: !!(I && I.seamless) }; });
  log('K8 entered masked while paused', JSON.stringify(r));
  const st = Date.now(); const f = await frames(12); await new Promise(z => setTimeout(z, Math.max(0, 3000 - (Date.now() - st))));
  const during = await ev(() => ({ seen: window.__vita.S.misc.seenMasked, entry: window.__vita.interior() && window.__vita.interior().maskedEntry, panel: window.__qa.panelTitle() }));
  check(`K8 masked arrival does not fire while paused (${f.frames} frames, ${((Date.now() - st) / 1000).toFixed(0)} s)`, !during.seen, { during, r });
  await ev(() => window.__qa.clickOpt('Resume')); let after = null; for (let i = 0; i < 40; i++) { await frames(3); after = await ev(() => window.__vita.S.misc.seenMasked); if (after) break; }
  check('K8 masked arrival fires after resume', !!after, after);
  await ev(() => window.__qa.clean()); };
S.K6 = async () => { await ev(() => window.__qa.clean());
  const r = await ev(() => { const v = window.__vita, S = v.S; const c = v.Sim.crime('Burglary', 2, v.crimeCtx('the street', {})); const id = c && c.id != null ? c.id : S.cases.at(-1).id; const cs = S.cases.find(x => x.id === id); cs.closed = false;
    S.waitingArrest = id; S.warrant = null; const lot = S.home >= 0 ? S.home : S.couch; const L = v.M.lots[lot]; if (!L) return { id, lot, inside: false, why: 'no home or couch' }; v.enterLot(L); const I = v.interior(); return { id, lot, name: L && L.name, inside: !!I, seamless: !!(I && I.seamless) }; });
  log('K6 open warrant case, inside', JSON.stringify(r));
  if (!r.inside || r.seamless) return check('K6 warrant served inside a non-seamless interior', null, { why: 'not in a non-seamless interior', r });
  let w = null, n = 0; const st = Date.now(); while (Date.now() - st < 420000) { await frames(5); n += 5; w = await ev(() => { const S = window.__vita.S; return S.warrant ? { ...S.warrant, inside: !!window.__vita.interior(), inc: window.__vita.LF.L().inc.filter(i => i.warrant).length } : null; }); if (w) break; }
  check(`K6 the warrant check fires in real frames while the player is inside (${n} frames, ${((Date.now() - st) / 1000).toFixed(0)} s)`, !!(w && w.cs === r.id), { w, r });
  check('K6 the warrant visit is dispatched (serveWarrant called)', !!(w && w.tries >= 1), w);
  // K6b (re-review N1, added by the primary session): at ×30 the officer at the door is caught — the knock panel appears;
  // the visit must not close as 'nobody home' while the player is inside
  if (w && w.tries >= 1) { await ev(() => window.__qa.speedBtn(30)); let k = null; const s2 = Date.now();
    while (Date.now() - s2 < 600000) { await frames(5); k = await ev(id => { const v = window.__vita, I = v.LF.L().inc.filter(i => i.warrant && i.caseId === id).at(-1); return { panel: window.__qa.panelTitle(), served: I ? I.served || null : 'no incident', open: I ? I.open : null, inside: !!v.interior() }; }, r.id); if (k.panel === 'Knocking at the door' || k.served === 'nobody home') break; }
    check('K6b at ×30 the warrant knock is caught while the player is inside (not "nobody home")', k && k.panel === 'Knocking at the door', k);
    // K6c (VITA-BUG-0154, R0): the warrant is EXECUTED, not only knocked. Branch 1, the player keeps quiet: the visit must end as
    // a no-show (incident closed, served 'nobody home'), the case stays open with the 'ignored a warrant knock' evidence, no arrest.
    const knocked = !!(k && k.panel === 'Knocking at the door');
    const pre = await ev(id => { const S = window.__vita.S, cs = S.cases.find(x => x.id === id); return { record: S.record.length, ledger: (cs.ledger || []).map(e => e.src) }; }, r.id);
    await ev(() => { if (window.__qa.panelTitle() === 'Knocking at the door') window.__qa.clickOpt('Keep quiet'); });
    if (!knocked) check('K6c keeping quiet at the knock ends the visit as a no-show; the case stays open; no arrest', null, 'no knock panel appeared in K6b');
    else { let q = null; const s3 = Date.now(); while (Date.now() - s3 < 420000) { await frames(5); q = await ev(id => { const v = window.__vita, S = v.S, I = v.LF.L().inc.filter(i => i.warrant && i.caseId === id).at(-1), cs = S.cases.find(x => x.id === id);
        return { open: I ? I.open : null, served: I ? I.served || null : 'no incident', caseClosed: !!cs.closed, ignored: (cs.ledger || []).some(e => e.src === 'ignored a warrant knock'), record: S.record.length, waiting: S.waitingArrest, warrant: !!S.warrant, inside: !!v.interior() }; }, r.id); if (q.open === false) break; }
      check('K6c keeping quiet at the knock ends the visit as a no-show; the case stays open; no arrest', q && q.open === false && q.served === 'nobody home' && !q.caseClosed && q.ignored && q.record === pre.record && q.waiting === r.id, { q, pre }); }
    // K6d branch 2, the player opens the door at the NEXT visit: the arrest is executed (case closed, warrant cleared, the visit
    // closed as 'arrested', one record entry of the case's kind). The wait between visits (600 + 240·tries game minutes) is skipped
    // with __vita.setClock to S.warrant.next — the visit, the knock and the arrest are the game's own code.
    const k6c = await ev(() => window.__vita.S.warrant ? { next: window.__vita.S.warrant.next, tries: window.__vita.S.warrant.tries, t: window.__vita.S.t } : null);
    // (the speed stays ×30 from K6b through K6d; the final clean() returns it to ×1)
    if (!knocked || !k6c) check('K6d opening the door at the next visit executes the arrest', null, !knocked ? 'no knock panel appeared in K6b' : 'no warrant left after K6c: ' + JSON.stringify(k6c));
    else { await ev(t => window.__vita.setClock(t), k6c.next); let k2 = null; const s4 = Date.now();
      while (Date.now() - s4 < 600000) { await frames(5); k2 = await ev(id => { const v = window.__vita, I = v.LF.L().inc.filter(i => i.warrant && i.caseId === id).at(-1); return { panel: window.__qa.panelTitle(), served: I ? I.served || null : 'no incident', open: I ? I.open : null, tries: v.S.warrant ? v.S.warrant.tries : null }; }, r.id);
        if (k2.panel === 'Knocking at the door' || (k2.served === 'nobody home' && k2.tries > k6c.tries)) break; }
      if (!(k2 && k2.panel === 'Knocking at the door')) check('K6d opening the door at the next visit executes the arrest', null, { why: 'the second visit did not knock', k2 });
      else { const rec0 = await ev(id => { const S = window.__vita.S, kind = S.cases.find(x => x.id === id).kind; return S.record.filter(e => e.what === kind).length; }, r.id); await ev(() => window.__qa.clickOpt('Open the door'));
        let a = null; const s5 = Date.now(); while (Date.now() - s5 < 600000) { await frames(5); a = await ev(id => { const v = window.__vita, S = v.S, cs = S.cases.find(x => x.id === id), I = v.LF.L().inc.filter(i => i.warrant && i.caseId === id).at(-1), P = window.__qa.Pause();
            return { caseClosed: !!cs.closed, waiting: S.waitingArrest, warrant: S.warrant, served: I ? I.served || null : null, open: I ? I.open : null, record: S.record.filter(e => e.what === cs.kind).length, lastRecord: S.record.at(-1) || null, kind: cs.kind, inside: !!v.interior(), skipping: P ? P.reasons().includes('skip') : null }; }, r.id);
          if (a.caseClosed && a.skipping === false) break; }
        check('K6d opening the door at the next visit executes the arrest: case closed, warrant cleared, visit closed as arrested, one record entry of the case kind', a && a.caseClosed && a.waiting === false && a.warrant == null && a.served === 'arrested' && a.open === false && a.record === rec0 + 1 && !a.inside, { a, rec0 }); } } }
  await ev(() => { const S = window.__vita.S; S.waitingArrest = false; S.warrant = null; window.__qa.clean(); }); };

(async () => {
  let on = !FROM;
  for (const name of STEPS) { if (!on && name === FROM) on = true; if (!on || (ONLY && !ONLY.includes(name))) continue; STEP = name; log('=== check ' + name + ' ===');
    try { await ensurePage(); await S[name](); } catch (e) { check('step finished without a script error', false, 'SCRIPT ERROR: ' + (e && e.stack || e).toString().slice(0, 500)); }
    const pe = ERRS.filter(e => e.startsWith('PAGEERR')); if (pe.length) { check('no page errors so far', false, pe.slice(0, 2).join(' | ').slice(0, 400)); ERRS.length = 0; }
    fs.appendFileSync(RES, JSON.stringify({ step: name, done: true, at: Date.now() }) + '\n'); }
  if (P) await P.context().browser().close().catch(() => {});
  const lines = fs.readFileSync(RES, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)); const last = new Map(); const ran = new Set();
  for (const l of lines) { if (l.done) { ran.add(l.step); continue; } last.set(l.step + '|' + l.what, l); }
  const all = [...last.values()], pass = all.filter(c => c.ok === true).length, fail = all.filter(c => c.ok === false), nr = all.filter(c => c.ok === null);
  const notRunSteps = STEPS.filter(s => !ran.has(s));
  console.log(`\nSUMMARY: ${pass} passed, ${fail.length} failed, ${nr.length} NOT RUN; checks run: ${[...ran].join(', ') || 'none'}; steps NOT RUN: ${notRunSteps.join(', ') || 'none'}`);
  for (const f of fail) console.log(`  FAIL [${f.step}] ${f.what} — ${f.detail.slice(0, 300)}`);
  for (const f of nr) console.log(`  NOT RUN [${f.step}] ${f.what} — ${f.detail.slice(0, 200)}`);
  process.exit(fail.length || nr.length || notRunSteps.length ? 1 : 0);
})().catch(e => { log('FAIL (script) ' + (e && e.stack || e)); process.exit(2); });
