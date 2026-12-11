// P2-04 (Phase 4.1R audit): the player's partner dies; are they still the partner, still married, still paying in?
// Real sim.js newState (character creation household), life.js die, sim.js dayTick. Run: node tests/audit41r/sim_p2_04.mjs
import { boot, file, verdict } from './sim_common.mjs';
const { Sim, LF, C } = await boot({ seed: 404 });
const S = Sim.newState(file({ age: 34, household: 'partner', hh: { pstatus: 'married', psex: 'any', kids: '0' } })); Sim.setState(S);
const p = C[S.partner]; if (!p) { console.log('fixture: no partner placed'); process.exit(2); }
const forcedWork = p.work < 0; if (forcedWork) p.work = 1; // a partner with a job (the contribution needs p.work >= 0)
S.t = 5 * 1440 + 20 * 60; LF.update(0); LF.die(p, 'blood loss');
S.t = 6 * 1440; const n0 = S.ledger.length; Sim.dayTick(); const contrib = S.ledger.slice(0, S.ledger.length - n0).filter(e => /contribution/.test(e.what));
const r = { forcedWork, partnerAlive: p.alive, partnerStatus: p.status, partnerPointsToPlayer: p.partner === Sim.PLAYER, SPartner: S.partner, kinRel: (S.kin || []).find(k => k.id === p.id)?.rel, contributionNextDay: contrib.map(e => e.amt) };
console.log(JSON.stringify(r));
verdict(contrib.length > 0 || (S.partner === p.id && p.status === 'married'), `dead partner: alive=${r.partnerAlive}, status "${r.partnerStatus}", S.partner still ${r.SPartner}, kin rel "${r.kinRel}", next-day contribution ${JSON.stringify(r.contributionNextDay)}`);
