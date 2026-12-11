// VITA prototype — Port Sterling, generated from the user's world atlas (js/atlas.js).
// The browser build is the same layout at 1/4 scale: 100 x 100 cells of 80 m = 8 x 8 km. North is -z.
import { rng, hash2 } from './rand.js';
import * as A from './atlas.js';

export const CELL = 80, N = 100, HALF = CELL * N / 2, ROAD_W = 12, WALK = 4;
export const XF = A.makeXf(CELL * N / 32000);            // atlas units <-> metres at this scale
export const cellX = c => c * CELL - HALF, cellZ = r => r * CELL - HALF;
export const toCell = (x, z) => [Math.floor((z + HALF) / CELL), Math.floor((x + HALF) / CELL)];
export const atlasPt = ([u, v]) => [XF.x(u), XF.z(v)];
const cu = c => XF.u(cellX(c) + CELL / 2), cv = r => XF.v(cellZ(r) + CELL / 2);
const nodeOf = ([u, v]) => [Math.round((XF.x(u) + HALF) / CELL), Math.round((XF.z(v) + HALF) / CELL)]; // [col line, row line]

// ---------- Zones: one letter per cell drives building style, density and wealth ----------
export const ZONES = {
  D: { name: 'The Exchange', wealth: .8, blurb: 'Downtown towers, offices, nightlife. Career play.' },
  C: { name: 'Crown Island', wealth: .95, blurb: 'Old money towers around Crown Park. The bridges are the chokepoints.' },
  N: { name: 'North Borough', wealth: .6, blurb: 'Brownstones and mid-rises across the Sound.' },
  Q: { name: 'Sterling Quay', wealth: .85, blurb: 'Marinas, condos, the ferry terminal. The money district.' },
  S: { name: 'Sable Key', wealth: .7, blurb: 'Beachfront hotel strip behind the bay causeways.' },
  M: { name: 'Morrow', wealth: .35, blurb: 'Working South Side blocks under the El. Cheap rent, real texture — where most stories start.' },
  A: { name: 'Ash Courts', wealth: .15, blurb: 'The projects: eighteen slabs, West Mercy ER, the station at the gate. Thin police help, strong network.' },
  K: { name: 'Southworks', wealth: .35, blurb: 'Warehouses, boxing gyms, the stadium.' },
  U: { name: 'Bell Basin', wealth: .5, blurb: 'Lake houses, schools and yards around Bell Lake.' },
  H: { name: 'Lumen Hills', wealth: .95, blurb: 'Ridge houses above the sprawl.' },
  Y: { name: 'Arcadia', wealth: .5, blurb: 'The everyman sprawl and the studios. Where the middle lands.' },
  W: { name: 'Pacific Row', wealth: .55, blurb: 'Beach houses down to Sunset Pier.' },
  E: { name: 'Meridian', wealth: .5, blurb: 'Airport suburbs: motels, strip malls, cul-de-sacs.' },
  O: { name: 'Palma', wealth: .65, blurb: 'Stucco and palms on the south shore.' },
  P: { name: 'Meridian International', wealth: .5, blurb: 'Twin runways at the south end of the city.' },
  T: { name: 'Lone Star', wealth: .5, blurb: 'An inland skyline over ranch land.' },
  X: { name: 'Mesquite', wealth: .3, blurb: 'Ranch land. Distance is danger out here.' },
  F: { name: 'Mesquite Wind Farm', wealth: .3, blurb: 'Turbines over open land.' },
  G: { name: 'Park', wealth: .6, blurb: 'Trees and paths.' },
  B: { name: 'Beach', wealth: .6, blurb: 'Sand on the bay.' },
  I: { name: 'Iron Reach', wealth: .2, blurb: 'The industrial island: container port and the jail.' },
  R: { name: 'West Side', wealth: .2, blurb: 'The rough edge.' },
  l: { name: 'Bell Lake', wealth: 0, blurb: '' }, r: { name: 'Sterling River', wealth: 0, blurb: '' }, '~': { name: 'Sterling Bay', wealth: 0, blurb: '' },
};
export const isWaterZ = z => z === '~' || z === 'l' || z === 'r';
const LAKE = A.samplePath(A.LAKE), RIVER = A.samplePath(A.RIVER, 16);
const AIRPORT = [512, 1006, 616, 1062]; // runway field (atlas units), just south of Meridian International station
const near = (u, v, p, d) => Math.hypot(u - p[0], v - p[1]) < d;
function zoneFor(name, u, v) {
  switch (name) {
    case 'Mesquite': return near(u, v, [140, 264], 30) ? 'F' : 'X';
    case 'Lone Star': return near(u, v, [520, 252], 34) ? 'T' : near(u, v, [520, 252], 62) ? 'U' : 'X';
    case 'North Borough': return 'N';
    case 'Bell Basin': return A.distToPolyline(LAKE, u, v) < 42 || A.distToPolyline(A.RAIL[1], u, v) < 22 ? 'U' : 'X';
    case 'The Exchange': return near(u, v, [722, 515], 92) ? 'D' : 'N';
    case 'Morrow': return 'M'; case 'Ash Courts': return 'A'; case 'Southworks': return 'K'; case 'Lumen Hills': return 'H'; case 'Arcadia': return 'Y';
    case 'Pacific Row': return 'W'; case 'Meridian': return u > AIRPORT[0] && u < AIRPORT[2] && v > AIRPORT[1] && v < AIRPORT[3] ? 'P' : 'E';
    case 'Sterling Quay': return 'Q'; case 'Palma': return 'O'; case 'Crown Island': return 'C'; case 'Iron Reach': return 'I'; case 'Sable Key': return 'S';
  }
  return 'X';
}
export const grid = [], dgrid = [];
const DNAMES = Object.keys(A.DISTRICTS);
for (let r = 0; r < N; r++) { const row = [], drow = [];
  for (let c = 0; c < N; c++) { const u = cu(c), v = cv(r);
    if (!A.LAND.some(p => A.inPoly(p, u, v))) { row.push('~'); drow.push(v < 700 && u > 790 ? 'The Sound' : 'Sterling Bay'); continue; }
    if (A.inPoly(LAKE, u, v)) { row.push('l'); drow.push('Bell Lake'); continue; }
    if (u < 815 && A.distToPolyline(RIVER, u, v) < A.RIVER_HALF + .3) { row.push('r'); drow.push('Sterling River'); continue; }
    let d = null; for (const n of DNAMES) if (A.inPoly(A.DISTRICTS[n][2], u, v)) d = n;
    if (!d) { let bd = 1e9; for (const n of DNAMES) { if (n === 'Ash Courts') continue; const pg = A.DISTRICTS[n][2]; const dd = A.distToPolyline([...pg, pg[0]], u, v); if (dd < bd) { bd = dd; d = n; } } } // gaps in the atlas: the nearest district edge
    let z = zoneFor(d, u, v), dn = d;
    for (const [pn, poly] of Object.entries(A.PARKS)) if (A.inPoly(poly, u, v)) { z = 'G'; dn = pn; }
    if (near(u, v, A.CIVIC['Sterling Zoo'], 11)) { z = 'G'; dn = 'Sterling Zoo'; }
    if (near(u, v, A.STATION_AT['Sterling Park Cemetery'], 12) && z !== 'G') { z = 'G'; dn = 'Sterling Park Cemetery'; }
    row.push(z); drow.push(dn); }
  grid.push(row); dgrid.push(drow); }
