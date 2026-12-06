// Guns (design doc §31 roster + §15 gunplay). A prototype slice of the roster: the names, calibres, legal tiers and
// price bands are the doc's. There is no separate weapons physics and no wanted meter: a shot is a witness event, a
// wound is anatomical (where it lands decides what it does), and the law answers through the same case files as
// everything else. Rules held here: licences gate the counter; the black market has no counter; minors are never hit.
import * as THREE from 'three';

// tier: sport = Sporting licence · long = Long-gun licence · hand = Handgun permit · black = Black market only
export const GUNS = [
  { id: 'g19', name: 'Glockner G19 Compact', cls: 'Handgun', cal: '9mm', tier: 'hand', price: 520, dmg: 1, rof: .26, mag: 15, acc: .8, range: 45, loud: 1, two: false, shape: 'pistol', note: 'The default gunshot — common signature, casings everywhere.' },
  { id: 'm9', name: 'Berretti M9 Service', cls: 'Handgun', cal: '9mm', tier: 'hand', price: 700, dmg: 1, rof: .28, mag: 15, acc: .85, range: 50, loud: 1, two: false, shape: 'pistol', note: 'A silhouette witnesses recognise.' },
  { id: 'j642', name: 'Smith & Weston J-Frame 642', cls: 'Revolver', cal: '.38 Special', tier: 'hand', price: 520, dmg: 1.05, rof: .45, mag: 5, acc: .7, range: 30, loud: .9, two: false, shape: 'snub', note: 'Five shots and no brass.' },
  { id: 'm29', name: 'Smith & Weston Model 29', cls: 'Revolver', cal: '.44 Magnum', tier: 'hand', price: 1300, dmg: 1.9, rof: .65, mag: 6, acc: .82, range: 55, loud: 1.7, two: false, shape: 'revolver', note: 'Enormous report, enormous wound.' },
  { id: 'm500', name: 'Mossburg 500 Field', cls: 'Shotgun', cal: '12 ga', tier: 'sport', price: 450, dmg: 2.3, rof: .85, mag: 6, acc: .95, range: 22, loud: 1.5, two: true, shape: 'shotgun', pellets: true, note: 'Too common to shortlist; the pellets carry the case.' },
  { id: 'ranch', name: 'Rugard American Ranch', cls: 'Bolt rifle', cal: '.308', tier: 'sport', price: 550, dmg: 2.4, rof: 1.2, mag: 5, acc: .96, range: 150, loud: 1.6, two: true, shape: 'rifle', note: 'Half the county has one in the truck rack.' },
  { id: 'ar15', name: 'Colter AR-15 Sterling', cls: 'AR carbine', cal: '5.56', tier: 'long', price: 1100, dmg: 1.5, rof: .17, mag: 30, acc: .88, range: 110, loud: 1.4, two: true, shape: 'carbine', note: 'The build is the fingerprint.' },
  { id: 'akm', name: 'Kalash AKM Sterling', cls: 'AK rifle', cal: '7.62×39', tier: 'long', price: 1050, dmg: 1.7, rof: .15, mag: 30, acc: .8, range: 100, loud: 1.5, two: true, shape: 'ak', note: 'Witnesses name the shape before a face.' },
  { id: 'mp5', name: 'Hessler MP5 Sterling', cls: 'SMG', cal: '9mm', tier: 'black', price: 3000, dmg: 1, rof: .085, mag: 30, acc: .78, range: 45, loud: 1, two: true, shape: 'smg', auto: true, note: 'Controlled bursts read as training.' },
];
export const byId = id => GUNS.find(g => g.id === id);
export const AMMO = { '9mm': [50, 22], '.38 Special': [50, 28], '.44 Magnum': [50, 45], '12 ga': [25, 20], '.308': [20, 32], '5.56': [50, 30], '7.62×39': [40, 28] };
export const TIER = { sport: 'Sporting licence', long: 'Long-gun licence', hand: 'Handgun permit', black: 'Black market only' };

