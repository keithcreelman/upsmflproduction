// Adjustments & Penalties: the cap ledger. One line for each charge and credit MFL has besides salaries, for any season on record, one team or all of them. What is behind a line,
// the contract then, the rule then and the arithmetic, opens from it (entry_details.js). What is still owed is below, and the penalty ladder and the rulings are in Rules & Help.
// The lines must add up to MFL's total; if they don't, only the total shows. An amount nobody has is never $0, and a charge only a plan would add is never here.
import { ownOr } from '../kit/own.js';
import { h } from '../../lib/dom.js';
import { StatePanel } from '../state/state.js';
import { SIM_FRANCHISES } from '../../data/sim_franchises.js';
import { dayLabel, easternDay, allTeams, officeTeam } from '../../data/cap_team.js';
import { movesOf, lastConfirmed } from '../../data/league_season.js';
import { cutsAhead } from '../../data/cap_season.js';
import { askLeague } from '../kit/act.js';
import { sectionHref } from '../kit/kit.js';
import { plural } from '../../format/index.js';
import { SAVED_ADJUSTMENTS } from '../../data/adjustments_saved.js';
import { savedList, pastList, pastSeasons, PAST_KINDS, STATUS, STATUS_RULE } from '../../data/adjustments_past.js';
import { ROUNDING_WORDS, ROUNDS_TO } from '../../data/cut_worked.js';
import { DRAFT_BOOK } from '../../data/draft_book.js';
import { pastTeamName } from '../../data/past_team_names.js';
import { WORDS, NTH, chargesFor } from './league_facts.js';
import { AREA, Go, H, button, select, small, table, usd } from './desk.js';
import { LineupStanding, OwedPicks, OwnPicks, RULINGS_HREF } from './rulings.js';
import { tradeOf, openCharge, openPast, openNext, statusMeanings } from './entry_details.js';
import { showCuts } from './contracts_table.js';

export function adjustmentWords(item) {
  if (item.category === 'Cut Penalty') return [item.playerName ?? 'Player not identified', item.cutDate ? `cut ${dayLabel(item.cutDate)}` : null].filter(Boolean).join(' · ');
  if (item.category === 'Traded Salary') return item.detail?.kind === 'three_team' ? 'Settled in a three-team trade' : 'Settled in a trade';
  if (item.category === 'FA Auction Fine') return item.detail ? `${NTH[item.detail.nth] ?? `${item.detail.nth}th`} missed nomination · ${dayLabel(item.detail.date)}` : 'Missed nomination';
  return item.category === 'Rounding' ? ROUNDING_WORDS : 'No reason recorded';
}
const sum = (list) => list.reduce((a, r) => a + (Number.isFinite(r.amount) ? r.amount : 0), 0), saved = (snapshot, id, total) => savedList(SAVED_ADJUSTMENTS, snapshot.season, id, total);
/** MFL's list names no contract and not always the other team. The kept copy has both, so an entry that is the same one, by player, day and amount, or by day and amount, gets them. */
const filled = (live, kept) => (kept ? { ...live, items: live.items.map((r) => { const same = kept.items.filter((k) => k.category === r.category && k.amount === r.amount && k.playerId === r.playerId && k.cutDate === r.cutDate && k.posted === r.posted); return same.length === 1 ? { ...r, was: r.was ?? same[0].was, detail: r.detail?.with ? r.detail : same[0].detail ?? r.detail } : r; }) } : live);
/** The live list when there is one; otherwise the list saved with this build, and only while its total is still MFL's. */
export const listedFor = (snapshot, id, total) => { const kept = saved(snapshot, id, total); if (!snapshot.adjustments) return kept?.agrees ? kept : null; const live = snapshot.adjustments.teams?.find((t) => t.franchiseId === id) ?? null; return live && filled(live, kept); };

/** Every team's entries, for a window that shows both sides of a trade. */
const entriesFor = (d) => (id) => { const t = allTeams(d.snapshot, SIM_FRANCHISES.map((f) => f.id)).find((x) => x.franchiseId === id), l = t && listedFor(d.snapshot, id, t.cap.adjustments); return l && l.total === t.cap.adjustments ? l.items : null; };

