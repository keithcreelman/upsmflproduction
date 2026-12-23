// A two-team trade as data: what each side sends, what it does to both teams, and why it can't be reviewed yet. No page code, nothing is sent.
// The numbers are capRoom() and commitments() asked again about the rosters as they would be; there is no second cap calculation here.
//   side: { players: [player id], picks: ['f<year>-<round>-<original team>'], salary: traded salary in dollars }
import { capRoom, contractYears } from '../../data/cap_room.js';
import { commitments } from '../../data/cap_adjustments.js';
import { tradeAsset } from '../../data/transaction_rows.js';
import { moneyExact } from '../../format/index.js';

export const SALARY_STEP = 1000, SECTION = '#/market/trade-war-room';
export const emptySide = () => ({ players: [], picks: [], salary: 0 });
/** The trade builder with one player already chosen. */
export const tradeHref = (franchiseId, playerId) => `${SECTION}/${franchiseId}/${playerId}`;
/** What the address asks for: { view } or { playerId }. */
export function tradeAddress(hash) {
  const [, first, second] = /^#\/market\/trade-war-room(?:\/([a-z0-9]+))?(?:\/(\d+))?$/i.exec(hash || '') ?? [];
  return { view: first === 'offers' ? 'offers' : 'builder', playerId: second ?? null };
}
/** Future picks a team holds now. Round 6 picks can't be traded (docs/league_context_v1.md §A6). null when picks aren't known. */
export const heldPicks = (snapshot, franchiseId) => snapshot.draft?.inventory?.filter((p) => p.holderFranchiseId === franchiseId && p.round < 6)
  .sort((a, b) => a.year - b.year || a.round - b.round || a.originalFranchiseId.localeCompare(b.originalFranchiseId)).map((p) => `f${p.year}-${p.round}-${p.originalFranchiseId}`) ?? null;
const pickToken = (ref) => { const [year, round, from] = ref.slice(1).split('-'); return `FP_${from}_${year}_${round}`; };
/** The arguments of the `trade_offer` action: tokens, and traded salary in thousands. */
export const tradeArgs = ({ partner, mine, theirs, note, counterOf }) => ({ to: partner, give: tokens(mine), get: tokens(theirs), capGive: mine.salary / SALARY_STEP, capGet: theirs.salary / SALARY_STEP, note: note.trim(), ...(counterOf ? { counterOf } : {}) });
const tokens = (side) => [...side.players.map((id) => `P_${id}`), ...side.picks.map(pickToken)];

/** The most traded salary a side may send: half the salary of the players it sends, taxi squad players not counted, in whole thousands. null when a salary isn't known. */
export function salaryLimit(snapshot, players) {
  const rows = players.map((id) => snapshot.contracts?.rows.find((r) => r.playerId === id));
  if (rows.some((r) => !Number.isFinite(r?.currentSalary))) return null;
  return Math.floor(rows.reduce((n, r) => n + (r.rosterStatus === 'TAXI_SQUAD' ? 0 : r.currentSalary), 0) / 2 / SALARY_STEP) * SALARY_STEP;
}
/** Why this can't be reviewed yet, or null: { text, side, field }. The league's own checks come later, in startAction. */
export function tradeProblem(snapshot, { mine, theirs }) {
  for (const [key, side] of [['mine', mine], ['theirs', theirs]]) if (!side.players.length && !side.picks.length) return { side: key, field: 'player', text: key === 'mine' ? 'Add a player or a pick you send.' : 'Add a player or a pick you get.' };
  for (const [key, side] of [['mine', mine], ['theirs', theirs]]) {
    if (side.salary === 0) continue;
    if (!Number.isInteger(side.salary) || side.salary < 0 || side.salary % SALARY_STEP) return { side: key, field: 'salary', text: 'Traded salary must be in whole thousands.' };
    const most = salaryLimit(snapshot, side.players);
    if (most === null) return { side: key, field: 'salary', text: 'A salary isn’t filled in on MFL, so the most traded salary allowed isn’t known.' };
    if (side.salary > most) return { side: key, field: 'salary', text: most ? `The most traded salary ${key === 'mine' ? 'you' : 'they'} can send is ${moneyExact(most)}, half the salary of the players sent.` : 'Traded salary needs a player with a salary going the same way. Picks and taxi squad players don’t count.' };
  }
  return null;
}

/**
 * Both teams before and after. A player always arrives on the active roster at his full salary, even from a taxi squad (league_context §A6).
 * -> { mine, theirs }, each { why, years: [{ year, sent, received, before, after, roomBefore, roomAfter, projected }], over, roster: { before, after } }
 *    before and after are the team's counted salaries. Traded salary moves this season's room only. An unknown part is null and `why` names it.
 */
