// The trade past the corner (design doc §42, built out on the designer's direction, Dec 6 2026: "you shouldn't be limited,
// you just have to know how to do it"). There is no ceiling — a corner, a crew, a block, a distributor, a city — and
// nothing new underneath: product is a physical count in physical places (on you, in a stash), crew are citizens with
// files and loyalty, the connect is a person you meet at the port, money is money, and the police answer is one slow
// case file built from what people say and what your money looks like. What keeps you free is knowing how:
// insulation (stop touching product), loyalty (pay your people), clean money (run it through a business you own),
// respect for other people's ground (sit down with the set), and spreading product so one raid can't take it all.
// Products: cannabis everywhere; the harder register (powder, rock, pills) is the mature setting, which the prototype
// ships ON by default so the whole game can be tested (design ruling, Dec 6 2026). Settings can turn it off.
// One hard line, unchanged: no selling to minors. Crew are adults; the simulation never generates a sale to a minor.
import { S, hooks, dayIndex, hourOf, earn, pay, addXp, bizForecast, fmtMoney, addEvidence } from './sim.js';
import { citizens } from './people.js';
import * as M from './map.js';
import * as N from './nemesis.js';
import * as GG from './gangs.js';
import { rng, hash2 } from './rand.js';

export const mature = () => { try { return localStorage.getItem('vita_mature') !== '0'; } catch (e) { return true; } };
export function setMature(on) { try { localStorage.setItem('vita_mature', on ? '1' : '0'); } catch (e) {} }

// ---------- the products: who buys, at what, and how much attention it brings ----------
// price(w) / demand(w): w is the corner's district wealth (0 poor .. 1 rich). heat scales arrests; sev is the crime class.
export const PRODUCTS = {
  weed: { name: 'Cannabis', unit: 14, price: w => 30 + 55 * w, demand: w => 5 + 14 * (1 - w), heat: 1, sev: 2 },
  pills: { name: 'Pills', mature: true, unit: 11, price: w => 28 + 40 * w, demand: (w, nl) => 2 + 6 * w + (nl ? 6 : 0), heat: 1.3, sev: 3 },
  powder: { name: 'Powder', mature: true, unit: 70, price: w => 110 + 190 * w, demand: w => .8 + 9 * w * w, heat: 1.8, sev: 3 },
  rock: { name: 'Rock', mature: true, unit: 12, price: w => 24 + 20 * w, demand: w => 2 + 22 * Math.pow(1 - w, 1.5), heat: 2.4, sev: 4 },
};
export const KINDS = Object.keys(PRODUCTS);
export const kinds = () => KINDS.filter(k => !PRODUCTS[k].mature || mature());
const NIGHT = new Set(['Sable Key', 'Palma', 'The Exchange', 'Sterling Quay', 'Arcadia']); // where the clubs are: pills move there

// on you: cannabis keeps its old place (S.misc.stash); the rest ride in S.misc.carry
export const carried = k => k === 'weed' ? (S.misc.stash || 0) : ((S.misc.carry || {})[k] || 0);
export function addCarry(k, n) { if (k === 'weed') S.misc.stash = Math.max(0, (S.misc.stash || 0) + n); else { S.misc.carry = S.misc.carry || {}; S.misc.carry[k] = Math.max(0, (S.misc.carry[k] || 0) + n); } }
export const carryTotal = () => KINDS.reduce((a, k) => a + carried(k), 0);

export function E() { if (!S.emp) S.emp = { connect: -1, stashes: [], crew: [], owed: 0, owedDue: 0, cutOff: false, deals: {}, week: [], washed: [], unexplained: 0, file: 0, moved: 0, lt: -1, touched: -99, lastEv: 0, raided: -99, mktWeek: -1, asked: -1, taxed: {}, sales: [] };
  const e = S.emp; for (const s of e.stashes) if (!s.u) { s.u = { weed: s.units || 0 }; delete s.units; } e.sales = e.sales || []; return e; }

