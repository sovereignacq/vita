// Phase 4.1R step R1 (DEC-005R stage P) persistence, headless (Node), against the game's own modules (js/saves.js,
// js/sim.js, js/life.js) with a fake browser storage (quota counted like the browser: characters of key + value; injected
// QuotaExceededError / SecurityError at any single write or from a write onward) and a fake Web Locks manager and
// BroadcastChannel bus injected through saves.js setCoordinator(), so two (or three) page sessions run deterministically.
// Covers VITA-BUG-0137 (load binds to the chosen bytes; every write boundary), 0138 (one writer; takeover; forced takeover
// with a late write from a hung old writer; lease fallback), 0139 (import staging bound to the trialled hash; nested
// validation), 0156 (deterministic legacy life id), interrupted commits, and compatibility with real fixtures.
// Not covered here (browser only, reported NOT RUN): game.js panels, the import trial-frame gate, real Web Locks/BroadcastChannel.
// Run: node tests/persist_r1.mjs   — exits 1 on any failed check or any NOT RUN.
import fs from 'fs';
import { check, section } from './lib.mjs';

// ---------- fake browser storage ----------
const store = new Map();
const F = { quota: Infinity, throwOn: null, onSet: null, sets: 0 };
const used = () => { let n = 0; for (const [k, v] of store) n += k.length + v.length; return n; };
const mkErr = name => new DOMException('injected ' + name, name);
const realLS = {
  getItem(k) { k = String(k); return store.has(k) ? store.get(k) : null; },
  setItem(k, v) { k = String(k); v = String(v); F.sets++; const n = F.throwOn && F.throwOn(k, v); if (n) throw mkErr(n);
    const after = used() - (store.has(k) ? k.length + store.get(k).length : 0) + k.length + v.length; if (after > F.quota) throw mkErr('QuotaExceededError');
    store.set(k, v); if (F.onSet) F.onSet(k, v); },
  removeItem(k) { store.delete(String(k)); }, key(i) { return [...store.keys()][i] ?? null; }, get length() { return store.size; }, clear() { store.clear(); } };
globalThis.localStorage = realLS;
const ss = new Map(); globalThis.sessionStorage = { getItem: k => ss.has(k) ? ss.get(k) : null, setItem: (k, v) => ss.set(k, String(v)), removeItem: k => ss.delete(k) };
const raw = k => store.has(k) ? store.get(k) : null;
const snap = () => new Map(store);
const restoreStore = m => { store.clear(); for (const [k, v] of m) store.set(k, v); };
const sameStore = (a, b) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);
const clearFaults = () => { F.quota = Infinity; F.throwOn = null; F.onSet = null; };
const resetAll = () => { store.clear(); ss.clear(); clearFaults(); };

const P = await import('../js/people.js'); const Sim = await import('../js/sim.js'); const SV = await import('../js/saves.js'); const Life = await import('../js/life.js');
let nInst = 0; const fresh = () => import(new URL('../js/saves.js', import.meta.url).href + '?r1_' + (++nInst)); // another page session
P.genPopulation(2600);
let notRun = 0; const NOTRUN = (name, why) => { notRun++; console.log(`  NOT RUN ${name}  (${why})`); };
let clock = Date.parse('2026-12-11T12:00:00Z'); Date.now = () => clock; // deterministic real-time clock
const LOOK = { skin: '#8d5524', hair: '#111111', hairStyle: 'short', top: '#334455', pants: '#222222', shoes: '#111111', height: 1, build: 1, fem: false };
const file = o => ({ name: 'Jordan Hale', age: 24, household: 'own', livelihood: 'working', circumstance: 'newintown', want: 'condo', traits: ['Loyal', 'Patient', 'Honest'], look: LOOK, hh: { pstatus: 'married', psex: 'any', kids: '0', who: 'parents', sibs: '0' }, ...o });
const J = t => JSON.parse(t);
const moneyOf = t => { try { return J(t).S.money; } catch (e) { return null; } };
const chk = r => Sim.checkSave(r, true); // what Sim.save passes
const textOf = (s, f) => { const keep = Sim.S; Sim.setState(s); let t = Sim.serialize(); Sim.setState(keep); if (f) { const d = J(t); f(d); t = JSON.stringify(d); } return t; };
const B = t => SV.bare(t);
const holdsBare = t => t != null && [...store.values()].some(v => B(v) === B(t));
const keysWith = p => [...store.keys()].filter(k => k.startsWith(p));
const tick = (ms = 5) => new Promise(r => setTimeout(r, ms));

// ---------- fake Web Locks (exclusive; ifAvailable; steal) and BroadcastChannel ----------
// A "hung" window does not process events: a steal's AbortError to it is delivered only when it wakes.
class Locks { constructor() { this.holder = null; this.hung = new Set(); this.deferred = new Map(); }
  view(win) { return { request: (name, opts, cb) => this.request(win, opts || {}, cb) }; }
  request(win, opts, cb) { return new Promise((resolve, reject) => { queueMicrotask(() => {
    const grant = () => { const me = { win, reject }; this.holder = me;
      Promise.resolve().then(() => cb({ name: 'vita-save-writer', mode: 'exclusive' })).then(v => { if (this.holder === me) this.holder = null; resolve(v); }, e => { if (this.holder === me) this.holder = null; reject(e); }); };
    if (opts.steal) { const old = this.holder; if (old) { this.holder = null; const ab = () => old.reject(new DOMException('lock stolen', 'AbortError')); if (this.hung.has(old.win)) { if (!this.deferred.has(old.win)) this.deferred.set(old.win, []); this.deferred.get(old.win).push(ab); } else ab(); } return grant(); }
    if (this.holder) { if (opts.ifAvailable) return Promise.resolve().then(() => cb(null)).then(resolve, reject); return reject(new Error('queued requests are not used by saves.js')); }
    grant(); }); }); }
  hang(w) { this.hung.add(w); } wake(w) { this.hung.delete(w); for (const f of this.deferred.get(w) || []) f(); this.deferred.delete(w); } }
