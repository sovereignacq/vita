// Phase 4.1A persistence in the real game (headless Chromium, software GL), driven through its own UI: round trip of a rich
// life, failed writes on every exit path (failures are INJECTED by wrapping Storage.prototype.setItem), two tabs on one life,
// import (malformed, valid, trial and commit), a save made inside a building, a save made by a newer version, and a phone
// viewport (390×844, touch) pasting a long code and importing a file.
// Usage: VITA_THREE_DIR=…/node_modules/three/ node tests/phase41_save.cjs
//   QA_FROM=<step> resumes from that step (steps: roundtrip failexit twotabs import inside newer mobile); results of every step
//   are appended to QA_RESULTS (jsonl), and the summary at the end covers the latest result of each check of every step,
//   with steps that never ran listed as NOT RUN. Exit 1 on any failure. QA_ONLY=a,b runs only those steps (with QA_FROM=a to keep the file).
const fs = require('fs');
const boot = require('./boot.cjs');
const { chromium } = require('playwright');
const STEPS = ['roundtrip', 'failexit', 'twotabs', 'import', 'inside', 'newer', 'mobile'];
const RES = process.env.QA_RESULTS || '/tmp/claude-0/s/106474429993/scratchpad/qa41_results.jsonl';
const CODEF = process.env.QA_CODE || '/tmp/claude-0/s/106474429993/scratchpad/qa41_code.txt';
const FROM = process.env.QA_FROM || null; if (FROM && !STEPS.includes(FROM)) { console.error('unknown QA_FROM ' + FROM); process.exit(2); }
if (!FROM) { try { fs.unlinkSync(RES); } catch (e) {} }
const t0 = Date.now(); const log = (...a) => console.log(`[${new Date().toISOString().slice(11, 19)} +${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);
let STEP = null;
const check = (what, ok, detail = '') => { ok = !!ok; fs.appendFileSync(RES, JSON.stringify({ step: STEP, what, ok, detail: String(detail).slice(0, 600), at: Date.now() }) + '\n'); log((ok ? 'PASS ' : 'FAIL ') + `[${STEP}] ` + what + (detail ? ' — ' + String(detail).slice(0, 400) : '')); return ok; };

// ---------- helpers ----------
const INJECT = () => { const orig = Storage.prototype.setItem; window.__qaFail = null; window.__qaFailN = 0;
  Storage.prototype.setItem = function (k, v) { if (window.__qaFail && new RegExp(window.__qaFail).test(k)) { window.__qaFailN++; throw new DOMException('INJECTED failure for ' + k, 'QuotaExceededError'); } return orig.call(this, k, v); }; };
let B = null;
const OPEN = new Set(); // contexts of the current step, closed even when a step fails part-way (open tabs slow every later step)
async function newCtx(opts = {}) { const ctx = await B.newContext({ viewport: opts.viewport || { width: 1100, height: 700 }, ...(opts.ctx || {}) }); await ctx.addInitScript(INJECT); ctx.setDefaultTimeout(180000); OPEN.add(ctx); return ctx; } // software GL at ~1 fps: two rendering tabs make single actions slow
async function openTitle(ctx, errs) { const p = await ctx.newPage(); await boot.wireOnly(p, errs); await p.goto('http://localhost:8765/index.html', { timeout: 240000 }); await p.waitForSelector('#title:not(.hide)', { timeout: 300000 }); await p.waitForTimeout(1500); return p; }
const tapOrClick = async (p, sel, touch) => touch ? p.tap(sel, { timeout: 60000 }) : p.click(sel, { timeout: 60000 });
async function newGame(p, o = {}) { await p.click('#bNew'); await p.waitForTimeout(800);
  if (await p.$('#panel:not(.hide)')) { await clickOpt(p, 'Start a new life'); await p.waitForTimeout(800); }
  await p.fill('#fName', o.name || 'Jordan Hale');
  if (o.household) { await p.click(`#ipane .chip[data-k=household][data-v=${o.household}]`); await p.waitForTimeout(300); if (o.household === 'partner') await p.click('#ipane .chip[data-k=hh_pstatus][data-v=married]'); }
  await p.click('#iNext'); await p.click('#iNext');
  for (let i = 0; i < 3; i++) await (await p.$$('#ipane .chip[data-k=trait]'))[i].click();
  await p.click('#iNext'); await p.click('#iNext'); await p.click('#iNext'); await p.waitForTimeout(2500);
  for (let i = 0; i < 3; i++) { const bs = await p.$$('#call:not(.hide) #callBtns button'); if (bs.length) await bs[bs.length - 1].click({ timeout: 60000 }); await p.waitForTimeout(400); }
  await p.waitForFunction(() => window.__vita && window.__vita.S, null, { timeout: 240000 });
  await p.evaluate(() => { const v = window.__vita; v.S.tut = v.S.tut || {}; v.S.tut.done = true; }); }
