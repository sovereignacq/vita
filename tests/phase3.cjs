// Phase 3 combat lifecycle, in the real game (headless Chromium, software GL). Every scenario drives the game's own
// functions — gunfire noise, koOfficer, wound, the chase, walkers streaming, Sim.save and a real reopen — and steps the
// world with the same updates the frame runs (worldStep + the gun loop). One invariant is checked on EVERY NPC shot:
// the shooter is in the world, conscious, fit, holding a gun they own, and the muzzle is on their body.
// Run: node tests/phase3.cjs   (several minutes on software GL; progress is logged)
const boot = require('./boot.cjs');
let pass = 0, fail = 0; const fails = []; const t0 = Date.now();
const check = (name, ok, info) => { if (ok) pass++; else { fail++; fails.push(name); } console.log(`  ${ok ? 'PASS' : 'FAIL'} ${name}${info !== undefined ? '  (' + (typeof info === 'string' ? info : JSON.stringify(info)) + ')' : ''}`); };
const section = s => console.log(`\n# ${s}   [${((Date.now() - t0) / 1000).toFixed(0)}s]`);

(async () => {
  let { b, p, errs, ctx } = await boot(); console.log(`booted in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const setup = () => ev(() => { const v = window.__vita; v.setSpeed(1); v.S.t = Math.floor(v.S.t / 1440) * 1440 + 13 * 60; v.S.stats.Condition = 9; v.S.injury = 0;
    window._T = { shots: [], bad: [], hitsOnPlayer: 0 };
    // Test-script choice (reported): the player is not the subject here. NPC fire at the player still happens and is audited,
    // but the player's injury is held at 0 and Condition at 9 so a player knock-down or collapse (each a hospital/jail time-skip
    // of 12+ hours) cannot move the clock under the NPC scenarios. Hits are counted instead. (Run 2 showed why Condition matters
    // too: each hit also takes Condition down, and at 0.2 the game's collapse() skipped 12 hours and healed the officer under test.)
    { let inj = 0; Object.defineProperty(v.S, 'injury', { configurable: true, enumerable: true, get: () => 0, set: x => { if (x > inj) window._T.hitsOnPlayer++; inj = 0; } });
      Object.defineProperty(v.S.stats, 'Condition', { configurable: true, enumerable: true, get: () => 9, set: () => {} }); }
    window._T.t0 = v.S.t;
    // the frame's own updates (worldStep = simStep, gun loop included), plus a per-shot audit (a shot = a shooter's cooldown jumping back up)
    window._run = (sec, dt = .1) => { for (let i = 0; i < Math.round(sec / dt); i++) { const before = new Map(v.shooters().map(s => [s, s.cd])); v.worldStep(dt); /* Test-script change (Phase 4.1B, reported): worldStep is now the frame's own simStep, which already runs the gun loop (gunFrame); the separate v.gunStep(dt) here stepped every gun twice per tick, doubling NPC fire */
        for (const s of v.shooters()) { const pc = before.get(s); if (pc != null && s.cd > pc + .3) { const w = s.w, c = w.cit; const gun = w.g.userData.gun; const mz = gun ? v.GN.muzzleWorld(w.g, w.g.position.clone()) : null;
            const rec = { id: c.id, ok: v.combatOK(w), inList: v.walkers.list.includes(w), ko: !!w.ko, inScene: !!w.g.parent, gun: !!gun, life: v.LF.health(c).state, duty: c.duty && c.duty.state, off: mz ? +Math.hypot(mz.x - w.g.position.x, mz.z - w.g.position.z).toFixed(2) : null, at: [+w.g.position.x.toFixed(1), +w.g.position.z.toFixed(1)] };
            window._T.shots.push(rec); if (!rec.ok || !rec.inList || rec.ko || !rec.inScene || !rec.gun || rec.off == null || rec.off > 1.6) window._T.bad.push(rec); } } } };
    window._officers = n => v.P.citizens.filter(c => c.job === 'officer' && !c.body && c.alive !== false && !c.inCar && (!c.health || c.health.state === 'ok') && !(c.duty && c.duty.busy) && v.LF.sidearm(c)).slice(0, n);
    window._place = (c, dx, dz, cop = true) => { const pl = v.player(); const w = v.walkers.addAt(c, pl.x + dx, pl.z + dz, cop ? { ...c.look, ...v.P.COP_LOOK } : null); if (w && cop) w.cop = true; return w; };
    window._shotsFrom = (id, since) => window._T.shots.slice(since).filter(s => s.id === id).length;
    v.GN.give('g19', { loaded: 30 }); v.S.gunSel = v.S.guns.length - 1; });
  const run = (sec, dt = .1) => ev(([s, d]) => window._run(s, d), [sec, dt]);
  await setup();

  section('1. an armed officer in a gunfight is knocked out: combat stops at once, nothing fires while they are down');
  let r = await ev(() => { const v = window.__vita, [c] = window._officers(1); const w = window._place(c, 9, 2); window._A = { w, c }; const pl = v.player(); v.gunNoise(pl.x, pl.z, 1); return { id: c.id, shooting: v.shooters().some(s => s.w === w), gun: !!w.g.userData.gun }; });
  check('the officer answers gunfire with their own service pistol', r.shooting && r.gun, r);
  await run(2);
  r = await ev(() => { const v = window.__vita, { w, c } = window._A; const pl = v.player(); pl.x = w.px + 1; pl.z = w.pz; v.koOfficer(w); return { ko: !!w.ko }; });
  await run(.2); const since1 = await ev(() => window._T.shots.length);
  r = await ev(() => { const v = window.__vita, { w, c } = window._A; return { ko: !!w.ko, shooter: v.shooters().some(s => s.w === w), gunOnBody: !!w.g.userData.gun, pistolOwned: v.LF.sidearm(c), phase: v.LF.dutyPhase(c), ctl: w.ctl, life: v.LF.health(c).state }; });
  check('knocked down: no longer a shooter, gun off the hand, pistol still theirs (inventory)', r.ko && !r.shooter && !r.gunOnBody && r.pistolOwned === 'g19', r);
  check('off duty from that moment (incapacitated), out cold, not under chase control', r.phase === 'incapacitated' && r.life === 'out' && !r.ctl, r);
  for (let k = 0; k < 3; k++) { await ev(() => { const v = window.__vita, pl = v.player(); v.gunNoise(pl.x, pl.z, 1); }); await run(3); }
  r = await ev(([s]) => ({ n: window._shotsFrom(window._A.c.id, s), down: !!window._A.w.ko }), [since1]); check('more gunfire nearby: no shot comes from the unconscious officer', r.n === 0 && r.down, r);

  section('2. the officer comes to: recovery, not a return to the fight or the beat');
  await ev(() => { const v = window.__vita, { c } = window._A; const h = v.LF.health(c); if (h.state === 'out') h.out = .02; });
  for (let k = 0; k < 40; k++) { await run(1); if (await ev(() => !window._A.w.ko)) break; }
  const since2 = await ev(() => window._T.shots.length);
  r = await ev(() => { const v = window.__vita, { w, c } = window._A; return { up: !w.ko, ctl: w.ctl, phase: v.LF.dutyPhase(c), trail: c.duty && c.duty.trail, assess: c.duty && c.duty.assess, mem: (c.mem || []).map(m => m.what).slice(-4) }; });
  check('on their feet, free of any controller', r.up && !r.ctl, r);
  // paramedics may already have reached and treated them while they lay there; either way the sequence is the recovery one
  check('their phases follow the recovery sequence: incapacitated → assessed on waking → medical (never straight back to duty)', r.trail && r.trail[0] === 'incapacitated' && ['requesting assistance', 'awaiting medical'].includes(r.trail[1]) && !r.trail.includes('on duty') && ['requesting assistance', 'awaiting medical', 'receiving medical help', 'off duty injured'].includes(r.phase), r.trail);
  check('the assessment covers weapon, attacker, other officers and medical need', r.assess && ['weapon', 'attackerNear', 'officersNear', 'needMedical', 'attackerKnown'].every(k => k in r.assess), r.assess);
  const at0 = await ev(() => [window._A.w.px, window._A.w.pz]);
  for (let k = 0; k < 3; k++) { await ev(() => { const v = window.__vita, pl = v.player(); v.gunNoise(pl.x, pl.z, 1); }); await run(4); }
  r = await ev(([s, a]) => { const v = window.__vita, { w, c } = window._A; return { n: window._shotsFrom(c.id, s), shooter: v.shooters().some(q => q.w === w), moved: +Math.hypot(w.px - a[0], w.pz - a[1]).toFixed(1), goal: w.goal && { pose: w.goal.pose, enter: !!w.goal.enter }, inList: v.walkers.list.includes(w), phase: v.LF.dutyPhase(c) }; }, [since2, at0]);
  check('an officer hurt on duty does not re-arm or fire, even with shots around', r.n === 0 && !r.shooter, r);
  check('they stay near where they came to (waiting for help), not walking off on patrol', r.inList && r.moved < 8 && !(r.goal && r.goal.enter), r);

  section('3. the reported ghost: a chase backup shot down, treated, gets up — released, not frozen at the spot, not firing');
  r = await ev(() => { const v = window.__vita; const [a, bb] = window._officers(2); const A = window._place(a, 8, 2), B = window._place(bb, 11, 2);
    v.Sim.crime('Assault', 3, v.crimeCtx('the street', { cop: { w: A, why: 'assault', more: [B] } })); window._B = { A, B, c: bb };
    // who saw it is decided by perception (Sim.crime replaces ctx.cop with what the officers actually saw), so B may not have
    // seen it. B then comes in the way the game's own radio backup does: joinChase (test-script choice, reported).
    // A chase already under way (an officer who saw section 1's knockout) is joined instead of a new one started: then A may be a
    // backup too. The officer under test is whichever of the two is a backup; if neither is, B joins as backup.
    let ch = v.chase(), sub = ch && ch.backup.includes(B) ? B : ch && ch.backup.includes(A) ? A : null, via = sub ? 'saw it' : null;
    if (ch && !sub && v.joinChase(B)) { sub = B; via = 'joined as backup'; } ch = v.chase(); if (sub) { window._B.B = sub; window._B.c = sub.cit; }
    for (const o of [A, B]) if (ch && ch.w !== o && !ch.backup.includes(o)) v.joinChase(o); // the other one radios in too (same path)
    const inCh = w => !!ch && (ch.w === w || ch.backup.includes(w)); const pl = v.player(); v.gunNoise(pl.x, pl.z, 1);
    return { A: inCh(A), B: inCh(B), backup: !!sub && ch.backup.includes(sub), lead: ch && ch.w && ch.w.cit.id, via, shooting: v.shooters().filter(s => s.w === A || s.w === B).length }; });
  check('a chase with a lead and a backup officer, both armed', r.A && r.B && r.backup && r.lead != null && r.shooting === 2, r);
  await run(1);
  await ev(() => { const v = window.__vita, { B } = window._B; v.wound(B, { hit: true, zone: 'limb', dmg: 2.3 }); window._B.downAt = [B.g.position.x, B.g.position.z]; });
  await run(1);
  r = await ev(() => { const v = window.__vita, { B } = window._B, ch = v.chase(); return { ko: !!B.ko, ctl: B.ctl, inChase: !!(ch && (ch.w === B || ch.backup.includes(B))), shooter: v.shooters().some(s => s.w === B) }; });
  check('shot down: out of the chase and out of combat, control released', r.ko && !r.ctl && !r.inChase && !r.shooter, r);
  // patched up on scene (the EMS "treated and released" outcome)
  await ev(() => { const v = window.__vita, { B, c } = window._B, h = v.LF.health(c); h.bleed = null; h.wounds = [{ kind: 'blunt' }]; h.state = 'hurt'; c.duty = { state: 'injured', phase: 'off duty injured', busy: true, since: v.S.t, at: v.S.t }; });
  for (let k = 0; k < 30; k++) { await run(1); if (await ev(() => !window._B.B.ko)) break; }
  const since3 = await ev(() => window._T.shots.length);
  for (let k = 0; k < 3; k++) { await ev(() => { const v = window.__vita, pl = v.player(); v.gunNoise(pl.x, pl.z, 1); }); await run(4); }
  r = await ev(([s]) => { const v = window.__vita, { B, c } = window._B; return { up: !B.ko, ctl: B.ctl, n: window._shotsFrom(c.id, s), shooter: v.shooters().some(q => q.w === B), inList: v.walkers.list.includes(B), goal: B.goal && { enter: !!B.goal.enter } }; }, [since3]);
  check('back on their feet: not under any controller, never fires again from the knockdown spot', r.up && !r.ctl && r.n === 0 && !r.shooter, r);
  check('released and off duty injured: they leave the street (a door), they do not stand frozen', !r.inList || (r.goal && r.goal.enter), r);
  r = await ev(() => window.__vita.integrity()); check('no walker is left under a controller that does not hold it', r.orphans === 0 && r.ghostShots === 0, r);

  section('4. moving, disarming, despawning a shooter mid-fight');
  r = await ev(() => { const v = window.__vita, c = v.P.citizens.find(c => c.gang && c.age >= 18 && ['Hothead', 'Bruiser', 'Wildcard', 'Protector'].includes(c.profile) && !c.body && c.alive !== false && (!c.health || c.health.state === 'ok') && v.LF.sidearm(c));
    if (!c) return { none: true }; const w = window._place(c, -10, 4, false); window._G = { w, c }; const pl = v.player(); v.gunNoise(pl.x, pl.z, 1); return { id: c.id, shooting: v.shooters().some(s => s.w === w), gunItem: v.LF.sidearm(c) }; });
  if (r.none) check('a gang member who carries a gun exists', false); else {
    if (!r.shooting) { await ev(() => { const v = window.__vita; for (let k = 0; k < 12 && !v.shooters().some(s => s.w === window._G.w); k++) { const pl = v.player(); v.gunNoise(pl.x, pl.z, 1); } }); }
    r = await ev(() => { const v = window.__vita; return { shooting: v.shooters().some(s => s.w === window._G.w), item: v.LF.sidearm(window._G.c) }; });
    check('a gang member answers gunfire only with a gun they carry (an inventory item)', r.shooting && !!r.item, r);
    await run(2); const s4 = await ev(() => window._T.shots.length);
    await ev(() => { const { w } = window._G; w.px += 6; w.pz -= 3; w.off = null; }); await run(4);
    r = await ev(([s]) => window._T.shots.slice(s).filter(x => x.id === window._G.c.id), [s4]);
    check('moved mid-fight: every shot comes from the gun on their body at their new position', r.every(x => x.off != null && x.off <= 1.6), r.slice(0, 3));
    await ev(() => { const v = window.__vita, { c } = window._G; const inv = v.LF.inventoryOf(c); const i = inv.findIndex(x => x.kind === 'gun'); window._G.item = inv.splice(i, 1)[0]; });
    const s5 = await ev(() => window._T.shots.length); await run(3);
    r = await ev(([s]) => { const v = window.__vita, { w, c } = window._G; return { n: window._shotsFrom(c.id, s), shooter: v.shooters().some(q => q.w === w), gun: !!w.g.userData.gun }; }, [s5]);
    check('their gun taken away: they stand down at once, no shot, no gun in hand', r.n === 0 && !r.shooter && !r.gun, r);
    await ev(() => { const v = window.__vita, { c } = window._G; v.LF.inventoryOf(c).push(window._G.item); const pl = v.player(); for (let k = 0; k < 12 && !v.shooters().some(s => s.w === window._G.w); k++) v.gunNoise(pl.x, pl.z, 1); });
    await ev(() => { const v = window.__vita, { w } = window._G; const i = v.walkers.list.indexOf(w); if (i >= 0) v.walkers.remove(i); });
    const s6 = await ev(() => window._T.shots.length); await run(2);
    r = await ev(([s]) => { const v = window.__vita, { w, c } = window._G; return { n: window._shotsFrom(c.id, s), shooter: v.shooters().some(q => q.w === w), body: !!c.body }; }, [s6]);
    check('streamed out mid-fight: the shooter entry goes with them; nothing fires from where they were', r.n === 0 && !r.shooter && !r.body, r);
  }

  section('5. a civilian in the fight is shot down, and the downed body is unloaded and restored');
  r = await ev(() => { const v = window.__vita, c = v.P.citizens.find(c => c.gang && c.age >= 18 && ['Hothead', 'Bruiser', 'Wildcard', 'Protector'].includes(c.profile) && !c.body && c.alive !== false && (!c.health || c.health.state === 'ok') && v.LF.sidearm(c) && c.id !== (window._G && window._G.c.id));
    if (!c) return { none: true }; const w = window._place(c, -8, -6, false); window._H = { w, c }; const pl = v.player(); for (let k = 0; k < 12 && !v.shooters().some(s => s.w === w); k++) v.gunNoise(pl.x, pl.z, 1); return { shooting: v.shooters().some(s => s.w === w) }; });
  if (r.none) check('a second armed gang member exists', false); else {
    await run(1); await ev(() => { const v = window.__vita, { w } = window._H; v.wound(w, { hit: true, zone: 'limb', dmg: 2.3 }); window._H.at = [w.g.position.x, w.g.position.z]; });
    await run(2); const s7 = await ev(() => window._T.shots.length);
    for (let k = 0; k < 2; k++) { await ev(() => { const v = window.__vita, pl = v.player(); v.gunNoise(pl.x, pl.z, 1); }); await run(3); }
    r = await ev(([s]) => { const v = window.__vita, { w, c } = window._H; return { ko: !!w.ko, n: window._shotsFrom(c.id, s), shooter: v.shooters().some(q => q.w === w), item: v.LF.sidearm(c) }; }, [s7]);
    check('a gang shooter who goes down: no shots while down; their gun stays theirs (lootable), not in hand', r.ko && r.n === 0 && !r.shooter && !!r.item, r);
    // The player can only walk away on their feet. The player's own knockdown (updatePlayer) is stepped by simStep, i.e. by the
    // real frames and, since Phase 4.1B, by worldStep too; wait for them to put the player back up (bounded) and move them in the same tick (runs 4–5:
    // a teleport during a knockdown is undone by the knockdown physics; waiting in simulated time instead let paramedics arrive).
    const walkWhenUp = (dx, to) => p.waitForFunction(([dx, to]) => { const v = window.__vita, pl = v.player(); if (pl.ko) return false;
      if (to) { pl.x = to[0]; pl.z = to[1]; } else { window._H.pl = [pl.x, pl.z]; pl.x += dx; } return true; }, [dx, to], { timeout: 180000, polling: 'raf' }).then(() => true, () => false);
    let moved = await walkWhenUp(400, null); if (!moved) { check('player walks away: the downed body is unloaded, its place kept in the file', false, { why: 'the player was still knocked down after 180 s (walkWhenUp timed out)' }); } else { await run(3);
    r = await ev(() => { const v = window.__vita, { w, c } = window._H, pl = v.player(); return { gone: !v.walkers.list.includes(w), down: !!c.down, life: v.LF.health(c).state, away: +Math.hypot(pl.x - window._H.pl[0], pl.z - window._H.pl[1]).toFixed(0) }; });
    check('player walks away: the downed body is unloaded, its place kept in the file', moved && r.away > 300 && r.gone && r.down, { moved, ...r });
    const back = await ev(() => window._H.pl); await walkWhenUp(0, back); await run(3);
    r = await ev(() => { const v = window.__vita, { c } = window._H; const w = v.walkers.list.find(q => q.cit === c); return { back: !!w, ko: !!(w && w.ko), shooter: !!(w && v.shooters().some(q => q.w === w)), d: w ? +Math.hypot(w.g.position.x - window._H.at[0], w.g.position.z - window._H.at[1]).toFixed(1) : null }; });
    check('back in range: the body is restored where it lay, still down, not a combatant', r.back && r.ko && !r.shooter && r.d < 3, r); }
  }

  r = await ev(() => ({ minutes: +(window.__vita.S.t - window._T.t0).toFixed(1), hitsOnPlayer: window._T.hitsOnPlayer }));
  console.log('  game minutes elapsed since setup:', JSON.stringify(r));
  section('6. save and reload in the middle of it');
  r = await ev(() => { const v = window.__vita; const ok = v.Sim.save(); const d = JSON.parse(localStorage.getItem('vita_save_v2')); const c = d.cit.find(x => x.id === window._A.c.id); return { ok, duty: c && c.duty, health: c && c.health && c.health.state }; });
  check('saved: the hurt officer\'s duty phase and health are in the save', r.ok && r.duty && r.duty.state === 'injured' && !!r.duty.phase, r);
  const offId = await ev(() => window._A.c.id);
  await p.close(); const p2 = await boot.reopen(ctx, errs); await p2.click('#bCont'); await p2.waitForTimeout(4000); p = p2;
  await setup();
  r = await ev(([id]) => { const v = window.__vita, c = v.P.citizens[id]; return { duty: c.duty && c.duty.state, phase: v.LF.dutyPhase(c), shooters: v.shooters().length, fit: !!v.walkers.list.find(w => w.cit === c && v.combatOK(w)), mem: (c.mem || []).some(m => /assaulted on duty|never saw/.test(m.what)), file: (c.mem || []).map(m => m.what + (m.n > 1 ? ' ×' + m.n : '')) }; }, [offId]);
  check('after reload: the officer is still hurt on duty, remembers it, and no combat is restored', r.duty === 'injured' && r.shooters === 0 && !r.fit && r.mem, r);
  for (let k = 0; k < 2; k++) { await ev(() => { const v = window.__vita, pl = v.player(); v.gunNoise(pl.x, pl.z, 1); }); await run(3); }
  r = await ev(([id]) => ({ n: window._T.shots.filter(s => s.id === id).length }), [offId]); check('after reload, shots nearby: the hurt officer does not fire', r.n === 0, r);

  section('integrity over the whole run');
  r = await ev(() => ({ bad: window._T.bad, integ: window.__vita.integrity() }));
  check('every NPC shot in this session came from a present, conscious, fit owner with the gun on their body', r.bad.length === 0, r.bad.slice(0, 3));
  check('no shot was refused at the trigger in this session (the gates upstream held)', r.integ.ghostShots === 0, r.integ);
  check('no page errors', errs.length === 0, errs.slice(0, 3));
  console.log(`\n${pass} passed, ${fail} failed${fail ? ': ' + fails.join('; ') : ''}   [${((Date.now() - t0) / 1000).toFixed(0)}s]`);
  await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('TEST HARNESS ERROR', e); process.exit(2); });
