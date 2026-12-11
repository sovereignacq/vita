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
// Test-script change (R1 run, qa-engineer, reported): under R1 tab B cannot Continue at all while A owns the writer lock (the
// game shows "VITA is open in another window"), so the old flow (B Continue, then save) timed out as a harness failure.
//   plain:  B's Continue must show that panel; B then tries the game's own Sim.save over the state it can read (Sim.load,
//           read-only) and must be refused with code 'read-only', writing no record carrying its session id; B then asks a
//           coordinated takeover (__vita.takeover()), which A cannot answer while busy (expected: refused, B stays read-only).
//           A refused save of B is therefore "never acknowledged", and the verdict additionally requires the refusal code
//           to be 'read-only' (any other outcome for B = R1 CHECK FAILED, exit 1).
//   forced: B steals (__vita.takeover({ force: true })) BEFORE Continue, then Continue loads the newest commit and B saves.
// The loss verdict (every acknowledged commit of either tab survives in some record) is unchanged.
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
    const SVinfo = p => p.evaluate(async () => { try { const SV = await import(new URL('js/saves.js', location.href).href); return { ...SV.writerInfo(), ro: SV.isReadOnly(), sid: SV.sessionInfo().sid }; } catch (e) { return { none: String(e) }; } });
    await Bp.waitForFunction(async () => { try { const SV = await import(new URL('js/saves.js', location.href).href); return SV.writerInfo().role !== 'pending'; } catch (e) { return true; } }, null, { timeout: 120000, polling: 1000 });
    const bInfo0 = await SVinfo(Bp); log('tab B writer state at the title', JSON.stringify(bInfo0));
    const hasR1 = await Bp.evaluate(() => !!(window.__vita && window.__vita.takeover));
    let bPlain = null; // plain mode: what B's Continue and takeover did
    if (MODE === 'forced') { if (!hasR1) { console.log('NOT RUN — this build has no takeover hook (window.__vita.takeover)'); code = 2; return; }
      const r = await Bp.evaluate(async () => await window.__vita.takeover({ force: true })); log('tab B forced takeover (before Continue)', JSON.stringify(r));
      await continueGame(Bp); log('tab B: Continue'); }
    else if (!hasR1) { await continueGame(Bp); log('tab B: Continue (pre-R1 build)'); }
    else { await Bp.waitForFunction(() => !document.getElementById('bCont').disabled, null, { timeout: 60000 }); await Bp.click('#bCont', { timeout: 180000 }); await Bp.waitForTimeout(4000);
      const ttl = await Bp.evaluate(() => document.querySelector('#panel:not(.hide) h3')?.textContent || null), playing = await Bp.evaluate(() => document.getElementById('title').classList.contains('hide'));
      bPlain = { continuePanel: ttl, playing }; log('tab B: Continue ->', JSON.stringify(bPlain));
      await Bp.evaluate(() => window.__vita.closePanel && window.__vita.closePanel()).catch(() => {}); }
    // 3. A busy, announced first
    if (!EARLY) { await A.evaluate(() => localStorage.removeItem('qa_busy')); aRun = busyRun(); }
    // 4. B saves inside A's busy window
    await Bp.waitForFunction(() => localStorage.getItem('qa_busy') != null, null, { timeout: 120000, polling: 200 });
    const bRes = bPlain ? await Bp.evaluate(() => { const v = window.__vita; const s = v.Sim.load(); if (!s) return { ok: false, code: 'no-load: ' + v.Sim.lastLoadError, at: Date.now(), want: null };
        v.Sim.setState(s); s.money += 5555; const want = Math.round(s.money); const ok = v.Sim.save(); const r = v.Sim.lastSaveResult || {};
        return { ok, code: r.code, at: Date.now(), want, main: (localStorage.getItem('vita_save_v2') || '').slice(0, 40) }; })
      : await Bp.evaluate(() => { const v = window.__vita; v.S.money += 5555; const want = Math.round(v.S.money); const ok = v.Sim.save(); const r = v.Sim.lastSaveResult || {};
        return { ok, code: r.code, at: Date.now(), want, main: (localStorage.getItem('vita_save_v2') || '').slice(0, 40) }; });
    log('tab B save', JSON.stringify(bRes));
    if (bPlain) { bPlain.takeover = await Bp.evaluate(async () => await window.__vita.takeover()); bPlain.after = await SVinfo(Bp); log('tab B coordinated takeover while A is busy', JSON.stringify(bPlain.takeover), JSON.stringify(bPlain.after)); }
    const aRes = await aRun; log('tab A save after its busy task', JSON.stringify(aRes));
    await A.waitForTimeout(8000); const aInfo = await SVinfo(A), bInfo = await SVinfo(Bp); log('writer state 8 s after A\'s busy task: A', JSON.stringify(aInfo), 'B', JSON.stringify(bInfo));
    if (bPlain && aInfo.role !== 'writer' && bInfo.role !== 'writer') log('!! FINDING: no window is the writer now (A yielded after its busy task although B had given up asking; B stays read-only)');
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
    if (bPlain) { const bSidRecs = scan.out.filter(x => bInfo0.sid && x.head.includes('"sid":"' + bInfo0.sid + '"')).map(x => x.k);
      const r1ok = bPlain.continuePanel === 'VITA is open in another window' && !bPlain.playing && !bRes.ok && bRes.code === 'read-only' && bSidRecs.length === 0;
      log(`R1 plain-mode check (B read-only: Continue panel, save refused 'read-only', no record with B's session): ${r1ok ? 'PASS' : 'FAIL'} ` + JSON.stringify({ panel: bPlain.continuePanel, playing: bPlain.playing, save: { ok: bRes.ok, code: bRes.code }, recordsWithBsid: bSidRecs, takeover: bPlain.takeover }));
      if (!r1ok) { console.log('R1 CHECK FAILED — in plain mode the second window was not a refused read-only secondary (see the line above); P0-02 verdict below is still printed'); code = 1; } }
    const lost = bRes.ok && scan.survives.length === 0;
    if (lostA && !lost) { console.log(`REPRODUCED — tab A's acknowledged save (${aRes.code}, made from a stale view: it saw ${aRes.main}) survives in no stored record; tab B ${bRes.ok ? 'overwrote it without a conflict' : 'did not save'}`); code = 1; return; }
    if (errs.length) log('page errors: ' + errs.slice(0, 3).join(' | '));
    if (lost && aRes.ok) { console.log(`REPRODUCED — both tabs reported a successful save (A ${aRes.code}, B ${bRes.code}); tab B's acknowledged progress survives in no stored record`); code = 1; }
    else if (lost) { console.log(`REPRODUCED — tab B's acknowledged save (${bRes.code}) survives in no stored record (A: ${JSON.stringify({ ok: aRes.ok, code: aRes.code })})`); code = 1; }
    else { console.log(`NOT REPRODUCED — B: ${JSON.stringify({ ok: bRes.ok, code: bRes.code })}, A: ${JSON.stringify({ ok: aRes.ok, code: aRes.code })}; B's progress ${bRes.ok ? 'kept in ' + scan.survives.join(', ') : 'was never acknowledged'}`); if (code !== 1) code = 0; }
  } catch (e) { console.log('NOT RUN — harness failure: ' + (e && e.stack || e)); code = 2; }
  finally { try { if (b) await b.close(); } catch (e) {} process.exit(code); } })();
