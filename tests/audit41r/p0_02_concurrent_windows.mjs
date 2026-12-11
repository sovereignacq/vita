// P0-02: two windows on the same life; window B commits between window A's conflict check and A's main write.
// Two independent page sessions = two instances of js/saves.js (each its own `session`), one shared fake storage.
// The interleaving is forced with the store's onSet hook: B's whole commit runs inside A's write of PREV, i.e. after A
// read the main save and passed the conflict check (saves.js writeMain lines 115-126) and before A writes MAIN (line 133).
// Whether a real browser can interleave like this is a separate question (see the report); this proves the protocol's gap.
import { reset, store, F, raw, revOf, moneyOf, holders, P, Sim, fresh, file, textOf, chk, verdict } from './harness.mjs';
P.genPopulation(2600);
const out = []; let bad = false;
reset();
const X = await fresh(), A = await fresh(), B = await fresh();
const s = Sim.newState(file({}));
s.money = 1000; const t1 = textOf(s); X.adopt({ key: 'none', raw: null, rev: 0 }); const r1 = X.writeMain(t1, chk); // rev 1 (an earlier page)
const main1 = raw(X.MAIN); out.push(`setup: rev ${revOf(main1)} $${moneyOf(main1)} written ok=${r1.ok}`);
A.adopt({ key: A.MAIN, raw: main1, rev: revOf(main1) }); B.adopt({ key: B.MAIN, raw: main1, rev: revOf(main1) }); // both windows loaded rev 1
out.push(`A base=${A.sessionInfo().base} sid=${A.sessionInfo().sid}; B base=${B.sessionInfo().base} sid=${B.sessionInfo().sid}`);
const tB = textOf(s, d => { d.S.money = 2222; }), tA = textOf(s, d => { d.S.money = 3333; });
let rB = null;
F.onSet = (k) => { if (k === A.PREV && rB === null) { F.onSet = null; rB = B.writeMain(tB, chk); out.push(`  [inside A's commit, after A's conflict check] B.writeMain -> ok=${rB.ok} rev=${rB.rev}; main now rev ${revOf(raw(A.MAIN))} $${moneyOf(raw(A.MAIN))}`); } };
const rA = A.writeMain(tA, chk); F.onSet = null;
out.push(`A.writeMain -> ok=${rA.ok} rev=${rA.rev} code=${rA.code}`);
const keys = [...store.keys()].filter(k => /^vita_(save|gen|archive|slot)/.test(k)).sort();
out.push('stored: ' + keys.map(k => `${k}=rev${revOf(raw(k))}/$${moneyOf(raw(k))}`).join(' '));
const hB = holders(2222); out.push(`records holding B's $2222: ${hB.length ? hB.join(',') : 'NONE'}`);
out.push(`A stale=${JSON.stringify(A.sessionInfo().stale)}  B stale=${JSON.stringify(B.sessionInfo().stale)}`);
if (rA.ok && rB && rB.ok && !hB.length) { bad = true; out.push('=> both commits reported success; B\'s committed progress survives in no stored key.'); }
// what B learns afterwards: its next save, and a storage event
const nB = B.writeMain(textOf(s, d => { d.S.money = 2223; }), chk);
out.push(`B's next save -> ok=${nB.ok} code=${nB.code} (B keeps $2222+ only in memory; the stale panel offers export)`);
verdict('P0-02', bad, out);