// beaches: south-shore and island cells that touch the open bay
for (let r = 1; r < N - 1; r++) for (let c = 1; c < N - 1; c++) { const z = grid[r][c]; if (!'WOS'.includes(z)) continue;
  if ([[r + 1, c], [r, c + 1], [r, c - 1]].some(([a, b]) => grid[a][b] === '~') && (z !== 'S' || c > 89)) grid[r][c] = 'B'; }
export const zoneAt = (r, c) => (r < 0 || c < 0 || r >= N || c >= N) ? '~' : grid[r][c];
export function districtName(r, c) { if (r < 0 || c < 0 || r >= N || c >= N) return 'Sterling Bay'; return dgrid[r][c]; }

// ---------- Ash Courts (canon street atlas rev 0.1): 3 x 3 superblocks, 18 paired slabs, West Mercy ER on the west,
// the school to the south-east, a DIY skate lot, the station at the entrance on the El arterial ----------
const AC = (() => { let r0 = N, r1 = -1, c0 = N, c1 = -1; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (grid[r][c] === 'A') { r0 = Math.min(r0, r); r1 = Math.max(r1, r); c0 = Math.min(c0, c); c1 = Math.max(c1, c); } return { r0, r1, c0, c1 }; })();
export const ASH = { ...AC, sbR: AC.r0, sbC: AC.c1 - 5 }; // superblock group: 6 x 6 cells at the north-east of the district
const inSB = (r, c) => r >= ASH.sbR && r < ASH.sbR + 6 && c >= ASH.sbC && c < ASH.sbC + 6;
const sbOf = (r, c) => inSB(r, c) ? ((r - ASH.sbR) >> 1) * 3 + ((c - ASH.sbC) >> 1) : -1;

// ---------- Roads ----------
const URBAN = 'DCNQSMAKUHYTIBWOE';
const roadful = z => URBAN.includes(z) || z === 'G';
export const roads = []; // {x1,z1,x2,z2,bridge,art,name}
const segKey = new Map();
function addSeg(x1, z1, x2, z2, bridge, art) { if (x1 > x2 || z1 > z2) [x1, z1, x2, z2] = [x2, z2, x1, z1]; const k = `${x1},${z1},${x2},${z2}`; const ex = segKey.get(k);
  if (ex) { if (art) { ex.art = art; if (bridge) ex.bridge = true; } return; } const s = { x1, z1, x2, z2, bridge: !!bridge, art: art || null }; segKey.set(k, s); roads.push(s); }
// unit edges: 'h' from node (c,r) to (c+1,r); 'v' from (c,r) to (c,r+1). Adjacent cells: h -> (r-1,c),(r,c); v -> (r,c-1),(r,c)
const edgeCells = (ax, c, r) => ax === 'h' ? [[r - 1, c], [r, c]] : [[r, c - 1], [r, c]];
function edgeWanted(ax, c, r) { const [[r1, c1], [r2, c2]] = edgeCells(ax, c, r); const a = zoneAt(r1, c1), b = zoneAt(r2, c2);
  if (isWaterZ(a) && isWaterZ(b)) return false; if (a === 'P' && b === 'P') return false;
  if (inSB(r1, c1) && inSB(r2, c2) && sbOf(r1, c1) === sbOf(r2, c2)) return false; // inside an Ash Courts superblock: paths, not streets
  if (roadful(a) || roadful(b)) return true;
  const rural = z => z === 'X' || z === 'F' || z === 'P' || z === 'B';
  if (rural(a) || rural(b)) return ax === 'h' ? r % 5 === 0 : c % 5 === 0;
  return false; }
const put = (ax, c, r, bridge, art) => ax === 'h' ? addSeg(cellX(c), cellZ(r), cellX(c + 1), cellZ(r), bridge, art) : addSeg(cellX(c), cellZ(r), cellX(c), cellZ(r + 1), bridge, art);
const edgeWater = (ax, c, r) => edgeCells(ax, c, r).every(([a, b]) => isWaterZ(zoneAt(a, b)));
for (let r = 0; r <= N; r++) for (let c = 0; c < N; c++) if (edgeWanted('h', c, r)) put('h', c, r);
for (let c = 0; c <= N; c++) for (let r = 0; r < N; r++) if (edgeWanted('v', c, r)) put('v', c, r);
// river bridges: every third avenue crosses the Sterling River (short water runs only)
for (let c = 3; c < N; c += 3) { let r = 0; while (r < N) { if (!edgeWater('v', c, r)) { r++; continue; } let e = r; while (e < N && edgeWater('v', c, e)) e++;
  const top = zoneAt(r - 1, c), riv = zoneAt(r, c) === 'r' || zoneAt(r, c - 1) === 'r'; if (riv && e - r <= 3 && r > 0 && e < N && roadful(top)) for (let k = r; k < e; k++) put('v', c, k, true); r = e; } }
// regional roads: staircase each polyline onto the grid; they are the arterials (and the causeways/bridges over water)
function stair(c0, r0, c1, r1, fn) { let c = c0, r = r0; const dc = c1 - c0, dr = r1 - r0; const n = Math.abs(dc) + Math.abs(dr);
  for (let i = 0; i < n; i++) { const fc = Math.abs(dc) ? Math.abs(c - c0) / Math.abs(dc) : 1, fr = Math.abs(dr) ? Math.abs(r - r0) / Math.abs(dr) : 1;
    if (c !== c1 && (r === r1 || fc <= fr)) { const nc = c + Math.sign(dc); fn('h', Math.min(c, nc), r); c = nc; } else { const nr = r + Math.sign(dr); fn('v', c, Math.min(r, nr)); r = nr; } } }
