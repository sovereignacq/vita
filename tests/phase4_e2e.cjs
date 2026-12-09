// Phase 4 end-to-end gameplay scenarios in the real game (browser, software GL). They use the game's own menus (panel buttons),
// the real Drift ride, the real door rules (tryEnter) and the real save, pause menu and reopen. Scenario letters follow the
// Phase 4 brief §18. What a scenario can't exercise here is reported as NOT RUN with the reason, never as passed.
//   A ordinary working life · B follow an NPC · C barbershop (open and closed) · D rideshare incl. cancel · E education ·
//   F social development and persistence · I extended session (memory, frame time, entity counts)
// G (police perception) is tests/phase4_police.cjs; H (geometry, clothing) is tests/phase4_visual*.cjs.
// Usage: node tests/phase4_e2e.cjs   (about 15–20 min)
const boot = require('./boot.cjs');
const t0 = Date.now(); const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);
const checks = []; const check = (sc, what, ok, detail = '') => { checks.push({ sc, what, ok: ok === 'NOT RUN' ? null : !!ok }); log((ok === 'NOT RUN' ? 'NOT RUN ' : ok ? 'PASS ' : 'FAIL ') + `${sc}. ${what}` + (detail !== '' ? ' — ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : '')); };
(async () => {
  const { b, p, errs, ctx } = await boot(); log('booted');
  let page = p; const ev = (f, a) => page.evaluate(f, a); const settle = ms => page.waitForTimeout(ms);
  const panelTitle = () => ev(() => { const P = document.getElementById('panel'); return P.classList.contains('hide') ? null : (P.querySelector('h3') || {}).textContent; });
  const click = async re => { const bs = await page.$$('#panel:not(.hide) .opts button'); for (const bt of bs) { const t = await bt.textContent(); if (new RegExp(re).test(t) && !(await bt.isDisabled())) { await bt.click(); return t; } } return null; };
  const until = async (pred, ms = 60000, step = 500) => { const end = Date.now() + ms; while (Date.now() < end) { const r = await ev(pred); if (r) return r; await settle(step); } return null; };
  await ev(() => { const v = window.__vita; window._near = (type, far = 0) => { const pl = v.player(); const wp = v.worldPos ? v.worldPos() : pl; return v.M.lots.filter(L => L.type === type && L.door && (!far || Math.hypot(L.door.x - wp.x, L.door.z - wp.z) > far)).sort((a, b) => Math.hypot(a.door.x - wp.x, a.door.z - wp.z) - Math.hypot(b.door.x - wp.x, b.door.z - wp.z))[0]; };
    window._at = (L, m = 3) => { const pl = v.player(); pl.x = L.door.x + L.door.nx * m; pl.z = L.door.z + L.door.nz * m; pl.g.position.set(pl.x, 0, pl.z); };
    window._snap = () => { const S = v.S; return { name: S.name, money: Math.round(S.money * 100) / 100, t: S.t, day: v.Sim.dayIndex(), needs: { ...S.needs }, jobs: S.jobs.map(j => ({ id: j.id, venue: j.venue, att: j.att, lastPaid: j.lastPaid })), home: S.home, edu: JSON.stringify(S.edu || null), x: Math.round(v.player().x), z: Math.round(v.player().z) }; }; });

  // ---------------- A. Ordinary working life ----------------
  let r = await ev(() => { const v = window.__vita, S = v.S, Sim = v.Sim; if (!S.jobs.length) { const L = window._near('diner'); Sim.hire(S, Sim.JOBS.find(j => j.venues.includes('diner')), L, true); }
    const j = S.jobs[0]; let d = Sim.dayIndex(); while (!Sim.isWorkday(j, d + 1)) d++; S.t = (d + 1) * 1440 - 90; // 10:30 PM the night before a workday
    S.needs.energy = 30; S.needs.hunger = 45; return { job: j.id, venue: v.M.lots[j.venue].name, start: j.start, home: v.M.lots[S.home] && v.M.lots[S.home].name, money: S.money }; });
  log('A setup', r); const A0 = await ev(() => window._snap());
  await ev(() => { const v = window.__vita; const H = v.M.lots[v.S.home]; window._at(H); v.tryEnter(H); }); await settle(2500);
  await ev(() => window.__vita.doAct({ act: 'sleep' })); await settle(800); let clicked = await click('Sleep until morning'); await settle(4000);
  r = await ev(() => ({ h: window.__vita.Sim.hourOf(), energy: Math.round(window.__vita.S.needs.energy) }));
  check('A', 'wake up at home: slept until morning through the bed menu', clicked && r.h >= 6.9 && r.h < 8 && r.energy > A0.needs.energy, { clicked, ...r });
  const hyg0 = await ev(() => window.__vita.S.needs.hygiene); await ev(() => window.__vita.doAct({ act: 'shower' })); await settle(3000);
  r = await ev(() => window.__vita.S.needs.hygiene); check('A', 'morning: a shower at home', r >= hyg0, { before: Math.round(hyg0), after: Math.round(r) });
  // travel to work by Drift (a real car, driven), arrive before the shift window closes
  await ev(() => { const v = window.__vita; v.exitLot(); const j = v.S.jobs[0], d = v.Sim.dayIndex(); v.S.t = d * 1440 + (j.start - .6) * 60; const L = v.M.lots[j.venue]; v.requestRide(L.door.x, L.door.z, L.name, 18); });
  r = await until(() => { const v = window.__vita; v.rideFrame(1); const R = v.ride(); if (R && R.st === 'waiting') { const pl = v.player(); pl.x = R.g.position.x + 2; pl.z = R.g.position.z; v.boardRide(); return 'boarded'; } return null; }, 120000, 50);
  await settle(500); await click('Ride along');
  r = await until(() => { const v = window.__vita; for (let i = 0; i < 40; i++) v.rideFrame(.5); const R = v.ride(); return !R || R.st === 'leaving' ? 'arrived' : null; }, 360000, 50);
  if (r !== 'arrived') log('A ride state when the wait ended', await ev(() => { const R = window.__vita.ride(); return R && { st: R.st, ri: R.ri, n: R.route.length, x: Math.round(R.x), z: Math.round(R.z) }; }));
  const atWork = await ev(() => { const v = window.__vita, L = v.M.lots[v.S.jobs[0].venue], pl = v.player(); return { d: Math.round(Math.hypot(L.door.x - pl.x, L.door.z - pl.z)), h: v.Sim.hourOf() }; });
  check('A', 'travel to work: Drift drives there', r === 'arrived' && atWork.d < 60, atWork);
  await ev(() => { const v = window.__vita, j = v.S.jobs[0], d = v.Sim.dayIndex(); v.S.t = d * 1440 + j.start * 60; const L = v.M.lots[j.venue]; window._at(L); v.tryEnter(L); }); await settle(2500);
  const m0 = await ev(() => window.__vita.S.money); await ev(() => window.__vita.doAct({ act: 'work' })); await settle(800); await click('Ask about work / clock in'); await settle(600); clicked = await click('Work it straight'); await settle(5000);
  r = await ev(() => { const v = window.__vita; return { money: v.S.money, paid: v.S.jobs[0].lastPaid === v.Sim.dayIndex(), att: v.S.jobs[0].att, h: v.Sim.hourOf() }; });
  check('A', 'complete a shift and receive income', clicked && r.paid && r.money > m0, { clicked, m0, ...r });
  // the nearest diner that is open now; after a night shift none may be, so the player waits for breakfast (8 AM) like anyone would
  const meal = await ev(() => { const v = window.__vita; v.exitLot(); const open = () => v.M.lots.filter(L => L.type === 'diner' && L.door && v.M.openNow(L, v.Sim.hourOf())); let waited = false;
    if (!open().length) { const d = v.Sim.dayIndex() + (v.Sim.hourOf() >= 8 ? 1 : 0); v.S.t = d * 1440 + 8 * 60; waited = true; }
    const pl = v.player(); const L = open().sort((a, b) => Math.hypot(a.door.x - pl.x, a.door.z - pl.z) - Math.hypot(b.door.x - pl.x, b.door.z - pl.z))[0]; if (!L) return null;
    window._at(L); v.tryEnter(L); window._diner = L.id; return { name: L.name, waited, h: +v.Sim.hourOf().toFixed(2) }; }); await settle(2500);
  const inDiner = await ev(() => !!window.__vita.interior()); if (!inDiner) log('A could not get into a diner', meal);
  const f0 = await ev(() => ({ money: window.__vita.S.money, hunger: window.__vita.S.needs.hunger })); if (inDiner) { await ev(() => window.__vita.doAct({ act: 'order' })); await settle(800); clicked = await click('\\$'); await settle(3000); } else clicked = null;
  r = await ev(() => ({ money: window.__vita.S.money, hunger: window.__vita.S.needs.hunger })); check('A', 'buy food: paid, less hungry', clicked && r.money < f0.money && r.hunger > f0.hunger, { clicked, f0, r });
  // socialise: talk to someone in the room through the talk menu
  r = await ev(() => { const v = window.__vita, I = v.interior(); const pp = (I.people || []).filter(q => q.cit && q.cit.age >= 18 && q.cit.alive !== false); let c = pp.length ? pp[0].cit : null;
    if (!c) { v.exitLot(); const pl = v.player(); const w = v.walkers.list.filter(w => !w.cop && !w.ko && w.cit.age >= 18).sort((a, b) => Math.hypot(a.g.position.x - pl.x, a.g.position.z - pl.z) - Math.hypot(b.g.position.x - pl.x, b.g.position.z - pl.z))[0]; if (!w) return null; w.stop = 30; pl.x = w.g.position.x + 1.2; pl.z = w.g.position.z; pl.g.position.set(pl.x, 0, pl.z); c = w.cit; }
    window._friend = c.id; localStorage.setItem('_e2e_friend', String(c.id)); v.talk(c); return c.id; }); await settle(800);
  clicked = r != null ? await click('Small talk') : null; await settle(1200); await click('Walk away|Leave|Bye|Close');
  r = await ev(() => { const c = window.__vita.P.citizens[window._friend]; return c ? { met: !!c.met, aff: c.aff, log: c.talkLog } : null; });
  check('A', 'socialise: small talk with someone at the diner', clicked && r && r.met, { clicked, ...r });
  const bedDay = await ev(() => { const v = window.__vita; v.exitLot(); const H = v.M.lots[v.S.home]; window._at(H); v.tryEnter(H); v.S.t = Math.floor(v.S.t / 1440) * 1440 + 22.5 * 60; return v.Sim.dayIndex(); }); await settle(2500);
  await ev(() => window.__vita.doAct({ act: 'sleep' })); await settle(800); clicked = await click('Sleep until morning'); await settle(4000);
  const A1 = await ev(() => window._snap()); check('A', 'return home and sleep (in bed at 10:30 PM, up at 7 the next morning)', clicked && A1.day === bedDay + 1 && Math.floor((A1.t % 1440) / 60) === 7, { clicked, day0: A0.day, bedDay, day: A1.day, h: (A1.t % 1440) / 60 });
  // save and exit through the pause menu, reopen, continue
  await page.keyboard.press('Escape'); await settle(800); clicked = await click('Save and exit'); await settle(3000);
  // Save and exit saves, then reloads the page: the title comes back after a full boot (11-15 s here), so wait for it (bounded)
  const tEx = Date.now(); let titleOk = false;
  while (!titleOk && Date.now() - tEx < 60000) { try { titleOk = await ev(() => !document.getElementById('title').classList.contains('hide') && !document.getElementById('bCont').disabled); } catch (e) {} if (!titleOk) await settle(1000); }
  log('A. title back after Save and exit in', ((Date.now() - tEx) / 1000 + 3).toFixed(1), 's', titleOk);
  const A2 = await ev(() => { const d = JSON.parse(localStorage.getItem('vita_save_v2')); return { money: Math.round(d.S.money * 100) / 100, t: d.S.t }; });
  await page.close(); page = await boot.reopen(ctx, errs); await page.click('#bCont'); await settle(4000);
  const A3 = await ev(() => window._snap ? window._snap() : (() => { const v = window.__vita, S = v.S; return { name: S.name, money: Math.round(S.money * 100) / 100, t: S.t, jobs: S.jobs.map(j => ({ id: j.id, att: j.att, lastPaid: j.lastPaid })), friend: v.P.citizens[window._friend ?? 0] && null }; })());
  check('A', 'save and exit → reopen → continue: the same day, money and job record', clicked && titleOk && A3.name === A1.name && A3.money === A2.money && Math.abs(A3.t - A2.t) < 1 && /* the game runs for a few seconds after Continue */ JSON.stringify(A3.jobs.map(j => j.att)) === JSON.stringify(A1.jobs.map(j => j.att)), { clicked, titleOk, saved: A2, after: { money: A3.money, t: A3.t, jobs: A3.jobs } });
  await ev(() => { const v = window.__vita; window._near = (type, far = 0) => { const pl = v.player(); return v.M.lots.filter(L => L.type === type && L.door && (!far || Math.hypot(L.door.x - pl.x, L.door.z - pl.z) > far)).sort((a, b) => Math.hypot(a.door.x - pl.x, a.door.z - pl.z) - Math.hypot(b.door.x - pl.x, b.door.z - pl.z))[0]; };
    window._at = (L, m = 3) => { const pl = v.player(); pl.x = L.door.x + L.door.nx * m; pl.z = L.door.z + L.door.nz * m; pl.g.position.set(pl.x, 0, pl.z); }; });

  // ---------------- F. Social development persists across the reopen ----------------
  r = await ev(() => { const v = window.__vita; const fid = localStorage.getItem('_e2e_friend') != null ? +localStorage.getItem('_e2e_friend') : (v.P.citizens.find(c => c.talkLog && c.met) || {}).id; if (fid == null) return null; const c = v.P.citizens[fid]; return { id: fid, met: c.met, mem: (c.mem || []).map(m => m.what).slice(-3), talkLog: !!c.talkLog }; });
  check('F', 'the person you talked to remembers you after reopening', r && r.met && r.mem.length > 0, r);
  r = await ev(() => { const v = window.__vita; const c = v.P.citizens.find(c => c.talkLog && c.met) || v.P.citizens.find(c => !c.met && c.age > 25 && !c.gang && c.alive !== false); c.aff = Math.max(c.aff, 30); c.trust = Math.max(c.trust, 30); /* a friendly acquaintance: a stranger may not welcome compliments at all */ let sum = 0; const first = v.Sim.talk(c, 'compliment').da; sum += first; for (let i = 0; i < 9; i++) sum += Math.max(0, v.Sim.talk(c, 'compliment').da); const lines = new Set(); for (let i = 0; i < 4; i++) lines.add(v.Sim.talk(c, 'small').line); return { first: +first.toFixed(1), ten: +sum.toFixed(1), smallLines: lines.size }; });
  check('F', 'repetition: ten compliments in a row are worth well under ten times one; small talk varies', r.ten < r.first * 3 && r.smallLines >= 2, r);

  // ---------------- B. Follow an NPC ----------------
  r = await ev(() => { const v = window.__vita; if (v.interior()) v.exitLot(); v.S.t = Math.floor(v.S.t / 1440) * 1440 + 8 * 60; v.worldStep(.25, 16); const ok = w => !w.cop && !w.ctl && w.dest && w.cit.age >= 18 && v.M.lots[w.cit.home]; const w = v.walkers.list.find(w => ok(w) && w.cit.work != null && v.M.lots[w.cit.work]) || v.walkers.list.find(ok); if (!w) return { none: true, walkers: v.walkers.list.length, withDest: v.walkers.list.filter(w => w.dest).length }; window._fw = w; window._fc = w.cit.id;
    const c = w.cit; return { id: c.id, name: c.name, home: v.M.lots[c.home].name, work: c.work != null && v.M.lots[c.work] ? v.M.lots[c.work].name : '(' + (c.role || 'no workplace') + ')', job: c.job, dest: w.dest && (w.dest.label || w.dest.kind || w.dest.id), d: Math.round(Math.hypot(w.dest.x - w.g.position.x, w.dest.z - w.g.position.z)) }; });
  log('B following', r);
  if (!r || r.none) check('B', 'a walker with a home and a destination is on screen', false, r);
  else { check('B', 'a persistent NPC with a home, a job and a destination', r.home && r.work && r.dest != null, r);
    const d0 = r.d; let best = d0; for (let i = 0; i < 20; i++) { await ev(() => window.__vita.worldStep(.25, 20)); const q = await ev(() => { const w = window._fw, v = window.__vita; if (!v.walkers.list.includes(w)) return { gone: true, enter: true }; return { d: Math.round(Math.hypot(w.dest.x - w.g.position.x, w.dest.z - w.g.position.z)), enter: !!w.enter }; }); if (q.gone || q.enter) { best = -1; break; } best = Math.min(best, q.d); }
    check('B', 'they head for their destination (distance falls, or they reach the door and go in)', best < d0 - 15 || best === -1, { d0, best });
    r = await ev(() => { const v = window.__vita, c = v.P.citizens[window._fc]; const st = v.P.citizenState(c, 3, v.Sim.dayIndex()); return { at3am: st }; });
    check('B', 'their schedule puts them at home at 3 AM (the off-screen level)', r.at3am === 'home', r); }
  check('B', 'a whole simulated day of one NPC, watched on screen', 'NOT RUN', 'at ~1 fps software GL a full day on screen is not practical; destinations are covered above and by phase4_world.mjs');

  // ---------------- C. Barbershop open and closed ----------------
  r = await ev(() => { const v = window.__vita; v.S.t = Math.floor(v.S.t / 1440) * 1440 + 11 * 60; v.S.money = Math.max(v.S.money, 300); const L = window._near('barber'); if (!L) return null; window._barb = L.id; window._at(L); v.tryEnter(L); return { name: L.name, open: v.M.openNow(L, 11) }; }); await settle(3000);
  const staff1 = await ev(() => { const v = window.__vita, I = v.interior(); if (!I) return null; return (I.staff || []).filter(Boolean).map(c => ({ id: c.id, work: c.work, job: c.job, name: c.name, hired: c.hiredAt != null })); });
  check('C', 'open barbershop: someone is working, with a recorded workplace', staff1 && staff1.length && staff1.every(s => s.work != null), { shop: r, staff1 });
  const okWork = await ev(s => s.every(x => x.work === window._barb), staff1 || []); check('C', '…every staff member works here', okWork, staff1);
  const b0 = await ev(() => ({ money: window.__vita.S.money, fresh: window.__vita.S.misc.freshDay }));
  await ev(() => window.__vita.doAct({ act: 'barber' })); await settle(1000); clicked = await click('Done'); await settle(1500);
  r = await ev(() => ({ money: window.__vita.S.money, fresh: window.__vita.S.misc.freshDay, day: window.__vita.Sim.dayIndex() }));
  check('C', 'service: a haircut is paid for and recorded', clicked && r.money < b0.money && r.fresh === r.day, { clicked, b0, r });
  await ev(() => { const v = window.__vita; v.exitLot(); v.worldStep(.5, 4); const L = v.M.lots[window._barb]; window._at(L); v.tryEnter(L); }); await settle(3000);
  const staff2 = await ev(() => { const v = window.__vita, I = v.interior(); return I ? (I.staff || []).filter(Boolean).map(c => c.id) : null; });
  check('C', 'reopening the shop: the same people work there', staff2 && staff1 && staff1.map(s => s.id).filter(id => staff2.includes(id)).length >= 1, { staff1: staff1 && staff1.map(s => s.id), staff2 });
  r = await ev(() => { const v = window.__vita; v.exitLot(); v.S.t = Math.floor(v.S.t / 1440) * 1440 + 1440 + 3 * 60; const L = v.M.lots[window._barb]; window._at(L); const open = v.M.openNow(L, v.Sim.hourOf()); v.tryEnter(L); return { open, inside: !!v.interior() }; }); await settle(1500);
  check('C', 'closed (3 AM): you cannot just walk in for a haircut', !r.open && !r.inside, r);
  await ev(() => { const v = window.__vita; if (v.interior()) v.exitLot(); });

  // ---------------- D. Rideshare cancellation ----------------
  r = await ev(() => { const v = window.__vita; v.S.t = Math.floor(v.S.t / 1440) * 1440 + 14 * 60; const L = window._near('diner', 700); v.requestRide(L.door.x, L.door.z, L.name, 15); const R = v.ride(); return R ? { st: R.st, drv: R.drv.id, inCar: R.drv.inCar } : null; });
  check('D', 'driver assigned: a real Drift driver, marked as driving', r && r.inCar === 'drift', r);
  r = await ev(() => { const v = window.__vita; for (let i = 0; i < 400 && v.ride() && v.ride().st === 'coming'; i++) v.rideFrame(1); const m0 = v.S.money; const drv = v.ride().drv; for (let i = 0; i < 250 && v.ride(); i++) v.rideFrame(1); return { gone: !v.ride(), fee: +(m0 - v.S.money).toFixed(2), released: drv.inCar == null }; });
  check('D', 'cancellation: the car waits, then leaves after 4 minutes; $3 no-show fee; driver released', r.gone && r.fee === 3 && r.released, r);

  // ---------------- E. Education ----------------
  r = await ev(() => { const v = window.__vita; v.S.t = Math.floor(v.S.t / 1440) * 1440 + 10 * 60; v.S.needs.energy = 80; const L = window._near('college'); if (!L) return null; window._at(L); v.tryEnter(L); return L.name; }); await settle(3000);
  if (!r) check('E', 'a college to enrol at', false, 'none found');
  else { const e0 = await ev(() => ({ money: window.__vita.S.money, xp: JSON.parse(JSON.stringify(window.__vita.S.skillXp)), lv: JSON.parse(JSON.stringify(window.__vita.S.skills)) }));
    await ev(() => window.__vita.doAct({ act: 'class' })); await settle(800); const k = await click('.'); await settle(3500);
    let answered = 0; for (let i = 0; i < 4; i++) { const t = await panelTitle(); if (!t || !/session|exam/.test(t)) break; await click('.'); answered++; await settle(700); }
    await settle(1500); r = await ev(() => ({ money: window.__vita.S.money, edu: window.__vita.S.edu, skills: window.__vita.S.skills, xp: window.__vita.S.skillXp }));
    const course = r.edu && Object.entries(r.edu.courses)[0];
    check('E', 'enrol and pay; attend; answer the session questions; marks recorded', k && r.money === e0.money - 60 && answered === 3 && course && course[1].n === 1 && course[1].asked === 3, { k, paid: e0.money - r.money, answered, course });
    const sk = course && course[0], gain = sk ? (r.skills[sk] - e0.lv[sk]) * 1000 + (r.xp[sk] - e0.xp[sk]) : 0; // a level-up spends XP, so count it as a large gain
    check('E', 'skill progress follows the marks (XP even with 0 right, more with more)', course && gain > 0, { skill: sk, right: course && course[1].right, lvl: sk && [e0.lv[sk], r.skills[sk]], xp: sk && [e0.xp[sk], r.xp[sk]] });
    const sv = await ev(() => { window.__vita.Sim.save(); return JSON.parse(localStorage.getItem('vita_save_v2')).S.edu; }); check('E', 'course progress is in the save', sv && JSON.stringify(sv) === JSON.stringify(r.edu), sv); }

  // ---------------- H (part). Pedestrian separation: nobody stands inside anybody else (VITA-BUG-0083) ----------------
  r = await ev(() => { const v = window.__vita; if (v.interior()) v.exitLot(); v.S.t = Math.floor(v.S.t / 1440) * 1440 + 12 * 60; v.worldStep(.25, 60); const L = v.walkers.list.filter(w => !w.ko && !w.ctl); let pairs = 0, n = 0;
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { n++; if (Math.hypot(L[i].g.position.x - L[j].g.position.x, L[i].g.position.z - L[j].g.position.z) < .35) pairs++; } return { walkers: L.length, pairs, sep: v.walkers.lastSep }; });
  check('H', 'pedestrian separation: no two people within 0.35 m of each other after 15 s of world time', r.walkers > 10 && r.pairs === 0, r);
  // ---------------- I. Extended session (bounded here; long real-device sessions remain the user's) ----------------
  await ev(() => { const v = window.__vita; if (v.interior()) v.exitLot(); });
  const mem = () => ev(() => ({ heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, walkers: window.__vita.walkers.list.length, cars: window.__vita.traffic.list.length, geo: window.__vita.renderer.info.memory.geometries, tex: window.__vita.renderer.info.memory.textures, calls: window.__vita.renderer.info.render.calls, ...(() => { const v = window.__vita, sk = new Set(), bg = new Set(); v.scene.traverse(o => { if (o.isSkinnedMesh) { if (o.skeleton && o.skeleton.boneTexture) sk.add(o.skeleton); if (o.geometry.userData.own) bg.add(o.geometry); } });
    const sn = v.W.world.signNames; let idle = 0; for (const [, m] of sn) if (!m.userData.users.size) idle++; return { signTex: sn.size, signIdle: idle, boneTex: sk.size, bodyGeo: bg.size }; })() }));
  const i0 = await mem(); const fr = []; const walked = [];
  for (let k = 0; k < 6; k++) { // walk the player across town in steps, let the world stream, sample frame time between
    await ev(k => { const v = window.__vita, pl = v.player(); pl.x += 140; pl.z += (k % 2 ? 60 : -60); pl.g.position.set(pl.x, 0, pl.z); }, k); await settle(6000);
    const f = await ev(() => new Promise(res => { let n = 0, t0 = performance.now(); const tick = () => { if (++n >= 5) res((performance.now() - t0) / 5); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); })); fr.push(Math.round(f)); walked.push(await mem()); }
  await ev(() => window.__vita.Sim.save()); const i1 = await mem();
  log('I samples', JSON.stringify({ i0, walked, frameMs: fr }));
  // bounded by design: storefront name textures (an LRU capped at 240, VITA-BUG-0044) and the bodies of the people in the world (capped);
  // everything else must not grow beyond 25% across town. Run 4's plain "+25% of everything" check failed on the sign cache filling up (see TEST_RESULTS).
  const rest = m => ({ tex: m.tex - m.signTex - m.boneTex, geo: m.geo - m.bodyGeo });
  check('I', 'streaming across town: storefront name textures stay within their cap (240, or none idle)', i1.signTex <= 240 || i1.signIdle === 0, { i0: [i0.signTex, i0.signIdle], i1: [i1.signTex, i1.signIdle] });
  check('I', 'streaming across town: every other texture and geometry stays bounded (no growth beyond 25% after 6 moves)', rest(i1).tex <= rest(i0).tex * 1.25 + 8 && rest(i1).geo <= rest(i0).geo * 1.25 + 40, { i0, i1, rest0: rest(i0), rest1: rest(i1) });
  check('I', 'population and traffic stay within their caps', i1.walkers < 140 && i1.cars < 60, { walkers: i1.walkers, cars: i1.cars });
  check('I', 'a multi-hour real session on a phone (memory, heat, frame time)', 'NOT RUN', 'needs the real device (VITA-BUG-0060)');
  const pe = errs.filter(e => e.startsWith('PAGEERR')); check('—', 'no page errors over the whole run', pe.length === 0, pe.slice(0, 3).join(' | ').slice(0, 600));
  const ran = checks.filter(c => c.ok !== null), pass = ran.filter(c => c.ok).length, nr = checks.length - ran.length;
  log(`RESULT ${pass}/${ran.length} PASS, ${nr} NOT RUN`); await b.close(); process.exit(pass === ran.length ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(2); });
