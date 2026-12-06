// VITA street furniture — real CC0 models from Poly Haven (assets/props.js, packed by tools/get_props.py):
// street lamps, fire hydrants, trash cans, benches, planters, trash bags, jersey barriers.
// Each prop is baked to one geometry per material and drawn with InstancedMesh, but only within a radius of the
// camera (refreshed twice a second) so thousands of placements stay cheap; distant lamps fall back to the drawn poles.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as M from './map.js';
import { world, addCollider, nearby } from './world.js';

// GLB textures are decoded straight from the buffer (no blob: URL fetch — the page's CSP only allows its own files)
class BitmapTextures {
  constructor(parser) { this.parser = parser; this.name = 'VITA_bitmap_textures'; }
  loadTexture(i) { const p = this.parser, J = p.json, tex = J.textures[i]; const src = tex.extensions?.EXT_texture_webp?.source ?? tex.source; const img = J.images[src]; if (img.bufferView == null) return null;
    return p.getDependency('bufferView', img.bufferView).then(bv => createImageBitmap(new Blob([bv], { type: img.mimeType || 'image/webp' }))).then(bm => {
      const t = new THREE.Texture(bm); t.flipY = false; const smp = (J.samplers || [])[tex.sampler] || {}; const W = { 33071: THREE.ClampToEdgeWrapping, 33648: THREE.MirroredRepeatWrapping, 10497: THREE.RepeatWrapping };
      t.wrapS = W[smp.wrapS] ?? THREE.RepeatWrapping; t.wrapT = W[smp.wrapT] ?? THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true; return t; }); }
}
// which nodes make up the prop, and how to re-arrange kit pieces (offsets in model metres)
const PICK = {
  street_lamp_01: { scale: 1.75 },
  fire_hydrant: { keep: n => !/aged/.test(n), shift: [.3, 0, 0] },
  metal_trash_can: { keep: n => !/rust/.test(n), shift: [-.5, 0, 0], move: { metal_trash_can_lid: [.5, .9, 0] } },
  modular_street_seating: { keep: n => /^(legs_single|legs_double|crossbar|suspended_support_01|back_support_r|back_support_l|arm_rest_01|arm_rest_02|seat|seat_back)$/.test(n), shift: [1.16, 0, 0] },
  concrete_road_barrier: {}, planter_box_01: {}, trashbag: {},
};
const toFloat = a => { const o = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) o[i * a.itemSize + k] = k === 0 ? a.getX(i) : k === 1 ? a.getY(i) : k === 2 ? a.getZ(i) : a.getW(i); return new THREE.BufferAttribute(o, a.itemSize); };
function bake(gltf, name) {
  const P = PICK[name] || {}; const byMat = new Map(); gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(o => { if (!o.isMesh) return; let top = o; while (top.parent && top.parent !== gltf.scene) top = top.parent; const nn = top.name; if (P.keep && !P.keep(nn)) return;
    const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) if (o.geometry.attributes[k]) g.setAttribute(k, toFloat(o.geometry.attributes[k])); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); g.setIndex(o.geometry.index ? Array.from(o.geometry.index.array) : null);
    const mw = o.matrixWorld.clone(); const mv = P.move && P.move[nn]; if (mv) { mw.setPosition(mv[0], mv[1], mv[2]); }
    g.applyMatrix4(mw); if (P.shift) g.translate(...P.shift); if (P.scale) g.scale(P.scale, P.scale, P.scale); if (!g.attributes.normal) g.computeVertexNormals();
    const key = o.material; if (!byMat.has(key)) byMat.set(key, []); byMat.get(key).push(g); });
  const parts = []; for (const [mat, gs] of byMat) { const merged = gs.length > 1 ? mergeGeometries(gs.map(g => g.index ? g : g), false) : gs[0]; merged.computeBoundingSphere(); parts.push({ geo: merged, mat }); }
  const box = new THREE.Box3(); for (const p of parts) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); } return { parts, box };
}

