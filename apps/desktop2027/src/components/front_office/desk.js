// What every Front Office page works from: the planner for this team, its saved plans, and one place that changes a plan.
// The rules are in data/planner.js and the plans in data/plans.js. Nothing here sends anything.
import { easternDay, officeTeam } from '../../data/cap_team.js';
import { tagStatus } from '../../data/tag_status.js';
import { leagueNow } from '../../live/league_clock.js';
import { h } from '../../lib/dom.js';
import { store } from '../../core/store.js';
import { whose, placeFor } from '../../core/whose.js';
import { announce, releaseAnnouncement } from '../../core/announcer.js';
import { make, planStatus, seasonOf, words, known, lo, hi, usd, LIM, CAP } from '../../data/planner.js';
import { plannerInputs } from '../../data/planner_inputs.js';
import { seasonState, movesOf, lastConfirmed } from '../../data/league_season.js';
import { planBook, moveKey, touches, untouched } from '../../data/plans.js';
import { playerIndex, playerName } from '../../data/player_index.js';
import { moneyCompact } from '../../format/index.js';
import { sectionHref } from '../kit/kit.js';
import { openPlayerProfile } from '../player/profile.js';
import { leagueAnswer } from '../../data/league_answers.js';
import { doneFinder, shownFinder } from '../../data/plan_done.js';
import { pending } from '../../live/pending.js';
import { contractLog } from './contract_log_view.js';

export const AREA = 'front-office', PLAN = 'Decisions & Cap Plan';
export const planHref = (page) => sectionHref(AREA, PLAN) + (page === 'plan' ? '' : `/${page}`);
export const KIND = Object.freeze({ extend: 'Extension', mym: 'MYM' });
const DAY = 864e5;

// ---------- what this visit remembers, one set for each person and team looked at ----------
const views = new Map();
export const viewOf = (franchiseId) => { const key = `${whose()}|${franchiseId}`; if (!views.has(key)) views.set(key, { edit: null, naming: null, managing: false, scenario: null, check: null, compareOff: null, trade: null, season: null, decide: null, find: { mine: '', theirs: '' }, state: '', kind: '', league: false, used: false, year: null, activity: null, tables: {} }); return views.get(key); };

const made = new WeakMap();
/** The planner for one team as the league stands now. Made again when the team is, or when the league says what is already charged to next season. */
function engineFor(snapshot, team) {
  // the league's answers the planner reads for itself. One that has just arrived changes a price, so the planner is made again.
  const me = team.franchiseId, said = ['nextSeason', 'cutPrices', 'midYear'].map((name) => leagueAnswer(me, name)), one = team.rows.filter((r) => r.finalYear).flatMap((r) => ['extensionTerms', 'midYear'].map((name) => leagueAnswer(me, name, { playerId: r.id }))), all = [...said, ...one, leagueAnswer(me, 'contractLog'), pending.list(me).filter((r) => r.state === 'completed').map((r) => r.id).join()], had = made.get(team);
  if (had && had.all.length === all.length && all.every((a, i) => a === had.all[i])) return had;
  const D = plannerInputs(snapshot, { franchiseId: me, now: Math.round(team.asOf * 1000) }), index = playerIndex(snapshot);
  // which steps have really happened: on the league's record, or already in the contract MFL shows
  const onRecord = doneFinder({ franchiseId: me, moves: movesOf(snapshot), log: contractLog({ team, player: (id) => index.byId.get(id) })?.rows }), shown = shownFinder({ yearsOf: (id) => D.x[id]?.y ?? null, sends: pending.list(me), now: D.now });
  D.done = (m) => onRecord(m) ?? shown(m);
  const now = { snapshot, all, D, E: make(D) };
  made.set(team, now); return now;
}

