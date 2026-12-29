// Results, as approved. My results: this team's wins with the drop that went with each and its penalty, and the owner's own bids that didn't win, from this
// browser's private history. League results: every winning bid and completed add, by run. Other teams' losing bids are never shown.
import {viewState} from '../../core/view_state.js';
import { h } from '../../lib/dom.js';
import { DataTable } from '../table/table.js';
import { Button } from '../controls/controls.js';
import { franchiseById, SIM_FRANCHISES } from '../../data/sim_franchises.js';
import { playerIndex, playerName, matchesPlayer } from '../../data/player_index.js';
import { marketResults, runsOf, dropCharge, notWon, salaryWhenAdded } from '../../data/market_results.js';
import { pastBids } from '../../data/bid_history.js';
import { ADD_SALARY } from './add.js';
import { capRoom } from '../../data/cap_room.js';
import { nowOr } from '../../data/today.js';
import { moneyExact, dateLabel, timeLabel, POSITIONS, plural } from '../../format/index.js';
import { csvText } from '../../screens/statistics.js';
import { saveFile } from '../draft/bits.js';
import { toggles } from '../player/browse.js';
import { askLeague, canStart, session } from '../kit/act.js';
import { whose } from '../../core/whose.js';
import { chargesFor } from '../front_office/league_facts.js';
import { wordsFor, team, none } from './trade_parts.js';
import { Chip, Status, Notice, Facts, Dim, Help, Head, Stack } from './bits.js';
import { seenBids } from './bid_drafts.js';
import { ownOr, your } from '../kit/own.js';

const SIZE = 50, LATEST = 5, day = (at) => dateLabel(at * 1000), stamp = (at) => `${day(at)}, ${timeLabel(at * 1000)}`, runWords = (at) => stamp(at).replace(':00', '').replace(' ET', '');
const span = (rows) => { const [a, b] = [day(rows.at(-1).at), day(rows[0].at)]; return a === b ? a : `${a} to ${b}`; };

export function MarketResults(snapshot, me) {
  const index = playerIndex(snapshot), words = wordsFor({ snapshot, index }), all = marketResults(snapshot.transactions), host = h('div', { class: 'market-results' }), x = { snapshot, me, index, words, all, season: index.season, day };
  const kept = viewState(`market:results-view:${me}`, { view: 'mine', every: false }), draw = (view, run) => { kept.put({ view, every: run === null }); host.replaceChildren(...(view === 'league' ? League(x, run) : Mine(x, () => { views.set('league'); draw('league', null); }))); };
  const views = toggles('Results', [['mine', ownOr(me, 'My results', 'This team’s results')], ['league', 'League results']], kept.now.view, (v) => draw(v)); draw(kept.now.view, kept.now.every ? null : undefined);
  return [h('div', { class: 'mk-subrow' }, views.node), host];
}
const people = (words, refs, nobody) => (refs.length ? h('span', { class: 'market-people' }, refs.map((r) => words.item(r, { pay: false, injury: false }))) : none(nobody));

