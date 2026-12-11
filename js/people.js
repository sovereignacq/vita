// VITA prototype — citizens, bodies, cars, traffic.
import * as THREE from 'three';
import * as M from './map.js';
import { rng, hash2 } from './rand.js';
import * as HB from './human.js';
import * as SG from './streets.js';
import { poseGun } from './guns.js';
import * as AN from './anim.js';
import * as NM from './names.js';

// ---------- Human model ----------
const SKIN = ['#f1d3bc', '#e0b897', '#c68c62', '#a86d45', '#7a4a2c', '#4f2f1c'];
const HAIR = ['#1b1512', '#3a2618', '#6b4226', '#a8733c', '#d6b370', '#8c8c8c', '#b03a2e'];
const HAIR_DYE = HAIR.filter(h => h !== '#8c8c8c'); // grey comes with age (see genPopulation), not at random
const CLOTH = ['#1d3557', '#e63946', '#2a9d8f', '#f1faee', '#264653', '#6d597a', '#3a3a3a', '#a8dadc', '#7f5539', '#606c38', '#111111', '#283618', '#9b2226', '#457b9d', '#22223b', '#e9c46a'];
export const PALETTES = { SKIN, HAIR, CLOTH };
const capGeo = new THREE.CapsuleGeometry(1, 1, 4, 10);
const sphGeo = new THREE.SphereGeometry(1, 16, 12);
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const matCache = new Map();
function mat(c, rough = .8) { const k = c + rough; if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: rough })); return matCache.get(k); }
const V2 = (x, y) => new THREE.Vector2(x, y);
const torsoGeo = (() => { const g = new THREE.LatheGeometry([V2(0, -.31), V2(.115, -.3), V2(.15, -.22), V2(.155, -.12), V2(.13, -.02), V2(.135, .08), V2(.165, .18), V2(.18, .25), V2(.165, .3), V2(.1, .34), V2(.055, .355), V2(0, .36)], 20); g.computeVertexNormals(); return g; })();
const headGeo = (() => { const g = new THREE.LatheGeometry([V2(0, -.125), V2(.035, -.122), V2(.065, -.1), V2(.085, -.06), V2(.095, -.01), V2(.1, .04), V2(.095, .085), V2(.075, .115), V2(.04, .13), V2(0, .133)], 18); g.computeVertexNormals(); return g; })();
const skirtGeo = new THREE.CylinderGeometry(.165, .2, .42, 20, 1, true);
const thighGeo = new THREE.CylinderGeometry(.085, .062, .44, 12), shinGeo = new THREE.CylinderGeometry(.06, .045, .42, 12), uarmGeo = new THREE.CylinderGeometry(.058, .045, .3, 10), farmGeo = new THREE.CylinderGeometry(.045, .036, .26, 10);
function limb(geo, m, y) { const x = new THREE.Mesh(geo, m); x.position.y = y; x.castShadow = true; return x; }
function cap(r, len, m) { const g = new THREE.Mesh(capGeo, m); g.scale.set(r, len / 2, r); g.castShadow = true; return g; }

export function randomLook(seed) { const r = rng(seed); return { skin: SKIN[(r() * 6) | 0], hair: HAIR_DYE[(r() * HAIR_DYE.length) | 0], hairStyle: ['short', 'long', 'buzz', 'bun', 'curly', 'none'][(r() * 6) | 0], top: CLOTH[(r() * CLOTH.length) | 0], pants: ['#22223b', '#1d3557', '#3a3a3a', '#111111', '#4a4e69', '#283618', '#7f5539', '#2b2d42'][(r() * 8) | 0], shoes: ['#111111', '#eeeeee', '#5c3d2e'][(r() * 3) | 0], coat: r() < .7, height: .93 + r() * .14, build: .9 + r() * .25, fem: r() < .5 }; }
// hair by sex: most men short/buzz/curly/shaved, most women long/bun/curly — a few cross over, as in life
const HAIR_M = ['short', 'short', 'short', 'buzz', 'buzz', 'curly', 'none', 'short', 'buzz', 'long'], HAIR_F = ['long', 'long', 'long', 'bun', 'bun', 'curly', 'long', 'short', 'curly', 'bun'];
export function sexedLook(L, seed) { const r = rng((seed | 0) + 911); L.hairStyle = (L.fem ? HAIR_F : HAIR_M)[(r() * 10) | 0]; if (!L.fem) { L.height = Math.max(L.height, .99 + r() * .1); L.build = Math.max(L.build, .98 + r() * .2); } else L.height = Math.min(L.height, .97 + r() * .06); return L; }

// A citizen's look, from their seed: heritage sets skin and hair; sex sets hair style, height, and build; age and money
// set the wardrobe's palette. Everything is seeded, so a person looks the same every time they come back on screen.
const BRIGHT = ['#e63946', '#2a9d8f', '#f1faee', '#e9c46a', '#457b9d', '#f4a261', '#8ecae6', '#b5838d', '#6a4c93', '#ffb703', '#90be6d', '#ef476f', '#118ab2', '#fefae0'];
const MUTED = ['#1d3557', '#264653', '#6d597a', '#3a3a3a', '#7f5539', '#606c38', '#111111', '#283618', '#9b2226', '#22223b', '#a8dadc', '#8d99ae', '#5e548e', '#bc6c25', '#d4a373', '#495057'];
const RICH = ['#14213d', '#2b2d42', '#3d405b', '#f8f9fa', '#6c757d', '#4a4e69', '#e5e5e5', '#7b2cbf', '#003049', '#5f0f40', '#adb5bd', '#1b263b'];
const PANTS = ['#22223b', '#1d3557', '#3a3a3a', '#111111', '#4a4e69', '#283618', '#7f5539', '#2b2d42', '#5c677d', '#c2b280', '#344e41', '#6b705c'];
export function citizenLook(i, her, fem, age, wealth, grayCol = null, parentSeed = null) {
  const r = rng(hash2(i, 6007)); const skin = NM.skinFor(her, r);
  const salt = !grayCol && age >= 42 && r() < (age - 42) / 40; const hair = grayCol || (salt ? '#6e6a66' : NM.hairFor(her, r));
  let hairStyle = (fem ? HAIR_F : HAIR_M)[(r() * 10) | 0]; if (her === 'black' && r() < .4) hairStyle = fem ? (r() < .5 ? 'curly' : 'bun') : (r() < .55 ? 'buzz' : 'curly');
  if (!fem && age > 40 && r() < Math.min(.4, (age - 40) / 60)) hairStyle = 'none';
  const height = (fem ? .9 + r() * .12 : .97 + r() * .13) - (age > 70 ? .02 : 0), build = (fem ? .86 + r() * .26 : .92 + r() * .3) + (age > 45 ? .04 : 0);
  const pal = age < 30 ? (r() < .65 ? BRIGHT : MUTED) : wealth > .6 && r() < .6 ? RICH : MUTED;
  return { skin, hair, hairStyle, top: pal[(r() * pal.length) | 0], pants: PANTS[(r() * PANTS.length) | 0], shoes: ['#111111', '#eeeeee', '#5c3d2e', '#2b2b2b', '#8a5a3c'][(r() * 5) | 0],
    coat: r() < .45 + wealth * .35 + (age > 50 ? .15 : 0), height, build, fem, age, seed: i * 7919 + 13, her, anc: NM.ANC[her], ...(parentSeed != null ? { parentSeed } : {}) };
}
// What must be true of a generated citizen before a body is ever built for them. Returns a list of problems (empty = valid).
const HEX = /^#[0-9a-f]{6}$/i;
export function validateCitizen(c) { const L = c.look, bad = [];
  if (!c.name || c.name.split(' ').length < 2) bad.push('name missing a surname');
  const sx = NM.firstNameSex(c.name.split(' ')[0]); if (sx !== 'u' && (sx === 'f') !== !!L.fem) bad.push(`name ${c.name} doesn't fit a ${L.fem ? 'woman' : 'man'}`);
  for (const k of ['skin', 'hair', 'top', 'pants', 'shoes']) if (!HEX.test(L[k] || '')) bad.push('bad colour ' + k);
  if (!(L.fem ? HAIR_F : HAIR_M).concat(['none', 'curly', 'buzz', 'bun', 'long', 'short']).includes(L.hairStyle)) bad.push('hair style ' + L.hairStyle);
  if (L.fem && L.hairStyle === 'none') bad.push('bald woman from the generator');
  if (L.height < (L.fem ? .87 : .94) || L.height > (L.fem ? 1.03 : 1.11)) bad.push('height out of range for sex');
  if (L.build < .8 || L.build > 1.3) bad.push('build out of range');
  if ((L.hair === '#8c8c8c' || L.hair === '#b9b6b0' || L.hair === '#6e6a66') && c.age < 40) bad.push('grey hair on a young person');
  if (L.uniform) bad.push('a uniform stored on the citizen (uniforms are put on for shifts, never baked into the file)');
  if (c.age < 17 || c.age > 95) bad.push('age');
  if (!c.her || !NM.HERITAGE[c.her]) bad.push('heritage');
  return bad; }
export const disposeBody = g => HB.disposeCitizen(g); // VITA-BUG-0094: bodies leaving the world free their own geometry and bone texture
export function makeHuman(look) {
  if (HB.ready()) return HB.makeCitizen(look);
  const g = new THREE.Group(); const L = look; const sk = mat(L.skin, .6), top = mat(L.top), pants = mat(L.pants), shoes = mat(L.shoes, .5), hair = mat(L.hair, .9);
  const hips = new THREE.Group(); hips.position.y = .92; g.add(hips);
  const legs = []; for (const s of [-1, 1]) { const hip = new THREE.Group(); hip.position.set(s * .1, 0, 0); hips.add(hip); const upper = limb(thighGeo, pants, -.22); hip.add(upper); const knee = new THREE.Group(); knee.position.y = -.45; hip.add(knee); const kj = new THREE.Mesh(sphGeo, pants); kj.scale.setScalar(.062); knee.add(kj); const lower = limb(shinGeo, pants, -.2); knee.add(lower); const shoe = new THREE.Mesh(boxGeo, shoes); shoe.scale.set(.11, .08, .25); shoe.position.set(0, -.43, .05); knee.add(shoe); legs.push({ hip, knee }); }
  const torso = new THREE.Group(); hips.add(torso);
  const coatM = L.coat ? mat(shade(L.top, -.25), .85) : top; const chest = new THREE.Mesh(torsoGeo, coatM); chest.castShadow = true; chest.position.y = .3; chest.scale.set((L.fem ? .92 : 1.06) * L.build, 1, .68 * L.build); torso.add(chest);
  if (L.coat) { const sk2 = new THREE.Mesh(skirtGeo, coatM); sk2.position.y = -.12; sk2.scale.set((L.fem ? .95 : 1.05) * L.build, 1, .72 * L.build); sk2.castShadow = true; torso.add(sk2); const col = new THREE.Mesh(new THREE.TorusGeometry(.07, .025, 6, 14), coatM); col.rotation.x = Math.PI / 2; col.position.y = .64; torso.add(col); }
  const pelvis = cap(.14, .12, pants); pelvis.position.y = .05; pelvis.scale.z = .11; torso.add(pelvis);
  const neck = cap(.05, .08, sk); neck.position.y = .6; torso.add(neck);
  const head = new THREE.Group(); head.position.y = .74; torso.add(head);
  const skull = new THREE.Mesh(headGeo, sk); skull.scale.set(.98, 1, 1.08); skull.castShadow = true; head.add(skull); for (const s2 of [-1, 1]) { const ear = new THREE.Mesh(sphGeo, sk); ear.scale.set(.012, .025, .018); ear.position.set(s2 * .097, .01, 0); head.add(ear); const brow = new THREE.Mesh(boxGeo, hair); brow.scale.set(.035, .007, .01); brow.position.set(s2 * .036, .045, .104); brow.rotation.z = s2 * -.12; head.add(brow); }
  for (const s of [-1, 1]) { const eye = new THREE.Mesh(sphGeo, mat('#1a1410', .3)); eye.scale.setScalar(.014); eye.position.set(s * .036, .02, .1); head.add(eye); }
  const nose = new THREE.Mesh(sphGeo, sk); nose.scale.set(.016, .025, .02); nose.position.set(0, -.012, .112); head.add(nose);
  if (L.hairStyle !== 'none') { const hc = new THREE.Mesh(sphGeo, hair); const st = L.hairStyle; hc.scale.set(.108, st === 'buzz' ? .1 : .11, .118); hc.position.set(0, st === 'buzz' ? .022 : .035, -.01); head.add(hc);
    if (st === 'long') { const back = new THREE.Mesh(boxGeo, hair); back.scale.set(.2, .26, .07); back.position.set(0, -.1, -.08); head.add(back); }
    if (st === 'bun') { const b = new THREE.Mesh(sphGeo, hair); b.scale.setScalar(.06); b.position.set(0, .1, -.1); head.add(b); }
    if (st === 'curly') { hc.scale.set(.13, .13, .13); hc.position.y = .05; } }
  const arms = []; for (const s of [-1, 1]) { const sh = new THREE.Group(); sh.position.set(s * (L.fem ? .2 : .23) * L.build, .5, 0); torso.add(sh); const ball = new THREE.Mesh(sphGeo, coatM); ball.scale.set(.06 * L.build, .055, .055 * L.build); ball.position.set(-s * .015, -.01, 0); sh.add(ball); const ua = limb(uarmGeo, coatM, -.16); ua.scale.x = ua.scale.z = L.build; sh.add(ua); const el = new THREE.Group(); el.position.y = -.32; sh.add(el); const fa = limb(farmGeo, L.coat ? coatM : sk, -.14); el.add(fa); const hand = new THREE.Mesh(sphGeo, sk); hand.scale.set(.036, .05, .028); hand.position.y = -.3; el.add(hand); arms.push({ sh, el }); }
  g.scale.setScalar(L.height); g.rotation.order = 'YXZ'; g.userData.rig = { hips, legs, arms, torso, head, chest };
  return g;
}
function shade(hex, a) { const c = new THREE.Color(hex); c.offsetHSL(0, 0, a); return '#' + c.getHexString(); }
// ---------- Animation ----------
// Locomotion is procedural (gait driven by speed); timed actions (punch, flinch) layer on top;
// knockdowns are a small physical model (thrown body with gravity, tumble, bounce, slide, lie, get up).
const clamp01 = u => u < 0 ? 0 : u > 1 ? 1 : u;
const ease = u => { u = clamp01(u); return u * u * (3 - 2 * u); };
const lerp = (a, b, u) => a + (b - a) * u;
// radians of gait phase per second: cadence rises with speed but sub-linearly, so strides lengthen when running
export const gaitRate = spd => spd < .05 ? 0 : 4.6 + spd * 1.55;
const ACT_DUR = { punch: .42, flinch: .55, shove: .5 };
// motion-captured versions of the timed actions: [clip, playback speed]
const ACT_CLIPS = { punch: [['Punching', 1.5], ['Cross_Punch', 1.9], ['Hook_Punch', 2.0]], flinch: [['Head_Hit', 1.3], ['Hit_To_Body', 1.2]], shove: [['Cross_Punch', 1.9]],
  kick: [['Mma_Roundhouse_Kick', 1.2], ['Side_Kick', 1.2]], reload: [['Reloading', 1.4]], wave: [['Waving', 1]], shrug: [['Shrugging', 1.2]], door: [['Open_Door_Outwards', 1.6]] };
