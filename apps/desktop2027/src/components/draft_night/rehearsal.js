// Rehearsals: short scripted drafts on a practice copy of the last draft, to see how Draft Night behaves before the real night. Nothing here is a league
// result and nothing is sent anywhere. Each script starts partway through the practice draft, then plays its own steps.
import { slotName } from '../../live_rooms/draft_engine.js';

export const SCENARIOS = Object.freeze([
  ['owner', 'Owner selections', 'Three picks made by owners, one after another.'],
  ['commissioner', 'Commissioner selections', 'The same, entered by the commissioner.'],
  ['traded', 'Traded pick', 'A pick changes hands while it’s on the clock, then its new holder uses it.'],
  ['fast', 'Fast picks', 'Eight picks in twelve seconds. The show falls behind on purpose, then catches up.'],
  ['round6', 'Round 6 eligibility', 'Round 6 takes a kicker, then MFL shows a running back. The pick is held for review, not shown as official.'],
  ['duplicate', 'Duplicate submissions', 'An owner and the commissioner send the same pick, then one player is taken twice.'],
  ['connection', 'Connection failure', 'MFL stops answering for 20 seconds while two picks are made.'],
  ['unconfirmed', 'Pick not confirmed', 'A pick is sent but MFL hasn’t shown it. Its player stays off the screen until it does.'],
  ['contract', 'Contract failure', 'The pick is confirmed and its contract isn’t. The pick stands, and the contract says so.'],
  ['undo', 'Undone pick', 'A confirmed pick is taken back, then made again.'],
  ['finish', 'End of the draft', 'The last three picks, the Round 6 recap and the final report.'],
].map(([id, name, what]) => Object.freeze({ id, name, what })));
/** Not built: the league hasn't voted on these. */
export const PROPOSED = Object.freeze([['Draft clock', 'A countdown with warnings'], ['Actively shopping', 'An owner marks a pick, which adds time'], ['Automatic queue pick', 'A pick from the owner’s own queue at zero']]);

/** posOf: a player's position. start: when the rehearsal begins, so its times are today's. The practice copy is the last draft's own order, holders and players. */
export function rehearsalFeed(replay, id, { posOf = () => null, start = 0 } = {}) {
  if (!SCENARIOS.some((s) => s.id === id)) throw new Error('Draft Night: unknown rehearsal');
  const D = replay.draft, S = 1000, from = start, all = D.picks.map(([round, pick, franchiseId, playerId]) => ({ round, pick, franchiseId, playerId, label: slotName(round, pick) }));
  const at = (label) => all.findIndex((p) => p.label === label), startAt = { traded: at('1.04'), round6: at('6.03'), finish: all.length - 3, fast: at('2.03') }[id] ?? at('1.09');
  // The practice copy opens with the holders each pick ended up with, so a script needs no trades of its own except the one it shows.
  const order = all.map((p) => [p.round, p.pick, p.franchiseId]), giver = D.order[startAt][2];
  if (id === 'traded') order[startAt] = [order[startAt][0], order[startAt][1], giver];
  const lead = all.slice(0, startAt).map((p, i) => ({ ...p, at: from - (startAt - i) * 60 * S, byCommissioner: false, confirmed: true }));
  const steps = [], next = (n) => all[startAt + n], make = (t, n, more = {}) => steps.push({ t: from + t * S, add: { ...next(n), byCommissioner: false, confirmed: true, ...more } });
  const other = (test) => all.find((p, i) => i > startAt + 6 && test(posOf(p.playerId)))?.playerId;
  let trades = [];
  switch (id) {
    case 'owner': make(6, 0); make(60, 1); make(115, 2); break;
    case 'commissioner': make(6, 0, { byCommissioner: true }); make(60, 1, { byCommissioner: true }); make(115, 2, { byCommissioner: true }); break;
    case 'traded': { const s = next(0); trades = [[from / S + 8, giver, s.franchiseId, [`d${replay.season}-${s.round}-${String(s.pick).padStart(2, '0')}`], []]]; make(20, 0); make(75, 1); break; }
    case 'fast': for (let i = 0; i < 8; i++) make(5 + i * 1.5, i); break;
    case 'round6': make(6, 0); make(60, 1, { playerId: 'practice-rb' }); make(80, 2); break;
    case 'duplicate': make(6, 0); make(8, 0, { byCommissioner: true }); make(60, 1, { playerId: next(0).playerId }); make(85, 2); break;
    case 'connection': make(6, 0); steps.push({ t: from + 55 * S, lost: true }); make(60, 1); make(68, 2); steps.push({ t: from + 75 * S, lost: false }); break;
    case 'unconfirmed': steps.push({ t: from + 6 * S, wait: next(0) }); make(25, 0); break;
    case 'contract': make(6, 0); steps.push({ t: from + 7 * S, contract: [next(0).label, 'pending'] }, { t: from + 12 * S, contract: [next(0).label, 'failed'] }, { t: from + 40 * S, contract: [next(0).label, 'applied'] }); make(70, 1); break;
    case 'undo': make(6, 0); steps.push({ t: from + 40 * S, undo: next(0).label }); make(70, 0, { playerId: other(() => true) ?? next(0).playerId }); break;
    case 'finish': make(5, 0); make(58, 1); make(110, 2); break;
  }
  const to = Math.max(...steps.map((s) => s.t)) + 60 * S + (id === 'finish' ? 240 * S : 0);
  return { kind: 'rehearsal', scenario: id, year: replay.season, order, from, opens: from, to, times: steps.map((s) => s.t), pickTimes: steps.filter((s) => s.add).map((s) => s.t),
    read(now) {
      let picks = lead, waiting = [], contracts = {}, readAt = now, lost = false, seen = null;
      for (const s of steps.filter((s) => s.t <= now).sort((a, b) => a.t - b.t)) {
        if (s.lost === true) { lost = true; seen = { picks, waiting, contracts, readAt: s.t }; } else if (s.lost === false) lost = false;
        if (s.add) { picks = [...picks, { ...s.add, at: s.t }]; waiting = waiting.filter((w) => w.label !== s.add.label); }
        if (s.wait) waiting = [...waiting, { ...s.wait, at: s.t, confirmed: false }];
        if (s.undo) picks = picks.filter((p) => p.label !== s.undo);
        if (s.contract) contracts = { ...contracts, [s.contract[0]]: s.contract[1] };
      }
      if (lost) ({ picks, waiting, contracts, readAt } = seen);
      return { at: now, opensAt: from, open: true, connection: lost ? 'lost' : 'ok', readAt, picks: [...picks, ...waiting], trades, contracts };
    } };
}
/** The made-up running back of the Round 6 rehearsal, so no real player is shown breaking a rule. */
export const PRACTICE_PLAYERS = Object.freeze([['practice-rb', { id: 'practice-rb', name: 'Practice Player', pos: 'RB', nfl: null }]]);