function Mine({ snapshot, me, index, words, all, season }) {
  const wins = all.filter((r) => r.kind === 'blindBid' && r.franchiseId === me), adds = all.filter((r) => r.kind === 'freeAgent' && r.franchiseId === me), own = canStart(me) && session().signedIn, may = own || whose() === null;
  const kept = viewState(`market:wins:${me}`, { every: false }); let { every } = kept.now; const list = h('div', { class: 'fo-results' }), side = h('span', { class: 'mk-h-m' }), last = wins.length ? wins.filter((r) => r.at === wins[0].at) : [];
  const more = h('button', { type: 'button', class: 'mk-link', hidden: wins.length <= LATEST || null, on: { click: () => { every = !every; draw(); } } });
  const penalty = (r) => { const c = dropCharge(r, { charges: chargesFor(me, season + 1), season: season + 1, nameOf: words.who }); return c.state === 'none' ? none('–') : c.state === 'charged' ? [moneyExact(c.amount), Dim(`in ${c.season}`)] : c.state === 'unpriced' ? [none('Not priced yet'), Dim(`charged in ${c.season}`)] : Chip('unverified'); };
  const paid = (r, ref) => { const v = ref[0] === 'p' ? salaryWhenAdded(snapshot.transactions?.rows, ref.slice(1), me, r.at) : null; return v ? v.amount ?? ADD_SALARY : null; };
  const dropped = (r) => (!r.removed.length ? none('None (open spot)') : h('span', { class: 'market-people' }, r.removed.map((x) => { const v = paid(r, x); return h('span', null, words.item(x, { pay: false, injury: false }), v === null ? Dim('Salary not verified') : Dim(`${moneyExact(v)} when added`)); })));
  function draw() {
    kept.put({ every });
    const rows = every ? wins : wins.slice(0, LATEST); more.textContent = every ? `Show the latest ${LATEST}` : `Show all ${season}`;
    side.textContent = rows.length ? `MFL transactions · ${every ? `all ${rows.length}` : rows.length < LATEST ? plural(rows.length, 'win') : `the latest ${LATEST}`}, ${span(rows)}` : 'MFL transactions';
    list.replaceChildren(rows.length ? DataTable({ caption: your(me, 'Your winning bids'), tableClass: 'dt-text market-ledger mk-wins', rows, mineKey: () => true, columns: Stack(your(me, 'Your wins, latest first'), [{ key: 'run', label: 'Run', render: (r) => h('span', { class: 'mk-nw' }, runWords(r.at)) }, { key: 'state', label: 'Status', render: () => Status('Won', 'ok') }, { key: 'player', label: 'Player', id0: true, render: (r) => people(words, r.added, 'Not recorded') },
      { key: 'amount', label: 'Winning bid', sub: `${season} salary when won`, num: true, render: (r) => (r.amount === null ? none('Not recorded') : h('strong', null, moneyExact(r.amount))) }, { key: 'dropped', label: 'Dropped', render: dropped },
      { key: 'penalty', label: 'Drop penalty', sub: 'Front Office record', render: penalty }, { key: 'why', label: 'Explanation', render: () => Status('Confirmed', 'ok') }], 3) }) : h('p', { class: 'muted' }, `No winning bids in ${season}.`));
  }
  draw(); askLeague(me, 'nextSeason', {}, draw);
  const now = nowOr(Date.parse(`${snapshot.snapshotDate}T16:00:00Z`)) / 1000, through = Math.floor((snapshot.live?.moves ?? Date.parse(snapshot.sourceCommitUtc)) / 1000);
  const seen = may ? pastBids(seenBids(me), { moves: snapshot.transactions?.rows ?? null, franchiseId: me, now, through }) : [], lost = notWon(seen), spent = last.reduce((n, r) => (n === null || r.amount === null ? null : n + r.amount), 0);
  const outs = last.flatMap((r) => r.removed.map((x) => paid(r, x))), proved = outs.filter((v) => v !== null), out = proved.reduce((n, v) => n + v, 0), { room } = capRoom({ snapshot, franchiseId: me }), open = outs.length - proved.length;
  const left = () => (!outs.length ? 'Nobody was dropped.' : !proved.length ? `The salary of ${plural(open, 'dropped player')} isn’t verified.` : `${moneyExact(out)} out, from ${plural(proved.length, 'dropped player')} at the salary when added.${open ? ` ${open} more isn’t verified.` : ''}`);
  return [h('section', { 'aria-labelledby': 'mk-wins' }, h('div', { class: 'mk-results-head' }, h('h3', { class: 'mk-h', id: 'mk-wins' }, your(me, 'Your winning bids'), ' ', side, ' ', Chip('actual')), more), list,
    last.length ? h('p', { class: 'mk-dim' }, `${day(last[0].at)} run: ${last.length} won${spent === null ? '' : `, ${moneyExact(spent)} in bids`}. ${left()} Confirmed ${season} room now: ${room === null ? 'not known' : moneyExact(room)}.`) : null, last.length ? h('p', { class: 'mk-dim' }, 'Penalties come from Front Office records and are never guessed.') : null, adds.length ? h('p', { class: 'mk-dim' }, `${plural(adds.length, 'first-come add')} this season, listed in League results.`) : null),
  h('div', { class: 'mk-two' }, !may ? h('section', { 'aria-labelledby': 'mk-lost' }, h('h3', { class: 'mk-h', id: 'mk-lost' }, 'Bids that didn’t win'), h('p', { class: 'mk-dim' }, 'Private to each owner. Sign in to see your own.')) : h('section', { 'aria-labelledby': 'mk-lost' }, h('h3', { class: 'mk-h', id: 'mk-lost' }, 'Your bids: Not won'),
    lost.length ? h('ul', { class: 'mk-as2 mk-blk-rows' }, lost.map((b) => h('li', null, h('div', { class: 'mk-who' }, words.item(`p${b.add}`, { pay: false, injury: false }), h('span', { class: 'mk-dim' }, `${moneyExact(b.amount)} · group ${b.group} · ${runWords(b.run)}`)), h('span', { class: 'mk-d' }, b.why === 'inferred' ? 'you already won a player in this group' : ''), b.why === 'inferred' ? Status('Inferred', 'info') : Status('Unknown'))))
      : Notice('sample', 'Kept only in this browser’s private history. ', seen.length ? 'None of the bids kept here is known to have lost.' : ['Nothing is stored in this browser, so this reads ', Chip('unverified'), ', not “none”.']), h('p', { class: 'mk-dim' }, 'Other teams’ losing bids are never shown.')),
  h('section', { 'aria-labelledby': 'mk-why' }, h('div', { class: 'mk-foot' }, h('h3', { class: 'mk-h', id: 'mk-why' }, 'Explanations'), Help(['MFL says who won and for how much. It doesn’t say why a bid lost.', 'A drop penalty shows only when the league’s own list for next season has that drop. Not verified never means there is no penalty.', 'Your own bids are kept in this browser when it reads them before a run. Bids made elsewhere and never opened here aren’t in it.'])),
    Facts([[Status('Confirmed', 'ok'), 'An MFL record proves it, such as your award.'], [Status('Inferred', 'info'), 'Told from your own browser history, such as “you already won a player in this group”.'], [Status('Unknown'), 'Anything else. Another team winning isn’t proof of why your bid didn’t.']])))];
}