export function playAct(g, kind, dur) { g.userData.act = { kind, t: 0, dur: dur || ACT_DUR[kind] || .5 };
  const opts = ACT_CLIPS[kind]; if (opts && g.userData.rig && g.userData.rig.skinned) { const [clip, sp] = opts[(Math.random() * opts.length) | 0]; if (AN.play(g, clip, { speed: sp, mask: kind === 'reload' ? 'upper' : null })) g.userData.act.clip = true; } }
// the looping clip that suits a pose when standing still
const BASE_CLIP = { fight: 'Fighting_Idle', aim: 'Idle', aim2: 'Rifle_Aiming_Idle', phone: 'Texting_While_Standing', sit: 'Sitting_Idle', drive: 'Driving', talk: 'Talking', carry: 'Box_Idle' };
export function busy(g) { return !!(g.userData.act || g.userData.ko); }

// kneeling beside someone on the ground (paramedics, a friend checking on them): no capture clip for it, so it's posed
function kneel(R) { R.hips.position.y = .5; R.hips.rotation.set(0, 0, 0); R.torso.rotation.set(.45, 0, 0); R.head.rotation.set(.35, 0, 0);
  R.legs[0].hip.rotation.x = -1.45; R.legs[0].knee.rotation.x = 1.55; R.legs[1].hip.rotation.x = .05; R.legs[1].knee.rotation.x = 1.6;
  R.arms.forEach((a, i) => { a.sh.rotation.x = -.95 + Math.sin(performance.now() / 300 + i) * .12; a.sh.rotation.z = (i ? -1 : 1) * .12; a.el.rotation.x = -.5; }); }
export function animateHuman(g, phase, speed, dt, pose) {
  const R = g.userData.rig; if (!R) return; const now = performance.now() / 1000 + g.id * .37;
  // skinned citizens move with motion capture; the knockdown model below still throws and lays the body
  if (R.skinned && !g.userData.noClips && AN.drive(g, dt, pose === 'sit' ? 0 : speed, BASE_CLIP[pose] || 'Idle')) { R.hips.rotation.set(0, 0, 0);
    const act = g.userData.act; if (act) { act.t += dt; if (act.t >= act.dur) g.userData.act = null; }
    if ((pose === 'aim' || pose === 'aim2') && g.userData.gun) poseGun(g, g.userData.aimPitch || 0);
    if (pose === 'kneel' && !g.userData.ko) kneel(R); if (g.userData.ko) koPose(g, R); return; }
  if (pose === 'kneel') return kneel(R);
  if (pose === 'sit') { R.hips.position.y = .5; R.hips.rotation.set(0, 0, 0); R.torso.rotation.set(.05, 0, 0); R.legs.forEach(l => { l.hip.rotation.x = -1.5; l.knee.rotation.x = 1.5; }); R.arms.forEach(a => { a.sh.rotation.x = -.4; a.sh.rotation.z = 0; a.el.rotation.x = -.6; }); R.head.rotation.set(0, Math.sin(now * .3) * .25, 0); return; }
  const A = Math.min(.78, speed * .135), run = clamp01((speed - 3.6) / 2.4);
  // legs: hip swing; knee folds during the swing phase (peaks as the leg passes under the body), slight flex in stance
  for (let i = 0; i < 2; i++) { const l = R.legs[i], f = phase + i * Math.PI, s = Math.sin(f), c = Math.cos(f);
    l.hip.rotation.x = -s * A - run * .1; l.hip.rotation.z = 0; l.knee.rotation.x = .04 + A * .1 + Math.max(0, c) * A * (1.45 + run * 1.3); }
  // pelvis: bob (high at mid-stance), yaw toward the forward leg, small drop on the swing side; idle weight shift
  const idle = 1 - clamp01(speed / .6);
  R.hips.position.y = .92 - A * .03 - run * .05 + Math.cos(2 * phase) * .022 * A * (1 + run);
  R.hips.rotation.set(0, Math.sin(phase) * .14 * A, Math.cos(phase) * .035 * A + Math.sin(now * .45) * .018 * idle);
  // torso counter-rotates; leans into speed; head stays level
  R.torso.rotation.set(.03 + A * .1 + run * .17, -Math.sin(phase) * .24 * A, -Math.cos(phase) * .02 * A);
  R.head.rotation.set(-R.torso.rotation.x * .7 + Math.sin(now * .7) * .02 * idle, Math.sin(now * .23) * .18 * idle, 0);
  R.chest.position.y = .3 + Math.sin(now * 1.6) * .004;
  // arms swing opposite to legs; elbows fold more when running
  for (let i = 0; i < 2; i++) { const a = R.arms[i]; a.sh.rotation.x = Math.sin(phase + i * Math.PI) * A * (.95 - run * .25) - run * .15; a.sh.rotation.y = 0;
    a.sh.rotation.z = (i ? 1 : -1) * (.07 + run * .05); a.el.rotation.x = -(.14 + A * .45 + run * 1.05); }
  if (pose === 'fight') { // squared up: fists by the face, knees soft, light bounce
    const b = Math.sin(now * 7) * .02; R.hips.position.y = .87 + b; R.legs[0].hip.rotation.x = -.28; R.legs[0].knee.rotation.x = .3; R.legs[1].hip.rotation.x = .22; R.legs[1].knee.rotation.x = .28;
    R.torso.rotation.set(.14, .25, 0); R.arms.forEach((a, i) => { a.sh.rotation.x = -.95 - i * .2; a.sh.rotation.z = (i ? -1 : 1) * .25; a.el.rotation.x = -2.05; }); }
  if (pose === 'aim' || pose === 'aim2') { // gun up: shooting arm straight out at shoulder height, support hand in; long guns tuck in
    const a = R.arms[0], b = R.arms[1]; a.sh.rotation.set(-1.5, 0, .06); a.el.rotation.x = -.04; R.torso.rotation.y = pose === 'aim2' ? .18 : .08;
    if (pose === 'aim2') { b.sh.rotation.set(-1.35, 0, -.5); b.el.rotation.x = -.55; } else { b.sh.rotation.set(-1.38, 0, -.42); b.el.rotation.x = -.3; } R.head.rotation.x = 0; if (g.userData.gun) poseGun(g, g.userData.aimPitch || 0); }
  if (pose === 'phone') { R.arms[1].sh.rotation.x = -.5; R.arms[1].el.rotation.x = -1.9; R.arms[1].sh.rotation.z = -.25; R.head.rotation.x = .35; }
  // ---- timed actions ----
  const act = g.userData.act;
  if (act) { act.t += dt; const u = act.t / act.dur;
    if (u >= 1) g.userData.act = null;
    else if (act.kind === 'punch') { // wind-up → strike → recover, with hips and shoulders driving the blow
      const w = u < .32 ? ease(u / .32) : 1, k = ease((u - .32) / .16), rec = ease((u - .58) / .42), on = 1 - rec;
      const ra = R.arms[1], la = R.arms[0];
      ra.sh.rotation.x = lerp(ra.sh.rotation.x, lerp(lerp(0, .45, w), -1.62, k), on); ra.el.rotation.x = lerp(ra.el.rotation.x, lerp(lerp(-.3, -2.1, w), -.06, k), on); ra.sh.rotation.z = lerp(ra.sh.rotation.z, -.22 * k, on);
      la.sh.rotation.x = lerp(la.sh.rotation.x, -.95, on); la.el.rotation.x = lerp(la.el.rotation.x, -2.05, on); la.sh.rotation.z = lerp(la.sh.rotation.z, .25, on);
      R.torso.rotation.y = lerp(R.torso.rotation.y, lerp(.35 * w, -.5, k), on); R.torso.rotation.x = lerp(R.torso.rotation.x, .1 + .14 * k, on); R.hips.rotation.y = lerp(R.hips.rotation.y, -.25 * k, on);
      R.legs[0].hip.rotation.x = lerp(R.legs[0].hip.rotation.x, -.3, on); R.legs[0].knee.rotation.x = lerp(R.legs[0].knee.rotation.x, .25, on); R.legs[1].hip.rotation.x = lerp(R.legs[1].hip.rotation.x, .25, on); R.legs[1].knee.rotation.x = lerp(R.legs[1].knee.rotation.x, .18, on);
      R.hips.position.y = lerp(R.hips.position.y, .88, on); }
    else if (act.kind === 'flinch') { // head snaps back, torso twists away, hands come up late
      const e = u < .14 ? ease(u / .14) : 1 - ease((u - .14) / .86), h = ease(u / .3) * (1 - ease((u - .5) / .5));
      R.head.rotation.x -= .55 * e; R.head.rotation.y += .35 * e; R.torso.rotation.x -= .32 * e; R.torso.rotation.y += .3 * e; R.hips.position.y -= .05 * e;
      R.arms.forEach((a, i) => { a.sh.rotation.x = lerp(a.sh.rotation.x, -1.05 + i * .2, h); a.el.rotation.x = lerp(a.el.rotation.x, -1.9, h); a.sh.rotation.z = lerp(a.sh.rotation.z, (i ? -1 : 1) * .2, h); });
      R.legs[1].hip.rotation.x = lerp(R.legs[1].hip.rotation.x, .3, e); R.legs[1].knee.rotation.x += .2 * e; }
  }
  // ---- knockdown overrides everything ----
  if (g.userData.ko) koPose(g, R);
}
function koPose(g, R) {
  const ko = g.userData.ko;
  let w = 1; if (ko.phase === 'up') w = 1 - ease(ko.upU * 1.25);
  const set = (o, k, v) => { o[k] = lerp(o[k], v, w); };
  if (ko.phase === 'air') { const f = ko.t * 13; // limbs flail while airborne
    R.arms.forEach((a, i) => { set(a.sh.rotation, 'x', -1.6 + Math.sin(f + i * 2) * .6); set(a.sh.rotation, 'z', (i ? -1 : 1) * (1.1 + Math.sin(f * .7 + i) * .4)); set(a.el.rotation, 'x', -.7); });
    R.legs.forEach((l, i) => { set(l.hip.rotation, 'x', -.5 + Math.sin(f + i * 3) * .5); set(l.knee.rotation, 'x', .9); });
    set(R.torso.rotation, 'x', -.2); set(R.head.rotation, 'x', -.4); }
  else { // lying: arms splayed, one knee up, head turned
    const sd = ko.side; R.arms.forEach((a, i) => { set(a.sh.rotation, 'x', i ? -.35 : -2.2); set(a.sh.rotation, 'z', (i ? -1 : 1) * (i ? .9 : .35)); set(a.el.rotation, 'x', i ? -.25 : -.9); });
    set(R.legs[0].hip.rotation, 'x', -.15); set(R.legs[0].knee.rotation, 'x', .15); set(R.legs[1].hip.rotation, 'x', -.55); set(R.legs[1].knee.rotation, 'x', 1.0);
    set(R.torso.rotation, 'x', 0); set(R.torso.rotation, 'y', .15 * sd); set(R.hips.position, 'y', .92); set(R.hips.rotation, 'y', 0); set(R.head.rotation, 'x', 0); set(R.head.rotation, 'y', .7 * sd);
    if (ko.phase === 'down' && !ko.stay) R.legs[1].knee.rotation.x += Math.sin(ko.t * 2) * .05; }
}

