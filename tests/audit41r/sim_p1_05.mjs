// P1-05 (Phase 4.1R audit): autonomous citizen changes lost on save/reload. Process A runs the real Sim.dayTick (which runs
// storyProgression: dating, breakups, new jobs, deaths; and the yearly birthday) and saves with the real Sim.save. Process B is
// a FRESH module load (new node process, same city seed) that loads that save with the real Sim.load and compares.
// Run: node tests/audit41r/sim_p1_05.mjs   — prints REPRODUCED / NOT REPRODUCED, exits 1 if reproduced.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { writeFileSync, readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os'; import { join } from 'node:path';
const [mode, path] = process.argv.slice(2);
const KEYS = ['job', 'work', 'status', 'partner', 'age', 'alive'];
const pick = c => Object.fromEntries(KEYS.map(k => [k, c[k]]));
if (!mode) {
  const dir = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'vita41r-')); const f = join(dir, 'a.json');
  const me = fileURLToPath(import.meta.url);
  execFileSync(process.execPath, [me, 'A', f], { stdio: 'inherit' }); execFileSync(process.execPath, [me, 'B', f], { stdio: 'inherit' });
  const r = JSON.parse(readFileSync(f + '.result', 'utf8')); const { verdict } = await import('./sim_common.mjs');
  console.log(JSON.stringify(r.examples, null, 0));
  verdict(r.lost.total > 0, `${r.changed} citizens changed by the simulation; after save → fresh load → load, ${r.lost.total} lost their change: job/work ${r.lost.job}, status/partner ${r.lost.status}, age ${r.lost.age}, alive ${r.lost.alive}; saved citizen records: ${r.savedCit}`);
} else if (mode === 'A') {
  const { boot, file } = await import('./sim_common.mjs'); const { Sim, C } = await boot({ seed: 99 });
  const S = Sim.newState(file()); Sim.setState(S); const before = C.map(pick);
  for (let d = 340; d <= 366; d++) { S.t = d * 1440; Sim.dayTick(); } // spans the yearly birthday ((day+1) % 365 === 0 at day 364)
  const changed = C.filter((c, i) => KEYS.some(k => c[k] !== before[i][k])).map(c => ({ id: c.id, before: before[c.id], after: pick(c) }));
  Sim.save(); const raw = localStorage.getItem('vita_save_v2'); const d = JSON.parse(raw);
  writeFileSync(path, JSON.stringify({ raw, changed, savedCit: d.cit.length }));
} else {
  const a = JSON.parse(readFileSync(path, 'utf8'));
  const { boot, memStorage } = await import('./sim_common.mjs'); const st = memStorage([['vita_save_v2', a.raw]]);
  const { Sim, C } = await boot({ seed: 99, storage: st }); const s = Sim.load(); if (!s) { console.log('load failed', Sim.lastLoadResult); process.exit(2); }
  const lost = { total: 0, job: 0, status: 0, age: 0, alive: 0 }; const examples = {};
  for (const ch of a.changed) { const now = pick(C[ch.id]); const bad = KEYS.filter(k => now[k] !== ch.after[k]); if (!bad.length) continue; lost.total++;
    const kind = bad.includes('alive') ? 'alive' : bad.some(k => k === 'job' || k === 'work') ? 'job' : bad.some(k => k === 'status' || k === 'partner') ? 'status' : 'age'; lost[kind]++;
    if (!examples[kind]) examples[kind] = { id: ch.id, generated: ch.before, simulated: ch.after, reloaded: now }; }
  writeFileSync(path + '.result', JSON.stringify({ changed: a.changed.length, lost, examples, savedCit: a.savedCit }));
}
