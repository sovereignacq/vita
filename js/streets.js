// Intersections: traffic signals (shared timing for cars and pedestrians), crosswalks, stop lines, signal poles
// and street-name blades. Every 3- and 4-way node is signalised; the timing is global so cars, walkers and the
// lamps on the poles always agree.
import * as THREE from 'three';
import * as M from './map.js';
import { signTex } from './tex.js';
import { addCollider, splitInstanced } from './world.js';

const hw = M.ROAD_W / 2;
export const STOP = hw + 4.4;          // car fronts stop here (metres from the node centre)
export const XWALK = hw + 2;           // crosswalk centre line (the sidewalk line walkers already follow)
const CYC = 27;                        // EW green 0–10, amber 10–12.5, all-red 12.5–13.5, NS green 13.5–23.5, amber 23.5–26, all-red 26–27

export const SIG = new Map();          // node key -> { x, z, off, arms: [[dx,dz]...] }
for (const [k, nb] of M.nodes) if (nb.length >= 3) { const [x, z] = M.parseNode(k); let h = 0; for (const ch of k) h = (h * 31 + ch.charCodeAt(0)) | 0;
  SIG.set(k, { x, z, off: ((h >>> 0) % 1000) / 1000 * CYC, arms: nb.map(o => { const [ox, oz] = M.parseNode(o); const l = Math.hypot(ox - x, oz - z) || 1; return [(ox - x) / l, (oz - z) / l]; }) }); }

let clock = 0; export function tick(dt) { clock += dt; }
// state for traffic moving along an axis ('ew' = along x, 'ns' = along z): 'g' | 'y' | 'r', plus seconds left in it
export function state(k, axis) { const s = SIG.get(k); if (!s) return { c: 'g', left: 99 }; const t = (clock + s.off) % CYC;
  if (axis === 'ew') return t < 10 ? { c: 'g', left: 10 - t } : t < 12.5 ? { c: 'y', left: 12.5 - t } : { c: 'r', left: CYC - t };
  return t < 13.5 ? { c: 'r', left: 13.5 - t } : t < 23.5 ? { c: 'g', left: 23.5 - t } : t < 26 ? { c: 'y', left: 26 - t } : { c: 'r', left: CYC - t + 13.5 }; }
export const axisOf = (dx, dz) => Math.abs(dx) > Math.abs(dz) ? 'ew' : 'ns';
// may a pedestrian walking along `axis` start crossing at this node now?
export function walkOK(k, axis) { const s = state(k, axis); return s.c === 'g' && s.left > 4; }

// ---- street names: avenues run north–south (columns), streets run east–west (rows)
const AVES = ['Harbor', 'Lincoln', 'Calder', 'Wabash', 'Ashland', 'Halsted', 'Racine', 'Damen', 'Western', 'Kedzie', 'Pulaski', 'Cicero', 'Laramie', 'Central', 'Austin', 'Ridge', 'Clark', 'State', 'Dearborn', 'Wells', 'Franklin', 'Canal', 'Morgan', 'Sangamon', 'Loomis', 'Wood', 'Paulina', 'Hoyne', 'Leavitt', 'Oakley', 'Rockwell'];
const ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
export function streetName(axis, x, z) { const art = axis === 'ns' ? (M.segAt(x, z, x, z + M.CELL) || M.segAt(x, z - M.CELL, x, z))?.art : (M.segAt(x, z, x + M.CELL, z) || M.segAt(x - M.CELL, z, x, z))?.art; if (art) return art; if (axis === 'ns') { const c = Math.round((x + M.HALF) / M.CELL); return `${AVES[c % AVES.length]} Ave`; } const r = Math.round((z + M.HALF) / M.CELL); return `${ord(r + 1)} St`; }

// ---- static paint: crosswalk zebras and stop lines, one instanced mesh each
export function build(scene) {
  const keys = [...SIG.keys()]; let nZ = 0, nS = 0; for (const k of keys) { nZ += SIG.get(k).arms.length * 8; nS += SIG.get(k).arms.length; }
  const paint = new THREE.MeshStandardMaterial({ color: '#e9e6dc', roughness: .7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const zeb = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), paint, nZ), stp = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), paint, nS);
  zeb.receiveShadow = stp.receiveShadow = true; const d = new THREE.Object3D(); let iz = 0, is = 0;
  for (const k of keys) { const s = SIG.get(k);
    for (const [ax, az] of s.arms) { const rot = Math.atan2(ax, az);
      for (let b = 0; b < 8; b++) { const lat = -hw + .75 + b * ((2 * hw - 1.5) / 7); d.position.set(s.x + ax * XWALK + az * lat, .055, s.z + az * XWALK - ax * lat); d.rotation.set(0, rot, 0); d.scale.set(.55, 1, 2.8); d.updateMatrix(); zeb.setMatrixAt(iz++, d.matrix); }
      // stop line across the inbound lane (traffic heading toward the node drives on its right: offset (az,-ax))
      d.position.set(s.x + ax * (STOP - .2) + az * hw / 2, .055, s.z + az * (STOP - .2) - ax * hw / 2); d.rotation.set(0, rot, 0); d.scale.set(hw - .3, 1, .45); d.updateMatrix(); stp.setMatrixAt(is++, d.matrix); } }
  zeb.count = iz; stp.count = is; scene.add(zeb, stp); splitInstanced(zeb, true); splitInstanced(stp, true);
  // pole colliders: one per approach on the near-right corner
  for (const k of keys) { const s = SIG.get(k); for (const [ax, az] of s.arms) { const p = poleAt(s, ax, az); addCollider(p.x - .14, p.z - .14, p.x + .14, p.z + .14, { prop: true }); } }
  pool = new SignalPool(scene);
}
const CORNER = hw + 1.3;
function poleAt(s, ax, az) { return { x: s.x + ax * CORNER + az * CORNER, z: s.z + az * CORNER - ax * CORNER }; }

