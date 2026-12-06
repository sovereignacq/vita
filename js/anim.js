// Motion-captured animation for citizens (Mixamo library supplied by the project owner, baked to assets/anims.js).
// Each clip stores, per bone and frame, the world-space rotation delta D(t) of the source skeleton from its T-pose rest.
// A citizen's rest pose differs (arms hang), so per figure we compute A = rotation taking our rest bone direction to the
// source's rest direction; the bone's root-space rotation is then W = D(t)·A, and its local rotation W_parent⁻¹·W.
// Locomotion blends idle → walk → run by speed; one-shot clips (punches, hits, reloads…) layer on top and fade out.
import * as THREE from 'three';
import DATA, { PAD } from '../assets/anims.js';

let LIB = null;
export function lib() { if (LIB) return LIB;
  const bin = Uint8Array.from(atob(DATA), c => c.charCodeAt(0)); const hl = new DataView(bin.buffer).getUint32(0, true);
  const H = JSON.parse(new TextDecoder().decode(bin.subarray(4, 4 + hl))); const base = 4 + hl + PAD, nb = H.bones.length, clips = {};
  for (const c of H.clips) clips[c.name] = { ...c, R: new Int16Array(bin.buffer, base + c.rot, c.n * nb * 4), P: new Int16Array(bin.buffer, base + c.pos, c.n * 3) };
  LIB = { H, clips, nb }; return LIB; }
export const has = name => !!lib().clips[name];

const PARENT = { hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', 'upperarm.L': 'chest', 'lowerarm.L': 'upperarm.L', 'hand.L': 'lowerarm.L',
  'upperarm.R': 'chest', 'lowerarm.R': 'upperarm.R', 'hand.R': 'lowerarm.R', 'upperleg.L': 'hips', 'lowerleg.L': 'upperleg.L', 'foot.L': 'lowerleg.L',
  'upperleg.R': 'hips', 'lowerleg.R': 'upperleg.R', 'foot.R': 'lowerleg.R' };
const CHILD = { hips: 'spine', spine: 'chest', chest: 'neck', neck: 'head', 'upperarm.L': 'lowerarm.L', 'lowerarm.L': 'hand.L', 'upperarm.R': 'lowerarm.R', 'lowerarm.R': 'hand.R',
  'upperleg.L': 'lowerleg.L', 'lowerleg.L': 'foot.L', 'upperleg.R': 'lowerleg.R', 'lowerleg.R': 'foot.R' };
const SAME_AS = { 'hand.L': 'lowerarm.L', 'hand.R': 'lowerarm.R' }; // no child bone: follow the forearm's alignment

// per-figure binding: our bones in library order, alignment rotations, parent indices, hip height
function bind(g) { const R = g.userData.rig; if (R.mc) return R.mc; const L = lib(), byName = {}; g.traverse(o => { if (o.isBone) byName[o.name] = o; });
  if (!L.H.bones.every(n => byName[n])) return (R.mc = false);
  const A = {}, d0 = new THREE.Vector3(), d1 = new THREE.Vector3();
  for (const n of L.H.bones) { const c = CHILD[n]; if (!c) continue; d0.copy(byName[c].position).normalize(); d1.fromArray(L.H.dirs[n]).normalize(); A[n] = new THREE.Quaternion().setFromUnitVectors(d0, d1); }
  for (const n in SAME_AS) A[n] = A[SAME_AS[n]].clone(); A.head = new THREE.Quaternion(); A['foot.L'] = new THREE.Quaternion(); A['foot.R'] = new THREE.Quaternion();
  const names = L.H.bones; let hipY = 0; for (let o = byName.hips; o && o !== g; o = o.parent) hipY += o.position.y;
  R.mc = { bones: names.map(n => byName[n]), A: names.map(n => A[n]), par: names.map(n => PARENT[n] ? names.indexOf(PARENT[n]) : -1), hipY: hipY || .92,
    W: names.map(() => new THREE.Quaternion()), tmp: names.map(() => new THREE.Quaternion()), base: null, layers: [], loco: { t: 0, w: 0, r: 0 } };
  return R.mc; }