// ---------- the lines ----------
const TYPES = [['', 'Every type'], ['cut', 'Cut penalties'], ['trade', 'Traded salary'], ['fine', 'Commissioner penalties'], ['other', 'Rounding and other']];
const KIND = { 'Cut Penalty': 'cut', 'Traded Salary': 'trade', 'FA Auction Fine': 'fine', Rounding: 'other', Other: 'other', cut: 'cut', cuts: 'cut', trade: 'trade', fine: 'fine', round: 'other', credit: 'other' };
/** The team of that number that season: a past season belongs to whoever had the team then. */
const teamThen = (season, id) => pastTeamName({ season, franchiseId: id, name: DRAFT_BOOK?.teams?.[season] ? '-' : '' });
/** This season's lines for one team, from MFL's entries. team: said only when every team is listed. */
const partnerOf = (d, id, r) => { if (r.category !== 'Traded Salary') return null; if (r.detail?.with) return r.detail.with; const x = r.detail?.kind === 'three_team' ? null : tradeOf(movesOf(d.snapshot), id, r); return x ? (x.franchiseId === id ? x.partnerId : x.franchiseId) : null; };
const thisSeason = (d, id, list) => list.items.map((r) => ({ id, kind: KIND[r.category], amount: r.amount, day: r.cutDate ?? r.detail?.date ?? r.posted ?? null, type: WORDS[r.category], what: r.category === 'Cut Penalty' ? r.playerName ?? 'Player not identified' : partnerOf(d, id, r) ? `Trade with ${d.teamOf(partnerOf(d, id, r))}` : r.category === 'Traded Salary' ? adjustmentWords(r) : r.category === 'FA Auction Fine' && r.detail ? `${NTH[r.detail.nth] ?? `${r.detail.nth}th`} missed nomination` : adjustmentWords(r),
  note: r.category === 'Traded Salary' ? (r.amount > 0 ? 'Took on salary' : 'Sent salary') : null, open: (e) => openCharge(d, { team: id, r, season: d.team.season, items: list.items, entriesOf: entriesFor(d) }, e.currentTarget) }));
const earlier = (d, id, season) => { const team = teamThen(season, id) ?? 'Name not on record'; return (pastList(SAVED_ADJUSTMENTS, season, id)?.items ?? []).map((r) => ({ id, kind: KIND[r.kind] ?? 'other', amount: r.amount, day: r.posted, type: PAST_KINDS[r.kind], what: r.player ?? PAST_KINDS[r.kind], note: STATUS[r.status], open: (e) => openPast(d, { r, season, team }, e.currentTarget) })); };
const ahead = (d, mine) => (mine?.rows ?? []).map((x) => { const label = x.playerName ?? (x.kind === 'FA Auction Fine' ? `${x.nth ? `${NTH[x.nth] ?? `${x.nth}th`} missed` : 'Missed'} nomination` : x.label || 'Not recorded'), at = Date.parse(x.date ?? ''); return { id: d.me, kind: KIND[x.kind] ?? 'other', amount: x.amount, day: Number.isNaN(at) ? null : x.date.length === 10 ? x.date : easternDay(at / 1000), type: WORDS[x.kind] ?? 'Other', what: label, note: x.open || null, open: (e) => openNext(d, { x, label, season: d.next }, e.currentTarget) }; });

