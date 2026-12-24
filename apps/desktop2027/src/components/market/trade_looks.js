// Four ways to look at one trade: Financial, Validity, Competitive and Dynasty. Every number is asked of trade_core.js or trade_views.js.
// They say what the trade does. None of them says who wins it.
import { h } from '../../lib/dom.js';
import { DataTable } from '../table/table.js';
import { Money } from '../money/money.js';
import { rosterLimit } from '../../data/roster_limit.js';
import { effects, tradeWindow, isEmpty, legs, extensionOf, giverOf, THREE_YEAR_LIMIT } from '../../data/trade_core.js';
import { lineupBefore, laterYears } from '../../data/trade_views.js';
import { bioOf } from '../../data/player_stats.js';
import { LIMITS } from '../../data/restructure.js';
import { moneyExact } from '../../format/index.js';
import { weeksText } from '../standings/as_of.js';
import { liveRead } from '../kit/act.js';
import { nowOr } from '../../data/today.js';
import { nameOf, team, none } from './trade_parts.js';

export const LOOKS = Object.freeze([['financial', 'Financial'], ['validity', 'Validity'], ['competitive', 'Competitive'], ['dynasty', 'Dynasty']]);
const cards = (draft, make) => h('div', { class: `market-looks is-${draft.teams.length}` }, draft.teams.map((t) => h('section', { class: 'market-look' }, h('h4', null, team(t)), make(t))));

