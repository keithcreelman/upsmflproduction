// The words and addresses of the trade pages, and the two-team shape an offer is stored in. No page code, nothing is sent.
// The rules and the numbers are in src/data/trade_core.js, which Front Office uses too.
//   side: { players: [player id], picks: ['f<year>-<round>-<original team>'], salary: traded salary in dollars }
import { tradeAsset } from '../../data/transaction_rows.js';
import { SALARY_STEP, salaryLimit, effects, tradeWindow, fromSides, sideFrom, legs, giverOf } from '../../data/trade_core.js';
import { moneyExact } from '../../format/index.js';

export { SALARY_STEP, salaryLimit };
export const SECTION = '#/market/trade-war-room';
export const emptySide = () => ({ players: [], picks: [], salary: 0 });
/** The trade builder with one player already chosen. */
export const tradeHref = (franchiseId, playerId) => `${SECTION}/${franchiseId}/${playerId}`;
export const VIEWS = Object.freeze(['builder', 'offers', 'block', 'history']);
export const viewHref = (view, playerId) => (view === 'builder' ? SECTION : `${SECTION}/${view}${playerId ? `/${playerId}` : ''}`);
/** What the address asks for: { view, playerId }. */
export function tradeAddress(hash) {
  const [, first, second] = /^#\/market\/trade-war-room(?:\/([a-z0-9]+))?(?:\/(\d+))?$/i.exec(hash || '') ?? [];
  return { view: VIEWS.includes(first) ? first : 'builder', playerId: second ?? null };
}
/** Future picks a team holds now. Round 6 picks can't be traded (docs/league_context_v1.md §A6). null when picks aren't known. */
export const heldPicks = (snapshot, franchiseId) => snapshot.draft?.inventory?.filter((p) => p.holderFranchiseId === franchiseId && p.round < 6)
  .sort((a, b) => a.year - b.year || a.round - b.round || a.originalFranchiseId.localeCompare(b.originalFranchiseId)).map((p) => `f${p.year}-${p.round}-${p.originalFranchiseId}`) ?? null;
const pickToken = (ref) => { const [year, round, from] = ref.slice(1).split('-'); return `FP_${from}_${year}_${round}`; };
/** The arguments of the `trade_offer` action: tokens, and traded salary in thousands. */
export const tradeArgs = ({ partner, mine, theirs, note, counterOf }) => ({ to: partner, give: tokens(mine), get: tokens(theirs), capGive: mine.salary / SALARY_STEP, capGet: theirs.salary / SALARY_STEP, note: note.trim(), ...(counterOf ? { counterOf } : {}) });
const tokens = (side) => [...side.players.map((id) => `P_${id}`), ...side.picks.map(pickToken)];

/** The action that reviews this draft, for two teams or three: { id, args }. An extension names the team that makes it and the team that gets the player.
 *  accepted: the dollars over the cap this owner has accepted for these exact terms. */
export function tradeAction(draft, accepted = null) {
  const [me, partner] = draft.teams, ext = Object.entries(draft.ext).map(([playerId, years]) => { const from = giverOf(draft, playerId); return { playerId, from, to: draft.gives[from].players[playerId], years }; }), more = { ...(ext.length ? { ext } : {}), ...(accepted === null ? {} : { accepted }) };
  if (draft.teams.length === 2) return { id: 'trade_offer', args: { ...tradeArgs({ partner, mine: sideFrom(draft, me), theirs: sideFrom(draft, partner), note: draft.note, counterOf: draft.counterOf }), ...more } };
  return { id: 'three_team_trade', args: { teams: draft.teams.slice(1), legs: legs(draft).map((l) => ({ from: l.from, to: l.to, tokens: tokens(l), cap: l.salary / SALARY_STEP })), note: draft.note.trim(), ...more } };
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

/** Both teams of a two-team trade before and after, as { mine, theirs }: see effects(). */
export function tradeEffect(snapshot, franchiseId, partner, { mine, theirs }) {
  const both = effects(snapshot, fromSides(franchiseId, partner, { mine, theirs }), tradeWindow(snapshot)); return { mine: both[franchiseId], theirs: both[partner] };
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
/** Whether a three-team trade on this owner's list is this draft: the same players and picks between the same teams. */
export const isThreeOnList = (trades, draft) => {
  const key = (list) => list.flatMap((l) => l.refs.filter((r) => r[0] !== 'm').map((r) => `${l.from}${l.to}${r}`)).sort().join();
  const mine = key(legs(draft).map((l) => ({ ...l, refs: [...l.players.map((p) => `p${p}`), ...l.picks] })));
  return trades.some((t) => !t.over && t.startedBy === draft.teams[0] && key(t.legs) === mine);
};
/** Whether one of the offers this team made is exactly this draft's players and picks. */
export const isOnList = (offers, { partner, mine, theirs }) => {
  const key = (refs) => refs.filter((r) => r[0] !== 'm').sort().join(), of = (s) => key([...s.players.map((id) => `p${id}`), ...s.picks]);
  return offers.some((o) => !o.incoming && o.team === partner && key(o.give) === of(mine) && key(o.get) === of(theirs));
};
