// Phase 4 police perception regression (VITA-BUG-0078) and the stranded patrol car (VITA-BUG-0073), in the real game.
// The player punches someone with the Q key (the game's own input path); officers react only to what perception gives them.
// Usage: node tests/phase4_police.cjs   (about 15–20 min at software-GL speed).
const boot = require('./boot.cjs');
const t0 = Date.now(); const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);
const checks = []; const check = (what, ok, detail = '') => { checks.push({ what, ok: !!ok, detail }); log((ok ? 'PASS ' : 'FAIL ') + what + (detail ? ' — ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : '')); };
(async () => {
  const { b, p, errs } = await boot(); log('booted');
  const ev = (f, a) => p.evaluate(f, a);
  await ev(() => { const v = window.__vita;
    // test-script choice (reported): the player's own injury is held at 0 so an officer's arrest or a fight cannot skip hours
    Object.defineProperty(v.S, 'injury', { configurable: true, enumerable: true, get: () => 0, set: () => {} });
    const crew0 = new Set(v.LF.units().filter(u => u.kind === 'police').map(u => u.crew[0])); // leave each patrol car's driver free for scene E
    window._officers = () => v.P.citizens.filter(c => c.job === 'officer' && !crew0.has(c.id) && !c.body && c.alive !== false && !c.inCar && (!c.health || c.health.state === 'ok') && !(c.duty && c.duty.busy) && !(window._usedO || []).includes(c.id));
    window._civ = () => v.P.citizens.find(c => !c.body && c.alive !== false && c.age > 20 && c.age < 60 && c.job !== 'officer' && !c.inCar && (!c.health || c.health.state === 'ok') && !c.gang && !['Hothead', 'Bruiser', 'Protector', 'Wildcard', 'Stoic'].includes(c.profile) && !(window._usedC || []).includes(c.id));
    // test-script choice (reported): victims are people who don't square up — a square-up opens the brawl minigame, which waits for
    // input and would swallow the next scene's punch (that is what failed B and C in the first run, not the officers)
    window._end = () => { for (let i = 0; i < 6 && v.chase(); i++) { const ch = v.chase(); if (ch.w) v.dropFromChase(ch.w); else { ch.t = 99; v.worldStep(.1); } } return !v.chase(); };
    // a clear line in some direction from the player (so the officer isn't standing inside a building)
    window._dirClear = (d) => { const pl = v.player(); for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, x = pl.x + Math.sin(a) * d, z = pl.z + Math.cos(a) * d; if (v.losClear(pl.x, pl.z, x, z) && !v.M.onRoad(x, z, 0)) return a; } for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; if (v.losClear(pl.x, pl.z, pl.x + Math.sin(a) * d, pl.z + Math.cos(a) * d)) return a; } return null; };
    // the scene: a civilian one step in front of the player, an officer d metres off, facing toward the player or away
    window._scene = (d, facing, night) => { window._end(); const S = v.S; const day = Math.floor(S.t / 1440); S.t = day * 1440 + (night ? 23.5 : 12.5) * 60;
      const pl = v.player(); const c = window._civ(); (window._usedC ||= []).push(c.id); const wa = pl.rot ?? 0; const vw = v.walkers.addAt(c, pl.x + Math.sin(wa) * .9, pl.z + Math.cos(wa) * .9); if (!vw) return { err: 'victim' }; vw.stop = 60; vw.face = { r: wa + Math.PI, t: 60 };
      const a = window._dirClear(d); if (a == null) return { err: 'no clear line' }; const o = window._officers()[0]; (window._usedO ||= []).push(o.id);
      const ow = v.walkers.addAt(o, pl.x + Math.sin(a) * d, pl.z + Math.cos(a) * d, { ...o.look, ...v.P.COP_LOOK }); if (!ow) return { err: 'officer' }; ow.cop = true;
      const toP = Math.atan2(pl.x - ow.g.position.x, pl.z - ow.g.position.z), r = facing ? toP : toP + Math.PI; ow.stop = 60; ow.face = { r, t: 60 }; ow.rot = r; ow.g.rotation.y = r; ow.pose = null;
      window._S = { vw, ow, o: o.id }; return { d: +Math.hypot(ow.g.position.x - pl.x, ow.g.position.z - pl.z).toFixed(1), los: v.losClear(pl.x, pl.z, ow.g.position.x, ow.g.position.z) }; };
    window._lead = () => { const ch = v.chase(); return ch ? { lead: ch.w ? ch.w.cit.id : null, backup: ch.backup.map(w => w.cit.id), car: !!ch.car, waitCar: !!ch.waitCar } : null; };
  });
  // test-script choice (reported): wait until the player is free to punch again. At ~1 fps on software GL the previous punch
  // animation can still be playing seconds later, and punch() ignores the key while it plays (that, not the officer, failed B before).
  const ready = async () => { for (let k = 0; k < 40; k++) { if (await ev(() => { const v = window.__vita, pl = v.player(); return !pl.ko && !v.P.busy(pl.g); })) return true; await p.waitForTimeout(500); } return false; };
  const punchUntil = async (n, pred) => { for (let i = 0; i < n; i++) { await ready(); await p.keyboard.press('q'); await p.waitForTimeout(2500); const r = await ev(pred); if (r) return { punches: i + 1, r }; } return { punches: n, r: null }; };

  // A. a walking officer 7 m away, facing the fight, daylight
  let sc = await ev(() => window._scene(7, true, false)); log('A scene', sc);
  let r = await punchUntil(3, () => { const L = window._lead(); return L && (L.lead === window._S.o || L.backup.includes(window._S.o)) ? L : null; });
  check('A. walking officer facing the assault (7 m, day) acts on it', !sc.err && r.r, { sc, ...r });
  // B. the regression case: the officer is 6 m away with their back turned. They hear it, turn, and see who it is.
  sc = await ev(() => window._scene(6, false, false)); log('B scene', sc);
  r = await punchUntil(1, () => { const L = window._lead(); return L && (L.lead === window._S.o || L.backup.includes(window._S.o)) ? L : null; });
  check('B. walking officer with their back turned, 6 m away, hears the fight and acts (first punch)', !sc.err && r.r, { sc, ...r });
  r = await ev(() => { const v = window.__vita; const I = v.LF.L().inc.filter(i => i.witnesses.some(w => w.id === window._S.o)).pop(); const w = I && I.witnesses.find(w => w.id === window._S.o); return w ? { saw: w.saw, perp: w.perp, turned: !!w.turned } : null; });
  check('B. their statement says they saw who did it (they turned to the noise)', r && r.saw && r.perp === 'player', r);
  // C. night, officer facing, 7 m (sight shrinks at night, but 7 m is close)
  sc = await ev(() => window._scene(7, true, true)); log('C scene', sc);
  r = await punchUntil(3, () => { const L = window._lead(); return L && (L.lead === window._S.o || L.backup.includes(window._S.o)) ? L : null; });
  check('C. at night, an officer 7 m away facing the fight acts on it', !sc.err && r.r, { sc, ...r });
  // D. not omniscient: an officer 45 m away, back turned, does not start a chase from where they stand
  sc = await ev(() => window._scene(45, false, false)); log('D scene', sc);
  r = await punchUntil(1, () => { const L = window._lead(); return L && (L.lead === window._S.o) ? L : null; });
  check('D. an officer 45 m away with their back turned does not know (no chase by them)', !sc.err && !r.r, { sc, ...r });

  // E. a patrol car: the driver sees an assault ahead of the car on the street
  await ev(() => window._end());
  r = await ev(() => { const v = window.__vita, pl = v.player(); let car = null;
    for (let i = 0; i < 300 && !car; i++) { v.traffic.update(.5, pl.x, pl.z, 2, [], () => false); car = v.traffic.list.find(c => c.police && c.x != null && c.seats && c.seats[0] != null); }
    if (!car) { const U = v.LF.units().filter(u => u.kind === 'police'); return { err: 'no patrol car in traffic', cars: v.traffic.list.length, police: v.traffic.list.filter(c => c.police).length, units: U.map(u => u.state + ':' + (v.P.citizens[u.crew[0]] && !!v.P.citizens[u.crew[0]].body)).join(' ') }; }
    // the player steps onto the pavement 8 m ahead of the car, a little to the side, and a civilian is next to them
    const fx = Math.sin(car.rot), fz = Math.cos(car.rot); car.halt = true; // stopped at a light: the driver is looking ahead
    const px = car.x + fx * 8 + fz * 3, pz = car.z + fz * 8 - fx * 3; pl.x = px; pl.z = pz; pl.g.position.set(px, pl.g.position.y, pz); pl.rot = Math.atan2(car.x - px, car.z - pz);
    const c = window._civ(); (window._usedC ||= []).push(c.id); const vw = v.walkers.addAt(c, px + Math.sin(pl.rot) * .9, pz + Math.cos(pl.rot) * .9); vw.stop = 60; vw.face = { r: pl.rot + Math.PI, t: 60 };
    window._car = car; window._drv = car.seats[0]; return { d: +Math.hypot(car.x - px, car.z - pz).toFixed(1), los: v.losClear(car.x, car.z, px, pz), drv: car.seats[0] }; });
  log('E scene', r);
  if (r.err) { check('E. patrol car driver who sees an assault stops and gets out', false, r); }
  else {
    await p.waitForTimeout(600);
    const e1 = await punchUntil(3, () => { const L = window._lead(); return L && L.car ? L : null; });
    check('E. patrol car driver who sees an assault ahead brakes, lights on (car chase start)', e1.r, e1);
    let out = null; for (let i = 0; i < 12 && !out; i++) { await ev(() => window.__vita.worldStep(.2, 5)); out = await ev(() => { const ch = window.__vita.chase(); return ch && ch.w && ch.w.cit.id === window._drv ? { lead: ch.w.cit.id, seat: window._car.seats[0] } : null; }); }
    check('E. the officer gets out of the stopped car and leads the chase; the driver seat is empty', out && out.seat == null, out);
    // F. VITA-BUG-0073: the officer from that car is knocked out; the chase ends; the car is not left stopped with lights forever
    if (out) {
      r = await ev(() => { const v = window.__vita, w = v.chase().w; window._kow = w; v.koOfficer(w); return { chase: !!v.chase(), halt: window._car.halt, lights: window._car.lights }; });
      check('F. officer knocked out: the chase ends, the car is still stopped (nobody drives it)', !r.chase && r.halt, r);
      // the player leaves (100 m off, out of sight); time passes
      await ev(() => { const v = window.__vita, pl = v.player(), car = window._car; const a = Math.atan2(pl.x - car.x, pl.z - car.z); pl.x = car.x + Math.sin(a) * 110; pl.z = car.z + Math.cos(a) * 110; pl.g.position.set(pl.x, pl.g.position.y, pl.z); });
      let got = null; for (let i = 0; i < 14 && !got; i++) { await ev(() => window.__vita.worldStep(.5, 10)); got = await ev(() => { const v = window.__vita, car = window._car; if (!v.traffic.list.includes(car)) return { streamed: true }; return car.seats[0] != null ? { seat: car.seats[0], halt: car.halt, lights: car.lights, same: car.seats[0] === window._drv } : null; }); }
      check('F. the patrol car is reclaimed (its officer, or a colleague out of sight), lights off, moving again — or streamed out', got && (got.streamed || (got.seat != null && !got.halt && !got.lights)), got);
      r = await ev(() => { const v = window.__vita; const c = v.P.citizens[window._drv]; return { mem: (c.mem || []).map(m => m.what).slice(-3), duty: c.duty && c.duty.state }; });
      log('F. downed officer after:', JSON.stringify(r));
    }
  }
  const pe = errs.filter(e => e.startsWith('PAGEERR')); check('no page errors', pe.length === 0, pe.slice(0, 3).join(' | '));
  const pass = checks.filter(c => c.ok).length; log(`RESULT ${pass}/${checks.length} PASS`); await b.close(); process.exit(pass === checks.length ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(2); });
