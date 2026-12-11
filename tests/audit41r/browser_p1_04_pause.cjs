// Phase 4.1R audit reproduction (Codex P1-04): does anything change gameplay state while the world is paused?
// Real game, headless Chromium (software GL). Prints REPRODUCED / NOT REPRODUCED per probe; exits 1 if any is reproduced.
// Probes: (a) jump key at speed 0 (user hold) changes vertical velocity / awards Movement XP;
//         (b) an activity time skip started while the pause-menu hold is active advances the clock (command admission);
//         (c) story/Wants update (ST.update) runs in the render path while frozen (frame count of ST-driven state is not
//             observable directly, so (c) is reported as source-only unless a Want completes while frozen).
// Run: node tests/audit41r/browser_p1_04_pause.cjs   (a few minutes)
const boot = require('../boot.cjs');
let repro = 0; const out = (id, r, ev) => { if (r) repro++; console.log(`${r ? 'REPRODUCED' : 'NOT REPRODUCED'} ${id}  ${JSON.stringify(ev)}`); };
(async () => { const t0 = Date.now(); const { b, p, errs } = await boot(); console.log(`booted ${((Date.now() - t0) / 1000) | 0}s`);
  const ev = (f, a) => p.evaluate(f, a);
  const frames = n => ev(n => new Promise(r => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  // (a) speed 0, then the jump key
  await ev(() => { document.querySelector('#speed button[data-s="0"]').click(); }); await frames(2);
  const a0 = await ev(() => { const v = window.__vita, pl = v.player(); return { reasons: v.Pause.reasons(), vy: pl.vy, y: pl.y, xp: v.S.skillXp.Movement, mv: v.S.skills.Movement, t: v.S.t }; });
  await p.keyboard.down(' '); await p.keyboard.up(' '); await frames(3);
  const a1 = await ev(() => { const v = window.__vita, pl = v.player(); return { reasons: v.Pause.reasons(), vy: pl.vy, y: pl.y, xp: v.S.skillXp.Movement, mv: v.S.skills.Movement, t: v.S.t }; });
  out('P1-04a jump at speed 0 changes player velocity or Movement progress', a1.vy !== a0.vy || a1.mv !== a0.mv || a1.xp !== a0.xp, { before: a0, after: a1 });
  await ev(() => { document.querySelector('#speed button[data-s="1"]').click(); }); await frames(2);
  // (b) pause menu open, then an activity that skips time (TV at home), invoked through the game's own act handler
  const b0 = await ev(async () => { const v = window.__vita, S = v.S; const L = v.M.lots[S.home >= 0 ? S.home : S.couch]; if (!L) return { err: 'no home' }; v.enterLot(L);
    const I = v.interior(); const tv = I && I.acts.find(x => x.act === 'tv'); if (!tv) { v.exitLot(); return { err: 'no tv act at home', acts: I ? I.acts.map(x => x.act) : null }; }
    v.pauseMenu(); const r0 = v.Pause.reasons(), t0 = S.t; const pr = v.doAct(tv); await new Promise(z => setTimeout(z, 3000)); await pr; return { reasons: r0, t0, t1: S.t, after: v.Pause.reasons() }; });
  if (b0.err) console.log('NOT RUN P1-04b ' + JSON.stringify(b0)); else out('P1-04b a time skip runs (clock advances) while the pause-menu hold is active', b0.t1 > b0.t0 && b0.reasons.includes('menu'), b0);
  const pe = errs.filter(e => e.startsWith('PAGEERR')); if (pe.length) console.log('page errors: ' + pe.slice(0, 2).join(' | ').slice(0, 400));
  console.log(`\n${repro} reproduced`); await b.close(); process.exit(repro ? 1 : 0); })().catch(e => { console.log('HARNESS ERROR ' + (e && e.stack || e)); process.exit(2); });
