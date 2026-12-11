// VITA simulation-core import lint (Phase 4.1R step R0, VITA-BUG-0151 evidence). Static analysis only; imports nothing.
// Walks the static import graph (import ... from / export ... from) from the simulation-core modules and reports:
//   - every core module that reaches 'three' or 'three/addons/...', with the shortest import chain;
//   - every reached module that references document or window at module scope, or uses canvas (getContext, OffscreenCanvas,
//     HTMLCanvasElement, createElement('canvas')), with the shortest chain from each core module;
//   - Math.random uses per core module (and per reached non-core module).
// Comments and string contents are ignored for identifiers (a lexer strips them); "module scope" = brace depth 0 and not
// inside an arrow function's expression body. Dynamic import() is listed separately (not followed: loaded on demand).
// Exit 1 if any core module reaches three, the DOM (module scope) or canvas; this is the EXPECTED failure while VITA-BUG-0151
// is open. Exit 0 when the core is clean. Exit 2 on a script error (a core module missing).
// Usage: VITA_ROOT=<checkout> node tests/lint_core_imports.mjs [--json out.json]
//
// Core list (checked against the source of commit 5e6bae5): sim, life, people, nemesis, empire, gangs, coherence, saves, clock,
// rand, story, map, names, invariants, plus atlas. atlas.js is added because it is pure world-layout data that map.js and
// gangs.js import and that the simulation cannot run without; it belongs to the core, not to rendering. story.js stays in the
// list as given (it holds mission/goal state that sim.js and the save carry) although today it is UI-coupled (three, document).
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join, relative } from 'node:path';

const TESTS = dirname(fileURLToPath(import.meta.url)); const ROOT = resolve(process.env.VITA_ROOT || dirname(TESTS));
const args = process.argv.slice(2); const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const CORE = ['sim', 'life', 'people', 'nemesis', 'empire', 'gangs', 'coherence', 'saves', 'clock', 'rand', 'story', 'map', 'names', 'invariants', 'atlas'];
const JS = join(ROOT, 'js'); const rel = f => relative(ROOT, f);

