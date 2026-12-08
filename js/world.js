// VITA prototype — builds Port Sterling in 3D from map.js data.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as M from './map.js';
import * as T from './tex.js';
import * as A from './atlas.js';

const { CELL, N, HALF, ROAD_W, WALK } = M;
export const world = { lotInst: new Map(), lotDeco: new Map(), colliders: [], grid: new Map(), doorGrid: new Map(), nightMats: [], lampHeads: null, lampPos: [], turbines: [], trains: [], wheel: null, water: null, sky: null, snow: null };

// ---------- chunks: the 8 km city is drawn in 400 m tiles; only tiles near the camera are visible ----------
const CH = 400; const chunks = new Map(); world.chunks = chunks;
const chunkKey = (x, z) => Math.floor((x + HALF) / CH) + ',' + Math.floor((z + HALF) / CH);
function chunkGroup(x, z, near) { const k = chunkKey(x, z); let g = chunks.get(k); if (!g) { g = new THREE.Group(); const [i, j] = k.split(',').map(Number); g.userData = { cx: i * CH - HALF + CH / 2, cz: j * CH - HALF + CH / 2 }; g.userData.near = new THREE.Group(); g.add(g.userData.near); chunks.set(k, g); world.root.add(g); } return near ? g.userData.near : g; }
export function updateChunks(cx, cz, far = 1250, nearR = 420) { for (const g of chunks.values()) { const dx = Math.max(0, Math.abs(cx - g.userData.cx) - CH / 2), dz = Math.max(0, Math.abs(cz - g.userData.cz) - CH / 2), d2 = dx * dx + dz * dz; g.visible = d2 < far * far; g.userData.near.visible = d2 < nearR * nearR; } }
// split an instanced mesh into per-chunk instanced meshes (keeps colours, shadows and material)
const _m4 = new THREE.Matrix4(), _v3 = new THREE.Vector3(), _c = new THREE.Color();
export function splitInstanced(im, near = false) { const by = new Map(); for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, _m4); _v3.setFromMatrixPosition(_m4); const k = chunkKey(_v3.x, _v3.z); if (!by.has(k)) by.set(k, { x: _v3.x, z: _v3.z, idx: [] }); by.get(k).idx.push(i); }
  const out = new Map(); for (const [k, b] of by) { const c = new THREE.InstancedMesh(im.geometry, im.material, b.idx.length); c.castShadow = im.castShadow; c.receiveShadow = im.receiveShadow; c.renderOrder = im.renderOrder;
    b.idx.forEach((i, j) => { im.getMatrixAt(i, _m4); c.setMatrixAt(j, _m4); if (im.instanceColor) { im.getColorAt(i, _c); c.setColorAt(j, _c); } out.set(i, [c, j]); }); c.computeBoundingSphere(); chunkGroup(b.x, b.z, near).add(c); }
  im.removeFromParent(); return out; }
// move loose meshes / groups under the root into the chunk of their centre
const _box = new THREE.Box3();
function chunkify(root) { for (const o of [...root.children]) { if (o.userData.keep || chunks.has(o.userData.key) || o.userData.cx !== undefined) continue;
    if (o.isInstancedMesh) { const ids = o.userData.lotIds, role = o.userData.lotRole, map = splitInstanced(o, !!o.userData.near);
      if (ids) for (const [i, [c, j]] of map) { const e = { m: c, j, role, mat: new THREE.Matrix4() }; c.getMatrixAt(j, e.mat); (world.lotInst.get(ids[i]) || world.lotInst.set(ids[i], []).get(ids[i])).push(e); } continue; }
    _box.setFromObject(o); if (_box.isEmpty()) continue; const c = _box.getCenter(_v3); const size = Math.max(_box.max.x - _box.min.x, _box.max.z - _box.min.z); if (size > CH * 3) continue; // spans the whole map: leave it
    chunkGroup(c.x, c.z, !!o.userData.near).add(o); } }

// ---------- geometry batching (quads bucketed by chunk) ----------
class Batch { constructor() { this.b = new Map(); }
  quad(ax, az, bx, bz, y, uvScale = 1 / 8) { // axis-aligned quad
    const k = chunkKey((ax + bx) / 2, (az + bz) / 2); let q = this.b.get(k); if (!q) { q = { p: [], u: [], i: [], n: 0, x: (ax + bx) / 2, z: (az + bz) / 2 }; this.b.set(k, q); }
    const v = q.n; q.p.push(ax, y, az, bx, y, az, bx, y, bz, ax, y, bz); q.u.push(ax * uvScale, az * uvScale, bx * uvScale, az * uvScale, bx * uvScale, bz * uvScale, ax * uvScale, bz * uvScale); q.i.push(v, v + 2, v + 1, v, v + 3, v + 2); q.n += 4; }
  mesh(mat) { const holder = new THREE.Group(); holder.userData.keep = true; for (const q of this.b.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(q.u, 2)); g.setIndex(q.i); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; chunkGroup(q.x, q.z).add(m); } return holder; } }

// ---------- building shader ----------
const STY = {
  glass: { col: [0x6d8597, 0x5b7385, 0x7a92a4], win: 0x8fa9bb, fh: 3.6, cw: 1.6, mx: .04, my: .12, lit: .45, rough: .2, metal: .35, brick: 0, roof: 0x3a3f44 },
  stone: { col: [0xb9ad98, 0xa39782, 0xcfc6b4], win: 0x2a3440, fh: 3.8, cw: 2.4, mx: .22, my: .25, lit: .4, rough: .8, metal: 0, brick: 0, roof: 0x55524d },
  deco: { col: [0xd8c9a3, 0xc4b08a], win: 0x2d3640, fh: 3.8, cw: 2.0, mx: .3, my: .2, lit: .4, rough: .7, metal: .05, brick: 0, roof: 0x6b6150 },
  brown: { col: [0x7a4a33, 0x6b3f2a, 0x8a5a3c], win: 0x1f2830, fh: 3.3, cw: 2.6, mx: .28, my: .22, lit: .5, rough: .9, metal: 0, brick: 1, roof: 0x3b3530 },
  brick: { col: [0x8e3b2b, 0x9c4a35, 0x7b3324], win: 0x1f2830, fh: 3.2, cw: 2.4, mx: .27, my: .24, lit: .45, rough: .9, metal: 0, brick: 1, roof: 0x3a3530 },
  rust: { col: [0x8a4a32, 0x7d4230], win: 0x262c30, fh: 2.9, cw: 3.0, mx: .32, my: .3, lit: .55, rough: .95, metal: 0, brick: 1, roof: 0x3a3632 },
  frame: { col: [0x8e9aa0, 0xa7a08c, 0x6f8a8f, 0xb3a37e], win: 0x232a30, fh: 3.1, cw: 2.6, mx: .3, my: .25, lit: .5, rough: .9, metal: 0, brick: 0, roof: 0x45403a },
  ware: { col: [0x7c7f80, 0x8b7a66, 0x6a6e70], win: 0x30383d, fh: 5, cw: 4.5, mx: .2, my: .38, lit: .15, rough: .95, metal: .1, brick: 0, roof: 0x4a4d4f },
  white: { col: [0xeeeeea, 0xe5e2da, 0xf4f3ef], win: 0x5f8297, fh: 3.4, cw: 1.8, mx: .08, my: .18, lit: .5, rough: .5, metal: .2, brick: 0, roof: 0xbdbab3 },
  stucco: { col: [0xe0c9a6, 0xd9b99b, 0xe8dcc5, 0xc7d3c4], win: 0x34434d, fh: 3.4, cw: 3.0, mx: .25, my: .25, lit: .4, rough: .9, metal: 0, brick: 0, roof: 0x8b7d6b },
  mall: { col: [0xd9cbb0, 0xc9bfa8], win: 0x34434d, fh: 6.5, cw: 6, mx: .08, my: .2, lit: .8, rough: .9, metal: 0, brick: 0, roof: 0x77736c },
  house: { col: [0xd8d3c4, 0x9fb1bc, 0xc2a385, 0xe9e4d6, 0x8e9a7c, 0xb98a72], win: 0x2a3138, fh: 2.8, cw: 2.8, mx: .3, my: .3, lit: .55, rough: .9, metal: 0, brick: 0, roof: 0x4a3f38 },
  villa: { col: [0xf1ede4, 0xe8e1d2], win: 0x6d8ea3, fh: 4.5, cw: 3.5, mx: .1, my: .12, lit: .6, rough: .6, metal: .1, brick: 0, roof: 0xd9d4ca },
  ranch: { col: [0xb9a07c, 0xa88d68], win: 0x2a3138, fh: 3, cw: 3.5, mx: .3, my: .3, lit: .5, rough: .95, metal: 0, brick: 0, roof: 0x5a4636 },
  barn: { col: [0x8b2c22], win: 0x8b2c22, fh: 9, cw: 9, mx: .5, my: .5, lit: 0, rough: .95, metal: 0, brick: 0, roof: 0x3d3d3d },
};
const FACADE = { glass: ['concrete_tile_facade', .35], stone: ['large_sandstone_blocks', .45], deco: ['plaster_grey_04', 1], brown: ['brown_brick_02', .3], brick: ['brick_wall_02', .25],
  rust: ['brick_wall_02', .55], frame: ['painted_plaster_wall', 1], ware: ['corrugated_iron_02', .7], white: ['plaster_grey_04', 1], stucco: ['plastered_wall_02', 1], mall: ['concrete_wall_008', .8],
  house: ['painted_plaster_wall', 1], villa: ['plastered_wall_02', 1], ranch: ['plastered_wall_02', 1], barn: ['painted_plaster_wall', 1] };