// ---- poles, lamps and blades: a small pool re-assigned to the nearest intersections
const poleMat = new THREE.MeshStandardMaterial({ color: '#3a3d40', roughness: .55, metalness: .6 }), headMat = new THREE.MeshStandardMaterial({ color: '#1d1f21', roughness: .6, metalness: .3 });
const LAMP_ON = [new THREE.Color('#ff2b1c'), new THREE.Color('#ffb21c'), new THREE.Color('#38ff7a')], LAMP_OFF = [new THREE.Color('#3a0d0a'), new THREE.Color('#3a2a08'), new THREE.Color('#0b3016')];
const bladeCache = new Map(); function bladeMat(name) { if (!bladeCache.has(name)) { const t = signTex(name.toUpperCase(), { bg: '#1e6b3f', fg: '#ffffff', border: '#ffffff', font: '700 46px "Archivo Narrow", Arial' }); t.anisotropy = 4; bladeCache.set(name, new THREE.MeshStandardMaterial({ map: t, roughness: .5 })); /* two single-sided faces per blade, so the text reads correctly from both sides */ } return bladeCache.get(name); }
function makePole() { const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.11, .14, 5.6, 10), poleMat); pole.position.y = 2.8; pole.castShadow = true;
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(.07, .08, 5.0, 8).rotateZ(Math.PI / 2), poleMat); arm.position.set(-2.5, 5.35, 0); arm.castShadow = true;
  const head = new THREE.Mesh(new THREE.BoxGeometry(.42, 1.15, .32), headMat); head.position.set(-4.9, 4.85, 0); head.castShadow = true;
  const lamps = [0, 1, 2].map(i => { const m = new THREE.Mesh(new THREE.CircleGeometry(.13, 16), new THREE.MeshBasicMaterial({ color: LAMP_OFF[i], toneMapped: false })); m.position.set(-4.9, 5.2 - i * .36, .165); return m; });
  const visor = lamps.map(l => { const v = new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, .14, 12, 1, true, 0, Math.PI), headMat); v.rotation.set(Math.PI / 2, 0, Math.PI); v.position.set(l.position.x, l.position.y + .02, .23); return v; });
  const blade = () => { const b = new THREE.Group(), pg = new THREE.PlaneGeometry(1.5, .28); const f = new THREE.Mesh(pg, bladeMat('Main St')), k = new THREE.Mesh(pg, bladeMat('Main St')); k.rotation.y = Math.PI; b.add(f, k); return b; }; const b1 = blade(), b2 = blade();
  b1.position.set(-.75, 3.25, 0); b2.rotation.y = Math.PI / 2; b2.position.set(0, 3.55, -.75);
  const ped = new THREE.Mesh(new THREE.BoxGeometry(.3, .3, .2), headMat); ped.position.set(.1, 2.9, .15);
  g.add(pole, arm, head, ...lamps, ...visor, b1, b2, ped); g.userData = { lamps, b1, b2 }; return g; }
class SignalPool { constructor(scene) { this.scene = scene; this.items = []; this.t = 0; for (let i = 0; i < 40; i++) { const g = makePole(); g.visible = false; scene.add(g); this.items.push(g); } }
  update(dt, cx, cz) { this.t -= dt;
    if (this.t <= 0) { this.t = .5; const near = []; for (const [k, s] of SIG) { const d = (s.x - cx) ** 2 + (s.z - cz) ** 2; if (d < 190 * 190) near.push([d, k, s]); } near.sort((a, b) => a[0] - b[0]);
      let i = 0; for (const [, k, s] of near) for (const [ax, az] of s.arms) { if (i >= this.items.length) break; const g = this.items[i++]; const p = poleAt(s, ax, az);
        // pole stands on the near-right corner of the approach; the mast arm reaches over the inbound lane and the head faces oncoming cars
        g.position.set(p.x, 0, p.z); g.rotation.y = Math.atan2(ax, az); /* local +z faces oncoming cars, local +x points away from the road */ g.visible = true; g.userData.k = k; g.userData.axis = axisOf(ax, az);
        const own = streetName(axisOf(ax, az), s.x, s.z), cross = streetName(axisOf(ax, az) === 'ew' ? 'ns' : 'ew', s.x, s.z); if (g.userData.own !== own) { for (const m of g.userData.b1.children) m.material = bladeMat(cross); for (const m of g.userData.b2.children) m.material = bladeMat(own); g.userData.own = own; } }
      for (; i < this.items.length; i++) this.items[i].visible = false; }
    for (const g of this.items) { if (!g.visible) continue; const st = state(g.userData.k, g.userData.axis).c, on = st === 'r' ? 0 : st === 'y' ? 1 : 2; g.userData.lamps.forEach((l, j) => l.material.color.copy(j === on ? LAMP_ON[j] : LAMP_OFF[j])); } } }
let pool = null;
export function update(dt, cx, cz) { tick(dt); if (pool) pool.update(dt, cx, cz); }
