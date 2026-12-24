// Adjustments & Penalties: what is on this season's cap besides salaries, what is already charged to next season, and what only your plan would add.
// The three are never mixed. The entries must add up to MFL's total; if they aren't loaded, only the total shows. An amount nobody has is never $0.
import { h } from '../../lib/dom.js';
import { DataTable } from '../table/table.js';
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
import { AREA, H, Choice, NameLink, button, moveWords, small, table, words, known, usd } from './desk.js';
import { showCuts } from './contracts_table.js';

export function adjustmentWords(item) {
  if (item.category === 'Cut Penalty') return [item.playerName ?? 'Player not identified', item.cutDate ? `cut ${dayLabel(item.cutDate)}` : null].filter(Boolean).join(' · ');
  if (item.category === 'Traded Salary') return item.detail?.kind === 'three_team' ? 'Settled in a three-team trade' : 'Settled in a trade';
  if (item.category === 'FA Auction Fine') return item.detail ? `${NTH[item.detail.nth] ?? `${item.detail.nth}th`} missed nomination · ${dayLabel(item.detail.date)}` : 'Missed nomination';
  return item.category === 'Rounding' ? 'Cut penalties rounded to the nearest thousand' : 'No category recorded';
}
const sum = (list) => list.reduce((a, r) => a + r.amount, 0), listedFor = (snapshot, id) => snapshot.adjustments?.teams?.find((t) => t.franchiseId === id) ?? null;
function Charged(d) {
  const { cap, season } = d.team, listed = listedFor(d.snapshot, d.me), agrees = listed && listed.total === cap.adjustments, says = cap.adjustments === null ? null : cap.adjustments > 0 ? 'These take away room.' : cap.adjustments < 0 ? 'These add room.' : 'Nothing added or taken away.';
  const kinds = agrees ? CATEGORIES.filter((k) => listed.items.some((r) => r.category === k)) : [], cuts = agrees ? listed.items.filter((r) => r.category === 'Cut Penalty') : [];
  return h('div', null, H(`Charged to ${season}`, small(cap.adjustments === null ? 'Not known' : usd(cap.adjustments))), agrees ? [h('div', { class: 'fo-lims' }, kinds.map((k) => h('div', null, h('b', null, usd(sum(listed.items.filter((r) => r.category === k)))), h('span', null, WORDS[k])))),
    DataTable({ caption: `${season} cap adjustments`, tableClass: 'dt-text fo-wide', rows: listed.items, foot: { posted: 'Total', amount: signed(listed.total) }, columns: [{ key: 'posted', label: 'Posted', render: (r) => (r.posted ? dayLabel(r.posted) : h('span', { class: 'muted' }, 'Not recorded')) }, { key: 'category', label: 'Type', render: (r) => WORDS[r.category] }, { key: 'what', label: 'Detail', render: adjustmentWords }, { key: 'amount', label: 'Amount', num: true, render: (r) => signed(r.amount) }] }),
    h('p', { class: 'muted cap' }, `The total matches MFL. ${says ?? ''}`), cuts.length ? h('p', { class: 'muted cap' }, 'The contracts at the time of these cuts aren’t on record here.') : null]
    : [facts([['Total', signed(cap.adjustments), says]]), StatePanel({ kind: 'unavailable', title: listed ? 'The entries don’t add up to MFL’s total' : 'The separate entries aren’t available here yet', body: listed ? 'They are hidden until they match.' : 'The total is MFL’s salary total for your team, less your salaries. MFL lists each entry.' })],
  H('Rulings and owed picks'), StatePanel({ kind: 'unavailable', title: 'Not available here yet', body: 'This doesn’t mean there are none.' }));
}
/** What next season's cap already carries: the league's own list when it can be read, otherwise the cuts that lead to it. */
function Ahead(d) {
  const { next, team } = d, box = h('div'), side = h('small'), cuts = cutsAhead(d.snapshot, d.me, easternDay), names = [...new Set((cuts ?? []).map((c) => c.name).filter(Boolean))].sort();
  box.append(cuts === null ? StatePanel({ kind: 'unavailable', title: 'Not available here yet', body: `A cut made since the ${team.season} auction is charged to ${next}.` })
    : h('div', null, h('p', null, h('strong', null, 'Total not known. '), cuts.length ? `You have made ${plural(cuts.length, 'cut')} since the ${team.season} auction began. Their penalties are charged to ${next}; small one-year contracts cost nothing. The amounts aren’t available here yet, so your ${next} room is shown as the most it could be.` : `You have made no cuts since the ${team.season} auction began. Traded salary and fines for ${next} aren’t available here yet.`),
      names.length ? h('details', { class: 'fo-cuts' }, h('summary', null, 'Players you cut'), h('p', { class: 'muted' }, names.join(', '))) : null));
  const fill = () => { const mine = chargesFor(d.me, next); if (!mine) return; const rounds = Number.isFinite(mine.total) && mine.complete && !mine.waiting; side.textContent = Number.isFinite(mine.total) ? `${usd(mine.total)}${rounds ? '' : ' so far'}` : ''; box.replaceChildren(...chargeList(mine, next), ...(rounds ? [h('p', { class: 'muted cap' }, `At the auction your total rounds to the nearest ${usd(1000)}, which is ${usd(Math.floor((mine.total + 500) / 1000) * 1000)} today.`)] : [])); };
  fill(); askLeague(d.me, 'nextSeason', {}, fill);
  return [H(`Already charged to ${next}`, side), h('p', { class: 'muted' }, `Cuts since the ${team.season} auction count against ${next}.`), box];
}
function OnlyPlanned(d) {
  const list = d.x.items.filter((z) => z.ok && z.pen != null && z.pen !== 0), { pen } = d.x; if (!list.length && known(pen[1]) && pen[1] === 0) return null;
  return [H('Only in your plan', small(words(pen[1]))), h('p', { class: 'muted' }, `From “${d.book.plan.n}”. Nothing here has happened.`), table('Penalties your plan would add', [['Move', 'l'], 'Penalty'], list.map((z) => [[NameLink(d, z.m.id, z.m.n), ' ', small(moveWords(d, z.m))], words(z.pen)]))];
}
function League(d) {
  const { season } = d.team, teams = allTeams(d.snapshot, SIM_FRANCHISES.map((f) => f.id)), kinds = ['Cut Penalty', 'Traded Salary', 'FA Auction Fine', 'Rounding', 'Other'], known_ = d.snapshot.adjustments?.teams?.length;
  const cell = (id, k) => { const l = listedFor(d.snapshot, id)?.items.filter((r) => r.category === k) ?? []; return l.length ? usd(sum(l)) : '–'; }, total = (l) => (l.some((v) => v === null) ? 'Not known' : usd(l.reduce((a, v) => a + v, 0)));
  const row = (t) => ({ class: t.franchiseId === d.me ? 'is-mine' : null, cells: [d.teamOf(t.franchiseId), ...(known_ ? kinds.map((k) => cell(t.franchiseId, k)) : []), h('b', null, t.cap.adjustments === null ? 'Not known' : usd(t.cap.adjustments)), d.D.booked[t.franchiseId] == null ? small('Not known') : words(d.D.booked[t.franchiseId])] });
  return [table('Adjustments for every team', [['Team', 'l'], ...(known_ ? kinds.map((k) => WORDS[k]) : []), `${season} total`, `Charged to ${d.next}`], [...teams.map(row), { class: 'fo-total', cells: ['The whole league', ...(known_ ? kinds.map((k) => usd(teams.reduce((a, t) => a + sum(listedFor(d.snapshot, t.franchiseId)?.items.filter((r) => r.category === k) ?? []), 0))) : []), total(teams.map((t) => t.cap.adjustments)), ''] }]),
    h('p', { class: 'muted' }, `A minus sign gives a team more room.${known_ ? '' : ' The separate kinds aren’t available here yet.'} The league shows each owner only their own ${d.next} charges for now.`)];
}
export function AdjustmentsTab(d) {
  const { league } = d.view;
  return [h('div', { class: 'fo-row fo-planbar' }, Choice('Whose charges', [['me', 'My team'], ['league', 'Whole league']], league ? 'league' : 'me', (k) => d.show({ league: k === 'league' })), h('span', { class: 'fo-gap' }), button('What each cut would cost', () => { showCuts(d); location.hash = sectionHref(AREA, 'Roster & Contracts'); })),
    ...(league ? League(d) : [h('div', { class: 'fo-split is-even' }, Charged(d), h('div', null, Ahead(d), OnlyPlanned(d), h('p', { class: 'muted' }, `${d.next + 1} and later: nothing is charged yet. Cuts after the ${d.next} auction starts will count there.`)))])];
}
