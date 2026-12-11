// VITA simulation-core scale baseline (Phase 4.1R step R0, VITA-BUG-0159 / 0150 / 0149 evidence).
// NODE, HEADLESS BASELINE ONLY: this measures the simulation modules in Node on this machine. It is NOT frame time, NOT a
// browser measurement and NOT a phone/device measurement. Rendering, walkers' bodies, traffic and the DOM are not exercised.
// Per population level (default 120, 1000, 2600, 10000) it runs fresh child processes (genPopulation state is module-global)
// and records: genPopulation time; heap after generation and after a forced GC; LF.update(1 s) mean/p95 in a busy world
// (40 incidents, up to 120 people hurt, every unit busy, as tests/perf_life.mjs); Sim.hourTick, LF.hourTick, Sim.dayTick;
// full-population scans (Walkers.pickOfficer, citizenState over everyone) and LF.perceive with 60 observers; Sim.serialize
// time/size as played and with every citizen holding one memory (as tests/audit41r/p1_09_scale.mjs); whether two saves in a
// row fit the 5,000,000-character storage budget (quota counted as key+value characters, like the browser); and a 24-game-hour
// js/clock.js advance(1440) + lifeCatchUp(1440). Each level runs 3 times (3 child processes); the median is reported.
// Budget fit is REPORTED, not asserted. Exit 0 when it ran (levels that could not run are recorded as NOT RUN, never omitted).
// Usage: VITA_ROOT=<checkout> node tests/perf_scale.mjs [--levels 120,1000,2600,10000] [--runs 3] [--seed 1]
//          [--json out.json] [--timeout-min 10] [--commit <sha>]
// VITA_ROOT (default: this repository) is where js/ is imported from. 'three' is resolved from this repository's
// node_modules when VITA_ROOT has none (a frozen copy), through a resolve hook; no game code is changed.
import { spawn, execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve, join } from 'node:path';
import os from 'node:os';

const TESTS = dirname(fileURLToPath(import.meta.url)); const REPO = dirname(TESTS);
const ROOT = resolve(process.env.VITA_ROOT || REPO);
const args = process.argv.slice(2); const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BUDGET = 5000000;


