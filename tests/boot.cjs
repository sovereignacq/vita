// Shared browser boot for the scenario tests: serves the repo to headless Chromium (software GL), makes a character,
// skips the intro. three.js is served from a local copy (VITA_THREE_DIR, default: the dev scratchpad's node_modules).
const { chromium } = require('playwright');
const path = require('path');
const ROOT = process.env.VITA_ROOT || path.resolve(__dirname, '..'); // VITA_ROOT: serve another copy of the game (before/after probes)
const THREE_DIR = process.env.VITA_THREE_DIR || '/tmp/claude-0/s/538562594050/scratchpad/node_modules/three/';
async function wire(p, errs) {
  p.on('pageerror', e => errs.push('PAGEERR: ' + e.message + '\n' + e.stack));
  p.on('console', m => { if (m.type() === 'error' && !m.text().includes('GPU stall')) errs.push(m.text()); });
  await p.route('**/three@0.160.0/**', r => r.fulfill({ path: THREE_DIR + r.request().url().split('three@0.160.0/')[1], contentType: 'application/javascript' }));
  await p.route('http://localhost:8765/**', r => { const u = new URL(r.request().url()); r.fulfill({ path: ROOT + decodeURIComponent(u.pathname) }); });
  await p.route('**fonts.googleapis.com**', r => r.fulfill({ body: '', contentType: 'text/css' })); }
module.exports = async function boot(opts = {}) {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: opts.viewport || { width: 1100, height: 700 }, ...(opts.page || {}) }); const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('PAGEERR: ' + e.message + '\n' + e.stack));
  p.on('console', m => { if (m.type() === 'error' && !m.text().includes('GPU stall')) errs.push(m.text()); });
  await p.route('**/three@0.160.0/**', r => r.fulfill({ path: THREE_DIR + r.request().url().split('three@0.160.0/')[1], contentType: 'application/javascript' }));
  await p.route('http://localhost:8765/**', r => { const u = new URL(r.request().url()); r.fulfill({ path: ROOT + decodeURIComponent(u.pathname) }); });
  await p.route('**fonts.googleapis.com**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  if (opts.init) await p.addInitScript(opts.init);
  await p.goto('http://localhost:8765/index.html'); await p.waitForSelector('#title:not(.hide)', { timeout: 240000 });
  if (opts.cont) { await p.click('#bCont'); await p.waitForTimeout(3000); return { b, p, errs, ctx }; }
  await p.click('#bNew'); await p.fill('#fName', 'Jordan Hale');
  await p.click('#iNext'); await p.click('#iNext');
  for (let i = 0; i < 3; i++) await (await p.$$('#ipane .chip[data-k=trait]'))[i].click();
  await p.click('#iNext'); await p.click('#iNext'); await p.click('#iNext'); await p.waitForTimeout(2500);
  for (let i = 0; i < 3; i++) { const bs = await p.$$('#call:not(.hide) #callBtns button'); if (bs.length) await bs[bs.length - 1].click({ timeout: 60000 }); await p.waitForTimeout(400); }
  await p.evaluate(() => { const v = window.__vita; v.S.tut = v.S.tut || {}; v.S.tut.done = true; });
  return { b, p, errs, ctx };
};

// open the game again in the same profile (a closed tab, a crash, a reload): title screen, then Continue
module.exports.reopen = async function (ctx, errs) { const p = await ctx.newPage(); await wire(p, errs); await p.goto('http://localhost:8765/index.html');
  await p.waitForSelector('#title:not(.hide)', { timeout: 240000 }); await p.waitForFunction(() => !document.getElementById('bCont').disabled, null, { timeout: 60000 }); return p; };
module.exports.wireOnly = wire; // Phase 4: a page in another browser profile, wired the same way
