// VITA prototype — main: renderer, player, camera, interactions, UI, phone, minigames, intake.
import * as THREE from 'three';
import * as M from './map.js';
import * as AT from './atlas.js';
import * as W from './world.js';
import * as P from './people.js';
import * as IN from './interiors.js';
import * as Sim from './sim.js';
import * as ST from './story.js';
import * as A from './audio.js';
import * as HB from './human.js';
import * as TX from './tex.js';
import * as PR from './props.js';
import * as SG from './streets.js';
import * as N from './nemesis.js';
import * as GG from './gangs.js';
import * as EM from './empire.js';
import * as GN from './guns.js';
import * as LF from './life.js';
import * as SV from './saves.js';
import * as INV from './invariants.js';
import * as CLK from './clock.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
const { citizens } = P;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let S = null;

// ---------- Renderer & scene ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xb8c4cf, 120, 900);
const camera = new THREE.PerspectiveCamera(58, 1, .1, 5000);
const sun = new THREE.DirectionalLight(0xfff1dc, 2.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = sc.bottom = -70; sc.right = sc.top = 70; sc.near = 1; sc.far = 400; sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xcfe0f0, 0x4a4238, .9); scene.add(hemi);
const pmrem = new THREE.PMREMGenerator(renderer); const envScene = new THREE.Scene(); const envSky = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true }));
envScene.add(envSky); let envRT = null, envKey = -1;
function refreshEnvMap() { const g = envSky.geometry; const pos = g.attributes.position; const cols = new Float32Array(pos.count * 3); const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 10; if (y > 0) c.copy(env.skyHor).lerp(env.skyTop, Math.pow(y, .6)); else c.setRGB(.18, .17, .16).lerp(env.skyHor, Math.max(0, 1 + y * 3) * .5); c.multiplyScalar(1 - env.night * .75); cols.set([c.r, c.g, c.b], i * 3); }
  if (hdrMat) { hdrMat.color.setRGB(1, 1, 1).lerp(tmpC.set(0xffb27a), env.golden * .55).lerp(tmpC.set(0xaab4c0), env.overcast * .5).multiplyScalar(Math.max(.045, 1 - env.night * .955)); }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3)); if (envRT) envRT.dispose(); envRT = pmrem.fromScene(envScene, .04); scene.environment = envRT.texture; }
const lampLights = []; for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(0xffc77a, 0, 26, 1.6); scene.add(l); lampLights.push(l); }
const headlight = new THREE.SpotLight(0xfff3d8, 0, 60, .5, .5, 1.2); scene.add(headlight, headlight.target);
// Real-world light: a photographed city sky (CC0, Poly Haven via pmndrs/assets), tinted by time of day, feeds reflections + ambient.
let hdrMat = null; import('../assets/city.js').then(m => { const bin = atob(m.default); const buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  const d = new EXRLoader().parse(buf.buffer); const tex = new THREE.DataTexture(d.data, d.width, d.height, d.format, d.type); tex.colorSpace = THREE.LinearSRGBColorSpace; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.flipY = false; tex.needsUpdate = true;
  hdrMat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide }); envSky.material = hdrMat; envKey = -1; }).catch(e => console.warn('hdri', e));
// Post: GTAO contact shading + bloom on capable machines; plain MSAA on phones.
let GFX = (() => { try { return localStorage.getItem('vita_gfx') || (matchMedia('(pointer: coarse)').matches ? 'low' : 'high'); } catch (e) { return 'high'; } })();
let fx = null;
function setupFx() { if (GFX !== 'high') return; try { const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 }); const comp = new EffectComposer(renderer, rt); const rp = new RenderPass(scene, camera); comp.addPass(rp);
  const ao = new GTAOPass(scene, camera, innerWidth, innerHeight); ao.blendIntensity = .85; ao.updateGtaoMaterial({ radius: .6, distanceExponent: 1.4, thickness: 1, scale: 1 }); comp.addPass(ao); comp.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { vec4 c = texture2D(tDiffuse, vUv); bvec4 bad = isnan(c); if (any(bad) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0); gl_FragColor = clamp(c, 0.0, 48.0); }' })); // guard: one bad pixel must never black out the frame through bloom
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), .32, .55, .92); comp.addPass(bloom); comp.addPass(new OutputPass()); fx = { comp, rp, ao, bloom }; } catch (e) { console.warn('fx off', e); fx = null; } }
function disposeFx() { if (!fx) return; try { fx.ao.dispose?.(); fx.bloom.dispose?.(); fx.comp.dispose?.(); fx.comp.renderTarget1?.dispose(); fx.comp.renderTarget2?.dispose(); } catch (e) {} fx = null; }
// switch graphics live (no reload): High builds the post chain, Fast tears it down
function setGfx(v) { GFX = v; try { localStorage.setItem('vita_gfx', v); } catch (e) {} disposeFx(); if (v === 'high') { setupFx(); resize(); } }
// a phone that can't keep up on High drops itself to Fast instead of grinding
let slowT = 0; function watchFps(raw) { if (!fx) { slowT = 0; return; } slowT = raw > .055 && raw < .25 ? slowT + raw : Math.max(0, slowT - raw * .5); if (slowT > 4) { slowT = 0; setGfx('low'); notify('Graphics switched to Fast — this device was struggling on High.', 'warn'); } }
function render(sc) { if (fx) { fx.rp.scene = sc; fx.ao.scene = sc; fx.comp.render(); } else renderer.render(sc, camera); }
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (fx) fx.comp.setSize(w, h); }
setupFx(); addEventListener('resize', resize); resize();
// turning the phone mid-minigame: the layout reflows (CSS), the game state stays; the clock holds for a moment so the turn costs nothing
const holdMini = () => { if (mgActive) mgActive.hold = .9; }; addEventListener('orientationchange', holdMini); addEventListener('resize', holdMini); if (screen.orientation) screen.orientation.addEventListener('change', holdMini);

// ---------- Boot ----------
let touchState = null, touchT = 0; let hiringTex = null; // one shared 'NOW HIRING' texture for every venue's job board // touch-control refresh (set up with the touch controls)
const cv = document.getElementById('c'); let mode = 'load'; let speed = 1; const input = {}; let yaw = Math.PI, pitch = .32, dist = 6.5; let player = null; let interior = null; let carMesh = null, hotMesh = null; let driving = null;
const walkers = new P.Walkers(scene), traffic = new P.Traffic(scene); const parkedMeshes = new Map();
let mapCanvas = null, bigMapCanvas = null;
// Startup runs as named stages. Each reports to the loading bar (index.html's startup guard, window.__vitaBoot) and yields a frame so the
// bar actually paints; a stage that fails says which one and offers a retry. Optional parts (body kit, photo surfaces, props) fall back.
const BOOT = window.__vitaBoot || { mark() {}, fail(t, d, c) { $('lmsg').textContent = t + ': ' + (c || d); }, done() {}, warnings: [], stages: [] };
const nextFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
async function boot() {
  if (BOOT.started) { console.warn('[VITA startup] boot called twice; ignoring the second call'); return; } BOOT.started = true;
  // dependency check: the engine this code was written against, a working GL context, and storage for the save
  if (THREE.REVISION !== '160') BOOT.warnings.push('three.js r' + THREE.REVISION + ' (expected r160)');
  if (!renderer.getContext()) return BOOT.fail('3D graphics are unavailable', 'This browser could not start WebGL.');
  try { localStorage.setItem('vita_probe', '1'); localStorage.removeItem('vita_probe'); BOOT.storage = true; } catch (e) { BOOT.storage = false; BOOT.warnings.push('storage unavailable: progress cannot be saved'); }
  // R1 (VITA-BUG-0138): one window per browser profile saves. The claim runs while the city loads; the title waits for it.
  writerP = SV.coordinate({ onAsk: ownerAsked, onLost: writerLost }).then(r => { try { SV.tidy(Sim.checkSave); } catch (e) {} const w = SV.writerInfo(); BOOT.writer = w.mode + ':' + w.role; if (w.degraded) BOOT.warnings.push('single-writer: degraded (lease)'); return r; }, e => { console.warn('[VITA save] single-writer setup failed', e); return { ok: false }; });
  const stage = async (name, label, frac, fn) => { BOOT.mark(name, label, frac); await nextFrame(); try { return await fn(); } catch (e) { e.vitaStage = name; throw e; } };
  const surfP = TX.loadSurfaces().catch(e => { console.warn('photo surfaces failed to load; keeping drawn ones', e); BOOT.warnings.push('photo surfaces unavailable'); return null; }); // decode in parallel
  try {
    // real skinned citizens (MakeHuman CC0 kit); the old primitive figures remain as a fallback
    await stage('people', 'Loading people…', .06, async () => { try { await HB.load(); } catch (e) { console.warn('citizen body kit failed to load; using simple figures', e); BOOT.warnings.push('body kit unavailable: simple figures'); } });
    await stage('city', 'Pouring the streets…', .3, () => W.build(scene, p => { $('lbar').style.width = (30 + p * 30) + '%'; }));
    await stage('surfaces', 'Laying the pavement…', .62, async () => { const S = await surfP; if (S) W.applySurfaces(S); });
    await stage('streets', 'Naming the streets…', .7, () => SG.build(scene));
    PR.load(scene).then(n => console.info('props placed', JSON.stringify(n))).catch(e => { console.warn('props failed to load', e); BOOT.warnings.push('street props unavailable'); });
    await stage('population', 'Waking the city…', .76, () => P.genPopulation(2600));
    await stage('gangs', 'Drawing the turf lines…', .86, () => { GG.init(); P.genParked(); });
    await stage('maps', 'Printing the map…', .92, () => { mapCanvas = renderRegionMap(false); bigMapCanvas = renderRegionMap(true); });
  } catch (e) { console.error(e); BOOT.fail('VITA could not finish loading', 'The "' + (e.vitaStage || 'startup') + '" stage failed.', e.message); return; }
  $('load').classList.add('hide'); showTitle(); BOOT.done(); sampleMemory();
  if (BOOT.storage === false) notify('This browser is blocking storage, so progress can\'t be saved this session.', 'warn');
}
// light memory/perf record while playing (one sample a minute, last 30 kept); a JS heap close to its limit is reported once
function sampleMemory() { const m = performance.memory, i = renderer.info; (BOOT.samples ||= []).push({ min: Math.round(performance.now() / 60000), heapMB: m ? Math.round(m.usedJSHeapSize / 1048576) : null, tex: i.memory.textures, geo: i.memory.geometries, signs: W.world.signNames ? W.world.signNames.size : 0 });
  if (BOOT.samples.length > 30) BOOT.samples.shift(); if (m && m.usedJSHeapSize > m.jsHeapSizeLimit * .85 && !BOOT.memWarned) { BOOT.memWarned = true; console.warn('[VITA] JS heap at ' + Math.round(m.usedJSHeapSize / 1048576) + ' MB of ' + Math.round(m.jsHeapSizeLimit / 1048576) + ' MB'); }
  setTimeout(sampleMemory, 60000); }
setTimeout(boot, 30);

// ---------- Title ----------
function showTitle() { mode = 'title'; $('title').classList.remove('hide'); $('hud').classList.add('hide'); $('bCont').disabled = !Sim.hasSave(); titleSaveNote();
  // vita_auto: continue at once (after Load game); vita_import_trial: start the staged import for real, then commit it
  // vita_import_trial: { key, hash } of the staged import (VITA-BUG-0139; '1' from an older build = the shared legacy key)
  let auto = false, trial = null; try { auto = sessionStorage.getItem('vita_auto') === '1'; sessionStorage.removeItem('vita_auto'); const v = sessionStorage.getItem('vita_import_trial'); sessionStorage.removeItem('vita_import_trial');
    if (v === '1') trial = { key: SV.STAGED }; else if (v) { const o = JSON.parse(v); if (o && SV.isStagedKey(o.key)) trial = { key: o.key, hash: typeof o.hash === 'string' ? o.hash : null }; } } catch (e) {}
  if (trial && SV.read(trial.key) != null) setTimeout(() => asWriter(() => importTrial(trial)), 50); else if (auto && Sim.hasSave()) setTimeout(() => $('bCont').click(), 50);
  { const ex = M.stationByName('The Exchange').pos, mo = M.stationByName('Morrow Riverfront').pos; camShow = { x: mo[0] + 30, z: mo[1] + 70, tx: ex[0], tz: ex[1], y: 22 }; } envHour = 15.3; }
let camShow = null, envHour = null;
// a new life never silently replaces the current save: it is set aside first (an earlier life; an unreadable one under
// Recovery; one made by a newer version is kept unchanged). If that copy can't be made, nothing starts.
$('bNew').onclick = () => asWriter(newLifeAsked);
function newLifeAsked() { const cur = SV.list(Sim.checkSave).find(x => x.kind === 'main'); const go = () => { closePanel(); $('title').classList.add('hide'); startIntake(); };
  if (!cur) return go();
  const keep = () => { const r = SV.setAside(Sim.checkSave); if (r.ok) return go(); if (r.code === 'archive-full' || r.code === 'keep-full') return archiveFull(() => $('bNew').onclick(), r.code); if (r.code === 'read-only') return ownedElsewhere(newLifeAsked);
    panel('Couldn\'t keep the current save', r.why + '. Nothing was changed and no new life was started. Export it first, or make room under Load game.', [{ label: 'Export it', fn: () => exportMenu(SV.read(SV.MAIN), cur.name || 'save') }, { label: 'Load game', fn: () => loadMenu() }, { label: 'Cancel', fn: closePanel }]); over(); };
  panel('Start a new life?', cur.ok ? `${cur.name}'s life (${gameWhen(cur.gameT)}) will be kept under Load game → Earlier life.` : cur.code === 'newer-schema' ? `The save made by a newer version of VITA${cur.name ? ' (' + cur.name + ')' : ''} will be kept, unchanged, under Load game → Earlier life.` : 'The current save can\'t be read. It will be kept under Load game → Recovery.',
    [{ label: 'Start a new life', fn: keep }, { label: 'Cancel', fn: closePanel }]); over(); }
$('bLoad').onclick = () => { loadMenu(); over(); };
$('bImport').onclick = () => { exportMenu(); over(); };
$('bCont').onclick = () => asWriter(continueGame);
function continueGame() { let s = null; try { s = Sim.load(); } catch (e) { return startFailed(e, true); } const why = Sim.lastLoadError, code = Sim.lastLoadResult && Sim.lastLoadResult.code; if (why) (BOOT.warnings ||= []).push('save: ' + why);
  // on the title screen the HUD (and its toasts) is hidden, so a problem with the save is shown in a panel the player has to answer
  if (!s) { panel(code === 'newer-schema' ? 'Made by a newer version of VITA' : why ? 'Your save couldn\'t be loaded' : 'No save found', why || 'There is no saved life in this browser yet.', [...(SV.anyStored() ? [{ label: 'Load game', fn: () => loadMenu() }] : []), { label: 'OK', fn: closePanel }]); over(); return; }
  $('title').classList.add('hide'); try { beginPlay(s); } catch (e) { return startFailed(e, true); }
  if (why) panel('Loaded your backup save', why, [{ label: 'Continue', fn: closePanel }]); }
// entering the world failed part-way: say so, keep the save as it is (nothing is written), and offer a clean reload — or,
// for a saved life, the newest backup instead (the record that failed is skipped for this tab's session: vita_skip)
function startFailed(e, fromSave) { console.error(e); mode = 'title'; try { (window.__vitaBoot || {}).errors?.push({ stage: 'enter-world', detail: String(e && e.message).slice(0, 300) }); } catch (er) {}
  const lr = fromSave ? Sim.lastLoadResult : null;
  panel('Couldn\'t enter Port Sterling', 'Something failed while placing you in the city (' + String(e && e.message || e).slice(0, 120) + '). Your save has not been changed.', [
    ...(lr && lr.hash ? [{ label: 'Load the newest backup instead', fn: () => { if (!SV.addSkip(lr.hash)) return notify('This browser blocks the session record needed to skip that save.', 'warn'); try { sessionStorage.setItem('vita_auto', '1'); } catch (er) {} leaving = true; location.reload(); } }] : []),
    { label: 'Reload and try again', fn: () => { leaving = true; location.reload(); } }]); over(); }
// The import trial (after the reload that importText asked for): the staged save goes through the real load and beginPlay.
// Only if that worked is the current save kept as an earlier life and the import committed. A failure changes nothing.
// VITA-BUG-0139: the trial is bound to the staged bytes (key + hash kept across the reload), and the commit waits for
// IMPORT_FRAMES frames in which the world actually ran without an error, so a save that breaks the game every frame is never
// committed. Until then nothing is written (saves.js refuses with 'trial'); closing the page leaves the current save as it was.
const IMPORT_FRAMES = 12; let importGate = null, errCount = 0;
function importTrial(t) { t = t || { key: SV.STAGED }; const failed = why => { SV.discardStaged(t.key); try { sessionStorage.setItem('vita_exit_note', 'The imported save could not be started: ' + why + ' Your current save was not changed.'); } catch (e) {} leaving = true; location.reload(); };
  if (t.hash && SV.hash(SV.read(t.key) || '') !== t.hash) { panel('The import was replaced', 'The staged import is no longer the save you chose (another window may have imported a different one). Nothing was loaded and your current save was not changed. Import the code again.', [{ label: 'OK', fn: closePanel }]); over(); return; }
  let s = null; try { s = Sim.load(t.key); } catch (e) { console.error(e); return failed(String(e && e.message || e).slice(0, 120) + '.'); }
  if (!s) { SV.discardStaged(t.key); panel('The imported save could not be started', (Sim.lastLoadError || 'It could not be read.') + ' Your current save was not changed.', [{ label: 'OK', fn: closePanel }]); over(); return; }
  const tried = SV.sessionInfo().trialRec; if (t.hash && (!tried || tried.hash !== t.hash)) { mode = 'title'; return failed('the staged save changed while it was being read.'); }
  $('title').classList.add('hide'); try { beginPlay(s); } catch (e) { console.error(e); mode = 'title'; return failed('something failed while placing you in the city (' + String(e && e.message || e).slice(0, 120) + ').'); }
  importGate = { t: { key: tried.key, hash: tried.hash }, frames: 0, errs: errCount }; }
// called once per frame after the frame ran (frame()): counts frames in which the world ran; an error ends the trial
function importGateStep() { const g = importGate; if (!g || mode !== 'play') return;
  if (errCount > g.errs) { importGate = null; holdMenu(); return panel('The imported save failed while running', 'Something went wrong in the first moments of the imported game (' + ([...seenErr].pop() || 'an error') + '). It was not saved, and your current save was not changed.', [
    { label: 'Back to the title (the import is not kept)', fn: () => { SV.discardStaged(g.t.key); leaving = true; location.reload(); } }, { label: 'Export this game', fn: () => exportMenu() }]); }
  if (Pause.frozen()) return; if (++g.frames >= IMPORT_FRAMES) { importGate = null; importCommit(g.t); } }
function importCommit(t) { const r = SV.commitImport(Sim.checkSave, t);
  if (r.ok) { holdMenu(); return panel('Imported', `${S.name} is now your current save.` + (r.archivedName ? ` ${r.archivedName}'s life is kept under Load game → Earlier lives.` : r.archived ? ' The save it replaced is kept under Load game.' : ''), [{ label: 'Continue', fn: resume }]); }
  holdMenu(); panel('The import isn\'t saved yet', r.why + '. Your current save was not changed. You are playing the imported game, but it is not saved in this browser until this works.', [
    ...(r.code === 'archive-full' || r.code === 'keep-full' ? [{ label: 'Make room', fn: () => archiveFull(() => importCommit(t), r.code) }] : []),
    ...(r.code === 'read-only' ? [] : [{ label: 'Try again', fn: () => importCommit(t) }]), { label: 'Export this game', fn: () => exportMenu() },
    { label: 'Back to the title (the import is not kept)', fn: () => { SV.discardStaged(t && t.key); leaving = true; location.reload(); } }]); }
$('bHelp').onclick = () => showHelp();

// ---------- Intake: your file, not a questionnaire ----------
const FILE = { name: '', age: 24, household: 'own', hh: { pstatus: 'married', psex: 'any', kids: '0', who: 'parents', sibs: '0' }, livelihood: 'working', circumstance: 'newintown', want: 'condo', traits: [], look: P.randomLook(Date.now() % 9999 | 0), noms: [], swap: false };
FILE.look.coat = true;
const BLOCKS = {
  household: [['own', 'On your own'], ['family', 'With family'], ['partner', 'With a partner']],
  livelihood: [['working', 'Working'], ['school', 'In school'], ['between', 'Between things'], ['hustling', 'Hustling']],
  circumstance: [['graduated', 'Just graduated'], ['released', 'Just released'], ['newintown', 'New in town'], ['splitup', 'Just split up'], ['caring', 'Caring for somebody'], ['aname', 'A name in this town'], ['nobody', 'Nobody knows you']],
  want: [['condo', 'The condo'], ['name', 'The name'], ['debtfree', 'Debt-free'], ['out', 'Getting out']],
};
let iStep = 0; let preview = null;
function nominations() { const t = {}; const add = (...a) => a.forEach(x => t[x] = (t[x] || 0) + 1);
  ({ working: () => add('Practical', 'Ambitious'), school: () => add('Bookish', 'Creative'), between: () => add('Patient', 'Loner'), hustling: () => add('Sly', 'Rebellious') })[FILE.livelihood]();
  ({ graduated: () => add('Ambitious', 'Bookish'), released: () => add('Stubborn', 'Cautious', 'Sly'), newintown: () => add('Charmer', 'Cautious'), splitup: () => add('Loyal', 'Hot-Headed'), caring: () => add('Generous', 'Patient', 'Loyal'), aname: () => add('Charmer', 'Ambitious'), nobody: () => add('Loner', 'Practical') })[FILE.circumstance]();
  ({ own: () => add('Stubborn'), family: () => add('Loyal'), partner: () => add('Generous') })[FILE.household]();
  ({ condo: () => add('Ambitious'), name: () => add('Creative', 'Charmer'), debtfree: () => add('Practical', 'Patient'), out: () => add('Rebellious', 'Athletic') })[FILE.want]();
  const list = Object.entries(t).sort((a, b) => b[1] - a[1]).map(x => x[0]); for (const x of ['Honest', 'Athletic', 'Creative', 'Loyal']) if (list.length < 6 && !list.includes(x)) list.push(x); return list.slice(0, 6); }
function startIntake() { mode = 'intake'; iStep = 0; $('intake').classList.remove('hide'); if (!preview) { preview = P.makeHuman(FILE.look); scene.add(preview); } renderIntake(); }
function rebuildPreview() { if (preview) { scene.remove(preview); P.disposeBody(preview); } preview = P.makeHuman(FILE.look); scene.add(preview); }
function chipRow(key, opts, sel, multi) { return `<div class="chips">${opts.map(([v, l, s]) => `<button class="chip ${(multi ? sel.includes(v) : sel === v) ? 'on' : ''}" data-k="${key}" data-v="${v}">${esc(l)}${s ? `<small>${esc(s)}</small>` : ''}</button>`).join('')}</div>`; }
// the detail under Household: who exactly. Children exist in the city only from 17 (the city has no young children yet), so
// a parent's kids are offered only to characters old enough to have a 17-year-old or older.
function householdDetail() { const h = FILE.hh, row = (k, opts) => chipRow('hh_' + k, opts, h[k]);
  if (FILE.household === 'partner') return `<p class="sub" style="margin:8px 0 4px">Your partner</p>${row('pstatus', [['married', 'Married'], ['together', 'Living together']])}${row('psex', [['f', 'A woman'], ['m', 'A man'], ['any', 'Either']])}` +
    (FILE.age >= 35 ? `<p class="sub" style="margin:8px 0 4px">Kids at home (17 and over)</p>${row('kids', [['0', 'None'], ['1', 'One'], ['2', 'Two']])}` : '');
  if (FILE.household === 'family') return `<p class="sub" style="margin:8px 0 4px">Who you live with</p>${row('who', [['parents', 'Your parents'], ['parent', 'One parent'], ['grand', 'A grandparent']])}<p class="sub" style="margin:8px 0 4px">Brothers or sisters at home</p>${row('sibs', [['0', 'None'], ['1', 'One'], ['2', 'Two']])}`;
  return ''; }
function renderIntake() {
  const p = $('ipane'); $('iBack').disabled = iStep === 0; $('iNext').textContent = iStep === 4 ? 'Begin your life' : 'Next';
  if (iStep === 0) p.innerHTML = `<h2>The Intake</h2><p class="sub">Your file, not a questionnaire. Plain facts — the city reads the life out of them.</p>
    <div class="blk"><b>Name</b><input type="text" id="fName" maxlength="24" value="${esc(FILE.name)}" placeholder="First and last name"></div>
    <div class="blk"><b>Sex</b>${chipRow('fem', [['0', 'Male'], ['1', 'Female']], FILE.look.fem ? '1' : '0')}</div>
    <div class="blk"><b>Age</b><input type="number" id="fAge" min="17" max="70" value="${FILE.age}"><p class="sub" style="margin-top:6px">Players control characters from 17 up.</p></div>
    <div class="blk"><b>Household — who's in the house on day one</b>${chipRow('household', BLOCKS.household, FILE.household)}${householdDetail()}</div>`;
  if (iStep === 1) p.innerHTML = `<h2>Your file</h2><p class="sub">Nobody picks Rich, Mid, or Broke. Money, debt, district and network are outputs of this — never picks.</p>
    <div class="blk"><b>Livelihood — how money comes in</b>${chipRow('livelihood', BLOCKS.livelihood, FILE.livelihood)}</div>
    <div class="blk"><b>Circumstance — the one defining fact</b>${chipRow('circumstance', BLOCKS.circumstance, FILE.circumstance)}</div>
    <div class="blk"><b>The Want — direction, not placement</b>${chipRow('want', BLOCKS.want, FILE.want)}</div>`;
  if (iStep === 2) { FILE.noms = nominations(); FILE.traits = FILE.traits.filter(t => FILE.noms.includes(t) || FILE.swap === t);
    p.innerHTML = `<h2>Trait nominations</h2><p class="sub">Your life surfaced these. Pick three. They follow you for life and cut both ways.</p>
    <div class="blk"><b>Nominated (${FILE.traits.length}/3)</b>${chipRow('trait', FILE.noms.map(t => [t, t]), FILE.traits, true)}</div>
    <div class="blk"><b>One swap from the full list (optional)</b>${chipRow('swap', P.TRAITS.filter(t => !FILE.noms.includes(t)).map(t => [t, t]), FILE.traits, true)}</div>`; }
  if (iStep === 3) { const L = FILE.look; const sw = (k, arr) => `<div class="swatches">${arr.map(c => `<span class="sw ${L[k] === c ? 'on' : ''}" data-look="${k}" data-c="${c}" style="background:${c}"></span>`).join('')}</div>`;
    p.innerHTML = `<h2>Create-a-Style</h2><p class="sub">Any colour, any piece. The full wheel is yours.</p>
    <div class="blk"><b>Sex</b>${chipRow('fem', [['0', 'Male'], ['1', 'Female']], FILE.look.fem ? '1' : '0')}</div><div class="blk"><b>Skin</b>${sw('skin', P.PALETTES.SKIN)}</div><div class="blk"><b>Hair colour</b>${sw('hair', P.PALETTES.HAIR)}</div>
    <div class="blk"><b>Hair</b>${chipRow('hairStyle', ['short', 'long', 'buzz', 'bun', 'curly', 'none'].map(x => [x, x[0].toUpperCase() + x.slice(1)]), L.hairStyle)}</div>
    <div class="blk"><b>Top / coat · Pants · Shoes</b><div class="chips"><input type="color" id="cTop" value="${L.top}"><input type="color" id="cPants" value="${L.pants}"><input type="color" id="cShoes" value="${L.shoes}"></div></div>
    <div class="blk"><b>Height</b><input type="range" id="cH" min="0.9" max="1.1" step="0.01" value="${L.height}" style="width:100%"></div>
    <div class="blk"><b>Build</b><input type="range" id="cB" min="0.85" max="1.2" step="0.01" value="${L.build}" style="width:100%"></div>`; }
  if (iStep === 4) { FILE.name = FILE.name || 'Alex Rivera'; resetPreviewNetwork(); previewSnap = Sim.snapCitizens(); const s = Sim.newState(FILE); window.__preview = s; const home = s.home >= 0 ? M.lots[s.home] : null; const job = s.jobs[0];
    p.innerHTML = `<h2>The Read</h2><p class="sub">Deterministic placement. This is where the math lands a life like yours.</p>
    <dl class="read"><dt>Name</dt><dd>${esc(s.name)}, ${s.age} · ${FILE.look.fem ? 'Female' : 'Male'}</dd><dt>Traits</dt><dd>${s.traits.join(' · ')}</dd>
    <dt>Housing</dt><dd>${home ? `${esc(home.name)}, ${esc(home.district)} — ${s.lease === 'own' ? 'owned' : s.lease === 'family' ? 'the family home' : M.lots[s.home].rent.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }) + '/mo lease'}` : 'Somebody\'s couch. It isn\'t yours.'}</dd>
    <dt>Cash</dt><dd>${Sim.fmtMoney(s.money)}</dd><dt>Debt</dt><dd>${s.debts.length ? s.debts.map(d => `${d.name} ${Sim.fmtMoney(d.bal)}`).join(', ') : 'None'}</dd>
    <dt>Work</dt><dd>${job ? `${Sim.jobDef(job).title} at ${esc(M.lots[job.venue].name)} — ${Sim.fmtMoney(Sim.wageOf(job))}/hr, shifts at ${job.start}:00` : 'Nothing lined up'}</dd>
    <dt>Record</dt><dd>${s.record.length ? 'Yes — it\'s already written' : 'Clean'}</dd>
    <dt>At home</dt><dd>${(s.kin || []).length ? s.kin.map(k => `${esc(citizens[k.id].name)} (${esc(k.rel)}, ${citizens[k.id].age})`).join(', ') : s.household === 'own' ? 'Just you' : 'Nobody could be placed — you start on your own'}</dd>
    <dt>Who knows you</dt><dd>${s.contacts.filter(id => !(s.kin || []).some(k => k.id === id)).map(id => esc(citizens[id].name)).join(', ') || 'Nobody else yet'}</dd>
    <dt>Warm skills</dt><dd>${Object.entries(s.skills).filter(([, v]) => v > 0).map(([k, v]) => k + ' ' + v).join(', ') || 'None — everything starts cold'}</dd></dl>
    <p class="sub">The pressure in Sterling comes from wanting more. Work pays — $22–$38 an hour at the bottom of the ladders. Crime pays faster and risks everything. It's your call.</p>`; }
  p.querySelectorAll('.chip').forEach(b => b.onclick = () => { const k = b.dataset.k, v = b.dataset.v;
    if (k === 'trait' || k === 'swap') { const has = FILE.traits.includes(v); if (has) FILE.traits = FILE.traits.filter(x => x !== v); else if (FILE.traits.length < 3) { if (k === 'swap') { FILE.traits = FILE.traits.filter(x => FILE.noms.includes(x)); if (FILE.traits.length >= 3) return; FILE.swap = v; } FILE.traits.push(v); } }
    else if (k === 'hairStyle') { FILE.look.hairStyle = v; rebuildPreview(); } else if (k === 'fem') { const f = v === '1'; if (f !== !!FILE.look.fem) { FILE.look.fem = f; const hs = FILE.look.hairStyle; if (f && (hs === 'buzz' || hs === 'short' || hs === 'none')) FILE.look.hairStyle = 'long'; if (!f && (hs === 'long' || hs === 'bun')) FILE.look.hairStyle = 'short'; FILE.look.seed = undefined; } if (preview) rebuildPreview(); } else if (k.startsWith('hh_')) FILE.hh[k.slice(3)] = v; else FILE[k] = v; renderIntake(); });
  p.querySelectorAll('.sw').forEach(s => s.onclick = () => { FILE.look[s.dataset.look] = s.dataset.c; rebuildPreview(); renderIntake(); });
  const bind = (id, k, num) => { const e = $(id); if (e) e.oninput = () => { FILE.look[k] = num ? +e.value : e.value; rebuildPreview(); }; };
  bind('cTop', 'top'); bind('cPants', 'pants'); bind('cShoes', 'shoes'); bind('cH', 'height', 1); bind('cB', 'build', 1);
  const n = $('fName'); if (n) n.oninput = () => FILE.name = n.value; const a = $('fAge'); if (a) a.oninput = () => FILE.age = Math.max(17, Math.min(70, +a.value || 17));
}
// The Read is computed, shown and thrown away each time you step back: everything it changed in the city goes back exactly
// as it was (contacts, and the household it formed: homes, names, family ties), so the life you begin is built only once.
let previewSnap = null;
function resetPreviewNetwork() { const s = window.__preview; if (!s) return; if (previewSnap) { Sim.undoHousehold(s, previewSnap); previewSnap = null; } else for (const id of s.contacts) { const c = citizens[id]; c.met = c.num = false; c.aff = c.trust = 0; c.rel = null; if (id === s.partner) c.status = 'single'; } window.__preview = null; }
$('iNext').onclick = () => { if (iStep === 0 && !FILE.name.trim()) { $('fName').focus(); $('fName').placeholder = 'Your file needs a name'; return; } if (iStep === 2 && FILE.traits.length !== 3) { notify('Pick exactly three traits.'); return; }
  if (iStep === 4) { const s = window.__preview; window.__preview = null; previewSnap = null; scene.remove(preview); P.disposeBody(preview); preview = null; $('intake').classList.add('hide'); try { beginPlay(s, true); } catch (e) { startFailed(e); } return; } iStep++; renderIntake(); };
$('iBack').onclick = () => { if (iStep > 0) { if (iStep === 4) resetPreviewNetwork(); iStep--; renderIntake(); } };

// ---------- Play ----------
// Storefront trades and names moved to demand placement (map.js). A save made before that keeps the business it owns and
// the places it works exactly as they were (pinned), so nothing it holds points at a shop that changed under it.
function migrateLots(fresh) { if (fresh) S.mapv = 2; if (!S.mapv) { S.lotPins = S.lotPins || {}; const pin = id => { const L = M.lots[id]; if (L && L.legacy && L.type !== L.legacy) S.lotPins[id] = { type: L.legacy, name: L.legacyName }; };
    for (const b of S.biz || []) pin(b.lot); for (const j of S.jobs || []) if (j.venue >= 0) pin(j.venue); S.mapv = 2; }
  for (const [id, p] of Object.entries(S.lotPins || {})) if (M.lots[id]) Object.assign(M.lots[id], p); PLACES = null; }
function beginPlay(s, fresh) {
  S = s; Sim.setState(s); migrateLots(!!fresh); mode = 'play'; camShow = null; envHour = null; $('hud').classList.remove('hide');
  player = { g: P.makeHuman(S.look), x: 0, z: 0, y: 0, vy: 0, rot: 0, spd: 0, phase: 0 }; scene.add(player.g);
  const spawnLot = S.home >= 0 ? M.lots[S.home] : S.couch >= 0 ? M.lots[S.couch] : M.lots.find(L => L.type === 'shelter');
  if (S.pos) { player.x = S.pos.x; player.z = S.pos.z; } else { player.x = spawnLot.door.x + spawnLot.door.nx * 2; player.z = spawnLot.door.z + spawnLot.door.nz * 2; yaw = Math.atan2(-spawnLot.door.nx, -spawnLot.door.nz); player.rot = Math.atan2(spawnLot.door.nx, spawnLot.door.nz); }
  for (const u of (S.life && S.life.units) || []) { u.drawn = false; u.arrived = false; } // vehicles were on screen when saved: the far simulation resumes them
  N.migrate(); GN.bind(S); S.gunSel = -1; refreshGunHand(); invSig = invSignature(); setMaskVisual(); if (S.car) spawnOwnCar(); CLK.syncHour(S.t); lastDistrict = '';
  if (fresh) { S.born = S.t; Sim.save(); }
  $('meName').textContent = S.name; ST.begin(S, !!fresh); A.start();
  if (S.inside != null) { const L = M.lots[S.inside]; S.inside = null; enterLot(L, true); }
  if (!fresh && S.misc && S.misc.familyAsk) setTimeout(familyQuestion, 2500);
}
// A save made before families existed says 'With family' but never had anyone in the house. The player decides; nothing is assumed.
function familyQuestion() { if (mode !== 'play' || !S.misc || !S.misc.familyAsk || !$('panel').classList.contains('hide')) return;
  const done = (msg) => { S.misc.familyAsk = false; S.misc.familyAnswered = true; Sim.save(); closePanel(); if (msg) notify(msg, 'gold'); };
  const build = hh => () => { const n = Sim.addFamilyNow(hh); done(n ? `${S.kin.filter(k => k.id !== S.partner).map(k => citizens[k.id].name.split(' ')[0] + ' (' + k.rel + ')').join(', ')} — at home with you.` : 'Nobody could be placed in your home.'); };
  const home = S.home >= 0;
  panel('Your family', 'A question about your file', home ? [{ label: 'My parents', fn: build({ who: 'parents', sibs: '0' }) }, { label: 'One parent', fn: build({ who: 'parent', sibs: '0' }) }, { label: 'A parent and a brother or sister', fn: build({ who: 'parent', sibs: '1' }) }, { label: 'A grandparent', fn: build({ who: 'grand', sibs: '0' }) }, { label: 'Nobody — leave it as it is', fn: () => done('Noted. Your household stays as it is.') }, { label: 'Ask me later', fn: () => { closePanel(); } }]
    : [{ label: 'Understood', fn: () => done('') }], `<p>Your file says you started out living with family, but earlier versions of the game never put anyone in your home. ${home ? 'Who lives with you? They will move into your home as family (they come from the city\'s own people; nobody you already know is changed).' : 'You have no home of your own right now, so there is nobody to place. This won\'t be asked again.'}</p>`); }

// ---------- Input ----------
addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (e.target.tagName === 'INPUT') return; input[k] = true;
  if (mode !== 'play') return; if (mgActive) { mgKey(k, e); return; }
  if (k === 'escape') { const open = !$('panel').classList.contains('hide') || !$('phone').classList.contains('hide') || !$('sheet').classList.contains('hide') || !$('bigmap').classList.contains('hide'); if (open) dismissAll(); else pauseMenu(); return; }
  if (!$('panel').classList.contains('hide') && k !== 'p') return;
  if (k === 'e') interact(); if (k === 'f') talkNearest(); if (k === 'q') { if (GN.drawn() && !driving) fireHeld = true; else punch(); } if (k === 'r') cycleGun(); if (k === 'p' || k === 'tab') { e.preventDefault(); togglePhone(); } if (k === 'm') toggleBigMap(); if (k === 'c') toggleSheet(); if (k === 'h') showHelp(); if (k === 'g') toggleMask();
  if (k === ' ' && !driving && player && player.y <= 0.01) { player.vy = 4.2; Sim.addXp('Movement', .2); }
});
addEventListener('keyup', e => { input[e.key.toLowerCase()] = false; if (e.key.toLowerCase() === 'q') fireHeld = false; });
// mouse: with a gun out, the left button fires (hold for automatic fire)
$('c').addEventListener('pointerdown', e => { if (mode === 'play' && e.pointerType === 'mouse' && e.button === 0 && GN.drawn() && !driving && !mgActive && $('panel').classList.contains('hide')) fireHeld = true; });
addEventListener('pointerup', e => { if (e.pointerType === 'mouse') fireHeld = false; });
// ---------- Touch controls ----------
const stick = { x: 0, y: 0, brake: false };
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (isTouch) { document.body.classList.add('touch'); setupTouch(); }
function setupTouch() {
  const T = $('touch'), base = $('stick'), knob = $('knob'); let sid = null, cx = 0, cy = 0; const R = 56;
  const move = e => { let dx = e.clientX - cx, dy = e.clientY - cy; const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; } stick.x = dx / R; stick.y = dy / R; knob.style.transform = `translate(${dx}px,${dy}px)`; };
  base.addEventListener('pointerdown', e => { e.preventDefault(); sid = e.pointerId; base.setPointerCapture(sid); const r = base.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; move(e); });
  base.addEventListener('pointermove', e => { if (e.pointerId === sid) move(e); });
  const end = e => { if (e.pointerId !== sid) return; sid = null; stick.x = stick.y = 0; knob.style.transform = ''; };
  base.addEventListener('pointerup', end); base.addEventListener('pointercancel', end);
  const acts = { g: () => toggleMask(), e: () => interact(), f: () => talkNearest(), q: () => { if (GN.drawn() && !driving) fireHeld = true; else punch(); }, r: () => cycleGun(), p: () => togglePhone(), m: () => toggleBigMap(), c: () => toggleSheet(), h: () => showHelp(), x: () => dismissAll(), menu: () => pauseMenu(),
    jump: () => { if (!driving && player && player.y <= 0.01) { player.vy = 4.2; Sim.addXp('Movement', .2); } } };
  T.querySelectorAll('[data-t]').forEach(b => { const k = b.dataset.t;
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (mode !== 'play' || mgActive) return; if (k === 'jump' && driving) { stick.brake = true; return; } acts[k] && acts[k](); });
    const up = () => { if (k === 'jump') stick.brake = false; if (k === 'q') fireHeld = false; }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); });
  $('needs').addEventListener('click', () => $('needs').classList.toggle('open'));
  // which touch controls show: refreshed from the frame loop as well as a timer, because a timer can be starved for
  // many seconds on a slow phone under load, which left Fight/Use hidden after play had started
  touchState = () => { $('tClose').style.visibility = mgActive ? 'hidden' : ''; const busy = mode !== 'play' || !!mgActive || !$('panel').classList.contains('hide') || !$('phone').classList.contains('hide') || !$('sheet').classList.contains('hide') || !$('bigmap').classList.contains('hide');
    T.classList.toggle('busy', busy); T.classList.toggle('off', mode !== 'play'); $('tJump').textContent = driving ? 'Brake' : 'Jump'; if (busy && sid == null) { stick.x = stick.y = 0; } };
  setInterval(touchState, 150);
  // pinch to zoom
  const pts = new Map(); let pd = 0;
  cv.addEventListener('pointerdown', e => { pts.set(e.pointerId, e); if (pts.size === 2) { const [a, b] = [...pts.values()]; pd = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); } });
  cv.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, e); if (pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pd) dist = Math.max(2.5, Math.min(interior ? 26 : 40, dist * pd / d)); pd = d; drag = null; } });
  const pe = e => { pts.delete(e.pointerId); pd = 0; }; cv.addEventListener('pointerup', pe); cv.addEventListener('pointercancel', pe);
}
// ---------- Controller (standard gamepad mapping) ----------
// On foot: left stick move, right stick camera, A use, X talk, Y jump, RB punch, LB character, View map, Menu phone, B close.
// Driving: left stick steer, RT gas, LT brake/reverse, X handbrake, A get out. Menus: d-pad / stick to move, A select, B back.
const pad = { prev: [], t: -1e9, owns: false, focus: 0, rep: 0 };
function padUsedRecently() { return performance.now() - pad.t < 20000; }
function padOverlay() { for (const id of ['mg', 'call', 'panel', 'phone', 'sheet', 'bigmap', 'intake', 'title']) { const el = $(id); if (el && !el.classList.contains('hide') && el.getClientRects().length) return el; } return null; }
function padButtons(el) { return [...el.querySelectorAll('button, .chip, [data-app]')].filter(b => !b.disabled && b.getClientRects().length && !b.closest('.hide')); }
function padPoll(dt) { const gps = navigator.getGamepads ? navigator.getGamepads() : []; let g = null; for (const q of gps) if (q && q.connected) { g = q; break; } if (!g) return;
  const B = g.buttons.map(b => b.pressed || b.value > .5), ax = g.axes, dz = v => Math.abs(v) < .18 ? 0 : v; const down = i => B[i] && !pad.prev[i];
  if (B.some(x => x) || ax.some(v => Math.abs(v) > .4)) { pad.t = performance.now(); document.body.classList.add('pad'); }
  const lx = dz(ax[0] || 0), ly = dz(ax[1] || 0), rx = dz(ax[2] || 0), ry = dz(ax[3] || 0);
  const ov = padOverlay();
  // stick or d-pad as a 4-way pulse for menus and minigames
  pad.rep -= dt; let nav = null; const dU = B[12] || ly < -.6, dD = B[13] || ly > .6, dL = B[14] || lx < -.6, dR = B[15] || lx > .6;
  if ((dU || dD || dL || dR) && pad.rep <= 0) { nav = dU ? 'up' : dD ? 'down' : dL ? 'left' : 'right'; pad.rep = pad.navHeld ? .16 : .35; pad.navHeld = true; } if (!(dU || dD || dL || dR)) { pad.navHeld = false; pad.rep = 0; }
  if (mgActive && mgActive.seq) { // sequence minigame: d-pad or the face-button diamond
    const face = down(3) ? 'up' : down(1) ? 'right' : down(0) ? 'down' : down(2) ? 'left' : null; const dp = down(12) ? 'up' : down(15) ? 'right' : down(13) ? 'down' : down(14) ? 'left' : null;
    if (face || dp) mgActive.dir(face || dp); if (down(8) || down(9)) $('mgSkip')?.click(); pad.prev = B; return; }
  if (ov) { const bs = padButtons(ov); if (bs.length) { pad.focus = Math.max(0, Math.min(bs.length - 1, pad.focus));
      if (nav) { const cur = bs[pad.focus].getBoundingClientRect(), cx = cur.left + cur.width / 2, cy = cur.top + cur.height / 2; let best = -1, bd = 1e9;
        bs.forEach((b, i) => { if (i === pad.focus) return; const r = b.getBoundingClientRect(), x = r.left + r.width / 2 - cx, y = r.top + r.height / 2 - cy; const along = nav === 'up' ? -y : nav === 'down' ? y : nav === 'left' ? -x : x, side = nav === 'up' || nav === 'down' ? Math.abs(x) : Math.abs(y); if (along < 4) return; const sc = along + side * 2.5; if (sc < bd) { bd = sc; best = i; } });
        if (best < 0) best = (pad.focus + (nav === 'up' || nav === 'left' ? bs.length - 1 : 1)) % bs.length; pad.focus = best; }
      bs.forEach((b, i) => b.classList.toggle('padfocus', i === pad.focus)); bs[pad.focus].scrollIntoView({ block: 'nearest' });
      if (down(0)) { const b = bs[pad.focus]; b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); b.click(); pad.focus = 0; } }
    if (down(1)) { if (mgActive) $('mgSkip')?.click(); else if (mode === 'play') dismissAll(); else $('iBack')?.click(); }
    if (mode === 'play' && down(9) && ov.id === 'phone') togglePhone(); if (mode === 'play' && down(8) && ov.id === 'bigmap') toggleBigMap(); if (mode === 'play' && down(4) && ov.id === 'sheet') toggleSheet();
    if (pad.owns) { stick.x = stick.y = 0; pad.owns = false; } pad.prev = B; return; }
  document.querySelectorAll('.padfocus').forEach(b => b.classList.remove('padfocus')); pad.focus = 0;
  if (mode !== 'play' || !player) { pad.prev = B; return; }
  // camera
  if (rx || ry) { yaw -= rx * 2.6 * dt; pitch = Math.max(-.2, Math.min(1.25, pitch + ry * 1.6 * dt)); }
  if (B[10] || B[11]) { dist = Math.max(2.5, Math.min(interior ? 26 : 40, dist * (1 + (B[11] ? 1 : -1) * dt))); }
  // movement / driving
  const rt = g.buttons[7] ? g.buttons[7].value : 0, lt = g.buttons[6] ? g.buttons[6].value : 0;
  let sx = lx, sy = ly; if (driving) { sy = rt > .08 || lt > .08 ? -(rt - lt) : 0; if (Math.abs(sy) < .15 && Math.abs(ly) > .5) sy = ly; stick.brake = B[2]; }
  if (Math.hypot(sx, sy) > .12) { stick.x = sx; stick.y = sy; pad.owns = true; } else if (pad.owns) { stick.x = stick.y = 0; if (!driving) stick.brake = false; pad.owns = false; }
  if (down(0)) interact(); if (!driving && down(2)) talkNearest(); if (down(13)) toggleMask(); if (down(12) && !driving) cycleGun(); if (GN.drawn() && !driving) { const f = B[5] || rt > .5; if (f) { fireHeld = true; pad.fire = true; } else if (pad.fire) { fireHeld = false; pad.fire = false; } } else if (down(5)) punch(); if (down(9)) togglePhone(); if (down(8)) toggleBigMap(); if (down(4)) toggleSheet();
  if (down(3) && !driving && player.y <= 0.01) { player.vy = 4.2; Sim.addXp('Movement', .2); }
  pad.prev = B; }
addEventListener('gamepadconnected', () => { pad.t = performance.now(); document.body.classList.add('pad'); notify('Controller connected. A use · X talk · Y jump · RB punch/fire · D-pad up gun · Menu phone · View map.'); });

let drag = null;
cv.addEventListener('pointerdown', e => { if (drag && e.pointerType === 'touch') return; drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => { if (!drag || (e.pointerType === 'touch' && e.pointerId !== drag.id)) return; yaw -= (e.clientX - drag.x) * .005; pitch = Math.max(-.2, Math.min(1.25, pitch + (e.clientY - drag.y) * .004)); drag.x = e.clientX; drag.y = e.clientY; });
cv.addEventListener('pointerup', e => { if (drag && drag.id === e.pointerId) drag = null; }); cv.addEventListener('pointercancel', () => drag = null);
cv.addEventListener('wheel', e => { dist = Math.max(2.5, Math.min(interior ? 26 : 40, dist * (1 + Math.sign(e.deltaY) * .1))); }, { passive: true });
document.querySelectorAll('#speed button').forEach(b => b.onclick = () => setSpeed(+b.dataset.s));
function setSpeed(s) { speed = s; document.querySelectorAll('#speed button').forEach(b => b.classList.toggle('on', +b.dataset.s === s));
  if (s === 0 && !userTok) userTok = Pause.hold('user'); else if (s !== 0 && userTok) { Pause.release(userTok); userTok = 0; } } // speed 0 is a pause hold like any other
// ---------- Simulation kernel (Phase 4.1B, DEC-006: VITA-BUG-0097, 0098, 0102, 0120, 0123) ----------
// Pause is a set of named holds. The world is frozen while ANY hold is held (or the game is not in play): the clock, the far
// tier (life.js), the street (people, traffic, police, signals), the player, guns and every simulation timer. Reasons:
// 'menu' (pause menu and what it opens), 'minigame', 'skip', 'user' (speed 0), 'test' (a test driving worldStep itself).
// Closing a panel never releases a hold; only its owner does (resume() for the menu).
const Pause = (() => { const holds = new Map(); let seq = 0;
  return { hold(reason) { const tok = ++seq; holds.set(tok, reason); return tok; },
    release(tok) { return holds.delete(tok); }, // idempotent: releasing twice (or a stale token) does nothing
    has(reason) { for (const r of holds.values()) if (r === reason) return true; return false; },
    frozen(ignore = null) { if (mode !== 'play') return true; for (const r of holds.values()) if (r !== ignore) return true; return false; },
    reasons() { return [...holds.values()]; } }; })();
let userTok = 0, menuTok = 0;
const holdMenu = () => { if (!menuTok) menuTok = Pause.hold('menu'); };
function resume() { if (menuTok) { Pause.release(menuTok); menuTok = 0; } closePanel(); }
// what the player's "close" (Esc, the touch close button, pad B) does: on the pause menu it resumes; elsewhere it closes everything
let pauseSeq = -1; // panelSeq of the pause menu while it is the visible panel
function dismissAll() { const onPause = menuTok && pauseSeq === panelSeq && !$('panel').classList.contains('hide') && $('phone').classList.contains('hide') && $('bigmap').classList.contains('hide') && $('sheet').classList.contains('hide');
  if (onPause) { Pause.release(menuTok); menuTok = 0; } closeAll(); } // review F1: from a sub-panel or the phone, closing returns to the pause menu (closePanel reopens it)
// Simulation time for short effects (a punch landing, a mask going on, a fleeing bystander): later(seconds, fn) runs fn after
// that much UNFROZEN street time (real seconds at every speed), so it waits through pause, minigames and skips.
// Visual-only timers (toast fades, the hurt flash) stay on setTimeout. Not saved (as the setTimeouts they replace were not).
let simNow = 0; const timers = [];
function later(sec, fn) { timers.push({ at: simNow + sec, fn }); }
const simWait = sec => new Promise(r => later(sec, r));
function runTimers() { if (!timers.length) return; const due = []; for (let i = timers.length - 1; i >= 0; i--) if (timers[i].at <= simNow + 1e-9) due.push(timers.splice(i, 1)[0]);
  due.sort((a, b) => a.at - b.at); for (const q of due) { try { q.fn(); } catch (e) { reportErr(e); } } }
// Christian's decision (December 10, 2026, DEC-006 (a)): the clock and the far tier drop to ×1 while something needs the
// player's attention. The chosen speed is kept and comes back on its own once the reason has been clear for 3 real seconds.
// Holds (minigame, pause menu) freeze; they are not caps. Reads existing state only; see capReason for the variables.
let capLatch = null, capClearAt = 0, lastMeleeAt = -1e9, capInj = null, lastHurtAt = -1e9;
const POLICE_BUSY = new Set(['enroute', 'onscene', 'securing']), EMS_BUSY = new Set(['enroute', 'onscene', 'treating']);
function capReason() { if (!S || !player) return null;
  if (capInj != null && S.injury > capInj + 1e-9) lastHurtAt = simNow; capInj = S.injury;
  // 1 combat: fired, shot at, hurt in the last 10 s; a fistfight, a square-up, a shove, being knocked down
  // inside a non-seamless interior the street (chase, confronts, street shooters) is not stepped and not perceived (review F2)
  const street = !interior || interior.seamless;
  if (simNow - lastFireAt < 10 || (street && shooters.length) || simNow - lastHurtAt < 10 || simNow - lastMeleeAt < 10 || player.pose === 'fight' || (street && confronts.length)) return 'combat';
  // 2 police pursuit: a chase, a stop, or police the player can perceive responding to them (review F3: never units across the city)
  if (street && chase) return 'chase'; if (stopTok) return 'police stop';
  if (player.ko) return 'emergency'; // 5: the player is down (there is no separate bleeding state for the player)
  const wp = worldPos(); for (const u of LF.units()) { if (u.inc == null) continue; const busy = u.kind === 'police' ? POLICE_BUSY.has(u.state) : u.kind === 'ems' ? EMS_BUSY.has(u.state) : false; if (!busy) continue;
    const I = LF.incById(u.inc); if (!I || !I.open) continue;
    // drawn (in the rendered bubble), near the player and here for the player; drawn units step at ×1, so the scene's clocks stay in step
    if (u.kind === 'police' && u.drawn && street && Math.hypot(u.x - wp.x, u.z - wp.z) < 150 && (I.perp === 'player' || I.warrant)) return 'police';
    // 5 emergency on screen involving the player: responders drawn near the player at a scene the player is part of
    if (u.kind === 'ems' && u.drawn && I.perp === 'player') return 'emergency'; }
  // 3 driving, or riding in a car
  if (driving || (ride && ride.st === 'riding')) return 'driving';
  // 4 an encounter waiting on the player's choice (police stop, knock, traffic stop, conversation)
  if (encSeq === panelSeq && encKind && !$('panel').classList.contains('hide')) return encKind;
  return null; }
function speedCap() { const r = mode === 'play' ? capReason() : null; if (r) { capLatch = r; capClearAt = simNow + 3; } else if (capLatch && simNow >= capClearAt) capLatch = null;
  return capLatch ? { cap: 1, reason: capLatch } : null; }
let capNow = null; // the cap the last simStep used (the HUD shows it)
const simCalls = { frame: 0, test: 0, frozen: 0 };
// what the street is centred on, its density: the frame and worldStep both build it here
function simView() { const seamIn = !!(interior && interior.seamless && seam);
  const focus = seamIn ? (() => { const w = toWorld(player.x, player.z); return seamFocus.set(w.x, .09, w.z); })() : driving ? driving.mesh.position : ride && ride.st === 'riding' ? ride.g.position : player.g.position;
  const [r, c] = M.toCell(focus.x, focus.z), zk = M.zoneAt(r, c);
  const dens = Math.min(1.4, .4 + (M.ZONES[zk]?.wealth ?? .3) * .6 + ('DMANQ'.includes(zk) ? .4 : 0)) * ('XFP'.includes(zk) ? .15 : 1);
  return { seamIn, focus, r, c, dens, street: !interior || seamIn }; }
// ONE simulation step, run by the frame and by worldStep (tests). dt is real seconds (≤ .066). Order: clock → far tier →
// the player and their own effects → drawn responders → street tier (outside or in a seamless interior) → rules (every
// interior). Frozen → nothing at all. Returns the view (null when frozen).
const STREET_SUB = 1 / 30;
function simStep(dt, caller = 'frame') { if (Pause.frozen(caller === 'test' ? 'test' : null)) { simCalls.frozen++; return null; } simCalls[caller]++;
  capNow = speedCap(); const k = capNow ? Math.min(speed, capNow.cap) : speed; // game-time scale for the clock and the far tier
  advance(dt * k / 6, { outside: !interior, moving: player.spd > .5 || !!driving });
  try { LF.update(dt * k); } catch (e) { reportErr(e); }
  if (!(ride && ride.st === 'riding')) updatePlayer(dt); try { rideFrame(dt); } catch (e) { reportErr(e); } try { gunFrame(dt); } catch (e) { reportErr(e); } tickFx(dt);
  simNow += dt; runTimers();
  const view = simView();
  try { unitFrame(dt); } catch (e) { reportErr(e); } // drawn police/EMS move at street speed (not ×speed); inside a non-seamless interior it hands them back to the far tier
  if (view.street) streetTier(dt, view);
  // rules: in every interior, every step
  checkArrest(dt); staleStop(); checkAlarm(); try { lifeLook(dt * k); } catch (e) { reportErr(e); } try { updateCastings(dt); } catch (e) { console.warn(e); }
  if (S.stats.Condition <= .2 && !mgActive) collapse();
  return view; }
function streetTier(dt, view) { const focus = view.focus;
  if (dt > 0) SG.update(dt, focus.x, focus.z);
  // a district you walk into: someone with a grudge there may be about (never pops in on screen)
  const dn = M.districtName(view.r, view.c); if (dn !== lastDistrict) { lastDistrict = dn; const z = M.zoneAt(view.r, view.c); showWhere(dn, (Object.values(M.ZONES).find(q => q.name === dn) || M.ZONES[z])?.blurb || ''); if (player && !interior) { const hs = N.onEnterDistrict(dn); const h = hs[(Math.random() * hs.length) | 0]; if (h && Math.random() < .45) for (let k = 0; k < 8; k++) { const a = Math.random() * 6.28, x = player.x + Math.sin(a) * 70, z = player.z + Math.cos(a) * 70; if (!inView(x, z)) { walkers.addAt(h, x, z); break; } } /* never pops in on screen */ } }
  const n = dt > .05 ? Math.ceil(dt / STREET_SUB - 1e-6) : 1, h = dt / n /* review F6: a 30 fps frame (≈.033 s) is one step; only long frames (slow devices, software GL) are split */, hr = Sim.hourOf(), day = Sim.dayIndex();
  for (let i = 0; i < n; i++) {
    { const cars = traffic.list.filter(c => c.x != null); if (driving) cars.push({ x: driving.mesh.position.x, z: driving.mesh.position.z, cur: Math.abs(driving.v) }); walkers.update(h, focus.x, focus.z, hr, day, view.dens, cars, copWant(), inView); }
    { const ob = m => ({ x: m.position.x, z: m.position.z, r: 1.05, rot: m.rotation.y, w: m.userData.wid / 2, l: m.userData.len / 2 }); const obs = [{ x: focus.x, z: focus.z, r: .45 }]; if (driving) obs.push(ob(driving.mesh)); if (carMesh && (!driving || driving.mesh !== carMesh)) obs.push(ob(carMesh)); if (hotMesh && (!driving || driving.mesh !== hotMesh)) obs.push(ob(hotMesh));
      for (const w of walkers.list) obs.push({ x: w.g.position.x, z: w.g.position.z, r: w.ko ? .9 : .45 }); for (const m of parkedMeshes.values()) if (Math.abs(m.position.x - focus.x) + Math.abs(m.position.z - focus.z) < 260) obs.push(ob(m));
      traffic.update(h, focus.x, focus.z, view.dens * (hr > 6 && hr < 22 ? 1 : .4), obs, inView); }
    updatePolice(h); }
  updateGrudges(dt); checkRedLight(dt); updateGig(); }

// ---------- Notifications & panels ----------
function notify(text, kind = '') { A.sfx(kind === 'bad' ? 'bad' : 'notify'); const t = document.createElement('div'); t.className = 'toast card ' + kind; t.textContent = text; $('toasts').prepend(t); setTimeout(() => t.remove(), 6500); while ($('toasts').children.length > 5) $('toasts').lastChild.remove(); }
Sim.hooks.notify = notify;
Sim.hooks.feed = p => { S.feed.unshift({ ...p, t: S.t }); S.feed.length = Math.min(S.feed.length, 80); };
Sim.hooks.say = (c, line) => notify(line, 'say');
Sim.hooks.text = (k, msg) => { notify(`📱 ${k.name.split(' ')[0]}: ${msg}`, 'say'); N.mail(k.name, 'Text message', msg); };
Sim.hooks.audience = () => interior ? interior.people.length : walkers.list.filter(w => !w.ko && Math.hypot(w.g.position.x - player.x, w.g.position.z - player.z) < 8).length;
Sim.hooks.event = (kind, d) => {
  if (kind === 'caseOpened') { let n = 0; for (const cs of S.cases) if (!cs.closed && cs.named !== false && cs.ev > 0) { Sim.addEvidence(cs, 2, 'case officer assigned'); n++; } if (n) N.mail('Sterling PD', 'Request for interview', `Detectives would like to speak with you regarding an open matter.\n— Case officer ${d.c.name.split(' ').map(s => s[0]).join('.')}.`); }
  if (kind === 'complaint') { const cs = { id: S.cases.length + 1, kind: `Complaint filed by ${d.c.name} (${d.why})`, sev: 1, day: Sim.dayIndex(), where: 'a formal complaint', district: M.lots[d.c.home].district, closed: false, named: true }; Sim.addEvidence(cs, 6.5, 'formal complaint');
    S.cases.push(cs); notify(`A letter from Sterling County: ${d.c.name} has filed a formal complaint about ${d.why}.`, 'warn'); }
  if (kind === 'promo') panel('Promotion', `You're now ${d.title}.`, [{ label: 'Good', fn: closePanel }], `<p>Reliable shifts got noticed. New wage: <b>${Sim.fmtMoney(d.wage)}/hr</b>.</p>`);
  if (kind === 'eviction' && d.stage === 'filed') panel('Eviction filed', 'Sterling County Courthouse', [{ label: 'Understood', fn: closePanel }], `<p>Your landlord filed for eviction. You have 15 days to pay what you owe before you're locked out. Friends with trust might take you in; Harbor Light Shelter in Morrow is open 24 hours.</p>`);
  if (kind === 'eviction' && d.stage === 'out') panel('Locked out', 'The process ran its course.', [{ label: 'Figure something out', fn: closePanel }], `<p>The locks are changed. You're out. Call people you trust (Contacts → ask to crash), or head to Harbor Light Shelter. Sterling winters are dangerous at the wrong address.</p>`);
  if (kind === 'proposal') { const c = d.c; const home = c.home === S.home && S.home >= 0; panel('They said yes', `${c.name} · engaged`, [...(!home && S.home >= 0 ? [{ label: 'Ask them to move in now', fn: () => { Sim.moveIn(c, false); notify(`${c.name} moved in with you.`, 'gold'); closePanel(); } }] : []), { label: 'Wonderful', fn: closePanel }],
    `<p>You're engaged. When you're ready, talk to ${esc(c.name.split(' ')[0])} about the wedding — a courthouse licence is $150, from tomorrow.${home ? '' : ' You can move in together before or after.'}</p>`); }
};
let panelSeq = 0, encSeq = -1, encKind = null; // which panel is an encounter waiting on the player (police stop, knock, traffic stop, conversation)
const encounterNext = kind => { encKind = kind; encSeq = panelSeq + 1; }; // marks the panel about to open
function panel(title, sub, opts, html = '') { panelSeq++; const p = $('panel'); p.innerHTML = `<h3>${esc(title)}</h3>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}${html}<div class="opts">${opts.map((o, i) => `<button data-i="${i}" ${o.disabled ? 'disabled' : ''}>${esc(o.label)}${o.right ? `<span>${esc(o.right)}</span>` : ''}</button>`).join('')}</div>`;
  p.classList.remove('hide'); p.querySelectorAll('.opts button').forEach(b => b.onclick = () => opts[+b.dataset.i].fn()); }
// Closing a panel never touches pause (VITA-BUG-0102). While the pause menu holds the world, a panel opened from it that closes
// returns to the pause menu (nothing is left frozen behind a hidden menu); Resume (resume()) is what lets time run again.
function closePanel() { $('panel').classList.add('hide'); $('panel').style.zIndex = ''; if (menuTok && mode === 'play' && !mgActive) pauseMenu(); }
function closeAll() { closePanel(); $('phone').classList.add('hide'); $('sheet').classList.add('hide'); $('bigmap').classList.add('hide'); }
// ---------- Pause menu and saves (Phase 4: VITA-BUG-0076, 0077) ----------
// The pause menu stops the simulation (time, people, traffic, gunfire, the player); every save action goes through saves.js.
let leaving = false;
const ago = ms => { if (!ms) return 'unknown time'; const s = Math.round((Date.now() - ms) / 1000); return s < 60 ? s + ' s ago' : s < 3600 ? Math.round(s / 60) + ' min ago' : new Date(ms).toLocaleString(); };
const gameWhen = t => { const d = Sim.dateOf(t); return `${d.wname.slice(0, 3)} ${d.mname.slice(0, 3)} ${d.dom}, ${Sim.clockText(t)}`; };
function saveStatusHtml() { const m = SV.getMeta(), st = SV.storage(), stale = SV.sessionInfo().stale, err = Sim.lastSaveError || (m.lastErr && (!m.lastErr.sid || m.lastErr.sid === SV.sessionInfo().sid) && (!m.lastOk || m.lastErr.at > m.lastOk) ? m.lastErr.why : null);
  const backups = SV.list(Sim.checkSave).filter(x => x.ok && x.kind !== 'main').length;
  const status = stale ? 'Not saving: this life was saved in another window' + (stale.savedAt ? ' at ' + new Date(stale.savedAt).toLocaleTimeString() : '') + ', so this window is out of date' : !st.ok ? 'Not saving: ' + st.why : err ? 'Last save failed: ' + err : 'Saving normally in this browser';
  return `<dl class="sv"><dt>Character</dt><dd>${esc(S.name)}</dd><dt>In game</dt><dd>${esc(gameWhen(S.t))}</dd>
    <dt>Last save</dt><dd>${m.lastOk ? esc(ago(m.lastOk)) + ' (saves every 30 s and when you leave)' : 'not saved yet'}</dd>
    <dt>Status</dt><dd class="${stale || err || !st.ok ? 'bad' : 'ok'}">${esc(status)}</dd>
    <dt>Backups</dt><dd>${backups} kept (slots, automatic backups, earlier lives)</dd></dl>
    <p class="sub" style="font-size:12px">Saves live in the storage of this browser or app only. To keep a copy elsewhere, use Export.</p>`; }
function pauseMenu() { if (mode !== 'play' || mgActive) return; holdMenu(); $('phone').classList.add('hide'); $('sheet').classList.add('hide'); $('bigmap').classList.add('hide');
  panel('Paused', 'Time is stopped.', [
    { label: 'Resume', fn: resume },
    { label: 'Save game', fn: () => { notePos(); if (Sim.save()) { notify('Saved.'); pauseMenu(); } else saveFailed(pauseMenu); } },
    { label: 'Save to a slot', fn: slotMenu },
    { label: 'Load game', fn: () => loadMenu() },
    { label: 'Export or import a save', fn: () => exportMenu() },
    { label: 'Settings', fn: () => { resume(); if ($('phone').classList.contains('hide')) togglePhone(); openApp('Settings'); } },
    { label: 'Controls', fn: () => showHelp('controls') },
    { label: 'Diagnostics', right: 'for testing', fn: () => diagMenu('save') },
    { label: 'Return to title', fn: () => leave(false) },
    { label: 'Save and exit', fn: () => leave(true) }], saveStatusHtml()); pauseSeq = panelSeq; }
const back = () => mode === 'play' ? pauseMenu() : closePanel();
// Developer diagnostics (Phase 4): what the game believes about persistence, the people on the street, the business you are
// in or next to, and your household. Read-only; opened from the pause menu (time stays stopped).
function diagMenu(tab) { const row = (k, v) => `<dt>${esc(k)}</dt><dd>${esc(String(v))}</dd>`; let html = '';
  if (tab === 'save') { const m = SV.getMeta(), st = SV.storage(), L = SV.list(Sim.checkSave).filter(x => !x.empty), ses = SV.sessionInfo(), raw = SV.read(SV.MAIN) || '', sr = Sim.lastSaveResult, lr = Sim.lastLoadResult;
    const head = (() => { try { const d = JSON.parse(raw); return 'schema ' + (d.schema || 2) + ', revision ' + (d.rev || 0) + ', ' + (d.gangs || []).length + ' affiliations'; } catch (e) { return 'not readable'; } })();
    const grp = g => L.filter(x => x.group === g).map(x => x.label + (x.ok ? '' : ' (' + (x.code || '?') + ')')).join(', ') || 'none';
    html = `<dl class="sv">${row('Storage', st.ok ? 'available' : st.code + ': ' + st.why)}${row('Main save', raw ? `${(raw.length / 1024).toFixed(0)} KB, ${head}` : 'none')}
      ${row('This window', 'based on revision ' + ses.base + (ses.stale ? ' · out of date (another window saved revision ' + ses.stale.rev + ')' : '') + (ses.trial ? ' · import being tried' : ''))}
      ${(w => row('Single writer', (w.mode === 'locks' ? 'Web Locks' : w.mode === 'lease' ? 'degraded (lease)' : w.mode) + ' · this window: ' + (w.role === 'writer' ? 'writer, epoch ' + (w.ep ?? 'none') + (w.journal ? ', journal on (forced takeover)' : '') : w.role + (w.lost ? ' (' + w.lost + ')' : '')) + (w.why ? ' · ' + w.why : '')))(ses.writer)}${m.fenced ? row('Late write kept', 'revision ' + m.fenced.rev + ' from epoch ' + m.fenced.ep + ' → ' + (m.fenced.kept || '?')) : ''}
      ${row('Last save (this session)', sr ? (sr.ok ? 'ok, revision ' + sr.rev : sr.code + ': ' + sr.why) : 'none yet')}${row('Last load (this session)', lr ? lr.code + (lr.why ? ': ' + lr.why : '') : 'none')}
      ${row('Last good save', m.lastOk ? new Date(m.lastOk).toLocaleString() : 'never')}${row('Last error', m.lastErr ? (m.lastErr.code ? m.lastErr.code + ': ' : '') + m.lastErr.why + ' (' + new Date(m.lastErr.at).toLocaleTimeString() + ')' : 'none')}
      ${row('This life', grp(0))}${row('Slots', grp(1))}${row('Earlier lives', new Set(L.filter(x => x.kind === 'archive' && !x.kept).map(x => x.life)).size + ' of ' + SV.ARCH_MAX)}${(u => row('Storage used', Math.round(u.used / 1000) + ' of about ' + Math.round(u.budget / 1000) + ' thousand characters (' + Math.round(u.share * 100) + '%)'))(SV.usage())}${row('Recovery', grp(3))}
      ${m.evicted ? row('Removed to make room', m.evicted.keys.join(', ') + ' (' + new Date(m.evicted.at).toLocaleString() + ')') : ''}${row('Saves in storage', (L.reduce((s, x) => s + (x.bytes || 0), 0) / 1024).toFixed(0) + ' KB')}
      <dt>Browser storage</dt><dd id="svEst">checking…</dd>${row('Migrations recorded', (S.migrated || []).map(x => x.v).join(', ') || 'none')}</dl>`;
    setTimeout(() => { const el = document.getElementById('svEst'), ns = navigator.storage; if (!el) return; if (!ns || !ns.estimate) { el.textContent = 'not reported by this browser'; return; }
      Promise.all([ns.estimate().catch(() => null), ns.persisted ? ns.persisted().catch(() => null) : null]).then(([e, p]) => { el.textContent = (e ? `${(e.usage / 1048576).toFixed(1)} MB used of ${(e.quota / 1048576).toFixed(0)} MB (whole site)` : 'size not reported') + ' · ' + (p == null ? 'persistence not reported' : p ? 'persistent (the browser keeps it)' : 'not persistent (the browser may clear it when space runs low)') + (m.persistAsked ? '' : ' · not yet requested'); }); }, 0); }
  if (tab === 'npc') { const ws = walkers.list.filter(w => !w.cop); const withDest = ws.filter(w => w.dest).length; const near = walkers.list.slice().sort((a, b) => Math.hypot(a.px - player.x, a.pz - player.z) - Math.hypot(b.px - player.x, b.pz - player.z)).slice(0, 8);
    html = `<dl class="sv">${row('On the street', `${walkers.list.length} (${walkers.list.length - ws.length} officers)`)}${row('Going somewhere', `${withDest} of ${ws.length}`)}${row('Pushed apart last frame', walkers.lastSep ?? 0)}${row('Cars', traffic.list.length)}</dl>` +
      `<p class="sub">Nearest people</p><dl class="sv">${near.map(w => row(w.cit.name, `${w.cit.job} · ${P.citizenState(w.cit, Sim.hourOf(), Sim.dayIndex())}${w.dest ? ' → ' + (w.dest.name || w.dest.type) : ''}${w.ctl ? ' · steered' : ''}${w.cop ? ' · on patrol' : ''}${w.ko ? ' · down' : ''} · ${Math.round(Math.hypot(w.px - player.x, w.pz - player.z))} m`)).join('')}</dl>`; }
  if (tab === 'biz') { const L = interior ? interior.lot : P.doorsNear(player.x, player.z, 60).filter(q => q.kind === 'biz').sort((a, b) => Math.hypot(a.door.x - player.x, a.door.z - player.z) - Math.hypot(b.door.x - player.x, b.door.z - player.z))[0];
    if (!L) html = '<p class="sub">No business here or nearby.</p>'; else { const roster = citizens.filter(c => c.work === L.id); const h = Sim.hourOf(), d = Sim.dayIndex();
      html = `<dl class="sv">${row('Place', `${L.name} (${L.type})`)}${row('Open now', M.openNow(L, h) ? 'yes' : 'no')}${row('Owner', L.owner != null ? citizens[L.owner].name : 'none')}${row('On the books', roster.length)}</dl><dl class="sv">${roster.slice(0, 10).map(c => row(c.name, `${c.job} · shift ${c.shift}:00 · ${P.citizenState(c, h, d)}${c.hiredAt === L.id ? ' · hired in play' : ''}`)).join('')}</dl>${interior ? `<p class="sub">In the room: ${interior.people.map(q => esc(q.cit.name) + (q.role ? ' (' + q.role + ')' : '')).join(', ') || 'nobody'}</p>` : ''}`; } }
  if (tab === 'home') html = `<dl class="sv">${row('Household record', S.house ? `${S.house.members.length} member(s), home lot ${S.house.lot}, origin ${S.house.origin}` : 'none')}${(S.kin || []).map(k => row(citizens[k.id].name, `${k.rel}, ${citizens[k.id].age} · ${citizens[k.id].home === S.home ? 'lives with you' : 'lives elsewhere'} · their record: ${citizens[k.id].partner === Sim.PLAYER ? 'partner → you' : (citizens[k.id].kin || []).filter(q => q.id === Sim.PLAYER).map(q => q.rel + ' → you').join(', ') || 'no link'}`)).join('')}${row('Partner', S.partner >= 0 ? citizens[S.partner].name + ' · ' + citizens[S.partner].status : 'none')}${row('Courses', S.edu ? Object.entries(S.edu.courses).map(([k, c]) => `${k} ${c.n}/6`).join(', ') + (S.edu.certs.length ? ' · certified: ' + S.edu.certs.join(', ') : '') : 'none')}</dl>`;
  panel('Diagnostics', { save: 'Persistence', npc: 'People on the street', biz: 'Business staffing', home: 'Household & progress' }[tab], [['save', 'Persistence'], ['npc', 'People'], ['biz', 'Business'], ['home', 'Household']].filter(([k]) => k !== tab).map(([k, l]) => ({ label: l, fn: () => diagMenu(k) })).concat([{ label: 'Back', fn: pauseMenu }]), html); holdMenu(); }
// on the title screen a panel has to sit above the title card
function over() { if (mode !== 'play') $('panel').style.zIndex = 60; }
// a message the player sees: a toast while playing, a panel on the title screen (where toasts are hidden)
function tell(msg, after) { if (mode === 'play') return notify(msg, 'warn'); panel('VITA', msg, [{ label: 'OK', fn: after || closePanel }]); over(); }
function saveFailed(then) { if (SV.isStale()) return stalePanel(); if (SV.isReadOnly()) return readOnlyPanel(SV.writerInfo().lost); notify('Couldn\'t save: ' + Sim.lastSaveError, 'warn'); if (then) then(); }
// Every way out of a running game (Return to title, Save and exit, Settings → Save & quit, Load game, Import) goes through
// guardedExit: it saves first; if that fails it says why and offers Stay / Export this game (from memory) / Leave without
// saving, naming what is lost. It never reloads after a failed save unless the player chose to. A window that is out of date
// (another window saved this life later) gets its own choice. proceed(saved) runs only after a good save or that choice.
function guardedExit(kind, proceed) { if (mode !== 'play' || !S) return proceed(false); notePos(); if (Sim.save()) return proceed(true);
  $('phone').classList.add('hide'); if (SV.isStale()) return stalePanel(); if (SV.isReadOnly()) return readOnlyPanel(SV.writerInfo().lost);
  const m = SV.getMeta(), r = Sim.lastSaveResult || {}; holdMenu();
  panel('Couldn\'t save', 'The game couldn\'t save just now: ' + (r.why || Sim.lastSaveError) + '.', [
    { label: 'Stay', fn: pauseMenu }, { label: 'Export this game first', fn: () => exportMenu() },
    { label: m.lastOk ? 'Leave without saving' : 'Leave without saving (nothing of this game is saved)', right: m.lastOk ? 'loses what happened since ' + ago(m.lastOk) : '', fn: () => proceed(false) }],
    `<p class="sub">${m.lastOk ? 'The last good save in this browser is from ' + esc(ago(m.lastOk)) + '; it is still there.' : ''} ${{ load: 'Loading another save now', import: 'Importing now', exit: 'Exiting now', title: 'Returning to the title now' }[kind] || 'Leaving now'} without saving loses everything since then. Export keeps this game as a code or a file.</p>`); }
function leave(saveFirst) { guardedExit(saveFirst ? 'exit' : 'title', saved => { const m = SV.getMeta();
  try { sessionStorage.setItem('vita_exit_note', !saved ? 'Left without saving.' + (m.lastOk ? ' The last good save is from ' + new Date(m.lastOk).toLocaleString() + '.' : '') : saveFirst ? 'Saved ' + S.name + ' at ' + gameWhen(S.t) + '. You can close this page.' : 'Saved. Back at the title.'); } catch (e) {}
  leaving = true; location.reload(); }); }
// Another window saved this life after this one loaded it: this window no longer saves (saves.js refuses), and says so.
let staleShown = false;
function showStale() { if (staleShown || mode !== 'play') return; staleShown = true; if (SV.isReadOnly() && !SV.isStale()) return readOnlyPanel(SV.writerInfo().lost); if (mgActive) return notify('This life was saved in another window, so this window is out of date and no longer saves. Pause for your options.', 'warn'); stalePanel(); }
// ---------- One writer per browser (R1, VITA-BUG-0138) ----------
let writerP = null;
// the title's actions that write (Continue, New life, Load game, the import trial) run only in the window that saves
function asWriter(fn) { Promise.resolve(writerP).then(() => SV.claim()).then(r => r && r.ok ? fn() : ownedElsewhere(fn), e => { console.warn(e); fn(); }); }
function ownedElsewhere(fn) { panel('VITA is open in another window', 'Another window or tab of VITA is the one that saves in this browser. This window only reads, so two windows never overwrite each other\'s progress.', [
  { label: 'Play here instead', right: 'the other window saves, then stops', fn: () => writerTakeover(fn) }, { label: 'Cancel', fn: closePanel }]); over(); }
function writerTakeover(fn) { panel('Asking the other window…', 'It saves its game first, then hands over. This takes a few seconds at most.', []); over();
  SV.requestTakeover().then(r => { if (r.ok) { closePanel(); return fn(); }
    const when = r.lastOk ? 'The last save in this browser is from ' + ago(r.lastOk) + '.' : 'There is no record of a save in this browser.';
    panel(r.code === 'unsaved' ? 'The other window couldn\'t save' : 'The other window didn\'t answer', (r.code === 'unsaved' ? 'It could not save its game (' + r.why + '), so it keeps playing it for now. ' : 'It may be closed, frozen or asleep in the background. ') + 'If you take over anyway, anything that window has not saved is lost. ' + when + ' That window stops saving and offers to export its game.', [
      { label: 'Take over anyway', fn: () => SV.claim({ steal: true }).then(c => { closePanel(); if (c.ok) return fn(); tell('Couldn\'t take over: ' + c.why + '.'); }) },
      { label: 'Cancel', fn: closePanel }]); over(); }); }
// another window asked to take over: save first; only a good save lets it go (saves.js then yields and tells the other window)
function ownerAsked() { if (mode !== 'play' || !S) return importGate ? { ok: false, why: 'an imported save is still being tried here' } : { ok: true };
  if (SV.isStale()) return { ok: false, why: 'this window is out of date and cannot save' }; if (importGate || SV.sessionInfo().trial) return { ok: false, why: 'an imported save is still being tried here' };
  notePos(); let ok = false; try { ok = Sim.save(); } catch (e) {} return ok ? { ok: true } : { ok: false, why: Sim.lastSaveError || 'saving failed' }; }
function writerLost(reason) { if (mode === 'play' && S) return readOnlyPanel(reason);
  if (mode === 'title') { closePanel(); panel('VITA continues in another window', 'Another window of VITA is now the one that saves. This window only reads; Continue here asks it to hand over.', [{ label: 'OK', fn: closePanel }]); over(); } }
function readOnlyPanel(reason) { staleShown = true; holdMenu(); $('phone').classList.add('hide');
  const msg = reason === 'handed-over' ? 'Another window took over, and this game was saved first. This window no longer saves.'
    : 'Another window took over without this window saving first. This window no longer saves: export this game now to keep what happened here since the last save' + (SV.getMeta().lastOk ? ' (' + ago(SV.getMeta().lastOk) + ')' : '') + '.';
  panel('This game continued in another window', msg, [{ label: 'Export this window\'s game', fn: () => exportMenu() }, { label: 'Reload (the window that saves keeps playing)', fn: () => { leaving = true; location.reload(); } },
    { label: 'Stay (nothing in this window is saved)', fn: resume }]); }
const reloadNewest = () => { try { sessionStorage.setItem('vita_auto', '1'); } catch (e) {} leaving = true; location.reload(); };
function stalePanel() { const st = SV.sessionInfo().stale || {}; holdMenu(); $('phone').classList.add('hide');
  panel('This window is out of date', `This life was saved in another window${st.savedAt ? ' at ' + new Date(st.savedAt).toLocaleTimeString() : ''}${st.name ? ' (' + st.name + ')' : ''} — this window is out of date, so it no longer saves.`, [
    { label: 'Load the newer save', fn: reloadNewest },
    { label: 'Keep this window\'s game as a separate earlier life', fn: keepStale },
    { label: 'Export this window\'s game', fn: () => exportMenu() },
    { label: 'Stay (nothing in this window is saved)', fn: resume }]); }
function keepStale() { let r; try { r = SV.archive(Sim.checkSave, Sim.serialize()); } catch (e) { r = { ok: false, why: String(e && e.message || e) }; }
  if (r.ok) return panel('Kept', 'This window\'s game is kept under Load game → Earlier lives.', [{ label: 'Load the newer save', fn: reloadNewest }, { label: 'Stay', fn: resume }]);
  if (r.code === 'archive-full' || r.code === 'keep-full') return archiveFull(keepStale, r.code);
  notify('Couldn\'t keep it: ' + r.why + '. Export it instead.', 'warn'); stalePanel(); }
function slotMenu() { const L = SV.list(Sim.checkSave).filter(x => x.kind === 'slot');
  panel('Save to a slot', 'A slot keeps a copy until you overwrite it. Automatic saves never touch slots.', L.map((x, i) => ({ label: x.label + (x.empty ? ' — empty' : x.ok ? ' — ' + x.name : ' — unreadable'), right: x.ok ? gameWhen(x.gameT) : '',
    fn: () => { const write = () => { notePos(); if (!Sim.save()) return saveFailed(slotMenu); const r = SV.toSlot(i + 1, Sim.checkSave); notify(r.ok ? 'Saved to ' + x.label + '.' : 'Couldn\'t save to the slot: ' + r.why, r.ok ? '' : 'warn'); slotMenu(); };
      if (x.empty) return write(); // overwriting a slot deletes what it held: the player confirms
      panel('Overwrite ' + x.label + '?', (x.ok ? `${x.name} (${gameWhen(x.gameT)})` : 'The unreadable save') + ' in this slot will be replaced by your current game. Export it first if you want to keep it.', [{ label: 'Overwrite', fn: write }, { label: 'Export it first', fn: () => exportMenu(SV.read(x.key), x.label) }, { label: 'Back', fn: slotMenu }]); } })).concat([{ label: 'Back', fn: back }])); }
// Load game: grouped (this life, slots, earlier lives, recovery); each row says whose life, when in the game, when saved.
// A save from a newer version is listed but can't be loaded; damaged copies can be exported; slots, earlier lives, older
// backups and recovery copies can be deleted, after a confirmation.
const LOAD_GROUPS = ['This life', 'Slots', 'Earlier lives', 'Recovery'];
const rowText = x => x.ok ? `${x.label}: ${x.name}` : x.code === 'newer-schema' ? `${x.label}: ${x.name || 'a save'} (newer version of VITA)` : `${x.label}: can't be read`;
const rowRight = x => x.ok ? `${x.gameT != null ? gameWhen(x.gameT) + ' · ' : ''}${x.savedAt ? 'saved ' + ago(x.savedAt) : 'older save'}${x.schema < 3 ? ' · older format' : ''}` : x.code === 'newer-schema' ? 'this version can\'t load it' : 'tap to export it';
function loadMenu() { const L = SV.list(Sim.checkSave).filter(x => !x.empty); const u = SV.usage(); let html = `<p class="sub" style="margin:4px 0">Storage used in this browser: about ${Math.round(u.used / 1000)}k of ${Math.round(u.budget / 1000)}k characters (${Math.round(u.share * 100)}%). Exported codes and files are kept outside the browser.</p>`;
  for (let g = 0; g < LOAD_GROUPS.length; g++) { const rows = L.filter(x => x.group === g); if (!rows.length) continue;
    html += `<p class="sub" style="margin:10px 0 4px">${LOAD_GROUPS[g]}${g === 2 ? ` (${new Set(rows.filter(x => x.kind === 'archive').map(x => x.life)).size} of ${SV.ARCH_MAX} lives)` : ''}</p>` + rows.map(x => { const i = L.indexOf(x);
      return `<div class="opts" style="grid-template-columns:1fr auto;margin-bottom:6px"><button data-r="${i}" ${x.ok || x.code !== 'newer-schema' ? '' : 'disabled'}>${esc(rowText(x))}<span>${esc(rowRight(x))}</span></button>${x.deletable ? `<button class="ghost" data-del="${i}" style="padding:4px 10px">Delete…</button>` : '<span></span>'}</div>`; }).join(''); }
  panel('Load game', L.length ? 'The current save is never lost by loading another: it is kept as an earlier life.' : 'There are no saves in this browser.', [{ label: 'Back', fn: back }],
    html + (L.some(x => x.ok && x.schema < 3) ? '<p class="sub" style="font-size:12px">“Older format” saves load normally; they are brought up to date when loaded (the original is kept as “Before update”).</p>' : '') + (L.some(x => x.code === 'newer-schema') ? '<p class="sub" style="font-size:12px">A save made by a newer version of VITA is kept unchanged; this version can\'t load it.</p>' : ''));
  over(); const p = $('panel'); p.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { const x = L[+b.dataset.r]; if (x.ok) chooseLoad(x); else exportMenu(SV.read(x.key), 'This damaged copy (for repair)'); });
  p.querySelectorAll('[data-del]').forEach(b => b.onclick = () => confirmDelete(L[+b.dataset.del], loadMenu)); }
function confirmDelete(x, after) { const what = x.ok || x.name ? `${x.label}: ${x.name}${x.gameT != null ? ' (' + gameWhen(x.gameT) + ')' : ''}` : x.label;
  panel('Delete ' + what + '?', 'This removes it from this browser for good. Export it first if you might want it back.', [
    { label: 'Export it first', fn: () => exportMenu(SV.read(x.key), what) },
    { label: 'Delete for good', fn: () => { const r = SV.remove(x.key); tell(r.ok ? 'Deleted.' : 'Couldn\'t delete it: ' + r.why + '.', after); if (mode === 'play') after(); } },
    { label: 'Cancel', fn: after }]); over(); }
// at the cap of earlier lives the player chooses what to export or delete; then the action that needed room runs again
function archiveFull(retry, code) { const kept = code === 'keep-full', all = SV.list(Sim.checkSave), L = all.filter(x => x.kind === 'archive' && !!x.kept === kept); // DEC-007: other lives, or this life's kept saves
  panel(kept ? 'Kept saves of this life are full' : 'Earlier lives are full', kept ? `This browser keeps up to ${SV.KEEP_MAX} earlier saves of the same life. Export or delete one you no longer need to make room. Nothing is deleted without your say.` : `This browser keeps up to ${SV.ARCH_MAX} earlier lives (other characters). Export or delete one you no longer need to make room. Nothing is deleted without your say.`,
    L.map(x => ({ label: rowText(x), right: rowRight(x), fn: () => panel(rowText(x), kept ? 'What should happen to this kept save?' : 'What should happen to this earlier life?', [{ label: 'Export it', fn: () => exportMenu(SV.read(x.key), rowText(x)) }, { label: 'Delete it…', fn: () => confirmDelete(x, () => archiveFull(retry, code)) }, { label: 'Back', fn: () => archiveFull(retry, code) }]) })).concat([
      { label: 'Try again', fn: retry }, { label: 'Cancel', fn: back }])); over(); }
// VITA-BUG-0137: the row the player picked is bound when the load is confirmed (saves.js select: its exact text and hash, and a verified copy
// under Recovery) before the pre-load save can rotate the backups; promote then commits exactly those bytes. A failure at any
// step leaves both the current save (and this game in memory, which Export still offers) and the chosen save in storage.
function chooseLoad(x, held) { if (mode !== 'play' && !held) return asWriter(() => chooseLoad(x, true));
  if (x.role === 'staged') { const go = () => { try { sessionStorage.setItem('vita_import_trial', JSON.stringify({ key: x.key, hash: x.hash })); } catch (e) { return tell('Couldn\'t load it: this browser blocks the session record the import needs. Nothing was changed.'); } leaving = true; location.reload(); };
    if (mode !== 'play') return go(); return panel('Load ' + x.name + '?', 'Your current game is saved first. The imported save is then started; only if it runs does it become your current save.', [{ label: 'Load', fn: () => guardedExit('load', go) }, { label: 'Back', fn: loadMenu }]); }
  // bound when the player confirms, before the pre-load save (a row older than the last autosave is refused as 'changed')
  const bind = () => { const sel = x.kind === 'main' ? { ok: true, key: x.key, hash: x.hash } : SV.select(x.key, Sim.checkSave, x.hash); if (sel.ok) return sel;
    if (sel.code === 'read-only') { if (mode === 'play') readOnlyPanel(SV.writerInfo().lost); else ownedElsewhere(() => chooseLoad(x, true)); return null; }
    tell('Couldn\'t load: ' + sel.why + (sel.code === 'changed' ? '. Open Load game again to see what is stored now.' : '. Nothing was changed.'), loadMenu); return null; };
  const go = sel => { const r = x.kind === 'main' ? { ok: true } : SV.promote(sel, Sim.checkSave);
    if (!r.ok) { if (r.code === 'archive-full' || r.code === 'keep-full') return archiveFull(() => go(sel), r.code); if (r.code === 'conflict') return stalePanel(); if (r.code === 'read-only') return readOnlyPanel(SV.writerInfo().lost);
      const kept = sel.copy && SV.read(sel.copy) != null ? ' The save you chose is kept under Load game' + (sel.copy !== x.key ? ' → Recovery' : '') + '.' : '';
      return tell('Couldn\'t load: ' + r.why + '. Your current save was not replaced.' + kept + (mode === 'play' ? ' The game you are playing is still running; Export keeps it.' : '')); }
    try { sessionStorage.setItem('vita_auto', '1'); } catch (e) {} leaving = true; location.reload(); };
  if (mode !== 'play') { const sel = bind(); return sel && go(sel); }
  panel('Load ' + x.name + '?', 'Your current game is saved first and kept, so you can come back to it from Load game.', [{ label: 'Load', fn: () => { const sel = bind(); if (sel) guardedExit('load', () => go(sel)); } }, { label: 'Back', fn: loadMenu }]); }
// Export: while playing, the game as it is in memory now (works when storage fails and is never stale); on the title, the
// stored current save; from Load game, the chosen copy. Import goes through saves.js importText (check and stage only).
function exportMenu(text, label) { let raw = text, what = label;
  if (raw == null) { if (mode === 'play' && S) { try { raw = Sim.serialize(); } catch (e) { raw = null; } what = 'This game, as it is now'; } else { raw = SV.read(SV.MAIN); what = 'The current save'; } }
  const code = SV.exportText(raw), nm = (() => { try { return JSON.parse(raw).S.name; } catch (e) { return mode === 'play' && S ? S.name : 'save'; } })();
  panel('Export or import', 'A save code is the whole save as text. Keep it anywhere (notes, email to yourself, a file) and paste it back here, in any browser, to continue.', [
    { label: 'Copy the save code', disabled: !code, fn: () => { const t = $('svCode'); t.select(); try { navigator.clipboard.writeText(code).then(() => notify('Save code copied.'), () => notify('Copy was blocked: select the text and copy it by hand.', 'warn')); } catch (e) { notify('Copy was blocked: select the text and copy it by hand.', 'warn'); } } },
    { label: 'Save to a file', disabled: !code, fn: () => saveFile(code, nm) },
    { label: 'Load the pasted code', fn: () => doImport($('svIn').value) },
    { label: 'Load from a file', fn: loadFile },
    { label: 'Back', fn: back }],
    `<label class="sub" for="svCode">${esc(what)}${code ? ' (' + Math.round(code.length / 1024) + ' KB)' : ''}</label><textarea id="svCode" readonly rows="3" style="width:100%">${code ? esc(code) : 'No save yet.'}</textarea>
     <label class="sub" for="svIn">Paste a save code to load it (your current save is kept as an earlier life)</label><textarea id="svIn" rows="3" style="width:100%" placeholder="VITA1:{…}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></textarea>
     <p class="sub" style="font-size:12px">Some viewers block file downloads; if no file appears, use Copy instead.</p>`); over(); }
function saveFile(code, name) { try { const a = document.createElement('a'), url = URL.createObjectURL(new Blob([code], { type: 'text/plain' }));
    a.href = url; a.download = 'vita-' + (String(name || 'save').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'save') + '-' + new Date().toISOString().slice(0, 10) + '.txt'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 5000);
    notify('A download of ' + a.download + ' was started. If no file appears, this viewer blocks downloads: use Copy the save code.'); } catch (e) { notify('This viewer blocks downloads: use Copy the save code instead.', 'warn'); } }
function loadFile() { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.txt,.json,text/plain,application/json';
  inp.onchange = () => { const f = inp.files && inp.files[0]; if (!f) return; if (f.size > 20e6) return tell('That file is far too large to be a VITA save.');
    const rd = new FileReader(); rd.onload = () => doImport(String(rd.result || '')); rd.onerror = () => tell('The file could not be read. Nothing was changed.'); rd.readAsText(f); };
  try { inp.click(); } catch (e) { tell('This viewer does not allow choosing a file: paste the save code instead.'); } }
// import: checked and staged by saves.js; then (after saving the current game) the page reloads and the staged save is
// started for real (importTrial). Only a save that started becomes the current one.
function doImport(text) { const r = SV.importText(text, Sim.checkSave, { tab: true }); // VITA-BUG-0139: a staging key of this tab's own
  if (!r.ok) return tell('Couldn\'t import: ' + r.why + '.' + (r.errors && r.errors.length > 1 ? ' Also: ' + r.errors.slice(1, 3).join('; ') + '.' : '') + ' Nothing was changed.', () => exportMenu());
  const go = () => { try { sessionStorage.setItem('vita_import_trial', JSON.stringify({ key: r.key, hash: r.hash })); } catch (e) { SV.discardStaged(r.key); return tell('Couldn\'t import: this browser blocks the session record the import needs. Nothing was changed.'); } leaving = true; location.reload(); };
  if (mode !== 'play') return go();
  panel('Load ' + r.name + '?', 'Your current game is saved first. The imported save is then started; only if it starts does it become your current save, and your current life is kept under Load game → Earlier lives.', [{ label: 'Load it', fn: () => guardedExit('import', go) }, { label: 'Cancel', fn: () => { SV.discardStaged(r.key); back(); } }]); }
// the title screen says why there is no save, instead of only greying out Continue
function titleSaveNote() { let note = ''; try { note = sessionStorage.getItem('vita_exit_note') || ''; sessionStorage.removeItem('vita_exit_note'); } catch (e) {}
  const st = SV.storage(), m = SV.getMeta(), has = Sim.hasSave(); $('bLoad').disabled = !SV.anyStored(); const main = has ? Sim.checkSave(SV.read(SV.MAIN)) : null;
  if (!st.ok && st.code !== 'quota') note = 'This browser isn\'t letting the game store anything (' + st.why + '), so progress can\'t be saved here. A save code (Import) still works for this session.';
  else if (!st.ok) note = (note ? note + ' ' : '') + 'This browser\'s storage for the game is full, so saving will fail. Make room under Load game (delete an earlier life you no longer need), or export your save.';
  else if (main && main.code === 'newer-schema') note = (note ? note + ' ' : '') + 'The save in this browser was made by a newer version of VITA. It is kept unchanged; this version can\'t load it (other saves are under Load game).';
  else if (!has && m.main) note = `A save for ${m.main.name} was written ${ago(m.main.savedAt)}, but it is no longer in this browser's storage — the browser or app cleared this page's data. If you exported a save code, import it.`;
  else if (!has) note = note || 'No saved life in this browser yet. Saves stay in the browser or app you played in: opening the game somewhere else (another app or browser, or a private window) starts with empty storage. A save code moves a life between them.';
  $('saveNote').textContent = note; $('saveNote').classList.toggle('hide', !note); }
// ---------- Guide: tips for every system, plus the controls ----------
const GUIDE = {
  start: ['Start here', `<p>Port Sterling is a life, not a mission list. Nobody picks rich or broke — the Intake read your file and placed you. From here it's yours: work, love, hustle, build something, or fall apart.</p>
    <ul><li><b>Wants</b> (top left, or the Wants tab on a phone) are small things your character feels like doing. Finishing them lifts your mood — they never pay money.</li>
    <li><b>Needs</b> (food, energy, hygiene, social, fun, warmth) drain all day. Eat, sleep, shower, see people, get out, stay warm. Sterling winters can hurt you.</li>
    <li><b>Money</b> comes from work, crime, lending, gifts — and businesses you own. Rent and bills come out on the 1st.</li>
    <li><b>The clock</b>: speed it up with 6× / 30× (top right) when you're waiting for a shift.</li>
    <li><b>GPS</b>: open the Map, tap any place, follow the gold line.</li></ul>`],
  work: ['Work & money', `<ul><li>Find work in the <b>Jobs</b> app or walk into a place and ask at the counter / front desk.</li>
    <li>Clock-in opens 45 minutes before your shift. <b>Work it straight</b> for base pay, or <b>play the shift</b> (a short button-sequence minigame) for skill and faster promotion.</li>
    <li>Three missed shifts and you're let go. Promotions follow attendance and mastery.</li>
    <li>With a car, <b>Drift</b> (phone) pays you to drive people around.</li>
    <li>Pay starts around $22–$38/hr. A working life covers rent and leaves something to climb with — coasting doesn't.</li></ul>`],
  body: ['Body & skills', `<p>Open <b>You</b> to see what's growing (▲) and what's slipping (▼), and why.</p>
    <ul><li><b>Strength, Stamina, Speed, Agility</b> grow by doing: the gym, running, fighting. Take more than 4 days off and they start to slide.</li>
    <li><b>Condition</b> follows how you live — eating, sleep, hygiene, warmth. Injury and illness drag it down. Care at clinics and hospitals is free; it costs time.</li>
    <li><b>Skills</b> rise with use. Leave one alone for two weeks and it rusts — but never below 70% of your best, and it comes back 2.2× faster than learning it.</li></ul>`],
  people: ['People', `<ul><li>Walk up to anyone and <b>Talk</b>. Everyone is a real person with a home, a schedule and a temperament — some work, some study, some are out of work, some hustle, some own the shop on the corner.</li>
    <li>Two meters matter: <b>Affection</b> (do they like you) and <b>Trust</b> (do they rely on you). Chemistry is computed, not picked.</li>
    <li>Get their number, hang out (Contacts app), date, move in, borrow a couch or $200 — if they trust you enough.</li>
    <li>Wrong someone and they remember. Most grudges stay cold; a few don't. Apologising, making it right, or a truce can end one.</li></ul>`],
  loop: ['Loop & fame', `<p>Loop isn't a slot machine. Every post is scored, and Loop tells you how it did:</p>
    <ul><li><b>Place</b> — clubs, bars, gyms and rich districts beat a blank wall. <b>Timing</b> — evenings land best; 3 AM doesn't.</li>
    <li><b>Look</b> — your Condition, hygiene, and a fresh haircut or outfit in the last few days. <b>Company</b> — a crowd, and a friend in the shot.</li>
    <li><b>The week's trend</b> (shown in the Loop app, e.g. #NightOut, #GymLife, #Foodie) multiplies a post that fits it. <b>Craft</b> — Music & Art skill, the Creative trait, and work you made on a computer.</li>
    <li><b>Consistency</b> — a post a day builds a streak; posting again within a few hours wears people out. A little luck on top.</li>
    <li>Followers raise <b>Fame</b>. Past 5,000 followers brands start paying for posts. Fame opens bigger castings.</li>
    <li>A geotag is a public claim about where you were. Post near a crime you just did and you've handed the case a witness that never sleeps.</li>
    <li>Posting from a business you own grows <b>its</b> page — and its customers.</li></ul>`],
  castings: ['Modeling & acting', `<ul><li>Open <b>Castings</b> on your phone: open calls for shoots, shows, background work and roles, each with a place, a time and a fee.</li>
    <li>Your chance of getting booked is shown on the Apply button. It rises with how you look today (Condition, hygiene, a fresh cut or outfit), your Fame, your skills (Agility and Condition for modeling; Social and Music & Art for acting), and your record for showing up.</li>
    <li>Booked? Be there on time (GPS is set for you) and the shoot starts. Do it straight or play it for a better fee.</li>
    <li>Credits plus Fame move you up: Catalog Model → Commercial → Runway → Brand Face; Background Extra → Bit Part → Supporting → Lead. Every shoot also brings followers.</li>
    <li>Miss a booking and word gets around — fewer callbacks for a while.</li></ul>`],
  crime: ['Crime & police', `<ul><li>Crime is a choice, never a requirement. There's no wanted level: crimes create <b>witnesses</b>, witnesses create <b>cases</b>, and cases build over time.</li>
    <li>A <b>mask</b> (Mask button / G) means witnesses describe your clothes, not your face — unless they know you. Change clothes afterwards.</li>
    <li>Patrol officers on foot and in cars react to what they see, including red lights.</li>
    <li>Robbing a register, shoplifting, pickpocketing, carjacking and fights are all possible — and all remembered by somebody.</li></ul>`],
  drugs: ['The drug trade', `<ul><li><b>Buy</b>: legal cannabis at dispensaries (21+), or ask a street hustler if they're holding — cheaper, but the bag's strength is a guess.</li>
    <li><b>Sell</b>: pick up five to move (from a hustler, or the back room of a pawn shop), then talk to people and offer them product. Nights and some temperaments buy more; cautious people may report you.</li>
    <li>Every sale is a witness event. A season on a watched corner becomes a case.</li>
    <li>Corners belong to someone. Dealing inside a set's colors gets you warned once — after that, they remember.</li>
    <li><b>Past the corner — there's no ceiling.</b> Move product and learn the street (Street Smarts 2+), then ask a dealer who trusts you about <b>real weight</b>. They'll plug you in with a <b>connect</b> who meets at the Iron Reach container port, 10 PM–2 AM. Bigger buys are cheaper per package and open up as your crew grows and the connect trusts you; a trusted connect will front you product (pay it back on time).</li>
    <li><b>Stashes</b>: rent a spare apartment, or use your home (free, but a raid there is a raid on you). Spread product across more than one.</li>
    <li><b>Crew</b>: put adults you know on — hustlers and people out of work say yes most. They sell from your stashes every day on the corner you choose. Their <b>cut</b> buys loyalty; loyal people don't talk when they get picked up. Some people you ask will report you. Some are police.</li>
    <li><b>Lieutenant</b>: hands the day-to-day to someone loyal — re-ups, the count. Two weeks without touching product yourself and you're much harder to reach.</li>
    <li><b>Whose ground</b>: crew on a set's turf get run off and robbed, and the set remembers. Sit down with them (once you're moving real volume) and 20% buys peace.</li>
    <li><b>Money</b>: a business you own takes drug money in as sales — bars, clubs, laundromats, car washes and diners take the most. Cash you can't explain piles up, and detectives notice.</li>
    <li><b>The case</b>: there's no wanted meter. One slow file grows from corner arrests, people who talk, re-up runs and unexplained money, and it cools when you run quiet. Thick enough, they raid a stash; thicker, they come for you.</li>
    <li><b>Products</b>: cannabis sells everywhere. With mature content on (the prototype default; Settings on your phone): <b>pills</b> move around the clubs, <b>powder</b> sells high in rich districts, <b>rock</b> moves in volume in poor ones and brings the most police attention. Each has its own wholesale price and street price, and harder product means longer time when someone gets picked up.</li>
    <li><b>Using</b>: every product has its own high and crash. Tolerance builds, so the same dose does less; a habit drags your Condition and mood on the days you go without; too much at once and you collapse. The street bag is a guess — sometimes it's stronger than they said.</li>
    <li>Your standing — Corner, Crew, Block, Distributor, Kingpin — is just the street value you've moved this week. Prices swing: a port seizure spikes them, a flood craters them.</li>
    <li>There is no selling to minors. The option does not exist, and crew are adults.</li></ul>`],
  guns: ['Guns', `<p>Guns follow the roster in the design doc (Section 31): real classes, calibres and legal tiers under Sterling names. There's no wanted meter. Every shot is a witness event, and police answer what they see.</p>
    <ul><li><b>Buying legally</b>: a gun store sells only the tiers you're licensed for. A <b>sporting licence</b> ($45, at the counter) covers shotguns and hunting rifles. A <b>long-gun licence</b> ($95) runs a background check and covers carbines. A <b>handgun permit</b> comes from a police precinct ($150, background check, good in three days). Pawn shops sell used guns on the same check.</li>
    <li><b>The street</b>: a hustler or someone in the colors who trusts you can sell you a piece. No check and no paperwork, and no telling what that gun has done. Buying is a crime, and so is carrying it.</li>
    <li><b>Using it</b>: R (or the Gun button, or d-pad up) draws, switches and puts away. Q, left click, Shoot, RB or RT fires; hold it for automatic. Turn the camera to aim: the red ring marks your target. Ammunition is sold by the box at gun stores.</li>
    <li><b>What a shot does</b>: where it lands decides it. An arm or leg wounds, the body can put someone down, and the head can kill. People run from gunfire. Police who hear it come with guns drawn and hold fire once yours is away. People in the colors may shoot back.</li>
    <li><b>The law</b>: shots fired, assault with a firearm and homicide are the most serious cases in the game. An arrest takes your guns, and an unlicensed one adds to the charge. Children are never targets.</li></ul>`],
  gangs: ['Gangs & colors', `<ul><li>Sets hold ground in and around Ash Courts, Morrow and Southworks; a motorcycle club runs the Mesquite and Bell Basin roads.</li>
    <li>The map shows their ground as a <b>wash of color</b>. Nobody hands you a roster — you'll notice who wears that color on those blocks.</li>
    <li>Members are ordinary people with homes and families. Most gang life is quiet: corners, cookouts, being known.</li>
    <li>Respect the ground. Working someone's corner, or wronging one of theirs, is remembered by the whole web.</li></ul>`],
  biz: ['Your own business', `<ul><li>Walk into a café, diner, bodega, bar, club, barber, gym, clothing store, liquor store, dispensary or grocery and go to the <b>work desk / back office</b>.</li>
    <li>Talk to the owner about buying. Pay cash, or put 25% down with a business loan from Sterling Mutual.</li>
    <li>Every night it takes in money and pays its costs; the difference lands in your account. The <b>Business</b> app shows how each place is doing.</li>
    <li>Set prices (low / fair / premium), keep a manager or mind it yourself (stop by every few days or staff coast), work the floor for a sales bump, and post it on Loop to grow its page.</li>
    <li>You can sell any time for about 85% of what it's worth.</li></ul>`],
  controls: ['Controls', null],
};
function showHelp(tab = 'start') { const [title, html] = GUIDE[tab]; const tabs = Object.entries(GUIDE).map(([k, [t]]) => `<button class="chip ${k === tab ? 'on' : ''}" data-tip="${k}">${t}</button>`).join('');
  panel('Guide', 'Tips for living in Port Sterling.', [{ label: 'Close', fn: closePanel }], `<div class="chips" style="margin:6px 0 10px">${tabs}</div><h4 style="margin:4px 0 8px">${title}</h4><div class="guide">${html || controlsHtml()}</div>`);
  $('panel').querySelectorAll('[data-tip]').forEach(b => b.onclick = () => showHelp(b.dataset.tip)); if (mode !== 'play') { $('panel').style.zIndex = 70; } }
function controlsHtml() { return `<div class="read" style="display:grid;grid-template-columns:auto 1fr;gap:6px 14px">
  <span class="k">W A S D</span><span>Move / drive (arrows also work)</span><span class="k">Shift</span><span>Run (costs energy) · Space: jump · handbrake in a car</span><span class="k">Mouse drag</span><span>Look around · Wheel: zoom</span>
  <span class="k">E</span><span>Interact: enter buildings, use objects, drive cars, ride the El</span><span class="k">F</span><span>Talk to the nearest person</span><span class="k">Q</span><span>Throw a punch (it's a crime, and they remember)</span><span class="k">R</span><span>Draw / switch / put away a gun</span><span class="k">Q · click</span><span>With a gun out: fire (hold for automatic). Aim with the camera; the red ring is your target</span>
  <span class="k">P</span><span>Phone: Loop, Drift, Bank, Jobs, Homes, Contacts, Calendar, Map</span><span class="k">M</span><span>Region map — click to set a GPS route</span><span class="k">C</span><span>Your file: stats, skills, relationships, record</span><span class="k">G</span><span>Mask up / take it off (takes a moment; witnesses then describe your clothes, not your face)</span><span class="k">Esc</span><span>Close windows</span></div>
  <h4 style="margin:14px 0 6px">Controller</h4><div class="read" style="display:grid;grid-template-columns:auto 1fr;gap:6px 14px">
  <span class="k">Left stick</span><span>Move (push all the way to run) · steer in a car</span><span class="k">Right stick</span><span>Look around · L3/R3 zoom</span>
  <span class="k">A</span><span>Interact · select in menus</span><span class="k">B</span><span>Back / close</span><span class="k">X</span><span>Talk · handbrake in a car</span><span class="k">Y</span><span>Jump</span>
  <span class="k">RB</span><span>Punch · with a gun out, fire (RT too)</span><span class="k">D-pad up</span><span>Draw / switch / put away a gun</span><span class="k">RT / LT</span><span>Gas / brake and reverse</span><span class="k">Menu</span><span>Phone</span><span class="k">View</span><span>Map</span><span class="k">LB</span><span>Your file</span><span class="k">D-pad</span><span>Move between buttons in menus · d-pad down: mask</span></div>
  <p class="sub" style="margin-top:10px">Minigames: press the buttons in the order shown. Keyboard: W A S D or arrows. Controller: d-pad or Y B A X. Phone: tap the arrows. A wrong press only costs a little time.</p>
  <p class="sub" style="margin-top:14px">Top left: your current objective, or your <b>Wants</b> (finish them for mood and fun; money only comes from work, crime, lending and gifts). Bottom left: map and needs. Bottom right: you, your mood and quick buttons. Top right: money and time. Phone → Settings switches graphics quality.</p>`; }

// ---------- Time ----------
const advance = (mins, ctx) => CLK.advance(mins, ctx); // js/clock.js (Phase 4.1R R0: shared with the Node tests)
// A time skip holds the whole world ('skip') from the fade-out to the fade-in: nothing moves on its own while the clock jumps.
// Skips never overlap: a second one waits for the first to finish, then runs (each skip's time passes; no double jump at once).
let skipChain = Promise.resolve();
function skip(mins, label, ctx = {}) { const run = async () => { const tok = Pause.hold('skip'); try { $('fade').textContent = label || ''; $('fade').classList.add('on'); await wait(500); advance(mins, { outside: false, ...ctx }); lifeSkip(mins); await wait(700); $('fade').classList.remove('on'); } finally { Pause.release(tok); } };
  const p = skipChain.then(run); skipChain = p.catch(() => {}); return p; }
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---------- Environment ----------
const tmpC = new THREE.Color(); const env = { sunDir: new THREE.Vector3(), skyTop: new THREE.Color(), skyHor: new THREE.Color(), night: 0, snow: 0, golden: 0, overcast: 0 };
function updateEnv(t) {
  const fakeT = envHour != null ? envHour * 60 : (S ? S.t : 16 * 60); const si = Sim.sunInfo(fakeT); const w = S && !envHour ? Sim.weatherOf() : { snow: 0, name: 'Clear' };
  const el = si.el, night = si.night; env.night = night; env.snow = interior ? 0 : w.snow;
  env.sunDir.set(Math.sin(si.az) * Math.cos(Math.max(el, .05)), Math.max(el, .05), -Math.cos(si.az) * .6).normalize();
  const overcast = w.name === 'Overcast' || w.snow >= 1 ? 1 : w.snow > 0 ? .5 : 0; const golden = Math.max(0, 1 - Math.abs(el) / .22) * (1 - night); env.golden = golden; env.overcast = overcast;
  env.skyTop.setHSL(.59, .55 - overcast * .4, .42 - night * .4 - overcast * .06); env.skyHor.set(0xa9bfd1).lerp(tmpC.set(0xf0a560), golden * (1 - overcast * .5)).lerp(tmpC.set(0xb9c0c6), overcast * .45 * (1 - golden)).multiplyScalar(1 - night * .8);
  if (night > .5) env.skyHor.lerp(tmpC.setHex(0x1a2235), .6);
  sun.intensity = (1 - night) * (2.8 - overcast * 1.7); sun.color.setHSL(.09, .5 + golden * .4, .9 - golden * .15); hemi.intensity = (.3 + (1 - night) * (1.05 + overcast * .35)) * (hdrMat ? .45 : 1); hemi.color.copy(env.skyTop).lerp(tmpC.setHex(0xffffff), .4);
  if (night > .5) { hemi.intensity = .28; hemi.color.setHex(0x52627e); }
  const ek = Math.round(fakeT / 30) + (w.name.length * 1000); if (ek !== envKey) { envKey = ek; refreshEnvMap(); }
  scene.fog.color.copy(env.skyHor); scene.fog.near = 60 - w.snow * 30; scene.fog.far = 950 - w.snow * 420 - night * 200; renderer.toneMappingExposure = 1.05 + night * .1;
}

// ---------- Player update ----------
let lastDistrict = '', whereTimer = 0, promptObj = null, promptT = 0, lampT = 0, parkedT = 0;
const v3 = new THREE.Vector3();
function updatePlayer(dt) {
  let fw = (input.w || input.arrowup ? 1 : 0) - (input.s || input.arrowdown ? 1 : 0), st = (input.d || input.arrowright ? 1 : 0) - (input.a || input.arrowleft ? 1 : 0);
  const tm = Math.hypot(stick.x, stick.y); let tMag = 1; if (tm > .12) { fw = -stick.y; st = stick.x; tMag = Math.min(1, tm * 1.25); }
  // physics runs in small fixed-size sub-steps (≤1/120 s): no tunnelling at speed, same feel at 30 or 144 fps
  const n = Math.min(8, Math.ceil(dt / (1 / 120) - 1e-6)) || 1, h = dt / n;
  if (driving) { for (let i = 0; i < n; i++) carPhysics(h, fw, st); return carFrame(dt); }
  if (player.ko) { const r = P.stepKO(player, dt); P.animateHuman(player.g, 0, 0, dt); const k = player.ko; player.x = k ? k.cx : player.g.position.x; player.z = k ? k.cz : player.g.position.z; player.spd = 0; player.lean = 0; if (r === 'up') player.y = 0; return; }
  if (player.lock > 0) { player.lock -= dt; fw = st = 0; }
  const run = (input.shift || tm > .92) && S.needs.energy > 5; const condMul = .7 + S.stats.Condition * .03 + (S.stats.Speed - 3) * .03; const maxS = (run ? 6.4 : 3.1) * condMul * (S.injury > 1 ? .6 : 1) * (interior ? .55 : 1);
  let mx = 0, mz = 0; if (fw || st) { const a = yaw; mx = -Math.sin(a) * fw + Math.cos(a) * st; mz = -Math.cos(a) * fw - Math.sin(a) * st; const l = Math.hypot(mx, mz); mx /= l; mz /= l; }
  // camera yaw convention: camera sits behind at +yaw direction; forward = -dir
  const rot0 = player.rot, spd0 = player.spd;
  const aimR = GN.drawn() ? aimRotation() : null; // gun out: face the aim, walk (strafe) in the stick direction
  for (let i = 0; i < n; i++) {
    let turnSlow = 1;
    if (aimR != null) { let d = aimR - player.rot; d = Math.atan2(Math.sin(d), Math.cos(d)); player.rot += d * (1 - Math.exp(-h * 16)); }
    else if (fw || st) { const desired = Math.atan2(mx, mz); let d = desired - player.rot; d = Math.atan2(Math.sin(d), Math.cos(d));
      player.rot += d * (1 - Math.exp(-h * 13)); turnSlow = 1 - .6 * Math.max(0, Math.min(1, (Math.abs(d) - 1.2) / 1.4)); } // a hard reversal plants a foot and pivots
    const target = fw || st ? maxS * tMag * turnSlow * (aimR != null ? .6 : 1) : 0; player.spd += (target - player.spd) * (1 - Math.exp(-h * (target > player.spd ? 7 : 10)));
    const hx = aimR != null && (fw || st) ? mx : Math.sin(player.rot), hz = aimR != null && (fw || st) ? mz : Math.cos(player.rot); const nx = player.x + hx * player.spd * h, nz = player.z + hz * player.spd * h;
    if (interior) { const p = { x: nx, z: nz }; if (interior.seamless && seam && p.z > interior.D / 2 - .34 && p.z > player.z && Math.abs(p.x) < .8) { player.x = p.x; player.z = p.z + .1; exitSeam(); continue; } IN.collideInterior(interior, p); player.x = p.x; player.z = p.z; }
    else { const p = { x: nx, z: nz }; W.collide(p, .35); pushOutOfCars(p, .38);
      if (M.walkable(p.x, p.z)) { player.x = p.x; player.z = p.z; }
      else if (M.walkable(p.x, player.z)) player.x = p.x; else if (M.walkable(player.x, p.z)) player.z = p.z; // slide along the water's edge
      else { const q = { x: player.x, z: player.z }; if (pushOutOfCars(q, .38) && M.walkable(q.x, q.z)) { player.x = q.x; player.z = q.z; } } }
    if (!interior && seam) seamCrossIn();
    player.vy -= 12 * h; player.y = Math.max(0, player.y + player.vy * h); if (player.y === 0) player.vy = 0;
  }
  if (run && player.spd > 4) { S.needs.energy -= dt * .02 * speedMul(); if (Math.random() < dt * .2) { Sim.trainStat('Stamina', .004); Sim.trainStat('Speed', .003); } }
  // body lean: into turns, forward when speeding up, back when stopping — eased so it never pops
  const yr = dt > 0 ? Math.atan2(Math.sin(player.rot - rot0), Math.cos(player.rot - rot0)) / dt : 0, acc = dt > 0 ? (player.spd - spd0) / dt : 0;
  const k = 1 - Math.exp(-dt * 8); player.lean = (player.lean || 0) + (Math.max(-.14, Math.min(.14, -yr * player.spd * .018)) - (player.lean || 0)) * k; player.pitchL = (player.pitchL || 0) + (Math.max(-.06, Math.min(.08, acc * .012)) - (player.pitchL || 0)) * k;
  const g = player.g; g.position.set(player.x, player.y + (interior ? 0 : .07), player.z); g.rotation.y = player.rot; g.rotation.x = player.pitchL; g.rotation.z = player.lean;
  player.phase += P.gaitRate(player.spd) * dt; P.animateHuman(g, player.phase, player.spd, dt, player.pose);
  if (S.intox > 1.2) g.rotation.z += Math.sin(performance.now() / 500) * .06 * S.intox;
}
const speedMul = () => speed / 6;
// ---------- Car collision (oriented boxes; cars face local +z) ----------
function carBodies(except) { const a = []; for (const m of parkedMeshes.values()) a.push(m); if (carMesh) a.push(carMesh); if (hotMesh) a.push(hotMesh); for (const c of traffic.list) a.push(c.g); return except ? a.filter(m => m !== except) : a; }
// push circle p (radius rad) out of one car box; returns the push normal (world) or null
function obbPush(p, rad, m) { const dx = p.x - m.position.x, dz = p.z - m.position.z; if (dx * dx + dz * dz > 49) return null; const r = m.rotation.y, c = Math.cos(r), s = Math.sin(r);
  const lx = dx * c - dz * s, lz = dx * s + dz * c, hx = m.userData.wid / 2 + rad, hz = m.userData.len / 2 + rad; if (Math.abs(lx) >= hx || Math.abs(lz) >= hz) return null;
  let nx = lx, nz = lz, n; if (hx - Math.abs(lx) < hz - Math.abs(lz)) { nx = Math.sign(lx || 1) * hx; n = { x: Math.sign(lx || 1) * c, z: -Math.sign(lx || 1) * s }; } else { nz = Math.sign(lz || 1) * hz; n = { x: Math.sign(lz || 1) * s, z: Math.sign(lz || 1) * c }; }
  p.x = m.position.x + nx * c + nz * s; p.z = m.position.z - nx * s + nz * c; return n; }
function pushOutOfCars(p, rad, except) { let hit = null; for (const m of carBodies(except)) { const n = obbPush(p, rad, m); if (n) hit = { m, n }; } return hit; }
// the car you drive: three circles along its length against every other car
function carVsCars(m, p, rot) { const L = m.userData.len, W2 = m.userData.wid / 2, fx = Math.sin(rot), fz = Math.cos(rot); let hit = null;
  for (const off of [L / 2 - W2, 0, -(L / 2 - W2)]) { const q = { x: p.x + fx * off, z: p.z + fz * off }; const h = pushOutOfCars(q, W2 * .92, m); if (h) { p.x += q.x - (p.x + fx * off); p.z += q.z - (p.z + fz * off); hit = h; } } return hit; }
// camera occlusion: is this ground point inside a building footprint? (ignores posts/trees)
function inBuilding(x, z) { const a = W.world.grid.get(Math.floor(x / 40) + ',' + Math.floor(z / 40)); if (!a) return false; for (const b of a) if (b.tag && b.tag.kind && b.tag.kind !== 'shell' && !b.tag.open && (b.tag.h || 0) > 3 && x > b.x0 - .3 && x < b.x1 + .3 && z > b.z0 - .3 && z < b.z1 + .3) return true; return false; }
// ---------- Cars ----------
function spawnOwnCar() { if (carMesh) scene.remove(carMesh); const spec = P.carById(S.car.spec); carMesh = P.makeCar(spec.type, S.car.color); scene.add(carMesh);
  if (S.car.x == null) { const h = M.lots[S.home >= 0 ? S.home : 0]; const near = nearestRoadPoint(h.door.x, h.door.z); S.car.x = near.x; S.car.z = near.z; S.car.rot = near.rot; } carMesh.position.set(S.car.x, 0, S.car.z); carMesh.rotation.y = S.car.rot; }
function nearestRoadPoint(x, z) { let best = null, bd = 1e9; for (const s of M.roads) { if (s.bridge) continue; const vert = s.x1 === s.x2; const t = vert ? Math.max(s.z1 + 10, Math.min(s.z2 - 10, z)) : Math.max(s.x1 + 10, Math.min(s.x2 - 10, x)); const px = vert ? s.x1 + P.PARK * Math.sign(x - s.x1 || 1) : t, pz = vert ? t : s.z1 + P.PARK * Math.sign(z - s.z1 || 1); const d = (px - x) ** 2 + (pz - z) ** 2; if (d < bd) { bd = d; best = { x: px, z: pz, rot: vert ? 0 : Math.PI / 2 }; } } return best; }
function enterCar(kind, ref) { if (kind === 'own' && S.car && S.car.keyed) { S.car.keyed = false; notify('Someone has keyed a long line down the whole side of your car.', 'warn'); } const mesh = kind === 'own' ? carMesh : ref.mesh; const spec = P.carById(kind === 'own' ? S.car.spec : ref.spec);
  driving = { kind, mesh, spec, v: 0, vx: 0, vz: 0, yr: 0, slip: 0, steer: 0, rot: mesh.rotation.y, data: kind === 'own' ? S.car : ref.data }; player.g.visible = false; $('speedo').classList.remove('hide'); dist = 9; }
function exitCar() { const d = driving; const side = new THREE.Vector3(Math.cos(d.rot), 0, -Math.sin(d.rot)).multiplyScalar(-2.2); player.x = d.mesh.position.x + side.x; player.z = d.mesh.position.z + side.z; player.g.visible = true;
  d.data.x = d.mesh.position.x; d.data.z = d.mesh.position.z; d.data.rot = d.rot; driving = null; $('speedo').classList.add('hide'); dist = 6.5; Sim.save(); }
let driveAcc = 0;
// Driving model: velocity lives in world space; the tyres can only pull it toward the car's heading with a limited
// sideways force, so fast turns and the handbrake slide naturally and then catch. Weight shifts onto the springs.
function carPhysics(dt, fw, st) {
  const d = driving, m = d.mesh, sp = d.spec; const top = sp.top * (d.data.damage > 2 ? .6 : 1); const fuel = d.data.fuel ?? 1; const hb = input[' '] || stick.brake;
  const fx = Math.sin(d.rot), fz = Math.cos(d.rot), lx = Math.cos(d.rot), lz = -Math.sin(d.rot);
  let vf = d.vx * fx + d.vz * fz, vl = d.vx * lx + d.vz * lz; const vf0 = vf;
  const gripMul = 1 - (env.snow || 0) * .4; const wb = m.userData.wb || 2.7;
  // longitudinal: power fades toward top speed; brakes are strong; coasting has rolling + air drag
  let a = 0; const power = 4.6 + Math.max(0, sp.top - 40) * .12; // beater ≈4.6 m/s², supercar ≈10
  // pedals are analog: a stick pushed a little is a little gas; a wobble while steering is nothing (deadzone)
  const ped = Math.abs(fw) < .22 ? 0 : Math.sign(fw) * Math.min(1, (Math.abs(fw) - .22) / .6);
  if (fuel > 0 && ped > 0) a = vf < -.5 ? 14 * ped : power * ped * Math.max(0, 1 - (vf / top) ** 2);
  else if (fuel > 0 && ped < 0) a = vf > .5 ? -14 * -ped : -6 * -ped * Math.max(0, 1 - (vf / -10) ** 2);
  else a = -Math.sign(vf) * Math.min(Math.abs(vf) / dt, 1.3 + Math.abs(vf) * .045);
  if (hb) a -= Math.sign(vf) * Math.min(Math.abs(vf) / dt, 6);
  vf += a * dt;
  // steering: eased, and less lock at speed so highway lane changes are calm
  const lock = .58 / (1 + Math.abs(vf) * .055); const sT = -st * lock; d.steer += (sT - d.steer) * (1 - Math.exp(-dt * (Math.abs(sT) < Math.abs(d.steer) ? 9 : 6)));
  // yaw follows the steering geometry, but only as fast as the tyres can hold (grip-limited); handbrake lets the tail come round
  const aLat = (hb ? 3.2 : 10) * gripMul; let yT = vf * Math.tan(d.steer) / wb * (hb ? 1.45 : 1); const yMax = (10 * gripMul * (hb ? 1.8 : 1.15)) / Math.max(2, Math.abs(vf)); yT = Math.max(-yMax, Math.min(yMax, yT)); // handbrake: rear lets go, nose swings in
  d.yr += (yT - d.yr) * (1 - Math.exp(-dt * (hb ? 5 : 11))); d.rot += d.yr * dt;
  // tyres kill sideways slide, capped at the grip limit → drift that recovers smoothly
  const corr = Math.min(Math.abs(vl), aLat * dt * (Math.abs(vl) > 2.5 ? .8 : 1.6)); vl -= Math.sign(vl) * corr;
  d.vx = fx * vf + lx * vl; d.vz = fz * vf + lz * vl; d.slip = Math.abs(vl);
  // integrate + collide (three circles along the body, against buildings and other cars); slide along what you hit
  const m0x = m.position.x, m0z = m.position.z; const p = { x: m0x + d.vx * dt, z: m0z + d.vz * dt }; const ex = p.x, ez = p.z;
  const L = m.userData.len, W2 = m.userData.wid / 2, nfx = Math.sin(d.rot), nfz = Math.cos(d.rot);
  for (const off of [L / 2 - W2, 0, -(L / 2 - W2)]) { const q = { x: p.x + nfx * off, z: p.z + nfz * off }; const q0x = q.x, q0z = q.z; W.collide(q, W2 * .95); p.x += q.x - q0x; p.z += q.z - q0z; }
  const cc = carVsCars(m, p, d.rot);
  if (!M.walkable(p.x, p.z)) { if (M.walkable(p.x, m0z)) p.z = m0z; else if (M.walkable(m0x, p.z)) p.x = m0x; else { p.x = m0x; p.z = m0z; } }
  const px = p.x - ex, pz = p.z - ez, pl = Math.hypot(px, pz);
  if (pl > 1e-5) { const nx = px / pl, nz = pz / pl, vn = d.vx * nx + d.vz * nz;
    if (vn < 0) { const impact = -vn; d.vx -= 1.2 * vn * nx; d.vz -= 1.2 * vn * nz; const tf = 1 - Math.min(.5, impact * .02); d.vx *= tf; d.vz *= tf; // lose the head-on part, keep sliding along
      d.yr += (nx * lx + nz * lz) * impact * .05 * Math.sign(vf || 1);
      if (impact > 3) { P.bumpCar(m, Math.min(.5, impact * .025)); shake = Math.max(shake, Math.min(1, impact / 18)); }
      if (impact > 5 && (d.lastHit || 0) < t - .35) { d.lastHit = t; A.sfx('bad'); if (cc && impact <= 12) notify('You bumped another car.', 'warn');
        if (impact > 12) { d.data.damage = (d.data.damage || 0) + impact / 20; notify(impact > 22 ? 'Hard crash. You\'re hurt.' : 'Crunch. That\'ll cost you.', 'warn'); if (impact > 22) { S.injury += 1; S.stats.Condition -= 1.5; } } } } }
  m.position.x = p.x; m.position.z = p.z; m.rotation.y = d.rot;
  vf = d.vx * Math.sin(d.rot) + d.vz * Math.cos(d.rot); d.v = vf;
  P.carSuspension(m, (vf - vf0) / dt, vf * d.yr, dt);
  for (const w of m.userData.wheels) w.rotation.x += vf * dt / .36; m.userData.wheels[0].rotation.y = m.userData.wheels[1].rotation.y = d.steer;
  driveAcc += Math.abs(vf) * dt; if (driveAcc > 400) { driveAcc = 0; Sim.addXp('Driving', 1); } d.data.fuel = Math.max(0, fuel - Math.abs(vf) * dt / 60000);
}
function carFrame(dt) { const d = driving, m = d.mesh; const fuel = d.data.fuel ?? 1;
  // pedestrians step aside; if you hit someone it's a crime
  for (const w of walkers.list) { if (w.ko) continue; const dx = w.g.position.x - m.position.x, dz = w.g.position.z - m.position.z, dd = Math.hypot(dx, dz); if (dd < 7 && Math.abs(d.v) > 3) w.flee = 1.5;
    if (dd < 4.5) { const c = Math.cos(d.rot), s = Math.sin(d.rot), lx = dx * c - dz * s, lz = dx * s + dz * c, hx = m.userData.wid / 2 + .35, hz = m.userData.len / 2 + .35;
      if (Math.abs(lx) < hx && Math.abs(lz) < hz) { if (Math.abs(d.v) > 2.2) { hitPedestrian(w, d, lx); break; }
        // creeping: they get nudged out of the way (and the car is held back a little) instead of being driven through
        const ox = hx - Math.abs(lx), oz = hz - Math.abs(lz); let nx, nz; if (ox < oz) { nx = Math.sign(lx || 1) * ox * c; nz = -Math.sign(lx || 1) * ox * s; } else { nx = Math.sign(lz || 1) * oz * s; nz = Math.sign(lz || 1) * oz * c; }
        w.off = { x: (w.off?.x || 0) + nx, z: (w.off?.z || 0) + nz }; w.px = (w.px ?? w.g.position.x) + nx; w.pz = (w.pz ?? w.g.position.z) + nz; w.flee = Math.max(w.flee, 2); d.vx *= .85; d.vz *= .85; } } }
  for (const w of walkers.list) { if (!w.ko || w.ko.phase === 'air') continue; const k = w.ko, dx = k.cx - m.position.x, dz = k.cz - m.position.z; if (dx * dx + dz * dz > 16) continue; const c = Math.cos(d.rot), s = Math.sin(d.rot), lx = dx * c - dz * s, lz = dx * s + dz * c, hx = m.userData.wid / 2 + .3, hz = m.userData.len / 2 + .3;
    if (Math.abs(lx) < hx && Math.abs(lz) < hz) { const ox = hx - Math.abs(lx); k.cx += Math.sign(lx || 1) * ox * c; k.cz -= Math.sign(lx || 1) * ox * s; d.vx *= .8; d.vz *= .8; P.bumpCar(m, .25); } } // a body on the road: you bump against it, it's pushed aside
  $('speedo').innerHTML = `${Math.round(Math.abs(d.v) * 2.237)}<span style="font-size:16px"> mph</span><small>${d.spec.brand} ${d.spec.model} · fuel ${Math.round(fuel * 100)}%</small>`;
  if (d.data.fuel <= 0 && Math.random() < dt) notify('Out of gas. Walk to a Petro+ or call Drift.', 'warn');
}

function hitPedestrian(w, d, lx) { const sp = Math.abs(d.v), dir = Math.sign(d.v) || 1, fx = Math.sin(d.rot) * dir, fz = Math.cos(d.rot) * dir, side = Math.sign(lx || 1) * .25;
  const sx = Math.cos(d.rot) * side, sz = -Math.sin(d.rot) * side; const c = w.cit; const bad = sp > 14;
  w.g.rotation.y = Math.atan2(fx, fz); // swept off their feet in the car's direction, falling back onto the hood
  P.knock(w, (fx + sx) * sp * .55, (fz + sz) * sp * .55, Math.min(5, 1 + sp * .2), { spin: -(3 + sp * .22), rollV: (Math.random() - .5) * sp * .25, down: 3 }); // life.js decides whether they get up
  A.sfx('bad'); { const k = bad ? .7 : .5; d.v *= k; if (d.vx != null) { d.vx *= k; d.vz *= k; } if (d.mesh) P.bumpCar(d.mesh, Math.min(.4, sp * .02)); } d.data.damage = (d.data.damage || 0) + sp / 60; shake = Math.min(1, sp / 20);
  notify(bad ? `You hit ${c.name}. They're not getting up.` : `You knocked ${c.name} down.`, 'bad'); c.aff -= bad ? 60 : 35; c.trust -= bad ? 60 : 35; if (bad) c.injured = true;
  Sim.makeNemesis(c, 'you hit them with a car', bad ? 4 : 3, { injured: true }); const r = Sim.crime(bad ? 'Hit-and-run' : 'Reckless driving', bad ? 3 : 2, crimeCtx('the street', { victim: c.id }));
  const st = LF.injure(c, { kind: 'vehicle', speed: sp, by: 'player', inc: r.inc, x: w.g.position.x, z: w.g.position.z }); if (st === 'dead') { w.ko.dead = true; notify(`${c.name} is dead.`, 'bad'); } }
let shake = 0;
// ---------- Interaction ----------
function crimeCtx(where, o = {}) { const wp = worldPos(); const [r, c] = M.toCell(wp.x, wp.z); const z = M.zoneAt(r, c); const wit = []; // who saw is decided by perception (life.js), in Sim.hooks.perceive
  return { ...o, x: wp.x, z: wp.z, wealth: interior ? M.ZONES[interior.lot.zone].wealth * .9 : M.ZONES[z]?.wealth || .3, witnesses: wit, night: Sim.sunInfo().night > .5, where: interior ? interior.lot.name : where, district: interior ? interior.lot.district : M.districtName(r, c) }; }
function computePrompt() {
  if (mgActive || !$('panel').classList.contains('hide')) return null;
  if (driving) return { k: 'E', label: 'Get out', fn: exitCar };
  if (ride && ride.st === 'riding') return null;
  if (ride && ride.st === 'waiting' && !interior && Math.hypot(ride.g.position.x - player.x, ride.g.position.z - player.z) < 4.5) return { k: 'E', label: `Get in ${ride.drvName}'s Drift`, fn: boardRide };
  { const bw = nearestBody(); if (bw) return { k: 'E', label: bw.cit.alive === false ? 'Search the body (crime)' : `Search ${bw.cit.met ? bw.cit.name.split(' ')[0] : 'them'} (crime)`, fn: () => lootPanel(bw) }; }
  if (interior) { let b = null, bd = 1.5; for (const a of interior.acts) { const d = Math.hypot(a.p.x - player.x, a.p.z - player.z); if (d < bd) { bd = d; b = a; } } const np = nearestPerson(); return b ? { k: 'E', label: b.label, fn: () => doAct(b), talk: np } : np ? { k: 'F', label: 'Talk to ' + np.cit.name, fn: talkNearest } : null; }
  if (S.car && carMesh && Math.hypot(carMesh.position.x - player.x, carMesh.position.z - player.z) < 3.2) { const spec = P.carById(S.car.spec); return { k: 'E', label: `Drive your ${spec.brand} ${spec.model}`, fn: () => enterCar('own') }; }
  if (S.hot && hotMesh && Math.hypot(hotMesh.position.x - player.x, hotMesh.position.z - player.z) < 3.2) return { k: 'E', label: 'Drive the stolen car', fn: () => enterCar('hot', { mesh: hotMesh, spec: S.hot.spec, data: S.hot }) };
  { let jc = null, jd = 4.2; for (const c of traffic.list) { if (c.x == null || c.cur > 4 || c.police || !c.seats || c.seats[0] == null) continue; const d = Math.hypot(c.x - player.x, c.z - player.z); if (d < jd) { jd = d; jc = c; } } if (jc) return { k: 'E', label: `Carjack the ${jc.spec.brand} ${jc.spec.model} (crime)`, fn: () => carjack(jc) }; }
  for (const [id, mesh] of parkedMeshes) if (Math.hypot(mesh.position.x - player.x, mesh.position.z - player.z) < 3) { const pc = P.parked[id]; const spec = P.carById(pc.spec); return { k: 'E', label: `${spec.brand} ${spec.model} — break in (crime)`, fn: () => stealCar(pc) }; }
  for (const st of M.STATIONS) if (st.door && Math.abs(st.door.x - player.x) < 4 && Math.abs(st.door.z - player.z) < 4) return { k: 'E', label: `Ride the El from ${st.name} — $2.50`, fn: () => elMenu(st) };
  { const ft = M.stationByName('Sterling Quay Ferry Terminal'); if (ft && ft.door && Math.hypot(ft.door.x + 8 - player.x, ft.door.z - player.z) < 5) return { k: 'E', label: 'Take the ferry — $4', fn: ferryMenu }; }
  let best = null, bd = 2.8; for (const L of W.nearby(W.world.doorGrid, player.x, player.z)) { const d = Math.hypot(L.door.x - player.x, L.door.z - player.z); if (d < bd) { bd = d; best = L; } }
  if (best) { const open = M.openNow(best, Sim.hourOf()); const mine = best.id === S.home || best.id === S.couch; return { k: 'E', label: mine ? 'Go inside — home' : best.kind === 'res' ? `${best.name}` : `${best.name}${open ? '' : ' (closed)'}`, fn: () => tryEnter(best), sub: best.kind !== 'res' ? M.hoursText(best) : '' }; }
  const np = nearestPerson(); if (np) return { k: 'F', label: 'Talk to ' + (np.cit.met ? np.cit.name : 'a stranger'), fn: talkNearest };
  return null;
}
function interact() { promptObj = computePrompt(); if (promptObj && promptObj.fn) promptObj.fn(); }
function nearestPerson() { if (interior) { let b = null, bd = 1.9; for (const p of interior.people) { const d = Math.hypot(p.g.position.x - player.x, p.g.position.z - player.z); if (d < bd) { bd = d; b = p; } } return b; } return walkers.nearest(player.x, player.z); }

// ---------- Buildings ----------
const interiorCache = new Map();
// VITA-BUG-0095: both kinds of cached interior (a walk-in room keyed 's'+id, a loaded one keyed by id) are kept most-recently-used first and
// bounded; one that falls out is freed (its people's bodies, its own geometry, materials and textures). The room you are in, or the open
// walk-in, is never dropped.
const SEAM_KEEP = 6, LOT_KEEP = 4;
function cachedInterior(key) { const I = interiorCache.get(key); if (I) { interiorCache.delete(key); interiorCache.set(key, I); } return I; }
function cacheInterior(key, I) { interiorCache.delete(key); interiorCache.set(key, I); const walk = typeof key === 'string';
  const same = [...interiorCache.keys()].filter(k => (typeof k === 'string') === walk); let over = same.length - (walk ? SEAM_KEEP : LOT_KEEP);
  for (const k of same) { if (over <= 0) break; const J = interiorCache.get(k); if (J === interior || (seam && seam.I === J)) continue;
    interiorCache.delete(k); for (const p of J.people || []) { J.scene.remove(p.g); P.disposeBody(p.g); } J.people = []; IN.disposeInterior(J); over--; } }
function tryEnter(L) {
  if (S.banned.includes(L.id)) { notify(`${L.name} banned you after last time.`, 'warn'); return; }
  const mine = L.id === S.home || L.id === S.couch; const open = M.openNow(L, Sim.hourOf());
  if (mine) return enterLot(L);
  if (L.kind === 'res') { const host = citizens.find(c => c.home === L.id && S.contacts.includes(c.id) && c.aff >= 30 && Sim.citizenState ? true : false);
    const opts = []; if (host && P.citizenState(host, Sim.hourOf(), Sim.dayIndex()) === 'home') opts.push({ label: `Knock — ${host.name} lives here`, fn: () => { closePanel(); enterLot(L, false, host); } });
    opts.push({ label: 'Knock', fn: () => { closePanel(); notify('Nobody you know answers.'); } }, { label: 'Pick the lock (burglary)', right: 'crime', fn: () => { closePanel(); burgle(L); } }, { label: 'Leave', fn: closePanel });
    return panel(L.name, `${L.district} · ${L.type === 'projects' ? 'Ash Courts unit' : L.type} · ${Sim.fmtMoney(L.rent)}/mo`, opts); }
  if (!open) return panel(L.name, `Closed — ${M.hoursText(L)}`, [{ label: 'Pick the lock (burglary)', right: 'crime', fn: () => { closePanel(); burgle(L); } }, { label: 'Leave', fn: closePanel }]);
  enterLot(L);
}
async function burgle(L) { const sc = await runMini('lockpick', 'Pick the lock', { skill: S.skills['Street Smarts'] + S.skills.Repair / 2, reps: 3 });
  if (sc == null) return; if (sc < .5) { const r = Sim.crime('Attempted break-in', 2, crimeCtx(L.name)); notify(r.seen ? 'The lock fought you and someone saw.' : 'You couldn\'t get it open.', 'warn'); return; }
  breakIn(L); }
function breakIn(L) { const r = Sim.crime('Burglary', 3, crimeCtx(L.name)); const Pp = LF.homeProps(L); Pp.burgled = Pp.burgled || { t: S.t, items: [], discovered: false }; Pp.burgled.inc = r.inc; Pp.burgled.caseId = r.id;
  enterLot(L, false, null, true); notify(r.seen ? 'You\'re in. Someone may have seen you.' : 'You\'re in. Quiet.', r.seen ? 'warn' : ''); occupantsNotice(L, 'awake'); }
// somebody is home: awake people see you at once; sleepers may wake to the noise
function occupantsNotice(L, why) { if (!interior || interior.lot !== L || !interior.burglar) return; const home = interior.people.filter(p => p.cit && !p.ko); if (!home.length) return;
  const r = Sim.crime('Home invasion', 4, crimeCtx(L.name, { sight: 30, loud: 25 })); /* a small home: you're seen or heard */ const I = LF.incById(r.inc); for (const p of home) if (I && !I.victims.includes(p.cit.id)) I.victims.push(p.cit.id);
  notify(why === 'woke' ? `A light comes on. ${home[0].cit.name.split(' ')[0]} is awake.` : `${home[0].cit.name.split(' ')[0]} is home.`, 'bad'); }
function burglePanel(L) { const Pp = LF.homeProps(L);
  panel('Their things', `Everything here belongs to ${Pp.owner === 'landlord' ? 'the tenant' : citizens[Pp.owner]?.name || 'someone'}. You can carry ${LF.CARRY_MAX} kg (${LF.carried().toFixed(1)} now).`, [
    ...Pp.containers.map(C => ({ label: C.name, right: !C.searched ? 'search' : C.items.length ? `${C.items.length} left` : 'empty', fn: () => containerPanel(L, C) })), { label: 'Done', fn: closePanel }]); }
function containerPanel(L, C) { const Pp = LF.homeProps(L); if (!C.searched) { C.searched = true; if (interior && interior.sleepers && interior.sleepers.length && Math.random() < .14) { const c = interior.sleepers.shift(); interior.addPerson(c, interior.staffSpots[0] || new THREE.Vector3()); occupantsNotice(L, 'woke'); } }
  panel(C.name, C.items.length ? 'Take what you want. It\'s missed the moment they look.' : 'Nothing worth taking.', [...C.items.map(it => ({ label: it.name, right: it.kind === 'cash' ? Sim.fmtMoney(it.value) : `~${Sim.fmtMoney(it.value)} · ${LF.weightOf(it)} kg`, fn: () => {
      const r = LF.take(it, { list: C.items, desc: L.name }); if (!r.ok) return notify(r.why === 'gone' ? 'Already gone.' : r.why, 'warn'); LF.burgled(L, [it]); A.sfx('click'); containerPanel(L, C); } })), { label: 'Back', fn: () => burglePanel(L) }]); }
function maskedArrival(L) { if (!S.masked || !interior || L.kind === 'res') return; interior.maskedEntry = S.t; S.misc.seenMasked = { lot: L.id, t: S.t, desc: N.description().key };
  const who = interior.people.find(p => (interior.staff || []).includes(p.cit)) || interior.people[0]; if (!who) return;
  notify(pick2([`${who.cit.name.split(' ')[0]} looks up, and their eyes go straight to your mask.`, 'The room goes a little quieter. Everybody clocks the mask.', `${who.cit.name.split(' ')[0]}'s hand drifts under the counter.`]), 'say'); }
const pick2 = a => a[(Math.random() * a.length) | 0];
// ---------- Walk-in buildings: no loading cut ----------
// The open building nearest you gets a real ground floor (World.openLot) and its room is placed inside the footprint.
// Walking through the doorway is the whole transition: the camera rises into the cutaway view as you step in.
let seam = null, seamT = 0, seamEase = 0; const seamFocus = new THREE.Vector3();
const seamLights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffd9a8, 0, 14, 1.6); scene.add(l); return l; });
const SEAM_SKIP = new Set(['stadium', 'port', 'projects', 'warehouse', 'jail', 'barn', 'ranch', 'mansion']);
function seamOK(L) { if (!L || SEAM_SKIP.has(L.type) || S.banned.includes(L.id) || L.fixed && L.type === 'stadium') return false; if (L.kind === 'res') return L.id === S.home || L.id === S.couch; return M.openNow(L, Sim.hourOf()) || !!Sim.ownedBiz(L.id); }
function seamFit(L) { const nx = L.door.nx; return { W: (nx ? L.d : L.w) - 1, D: (nx ? L.w : L.d) - 1 }; }
function toLocal(x, z) { const c = Math.cos(seam.ry), s = Math.sin(seam.ry), dx = x - seam.cx, dz = z - seam.cz; return { x: dx * c - dz * s, z: dx * s + dz * c }; }
function toWorld(x, z) { const c = Math.cos(seam.ry), s = Math.sin(seam.ry); return { x: seam.cx + x * c + z * s, z: seam.cz - x * s + z * c }; }
function openSeam(L) { const f = seamFit(L); if (f.W < 5 || f.D < 5) return; const key = 's' + L.id; let I = cachedInterior(key);
  if (!I) { I = IN.buildInterior(L, f); const lights = []; I.scene.traverse(o => { if (o.isLight) lights.push(o); }); I.lightPos = lights.filter(o => o.isPointLight).map(o => o.position.clone()); I.lightCol = lights.find(o => o.isPointLight)?.color.getHex() ?? 0xffd9a8;
    lights.forEach(o => o.removeFromParent()); I.seamless = true; cacheInterior(key, I); } // the room's own lights would change the world's light count (a shader rebuild): pooled lights stand in
  const o = W.openLot(L, I.H + .3); if (!o) return; const n = L.door, ry = Math.atan2(n.nx, n.nz), back = .6 + .35 + I.D / 2;
  seam = { L, I, o, ry, cx: n.x - n.nx * back, cz: n.z - n.nz * back };
  I.scene.position.set(seam.cx, .09, seam.cz); I.scene.rotation.set(0, ry, 0); scene.add(I.scene); I.scene.updateMatrixWorld(true);
  const saved = interior; interior = I; populateInterior(I, L, null, false); interior = saved; for (const p of I.people) P.animateHuman(p.g, 0, 0, 0, p.pose);
  I.lightPos.slice(0, 3).forEach((p, i) => { const w = toWorld(p.x, p.z); seamLights[i].position.set(w.x, p.y + .09, w.z); seamLights[i].color.setHex(I.lightCol); seamLights[i].distance = Math.max(I.W, I.D) * 1.1; seamLights[i].intensity = L.type === 'club' ? 8 : 20; }); }
function closeSeam() { if (!seam) return; if (seam.cutOut) W.lotHidden(seam.o, false); W.closeLot(seam.o); scene.remove(seam.I.scene); seamLights.forEach(l => { l.intensity = 0; }); seam = null; }
function enterSeam() { const I = seam.I, L = seam.L, lp = toLocal(player.x, player.z);
  interior = I; I.burglar = false; S.inside = L.id; { const ob = Sim.ownedBiz(L.id); if (ob) ob.visit = Sim.dayIndex(); } later(.6, () => { if (interior === I) maskedArrival(L); });
  scene.remove(player.g); I.scene.add(player.g); player.x = lp.x; player.z = lp.z; player.rot -= seam.ry; yaw -= seam.ry; W.lotHidden(seam.o, true); seam.cutOut = false; seamEase = 1.6; A.sfx('door');
  showWhere(L.name, L.kind === 'res' ? L.district : (M.hoursText(L) + ' · ' + L.district)); }
function exitSeam() { const w = toWorld(player.x, player.z); seam.I.scene.remove(player.g); scene.add(player.g); interior = null; S.inside = null; player.x = w.x; player.z = w.z; player.rot += seam.ry; yaw += seam.ry; seam.cutOut = true; seamEase = 1.6; Sim.save(); }
function updateSeam(dt) { seamT -= dt; if (seamT > 0 || interior || driving || !player) return; seamT = .3;
  let best = null, bd = 20; for (const L of W.nearby(W.world.doorGrid, player.x, player.z)) { const d = Math.hypot(L.door.x - player.x, L.door.z - player.z); if (d < bd && seamOK(L)) { bd = d; best = L; } }
  if (seam && (seam.L === best || (!best && Math.hypot(seam.L.door.x - player.x, seam.L.door.z - player.z) < 28))) return; // keep the one you're at
  if (seam) closeSeam(); if (best) try { openSeam(best); } catch (e) { reportErr(e); seam = null; } }
// walking across the threshold, either way
function seamCrossIn() { if (!seam || interior) return; const lp = toLocal(player.x, player.z); if (Math.abs(lp.x) < .95 && lp.z < seam.I.D / 2 - .1 && lp.z > seam.I.D / 2 - 2) enterSeam(); }
function enterLot(L, silent, host, burglar) {
  if (!host && !burglar && seam && seam.L === L && !interior) { enterSeam(); const I = seam.I; player.x = I.entry.x; player.z = I.entry.z; player.rot = Math.PI; return; }
  if (driving) exitCar(); if (seam) closeSeam(); let I = cachedInterior(L.id); if (!I) { I = IN.buildInterior(L); cacheInterior(L.id, I); }
  interior = I; I.burglar = !!burglar; S.inside = L.id; { const ob = Sim.ownedBiz(L.id); if (ob) ob.visit = Sim.dayIndex(); } later(.6, () => { if (interior === I) maskedArrival(L); }); scene.remove(player.g); I.scene.add(player.g); player.x = I.entry.x; player.z = I.entry.z; player.rot = Math.PI; yaw = Math.PI * .85; pitch = .85; dist = Math.max(I.W, I.D) * .95;
  populateInterior(I, L, host, burglar);
  if (!silent) { fadeQuick(); } const def = L.kind === 'biz' ? '' : ''; showWhere(L.name, L.kind === 'res' ? L.district : (M.hoursText(L) + ' · ' + L.district));
  walkers.clear(); traffic.clear();
}
function populateInterior(I, L, host, burglar) {
  // people: workers on shift, patrons, household
  for (const p of I.people || []) { I.scene.remove(p.g); P.disposeBody(p.g); if (p.sign) I.scene.remove(p.sign); } I.people = [];
  // one body per person, one person per spot: someone already on the street (or already in here) isn't also here, and two
  // people never share a standing spot — the next one steps to the nearest free space instead
  const free = (x, z) => I.people.every(q => Math.hypot(q.g.position.x - x, q.g.position.z - z) > .8);
  const spot = pos => { if (free(pos.x, pos.z)) return pos; for (let k = 0; k < 16; k++) { const a = k * 2.4, r = .9 + (k >> 3) * .7; const x = Math.max(-I.W / 2 + .5, Math.min(I.W / 2 - .5, pos.x + Math.sin(a) * r)), z = Math.max(-I.D / 2 + .5, Math.min(I.D / 2 - .5, pos.z + Math.cos(a) * r)); if (free(x, z)) return new THREE.Vector3(x, 0, z); } return pos; };
  const avail = c => c && !c.body && !c.inCar && c.alive !== false && LF.canAct(c) && !I.people.some(q => q.cit === c);
  const h = Sim.hourOf(), d = Sim.dayIndex(); const add = (cit, pos, pose) => { if (!cit || I.people.some(q => q.cit === cit)) return; if (pose !== 'sit') pos = spot(pos); const g = P.makeHuman(cit.look); g.position.set(pos.x, 0, pos.z); g.rotation.y = Math.atan2(player.x - pos.x, player.z - pos.z); g.userData.pose = pose; I.scene.add(g); P.animateHuman(g, 0, 0, 0, pose); I.people.push({ cit, g, pose }); };
  I.addPerson = add; I.sleepers = [];
  // anyone who was left on the floor in here is still on the floor (life.js holds where; nothing respawns them upright)
  for (const id of LF.L().active) { const c = citizens[id]; if (!c || !c.down || c.down.lot !== L.id || !LF.isDown(c)) continue; add(c, new THREE.Vector3(c.down.lx ?? 0, 0, c.down.lz ?? 0)); const ip = I.people[I.people.length - 1];
    P.knock(ip, 0, 0, 0, { stay: true, down: 1e9 }); const k = ip.ko; k.phase = 'down'; k.downT = 99; k.lie = -Math.PI / 2; k.tilt = k.lie; k.cy = k.base + .16 * ip.g.scale.y; P.stepKO(ip, 0); reacting.add(ip); }
  if (burglar && L.kind === 'res') { const home = citizens.filter(c => c.home === L.id && c.alive !== false && LF.canAct(c) && !c.body && P.citizenState(c, h, d) === 'home'); const night = h < 6 || h >= 23;
    home.slice(0, 2).forEach((c, i) => { if (night) I.sleepers.push(c); else add(c, I.staffSpots[i] || I.staffSpots[0] || new THREE.Vector3(0, 0, 0)); }); }
  if (!burglar) { if (L.kind !== 'res') { const workers = P.workersAt(L.id, h, d).filter(c => !c.body); workers.slice(0, I.staffSpots.length).forEach((c, i) => add(c, I.staffSpots[i]));
      if (!workers.length && I.staffSpots.length && L.type !== 'stadium') { const fill = P.staffFor(L, h, d).find(avail); if (fill) add(fill, I.staffSpots[0]); } // the shop's own person, never a borrowed passer-by
      I.staff = I.people.map(p => p.cit);
      // a manager stands at every "work" counter, so there is always a person to ask about jobs
      for (const a of I.acts) if (a.act === 'work') { const ex = a.p.x - I.entry.x, ez = a.p.z - I.entry.z, el = Math.hypot(ex, ez) || 1; const pos = new THREE.Vector3(a.p.x + ex / el * 1.5, 0, a.p.z + ez / el * 1.5);
        let boss = (L.owner != null && avail(citizens[L.owner]) && P.citizenState(citizens[L.owner], h, d) === 'work' ? citizens[L.owner] : null) || P.workersAt(L.id, h, d).find(avail) || I.people.find(q => q.cit && q.cit.work === L.id)?.cit || P.staffFor(L, h, d).find(avail);
        if (!boss) continue; const already = I.people.find(q => q.cit === boss); if (!already) add(boss, pos); const mp = already || I.people[I.people.length - 1]; mp.role = 'manager';
        a.label = S.jobs.some(j => j.venue === L.id) ? 'Manager: clock in / your job' : 'Talk to the manager about work';
        if (!S.jobs.some(j => j.venue === L.id) && Sim.JOBS.some(j => j.venues.includes(L.type))) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: hiringTex || (hiringTex = TX.signTex('NOW HIRING', { bg: '#1d6f42', fg: '#ffffff', glow: true })), depthTest: !!I.seamless })); sp.scale.set(1.6, .4, 1); sp.position.set(pos.x, 2.35, pos.z); I.scene.add(sp); mp.sign = sp; } }
      const pats = P.patronsAt(L, h, d, Math.min(I.seats.length, L.type === 'club' ? 8 : 4)); pats.filter(c => !c.body).forEach((c, i) => add(c, I.seats[i % I.seats.length], L.type === 'club' ? null : 'sit')); }
    else { if (L.id === S.home) { // your household: whoever lives here and isn't out at work or school is home (each in their own spot)
        const ids = [...new Set([...(S.partner >= 0 ? [S.partner] : []), ...((S.house && S.house.members) || [])])]; const night = h < 6 || h >= 23; let i = 0;
        for (const id of ids) { const c = citizens[id]; if (!c || c.home !== L.id || c.body || c.inCar || c.alive === false || c.jailed || !LF.canAct(c)) continue; if (P.citizenState(c, h, d) !== 'home' || walkers.list.some(w => w.cit === c)) continue; // out at work, school or in town: not also here
          if (night && ids.length > 1 && id !== S.partner) { I.sleepers.push(c); continue; } add(c, I.staffSpots[i] || I.staffSpots[0] || new THREE.Vector3(i * .9 - 1, 0, 0)); i++; } }
      if (host) add(host, I.staffSpots[1] || I.staffSpots[0] || new THREE.Vector3(0, 0, 0)); } }
}
function exitLot() { if (interior && interior.seamless && seam) { player.x = 0; player.z = interior.D / 2 + .9; return exitSeam(); } const L = interior.lot; interior.scene.remove(player.g); scene.add(player.g); interior = null; S.inside = null; player.x = L.door.x + L.door.nx * 1.4; player.z = L.door.z + L.door.nz * 1.4; player.rot = Math.atan2(L.door.nx, L.door.nz); yaw = player.rot + Math.PI; pitch = .32; dist = 6.5; fadeQuick(); Sim.save(); }
function fadeQuick() { $('fade').textContent = ''; $('fade').classList.add('on'); setTimeout(() => $('fade').classList.remove('on'), 250); }

// ---------- Activities inside ----------
const MENUS = {
  fastfood: [['Bolt Stack', 8.49, { hunger: 38 }], ['Combo (stack, fries, drink)', 11.49, { hunger: 55, fun: 4 }], ['Fries', 3.29, { hunger: 14 }], ['Coffee', 2.49, { energy: 8 }]],
  diner: [['Blue plate special', 16.5, { hunger: 62, social: 4 }], ['Pie & coffee', 9, { hunger: 22, energy: 10, fun: 5 }], ['Breakfast all day', 13, { hunger: 50 }]],
  cafe: [['Latte', 5.75, { energy: 16 }], ['Pastry', 4.25, { hunger: 14, fun: 3 }], ['Sandwich', 10.5, { hunger: 38 }]],
};
async function doAct(a) {
  const L = interior.lot; const t = L.type; const n = S.needs; const cl = v => Math.max(0, Math.min(100, v));
  const bump = o => { for (const k in o) n[k] = cl(n[k] + o[k]); };
  switch (a.act) {
    case 'exit': return exitLot();
    case 'sleep': { if (L.kind === 'res' && L.id !== S.home && L.id !== S.couch && !interior.burglar) return notify('Not your bed.'); const now = S.t % 1440, wake = 7 * 60, untilAM = ((wake - now + 1440) % 1440 || 1440) / 60;
      const go = async hrs => { closePanel(); await skip(hrs * 60, 'Sleeping…', { sleeping: true }); bump({ energy: Math.min(100 - n.energy, hrs * 13) }); if (t === 'shelter') { bump({ hygiene: 10 }); notify('A bed, a lock on the locker, breakfast at six.'); } else notify(`You slept ${hrs >= 1 ? Math.round(hrs * 10) / 10 + ' hours' : 'a little'}. It's ${Sim.clockText()}.`); };
      const opts = []; if (untilAM >= 2 && untilAM <= 14) opts.push({ label: 'Sleep until morning', right: '7:00 AM · ' + Math.round(untilAM * 10) / 10 + 'h', fn: () => go(untilAM) });
      opts.push({ label: 'Sleep 8 hours', fn: () => go(8) }, { label: 'Sleep 4 hours', fn: () => go(4) }, { label: 'Nap', right: '1 hour', fn: () => go(1) }, { label: 'Not now', fn: closePanel });
      panel('Sleep', `Energy ${Math.round(n.energy)}%. Eight hours fills it from empty.`, opts); return; }
    case 'fridge': if (L.id !== S.home && L.id !== S.couch) return notify('Not your fridge.'); if (S.groceries <= 0) return notify('The fridge is empty. Buy groceries at a bodega or market.', 'warn'); S.groceries--; bump({ hunger: 40 }); await skip(15, ''); return notify(`Leftovers. (${S.groceries} meals left)`);
    case 'cook': { if (S.groceries <= 0) return notify('Nothing to cook with. Groceries first.', 'warn'); S.groceries--; const sk = S.skills.Cooking; bump({ hunger: 50 + sk * 4, fun: 4 + sk }); Sim.addXp('Cooking', 4); await skip(45, 'Cooking…'); return notify(sk < 2 ? 'Edible. Mostly.' : sk < 5 ? 'Actually good.' : 'Restaurant-level.'); }
    case 'tv': await skip(60, 'Watching TV…'); bump({ fun: 18, energy: -2 }); return;
    case 'shower': await skip(20, ''); bump({ hygiene: 100, warmth: 20 }); return notify('Clean.');
    case 'mirror': return lookEditor();
    case 'computer': return panel('Computer', 'Hours vanish here.', [{ label: 'Make art / music (Music & Art)', right: '1 hr', fn: async () => { closePanel(); await skip(60, 'Creating…'); Sim.addXp('Music & Art', 5 * (S.traits.includes('Creative') ? 1.5 : 1)); bump({ fun: 12 }); S.misc.portfolio = (S.misc.portfolio || 0) + 1; notify('New piece finished. Post it on Loop.'); } },
      { label: 'Study code (Tech)', right: '1 hr', fn: async () => { closePanel(); await skip(60, 'Studying…'); Sim.addXp('Tech', 5); bump({ fun: -4 }); } }, { label: 'Open phone apps', fn: () => { closePanel(); togglePhone(); } }, { label: 'Close', fn: closePanel }]);
    case 'valuables': if (L.id === S.home) return notify('Your things are where you left them.'); return burglePanel(L);
    case 'pool': await skip(60, 'Playing pool…'); bump({ fun: 20, social: 8 }); return;
    case 'order': { const menu = MENUS[t] || MENUS.diner; return panel(L.name, 'What can I get you?', [...menu.map(([nm, pr, eff]) => ({ label: nm, right: Sim.fmtMoney(pr).replace(/\.\d+$/, '') + (pr % 1 ? '.' + String(Math.round(pr % 1 * 100)).padStart(2, '0') : ''), disabled: S.money < pr, fn: async () => { Sim.pay(pr, `${nm} — ${L.name}`); bump(eff); closePanel(); await skip(20, ''); notify(`${nm}. ${n.hunger > 85 ? 'Full.' : ''}`); } })), { label: 'Never mind', fn: closePanel }]); }
    case 'drink': return panel(L.name, `Mood: ${t === 'club' ? 'loud' : 'warm'}. ${S.age < 21 ? 'They check your ID. You\'re ' + S.age + '.' : ''}`, [
      { label: 'Beer', right: '$7', disabled: S.age < 21 || S.money < 7, fn: () => { Sim.pay(7, 'Beer — ' + L.name); S.intox += .5; bump({ social: 8, fun: 6 }); closePanel(); } },
      { label: 'Cocktail', right: '$14', disabled: S.age < 21 || S.money < 14, fn: () => { Sim.pay(14, 'Cocktail — ' + L.name); S.intox += .8; bump({ social: 10, fun: 10 }); closePanel(); notify(S.intox > 2 ? 'The room is getting warm and loud.' : 'Good pour.'); } },
      { label: 'Soda', right: '$3', disabled: S.money < 3, fn: () => { Sim.pay(3, 'Soda'); bump({ social: 4 }); closePanel(); } }, { label: 'Never mind', fn: closePanel }]);
    case 'dance': { const sc = await runMini('timing', 'On the floor', { skill: S.stats.Agility, reps: 5, straight: 'Just dance' }); await skip(60, ''); bump({ fun: 25, social: 15, energy: -8 }); if (sc != null && sc > .6) { S.fame = Math.min(100, S.fame + .5); notify('People noticed you out there.'); } return; }
    case 'train': return train(a.stat, L);
    case 'barber': { const pr = Math.round(20 + M.ZONES[L.zone].wealth * 60); if (S.money < pr) return notify(`A cut here is ${Sim.fmtMoney(pr)}.`); Sim.pay(pr, 'Haircut — ' + L.name); bump({ fun: 6, hygiene: 10 }); S.misc.freshDay = Sim.dayIndex(); return lookEditor(true); }
    case 'dealer': return dealerMenu(L);
    case 'shop': return shopMenu(L);
    case 'browse': return panel('The shelves', `${interior.people.length} people in here.`, [{ label: 'Pocket something (shoplifting)', right: 'crime', fn: () => { closePanel(); shoplift(L); } }, ...(REGISTER.has(t) ? [{ label: 'Rob the register', right: 'serious crime', fn: () => { closePanel(); robRegister(L); } }] : []), { label: 'Just looking', fn: closePanel }]);
    case 'work': return Sim.canOwn(L) ? bizFront(L) : workMenu(L);
    case 'care': { const wait = { 'West Mercy Hospital': 180, 'Exchange General': 90, 'Crown Medical': 35, 'Mesquite Clinic': 45 }[L.name] || 90; if (!S.injury && !S.ill && S.stats.Condition > 6) return notify('Triage nurse: “You\'re okay. Rest, eat, stay warm.”');
      await skip(wait + 60, `Waiting room · ${Math.round(wait / 60 * 10) / 10} hr wait at ${L.name}`); const was = S.injury; S.injury = Math.round(S.injury * .35 * 10) / 10; S.ill = 0; S.stats.Condition = Math.max(S.stats.Condition, Math.min(6, S.stats.Condition + 2)); S.misc.treated = { day: Sim.dayIndex(), from: was };
      return notify(`Treated at ${L.name}. Free — healthcare is off the ladder in Sterling. ${was > .5 ? 'Stitched and dressed; it will take days to heal.' : ''}`, 'gold'); }
    case 'precinct': { const open = S.cases.filter(c => !c.closed && c.ev > 0); return panel(L.name, 'Front desk', [{ label: open.length ? 'Turn yourself in (leniency)' : 'Ask if anyone is looking for you', fn: () => { closePanel(); if (open.length) { const c = open.sort((a, b) => b.sev - a.sev)[0]; c.sev = Math.max(1, c.sev - 1); arrest(c, true); } else notify('“Nothing in the system for you.”'); } }, ...(!S.lic.hand ? [{ label: 'Apply for a handgun permit · background check', right: '$150', disabled: S.money < 150, fn: () => { const c = GN.check(); closePanel(); if (!c.ok) return notify(c.why, 'warn'); Sim.pay(150, 'Handgun permit application'); S.lic.hand = { ready: Sim.dayIndex() + 3 }; notify('Approved. The permit is good in three days — then any gun store will sell you a handgun.', 'ok'); } }] : []), { label: 'Leave', fn: closePanel }]); }
    case 'court': { const fines = S.misc.fines || 0; return panel(L.name, 'Clerk of court', [{ label: fines ? `Pay outstanding fines` : 'No fines on file', right: fines ? Sim.fmtMoney(fines) : '', disabled: !fines || S.money < fines, fn: () => { Sim.pay(fines, 'Court fines'); S.misc.fines = 0; closePanel(); } }, { label: 'Leave', fn: closePanel }], S.lateDays >= 15 ? '<p class="line">There\'s an eviction case on file under your name.</p>' : ''); }
    case 'freemeal': bump({ hunger: 55, social: 5 }); await skip(30, ''); return notify('Hot food, no questions. The anchors are the city\'s mercy layer.');
    case 'caseworker': { const units = M.lots.filter(x => x.type === 'projects' && x.id !== S.home).slice(0, 1); return panel('Caseworker', 'Harbor Light Shelter', [{ label: `Apply for an Ash Courts unit (${Sim.fmtMoney(650)}/mo, first month covered)`, disabled: S.lease === 'rent' || S.lease === 'own', fn: () => { moveIn(units[0], 'rent'); closePanel(); notify('Approved. Keys to an Ash Courts unit. First month covered.', 'gold'); S.misc.freeMonth = true; } }, { label: 'Leave', fn: closePanel }]); }
    case 'class': return courseMenu(); // Phase 4 (VITA-BUG-0087): a class is attended and worked through, not a time-skip that pays skill
    case 'watch': if (S.money < 25) return notify('$25 a ticket.'); Sim.pay(25, 'Ticket — ' + L.name); await skip(180, 'Southworks Stadium — the crowd is loud'); bump({ fun: 40, social: 18 }); return;
  }
}
function bumpNeed(o) { for (const k in o) S.needs[k] = Math.max(0, Math.min(100, S.needs[k] + o[k])); }
async function train(stat, L) {
  const price = L.type === 'range' ? 25 : (S.misc.gym === L.id ? 0 : 15); if (S.money < price) return notify(`Day pass ${Sim.fmtMoney(price)}.`);
  if (S.needs.energy < 15) return notify('You\'re too tired to train. The body needs sleep to build.', 'warn');
  const skillish = stat === 'Hand-to-Hand' || stat === 'Marksmanship'; const base = skillish ? S.skills[stat] : S.stats[stat];
  const sc = await runMini('timing', stat === 'Marksmanship' ? 'Lane 3 — breathe, squeeze' : 'Set ' + ((Math.random() * 4 | 0) + 1), { skill: base, reps: 6, straight: 'Just put in the hour' }); if (price) Sim.pay(price, (L.type === 'range' ? 'Lane rental — ' : 'Day pass — ') + L.name);
  await skip(60, 'Training…'); const gain = .12 + (sc ?? .35) * .18;
  if (skillish) { Sim.addXp(stat, 4 + (sc ?? .3) * 8); if (stat === 'Hand-to-Hand') { Sim.trainStat('Strength', gain * .5); Sim.trainStat('Agility', gain * .5); } }
  else { Sim.trainStat(stat, gain); if (stat === 'Stamina') Sim.trainStat('Speed', gain * .6); }
  bumpNeed({ energy: -14, hunger: -8, hygiene: -25, fun: 5 }); notify(`${stat} ${skillish ? '' : (S.stats[stat] ?? 0).toFixed(1)} — the body changes in stages.`);
  if (L.type === 'gym' && S.misc.gym !== L.id) panel('Membership?', L.name, [{ label: 'Monthly membership', right: '$45/mo', fn: () => { S.misc.gym = L.id; S.bills.push({ name: 'Gym — ' + L.name, amt: 45 }); closePanel(); notify('Member. Train here free.'); } }, { label: 'No thanks', fn: closePanel }]);
  refreshBody();
}
function refreshBody() { const b = .9 + (S.stats.Strength - 3) * .03; S.look.build = Math.max(.85, Math.min(1.25, b)); }
// ---------- Holdups: rob the register ----------
// Works masked or not. Masked, the clerk and the cameras get a description, not a name — unless somebody in the room knows you.
const REGISTER = new Set(['bodega', 'grocery', 'liquor', 'gas', 'fastfood', 'diner', 'cafe', 'pawn', 'dispensary', 'clothing', 'barber', 'bar']);
async function robRegister(L) { if (!interior) return; const clerk = interior.people.find(p => (interior.staff || []).includes(p.cit)) || interior.people[0]; const c = clerk?.cit;
  const tough = c && ['Protector', 'Bruiser', 'Hothead'].includes(c.profile); const crowd = interior.people.length;
  const sc = await runMini('timing', tough ? 'They\'re not scared — make them believe it' : 'Make them empty the register', { skill: S.stats.Strength / 2 + S.skills['Street Smarts'] + S.skills['Hand-to-Hand'] / 2 + (S.masked ? 1 : 0) - (tough ? 3 : 0) - crowd * .3, reps: tough ? 3 : 2, straight: 'Back out' });
  if (sc == null) return;
  const r = Sim.crime(sc >= .5 ? 'Robbery' : 'Attempted robbery', sc >= .5 ? 3 : 2, crimeCtx(L.name)); const cs = S.cases.find(x => x.id === r.id);
  if (c) Sim.makeNemesis(c, `you robbed ${L.name}`, sc >= .5 ? 3 : 2, { named: N.recognises(c), injured: false });
  { const I = LF.incById(r.inc); if (I) { I.alarm = true; LF.report(I.id, 'alarm', { what: 'silent alarm' }); } } // the hand under the counter: a silent alarm is a call — a real unit drives here
  if (sc < .5) { if (tough && clerk) { P.playAct(clerk.g, 'punch'); later(.17, () => { A.sfx('bad'); shake = .5; S.injury += .6; P.knock(player, 0, 0, .8, { spin: -2, down: 1.2 }); }); } if (!S.masked || cs?.named) S.banned.push(L.id); notify(tough ? `${c.name.split(' ')[0]} comes over the counter at you. You get out.` : 'They don\'t move. Somebody\'s already on the phone. You get out.', 'bad'); return exitLot(); }
  const take = Math.round(120 + Math.random() * 380 * (.6 + M.ZONES[L.zone].wealth)); Sim.earn(take, `Register — ${L.name}`); Sim.addXp('Street Smarts', 4); S.notoriety = Math.min(100, S.notoriety + 3); if (!S.masked || cs?.named) S.banned.push(L.id);
  notify(`${take ? Sim.fmtMoney(take) : 'The drawer'}, stuffed in your pockets. ${S.masked && !cs?.named ? 'Nobody in there could tell you who you are.' : 'They know exactly who you are.'} Go — now.`, 'warn'); exitLot(); }
// the silent alarm: a few minutes later a patrol unit rolls up to the door; be gone, or be the person standing there
// (the old silent alarm put an officer on the pavement out of nowhere three minutes later; now the alarm is a report and
// the unit that answers it drives over — sceneOfficer decides what they do when they get there)
function checkAlarm() { if (S.misc.alarm) S.misc.alarm = null; }
async function shoplift(L) { const staff = interior.people.filter(p => !p.pose).length; const sc = await runMini('timing', 'Palm it', { skill: S.skills['Street Smarts'] + (S.traits.includes('Sly') ? 3 : 0) - staff, reps: 2 });
  if (sc == null) return; const r = Sim.crime('Shoplifting', 1, crimeCtx(L.name)); if (sc < .5 || r.seen && Math.random() < .5) { S.banned.push(L.id); notify(`The clerk saw. You're banned from ${L.name}. They took a photo.`, 'bad'); exitLot(); return; }
  const what = { bodega: 'snacks', grocery: 'groceries', liquor: 'a bottle', clothing: 'a winter coat', pawn: 'a watch', dispensary: 'a pre-roll', gunstore: 'a box of ammo', gas: 'snacks' }[L.type] || 'something';
  if (what === 'groceries' || what === 'snacks') S.groceries += 2; if (what === 'a winter coat') S.coat = true; if (what === 'a watch') LF.playerItems().push({ id: 'shop' + S.t, kind: 'watch', name: 'Watch (shoplifted)', value: 120, owner: L.id, stolen: true, from: L.name, t: S.t }); notify(`You walk out with ${what}. ${r.ev ? 'Something tells you a camera caught it.' : ''}`, 'warn'); }
function shopMenu(L) { const t = L.type; const o = [];
  const buy = (label, price, fn) => o.push({ label, right: Sim.fmtMoney(price), disabled: S.money < price, fn: () => { Sim.pay(price, `${label} — ${L.name}`); fn(); closePanel(); } });
  if (t === 'bodega' || t === 'gas') { buy('Groceries (4 meals)', 38, () => S.groceries += 4); buy('Coffee', 3, () => bumpNeed({ energy: 10 })); buy('Hand warmers', 6, () => bumpNeed({ warmth: 30 })); buy('Scratch-off ticket', 2, () => { const w = Math.random() < .08 ? 50 : Math.random() < .002 ? 5000 : 0; if (w) { Sim.earn(w, 'Scratch-off win'); notify(`Winner! ${Sim.fmtMoney(w)}`, 'gold'); } else notify('Nothing.'); }); }
  if (t === 'gas' && S.car) { const need = (1 - (S.car.fuel ?? 1)) * 13; const cost = Math.round(need * 3.62 * 100) / 100; if (need > .2) buy(`Fill the tank (${need.toFixed(1)} gal)`, cost, () => { S.car.fuel = 1; }); if (S.car.damage > .5) buy('Body shop repair', Math.round(S.car.damage * 450), () => S.car.damage = 0); }
  if (t === 'grocery') { buy('Weekly groceries (9 meals)', 72, () => S.groceries += 9); buy('Flowers', 18, () => S.misc.flowers = 1); }
  if (t === 'liquor') { buy('Bottle of wine', 16, () => S.misc.bottle = 1); buy('Six-pack', 12, () => { S.intox += .6; bumpNeed({ fun: 8 }); }); }
  if (t === 'dispensary') { if (S.age < 21) o.push({ label: 'You need to be 21', disabled: true, fn: () => {} }); else buy('Pre-roll', 15, () => { S.intox += .7; bumpNeed({ fun: 18, energy: -6 }); }); }
  if (t === 'clothing') { buy('Winter coat (warmth)', 140, () => { S.coat = true; notify('Warm. Sterling winters are dangerous without one.'); }); buy('New outfit (then style it)', 60, () => { S.misc.freshDay = Sim.dayIndex(); setTimeout(lookEditor, 50); }); }
  if (t === 'pawn') { o.push({ label: 'Pick up product to move (5 for $150, back room)', right: '$150', disabled: S.money < 150, fn: () => { Sim.pay(150, 'Back room at ' + L.name); S.misc.stash = (S.misc.stash || 0) + 5; Sim.crime('Possession with intent', 1, crimeCtx(L.name)); closePanel(); notify('Five packages. Sell them to people on the street: talk to someone, then Offer them product.', 'warn'); } }); }
  if (t === 'pawn') { const goods = LF.playerItems().filter(i => i.value > 0 && i.kind !== 'gun' && i.kind !== 'documents'); if (goods.length) o.push({ label: `Sell goods (${goods.length} item${goods.length > 1 ? 's' : ''})`, right: Sim.fmtMoney(goods.reduce((a, i) => a + i.value * .4, 0)), fn: () => pawnPanel(L) }); }
  if (t === 'pawn') { const loot = S.misc.loot || 0; o.push({ label: loot ? 'Sell what you\'re carrying (no questions)' : 'Nothing to sell', right: loot ? Sim.fmtMoney(loot * .45) : '', disabled: !loot, fn: () => { Sim.earn(Math.round(loot * .45), 'Pawn — ' + L.name); S.misc.loot = 0; closePanel(); } }); }
  if (t === 'gunstore') return gunCounter(L);
  if (t === 'pawn') o.push({ label: 'Used guns (counter check)', fn: () => gunCounter(L, true) });
  o.push({ label: 'Leave', fn: closePanel }); panel(L.name, M.hoursText(L), o); }
function pawnPanel(L) { const goods = LF.playerItems().filter(i => i.value > 0 && i.kind !== 'gun' && i.kind !== 'documents');
  const sell = it => { const k = S.items.indexOf(it); if (k < 0) return; S.items.splice(k, 1); const pr = Math.round(it.value * .4); Sim.earn(pr, `Pawn — ${it.name}`); if (it.stolen) { S.misc.fenced = (S.misc.fenced || 0) + 1; } };
  panel(L.name, 'Forty cents on the dollar. No questions — but the counter keeps a ledger.', [...goods.map(it => ({ label: it.name, right: Sim.fmtMoney(Math.round(it.value * .4)), fn: () => { sell(it); pawnPanel(L); } })), ...(goods.length > 1 ? [{ label: 'Sell all of it', fn: () => { for (const it of [...goods]) sell(it); closePanel(); } }] : []), { label: 'Done', fn: closePanel }]); }
function dealerMenu(L) { const pool = P.CARS.filter(c => L.name.includes('Lucky') ? c.price < 30000 : c.tier >= 1); panel(L.name, S.car ? `You drive a ${P.carById(S.car.spec).model}. Trade-in value ${Sim.fmtMoney(P.carById(S.car.spec).price * .45)}.` : 'Cash or finance (10% down, 60 months).', [
  ...pool.slice(0, 7).map(c => ({ label: `${c.brand} ${c.model} · ${c.type}`, right: Sim.fmtMoney(c.price), disabled: S.money < c.price * .1, fn: () => { closePanel(); buyCar(c); } })),
  ...(L.name.includes('Lucky') ? [{ label: 'Hartford Fairlane (1998) — runs, mostly', right: '$2,900', disabled: S.money < 2900, fn: () => { closePanel(); buyCar(P.carById('beater'), true); } }] : []), { label: 'Leave', fn: closePanel }]); }
function buyCar(c, cash) { const trade = S.car ? P.carById(S.car.spec).price * .45 : 0; const full = S.money + trade >= c.price; const down = full ? c.price - trade : c.price * .1;
  Sim.pay(Math.max(0, down), `${c.brand} ${c.model}${full ? '' : ' (down payment)'}`); S.car = { spec: c.id, color: [0xd62828, 0xe8e8e8, 0x1d3557, 0x111111, 0x6c757d][(Math.random() * 5) | 0], fuel: 1, damage: 0 }; if (!full && !cash) { S.car.loan = Math.round((c.price * .9 - trade) / 60 * 1.07); S.car.loanLeft = 60; }
  const L = interior.lot; S.car.x = L.door.x + L.door.nx * 7; S.car.z = L.door.z + L.door.nz * 7; S.car.rot = Math.atan2(L.door.nx, L.door.nz) + Math.PI / 2; spawnOwnCar(); notify(`It's yours: ${c.brand} ${c.model}. Parked out front.${S.car.loan ? ' ' + Sim.fmtMoney(S.car.loan) + '/mo for 60 months, plus insurance.' : ''}`, 'gold'); }
function lookEditor(hairOnly) { const L = S.look; panel(hairOnly ? 'The chair' : 'Create-a-Style', 'Changes show on your body in the world.', [{ label: 'Done', fn: () => { scene.remove(player.g); interior?.scene.remove(player.g); P.disposeBody(player.g); player.g = P.makeHuman(S.look); (interior ? interior.scene : scene).add(player.g); setMaskVisual(); refreshGunHand(); closePanel(); } }],
  `<div class="chips" style="margin-bottom:10px">${['short', 'long', 'buzz', 'bun', 'curly', 'none'].map(h => `<button class="chip ${L.hairStyle === h ? 'on' : ''}" data-h="${h}">${h}</button>`).join('')}</div>
   <div class="swatches" style="margin-bottom:12px">${P.PALETTES.HAIR.map(c => `<span class="sw ${L.hair === c ? 'on' : ''}" data-hc="${c}" style="background:${c}"></span>`).join('')}</div>
   ${hairOnly ? '' : `<p>Top <input type="color" id="eTop" value="${L.top}"> Pants <input type="color" id="ePants" value="${L.pants}"> Shoes <input type="color" id="eShoes" value="${L.shoes}"></p>`}`);
  const p = $('panel'); p.querySelectorAll('[data-h]').forEach(b => b.onclick = () => { L.hairStyle = b.dataset.h; p.querySelectorAll('[data-h]').forEach(x => x.classList.toggle('on', x === b)); });
  p.querySelectorAll('[data-hc]').forEach(b => b.onclick = () => { L.hair = b.dataset.hc; p.querySelectorAll('[data-hc]').forEach(x => x.classList.toggle('on', x === b)); });
  for (const [id, k] of [['eTop', 'top'], ['ePants', 'pants'], ['eShoes', 'shoes']]) { const e = $(id); if (e) e.oninput = () => L[k] = e.value; } }

// ---------- Work ----------
// ---------- Your own business: buy it from the owner in the back office, then run it (or pay someone to) ----------
function bizFront(L) { const b = Sim.ownedBiz(L.id); if (b) return bizManage(L, b);
  const val = Sim.bizValue(L), down = Math.round(val * .25), f = Sim.bizForecast({ lot: L.id, rep: 1, followers: 60, price: 'fair', mgr: true });
  panel(L.name, `${M.hoursText(L)} · back office`, [
    { label: 'Ask about work / clock in', fn: () => { closePanel(); workMenu(L); } },
    { label: L.owner != null ? `Talk to ${citizens[L.owner].name}, the owner, about buying` : 'Ask the owner about buying the place', right: Sim.fmtMoney(val), fn: () => { closePanel(); panel(`Buy ${L.name}`, `${L.district} · ${L.owner != null ? citizens[L.owner].name + ' is' : 'the owners are'} asking ${Sim.fmtMoney(val)}`, [
      { label: 'Pay cash', right: Sim.fmtMoney(val), disabled: S.money < val, fn: () => { Sim.pay(val, `Bought ${L.name}`); takeOver(L, val, false); } },
      { label: 'Business loan from Sterling Mutual (25% down)', right: Sim.fmtMoney(down) + ' now', disabled: S.money < down, fn: () => { Sim.pay(down, `Down payment — ${L.name}`); const bal = val - down; S.debts.push({ name: `Business loan — ${L.name}`, bal, min: Math.round(bal / (.7 * 96)) }); takeOver(L, val, true); } },
      { label: 'Not now', fn: closePanel }], `<p class="sub">The books say a place like this clears about <b>${Sim.fmtMoney(Math.round(f.net))}/day</b> with a manager running it at fair prices — more if you work it yourself and build its Loop page, less if nobody minds it. A loan's monthly payment (about ${Sim.fmtMoney(Math.round((val - down) / (.7 * 96)))}) comes out on the 1st with the other bills.</p>`); } },
    { label: 'Close', fn: closePanel }]); }
function takeOver(L, val, loan) { S.biz = S.biz || []; if (L.owner != null) { const o = citizens[L.owner]; o.met = true; o.aff += 12; o.trust += 8; o.role = 'retired'; o.job = `sold ${L.name}`; o.work = -1; L.owner = null; } S.biz.push({ lot: L.id, paid: val, loan, since: Sim.dayIndex(), visit: Sim.dayIndex(), price: 'fair', mgr: true, rep: 1, followers: 40 + (Math.random() * 120 | 0), log: [], total: 0 });
  closePanel(); A.sfx('pass'); notify(`${L.name} is yours. The manager stays on unless you say otherwise.`, 'gold'); Sim.hooks.feed({ who: '@' + L.name.toLowerCase().replace(/[^a-z]/g, ''), text: `Under new ownership. Same doors, come say hi.`, t: S.t }); }
function bizManage(L, b) { const f = Sim.bizForecast(b), val = Sim.bizValue(L, b), wk = (b.log || []).slice(-7).reduce((a, e) => a + e.net, 0), today = b.shiftDay === Sim.dayIndex();
  const P_ = { low: 'Low prices — busy, thin margins, people love you', fair: 'Fair prices', premium: 'Premium prices — fewer customers, fat margins' };
  panel(`${L.name} — yours`, `Reputation ${Math.round(b.rep * 100)} · Loop page ${(b.followers || 0).toLocaleString()} · last 7 days ${wk >= 0 ? '+' : ''}${Sim.fmtMoney(wk)}`, [
    { label: today ? 'You worked the floor today' : 'Work the floor yourself (4 hours)', right: 'sales +15% today', disabled: today, fn: async () => { closePanel(); await skip(240, `Working at ${L.name}…`); b.shiftDay = Sim.dayIndex(); b.visit = b.shiftDay; b.rep = Math.min(1.6, b.rep + .02); Sim.addXp('Social', 3); bumpNeed({ energy: -15, social: 10 }); notify('Regulars like seeing the owner. Sales are up today.', 'gold'); } },
    ...['low', 'fair', 'premium'].map(k => ({ label: (b.price === k ? '● ' : '○ ') + P_[k], fn: () => { b.price = k; closePanel(); bizManage(L, b); } })),
    { label: b.mgr ? 'Let the manager go (you mind it yourself)' : 'Hire a manager', right: b.mgr ? `saves ${Sim.fmtMoney(Sim.MANAGER_WAGE)}/day` : `${Sim.fmtMoney(Sim.MANAGER_WAGE)}/day`, fn: () => { b.mgr = !b.mgr; closePanel(); notify(b.mgr ? 'A manager runs the place day to day now.' : 'It\'s on you now. Stop by at least every few days or the staff coast.', b.mgr ? '' : 'warn'); } },
    { label: 'Post the place on Loop (grows its page)', fn: () => { closePanel(); postLoop(); } },
    { label: 'Sell the business', right: Sim.fmtMoney(Math.round(val * .85)), fn: () => { if (!confirm(`Sell ${L.name} for ${Sim.fmtMoney(Math.round(val * .85))}?`)) return; Sim.earn(Math.round(val * .85), `Sold ${L.name}`); const ln = S.debts.find(d => d.name === `Business loan — ${L.name}`); if (ln) { Sim.pay(Math.min(S.money, Math.round(ln.bal)), 'Loan paid off'); S.debts = S.debts.filter(d => d !== ln); } S.biz = S.biz.filter(x => x !== b); closePanel(); notify(`Sold ${L.name}.`); } },
    { label: 'Ask about work / clock in', fn: () => { closePanel(); workMenu(L); } }, { label: 'Close', fn: closePanel }],
    `<p class="sub">Today's outlook: about <b>${Sim.fmtMoney(Math.round(f.net))}</b> (${Sim.fmtMoney(Math.round(f.rev))} in, ${Sim.fmtMoney(Math.round(f.cost))} out)${f.away ? ' — <span style="color:var(--warn)">nobody\'s minding it, so the staff are coasting</span>' : ''}. Profit lands in your account every night. Worth about ${Sim.fmtMoney(val)}.</p>`); }
function workMenu(L) {
  const mine = S.jobs.find(j => j.venue === L.id); const job = Sim.JOBS.find(j => j.venues.includes(L.type));
  if (mine) { const def = Sim.jobDef(mine); const inWin = Sim.shiftWindow(mine); const done = mine.lastPaid === Sim.dayIndex();
    return panel(def.ladder[mine.level], `${L.name} · ${Sim.fmtMoney(Sim.wageOf(mine))}/hr · shift ${mine.start}:00, ${def.hours}h · ${Sim.isWorkday(mine) ? 'you work today' : 'day off'}`, [
      { label: 'Work it straight', right: `${def.hours}h · base pay`, disabled: !inWin || done, fn: () => { closePanel(); doShift(mine, false); } },
      { label: 'Play the shift (optional minigame)', right: 'skill + faster promotion', disabled: !inWin || done, fn: () => { closePanel(); doShift(mine, true); } },
      { label: 'Quit this job', fn: () => { S.jobs = S.jobs.filter(j => j !== mine); closePanel(); notify('You quit.'); } }, { label: 'Close', fn: closePanel }],
      `<p class="sub">${done ? 'You already worked today.' : inWin ? 'You\'re on time.' : `Clock-in opens 45 minutes before ${mine.start}:00.`} Attendance ${mine.att} · mastery ${mine.mastery.toFixed(1)} · strikes ${mine.misses}/3</p>`); }
  if (!job) return notify('They\'re not hiring.');
  const why = (job.req ? job.req(S) : '') || (job.age && S.age < job.age ? `Age ${job.age}+` : '');
  panel(`${job.title} at ${L.name}`, `${Sim.fmtMoney(job.wage)}/hr · ${job.hours}h shifts · ladder: ${job.ladder.join(' → ')}`, [
    { label: why ? `Requires: ${why}` : S.jobs.length >= 2 ? 'Two jobs is the limit' : 'Apply — interview now', disabled: !!why || S.jobs.length >= 2, fn: async () => { closePanel(); const sc = await runMini('judgment', 'Interview', { pool: 'interview', straight: 'Keep it simple' }); const chance = .45 + (sc ?? .4) * .35 + S.skills.Social * .03 + (S.traits.includes('Charmer') ? .1 : 0) - (S.record.length ? .2 : 0) - S.notoriety * .004; const bad = N.applicationReview(L.id);
      if (Math.random() < chance - bad.pen) { Sim.hire(S, job, L); if (S.jobs.length === 2) notify('Two jobs: more money, less life. The body keeps the books.', 'warn'); } else { N.rejectionLetter(L, bad.who && Math.random() < chance + .2 ? bad.who : null); notify('“We\'ll keep your résumé on file.” Not this time.'); } } }, { label: 'Leave', fn: closePanel }]); }
async function doShift(j, played) { const def = Sim.jobDef(j); let score = 0;
  if (played) { const kind = def.game === 'drive' ? 'timing' : def.game; const pool = def.id; const sc = await runMini(kind, `${def.ladder[j.level]} — ${M.lots[j.venue].name}`, { skill: kind === 'timing' ? (def.id === 'dock' || def.id === 'warehouse' ? S.stats.Strength : S.skills[def.id === 'emt' ? 'Driving' : 'Repair'] + 3) : 0, reps: 6, pool, straight: 'Finish the shift straight' }); if (sc == null) played = false; else score = sc; }
  const h0 = Sim.hourOf(); const lateBy = Math.max(0, h0 - j.start); if (lateBy > .5) { j.misses = Math.max(0, j.misses); notify('You were late. Your manager noticed.', 'warn'); }
  await skip(def.hours * 60, `${def.ladder[j.level]} · ${def.hours}-hour shift`, { moving: true }); bumpNeed({ energy: -def.hours * 3, hunger: -def.hours * 2, fun: played ? 0 : -8 }); Sim.settleShift(j, played, score);
  if (def.id === 'patrol' && played) S.misc.cred = (S.misc.cred || 0) + score; notify(`Shift done. ${played ? `Performance ${Math.round(score * 100)}%. ` : ''}Paid.`, 'gold'); }

// ---------- Talk ----------
function talkNearest() { const np = nearestPerson(); if (!np) return; if (np.role === 'manager' && interior) return workMenu(interior.lot); talkTo(np.cit, np); }
function talkTo(c, body) { if (body && body.flee !== undefined) body.stop = 30; const known = c.met;
  if (N.refusesTalk(c)) { const r = N.rec(c.id); const cost = N.restitutionCost(c); const go = a => () => { const res = Sim.talk(c, a); closePanel(); notify(res.line, 'say'); if (body) body.stop = 0; };
    const opts = r.wrongful ? [{ label: r.proof ? 'Show them the Wire story' : 'Tell them it wasn\'t you', right: 'Social · Honest', fn: go('plead') }] : [{ label: 'Apologize', fn: go('apologize') }, { label: 'Make it right', right: Sim.fmtMoney(cost), disabled: S.money < cost, fn: go('makeright') }];
    if (N.leverage(c)) opts.push({ label: 'Propose a truce', right: N.leverage(c), fn: go('truce') });
    opts.push({ label: 'Pick their pocket', fn: () => { closePanel(); pickpocket(c, body); } }, { label: 'Walk away', fn: () => { closePanel(); if (body) body.stop = 0; } });
    encounterNext('conversation'); return panel(known ? c.name : 'A stranger', `${c.age} · ${c.job}`, opts, `<p class="line">${esc(N.talkLine(c))}</p>`); }
  const meters = `<div class="meter"><span>Affection</span><i><u style="${c.aff >= 0 ? `left:50%;width:${c.aff / 2}%` : `left:${50 + c.aff / 2}%;width:${-c.aff / 2}%`}"></u></i><b>${Math.round(c.aff)}</b></div><div class="meter"><span>Trust</span><i><u style="${c.trust >= 0 ? `left:50%;width:${c.trust / 2}%` : `left:${50 + c.trust / 2}%;width:${-c.trust / 2}%`}"></u></i><b>${Math.round(c.trust)}</b></div>`;
  const sub = known ? `${c.age} · ${c.job}${c.work >= 0 ? ' · ' + M.lots[c.work].name : ''} · ${Sim.relWord(c)} · chemistry ${Sim.chemWord(c)}${c.knowTraits >= 2 ? ' · ' + c.traits.join(', ') : ''}` : `A ${c.age < 30 ? 'young' : c.age < 55 ? '' : 'older'} ${M.lots[c.home].district} local. You don't know them yet.`;
  const go = a => () => { const r = Sim.talk(c, a); closePanel(); talkTo(c, body); $('panel').querySelector('.sub').insertAdjacentHTML('afterend', `<div class="line">${esc(r.line)} <span style="color:var(--mute)">(${r.da >= 0 ? '+' : ''}${Math.round(r.da)} affection, ${r.dt >= 0 ? '+' : ''}${Math.round(r.dt)} trust)</span></div>`); };
  const opts = [{ label: 'Small talk', fn: go('small') }, { label: 'Ask about them', fn: go('ask') }, { label: 'Tell a joke', fn: go('joke') }, { label: 'Compliment', fn: go('compliment') }];
  if (S.age >= 17 && c.age >= 18 && c.id !== S.partner) opts.push({ label: 'Flirt', fn: go('flirt') });
  if (!c.num) opts.push({ label: 'Exchange numbers', fn: go('number') });
  if (c.num && !c.datingYou && c.id !== S.partner && c.spark) opts.push({ label: 'Ask them out', fn: go('date') });
  const yours = c.datingYou || c.partner === Sim.PLAYER; const livesHere = c.home === S.home && S.home >= 0;
  if (yours && !livesHere && c.status !== 'married') opts.push({ label: 'Ask them to move in', fn: go('movein') });
  if (yours && !['engaged', 'married'].includes(c.status)) opts.push({ label: 'Propose', fn: go('propose') });
  if (c.status === 'engaged' && yours) opts.push({ label: 'Get married at the courthouse', right: '$150 licence', fn: go('wed') });
  if (c.num) opts.push({ label: 'Ask to borrow $200', fn: go('borrow') }, { label: 'Ask to crash on their couch', fn: go('crash') });
  if (c.num && !c.owesYou) opts.push({ label: 'Lend them $200 (they owe you $230)', fn: go('lend') });
  if (c.owesYou) opts.push({ label: `Collect the ${Sim.fmtMoney(c.owesYou)} they owe you`, fn: go('collect') });
  if (c.met) opts.push({ label: 'Give them $50', fn: go('gift') }); if (c.num) opts.push({ label: 'Ask for help with money', fn: go('help') });
  if (!interior || !interior.lot || interior.lot.id !== S.home) opts.push({ label: 'Pick their pocket', fn: () => { closePanel(); pickpocket(c, body); } });
  if (interior && interior.lot && REGISTER.has(interior.lot.type) && (interior.staff || []).includes(c)) opts.push({ label: 'Rob the register', right: 'serious crime', fn: () => { closePanel(); robRegister(interior.lot); } });
  if (EM.carryTotal() > 0 && c.age >= 18 && c.role !== 'hustler') opts.push({ label: `Offer them product (${EM.carryTotal()} on you)`, fn: () => { closePanel(); const ks = EM.KINDS.filter(k => EM.carried(k) > 0); if (ks.length === 1) return deal(c, body, ks[0]);
    encounterNext('conversation'); panel('Offer what?', 'What you carry, and what this corner pays for it.', [...ks.map(k => ({ label: `${EM.PRODUCTS[k].name} (${EM.carried(k)})`, right: Sim.fmtMoney(EM.streetPrice(k, M.ZONES[M.zoneAt(...M.toCell(player.x, player.z))]?.wealth ?? .5)), fn: () => { closePanel(); deal(c, body, k); } })), { label: 'Never mind', fn: closePanel }]); } }); // no selling to minors: the option does not exist
  if (c.role === 'hustler') opts.push({ label: 'Ask if they\'re holding', fn: () => { closePanel(); buyFrom(c, body); } });
  if (c.age >= 18 && c.met && (c.role === 'hustler' || c.gang)) opts.push({ label: 'Ask about a piece', fn: () => { closePanel(); streetGuns(c); } });
  if (c.role === 'hustler' && c.age >= 18 && EM.E().connect < 0 && (EM.E().moved >= 15 || S.skills['Street Smarts'] >= 2)) opts.push({ label: 'Ask about real weight', fn: () => { closePanel(); if (c.trust < 25) { c.trust -= 2; return notify('"Real weight? You? Come back when I know you."', 'warn'); }
    const k = EM.introduce(c); if (!k) return notify('"Nobody\'s moving right now."', 'warn'); notify(`${c.name.split(' ')[0]}: "I know somebody. ${k.name} — Iron Reach, the container port, after ten at night. Bring cash. Come alone."`, 'gold'); const PL = EM.port(); if (PL) setGps(PL.door.x, PL.door.z, PL.name); } });
  if (EM.canAsk(c)) opts.push({ label: 'Put them on your crew', fn: () => { closePanel(); const r = EM.recruit(c, player.x, player.z); notify(`${c.name.split(' ')[0]}: ${r.line}${r.ok ? ` They'll work ${r.m.district}. Run your crew from the Burner app.` : ''}`, r.ok ? 'gold' : 'warn'); if (r.ok && !EM.E().stashes.length) setTimeout(() => notify('Crew sell out of a stash. Set one up on the Burner — a spare apartment, or your own home.', 'warn'), 1500); } }); // adults only: canAsk requires 18+
  if (c.owed) opts.push({ label: `Pay back ${Sim.fmtMoney(c.owed)}`, fn: go('repay') }); if (N.live(N.rec(c.id)) && N.rec(c.id).named && !N.rec(c.id).wrongful) { opts.push({ label: 'Apologize', fn: go('apologize') }); const cost = N.restitutionCost(c); if (cost) opts.push({ label: 'Make it right', right: Sim.fmtMoney(cost), disabled: S.money < cost, fn: go('makeright') }); }
  opts.push({ label: 'Insult them', fn: go('insult') }, { label: 'Goodbye', fn: () => { closePanel(); if (body) body.stop = 0; } });
  encounterNext('conversation'); panel(known ? c.name : 'A stranger', sub, opts, meters + (c.mem.length ? `<p class="sub">They remember: ${c.mem.slice(-3).map(m => m.what).join(', ')}.</p>` : '')); }
const reacting = new Set(); // interior people mid-reaction (walkers animate themselves)
function tickFx(dt) { for (const o of reacting) { if (o.ko && o.ko.phase !== 'up') o.ko.stay = !!(o.cit && LF.isDown(o.cit)); if (o.ko) P.stepKO(o, dt); P.animateHuman(o.g, 0, 0, dt, o.pose); if (!o.ko && !o.g.userData.act && o.pose !== 'fight') reacting.delete(o); } }
async function punchOfficer(w) { const c = w.cit, ang = Math.atan2(w.g.position.x - player.x, w.g.position.z - player.z); player.rot = ang; player.lock = .5; lastMeleeAt = simNow; P.playAct(player.g, 'punch'); await simWait(.17);
  if (w.ko || !walkers.list.includes(w)) return; A.sfx('bad'); shake = .35;
  const now = S.t; c.hurt = Math.max(0, (c.hurt || 0) - Math.max(0, now - (c.hurtT || now)) / 120) + 1.4 * (1 + S.stats.Strength * .08); c.hurtT = now; c.hurtN = (c.hurtN || 0) + 1;
  if (c.hurt >= 6.5) { c.hurt = 0; return koOfficer(w); }
  P.playAct(w.g, 'flinch'); w.g.rotation.y = ang + Math.PI; w.rot = ang + Math.PI; if (!w.ctl) { w.off = { x: (w.off?.x || 0) + Math.sin(ang) * .6, z: (w.off?.z || 0) + Math.cos(ang) * .6 }; }
  const r = Sim.crime('Assaulting a police officer', 3, crimeCtx('the street', { victim: c.id, cop: { w, stun: .7, why: 'assault' } }));
  LF.injure(c, { kind: 'blunt', ko: false, by: 'player', inc: r.inc, x: w.g.position.x, z: w.g.position.z }); LF.victimDecides(c, r.inc, { saw: true, kind: 'assault-ko' });
  if (chase && chase.w === w) chase.stun = Math.max(chase.stun, .7); Sim.makeNemesis(c, 'you assaulted them on duty', 3, { injured: false });
  notify(`Officer ${surname(c)} staggers back. “You just assaulted a police officer!”`, 'bad'); }
async function punch() { const np = nearestPerson(); if (!np || np.ko || player.ko || P.busy(player.g)) return; const c = np.cit, vg = np.g, isW = walkers.list.includes(np);
  if (isW && np.cop) return punchOfficer(np);
  const ang = Math.atan2(vg.position.x - player.x, vg.position.z - player.z), bx = Math.sin(ang), bz = Math.cos(ang); player.rot = ang; player.lock = .5; lastMeleeAt = simNow;
  const face = () => { const r = ang + Math.PI; vg.rotation.y = r; if (isW) np.face = { r, t: 2.5 }; }; if (!isW) reacting.add(np);
  const pushBack = m => { if (isW) np.off = { x: (np.off?.x || 0) + bx * m, z: (np.off?.z || 0) + bz * m }; else { vg.position.x += bx * m * .5; vg.position.z += bz * m * .5; } };
  const land = async (down, opts) => { await simWait(.17); face(); A.sfx('bad'); shake = .35; if (down) P.knock(np, bx * (isW ? 2.4 : 1.2), bz * (isW ? 2.4 : 1.2), 1.4, opts); else { P.playAct(vg, 'flinch'); pushBack(.7); if (isW) np.stop = .7; } };
  const fights = ['Hothead', 'Bruiser', 'Protector', 'Wildcard', 'Stoic'].includes(c.profile); const r = Sim.crime(c.hurtN >= 2 ? 'Aggravated assault' : 'Assault', c.hurtN >= 2 ? 3 : 2, crimeCtx('the street', { victim: c.id }));
  const hurtLF = ko => { const wp = worldPos(); LF.injure(c, { kind: 'blunt', ko, by: 'player', inc: r.inc, x: wp.x, z: wp.z }); if (interior && c.down) { c.down.lot = interior.lot.id; c.down.lx = vg.position.x; c.down.lz = vg.position.z; }
    if (ko) { const cs = S.cases.find(x => x.id === r.id); if (cs && !cs.closed && cs.sev < 3) { cs.sev = 3; cs.kind = 'Aggravated assault'; } } // a knockout is a serious injury: the charge goes up with it
    if (ko) LF.perceive({ kind: 'assault-ko', x: interior ? player.x : wp.x, z: interior ? player.z : wp.z, inc: r.inc, actor: 'player', victim: c.id, sight: 34, loud: 16, again: true, escalate: true, what: 'someone knocked out', indoor: !!interior });
    else if (!c.vDecided || c.vDecided !== r.inc) { c.vDecided = r.inc; LF.victimDecides(c, r.inc, { saw: true, knows: !!c.met, repeat: c.hurtN > 1, kind: 'assault' }); } };
  // damage adds up: every landed punch counts, and enough of it puts a person out cold (it fades over a few hours)
  const tough = 5 + (['Bruiser', 'Stoic'].includes(c.profile) ? 2 : 0) + (c.age >= 60 ? -1.5 : 0);
  const hit = n => { const now = S.t; c.hurt = Math.max(0, (c.hurt || 0) - Math.max(0, now - (c.hurtT || now)) / 120) + n * (1 + S.stats.Strength * .08); c.hurtT = now; c.hurtN = (c.hurtN || 0) + 1; return c.hurt >= tough; };
  const outCold = async () => { hurtLF(true); await land(true, { spin: -3.6, down: 3 }); c.injured = true; c.hurt = 0; if (isW) later(31, () => { if (walkers.list.includes(np) && !np.ko) np.flee = 10; });
    Sim.makeNemesis(c, 'you knocked them out', 3, { injured: true }); c.aff -= 50; c.trust -= 50; notify(`${c.name} is out cold.${r.seen ? ' People saw.' : ''}`, 'bad'); };
  if (!fights) { P.playAct(player.g, 'punch'); const down = Math.random() < .3 + S.stats.Strength * .05; if (hit(down ? 2.2 : 1.4)) return outCold(); hurtLF(false); await land(down, { spin: -3.3, down: 2.6 });
    if (isW) later(down ? 4.2 : .65, () => { if (walkers.list.includes(np) && !np.ko) np.flee = 8; }); c.aff -= 30; c.trust -= 35; Sim.makeNemesis(c, 'you hit them', 2, { injured: true });
    return notify(`${c.name} ${down ? 'hits the pavement' : 'stumbles back'} and runs.${r.seen ? ' People saw.' : ''}`, 'warn'); }
  // they square up: both take a stance while the brawl plays out
  P.playAct(player.g, 'punch'); await land(false); const oldPose = np.pose; await simWait(.35);
  // the square-up only happens if the moment still holds: same person, still close and standing, nothing else on screen
  const still = () => mode === 'play' && !mgActive && !player.ko && !np.ko && (!isW || walkers.list.includes(np)) && $('panel').classList.contains('hide') && Math.hypot(vg.position.x - player.x, vg.position.z - player.z) < 3;
  if (!still()) { if (isW && np.stop > 0) np.stop = 0; return; }
  face(); np.pose = 'fight'; player.pose = 'fight'; if (isW) np.stop = 999;
  const sc = await runMini('timing', `${c.name} squares up`, { skill: S.skills['Hand-to-Hand'] + S.stats.Strength / 2 - 1, reps: 3, straight: 'Brawl it out' }); const won = (sc ?? .4) > .5 + (c.profile === 'Bruiser' ? .15 : 0);
  np.pose = oldPose; player.pose = null; if (isW) np.stop = 0; Sim.addXp('Hand-to-Hand', 4);
  if (won) { P.playAct(player.g, 'punch'); if (hit(2 + (sc ?? .5) * 3)) { await outCold(); return; } hurtLF(false); await land(true, { spin: -3.6, down: 4.5 }); notify(`${c.name} goes down. This won't be forgotten.`, 'warn'); }
  else { face(); P.playAct(vg, 'punch'); await simWait(.17); A.sfx('bad'); shake = .6; P.knock(player, -bx * 1.8, -bz * 1.8, 1.2, { spin: -3.4, down: 1.8 }); S.injury += 1; S.stats.Condition = Math.max(0, S.stats.Condition - 2); notify('They put you on the ground. You\'re hurt — clinics are free.', 'bad'); if (isW) later(1.4, () => { np.flee = 4; }); }
  c.aff -= 40; c.trust -= 40; Sim.makeNemesis(c, won ? 'you beat them in a fight' : 'you started a fight', won ? 3 : 2, { injured: won }); }

// ---------- Guns (doc §31 roster, §15 gunplay) ----------
// R / Gun / d-pad up draws and cycles; Q, left mouse, Shoot, RB or RT fires (hold for automatic). Aim is soft: the
// person nearest the middle of the screen, in range and in sight, is the target. Where a round lands decides what it
// does. Every shot is a witness event; police answer what they see; people in the colors may shoot back.
let fireHeld = false, fireWas = false, fireCd = 0, reloadT = 0, aimTarget = null, lastFireAt = -1e9, lastShotsCase = -1e9, flashT = 0, brandishT = 0;
const shooters = []; // NPCs firing at you: { w, cop, t, cd }
const flashL = new THREE.PointLight(0xffc27a, 0, 10, 2); scene.add(flashL);
const tracerGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]);
const tracer = new THREE.Line(tracerGeo, new THREE.LineBasicMaterial({ color: 0xffe2a8, transparent: true, opacity: 0 })); tracer.frustumCulled = false; scene.add(tracer);
const bloodMat = new THREE.MeshStandardMaterial({ color: 0x3d0505, roughness: .2, transparent: true, opacity: .9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
const bloodPools = []; const _mz = new THREE.Vector3(), _mz2 = new THREE.Vector3(), _lp = new THREE.Vector3();
function gunTargets() { return interior ? interior.people.filter(p => p.cit) : walkers.list; }
function aimRotation() { return aimTarget ? Math.atan2(aimTarget.g.position.x - player.x, aimTarget.g.position.z - player.z) : yaw + Math.PI; }
function losClear(x0, z0, x1, z1) { if (interior) return true; const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 2); for (let i = 1; i < n; i++) { const f = i / n; if (inBuilding(x0 + (x1 - x0) * f, z0 + (z1 - z0) * f)) return false; } return true; }
function pickAim() { const o = GN.drawn(); if (!o) return null; const g = GN.spec(o), fwd = yaw + Math.PI; let best = null, bs = 1e9;
  for (const t of gunTargets()) { if (!t.g || t.ko || !t.cit || t.cit.alive === false || t.cit.age < 18) continue; // children are never targets
    const dx = t.g.position.x - player.x, dz = t.g.position.z - player.z, d = Math.hypot(dx, dz); if (d > g.range || d < .3) continue;
    let a = Math.atan2(dx, dz) - fwd; a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); if (a > .5) continue; if (!losClear(player.x, player.z, t.g.position.x, t.g.position.z)) continue;
    const sc = a * 30 + d * .6; if (sc < bs) { bs = sc; best = t; } } return best; }
function refreshGunHand() { if (!player) return; const o = GN.drawn(); if (o) { GN.holdGun(player.g, o.id); player.pose = GN.spec(o).two ? 'aim2' : 'aim'; } else { GN.dropGun(player.g); if (player.pose === 'aim' || player.pose === 'aim2') player.pose = null; } updateGunHud(); }
function cycleGun() { if (!player || driving || player.ko || mode !== 'play') return; if (!GN.has()) return notify('You don\'t carry a gun. Gun stores sell them on a licence; the street sells them without one.');
  S.gunSel = S.gunSel + 1 >= S.guns.length ? -1 : S.gunSel + 1; const o = GN.drawn(); if (o && o.loaded === 0) GN.reload(o); refreshGunHand();
  if (o) { const g = GN.spec(o); notify(`${g.name}. ${o.loaded} loaded, ${S.ammo[g.cal] || 0} spare.`); } else notify('Gun put away.'); }
function updateGunHud() { const o = GN.drawn(), on = !!o && !driving && mode === 'play'; $('reticle').style.display = on ? '' : 'none'; if (!on) $('lockMark').style.display = 'none';
  $('gunHud').style.display = on ? '' : 'none'; if (on) { const g = GN.spec(o); $('gunHud').innerHTML = `${esc(g.name)}<br><b>${o.loaded}</b> / ${S.ammo[g.cal] || 0}${reloadT > 0 ? ' · reloading' : ''}`; }
  $('tGun').style.display = GN.has() ? '' : 'none'; $('tFight').textContent = on ? 'Shoot' : 'Fight'; }
function tryFire(dt) { fireCd -= dt; const o = GN.drawn();
  if (reloadT > 0) { reloadT -= dt; if (reloadT <= 0 && o) { GN.reload(o); updateGunHud(); } }
  if (!o || driving || player.ko) { fireWas = fireHeld; return; } const g = GN.spec(o);
  const press = fireHeld && (!fireWas || g.auto); fireWas = fireHeld; if (!press || fireCd > 0 || reloadT > 0 || !$('panel').classList.contains('hide') || mgActive) return;
  if (o.loaded <= 0) { if ((S.ammo[g.cal] || 0) > 0) { reloadT = g.two ? 2.2 : 1.4; updateGunHud(); } else { A.dryFire(); fireCd = .5; notify(`Out of ${g.cal}. Gun stores sell it by the box.`, 'warn'); } return; }
  o.loaded--; fireCd = g.rof; lastFireAt = simNow; shoot(g, o); if (o.loaded === 0 && (S.ammo[g.cal] || 0) > 0) reloadT = g.two ? 2.2 : 1.4; updateGunHud(); }
function flashAt(p, k) { const sc = interior ? interior.scene : scene; if (flashL.parent !== sc) sc.add(flashL); if (tracer.parent !== sc) sc.add(tracer); flashL.position.copy(p); flashL.intensity = 45 * k; flashT = .06; }
function tracerTo(a, b) { const P3 = tracerGeo.attributes.position; P3.setXYZ(0, a.x, a.y, a.z); P3.setXYZ(1, b.x, b.y, b.z); P3.needsUpdate = true; tracer.material.opacity = .85; }
function shoot(g, o) { const t = aimTarget; player.rot = aimRotation(); player.g.rotation.y = player.rot; player.g.updateMatrixWorld(true);
  const mz = GN.muzzleWorld(player.g, _mz) || _mz.set(player.x, 1.35, player.z); flashAt(mz, g.loud); shake = Math.max(shake, .1 * g.loud); A.gunshot(g.loud, 0); Sim.addXp('Marksmanship', .4);
  let res = { hit: false }, end;
  if (t) { const d = Math.hypot(t.g.position.x - player.x, t.g.position.z - player.z), moving = (t.cur || 0) > .6 || (t.flee || 0) > 0;
    res = GN.resolve(g, S.skills.Marksmanship || 0, d, moving || player.spd > 1.2, S.intox || 0); const H = t.g.scale.y;
    end = new THREE.Vector3(t.g.position.x + (res.hit ? 0 : (Math.random() - .5) * 1.8), res.hit ? (res.zone === 'head' ? 1.62 : res.zone === 'torso' ? 1.25 : .75) * H : .3 + Math.random() * 1.5, t.g.position.z + (res.hit ? 0 : (Math.random() - .5) * 1.8)); }
  else { const f = yaw + Math.PI, r = Math.min(g.range, 60); end = new THREE.Vector3(mz.x + Math.sin(f) * r, Math.max(0, mz.y - .25), mz.z + Math.cos(f) * r); }
  tracerTo(mz, end); if (t && res.hit) wound(t, res); gunNoise(player.x, player.z, g, t && res.hit); }
function wound(t, res) { const c = t.cit, isW = walkers.list.includes(t); if (!isW) reacting.add(t);
  c.shot = (c.shot || 0) + res.dmg; const dx = t.g.position.x - player.x, dz = t.g.position.z - player.z, dl = Math.hypot(dx, dz) || 1, bx = dx / dl, bz = dz / dl;
  const fatal = c.shot >= 4.5 || (res.zone === 'head' && res.dmg >= 3.5), down = fatal || c.shot >= 2; c.injured = true; c.aff -= 80; c.trust -= 80;
  if (down) { if (isW) { t.stop = 0; t.flee = 0; t.pose = null; t.goal = null; } P.knock(t, bx * 1.4, bz * 1.4, .5, { spin: -3.2, down: 4 }); blood(t); }
  else { P.playAct(t.g, 'flinch'); if (isW) { t.flee = 14; t.stop = 0; t.pose = null; } }
  const cop = !!t.cop, kind = fatal ? (cop ? 'Murder of a police officer' : 'Homicide') : (cop ? 'Shooting a police officer' : 'Aggravated assault with a firearm');
  const r = Sim.crime(kind, fatal ? 5 : 4, crimeCtx('the street', { victim: c.id, weapon: true }));
  { const wp = interior ? worldPos() : t.g.position; /* where the body lies, not where the shooter stands */ LF.injure(c, { kind: 'gunshot', zone: res.zone, dmg: fatal ? 9 : c.shot, fatal, by: 'player', inc: r.inc, x: wp.x, z: wp.z }); if (interior && c.down) { c.down.lot = interior.lot.id; c.down.lx = t.g.position.x; c.down.lz = t.g.position.z; } if (down && !fatal) LF.incapacitate(c); if (fatal && t.ko) t.ko.dead = true; } if (cop) { const cc = S.cases.find(x => x.id === r.id); if (cc) Sim.addEvidence(cc, 6, 'officer shot'); } if (chase) chase.armed = true;
  if (!fatal) Sim.makeNemesis(c, cop ? 'you shot them on duty' : 'you shot them', 4, { injured: true });
  if (chase && down && (chase.w === t || chase.backup.includes(t))) dropFromChase(t); const sh = shooters.find(s => s.w === t); if (sh && down) sh.t = 999;
  notify(fatal ? `${c.name} is dead.` : down ? `${c.name} is down, bleeding. They need a hospital.` : `You hit ${c.name} in the ${res.zone === 'limb' ? 'arm' : res.zone}. They run.`, 'bad'); }
function blood(t) { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 24), bloodMat); m.rotation.x = -Math.PI / 2; m.scale.setScalar(.05); const sc = interior ? interior.scene : scene;
  m.position.set(t.g.position.x, (interior ? .012 : .155), t.g.position.z); sc.add(m); bloodPools.push({ m, t: 0, body: t, sc }); if (bloodPools.length > 14) { const b = bloodPools.shift(); b.sc.remove(b.m); } }
function tickBlood(dt) { for (let i = bloodPools.length - 1; i >= 0; i--) { const b = bloodPools[i]; b.t += dt; b.m.scale.setScalar(.05 + Math.min(1, b.t / 14) * .7); if (b.body && b.body.ko) { b.m.position.x = b.body.ko.cx; b.m.position.z = b.body.ko.cz; }
    if (b.sc === scene && Math.hypot(b.m.position.x - player.x, b.m.position.z - player.z) > 220) { scene.remove(b.m); bloodPools.splice(i, 1); } } }
// what a gunshot does to the street: people run; police come; people in the colors may answer
function gunNoise(x, z, g, hit) { const R = 90 * g.loud;
  for (const w of walkers.list) { if (w.ko || (w.ctl && !w.cop)) continue; const d = Math.hypot(w.g.position.x - x, w.g.position.z - z); if (d > R) continue;
    if (w.cop) { if (d < 70) copEngage(w); continue; } const c = w.cit;
    if (c.gang && c.age >= 18 && d < 40 && ['Hothead', 'Bruiser', 'Wildcard', 'Protector'].includes(c.profile) && !shooters.some(s => s.w === w) && Math.random() < .55 && startShooter(w, false)) continue;
    if (!shooters.some(s => s.w === w)) { w.flee = 10 + Math.random() * 6; w.stop = 0; w.pose = null; } }
  if (interior) for (const p of interior.people) if (!p.ko) P.playAct(p.g, 'flinch');
  if (!hit && simNow - lastShotsCase > 25) { lastShotsCase = simNow; Sim.crime('Shots fired', 3, crimeCtx('the street')); if (chase) chase.armed = true; } }
// ---------- NPC combat (Phase 3 §4): a shot needs a person who is here, awake, able, on their feet and holding a gun they own ----------
// combatOK is the one gate every NPC attack passes: it is checked when combat starts, every frame it continues, and again
// for the shot itself. A person who goes down, is loaded into an ambulance, leaves the world, is hurt on duty, or no
// longer carries a gun stops at once: the gun model comes off their hand and stays in their inventory (it can be looted).
const combatOK = w => { const c = w && w.cit; return !!c && walkers.list.includes(w) && !w.ko && !!w.g.parent && c.alive !== false && LF.canAct(c) && !(c.duty && c.duty.state === 'injured') && !!LF.sidearm(c) && !interior; };
function startShooter(w, cop) { if (!combatOK(w) || shooters.some(s => s.w === w)) return false; if (!GN.holdGun(w.g, LF.sidearm(w.cit))) return false; shooters.push({ w, cop, t: 0, cd: .7 + Math.random() * .9 }); return true; }
function copEngage(w) { if (!combatOK(w)) return; if (chase && chase.w === w) chase.armed = true; startShooter(w, true); }
// stand someone down: no more attacks scheduled, the gun goes back in the holster/pocket, the aim pose ends
function standDown(s) { const w = s.w; GN.dropGun(w.g); if (walkers.list.includes(w) && !w.ko) { w.pose = null; w.stop = 0; if (!s.cop) w.flee = 8; } }
function clearShooters() { for (const s of shooters) standDown(s); shooters.length = 0; }
function updateShooters(dt) { for (let i = shooters.length - 1; i >= 0; i--) { const s = shooters[i], w = s.w; s.t += dt; s.cd -= dt;
    if (!combatOK(w) || !w.g.userData.gun || s.t > (s.cop ? 90 : 25)) { standDown(s); shooters.splice(i, 1); continue; }
    const tx = driving ? driving.mesh.position.x : player.x, tz = driving ? driving.mesh.position.z : player.z, dx = tx - w.g.position.x, dz = tz - w.g.position.z, d = Math.hypot(dx, dz);
    if (!w.ctl) { w.stop = 1.5; w.face = { r: Math.atan2(dx, dz), t: 1 }; } w.pose = 'aim';
    const threat = !s.cop || GN.drawn() || simNow - lastFireAt < 5; // police hold fire once your gun is away
    if (s.cd <= 0 && threat && d < 48 && losClear(w.g.position.x, w.g.position.z, tx, tz)) { s.cd = (s.cop ? 1 : 1.4) + Math.random() * .9; npcShot(w, d, tx, tz); } } }
let ghostShots = 0, orphanCtl = 0; // shots refused at the trigger (owner not fit, or the muzzle not on the owner's body): should stay 0
function npcShot(w, d, tx, tz) { if (!combatOK(w)) { ghostShots++; return; } w.g.updateMatrixWorld(true); const mz = GN.muzzleWorld(w.g, _mz2);
  // the shot comes out of the gun in this person's hand, or not at all: no fallback point, no muzzle away from the body
  if (!mz || Math.hypot(mz.x - w.g.position.x, mz.z - w.g.position.z) > 1.6) { ghostShots++; return; } flashAt(mz, .8); A.gunshot(1, d);
  const p = Math.max(.04, (w.cop ? .3 : .2) * (1 - d / 55)) * (!driving && player.spd > 3 ? .6 : 1) * (driving ? .5 : 1), hit = Math.random() < p;
  tracerTo(mz, new THREE.Vector3(tx + (hit ? 0 : (Math.random() - .5) * 2.4), hit ? 1.2 : .2 + Math.random() * 1.6, tz + (hit ? 0 : (Math.random() - .5) * 2.4))); if (hit) playerShot(w); }
function playerShot(w) { const dmg = .9 + Math.random() * .9; S.injury += dmg; S.stats.Condition = Math.max(0, S.stats.Condition - dmg * 2); shake = .7; A.sfx('bad');
  $('hurtFx').style.opacity = 1; setTimeout(() => $('hurtFx').style.opacity = 0, 450); if (driving) driving.data.damage = (driving.data.damage || 0) + .15;
  if (S.injury >= 4.5) { for (const s of shooters) s.t = 999; notify('You\'re hit badly. Everything goes grey.', 'bad'); const main = chase && chase.cs.length ? chase.cs.reduce((a, b) => b.sev > a.sev ? b : a) : null;
    if (main) { endChase('caught'); S.injury = 1.5; arrest(main); } else collapse(); return; }
  if (!driving && Math.random() < .3) P.knock(player, 0, 0, .6, { spin: -2.4, down: 1.4 }); notify(w.cop ? 'You\'re hit. The officer is firing.' : 'You\'re hit.', 'bad'); }
function gunFrame(dt) { if (driving && S.gunSel >= 0) { S.gunSel = -1; refreshGunHand(); }
  aimTarget = GN.drawn() && !driving ? pickAim() : null; tryFire(dt);
  if (flashT > 0) { flashT -= dt; if (flashT <= 0) flashL.intensity = 0; } if (tracer.material.opacity > 0) tracer.material.opacity = Math.max(0, tracer.material.opacity - dt * 9);
  if (!interior) updateShooters(dt); else if (shooters.length) clearShooters(); tickBlood(dt); // inside, the street's gunfight stands down
  const lm = $('lockMark'); if (aimTarget) { _lp.set(aimTarget.g.position.x, 1.3 * aimTarget.g.scale.y, aimTarget.g.position.z).project(camera); if (_lp.z < 1) { lm.style.display = ''; lm.style.left = ((_lp.x + 1) / 2 * innerWidth) + 'px'; lm.style.top = ((1 - _lp.y) / 2 * innerHeight) + 'px'; } else lm.style.display = 'none'; } else lm.style.display = 'none';
  // a drawn gun in public: people back away; an officer who sees it acts
  brandishT -= dt; if (GN.drawn() && !interior && brandishT <= 0) { brandishT = 1.5;
    for (const w of walkers.list) if (!w.cop && !w.ko && !w.ctl && !shooters.some(s => s.w === w) && Math.hypot(w.g.position.x - player.x, w.g.position.z - player.z) < 14) { w.flee = 6; w.stop = 0; }
    const cop = !chase && nearestCop(player.x, player.z, 30); const cpx = cop && (cop.w ? cop.w.g.position.x : cop.car.x), cpz = cop && (cop.w ? cop.w.g.position.z : cop.car.z); /* an officer on foot or a patrol car */ if (cop && losClear(cpx, cpz, player.x, player.z)) { const bad = GN.unlicensed(GN.drawn(), Sim.dayIndex()); Sim.crime(bad ? 'Unlicensed firearm' : 'Brandishing a firearm', 2, crimeCtx('the street')); if (chase) chase.armed = true; } } }
// counters: a gun store sells the legal tiers on the licences you hold; a pawn shop sells used, on the same check
function gunCounter(L, used) { const day = Sim.dayIndex(), o = [];
  if (!used) { if (!S.lic.sport) o.push({ label: 'Sporting licence (shotguns, hunting rifles)', right: '$45', disabled: S.money < 45, fn: () => { Sim.pay(45, 'Sporting licence'); S.lic.sport = true; notify('Licensed for sporting shotguns and rifles.'); gunCounter(L, used); } });
    if (!S.lic.long) o.push({ label: 'Long-gun licence · background check', right: '$95', disabled: S.money < 95, fn: () => { const c = GN.check(); if (!c.ok) { closePanel(); return notify(c.why, 'warn'); } Sim.pay(95, 'Long-gun licence'); S.lic.long = true; S.lic.sport = true; notify('The check clears. Carbines and rifles are yours to buy.'); gunCounter(L, used); } });
    if (!GN.licensed('hand', day)) o.push({ label: S.lic.hand ? `Handgun permit: ready in ${S.lic.hand.ready - day} day${S.lic.hand.ready - day === 1 ? '' : 's'}` : 'Handgun permits are issued at any police precinct', disabled: true, fn: () => {} }); }
  const pool = used ? [['g19', 360], ['j642', 330], ['m500', 290], ['m29', 780]] : GN.GUNS.filter(g => g.tier !== 'black').map(g => [g.id, g.price]);
  for (const [id, price] of pool) { const g = GN.byId(id), ok = GN.licensed(g.tier, day);
    o.push({ label: `${g.name} · ${g.cls}, ${g.cal}`, right: ok ? Sim.fmtMoney(price) : 'needs ' + GN.TIER[g.tier], disabled: !ok || S.money < price, fn: () => { Sim.pay(price, g.name + ' — ' + L.name); GN.give(id, { cond: used ? .75 : 1, hist: used && Math.random() < .3 }); closePanel(); notify(`${g.name} is yours.${used ? ' Second-hand — no telling where it\'s been.' : ''} Buy ammunition, then R (or Gun) to draw.`, 'ok'); updateGunHud(); } }); }
  if (!used) for (const cal of [...new Set(GN.GUNS.filter(g => g.tier !== 'black').map(g => g.cal))]) { const [n, pr] = GN.AMMO[cal]; const any = S.lic.sport || S.lic.long || GN.licensed('hand', day);
    o.push({ label: `Ammunition · ${cal} × ${n}`, right: any ? Sim.fmtMoney(pr) : 'needs a licence', disabled: !any || S.money < pr, fn: () => { Sim.pay(pr, cal + ' ammunition'); GN.addAmmo(cal, n); notify(`${n} rounds of ${cal}. ${S.ammo[cal]} in all.`); updateGunHud(); } }); }
  o.push({ label: 'Leave', fn: closePanel }); panel(L.name, used ? 'Used guns: the same counter check, cheaper, and no telling where they\'ve been.' : 'The counter checks your licences. No record is kept of the sale.', o); }
// the street: no counter, no check, no paperwork — and a gun with a past you can't see
function streetGuns(c) { if (c.trust < 30) { c.trust -= 2; return notify('"A piece? I don\'t know you like that."', 'warn'); }
  const deep = c.gang && (c.trust >= 50 || S.skills['Street Smarts'] >= 3); const list = [['g19', 750, .45], ['j642', 480, .3], ...(c.gang ? [['akm', 1900, .5]] : []), ...(deep ? [['mp5', 3400, .3]] : [])];
  const o = list.map(([id, price, hist]) => { const g = GN.byId(id); return { label: `${g.name} · ${g.cal}`, right: Sim.fmtMoney(price), disabled: S.money < price, fn: () => { Sim.pay(price, 'Cash'); GN.give(id, { street: true, hist: Math.random() < hist, cond: .7 + Math.random() * .25, loaded: Math.min(g.mag, 8) }); Sim.crime('Illegal firearm purchase', 2, crimeCtx('the street')); closePanel(); notify(`${g.name}. No paperwork — and no telling what it's done.`, 'warn'); updateGunHud(); } }; });
  o.push({ label: 'Box of 9mm, no questions', right: '$40', disabled: S.money < 40, fn: () => { Sim.pay(40, 'Cash'); GN.addAmmo('9mm', 50); closePanel(); notify('Fifty rounds of 9mm.'); updateGunHud(); } });
  if (c.gang) o.push({ label: 'Box of 7.62, no questions', right: '$55', disabled: S.money < 55, fn: () => { Sim.pay(55, 'Cash'); GN.addAmmo('7.62×39', 40); closePanel(); notify('Forty rounds of 7.62.'); updateGunHud(); } });
  o.push({ label: 'Never mind', fn: closePanel }); panel(c.name, '"What you need it for is your business. Cash only."', o); }

// ---------- Crime: cars ----------
async function pickpocket(c, body) { const sk = S.skills['Street Smarts'] + S.stats.Agility / 3; const sc = await runMini('lockpick', `Lift ${c.met ? c.name.split(' ')[0] + "'s" : 'their'} wallet`, { skill: sk - 1, reps: 2 }); if (sc == null) return;
  const r = Sim.crime('Pickpocketing', 1, crimeCtx('the street')); Sim.addXp('Street Smarts', 2);
  if (sc >= .5 && !(r.seen && Math.random() < .35)) { const [zr, zc] = M.toCell(player.x, player.z); const wl = M.ZONES[M.zoneAt(zr, zc)]?.wealth || .5; const take = Math.round(12 + Math.random() * 55 * (1 + wl * 2) * (1 + (c.wealth || .3)));
    Sim.earn(take, 'Lifted a wallet'); return notify(`${Sim.fmtMoney(take)} lighter, and they never felt it.${r.seen ? ' Someone else might have.' : ''}`, r.seen ? 'warn' : ''); }
  c.aff -= 25; c.trust -= 35; Sim.makeNemesis(c, 'you tried to rob them', 2); if (body && body.flee !== undefined) body.flee = 6; notify(`${c.met ? c.name.split(' ')[0] : 'They'} grab your wrist. "Are you serious?"`, 'bad'); }
function useProduct(k, fromCarry) { if (fromCarry) EM.addCarry(k, -1); const r = EM.use(k); bumpNeed({ fun: r.fun, energy: r.energy, social: r.social });
  const L = { weed: ['It\'s what they said it was. This time.', 'Stronger than they said. The street\'s bag is a guess.'], pills: ['Warm and slow. The edges go soft.', 'That was more than one pill\'s worth.'], powder: ['Sharp, bright, talkative. It won\'t last.', 'Your heart is going fast. That bag was strong.'], rock: ['A rush, then the floor comes up to meet you. You want another already.', 'Too much, too fast.'] }[k];
  if (r.over) { notify('Too much. Your chest is tight and the street is tilting.', 'bad'); later(2.5, () => collapse()); return; }
  notify(L[r.strong ? 1 : 0], r.strong ? 'warn' : ''); }
// buying on the street: a person with a price, not a vending machine (doc §42)
function buyFrom(c, body) { if (S.age < 18) return notify('"You\'re a kid. Go home."', 'warn');
  const open = c.trust > 15 || S.skills['Street Smarts'] >= 1 || (S.misc.boughtFrom || []).includes(c.id) || Math.random() < .55; if (!open) { c.trust -= 3; return notify('"I don\'t know what you\'re talking about." They don\'t know you.', 'warn'); }
  const [zr, zc] = M.toCell(player.x, player.z); const cheap = (M.ZONES[M.zoneAt(zr, zc)]?.wealth || .4) < .4; const bag = cheap ? 20 : 30, five = cheap ? 110 : 140;
  const done = () => { S.misc.boughtFrom = [...new Set([...(S.misc.boughtFrom || []), c.id])].slice(-20); c.met = true; c.trust += 3; Sim.crime('Buying on the street', 1, crimeCtx('the street')); closePanel(); };
  panel(c.met ? c.name : 'Somebody', `"What you need?"`, [
    { label: 'A bag for yourself', right: Sim.fmtMoney(bag), disabled: S.money < bag, fn: () => { Sim.pay(bag, 'Street buy'); done(); const k = .4 + Math.random() * .9; S.intox += k; bumpNeed({ fun: 12 + k * 10, energy: -5 }); notify(k > 1 ? 'Stronger than they said. The street\'s bag is a guess.' : 'It\'s what they said it was. This time.'); } },
    { label: 'Five to move yourself', right: Sim.fmtMoney(five), disabled: S.money < five, fn: () => { Sim.pay(five, 'Street buy (weight)'); done(); S.misc.stash = (S.misc.stash || 0) + 5; notify('Five packages. Sell them by talking to people — but whose corner you work matters.', 'warn'); } },
    ...(EM.mature() ? [['pills', 'A pill', cheap ? 20 : 30], ['powder', 'Powder, for yourself', cheap ? 70 : 100], ['rock', 'Rock', cheap ? 20 : 30]].map(([k, lab, pr]) => ({ label: lab, right: Sim.fmtMoney(pr), disabled: S.money < pr, fn: () => { Sim.pay(pr, 'Street buy'); done(); useProduct(k); } })) : []),
    { label: 'Never mind', fn: () => { closePanel(); if (body) body.stop = 0; } }]); }
async function deal(c, body, k = 'weed') { if (!(EM.carried(k) > 0)) return;
  { const g = GG.turfAt(player.x, player.z); if (g && c.gang !== g.id) { const eyes = walkers.list.find(w => w.cit.gang === g.id && !w.ko && Math.hypot(w.g.position.x - player.x, w.g.position.z - player.z) < 40); // working somebody's corner
      if (eyes) { S.misc.turfWarn = S.misc.turfWarn || {}; const n = S.misc.turfWarn[g.id] = (S.misc.turfWarn[g.id] || 0) + 1; eyes.face = { r: Math.atan2(player.x - eyes.g.position.x, player.z - eyes.g.position.z), t: 6 }; eyes.stop = 6;
        if (n === 1) notify('Somebody wearing the block\'s colors has stopped to watch you work. This corner belongs to someone.', 'warn'); else { N.wrong(eyes.cit, 'dealt on their block', Math.min(3, n), { named: N.recognises(eyes.cit) }); notify('You\'ve been told once. They\'ll remember this.', 'bad'); } } } } const prof = c.profile; const [zr, zc] = M.toCell(player.x, player.z); const wl = M.ZONES[M.zoneAt(zr, zc)]?.wealth || .5; const night = Sim.hourOf() >= 20 || Sim.hourOf() < 4;
  const poached = (S.misc.poached || {})[M.districtName(zr, zc)] > Sim.dayIndex() - 10; const want = (poached ? -.15 : 0) + .35 + (night ? .2 : 0) + (['Wildcard', 'Hothead'].includes(prof) ? .2 : 0) - (['Protector', 'Stoic'].includes(prof) ? .35 : 0) + S.skills.Social * .02 + (c.trust > 30 ? .1 : 0) + ({ weed: 0, pills: (night ? .1 : -.05) + (c.age < 35 ? .1 : -.1), powder: (wl - .5) * .6, rock: (.5 - wl) * .6 - (c.age > 55 ? .2 : 0) }[k] || 0);
  if (Math.random() > want) { const report = ['Protector', 'Stoic'].includes(prof) && Math.random() < .5; if (report) Sim.crime('Dealing', 3, crimeCtx('the street')); c.trust -= 10; return notify(report ? '"I\'m calling this in." They mean it.' : '"Not my thing." They walk on.', report ? 'bad' : 'warn'); }
  const r = Sim.crime('Dealing', EM.PRODUCTS[k].sev - (k === 'weed' ? 0 : 1), crimeCtx('the street')); const price = Math.round(EM.streetPrice(k, wl) * (.85 + Math.random() * .3) + (k === 'weed' ? 10 : 0)); EM.addCarry(k, -1); Sim.earn(price, 'Street sale'); EM.soldByHand(price, k); Sim.addXp('Street Smarts', 1.5); Sim.addXp('Social', 1); c.met = true;
  notify(`Sold ${EM.PRODUCTS[k].name.toLowerCase()} for ${Sim.fmtMoney(price)}. ${EM.carried(k)} left.${r.seen ? ' Somebody watched that happen.' : ''}`, r.seen ? 'warn' : ''); }
// Carjacking: pull a driver out of a car that's stopped or crawling (at a light, in a queue). The driver is a real
// citizen: they remember it, they might fight for the car, and anyone watching is a witness.
async function carjack(c) { if (!traffic.list.includes(c) || driving) return; const spec = c.spec; const drv = c.seats && c.seats[0] != null ? citizens[c.seats[0]] : null; if (!drv) return;
  const D = LF.dials(drv), gun = !!GN.drawn(), key = S.masked ? 'desc:' + N.description().key : 'player'; const fx = Math.sin(c.rot), fz = Math.cos(c.rot); player.rot = Math.atan2(c.x - player.x, c.z - player.z);
  // who is behind the wheel decides: a gun in the window makes most people comply; without one, Nerve and Heat decide
  const comply = gun ? D.nerve < .85 : D.nerve < .35, fight = !comply && D.heat > .55 && D.nerve > .55, bolt = !comply && !fight;
  c.halt = true; // somebody at the window: they brake
  if (bolt && Math.random() < .6) { c.halt = false; c.v = 17; c.cur = Math.max(c.cur, 4); const r = Sim.crime('Attempted carjacking', 2, crimeCtx('the street', { victim: drv.id }));
    LF.note(drv, 'someone tried to carjack them', { kind: 'victim', inc: r.inc, perp: key }); LF.schedule(1 + Math.random() * 3, 'call', { by: drv.id, inc: r.inc }); Sim.makeNemesis(drv, 'you tried to carjack them', 2); return notify('The locks thunk down. They floor it.', 'warn'); }
  const sc = gun && comply ? 1 : await runMini('timing', fight ? `${drv.name.split(' ')[0]} is fighting back` : 'Pull the driver out', { skill: S.skills['Hand-to-Hand'] + S.stats.Strength / 2 + S.skills['Street Smarts'] / 2 - (fight ? 2 : 0) + (gun ? 2 : 0), reps: fight ? 3 : 2, straight: 'Yank the door' });
  if (sc == null) { c.halt = false; return; }
  const ex = c.x + fz * 1.7, ez = c.z - fx * 1.7; // driver's door side
  if (sc >= .5) { traffic.detach(c); c.seats[0] = null; drv.inCar = null;
    const r = Sim.crime('Carjacking', gun ? 4 : 3, crimeCtx('the street', { victim: drv.id, weapon: gun })); Sim.addXp('Street Smarts', 3); Sim.addXp('Hand-to-Hand', 2);
    LF.note(drv, `was carjacked (${spec.brand} ${spec.model})`, { kind: 'victim', inc: r.inc, perp: key });
    const w = walkers.addAt(drv, ex, ez); if (w) { if (fight && !gun) { P.knock(w, -fz * 1.6, fx * 1.6, 1, { spin: -3, down: 2.5 }); LF.injure(drv, { kind: 'blunt', by: 'player', inc: r.inc }); } else { P.playAct(w.g, 'flinch'); w.flee = 10; } }
    if (LF.dials(drv).conscience > .15 || true) LF.schedule(1 + Math.random() * 3, 'call', { by: drv.id, inc: r.inc }); // it's their car: they call
    drv.aff = Math.min(drv.aff, -40); drv.trust = Math.min(drv.trust, -50); Sim.makeNemesis(drv, 'you carjacked them', 3);
    // the car is still theirs: the record says whose it is; expensive cars have trackers
    if (hotMesh && hotMesh !== c.g) scene.remove(hotMesh); hotMesh = c.g; S.hot = { spec: spec.id, color: c.color ?? 0x777777, x: c.x, z: c.z, rot: c.rot, fuel: .35 + Math.random() * .5, owner: drv.id, inc: r.inc, tracker: spec.tier >= 3 };
    { const I = LF.incById(r.inc); if (I) I.vehicle = { spec: spec.id, owner: drv.id, tracker: spec.tier >= 3 }; if (spec.tier >= 3) { const cs = S.cases.find(x => x.id === r.id); if (cs) Sim.addEvidence(cs, 2, 'vehicle tracker'); } }
    enterCar('hot', { mesh: c.g, spec: spec.id, data: S.hot }); A.sfx('bad'); shake = .3;
    return notify(gun && comply ? `${drv.name.split(' ')[0]} puts their hands up and gets out. You take the ${spec.model}.` : `You drag ${drv.name.split(' ')[0]} out and take the ${spec.model}.${r.seen ? ' People saw that.' : ''}`, 'warn'); }
  const r = Sim.crime('Attempted carjacking', 2, crimeCtx('the street', { victim: drv.id })); c.halt = false; c.v = 17; c.cur = 5; LF.note(drv, 'someone tried to carjack them', { kind: 'victim', inc: r.inc, perp: key }); LF.schedule(1 + Math.random() * 3, 'call', { by: drv.id, inc: r.inc }); Sim.makeNemesis(drv, 'you tried to carjack them', 2);
  if (fight && Math.random() < .6) { S.injury += .5; P.knock(player, -fx * 1.2, -fz * 1.2, 1, { spin: -2.6, down: 1.4 }); shake = .5; return notify('The door slams into you and they floor it.', 'bad'); }
  notify('The locks thunk down. They floor it.', 'warn'); }
async function stealCar(pc) { const spec = P.carById(pc.spec); const diff = spec.tier; const sk = S.skills['Street Smarts'] + S.skills.Repair / 2;
  if (diff >= 3 && sk < 4) return notify(`A ${spec.brand} has real security. You'd need Street Smarts 4+.`, 'warn');
  const sc = await runMini('lockpick', `${spec.brand} ${spec.model}`, { skill: sk - diff, reps: 2 + diff }); if (sc == null) return; const r = Sim.crime('Vehicle theft', 2 + (diff >= 3 ? 1 : 0), crimeCtx('the street'));
  if (sc < .5) return notify(r.seen ? 'The alarm screams. Heads turn.' : 'You couldn\'t get it open.', 'warn');
  pc.stolen = true; const mesh = parkedMeshes.get(pc.id); parkedMeshes.delete(pc.id); if (hotMesh) scene.remove(hotMesh); hotMesh = mesh; S.hot = { spec: pc.spec, color: pc.color, x: pc.x, z: pc.z, rot: pc.rot, fuel: .5 + Math.random() * .4 };
  enterCar('hot', { mesh, spec: pc.spec, data: S.hot }); notify(r.seen ? 'You\'re in — and somebody saw your face.' : 'You\'re in. Drive normal.', r.seen ? 'warn' : ''); }

// ---------- College: courses you attend and work through (Phase 4, VITA-BUG-0087) ----------
// A course is six sessions and a final exam. Each session is two hours in the room and three questions from the subject; what
// you learn depends on your answers and how awake you are (Energy), never on just showing up. Six sessions with at least half
// right overall unlock the final; passing it earns a certificate that stays on your record (S.edu, saved).
const COURSE = {
  Tech: [['A spreadsheet total is wrong after you add a row. Most likely?', ['The formula range doesn\'t include the new row', 'The font changed', 'The file is too big'], 0], ['Someone emails asking for your password "to fix your account". You…', ['Report it and never reply with it', 'Reply, it\'s IT', 'Change your font'], 0], ['A laptop is slow and the disk is full. First step?', ['Clear space: old downloads, temp files', 'Buy a new laptop', 'Turn the screen brightness up'], 0], ['Backups protect you best when they are…', ['Automatic and stored somewhere else', 'On the same drive', 'Done once a year'], 0]],
  Cooking: [['Raw chicken and salad on one board. What\'s the risk?', ['Cross-contamination', 'The salad wilts', 'Nothing if it\'s quick'], 0], ['Onions are burning before they soften. Fix?', ['Lower the heat and add a splash of water', 'Turn the heat up', 'Add sugar right away'], 0], ['Pasta water should be…', ['Salted and at a rolling boil', 'Cold to start, no salt', 'Just warm'], 0], ['A sauce is too salty. Best rescue?', ['Add more of the unsalted base (stock, tomato, cream)', 'Add more salt to balance it', 'Boil it down hard'], 0]],
  'Music & Art': [['A drawing looks flat. What adds depth fastest?', ['Light and shadow from one direction', 'More colours', 'A thicker outline everywhere'], 0], ['Two notes an octave apart share…', ['The same note name', 'Nothing', 'The same instrument'], 0], ['A mix sounds muddy. Usual culprit?', ['Too much low-mid on several tracks', 'Too much reverb on nothing', 'The song is too short'], 0], ['Rule of thirds puts the subject…', ['Near the lines that split the frame in thirds', 'Dead centre always', 'At the very edge'], 0]],
  Social: [['A friend is upset. The first thing that helps?', ['Listen and ask what happened', 'Tell them how to fix it', 'Change the subject'], 0], ['In a job interview, "Tell me about yourself" wants…', ['A short story about your work and what you\'re good at', 'Your whole life', 'Your salary demands'], 0], ['Someone disagrees with you in a meeting. Best move?', ['Ask what they see that you don\'t', 'Talk louder', 'Leave'], 0], ['A first conversation goes best when you…', ['Ask about them and follow up on what they say', 'Talk about yourself the whole time', 'Stay quiet'], 0]],
  Repair: [['A tap drips at the spout. Usual cause?', ['A worn washer or cartridge', 'Too much water pressure in the city', 'A loose handle colour'], 0], ['Before working on a light fixture you…', ['Switch off the breaker and test it\'s dead', 'Just flip the wall switch', 'Wear rubber gloves only'], 0], ['A screw spins without tightening. Quick fix?', ['Fill the hole (wood, toothpicks, glue) or go a size up', 'Hammer it in', 'Use a smaller screw'], 0], ['A car battery is flat in winter. Jump-start order: connect the red first to…', ['The dead battery\'s +', 'The good battery\'s −', 'The engine block'], 0]],
  Driving: [['On ice, the car starts to slide. You…', ['Ease off and steer where you want to go', 'Brake hard', 'Accelerate'], 0], ['A four-way stop, two cars arrive together. Who goes?', ['The car on the right', 'The faster car', 'The bigger car'], 0], ['Following distance in snow should be…', ['Much longer than usual', 'The same as summer', 'Shorter, to see better'], 0], ['A cyclist ahead on a narrow street. You…', ['Wait and pass with room to spare', 'Pass close, quickly', 'Honk until they move'], 0]],
};
function courseMenu() { S.edu = S.edu || { courses: {}, certs: [] }; const skills = Object.keys(COURSE); const cost = S.misc.enrolled ? 0 : 60;
  panel('Course catalogue', S.misc.enrolled ? 'You\'re enrolled — sessions are covered.' : 'A session is $60 (2 hours in class).', [...skills.map(k => { const c = S.edu.courses[k] || { n: 0, right: 0, asked: 0 }; const cert = S.edu.certs.includes(k);
    return { label: `${k}${cert ? ' — certified' : c.n >= 6 ? ' — final exam' : ''}`, right: cert ? `lvl ${S.skills[k]}` : `session ${Math.min(6, c.n + 1)}/6 · lvl ${S.skills[k]}`, disabled: S.money < cost, fn: () => { closePanel(); if (cost) Sim.pay(cost, 'Class: ' + k); attendClass(k, !cert && c.n >= 6); } }; }), { label: 'Leave', fn: closePanel }]); }
async function attendClass(k, exam) { const c = S.edu.courses[k] = S.edu.courses[k] || { n: 0, right: 0, asked: 0 }; await skip(exam ? 90 : 120, exam ? `Final exam — ${k}…` : `${k} class in session…`);
  const tired = S.needs.energy < 25; const bank = COURSE[k].slice().sort(() => Math.random() - .5).slice(0, exam ? 4 : 3); let right = 0, i = 0;
  const ask = () => { if (i >= bank.length) return finish(); const [q, opts, ok] = bank[i]; const order = opts.map((o, j) => j).sort(() => Math.random() - .5);
    panel(exam ? `Final exam · ${k}` : `${k} · session ${c.n + 1}/6`, `Question ${i + 1} of ${bank.length}${tired ? ' · you are struggling to stay awake' : ''}`, order.map(j => ({ label: opts[j], fn: () => { if (j === ok) right++; i++; ask(); } })), `<p class="line">${esc(q)}</p>`); };
  const finish = () => { closePanel(); const frac = right / bank.length;
    if (exam) { if (frac >= .75) { S.edu.certs.push(k); Sim.addXp(k, 25); notify(`Passed: ${right}/${bank.length}. You have a ${k} certificate now.`, 'gold'); } else { c.n = 4; notify(`${right}/${bank.length} — not enough to pass. Two more sessions and you can retake it.`, 'warn'); } }
    else { const xp = (2 + 3 * right) * (tired ? .5 : 1); Sim.addXp(k, xp); c.n++; c.right += right; c.asked += bank.length; bumpNeed({ fun: -5, social: 6, energy: -6 });
      notify(`${right}/${bank.length} right${tired ? ' (half asleep)' : ''}. ${right === bank.length ? 'The instructor nods at you.' : right ? 'Some of it stuck.' : 'Most of it went over your head.'}${c.n >= 6 ? (c.right / c.asked >= .5 ? ' The final exam is open to you.' : ' Your marks are too low for the final: keep coming.') : ''}`, right ? 'gold' : 'warn');
      if (c.n >= 6 && c.right / c.asked < .5) c.n = 5; }
    Sim.save(); };
  ask(); }

// ---------- The El & Drift ----------
function elMenu(st, lineId) { const lines = st.lines.map(id => M.EL_LINES.find(l => l.id === id)); const dot = l => `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${l.css};margin-right:6px"></span>`;
  if (!lineId && lines.length > 1) return panel(`El · ${st.name}`, `Transfer station · ${lines.map(l => l.name).join(', ')}`, lines.map(l => ({ label: `${l.name} — ${l.full}`, right: `to ${l.stations[0].name} / ${l.stations.at(-1).name}`, fn: () => elMenu(st, l.id) })).concat([{ label: 'Leave', fn: closePanel }]), `<p class="sub">${lines.map(l => dot(l) + l.name).join(' &nbsp; ')}</p>`);
  const l = lines.find(q => q.id === lineId) || lines[0];
  panel(`El · ${st.name}`, `${l.name} · fare $2.50 · trains every ~8 minutes`, l.stations.filter(s => s !== st).map(s => { const d = M.lineDistance(l, st, s); const mins = Math.round(4 + d / 12 / 60 * 10) ; const tr = s.lines.length > 1 ? ` · ⇄ ${s.lines.filter(i => i !== l.id).join(' ')}` : '';
    return { label: s.name, right: `${mins} min${tr}`, disabled: S.money < 2.5, fn: async () => { closePanel(); Sim.pay(2.5, 'El fare'); await skip(mins, `${l.name} to ${s.name}…`, { outside: false }); player.x = s.door.x; player.z = s.door.z + 1; Sim.save(); ST.ev('el'); } }; })
    .concat(lines.length > 1 ? [{ label: 'Another line', fn: () => elMenu(st) }] : []).concat([{ label: 'Leave', fn: closePanel }])); }
function ferryMenu() { panel('Sterling Quay Ferry Terminal', 'Fare $4 · boats every ~20 minutes', M.FERRIES.map(f => { const end = f.pts.at(-1); const d = f.pts.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - f.pts[i][0], p[1] - f.pts[i][1]), 0); const mins = Math.round(10 + d / 9 / 60 * 10);
    return { label: f.name, right: `${f.to} · ${mins} min`, disabled: S.money < 4, fn: async () => { closePanel(); Sim.pay(4, 'Ferry fare'); await skip(mins, `${f.name}…`, { outside: false }); const p = nearestRoadPoint(end[0], end[1]); player.x = p.x + (p.rot ? 0 : 3); player.z = p.z + (p.rot ? 3 : 0); Sim.save(); } }; }).concat([{ label: 'Leave', fn: closePanel }])); }
function driftTo(x, z, label) { const d = Math.hypot(x - player.x, z - player.z); const fare = Math.round((3 + d / 1000 * 2.2 + d / 9 / 60 * .35) * 100) / 100; const mins = Math.round(5 + d / 9 / 60 * 1.2);
  if (ride) return panel('Drift', ride.st === 'riding' ? 'You are on a ride.' : `${ride.drvName} is ${ride.st === 'waiting' ? 'waiting at the curb' : 'on the way'}.`, [{ label: 'Cancel this ride', right: ride.st === 'riding' ? '' : '$3 fee', disabled: ride.st === 'riding', fn: () => { closePanel(); endRide('cancel'); } }, { label: 'Close', fn: closePanel }]);
  panel('Drift', `${label} · ${(d / 1000).toFixed(1)} km`, [{ label: 'Request ride', right: `${Sim.fmtMoney(fare)} · ${mins} min ride`, disabled: S.money < fare, fn: () => { closePanel(); $('phone').classList.add('hide'); requestRide(x, z, label, fare); } }, { label: 'Cancel', fn: closePanel }]); }
// ---------- A Drift ride is a real car (Phase 4, VITA-BUG-0086) ----------
// Before: pay, a time-skip, and you were placed at the destination. Now a driver from the city (someone whose job is driving
// for Drift) comes to you along the streets, stops at the curb, you get in (E), and they drive the route to your destination;
// you get out there and they drive off. "Skip ahead" fast-forwards the clock while the car finishes the same route.
let ride = null; const RIDE_V = 13;
function rideDriver(px, pz) { let best = null, bd = 1e18; for (const c of citizens) { if (c.job !== 'drives for Drift' || c.alive === false || c.body || c.inCar || c.jailed || !LF.canAct(c) || c.age < 21) continue; const h = M.lots[c.home]; const d = h ? (h.door.x - px) ** 2 + (h.door.z - pz) ** 2 : 1e17; if (d < bd) { bd = d; best = c; } } return best; }
function requestRide(x, z, label, fare) { if (driving) exitCar(); const here = worldPos(); const pick = nearestRoadPoint(here.x, here.z), drop = nearestRoadPoint(x, z); const drv = rideDriver(here.x, here.z); if (!pick || !drop || !drv) return notify('No Drift drivers nearby right now. Try again in a bit.', 'warn');
  // the driver starts a few blocks away (where they were working), out of sight, and drives the streets to you
  let from = null; for (let k = 0; k < 12 && !from; k++) { const a = Math.random() * 6.283, r = 260 + Math.random() * 160; const q = nearestRoadPoint(here.x + Math.sin(a) * r, here.z + Math.cos(a) * r); if (q && Math.hypot(q.x - here.x, q.z - here.z) > 180 && !inView(q.x, q.z)) from = q; } from = from || nearestRoadPoint(here.x + 300, here.z);
  const route = LF.route(from.x, from.z, pick.x, pick.z); route.push([pick.x, pick.z]); const spec = P.CARS[(drv.id * 7) % P.CARS.length], col = [0x2b2d42, 0xedf2f4, 0x8d99ae, 0x1d3557, 0x6c757d][drv.id % 5]; const g = P.makeCar(spec.type, col); scene.add(g);
  drv.inCar = 'drift'; ride = { st: 'coming', g, drv, drvName: drv.name.split(' ')[0], spec, route, ri: 0, x: from.x, z: from.z, rot: from.rot || 0, pick, drop, dest: { x, z, label }, fare, t: 0, wait: 0 };
  g.position.set(from.x, 0, from.z); const eta = Math.max(1, Math.round(LF.routeLen(route) / RIDE_V / 60 * 3)); notify(`${ride.drvName} accepted — a ${spec.brand} ${spec.model}, about ${eta} min away. Wait by the street.`, 'gold'); setGps(pick.x, pick.z, 'Drift pickup'); }
function rideStep(dt) { const r = ride; let left = RIDE_V * dt; while (left > 0 && r.ri < r.route.length) { const [tx, tz] = r.route[r.ri]; const dx = tx - r.x, dz = tz - r.z, d = Math.hypot(dx, dz); if (d < .01) { r.ri++; continue; } const st = Math.min(d, left); r.x += dx / d * st; r.z += dz / d * st; left -= st; const want = Math.atan2(dx, dz); r.rot += Math.atan2(Math.sin(want - r.rot), Math.cos(want - r.rot)) * Math.min(1, dt * 6); if (st >= d) r.ri++; }
  const [ox, oz] = laneOff(r.rot, 1.7); r.g.position.set(r.x + ox, 0, r.z + oz); r.g.rotation.y = r.rot; return r.ri >= r.route.length; }
function rideFrame(dt) { const r = ride; if (!r) return; r.t += dt;
  if (r.st === 'coming') { if (rideStep(dt)) { r.st = 'waiting'; r.wait = 0; A.sfx && A.sfx('ok'); notify(`Your Drift is here: ${r.drvName}'s ${r.spec.model} at the curb. Get in (E).`, 'gold'); } return; }
  if (r.st === 'waiting') { r.wait += dt; if (r.wait > 240) { notify(`${r.drvName} couldn't wait any longer and left. A $3 no-show fee was charged.`, 'warn'); endRide('cancel'); } return; }
  if (r.st === 'riding') { const done = rideStep(dt * (r.fast || 1)); player.x = r.g.position.x; player.z = r.g.position.z; player.g.position.set(player.x, 0, player.z); if (done) dropOff(); return; }
  if (r.st === 'leaving') { rideStep(dt); if (r.t > 12 || r.ri >= r.route.length) { scene.remove(r.g); r.drv.inCar = null; ride = null; } } }
function boardRide() { const r = ride; if (!r || r.st !== 'waiting') return; r.st = 'riding'; r.route = LF.route(r.x, r.z, r.drop.x, r.drop.z); r.route.push([r.drop.x, r.drop.z]); r.ri = 0; player.g.visible = false; S.gps = null;
  const mins = Math.max(1, Math.round(LF.routeLen(r.route) / RIDE_V / 60)); r.mins = mins; notify(`You get in. ${r.drvName}: “${r.dest.label}? Got it.” About ${mins} min.`, 'say');
  panel('Drift', `${r.drvName} is driving you to ${r.dest.label}`, [{ label: 'Ride along', fn: closePanel }, { label: 'Skip ahead to arrival', right: `${mins} min`, fn: async () => { closePanel(); r.fast = 1; const left = LF.routeLen([[r.x, r.z], ...r.route.slice(r.ri)]); await skip(Math.max(1, Math.round(left / RIDE_V / 60)), `Drift · ${r.dest.label}`); while (ride === r && r.st === 'riding') rideFrame(.5); } }]); }
function dropOff() { const r = ride; r.st = 'leaving'; r.t = 0; const fx = Math.sin(r.rot), fz = Math.cos(r.rot); const [ox, oz] = laneOff(r.rot, 1.7); // out on the curb side, beside the car
  player.x = r.x + ox * 2.1; player.z = r.z + oz * 2.1; player.g.position.set(player.x, 0, player.z); player.g.visible = true; player.rot = Math.atan2(fx, fz); Sim.pay(r.fare, 'Drift ride'); Sim.save();
  notify(`${r.drvName}: “Here you go.” ${Sim.fmtMoney(r.fare)} charged.`, 'gold'); r.route = [[r.x + fx * 120, r.z + fz * 120]]; r.ri = 0; ST.ev && ST.ev('drift'); }
function endRide(why) { const r = ride; if (!r) return; if (why === 'cancel' && r.st !== 'riding') Sim.pay(Math.min(3, Math.max(0, S.money)), 'Drift cancellation'); scene.remove(r.g); r.drv.inCar = null; player.g.visible = true; ride = null; }

// ---------- Arrest ----------
let arrestCooldown = 0;
// ---------- Saving: what you own is written the moment it changes, and whenever the page goes away ----------
// (the old rule — a save every two game hours — lost anything bought or taken in the last 12 real minutes on a crash,
// a closed tab or a dropped connection)
let invSig = '', saveT = 0, invT = 0;
function invSignature() { if (!S) return ''; return JSON.stringify([Math.round(S.money * 100), S.guns, S.ammo, (S.items || []).map(i => i.id), S.car && [S.car.spec, S.car.color], S.hot && S.hot.spec, S.lic, S.groceries, S.coat, S.home, S.couch, S.jobs && S.jobs.length]); }
// Saving guards against real-world exits (crash, closed tab, dropped connection), so it runs on the wall clock, not on simulation time: the
// sim clock is capped per frame and skips while panels or minigames hold the world, which on a slow phone could leave a purchase unsaved for minutes.
// A window that is out of date (another window saved this life later) stops autosaving and shows its choice once.
const autoSave = () => { notePos(); if (!Sim.save() && SV.isStale()) showStale(); };
function autosave() { if (mode !== 'play' || !S) return; if (SV.isStale() || SV.isReadOnly()) return showStale(); const now = performance.now(); if (now - invT < 1000) return; invT = now; const sg = invSignature(); if (sg !== invSig) { invSig = sg; autoSave(); saveT = now; return; } if (now - saveT > 30000) { saveT = now; if (Pause.reasons().some(r => r === 'menu' || r === 'user')) return; autoSave(); } } // R1: the timed save skips a world frozen by a menu or speed 0 (nothing changed): re-saving it would rotate the Backup the player may be choosing (persistence-engineer finding)
// where you are is part of the save too (it never was: every load put you back at your front door). In a car: the car's
// spot is written into its own record and you are put beside it; inside a building, S.inside brings you back in.
function notePos() { if (!player || !S || mode !== 'play') return; if (driving) { const m = driving.mesh; if (driving.data) { driving.data.x = m.position.x; driving.data.z = m.position.z; driving.data.rot = driving.rot; }
    S.pos = { x: m.position.x + Math.cos(driving.rot) * 2.2, z: m.position.z - Math.sin(driving.rot) * 2.2 }; } else if (!interior && !player.ko) S.pos = { x: player.x, z: player.z }; }
const saveNow = () => { try { if (mode === 'play' && S && !leaving) { notePos(); Sim.save(); } } catch (e) {} };
addEventListener('pagehide', saveNow); addEventListener('pagehide', e => { if (!e.persisted) SV.releaseWriter(); }); addEventListener('beforeunload', saveNow); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); else if (mode === 'play' && SV.observe()) showStale(); });
// another window of this game wrote the main save with a later revision: this window is out of date at once (saves.js observe)
addEventListener('storage', e => { if (e.key === SV.MAIN && mode === 'play' && SV.observe(e.newValue)) showStale(); });
async function arrest(c, voluntary) {
  closeAll(); if (driving) exitCar(); if (S.guns && S.guns.length) { const bad = S.guns.some(o => GN.unlicensed(o, Sim.dayIndex())); const n = GN.confiscate(); refreshGunHand(); if (bad) { c.sev = Math.min(5, c.sev + 1); S.record.push({ what: 'Unlicensed firearm', day: Sim.dayIndex() }); } notify(`Police take ${n === 1 ? 'your gun' : 'your guns'}${bad ? ' — and one was never yours to carry' : ''}.`, 'warn'); }
  const s = Sim.sentence(c); c.closed = true; S.waitingArrest = false; S.warrant = null; for (const I of LF.L().inc) if (I.open && I.warrant) { I.open = false; I.status = 'closed'; I.served = 'arrested'; } S.record.push({ what: c.kind, day: Sim.dayIndex() });
  if (interior) exitLot(); if (s.days > 0) { await skip(60 * 6, `Booked · Sterling County Courthouse · ${c.kind}`); const lost = s.days > 3 ? S.jobs.splice(0) : []; await skip(s.days * 1440, `Iron Reach Jail · ${s.days} days`, { sleeping: false });
    S.needs.hunger = 60; S.needs.energy = 70; S.needs.social = 20; player.x = M.cellX(24) + 2; player.z = M.cellZ(12) + 8; notify(`Released after ${s.days} days.${lost.length ? ' Your job didn\'t wait for you.' : ''} The record is written.`, 'bad'); }
  else { await skip(180, 'Booked and released'); const fine = Math.round(s.fine * (voluntary ? .6 : 1)); if (S.money >= fine) Sim.pay(fine, 'Fine — ' + c.kind); else S.misc.fines = (S.misc.fines || 0) + fine; notify(`Fined ${Sim.fmtMoney(fine)} for ${c.kind.toLowerCase()}.`, 'warn'); }
  S.notoriety = Math.min(100, S.notoriety + 3); Sim.save(); }
// ---------- Patrol police ----------
// Officers walk beats and patrol cars drive the grid. There's still no wanted level: police only act on what an officer
// actually sees. A cop who witnesses a crime comes after you on foot; outrun them, give up, or fight. Everything else is
// the slow case-building in Sim.investigate.
let chase = null; const rl = { pf: null, k: null, cool: 0 };
function copWant() { if (interior) return 0; const [r, c] = M.toCell(player.x, player.z); const w = M.ZONES[M.zoneAt(r, c)]?.wealth ?? .4; const h = Sim.hourOf();
  return w < .25 ? (h > 9 && h < 21 ? 1 : 0) : w > .6 ? 2 : 1; } // Ash Courts gets thin coverage, downtown gets more
function nearestCop(x, z, r = 40) { let best = null, bd = r; for (const w of walkers.list) if (w.cop && !w.ko && !w.ctl && LF.canAct(w.cit) && !(w.cit.duty && w.cit.duty.state === 'injured')) { const d = Math.hypot(w.g.position.x - x, w.g.position.z - z); if (d < bd) { bd = d; best = { w }; } }
  for (const c of traffic.list) if (c.police && c.x != null && !c.halt) { const d = Math.hypot(c.x - x, c.z - z); if (d < bd) { bd = d; best = { car: c }; } } return best; }
const surname = c => c.name.split(' ').slice(-1)[0];
const copFit = w => w && w.cop && !w.ko && walkers.list.includes(w) && LF.canAct(w.cit) && !(w.cit.duty && w.cit.duty.state === 'injured');
function joinChase(w) { if (!chase || !copFit(w) || w === chase.w || chase.backup.includes(w)) return false; w.ctl = true; w.cur = 0; w.goal = null; chase.backup.push(w); return true; }
Sim.hooks.copSaw = (cs, cop) => { const more = cop.more || [];
  if (chase) { if (!chase.cs.includes(cs)) chase.cs.push(cs); let n = 0; for (const w of [cop.w, ...more]) if (joinChase(w)) n++; if (n && chase.w) notify(n > 1 ? 'More officers are coming.' : `Officer ${surname((chase.backup.at(-1)).cit)} joins in.`, 'bad'); return; }
  let w = cop.w;
  if (!w && cop.car) { const c = cop.car; c.halt = true; c.lights = true; chase = { w: null, backup: [], cs: [cs], t: 0, car: c, lost: 0, stun: .6, cool: 0, waitCar: true, why: cop.why }; A.sfx('bad'); notify('A patrol car brakes hard. The lights come on.', 'bad'); return; }
  if (!copFit(w)) { w = more.find(copFit); if (!w) return; }
  w.ctl = true; w.cur = 0; w.goal = null; chase = { w, backup: [], cs: [cs], t: 0, car: cop.car || null, lost: 0, stun: cop.stun ?? .6, cool: 0, why: cop.why }; for (const m of more) joinChase(m); A.sfx('bad');
  if (!cop.quiet) notify(cop.why === 'warrant' ? `Officer ${surname(w.cit)} has seen you. “${S.name}! Police — stay where you are.”` : `Officer ${surname(w.cit)} saw that. “Police! Stop right there!”`, 'bad'); };
// one officer out of the chase (knocked down, hurt, gone): the next one takes the lead
// A walker the chase lets go of is handed back to the street at once: on their feet → re-anchored on the sidewalk where
// they stand; on the ground → control released (people.js re-anchors them when they get up). Never left under control.
function unclaim(w) { if (!walkers.list.includes(w)) { w.ctl = false; return; } if (!w.ko) walkers.release(w); w.ctl = false; w.cur = 0; }
function dropFromChase(w) { if (!chase) return; const i = chase.backup.indexOf(w); if (i >= 0) { chase.backup.splice(i, 1); unclaim(w); return; }
  if (chase.w !== w) return; const next = chase.backup.find(copFit); if (next) { chase.backup.splice(chase.backup.indexOf(next), 1); chase.w = next; chase.cool = Math.max(chase.cool, .8); unclaim(w); return; } endChase('down'); }
function endChase(why) { if (!chase) return; const { w, car } = chase; for (const b of chase.backup || []) if (walkers.list.includes(b)) { if (b.ko) b.ctl = false; else { walkers.release(b); b.ctl = false; } b.cur = 0; } chase = null;
  if (w && walkers.list.includes(w)) { if (w.ko) w.ctl = false; else { walkers.release(w); w.ctl = false; } w.cur = 0;
    // the officer walks back and gets in; the car stays stopped and secured until someone is behind the wheel
    if (car && !w.ko && traffic.list.includes(car)) { const fx = Math.sin(car.rot), fz = Math.cos(car.rot); w.goal = { x: car.x + fz * 1.8, z: car.z - fx * 1.8, r: .8, enter: true, t: 120 }; boarding.push({ car, w }); }
    else if (car && w.ko && traffic.list.includes(car)) stranded.push({ car, w, cit: w.cit, t: 0 }); } // VITA-BUG-0073: its officer is down; the car waits for them
  else if (car && !w) { car.halt = false; car.lights = false; } // never got out
  if (why === 'lost') notify('You lost them. They saw your face, though — that case is open.', 'warn'); }
function updatePolice(dt) {
  if (!chase) return;
  if (chase.waitCar) { const car = chase.car; chase.t += dt; if (!traffic.list.includes(car) || chase.t > 25) { chase.car = null; return endChase('lost'); }
    if (!car.secured) return; // the car stops first; nobody steps out of a moving car
    const fx = Math.sin(car.rot), fz = Math.cos(car.rot), id = car.seats && car.seats[0]; const o = id != null ? citizens[id] : walkers.pickOfficer(); if (!o) { chase.car = null; return endChase('lost'); }
    if (car.seats) car.seats[0] = null; o.inCar = null; const w = walkers.addAt(o, car.x + fz * 1.8, car.z - fx * 1.8, { ...o.look, ...P.COP_LOOK }); if (!w) { chase.car = null; return endChase('lost'); }
    w.ctl = true; w.cur = 0; chase.w = w; chase.waitCar = false; chase.t = 0; notify(`Officer ${surname(o)} gets out. “Police! Stop right there!”`, 'bad'); return; }
  for (const b of [...chase.backup]) if (!copFit(b)) dropFromChase(b);
  if (!copFit(chase.w)) { dropFromChase(chase.w); if (!chase) return; }
  chase.t += dt; chase.cool -= dt; chase.stun -= dt; if (interior) chase.lost += dt;
  const tx = driving ? driving.mesh.position.x : player.x, tz = driving ? driving.mesh.position.z : player.z; const hold = chase.armed && (GN.drawn() || simNow - lastFireAt < 5);
  let reach = null, dLead = 1e9;
  for (const w of [chase.w, ...chase.backup]) { const dx = tx - w.px, dz = tz - w.pz, d = Math.hypot(dx, dz); const lead = w === chase.w; if (lead) dLead = d;
    const v = chase.stun > 0 || interior || mgActive ? 0 : hold ? (d > 14 ? 5.6 : 0) : d > (lead ? 1.25 : 2.2) ? (lead ? 5.6 : 5.2) : 0; if (d > .01 && v > 0) { const q = { x: w.px + dx / d * v * dt, z: w.pz + dz / d * v * dt }; W.collide(q, .35); w.px = q.x; w.pz = q.z; }
    w.rot += Math.atan2(Math.sin(Math.atan2(dx, dz) - w.rot), Math.cos(Math.atan2(dx, dz) - w.rot)) * (1 - Math.exp(-dt * 10)); w.cur += (v - (w.cur || 0)) * (1 - Math.exp(-dt * 6));
    if (d < 1.6 && !reach) reach = w; }
  if (reach && reach !== chase.w) { chase.backup.splice(chase.backup.indexOf(reach), 1, chase.w); chase.w = reach; }
  if (reach && !hold && !driving && !interior && !player.ko && !mgActive && chase.cool <= 0 && $('panel').classList.contains('hide')) return copStop();
  const dMin = Math.min(dLead, ...chase.backup.map(w => Math.hypot(tx - w.px, tz - w.pz)));
  if (dMin > 65 || (driving && dMin > 22 && chase.t > 2) || chase.t > 75 || chase.lost > 8) { for (const c of chase.cs) Sim.addEvidence(c, 1.5, 'escaped a chase'); endChase('lost'); } }
// the player puts an officer on the ground: a crime with a victim who saw your face, lying next to a car that stays put
function koOfficer(w) { const bx = w.px - player.x, bz = w.pz - player.z, bl = Math.hypot(bx, bz) || 1; P.playAct(player.g, 'punch'); w.goal = null; P.knock(w, bx / bl * 2, bz / bl * 2, 1.4, { spin: -3, down: 3 }); dropFromChase(w); w.ctl = false; shake = .5; A.sfx('bad');
  // did they see who hit them? Only if the player was in front of them (a punch that turned them, a fight, a chase all do)
  const seen = (() => { const a = Math.atan2(player.x - w.px, player.z - w.pz) - (w.rot ?? w.g.rotation.y); return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 1.92; })();
  const r = Sim.crime('Assaulting a police officer', 4, crimeCtx('the street', { victim: w.cit.id })); LF.note(w.cit, seen ? 'saw who hit them' : 'was hit from behind; never saw who', { kind: 'victim', perp: seen ? (S.masked ? 'desc:' + N.description().key : 'player') : null, inc: r.inc });
  LF.injure(w.cit, { kind: 'blunt', ko: true, by: 'player', seen, inc: r.inc, x: w.px, z: w.pz }); const cc = S.cases.find(x => x.id === r.id); if (cc) Sim.addEvidence(cc, 6, 'officer knocked out'); Sim.makeNemesis(w.cit, 'you assaulted them on duty', 4, { injured: true }); notify('The officer goes down. That will follow you.', 'bad'); return r; }
// The open stop panel belongs to the officer who made the stop. If that officer leaves the world (streamed out, downed, called
// away) or the chase ends, the panel closes on its own: no stale prompt, and no arrest without an officer present.
let stopTok = null;
function staleStop() { if (!stopTok) return; const stopTok0 = stopTok, { ch, w } = stopTok; if (chase === ch && copFit(w) && walkers.list.includes(w) && Math.hypot(w.px - player.x, w.pz - player.z) < 4) return; stopTok = null; const p = $('panel'); if (!p.classList.contains('hide') && p.querySelector('h3')?.textContent === stopTok0.title) closePanel(); }
function copStop() { const w = chase.w, cs = chase.cs.filter(c => !c.closed); if (!copFit(w) || !cs.length || Math.hypot(w.px - player.x, w.pz - player.z) > 2.2) { if (!cs.length) endChase('done'); return; }
  // the charge the officer names: the most serious case; on a tie, the one this officer was the victim of or saw, then the latest
  const mine = c => LF.L().inc.some(I => I.caseId === c.id && (I.victims.includes(w.cit.id) || I.witnesses.some(q => q.id === w.cit.id && q.saw)));
  const rank = c => c.sev * 4 + (mine(c) ? 2 : 0) + (c === chase.cs.at(-1) ? 1 : 0); const main = cs.reduce((a, b) => rank(b) > rank(a) ? b : a); chase.cool = 2.5; player.spd = 0; chase.stopped = (chase.stopped || 0) + 1; const tok = stopTok = { ch: chase, w };
  // every answer re-checks that this officer is still here and still able: a stop whose officer is gone is not an arrest
  const live = () => { if (stopTok === tok && chase === tok.ch && copFit(w) && walkers.list.includes(w) && Math.hypot(w.px - player.x, w.pz - player.z) < 4) return true; closePanel(); stopTok = null; notify('The officer is no longer there.', 'warn'); return false; };
  const more = chase.backup.filter(b => Math.hypot(b.px - player.x, b.pz - player.z) < 12).length;
  encounterNext('police stop'); panel(`Officer ${surname(w.cit)}${more ? ` and ${more} more` : ''}`, chase.why === 'warrant' ? `“${S.name}? There's a warrant out for you — ${main.kind.toLowerCase()} at ${main.where}. Turn around, hands behind your back.”` : `“Hands where I can see them. You're under arrest for ${main.kind.toLowerCase()}.”`, [
    { label: 'Go quietly', right: 'cooperating counts', fn: () => { if (!live()) return; closePanel(); stopTok = null; endChase('caught'); for (const c of cs) if (c !== main) Sim.addEvidence(c, 3, 'arrested on another charge'); arrest(main, true); } },
    { label: 'Twist free and run', right: 'Speed · Movement', fn: async () => { if (!live()) return; closePanel(); stopTok = null; const sc = await runMini('timing', 'Break free!', { skill: S.stats.Speed + S.skills.Movement - 1, reps: 2, straight: 'Give up' });
      if (sc == null) { endChase('caught'); return arrest(main, true); } if (sc >= .5) { if (chase) { chase.stun = 2.2; chase.cool = 4; } P.playAct(w.g, 'flinch'); Sim.addEvidence(main, 1, 'resisted arrest'); S.notoriety = Math.min(100, S.notoriety + 3); notify('You twist out of the grip. Run!', 'warn'); }
      else { endChase('caught'); main.sev = Math.min(4, main.sev + 1); arrest(main); } } },
    { label: 'Fight the officer', right: 'Hand-to-Hand · a serious crime', fn: async () => { if (!live()) return; closePanel(); stopTok = null; const sc = await runMini('timing', 'Fight', { skill: S.skills['Hand-to-Hand'] + S.stats.Strength / 2 - 3, reps: 3, straight: 'Give up' });
      if ((sc ?? 0) >= .67) koOfficer(w); 
      else { endChase('caught'); main.sev = Math.min(4, main.sev + 1); arrest(main); } } }]); tok.title = $('panel').querySelector('h3')?.textContent; }
// running a red light: a patrol officer who sees it pulls you over; in richer districts a camera might catch it
function checkRedLight(dt) { rl.cool -= dt; if (!driving || interior) { rl.pf = null; return; } const m = driving.mesh, x = m.position.x, z = m.position.z, fx = Math.sin(driving.rot), fz = Math.cos(driving.rot);
  const gx = Math.round((x + fx * 8 + M.HALF) / M.CELL) * M.CELL - M.HALF, gz = Math.round((z + fz * 8 + M.HALF) / M.CELL) * M.CELL - M.HALF, k = `${gx},${gz}`; const s = SG.SIG.get(k); if (!s) { rl.pf = null; rl.k = null; return; }
  const rx = s.x - x, rz = s.z - z, along = rx * fx + rz * fz, lat = Math.abs(-rx * fz + rz * fx), front = along - m.userData.len / 2 - SG.STOP, sp = Math.hypot(driving.vx || 0, driving.vz || 0);
  if (rl.k === k && rl.pf != null && rl.pf > -.8 && front <= -.8 && lat < 6.5 && sp > 3 && rl.cool <= 0 && SG.state(k, SG.axisOf(fx, fz)).c === 'r') ranRed(x, z);
  rl.k = k; rl.pf = front; }
function ranRed(x, z) { rl.cool = 10; const fine = 120; const cop = chase ? null : nearestCop(x, z, 45);
  if (cop) { if (cop.car) cop.car.lights = true; notify('Lights in your mirror. You ran that red.', 'warn');
    encounterNext('traffic stop'); return panel('Traffic stop', '“License and registration. You went straight through a red back there.”', [
      { label: 'Pull over and take the ticket', right: Sim.fmtMoney(fine), fn: () => { closePanel(); if (driving) { driving.vx = driving.vz = 0; } if (S.money >= fine) Sim.pay(fine, 'Ticket — ran a red light'); else S.misc.fines = (S.misc.fines || 0) + fine; if (cop.car) later(4, () => { cop.car.lights = false; }); notify(`Ticket: ${Sim.fmtMoney(fine)}. Drive safe.`, 'warn'); } },
      { label: 'Floor it', right: 'evading police (crime)', fn: () => { closePanel(); Sim.crime('Evading police', 2, { ...crimeCtx('the street'), cop }); } }]); }
  const [r, c] = M.toCell(x, z); const w = M.ZONES[M.zoneAt(r, c)]?.wealth ?? .4; if (Math.random() < w * .5) { if (S.money >= 75) Sim.pay(75, 'Red-light camera ticket'); else S.misc.fines = (S.misc.fines || 0) + 75; notify('Flash — a red-light camera. $75 ticket in the mail.', 'warn'); } }
// ---------- Grudges on the street (§23): they live their own lives; when your paths cross, they react as themselves ----------
let grudgeT = 0; const confronts = [];
function stepConfronts(dt) { for (let i = confronts.length - 1; i >= 0; i--) { const f = confronts[i], w = f.w; f.t += dt;
    if (!walkers.list.includes(w) || w.ko) { w.ctl = false; confronts.splice(i, 1); continue; }
    if (f.done != null) { f.done -= dt; if (f.done <= 0) { walkers.release(w); walkers.turnBack(w); confronts.splice(i, 1); } continue; }
    const dx = player.x - w.px, dz = player.z - w.pz, dd = Math.hypot(dx, dz) || 1, sp = f.act === 'shove' ? 3.2 : 1.7; w.rot = Math.atan2(dx, dz);
    if (dd > 1.5 && f.t < 12 && !interior && !driving) { const q = { x: w.px + dx / dd * sp * dt, z: w.pz + dz / dd * sp * dt }; W.collide(q, .35); w.px = q.x; w.pz = q.z; w.cur = sp; continue; }
    w.cur = 0; f.done = 1.6; if (dd <= 1.9) { notify(N.rec(w.cit.id) ? N.talkLine(w.cit) : `${w.cit.name.split(' ')[0]}: “Wrong street.”`, 'say'); if (f.act === 'shove') { P.playAct(w.g, 'punch'); later(.17, () => { A.sfx('bad'); shake = .3; P.knock(player, dx / dd * 1.4, dz / dd * 1.4, .8, { spin: -2, down: 1 }); S.injury += .3; }); } else P.playAct(w.g, 'flinch'); } } }
// a street vendetta at its very worst: numbers, not a duel — ordinary combat, injury and evidence rules, consequences on them too
function ambush(w) { const near = citizens.filter(c => !c.body && c.alive !== false && c.age > 17 && c.age < 45 && M.lots[c.home]?.district === M.lots[w.cit.home]?.district).slice(0, 40); const crew = [w];
  for (let k = 0; k < 2 && near.length; k++) { const c = near.splice((Math.random() * near.length) | 0, 1)[0]; const a = Math.random() * 6.28; const x = walkers.addAt(c, player.x + Math.sin(a) * 9, player.z + Math.cos(a) * 9); if (x) crew.push(x); }
  for (const m of crew) { m.ctl = true; m.cur = 0; confronts.push({ w: m, act: 'shove', t: 0 }); }
  later(6, () => { const wit = walkers.witnesses(player.x, player.z).length; hooks_ambushAftermath(w.cit, crew.length, wit); }); }
function hooks_ambushAftermath(c, n, wit) { Sim.hooks.feed({ who: 'The Wire', text: `${n} people jumped a pedestrian in ${M.districtName(...M.toCell(player.x, player.z))} tonight.${wit ? ' Witnesses gave descriptions.' : ''}`, news: true }); if (wit && Math.random() < .5) c.jailed = true; }
function updateGrudges(dt) { if (!player) return; stepConfronts(dt); if (interior || driving || chase) return; grudgeT -= dt; if (grudgeT > 0) return; grudgeT = .4;
  for (const w of walkers.list) { if (w.ko || w.ctl || w.nemDone || w.cop) continue; const r = N.rec(w.cit.id); if (!N.live(r) || !r.named) continue;
    const d = Math.hypot(w.g.position.x - player.x, w.g.position.z - player.z); if (d > 18) continue; w.nemDone = true; const act = N.encounter(w.cit, { night: Sim.sunInfo().night > .5 });
    if (act === 'avoid') { walkers.turnBack(w); continue; } // they cross the street, change direction, hold it in
    if (act === 'snub') { const a = Math.atan2(player.x - w.g.position.x, player.z - w.g.position.z); w.face = { r: a, t: .9 }; w.stop = .9; later(1, () => walkers.turnBack(w)); continue; } // eye contact held half a second too long
    if (act === 'ambush') { ambush(w); continue; }
    if (act === 'confront' || act === 'shove') { w.ctl = true; w.cur = 0; confronts.push({ w, act, t: 0 }); }
  } }
// Concealment (§15): pulling a mask on or off takes a few seconds, and being watched taking it off near a fresh job IS the identification
// a balaclava: one knit shell over the whole head with a slit at the eyes; the hair goes under it. Built per body,
// so a haircut or new clothes (which rebuild the body) never lose it.
function setMaskVisual() { if (!player) return; const g = player.g; let mk = g.userData.maskMesh;
  if (!mk) { const head = g.userData.rig?.head; if (!head) return; const D = g.userData.headDims || { top: g.userData.headTop ?? .2, eyeY: .09, eyeZ: .09, eyeX: .032 };
    const B = D.box || [-.08, .08, -.07, D.top, -.1, .1]; // measured head (and chin) extents in head-bone space
    const geo = new THREE.SphereGeometry(1, 32, 24), pos = geo.attributes.position; const cy = (B[2] + B[3]) / 2, ry = (B[3] - B[2]) / 2 + .012, rx = Math.max(Math.abs(B[0]), Math.abs(B[1])) * 1.06 + .008, rz = (B[5] - B[4]) / 2 + .014, cz = (B[4] + B[5]) / 2 + .004;
    for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) * rx, cy + pos.getY(i) * ry, cz + pos.getZ(i) * rz);
    const ix = geo.index.array, keep = []; for (let i = 0; i < ix.length; i += 3) { let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { x += pos.getX(ix[i + k]) / 3; y += pos.getY(ix[i + k]) / 3; z += pos.getZ(ix[i + k]) / 3; }
      if (z > cz + .04 && Math.abs(y - D.eyeY) < .017 && Math.abs(x) < D.eyeX + .026) continue; keep.push(ix[i], ix[i + 1], ix[i + 2]); }
    geo.setIndex(keep); geo.computeVertexNormals();
    mk = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: .97, side: THREE.DoubleSide })); mk.castShadow = true; head.add(mk); g.userData.maskMesh = mk; }
  mk.visible = !!S.masked; g.traverse(o => { if (o.userData.hair) o.visible = !S.masked; }); }
function toggleMask(after) { if (!player || driving || player.ko || player.lock > 0) return; const on = !S.masked; player.lock = 2.2; P.playAct(player.g, 'flinch');
  later(2, () => { S.masked = on; setMaskVisual(); if (!on) { const watchers = interior ? interior.people.length : walkers.list.filter(w => !w.ko && Math.hypot(w.g.position.x - player.x, w.g.position.z - player.z) < 25).length; const [r, c] = M.toCell(player.x, player.z);
      const hit = N.unmasked(player.x, player.z, watchers, (M.ZONES[M.zoneAt(r, c)]?.wealth ?? .3) * .5); if (hit && watchers) notify('Someone across the street watched you pull it off.', 'warn'); }
    else notify('Face covered. Witnesses will describe your clothes and build, not your face — and people who know you might still recognise you.'); if (after) after(); }); }
// A case thick enough for an arrest becomes a warrant. Officers drive to the address on file (home, or the couch you
// sleep on); they only stop you if they actually find you there — or if an officer on the street later recognises you.
function warrantCase() { if (!S.waitingArrest) return null; const c = S.cases.find(x => x.id === S.waitingArrest); if (!c || c.closed) { S.waitingArrest = false; S.warrant = null; return null; } return c; }
// re-review N1: while a warrant officer is at a door, check every step (at ×30 the knock lasts about 1.2 real seconds)
const warrantAtDoor = () => LF.units().some(u => u.kind === 'police' && u.state === 'onscene' && u.inc != null && LF.incById(u.inc)?.warrant);
function checkArrest(dt) { arrestCooldown -= dt; if (arrestCooldown > 0 && !warrantAtDoor()) return; arrestCooldown = 2; const c = warrantCase(); if (!c) return;
  if (!S.warrant || S.warrant.cs !== c.id) S.warrant = { cs: c.id, day: Sim.dayIndex(), tries: 0, next: S.t };
  const open = LF.L().inc.find(i => i.open && i.warrant && i.caseId === c.id);
  // the knock: you're inside the address they came to, and they're at the door
  if (open && interior && open.lotId === interior.lot.id && !open.knocked && mode === 'play' && !mgActive && $('panel').classList.contains('hide')) { const u = LF.units().find(q => q.inc === open.id && q.state === 'onscene');
    if (u) { open.knocked = true; const o = citizens[u.crew.find(id => citizens[id] && LF.canAct(citizens[id]))]; A.sfx('bad');
      encounterNext('knock'); return panel('Knocking at the door', `“${S.name}? ${o ? 'Officer ' + surname(o) + ', ' : ''}Port Sterling police. We have a warrant — open the door.”`, [
        { label: 'Open the door', right: 'cooperating counts', fn: () => { closePanel(); arrest(c, true); } },
        { label: 'Keep quiet and wait', right: 'they may leave', fn: () => { closePanel(); Sim.addEvidence(c, .5, 'ignored a warrant knock'); notify('You hold your breath. Footsteps on the landing.', 'warn'); } }]); } }
  // a closed warrant visit: a neighbour mentions it soon after the officers leave (that's how you'd know)
  if (!open) for (const I of LF.L().inc) if (I.warrant && !I.open && I.served === 'nobody home' && !I.told && I.caseId === c.id) { I.told = true; if (Math.hypot(I.x - player.x, I.z - player.z) > 30) notify(`A neighbour messages you: police came to ${M.lots[I.lotId]?.name || 'your door'} asking for you.`, 'warn'); }
  if (open || S.t < S.warrant.next) return;
  const lot = S.home >= 0 ? S.home : S.couch >= 0 ? S.couch : null; S.warrant.next = S.t + (lot == null ? 1440 : 600 + S.warrant.tries * 240); if (lot == null) return;
  const I = LF.serveWarrant(c.id, lot, c.kind); if (I) { I.lotId = lot; S.warrant.tries++; } }

// ---------- Minigames (always optional: Skip = take it straight) ----------
let mgActive = null;
const JUDG = {
  interview: [['“Why do you want this job?”', ['Honestly? Rent.', 'I like the work and I show up.', 'I\'m just passing through.'], 1], ['“Can you work weekends?”', ['Whenever you need me.', 'Some, if I plan ahead.', 'Never.'], 1], ['“Tell me about a conflict at work.”', ['I avoid conflict.', 'I talked it out and fixed it.', 'I won.'], 1]],
  patrol: [['A teen is shoplifting candy. You:', ['Arrest them.', 'Talk, take the candy back, warn them.', 'Ignore it.'], 1], ['A driver at a stop is shaking and scared.', ['Hand on your holster.', 'Calm voice, explain the stop.', 'Order them out.'], 1], ['A witness says they "think" they saw the suspect.', ['Write it as certain.', 'Record it as uncertain and follow up.', 'Ignore it.'], 1], ['Your partner pockets cash at a scene.', ['Say nothing.', 'Report it through the right channel.', 'Ask for half.'], 1]],
  clerk: [['A regular is $3 short.', ['Refuse the sale.', 'Cover it, note it.', 'Let them take it, say nothing.'], 1], ['Someone tries to return opened goods.', ['Store credit, per policy.', 'Full cash refund.', 'Yell.'], 0], ['A customer is clearly drunk and buying more.', ['Sell it.', 'Refuse politely.', 'Call the police immediately.'], 1]],
  sales: [['A buyer is nervous about price.', ['Push the add-ons.', 'Show the total cost honestly.', 'Ignore them.'], 1], ['They want a car they can\'t afford.', ['Sell it anyway.', 'Steer them to one that fits.', 'Laugh.'], 1], ['A trade-in has hidden damage.', ['Lowball silently.', 'Point it out, price fairly.', 'Ignore it.'], 1]],
  security: [['A regular is too drunk to enter.', ['Let them in.', 'Turn them away, call them a Drift.', 'Shove them.'], 1], ['A fight starts inside.', ['Jump in swinging.', 'Separate, de-escalate, remove.', 'Film it.'], 1], ['A fake ID.', ['Confiscate, refuse entry.', 'Let it slide for $20.', 'Call the police.'], 0]],
};
function runMini(kind, title, o = {}) { return new Promise(res => {
  if (mgActive) return res(null); // review F4: one minigame at a time
  const box = $('mgBox'); $('mg').classList.remove('hide'); const mgTok = Pause.hold('minigame'); let mine = null, ended = false; const finish = v => { if (ended) return; ended = true; if (mgActive === mine) { mgActive = null; $('mg').classList.add('hide'); } Pause.release(mgTok); res(v); };
  const skipBtn = `<div class="row"><button class="ghost" id="mgSkip">${esc(o.straight || 'Skip')}</button></div>`; mgActive = mine = { kind };
  if (kind === 'timing' || kind === 'lockpick') { // press the shown buttons in order: arrows/WASD, d-pad or face buttons, or tap
    const reps = Math.max(2, Math.min(4, o.reps || 3)), sk = o.skill || 0, lock = kind === 'lockpick';
    const len = Math.max(2, Math.min(5, (lock ? 4 : 3) + (reps >= 4 ? 1 : 0) - (sk >= 8 ? 1 : 0))), T0 = 4.5 + len * 1.1 + Math.max(0, sk) * .12;
    const DIRS = ['up', 'right', 'down', 'left'], ARW = { up: '▲', right: '▶', down: '▼', left: '◀' }, KEYL = { up: 'W', right: 'D', down: 'S', left: 'A' }, PADL = { up: 'Y', right: 'B', down: 'A', left: 'X' }, PADC = { up: '#e2b93b', right: '#d8524b', down: '#5bb85d', left: '#3f86d6' };
    let rep = 0, done = 0, part = 0, seq = [], pos = 0, tl = T0, bad = -1;
    const dev = () => padUsedRecently() ? 'pad' : isTouch ? 'touch' : 'key';
    const lab = d => { const v = dev(); return v === 'pad' ? `<b style="color:${PADC[d]}">${PADL[d]}</b><i>${ARW[d]}</i>` : v === 'key' ? `<b>${KEYL[d]}</b><i>${ARW[d]}</i>` : `<b>${ARW[d]}</b>`; };
    const hint = () => ({ pad: 'Press the buttons in order: <span class="k">D-pad</span> or <span class="k">Y B A X</span>.', key: 'Press the keys in order: <span class="k">W A S D</span> or the <span class="k">arrow keys</span>.', touch: 'Tap the buttons below in the order shown.' })[dev()];
    const newRound = () => { seq = Array.from({ length: len }, () => DIRS[(Math.random() * 4) | 0]); pos = 0; tl = T0; bad = -1; draw(); };
    const draw = () => { box.innerHTML = `<h3>${esc(title)}</h3><p class="sub">${hint()} ${lock ? 'Each pin is one sequence.' : 'Mistakes only cost time.'}</p>
      <div class="seq">${seq.map((d, k) => `<span class="sq ${k < pos ? 'ok' : k === pos ? (bad === k ? 'cur bad' : 'cur') : ''}">${lab(d)}</span>`).join('')}</div>
      <div class="track" style="height:8px;margin:8px 0"><div class="zone" id="mt" style="left:0;width:${tl / T0 * 100}%"></div></div>
      <div class="big" id="ms">${done} / ${reps}</div>
      <div class="dpad">${DIRS.map(d => `<button class="ghost dp-${d}" data-d="${d}">${ARW[d]}</button>`).join('')}</div>
      <div class="row"><button class="ghost" id="mgSkip">${esc(o.straight || 'Skip')}</button></div>`;
      box.querySelectorAll('[data-d]').forEach(b => b.onpointerdown = e => { e.preventDefault(); press(b.dataset.d); }); $('mgSkip').onclick = () => finish(null); };
    const endRound = ok => { if (ok) done++; else part += pos / len * .5; rep++; if (rep >= reps) { draw(); return setTimeout(() => finish(Math.min(1, (done + part) / reps)), 300); } setTimeout(newRound, 250); };
    const press = d => { if (!seq.length || pos >= len) return; if (d === seq[pos]) { pos++; bad = -1; A.sfx('notify'); if (pos >= len) { draw(); return endRound(true); } } else { bad = pos; tl -= .6; } draw(); };
    const KM = { arrowup: 'up', w: 'up', arrowright: 'right', d: 'right', arrowdown: 'down', s: 'down', arrowleft: 'left', a: 'left' };
    mgActive.seq = true; mgActive.key = k => { if (KM[k]) press(KM[k]); }; mgActive.dir = press;
    let last = performance.now(); const loop = now => { if (!mgActive) return; const dt = Math.min(.05, (now - last) / 1000); last = now; if (pos < len) { if (mgActive.hold > 0) mgActive.hold -= dt; else tl -= dt; const mt = $('mt'); if (mt) mt.style.width = Math.max(0, tl / T0 * 100) + '%'; if (tl <= 0) { tl = 1e9; endRound(false); } } requestAnimationFrame(loop); };
    newRound(); requestAnimationFrame(loop); return; }
  if (kind === 'order') { const ITEMS = ['Stack', 'Fries', 'Drink', 'Shake', 'Salad']; let round = 0, good = 0; const R = 5; let tick; let cur = [], made = [];
    const next = () => { if (round >= R) { clearInterval(tick); return finish(good / R); } cur = Array.from({ length: 2 + (Math.random() * 3 | 0) }, () => ITEMS[(Math.random() * 5) | 0]); made = []; round++; let tl = 13; draw(tl); clearInterval(tick); tick = setInterval(() => { if (mgActive && mgActive.hold > 0) { mgActive.hold -= .1; return; } tl -= .1; if (tl <= 0) { next(); } else $('mt') && ($('mt').style.width = tl / 13 * 100 + '%'); }, 100); };
    const draw = () => { box.innerHTML = `<h3>${esc(title)}</h3><p class="sub">Ticket ${round}/${R}. Build the order with keys <span class="k">1</span>–<span class="k">5</span>, <span class="k">Enter</span> to serve, <span class="k">Backspace</span> to remake.</p><div class="ticket">${cur.join(' · ')}</div><div class="track" style="height:8px"><div class="zone" id="mt" style="left:0;width:100%;background:var(--gold)"></div></div><p>On the tray: <b>${made.join(' · ') || '—'}</b></p><div class="row">${ITEMS.map((t, i) => `<button class="ghost" data-it="${i}">${i + 1} ${t}</button>`).join('')}</div><div class="row"><button id="mgServe">Serve</button><button class="ghost" id="mgRemake">Remake</button></div><p class="sub">Served right: ${good}</p>${skipBtn}`; $('mgServe').onclick = () => mgActive.key('enter'); $('mgRemake').onclick = () => mgActive.key('backspace');
      box.querySelectorAll('[data-it]').forEach(b => b.onclick = () => mgActive.key(String(+b.dataset.it + 1))); $('mgSkip').onclick = () => { clearInterval(tick); finish(null); }; };
    mgActive.key = k => { if (k >= '1' && k <= '5') { made.push(ITEMS[+k - 1]); draw(); } if (k === 'backspace') { made = []; draw(); } if (k === 'enter') { const a = [...cur].sort().join(), b = [...made].sort().join(); if (a === b) good++; next(); } }; next(); return; }
  if (kind === 'typing') { const words = 'deploy merge commit refactor query index cache render client server bucket schema token patch build release review ticket sprint vector'.split(' '); let ok = 0, tot = 0, w = words[(Math.random() * words.length) | 0], typed = '', tl = 30;
    const draw = () => { box.innerHTML = `<h3>${esc(title)}</h3><p class="sub">${isTouch || padUsedRecently() ? 'Tap the matching word.' : 'Type the word, <span class="k">Enter</span> to submit.'} <span id="mgTl">${Math.ceil(tl)}</span>s left.</p><div class="ticket" style="font-size:28px">${w}</div>${isTouch || padUsedRecently() ? `<div class="row">${choices.map(c => `<button class="ghost" data-w="${c}">${c}</button>`).join('')}</div>` : `<div class="big">${esc(typed) || '&nbsp;'}</div>`}<p class="sub">Clean: ${ok}</p>${skipBtn}`; $('mgSkip').onclick = () => { clearInterval(tm); finish(null); };
      box.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { if (b.dataset.w === w) ok++; tot++; w = words[(Math.random() * words.length) | 0]; pickChoices(); draw(); }); };
    let choices = []; const pickChoices = () => { const near = words.filter(x => x !== w && (x[0] === w[0] || x.length === w.length)); const rest = words.filter(x => x !== w).sort(() => Math.random() - .5); const set = new Set([w, ...near.sort(() => Math.random() - .5).slice(0, 2)]); for (const x of rest) { if (set.size >= 4) break; set.add(x); } choices = [...set].sort(() => Math.random() - .5); }; pickChoices();
    const tm = setInterval(() => { if (mgActive && mgActive.hold > 0) { mgActive.hold -= 1; return; } tl -= 1; if (tl <= 0) { clearInterval(tm); finish(Math.min(1, ok / 7)); } else if ($('mgTl')) $('mgTl').textContent = Math.ceil(tl); }, 1000);
    mgActive.key = k => { if (k === 'enter') { tot++; if (typed === w) ok++; typed = ''; w = words[(Math.random() * words.length) | 0]; } else if (k === 'backspace') typed = typed.slice(0, -1); else if (k.length === 1) typed += k; draw(); }; draw(); return; }
  if (kind === 'judgment') { const pool = JUDG[o.pool] || JUDG[{ patrol: 'patrol', clerk: 'clerk', sales: 'sales', security: 'security' }[o.pool]] || JUDG.interview; let i = 0, good = 0;
    const draw = () => { if (i >= pool.length) return finish(good / pool.length); const [q, a] = pool[i]; box.innerHTML = `<h3>${esc(title)}</h3><p class="sub">${i + 1} of ${pool.length}</p><div class="ticket">${esc(q)}</div><div class="opts" style="display:grid;gap:8px">${a.map((t, k) => `<button class="ghost" data-a="${k}">${k + 1}. ${esc(t)}</button>`).join('')}</div>${skipBtn}`;
      box.querySelectorAll('[data-a]').forEach(b => b.onclick = () => mgActive.key(String(+b.dataset.a + 1))); $('mgSkip').onclick = () => finish(null); };
    mgActive.key = k => { if (k >= '1' && k <= '3') { if (+k - 1 === pool[i][2]) good++; i++; draw(); } }; draw(); return; }
  $('mgSkip').onclick = () => finish(null);
}); }
function mgKey(k, e) { if (mgActive && mgActive.key) { e.preventDefault(); mgActive.key(k); } }

// ---------- Phone ----------
const APPS = [['Castings', '#9c36b5', '★'], ['Mail', '#8a6d3b', '✉'], ['Loop', '#e1306c', 'L'], ['Drift', '#111', 'D'], ['Bank', '#1d6f42', '$'], ['Jobs', '#2b59c3', 'J'], ['Homes', '#c97b2b', 'H'], ['Contacts', '#6d597a', 'C'], ['Calendar', '#b23a48', '31'], ['Map', '#0b7a75', 'M'], ['Camera', '#333', '◉'], ['Wire', '#d4af37', 'W'], ['Settings', '#555', '⚙']];
function togglePhone() { const ph = $('phone'); if (ph.classList.contains('hide')) { ph.classList.remove('hide'); phoneHome(); } else ph.classList.add('hide'); }
$('pHome').onclick = () => phoneHome();
function phoneHome() { $('pScr').innerHTML = `<div class="apps">${[...APPS, ...((S.biz || []).length ? [['Business', '#f08c00', '▣']] : []), ...(S.emp && (S.emp.moved || S.emp.connect >= 0) || S.misc.stash > 0 ? [['Burner', '#2f3e46', '▮']] : [])].map(([n, c, g]) => `<button class="app" data-app="${n}"><i style="background:${c}">${g}</i>${n}</button>`).join('')}</div>
  <div class="li"><span>${Sim.weatherOf().name}</span><span class="r">${Sim.tempC()}°C</span></div><div class="li"><span>Balance</span><span class="r">${Sim.fmtMoney(S.money)}</span></div>${S.invites.filter(v => v.day === Sim.dayIndex()).map(v => `<div class="li"><span>${esc(citizens[v.cid].name)} · ${esc(M.lots[v.lot].name)}</span><span class="r">${v.hour - 12} PM</span></div>`).join('')}`;
  $('pScr').querySelectorAll('[data-app]').forEach(b => b.onclick = () => openApp(b.dataset.app)); }
function openApp(a) { const s = $('pScr'); const back = '<button class="ghost" id="pBack" style="min-height:30px;padding:4px 10px;margin-bottom:6px">‹ Home</button>';
  const bindBack = () => { const b = $('pBack'); if (b) b.onclick = phoneHome; };
  if (a === 'Loop' || a === 'Wire') { const posts = a === 'Wire' ? S.feed.filter(p => p.news) : S.feed; s.innerHTML = `${back}<h4>${a === 'Loop' ? 'Loop' : 'The Wire'}</h4>${a === 'Loop' ? `<p class="sub" style="font-size:12px">${esc(S.handle)} · ${S.followers.toLocaleString()} followers · fame ${Math.round(S.fame)}<br>Trending this week: <b style="color:var(--gold)">${trendNow()[0]}</b>${S.misc.lastPostWhy ? `<br>Last post: ${S.misc.lastPostWhy}` : ''}</p><button id="lPost">Post a photo from here</button>` : ''}
    ${posts.slice(0, 40).map(p => `<div class="post ${p.news ? 'news' : ''}"><div class="who">${esc(p.who)} · ${Sim.clockText(p.t)}</div><b>${esc(p.text)}</b>${p.img ? `<img src="${p.img}" alt="">` : ''}${p.likes != null ? `<div class="who">♥ ${p.likes}</div>` : ''}</div>`).join('') || '<p class="sub">Quiet so far. The town posts as things happen.</p>'}`; bindBack(); if ($('lPost')) $('lPost').onclick = postLoop; return; }
  if (a === 'Mail') { S.mail = S.mail || []; s.innerHTML = `${back}<h4>Mail</h4>${S.mail.map((m, i) => `<div class="post" style="cursor:pointer" data-m="${i}"><div class="who">${esc(m.from)} · ${Sim.clockText(m.t)}</div><b>${esc(m.subject)}</b>${m.open ? `<p style="white-space:pre-line;margin:6px 0 0">${esc(m.body)}</p>` : ''}</div>`).join('') || '<p class="sub">No mail.</p>'}`; bindBack();
    s.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { const m = S.mail[+b.dataset.m]; m.open = !m.open; m.read = true; openApp('Mail'); }); return; }
  if (a === 'Camera') return postLoop();
  if (a === 'Drift') { const dests = [['Home', S.home >= 0 ? M.lots[S.home].door : null], ['Work', S.jobs[0] && S.jobs[0].venue >= 0 ? M.lots[S.jobs[0].venue].door : null], ['GPS waypoint', S.gps]].filter(d => d[1]).concat(Object.entries({ 'The Exchange': [17, 10], 'Morrow': [15, 16], 'Ash Courts': [10, 15], 'Sterling Quay': [22, 16], 'Crown Island': [24, 8], 'North Borough': [15, 3], 'Arcadia': [12, 21], 'Lumen Hills': [20, 22], 'Sable Key': [27, 16], 'Lone Star': [7, 3], 'Southworks': [19, 16], 'Bell Basin': [7, 9] }).map(([n, [c, r]]) => [n, { x: M.cellX(c) + 40, z: M.cellZ(r) + 40 }]));
    s.innerHTML = `${back}<h4>Drift</h4><p class="sub" style="font-size:12px">Rides across Port Sterling. ${S.jobs.find(j => j.id === 'drift') ? 'Driver mode: drive anywhere with a passenger request active.' : ''}</p>${dests.map(([n, p], i) => `<div class="li"><span>${n}</span><button class="ghost" data-d="${i}" style="min-height:30px;padding:4px 10px">Go</button></div>`).join('')}`;
    bindBack(); s.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { const [n, p] = dests[+b.dataset.d]; driftTo(p.x, p.z, n); }); return; }
  if (a === 'Bank') { s.innerHTML = `${back}<h4>Sterling Mutual</h4><div class="big">${Sim.fmtMoney(S.money)}</div><p class="sub" style="font-size:12px">Bills on the 1st: ${S.bills.map(b => `${esc(b.name)} ${Sim.fmtMoney(b.amt)}`).join(' · ') || 'none'}${S.car && S.car.loan ? ` · Car ${Sim.fmtMoney(S.car.loan)}` : ''}${S.car ? ' · Insurance $140' : ''}</p>
    ${S.debts.map((d, i) => `<div class="li"><span>${esc(d.name)} ${Sim.fmtMoney(d.bal)}</span><button class="ghost" data-pay="${i}" style="min-height:30px;padding:4px 10px">Pay $500</button></div>`).join('')}${S.lateDays ? `<p style="color:var(--bad)">Rent is ${S.lateDays} days late.</p>` : ''}
    ${S.ledger.slice(0, 30).map(l => `<div class="li"><span>${esc(l.what)}<br><small style="color:var(--mute)">${Sim.dateOf(l.t).mname.slice(0, 3)} ${Sim.dateOf(l.t).dom} · ${Sim.clockText(l.t)}</small></span><span class="r" style="color:${l.amt < 0 ? 'var(--cream)' : 'var(--good)'}">${l.amt < 0 ? '−' : '+'}${Sim.fmtMoney(Math.abs(l.amt))}</span></div>`).join('')}`;
    bindBack(); s.querySelectorAll('[data-pay]').forEach(b => b.onclick = () => { const d = S.debts[+b.dataset.pay]; const amt = Math.min(500, d.bal, S.money); if (amt > 0) { Sim.pay(amt, d.name + ' extra payment'); d.bal -= amt; if (d.bal < 1) S.debts.splice(+b.dataset.pay, 1); } openApp('Bank'); }); return; }
  if (a === 'Jobs') { const px = player.x, pz = player.z; const list = Sim.JOBS.filter(j => !j.gig).map(j => ({ j, L: Sim.nearestVenue(j, px, pz) })).filter(x => x.L).sort((a, b) => Math.hypot(a.L.door.x - px, a.L.door.z - pz) - Math.hypot(b.L.door.x - px, b.L.door.z - pz));
    s.innerHTML = `${back}<h4>Jobs near you</h4>${S.jobs.map(j => `<div class="li"><span><b>${esc(Sim.jobDef(j).ladder[j.level])}</b><br><small>${j.venue >= 0 ? esc(M.lots[j.venue].name) : 'Gig'} · ${j.start}:00 · ${Sim.fmtMoney(Sim.wageOf(j))}/hr</small></span><span class="r">yours</span></div>`).join('')}
    ${list.map(({ j, L }, i) => { const why = (j.req ? j.req(S) : '') || (j.age && S.age < j.age ? 'Age ' + j.age + '+' : ''); return `<div class="li"><span>${esc(j.title)} · ${Sim.fmtMoney(j.wage)}/hr<br><small style="color:var(--mute)">${esc(L.name)}, ${esc(L.district)} · ${(Math.hypot(L.door.x - px, L.door.z - pz) / 1000).toFixed(1)} km${why ? ' · needs ' + why : ''}</small></span><button class="ghost" data-g="${i}" style="min-height:30px;padding:4px 10px">GPS</button></div>`; }).join('')}
    <div class="li"><span>Drift driver (gig) · your car, your hours</span><button class="ghost" id="jDrift" style="min-height:30px;padding:4px 10px" ${S.car ? '' : 'disabled'}>${S.jobs.find(j => j.id === 'drift') ? 'Drive now' : 'Sign up'}</button></div><p class="sub" style="font-size:12px">Apply in person — walk in and ask about work.</p>`;
    bindBack(); s.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { const L = list[+b.dataset.g].L; setGps(L.door.x, L.door.z, L.name); }); $('jDrift').onclick = () => { if (!S.jobs.find(j => j.id === 'drift')) Sim.hire(S, Sim.JOBS.find(j => j.id === 'drift'), null); startDriftGig(); }; return; }
  if (a === 'Homes') { const R = Math.random; const pool = ['projects', 'apartment', 'house', 'condo', 'mansion'].flatMap(t => { const arr = M.lots.filter(L => L.type === t && L.id !== S.home); return Array.from({ length: t === 'mansion' ? 1 : 3 }, () => arr[(Math.abs(Math.sin(Sim.dayIndex() * 13 + arr.length + t.length * 7 + R() * 0)) * 1e4 | 0) % arr.length]); }).filter(Boolean);
    const seen = new Set(); const list = pool.filter(L => !seen.has(L.id) && seen.add(L.id)).sort((a, b) => a.rent - b.rent);
    s.innerHTML = `${back}<h4>Homes</h4><p class="sub" style="font-size:12px">Move-in: first month + deposit. Landlords want income of 2× rent${S.record.length ? ' — and they run background checks' : ''}.</p>${list.map((L, i) => `<div class="li"><span>${esc(L.name)}<br><small style="color:var(--mute)">${esc(L.district)} · ${L.type}${L.type === 'condo' || L.type === 'mansion' || L.type === 'house' ? ' · buy ' + Sim.fmtMoney(L.price) : ''}</small></span><span><span class="r">${Sim.fmtMoney(L.rent)}/mo</span><br><button class="ghost" data-h="${i}" style="min-height:28px;padding:2px 8px">Rent</button>${L.price && L.type !== 'projects' && L.type !== 'apartment' ? `<button class="ghost" data-b="${i}" style="min-height:28px;padding:2px 8px">Buy</button>` : ''}<button class="ghost" data-g="${i}" style="min-height:28px;padding:2px 8px">GPS</button></span></div>`).join('')}`;
    bindBack(); s.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { const L = list[+b.dataset.g]; setGps(L.door.x, L.door.z, L.name); });
    s.querySelectorAll('[data-h]').forEach(b => b.onclick = () => { const L = list[+b.dataset.h]; const inc = S.jobs.reduce((a, j) => a + Sim.wageOf(j) * Sim.jobDef(j).hours * 22, 0); const move = L.rent * 2;
      if (S.money < move) return notify(`Move-in costs ${Sim.fmtMoney(move)}.`, 'warn'); if (inc < L.rent * 2 && S.money < L.rent * 8) return notify('Application denied: income under 2× rent.', 'warn'); if (S.record.length && Math.random() < .5 && L.type !== 'projects') return notify('Application denied after the background check.', 'warn');
      Sim.pay(move, 'Move-in: ' + L.name); moveIn(L, 'rent'); openApp('Homes'); });
    s.querySelectorAll('[data-b]').forEach(b => b.onclick = () => { const L = list[+b.dataset.b]; const down = L.price * .2; if (S.money < down) return notify(`20% down is ${Sim.fmtMoney(down)}.`, 'warn'); Sim.pay(down, 'Down payment: ' + L.name); moveIn(L, 'own'); S.bills.push({ name: 'Mortgage — ' + L.name, amt: Math.round(L.price * .8 * .0062) }); openApp('Homes'); }); return; }
  if (a === 'Contacts') { s.innerHTML = `${back}<h4>Contacts</h4>${S.contacts.map(id => { const c = citizens[id]; return `<div class="li"><span><b>${esc(c.name)}</b>${c.alive ? '' : ' (died)'}<br><small style="color:var(--mute)">${Sim.relWord(c)} · ♥ ${Math.round(c.aff)} · trust ${Math.round(c.trust)}</small></span>${c.alive ? `<button class="ghost" data-c="${id}" style="min-height:30px;padding:4px 10px">Hang out</button>` : ''}</div>`; }).join('') || '<p class="sub">Talk to people and exchange numbers.</p>'}
`;
    bindBack(); s.querySelectorAll('[data-c]').forEach(b => b.onclick = async () => { const c = citizens[+b.dataset.c]; const yes = c.aff + Sim.chemistry(c) * 5 > 25 && Math.random() < .8; if (!yes) return notify(`${c.name} can't make it.`); $('phone').classList.add('hide'); await skip(150, `Hanging out with ${c.name}`); c.aff += 6; c.trust += 4; bumpNeed({ social: 35, fun: 25 }); if (S.money > 30) Sim.pay(30, 'Out with ' + c.name); }); return; }
  if (a === 'Calendar') { const d = Sim.dateOf(); const rows = []; for (let i = 0; i < 7; i++) { const di = Sim.dayIndex() + i; const dd = Sim.dateOf(di * 1440); const items = S.jobs.filter(j => !Sim.jobDef(j).gig && Sim.isWorkday(j, di)).map(j => `${Sim.jobDef(j).ladder[j.level]} ${j.start}:00`); if (dd.dom === 1) items.push('Rent & bills due 9 AM'); if (dd.month === 11 && dd.dom === 25) items.push('Christmas'); if (dd.month === 11 && dd.dom === 31) items.push('New Year\'s Eve — the clubs are packed'); (S.bookings || []).filter(b => b.day === di && !b.done).forEach(b => items.push(`${b.title} ${b.hour}:00`)); S.invites.filter(v => v.day === di).forEach(v => items.push(`${citizens[v.cid].name.split(' ')[0]} @ ${M.lots[v.lot].name} ${v.hour - 12}PM`));
      rows.push(`<div class="li"><span><b>${dd.wname.slice(0, 3)} ${dd.mname.slice(0, 3)} ${dd.dom}</b><br><small style="color:var(--mute)">${esc(items.join(' · ') || 'Free')}</small></span></div>`); }
    s.innerHTML = `${back}<h4>${d.mname} ${d.year}</h4>${rows.join('')}`; bindBack(); return; }
  if (a === 'Map') { $('phone').classList.add('hide'); return toggleBigMap(); }
  if (a === 'Burner') return burner(s, back, bindBack);
  if (a === 'Castings') { if (!(S.castings || []).length) Sim.rollCastings(Sim.dayIndex()); const day = Sim.dayIndex(); const offers = (S.castings || []).filter(o => o.day > day - 0 && !(S.bookings || []).some(b => b.id === o.id)); const bk = (S.bookings || []).filter(b => !b.done);
    const car = k => { const e = Sim.entState(k), D = Sim.ENT[k]; return `${D.name}: <b>${D.ladder[e.level]}</b> · ${e.credits} credit${e.credits === 1 ? '' : 's'}${e.level < 3 ? ` (next: ${D.credits[e.level]} credits + Fame ${D.fame[e.level + 1]})` : ''}`; };
    const when = o => `${o.day === day + 1 ? 'Tomorrow' : 'In ' + (o.day - day) + ' days'} ${o.hour}:00`;
    s.innerHTML = `${back}<h4>Castings</h4><p class="sub" style="font-size:12px">${car('model')}<br>${car('actor')}<br>How you look today: ${Math.round(Sim.lookScore() * 100)}/100 (Condition, hygiene, a fresh cut or outfit)</p>
      ${bk.length ? `<h5>BOOKED</h5>${bk.map(b => `<div class="li"><span><b>${b.title}</b><br><small style="color:var(--mute)">${esc(M.lots[b.lot].name)} · ${b.day === day ? 'Today' : when(b)} ${b.day === day ? b.hour + ':00' : ''}</small></span><span class="r">${Sim.fmtMoney(b.pay)}<br><button class="ghost" data-gps="${b.lot}" style="padding:2px 8px;font-size:11px">GPS</button></span></div>`).join('')}` : ''}
      <h5>OPEN CALLS</h5>${offers.map((o, i) => `<div class="li"><span><b>${o.title}</b> <small>(${Sim.ENT[o.kind].name.toLowerCase()})</small><br><small style="color:var(--mute)">${esc(M.lots[o.lot].name)}, ${M.lots[o.lot].district} · ${when(o)}${Sim.ENT[o.kind].fame[o.level] ? ' · wants Fame ' + Sim.ENT[o.kind].fame[o.level] + '+' : ''}</small></span><span class="r">${Sim.fmtMoney(o.pay)}<br><button data-apply="${o.id}" style="padding:2px 8px;font-size:11px">Apply · ${Math.round(Sim.castChance(o) * 100)}%</button></span></div>`).join('') || '<p class="sub">No open calls right now. New ones come in every day.</p>'}`;
    bindBack(); s.querySelectorAll('[data-gps]').forEach(x => x.onclick = () => { const L = M.lots[+x.dataset.gps]; setGps(L.door.x, L.door.z, L.name); });
    s.querySelectorAll('[data-apply]').forEach(x => x.onclick = () => { const o = S.castings.find(q => q.id === x.dataset.apply); if (!o) return; S.castings = S.castings.filter(q => q !== o);
      if (Math.random() < Sim.castChance(o)) { (S.bookings = S.bookings || []).push({ ...o, done: false }); const L = M.lots[o.lot]; setGps(L.door.x, L.door.z, L.name); notify(`Booked: ${o.title} at ${L.name}, ${o.day === day + 1 ? 'tomorrow' : 'in ' + (o.day - day) + ' days'} at ${o.hour}:00. Be on time.`, 'gold'); }
      else notify('“We went another direction.” Look sharp, build your name, try again.', 'warn'); openApp('Castings'); }); return; }
  if (a === 'Business') { s.innerHTML = `${back}<h4>Your businesses</h4>${(S.biz || []).map((b, i) => { const L = M.lots[b.lot], f = Sim.bizForecast(b), wk = (b.log || []).slice(-7).reduce((x, e) => x + e.net, 0); return `<div class="li"><span><b>${esc(L.name)}</b><br><small style="color:var(--mute)">${L.district} · rep ${Math.round(b.rep * 100)} · ${b.mgr ? 'managed' : 'you mind it'} · ${b.price} prices${f.away ? ' · <span style="color:var(--warn)">unattended</span>' : ''}</small></span><span class="r">${wk >= 0 ? '+' : ''}${Sim.fmtMoney(wk)}<br><small>7 days</small><br><button class="ghost" data-go="${i}" style="padding:2px 8px;font-size:11px">GPS</button></span></div>`; }).join('')}<p class="sub" style="font-size:12px">Manage a place from its back office (go inside → the work desk).</p>`; bindBack(); s.querySelectorAll('[data-go]').forEach(x => x.onclick = () => { const L = M.lots[S.biz[+x.dataset.go].lot]; setGps(L.door.x, L.door.z, L.name); }); return; }
  if (a === 'Settings') { s.innerHTML = `${back}<h4>Settings</h4><div class="li"><span>Graphics</span><span class="r">${GFX === 'high' ? 'High (shading + glow)' : 'Fast'}</span></div><button class="ghost" id="sGfx">Switch to ${GFX === 'high' ? 'Fast' : 'High'} </button><p></p><button id="sSave">Save now</button><p></p><button class="ghost" id="sQuit">Save & quit to title</button><p></p><div class="li"><span>Mature content</span><span class="r">${EM.mature() ? 'On' : 'Off'}</span></div><button class="ghost" id="sMature">Turn mature content ${EM.mature() ? 'off' : 'on'}</button><p class="sub" style="font-size:12px">The harder drug register (powder, rock, pills). On by default in the prototype.</p><p class="sub" style="font-size:12px;margin-top:14px">Saves live in this browser only.</p>`; bindBack(); $('sMature').onclick = () => { EM.setMature(!EM.mature()); openApp('Settings'); }; $('sSave').onclick = () => { if (Sim.save()) notify('Saved.'); else saveFailed(); }; $('sQuit').onclick = () => leave(false); $('sGfx').onclick = () => { setGfx(GFX === 'high' ? 'low' : 'high'); notify('Graphics: ' + (GFX === 'high' ? 'High' : 'Fast') + '.'); openApp('Settings'); }; }
}
// ---------- Loop: what makes a post land (doc §7) — not random: place, timing, look, company, the week's trend, craft, consistency ----------
const TRENDS = [['#NightOut', c => ['club', 'bar'].includes(c.type) || c.night > .5], ['#GymLife', c => c.type === 'gym'], ['#Foodie', c => ['diner', 'cafe', 'fastfood'].includes(c.type)], ['#CityViews', c => !c.inside && c.wealth > .6],
  ['#OOTD', c => c.fresh || c.type === 'clothing'], ['#BeachDay', c => c.zone === 'B'], ['#Hometown', c => !c.inside && c.wealth < .4], ['#GoldenHour', c => !c.inside && c.hour >= 16.5 && c.hour < 19.5]];
function trendNow() { const wk = Math.floor(Sim.dayIndex() / 7); return TRENDS[(wk * 7 + 3) % TRENDS.length]; }
const stars = v => v >= 1.25 ? '★★★' : v >= .95 ? '★★' : '★';
function postLoop() { const img = snap(); const [r, c] = M.toCell(player.x, player.z); const place = interior ? interior.lot.name : M.districtName(r, c); const hour = Sim.hourOf(), night = Sim.sunInfo().night;
  const ctx = { type: interior ? interior.lot.type : null, inside: !!interior, wealth: M.ZONES[M.zoneAt(r, c)]?.wealth || .4, zone: M.zoneAt(r, c), hour, night, fresh: S.misc.freshDay != null && Sim.dayIndex() - S.misc.freshDay <= 2 };
  const fPlace = interior ? ({ club: 2.2, bar: 1.4, gym: 1.3, clothing: 1.25, cafe: 1.1 }[interior.lot.type] || 1) : ctx.wealth * 1.6 + night * .4;
  const fTime = hour >= 18 && hour < 23.5 ? 1.25 : hour >= 11 ? 1 : hour >= 7 ? .9 : .6;
  const fLook = .6 + Sim.lookScore() * .6;
  const crowd = interior ? interior.people.length : walkers.list.filter(w => Math.hypot(w.g.position.x - player.x, w.g.position.z - player.z) < 15).length;
  const friend = (interior ? interior.people.map(p => p.cit) : walkers.list.filter(w => Math.hypot(w.g.position.x - player.x, w.g.position.z - player.z) < 8).map(w => w.cit)).some(cc => cc && S.contacts.includes(cc.id));
  const fPeople = 1 + Math.min(5, crowd) * .06 + (friend ? .2 : 0);
  const [tag, test] = trendNow(); const onTrend = test(ctx); const fTrend = onTrend ? 1.6 : 1;
  const fCraft = (1 + S.skills['Music & Art'] * .1) * (S.misc.portfolio ? 1.5 : 1) * (S.traits.includes('Creative') ? 1.5 : 1);
  const day = Sim.dayIndex(), lastDay = S.misc.lastPostDay; S.misc.streak = lastDay === day ? (S.misc.streak || 1) : lastDay === day - 1 ? (S.misc.streak || 0) + 1 : 1; S.misc.lastPostDay = day;
  const last = S.misc.lastPost ?? -999; const fFatigue = S.t - last < 240 ? .3 : 1; S.misc.lastPost = S.t; const fStreak = 1 + Math.min(7, S.misc.streak) * .05;
  const gain = Math.max(1, Math.round((4 + Math.sqrt(S.followers) * .6) * fPlace * fTime * fLook * fPeople * fTrend * fCraft * fStreak * fFatigue * (.85 + Math.random() * .3)));
  S.followers += gain; { const ob = interior && Sim.ownedBiz(interior.lot.id); if (ob) { ob.followers = (ob.followers || 0) + Math.round(gain * .8); ob.rep = Math.min(1.6, ob.rep + .01); } } S.fame = Math.min(100, Math.log10(S.followers + 1) * 18 - 18); if (S.misc.portfolio) S.misc.portfolio--;
  S.feed.unshift({ who: S.handle, text: `${place} ${onTrend ? tag : ['✨', '', 'tonight', 'no filter', 'home'][(Math.random() * 5) | 0]}`, img, t: S.t, likes: Math.round(gain * (3 + Math.random() * 4)) }); bumpNeed({ fun: 6, social: 4 }); Sim.addXp('Music & Art', 1);
  // a geotag is a public claim about where you were and when — and the evidence system reads it exactly that way
  const near = S.cases.filter(cs => !cs.closed && cs.x != null && S.t - (cs.t ?? -1e9) < 120 && Math.hypot(cs.x - player.x, cs.z - player.z) < 220); for (const cs of near) Sim.addEvidence(cs, 1.5, 'geotagged post');
  S.misc.lastPostWhy = `Place ${stars(fPlace)} · Timing ${stars(fTime)} · Look ${stars(fLook)} · Company ${stars(fPeople * (friend ? 1.1 : 1))}${onTrend ? ` · on trend ${tag}` : ''}${fFatigue < 1 ? ' · too soon after your last post' : ''}${S.misc.streak > 1 ? ` · ${S.misc.streak}-day streak` : ''}`;
  notify(`Posted to Loop. +${gain} followers. ${S.misc.lastPostWhy}`, 'gold'); if (near.length) setTimeout(() => notify('That geotag puts you right where something just happened. Somebody will notice.', 'warn'), 1800); openApp('Loop'); }
function snap() { renderer.render(interior ? interior.scene : scene, camera); const c = document.createElement('canvas'); c.width = 320; c.height = 200; const src = renderer.domElement; const ar = src.width / src.height; let sw = src.width, sh = src.height; if (ar > 1.6) sw = sh * 1.6; else sh = sw / 1.6; c.getContext('2d').drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, 320, 200); return c.toDataURL('image/jpeg', .7); }
function moveIn(L, how) { S.bills = S.bills.filter(b => !b.rent); S.home = L.id; S.lease = how; S.lateDays = 0; S.couch = -1; if (how === 'rent') S.bills.push({ name: 'Rent — ' + L.name, amt: S.partner >= 0 ? Math.round(L.rent / 2) : L.rent, rent: true }); if (S.partner >= 0) citizens[S.partner].home = L.id; notify(`Home: ${L.name}, ${L.district}.`, 'gold'); setGps(L.door.x, L.door.z, 'Home'); }
// Drift gig
let gig = null;
function startDriftGig() { $('phone').classList.add('hide'); if (!S.car) return; const keys = [...M.nodes.keys()]; const pick = (minD, maxD, fx, fz) => { for (let i = 0; i < 200; i++) { const [x, z] = M.parseNode(keys[(Math.random() * keys.length) | 0]); const d = Math.hypot(x - fx, z - fz); if (d > minD && d < maxD) return { x, z }; } return null; };
  const pu = pick(150, 600, player.x, player.z); if (!pu) return; gig = { stage: 'pickup', pu, dest: pick(500, 1500, pu.x, pu.z), t0: S.t }; setGps(pu.x, pu.z, 'Drift pickup'); notify('Drift: ride request accepted. Head to the pickup.', 'gold'); }
// on set: be at the place within the booking window and the shoot starts
// ---------- the trade past the corner: the connect at the port, and the Burner (stashes, crew, sets, money) ----------
function connectPanel(k = 'weed') { const e = EM.E(), c = citizens[e.connect], d = Sim.dayIndex(); if (!c) return; const opts = []; if (!EM.kinds().includes(k)) k = 'weed';
  const take = (i, front) => { const r = EM.buy(i, front, k); closePanel(); notify(`${r.n} ${EM.PRODUCTS[k].name.toLowerCase()} on you${front ? `, ${Sim.fmtMoney(e.owed)} owed in a week` : ''}. Get them somewhere safe.`, 'warn'); };
  if (e.owed) opts.push({ label: 'Pay what you owe', right: Sim.fmtMoney(e.owed), disabled: S.money < e.owed, fn: () => { EM.payOwed(); closePanel(); notify(`${c.name.split(' ')[0]} counts it twice. "We're good."`, 'gold'); } });
  if (e.cutOff) return panel(c.name, '"Not until we\'re square."', [...opts, { label: 'Leave', fn: closePanel }]);
  if (EM.kinds().length > 1) for (const kk of EM.kinds()) if (kk !== k) opts.push({ label: `Talk ${EM.PRODUCTS[kk].name.toLowerCase()} instead`, right: Sim.fmtMoney(EM.unitPrice(0, d, kk)) + '/pk', fn: () => connectPanel(kk) });
  EM.SIZES.forEach((z, i) => { const cost = Math.round(z.n * EM.unitPrice(i, d, k)), ok = EM.sizeOk(i); opts.push({ label: `${z.n.toLocaleString()} ${EM.PRODUCTS[k].name.toLowerCase()}${ok ? '' : ` — needs ${z.need}`}`, right: Sim.fmtMoney(cost), disabled: !ok || S.money < cost, fn: () => take(i, false) }); });
  if (c.trust >= 40 && !e.owed) opts.push({ label: 'Ask them to front you 100 (pay back in 7 days, +15%)', fn: () => take(1, true) });
  opts.push({ label: 'Leave', fn: closePanel }); const mk = EM.market(d, k);
  panel(`The connect — ${c.name}`, `The container port, after dark. ${EM.PRODUCTS[k].name}: ${Sim.fmtMoney(EM.unitPrice(0, d, k))} a package this week${mk.why === 'seizure' ? ' — customs took a container, everything costs more' : mk.why === 'flood' ? ' — the city is flooded, it\'s cheap' : ''}.`, opts); }
function burner(s, back, bindBack) { const e = EM.E(), d = Sim.dayIndex(), con = citizens[e.connect], acts = [];
  const btn = (label, fn, dis) => { acts.push(fn); return `<button class="ghost" data-act="${acts.length - 1}" ${dis ? 'disabled' : ''} style="min-height:28px;padding:3px 8px;font-size:12px;margin:3px 4px 0 0">${label}</button>`; };
  const near = L => interior ? interior.lot && interior.lot.id === L.id : Math.hypot(player.x - L.door.x, player.z - L.door.z) < 30;
  const CN = { courts: 'purple', morrow: 'green', works: 'orange', mc: 'magenta (the club)' }; const dot = g => `<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${g.color};margin:0 3px"></span>`;
  let h = `${back}<h4>Burner</h4><p class="sub" style="font-size:12px">Standing: <b style="color:var(--gold)">${EM.title()}</b> · ${EM.volume7().toLocaleString()} packages, ${Sim.fmtMoney(EM.value7())} street value in 7 days${EM.kinds().map(k => { const m = EM.market(d, k); return m.why ? `<br>${EM.PRODUCTS[k].name}: ${m.why === 'seizure' ? 'a port seizure — dear to buy, dear on the street' : 'a flood — cheap to buy, cheap on the street'}.` : ''; }).join('')}</p>`;
  { const ks = EM.KINDS.filter(k => EM.carried(k) > 0); h += `<div class="li"><span>On you</span><span class="r">${ks.length ? '' : 'nothing'}</span></div>`; for (const k of ks) h += `<div class="li"><span>${EM.PRODUCTS[k].name} · ${EM.carried(k)}</span><span class="r">${btn('Use one', () => { useProduct(k, true); })}</span></div>`; }
  // stashes
  h += '<p class="sub" style="margin:10px 0 2px"><b>STASHES</b></p>';
  for (const st of e.stashes) { const L = M.lots[st.lot]; const inv = EM.KINDS.filter(k => EM.stashOf(st, k) > 0); h += `<div class="li" style="display:block"><span>${esc(L.name)}${st.home ? ' (your home)' : ''} · ${esc(L.district)}</span><br><span style="font-size:12px">${inv.map(k => `${EM.PRODUCTS[k].name} ${EM.stashOf(st, k)}`).join(' · ') || 'empty'}</span><div>${near(L) ? (EM.carryTotal() ? btn(`Drop all (${EM.carryTotal()})`, () => EM.drop(st)) : '') + inv.map(k => btn(`Take 10 ${EM.PRODUCTS[k].name.toLowerCase()}`, () => EM.take(st, k, 10))).join('') : btn('GPS', () => setGps(L.door.x, L.door.z, L.name))}</div></div>`; }
  if (!e.stashes.length) h += '<p class="sub" style="font-size:12px">No stash. Your crew sells out of one, and anything you carry is on you when police stop you.</p>';
  { const cand = P.doorsNear(player.x, player.z, 40).filter(L => L.kind === 'res' && L.id !== S.home && !e.stashes.some(x => x.lot === L.id)).sort((a, b) => Math.hypot(a.door.x - player.x, a.door.z - player.z) - Math.hypot(b.door.x - player.x, b.door.z - player.z))[0];
    if (cand) { const r = EM.stashRent(cand); h += btn(`Rent a spare apartment here (${Sim.fmtMoney(r)}/mo)`, () => { EM.rentStash(cand); notify(`${cand.name} is a stash now. Spread product across more than one and a single raid can't take it all.`, 'gold'); }, S.money < r); }
    if (S.home >= 0 && !e.stashes.some(x => x.lot === S.home)) h += btn('Keep it at home (free — but a raid there is a raid on you)', () => EM.rentStash(M.lots[S.home], true)); }
  // the connect
  h += '<p class="sub" style="margin:12px 0 2px"><b>THE CONNECT</b></p>';
  if (!con) h += `<p class="sub" style="font-size:12px">Nobody's plugged you in. Move product yourself, learn the street (Street Smarts 2+), and ask a dealer who trusts you about real weight.</p>`;
  else { const PL = EM.port(); h += `<div class="li"><span>${esc(con.name)}</span><span class="r">${con.trust >= 55 ? 'Trusts you' : con.trust >= 15 ? 'Knows you' : 'Feeling you out'}</span></div><p class="sub" style="font-size:12px">Meets at the Iron Reach container port, 10 PM–2 AM. ${EM.kinds().map(k => `${EM.PRODUCTS[k].name} ${Sim.fmtMoney(EM.unitPrice(0, d, k))}`).join(' · ')} a package this week; bigger buys come cheaper.${e.owed ? ` <b style="color:var(--bad,#e5484d)">You owe ${Sim.fmtMoney(e.owed)}${d > e.owedDue ? ' — late' : ` by ${Sim.dateOf(e.owedDue * 1440).wname}`}.</b>` : ''}${e.cutOff ? ' They\'ve cut you off until you\'re square.' : ''}</p>${PL ? btn('GPS to the port', () => setGps(PL.door.x, PL.door.z, PL.name)) : ''}`; }
  // crew
  const crew = e.crew.filter(m => !m.gone); h += `<p class="sub" style="margin:12px 0 2px"><b>CREW</b> (${crew.length})</p>`;
  if (!crew.length) h += '<p class="sub" style="font-size:12px">Nobody yet. Talk to adults you know who trust you and "put them on". Hustlers and people out of work say yes most. Pick carefully: some people will report you, and some of them are police.</p>';
  for (const m of crew) { const c = citizens[m.cid], g = EM.cornerGang(m), wk = m.log.filter(x => x.d > d - 7), sold = wk.reduce((a, x) => a + x.sold, 0), mine = wk.reduce((a, x) => a + x.mine, 0);
    h += `<div class="li" style="display:block"><b>${esc(c.name)}</b>${e.lt === m.cid ? ' · <i>lieutenant</i>' : ''}<br><span style="font-size:12px">${esc(m.district)}${g ? dot(g) + (e.deals[g.id] ? 'cleared' : '<b>not cleared</b>') : ''} · ${EM.loyWord(m.loy)} · cut ${Math.round(m.cut * 100)}% · ${sold} sold, ${Sim.fmtMoney(mine)} to you this week</span>${m.out ? `<br><span style="font-size:12px;color:#e5484d">Locked up until ${Sim.dateOf(m.out * 1440).mname} ${Sim.dateOf(m.out * 1440).dom}</span>` : ''}<div>`
      + (m.out ? btn('Post bail $1,500', () => EM.bail(m), S.money < 1500) : btn('Work here', () => { EM.setCorner(m, player.x, player.z); notify(`${c.name.split(' ')[0]} will work ${m.district}.`); }))
      + btn(`Cut ${Math.round(m.cut * 100)}% ↻`, () => { m.cut = m.cut >= .4 ? .2 : Math.round((m.cut + .05) * 100) / 100; }) + btn('Bonus $200', () => EM.bonus(m), S.money < 200)
      + (e.lt !== m.cid && !m.out ? btn('Make lieutenant', () => { e.lt = m.cid; notify(`${c.name.split(' ')[0]} runs the day-to-day now: re-ups, the count. Keep your hands off product and you get harder to reach.`, 'gold'); }, m.loy < 55) : '') + btn('Cut loose', () => EM.cutLoose(m)) + '</div></div>'; }
  // sets whose ground your crew works
  const sets = [...new Set(crew.map(m => EM.cornerGang(m)).filter(Boolean))];
  if (sets.length) { h += '<p class="sub" style="margin:12px 0 2px"><b>WHOSE GROUND</b></p>'; for (const g of sets) h += `<div class="li"><span>${dot(g)}The ${CN[g.id]} ${g.kind === 'mc' ? 'ground' : 'set'}</span><span class="r">${e.deals[g.id] ? '20% to them' : btn('Sit down', () => { const r = EM.sitDown(g.id); notify(r.line, r.ok ? 'gold' : 'warn'); })}</span></div>`; }
  // money
  const washed = e.washed.filter(x => x.d > d - 7).reduce((a, x) => a + x.n, 0);
  h += `<p class="sub" style="margin:12px 0 2px"><b>MONEY</b></p><div class="li"><span>Through your businesses (7 days)</span><span class="r">${Sim.fmtMoney(washed)}</span></div><div class="li"><span>Cash nobody can explain</span><span class="r">${Sim.fmtMoney(e.unexplained)}</span></div>`;
  if (!(S.biz || []).length) h += '<p class="sub" style="font-size:12px">No front. Everything comes back as cash with no story. Own a business and it takes the money in as sales (bars, clubs, laundromats, car washes, diners and cafés take the most).</p>';
  // the street's read on you (Street Smarts lets you hear it)
  const ev = EM.fileEv(); if (S.skills['Street Smarts'] >= 3 && ev > 3) h += `<p class="sub" style="font-size:12px;color:#e5484d">${ev > 7 ? 'Word is, somebody has been sitting on one of your stashes.' : 'Word is, detectives have been asking about your people.'}</p>`;
  s.innerHTML = h; bindBack(); s.querySelectorAll('[data-act]').forEach(b => b.onclick = () => { acts[+b.dataset.act](); openApp('Burner'); }); }
let setT = 0; function updateCastings(dt) { setT -= dt; if (setT > 0) return; setT = 1; if (S && S.misc && S.misc.crash && S.t >= S.misc.crash.t) { bumpNeed({ energy: -S.misc.crash.n, fun: -S.misc.crash.n / 2 }); S.misc.crash = null; if (mode === 'play') notify('The comedown. Everything is grey and heavy.', 'warn'); } if (mode !== 'play' || mgActive || !$('panel').classList.contains('hide')) return; const day = Sim.dayIndex(), h = Sim.hourOf();
  { const e = EM.E(), L = e.connect >= 0 ? EM.port() : null; if (L && EM.meetOpen(h) && e.asked !== Math.floor(S.t / 30) && (interior ? interior.lot.id === L.id : Math.hypot(player.x - L.door.x, player.z - L.door.z) < 45)) { e.asked = Math.floor(S.t / 30); connectPanel(); return; } }
  for (const b of S.bookings || []) { if (b.done || b.day !== day || h < b.hour - .5 || h > b.hour + 1.5 || b.asked === Math.floor(S.t / 30)) continue; const L = M.lots[b.lot]; const here = interior ? interior.lot.id === b.lot : Math.hypot(player.x - L.door.x, player.z - L.door.z) < 25; if (!here) continue;
    b.asked = Math.floor(S.t / 30); const model = b.kind === 'model';
    panel(`On set — ${b.title}`, `${L.name} · ${Sim.fmtMoney(b.pay)}`, [{ label: model ? 'Hit your marks (shoot)' : 'Run your lines (shoot)', fn: async () => { closePanel(); const sc = await runMini('timing', model ? 'Hit your marks' : 'Nail the take', { skill: model ? S.stats.Agility + S.stats.Condition / 2 : S.skills.Social + S.skills['Music & Art'], reps: 4, straight: 'Just do the job' });
      const q = sc == null ? .5 : sc; await skip(180, 'On set…'); b.done = true; const pay = Math.round(b.pay * (.8 + q * .4)); Sim.earn(pay, `${b.title} — ${L.name}`); const e = Sim.entState(b.kind), D = Sim.ENT[b.kind]; e.credits += q > .75 ? 2 : 1; e.flakes = Math.max(0, e.flakes - 1);
      const fol = Math.round((40 + b.level * 160) * (.6 + q)); S.followers += fol; S.fame = Math.min(100, Math.log10(S.followers + 1) * 18 - 18); Sim.addXp(model ? 'Movement' : 'Social', 3); bumpNeed({ energy: -12, fun: 10 });
      if (e.level < 3 && e.credits >= D.credits[e.level] && S.fame >= D.fame[e.level + 1]) { e.level++; e.credits = 0; notify(`You're a ${D.ladder[e.level]} now. Bigger calls will come.`, 'gold'); }
      notify(`Wrapped. ${Sim.fmtMoney(pay)}${q > .75 ? ' — they loved you' : ''}. +${fol} followers as the pictures get around.`, 'gold'); } }, { label: 'Not now', fn: closePanel }]); return; } }
function updateGig() { if (!gig || !driving || driving.kind !== 'own') return; const tgt = gig.stage === 'pickup' ? gig.pu : gig.dest; const d = Math.hypot(driving.mesh.position.x - tgt.x, driving.mesh.position.z - tgt.z);
  if (d < 14 && Math.abs(driving.v) < 3) { if (gig.stage === 'pickup') { gig.stage = 'drop'; gig.t1 = S.t; setGps(gig.dest.x, gig.dest.z, 'Drift drop-off'); notify(`Passenger in: ${citizens[(Math.random() * citizens.length) | 0].name}.`); }
    else { const km = Math.hypot(gig.dest.x - gig.pu.x, gig.dest.z - gig.pu.z) / 1000; const pay_ = Math.round((4 + km * 9 + (S.t - gig.t1) * .3) * 100) / 100; const rating = driving.data.damage > 1 ? 4.1 : 4.9; Sim.earn(pay_, 'Drift fare'); Sim.addXp('Driving', 3); notify(`Drop-off complete. ${Sim.fmtMoney(pay_)} · ★${rating}`, 'gold'); gig = null; S.gps = null; setTimeout(() => panel('Drift', 'Another request is waiting.', [{ label: 'Accept', fn: () => { closePanel(); startDriftGig(); } }, { label: 'Go offline', fn: closePanel }]), 800); } } }

// ---------- Maps & GPS ----------
const MAPSCALE = 1; // px per metre on the offscreen region map
const MK = .25; // px per metre on the offscreen region maps
function renderRegionMap(labelsOn) { const size = M.CELL * M.N; const c = document.createElement('canvas'); c.width = c.height = size * MK; paintRegion(c.getContext('2d'), MK, labelsOn, null, 1); return c; }
// Paints the city map in "map pixels" (k per metre). box = [x0, z0, x1, z1] in world metres culls to a view; u scales fixed-width strokes.
// The big map calls this with a transform when zoomed in, so streets and buildings stay sharp at any zoom instead of blowing up a bitmap.
const ZC = { D: '#5a5a62', C: '#62626e', N: '#6d5e54', Q: '#7d8a8f', S: '#b9a98a', O: '#a8977c', M: '#6e5a4c', A: '#6a4436', R: '#5e4d44', K: '#585552', U: '#6f7a5e', W: '#748a6e', E: '#7f7866', H: '#7f8b66', Y: '#7c7464', P: '#5c6358', T: '#6c6656', X: '#8b7c5c', F: '#857a5c', G: '#4f6d43', B: '#cdbb8c', I: '#4d4d50', l: '#1f4a63', r: '#1f4a63', '~': '#1a3d55' };
function paintRegion(g, k, ov, box, u) { const H = M.HALF, C = M.CELL; const inb = (x0, z0, x1, z1) => !box || (x1 >= box[0] && x0 <= box[2] && z1 >= box[1] && z0 <= box[3]);
  let r0 = 0, r1 = M.N - 1, c0 = 0, c1 = M.N - 1; if (box) { c0 = Math.max(0, Math.floor((box[0] + H) / C)); c1 = Math.min(M.N - 1, Math.floor((box[2] + H) / C)); r0 = Math.max(0, Math.floor((box[1] + H) / C)); r1 = Math.min(M.N - 1, Math.floor((box[3] + H) / C)); }
  for (let r = r0; r <= r1; r++) for (let cc = c0; cc <= c1; cc++) { g.fillStyle = ZC[M.grid[r][cc]] || '#555'; g.fillRect(cc * C * k, r * C * k, C * k + u, C * k + u); }
  GG.paintTurf(g, k, box); // gang ground: a wash of the set's color over its blocks
  if (!ov) { g.fillStyle = 'rgba(0,0,0,.28)'; for (const L of M.lots) { const x0 = L.x - L.w / 2, z0 = L.z - L.d / 2; if (inb(x0, z0, x0 + L.w, z0 + L.d)) g.fillRect((x0 + H) * k, (z0 + H) * k, L.w * k, L.d * k); } }
  g.lineCap = 'square'; for (const art of [false, true]) { g.strokeStyle = art ? '#e8cf8e' : ov ? 'rgba(217,210,192,.22)' : '#d9d2c0'; g.lineWidth = ov ? (art ? 4 : 1) * u : M.ROAD_W * k * (art ? 1.5 : 1); g.beginPath(); for (const s of M.roads) { if (!!s.art !== art && !(art && s.bridge)) continue; if (!inb(Math.min(s.x1, s.x2), Math.min(s.z1, s.z2), Math.max(s.x1, s.x2), Math.max(s.z1, s.z2))) continue; g.moveTo((s.x1 + H) * k, (s.z1 + H) * k); g.lineTo((s.x2 + H) * k, (s.z2 + H) * k); } g.stroke(); }
  g.lineCap = 'butt'; g.lineJoin = 'round'; g.lineWidth = (ov ? 2.5 : 2) * u; M.EL_LINES.forEach((l, i) => { g.strokeStyle = l.css; g.beginPath(); const o = 9 + (i % 4 - 1.5) * .9 * Math.max(1, u * .6); l.pts.forEach(([x, z], j) => g[j ? 'lineTo' : 'moveTo']((x + o + H) * k, (z + o + H) * k)); g.stroke(); });
  g.setLineDash([4 * u, 4 * u]); g.strokeStyle = '#81d7dc'; g.lineWidth = 1.5 * u; for (const f of M.FERRIES) { g.beginPath(); f.pts.forEach(([x, z], j) => g[j ? 'lineTo' : 'moveTo']((x + H) * k, (z + H) * k)); g.stroke(); } g.setLineDash([]);
  for (const s of M.STATIONS) { if (!inb(s.pos[0], s.pos[1], s.pos[0] + 18, s.pos[1] + 18)) continue; g.beginPath(); g.arc((s.pos[0] + 9 + H) * k, (s.pos[1] + 9 + H) * k, (s.lines.length > 1 ? 3 : 2.2) * u, 0, 7); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#000'; g.lineWidth = .8 * u; g.stroke(); } }

let route = null, routeT = 0;
function setGps(x, z, label) { S.gps = { x, z, label }; route = null; routeT = 0; notify(`GPS: ${label}`); }
function computeRoute() { if (!S.gps) { route = null; return; } const near = (x, z) => M.nearestNode(x, z);
  const a = near(player.x, player.z), b = near(S.gps.x, S.gps.z); const dist_ = new Map([[a, 0]]), prev = new Map(), done = new Set(); const hp = [[0, a]];
  const push = e => { hp.push(e); let i = hp.length - 1; while (i) { const p = (i - 1) >> 1; if (hp[p][0] <= hp[i][0]) break; [hp[p], hp[i]] = [hp[i], hp[p]]; i = p; } };
  const pop = () => { const top = hp[0], last = hp.pop(); if (hp.length) { hp[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < hp.length && hp[l][0] < hp[m][0]) m = l; if (r < hp.length && hp[r][0] < hp[m][0]) m = r; if (m === i) break; [hp[m], hp[i]] = [hp[i], hp[m]]; i = m; } } return top; };
  while (hp.length) { const [ud, u] = pop(); if (done.has(u)) continue; done.add(u); if (u === b) break; const [ux, uz] = M.parseNode(u);
    for (const v of M.nodes.get(u)) { if (done.has(v)) continue; const [vx, vz] = M.parseNode(v); const nd = ud + Math.hypot(vx - ux, vz - uz); if (nd < (dist_.get(v) ?? 1e18)) { dist_.set(v, nd); prev.set(v, u); push([nd, v]); } } }
  const path = []; let cur = b; while (cur && cur !== a) { path.unshift(M.parseNode(cur)); cur = prev.get(cur); } path.unshift(M.parseNode(a)); path.push([S.gps.x, S.gps.z]); route = path; }

// ---------- Places: every enterable venue gets an icon and a name on both maps ----------
const PLACE_CATS = {
  food: { label: 'Food', col: '#f0a04b', types: { diner: 'D', fastfood: 'F', cafe: 'C', bodega: 'B', grocery: 'G' } },
  night: { label: 'Nightlife', col: '#c06bd8', types: { bar: 'B', club: 'N', liquor: 'L', dispensary: 'W' } },
  shop: { label: 'Shops', col: '#5ec4b6', types: { clothing: 'S', barber: 'H', pawn: 'P', gunstore: 'A', dealer: 'V', gas: 'G' } },
  fit: { label: 'Gyms', col: '#7bd88f', types: { gym: 'G', range: 'R', stadium: 'S' } },
  civic: { label: 'Civic', col: '#8fb3ff', types: { clinic: '+', hospital: '+', precinct: '★', courthouse: 'J', college: 'U', shelter: 'S', jail: 'J', port: 'P', office: 'O', warehouse: 'W' } },
};
const PLACE_OF = {}; for (const [k, c] of Object.entries(PLACE_CATS)) for (const [t, gl] of Object.entries(c.types)) PLACE_OF[t] = { cat: k, col: c.col, gl };
let PLACES = null; const placeFilter = { food: true, night: true, shop: true, fit: true, civic: true };
// one marker per real place; small offices and warehouses are workplaces, not destinations (thousands of identical
// "Offices" pins buried the map) — the big named employers stay
function places() { if (!PLACES) PLACES = M.lots.filter(L => PLACE_OF[L.type] && (L.type !== 'office' || L.chain) && L.type !== 'warehouse'); return PLACES; }
const TYPE_NAME = { diner: 'Diner', fastfood: 'Fast food', cafe: 'Café', bodega: 'Corner store', grocery: 'Grocery', bar: 'Bar', club: 'Club', liquor: 'Liquor store', dispensary: 'Dispensary', clothing: 'Clothing', barber: 'Barber', pawn: 'Pawn shop', gunstore: 'Gun store', dealer: 'Car dealer', gas: 'Gas station', gym: 'Gym', range: 'Gun range', stadium: 'Stadium', clinic: 'Clinic', hospital: 'Hospital', precinct: 'Police', courthouse: 'Courthouse', college: 'College', shelter: 'Shelter', jail: 'Jail', port: 'Port', office: 'Offices', warehouse: 'Warehouse' };
function placeIcon(g, x, y, L, r, withName, dpr = 1) { const P = PLACE_OF[L.type]; g.fillStyle = P.col; g.strokeStyle = 'rgba(0,0,0,.85)'; g.lineWidth = 1.5 * dpr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke();
  g.fillStyle = '#111'; g.font = `800 ${Math.round(r * 1.25)}px Archivo Narrow, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(P.gl, x, y + .5 * dpr);
  if (withName) { g.font = `700 ${Math.round(11 * dpr)}px Archivo Narrow, sans-serif`; g.textAlign = 'left'; g.lineWidth = 3 * dpr; g.strokeStyle = 'rgba(0,0,0,.8)'; g.strokeText(L.name, x + r + 3 * dpr, y); g.fillStyle = '#fff'; g.fillText(L.name, x + r + 3 * dpr, y); } }
function drawMinimap() { const c = $('mini'), g = c.getContext('2d'); const W2 = c.width; const px = (interior ? interior.lot.door.x : (driving ? driving.mesh.position.x : player.x)), pz = (interior ? interior.lot.door.z : (driving ? driving.mesh.position.z : player.z)); const scale = driving ? 1.1 : 2; // px per metre on minimap
  g.save(); g.fillStyle = '#1a3d55'; g.fillRect(0, 0, W2, W2); g.translate(W2 / 2, W2 / 2); g.rotate(yaw); g.scale(scale / MK, scale / MK); g.translate(-(px + M.HALF) * MK, -(pz + M.HALF) * MK); g.drawImage(mapCanvas, 0, 0);
  const tp = (x, z) => [(x + M.HALF) * MK, (z + M.HALF) * MK];
  if (route) { g.strokeStyle = '#d4af37'; g.lineWidth = 3 / scale; g.beginPath(); route.forEach(([x, z], i) => { const [a, b] = tp(x, z); g[i ? 'lineTo' : 'moveTo'](a, b); }); g.stroke(); }
  const dot = (x, z, col, r = 3) => { const [a, b] = tp(x, z); g.fillStyle = col; g.beginPath(); g.arc(a, b, r / scale, 0, 7); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1 / scale; g.stroke(); };
  if (S.home >= 0) dot(M.lots[S.home].door.x, M.lots[S.home].door.z, '#57c785', 4); for (const b of S.biz || []) dot(M.lots[b.lot].door.x, M.lots[b.lot].door.z, '#f08c00', 4); for (const j of S.jobs) if (j.venue >= 0) dot(M.lots[j.venue].door.x, M.lots[j.venue].door.z, '#5aa9e6', 4); if (S.car && carMesh && !driving) dot(carMesh.position.x, carMesh.position.z, '#ffffff', 3);
  for (const c of traffic.list) if (c.police && c.x != null) dot(c.x, c.z, '#3d7bff', 2.6);
  for (const w of walkers.list) dot(w.g.position.x, w.g.position.z, w.cop ? '#3d7bff' : S.contacts.includes(w.cit.id) ? '#f1d57a' : 'rgba(255,255,255,.55)', 1.5);
  if (S.gps) dot(S.gps.x, S.gps.z, '#d4af37', 5); g.restore();
  { const k = scale, cy_ = Math.cos(yaw), sy_ = Math.sin(yaw); const near = [];
    for (const L of places()) { const dx = L.door.x - px, dz = L.door.z - pz; const d2 = dx * dx + dz * dz; if (d2 > (W2 * .75 / k) ** 2) continue; const ax = dx * k, az = dz * k; const sx = W2 / 2 + ax * cy_ - az * sy_, sy = W2 / 2 + ax * sy_ + az * cy_; if (sx < -10 || sy < -10 || sx > W2 + 10 || sy > W2 + 10) continue; near.push([d2, sx, sy, L]); }
    near.sort((a, b) => a[0] - b[0]); const boxes = []; g.font = '700 14px Archivo Narrow, sans-serif'; let named = 0;
    near.forEach(([d2, sx, sy, L]) => { let show = false; if (named < 4 && d2 < 90 * 90) { const w = g.measureText(L.name).width + 4, bx = [sx + 11, sy - 9, sx + 11 + w, sy + 9]; if (!boxes.some(q => bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1])) { boxes.push(bx); show = true; named++; } } placeIcon(g, sx, sy, L, 9, show, 1.3); }); } // names never overlap
  g.fillStyle = '#d4af37'; g.beginPath(); g.moveTo(W2 / 2, W2 / 2 - 10); g.lineTo(W2 / 2 + 7, W2 / 2 + 8); g.lineTo(W2 / 2, W2 / 2 + 4); g.lineTo(W2 / 2 - 7, W2 / 2 + 8); g.fill();
  const h = ((-yaw) * 180 / Math.PI % 360 + 360) % 360; const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']; $('compass').textContent = `${dirs[Math.round(h / 45) % 8]} · ${Math.round(h)}°${S.gps ? ` · ${S.gps.label} ${(Math.hypot(S.gps.x - px, S.gps.z - pz) / 1000).toFixed(2)} km` : isTouch && lastDistrict ? ` · ${lastDistrict}` : ''}`; }
function toggleBigMap() { const b = $('bigmap'); if (!b.classList.contains('hide')) { b.classList.add('hide'); return; } b.classList.remove('hide'); drawBigMap(); }
const bmv = { z: 1, cx: 0, cz: 0, hover: null, drag: null };
// redraws from pointer/pinch input are batched to one per animation frame
let bmQueued = false; function queueBigMap() { if (bmQueued) return; bmQueued = true; requestAnimationFrame(() => { bmQueued = false; if (!$('bigmap').classList.contains('hide')) drawBigMap(false); }); }
const BM_MAX = 12;
function drawBigMap(recenter = true) { const c = $('bmc'); const r = c.getBoundingClientRect(); const dpr = Math.min(2, devicePixelRatio); const cw = Math.round(r.width * dpr), ch = Math.round(r.height * dpr); if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; } const g = c.getContext('2d'); const mapC = bmv.z >= 2.5 ? mapCanvas : bigMapCanvas;
  const ppx = interior ? interior.lot.door.x : player.x, ppz = interior ? interior.lot.door.z : player.z; if (recenter && !bmv.touched) { bmv.cx = bmv.z > 1 ? ppx : 0; bmv.cz = bmv.z > 1 ? ppz : 0; }
  const s0 = Math.min(c.width, c.height) / mapC.width, s = s0 * bmv.z; const tp = (x, z) => [c.width / 2 + (x - bmv.cx) * MK * s, c.height / 2 + (z - bmv.cz) * MK * s]; const fromScreen = (sx, sy) => [(sx - c.width / 2) / (MK * s) + bmv.cx, (sy - c.height / 2) / (MK * s) + bmv.cz];
  g.fillStyle = '#0b0b0c'; g.fillRect(0, 0, c.width, c.height); const [o0, o1] = tp(-M.HALF, -M.HALF); g.imageSmoothingEnabled = true; if (bmv.z >= 2.5) { const [x0, z0] = fromScreen(0, 0), [x1, z1] = fromScreen(c.width, c.height); g.save(); g.setTransform(s, 0, 0, s, o0, o1); paintRegion(g, MK, false, [x0 - 20, z0 - 20, x1 + 20, z1 + 20], Math.min(2.2, 1.4 * dpr / s * Math.sqrt(bmv.z))); g.restore(); }
  else { const sx0 = Math.max(0, Math.floor(-o0 / s)), sy0 = Math.max(0, Math.floor(-o1 / s)), sx1 = Math.min(mapC.width, Math.ceil((c.width - o0) / s)), sy1 = Math.min(mapC.height, Math.ceil((c.height - o1) / s)); if (sx1 > sx0 && sy1 > sy0) g.drawImage(mapC, sx0, sy0, sx1 - sx0, sy1 - sy0, o0 + sx0 * s, o1 + sy0 * s, (sx1 - sx0) * s, (sy1 - sy0) * s); }
  // district names
  // one label per district, at the atlas's label position; water and parks in a quieter style
  g.lineJoin = 'round'; { const lab = (n, x, z, size, col, it) => { const [a, b] = tp(x, z); g.font = `${it ? 'italic 700' : '800'} ${Math.round(size * dpr)}px Archivo Narrow, sans-serif`; g.lineWidth = 4 * dpr; g.strokeStyle = 'rgba(0,0,0,.7)'; g.strokeText(n, a, b); g.fillStyle = col; g.fillText(n, a, b); };
    g.textAlign = 'center'; g.textBaseline = 'middle'; const ds = Math.min(22, 12 + bmv.z * 2);
    for (const [n, [, at]] of Object.entries(AT.DISTRICTS)) { const [x, z] = M.atlasPt(at); lab(n.toUpperCase(), x, z, ds, 'rgba(255,240,210,.92)'); }
    for (const [n, at] of [['Bell Lake', [215, 610]], ['Sterling River', [580, 590]], ['The Sound', [860, 375]], ['Sterling Bay', [898, 966]]]) { const [x, z] = M.atlasPt(at); lab(n, x, z, ds * .8, 'rgba(170,215,225,.9)', true); }
    if (bmv.z >= 1.8) for (const n of Object.keys(AT.PARKS)) { const pts = AT.PARKS[n]; const [x, z] = M.atlasPt([pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length]); lab(n, x, z, ds * .7, 'rgba(190,230,190,.9)', true); }
  }
  const dot = (x, z, col, rr) => { const [a, b] = tp(x, z); g.fillStyle = col; g.beginPath(); g.arc(a, b, rr * dpr, 0, 7); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1.5 * dpr; g.stroke(); };
  // places
  const ir = Math.min(11, 3 + bmv.z * 1.6) * dpr; const showNames = bmv.z >= 5; const vis = [];
  const major = new Set(['hospital', 'precinct', 'stadium', 'courthouse', 'jail', 'port', 'college', 'clinic', 'range', 'shelter']); for (const L of places()) { if (!placeFilter[PLACE_OF[L.type].cat]) continue; if (bmv.z < 2.5 && !major.has(L.type)) continue; const [a, b] = tp(L.door.x, L.door.z); if (a < -20 || b < -20 || a > c.width + 20 || b > c.height + 20) continue; vis.push([a, b, L]); }
  // declutter like a real map: important places first, nothing drawn on top of anything else, names only where they fit
  { const pri = L => major.has(L.type) ? 0 : ['gym', 'club', 'dealer', 'gunstore', 'grocery', 'hospital'].includes(L.type) ? 1 : 2; vis.sort((p, q) => pri(p[2]) - pri(q[2]) || (p[2].id * 2654435761 % 997) - (q[2].id * 2654435761 % 997));
    const G = new Map(), cs = 48 * dpr; const hit = (x0, y0, x1, y1) => { for (let i = Math.floor(x0 / cs); i <= Math.floor(x1 / cs); i++) for (let j = Math.floor(y0 / cs); j <= Math.floor(y1 / cs); j++) for (const q of G.get(i + ',' + j) || []) if (x0 < q[2] && x1 > q[0] && y0 < q[3] && y1 > q[1]) return true; return false; };
    const add = bx => { for (let i = Math.floor(bx[0] / cs); i <= Math.floor(bx[2] / cs); i++) for (let j = Math.floor(bx[1] / cs); j <= Math.floor(bx[3] / cs); j++) { const k = i + ',' + j; if (!G.has(k)) G.set(k, []); G.get(k).push(bx); } };
    // El stations claim their label space first so place icons never sit on a station name
    const stLab = []; if (bmv.z >= 3.5) { g.font = `700 ${Math.round(11 * dpr)}px Archivo Narrow, sans-serif`; for (const st of M.STATIONS) { const [a, b] = tp(st.pos[0] + 9, st.pos[1] + 9); if (a < -200 || b < -20 || a > c.width + 20 || b > c.height + 20) continue; const w = g.measureText(st.name).width; const bx = [a - 6 * dpr, b - 8 * dpr, a + 8 * dpr + w, b + 8 * dpr]; if (hit(...bx)) continue; add(bx); stLab.push([st.name, a, b]); } }
    const pad = 9 * dpr, drawn = []; g.font = `700 ${Math.round(11 * dpr)}px Archivo Narrow, sans-serif`;
    for (const v of vis) { const [a, b, L] = v; const ib = [a - ir - pad, b - ir - pad, a + ir + pad, b + ir + pad]; if (hit(...ib)) continue; add(ib); let named = false;
      if (showNames) { const w = g.measureText(L.name).width; const nb = [a + ir + 2 * dpr, b - 8 * dpr, a + ir + 5 * dpr + w, b + 8 * dpr]; if (!hit(...nb)) { add(nb); named = true; } }
      placeIcon(g, a, b, L, ir, named, dpr); drawn.push(v); }
    g.textAlign = 'left'; g.font = `700 ${Math.round(11 * dpr)}px Archivo Narrow, sans-serif`; for (const [n, a, b] of stLab) { g.lineWidth = 3 * dpr; g.strokeStyle = 'rgba(0,0,0,.8)'; g.strokeText(n, a + 6 * dpr, b); g.fillStyle = '#fff'; g.fillText(n, a + 6 * dpr, b); } g.textAlign = 'center';
    vis.length = 0; vis.push(...drawn); }
  if (S.home >= 0) dot(M.lots[S.home].door.x, M.lots[S.home].door.z, '#57c785', 7); for (const b of S.biz || []) dot(M.lots[b.lot].door.x, M.lots[b.lot].door.z, '#f08c00', 7); for (const j of S.jobs) if (j.venue >= 0) dot(M.lots[j.venue].door.x, M.lots[j.venue].door.z, '#5aa9e6', 7); if (S.gps) dot(S.gps.x, S.gps.z, '#d4af37', 8);
  dot(ppx, ppz, '#d4af37', 9); dot(ppx, ppz, '#000', 3);
  if (bmv.hover) { const L = bmv.hover; const [a, b] = tp(L.door.x, L.door.z); const txt = `${L.name} · ${TYPE_NAME[L.type] || L.type} · ${L.district}`; g.font = `700 ${13 * dpr}px Inter, sans-serif`; const w = g.measureText(txt).width; g.fillStyle = 'rgba(12,12,14,.92)'; g.fillRect(a + 12 * dpr, b - 13 * dpr, w + 16 * dpr, 26 * dpr); g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, a + 20 * dpr, b); }
  const pick = (e) => { const rr = c.getBoundingClientRect(); const sx = (e.clientX - rr.left) * dpr, sy = (e.clientY - rr.top) * dpr; let best = null, bd = (14 * dpr) ** 2; for (const [a, b, L] of vis) { const d = (a - sx) ** 2 + (b - sy) ** 2; if (d < bd) { bd = d; best = L; } } return { best, sx, sy }; };
  // one finger drags, two fingers pinch (the canvas owns its touches so the browser never zooms the page)
  const pts = bmv.pts || (bmv.pts = new Map()); const mid = () => { const [a, b] = [...pts.values()]; return [(a.x + b.x) / 2, (a.y + b.y) / 2, Math.hypot(a.x - b.x, a.y - b.y)]; };
  const zoomAt = (nz, sx, sy, tx = sx, ty = sy) => { const [x, z] = fromScreen(sx, sy); nz = Math.max(1, Math.min(BM_MAX, nz)); const ns = s0 * nz; bmv.z = nz; bmv.cx = x - (tx - c.width / 2) / (MK * ns); bmv.cz = z - (ty - c.height / 2) / (MK * ns); if (nz === 1) { bmv.cx = 0; bmv.cz = 0; } bmv.touched = true; queueBigMap(); };
  const local = e => { const rr = c.getBoundingClientRect(); return { x: (e.clientX - rr.left) * dpr, y: (e.clientY - rr.top) * dpr }; };
  c.onpointermove = e => { if (pts.has(e.pointerId)) pts.set(e.pointerId, local(e));
    if (pts.size >= 2 && bmv.pinch) { const [mx, my, d] = mid(); const p0 = bmv.pinch; if (p0.d > 0 && d > 0) zoomAt(bmv.z * d / p0.d, p0.mx, p0.my, mx, my); bmv.pinch = { mx, my, d }; return; }
    if (bmv.drag) { const dx = e.clientX - bmv.drag.x, dy = e.clientY - bmv.drag.y; if (Math.abs(dx) + Math.abs(dy) > 3) bmv.drag.moved = true; bmv.cx = bmv.drag.cx - dx * dpr / (MK * s); bmv.cz = bmv.drag.cz - dy * dpr / (MK * s); bmv.touched = true; queueBigMap(); return; }
    if (e.pointerType === 'mouse') { const h = pick(e).best; if (h !== bmv.hover) { bmv.hover = h; queueBigMap(); } } };
  c.onpointerdown = e => { e.preventDefault(); pts.set(e.pointerId, local(e)); try { c.setPointerCapture(e.pointerId); } catch (er) { }
    if (pts.size >= 2) { const [mx, my, d] = mid(); bmv.pinch = { mx, my, d }; bmv.pinched = true; bmv.drag = null; } else { bmv.pinched = false; bmv.drag = { x: e.clientX, y: e.clientY, cx: bmv.cx, cz: bmv.cz, moved: false }; } };
  c.onpointerup = c.onpointercancel = e => { const was = pts.has(e.pointerId); pts.delete(e.pointerId); if (pts.size < 2) bmv.pinch = null; if (bmv.pinched) { bmv.drag = null; if (!pts.size) bmv.pinched = false; return; }
    const d = bmv.drag; bmv.drag = null; if (!was || e.type === 'pointercancel' || (d && d.moved)) return; const { best, sx, sy } = pick(e); if (best) { setGps(best.door.x, best.door.z, best.name); bmv.hover = best; } else { const [x, z] = fromScreen(sx, sy); const L = M.nearestLot(x, z); const dd = L ? Math.hypot(L.door.x - x, L.door.z - z) : 1e9; if (dd < 25 / bmv.z) setGps(L.door.x, L.door.z, L.name); else { const [r0, c0] = M.toCell(x, z); setGps(x, z, M.districtName(r0, c0)); } } queueBigMap(); };
  c.onwheel = e => { e.preventDefault(); const q = local(e); zoomAt(bmv.z * (e.deltaY < 0 ? 1.25 : .8), q.x, q.y); };
  drawLegend(); }
function zoomBigMap(f) { if (f === 0) { bmv.z = 6; bmv.touched = false; return drawBigMap(true); } bmv.z = Math.max(1, Math.min(BM_MAX, bmv.z * f)); if (bmv.z === 1) { bmv.cx = 0; bmv.cz = 0; } bmv.touched = true; drawBigMap(false); }
function drawLegend() { const el = document.querySelector('#bigmap .legend'); if (!el) return;
  el.innerHTML = `<button data-z="1.5">＋</button><button data-z="0.67">－</button><button data-z="0">Me</button>` + Object.entries(PLACE_CATS).map(([k, c]) => `<button data-cat="${k}" style="opacity:${placeFilter[k] ? 1 : .4}"><b style="color:${c.col}">●</b> ${c.label}</button>`).join('') + `<span style="color:#57c785">● Home</span><span style="color:#5aa9e6">● Work</span><span style="color:#f08c00">● Yours</span><span style="color:#c0306a">■ El</span><span>Pinch, scroll or ＋ to zoom · drag to pan · tap a place for GPS</span>`;
  el.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { placeFilter[b.dataset.cat] = !placeFilter[b.dataset.cat]; drawBigMap(false); });
  el.querySelectorAll('[data-z]').forEach(b => b.onclick = () => zoomBigMap(+b.dataset.z)); }

// ---------- Character sheet ----------
// ---------- Progressive / regressive: every stat says which way it's moving and why ----------
const arrow = d => d === 'up' ? '<b style="color:#57c785">▲</b>' : d === 'down' ? '<b style="color:#e5534b">▼</b>' : '<b style="color:#8a8578">▬</b>';
function weekDelta(kind, k) { const day = Sim.dayIndex(), log = S.statLog || []; const old = log.find(e => e.d >= day - 7); if (!old || old.d >= day) return 0; const now = kind === 'st' ? S.stats[k] : S.skills[k], was = old[kind][k] ?? now; const d = now - was; return Math.abs(d) < .05 ? 0 : kind === 'st' ? d : Math.round(d); }
const HOW = { Strength: 'The gym (weights) and fighting build it.', Stamina: 'Running and gym cardio build it.', Speed: 'Running (sprint) builds it.', Agility: 'Fighting and boxing build it.' };
function statTrend(k) { const day = Sim.dayIndex(), n = S.needs;
  if (k === 'Condition') { const avg = (n.hunger + n.energy + n.hygiene + n.warmth) / 400, target = 2 + avg * 8 - S.injury * 3 - (S.ill ? 2 : 0);
    const lows = [n.hunger < 35 && 'not eating enough', n.energy < 35 && 'short on sleep', n.hygiene < 35 && 'not washing', n.warmth < 35 && 'cold', S.injury && 'injured', S.ill && 'sick'].filter(Boolean);
    if (target > S.stats.Condition + .3) return ['up', 'Rising — you\'re eating, sleeping and keeping warm.'];
    if (target < S.stats.Condition - .3) return ['down', `Falling — ${lows.join(', ') || 'the way you\'re living'}. Food, sleep and warmth bring it back.`];
    return ['flat', 'Steady — it follows how you live: food, sleep, hygiene, warmth.']; }
  const last = S.statTrained[k], idle = last == null ? null : day - last;
  if (S.stats[k] <= 1 && (idle == null || idle > 4)) return ['flat', `At the floor. ${HOW[k]}`];
  if (idle != null && idle <= 1) return ['up', `Training — ${idle === 0 ? 'worked today' : 'worked yesterday'}. ${HOW[k]}`];
  if (idle == null || idle > 4) return ['down', `Slipping — ${idle == null ? 'never trained' : `not trained in ${idle} days`}. ${HOW[k]}`];
  return ['flat', `Holding — trained ${idle} days ago. It starts slipping after 4 days off.`]; }
function skillTrend(k) { const day = Sim.dayIndex(), used = (S.skillUsed || {})[k], idle = used == null ? null : day - used, lv = S.skills[k], peak = S.skillPeak[k] || 0, floor = Math.ceil(peak * .7);
  if (lv < peak) return [idle != null && idle <= 2 ? 'up' : 'down', `Rusty — was level ${peak}. Coming back is 2.2× faster than learning it.`];
  if (!lv && !S.skillXp[k]) return ['flat', 'Not started.'];
  if (idle != null && idle <= 2) return ['up', `Improving — used ${idle === 0 ? 'today' : idle === 1 ? 'yesterday' : '2 days ago'}.`];
  if (idle != null && idle > 14 && lv > floor) return ['down', `Rusting — unused ${idle} days. Never drops below level ${floor}.`];
  return ['flat', idle == null ? 'Holding.' : `Holding — unused ${idle} day${idle === 1 ? '' : 's'}; rust starts after 14.`]; }
function toggleSheet() { const sh = $('sheet'); if (!sh.classList.contains('hide')) { sh.classList.add('hide'); return; } sh.classList.remove('hide');
  const bar = (v, max = 10) => `<i style="display:block;height:6px;background:#2a2722;border-radius:3px;overflow:hidden"><u style="display:block;height:100%;width:${v / max * 100}%;background:var(--gold)"></u></i>`;
  const openCases = S.cases.filter(c => !c.closed && c.ev > 2).length; const people = S.contacts.map(id => citizens[id]).sort((a, b) => b.aff + b.trust - a.aff - a.trust);
  sh.innerHTML = `<h3>${esc(S.name)} · ${S.age}</h3>
  <div><h5>THE FILE</h5><div class="li"><span>Traits</span><span class="r">${S.traits.join(', ')}</span></div><div class="li"><span>The Want</span><span class="r">${{ condo: 'The condo', name: 'The name', debtfree: 'Debt-free', out: 'Getting out' }[S.want]}</span></div>
    <div class="li"><span>Home</span><span class="r">${S.home >= 0 ? esc(M.lots[S.home].name) : S.couch >= 0 ? 'A friend\'s couch' : 'None'}</span></div><div class="li"><span>Work</span><span class="r">${S.jobs.map(j => Sim.jobDef(j).ladder[j.level]).join(' + ') || 'None'}</span></div>${(S.biz || []).length ? `<div class="li"><span>You own</span><span class="r">${S.biz.map(b => esc(M.lots[b.lot].name)).join(', ')}</span></div>` : ''}
    <div class="li"><span>Fame</span><span class="r">${Math.round(S.fame)} · ${S.followers.toLocaleString()} on Loop</span></div><div class="li"><span>Notoriety</span><span class="r">${Math.round(S.notoriety)}</span></div>
    <div class="li"><span>Record</span><span class="r">${S.record.length ? S.record.map(r => esc(r.what)).join(', ') : 'Clean'}</span></div>${openCases ? `<p style="color:var(--warn);font-size:13px">You have a feeling someone's asking questions about you.</p>` : ''}</div>
  <div><h5>THE BODY — GROWING ▲ · SLIPPING ▼</h5>${Sim.STATS.map(k => { const [dir, why] = statTrend(k), dd = weekDelta('st', k); return `<div style="margin:8px 0"><div class="li" style="border:0;padding:0"><span>${arrow(dir)} ${k}</span><span class="r">${S.stats[k].toFixed(1)}${dd ? ` <small style="color:${dd > 0 ? '#57c785' : '#e5534b'}">${dd > 0 ? '+' : ''}${dd.toFixed(1)} this week</small>` : ''}</span></div>${bar(S.stats[k])}<small style="color:var(--mute);font-size:11.5px">${why}</small></div>`; }).join('')}
    <p class="sub" style="font-size:12px">${S.injury ? 'Injured. ' : ''}${S.ill ? 'Sick. ' : ''}${S.intox > 1 ? 'Intoxicated. ' : ''}Mood: ${Sim.mood()}.</p></div>
  <div><h5>SKILLS — USE IT OR IT RUSTS</h5>${Sim.SKILLS.map(k => { const [dir, why] = skillTrend(k), lv = S.skills[k], need = 10 + lv * 8, dd = weekDelta('sk', k); return `<div style="margin:7px 0"><div class="li" style="border:0;padding:0"><span>${arrow(dir)} ${k}</span><span class="r">Lv ${lv}${dd ? ` <small style="color:${dd > 0 ? '#57c785' : '#e5534b'}">${dd > 0 ? '+' : ''}${dd} this week</small>` : ''}</span></div>${lv < 10 ? bar(S.skillXp[k], need) : ''}<small style="color:var(--mute);font-size:11.5px">${why}</small></div>`; }).join('')}</div>
  <div><h5>PEOPLE</h5>${people.slice(0, 10).map(c => `<div class="li"><span>${esc(c.name)}</span><span class="r">${Sim.relWord(c)}</span></div>`).join('') || '<p class="sub">Nobody yet.</p>'}</div>`; }

// ---------- HUD ----------
function showWhere(name, blurb) { $('wName').textContent = name; $('wBlurb').textContent = blurb; $('where').style.opacity = 1; whereTimer = 4; }
function updateHud(dt) { const d = Sim.dateOf(); $('cT').textContent = Sim.clockText(); $('cD').textContent = `${d.wname}, ${d.mname} ${d.dom}, ${d.year}`; $('cW').textContent = `${Sim.weatherOf().name} · ${Sim.tempC()}°C`; $('pT').textContent = Sim.clockText();
  $('money').textContent = Sim.fmtMoney(S.money); $('mood').textContent = `${Sim.mood()}${S.injury ? ' · injured' : ''}${S.ill ? ' · sick' : ''}${S.intox > 1 ? ' · drunk' : ''}`;
  { const nv = Object.values(S.needs); const avg = nv.reduce((a, b) => a + b, 0) / nv.length, low = Math.min(...nv); const q = Math.min(avg / 100, (low + 30) / 100); const hue = Math.round(Math.max(0, Math.min(1, (q - .2) / .6)) * 125); $('plumb').style.background = `linear-gradient(135deg,hsl(${hue},95%,80%),hsl(${hue},75%,42%))`; $('plumb').style.boxShadow = `0 0 14px hsla(${hue},90%,55%,.7)`; }
  $('nlist').innerHTML = [['FOOD', 'hunger'], ['ENERGY', 'energy'], ['HYGIENE', 'hygiene'], ['SOCIAL', 'social'], ['FUN', 'fun'], ['WARMTH', 'warmth']].map(([l, k]) => { const v = S.needs[k]; return `<div class="need" title="${k}"><span>${l}</span><i><u style="width:${v}%;background:${v < 25 ? 'var(--bad)' : v < 50 ? 'var(--warn)' : 'var(--good)'}"></u></i></div>`; }).join('');
  if (whereTimer > 0) { whereTimer -= dt; if (whereTimer <= 0) $('where').style.opacity = 0; }
  { let tag = $('capTag'); const on = capNow && speed > capNow.cap; if (!tag && on) { tag = document.createElement('span'); tag.id = 'capTag'; tag.style.cssText = 'align-self:center;padding:0 6px;font-size:11px;color:var(--gold);white-space:nowrap'; $('speed').appendChild(tag); }
    if (tag) { const txt = on ? `×${capNow.cap} (${capNow.reason})` : ''; if (tag.textContent !== txt) tag.textContent = txt; tag.style.display = on ? '' : 'none'; } } // DEC-006 (a): why the clock is back at ×1
  const pr = $('prompt'); if (promptObj) { pr.classList.remove('hide'); pr.innerHTML = `<kbd>${promptObj.k}</kbd>${esc(promptObj.label)}${promptObj.sub ? ` <span style="color:var(--mute);font-weight:400">· ${esc(promptObj.sub)}</span>` : ''}`; } else pr.classList.add('hide'); }

// ---------- Main loop ----------
const clock = new THREE.Clock(); let hudT = 0, t = 0, invitesT = 0, stepPh = 0;
// frame time is lightly smoothed: browsers deliver jittery rAF deltas (16.4, 17.1, 16.2 ms…) and feeding that
// straight into motion makes everything shimmer. Real hitches (>25% off) pass through untouched.
let sdt = 1 / 60; const camFocus = new THREE.Vector3(); let camK = 1, camFov = 58, camDist = 0, camInit = false;
// what the camera can see right now (last frame's view, a little padded): the city only adds people and cars outside it
const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4(), _sp = new THREE.Sphere(new THREE.Vector3(), 4);
function inView(x, z) { _sp.center.set(x, 1.2, z); return _fr.intersectsSphere(_sp); }
// one bad frame must never stop the game: the loop always reschedules, errors are shown once and play goes on
const seenErr = new Set(); function reportErr(e) { errCount++; const m = String(e && (e.message || e)).slice(0, 140); console.error(e); if (seenErr.has(m) || seenErr.size > 6) return; seenErr.add(m); try { notify('Glitch (game kept running): ' + m, 'bad'); } catch (er) {} }
addEventListener('error', e => reportErr(e.error || e.message)); addEventListener('unhandledrejection', e => reportErr(e.reason));
let glLost = false; renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); glLost = true; let saved = false; try { if (S && mode === 'play') saved = Sim.save(); } catch (er) {} $('fade').textContent = saved ? 'The graphics driver reset. Your game is saved — hold on…' : 'The graphics driver reset — hold on…'; $('fade').classList.add('on'); });
renderer.domElement.addEventListener('webglcontextrestored', () => { glLost = false; $('fade').classList.remove('on'); if (GFX === 'high') { disposeFx(); setGfx('low'); notify('Graphics dropped to Fast after a driver reset.', 'warn'); } });
function frame() { requestAnimationFrame(frame); try { autosave(); const now = performance.now(); if (touchState && now - touchT > 150) { touchT = now; touchState(); } if (invDebug && mode === 'play' && S) INV.sample(invHost, now); } catch (e) { reportErr(e); } if (glLost) return; try { frameInner(); } catch (e) { reportErr(e); } if (importGate) try { importGateStep(); } catch (e) { reportErr(e); } }
function frameInner() { if (mode !== 'intake' && camera.view && camera.view.enabled) camera.clearViewOffset(); camera.updateMatrixWorld(); _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _fr.setFromProjectionMatrix(_pm); const raw0 = clock.getDelta(); watchFps(raw0); const raw = Math.min(raw0, .066); sdt = Math.abs(raw - sdt) < sdt * .25 ? sdt + (raw - sdt) * .2 : raw; const dt = sdt; t += dt; try { padPoll(dt); } catch (e) {}
  if (mode === 'load') return;
  if (mode === 'title' || mode === 'intake') { updateEnv(t);
    if (mode === 'intake' && preview) { const mo = M.stationByName('Morrow').pos, bx = mo[0] + 30, bz = mo[1] + 52; preview.position.set(bx + 2, .07, bz); preview.rotation.y = Math.sin(t * .4) * .5 + .3; P.animateHuman(preview, t * 2, 0, dt);
      // options on the left, the person on the right (on a phone held upright: the person on top, options below):
      // frame them to fill the open part of the screen, and shift the projection so they stand in its middle
      const W0 = innerWidth, H0 = innerHeight, pr = $('ipane').getBoundingClientRect(), tall = W0 <= 760 && H0 > W0;
      const rh = tall ? Math.max(.25, pr.top / H0) : 1, rw = tall ? 1 : Math.max(.3, 1 - pr.right / W0);
      const fill = tall ? .9 : .78, vis = 1.9 / (fill * rh), half = Math.tan(camera.fov * Math.PI / 360); let dist = vis / 2 / half;
      const aw = rw * W0 / (rh * H0); if (aw < .55) dist *= .55 / aw; // a narrow strip: step back so they fit side to side
      const cx = bx + 2, ux = .36, uz = .93; camera.position.set(cx + ux * dist, .98, bz + uz * dist); camera.lookAt(cx, .95, bz);
      camera.setViewOffset(W0, H0, tall ? 0 : -pr.right / 2, tall ? (H0 - pr.top) / 2 : 0, W0, H0); } else if (camShow) { const a = t * .03; camera.position.set(camShow.x + Math.cos(a) * 60, camShow.y + 10, camShow.z + Math.sin(a) * 30 + 40); camera.lookAt(camShow.tx, 40, camShow.tz); }
    sun.position.copy(camera.position).addScaledVector(env.sunDir, 200); sun.target.position.copy(camera.position); W.updateWorld(dt, t, env, camera.position); renderer.render(scene, camera); return; }
  // ---- play ----
  // all of the simulation is one step (simStep); everything below is camera, streaming, drawing, HUD and audio
  simStep(dt, 'frame'); const view = simView(); if (!interior) updateSeam(dt); // the view after the step (an arrest or a collapse can move you)
  const seamIn = view.seamIn, focus = view.focus;
  if (interior && !seamIn) { const cx = player.x * .5, cz = player.z * .5; camera.position.set(cx + Math.sin(yaw) * dist * Math.cos(pitch), dist * Math.sin(pitch) + 1, cz + Math.cos(yaw) * dist * Math.cos(pitch)); camera.lookAt(cx, .8, cz); IN.cutaway(interior, camera.position, player); render(interior.scene); }
  else {
    // chase camera: the focus point is spring-damped (no 1:1 jitter), leads the car a little at speed, and pulls in
    // quickly when a wall gets in the way but eases back out slowly — no snapping.
    const ease = r => 1 - Math.exp(-dt * r);
    if (seamIn) { const I = interior; if (seamEase > 0) { seamEase -= dt; pitch += (.85 - pitch) * ease(3); dist += (Math.max(I.W, I.D) * .95 - dist) * ease(3); }
      const cx = player.x * .5, cz = player.z * .5, lx = cx + Math.sin(yaw) * dist * Math.cos(pitch), lz = cz + Math.cos(yaw) * dist * Math.cos(pitch), ly = dist * Math.sin(pitch) + 1;
      const w = toWorld(lx, lz), t0 = toWorld(cx, cz); v3.set(w.x, ly + .09, w.z); if (seamEase > 0) camera.position.lerp(v3, ease(6)); else camera.position.copy(v3); camera.lookAt(t0.x, .89, t0.z); IN.cutaway(I, { x: lx, z: lz }, player); camFocus.set(t0.x, 0, t0.z); camInit = false; }
    else {
    if (seamEase > 0) { seamEase -= dt; pitch += (.32 - pitch) * ease(3); dist += (6.5 - dist) * ease(3); }
    const lead = driving ? v3.set(driving.vx || 0, 0, driving.vz || 0).multiplyScalar(.28).clampLength(0, 6) : v3.set(0, 0, 0);
    const want = new THREE.Vector3(focus.x + lead.x, focus.y, focus.z + lead.z);
    if (!camInit || want.distanceToSquared(camFocus) > 400) { camFocus.copy(want); camInit = true; } else camFocus.lerp(want, ease(driving ? 9 : 16));
    if (driving && !drag) { const spd = Math.hypot(driving.vx || 0, driving.vz || 0); const head = spd > 3 && driving.v > 0 ? driving.rot + Math.atan2(Math.sin(Math.atan2(driving.vx, driving.vz) - driving.rot), Math.cos(Math.atan2(driving.vx, driving.vz) - driving.rot)) * .6 : driving.rot; // in a slide, look where the car is going
      let d = (head + Math.PI) - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(driving.v) > 1.5) yaw += d * ease(2.6); }
    const sp01 = driving ? Math.min(1, Math.abs(driving.v) / driving.spec.top) : 0;
    camDist += ((driving ? dist + sp01 * 2.2 : dist) - (camDist || dist)) * ease(3); const fovT = 58 + sp01 * 9; if (Math.abs(fovT - camFov) > .01) { camFov += (fovT - camFov) * ease(2.5); camera.fov = camFov; camera.updateProjectionMatrix(); }
    const camH = driving ? 2.2 : 1.55, cd = camDist || dist;
    const cp = new THREE.Vector3(camFocus.x + Math.sin(yaw) * cd * Math.cos(pitch), camFocus.y + camH + cd * Math.sin(pitch), camFocus.z + Math.cos(yaw) * cd * Math.cos(pitch));
    let k = 1; for (let i = 1; i <= 20; i++) { const f = i / 20; if (inBuilding(camFocus.x + (cp.x - camFocus.x) * f, camFocus.z + (cp.z - camFocus.z) * f)) { k = Math.max(.1, (i - 1.6) / 20); break; } }
    camK += (k - camK) * ease(k < camK ? 22 : 2.2);
    cp.x = camFocus.x + (cp.x - camFocus.x) * camK; cp.z = camFocus.z + (cp.z - camFocus.z) * camK; cp.y = Math.max(.5, camFocus.y + camH + (cp.y - camFocus.y - camH) * camK);
    camera.position.copy(cp); camera.lookAt(camFocus.x, camFocus.y + camH, camFocus.z);
    if (seam && seam.cutOut) { const L = seam.L, m = .6; if (Math.abs(cp.x - L.x) > L.w / 2 + m || Math.abs(cp.z - L.z) > L.d / 2 + m) { W.lotHidden(seam.o, false); seam.cutOut = false; } } } // the building stays cut away until the camera has left its footprint
    if (shake > 0) { shake = Math.max(0, shake - dt * 2.2); const s2 = shake * shake; camera.rotation.z += (Math.sin(t * 41) + Math.sin(t * 27.3)) * s2 * .02; camera.rotation.x += (Math.sin(t * 35.7) + Math.sin(t * 19.1)) * s2 * .014; } // smooth noise, not per-frame random
    if (S.intox > 1.5) camera.rotation.z += Math.sin(t * 1.3) * .015 * S.intox;
    updateEnv(t); sun.position.copy(focus).addScaledVector(env.sunDir, 200); sun.target.position.copy(focus);
    W.updateWorld(dt, t, env, camera.position); PR.update(camera.position.x, camera.position.z, t);
    lampT -= dt; if (lampT <= 0) { lampT = .5; const lp = W.world.lampPos.map(p => [p, (p.x - focus.x) ** 2 + (p.z - focus.z) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, lampLights.length); lampLights.forEach((l, i) => { if (lp[i]) l.position.copy(lp[i][0]); l.intensity = env.night * 32; }); }
    if (driving) { headlight.intensity = env.night * 180; headlight.position.set(focus.x, 1, focus.z); headlight.target.position.set(focus.x + Math.sin(driving.rot) * 20, 0, focus.z + Math.cos(driving.rot) * 20); } else headlight.intensity = 0;
    parkedT -= dt; if (parkedT <= 0) { parkedT = .7; for (const pc of P.parked) { const d = Math.hypot(pc.x - focus.x, pc.z - focus.z); const has = parkedMeshes.has(pc.id); if (d < 160 && !has && !pc.stolen) { const g = P.makeCar(P.carById(pc.spec).type, pc.color); g.position.set(pc.x, 0, pc.z); g.rotation.y = pc.rot; scene.add(g); parkedMeshes.set(pc.id, g); } else if (d > 190 && has) { scene.remove(parkedMeshes.get(pc.id)); parkedMeshes.delete(pc.id); } } }
    if ($('bigmap').classList.contains('hide')) render(scene);
  }
  ST.update(dt); A.update({ inside: !!interior, night: env.night > .5, snow: env.snow, driving: !!driving, speed: driving ? driving.v : 0, top: driving ? driving.spec.top : 1 });
  if (!driving && player.spd > .6 && player.y === 0) { const ph = Math.floor(player.phase / Math.PI); if (ph !== stepPh) { stepPh = ph; A.step(!!interior); } }
  promptT -= dt; if (promptT <= 0) { promptT = .12; promptObj = computePrompt(); }
  hudT -= dt; if (hudT <= 0) { hudT = .25; updateHud(.25); drawMinimap(); routeT -= .25; if (S.gps && routeT <= 0) { routeT = 1.5; computeRoute(); } if (S.gps && !interior && Math.hypot(S.gps.x - player.x, S.gps.z - player.z) < 10 && !gig) { notify('You\'ve arrived.'); S.gps = null; route = null; } }
}
// ---------- Life: bodies, witnesses, emergency response (life.js is the authority; this draws it) ----------
// The shared state lives in life.js: who is hurt, where bodies lie, what each person saw, who called, which unit is coming.
// Here: what the renderer knows (who is standing where, sight lines), and drawing what life.js decides.
const walkerOf = c => c && c.body ? walkers.list.find(w => w.cit === c) : null;
const lastInc = c => { const A = LF.L().inc; for (let i = A.length - 1; i >= 0; i--) if (A[i].victims.includes(c.id) || A[i].dead.includes(c.id)) return A[i]; return null; };
const wrapAng = a => Math.atan2(Math.sin(a), Math.cos(a));
// where the player is, in the world (inside a building: its door)
function worldPos() { if (interior && !(interior.seamless && seam)) { const L = interior.lot; return { x: L.door.x, z: L.door.z }; } if (interior && seam) return toWorld(player.x, player.z); return { x: player.x, z: player.z }; }
LF.host.observers = (x, z, r) => { const out = [];
  if (interior) { for (const p of interior.people) if (p.cit && !p.ko) { const X = p.g.position.x, Z = p.g.position.z, d = Math.hypot(X - x, Z - z); if (d < r) out.push({ cit: p.cit, x: X, z: Z, rot: p.g.rotation.y, busy: p.pose === 'phone' ? 'phone' : null, indoor: true, ref: { p } }); } return out; }
  for (const w of walkers.list) { if (w.ko) continue; const X = w.g.position.x, Z = w.g.position.z; if (Math.abs(X - x) > r || Math.abs(Z - z) > r) continue; const d = Math.hypot(X - x, Z - z);
    if (d < r) out.push({ cit: w.cit, x: X, z: Z, rot: w.g.rotation.y, busy: w.pose === 'phone' ? 'phone' : (w.stop > 0 && w.face) ? 'talk' : null, indoor: false, ref: { w } }); }
  for (const c of traffic.list) { if (c.x == null || !c.seats || c.seats[0] == null) continue; const d = Math.hypot(c.x - x, c.z - z); if (d < r) out.push({ cit: citizens[c.seats[0]], x: c.x, z: c.z, rot: c.rot, busy: null, indoor: false, ref: { car: c } }); }
  return out; };
LF.host.los = (ax, az, bx, bz) => interior ? true : losClear(ax, az, bx, bz);
LF.host.near = (x, z) => !interior && Math.hypot(x - player.x, z - player.z) < 220;
LF.host.notify = (m, k) => notify(m, k); LF.host.feed = p => Sim.hooks.feed(p);
LF.host.playerPos = () => worldPos();
LF.host.say = (c, line) => { if (c.body && Math.hypot(c.body.position.x - player.x, c.body.position.z - player.z) < 30) notify(`${c.name.split(' ')[0]}: “${line}”`); };
LF.host.called = (c, I) => { const w = walkerOf(c); if (w && !w.ko && !w.crew) { w.pose = 'phone'; w.stop = Math.max(w.stop || 0, 10); }
  const p = worldPos(); if (I.reports.length === 1 && Math.hypot(I.x - p.x, I.z - p.z) < 90 && c.body) notify(`${c.met ? c.name.split(' ')[0] : 'Someone'} is on the phone to emergency services.`, 'warn'); };
// a perceiver decided what to do: the body does it (life.js §34 decision table → walker steering)
LF.host.react = (c, act, ev, p) => { const ip = p && p.o && p.o.ref && p.o.ref.p; if (ip && !ip.ko) { const first = c.name.split(' ')[0];
    if (act.kind === 'confront') { ip.pose = 'fight'; reacting.add(ip); notify(`${first}: “${ev.kind === 'invasion' ? 'Get out of my house!' : 'Hey! I saw that!'}”`, 'bad'); }
    else if (act.kind === 'flee' || act.kind === 'shelter') { ip.pose = 'phone'; if (ev.kind === 'invasion') notify(`${first} backs away and calls the police.`, 'bad'); }
    else if (act.kind === 'film' || act.kind === 'watch') ip.pose = 'phone'; return; }
  const w = p && p.o && p.o.ref && p.o.ref.w; if (!w || w.ko || w.ctl || w.crew || !walkers.list.includes(w)) return;
  const X = w.g.position.x, Z = w.g.position.z, look = Math.atan2(ev.x - X, ev.z - Z);
  switch (act.kind) {
    case 'flee': w.goal = null; w.flee = 8 + Math.random() * 6; w.stop = 0; w.pose = null; break;
    case 'shelter': { let best = null, bd = 40; for (const L of W.nearby(W.world.doorGrid, X, Z)) { const d = Math.hypot(L.door.x - X, L.door.z - Z); if (d < bd) { bd = d; best = L; } }
      if (best) { w.goal = { x: best.door.x + best.door.nx * .6, z: best.door.z + best.door.nz * .6, run: true, enter: true, r: .9, t: 25 }; w.flee = 0; w.stop = 0; w.pose = null; } else { w.flee = 10; w.stop = 0; } break; }
    case 'help': w.goal = { x: ev.x + (Math.random() - .5) * 1.6, z: ev.z + (Math.random() - .5) * 1.6, r: 1, run: true, pose: 'kneel', lx: ev.x, lz: ev.z, t: 80 }; w.flee = 0; w.stop = 0; break;
    case 'confront': if (ev.actor === 'player' && !interior) { w.goal = { x: player.x, z: player.z, r: 2.4, pose: 'fight', lx: player.x, lz: player.z, t: 7 }; w.flee = 0; LF.host.say(c, ['Hey! What the hell is wrong with you?', 'Back off! I saw that!', 'You think nobody\'s watching?'][c.id % 3]); } break;
    case 'respond': if (!w.cop) break; { const cs = ev.inc != null && ev.actor === 'player' && p.saw ? Sim.hooks.caseOf(ev.inc) : null;
      if (cs && !interior) { Sim.hooks.copSaw(cs, { w }); break; } // they saw you do it: they come for you
      if (!w.crew && !chase) { w.goal = { x: ev.x + (Math.random() - .5) * 2, z: ev.z + 1.5, r: 1.2, run: true, pose: 'phone', lx: ev.x, lz: ev.z, t: 40 }; w.flee = 0; w.stop = 0; } } break; // go and see, radio it in
    case 'watch': case 'film': w.goal = null; w.stop = 6 + Math.random() * 8; w.face = { r: look, t: w.stop }; w.pose = act.kind === 'film' ? 'phone' : null; break;
  } };
LF.host.body = (c, what) => { const w = walkerOf(c);
  if ((what === 'loaded' || what === 'recovered') && w) { const i = walkers.list.indexOf(w); if (i >= 0) walkers.remove(i); for (const q of walkers.list) if (q.goal && q.goal.pose === 'kneel' && !q.crew && Math.hypot(q.goal.lx - w.g.position.x, q.goal.lz - w.g.position.z) < 3) q.goal.t = 0; }
  if (what === 'died' && w && w.ko) w.ko.dead = true;
  if (interior) { const ip = interior.people.find(p => p.cit === c); if (ip && (what === 'loaded' || what === 'recovered')) { interior.scene.remove(ip.g); P.disposeBody(ip.g); interior.people.splice(interior.people.indexOf(ip), 1); } } };
// streaming: a body may not get up while life.js says it can't; bodies near the player are put back where they lay
P.WH.held = c => LF.isDown(c);
// Back on their feet (Phase 3 §5): every combat schedule, chase slot, confrontation and unit job they held before going
// down is gone; what they do next is read from their file now — health, duty, what they can see — not resumed.
P.WH.up = w => { const c = w.cit; const k = shooters.findIndex(s => s.w === w); if (k >= 0) { standDown(shooters[k]); shooters.splice(k, 1); }
  if (chase && (chase.w === w || chase.backup.includes(w))) dropFromChase(w); for (let i = confronts.length - 1; i >= 0; i--) if (confronts[i].w === w) confronts.splice(i, 1);
  w.ctl = false; w.radioed = false; const a = c.health && c.health.assess, D = LF.dials(c);
  if (w.cop && c.duty && c.duty.state === 'injured') { w.flee = 0; for (const v of unitVis.values()) { const i = v.crew.indexOf(w); if (i >= 0) v.crew.splice(i, 1); } w.crew = null; return; } // off the unit: lifeFrame runs their recovery
  if (a && a.attackerNear) { if (D.nerve < .6) { w.flee = 10; return; } w.flee = 0; w.stop = 5; w.face = { r: Math.atan2(player.x - w.px, player.z - w.pz), t: 5 }; return; } // the one who did it is right there
  w.flee = 0; w.stop = 3 + Math.random() * 4; w.pose = null; }; // dazed: a moment to gather themselves before anything else
// What someone lying here can perceive when they come to: the player only if close, in their line of sight and in front of
// them; officers standing nearby. Not drawn (far away) → null: life.js then knows only what is in the person's file.
LF.host.around = c => { const w = walkerOf(c); if (!w) return null; const x = w.ko ? w.ko.cx : w.px, z = w.ko ? w.ko.cz : w.pz; const d = Math.hypot(player.x - x, player.z - z);
  const seen = !interior && d < 30 && losClear(x, z, player.x, player.z); let officers = 0; for (const q of walkers.list) if (q !== w && q.cop && !q.ko && Math.hypot(q.g.position.x - x, q.g.position.z - z) < 25) officers++;
  return { attacker: seen ? { seen, d } : null, officers }; };
P.WH.bodies = (x, z, r) => { const out = []; for (const id of LF.L().active) { const c = citizens[id]; if (c && c.down && !c.down.lot && !c.body && LF.isDown(c) && Math.hypot(c.down.x - x, c.down.z - z) < r) out.push(c); } return out; };
// every car has a driver: a citizen who lives within a couple of km, or a precinct's patrol unit
P.TH.driver = (x, z) => { for (let k = 0; k < 40; k++) { const c = citizens[(Math.random() * citizens.length) | 0];
    if (!c || c.alive === false || c.body || c.inCar || c.jailed || c.age < 18 || !LF.canAct(c) || (c.duty && c.duty.busy) || c.id === S.partner) continue;
    if (k < 28) { const h = M.lots[c.home]; if (!h || !h.door || Math.hypot(h.door.x - x, h.door.z - z) > 1800) continue; } return c.id; } return null; };
P.TH.adoptPolice = (x, z) => { let b = null, bd = 1e18; for (const u of LF.units()) { if (u.kind !== 'police' || u.state !== 'available' || !u.crew.length) continue; const c = citizens[u.crew[0]];
    if (!c || !LF.canAct(c) || c.body || c.inCar || (c.duty && c.duty.state === 'injured')) continue; const d = Math.hypot(u.x - x, u.z - z); if (d < bd) { bd = d; b = u; } }
  if (b) { b.state = 'patrol'; b.x = x; b.z = z; } return b; };
{ const rel = P.TH.release; P.TH.release = c => { rel(c); if (c.unit) { const u = LF.units().find(q => q.id === c.unit); if (u && u.state === 'patrol') u.state = 'available'; } }; }
// Sim.crime asks who actually saw: perception from where the player is, not a radius roll
const EVK = [[/murder|homicide/i, 'murder', 40, 0], [/firearm|shooting a police/i, 'shooting', 45, 160], [/shots fired/i, 'gunshot', 30, 160], [/aggravated assault|assaulting a police/i, 'assault-ko', 34, 16], [/assault/i, 'assault', 32, 14], [/hit-and-run|reckless/i, 'hit', 40, 30],
  [/carjack/i, 'carjack', 34, 18], [/robbery/i, 'robbery', 26, 8], [/home invasion/i, 'invasion', 20, 6], [/burglary|break-in|theft from home/i, 'burglary', 16, 4], [/pickpocket|shoplift|theft from a person|looting/i, 'theft', 9, 0], [/dealing/i, 'deal', 10, 0], [/vehicle theft/i, 'theft', 18, 10]];
Sim.hooks.perceive = (kind, sev, ctx) => { const [, k, sight, loud] = EVK.find(e => e[0].test(kind)) || [0, 'crime', 25, 6]; const wp = worldPos();
  const I = LF.incident(kind, { x: wp.x, z: wp.z, sev, perp: 'player', victim: ctx.victim ?? null, where: ctx.where, district: ctx.district, lot: interior ? interior.lot.id : null, named: !S.masked && false });
  const ex = interior ? player.x : wp.x, ez = interior ? player.z : wp.z;
  const per = LF.perceive({ kind: k, x: ex, z: ez, inc: I.id, actor: 'player', victim: ctx.victim ?? null, sight: ctx.sight ?? sight, loud: ctx.loud ?? loud, weapon: !!ctx.weapon || k === 'shooting', what: kind.toLowerCase(), indoor: !!interior });
  const saw = per.filter(p => p.saw); let cop = null, cd = 1e9; const more = [];
  // an officer a few metres away who only heard a fight turns to the noise and sees what follows: close, violent, line of sight
  const violent = /assault|murder|shooting|gunshot/.test(k), near = per.filter(p => !p.saw && p.heard && violent && p.d < 12 && p.cit.job === 'officer' && losClear(p.o.x, p.o.z, ex, ez));
  // (VITA-BUG-0078: the heard-only officer was added as backup but never acted, because only p.saw could make the lead;
  // a patrol driver who heard it beside the car drove on for the same reason.) Who saw it outranks who turned to the noise.
  let carCop = null, carD = 1e9; const I0 = LF.incById(I.id);
  for (const p of [...saw, ...near]) { const oc = p.cit; if (oc.job !== 'officer' || !p.o.ref || !LF.canAct(oc) || (oc.duty && oc.duty.state === 'injured')) continue; const ow = p.o.ref.w, rank = p.d + (p.saw ? 0 : 8);
    if (!p.saw && I0) { const wr = I0.witnesses.find(x => x.id === oc.id); if (wr) { wr.saw = true; wr.perp = S.masked ? 'desc:' + N.description().key : 'player'; wr.turned = true; } } // they turned and saw who it was
    if (ow && ow.cop && !ow.ko) { more.push(ow); if (rank < cd) { cd = rank; cop = { w: ow }; } } else if (p.o.ref.car && p.o.ref.car.police && rank < carD) { carD = rank; carCop = { car: p.o.ref.car }; } }
  if (!cop && carCop) cop = carCop;
  if (ctx.cop) cop = ctx.cop; if (cop) cop.more = more.filter(w => w !== cop.w);
  return { witnesses: saw.map(p => p.cit), perceived: true, cop: ctx.cop === null ? null : cop, inc: I.id }; };
Sim.hooks.caseOf = incId => { const I = LF.incById(incId); return I && I.caseId != null ? S.cases.find(x => x.id === I.caseId) || null : null; };
Sim.hooks.linkCase = (incId, caseId) => { const I = LF.incById(incId); if (I && I.caseId == null) I.caseId = caseId; };

// ---- responders on screen: vehicles drive the route life.js planned; crews get out, work, get back in ----
const unitVis = new Map(); const DRIVE = new Set(['enroute', 'transporting', 'returning']), SCENE = new Set(['onscene', 'treating', 'collecting', 'securing']);
const boarding = []; // officers walking back to a patrol car: { car, w }
// VITA-BUG-0078 (driving officer): a patrol car that has stopped for what its own officer saw is busy with it. The officer's call
// to dispatch must bring another car, not take this one off the street (that detached the car and ended the stop as "lost").
LF.host.engaged = u => { const tc = traffic.list.find(c => c.unit === u.id); return !!tc && ((chase && chase.car === tc) || boarding.some(b => b.car === tc) || stranded.some(s => s.car === tc)); };
function unitMesh(u) { if (u.kind === 'police') return P.policeLivery(P.makeCar('sedan', 0x0d0f13)); return P.emsLivery(P.makeCar('van', u.kind === 'coroner' ? 0x2b2f35 : 0xf4f4f2), u.kind === 'coroner'); }
const crewLook = (c, u) => ({ ...c.look, ...(u.kind === 'police' ? P.COP_LOOK : u.kind === 'ems' ? P.EMS_LOOK : P.ME_LOOK) });
const laneOff = (rot, k = 1.7) => [-Math.cos(rot) * k, Math.sin(rot) * k]; // drive on the right
function dropUnit(u, v) { scene.remove(v.g); for (const w of v.crew) { const i = walkers.list.indexOf(w); if (i >= 0 && !w.ko) walkers.remove(i); } unitVis.delete(u.id); u.drawn = false; }
function makeUnitVis(u) { let g = null, rot = 0; const tc = traffic.list.find(c => c.unit === u.id);
  if (tc && tc.x != null) { traffic.detach(tc); g = tc.g; rot = tc.rot; u.x = tc.x; u.z = tc.z; for (const id of tc.seats || []) if (id != null && citizens[id]) citizens[id].inCar = null; if (tc.seats) tc.seats.fill(null); } // VITA-BUG-0080: the detached car no longer lists them in its seat // the patrol car on screen is the one that answers
  else { g = unitMesh(u); scene.add(g); const R = u.route && u.route[u.ri]; rot = R ? Math.atan2(R[0] - u.x, R[1] - u.z) : 0; }
  const v = { g, rot, v: 0, crew: [], out: false, gT: 0 }; unitVis.set(u.id, v); u.drawn = true; return v; }
function unitFrame(dt) {
  for (const u of LF.units()) { let v = unitVis.get(u.id); const active = u.state !== 'available' && u.state !== 'patrol'; const d = Math.hypot(u.x - player.x, u.z - player.z);
    if (!active || interior || d > 340) { if (v) dropUnit(u, v); continue; }
    if (!v) { if (d > 260) continue; v = makeUnitVis(u); }
    const I = u.inc != null ? LF.incById(u.inc) : null; const fx = Math.sin(v.rot), fz = Math.cos(v.rot); const door = { x: u.x + fz * 1.9, z: u.z - fx * 1.9 };
    v.crew = v.crew.filter(w => walkers.list.includes(w));
    if (DRIVE.has(u.state)) { const out = v.crew.filter(w => !w.ko);
      if (out.length) { v.v = 0; for (const w of out) if (!w.goal || !w.goal.enter) w.goal = { x: door.x, z: door.z, r: .8, enter: true, run: u.state !== 'returning', t: 90 }; }
      else { v.crew = []; v.out = false; const R = u.route || []; while (u.ri < R.length && Math.hypot(R[u.ri][0] - u.x, R[u.ri][1] - u.z) < 3) u.ri++;
        if (u.ri >= R.length) { v.v = Math.max(0, v.v - 14 * dt); if (v.v < .3) { v.v = 0; u.arrived = true; } }
        else { const [tx, tz] = R[u.ri]; const want = Math.atan2(tx - u.x, tz - u.z), turn = Math.abs(wrapAng(want - v.rot)); v.rot += wrapAng(want - v.rot) * (1 - Math.exp(-dt * 3.2));
          const last = R[R.length - 1], toEnd = Math.hypot(last[0] - u.x, last[1] - u.z); let vmax = LF.unitSpeed(u) * (turn > .7 ? .4 : 1); if (u.ri >= R.length - 2) vmax = Math.min(vmax, toEnd * .7 + 1.5);
          const px = player.x - u.x, pz = player.z - u.z, ahead = px * fx + pz * fz, side = Math.abs(px * fz - pz * fx); if (!driving && ahead > 0 && ahead < 9 && side < 2.2) vmax = 0; // don't run anyone over
          v.v += Math.max(-12 * dt, Math.min(6 * dt, vmax - v.v)); u.x += fx * v.v * dt; u.z += fz * v.v * dt; u.arrived = false; } } }
    else if (SCENE.has(u.state)) { v.v = 0; // stopped, parking brake on, crew out
      if (!v.out) { v.out = true; let k = 0; for (const id of u.crew) { const c = citizens[id]; if (!c || c.body || !LF.canAct(c) || (c.duty && c.duty.state === 'injured')) continue; const off = (k++ ? .9 : -.9); /* driver's door and passenger's side: two people, two spots */ const w = walkers.addAt(c, door.x + fx * off, door.z + fz * off, crewLook(c, u)); if (w) { w.crew = u.id; w.cop = u.kind === 'police'; v.crew.push(w); } } }
      v.gT -= dt; if (v.gT <= 0) { v.gT = .5; const pat = u.patient != null ? citizens[u.patient] : null; const at = pat && pat.down ? pat.down : I ? { x: I.x, z: I.z } : { x: u.x, z: u.z };
        v.crew.forEach((w, i) => { if (w.ko) return; const s = i ? 1 : -1;
          if (u.kind === 'police') w.goal = u.state === 'securing' ? { x: door.x + fx * 2.5 * s, z: door.z + fz * 2.5 * s, r: .6, lx: at.x, lz: at.z, t: 5 } : { x: at.x + 2.2 * s, z: at.z + 1.4, r: .7, lx: at.x, lz: at.z, t: 5, pose: i ? 'phone' : null };
          else w.goal = { x: at.x + .85 * s, z: at.z + .3 * s, r: .35, run: true, pose: 'kneel', lx: at.x, lz: at.z, t: 5 }; }); } }
    else if (u.state === 'clearing' || u.state === 'handoff') { v.v = 0; for (const w of v.crew) if (!w.ko && (!w.goal || !w.goal.enter)) w.goal = { x: door.x, z: door.z, r: .8, enter: true, t: 90 }; }
    const [ox, oz] = laneOff(v.rot, SCENE.has(u.state) || u.state === 'clearing' ? 2.6 : 1.7); v.g.position.set(u.x + ox, 0, u.z + oz); v.g.rotation.y = v.rot;
    if (v.g.userData.bar) P.policeLights(v.g, u.state !== 'returning' && u.state !== 'handoff', t); }
  // patrol cars in traffic carry their unit's position (dispatch picks the nearest)
  for (const c of traffic.list) if (c.unit && c.x != null) { const u = LF.units().find(q => q.id === c.unit); if (u && u.state === 'patrol') { u.x = c.x; u.z = c.z; } }
  // officers walking back to a patrol car get in, and only then does it drive
  for (let i = boarding.length - 1; i >= 0; i--) { const b = boarding[i]; if (!traffic.list.includes(b.car)) { boarding.splice(i, 1); continue; }
    if (!walkers.list.includes(b.w)) { const o = b.w.cit; if (!o.body && LF.canAct(o) && !b.w.ko) { b.car.seats[0] = o.id; o.inCar = b.car.id; b.car.halt = false; b.car.lights = false; } boarding.splice(i, 1); } }
  // VITA-BUG-0073: a patrol car whose officer went down. Fit when they get up → they walk back and drive it. Hurt (off duty,
  // seeing a medic) → the precinct sends an officer to collect it, out of the player's sight, never conjured in view.
  for (let i = stranded.length - 1; i >= 0; i--) { const s = stranded[i], car = s.car, w = s.w, o = s.cit; s.t += dt;
    if (!traffic.list.includes(car) || (car.seats && car.seats[0] != null)) { stranded.splice(i, 1); continue; }
    if (walkers.list.includes(w) && !w.ko && !w.ctl && !o.body && LF.canAct(o) && !(o.duty && (o.duty.state === 'injured' || o.duty.busy)) && !(chase && (chase.w === w || chase.backup.includes(w)))) {
      const fx = Math.sin(car.rot), fz = Math.cos(car.rot); w.goal = { x: car.x + fz * 1.8, z: car.z - fx * 1.8, r: .8, enter: true, t: 120 }; boarding.push({ car, w }); stranded.splice(i, 1); continue; }
    const far = Math.hypot(car.x - player.x, car.z - player.z) > 70 || !losClear(player.x, player.z, car.x, car.z);
    if (s.t > 45 && far && !interior) { const r = walkers.pickOfficer(); if (r && r !== o) { car.seats[0] = r.id; r.inCar = car.id; car.halt = false; car.lights = false; LF.note(r, `collected Officer ${surname(o)}'s patrol car`, { kind: 'duty' }); }
      else { car.lights = false; } stranded.splice(i, 1); } } }
const stranded = []; // patrol cars whose officer was knocked down: { car, w, cit, t }
// Tests drive the world through the SAME simStep the frame runs (DEC-006): dt is cut into steps of at most .066 s (the frame's
// clamp). It is frozen by every hold except 'test' — a test takes the 'test' hold so the real frame stops stepping while it drives.
function worldStep(dt) { const n = Math.max(1, Math.ceil(dt / .066 - 1e-9)), h = dt / n; let ran = 0; for (let i = 0; i < n; i++) if (simStep(h, 'test')) ran++; return ran; } // equal chunks, none over .066 s
// time skips: units leave the screen and the far simulation runs the elapsed time
function lifeSkip(mins) { for (const u of LF.units()) { const v = unitVis.get(u.id); if (v) dropUnit(u, v); } CLK.lifeCatchUp(mins); }

// what people near the player notice on their own: a body on the ground, an officer who remembers your face
let lifeT = 0;
function lifeFrame(dt) { LF.update(dt); unitFrame(dt); lifeLook(dt); } // kept for tests; the game runs these parts from simStep
function lifeLook(dt) { lifeT -= dt; if (lifeT > 0) return; lifeT = 1;
  // nobody stays under a controller that no longer holds them (Phase 3: the frozen, still-armed officer at a knockdown spot)
  for (const w of walkers.list) if (w.ctl && !(chase && (chase.w === w || chase.backup.includes(w))) && !confronts.some(f => f.w === w)) { orphanCtl++; unclaim(w); }
  if (interior) return;
  for (const w of walkers.list) { const c = w.cit;
    // bodies: whoever walks past and sees one may call it in
    if (w.ko && w.ko.phase === 'down' && LF.isDown(c)) { const I = lastInc(c); if (I && I.open && I.status === 'unreported' && !(w.seenT > S.t - 1)) { w.seenT = S.t; LF.perceive({ kind: c.alive === false ? 'body' : 'down', x: w.ko.cx, z: w.ko.cz, inc: I.id, actor: null, victim: c.id, sight: 24, again: true, what: c.alive === false ? 'a body' : 'someone down' }); } continue; }
    if (w.cop && w.crew && !w.ko && !w.ctl && !chase && !driving) sceneOfficer(w);
    if (w.ko || w.crew || w.ctl) continue;
    // someone who ran over to help and is kneeling by a bleeding person puts pressure on the wound
    if (w.goal && w.goal.pose === 'kneel' && Math.hypot(w.goal.x - w.px, w.goal.z - w.pz) < 1.4) { for (const q of walkers.list) if (q.ko && q.cit.health && q.cit.health.bleed != null && Math.hypot(q.ko.cx - w.goal.lx, q.ko.cz - w.goal.lz) < 2.5) LF.firstAid(q.cit, c.id); }
    // an officer hurt on duty doesn't go back to patrol: radio it in, then leave the street
    if (w.cop && c.duty && c.duty.state === 'injured' && !w.goal) { injuredOfficer(w); continue; } // recovery, by phase (life.js owns the phase)
    // recognition: an officer (or anyone you hurt) who sees the face they remember acts on it
    if (w.cop && !chase && !driving) { const d = Math.hypot(w.g.position.x - player.x, w.g.position.z - player.z); if (d > 28 || !losClear(w.g.position.x, w.g.position.z, player.x, player.z)) continue;
      // a warrant photo goes out to every shift: an officer close enough to see your face may know it (not through a mask)
      const wc = warrantCase(); if (wc && !S.masked && d < 16 && LF.canAct(c) && Math.random() < .3) { Sim.hooks.copSaw(wc, { w, why: 'warrant' }); continue; }
      const key = S.masked ? 'desc:' + N.description().key : 'player'; const m = (c.mem || []).find(m => m.kind === 'victim' && m.perp === key && !(m.acted > S.t - 10));
      if (m) { m.acted = S.t; const I = LF.incById(m.inc); let cs = I && I.caseId != null ? S.cases.find(x => x.id === I.caseId) : null;
        if (!cs) cs = S.cases.filter(x => !x.closed && /police officer/i.test(x.kind)).pop(); if (cs) { Sim.addEvidence(cs, 2, 'officer recognised you'); cs.named = cs.named || key === 'player'; Sim.hooks.copSaw(cs, { w }); notify(`Officer ${surname(c)} knows you — the one who put them down.`, 'bad'); } } } } }

// An officer hurt on duty (Phase 3 §5). While they wait for help they stay where they came to: radio first, then wait,
// watching the attacker if they can see them and keeping their distance; they do not chase, fight or patrol. Once
// treated and released (off duty injured) or returning to duty, they leave the street; life.js puts them back on shift.
function injuredOfficer(w) { const c = w.cit, ph = LF.dutyPhase(c);
  if (['incapacitated', 'requesting assistance', 'awaiting medical', 'receiving medical help'].includes(ph)) {
    const pd = Math.hypot(player.x - w.px, player.z - w.pz), sees = !interior && pd < 30 && losClear(w.px, w.pz, player.x, player.z);
    if (sees && pd < 5) { w.goal = { x: w.px + (w.px - player.x) / pd * 5, z: w.pz + (w.pz - player.z) / pd * 5, r: .8, t: 4 }; return; }
    w.goal = { x: w.px, z: w.pz, r: 50, pose: w.radioed ? null : 'phone', t: w.radioed ? 8 : 20, ...(sees ? { lx: player.x, lz: player.z } : {}) }; w.radioed = true; return; }
  let best = null, bd = 80; for (const L of W.nearby(W.world.doorGrid, w.px, w.pz)) { const d = Math.hypot(L.door.x - w.px, L.door.z - w.pz); if (d < bd) { bd = d; best = L; } }
  w.goal = best ? { x: best.door.x, z: best.door.z, r: .9, enter: true, t: 60 } : { x: w.px, z: w.pz, r: 50, pose: 'phone', t: 30 }; }
function sceneOfficer(w) { const u = LF.units().find(q => q.id === w.crew); const I = u && u.inc != null ? LF.incById(u.inc) : null;
  if (!I || !I.open || I.perp !== 'player' || !['onscene', 'securing'].includes(u.state)) { w.sceneT = 0; return; } w.sceneT = (w.sceneT || 0) + 1;
  const X = w.g.position.x, Z = w.g.position.z, dp = Math.hypot(X - player.x, Z - player.z); if (w.sceneT < 5 || dp > 45 || !losClear(X, Z, player.x, player.z)) return;
  const key = S.masked ? 'desc:' + N.description().key : 'player'; const cs = I.caseId != null ? S.cases.find(x => x.id === I.caseId) : null; if (!cs || cs.closed) return;
  let why = null, who = null;
  if (I.warrant) { if (!S.masked && dp < 30) why = 'warrant'; }
  else { for (const q of I.witnesses) { if (!q.saw || q.perp !== key) continue; const qc = citizens[q.id]; if (!qc || !LF.conscious(qc) || !qc.body || qc.job === 'officer' && q.officer) continue;
      const qx = qc.body.position.x, qz = qc.body.position.z; if (Math.hypot(qx - X, qz - Z) < 40 && Math.hypot(qx - player.x, qz - player.z) < 50 && losClear(qx, qz, player.x, player.z)) { who = qc; break; } }
    if (who) why = 'pointed'; else if (I.processed && I.named && key === 'player' && dp < 22) why = 'description';
    else if (I.alarm && dp < 25 && I.witnesses.some(q => q.saw && q.perp === key)) why = 'description'; } // the clerk's description came in with the alarm
  if (!why) return; const v = unitVis.get(u.id); const mates = v ? v.crew.filter(q => q !== w && copFit(q)) : [];
  if (who) { notify(`${who.met ? who.name.split(' ')[0] : 'A witness'} points at you: “That's them — right there!”`, 'bad'); LF.note(who, 'pointed out the attacker to police', { kind: 'witness', inc: I.id }); }
  else if (why === 'description') notify(`Officer ${surname(w.cit)} matches you to the description.`, 'bad');
  Sim.hooks.copSaw(cs, { w, more: mates, why: why === 'warrant' ? 'warrant' : 'scene', quiet: why !== 'warrant' && !!who }); if (chase && why !== 'warrant') notify(`Officer ${surname(chase.w.cit)}: “You — stop right there!”`, 'bad'); }
// ---- searching a body: what they actually carry, taken once ----
function nearestBody() { let b = null, bd = 1.9; const list = interior ? interior.people : walkers.list; for (const w of list) { if (!w.ko || !w.cit || !LF.isDown(w.cit) && w.cit.alive !== false) continue; const d = Math.hypot(w.g.position.x - player.x, w.g.position.z - player.z); if (d < bd) { bd = d; b = w; } } return b; }
function lootPanel(w) { const c = w.cit, dead = c.alive === false, inv = LF.inventoryOf(c);
  const sub = dead ? `${c.name} is dead.` : `${c.name} is unconscious${LF.health(c).state === 'critical' ? ', bleeding badly' : ''}.`;
  const items = inv.map(it => ({ label: it.kind === 'wallet' ? `Wallet${it.cash ? ' — ' + Sim.fmtMoney(it.cash) : ' (empty)'}` : it.name, right: it.kind === 'gun' ? 'a police weapon' : it.value ? '~' + Sim.fmtMoney(it.value) : '', fn: () => {
    const r = LF.take(it, { list: inv, desc: c.name }); if (!r.ok) return notify(r.why === 'gone' ? 'It\'s gone.' : r.why, 'warn'); LF.robbed(c, it);
    if (it.kind === 'gun' && it.gun) { const g = S.items.pop(); GN.give(it.gun, { loaded: 15, hist: true, street: true }); notify('You take the officer\'s gun. That is a very serious crime.', 'bad'); }
    if (!w.searched) { w.searched = true; Sim.crime(dead ? 'Looting a body' : 'Theft from a person', dead ? 3 : 2, crimeCtx('the street', { victim: c.id, sight: 14 })); }
    if (!dead && !LF.conscious(c)) Sim.makeNemesis(c, 'you robbed them while they were out', 2, { named: false, say: false, face: false });
    A.sfx('click'); lootPanel(w); } }));
  panel(dead ? 'Searching the body' : `Searching ${c.name.split(' ')[0]}`, sub, [...items, { label: inv.length ? 'Leave the rest' : 'Nothing else on them', fn: closePanel }]); }

let collapsing = false;
async function collapse() { if (collapsing) return; collapsing = true; if (driving) exitCar(); if (interior) exitLot(); const h = M.nearestLot(player.x, player.z, L => L.type === 'hospital' || L.type === 'clinic'); await skip(12 * 60, `You collapsed. You wake up at ${h.name}.`); S.stats.Condition = 5; S.injury = Math.round(S.injury * .5 * 10) / 10; S.misc.treated = { day: Sim.dayIndex() }; S.ill = 0; S.needs.hunger = 55; S.needs.warmth = 90; S.needs.energy = 60; player.x = h.door.x + h.door.nx * 2; player.z = h.door.z + h.door.nz * 2; notify('Care was free. The time wasn\'t.', 'warn'); collapsing = false; }
let testTok = 0;
// what the invariant checks (js/invariants.js) read: accessors only, nothing they could change
const invHost = { walkers: () => walkers, traffic: () => traffic, ride: () => ride, interior: () => interior, chase: () => chase, shooters: () => shooters, aim: () => aimTarget,
  citizens, S: () => S, PLAYER: Sim.PLAYER, LF, holds: () => mode === 'play' ? Pause.reasons() : ['not playing'], simNow: () => simNow,
  signalClock: () => { const k = SG.SIG.keys().next().value; return k ? SG.state(k, 'ns').left : 0; },
  lastSave: () => Sim.lastSaveResult, readMain: () => SV.read(SV.MAIN), checkSave: raw => Sim.checkSave(raw) };
let invDebug = false; try { invDebug = localStorage.getItem('vita_debug_inv') === '1'; } catch (e) {} // the debug sampler: off unless asked for
frame();
window.__vita = { takeover: async (o = {}) => { if (!SV.isReadOnly()) return { ok: true, code: 'none' }; const r = o.force ? await SV.claim({ steal: true }) : await SV.requestTakeover(); return { ok: !!r.ok, code: r.ok ? 'none' : r.code }; }, // R1 test hook: then Continue loads the newest commit
  places: () => places(), losClear: (a, b, c, d) => losClear(a, b, c, d), copStop: () => chase && copStop, autosaveSig: () => invSignature(), worldStep: (dt, n = 1) => { let ran = 0; for (let i = 0; i < n; i++) ran += worldStep(dt); return ran; }, Pause, testHold: on => { if (on && !testTok) testTok = Pause.hold('test'); else if (!on && testTok) { Pause.release(testTok); testTok = 0; } return Pause.reasons(); }, setClock: t => { S.t = t; CLK.syncHour(t); LF.L().lastT = t; return S.t; }, simCalls: () => ({ ...simCalls }), simNow: () => simNow, later: (s, f) => later(s, f), speedCap: () => speedCap(), resume: () => resume(), pauseMenu: () => pauseMenu(), invariants: () => INV.runAll(invHost), simHash: () => INV.stateHash(invHost), simView: () => simView(), wound: (t, r) => wound(t, r), koOfficer: w => koOfficer(w), breakIn: L => breakIn(L), hitPed: (w, d, lx) => hitPedestrian(w, d, lx), computePrompt: () => computePrompt(), boarding, LF, lifeFrame: d => lifeFrame(d), unitVis, lootPanel, nearestBody, burglePanel, containerPanel, worldPos, get S() { return S; }, N, GG, EM, GN, cycleGun, gunCounter, streetGuns, setFire: v => { fireHeld = v; }, punch: () => punch(), doAct: a => doAct(a), aim: () => aimTarget, seam: () => seam, shooters: () => shooters, gunStep: dt => gunFrame(dt), combatOK: w => combatOK(w), integrity: () => ({ ghostShots, orphanCtl, shooters: shooters.length, ctl: walkers.list.filter(w => w.ctl).length, orphans: walkers.list.filter(w => w.ctl && !(chase && (chase.w === w || chase.backup.includes(w))) && !confronts.some(f => f.w === w)).length }), injuredOfficer: w => injuredOfficer(w), gunNoise: (x, z, loud = 1) => gunNoise(x, z, { loud }, false), dropFromChase: w => dropFromChase(w), joinChase: w => joinChase(w), get yaw() { return yaw; }, set yaw(v) { yaw = v; }, connectPanel, burnerOpen: () => { $("phone").classList.remove("hide"); openApp("Burner"); }, bizFront, showHelp, toggleSheet, buyFrom, toggleMask, crimeCtx, nearestCop, ranRed, carjack, chase: () => chase, pad, M, Sim, P, W, PR, SG, scene, renderer, camera, get camFocus() { return camFocus; }, player: () => player, setSpeed, enterLot, tryEnter, runMini, interior: () => interior, interiorCount: () => ({ walkIn: [...interiorCache.keys()].filter(k => typeof k === 'string').length, loaded: [...interiorCache.keys()].filter(k => typeof k !== 'string').length }), ride: () => ride, requestRide: (x, z, l, f) => requestRide(x, z, l, f), rideFrame: d => rideFrame(d), boardRide: () => boardRide(), closePanel: () => closePanel(), ST, talk: c => talkTo(c), exitLot: () => exitLot(), walkers, traffic, parked: () => parkedMeshes, carMesh: () => carMesh, driving: () => driving, step: dt => updatePlayer(dt), input, stick, enterOwn: () => enterCar('own'), exitCar: () => exitCar(), giveCar: id => { S.car = { spec: id || P.CARS[3].id, color: 0xd62828, fuel: 1, damage: 0 }; spawnOwnCar(); }, hitPed: (w, v) => hitPedestrian(w, { v, rot: Math.atan2(w.g.position.x - player.x, w.g.position.z - player.z), data: {} }, 0) };

// ---------- Story hooks, quick bar, audio unlock ----------
document.querySelectorAll('#quick [data-q]').forEach(b => b.onclick = () => { A.sfx('click'); ({ p: togglePhone, m: toggleBigMap, c: toggleSheet, h: showHelp, esc: pauseMenu })[b.dataset.q](); });
addEventListener('pointerdown', () => A.start(), { once: true }); addEventListener('keydown', () => A.start(), { once: true });
ST.init({ later: (sec, fn) => later(sec, fn), scene, camera, player: () => player, interior: () => interior, isTouch, save: () => Sim.save(), feed: p => Sim.hooks.feed(p), sfx: A.sfx, resetRoute: () => { route = null; routeT = 0; } });
{ const _doAct = doAct; doAct = a => { ST.ev('act:' + a.act); return _doAct(a); };
  const _talk = talkTo; talkTo = (c, b) => { ST.ev('talk', c); return _talk(c, b); };
  const _enter = enterLot; enterLot = (L, ...r) => { const out = _enter(L, ...r); A.sfx('door'); ST.ev('enter', L); return out; };
  const _exit = exitLot; exitLot = () => { A.sfx('door'); return _exit(); };
  const _phone = togglePhone; togglePhone = () => { const was = $('phone').classList.contains('hide'); _phone(); if (was) { A.sfx('click'); ST.ev('phone'); } };
  const _car = enterCar; enterCar = (...a) => { const r = _car(...a); document.body.classList.add('driving'); ST.ev('drive'); return r; };
  const _xcar = exitCar; exitCar = () => { document.body.classList.remove('driving'); return _xcar(); };
  const _loop = postLoop; postLoop = (...a) => { const r = _loop(...a); ST.ev('loop'); return r; }; }
