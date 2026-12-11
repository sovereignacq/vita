// Phase 4.1R step R1, VITA-BUG-0138 (P0): two REAL overlapping browser tabs of one profile (one Playwright context = one
// localStorage), software GL. Reproduction against a build chosen with VITA_ROOT (e.g. a frozen copy of 4bacc22), then the fix.
//
// Scenario (the window of the defect: a tab whose main thread is busy cannot see another tab's write, so its view of
// localStorage is stale when it writes):
//   1. Tab A: new game, save (A is the writer of this life).
//   2. Tab B: same profile, Continue (loads A's save).
//   3. Tab A starts a long synchronous task (busy loop, BUSY_MS), announced by a localStorage marker written just before it, and
//      at its end sets money = 1 and calls the game's own Sim.save().
//   4. Tab B waits for the marker, sets money += 5555 and calls the game's own Sim.save() while A is still busy.
//   5. A third tab (C) reads every key of the profile.
// REPRODUCED when both saves report success and tab B's acknowledged progress (its money) survives in no stored record.
// After R1 the expected outcome is different: B is a read-only secondary (its save is refused with 'read-only', so nothing
// acknowledged is lost), and in mode QA_MODE=forced B takes ownership by a forced takeover first; then B's acknowledged commit
// must survive somewhere (journal), whatever the busy old writer does.
// Exit 1 = REPRODUCED (defect present), 0 = NOT REPRODUCED, 2 = harness failure / NOT RUN (never a pass).
// Run: VITA_ROOT=<copy> VITA_THREE_DIR=<three>/ node tests/audit41r/browser_p0_02_overlap.cjs
const boot = require('../boot.cjs');
const { chromium } = require('playwright');
const BUSY_MS = +process.env.BUSY_MS || 25000, MODE = process.env.QA_MODE || 'plain', EARLY = process.env.QA_ORDER === 'early';
// QA_ORDER=early: tab A goes busy BEFORE tab B opens, so every write of tab B (its Continue autosave included) lands while A's
// view of storage is stale. Without it, B's first autosave can reach A before A is busy and the old conflict check catches A.
const t0 = Date.now(); const log = (...a) => console.log(`[+${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);
async function openTitle(ctx, errs) { const p = await ctx.newPage(); await boot.wireOnly(p, errs); await p.goto('http://localhost:8765/index.html', { timeout: 240000 }); await p.waitForSelector('#title:not(.hide)', { timeout: 300000 }); await p.waitForTimeout(1500); return p; }
const clickOpt = async (p, label) => { const bs = await p.$$('#panel:not(.hide) .opts button'); for (const b of bs) { const t = (await b.textContent()).trim(); if (t.startsWith(label)) { await b.click({ timeout: 60000 }); return true; } } return false; };
async function newGame(p) { await p.click('#bNew'); await p.waitForTimeout(800);
  if (await p.$('#panel:not(.hide)')) { await clickOpt(p, 'Start a new life'); await p.waitForTimeout(800); }
  await p.fill('#fName', 'Jordan Hale'); await p.click('#iNext'); await p.click('#iNext');
  for (let i = 0; i < 3; i++) await (await p.$$('#ipane .chip[data-k=trait]'))[i].click();
  await p.click('#iNext'); await p.click('#iNext'); await p.click('#iNext'); await p.waitForTimeout(2500);
  for (let i = 0; i < 3; i++) { const bs = await p.$$('#call:not(.hide) #callBtns button'); if (bs.length) await bs[bs.length - 1].click({ timeout: 60000 }); await p.waitForTimeout(400); }
  await p.waitForFunction(() => window.__vita && window.__vita.S, null, { timeout: 240000 });
  await p.evaluate(() => { const v = window.__vita; v.S.tut = v.S.tut || {}; v.S.tut.done = true; }); }
async function continueGame(p) { await p.waitForFunction(() => !document.getElementById('bCont').disabled, null, { timeout: 60000 }); await p.click('#bCont', { timeout: 180000 });
  await p.waitForFunction(() => window.__vita && window.__vita.S && document.getElementById('title').classList.contains('hide'), null, { timeout: 300000 }); }
const envOf = t => { const m = /^\{"rev":(\d+),"sid":"([A-Za-z0-9]*)",/.exec(t || ''); return m ? { rev: +m[1], sid: m[2] } : null; };

(async () => { let b, code = 2;
  try { b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const ctx = await b.newContext({ viewport: { width: 900, height: 600 } }); ctx.setDefaultTimeout(240000); const errs = [];
    log(`root=${process.env.VITA_ROOT || '(repo)'} mode=${MODE} order=${EARLY ? 'early' : 'late'} busy=${BUSY_MS}ms`);
    const A = await openTitle(ctx, errs); await newGame(A); log('tab A: new game');
    const a0 = await A.evaluate(() => { const ok = window.__vita.Sim.save(); return { ok, code: window.__vita.Sim.lastSaveResult && window.__vita.Sim.lastSaveResult.code }; });
    log('tab A first save', JSON.stringify(a0)); if (!a0.ok) throw new Error('tab A could not save at all: ' + JSON.stringify(a0));
    const busyRun = () => A.evaluate(ms => { localStorage.setItem('qa_busy', String(Date.now())); const s = Date.now(); while (Date.now() - s < ms) {} const end = Date.now();
      window.__vita.S.money = 1; const ok = window.__vita.Sim.save(); const r = window.__vita.Sim.lastSaveResult || {};
      return { ok, code: r.code, start: s, end, saveAt: Date.now(), main: (localStorage.getItem('vita_save_v2') || '').slice(0, 40) }; }, BUSY_MS);
    let aRun = null; if (EARLY) { await A.evaluate(() => localStorage.removeItem('qa_busy')); aRun = busyRun(); }
    const Bp = await openTitle(ctx, errs);
    // after R1 the second tab may be asked whether to open read-only or take over; the plain mode just continues
    await continueGame(Bp); log('tab B: Continue');
    const procs = await Promise.all([A, Bp].map(p => p.evaluate(() => performance.timeOrigin)));
    if (MODE === 'forced') { const r = await Bp.evaluate(async () => { const v = window.__vita; if (!v.takeover) return { none: true }; return await v.takeover({ force: true }); });
      log('tab B forced takeover', JSON.stringify(r)); if (r && r.none) { console.log('NOT RUN — this build has no takeover hook (window.__vita.takeover)'); code = 2; return; } }
    // 3. A busy, announced first
    if (!EARLY) { await A.evaluate(() => localStorage.removeItem('qa_busy')); aRun = busyRun(); }
    // 4. B saves inside A's busy window
    await Bp.waitForFunction(() => localStorage.getItem('qa_busy') != null, null, { timeout: 120000, polling: 200 });
    const bRes = await Bp.evaluate(() => { const v = window.__vita; v.S.money += 5555; const want = Math.round(v.S.money); const ok = v.Sim.save(); const r = v.Sim.lastSaveResult || {};
      return { ok, code: r.code, at: Date.now(), want, main: (localStorage.getItem('vita_save_v2') || '').slice(0, 40) }; });
    log('tab B save', JSON.stringify(bRes));
    const aRes = await aRun; log('tab A save after its busy task', JSON.stringify(aRes));
    const overlap = bRes.at > aRes.start && bRes.at < aRes.end; log('B saved inside A\'s busy window: ' + overlap);
    // B's explicit save need not fall inside A's window: in QA_ORDER=early, B's autosaves do. The verdict below is about acknowledged
    // commits, whatever their order: each tab's last acknowledged commit must survive in some stored record.
    // 5. a fresh tab reads every record
    await A.close({ runBeforeUnload: false }); await Bp.close({ runBeforeUnload: false });
    const C = await ctx.newPage(); await boot.wireOnly(C, errs); await C.goto('http://localhost:8765/index.html', { timeout: 240000 }); await C.waitForTimeout(3000);
    const scan = await C.evaluate(want => { const out = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), v = localStorage.getItem(k) || '';
      let money = null; try { const d = JSON.parse(v); money = d && d.S ? Math.round(d.S.money) : null; } catch (e) {} out.push({ k, money, len: v.length, head: v.slice(0, 40) }); }
      return { out, survives: out.filter(x => x.money === want).map(x => x.k) }; }, bRes.want);
    for (const x of scan.out) log(`  key ${x.k} money=${x.money} len=${x.len} ${x.head}`);
    const main = scan.out.find(x => x.k === 'vita_save_v2');
    log(`main: money=${main && main.money}; tab B's money ${bRes.want} survives in: ${scan.survives.join(', ') || 'NOWHERE'}`);
    const aKept = scan.out.filter(x => x.money === 1).map(x => x.k); log(`tab A's acknowledged money 1 survives in: ${aKept.join(', ') || 'NOWHERE'}`);
    const lostA = aRes.ok && aKept.length === 0;
    const lost = bRes.ok && scan.survives.length === 0;
    if (lostA && !lost) { console.log(`REPRODUCED — tab A's acknowledged save (${aRes.code}, made from a stale view: it saw ${aRes.main}) survives in no stored record; tab B ${bRes.ok ? 'overwrote it without a conflict' : 'did not save'}`); code = 1; return; }
    if (errs.length) log('page errors: ' + errs.slice(0, 3).join(' | '));
    if (lost && aRes.ok) { console.log(`REPRODUCED — both tabs reported a successful save (A ${aRes.code}, B ${bRes.code}); tab B's acknowledged progress survives in no stored record`); code = 1; }
    else if (lost) { console.log(`REPRODUCED — tab B's acknowledged save (${bRes.code}) survives in no stored record (A: ${JSON.stringify({ ok: aRes.ok, code: aRes.code })})`); code = 1; }
    else console.log(`NOT REPRODUCED — B: ${JSON.stringify({ ok: bRes.ok, code: bRes.code })}, A: ${JSON.stringify({ ok: aRes.ok, code: aRes.code })}; B's progress ${bRes.ok ? 'kept in ' + scan.survives.join(', ') : 'was never acknowledged'}`);
  } catch (e) { console.log('NOT RUN — harness failure: ' + (e && e.stack || e)); code = 2; }
  finally { try { if (b) await b.close(); } catch (e) {} process.exit(code); } })();
