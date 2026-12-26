// Contract history on the player page: one line a season, then each contract with its original terms apart from what changed it later.
// The type of a contract and how its money is spread are two facts. What the records don't show is said to be missing, never guessed.
import { h } from '../../lib/dom.js';
import { historyRows } from '../../data/contract_history.js';
import { changesThisSeason } from '../../data/contract_facts.js';
import { pastTeamName } from '../../data/past_team_names.js';
import { contractType, dateLabel, moneyExact, snapshotDateLabel } from '../../format/index.js';
import { KINDS } from '../../data/contract_log.js';
import { Money } from '../money/money.js';
import { dataOf } from './facts.js';

const DASH = '—', NO_TYPE = 'Type not recorded', SHOWN = 2, mu = (t) => h('span', { class: 'pp-mu' }, t), under = (t) => (t ? h('small', { class: 'pp-under' }, t) : null);
const teamThen = (season, id, said = null) => (id ? pastTeamName({ season, franchiseId: id, name: null }) : null) ?? said;
const WINS = ['freeAgentAuction', 'expiredRookieAuction', 'blindBid'], dayOf = (iso, season) => { const t = snapshotDateLabel(iso); return season && iso.startsWith(String(season)) ? t.replace(`, ${season}`, '') : t; };
/** Today's contract type, in the same two facts. */
export const typeNow = (status) => { const t = contractType(status), load = t.modifiers.find((m) => /loaded/.test(m)); return [t.recognized ? t.label : status || DASH, load]; };
/** On a phone the Through column gives its room to the type, and the last season stands under the salary. */
const Until = (year) => (year ? h('small', { class: 'pp-under is-until' }, `thru ${year}`) : null);
const Type = (name, load) => [[name, under(load)]];