const clickOpt = async (p, label) => { const bs = await p.$$('#panel:not(.hide) .opts button'); for (const b of bs) { const t = (await b.textContent()).trim(); if (t.startsWith(label)) { await b.click({ timeout: 60000 }); return true; } } return false; };
const optLabels = p => p.$$eval('#panel:not(.hide) .opts button', bs => bs.map(b => b.textContent.trim()));
const panelTitle = p => p.evaluate(() => document.querySelector('#panel:not(.hide) h3')?.textContent || null);
const panelText = p => p.evaluate(() => document.querySelector('#panel:not(.hide)')?.textContent || '');
async function pause(p) { for (let i = 0; i < 4; i++) { if ((await panelTitle(p)) === 'Paused') return true; if (await p.$('#panel:not(.hide)')) { await p.evaluate(() => window.__vita.closePanel()); await p.waitForTimeout(400); } await p.keyboard.press('Escape'); await p.waitForTimeout(900); } return (await panelTitle(p)) === 'Paused'; }
const mainRaw = p => p.evaluate(() => localStorage.getItem('vita_save_v2'));
const playing = p => p.evaluate(() => !!(window.__vita && window.__vita.S) && document.getElementById('title').classList.contains('hide'));
async function continueGame(p) { await p.waitForFunction(() => !document.getElementById('bCont').disabled, null, { timeout: 60000 }); await p.click('#bCont', { timeout: 180000 }); await p.waitForFunction(() => window.__vita && window.__vita.S && document.getElementById('title').classList.contains('hide'), null, { timeout: 300000 }); await p.waitForTimeout(2500); }
const rich = p => p.evaluate(() => { const v = window.__vita, S = v.S, C = v.P.citizens, pl = v.player();
  const aff = v.GG.affiliations(); const partner = S.partner >= 0 ? C[S.partner] : null;
  return { name: S.name, t: Math.round(S.t), money: Math.round(S.money), x: Math.round(pl.x), z: Math.round(pl.z), home: S.home, items: JSON.stringify((S.items || []).map(i => i.id + ':' + i.name)), groceries: S.groceries, guns: JSON.stringify(S.guns || null),
    partner: partner ? [partner.id, partner.name, partner.status, partner.partner, Math.round(partner.aff || 0)].join('|') : null, contacts: JSON.stringify(S.contacts), kin: JSON.stringify(S.kin), members: JSON.stringify(S.house && S.house.members),
    memberHomes: JSON.stringify((S.house && S.house.members || []).map(id => C[id].home)), gangs: JSON.stringify(aff), lifeId: S.lifeId }; });
const diffs = (a, b) => Object.keys(a).filter(k => a[k] !== b[k]).map(k => `${k}: ${String(a[k]).slice(0, 80)} ≠ ${String(b[k]).slice(0, 80)}`);
const marker = p => p.evaluate(() => { window.__qaMark = Math.random(); return window.__qaMark; });
const sameDoc = (p, m) => p.evaluate(m => window.__qaMark === m, m).catch(() => false);

// ---------- steps ----------
const S = {};
S.roundtrip = async () => { const errs = []; const ctx = await newCtx(); const p = await openTitle(ctx, errs);
  await newGame(p, { household: 'partner' }); log('new game with a partner household');
  // change everything the brief names, through the state the game itself saves
  await p.evaluate(() => { const v = window.__vita, S = v.S, C = v.P.citizens; v.setSpeed(1); S.money += 4321; S.t += 125; S.groceries = (S.groceries || 0) + 4;
    (S.items ||= []).push({ id: 'qa' + Math.round(S.t), kind: 'watch', name: 'Watch (bought)', value: 120, owner: 'player', t: S.t });
    const p = S.partner >= 0 ? C[S.partner] : null; if (p) p.aff = 77;
    // a coherent affiliation change (coherence.js allows ties only for an officer who is not a member): an officer gets ties to a set
    const other = C.find(c => c.alive && c.job === 'officer' && !c.gang && !c.ties && !c.formerGang && !S.contacts.includes(c.id)); if (other) { other.ties = 'morrow'; other.arch = 'corrupt officer'; other.touched = true; }
    const pl = v.player(); pl.x += 3; pl.z += 2; });
  await p.waitForTimeout(1500);
  check('partner household made by the intake (a partner lives with you)', await p.evaluate(() => { const S = window.__vita.S; return S.partner >= 0 && S.house.members.includes(S.partner); }));
  if (!(await pause(p))) throw new Error('pause menu did not open');
  await clickOpt(p, 'Save and exit'); await p.waitForSelector('#title:not(.hide)', { timeout: 300000 }); await p.waitForTimeout(1500);
  const note = await p.textContent('#saveNote'); check('Save and exit → title says it saved and the page can be closed', /You can close this page/.test(note), note);
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('vita_save_v2')));
  await p.close({ runBeforeUnload: false });
  const q = await openTitle(ctx, errs); await continueGame(q);
  const got = await rich(q);
  // compare with the stored record (the state at Save and exit) — the comparison is made on what the game shows after Continue
  const want = await q.evaluate(d => { const C = window.__vita.P.citizens; const S = d.S; const partner = S.partner >= 0 ? (d.cit.find(c => c.id === S.partner) || {}) : null;
    return { name: S.name, t: Math.round(S.t), money: Math.round(S.money), x: Math.round(S.pos ? S.pos.x : NaN), z: Math.round(S.pos ? S.pos.z : NaN), home: S.home, items: JSON.stringify((S.items || []).map(i => i.id + ':' + i.name)), groceries: S.groceries, guns: JSON.stringify(S.guns || null),
      partner: partner ? [S.partner, partner.name, partner.status, partner.partner, Math.round(partner.aff || 0)].join('|') : null, contacts: JSON.stringify(S.contacts), kin: JSON.stringify(S.kin), members: JSON.stringify(S.house && S.house.members),
      memberHomes: JSON.stringify((S.house && S.house.members || []).map(id => (d.cit.find(c => c.id === id) || C[id]).home)), gangs: JSON.stringify(d.gangs), lifeId: S.lifeId }; }, saved);
  const dd = diffs(want, got).filter(s => !/^t: /.test(s) || Math.abs(want.t - got.t) > 2);
  check('reopen → Continue: money, time, position, inventory, partner, relationships, household, gang affiliations as saved', !dd.length, dd.join('; ') || `money ${got.money}, partner ${got.partner}, members ${got.members}`);
  check('…including the edits made before saving (money +4321, watch, partner affection 77, ties)', got.money === want.money && /Watch \(bought\)/.test(got.items) && /\|77$/.test(got.partner || '') && JSON.parse(got.gangs).some(a => a[3] === 'morrow' && !a[1]), got.partner);
  const pe = errs.filter(e => e.startsWith('PAGEERR')); check('no page errors', !pe.length, pe.slice(0, 2).join(' | ').slice(0, 300)); await ctx.close(); };