class PropSet { // instanced, distance-limited
  constructor(scene, model, spots, max = 400, cast = true) { this.spots = spots; this.meshes = model.parts.map(p => { const m = new THREE.InstancedMesh(p.geo, p.mat, max); m.count = 0; m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; }); this.max = max; this.grid = new Map();
    spots.forEach((s, i) => { const k = Math.floor(s.x / 60) + ',' + Math.floor(s.z / 60); if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(i); }); this.near = new Set(); }
  refresh(cx, cz, R) { const d = new THREE.Object3D(); let n = 0; const gx = Math.floor(cx / 60), gz = Math.floor(cz / 60), rr = Math.ceil(R / 60); this.near = new Set();
    for (let i = -rr; i <= rr; i++) for (let j = -rr; j <= rr; j++) { const a = this.grid.get((gx + i) + ',' + (gz + j)); if (!a) continue;
      for (const si of a) { const s = this.spots[si]; if ((s.x - cx) ** 2 + (s.z - cz) ** 2 > R * R || n >= this.max) continue; d.position.set(s.x, s.y || 0, s.z); d.rotation.set(0, s.r || 0, 0); d.scale.setScalar(s.s || 1); d.updateMatrix(); for (const m of this.meshes) m.setMatrixAt(n, d.matrix); this.near.add(si); n++; } }
    for (const m of this.meshes) { m.count = n; m.instanceMatrix.needsUpdate = true; } }
}

