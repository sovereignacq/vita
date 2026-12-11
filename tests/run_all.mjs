// VITA mandatory Node test runner (Phase 4.1R step R0). Runs, one after another, in fresh processes:
//   (a) REGRESSION: the Node regression suites. Each must exit 0. A failure, a timeout, a crash or a missing suite (NOT RUN)
//       is a regression failure and makes this runner exit 1.
//   (b) EXPECTED FAILURE: the Phase 4.1R reproduction scripts (tests/audit41r). Each prints REPRODUCED / NOT REPRODUCED and
//       exits 1 when the defect reproduces. While its bug is open, REPRODUCED is the expected result ("open, as expected").
//       NOT REPRODUCED means "needs review": either the bug was fixed (then the primary session moves the script to
//       REGRESSION below, inverted, explicitly) or the test broke. It is flagged loudly but is not a regression failure.
//       A reproduction script that crashes or prints no verdict is ERROR (flagged loudly, also not a regression failure).
//   Browser suites (*.cjs) are listed as "not run by this runner (browser)"; run them separately (software GL, ~1 fps).
// Seeds: every Node process gets tests/seed.mjs preloaded (NODE_OPTIONS --import, so child processes inherit it), which seeds
// Math.random before any game module loads. Seed = env VITA_SEED, or --seed N, default 1 for the suites. The reproduction
// scripts reseed with their own documented fixed seeds unless VITA_SEED/--seed is given, which then overrides every seed.
// Usage: node tests/run_all.mjs [--json out.json] [--seed N] [--logs dir] [--timeout-min 10] [--only name,name]
// Never edit a reproduction script to make it pass; move it between the lists below instead, with the bug ID.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, relative } from 'node:path';

const TESTS = dirname(fileURLToPath(import.meta.url)); const ROOT = dirname(TESTS);
const args = process.argv.slice(2); const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const JSON_OUT = opt('--json'), LOGS = opt('--logs'), TIMEOUT_MS = (+(opt('--timeout-min') || 10)) * 60e3;
const ONLY = opt('--only') ? new Set(opt('--only').split(',')) : null;
if (opt('--seed') != null) process.env.VITA_SEED = opt('--seed');
const SEED = process.env.VITA_SEED != null && process.env.VITA_SEED !== '' ? process.env.VITA_SEED : null;

// ---------- (a) regression suites: must pass ----------
const REGRESSION = [
  'population.mjs', 'life_core.mjs', 'phase2_core.mjs', 'phase3_core.mjs', 'phase4_family.mjs', 'phase4_world.mjs',
  'persist_core.mjs', 'kernel_core.mjs',
  'persist_r1.mjs', // R1 persistence suite (persistence-engineer); NOT RUN (= failure) until it exists
];
// ---------- (b) reproductions of OPEN bugs: expected to stay REPRODUCED until the bug is fixed ----------
// When a step fixes one of these (R1: 0137, 0138, 0139, 0156), the primary session decides, from evidence, to move the entry
// out of this list into a regression check that asserts the fixed behaviour. Do not edit the script to make it pass.
const EXPECTED_REPRODUCED = [
  { file: 'audit41r/p0_01_backup_load.mjs', bugs: ['VITA-BUG-0137'], fixStep: 'R1' },
  { file: 'audit41r/p0_02_concurrent_windows.mjs', bugs: ['VITA-BUG-0138'], fixStep: 'R1 (mitigates), R4 (closes)' },
  { file: 'audit41r/p1_01_import_staging.mjs', bugs: ['VITA-BUG-0139'], fixStep: 'R1' },
  { file: 'audit41r/sim_p1_02.mjs', bugs: ['VITA-BUG-0140'], fixStep: 'R2' },
  { file: 'audit41r/sim_p1_03.mjs', bugs: ['VITA-BUG-0141'], fixStep: 'R2' },
  { file: 'audit41r/sim_p1_05.mjs', bugs: ['VITA-BUG-0144'] },
  { file: 'audit41r/sim_p1_06.mjs', bugs: ['VITA-BUG-0145'] },
  { file: 'audit41r/sim_p1_07.mjs', bugs: ['VITA-BUG-0146', 'VITA-BUG-0147', 'VITA-BUG-0148'], note: 'one verdict for three parts (a)(b)(c): REPRODUCED while any one reproduces' },
  { file: 'audit41r/sim_p1_08.mjs', bugs: ['VITA-BUG-0149'] },
  { file: 'audit41r/p1_09_scale.mjs', bugs: ['VITA-BUG-0150'], fixStep: 'R4' },
  { file: 'audit41r/sim_p2_01.mjs', bugs: ['VITA-BUG-0155'], fixStep: 'R2', note: 'copy-based until R2 (mirrors game.js simStep)' },
  { file: 'audit41r/p2_02_legacy_lives.mjs', bugs: ['VITA-BUG-0156'], fixStep: 'R1' },
  { file: 'audit41r/sim_p2_03.mjs', bugs: ['VITA-BUG-0157'], fixStep: 'R2' },
  { file: 'audit41r/sim_p2_04.mjs', bugs: ['VITA-BUG-0158'] },
  { file: 'audit41r/sim_bug0160_story_death.mjs', bugs: ['VITA-BUG-0160'] },
  { file: 'audit41r/sim_bug0161_roster.mjs', bugs: ['VITA-BUG-0161'] },
  { file: 'audit41r/sim_bug0162_retired_staff.mjs', bugs: ['VITA-BUG-0162'] },
  { file: 'audit41r/sim_bug0165_save_in_advance.mjs', bugs: ['VITA-BUG-0165'], fixStep: 'R2' },
];
// Node files that are not pass/fail suites (listed so nothing is silently forgotten)
const NOT_SUITES = { 'baseline_names.mjs': 'metrics report, no verdict', 'perf_life.mjs': 'benchmark, no pass/fail', 'lib.mjs': 'helper', 'seed.mjs': 'helper (preload)', 'run_all.mjs': 'this runner',
  'audit41r/harness.mjs': 'helper', 'audit41r/sim_common.mjs': 'helper', 'audit41r/story_common.mjs': 'helper' };

