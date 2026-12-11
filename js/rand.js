// VITA — deterministic random helpers with no rendering dependency (Phase 4.1R step R0, DEC-010).
// Moved unchanged out of js/tex.js so simulation modules need not import three.js to get a seeded generator.
// R6 (DEC-008) adds named per-system streams on top of these; gameplay still calls Math.random in many places (VITA-BUG-0151).
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return (s % 1e9) / 1e9; };
}
export function hash2(x, y) { let h = (x * 374761393 + y * 668265263) >>> 0; h = (h ^ (h >> 13)) * 1274126177 >>> 0; return (h ^ (h >> 16)) >>> 0; }