// knock a body over. o = { g } (walker, interior person, or the player). (vx,vz,vy) launch velocity in m/s.
// spin: tumble rate about the body's own left-right axis (negative = falls backward). stay: doesn't get back up.
export function knock(o, vx, vz, vy, opt = {}) { const g = o.g; g.rotation.order = 'YXZ'; const H = .95 * g.scale.y;
  o.ko = { cx: g.position.x, cy: g.position.y + H, cz: g.position.z, vx, vy, vz, H, base: g.position.y, tilt: 0, spin: opt.spin ?? -3.6, roll: 0, rollV: opt.rollV || 0,
    t: 0, phase: 'air', down: opt.down ?? 3.2, stay: !!opt.stay, upU: 0, side: Math.random() < .5 ? -1 : 1, bounced: false };
  g.userData.act = null; g.userData.ko = o.ko; }
const _kv = new THREE.Vector3();
// advance a knockdown; returns 'up' on the frame the body is back on its feet, otherwise the phase
export function stepKO(o, dt) { const k = o.ko, g = o.g; if (!k) return null; k.t += dt; const floor = k.base + .16 * g.scale.y;
  if (k.phase === 'air') { k.vy -= 9.8 * dt; k.cx += k.vx * dt; k.cz += k.vz * dt; k.cy += k.vy * dt; k.tilt += k.spin * dt; k.roll += k.rollV * dt;
    if (k.cy <= floor && k.vy < 0) { k.cy = floor;
      if (k.vy < -4.5 && !k.bounced) { k.vy *= -.28; k.vx *= .55; k.vz *= .55; k.spin *= .45; k.bounced = true; }
      else { k.phase = 'slide'; k.vy = 0; k.tilt = Math.atan2(Math.sin(k.tilt), Math.cos(k.tilt)); k.roll = Math.atan2(Math.sin(k.roll), Math.cos(k.roll)); k.lie = (Math.abs(k.tilt) < .15 ? Math.sign(k.spin || -1) : Math.sign(k.tilt)) * Math.PI / 2; } } }
  else if (k.phase === 'slide' || k.phase === 'down') { const fr = Math.exp(-7 * dt); k.vx *= fr; k.vz *= fr; k.cx += k.vx * dt; k.cz += k.vz * dt; k.cy = floor;
    const r = Math.min(1, dt * 9); k.tilt += (k.lie - k.tilt) * r; k.roll += (0 - k.roll) * r;
    if (k.phase === 'slide' && Math.hypot(k.vx, k.vz) < .25) { k.phase = 'down'; k.downT = 0; }
    if (k.phase === 'down') { k.downT += dt; if (!k.stay && k.downT > k.down) { k.phase = 'up'; k.upU = 0; } } }
  else if (k.phase === 'up') { k.upU = Math.min(1, k.upU + dt / 1.1); const e = ease(k.upU); k.tilt = k.lie * (1 - e); k.cy = lerp(floor, k.base + k.H, e);
    if (k.upU >= 1) { g.rotation.x = 0; g.rotation.z = 0; g.position.set(k.cx, k.base, k.cz); o.ko = null; g.userData.ko = null; return 'up'; } }
  // place the group so the hips (pivot) sit at the simulated centre of mass
  g.rotation.order = 'YXZ'; g.rotation.x = k.tilt; g.rotation.z = k.roll; _kv.set(0, k.H, 0).applyEuler(g.rotation);
  g.position.set(k.cx - _kv.x, k.cy - _kv.y, k.cz - _kv.z); return k.phase; }

// ---------- Cars ----------
export const CARS = [
  { id: 'civis', brand: 'Sakura', model: 'Sivic', type: 'sedan', price: 24500, tier: 1, top: 48 }, { id: 'camryon', brand: 'Tanaka', model: 'Camryon', type: 'sedan', price: 28900, tier: 1, top: 50 },
  { id: 'sonaris', brand: 'Koryo', model: 'Sonaris', type: 'sedan', price: 26400, tier: 1, top: 49 }, { id: 'silverline', brand: 'Liberty Motors', model: 'Silverline', type: 'pickup', price: 38500, tier: 1, top: 46 },
  { id: 'tukson', brand: 'Koryo', model: 'Tukson', type: 'suv', price: 29900, tier: 1, top: 47 }, { id: 'burlingo', brand: 'Rivière', model: 'Burlingo', type: 'hatch', price: 19800, tier: 0, top: 42 },
  { id: 'mustangale', brand: 'Hartford', model: 'Mustangale', type: 'sport', price: 41200, tier: 2, top: 62 }, { id: 'charge', brand: 'Anvil', model: 'Charge', type: 'sport', price: 39800, tier: 2, top: 64 },
  { id: 'sieben', brand: 'Kessler', model: 'Sieben', type: 'sedan', price: 92000, tier: 3, top: 66 }, { id: 'escala', brand: 'Alder', model: 'Escala', type: 'suv', price: 98000, tier: 3, top: 58 },
  { id: 'gtschwarz', brand: 'Wolff', model: 'GT Schwarz', type: 'sport', price: 138000, tier: 4, top: 78 }, { id: 'gale', brand: 'Torello', model: 'Gale', type: 'sport', price: 248000, tier: 4, top: 90 },
  { id: 'ampcross', brand: 'Ampere', model: 'AmpCross', type: 'suv', price: 52000, tier: 3, top: 63 }, { id: 'buzzvan', brand: 'Ampere', model: 'Buzzvan', type: 'van', price: 47000, tier: 2, top: 48 },
  { id: 'beater', brand: 'Hartford', model: 'Fairlane (1998)', type: 'sedan', price: 2900, tier: 0, top: 40 },
];
export const carById = id => CARS.find(c => c.id === id);
const DIM = { sedan: [1.85, 1.35, 4.7], hatch: [1.75, 1.45, 4.0], pickup: [2.0, 1.85, 5.5], suv: [1.95, 1.75, 4.9], sport: [1.9, 1.2, 4.5], van: [2.0, 2.1, 5.0] };
const CARCOL = [0xe8e8e8, 0x1a1a1a, 0x8c1c13, 0x1d3557, 0x6c757d, 0xb7b7a4, 0x2a9d8f, 0xf4a261, 0x3a5a40, 0x5e548e];
const PROF = { sedan: [.47, .2, .0, -.24, -.36], hatch: [.5, .22, .06, -.4, -.47], suv: [.55, .27, .16, -.45, -.48], van: [.5, .42, .33, -.48, -.49], pickup: [.55, .2, .07, -.07, -.09], sport: [.5, .12, -.04, -.22, -.42] };
const tireGeo = new THREE.CylinderGeometry(.36, .36, .26, 20).rotateZ(Math.PI / 2), rimGeo = new THREE.CylinderGeometry(.22, .22, .03, 14).rotateZ(Math.PI / 2);
const tireMat = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: .92 }), rimMat = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: .25, metalness: 1 });
const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0c1116, roughness: .04, metalness: .2, clearcoat: 1, reflectivity: 1 });
const trimMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: .6 });
const geoCache = new Map(), paintCache = new Map();
function carGeos(type) { if (geoCache.has(type)) return geoCache.get(type);
  const [w, h, l] = DIM[type] || DIM.sedan; const [hbF, wsF, rfF, rrF, rdF] = PROF[type] || PROF.sedan; const hb = .3 + (h - .3) * hbF;
  const fz = l * .32, rz = -l * .32, ar = .46, bot = .26;
  const sh = new THREE.Shape(); sh.moveTo(-l / 2 + .12, bot); sh.lineTo(rz - ar, bot); sh.absarc(rz, .36, ar, Math.PI, 0, true); sh.lineTo(fz - ar, bot); sh.absarc(fz, .36, ar, Math.PI, 0, true);
  sh.lineTo(l / 2 - .14, bot); sh.quadraticCurveTo(l / 2, bot, l / 2, bot + .2); sh.lineTo(l / 2 - .03, hb - .1); sh.quadraticCurveTo(l / 2 - .05, hb, l / 2 - .32, hb + .03);
  sh.lineTo(l * wsF, hb + .07); sh.lineTo(l * rdF, hb + .06); if (type !== 'pickup') { sh.lineTo(-l / 2 + .2, hb + .02); sh.quadraticCurveTo(-l / 2, hb, -l / 2, hb - .14); } else { sh.lineTo(l * rdF - .05, hb + .06); sh.lineTo(-l / 2, hb + .06); }
  sh.lineTo(-l / 2, bot + .2); sh.quadraticCurveTo(-l / 2, bot, -l / 2 + .12, bot);
  const ext = (shape, depth, bev) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bev, bevelSize: Math.min(bev, .08), bevelSegments: bev > .1 ? 5 : 3, curveSegments: 10 }); g.translate(0, 0, -depth / 2); g.rotateY(-Math.PI / 2); g.computeVertexNormals(); return g; };
  const body = ext(sh, w - .36, .18);
  const gh = new THREE.Shape(); gh.moveTo(l * wsF, hb + .04); gh.quadraticCurveTo(l * (wsF + rfF) / 2 + .1, h - .12, l * rfF, h - .03); gh.lineTo(l * rrF, h - .03); gh.quadraticCurveTo(l * rrF - .12, h - .2, l * rdF + .02, hb + .04); gh.closePath();
  const glass = ext(gh, w - .34, .05);
  const rf = new THREE.Shape(); rf.moveTo(l * rfF + .05, h - .07); rf.lineTo(l * rrF - .02, h - .07); rf.lineTo(l * rrF - .02, h); rf.lineTo(l * rfF + .05, h); rf.closePath(); const roof = ext(rf, w - .3, .04);
  // the cabin leans in toward the roof (tumblehome). Linear in height, so the flat side panels stay flat
  const lean = g => { const P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setX(i, P.getX(i) * (1 - .16 * Math.min(1, Math.max(0, (P.getY(i) - hb) / (h - hb))))); g.computeVertexNormals(); };
  lean(glass); lean(roof);
  const out = { body, glass, roof, hb, w, h, l, fz, rz }; geoCache.set(type, out); return out; }
