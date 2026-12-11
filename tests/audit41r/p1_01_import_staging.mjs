// P1-01: (a) the shared staging key lets window A commit window B's import (a life A never started); (b) a malformed nested
// field (S.life.pend: [null]) passes checkSave, is staged, loads, is committed, and only then throws in the first life update.
// Real path (game.js): doImport -> SV.importText (stage) -> reload -> importTrial: Sim.load(SV.STAGED) -> beginPlay -> importCommit
// -> SV.commitImport. The life update runs on the next frames, after the commit.
import { reset, raw, P, Sim, SV, fresh, file, textOf, verdict, moneyOf } from './harness.mjs';
const Life = await import('../../js/life.js');
P.genPopulation(2600);
const out = []; let bad = false; const nameOf = t => { try { return JSON.parse(t).S.name; } catch (e) { return null; } };

// ---------- (a) two windows, one staging key ----------
reset();
{ const cur = Sim.newState(file({ name: 'Current Life' })); Sim.setState(cur); SV.adopt({ key: 'none', raw: null, rev: 0 }); Sim.save(); }
const codeA = 'VITA1:' + textOf(Sim.newState(file({ name: 'Ana Import' }))), codeB = 'VITA1:' + textOf(Sim.newState(file({ name: 'Bo Import' })));
const B = await fresh();
const iA = SV.importText(codeA, Sim.checkSave); out.push(`(a) window A imports "Ana Import": ok=${iA.ok} staged=${nameOf(raw(SV.STAGED))}`);
const sA = Sim.load(SV.STAGED); out.push(`(a) window A trial-loads the staged save: ${sA && sA.name} (trial=${SV.sessionInfo().trial})`); Sim.setState(sA);
const iB = B.importText(codeB, Sim.checkSave); out.push(`(a) window B imports "Bo Import": ok=${iB.ok}; staged now ${nameOf(raw(SV.STAGED))}`);
const cA = SV.commitImport(Sim.checkSave); out.push(`(a) window A importCommit -> ok=${cA.ok}; main now "${nameOf(raw(SV.MAIN))}", window A is playing "${Sim.S.name}"`);
if (cA.ok && nameOf(raw(SV.MAIN)) !== Sim.S.name) { bad = true; out.push('(a) => A committed B\'s untested import; the life A tried is not what was committed.'); }
{ const cB = B.commitImport(Sim.checkSave); out.push(`(a) window B later commits its own import -> ok=${cB.ok} code=${cB.code} why="${cB.why}"`); }
{ const ok = Sim.save(); out.push(`(a) window A's next autosave -> ok=${ok}; main now "${nameOf(raw(SV.MAIN))}", PREV "${nameOf(raw(SV.PREV))}"`); }

// ---------- (b) S.life.pend: [null] ----------
reset();
{ const cur = Sim.newState(file({ name: 'Current Life' })); cur.money = 777; Sim.setState(cur); SV.adopt({ key: 'none', raw: null, rev: 0 }); Sim.save(); }
const evil = textOf(Sim.newState(file({ name: 'Pend Null' })), d => { d.S.life = { inc: [], nextInc: 1, nextItem: 1, units: null, props: {}, pend: [null], active: [], log: [], lastT: d.S.t }; });
const ck = Sim.checkSave(evil); out.push(`(b) checkSave(S.life.pend=[null]) -> ok=${ck.ok} ${ck.why || ''}`);
const st = SV.importText('VITA1:' + evil, Sim.checkSave); out.push(`(b) importText -> ok=${st.ok}`);
const s = st.ok ? Sim.load(SV.STAGED) : null; out.push(`(b) Sim.load(STAGED) -> ${s ? 'loaded ' + s.name : 'null ' + Sim.lastLoadError}`);
if (s) Sim.setState(s);
const cm = s ? SV.commitImport(Sim.checkSave) : { ok: false }; out.push(`(b) commitImport -> ok=${cm.ok}; main now "${nameOf(raw(SV.MAIN))}"; previous life archived at ${cm.archived}`);
let thrown = null; try { Life.update(1); } catch (e) { thrown = e; }
out.push(`(b) first Life.update(1) -> ${thrown ? 'THREW ' + thrown.name + ': ' + thrown.message : 'ok'}`);
if (ck.ok && cm.ok && thrown) { bad = true; out.push('(b) => a save that cannot run was validated, committed as the main save, and fails on the first frame; Continue now loads it every time.'); }
{ const p = SV.pickContinue(Sim.checkSave); out.push(`(b) Continue would pick ${p && p.key} "${p && nameOf(p.raw)}"`); }
verdict('P1-01', bad, out);
