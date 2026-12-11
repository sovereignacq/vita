// Save storage for the browser prototype (Phase 4, VITA-BUG-0076; Phase 4.1A persistence foundation, DEC-005).
// One place decides how a save reaches the browser's storage and how it comes back.
// - Every record is checked before it is stored (sim.js checkSave: the whole structure the load path uses) and read back after.
// - The main save keeps its old key (vita_save_v2), so every earlier save still loads. A record written here starts with
//   {"rev":N,"sid":"…", …}: rev is a commit number (the highest in this browser + 1), sid the page session that wrote it.
//   Both are additive: an older build ignores them.
// - Commit protocol (writeMain): validate → read the current main → refuse if another window committed a newer revision
//   (this window becomes "stale" and never writes the main save again until it reloads) or if the main save was made by a
//   newer version of VITA → copy the current main to vita_save_v2_prev (the previous commit, always) and every 10 real
//   minutes into the rolling generations (vita_gen_0..2) → write the new main, read it back → update the advisory record
//   (vita_save_meta). Interrupted at any step, the main save is either the old or the new record and PREV holds the old one.
// - A full store: only redundant copies (rolling generations older than PREV) may be removed, oldest first, and only when
//   removing all of them could free enough room. PREV, slots, archives, unreadable copies and before-update copies are never
//   removed automatically. Slots, archives and other copies are deleted only through remove(), after the player confirms.
// - Archives (earlier lives) are capped at ARCH_MAX; at the cap the player chooses what to export or delete.
// - An unreadable main save is copied aside with a verified write (vita_save_v2_unreadable, up to two different ones).
// - Import is staged (vita_import_staged, or one key per tab: vita_import_staged_<token>), tried for real by the game, and
//   committed only after it started, and only if the staged bytes are still exactly the ones this window tried (hash bound).
// Phase 4.1R step R1 (DEC-005R stage P; VITA-BUG-0137, 0138, 0139, 0156):
// - Load from Load game is bound to the record the player picked: select() captures its text and hash and writes a verified
//   copy (vita_load_sel_<hash>) before the pre-load save can rotate the source; promote() commits exactly that text. The copy
//   is removed only once MAIN holds the same bytes (modulo the rev/sid/ep envelope); until then it is listed under Recovery.
// - One writer per browser profile (coordinate()): the Web Locks API ('vita-save-writer') where it exists, otherwise a
//   localStorage lease with a heartbeat ("degraded"). Every storage mutation of saves refuses with 'read-only' in a window
//   that is not the writer. A takeover is asked over BroadcastChannel 'vita-save'; the owner saves, then yields. A forced
//   takeover (steal) is the player's confirmed choice. A writer epoch (vita_writer_epoch, +1 per acquisition) is re-read
//   immediately before each MAIN write (fencing); records carry it as "ep". After a forced takeover the new writer also writes
//   each commit to its own journal key (vita_wj_<sid>), so a late write by a hung old writer cannot destroy an acknowledged
//   commit; Continue and Recovery consider journal keys.
//   RESIDUAL RISK (honest): localStorage has no transactions. A hung old writer whose renderer has a stale storage cache can
//   still overwrite MAIN once after a forced takeover; the journal then keeps the new writer's commit and the old write is kept
//   aside at the next load, but the fencing is only as good as cross-process storage visibility. Full fencing comes with R4
//   (IndexedDB readwrite transactions with the head pointer and the conflict check in one transaction).
//   Before coordinate() is called (headless tests, tools) the module is "unmanaged": it behaves as before R1 (every window
//   writes, DEC-005 stale detection only). DEC-005 stale detection stays as a second layer in every mode.
// Storage in the artifact viewer is the browser's own, per app/browser and per profile: a save made in one does not exist in
// another. Export/import (a text code or a file) is the way to move or keep a save outside one browser.
// localStorage is read at call time (never captured at import), so headless tests can install their own.
export const SCHEMA = 3;
export const MAIN = 'vita_save_v2', PREV = 'vita_save_v2_prev', META = 'vita_save_meta', UNREAD = 'vita_save_v2_unreadable', STAGED = 'vita_import_staged';
export const SEL = 'vita_load_sel', WJ = 'vita_wj_', EPOCH = 'vita_writer_epoch', LEASE = 'vita_writer_lease';
const GEN = 'vita_gen_', SLOT = 'vita_slot_', ARCH = 'vita_archive_', PREMIG = 'vita_premig_', REVKEY = 'vita_rev', GENS = 3, SLOTS = 3, GEN_EVERY = 600000;
const LOCKNAME = 'vita-save-writer', CHAN = 'vita-save', LEASE_MS = 15000, BEAT_MS = 3000;
export const isStagedKey = k => typeof k === 'string' && (k === STAGED || k.startsWith(STAGED + '_'));
export const ARCH_MAX = 6, UNREAD_MAX = 2, KEEP_MAX = 10, BUDGET = 5000000; // DEC-007: 6 other lives; 10 kept records per life; ~5 MB storage budget (chars)

const LS = () => globalThis.localStorage;
const get = k => { try { const v = LS().getItem(k); return v == null ? null : v; } catch (e) { return null; } };
const del = k => { try { LS().removeItem(k); } catch (e) {} };
const keys = () => { try { const ls = LS(), out = []; for (let i = 0; i < ls.length; i++) out.push(ls.key(i)); return out.filter(k => typeof k === 'string'); } catch (e) { return []; } };
const isQuota = e => !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);
// what each failure means for the player (one sentence; the UI adds what to do)
export const WHY = {
  quota: 'the browser\'s storage for this page is full. Free space under Load game (delete an earlier life or slot you no longer need), or export this game',
  denied: 'this browser is blocking storage for the game',
  unavailable: 'this browser gives the game no storage here',
  broken: 'the browser\'s storage is not working (it does not keep what is written)',
  readback: 'the browser did not keep the save it was given',
  conflict: 'this life was saved in another window after this one loaded it, so this window is out of date',
  'newer-schema': 'the save in this browser was made by a newer version of VITA; it is not loaded and not changed',
  trial: 'the imported save is still being tried; it is saved once it has started',
  'archive-full': 'there are already ' + ARCH_MAX + ' earlier lives kept in this browser',
  'keep-full': 'this life already has ' + KEEP_MAX + ' kept saves in this browser',
  'read-only': 'VITA is open in another window or tab, and that one is the window that saves; this window only reads',
  changed: 'that save changed after it was chosen (another window may have saved); nothing was changed',
};
const fail = (code, why, extra) => ({ ok: false, code, why: why || WHY[code] || code, ...extra });
const errCode = e => isQuota(e) ? 'quota' : e && e.name === 'SecurityError' ? 'denied' : 'broken';