class Bus { constructor() { this.members = []; this.muted = new Set(); }
  channel(win) { const ch = { win, onmessage: null, postMessage: m => { const data = JSON.parse(JSON.stringify(m)); for (const o of this.members) if (o !== ch && !this.muted.has(o.win)) queueMicrotask(() => { if (!this.muted.has(o.win) && o.onmessage) o.onmessage({ data }); }); }, close() {} }; this.members.push(ch); return ch; } }
const coOf = (locks, bus, win, extra = {}) => ({ locks: locks ? locks.view(win) : null, channel: () => bus.channel(win), setTimeout: (f, ms) => setTimeout(f, ms), clearTimeout: t => clearTimeout(t), setInterval: () => null, clearInterval: () => {}, ...extra });

// one life saved three times in this page session: $100, $200, $300 → MAIN $300, PREV $200, a rolling generation $100
let life0 = null;
function build() { resetAll(); const s = Sim.newState(file({})); life0 = s; Sim.setState(s); SV.adopt({ key: 'vita_none', raw: null, rev: 0 });
  clock += 3600e3; for (const m of [100, 200, 300]) { clock += 60e3; s.money = m; if (!Sim.save()) throw new Error('setup save failed ' + JSON.stringify(Sim.lastSaveResult)); } return s; }
// the record kinds Load game can load (each with its own money marker)
const legacyText = (s, m) => textOf(s, d => { delete d.schema; delete d.savedAt; delete d.S.lifeId; d.S.money = m; });
const KINDS = [
  ['Backup (PREV)', () => SV.PREV, 200],
  ['Older backup (generation)', () => keysWith('vita_gen_').find(k => moneyOf(raw(k)) === 100), 100],
  ['Slot', () => { store.set('vita_slot_1', textOf(life0, d => { d.S.money = 555; })); return 'vita_slot_1'; }, 555],
  ['Kept progress (archive, same life)', () => { store.set('vita_archive_1000', textOf(life0, d => { d.S.money = 444; })); return 'vita_archive_1000'; }, 444],
  ['Earlier life (archive, other life)', () => { store.set('vita_archive_2000', textOf(Sim.newState(file({ name: 'Other Person' })), d => { d.S.money = 888; })); return 'vita_archive_2000'; }, 888],
  ['Before update (schema 2)', () => { store.set('vita_premig_2_1', legacyText(life0, 333)); return 'vita_premig_2_1'; }, 333],
  ['Recovery: chosen-to-load copy', () => { store.set(SV.SEL + '_t', textOf(life0, d => { d.S.money = 222; })); return SV.SEL + '_t'; }, 222],
  ['Recovery: write journal', () => { const t = textOf(life0, d => { d.S.money = 111; }); store.set(SV.WJ + 'oldsid', '{"rev":2,"sid":"oldsid","ep":1,' + t.slice(1)); return SV.WJ + 'oldsid'; }, 111],
];
// the in-play path: pick the row (hash from the list) → confirm → select → guardedExit's pre-load save → promote
function flow(kindIdx) { const key = KINDS[kindIdx][1](); const row = SV.list(Sim.checkSave).find(x => x.key === key); const selRaw = raw(key), ack = raw(SV.MAIN);
  const sel = SV.select(row.key, Sim.checkSave, row.hash); if (!sel.ok) return { key, selRaw, ack, sel, stage: 'select' };
  life0.money = 999; const saved = Sim.save(); const cur = saved ? raw(SV.MAIN) : null;
  const r = SV.promote(sel, Sim.checkSave); return { key, selRaw, ack, sel, saved, cur, r, stage: 'promote' }; }

// =====================================================================================================================
section('S1. VITA-BUG-0137: loading a chosen record loads exactly those bytes, for every kind of record');
for (let i = 0; i < KINDS.length; i++) { const [label, , money] = KINDS[i]; build(); const out = flow(i); const m = raw(SV.MAIN);
  const ok = out.stage === 'promote' && out.saved && out.r.ok && B(m) === B(out.selRaw);
  const selLeft = keysWith(SV.SEL).length; const X = await fresh(); const p = X.pickContinue(Sim.checkSave); const s = Sim.load();
  check(`S1 ${label}: MAIN = the chosen bytes (envelope aside); Continue loads $${money}; selection copy removed; current game kept`, ok && p && p.key === SV.MAIN && s && s.money === money && selLeft === 0 && holdsBare(out.cur),
    `stage ${out.stage} saved ${out.saved} promote ${out.r && out.r.code} loaded $${s && s.money} sel copies ${selLeft}`); }

