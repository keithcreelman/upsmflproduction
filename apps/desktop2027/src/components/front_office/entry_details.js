// The window behind one line of the ledger or of the list of moves: a trade with both sides and what it did to each cap, or a cap charge with the contract at the time, the rule
// that applied then and how it comes to MFL's amount. The lines themselves stay short. What isn't on record is named, never filled in. The arithmetic is in data/cut_worked.js.
import { h } from '../../lib/dom.js';
import { openDialog } from '../dialog/dialog.js';
import { dayLabel, easternDay } from '../../data/cap_team.js';
import { movesOf } from '../../data/league_season.js';
import { cutWorked, roundingWorked, ruleFor, ROUNDS_TO, NOMINATION_RULE } from '../../data/cut_worked.js';
import { PAST_KINDS, STATUS } from '../../data/adjustments_past.js';
import { plural, timeLabel } from '../../format/index.js';
import { pickLabel } from '../standings/move_words.js';
import { tradeStories, StoryLinks } from '../standings/center_mentions.js';
import { NTH } from './league_facts.js';
import { typeWords } from './starts.js';
import { NameLink, usd } from './desk.js';

const money = (v) => (typeof v === 'number' ? usd(v) : v), p = (...x) => h('p', { class: 'ed-note' }, ...x);
/** rows: [what, note, value, strong]. A value of null is left out. */
const Lines = (rows) => h('dl', { class: 'ed-lines' }, rows.filter(Boolean).map(([what, note, value, strong]) => h('div', { class: strong ? 'is-total' : null }, h('dt', null, what, note ? h('small', null, note) : null), h('dd', null, money(value)))));
/** One window, with one way out of it. */
export const openDetails = ({ title, body, opener }) => openDialog({ title, returnFocus: opener, body: h('div', { class: 'ed' }, body), actions: [{ label: 'Close' }] });

// ---------- trades ----------
const cash = (refs) => refs.filter((r) => r[0] === 'm').reduce((n, r) => n + Number(r.slice(1)), 0);
/** The recorded trade behind a traded-salary entry, or null. The amount, the team, the side and, when the entry names it, the other team all have to agree, and only one trade may fit. */
export function tradeOf(rows, team, r) {
  const token = `m${Math.abs(r.amount)}`, near = (x) => !r.posted || Math.abs(Date.parse(r.posted) - Date.parse(easternDay(x.at))) <= 2 * 864e5, fits = (rows ?? []).filter((x) => x.kind === 'trade' && (x.franchiseId === team || x.partnerId === team) && (x.franchiseId === team ? x.added : x.removed).includes(token) === (r.amount < 0)
    && [...x.added, ...x.removed].includes(token) && (!r.detail?.with || [x.franchiseId, x.partnerId].includes(r.detail.with))), same = fits.filter(near);
  return same.length === 1 ? same[0] : !same.length && fits.length === 1 && !r.detail?.with && r.posted > easternDay(fits[0].at) ? fits[0] : null;   // an entry can be put on the list long after its trade
}
/** Both sides of a trade, then what it did to each team's cap. season: the cap it counts on. entriesOf(team): that team's entries, or null when they can't be listed here. */
export function TradeBody(d, x, season, entriesOf = () => null) {
  const names = new Map((d.snapshot.transactions?.players ?? []).map((q) => [q.playerId, q.name])), what = (ref) => (ref[0] === 'p' ? NameLink(d, ref.slice(1), names.get(ref.slice(1)) ?? 'Name not listed') : ref[0] === 'm' ? `${usd(Number(ref.slice(1)))} in traded salary` : pickLabel(ref));
  const Side = (team, refs) => h('div', null, h('h3', null, `${d.teamOf(team)} got`), refs.length ? h('ul', null, refs.map((r) => h('li', null, what(r)))) : p('Nothing recorded.'));
  // each side's charge or credit is what MFL's own list has. A side without an entry isn't said to have been charged.
  const room = cash(x.added) - cash(x.removed), line = (team, v) => { const l = entriesOf(team); if (!l) return [`${d.teamOf(team)}, ${season} cap`, `${v > 0 ? 'Sent' : 'Took on'} salary. MFL’s entries for this team can’t be listed here, so this can’t be checked.`, 'Not checked']; const r = l.find((e) => e.category === 'Traded Salary' && tradeOf(movesOf(d.snapshot), team, e) === x), late = r?.posted && Math.abs(Date.parse(r.posted) - Date.parse(easternDay(x.at))) > 2 * 864e5;
    return [`${d.teamOf(team)}, ${season} cap`, !r ? `${v > 0 ? 'Sent' : 'Took on'} salary. MFL’s list has no entry for it.` : `${v > 0 ? 'Sent salary, so it has more room.' : 'Took on salary, so it has less room.'}${late ? ` Put on MFL’s list ${dayLabel(r.posted)}.` : ''}`, !r ? 'Nothing on MFL’s list' : `${usd(Math.abs(v))} ${v > 0 ? 'credit' : 'charge'}`]; };
  const people = [...x.added, ...x.removed].filter((r) => r[0] === 'p').map((r) => names.get(r.slice(1))).filter(Boolean), stories = tradeStories(d.snapshot.center, { day: easternDay(x.at), teams: [x.franchiseId, x.partnerId], players: people });
  return [p(`${timeLabel(x.at * 1000)}.${x.byCommissioner ? ' Entered by the commissioner.' : ''}`), h('div', { class: 'ed-sides' }, Side(x.franchiseId, x.added), Side(x.partnerId, x.removed)),
    room ? [Lines([line(x.franchiseId, room), line(x.partnerId, -room)]), p('An ordinary part of a trade, not a penalty.')] : p('No salary was traded, so neither cap changed by an adjustment. Each player’s contract went with him.'), stories.length ? StoryLinks(stories) : null];
}
export const openTrade = (d, x, season, opener, entriesOf) => openDetails({ title: `Trade, ${dayLabel(easternDay(x.at))}`, body: TradeBody(d, x, season, entriesOf), opener });