// ---------- the market: each product's week (a port seizure spikes it, a flood craters it) ----------
export function market(day = dayIndex(), k = 'weed') { const R = rng(hash2(Math.floor(day / 7), 911 + KINDS.indexOf(k) * 37)); const r = R(); return r < .17 ? { f: 1.5, why: 'seizure' } : r > .86 ? { f: .75, why: 'flood' } : { f: .9 + R() * .2, why: '' }; }
export const SIZES = [{ n: 25, off: 1, need: 'first buy' }, { n: 100, off: .9, need: 'the connect trusts you a little' }, { n: 500, off: .8, need: 'a stash and a crew of 2+' }, { n: 2000, off: .7, need: 'a crew of 5+ and a connect who trusts you' }];
export function sizeOk(i) { const e = E(), c = citizens[e.connect]; if (!c) return false; const crew = e.crew.filter(m => !m.gone).length;
  return i === 0 || i === 1 && c.trust >= 15 || i === 2 && e.stashes.length && crew >= 2 || i === 3 && crew >= 5 && c.trust >= 55; }
export function unitPrice(i, day, k = 'weed') { return Math.round(PRODUCTS[k].unit * market(day, k).f * SIZES[i].off * 100) / 100; }
export const streetPrice = (k, w, day = dayIndex()) => { const mk = market(day, k); return Math.round(PRODUCTS[k].price(w) * (mk.why === 'seizure' ? 1.25 : mk.why === 'flood' ? .85 : 1)); };

// ---------- standing: a title read from the street value moved in the last seven days (a word, not a meter) ----------
export const TITLES = [[0, 'Nobody yet'], [1, 'Corner'], [2500, 'Crew'], [12000, 'Block'], [50000, 'Distributor'], [160000, 'Kingpin']];
export function value7() { const d = dayIndex(); return E().week.filter(w => w.d > d - 7).reduce((a, w) => a + (w.v || 0), 0); }
export function volume7() { const d = dayIndex(); return E().week.filter(w => w.d > d - 7).reduce((a, w) => a + w.n, 0); }
export function title() { const v = value7(); let t = TITLES[0][1]; for (const [n, s] of TITLES) if (v >= n) t = s; return t; }
function moved(n, v, k) { const e = E(), d = dayIndex(); const w = e.week.find(x => x.d === d); if (w) { w.n += n; w.v = (w.v || 0) + v; } else e.week.push({ d, n, v }); e.week = e.week.filter(x => x.d > d - 30); e.moved += n;
  if (k) { const s = e.sales.find(x => x.d === d && x.k === k); if (s) s.n += n; else e.sales.push({ d, k, n }); e.sales = e.sales.filter(x => x.d > d - 8); } }
export function soldByHand(price, k = 'weed') { const e = E(); moved(1, price, k); e.touched = dayIndex(); e.unexplained += price * .5; } // your own corner sales
const daily = k => Math.max(0, E().sales.filter(x => x.k === k && x.d > dayIndex() - 7).reduce((a, x) => a + x.n, 0) / 7);

// ---------- the file: one slow case, built only by what happens (no clock that fills by itself) ----------
function file() { const e = E(); let c = S.cases.find(x => x.id === e.file && !x.closed);
  if (!c) { c = { id: S.cases.length + 1, kind: 'Narcotics conspiracy', sev: 4, slow: true, day: dayIndex(), where: 'the street', district: 'Port Sterling', closed: false, named: true, desc: '', descText: '', t: S.t }; addEvidence(c, 0, 'file opened'); S.cases.push(c); e.file = c.id; } return c; }