A.ROADS.forEach((pl, i) => { const name = A.ROAD_NAMES[i]; for (let k = 0; k < pl.length - 1; k++) { const [c0, r0] = nodeOf(pl[k]), [c1, r1] = nodeOf(pl[k + 1]);
  stair(Math.max(0, Math.min(N, c0)), Math.max(0, Math.min(N, r0)), Math.max(0, Math.min(N, c1)), Math.max(0, Math.min(N, r1)), (ax, c, r) => { if (c >= N && ax === 'h' || r >= N && ax === 'v') return; put(ax, c, r, edgeWater(ax, c, r), name); }); } });
// road graph nodes for traffic / pedestrians; keep only the main connected network
export const nodes = new Map(); // key "x,z" -> [neighbor keys]
const nk = (x, z) => `${x},${z}`;
function rebuildNodes() { nodes.clear(); for (const s of roads) { const a = nk(s.x1, s.z1), b = nk(s.x2, s.z2); if (!nodes.has(a)) nodes.set(a, []); if (!nodes.has(b)) nodes.set(b, []); nodes.get(a).push(b); nodes.get(b).push(a); } }
rebuildNodes();
{ const comp = new Map(); let best = null, bestN = 0; for (const k of nodes.keys()) { if (comp.has(k)) continue; const st = [k], id = k; comp.set(k, id); let n = 0; while (st.length) { const u = st.pop(); n++; for (const v of nodes.get(u)) if (!comp.has(v)) { comp.set(v, id); st.push(v); } } if (n > bestN) { bestN = n; best = id; } }
  for (let i = roads.length - 1; i >= 0; i--) { const s = roads[i]; if (comp.get(nk(s.x1, s.z1)) !== best) { segKey.delete(`${s.x1},${s.z1},${s.x2},${s.z2}`); roads.splice(i, 1); } } rebuildNodes(); }
export const parseNode = k => k.split(',').map(Number);
export const segAt = (x1, z1, x2, z2) => segKey.get(`${x1},${z1},${x2},${z2}`);

// is a point on road surface (incl. sidewalk) of any segment?
export function onRoad(x, z, extra = WALK) {
  const hw = ROAD_W / 2 + extra;
  const gx = Math.round((x + HALF) / CELL) * CELL - HALF, gz = Math.round((z + HALF) / CELL) * CELL - HALF;
  if (Math.abs(x - gx) < hw) { const r0 = Math.floor((z + HALF) / CELL); if (segKey.has(`${gx},${cellZ(r0)},${gx},${cellZ(r0 + 1)}`)) return true; }
  if (Math.abs(z - gz) < hw) { const c0 = Math.floor((x + HALF) / CELL); if (segKey.has(`${cellX(c0)},${gz},${cellX(c0 + 1)},${gz}`)) return true; }
  if (Math.abs(x - gx) < hw && Math.abs(z - gz) < hw && nodes.has(nk(gx, gz))) return true;
  return false;
}
export function isLand(x, z) { const [r, c] = toCell(x, z); return !isWaterZ(zoneAt(r, c)); }
export function walkable(x, z) { if (Math.abs(x) > HALF - 2 || Math.abs(z) > HALF - 2) return false; return isLand(x, z) || onRoad(x, z, 3); }
export function nearestNode(x, z) { const gx = Math.round((x + HALF) / CELL), gz = Math.round((z + HALF) / CELL); let b = null, bd = 1e18;
  for (let rad = 0; rad < 12 && !b; rad++) for (let i = -rad; i <= rad; i++) for (let j = -rad; j <= rad; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== rad) continue; const k = nk(cellX(gx + i), cellZ(gz + j)); if (!nodes.has(k)) continue; const [nx, nz] = parseNode(k); const d = (nx - x) ** 2 + (nz - z) ** 2; if (d < bd) { bd = d; b = k; } }
  if (!b) for (const k of nodes.keys()) { const [nx, nz] = parseNode(k); const d = (nx - x) ** 2 + (nz - z) ** 2; if (d < bd) { bd = d; b = k; } }
  return b; }
// nodes within a radius (grid scan, not a full sweep)
export function nodesNear(x, z, rMin, rMax) { const out = []; const g0 = Math.floor((x - rMax + HALF) / CELL), g1 = Math.ceil((x + rMax + HALF) / CELL), h0 = Math.floor((z - rMax + HALF) / CELL), h1 = Math.ceil((z + rMax + HALF) / CELL);
  for (let i = g0; i <= g1; i++) for (let j = h0; j <= h1; j++) { const k = nk(cellX(i), cellZ(j)); if (!nodes.has(k)) continue; const d = Math.hypot(cellX(i) - x, cellZ(j) - z); if (d > rMin && d < rMax) out.push(k); } return out; }

// ---------- El (elevated rail): 8 lines, 107 stations, routed over the streets ----------
export const STATIONS = []; const stByName = new Map();
for (const [name, at] of Object.entries(A.STATION_AT)) { const [cl, rl] = nodeOf(at); let k = nk(cellX(cl), cellZ(rl)); if (!nodes.has(k)) k = nearestNode(cellX(cl), cellZ(rl));
  const st = { name, pos: parseNode(k), lines: [] }; STATIONS.push(st); stByName.set(name, st); }
// platforms never share a corner: nudge a collision to the nearest free node
{ const taken = new Map(); for (const st of STATIONS) { let k = nk(...st.pos); if (taken.has(k)) { let b = null, bd = 1e18; for (const nkey of nodesNear(st.pos[0], st.pos[1], 1, 260)) { if (taken.has(nkey)) continue; const [x, z] = parseNode(nkey); const d = Math.hypot(x - st.pos[0], z - st.pos[1]); if (d < bd) { bd = d; b = nkey; } } if (b) { k = b; st.pos = parseNode(b); } } taken.set(k, st); } }
const waterCount = (pts) => { let n = 0; for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1]; const steps = Math.round(Math.hypot(bx - ax, bz - az) / CELL); for (let s = 0; s < steps; s++) { const x = ax + (bx - ax) * (s + .5) / steps, z = az + (bz - az) * (s + .5) / steps; if (!isLand(x + 9, z + 9)) n++; } } return n; };
export const EL_LINES = A.EL.map(L => { const pts = []; const push = p => { const l = pts[pts.length - 1]; if (!l || l[0] !== p[0] || l[1] !== p[1]) pts.push(p); };
  L.stations.forEach((n, i) => { const st = stByName.get(n); st.lines.push(L.id); const p = st.pos; if (!i) return push(p); const q = pts[pts.length - 1];
    const a = [[p[0], q[1]], p], b = [[q[0], p[1]], p]; const wa = waterCount([q, ...a]), wb = waterCount([q, ...b]); for (const x of (wa <= wb ? a : b)) push(x); });
  // merge collinear runs
  const m = [pts[0]]; for (let i = 1; i < pts.length - 1; i++) { const a = m[m.length - 1], b = pts[i], c = pts[i + 1]; if ((a[0] === b[0] && b[0] === c[0]) || (a[1] === b[1] && b[1] === c[1])) continue; m.push(b); } m.push(pts[pts.length - 1]);
  return { id: L.id, name: L.name, full: L.full, color: parseInt(L.color.slice(1), 16), css: L.color, stations: L.stations.map(n => stByName.get(n)), pts: m }; });
