// VITA prototype — procedural interiors. Interior design by venue type and district money.
import * as THREE from 'three';
import * as M from './map.js';
import * as T from './tex.js';
import { makeCar, CARS } from './people.js';

const mc = new Map();
function m(color, o = {}) { const k = color + JSON.stringify(o); if (!mc.has(k)) mc.set(k, new THREE.MeshStandardMaterial({ color, roughness: .7, ...o })); return mc.get(k); }
const BOX = new THREE.BoxGeometry(1, 1, 1);

export function buildInterior(L, fit = null) { // fit: { W, D } — the room has to fit in the building's footprint (walk-in)
  const scene = new THREE.Scene(); const R = T.rng(L.id * 13 + 5); const w = M.ZONES[L.zone].wealth;
  const tier = w < .3 ? 0 : w < .7 ? 1 : 2;
  const res = L.kind === 'res';
  const t = L.type;
  const size = { projects: [9, 8], apartment: [11, 9], condo: [14, 11], house: [14, 11], mansion: [20, 15], ranch: [13, 10], hospital: [20, 14], clinic: [13, 10], precinct: [18, 13], courthouse: [18, 16], club: [18, 15], gym: [18, 13], dealer: [22, 15], office: [18, 13], warehouse: [24, 16], port: [24, 16], barn: [16, 12], college: [14, 11], range: [18, 10], jail: [16, 12], stadium: [26, 18], shelter: [15, 11], grocery: [16, 12] }[t] || [13, 10];
  let [W, D] = size; if (fit) { W = Math.max(5, Math.min(W, fit.W)); D = Math.max(5, Math.min(D, fit.D)); } const I = { scene, W, D, colliders: [], acts: [], walls: [], seats: [], staffSpots: [], lights: [], lot: L, tier };
  // palette per type/tier
  const floorK = res ? ['lino', 'wood', t === 'condo' ? 'concrete' : 'walnut'][tier] : (M.BIZ[t]?.floor || M.CIVIC[t]?.floor || 'concrete');
  const wallC = res ? [['#c9c2a8', '#b5b8a3', '#cfc8b5'], ['#e9e2d0', '#d8dccf', '#c9d6df', '#efe3d3'], ['#f2f0ea', '#e7e4dd', '#2e3438']][tier][(R() * 3) | 0]
    : { fastfood: '#f2d16b', diner: '#e8f1ee', bar: '#4a2e21', club: '#14101f', gym: '#3b3f44', barber: '#f4efe6', cafe: '#d9c2a0', clothing: '#f3efe8', hospital: '#e8eef0', clinic: '#e8eef0', precinct: '#c9d1d6', courthouse: '#d8cbb0', office: '#e6e8ea', dealer: '#eef0f2', dispensary: '#e3ebe1', jail: '#b7b9b4' }[t] || '#d6d2c8';
  const wallKind = t === 'bar' || t === 'warehouse' || t === 'port' || t === 'barn' || (res && tier === 0 && R() < .5) ? 'brick' : t === 'diner' || t === 'fastfood' ? 'subway' : t === 'courthouse' ? 'panel' : 'paint';
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: T.floorTex(floorK), roughness: floorK === 'concrete' ? .6 : .5 }));
  fl.material.map.repeat.set(W / 4, D / 4); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; scene.add(fl);
  const wt = T.wallTex(wallC, wallKind); const H = res ? 2.9 : 4; I.H = H;
  for (const [x, z, ww, nx, nz] of [[0, -D / 2, W, 0, 1], [0, D / 2, W, 0, -1], [-W / 2, 0, D, 1, 0], [W / 2, 0, D, -1, 0]]) {
    const tex = wt.clone(); tex.needsUpdate = true; tex.repeat.set(ww / 3, H / 3);
    const wmat = new THREE.MeshStandardMaterial({ map: tex, roughness: .9 });
    const mk = (cx, w2, h0, h1) => { const wall = new THREE.Mesh(BOX, wmat); wall.scale.set(nx ? .2 : w2, h1 - h0, nx ? w2 : .2); wall.position.set(nx ? x : cx, (h0 + h1) / 2, nx ? cx : z); wall.receiveShadow = true; wall.castShadow = true; wall.userData.n = new THREE.Vector3(-nx, 0, -nz); wall.userData.H = h1 - h0; wall.userData.y0 = h0; scene.add(wall); I.walls.push(wall); return wall; };
    let wall; if (nz === -1) { const g = 1.8, side = (ww + .2 - g) / 2; wall = mk(-(g + side) / 2, side, 0, H); mk((g + side) / 2, side, 0, H); mk(0, g, 2.5, H); } // the front wall has a real doorway
    else wall = mk(0, ww + .2, 0, H);
    const base = new THREE.Mesh(BOX, m(tier === 2 && res ? '#e9e6df' : '#3b2f27')); base.scale.set(nx ? .25 : ww, .12, nx ? ww : .25); base.position.set(x, .06, z); scene.add(base); wall.userData.base = base;
  }
  // lighting: ambient + warm points
  scene.add(new THREE.HemisphereLight(0xfff4e6, 0x3a3028, t === 'club' ? .12 : .75));
  const warm = t === 'club' ? 0x7b5cff : t === 'hospital' || t === 'clinic' || t === 'office' || t === 'precinct' || t === 'grocery' ? 0xf4f8ff : 0xffd9a8;
  const nl = Math.max(1, Math.round(W * D / 70));
  for (let i = 0; i < nl; i++) { const p = new THREE.PointLight(warm, t === 'club' ? 8 : 22, W * 1.2, 1.6); p.position.set((i / nl - .5 + .5 / nl) * W * .9, H - .3, (i % 2 ? .2 : -.2) * D); if (i === 0) { p.castShadow = true; p.shadow.mapSize.set(512, 512); } scene.add(p); I.lights.push(p);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(.18, .3, .25, 12, 1, true), m(tier === 2 ? '#111' : '#d9a441', { emissive: warm, emissiveIntensity: .6, side: THREE.DoubleSide })); shade.position.copy(p.position); scene.add(shade); const cord = new THREE.Mesh(BOX, m('#111')); cord.scale.set(.02, .35, .02); cord.position.set(p.position.x, H - .02, p.position.z); scene.add(cord); }
  // door (exit) on +z wall
  { const fr = m('#3a2a1f'); for (const sx of [-.95, .95]) { const j = new THREE.Mesh(BOX, fr); j.scale.set(.1, 2.55, .3); j.position.set(sx, 1.275, D / 2); scene.add(j); } const hd = new THREE.Mesh(BOX, fr); hd.scale.set(2, .1, .3); hd.position.set(0, 2.55, D / 2); scene.add(hd); }
  I.entry = new THREE.Vector3(0, 0, D / 2 - 1.2); I.acts.push({ p: new THREE.Vector3(0, 0, D / 2 - .7), label: 'Leave', act: 'exit' });

  const box = (x, y, z, sx, sy, sz, mat, solid = true, rot = 0) => { const b = new THREE.Mesh(BOX, typeof mat === 'string' ? m(mat) : mat); b.scale.set(sx, sy, sz); b.position.set(x, y + sy / 2, z); b.rotation.y = rot; b.castShadow = true; b.receiveShadow = true; scene.add(b); if (solid) { const rx = rot ? sz : sx, rz = rot ? sx : sz; I.colliders.push({ x0: x - rx / 2, z0: z - rz / 2, x1: x + rx / 2, z1: z + rz / 2 }); } return b; };
  const act = (x, z, label, a, extra = {}) => I.acts.push({ p: new THREE.Vector3(x, 0, z), label, act: a, ...extra });
  const rug = (x, z, sx, sz, c) => { const r = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), m(c, { roughness: 1 })); r.rotation.x = -Math.PI / 2; r.position.set(x, .012, z); r.receiveShadow = true; scene.add(r); };
  const plant = (x, z, s = 1) => { box(x, 0, z, .45 * s, .45 * s, .45 * s, '#7a4b33', false); const f = new THREE.Mesh(new THREE.IcosahedronGeometry(.45 * s, 1), m('#3f6e3a', { flatShading: true })); f.position.set(x, .9 * s, z); f.scale.y = 1.3; scene.add(f); };
  const art = (x, y, z, rotY, s = 1) => { const a = new THREE.Mesh(new THREE.PlaneGeometry(.8 * s, 1 * s), new THREE.MeshStandardMaterial({ map: T.artTex(L.id + x * 7 | 0) })); a.position.set(x, y, z); a.rotation.y = rotY; scene.add(a); const f = new THREE.Mesh(BOX, m('#1a1a1a')); f.scale.set(.86 * s, 1.06 * s, .03); f.position.copy(a.position); f.rotation.y = rotY; f.translateZ(-.02); scene.add(f); };
  const lamp = (x, z) => { box(x, 0, z, .3, .05, .3, '#222', false); box(x, .05, z, .04, 1.4, .04, '#222', false); const s = new THREE.Mesh(new THREE.CylinderGeometry(.18, .25, .3, 12, 1, true), m('#f3e3c3', { emissive: '#ffcf8a', emissiveIntensity: .8, side: THREE.DoubleSide })); s.position.set(x, 1.55, z); scene.add(s); };
  const chair = (x, z, c = '#5a3e2b', rot = 0) => { box(x, 0, z, .45, .45, .45, c, false, rot); const bk = box(x, .45, z, .45, .5, .07, c, false, rot); bk.translateZ(-.2); I.seats.push(new THREE.Vector3(x, 0, z)); };
  const counter = (x, z, len, c = '#6b4f3a', top = '#d8d2c4', alongX = true) => { box(x, 0, z, alongX ? len : .7, 1.0, alongX ? .7 : len, c); box(x, 1.0, z, alongX ? len + .1 : .8, .06, alongX ? .8 : len + .1, top, false); };
  const shelves = (x, z, len, alongX = true) => { const tex = T.shelfTex(L.id + x * 3 + z | 0); tex.repeat.set(len / 2, 1); const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: .8 }); box(x, 0, z, alongX ? len : .6, 1.9, alongX ? .6 : len, mat); };
  const tv = (x, y, z, rot) => { const s = new THREE.Mesh(BOX, new THREE.MeshStandardMaterial({ color: '#111', emissive: '#ffffff', emissiveMap: T.screenTex('tv'), emissiveIntensity: .7 })); s.scale.set(1.4, .8, .05); s.position.set(x, y, z); s.rotation.y = rot; scene.add(s); };
  const bed = (x, z, wide, rot = 0) => { const c = ['#8d99ae', '#e9e4d8', '#2b2d42'][tier]; box(x, 0, z, wide ? 1.7 : 1.1, .45, 2.1, '#4a3829', true, rot); box(x, .45, z, wide ? 1.6 : 1.0, .18, 2.0, c, false, rot); const p = box(x, .63, z - .8, wide ? 1.4 : .8, .12, .35, '#f4f1ea', false, rot); box(x, 0, z - 1.05, wide ? 1.75 : 1.15, 1.0, .08, '#3b2c20', false, rot); act(x + (wide ? 1.1 : .8), z, 'Sleep', 'sleep'); };
  const sofa = (x, z, c, rot = 0) => { box(x, 0, z, 2.2, .45, .9, c, true, rot); const b = box(x, .45, z, 2.2, .45, .2, c, false, rot); b.translateZ(-.35); I.seats.push(new THREE.Vector3(x, 0, z)); };
  const window_ = (x, z, rotY, wide = 2, night) => { const g = new THREE.Mesh(new THREE.PlaneGeometry(wide, 1.4), new THREE.MeshStandardMaterial({ color: '#9fc3dd', emissive: '#7fa7c9', emissiveIntensity: .5, roughness: .1 })); g.position.set(x, 1.6, z); g.rotation.y = rotY; scene.add(g); I.windows = (I.windows || []).concat(g); };

  // ---------- furnish ----------
  if (res) {
    const sofaC = ['#6b705c', '#7d8597', '#2a9d8f', '#b08968', '#3d405b', '#c9ada7'][(R() * 6) | 0];
    const big = t === 'mansion';
    // kitchen along back wall (left)
    const kx = -W / 2 + 2.2; counter(kx, -D / 2 + .5, 3.2, tier === 2 ? '#1f1f1f' : tier ? '#e8e3d6' : '#9c8e70', tier === 2 ? '#dcdad5' : '#bdb6a6');
    box(kx + 2.2, 0, -D / 2 + .45, .8, 1.9, .7, tier ? '#d9dcde' : '#e7e2d4'); act(kx + 2.2, -D / 2 + 1.3, 'Fridge', 'fridge'); act(kx - .5, -D / 2 + 1.3, 'Cook a meal', 'cook');
    box(kx - .8, 1.06, -D / 2 + .5, .6, .02, .5, '#111', false);
    // dining
    box(kx + .5, 0, -D / 2 + 2.8, 1.2, .75, .8, tier === 2 ? '#3d2b1f' : '#8a6a4a'); chair(kx, -D / 2 + 2.8, '#4a3829'); chair(kx + 1, -D / 2 + 2.8, '#4a3829');
    // living
    rug(1, .8, 3.2, 2.4, ['#7a5c3a', '#9d6b53', '#e9e2d6'][tier]); sofa(1, 1.6, sofaC, Math.PI); box(1, 0, .2, 1, .4, .55, tier === 2 ? '#222' : '#6b4f3a', false);
    box(1, 0, -D / 2 + .35, 2, .5, .45, '#2c2c2c'); tv(1, 1.05, -D / 2 + .4, 0); act(1, .9, 'Watch TV', 'tv');
    lamp(2.6, 1.9); plant(-W / 2 + .6, D / 2 - .8, tier ? 1 : .8); art(-1.5, 1.7, -D / 2 + .12, 0); if (tier) art(W / 2 - .12, 1.7, 0, -Math.PI / 2, 1.2);
    // bedroom corner
    bed(W / 2 - 1.4, -D / 2 + 1.6, tier > 0 || big); box(W / 2 - .35, 0, -D / 2 + 3.2, .5, .55, .5, '#4a3829', false);
    // bathroom corner
    box(W / 2 - .8, 0, D / 2 - 1.2, 1.2, .1, 1.2, '#e9edf0', false); const glass = new THREE.Mesh(BOX, new THREE.MeshStandardMaterial({ color: '#cfe3ee', transparent: true, opacity: .35, roughness: .05 })); glass.scale.set(1.2, 2, .04); glass.position.set(W / 2 - .8, 1, D / 2 - 1.8); scene.add(glass); act(W / 2 - .8, D / 2 - 2.2, 'Shower', 'shower');
    box(W / 2 - 2.2, 0, D / 2 - .5, .6, .8, .45, '#f1f1f1'); act(W / 2 - 2.2, D / 2 - 1.1, 'Mirror (change look)', 'mirror');
    box(-W / 2 + .5, 0, 0, .5, 1.1, 1.4, '#3a2c22'); act(-W / 2 + 1.1, 0, 'Computer (Loop, jobs)', 'computer'); box(-W / 2 + .5, 1.1, 0, .1, .45, .7, '#111', false);
    if (tier === 2) { window_(0, -D / 2 + .13, 0, W * .5); window_(-W / 2 + .13, -2, Math.PI / 2, 3); } else { window_(-2.5, -D / 2 + .13, 0, 1.4); }
    if (tier === 0) { box(-W / 2 + 2, 0, D / 2 - .6, .9, .7, .5, '#7b6d55', false); box(2.8, 0, 1.4, .5, .45, .5, '#5c4f3e'); }
    if (big) { box(-3, 0, 2.5, 2.6, .9, 1.4, '#1b4332'); act(-3, 3.6, 'Play pool', 'pool'); plant(W / 2 - .7, 0, 1.3); }
    I.staffSpots.push(new THREE.Vector3(-1, 0, 1.5));
    // Rooms by kind of home (Phase 4, VITA-BUG-0089). A project flat stays one open room; an apartment has its own bedroom; a
    // house, condo, ranch or mansion has a walled bedroom and bathroom (and the bigger ones a second bedroom), each with a
    // doorway. Inner walls are solid, and fold down like the outer ones when they stand between the camera and you.
    if (W >= 10.5 && D >= 8) { const pm = new THREE.MeshStandardMaterial({ map: (() => { const x = wt.clone(); x.needsUpdate = true; x.repeat.set(1.5, H / 3); return x; })(), roughness: .9 });
      // a wall from (x0,z0) to (x1,z1) (axis-aligned), with a 0.95 m doorway centred at distance `door` along it; n: the side that faces the main room
      const part = (x0, z0, x1, z1, doors, nx, nz) => { const vert = x0 === x1, len = Math.abs(vert ? z1 - z0 : x1 - x0), a = vert ? Math.min(z0, z1) : Math.min(x0, x1), g = .95;
        const seg = (u0, u1) => { if (u1 - u0 < .05) return; const c = (u0 + u1) / 2, l = u1 - u0; const w = new THREE.Mesh(BOX, pm); w.scale.set(vert ? .12 : l, H, vert ? l : .12); w.position.set(vert ? x0 : c, H / 2, vert ? c : z0); w.castShadow = w.receiveShadow = true; w.userData.n = new THREE.Vector3(nx, 0, nz); w.userData.H = H; w.userData.y0 = 0; w.userData.inner = true; scene.add(w); I.walls.push(w);
          I.colliders.push(vert ? { x0: x0 - .08, z0: u0, x1: x0 + .08, z1: u1 } : { x0: u0, z0: z0 - .08, x1: u1, z1: z0 + .08 }); };
        let u = a; for (const d of [].concat(doors ?? []).sort((p, q) => p - q)) { seg(u, a + d - g / 2); u = a + d + g / 2; } seg(u, a + len); };
      const xr = W / 2 - 3.6, mid = .5; I.rooms = [{ name: 'living', x0: -W / 2, x1: xr, z0: -D / 2, z1: D / 2 }];
      if (t === 'apartment') { part(xr, -D / 2, xr, mid, [2.9], -1, 0); I.rooms.push({ name: 'bedroom', x0: xr, x1: W / 2, z0: -D / 2, z1: mid }); }
      else if (t !== 'projects') { // the bedroom (back) and bathroom (front) on the right, each with a doorway into the living room
        part(xr, -D / 2, xr, D / 2, [3.4, D - 2.6], -1, 0);
        part(xr, mid + 1.2, W / 2, mid + 1.2, null, 0, -1); I.rooms.push({ name: 'bedroom', x0: xr, x1: W / 2, z0: -D / 2, z1: mid + 1.2 }, { name: 'bathroom', x0: xr, x1: W / 2, z0: mid + 1.2, z1: D / 2 });
        if (W >= 13 && (t === 'house' || t === 'mansion' || t === 'ranch')) { const zb = D / 2 - 3.4, xb = -W / 2 + 4.2; part(-W / 2, zb, xb, zb, null, 0, -1); part(xb, zb, xb, D / 2, [1.6], 1, 0); bed(-W / 2 + 1.5, D / 2 - 1.5, false); I.rooms.push({ name: 'second bedroom', x0: -W / 2, x1: xb, z0: zb, z1: D / 2 }); } } }
  } else switch (t) {
    case 'fastfood': case 'cafe': case 'diner': {
      const ff = t === 'fastfood'; counter(0, -D / 2 + 3, W * .6, ff ? '#c1121f' : t === 'cafe' ? '#5c4033' : '#e5e5e5', ff ? '#f1f1f1' : t === 'cafe' ? '#c9b79c' : '#d1495b');
      box(-W * .25, 0, -D / 2 + .5, 1.4, .95, .7, '#9aa0a6'); box(0, 0, -D / 2 + .5, 1.4, .95, .7, '#8d9196'); box(W * .25, 0, -D / 2 + .5, 1.4, 1.9, .7, '#c7ccd1');
      const mb = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.3), new THREE.MeshStandardMaterial({ map: T.screenTex('menu'), emissive: '#fff', emissiveMap: T.screenTex('menu'), emissiveIntensity: .8 })); mb.position.set(0, 3, -D / 2 + .12); scene.add(mb);
      for (let i = 0; i < 3; i++) { const bx = -W / 2 + 2 + i * 3.2; box(bx, 0, D / 2 - 2.5, 1.2, .75, .8, ff ? '#f2f2f2' : '#3b3b3b'); for (const s of [-1, 1]) { box(bx, 0, D / 2 - 2.5 + s * .9, 1.3, .45, .5, ff ? '#ffb703' : t === 'diner' ? '#2a9d8f' : '#6b4f3a'); I.seats.push(new THREE.Vector3(bx, 0, D / 2 - 2.5 + s * .9)); } }
      if (t === 'diner') for (let i = 0; i < 5; i++) { box(-W * .25 + i * 1.1, 0, -D / 2 + 3.9, .4, .75, .4, '#d1495b', false); I.seats.push(new THREE.Vector3(-W * .25 + i * 1.1, 0, -D / 2 + 4)); }
      act(0, -D / 2 + 4, ff ? 'Order at the counter' : 'Order', 'order'); act(W * .3, -D / 2 + 4, 'Ask about work / clock in', 'work');
      I.staffSpots.push(new THREE.Vector3(-1, 0, -D / 2 + 2), new THREE.Vector3(1.2, 0, -D / 2 + 2), new THREE.Vector3(-W * .25, 0, -D / 2 + 1.3)); plant(W / 2 - .6, D / 2 - .6); break; }
    case 'bar': case 'club': {
      const club = t === 'club'; counter(-W / 2 + 4, -D / 2 + 2.2, W * .55, club ? '#1a1a2e' : '#5a3825', club ? '#222' : '#b87333');
      for (let i = 0; i < 14; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .35, 8), m(['#2d6a4f', '#9d0208', '#e9c46a', '#5e548e', '#bc6c25'][i % 5], { emissive: '#ffb347', emissiveIntensity: .15, roughness: .2 })); b.position.set(-W / 2 + 1 + i * .45, 1.8, -D / 2 + .3); scene.add(b); }
      box(-W / 2 + 4, 1.55, -D / 2 + .25, W * .55, .05, .4, '#3b2a1e', false);
      for (let i = 0; i < 6; i++) { box(-W / 2 + 1.5 + i * 1, 0, -D / 2 + 3.1, .4, .78, .4, '#222', false); I.seats.push(new THREE.Vector3(-W / 2 + 1.5 + i, 0, -D / 2 + 3.2)); }
      if (club) { const df = new THREE.Mesh(new THREE.PlaneGeometry(7, 6), new THREE.MeshStandardMaterial({ color: '#111', emissive: '#7b2cbf', emissiveIntensity: .35 })); df.rotation.x = -Math.PI / 2; df.position.set(3, .02, 1); scene.add(df); I.dance = df;
        box(3, 0, -D / 2 + 1, 3, 1.2, 1.2, '#222'); act(3, 1, 'Dance', 'dance'); for (const c of ['#ff2fd6', '#2fe1ff', '#ffe02f']) { const sp = new THREE.SpotLight(c, 45, 20, .45, .6); sp.position.set(3 + (Math.random() - .5) * 6, 3.8, 1); sp.target.position.set(3, 0, 1); scene.add(sp, sp.target); I.lights.push(sp); } }
      else { box(4, 0, 1.5, 2.6, .85, 1.4, '#1b4332'); act(4, 3, 'Play pool', 'pool'); for (let i = 0; i < 2; i++) { box(W / 2 - 1.2, 0, D / 2 - 2 - i * 2.5, 1, .75, 1, '#3b2a1e'); I.seats.push(new THREE.Vector3(W / 2 - 1.2, 0, D / 2 - 1.2 - i * 2.5)); } art(W / 2 - .12, 2, -2, -Math.PI / 2); }
      act(-W / 2 + 4, -D / 2 + 3.4, club ? 'Bar — buy a drink' : 'Buy a drink', 'drink'); act(-W / 2 + 7, -D / 2 + 3.4, 'Ask about work', 'work'); I.staffSpots.push(new THREE.Vector3(-W / 2 + 4, 0, -D / 2 + 1.3), new THREE.Vector3(-W / 2 + 2, 0, -D / 2 + 1.3)); break; }
    case 'gym': {
      for (let i = 0; i < 4; i++) { box(-W / 2 + 1.5 + i * 1.6, 0, -D / 2 + 1.2, .8, .3, 1.8, '#222'); box(-W / 2 + 1.5 + i * 1.6, 0, -D / 2 + .35, .8, 1.3, .1, '#333', false); } act(-W / 2 + 3.5, -D / 2 + 2.8, 'Treadmill (Stamina, Speed)', 'train', { stat: 'Stamina' });
      for (let i = 0; i < 2; i++) { box(2 + i * 3, 0, -D / 2 + 1.2, 1.8, 2, .4, '#555'); box(2 + i * 3, 0, -D / 2 + 2.5, .5, .5, 1.6, '#1d1d1d'); } act(3.5, -D / 2 + 3.6, 'Weights (Strength)', 'train', { stat: 'Strength' });
      const ring = L.name.includes('Boxing'); if (ring) { box(-3, 0, 2.5, 5, .6, 5, '#1d3557'); for (const s of [-1, 1]) for (const ax of [0, 1]) box(-3 + (ax ? s * 2.4 : 0), .6, 2.5 + (ax ? 0 : s * 2.4), ax ? .06 : 5, 1.1, ax ? 5 : .06, '#e63946', false); }
      act(-3, 2.5 + (ring ? 3 : 0), ring ? 'Spar in the ring (Hand-to-Hand)' : 'Mats & agility drills (Agility)', 'train', { stat: ring ? 'Hand-to-Hand' : 'Agility' });
      box(W / 2 - .15, .5, 0, .05, 2, 6, new THREE.MeshStandardMaterial({ color: '#cfe0ea', roughness: .02, metalness: .9 }), false); act(0, D / 2 - 2, 'Front desk (membership / work)', 'work'); counter(2, D / 2 - 3, 3, '#222', '#555'); I.staffSpots.push(new THREE.Vector3(2, 0, D / 2 - 3.8)); break; }
    case 'barber': for (let i = 0; i < 3; i++) { const x = -W / 2 + 2.5 + i * 3; box(x, 0, -D / 2 + 1.6, .7, .6, .7, '#8b0000'); box(x, 1.1, -D / 2 + .14, 1.1, 1.3, .04, new THREE.MeshStandardMaterial({ color: '#dde8ee', metalness: .9, roughness: .05 }), false); I.staffSpots.push(new THREE.Vector3(x + .8, 0, -D / 2 + 1.8)); }
      act(-W / 2 + 2.5, -D / 2 + 2.8, 'Get a haircut / restyle', 'barber'); for (let i = 0; i < 4; i++) chair(W / 2 - 1, D / 2 - 1.5 - i * .9, '#333'); plant(W / 2 - .6, -D / 2 + .6); break;
    case 'dealer': { for (let i = 0; i < 3; i++) { const spec = CARS.filter(c => c.tier >= (L.name.includes('Lucky') ? 0 : 1))[(L.id + i * 3) % 10]; const car = makeCar(spec.type, [0xd62828, 0xe8e8e8, 0x1d3557][i]); car.userData.sharedParts = true; car.position.set(-W / 2 + 4 + i * 6.5, 0, -1); car.rotation.y = .5; scene.add(car); I.colliders.push({ x0: car.position.x - 2, z0: -3.5, x1: car.position.x + 2, z1: 1.5 }); }
      box(W / 2 - 3, 0, D / 2 - 3, 2, .75, 1, '#222'); chair(W / 2 - 3, D / 2 - 2.2, '#111'); act(W / 2 - 3, D / 2 - 1.6, 'Talk to sales (buy a car)', 'dealer'); I.staffSpots.push(new THREE.Vector3(W / 2 - 3, 0, D / 2 - 3.8)); plant(-W / 2 + .7, D / 2 - .7, 1.3); break; }
    case 'office': for (let i = 0; i < 6; i++) { const x = -W / 2 + 2.5 + (i % 3) * 4.5, z = -D / 2 + 2.5 + ((i / 3) | 0) * 4; box(x, 0, z, 2, .75, 1, '#e9e7e2'); box(x, .75, z - .2, .7, .45, .05, '#111', false); chair(x, z + .8, '#222'); }
      act(0, D / 2 - 2.2, 'Reception (jobs / clock in)', 'work'); counter(0, D / 2 - 3.2, 3, '#ddd', '#fff'); I.staffSpots.push(new THREE.Vector3(0, 0, D / 2 - 4)); plant(W / 2 - .7, -D / 2 + .7, 1.4); window_(0, -D / 2 + .13, 0, W * .7); break;
    case 'hospital': case 'clinic': for (let i = 0; i < (t === 'hospital' ? 5 : 3); i++) { const x = -W / 2 + 2 + i * 3.2; box(x, 0, -D / 2 + 1.6, 1, .6, 2.1, '#e6eef2'); box(x, .6, -D / 2 + 1.6, .95, .1, 2, '#f8f9fa', false); box(x + 1.4, 0, -D / 2 + 1.6, .05, 2.2, 2.2, '#a8dadc', false); }
      counter(W / 2 - 3, D / 2 - 3, 3, '#e9ecef', '#adb5bd'); act(W / 2 - 3, D / 2 - 2.1, 'Check in for care (free)', 'care'); act(-W / 2 + 3, -D / 2 + 3.4, 'Ask about work (EMT / staff)', 'work'); for (let i = 0; i < 5; i++) chair(-W / 2 + 1.5 + i * .8, D / 2 - 1.2, '#457b9d', Math.PI);
      I.staffSpots.push(new THREE.Vector3(W / 2 - 3, 0, D / 2 - 3.8), new THREE.Vector3(-W / 2 + 2.6, 0, -D / 2 + 3)); break;
    case 'precinct': case 'courthouse': case 'jail': {
      if (t === 'courthouse') { box(0, 0, -D / 2 + 1.8, 5, 1.4, 1.4, '#5c3d2e'); for (let i = 0; i < 4; i++) box(0, 0, -1 + i * 1.8, W * .6, .5, .5, '#6b4f3a'); act(0, -D / 2 + 3.2, 'Clerk (fines, eviction filings)', 'court'); I.staffSpots.push(new THREE.Vector3(0, 0, -D / 2 + 1)); }
      else { counter(0, -D / 2 + 3, 5, '#2b2d42', '#8d99ae'); act(0, -D / 2 + 4, t === 'jail' ? 'Visitation desk' : 'Front desk (report / turn yourself in)', 'precinct'); act(W / 2 - 3, -D / 2 + 4, 'Ask about work (patrol / detective)', 'work');
        for (let i = 0; i < 6; i++) box(-W / 2 + .6 + i * .35, 0, D / 2 - 3, .08, 2.6, .08, '#555'); box(-W / 2 + 1.5, 2.5, D / 2 - 3, 2.2, .1, .1, '#555', false); I.staffSpots.push(new THREE.Vector3(0, 0, -D / 2 + 2), new THREE.Vector3(3, 0, -D / 2 + 2)); }
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, .9), m('#1d3557', { side: THREE.DoubleSide })); flag.position.set(W / 2 - .2, 2.5, -2); flag.rotation.y = -Math.PI / 2; scene.add(flag); break; }
    case 'shelter': for (let i = 0; i < 6; i++) { const x = -W / 2 + 1.5 + i * 2.2; box(x, 0, -D / 2 + 1.3, 1, .4, 2, '#6c757d'); box(x, 1.3, -D / 2 + 1.3, 1, .1, 2, '#6c757d', false); }
      act(0, -D / 2 + 3, 'Take a bed for the night (free)', 'sleep'); counter(2, D / 2 - 3, 4, '#adb5bd', '#ced4da'); act(2, D / 2 - 2, 'Hot meal (free)', 'freemeal'); act(-3, D / 2 - 2, 'Caseworker (housing help)', 'caseworker'); I.staffSpots.push(new THREE.Vector3(2, 0, D / 2 - 3.8)); break;
    case 'college': for (let i = 0; i < 12; i++) { const x = -W / 2 + 2.5 + (i % 4) * 2.8, z = -1 + ((i / 4) | 0) * 1.8; box(x, 0, z, 1.2, .75, .6, '#adb5bd'); chair(x, z + .6, '#264653'); }
      box(0, 1, -D / 2 + .13, 5, 1.5, .05, '#f8f9fa', false); act(0, -D / 2 + 2.5, 'Take a class (pick a skill)', 'class'); I.staffSpots.push(new THREE.Vector3(0, 0, -D / 2 + 1.2)); break;
    case 'range': for (let i = 0; i < 5; i++) { box(-W / 2 + 2 + i * 2.5, 0, 0, .1, 2.4, 3, '#444'); const tgt = new THREE.Mesh(new THREE.PlaneGeometry(.6, .9), m('#f1f1f1', { side: THREE.DoubleSide })); tgt.position.set(-W / 2 + 3.2 + i * 2.5, 1.4, -D / 2 + .5); scene.add(tgt); }
      counter(0, 2.5, W * .8, '#283618', '#606c38'); act(0, 3.5, 'Rent a lane (Marksmanship)', 'train', { stat: 'Marksmanship' }); I.staffSpots.push(new THREE.Vector3(W / 2 - 2, 0, 3.6)); break;
    case 'warehouse': case 'port': case 'barn': for (let i = 0; i < 14; i++) box(-W / 2 + 2 + (i % 7) * 3, 0, -D / 2 + 2 + ((i / 7) | 0) * 4, 1.6, 1.2 + (i % 3) * .6, 1.6, t === 'barn' ? '#c2a878' : '#8b6b4a');
      act(0, D / 2 - 3, t === 'barn' ? 'Ranch hand work' : 'Foreman (work a shift)', 'work'); I.staffSpots.push(new THREE.Vector3(2, 0, 0), new THREE.Vector3(-4, 0, 2)); break;
    case 'stadium': for (let i = 0; i < 6; i++) box(0, i * .5, -D / 2 + 1 + i * 1.2, W * .8, .5, 1.2, '#9d0208', i === 0); act(0, 2, 'Watch the game ($25)', 'watch'); break;
    default: { // retail: bodega, grocery, liquor, dispensary, pawn, gunstore, clothing, gas
      const cloth = t === 'clothing';
      for (let i = 0; i < (W > 14 ? 4 : 3); i++) { if (cloth) { box(-W / 2 + 2.5 + i * 3, 0, -1, 2.2, .05, .4, '#222', false); box(-W / 2 + 2.5 + i * 3, 1.6, -1, 2.2, .04, .04, '#999', false); for (let k = 0; k < 7; k++) box(-W / 2 + 1.6 + i * 3 + k * .3, .7, -1, .05, .9, .45, ['#e63946', '#1d3557', '#f1faee', '#2a9d8f', '#111', '#d4a373'][(k + i) % 6], false); I.colliders.push({ x0: -W / 2 + 1.4 + i * 3, z0: -1.3, x1: -W / 2 + 3.6 + i * 3, z1: -.7 }); }
        else shelves(-W / 2 + 2.5 + i * 3, -.8, 2.2, false); }
      if (!cloth) { const cool = new THREE.Mesh(BOX, new THREE.MeshStandardMaterial({ color: '#e9f5ff', emissive: '#bfe3ff', emissiveIntensity: .5 })); cool.scale.set(W * .7, 2, .7); cool.position.set(0, 1, -D / 2 + .4); scene.add(cool); I.colliders.push({ x0: -W * .35, z0: -D / 2, x1: W * .35, z1: -D / 2 + .8 }); }
      counter(W / 2 - 2, D / 2 - 3, 2.6, '#6b4f3a', '#c9c3b5', false); act(W / 2 - 3.3, D / 2 - 3, 'Counter — buy', 'shop'); act(-W / 2 + 2.5, 1, 'Browse the shelves', 'browse');
      if (cloth) { box(W / 2 - .15, .2, -2, .04, 2, 1, new THREE.MeshStandardMaterial({ color: '#dde8ee', metalness: .9, roughness: .05 }), false); act(W / 2 - 1, -2, 'Fitting room (Create-a-Style)', 'mirror'); }
      act(W / 2 - 3.3, D / 2 - 1.6, 'Ask about work', 'work'); I.staffSpots.push(new THREE.Vector3(W / 2 - 1.2, 0, D / 2 - 3)); plant(-W / 2 + .6, D / 2 - .6); }
  }
  // Generic: each interior also has a back-room "stash" for crime grammar (homes: valuables)
  if (res) act(W / 2 - .35, -D / 2 + 3.9, 'Nightstand (valuables)', 'valuables');
  return I;
}