// a short random id (session, life)
export function newId() { try { const a = new Uint32Array(2); globalThis.crypto.getRandomValues(a); return a[0].toString(36) + a[1].toString(36); } catch (e) { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36); } }
// content hash (FNV-1a, 32 bit): names unreadable copies and the records a failed start skips
export function hash(s) { s = String(s); let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + s.length.toString(36); }
// the commit envelope at the front of a record, read without parsing the whole save
// {"rev":N,"sid":"…",["ep":E,]…}: ep (R1) is the writer epoch of the window that wrote it; an older build's ENV regex still
// matches (it stops at sid), and an older build ignores the field.
const ENV = /^\{"rev":(\d+),"sid":"([A-Za-z0-9]*)",(?:"ep":(\d+),)?/;
function env(text) { const m = text ? ENV.exec(text.slice(0, 96)) : null; return m ? { rev: +m[1], sid: m[2], ep: m[3] != null ? +m[3] : null } : { rev: 0, sid: null, ep: null }; }
// the record without its commit envelope, byte for byte (what a promote or import must reproduce exactly)
export function bare(text) { if (typeof text !== 'string') return null; const m = ENV.exec(text.slice(0, 96)); return m ? '{' + text.slice(m[0].length) : text; }

export function storage() { // -> { ok, code, why }: none | unavailable | denied | quota | broken
  let ls; try { ls = globalThis.localStorage; } catch (e) { return fail('denied'); }
  if (!ls || typeof ls.setItem !== 'function') return fail('unavailable');
  try { ls.setItem('vita_probe', '1'); const ok = ls.getItem('vita_probe') === '1'; try { ls.removeItem('vita_probe'); } catch (e) {} return ok ? { ok: true, code: 'none' } : fail('broken'); }
  catch (e) { return fail(errCode(e), errCode(e) === 'quota' ? 'the browser\'s storage for this page is full' : null); } }

// The page session: which commit this window is based on, and whether another window has moved past it.
const session = { sid: newId(), base: 0, active: false, stale: null, trial: false, trialRec: null, claim: null, premig: null, lastText: null, genAt: 0, protect: null };
export const sessionInfo = () => ({ sid: session.sid, base: session.base, active: session.active, stale: session.stale, trial: session.trial, trialRec: session.trialRec, writer: writerInfo() });
export const isStale = () => !!session.stale;

// ---------- Single writer (R1, VITA-BUG-0138) ----------
// mode: 'unmanaged' (coordinate() never called: every window writes, as before R1), 'locks' (Web Locks), 'lease' (degraded:
// localStorage lease + heartbeat). role: 'writer' | 'reader' | 'pending' (the claim is still being decided).
const W = { mode: 'unmanaged', role: 'writer', ep: null, since: 0, lost: null, release: null, handing: false, grant: 0, chan: null, host: {}, co: null, journal: false, journalDrop: false, waits: new Map(), beat: null, why: null };
export const writerInfo = () => ({ mode: W.mode, role: W.role, ep: W.ep, since: W.since, lost: W.lost, journal: W.journal, degraded: W.mode === 'lease', why: W.why });
export const isReadOnly = () => W.mode !== 'unmanaged' && W.role !== 'writer';
const ro = () => isReadOnly() ? fail('read-only') : null;
// the browser primitives, injectable so headless tests can drive two simulated windows deterministically
function defaultCo() { const g = globalThis; let locks = null; try { locks = g.navigator && g.navigator.locks && typeof g.navigator.locks.request === 'function' ? g.navigator.locks : null; } catch (e) {}
  return { locks, channel: name => { try { return typeof g.BroadcastChannel === 'function' ? new g.BroadcastChannel(name) : null; } catch (e) { return null; } },
    setTimeout: (f, ms) => g.setTimeout(f, ms), clearTimeout: t => g.clearTimeout(t), setInterval: (f, ms) => g.setInterval(f, ms), clearInterval: t => g.clearInterval(t) }; }
export function setCoordinator(co) { W.co = co; }
const post = m => { try { if (!W.chan) return false; W.chan.postMessage({ ...m, sid: session.sid }); return true; } catch (e) { return false; } };
function bumpEpoch() { const n = Math.max(0, Math.floor(+get(EPOCH) || 0)) + 1; try { LS().setItem(EPOCH, String(n)); } catch (e) { return null; } return get(EPOCH) === String(n) ? n : null; }
// fencing: the epoch is re-read right before a MAIN write; another acquisition since this window's makes it read-only
function fenced() { if (W.mode === 'unmanaged' || W.role !== 'writer' || W.ep == null) return false; if (+get(EPOCH) === W.ep) return false; lose('fenced'); return true; }
function acquired(steal, ep) { W.role = 'writer'; W.ep = ep !== undefined ? ep : bumpEpoch(); W.since = Date.now(); W.lost = null; W.handing = false;
  W.journal = !!steal; W.journalDrop = false; getMeta(); meta.writer = { mode: W.mode, at: W.since, ep: W.ep, sid: session.sid, forced: !!steal }; putMeta();
  post({ t: steal ? 'stolen' : 'acquired', ep: W.ep }); if (W.mode === 'lease') startBeat(); return { ok: true, mode: W.mode, ep: W.ep, forced: !!steal }; }
function lose(reason) { if (W.role !== 'writer') return; W.role = 'reader'; W.lost = reason; W.release = null; stopBeat();
  post({ t: 'yielded', ep: W.ep, reason }); try { W.host.onLost && W.host.onLost(reason); } catch (e) {} }
// Web Locks: ifAvailable (or steal); the callback's promise is held until release. -> true | false | null (locks unusable here)
function lockClaim(steal) { return new Promise(res => { let done = false; const fin = v => { if (!done) { done = true; res(v); } }; const g = ++W.grant; let got = false, p;
  try { p = W.co.locks.request(LOCKNAME, steal ? { steal: true } : { ifAvailable: true }, lock => { if (!lock) { fin(false); return null; } got = true; return new Promise(rel => { W.release = rel; fin(true); }); }); }
  catch (e) { return fin(null); }
  Promise.resolve(p).then(() => { if (got && g === W.grant) lose(W.handing ? 'handed-over' : 'released'); }, () => { if (got) { if (g === W.grant) lose('stolen'); } else fin(null); }); }); }
// degraded: a lease record { sid, ep, until } renewed by a heartbeat. Advisory only; the epoch fencing is what refuses a stale write.
const leaseRead = () => { try { const v = JSON.parse(get(LEASE) || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } };
function leaseClaim(steal) { const l = leaseRead(), now = Date.now(); if (!steal && l && l.sid !== session.sid && +l.until > now) return null;
  const ep = bumpEpoch(); try { LS().setItem(LEASE, JSON.stringify({ sid: session.sid, ep, until: now + LEASE_MS })); } catch (e) { return undefined; }
  const r = leaseRead(); return r && r.sid === session.sid ? ep : null; }
export function heartbeat() { if (W.mode !== 'lease' || W.role !== 'writer') return; const l = leaseRead();
  if (!l || l.sid !== session.sid) return lose('stolen'); try { LS().setItem(LEASE, JSON.stringify({ ...l, until: Date.now() + LEASE_MS })); } catch (e) {} }
function startBeat() { stopBeat(); try { W.beat = W.co.setInterval(heartbeat, BEAT_MS); } catch (e) {} }
function stopBeat() { if (W.beat != null) { try { W.co.clearInterval(W.beat); } catch (e) {} W.beat = null; } }
// try to become the writer. o.steal: a forced takeover the player confirmed. -> Promise<{ ok, mode, ep, code, why }>
export async function claim(o = {}) { if (W.mode === 'unmanaged' || W.role === 'writer') return { ok: true, mode: W.mode, ep: W.ep };
  if (!storage().ok) { W.why = 'storage unavailable: nothing can be written, so there is nothing to coordinate'; return acquired(false, null); }
  if (W.mode === 'locks') { const v = await lockClaim(!!o.steal); if (v === true) return acquired(!!o.steal);
    if (v === null) { W.mode = 'lease'; W.why = 'the Web Locks API is not usable here; single writer by lease (degraded)'; } else { W.role = 'reader'; return fail('read-only'); } }
  const ep = leaseClaim(!!o.steal); if (ep === undefined) return acquired(!!o.steal, null); if (ep == null) { W.role = 'reader'; return fail('read-only'); } return acquired(!!o.steal, ep); }
// start coordinating (game.js at boot). host: { onAsk() -> { ok, why } (save first, called when another window asks to take
// over), onLost(reason) (this window stopped being the writer: 'handed-over' | 'stolen' | 'fenced' | 'released') }
export function coordinate(host = {}) { W.host = host || {}; W.co = W.co || defaultCo(); W.chan = W.co.channel ? W.co.channel(CHAN) : null;
  if (W.chan) W.chan.onmessage = e => onMsg(e && e.data);
  W.mode = W.co.locks ? 'locks' : 'lease'; if (W.mode === 'lease') W.why = 'the Web Locks API is not available in this browser; single writer by lease (degraded)'; W.role = 'pending';
  return claim().then(r => { getMeta(); meta.writerMode = W.mode; putMeta(); return r; }); }
function onMsg(m) { if (!m || typeof m !== 'object' || m.sid === session.sid) return;
  if (m.t === 'ask' && W.role === 'writer') { let r; try { r = W.host.onAsk ? W.host.onAsk() : { ok: true }; } catch (e) { r = { ok: false, why: String(e && e.message || e) }; }
    if (!r || !r.ok) return post({ t: 'unsaved', id: m.id, why: (r && r.why) || 'it could not save', lastOk: getMeta().lastOk || null });
    const rev = session.base; handOver(); post({ t: 'released', id: m.id, rev }); }
  else if ((m.t === 'released' || m.t === 'unsaved') && W.waits.has(m.id)) W.waits.get(m.id)(m);
  else if (m.t === 'yielded' && W.role === 'writer' && W.journal && Number.isInteger(m.ep) && W.ep != null && m.ep < W.ep) W.journalDrop = true;
  else if ((m.t === 'acquired' || m.t === 'stolen') && W.role === 'writer' && Number.isInteger(m.ep) && W.ep != null && m.ep > W.ep) lose('stolen'); }
// give up the writer role on purpose (after a successful save); this window becomes read-only
export function handOver() { if (W.role !== 'writer' || W.mode === 'unmanaged') return; W.handing = true; const rel = W.release;
  if (W.mode === 'lease') { const l = leaseRead(); if (l && l.sid === session.sid) del(LEASE); }
  lose('handed-over'); if (rel) try { rel(); } catch (e) {} }
// release on page close (lease mode only; the browser releases a Web Lock by itself)
export function releaseWriter() { if (W.mode === 'lease' && W.role === 'writer') { const l = leaseRead(); if (l && l.sid === session.sid) del(LEASE); stopBeat(); } }
// Ask the owner to hand over: it saves, then yields. -> Promise<{ ok } | { ok:false, code: 'unsaved'|'timeout', why, lastOk }>
export function requestTakeover(timeout = 5000) { if (W.mode === 'unmanaged' || W.role === 'writer') return Promise.resolve({ ok: true });
  const id = newId(), co = W.co; return new Promise(res => { let done = false, t = null;
    const fin = v => { if (done) return; done = true; W.waits.delete(id); try { co.clearTimeout(t); } catch (e) {} res(v); };
    const tryClaim = async n => { for (let i = 0; i < n && !done; i++) { const r = await claim(); if (r.ok) return fin({ ok: true }); await new Promise(z => co.setTimeout(z, 100)); } };
    t = co.setTimeout(() => fin({ ok: false, code: 'timeout', why: 'the other window did not answer', lastOk: getMeta().lastOk || null }), timeout);
    W.waits.set(id, m => { if (m.t === 'unsaved') return fin({ ok: false, code: 'unsaved', why: m.why, lastOk: m.lastOk || null }); tryClaim(20).then(() => fin({ ok: false, code: 'timeout', why: 'the other window let go, but another one took over first', lastOk: getMeta().lastOk || null })); });
    claim().then(r => { if (r.ok) fin({ ok: true }); else post({ t: 'ask', id }); }); }); }

// advisory record (never needed to load): last good save, last error, what the main save holds
let meta = null;
export function getMeta() { try { meta = JSON.parse(get(META) || 'null') || {}; } catch (e) { meta = {}; } if (!meta || typeof meta !== 'object' || Array.isArray(meta)) meta = {}; return meta; }
function putMeta() { try { LS().setItem(META, JSON.stringify(meta)); return true; } catch (e) { return false; } }
export function noteError(why, code) { getMeta(); meta.lastErr = { at: Date.now(), why, code: code || null, sid: session.sid }; putMeta(); }

let CHK = null; // sim.js checkSave, remembered from the last call that passed it
const valid = raw => { if (raw == null) return false; if (CHK) return CHK(raw).ok; try { const d = JSON.parse(raw); return !!(d && d.S && typeof d.S === 'object'); } catch (e) { return false; } };
const savedAtOf = raw => { try { return +JSON.parse(raw).savedAt || 0; } catch (e) { return 0; } };
const genKeys = () => keys().filter(k => k.startsWith(GEN));
const archKeys = () => keys().filter(k => k.startsWith(ARCH));
const unreadKeys = () => keys().filter(k => k === UNREAD || k.startsWith(UNREAD + '_'));
const selKeys = () => keys().filter(k => k.startsWith(SEL));
const wjKeys = () => keys().filter(k => k.startsWith(WJ));
const stagedKeys = () => keys().filter(isStagedKey);

// Rolling generations that are redundant: older than (or the same as) a valid PREV. Without a valid PREV the newest valid
// generation is the last recovery copy and is kept. Oldest first.
function evictable(k) { const prev = get(PREV), prevOk = valid(prev), prevAt = prevOk ? savedAtOf(prev) : 0;
  const gs = genKeys().filter(g => g !== k).map(g => { const raw = get(g); return { key: g, raw, size: g.length + (raw ? raw.length : 0), at: raw ? savedAtOf(raw) : 0, ok: valid(raw) }; }).sort((a, b) => a.at - b.at);
  if (prevOk) return gs.filter(g => !g.ok || g.at <= prevAt || g.raw === prev);
  const newest = gs.filter(g => g.ok).pop(); return gs.filter(g => g !== newest); }
// Write one key and read it back. On a full store: work out first whether removing every redundant generation could make
// room (needed ≈ new length − current length of this key, in characters); if not, nothing is deleted and the write fails.
// -> null on success, or { code, why, evicted }
export const REV_MAX = 1e9;
let lastEvicted = [];
function put(k, text, evict = true) { let plan = null; lastEvicted = []; const removed = [];
  // the write failed even after evicting: put back what was removed, so nothing is lost for a write that cannot succeed
  const undo = () => { while (removed.length) { const x = removed.pop(); try { LS().setItem(x.key, x.raw); } catch (e) {} } lastEvicted = []; };
  for (;;) { try { LS().setItem(k, text); }
    catch (e) { const code = errCode(e); if (code !== 'quota' || !evict) { undo(); return fail(code); }
      if (!plan) { plan = evictable(k); const old = get(k), need = Math.max(1, text.length - (old == null ? -k.length : old.length)), can = plan.reduce((s, x) => s + x.size, 0); if (can < need) return fail('quota'); }
      const x = plan.shift(); if (!x) { undo(); return fail('quota'); } removed.push(x); del(x.key); lastEvicted.push(x.key); continue; }
    if (lastEvicted.length) { getMeta(); meta.evicted = { at: Date.now(), keys: lastEvicted.slice() }; putMeta(); }
    if (get(k) === text) return null; undo(); return fail('readback'); } }

// copy a record into the rolling generations (a free one, else the oldest); verified. -> key or null
function toGen(text, evict = true) { const ring = Array.from({ length: GENS }, (_, i) => GEN + i); for (const k of ring) if (get(k) === text) return k;
  const free = ring.find(k => get(k) == null) || ring.sort((a, b) => savedAtOf(get(a)) - savedAtOf(get(b)))[0]; return put(free, text, evict) ? null : free; }
// DEC-007: which life a record belongs to (S.lifeId; older records without one: name + look)
export function lifeOf(raw) { try { const S = JSON.parse(raw).S || {}; return typeof S.lifeId === 'string' ? S.lifeId : legacyLifeId(S); } catch (e) { return null; } }
// VITA-BUG-0156: the life id a record without one gets when it is loaded: the same name + look fingerprint lifeOf groups
// such records by (and the live build e584 does too), so one legacy character stays one life on every load
export function legacyLifeId(S) { return 'nl:' + (S && S.name) + ':' + JSON.stringify((S && S.look) || null); }
const archLives = () => archKeys().map(k => ({ key: k, life: lifeOf(get(k)) }));
// ---------- Commit ----------
// -> { ok, code, why, rev }. text is the whole save from sim.js serialize(); check is sim.js checkSave.
export function writeMain(text, check, info = {}) { CHK = check; const now = Date.now();
  const done = r => { if (!r.ok && r.code !== 'read-only') noteError(r.why, r.code); return r; }; // a read-only window writes nothing, not even the advisory record
  if (session.stale) return done(fail('conflict'));
  if (isReadOnly() || fenced()) return done(fail('read-only'));
  if (session.trial) return done(fail('trial'));
  const r = check(text); if (!r.ok) return done(fail('invalid', 'the game could not build a complete save (' + r.why + '); nothing was overwritten'));
  if (r.d.rev !== undefined || r.d.sid !== undefined || r.d.ep !== undefined) { // a stored record being re-committed (promote, import): its own envelope goes, byte for byte
    const b = bare(text); if (b !== text && b[0] === '{' && check(b).ok) text = b; else { const { rev: _r, sid: _s, ep: _e, ...rest } = r.d; text = JSON.stringify(rest); } }
  if (text[0] !== '{') return done(fail('invalid'));
  for (let attempt = 0; ; attempt++) {
  const cur = get(MAIN); let curOk = false;
  if (session.protect && cur != null && hash(cur) === session.protect.h) { const elsewhere = keys().some(x => x !== MAIN && x !== PREV && !isStagedKey(x) && !x.startsWith(SEL) && !x.startsWith(WJ) && get(x) === cur);
    const k = elsewhere ? { ok: true } : session.protect.failed ? keepUnreadable(cur) : archive(check, cur, session.protect.next);
    if (!k.ok) return done(fail(k.code === 'archive-full' || k.code === 'unread-full' ? k.code : k.code || 'quota', 'the save this one replaces could not be kept anywhere else (' + k.why + '); nothing was overwritten. Free a place in Load game, or export this game'));
    session.protect = null; }
  if (cur != null) {
    if (cur === session.lastText) curOk = true; // what this window committed last: known good
    else { const c = check(cur), claimed = session.claim && session.claim === hash(cur);
      if (c.ok) { curOk = true; const e = { rev: Number.isInteger(c.d.rev) ? c.d.rev : 0, sid: typeof c.d.sid === 'string' ? c.d.sid : null, ep: Number.isInteger(c.d.ep) ? c.d.ep : null };
        if (!claimed && e.sid && e.sid !== session.sid) {
          // Another window's record where this window's own last commit should be. Two cases:
          // - a higher revision than this window is based on, from a window that is not fenced out: newer work elsewhere →
          //   this window is out of date (DEC-005 stale), nothing is written;
          // - a late write: from a fenced-out writer (older epoch, R1), or with a revision at or below this window's base.
          //   The second is what a window with a stale storage view writes (reproduced in a real browser at 4bacc22: a tab busy
          //   400 s numbered its commit from the rev it last saw, 7, while the other tab was at 19, so the revision check
          //   passed it and the other tab then overwrote it). It was acknowledged to its window, so it is kept (this life's
          //   kept progress) before it is replaced; if it cannot be kept, this window stops (stale) rather than overwrite it.
          const late = (W.mode !== 'unmanaged' && W.role === 'writer' && W.ep != null && e.ep != null && e.ep < W.ep) || e.rev <= session.base;
          const k = late ? archive(check, cur, lifeOf(text)) : null;
          if (k && k.ok) { getMeta(); meta.fenced = { at: now, rev: e.rev, ep: e.ep, sid: e.sid, kept: k.key || null }; putMeta(); }
          else { session.stale = { rev: e.rev, savedAt: c.d.savedAt || null, name: c.d.S.name }; return done(fail('conflict')); } } }
      else if (c.code === 'newer-schema') { if (!claimed) return done(fail('newer-schema')); }
      else { const k = keepUnreadable(cur); if (!k.ok) return done(fail(k.code === 'quota' ? 'quota' : k.code, 'the damaged save already in storage could not be set aside first (' + k.why + '); nothing was overwritten')); } } }
  // a save in an older format is kept once, as it was, before anything replaces it
  if (session.premig && !session.premig.done) { const p = session.premig; if (get(p.key) !== p.raw) { const e = put(p.key, p.raw); if (e) return done(fail(e.code, 'the copy of your save from before the update could not be kept (' + e.why + '); nothing was overwritten')); } p.done = true; }
  if (curOk) { const e = put(PREV, cur); if (e) return done(fail(e.code, 'the backup of the previous save could not be written (' + e.why + '); nothing was overwritten'));
    if (now - session.genAt > GEN_EVERY) { session.genAt = now; toGen(cur, false); } }
  // R1 (VITA-BUG-0138): re-read right before the main write. Another window (or a hung old writer) that committed since the
  // check above means the check is void: run it again once against what is there now; a second change gives up (conflict).
  if (get(MAIN) !== cur) { if (attempt < 1) continue; session.stale = staleOf(get(MAIN)); return done(fail('conflict')); }
  if (fenced()) return done(fail('read-only'));
  const revNo = Math.min(REV_MAX, Math.max(Math.min(+get(REVKEY) || 0, REV_MAX - 1), Math.min(env(cur).rev, REV_MAX - 1), Math.min(session.base, REV_MAX - 1)) + 1);
  const out = '{"rev":' + revNo + ',"sid":"' + session.sid + '",' + (W.mode !== 'unmanaged' && W.ep != null ? '"ep":' + W.ep + ',' : '') + text.slice(1);
  // after a forced takeover: the commit goes to this window's journal first, so a late write by the old writer cannot destroy it
  let journal = null; if (W.journal && W.role === 'writer') { const je = put(WJ + session.sid, out, false); journal = !je; if (je) { getMeta(); meta.journalErr = { at: now, why: je.why }; putMeta(); } }
  const e = put(MAIN, out);
  if (e) { if (e.code === 'readback' && cur != null && curOk) { try { LS().setItem(MAIN, cur); } catch (er) {} } return done(fail(e.code, e.why)); }
  try { LS().setItem(REVKEY, String(revNo)); } catch (er) {}
  session.lastText = out; session.base = revNo; session.claim = null; session.active = true;
  // the old writer confirmed it let go, and MAIN now holds this commit: the journal has done its work
  if (W.journal && W.journalDrop && get(MAIN) === out) { del(WJ + session.sid); W.journal = false; W.journalDrop = false; journal = null; }
  getMeta(); meta.main = { ...info, savedAt: now, bytes: out.length, schema: SCHEMA, rev: revNo, ep: W.ep }; meta.lastOk = now; meta.rev = revNo; meta.lastErr = null;
  const metaOk = putMeta(); askPersist();
  return { ok: true, code: 'none', rev: revNo, metaOk, journal }; } }
// ask the browser once to keep this page's storage (best-effort; the answer is recorded)
function askPersist() { try { if (meta.persistAsked) return; const st = globalThis.navigator && navigator.storage; if (!st || !st.persist) return; meta.persistAsked = Date.now(); putMeta();
  st.persist().then(v => { getMeta(); meta.persisted = !!v; putMeta(); }, () => {}); } catch (e) {} }

// A load tells the session what it is based on. Loading anything but the main save means this window will replace the main
// save on purpose (the player chose it): that exact main record is "claimed", so it is not taken for another window's work.
export function adopt(o) { const cur = get(MAIN); session.active = true; session.stale = null; session.trial = !!o.trial;
  session.trialRec = o.trial && o.raw != null ? { key: o.key, hash: hash(o.raw) } : null; // VITA-BUG-0139: the exact bytes this window tries
  const auto = o.key === MAIN || o.key === PREV || String(o.key).startsWith(GEN) || String(o.key).startsWith(WJ);
  session.base = Math.max(auto ? Math.min(o.rev || 0, REV_MAX) : 0, o.key === MAIN ? 0 : Math.min(env(cur).rev, REV_MAX)); session.lastText = o.key === MAIN ? o.raw : null;
  session.claim = o.key !== MAIN && cur != null ? hash(cur) : null;
  session.protect = o.protect && cur != null ? { h: hash(cur), failed: o.protect === 'failed', next: o.raw != null ? lifeOf(o.raw) : null } : null; }
// a save in an older format is copied once (vita_premig_<schema>_<time>) before the first commit replaces it
export function notePremig(raw, schema, savedAt) { session.premig = { key: PREMIG + schema + '_' + (savedAt || hash(raw)), raw, done: false }; }
// another window wrote the main save (storage event, or this window became visible again)
export function observe(text = get(MAIN)) { if (!session.active || session.stale || text == null || text === session.lastText) return session.stale;
  const e = env(text), late = W.mode !== 'unmanaged' && W.role === 'writer' && W.ep != null && e.ep != null && e.ep < W.ep; // a fenced-out window's late write: writeMain keeps it aside
  if (e.sid && e.sid !== session.sid && e.rev > session.base && !late) session.stale = staleOf(text);
  return session.stale; }
function staleOf(text) { let name = null, savedAt = null; try { const d = JSON.parse(text); name = d.S && d.S.name; savedAt = d.savedAt; } catch (er) {} return { rev: env(text).rev, savedAt, name }; }

// ---------- What is stored ----------
const GROUP = { main: 0, backup: 0, slot: 1, archive: 2, recovery: 3 };
// every stored save the player could go back to, grouped (this life, slots, earlier lives, recovery), newest first in each
export function list(check) { CHK = check;
  const one = (key, kind, label, role) => { const raw = get(key); if (raw == null) return null; const r = check(raw), d = r.d;
    const base = { key, kind, role: role || kind, label, group: GROUP[kind], bytes: raw.length, hash: hash(raw), deletable: kind === 'slot' || kind === 'archive' || kind === 'recovery' || role === 'older' || role === 'premig' };
    const S = d && d.S && typeof d.S === 'object' ? d.S : {}, info = { name: typeof S.name === 'string' ? S.name : null, gameT: typeof S.t === 'number' ? S.t : null, savedAt: d && +d.savedAt || null, schema: d ? d.schema || 2 : null, rev: d && Number.isInteger(d.rev) ? d.rev : 0, lifeId: typeof S.lifeId === 'string' ? S.lifeId : null };
    info.life = lifeOf(raw); return r.ok ? { ...base, ...info, ok: true } : { ...base, ...(r.code === 'newer-schema' ? info : {}), ok: false, code: r.code, why: r.why }; };
  const out = [one(MAIN, 'main', 'Current save'), one(PREV, 'backup', 'Backup', 'prev')];
  for (const k of genKeys()) out.push(one(k, 'backup', 'Older backup', 'older'));
  for (const k of keys().filter(k => k.startsWith(PREMIG))) out.push(one(k, 'backup', 'Before update', 'premig'));
  for (let i = 1; i <= SLOTS; i++) out.push(one(SLOT + i, 'slot', 'Slot ' + i) || { key: SLOT + i, kind: 'slot', role: 'slot', group: 1, label: 'Slot ' + i, empty: true });
  for (const k of archKeys()) out.push(one(k, 'archive', 'Earlier life'));
  for (const k of unreadKeys()) out.push(one(k, 'recovery', 'Unreadable copy', 'unreadable'));
  for (const k of stagedKeys()) out.push(one(k, 'recovery', 'Import not started yet', 'staged'));
  for (const k of selKeys()) out.push(one(k, 'recovery', 'Chosen to load (not loaded yet)', 'selection')); // R1: kept until MAIN holds it
  for (const k of wjKeys()) out.push(one(k, 'recovery', 'Save journal (another window took over)', 'journal'));
  { const m = out[0]; if (m && m.ok) for (const x of out) if (x && x.kind === 'archive' && x.life && x.life === m.life) { x.group = GROUP.main; x.label = 'Kept progress'; x.kept = true; } }
  { const m = out[0], life = m && m.ok ? m.lifeId : null; // a backup of a different life is not "this life"
    if (life) for (const x of out) if (x && x.kind === 'backup' && x.ok && x.lifeId && x.lifeId !== life) { x.group = GROUP.archive; x.label = x.label + ' (earlier life)'; } }
  const rank = x => x.role === 'main' ? 0 : x.role === 'prev' ? 1 : 2;
  return out.filter(Boolean).sort((a, b) => a.group - b.group || rank(a) - rank(b) || (b.savedAt || 0) - (a.savedAt || 0)); }

export function any() { return [MAIN, PREV, ...genKeys(), ...keys().filter(k => k.startsWith(SLOT) || k.startsWith(ARCH) || k.startsWith(PREMIG) || k.startsWith(WJ) || k.startsWith(SEL))].some(k => get(k) != null); }
export function anyStored() { return any() || unreadKeys().length > 0 || stagedKeys().length > 0; }
export const read = k => get(k);
// DEC-007: storage use by tier (characters; localStorage counts UTF-16 units) against a conservative budget
export function usage() { const t = { current: 0, autosave: 0, slots: 0, kept: 0, lives: 0, recovery: 0, other: 0 }; const ml = get(MAIN) != null ? lifeOf(get(MAIN)) : null; let all = 0;
  for (const k of keys()) { const v = get(k) || '', n = k.length + v.length; all += n;
    const tier = k === MAIN ? 'current' : k === PREV || k.startsWith(GEN) ? 'autosave' : k.startsWith(SLOT) ? 'slots' : k.startsWith(ARCH) ? (lifeOf(v) === ml ? 'kept' : 'lives') : k.startsWith(UNREAD) || k.startsWith(PREMIG) || isStagedKey(k) || k.startsWith(SEL) || k.startsWith(WJ) ? 'recovery' : 'other'; t[tier] += n; }
  return { used: all, budget: BUDGET, share: all / BUDGET, tiers: t }; }

// records a failed start skips for the rest of this tab's session (sessionStorage vita_skip: content hashes)
export function skips() { try { const v = JSON.parse(sessionStorage.getItem('vita_skip') || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
export function addSkip(h) { try { const v = skips(); if (!v.includes(h)) v.push(h); sessionStorage.setItem('vita_skip', JSON.stringify(v.slice(-10))); return true; } catch (e) { return false; } }
// Continue resumes the most recent committed save of this browser: among the readable automatic records (main, PREV,
// rolling generations, R1 write journals; never slots, archives or imports unless promoted) the highest commit revision wins. When either
// record has no revision (written before Phase 4.1A, or by an older build after a rollback) the later savedAt wins.
// A tie goes to the main save. Records listed in vita_skip (they failed to start this session) are passed over.
export function pickContinue(check) { CHK = check; const sk = skips();
  const c = [MAIN, PREV, ...genKeys(), ...wjKeys()].map(k => ({ key: k, raw: get(k) })).filter(x => x.raw != null && !(sk.length && sk.includes(hash(x.raw)))).map(x => ({ ...x, r: check(x.raw) })).filter(x => x.r.ok);
  const rv = x => Number.isInteger(x.r.d.rev) ? x.r.d.rev : 0, at = x => +x.r.d.savedAt || 0, ep = x => Number.isInteger(x.r.d.ep) ? x.r.d.ep : null;
  // R1: a later writer epoch wins over a higher revision (a late write by a fenced-out window can carry a higher rev number)
  const better = (a, b) => { if (ep(a) != null && ep(b) != null && ep(a) !== ep(b)) return ep(a) > ep(b); if (rv(a) && rv(b) && rv(a) !== rv(b)) return rv(a) > rv(b); if (at(a) !== at(b)) return at(a) > at(b); return a.key === MAIN && b.key !== MAIN; };
  let best = null; for (const x of c) if (!best || better(x, best)) best = x; return best ? { ...best, rev: rv(best) } : null; }
export const newestAuto = pickContinue; // the name used before Phase 4.1A

// ---------- Copies the player keeps ----------
// copy the main save to a slot (the player confirmed overwriting what was there)
export function toSlot(n, check) { CHK = check; { const g = ro(); if (g) return g; } const cur = get(MAIN); if (!cur || !check(cur).ok) return fail('invalid', 'there is no complete save to copy yet'); const e = put(SLOT + n, cur); return e ? e : { ok: true }; }
// keep a record as an earlier life. text defaults to the main save. A copy identical to a stored slot or archive is not
// stored twice. At ARCH_MAX the player has to choose (code 'archive-full', with the list).
export function archive(check, text = get(MAIN), nextLife) { CHK = check; if (text == null) return { ok: true, none: true }; { const g = ro(); if (g) return g; } const r = check(text);
  if (!r.ok && r.code !== 'newer-schema') { const k = keepUnreadable(text); return k.ok ? { ok: true, key: k.key, unreadable: true } : k; }
  for (const k of [...archKeys(), ...Array.from({ length: SLOTS }, (_, i) => SLOT + (i + 1))]) if (get(k) === text) return { ok: true, key: k, dup: true };
  { const main = get(MAIN), next = nextLife !== undefined ? nextLife : text !== main && main != null ? lifeOf(main) : null, L = lifeOf(text), al = archLives();
    if (L && L === next) { if (al.filter(x => x.life === L).length >= KEEP_MAX) return fail('keep-full', null, { list: list(check).filter(x => x.kind === 'archive' && x.life === L) }); }
    else { const lives = new Set(al.map(x => x.life)); lives.add(L); lives.delete(next); if (lives.size > ARCH_MAX) return fail('archive-full', null, { list: list(check).filter(x => x.kind === 'archive' && x.life !== next) }); } }
  let key = ARCH + ((r.d && +r.d.savedAt) || Date.now()); for (let i = 2; get(key) != null; i++) key = ARCH + ((r.d && +r.d.savedAt) || Date.now()) + '_' + i;
  const e = put(key, text); return e ? e : { ok: true, key, name: r.d && r.d.S && r.d.S.name }; }
// Set the current main save aside before something else becomes the main save: a readable (or newer-version) one becomes an
// earlier life, an unreadable one is kept as an unreadable copy. On success this window may replace exactly that record.
export function setAside(check, nextLife) { { const g = ro(); if (g) return g; } const cur = get(MAIN); if (cur == null) { session.claim = null; return { ok: true, none: true }; }
  const a = archive(check, cur, nextLife); if (!a.ok) return a; session.claim = hash(cur); session.stale = null; session.base = Math.max(session.base, env(cur).rev); return a; }
// VITA-BUG-0137: bind a load to the record the player picked. Called when the player picks it, before anything else is
// written (the pre-load save rotates PREV and the generations). expect: the hash the Load game row was built from (list()).
// A verified copy goes to vita_load_sel_<hash>; it is listed under Recovery until MAIN holds the same bytes. For a source the
// commit path never rewrites (slot, earlier life, before-update, import, recovery copy) a copy that cannot be written (full
// store) is not required; for PREV, a rolling generation or a journal it is, and the load is refused with nothing changed.
// -> { ok, key, hash, copy, name } | { ok:false, code, why }
export function select(key, check, expect) { CHK = check; { const g = ro(); if (g) return g; }
  const raw = get(key); if (raw == null) return fail('changed', 'that save is no longer in this browser (another window may have changed it); nothing was changed');
  const h = hash(raw); if (expect && h !== expect) return fail('changed');
  const r = check(raw); if (!r.ok) return fail(r.code === 'newer-schema' ? 'newer-schema' : 'invalid', r.why);
  if (key === MAIN || key.startsWith(SEL)) return { ok: true, key, hash: h, copy: key === MAIN ? null : key, name: r.d.S.name };
  const rotating = key === PREV || key.startsWith(GEN) || key.startsWith(WJ); let copy = SEL + '_' + h;
  if (get(copy) !== raw) { const e = put(copy, raw); if (e) { if (rotating) return fail(e.code, 'a safe copy of the chosen save could not be made first (' + e.why + '); nothing was changed. Export it (Load game → the row), or make room'); copy = null; } }
  return { ok: true, key, hash: h, copy, name: r.d.S.name }; }
// put a chosen save back as the main one; the main save it replaces is set aside first, never dropped. sel: a selection from
// select() (the game), or a key (selected now). The text committed is exactly the selected text (hash checked); MAIN then
// holds the same bytes apart from the envelope. On any failure the selected record and the current main save both remain.
export function promote(sel, check) { CHK = check; { const g = ro(); if (g) return g; }
  if (typeof sel === 'string') { if (sel === MAIN) return { ok: true }; const s = select(sel, check); if (!s.ok) return s; sel = s; }
  if (!sel || !sel.key || !sel.hash) return fail('invalid', 'no save was chosen');
  if (sel.key === MAIN) return { ok: true };
  let raw = sel.copy ? get(sel.copy) : null; if (raw == null || hash(raw) !== sel.hash) raw = get(sel.key);
  if (raw == null || hash(raw) !== sel.hash) return fail('changed', 'the chosen save is no longer the one that was picked (another window may have changed it); nothing was changed' + (sel.copy && get(sel.copy) != null ? '. The copy made when it was picked is under Load game → Recovery' : ''));
  const r = check(raw); if (!r.ok) return fail(r.code === 'newer-schema' ? 'newer-schema' : 'invalid', r.why);
  const a = setAside(check, lifeOf(raw)); if (!a.ok) return a; // kept until the player deletes it (same life: kept progress, DEC-007)
  const w = writeMain(raw, check, { name: r.d.S.name, gameT: r.d.S.t, lifeId: r.d.S.lifeId });
  if (!w.ok) return { ...w, kept: sel.copy && get(sel.copy) != null ? sel.copy : sel.key };
  if (bare(get(MAIN)) !== bare(raw)) return fail('readback', 'the browser did not keep the chosen save as the current one; the chosen save is kept under Load game');
  if (sel.copy && sel.copy !== MAIN) del(sel.copy); // MAIN now holds exactly these bytes: the selection copy has done its work
  return { ...w, archived: a.key }; }
// Housekeeping when this window becomes the writer (boot): a selection copy or a write journal that MAIN (or a record the
// player keeps: slot, earlier life, before-update) already holds is removed; anything else stays under Recovery.
export function tidy(check) { if (isReadOnly()) return { removed: [] }; CHK = check || CHK; const removed = [], main = get(MAIN), mb = bare(main), me = env(main);
  const stable = () => keys().filter(k => k.startsWith(SLOT) || k.startsWith(ARCH) || k.startsWith(PREMIG)).map(get);
  for (const k of selKeys()) { const v = get(k); if (v == null) continue; if ((mb != null && bare(v) === mb) || stable().includes(v)) { del(k); removed.push(k); } }
  for (const k of wjKeys()) { if (k === WJ + session.sid) continue; const v = get(k); if (v == null) continue; const e = env(v);
    // superseded: MAIN is the same commit, or a later one (a higher writer epoch, or the same epoch and a higher revision)
    const sup = main === v || (main != null && valid(main) && (me.ep != null && e.ep != null ? me.ep > e.ep || (me.ep === e.ep && me.rev >= e.rev) : me.ep == null && me.rev > e.rev));
    if (sup) { del(k); removed.push(k); } }
  return { removed }; }
// Keep an unreadable record aside with a verified write: vita_save_v2_unreadable first, then one more different copy.
// Never replaces a different kept copy. -> { ok, key } or { ok:false, code, why }
export function keepUnreadable(raw) { if (raw == null) return { ok: true, none: true }; { const g = ro(); if (g) return g; } const ks = unreadKeys();
  for (const k of ks) if (get(k) === raw) return { ok: true, key: k, already: true };
  if (ks.length >= UNREAD_MAX) return fail('unread-full', 'two damaged copies are already kept (Load game → Recovery); delete one there to keep this one');
  const key = get(UNREAD) == null ? UNREAD : UNREAD + '_' + hash(raw); const e = put(key, raw); return e ? e : { ok: true, key }; }
// delete one stored copy after the player confirmed. Never the main save or PREV; a rolling generation only while PREV is good.
export function remove(key) { { const g = ro(); if (g) return g; } if (key === MAIN || key === PREV || key === META) return fail('refused', 'that save cannot be deleted here');
  const ok = key.startsWith(SLOT) || key.startsWith(ARCH) || key.startsWith(PREMIG) || key === UNREAD || key.startsWith(UNREAD + '_') || isStagedKey(key) || key.startsWith(SEL) || key.startsWith(WJ) || (key.startsWith(GEN) && valid(get(PREV)));
  if (!ok) return fail('refused', 'that save cannot be deleted here'); del(key); return get(key) == null ? { ok: true } : fail('broken'); }

// ---------- Export / import ----------
// export: the given save text (the game passes its in-memory state) as one line the player can copy, paste or keep in a file
export function exportText(text = get(MAIN)) { return text ? 'VITA1:' + text : null; }
// a pasted or loaded code, cleaned of what phones and chat apps add: spaces around it, a byte-order mark, zero-width
// characters, line breaks anywhere (a save has none of its own), the VITA1: prefix once, twice or not at all
// Paste debris (BOM, zero-width spaces/joiners, word joiners, soft hyphens, line breaks) is removed outside JSON strings;
// inside a string only line breaks go (JSON forbids raw ones), so names such as emoji ZWJ sequences survive a round trip.
// aggressive: remove the debris everywhere (fallback for a code that does not check out the gentle way).
const JUNK = /[\uFEFF\u200B-\u200D\u2060\u00AD]/;
export function normaliseCode(text, aggressive) { let t = String(text == null ? '' : text);
  if (aggressive) t = t.replace(/[\uFEFF\u200B-\u200D\u2060\u00AD]/g, '').replace(/[\r\n]+/g, '');
  else { let o = '', inStr = false;
    for (let i = 0; i < t.length; i++) { const ch = t[i];
      if (ch === '\r' || ch === '\n') continue;
      if (inStr) { o += ch; if (ch === '\\') { let n = i + 1; while (n < t.length && (t[n] === '\r' || t[n] === '\n')) n++; if (n < t.length) { o += t[n]; i = n; } } else if (ch === '"') inStr = false; continue; }
      if (JUNK.test(ch)) continue; if (ch === '"') inStr = true; o += ch; }
    t = o; }
  t = t.trim(); while (/^VITA1:/i.test(t)) t = t.slice(6).trim(); return t; }
// Import only checks and stages the code (verified write). The game then reloads, starts the staged save for real, and only
// if that worked commits it (commitImport). opts.tab: stage under a key of its own (vita_import_staged_<token>; the game
// keeps the key and the hash in sessionStorage across the reload), so another window's import cannot replace it. Without it
// the legacy shared key vita_import_staged is used (still listed and readable).
// -> { ok, staged, key, hash, name, gameT, savedAt } or { ok:false, code, why, errors }
export function importText(text, check, opts = {}) { CHK = check; let raw = normaliseCode(text); if (!raw) return fail('import-invalid', 'the box is empty');
  let r = check(raw); if (!r.ok && r.code !== 'newer-schema') { const raw2 = normaliseCode(text, true), r2 = check(raw2); if (r2.ok) { raw = raw2; r = r2; } } if (!r.ok) return fail(r.code === 'newer-schema' ? 'newer-schema' : 'import-invalid', r.code === 'newer-schema' ? 'that save was made by a newer version of VITA and cannot be loaded by this one' : 'that is not a complete VITA save (' + r.why + ')', { errors: r.errors || [] });
  const key = opts.tab ? STAGED + '_' + newId() : STAGED;
  const e = put(key, raw); if (e) return fail(e.code, 'the save could not be prepared for loading (' + e.why + ')');
  return { ok: true, staged: true, key, hash: hash(raw), name: r.d.S.name, gameT: r.d.S.t, savedAt: r.d.savedAt || null }; }
// The staged import started: keep the current main save as an earlier life, then commit the import as the main save.
// VITA-BUG-0139: only the exact bytes this window tried (adopt() recorded key + hash when the trial loaded) are committed;
// bind (optional, { key, hash } from importText, kept by the game) must name the same record. Anything else is refused.
export function commitImport(check, bind) { CHK = check; { const g = ro(); if (g) return g; } const t = session.trialRec;
  if (!session.trial || !t) return fail('import-invalid', 'no import is being tried in this window');
  if (bind && (bind.key !== t.key || bind.hash !== t.hash)) return fail('changed', 'the save being tried is not the one that was imported in this window; nothing was changed');
  const raw = get(t.key); if (raw == null) return fail('import-invalid', 'the staged import is gone (it may have been removed in another window); nothing was changed. Export this game to keep it');
  if (hash(raw) !== t.hash) return fail('changed', 'the staged import was replaced (another window imported a different save); nothing was changed. Export this game, or import it again');
  const r = check(raw); if (!r.ok) return fail('import-invalid', 'the staged import is damaged (' + r.why + ')');
  const a = setAside(check, lifeOf(raw)); if (!a.ok) return a; session.trial = false;
  const w = writeMain(raw, check, { name: r.d.S.name, gameT: r.d.S.t, lifeId: r.d.S.lifeId }); if (!w.ok) { session.trial = true; return w; }
  if (bare(get(MAIN)) === bare(raw)) del(t.key); session.trialRec = null; return { ...w, archived: a.key || null, archivedName: a.name || null }; }
// drop a staged import (key: the one this window staged or tried; no key: the legacy shared key and this window's trial)
export function discardStaged(key) { const ks = key ? [key] : [STAGED, session.trialRec && session.trialRec.key].filter(Boolean);
  for (const k of ks) if (isStagedKey(k)) del(k); if (!key || (session.trialRec && session.trialRec.key === key)) { session.trial = false; session.trialRec = null; } }
