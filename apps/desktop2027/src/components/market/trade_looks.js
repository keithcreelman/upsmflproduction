// The four perspectives on a trade, side by side: Competitive, Financial, Dynasty and whether it can be sent. Every number is asked of trade_core.js or
// trade_views.js. They say what the trade does. None of them says who wins it, and there is no combined score.
import { h } from '../../lib/dom.js';
import { DataTable } from '../table/table.js';
import { Money } from '../money/money.js';
import { rosterLimit } from '../../data/roster_limit.js';
import { NEXT_SEASON_LEAVES_OUT } from '../../data/cap_room.js';
import { effects, overWords, noRosterLimit, tradeWindow, legs, extensionOf, giverOf, THREE_YEAR_LIMIT } from '../../data/trade_core.js';
import { lineupBefore, laterYears } from '../../data/trade_views.js';
import { bioOf, payFacts, PER_THOUSAND } from '../../data/player_stats.js';
import { LIMITS } from '../../data/restructure.js';
import { moneyExact } from '../../format/index.js';
import { weeksText } from '../standings/as_of.js';
import { liveRead } from '../kit/act.js';
import { nowOr } from '../../data/today.js';
import { Chip, Dim, Facts, lastName, roomText } from './bits.js';
import { nameOf, team, none, pickParts } from './trade_parts.js';

const cards = (draft, make) => h('div', { class: `market-looks is-${draft.teams.length}` }, draft.teams.map((t) => h('section', { class: 'market-look' }, h('h4', null, team(t)), make(t))));
const goingIn = (draft, index) => legs(draft).flatMap((l) => l.players.map((id) => ({ id, p: index.byId.get(id) ?? null, from: l.from, to: l.to })));

/** Fills in each player's age once MFL's own details arrive: MFL's birth date, never a guess. node(id, words): what to show; words gets the age, or null when it can't be known. */
export function ages(ids) {
  const wait = []; let answer = null, asked = false;
  const age = (id) => (answer ? bioOf(answer[id], nowOr(Date.now()))?.age ?? null : null);
  return (id, words, first = '') => {
    const node = h('span', { class: 'mk-age' }, answer ? words(age(id)) : first); wait.push([id, words, node]);
    if (!asked && ids.length) { asked = true; liveRead('playerBios', { ids: [...new Set(ids)].sort().join(',') }).then((r) => { answer = r?.data?.players ?? {}; for (const [i, w, n] of wait) n.replaceChildren(w(age(i)) ?? ''); }); }
    return node;
  };
}

