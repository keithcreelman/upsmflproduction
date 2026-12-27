// Adjustments & Penalties: what is on this season's cap besides salaries, what is already charged to next season, and what only your plan would add.
// The three are never mixed. The entries must add up to MFL's total; if they aren't loaded, only the total shows. An amount nobody has is never $0.
import { ownOr } from '../kit/own.js';
import { h } from '../../lib/dom.js';
import { StatePanel } from '../state/state.js';
import { SIM_FRANCHISES } from '../../data/sim_franchises.js';
import { dayLabel, easternDay, allTeams } from '../../data/cap_team.js';
import { cutsAhead } from '../../data/cap_season.js';
import { CATEGORIES } from '../../data/cap_adjustments.js';
import { askLeague } from '../kit/act.js';
import { sectionHref } from '../kit/kit.js';
import { WORDS, NTH, chargesFor, chargeList } from './league_facts.js';
import { plural } from '../../format/index.js';
import { signed, facts } from './parts.js';
import { AREA, H, Choice, NameLink, button, moveWords, select, small, table, words, known, usd } from './desk.js';
import { SAVED_ADJUSTMENTS } from '../../data/adjustments_saved.js';
import { savedList } from '../../data/adjustments_past.js';
import { LeagueRulings, Obligations, EveryTeam, OwedPicks } from './rulings.js';
import { HistoricalRecords, PastLeague, PastSeason, seasonsOnRecord, statusMeanings } from './past_adjustments.js';
import { showCuts } from './contracts_table.js';

