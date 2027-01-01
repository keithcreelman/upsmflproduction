// The four perspectives on a trade, side by side: Competitive, Financial, Dynasty and whether it can be sent. Every number is asked of trade_core.js or
// trade_views.js. They say what the trade does. None of them says who wins it, and there is no combined score.
import { h } from '../../lib/dom.js';
import { DataTable } from '../table/table.js';
import { Money } from '../money/money.js';
import { capRoom, NEXT_SEASON_LEAVES_OUT } from '../../data/cap_room.js';
import { effects, overWords, mustAccept, rosterRule, tradeWindow, legs, extensionOf, giverOf, THREE_YEAR_LIMIT } from '../../data/trade_core.js';
import { tradeLedger, openDrops } from '../../data/trade_ledger.js';
import { lineupBefore, laterYears } from '../../data/trade_views.js';
import { bioOf, payFacts, PER_THOUSAND } from '../../data/player_stats.js';
import { LIMITS } from '../../data/restructure.js';
import { moneyExact, plural } from '../../format/index.js';
import { weeksText } from '../standings/as_of.js';
import { liveRead, askLeague } from '../kit/act.js';
import { chargesFor } from '../front_office/league_facts.js';
import { nowOr } from '../../data/today.js';
import { Chip, Dim, Facts, lastName, roomMost } from './bits.js';
import { nameOf, team, none, pickParts } from './trade_parts.js';
import { halfUpText } from '../../data/half_up.js';

const cards = (draft, make) => h('div', { class: `market-looks is-${draft.teams.length}` }, draft.teams.map((t) => h('section', { class: 'market-look' }, h('h4', null, team(t)), make(t))));
const goingIn = (draft, index) => legs(draft).flatMap((l) => l.players.map((id) => ({ id, p: index.byId.get(id) ?? null, from: l.from, to: l.to })));

/** Fills in each player's age once MFL's own details arrive: MFL's birth date, never a guess. node(id, words): what to show; words gets the age, or null when it can't be known. */
export function ages(ids) {
  const wait = []; let answer = null, asked = false;
  const age = (id) => (answer ? bioOf(answer[id], nowOr(Date.now()))?.age ?? null : null);
  const ask = () => { if (!asked && ids.length) { asked = true; liveRead('playerBios', { ids: [...new Set(ids)].sort().join(',') }).then((r) => { answer = r?.data?.players ?? {}; for (const [i, w, n] of wait) (n ? n.replaceChildren(w(age(i)) ?? '') : w(bioOf(answer[i], nowOr(Date.now())))); }); } };
  const said = (id, words, first = '') => { const node = h('span', { class: 'mk-age' }, answer ? words(age(id)) : first); wait.push([id, words, node]); ask(); return node; };
  /** Runs once with the player's own details, for his photo and number. */
  said.bio = (id, use) => { if (answer) use(bioOf(answer[id], nowOr(Date.now()))); else { wait.push([id, use, null]); ask(); } };
  return said;
}