const hidden = new Map(); let sets = null, lampSet = null, zero = new THREE.Matrix4().makeScale(0, 0, 0), poleMat = new Map();
export async function load(scene) {
  const mod = await import('../assets/props.js'); const loader = new GLTFLoader(); loader.pluginCallbacks.unshift(p => new BitmapTextures(p));
  const models = {}; for (const [k, b64] of Object.entries(mod.default)) { const buf = Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer; models[k] = bake(await loader.parseAsync(buf, ''), k); }
  // lamps glow at night like the drawn lamp heads
  world.lampMats = []; for (const p of models.street_lamp_01.parts) if (/bulb|glass/.test(p.mat.name)) { p.mat.emissive = new THREE.Color(0xffd29a); p.mat.emissiveIntensity = 0; world.lampMats.push(p.mat); }
  const R = mulberry(9001), hw = M.ROAD_W / 2, spots = { lamp: [], hydrant: [], can: [], bench: [], planter: [], bag: [], barrier: [] };
  const free = (x, z, r = .6) => !M.onRoad(x, z, 0) && M.walkable(x, z) && !nearby(world.grid, x, z).some(b => x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r);
  // lamps: exactly where the drawn poles are (facing the road)
  (world.poles || []).forEach((p, i) => spots.lamp.push({ x: p[0], z: p[1], r: Math.atan2(p[2], p[3]), i }));
  // hydrants near block corners, curb side; barriers along industrial streets
  for (const s of M.roads) { if (s.bridge) continue; const vert = s.x1 === s.x2, len = vert ? s.z2 - s.z1 : s.x2 - s.x1;
    for (const [t, side] of [[hw + 5, 1], [len - hw - 5, -1]]) { if (R() > .55) continue; const x = vert ? s.x1 + side * (hw + .7) : s.x1 + t, z = vert ? s.z1 + t : s.z1 + side * (hw + .7); spots.hydrant.push({ x, z, r: vert ? (side > 0 ? -Math.PI / 2 : Math.PI / 2) : (side > 0 ? Math.PI : 0) }); }
    const [r0, c0] = M.toCell((s.x1 + s.x2) / 2, (s.z1 + s.z2) / 2); if (M.zoneAt(r0, c0) === 'X' && R() < .5) for (let t = 20; t < len - 20; t += 2.1) { const side = 1; spots.barrier.push({ x: vert ? s.x1 + side * (hw - .5) : s.x1 + t, z: vert ? s.z1 + t : s.z1 + side * (hw - .5), r: vert ? 0 : Math.PI / 2 }); } }
  // trash cans, planters and bags by shop doors
  for (const L of M.lots) { if (L.kind !== 'biz' && L.kind !== 'civic') continue; const d = L.door, tx = -d.nz, tz = d.nx;
    const put = (arr, along, out, extra) => { const x = d.x + d.nx * out + tx * along, z = d.z + d.nz * out + tz * along; if (free(x, z)) arr.push({ x, z, r: Math.atan2(d.nx, d.nz) + (extra || 0), s: .95 + R() * .1 }); };
    if (R() < .6) put(spots.can, 2.6, 1.6); if (R() < .45) { put(spots.planter, -2.6, .8); put(spots.planter, 2.6 + 1.3, .8); } if (R() < .3) { put(spots.bag, 3.4, 1.2, R() * 6); put(spots.bag, 3.9, 1.5, R() * 6); } }
  // benches in parks and by El stations
  for (let r = 0; r < M.N; r++) for (let c = 0; c < M.N; c++) { if (M.grid[r][c] !== 'G') continue; const x0 = M.cellX(c), z0 = M.cellZ(r); for (let k = 0; k < 5; k++) { const x = x0 + 14 + R() * 52, z = z0 + 14 + R() * 52; if (free(x, z, 1.4)) spots.bench.push({ x, z, r: ((R() * 4) | 0) * Math.PI / 2 }); } }
  // colliders: solid things you can't walk or drive through
  const col = (arr, hx, hz) => { for (const s of arr) { const c = Math.abs(Math.cos(s.r || 0)) > .5; const ax = c ? hx : hz, az = c ? hz : hx; addCollider(s.x - ax, s.z - az, s.x + ax, s.z + az, { prop: true }); } };
  col(spots.lamp, .16, .16); col(spots.hydrant, .2, .2); col(spots.can, .3, .3); col(spots.planter, .45, .22); col(spots.bench, 1.15, .32); col(spots.barrier, .78, .32);
  sets = { lamp: new PropSet(scene, models.street_lamp_01, spots.lamp, 160), hydrant: new PropSet(scene, models.fire_hydrant, spots.hydrant, 120), can: new PropSet(scene, models.metal_trash_can, spots.can, 120),
    bench: new PropSet(scene, models.modular_street_seating, spots.bench, 80), planter: new PropSet(scene, models.planter_box_01, spots.planter, 120), bag: new PropSet(scene, models.trashbag, spots.bag, 100, false),
    barrier: new PropSet(scene, models.concrete_road_barrier, spots.barrier, 160) };
  lampSet = sets.lamp; return Object.fromEntries(Object.entries(spots).map(([k, v]) => [k, v.length]));
}
let last = { x: 1e9, z: 1e9, t: 0 };
export function update(cx, cz, t) {
  if (!sets || (t - last.t < .5 && Math.abs(cx - last.x) + Math.abs(cz - last.z) < 8)) return; last = { x: cx, z: cz, t };
  for (const k in sets) sets[k].refresh(cx, cz, k === 'lamp' ? 130 : k === 'bag' ? 70 : 110);
  // drawn poles stand in for the real lamps beyond the radius; hide the ones the real lamps replace
  if (world.poleIdx) { const want = new Set([...lampSet.near].map(si => lampSet.spots[si].i)); const dirty = new Set();
    for (const [i, saved] of hidden) if (!want.has(i)) { for (const k of ['pole', 'head']) { const e = world.poleIdx[k].get(i); if (e) { e[0].setMatrixAt(e[1], saved[k]); dirty.add(e[0]); } } hidden.delete(i); }
    for (const i of want) if (!hidden.has(i)) { const saved = {}; for (const k of ['pole', 'head']) { const e = world.poleIdx[k].get(i); if (e) { const m = new THREE.Matrix4(); e[0].getMatrixAt(e[1], m); saved[k] = m; e[0].setMatrixAt(e[1], zero); dirty.add(e[0]); } } hidden.set(i, saved); }
    for (const m of dirty) m.instanceMatrix.needsUpdate = true; }
}
export const ready = () => !!sets;
function mulberry(a) { return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