section('S1b. the same, with a write failing at every write boundary (single fault, persistent fault, denied)');
{ const boundaries = []; for (let i = 0; i < KINDS.length; i++) { build(); const n0 = F.sets; flow(i); boundaries.push(F.sets - n0); }
  console.log('  info: write boundaries per kind (select + pre-load save + promote): ' + boundaries.join(', '));
  let runs = 0, bad = [], okLoads = 0, failedLoads = 0;
  for (let i = 0; i < KINDS.length; i++) for (const mode of ['quota-once', 'quota-from', 'denied-from']) for (let k = 1; k <= boundaries[i]; k++) {
    build(); let n = 0; const name = mode.startsWith('denied') ? 'SecurityError' : 'QuotaExceededError';
    F.throwOn = () => { n++; return (mode.endsWith('once') ? n === k : n >= k) ? name : null; };
    let out; try { out = flow(i); } catch (e) { out = { threw: e }; } clearFaults(); runs++;
    const tag = `${KINDS[i][0]} ${mode} k=${k}`;
    if (out.threw) { bad.push(tag + ': threw ' + out.threw.message); continue; }
    if (!holdsBare(out.selRaw)) bad.push(tag + ': the chosen record is gone');
    const progress = out.saved ? out.cur : out.ack; if (!holdsBare(progress)) bad.push(tag + ': the current progress is gone');
    if (out.stage === 'promote' && out.r.ok) { okLoads++; if (B(raw(SV.MAIN)) !== B(out.selRaw)) bad.push(tag + ': reported ok, MAIN is not the chosen record'); }
    else { failedLoads++; const m = raw(SV.MAIN); if (!(B(m) === B(out.ack) || (out.cur && B(m) === B(out.cur)))) bad.push(tag + ': failed, but MAIN is neither the current save nor the last one'); }
    const X = await fresh(); const p = X.pickContinue(Sim.checkSave); if (!p) bad.push(tag + ': Continue finds nothing'); }
  check(`S1b ${runs} faulted loads (${boundaries.reduce((a, b) => a + b, 0)} boundaries × 3 fault modes): chosen record and current progress always remain; ok ⇒ exact bytes`, bad.length === 0 && runs > 0, `${okLoads} loaded, ${failedLoads} failed safely; ${bad.slice(0, 4).join(' | ')}`); }

section('S1c. killed after any single write of the load (tab closed mid-load)');
{ let runs = 0; const bad = [];
  for (let i = 0; i < KINDS.length; i++) { build(); const snaps = []; F.onSet = k => snaps.push({ k, m: snap() }); let out; const key0 = KINDS[i][1](); const selRaw = raw(key0), ack = raw(SV.MAIN);
    const row = SV.list(Sim.checkSave).find(x => x.key === key0); const sel = SV.select(row.key, Sim.checkSave, row.hash); life0.money = 999; const saved = Sim.save(); const cur = raw(SV.MAIN); out = SV.promote(sel, Sim.checkSave); F.onSet = null;
    for (const sp of snaps) { runs++; restoreStore(sp.m); const tag = `${KINDS[i][0]} after ${sp.k}`;
      if (!holdsBare(selRaw)) bad.push(tag + ': chosen record gone'); if (!holdsBare(ack) && !holdsBare(cur)) bad.push(tag + ': progress gone');
      const X = await fresh(); const p = X.pickContinue(Sim.checkSave); if (!p) { bad.push(tag + ': Continue finds nothing'); continue; }
      const pb = B(p.raw); if (!(pb === B(ack) || pb === B(cur) || pb === B(selRaw))) bad.push(tag + ': Continue picks something else ($' + moneyOf(p.raw) + ')'); } void saved; void out; }
  check(`S1c ${runs} interrupted stores: the chosen record and the progress survive; Continue picks the old, the saved or the chosen record`, bad.length === 0 && runs > 0, bad.slice(0, 4).join(' | ')); }

section('S1d. a row that changed after the list was shown is refused (no silent substitution)');
{ build(); const row = SV.list(Sim.checkSave).find(x => x.key === SV.PREV); life0.money = 301; Sim.save(); // an autosave rotated PREV after the list was drawn
  const before = snap(); const sel = SV.select(row.key, Sim.checkSave, row.hash);
  check('S1d select with the listed hash of a rotated PREV → changed; nothing written', !sel.ok && sel.code === 'changed' && sameStore(before, store), sel.code); }
{ build(); const row = SV.list(Sim.checkSave).find(x => x.key === SV.PREV); const sel = SV.select(row.key, Sim.checkSave, row.hash);
  store.set(sel.copy, textOf(life0, d => { d.S.money = 1; })); store.set(SV.PREV, textOf(life0, d => { d.S.money = 2; })); const m0 = raw(SV.MAIN);
  const r = SV.promote(sel, Sim.checkSave); check('S1d promote whose copy and source both changed → changed; MAIN untouched', !r.ok && r.code === 'changed' && raw(SV.MAIN) === m0, r.code); }