export function tradeEffect(snapshot, franchiseId, partner, { mine, theirs }) {
  const { season } = snapshot, all = snapshot.contracts?.rows ?? [], goes = new Map([...mine.players.map((id) => [id, partner]), ...theirs.players.map((id) => [id, franchiseId])]);
  const rows = all.map((r) => (goes.has(r.playerId) ? { ...r, franchiseId: goes.get(r.playerId), rosterStatus: 'ROSTER' } : r));
  const blank = [...goes.keys()].filter((id) => !all.some((r) => r.playerId === id));
  const later = { ...snapshot, adjustments: undefined, contracts: { ...snapshot.contracts, rows } };
  const count = (list, k) => { const y = commitments(contractYears(list), season, [], 3)[k]; return y.missing ? null : y.salary; };
  const one = (id, out, back) => {
    const team = (list) => list.filter((r) => r.franchiseId === id), picked = (list, side) => list.filter((r) => side.players.includes(r.playerId));
    const now = capRoom({ snapshot, franchiseId: id }), parts = capRoom({ snapshot: later, franchiseId: id });
    const extra = Number.isFinite(out.salary) && Number.isFinite(back.salary) ? out.salary - back.salary : null;
    // MFL's total for the team as it would be: the salaries after, plus the adjustments it has now and the salary traded with the players
    const total = blank.length || now.missing.length || [parts.active, parts.ir, now.adjustments, extra].includes(null) ? null : parts.active + parts.ir + now.adjustments + extra;
    const then = { ...later, contracts: { ...later.contracts, summaries: later.contracts.summaries?.map((s) => (s.franchiseId === id ? { ...s, reportedSalary: total } : s)) } };
    const years = [0, 1, 2].map((k) => {
      const year = season + k, before = capRoom({ snapshot, franchiseId: id, season: year }), after = capRoom({ snapshot: then, franchiseId: id, season: year });
      const salary = (list, side) => (side.players.some((p) => blank.includes(p)) ? null : count(picked(list, side), k));
      return { year, sent: salary(all, out), received: salary(rows, back), before: count(team(all), k), after: blank.length ? null : count(team(rows), k), roomBefore: before.room, roomAfter: blank.length ? null : after.room, projected: k > 0 };
    });
    const after = years[0].roomAfter, active = snapshot.rosters.rows.filter((r) => r.franchiseId === id && r.rosterStatus === 'ROSTER');
    return { years, over: after !== null && after < 0 ? { amount: -after, applies: now.ceilingApplies } : null,
      why: blank.length ? 'A player’s contract isn’t filled in on MFL, so the change can’t be worked out.' : now.missing.length ? `Cap room can’t be worked out, missing ${now.missing.join(' and ')}.` : extra === null ? 'Enter the traded salary to see the change.' : total === null ? 'Cap room after this trade can’t be worked out from what MFL has.' : null,
      roster: { before: active.length, after: active.filter((r) => !out.players.includes(r.playerId)).length + back.players.length } };
  };
  return { mine: one(franchiseId, mine, theirs), theirs: one(partner, theirs, mine) };
}

/** An offer from the `myOffers` read, its MFL tokens turned into the refs the pages use. A token that can't be read is counted, never dropped quietly. */
export function readOffer(offer, season) {
  let { unread } = offer;
  const refs = (tokens) => tokens.flatMap((t) => { try { return [tradeAsset(t.replace(/^P_/, ''), season)]; } catch { unread++; return []; } });
  const give = refs(offer.give), get = refs(offer.get); return { ...offer, give, get, unread };
}
/** An offer made to this team, turned into a draft to change: { mine, theirs, left }. `left` counts parts that can't be put in here (a pick already on the clock). */
export function counterDraft(offer) {
  let left = offer.unread;
  const side = (refs) => { const s = emptySide(); for (const r of refs) { if (r[0] === 'p') s.players.push(r.slice(1)); else if (r[0] === 'f') s.picks.push(r); else if (r[0] === 'm') s.salary += Number(r.slice(1)); else left++; } return s; };
  return { mine: side(offer.give), theirs: side(offer.get), left };
}
/** Whether one of the offers this team made is exactly this draft's players and picks. */
export const isOnList = (offers, { partner, mine, theirs }) => {
  const key = (refs) => refs.filter((r) => r[0] !== 'm').sort().join(), of = (s) => key([...s.players.map((id) => `p${id}`), ...s.picks]);
  return offers.some((o) => !o.incoming && o.team === partner && key(o.give) === of(mine) && key(o.get) === of(theirs));
};