function buildingMaterial(s) {
  const m = new THREE.MeshStandardMaterial({ roughness: s.rough, metalness: s.metal });
  const u = { uFH: { value: s.fh }, uCW: { value: s.cw }, uM: { value: new THREE.Vector2(s.mx, s.my) }, uWin: { value: new THREE.Color(s.win) }, uRoof: { value: new THREE.Color(s.roof) }, uLit: { value: s.lit }, uNight: { value: 0 }, uBrick: { value: s.brick }, uGF: { value: s === STY.house || s === STY.villa || s === STY.ranch ? 0 : 1 },
    tFD: { value: null }, tFN: { value: null }, tFR: { value: null }, tRD: { value: null }, uFOn: { value: 0 }, uFS: { value: 2 }, uFT: { value: 1 }, uFA: { value: new THREE.Color(.3, .3, .3) }, uRS: { value: 3 }, uRA: { value: new THREE.Color(.25, .25, .25) } };
  m.userData.style = s;
  m.userData.u = u;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; varying vec3 vScale;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        mat4 vtxIM = modelMatrix * instanceMatrix; vec4 wpp = vtxIM * vec4(transformed,1.0); vWP = wpp.xyz; vWN = normalize(mat3(vtxIM) * objectNormal);
        vScale = vec3(length(vtxIM[0].xyz), length(vtxIM[1].xyz), length(vtxIM[2].xyz));`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vWP; varying vec3 vWN; varying vec3 vScale; uniform float uFH,uCW,uLit,uNight,uBrick,uGF; uniform vec2 uM; uniform vec3 uWin,uRoof;
        uniform sampler2D tFD, tFN, tFR, tRD; uniform float uFOn, uFS, uFT, uRS; uniform vec3 uFA, uRA;
        float h21(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 nn = normalize(vWN); float wall = 1.0 - step(0.6, abs(nn.y)); float roofF = step(0.6, nn.y);
        vec2 uvw = abs(nn.x) > 0.5 ? vec2(vWP.z, vWP.y) : vec2(vWP.x, vWP.y);
        vec2 g = vec2(uvw.x / uCW, uvw.y / uFH); vec2 ce = floor(g); vec2 fr = fract(g);
        float topCut = step(uvw.y, vScale.y - 0.9);
        float wmask = step(uM.x, fr.x) * step(fr.x, 1.0 - uM.x) * step(uM.y, fr.y) * step(fr.y, 1.0 - uM.y * 0.6) * wall * topCut * step(uGF * 4.2, uvw.y);
        float hsh = h21(ce + floor(vWP.xz * 0.37) * 1.7 + nn.xz * 13.0);
        float edge = min(min(fr.x - uM.x, 1.0 - uM.x - fr.x) * uCW, min(fr.y - uM.y, 1.0 - uM.y * 0.6 - fr.y) * uFH);
        float frameM = wmask * (1.0 - step(0.065, edge)) + wmask * (1.0 - step(0.025, abs(fr.x - 0.5) * uCW)) * step(1.1, uCW * (1.0 - 2.0 * uM.x));
        frameM = min(frameM, 1.0); float glass = wmask * (1.0 - frameM);
        float sill = wall * topCut * step(uGF * 4.2, uvw.y) * step(uM.x - 0.02, fr.x) * step(fr.x, 1.0 - uM.x + 0.02) * step(uM.y - 0.06 / uFH, fr.y) * step(fr.y, uM.y) * (1.0 - wmask);
        float blind = glass * step(0.62, fract(hsh * 13.1)) * step(1.0 - uM.y * 0.6 - (0.25 + 0.4 * fract(hsh * 3.7)) * (1.0 - 1.6 * uM.y), fr.y);
        vec2 fuv = uvw / uFS + vec2(h21(floor(vWP.xz * 0.023) + 3.1), h21(floor(vWP.xz * 0.023) + 7.7)) * 7.0; // per-building offset: neighbours don't repeat
        if (uFOn > 0.5) { vec3 ph = texture2D(tFD, fuv).rgb; vec3 base = diffuseColor.rgb; diffuseColor.rgb = mix(ph * (0.92 + 0.16 * h21(floor(vWP.xz * 0.023))), base * ph / max(uFA, vec3(0.02)), uFT); }
        else if (uBrick > 0.5) { vec2 bp = uvw * vec2(4.0, 13.0); bp.x += step(1.0, mod(floor(bp.y), 2.0)) * 0.5; float bn = h21(floor(bp)); diffuseColor.rgb *= 0.9 + 0.2 * bn; diffuseColor.rgb *= mix(1.0, 0.7, step(0.92, fract(bp.y)) + step(0.95, fract(bp.x))); }
        float gfz = wall * uGF * (1.0 - step(4.2, uvw.y)); // ground floor: darker plinth with shopfront glass
        float shop = gfz * step(0.12, fract(uvw.x / 6.0)) * step(fract(uvw.x / 6.0), 0.88) * step(0.4, uvw.y) * step(uvw.y, 3.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.55, gfz);
        vec3 gl = uWin * (0.75 + 0.5 * hsh) * mix(0.55, 1.0, smoothstep(0.0, 0.14, edge)); // glass, darker in the recess
        diffuseColor.rgb = mix(diffuseColor.rgb, gl, glass);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.76, 0.68) * (0.85 + 0.2 * hsh), blind);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.09), vec3(0.85, 0.84, 0.8), step(0.5, fract(uFH * 7.31 + uCW))), frameM);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.6, 0.56), sill);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16,0.2,0.24), shop);
        vec3 rooft = uFOn > 0.5 ? texture2D(tRD, vWP.xz / uRS).rgb / max(uRA, vec3(0.02)) : vec3(0.85 + 0.3 * h21(floor(vWP.xz)));
        diffuseColor.rgb = mix(diffuseColor.rgb, uRoof * rooft, roofF);
        diffuseColor.rgb *= mix(1.0, 0.82, wall * (1.0 - smoothstep(0.0, 14.0, vWP.y)) * 0.6);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n if (uFOn > 0.5) roughnessFactor = mix(roughnessFactor, clamp(texture2D(tFR, fuv).r * 1.08, 0.3, 1.0), wall);\n roughnessFactor = mix(roughnessFactor, 0.06, glass); roughnessFactor = mix(roughnessFactor, 0.32, shop); roughnessFactor = mix(roughnessFactor, 0.55, blind + frameM + sill);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (uFOn > 0.5 && wall > 0.5 && wmask + sill + shop < 0.5) { vec3 tn = texture2D(tFN, fuv).xyz * 2.0 - 1.0; tn.xy *= 1.15;
          vec3 T = abs(nn.x) > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0); vec3 wn = normalize(T * tn.x + vec3(0.0, 1.0, 0.0) * tn.y + nn * tn.z);
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, 0.6, glass * (1.0 - blind) * (1.0 - uNight)); metalnessFactor *= 1.0 - frameM - sill;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += (glass + blind * 0.6) * step(hsh, uLit) * uNight * vec3(1.0, 0.72, 0.42) * (0.18 + 0.42 * fract(hsh * 7.3));
        { float bay = floor(uvw.x / 6.0); float lit = step(0.3, fract(sin(bay * 12.9898 + hsh * 78.233) * 43758.5453)); totalEmissiveRadiance += shop * uNight * lit * vec3(1.0, 0.78, 0.5) * (0.05 + 0.07 * smoothstep(0.4, 3.0, uvw.y)); }`);
  };
  world.nightMats.push(m); return m;
}

// ---------- spatial grids ----------
function gridAdd(map, x, z, item) { const k = Math.floor(x / 40) + ',' + Math.floor(z / 40); if (!map.has(k)) map.set(k, []); map.get(k).push(item); }
export function nearby(map, x, z) { const out = []; const gx = Math.floor(x / 40), gz = Math.floor(z / 40); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = map.get((gx + i) + ',' + (gz + j)); if (a) out.push(...a); } return out; }
export function addCollider(x0, z0, x1, z1, tag) { const b = { x0, z0, x1, z1, tag }; world.colliders.push(b); for (let x = Math.floor(x0 / 40); x <= Math.floor(x1 / 40); x++) for (let z = Math.floor(z0 / 40); z <= Math.floor(z1 / 40); z++) { const k = x + ',' + z; if (!world.grid.has(k)) world.grid.set(k, []); world.grid.get(k).push(b); } }
export function collide(p, rad) { // p: {x,z}; pushes out of boxes; returns true if hit
  let hit = false; const gx = Math.floor(p.x / 40), gz = Math.floor(p.z / 40); const a = world.grid.get(gx + ',' + gz); if (!a) return false;
  for (const b of a) { if (b.tag && b.tag.open) continue;
    const cx = Math.max(b.x0, Math.min(p.x, b.x1)), cz = Math.max(b.z0, Math.min(p.z, b.z1)); const dx = p.x - cx, dz = p.z - cz; const d2 = dx * dx + dz * dz;
    if (d2 < rad * rad) { hit = true; if (d2 > 1e-6) { const d = Math.sqrt(d2); p.x = cx + dx / d * rad; p.z = cz + dz / d * rad; } else { const l = p.x - b.x0, r = b.x1 - p.x, t = p.z - b.z0, bo = b.z1 - p.z; const m = Math.min(l, r, t, bo); if (m === l) p.x = b.x0 - rad; else if (m === r) p.x = b.x1 + rad; else if (m === t) p.z = b.z0 - rad; else p.z = b.z1 + rad; } }
  }
  return hit;
}

