// R1 adversarial persistence tests (qa-engineer, independent of the implementer's tests/persist_r1.mjs and its fakes).
// Real modules: js/saves.js (one fresh module instance per simulated window = its own page session and writer state),
// js/sim.js (serialize, checkSave, load: the default saves.js instance = "a new tab that boots and continues").
// Own fakes, written for this file: a shared localStorage with per-window STALE VIEWS (a renderer whose storage cache has not
// caught up), read/write hooks for interleaving at an exact storage access, a Web Locks manager (exclusive, ifAvailable,
// steal; a frozen window gets its AbortError only when it wakes), a BroadcastChannel bus (async delivery; a frozen window's
// messages queue until it wakes) and a controllable Date.now.
// Each check asserts the behaviour the player is owed (no acknowledged save lost; one writer; read-only writes nothing).
// A FAIL here is a finding for the primary session, not something to fix in the test. Rollback (R8) uses `git archive 4bacc22`
// into a temp directory and a child process (the old modules have module-global state of their own).
// Run: node tests/persist_r1_adversarial.mjs   — exit 1 on any FAIL or NOT RUN.
import { check, section } from './lib.mjs';
import { execSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, symlinkSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const REPO = dirname(dirname(fileURLToPath(import.meta.url)));

// ---------- storage with per-window stale views and hooks ----------
const store = new Map();
const H = { quota: Infinity, onGet: null, onSet: null, throwOn: null };
const used = () => { let n = 0; for (const [k, v] of store) n += k.length + v.length; return n; };
const live = {
  getItem(k) { k = String(k); if (H.onGet) H.onGet(k); return store.has(k) ? store.get(k) : null; },
  setItem(k, v) { k = String(k); v = String(v); const t = H.throwOn && H.throwOn(k); if (t) throw new DOMException('injected ' + t, t);
    const after = used() - (store.has(k) ? k.length + store.get(k).length : 0) + k.length + v.length; if (after > H.quota) throw new DOMException('full', 'QuotaExceededError');
    store.set(k, v); if (H.onSet) H.onSet(k, v); },
  removeItem(k) { store.delete(String(k)); }, key(i) { return [...store.keys()][i] ?? null; }, get length() { return store.size; }, clear() { store.clear(); } };
// a stale view: reads of the given keys return the frozen values until this view writes them
const staleView = frozen => ({ getItem: k => frozen.has(k) ? frozen.get(k) : live.getItem(k), setItem: (k, v) => { frozen.delete(k); live.setItem(k, v); },
  removeItem: k => { frozen.delete(k); live.removeItem(k); }, key: i => live.key(i), get length() { return live.length; }, clear() {} });
globalThis.localStorage = live;
const withView = (view, f) => { const keep = globalThis.localStorage; globalThis.localStorage = view; try { return f(); } finally { globalThis.localStorage = keep; } };
const ss = new Map(); globalThis.sessionStorage = { getItem: k => ss.has(k) ? ss.get(k) : null, setItem: (k, v) => ss.set(k, String(v)), removeItem: k => ss.delete(k) };
const reset = () => { store.clear(); ss.clear(); H.quota = Infinity; H.onGet = H.onSet = H.throwOn = null; };
const raw = k => store.has(k) ? store.get(k) : null;
const snapshot = () => new Map(store);
const diffKeys = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter(k => a.get(k) !== b.get(k));
let clock = Date.parse('2026-12-11T15:00:00Z'); Date.now = () => clock;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- Web Locks (own fake) ----------
class LockMgr { constructor() { this.held = null; this.frozen = new Set(); this.pending = new Map(); }
  api(win) { return { request: (name, opts, cb) => this.request(win, opts || {}, cb) }; }
  request(win, opts, cb) { return new Promise((resolve, reject) => setTimeout(() => {
    if (this.held && !opts.steal) { if (opts.ifAvailable) { Promise.resolve(cb(null)).then(resolve, reject); return; } reject(new Error('fake: queued waits unsupported')); return; }
    if (this.held && opts.steal) { const old = this.held; this.held = null; const abort = () => old.reject(new DOMException('stolen', 'AbortError'));
      if (this.frozen.has(old.win)) { const q = this.pending.get(old.win) || []; q.push(abort); this.pending.set(old.win, q); } else setTimeout(abort, 0); }
    const me = { win, reject }; this.held = me;
    Promise.resolve(cb({ name: 'vita-save-writer', mode: 'exclusive' })).then(v => { if (this.held === me) this.held = null; resolve(v); }, e => { if (this.held === me) this.held = null; reject(e); }); }, 0)); }
  freeze(w) { this.frozen.add(w); } thaw(w) { this.frozen.delete(w); for (const f of this.pending.get(w) || []) setTimeout(f, 0); this.pending.delete(w); } }
// ---------- BroadcastChannel (own fake) ----------
class Net { constructor() { this.chans = []; this.frozen = new Set(); this.queue = new Map(); this.sent = []; }
  open(win) { const ch = { win, onmessage: null, close() {}, postMessage: m => { const data = structuredClone(m); this.sent.push({ from: win, data });
    for (const o of this.chans) if (o !== ch) { const deliver = () => o.onmessage && o.onmessage({ data });
      if (this.frozen.has(o.win)) { const q = this.queue.get(o.win) || []; q.push(deliver); this.queue.set(o.win, q); } else setTimeout(deliver, 0); } } }; this.chans.push(ch); return ch; }
  freeze(w) { this.frozen.add(w); } thaw(w) { this.frozen.delete(w); for (const f of this.queue.get(w) || []) setTimeout(f, 0); this.queue.delete(w); } }

const Sim = await import('../js/sim.js'); const P = await import('../js/people.js'); const SV0 = await import('../js/saves.js');
P.genPopulation(2600);
let nWin = 0;
const chk = r => Sim.checkSave(r, true);
const LOOK = { skin: '#8d5524', hair: '#111111', hairStyle: 'short', top: '#334455', pants: '#222222', shoes: '#111111', height: 1, build: 1, fem: false };
const life = Sim.newState({ name: 'Casey Vale', age: 30, household: 'own', livelihood: 'working', circumstance: 'newintown', want: 'condo', traits: ['Loyal', 'Patient', 'Honest'], look: LOOK, hh: { pstatus: 'single', psex: 'any', kids: '0', who: 'parents', sibs: '0' } });
const text = m => { const keep = Sim.S; Sim.setState(life); const t = Sim.serialize(); Sim.setState(keep); const d = JSON.parse(t); d.S.money = m; return JSON.stringify(d); };
const moneyOf = t => { try { return JSON.parse(t).S.money; } catch (e) { return null; } };
const holders = m => [...store.keys()].filter(k => moneyOf(store.get(k)) === m);
// a window: its own saves.js instance, injected primitives; host = the game's callbacks (onAsk saves the in-memory game)
async function win(name, { locks, net, lease } = {}) { const SV = await import(new URL('../js/saves.js', import.meta.url).href + '?adv' + (++nWin));
  const w = { name, SV, money: null, lost: [], asked: 0, saveOnAsk: true };
  SV.setCoordinator({ locks: lease ? null : locks.api(name), channel: () => net.open(name), setTimeout: (f, ms) => setTimeout(f, ms), clearTimeout: t => clearTimeout(t), setInterval: () => 0, clearInterval: () => {} });
  w.host = { onAsk: () => { w.asked++; if (!w.saveOnAsk) return { ok: false, why: 'test: cannot save' }; if (w.money == null) return { ok: true }; const r = w.save(w.money); return r.ok ? { ok: true } : { ok: false, why: r.why }; }, onLost: r => w.lost.push(r) };
  w.boot = () => SV.coordinate(w.host);
  w.save = (m, view) => { w.money = m; const f = () => SV.writeMain(text(m), chk, { name: 'Casey Vale' }); return view ? withView(view, f) : f(); };
  w.cont = () => { const p = SV.pickContinue(Sim.checkSave); if (p) { SV.adopt({ key: p.key, raw: p.raw, rev: p.rev }); w.money = moneyOf(p.raw); } return p; };
  w.role = () => SV.writerInfo().role; return w; }
const writers = ws => ws.filter(w => w.role() === 'writer').map(w => w.name);
// what a fresh tab continues (the real Sim.load on the default saves.js instance), with storage restored afterwards
function freshContinue() { const keep = snapshot(); const s = Sim.load(); const r = { money: s ? s.money : null, key: Sim.lastLoadResult && Sim.lastLoadResult.key, kept: [...store.keys()].filter(k => !keep.has(k) || keep.get(k) !== store.get(k)) };
  store.clear(); for (const [k, v] of keep) store.set(k, v); return r; }

// =====================================================================================================================
section('R1-A1. two windows booting at the same moment (Web Locks): exactly one writer');
reset(); { const locks = new LockMgr(), net = new Net(); const ws = await Promise.all(['A', 'B', 'C'].map(n => win(n, { locks, net })));
  const rs = await Promise.all(ws.map(w => w.boot())); await sleep(5);
  check('A1 three simultaneous boots: exactly one writer, the others read-only', writers(ws).length === 1 && ws.filter(w => w.SV.isReadOnly()).length === 2, JSON.stringify(rs.map(r => r.ok)));
  const ep = +raw(SV0.EPOCH); check('A1 the writer epoch was bumped exactly once (one acquisition)', ep === 1, 'epoch ' + ep); }

section('R1-A2. two windows booting at the same moment WITHOUT Web Locks (lease, degraded): the read-modify-write of the epoch interleaved');
reset(); { const net = new Net(); const A = await win('A', { net, lease: true }), B = await win('B', { net, lease: true });
  // A reads the epoch; before it writes, B runs its whole claim (two processes reading the same epoch before either writes)
  let fired = false; H.onGet = k => { if (!fired && k === SV0.EPOCH) { fired = true; H.onGet = null; B.boot(); } };
  await A.boot(); H.onGet = null; await sleep(5);
  const ws = writers([A, B]); const eA = A.SV.writerInfo().ep, eB = B.SV.writerInfo().ep;
  check('A2 at most one writer after an interleaved lease claim', ws.length <= 1, `writers ${ws.join(',')} epochs A=${eA} B=${eB}`);
  if (ws.length === 2) { // what the second layer (DEC-005 conflict detection) does with two writers of one epoch
    B.SV.adopt({ key: 'none', raw: null, rev: 0 }); A.SV.adopt({ key: 'none', raw: null, rev: 0 });
    const rb = B.save(1111), ra = A.save(2222);
    check('A2 (two writers) no acknowledged save is lost: each acknowledged money survives', (!rb.ok || holders(1111).length) && (!ra.ok || holders(2222).length), JSON.stringify({ B: rb.code, A: ra.code, k1111: holders(1111), k2222: holders(2222) })); } }

// =====================================================================================================================
section('R1-B. takeover requested while the owner is saving, cannot save, or is frozen past the requester\'s timeout');
reset(); { const locks = new LockMgr(), net = new Net(); const A = await win('A', { locks, net }), B = await win('B', { locks, net });
  await A.boot(); await B.boot(); A.SV.adopt({ key: 'none', raw: null, rev: 0 }); check('B setup: A writer, B read-only', A.role() === 'writer' && B.SV.isReadOnly());
  A.save(100);
  // B1: A's save at the hand-over fails (storage full at MAIN): A must not yield, B is told, nothing lost
  A.money = 150; H.throwOn = k => k === SV0.MAIN ? 'QuotaExceededError' : null;
  const t1 = await B.SV.requestTakeover(200); H.throwOn = null;
  check('B1 owner cannot save at the hand-over → requester gets "unsaved"; owner stays writer; MAIN still $100', !t1.ok && t1.code === 'unsaved' && A.role() === 'writer' && B.SV.isReadOnly() && moneyOf(raw(SV0.MAIN)) === 100, JSON.stringify(t1));
  // B2: A saves inside the hand-over, then a third window boots between A's release and B's claim
  A.money = 175; const C = await win('C', { locks, net }); let cBoot = null;
  const p = B.SV.requestTakeover(300); await sleep(0); cBoot = C.boot(); const t2 = await p; await cBoot; await sleep(5);
  check('B2 race between the requester and a booting window after the owner let go: at most one writer', writers([A, B, C]).length <= 1, `writers ${writers([A, B, C])} t2=${JSON.stringify(t2)}`);
  check('B2 the owner\'s hand-over save ($175) is what MAIN holds', moneyOf(raw(SV0.MAIN)) === 175, '$' + moneyOf(raw(SV0.MAIN)));
}
reset(); { const locks = new LockMgr(), net = new Net(); const A = await win('A', { locks, net }), B = await win('B', { locks, net });
  await A.boot(); await B.boot(); A.SV.adopt({ key: 'none', raw: null, rev: 0 }); A.save(300); A.money = 333;
  // B3: A is frozen (busy main thread) longer than B's timeout; B gives up. When A wakes it finds B's stale "ask".
  locks.freeze('A'); net.freeze('A'); const t3 = await B.SV.requestTakeover(100);
  check('B3 frozen owner → requester gets "timeout", stays read-only', !t3.ok && t3.code === 'timeout' && B.SV.isReadOnly(), JSON.stringify(t3));
  locks.thaw('A'); net.thaw('A'); await sleep(30);
  const roles = { A: A.role(), B: B.role(), Alost: A.lost, asked: A.asked };
  check('B3 after the frozen owner wakes, a window still saves (the owner does not yield to a request its requester abandoned)', writers([A, B]).length === 1, JSON.stringify(roles));
  check('B3 the owner\'s in-memory progress ($333) is not lost', holders(333).length > 0 || A.role() === 'writer', JSON.stringify({ k333: holders(333), A: A.role() })); }

// =====================================================================================================================
section('R1-C. forced takeover; the old writer\'s write lands between its epoch check and its MAIN write');
// 'live': the steal and B's first commit happened before A's checks, and A's storage view is current → A must be fenced.
// 'between': A's checks (MAIN read, epoch read in fenced()) saw the world before the steal; the steal and B's commits land
// after them, right before A's MAIN setItem (modelled by A's view returning its own epoch and MAIN, which is what it read).
for (const variant of ['live', 'stale']) { reset(); const locks = new LockMgr(), net = new Net(); const A = await win('A', { locks, net }), B = await win('B', { locks, net });
  await A.boot(); await B.boot(); A.SV.adopt({ key: 'none', raw: null, rev: 0 }); A.save(1000); const aBefore = raw(SV0.MAIN), epA = A.SV.writerInfo().ep;
  locks.freeze('A'); net.freeze('A'); const f = await B.SV.claim({ steal: true }); B.cont(); const b1 = B.save(2000);
  check(`C-${variant} setup: forced takeover; B commits $2000 with its journal`, f.ok && b1.ok && b1.journal === true, JSON.stringify({ f, b1 }));
  // A (frozen, has not seen the steal) autosaves. Its view: 'live' = it sees the store as it is; 'stale' = its storage cache
  // still holds its own epoch and its own last MAIN. In both, B commits $2500 exactly after A's last epoch read.
  let b2 = null;
  const view = variant === 'stale' ? staleView(new Map([[SV0.EPOCH, String(epA)], [SV0.MAIN, aBefore]])) : live;
  // interleave precisely: A's MAIN setItem (after its last epoch read in fenced()) is preceded by B's commit
  const viewI = { ...view, getItem: k => view.getItem(k), setItem: (k, v) => { if (k === SV0.MAIN && !b2) { globalThis.localStorage = live; b2 = B.save(2500); globalThis.localStorage = viewI; } return view.setItem(k, v); },
    removeItem: k => view.removeItem(k), key: i => view.key(i), get length() { return view.length; } };
  const aLate = A.save(1111, viewI);
  if (variant === 'live' && !b2) b2 = B.save(2500); // A was refused before reaching its MAIN write (fenced): B simply commits next
  check(`C-${variant} B's $2500 commit was acknowledged`, !!b2 && b2.ok, JSON.stringify(b2));
  check(`C-${variant} every acknowledged commit survives: B $2500${aLate.ok ? ' and A\'s late $1111' : ''}`, holders(2500).length > 0 && (!aLate.ok || holders(1111).length > 0), JSON.stringify({ aLate: aLate.code, k2500: holders(2500), k1111: holders(1111) }));
  const fc = freshContinue(); check(`C-${variant} a fresh tab continues B's newest acknowledged commit ($2500)`, fc.money === 2500, JSON.stringify(fc));
  if (variant === 'live') check('C-live the old writer is fenced (refused read-only) when its view is live', !aLate.ok && aLate.code === 'read-only', JSON.stringify(aLate));
  locks.thaw('A'); net.thaw('A'); await sleep(20); check(`C-${variant} once awake the old writer knows it lost the role`, A.SV.isReadOnly(), JSON.stringify(A.lost)); }

// =====================================================================================================================
section('R1-D. lease expiry of a throttled tab (no Web Locks): the old writer wakes and autosaves');
for (const variant of ['live', 'stale']) { reset(); const net = new Net(); const A = await win('A', { net, lease: true }), B = await win('B', { net, lease: true });
  await A.boot(); A.SV.adopt({ key: 'none', raw: null, rev: 0 }); A.save(10); const aMain = raw(SV0.MAIN), epA = A.SV.writerInfo().ep, leaseA = raw(SV0.LEASE);
  net.freeze('A'); clock += 16000; // A's heartbeat is throttled: the lease (15 s) runs out
  const rb = await B.boot(); B.cont(); const b1 = B.save(20);
  check(`D-${variant} B becomes writer after the lease expired and commits $20`, rb.ok && b1.ok, JSON.stringify({ rb, b1: b1.code, journal: b1.journal }));
  const view = variant === 'stale' ? staleView(new Map([[SV0.EPOCH, String(epA)], [SV0.MAIN, aMain], [SV0.LEASE, leaseA]])) : live;
  const aLate = A.save(11, view);
  check(`D-${variant} every acknowledged commit survives (B $20${aLate.ok ? ', A late $11' : ''})`, holders(20).length > 0 && (!aLate.ok || holders(11).length > 0), JSON.stringify({ aLate: aLate.code, k20: holders(20), k11: holders(11), bJournal: B.SV.writerInfo().journal }));
  const fc = freshContinue(); check(`D-${variant} a fresh tab continues the newest acknowledged commit (B $20)`, fc.money === 20, JSON.stringify(fc));
  net.thaw('A'); await sleep(10); }

// =====================================================================================================================
section('R1-E. Load game open in two windows, each choosing a different record');
reset(); { const locks = new LockMgr(), net = new Net(); const A = await win('A', { locks, net }), B = await win('B', { locks, net });
  await A.boot(); await B.boot(); A.SV.adopt({ key: 'none', raw: null, rev: 0 }); for (const m of [100, 200, 300]) { clock += 60e3; A.save(m); }
  store.set('vita_slot_1', text(555)); clock += 60e3;
  const LA = A.SV.list(Sim.checkSave), LB = B.SV.list(Sim.checkSave); const rowA = LA.find(x => x.key === SV0.PREV), rowB = LB.find(x => x.key === 'vita_slot_1');
  const before = snapshot(); const sb = B.SV.select(rowB.key, Sim.checkSave, rowB.hash);
  check('E1 the read-only window choosing a row is refused (read-only) and writes nothing', !sb.ok && sb.code === 'read-only' && diffKeys(before, store).length === 0, JSON.stringify({ sb, changed: diffKeys(before, store) }));
  const sa = A.SV.select(rowA.key, Sim.checkSave, rowA.hash); A.save(350); const pa = A.SV.promote(sa, Sim.checkSave);
  check('E2 the writer loads its chosen backup ($200) in the game\'s order (select → pre-load save → promote)', pa.ok && moneyOf(raw(SV0.MAIN)) === 200 && holders(350).length > 0, JSON.stringify({ pa: pa.code, main: moneyOf(raw(SV0.MAIN)) }));
  // B takes over (A saves its game: what it loaded, $200) and then picks the row from ITS OLD list: PREV changed meanwhile
  A.money = 200; const t = await B.SV.requestTakeover(300); B.cont();
  const rowBprev = LB.find(x => x.key === SV0.PREV); const before2 = snapshot(); const sb2 = B.SV.select(rowBprev.key, Sim.checkSave, rowBprev.hash);
  check('E3 after the takeover, a row from B\'s stale list whose record changed is refused ("changed"), nothing written', t.ok && !sb2.ok && sb2.code === 'changed' && diffKeys(before2, store).length === 0, JSON.stringify({ t, sb2: sb2.code, changed: diffKeys(before2, store) }));
  const sb3 = B.SV.select(rowB.key, Sim.checkSave, rowB.hash); B.save(B.money); const pb = B.SV.promote(sb3, Sim.checkSave);
  check('E4 B loads the unchanged slot row ($555) exactly; A\'s loaded game ($200) and its pre-load save ($350) survive', pb.ok && moneyOf(raw(SV0.MAIN)) === 555 && holders(200).length > 0 && holders(350).length > 0, JSON.stringify({ pb: pb.code, k200: holders(200), k350: holders(350) }));
  const sa2 = A.SV.select(rowA.key, Sim.checkSave, rowA.hash);
  check('E5 the window that handed over cannot load anything (read-only)', !sa2.ok && sa2.code === 'read-only', JSON.stringify(sa2)); }

// =====================================================================================================================
section('R1-F. import staged in one window, takeover in the other');
reset(); { const locks = new LockMgr(), net = new Net(); const A = await win('A', { locks, net }), B = await win('B', { locks, net });
  await A.boot(); await B.boot(); A.SV.adopt({ key: 'none', raw: null, rev: 0 }); A.save(700);
  const code = 'VITA1:' + (() => { const d = JSON.parse(text(4242)); d.S.name = 'Riley Import'; d.S.lifeId = 'advImport1'; return JSON.stringify(d); })();
  const st = A.SV.importText(code, Sim.checkSave, { tab: true }); // the game then reloads this tab to try it
  check('F1 A stages its import under a key of its own', st.ok && raw(st.key) != null, JSON.stringify({ ok: st.ok, key: st.key }));
  A.money = 710; const t = await B.SV.requestTakeover(300); B.cont();
  check('F2 B takes over (A saved its game first: $710)', t.ok && B.role() === 'writer' && moneyOf(raw(SV0.MAIN)) === 710, JSON.stringify(t));
  // A reloads to try the import: a new page session, read-only now
  const A2 = await win('A2', { locks, net }); await A2.boot(); A2.SV.adopt({ key: st.key, raw: raw(st.key), rev: 0, trial: true });
  const before = snapshot(); const ci = A2.SV.commitImport(Sim.checkSave, { key: st.key, hash: st.hash });
  check('F3 the read-only window cannot commit the import; nothing written; the staged import is still there', !ci.ok && ci.code === 'read-only' && diffKeys(before, store).length === 0 && raw(st.key) != null, JSON.stringify({ ci: ci.code, changed: diffKeys(before, store) }));
  check('F4 B sees the staged import under Recovery ("Import not started yet")', B.SV.list(Sim.checkSave).some(x => x.key === st.key && x.role === 'staged'));
  B.save(720); const t2 = await A2.SV.requestTakeover(300); const ci2 = A2.SV.commitImport(Sim.checkSave, { key: st.key, hash: st.hash });
  check('F5 after taking over again, A2 commits exactly the staged import; B\'s acknowledged $720 is kept (earlier life / kept progress)', t2.ok && ci2.ok && moneyOf(raw(SV0.MAIN)) === 4242 && holders(720).length > 0 && raw(st.key) == null, JSON.stringify({ t2, ci2: ci2.code, k720: holders(720) }));
  // a read-only window's other storage mutations (the header of saves.js: "every storage mutation refuses with read-only")
  const before3 = snapshot(); const r1 = B.SV.importText(code, Sim.checkSave, { tab: true }); const d1 = diffKeys(before3, store);
  check('F6 a read-only window does not write a staged import (importText)', !r1.ok && diffKeys(before3, store).length === 0, JSON.stringify({ ok: r1.ok, code: r1.code, wrote: d1 }));
  for (const k of d1) store.delete(k);
  store.set(SV0.STAGED, code.slice(6)); const before4 = snapshot(); B.SV.discardStaged(); const d2 = diffKeys(before4, store);
  check('F7 a read-only window does not delete the shared staged import (discardStaged without a key)', d2.length === 0, 'removed: ' + d2.join(',')); }

// =====================================================================================================================
section('R1-G. quota exhaustion during select and during the journal write');
reset(); { const locks = new LockMgr(), net = new Net(); const A = await win('A', { locks, net }), B = await win('B', { locks, net });
  await A.boot(); await B.boot(); A.SV.adopt({ key: 'none', raw: null, rev: 0 }); for (const m of [100, 200, 300]) { clock += 60e3; A.save(m); }
  const row = A.SV.list(Sim.checkSave).find(x => x.key === SV0.PREV); H.quota = used(); const before = snapshot();
  const s = A.SV.select(row.key, Sim.checkSave, row.hash);
  check('G1 select of the backup on a full store is refused with quota; nothing changed', !s.ok && s.code === 'quota' && diffKeys(before, store).length === 0, JSON.stringify({ code: s.code, changed: diffKeys(before, store) }));
  H.quota = Infinity;
  // G2: forced takeover; the journal write does not fit (full store), the MAIN write does
  locks.freeze('A'); net.freeze('A'); await B.SV.claim({ steal: true }); B.cont(); const aMain = raw(SV0.MAIN), epA = A.SV.writerInfo().ep;
  H.quota = used() + 10; // MAIN is replaced by a record of the same size; the journal key needs a whole record more
  const b1 = B.save(301); H.quota = Infinity;
  check('G2 (setup) the new writer\'s commit after a forced takeover, with no room for its journal', b1.journal !== true, JSON.stringify(b1));
  check('G2 a commit whose journal could not be written is not acknowledged as protected silently (ok with journal=false)', !(b1.ok && b1.journal === false), JSON.stringify({ ok: b1.ok, journal: b1.journal, meta: (JSON.parse(raw(SV0.META) || '{}').journalErr || null) }));
  const aLate = A.save(299, staleView(new Map([[SV0.EPOCH, String(epA)], [SV0.MAIN, aMain]])));
  check('G3 the old (stale-view) writer\'s late write does not destroy B\'s acknowledged $301', !b1.ok || holders(301).length > 0, JSON.stringify({ aLate: aLate.code, k301: holders(301), k299: holders(299) }));
  locks.thaw('A'); net.thaw('A'); await sleep(10); }

// =====================================================================================================================
section('R1-R. rollback: the build before R1 (4bacc22) reading storage left by R1');
let rbRoot = null; try { rbRoot = mkdtempSync(join(tmpdir(), 'vita-rb-4bacc22-')); const assetJs = execSync(`git -C "${REPO}" ls-tree -r --name-only 4bacc22 assets`, { encoding: 'utf8' }).split('\n').filter(f => f.endsWith('.js')).join(' ');
  execSync(`git -C "${REPO}" archive 4bacc22 js ${assetJs} | tar -x -C "${rbRoot}"`); if (existsSync(join(REPO, 'node_modules'))) symlinkSync(join(REPO, 'node_modules'), join(rbRoot, 'node_modules')); } catch (e) { rbRoot = null; console.log('  NOT RUN R (could not make the 4bacc22 copy: ' + e.message + ')'); check('R the rollback copy could be made (NOT RUN otherwise)', false); }
const CHILD = `
const store = new Map(Object.entries(JSON.parse((await import('fs')).readFileSync(process.env.RB_STORE, 'utf8'))));
globalThis.localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(String(k), String(v)), removeItem: k => store.delete(k), key: i => [...store.keys()][i] ?? null, get length() { return store.size; } };
const ss = new Map(); globalThis.sessionStorage = { getItem: k => ss.has(k) ? ss.get(k) : null, setItem: (k, v) => ss.set(k, String(v)), removeItem: k => ss.delete(k) };
Date.now = () => ${Date.parse('2026-12-11T18:00:00Z')};`;
async function rollbackContinue(label) { const f = join(rbRoot, 'store.json'); writeFileSync(f, JSON.stringify(Object.fromEntries(store)));
  const code = CHILD + `
(async () => { const P = await import(process.env.RB_ROOT + '/js/people.js'); P.genPopulation(2600); const Sim = await import(process.env.RB_ROOT + '/js/sim.js'); const SV = await import(process.env.RB_ROOT + '/js/saves.js');
  const s = Sim.load();
  const rows = SV.list(Sim.checkSave).filter(x => !x.empty).map(x => ({ key: x.key, ok: x.ok, money: (() => { try { return JSON.parse(SV.read(x.key)).S.money; } catch (e) { return null; } })() }));
  let saved = null; if (s) { Sim.setState(s); s.money += 1; saved = Sim.save(); }
  (await import('fs')).writeFileSync(process.env.RB_STORE, JSON.stringify(Object.fromEntries(store)));
  console.log('RBJSON' + JSON.stringify({ money: s ? s.money - (saved ? 1 : 0) : null, key: Sim.lastLoadResult && Sim.lastLoadResult.key, why: Sim.lastLoadError, rows, saved, after: [...store.keys()] })); })().catch(e => { console.log('RBJSON' + JSON.stringify({ error: String(e && e.stack || e) })); });`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, RB_ROOT: rbRoot, RB_STORE: f, NODE_OPTIONS: '' }, encoding: 'utf8', timeout: 180000 });
  const line = (r.stdout || '').split('\n').find(l => l.startsWith('RBJSON')); if (!line) return { error: (r.stderr || r.stdout || '').slice(-600) }; return JSON.parse(line.slice(6)); }
