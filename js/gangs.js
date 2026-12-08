// Gangs (design doc §28): a relationship web with colors, not a spawn type.
// Every member is an ordinary citizen with a home, a job or not, traits and a life. What makes a set a set is
// ground (block-level turf that shows on the map as a wash of its color) and colors (members wear them on the
// street). There is no roster screen: you read the city the way people in it do — the blocks, the clothes.
import * as M from './map.js';
import * as AT from './atlas.js';
import { citizens } from './people.js';
import * as CO from './coherence.js';

// street sets in and around Ash Courts, Morrow and Southworks; a motorcycle club on the Mesquite and Bell Basin roads
export const GANGS = [
  { id: 'courts', kind: 'set', color: '#7b2cbf', home: 'Ash Courts', cells: 999, seedAt: null, size: 22 },
  { id: 'morrow', kind: 'set', color: '#2b8a3e', home: 'Morrow', cells: 38, seedAt: [600, 700], size: 18 },
  { id: 'works', kind: 'set', color: '#e8590c', home: 'Southworks', cells: 40, seedAt: null, size: 18 },
  { id: 'mc', kind: 'mc', color: '#c2255c', home: 'Mesquite', cells: 46, seedAt: null, chapter2: 'Bell Basin', size: 24 },
];
const byId = Object.fromEntries(GANGS.map(g => [g.id, g]));
export const gang = id => byId[id] || null;
let turf = null; export let lastCoherence = null; // statistics of the last coherence pass (tests, boot report) // Int8Array over the grid: gang index + 1, 0 = nobody's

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
  // the coherence rules (coherence.js) are asked before anything is written: a precinct officer is never drafted into a
  // set; a nurse or an analyst joins only with the history for it; the rest become what their life says (former member, ties)
  const restoreLook = c => { if (GANGS.some(gg => near(c.look.top, gg.color))) c.look = { ...c.look, top: NEUTRAL[c.id % NEUTRAL.length] }; };
  const note = (c, e, g) => { if (e.ties) { c.ties = e.ties; c.arch = e.arch; } else if (e.former) { c.formerGang = g.id; c.arch = c.arch || 'former member'; } else if (e.arch) c.arch = e.arch; };
  const join = (g, c, h, keepJob) => { c.gang = g.id; if (!keepJob && (c.role === 'unemployed' || c.role === 'worker' && h * 7 % 1 < .3) && c.role !== 'owner') { c.role = 'hustler'; c.work = -1; c.job = 'between jobs'; }
    c.look = { ...c.look, top: shade(g.color, .8 + (h * 37 % 1) * .35), coat: false }; if (g.kind === 'mc') c.look.pants = '#1b1b1d'; };
  const count = {}, refused = new Set(), openBy = {}; for (const c of citizens) { delete c.gang; delete c.formerGang; delete c.ties; delete c.arch; const L = M.lots[c.home]; if (!L) continue; const g = GANGS[turf[L.r * M.N + L.c] - 1];
    const h = (c.id * 2654435761 >>> 0) % 1000 / 1000; const male = !c.look.fem;
    if (g && fits(g, c) && h < (male ? .2 : .07) + (g.kind === 'mc' ? .02 : 0)) { const e = CO.mayJoin(c, g); note(c, e, g); count[g.id] = (count[g.id] || 0) + 1; if (e.join) join(g, c, h); else { refused.add(c); openBy[g.id] = (openBy[g.id] || 0) + 1; } } }
  // a set is more than the two or three people who happen to sleep on its blocks: the rest of its people live there too
  const Rm = (s => () => (s = (s * 48271) % 2147483647) / 2147483647)(777);
  GANGS.forEach((g, gi) => { const homes = M.lots.filter(L => L.kind === 'res' && turf[L.r * M.N + L.c] === gi + 1); if (!homes.length) return;
    const pool = citizens.filter(c => !c.gang && !refused.has(c) && fits(g, c) && c.status === 'single' && !['owner', 'student', 'unhoused', 'retired'].includes(c.role) && (g.kind === 'mc' || c.age <= 30) && (c.look.fem ? Rm() < .25 : true));
    // the same draws as always, so everyone who was a member before stays one: a pick the coherence rules refuse keeps its
    // slot in the sequence (and is never moved), and the places left open are filled afterwards from a separate stream
    let open = 0; for (let n = count[g.id] || 0; n < g.size && pool.length; n++) { const c = pool.splice((Rm() * pool.length) | 0, 1)[0]; const hm = homes[(Rm() * homes.length) | 0].id;
      if (c.ties || !CO.mayJoin(c, g).join || CO.professional(c)) { open++; refused.add(c); continue; } c.home = hm; join(g, c, (c.id * 2654435761 >>> 0) % 1000 / 1000); }
    openBy[g.id] = (openBy[g.id] || 0) + open; });
  // the places refused people would have held are filled last, after every set's own draws, from a separate stream
  GANGS.forEach((g, gi) => { const homes = M.lots.filter(L => L.kind === 'res' && turf[L.r * M.N + L.c] === gi + 1); if (!homes.length) return;
    let open = openBy[g.id] || 0;
    const Rx = (s => () => (s = (s * 48271) % 2147483647) / 2147483647)(9001 + gi);
    const rest = citizens.filter(c => !c.gang && !refused.has(c) && !c.ties && fits(g, c) && c.status === 'single' && !['owner', 'student', 'unhoused', 'retired'].includes(c.role) && (g.kind === 'mc' || c.age <= 30) && CO.mayJoin(c, g).join && !CO.professional(c));
    for (; open > 0 && rest.length; open--) { const c = rest.splice((Rx() * rest.length) | 0, 1)[0]; c.home = homes[(Rx() * homes.length) | 0].id; join(g, c, (c.id * 2654435761 >>> 0) % 1000 / 1000); } });
  for (const c of citizens) if (!c.gang && GANGS.some(gg => near(c.look.top, gg.color))) c.look = { ...c.look, top: NEUTRAL[c.id % NEUTRAL.length] }; // nobody else wears the colors
  // the last generation pass: every file is checked against the coherence rules and any remaining conflict corrected
  lastCoherence = CO.finalize(citizens, { restoreLook }); lastCoherence.restoreLook = restoreLook; joinFn = join; restoreFn = restoreLook;
}
// Affiliations are part of the save (Phase 4, VITA-BUG-0082): who belongs to which set, who left one, who has ties. A load puts
// back exactly what the save had, so a change to the generation rules never reshuffles membership under an existing life.
let joinFn = null, restoreFn = null;
export function affiliations() { const out = []; for (const c of citizens) if (c.gang || c.formerGang || c.ties || c.arch) out.push([c.id, c.gang || 0, c.formerGang || 0, c.ties || 0, c.arch || 0, c.gang ? c.home : -1]); return out; }
export function restoreAffiliations(list) { if (!Array.isArray(list) || !joinFn) return { changed: 0 }; const want = new Map(list.map(a => [a[0], a])); let changed = 0;
  for (const c of citizens) { const a = want.get(c.id); const g = a && a[1] ? a[1] : null;
    if ((c.gang || null) !== g) { changed++; if (g) { const G = GANGS.find(x => x.id === g); if (G) joinFn(G, c, (c.id * 2654435761 >>> 0) % 1000 / 1000, true); else delete c.gang; } else { delete c.gang; restoreFn(c); } }
    if (a) { if (a[1] && a[5] >= 0 && M.lots[a[5]]) c.home = a[5]; if (a[2]) c.formerGang = a[2]; else delete c.formerGang; if (a[3]) c.ties = a[3]; else delete c.ties; if (a[4]) c.arch = a[4]; else delete c.arch; } else { delete c.formerGang; delete c.ties; delete c.arch; } }
  return { changed }; }