// ---------- build ----------
export function build(scene, onProgress = () => {}) {
  const root = new THREE.Group(); scene.add(root); world.root = root;
  // Ground per zone
  const mats = {
    pave: new THREE.MeshStandardMaterial({ map: T.sidewalk(), color: 0xc9c6bf, roughness: .95 }),
    grass: new THREE.MeshStandardMaterial({ map: T.grass(.45), roughness: .95 }),
    sand: new THREE.MeshStandardMaterial({ map: T.sand(), roughness: 1 }),
    dirt: new THREE.MeshStandardMaterial({ map: T.grass(.2), color: 0xe6dcc4, roughness: 1 }),
    asphalt: new THREE.MeshStandardMaterial({ map: T.asphalt(), roughness: .85 }),
    walk: new THREE.MeshStandardMaterial({ map: T.sidewalk(), roughness: .9 }),
    line: new THREE.MeshBasicMaterial({ color: 0xd8b13a }), white: new THREE.MeshBasicMaterial({ color: 0xdedede }),
  };
  mats.asphalt.map.repeat.set(1, 1); world.mats = mats; world.bmats = [];
  const B = { pave: new Batch(), grass: new Batch(), sand: new Batch(), dirt: new Batch() };
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const z = M.grid[r][c]; if (M.isWaterZ(z)) continue; const x0 = M.cellX(c), z0 = M.cellZ(r);
    const sb = z === 'A' && r >= M.ASH.sbR && r < M.ASH.sbR + 6 && c >= M.ASH.sbC && c < M.ASH.sbC + 6; const k = sb ? 'grass' : 'DCQNMARKTISO'.includes(z) ? 'pave' : z === 'B' ? 'sand' : (z === 'X' || z === 'F') ? 'dirt' : 'grass';
    B[k].quad(x0, z0, x0 + CELL, z0 + CELL, 0, 1 / 6);
  }
  for (const k in B) root.add(B[k].mesh(mats[k]));
  // Water — one big plane below land quads
  // (Phase 4, VITA-BUG-0091) Water read as recoloured ground: one flat colour with no surface. It now has a ripple normal map
  // generated here (no external asset) that drifts slowly and is pinned to the world (not to the camera as the plane follows
  // it), a deeper colour, and a low roughness with some metalness so the sky and the sun glint on the ripples.
  const ripple = (() => { const N2 = 256, cv = document.createElement('canvas'); cv.width = cv.height = N2; const g = cv.getContext('2d'), im = g.createImageData(N2, N2); const h = new Float32Array(N2 * N2); const TAU = Math.PI * 2;
    const waves = [[3, 1, .9, 0], [-2, 4, .7, 1.3], [5, -3, .45, 2.1], [1, 7, .35, .4], [-7, -2, .3, 2.8], [9, 5, .18, 1.1], [-4, 11, .14, .2]];
    for (let y = 0; y < N2; y++) for (let x = 0; x < N2; x++) { let v = 0; for (const [a, b, amp, ph] of waves) v += amp * Math.sin(TAU * (a * x + b * y) / N2 + ph); h[y * N2 + x] = v; }
    for (let y = 0; y < N2; y++) for (let x = 0; x < N2; x++) { const dx = h[y * N2 + (x + 1) % N2] - h[y * N2 + (x + N2 - 1) % N2], dy = h[((y + 1) % N2) * N2 + x] - h[((y + N2 - 1) % N2) * N2 + x]; const nx = -dx * 2.2, ny = -dy * 2.2, nz = 1, l = Math.hypot(nx, ny, nz); const i = (y * N2 + x) * 4;
      im.data[i] = (nx / l * .5 + .5) * 255; im.data[i + 1] = (ny / l * .5 + .5) * 255; im.data[i + 2] = (nz / l * .5 + .5) * 255; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0); const tx = new THREE.CanvasTexture(cv); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(6000 / 14, 6000 / 14); return tx; })();
  const wmat = new THREE.MeshStandardMaterial({ color: 0x123349, roughness: .06, metalness: .55, normalMap: ripple, normalScale: new THREE.Vector2(.55, .55), envMapIntensity: 1.2 });
  world.waterTex = ripple;
  const water = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), wmat); water.rotation.x = -Math.PI / 2; water.position.y = -0.6; water.userData.keep = true; water.frustumCulled = false; root.add(water); world.water = water;
  // embankment walls (land edge facing water)
  const emb = new Batch(); const embGeo = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { if (M.isWaterZ(M.grid[r][c])) continue; const x0 = M.cellX(c), z0 = M.cellZ(r);
    const sides = [[r - 1, c, x0, z0, x0 + CELL, z0], [r + 1, c, x0, z0 + CELL, x0 + CELL, z0 + CELL], [r, c - 1, x0, z0, x0, z0 + CELL], [r, c + 1, x0 + CELL, z0, x0 + CELL, z0 + CELL]];
    for (const [rr, cc, ax, az, bx, bz] of sides) if (M.isWaterZ(M.zoneAt(rr, cc))) embGeo.push([ax, az, bx, bz]); }
  { const embMat = new THREE.MeshStandardMaterial({ color: 0x6d6a64, roughness: 1, side: THREE.DoubleSide }); const by = new Map(); for (const e of embGeo) { const k = chunkKey((e[0] + e[2]) / 2, (e[1] + e[3]) / 2); if (!by.has(k)) by.set(k, []); by.get(k).push(e); }
    for (const arr of by.values()) { const p = [], idx = []; let n = 0; for (const [ax, az, bx, bz] of arr) { p.push(ax, 0, az, bx, 0, bz, bx, -2.5, bz, ax, -2.5, az); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); chunkGroup(arr[0][0], arr[0][1]).add(new THREE.Mesh(g, embMat)); } }
  onProgress(.15);

  // Roads
  const RB = new Batch(), SB = new Batch(), LB = new Batch(), bridgeSegs = [];
  const hw = ROAD_W / 2;
  for (const s of M.roads) {
    if (s.x1 === s.x2) { const x = s.x1; RB.quad(x - hw, s.z1, x + hw, s.z2, .03, 1 / 12); SB.quad(x - hw - WALK, s.z1 + hw, x - hw, s.z2 - hw, .14, 1 / 4); SB.quad(x + hw, s.z1 + hw, x + hw + WALK, s.z2 - hw, .14, 1 / 4);
      for (let z = s.z1 + hw + 3; z < s.z2 - hw - 3; z += 6) LB.quad(x - .08, z, x + .08, z + 3, .05); }
    else { const z = s.z1; RB.quad(s.x1, z - hw, s.x2, z + hw, .03, 1 / 12); SB.quad(s.x1 + hw, z - hw - WALK, s.x2 - hw, z - hw, .14, 1 / 4); SB.quad(s.x1 + hw, z + hw, s.x2 - hw, z + hw + WALK, .14, 1 / 4);
      for (let x = s.x1 + hw + 3; x < s.x2 - hw - 3; x += 6) LB.quad(x, z - .08, x + 3, z + .08, .05); }
    if (s.bridge) bridgeSegs.push(s);
  }
  for (const [k] of M.nodes) { const [x, z] = M.parseNode(k); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const ax = x + sx * hw, az = z + sz * hw; SB.quad(Math.min(ax, ax + sx * WALK), Math.min(az, az + sz * WALK), Math.max(ax, ax + sx * WALK), Math.max(az, az + sz * WALK), .14, 1 / 4); } }
  root.add(RB.mesh(mats.asphalt), SB.mesh(mats.walk), LB.mesh(mats.line));
  // bridge structure: girders + railings
  const steel = new THREE.MeshStandardMaterial({ color: 0x4f5d63, roughness: .6, metalness: .5 });
  for (const s of bridgeSegs) { const vert = s.x1 === s.x2, len = vert ? s.z2 - s.z1 : s.x2 - s.x1, cx = (s.x1 + s.x2) / 2, cz = (s.z1 + s.z2) / 2;
    const under = new THREE.Mesh(new THREE.BoxGeometry(vert ? ROAD_W + WALK * 2 : len, 1.4, vert ? len : ROAD_W + WALK * 2), steel); under.position.set(cx, -.7, cz); root.add(under);
    for (const sd of [-1, 1]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(vert ? .25 : len, 1.1, vert ? len : .25), steel); rail.position.set(cx + (vert ? sd * (hw + WALK) : 0), .7, cz + (vert ? 0 : sd * (hw + WALK))); root.add(rail);
      const truss = new THREE.Mesh(new THREE.BoxGeometry(vert ? .4 : len, .4, vert ? len : .4), steel); truss.position.set(rail.position.x, 5, rail.position.z); root.add(truss);
      for (let t = 0; t <= len; t += 10) { const post = new THREE.Mesh(new THREE.BoxGeometry(.35, 5, .35), steel); post.position.set(vert ? rail.position.x : s.x1 + t, 2.5, vert ? s.z1 + t : rail.position.z); root.add(post); } } }
  onProgress(.3);

  // Buildings (instanced per style)
  const byStyle = {}; for (const L of M.lots) (byStyle[L.style] ||= []).push(L);
  const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, .5, 0);
  const prism = (() => { const g = new THREE.BufferGeometry(); const p = [-.5, 0, -.5, .5, 0, -.5, 0, 1, -.5, -.5, 0, .5, .5, 0, .5, 0, 1, .5]; const i = [0, 2, 1, 3, 4, 5, 0, 3, 5, 0, 5, 2, 1, 2, 5, 1, 5, 4, 0, 1, 4, 0, 4, 3]; g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(i); return g.toNonIndexed(); })(); prism.computeVertexNormals();
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  for (const style in byStyle) {
    if (style === 'stadium') continue; const s = STY[style] || STY.stone; const arr = byStyle[style];
    const bm = buildingMaterial(s); world.bmats.push(bm); const im = new THREE.InstancedMesh(box, bm, arr.length); im.castShadow = true; im.receiveShadow = true;
    arr.forEach((L, i) => { dummy.position.set(L.x, 0, L.z); dummy.scale.set(L.w, L.h, L.d); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); col.setHex(s.col[L.id % s.col.length]).multiplyScalar(.9 + (L.id * 37 % 20) / 100); im.setColorAt(i, col);
      addCollider(L.x - L.w / 2, L.z - L.d / 2, L.x + L.w / 2, L.z + L.d / 2, L); gridAdd(world.doorGrid, L.door.x, L.door.z, L); });
    im.userData.lotIds = arr.map(L => L.id); im.userData.lotRole = 'body'; root.add(im);
    if (style === 'house' || style === 'barn' || style === 'ranch') { // gable roofs
      const rm = new THREE.InstancedMesh(prism, new THREE.MeshStandardMaterial({ color: s.roof, roughness: .9 }), arr.length); rm.castShadow = true;
      arr.forEach((L, i) => { dummy.position.set(L.x, L.h, L.z); const along = L.w > L.d; dummy.scale.set(along ? L.d + .8 : L.w + .8, style === 'barn' ? 4 : 3, along ? L.w + .8 : L.d + .8); dummy.rotation.set(0, along ? Math.PI / 2 : 0, 0); dummy.updateMatrix(); rm.setMatrixAt(i, dummy.matrix); }); rm.userData.lotIds = arr.map(L => L.id); rm.userData.lotRole = 'roof'; root.add(rm);
    }
  }
  // Architectural trim, so a building reads as a building rather than a box: a moulded cornice along the roofline,
  // rounded corner pilasters that soften every vertical edge, a base course at the sidewalk, and rooftop water tanks
  // and plant on the older blocks. All instanced (one mesh per piece across the city), tinted per building.
  { const prof = pts => { const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]); for (const q of pts.slice(1)) sh.lineTo(q[0], q[1]); return sh; };
    // a bar of fixed cross-section (x = out from the wall, y = up) running 1 unit along +X, centred
    const bar = pts => { const g = new THREE.ExtrudeGeometry(prof(pts), { depth: 1, bevelEnabled: false, curveSegments: 6 }); g.translate(0, 0, -.5); g.rotateY(-Math.PI / 2); g.computeVertexNormals(); return g; }; // x = length, z = out
    const CORN = bar([[-.05, -.62], [.07, -.62], [.07, -.52], [.13, -.46], [.2, -.3], [.27, -.22], [.36, -.16], [.4, -.08], [.4, 0], [-.05, 0]]);
    const CAP = bar([[-.05, -.3], [.1, -.3], [.12, -.22], [.12, 0], [-.05, 0]]);
    const BASE = bar([[-.05, 0], [.09, 0], [.09, .55], [.05, .62], [-.05, .62]]);
    const PIL = (() => { const r = .1, h = .3, sh = new THREE.Shape(); sh.moveTo(-h + r, -h); sh.lineTo(h - r, -h); sh.quadraticCurveTo(h, -h, h, -h + r); sh.lineTo(h, h - r); sh.quadraticCurveTo(h, h, h - r, h); sh.lineTo(-h + r, h); sh.quadraticCurveTo(-h, h, -h, h - r); sh.lineTo(-h, -h + r); sh.quadraticCurveTo(-h, -h, -h + r, -h);
      const g = new THREE.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false, curveSegments: 5 }); g.rotateX(-Math.PI / 2); g.computeVertexNormals(); return g; })();
    const TANK = (() => { const parts = [new THREE.CylinderGeometry(1.4, 1.4, 2.6, 14).translate(0, 3.1, 0), new THREE.ConeGeometry(1.55, 1, 14).translate(0, 4.9, 0)]; for (const [x, z] of [[-.9, -.9], [.9, -.9], [-.9, .9], [.9, .9]]) parts.push(new THREE.CylinderGeometry(.08, .08, 1.8, 5).translate(x, .9, z));
      return mergeGeometries(parts.map(g => g.index ? g.toNonIndexed() : g)); })();
    const PLANT = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);
    const tmat = new THREE.MeshStandardMaterial({ roughness: .85 }), tank = new THREE.MeshStandardMaterial({ color: 0x6b4a33, roughness: .95 }), plant = new THREE.MeshStandardMaterial({ color: 0x8c9196, roughness: .6, metalness: .3 });
    const KIND = { stone: 'corn', deco: 'corn', brown: 'corn', brick: 'corn', rust: 'cap', frame: 'cap', stucco: 'cap', white: 'cap', glass: 'cap', mall: 'cap', ware: 'cap', villa: 'cap' };
    const runs = { corn: [], cap: [], base: [], pil: [], tank: [], plant: [] }; const c0 = new THREE.Color(), c1 = new THREE.Color();
    for (const L of M.lots) { const k = KIND[L.style]; if (!k || L.h < 4 || Math.min(L.w, L.d) < 4) continue; const st = STY[L.style];
      c0.setHex(st.col[L.id % st.col.length]).multiplyScalar(.9 + (L.id * 37 % 20) / 100); // the wall colour
      const trimCol = st.brick ? c1.setHex(0xcfc4ae).getHex() : c1.copy(c0).multiplyScalar(L.style === 'glass' ? .55 : 1.12).getHex(), baseCol = c1.copy(c0).multiplyScalar(.62).getHex();
      const x0 = L.x - L.w / 2, x1 = L.x + L.w / 2, z0 = L.z - L.d / 2, z1 = L.z + L.d / 2, d = L.door;
      const sides = [['z1', L.x, z1, 0, L.w], ['z0', L.x, z0, Math.PI, L.w], ['x1', x1, L.z, Math.PI / 2, L.d], ['x0', x0, L.z, -Math.PI / 2, L.d]];
      for (const [nm, cx, cz, ry, len] of sides) { runs[k].push([cx, L.h, cz, ry, len + (k === 'corn' ? .8 : .24), trimCol, L.id]);
        const isDoor = (nm === 'x0' && d.nx < 0) || (nm === 'x1' && d.nx > 0) || (nm === 'z0' && d.nz < 0) || (nm === 'z1' && d.nz > 0);
        if (L.style === 'glass' || L.style === 'mall') continue;
        if (!isDoor) runs.base.push([cx, 0, cz, ry, len + .18, baseCol, L.id]);
        else { const along = nm[0] === 'z' ? 'x' : 'z', lo = along === 'x' ? x0 : z0, hi = along === 'x' ? x1 : z1, c = along === 'x' ? d.x : d.z, sg = (ry === 0 || ry === Math.PI / 2) ? 1 : -1; // the base course stops either side of the door
          for (const [a, b2] of [[lo - .09, c - 1.2], [c + 1.2, hi + .09]]) if (b2 - a > .3) { const m = (a + b2) / 2; runs.base.push([along === 'x' ? m : cx, 0, along === 'x' ? cz : m, ry, b2 - a, baseCol, L.id]); } void sg; } }
      if (L.style !== 'glass' && L.style !== 'mall') for (const [px, pz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) runs.pil.push([px, 0, pz, 0, L.h - (k === 'corn' ? .55 : .25), trimCol, L.id]);
      const r = (L.id * 2654435761 >>> 0) / 4294967296;
      if ((L.style === 'brick' || L.style === 'brown' || L.style === 'rust') && L.h > 11 && L.w > 9 && L.d > 9 && r < .45) runs.tank.push([L.x + (r - .2) * L.w * .5, L.h, L.z - L.d * .18, 0, 1, 0, L.id]);
      if ((L.style === 'glass' || L.style === 'stone' || L.style === 'deco' || L.style === 'white') && L.h > 9 && L.w > 10 && L.d > 10) { runs.plant.push([L.x - L.w * .18, L.h, L.z + L.d * .12, 0, 1, 0, L.id]); if (r > .5) runs.plant.push([L.x + L.w * .2, L.h, L.z - L.d * .15, 0, 1, 0, L.id]); } }
    const place = (geo, mat, list, sc, tint) => { if (!list.length) return; const im = new THREE.InstancedMesh(geo, mat, list.length); im.castShadow = true; im.receiveShadow = true;
      list.forEach(([x, y, z, ry, len, colr], i) => { dummy.position.set(x, y, z); dummy.rotation.set(0, ry, 0); sc(dummy.scale, len); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); if (tint) im.setColorAt(i, col.setHex(colr)); });
      im.userData.lotIds = list.map(e => e[6]); im.userData.lotRole = 'trim'; root.add(im); };
    place(CORN, tmat, runs.corn, (v, l) => v.set(l, 1, 1), true); place(CAP, tmat, runs.cap, (v, l) => v.set(l, 1, 1), true); place(BASE, tmat, runs.base, (v, l) => v.set(l, 1, 1), true);
    place(PIL, tmat, runs.pil, (v, l) => v.set(1, l, 1), true); place(TANK, tank, runs.tank, v => v.set(1, 1, 1), false); place(PLANT, plant, runs.plant, v => v.set(3.2, 1.6, 2.2), false); }
  // Stadium
  for (const L of byStyle.stadium || []) { const g = new THREE.Mesh(new THREE.CylinderGeometry(L.w * .6, L.w * .66, 22, 40, 1, true), new THREE.MeshStandardMaterial({ color: 0xbfbab0, roughness: .8, side: THREE.DoubleSide })); g.position.set(L.x, 11, L.z); g.scale.z = L.d / L.w * 1.2; root.add(g);
    const fld = new THREE.Mesh(new THREE.PlaneGeometry(L.w, L.d), new THREE.MeshStandardMaterial({ color: 0x3f7d3a })); fld.rotation.x = -Math.PI / 2; fld.position.set(L.x, .2, L.z); root.add(fld); addCollider(L.x - L.w / 2, L.z - L.d / 2, L.x + L.w / 2, L.z + L.d / 2, L); gridAdd(world.doorGrid, L.door.x, L.door.z, L); }
  onProgress(.5);

  // Doors, awnings, signs
  const doorM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: .6 }), M.lots.length);
  M.lots.forEach((L, i) => { const d = L.door; dummy.position.set(d.x - d.nx * .55, 1.15, d.z - d.nz * .55); dummy.rotation.set(0, 0, 0); dummy.scale.set(d.nx ? .2 : 1.6, 2.3, d.nx ? 1.6 : .2); dummy.updateMatrix(); doorM.setMatrixAt(i, dummy.matrix); });
  doorM.userData.near = true; doorM.userData.lotIds = M.lots.map(L => L.id); doorM.userData.lotRole = 'door'; root.add(doorM);
  // a door surround on every entrance (Phase 4, VITA-BUG-0090): windows are part of the facade texture, so a ground-floor
  // window could be drawn straight through the door. A solid frame (jambs and lintel) stands just proud of the wall around
  // each door, so a window can never cross a door opening. It goes with the door when the building is opened up.
  const surM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x5b5650, roughness: .85 }), M.lots.length);
  M.lots.forEach((L, i) => { const d = L.door; dummy.position.set(d.x - d.nx * .62, 1.5, d.z - d.nz * .62); dummy.rotation.set(0, 0, 0); dummy.scale.set(d.nx ? .2 : 2.5, 3.0, d.nx ? 2.5 : .2); dummy.updateMatrix(); surM.setMatrixAt(i, dummy.matrix); });
  surM.userData.near = true; surM.userData.lotIds = M.lots.map(L => L.id); surM.userData.lotRole = 'door'; root.add(surM);
  // Storefront signs. Every business has a unique name (7,979 of them), and one 512x96 glow-blurred canvas per name cost ~1.5 GB of
  // canvas memory plus a 20+ s synchronous draw during loading, which crashed phones and weaker desktops. Each sign now starts on a
  // shared plate for its trade (a few dozen textures); signStream() below gives the signs near the camera their real name, a few per
  // tick, keeps at most SIGN_CAP name textures alive and frees the rest.
  const signCache = new Map();
  const signMat = (name, colors) => { const k = name + '|' + colors[0] + colors[1]; if (signCache.has(k)) return signCache.get(k); const t = T.signTex(name.toUpperCase(), { bg: colors[0], fg: colors[1], glow: true });
    const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .15, roughness: .5 }); world.nightMats.push(m); m.userData.sign = true; signCache.set(k, m); return m; };
  world.signs = []; world.signGrid = new Map(); world.signNames = new Map(); world.signNightMats = new Set();
  const signGeo = new THREE.PlaneGeometry(6, 1.1), awnGeo = new THREE.BoxGeometry(1, .2, 1), awnCache = new Map();
  for (const L of M.lots) { if (L.kind !== 'biz' && L.kind !== 'civic') continue; const def = L.kind === 'biz' ? M.BIZ[L.type] : M.CIVIC[L.type]; const d = L.door;
    const plate = signMat(TRADE[L.type] || L.type, def.sign); const sm = new THREE.Mesh(signGeo, plate); sm.position.set(d.x - d.nx * .5, 3.6, d.z - d.nz * .5); sm.lookAt(d.x + d.nx * 10, 3.6, d.z + d.nz * 10); sm.userData.near = true; root.add(sm);
    { const e = { mesh: sm, name: L.name, colors: def.sign, plate, x: sm.position.x, z: sm.position.z, named: null }; world.signs.push(e); const gk = Math.floor(e.x / SIGN_CELL) + ',' + Math.floor(e.z / SIGN_CELL); (world.signGrid.get(gk) || world.signGrid.set(gk, []).get(gk)).push(e); } (world.lotDeco.get(L.id) || world.lotDeco.set(L.id, []).get(L.id)).push(sm);
    const awc = def.sign[0] === '#ffffff' || def.sign[0] === '#f8f8f8' ? def.sign[1] : def.sign[0]; if (!awnCache.has(awc)) awnCache.set(awc, new THREE.MeshStandardMaterial({ color: awc, roughness: .8 })); const aw = new THREE.Mesh(awnGeo, awnCache.get(awc)); aw.userData.near = true; aw.position.set(d.x + d.nx * .3, 2.85, d.z + d.nz * .3); aw.scale.set(d.nx ? 1.6 : 4.5, 1, d.nx ? 4.5 : 1.6); aw.rotation.set(d.nz * .25, 0, -d.nx * .25); root.add(aw); world.lotDeco.get(L.id).push(aw); }
  onProgress(.6);

  // Streetlights
  const poles = [], lampP = [];
  for (const s of M.roads) { if (s.bridge) continue; const vert = s.x1 === s.x2; for (let t = 14; t < CELL - 10; t += 26) { const side = ((t / 26) | 0) % 2 ? 1 : -1; const x = vert ? s.x1 + side * (hw + 1) : s.x1 + t, z = vert ? s.z1 + t : s.z1 + side * (hw + 1); poles.push([x, z, vert ? -side : 0, vert ? 0 : -side]); } }
  const poleM = new THREE.InstancedMesh(new THREE.CylinderGeometry(.09, .13, 7, 6).translate(0, 3.5, 0), new THREE.MeshStandardMaterial({ color: 0x2c3236, metalness: .6, roughness: .5 }), poles.length);
  const headMat = new THREE.MeshStandardMaterial({ color: 0x222, emissive: 0xffc77a, emissiveIntensity: 0 }); world.lampMat = headMat;
  const headM = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, .25, .45), headMat, poles.length);
  poles.forEach((p, i) => { dummy.position.set(p[0], 0, p[1]); dummy.scale.set(1, 1, 1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); poleM.setMatrixAt(i, dummy.matrix);
    dummy.position.set(p[0] + p[2] * .6, 7, p[1] + p[3] * .6); dummy.rotation.set(0, p[2] ? 0 : Math.PI / 2, 0); dummy.updateMatrix(); headM.setMatrixAt(i, dummy.matrix); lampP.push(new THREE.Vector3(p[0] + p[2] * .6, 6.6, p[1] + p[3] * .6)); });
  root.add(poleM, headM); world.lampPos = lampP; world.poles = poles;
  // per-chunk copies; props.js hides the drawn pole wherever a real lamp model stands
  world.poleIdx = { pole: splitInstanced(poleM), head: splitInstanced(headM) };

  // Trees (winter: bare crowns with snow)
  const trees = []; const R = T.rng(77);
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const z = M.grid[r][c]; const x0 = M.cellX(c), z0 = M.cellZ(r);
    const n = z === 'G' ? (M.districtName(r, c) === 'Sterling Park Cemetery' ? 8 : 30) : z === 'U' || z === 'W' ? 6 : z === 'E' ? 4 : z === 'H' ? 14 : z === 'X' ? (r * 7 + c * 3) % 4 === 0 ? 3 : 0 : z === 'B' ? 0 : 'NMQO'.includes(z) ? 4 : 0;
    for (let i = 0; i < n; i++) { const x = x0 + 12 + R() * 56, zz = z0 + 12 + R() * 56; if (M.onRoad(x, zz, 3) || world.colliders.length && nearby(world.grid, x, zz).some(b => x > b.x0 - 1 && x < b.x1 + 1 && zz > b.z0 - 1 && zz < b.z1 + 1)) continue; trees.push([x, zz, .7 + R() * .7, R()]); } }
  const trunkM = new THREE.InstancedMesh(new THREE.CylinderGeometry(.15, .3, 4, 5).translate(0, 2, 0), new THREE.MeshStandardMaterial({ color: 0x3b2f27, roughness: 1 }), trees.length);
  const crownM = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.4, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), trees.length); trunkM.castShadow = crownM.castShadow = true;
  trees.forEach(([x, z, s, v], i) => { dummy.position.set(x, 0, z); dummy.rotation.set(0, v * 6, 0); dummy.scale.setScalar(s); dummy.updateMatrix(); trunkM.setMatrixAt(i, dummy.matrix); dummy.position.y = 4.6 * s; dummy.scale.set(s, s * 1.2, s); dummy.updateMatrix(); crownM.setMatrixAt(i, dummy.matrix); crownM.setColorAt(i, col.setHex(v < .5 ? 0x4a4f3a : 0x5a5244).lerp(new THREE.Color(0xe8edf2), .35 + v * .3)); });
  root.add(trunkM, crownM);
  onProgress(.7);

  // El — elevated rail: one deck per street edge the lines share, pillars every 20 m, a train per line
  const elMat = new THREE.MeshStandardMaterial({ color: 0x3d3f42, roughness: .7, metalness: .4 }), ELH = 9;
  { const edges = new Map(); for (const line of M.EL_LINES) for (let i = 0; i < line.pts.length - 1; i++) { const [ax, az] = line.pts[i], [bx, bz] = line.pts[i + 1]; const vert = ax === bx, n = Math.round(Math.hypot(bx - ax, bz - az) / CELL);
      for (let s = 0; s < n; s++) { const x0 = vert ? ax : ax + Math.sign(bx - ax) * s * CELL, z0 = vert ? az + Math.sign(bz - az) * s * CELL : az, x1 = vert ? x0 : x0 + Math.sign(bx - ax) * CELL, z1 = vert ? z0 + Math.sign(bz - az) * CELL : z0;
        const k = [Math.min(x0, x1), Math.min(z0, z1), vert ? 1 : 0].join(','); if (!edges.has(k)) edges.set(k, { x: Math.min(x0, x1), z: Math.min(z0, z1), vert }); } }
    world.elEdges = edges;
    const deckM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), elMat, edges.size), pilM = new THREE.InstancedMesh(new THREE.BoxGeometry(.6, ELH, .6).translate(0, ELH / 2, 0), elMat, edges.size * 8), railM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x8a7f72, roughness: .9 }), edges.size * 2);
    deckM.castShadow = true; let i = 0, p = 0, q = 0; for (const e of edges.values()) { const cx = e.vert ? e.x + 9 : e.x + CELL / 2, cz = e.vert ? e.z + CELL / 2 : e.z + 9;
      dummy.position.set(cx, ELH, cz); dummy.rotation.set(0, 0, 0); dummy.scale.set(e.vert ? 7 : CELL + 7, 1.2, e.vert ? CELL + 7 : 7); dummy.updateMatrix(); deckM.setMatrixAt(i++, dummy.matrix);
      for (const o of [-1.4, 1.4]) { dummy.position.set(cx + (e.vert ? o : 0), ELH + .7, cz + (e.vert ? 0 : o)); dummy.scale.set(e.vert ? .25 : CELL, .2, e.vert ? CELL : .25); dummy.updateMatrix(); railM.setMatrixAt(q++, dummy.matrix); }
      for (let t = 0; t < CELL; t += 20) for (const o of [-2.8, 2.8]) { const px = e.vert ? e.x + 9 + o : e.x + t, pz = e.vert ? e.z + t : e.z + 9 + o; if (!M.isLand(px, pz) && M.onRoad(px, pz, 0) === false && false) continue; dummy.position.set(px, 0, pz); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); pilM.setMatrixAt(p++, dummy.matrix); } }
    pilM.count = p; root.add(deckM, pilM, railM); }
  for (const line of M.EL_LINES) for (let k = 0; k < 2; k++) { const train = new THREE.Group(); for (let j = 0; j < 3; j++) { const car = new THREE.Mesh(new THREE.BoxGeometry(14, 3.2, 3), new THREE.MeshStandardMaterial({ color: 0xa7adb2, metalness: .6, roughness: .35 })); car.position.x = j * 15; const stripe = new THREE.Mesh(new THREE.BoxGeometry(14.05, .4, 3.05), new THREE.MeshStandardMaterial({ color: line.color, emissive: line.color, emissiveIntensity: .3 })); stripe.position.set(j * 15, .4, 0); const win = new THREE.Mesh(new THREE.BoxGeometry(13, .8, 3.08), new THREE.MeshStandardMaterial({ color: 0x1b2328, emissive: 0xffe2a8, emissiveIntensity: 0 })); win.material.userData.train = true; world.nightMats.push(win.material); win.position.set(j * 15, 1, 0); car.add(stripe, win); train.add(car); }
    train.userData.keep = true; root.add(train); let total = 0; for (let i = 0; i < line.pts.length - 1; i++) total += Math.hypot(line.pts[i + 1][0] - line.pts[i][0], line.pts[i + 1][1] - line.pts[i][1]); world.trains.push({ mesh: train, line, t: total * (k ? .55 : .05), dir: k ? -1 : 1 }); }
  for (const st of M.STATIONS) { const [x, z] = st.pos; const g = new THREE.Group(); g.position.set(x, 0, z);
    const plat = new THREE.Mesh(new THREE.BoxGeometry(12, 1, 12), elMat); plat.position.set(9, ELH - .4, 9); const can = new THREE.Mesh(new THREE.BoxGeometry(12, .3, 12), new THREE.MeshStandardMaterial({ color: 0x7a1f45 })); can.position.set(9, ELH + 4, 9);
    const stair = new THREE.Mesh(new THREE.BoxGeometry(2.4, ELH, 6), elMat); stair.position.set(7.4, ELH / 2, 7.4); g.add(plat, can, stair);
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(5, 1), signMat('EL · ' + st.name, ['#7a1f45', '#ffffff'])); sg.position.set(7.4, 3.2, 7.4 + 3.05); g.add(sg);
    st.lines.forEach((id, j) => { const l = M.EL_LINES.find(q => q.id === id); const dot = new THREE.Mesh(new THREE.CircleGeometry(.32, 16), new THREE.MeshBasicMaterial({ color: l.color })); dot.position.set(7.4 - (st.lines.length - 1) * .4 + j * .8, 2.4, 7.4 + 3.06); g.add(dot); });
    root.add(g); st.door = { x: x + 7.4, z: z + 11 }; }
  onProgress(.8);

  // Landmarks at their atlas positions
  const white = new THREE.MeshStandardMaterial({ color: 0xf0f0f0, roughness: .5 }); const AT = (u, v) => M.atlasPt([u, v]);
  // wind farm
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { if (M.grid[r][c] !== 'F') continue; const x0 = M.cellX(c), z0 = M.cellZ(r);
    for (const [ox, oz] of [[25, 25], [58, 55]]) { const tw = new THREE.Mesh(new THREE.CylinderGeometry(.6, 1.2, 45, 8).translate(0, 22.5, 0), white); tw.position.set(x0 + ox, 0, z0 + oz); root.add(tw);
      const hub = new THREE.Group(); hub.position.set(x0 + ox, 45, z0 + oz + 1.2); for (let b = 0; b < 3; b++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(.8, 20, .3).translate(0, 10, 0), white); bl.rotation.z = b * Math.PI * 2 / 3; hub.add(bl); } root.add(hub); world.turbines.push(hub); addCollider(x0 + ox - 1.3, z0 + oz - 1.3, x0 + ox + 1.3, z0 + oz + 1.3); } }
  // ranch fences (instanced)
  { const f = []; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (M.grid[r][c] === 'X' && (r + c) % 3 === 0) { const x0 = M.cellX(c), z0 = M.cellZ(r); for (let k = 0; k < 4; k++) f.push([x0 + 40 + (k === 1 ? 30 : k === 3 ? -30 : 0), z0 + 40 + (k === 0 ? -30 : k === 2 ? 30 : 0), k % 2]); }
    const fm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1.1, 1), new THREE.MeshStandardMaterial({ color: 0x6b5338 }), f.length); f.forEach(([x, z, v], i) => { dummy.position.set(x, .55, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(v ? .15 : 60, 1, v ? 60 : .15); dummy.updateMatrix(); fm.setMatrixAt(i, dummy.matrix); }); root.add(fm); }
  // Meridian International: twin runways, terminal, tower
  { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (M.grid[r][c] === 'P') { x0 = Math.min(x0, M.cellX(c)); x1 = Math.max(x1, M.cellX(c + 1)); z0 = Math.min(z0, M.cellZ(r)); z1 = Math.max(z1, M.cellZ(r + 1)); }
    if (x0 < x1) { const rw = new THREE.MeshStandardMaterial({ color: 0x2d2f31, roughness: .9 }); const cx = (x0 + x1) / 2, len = x1 - x0 - 60;
      for (const oz of [.38, .78]) { const zz = z0 + (z1 - z0) * oz; const r1 = new THREE.Mesh(new THREE.PlaneGeometry(len, 45), rw); r1.rotation.x = -Math.PI / 2; r1.position.set(cx, .04, zz); root.add(r1);
        for (let x = 20; x < len - 20; x += 40) { const m = new THREE.Mesh(new THREE.PlaneGeometry(18, 1.2), mats.white); m.rotation.x = -Math.PI / 2; m.position.set(cx - len / 2 + x, .06, zz); root.add(m); } }
      const term = new THREE.Mesh(new THREE.BoxGeometry(220, 18, 40), new THREE.MeshStandardMaterial({ color: 0xcfd6da, metalness: .4, roughness: .3 })); term.position.set(cx, 9, z0 + 34); root.add(term); addCollider(cx - 110, z0 + 14, cx + 110, z0 + 54);
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(3, 4, 45, 10).translate(0, 22.5, 0), white); tower.position.set(cx + 150, 0, z0 + 30); root.add(tower);
      for (let i = 0; i < 4; i++) { const pl = makePlane(); pl.position.set(cx - 80 + i * 50, 0, z0 + 80); root.add(pl); } } }
  // container port cranes and stacks on Iron Reach
  { const [px, pz] = AT(...A.CIVIC['Container port']); const red = new THREE.MeshStandardMaterial({ color: 0xc1440e, roughness: .7 });
    for (let i = 0; i < 4; i++) { const cr = new THREE.Group(); for (const o of [-6, 6]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(1, 30, 1).translate(0, 15, 0), red); leg.position.x = o; cr.add(leg); } const boom = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 50), red); boom.position.set(0, 30, 10); cr.add(boom); cr.position.set(px - 75 + i * 50, 0, pz + 40); root.add(cr); }
    const cm = new THREE.InstancedMesh(new THREE.BoxGeometry(6, 2.6, 2.4), new THREE.MeshStandardMaterial({ roughness: .8 }), 60); for (let i = 0; i < 60; i++) { dummy.position.set(px - 40 + (i % 12) * 7, 1.3 + ((i / 24) | 0) * 2.6, pz - 20 + ((i / 12) | 0) % 2 * 3); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); cm.setMatrixAt(i, dummy.matrix); cm.setColorAt(i, col.setHex([0x1d4e89, 0xc1440e, 0x2a9d8f, 0xe9c46a, 0x6d597a][i % 5])); } root.add(cm); }
  // marinas: piers and boats wherever a marina station meets the water
  for (const nm of ['Quay Marina', 'Sable Key Marina', 'Harborwalk']) { const st = M.stationByName(nm); if (!st) continue; const [sx, sz] = st.pos; let best = null, bd = 1e9;
    for (let a = 0; a < 16; a++) for (let d = 20; d < 260; d += 10) { const x = sx + Math.cos(a / 16 * 6.283) * d, z = sz + Math.sin(a / 16 * 6.283) * d; if (!M.isLand(x, z)) { if (d < bd) { bd = d; best = [x, z, a / 16 * 6.283]; } break; } }
    if (!best) continue; const [wx, wz, ang] = best; const dx = Math.cos(ang), dz = Math.sin(ang);
    for (let i = 0; i < 5; i++) { const off = (i - 2) * 28; const px = wx + dx * 20 - dz * off, pz = wz + dz * 20 + dx * off; const pier = new THREE.Mesh(new THREE.BoxGeometry(40, .5, 3), new THREE.MeshStandardMaterial({ color: 0x7b5e3b, roughness: 1 })); pier.position.set(px, .1, pz); pier.rotation.y = -ang; root.add(pier);
      for (let b = 0; b < 3; b++) { const boat = makeBoat(i * 3 + b); boat.position.set(px + dx * (b * 11 - 11) + (b % 2 ? -dz : dz) * 4, -.3, pz + dz * (b * 11 - 11) + (b % 2 ? dx : -dx) * 4); boat.rotation.y = -ang + Math.PI / 2; root.add(boat); } } }
  // ferries: the terminal pier and a boat on each route
  world.ferries = []; for (const f of M.FERRIES) { const b = makeBoat(7); b.scale.set(2.2, 2, 2.6); b.userData.keep = true; root.add(b); let total = 0; for (let i = 0; i < f.pts.length - 1; i++) total += Math.hypot(f.pts[i + 1][0] - f.pts[i][0], f.pts[i + 1][1] - f.pts[i][1]); world.ferries.push({ mesh: b, f, total, t: total * Math.random(), dir: 1 }); }
  // Ferris wheel on the Harborwalk
  { const st = M.stationByName('Harborwalk'); const g = new THREE.Group(); const rim = new THREE.Mesh(new THREE.TorusGeometry(22, .5, 6, 48), steel); g.add(rim); for (let i = 0; i < 16; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(.3, 44, .3), steel); sp.rotation.z = i * Math.PI / 16; g.add(sp); const cab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.4, 2.4), new THREE.MeshStandardMaterial({ color: [0xe63946, 0xf1c453, 0x2a9d8f, 0x457b9d][i % 4], emissive: 0xffd28a, emissiveIntensity: 0 })); world.nightMats.push(cab.material); cab.position.set(Math.cos(i / 16 * 6.283) * 22, Math.sin(i / 16 * 6.283) * 22, 0); g.add(cab); }
    const [hx, hz] = st.pos; g.position.set(hx + 40, 25, hz + 40); g.rotation.y = Math.PI / 2; const holder = new THREE.Group(); holder.add(g); for (const o of [-4, 4]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(1, 26, 1).translate(0, 13, 0), steel); leg.position.set(g.position.x, 0, g.position.z + o); holder.add(leg); } root.add(holder); world.wheel = g; }
  // Ash Courts: the gate on the El arterial, and the DIY skate lot (street atlas rev 0.1); a skate park under the Exchange viaduct
  { const conc = new THREE.MeshStandardMaterial({ color: 0x8d8b86, roughness: .95 }); const ramps = (x, z, n) => { const g = new THREE.Group(); const pad = new THREE.Mesh(new THREE.BoxGeometry(44, .12, 30), conc); pad.position.set(x, .06, z); g.add(pad);
      for (let i = 0; i < n; i++) { const rp = new THREE.Mesh(new THREE.BoxGeometry(6, 1.6, 4).translate(0, .8, 0), conc); rp.geometry = new THREE.CylinderGeometry(1.8, 1.8, 6, 12, 1, true, 0, Math.PI / 2).rotateZ(Math.PI / 2).translate(0, 0, 0); rp.material = conc; rp.position.set(x - 15 + i * 10, 1.8, z + (i % 2 ? 8 : -8)); rp.rotation.y = i % 2 ? Math.PI : 0; g.add(rp); }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(8, .1, .1), steel); rail.position.set(x, .5, z); g.add(rail); return g; };
    root.add(ramps(M.ASH_SKATE.x, M.ASH_SKATE.z, 3)); const ex = M.stationByName('The Exchange'); if (ex) root.add(ramps(ex.pos[0] + 40, ex.pos[1] + 9, 2));
    const as = M.stationByName('Ash Courts'); if (as) { const gx = as.pos[0] - 160, gz = as.pos[1]; const gate = new THREE.Group(); const brick = new THREE.MeshStandardMaterial({ color: 0x7d3c2b, roughness: .95 });
      for (const o of [-7, 7]) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.2, 6, 1.2).translate(0, 3, 0), brick); p.position.set(gx + o, 0, gz + 12.5); gate.add(p); addCollider(gx + o - .6, gz + 11.9, gx + o + .6, gz + 13.1, { prop: true }); }
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(13, 1.4), signMat('ASH COURTS', ['#2b1d14', '#f2e3c6'])); bar.position.set(gx, 6.2, gz + 12.4); bar.rotation.y = Math.PI; const bar2 = bar.clone(); bar2.rotation.y = 0; bar2.position.z = gz + 12.6; gate.add(bar, bar2); root.add(gate); world.ashGate = { x: gx, z: gz + 12.5 }; } }
  // Sterling Park Cemetery: headstones
  { const hs = []; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (M.districtName(r, c) === 'Sterling Park Cemetery') for (let i = 0; i < 6; i++) for (let j = 0; j < 8; j++) hs.push([M.cellX(c) + 14 + i * 9, M.cellZ(r) + 12 + j * 7]);
    const hm = new THREE.InstancedMesh(new THREE.BoxGeometry(.7, 1, .2).translate(0, .5, 0), new THREE.MeshStandardMaterial({ color: 0x9a9a96, roughness: .9 }), hs.length); hs.forEach(([x, z], i) => { dummy.position.set(x, 0, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, .8 + (i * 37 % 10) / 20, 1); dummy.updateMatrix(); hm.setMatrixAt(i, dummy.matrix); }); root.add(hm); }
  // Crown Park & bench / basketball court markers in Ash Courts
  onProgress(.9);
  chunkify(root);
  // Map edges & water as collision
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (M.isWaterZ(M.grid[r][c])) world.waterCells = (world.waterCells || 0) + 1;

  // Sky
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uSun: { value: new THREE.Vector3(0, 1, 0) }, uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uNight: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vD; uniform vec3 uSun, uTop, uHor; uniform float uNight; float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
      void main(){ float y = max(vD.y, 0.0); vec3 c = mix(uHor, uTop, pow(y, 0.55)); float sd = max(dot(vD, normalize(uSun)), 0.0);
        c += vec3(1.0, 0.8, 0.5) * pow(sd, 400.0) * 3.0 * (1.0 - uNight) + vec3(1.0, 0.6, 0.3) * pow(sd, 6.0) * 0.35 * (1.0 - uNight);
        vec3 q = floor(vD * 300.0); float st = step(0.997, h(q)) * uNight * smoothstep(0.05, 0.3, vD.y); c += vec3(st);
        if (vD.y < 0.0) c = mix(uHor, uHor * 0.6, min(-vD.y * 4.0, 1.0)); gl_FragColor = vec4(c, 1.0); }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), skyMat); sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky); world.sky = sky;
  // Snow particles
  const sn = new THREE.BufferGeometry(); const sp = new Float32Array(4000 * 3); for (let i = 0; i < sp.length; i++) sp[i] = (Math.random() - .5) * 120; sn.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  world.snow = new THREE.Points(sn, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { opacity: { value: .85 } },
    vertexShader: 'void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(60.0 / max(-mv.z, 0.1), 0.0, 5.0); if (-mv.z < 1.5) gl_PointSize = 0.0; }',
    fragmentShader: 'uniform float opacity; void main(){ vec2 d = gl_PointCoord - .5; float r = dot(d,d); if (r > .25) discard; gl_FragColor = vec4(1.0, 1.0, 1.0, opacity * (1.0 - r * 3.0)); }' })); world.snow.frustumCulled = false; scene.add(world.snow);
  onProgress(1);
  return root;
}

