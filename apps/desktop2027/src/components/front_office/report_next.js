// Next Season's own parts: the four figures with the plan beside what is confirmed, everyone counted once, and the team by position (R-12, approved December 31, 2026).
// It isn't a second Cap Plan. Room, coverage and strength are the planner's and the roster's own answers, for the team as committed and with the open plan; a plan sends nothing.
import { h } from '../../lib/dom.js';
import { plural } from '../../format/index.js';
import { openStarts } from './plan_board.js';
import { depthOf, strengthOf, CoverCell, Strength, Superflex } from './next_season_view.js';
import { ageWords } from './reports_asof.js';
import { Amount, at, Go, hi, known, LIM, lo, moveWords, NameLink, planHref, shortWords, small, usd } from './desk.js';
import { closesSoon, few, liveChoices, payNext, plannedFor, sub } from './report_columns.js';

/** The one group each player is in, whoever is asking: the counts under the figures, the filters and the position table all read it here. */
export function groupOf(d, r, letGo) {
  const confirmed = payNext(d, r, false) !== null, moves = plannedFor(d, r.id).filter((q) => q.ok && !q.done), has = (...k) => moves.some((q) => k.includes(q.m.k));
  if (r.status === 'taxi' && !has('up') && (confirmed || !liveChoices(d, r).length)) return 'taxi'; if (confirmed) return has('cut') ? 'cut' : 'signed'; if (has('mym', 'ext', 'tag', 'opt')) return 'keep';
  if (letGo.has(r.id) && liveChoices(d, r).length) return 'go'; return liveChoices(d, r).length ? 'open' : 'must';
}
const GROUP_WORDS = [['signed', 'signed'], ['cut', 'signed with a cut planned'], ['keep', 'planned to keep'], ['go', 'planned to let go'], ['open', 'undecided'], ['must', 'with no way to keep them'], ['taxi', 'taxi']];
const Mark = () => h('span', { class: 'rp-pd' }, 'Planned');
const totals = (d, x) => { const rows = depthOf(d, x), signed = rows.flatMap((r) => r.signed), power = rows.map((r) => strengthOf(r, d.index)).filter(Boolean); return { rows, signed: signed.length, strong: power.reduce((n, p) => (p.strong === null ? n : n + p.strong), 0), unranked: power.reduce((n, p) => n + p.unranked, 0), open: openStarts(x), filled: x.lineup.filled, players: x.lim[1].players, room: x.room[1] }; };
export function NextFigures(d, rows, letGo) {
  const N = d.next, a = totals(d, d.none), b = totals(d, d.x), moves = d.book.plan.moves.filter((m) => m.k !== 'trade' && !(d.D.done?.(m))), on = moves.length > 0, settled = known(a.room), counts = {}; for (const r of rows) { const g = groupOf(d, r, letGo); counts[g] = g in counts ? counts[g] + 1 : 1; }
  const soon = rows.filter((r) => closesSoon(d, r)).length, tile = (label, value, note, plan) => h('div', null, h('small', { class: 'rp-tl' }, label), h('b', null, value), h('small', null, note), on ? h('div', { class: 'rp-wp' }, Mark(), ' ', h('strong', null, plan)) : null), room = (v) => (known(v) ? usd(v) : lo(v) == null && hi(v) != null ? `≤ ${usd(hi(v))}` : Amount(v)), rook = d.none.rook;
  // a phone folds the figures to one line; "not confirmed" and "Planned" stay on it
  const more = h('button', { type: 'button', class: 'ubtn sm', 'aria-expanded': 'false', on: { click: () => { const open = box.classList.toggle('is-open'); more.setAttribute('aria-expanded', String(open)); } } }, 'Details');
  const ceiling = (v) => (!known(v) && lo(v) == null && hi(v) != null ? `at most ${usd(hi(v))}` : room(v));   // in words on a phone
  const one = h('p', { class: 'rp-nxline' }, h('span', null, `${N} room `, h('b', null, ceiling(a.room))), h('small', null, settled ? '' : 'not confirmed · ', `${a.signed} of ${LIM.min} players confirmed · ${a.filled} of 18 spots`, on ? [' · ', Mark(), ' ', h('strong', null, 'Planned '), ceiling(b.room)] : null), ' ', more);
  const box = h('section', { class: 'rp-next', 'aria-label': `The team in ${N}` }, one,
    h('p', { class: 'rp-warn' }, h('b', null, settled ? 'Room moves with every choice. ' : 'Room is a ceiling, not confirmed money. '), settled ? `Penalties already charged to ${N} are in it. ` : `Penalties already charged to ${N} aren’t all known here. `, 'Rookie picks would take ', shortWords(rook), ' more. ', Go('Decisions & Cap Plan', planHref('plan'))),
    h('div', { class: 'rp-nxs' }, tile(`${N} room${settled ? '' : ', not confirmed'}`, room(a.room), ['on ', Amount(d.none.base[1]), ' in confirmed salaries'], room(b.room)), tile('Confirmed players', `${a.signed} of ${LIM.min}`, a.players > a.signed ? `minimum, before ${plural(a.players - a.signed, 'first-round pick')}` : 'the minimum', `${b.signed} of ${LIM.min}`), tile('Coverage: spots you can fill', `${a.filled} of 18`, a.open.length ? `need ${a.open.join(', ')}` : 'every spot', `${b.filled} of 18`), tile('Strength: at starter level', `${a.strong} of ${a.signed}`, a.unranked ? `${a.unranked} ${a.unranked === 1 ? 'has' : 'have'} too few games to rank` : 'all have enough games to rank', `${b.strong} of ${b.signed}`)),
    on || letGo.size ? h('p', { class: 'rp-plb' }, Mark(), ' ', h('b', null, 'Nothing sent to MFL. '), moves.map((m) => { const q = plannedFor(d, m.id).find((z) => z.m === m); return h('button', { type: 'button', class: 'fo-take', 'data-fk': `rp-un-${m.id}-${m.k}`, 'aria-label': `Take ${d.nameOf(m.id, m.n)} out of the plan`, on: { click: () => d.takeOut(m) } }, `${d.nameOf(m.id, m.n)}, ${moveWords(d, m)}${q && !q.ok ? ': not counted' : ''}`, h('span', { 'aria-hidden': 'true' }, ' ×')); }), d.x.stop.map((t) => h('span', { class: 'rp-dn' }, ` ${t}`))) : null,
    h('p', { class: 'rp-acct' }, h('b', null, `${rows.length} players, each counted once: `), GROUP_WORDS.filter(([k]) => counts[k]).map(([k, w]) => `${counts[k]} ${w}`).join(', '), `. ${soon === 1 ? '1 choice closes' : `${soon} choices close`} within 14 days.`, h('br'), small(`${ageWords(d, { contracts: true })} Choices checked ${at(d.now)}.`)));
  return box;
}
/** The team by position, confirmed and with the plan. */
export function PositionTable(d, letGo) {
  const N = d.next, A = depthOf(d, d.none), P = depthOf(d, d.x), planned = d.book.plan.moves.some((m) => m.k !== 'trade'), head = ['Position', 'Starters', 'Coverage', `Strength in ${d.index.season}`, `${N} salary`, 'Confirmed', 'Planned', 'Undecided'], all = d.team.rows;
  const names = (list, n = 4) => (list.length ? [list.slice(0, n).map((r, i) => [i ? ', ' : '', NameLink(d, r.id)]), list.length > n ? small(` and ${list.length - n} more`) : null] : few('Nobody')), cost = (r) => (r.signed.length ? Amount(r.cost) : '–'), same = (x, y) => x.signed.map((r) => r.id).join() === y.signed.map((r) => r.id).join() && known(x.cost) === known(y.cost) && String(x.cost) === String(y.cost), W = (...x) => h('div', { class: 'rp-wp' }, Mark(), ' ', ...x);
  const power = (r) => { const g = strengthOf(r, d.index); return g && g.strong !== null ? sub(`${g.strong} of ${r.signed.length} at starter level${g.unranked ? `, ${g.unranked} unranked` : ''}`) : null; };
  const rows = A.map((r, i) => { const p = P[i], change = planned && !same(r, p), mine = all.filter((q) => q.pos === r.pos), of = (g) => mine.filter((q) => groupOf(d, q, letGo) === g), keep = of('keep'), cut = of('cut'), go = of('go'), cells = [String(r.need), [CoverCell(r), change ? W(CoverCell(p)) : null], [Strength(d, r), power(r), change ? W(Strength(d, p), power(p)) : null], [cost(r), change ? W(cost(p)) : null], [names(r.signed), r.taxi.length ? sub('taxi: ', names(r.taxi, 3)) : null], [keep.length ? ['Keep ', names(keep, 3)] : null, cut.length ? [keep.length ? '; ' : '', 'Cut ', names(cut, 3)] : null, go.length ? [keep.length || cut.length ? '; ' : '', 'Let go ', names(go, 3)] : null, keep.length || cut.length || go.length ? null : few('None')], names(of('open'), 3)]; return h('tr', null, h('th', { scope: 'row' }, r.pos), cells.map((c, j) => h('td', { 'data-label': head[j + 1] }, c))); });
  const x = d.x, extra = [x.lineup.flex ? `${x.lineup.flex} flex to find` : 'flex covered', x.lineup.sf ? 'superflex to find' : 'superflex covered', x.lineup.df ? '1 more defender to find' : 'extra defender covered'].join(', ');
  return h('div', { class: 'rp-pos' }, h('div', { class: 'dt-scroll', role: 'region', tabindex: '0', 'aria-label': `The team in ${N} by position, scrolls sideways` }, h('table', { class: 'rp-postable' }, h('caption', { class: 'sr-only' }, `The team in ${N} by position`), h('thead', null, h('tr', null, head.map((t) => h('th', { scope: 'col' }, t)))), h('tbody', null, rows))),
    h('p', null, `Beyond those, 2 flex, 1 superflex and 1 more defender start. ${planned ? 'With your plan: ' : ''}${extra}. `, small('Superflex: '), Superflex(d, P, x.lineup.sf > 0)));
}
