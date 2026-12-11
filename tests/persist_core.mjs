// Phase 4.1A persistence, headless (Node), against the game's own modules (js/saves.js, js/sim.js) and a fake browser
// storage with a quota counted like the browser does (characters of key + value) and injected faults (quota, SecurityError,
// read-back mismatch). Every save text here is built by the real serializer (Sim.serialize / Sim.save) from a real new game.
// Interrupted commits are tested by snapshotting the store after every single write of a commit and loading each snapshot.
// Real saves from the live build (e584) and an older build (a2bd213, schema 2) are read from tests/fixtures/ (or QA_SAVE_DIR);
// a missing fixture prints NOT RUN (never passed) and the run exits 1 (VITA-BUG-0153).
// Run: node tests/persist_core.mjs   — exits non-zero on any failed check.
import fs from 'fs';
import { check, section } from './lib.mjs';

// ---------- fake browser storage ----------
const store = new Map();
const F = { quota: Infinity, throwOn: null, mismatch: null, corrupt: null, onSet: null, sets: 0 }; // mismatch: reads of a key return altered data; corrupt: a write stores altered data
const used = () => { let n = 0; for (const [k, v] of store) n += k.length + v.length; return n; };
const mkErr = name => new DOMException('injected ' + name, name);
globalThis.localStorage = {
  getItem(k) { k = String(k); if (!store.has(k)) return null; const v = store.get(k); return F.mismatch && F.mismatch(k) ? v.slice(0, -1) + '#' : v; },
  setItem(k, v) { k = String(k); v = String(v); F.sets++; const n = F.throwOn && F.throwOn(k, v); if (n) throw mkErr(n);
    const after = used() - (store.has(k) ? k.length + store.get(k).length : 0) + k.length + v.length; if (after > F.quota) throw mkErr('QuotaExceededError');
    store.set(k, F.corrupt && F.corrupt(k) ? v.slice(0, v.length >> 1) : v); if (F.onSet) F.onSet(k, v); },
  removeItem(k) { store.delete(String(k)); }, key(i) { return [...store.keys()][i] ?? null; }, get length() { return store.size; }, clear() { store.clear(); } };
const ss = new Map(); globalThis.sessionStorage = { getItem: k => ss.has(k) ? ss.get(k) : null, setItem: (k, v) => ss.set(k, String(v)), removeItem: k => ss.delete(k) };
const raw = k => store.has(k) ? store.get(k) : null; // the stored value, bypassing injected read faults
const snap = () => new Map(store);
const restoreStore = m => { store.clear(); for (const [k, v] of m) store.set(k, v); };
const keysNow = () => [...store.keys()].sort();
const clearFaults = () => { F.quota = Infinity; F.throwOn = null; F.mismatch = null; F.corrupt = null; F.onSet = null; };
const resetAll = () => { store.clear(); ss.clear(); clearFaults(); };

const P = await import('../js/people.js'); const Sim = await import('../js/sim.js'); const SV = await import('../js/saves.js');
let nInst = 0; const fresh = () => import(new URL('../js/saves.js', import.meta.url).href + '?qa' + (++nInst)); // another page session
P.genPopulation(2600);
let notRun = 0; const NOTRUN = (name, why) => { notRun++; console.log(`  NOT RUN ${name}  (${why})`); };
const LOOK = { skin: '#8d5524', hair: '#111111', hairStyle: 'short', top: '#334455', pants: '#222222', shoes: '#111111', height: 1, build: 1, fem: false };
const file = o => ({ name: 'Jordan Hale', age: 24, household: 'own', livelihood: 'working', circumstance: 'newintown', want: 'condo', traits: ['Loyal', 'Patient', 'Honest'], look: LOOK, hh: { pstatus: 'married', psex: 'any', kids: '0', who: 'parents', sibs: '0' }, ...o });
const J = t => JSON.parse(t);
const revOf = t => { try { const d = J(t); return Number.isInteger(d.rev) ? d.rev : 0; } catch (e) { return -1; } };
const adoptMain = () => SV.adopt({ key: SV.MAIN, raw: raw(SV.MAIN), rev: revOf(raw(SV.MAIN)) }); // re-base the game's own session on the stored main
const strip = t => { const { rev, sid, ...d } = J(t); return d; };
const time = (f, n = 5) => { const ts = []; let out; for (let i = 0; i < n; i++) { const a = performance.now(); out = f(); ts.push(performance.now() - a); } ts.sort((a, b) => a - b); return { ms: ts[ts.length >> 1], out }; };

// one real life, kept for most sections
let S0 = Sim.newState(file({})); Sim.setState(S0);
const life = (name, o = {}) => { const s = Sim.newState(file({ name, ...o })); return s; };
const textOf = (s, f) => { const keep = Sim.S; Sim.setState(s); let t = Sim.serialize(); Sim.setState(keep); if (f) { const d = J(t); f(d); t = JSON.stringify(d); } return t; };

