// P1-08 (Phase 4.1R audit): does generating a bigger city change the identities of the first 2,600 citizens? Saves overlay
// citizen records by array index (sim.js applySave), so any change here re-labels people in an existing save.
// Each population is generated in its own process (module state). Run: node tests/audit41r/sim_p1_08.mjs
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const n = +process.argv[2];
if (!n) {
  const me = fileURLToPath(import.meta.url); const get = k => JSON.parse(execFileSync(process.execPath, [me, String(k)], { encoding: 'utf8', maxBuffer: 1 << 28 }));
  const A = get(2600), A2 = get(2600), B = get(10000);
  const cmp = (X, Y) => { const r = { name: 0, home: 0, work: 0, job: 0, age: 0, kin: 0, partner: 0 }; for (let i = 0; i < 2600; i++) for (const k in r) if (JSON.stringify(X[i][k]) !== JSON.stringify(Y[i][k])) r[k]++; return r; };
  const same = cmp(A, A2), grow = cmp(A, B); console.log('2600 vs 2600 (determinism):', JSON.stringify(same)); console.log('2600 vs 10000 (first 2600 ids):', JSON.stringify(grow));
  const ex = A.findIndex((c, i) => c.name !== B[i].name); if (ex >= 0) console.log('example id', ex, ':', A[ex].name, '→', B[ex].name);
  const { verdict } = await import('./sim_common.mjs');
  verdict(Object.values(grow).some(v => v > 0) && Object.values(same).every(v => v === 0), `deterministic at a fixed size (0 differences), but growing to 10,000 changes among ids 0..2599: ${Object.entries(grow).map(([k, v]) => v + ' ' + k).join(', ')}`);
} else {
  const { seedRandom, memStorage } = await import('./sim_common.mjs'); seedRandom(1); globalThis.localStorage = memStorage();
  const P = await import('../../js/people.js'); P.genPopulation(n);
  process.stdout.write(JSON.stringify(P.citizens.slice(0, 2600).map(c => ({ name: c.name, home: c.home, work: c.work, job: c.job, age: c.age, kin: c.kin || null, partner: c.partner }))));
}