/** The desk for a team some page has already opened, or null: for a view that is given only the team. */
export const deskFor = (team) => { const had = made.get(team); return had ? openDesk(had.snapshot, team) : null; };
/** draw(): fills the page again when only the view changed. A change to a plan reaches the page, the plan panel and Quick look through book.watch. */
export function openDesk(snapshot, team, draw = () => {}) {
  const { D, E } = engineFor(snapshot, team), me = team.franchiseId, leagueYear = seasonState(snapshot, easternDay(D.now / 1000)), book = planBook(store, me, E.planned), index = playerIndex(snapshot), view = viewOf(me), now = D.now;
  // The planner's own places (planner.js): 1 is always the season being planned. Once contracts have rolled over, 0 is a finished season, so it isn't drawn.
  const Y = [0, 1, 2, 3].map((k) => E.base + k), shown = [0, 1, 2, 3].filter((k) => k >= E.cur);
  let x = null, none = null;
  const plain = ({ was, n, since, ...m }) => m;
  const withMoves = (moves, more = {}) => E.evaluate({ ...book.plan, moves: moves.filter((m) => m.k !== 'trade'), ...more }, { now });
  /** A plan as it is worked out: a trade nobody has accepted is never part of a team's cap or roster, so one kept from before stays saved and isn't counted. */
  const counted = (plan) => ({ ...plan, moves: plan.moves.filter((m) => m.k !== 'trade') });
  const d = {
    snapshot, team, D, E, book, index, view, now, me, Y, shown, next: E.planned, leagueYear, draw, kept: placeFor(store, me),
    /** The plans for the season before this one, kept as they were: to read, never to change. null when there are none. */
    get earlier() { const had = leagueYear.stage === 'next' ? planBook(store, me, E.planned - 1) : null; return had && (had.saved.length || had.plans.some((p) => !untouched(p))) ? Object.freeze({ season: had.season, plans: had.plans, saved: had.saved }) : null; },
    /** The plan being worked on, worked out. */
    get x() { return x ??= E.evaluate(counted(book.plan), { now }); },
    /** The same team with no moves. */
    get none() { return none ??= E.evaluate({ moves: [] }, { now }); },
    of: (franchiseId) => E.evaluate({ moves: [] }, { f: franchiseId, now }), withMoves, counted,
    /** What is wrong, left out or not known about one of the plans, in a few words, or null. */
    statusOf: (plan) => planStatus(plan.id === book.plan.id ? d.x : E.evaluate(counted(plan), { now })),
    terms: (id) => D.x[id] ?? null, player: (id) => index.byId.get(id) ?? null,
    nameOf: (id, was) => { const p = index.byId.get(id); return p ? playerName(p) : D.players.find((q) => q.id === id)?.n ?? was ?? 'Player not named'; },
    teamOf: (id) => D.names[id] ?? 'Another team',
    /** Changes the plans. -> what else came of it, in words: each move that counted and no longer does, with the reason, each rule newly broken, and anything that couldn't be kept. */
    alter(fn) {
      const plan = book.plan.id, before = d.x.items.filter((i) => i.ok), stops = d.x.stop, lost = [...book.lost, ...book.news]; fn(); x = null;
      const same = plan === book.plan.id, now = same ? d.x.items : [], key = (i) => moveKey(i.m), counts = new Set(now.filter((i) => i.ok).map(key)), had = new Set(before.map(key));
      return [...now.filter((i, k) => !i.ok && had.has(key(i)) && !counts.has(key(i)) && now.findIndex((o) => key(o) === key(i)) === k).map((i) => `${i.m.k === 'trade' ? '' : `${d.nameOf(i.m.id, i.m.n)}: `}${moveWords(d, i.m)} no longer counts. ${i.why}`),
        ...(same ? d.x.stop.filter((t) => !stops.includes(t)).map((t, i) => (i || / already .* before this scenario\./.test(t) ? t : `This breaks a rule. ${t}`)) : []),
        ...[...book.lost, ...book.news].filter((t) => !lost.includes(t))].join(' ');
    },
    /** Changes the plans, then says what came of it. */
    change(fn, said) { const also = d.alter(fn), text = [typeof said === 'function' ? said() : said, also].filter(Boolean).join(' '); if (text) say(text); },
    show(change) { Object.assign(view, change); draw(); },
  };
  const holds = (m) => book.plan.moves.some((z) => moveKey(z) === moveKey(m));
  /**
   * Puts a move beside the others, where the same kind of move for that player already was, so what comes after it still follows it. When it can't
   * count there it goes last. One that can't stand with it is taken out. The message says each of those.
   */
  const place = (m) => {
    const sameMove = (z) => z.k === m.k && z.id === m.id, now = book.plan.moves, i = now.findIndex(sameMove), last = now.filter((z) => !sameMove(z)).concat(m), result = (list) => withMoves(list).items[list.indexOf(m)];
    let next = i < 0 ? last : now.flatMap((z, k) => (k === i ? [m] : sameMove(z) ? [] : [z])), r = result(next), gone = [], moved = false;
    if (!r.ok && i >= 0 && last.indexOf(m) !== i) { const end = result(last); if (end.ok) { next = last; r = end; moved = true; } }
    if (!r.ok && r.kind === 'conflict') { gone = next.filter((z) => z !== m && z.k !== 'trade' && z.id === m.id); next = next.filter((z) => !gone.includes(z)); r = result(next); }
    return { next, r, gone, moved };
  };
  d.holds = holds; d.place = place;
  d.toggle = (m) => {
    const who = d.nameOf(m.id);
    if (holds(m)) return d.change(() => book.setMoves(book.plan.moves.filter((z) => moveKey(z) !== moveKey(m))), `${who}: out of “${book.plan.n}”.`);
    const { next, r, gone, moved } = place(m);
    if (!r.ok) return say(r.why);
    // what it came to on the day it was added, so a later change of price can be pointed out
    return d.change(() => book.setMoves(next.map((z) => (z === m ? { ...m, n: who, was: r.d, since: leagueNow() } : z))), () => `${gone.length ? `${gone.map((g) => moveWords(d, g)).join(' and ')} taken out, because it can’t go with this. ` : ''}${moved ? 'Now last in the scenario, because it needs the moves before it. ' : ''}In “${book.plan.n}”. ${d.next} cap room: ${words(d.x.room[1])}.${book.kept ? '' : ' This browser won’t keep it after this visit.'}`);
  };
  d.takeOut = (m) => d.change(() => book.setMoves(book.plan.moves.filter((z) => moveKey(z) !== moveKey(m))), () => `Taken out. ${d.next} cap room: ${words(d.x.room[1])}.`);
  // a step made in another scenario opens that one again, and says so
  const step = (go, word) => { const was = book.plan.id; d.change(go, () => (book.plan.id === was ? `${word}.` : word === 'Undone' ? `Undone in “${book.plan.n}”, which is open again.` : `Done again. “${book.plan.n}” is open.`)); };
  d.undo = () => step(() => book.undo(), 'Undone'); d.redo = () => step(() => book.redo(), 'Done again');
  d.inPlan = (id) => book.plan.moves.some((m) => touches(m, id));
  d.movesOf = (id) => book.plan.moves.filter((m) => m.k !== 'trade' && m.id === id);
  d.plain = plain; return d;
}