export function makeCar(type, color) {
  const G = carGeos(type); const { w, h, l, hb } = G; const root = new THREE.Group(); const g = new THREE.Group(); root.add(g); // g = sprung chassis
  let paint = paintCache.get(color); if (!paint) { paint = new THREE.MeshPhysicalMaterial({ color, roughness: .32, metalness: .45, clearcoat: 1, clearcoatRoughness: .06 }); paintCache.set(color, paint); }
  const body = new THREE.Mesh(G.body, paint); body.castShadow = true; body.receiveShadow = true; g.add(body);
  const gl = new THREE.Mesh(G.glass, glassMat); gl.castShadow = true; g.add(gl); g.add(new THREE.Mesh(G.roof, paint));
  if (type === 'pickup') { for (const s of [-1, 1]) { const wall = new THREE.Mesh(boxGeo, paint); wall.scale.set(.08, .32, l * .4); wall.position.set(s * (w / 2 - .06), hb + .2, -l * .29); g.add(wall); } }
  const grille = new THREE.Mesh(boxGeo, trimMat); grille.scale.set(w * .55, .16, .06); grille.position.set(0, .48, l / 2 + .05); g.add(grille);
  for (const z of [l / 2 + .04, -l / 2 - .04]) { const bump = new THREE.Mesh(boxGeo, trimMat); bump.scale.set(w * .92, .12, .08); bump.position.set(0, .3, z); g.add(bump); }
  const wheels = []; for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const wh = new THREE.Mesh(tireGeo, tireMat); wh.position.set(sx * (w / 2 - .14), .36, sz > 0 ? G.fz : G.rz); const rim = new THREE.Mesh(rimGeo, rimMat); rim.position.x = sx * .13; wh.add(rim); wh.castShadow = true; root.add(wh); wheels.push(wh); }
  const hl = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3d0, emissiveIntensity: .2, roughness: .1 }), tl = new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff1a1a, emissiveIntensity: .3, roughness: .2 });
  for (const s of [-1, 1]) { const a = new THREE.Mesh(boxGeo, hl); a.scale.set(.4, .11, .06); a.position.set(s * w * .32, hb - .14, l / 2 - .01); g.add(a); const b = new THREE.Mesh(boxGeo, tl); b.scale.set(.42, .1, .06); b.position.set(s * w * .32, hb - .12, -l / 2 + .01); g.add(b); }
  const mirror = new THREE.Mesh(boxGeo, paint); for (const s of [-1, 1]) { const m = mirror.clone(); m.scale.set(.18, .1, .12); m.position.set(s * (w / 2 + .03), hb + .12, l * (PROF[type] || PROF.sedan)[1] - .1); g.add(m); }
  root.userData = { wheels, len: l, wid: w, hl, tl, body: g, wb: G.fz - G.rz, ht: h, hb }; return root;
}
// SPD patrol car: black-and-white doors, push bar, roof light bar (lamps flash when responding)
const lbRed = () => new THREE.MeshBasicMaterial({ color: 0x3a0606 }), lbBlue = () => new THREE.MeshBasicMaterial({ color: 0x06123a });
export function policeLivery(root) { const u = root.userData, g = u.body, w = u.wid, l = u.len;
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f2f0, roughness: .35, metalness: .2 }); for (const s of [-1, 1]) { const door = new THREE.Mesh(boxGeo, white); door.scale.set(.02, .42, l * .42); door.position.set(s * (w / 2 + .005), u.hb - .3, l * .02); g.add(door); }
  const roofW = new THREE.Mesh(boxGeo, white); roofW.scale.set(w * .62, .02, l * .2); roofW.position.set(0, u.ht + .005, -l * .06); g.add(roofW);
  const base = new THREE.Mesh(boxGeo, trimMat); base.scale.set(w * .74, .07, .24); base.position.set(0, u.ht + .045, l * .02); g.add(base);
  const r = lbRed(), b = lbBlue(); const lr = new THREE.Mesh(boxGeo, r); lr.scale.set(w * .34, .08, .2); lr.position.set(-w * .19, u.ht + .1, l * .02); g.add(lr); const lb = new THREE.Mesh(boxGeo, b); lb.scale.set(w * .34, .08, .2); lb.position.set(w * .19, u.ht + .1, l * .02); g.add(lb);
  const push = new THREE.Mesh(boxGeo, trimMat); push.scale.set(w * .6, .3, .08); push.position.set(0, .5, l / 2 + .14); g.add(push);
  u.bar = { r, b }; u.police = true; return root; }
// an ambulance: white van, red stripe, light bar, box body (EMS); the Medical Examiner's van is plain and dark
export function emsLivery(root, coroner = false) { const u = root.userData, g = u.body, w = u.wid, l = u.len;
  const stripe = new THREE.MeshStandardMaterial({ color: coroner ? 0x3a3f46 : 0xc0161c, roughness: .5 }); for (const s of [-1, 1]) { const m = new THREE.Mesh(boxGeo, stripe); m.scale.set(.02, .16, l * .9); m.position.set(s * (w / 2 + .006), u.hb - .2, 0); g.add(m); }
  if (coroner) { u.coroner = true; return root; }
  const box = new THREE.Mesh(boxGeo, new THREE.MeshStandardMaterial({ color: 0xf4f4f2, roughness: .4 })); box.scale.set(w * 1.02, .32, l * .5); box.position.set(0, u.ht - .02, -l * .2); g.add(box);
  const r = lbRed(), b = lbBlue(); const lr = new THREE.Mesh(boxGeo, r); lr.scale.set(w * .36, .09, .2); lr.position.set(-w * .2, u.ht + .19, l * .08); g.add(lr); const lb = new THREE.Mesh(boxGeo, r === b ? b : lbRed()); lb.scale.set(w * .36, .09, .2); lb.position.set(w * .2, u.ht + .19, l * .08); g.add(lb);
  u.bar = { r, b: lb.material }; u.ems = true; return root; }
export function policeLights(root, on, t) { const bar = root.userData.bar; if (!bar) return; const ph = on ? ((t * 7) | 0) % 4 : -1;
  bar.r.color.setHex(ph === 0 || ph === 1 ? 0xff2020 : 0x3a0606); bar.b.color.setHex(ph === 2 || ph === 3 ? 0x2a5cff : 0x06123a); }
export const EMS_LOOK = { uniform: true, top: '#e9edf2', pants: '#1b2433', shoes: '#0c0c0c', coat: false };
export const ME_LOOK = { uniform: true, top: '#3a3f46', pants: '#22262c', shoes: '#0c0c0c', coat: false };
export const COP_LOOK = { uniform: true, top: '#1c2b48', pants: '#161e31', shoes: '#0c0c0c', coat: false };
// sprung-body motion: pitch under braking/acceleration, roll in corners, a little bounce. a = {long, lat} accel (m/s²)
export function carSuspension(m, along, alat, dt) { const u = m.userData, s = u.susp || (u.susp = { p: 0, r: 0, vp: 0, vr: 0, h: 0, vh: 0 });
  const tp = Math.max(-.06, Math.min(.06, -along * .0075)), tr = Math.max(-.07, Math.min(.07, alat * .0085)); const k = 70, c = 11; // underdamped spring → a soft settle, not a snap
  s.vp += ((tp - s.p) * k - s.vp * c) * dt; s.p += s.vp * dt; s.vr += ((tr - s.r) * k - s.vr * c) * dt; s.r += s.vr * dt; s.vh += (-s.h * 90 - s.vh * 10) * dt; s.h += s.vh * dt;
  u.body.rotation.set(s.p, 0, s.r); u.body.position.y = s.h; }
export function bumpCar(m, amt) { const s = m.userData.susp; if (s) { s.vh -= amt; s.vp += (Math.random() - .5) * amt * 2; } }

// ---------- Citizens ----------
export const PROFILES = ['Peacemaker', 'Avoider', 'Talker', 'Hothead', 'Bruiser', 'Schemer', 'Stoic', 'Protector', 'Bolter', 'Wildcard'];
export const TRAITS = ['Ambitious', 'Loyal', 'Hot-Headed', 'Patient', 'Charmer', 'Loner', 'Bookish', 'Athletic', 'Creative', 'Practical', 'Rebellious', 'Cautious', 'Generous', 'Stubborn', 'Honest', 'Sly'];
const JOBNAME = { fastfood: 'crew', diner: 'server', bodega: 'clerk', grocery: 'cashier', cafe: 'barista', bar: 'bartender', club: 'bouncer', gym: 'trainer', barber: 'barber', clothing: 'sales associate', pawn: 'pawnbroker', liquor: 'clerk', dispensary: 'budtender', gas: 'attendant', dealer: 'salesperson', gunstore: 'counter clerk', office: 'analyst', hospital: 'nurse', clinic: 'medic', precinct: 'officer', courthouse: 'clerk', shelter: 'caseworker', college: 'instructor', range: 'range officer', port: 'dockworker', jail: 'guard', stadium: 'usher', warehouse: 'warehouse worker' };
export const citizens = [];
// citizens by home neighbourhood (8 x 8 cell buckets), so the people on a street mostly live nearby
let homeB = null; function localCitizens(r, c) { if (!homeB) { homeB = new Map(); for (const cc of citizens) { const h = M.lots[cc.home]; const k = (h.r >> 3) + ',' + (h.c >> 3); if (!homeB.has(k)) homeB.set(k, []); homeB.get(k).push(cc); } }
  const out = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const cc of homeB.get(((r >> 3) + i) + ',' + ((c >> 3) + j)) || []) if (M.lots[cc.home].r === undefined || Math.abs(M.lots[cc.home].r - r) + Math.abs(M.lots[cc.home].c - c) <= 12) out.push(cc); return out; }