const BEGAN = {
  auction: (b) => `Won in the Free Agent Auction for ${moneyExact(b.amount)}`, expiredRookie: (b) => `Won in the Expired Rookie Auction for ${moneyExact(b.amount)}`, springAuction: (b) => `Won in the spring auction for ${moneyExact(b.amount)}`,
  springBids: (b) => `Won in the spring blind bidding for ${moneyExact(b.amount)}`, waiver: (b) => (b.amount ? `Won on waivers for ${moneyExact(b.amount)}` : 'Added as a free agent'), draft: () => 'Drafted in the UPS Rookie Draft', tag: (b) => (b.amount ? `Tagged at ${moneyExact(b.amount)}` : 'Tagged'),
};
const MISSING = { r: 'Confirmed by the commissioner. The date isn’t on file.', f: 'From MFL’s own contract record. The date isn’t on file.', m: 'MFL’s figures show it. The request isn’t on file.', u: 'MFL’s own record doesn’t match this request, so it may not have taken effect.' };
const pay = (list, from) => list.map((v, i) => `${moneyExact(v)} in ${from + i}`).join(', '), many = (n) => `${n} ${n === 1 ? 'year' : 'years'}`;
/** What the owner asked for, when MFL's record doesn't show it was done: never told as something that happened. */
const ASKED = { length: 'Contract length requested', mym: 'Mid-year deal requested', restructure: 'Restructure requested', extension: 'Extension requested' };
/** [what happened, the salaries it set]. The first set of terms is the original; everything after it is a change. */
function changeWords(c) {
  const set = c.salaries.length ? pay(c.salaries, c.season) : null;
  if (c.basis === 'u') return [ASKED[c.kind], set ?? (c.years ? many(c.years) : null)];
  if (c.kind === 'length') return ['Original terms', set ?? (c.years ? many(c.years) : 'Length set')];
  if (c.kind === 'mym') return ['Mid-year deal', c.years ? `${many(c.years)} in all, at the same salary` : 'Years added at the same salary'];
  if (c.kind === 'restructure') return ['Restructured', set ?? 'The new salaries aren’t on file'];
  return [c.restructured ? 'Extended and restructured' : 'Extended', [c.years ? `${many(c.years)} added` : null, set].filter(Boolean).join(': ') || null];
}
const Step = (when, what, more) => h('div', { class: 'pp-step' }, h('span', { class: 'pp-mu' }, when), h('span', null, h('b', null, what), more?.filter(Boolean).map((t) => h('small', null, t))));
function Deal(d, { season, now, tag, level, open }) {
  const b = d.began, end = now ? 'now' : d.to === d.from ? null : String(d.to), when = (e) => (e.date ? dayOf(e.date) : String(e.season)), by = (e) => { const t = teamThen(e.season, e.franchiseId); return t ? `By ${t}.` : null; };
  const steps = [Step(b ? when(b) : String(d.from), b ? BEGAN[b.kind](b) : 'How this contract began isn’t on record', b ? [by(b), b.kind === 'springAuction' ? 'The record doesn’t say whether he was tagged or an expired rookie.' : b.kind === 'tag' && !b.date ? MISSING.f : null] : null),
    ...d.changes.map((c) => { const [what, set] = changeWords(c); return Step(when(c), what, [set ? `${set}.` : null, by(c), c.basis === 'u' || !c.date ? MISSING[c.basis] ?? null : c.basis === 'r' ? 'Confirmed by the commissioner.' : null]); }),
    ...(now ? changesThisSeason(tag).map((r) => Step(dateLabel(r.at * 1000).replace(/^\w+ /, ''), KINDS[r.kind] ?? 'Changed', [`${pay(r.now.years, season)}.`])).reverse() : []),
    open ? Step(String(d.from), 'What kind of contract this became isn’t on record', null) : null,
    d.released ? Step(dayOf(d.released), 'Released', null) : null];
  return h('section', { class: 'pp-deal' }, h(`h${level + 1}`, null, `${d.from}${end ? ` to ${end}` : ''}`), steps);
}
/** The section. kit: the page's own Section, table and cells, so it looks like every other one. */
export function ContractHistory(x, { Section, table, cells, teamName, playerName, level }) {
  const { p, index } = x, c = p.contract, read = x.facts.contracts(), past = dataOf(read), { rows, deals } = historyRows(p.id, past?.seasons ?? null); if (!c && !rows.length) return null;
  const none = () => mu('Not recorded'), line = (r) => {
    if (r.mode === 'none') return h('tr', { class: 'is-none' }, h('td', { class: 'l' }, r.first === r.season ? String(r.season) : `${r.first}–${String(r.season).slice(2)}`), h('td', { class: 'l', colspan: '4' }, mu('Not on a UPS team in Week 1')));
    const team = r.mode === 'joined' ? teamThen(r.season, r.franchiseId) : teamThen(r.season, r.franchiseId, r.team), type = Type(r.type ?? r.word ?? NO_TYPE, r.load);
    if (r.mode === 'released') return cells([[String(r.season)], [team ?? none()], h('span', null, mu('Not kept'), under(`Released ${dayOf(r.released, r.season)}`)), DASH, [r.type ?? NO_TYPE]]);
    return cells([[String(r.season)], [[team ?? none(), r.mode === 'joined' ? under('Joined in the season') : null]], h('span', null, r.salary === null ? none() : Money({ value: r.salary }), Until(r.through)), r.through === null ? DASH : String(r.through), type]);
  };
  const now = c ? [cells([[String(index.season)], [teamName(p.franchiseId)], h('span', null, Money({ value: c.currentSalary }), Until(c.endSeason)), String(c.endSeason), Type(...typeNow(c.contractStatus))], { class: 'is-me' })] : [];
  const newest = rows[0], goes = Boolean(c && deals[0] && newest?.season === index.season - 1 && deals[0].to === newest.season && newest.through >= index.season && !p.moves.some((m) => m.side === 'added' && WINS.includes(m.kind)));
  const openDeal = (d) => { const on = rows.filter((r) => r.season >= d.from && r.season <= d.to && r.mode !== 'none' && r.mode !== 'league'); return on.length > 0 && on.every((r) => !r.type); }, draw = (d, i) => Deal(d, { open: openDeal(d), season: index.season, now: goes && i === 0, tag: p.id, level }), kept = rows.some((r) => r.mode === 'released'), told = [
    read.state === 'loading' && !rows.length ? 'Reading earlier seasons…' : read.state === 'failed' && !rows.length ? 'Contracts from earlier seasons couldn’t be read right now.' : !rows.length ? (past ? 'The league has no earlier contracts on record.' : 'Contracts from earlier seasons aren’t available here.') : 'One line a season, under the team’s name that season.',
    kept ? 'MFL doesn’t keep a contract’s salary once a player is released, so those are missing here.' : null, rows.some((r) => r.rolled) ? 'MFL’s 2011 and 2012 records don’t show reliably when a contract ended, so that is left out.' : null, rows.some((r) => r.load && deals.some((d) => d.changes.some((c) => c.kind === 'restructure' && c.basis !== 'u' && c.season <= r.season && d.from <= r.season && d.to >= r.season))) ? '“Front-loaded” and “back-loaded” stay with a contract after a restructure.' : null, rows.some((r) => r.word) ? '“Veteran” is MFL’s word. It doesn’t say whether he was won, extended or picked up.' : null].filter(Boolean).join(' ');
  return Section('Contract history', null, [table(`${playerName(p)}, contracts by season`, [['Season', 1], ['Team', 1], ['Salary'], ['Through'], ['Type', 1]], [...now, ...rows.map(line)], 'is-past'), h('p', { class: 'pp-mu' }, told),
    deals.length ? h('div', { class: 'pp-deals' }, h('p', { class: 'pp-deals-h' }, 'How each contract began, and what changed it'), deals.slice(0, SHOWN).map(draw), deals.length > SHOWN ? h('details', { class: 'pp-how' }, h('summary', null, `${deals.length - SHOWN} earlier ${deals.length - SHOWN === 1 ? 'contract' : 'contracts'}`), deals.slice(SHOWN).map((d) => draw(d, 9))) : null) : null]);
}