// ---------- words ----------
/** The same words after a comma or a colon. */
export const midway = (t) => (/^[A-Z]{2}/.test(t) ? t : t[0].toLowerCase() + t.slice(1));
/** A saved scenario in its own season, with the contracts and prices it was saved with, for the words about it. */
export function savedView(d, s) {
  const season = seasonOf(s.snap) ?? d.E.base, Y = [0, 1, 2, 3].map((k) => season + k), fixed = (value) => ({ value, enumerable: true });
  const terms = (id) => { const t = s.snap.team?.[id] ?? s.snap.other?.[id] ?? null; return t && { ...t, tg: t.tag }; };
  return Object.create(d, { Y: fixed(Y), next: fixed(Y[1]), season: fixed(season), terms: fixed(terms) });
}
export const savedOn = (s) => (Number.isFinite(s.at) ? `Saved ${at(s.at)}` : 'The day it was saved wasn’t kept');
const YEARS = { 1: 'one year', 2: 'two years', 3: 'three years' };
export const pickWords = (d, key) => { const [year, round, from] = key.split('-'); return `${year} round ${round}${from === d.me ? '' : ` (${d.teamOf(from)})`}`; };
/** One move in a few words: "Extend two years, $24,000 a year". */
export function moveWords(d, m) {
  const x = d.terms(m.id);
  if (m.k === 'trade') return `Trade with ${d.teamOf(m.fid)}`;
  if (m.k === 'cut') return m.at === 'end' ? 'Cut after the season' : 'Cut now';
  if (m.k === 'mym') return `MYM, ${YEARS[m.years]}${x ? ` at ${usd(x.y[d.E.cur])}` : ''}`;
  if (m.k === 'up') return 'Move up from the taxi squad';
  if (m.k === 'opt') return `Use the rookie option${x?.op ? `, ${usd(x.op)}` : ''}`;
  if (m.k === 'tag') return `Tag, ${tagPrice(x)}`;
  if (m.k === 'ext') { const v = x?.[`e${m.years}`]; return `Extend ${YEARS[m.years]}${v == null ? '' : m.first != null ? `, ${usd(m.first)} then ${usd(v * 2 - m.first)}` : `, ${usd(v)}${m.years === 2 ? ' a year' : ''}`}`; }
  if (m.k === 'rs') return `Restructure, ${(m.to ?? []).map((v, i) => `${usd(v)} in ${d.next + i}`).join(', ')}`;
  return 'Move';
}
export const tagPrice = (x) => (x?.tg?.p == null ? 'price not known' : `estimate ${x.tg.al ? 'at least ' : ''}${usd(x.tg.p)}`);
/** Whether a plan's totals rest on a tag price. x: the plan worked out. Every total that does says so until the league sets the prices. */
export const tagCounted = (x) => x.items.some((z) => z.m.k === 'tag' && z.ok && !z.done);
export const tagTotals = (x, next) => (tagCounted(x) ? h('p', { class: 'muted fo-est' }, `Tag prices are estimates until the league sets them for ${next}, so these totals are too.`) : null);
/** "Send … Get …" for one trade. */
export function tradeWords(d, m) {
  const side = (ids, picks, cash) => [...ids.map((i) => d.nameOf(i)), ...picks.map((k) => pickWords(d, k)), ...(cash ? [`${usd(cash)} in traded salary`] : [])].join(', ') || 'nothing';
  return `Send ${side(m.out, m.po, m.cs)}. Get ${side(m.in, m.pi, m.cg)}.`;
}
export const signedWords = (v) => (v === 0 ? usd(0) : `${v > 0 ? '+' : ''}${usd(v)}`);
/** A change in room, with a range or an open end said in words. */
export const changeWords = (a) => (known(a) ? signedWords(a) : lo(a) != null && hi(a) != null ? `${signedWords(lo(a))} to ${signedWords(hi(a))}` : lo(a) != null ? `${signedWords(lo(a))} or better` : hi(a) != null ? `${signedWords(hi(a))} or worse` : 'Not known');
/** A whole number of thousands stays whole; anything else keeps one decimal, so half a thousand is never rounded away. */
export const shortOne = (v) => { const a = Math.abs(v); return (v < 0 ? '−' : '') + (a % 1000 === 0 || a < 1000 ? moneyCompact(a) : `$${(a / 1000).toFixed(1)}K`); };
/** The same amount in the least room: "$48K", "$48K+", "at most $48K". */
export const shortWords = (a) => (known(a) ? shortOne(a) : lo(a) == null && hi(a) == null ? 'Not known' : hi(a) == null ? `${shortOne(lo(a))}+` : lo(a) == null ? `at most ${shortOne(hi(a))}` : `${shortOne(lo(a))} to ${shortOne(hi(a))}`);
/** Both lengths; the page shows the short one where there is little room. */
export const Amount = (a) => { const long = words(a), short = shortWords(a); return h('span', { class: 'fo-amt' }, h('span', { class: 'is-long' }, long), h('span', { class: 'is-short', 'aria-hidden': 'true' }, short)); };
/** A count, or "at least 1" when what was used before this plan isn't known. */
export const howMany = (n) => (known(n) ? String(n) : lo(n) == null ? 'Not known' : `at least ${lo(n)}`);
export const countWords = (n) => `${n} ${n === 1 ? 'move' : 'moves'}`;

