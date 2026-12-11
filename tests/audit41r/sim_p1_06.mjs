// P1-06 (Phase 4.1R audit): citizens lack one authoritative location. Headless real people.js Walkers (three.js scene, no
// renderer): (a) does the street spawn fallback put a JAILED citizen (empire.js arrest: c.jailed = true) on the sidewalk, or
// someone whose own schedule says they are at work? (b) does removing a walker keep where they were going?
// The interior half (game.js populateInterior never sets cit.body) needs the browser; see the report (source-confirmed).
// Run: node tests/audit41r/sim_p1_06.mjs — REPRODUCED / NOT REPRODUCED, exit 1 if reproduced.
import { boot, verdict } from './sim_common.mjs';
const THREE = await import('../../node_modules/three/build/three.module.js');
const { P, M, C } = await boot({ seed: 606 });
// 1% of the city is in jail (crew members picked up by police; empire.js:154)
const jailed = new Set(); for (let i = 0; i < C.length; i += 100) { C[i].jailed = true; jailed.add(i); }
const W = new P.Walkers(new THREE.Scene()); const day = 10; let spawns = 0, jailWalkers = 0, atWork = 0, home = 0; const ex = [];
const res = M.lots.filter(L => L.kind === 'res' && L.door);
for (const hour of [3, 11]) for (let k = 0; k < 600; k++) { const L = res[(k * 37) % res.length]; const n0 = W.list.length;
  W.spawnNear(L.door.x, L.door.z, hour, day, false, { any: true, min: 12, max: 195, gap: 0 });
  if (W.list.length > n0) { spawns++; const w = W.list[W.list.length - 1]; const st = P.citizenState(w.cit, hour, day);
    if (w.cit.jailed) { jailWalkers++; if (ex.length < 3) ex.push({ id: w.cit.id, hour, state: st }); } else if (st === 'work') atWork++; else if (st === 'home') home++;
    W.remove(W.list.length - 1); } }
// (b) a walker heading for a door; remove (walked out of the 220 m bubble or despawned) and look at what the citizen keeps
const L2 = res[5]; W.spawnNear(L2.door.x, L2.door.z, 15, day, false, { any: true, min: 12, max: 195, gap: 0 }); const w = W.list[W.list.length - 1];
const hadDest = !!(w && w.dest); const cit = w && w.cit; W.remove(W.list.length - 1);
const kept = cit ? Object.keys(cit).filter(k => /dest|journey|pos|where|errand|loc/i.test(k)) : [];
console.log(JSON.stringify({ spawns, jailWalkers, scheduledAtWorkButWalking: atWork, scheduledHomeButWalking: home, examples: ex, removedWalkerHadDest: hadDest, citizenFieldsKeepingWhereabouts: kept, bodyAfterRemove: cit ? cit.body : undefined }));
verdict(jailWalkers > 0 || (hadDest && kept.length === 0), `${jailWalkers} of ${spawns} street spawns were jailed citizens (fallback k>30 accepts citizenState 'jail'); ${atWork} were scheduled at work and ${home} at home; a removed walker had a destination=${hadDest} and the citizen keeps whereabouts fields: [${kept.join(',')}]`);