// ---------- the four, side by side ----------
const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)}`;
function Competitive({ index, draft, names }) {
  const moving = goingIn(draft, index), e = lineupBefore(index, draft), weeks = weeksText(1, index.regularThrough);
  const lines = moving.map(({ id, p }) => [names(id), !p?.games ? none('No score this season') : [`${p.ppg.toFixed(1)} PPG · ${p.games} ${p.games === 1 ? 'game' : 'games'}${p.pointsRank ? ` · ${p.pos}${p.pointsRank.rank}` : ''}`, p.lastFour === null ? null : Dim(`Last ${p.lastFourGames} games ${p.lastFour.toFixed(1)}`)]]);
  const one = (t) => { const { before, after } = e.teams[t], short = e.spots - after.filled; return h('div', null, `${nameOf(t)} `, h('span', { class: 'num' }, `${before.points.toFixed(1)} → ${after.points.toFixed(1)}`), h('span', { class: 'muted num' }, ` (${signed(after.points - before.points)})`), short > 0 ? Dim(`${short} of ${e.spots} spots with nobody who has scored`) : null, after.unscored ? Dim(`${after.unscored} with no score, not counted`) : null); };
  const groups = [...new Set(moving.map((x) => x.p?.pos).filter(Boolean))], deep = (t) => groups.map((pos) => { const had = index.players.filter((p) => p.franchiseId === t && p.rosterStatus === 'ROSTER' && p.pos === pos).length, out = moving.filter((x) => x.from === t && x.p?.pos === pos && x.p.rosterStatus === 'ROSTER').length, back = moving.filter((x) => x.to === t && x.p?.pos === pos).length; return `${pos} ${had} → ${had - out + back}`; }).join(' · ');
  return [`History: ${weeks}, not a forecast`, Facts([...lines, [e.ok ? `Best legal lineup, ${e.spots} slots, without and with this trade` : 'Best legal lineup', e.ok ? draft.teams.map(one) : none(e.why)], groups.length ? ['Active players at these positions', draft.teams.map((t) => h('div', null, `${nameOf(t)} `, h('span', { class: 'num' }, deep(t))))] : null]),
    h('p', { class: 'mk-dim' }, 'Lineups never change automatically.')];
}
function Financial({ snapshot, index, draft, names }) {
  const window = tradeWindow(snapshot), all = effects(snapshot, draft, { ahead: window.ahead }), [now, next] = [index.season, index.season + 1], moving = goingIn(draft, index);
  const row = (t) => { const e = all[t], [y] = e.years; return [nameOf(t), [h('div', null, `Confirmed ${now} room `, roomText(y.roomBefore), ' ', y.roomBefore === null ? null : Chip('actual')), h('div', null, 'Projected ', roomText(y.roomAfter), ' ', y.roomAfter === null ? Chip('unverified') : Chip('calculated')),
    e.over && e.cap.year === now ? Dim(overWords(e.over)) : null, e.why ? Dim(e.why) : null]]; };
  const later = draft.teams.map((t) => { const y = all[t].years[1]; return h('div', null, `${nameOf(t)} `, roomText(y.roomBefore), ' → ', roomText(y.roomAfter)); });
  const each = (f) => moving.map(({ id, p }) => h('div', null, `${names(id)} `, f(p)));
  return ['The league prices it again at send and accept', Facts([...draft.teams.map(row),
    ['Unresolved', [h('div', null, `${next} room, at most `, Chip('provisional')), later, Dim(NEXT_SEASON_LEAVES_OUT, window.ahead && legs(draft).some((l) => l.salary) ? ` Traded salary counts in ${next}.` : '')]],
    moving.length ? ['Guarantees (contract record)', each((p) => { const c = p?.contract; return c && !c.guaranteeAmbiguous && Number.isFinite(c.recordedGuarantee) ? h('span', { class: 'num' }, moneyExact(c.recordedGuarantee)) : none('not verified'); })] : null,
    moving.length ? [PER_THOUSAND, each((p) => { const v = p ? payFacts(index, p).perThousand : null; return v === null ? none('not known') : h('span', { class: 'num' }, v.toFixed(1)); })] : null])];
}
function Dynasty({ snapshot, index, draft, words, names, ageOf, horizon }) {
  const all = laterYears(index, draft), next = index.season + 1, refs = legs(draft).flatMap((l) => l.picks.map((ref) => ({ ref, from: l.from })));
  const control = (id, from) => { const years = all[from].players.find((x) => x.id === id).years, extra = draft.ext[id], e = years === 0 ? extensionOf(snapshot, giverOf(draft, id), id) : null;
    return years === null ? none('Contract length not known') : years === 0 ? [`Final contract year, ends in ${index.season}`, Dim(e.ok ? 'Can be extended before the trade' : e.why)] : `Through ${index.season + years}${extra ? ', with the extension' : ''}`; };
  const past = (t) => { const p = all[t].players.filter((x) => x.years > 0); return `${nameOf(t)} ${p.filter((x) => x.coming).length} in, ${p.filter((x) => !x.coming).length} out`; };
  return ['Age (MFL birth date), control, picks', Facts([...goingIn(draft, index).map(({ id, from }) => [[names(id), ageOf(id, (a) => (a === null ? h('small', { class: 'mk-dim' }, 'Age not read') : `, ${a}`))], control(id, from)]),
    ...refs.map(({ ref, from }) => { const p = pickParts(ref); return ['Pick', `${p.year} · round ${p.round} · originally ${nameOf(p.original)} · owned by ${nameOf(from)} · selection not yet set`]; }),
    legs(draft).some((l) => l.players.length) ? [`Signed for ${next} or later`, draft.teams.map((t) => h('div', null, past(t)))] : null, ['Horizon', horizon ?? 'Not set (optional, your choice)']])];
}
const SAID = { stop: 'restriction', wait: 'restriction', warn: 'warning', unknown: 'unverified', ok: 'passes' }, ORDER = ['stop', 'wait', 'warn', 'unknown', 'ok'];
/** Each rule with who enforces it. What stops the trade comes first. A rule nobody can check here says so; it never reads as a pass. */
export const Rules = (list) => h('ul', { class: 'mk-ck' }, [...list].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || (b.id === 'window') - (a.id === 'window')).map((c) => h('li', { dataset: { state: c.state } }, Chip(SAID[c.state]), h('span', null, c.text, Dim(c.state === 'wait' ? `${c.by}. It has to wait.` : c.by)))));
/** The rules in one line, for a screen reader and for a saved draft. */
export function verdict(list) {
  const n = (s) => list.filter((c) => c.state === s).length, stop = n('stop'), wait = n('wait'), more = n('warn') + n('unknown'), one = (k, a, b) => `${k} ${k === 1 ? a : b}`;
  const parts = [stop ? one(stop, 'thing to fix', 'things to fix') : null, wait ? one(wait, 'thing that has to wait', 'things that have to wait') : null, more ? one(more, 'thing to know', 'things to know') : null].filter(Boolean);
  return parts.length ? `${parts.join(' · ')}` : 'Nothing here breaks a rule.';
}
/** x: { snapshot, index, draft, list, words, ageOf, horizon, ask }. ask: the last column's question, "Can it be sent?" or "Can it be accepted?". */
export function Four({ list, ask = 'Can it be sent?', ...x }) {
  const ids = legs(x.draft).flatMap((l) => l.players), full = ids.map((id) => x.words.who(id)), names = (id) => { const s = lastName(x.words.who(id)); return full.filter((n) => lastName(n) === s).length > 1 ? x.words.who(id) : s; };
  const all = { ...x, names, ageOf: x.ageOf ?? ages(ids) }, part = (title, [sub, ...body]) => h('section', { 'aria-label': title }, h('h4', null, title), sub ? h('p', { class: 'mk-dim' }, sub) : null, ...body);
  return h('div', { class: 'mk-p4' }, part('Competitive', Competitive(all)), part('Financial', Financial(all)), part('Dynasty', Dynasty(all)), part(ask, [null, Rules(list)]));
}

// ---------- season by season ----------
/** Salary by season, cap room, roster spots and the two contract limits for each team, before and after. through: the last season to show. */
export function Seasons({ snapshot, draft, through = null }) {
  const window = tradeWindow(snapshot), all = effects(snapshot, draft, { ahead: window.ahead }), most = rosterLimit(snapshot), off = noRosterLimit(window, most);
  return cards(draft, (t) => {
    const { years: every, why, over, cap, roster, limits } = all[t], years = every.filter((y) => !through || y.year <= through), past = most.limit === null || off ? 0 : roster.after - most.limit;
    const cell = (y, key) => (y[key] === null ? none(/^room/.test(key) && y.year > every[1].year ? 'None yet' : 'Not known') : y[key] < 0 ? h('span', { class: 'num money mk-bad' }, `−${moneyExact(-y[key])}`) : Money({ value: y[key] }));
    const rows = [['sent', 'Sends'], ['received', 'Gets'], ['before', 'Salary now'], ['after', 'Salary after'], ['roomBefore', 'Cap room now'], ['roomAfter', 'Cap room after']].map(([key, label]) => ({ key, label }));
    const limit = (name, key, top) => (limits && (limits.before[key] !== limits.after[key] || limits.after[key] > top) ? `${name}: ${limits.before[key]} now, ${limits.after[key]} after, limit ${top}.` : null);
    return [DataTable({ caption: `Salary and cap room for ${nameOf(t)}, before and after`, tableClass: 'market-trade-sums', rows, columns: [{ key: 'label', label: 'By season', id0: true }, ...years.map((y) => ({ key: `y${y.year}`, label: String(y.year), num: true, render: (r) => cell(y, r.key) }))] }),
      over ? h('p', { class: 'mk-bad' }, `Over the ${cap.year} cap by ${moneyExact(over.amount)}. ${overWords(over)}`) : null, why ? h('p', { class: 'mk-dim' }, why) : null,
      h('p', { class: 'mk-dim' }, `Active roster: ${roster.before} now, ${roster.after} after, ${off ? `limit ${most.hold}, which doesn’t apply in the off-season` : most.limit === null ? 'limit not confirmed' : `limit ${most.limit}`}.${past > 0 ? ` That’s ${past} too many, so someone else would have to go.` : ''}`),
      [limit('Loaded contracts', 'loaded', LIMITS.loaded), limit('Three-year contracts', 'three', THREE_YEAR_LIMIT)].filter(Boolean).map((x) => h('p', { class: 'mk-dim' }, x))];
  });
}