export const stationByName = n => stByName.get(n);
// distance along a line between two of its stations (for fares and ride times)
export function lineDistance(line, a, b) { const at = st => { let d = 0; for (let i = 0; i < line.pts.length - 1; i++) { const [ax, az] = line.pts[i], [bx, bz] = line.pts[i + 1]; const [x, z] = st.pos;
    if ((ax === bx && x === ax && z >= Math.min(az, bz) && z <= Math.max(az, bz)) || (az === bz && z === az && x >= Math.min(ax, bx) && x <= Math.max(ax, bx))) return d + Math.hypot(x - ax, z - az); d += Math.hypot(bx - ax, bz - az); } return d; };
  return Math.abs(at(a) - at(b)); }
export const FERRIES = A.FERRIES.map(f => ({ ...f, pts: f.pts.map(atlasPt) }));

// ---------- Names ----------
const FIRST = ['Marcus', 'Dana', 'Luis', 'Keisha', 'Tom', 'Priya', 'Andre', 'Sofia', 'Jamal', 'Erin', 'Victor', 'Mei', 'Darnell', 'Rosa', 'Kevin', 'Aaliyah', 'Nate', 'Grace', 'Omar', 'Tasha', 'Brian', 'Lena', 'Hector', 'Zoe', 'Malik', 'Nina', 'Carlos', 'Hannah', 'Devon', 'Ivy', 'Reggie', 'Camila', 'Theo', 'Imani', 'Sam', 'Yara', 'Felix', 'Bri', 'Rafael', 'June', 'Terrell', 'Ana', 'Owen', 'Jada', 'Paulie', 'Kim', 'Dre', 'Lucia', 'Eli', 'Monique', 'Gus', 'Wren', 'Isaiah', 'Tess', 'Ray', 'Nadia', 'Cole', 'Ebony', 'Mateo', 'Ruth'];
const LAST = ['Okafor', 'Reyes', 'Kowalski', 'Washington', 'Nguyen', 'Patel', 'Russo', 'Johnson', 'Hernandez', 'Kim', 'Brooks', 'Sullivan', 'Moreno', 'Carter', 'Novak', 'Thompson', 'Bell', 'Ortiz', 'Greene', 'Murphy', 'Haddad', 'Lewis', 'Castillo', 'Byrne', 'Price', 'Dubois', 'Walsh', 'Santos', 'Fisher', 'Mendez'];
export function personName(seed) { const r = rng(seed * 7 + 3); return FIRST[(r() * FIRST.length) | 0] + ' ' + LAST[(r() * LAST.length) | 0]; }