// ---------- the four, side by side ----------
const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${halfUpText(Math.abs(n))}`;
function Competitive({ index, draft, names }) {
  const moving = goingIn(draft, index), e = lineupBefore(index, draft), weeks = weeksText(1, index.regularThrough);
  const lines = moving.map(({ id, p }) => [names(id), !p?.games ? none('No score this season') : [`${halfUpText(p.ppg)} PPG · ${p.games} ${p.games === 1 ? 'game' : 'games'}${p.pointsRank ? ` · ${p.pos}${p.pointsRank.rank}` : ''}`, p.lastFour === null ? null : Dim(`Last ${p.lastFourGames} games ${halfUpText(p.lastFour)}`)]]);
  const one = (t) => { const { before, after } = e.teams[t], short = e.spots - after.filled; return h('div', null, `${nameOf(t)} `, h('span', { class: 'num' }, `${before.points.toFixed(1)} → ${after.points.toFixed(1)}`), h('span', { class: 'muted num' }, ` (${signed(after.points - before.points)})`), short > 0 ? Dim(`${short} of ${e.spots} spots with nobody who has scored`) : null, after.unscored ? Dim(`${after.unscored} with no score, not counted`) : null); };
  const groups = [...new Set(moving.map((x) => x.p?.pos).filter(Boolean))], deep = (t) => groups.map((pos) => { const had = index.players.filter((p) => p.franchiseId === t && p.rosterStatus === 'ROSTER' && p.pos === pos).length, out = moving.filter((x) => x.from === t && x.p?.pos === pos && x.p.rosterStatus === 'ROSTER').length, back = moving.filter((x) => x.to === t && x.p?.pos === pos).length; return `${pos} ${had} → ${had - out + back}`; }).join(' · ');
  return [`History: ${weeks}, not a forecast`, Facts([...lines, [e.ok ? `Best legal lineup, ${e.spots} slots, without and with this trade, on those averages` : 'Best legal lineup', e.ok ? draft.teams.map(one) : none(e.why)], groups.length ? ['Active players at these positions', draft.teams.map((t) => h('div', null, `${nameOf(t)} `, h('span', { class: 'num' }, deep(t))))] : null]),
    h('p', { class: 'mk-dim' }, `This compares past scoring. There is no projection of how either team will play, in ${index.season} or later. Lineups never change automatically.`)];
}
/** Next season's drop penalties for one team. What the league has worked out is said for the signed-in owner's own team; for anyone else, only that it isn't here. */
function Penalties(snapshot, t, words) {
  const next = snapshot.season + 1, host = h('div'), drops = openDrops(snapshot, t), owes = (w) => `${w}’s ${next} drop penalty`;
  const draw = () => { const mine = chargesFor(t, next), known = mine && Number.isFinite(mine.total), waiting = mine?.unpriced ?? [];
    const more = waiting.length || !(known && mine.complete && !mine.waiting);
    host.replaceChildren(h('strong', null, nameOf(t)), known ? ` has ${moneyExact(Math.abs(mine.total))} in ${next} ${mine.total < 0 ? 'credits' : 'charges'} known so far, already taken off the room here.` : more ? ` may still owe ${next} cap money for players it dropped. The amount isn’t known yet.` : '',
      known ? (waiting.length ? ` Still without an amount: ${waiting.map(owes).join(', ')}.` : more ? ' More may be added.' : ' None waiting.') : '',
      ...(!known && drops?.length ? [h('details', { class: 'mk-passed' }, h('summary', null, `Who: any of ${plural(drops.length, 'dropped player')}`), h('p', { class: 'mk-dim' }, `Dropped since the summer auction, and what each costs in ${next} isn’t known here: ${drops.map((d) => words.who(d.id)).join(', ')}.`))] : [])); };
  draw(); askLeague(t, 'nextSeason', {}, draw); return host;
}
function Financial({ snapshot, index, draft, names, words }) {
  const window = tradeWindow(snapshot), all = effects(snapshot, draft, window), [now, next] = [index.season, index.season + 1], moving = goingIn(draft, index);
  const row = (t) => { const e = all[t], [y] = e.years, most = y.roomBefore !== null && capRoom({ snapshot, franchiseId: t, season: now }).atMost; return [nameOf(t), [h('div', null, `MFL ${now} cap room `, roomMost(y.roomBefore, most), ' ', y.roomBefore === null || most ? null : Chip('actual')), h('div', null, 'Projected ', roomMost(y.roomAfter, most), ' ', y.roomAfter === null ? Chip('unverified') : Chip('calculated')),
    e.over && e.cap.year === now ? Dim(overWords(e.over, t === draft.teams[0])) : null, e.why ? Dim(e.why) : null]]; };
  const later = draft.teams.map((t) => { const y = all[t].years[1], most = y.roomBefore !== null && capRoom({ snapshot, franchiseId: t, season: next }).atMost; return h('div', null, `${nameOf(t)} `, roomMost(y.roomBefore, most), ' → ', roomMost(y.roomAfter, most)); });
  const each = (f) => moving.map(({ id, p }) => h('div', null, `${names(id)} `, f(p)));
  return ['The league prices it again at send and accept', Facts([...draft.teams.map(row),
    [`Projected ${next} room`, [h('div', null, 'Before and after ', Chip('provisional')), later, h('details', { class: 'mk-leaves' }, h('summary', null, 'What this leaves out'), draft.teams.map((t) => Penalties(snapshot, t, words)), Dim(NEXT_SEASON_LEAVES_OUT))]],
    moving.length ? ['Guarantees (contract record)', each((p) => { const c = p?.contract; return c && !c.guaranteeAmbiguous && Number.isFinite(c.recordedGuarantee) ? h('span', { class: 'num' }, moneyExact(c.recordedGuarantee)) : none('not verified'); })] : null,
    moving.length ? [PER_THOUSAND, each((p) => { const v = p ? payFacts(index, p).perThousand : null; return v === null ? none('not known') : h('span', { class: 'num' }, halfUpText(v)); })] : null])];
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
const SAID = { stop: 'restriction', wait: 'restriction', warn: 'warning', info: 'info', unknown: 'unverified', ok: 'passes' }, ORDER = ['stop', 'wait', 'warn', 'unknown', 'info', 'ok'];
/** Each rule with who enforces it. What stops the trade comes first; the checks that pass are one line that opens. A rule nobody can check here says so; it never reads as a pass. */
export function Rules(list) {
  const row = (c) => h('li', { dataset: { state: c.state } }, Chip(SAID[c.state]), h('span', null, c.text, Dim(c.state === 'wait' ? `${c.by}. It has to wait.` : c.by))), of = (some) => h('ul', { class: 'mk-ck' }, some.map(row));
  const ordered = [...list].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || (b.id === 'window') - (a.id === 'window')), rest = ordered.filter((c) => c.state !== 'ok'), fine = ordered.filter((c) => c.state === 'ok');
  return [rest.length ? of(rest) : null, fine.length ? h('details', { class: 'mk-passed' }, h('summary', null, Chip('passes'), ` ${fine.length} ${fine.length === 1 ? 'check passes' : 'checks pass'}`), of(fine)) : null].filter(Boolean);
}
/** The rules in one line, for a screen reader and for a saved draft. */
export function verdict(list) {
  const n = (s) => list.filter((c) => c.state === s).length, stop = n('stop'), wait = n('wait'), more = n('warn') + n('unknown') + n('info'), one = (k, a, b) => `${k} ${k === 1 ? a : b}`;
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
const CHARGES = { 'Cut Penalty': 'Cut penalties', 'Traded Salary': 'Salary traded earlier', 'FA Auction Fine': 'Nomination fines', Rounding: 'Rounding', Other: 'Other charges and credits' };
const LINES = { limit: 'Cap limit', active: 'Active roster salaries', ir: 'Injured reserve', taxi: 'Taxi squad', charges: 'Charges and credits on MFL', unposted: 'Confirmed, not on MFL yet', roomBefore: 'Cap room now', sent: 'Sends', received: 'Gets', cash: 'Traded salary', roomAfter: 'Cap room after' };
/** Each team's cap room as a column to add up, before and after, then roster spots and the two contract limits. through: the last season to show. */
export function Seasons({ snapshot, draft, through = null }) {
  const window = tradeWindow(snapshot), all = effects(snapshot, draft, window), sums = tradeLedger(snapshot, draft, window), { most, off, may } = rosterRule(snapshot, window), { season } = snapshot;
  const cash = legs(draft).some((l) => l.salary);
  return cards(draft, (t) => {
    const { years: every, why, over, cap, roster, limits } = all[t], years = every.filter((y) => !through || y.year <= through), past = most.limit === null || off ? 0 : roster.after - most.limit;
    const seasons = sums[t].seasons.filter((s) => !through || s.year <= through), [first] = seasons, broken = seasons.some((s) => s.adds === false), room = (key) => key === 'roomBefore' || key === 'roomAfter', keys = [...first.lines.map((l) => l.key).slice(0, -5), 'unposted', ...first.lines.map((l) => l.key).slice(-5)].filter((k) => k !== 'cash' || cash);
    const amount = (s, key) => { const l = s.lines.find((x) => x.key === key) ?? (key.startsWith('charge') ? s.lines.find((x) => x.key.startsWith('charge') && x.out) : null); return key === 'unposted' || !l ? null : l.out ? undefined : l.amount; };
    const upTo = [season, season + 1].filter((y) => capRoom({ snapshot, franchiseId: t, season: y }).atMost), open = (year) => upTo.includes(year);   // charges may still be missing
    const cell = (s, key) => { const v = amount(s, key), later = s.year > every[1].year;
      if (v === undefined) return none('Not included'); if (v === null) return none((room(key) || key === 'limit') && later ? 'None yet' : 'Not known');
      if (room(key) && open(s.year)) return roomMost(v, true);
      if (room(key)) return v < 0 ? h('span', { class: 'num money mk-bad' }, `−${moneyExact(-v)}`) : Money({ value: v }); return h('span', { class: 'num money' }, `${v < 0 ? '−' : key !== 'limit' && v > 0 ? '+' : ''}${moneyExact(Math.abs(v))}`); };
    const under = { ir: `Half counts in ${season}, all of it after`, taxi: first.taxi === null ? 'Never counts' : first.taxi ? `${moneyExact(first.taxi)} in salary, none of it counts` : 'Never counts', roomBefore: 'On MFL’s numbers, without the row above' };
    const label = (key) => { const name = key.startsWith('charge:') ? CHARGES[key.slice(7)] : LINES[key], strong = room(key); return [strong ? h('strong', null, name) : name, under[key] ? Dim(under[key]) : null]; };
    const loaded = (x) => `${x.blanks.length ? 'at most ' : ''}${x.loaded + x.blanks.length}`, holds = loaded(limits.before) !== loaded(limits.after) || limits.after.blanks.length || limits.after.loaded > LIMITS.loaded ? `Loaded contracts: ${loaded(limits.before)} now, ${loaded(limits.after)} after, limit ${LIMITS.loaded}.` : null;
    const limit = (name, key, top) => (limits && (limits.before[key] !== limits.after[key] || limits.after[key] > top) ? `${name}: ${limits.before[key]} now, ${limits.after[key]} after, limit ${top}.` : null);
    const pay = (v) => (v === null ? 'not known' : moneyExact(v));
    return [broken ? h('p', { class: 'mk-bad' }, 'The parts of this team’s cap don’t add up to its room, so they aren’t shown.')
      : DataTable({ caption: `Cap room for ${nameOf(t)}, before and after`, tableClass: 'market-trade-sums', rowClass: (r) => (room(r.key) ? 'mk-sum' : null), rows: keys.map((key) => ({ key })), columns: [{ key: 'label', label: 'By season', id0: true, render: (r) => label(r.key) }, ...seasons.map((s) => ({ key: `y${s.year}`, label: String(s.year), num: true, render: (r) => cell(s, r.key) }))] }),
      over ? h('p', { class: mustAccept(over) ? 'mk-bad' : 'mk-dim' }, `Over the ${cap.year} cap by ${moneyExact(over.amount)}. ${overWords(over, t === draft.teams[0])}`) : null, why ? h('p', { class: 'mk-dim' }, why) : null,
      h('p', { class: 'mk-dim' }, `Salary that counts, now and after: ${years.map((y) => `${pay(y.before)} and ${pay(y.after)} in ${y.year}`).join('; ')}.` + (limits.before.blanks.length || limits.after.blanks.length ? ' A contract that can’t be read isn’t in these.' : '')),
      h('p', { class: 'mk-dim' }, `Active roster: ${roster.before} now, ${roster.after} after, ${off ? `limit ${most.hold}, which doesn’t apply in the off-season` : most.limit === null ? 'limit not confirmed' : `limit ${most.limit}${may ? ', which may apply during the Free Agent Auction' : ''}`}.${past > 0 && !may ? ` That’s ${past} too many, so someone else would have to go.` : ''}`),
      [holds, limit('Three-year contracts', 'three', THREE_YEAR_LIMIT)].filter(Boolean).map((x) => h('p', { class: 'mk-dim' }, x))];
  });
}
/** What the figures under "Before and after" leave out, said once for every team. */
export const seasonNotes = (snapshot) => { const { ahead, money } = tradeWindow(snapshot), { season } = snapshot; return [h('p', { class: 'mk-dim' }, 'Each column adds down to its room. A charge the league has confirmed but MFL doesn’t show yet can’t be read here, so it isn’t in any total.'), ahead ? h('p', { class: 'mk-dim' }, `A trade after the deadline counts here in ${season + money}, players and traded salary alike${money ? '' : ', until contracts roll over'}. The league is still settling that season.`) : null]; };