S.failexit = async () => { const errs = []; const ctx = await newCtx(); const p = await openTitle(ctx, errs); await newGame(p); log('new game');
  await pause(p); await clickOpt(p, 'Save game'); await p.waitForTimeout(800); await clickOpt(p, 'Resume'); await p.waitForTimeout(500);
  const main0 = await mainRaw(p); const prev0 = await p.evaluate(() => localStorage.getItem('vita_save_v2_prev'));
  await p.evaluate(() => { window.__vita.S.money += 777; window.__qaFail = '^vita_save_v2(_prev)?$'; }); log('INJECTED: every write of vita_save_v2 and vita_save_v2_prev now throws QuotaExceededError');
  const mk = await marker(p);
  const expectFail = async (path) => { await p.waitForTimeout(2500); const ttl = await panelTitle(p), opts = await optLabels(p).catch(() => []);
    const same = await sameDoc(p, mk), m = await mainRaw(p).catch(() => null);
    check(`${path}: failure panel shown (Stay / Export / Leave without saving)`, ttl === "Couldn't save" && opts.some(o => o.startsWith('Stay')) && opts.some(o => o.startsWith('Export')) && opts.some(o => o.startsWith('Leave without saving')), `${ttl} | ${opts.join(' / ')}`);
    check(`${path}: the page did not reload; previous save intact`, same && m === main0, `same page ${same}, main intact ${m === main0}`);
    if (ttl === "Couldn't save") { await clickOpt(p, 'Stay'); await p.waitForTimeout(600); } };
  await pause(p); await clickOpt(p, 'Return to title'); await expectFail('Return to title');
  await pause(p); await clickOpt(p, 'Save and exit'); await expectFail('Save and exit');
  await pause(p); await clickOpt(p, 'Load game'); await p.waitForTimeout(800); const okRow = await clickOpt(p, 'Backup: ');
  await p.waitForTimeout(800); const lt = await panelTitle(p); await clickOpt(p, 'Load'); check('Load game: the backup row and the confirmation exist', okRow && /^Load /.test(lt || ''), `${okRow} ${lt}`); await expectFail('Load game');
  await pause(p); await clickOpt(p, 'Settings'); await p.waitForTimeout(1500); const sq = await p.$('#sQuit'); if (sq) await sq.click({ timeout: 60000 }); check('Settings → Save & quit button found', !!sq); await expectFail('Settings → Save & quit');
  // Export while storage fails: the code is the game in memory (money includes the unsaved +777), nothing reloads
  await pause(p); await clickOpt(p, 'Export or import'); await p.waitForTimeout(1000);
  const code = await p.$eval('#svCode', t => t.value).catch(() => ''); const mem = await p.evaluate(() => Math.round(window.__vita.S.money));
  let exMoney = null; try { exMoney = Math.round(JSON.parse(code.slice(6)).S.money); } catch (e) {}
  check('Export with failing storage: the code is the current in-memory game', code.startsWith('VITA1:{') && exMoney === mem, `export money ${exMoney}, in memory ${mem}`);
  check('Export: no reload, previous save intact', (await sameDoc(p, mk)) && (await mainRaw(p)) === main0);
  // Import while storage fails for the main save: staging works, the guarded exit refuses to leave without saving
  await p.fill('#svIn', code); await clickOpt(p, 'Load the pasted code'); await p.waitForTimeout(1500); const it = await panelTitle(p); await clickOpt(p, 'Load it');
  check('Import: the confirmation "Load …?" is shown first', /^Load /.test(it || ''), it); await expectFail('Import');
  // Leave without saving: the explicit choice reloads; the last good save is what remains
  await pause(p); await clickOpt(p, 'Return to title'); await p.waitForTimeout(2000); await clickOpt(p, 'Leave without saving');
  await p.waitForSelector('#title:not(.hide)', { timeout: 300000 }); await p.waitForTimeout(2000);
  const note = await p.textContent('#saveNote'); check('Leave without saving → title says so; the last good save is unchanged', /Left without saving/.test(note) && (await mainRaw(p)) === main0, note);
  check('the backup (PREV) is unchanged by the failed attempts', (await p.evaluate(() => localStorage.getItem('vita_save_v2_prev'))) === prev0);
  const pe = errs.filter(e => e.startsWith('PAGEERR')); check('no page errors', !pe.length, pe.slice(0, 2).join(' | ').slice(0, 300)); await ctx.close(); };