function Ledger(d, rows, { season, whole, nameOf, filtered, soFar }) {
  const list = [...rows].sort((a, b) => String(b.day ?? '').localeCompare(String(a.day ?? ''))), charges = list.filter((r) => r.amount > 0), credits = list.filter((r) => r.amount < 0), gap = list.some((r) => !Number.isFinite(r.amount));
  const head = ['Happened', ...(whole ? ['Team'] : []), 'Counts on', 'Type', 'What'].map((x) => [x, 'l']), cell = (r, on) => (!Number.isFinite(r.amount) ? on ? 'Not known' : '' : on === r.amount > 0 && r.amount !== 0 ? usd(Math.abs(r.amount)) : r.amount === 0 && on ? usd(0) : '');
  return table(`Charges and credits on the ${season} cap`, [...head, 'Charge', 'Credit'], [...list.map((r) => [r.day ? dayLabel(r.day) : 'Not recorded', ...(whole ? [nameOf(r.id)] : []), `${season} cap`, r.type, h('span', null, h('button', { type: 'button', class: 'fo-nm', on: { click: r.open } }, r.what), r.note ? small(` ${r.note}`) : null), cell(r, true), cell(r, false)]),
    { class: 'fo-total', cells: [`${filtered ? 'These entries' : `Total on the ${season} cap`}: ${usd(sum(list))}${gap || soFar ? ' so far' : ''}`, ...(whole ? [''] : []), '', '', '', charges.length ? usd(sum(charges)) : '', credits.length ? usd(-sum(credits)) : ''] }], { cls: `lg-t${whole ? ' has-team' : ''}` });
}
/** The five figures above the lines. Every one is a sum of MFL's own entries, so none is shown when those can't be listed. */
function Figures(rows, { season, total, note, none = 'None in MFL’s entries' }) {
  const of = (k) => rows.filter((r) => r.kind === k), fig = (label, value, about) => h('div', null, h('span', null, label), h('b', null, value), small(about)), cut = of('cut'), trade = of('trade'), fine = of('fine'), other = of('other'), open = other.filter((r) => r.what === 'No reason recorded').length;
  return h('div', { class: 'lg-figs' }, fig('Cut penalties', usd(sum(cut)), cut.length ? plural(cut.length, 'entry', 'entries') : none), fig('Traded salary', usd(sum(trade)), trade.length ? plural(trade.length, 'entry', 'entries') : none), fig('Commissioner penalties', usd(sum(fine)), fine.length ? plural(fine.length, 'entry', 'entries') : none),
    fig('Rounding and other', usd(sum(other)), open ? `${plural(open, 'entry', 'entries')} with no reason recorded` : other.length ? plural(other.length, 'entry', 'entries') : none), fig(`Total on the ${season} cap`, total === null ? 'Not known' : usd(total), note));
}
const only = (rows, adj) => { const q = adj.find.trim().toLowerCase(); return rows.filter((r) => (!adj.type || r.kind === adj.type) && (!q || `${r.what} ${r.type}`.toLowerCase().includes(q))); };
function show(d, adj, rows, { season, total, note, whole = false, nameOf = d.teamOf, foot = null, none, soFar }) {
  const list = only(rows, adj), filtered = list.length !== rows.length;
  return [Figures(rows, { season, total, note, none }), list.length ? Ledger(d, list, { season, whole, nameOf, filtered, soFar }) : h('p', { role: 'status', class: 'lg-none' }, rows.length ? 'Nothing matches. ' : none ? `Nothing is charged to the ${season} cap.` : `MFL’s list has nothing for the ${season} cap.`, rows.length ? button('Clear', () => { Object.assign(adj, { type: '', find: '' }); d.draw(); }, { variant: 'sm' }) : null), foot];
}
const roomWords = (t, d) => (d.over || t.cap.room == null ? '' : ` Room left: ${usd(t.cap.room)}`);

/** Every team's total beside the lines, each name opening that team. */
const ByTeam = (d, adj, season, rows, totals, nameOf) => table(`Every team’s ${season} adjustments`, [['Team', 'l'], 'Cut penalties', 'Traded salary', 'Commissioner', 'Rounding and other', `${season} total`], SIM_FRANCHISES.map((f) => { const own = rows.filter((r) => r.id === f.id), of = (k) => { const l = own.filter((r) => r.kind === k); return l.length ? usd(sum(l)) : '–'; };
  return { class: f.id === d.me ? 'is-mine' : null, cells: [h('button', { type: 'button', class: 'fo-nm', 'data-fk': `lg-${f.id}`, on: { click: () => { adj.team = f.id; d.draw(); } } }, nameOf(f.id)), of('cut'), of('trade'), of('fine'), of('other'), h('b', null, totals.get(f.id) == null ? 'Not known' : usd(totals.get(f.id)))] }; }), { stack: true });