export function resetLocal() { homeB = null; }
export function genPopulation(count = 1400) {
  SHELTER = M.lots.find(L => L.type === 'shelter') || null;
  const homes = M.lots.filter(L => L.kind === 'res'), works = M.lots.filter(L => L.kind !== 'res'); const wb = new Map(); for (const L of works) { const k = (L.r >> 3) + ',' + (L.c >> 3); if (!wb.has(k)) wb.set(k, []); wb.get(k).push(L); }
  for (let i = 0; i < count; i++) {
    const r = rng(hash2(i, 4242)); const home = homes[(r() * homes.length) | 0]; const w = ZW(home.zone);
    // a working city skews young: ~45% 17-34, ~33% 35-54, ~15% 55-69, ~7% 70+
    const ar = r(), age = ar < .45 ? 17 + (r() * 18 | 0) : ar < .78 ? 35 + (r() * 20 | 0) : ar < .93 ? 55 + (r() * 15 | 0) : 70 + (r() * 16 | 0); let work = null;
    // all walks of life: not everybody has a job — students, the out-of-work, gig drivers, people who hustle, the unhoused
    const r2 = rng(hash2(i, 977)), poor = w < .35; let role = 'worker';
    if (age >= 67) role = 'retired'; else if (age <= 22 && r2() < .5) role = 'student';
    else { const y = r2(), pH = poor ? .015 : .004, pX = poor ? .06 : .015, pU = poor ? .14 : .07, pG = .08;
      role = y < pH ? 'unhoused' : y < pH + pX ? 'hustler' : y < pH + pX + pU ? 'unemployed' : y < pH + pX + pU + pG ? 'gig' : 'worker'; }
    if (role === 'worker') { const near = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const L of wb.get(((home.r >> 3) + i) + ',' + ((home.c >> 3) + j)) || []) if (Math.abs(L.r - home.r) + Math.abs(L.c - home.c) < 9) near.push(L); const pool = near.length ? near : works; work = pool[(r() * pool.length) | 0]; }
    const t1 = TRAITS[(r() * 16) | 0]; let t2 = TRAITS[(r() * 16) | 0]; if (t2 === t1) t2 = TRAITS[(TRAITS.indexOf(t1) + 5) % 16];
    // identity: heritage → sex → look; the name is given once households are formed (they share surnames)
    const gray = age >= 58 && r() < Math.min(.85, (age - 50) / 25), grayCol = gray ? (r() < .5 ? '#8c8c8c' : '#b9b6b0') : null; // (same draws as before, so roles and shifts stay put)
    const ri = rng(hash2(i, 5150)), her = NM.pickHeritage(ri), fem = ri() < .5;
    citizens.push({ id: i, name: '', her, age, look: citizenLook(i, her, fem, age, w, grayCol), home: role === 'unhoused' && SHELTER ? SHELTER.id : home.id, role, work: work ? work.id : -1, job: work ? (JOBNAME[work.type] || 'staff') : { retired: 'retired', student: 'student', gig: ['drives for Drift', 'drives for Drift', 'freelancer', 'freelancer', age < 40 ? 'model' : 'freelancer', age < 50 ? 'actor, between roles' : 'freelancer'][(r2() * 6) | 0], unhoused: 'no fixed address' }[role] || 'between jobs',
      shift: 7 + ((r() * 10) | 0), traits: [t1, t2], profile: PROFILES[(r() * 10) | 0], wealth: w, aff: 0, trust: 0, met: false, mem: [], status: 'single', partner: -1, grudge: 0, alive: true, num: false });
  }
  // some people own the places they work: a neighbourhood shop has a real owner you can meet (and buy it from)
  { const R = rng(31337); const cand = citizens.filter(c => c.age >= 28 && (c.role === 'worker' || c.role === 'retired' && c.age < 75));
    let own = 0; for (const L of M.lots) { if (L.kind !== 'biz' || R() > .022 || L.owner != null || own >= 140) continue; const hl = (c) => M.lots[c.home]; let best = null;
      for (let k = 0; k < 40; k++) { const c = cand[(R() * cand.length) | 0]; if (c.role === 'owner') continue; const h = hl(c); if (Math.abs(h.r - L.r) + Math.abs(h.c - L.c) < 14) { best = c; break; } }
      if (best) { best.role = 'owner'; best.work = L.id; best.job = 'owner'; best.shift = 8 + (best.id % 3); L.owner = best.id; own++; } } }
  // a few couples
  for (let i = 0; i < count; i += 9) { const a = citizens[i], b = citizens[i + 4]; if (a && b && Math.abs(a.age - b.age) < 12) { a.status = b.status = 'married'; a.partner = b.id; b.partner = a.id; b.home = a.home; } }
  // families: some young adults still live with a parent — same home, same heritage, a face that echoes theirs
  { const R = rng(4711); const byZone = new Map(); for (const c of citizens) { const z = M.lots[c.home].zone; if (!byZone.has(z)) byZone.set(z, []); byZone.get(z).push(c); }
    for (const c of citizens) { if (c.age > 23 || c.role === 'unhoused' || c.status !== 'single' || R() > .35) continue; const pool = byZone.get(M.lots[c.home].zone) || [];
      for (let k = 0; k < 25; k++) { const p = pool[(R() * pool.length) | 0]; if (!p || p === c || p.role === 'unhoused' || p.age < c.age + 18 || p.age > c.age + 40 || (p.kin && p.kin.some(q => q.rel === 'child'))) continue;
        c.home = p.home; c.her = p.her; c.look = citizenLook(c.id, p.her, c.look.fem, c.age, c.wealth, null, p.look.seed); c.kin = [{ id: p.id, rel: 'parent' }]; (p.kin = p.kin || []).push({ id: c.id, rel: 'child' }); break; } } }
  // names last, so households can share a surname; no two unrelated people share a full name
  { const book = new NM.NameBook(); const sur = n => n.split(' ').slice(-1)[0];
    const order = [...citizens.filter(c => !(c.kin && c.kin.some(q => q.rel === 'parent'))), ...citizens.filter(c => c.kin && c.kin.some(q => q.rel === 'parent'))]; // parents before their children
    for (const c of order) { const r = rng(hash2(c.id, 7331)); const par = c.kin && c.kin.find(q => q.rel === 'parent'); const pt = c.partner >= 0 ? citizens[c.partner] : null;
      const shared = par && citizens[par.id].name ? sur(citizens[par.id].name) : pt && pt.name && r() < .6 ? sur(pt.name) : null; c.name = book.make(r, c.her, !!c.look.fem, shared); } }
  // uniqueness pass (§34): no two people in the same neighbourhood share a visible look — a clash re-rolls the wardrobe
  { const seen = new Map(), sig = L => [L.skin, L.hair, L.hairStyle, L.top, L.pants, !!L.coat, !!L.fem].join('|');
    for (const c of citizens) { const h = M.lots[c.home], k = (h.r >> 3) + ',' + (h.c >> 3); if (!seen.has(k)) seen.set(k, new Set()); const set = seen.get(k);
      for (let t = 0; t < 12 && set.has(sig(c.look)); t++) { const r = rng(hash2(c.id, 9001 + t)); const pal = c.age < 30 ? BRIGHT : MUTED; c.look.top = pal[(r() * pal.length) | 0]; c.look.pants = PANTS[(r() * PANTS.length) | 0]; c.look.coat = r() < .5; }
      set.add(sig(c.look)); } }
  // the civic rosters are staffed at generation, from people who live in the city — never drafted at runtime:
  // each precinct gets its officers, each hospital its nurses and ambulance crews (§34: role characters are citizens)
  { const R = rng(9119); const free = c => c.role === 'worker' && c.age >= 22 && c.age <= 58 && !(c.kin && c.kin.some(q => q.rel === 'parent'));
    const staff = (L, n, job) => { const near = citizens.filter(c => free(c) && c.job !== 'officer' && c.job !== 'paramedic' && c.job !== 'nurse' && Math.abs(M.lots[c.home].r - L.r) + Math.abs(M.lots[c.home].c - L.c) < 60);
      for (let k = 0; k < n && near.length; k++) { const c = near.splice((R() * near.length) | 0, 1)[0]; c.work = L.id; c.job = typeof job === 'function' ? job(k) : job; c.shift = [7, 11, 15][k % 3]; /* schedules don't wrap midnight yet */ } };
    for (const L of M.lots) if (L.type === 'precinct') staff(L, 9, 'officer');
    for (const L of M.lots) if (L.type === 'hospital') staff(L, 10, k => k % 2 ? 'nurse' : 'paramedic');
    for (const L of M.lots) if (L.type === 'clinic') staff(L, 3, k => k ? 'medic' : 'paramedic'); }
}
const ZW = z => M.ZONES[z].wealth; let SHELTER = null;
// where is this citizen at this hour? 'home' | 'work' | 'out' | 'leisure'
export function citizenState(c, hour, day) {
  if (!c.alive) return 'gone'; if (c.jailed) return 'jail';
  if (c.health) { const hs = c.health.state; // the body's state comes before the timetable (life.js)
    if (hs === 'hospital') return 'hospital'; if (['down', 'out', 'critical', 'care', 'transport'].includes(hs)) return 'down'; if (hs === 'severe' || hs === 'recovering' || (c.duty && c.duty.state === 'injured')) return 'home'; }
  const role = c.role || 'worker', h = (hour + c.id * .37) % 4, wd = (day + 6) % 7, wk = wd !== 0 && wd !== 6; // wd: 0 Sunday .. 6 Saturday (sim.dateOf)
  if (role === 'hustler') { if (hour >= 4 && hour < 11.5) return 'home'; return h < 3.3 ? 'out' : 'home'; } // late nights, late mornings
  if (role === 'unhoused') return hour >= 21.5 || hour < 7 ? 'home' : 'out'; // the shelter at night, the street all day
  // nightlife: under-35s stay out on Friday and Saturday nights (home from 1:30-2:30) and go to bed later on weeknights
  const owl = c.age >= 18 && c.age < 35, fri = (wd === 5 || wd === 6) && hour >= 20 || (wd === 6 || wd === 0) && hour < 3;
  if (owl && fri && role !== 'unhoused') { if (hour >= 20 || hour < 1.5 + (c.id % 3) * .5) return h < 2.6 ? 'leisure' : 'home'; return 'home'; }
  if (owl && hour >= 22 && role !== 'hustler' && role !== 'unhoused') return h < 1.3 ? 'leisure' : 'home'; // a weeknight: some are still out
  const sleep = hour >= (owl ? 23.75 : c.age >= 60 ? 22 : 23) || hour < 6.5 + (c.id % 3) * .5 + (owl && !wk ? 2 : 0); if (sleep) return 'home';
  if (role === 'student' && wk) { if (hour >= 8 && hour < 15) return 'work'; if (hour >= 15 && hour < 19) return h < 2.8 ? 'out' : 'home'; }
  if (role === 'gig' && hour >= 9 && hour < 20) return h < 3.2 ? 'out' : 'home';
  if (role === 'unemployed' && hour >= 9 && hour < 20) return h < 2.8 ? 'out' : 'home';
  if (role === 'owner' && day % 7 !== (c.id % 7)) { const s0 = c.shift; if (hour >= s0 + 4 && hour < s0 + 4.6) return 'out'; if (hour >= s0 && hour < s0 + 10) return 'work'; }
  if (c.work >= 0 && day % 7 !== (c.id % 7)) { const s0 = c.shift; // a working day: the commute and the lunch break happen on the street
    if ((hour >= s0 - .75 && hour < s0) || (hour >= s0 + 8 && hour < s0 + 8.75) || (hour >= s0 + 3.6 && hour < s0 + 4.3)) return 'out';
    if (hour >= s0 && hour < s0 + 8) return 'work'; }
  if (hour >= 17 && h < 1.2) return 'leisure';
  return h < (c.age >= 67 ? 1.2 : 2.2) ? 'out' : 'home';
}
export function workersAt(lotId, hour, day) { return citizens.filter(c => c.work === lotId && citizenState(c, hour, day) === 'work'); }
// Who works here right now (Phase 4, VITA-BUG-0084). The roster on shift; else one of the roster covering; else — a business
// generated with nobody on its books — one local person out of work is hired for good: the same person on every visit, and
// their own record (job, workplace, shift) says so. Before, an empty counter borrowed a random passer-by for the visit, so the
// "barber" could be a nurse or a student whose file said they worked somewhere else, and a different one each time.
export function staffFor(L, hour, day) { const on = workersAt(L.id, hour, day).filter(c => !c.body && c.alive !== false && !c.jailed); if (on.length) return on;
  const ok = c => c.alive !== false && !c.jailed && !c.body && !c.inCar && !['down', 'hospital', 'jail', 'gone'].includes(citizenState(c, hour, day));
  const roster = citizens.filter(c => c.work === L.id && ok(c)); if (roster.length) return [roster[(day + (hour | 0)) % roster.length]];
  if (citizens.some(c => c.work === L.id && c.alive !== false)) return []; // their own people are all away: nobody else is drafted
  const near = c => { const h = M.lots[c.home]; return h && Math.abs(h.r - L.r) + Math.abs(h.c - L.c) < 14; };
  const cand = citizens.filter(c => ok(c) && c.age >= 18 && c.age < 66 && (c.role === 'unemployed' || c.job === 'between jobs') && (c.work == null || c.work < 0) && !c.gang && !c.duty && near(c));
  if (!cand.length) return []; const c = cand[(hash2(L.id, 4242) >>> 0) % cand.length];
  c.work = L.id; c.job = JOBNAME[L.type] || 'staff'; c.role = 'worker'; c.shift = 8 + (L.id % 4); c.hiredAt = L.id; c.touched = true; return [c]; }
export function patronsAt(L, hour, day, n) { const out = []; const R = rng(hash2(L.id, day * 24 + (hour | 0)));
  for (let k = 0; k < 200 && out.length < n; k++) { const c = citizens[(R() * citizens.length) | 0]; const hl = M.lots[c.home]; if (Math.abs(hl.r - L.r) + Math.abs(hl.c - L.c) > 8) continue; const s = citizenState(c, hour, day); if ((s === 'leisure' || s === 'out') && !out.includes(c) && c.work !== L.id) out.push(c); }
  return out; }

// ---------- Walkers (bodies on sidewalks near the player) ----------
// The street is never assembled in front of you: it is full the moment you arrive (prime), new people come from
// out of sight (behind you, round corners, far off) or out of a building's door, and people leave by going inside.
const hw = M.ROAD_W / 2;
let doorB = null; const DB = 40;
export function doorsNear(x, z, R) { if (!doorB) { doorB = new Map(); for (const L of M.lots) { if (!L.door) continue; const k = Math.floor(L.door.x / DB) + ',' + Math.floor(L.door.z / DB); if (!doorB.has(k)) doorB.set(k, []); doorB.get(k).push(L); } }
  const out = []; for (let i = Math.floor((x - R) / DB); i <= Math.floor((x + R) / DB); i++) for (let j = Math.floor((z - R) / DB); j <= Math.floor((z + R) / DB); j++) for (const L of doorB.get(i + ',' + j) || []) if (Math.hypot(L.door.x - x, L.door.z - z) < R) out.push(L); return out; }
const goesIn = (L, hour) => L.kind === 'res' || M.openNow(L, hour);
// Where someone on the street is going (Phase 4, VITA-BUG-0093), from their own timetable: to work before a shift, home after
// it, out for the evening to a bar or a café, an errand at a shop nearby; or nowhere in particular (a walk). Before, every
// walker took a random turn at every corner until a timer ran out and they stepped into whatever door was nearest.
const LEISURE = new Set(['bar', 'club', 'cafe', 'diner', 'fastfood']), ERRAND = new Set(['grocery', 'bodega', 'cafe', 'fastfood', 'barber', 'clothing', 'pawn', 'liquor', 'gym', 'diner']);
export function destFor(c, x, z, hour, day) { if (!c || c.role === 'unhoused' || c.gang && Math.random() < .5) return null; const st = citizenState(c, hour, day);
  if (st === 'out' && c.work >= 0 && M.lots[c.work] && hour >= c.shift - 1 && hour < c.shift) return M.lots[c.work];
  if ((st === 'out' && c.work >= 0 && hour >= c.shift + 8 && hour < c.shift + 9) || (st === 'home' && M.lots[c.home])) return M.lots[c.home];
  const pick = set => { const ls = doorsNear(x, z, 380).filter(L => set.has(L.type) && M.openNow(L, hour) && Math.hypot(L.door.x - x, L.door.z - z) > 30); return ls.length ? ls[(Math.random() * ls.length) | 0] : null; };
  if (st === 'leisure') return pick(LEISURE); if (st === 'out' && Math.random() < .6) return pick(ERRAND); return null; }