// ---------- cap charges on this season's list ----------
const contractWords = (c) => `${{ WW: 'Waiver pickup' }[c.type] ?? typeWords(c.type) ?? 'Kind not recorded'}, ${c.left === c.length ? plural(c.length, 'year') : `${plural(c.length, 'year')}, ${c.left} left`}${c.total === c.salary * c.length ? c.length > 1 ? ` at ${usd(c.salary)}` : '' : `, ${usd(c.salary)} that season`}`;
const posted = (r) => (r.posted ? `Put on MFL’s list ${dayLabel(r.posted)}.` : 'The day it went on MFL’s list isn’t recorded.');
export function CutBody(d, r, season) {
  const w = cutWorked(r), name = r.playerId && r.playerName ? NameLink(d, r.playerId, r.playerName) : r.playerName ?? 'Player not identified';
  return [p(name), p(r.cutDate ? `Cut after the ${season - 1} auction began and before the ${season} one, so it counts on the ${season} cap.` : `It counts on the ${season} cap.`),
    Lines([r.was ? ['Contract then', contractWords(r.was), `${usd(r.was.total)} in all`] : ['Contract then', null, 'Not on record here'], w.rule ? ['Rule then', w.rule, ''] : null, ...w.steps.map((s) => [s.what, s.note, s.value]), w.comes === null ? null : ['Penalty worked out', null, w.comes, true], ['Charged on MFL', null, r.amount, true]]),
    p(w.missing ? w.missing : w.agrees ? 'The two match.' : 'The two don’t match, and this page can’t say why. MFL’s amount counts.', ' ', posted(r)), w.note ? p(w.note) : null];
}
function RoundingBody(r, items, season) {
  const cuts = items.filter((x) => x.category === 'Cut Penalty').map((x) => x.amount), w = roundingWorked(cuts, r.amount);
  return [p(`Each cut is charged exactly. Once, at the ${season} auction, the sum is rounded to the nearest ${usd(ROUNDS_TO)}.`), w.agrees ? Lines([[plural(cuts.length, 'cut penalty', 'cut penalties'), 'As charged', w.sum], ['Rounded', null, w.to], [r.amount < 0 ? 'Credit' : 'Charge', null, Math.abs(r.amount), true]]) : [Lines([[r.amount < 0 ? 'Credit on MFL' : 'Charged on MFL', null, Math.abs(r.amount), true]]), p('It isn’t the rounding of the cut penalties listed here, and this page can’t say why. MFL’s amount counts.')], p(posted(r))];
}
const FineBody = (r, season) => [p(r.detail ? `${NTH[r.detail.nth] ?? `${r.detail.nth}th`} missed nomination in the Free Agent Auction, ${dayLabel(r.detail.date)}. It counts on the ${season} cap and again on the next.` : 'A missed nomination in the Free Agent Auction. Which one isn’t recorded.'), Lines([['Rule', NOMINATION_RULE, ''], ['Charged on MFL', null, r.amount, true]]), p(posted(r))];
/** One entry of this season's list. items: every entry of the same team, for the rounding. */
export function openCharge(d, { team, r, season, items, entriesOf }, opener) {
  if (r.category === 'Traded Salary') {
    const x = tradeOf(movesOf(d.snapshot), team, r); if (x) return openTrade(d, x, season, opener, entriesOf);
    return openDetails({ title: r.detail?.with ? `Trade with ${d.teamOf(r.detail.with)}` : 'Traded salary', opener, body: [p('The trade behind this entry can’t be picked out of the season’s moves here.'), Lines([[`${d.teamOf(team)}, ${season} cap`, r.amount > 0 ? 'Took on salary' : 'Sent salary', `${usd(Math.abs(r.amount))} ${r.amount > 0 ? 'charge' : 'credit'}`, true]]), p(posted(r))] });
  }
  const [title, body] = r.category === 'Cut Penalty' ? [`${r.playerName ?? 'Player not identified'}${r.cutDate ? `, cut ${dayLabel(r.cutDate)}` : ', cut penalty'}`, CutBody(d, r, season)] : r.category === 'Rounding' ? ['Rounding of the cut penalties', RoundingBody(r, items, season)] : r.category === 'FA Auction Fine' ? ['Missed nomination', FineBody(r, season)]
    : ['No reason recorded', [p('MFL’s list has this amount without a reason this site can read.'), Lines([[r.amount < 0 ? 'Credit on MFL' : 'Charged on MFL', null, Math.abs(r.amount), true]]), p(posted(r))]];
  return openDetails({ title, body, opener });
}