export function makePlane() { const g = new THREE.Group(); const w = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: .4, metalness: .3 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 34, 12), w); body.rotation.x = Math.PI / 2; body.position.y = 4; g.add(body);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(34, .4, 5), w); wing.position.y = 3.5; g.add(wing); const tail = new THREE.Mesh(new THREE.BoxGeometry(.4, 6, 4), new THREE.MeshStandardMaterial({ color: 0x1d4e89 })); tail.position.set(0, 7, -15); g.add(tail); return g; }
export function makeBoat(seed) { const g = new THREE.Group(); const hull = new THREE.Mesh(new THREE.BoxGeometry(3, 1.4, 8), new THREE.MeshStandardMaterial({ color: seed % 3 ? 0xf4f4f2 : 0x1d3557, roughness: .4 })); hull.position.y = .5; g.add(hull);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 3), new THREE.MeshStandardMaterial({ color: 0xdfe6ea, roughness: .3 })); cab.position.set(0, 1.7, -.5); g.add(cab); if (seed % 2) { const mast = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, 10), new THREE.MeshStandardMaterial({ color: 0xcccccc })); mast.position.y = 6; g.add(mast); } return g; }

// Trade word shown on a sign until its real name streams in (also what a far sign reads as).
const TRADE = { fastfood: 'BURGERS', diner: 'DINER', bodega: 'DELI · GROCERY', grocery: 'MARKET', cafe: 'COFFEE', bar: 'BAR', club: 'CLUB', gym: 'GYM', barber: 'BARBER · SALON',
  clothing: 'CLOTHING', pawn: 'PAWN · LOANS', liquor: 'LIQUOR', dispensary: 'DISPENSARY', gas: 'GAS', dealer: 'AUTO SALES', gunstore: 'GUNS', office: 'OFFICES',
  hospital: 'HOSPITAL', clinic: 'CLINIC', precinct: 'POLICE', courthouse: 'COURTHOUSE', shelter: 'SHELTER', college: 'COLLEGE', range: 'SHOOTING RANGE', port: 'PORT', jail: 'JAIL', stadium: 'STADIUM' };