export function evidence(n, why) { if (n <= 0) return; const c = file(); addEvidence(c, n, 'conspiracy: ' + why); E().lastEv = dayIndex(); (c.notes = c.notes || []).push(why); if (c.notes.length > 12) c.notes.shift(); }
export function fileEv() { const c = S.cases.find(x => x.id === E().file && !x.closed); return c ? c.ev : 0; }
const insulated = () => { const e = E(); return e.lt >= 0 && dayIndex() - e.touched > 14; };
export const isInsulated = insulated; // a lieutenant runs it and your hands have been clean for two weeks

// ---------- stashes ----------
export const stashOf = (s, k) => s.u[k] || 0;
export const stashUnits = (k) => E().stashes.reduce((a, s) => a + (k ? stashOf(s, k) : KINDS.reduce((b, kk) => b + stashOf(s, kk), 0)), 0);
export function stashRent(L) { const w = M.ZONES[L.zone]?.wealth ?? .4; return Math.round(350 + w * 1500); }
export function rentStash(L, home = false) { const e = E(); if (e.stashes.some(s => s.lot === L.id)) return null; const s = { lot: L.id, u: {}, home, rent: home ? 0 : stashRent(L), paid: dayIndex() }; if (!home) pay(s.rent, `Rent — ${L.name} (a spare apartment)`); e.stashes.push(s); return s; }
function draw(k, n) { let left = n; for (const s of [...E().stashes].sort((a, b) => stashOf(b, k) - stashOf(a, k))) { const q = Math.min(stashOf(s, k), left); s.u[k] = stashOf(s, k) - q; left -= q; if (!left) break; } return n - left; }
function addToStash(k, n) { const e = E(); if (!e.stashes.length) return false; const s = [...e.stashes].sort((a, b) => (a.home - b.home) || stashOf(a, k) - stashOf(b, k))[0]; s.u[k] = stashOf(s, k) + n; return true; }
export function drop(s) { for (const k of KINDS) { const n = carried(k); if (n) { s.u[k] = stashOf(s, k) + n; addCarry(k, -n); } } }
export function take(s, k, n = 10) { const q = Math.min(n, stashOf(s, k)); s.u[k] = stashOf(s, k) - q; addCarry(k, q); return q; }

// ---------- the connect ----------
export function pickConnect() { const pool = citizens.filter(c => c.alive && !c.jailed && !c.gang && c.job !== 'officer' && c.age >= 30 && c.age <= 62 && (c.wealth || 0) >= .45 && !S.contacts.includes(c.id));
  const c = pool[(Math.random() * pool.length) | 0] || citizens.find(c => c.alive && c.age >= 30 && !c.gang); return c; }
export function introduce(by) { const e = E(), c = pickConnect(); if (!c) return null; e.connect = c.id; e.introBy = by.id; c.met = true; c.num = true; c.trust = Math.max(c.trust, 5); if (!S.contacts.includes(c.id)) S.contacts.push(c.id); return c; }
export const port = () => M.lots.find(L => L.type === 'port') || M.lots.find(L => L.district === 'Iron Reach' && L.door);
export const meetOpen = (h = hourOf()) => h >= 22 || h < 2;
export function buy(i, front = false, k = 'weed') { const e = E(), c = citizens[e.connect], d = dayIndex(), n = SIZES[i].n, cost = Math.round(n * unitPrice(i, d, k));
  if (front) { e.owed += Math.round(cost * 1.15); e.owedDue = d + 7; } else pay(cost, 'Cash'); c.trust = Math.min(100, c.trust + (front ? 2 : 4)); e.touched = d; addCarry(k, n);
  if (n >= 100) evidence(.15 * Math.log2(n / 50) * PRODUCTS[k].heat, `a ${n}-package pickup`); return { n, cost }; }
export function payOwed() { const e = E(), c = citizens[e.connect]; if (!e.owed || S.money < e.owed) return false; pay(e.owed, 'Cash'); e.owed = 0; e.cutOff = false; if (c) c.trust = Math.min(100, c.trust + 8); return true; }