export class Walkers {
  constructor(scene) { this.scene = scene; this.list = []; this.primed = false; this.last = null; this.chatT = 0; }
  // o: { min, max, view (fn x,z → visible), any (ignore view: used when filling the street before you see it) }
  spawnNear(px, pz, hour, day, cop = false, o = {}) {
    const min = o.min ?? 140, max = o.max ?? 200; const near = M.nodesNear(px, pz, min, max); if (!near.length) return;
    let a, b, t = Math.random(), side = 1, ok = false;
    for (let k = 0; k < 10 && !ok; k++) { a = near[(Math.random() * near.length) | 0]; const nb = M.nodes.get(a); b = nb[(Math.random() * nb.length) | 0]; t = .08 + Math.random() * .84; side = Math.random() < .5 ? -1 : 1;
      const q = this.pathPos({ a, b, t, side }), x = q.x, z = q.z; // where they'd actually stand: on that sidewalk
      ok = (o.any || !o.view || !o.view(x, z) || Math.hypot(x - px, z - pz) > 185) && this.roomAt(x, z, o.gap ?? 3); }
    if (!ok) return;
    const [ax, az] = M.parseNode(a); const [r, c] = M.toCell(ax, az); const z = M.zoneAt(r, c);
    // pick a citizen who lives within reach and is out right now
    const loc = localCitizens(r, c); let cit = cop ? this.pickOfficer() : null; if (!cop) for (let k = 0; k < 40; k++) { const pool = k < 30 && loc.length ? loc : citizens; const cc = pool[(Math.random() * pool.length) | 0]; const hl = M.lots[cc.home]; if (cc.body || !cc.alive) continue; if (Math.abs(hl.r - r) + Math.abs(hl.c - c) > 7 && k < 30) continue; if (cc.inCar || (cc.health && cc.health.state !== 'ok' && cc.health.state !== 'hurt' && cc.health.state !== 'recovering')) continue; const s = citizenState(cc, hour, day); if (s === 'out' || s === 'leisure' || (k > 30 && s !== 'home')) { cit = cc; break; } }
    if (!cit) return; const g = makeHuman(cop ? { ...cit.look, ...COP_LOOK } : cit.look); this.scene.add(g); cit.body = g;
    this.list.push(this.fresh({ cit, g, a, b, t, side, speed: cop ? 1.15 : 1.2 + Math.random() * .5, phase: Math.random() * 6, stop: 0, flee: 0, cop }));
  }
  // occupancy: is anyone already standing within r metres of this point (both sidewalks count — a spawn is never on top of someone)
  roomAt(x, z, r) { for (const w of this.list) { let X = w.px, Z = w.pz; if (X == null) { const q = this.pathPos(w); X = q.x + (w.off?.x || 0); Z = q.z + (w.off?.z || 0); } if (Math.abs(X - x) < r && Math.abs(Z - z) < r && Math.hypot(X - x, Z - z) < r) return false; } return true; }
  fresh(w) { w.life = 40 + Math.random() * 160; if (!w.cop && Math.random() < .14) w.pose = 'phone'; if (!w.cop && this.hd) { const q = w.px != null ? { x: w.px, z: w.pz } : this.pathPos(w); w.dest = destFor(w.cit, q.x, q.z, this.hd[0], this.hd[1]); w.destT = 0; } return w; }
  // somebody steps out of a door a little way off: a shop letting out, a neighbour heading out
  spawnFromDoor(px, pz, hour, day, view) { const lots = doorsNear(px, pz, 95).filter(L => { const d = Math.hypot(L.door.x - px, L.door.z - pz); return d > 22 && goesIn(L, hour) && (!view || !view(L.door.x, L.door.z) || d > 90); }); if (!lots.length) return false;
    const L = lots[(Math.random() * lots.length) | 0]; if (!this.roomAt(L.door.x, L.door.z, 3)) return false; const loc = localCitizens(L.r, L.c); let cit = null;
    for (let k = 0; k < 30; k++) { const pool = k < 22 && loc.length ? loc : citizens; const cc = pool[(Math.random() * pool.length) | 0]; if (cc.body || cc.inCar || !cc.alive || cc.jailed || (cc.health && !['ok', 'hurt', 'recovering'].includes(cc.health.state))) continue; const s = citizenState(cc, hour, day); if (s === 'out' || s === 'leisure') { cit = cc; break; } }
    if (!cit) return false; const w = this.addAt(cit, L.door.x, L.door.z); if (w) { this.fresh(w); w.from = L.id; } return !!w; }
  prime(px, pz, hour, day, target) { let n = 0; for (let k = 0; k < target * 3 && this.list.filter(w => !w.cop).length < target; k++) { this.spawnNear(px, pz, hour, day, false, { min: 12, max: 195, any: true, gap: 5 }); n++; } for (const w of this.list) w.life = Math.random() * 200; }
  // officers come from the precincts' rosters; a beat cop is a real citizen with a name and a memory
  pickOfficer() { const pool = citizens.filter(c => c.job === 'officer' && !c.body && c.alive && !c.jailed && (!c.health || c.health.state === 'ok') && !(c.duty && c.duty.busy)); return pool.length ? pool[(Math.random() * pool.length) | 0] : null; } // the precincts' rosters only (staffed at generation)
  update(dt, px, pz, hour, day, density, cars = [], copWant = 0, view = null) { this.hd = [hour, day];
    const target = Math.round(density * (hour > 6 && hour < 23 ? 34 : 8)); const cops = this.list.reduce((n, w) => n + (w.cop ? 1 : 0), 0);
    const jump = this.last ? Math.hypot(px - this.last[0], pz - this.last[1]) : 1e9; this.last = [px, pz];
    if (!this.primed || jump > 120) { this.primed = true; this.prime(px, pz, hour, day, target); }
    if (cops < copWant && Math.random() < .05) this.spawnNear(px, pz, hour, day, true, { view });
    else if (this.list.length - cops < target && Math.random() < .3) { if (!(Math.random() < .4 && this.spawnFromDoor(px, pz, hour, day, view))) this.spawnNear(px, pz, hour, day, false, { view }); }
    this.bodyT = (this.bodyT || 0) - dt; if (this.bodyT <= 0) { this.bodyT = 1; for (const c of WH.bodies(px, pz, 200)) if (!c.body) this.placeBody(c); }
    // two people who know each other's faces stop for a word
    this.chatT -= dt; if (this.chatT <= 0) { this.chatT = .5; for (const a of this.list) { if (a.cop || a.ko || a.ctl || a.enter || a.flee > 0 || a.stop > 0 || a.px == null) continue; for (const b of this.list) { if (b === a || b.cop || b.ko || b.ctl || b.enter || b.flee > 0 || b.stop > 0 || b.px == null) continue; if (Math.hypot(a.px - b.px, a.pz - b.pz) < 2.2 && Math.random() < .25) { const T = 5 + Math.random() * 9; a.stop = b.stop = T; a.face = { r: Math.atan2(b.px - a.px, b.pz - a.pz), t: T }; b.face = { r: Math.atan2(a.px - b.px, a.pz - b.pz), t: T }; a.pose = b.pose = null; break; } } } }
    for (let i = this.list.length - 1; i >= 0; i--) { const w = this.list[i];
      if (w.ko) { const held = WH.held(w.cit); if (w.ko.phase !== 'up') w.ko.stay = held || w.ko.dead; // health decides who gets up, not a timer
        const r = stepKO(w, dt); animateHuman(w.g, 0, 0, dt); // knocked down: physics owns the body
        // a body that stays down stays in the world: its place is written to the citizen's record
        if (w.ko && w.ko.phase === 'down' && held) w.cit.down = { x: w.ko.cx, z: w.ko.cz, rot: w.g.rotation.y, lie: w.ko.lie, side: w.ko.side, uniform: w.cop || undefined };
        if (w.ko && Math.hypot(w.g.position.x - px, w.g.position.z - pz) > 235) { if (held) w.cit.down = { x: w.ko.cx, z: w.ko.cz, rot: w.g.rotation.y, lie: w.ko.lie ?? -Math.PI / 2, side: w.ko.side || 1, uniform: w.cop || undefined }; this.remove(i); continue; } // unloaded, not deleted
        // back on their feet: anchored to the sidewalk where they stand (not where they were walking before), free of any
        // controller that held them before they went down, nothing stale (goal, door, pose); then the game re-reads their state
        if (r === 'up') { w.cit.down = null; w.px = w.g.position.x; w.pz = w.g.position.z; w.rot = w.g.rotation.y; this.release(w); w.goal = null; w.enter = null; w.pose = null; w.face = null; w.flee = 7; w.stop = 0; WH.up(w); }
        if (w.ko || Math.hypot(w.g.position.x - px, w.g.position.z - pz) < 220) continue; }
      if (w.ctl) { w.g.position.set(w.px, .14, w.pz); w.g.rotation.y = w.rot; w.phase += gaitRate(w.cur || 0) * dt; animateHuman(w.g, w.phase, w.cur || 0, dt, w.pose); continue; } // game.js steers them
      if (w.cop && w.flee > 0) w.flee = 0;
      // people in the colors hold their corner: presence, not patrols
      if (w.cit.gang && !w.cop && !(w.flee > 0) && !(w.stop > 0) && !w.enter && Math.random() < dt * .025) { w.stop = 25 + Math.random() * 50; w.pose = Math.random() < .3 ? 'phone' : null; }
      // done being out: head for a door close by (their errand, a shop that's open, home) and go in
      if (w.dest && !w.enter && !w.cop && !(w.flee > 0) && w.px != null) { w.destT = (w.destT || 0) + dt; const D = w.dest.door; const dd = Math.hypot(D.x - w.px, D.z - w.pz);
        if (dd < 14 && ![.25, .5, .75].some(f => M.onRoad(w.px + (D.x - w.px) * f, w.pz + (D.z - w.pz) * f, 0))) { w.enter = { x: D.x, z: D.z }; w.arrived = w.dest.id; } else if (w.destT > 420) w.dest = null; } // arrived: in they go
      if (!w.cop && !(w.flee > 0) && !(w.stop > 0) && !w.face) { w.life -= dt; if (w.life < 0 && !w.enter && w.px != null) { const doors = doorsNear(w.px, w.pz, 14).filter(L => goesIn(L, hour) && L.id !== w.from && ![.25, .5, .75].some(f => M.onRoad(w.px + (L.door.x - w.px) * f, w.pz + (L.door.z - w.pz) * f, 0))); if (doors.length) { const L = doors[(Math.random() * doors.length) | 0]; w.enter = { x: L.door.x, z: L.door.z }; } else w.life = 15; } }
      if (w.goal) { const G = w.goal, gx = G.x - w.px, gz = G.z - w.pz, gd = Math.hypot(gx, gz), sp2 = G.run ? 3.4 : 1.4; G.t -= dt;
        if (gd > (G.r ?? 1.2)) { const st = Math.min(gd, sp2 * dt); w.px += gx / gd * st; w.pz += gz / gd * st; w.rot += wrapA(Math.atan2(gx, gz) - w.rot) * (1 - Math.exp(-dt * 8)); w.cur = sp2; w.pose = G.movePose || null; }
        else { w.cur = 0; w.pose = G.pose || null; if (G.lx != null) w.rot += wrapA(Math.atan2(G.lx - w.px, G.lz - w.pz) - w.rot) * (1 - Math.exp(-dt * 6)); if (G.enter) { this.remove(i); continue; } }
        w.g.position.set(w.px, .14, w.pz); w.g.rotation.y = w.rot; w.phase += gaitRate(w.cur) * dt; animateHuman(w.g, w.phase, w.cur, dt, w.pose);
        if (G.t <= 0) { w.goal = null; w.pose = null; this.release(w); } continue; }
      if (w.enter) { const ex = w.enter.x - w.px, ez = w.enter.z - w.pz, ed = Math.hypot(ex, ez); if (ed < .5) { this.remove(i); continue; } const st = Math.min(ed, 1.35 * dt); w.px += ex / ed * st; w.pz += ez / ed * st; w.rot += wrapA(Math.atan2(ex, ez) - w.rot) * (1 - Math.exp(-dt * 8)); w.g.position.set(w.px, .14, w.pz); w.g.rotation.y = w.rot; w.cur = 1.35; w.phase += gaitRate(1.35) * dt; animateHuman(w.g, w.phase, 1.35, dt, w.pose); continue; }
      const sp = w.flee > 0 ? 4.5 : w.stop > 0 ? 0 : w.speed; w.flee -= dt; w.stop -= dt;
      // walk a continuous sidewalk line: each block runs from u0 to len+ext, where ext/u0 make the two sidewalk lines
      // meet exactly at the corner (inside turns cut in early, outside turns go round), and dead ends keep to the same side
      if (w.n == null) { w.n = this.pickNext(w); const s0 = this.seg(w.a, w.b); w.u = w.t * s0.len; w.ext = this.ext(w, s0); }
      let S1 = this.seg(w.a, w.b); let spk = sp;
      if (sp > 0 && !(w.flee > 0)) { const p0 = this.at(w, S1, w.u), p1 = this.at(w, S1, w.u + .9 + sp * .35); // about to step off the kerb?
        if (!M.onRoad(p0.x, p0.z, 0) && M.onRoad(p1.x, p1.z, 0) && (w.waitT || 0) < 45 && !this.mayCross(w, p1, S1, cars)) spk = 0; }
      w.waiting = spk === 0 && sp > 0; w.waitT = w.waiting ? (w.waitT || 0) + dt : 0;
      w.u += spk * dt;
      while (w.u >= S1.len + w.ext) { const over = w.u - (S1.len + w.ext); const flip = w.n === w.a; w.a = w.b; w.b = w.n; if (flip) w.side = -w.side; w.n = this.pickNext(w);
        const u0 = -w.ext; S1 = this.seg(w.a, w.b); w.ext = this.ext(w, S1); w.u = u0 + over; }
      w.t = w.u / S1.len; const ax = S1.ax, az = S1.az, dx = S1.dx, dz = S1.dz;
      const off = (hw + 2) * w.side; const x = ax + dx * w.u - dz * off, z = az + dz * w.u + dx * off;
      // off = displacement from the path (shoved, or where they got up); it eases back to the sidewalk line
      const o = w.off; if (o) { const f = Math.exp(-dt * .9); o.x *= f; o.z *= f; if (Math.abs(o.x) + Math.abs(o.z) < .02) w.off = null; }
      const tx = x + (o ? o.x : 0), tz = z + (o ? o.z : 0);
      // the body chases the sidewalk line with a soft spring, so corners become arcs instead of jumps
      if (w.px == null) { w.px = tx; w.pz = tz; w.rot = Math.atan2(dx, dz); }
      const kf = 1 - Math.exp(-dt * 4.5), ox = w.px, oz = w.pz; w.px += (tx - w.px) * kf; w.pz += (tz - w.pz) * kf;
      const mvx = w.px - ox, mvz = w.pz - oz, mv = Math.hypot(mvx, mvz);
      const want = w.face ? w.face.r : mv > dt * .25 ? Math.atan2(mvx, mvz) : w.rot; if (w.face) { w.face.t -= dt; if (w.face.t <= 0) w.face = null; }
      w.rot += wrapA(want - w.rot) * (1 - Math.exp(-dt * 9)); w.g.position.set(w.px, .14, w.pz); w.g.rotation.y = w.rot;
      const vNow = dt > 0 ? mv / dt : 0; w.cur = (w.cur ?? sp) + (Math.min(vNow, 6) - (w.cur ?? sp)) * (1 - Math.exp(-dt * 6)); w.phase += gaitRate(w.cur) * dt; animateHuman(w.g, w.phase, w.cur, dt, w.pose);
      const d = Math.hypot(x - px, z - pz); if ((d > 220 && (!view || !view(x, z) || d > 300))) { this.remove(i); }
    }
    this.separate();
  }
  // Personal space (Phase 4, VITA-BUG-0083): two people never stand in the same spot. Everyone on one side of a street walks
  // the same sidewalk line, so people heading the same way, waiting at a kerb or stopped to talk could end up inside each
  // other. Any two bodies closer than 0.75 m are eased apart, sideways onto the pavement, through the same displacement a
  // shove uses (it settles back as they walk on). People on the ground are left where they lie.
  separate() { const R = .75, grid = new Map(), key = (x, z) => (Math.floor(x / 1.5) * 73856093) ^ (Math.floor(z / 1.5) * 19349663); let moved = 0;
    for (const w of this.list) { if (w.ko || w.px == null || w.dead) continue; const k = key(w.px, w.pz); let b = grid.get(k); if (!b) grid.set(k, b = []); b.push(w); }
    for (const w of this.list) { if (w.ko || w.px == null || w.dead) continue; const cx = Math.floor(w.px / 1.5), cz = Math.floor(w.pz / 1.5);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const b = grid.get(((cx + i) * 73856093) ^ ((cz + j) * 19349663)); if (!b) continue;
        for (const o of b) { if (o === w || o.cit.id < w.cit.id) continue; let dx = o.px - w.px, dz = o.pz - w.pz, d = Math.hypot(dx, dz); if (d >= R) continue;
          if (d < 1e-3) { const a = ((w.cit.id * 7 + o.cit.id * 13) % 360) * Math.PI / 180; dx = Math.sin(a); dz = Math.cos(a); d = 1e-3; }
          const push = (R - d) / 2, nx = dx / d * push, nz = dz / d * push; moved++;
          for (const [q, sx] of [[w, -1], [o, 1]]) { q.px += nx * sx; q.pz += nz * sx; if (!q.ctl) q.off = { x: (q.off?.x || 0) + nx * sx, z: (q.off?.z || 0) + nz * sx }; q.g.position.set(q.px, .14, q.pz); } } } }
    this.lastSep = moved; return moved; }
  at(w, S1, u) { const off = (hw + 2) * w.side; return { x: S1.ax + S1.dx * u - S1.dz * off, z: S1.az + S1.dz * u + S1.dx * off }; }
  mayCross(w, p, S1, cars) { const gx = Math.round((p.x + M.HALF) / M.CELL) * M.CELL - M.HALF, gz = Math.round((p.z + M.HALF) / M.CELL) * M.CELL - M.HALF; const k = `${gx},${gz}`;
    if (SG.SIG.has(k) && Math.hypot(p.x - gx, p.z - gz) < hw + 4 && !SG.walkOK(k, SG.axisOf(S1.dx, S1.dz))) return false; // signalised crosswalk: wait for the walk phase
    for (const c of cars) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < 5 || (d < 18 + (c.cur || 0) * 1.5 && (c.cur || 0) > 1)) return false; } return true; } // and never step out in front of a moving car
  seg(a, b) { const [ax, az] = M.parseNode(a), [bx, bz] = M.parseNode(b); const len = Math.hypot(bx - ax, bz - az) || 1; return { ax, az, dx: (bx - ax) / len, dz: (bz - az) / len, len }; }
  pickNext(w) { const all = M.nodes.get(w.b) || []; const nb = all.filter(k => k !== w.a); if (!nb.length) return w.a;
    // somewhere to be: at each corner, the street that brings them closer (now and then another, as people do)
    if (w.dest && w.dest.door && Math.random() > .12) { const D = w.dest.door; let best = nb[0], bd = 1e18; for (const k of nb) { const [x, z] = M.parseNode(k); const d = (x - D.x) ** 2 + (z - D.z) ** 2; if (d < bd) { bd = d; best = k; } } return best; }
    return nb[(Math.random() * nb.length) | 0]; }
  ext(w, S1) { if (w.n === w.a) return 0; const S2 = this.seg(w.b, w.n); const inward = (S2.dx * -S1.dz + S2.dz * S1.dx) * w.side; return -(hw + 2) * inward; }
  pathPos(w) { const [ax, az] = M.parseNode(w.a), [bx, bz] = M.parseNode(w.b); const len = Math.hypot(bx - ax, bz - az) || 1; const dx = (bx - ax) / len, dz = (bz - az) / len; const off = (hw + 2) * w.side;
    return { x: ax + (bx - ax) * w.t - dz * off, z: az + (bz - az) * w.t + dx * off }; }
  // put a specific citizen on the street at (x, z): they join the nearest sidewalk path and ease onto it
  addAt(cit, x, z, look = null) { const a = M.nearestNode(x, z); if (!a) return null;
    const [ax, az] = M.parseNode(a); let b = null, best = -1e9; for (const k of M.nodes.get(a)) { const [bx, bz] = M.parseNode(k); const l = Math.hypot(bx - ax, bz - az) || 1; const t = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l; if (t > best) { best = t; b = k; } }
    const S1 = this.seg(a, b); const u = Math.max(0, Math.min(S1.len, (x - ax) * S1.dx + (z - az) * S1.dz)); const side = (-(x - ax) * S1.dz + (z - az) * S1.dx) >= 0 ? 1 : -1;
    if (cit.body) return null; const g = makeHuman(look || cit.look); this.scene.add(g); cit.body = g; const w = { cit, g, a, b, t: u / S1.len, side, speed: look && look.uniform ? 1.15 : 1.3, phase: 0, stop: 0, flee: 0, cop: !!(look && look.uniform) };
    const p = this.pathPos(w); w.off = { x: x - p.x, z: z - p.z }; w.px = x; w.pz = z; w.rot = Math.atan2(S1.dx, S1.dz); g.position.set(x, .14, z); this.list.push(w); return w; }
  // a body that was unloaded (player went away, or a building was entered) comes back exactly where it lay
  placeBody(cit) { const d = cit.down; if (!d || cit.body) return null; const w = this.addAt(cit, d.x, d.z, d.uniform ? { ...cit.look, ...COP_LOOK } : null); if (!w) return null; knock(w, 0, 0, 0, { stay: true, down: 1e9 }); const k = w.ko; k.dead = cit.alive === false;
    k.phase = 'down'; k.downT = 99; k.vy = 0; k.vx = k.vz = 0; k.lie = d.lie ?? -Math.PI / 2; k.tilt = k.lie; k.side = d.side || 1; k.cx = d.x; k.cz = d.z; k.cy = k.base + .16 * w.g.scale.y; w.g.rotation.y = d.rot || 0; stepKO(w, 0); return w; }
  turnBack(w) { if (w.ctl || w.ko) return; const t = Math.max(0, Math.min(1, w.t)); [w.a, w.b] = [w.b, w.a]; w.t = 1 - t; w.side = -w.side; w.n = null; w.u = null; }
  release(w) { const x = w.px, z = w.pz; const a = M.nearestNode(x, z);
    const [ax, az] = M.parseNode(a); let b = null, best = -1e9; for (const k of M.nodes.get(a)) { const [bx, bz] = M.parseNode(k); const l = Math.hypot(bx - ax, bz - az) || 1; const t = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l; if (t > best) { best = t; b = k; } }
    const S1 = this.seg(a, b); w.a = a; w.b = b; w.t = Math.max(0, Math.min(S1.len, (x - ax) * S1.dx + (z - az) * S1.dz)) / S1.len; w.side = (-(x - ax) * S1.dz + (z - az) * S1.dx) >= 0 ? 1 : -1; w.n = null; w.ctl = false;
    const p = this.pathPos(w); w.off = { x: x - p.x, z: z - p.z }; }
  remove(i) { const w = this.list[i]; this.scene.remove(w.g); disposeBody(w.g); w.cit.body = null; this.list.splice(i, 1); }
  clear() { while (this.list.length) this.remove(0); this.primed = false; }
  nearest(px, pz, maxD = 2.6) { let b = null, bd = maxD; for (const w of this.list) { if (w.ko) continue; const d = Math.hypot(w.g.position.x - px, w.g.position.z - pz); if (d < bd) { bd = d; b = w; } } return b; }
  witnesses(px, pz, r = 35) { return this.list.filter(w => Math.hypot(w.g.position.x - px, w.g.position.z - pz) < r).map(w => w.cit); }
}