// ---------- earlier seasons, and next season's charges so far ----------
const MEANS = { V: 'MFL posted it, and the league’s own record of that trade or cut has the same amount.', P: 'MFL posted it, but nothing else here has the same amount, or it is one total for several cuts.', U: 'No reason was recorded, or the same line is posted twice.' };
/** What each word about an earlier entry means. */
export const statusMeanings = () => h('dl', { class: 'fo-facts fo-status' }, Object.entries(MEANS).map(([k, words]) => h('div', null, h('dt', null, STATUS[k]), h('dd', null, words))));
export function openPast(d, { r, season, team }, opener) {
  const cut = r.kind === 'cut' || r.kind === 'cuts';
  openDetails({ title: r.player ? `${r.player}, cut penalty` : PAST_KINDS[r.kind], opener, body: [p(`${team}, ${season} cap. ${posted(r)}`),
    Lines([cut ? ['Rule', ruleFor(season), ''] : null, cut ? ['Contract then', null, 'Not on record here'] : r.kind === 'trade' ? ['The trade', 'Trades from earlier seasons aren’t joined to this list.', 'Not shown here'] : null, [r.amount < 0 ? 'Credit on MFL' : 'Charged on MFL', null, Math.abs(r.amount), true], [STATUS[r.status], MEANS[r.status], '']]),
    r.kind === 'cuts' ? p('MFL had one total for that season’s cuts, so the players can’t be named here.') : null] });
}
/** One charge already on next season's cap, as the league has it. */
export const openNext = (d, { x, label, season }, opener) => openDetails({ title: label, opener, body: [p(`Already on the ${season} cap, from the league’s own list.`), Lines([['Contract and rule', null, x.kind === 'Cut Penalty' ? 'Not in the league’s answer' : 'Not needed'], ['Amount', null, Number.isFinite(x.amount) ? x.amount : 'Not known', true]].filter(([, , v]) => v !== 'Not needed')), x.open ? p(x.open) : null] });
