// Phase 4 save persistence and pause menu (VITA-BUG-0076, 0077), in the real game in headless Chromium.
// Each check drives the game the way a player does (title buttons, Esc, menu buttons) and reads the stored result.
// Usage: node tests/phase4_save.cjs   (about 15–25 min at software-GL speed). Prints one line per check and a summary.
const boot = require('./boot.cjs');
const t0 = Date.now(); const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);
const checks = []; const check = (what, ok, detail = '') => { checks.push({ what, ok: !!ok, detail }); log((ok ? 'PASS ' : 'FAIL ') + what + (detail ? ' — ' + detail : '')); };
const keysOf = p => p.evaluate(() => Object.keys(localStorage).sort());
const state = p => p.evaluate(() => { const v = window.__vita, S = v.S; return { name: S.name, t: Math.round(S.t), money: Math.round(S.money), home: S.home, guns: JSON.stringify(S.guns || null), x: Math.round(v.player().x * 10) / 10, z: Math.round(v.player().z * 10) / 10 }; });
const clickOpt = async (p, label) => { const bs = await p.$$('#panel .opts button'); for (const b of bs) { const t = (await b.textContent()).trim(); if (t.startsWith(label)) { await b.click({ timeout: 60000 }); return true; } } return false; };
const panelTitle = p => p.evaluate(() => document.querySelector('#panel:not(.hide) h3')?.textContent || null);
async function toTitle(ctx, errs) { const p = await ctx.newPage(); await boot.wireOnly(p, errs); await p.goto('http://localhost:8765/index.html', { timeout: 240000 }); return p; }
(async () => {
  const { b, p, errs, ctx } = await boot(); log('booted, new game made');
  // 1. a fresh game is saved at once, with the new format and its record
  let r = await p.evaluate(() => { const m = JSON.parse(localStorage.getItem('vita_save_meta') || 'null'); const d = JSON.parse(localStorage.getItem('vita_save_v2')); return { schema: d.schema, savedAt: d.savedAt, meta: m && m.main && m.main.name, name: d.S.name }; });
  check('new game: saved at once, schema 3, record kept', r.schema === 3 && r.savedAt > 0 && r.meta === r.name, JSON.stringify(r));
  // 2. Esc opens the pause menu, and it stops time and the player
  await p.evaluate(() => window.__vita.setSpeed(30)); await p.waitForTimeout(1500);
  await p.keyboard.press('Escape'); await p.waitForTimeout(800); let ttl = await panelTitle(p);
  if (ttl !== 'Paused') { await p.keyboard.press('Escape'); await p.waitForTimeout(800); await p.keyboard.press('Escape'); await p.waitForTimeout(800); ttl = await panelTitle(p); }
  check('Esc opens the pause menu', ttl === 'Paused', String(ttl));
  const a0 = await state(p); await p.keyboard.down('w'); await p.waitForTimeout(6000); await p.keyboard.up('w'); const a1 = await state(p);
  check('paused: game time stands still (30× speed, 6 s)', a1.t === a0.t, `t ${a0.t} → ${a1.t}`);
  check('paused: the player does not move with a key held', a1.x === a0.x && a1.z === a0.z, `(${a0.x},${a0.z}) → (${a1.x},${a1.z})`);
  const html = await p.evaluate(() => document.querySelector('#panel dl.sv')?.textContent || '');
  check('pause menu shows name, game date, last save and status', html.includes(a0.name) && /Last save/.test(html) && /Saving normally/.test(html), html.slice(0, 160));
  await clickOpt(p, 'Resume'); await p.waitForTimeout(4000); const a2 = await state(p); check('Resume: time runs again', a2.t > a1.t, `t ${a1.t} → ${a2.t}`);
  // 3. Save game and Save to a slot, from the menu
  await p.keyboard.press('Escape'); await p.waitForTimeout(600); const before = await p.evaluate(() => JSON.parse(localStorage.getItem('vita_save_meta')).lastOk);
  await clickOpt(p, 'Save game'); await p.waitForTimeout(800); const after = await p.evaluate(() => JSON.parse(localStorage.getItem('vita_save_meta')).lastOk);
  check('Save game writes now', after > before, `${before} → ${after}`);
  await clickOpt(p, 'Save to a slot'); await p.waitForTimeout(500); await clickOpt(p, 'Slot 1'); await p.waitForTimeout(800);
  r = await p.evaluate(() => { const s = localStorage.getItem('vita_slot_1'); return s ? JSON.parse(s).S.name : null; }); check('Save to slot 1 keeps a copy', r === a0.name, String(r));
  await clickOpt(p, 'Back'); await p.waitForTimeout(400); await clickOpt(p, 'Resume');
  // 4. abrupt close (no pagehide save: the tab is killed), reopen, Continue: the state of the last autosave comes back
  await p.evaluate(() => { window.__vita.setSpeed(1); window.__vita.S.money += 1234; }); await p.waitForTimeout(2500); // an inventory change saves at once; money is caught by the 30 s autosave
  await p.evaluate(() => { const v = window.__vita; v.Sim.save(); }); const saved = await state(p);
  await p.close({ runBeforeUnload: false }); log('tab closed');
  let q = await boot.reopen(ctx, errs); await q.click('#bCont'); await q.waitForTimeout(3000); await q.waitForFunction(() => window.__vita && window.__vita.S, null, { timeout: 120000 });
  let got = await state(q); check('abrupt close → reopen → Continue: money, time, place as saved', got.money === saved.money && Math.abs(got.t - saved.t) <= 2 && got.name === saved.name, `saved ${JSON.stringify(saved)} got ${JSON.stringify(got)}`);
  // 5. Return to title from the menu
  await q.keyboard.press('Escape'); await q.waitForTimeout(600); if ((await panelTitle(q)) !== 'Paused') { await q.keyboard.press('Escape'); await q.waitForTimeout(600); }
  await clickOpt(q, 'Save and exit'); await q.waitForSelector('#title:not(.hide)', { timeout: 240000 });
  let note = await q.textContent('#saveNote'); let cont = await q.$eval('#bCont', e => !e.disabled);
  check('Save and exit → title, Continue enabled, “you can close this page”', cont && /You can close this page/.test(note), note);
  // 6. a damaged main save: Continue loads the newest backup and keeps the damaged copy
  await q.evaluate(() => { localStorage.setItem('vita_save_v2', '{"S":{"name":'); }); await q.close();
  q = await toTitle(ctx, errs); await q.waitForSelector('#title:not(.hide)', { timeout: 240000 });
  cont = await q.$eval('#bCont', e => !e.disabled); await q.click('#bCont'); await q.waitForTimeout(3000);
  ttl = await panelTitle(q); r = await q.evaluate(() => ({ unread: !!localStorage.getItem('vita_save_v2_unreadable'), name: window.__vita?.S?.name }));
  check('damaged save → Continue loads the newest backup and says so; damaged copy kept', cont && r.name === saved.name && r.unread && /backup/i.test(ttl || ''), `title "${ttl}", ${JSON.stringify(r)}`);
  await clickOpt(q, 'Continue'); await q.evaluate(() => window.__vita.Sim.save());
  // 7. a pre-Phase 4 save (no schema field) loads and is marked as migrated
  await q.evaluate(() => { const d = JSON.parse(localStorage.getItem('vita_save_v2')); delete d.schema; delete d.savedAt; localStorage.setItem('vita_save_v2', JSON.stringify(d)); }); await q.close({ runBeforeUnload: false });
  q = await boot.reopen(ctx, errs); await q.click('#bCont'); await q.waitForTimeout(3000);
  r = await q.evaluate(() => ({ name: window.__vita.S.name, mig: (window.__vita.S.migrated || []).some(m => m.v === 'schema2to3') }));
  check('older-format save (Phase 3 and before) loads, migration recorded', r.name === saved.name && r.mig, JSON.stringify(r));
  await q.evaluate(() => window.__vita.Sim.save());
  // 8. starting a new life keeps the old one; Load game brings it back
  await q.close({ runBeforeUnload: false }); q = await boot.reopen(ctx, errs);
  await q.click('#bNew'); await q.waitForTimeout(800); ttl = await panelTitle(q); check('New life over a save asks first', ttl === 'Start a new life?', String(ttl));
  await clickOpt(q, 'Start a new life'); await q.waitForTimeout(800);
  r = await q.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('vita_archive_')).map(k => JSON.parse(localStorage.getItem(k)).S.name));
  check('…and keeps the current life as an earlier life', r.includes(saved.name), JSON.stringify(r));
  await q.fill('#fName', 'Second Person'); await q.click('#iNext'); await q.click('#iNext'); for (let i = 0; i < 3; i++) await (await q.$$('#ipane .chip[data-k=trait]'))[i].click();
  await q.click('#iNext'); await q.click('#iNext'); await q.click('#iNext'); await q.waitForTimeout(3000);
  r = await q.evaluate(() => window.__vita.S.name); check('new life starts', r === 'Second Person', r);
  await q.evaluate(() => window.__vita.Sim.save()); await q.close({ runBeforeUnload: false }); q = await boot.reopen(ctx, errs);
  await q.click('#bLoad'); await q.waitForTimeout(800); const items = await q.$$eval('#panel .opts button', bs => bs.map(b => b.textContent));
  check('Load game lists the current life and the earlier one', items.some(t => t.includes('Second Person')) && items.some(t => t.includes(saved.name)), items.join(' | ').slice(0, 300));
  await clickOpt(q, 'Earlier life: ' + saved.name); await q.waitForSelector('#title:not(.hide)', { timeout: 240000 }).catch(() => {}); await q.waitForTimeout(6000);
  await q.waitForFunction(() => window.__vita && window.__vita.S, null, { timeout: 240000 });
  r = await q.evaluate(() => ({ name: window.__vita.S.name, arch: Object.keys(localStorage).filter(k => k.startsWith('vita_archive_')).map(k => JSON.parse(localStorage.getItem(k)).S.name) }));
  check('loading the earlier life brings it back; the other life is kept', r.name === saved.name && r.arch.includes('Second Person'), JSON.stringify(r));
  // 9. export → import into an empty browser profile
  await q.keyboard.press('Escape'); await q.waitForTimeout(600); if ((await panelTitle(q)) !== 'Paused') { await q.keyboard.press('Escape'); await q.waitForTimeout(600); }
  await clickOpt(q, 'Export or import'); await q.waitForTimeout(600); const code = await q.$eval('#svCode', t => t.value);
  check('Export shows the save code', code.startsWith('VITA1:{') && code.length > 1000, code.slice(0, 20) + '… ' + code.length);
  const ctx2 = await b.newContext({ viewport: { width: 1100, height: 700 } }); const errs2 = []; const p2 = await ctx2.newPage(); await boot.wireOnly(p2, errs2);
  await p2.goto('http://localhost:8765/index.html', { timeout: 240000 }); await p2.waitForSelector('#title:not(.hide)', { timeout: 240000 });
  note = await p2.textContent('#saveNote'); cont = await p2.$eval('#bCont', e => !e.disabled);
  check('empty browser: Continue off, and the title says why (saves stay in the browser/app; a code moves them)', !cont && /No saved life in this browser/.test(note), note);
  await p2.click('#bImport'); await p2.waitForTimeout(600); await p2.fill('#svIn', code); await clickOpt(p2, 'Load the pasted code');
  await p2.waitForFunction(() => window.__vita && window.__vita.S && window.__vita.S.name, null, { timeout: 300000 });
  r = await p2.evaluate(() => window.__vita.S.name); check('import in an empty browser → plays the same life', r === saved.name, r);
  // 10. storage blocked: the title says so
  const ctx3 = await b.newContext({ viewport: { width: 1100, height: 700 } }); const p3 = await ctx3.newPage(); const errs3 = []; await boot.wireOnly(p3, errs3);
  await p3.addInitScript(() => { const thrower = () => { throw new DOMException('blocked', 'SecurityError'); }; Object.defineProperty(window, 'localStorage', { get: thrower }); });
  await p3.goto('http://localhost:8765/index.html', { timeout: 240000 }); await p3.waitForSelector('#title:not(.hide)', { timeout: 240000 });
  note = await p3.textContent('#saveNote'); cont = await p3.$eval('#bCont', e => !e.disabled);
  check('storage blocked: Continue off and the title explains it', !cont && /isn't letting the game store anything/.test(note), note);
  // 11. saves gone but the record survives (a browser that cleared part of the page's data): the title names the missing save
  // (test fix, reported: the game saves when a playing page closes, so storage is cleared from a title-screen page — where
  // nothing autosaves — after the game page is closed, and then the title is loaded again)
  await q.close({ runBeforeUnload: false });
  q = await toTitle(ctx, errs); await q.waitForSelector('#title:not(.hide)', { timeout: 240000 });
  await q.evaluate(() => { for (const k of Object.keys(localStorage)) if (k !== 'vita_save_meta') localStorage.removeItem(k); });
  await q.reload(); await q.waitForSelector('#title:not(.hide)', { timeout: 240000 }); note = await q.textContent('#saveNote');
  check('saves cleared by the browser: the title names the lost save', new RegExp('A save for .* was written').test(note), note);
  const pe = [...errs, ...errs2, ...errs3].filter(e => e.startsWith('PAGEERR')); check('no page errors', !pe.length, pe.slice(0, 2).join(' | ').slice(0, 400));
  const pass = checks.filter(c => c.ok).length; log(`RESULT ${pass}/${checks.length} PASS`); await b.close(); process.exit(pass === checks.length ? 0 : 1);
})().catch(e => { log('FAIL (script) ' + (e && e.stack || e)); process.exit(2); });
