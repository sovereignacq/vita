// Phase 2 — manual-equivalent gameplay tests. The player's actions go through the real input pipeline: key presses
// (Q to hit, E to use, R for the gun, arrow keys in minigames), mouse clicks on panel buttons at their screen position,
// and touch taps on a phone-sized touch viewport (portrait and landscape, rotated mid-minigame).
// What is NOT done through input (and why): putting the player and specific people at a spot (walking there at ~1 fps
// software rendering would take many minutes), and fast-forwarding the world clock with __vita.worldStep (the same
// per-frame update the game runs) so responders can drive across town. Everything the game decides — who saw, who
// calls, who is sent, who comes for you, what a prompt says — is the game's own logic, checked from its state and DOM.
// Run: node tests/phase2.cjs [desktop|mobile]   (bounded: each phase has a time limit; progress lines are timestamped)
const boot = require('./boot.cjs');
let pass = 0, fail = 0; const fails = [];
const T0 = Date.now(); const ts = () => `[${((Date.now() - T0) / 1000).toFixed(0)}s]`;
const check = (name, ok, info) => { if (ok) pass++; else { fail++; fails.push(name); } console.log(`${ts()}   ${ok ? 'PASS' : 'FAIL'} ${name}${info !== undefined ? '  (' + (typeof info === 'string' ? info : JSON.stringify(info)) + ')' : ''}`); };
const section = s => console.log(`\n${ts()} # ${s}`);
const limit = (pr, sec, what) => Promise.race([pr, new Promise((_, rej) => setTimeout(() => rej(new Error(`time limit ${sec}s: ${what}`)), sec * 1000))]);
const ONLY = process.argv[2];

// helpers that live in the page (re-injected after every reload)
const HELPERS = () => { const v = window.__vita; window.T = {
  fighters: ['Hothead', 'Bruiser', 'Protector', 'Wildcard', 'Stoic'],
  civ(pred = () => true) { return v.P.citizens.find(c => !c.body && c.alive !== false && c.age > 20 && c.age < 60 && c.job !== 'officer' && c.job !== 'paramedic' && c.job !== 'nurse' && !c.inCar && !c.gang && (!c.health || c.health.state === 'ok') && !(c.mem && c.mem.length) && pred(c)); },
  // somebody standing in front of the player (optionally held in place: test setup, not behaviour)
  put(c, dist = 1.1, pin = false, look) { const pl = v.player(); const fx = Math.sin(pl.rot), fz = Math.cos(pl.rot); const x = pl.x + fx * dist, z = pl.z + fz * dist; const w = v.walkers.addAt(c, x, z, look);
    if (!w) return null; w.stop = 40; w.face = { r: Math.atan2(-fx, -fz), t: 40 }; if (pin) { w.ctl = true; w.px = x; w.pz = z; w.rot = Math.atan2(-fx, -fz); w.g.position.set(x, .14, z); } return w; },
  // test setup: bring the same person back in front of the player (a fleeing victim would otherwise need a chase on foot)
  hold(w, dist = 1.1) { const pl = v.player(); const fx = Math.sin(pl.rot), fz = Math.cos(pl.rot); const x = pl.x + fx * dist, z = pl.z + fz * dist; w.ctl = true; w.px = x; w.pz = z; w.rot = Math.atan2(-fx, -fz); w.g.position.set(x, .14, z); w.stop = 40; },
  clearAround(r = 30) { const pl = v.player(); for (let i = v.walkers.list.length - 1; i >= 0; i--) { const w = v.walkers.list[i]; if (!w.ko && Math.hypot(w.g.position.x - pl.x, w.g.position.z - pl.z) < r) v.walkers.remove(i); } },
  crowd(x, z, n, r) { let k = 0; for (const c of v.P.citizens) { if (k >= n) break; if (c.body || c.alive === false || c.age < 18 || c.job === 'officer' || c.inCar || c.gang || (c.health && c.health.state !== 'ok') || v.LF.dials(c).conscience < .45) continue;
      const a = k / n * 6.28 + .3, w = v.walkers.addAt(c, x + Math.sin(a) * r, z + Math.cos(a) * r); if (w) { w.stop = 60; w.face = { r: Math.atan2(-Math.sin(a), -Math.cos(a)), t: 60 }; k++; } } return k; },
  inc(cid) { return v.LF.L().inc.filter(i => i.victims.includes(cid)).pop() || null; },
  panel() { const p = document.getElementById('panel'); if (p.classList.contains('hide')) return null; return { title: p.querySelector('h3')?.textContent || '', text: p.textContent, btns: [...p.querySelectorAll('.opts button')].map(b => b.textContent) }; },
  rectOf(el) { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, inView: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && r.width > 0, top: (() => { const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!e && (e === el || el.contains(e)); })(), over: (() => { const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); if (!e || e === el || el.contains(e)) return null; const path = []; for (let q = e; q && path.length < 4; q = q.parentElement) path.push(q.id || q.className || q.tagName); return path.join(' < ') + ' :: ' + (e.textContent || '').slice(0, 40); })() }; },
  btn(text) { const b = [...document.querySelectorAll('#panel:not(.hide) .opts button, #mg:not(.hide) button')].find(b => b.textContent.includes(text) && !b.disabled); return b ? T.rectOf(b) : null; },
  mg() { const m = document.getElementById('mg'); if (m.classList.contains('hide')) return null; const cur = document.querySelector('#mgBox .seq .sq.cur'); const arrow = cur ? (cur.textContent.match(/[▲▶▼◀]/) || [])[0] : null; const d = { '▲': 'up', '▶': 'right', '▼': 'down', '◀': 'left' }[arrow];
    const pad = d ? document.querySelector(`#mgBox [data-d=${d}]`) : null; return { d, pad: pad ? T.rectOf(pad) : null, seq: [...document.querySelectorAll('#mgBox .seq .sq')].map(s => (s.textContent.match(/[▲▶▼◀]/) || [''])[0]).join(''), score: document.getElementById('ms')?.textContent, boxes: document.querySelectorAll('#mgBox').length, title: document.querySelector('#mgBox h3')?.textContent }; },
  // why a Q press would do nothing: open panel, minigame, player down or busy, gun drawn (Q fires), who is nearest
  why(cid) { const pl = v.player(), n = v.walkers.nearest(pl.x, pl.z), ch = v.chase(); return { panel: T.panel() && T.panel().title, mg: !document.getElementById('mg').classList.contains('hide'), ko: !!pl.ko, lock: pl.lock, busy: v.P.busy ? v.P.busy(pl.g) : '?', drawn: v.GN.drawn(), nearest: n && { id: n.cit.id, target: n.cit.id === cid, d: Math.round(Math.hypot(n.g.position.x - pl.x, n.g.position.z - pl.z) * 10) / 10, ko: !!n.ko, cop: !!(n.cop || n.crew) }, chase: ch && { why: ch.why, d: Math.round(Math.hypot(ch.w.px - pl.x, ch.w.pz - pl.z)) }, target: (() => { const t = v.walkers.list.find(w => w.cit.id === cid); const held = window._B && window._B.w; return { inList: !!t, same: !!held && t === held, d: t ? Math.round(Math.hypot(t.g.position.x - pl.x, t.g.position.z - pl.z) * 10) / 10 : null, ko: t ? (t.ko ? t.ko.phase : null) : null, ctl: t ? !!t.ctl : null, flee: t ? Math.round(t.flee || 0) : null, st: cid != null ? v.LF.health(v.P.citizens[cid]).state : null }; })() }; },
  fit(sel) { return [...document.querySelectorAll(sel)].filter(e => e.offsetParent !== null).map(e => ({ s: (e.id || e.className || e.tagName) + ':' + (e.textContent || '').slice(0, 18), ...T.rectOf(e) })); },
}; };
const KEY = { up: 'ArrowUp', right: 'ArrowRight', down: 'ArrowDown', left: 'ArrowLeft' };