// ---------- Traffic ----------
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
// do two car rectangles (centre, heading, half width/length) overlap? separating-axis test, with a margin
export function carsOverlap(ax, az, ar, aw, al, bx, bz, br, bw, bl, m = 0) {
  const A = [[Math.cos(ar), -Math.sin(ar)], [Math.sin(ar), Math.cos(ar)]], B = [[Math.cos(br), -Math.sin(br)], [Math.sin(br), Math.cos(br)]], dx = bx - ax, dz = bz - az;
  for (const [ux, uz] of [...A, ...B]) { const ra = aw * Math.abs(A[0][0] * ux + A[0][1] * uz) + al * Math.abs(A[1][0] * ux + A[1][1] * uz), rb = bw * Math.abs(B[0][0] * ux + B[0][1] * uz) + bl * Math.abs(B[1][0] * ux + B[1][1] * uz);
    if (Math.abs(dx * ux + dz * uz) > ra + rb + m) return false; } return true; }
function nextNode(a, b) { const nb = M.nodes.get(b).filter(k => k !== a); return nb.length ? nb[(Math.random() * nb.length) | 0] : a; }
function lane(a, b) { const [ax, az] = M.parseNode(a), [bx, bz] = M.parseNode(b); const len = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / len, dz = (bz - az) / len; return { x0: ax - dz * LANE, z0: az + dx * LANE, dx, dz, len }; }
export const LANE = 2.4, PARK = 4.9;
// Traffic asks the shared state who is driving (game.js wires these to life.js): a real citizen for every car, and patrol
// cars are precinct units on patrol. release() hands the seat back when a car leaves the bubble.
// Walkers ask the shared state whether a body may get up (held: unconscious, critical, dead and not yet collected) and
// which bodies lie near the player but aren't drawn (bodies: streamed back in from their records).
export const WH = { held: cit => false, bodies: (x, z, r) => [], up: w => {} }; // up: someone got back on their feet — the game decides what they do now
export const TH = { driver: (x, z) => null, adoptPolice: (x, z) => null, release: c => { for (const id of c.seats || []) if (id != null && citizens[id] && citizens[id].inCar === c.id) citizens[id].inCar = null; } };
export class Traffic {
  constructor(scene) { this.scene = scene; this.list = []; this.ids = 0; this.primed = false; this.last = null; }
  update(dt, px, pz, density, obstacles, view = null) {
    // cars are already on the road when you arrive; after that they only join from out of sight
    const jump = this.last ? Math.hypot(px - this.last[0], pz - this.last[1]) : 1e9; this.last = [px, pz];
    const prime = !this.primed || jump > 150; if (prime) this.primed = true;
    for (let tries = prime ? Math.ceil(density * 26) * 3 : 1; tries > 0; tries--) if (this.list.length < density * 26 && (prime || Math.random() < .2)) {
      const near = prime ? M.nodesNear(px, pz, 25, 260) : M.nodesNear(px, pz, 190, 300);
      if (near.length) { const a = near[(Math.random() * near.length) | 0]; const nb = M.nodes.get(a); const b = nb[(Math.random() * nb.length) | 0]; const spec = CARS[(Math.random() * 12) | 0];
        const L0 = lane(a, b); const t0 = prime ? Math.random() * .8 : 0; const sx = L0.x0 + L0.dx * L0.len * t0, sz = L0.z0 + L0.dz * L0.len * t0;
        const seen = !prime && view && view(sx, sz) && Math.hypot(sx - px, sz - pz) < 240;
        const clear = !seen && L0.len > 12 && this.list.every(o => Math.hypot((o.x ?? (o.sx ?? 1e9)) - sx, (o.z ?? (o.sz ?? 1e9)) - sz) > 14) && obstacles.every(o => Math.hypot(o.x - sx, o.z - sz) > 8); // never on top of anything, never in plain sight
        const police = this.list.filter(o => o.police).length < (density > .6 ? 2 : 1) && Math.random() < .2;
        // every car on the road has somebody in the driver's seat: a citizen from round here, or a precinct's patrol unit
        const unit = clear && police ? TH.adoptPolice(sx, sz) : null;
        if (unit) { const ps = CARS.find(k => k.id === 'camryon') || CARS[0]; const g = policeLivery(makeCar(ps.type, 0x0d0f13)); this.scene.add(g); const id = ++this.ids; this.list.push({ g, a, b, t: t0, sx, sz, v: 8.5 + Math.random() * 2, spec: { ...ps, brand: 'SPD', model: 'patrol car' }, color: 0x0d0f13, police: true, id, unit: unit.id, seats: [unit.crew[0] ?? null] }); if (unit.crew[0] != null) citizens[unit.crew[0]].inCar = id; }
        else if (clear) { const drv = TH.driver(sx, sz); if (drv != null) { const col = CARCOL[(Math.random() * CARCOL.length) | 0]; const g = makeCar(spec.type, col); this.scene.add(g); const id = ++this.ids; this.list.push({ g, a, b, t: t0, sx, sz, v: 9 + Math.random() * 4, spec, color: col, id, cur: prime ? 6 : 0, seats: [drv], owner: drv }); citizens[drv].inCar = id; } } }
    }
    this.time = (this.time || 0) + dt;
    for (let i = this.list.length - 1; i >= 0; i--) { const c = this.list[i]; if (c.police) policeLights(c.g, c.lights, this.time);
      if (c.x == null) { const L = lane(c.a, c.b); c.x = L.x0 + L.dx * L.len * c.t; c.z = L.z0 + L.dz * L.len * c.t; c.rot = Math.atan2(L.dx, L.dz); c.n = nextNode(c.a, c.b); c.yr = 0; c.cur = c.cur || 0; }
      let L1 = lane(c.a, c.b); let along = (c.x - L1.x0) * L1.dx + (c.z - L1.z0) * L1.dz;
      if (along > L1.len - 4) { c.a = c.b; c.b = c.n; c.n = nextNode(c.a, c.b); L1 = lane(c.a, c.b); along = (c.x - L1.x0) * L1.dx + (c.z - L1.z0) * L1.dz; } // into the next block
      const L2 = lane(c.b, c.n); const rem = L1.len - along, Ld = 5 + c.cur * .45; // pure pursuit: aim at a point Ld ahead along the route
      let tx, tz; if (Ld <= rem) { tx = L1.x0 + L1.dx * (along + Ld); tz = L1.z0 + L1.dz * (along + Ld); } else { const u = Math.min(L2.len, Ld - rem); tx = L2.x0 + L2.dx * u; tz = L2.z0 + L2.dz * u; }
      c.pass = Math.max(0, (c.pass || 0) - dt); if (c.pass > 0) { const sh = 3.6 * Math.min(1, c.pass, 4.5 - c.pass); tx += L1.dz * sh; tz -= L1.dx * sh; } // pulling out round a stopped car
      const fx = Math.sin(c.rot), fz = Math.cos(c.rot);
      let blocked = false, byObs = false; const W2 = c.g.userData.wid / 2, L2h = c.g.userData.len / 2, reach = L2h + 2.5 + c.cur * c.cur / 9; // stopping distance grows with speed²
      for (const o of obstacles) { const rx = o.x - c.x, rz = o.z - c.z; const ahead = rx * fx + rz * fz; if (ahead < -L2h || ahead > reach) continue; const lat = Math.abs(-rx * fz + rz * fx); if (lat < W2 + (o.r ?? .5) + .2) { blocked = true; byObs = o.rot != null || (o.r ?? 0) > .8; break; } } // only go round cars and bodies, never a person crossing
      c.wait = byObs && c.cur < .5 ? (c.wait || 0) + dt : 0; if (c.wait > 1.6 && !(c.pass > 0)) { c.pass = 4.5; c.wait = 0; } // waited behind a parked/stopped car: go round it
      if (!blocked) for (const o2 of this.list) if (o2 !== c && o2.x != null) { const rx = o2.x - c.x, rz = o2.z - c.z; if (rx * rx + rz * rz > 900) continue; const ahead = rx * fx + rz * fz, lat = Math.abs(-rx * fz + rz * fx);
        if (ahead > 0 && ahead < L2h + 4 + c.cur * .6 && lat < 2.1) { blocked = true; break; }
        const ofx = Math.sin(o2.rot), ofz = Math.cos(o2.rot), meAhead = -(rx * ofx + rz * ofz) > 0; // am I in front of them?
        if (ahead > -1 && (!meAhead || c.id > o2.id)) { // they're in front (follow them round corners), or a true crossing where the newer car yields
          const ov = Math.max(0, o2.cur || 0), mv = Math.max(.8, c.cur); let hit = false; const bw = o2.g.userData.wid / 2, bl = o2.g.userData.len / 2;
          for (let tau = .2; tau <= 1.8; tau += .2) { const r2 = c.rot + c.yr * tau * .5; if (carsOverlap(c.x + Math.sin(r2) * mv * tau, c.z + Math.cos(r2) * mv * tau, r2, W2, L2h, o2.x + ofx * ov * tau, o2.z + ofz * ov * tau, o2.rot, bw, bl, .5)) { hit = true; break; } }
          if (hit) { blocked = true; break; } } }
      const turn = Math.abs(wrapA(Math.atan2(L2.dx, L2.dz) - Math.atan2(L1.dx, L1.dz))); const uturn = turn > 2.6; const corner = turn > .3 && rem < 24 ? (uturn ? 2.6 : Math.max(4.5, 11 - turn * 4)) : 99; // slow down for the corner (crawl round a U-turn)
      let sigV = 99; if (SG.SIG.has(c.b) && !(c.pass > 0)) { const st = SG.state(c.b, SG.axisOf(L1.dx, L1.dz)), dist = rem - L2h - SG.STOP; // signals: stop with the front bumper on the line
        if (st.c !== 'g' && dist > -.8 && (st.c === 'r' || dist > c.cur * c.cur / 9 || c.held)) sigV = Math.sqrt(2 * 3.2 * Math.max(0, dist)); }
      c.held = sigV < 99; const vt = blocked || c.halt || !c.seats || c.seats[0] == null ? 0 : Math.min(c.v, corner, sigV), prev = c.cur; c.cur += (vt - c.cur) * (1 - Math.exp(-dt * (vt < c.cur ? (blocked || c.held ? 4.5 : 2.2) : 1.1)));
      const want = wrapA(Math.atan2(tx - c.x, tz - c.z) - c.rot), maxYr = c.cur / (uturn && rem < 8 ? 2.3 : 5) + .05; c.yr += (Math.max(-maxYr, Math.min(maxYr, want * 3)) - c.yr) * (1 - Math.exp(-dt * 8)); c.rot += c.yr * dt;
      { const nx = c.x + Math.sin(c.rot) * c.cur * dt, nz = c.z + Math.cos(c.rot) * c.cur * dt; let ok = true;
        for (const o2 of this.list) if (o2 !== c && o2.x != null && Math.abs(o2.x - nx) + Math.abs(o2.z - nz) < 9 && carsOverlap(nx, nz, c.rot, W2, L2h, o2.x, o2.z, o2.rot, o2.g.userData.wid / 2, o2.g.userData.len / 2, .05) && !carsOverlap(c.x, c.z, c.rot, W2, L2h, o2.x, o2.z, o2.rot, o2.g.userData.wid / 2, o2.g.userData.len / 2, .05)) { ok = false; break; }
        if (ok) for (const o of obstacles) if (o.rot != null && Math.abs(o.x - nx) + Math.abs(o.z - nz) < 9 && carsOverlap(nx, nz, c.rot, W2, L2h, o.x, o.z, o.rot, o.w, o.l, .05)) { ok = false; break; }
        if (ok) { c.x = nx; c.z = nz; } else c.cur = 0; }
      c.g.position.set(c.x, 0, c.z); c.g.rotation.y = c.rot; const W4 = c.g.userData.wheels; for (const w of W4) w.rotation.x += c.cur * dt / .36; W4[0].rotation.y = W4[1].rotation.y = Math.max(-.5, Math.min(.5, c.yr * c.g.userData.wb / Math.max(1, c.cur)));
      if (dt > 0) carSuspension(c.g, (c.cur - prev) / dt, c.cur * c.yr, dt);
      { const d = Math.hypot(c.x - px, c.z - pz); if (d > (c.halt ? 600 : 320) && (c.halt || !view || !view(c.x, c.z) || d > 430)) { this.scene.remove(c.g); this.list.splice(i, 1); TH.release(c); } }
      c.secured = !!c.halt && c.cur < .25; // halted and stopped: parked, brake set — safe to get out
    }
    for (let i = 0; i < this.list.length; i++) for (let j = i + 1; j < this.list.length; j++) { const a = this.list[i], b = this.list[j]; const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz; if (d2 > 9 || d2 < 1e-6) continue; const d = Math.sqrt(d2), push = Math.min(.04, (3 - d) * .5); a.x -= dx / d * push; a.z -= dz / d * push; b.x += dx / d * push; b.z += dz / d * push; a.cur *= .9; b.cur *= .9; a.g.position.set(a.x, 0, a.z); b.g.position.set(b.x, 0, b.z); }
  }
  clear() { for (const c of this.list) { this.scene.remove(c.g); TH.release(c); } this.list = []; this.primed = false; }
  // take a car out of traffic (carjacked, adopted by a responder): its record stays with whoever takes it
  detach(c) { const i = this.list.indexOf(c); if (i >= 0) this.list.splice(i, 1); }
}

// ---------- Parked cars (persistent, stealable) ----------
export const parked = [];
export function genParked() { const R = rng(555); for (const s of M.roads) { if (s.bridge || R() > .55) continue; const vert = s.x1 === s.x2; const t = 18 + R() * 44; const side = R() < .5 ? -1 : 1;
  const [r, c] = M.toCell(vert ? s.x1 + side * 4.2 : s.x1 + t, vert ? s.z1 + t : s.z1 + side * 4.2); const w = M.ZONES[M.zoneAt(r, c)]?.wealth || .4;
  const pool = CARS.filter(k => k.tier <= Math.round(w * 4) && k.tier >= Math.round(w * 4) - 2 && k.id !== 'beater'); const spec = pool[(R() * pool.length) | 0] || CARS[0];
  parked.push({ x: vert ? s.x1 + side * PARK : s.x1 + t, z: vert ? s.z1 + t : s.z1 + side * PARK, rot: vert ? 0 : Math.PI / 2, spec: spec.id, color: CARCOL[(R() * CARCOL.length) | 0], stolen: false, id: parked.length }); } }