const SIGN_CELL = 50, SIGN_NEAR = 130, SIGN_FAR = 160, SIGN_CAP = 240, SIGN_TICK = .25;
let signT = -1, signNight = 0;
function freeSignMat(m) { const t = m.map; world.signNightMats.delete(m); m.dispose(); if (t) { const c = t.image; t.dispose(); if (c && 'width' in c) { c.width = 0; c.height = 0; } } }
// Name textures for the signs around (x, z): nearest first, drawing canvases (~3 ms each on a desktop) only while under `ms`
// milliseconds this call (always at least one), LRU-capped at SIGN_CAP. Returns how many it drew.
export function signStream(x, z, ms = 6) { const t0 = performance.now(); signT = t0 / 1000;
  if (!world.signs) return 0; const R = Math.ceil(SIGN_FAR / SIGN_CELL), gx = Math.floor(x / SIGN_CELL), gz = Math.floor(z / SIGN_CELL), want = [];
  for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const a = world.signGrid.get((gx + i) + ',' + (gz + j)); if (!a) continue;
    for (const e of a) { const d2 = (e.x - x) ** 2 + (e.z - z) ** 2; if (d2 < SIGN_NEAR * SIGN_NEAR) { if (e.named) e.named.userData.used = signT; else want.push([d2, e]); } } }
  // signs that have drifted out of range go back to their trade plate (their name texture stays cached until evicted)
  for (const [, m] of world.signNames) for (const e of m.userData.users) if ((e.x - x) ** 2 + (e.z - z) ** 2 > SIGN_FAR * SIGN_FAR) { e.mesh.material = e.plate; e.named = null; m.userData.users.delete(e); }
  want.sort((a, b) => a[0] - b[0]); let made = 0;
  for (const [, e] of want) { let m = world.signNames.get(e.name);
    if (!m) { if (made && performance.now() - t0 > ms) continue; made++; const t = T.signTex(e.name.toUpperCase(), { bg: e.colors[0], fg: e.colors[1], glow: true });
      m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .15 + signNight * 1.6, roughness: .5 }); m.userData.sign = true; m.userData.users = new Set(); world.signNames.set(e.name, m); world.signNightMats.add(m); }
    m.userData.used = signT; m.userData.users.add(e); e.named = m; e.mesh.material = m; }
  if (world.signNames.size > SIGN_CAP) { const idle = [...world.signNames].filter(([, m]) => !m.userData.users.size).sort((a, b) => a[1].userData.used - b[1].userData.used);
    for (const [k, m] of idle) { if (world.signNames.size <= SIGN_CAP) break; world.signNames.delete(k); freeSignMat(m); } }
  return made;
}
export function updateWorld(dt, t, env, camPos) {
  for (const m of world.nightMats) { if (m.userData.u) m.userData.u.uNight.value = env.night; else if (m.userData.sign) m.emissiveIntensity = .15 + env.night * 1.6; else if (m.userData.train) m.emissiveIntensity = env.night * 1.2; }
  signNight = env.night; for (const m of world.signNightMats) m.emissiveIntensity = .15 + env.night * 1.6;
  if (camPos && performance.now() / 1000 - signT > SIGN_TICK) { signStream(camPos.x, camPos.z, world.signPrimed ? 6 : 40); world.signPrimed = true; }
  world.lampMat.emissiveIntensity = env.night * 3; for (const m of world.lampMats || []) m.emissiveIntensity = env.night * 5;
  for (const tb of world.turbines) tb.rotation.z += dt * .8;
  if (world.wheel) world.wheel.rotation.z += dt * .05;
  updateChunks(camPos.x, camPos.z);
  for (const fr of world.ferries || []) { const pts = fr.f.pts; fr.t += dt * 9 * fr.dir; if (fr.t > fr.total) { fr.t = fr.total; fr.dir = -1; } if (fr.t < 0) { fr.t = 0; fr.dir = 1; } let d = fr.t, i = 0; let l = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
    while (i < pts.length - 2 && d > l) { d -= l; i++; l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); } const [ax, az] = pts[i], [bx, bz] = pts[i + 1]; const f = Math.min(1, d / l); fr.mesh.position.set(ax + (bx - ax) * f, -.2, az + (bz - az) * f); fr.mesh.rotation.y = Math.atan2((bx - ax) * fr.dir, (bz - az) * fr.dir); }
  for (const tr of world.trains) { const pts = tr.line.pts; let total = 0; const segs = []; for (let i = 0; i < pts.length - 1; i++) { const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); segs.push(l); total += l; }
    tr.t += dt * 16 * tr.dir; if (tr.t > total) { tr.t = total; tr.dir = -1; } if (tr.t < 0) { tr.t = 0; tr.dir = 1; }
    let d = tr.t, i = 0; while (i < segs.length - 1 && d > segs[i]) { d -= segs[i]; i++; } const [ax, az] = pts[i], [bx, bz] = pts[i + 1]; const f = d / segs[i]; const vert = ax === bx;
    tr.mesh.position.set(ax + (bx - ax) * f + (vert ? 9 : 0), 11.3, az + (bz - az) * f + (vert ? 0 : 9)); const mdx = (bx - ax) * tr.dir, mdz = (bz - az) * tr.dir; tr.mesh.rotation.y = Math.atan2(-mdz, mdx); }
  const sky = world.sky; sky.position.copy(camPos); sky.material.uniforms.uSun.value.copy(env.sunDir); sky.material.uniforms.uTop.value.copy(env.skyTop); sky.material.uniforms.uHor.value.copy(env.skyHor); sky.material.uniforms.uNight.value = env.night;
  const sn = world.snow; sn.visible = env.snow > 0; if (sn.visible) { sn.material.uniforms.opacity.value = .85 * env.snow; const p = sn.geometry.attributes.position.array; for (let i = 0; i < p.length; i += 3) { p[i + 1] -= dt * (2 + (i % 7) * .2); p[i] += Math.sin(t + i) * dt * .3; if (p[i + 1] < -5) p[i + 1] += 60; }
    sn.geometry.attributes.position.needsUpdate = true; sn.position.set(Math.floor(camPos.x / 60) * 60, camPos.y - 20, Math.floor(camPos.z / 60) * 60); }
  world.water.position.x = camPos.x; world.water.position.z = camPos.z;
  if (world.waterTex) { const T = world.waterTex, k = 1 / 14, tt = (world.waterT = (world.waterT || 0) + dt); T.offset.set(camPos.x * k + tt * .012, -camPos.z * k + tt * .007); T.rotation = 0; }
}

