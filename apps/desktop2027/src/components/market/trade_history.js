// History, as approved: completed trades this season from MFL's transaction log, what each side gave, and this owner's finished three-team trades.
import {viewState} from '../../core/view_state.js';
import { h } from '../../lib/dom.js';
import { Button } from '../controls/controls.js';
import { sectionHref } from '../kit/kit.js';
import { DataTable } from '../table/table.js';
import { liveRead, session } from '../kit/act.js';
import { franchiseById, SIM_FRANCHISES } from '../../data/sim_franchises.js';
import { dateLabel, timeLabel, moneyExact, plural } from '../../format/index.js';
import { csvText } from '../../screens/statistics.js';
import { saveFile } from '../draft/bits.js';
import { seenBy, pickLabel } from '../standings/transactions_verified.js';
import { ThreeCard } from './trade_offers.js';
import { nameOf } from './trade_parts.js';
import { Chip, Status, Dim, Help, Stack } from './bits.js';

const SIZE = 15;
/** Every trade in the log, newest first, read from `who`'s side when one team is asked for. */
export const tradesOf = (transactions, who = null) => (transactions?.rows ?? []).filter((r) => r.kind === 'trade' && (!who || r.franchiseId === who || r.partnerId === who)).map((r) => (who ? seenBy(r, who) : r));
/** Traded salary in a trade: the amount and how sure it is. MFL's own record of the trade is what verifies it; a missing amount is never $0. */
export function salarySaid(ref) { const v = ref.length > 1 ? Number(ref.slice(1)) : NaN; return !Number.isFinite(v) ? ['Amount not verified', 'warn', null] : [v === 0 ? `Verified ${moneyExact(0)}` : 'Verified amount', 'ok', v]; }