const stamp = () => new Date().toISOString().slice(11, 19);
const log = s => console.log(`[${stamp()}] ${s}`);
const seedURL = pathToFileURL(join(TESTS, 'seed.mjs')).href;
function run(rel) { return new Promise(res => { const t0 = Date.now(); let out = '';
  const env = { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --import=${seedURL}`.trim() };
  const ch = spawn(process.execPath, [join(TESTS, rel)], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  ch.stdout.on('data', d => out += d); ch.stderr.on('data', d => out += d);
  let timedOut = false; const to = setTimeout(() => { timedOut = true; ch.kill('SIGKILL'); }, TIMEOUT_MS);
  ch.on('close', (code, signal) => { clearTimeout(to); if (LOGS) { mkdirSync(LOGS, { recursive: true }); writeFileSync(join(LOGS, rel.replace(/\//g, '__') + '.log'), out); }
    res({ code, signal, timedOut, secs: +((Date.now() - t0) / 1000).toFixed(1), out }); }); }); }
const tail = (s, n = 15) => s.trimEnd().split('\n').slice(-n).join('\n');
const summaryLine = out => { const m = out.match(/^\s*\d+ passed, \d+ failed.*$/m); return m ? m[0].trim().slice(0, 200) : ''; };

const results = { startedAt: new Date().toISOString(), node: process.version, seed: SEED ?? 'default (suites 1; reproductions their own)', timeoutMin: TIMEOUT_MS / 60e3, regression: [], expectedFailure: [], browser: [], notSuites: [] };
log(`VITA run_all: node ${process.version}, seed ${results.seed}, per-suite timeout ${TIMEOUT_MS / 60e3} min`);

for (const f of REGRESSION) { if (ONLY && !ONLY.has(f)) continue;
  if (!existsSync(join(TESTS, f))) { log(`REGRESSION ${f}: NOT RUN (file not found) -> counts as a failure`); results.regression.push({ suite: f, status: 'NOT RUN', why: 'file not found' }); continue; }
  log(`REGRESSION ${f}: running...`); const r = await run(f);
  const notRunInside = /\bNOT RUN\b/.test(r.out);
  const status = r.timedOut ? 'TIMEOUT' : r.code === 0 ? 'PASS' : 'FAIL';
  const e = { suite: f, status, exit: r.code, signal: r.signal, secs: r.secs, summary: summaryLine(r.out), notRunInside };
  if (status !== 'PASS') e.tail = tail(r.out, 25);
  results.regression.push(e); log(`REGRESSION ${f}: ${status} (exit ${r.code}${r.signal ? ' ' + r.signal : ''}, ${r.secs}s) ${e.summary}${notRunInside ? ' [prints NOT RUN lines]' : ''}`); }

for (const x of EXPECTED_REPRODUCED) { if (ONLY && !ONLY.has(x.file)) continue;
  if (!existsSync(join(TESTS, x.file))) { results.expectedFailure.push({ ...x, status: 'ERROR', why: 'file not found' }); log(`EXPECTED-FAIL ${x.file}: ERROR file not found`); continue; }
  log(`EXPECTED-FAIL ${x.file} (${x.bugs.join(', ')}): running...`); const r = await run(x.file);
  const not = /NOT REPRODUCED/.test(r.out), rep = /REPRODUCED/.test(r.out.replace(/NOT REPRODUCED/g, ''));
  let status; if (r.timedOut) status = 'ERROR'; else if (r.code === 1 && rep && !not) status = 'REPRODUCED'; else if (r.code === 0 && not) status = 'NOT REPRODUCED'; else status = 'ERROR';
  const meaning = status === 'REPRODUCED' ? 'open, as expected' : status === 'NOT REPRODUCED' ? '!! NEEDS REVIEW: fixed, or the test broke' : '!! ERROR: script crashed, timed out or printed no verdict';
  const verdictLine = (r.out.match(/^.*REPRODUCED.*$/m) || [''])[0].slice(0, 400);
  const e = { ...x, status, meaning, exit: r.code, secs: r.secs, verdict: verdictLine }; if (status === 'ERROR') e.tail = tail(r.out, 20);
  results.expectedFailure.push(e); log(`EXPECTED-FAIL ${x.file}: ${status} -> ${meaning} (${r.secs}s)`); }

// browser suites: listed, never run here
const cjs = [...readdirSync(TESTS).filter(f => f.endsWith('.cjs')), ...readdirSync(join(TESTS, 'audit41r')).filter(f => f.endsWith('.cjs')).map(f => 'audit41r/' + f)].filter(f => f !== 'boot.cjs').sort();
results.browser = cjs.map(f => ({ suite: f, status: 'not run by this runner (browser)' }));
// any Node file not classified is reported, so a new suite cannot be forgotten silently
const known = new Set([...REGRESSION, ...EXPECTED_REPRODUCED.map(x => x.file), ...Object.keys(NOT_SUITES)]);
const mjs = [...readdirSync(TESTS).filter(f => f.endsWith('.mjs')), ...readdirSync(join(TESTS, 'audit41r')).filter(f => f.endsWith('.mjs')).map(f => 'audit41r/' + f)];
results.notSuites = Object.entries(NOT_SUITES).map(([suite, why]) => ({ suite, status: 'not a suite: ' + why }));
results.unclassified = mjs.filter(f => !known.has(f));

// ---------- table ----------
const pad = (s, n) => String(s).padEnd(n);
console.log('\n' + pad('category', 16) + pad('suite', 44) + pad('result', 16) + 'detail');
console.log('-'.repeat(120));
for (const e of results.regression) console.log(pad('regression', 16) + pad(e.suite, 44) + pad(e.status, 16) + (e.summary || e.why || '') + (e.notRunInside && e.status === 'PASS' ? ' [prints NOT RUN lines: check]' : ''));
for (const e of results.expectedFailure) console.log(pad('expected-fail', 16) + pad(e.file, 44) + pad(e.status, 16) + e.bugs.join(',') + ' — ' + (e.meaning || e.why));
for (const e of results.browser) console.log(pad('browser', 16) + pad(e.suite, 44) + pad('NOT RUN', 16) + 'not run by this runner (browser)');
for (const f of results.unclassified) console.log(pad('UNCLASSIFIED', 16) + pad(f, 44) + pad('NOT RUN', 16) + '!! add it to run_all.mjs');

const regFail = results.regression.filter(e => e.status !== 'PASS');
const review = results.expectedFailure.filter(e => e.status !== 'REPRODUCED');
results.counts = { regressionPass: results.regression.length - regFail.length, regressionFailOrNotRun: regFail.length,
  reproduced: results.expectedFailure.filter(e => e.status === 'REPRODUCED').length, notReproduced: results.expectedFailure.filter(e => e.status === 'NOT REPRODUCED').length,
  reproError: results.expectedFailure.filter(e => e.status === 'ERROR').length, browserNotRun: results.browser.length, unclassified: results.unclassified.length };
results.exitCode = regFail.length ? 1 : 0; results.finishedAt = new Date().toISOString();
console.log(`\nregression: ${results.counts.regressionPass} pass, ${regFail.length} fail/timeout/NOT RUN` + (regFail.length ? ' (' + regFail.map(e => e.suite + ' ' + e.status).join('; ') + ')' : ''));
console.log(`reproductions: ${results.counts.reproduced} REPRODUCED (open, as expected), ${results.counts.notReproduced} NOT REPRODUCED, ${results.counts.reproError} ERROR`);
if (review.length) { console.log('\n!!!!!!!! NEEDS REVIEW: reproductions that did not reproduce or did not run cleanly !!!!!!!!'); for (const e of review) console.log(`!! ${e.file} (${e.bugs.join(', ')}): ${e.status} — ${e.verdict || e.why || ''}`); }
for (const e of regFail) if (e.tail) console.log(`\n--- ${e.suite} (${e.status}) last lines ---\n${e.tail}`);
console.log(`browser suites: ${results.browser.length} not run by this runner`);
if (JSON_OUT) { writeFileSync(JSON_OUT, JSON.stringify(results, null, 1)); console.log('JSON summary: ' + JSON_OUT); }
console.log(`exit ${results.exitCode}`); process.exit(results.exitCode);