// ---------- Business catalogue ----------
export const BIZ = {
  fastfood: { names: ['Bolt Burger', 'Cluck Shack', 'Taco Rápido'], sign: ['#d62828', '#ffd23f'], hours: [6, 25], floor: 'redtile' },
  diner: { names: ['Lantern Diner', "Mae's Grill", 'Blue Plate'], sign: ['#0b4f6c', '#f8f4e3'], hours: [6, 23], floor: 'checker' },
  bodega: { names: ['Kwik Stop', 'Corner Mart', 'Sunny Bodega'], sign: ['#1b998b', '#fff'], hours: [0, 24], floor: 'lino' },
  grocery: { names: ['FreshWay Market', 'Harvest Foods'], sign: ['#2d6a4f', '#f1faee'], hours: [7, 22], floor: 'tile' },
  cafe: { names: ['Lakeview Coffee', 'Grind & Co.', 'Ferry Beans'], sign: ['#3d2b1f', '#f2e3c6'], hours: [6, 19], floor: 'wood' },
  bar: { names: ['The Copper Room', 'Rusty Anchor', 'Sterling Tap', 'Last Call'], sign: ['#2b1d14', '#e07a2f'], hours: [16, 26], floor: 'walnut' },
  club: { names: ['VOLT', 'Neon Harbor', 'Afterglow'], sign: ['#12002b', '#ff2fd6'], hours: [21, 28], floor: 'concrete' },
  gym: { names: ['Iron Temple Gym', 'Quay Fitness', 'Southworks Boxing'], sign: ['#111', '#e5e5e5'], hours: [5, 23], floor: 'rubber' },
  barber: { names: ['Fade Factory', 'Salon Belle', 'Clean Cuts'], sign: ['#f8f8f8', '#c1121f'], hours: [9, 20], floor: 'checker' },
  clothing: { names: ['Threadline', 'Maison Quay', 'Second Stitch'], sign: ['#f5f0e8', '#222'], hours: [10, 21], floor: 'wood' },
  pawn: { names: ['Pawn King', 'Gold & Loan'], sign: ['#ffd60a', '#000'], hours: [10, 19], floor: 'lino' },
  liquor: { names: ['Bottle Shop', 'Liquor Barn'], sign: ['#6a040f', '#fff'], hours: [9, 24], floor: 'lino' },
  dispensary: { names: ['Green Lantern Dispensary', 'Leaf & Co.'], sign: ['#0b3d20', '#b7e4c7'], hours: [9, 22], floor: 'wood' },
  gas: { names: ['Petro+', 'Lakeline Gas'], sign: ['#023e8a', '#ffb703'], hours: [0, 24], floor: 'tile' },
  dealer: { names: ['Hartford of Arcadia', 'Kessler Quay Motors', 'Lucky Lot Autos', 'Tanaka Sterling'], sign: ['#14213d', '#fca311'], hours: [9, 20], floor: 'tile' },
  gunstore: { names: ['Exchange Arms', 'Southworks Gun & Pawn', 'Lone Star Outfitters'], sign: ['#283618', '#dda15e'], hours: [10, 19], floor: 'concrete' },
  office: { names: ['Halcyon Tech', 'Sterling Mutual', 'Brightline Logistics', 'Vanta Media'], sign: ['#0d1b2a', '#e0e1dd'], hours: [7, 19], floor: 'carpet' },
};
export const CIVIC = {
  hospital: { sign: ['#ffffff', '#c1121f'], hours: [0, 24], floor: 'tile' },
  clinic: { sign: ['#ffffff', '#c1121f'], hours: [0, 24], floor: 'tile' },
  precinct: { sign: ['#0a2463', '#ffffff'], hours: [0, 24], floor: 'tile' },
  courthouse: { sign: ['#e9e4d8', '#222'], hours: [8, 17], floor: 'tile' },
  shelter: { sign: ['#ffb703', '#023047'], hours: [0, 24], floor: 'lino' },
  college: { sign: ['#5a189a', '#fff'], hours: [8, 21], floor: 'tile' },
  range: { sign: ['#283618', '#fefae0'], hours: [9, 21], floor: 'concrete' },
  port: { sign: ['#14213d', '#fca311'], hours: [0, 24], floor: 'concrete' },
  jail: { sign: ['#333', '#eee'], hours: [0, 24], floor: 'concrete' },
  stadium: { sign: ['#c1121f', '#fff'], hours: [10, 23], floor: 'concrete' },
};
const ZONE_BIZ = {
  D: ['office', 'office', 'cafe', 'bar', 'club', 'diner', 'clothing', 'gym', 'barber', 'fastfood', 'gunstore', 'liquor'],
  C: ['office', 'cafe', 'clothing', 'bar', 'gym'],
  N: ['cafe', 'bodega', 'bar', 'diner', 'barber', 'grocery', 'clothing', 'gym', 'dispensary'],
  Q: ['cafe', 'bar', 'club', 'clothing', 'gym', 'diner', 'dealer', 'grocery'],
  S: ['bar', 'club', 'cafe', 'fastfood', 'liquor', 'clothing'],
  O: ['cafe', 'bar', 'clothing', 'grocery', 'diner', 'dispensary', 'gym'],
  M: ['bodega', 'fastfood', 'fastfood', 'diner', 'barber', 'bar', 'pawn', 'liquor', 'grocery', 'gym', 'dispensary'],
  A: ['bodega', 'fastfood', 'fastfood', 'barber', 'liquor', 'pawn'],
  R: ['bodega', 'fastfood', 'liquor', 'pawn', 'bar', 'barber'],
  K: ['fastfood', 'gym', 'bar', 'bodega', 'gunstore', 'pawn', 'diner'],
  Y: ['fastfood', 'fastfood', 'grocery', 'gas', 'dealer', 'dealer', 'clothing', 'gym', 'diner', 'bodega', 'cafe', 'pawn'],
  E: ['fastfood', 'gas', 'diner', 'bodega', 'dealer', 'liquor', 'grocery'],
  W: ['cafe', 'bodega', 'bar', 'fastfood', 'gym'],
  T: ['office', 'diner', 'bar', 'gunstore', 'bodega', 'gas', 'cafe'],
  U: ['bodega', 'gas', 'cafe', 'diner'], H: [], X: ['gas', 'gunstore'], I: [],
};
// Fixed civic placements at atlas positions (the atlas's civic index, plus the doc's precincts)
const FIXED = [
  [[452, 668], 'hospital', 'West Mercy Hospital'], [[752, 540], 'hospital', 'Exchange General'], [[990, 345], 'hospital', 'Crown Medical'], [[122, 322], 'clinic', 'Mesquite Clinic'],
  [[718, 482], 'precinct', 'SPD Headquarters'], [[590, 708], 'precinct', 'Morrow Precinct'], [[760, 722], 'precinct', 'Southworks Precinct'], [[792, 944], 'precinct', 'Sterling Quay Precinct'],
  [[402, 858], 'precinct', 'Arcadia Precinct'], [[742, 252], 'precinct', 'North Borough Precinct'], [[962, 402], 'precinct', 'Crown Island Precinct'], [[512, 280], 'precinct', 'Lone Star Sheriff'],
  [[330, 1014], 'precinct', 'Pacific Row Precinct'], [[600, 968], 'precinct', 'Meridian Precinct'], [[972, 900], 'precinct', 'Sable Key Precinct'],
  [[734, 506], 'courthouse', 'Sterling County Courthouse'], [[606, 724], 'shelter', 'Harbor Light Shelter'], [[684, 468], 'college', 'Sterling Community College'],
  [[309, 455], 'range', 'Bell Basin Gun Range'], [[912, 646], 'port', 'Iron Reach Container Port'], [[886, 602], 'jail', 'Iron Reach Jail'], [[678, 735], 'stadium', 'Southworks Stadium'],
];

// ---------- Lots ----------
export const lots = [];
function roadOnEdge(r, c, side) { // side: 0 N,1 E,2 S,3 W
  const x0 = cellX(c), z0 = cellZ(r);
  if (side === 0) return segKey.has(`${x0},${z0},${x0 + CELL},${z0}`);
  if (side === 2) return segKey.has(`${x0},${z0 + CELL},${x0 + CELL},${z0 + CELL}`);
  if (side === 3) return segKey.has(`${x0},${z0},${x0},${z0 + CELL}`);
  return segKey.has(`${x0 + CELL},${z0},${x0 + CELL},${z0 + CELL}`);
}
const STYLE = { D: ['glass', 'stone', 'glass', 'deco'], C: ['glass', 'deco', 'glass'], N: ['brown', 'brick', 'brown'], Q: ['white', 'glass'], S: ['white', 'stucco'], O: ['stucco', 'white', 'stucco'], M: ['brick', 'frame', 'brown'], A: ['rust'], R: ['brick', 'rust', 'ware'], K: ['ware', 'brick'], U: ['house'], W: ['house'], E: ['house'], H: ['villa'], Y: ['stucco', 'mall'], T: ['glass', 'stone', 'stucco'], X: ['ranch'], I: ['ware'] };