const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _p = new THREE.Vector3();
// sample clip c at time t (seconds, wrapped if loop) into out[] (root-space delta per bone) and return hips offset in hip-heights
function sample(c, t, loop, out, pos) { const L = lib(), nb = L.nb; let f = t * L.H.fps; const last = c.n - 1;
  if (loop) { f %= last; if (f < 0) f += last; } else f = Math.min(Math.max(f, 0), last);
  const i0 = Math.floor(f), i1 = Math.min(i0 + 1, last), u = f - i0, k = 1 / 32767;
  for (let j = 0; j < nb; j++) { const a = (i0 * nb + j) * 4, b = (i1 * nb + j) * 4;
    _qa.set(c.R[a] * k, c.R[a + 1] * k, c.R[a + 2] * k, c.R[a + 3] * k); _qb.set(c.R[b] * k, c.R[b + 1] * k, c.R[b + 2] * k, c.R[b + 3] * k);
    out[j].slerpQuaternions(_qa, _qb, u).normalize(); }
  if (pos) { const s = 1 / 4096; pos.set((c.P[i0 * 3] * (1 - u) + c.P[i1 * 3] * u) * s, (c.P[i0 * 3 + 1] * (1 - u) + c.P[i1 * 3 + 1] * u) * s, (c.P[i0 * 3 + 2] * (1 - u) + c.P[i1 * 3 + 2] * u) * s); }
}
// blend sampled deltas: acc = slerp(acc, src, w)
const S1 = [], S2 = []; const P1 = new THREE.Vector3(), P2 = new THREE.Vector3();
function buf(a, n) { while (a.length < n) a.push(new THREE.Quaternion()); return a; }

// Play a one-shot clip on a figure (fades in and out). speed scales playback; hold keeps the last frame until cleared.
export function play(g, name, opt = {}) { const R = g.userData.rig; if (!R || !R.skinned) return false; const mc = bind(g); const c = lib().clips[name]; if (!mc || !c) return false;
  mc.layers = mc.layers.filter(l => !opt.exclusive || l.mask !== opt.mask); mc.layers.push({ c, t: opt.from || 0, sp: opt.speed || 1, fade: opt.fade ?? .12, hold: !!opt.hold, mask: opt.mask || null, w: 0 }); return true; }
export function clear(g) { const R = g.userData.rig; if (R && R.mc) R.mc.layers = []; }
export function playing(g) { const R = g.userData.rig; return !!(R && R.mc && R.mc.layers.some(l => !l.done)); }

// arm/leg masks for layering (a reload moves only the arms and chest; a kick the whole body)
const UPPER = new Set(['spine', 'chest', 'neck', 'head', 'upperarm.L', 'lowerarm.L', 'hand.L', 'upperarm.R', 'lowerarm.R', 'hand.R']);

// Drive a skinned citizen for this frame. base: name of the looping clip that suits the pose when standing still;
// speed: ground speed in m/s (walk/run blend). Returns false when the figure can't take clips (the caller animates it).
export function drive(g, dt, speed, base = 'Idle') { const R = g.userData.rig; if (!R || !R.skinned) return false; const mc = bind(g); if (!mc) return false;
  const L = lib(), nb = L.nb; buf(S1, nb); buf(S2, nb); const lo = mc.loco;
  // locomotion: idle/base ↔ walk ↔ run. Clip rates follow ground speed so the feet don't skate.
  const wWalk = Math.min(1, speed / .5), wRun = Math.min(1, Math.max(0, (speed - 2.4) / 1.6));
  lo.t += dt; const bc = L.clips[base] || L.clips.Idle; sample(bc, lo.t, true, mc.W, P1);
  if (wWalk > 0) { lo.ph = ((lo.ph || 0) + dt * Math.max(.35, speed) / (wRun > 0 ? 1.1 + (3.9 - 1.1) * wRun : 1.1)) % 1;
    const wc = L.clips.Walking, rc = L.clips.Running; sample(wc, lo.ph * wc.dur, true, S1, P2);
    if (wRun > 0) { sample(rc, lo.ph * rc.dur, true, S2, _p); for (let j = 0; j < nb; j++) S1[j].slerp(S2[j], wRun); P2.lerp(_p, wRun); }
    for (let j = 0; j < nb; j++) mc.W[j].slerp(S1[j], wWalk); P1.lerp(P2, wWalk); }
  // one-shot layers on top
  for (const l of mc.layers) { l.t += dt * l.sp; const end = l.c.dur; const fin = !l.hold && l.t >= end;
    l.w = fin ? Math.max(0, l.w - dt / Math.max(.01, l.fade)) : Math.min(1, l.w + dt / Math.max(.01, l.fade)); if (fin && l.w <= 0) { l.done = true; continue; }
    sample(l.c, Math.min(l.t, end), false, S2, _p);
    for (let j = 0; j < nb; j++) if (!l.mask || UPPER.has(L.H.bones[j])) mc.W[j].slerp(S2[j], l.w);
    if (!l.mask) P1.lerp(_p, l.w); }
  mc.layers = mc.layers.filter(l => !l.done);
  // deltas → local rotations
  for (let j = 0; j < nb; j++) { mc.tmp[j].copy(mc.W[j]).multiply(mc.A[j]); }
  for (let j = 0; j < nb; j++) { const p = mc.par[j]; const b = mc.bones[j]; if (p < 0) b.quaternion.copy(mc.tmp[j]); else b.quaternion.copy(_qi.copy(mc.tmp[p]).invert().multiply(mc.tmp[j])); }
  R.hips.position.set(P1.x * mc.hipY, .92 + P1.y * mc.hipY, P1.z * mc.hipY);
  return true; }