export const turfAt = (x, z) => { if (!turf) return null; const [r, c] = M.toCell(x, z); if (r < 0 || c < 0 || r >= M.N || c >= M.N) return null; return GANGS[turf[r * M.N + c] - 1] || null; };
export const turfCell = (r, c) => turf ? GANGS[turf[r * M.N + c] - 1] || null : null;

// map wash: each set's blocks in its color, edges drawn a little stronger. No names — the map shows ground, not rosters.
export function paintTurf(g, k, box) { if (!turf) return; const C = M.CELL, H = M.HALF;
  let r0 = 0, r1 = M.N - 1, c0 = 0, c1 = M.N - 1; if (box) { c0 = Math.max(0, Math.floor((box[0] + H) / C)); c1 = Math.min(M.N - 1, Math.floor((box[2] + H) / C)); r0 = Math.max(0, Math.floor((box[1] + H) / C)); r1 = Math.min(M.N - 1, Math.floor((box[3] + H) / C)); }
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const t = turf[r * M.N + c]; if (!t) continue; const col = GANGS[t - 1].color; g.fillStyle = col + '4d'; g.fillRect(c * C * k, r * C * k, C * k, C * k);
    g.fillStyle = col + 'cc'; const e = Math.max(1, C * k * .07); const same = (rr, cc) => rr >= 0 && cc >= 0 && rr < M.N && cc < M.N && turf[rr * M.N + cc] === t;
    if (!same(r - 1, c)) g.fillRect(c * C * k, r * C * k, C * k, e); if (!same(r + 1, c)) g.fillRect(c * C * k, (r + 1) * C * k - e, C * k, e); if (!same(r, c - 1)) g.fillRect(c * C * k, r * C * k, e, C * k); if (!same(r, c + 1)) g.fillRect((c + 1) * C * k - e, r * C * k, e, C * k); } }