// Test-script change (R1, qa-engineer, reported): since R1 (VITA-BUG-0138) a second tab of the same profile is a read-only
// secondary; it continues only through a takeover. The old step (B continues freely, A is refused later by 'conflict') tested
// the pre-R1 protocol and is kept below as S.twotabsPreR1 (not in STEPS) for reference. The property kept: no acknowledged
// save is lost; the newest acknowledged progress is what a new tab continues.
const SVmod = p => p.evaluate(async () => { const SV = await import(new URL('js/saves.js', location.href).href); return { w: SV.writerInfo(), ro: SV.isReadOnly() }; });
const snapshot = p => p.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
const changedKeys = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => a[k] !== b[k]);
const envOfT = t => { const m = /^\{"rev":(\d+),"sid":"([A-Za-z0-9]*)",(?:"ep":(\d+),)?/.exec(t || ''); return m ? { rev: +m[1], sid: m[2], ep: m[3] != null ? +m[3] : null } : null; };
const moneyOfT = t => { try { return Math.round(JSON.parse(t).S.money); } catch (e) { return null; } };
S.twotabs = async () => { const errs = []; const ctx = await newCtx(); const A = await openTitle(ctx, errs); await newGame(A); log('tab A: new game');
  await pause(A); await clickOpt(A, 'Save game'); await A.waitForTimeout(800); await clickOpt(A, 'Resume');
  const aw = await SVmod(A); check('tab A (first tab) is the writer', aw.w.role === 'writer' && !aw.ro, JSON.stringify(aw.w));
  // 1. B opens: read-only
  const Bp = await openTitle(ctx, errs);
  await Bp.waitForFunction(async () => { const SV = await import(new URL('js/saves.js', location.href).href); return SV.writerInfo().role !== 'pending'; }, null, { timeout: 120000, polling: 1000 });
  const bw = await SVmod(Bp); check('tab B (second tab, same profile) is read-only', bw.ro && bw.w.role === 'reader', JSON.stringify(bw.w));
  const before = await snapshot(Bp);
  await Bp.waitForFunction(() => !document.getElementById('bCont').disabled, null, { timeout: 60000 }); await Bp.click('#bCont', { timeout: 180000 }); await Bp.waitForTimeout(3000);
  const bt = await panelTitle(Bp), bo = await optLabels(Bp).catch(() => []);
  check('tab B Continue: "VITA is open in another window" with Play here instead / Cancel; not playing', bt === 'VITA is open in another window' && bo.some(o => o.startsWith('Play here instead')) && bo.some(o => o.startsWith('Cancel')) && !(await playing(Bp)), `${bt} | ${bo.join(' / ')}`);
  // a save attempt from B is refused: the game's own Sim.save over the state B can read (Sim.load: B has no UI path into play while read-only)
  const bTry = await Bp.evaluate(() => { const v = window.__vita, s = v.Sim.load(); if (!s) return { loaded: false, why: v.Sim.lastLoadError }; v.Sim.setState(s); s.money += 999; const ok = v.Sim.save(); return { loaded: true, ok, code: v.Sim.lastSaveResult && v.Sim.lastSaveResult.code }; });
  const afterTry = await snapshot(Bp); const ch = changedKeys(before, afterTry);
  check('tab B save attempt is refused with code read-only', bTry.loaded && bTry.ok === false && bTry.code === 'read-only', JSON.stringify(bTry));
  // tab A is a live game: its autosaves may legitimately change A's keys meanwhile, so "nothing written by B" = no record carries B's session
  const bSid = await Bp.evaluate(async () => (await import(new URL('js/saves.js', location.href).href)).sessionInfo().sid);
  const bWrote = Object.entries(afterTry).filter(([k, v]) => typeof v === 'string' && (v.includes('"sid":"' + bSid + '"') || v.includes(bSid))).map(([k]) => k);
  check('…and B wrote nothing (no stored record or metadata carries tab B\'s session id)', bWrote.length === 0, `B sid ${bSid}; keys with it: ${bWrote.join(',') || 'none'}; keys changed meanwhile (A is live): ${ch.join(',') || 'none'}`);
  // 2. A makes progress it has not saved yet
  const aMoney = await A.evaluate(() => { window.__vita.S.money += 777; return Math.round(window.__vita.S.money); });
  // 3. B takes over through the game's own UI (coordinated, not forced)
  await clickOpt(Bp, 'Play here instead'); log('tab B: Play here instead (coordinated takeover)');
  await Bp.waitForFunction(() => { const t = document.querySelector('#panel:not(.hide) h3')?.textContent; return (window.__vita && window.__vita.S && document.getElementById('title').classList.contains('hide')) || /didn't answer|couldn't save/i.test(t || ''); }, null, { timeout: 300000, polling: 1000 });
  const bt2 = await panelTitle(Bp), bPlay = await playing(Bp);
  check('tab B: the coordinated takeover succeeds (not "didn\'t answer" / "couldn\'t save") and B is playing', bPlay && !/didn't answer|couldn't save/i.test(bt2 || ''), `playing ${bPlay}, panel ${bt2}`);
  await Bp.waitForTimeout(2500);
  const bw2 = await SVmod(Bp); check('tab B is now the writer (not forced: no journal)', bw2.w.role === 'writer' && !bw2.w.journal, JSON.stringify(bw2.w));
  await A.waitForTimeout(3000); const at = await panelTitle(A), atx = await panelText(A); const aw2 = await SVmod(A);
  check('tab A yielded with its progress saved: read-only, panel says it was saved first', aw2.ro && aw2.w.lost === 'handed-over' && at === 'This game continued in another window' && /was saved first/.test(atx), `${JSON.stringify(aw2.w)} | ${at}`);
  const bLoaded = await Bp.evaluate(() => Math.round(window.__vita.S.money));
  check('tab B loaded the newest acknowledged progress (A\'s unsaved +777 was saved by the hand-over and is what B continues)', bLoaded === aMoney, `B money ${bLoaded}, A's money at hand-over ${aMoney}`);
  // 4. B saves its own progress
  const bMoney = await Bp.evaluate(() => { window.__vita.S.money += 5555; return Math.round(window.__vita.S.money); });
  await pause(Bp); await clickOpt(Bp, 'Save game'); await Bp.waitForTimeout(1500); const afterB = await mainRaw(Bp);
  check('tab B saved its progress', moneyOfT(afterB) === bMoney && envOfT(afterB) && envOfT(afterB).sid === bSid, JSON.stringify({ money: moneyOfT(afterB), env: envOfT(afterB) }));
  await clickOpt(Bp, 'Resume').catch(() => {});
  // 5. A cannot write
  await A.bringToFront(); await A.waitForTimeout(2000);
  const res = await A.evaluate(() => { window.__vita.S.money = 1; const ok = window.__vita.Sim.save(); return { ok, code: window.__vita.Sim.lastSaveResult && window.__vita.Sim.lastSaveResult.code }; });
  check('tab A save is refused (read-only)', !res.ok && res.code === 'read-only', JSON.stringify(res));
  { const nowMain = await mainRaw(A); const eB = envOfT(afterB), eM = envOfT(nowMain);
    check('the main save still holds tab B\'s progress (tab B\'s session, same or later revision, tab B\'s money)', nowMain === afterB || (!!eB && !!eM && eM.sid === eB.sid && eM.rev >= eB.rev && moneyOfT(nowMain) === bMoney),
      JSON.stringify({ identical: nowMain === afterB, afterB: eB, main: eM, money: moneyOfT(nowMain), bMoney })); }
  await A.close({ runBeforeUnload: true }); await Bp.close({ runBeforeUnload: true }); await new Promise(r => setTimeout(r, 1500));
  const C = await openTitle(ctx, errs); await continueGame(C); const cm = await C.evaluate(() => Math.round(window.__vita.S.money));
  check('closing both tabs (pagehide saves) lost nothing; a new tab Continue loads tab B\'s progress, never A\'s 1', cm === bMoney, `${cm} vs ${bMoney}`);
  const pe = errs.filter(e => e.startsWith('PAGEERR')); check('no page errors', !pe.length, pe.slice(0, 2).join(' | ').slice(0, 300)); await ctx.close(); };

// the pre-R1 step (reference only; not in STEPS: under R1 tab B cannot Continue without a takeover)
S.twotabsPreR1 = async () => { const errs = []; const ctx = await newCtx(); const A = await openTitle(ctx, errs); await newGame(A); log('tab A: new game');
  await pause(A); await clickOpt(A, 'Save game'); await A.waitForTimeout(800); await clickOpt(A, 'Resume');
  const Bp = await openTitle(ctx, errs); await continueGame(Bp); log('tab B: Continue');
  const bMoney = await Bp.evaluate(() => { window.__vita.S.money += 5555; return Math.round(window.__vita.S.money); });
  await pause(Bp); await clickOpt(Bp, 'Save game'); await Bp.waitForTimeout(1500); const afterB = await mainRaw(Bp);
  check('tab B saved its progress', JSON.parse(afterB).S.money === bMoney || Math.round(JSON.parse(afterB).S.money) === bMoney, Math.round(JSON.parse(afterB).S.money));
  await A.bringToFront(); await A.waitForTimeout(4000); const early = await panelTitle(A);
  log('tab A panel after B saved (storage event): ' + early);
  await A.evaluate(() => { window.__vita.S.money = 1; }); if (early !== 'This window is out of date') { await pause(A); await clickOpt(A, 'Save game'); await A.waitForTimeout(1500); }
  const ttl = await panelTitle(A); const res = await A.evaluate(() => { const ok = window.__vita.Sim.save(); return { ok, code: window.__vita.Sim.lastSaveResult && window.__vita.Sim.lastSaveResult.code }; });
  check('tab A is refused (conflict) and shows the out-of-date panel', ttl === 'This window is out of date' && !res.ok && res.code === 'conflict', `${ttl} ${JSON.stringify(res)}`);
  // Test-script change (4.1B regression run, reported): tab B is a live game that keeps autosaving (every 30 s, or when its
  // inventory signature changes), so on a slow machine the main record can legitimately be a later commit by tab B than
  // afterB. The property under test is that tab A wrote nothing: the main record must be tab B's (its session id), at
  // tab B's revision or later, holding tab B's money, never tab A's money of 1.
  { const nowMain = await mainRaw(A);
    const envOf = t => { const m = /^\{"rev":(\d+),"sid":"([A-Za-z0-9]*)",/.exec(t || ''); return m ? { rev: +m[1], sid: m[2] } : null; };
    const eB = envOf(afterB), eM = envOf(nowMain); let mMoney = null; try { mMoney = Math.round(JSON.parse(nowMain).S.money); } catch (e) {}
    check('the main save still holds tab B\'s progress (tab B\'s session, same or later revision, tab B\'s money)', nowMain === afterB || (!!eB && !!eM && eM.sid === eB.sid && eM.rev >= eB.rev && mMoney === bMoney),
      JSON.stringify({ identical: nowMain === afterB, afterB: eB, main: eM, money: mMoney, bMoney })); }
  const opts = await optLabels(A); check('the out-of-date panel offers: load the newer save / keep as an earlier life / export / stay', ['Load the newer', 'Keep this window', 'Export', 'Stay'].every(s => opts.some(o => o.startsWith(s))), opts.join(' / '));
  await A.close({ runBeforeUnload: true }); await Bp.close({ runBeforeUnload: false }); await new Promise(r => setTimeout(r, 1500));
  const C = await openTitle(ctx, errs); await continueGame(C); const cm = await C.evaluate(() => Math.round(window.__vita.S.money));
  check('closing tab A (pagehide save) did not overwrite; a new tab Continue loads tab B\'s progress', cm === bMoney, `${cm} vs ${bMoney}`);
  const pe = errs.filter(e => e.startsWith('PAGEERR')); check('no page errors', !pe.length, pe.slice(0, 2).join(' | ').slice(0, 300)); await ctx.close(); };

S.import = async () => { const errs = []; const ctx = await newCtx(); const p = await openTitle(ctx, errs); await newGame(p); log('new game (Jordan Hale)');
  await pause(p); await clickOpt(p, 'Export or import'); await p.waitForTimeout(1000); const code = await p.$eval('#svCode', t => t.value);
  const d = JSON.parse(code.slice(6)); d.S.name = 'Riley Import'; d.S.money = 4242; d.S.lifeId = 'qaimportlife1'; const icode = 'VITA1:' + JSON.stringify(d); fs.writeFileSync(CODEF, icode);
  await clickOpt(p, 'Back'); await pause(p); await clickOpt(p, 'Save and exit'); await p.waitForSelector('#title:not(.hide)', { timeout: 300000 }); await p.waitForTimeout(1500);
  const main0 = await mainRaw(p);
  await p.click('#bImport'); await p.waitForTimeout(800); await p.fill('#svIn', 'VITA1:{"S":{"name":"x","look":1}}'); await clickOpt(p, 'Load the pasted code'); await p.waitForTimeout(1500);
  const txt = await panelText(p); check('malformed code: validation error shown, with the path', /Couldn't import/.test(txt) && /S\.look|must be/.test(txt), txt.slice(0, 200));
  check('malformed code: main unchanged, nothing staged', (await mainRaw(p)) === main0 && !(await p.evaluate(() => localStorage.getItem('vita_import_staged'))));
  await clickOpt(p, 'OK'); await p.waitForTimeout(800); if ((await panelTitle(p)) !== 'Export or import') { await p.click('#bImport').catch(() => {}); await p.waitForTimeout(800); }
  await p.fill('#svIn', icode); await clickOpt(p, 'Load the pasted code'); log('valid code submitted: expect reload → trial → commit');
  await p.waitForFunction(() => document.querySelector('#panel:not(.hide) h3')?.textContent === 'Imported' || /could not be started|isn't saved yet/.test(document.querySelector('#panel:not(.hide)')?.textContent || ''), null, { timeout: 300000 }).catch(() => {});
  await p.waitForTimeout(1500); const it = await panelTitle(p), itx = await panelText(p);
  const st = await p.evaluate(() => ({ name: window.__vita && window.__vita.S && window.__vita.S.name, main: JSON.parse(localStorage.getItem('vita_save_v2')).S.name, staged: !!localStorage.getItem('vita_import_staged'), arch: Object.keys(localStorage).filter(k => k.startsWith('vita_archive_')).map(k => JSON.parse(localStorage.getItem(k)).S.name) }));
  check('valid code: trial load started the game, then it was committed ("Imported")', it === 'Imported' && st.name === 'Riley Import' && st.main === 'Riley Import' && !st.staged, `${it} ${JSON.stringify(st)}`);
  check('…the previous life is kept as an earlier life and the panel says so', st.arch.includes('Jordan Hale') && /Jordan Hale's life is kept/.test(itx), itx.slice(0, 200));
  await p.close({ runBeforeUnload: false }); const q = await openTitle(ctx, errs); await continueGame(q);
  const g = await q.evaluate(() => ({ name: window.__vita.S.name, money: Math.round(window.__vita.S.money) }));
  check('reload → Continue loads the import', g.name === 'Riley Import' && g.money === 4242, JSON.stringify(g));
  await pause(q); await clickOpt(q, 'Load game'); await q.waitForTimeout(1000); const html = await panelText(q);
  check('Load game lists the previous life under Earlier lives', /Earlier lives/.test(html) && /Earlier life: Jordan Hale/.test(html), html.slice(0, 300));
  const pe = errs.filter(e => e.startsWith('PAGEERR')); check('no page errors', !pe.length, pe.slice(0, 2).join(' | ').slice(0, 300)); await ctx.close(); };

S.inside = async () => { const errs = []; const ctx = await newCtx(); const p = await openTitle(ctx, errs); await newGame(p); log('new game');
  const lot = await p.evaluate(() => { const v = window.__vita, S = v.S; let L = S.home >= 0 ? v.M.lots[S.home] : null; if (!L) L = v.M.lots.find(l => l.kind === 'biz' && v.M.openNow(l, v.Sim.hourOf())); v.enterLot(L); return L.id; });
  await p.waitForTimeout(5000); const ins = await p.evaluate(() => ({ inside: window.__vita.S.inside, I: !!window.__vita.interior() }));
  check('entered a building through the game\'s own enterLot', ins.I && ins.inside === lot, JSON.stringify(ins) + ' lot ' + lot);
  await pause(p); await clickOpt(p, 'Save game'); await p.waitForTimeout(1000); const rec = await p.evaluate(() => JSON.parse(localStorage.getItem('vita_save_v2')).S.inside);
  check('the save records the building', rec === lot, rec); await p.close({ runBeforeUnload: false });
  const q = await openTitle(ctx, errs); await continueGame(q); await q.waitForTimeout(4000);
  const after = await q.evaluate(() => { const I = window.__vita.interior(); return { lot: I && I.lot && I.lot.id, inside: window.__vita.S.inside }; });
  check('reopen → Continue puts you back inside the same building', after.lot === lot && after.inside === lot, JSON.stringify(after));
  const pe = errs.filter(e => e.startsWith('PAGEERR')); check('no page errors', !pe.length, pe.slice(0, 2).join(' | ').slice(0, 300)); await ctx.close(); };

S.newer = async () => { const errs = []; const ctx = await newCtx(); const p = await openTitle(ctx, errs); await newGame(p); log('new game');
  await pause(p); await clickOpt(p, 'Save and exit'); await p.waitForSelector('#title:not(.hide)', { timeout: 300000 });
  const v4 = await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('vita_save_v2')); d.schema = 4; d.S.fromTheFuture = true; const t = JSON.stringify(d); localStorage.setItem('vita_save_v2', t); return t; });
  await p.reload(); await p.waitForSelector('#title:not(.hide)', { timeout: 300000 }); await p.waitForTimeout(1500);
  const note = await p.textContent('#saveNote'); check('title note: made by a newer version, kept unchanged', /newer version of VITA/.test(note), note);
  const cont = await p.$eval('#bCont', e => !e.disabled); if (cont) { await p.click('#bCont'); await p.waitForTimeout(3000); }
  const ttl = await panelTitle(p), txt = await panelText(p);
  check('Continue refuses with the reason', cont && ttl === 'Made by a newer version of VITA' && /has not been changed/.test(txt), `${cont} ${ttl}`);
  check('nothing overwritten (main byte-identical), not playing', (await mainRaw(p)) === v4 && !(await playing(p)));
  await clickOpt(p, 'Load game'); await p.waitForTimeout(1000); const dis = await p.evaluate(() => [...document.querySelectorAll('#panel [data-r]')].filter(b => b.disabled).map(b => b.textContent));
  check('Load game shows it disabled, with the reason', dis.some(t => /newer version/.test(t)), dis.join(' | '));
  await p.waitForTimeout(500); check('still unchanged after browsing', (await mainRaw(p)) === v4);
  const pe = errs.filter(e => e.startsWith('PAGEERR')); check('no page errors', !pe.length, pe.slice(0, 2).join(' | ').slice(0, 300)); await ctx.close(); };

S.mobile = async () => { let code = null; try { code = fs.readFileSync(CODEF, 'utf8'); } catch (e) {}
  if (!code) { const errs0 = []; const c0 = await newCtx(); const p0 = await openTitle(c0, errs0); await newGame(p0); const raw = JSON.parse(await mainRaw(p0)); delete raw.rev; delete raw.sid; raw.S.name = 'Riley Import'; raw.S.money = 4242; code = 'VITA1:' + JSON.stringify(raw); await c0.close(); }
  const want = JSON.parse(code.slice(6)).S.name; const MOB = { viewport: { width: 390, height: 844 }, ctx: { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } };
  { const errs = []; const ctx = await newCtx(MOB); const p = await openTitle(ctx, errs); log('phone viewport: empty browser, title');
    const pasted = '﻿ ' + code.replace(/(.{76})/g, '$1\r\n').replace(/(.{900})/g, '$1​') + '\n';
    await p.tap('#bImport'); await p.waitForTimeout(1000); await p.fill('#svIn', pasted);
    const len = await p.$eval('#svIn', t => t.value.length); check(`phone: the textarea took the whole long code (${(code.length / 1024).toFixed(0)} KB + line breaks)`, len === pasted.replace(/\r\n/g, '\n').length, `${len} vs ${pasted.replace(/\r\n/g, '\n').length} (a textarea's value turns CR LF into LF, per the HTML spec)`);
    const b = (await p.$$('#panel:not(.hide) .opts button')); let tapped = false; for (const x of b) if ((await x.textContent()).trim().startsWith('Load the pasted code')) { await x.tap(); tapped = true; break; }
    await p.waitForFunction(() => document.querySelector('#panel:not(.hide) h3')?.textContent === 'Imported', null, { timeout: 300000 }).catch(() => {});
    const r = await p.evaluate(() => ({ name: window.__vita && window.__vita.S && window.__vita.S.name, main: localStorage.getItem('vita_save_v2') && JSON.parse(localStorage.getItem('vita_save_v2')).S.name, ttl: document.querySelector('#panel:not(.hide) h3')?.textContent }));
    check('phone: pasted code (CR/LF, BOM, zero-width added) imports and is committed', tapped && r.name === want && r.main === want && r.ttl === 'Imported', JSON.stringify(r));
    const pe = errs.filter(e => e.startsWith('PAGEERR')); check('phone paste: no page errors', !pe.length, pe.slice(0, 2).join(' | ').slice(0, 300)); await ctx.close(); }
  { const errs = []; const ctx = await newCtx(MOB); const p = await openTitle(ctx, errs); log('phone viewport: file import');
    await p.tap('#bImport'); await p.waitForTimeout(1000);
    const btn = (await p.$$('#panel:not(.hide) .opts button')); let fb = null; for (const x of btn) if ((await x.textContent()).trim().startsWith('Load from a file')) fb = x;
    check('phone: "Load from a file" is offered', !!fb);
    if (fb) { let chooser = null; try { [chooser] = await Promise.all([p.waitForEvent('filechooser', { timeout: 30000 }), fb.tap()]); } catch (e) { log('no file chooser: ' + e.message); }
      check('phone: tapping it opens a file chooser', !!chooser);
      if (chooser) { await chooser.setFiles({ name: 'vita-riley-import.txt', mimeType: 'text/plain', buffer: Buffer.from(code) });
        await p.waitForFunction(() => document.querySelector('#panel:not(.hide) h3')?.textContent === 'Imported', null, { timeout: 300000 }).catch(() => {});
        const r = await p.evaluate(() => ({ name: window.__vita && window.__vita.S && window.__vita.S.name, main: localStorage.getItem('vita_save_v2') && JSON.parse(localStorage.getItem('vita_save_v2')).S.name }));
        check('phone: a file import goes through the same pipeline and is committed', r.name === want && r.main === want, JSON.stringify(r)); } }
    const pe = errs.filter(e => e.startsWith('PAGEERR')); check('phone file: no page errors', !pe.length, pe.slice(0, 2).join(' | ').slice(0, 300)); await ctx.close(); } };

(async () => {
  B = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let on = !FROM; const ONLY = process.env.QA_ONLY ? process.env.QA_ONLY.split(',') : null;
  for (const name of STEPS) { if (!on && name === FROM) on = true; if (!on || (ONLY && !ONLY.includes(name))) continue; STEP = name; log('=== step ' + name + ' ===');
    try { await S[name](); } catch (e) { check('step finished without a script error', false, 'SCRIPT ERROR: ' + (e && e.stack || e).toString().slice(0, 500)); }
    for (const c of OPEN) await c.close().catch(() => {}); OPEN.clear();
    fs.appendFileSync(RES, JSON.stringify({ step: name, done: true, at: Date.now() }) + '\n'); }
  await B.close();
  // summary over every step (latest result per check); steps never run are NOT RUN
  const lines = fs.readFileSync(RES, 'utf8').trim().split('\n').map(l => JSON.parse(l)); const last = new Map(); const ran = new Set();
  for (const l of lines) { if (l.done) { ran.add(l.step); continue; } last.set(l.step + '|' + l.what, l); }
  const all = [...last.values()], pass = all.filter(c => c.ok).length, fail = all.filter(c => !c.ok);
  console.log(`\nSUMMARY: ${pass} passed, ${fail.length} failed; steps run: ${[...ran].join(', ') || 'none'}; NOT RUN: ${STEPS.filter(s => !ran.has(s)).join(', ') || 'none'}`);
  for (const f of fail) console.log(`  FAIL [${f.step}] ${f.what} — ${f.detail}`);
  process.exit(fail.length || STEPS.some(s => !ran.has(s)) ? 1 : 0);
})().catch(e => { log('FAIL (script) ' + (e && e.stack || e)); process.exit(2); });