async function suite(p, touch, errs) {
  const ev = (fn, a) => p.evaluate(fn, a);
  const step = (sec, dt = .2) => ev(([s, d]) => window.__vita.worldStep(d, Math.round(s / d)), [sec, dt]);
  const tap = async (x, y) => touch ? p.touchscreen.tap(x, y) : p.mouse.click(x, y);
  const clickBtn = async text => { const r = await ev(t => T.btn(t), text); if (!r) return false; await tap(r.x, r.y); await p.waitForTimeout(400); return true; };
  // play a press-the-sequence minigame through the keyboard (desktop) or the on-screen pad (touch); onPress(n) can interrupt
  const playMini = async (onPress, maxPresses = 60) => { let n = 0; for (let k = 0; k < maxPresses * 3 && n < maxPresses; k++) { const m = await ev(() => T.mg()); if (!m) return n; if (!m.d) { await p.waitForTimeout(250); continue; }
      if (touch) await p.touchscreen.tap(m.pad.x, m.pad.y); else await p.keyboard.press(KEY[m.d]); n++; await p.waitForTimeout(160); if (onPress && await onPress(n, m)) return n; } return n; };
  const press = async k => { await p.keyboard.press(k); await p.waitForTimeout(250); };
  // like a person, the next press waits until the last swing has finished (a press mid-swing is ignored by the game, correctly)
  const waitFree = async () => { for (let i = 0; i < 40; i++) { const f = await ev(() => { const v = window.__vita, pl = v.player(); return !v.P.busy(pl.g) && !(pl.lock > 0); }); if (f) break; await p.waitForTimeout(250); } };
  const hitKey = async (hold) => { await waitFree(); if (hold) await ev(hold); if (touch) { let r = null; for (let k = 0; k < 60; k++) { r = await ev(() => T.rectOf(document.getElementById('tFight'))); if (r.w > 0 && r.inView && r.top) break; if (k === 0 || k % 10 === 9) console.log(`${ts()}     Fight button not tappable yet: ${JSON.stringify({ w: r.w, inView: r.inView, top: r.top, over: r.over })}`); await p.waitForTimeout(1000); } await p.touchscreen.tap(r.x, r.y); } else await p.keyboard.press('q'); await p.waitForTimeout(900); };
  // an arrest (booking, jail days, release) or any time skip plays behind the fade and can take a while at ~1 fps; like a
  // player, the next scene starts only once it has finished (the fade has stayed clear for a few checks)
  const settle = async () => { let clear = 0; for (let i = 0; i < 200 && clear < 3; i++) { const on = await ev(() => document.getElementById('fade').classList.contains('on')); clear = on ? 0 : clear + 1; await p.waitForTimeout(600); } };
  const bench = async (hour = 13) => { await settle(); return benchNow(hour); };
  const benchNow = (hour = 13) => ev(h => { const v = window.__vita; v.setSpeed(1); v.S.t = Math.floor(v.S.t / 1440) * 1440 + h * 60; Object.keys(v.S.needs || {}).forEach(k => v.S.needs[k] = 90); v.S.stats.Condition = 9; v.S.stats.Strength = 5; v.S.money = 5000; v.S.injury = 0; v.S.masked = false;
    const pl = v.player(); pl.ko = null; pl.lock = 0; if (v.interior()) v.exitLot(); }, hour);
  const goTo = (x, z, rot = 0) => ev(([x, z, rot]) => { const v = window.__vita, pl = v.player(); if (v.interior()) v.exitLot(); pl.x = x; pl.z = z; pl.rot = rot; pl.g.position.set(x, 0, z); v.yaw = rot + Math.PI; }, [x, z, rot]);
  const spot = (zone = 'N', m = 3) => ev(([zone, m]) => { const v = window.__vita, M = v.M; const L = M.lots.find(l => l.kind === 'biz' && l.zone === zone && l.door && l.id % 7 === m) || M.lots.find(l => l.kind === 'biz'); const R = M.nearestNode(L.door.x, L.door.z); const [x, z] = M.parseNode(R);
    const nb = M.nodes.get(R)[0]; const [bx, bz] = M.parseNode(nb); const d = Math.hypot(bx - x, bz - z); const t = .5; const px = x + (bx - x) * t - (bz - z) / d * 7, pz = z + (bz - z) * t + (bx - x) / d * 7; return { x: px, z: pz, rot: Math.atan2(bx - x, bz - z) }; }, [zone, m]);
  const panelOpen = () => ev(() => T.panel());
  // a life event (eviction notice, a text…) a player would read and dismiss; police prompts are never dismissed here
  const POLICE_RX = /arrest|warrant|officer|police|hands where/i;
  const dismissOther = async seen => { const pn = await panelOpen(); if (!pn || POLICE_RX.test(pn.title + ' ' + pn.text)) return pn; if (seen) seen.push(pn.title); const b = pn.btns && pn.btns[0]; if (b) await clickBtn(b); else await ev(() => window.__vita.closePanel && window.__vita.closePanel()); return null; };
  await ev(HELPERS);

  if (!touch) {
    // ------------------------------------------------------------------------------------------------------------
    section('Map: one identity per place, markers match places, nothing re-registered by save/load');
    const map0 = await ev(() => { const v = window.__vita; const pl = v.places(); const biz = v.M.lots.filter(l => l.kind === 'biz'); return { markers: pl.length, ids: new Set(pl.map(l => l.id)).size, names: new Set(pl.map(l => l.name)).size, bizN: biz.length, bizNames: new Set(biz.map(l => l.name)).size, sig: pl.slice(0, 50).map(l => l.id + ':' + l.name).join('|') }; });
    check('every marker is a distinct place (no duplicate ids)', map0.markers === map0.ids, map0);
    check('no two markers carry the same name', map0.markers === map0.names, `${map0.markers - map0.names} repeats`);
    check('no two businesses in the city share a name', map0.bizN === map0.bizNames, `${map0.bizN - map0.bizNames} repeats`);

    // ------------------------------------------------------------------------------------------------------------
    if (!process.env.P2_FROM) {
    section('Weapon persistence: buy at a counter through the UI, then refresh / close the tab, without getting another item');
    await bench(13); const gs = await ev(() => { const v = window.__vita; const L = v.M.lots.filter(l => l.type === 'gunstore')[0]; return { id: L.id, x: L.door.x + L.door.nx * 1.2, z: L.door.z + L.door.nz * 1.2, rot: Math.atan2(-L.door.nx, -L.door.nz), name: L.name }; });
    await goTo(gs.x, gs.z, gs.rot); await p.waitForTimeout(600); await press('e'); await p.waitForTimeout(1500);
    let inside = await ev(() => { const I = window.__vita.interior(); return I ? I.lot.type : null; });
    check('pressing E at the gun store door goes inside', inside === 'gunstore', inside);
    const counter = await ev(() => { const v = window.__vita, I = v.interior(); const a = I.acts.find(a => a.act === 'gunstore' || /gun|counter/i.test(a.label)) || I.acts[0]; const pl = v.player(); pl.x = a.p.x; pl.z = a.p.z + .4; return a.label; });
    await p.waitForTimeout(500); await press('e'); await p.waitForTimeout(800);
    let pn = await panelOpen(); check('E at the counter opens the gun counter', pn && /licence|Mossburg|Glockner/i.test(pn.text), pn && pn.btns.slice(0, 3));
    await clickBtn('Sporting licence'); await p.waitForTimeout(500); const bought = await clickBtn('Mossburg 500'); await p.waitForTimeout(800);
    const g1 = await ev(() => ({ guns: window.__vita.S.guns.map(g => g.id), money: Math.round(window.__vita.S.money), tGun: document.getElementById('tGun').style.display }));
    check('clicking the shotgun buys it (one gun in the inventory)', bought && g1.guns.length === 1 && g1.guns[0] === 'm500', g1);
    await p.waitForTimeout(3500); // the game's own autosave notices the inventory change within ~1 s of frames
    const disk = await ev(() => { const d = JSON.parse(localStorage.getItem('vita_save_v2')); return { guns: d.S.guns.map(g => g.id), money: Math.round(d.S.money) }; });
    check('the purchase is on disk within seconds, before any exit (a crash or dropped connection now loses nothing)', disk.guns.length === 1 && disk.money === g1.money, disk);
    await ev(() => { const v = window.__vita; if (v.interior()) v.exitLot(); });
    // refresh
    await p.reload(); await p.waitForSelector('#title:not(.hide)', { timeout: 240000 }); await p.waitForFunction(() => !document.getElementById('bCont').disabled, null, { timeout: 60000 }); await p.click('#bCont'); await p.waitForTimeout(3000); await ev(HELPERS);
    let g2 = await ev(() => ({ guns: window.__vita.S.guns.map(g => g.id), money: Math.round(window.__vita.S.money), tGun: document.getElementById('tGun').style.display }));
    check('after a page refresh the gun is there with nothing else obtained', g2.guns.length === 1 && g2.guns[0] === 'm500' && g2.money === g1.money, g2);
    check('the gun control shows straight away (it used to stay hidden until another gun was obtained)', g2.tGun !== 'none', g2.tGun);
    await press('r'); await p.waitForTimeout(600); const drawn = await ev(() => ({ d: window.__vita.GN.drawn()?.id, hud: document.getElementById('gunHud').style.display }));
    check('R draws the restored gun (it is usable, not just listed)', drawn.d === 'm500' && drawn.hud !== 'none', drawn); await press('r'); await press('r');
    // close the tab and open the game again (same profile)
    const ctx = p.context(); await p.close({ runBeforeUnload: true }); await new Promise(r => setTimeout(r, 1500)); p = await boot.reopen(ctx, errs); await p.click('#bCont'); await p.waitForTimeout(3000); await ev(HELPERS);
    const g3 = await ev(() => ({ guns: window.__vita.S.guns.map(g => g.id), loaded: window.__vita.S.guns[0]?.loaded, cond: window.__vita.S.guns[0]?.cond, lic: window.__vita.S.lic, money: Math.round(window.__vita.S.money) }));
    check('after closing the tab and reopening, the gun, its state and the licence are restored — and not duplicated', g3.guns.length === 1 && g3.guns[0] === 'm500' && g3.cond != null && g3.lic.sport && g3.money === g1.money, g3);

    // ------------------------------------------------------------------------------------------------------------
    section('Spawning: loading into populated places repeatedly (different spots, times, inside/outside)');
    const spots = await ev(() => { const v = window.__vita, M = v.M; const out = []; for (const f of [l => l.type === 'bar' && l.zone === 'S', l => l.type === 'bodega' && l.zone === 'M', l => l.type === 'cafe' && l.zone === 'D', l => l.type === 'diner']) { const L = M.lots.find(l => l.door && f(l)); if (L) out.push({ id: L.id, x: L.door.x + L.door.nx * 3, z: L.door.z + L.door.nz * 3 }); } return out; });
    let worst = 0, worstIn = 0, loads = 0; const hours = [9, 13, 18, 22];
    for (let i = 0; i < spots.length; i++) { const sp = spots[i]; for (const inside of [false, true]) {
      await ev(([sp, inside, h]) => { const v = window.__vita; if (v.interior()) v.exitLot(); const pl = v.player(); pl.x = sp.x; pl.z = sp.z; v.S.t = Math.floor(v.S.t / 1440) * 1440 + h * 60; v.S.inside = inside ? sp.id : null; v.S.pos = { x: sp.x, z: sp.z }; v.Sim.save(); }, [sp, inside, hours[i % 4]]);
      if (inside) await ev(id => { const v = window.__vita; v.enterLot(v.M.lots[id], true); v.Sim.save(); }, sp.id);
      await p.reload(); await p.waitForSelector('#title:not(.hide)', { timeout: 240000 }); await p.waitForFunction(() => !document.getElementById('bCont').disabled, null, { timeout: 60000 }); await p.click('#bCont'); await p.waitForTimeout(1500); loads++;
      const r = await ev(() => { const v = window.__vita, I = v.interior(); const L = I ? I.people : v.walkers.list.filter(w => !w.ko && !(w.stop > 0 && w.face)); let n = 0; const pts = L.map(w => w.g.position);
        for (let a = 0; a < pts.length; a++) for (let b = a + 1; b < pts.length; b++) if (Math.hypot(pts[a].x - pts[b].x, pts[a].z - pts[b].z) < .7) n++; return { inside: !!I, n: pts.length, overlaps: n, ids: new Set(L.map(w => w.cit.id)).size === L.length }; });
      if (r.inside) worstIn = Math.max(worstIn, r.overlaps); else worst = Math.max(worst, r.overlaps);
      check(`load ${loads} (${inside ? 'inside' : 'street'}, ${hours[i % 4]}:00): ${r.n} people, ${r.overlaps} standing on top of each other, nobody in two places`, r.overlaps === 0 && r.ids, r); } }
    await ev(HELPERS); const map1 = await ev(() => { const pl = window.__vita.places(); return { markers: pl.length, sig: pl.slice(0, 50).map(l => l.id + ':' + l.name).join('|') }; });
    check('after repeated loads, entering and leaving buildings, the marker set is identical', map1.markers === map0.markers && map1.sig === map0.sig, map1.markers);
    } // P2_FROM

    // ------------------------------------------------------------------------------------------------------------
    section('Assault on a conscious civilian in front of witnesses (Q key)');
    await ev(() => { const v = window.__vita; if (v.interior()) v.exitLot(); });
    await bench(13); let sp = await spot(); await goTo(sp.x, sp.z, sp.rot); await step(1); await ev(() => T.clearAround(25));
    const A = await ev(() => { const v = window.__vita; const c = T.civ(c => !T.fighters.includes(c.profile) && v.LF.dials(c).conscience > .55); const w = T.put(c, 1.1); window._A = { c, w }; return { id: c.id, x: w.px, z: w.pz }; });
    const nCrowd = await ev(([x, z]) => T.crowd(x, z, 8, 9), [A.x, A.z]);
    const cases0 = await ev(() => window.__vita.S.cases.length);
    await hitKey();
    let a1 = await ev(() => { const v = window.__vita, { c } = window._A, I = T.inc(c.id); return { cases: v.S.cases.length, kind: v.S.cases.at(-1)?.kind, mg: !!T.mg(), state: v.LF.health(c).state, mem: (c.mem || []).map(m => m.what), inc: I && { status: I.status, wit: I.witnesses.length, saw: I.witnesses.filter(w => w.saw).length, victimWit: I.witnesses.some(w => w.id === c.id && w.victim) }, pend: v.LF.L().pend.filter(q => q.inc === (I && I.id)).length }; });
    check(`a crowd of ${nCrowd} is watching`, nCrowd >= 6);
    check('the punch registered as a crime (Assault) even though the victim is conscious', a1.cases === cases0 + 1 && /assault/i.test(a1.kind), a1.kind);
    check('the victim is hurt, not knocked out, and remembers being hit', a1.state === 'hurt' && a1.mem.includes('was hit'), a1.state);
    check('the victim decided about the police themselves (it is in their file)', a1.mem.some(m => /call the police|settle it/.test(m)), a1.mem);
    check('witnesses perceived it and the victim is on the incident as a witness to their own assault', a1.inc && a1.inc.saw >= 2 && a1.inc.victimWit, a1.inc);
    check('someone has a call scheduled (the victim or a witness) — nobody knew instantly', a1.inc && a1.inc.status === 'unreported' && a1.pend >= 1, a1);
    await step(60 * 3, .25);
    a1 = await ev(() => { const v = window.__vita, { c } = window._A, I = T.inc(c.id); return { status: I.status, reports: I.reports.map(r => r.by), police: I.police.length, named: I.named, victimCalled: I.reports.some(r => r.by === c.id) }; });
    check('within a few game minutes the assault was reported', a1.reports.length >= 1, a1);
    check('police were dispatched to the assault (the crime, not only a medical call)', a1.police >= 1, a1);

    section('Repeated attacks on the same person update the same case');
    // The crew answering the first assault has had three game minutes: they may already have found the player and stopped them.
    // That is the game working; this section needs its own scene, so the player leaves (test setup: placed far away). The stop
    // must not survive the officer being out of reach.
    const pre = await ev(() => T.why());
    console.log(`${ts()}     after the first assault: ${JSON.stringify(pre)}`);
    const spB = await spot('M', 5); await goTo(spB.x, spB.z, spB.rot); await step(20, .25);
    const post = await ev(() => T.why());
    check('a stop prompt never outlives its officer: once they are out of reach it closes by itself (no stale prompt, no arrest with nobody there)', !(post.panel && /^Officer/.test(post.panel)) && !(post.chase && post.chase.d > 65), { before: pre.panel, after: post });
    await ev(() => T.clearAround(25));
    const B = await ev(() => { const v = window.__vita; T.clearAround(4); const c = T.civ(c => !T.fighters.includes(c.profile)); const w = T.put(c, 1.1, true); window._B = { c, w }; return { id: c.id, cases: v.S.cases.length, why: T.why(c.id) }; });
    console.log(`${ts()}     state before the punches: ${JSON.stringify(B.why)}`);
    await hitKey(); await p.waitForTimeout(500);
    // a first blow can put them on the pavement; nobody can be punched while lying there, so the next blow waits until they are up
    await waitFree(); // the swing (and any knockdown it causes) has played out
    for (let i = 0; i < 40 && await ev(() => !!window._B.w.ko); i++) await step(.5, .1); // world time, not real time: at ~1 fps a 3 s fall is a minute of frames
    console.log(`${ts()}     before the second blow: ${JSON.stringify(await ev(() => T.why(window._B.c.id)))}`);
    await hitKey(() => { const w = window._B.w; if (!w.ko) T.hold(w); });
    let b1 = await ev(() => { const v = window.__vita, { c } = window._B; const cs = v.S.cases.at(-1); return { cases: v.S.cases.length, kind: cs.kind, sev: cs.sev, counts: cs.counts, hurtN: c.hurtN, why: T.why(c.id) }; });
    check('two punches in one fight are one case, not two', b1.cases === B.cases + 1 && b1.counts >= 2, b1);
    check('the case still reads as an assault after the second blow', /assault/i.test(b1.kind), b1);

    section('Knockout, staying at the scene, police arrive, a witness points, the officer walks up — surrender');
    // knocked OUT means unconscious in life.js; a knockdown (a fall they get up from, w.ko during the fall) is not the same
    for (let k = 0; k < 14; k++) { const r = await ev(() => { const v = window.__vita, { c, w } = window._B; const out = ['out', 'critical', 'down'].includes(v.LF.health(c).state); if (!out && !w.ko) T.hold(w); return { out, falling: !!w.ko }; }); if (r.out) break; if (r.falling) { await step(1, .1); continue; } await hitKey(() => { const w = window._B.w; if (!w.ko) T.hold(w); }); await p.waitForTimeout(400); }
    const b2 = await ev(() => { const v = window.__vita, { c, w } = window._B; w.ctl = false; const I = T.inc(c.id); return { ko: !!w.ko, st: v.LF.health(c).state, esc: I && I.witnesses.filter(q => q.sev).length }; });
    check('the victim is knocked out and stays down', b2.ko && ['out', 'critical', 'down'].includes(b2.st), b2);
    const b2c = await ev(() => { const v = window.__vita, I = T.inc(window._B.c.id); const cs = v.S.cases.find(x => x.id === I.caseId); return { kind: cs.kind, sev: cs.sev, counts: cs.counts, cases: v.S.cases.length }; });
    check('repeated blows ending in a knockout are one case, escalated to aggravated assault', /aggravated/i.test(b2c.kind) && b2c.sev >= 3 && b2c.counts >= 2 && b2c.cases === B.cases + 1, b2c);
    const wit2 = await ev(() => { const { w } = window._B; return T.crowd(w.g.position.x, w.g.position.z, 5, 11); });
    let met = null;
    for (let k = 0; k < 70 && !met; k++) { await step(5, .25); const r = await ev(() => { const v = window.__vita, { c } = window._B, I = T.inc(c.id); const ch = v.chase(); const pn = T.panel();
        const U = v.LF.units().filter(u => u.inc === (I && I.id)); return { st: I && I.status, police: U.filter(u => u.kind === 'police').map(u => u.state), ems: U.filter(u => u.kind === 'ems').map(u => u.state), chase: ch && { why: ch.why, d: Math.round(Math.hypot(ch.w.px - v.player().x, ch.w.pz - v.player().z) * 10) / 10, crew: !!ch.w.crew }, panel: pn && pn.title, ptext: pn && pn.text.slice(0, 120) }; });
      if (r.panel) met = r; else if (k % 10 === 0) console.log(`${ts()}     … ${JSON.stringify(r)}`); }
    check('officers who came to the scene stopped the player in person (panel opened by an officer within reach)', met && /Officer/.test(met.panel) && met.chase && met.chase.d <= 2.2, met);
    check('the stop came from a responding crew (they physically drove there)', met && met.chase && met.chase.crew, met && met.chase);
    if (met) { await clickBtn('Go quietly'); await p.waitForTimeout(4000); }
    const b3 = await ev(() => { const v = window.__vita, { c } = window._B, I = T.inc(c.id); const cs = v.S.cases.find(x => x.id === I.caseId); return { closed: cs && cs.closed, rec: v.S.record.map(r => r.what).slice(-2), guns: v.S.guns.length, chase: !!v.chase(), panel: !!T.panel() }; });
    check('surrendering (mouse click on "Go quietly") arrests: the case closes and goes on the record', b3.closed && b3.rec.some(r => /assault/i.test(r)), b3);
    check('the arrest takes the gun', b3.guns === 0, b3.guns);
    check('no chase or prompt lingers after the arrest', !b3.chase && !b3.panel, b3);

    section('Assault with no witnesses: only the victim knows; nothing happens unless they report it');
    // setup: close earlier sections' cases so no real warrant (an officer recognising you from case 1) can stand in for a phantom here
    await ev(() => { const v = window.__vita; for (const c of v.S.cases) c.closed = true; v.S.waitingArrest = false; v.S.warrant = null; });
    await bench(13); sp = await spot('C', 1); await goTo(sp.x, sp.z, sp.rot); await step(1); await ev(() => T.clearAround(60));
    const N1 = await ev(() => { const v = window.__vita; const c = v.P.citizens.find(c => c.gang && !c.body && c.alive !== false && c.age > 20 && !c.inCar && (!c.health || c.health.state === 'ok') && !T.fighters.includes(c.profile)); if (!c) return null; T.clearAround(60); const w = T.put(c, 1.1); window._N = { c, w }; return { id: c.id }; });
    if (N1) { await hitKey(); await step(60 * 4, .25);
      const n1 = await ev(() => { const v = window.__vita, { c } = window._N, I = T.inc(c.id); if (!I) return { noIncident: true, wit: -1, decided: [], why: T.why(c.id) }; return { wit: I.witnesses.filter(w => !w.victim).length, who: I.witnesses.filter(w => !w.victim).map(w => { const o = v.P.citizens[w.id], b = o.body && o.body.g; return { id: w.id, saw: w.saw, heard: w.heard, officer: w.officer, job: o.job, inCar: o.inCar ?? null, d: b ? Math.round(Math.hypot(b.position.x - v.player().x, b.position.z - v.player().z)) : null }; }), decided: (c.mem || []).map(m => m.what).filter(m => /police|settle/.test(m)), status: I.status, police: I.police.length, chase: !!v.chase(), panel: !!T.panel(), why: v.chase() && { why: v.chase().why, cs: (v.chase().cs || []).map(x => x.id + ':' + x.kind), lead: v.chase().w.cit.id, crew: !!v.chase().w.crew, d: Math.round(Math.hypot(v.chase().w.px - v.player().x, v.chase().w.pz - v.player().z)) }, ptitle: T.panel() && T.panel().title, myCase: I.caseId, waiting: v.S.waitingArrest, open: v.S.cases.filter(x => !x.closed).map(x => x.id + ':' + x.kind + ':' + Math.round(x.ev)) }; });
      check('the punch landed and made an incident', !n1.noIncident, n1);
      check('nobody else perceived it', n1.wit === 0, n1);
      const called = n1.decided.some(m => /decided to call/.test(m));
      check('the outcome follows the victim\'s own decision: no call → no police; a call → a unit', called ? n1.police >= 1 : (n1.status === 'unreported' && n1.police === 0), n1);
      check('no officer appears out of nowhere and no arrest prompt (negative)', !n1.chase && !n1.panel, n1); }

    // ------------------------------------------------------------------------------------------------------------
    section('Striking an officer (one Q press, no minigame) in front of another officer');
    await bench(13); sp = await spot('Q', 4); await goTo(sp.x, sp.z, sp.rot); await step(1); await ev(() => T.clearAround(40));
    const O = await ev(() => { const v = window.__vita; const pick = () => v.walkers.pickOfficer(); const o1 = pick(); const w1 = T.put(o1, 1.15, false, { ...o1.look, ...v.P.COP_LOOK }); o1.body = w1.g;
      const o2 = v.P.citizens.find(c => c.job === 'officer' && c !== o1 && !c.body && v.LF.canAct(c) && !(c.duty && c.duty.busy)); const pl = v.player(); const w2 = v.walkers.addAt(o2, pl.x + Math.cos(pl.rot) * 7, pl.z - Math.sin(pl.rot) * 7, { ...o2.look, ...v.P.COP_LOOK });
      w2.stop = 40; const r2 = Math.atan2(pl.x - w2.px, pl.z - w2.pz); w2.face = { r: r2, t: 40 }; w2.rot = r2; w2.g.rotation.y = r2; window._O = { o1, w1, o2, w2 }; return { cop1: w1.cop, cop2: w2.cop, cases: v.S.cases.length }; });
    check('two uniformed officers on the street', O.cop1 && O.cop2);
    await hitKey();
    let o1 = await ev(() => { const v = window.__vita, { w1, w2 } = window._O; const ch = v.chase(); const cs = v.S.cases.at(-1); return { cases: v.S.cases.length, kind: cs.kind, mg: !!T.mg(), chase: ch && { lead: ch.w === w1 ? 'struck officer' : ch.w === w2 ? 'other officer' : 'someone', backup: ch.backup.length }, o2: (() => { const pl = v.player(), I = v.LF.L().inc.filter(i => /police officer/i.test(i.type)).pop(), wE = I && I.witnesses.find(q => q.id === window._O.o2.id); return { inList: v.walkers.list.includes(w2), ko: !!w2.ko, d: Math.round(Math.hypot(w2.px - pl.x, w2.pz - pl.z) * 10) / 10, los: v.losClear ? v.losClear(w2.px, w2.pz, pl.x, pl.z) : '?', witness: wE ? { saw: wE.saw, heard: wE.heard } : null }; })() }; });
    check('the hit itself is "Assaulting a police officer" — no minigame needed', o1.cases === O.cases + 1 && /police officer/i.test(o1.kind) && !o1.mg, o1);
    check('the officer acts on it at once (a chase starts)', !!o1.chase, o1.chase);
    check('the other officer who saw it joins in', o1.chase && o1.chase.backup >= 1, { chase: o1.chase, o2: o1.o2 });
    let stop = null; for (let k = 0; k < 20 && !stop; k++) { await step(1, .1); stop = await panelOpen(); }
    check('an officer within reach makes the arrest stop', stop && /arrest/i.test(stop.text) && /police officer/i.test(stop.text), stop && stop.text.slice(0, 140));

    section('Fighting the officer: knocked out for real, the other officer takes over, the downed one stays down');
    await clickBtn('Fight the officer'); await p.waitForTimeout(800); const fought = await playMini(); await p.waitForTimeout(1200);
    let o2 = await ev(() => { const v = window.__vita, { o1, w1, w2 } = window._O; const ch = v.chase(); return { w1ko: !!w1.ko, st1: v.LF.health(o1).state, chase: ch && (ch.w === w2 ? 'other officer' : ch.w === w1 ? 'downed officer' : 'someone'), cases: v.S.cases.filter(c => /police officer/i.test(c.kind)).length }; });
    check(`the fight minigame was played with the arrow keys (${fought} presses) and the officer went down`, fought >= 3 && o2.w1ko && ['out', 'critical'].includes(o2.st1), o2);
    check('the other officer is now the one coming for you', o2.chase === 'other officer', o2);
    await step(8, .2); let o3 = await ev(() => { const v = window.__vita, { o1, w1 } = window._O; const ch = v.chase(); return { ko: !!w1.ko, st: v.LF.health(o1).state, inChase: !!ch && (ch.w === w1 || ch.backup.includes(w1)) }; });
    check('the knocked-out officer is still down and out of the chase', o3.ko && !o3.inChase, o3);
    stop = null; for (let k = 0; k < 30 && !stop; k++) { await step(1, .1); stop = await panelOpen(); }
    check('the second officer reaches you and makes the stop', stop && /Officer/.test(stop.title), stop && stop.title);
    console.log(`${ts()}     the stop carries: ${JSON.stringify(await ev(() => { const v = window.__vita, ch = v.chase(), { o2, w2 } = window._O; return { lead: ch && ch.w.cit.id, o2: o2.id, leadIsO2: !!ch && ch.w === w2, crew: !!(ch && ch.w.crew), cs: ch && ch.cs.map(c => ({ id: c.id, kind: c.kind, sev: c.sev, closed: !!c.closed, where: c.where })), cases: v.S.cases.map(c => ({ id: c.id, kind: c.kind, closed: !!c.closed })) }; }))}`);
    if (stop) { await clickBtn('Go quietly'); await p.waitForTimeout(4000); }
    o3 = await ev(() => ({ chase: !!window.__vita.chase(), rec: window.__vita.S.record.map(r => r.what).slice(-1)[0] })); check('surrender ends it with an arrest for the officer assault', !o3.chase && /police officer/i.test(o3.rec), o3);

    // ------------------------------------------------------------------------------------------------------------
    section('No phantom police: a case ready for arrest becomes a warrant served by real officers at the address on file');
    await bench(11); const W0 = await ev(() => { const v = window.__vita, M = v.M; const home = M.lots.find(l => l.kind === 'res' && l.type === 'apartment' && l.door && l.zone === 'N'); v.S.home = home.id;
      for (const c of v.S.cases) c.closed = true; // setup: this is the only case ready for arrest (earlier sections' cases would compete for the one warrant slot)
      const cs = { id: v.S.cases.length + 1, kind: 'Aggravated assault', sev: 3, ev: 20, named: true, closed: false, where: 'Halsted', district: home.district, day: v.Sim.dayIndex(), t: v.S.t }; v.S.cases.push(cs); v.S.waitingArrest = cs.id;
      const far = M.lots.find(l => l.kind === 'biz' && l.door && Math.hypot(l.door.x - home.door.x, l.door.z - home.door.z) > 1500); return { home: home.id, hx: home.door.x + home.door.nx * 4, hz: home.door.z + home.door.nz * 4, fx: far.door.x + far.door.nx * 4, fz: far.door.z + far.door.nz * 4, cs: cs.id }; });
    await goTo(W0.fx, W0.fz); await step(1); await ev(() => T.clearAround(60));
    // 1) away from home: a unit drives to the address; nobody is home; they knock for a while and leave. No prompt anywhere.
    const wq = cid => { const v = window.__vita; const I = v.LF.L().inc.filter(i => i.warrant && i.caseId === cid).pop(); const u = I && v.LF.units().find(q => q.inc === I.id);
      return { inc: I && I.id, open: I && I.open, served: I && I.served, told: I && !!I.told, u: u && u.state, from: u && u.from, d: u && I ? Math.round(Math.hypot(u.x - I.x, u.z - I.z)) : null, panel: !!T.panel(), chase: !!v.chase(), r0: u && u.route && u.route.length ? Math.round(Math.hypot(u.route[0][0] - u.dest.x, u.route[0][1] - u.dest.z)) : null, visits: v.LF.L().inc.filter(i => i.warrant && i.caseId === cid).length, open2: !v.S.cases.find(c => c.id === cid).closed }; };
    let ph = { panels: 0, chase: 0, states: [], dismissed: [] }, gone = null;
    for (let k = 0; k < 180 && !gone; k++) { await step(k < 30 ? 1 : 5, .25); /* finer samples at first: a nearby patrol car can be there within seconds */ if (await dismissOther(ph.dismissed)) ph.panels++; const r = await ev(wq, W0.cs); if (r.chase) ph.chase++; if (r.u && ph.states.at(-1) !== r.u) ph.states.push(r.u); if (r.r0 != null && ph.routeFrom == null) ph.routeFrom = r.r0; if (r.inc != null && !r.open) gone = r; }
    check('far from home with no officer around: no arrest prompt appears, however long you wait (negative)', ph.panels === 0 && ph.chase === 0, ph);
    check('a police unit was sent to the address on file and drove there (en route, then on scene)', ph.states.includes('enroute') && ph.states.includes('onscene'), { states: ph.states, from: gone && gone.from, routeStartToDoor: ph.routeFrom });
    check('nobody home: they leave, the case stays open', gone && gone.served === 'nobody home' && gone.open2, gone);
    await step(3, .25); await dismissOther(ph.dismissed); const told = await ev(wq, W0.cs);
    check('a neighbour tells you the police came by (that is how you would know)', told.told, told);
    // 2) at home: they come back later (hours of game time, advanced with the world clock) and this time find you
    await goTo(W0.hx, W0.hz); await step(1);
    let met2 = null; const seen2 = []; for (let k = 0; k < 400 && !met2; k++) { await step(30, .5); await dismissOther(seen2); const r = await ev(cid => { const v = window.__vita; const I = v.LF.L().inc.filter(i => i.warrant && i.caseId === cid).pop(); const u = I && v.LF.units().find(q => q.inc === I.id); const ch = v.chase(); const pn = T.panel();
        return { visits: v.LF.L().inc.filter(i => i.warrant && i.caseId === cid).length, u: u && u.state, chase: ch && { why: ch.why, d: Math.round(Math.hypot(ch.w.px - v.player().x, ch.w.pz - v.player().z)) }, panel: pn && pn.text.slice(0, 160) }; }, W0.cs); if (r.panel) met2 = r; else if (k % 25 === 0) console.log(`${ts()}     … ${JSON.stringify(r)}`); }
    if (ph.dismissed.length || seen2.length) console.log(`${ts()}     life events read and dismissed meanwhile: ${JSON.stringify([...ph.dismissed, ...seen2])}`);
    check('at home, police find you in person (a return visit, or a patrol officer who recognises you from the warrant), walk up, and the prompt names the warrant', met2 && /warrant/i.test(met2.panel) && met2.chase && met2.chase.why === 'warrant' && met2.chase.d <= 4, { ...met2, path: met2 && met2.visits > 1 ? 'return visit' : 'patrol recognition' });
    if (met2) { await clickBtn('Twist free and run'); await p.waitForTimeout(800); await playMini(); await p.waitForTimeout(1200);
      const run = await ev(() => { const ch = window.__vita.chase(); return { chase: !!ch, stun: ch && ch.stun > 0, panel: !!T.panel() }; });
      check('"run" turns into a real chase (officers still there, you broke free), not a teleport or a dice roll', run.chase && !run.panel, run);
      const before = await ev(() => { const pl = window.__vita.player(); return { x: pl.x, z: pl.z }; });
      // running: holding W/Shift for real at ~1 fps would take minutes; the player is moved 90 m away (setup), the chase logic decides
      await ev(([x, z]) => { const pl = window.__vita.player(); pl.x = x + 90; pl.z = z; }, [before.x, before.z]); await step(4, .1);
      const lost = await ev(cid => ({ chase: !!window.__vita.chase(), ev: window.__vita.S.cases.find(c => c.id === cid).ev, open: !window.__vita.S.cases.find(c => c.id === cid).closed }), W0.cs);
      check('outrunning them ends the chase; the case stays open and running counted against you', !lost.chase && lost.open && lost.ev > 20, lost);
      let again = 0; for (let k = 0; k < 6; k++) { await step(5, .25); if (await panelOpen()) again++; } check('no stale prompt from the officers you outran (negative)', again === 0, again); }
    await ev(() => { const v = window.__vita; v.S.waitingArrest = false; v.S.warrant = null; for (const c of v.S.cases) c.closed = true; });
  }

  // --------------------------------------------------------------------------------------------------------------
  if (touch) {
    // environment readiness, not game behaviour: right after boot the software renderer is still compiling shaders and the
    // page's own timers (the swing and square-up use setTimeout) run tens of seconds late. A phone has no such start-up
    // stall, so wait until a 50 ms timer fires within 1.5 s three times running (max 5 minutes), and log what was measured.
    { const lat = []; let ok = 0; for (let k = 0; k < 150 && ok < 3; k++) { const ms = await ev(() => new Promise(r => { const t0 = performance.now(); setTimeout(() => r(Math.round(performance.now() - t0)), 50); })); lat.push(ms); ok = ms < 1500 ? ok + 1 : 0; if (ok < 3) await p.waitForTimeout(1000); }
      console.log(`${ts()}     timer latency at start (ms, 50 expected): ${JSON.stringify(lat)}`); }
    section('Phone: a fight minigame through touch, landscape → rotated to portrait mid-game → finished');
    await bench(13); let sp = await spot(); await goTo(sp.x, sp.z, sp.rot); await step(1); await ev(() => T.clearAround(25));
    await ev(() => { const c = T.civ(c => T.fighters.includes(c.profile) && c.profile !== 'Bruiser'); window._F = { c, w: T.put(c, 1.1, true) }; });
    // at ~1 fps the game's own short timers (the swing, the square-up) are delayed by the software renderer: wait up to 60 s, as a player would
    await hitKey(); let m = null; for (let k = 0; k < 60 && !m; k++) { await p.waitForTimeout(1000); m = await ev(() => T.mg()); }
    check('tapping Fight next to a hothead starts the fight minigame', !!m, m ? m.title : await ev(() => ({ touchCls: document.getElementById('touch').className, why: T.why(window._F.c.id), profile: window._F.c.profile, tFight: T.rectOf(document.getElementById('tFight')) })));
    if (m) { const fitL = await ev(() => T.fit('#mgBox h3, #mgBox .seq, #mgBox [data-d], #mgSkip'));
      check('landscape: every minigame control is fully on screen and not covered', fitL.every(e => e.inView && e.top), fitL.filter(e => !e.inView || !e.top).map(e => e.s));
      let before = null; await playMini(async (n, mm) => { if (n === 2) { before = await ev(() => T.mg()); await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(1500); return true; } });
      const after = await ev(() => T.mg());
      check('rotating mid-game keeps the same minigame: same sequence, same progress, one instance', after && before && after.seq === before.seq && after.score === before.score && after.boxes === 1, { before, after });
      const fitP = await ev(() => T.fit('#mgBox h3, #mgBox .seq, #mgBox [data-d], #mgSkip')); check('portrait: every minigame control is on screen', fitP.every(e => e.inView && e.top), fitP.filter(e => !e.inView || !e.top).map(e => e.s));
      const n = await playMini(); const done = await ev(() => !T.mg()); check(`the minigame finished by tapping the on-screen pad (${n} more taps)`, done); }
    await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(1200);

    section('Phone, landscape: an officer\'s arrest stop and a door panel are fully usable');
    await bench(13); sp = await spot(); await goTo(sp.x + 20, sp.z, sp.rot); await step(1); await ev(() => T.clearAround(30));
    await ev(() => { const v = window.__vita; const o = v.walkers.pickOfficer(); const w = T.put(o, 1.15, false, { ...o.look, ...v.P.COP_LOOK }); window._C = { o, w }; });
    console.log(`${ts()}     before the punch: ${JSON.stringify(await ev(() => { const ch = window.__vita.chase(); return ch && { why: ch.why, cs: ch.cs.map(c => c.id + ':' + c.kind), lead: ch.w ? ch.w.cit.id : 'car' }; }))}`);
    await hitKey(); let st = null; for (let k = 0; k < 60 && !st; k++) { await p.waitForTimeout(700); await step(.3, .1); st = await panelOpen(); }
    check('punching an officer (touch) brings the stop', !!st, st && st.title);
    if (st) { const fit = await ev(() => T.fit('#panel .opts button')); check('landscape: every option of the stop is on screen and tappable', fit.length >= 3 && fit.every(e => e.inView && e.top), fit.map(e => [e.s, e.inView, e.top]));
      await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(1500); const fitP = await ev(() => T.fit('#panel .opts button')); const offP = fitP.filter(e => !e.inView || !e.top); check('rotated to portrait with the panel open: still all on screen', fitP.length >= 3 && offP.length === 0, offP.length ? await ev(o => ({ off: o, panel: T.panel() && T.panel().title, vp: [innerWidth, innerHeight], chase: !!window.__vita.chase(), d: window._C && Math.round(Math.hypot(window._C.w.px - window.__vita.player().x, window._C.w.pz - window.__vita.player().z) * 10) / 10 }), offP) : fitP.length);
      await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(1500);
      const r = await ev(() => T.btn('Go quietly')); await p.touchscreen.tap(r.x, r.y); await p.waitForTimeout(1500); await settle(); /* the arrest fades out and skips time: at ~1 fps that takes a while */
      const a = await ev(() => ({ chase: !!window.__vita.chase(), rec: window.__vita.S.record.map(r => r.what).slice(-1)[0], panel: T.panel() && T.panel().title, d: window._C && Math.round(Math.hypot(window._C.w.px - window.__vita.player().x, window._C.w.pz - window.__vita.player().z) * 10) / 10, fade: document.getElementById('fade').className, notes: [...document.querySelectorAll('#notes > *, #toast > *')].slice(-3).map(n => n.textContent.slice(0, 80)) })); check('tapping "Go quietly" surrenders: arrested, no chase left', !a.chase && /police officer/i.test(a.rec || ''), a); }
    await bench(13); const door = await ev(() => { const v = window.__vita; const L = v.M.lots.find(l => l.kind === 'res' && l.type === 'apartment' && l.door && l.id !== v.S.home && l.id !== v.S.couch); return { x: L.door.x + L.door.nx * 1.2, z: L.door.z + L.door.nz * 1.2, rot: Math.atan2(-L.door.nx, -L.door.nz) }; });
    await goTo(door.x, door.z, door.rot); await p.waitForTimeout(800); const use = await ev(() => T.rectOf(document.querySelector('#tAct [data-t=e]'))); await p.touchscreen.tap(use.x, use.y); await p.waitForTimeout(1200);
    let dp = await panelOpen(); check('tapping Use at a stranger\'s door opens its panel', dp && dp.btns.some(b => /Knock/.test(b)), dp && dp.btns);
    if (dp) { for (const vp of [{ width: 844, height: 390 }, { width: 390, height: 844 }, { width: 667, height: 375 }]) { await p.setViewportSize(vp); await p.waitForTimeout(1200); const f = await ev(() => T.fit('#panel .opts button, #panel h3')); check(`${vp.width}×${vp.height}: the door panel fits and every option is tappable`, f.every(e => e.inView && e.top), f.filter(e => !e.inView || !e.top).map(e => e.s)); }
      const lv = await ev(() => T.btn('Leave')); await p.touchscreen.tap(lv.x, lv.y); await p.waitForTimeout(600); check('Leave closes it', !(await panelOpen())); }
  }
  return p;
}