// ---------- photo surfaces: swap them in once decoded (the city is playable with the drawn ones meanwhile) ----------
export function applySurfaces(S) {
  const set = (m, k, unitM, tint) => { const t = S[k]; if (!t || !m) return; const rep = unitM / t.size; for (const x of [t.d, t.n, t.r]) { x.repeat.set(rep, rep); }
    m.map = t.d; m.normalMap = t.n; m.roughnessMap = t.r; m.roughness = 1; m.normalScale.set(1, 1); if (tint) m.color.set(tint); m.needsUpdate = true; };
  // UV units: roads 12 m, sidewalks 4 m, paved lots 6 m (see Batch uvScale)
  const cl = t => { const c = t.clone(); c.needsUpdate = true; return c; }; const d = (k) => ({ ...S[k], d: cl(S[k].d), n: cl(S[k].n), r: cl(S[k].r) }); // separate repeats per use
  S = { ...S, pave2: d('concrete_pavement') };
  set(world.mats.asphalt, 'asphalt_02', 12, 0xffffff); set(world.mats.walk, 'concrete_pavement', 4, 0xffffff); set(world.mats.pave, 'pave2', 6, 0xf0ede6);
  for (const m of world.bmats) { const st = m.userData.style; const key = Object.keys(STY).find(k => STY[k] === st); const f = FACADE[key]; if (!f || !S[f[0]]) continue; const T = S[f[0]], u = m.userData.u;
    u.tFD.value = T.d; u.tFN.value = T.n; u.tFR.value = T.r; u.uFS.value = T.size; u.uFT.value = f[1]; u.uFA.value.copy(T.avg); u.tRD.value = S.dirty_concrete.d; u.uRS.value = S.dirty_concrete.size; u.uRA.value.copy(S.dirty_concrete.avg); u.uFOn.value = 1; }
}