export function adjustmentWords(item) {
  if (item.category === 'Cut Penalty') return [item.playerName ?? 'Player not identified', item.cutDate ? `cut ${dayLabel(item.cutDate)}` : null].filter(Boolean).join(' · ');
  if (item.category === 'Traded Salary') return item.detail?.kind === 'three_team' ? 'Settled in a three-team trade' : 'Settled in a trade';
  if (item.category === 'FA Auction Fine') return item.detail ? `${NTH[item.detail.nth] ?? `${item.detail.nth}th`} missed nomination · ${dayLabel(item.detail.date)}` : 'Missed nomination';
  return item.category === 'Rounding' ? 'Cut penalties rounded to the nearest thousand' : 'No category recorded';
}
const sum = (list) => list.reduce((a, r) => a + r.amount, 0);
/** The live list when there is one; otherwise the list saved with this build, and only while its total is still MFL's. */
export const listedFor = (snapshot, id, total) => { if (snapshot.adjustments) return snapshot.adjustments.teams?.find((t) => t.franchiseId === id) ?? null; const kept = savedList(SAVED_ADJUSTMENTS, snapshot.season, id, total); return kept?.agrees ? kept : null; };
/** "Had $7,000, 1 year left." from the league's record of the cut; null when that isn't on record. */
const hadWords = (w) => (w?.salary != null ? `Had ${usd(w.salary)}${w.left ? `, ${plural(w.left, 'year')} left` : ''}${w.total != null && w.total !== w.salary ? `, ${usd(w.total)} in all` : ''}.` : null);
const TILES = { 'Cut Penalty': 'Cut penalties', 'FA Auction Fine': 'Auction fines' };
/** One entry: the player's name opens him, and a trade says with whom and which way the salary went. */
function What(d, r) {
  const cut = r.category === 'Cut Penalty', more = cut ? [r.playerId && r.playerName && r.cutDate ? `Cut ${dayLabel(r.cutDate)}.` : null, hadWords(r.was)].filter(Boolean).join(' ') : r.category === 'Traded Salary' && r.amount ? (r.amount > 0 ? 'Took on salary.' : 'Sent salary.') : null;
  const line = cut && r.playerId && r.playerName ? NameLink(d, r.playerId, r.playerName) : r.detail?.with ? `Trade with ${d.teamOf(r.detail.with)}` : adjustmentWords(r);
  return h('span', null, line, more ? h('small', { class: 'muted gd-block' }, more) : null);
}
function Charged(d) {
  const { cap, season } = d.team, listed = listedFor(d.snapshot, d.me, cap.adjustments), agrees = listed && listed.total === cap.adjustments, says = cap.adjustments === null ? null : cap.adjustments > 0 ? 'These take away room.' : cap.adjustments < 0 ? 'These add room.' : 'Nothing added or taken away.';
  const kinds = agrees ? CATEGORIES.filter((k) => listed.items.some((r) => r.category === k)) : [], cuts = agrees ? listed.items.filter((r) => r.category === 'Cut Penalty') : [];
  return [H(`Charged to ${season}`, small(cap.adjustments === null ? 'Not known' : usd(cap.adjustments))), agrees ? [h('div', { class: 'fo-lims' }, kinds.map((k) => h('div', null, h('b', null, usd(sum(listed.items.filter((r) => r.category === k)))), h('span', null, TILES[k] ?? WORDS[k])))),
    table(`${season} cap adjustments`, [['Posted', 'l'], ['Type', 'l'], ['What', 'l'], 'Amount'], [...[...listed.items].sort((a, b) => String(b.posted ?? '').localeCompare(String(a.posted ?? ''))).map((r) => [r.posted ? dayLabel(r.posted) : 'Not recorded', WORDS[r.category], What(d, r), signed(r.amount)]), { class: 'fo-total', cells: ['Total', '', '', signed(listed.total)] }], { cls: 'fo-top fo-entries' }),
    h('p', { class: 'muted cap' }, `The total matches MFL. ${says ?? ''} These are ordinary moves, not violations.${listed.savedOn ? ` The entries were read ${dayLabel(listed.savedOn)}.` : ''}`), cuts.length ? h('p', { class: 'muted cap' }, cuts.some((r) => hadWords(r.was)) ? `The contract at the time is on record for ${cuts.filter((r) => hadWords(r.was)).length} of these ${plural(cuts.length, 'cut')}.` : 'The contracts at the time of these cuts aren’t on record here.') : null]
    : [facts([['Total', signed(cap.adjustments), says]]), StatePanel({ kind: 'unavailable', title: listed ? 'The entries don’t add up to MFL’s total' : 'The separate entries aren’t available here yet', body: listed ? 'They are hidden until they match.' : 'The total is MFL’s salary total for the team, less its salaries. MFL lists each entry.' })]];
}
/** What next season's cap already carries: the league's own list when it can be read, otherwise the cuts that lead to it. */
function Ahead(d) {
  const { next, team } = d, box = h('div'), side = h('small'), cuts = cutsAhead(d.snapshot, d.me, easternDay), names = [...new Set((cuts ?? []).map((c) => c.name).filter(Boolean))].sort();
  box.append(cuts === null ? StatePanel({ kind: 'unavailable', title: 'Not available here yet', body: `A cut made since the ${team.season} auction is charged to ${next}.` })
    : h('div', null, h('p', null, h('strong', null, 'Total not known. '), cuts.length ? `${ownOr(d.me, 'You have', 'This team has')} made ${plural(cuts.length, 'cut')} since the ${team.season} auction began. Their penalties are charged to ${next}; small one-year contracts cost nothing. The amounts aren’t available here yet, so the ${next} room is shown as the most it could be.` : `${ownOr(d.me, 'You have', 'This team has')} made no cuts since the ${team.season} auction began. Traded salary and fines for ${next} aren’t available here yet.`),
      names.length ? h('details', { class: 'fo-cuts' }, h('summary', null, ownOr(d.me, 'Players you cut', 'Players this team cut')), h('p', { class: 'muted' }, names.join(', '))) : null));
  const fill = () => { const mine = chargesFor(d.me, next); if (!mine) return; const rounds = Number.isFinite(mine.total) && mine.complete && !mine.waiting; side.textContent = Number.isFinite(mine.total) ? `${usd(mine.total)}${rounds ? '' : ' so far'}` : ''; box.replaceChildren(...chargeList(mine, next), ...(rounds ? [h('p', { class: 'muted cap' }, `At the auction the total rounds to the nearest ${usd(1000)}, which is ${usd(Math.floor((mine.total + 500) / 1000) * 1000)} today.`)] : [])); };
  fill(); askLeague(d.me, 'nextSeason', {}, fill);
  return [H(`Already charged to ${next}`, side), h('p', { class: 'muted' }, `Cuts since the ${team.season} auction count against ${next}.`), box];
}
function OnlyPlanned(d) {
  const list = d.x.items.filter((z) => z.ok && z.pen != null && z.pen !== 0), { pen } = d.x; if (!list.length && known(pen[1]) && pen[1] === 0) return null;
  return [H('Only in your plan', small(words(pen[1]))), h('p', { class: 'muted' }, `From “${d.book.plan.n}”. Nothing here has happened.`), table('Penalties your plan would add', [['Move', 'l'], 'Penalty'], list.map((z) => [[NameLink(d, z.m.id, z.m.n), ' ', small(moveWords(d, z.m))], words(z.pen)]))];
}
function League(d) {
  const { season } = d.team, teams = allTeams(d.snapshot, SIM_FRANCHISES.map((f) => f.id)), kinds = ['Cut Penalty', 'Traded Salary', 'FA Auction Fine', 'Rounding', 'Other'], by = new Map(teams.map((t) => [t.franchiseId, listedFor(d.snapshot, t.franchiseId, t.cap.adjustments)])), known_ = d.snapshot.adjustments ? d.snapshot.adjustments.teams?.length : [...by.values()].every(Boolean);
  const cell = (id, k) => { const l = by.get(id)?.items.filter((r) => r.category === k) ?? []; return l.length ? usd(sum(l)) : '–'; }, total = (l) => (l.some((v) => v === null) ? 'Not known' : usd(l.reduce((a, v) => a + v, 0)));
  const row = (t) => ({ class: t.franchiseId === d.me ? 'is-mine' : null, cells: [d.teamOf(t.franchiseId), ...(known_ ? kinds.map((k) => cell(t.franchiseId, k)) : []), h('b', null, t.cap.adjustments === null ? 'Not known' : usd(t.cap.adjustments)), d.D.booked[t.franchiseId] == null ? small('Not known') : words(d.D.booked[t.franchiseId])] });
  return [table('Adjustments for every team', [['Team', 'l'], ...(known_ ? kinds.map((k) => WORDS[k]) : []), `${season} total`, `Charged to ${d.next}`], [...teams.map(row), { class: 'fo-total', cells: ['The whole league', ...(known_ ? kinds.map((k) => usd(teams.reduce((a, t) => a + sum(by.get(t.franchiseId)?.items.filter((r) => r.category === k) ?? []), 0))) : []), total(teams.map((t) => t.cap.adjustments)), ''] }], { stack: true }),
    h('p', { class: 'muted' }, `A minus sign gives a team more room.${known_ ? '' : ' The separate kinds aren’t available here yet.'} The league shows each owner only their own ${d.next} charges for now.`), EveryTeam(d), OwedPicks(d)];
}
const PARTS = [['all', 'All'], ['money', 'Financial adjustments'], ['rulings', 'League rulings'], ['owed', 'Outstanding obligations'], ['past', 'Historical records']];
/** One earlier season: its entries, and what is and isn't known about its rulings. */
const Earlier = (d, season, part) => { const money = () => h('div', null, PastSeason(d, season)), rulings = () => h('div', null, H(`League rulings, ${season}`), h('p', null, `Lineup rulings from ${season} aren’t on record here. That doesn’t mean there were none.`), H('What each word means'), statusMeanings()); return part === 'money' ? money() : part === 'rulings' ? rulings() : h('div', { class: 'fo-split is-even' }, money(), rulings()); };
export function AdjustmentsTab(d) {
  const { league } = d.view, now = d.team.season, seasons = [now, ...seasonsOnRecord(now)], adj = d.view.adj ??= { part: 'all', season: now }, show = (change) => { Object.assign(adj, change); d.draw(); };
  if (!seasons.includes(adj.season)) adj.season = now;
  const past = adj.season !== now, { part } = adj, open = (season) => show({ season, part: 'all' });
  const pieces = { money: () => Charged(d), owed: () => Obligations(d), past: () => HistoricalRecords(d, open), rulings: () => LeagueRulings(d), next: () => [Ahead(d), OnlyPlanned(d), h('p', { class: 'muted' }, `${d.next + 1} and later: nothing is charged yet. Cuts after the ${d.next} auction starts will count there.`)] };
  const mine = () => (past && part !== 'owed' && part !== 'past' ? Earlier(d, adj.season, part) : part === 'all' ? h('div', { class: 'fo-split is-even' }, h('div', null, pieces.money(), pieces.owed(), pieces.past()), h('div', null, pieces.next(), pieces.rulings()))
    : part === 'money' ? h('div', { class: 'fo-split is-even' }, h('div', null, pieces.money()), h('div', null, pieces.next())) : h('div', { class: 'fo-one-part' }, pieces[part]()));
  return [h('div', { class: 'fo-row fo-planbar' }, Choice('Whose charges', [['me', ownOr(d.me, 'My team', 'This team')], ['league', 'Whole league']], league ? 'league' : 'me', (k) => d.show({ league: k === 'league' })), league ? null : Choice('What to show', PARTS, part, (k) => show({ part: k })), h('span', { class: 'fo-gap' }),
    seasons.length > 1 ? select('fo-adj-season', 'Season', seasons.map((y) => [String(y), String(y)]), String(adj.season), (v) => show({ season: Number(v) }), { hidden: false }) : null, button('What each cut would cost', () => { showCuts(d); location.hash = sectionHref(AREA, 'Roster & Contracts'); })),
    ...(league ? (past ? PastLeague(d, adj.season) : League(d)) : [mine()])];
}
