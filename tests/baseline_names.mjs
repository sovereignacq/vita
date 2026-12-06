// Population quality report: name repetition, name/sex consistency, look variety (run: node tests/baseline_names.mjs)
globalThis.localStorage = { getItem() { return null; }, setItem() {} };
const P = await import('../js/people.js');
const N = await import('../js/names.js').catch(() => null);
P.genPopulation(1400); const C = P.citizens;
const full = new Map(); for (const c of C) full.set(c.name, (full.get(c.name) || 0) + 1);
const dupNames = [...full.values()].filter(n => n > 1).reduce((a, b) => a + b, 0);
// sex of a first name: from the names module when present, else the old hand list
const OLD_FEM = new Set(['Dana', 'Keisha', 'Priya', 'Sofia', 'Erin', 'Mei', 'Rosa', 'Aaliyah', 'Grace', 'Tasha', 'Lena', 'Zoe', 'Nina', 'Hannah', 'Ivy', 'Camila', 'Imani', 'Yara', 'Bri', 'June', 'Ana', 'Jada', 'Kim', 'Lucia', 'Monique', 'Wren', 'Tess', 'Nadia', 'Ebony', 'Ruth']);
const OLD_UNI = new Set(['Sam', 'Devon', 'Kim', 'June']);
const sexOf = f => N ? N.firstNameSex(f) : OLD_UNI.has(f) ? 'u' : OLD_FEM.has(f) ? 'f' : 'm';
let mismatch = 0; for (const c of C) { const s = sexOf(c.name.split(' ')[0]); if (s === 'u') continue; if ((s === 'f') !== !!c.look.fem) mismatch++; }
const lk = new Map(); for (const c of C) { const k = [c.look.skin, c.look.hair, c.look.hairStyle, c.look.fem].join(); lk.set(k, (lk.get(k) || 0) + 1); }
console.log(JSON.stringify({ citizens: C.length, distinctNames: full.size, peopleSharingAFullName: dupNames, maxSameName: Math.max(...full.values()), nameSexMismatch: mismatch, distinctSkinHairStyleSex: lk.size, skinTones: new Set(C.map(c => c.look.skin)).size }));
process.exit(0);
