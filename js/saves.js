// Save storage for the browser prototype (Phase 4, VITA-BUG-0076).
// One place decides how a save reaches the browser's storage and how it comes back:
// - a save is checked before it is stored (it must parse back into a complete character) and read back after;
// - the main save keeps its old key (vita_save_v2) so every earlier save still loads;
// - rolling generations: the save being replaced becomes a backup at most every 10 real minutes, three kept (vita_gen_0..2),
//   plus the long-standing vita_save_v2_prev;
// - manual slots (vita_slot_1..3) and archives of a life the player replaced by starting a new one (vita_archive_<time>);
// - a small metadata record (vita_save_meta) says what was saved, when, and the last error, so the title screen can explain
//   a missing save instead of only greying out Continue;
// - nothing here deletes a main save, a slot or an archive. When storage is full, the oldest rolling generation goes first,
//   then the old backup; if it still does not fit, the save is refused and the player is told.
// Storage in the artifact viewer is the browser's own, per app/browser and per profile: a save made in one does not exist in
// another. Export/import (a text code) is the way to move or keep a save outside one browser.
export const SCHEMA = 3;
export const MAIN = 'vita_save_v2', PREV = 'vita_save_v2_prev', META = 'vita_save_meta';
const GEN = 'vita_gen_', SLOT = 'vita_slot_', ARCH = 'vita_archive_', GENS = 3, SLOTS = 3, GEN_EVERY = 600000;

const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const del = k => { try { localStorage.removeItem(k); } catch (e) {} };
const keys = () => { try { const out = []; for (let i = 0; i < localStorage.length; i++) out.push(localStorage.key(i)); return out; } catch (e) { return []; } };

export function storage() { // -> { ok, why }
  try { localStorage.setItem('vita_probe', '1'); const ok = localStorage.getItem('vita_probe') === '1'; localStorage.removeItem('vita_probe'); return ok ? { ok: true } : { ok: false, why: 'storage does not keep what is written' }; }
  catch (e) { return { ok: false, why: e && e.name === 'QuotaExceededError' ? 'storage is full' : 'this browser is blocking storage for the game' }; } }

let meta = null;
export function getMeta() { if (meta) return meta; try { meta = JSON.parse(get(META) || 'null') || {}; } catch (e) { meta = {}; } return meta; }
function putMeta() { try { localStorage.setItem(META, JSON.stringify(meta)); } catch (e) {} }
export function noteError(why) { getMeta(); meta.lastErr = { at: Date.now(), why }; putMeta(); }

// write one key; on a full store make room from rolling generations only, then the old backup
function put(k, text) {
  const room = [...genKeys().sort((a, b) => (genTime(a) - genTime(b))), PREV].filter(x => x !== k && get(x) != null);
  for (;;) { try { localStorage.setItem(k, text); return get(k) === text ? null : 'the browser did not keep the save it was given'; }
    catch (e) { const full = e && (e.name === 'QuotaExceededError' || e.code === 22); if (!full) return 'this browser is blocking storage for the game'; const drop = room.shift(); if (!drop) return 'the browser\'s storage for this page is full'; del(drop); } } }
const genKeys = () => keys().filter(k => k.startsWith(GEN));
const genTime = k => { try { return JSON.parse(get(k)).savedAt || 0; } catch (e) { return 0; } };

// -> { ok, why }. text is the whole save; check is sim.js checkSave
let genAt = 0;
export function writeMain(text, check, info) {
  if (!check(text).ok) return { ok: false, why: 'the game could not build a complete save (nothing was overwritten)' };
  const now = Date.now(); const cur = get(MAIN);
  if (cur && cur !== text && now - genAt > GEN_EVERY && check(cur).ok) { genAt = now; // the save being replaced becomes a backup
    const ring = Array.from({ length: GENS }, (_, i) => GEN + i); const free = ring.find(k => get(k) == null) || ring.sort((a, b) => genTime(a) - genTime(b))[0];
    put(free, cur); put(PREV, cur); }
  const err = put(MAIN, text);
  getMeta(); if (err) { meta.lastErr = { at: now, why: err }; putMeta(); return { ok: false, why: err }; }
  meta.main = { ...info, savedAt: now, bytes: text.length, schema: SCHEMA }; meta.lastOk = now; meta.lastErr = null; putMeta(); return { ok: true }; }