(async () => {
  const errs0 = [];
  if (ONLY !== 'mobile') { section('DESKTOP (keyboard + mouse), 960×540');
    let { b, p, errs } = await limit(boot({ viewport: { width: 960, height: 540 } }), 400, 'desktop boot');
    try { p = await limit(suite(p, false, errs), 3000, 'desktop suite'); } catch (e) { check('desktop suite completed without error', false, e.message.slice(0, 300)); }
    check('no page errors (desktop)', errs.filter(e => !/favicon|404/.test(e)).length === 0, errs.slice(0, 3).join(' | ').slice(0, 600)); await b.close(); }
  if (ONLY !== 'desktop') { section('PHONE (touch), 844×390 landscape and 390×844 portrait');
    let { b, p, errs } = await limit(boot({ viewport: { width: 844, height: 390 }, page: { hasTouch: true, isMobile: true, deviceScaleFactor: 1 } }), 400, 'mobile boot');
    const isTouch = await p.evaluate(() => document.body.classList.contains('touch')); check('the game is in touch mode', isTouch);
    try { p = await limit(suite(p, true, errs), 1800, 'mobile suite'); } catch (e) { check('mobile suite completed without error', false, e.message.slice(0, 300)); }
    check('no page errors (phone)', errs.filter(e => !/favicon|404/.test(e)).length === 0, errs.slice(0, 3).join(' | ').slice(0, 600)); await b.close(); }
  console.log(`\n${ts()} ${pass} passed, ${fail} failed${fail ? ': ' + fails.join('; ') : ''}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FATAL', e.message); process.exit(2); });
