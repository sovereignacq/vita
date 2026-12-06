// VITA prototype — procedural textures (no external images; everything is drawn).
import * as THREE from 'three';

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return (s % 1e9) / 1e9; };
}
export function hash2(x, y) { let h = (x * 374761393 + y * 668265263) >>> 0; h = (h ^ (h >> 13)) * 1274126177 >>> 0; return (h ^ (h >> 16)) >>> 0; }

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function toTex(c, repeat = 1) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8; t.repeat.set(repeat, repeat); return t;
}
function noise(g, w, h, amt, n = 4000, seed = 7) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) { const v = (r() - .5) * amt; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
}

export function asphalt() {
  const [c, g] = canvas(256, 256); g.fillStyle = '#3a3b3e'; g.fillRect(0, 0, 256, 256); noise(g, 256, 256, .18, 9000, 3);
  g.strokeStyle = 'rgba(20,20,20,.5)'; g.lineWidth = 1; const r = rng(9);
  for (let i = 0; i < 6; i++) { g.beginPath(); let x = r() * 256, y = r() * 256; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - .5) * 40; y += (r() - .5) * 40; g.lineTo(x, y); } g.stroke(); }
  return toTex(c);
}
export function sidewalk() {
  const [c, g] = canvas(256, 256); g.fillStyle = '#a9a7a2'; g.fillRect(0, 0, 256, 256); noise(g, 256, 256, .12, 5000, 5);
  g.strokeStyle = 'rgba(60,60,60,.45)'; g.lineWidth = 2; for (let i = 0; i <= 256; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
  return toTex(c);
}
export function grass(snow = .55) { // winter ground: snow cover with grass and dirt showing through
  const [c, g] = canvas(256, 256); g.fillStyle = '#d9dfe4'; g.fillRect(0, 0, 256, 256); const r = rng(4);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${70 + r() * 30 | 0},${82 + r() * 30 | 0},${52 + r() * 20 | 0},${(1 - snow) * (.25 + r() * .35)})`; g.beginPath(); g.ellipse(r() * 256, r() * 256, 2 + r() * 9, 1 + r() * 5, r() * 3, 0, 7); g.fill(); }
  noise(g, 256, 256, .1, 9000, 11); return toTex(c);
}
export function sand() { const [c, g] = canvas(128, 128); g.fillStyle = '#d9c9a3'; g.fillRect(0, 0, 128, 128); noise(g, 128, 128, .15, 4000, 2); return toTex(c); }
export function dirt() { const [c, g] = canvas(128, 128); g.fillStyle = '#8b7556'; g.fillRect(0, 0, 128, 128); noise(g, 128, 128, .2, 5000, 8); return toTex(c); }

// Interior floors
export function floorTex(kind) {
  const [c, g] = canvas(256, 256);
  if (kind === 'wood' || kind === 'walnut') {
    const base = kind === 'wood' ? [150, 102, 62] : [92, 60, 38]; const r = rng(21);
    for (let y = 0; y < 256; y += 32) { let x = -r() * 120; while (x < 256) { const l = 90 + r() * 110, k = .85 + r() * .3; g.fillStyle = `rgb(${base[0] * k | 0},${base[1] * k | 0},${base[2] * k | 0})`; g.fillRect(x, y, l, 31); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + l - 1, y, 1, 31); x += l; } g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, y + 31, 256, 1); }
    noise(g, 256, 256, .08, 3000, 3);
  } else if (kind === 'checker') {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#1c1c1e' : '#ecebe5'; g.fillRect(x * 32, y * 32, 32, 32); }
  } else if (kind === 'tile' || kind === 'redtile') {
    g.fillStyle = kind === 'tile' ? '#d9d8d2' : '#a8322a'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = kind === 'tile' ? '#9c9b96' : '#5d1712'; g.lineWidth = 2; for (let i = 0; i <= 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
    noise(g, 256, 256, .08, 2000, 6);
  } else if (kind === 'lino') {
    g.fillStyle = '#b8b39a'; g.fillRect(0, 0, 256, 256); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#a59f84' : '#c4bfa6'; g.fillRect(x * 64, y * 64, 64, 64); }
    noise(g, 256, 256, .18, 6000, 9); g.fillStyle = 'rgba(80,60,30,.18)'; g.beginPath(); g.ellipse(90, 150, 60, 35, .3, 0, 7); g.fill();
  } else if (kind === 'rubber') { g.fillStyle = '#26282b'; g.fillRect(0, 0, 256, 256); noise(g, 256, 256, .2, 9000, 12); g.strokeStyle = '#141516'; g.lineWidth = 3; for (let i = 0; i <= 256; i += 128) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); } }
  else if (kind === 'concrete') { g.fillStyle = '#9d9a95'; g.fillRect(0, 0, 256, 256); noise(g, 256, 256, .1, 8000, 14); g.strokeStyle = 'rgba(50,50,50,.25)'; g.beginPath(); g.moveTo(0, 128); g.lineTo(256, 128); g.moveTo(128, 0); g.lineTo(128, 256); g.stroke(); }
  else if (kind === 'carpet') { g.fillStyle = '#3e2f4a'; g.fillRect(0, 0, 256, 256); noise(g, 256, 256, .15, 12000, 15); }
  else { g.fillStyle = '#777'; g.fillRect(0, 0, 256, 256); }
  return toTex(c);
}
export function wallTex(color, kind = 'paint') {
  const [c, g] = canvas(256, 256); g.fillStyle = color; g.fillRect(0, 0, 256, 256);
  if (kind === 'brick') { g.strokeStyle = 'rgba(30,20,15,.45)'; g.lineWidth = 2; for (let y = 0, row = 0; y < 256; y += 16, row++) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); for (let x = (row % 2) * 24; x < 256; x += 48) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 16); g.stroke(); } } noise(g, 256, 256, .2, 5000, 17); }
  else if (kind === 'subway') { g.strokeStyle = 'rgba(0,0,0,.18)'; for (let y = 0, row = 0; y < 256; y += 12, row++) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); for (let x = (row % 2) * 16; x < 256; x += 32) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 12); g.stroke(); } } }
  else if (kind === 'panel') { g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 3; for (let x = 0; x < 256; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); } noise(g, 256, 256, .06, 2000, 18); }
  else noise(g, 256, 256, .05, 2500, 19);
  return toTex(c);
}

// Signage: text on a board; neon glows via emissive.
export function signTex(text, opts = {}) {
  const { bg = '#111', fg = '#f4c542', font = '700 44px "Archivo Narrow", Arial', w = 512, h = 96, border } = opts;
  const [c, g] = canvas(w, h); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  if (border) { g.strokeStyle = border; g.lineWidth = 6; g.strokeRect(5, 5, w - 10, h - 10); }
  g.font = font; g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = parseInt(font.match(/(\d+)px/)[1]); while (g.measureText(text).width > w - 30 && size > 12) { size -= 2; g.font = font.replace(/\d+px/, size + 'px'); }
  g.shadowColor = fg; g.shadowBlur = opts.glow ? 14 : 0; g.fillText(text, w / 2, h / 2 + 2);
  const t = toTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
export function artTex(seed) {
  const [c, g] = canvas(128, 160); const r = rng(seed); const pals = [['#e9e3d3', '#c2452d', '#1d3557', '#f1c453'], ['#f2efe9', '#2a9d8f', '#264653', '#e76f51'], ['#111', '#d4af37', '#888', '#f5f5f5'], ['#f6f1e7', '#6b705c', '#cb997e', '#3f4238']];
  const p = pals[seed % pals.length]; g.fillStyle = p[0]; g.fillRect(0, 0, 128, 160);
  for (let i = 0; i < 5; i++) { g.fillStyle = p[1 + (i % 3)]; if (r() < .5) { g.beginPath(); g.arc(r() * 128, r() * 160, 10 + r() * 40, 0, 7); g.fill(); } else g.fillRect(r() * 100, r() * 130, 20 + r() * 60, 10 + r() * 50); }
  return toTex(c);
}
export function shelfTex(seed) {
  const [c, g] = canvas(128, 128); const r = rng(seed); g.fillStyle = '#ddd'; g.fillRect(0, 0, 128, 128);
  const cols = ['#d62828', '#f77f00', '#fcbf49', '#2a9d8f', '#457b9d', '#e63946', '#8ab17d', '#6d597a', '#fff'];
  for (let y = 0; y < 128; y += 32) { let x = 2; while (x < 126) { const w = 6 + r() * 12; g.fillStyle = cols[(r() * cols.length) | 0]; g.fillRect(x, y + 6 + r() * 4, w - 2, 24 - r() * 6); x += w; } g.fillStyle = '#777'; g.fillRect(0, y + 29, 128, 3); }
  return toTex(c);
}
export function screenTex(kind) {
  const [c, g] = canvas(128, 80); const grd = g.createLinearGradient(0, 0, 128, 80);
  if (kind === 'menu') { g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, 128, 80); g.fillStyle = '#f4c542'; g.font = 'bold 11px Arial'; ['BOLT STACK  8.49', 'DOUBLE BOLT 10.99', 'FRIES 3.29', 'SHAKE 4.49', 'COMBO +3.00'].forEach((s, i) => g.fillText(s, 6, 14 + i * 14)); }
  else { grd.addColorStop(0, '#355c7d'); grd.addColorStop(.5, '#6c5b7b'); grd.addColorStop(1, '#f67280'); g.fillStyle = grd; g.fillRect(0, 0, 128, 80); }
  const t = toTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

// ---------- photo surfaces (CC0, Poly Haven) ----------
// assets/surfaces.js holds 512px WebP diffuse / GL normal / roughness per material, plus its real-world tile size
// (mm) and mean linear colour, so tinting can keep the photo's detail while matching each building's paint.
let surf = null;
export function loadSurfaces() {
  if (surf) return surf;
  surf = import('../assets/surfaces.js').then(async m => {
    const out = {}; const img = async b64 => createImageBitmap(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'image/webp' }), { imageOrientation: 'flipY' });
    await Promise.all(Object.entries(m.default).map(async ([k, v]) => {
      const mk = async (b64, srgb) => { const t = new THREE.Texture(await img(b64)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; };
      out[k] = { d: await mk(v.d, true), n: await mk(v.n, false), r: await mk(v.r, false), size: v.mm / 1000, avg: new THREE.Color(...v.avg) };
    }));
    return out;
  });
  return surf;
}