// ---------- walk-in buildings (no loading cut) ----------
// An open building near the player gets a real ground floor: the body box is lifted to start above the room, the door
// slab goes, and thin walls with a doorway stand in its place (same material, same colour). The room itself is the
// interior, placed in the footprint by the game. Walls collide; the doorway doesn't.
const _q0 = new THREE.Matrix4(), _zero = new THREE.Matrix4().makeScale(0, 0, 0), _sd = new THREE.Object3D(), BOXB = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);
export function openLot(L, Hc, doorW = 1.8, doorH = 2.5) { const inst = world.lotInst.get(L.id) || []; const body = inst.find(e => e.role === 'body'); if (!body) return null;
  Hc = Math.min(Hc, L.h - .4); L.open = true; const col = new THREE.Color(); if (body.m.instanceColor) body.m.getColorAt(body.j, col); else col.set(0xcccccc);
  for (const e of inst) { if (e.role === 'body') { _sd.position.set(L.x, Hc, L.z); _sd.rotation.set(0, 0, 0); _sd.scale.set(L.w, L.h - Hc, L.d); _sd.updateMatrix(); e.m.setMatrixAt(e.j, _sd.matrix); } else if (e.role === 'door') e.m.setMatrixAt(e.j, _zero); e.m.instanceMatrix.needsUpdate = true; }
  const t = .25, x0 = L.x - L.w / 2, x1 = L.x + L.w / 2, z0 = L.z - L.d / 2, z1 = L.z + L.d / 2, d = L.door, pcs = [];
  const seg = (ax, az, bx, bz, y0, y1) => pcs.push([ax, az, bx, bz, y0, y1]); // axis-aligned slab between two corners
  const face = (side) => { // side: 'x0','x1','z0','z1'
    const isDoor = (side === 'x0' && d.nx < 0) || (side === 'x1' && d.nx > 0) || (side === 'z0' && d.nz < 0) || (side === 'z1' && d.nz > 0);
    const along = side[0] === 'x' ? 'z' : 'x', lo = along === 'x' ? x0 : z0, hi = along === 'x' ? x1 : z1, c = along === 'x' ? d.x : d.z;
    const fixA = side === 'x0' ? [x0, x0 + t] : side === 'x1' ? [x1 - t, x1] : side === 'z0' ? [z0, z0 + t] : [z1 - t, z1];
    const put = (a, b, y0, y1) => along === 'x' ? seg(a, fixA[0], b, fixA[1], y0, y1) : seg(fixA[0], a, fixA[1], b, y0, y1);
    if (!isDoor) return put(lo, hi, 0, Hc); put(lo, c - doorW / 2, 0, Hc); put(c + doorW / 2, hi, 0, Hc); put(c - doorW / 2, c + doorW / 2, doorH, Hc); };
  ['x0', 'x1', 'z0', 'z1'].forEach(face);
  const sh = new THREE.InstancedMesh(BOXB, body.m.material, pcs.length); sh.castShadow = true; sh.receiveShadow = true;
  pcs.forEach(([ax, az, bx, bz, y0, y1], i) => { _sd.position.set((ax + bx) / 2, y0, (az + bz) / 2); _sd.rotation.set(0, 0, 0); _sd.scale.set(Math.max(.01, bx - ax), y1 - y0, Math.max(.01, bz - az)); _sd.updateMatrix(); sh.setMatrixAt(i, _sd.matrix); sh.setColorAt(i, col); });
  sh.computeBoundingSphere(); world.root.add(sh);
  const cols = pcs.filter(p => p[4] < 2).map(([ax, az, bx, bz]) => { addCollider(ax, az, bx, bz, { kind: 'shell', h: Hc, lot: L.id }); return world.colliders[world.colliders.length - 1]; });
  return { L, sh, cols, Hc }; }