function Now(d, adj) {
  const { season } = d.team, teams = allTeams(d.snapshot, SIM_FRANCHISES.map((f) => f.id));
  if (!adj.team) {
    const lists = teams.map((t) => [t, listedFor(d.snapshot, t.franchiseId, t.cap.adjustments)]).map(([t, l]) => [t, l && l.total === t.cap.adjustments ? l : null]), rows = lists.flatMap(([t, l]) => (l ? thisSeason(d, t.franchiseId, l) : [])), missing = lists.filter(([, l]) => !l).length, totals = new Map(teams.map((t) => [t.franchiseId, t.cap.adjustments]));
    return [ByTeam(d, adj, season, rows, totals, d.teamOf), missing ? h('p', { class: 'muted' }, `The separate entries aren’t available here for ${missing === lists.length ? 'any team' : plural(missing, 'team')}, so only their totals show.`) : null, rows.length ? show(d, adj, rows, { season, total: sum(rows), note: missing ? 'Only the teams listed' : 'All 12 teams, matches MFL', whole: true }) : null, OwedPicks(d)];
  }
  const t = teams.find((x) => x.franchiseId === adj.team), list = listedFor(d.snapshot, adj.team, t.cap.adjustments), total = t.cap.adjustments;
  if (!list || list.total !== total) return [h('div', { class: 'lg-figs' }, h('div', null, h('span', null, `Total on the ${season} cap`), h('b', null, total === null ? 'Not known' : usd(total)), small(total === null ? '' : `From MFL.${roomWords(t, d)}`))),
    StatePanel({ kind: 'unavailable', title: list ? 'The entries don’t add up to MFL’s total' : 'The separate entries aren’t available here yet', body: list ? 'They are hidden until they match.' : 'The total is MFL’s salary total for the team, less its salaries. MFL lists each entry.' })];
  return show(d, adj, thisSeason(d, adj.team, list), { season, total, note: `Matches MFL.${roomWords(t, d)}`, foot: h('p', { class: 'muted cap' }, `Press an entry for what is behind it.${list.savedOn ? ` MFL’s entries were read ${dayLabel(list.savedOn)}.` : ''}`) });
}
function Past(d, adj) {
  const { season } = adj, name = (id) => teamThen(season, id) ?? 'Name not on record', foot = [h('p', { class: 'muted cap' }, STATUS_RULE, ' From MFL’s own list. The day shown is the day an entry was posted.'), h('details', { class: 'fo-how' }, h('summary', null, 'What the three words mean'), statusMeanings()), h('p', { class: 'muted cap' }, `Lineup rulings from ${season} aren’t on record here. That doesn’t mean there were none.`)];
  if (!adj.team) { const rows = SIM_FRANCHISES.flatMap((f) => earlier(d, f.id, season)); return [ByTeam(d, adj, season, rows, new Map(SIM_FRANCHISES.map((f) => [f.id, pastList(SAVED_ADJUSTMENTS, season, f.id).total])), name), show(d, adj, rows, { season, total: sum(rows), note: 'All 12 teams', whole: true, nameOf: name, foot })]; }
  const rows = earlier(d, adj.team, season); return [h('p', { class: 'muted cap' }, `This team was ${name(adj.team) === 'Name not on record' ? 'under a name that isn’t on record here' : name(adj.team)} in ${season}.`), show(d, adj, rows, { season, total: sum(rows), note: 'From MFL’s list', foot })];
}
/** Next season's cap: the league's own list when it can be read, otherwise the cuts that lead to it. The league shows each owner only their own. */
function Next(d, adj) {
  const { next, team } = d, box = h('div'); if (adj.team !== d.me) return [StatePanel({ kind: 'unavailable', title: `${adj.team ? d.teamOf(adj.team) : 'Every team'}: not shown here`, body: `The league shows each owner only their own ${next} charges for now.` })];
  const fill = () => { const mine = chargesFor(d.me, next); box.replaceChildren(...(mine ? [NextLines(d, adj, mine)] : NotRead(d)).flat(5).filter(Boolean)); }; fill(); askLeague(d.me, 'nextSeason', {}, fill);
  return [box, h('p', { class: 'muted cap' }, `Cuts since the ${team.season} auction began count against ${next}. Nothing is charged to ${next + 1} or later yet.`)];
}
function NextLines(d, adj, mine) {
  const { next } = d, rows = ahead(d, mine), known = Number.isFinite(mine.total), settled = known && mine.complete && !mine.waiting, names = mine.unpriced ?? [], held = mine.held ?? [];
  return [rows.length || (known && settled) ? show(d, adj, rows, { season: next, soFar: !settled, none: settled ? 'None on record' : 'None so far', total: known ? mine.total : null, note: !known ? 'Total not known' : settled ? `Rounds to ${usd(Math.floor((mine.total + ROUNDS_TO / 2) / ROUNDS_TO) * ROUNDS_TO)} at the auction` : 'So far' }) : h('p', null, 'Total not known.'),
    held.length ? table(`On record for ${next}, not in this total`, [['Charge', 'l'], ['Why it isn’t counted', 'l'], 'Amount'], held.map((x) => [x.label || 'Not recorded', x.why ? x.why[0].toUpperCase() + x.why.slice(1) : 'Not checked yet', Number.isFinite(x.amount) ? usd(x.amount) : 'Not known']), { stack: true }) : null,
    names.length ? h('p', { class: 'muted' }, `Not priced yet, so not in this total: ${names.join(', ')}.`) : !settled && !held.length ? h('p', { class: 'muted' }, 'More may be added: not every charge has been worked out.') : null];
}
function NotRead(d) {
  const { next, team } = d, cuts = cutsAhead(d.snapshot, d.me, easternDay), names = [...new Set((cuts ?? []).map((c) => c.name).filter(Boolean))].sort();
  if (cuts === null) return [StatePanel({ kind: 'unavailable', title: 'Not available here yet', body: `A cut made since the ${team.season} auction is charged to ${next}.` })];
  return [h('p', null, h('strong', null, 'Total not known. '), cuts.length ? `${ownOr(d.me, 'You have', 'This team has')} made ${plural(cuts.length, 'cut')} since the ${team.season} auction began. Their penalties are charged to ${next}; small one-year contracts cost nothing. The amounts aren’t available here yet, so the ${next} room is shown as the most it could be.` : `${ownOr(d.me, 'You have', 'This team has')} made no cuts since the ${team.season} auction began.`, ` Traded salary and fines for ${next} aren’t available here yet.`),
    names.length ? h('details', { class: 'fo-cuts' }, h('summary', null, ownOr(d.me, 'Players you cut', 'Players this team cut')), h('p', { class: 'muted' }, names.join(', '))) : null];
}