function addLot(o) { o.id = lots.length; lots.push(o); return o; }
function frontage(r, c, R, cx, cz) { // choose door side facing a road, nearest
  const x0 = cellX(c), z0 = cellZ(r); const d = [cz - z0, x0 + CELL - cx, z0 + CELL - cz, cx - x0];
  let best = -1, bd = 1e9; for (let s = 0; s < 4; s++) if (roadOnEdge(r, c, s) && d[s] < bd) { bd = d[s]; best = s; }
  return best < 0 ? 2 : best;
}
const anyRoad = (r, c) => [0, 1, 2, 3].some(s => roadOnEdge(r, c, s));
for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
  const z = grid[r][c]; if (isWaterZ(z) || z === 'G' || z === 'B' || z === 'P' || z === 'F') continue;
  if (z !== 'A' && z !== 'X' && !anyRoad(r, c)) continue; // a block nobody can reach stays empty
  const R = rng(hash2(r + 11, c + 7)); const x0 = cellX(c) + ROAD_W / 2 + WALK, z0 = cellZ(r) + ROAD_W / 2 + WALK, S = CELL - ROAD_W - 2 * WALK; // 60
  const st = STYLE[z]; const pick = a => a[(R() * a.length) | 0]; const district = districtName(r, c);
  const mk = (cx, cz, w, d, h, style, side) => {
    side = side ?? frontage(r, c, R, cx, cz);
    const dn = [[0, -1], [1, 0], [0, 1], [-1, 0]][side];
    const door = { x: cx + dn[0] * (w / 2 + .6), z: cz + dn[1] * (d / 2 + .6), nx: dn[0], nz: dn[1] };
    return addLot({ r, c, zone: z, district, x: cx, z: cz, w, d, h, style, door, kind: 'res', type: 'apartment', name: '' });
  };
  if (z === 'D' || z === 'C' || z === 'T') {
    const q = 27; const core = z === 'D' ? Math.max(0, 1 - Math.hypot(cu(c) - 722, cv(r) - 515) / 95) : 1; const hmin = z === 'T' ? 18 : z === 'C' ? 50 : 22 + core * 20, hmax = z === 'T' ? 75 : z === 'C' ? 190 : 60 + core * 150;
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { if (R() < .08) continue; const w = q - R() * 6, d = q - R() * 6; mk(x0 + 15 + i * 30, z0 + 15 + j * 30, w, d, hmin + R() ** 2 * (hmax - hmin), pick(st)); }
  } else if (z === 'N' || z === 'M') {
    const n = 4, w = S / n; for (let side = 0; side < 4; side++) for (let i = 0; i < n; i++) {
      if (R() < (z === 'M' ? .14 : .05)) continue; const d = 16; const h = z === 'N' ? 10 + R() * 14 : 7 + R() * 6; let cx, cz, ww = w - 1.2, dd = d;
      if (side === 0) { cx = x0 + w * i + w / 2; cz = z0 + d / 2; } else if (side === 2) { cx = x0 + w * i + w / 2; cz = z0 + S - d / 2; }
      else if (side === 1) { if (i === 0 || i === n - 1) continue; cx = x0 + S - d / 2; cz = z0 + w * i + w / 2; ww = d; dd = w - 1.2; } else { if (i === 0 || i === n - 1) continue; cx = x0 + d / 2; cz = z0 + w * i + w / 2; ww = d; dd = w - 1.2; }
      mk(cx, cz, ww, dd, h, pick(st), roadOnEdge(r, c, side) ? side : undefined);
    }
  } else if (z === 'A') {
    const sb = sbOf(r, c);
    if (sb >= 0) { if (((r - ASH.sbR) & 1) || ((c - ASH.sbC) & 1)) continue; // one superblock = 2 x 2 cells; build once from its north-west cell
      // two parallel slabs ~19 x 75 m, ~60 m apart, 12–15 storeys; a courtyard path between
      const bx = cellX(c), bz = cellZ(r), span = CELL * 2;
      for (const k of [0, 1]) { const cx = bx + span * (k ? .69 : .31), cz = bz + span / 2, nx = k ? 1 : -1; addLot({ r, c, zone: z, district, x: cx, z: cz, w: 19, d: 74, h: 36 + R() * 10, style: 'rust', door: { x: cx + nx * 10.1, z: cz, nx, nz: 0 }, kind: 'res', type: 'projects', name: '', sb }); }
      continue; }
    // the rest of Ash Courts: walk-ups and corner stores on the edge blocks
    for (let i = 0; i < 3; i++) for (const j of [0, 1]) { if (R() < .2) continue; mk(x0 + 10 + i * 20, j ? z0 + S - 10 : z0 + 10, 15, 16, 7 + R() * 6, pick(['brick', 'frame', 'brick'])); }
  } else if (z === 'R' || z === 'K' || z === 'I') {
    const big = z !== 'R' || R() < .4; if (big) mk(x0 + 30, z0 + 22, 50, 30, 9 + R() * 6, 'ware');
    for (let i = 0; i < 3; i++) if (R() < .7) mk(x0 + 10 + i * 20, z0 + 50, 17, 16, 6 + R() * 8, pick(st));
  } else if (z === 'Q' || z === 'S' || z === 'O') {
    const hb = z === 'Q' ? 30 : z === 'O' ? 10 : 16, hr = z === 'O' ? 22 : 45;
    mk(x0 + 16, z0 + 18, 26, 26, hb + R() * hr, pick(st)); mk(x0 + 46, z0 + 44, 22, 26, hb * .8 + R() * hr * .9, pick(st));
    if (R() < .7) mk(x0 + 45, z0 + 12, 22, 14, 6 + R() * 4, 'stucco');
  } else if (z === 'U' || z === 'W' || z === 'E') {
    if (z === 'E' && R() < .22) { mk(x0 + 30, z0 + 10, 56, 16, 6.5, 'mall'); continue; }
    for (let side of [0, 2]) for (let i = 0; i < 3; i++) { const cx = x0 + 10 + i * 20, cz = side === 0 ? z0 + 9 : z0 + S - 9; if (R() < (z === 'W' ? .05 : .1)) continue; mk(cx, cz, 11, 10, z === 'W' && R() < .3 ? 8.5 : 5.5, 'house', roadOnEdge(r, c, side) ? side : undefined); }
  } else if (z === 'H') {
    mk(x0 + 20 + R() * 20, z0 + 20 + R() * 20, 24, 18, 9, 'villa');
  } else if (z === 'Y') {
    mk(x0 + 30, z0 + 9, 56, 16, 6.5, 'mall'); if (R() < .6) mk(x0 + 12, z0 + 46, 18, 18, 6, 'stucco'); if (R() < .6) mk(x0 + 44, z0 + 46, 22, 18, 7 + R() * 10, 'stucco');
  } else if (z === 'X') {
    if (!anyRoad(r, c) && R() < .75) continue; if (R() < .4) mk(x0 + 20, z0 + 20, 14, 11, 5, 'ranch'); if (R() < .22) mk(x0 + 44, z0 + 40, 14, 20, 8, 'barn');
  }
}
// Ash Courts landmarks from the street atlas: West Mercy ER on the west edge, the school to the south-east, the skate lot south-west
function fixedLot(r, c, w, d, h, style, fixed) { for (let i = lots.length - 1; i >= 0; i--) if (lots[i].r === r && lots[i].c === c) lots.splice(i, 1);
  const x = cellX(c) + CELL / 2, z = cellZ(r) + CELL / 2, side = frontage(r, c, null, x, z), dn = [[0, -1], [1, 0], [0, 1], [-1, 0]][side];
  return addLot({ r, c, zone: grid[r][c], district: districtName(r, c), x, z, w, d, h, style, door: { x: x + dn[0] * (w / 2 + .6), z: z + dn[1] * (d / 2 + .6), nx: dn[0], nz: dn[1] }, kind: 'civic', type: fixed[0], name: fixed[1], fixed }); }