const clockParts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const dayParts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' });
/** The weekday and time when that says which day; the date when it is further off. */
const briefParts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: '2-digit' });
const tidy = (s) => s.replace(/\u202f/g, ' ');
export const at = (ms) => `${tidy(clockParts.format(new Date(ms)))} ET`, brief = (ms, now) => tidy((ms - now < 6 * DAY ? briefParts : dayParts).format(new Date(ms)));
export const leftWords = (ms, now) => { const t = ms - now; if (t <= 0) return 'closed'; const hours = Math.floor(t / 36e5); return hours >= 48 ? `${Math.round((Date.parse(easternDay(ms / 1000)) - Date.parse(easternDay(now / 1000))) / DAY)} days left` : hours >= 1 ? `${hours} h ${Math.floor((t % 36e5) / 6e4)} min left` : `${Math.floor(t / 6e4)} min left`; };

// ---------- contract windows: [kind, closes, words for when it opens or null] ----------
export const opensAt = (w) => (w[2] ? w[1] - 14 * DAY : null);
/** A player's windows that haven't closed, open ones first. */
export function windowsOf(d, id) {
  const p = d.E.players.get(id);
  return (p?.win ?? []).map((w) => (w[2] && d.now >= opensAt(w) ? [w[0], w[1], null] : w)).filter((w) => w[1] > d.now).sort((a, b) => (a[2] ? 1 : 0) - (b[2] ? 1 : 0) || a[1] - b[1]);
}
export const windowWords = (d, id) => windowsOf(d, id).map((w) => (w[2] ? `${KIND[w[0]]} opens ${w[2]} ET and closes ${at(w[1])}` : `${KIND[w[0]]} closes ${at(w[1])}`)).join('. ');
/** The next windows to close on this roster: [{ kind, closes, ids }]. */
export function closingNext(d) {
  const list = d.team.rows.flatMap((r) => windowsOf(d, r.id).filter((w) => !w[2]).map((w) => [r.id, w])).sort((a, b) => a[1][1] - b[1][1]), out = [];
  for (const [id, w] of list) { const same = out.find((g) => g.kind === w[0] && g.closes === w[1]); if (same) same.ids.push(id); else out.push({ kind: w[0], closes: w[1], ids: [id] }); }
  return out;
}

