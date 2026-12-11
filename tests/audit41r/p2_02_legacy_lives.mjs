// P2-02: one character from before S.lifeId existed fills several "Earlier lives" places.
// sim.js migrate() gives a record without S.lifeId a NEW random id every time such a record is loaded; saves.js lifeOf()
// groups records without one by 'nl:'+name+':'+look. Records from an older build (main save, slots) are all without an id.
// Real path: Load game -> chooseLoad -> guardedExit (Sim.save) -> SV.promote(slot) -> reload -> Continue (Sim.load) -> autosave.
import { reset, store, raw, P, Sim, SV, file, textOf, verdict } from './harness.mjs';
P.genPopulation(2600);
const out = []; let bad = false;
let clock = Date.parse('2026-12-11T12:00:00Z'); Date.now = () => clock;
reset();
const s0 = Sim.newState(file({}));
const legacy = m => textOf(s0, d => { delete d.schema; delete d.savedAt; delete d.S.lifeId; d.S.money = m; }); // what an older build wrote
store.set(SV.MAIN, legacy(100)); store.set('vita_slot_1', legacy(50)); store.set('vita_slot_2', legacy(75));
out.push(`older build left: main $100, slot 1 $50, slot 2 $75 (same character, no S.lifeId); lifeOf = ${SV.lifeOf(raw(SV.MAIN)).slice(0, 40)}…`);
const play = () => { clock += 60e3; const s = Sim.load(); Sim.setState(s); clock += 60e3; s.money += 1; Sim.save(); return s; };
let s = play(); out.push(`Continue + autosave: main life ${s.lifeId}`);
for (const slot of ['vita_slot_1', 'vita_slot_2']) {
  clock += 60e3; Sim.save(); const r = SV.promote(slot, Sim.checkSave); // guardedExit save, then promote
  out.push(`load ${slot}: promote ok=${r.ok} archived ${r.archived} (life ${SV.lifeOf(raw(r.archived))})`);
  s = play(); out.push(`  reload + Continue + autosave: main life now ${s.lifeId}`); }
const L = SV.list(Sim.checkSave), arch = L.filter(x => x.kind === 'archive');
const lives = new Set(arch.filter(x => !x.kept).map(x => x.life));
out.push('Load game rows: ' + L.filter(x => !x.empty).map(x => `[${['This life', 'Slots', 'Earlier lives', 'Recovery'][x.group]}] ${x.label}: ${x.name} $${(() => { try { return JSON.parse(raw(x.key)).S.money; } catch (e) { return '?'; } })()} life=${x.life && x.life.slice(0, 14)}`).join('\n    '));
out.push(`archives of "Jordan Hale": ${arch.length}; distinct "Earlier lives" they count as: ${lives.size} of ${SV.ARCH_MAX}; shown as Kept progress: ${arch.filter(x => x.kept).length}`);
if (lives.size > 1 || (arch.length && arch.some(x => !x.kept))) { bad = true; out.push('=> one character occupies ' + lives.size + ' Earlier-lives places and its own earlier saves are listed as other lives, not as this life\'s kept progress.'); }
verdict('P2-02', bad, out);