// ---------- using: every product sits on the intoxication curve, with its own shape (doc §42 "Using") ----------
// returns the effects for game.js to apply to needs; the habit is a fact in your file that the day reads
export const USE = {
  weed: { intox: [.4, 1.3], fun: 14, energy: -5, social: 0, habit: .3, crash: 0, cond: 0 },
  pills: { intox: [.6, 1.4], fun: 18, energy: -10, social: 4, habit: 1, crash: 0, cond: -.03 },
  powder: { intox: [.4, 1.2], fun: 15, energy: 25, social: 12, habit: 1.5, crash: 35, cond: -.05 },
  rock: { intox: [.8, 1.8], fun: 26, energy: 15, social: -4, habit: 2.6, crash: 45, cond: -.15 },
};
export function use(k) { const u = USE[k], h = S.misc.habit = S.misc.habit || {}; const tol = 1 / (1 + (h[k] || 0) * .15); // tolerance: the same dose does less
  const dose = (u.intox[0] + Math.random() * (u.intox[1] - u.intox[0])) * (k === 'weed' ? 1 : .8 + Math.random() * .7); // the street bag is a range, not a label
  S.intox += dose; h[k] = (h[k] || 0) + u.habit; S.misc.lastUse = { k, t: S.t }; if (u.crash) S.misc.crash = { t: S.t + 150 + Math.random() * 90, n: u.crash };
  S.stats.Condition = Math.max(1, S.stats.Condition + u.cond); const over = S.intox > 3.4 && k !== 'weed';
  return { fun: u.fun * tol, energy: u.energy * tol, social: u.social * tol, strong: dose > u.intox[1] * .95, over }; }
export function habitTick() { const h = S.misc.habit; if (!h) return null; let worst = null;
  for (const k of KINDS) { if (!h[k]) continue; const using = S.misc.lastUse && S.misc.lastUse.k === k && S.t - S.misc.lastUse.t < 1440; h[k] = Math.max(0, h[k] - (using ? .1 : .35)); if (h[k] > 4 && !using && (!worst || h[k] > h[worst])) worst = k; }
  if (worst) { S.stats.Condition = Math.max(1, S.stats.Condition - .06 * Math.min(3, h[worst] / 4)); S.needs.fun = Math.max(0, S.needs.fun - 12); S.needs.energy = Math.max(0, S.needs.energy - 8); return worst; } return null; }

// ---------- crew ----------
const ROLE_YES = { hustler: .85, unemployed: .6, unhoused: .5, gig: .45, worker: .22, student: .2 };
export const canAsk = c => c.alive && !c.jailed && c.age >= 18 && c.met && !c.gang && c.role !== 'owner' && c.role !== 'retired' && E().connect >= 0 && !E().crew.some(m => m.cid === c.id && !m.gone) && c.id !== E().connect && c.id !== S.partner;
export function recruit(c, x, z) { const e = E(); if (!canAsk(c)) return { ok: false, line: '"Nah."' };
  if (c.job === 'officer') { if (Math.random() < .4) { evidence(3, 'you tried to put an undercover on'); return { ok: true, line: '"Say less. I\'m in."', m: addCrew(c, x, z, true) }; } evidence(1.5, 'you asked a police officer to sell for you'); return { ok: false, line: '"You know what I do for a living, right?"' }; }
  if (['Protector', 'Stoic'].includes(c.profile)) { c.trust -= 15; if (Math.random() < .4) evidence(1, 'someone you asked to sell reported it'); return { ok: false, line: '"Don\'t ever ask me that again."' }; }
  const p = (ROLE_YES[c.role] ?? .3) + c.trust / 120 + (S.skills.Social || 0) * .03 + (['Wildcard', 'Hothead'].includes(c.profile) ? .15 : 0);
  if (Math.random() > p) { c.trust -= 4; return { ok: false, line: c.role === 'worker' ? '"I got a job. I\'m good."' : '"Not right now."' }; }
  return { ok: true, line: '"Bet. When do I start?"', m: addCrew(c, x, z) }; }