// =====================================================================================================================
section('S2. VITA-BUG-0138: one writer; secondaries read-only; takeover; forced takeover with a late write');
resetAll();
{ const locks = new Locks(), bus = new Bus(); const A = await fresh(), Bw = await fresh(); A.setCoordinator(coOf(locks, bus, 'A')); Bw.setCoordinator(coOf(locks, bus, 'B'));
  const life = Sim.newState(file({})); let aMoney = 100, bMoney = 0; const lost = { A: [], B: [] };
  const hostA = { onAsk: () => { const r = A.writeMain(textOf(life, d => { d.S.money = aMoney; }), chk); return r.ok ? { ok: true } : { ok: false, why: r.why }; }, onLost: r => lost.A.push(r) };
  let bAnswer = null; const hostB = { onAsk: () => bAnswer || (r => r.ok ? { ok: true } : { ok: false, why: r.why })(Bw.writeMain(textOf(life, d => { d.S.money = bMoney; }), chk)), onLost: r => lost.B.push(r) };
  const ra = await A.coordinate(hostA), rb = await Bw.coordinate(hostB);
  check('S2 first window becomes the writer (Web Locks), the second is read-only', ra.ok && A.writerInfo().role === 'writer' && A.writerInfo().mode === 'locks' && !rb.ok && rb.code === 'read-only' && Bw.isReadOnly(), JSON.stringify([A.writerInfo(), Bw.writerInfo()]));
  A.adopt({ key: 'none', raw: null, rev: 0 }); const w1 = A.writeMain(textOf(life, d => { d.S.money = 100; }), chk);
  check('S2 the writer commits; the record carries its writer epoch (additive "ep" after sid)', w1.ok && new RegExp('^\\{"rev":1,"sid":"[A-Za-z0-9]+","ep":' + A.writerInfo().ep + ',"schema":3,').test(raw(SV.MAIN)), raw(SV.MAIN).slice(0, 60));
  store.set('vita_slot_2', textOf(life, d => { d.S.money = 7; })); store.set('vita_archive_5', textOf(life, d => { d.S.money = 8; }));
  const before = snap(); const refusals = [
    ['writeMain', () => Bw.writeMain(textOf(life), chk)], ['promote', () => Bw.promote('vita_slot_2', Sim.checkSave)], ['select', () => Bw.select('vita_slot_2', Sim.checkSave)],
    ['archive', () => Bw.archive(Sim.checkSave, textOf(life))], ['setAside', () => Bw.setAside(Sim.checkSave)], ['remove', () => Bw.remove('vita_archive_5')],
    ['toSlot', () => Bw.toSlot(1, Sim.checkSave)], ['commitImport', () => Bw.commitImport(Sim.checkSave)], ['keepUnreadable', () => Bw.keepUnreadable('{"broken')]];
  const res = refusals.map(([n, f]) => [n, f()]);
  check(`S2 the read-only window refuses all ${refusals.length} storage mutations with 'read-only' and writes nothing (not even meta)`, res.every(([, r]) => !r.ok && r.code === 'read-only') && sameStore(before, store), res.filter(([, r]) => r.code !== 'read-only').map(([n, r]) => n + ':' + r.code).join(' '));
  check('S2 reads stay allowed in the read-only window (list, Continue pick, read)', Bw.list(Sim.checkSave).some(x => x.key === SV.MAIN && x.ok) && Bw.pickContinue(Sim.checkSave).key === SV.MAIN && Bw.read(SV.MAIN) === raw(SV.MAIN));
  // takeover: the owner saves its in-memory game, yields, and the requester becomes the writer
  aMoney = 4321; const epA = A.writerInfo().ep; const t1 = await Bw.requestTakeover(2000);
  check('S2 takeover: the owner saved first ($4321 in MAIN, written by the owner), then handed over; the requester is writer with a later epoch',
    t1.ok && moneyOf(raw(SV.MAIN)) === 4321 && J(raw(SV.MAIN)).sid === A.sessionInfo().sid && A.writerInfo().role === 'reader' && A.writerInfo().lost === 'handed-over' && lost.A.includes('handed-over') && Bw.writerInfo().role === 'writer' && Bw.writerInfo().ep > epA,
    JSON.stringify({ t1, A: A.writerInfo(), B: Bw.writerInfo() }));
  const aLate = A.writeMain(textOf(life, d => { d.S.money = 1; }), chk);
  check('S2 the window that handed over can no longer write', !aLate.ok && aLate.code === 'read-only' && moneyOf(raw(SV.MAIN)) === 4321);
  Bw.adopt({ key: SV.MAIN, raw: raw(SV.MAIN), rev: J(raw(SV.MAIN)).rev }); bMoney = 5000; const wb = Bw.writeMain(textOf(life, d => { d.S.money = 5000; }), chk);
  check('S2 the new writer reloads from storage and commits on top of the owner\'s last save', wb.ok && moneyOf(raw(SV.MAIN)) === 5000 && moneyOf(raw(SV.PREV)) === 4321);
  // the owner cannot save → it does not yield; the requester is told
  bAnswer = { ok: false, why: 'the storage is full (test)' }; const t2 = await A.requestTakeover(2000);
  check('S2 an owner that cannot save does not yield: the requester gets "unsaved" with the reason; the owner stays writer', !t2.ok && t2.code === 'unsaved' && /full/.test(t2.why) && Bw.writerInfo().role === 'writer' && A.isReadOnly(), JSON.stringify(t2));
  bAnswer = null;
  // forced takeover from a hung owner, then a late write from it through a stale storage view
  bus.muted.add('B'); locks.hang('B'); const t3 = await A.requestTakeover(300);
  check('S2 a hung owner does not answer: the requester gets "timeout" (the game then asks the player before forcing)', !t3.ok && t3.code === 'timeout', JSON.stringify(t3));
  const epB = Bw.writerInfo().ep, bLast = raw(SV.MAIN); const f = await A.claim({ steal: true });
  check('S2 forced takeover: the requester is writer with a new epoch and its journal on; the hung window has not noticed yet', f.ok && A.writerInfo().role === 'writer' && A.writerInfo().journal && A.writerInfo().ep > epB && Bw.writerInfo().role === 'writer', JSON.stringify(A.writerInfo()));
  A.adopt({ key: SV.MAIN, raw: raw(SV.MAIN), rev: J(raw(SV.MAIN)).rev }); // the new writer reloads the newest commit (the game: Continue)
  const wa = A.writeMain(textOf(life, d => { d.S.money = 6000; }), chk); const ackA = raw(SV.MAIN), jKey = SV.WJ + A.sessionInfo().sid;
  check('S2 the new writer\'s commit is acknowledged and also in its journal key', wa.ok && wa.journal === true && raw(jKey) === ackA, jKey);
  // the hung window wakes inside one task with a stale storage cache: it still sees its own epoch and its own last MAIN
  const stale = new Map([[SV.EPOCH, String(epB)], [SV.MAIN, bLast]]);
  globalThis.localStorage = { getItem: k => stale.has(k) ? stale.get(k) : realLS.getItem(k), setItem: (k, v) => { stale.delete(k); realLS.setItem(k, v); }, removeItem: k => { stale.delete(k); realLS.removeItem(k); }, key: i => realLS.key(i), get length() { return realLS.length; } };
  let late; try { late = Bw.writeMain(textOf(life, d => { d.S.money = 7777; }), chk); } finally { globalThis.localStorage = realLS; }
  const lateText = raw(SV.MAIN);
  check('S2 (setup) the hung window\'s late write reached MAIN (the residual risk localStorage cannot close)', late.ok && moneyOf(lateText) === 7777, JSON.stringify(late));
  check('S2 the acknowledged commit of the new writer survives in its journal, byte-identical', raw(jKey) === ackA);
  { const X = await fresh(); const p = X.pickContinue(Sim.checkSave); const keep = snap(); const s = Sim.load(); const kept = holdsBare(lateText); restoreStore(keep);
    check('S2 a fresh boot continues from the journal (later epoch wins over the late write\'s higher rev); the late write is kept, not dropped', p && p.key === jKey && s && s.money === 6000 && kept, `${p && p.key} $${s && s.money} kept ${kept}`); }
  check('S2 the new writer does not go out of date because of the late write (storage event)', A.observe(lateText) == null && !A.isStale());
  const wa2 = A.writeMain(textOf(life, d => { d.S.money = 6100; }), chk);
  check('S2 the new writer\'s next commit keeps the late write aside (kept progress) and goes through', wa2.ok && moneyOf(raw(SV.MAIN)) === 6100 && holdsBare(lateText) && J(raw(SV.META)).fenced && J(raw(SV.META)).fenced.ep === epB, JSON.stringify(wa2));
  bus.muted.delete('B'); locks.wake('B'); await tick(20);
  check('S2 the hung window, once awake, learns it was taken over (stolen) and refuses to write', lost.B.includes('stolen') && Bw.isReadOnly() && Bw.writeMain(textOf(life), chk).code === 'read-only', JSON.stringify(lost.B));
  const wa3 = A.writeMain(textOf(life, d => { d.S.money = 6200; }), chk);
  check('S2 after the old writer confirmed it let go, the next commit drops the journal', wa3.ok && raw(jKey) == null && !A.writerInfo().journal, JSON.stringify(A.writerInfo()));
}

