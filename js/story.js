// VITA — onboarding & goals: the "First Day" guided mission line (GTA-style objectives, calls, world beacon)
// and Sims-style rolling Wants that always give the player something to do.
import * as THREE from 'three';
import * as M from './map.js';
import * as Sim from './sim.js';
import { citizens } from './people.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let G = null; // game API
let S = null;

// ---------- Beacon (world marker + floating label) ----------
const beacon = new THREE.Group();
{ const col = new THREE.MeshBasicMaterial({ color: 0xffd25e, transparent: true, opacity: .28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 70, 24, 1, true), col); pillar.position.y = 35; beacon.add(pillar);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.9, 40), new THREE.MeshBasicMaterial({ color: 0xffd25e, transparent: true, opacity: .8, depthWrite: false, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = .08; beacon.add(ring);
  beacon.userData.ring = ring; beacon.visible = false; }
let target = null; // {x,z,label,r}
function setTarget(x, z, label, r = 6) { target = { x, z, label, r }; beacon.position.set(x, 0, z); if (S) S.gps = { x, z, label }; G.resetRoute(); }
function clearTarget() { target = null; beacon.visible = false; $('beaconLbl').classList.add('hide'); if (S && S.gps) { S.gps = null; G.resetRoute(); } }

// ---------- UI bits ----------
let bannerT = 0;
export function banner(sub, title, reward) { $('bnS').textContent = sub; $('bnT').textContent = title; $('bnR').textContent = reward || ''; const b = $('banner'); b.classList.remove('hide'); b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; bannerT = performance.now() + 3400; G.sfx('pass'); }
function setObjective(head, title, detail) { const o = $('obj'); if (!title) { o.classList.add('hide'); return; } $('oH').textContent = head; $('oT').textContent = title; $('oD').textContent = detail || ''; o.classList.remove('hide'); }
function setTip(html) { const t = $('tip'); if (!html) { t.classList.add('hide'); return; } t.innerHTML = html; t.classList.remove('hide'); }
// A phone call: lines play one by one; last line shows choices.
function call(who, sub, lines, choices) { return new Promise(res => { const c = $('call'); $('callWho').textContent = who; $('callSub').textContent = sub; $('callAv').textContent = who.split(' ').map(w => w[0]).join('').slice(0, 2); c.classList.remove('hide'); G.sfx('ring'); let i = 0;
  const show = () => { $('callLine').textContent = lines[i]; const last = i === lines.length - 1; const btns = last ? choices : [{ label: 'Next', v: null }]; $('callBtns').innerHTML = btns.map((b, k) => `<button data-k="${k}" class="${k ? 'ghost' : ''}">${esc(b.label)}</button>`).join('');
    $('callBtns').querySelectorAll('button').forEach(b => b.onclick = () => { G.sfx('click'); if (!last) { i++; show(); } else { c.classList.add('hide'); res(btns[+b.dataset.k].v); } }); };
  show(); }); }

// ---------- First Day ----------
const touch = () => G.isTouch;
const K = (key, word) => touch() ? `<b>${word}</b>` : `<span class="k">${key}</span>`;
function guide() { const id = S.contacts.find(i => citizens[i].rel === 'family') ?? S.contacts[0]; return id != null ? { name: citizens[id].name, sub: citizens[id].rel === 'family' ? 'Family' : citizens[id].rel === 'partner' ? 'Partner' : 'Friend' } : { name: 'Dee Marsh', sub: 'Harbor Light caseworker' }; }
function nearCorner() { const p = G.player(); let best = null, bd = 1e9; for (const k of M.nodesNear(p.x, p.z, 0, 200)) { const [x, z] = M.parseNode(k); const d = Math.hypot(x - p.x, z - p.z); if (d > 22 && d < bd) { bd = d; best = { x, z }; } } return best; }
function nearestFood() { const p = G.player(); return M.nearestLot(p.x, p.z, L => ['fastfood', 'cafe', 'diner'].includes(L.type) && M.openNow(L, Sim.hourOf())) || M.nearestLot(p.x, p.z, L => ['fastfood', 'cafe', 'diner'].includes(L.type)); }
const homeLot = () => S.home >= 0 ? M.lots[S.home] : S.couch >= 0 ? M.lots[S.couch] : M.lots.find(L => L.type === 'shelter');

const STEPS = [
  { // 0: get your bearings
    start() { const c = nearCorner(); setTarget(c.x, c.z, 'The corner', 7); setObjective('First Day · 1 of 6', 'Get your bearings', 'Walk to the gold marker at the corner.');
      setTip(touch() ? 'Push the <b>left stick</b> to walk, all the way to run. <b>Drag</b> anywhere to look around, <b>pinch</b> to zoom.' : `${K('W A S D', '')} move · ${K('Shift', '')} run · <b>drag the mouse</b> to look · <b>wheel</b> to zoom. The gold line on your minimap is the route.`); },
    on(e) { return e === 'arrive'; } },
  { // 1: phone
    start() { clearTarget(); setObjective('First Day · 2 of 6', 'Check your phone', 'Everything in Sterling runs through it.'); setTip(`Open your phone with ${K('P', 'Phone')}. Jobs, apartments, the bank, Drift rides, your contacts and Loop all live here. Close it with ${K('Esc', 'Close')}.`); },
    on(e) { return e === 'phone'; } },
  { // 2: eat
    start() { const L = nearestFood(); setTarget(L.door.x, L.door.z, L.name, 4); this.L = L; setObjective('First Day · 3 of 6', `Grab food at ${L.name}`, 'Hunger is dropping. Go in and order something.');
      setTip(`Those bars under your map are your <b>needs</b>: hunger, energy, hygiene, social, fun, warmth. Let them bottom out and your mood, health and work suffer. At the door press ${K('E', 'Use')}, then walk to the counter.`); },
    on(e, d) { if (e === 'enter' && d.id === this.L.id) { clearTarget(); setTip(`Walk up to the counter and press ${K('E', 'Use')} to order.`); } return e === 'ate'; } },
  { // 3: talk
    start() { clearTarget(); setObjective('First Day · 4 of 6', 'Meet somebody', 'Every person here has a name, a schedule and a memory.'); setTip(`Walk up to anyone and press ${K('F', 'Talk')}. Small talk builds <b>Affection</b>; keeping your word builds <b>Trust</b>. Get a number and they show up in Contacts.`); },
    on(e) { return e === 'talk'; } },
  { // 4: work
    start() { const j = S.jobs[0]; if (j && j.venue >= 0) { const L = M.lots[j.venue]; this.L = L; setTarget(L.door.x, L.door.z, L.name, 4); setObjective('First Day · 5 of 6', `Find your job at ${L.name}`, `${Sim.jobDef(j).ladder[j.level]} · shifts start ${j.start}:00`);
        setTip(`Shifts start at <b>${j.start}:00</b>. Be inside on time and use the work station: play the shift for better pay and skill, or work it straight. Three no-shows and you're fired. Speed up time with the <b>6×</b> and <b>30×</b> buttons.`); }
      else { this.L = null; setObjective('First Day · 5 of 6', 'Line up some work', 'Phone → Jobs. Pick a listing and go interview.'); setTip('Open <b>Phone → Jobs</b>. Tap a listing to set your GPS, go there and ask about the job inside. Rent is due on the 1st.'); } },
    on(e, d) { return this.L ? (e === 'enter' && d.id === this.L.id) : e === 'hired'; } },
  { // 5: home
    start() { const L = homeLot(); this.L = L; setTarget(L.door.x, L.door.z, S.home >= 0 ? 'Home' : L.name, 4); setObjective('First Day · 6 of 6', 'Head home', S.home >= 0 ? L.name + ', ' + L.district : 'A bed for tonight.');
      setTip(`Too far to walk? Your phone's <b>Drift</b> app gets you a ride, the <b>El</b> stations run across town${S.car ? ', or take your car: walk up to it and press ' + K('E', 'Use') : ''}. Or break into a car. Sterling won't stop you, but the cops might.`); },
    on(e, d) { return e === 'enter' && d.id === this.L.id; } },
];

async function startStep(n) { S.tut.step = n; const st = STEPS[n]; if (!st) return finishTutorial(); st.start(); G.save(); }
async function complete() { const n = S.tut.step; G.sfx('ok'); banner('OBJECTIVE COMPLETE', STEPS[n] ? ['Bearings', 'Connected', 'Fed', 'First contact', 'Working life', 'Home'][n] : ''); setTip(null);
  if (n === 1) { await wait(1400); const g = guide(); await call(g.name, g.sub, ['See? Phone\'s your whole life here. Now eat something. You look like you skipped breakfast.', 'There\'s a spot close by. I marked it for you.'], [{ label: 'On it', v: 1 }]); }
  if (n === 3) { await wait(1400); const g = guide(); await call(g.name, g.sub, ['People here remember everything. Be decent and doors open. Cross them and they\'ll talk to the police, or come find you themselves.', S.jobs[0] ? 'Now go see where you work, so you\'re not late tomorrow.' : 'Now: money. You need work before the 1st.'], [{ label: 'Got it', v: 1 }]); }
  startStep(n + 1); }
async function finishTutorial() { clearTarget(); setObjective(null); setTip(null); S.tut.done = true; banner('FIRST DAY', 'Welcome to Port Sterling', 'Wants unlocked: they lift your mood, not your wallet'); G.save();
  await wait(2600); const g = guide(); await call(g.name, g.sub, ['You made it through day one. Most don\'t think about day two.', 'Rent hits on the 1st at 9 AM. Keep working, keep people close, and figure out what you want from this city. Your Wants are top left. Chase them.'], [{ label: 'Hang up', v: 1 }]);
  rollWants(); }
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---------- Wants (Sims-style rolling goals) ----------
const DISTRICTS = ['The Exchange', 'Morrow', 'Ash Courts', 'Sterling Quay', 'Crown Island', 'North Borough', 'Arcadia', 'Lumen Hills', 'Sable Key', 'Southworks'];
const WANTS = [
  { id: 'eat', text: 'Eat a proper meal', ev: 'ate', cash: 0, boost: { fun: 10 } },
  { id: 'talk3', text: 'Talk with 3 people', ev: 'talk', n: 3, cash: 0, boost: { social: 20 } },
  { id: 'shift', text: 'Work a full shift', ev: 'shift', cash: 0, when: s => s.jobs.length },
  { id: 'job', text: 'Get hired somewhere', ev: 'hired', cash: 0, when: s => !s.jobs.length },
  { id: 'el', text: 'Ride the El', ev: 'el', cash: 0, boost: { fun: 8 } },
  { id: 'loop', text: 'Post something on Loop', ev: 'loop', cash: 0, boost: { social: 10 } },
  { id: 'gym', text: 'Work out at a gym', ev: 'act:train', cash: 0, boost: { fun: 6 } },
  { id: 'drink', text: 'Have a drink at a bar', ev: 'act:drink', cash: 0, boost: { social: 12, fun: 8 } },
  { id: 'cut', text: 'Get a fresh haircut', ev: 'act:barber', cash: 0, boost: { fun: 6 } },
  { id: 'cook', text: 'Cook a meal at home', ev: 'act:cook', cash: 0, boost: { fun: 6 } },
  { id: 'sleep', text: 'Get a full night\'s sleep', ev: 'slept', cash: 0, boost: { fun: 5 } },
  { id: 'drive', text: 'Take a drive', ev: 'drive', cash: 0, when: s => s.car },
  { id: 'dance', text: 'Dance at a club', ev: 'act:dance', cash: 0, boost: { fun: 15 } },
  { id: 'earn', text: 'Earn $300', ev: 'earned', n: 300, cash: 0 },
  { id: 'visit', text: 'Visit {d}', ev: 'district', cash: 0, boost: { fun: 8 } },
];
const NEED_NAME = { fun: 'Fun', social: 'Social', energy: 'Energy', food: 'Food', hygiene: 'Hygiene', warmth: 'Warmth' };
function boostText(d) { const b = Object.assign({ fun: 5 }, d.boost || {}); return Object.entries(b).map(([k, v]) => `+${v} ${NEED_NAME[k] || k}`).join(' · '); }
function rollWants() { S.wants = S.wants || []; const have = new Set(S.wants.map(w => w.id));
  while (S.wants.length < 3) { const pool = WANTS.filter(w => !have.has(w.id) && (!w.when || w.when(S))); if (!pool.length) break; const w = pool[(Math.random() * pool.length) | 0]; const inst = { id: w.id, p: 0 }; if (w.id === 'visit') { const [r, c] = M.toCell(G.player().x, G.player().z); const here = M.districtName(r, c); inst.d = DISTRICTS.filter(d => d !== here)[(Math.random() * 9) | 0]; } S.wants.push(inst); have.add(w.id); }
  drawWants(); }
function drawWants() { const el = $('wants'); if (!S.tut || !S.tut.done || !S.wants) { el.classList.add('hide'); return; } el.classList.remove('hide');
  el.onclick = e => { if (e.target.closest('h6')) el.classList.toggle('flip'); }; el.innerHTML = `<h6>Wants<span class="cnt">${S.wants.filter(w => w.done).length}/${S.wants.length}</span><span class="car"></span></h6>${S.wants.map(w => { const d = WANTS.find(x => x.id === w.id); const txt = d.text.replace('{d}', w.d || ''); return `<div class="want ${w.done ? 'done' : ''}"><i></i><span>${esc(txt)}${d.n ? ` <small style="color:var(--mute)">${d.id === 'earn' ? '$' + Math.min(d.n, Math.round(w.p)) : Math.min(d.n, w.p) + '/' + d.n}</small>` : ''}</span><em>${boostText(d).split(' · ')[0]}</em></div>`; }).join('')}`; }
function wantEvent(e, data) { if (!S.wants) return; let changed = false;
  for (const w of S.wants) { if (w.done) continue; const d = WANTS.find(x => x.id === w.id); if (!d) continue; let hit = false;
    if (d.ev === e) { if (d.id === 'visit') hit = data === w.d; else if (d.id === 'earn') { w.p += data; hit = w.p >= d.n; changed = true; } else if (d.n) { w.p++; hit = w.p >= d.n; changed = true; } else hit = true; }
    if (hit) { w.done = true; changed = true; for (const k in d.boost || {}) S.needs[k] = Math.min(100, S.needs[k] + d.boost[k]); banner('WANT FULFILLED', d.text.replace('{d}', w.d || ''), boostText(d)); G.feed({ who: 'You', text: `Did it: ${d.text.replace('{d}', w.d || '').toLowerCase()}.` });
      (G.later || ((sec, fn) => setTimeout(fn, sec * 1000)))(2.5, () => { S.wants = S.wants.filter(x => x !== w); rollWants(); }); } } // simulation time (DEC-006): waits through pause
  if (changed) drawWants(); }

// ---------- Public ----------
export function init(api) { G = api; G.scene.add(beacon); }
export function begin(state, fresh) { S = state; clearTarget(); setObjective(null); setTip(null); $('call').classList.add('hide');
  if (fresh) { S.tut = { step: 0 }; setTimeout(async () => { const g = guide(); const first = S.name.split(' ')[0];
      const v = await call(g.name, g.sub, [`${first}! You made it to Sterling. Cold, huh?`, `First day's the hardest. I'll talk you through it: where to eat, how to make money, how not to get yourself in trouble.`], [{ label: 'Walk me through it', v: 'go' }, { label: 'I\'ve got this', v: 'skip' }]);
      if (v === 'skip') { S.tut.done = true; S.tut.step = 99; banner('ON YOUR OWN', 'Port Sterling', 'Wants unlocked'); rollWants(); } else startStep(0); }, 900); }
  else if (!S.tut) { S.tut = { step: 99, done: true }; rollWants(); }
  else if (!S.tut.done) startStep(S.tut.step);
  else rollWants(); }
let last = null, lastLedger = 0, lastDistrict = '';
export function ev(e, data) { if (!S || !S.tut) return; if (!S.tut.done && STEPS[S.tut.step] && STEPS[S.tut.step].on(e, data)) complete(); if (S.tut.done) wantEvent(e, data); }
export function update(dt) { if (!S) return;
  if (bannerT && performance.now() > bannerT) { bannerT = 0; $('banner').classList.add('hide'); }
  // derived events from state changes
  const p = G.player(); const inside = G.interior(); const n = S.needs; if (last) { if (n.hunger - last.hunger > 9) ev('ate'); if (n.energy - last.energy > 35) ev('slept'); if (S.money > last.money) ev('earned', S.money - last.money); if (S.money < last.money && inside && ['fastfood', 'cafe', 'diner', 'bar'].includes(inside.lot.type)) ev('ate'); if (S.jobs.length > last.jobs) ev('hired'); }
  if (last && S.ledger.length && S.ledger[0] !== last.led && /shift/i.test(S.ledger[0].what || '')) ev('shift');
  last = { hunger: n.hunger, energy: n.energy, money: S.money, jobs: S.jobs.length, led: S.ledger[0] };
  if (!inside) { const [r, c] = M.toCell(p.x, p.z); const dn = M.districtName(r, c); if (dn !== lastDistrict) { lastDistrict = dn; ev('district', dn); } }
  // beacon
  if (target && !inside) { beacon.visible = true; beacon.userData.ring.scale.setScalar(1 + Math.sin(performance.now() / 300) * .12);
    const d = Math.hypot(target.x - p.x, target.z - p.z); if (d < target.r) { ev('arrive', target); if (!target) return; }
    const v = new THREE.Vector3(target.x, 3.2, target.z).project(G.camera); const lbl = $('beaconLbl');
    if (v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1) { lbl.classList.remove('hide'); lbl.style.left = ((v.x + 1) / 2 * innerWidth) + 'px'; lbl.style.top = ((1 - v.y) / 2 * innerHeight) + 'px'; lbl.textContent = `${target.label} · ${d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km'}`; } else lbl.classList.add('hide'); }
  else { beacon.visible = false; $('beaconLbl').classList.add('hide'); } }
export const tutorialActive = () => S && S.tut && !S.tut.done;