fixedLot(ASH.sbR + 1, ASH.c0, 52, 54, 34, 'white', ['hospital', 'West Mercy Hospital']);
fixedLot(ASH.r1, ASH.c1, 44, 28, 12, 'brick', ['college', 'Ash Courts School']);
for (let i = lots.length - 1; i >= 0; i--) if (lots[i].r === ASH.r1 && lots[i].c === ASH.c0) lots.splice(i, 1);
lots.forEach((L, i) => L.id = i); { let n = 0; for (const L of lots) if (L.type === 'projects') L.slabNo = ++n; }
export const ASH_SKATE = { x: cellX(ASH.c0) + CELL / 2, z: cellZ(ASH.r1) + CELL / 2 }; // DIY skate lot, south-west corner

// Assign uses: fixed civic, businesses, homes.
const isCiv = new Set(); const take = (L, type, name) => { L.kind = 'civic'; L.type = type; L.name = name; isCiv.add(L);
  if (type === 'hospital') { L.h = Math.max(L.h, 30); L.style = 'white'; } if (type === 'stadium') { L.style = 'stadium'; } if (type === 'courthouse') { L.style = 'stone'; L.h = Math.max(L.h, 18); }
  if (type === 'precinct' || type === 'shelter' || type === 'clinic' || type === 'range') L.h = Math.min(Math.max(L.h, 8), 16); };
for (const L of lots) if (L.fixed) take(L, ...L.fixed);
for (const [at, type, name] of FIXED) { if ([...isCiv].some(L => L.name === name)) continue; const [x, z] = atlasPt(at);
  if (type === 'stadium') { const [r, c] = toCell(x, z); take(fixedLot(r, c, 56, 50, 22, 'stadium', ['stadium', name]), 'stadium', name); lots.forEach((L, i) => L.id = i); continue; }
  let best = null, bd = 1e18; for (const L of lots) { if (isCiv.has(L) || L.type === 'projects') continue; const d = (L.x - x) ** 2 + (L.z - z) ** 2 - L.w * L.d * 6; if (d < bd) { bd = d; best = L; } }
  if (best) take(best, type, name); }