let S = null; export function bind(s) { S = s; S.guns ||= []; S.ammo ||= {}; S.lic ||= {}; if (S.gunSel == null) S.gunSel = -1; }
export const has = () => S && S.guns.length > 0;
export const drawn = () => S && S.gunSel >= 0 ? S.guns[S.gunSel] : null;
export const spec = o => o ? byId(o.id) : null;
// may the character buy this tier at a counter today? (licences are checked; the sale itself leaves no record)
export function licensed(tier, day) { const L = S.lic; if (tier === 'sport') return !!L.sport; if (tier === 'long') return !!L.long; if (tier === 'hand') return !!L.hand && L.hand.ready <= day; return false; }
// background check: reads reputation — open serious cases where police have your name, a violent record, notoriety
export function check() { const open = S.cases.filter(c => !c.closed && c.named && c.ev >= 3 && c.sev >= 3).length; const violent = (S.record || []).filter(r => /assault|homicide|shooting|robbery|firearm/i.test(r.what)).length;
  if (S.age < 21) return { ok: false, why: 'You need to be 21.' }; if (open) return { ok: false, why: 'The check came back flagged — police have your name on an open case.' };
  if (violent) return { ok: false, why: 'Denied. There\'s a violent offence on your record.' }; if (S.notoriety > 60) return { ok: false, why: 'Delayed indefinitely. Your name is too well known to the police.' }; return { ok: true }; }
export function give(id, o = {}) { const g = byId(id); S.guns.push({ id, cond: o.cond ?? 1, hist: !!o.hist, street: !!o.street, loaded: o.loaded ?? 0 }); return g; }
export function addAmmo(cal, n) { S.ammo[cal] = (S.ammo[cal] || 0) + n; }
// reload from the box: returns rounds loaded
export function reload(o) { const g = spec(o); const want = g.mag - o.loaded, have = S.ammo[g.cal] || 0, n = Math.min(want, have); o.loaded += n; S.ammo[g.cal] = have - n; return n; }
export function confiscate() { const n = S.guns.length; S.guns = []; S.gunSel = -1; return n; }
// anything you hold that you are not licensed for (carried drawn in public, or found on you at arrest)
export function unlicensed(o, day) { const g = spec(o); if (!g) return false; return g.tier === 'black' || !licensed(g.tier, day) || o.street; }

// ---------------------------------------------------------------- shot resolution (§15: where it lands decides)
// returns { hit, zone, dmg } — zone: head | torso | limb. skill: Marksmanship 0..10
export function resolve(g, skill, dist, moving, intox) { const fall = Math.max(0, 1 - dist / (g.range * 1.15)) ** .5;
  let p = g.acc * (.5 + skill * .07) * fall * (moving ? .78 : 1) * (1 - Math.min(.5, intox * .15)); if (g.pellets && dist < 12) p = Math.max(p, .92); p = Math.min(.97, p);
  if (Math.random() > p) return { hit: false }; const r = Math.random(), head = .06 + skill * .02, torso = .55;
  const zone = r < head ? 'head' : r < head + torso ? 'torso' : 'limb'; const mul = { head: 4, torso: 2, limb: 1 }[zone];
  return { hit: true, zone, dmg: g.dmg * mul * (g.pellets && dist > 12 ? .6 : 1) }; }

// ---------------------------------------------------------------- models: extruded silhouettes with bevels (no boxes)
const matMetal = new THREE.MeshStandardMaterial({ color: 0x1d1f22, metalness: .75, roughness: .38 }), matPoly = new THREE.MeshStandardMaterial({ color: 0x24262a, metalness: .1, roughness: .7 });
const matWood = new THREE.MeshStandardMaterial({ color: 0x6b4226, metalness: 0, roughness: .6 }), matSteel = new THREE.MeshStandardMaterial({ color: 0x8d9196, metalness: .9, roughness: .3 });
function rshape(pts, r = .006) { // closed polygon with rounded corners
  const s = new THREE.Shape(); const n = pts.length;
  for (let i = 0; i < n; i++) { const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n];
    const a = new THREE.Vector2(p0[0] - p1[0], p0[1] - p1[1]).normalize(), b = new THREE.Vector2(p2[0] - p1[0], p2[1] - p1[1]).normalize();
    const q0 = [p1[0] + a.x * r, p1[1] + a.y * r], q1 = [p1[0] + b.x * r, p1[1] + b.y * r]; if (i === 0) s.moveTo(q0[0], q0[1]); else s.lineTo(q0[0], q0[1]); s.quadraticCurveTo(p1[0], p1[1], q1[0], q1[1]); }
  s.closePath(); return s; }
