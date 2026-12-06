// Gangs (design doc §28): a relationship web with colors, not a spawn type.
// Every member is an ordinary citizen with a home, a job or not, traits and a life. What makes a set a set is
// ground (block-level turf that shows on the map as a wash of its color) and colors (members wear them on the
// street). There is no roster screen: you read the city the way people in it do — the blocks, the clothes.
import * as M from './map.js';
import * as AT from './atlas.js';
import { citizens } from './people.js';

// street sets in and around Ash Courts, Morrow and Southworks; a motorcycle club on the Mesquite and Bell Basin roads
export const GANGS = [
  { id: 'courts', kind: 'set', color: '#7b2cbf', home: 'Ash Courts', cells: 999, seedAt: null, size: 22 },
  { id: 'morrow', kind: 'set', color: '#2b8a3e', home: 'Morrow', cells: 38, seedAt: [600, 700], size: 18 },
  { id: 'works', kind: 'set', color: '#e8590c', home: 'Southworks', cells: 40, seedAt: null, size: 18 },
  { id: 'mc', kind: 'mc', color: '#c2255c', home: 'Mesquite', cells: 46, seedAt: null, chapter2: 'Bell Basin', size: 24 },
];
const byId = Object.fromEntries(GANGS.map(g => [g.id, g]));
export const gang = id => byId[id] || null;
let turf = null; // Int8Array over the grid: gang index + 1, 0 = nobody's

const R = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(4242);
function grow(gi, seedR, seedC, district, n) {
  const q = [[seedR, seedC]], seen = new Set(); let got = 0;
  while (q.length && got < n) { const k = (R() * Math.min(q.length, 4)) | 0; const [r, c] = q.splice(k, 1)[0]; const key = r * M.N + c; if (seen.has(key)) continue; seen.add(key);
    if (r < 0 || c < 0 || r >= M.N || c >= M.N) continue; if (M.isWaterZ(M.grid[r][c]) || M.districtName(r, c) !== district || turf[key]) continue;
    turf[key] = gi + 1; got++; for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) q.push([r + dr, c + dc]); }
}
// the district's own land cell nearest its label (or a chosen point): a label can sit over a neighbour's blocks
function seedCell(district, at) { const p = M.atlasPt(at || AT.DISTRICTS[district][1]); const [r0, c0] = M.toCell(p[0], p[1]); let best = [r0, c0], bd = Infinity;
  for (let r = 0; r < M.N; r++) for (let c = 0; c < M.N; c++) { if (M.districtName(r, c) !== district || M.isWaterZ(M.grid[r][c])) continue; const d = (r - r0) ** 2 + (c - c0) ** 2; if (d < bd) { bd = d; best = [r, c]; } }
  return best; }

export function init() {
  turf = new Int8Array(M.N * M.N);
  GANGS.forEach((g, gi) => { const [r, c] = seedCell(g.home, g.seedAt); grow(gi, r, c, g.home, g.cells); if (g.chapter2) { const [r2, c2] = seedCell(g.chapter2); grow(gi, r2, c2, g.chapter2, g.cells); } });
  // membership: a share of the young people who grew up on the ground (the MC skews older), wearing the color
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const near = (a, b) => { const x = hex(a), y = hex(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 95; };
  const shade = (h, f) => '#' + hex(h).map(v => Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, '0')).join('');
  const NEUTRAL = ['#3a3a3a', '#22223b', '#7f5539', '#264653', '#f1faee', '#606c38'];
  const fits = (g, c) => g.kind === 'mc' ? c.age >= 24 && c.age <= 62 : c.age >= 16 && c.age <= 38;
  const join = (g, c, h) => { c.gang = g.id; if ((c.role === 'unemployed' || c.role === 'worker' && h * 7 % 1 < .3) && c.role !== 'owner') { c.role = 'hustler'; c.work = -1; c.job = 'between jobs'; }
    c.look = { ...c.look, top: shade(g.color, .8 + (h * 37 % 1) * .35), coat: false }; if (g.kind === 'mc') c.look.pants = '#1b1b1d'; };
  const count = {}; for (const c of citizens) { delete c.gang; const L = M.lots[c.home]; if (!L) continue; const g = GANGS[turf[L.r * M.N + L.c] - 1];
    const h = (c.id * 2654435761 >>> 0) % 1000 / 1000; const male = !c.look.fem;
    if (g && fits(g, c) && h < (male ? .2 : .07) + (g.kind === 'mc' ? .02 : 0)) { join(g, c, h); count[g.id] = (count[g.id] || 0) + 1; } }
  // a set is more than the two or three people who happen to sleep on its blocks: the rest of its people live there too
  const Rm = (s => () => (s = (s * 48271) % 2147483647) / 2147483647)(777);
  GANGS.forEach((g, gi) => { const homes = M.lots.filter(L => L.kind === 'res' && turf[L.r * M.N + L.c] === gi + 1); if (!homes.length) return;
    const pool = citizens.filter(c => !c.gang && fits(g, c) && c.status === 'single' && !['owner', 'student', 'unhoused', 'retired'].includes(c.role) && (g.kind === 'mc' || c.age <= 30) && (c.look.fem ? Rm() < .25 : true));
    for (let n = count[g.id] || 0; n < g.size && pool.length; n++) { const c = pool.splice((Rm() * pool.length) | 0, 1)[0]; c.home = homes[(Rm() * homes.length) | 0].id; join(g, c, (c.id * 2654435761 >>> 0) % 1000 / 1000); } });
  for (const c of citizens) if (!c.gang && GANGS.some(gg => near(c.look.top, gg.color))) c.look = { ...c.look, top: NEUTRAL[c.id % NEUTRAL.length] }; // nobody else wears the colors
}
export const turfAt = (x, z) => { if (!turf) return null; const [r, c] = M.toCell(x, z); if (r < 0 || c < 0 || r >= M.N || c >= M.N) return null; return GANGS[turf[r * M.N + c] - 1] || null; };
export const turfCell = (r, c) => turf ? GANGS[turf[r * M.N + c] - 1] || null : null;

// map wash: each set's blocks in its color, edges drawn a little stronger. No names — the map shows ground, not rosters.
export function paintTurf(g, k, box) { if (!turf) return; const C = M.CELL, H = M.HALF;
  let r0 = 0, r1 = M.N - 1, c0 = 0, c1 = M.N - 1; if (box) { c0 = Math.max(0, Math.floor((box[0] + H) / C)); c1 = Math.min(M.N - 1, Math.floor((box[2] + H) / C)); r0 = Math.max(0, Math.floor((box[1] + H) / C)); r1 = Math.min(M.N - 1, Math.floor((box[3] + H) / C)); }
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const t = turf[r * M.N + c]; if (!t) continue; const col = GANGS[t - 1].color; g.fillStyle = col + '4d'; g.fillRect(c * C * k, r * C * k, C * k, C * k);
    g.fillStyle = col + 'cc'; const e = Math.max(1, C * k * .07); const same = (rr, cc) => rr >= 0 && cc >= 0 && rr < M.N && cc < M.N && turf[rr * M.N + cc] === t;
    if (!same(r - 1, c)) g.fillRect(c * C * k, r * C * k, C * k, e); if (!same(r + 1, c)) g.fillRect(c * C * k, (r + 1) * C * k - e, C * k, e); if (!same(r, c - 1)) g.fillRect(c * C * k, r * C * k, e, C * k); if (!same(r, c + 1)) g.fillRect((c + 1) * C * k - e, r * C * k, e, C * k); } }