section('S2b. lease fallback (no Web Locks) and unusable Web Locks');
resetAll();
{ const bus = new Bus(); const C = await fresh(), D = await fresh(); C.setCoordinator(coOf(null, bus, 'C')); D.setCoordinator(coOf(null, bus, 'D'));
  const rc = await C.coordinate({}), rd = await D.coordinate({});
  check('S2b without Web Locks: lease mode, recorded as degraded (writerInfo and meta)', rc.ok && C.writerInfo().mode === 'lease' && C.writerInfo().degraded && !rd.ok && D.isReadOnly() && J(raw(SV.META)).writerMode === 'lease', JSON.stringify(C.writerInfo()));
  const life = Sim.newState(file({})); C.adopt({ key: 'none', raw: null, rev: 0 }); const w = C.writeMain(textOf(life), chk); C.heartbeat();
  check('S2b the lease holder commits; the reader is refused', w.ok && D.writeMain(textOf(life), chk).code === 'read-only');
  bus.muted.add('C'); // C is frozen in the background: it neither renews its lease nor hears the BroadcastChannel notice
  clock += 60e3; const rd2 = await D.claim(); // the lease expires and D takes it
  const wc = C.writeMain(textOf(life, d => { d.S.money = 3; }), chk);
  check('S2b an expired lease is taken; the old holder (which missed the notice) is fenced by the epoch at its next write: read-only, nothing written', rd2.ok && D.writerInfo().role === 'writer' && !wc.ok && wc.code === 'read-only' && C.writerInfo().lost === 'fenced' && moneyOf(raw(SV.MAIN)) !== 3, JSON.stringify([rd2, wc.code, C.writerInfo()]));
  clock += 60e3; const F2 = await fresh(); F2.setCoordinator(coOf(null, bus, 'F2')); await F2.coordinate({}); const G = await fresh(); G.setCoordinator(coOf(null, bus, 'G')); await G.coordinate({}); clock += 60e3; await G.claim(); await tick(5);
  check('S2b a holder that hears the BroadcastChannel notice stops at once (stolen), before any write', F2.isReadOnly() && F2.writerInfo().lost === 'stolen' && G.writerInfo().role === 'writer', JSON.stringify(F2.writerInfo())); }
{ resetAll(); const bus = new Bus(); const E = await fresh(); E.setCoordinator(coOf(null, bus, 'E', { locks: { request() { throw new DOMException('blocked in this frame', 'SecurityError'); } } }));
  const r = await E.coordinate({}); check('S2b Web Locks present but unusable (SecurityError): falls back to the lease and says so', r.ok && E.writerInfo().mode === 'lease' && /not usable/.test(E.writerInfo().why || ''), JSON.stringify(E.writerInfo())); }
{ resetAll(); const X = await fresh(); const life = Sim.newState(file({})); X.adopt({ key: 'none', raw: null, rev: 0 }); const w = X.writeMain(textOf(life), chk);
  check('S2b without coordinate() (headless tools, earlier tests): unmanaged, writes as before R1, no "ep" in the record', w.ok && X.writerInfo().mode === 'unmanaged' && /^\{"rev":1,"sid":"[A-Za-z0-9]+","schema":3,/.test(raw(SV.MAIN))); }

section('S2c. stale-view write numbered below the other window (real two-tab run at 4bacc22): never overwritten silently');
resetAll();
{ const A = await fresh(), Bw = await fresh(); const life = Sim.newState(file({})); A.adopt({ key: 'none', raw: null, rev: 0 }); A.writeMain(textOf(life, d => { d.S.money = 6; }), chk);
  const aView = raw(SV.MAIN), aRev = raw('vita_rev'); Bw.adopt({ key: SV.MAIN, raw: aView, rev: J(aView).rev });
  for (let i = 0; i < 12; i++) Bw.writeMain(textOf(life, d => { d.S.money = 100 + i; }), chk); // B autosaves on
  const stale = new Map([[SV.MAIN, aView], ['vita_rev', aRev]]); // A was busy: its storage view still shows its own last commit
  globalThis.localStorage = { getItem: k => stale.has(k) ? stale.get(k) : realLS.getItem(k), setItem: (k, v) => { stale.delete(k); realLS.setItem(k, v); }, removeItem: k => { stale.delete(k); realLS.removeItem(k); }, key: i => realLS.key(i), get length() { return realLS.length; } };
  let wa; try { wa = A.writeMain(textOf(life, d => { d.S.money = 4242; }), chk); } finally { globalThis.localStorage = realLS; }
  const aText = raw(SV.MAIN), bBase = Bw.sessionInfo().base;
  check('S2c (setup) the stale window\'s write landed with a revision below the other window\'s', wa.ok && moneyOf(aText) === 4242 && J(aText).rev <= bBase, `A rev ${J(aText).rev}, B base ${bBase}`);
  const wb = Bw.writeMain(textOf(life, d => { d.S.money = 200; }), chk);
  check('S2c the other window\'s next save keeps that acknowledged write aside before replacing it (it is not lost)', wb.ok && moneyOf(raw(SV.MAIN)) === 200 && holdsBare(aText) && J(raw(SV.META)).fenced && J(raw(SV.META)).fenced.rev === J(aText).rev, JSON.stringify(wb)); }

// =====================================================================================================================
section('S3. interrupted commits: killed after each step of writeMain, boot picks a valid record, never older than the last acknowledged');
async function killEach(label, mk) { const { W, run, ackOld } = await mk(); const snaps = []; F.onSet = k => snaps.push({ k, m: snap() }); const r = run(); F.onSet = null; const fin = raw(SV.MAIN); const bad = []; const order = snaps.map(s => s.k.replace('vita_', ''));
  for (const sp of snaps) { restoreStore(sp.m); const X = await fresh(); const p = X.pickContinue(Sim.checkSave); if (!p) { bad.push(sp.k + ': nothing'); continue; }
    const b = B(p.raw); if (!(b === B(ackOld) || b === B(fin))) bad.push(sp.k + ': picked $' + moneyOf(p.raw)); }
  check(`S3 ${label}: ${snaps.length} kill points (${order.join(' → ')}); every one boots to the acknowledged or the new commit`, r.ok && bad.length === 0 && snaps.length >= 3, bad.join(' | ')); void W; }
await killEach('unmanaged commit (PREV, generation, main, rev, meta)', async () => { build(); clock += 700e3; life0.money = 1234; return { run: () => ({ ok: Sim.save() }), ackOld: raw(SV.MAIN) }; });
await killEach('writer after a forced takeover (journal, PREV, main, …)', async () => { resetAll(); const locks = new Locks(), bus = new Bus(); const A = await fresh(); A.setCoordinator(coOf(locks, bus, 'A2')); await A.coordinate({}); const O = await fresh(); O.setCoordinator(coOf(locks, bus, 'O2')); await O.coordinate({});
  await O.claim({ steal: true }); const life = Sim.newState(file({})); O.adopt({ key: 'none', raw: null, rev: 0 }); O.writeMain(textOf(life, d => { d.S.money = 10; }), chk); const ackOld = raw(SV.MAIN);
  return { run: () => O.writeMain(textOf(life, d => { d.S.money = 11; }), chk), ackOld }; });

// =====================================================================================================================
section('S4. VITA-BUG-0139: import staging bound to the trialled bytes; nested validation; real saves still load');
const nameOf = t => { try { return J(t).S.name; } catch (e) { return null; } };
const curLife = () => { const cur = Sim.newState(file({ name: 'Current Life' })); Sim.setState(cur); SV.adopt({ key: 'none', raw: null, rev: 0 }); Sim.save(); return raw(SV.MAIN); };
const codeA = 'VITA1:' + textOf(Sim.newState(file({ name: 'Ana Import' }))), codeB = 'VITA1:' + textOf(Sim.newState(file({ name: 'Bo Import' })));
{ resetAll(); const m0 = curLife(); const Bx = await fresh(); const iA = SV.importText(codeA, Sim.checkSave); const sA = Sim.load(SV.STAGED); Sim.setState(sA);
  Bx.importText(codeB, Sim.checkSave); const staged = raw(SV.STAGED); const c = SV.commitImport(Sim.checkSave);
  check('S4 legacy shared key replaced by another window after the trial started → commit refused (changed); MAIN and the other import untouched', iA.ok && !c.ok && c.code === 'changed' && raw(SV.MAIN) === m0 && raw(SV.STAGED) === staged, c.code); }
{ resetAll(); const m0 = curLife(); const Bx = await fresh(); const iA = SV.importText(codeA, Sim.checkSave, { tab: true }); const sA = Sim.load(iA.key); Sim.setState(sA);
  const iB = Bx.importText(codeB, Sim.checkSave, { tab: true });
  const wrong = SV.commitImport(Sim.checkSave, { key: iA.key, hash: 'nothash' });
  const c = SV.commitImport(Sim.checkSave, { key: iA.key, hash: iA.hash });
  check('S4 per-tab staging: another window\'s import gets its own key; a bind with another hash is refused; the commit is byte-exact', iA.ok && iB.ok && iA.key !== iB.key && SV.isStagedKey(iA.key) && !wrong.ok && wrong.code === 'changed' && c.ok && B(raw(SV.MAIN)) === codeA.slice(6) && raw(iA.key) == null && raw(iB.key) != null && holdsBare(m0), `${wrong.code} ${c.code}`); }
{ resetAll(); curLife(); const iA = SV.importText(codeA, Sim.checkSave, { tab: true }); const sA = Sim.load(iA.key); Sim.setState(sA); const m0 = raw(SV.MAIN);
  store.set(iA.key, codeB.slice(6)); const c = SV.commitImport(Sim.checkSave, { key: iA.key, hash: iA.hash });
  check('S4 the staged bytes replaced under the same key → refused; MAIN untouched', !c.ok && c.code === 'changed' && raw(SV.MAIN) === m0, c.code); }
{ resetAll(); curLife(); const Bx = await fresh(); Bx.importText(codeB, Sim.checkSave); const c = Bx.commitImport(Sim.checkSave);
  check('S4 a window that never tried the import cannot commit it', !c.ok && /no import/.test(c.why), c.why); }
{ const base = Sim.newState(file({ name: 'Nested' })); const units = J(fs.existsSync(new URL('./fixtures/save_live_e584.json', import.meta.url)) ? fs.readFileSync(new URL('./fixtures/save_live_e584.json', import.meta.url), 'utf8') : '{"S":{"life":{"units":[]}}}').S.life.units;
  const lifeOf = o => textOf(base, d => { d.S.life = { inc: [], nextInc: 1, nextItem: 1, units: null, props: {}, pend: [], active: [], log: [], lastT: d.S.t, ...o }; });
  const badCases = [['pend [null]', { pend: [null] }, 'S.life.pend[0]'], ['pend at text', { pend: [{ at: 'soon', what: 'call' }] }, 'S.life.pend[0].at'], ['active text', { active: ['x'] }, 'S.life.active[0]'], ['log number', { log: [5] }, 'S.life.log[0]'],
    ['inc victims not a list', { inc: [{ id: 1, victims: 3 }] }, 'S.life.inc[0].victims'], ['unit crew not a list', { units: [{ id: 'P1', crew: 'a' }] }, 'S.life.units[0].crew'], ['props entry not a record', { props: { 12: 5 } }, 'S.life.props.12'], ['inc [null]', { inc: [null] }, 'S.life.inc[0]']];
  const rej = badCases.map(([n, o, path]) => { const r = Sim.checkSave(lifeOf(o)); return [n, !r.ok && r.errors.some(e => e.startsWith(path)), r.errors[0]]; });
  check(`S4 checkSave rejects ${badCases.length} malformed S.life element types, naming the path`, rej.every(x => x[1]), rej.filter(x => !x[1]).map(x => x[0] + ':' + x[2]).join(' | '));
  const good = lifeOf({ inc: [{ id: 1, type: 'assault', types: ['assault'], x: 1, z: 2, t: 100, victims: [3], dead: [], witnesses: [4], reports: [], police: [], ems: [], evidence: [], status: 'unreported', open: true }], nextInc: 2, units, props: { 12: { burgled: null } }, pend: [{ at: 1e9, what: 'call', by: 4, inc: 1 }], active: [3], log: ['[100] a note'] });
  const gr = Sim.checkSave(good); let threw = null; if (gr.ok) { resetAll(); store.set(SV.MAIN, good); const s = Sim.load(); Sim.setState(s); try { Life.update(1); Life.update(1); } catch (e) { threw = e; } }
  check('S4 a well-formed populated S.life is accepted, loads, and Life.update runs on it', gr.ok && !threw, (gr.errors || []).join('; ') + (threw ? ' threw ' + threw.message : ''));
  resetAll(); curLife(); const ev = SV.importText('VITA1:' + lifeOf({ pend: [null] }), Sim.checkSave, { tab: true });
  check('S4 the reproduced case (S.life.pend [null]) is refused at import: nothing staged', !ev.ok && ev.code === 'import-invalid' && keysWith(SV.STAGED).length === 0, ev.why); }
for (const [label, fn] of [['live build e584', 'save_live_e584.json'], ['older build a2bd213', 'save_old_a2bd213.json']]) {
  let t = null; for (const p of [new URL('./fixtures/' + fn, import.meta.url).pathname, process.env.QA_SAVE_DIR ? process.env.QA_SAVE_DIR + '/' + fn : null].filter(Boolean)) { try { t = fs.readFileSync(p, 'utf8'); break; } catch (e) {} }
  if (!t) { NOTRUN(`S4 ${label} fixture still loads`, fn + ' not found'); continue; }
  resetAll(); const r = Sim.checkSave(t); store.set('vita_slot_3', t); store.set(SV.MAIN, t); const s = Sim.load(); if (s) Sim.setState(s); const ok = s && Sim.save();
  const p = SV.promote('vita_slot_3', Sim.checkSave);
  check(`S4 ${label}: checkSave accepts it, Continue loads it, a commit keeps it, loading it from a slot gives exactly its bytes`, r.ok && s && s.name === J(t).S.name && ok && p.ok && B(raw(SV.MAIN)) === B(t), (r.errors || []).slice(0, 2).join('; ') + ' ' + (p.code || '')); }

// =====================================================================================================================
section('S5. VITA-BUG-0156: a legacy record (no lifeId) is one life on every load');
{ resetAll(); const s0 = Sim.newState(file({})); const leg = legacyText(s0, 100); const ids = [];
  for (let i = 0; i < 3; i++) { resetAll(); store.set(SV.MAIN, leg); const X = await fresh(); void X; const s = Sim.load(); ids.push(s && s.lifeId); }
  check('S5 the same legacy record loaded 3 times (3 fresh stores) gets the same life id, equal to the fingerprint lifeOf groups by', ids.every(x => x === ids[0]) && ids[0] === SV.lifeOf(leg) && ids[0] === SV.legacyLifeId(J(leg).S), ids[0] && ids[0].slice(0, 30));
  resetAll(); store.set(SV.MAIN, legacyText(s0, 100)); store.set('vita_slot_1', legacyText(s0, 50)); store.set('vita_slot_2', legacyText(s0, 75));
  const play = () => { clock += 60e3; const s = Sim.load(); Sim.setState(s); clock += 60e3; s.money += 1; Sim.save(); return s; };
  const seen = [play().lifeId]; for (const k of ['vita_slot_1', 'vita_slot_2']) { clock += 60e3; Sim.save(); SV.promote(k, Sim.checkSave); seen.push(play().lifeId); }
  const L = SV.list(Sim.checkSave), arch = L.filter(x => x.kind === 'archive');
  check('S5 promoting two legacy slots across 3 loads: one life id; the archives are this life\'s kept progress, no Earlier-lives place used', new Set(seen).size === 1 && arch.length >= 2 && arch.every(x => x.kept), `${new Set(seen).size} ids, ${arch.length} archives, kept ${arch.filter(x => x.kept).length}`); }

// =====================================================================================================================
section('S6. housekeeping and compatibility of the new record envelope');
{ build(); const m = raw(SV.MAIN); store.set(SV.SEL + '_dup', '{"rev":9,"sid":"zz",' + B(m).slice(1)); store.set(SV.SEL + '_slotdup', textOf(life0, d => { d.S.money = 5; })); store.set('vita_slot_1', raw(SV.SEL + '_slotdup')); store.set(SV.SEL + '_own', textOf(life0, d => { d.S.money = 6; }));
  store.set(SV.WJ + 'old', '{"rev":1,"sid":"old","ep":1,' + B(m).slice(1)); store.set(SV.WJ + 'newer', '{"rev":99,"sid":"nw","ep":99,' + B(m).slice(1));
  const X = await fresh(); const t = X.tidy(Sim.checkSave); const left = [...keysWith(SV.SEL), ...keysWith(SV.WJ)].sort();
  check('S6 tidy removes only selection copies held by MAIN or a slot and journals MAIN supersedes; the rest stay (listed under Recovery)', left.join(',') === [SV.SEL + '_own', SV.WJ + 'newer'].sort().join(',') && SV.list(Sim.checkSave).filter(x => x.group === 3 && (x.role === 'selection' || x.role === 'journal')).length === 2, t.removed.join(',') + ' | left ' + left.join(',')); }
{ const LIVE = new URL('./fixtures/live_e584_sim.js', import.meta.url).pathname; let src = null; try { src = fs.readFileSync(LIVE, 'utf8'); } catch (e) {}
  const liveCheck = src && (() => { const i = src.indexOf('export function checkSave(raw)'); if (i < 0) return null; const j = src.indexOf('\n}\n', i); return new Function('return ' + src.slice(i, j + 2).replace('export function', 'function'))(); })();
  resetAll(); const locks = new Locks(), bus = new Bus(); const A = await fresh(); A.setCoordinator(coOf(locks, bus, 'L')); await A.coordinate({}); A.adopt({ key: 'none', raw: null, rev: 0 }); A.writeMain(textOf(Sim.newState(file({}))), chk); const rec = raw(SV.MAIN);
  const ENV41A = /^\{"rev":(\d+),"sid":"([A-Za-z0-9]*)",/; // the 4.1A build's envelope reader
  check('S6 a managed record ("ep" after sid) still matches the 4.1A envelope reader and passes this build\'s checkSave', ENV41A.test(rec) && /"ep":\d+,/.test(rec.slice(0, 80)) && Sim.checkSave(rec).ok);
  if (liveCheck) check('S6 the live build (e584) checkSave accepts a managed record', liveCheck(rec).ok); else NOTRUN('S6 live build checkSave on a managed record', 'tests/fixtures/live_e584_sim.js not found'); }

console.log('\n  Out of scope for this headless suite (covered only by browser suites, not counted here): game.js panels (ownership, takeover, read-only), the import trial frame gate (IMPORT_FRAMES), real Web Locks / BroadcastChannel / sandboxed iframe behaviour.');
const { done } = await import('./lib.mjs');
if (notRun) { console.log(`\n${notRun} check(s) NOT RUN — this run does not count as passed`); check('no required check was NOT RUN', false, notRun + ' not run'); }
done();