function ext(pts, depth, mat, r = .005, bev = .0025) { const g = new THREE.ExtrudeGeometry(rshape(pts, r), { depth, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 4 }); g.translate(0, 0, -depth / 2); const m = new THREE.Mesh(g, mat); m.castShadow = true; return m; }
function tube(r, len, mat, x = 0, y = 0, seg = 12) { const g = new THREE.CylinderGeometry(r, r, len, seg); g.rotateZ(Math.PI / 2); g.translate(x + len / 2, y, 0); const m = new THREE.Mesh(g, mat); m.castShadow = true; return m; }
// canonical frame: barrel along +X, top +Y, grip/hand point at origin
const BUILD = {
  pistol: () => [ext([[-.03, .012], [.15, .012], [.15, .042], [-.035, .042]], .026, matMetal, .006), ext([[-.03, .014], [.0, .014], [-.02, -.085], [-.052, -.082], [-.04, .014]], .028, matPoly, .01), ext([[.0, .012], [.035, .012], [.03, -.006], [.005, -.01]], .006, matPoly, .004)],
  snub: () => [tube(.009, .06, matSteel, .02, .03), ext([[-.01, .01], [.03, .01], [.03, .048], [-.012, .048]], .034, matSteel, .008), ext([[-.012, .014], [.005, .014], [-.02, -.07], [-.048, -.065], [-.034, .014]], .03, matWood, .012)],
  revolver: () => [tube(.011, .16, matSteel, .03, .034), ext([[-.012, .01], [.035, .01], [.035, .052], [-.014, .052]], .038, matSteel, .008), ext([[-.014, .014], [.005, .014], [-.022, -.085], [-.055, -.08], [-.038, .014]], .032, matWood, .012)],
  shotgun: () => [tube(.011, .62, matSteel, .05, .045), tube(.016, .2, matWood, .22, .02), ext([[-.06, .02], [.08, .02], [.08, .06], [-.06, .06]], .04, matMetal, .01), ext([[-.06, .03], [-.04, -.03], [-.36, -.06], [-.38, .0], [-.2, .03]], .036, matWood, .02)],
  rifle: () => [tube(.01, .5, matSteel, .1, .05), tube(.018, .2, matMetal, -.02, .085), ext([[-.06, .025], [.42, .03], [.42, .055], [-.06, .062]], .04, matWood, .012), ext([[-.06, .04], [-.04, -.04], [-.38, -.06], [-.4, .02], [-.12, .05]], .036, matWood, .02)],
  carbine: () => [tube(.008, .28, matMetal, .2, .045), ext([[-.06, .02], [.2, .02], [.2, .07], [-.06, .07]], .05, matMetal, .01), ext([[.02, .02], [.06, .02], [.07, -.12], [.03, -.12]], .025, matPoly, .008), ext([[-.04, .02], [-.025, .02], [-.05, -.075], [-.07, -.07]], .03, matPoly, .01), ext([[-.06, .055], [-.3, .03], [-.31, -.05], [-.27, -.05], [-.06, .02]], .036, matPoly, .02), ext([[-.03, .07], [.12, .07], [.12, .085], [-.03, .085]], .026, matMetal, .004)],
  ak: () => [tube(.009, .3, matMetal, .2, .045), ext([[-.06, .02], [.2, .02], [.2, .065], [-.06, .065]], .048, matMetal, .01), ext([[.03, .02], [.07, .02], [.11, -.13], [.07, -.135]], .026, matMetal, .01), ext([[.2, .025], [.36, .03], [.36, .06], [.2, .062]], .045, matWood, .012), ext([[-.04, .02], [-.025, .02], [-.05, -.075], [-.07, -.07]], .03, matWood, .01), ext([[-.06, .05], [-.32, .025], [-.33, -.05], [-.28, -.05], [-.06, .02]], .036, matWood, .02)],
  smg: () => [tube(.008, .12, matMetal, .16, .045), ext([[-.06, .02], [.18, .02], [.18, .068], [-.06, .068]], .046, matMetal, .012), ext([[.02, .02], [.05, .02], [.07, -.11], [.04, -.115]], .022, matMetal, .008), ext([[-.04, .02], [-.025, .02], [-.05, -.075], [-.07, -.07]], .03, matPoly, .01), ext([[-.06, .05], [-.2, .04], [-.2, .0], [-.06, .02]], .03, matPoly, .015)],
};
// a gun to hold: the group's frame is the canonical one; the caller places it in a hand
export function makeGun(id) { const g = byId(id); const grp = new THREE.Group(); for (const m of BUILD[g.shape]()) grp.add(m);
  grp.userData.muzzle = new THREE.Vector3({ pistol: .16, snub: .085, revolver: .2, shotgun: .67, rifle: .6, carbine: .48, ak: .5, smg: .28 }[g.shape], .045, 0); return grp; }
// a held gun hangs off the figure root, pointed where the body faces; both arms reach it by two-bone IK (poseGun, each frame)
// wrist targets in the gun's canonical frame: [shooting hand, support hand] (+Z is the gun's right side)
const GRIP = { pistol: [[-.1, -.035, .028], [-.11, -.055, -.03]], snub: [[-.09, -.03, .028], [-.1, -.05, -.03]], revolver: [[-.1, -.035, .028], [-.11, -.055, -.03]],
  shotgun: [[-.2, -.01, .03], [.24, .0, -.035]], rifle: [[-.2, -.0, .03], [.24, .02, -.035]], carbine: [[-.12, -.03, .03], [.09, .015, -.038]],
  ak: [[-.12, -.03, .03], [.2, .02, -.038]], smg: [[-.12, -.03, .03], [.06, .015, -.036]] };