// ---------- small pieces ----------
/** A player's name that opens Quick look on his contract. */
export const NameLink = (d, id, was) => (d.player(id) ? h('button', { type: 'button', class: 'fo-nm', 'data-player': id, on: { click: (e) => openPlayerProfile(id, e.currentTarget, { tab: 'Contract' }) } }, d.nameOf(id)) : h('span', null, d.nameOf(id, was)));
export const Go = (label, href, cls = 'fo-nm') => h('a', { class: cls, href }, label);
export const H = (title, side = null) => h('h3', { class: 'fo-h' }, h('span', null, title), side);
export const small = (...x) => h('small', null, ...x);
export const button = (label, onClick, { variant, pressed, disabled, fk, name, expanded, controls } = {}) => h('button', { type: 'button', class: `ubtn${variant ? ` ${variant}` : ''}`, 'aria-pressed': pressed === undefined ? null : String(pressed), 'aria-expanded': expanded === undefined ? null : String(expanded), 'aria-controls': controls || null, disabled: disabled || null, 'data-fk': fk || null, 'aria-label': name || null, on: { click: onClick } }, label);
/** Whole dollars from a box: nothing typed, or less than nothing, is none. */
export const typed = (v) => { const n = Math.round(Number(v)); return n > 0 ? n : 0; };
/** Highest salary next season first; one that isn't known goes last. */
export const byPay = (a, b) => (lo(b.y[1]) ?? -1) - (lo(a.y[1]) ?? -1);
/** options: [[value, words]] */
export const select = (id, label, options, value, onChange, { hidden = true } = {}) => { const node = h('select', { class: 'field', id, 'aria-label': hidden ? label : null, on: { change: (e) => onChange(e.target.value, e.target) } }, options.map(([v, t]) => h('option', { value: v, selected: v === value || null }, t))); return hidden ? node : h('label', { class: 'fo-inline' }, `${label} `, node); };
/** head: [label, 'l' for a left column]. rows: arrays of cells, or { class, cells }. stack: on a phone each row becomes a list with every column's name beside its value. */
export const table = (caption, head, rows, { cls = '', foot = null, stack = false } = {}) => h('div', { class: 'fo-sc', role: 'region', tabindex: '0', 'aria-label': `${caption}, scrolls sideways` }, h('table', { class: `fo-t ${stack ? 'fo-aslist ' : ''}${cls}`.trim(), role: stack ? 'table' : null }, h('caption', { class: 'sr-only' }, caption),
  h('thead', { role: stack ? 'rowgroup' : null }, h('tr', { role: stack ? 'row' : null }, head.map((c) => { const [label, side] = [].concat(c); return h('th', { scope: 'col', class: side || null, role: stack ? 'columnheader' : null }, label); }))),
  h('tbody', { role: stack ? 'rowgroup' : null }, rows.map((r) => { const { class: c, cells } = Array.isArray(r) ? { cells: r } : r; return h('tr', { class: c || null, role: stack ? 'row' : null }, cells.map((v, i) => { const [label, side] = [].concat(head[i] ?? ['']); return h(i === 0 ? 'th' : 'td', { scope: i === 0 ? 'row' : null, class: side || null, role: stack ? (i === 0 ? 'rowheader' : 'cell') : null, 'data-label': stack && i > 0 && v !== '' && typeof label === 'string' ? label : null }, stack && i > 0 && v !== '' ? h('div', null, v) : v); })); }), foot)));