// =====================================================================================================================
section('A. commit → read back → Continue; 20 save/load cycles');
resetAll();
check('A1 Sim.save() on an empty store returns true', Sim.save() === true, JSON.stringify(Sim.lastSaveResult));
let m = raw(SV.MAIN);
check('A2 stored record starts with the commit envelope rev 1 and schema 3', /^\{"rev":1,"sid":"[A-Za-z0-9]+","schema":3,/.test(m || ''), (m || '').slice(0, 50));
check('A3 read back through the store equals the stored record; checkSave accepts it', localStorage.getItem(SV.MAIN) === m && Sim.checkSave(m).ok);
{ const p = SV.pickContinue(Sim.checkSave); check('A4 Continue selects the main save', p && p.key === SV.MAIN && p.rev === 1, p && p.key); }
{ const s = Sim.load(); check('A5 Sim.load() returns the life, code none', s && s.name === 'Jordan Hale' && Sim.lastLoadResult.code === 'none' && Sim.lastLoadResult.key === SV.MAIN, JSON.stringify(Sim.lastLoadResult)); if (s) Sim.setState(s); }
{ let ident = 0, revOk = 0, mig0 = (Sim.S.migrated || []).length, citOk = 0; const bad = [];
  for (let i = 1; i <= 20; i++) { Sim.S.money += 13; Sim.S.t += 37; const r0 = revOf(raw(SV.MAIN)); if (!Sim.save()) { bad.push('save ' + i + ' ' + Sim.lastSaveResult.code); continue; }
    const before = JSON.stringify(Sim.S), stored = raw(SV.MAIN); if (revOf(stored) === r0 + 1) revOk++;
    const s = Sim.load(); if (!s) { bad.push('load ' + i); continue; } Sim.setState(s);
    if (JSON.stringify(s) === before) ident++; else bad.push('S differs at cycle ' + i);
    if (JSON.stringify(J(Sim.serialize()).cit) === JSON.stringify(J(stored).cit)) citOk++; else bad.push('cit differs at ' + i); }
  check('A6 20 cycles: S identical after every load', ident === 20, ident + '/20 ' + bad.slice(0, 3).join('; '));
  check('A7 20 cycles: people records identical after every load', citOk === 20, citOk + '/20');
  check('A8 20 cycles: revision rises by exactly 1 per commit', revOk === 20, revOk + '/20');
  check('A9 20 cycles: S.migrated does not grow with each load', (Sim.S.migrated || []).length === mig0, mig0 + ' → ' + (Sim.S.migrated || []).length); }
{ const meta = J(raw(SV.META)); check('A10 advisory meta names the save and its revision', meta.main && meta.main.name === 'Jordan Hale' && meta.rev === revOf(raw(SV.MAIN)) && meta.lastErr == null); }

// =====================================================================================================================
section('B. manual slot vs autosave');
{ const t = SV.toSlot(1, Sim.checkSave); const slotText = raw('vita_slot_1'); const slotMoney = J(slotText).S.money;
  check('B1 toSlot copies the main save to slot 1', t.ok && slotText === raw(SV.MAIN));
  Sim.S.money += 5000; Sim.save(); Sim.S.money += 1; Sim.save();
  // a slot (and an archive) that look newer than anything automatic: Continue must still not choose them
  const d = J(slotText); d.rev = 999999; d.savedAt = Date.now() + 1e9; d.S.money = 424242; store.set('vita_slot_2', JSON.stringify(d)); store.set('vita_archive_99', JSON.stringify(d));
  const p = SV.pickContinue(Sim.checkSave); check('B2 Continue never picks a slot or archive, even one with a higher rev and later time', p && p.key === SV.MAIN, p && p.key);
  const s = Sim.load(); check('B3 Sim.load() loads the main save, not the slot', s && s.money !== 424242 && Sim.lastLoadResult.key === SV.MAIN); if (s) Sim.setState(s);
  store.delete('vita_slot_2'); store.delete('vita_archive_99');
  const mainBefore = raw(SV.MAIN), revBefore = revOf(mainBefore), maxRev = Math.max(...[...store.keys()].map(k => revOf(raw(k))).filter(x => x >= 0));
  const r = SV.promote('vita_slot_1', Sim.checkSave); const after = raw(SV.MAIN);
  check('B4 loading slot 1 promotes it: main holds the slot\'s game with a new revision above every stored one', r.ok && J(after).S.money === slotMoney && revOf(after) > maxRev && revOf(after) > revBefore, `rev ${revBefore} → ${revOf(after)}, max stored ${maxRev}`);
  check('B5 the main save it replaced is kept (earlier life or PREV), byte-identical', [...store.values()].includes(mainBefore) && (raw(SV.PREV) === mainBefore || (r.archived && raw(r.archived) === mainBefore)), 'archived ' + r.archived);
  check('B6 slot 1 itself is unchanged by promotion', raw('vita_slot_1') === slotText);
  const p2 = SV.pickContinue(Sim.checkSave); check('B7 after promotion Continue picks the promoted main', p2 && p2.key === SV.MAIN && J(p2.raw).S.money === slotMoney);
  const s2 = Sim.load(); if (s2) Sim.setState(s2); }

// =====================================================================================================================
section('C. failed writes: previous main intact, correct code, no success claim');
const failCase = (name, setup, want, o = {}) => { resetAll(); Sim.setState(S0); S0.money = 1000; adoptMain(); Sim.save(); S0.money = 1001; Sim.save(); for (const k of keysNow()) if (k.startsWith('vita_gen_')) store.delete(k);
  const m0 = raw(SV.MAIN), metaOk0 = J(raw(SV.META)).lastOk, keys0 = keysNow(); S0.money = 99999; setup(); const ok = Sim.save(); clearFaults();
  const meta = J(raw(SV.META) || '{}'), res = Sim.lastSaveResult || {};
  check(`C ${name}: Sim.save() returns false, code '${want}'`, ok === false && res.ok === false && res.code === want, JSON.stringify(res).slice(0, 160));
  if (!o.mainMayBreak) check(`C ${name}: previous main byte-identical`, raw(SV.MAIN) === m0 && J(raw(SV.MAIN)).S.money === 1001);
  else check(`C ${name}: previous save byte-identical in PREV (the broken write already replaced main)`, raw(SV.PREV) === m0);
  // when the store refuses every write (or is full), the advisory record cannot take the error either: then it must simply be unchanged
  if (o.metaFrozen) check(`C ${name}: no success recorded (meta unchanged: the store takes no writes), lastSaveError set`, meta.lastOk === metaOk0 && !meta.lastErr && !!Sim.lastSaveError, Sim.lastSaveError);
  else check(`C ${name}: no success recorded (meta.lastOk unchanged, lastErr set, lastSaveError set)`, meta.lastOk === metaOk0 && meta.lastErr && meta.lastErr.code === want && !!Sim.lastSaveError, JSON.stringify(meta.lastErr));
  check(`C ${name}: nothing deleted`, keys0.every(k => store.has(k)), keys0.filter(k => !store.has(k)).join(','));
  const p = SV.pickContinue(Sim.checkSave); check(`C ${name}: Continue still loads the previous save`, p && J(p.raw).S.money === 1001); };
failCase('real quota on a full store (no redundant copies)', () => { F.quota = used(); }, 'quota', { metaFrozen: true });
failCase('QuotaExceededError on the main key only', () => { F.throwOn = k => k === SV.MAIN ? 'QuotaExceededError' : null; }, 'quota');
failCase('SecurityError on the main key', () => { F.throwOn = k => k === SV.MAIN ? 'SecurityError' : null; }, 'denied');
failCase('SecurityError on every write', () => { F.throwOn = () => 'SecurityError'; }, 'denied', { metaFrozen: true });
failCase('read-back mismatch: one write of main does not stick', () => { let n = 0; F.corrupt = k => k === SV.MAIN && n++ === 0; }, 'readback');
failCase('read-back mismatch: every write of main is altered', () => { F.corrupt = k => k === SV.MAIN; }, 'readback', { mainMayBreak: true });
{ // adversarial: the store lies on reads of main during the commit (e.g. another writer between setItem and getItem). The commit
  // must not end by writing back a value it had itself judged unreadable over the record it had just stored correctly.
  resetAll(); Sim.setState(S0); adoptMain(); S0.money = 1000; Sim.save(); S0.money = 1001; Sim.save();
  F.mismatch = k => k === SV.MAIN; S0.money = 99999; const ok = Sim.save(); clearFaults(); const p = SV.pickContinue(Sim.checkSave), mon = p ? J(p.raw).S.money : null;
  check('C lying reads of main during a commit: afterwards Continue loads 1001 or newer (adversarial)', !ok && (mon === 1001 || mon === 99999), `save ${ok}, code ${Sim.lastSaveResult.code}; stored main valid: ${Sim.checkSave(raw(SV.MAIN)).ok}; Continue loads money ${mon} from ${p && p.key}`); }
failCase('QuotaExceededError on PREV', () => { F.throwOn = k => k === SV.PREV ? 'QuotaExceededError' : null; }, 'quota');
failCase('read-back mismatch on PREV', () => { F.mismatch = k => k === SV.PREV; }, 'readback');
{ // a thrown QuotaExceededError that is not real fullness, with redundant generations present: eviction must not empty them for nothing
  resetAll(); Sim.setState(S0); adoptMain(); S0.money = 1; Sim.save(); S0.money = 2; Sim.save();
  const g = J(raw(SV.PREV)); g.savedAt -= 5000; store.set('vita_gen_1', JSON.stringify(g)); const keys0 = keysNow(), m0 = raw(SV.MAIN);
  F.throwOn = k => k === SV.MAIN ? 'QuotaExceededError' : null; S0.money = 3; const ok = Sim.save(); clearFaults();
  check('C9 quota error that eviction cannot cure: save fails, main intact', !ok && raw(SV.MAIN) === m0);
  check('C10 …and the redundant generation is not deleted for nothing (adversarial)', keys0.every(k => store.has(k)), 'deleted: ' + keys0.filter(k => !store.has(k)).join(',')); }

// =====================================================================================================================
section('D. full storage with backups, slots, archives');
const buildFull = () => { resetAll(); Sim.setState(S0); adoptMain(); S0.money = 10; Sim.save(); S0.money = 11; Sim.save(); for (const k of keysNow()) if (k.startsWith('vita_gen_')) store.delete(k);
  const prev = J(raw(SV.PREV)), at = prev.savedAt;
  const g = (key, dt, money) => { const d = J(raw(SV.PREV)); d.savedAt = at + dt; d.S.money = money; store.set(key, JSON.stringify(d)); };
  g('vita_gen_0', -30000, 7); g('vita_gen_1', -20000, 8); g('vita_gen_2', +60000, 12); // gen_2 is newer than PREV: not redundant
  store.set('vita_slot_1', raw(SV.MAIN)); store.set('vita_archive_1', textOf(life('Other Life'))); store.set('vita_archive_2', textOf(life('Third Life')));
  store.set(SV.UNREAD, '{"S":{"name":"broken'); { const { schema, ...d2 } = strip(raw(SV.PREV)); store.set('vita_premig_2_1', JSON.stringify(d2)); }
  return keysNow(); };
{ const keys0 = buildFull(), m0 = raw(SV.MAIN); F.quota = used(); S0.misc.pad = 'x'.repeat(400000); const ok = Sim.save(); delete S0.misc.pad; clearFaults();
  check('D1 candidate larger than all redundant copies: refused with quota', !ok && Sim.lastSaveResult.code === 'quota', Sim.lastSaveResult.why);
  check('D2 …nothing at all deleted', JSON.stringify(keysNow()) === JSON.stringify(keys0), keys0.filter(k => !store.has(k)).join(','));
  check('D3 …main unchanged', raw(SV.MAIN) === m0);
  check('D4 …the reason tells the player how to free space', /Load game|export/i.test(Sim.lastSaveResult.why || ''), Sim.lastSaveResult.why); }
{ const keys0 = buildFull(), m0 = raw(SV.MAIN), gen0 = raw('vita_gen_0'); const gsz = 'vita_gen_0'.length + gen0.length;
  F.quota = used() + 50; S0.misc.pad = 'y'.repeat(Math.floor(gsz / 2)); const ok = Sim.save(); delete S0.misc.pad; clearFaults(); const gone = keys0.filter(k => !store.has(k));
  check('D5 room after evicting one redundant generation: save succeeds', ok, JSON.stringify(Sim.lastSaveResult).slice(0, 160));
  check('D6 …only redundant generations (older than PREV) were removed, oldest first', gone.length >= 1 && gone.every(k => k === 'vita_gen_0' || k === 'vita_gen_1') && (gone.length === 1 ? gone[0] === 'vita_gen_0' : true), 'gone: ' + gone.join(','));
  check('D7 …PREV, slot, archives, unreadable copy, before-update copy and the newer generation all survive', ['vita_slot_1', 'vita_archive_1', 'vita_archive_2', SV.UNREAD, 'vita_premig_2_1', 'vita_gen_2', SV.PREV].every(k => store.has(k)));
  check('D8 …PREV now holds the previous main', raw(SV.PREV) === m0);
  const meta = J(raw(SV.META)); check('D9 …the eviction is recorded', meta.evicted && meta.evicted.keys.join() === gone.join(), JSON.stringify(meta.evicted)); }
{ // no valid PREV: the newest valid generation is the last recovery copy and is never evicted
  buildFull(); store.set(SV.PREV, '{"broken'); const keep = raw('vita_gen_2'); F.quota = used(); const r = SV.archive(Sim.checkSave, textOf(life('Fourth Life'))); clearFaults();
  check('D10 without a valid PREV the newest valid generation is never evicted', store.get('vita_gen_2') === keep, JSON.stringify({ ok: r.ok, code: r.code })); }
{ // archive cap
  resetAll(); Sim.setState(S0); adoptMain(); Sim.save(); for (let i = 0; i < SV.ARCH_MAX; i++) store.set('vita_archive_' + (1000 + i), textOf(life('Archived ' + i)));
  const keys0 = keysNow(); const r = SV.archive(Sim.checkSave, textOf(life('One Too Many')));
  check('D11 archive at the cap returns archive-full with the list of earlier lives', !r.ok && r.code === 'archive-full' && Array.isArray(r.list) && r.list.length === SV.ARCH_MAX, r.code);
  check('D12 …nothing written or deleted', JSON.stringify(keysNow()) === JSON.stringify(keys0));
  const dup = SV.archive(Sim.checkSave, raw('vita_archive_1000')); check('D13 archiving a copy identical to a stored one is skipped (no new key)', dup.ok && dup.dup && keysNow().length === keys0.length); }
{ // adversarial: quota counted on key + value. Evicting exactly "candidate length" of redundant copies is not enough when the key is new.
  resetAll(); Sim.setState(S0); adoptMain(); S0.money = 20; Sim.save(); S0.money = 21; Sim.save(); for (const k of keysNow()) if (k.startsWith('vita_gen_')) store.delete(k);
  const gd = J(raw(SV.PREV)); gd.savedAt -= 9000; gd.S.misc = { ...gd.S.misc, pad: 'g'.repeat(6000) }; const G = JSON.stringify(gd); store.set('vita_gen_0', G); const gsz = 'vita_gen_0'.length + G.length;
  const bl = life('Boundary Life'), padTo = n => { const d = J(textOf(bl)); d.savedAt = 1700000000000; d.S.misc = { ...(d.S.misc || {}), pad: 'p'.repeat(n) }; return JSON.stringify(d); };
  const X0 = padTo(0), X = padTo(gsz - X0.length); if (X.length !== gsz) console.log('  (sizing failed: ' + X.length + ' vs ' + gsz + ')');
  F.quota = used(); const keys0 = keysNow(); const r = SV.archive(Sim.checkSave, X); clearFaults();
  check('D14 boundary (X.length = size of the only redundant copy, new key): if the write fails, nothing was deleted (adversarial)', X.length === gsz && (r.ok || keys0.every(k => store.has(k))), `X ${X.length} = gen ${gsz}; result ${r.ok ? 'ok' : r.code}; deleted ${keys0.filter(k => !store.has(k)).join(',') || 'none'}`); }

// =====================================================================================================================
section('E. corrupted main / corrupted backup');
const twoSaves = () => { resetAll(); Sim.setState(S0); adoptMain(); S0.money = 500; Sim.save(); S0.money = 501; Sim.save(); for (const k of keysNow()) if (k.startsWith('vita_gen_')) store.delete(k); };
{ twoSaves(); const good = raw(SV.MAIN), bad = good.slice(0, good.length >> 1); store.set(SV.MAIN, bad); const prevMoney = J(raw(SV.PREV)).S.money;
  const s = Sim.load(), lr = Sim.lastLoadResult || {};
  check('E1 truncated main: the newest backup (PREV) is loaded, code recovered', s && s.money === prevMoney && lr.code === 'recovered' && lr.key === SV.PREV, JSON.stringify({ code: lr.code, key: lr.key }));
  check('E2 …the unreadable copy is kept byte-identical (verified in storage)', raw(SV.UNREAD) === bad);
  check('E3 …the message says it was kept, and is true', /was kept/.test(Sim.lastLoadError || '') && !/could not/.test(Sim.lastLoadError || ''), Sim.lastLoadError);
  check('E4 …the damaged main itself was not deleted or rewritten by loading', raw(SV.MAIN) === bad);
  if (s) Sim.setState(s); const prevBefore = raw(SV.PREV); const ok = Sim.save();
  check('E5 next save replaces the damaged main; the kept copy and PREV (the good backup) stay', ok && Sim.checkSave(raw(SV.MAIN)).ok && raw(SV.UNREAD) === bad && raw(SV.PREV) === prevBefore, JSON.stringify(Sim.lastSaveResult).slice(0, 120)); }
{ twoSaves(); const good = raw(SV.MAIN), bad = good.slice(0, -7); store.set(SV.MAIN, bad); F.quota = used(); const prevMoney = J(raw(SV.PREV)).S.money;
  const s = Sim.load(); const msg = Sim.lastLoadError || '';
  check('E6 truncated main on a full store: PREV still loads', s && s.money === prevMoney);
  check('E7 …message says the copy was NOT kept (truthful)', /could not be set aside/.test(msg) && !/was kept/.test(msg), msg);
  check('E8 …no unreadable copy claimed in storage; damaged main left in place', raw(SV.UNREAD) == null && raw(SV.MAIN) === bad);
  if (s) Sim.setState(s); const ok = Sim.save(); clearFaults();
  check('E9 …a later save refuses to overwrite the damaged main it could not set aside', !ok && raw(SV.MAIN) === bad, JSON.stringify(Sim.lastSaveResult).slice(0, 160)); }
{ twoSaves(); const mainMoney = J(raw(SV.MAIN)).S.money; store.set(SV.PREV, raw(SV.PREV).slice(0, 100));
  const s = Sim.load(); check('E10 corrupted backup + good main: main loads, code none', s && s.money === mainMoney && Sim.lastLoadResult.code === 'none' && Sim.lastLoadResult.key === SV.MAIN, JSON.stringify(Sim.lastLoadResult).slice(0, 120)); if (s) Sim.setState(s); }
{ twoSaves(); store.set(SV.UNREAD, '{"a'); store.set(SV.UNREAD + '_x', '{"b'); const bad = raw(SV.MAIN).slice(0, 999); store.set(SV.MAIN, bad);
  const s = Sim.load(), msg = Sim.lastLoadError || '';
  check('E11 two damaged copies already kept + a third: backup loads, message says not kept, kept copies untouched', s && !/was kept/.test(msg) && raw(SV.UNREAD) === '{"a' && raw(SV.UNREAD + '_x') === '{"b' && raw(SV.MAIN) === bad, msg);
  if (s) Sim.setState(s); }
{ twoSaves(); store.set(SV.MAIN, 'x'); store.set(SV.PREV, 'y'); const s = Sim.load();
  check('E12 main and PREV both damaged, no generations: nothing loads, code unrecoverable, both kept', s == null && Sim.lastLoadResult.code === 'unrecoverable' && raw(SV.MAIN) === 'x' && raw(SV.PREV) === 'y', JSON.stringify(Sim.lastLoadResult).slice(0, 140)); }

// =====================================================================================================================
section('F. malformed nested fields: rejected with paths; never become or replace main');
twoSaves(); Sim.setState(S0);
const good = raw(SV.MAIN); const mut = f => { const d = J(good); f(d); return JSON.stringify(d); };
const cases = [
  ['"stolen":1', d => { d.stolen = 1; }, 'stolen'],
  ['"look":1', d => { d.S.look = 1; }, 'S.look'],
  ['S.guns a string', d => { d.S.guns = 'pistol'; }, 'S.guns'],
  ['S.guns an object', d => { d.S.guns = { a: 1 }; }, 'S.guns'],
  ['S.guns element a number', d => { d.S.guns = [3]; }, 'S.guns[0]'],
  ['cit entry with string id', d => { d.cit.push({ id: '12' }); }, 'cit['],
  ['money as text', d => { d.S.money = '100'; }, 'S.money'],
  ['money null', d => { d.S.money = null; }, 'S.money'],
  ['t missing', d => { delete d.S.t; }, 'S.t'],
  ['needs.hunger text', d => { d.S.needs.hunger = 'NaN'; }, 'S.needs.hunger'],
  ['contacts person out of the city', d => { d.S.contacts = [2600]; }, 'S.contacts[0]'],
  ['house.members a number', d => { d.S.house = { lot: 1, members: 5 }; }, 'S.house.members'],
  ['gangs element not a list', d => { d.gangs = [7]; }, 'gangs[0]'],
  ['cit not a list', d => { d.cit = { 0: {} }; }, 'cit'],
  ['cit[].kin entry without person', d => { d.cit.push({ id: 5, kin: [{ rel: 'x' }] }); }, 'cit['],
  ['S an array', d => { d.S = []; }, 'S'],
  ['huge contacts list of text (200k)', d => { d.S.contacts = Array(200000).fill('x'); }, 'S.contacts[0]'],
  ['huge cit list with string ids (100k)', d => { d.cit = Array.from({ length: 100000 }, () => ({ id: 'x' })); }, 'cit[0].id'],
];
for (const [n, f, path] of cases) { const t = mut(f); const a = performance.now(); const r = Sim.checkSave(t); const ms = performance.now() - a;
  check('F ' + n + ': rejected (structure) with a path', !r.ok && r.code === 'structure' && r.errors.some(e => e.startsWith(path)) && r.errors.length <= 10, `${(r.errors || [])[0]} · ${ms.toFixed(1)} ms`); }
{ const t = good.replace(/"money":-?[0-9.e+]+/, '"money":1e999'); const r = Sim.checkSave(t); check('F money 1e999 (Infinity after parsing): rejected', !r.ok && r.errors.some(e => e.startsWith('S.money')), (r.errors || [])[0]); }
{ const t = mut(d => { d.cit.push(JSON.parse('{"id":3,"__proto__":{"polluted":1}}')); }); const r = Sim.checkSave(t); check('F cit entry with own __proto__: rejected', !r.ok, (r.errors || [])[0]); }
{ const r = Sim.checkSave(mut(d => { d.S.feed = Array.from({ length: 200000 }, (_, i) => ({ who: 'a', text: 'b', t: i })); })); console.log(`  info: a huge well-typed list (S.feed 200k records) is ${r.ok ? 'accepted' : 'rejected'}: the design sets no size limit`); }
{ const frozen = JSON.stringify(J(good)); Sim.checkSave(good); check('F validation does not mutate', JSON.stringify(J(good)) === frozen); }
{ // a malformed record as main: loading falls back, the record is kept, never "repaired" in place
  const bad = mut(d => { d.S.guns = 'pistol'; }); store.set(SV.MAIN, bad); const s = Sim.load();
  check('F malformed main: backup loads, malformed main left untouched and copied aside', s && raw(SV.MAIN) === bad && [...store.values()].filter(v => v === bad).length >= 2, Sim.lastLoadError);
  twoSaves(); const m0 = raw(SV.MAIN); const r = SV.importText('VITA1:' + bad, Sim.checkSave);
  check('F malformed import: import-invalid with paths, nothing staged, main untouched', !r.ok && r.code === 'import-invalid' && r.errors.some(e => e.startsWith('S.guns')) && raw(SV.STAGED) == null && raw(SV.MAIN) === m0, r.why);
  const w = SV.writeMain(bad, Sim.checkSave, {}); check('F writeMain refuses a malformed candidate (invalid), main untouched', !w.ok && w.code === 'invalid' && raw(SV.MAIN) === m0, w.code); }

// =====================================================================================================================
section('G. a newer-schema (4) save as main');
{ twoSaves(); const d = J(raw(SV.MAIN)); d.schema = 4; d.S.futureThing = { x: 1 }; const v4 = JSON.stringify(d); store.set(SV.MAIN, v4); const keys0 = keysNow();
  const s = Sim.load(); check('G1 Continue refuses it (newer-schema), with the reason', s == null && Sim.lastLoadResult.code === 'newer-schema' && /newer version/.test(Sim.lastLoadError || ''), Sim.lastLoadError);
  check('G2 …not relabelled, not migrated, not copied over: main byte-identical, no new keys', raw(SV.MAIN) === v4 && JSON.stringify(keysNow()) === JSON.stringify(keys0));
  const A = await fresh(); Sim.setState(S0); const w = A.writeMain(Sim.serialize(), Sim.checkSave, {});
  check('G3 a commit from a session refuses to overwrite it (newer-schema)', !w.ok && w.code === 'newer-schema' && raw(SV.MAIN) === v4, w.code);
  const L = SV.list(Sim.checkSave).find(x => x.key === SV.MAIN);
  check('G4 Load game lists it, not loadable, with the reason and its name', L && !L.ok && L.code === 'newer-schema' && L.name === 'Jordan Hale' && /newer version/.test(L.why), JSON.stringify(L).slice(0, 160));
  const B = await fresh(); const a = B.setAside(Sim.checkSave); const arch = a.key && raw(a.key);
  check('G5 New life sets it aside unchanged as an earlier life', a.ok && arch === v4, JSON.stringify(a).slice(0, 120));
  const p = SV.pickContinue(Sim.checkSave); check('G6 Continue never picks it even when it is in a backup key', (() => { store.set(SV.PREV, v4); const q = SV.pickContinue(Sim.checkSave); return !q || q.raw !== v4; })()); void p; }

// =====================================================================================================================
section('H. schema 2 (no schema field) and a throwing migration');
{ twoSaves(); const d = strip(raw(SV.MAIN)); delete d.schema; delete d.savedAt; delete d.S.lifeId; const v2 = JSON.stringify(d); store.set(SV.MAIN, v2); store.delete(SV.PREV);
  const s = Sim.load(); check('H1 a schema 2 save loads; migration recorded; lifeId given', s && (s.migrated || []).some(x => x.v === 'schema2to3') && typeof s.lifeId === 'string', JSON.stringify(Sim.lastLoadResult).slice(0, 120));
  check('H2 …loading alone does not rewrite it', raw(SV.MAIN) === v2);
  if (s) Sim.setState(s); const ok = Sim.save(); const pm = keysNow().filter(k => k.startsWith('vita_premig_'));
  check('H3 the first commit keeps the original as a before-update copy, byte-identical', ok && pm.length === 1 && raw(pm[0]) === v2, pm.join(','));
  check('H4 …PREV also holds the original; main is schema 3 with a revision', raw(SV.PREV) === v2 && J(raw(SV.MAIN)).schema === 3 && revOf(raw(SV.MAIN)) >= 1);
  Sim.S.money += 1; Sim.save(); check('H5 a second commit does not duplicate or replace the before-update copy', keysNow().filter(k => k.startsWith('vita_premig_')).length === 1 && raw(pm[0]) === v2);
  check('H6 Load game lists it as "Before update"', SV.list(Sim.checkSave).some(x => x.key === pm[0] && x.role === 'premig' && x.ok)); }
{ twoSaves(); const d = strip(raw(SV.MAIN)); delete d.schema; delete d.S.lifeId; const v2 = JSON.stringify(d); store.set(SV.MAIN, v2); const before = snap();
  // INJECTED: a migration step that throws (an assignment the migration makes hits a throwing setter)
  Object.defineProperty(Object.prototype, 'lifeId', { configurable: true, enumerable: false, get() { return undefined; }, set() { throw new Error('injected migration failure'); } });
  let s, threw = null; try { s = Sim.load(); } catch (e) { threw = e; } delete Object.prototype.lifeId;
  check('H7 a throwing migration: load returns nothing with code migration (no exception escapes)', !threw && s == null && Sim.lastLoadResult && Sim.lastLoadResult.code === 'migration', threw ? String(threw) : JSON.stringify(Sim.lastLoadResult).slice(0, 140));
  check('H8 …storage unchanged, key for key', JSON.stringify([...before]) === JSON.stringify([...store]), keysNow().join(',')); }

// =====================================================================================================================
section('I. interrupted commits: the store after every single write still Continues to a valid save');
const interrupted = async (label, setup, run, wantOld, wantNew) => { setup(); const before = snap(); const snaps = [{ after: '(nothing)', m: snap() }];
  F.onSet = k => snaps.push({ after: k, m: snap() }); run(); F.onSet = null; const final = snap(); let okAll = true; const det = [];
  for (const sp of snaps) { restoreStore(sp.m); const X = await fresh(); const p = X.pickContinue(Sim.checkSave); const money = p ? J(p.raw).S.money : null;
    const s = Sim.load(); const mainNew = sp.m.get(SV.MAIN) === final.get(SV.MAIN);
    const good = p && s && (mainNew ? money === wantNew : money === wantOld) && s.money === money; if (!good) okAll = false; det.push(`${sp.after}→${money}`); }
  check(`I ${label}: every intermediate store loads (old before the main write, new after)`, okAll && snaps.length >= 3, det.join(' '));
  restoreStore(final); void before; };
await interrupted('Sim.save commit', () => { twoSaves(); Sim.setState(S0); adoptMain(); S0.money = 700; }, () => Sim.save(), 501, 700);
await interrupted('schema 2 first commit (before-update copy, PREV, main)', () => { twoSaves(); const d = strip(raw(SV.MAIN)); delete d.schema; d.S.money = 600; store.set(SV.MAIN, JSON.stringify(d)); const s = Sim.load(); Sim.setState(s); s.money = 601; }, () => Sim.save(), 600, 601);
await interrupted('promote a slot', () => { twoSaves(); Sim.setState(S0); adoptMain(); const d = J(raw(SV.MAIN)); d.S.money = 333; store.set('vita_slot_2', JSON.stringify(d)); }, () => SV.promote('vita_slot_2', Sim.checkSave), 501, 333);
{ // promote interrupted: the replaced main is never lost at any step
  twoSaves(); Sim.setState(S0); adoptMain(); const oldMain = raw(SV.MAIN), d = J(oldMain); d.S.money = 334; store.set('vita_slot_3', JSON.stringify(d)); let lost = 0;
  F.onSet = () => { if (![...store.values()].includes(oldMain)) lost++; }; SV.promote('vita_slot_3', Sim.checkSave); F.onSet = null;
  check('I promote: the main it replaces exists somewhere in storage after every write', lost === 0, lost + ' writes without it'); }

// =====================================================================================================================
section('J. two sessions sharing one store');
{ resetAll(); Sim.setState(S0); S0.money = 1; const A = await fresh(), B = await fresh(); const txt = () => Sim.serialize();
  let r = A.writeMain(txt(), Sim.checkSave, {}); check('J1 A commits rev 1', r.ok && r.rev === 1);
  B.adopt({ key: B.MAIN, raw: raw(B.MAIN), rev: 1 }); A.adopt({ key: A.MAIN, raw: raw(A.MAIN), rev: 1 }); // both pages loaded rev 1
  S0.money = 2222; r = B.writeMain(txt(), Sim.checkSave, {}); check('J2 B commits rev 2', r.ok && r.rev === 2); const bMain = raw(B.MAIN);
  S0.money = 5; r = A.writeMain(txt(), Sim.checkSave, {}); check('J3 A (older) is refused with conflict', !r.ok && r.code === 'conflict', r.why);
  check('J4 A is stale with B\'s revision; main keeps B\'s progress', A.isStale() && A.sessionInfo().stale.rev === 2 && raw(A.MAIN) === bMain && J(bMain).S.money === 2222);
  store.delete(A.MAIN); r = A.writeMain(txt(), Sim.checkSave, {}); check('J5 a stale session never writes main again (even if main vanished)', !r.ok && raw(A.MAIN) == null); store.set(A.MAIN, bMain);
  const prev0 = raw(A.PREV); r = A.writeMain(txt(), Sim.checkSave, {}); check('J6 …nor PREV', raw(A.PREV) === prev0);
  S0.money = 2223; r = B.writeMain(txt(), Sim.checkSave, {}); check('J7 B keeps saving', r.ok && r.rev === 3);
  const k = A.archive(Sim.checkSave, (S0.money = 5, txt())); check('J8 the stale window can keep its game as an earlier life', k.ok && k.key && J(raw(k.key)).S.money === 5);
  const C = await fresh(); C.adopt({ key: C.MAIN, raw: raw(C.MAIN), rev: 3 }); S0.money = 2224; B.writeMain(txt(), Sim.checkSave, {});
  check('J9 the storage-event path (observe) marks a window stale at once', !!C.observe(raw(C.MAIN)) && C.isStale());
  const D = await fresh(); r = D.writeMain(txt(), Sim.checkSave, {}); check('J10 a window that never loaded cannot overwrite another window\'s commit', !r.ok && r.code === 'conflict');
  // a legacy main (no sid) loaded in two windows
  resetAll(); const leg = strip(textOf(S0)); store.set(SV.MAIN, JSON.stringify(leg)); const E = await fresh(), G = await fresh();
  E.adopt({ key: E.MAIN, raw: raw(E.MAIN), rev: 0 }); G.adopt({ key: G.MAIN, raw: raw(G.MAIN), rev: 0 }); S0.money = 9; r = G.writeMain(txt(), Sim.checkSave, {}); S0.money = 8; const r2 = E.writeMain(txt(), Sim.checkSave, {});
  check('J11 legacy save open in two windows: second writer refused', r.ok && !r2.ok && r2.code === 'conflict' && J(raw(E.MAIN)).S.money === 9); }

// =====================================================================================================================
section('K. import / export');
{ twoSaves(); Sim.setState(S0); adoptMain(); const m0 = raw(SV.MAIN), code = SV.exportText(Sim.serialize()), body = code.slice(6);
  const rej = [['garbage', 'hello there'], ['empty', '   '], ['truncated code', code.slice(0, -200)], ['JSON array', '[1,2,3]'], ['JSON of the wrong shape', '{"a":1}'], ['save with S.guns wrong', 'VITA1:' + JSON.stringify({ ...J(body), S: { ...J(body).S, guns: 1 } })]];
  for (const [n, t] of rej) { const r = SV.importText(t, Sim.checkSave); check('K reject ' + n + ': import-invalid, nothing staged, main untouched', !r.ok && r.code === 'import-invalid' && raw(SV.STAGED) == null && raw(SV.MAIN) === m0, r.why); }
  { const d = J(body); d.schema = 4; const r = SV.importText('VITA1:' + JSON.stringify(d), Sim.checkSave); check('K reject a newer-version code (newer-schema)', !r.ok && r.code === 'newer-schema' && raw(SV.STAGED) == null); }
  const wrap = s => s.replace(/(.{76})/g, '$1\r\n');
  const acc = [['plain code', code], ['without the prefix', body], ['prefix pasted twice', 'VITA1:' + code], ['prefix twice with a space', 'VITA1: ' + code],
    ['CR/LF every 76 chars + BOM + zero-width + spaces', '﻿  ' + wrap(code).replace(/(.{500})/g, '$1​') + ' \n'], ['LF only, lower-case prefix', 'vita1:' + body.replace(/(.{64})/g, '$1\n')]];
  for (const [n, t] of acc) { discard(); const r = SV.importText(t, Sim.checkSave); check('K accept ' + n + ': staged = the exported save exactly; main untouched', r.ok && r.staged && raw(SV.STAGED) === body && raw(SV.MAIN) === m0, r.ok ? '' : r.why); }
  function discard() { SV.discardStaged(); }
  discard();
  // round trip with the real trial: stage → load the staged record → commit
  const other = life('Imported Person'); other.money = 31337; const otherText = textOf(other); const r = SV.importText(SV.exportText(otherText), Sim.checkSave);
  check('K round trip: staged, main still untouched', r.ok && raw(SV.MAIN) === m0 && r.name === 'Imported Person');
  const s = Sim.load(SV.STAGED); check('K trial load of the staged save works (session in trial mode)', s && s.name === 'Imported Person' && SV.sessionInfo().trial);
  Sim.setState(s); const blocked = Sim.save(); check('K while on trial, an autosave does not commit (code trial), main untouched', !blocked && Sim.lastSaveResult.code === 'trial' && raw(SV.MAIN) === m0);
  const c = SV.commitImport(Sim.checkSave); const nm = raw(SV.MAIN);
  check('K commit: main = the import (identical apart from the envelope), new revision', c.ok && JSON.stringify(strip(nm)) === JSON.stringify(J(otherText)) && revOf(nm) > revOf(m0), c.why);
  check('K commit: the previous life is kept under Earlier lives, byte-identical', c.archived && raw(c.archived) === m0 && c.archivedName === 'Jordan Hale');
  check('K commit: the staged copy is removed; Continue loads the import', raw(SV.STAGED) == null && J(SV.pickContinue(Sim.checkSave).raw).S.name === 'Imported Person');
  const rt = SV.normaliseCode(SV.exportText(nm)); check('K export → import text of a stored record round-trips exactly', rt === nm);
  // names with emoji sequences (zero-width joiner is part of the text, not paste noise)
  const zw = life('Mia \u{1F469}‍\u{1F4BB} Park'); const zt = textOf(zw); discard(); const zr = SV.importText(SV.exportText(zt), Sim.checkSave);
  check('K a name containing an emoji ZWJ sequence survives export → import unchanged (adversarial)', zr.ok && zr.name === zw.name, `got ${JSON.stringify(zr.name)} want ${JSON.stringify(zw.name)}`); discard();
  Sim.setState(S0); }
{ // large payloads
  const big = life('Big Saver'); big.feed = []; let t = textOf(big); let i = 0; while (t.length < 1.5e6) { for (let k = 0; k < 2000; k++) big.feed.push({ who: 'Someone ' + (i % 97), text: 'the El was 20 min late AGAIN, love that for us ' + i, t: i++, cid: i % 2600 }); t = textOf(big); }
  resetAll(); Sim.setState(big); const real = (() => { Sim.setState(S0); return Sim.serialize(); })();
  const v1 = time(() => Sim.checkSave(real), 9), v2 = time(() => Sim.checkSave(t), 5);
  const A = await fresh(); const c1 = time(() => { const r = A.writeMain(real, Sim.checkSave, {}); return r; }, 1); const c2 = time(() => A.writeMain(t, Sim.checkSave, {}), 1); const c3 = time(() => A.writeMain(t, Sim.checkSave, {}), 1);
  const im = time(() => SV.importText('VITA1:' + t, Sim.checkSave), 1);
  console.log(`  info: realistic save ${(real.length / 1024).toFixed(0)} KB: checkSave ${v1.ms.toFixed(2)} ms, commit ${c1.ms.toFixed(2)} ms`);
  console.log(`  info: 1.5 MB save ${(t.length / 1048576).toFixed(2)} MB: checkSave ${v2.ms.toFixed(1)} ms, commit (first) ${c2.ms.toFixed(1)} ms, commit (with PREV copy) ${c3.ms.toFixed(1)} ms, importText ${im.ms.toFixed(1)} ms`);
  check('K 1.5 MB: validates, commits twice and stages', v2.out.ok && c2.out.ok && c3.out.ok && im.out.ok, JSON.stringify([c2.out.code, c3.out.code, im.out.code]));
  check('K realistic save validates in under 20 ms (design: "a few ms")', v1.ms < 20, v1.ms.toFixed(2) + ' ms');
  Sim.setState(S0); }

// =====================================================================================================================
section('L. multiple lives');
{ resetAll(); const lives = [life('First Life'), life('Second Life'), life('Third Life')]; const ids = [];
  for (const [i, s] of lives.entries()) { Sim.setState(s); if (i) { const a = SV.setAside(Sim.checkSave); if (!a.ok) console.log('  setAside failed ' + a.code); } const ok = Sim.save(); ids.push(s.lifeId); if (!ok) console.log('  save failed ' + Sim.lastSaveResult.code); }
  const L = SV.list(Sim.checkSave), arch = L.filter(x => x.kind === 'archive');
  check('L1 each new life archives the previous: two earlier lives', arch.length === 2, arch.map(x => x.name).join(','));
  check('L2 each earlier life is listed with its name and life id', arch.some(x => x.name === 'First Life' && x.lifeId === ids[0]) && arch.some(x => x.name === 'Second Life' && x.lifeId === ids[1]));
  check('L3 life ids are distinct; the current save is the third life', new Set(ids).size === 3 && L.find(x => x.kind === 'main').name === 'Third Life' && L.find(x => x.kind === 'main').lifeId === ids[2]);
  Sim.setState(S0); }

// =====================================================================================================================
section('M. compatibility with real saves from the live build (e584) and an older build (a2bd213)');
// Fixtures live in tests/fixtures/ (see its README.md); QA_SAVE_DIR overrides the folder (the live sim.js is then read from
// QA_SAVE_DIR/base/js/sim.js), QA_LIVE_SIM overrides the live sim.js path alone.
const FIXTURES = new URL('./fixtures', import.meta.url).pathname;
const DIR = process.env.QA_SAVE_DIR || FIXTURES;
const LIVE_SIM = process.env.QA_LIVE_SIM || (process.env.QA_SAVE_DIR ? DIR + '/base/js/sim.js' : FIXTURES + '/live_e584_sim.js');
const liveSrc = (() => { try { return fs.readFileSync(LIVE_SIM, 'utf8'); } catch (e) { return null; } })();
const liveCheck = liveSrc && (() => { const i = liveSrc.indexOf('export function checkSave(raw)'); if (i < 0) return null; const j = liveSrc.indexOf('\n}\n', i); return new Function('return ' + liveSrc.slice(i, j + 2).replace('export function', 'function'))(); })();
if (liveCheck) { resetAll(); Sim.setState(S0); adoptMain(); Sim.save(); const nm = raw(SV.MAIN); const r = liveCheck(nm);
  check('M1 the live build\'s checkSave accepts a record written by the new code', r.ok && r.d.S.name === S0.name, r.why); }
else NOTRUN('M1 live build checkSave on a new record', 'live build sim.js not found at ' + LIVE_SIM);
for (const [label, fn, schema] of [['live build e584', 'save_live_e584.json', 3], ['older build a2bd213', 'save_old_a2bd213.json', 2]]) {
  let t = null; try { t = fs.readFileSync(DIR + '/' + fn, 'utf8'); } catch (e) {}
  if (!t) { NOTRUN(`M ${label}: accept / load / commit / before-update copy`, DIR + '/' + fn + ' not present'); continue; }
  const r = Sim.checkSave(t); check(`M ${label}: new checkSave accepts the real save`, r.ok, (r.errors || []).slice(0, 3).join('; ') || r.why);
  console.log(`  info: ${label} save: ${t.length} chars, schema ${J(t).schema || '(none)'}, cit ${(J(t).cit || []).length}`);
  resetAll(); store.set(SV.MAIN, t); const s = Sim.load(); check(`M ${label}: Continue loads it`, s && s.name === J(t).S.name, JSON.stringify(Sim.lastLoadResult).slice(0, 160));
  if (!s) continue; Sim.setState(s); const ok = Sim.save(); const nm = raw(SV.MAIN);
  check(`M ${label}: a later commit keeps it (PREV = the original, new main valid with the same life)`, ok && raw(SV.PREV) === t && Sim.checkSave(nm).ok && J(nm).S.name === J(t).S.name && J(nm).S.money === J(t).S.money, JSON.stringify(Sim.lastSaveResult).slice(0, 120));
  const pm = keysNow().filter(k => k.startsWith('vita_premig_'));
  if (!J(t).schema || J(t).schema < 3) check(`M ${label}: the pre-migration copy of the schema-2 save is kept byte-identical`, pm.length === 1 && raw(pm[0]) === t, pm.join(','));
  else check(`M ${label}: no before-update copy for a schema-3 save`, pm.length === 0, pm.join(','));
  if (liveCheck) check(`M ${label}: the live build accepts the re-committed record`, liveCheck(nm).ok);
  Sim.setState(S0); }

// =====================================================================================================================
// R: regressions for the independent review of 4.1A (added by the primary session; test-script change)
section('R. review findings: a displaced main is never lost automatically; rev bound; non-finite repair; same-life promote');
{ // R1 (F1): Continue skips a save that failed to start, the two recovery places are full -> the failed save is protected
  resetAll(); Sim.setState(S0); adoptMain(); S0.money = 700; Sim.save(); S0.money = 701; Sim.save();
  const failed = raw(SV.MAIN); store.set(SV.UNREAD, 'junk-1'); store.set(SV.UNREAD + '_x', 'junk-2'); SV.addSkip(SV.hash(failed));
  const s = Sim.load(); check('R1a Continue loads the backup when the main failed to start', s && Sim.lastLoadResult.key === SV.PREV, JSON.stringify(Sim.lastLoadResult));
  if (s) Sim.setState(s); const r1 = Sim.save(), r2 = Sim.save();
  check('R1b with nowhere to keep it, saving refuses and the failed save stays the main save', !r1 && !r2 && raw(SV.MAIN) === failed, JSON.stringify(Sim.lastSaveResult));
  store.delete(SV.UNREAD + '_x'); const r3 = Sim.save(); const kept = [...store.entries()].some(([k, v]) => k.startsWith(SV.UNREAD) && v === failed);
  check('R1c once a place is free, the failed save is kept aside and the save goes through', r3 && kept, JSON.stringify(Sim.lastSaveResult));
  Sim.save(); check('R1d a further commit does not lose it', [...store.entries()].some(([k, v]) => k.startsWith(SV.UNREAD) && v === failed)); ss.clear(); }
{ // R2 (F1, second branch): a backup newer than a valid main, Earlier lives full -> the valid main is protected
  resetAll(); Sim.setState(S0); adoptMain(); S0.money = 800; Sim.save(); const older = raw(SV.MAIN); S0.money = 801; Sim.save();
  const newer = raw(SV.MAIN); store.set(SV.PREV, newer); store.set(SV.MAIN, older.replace(/^\{"rev":\d+/, '{"rev":0'));
  const main = raw(SV.MAIN); for (let i = 0; i < SV.KEEP_MAX; i++) { const d = J(main); d.S.money = 5000 + i; store.set('vita_archive_' + (1000 + i), JSON.stringify(d)); } // DEC-007: this life's kept saves are full
  const s = Sim.load(); check('R2a Continue loads the newer backup', s && Sim.lastLoadResult.key === SV.PREV && s.money === 801, JSON.stringify(Sim.lastLoadResult));
  if (s) Sim.setState(s); const r = Sim.save(); check('R2b kept saves of this life full: saving refuses and the valid main is unchanged', !r && raw(SV.MAIN) === main && Sim.lastSaveResult.code === 'keep-full', JSON.stringify(Sim.lastSaveResult));
  store.delete('vita_archive_1000'); const r2 = Sim.save(); check('R2c with room, the displaced main is kept (Kept progress), then the save goes through', r2 && [...store.values()].includes(main), JSON.stringify(Sim.lastSaveResult)); }
{ // R2' the same branch with room: kept at once
  resetAll(); Sim.setState(S0); adoptMain(); S0.money = 900; Sim.save(); const older = raw(SV.MAIN); S0.money = 901; Sim.save();
  store.set(SV.PREV, raw(SV.MAIN)); store.set(SV.MAIN, older.replace(/^\{"rev":\d+/, '{"rev":0')); const main = raw(SV.MAIN);
  const s = Sim.load(); if (s) Sim.setState(s); check('R2d the displaced valid main is archived when it is replaced by a newer backup', [...store.entries()].some(([k, v]) => k.startsWith('vita_archive_') && v === main)); Sim.save();
  check('R2e and survives the next commits', Sim.save() && [...store.values()].includes(main)); }
// R3 (F4): rev is bounded
check('R3 checkSave refuses rev 1e300', !Sim.checkSave(raw(SV.MAIN).replace(/^\{"rev":\d+/, '{"rev":1e300')).ok);
{ // R4 (F3): one NaN no longer blocks every save; it is repaired and recorded
  resetAll(); Sim.setState(S0); adoptMain(); const m0 = S0.money; S0.money = NaN; const k = Object.keys(S0.needs)[0]; S0.needs[k] = Infinity;
  const ok = Sim.save(); check('R4 a NaN money and an infinite need are repaired before saving (money 0, need 50, repairs recorded)', ok && S0.money === 0 && S0.needs[k] === 50 && S0.repairs >= 2, JSON.stringify(Sim.lastSaveResult)); S0.money = m0; }
{ // R5 (re-review N1 + DEC-007): every main displaced by loading a slot of the same life is kept, under This life; none uses an Earlier Lives place
  resetAll(); Sim.setState(S0); adoptMain(); S0.money = 50; Sim.save(); SV.toSlot(1, Sim.checkSave);
  const slotKey = [...store.keys()].find(k => k.startsWith('vita_slot')); const displaced = []; let ok = !!slotKey, refused = null;
  for (let i = 0; i < SV.KEEP_MAX + 2 && ok; i++) { S0.money = 60 + i; Sim.save(); displaced.push(raw(SV.MAIN)); const r = SV.promote(slotKey, Sim.checkSave); if (!r.ok) { refused = r; displaced.pop(); break; } adoptMain(); for (let k = 0; k < 4; k++) Sim.save(); }
  const lost = displaced.filter(t => ![...store.values()].includes(t)).length;
  check('R5a every displaced main is still stored after later commits', lost === 0, displaced.length + ' displaced, ' + lost + ' lost');
  check('R5b same-life loads pass the Earlier Lives limit (' + SV.ARCH_MAX + '); refused only at ' + SV.KEEP_MAX + ' kept saves of this life, with keep-full, nothing deleted', displaced.length === SV.KEEP_MAX && refused && refused.code === 'keep-full', displaced.length + ' kept, ' + JSON.stringify(refused && refused.code));
  const L = SV.list(Sim.checkSave); check('R5c they are listed under This life as Kept progress, not as Earlier lives', L.filter(x => x.kept && x.group === 0).length === SV.KEEP_MAX && !L.some(x => x.kind === 'archive' && !x.kept));
  const u = SV.usage(); check('R5d usage() reports characters by tier and the total', u.tiers.kept > 0 && u.used === [...store.entries()].reduce((n, [k, v]) => n + k.length + v.length, 0) && u.budget === SV.BUDGET, JSON.stringify(u.tiers)); }
{ // R8 (DEC-007): the Earlier Lives limit counts distinct other lives, not records
  resetAll(); Sim.setState(S0); adoptMain(); Sim.save(); let n = 0;
  for (let i = 0; i < SV.ARCH_MAX; i++) for (let j = 0; j < 2; j++) { const s = life('Other ' + i); s.lifeId = 'life-other-' + i; s.money = j; store.set('vita_archive_' + (2000 + n++), textOf(s)); }
  const s7 = life('Seventh'); s7.lifeId = 'life-7'; const r7 = SV.archive(Sim.checkSave, textOf(s7), null);
  const s3 = life('Other 3'); s3.lifeId = 'life-other-3'; s3.money = 99; const r3 = SV.archive(Sim.checkSave, textOf(s3), null);
  check('R8 six other lives with two records each: a seventh life is refused (archive-full), another record of a kept life is accepted', !r7.ok && r7.code === 'archive-full' && r3.ok, JSON.stringify([r7.code, r3.code || r3.ok])); }
{ // R6 (N2): a huge rev in an imported/slot record never pushes stamped revs past the bound
  resetAll(); Sim.setState(S0); adoptMain(); Sim.save(); const t = raw(SV.MAIN).replace(/^\{"rev":\d+/, '{"rev":999999999'); store.set('vita_slot_2', t);
  const r = SV.promote('vita_slot_2', Sim.checkSave); Sim.save(); check('R6 after promoting a record with rev 999999999, main still passes checkSave', r.ok && Sim.checkSave(raw(SV.MAIN)).ok, JSON.stringify(r.code) + ' ' + raw(SV.MAIN).slice(0, 30)); }
{ // R7 (N4): a NaN in any numeric field is repaired
  resetAll(); Sim.setState(S0); adoptMain(); const d0 = S0.debt; S0.debt = NaN; const ok = Sim.save(); check('R7 NaN in S.debt does not block saving', ok && S0.debt === 0, JSON.stringify(Sim.lastSaveResult)); S0.debt = d0; }

// summary (lib.mjs done() plus NOT RUN count)
// VITA-BUG-0153: every group here is required; NOT RUN must not read as a pass (same pattern as kernel_core.mjs)
if (notRun) { console.log(`\nNOT RUN: ${notRun} check group(s)`); console.log('exit 1: required checks NOT RUN'); process.on('exit', () => { process.exitCode = 1; }); }
const { done } = await import('./lib.mjs'); done();