function addCrew(c, x, z, cop = false) { const [r, cc] = M.toCell(x, z); const m = { cid: c.id, r, c: cc, district: M.districtName(r, cc), cut: .3, loy: Math.min(90, 45 + c.trust / 3), since: dayIndex(), out: 0, log: [], cop, wasRole: c.role };
  E().crew.push(m); c.role = 'hustler'; c.work = -1; return m; }
export function setCorner(m, x, z) { const [r, c] = M.toCell(x, z); m.r = r; m.c = c; m.district = M.districtName(r, c); }
export function cutLoose(m) { const c = citizens[m.cid]; m.gone = true; if (c && m.wasRole) c.role = m.wasRole === 'hustler' ? 'hustler' : 'unemployed'; if (E().lt === m.cid) E().lt = -1; if (m.loy < 35 && Math.random() < .35) evidence(1.2, `${c.name} talked after you cut them loose`); }
export function bail(m) { pay(1500, 'Bail'); m.out = 0; const c = citizens[m.cid]; if (c) c.jailed = false; m.loy = Math.min(100, m.loy + 15); evidence(.3, 'you posted a crew member\'s bail'); }
export function bonus(m, amt = 200) { pay(amt, 'Cash'); m.loy = Math.min(100, m.loy + amt / 25); }
export const loyWord = l => l >= 80 ? 'Solid' : l >= 60 ? 'Loyal' : l >= 40 ? 'Steady' : l >= 25 ? 'Wavering' : 'Ready to fold';
export const cornerGang = m => GG.turfCell(m.r, m.c);

// ---------- sit-downs: working another set's ground with permission (a cut) or without it (a wrong) ----------
export function sitDown(gid) { const e = E(), warns = (S.misc.turfWarn || {})[gid] || 0; const t = TITLES.findIndex(x => x[1] === title());
  if (warns >= 3) return { ok: false, line: 'They remember you working their block after you were told. No table for you.' };
  if (t < 2) return { ok: false, line: '"Who are you?" You aren\'t moving enough to be worth a conversation.' };
  e.deals[gid] = { day: dayIndex(), cut: .2 }; return { ok: true, line: 'They\'ll let your people work. Twenty percent of everything sold on their ground goes to them.' }; }