export function closeLot(o) { if (!o) return; const { L, sh, cols } = o; L.open = false; for (const e of world.lotInst.get(L.id) || []) { e.m.setMatrixAt(e.j, e.mat); e.m.instanceMatrix.needsUpdate = true; }
  sh.removeFromParent(); sh.dispose(); for (const b of cols) { const i = world.colliders.indexOf(b); if (i >= 0) world.colliders.splice(i, 1); for (const a of world.grid.values()) { const k = a.indexOf(b); if (k >= 0) a.splice(k, 1); } } }
// inside: the room reads like a cutaway — the rest of the building and its roof get out of the camera's way
export function lotHidden(o, hide) { if (!o) return; o.sh.visible = !hide; for (const m of world.lotDeco.get(o.L.id) || []) m.visible = !hide; for (const e of world.lotInst.get(o.L.id) || []) { if (e.role === 'door') continue; if (hide) e.m.setMatrixAt(e.j, _zero); else if (e.role !== 'body') e.m.setMatrixAt(e.j, e.mat); else { _sd.position.set(o.L.x, o.Hc, o.L.z); _sd.rotation.set(0, 0, 0); _sd.scale.set(o.L.w, o.L.h - o.Hc, o.L.d); _sd.updateMatrix(); e.m.setMatrixAt(e.j, _sd.matrix); } e.m.instanceMatrix.needsUpdate = true; } }
