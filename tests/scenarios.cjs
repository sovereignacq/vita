// Cross-system scenarios (audit brief §15, A–E), run through the real game in headless Chromium.
// Each scenario drives the game's own functions (wound, punch, koOfficer, breakIn, carjack, lootPanel…) and steps the
// world with __vita.worldStep — the same updates the frame loop runs, without drawing — then checks the shared state.
// Run: node tests/scenarios.cjs   (takes several minutes on software GL)
const boot = require('./boot.cjs');
// Panel buttons are clicked through the DOM (the game's own handlers): on software GL one slow frame can stall
// Playwright's synthetic mouse pipeline for 30 s+, a harness artefact rather than a game hang.
let pass = 0, fail = 0; const fails = [];
const check = (name, ok, info) => { if (ok) pass++; else { fail++; fails.push(name); } console.log(`  ${ok ? 'PASS' : 'FAIL'} ${name}${info !== undefined ? '  (' + (typeof info === 'string' ? info : JSON.stringify(info)) + ')' : ''}`); };
const section = s => console.log(`\n# ${s}`);

(async () => {
  const t0 = Date.now(); const { b, p, errs } = await boot();
  const ev = (fn, arg) => p.evaluate(fn, arg);
  // a quiet test bench: daytime, normal speed, the player on a street with people around
  await ev(() => { const v = window.__vita; v.setSpeed(1); v.S.t = Math.floor(v.S.t / 1440) * 1440 + 13 * 60; v.S.needs && Object.keys(v.S.needs).forEach(k => v.S.needs[k] = 90); v.S.stats.Condition = 9; });
  const step = (sec, dt = .2) => ev(([sec, dt]) => window.__vita.worldStep(dt, Math.round(sec / dt)), [sec, dt]);
  // put n people around a point, facing it, so there are real witnesses
  const crowd = (x, z, n = 8, r = 14) => ev(([x, z, n, r]) => { const v = window.__vita, W = v.walkers; let k = 0;
    for (const c of v.P.citizens) { if (k >= n) break; if (c.body || c.alive === false || c.age < 18 || c.job === 'officer' || c.inCar || (c.health && c.health.state !== 'ok')) continue; const a = k / n * 6.28, w = W.addAt(c, x + Math.sin(a) * r, z + Math.cos(a) * r); if (w) { w.stop = 30; w.face = { r: Math.atan2(-Math.sin(a), -Math.cos(a)), t: 30 }; k++; } } return k; }, [x, z, n, r]);

  section('A — public shooting: victim stays, witnesses react, a call is made, EMS and police come from their stations');
  let A = await ev(() => { const v = window.__vita, pl = v.player(); const W = v.walkers;
    const c = v.P.citizens.find(c => !c.body && c.alive !== false && c.age > 20 && c.age < 50 && c.job !== 'officer' && c.job !== 'paramedic' && !c.inCar && (!c.health || c.health.state === 'ok'));
    const w = W.addAt(c, pl.x + 4, pl.z + 4); window._A = { w, c }; return { id: c.id, x: w.px, z: w.pz }; });
  check('crowd placed', (await crowd(A.x, A.z, 9, 12)) >= 6);
  await ev(() => { const { w } = window._A; window.__vita.wound(w, { hit: true, zone: 'limb', dmg: 2.3 }); /* a leg wound: down and bleeding, survivable, so the whole EMS chain runs */ });
  await step(2);
  A = await ev(() => { const v = window.__vita, { w, c } = window._A, h = v.LF.health(c); const I = v.LF.L().inc.filter(i => i.victims.includes(c.id)).pop();
    return { st: h.state, bleed: h.bleed, present: v.walkers.list.includes(w), ko: !!w.ko, inc: I && { id: I.id, type: I.type, wit: I.witnesses.length, saw: I.witnesses.filter(q => q.saw).length, status: I.status, caseId: I.caseId } }; });
  check('victim is down and bleeding, not deleted', ['down', 'critical'].includes(A.st) && A.bleed > 0, A.st);
  check('the body is still in the world, on the ground', A.present && A.ko);
  check('an incident was recorded with witnesses who perceived it', A.inc && A.inc.wit >= 3, A.inc);
  check('incident linked to a police case', A.inc && A.inc.caseId != null);
  await step(40);
  A = await ev(() => { const v = window.__vita, { c } = window._A; const I = v.LF.L().inc.filter(i => i.victims.includes(c.id)).pop(); const U = v.LF.units();
    const ems = I.ems.map(e => U.find(u => u.id === e.unit)), pol = I.police.map(id => U.find(u => u.id === id)); const pl = v.player();
    const st = u => { const L = v.M.lots[u.home]; return Math.round(Math.hypot(u.route[0][0] - L.door.x, u.route[0][1] - L.door.z)); };
    return { reports: I.reports.length, status: I.status, ems: ems.map(u => ({ id: u.id, state: u.state, fromHome: st(u), d: Math.round(Math.hypot(u.route[0][0] - pl.x, u.route[0][1] - pl.z)) })), pol: pol.map(u => ({ id: u.id, from: u.from, state: u.state, fromHome: st(u), d: Math.round(Math.hypot(u.route[0][0] - pl.x, u.route[0][1] - pl.z)) })) }; });
  check('someone called it in (a report exists)', A.reports >= 1, A.reports);
  check('an ambulance was dispatched from its hospital, not beside the player', A.ems.length >= 1 && A.ems[0].fromHome < 120 && A.ems[0].d > 120, A.ems);
  check('a police unit was dispatched from where it really was (its precinct or its patrol), not beside the player', A.pol.length >= 1 && (A.pol[0].from === 'patrol' || A.pol[0].fromHome < 120), A.pol);
  // let the responders drive in (simulated far, then drawn and driven near the player)
  let seen = { drawn: false, crewOut: false, stoppedWhileOut: true, kneel: false, uniform: false };
  for (let k = 0; k < 90; k++) { await step(6, .25);
    const r = await ev(() => { const v = window.__vita, { c } = window._A; const I = v.LF.L().inc.filter(i => i.victims.includes(c.id)).pop(); const U = v.LF.units(); const e = I.ems[0] && U.find(u => u.id === I.ems[0].unit); const vis = e && v.unitVis.get(e.id);
      return { st: v.LF.health(c).state, est: e && e.state, drawn: !!vis, crew: vis ? vis.crew.length : 0, vv: vis ? vis.v : null, kneel: vis ? vis.crew.some(w => w.goal && w.goal.pose === 'kneel') : false, uni: vis ? vis.crew.some(w => w.g.userData && w.cit.job === 'paramedic') : false, polSt: I.police.map(id => U.find(u => u.id === id).state), stmts: I.statements }; });
    if (r.drawn) seen.drawn = true; if (r.crew) { seen.crewOut = true; if (r.vv > .01) seen.stoppedWhileOut = false; } if (r.kneel) seen.kneel = true; if (r.uni) seen.uniform = true; seen.last = r;
    if (['transport', 'hospital', 'dead'].includes(r.st) && r.polSt.every(s => s !== 'enroute')) break; }
  check('the ambulance was drawn and driven in near the player', seen.drawn, seen.last);
  check('the crew got out of a stopped vehicle', seen.crewOut && seen.stoppedWhileOut);
  check('paramedics knelt at the patient', seen.kneel);
  check('the patient was treated and transported (or died in care — a real outcome)', ['transport', 'hospital', 'dead'].includes(seen.last.st), seen.last.st);
  await step(120, .5);
  A = await ev(() => { const v = window.__vita, { c } = window._A; const I = v.LF.L().inc.filter(i => i.victims.includes(c.id)).pop(); return { st: v.LF.health(c).state, ev: I.evidence, stmts: I.statements, mem: (c.mem || []).map(m => m.what), body: !!c.body }; });
  check('police took statements; evidence is on the incident', A.stmts != null && A.ev.length >= 1, A);
  check('the victim\'s own file records what happened', A.mem.length >= 1, A.mem);
  check('in hospital the body is gone from the street (with the record intact)', A.st !== 'hospital' || !A.body, A.st);

  section('B — police officer knocked out: car stays secured, officer remembers, no reset to patrol');
  let B = await ev(() => { const v = window.__vita, pl = v.player(); // a patrol car pulls up for something its officer saw
    v.traffic.update(.1, pl.x, pl.z, 1, [], () => true); let car = v.traffic.list.find(c => c.police && c.x != null && c.seats && c.seats[0] != null);
    if (!car) { for (let i = 0; i < 40 && !car; i++) { v.traffic.update(.5, pl.x, pl.z, 2, [], () => false); car = v.traffic.list.find(c => c.police && c.x != null && c.seats && c.seats[0] != null); } }
    if (!car) return { none: true }; pl.x = car.x + 6; pl.z = car.z + 6; const cs = { id: v.S.cases.length + 1, kind: 'Assault', sev: 2, ev: 2, day: v.Sim.dayIndex(), closed: false, named: true, t: v.S.t }; v.S.cases.push(cs);
    window._B = { car, off: car.seats[0] }; v.Sim.hooks.copSaw(cs, { car }); return { off: car.seats[0], x: car.x, z: car.z }; });
  if (B.none) check('found a patrol car in traffic', false); else {
    await step(4);
    B = await ev(() => { const v = window.__vita, { car } = window._B, ch = v.chase(); return { secured: car.secured, halted: car.halt, seat: car.seats[0], officerOut: !!(ch && ch.w), moved: 0 }; });
    check('the car stopped and was secured before the officer got out', B.halted && B.secured && B.officerOut, B);
    check('the driver\'s seat is empty once the officer is out', B.seat == null);
    await ev(() => { const { car } = window._B; window._p0 = [car.x, car.z]; });
    await ev(() => { const v = window.__vita, w = v.chase().w; v.player().x = w.px + 1; v.player().z = w.pz; window._B.w = w; v.koOfficer(w); });
    await step(4);
    B = await ev(() => { const v = window.__vita, { car, w, off } = window._B, c = v.P.citizens[off]; const I = v.LF.L().inc.filter(i => i.victims.includes(off)).pop();
      return { st: v.LF.health(c).state, down: !!w.ko, carMoved: Math.hypot(car.x - window._p0[0], car.z - window._p0[1]), halt: car.halt, seat: car.seats[0], inc: I && I.type, mem: (c.mem || []).filter(m => m.perp === 'player').length }; });
    check('the officer is unconscious and stays down', B.st === 'out' && B.down, B.st);
    check('the empty police car has not moved', B.carMoved < .5 && B.halt && B.seat == null, B);
    check('the assault is an incident with the officer as victim', /police officer/i.test(B.inc || ''), B.inc);
    check('the officer remembers who did it', B.mem >= 1);
    for (let k = 0; k < 30; k++) { await step(5, .25); const s = await ev(() => window.__vita.LF.health(window.__vita.P.citizens[window._B.off]).state); if (s !== 'out') break; }
    await step(8, .25);
    B = await ev(() => { const v = window.__vita, { car, off } = window._B, c = v.P.citizens[off]; const I = v.LF.L().inc.filter(i => i.victims.includes(off)).pop(); const w = v.walkers.list.find(q => q.cit === c);
      return { st: v.LF.health(c).state, duty: c.duty, reported: I.reports.some(r => r.by === off), units: I.police.length + I.ems.length, goal: w && w.goal && (w.goal.pose || (w.goal.enter ? 'leave' : 'walk')), carMoved: Math.hypot(car.x - window._p0[0], car.z - window._p0[1]) }; });
    check('the officer woke into an injured duty state, not patrol', B.duty && B.duty.state === 'injured' && B.duty.busy, B.duty);
    check('the officer knows the suspect', B.duty && B.duty.suspect === 'player');
    check('the officer reported it; other units and medical were dispatched', B.reported && B.units >= 1, B);
    check('the officer is radioing in / leaving, not walking a beat', !!B.goal, B.goal);
    check('the car still has not driven off on its own', B.carMoved < .5, B.carMoved);
  }

  section('C — residential burglary: real items, moved once, the owner finds out, the incident persists');
  let C = await ev(() => { const v = window.__vita, pl = v.player(); const L = v.M.lots.filter(L => L.kind === 'res' && L.door && v.P.citizens.some(c => c.home === L.id)).sort((a, b) => Math.hypot(a.door.x - pl.x, a.door.z - pl.z) - Math.hypot(b.door.x - pl.x, b.door.z - pl.z))[0];
    const res = v.P.citizens.filter(c => c.home === L.id); window._C = { L }; for (const c of res) c._away = true; // test: make sure nobody's home for the first part
    const h = v.Sim.hourOf(); v.S.t = Math.floor(v.S.t / 1440) * 1440 + 11 * 60; pl.x = L.door.x + L.door.nx * 1.5; pl.z = L.door.z + L.door.nz * 1.5;
    const P0 = v.LF.homeProps(L); const before = P0.containers.reduce((a, c) => a + c.items.length, 0); window._C.before = before; return { lot: L.id, before, residents: res.length }; });
  await ev(() => { const v = window.__vita; v.breakIn(window._C.L); });
  await p.waitForTimeout(1500);
  C = await ev(() => { const v = window.__vita; return { inside: !!v.interior(), burglar: v.interior() && v.interior().burglar, people: v.interior() ? v.interior().people.length : -1 }; });
  check('the player is inside as a burglar', C.inside && C.burglar, C);
  await ev(() => window.__vita.burglePanel(window._C.L));
  const firstCont = await p.$$eval('#panel button', bs => bs.map(b => b.textContent));
  await p.evaluate(() => document.querySelectorAll('#panel button')[0].click()); await p.waitForTimeout(200);
  const items = await p.$$eval('#panel button', bs => bs.map(b => b.textContent));
  await p.evaluate(() => document.querySelectorAll('#panel button')[0].click()); await p.waitForTimeout(200);
  C = await ev(() => { const v = window.__vita, L = window._C.L, P0 = v.LF.homeProps(L); const now = P0.containers.reduce((a, c) => a + c.items.length, 0); const it = v.S.items[v.S.items.length - 1];
    const all = [...P0.containers.flatMap(c => c.items), ...v.S.items]; const ids = all.map(i => i.id); return { now, before: window._C.before, took: it && { name: it.name, stolen: it.stolen, owner: it.owner }, dup: ids.length !== new Set(ids).size, burgled: P0.burgled && P0.burgled.items, inc: P0.burgled && P0.burgled.inc }; });
  check('the house panel lists real containers', firstCont.length >= 4, firstCont.slice(0, 4));
  check('one item moved from the home to the player (or cash into money)', C.now === C.before - 1, C);
  check('nothing was duplicated', !C.dup);
  check('the property records what was taken', (C.burgled || []).length === 1, C.burgled);
  await ev(() => window.__vita.exitLot()); await p.waitForTimeout(800);
  await ev(() => { const v = window.__vita; for (const c of v.P.citizens) delete c._away; v.LF.hourTick(c => c && c.home === window._C.L.id ? 'home' : 'out'); });
  await step(150, .5);
  C = await ev(() => { const v = window.__vita, L = window._C.L, P0 = v.LF.homeProps(L); const I = v.LF.incById(P0.burgled.inc); const owner = v.P.citizens[P0.owner];
    return { disc: P0.burgled.discovered, rep: I && I.reports.length, status: I && I.status, ownerMem: owner && (owner.mem || []).map(m => m.what).filter(w => /break-in/.test(w)) }; });
  check('a resident came home and discovered it', C.disc, C);
  check('they reported it on the same incident', C.rep >= 1, C);
  check('the owner remembers', (C.ownerMem || []).length >= 1, C.ownerMem);

  section('C2 — somebody is home: the occupant sees the intruder and reacts by temperament');
  let C2 = await ev(() => { const v = window.__vita, pl = v.player(), h = v.Sim.hourOf(), d = v.Sim.dayIndex();
    const c = v.P.citizens.find(c => c.alive !== false && c.age >= 18 && !c.body && v.M.lots[c.home] && v.M.lots[c.home].kind === 'res' && v.M.lots[c.home].door && v.P.citizenState(c, h, d) === 'home' && c.home !== window._C.L.id);
    if (!c) return { none: true }; const L = v.M.lots[c.home]; window._C2 = { L, c }; pl.x = L.door.x + L.door.nx * 1.5; pl.z = L.door.z + L.door.nz * 1.5; v.breakIn(L); return { lot: L.id, who: c.id }; });
  if (C2.none) check('found a home with someone in it', false); else {
    await p.waitForTimeout(2500);
    C2 = await ev(() => { const v = window.__vita, I = v.interior(); const c = window._C2.c; const inc = v.LF.L().inc.filter(i => i.types.includes('Home invasion')).pop(); const ip = I && I.people.find(q => q.cit === c);
      return { present: !!ip, pose: ip && ip.pose, inc: inc && { victims: inc.victims, wit: inc.witnesses.map(w => w.id) }, toast: [...document.querySelectorAll('.toast, #toasts div')].map(e => e.textContent).slice(-3) }; });
    check('the resident is there when you get in', C2.present, C2);
    check('a home-invasion incident names them as victim and witness', C2.inc && C2.inc.victims.includes(await ev(() => window._C2.c.id)) && C2.inc.wit.length >= 1, C2.inc);
    check('they reacted: squared up or got on the phone', ['fight', 'phone'].includes(C2.pose), C2.pose);
    await ev(() => window.__vita.exitLot()); await p.waitForTimeout(600); await step(60, .5);
    const rep = await ev(() => { const inc = window.__vita.LF.L().inc.filter(i => i.types.includes('Home invasion')).pop(); return inc.reports.length; });
    check('it was reported', rep >= 1, rep);
  }

  section('D — carjacking: a real driver reacts, the car changes hands, ownership is kept, a crime is recorded');
  let D = await ev(() => { const v = window.__vita, pl = v.player(); v.GN.give('g19', { loaded: 15 }); v.S.gunSel = v.S.guns.length - 1;
    for (let i = 0; i < 60; i++) v.traffic.update(.4, pl.x, pl.z, 2, [], () => false);
    let car = v.traffic.list.filter(c => !c.police && c.x != null && c.seats && c.seats[0] != null && v.LF.dials(v.P.citizens[c.seats[0]]).nerve < .8).sort((a, b) => Math.hypot(a.x - pl.x, a.z - pl.z) - Math.hypot(b.x - pl.x, b.z - pl.z))[0];
    if (!car) return { none: true }; pl.x = car.x + Math.cos(car.rot) * 2.5; pl.z = car.z - Math.sin(car.rot) * 2.5; car.cur = 0; car.halt = true; const drv = car.seats[0]; window._D = { car, drv }; return { drv, name: v.P.citizens[drv].name };
  });
  if (D.none) check('found an occupied car', false); else {
    const pr = await ev(() => { document.getElementById('panel').classList.add('hide'); const r = window.__vita.computePrompt(); return r && r.label; });
    check('the carjack prompt offers an occupied, stopped car', /Carjack/.test(pr || ''), pr);
    await ev(() => window.__vita.carjack(window._D.car)); await p.waitForTimeout(600);
    D = await ev(() => { const v = window.__vita, { car, drv } = window._D, c = v.P.citizens[drv]; const I = v.LF.L().inc.filter(i => i.victims.includes(drv)).pop(); const w = v.walkers.list.find(q => q.cit === c);
      return { driving: !!v.driving(), inTraffic: v.traffic.list.includes(car), seat: car.seats[0], owner: v.S.hot && v.S.hot.owner, drvOut: !!w, inCar: c.inCar, inc: I && { type: I.type, veh: I.vehicle }, mem: (c.mem || []).map(m => m.what) }; });
    check('control transferred: the player drives it', D.driving && !D.inTraffic, D);
    check('the driver is out of the car, on the street', D.drvOut && D.seat == null && !D.inCar);
    check('the vehicle record keeps its owner', D.owner === (await ev(() => window._D.drv)), D.owner);
    check('a carjacking incident with the driver as victim', /carjack/i.test(D.inc && D.inc.type || ''), D.inc);
    check('the driver remembers it', D.mem.some(m => /carjacked/.test(m)), D.mem);
    await ev(() => window.__vita.exitCar()); await step(40, .25);
    D = await ev(() => { const v = window.__vita, { drv } = window._D; const I = v.LF.L().inc.filter(i => i.victims.includes(drv)).pop(); return { reps: I.reports.length, police: I.police.length }; });
    check('it was called in and police were dispatched', D.reps >= 1 && D.police >= 1, D);
  }

  section('E — looting an unconscious person: same possessions, taken once, remembered on waking');
  let E = await ev(() => { const v = window.__vita, pl = v.player(); v.S.gunSel = -1;
    const c = v.P.citizens.find(c => !c.body && c.alive !== false && c.age > 20 && !['Hothead', 'Bruiser', 'Protector', 'Wildcard', 'Stoic'].includes(c.profile) && c.job !== 'officer' && !c.inCar && (!c.health || c.health.state === 'ok'));
    const w = v.walkers.addAt(c, pl.x + 1, pl.z); w.stop = 20; c.hurt = 30; c.hurtT = v.S.t; const inv = v.LF.inventoryOf(c).map(i => i.name); window._E = { c, w }; return { id: c.id, inv }; });
  const Ediag = await ev(() => { const v = window.__vita, pl = v.player(); const n = v.walkers.nearest(pl.x, pl.z); const P = document.getElementById('panel'); const ch = v.chase();
    return { nearest: n && { id: n.cit.id, cop: !!n.cop, victim: n === window._E.w, d: +Math.hypot(n.g.position.x - pl.x, n.g.position.z - pl.z).toFixed(2) }, busy: v.P.busy(pl.g), ko: !!pl.ko, panel: P.classList.contains('hide') ? null : (P.querySelector('h3') || {}).textContent, chase: ch ? { lead: ch.w && ch.w.cit.id, car: !!ch.car } : null, driving: !!v.driving(), copsNear: v.walkers.list.filter(w => w.cop && Math.hypot(w.g.position.x - pl.x, w.g.position.z - pl.z) < 6).length }; });
  console.log('  (diagnostic) before the punch:', JSON.stringify(Ediag)); // test diagnostics only: no assertion depends on it
  await ev(() => window.__vita.punch()); await p.waitForTimeout(1500); await step(10);
  E = await ev(() => { const v = window.__vita, { c, w } = window._E; return { st: v.LF.health(c).state, ko: !!w.ko, present: v.walkers.list.includes(w), prompt: (document.getElementById('panel').classList.add('hide'), v.computePrompt() || {}).label, money: v.S.money }; });
  check('the punch knocked them out (health "out")', E.st === 'out', E.st);
  check('they stay on the ground, present', E.present && E.ko);
  check('a "Search" prompt is offered', /Search/.test(E.prompt || ''), E.prompt);
  await ev(() => window.__vita.lootPanel(window._E.w)); const lp = await p.$$eval('#panel button', bs => bs.map(b => b.textContent));
  const wi = lp.findIndex(t => /Wallet/.test(t)); if (wi >= 0) await p.evaluate(i => document.querySelectorAll('#panel button')[i].click(), wi); await p.waitForTimeout(200);
  let E2 = await ev(() => { const v = window.__vita, { c } = window._E; return { inv: v.LF.inventoryOf(c).map(i => i.name), money: v.S.money, lost: v.LF.health(c).lostWhileOut }; });
  check('the search panel lists their actual things', wi >= 0, lp);
  check('the wallet left their inventory and its cash went to the player', !E2.inv.includes('Wallet') && E2.money >= E.money, E2);
  for (let k = 0; k < 40; k++) { await step(5, .25); const s = await ev(() => window.__vita.LF.health(window._E.c).state); if (s !== 'out') break; }
  await step(4);
  E2 = await ev(() => { const v = window.__vita, { c, w } = window._E; return { st: v.LF.health(c).state, inv: v.LF.inventoryOf(c).map(i => i.name), mem: (c.mem || []).map(m => m.what), up: !w.ko }; });
  check('they woke up (or were treated)', ['hurt', 'severe', 'care', 'transport', 'hospital', 'ok'].includes(E2.st), E2.st);
  check('the wallet is still missing — nothing regenerated', !E2.inv.includes('Wallet'), E2.inv);
  check('they remember being robbed while out', E2.mem.some(m => /robbed/.test(m)), E2.mem);

  section('persistence: save, reload the page, continue — the consequences are still there');
  await ev(() => window.__vita.Sim.save());
  const snap = await ev(() => { const v = window.__vita; return { a: window._A.c.id, e: window._E.c.id, inc: v.LF.L().inc.length, items: v.S.items.length }; });
  await p.reload(); await p.waitForSelector('#title:not(.hide)', { timeout: 240000 }); await p.click('#bCont'); await p.waitForTimeout(4000);
  const after = await ev(s => { const v = window.__vita, a = v.P.citizens[s.a], e = v.P.citizens[s.e]; return { aState: v.LF.health(a).state, eInv: v.LF.inventoryOf(e).map(i => i.name), eMem: (e.mem || []).length, inc: v.LF.L().inc.length, items: v.S.items.length }; }, snap);
  check('the shooting victim\'s health state survived the reload', after.aState !== 'ok', after.aState);
  check('the looted person still has no wallet after reload', !after.eInv.includes('Wallet'), after.eInv);
  check('incidents and stolen goods survived', after.inc === snap.inc && after.items === snap.items, { snap, after });

  section('errors');
  check('no page errors during the scenarios', errs.length === 0, errs.slice(0, 3).join(' | ').slice(0, 600));
  console.log(`\n${pass} passed, ${fail} failed (${Math.round((Date.now() - t0) / 1000)} s)${fail ? ': ' + fails.join('; ') : ''}`);
  await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