// ---- lexer: returns { code } with comments removed (strings kept) and { bare } with comments and string bodies blanked,
// plus per-character brace depth and "inside an arrow expression body at depth 0" flags for bare.
function lex(src) {
  let code = '', bare = ''; const n = src.length; let i = 0; const tpl = []; // stack of brace depths at which a ${ opened
  let depth = 0; let prevSig = ''; // last significant non-space char (for regex detection)
  const depthAt = [];
  const push = (c, b) => { code += c; bare += b; depthAt.push(depth); };
  const regexOK = () => prevSig === '' || /[(,=:[!&|?{};+\-*%<>~^]/.test(prevSig) || /\b(return|typeof|case|in|of|delete|void|throw|new)$/.test(bare.slice(-8).trimEnd());
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { const e = src.indexOf('*/', i + 2); const body = src.slice(i, e < 0 ? n : e + 2); for (const ch of body) if (ch === '\n') push('\n', '\n'); i = e < 0 ? n : e + 2; continue; }
    if (c === '"' || c === "'") { push(c, c); i++; while (i < n && src[i] !== c) { if (src[i] === '\\') { push(src[i], ' '); i++; } if (i < n) { push(src[i], src[i] === '\n' ? '\n' : ' '); i++; } } push(c, c); i++; prevSig = 'a'; continue; }
    if (c === '`' || (c === '}' && tpl.length && tpl[tpl.length - 1] === depth)) {
      if (c === '}') tpl.pop(); push(c, c); i++;
      while (i < n && src[i] !== '`') { if (src[i] === '\\') { push(src[i], ' '); i++; push(src[i] || '', ' '); i++; continue; }
        if (src[i] === '$' && src[i + 1] === '{') { push('${', '${'); i += 2; tpl.push(depth); break; }
        push(src[i], src[i] === '\n' ? '\n' : ' '); i++; }
      if (src[i] === '`') { push('`', '`'); i++; prevSig = 'a'; }
      continue; }
    if (c === '/' && regexOK()) { // regex literal
      push('/', '/'); i++; let cls = false; while (i < n && (src[i] !== '/' || cls)) { if (src[i] === '\\') { push(src[i], ' '); i++; } else if (src[i] === '[') cls = true; else if (src[i] === ']') cls = false; if (src[i] === '\n') break; push(src[i] || '', ' '); i++; }
      push('/', '/'); i++; prevSig = 'a'; continue; }
    if (c === '{') depth++; if (c === '}') depth = Math.max(0, depth - 1);
    push(c, c); if (!/\s/.test(c)) prevSig = c; i++;
  }
  return { code, bare, depthAt };
}

function analyse(file) {
  const src = readFileSync(file, 'utf8'); const { code, bare, depthAt } = lex(src);
  const lineOf = idx => code.slice(0, idx).split('\n').length;
  const imports = [], dyn = [];
  for (const m of code.matchAll(/(?:^|[;\n}])\s*(?:import|export)\s+(?:[\w*{}\s,$]+?\s+from\s+)?(['"])([^'"]+)\1/g)) imports.push({ spec: m[2], line: lineOf(m.index + m[0].indexOf(m[2])) });
  for (const m of code.matchAll(/\bimport\s*\(\s*(['"])([^'"]+)\1/g)) dyn.push({ spec: m[2], line: lineOf(m.index) });
  // DOM at module scope: document / window referenced at brace depth 0 and not inside an arrow expression body
  const dom = [];
  for (const m of bare.matchAll(/(?<![\w$.])(document|window)\b/g)) { const k = m.index; const atTop = depthAt[k] === 0;
    let arrow = false; if (atTop) { let j = k; while (j > 0 && !(bare[j - 1] === ';' && depthAt[j - 1] === 0) && !(bare[j - 1] === '\n' && depthAt[j - 1] === 0 && /^\s*(const|let|var|export|function|import|class)\b/.test(bare.slice(j)))) j--; arrow = bare.slice(j, k).includes('=>') || /\bfunction\b/.test(bare.slice(j, k)); }
    dom.push({ id: m[1], line: lineOf(k), moduleScope: atTop && !arrow }); }
  const canvas = []; for (const m of code.matchAll(/OffscreenCanvas|HTMLCanvasElement|\.getContext\s*\(|createElement\s*\(\s*['"]canvas['"]/g)) canvas.push({ what: m[0], line: lineOf(m.index) });
  const rnd = [...bare.matchAll(/\bMath\.random\b/g)].length;
  return { imports, dyn, dom, canvas, rnd };
}

// ---- graph
const graph = new Map(); // file -> { info, edges: [target] } ; targets are absolute paths or 'three' / 'three/...'
function visit(file) { if (graph.has(file)) return; if (!existsSync(file)) { graph.set(file, { missing: true, edges: [] }); return; }
  const info = analyse(file); const edges = []; graph.set(file, { info, edges });
  for (const im of info.imports) { if (im.spec.startsWith('.')) { const t = resolve(dirname(file), im.spec); edges.push(t); visit(t); } else edges.push(im.spec); } }
const coreFiles = CORE.map(m => join(JS, m + '.js'));
const missing = coreFiles.filter(f => !existsSync(f)); if (missing.length) { console.log('missing core modules: ' + missing.map(rel).join(', ')); process.exit(2); }
coreFiles.forEach(visit);
const isThree = t => t === 'three' || t.startsWith('three/');
const bad = f => { const g = graph.get(f); if (!g || !g.info) return null; const r = [];
  if (g.info.dom.some(d => d.moduleScope)) r.push('DOM at module scope'); if (g.info.canvas.length) r.push('canvas'); return r.length ? r : null; };
function shortest(from, pred) { const prev = new Map([[from, null]]), q = [from];
  while (q.length) { const x = q.shift(); if (pred(x)) { const path = []; for (let y = x; y != null; y = prev.get(y)) path.unshift(y); return path; }
    const g = graph.get(x); if (!g) continue; for (const t of g.edges) if (!prev.has(t)) { prev.set(t, x); q.push(t); } } return null; }
const name = x => typeof x === 'string' && x.startsWith('/') ? rel(x) : x;

console.log(`VITA core import lint (static). VITA_ROOT=${ROOT}`);
console.log(`core modules: ${CORE.join(', ')}  (atlas added: pure layout data required by map.js and gangs.js)`);
const report = { root: ROOT, core: CORE, modules: {}, offenders: 0 };
console.log('\nmodule'.padEnd(18) + 'Math.random  three-chain / DOM-canvas-chain (shortest)');
for (const f of coreFiles) { const m = rel(f), g = graph.get(f);
  const p3 = shortest(f, x => typeof x === 'string' && isThree(x)); const pd = shortest(f, x => x.startsWith?.('/') && !!bad(x));
  const r = { mathRandom: g.info.rnd, three: p3 ? p3.map(name) : null, domCanvas: pd ? { chain: pd.map(name), why: bad(pd.at(-1)) } : null, dynamicImports: g.info.dyn.map(d => d.spec) };
  report.modules[m] = r; if (p3 || pd) report.offenders++;
  console.log(m.padEnd(18) + String(r.mathRandom).padStart(10) + '  ' + (p3 ? 'three: ' + r.three.join(' -> ') : 'three: none'));
  console.log(''.padEnd(30) + (pd ? `DOM/canvas: ${r.domCanvas.chain.join(' -> ')} [${r.domCanvas.why.join(', ')}]` : 'DOM/canvas: none'));
}
console.log('\nreached modules that touch three, the DOM or canvas directly:');
for (const [f, g] of graph) { if (!g.info) { if (g.missing) console.log('  MISSING ' + name(f)); continue; }
  const t = g.edges.filter(x => typeof x === 'string' && isThree(x)); const b = bad(f); const fnDom = g.info.dom.filter(d => !d.moduleScope);
  if (t.length || b || fnDom.length) { console.log(`  ${rel(f)}: ${t.length ? 'imports ' + t.join(', ') + '; ' : ''}${g.info.dom.filter(d => d.moduleScope).map(d => d.id + '@' + d.line + ' (module scope)').join(' ')} ${fnDom.length ? fnDom.length + ' document/window refs inside functions (lines ' + fnDom.slice(0, 6).map(d => d.line).join(',') + (fnDom.length > 6 ? ',...' : '') + ')' : ''} ${g.info.canvas.map(c => c.what + '@' + c.line).join(' ')}`.replace(/\s+$/, ''));
    report.modules[rel(f)] = { ...(report.modules[rel(f)] || {}), importsThree: t, domModuleScope: g.info.dom.filter(d => d.moduleScope), domInFunctions: fnDom.length, canvas: g.info.canvas, mathRandom: g.info.rnd }; } }
const nonCore = [...graph].filter(([f, g]) => g.info && !coreFiles.includes(f) && g.info.rnd).map(([f, g]) => `${rel(f)} ${g.info.rnd}`);
console.log('\nMath.random in reached non-core modules: ' + (nonCore.join(', ') || 'none'));
console.log(`Math.random total in core modules: ${coreFiles.reduce((a, f) => a + graph.get(f).info.rnd, 0)}`);
console.log(`\n${report.offenders} of ${CORE.length} core modules reach three, the DOM or canvas.` + (report.offenders ? ' FAIL (expected while VITA-BUG-0151 is open).' : ' PASS.'));
if (opt('--json')) writeFileSync(opt('--json'), JSON.stringify(report, null, 1));
process.exit(report.offenders ? 1 : 0);
