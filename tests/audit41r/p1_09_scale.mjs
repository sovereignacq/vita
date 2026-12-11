// P1-09: saves at population scale. The real serializer (Sim.serialize) and commit (Sim.save -> saves.js writeMain) on a
// store with a browser-like quota counted as characters of key + value. Every citizen gets one memory through the real
// life.js note() (which marks them touched, so serialize() includes them).
// Usage: node tests/audit41r/p1_09_scale.mjs [population=10000] [quota=5000000] [memories per citizen=1]
import { reset, F, store, used, raw, P, Sim, SV, file, verdict } from './harness.mjs';
const Life = await import('../../js/life.js');
const N = +(process.argv[2] || 10000), Q = +(process.argv[3] || 5000000), MEM = +(process.argv[4] || 1);
const out = []; let bad = false;
let clock = Date.parse('2026-12-11T12:00:00Z'); Date.now = () => clock;
P.genPopulation(N);
reset(); F.quota = Q;
const s = Sim.newState(file({})); Sim.setState(s); SV.adopt({ key: 'none', raw: null, rev: 0 });
const base = Sim.serialize().length;
for (const c of P.citizens) for (let m = 0; m < MEM; m++) Life.note(c, m ? 'saw a fight on the corner (' + m + ')' : 'saw a fight on the corner', { kind: 'witness' });
const t0 = performance.now(); const full = Sim.serialize(); const ser = performance.now() - t0;
const nCit = JSON.parse(full).cit.length;
out.push(`population ${P.citizens.length}; ${MEM} memory/memories each; quota ${Q} chars (key+value); serialized cit records ${nCit}`);
out.push(`record without memories ${base} chars; with ${MEM} memory/memories each ${full.length} chars (${((full.length - base) / P.citizens.length).toFixed(1)} chars per citizen added); serialize ${ser.toFixed(0)} ms`);
const res = [];
for (let i = 1; i <= 3; i++) { clock += 60e3; s.money += 1; F.log = []; const ok = Sim.save(); const r = Sim.lastSaveResult;
  res.push(ok); out.push(`save ${i}: ok=${ok} code=${r.code}${ok ? '' : ' why="' + r.why + '"'}; store used ${used()} chars; keys ${[...store.keys()].filter(k => k.startsWith('vita_save') || k.startsWith('vita_gen')).map(k => k + ':' + raw(k).length).join(' ')}${ok ? '' : '; failing write: ' + F.log.filter(x => /QUOTA|THROW/.test(x)).join(', ')}`); }
// where the limit is: a record must fit twice (MAIN + PREV) under the quota; generations are evictable
out.push(`a commit needs about 2 x record + small keys = ${2 * full.length + 200} chars; quota ${Q}`);
out.push(`largest record that commits repeatedly ~ ${Math.floor((Q - 200) / 2)} chars => about ${Math.floor((Math.floor((Q - 200) / 2) - base) / ((full.length - base) / P.citizens.length))} touched citizens with ${MEM} memory/memories each (fewer with more memories, archives, slots)`);
if (res[0] && !res[1]) { bad = true; out.push('=> the first save succeeds, every following save fails: persistence fails at this scale.'); }
else if (!res[0]) { bad = true; out.push('=> even the first save fails at this scale.'); }
verdict('P1-09', bad, out);
