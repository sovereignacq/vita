// Phase 4.1B (DEC-006 decision 6), headless (Node), against the game's own js/sim.js:
//   Sim.addEvidence(caseObj, amount, source) is the only writer of case `ev`; it appends { t, n, src } to a ledger capped at 12;
//   amounts are identical to the old direct `ev += n` writes; the ledger survives serialize; old cases without a ledger work.
//   Source proof: no direct `.ev op=` write remains in js/ outside addEvidence (`ev:` literals are listed for review).
// When Sim.addEvidence does not exist (old build) the checks print NOT RUN (never passed) and the run exits 1.
// Run: node tests/kernel_core.mjs     (VITA_ROOT=<copy> to run against another copy of the game)
import fs from 'fs';
import path from 'path';
import { pathToFileURL, fileURLToPath } from 'url';
import { check, section } from './lib.mjs';
const ROOT = process.env.VITA_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const store = new Map();
globalThis.localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(String(k), String(v)), removeItem: k => store.delete(k), key: i => [...store.keys()][i] ?? null, get length() { return store.size; }, clear: () => store.clear() };
globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const P = await import(pathToFileURL(path.join(ROOT, 'js/people.js')).href); const Sim = await import(pathToFileURL(path.join(ROOT, 'js/sim.js')).href);
P.genPopulation(2600);
let notRun = 0; const NOTRUN = (name, why) => { notRun++; console.log(`  NOT RUN ${name}  (${why})`); };
const LOOK = { skin: '#8d5524', hair: '#111111', hairStyle: 'short', top: '#334455', pants: '#222222', shoes: '#111111', height: 1, build: 1, fem: false };
const file = o => ({ name: 'Jordan Hale', age: 24, household: 'own', livelihood: 'working', circumstance: 'newintown', want: 'condo', traits: ['Loyal', 'Patient', 'Honest'], look: LOOK, hh: { pstatus: 'married', psex: 'any', kids: '0', who: 'parents', sibs: '0' }, ...o });
Sim.setState(Sim.newState(file({})));

section('Sim.addEvidence');
if (typeof Sim.addEvidence !== 'function') { for (const n of ['amounts identical to direct writes', 'ledger capped at 12 (last entries kept)', 'ledger entries {t, n, src}', 'old case without a ledger', 'ledger survives serialize']) NOTRUN(n, 'Sim.addEvidence absent in this build'); }
else {
  const S = Sim.S; S.t = 5000;
  const amounts = [1.5, 6, .5, 2, 3.25, 1, 4, .75, 1.5, 6, 2, 2, 1, .5, 3, 1.5, 6, .25, 2, 1];
  const mk = () => ({ id: 9001, kind: 'theft', ev: 2, closed: false });
  const a = mk(), b = mk(); let ret = null;
  amounts.forEach((n, i) => { S.t = 5000 + i; ret = Sim.addEvidence(a, n, 'qa' + i); b.ev += n; });
  check('amounts identical to the old direct `ev += n` writes (20 additions, exact)', a.ev === b.ev, `${a.ev} vs ${b.ev}`);
  check('ledger capped at 12, the last 12 kept in order', Array.isArray(a.ledger) && a.ledger.length === 12 && a.ledger.map(e => e.src).join() === amounts.slice(-12).map((_, i) => 'qa' + (i + 8)).join(), JSON.stringify(a.ledger && a.ledger.map(e => e.src)));
  const e = a.ledger && a.ledger.at(-1); check('ledger entries are {t, n, src} with t = S.t at the write', e && e.t === 5019 && e.n === 1 && e.src === 'qa19', JSON.stringify(e));
  const old = { id: 9002, kind: 'theft', ev: 3 }; Sim.addEvidence(old, 1.5, 'qa-old'); check('an old case without a ledger gets one; ev adds', old.ev === 4.5 && old.ledger && old.ledger.length === 1, JSON.stringify(old));
  S.cases.push(a); const d = JSON.parse(Sim.serialize()); const back = d.S.cases.find(c => c.id === 9001);
  check('the ledger survives serialize (additive field, no schema change)', back && back.ledger && back.ledger.length === 12 && back.ev === a.ev, back && back.ledger && back.ledger.length);
  S.cases.pop(); console.log('  info: addEvidence returned', JSON.stringify(ret));
}

section('source: every write of case ev goes through addEvidence (grep proof)');
{ const files = fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js')); const bad = [], lits = [];
  for (const f of files) { const src = fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'); const lines = src.split('\n');
    // the body of addEvidence itself is allowed to write ev
    let inAdd = false, depth = 0;
    lines.forEach((l, i) => { if (/function addEvidence\b|addEvidence\s*=\s*(\(|function)/.test(l)) { inAdd = true; depth = 0; }
      const writes = l.match(/\.ev\s*(\+|-|\*|\/)?=(?!=)/g); if (writes && !inAdd) bad.push(`${f}:${i + 1}: ${l.trim().slice(0, 140)}`);
      if (/[{,]\s*ev\s*:/.test(l)) lits.push(`${f}:${i + 1}`);
      if (inAdd) { depth += (l.match(/\{/g) || []).length - (l.match(/\}/g) || []).length; if (depth <= 0 && /\}/.test(l)) inAdd = false; } }); }
  check('no direct `.ev =` / `.ev +=` (etc.) outside addEvidence in js/', bad.length === 0, bad.length ? `${bad.length} sites, first: ${bad.slice(0, 6).join(' | ')}` : 'none');
  console.log(`  info: \`ev:\` object literals (case creation; review that each starts a case, not a later write): ${lits.length} — ${lits.slice(0, 12).join(', ')}`); }

if (notRun) console.log(`\n${notRun} NOT RUN`);
// lib.mjs done() exits 0 when nothing failed; NOT RUN must not read as a pass
{ const { done } = await import('./lib.mjs'); if (notRun) { console.log('exit 1: checks NOT RUN'); process.on('exit', () => { process.exitCode = 1; }); } done(); }