const nameUse = {}; const STORE = [], WARE = [];
// Morrow's commercial corridor: storefronts line the street under the El
const EL_SEGS = EL_LINES.flatMap(l => l.pts.slice(1).map((p, i) => [l.pts[i], p]));
const nearEl = (x, z, d) => EL_SEGS.some(([[ax, az], [bx, bz]]) => (ax === bx ? Math.abs(x - ax - 9) < d && z > Math.min(az, bz) - d && z < Math.max(az, bz) + d : Math.abs(z - az - 9) < d && x > Math.min(ax, bx) - d && x < Math.max(ax, bx) + d));
for (const L of lots) {
  if (L.kind === 'civic') continue; const R = rng(hash2(L.id, 99)); const opts = ZONE_BIZ[L.zone] || [];
  let p = { D: .55, C: .3, N: .3, Q: .35, S: .45, O: .3, M: .35, A: .25, R: .3, K: .3, Y: .7, E: .45, W: .08, T: .5, U: .06, X: .05, I: 0, H: 0 }[L.zone] ?? 0;
  if (L.zone === 'M' && nearEl(L.door.x, L.door.z, 22)) p = .8;
  if (L.type === 'projects') continue;
  if (L.style === 'ware' && L.zone !== 'R') { L.kind = 'work'; L.type = 'warehouse'; L.name = (L.zone === 'I' ? 'Iron Reach' : L.district) + ' Warehouse'; WARE.push(L); continue; }
  if (opts.length && R() < p) { L.kind = 'biz'; L.type = null; L.legacy = (() => { let t = opts[(R() * opts.length) | 0]; if (L.zone === 'C' && t === 'fastfood') t = 'cafe'; return t; })(); L.legacyName = BIZ[L.legacy].names[(R() * BIZ[L.legacy].names.length) | 0]; STORE.push(L); continue; }
  L.kind = 'res';
  L.type = { house: 'house', villa: 'mansion', ranch: 'ranch', barn: 'barn', rust: 'projects' }[L.style] || (L.zone === 'Q' || L.zone === 'C' || (L.zone === 'D' && L.h > 40) ? 'condo' : 'apartment');
  if (L.type === 'barn') { L.kind = 'work'; L.name = 'Barn'; }
}
// Storefronts get their trade by demand, not by a dice roll per lot (§ world design: a district's shops reflect who lives
// there). Each trade needs its own catchment: a café every couple of blocks, a grocery per neighbourhood, a gun store per
// district; downtown and the nightlife strips support the same trade closer together. A storefront whose neighbourhood
// already has every trade its zone supports becomes a small office (an insurance agent, a dentist, a tax preparer).
// Every place has its own name: independents carry their owner's or street's name, chains carry the branch's street.
const CATCH = { cafe: 150, bar: 150, club: 450, diner: 260, fastfood: 210, bodega: 140, grocery: 380, liquor: 340, dispensary: 450, clothing: 170, barber: 240, gym: 400, pawn: 520, gunstore: 950, gas: 560, dealer: 380, office: 0 };
const DENSE = { D: .62, C: .75, S: .7, Q: .8 };
const NOUN = { cafe: ['Coffee', 'Espresso', 'Café', 'Roasters', 'Coffee House'], bar: ['Tavern', 'Tap', 'Lounge', 'Pub', 'Bar'], club: ['Club', 'Room', 'Hall'], diner: ['Diner', 'Grill', 'Kitchen', 'Luncheonette'], fastfood: ['Burgers', 'Chicken', 'Tacos', 'Pizza', 'Wings'], bodega: ['Deli & Grocery', 'Mini Mart', 'Food Market', 'Corner Store'], grocery: ['Market', 'Foods', 'Grocers'], liquor: ['Liquors', 'Wine & Spirits', 'Package Store'], dispensary: ['Cannabis Co.', 'Dispensary', 'Green Room'], clothing: ['Outfitters', 'Boutique', 'Apparel', 'Thrift'], barber: ['Barbershop', 'Cuts', 'Salon', 'Hair Studio'], gym: ['Fitness', 'Boxing Club', 'Athletic Club', 'Strength'], pawn: ['Pawn & Loan', 'Pawnbrokers'], gunstore: ['Firearms', 'Arms & Ammo', 'Sporting Goods'], gas: ['Gas & Go', 'Fuel', 'Service Station'], dealer: ['Motors', 'Auto Sales', 'Autos'], office: ['Insurance', 'Dental', 'Tax & Notary', 'Law Office', 'Realty', 'Accounting', 'Family Practice', 'Travel'] };
const CHAIN_P = { cafe: .3, bar: .15, club: .2, diner: .2, fastfood: .6, bodega: .3, grocery: .55, liquor: .35, dispensary: .35, clothing: .3, barber: .15, gym: .4, pawn: .5, gunstore: .4, gas: .75, dealer: .5, office: .25 };
{ const placed = {}, B = 300, used = new Set(lots.filter(L => L.name).map(L => L.name)); const key = (x, z) => Math.floor(x / B) + ',' + Math.floor(z / B);
  const clear = (t, x, z, r) => { if (!r) return true; const g = placed[t]; if (!g) return true; const n = Math.ceil(r / B); const cx = Math.floor(x / B), cz = Math.floor(z / B);
    for (let i = cx - n; i <= cx + n; i++) for (let j = cz - n; j <= cz + n; j++) for (const q of g.get(i + ',' + j) || []) if ((q[0] - x) ** 2 + (q[1] - z) ** 2 < r * r) return false; return true; };
  const put = (t, x, z) => { const g = placed[t] ||= new Map(); const k = key(x, z); if (!g.has(k)) g.set(k, []); g.get(k).push([x, z]); };
  const unique = (L, t, R) => { const chains = (BIZ[t] || BIZ.office).names; const nouns = NOUN[t];
    if (R() < CHAIN_P[t]) { const base = chains[(R() * chains.length) | 0]; for (const tag of [streetName(L), L.district, streetName(L) + ' & ' + L.district]) { const n = `${base} – ${tag}`; if (!used.has(n)) { used.add(n); L.chain = base; return n; } } }
    const ln = () => LAST[(R() * LAST.length) | 0], fn = () => FIRST[(R() * FIRST.length) | 0], nn = () => nouns[(R() * nouns.length) | 0];
    for (let k = 0; k < 60; k++) { const n = k < 14 ? `${ln()}${R() < .5 ? "'s" : ''} ${nn()}` : k < 22 ? `${streetName(L)} ${nn()}` : k < 36 ? `${fn()}'s ${nn()}` : `${ln()} & ${ln()} ${nn()}`; if (!used.has(n)) { used.add(n); return n; } }
    const n = `${nouns[0]} No. ${L.id}`; used.add(n); return n; };
  STORE.sort((a, b) => (hash2(a.id, 7) >>> 0) - (hash2(b.id, 7) >>> 0));
  for (const L of STORE) { const R = rng(hash2(L.id, 4242)); const opts = [...new Set(ZONE_BIZ[L.zone] || [])].filter(t => !(L.zone === 'C' && t === 'fastfood'));
    for (let i = opts.length - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0; [opts[i], opts[j]] = [opts[j], opts[i]]; }
    const m = DENSE[L.zone] || 1; let t = opts.find(o => o !== 'office' && clear(o, L.door.x, L.door.z, CATCH[o] * m)) || 'office';
    L.type = t; put(t, L.door.x, L.door.z); L.name = unique(L, t, R); nameUse[t] = (nameUse[t] || 0) + 1; }
  const wn = {}; for (const L of WARE) { const base = L.name; wn[base] = (wn[base] || 0) + 1; L.name = `${base} ${wn[base]}`; } }
// the type a storefront had before demand placement (kept so a save made then can keep its owned business and jobs)
export const legacyBizType = id => lots[id] && lots[id].legacy;
// Housing ladder: monthly rent by district wealth and type (doc: today's prices).
for (const L of lots) if (L.kind === 'res') {
  const w = ZONES[L.zone].wealth; const base = { projects: 650, apartment: 900 + w * 2200, condo: 2600 + w * 4200, house: 1700 + w * 1600, mansion: 9000, ranch: 1400 }[L.type];
  L.rent = Math.round(base / 25) * 25; L.price = Math.round(L.rent * 190 / 1000) * 1000;
  L.name = { projects: 'Ash Courts Building ' + (L.slabNo || L.id % 18 + 1), apartment: (L.id * 7 % 90 + 10) * 10 + ' ' + streetName(L), condo: streetName(L) + ' Tower', house: (L.id * 13 % 900 + 100) + ' ' + streetName(L), mansion: 'Ridge House ' + L.id, ranch: 'Ranch ' + L.id }[L.type];
}
function streetName(L) { const S = ['Halsted', 'Morrow Ave', 'Lake St', 'Wacker', 'Ashland', 'Pulaski', 'Quay Blvd', 'Crown Ave', 'Sable Dr', 'Kedzie', 'Cicero', 'Arcadia Way', 'Lumen Rd', 'Bell Shore Dr', 'Ferry Row', 'Iron St', 'Damen', 'Fulton', 'Madison', 'Archer']; return S[(L.c * 3 + L.r) % S.length]; }
export const lotById = id => lots[id];
export function nearestLot(x, z, pred) { let b = null, bd = 1e18; for (const L of lots) { if (pred && !pred(L)) continue; const d = (L.door.x - x) ** 2 + (L.door.z - z) ** 2; if (d < bd) { bd = d; b = L; } } return b; }
export function openNow(L, hour) {
  const def = L.kind === 'biz' ? BIZ[L.type] : L.kind === 'civic' ? CIVIC[L.type] : null; if (!def) return true;
  const [a, b] = def.hours; const h = hour < a ? hour + 24 : hour; return h >= a && h < b;
}
export function hoursText(L) { const def = L.kind === 'biz' ? BIZ[L.type] : L.kind === 'civic' ? CIVIC[L.type] : null; if (!def) return ''; const [a, b] = def.hours; if (b - a >= 24) return 'Open 24 hours'; const f = h => { h %= 24; return (h % 12 || 12) + (h < 12 ? 'AM' : 'PM'); }; return 'Open ' + f(a) + '–' + f(b); }