// Free what one interior owns (VITA-BUG-0095): its own geometries, materials and their textures. The unit box, the colour-material
// cache and showroom cars (cached car geometry and paint) are shared, so they are left alone. People are freed by the caller.
export function disposeInterior(I) { if (!I || I.disposed) return; I.disposed = true; const shared = new Set(mc.values());
  const walk = o => { if (o.userData.sharedParts) return; if (o.isLight && o.dispose) o.dispose(); /* a shadow-casting light's shadow map */ if (o.geometry && o.geometry !== BOX) o.geometry.dispose();
    for (const mt of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) if (!shared.has(mt)) { for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'alphaMap']) if (mt[k] && mt[k].isTexture) mt[k].dispose(); mt.dispose(); }
    for (const c of o.children) walk(c); };
  walk(I.scene); }
export function collideInterior(I, p, rad = .3) {
  p.x = Math.max(-I.W / 2 + .3, Math.min(I.W / 2 - .3, p.x)); p.z = Math.max(-I.D / 2 + .3, Math.min(I.D / 2 - .3, p.z));
  for (const b of I.colliders) { const cx = Math.max(b.x0, Math.min(p.x, b.x1)), cz = Math.max(b.z0, Math.min(p.z, b.z1)); const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz); if (d < rad && d > 1e-5) { p.x = cx + dx / d * rad; p.z = cz + dz / d * rad; } }
}
export function cutaway(I, camPos, focus) { for (const w of I.walls) { const n = w.userData.n; const toCam = new THREE.Vector3(camPos.x - w.position.x, 0, camPos.z - w.position.z); let facing = toCam.dot(n) > 0; // wall between camera and room
  // an inner wall folds down only when it stands between the camera and the player (camera and player on opposite sides of it)
  if (w.userData.inner && focus) { const sf = (focus.x - w.position.x) * n.x + (focus.z - w.position.z) * n.z; facing = (toCam.dot(n) > 0) !== (sf > 0); }
  const y0 = w.userData.y0 || 0; if (y0 > 0) { w.visible = !facing; continue; } const s = facing ? .35 / w.userData.H : 1; w.scale.y = w.userData.H * s; w.position.y = w.userData.H * s / 2; } }