export function History({ snapshot, index, me, words, aside }) {
  const kept = viewState('market:trade-history', { who: '', kind: '', shown: SIZE }); let { who, kind, shown } = kept.now; const host = h('div', { class: 'fo-results' }), title = h('h3', { class: 'mk-h', id: 'trade-history' }), more = h('div', { class: 'player-more' }), three = h('div'); aside?.replaceChildren('Read from MFL’s transaction log');
  const menu = (id, label, options, go, now) => h('label', { class: 'mk-chip mk-chip-menu', for: id }, h('span', { class: 'mk-chip-k' }, label), h('select', { id, on: { change: (e) => { go(e.target.value); shown = SIZE; draw(); } } }, options.map(([v, t]) => h('option', { value: v, selected: v === now }, t))));
  const has = (r, c) => [...r.added, ...r.removed].some((x) => (c === 'f' ? x[0] === 'f' || x[0] === 'd' : x[0] === c)), chosen = () => tradesOf(snapshot.transactions, who || null).filter((r) => !kind || has(r, kind));
  const item = (r) => { if (r[0] === 'f') return h('div', null, pickLabel(r).replace(' (', ' (originally ')); if (r[0] !== 'm') return h('div', null, words.item(r, { pay: false, injury: false })); const [said, tone, v] = salarySaid(r); return h('div', null, 'Traded salary ', v ? [h('span', { class: 'num' }, moneyExact(v)), ' '] : null, Status(said, tone)); };
  const side = (id, refs) => [Dim(nameOf(id)), refs.length ? refs.map(item) : h('div', { class: 'muted' }, 'Nothing listed')];
  const save = Button({ label: 'Export', onClick: () => { const text = (refs) => refs.map((r) => words.ref(r)).join('; ') || 'Nothing listed'; saveFile(`ups-trades-${index.season}-${snapshot.snapshotDate}.csv`, csvText([['UPS trades', index.season], ['When', 'One side', 'Gave', 'The other side', 'Gave', 'Status'], ...chosen().map((r) => [`${dateLabel(r.at * 1000)}, ${timeLabel(r.at * 1000)}`, franchiseById(r.franchiseId)?.name, text(r.removed), franchiseById(r.partnerId)?.name, text(r.added), 'Completed'])])); } });
  function draw(focus) {
    kept.put({ who, kind, shown });
    const all = chosen(), rows = all.slice(0, shown), [a, b] = all.length ? [dateLabel(all.at(-1).at * 1000), dateLabel(all[0].at * 1000)] : [];
    title.replaceChildren(plural(all.length, 'completed trade'), ' ', h('span', { class: 'mk-h-m' }, all.length ? (a === b ? a : `${a} to ${b}`) : String(index.season)), ' ', Chip('actual'));
    host.replaceChildren(rows.length ? DataTable({ caption: 'Completed trades', tableClass: 'dt-text mk-history', rows, mineKey: (r) => !who && (r.franchiseId === me || r.partnerId === me), columns: Stack('Trades, latest first', [{ key: 'when', label: 'When', id0: true, render: (r) => h('span', { class: 'mk-nw' }, dateLabel(r.at * 1000), Dim(timeLabel(r.at * 1000))) },
      { key: 'one', label: who ? `${nameOf(who)} gave` : 'One side gave', render: (r) => side(r.franchiseId, r.removed) }, { key: 'two', label: 'The other side gave', render: (r) => side(r.partnerId, r.added) }, { key: 'receipt', label: 'Receipt', render: (r) => [Status('Completed', 'ok'), Dim(r.byCommissioner ? 'entered by the commissioner' : 'on MFL’s transaction log')] }]) }) : h('p', { class: 'muted' }, 'No completed trades match.'));
    more.replaceChildren(...(all.length > rows.length ? [Button({ label: `Show ${Math.min(SIZE, all.length - rows.length)} more`, onClick: () => { const from = shown; shown += SIZE; draw(from); } })] : [])); if (focus !== undefined) host.querySelectorAll('tbody tr')[focus]?.querySelector('button')?.focus();
  }
  draw();
  if (session().signedIn && session().fid === me) liveRead('threeTeam').then((r) => { const over = r?.data?.trades.filter((t) => t.over) ?? []; if (over.length) three.replaceChildren(h('h4', null, `Your finished three-team trades (${over.length})`), h('ul', { class: 'market-offer-list' }, over.map((t) => ThreeCard(t, { me, words }, { act: false })))); });
  return [h('div', { class: 'mk-chips' }, h('span', { class: 'mk-chip is-fact' }, h('span', { class: 'mk-chip-k' }, 'Season'), String(index.season)), menu('trade-history-team', 'Franchise', [['', 'All'], ...SIM_FRANCHISES.map((f) => [f.id, f.id === me ? `${f.name} (yours)` : f.name])], (v) => { who = v; }, who), menu('trade-history-kind', 'Kind', [['', 'Every trade'], ['f', 'With picks'], ['m', 'With traded salary']], (v) => { kind = v; }, kind), h('span', { class: 'mk-gap' }), save),
    h('section', { 'aria-labelledby': 'trade-history' }, h('div', { role: 'status' }, title), host, more), three,
    h('div', { class: 'mk-foot' }, h('strong', null, 'Traded salary'), Status('Verified amount', 'ok'), Status(`Verified ${moneyExact(0)}`, 'ok'), Status('Amount not verified', 'warn'), Status('Not available'), h('span', { class: 'mk-dim' }, `A missing amount is never shown as ${moneyExact(0)}.`), Help(['Verified amount: MFL’s own record of the trade has it. Amount not verified: the trade had traded salary and the record has no amount. Not available: the record can’t be read.', 'MFL records a three-team trade as separate trades between two teams, so it shows here as more than one line.', 'Earlier seasons aren’t here yet.'])),
    h('p', { class: 'mk-dim' }, 'Extensions made before a trade, and what traded salary did to the cap, are in ', h('a', { class: 'ulink', href: sectionHref('front-office', 'Activity & History') }, 'Front Office, Activity & History'), '.')];
}