export const Tag = (text, tone) => h('span', { class: `fo-tag${tone ? ` ${tone}` : ''}` }, text);
export const Choice = (label, options, value, onChange) => h('div', { class: 'useg', role: 'group', 'aria-label': label }, options.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(v === value), 'data-fk': `${label}:${v}`, on: { click: () => onChange(v) } }, t)));

let line = null, timer = null;
/** What just happened, on screen long enough to read and once for a screen reader. */
export function say(text) {
  if (!line?.isConnected) { line = h('p', { class: 'fo-say', hidden: true }); (document.querySelector('#ups-main') ?? document.body).append(line); }
  const inside = document.querySelector('.dc-said'); if (inside) { inside.textContent = text; inside.hidden = false; }   // the page's own line can't be seen while a window is over it
  line.textContent = text; line.hidden = false; clearTimeout(timer); timer = setTimeout(() => { line.hidden = true; }, Math.max(6000, text.length * 70));
  releaseAnnouncement('front-office'); announce('front-office', text);
}
/** To another page of the plan, taking along what was just said: drawing the next page clears this one. */
export function goTo(href) {
  if (location.hash === href) return;
  addEventListener('hashchange', () => setTimeout(() => { if (line && !line.hidden && !line.isConnected) (document.querySelector('#ups-main') ?? document.body).append(line); }, 0), { once: true });
  location.hash = href;
}
export { words, known, lo, hi, usd, LIM, CAP };

/** The team as last season's contracts leave it: whose ended, who can be tagged. Once contracts have rolled over that is the last confirmed copy, for the players MFL still
 *  lists here; gone: it lists none of them any more, so who can be tagged can't be shown. */
export function endingOf(d){
 const last=lastConfirmed(d.snapshot);if(d.team.season!==d.next||!last)return {team:d.team,tags:tagStatus(d.team),gone:false};
 const team=officeTeam(last,d.me),here=rows=>rows.filter(r=>d.terms(r.id)&&d.player(r.id)?.franchiseId===d.me),all=tagStatus(team),sides=all.sides.map(s=>({...s,can:here(s.can),review:here(s.review)})),sum=k=>sides.reduce((n,s)=>n+s[k].length,0);
 const total=sum('can'),review=sum('review');return {team,tags:{...all,sides,total,review},gone:!total&&!review&&all.total+all.review>0};
}