if (rbRoot) {
  // R1: plain R1 storage (records carry "ep"), plus the R1 housekeeping keys (epoch, lease, meta.writer)
  reset(); { const locks = new LockMgr(), net = new Net(); const A = await win('A', { locks, net }); await A.boot(); A.SV.adopt({ key: 'none', raw: null, rev: 0 }); for (const m of [10, 20, 30]) { clock += 60e3; A.save(m); }
    const o = await rollbackContinue('plain'); check('R1 the 4bacc22 build continues R1 records (with "ep") at the newest acknowledged progress ($30)', o.money === 30 && !o.error, JSON.stringify(o).slice(0, 400)); }
  // R2: after a forced takeover and a late write by the hung old writer: newest acknowledged commit is only in the journal
  reset(); { const locks = new LockMgr(), net = new Net(); const A = await win('A', { locks, net }), B = await win('B', { locks, net }); await A.boot(); await B.boot(); A.SV.adopt({ key: 'none', raw: null, rev: 0 });
    clock += 60e3; A.save(40); const aMain = raw(SV0.MAIN), epA = A.SV.writerInfo().ep; locks.freeze('A'); net.freeze('A'); await B.SV.claim({ steal: true }); B.cont(); clock += 60e3; B.save(50);
    clock += 60e3; A.save(45, staleView(new Map([[SV0.EPOCH, String(epA)], [SV0.MAIN, aMain]])));
    const now = freshContinue(); check('R2 (R1 build, reference) continues the journal\'s $50', now.money === 50, JSON.stringify(now));
    const o = await rollbackContinue('journal'); check('R2 the 4bacc22 build continues the newest acknowledged progress ($50, held only in the R1 journal)', o.money === 50, JSON.stringify({ money: o.money, key: o.key, rows: o.rows, error: o.error }).slice(0, 600));
    check('R2 …or at least lists it under Load game', (o.rows || []).some(x => x.money === 50), JSON.stringify(o.rows || o.error).slice(0, 400));
    // R4: roll forward again after the rollback build saved once (its record has no "ep"; its rev continues vita_rev)
    const back = JSON.parse((await import('node:fs')).readFileSync(join(rbRoot, 'store.json'), 'utf8')); store.clear(); for (const [k, v] of Object.entries(back)) store.set(k, v);
    const jBefore = [...store.keys()].filter(k => k.startsWith(SV0.WJ)); const C = await win('C', { locks: new LockMgr(), net: new Net() }); await C.boot(); C.SV.tidy(Sim.checkSave);
    check('R4 rolling forward after the rollback build saved: B\'s acknowledged $50 (journal) still exists somewhere (boot housekeeping does not delete it)', holders(50).length > 0, JSON.stringify({ journalsBefore: jBefore, k50: holders(50), main: moneyOf(raw(SV0.MAIN)) }));
    locks.thaw('A'); net.thaw('A'); }
  // R3: a load interrupted after select (the chosen record exists only as a selection copy: PREV rotated meanwhile)
  reset(); { const locks = new LockMgr(), net = new Net(); const A = await win('A', { locks, net }); await A.boot(); A.SV.adopt({ key: 'none', raw: null, rev: 0 });
    for (const m of [60, 70, 80]) { clock += 60e3; A.save(m); } const row = A.SV.list(Sim.checkSave).find(x => x.key === SV0.PREV); const sel = A.SV.select(row.key, Sim.checkSave, row.hash); clock += 60e3; A.save(90); // tab closed here
    const o = await rollbackContinue('selection'); check('R3 the 4bacc22 build continues $90 and the chosen $70 (only in the selection copy) is at least listed', o.money === 90 && (o.rows || []).some(x => x.money === 70), JSON.stringify({ money: o.money, rows: o.rows, sel: sel.copy, error: o.error }).slice(0, 600)); }
  try { rmSync(rbRoot, { recursive: true, force: true }); } catch (e) {} }

const { done } = await import('./lib.mjs'); done();