// ---------- the day: crew sell, money gets washed or doesn't, the file grows or cools ----------
export function tick(day) { const e = E(); if (e.connect < 0 && !e.crew.length) return null; const rep = { sold: 0, gross: 0, mine: 0, events: [], by: {} };
  const wk = Math.floor(day / 7); if (e.mktWeek !== wk) { e.mktWeek = wk; for (const k of kinds()) { const mk = market(day, k), nm = PRODUCTS[k].name.toLowerCase();
      if (mk.why === 'seizure') hooks.feed({ who: 'The Wire', text: `Customs seize a container at the Iron Reach terminal — ${nm} this time. Street prices are expected to jump.`, news: true });
      if (mk.why === 'flood') hooks.feed({ who: 'The Wire', text: `Police say a flood of cheap ${nm} has hit Port Sterling's corners this week.`, news: true }); } }
  for (const s of e.stashes) if (!s.home && day - s.paid >= 30) { pay(s.rent, `Rent — ${M.lots[s.lot].name}`); s.paid = day; }
  // the lieutenant re-ups whatever is running low (you never touch it)
  const ltM = e.crew.find(m => m.cid === e.lt && !m.gone); if (ltM && !ltM.out && e.connect >= 0 && !e.cutOff && e.stashes.length) for (const k of kinds()) { const dd = daily(k); if (dd < 1 || stashUnits(k) >= dd * 2) continue;
      let i = 3; while (i > 0 && (!sizeOk(i) || SIZES[i].n > dd * 8)) i--; const cost = Math.round(SIZES[i].n * unitPrice(i, day, k) * 1.08);
      if (S.money >= cost) { pay(cost, 'Cash'); addToStash(k, SIZES[i].n); citizens[e.connect].trust = Math.min(100, citizens[e.connect].trust + 3); evidence(.12 * PRODUCTS[k].heat, 'a re-up run'); rep.events.push(`${citizens[e.lt].name.split(' ')[0]} re-upped: ${SIZES[i].n} ${PRODUCTS[k].name.toLowerCase()}.`); } }
  for (const m of e.crew) { if (m.gone) continue; const c = citizens[m.cid]; if (!c || !c.alive) { m.gone = true; continue; }
    if (m.out) { if (day >= m.out) { m.out = 0; c.jailed = false; rep.events.push(`${c.name.split(' ')[0]} is home.`); } else continue; }
    const z = M.ZONES[M.zoneAt(m.r, m.c)] || { wealth: .4 }, w = z.wealth; const g = cornerGang(m), deal = g && e.deals[g.id], nl = NIGHT.has(m.district);
    const skill = (.6 + Math.random() * .8) * (.75 + c.trust / 200 + (m.wasRole === 'hustler' ? .25 : 0)); let sold = 0, gross = 0, heat = 0;
    for (const k of kinds()) { const want = Math.round(PRODUCTS[k].demand(w, nl) * skill * (market(day, k).why === 'seizure' ? .8 : 1)); const n = draw(k, Math.max(0, want)); if (!n) continue;
      const v = n * streetPrice(k, w, day); sold += n; gross += v; heat += n * PRODUCTS[k].heat; rep.by[k] = (rep.by[k] || 0) + n; moved(n, v, k); }
    heat = sold ? heat / sold : 1;
    let tax = 0; if (g && deal) tax = gross * deal.cut; else if (g && sold && Math.random() < .14) { m.loy -= 8; rep.events.push(`${c.name.split(' ')[0]} got run off a ${g.id === 'mc' ? 'club' : 'set'}'s corner in ${m.district} and lost the pack.`); gross *= .6;
      if ((e.taxed[g.id] || -99) < day - 5) { e.taxed[g.id] = day; const mem = citizens.find(x => x.gang === g.id && x.alive); if (mem) N.wrong(mem, 'had product moved on their ground without asking', 2, { named: true }); } }
    const theirs = gross * m.cut, skim = m.loy < 30 ? gross * .2 : 0; const mine = Math.max(0, gross - theirs - tax - skim); rep.sold += sold; rep.gross += gross; rep.mine += mine;
    m.log.push({ d: day, sold, mine: Math.round(mine) }); if (m.log.length > 14) m.log.shift(); c.trust = Math.min(100, c.trust + .3);
    m.loy = Math.max(0, Math.min(100, m.loy + (m.cut - .27) * 10 + (sold ? .2 : -.5)));
    if (m.cop) evidence(.6, 'an undercover is inside your crew');
    // arrests: richer districts police harder, harder product draws harder attention, a thick file makes everyone easier to watch
    const pArrest = (.006 + w * .03 + fileEv() * .002) * (sold ? heat : .3);
    if (Math.random() < pArrest) { m.out = day + Math.round((8 + Math.random() * 20) * heat); c.jailed = true; const flip = Math.random() < (m.loy < 40 ? .55 : m.loy < 70 ? .2 : .04);
      evidence((flip ? 2.4 : .35) * (insulated() ? .5 : 1) * Math.sqrt(heat), flip ? `${c.name} talked after a corner arrest` : 'a corner arrest');
      hooks.feed({ who: 'The Wire', text: `Arrest on a corner in ${m.district}: police say the seller was carrying ${Math.max(3, sold >> 1)} packages.`, news: true }); rep.events.push(`${c.name.split(' ')[0]} got picked up in ${m.district}.${flip ? ' Word is they\'re talking.' : ''}`); }
    else if (m.loy < 12 && Math.random() < .08) { cutLoose(m); rep.events.push(`${c.name.split(' ')[0]} walked away from the crew.`); } }
  // money: what your businesses can plausibly have taken in, they wash (minus tax); the rest is unexplained cash
  const cashy = new Set(['bar', 'club', 'laundromat', 'carwash', 'diner', 'fastfood', 'barber', 'salon', 'cafe']); let cap = 0; const fronts = [];
  for (const b of S.biz || []) { const L = M.lots[b.lot]; const k = bizForecast(b).rev * (cashy.has(L.type) ? 2 : 1.1); cap += k; fronts.push([L.name, k]); }
  const washed = Math.min(rep.mine, cap), raw = rep.mine - washed;
  if (washed > 0) { earn(Math.round(washed * .88), `Business — ${fronts[0][0]}${fronts.length > 1 ? ' & others' : ''} (cash receipts)`); e.washed.push({ d: day, n: Math.round(washed) }); e.washed = e.washed.filter(x => x.d > day - 30); }
  if (raw > 0) { earn(Math.round(raw), 'Cash'); e.unexplained += raw; }
  e.unexplained *= .985; if (e.unexplained > 20000) evidence(Math.min(.45, (e.unexplained - 20000) / 90000), 'money you can\'t explain');
  // a quiet operation cools: no new evidence for ten days and the file thins
  const f = S.cases.find(x => x.id === e.file && !x.closed); if (f && day - e.lastEv > 10) addEvidence(f, f.ev > .05 ? -.05 : -f.ev, 'conspiracy: going cold'); // = max(0, ev - .05)
  // rivals and police at the door
  const biggest = () => [...e.stashes].sort((a, b) => KINDS.reduce((x, k) => x + stashOf(b, k), 0) - KINDS.reduce((x, k) => x + stashOf(a, k), 0))[0];
  if (stashUnits() > 40 && S.notoriety > 35 && Math.random() < .015) { const s = biggest(); let lost = 0; for (const k of KINDS) { const q = Math.round(stashOf(s, k) * .5); s.u[k] = stashOf(s, k) - q; lost += q; } rep.events.push(`Somebody hit the stash at ${M.lots[s.lot].name}: ${lost} packages gone.`); }
  if (f && f.ev >= 7 && day - e.raided > 20 && e.stashes.length) { e.raided = day; const s = biggest(); const L = M.lots[s.lot]; const n = KINDS.reduce((x, k) => x + stashOf(s, k), 0); s.u = {};
    evidence(s.home ? 2.5 : .8, s.home ? 'a raid on your own home' : 'a raid on a stash apartment'); hooks.feed({ who: 'The Wire', text: `Police raid an apartment in ${L.district}${n ? ` and seize ${n} packages` : ''}. Detectives say the investigation is ongoing.`, news: true });
    rep.events.push(`Police raided ${L.name}.${n ? ` ${n} packages gone.` : ''}${s.home ? ' It was your own home.' : ''}`); if (e.lt >= 0) { const lm = e.crew.find(m => m.cid === e.lt); if (lm && !lm.out && Math.random() < .5) { lm.out = day + 30; citizens[lm.cid].jailed = true; rep.events.push(`${citizens[lm.cid].name.split(' ')[0]} was there when they came in.`); } } }
  // the connect wants what they fronted
  if (e.owed > 0 && e.connect >= 0) { const c = citizens[e.connect]; if (day === e.owedDue + 1) hooks.text(c, `You're late. ${fmtMoney(e.owed)}. Don't make me ask twice.`);
    if (day === e.owedDue + 4) { e.cutOff = true; c.trust = Math.max(-50, c.trust - 40); N.wrong(c, 'came up short on what they fronted you', 3, { named: true }); } }
  if (rep.sold || rep.events.length) addXp('Street Smarts', Math.min(4, rep.sold / 40));
  e.today = rep; return rep; }