// ---------- what is still owed ----------
function Owed(d, adj) {
  const since = () => cutsAhead(d.snapshot, d.me, easternDay), { next, team } = d;
  const open = h('div'), fill = () => { const mine = chargesFor(d.me, next), cuts = mine ? null : since(), known = Number.isFinite(mine?.total); open.replaceChildren(...[mine ? (known ? `${usd(mine.total)} charged${mine.complete && !mine.waiting ? '' : ' so far'}. ` : 'Total not known. ') : `Total not known here. ${cuts === null ? '' : `${plural(cuts.length, 'cut')} since the ${team.season} auction began. `}`, button(`Open the ${next} cap`, () => { Object.assign(adj, { season: next, team: d.me, type: '', find: '' }); d.draw(); }, { variant: 'sm', fk: 'lg-next' }), mine?.unpriced?.length ? h('p', { class: 'muted' }, `Not priced yet, so not in this total: ${mine.unpriced.join(', ')}.`) : null].filter(Boolean)); };
  fill(); askLeague(d.me, 'nextSeason', {}, fill); const { rulings, picks } = LineupStanding(d), row = (what, ...x) => h('div', null, h('dt', null, what), h('dd', null, x));
  return h('section', { class: 'lg-owed' }, H('Outstanding obligations', small(d.teamOf(d.me))), h('dl', { class: 'fo-facts' }, next === team.season ? null : row(`${next} cap`, open), row('Lineup rulings', rulings), row('Picks owed', picks), row(`${next} picks`, OwnPicks(d))), h('p', { class: 'muted cap' }, Go('The penalty ladder, and every posted ruling, in Rules & Help', RULINGS_HREF())));
}
/** The season before this one as it stood when contracts rolled over: the same ledger, read from last season's own books. null before the first turn. */
export function lastBooks(d) { const before = lastConfirmed(d.snapshot); return before ? Object.create(d, { snapshot: { value: before }, team: { value: officeTeam(before, d.me) }, over: { value: true } }) : null; }
/** Every season the ledger can show, newest first: next season's, this one, last season's after a turn, and the earlier ones kept with this version. */
export const ledgerSeasons = (d) => { const now = d.team.season, last = lastConfirmed(d.snapshot)?.season ?? null; return [...new Set([d.next, now, ...(last ? [last] : []), ...pastSeasons(SAVED_ADJUSTMENTS).filter((y) => y < now)])].sort((a, b) => b - a); };
const start = (d) => ({ season: d.team.season, team: d.me, type: '', find: '' });
export function AdjustmentsTab(d) {
  const now = d.team.season, seasons = ledgerSeasons(d), last = lastBooks(d), adj = d.view.adj ??= start(d), body = h('div', { class: 'lg-body' }); if (!seasons.includes(adj.season)) adj.season = now;
  const set = (change) => { Object.assign(adj, change); d.draw(); }, draw = () => body.replaceChildren(...[adj.season === now ? Now(d, adj) : adj.season === d.next ? Next(d, adj) : adj.season === last?.team.season ? Now(last, adj) : Past(d, adj)].flat(5).filter(Boolean));
  draw();
  return [h('div', { class: 'tbar lg-bar' }, select('fo-adj-season', 'Season', seasons.map((y) => [String(y), `${y} cap`]), String(adj.season), (v) => set({ season: Number(v) })), select('fo-adj-team', 'Franchise', [['', 'Every team'], ...SIM_FRANCHISES.map((f) => [f.id, f.name])], adj.team, (v) => set({ team: v })), select('fo-adj-type', 'Type', TYPES, adj.type, (v) => { adj.type = v; draw(); }),
    h('input', { class: 'field', type: 'search', id: 'fo-adj-find', placeholder: 'Find a player or trade', 'aria-label': 'Find a player or a trade in the entries', value: adj.find, on: { input: (e) => { adj.find = e.target.value; draw(); } } }), button('What each cut would cost', () => { showCuts(d); location.hash = sectionHref(AREA, 'Roster'); }, { variant: 'fo-end' })),
  body, Owed(d, adj)];
}