// ---------------------------------------------------------------- parent: orchestrates levels and reports
async function parent() {
  const levels = String(opt('--levels', '120,1000,2600,10000')).split(',').map(Number).filter(n => n > 0);
  const runs = +opt('--runs', 3), seed = +opt('--seed', process.env.VITA_SEED || 1), tmo = +opt('--timeout-min', 10) * 60e3;
  let commit = opt('--commit', process.env.VITA_COMMIT || null);
  if (!commit) { try { commit = execSync('git rev-parse --short HEAD', { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) { commit = 'unknown (VITA_ROOT is not a git checkout; pass --commit)'; } }
  console.log('VITA perf_scale: Node headless baseline of the simulation core. NOT frame time, NOT a device measurement.');
  console.log(`VITA_ROOT=${ROOT}  commit=${commit}  node ${process.version}  cpu ${os.cpus()[0]?.model} x${os.cpus().length}  mem ${(os.totalmem() / 2 ** 30).toFixed(1)} GiB  seed ${seed}  runs/level ${runs}`);
  const out = { kind: 'node-headless-baseline', note: 'Node headless simulation-core baseline; not frame time; not a device measurement', commit, root: ROOT,
    node: process.version, cpu: os.cpus()[0]?.model, cpus: os.cpus().length, totalMemGiB: +(os.totalmem() / 2 ** 30).toFixed(1), platform: `${os.platform()} ${os.release()}`,
    seed, runs, budgetChars: BUDGET, date: new Date().toISOString(), levels: [] };
  for (const N of levels) {
    const t0 = Date.now(), samples = [], errors = [];
    for (let r = 0; r < runs; r++) {
      const left = tmo - (Date.now() - t0); if (left <= 0) { errors.push(`run ${r + 1}: level time budget (${tmo / 60e3} min) used up`); break; }
      const res = await runChild(N, seed, left);
      if (res.ok) samples.push(res.data); else { errors.push(`run ${r + 1}: ${res.why}`); break; }
      process.stderr.write(`  N=${N} run ${r + 1}/${runs} done (${((Date.now() - t0) / 1000).toFixed(0)} s)\n`);
    }
    if (!samples.length) { out.levels.push({ N, status: 'NOT RUN', reason: errors.join('; ') }); continue; }
    out.levels.push({ N, status: samples.length === runs ? 'RAN' : `PARTIAL (${samples.length}/${runs} runs)`, errors, median: medianOf(samples), runs: samples });
  }
  printTable(out);
  const jp = opt('--json', null); if (jp) { writeFileSync(jp, JSON.stringify(out, null, 1)); console.log(`\nJSON written to ${jp}`); }
  process.exit(0);
}

function runChild(N, seed, timeoutMs) {
  return new Promise(res => {
    const p = spawn(process.execPath, ['--expose-gc', '--max-old-space-size=8192', fileURLToPath(import.meta.url), '--child', String(N), '--seed', String(seed)],
      { env: { ...process.env, VITA_ROOT: ROOT, NODE_OPTIONS: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
    let so = '', se = ''; p.stdout.on('data', d => so += d); p.stderr.on('data', d => se += d);
    const timer = setTimeout(() => { p.kill('SIGKILL'); }, timeoutMs);
    p.on('close', (code, sig) => { clearTimeout(timer);
      const line = so.trim().split('\n').reverse().find(l => l.startsWith('@@RESULT '));
      if (code === 0 && line) return res({ ok: true, data: JSON.parse(line.slice(9)) });
      const tail = (se || so).trim().split('\n').slice(-4).join(' | ');
      res({ ok: false, why: sig === 'SIGKILL' ? `timeout after ${(timeoutMs / 60e3).toFixed(1)} min` : /heap out of memory|Allocation failed/i.test(se) ? 'out of memory' : `exit ${code}${sig ? ' ' + sig : ''}: ${tail}` }); });
  });
}

const med = a => { const s = a.filter(v => typeof v === 'number' && isFinite(v)).sort((x, y) => x - y); return s.length ? s[(s.length - 1) >> 1] : null; };
function medianOf(samples) { const m = {}; for (const k of Object.keys(samples[0])) { const v = samples.map(s => s[k]);
  m[k] = typeof v[0] === 'number' ? med(v) : typeof v[0] === 'boolean' ? (v.every(x => x === v[0]) ? v[0] : `mixed ${v.join('/')}`) : v[0]; } return m; }

function printTable(out) {
  const L = out.levels, f = (v, d = 1) => v == null ? '-' : typeof v === 'number' ? v.toFixed(d) : String(v);
  const rows = [
    ['status', l => l.status],
    ['citizens generated', l => f(l.median?.citizens, 0)],
    ['genPopulation ms', l => f(l.median?.genMs)],
    ['heap after gen MB', l => f(l.median?.heapGenMB)],
    ['heap after gen+GC MB', l => f(l.median?.heapGcMB)],
    ['heap at end+GC MB', l => f(l.median?.heapEndMB)],
    ['busy world: hurt / busy units', l => l.median ? `${l.median.hurt} / ${l.median.busyUnits}` : '-'],
    ['LF.update(1 s) mean µs', l => f(l.median?.updMeanUs, 0)],
    ['LF.update(1 s) p95 µs', l => f(l.median?.updP95Us, 0)],
    ['Sim.hourTick µs', l => f(l.median?.simHourUs, 1)],
    ['LF.hourTick ms', l => f(l.median?.lfHourMs, 3)],
    ['Sim.dayTick ms', l => f(l.median?.dayTickMs, 2)],
    ['scan pickOfficer ms', l => f(l.median?.scanOfficerMs, 3)],
    ['scan citizenState(all) ms', l => f(l.median?.scanStateMs, 2)],
    ['LF.perceive 60 obs ms', l => f(l.median?.perceiveMs, 3)],
    ['serialize as played ms', l => f(l.median?.serPlayMs)],
    ['save as played chars', l => f(l.median?.serPlayChars, 0)],
    ['2 saves fit 5M (as played)', l => f(l.median?.fitPlay)],
    ['serialize all-touched ms', l => f(l.median?.serAllMs)],
    ['save all-touched chars', l => f(l.median?.serAllChars, 0)],
    ['2 saves fit 5M (all-touched)', l => f(l.median?.fitAll)],
    ['  codes save1/save2 (all)', l => l.median ? `${l.median.allSave1}/${l.median.allSave2}` : '-'],
    ['advance(1440) ms', l => f(l.median?.advanceMs, 0)],
    ['  autosaves ok/attempted', l => l.median ? `${l.median.advSavesOk}/${l.median.advSaves}` : '-'],
    ['lifeCatchUp(1440) ms', l => f(l.median?.catchUpMs, 1)],
  ];
  const w0 = Math.max(...rows.map(r => r[0].length)) + 2, w = 16;
  console.log('\n' + 'measure (median of runs)'.padEnd(w0) + L.map(l => ('N=' + l.N).padStart(w)).join(''));
  for (const [name, g] of rows) console.log(name.padEnd(w0) + L.map(l => String(g(l)).slice(0, w - 1).padStart(w)).join(''));
  for (const l of L) if (l.status === 'NOT RUN' || (l.errors && l.errors.length)) console.log(`N=${l.N}: ${l.status}${l.reason ? ' - ' + l.reason : ''}${l.errors?.length ? ' - ' + l.errors.join('; ') : ''}`);
}

// ---------------------------------------------------------------- child: one level, one run
async function child(N, seed) {
  const { register } = await import('node:module');
  // resolve 'three' / 'three/addons/...' from this repository when VITA_ROOT (a frozen copy) has no node_modules
  const hook = `let base; export function initialize(d) { base = d.base; }
export async function resolve(spec, ctx, next) { try { return await next(spec, ctx); } catch (e) { if (spec === 'three' || spec.startsWith('three/')) return next(spec, { ...ctx, parentURL: base }); throw e; } }`;
  register('data:text/javascript,' + encodeURIComponent(hook), { data: { base: pathToFileURL(join(REPO, 'package.json')).href } });
  const { seededRandom } = await import('./audit41r/sim_common.mjs'); Math.random = seededRandom(seed);
  // browser-like storage: quota in characters of key + value
  const store = new Map(), F = { quota: Infinity }; const used = () => { let n = 0; for (const [k, v] of store) n += k.length + v.length; return n; };
  globalThis.localStorage = { getItem(k) { k = String(k); return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { k = String(k); v = String(v); const after = used() - (store.has(k) ? k.length + store.get(k).length : 0) + k.length + v.length;
      if (after > F.quota) throw new DOMException('quota', 'QuotaExceededError'); store.set(k, v); },
    removeItem(k) { store.delete(String(k)); }, key(i) { return [...store.keys()][i] ?? null; }, get length() { return store.size; }, clear() { store.clear(); } };
  const ss = new Map(); globalThis.sessionStorage = { getItem: k => ss.has(k) ? ss.get(k) : null, setItem: (k, v) => ss.set(k, String(v)), removeItem: k => ss.delete(k) };
  const J = p => pathToFileURL(join(ROOT, 'js', p)).href;
  const P = await import(J('people.js')), Sim = await import(J('sim.js')), LF = await import(J('life.js')), M = await import(J('map.js')), SV = await import(J('saves.js')), CLK = await import(J('clock.js'));
  const MB = () => process.memoryUsage().heapUsed / 2 ** 20, now = () => performance.now(), r = {};
  const pct = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

  global.gc(); let t = now(); P.genPopulation(N); r.genMs = now() - t; r.citizens = P.citizens.length;
  r.heapGenMB = MB(); global.gc(); r.heapGcMB = MB();

  const LOOK = { skin: '#8d5524', hair: '#111111', hairStyle: 'short', top: '#334455', pants: '#222222', shoes: '#111111', height: 1, build: 1, fem: false };
  const s = Sim.newState({ name: 'Perf Player', age: 30, household: 'own', livelihood: 'working', circumstance: 'newintown', want: 'condo', traits: ['Loyal', 'Patient', 'Honest'], look: LOOK, hh: { pstatus: 'married', psex: 'any', kids: '0', who: 'parents', sibs: '0' } });
  Sim.setState(s); SV.adopt({ key: 'none', raw: null, rev: 0 }); s.t = 13 * 60 + 10 * 1440;

  // busy world (as tests/perf_life.mjs): 40 incidents, 3 victims each, reported; every unit dispatched
  const C = P.citizens, a = M.lots.find(l => l.name === 'Exchange General').door;
  const vict = C.filter(c => c.alive !== false && c.age > 18 && c.job !== 'officer' && c.job !== 'paramedic').slice(0, 120);
  for (let k = 0; k < 40; k++) { const x = a.x + (k % 8) * 300 - 1200, z = a.z + Math.floor(k / 8) * 300 - 600; const vs = vict.slice(k * 3, k * 3 + 3); if (!vs.length) break;
    const I = LF.incident('Aggravated assault', { x, z, sev: 3, perp: 'player', victim: vs.map(v => v.id) }); vs.forEach((v, i) => LF.injure(v, { kind: i === 0 ? 'gunshot' : 'blunt', zone: 'limb', ko: i === 2, inc: I.id, x, z })); LF.report(I.id, 'player'); }
  r.hurt = vict.length; r.busyUnits = LF.units().filter(u => u.state !== 'available').length;
  // LF.update per real second (1 real s = 1/6 game minute), 600 steps = 10 real minutes
  const ups = []; for (let i = 0; i < 600; i++) { s.t += 1 / 6; t = now(); LF.update(1); ups.push((now() - t) * 1000); }
  r.updMeanUs = ups.reduce((x, y) => x + y, 0) / ups.length; r.updP95Us = pct(ups, .95);

  // hourly and daily work
  const stateFn = c => c ? P.citizenState(c, Sim.hourOf(), Sim.dayIndex()) : null; let sh = [], lh = [], dt = [];
  for (let h = 0; h < 24; h++) { s.t += 60; t = now(); Sim.hourTick(); sh.push((now() - t) * 1000); t = now(); LF.hourTick(stateFn); lh.push(now() - t); }
  for (let d = 0; d < 3; d++) { s.t += 1440; t = now(); Sim.dayTick(); dt.push(now() - t); }
  r.simHourUs = med(sh); r.lfHourMs = med(lh); r.dayTickMs = med(dt);

  // full-population scans: officer pick (every cop spawn) and everyone's timetable state; perception of one event
  const reps = 20; t = now(); for (let i = 0; i < reps; i++) P.Walkers.prototype.pickOfficer.call({}); r.scanOfficerMs = (now() - t) / reps;
  const hr = Sim.hourOf(), dy = Sim.dayIndex(); t = now(); for (let i = 0; i < 5; i++) for (const c of C) P.citizenState(c, hr, dy); r.scanStateMs = (now() - t) / 5;
  const crowd = C.slice(0, 60).map((c, i) => ({ cit: c, x: a.x + Math.cos(i) * (5 + i), z: a.z + Math.sin(i) * (5 + i), rot: i, busy: null }));
  LF.host.observers = (x, z, rr) => crowd.filter(o => Math.hypot(o.x - x, o.z - z) < rr);
  const I2 = LF.incident('Shots fired', { x: a.x, z: a.z, sev: 3, perp: 'player' });
  t = now(); for (let i = 0; i < 20; i++) LF.perceive({ kind: 'gunshot', x: a.x, z: a.z, inc: I2.id, actor: 'player', loud: 160, sight: 40, weapon: true }); r.perceiveMs = (now() - t) / 20;

  // saves: two commits in a row under the 5,000,000-character budget (MAIN + PREV + meta + generations, as saves.js writes them)
  const twoSaves = () => { store.clear(); F.quota = BUDGET; SV.adopt({ key: 'none', raw: null, rev: 0 }); const res = [];
    for (let i = 0; i < 2; i++) { s.money += 1; const ok = Sim.save(); res.push(ok ? 'ok' : (Sim.lastSaveResult && Sim.lastSaveResult.code) || 'fail'); }
    const u = used(); F.quota = Infinity; return { res, used: u }; };
  const serTime = () => { const ts = []; let len = 0; for (let i = 0; i < 3; i++) { const t0 = now(); len = Sim.serialize().length; ts.push(now() - t0); } return { ms: med(ts), len }; };
  let q = serTime(); r.serPlayMs = q.ms; r.serPlayChars = q.len; let sv = twoSaves(); r.playSave1 = sv.res[0]; r.playSave2 = sv.res[1]; r.fitPlay = sv.res.every(x => x === 'ok'); r.playStoreChars = sv.used;

  // 24 game hours through the real clock (autosave every second hour under the same budget), then the life-tier catch-up
  store.clear(); F.quota = BUDGET; SV.adopt({ key: 'none', raw: null, rev: 0 }); CLK.syncHour(s.t);
  let nSave = 0, nOk = 0; // autosaves counted through the stored revision, without wrapping game code
  const revBefore = () => { const m = store.get('vita_save_v2'); return m ? JSON.parse(m.slice(0, m.indexOf(',"sid"')) + '}').rev : 0; };
  const rev0 = revBefore(); nSave = Math.floor((Math.floor((s.t + 1440) / 60)) / 2) - Math.floor(Math.floor(s.t / 60) / 2);
  t = now(); CLK.advance(1440, { outside: false, sleeping: false, moving: false }); r.advanceMs = now() - t; nOk = revBefore() - rev0;
  r.advSaves = nSave; r.advSavesOk = nOk; F.quota = Infinity;
  t = now(); CLK.lifeCatchUp(1440); r.catchUpMs = now() - t;

  // every citizen holds one memory (the real life.js note(), which marks them touched): the late-game save size
  for (const c of C) LF.note(c, 'saw a fight on the corner', { kind: 'witness' });
  q = serTime(); r.serAllMs = q.ms; r.serAllChars = q.len; sv = twoSaves(); r.allSave1 = sv.res[0]; r.allSave2 = sv.res[1]; r.fitAll = sv.res.every(x => x === 'ok'); r.allStoreChars = sv.used;
  global.gc(); r.heapEndMB = MB();
  console.log('@@RESULT ' + JSON.stringify(r));
  process.exit(0);
}

// dispatch last, so every helper above is initialised before top-level await runs
if (args[0] === '--child') await child(+args[1], +opt('--seed', 1));
else await parent();