function League({ snapshot, me, index, words, all, season }, asked) {
  const runs = runsOf(all), COLUMNS = [['when', 'When'], ['dropped', 'Dropped'], ['method', 'Method']], kept = viewState(`market:results:${me}:${asked ?? ''}`, { show: new Set(['dropped', 'method']), shown: SIZE, f: { run: asked === null ? '' : String(runs[0]?.at ?? ''), kind: asked === null ? 'all' : runs.length ? 'blindBid' : 'freeAgent', pos: '', who: asked === null ? me : '', query: '' } }), { f, show } = kept.now; let shown = kept.now.shown;
  const list = h('div', { class: 'fo-results' }), title = h('h3', { class: 'mk-h', id: 'mk-league', tabindex: '-1' }), more = h('div', { class: 'player-more' });
  const menu = (id, label, options, key) => { const node = h('select', { id, on: { change: (e) => { f[key] = e.target.value; if (key === 'run' && f.run) f.kind = 'blindBid'; shown = SIZE; draw(); } } }, options.map(([v, t]) => h('option', { value: v }, t))); return { node, key, box: h('label', { class: 'mk-chip mk-chip-menu', for: id }, h('span', { class: 'mk-chip-k' }, label), node) }; };
  const menus = [menu('market-results-run', 'Run', [['', 'Every date'], ...runs.map((r) => [String(r.at), stamp(r.at)])], 'run'), menu('market-results-pos', 'Position', [['', 'All'], ...POSITIONS.map((p) => [p, p])], 'pos'), menu('market-results-team', 'Franchise', [['', 'All'], ...SIM_FRANCHISES.map((t) => [t.id, t.name])], 'who')];
  // a run is blind bids only, so asking for first-come adds goes to every date
  const kinds = [['all', 'All'], ['blindBid', 'Blind bid'], ['freeAgent', 'First-come']].map(([k, t]) => h('button', { type: 'button', class: 'mk-chip', dataset: { kind: k }, on: { click: () => { f.kind = k; if (k !== 'blindBid') f.run = ''; shown = SIZE; draw(); } } }, t));
  const search = h('input', { class: 'field', type: 'search', id: 'market-results-search', placeholder: 'Any player', value: f.query, 'aria-label': 'Player added or dropped', on: { input: (e) => { f.query = e.target.value.trim(); shown = SIZE; draw(); } } });
  const box = h('details', { class: 'fo-menu' }, h('summary', { class: 'mk-chip' }, 'Columns ▾'), h('div', { class: 'fo-menu-box', role: 'group', 'aria-label': 'Columns to show' }, COLUMNS.map(([k, t]) => h('label', { class: 'fo-tick' }, h('input', { type: 'checkbox', value: k, checked: show.has(k), on: { change: (e) => { if (e.target.checked) show.add(k); else show.delete(k); draw(); } } }), t))));
  const player = (r) => index.byId.get(r.slice(1)), named = (r, q) => { const p = player(r); return p ? matchesPlayer(p, q) : words.who(r.slice(1)).toLowerCase().includes(q.toLowerCase()); }, how = (r) => (r.kind === 'blindBid' ? 'Blind bid' : 'First-come');
  const chosen = () => all.filter((r) => (f.kind === 'all' || r.kind === f.kind) && (!f.run || String(r.at) === f.run) && (!f.who || r.franchiseId === f.who) && (!f.pos || r.added.some((a) => player(a)?.pos === f.pos)) && (!f.query || [...r.added, ...r.removed].some((a) => named(a, f.query))));
  const save = Button({ label: 'Export', onClick: () => { const rows = chosen(), text = (refs) => refs.map((r) => words.ref(r)).join('; '); saveFile(`ups-results-${season}-${snapshot.snapshotDate}.csv`, csvText([['UPS results', season, title.textContent], ['Franchise', 'Added', 'Winning bid', 'Dropped', 'Method', 'When'], ...rows.map((r) => [franchiseById(r.franchiseId)?.name, text(r.added), r.amount ?? (r.kind === 'blindBid' ? 'Not recorded' : 'No bid'), text(r.removed) || 'None', how(r), stamp(r.at)])])); } });
  function draw(from) {
    kept.put({ f, show, shown });
    const rows = chosen(), part = rows.slice(0, shown), n = rows.reduce((k, r) => k + r.added.length, 0), teams = new Set(rows.map((r) => r.franchiseId)).size, bids = f.kind === 'blindBid'; menus.forEach((m) => { m.node.value = f[m.key]; }); kinds.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kind === f.kind)));
    title.replaceChildren(`${plural(n, 'player')} ${bids ? 'won' : 'added'} by ${plural(teams, 'franchise')} `, h('span', { class: 'mk-h-m' }, `${bids ? 'winning bids only' : 'winning bids and first-come adds'} · MFL transactions`), ' ', Chip('actual')); const when = show.has('when') || !f.run;
    list.replaceChildren(part.length ? DataTable({ caption: 'Completed bids and adds', tableClass: 'dt-text market-ledger', rows: part, mineKey: (r) => r.franchiseId === me, columns: Stack('Moves, latest first', [{ key: 'team', label: 'Franchise', render: (r) => team(r.franchiseId) }, { key: 'added', label: 'Added', id0: true, render: (r) => people(words, r.added, 'Not recorded') },
      { key: 'amount', label: 'Winning bid', sub: `${season} salary when won`, num: true, render: (r) => (r.amount === null ? none(r.kind === 'blindBid' ? 'Not recorded' : 'No bid') : h('strong', null, moneyExact(r.amount))) }, show.has('dropped') ? { key: 'removed', label: 'Dropped', render: (r) => people(words, r.removed, 'None') } : null, show.has('method') ? { key: 'how', label: 'Method', render: (r) => none(how(r)) } : null, when ? { key: 'at', label: 'When', render: (r) => h('span', { class: 'mk-nw' }, stamp(r.at)) } : null].filter(Boolean), 2) }) : h('p', { class: 'muted' }, 'No completed moves match.'));
    more.replaceChildren(...(rows.length > part.length ? [Button({ label: `Show ${Math.min(SIZE, rows.length - part.length)} more`, onClick: () => { const k = shown; shown += SIZE; draw(k); } })] : [])); if (Number.isInteger(from)) list.querySelectorAll('tbody tr')[from]?.querySelector('button')?.focus();
    earlier.replaceChildren(...runs.filter((r) => String(r.at) !== f.run).slice(0, LATEST).map((r) => h('div', null, h('dt', null, stamp(r.at)), h('dd', null, h('button', { type: 'button', class: 'mk-link', 'aria-label': `${plural(r.won, 'winning bid')}, ${stamp(r.at)}`, on: { click: () => { f.run = String(r.at); f.kind = 'blindBid'; shown = SIZE; draw(); title.focus(); } } }, plural(r.won, 'winning bid'), ' ▸'))))); }
  const earlier = h('dl', { class: 'mk-kv' }), won = all.filter((r) => r.kind === 'blindBid'); draw();
  return [h('div', { class: 'mk-chips' }, menus[0].box, kinds, menus[1].box, menus[2].box, search, h('span', { class: 'mk-gap' }), box, save), h('section', { 'aria-labelledby': 'mk-league' }, h('div', { role: 'status' }, title), list, more),
    h('div', { class: 'mk-two' }, runs.length ? h('section', { 'aria-labelledby': 'mk-runs' }, h('h3', { class: 'mk-h', id: 'mk-runs' }, 'Other runs'), earlier) : null, h('section', { 'aria-labelledby': 'mk-cover' }, h('h3', { class: 'mk-h', id: 'mk-cover' }, 'Coverage'), h('p', { class: 'mk-dim' }, won.length ? `${season}: ${plural(won.length, 'winning blind bid')} in ${plural(runs.length, 'run')}, ${span(won)}. ` : `No winning blind bids are recorded for ${season}. `, 'Earlier seasons aren’t here yet. Only winning bids are public.')))].filter(Boolean);
}