const _fwd = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)));
export function holdGun(fig, id) { const R = fig.userData.rig; if (!R) return null; dropGun(fig); const gun = makeGun(id); const sp = byId(id);
  gun.userData.two = !!sp.two; gun.userData.grip = GRIP[sp.shape]; gun.userData.butt = new THREE.Box3().setFromObject(gun).min.x; gun.quaternion.copy(_fwd);
  for (const a of R.arms) if (!a.hand) a.el.children.forEach(o => { if (!a.hand && /hand/i.test(o.name || '')) a.hand = o; });
  fig.add(gun); fig.userData.gun = gun; return gun; }
const _v = new THREE.Vector3(), _sR = new THREE.Vector3(), _sL = new THREE.Vector3(), _S = new THREE.Vector3(), _E = new THREE.Vector3(), _H = new THREE.Vector3(), _T = new THREE.Vector3(),
  _d = new THREE.Vector3(), _p = new THREE.Vector3(), _u = new THREE.Vector3(), _pq = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _down = new THREE.Vector3(0, -1, 0);
function restDir(child, out) { return child ? out.copy(child.position).normalize() : out.set(0, -1, 0); }
// point bone b (rest direction toward its child) along world direction u
function aimBone(b, child, u) { b.parent.getWorldQuaternion(_pq); restDir(child, _d); _p.copy(u).applyQuaternion(_pq.invert()); b.quaternion.setFromUnitVectors(_d, _p); b.updateMatrixWorld(true); }
// two-bone IK: shoulder → elbow → wrist onto world point T, elbow bent toward world pole direction
function armIK(a, T, pole) { const sh = a.sh, el = a.el, hd = a.hand; sh.getWorldPosition(_S); el.getWorldPosition(_E); const sc = sh.getWorldScale(_v).x;
  const la = _E.distanceTo(_S), lb = hd ? hd.getWorldPosition(_H).distanceTo(_E) : .28 * sc; _d.subVectors(T, _S); let dist = _d.length(); if (dist < 1e-4) return; _d.divideScalar(dist);
  dist = Math.min(la + lb - 1e-3, Math.max(Math.abs(la - lb) + 1e-3, dist)); const cA = Math.min(1, Math.max(-1, (la * la + dist * dist - lb * lb) / (2 * la * dist))), sA = Math.sqrt(1 - cA * cA);
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize(); _u.copy(_d).multiplyScalar(cA).addScaledVector(_p, sA); const dir = _d.clone();
  aimBone(sh, el, _u); _E.copy(_S).addScaledVector(_u, la); _H.copy(_S).addScaledVector(dir, dist); _u.subVectors(_H, _E).normalize(); aimBone(el, hd, _u);
  if (hd) { hd.quaternion.identity(); } }
// each frame, after the body pose: place the gun at the shoulder (long guns) or out front (handguns) and bring both hands to it
export function poseGun(fig, pitch = 0) { const g = fig.userData.gun, R = fig.userData.rig; if (!g || !R) return; fig.updateMatrixWorld(true);
  fig.worldToLocal(R.arms[0].sh.getWorldPosition(_sR)); fig.worldToLocal(R.arms[1].sh.getWorldPosition(_sL));
  if (g.userData.two) g.position.set(_sR.x * .78, _sR.y - .035, _sR.z + .04 - g.userData.butt);
  else g.position.set(_sR.x * .25 + _sL.x * .05, _sR.y - .06, _sR.z + .44);
  g.quaternion.copy(_fwd); if (pitch) { _q2.setFromAxisAngle(_v.set(1, 0, 0), -pitch); g.quaternion.premultiply(_q2); }
  g.updateMatrixWorld(true); const G = g.userData.grip;
  for (let i = 0; i < 2; i++) { const a = R.arms[i]; if (!a.sh.parent) continue; _T.set(...G[i]); g.localToWorld(_T);
    _v.set(i ? .55 : -.55, -1, -.25); _v.transformDirection(fig.matrixWorld); armIK(a, _T, _v.clone()); } }
export function dropGun(fig) { const g = fig.userData.gun; if (g) { g.parent && g.parent.remove(g); fig.userData.gun = null; } }
export function muzzleWorld(fig, out) { const g = fig.userData.gun; if (!g) return null; g.updateWorldMatrix(true, false); return out.copy(g.userData.muzzle).applyMatrix4(g.matrixWorld); }