/** Salary by season, cap room, roster spots and the two contract limits for each team, before and after. */
export function Financial({ snapshot, draft }) {
  const window = tradeWindow(snapshot), all = effects(snapshot, draft, { ahead: window.ahead }), most = rosterLimit(snapshot), off = window.ahead === 1 || most.applies === false;
  return cards(draft, (t) => {
    const { years, why, over, roster, limits } = all[t], [now] = years, past = most.limit === null || off ? 0 : roster.after - most.limit;
    const cell = (y, key) => (y[key] === null ? none(/^room/.test(key) && y.year > years[1].year ? 'None yet' : 'Not known') : y[key] < 0 ? h('span', { class: 'num money' }, `−${moneyExact(-y[key])}`) : Money({ value: y[key] }));
    const rows = [['sent', 'Sends'], ['received', 'Gets'], ['before', 'Salary now'], ['after', 'Salary after'], ['roomBefore', 'Cap room now'], ['roomAfter', 'Cap room after']].map(([key, label]) => ({ key, label }));
    const limit = (name, key, most) => (limits && (limits.before[key] !== limits.after[key] || limits.after[key] > most) ? `${name}: ${limits.before[key]} now, ${limits.after[key]} after, limit ${most}.` : null);
    return [DataTable({ caption: `Salary and cap room for ${nameOf(t)}, before and after`, tableClass: 'market-trade-sums', rows, columns: [{ key: 'label', label: 'By season', id0: true }, ...years.map((y) => ({ key: `y${y.year}`, label: String(y.year), num: true, render: (r) => cell(y, r.key) }))] }),
      over ? h('p', { class: 'bid-error' }, `Over the ${now.year} cap by ${moneyExact(over.amount)}. ${over.applies === false ? 'The limit doesn’t apply right now.' : 'A trade can’t go through while any team is over.'}`) : null,
      why ? h('p', { class: 'muted' }, why) : null,
      h('p', { class: 'muted' }, `Active roster: ${roster.before} now, ${roster.after} after, ${off ? `limit ${most.hold}, which doesn’t apply in the off-season` : most.limit === null ? 'limit not confirmed' : `limit ${most.limit}`}.${past > 0 ? ` That’s ${past} too many, so someone else would have to go.` : ''}`),
      [limit('Loaded contracts', 'loaded', LIMITS.loaded), limit('Three-year contracts', 'three', THREE_YEAR_LIMIT)].filter(Boolean).map((x) => h('p', { class: 'muted' }, x))];
  });
}
const SAID = { stop: ['error', 'Not allowed'], warn: ['provisional', 'Allowed, with a catch'], wait: ['provisional', 'Not yet'], unknown: ['not-verified', 'Not verified'], ok: ['confirmed', 'OK'] };
const ORDER = ['stop', 'wait', 'warn', 'unknown', 'ok'];
/** Each rule with who enforces it. What stops the trade comes first. */
export const Validity = (list) => h('ul', { class: 'market-rules' }, [...list].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state)).map((c) => h('li', { dataset: { state: c.state } }, h('span', { class: `state ${SAID[c.state][0]}` }, SAID[c.state][1]), h('span', null, c.text, ' ', h('small', { class: 'muted' }, c.by)))));
/** The rules in one line, for the top of the panel. */
export function verdict(list) {
  const n = (s) => list.filter((c) => c.state === s).length, stop = n('stop'), wait = n('wait'), more = n('warn') + n('unknown'), one = (k, a, b) => `${k} ${k === 1 ? a : b}`;
  const parts = [stop ? one(stop, 'thing to fix', 'things to fix') : null, wait ? one(wait, 'thing that has to wait', 'things that have to wait') : null, more ? one(more, 'thing to know', 'things to know') : null].filter(Boolean);
  return parts.length ? `${parts.join(' · ')}` : 'Nothing here breaks a rule.';
}
const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)}`;
/** This season's scoring: the best legal lineup before and after, by average, and what each player in the trade has averaged. */
export function Competitive({ index, draft, words }) {
  const e = lineupBefore(index, draft); if (!e.ok) return h('p', { class: 'muted' }, e.why);
  const num = (v) => (v === null ? none('No score') : v.toFixed(1)), moving = legs(draft).flatMap((l) => l.players.map((id) => ({ id, p: index.byId.get(id), from: l.from, to: l.to })));
  return h('div', { class: 'market-look-body' }, cards(draft, (t) => { const { before, after } = e.teams[t], short = e.spots - after.filled, blank = after.unscored;
    return [h('dl', { class: 'ukv' }, h('dt', null, 'Best lineup now'), h('dd', { class: 'num' }, before.points.toFixed(1)), h('dt', null, 'Best lineup after'), h('dd', { class: 'num' }, after.points.toFixed(1)), h('dt', null, 'Difference'), h('dd', { class: 'num' }, signed(after.points - before.points))),
      short > 0 ? h('p', { class: 'muted' }, `${short} of ${e.spots} spots would have nobody with a score.`) : null, blank ? h('p', { class: 'muted' }, `${blank} ${blank === 1 ? 'player has' : 'players have'} no score this season and ${blank === 1 ? 'isn’t' : 'aren’t'} counted.`) : null]; }),
  moving.length ? DataTable({ caption: 'Scoring this season for the players in this trade', tableClass: 'market-look-table', rows: moving, columns: [{ key: 'name', label: 'Player', id0: true, render: (r) => words.item(`p${r.id}`, { pay: false }) }, { key: 'to', label: 'Goes to', render: (r) => team(r.to) }, { key: 'games', label: 'Games', num: true, render: (r) => (r.p?.games ? String(r.p.games) : none('None')) }, { key: 'ppg', label: 'Points a game', num: true, render: (r) => num(r.p?.ppg ?? null) }, { key: 'recent', label: 'Last 4 games', num: true, render: (r) => num(r.p?.lastFour ?? null) }] }) : null,
  h('p', { class: 'muted' }, `What players have averaged in ${weeksText(1, index.regularThrough)}, set in the best legal lineup. Players on injured reserve or a taxi squad count only once a trade makes them active. It compares past scoring. It isn’t a forecast.`));
}
/** The seasons after this one: contracts, ages and picks that come and go. */
export function Dynasty({ snapshot, index, draft, words }) {
  const all = laterYears(index, draft), ids = legs(draft).flatMap((l) => l.players), ages = new Map(ids.map((id) => [id, h('span', { class: 'muted' }, 'Not read')])), next = index.season + 1;
  if (ids.length) liveRead('playerBios', { ids: ids.join(',') }).then((r) => { if (r?.state !== 'ready') return; for (const [id, node] of ages) { const age = bioOf(r.data.players[id], nowOr(Date.now()))?.age ?? null; node.textContent = age === null ? 'Not known' : String(age); node.className = age === null ? 'muted' : 'num'; } });
  const moving = legs(draft).flatMap((l) => l.players.map((id) => ({ id, to: l.to, years: all[l.to].players.find((x) => x.id === id).years, contract: index.byId.get(id)?.contract ?? null })));
  const late = (r) => { const e = extensionOf(snapshot, giverOf(draft, r.id), r.id); return h('small', { class: 'muted gd-block' }, e.ok ? 'Can be extended before the trade' : e.why); };
  const then = (r) => { const extra = draft.ext[r.id]; return r.years === null ? none('Not known') : r.years === 0 ? [`Ends in ${index.season}`, late(r)] : `Through ${index.season + r.years}${extra ? ', with the extension' : ''}`; };
  return h('div', { class: 'market-look-body' }, cards(draft, (t) => { const { players, picks } = all[t], coming = players.filter((p) => p.coming), going = players.filter((p) => !p.coming), signedPast = (list) => list.filter((p) => p.years > 0).length;
    return [h('dl', { class: 'ukv' }, h('dt', null, `Signed for ${next} or later`), h('dd', null, `${signedPast(coming)} in, ${signedPast(going)} out`), h('dt', null, 'Picks in'), h('dd', null, picks.some((p) => p.coming) ? picks.filter((p) => p.coming).map((p) => h('span', { class: 'gd-block' }, words.ref(p.ref))) : none('None')), h('dt', null, 'Picks out'), h('dd', null, picks.some((p) => !p.coming) ? picks.filter((p) => !p.coming).map((p) => h('span', { class: 'gd-block' }, words.ref(p.ref))) : none('None')))]; }),
  moving.length ? DataTable({ caption: 'Contracts and ages of the players in this trade', tableClass: 'market-look-table', rows: moving, columns: [{ key: 'name', label: 'Player', id0: true, render: (r) => words.item(`p${r.id}`, { pay: false }) }, { key: 'to', label: 'Goes to', render: (r) => team(r.to) }, { key: 'age', label: 'Age', num: true, render: (r) => ages.get(r.id) }, { key: 'then', label: 'Contract', render: then }] }) : null,
  h('p', { class: 'muted' }, 'A team that trades for a player in the last contract year has four weeks to extend the contract.'));
}
export function Look(name, x) {
  if (isEmpty(x.draft)) return h('p', { class: 'muted' }, 'Add players or picks to see what the trade does.');
  return name === 'validity' ? Validity(x.list) : name === 'competitive' ? Competitive(x) : name === 'dynasty' ? Dynasty(x) : [Financial(x), h('p', { class: 'muted' }, `${x.index.season + 1} room uses this season’s limit and signed contracts only. No ${x.index.season + 2} limit is set yet.`)];
}