// every stored save the player could go back to, newest first within each kind
export function list(check) {
  const one = (key, kind, label) => { const raw = get(key); if (raw == null) return null; const r = check(raw);
    if (!r.ok) return { key, kind, label, ok: false, why: r.why, bytes: raw.length };
    const d = r.d; return { key, kind, label, ok: true, name: d.S.name, gameT: d.S.t, savedAt: d.savedAt || null, schema: d.schema || 2, bytes: raw.length }; };
  const out = [one(MAIN, 'main', 'Current save'), one(PREV, 'backup', 'Backup')];
  for (const k of genKeys()) out.push(one(k, 'backup', 'Older backup'));
  for (let i = 1; i <= SLOTS; i++) out.push(one(SLOT + i, 'slot', 'Slot ' + i) || { key: SLOT + i, kind: 'slot', label: 'Slot ' + i, empty: true });
  for (const k of keys().filter(k => k.startsWith(ARCH))) out.push(one(k, 'archive', 'Earlier life'));
  return out.filter(Boolean).sort((a, b) => ({ main: 0, slot: 1, backup: 2, archive: 3 })[a.kind] - ({ main: 0, slot: 1, backup: 2, archive: 3 })[b.kind] || (b.savedAt || 0) - (a.savedAt || 0)); }

export function any() { return [MAIN, PREV, ...genKeys(), ...keys().filter(k => k.startsWith(SLOT) || k.startsWith(ARCH))].some(k => get(k) != null); }
export const read = k => get(k);
// the newest readable save of all the automatic ones (main, backup, generations)
export function newestAuto(check) { const c = [MAIN, PREV, ...genKeys()].map(k => ({ k, raw: get(k) })).filter(x => x.raw != null).map(x => ({ ...x, r: check(x.raw) })).filter(x => x.r.ok);
  c.sort((a, b) => (b.r.d.savedAt || 0) - (a.r.d.savedAt || 0) || (a.k === MAIN ? -1 : 1)); return c[0] || null; }

export function toSlot(n, check) { const cur = get(MAIN); if (!cur || !check(cur).ok) return { ok: false, why: 'there is no complete save to copy yet' }; const err = put(SLOT + n, cur); return err ? { ok: false, why: err } : { ok: true }; }
// put a chosen save back as the main one; the main save it replaces is archived first, never dropped
export function promote(key, check) { const raw = get(key); const r = check(raw); if (!r.ok) return { ok: false, why: r.why };
  const cur = get(MAIN); if (cur && cur !== raw && check(cur).ok) { const a = archive(check); if (!a.ok) return a; }
  const err = put(MAIN, raw); return err ? { ok: false, why: err } : { ok: true }; }
export function archive(check) { const cur = get(MAIN); if (!cur) return { ok: true, none: true }; const r = check(cur); if (!r.ok) return { ok: true, none: true };
  const k = ARCH + (r.d.savedAt || Date.now()); if (get(k) === cur) return { ok: true }; const err = put(k, cur); return err ? { ok: false, why: err } : { ok: true, key: k }; }

// export/import: the save as one line of text the player can copy and paste (the viewer refuses file downloads)
export function exportText() { const cur = get(MAIN); return cur ? 'VITA1:' + cur : null; }
export function importText(text, check) { const t = String(text || '').trim(); const raw = t.startsWith('VITA1:') ? t.slice(6) : t; const r = check(raw);
  if (!r.ok) return { ok: false, why: 'that is not a complete VITA save (' + r.why + ')' }; const a = archive(check); if (!a.ok) return a;
  const err = put(MAIN, raw); return err ? { ok: false, why: err } : { ok: true, name: r.d.S.name }; }
