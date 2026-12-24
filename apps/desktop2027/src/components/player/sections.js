// The player page's sections, drawn once for Quick look and for the full page. Every number comes from src/data (player_index, player_stats, cap_team).
//   x: { p, index, snapshot, me, view, facts, full, redraw(), open(id), start(action, opener) }     body(x, tab) -> Node[]
import { h, uid } from '../../lib/dom.js';
import { s, Meter, StackBar, UprightBar } from '../../lib/svg.js';
import { Segmented } from '../controls/controls.js';
import { Money } from '../money/money.js';
import { franchiseById } from '../../data/sim_franchises.js';
import { playerName, contractText, moveText } from '../../data/player_index.js';
import { officeTeam } from '../../data/cap_team.js';
import { dateLabel, timeLabel, snapshotDateLabel, moneyExact, contractType } from '../../format/index.js';
import { POSITION_WORDS, LOG_COLUMNS, LAST_WEEK, logRows, sumWeeks, sumBoxes, inPool, statRows, signature, nextGames, opponentText, recentForm, payFacts, beside } from '../../data/player_stats.js';
import { dataOf } from './facts.js';
import { canStart, actionNote, connected } from '../kit/act.js';
import { Choices } from '../front_office/choices.js';
import { PointsButton } from './points_earned.js';
import { PLAYER_NEWS_ON } from '../../data/news_switch.js';

export const TABS = Object.freeze(['Overview', 'Performance', 'Game log', 'Contract', 'Schedule', ...(PLAYER_NEWS_ON ? ['News'] : []), 'History']);
const DASH = '—', one = (v) => (v == null ? DASH : v.toFixed(1)), money = (v) => Money({ value: v }), exact = (v) => (v < 0 ? '−' : '') + moneyExact(Math.abs(v));
/** "5th most", and plain "the most" for the first. */
export const mostWords = (n) => (n === 1 ? 'the most' : `${ordinal(n)} most`);
export const ordinal = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
const rank = (pos, r) => (r ? pos + r.rank : DASH), weeksText = (a, b) => (b < a ? 'no finished weeks yet' : a === b ? `Week ${a}` : `Weeks ${a}–${b}`);
export const teamName = (id) => franchiseById(id)?.name ?? 'A UPS team that isn’t identified';
const listWords = (w) => (w.length < 2 ? w.join('') : `${w.slice(0, -1).join(', ')} and ${w.at(-1)}`);
const words = (p) => POSITION_WORDS[p.pos] ?? 'players';
const day = (at) => dateLabel(at * 1000).replace(/^\w+ /, '');

let level = 3;   // under his name, which is the page's h1 on the full page and an h2 in Quick look
const Section = (title, under, children, { tools = null, cls = '' } = {}) => h('section', { class: `pp-s ${cls}`.trim() }, h('div', { class: 'pp-sh' }, h(`h${level}`, null, title), tools), under ? h('p', { class: 'pp-mu' }, under) : null, children);
const Text = (...t) => h('p', { class: 'pp-p' }, ...t);
const how = (label, lines) => h('details', { class: 'pp-how' }, h('summary', null, label), lines.map((t) => h('p', null, t)));
const table = (caption, head, rows, cls = '') => h('div', { class: 'pp-scroll', role: 'region', tabindex: '0', 'aria-label': caption }, h('table', { class: `pp-table ${cls}`.trim() }, h('caption', { class: 'sr-only' }, caption),
  h('thead', null, h('tr', null, head.map(([label, left]) => h('th', { scope: 'col', class: left ? 'l' : null }, label)))), h('tbody', null, rows)));
const cells = (list, attrs) => h('tr', attrs, list.map((c) => (Array.isArray(c) ? h('td', { class: 'l' }, c[0]) : h('td', null, c))));

/** What to say in place of figures that aren't here. null when they are. */
function waiting(x, read, what, name, args) {
  if (dataOf(read)) return read.state === 'stale' ? h('p', { class: 'pp-mu' }, `Couldn’t be refreshed. This is from ${timeLabel(read.readAt)}.`) : null;
  const again = () => h('button', { type: 'button', class: 'ubtn sm', on: { click: () => x.facts.retry(name, args) } }, 'Try again');
  const text = { loading: `Loading ${what}…`, not_connected: `${what[0].toUpperCase()}${what.slice(1)} need the league connection, which this copy doesn’t have.`, signed_out: `Sign in to see ${what}.`, unavailable: `The league has no ${what} for him right now.` }[read?.state] ?? `Couldn’t load ${what}.`;
  return h('p', { class: 'pp-wait', role: read?.state === 'loading' ? 'status' : null }, text, ' ', ['failed', 'unavailable'].includes(read?.state) ? again() : null);
}

export function injuryLine(p, date) {
  const as = snapshotDateLabel(date);
  if (p.injury) return `${p.injury.status} · ${[p.injury.detail ?? 'injury not recorded', p.injury.expectedReturn ? `expected back ${p.injury.expectedReturn}` : null].filter(Boolean).join(' · ')} · MFL injury list, ${as}`;
  if (p.injuryRead === null) return 'MFL’s injury list isn’t available';
  return p.injuryRead ? `Not on MFL’s injury list, ${as}` : 'Injury listings cover players on UPS rosters only';
}
/** Weeks without a score, in words. Null when there is nothing to explain. */
export function coverageLine(p, through) {
  const weeks = through < 1 ? 'the season so far' : weeksText(1, through);
  if (p.fullSeason) return !p.games ? `No scores in ${weeks}.` : p.gaps ? `In ${weeks}, MFL has no score for him in ${p.gaps}${p.gaps === 1 ? ' week' : ' weeks'}${p.bye ? ' besides the bye.' : '. His bye may be one of them.'}` : null;
  if (!p.games) return `No UPS scores in ${weeks}. Scores are kept only for weeks a player is on a UPS active roster.`;
  if (!p.gaps) return null;
  return `In ${weeks}, ${p.gaps}${p.gaps === 1 ? ' week has' : ' weeks have'} no UPS score, so the total can be lower than his full season. Scores are kept only for weeks a player is on a UPS active roster.`;
}

// ---------- which weeks ----------
const PERIODS = ['Regular season', 'Playoffs', 'All weeks'];
const hasPlayoffs = (x) => x.index.through > x.index.regularThrough;
const period = (x) => (hasPlayoffs(x) && PERIODS.includes(x.view.period) ? x.view.period : PERIODS[0]);
const inPeriod = (x) => (w) => (period(x) === 'All weeks' || (period(x) === 'Playoffs' ? w > x.index.regularThrough : w <= x.index.regularThrough));
const periodText = (x) => ({ 'Regular season': weeksText(1, x.index.regularThrough), Playoffs: weeksText(x.index.regularThrough + 1, x.index.through) + (x.index.through < LAST_WEEK ? ' so far' : ''), 'All weeks': weeksText(1, x.index.through) })[period(x)];
const PeriodPick = (x, where) => (hasPlayoffs(x) ? Segmented({ name: `pp-per-${where}`, label: 'Which weeks', options: PERIODS.map((id) => ({ id, label: id })), value: period(x), onChange: (v) => { x.view.period = v; x.redraw(); } }) : null);
const rowsOf = (x) => logRows(x.p, dataOf(x.facts.box), dataOf(x.facts.games));

// ---------- overview ----------
/** Weeks without a score, said once under the figures. */
const gaps = (x) => { const line = coverageLine(x.p, x.index.regularThrough); return line ? h('p', { class: 'pp-mu pp-gap' }, line) : null; };
function season(x) {
  const { p, index } = x, sum = sumWeeks(rowsOf(x).filter((r) => inPeriod(x)(r.week))), regular = period(x) === PERIODS[0], title = `${index.season} season`;
  if (!p.finishes.some((f) => f.points !== null)) return Section(title, null, Text(p.injury?.status === 'Suspended' ? 'Suspended. ' : null, `No scores in ${index.season}.`, ' ', gaps(x)));
  const fig = (value, small) => h('div', null, h('b', null, value), h('small', null, small));
  const against = (r) => (r ? `, ${rank(p.pos, r)} of ${r.of}` : '');
  return Section(title, periodText(x), [sum ? h('div', { class: 'pp-figs' }, fig(one(sum.total), `points${regular ? against(p.pointsRank) : ''}`), fig(one(sum.average), `a game${regular ? (p.ppgRank ? against(p.ppgRank) : ', too few games to rank') : ''}`),
    fig([String(sum.top), h('span', null, ` of ${sum.games}`)], 'top-12 weeks'), fig(one(sum.best), 'best week'), fig(one(sum.lowest), 'lowest week')) : Text('No score in these weeks.'), gaps(x)], { tools: PeriodPick(x, 'season') });
}
export const cutWords = (row) => (!row?.cut ? 'Cut cost not known' : row.cut.cost === null || row.cut.cost === undefined ? 'Cut cost not known' : row.cut.cost === 0 ? 'Free to cut today' : `${exact(row.cut.cost)} to cut today`);
/** His line in his own team's Front Office: contract, cut cost and what can be done. */
export const officeRow = (x) => (x.p.franchiseId && x.snapshot.contracts ? officeTeam(x.snapshot, x.p.franchiseId).rows.find((r) => r.id === x.p.id) ?? null : null);
function takes(x) {
  const { p, index } = x, out = [], form = recentForm(p), pay = payFacts(index, p), row = officeRow(x), c = p.contract;
  if (form) out.push([`${one(form.lately)} a game lately, ${one(form.before)} a game before that`, `Last 4 games (Weeks ${listWords(form.weeks)}) and the ${form.games - 4} before them.`]);
  if (pay.pay && pay.scoring) out.push([`Paid ${rank(p.pos, pay.pay)}, scoring ${rank(p.pos, pay.scoring)}`, `Of ${pay.pay.of} rostered ${words(p)}.${pay.like ? ` ${pay.like.players} who score like him are paid about ${exact(pay.like.salary)}. He is paid ${exact(c.currentSalary)}.` : ''}`]);
  const allowed = dataOf(x.facts.allowed), next = nextGames(p, dataOf(x.facts.games), allowed, index.through)[0];
  if (next?.allows) out.push([`Next: ${opponentText(next.game)}`, `${next.game.opponent} allows ${one(next.allows.perGame)} a game to ${words(p)}, ${mostWords(next.allows.rank)} of ${next.allows.of} teams${allowed.prior ? ` in ${allowed.season}` : ''}.`]);
  if (c) out.push(c.endSeason === index.season ? ['Contract ends this season', `${cutWords(row)}.`] : [`Signed through ${c.endSeason}`, `${c.salarySchedule[1] === null || c.salarySchedule[1] === undefined ? '' : `${exact(c.salarySchedule[1])} next season. `}${cutWords(row)}.`]);
  if (!out.length) return null;
  return Section('Scouting report', null, [h('ul', { class: 'pp-takes' }, out.slice(0, 4).map(([a, b]) => h('li', null, h('b', null, a), b))), how('How this is worked out', [
    'Lately means the last four games with a score. These are plain averages of what happened, not a forecast. Four games is a small sample.',
    `Pay and scoring ranks use the same list: rostered players at his position, ${weeksText(1, index.regularThrough)}. “Score like him” means veterans within 20% of his points a game.`,
    allowed ? `Opponent ranks count points allowed to the position${allowed.from ? `, ${allowed.prior ? `${allowed.season} ` : ''}${weeksText(allowed.from, allowed.to)}` : ''}.` : null].filter(Boolean))]);
}
const MODES = ['Points', 'Finish', 'UPS team'];
function chart(x) {
  const { p } = x, rows = rowsOf(x), known = rows.filter((r) => r.points !== null);
  if (!known.length) return Section('Week by week', null, Text(`No scores in ${x.index.season}.`));
  const mode = MODES.includes(x.view.mode) ? x.view.mode : MODES[0], teams = [...new Set(rows.map((r) => r.franchiseId).filter(Boolean))];
  const slot = (r) => (r.franchiseId ? teams.indexOf(r.franchiseId) % 4 : null), reading = h('div', { class: 'pp-read', 'aria-live': 'polite' }), host = h('div', { class: 'pp-chart' });
  let picked = rows.find((r) => r.week === x.view.week) ?? known.at(-1);
  const read = (r) => reading.replaceChildren(...weekWords(x, r));
  const choose = (r) => { picked = r; x.view.week = r.week; read(r); host.querySelectorAll('.pp-hit').forEach((n) => n.classList.toggle('is-on', Number(n.dataset.week) === r.week)); };
  const draw = (W) => {
    const tight = W < 560, col = W / rows.length, mid = (i) => i * col + col / 2, sum = sumWeeks(rows.filter((r) => inPeriod(x)(r.week))), ids = [0, 1, 2, 3, 4].map(() => uid('pp-hatch')), parts = [];
    const fill = (r) => (r.started === false || r.franchiseId === null ? { fill: `url(#${ids[slot(r) ?? 4]})`, class: `line-${slot(r) ?? 'none'}` } : { class: `c${slot(r) + 1} line-${slot(r)}` });
    const quiet = (r, i) => s('text', { x: mid(i), y: 194 }, r.bye ? 'Bye' : '–'), faded = (r) => (inPeriod(x)(r.week) ? null : 'is-faded');
    if (mode === 'Points') {
      const most = Math.max(1, ...known.map((r) => r.points)), y = (v) => 200 - (Math.max(0, v) / most) * 165;
      rows.forEach((r, i) => parts.push(r.points === null ? quiet(r, i) : s('g', { class: faded(r) }, s('rect', { ...fill(r), x: i * col + col * 0.12, width: col * 0.76, y: y(r.points), height: Math.max(2, 200 - y(r.points)), rx: 2 }), s('text', { class: 'v', x: mid(i), y: y(r.points) - 7 }, tight ? Math.round(r.points) : one(r.points)))));
      if (sum) parts.push(s('line', { class: 'avg', x1: 0, x2: W, y1: y(sum.average), y2: y(sum.average) }));
    } else if (mode === 'Finish') {
      const cap = Math.min(48, Math.max(24, ...rows.map((r) => r.place).filter(Boolean))), y = (v) => 28 + (Math.min(v, cap) / cap) * 160;
      parts.push(s('rect', { class: 'top', x: 0, width: W, y: 20, height: y(12) - 20 }), s('text', { class: 'start', x: 0, y: 16 }, 'Top 12'), s('polyline', { class: 'path', points: rows.map((r, i) => (r.place ? `${mid(i)},${y(r.place)}` : '')).join(' ') }));
      rows.forEach((r, i) => parts.push(r.place ? s('g', { class: r.place <= 12 ? 'dot is-top' : 'dot' }, s('circle', { cx: mid(i), cy: y(r.place), r: tight ? 11 : 17 }), s('text', { x: mid(i), y: y(r.place) + 5 }, r.place)) : quiet(r, i)));
    } else (teams.length ? teams : [null]).forEach((t, k) => { const y = 30 + k * 56; parts.push(s('text', { class: 'start v', x: 0, y: y - 8 }, t ? teamName(t) : 'Not on a UPS roster')); rows.forEach((r, i) => { if (r.franchiseId === t) parts.push(s('rect', { ...fill(r), x: i * col + 1, width: col - 2, y, height: 24, rx: 2 })); }); });
    const H = Math.max(242, mode === 'UPS team' ? 30 + teams.length * 56 + 60 : 0), low = H - 242;
    const svg = s('svg', { class: 'pp-ch', viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': `${mode} by week for ${playerName(p)}. ${known.map((r) => `Week ${r.week}, ${one(r.points)}${r.place ? `, ${p.pos}${r.place}` : ''}`).join('; ')}` },
      s('defs', null, ids.map((id, i) => s('pattern', { id, width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, s('rect', { class: i < 4 ? `c${i + 1}` : 'cn', width: 3.4, height: 7 })))),
      rows.map((r, i) => s('rect', { class: `pp-hit${r === picked ? ' is-on' : ''}`, 'data-week': r.week, x: i * col, y: 0, width: col, height: H, on: { click: () => choose(r), mouseover: () => read(r), mouseout: () => read(picked) } })),
      s('g', { class: 'over' }, parts, rows.map((r, i) => [s('text', { x: mid(i), y: 218 + low }, r.week), s('text', { class: r.place && r.place <= 12 ? 't' : 'v', x: mid(i), y: 236 + low }, r.place ? (tight ? '' : '#') + r.place : '')]),
        hasPlayoffs(x) ? s('line', { class: 'cut', x1: x.index.regularThrough * col, x2: x.index.regularThrough * col, y1: 4, y2: H - 2 }) : null));
    host.replaceChildren(svg);
  };
  let width = 0; new ResizeObserver((e) => { const w = Math.round(e[0].contentRect.width); if (w && w !== width) { width = w; draw(Math.max(300, w)); } }).observe(host);
  read(picked);
  const step = (d) => { const i = rows.indexOf(picked) + d; if (rows[i]) choose(rows[i]); };
  const under = { Points: 'Points, with his average as the dotted line.', Finish: `Finish among ${words(p)} each week.`, 'UPS team': 'Who had him, and whether he started.' }[mode] + (hasPlayoffs(x) ? ' Weeks after the line are playoffs.' : '');
  const swatch = (cls, text) => h('span', null, s('svg', { class: `pp-key-i ${cls}`, viewBox: '0 0 12 12', 'aria-hidden': 'true' }, cls === 'hatch' ? [2, 6, 10].map((v) => s('line', { x1: v - 4, y1: 12, x2: v + 4, y2: 0 })) : s('rect', { class: cls, width: 12, height: 12, rx: 2 })), text);
  return Section('Week by week', under, [host, h('div', { class: 'pp-key' }, teams.map((t, i) => swatch(`c${(i % 4) + 1}`, teamName(t))), rows.some((r) => r.started !== true && r.points !== null) ? swatch('hatch', 'Not in a UPS lineup') : null),
    h('div', { class: 'pp-reading' }, h('button', { type: 'button', class: 'ubtn sm', 'aria-label': 'Week before', on: { click: () => step(-1) } }, '‹'), reading, h('button', { type: 'button', class: 'ubtn sm', 'aria-label': 'Week after', on: { click: () => step(1) } }, '›'))],
  { tools: Segmented({ name: 'pp-mode', label: 'What the chart shows', options: MODES.map((id) => ({ id, label: id })), value: mode, onChange: (v) => { x.view.mode = v; x.redraw(); } }) });
}
/** His points for a finished week, which open how they were earned. */
const Earned = (x, r, cls = '') => (r.points === null ? h('b', null, DASH) : PointsButton({ playerId: x.p.id, name: playerName(x.p), week: r.week, official: r.points, pos: x.p.pos, className: cls }, h('b', null, one(r.points))));
function weekWords(x, r) {
  const { p } = x, columns = LOG_COLUMNS[p.pos] ?? [], line = r.line?.map((v, i) => (v === null ? null : `${v.toLocaleString('en-US')} ${columns[i][0]}`)).filter(Boolean).join(' · ');
  return [h('b', null, `Week ${r.week}${r.game ? ` ${opponentText(r.game)}` : r.bye ? ', bye' : ''}`), [r.result ? ` · ${r.result}` : '', r.points === null ? '' : ` · ${one(r.points)} points${r.place ? `, ${p.pos}${r.place} of ${r.of}` : ''}`, ` · ${r.franchiseId ? (r.started ? 'Started for ' : 'Not in the lineup for ') + teamName(r.franchiseId) : 'Not in a UPS team’s week'}`].join(''),
    h('span', { class: 'pp-mu' }, line || (r.bye ? '' : dataOf(x.facts.box) ? 'No NFL statistics this week' : '')), r.points === null || !connected() ? null : PointsButton({ playerId: p.id, name: playerName(p), week: r.week, official: r.points, pos: p.pos, className: 'is-words' }, 'How they were earned')].filter(Boolean);
}
// ---------- statistics ----------
function statistics(x, all) {
  const { p, index } = x, title = all ? 'Statistics' : 'How he produces', when = period(x); if (!p.pos) return null;
  const pooled = when === PERIODS[0] ? x.facts.regular : when === 'All weeks' ? (x.facts.everyWeek ?? x.facts.regular) : x.facts.box, through = when === 'All weeks' ? index.through : index.regularThrough;
  const wait = waiting(x, pooled, when === 'Playoffs' ? 'weekly statistics' : 'season statistics', when === 'Playoffs' ? 'playerBox' : 'positionPool', when === 'Playoffs' ? undefined : { group: p.pos, through });
  const tools = all ? PeriodPick(x, 'stats') : null, options = { tools, cls: all ? 'is-wide' : '' };
  if (!dataOf(pooled)) return Section(title, periodText(x), wait, options);
  const data = when === 'Playoffs' ? { totals: sumBoxes(pooled.data.weeks.filter((w) => w.week > index.regularThrough).map((w) => w.box)), pool: null } : inPool(pooled.data, p.id);
  if (!data?.totals) return all || p.games ? Section(title, periodText(x), Text('No NFL statistics in these weeks.'), options) : null;
  const rows = statRows(p.pos, data.totals, data.pool, through), groups = [...new Set(rows.map((r) => r.group))], shown = all ? groups : groups.slice(0, 3);
  const block = (g) => h('div', null, h(`h${level + 1}`, null, g), rows.filter((r) => r.group === g).slice(0, all ? undefined : groups.length > 2 ? 3 : 5).map((r) => h('div', { class: 'pp-stat' }, h('span', null, r.label), h('b', null, r.text ?? DASH), r.rank?.above == null ? h('span') : Meter(r.rank.above), h('span', { class: 'pp-rk' }, r.rank ? `${ordinal(r.rank.rank)} of ${r.rank.of}` : ''))));
  return Section(title, `${periodText(x)}.${data.pool ? ` Ranks are among ${words(p)}.` : ''}`, [wait, when === PERIODS[0] ? source(signature(p.pos, data.totals)) : null, h('div', { class: 'pp-groups' }, shown.map(block)),
    all ? h('a', { class: 'ubtn', href: '#/statistics' }, 'More in Statistics') : h('button', { type: 'button', class: 'ubtn', on: { click: () => x.tab('Performance') } }, 'All his statistics')], options);
}
function source(sig) {
  if (!sig) return null;
  if (sig.kind === 'made') return h('div', { class: 'pp-made' }, sig.parts.map((q) => h('div', null, h('span', null, q.label), Meter((q.value / q.of) * 100, 'tall'), h('b', null, `${q.value} of ${q.of}`))));
  return [StackBar(sig.parts.map((q, i) => [`c${i + 1}`, (q.value / sig.total) * 100]), 'tall'), h('div', { class: 'pp-key' }, sig.parts.map((q, i) => h('span', null, s('svg', { class: 'pp-key-i', viewBox: '0 0 12 12', 'aria-hidden': 'true' }, s('rect', { class: `c${i + 1}`, width: 12, height: 12, rx: 2 })), `${q.label} ${q.value.toLocaleString('en-US')} ${sig.unit} (${Math.round((q.value / sig.total) * 100)}%)`)))];
}
// ---------- games ----------
function next(x) {
  const { p, index } = x, games = dataOf(x.facts.games), allowed = dataOf(x.facts.allowed), list = nextGames(p, games, allowed, index.through), now = index.projections;
  const hurt = p.injury ? h('p', { class: 'pp-p' }, h('b', null, p.injury.status === 'IR' ? 'Injured reserve' : p.injury.status), p.injury.detail ? `, ${p.injury.detail.toLowerCase()}` : '', '.', p.injury.expectedReturn ? ` Expected back ${p.injury.expectedReturn}.` : '', ' ', h('small', null, `MFL, ${snapshotDateLabel(index.injuriesDate)}`)) : p.injuryRead ? null : h('p', { class: 'pp-mu' }, injuryLine(p, index.injuriesDate) + '.');
  const games_ = !p.team ? Text(p.noTeam ? 'He isn’t on an NFL team.' : 'His NFL team isn’t listed.') : !games ? waiting(x, x.facts.games, 'NFL games', 'nflGames', {}) : !list.length ? Text('No games left this fantasy season.')
    : list.map(({ game, allows }) => h('div', { class: 'pp-game' }, h('span', { class: 'pp-mu' }, `Week ${game.week}`), h('b', null, opponentText(game)), h('span', { class: 'pp-tone' }, allows ? (allows.rank === 1 ? 'Most allowed' : `${ordinal(allows.rank)} most allowed`) : ''),
      h('small', null, [game.kickoff ? `${dateLabel(game.kickoff * 1000)}, ${timeLabel(game.kickoff * 1000)}` : null, allows ? `Allows ${one(allows.perGame)} a game to ${words(p)}${allowed.prior ? ` (${allowed.season})` : ''}` : null, now?.week === game.week && p.projected != null ? `${one(p.projected)} projected by MFL` : null].filter(Boolean).join('. '))));
  return Section('Next games', null, [hurt, games_]);
}
/** Finished weeks with what he did, then the weeks to come with what each opponent allows his position: a plain place among the 32 teams, no color and no advice. */
function schedule(x) {
  const { p, index } = x, wait = p.team ? waiting(x, x.facts.games, 'NFL games', 'nflGames', {}) : null, allowed = dataOf(x.facts.allowed), games = dataOf(x.facts.games), ahead = nextGames(p, games, allowed, index.through), last = Math.max(LAST_WEEK, index.through);
  const later = !p.team || !games ? [] : Array.from({ length: last - index.through }, (_, i) => index.through + 1 + i).map((week) => ({ week, next: ahead.find((n) => n.game.week === week) ?? null, bye: p.bye === week }));
  const to = `Allowed to ${p.pos ?? 'his position'}`, noRank = () => h('span', { class: 'pp-mu' }, 'Not ranked');
  const basis = allowed ? `Allowed is points a game to ${words(p)}${allowed.from ? `, ${allowed.prior ? `the ${allowed.season} season, ` : ''}${weeksText(allowed.from, allowed.to)}` : ''}. 1st gives up the most.` : null;
  return [later.length ? Section('Weeks ahead', basis, [allowed ? null : waiting(x, x.facts.allowed, 'what each defense allows', 'allowed', { week: Math.min(LAST_WEEK, index.through + 1) }), table(`${playerName(p)}, weeks ahead`, [['Week', 1], ['Game', 1], [to], ['Rank']], later.map(({ week, next: n, bye }) => cells([[String(week)], [n ? [opponentText(n.game), h('small', { class: 'pp-kick' }, n.game.kickoff ? `${dateLabel(n.game.kickoff * 1000)}, ${timeLabel(n.game.kickoff * 1000)}` : 'Time not set')] : bye ? 'Bye' : 'Not listed'],
    n?.allows ? one(n.allows.perGame) : n ? noRank() : DASH, n?.allows ? `${ordinal(n.allows.rank)} of ${n.allows.of}` : DASH])))]) : null,
  Section('Season schedule', 'Finished weeks.', [wait, table(`${playerName(p)}, season schedule`, [['Week', 1], ['Game', 1], ['Result', 1], ['His points'], ['Finish']], rowsOf(x).map((r) => cells([[String(r.week)], [r.bye ? 'Bye' : r.game ? opponentText(r.game) : DASH], [r.result ?? DASH], r.points === null ? DASH : Earned(x, r, 'is-plain'), r.place ? p.pos + r.place : DASH])))])].filter(Boolean);
}
/** ESPN's headlines for his NFL team, the ones about him first. Only the headline, its time and a link to ESPN's own page. Built, and off until news_switch.js says otherwise. */
function news(x) {
  const { p } = x; if (!p.team) return Section('News', null, Text('He isn’t on an NFL team.'));
  const read = x.facts.news(), got = dataOf(read), wait = waiting(x, read, 'news', 'nflNews', { team: p.team }); if (!got) return Section('News', null, wait);
  const about = got.items.filter((i) => i.players.includes(p.id)), rest = got.items.filter((i) => !about.includes(i));
  const list = (items) => h('ul', { class: 'pp-news' }, items.map((i) => h('li', null, h('a', { href: i.href, target: '_blank', rel: 'noopener noreferrer' }, i.headline, h('span', { class: 'sr-only' }, ' (opens a new tab)')), h('small', null, `ESPN · ${dateLabel(i.at)}, ${timeLabel(i.at)}`))));
  return [Section(`About ${playerName(p)}`, null, [wait, about.length ? list(about) : Text('No recent ESPN headline names him.')]), rest.length ? Section(`More about ${p.team}`, null, list(rest)) : null].filter(Boolean);
}
function gameLog(x) {
  const { p, index } = x, columns = LOG_COLUMNS[p.pos] ?? [], keep = inPeriod(x), rows = rowsOf(x).filter((r) => keep(r.week)).reverse(), later = period(x) === PERIODS[0] ? [] : [...p.later].reverse();
  const team = (r) => [r.franchiseId ? [teamName(r.franchiseId), r.started ? null : h('small', null, ' not in lineup')] : DASH];
  return Section('Game log', periodText(x), [waiting(x, x.facts.box, 'weekly statistics', 'playerBox'), table(`${playerName(p)}, game log`, [['Week', 1], ['Game', 1], ['Points'], ['Finish'], ...columns.map(([label]) => [label]), ['UPS team', 1]], [
    ...later.map((r) => cells([[String(r.week)], [DASH], Earned(x, r), 'Not ranked yet', ...columns.map(() => DASH), team({ franchiseId: r.lineup?.franchiseId, started: r.lineup?.started })])),
    ...rows.map((r) => cells([[String(r.week)], [r.bye ? 'Bye' : [r.game ? opponentText(r.game) : DASH, r.result ? h('small', null, ` ${r.result}`) : null]], Earned(x, r), r.place ? h('span', null, String(r.place), h('span', { class: 'pp-of' }, ` of ${r.of}`)) : DASH, ...columns.map((_, i) => r.line?.[i]?.toLocaleString('en-US') ?? DASH), team(r)], { class: r.week > index.regularThrough ? 'is-late' : null }))], 'pp-log'),
  index.missing ? h('p', { class: 'pp-mu' }, `${weeksText(index.missing.from, index.missing.to)} ${index.missing.from === index.missing.to ? 'isn’t' : 'aren’t'} ranked yet: not every player’s score is in.`) : null], { tools: PeriodPick(x, 'log') });
}
// ---------- contract ----------
function contract(x) {
  const { p, index } = x, c = p.contract; if (!c) return Section('Contract', null, Text(p.franchiseId ? 'No contract is recorded for him.' : 'Free agent. No UPS contract.'));
  const years = c.salarySchedule.slice(0, c.remainingYears), most = Math.max(1, ...years.filter((v) => v !== null)), row = officeRow(x), cut = row?.cut;
  const bars = years.length === 1 ? h('p', { class: 'pp-one' }, h('b', null, money(years[0])), ` in ${index.season}, his last season`) : h('div', { class: 'pp-years' }, years.map((v, i) => h('div', null, v === null ? 'Not recorded' : money(v), UprightBar(v === null ? 0 : Math.max(3, (v / most) * 100)), h('small', null, String(index.season + i)))));
  const charge = !cut ? null : [h('b', null, cutWords(row)), cut.cost && row.chargeSeason ? h('small', null, ` charged to ${row.chargeSeason}`) : null,
    cut.guaranteed && cut.earned != null && cut.cost != null ? [StackBar([['good', Math.min(100, (cut.earned / cut.guaranteed) * 100)], ['bad', (cut.cost / cut.guaranteed) * 100]]), h('small', null, `${exact(cut.earned)} earned of ${exact(cut.guaranteed)} guaranteed`)] : cut.why ? [h('br'), h('small', null, cut.why)] : null];
  return Section('Contract', contractText(c), [bars, charge]);
}
function terms(x) {
  const { p, index } = x, c = p.contract; if (!c) return null;
  const pay = payFacts(index, p).pay, type = contractType(c.contractStatus);
  return Section('Terms', null, [h('dl', { class: 'pp-terms' }, [['Type', [type.label, ...type.modifiers.map((m) => m.toLowerCase())].join(' · ')], ['Years left', String(c.remainingYears)], ['Final season', String(c.endSeason)], ['Total contract value', money(c.tcv)],
    ['Average annual value', c.aavSegments.length ? c.aavSegments.map((v, i) => [i ? ' / ' : null, money(v)]) : 'Not recorded'], ['Guarantee when signed', c.guaranteeAmbiguous ? 'More than one amount is recorded' : c.recordedGuarantee === null ? 'Not recorded' : money(c.recordedGuarantee)], pay ? ['Salary rank', `${rank(p.pos, pay)} of ${pay.of}`] : null].filter(Boolean).map(([k, v]) => [h('dt', null, k), h('dd', null, v)])),
  h('p', { class: 'pp-mu' }, `From MFL, ${snapshotDateLabel(index.contractsDate)}.`)]);
}
function choices(x) {
  const { p, me } = x, row = officeRow(x); if (!row?.actions?.length) return null;
  const mine = p.franchiseId === me, note = mine ? actionNote(me) : null;
  return Section(mine ? 'What you can do, and when' : `What ${teamName(p.franchiseId)} can do`, null, [row.actions.map((a) => {
    const go = mine && a.state === 'now' ? x.starts(row, a) : [];
    return h('div', { class: 'pp-do' }, h('b', null, a.label), go.length ? h('span', { class: 'pp-dos' }, go.map((b) => h('button', { type: 'button', class: 'ubtn', disabled: !canStart(me), 'aria-label': `Review: ${b.full}, ${playerName(p)}`, on: { click: (e) => x.start(b, e.currentTarget) } }, go.length > 1 ? b.label : 'Review'))) : h('span', { class: 'pp-mu' }, a.state === 'now' ? 'Now' : 'Later'),
      h('small', null, [a.when ? `${a.when[0].toUpperCase()}${a.when.slice(1)}.` : null, mine ? a.detail : (a.detail ?? '').replace('on your', 'on their')].filter(Boolean).join(' ')));
  }), note ? h('p', { class: 'pp-mu' }, note) : null]);
}
/** One recorded move with both teams named. */
export function moveWords(m) {
  if (m.kind === 'trade') return m.side === 'added' ? `Traded from ${teamName(m.partnerId)} to ${teamName(m.franchiseId)}` : `Traded from ${teamName(m.franchiseId)} to ${teamName(m.partnerId)}`;
  if (m.kind === 'commissioner') return `${m.side === 'added' ? 'Added to' : 'Removed from'} ${teamName(m.franchiseId)} by the commissioner`;
  return `${moveText(m)}${m.kind === 'ir' || m.kind === 'taxi' ? ', ' : ' by '}${teamName(m.franchiseId)}`;
}
/** His pick in the UPS Rookie Draft, under the name his team had that season. */
export const upsPick = (x) => (x.snapshot.draft?.history ?? []).filter((d) => String(d.playerId) === x.p.id).sort((a, b) => b.year - a.year)[0] ?? null;
function trail(x) {
  const { p, index } = x, pick = upsPick(x), log = p.moves.map((m) => [day(m.at), `${moveWords(m)}${m.amount ? `, ${exact(m.amount)}` : ''}${m.byCommissioner && m.kind !== 'commissioner' ? ' (entered by the commissioner)' : ''}`]);
  if (pick) log.push([String(pick.year), `Drafted ${pick.round}.${String(pick.slot).padStart(2, '0')} in the UPS Rookie Draft${pick.teamName ? ` by ${pick.teamName}` : '. The team isn’t on record'}`]);
  const from = pick && pick.year < index.season ? `${index.season} moves and his UPS draft. Moves ${pick.year === index.season - 1 ? `in ${pick.year}` : `from ${pick.year} to ${index.season - 1}`} aren’t shown.` : `${index.season} moves.`;
  return Section('How he got here', from, log.length ? log.map(([when, what]) => h('div', { class: 'pp-step' }, h('span', { class: 'pp-mu' }, when), h('span', null, what))) : Text(`No moves in ${index.season}.`));
}
/** The kind of contract in words. Older records say only "BL" or "Veteran". */
const typeWords = (status) => { if (!status) return DASH; const t = contractType(status); return t.recognized ? t.label : t.modifiers[0] ?? status; };
function pastContracts(x) {
  const { p, index } = x, c = p.contract, read = x.facts.contracts(), past = dataOf(read), missing = h('span', { class: 'pp-mu' }, 'Not recorded'); if (!c && !past?.seasons.length) return null;
  const now = c ? [cells([[String(index.season)], [teamName(p.franchiseId)], money(c.currentSalary), String(c.endSeason), [contractType(c.contractStatus).label]], { class: 'is-me' })] : [];
  const old = (past?.seasons ?? []).map((r) => cells([[String(r.season)], [r.team ?? missing.cloneNode(true)], r.salary === null ? missing.cloneNode(true) : money(r.salary), r.through === null ? DASH : String(r.through), [typeWords(r.status)]]));
  return Section('Contract history', null, [table(`${playerName(p)}, contracts by season`, [['Season', 1], ['Team', 1], ['Salary'], ['Through'], ['Type', 1]], [...now, ...old]),
    h('p', { class: 'pp-mu' }, past ? (past.seasons.length ? 'One line a season, as the league recorded it, under the team’s name that season.' : 'The league has no earlier contracts on record.') : read.state === 'loading' ? 'Reading earlier seasons…' : read.state === 'failed' ? 'Contracts from earlier seasons couldn’t be read right now.' : 'Contracts from earlier seasons aren’t connected here yet.')]);
}
/** Where the player stands on the NFL team, from ESPN's depth chart. Everyone at the same spot, in order. */
function depthChart(x) {
  const { p } = x; if (!p.team) return null; const read = x.facts.depth(), chart = dataOf(read), title = 'NFL depth chart';
  if (!chart) return Section(title, null, Text(read.state === 'loading' ? 'Reading the depth chart…' : 'The NFL depth chart isn’t available right now.'));
  const spots = chart.rows.filter((r) => r.players.some((q) => q.id === p.id)); if (!spots.length) return Section(title, `${p.team}, from ESPN`, Text('Not listed on the depth chart.'));
  const person = (q) => (q.id && q.id !== p.id && x.index.byId.get(q.id) ? h('button', { type: 'button', class: 'pp-link', on: { click: () => x.open(q.id) } }, q.name) : q.id === p.id ? h('b', null, q.name) : q.name);
  return Section(title, `${p.team}, from ESPN${chart.at ? `, as of ${dateLabel(chart.at)}, ${timeLabel(chart.at)}` : ', time not known'}${read.state === 'stale' ? '. It couldn’t be read again' : ''}`, spots.map((r) => h('div', { class: 'pp-step' }, h('span', { class: 'pp-mu' }, r.slot), h('span', null, r.players.flatMap((q, i) => [i ? ', ' : '', `${i + 1}. `, person(q), q.injury ? ` (${q.injury})` : ''])))));
}
// ---------- other players and other seasons ----------
function peers(x) {
  const { p, index } = x, list = beside(index, p); if (!list.length) return null;
  return Section(`Beside the top ${words(p)}`, weeksText(1, index.regularThrough), [table(`Top ${words(p)}`, [['Player', 1], ['Points'], ['A game'], ['Salary']], list.map((q) => cells([[[`${q.pointsRank.rank}. `, q.id === p.id ? playerName(q) : h('button', { type: 'button', class: 'pp-link', on: { click: () => x.open(q.id) } }, playerName(q))]], one(q.points), one(q.ppg), q.contract ? money(q.contract.currentSalary) : DASH], { class: q.id === p.id ? 'is-me' : null }))),
    h('button', { type: 'button', class: 'ubtn', on: { click: () => x.compareTop(list.filter((q) => q.id !== p.id).slice(0, 3)) } }, 'Compare him with the top three')]);
}
function career(x) {
  const { p, index } = x, past = dataOf(x.facts.seasons), wait = waiting(x, x.facts.seasons, 'earlier seasons', 'playerSeasons');
  const rows = [p.games ? { season: index.season, games: p.games, points: p.points, pointsRank: p.pointsRank?.rank ?? null, averageRank: p.ppgRank?.rank ?? null, now: true } : null, ...(past?.seasons ?? []).filter((r) => r.season < index.season && r.games)].filter(Boolean);
  if (!rows.length) return Section('UPS seasons', null, wait ?? Text('No scored seasons yet.'));
  const old = rows.filter((r) => !r.now).map((r) => r.season), gaps = old.length ? old[0] - old.at(-1) + 1 - old.length : 0, avg = (r) => (r.games ? r.points / r.games : null), most = Math.max(0.1, ...rows.map(avg).filter((v) => v !== null)), held = (past?.seasons ?? []).some((r) => r.pending);
  return Section('UPS seasons', `${past ? 'Earlier seasons are complete. ' : ''}${p.games ? `${index.season} is ${weeksText(1, index.regularThrough)}.` : ''}${gaps ? ` ${gaps === 1 ? 'One season has' : `${gaps} seasons have`} no record.` : ''}`, [wait,
    table(`${playerName(p)}, season by season`, [['Season', 1], ['Games'], ['Points'], ['Rank'], ['A game'], [h('span', { class: 'sr-only' }, 'Points a game as a bar')], ['Rank']], rows.map((r) => cells([[String(r.season)], String(r.games), one(r.points), r.pointsRank ? p.pos + r.pointsRank : DASH, one(avg(r)), avg(r) === null ? null : Meter(Math.max(0, avg(r) / most) * 100), r.averageRank ? p.pos + r.averageRank : DASH], { class: r.now ? 'is-me' : null })), 'pp-seasons'),
    held ? h('p', { class: 'pp-mu' }, 'A missing rank for an earlier season is still being checked.') : null]);
}
// ---------- the page ----------
export function body(x, tab) {
  level = x.full ? 2 : 3;
  const two = (a, b) => (x.full ? [h('div', { class: 'pp-two' }, h('div', null, a), h('div', null, b))] : [...a, ...b]);
  if (tab === 'Performance') return [statistics(x, true), ...two([career(x)], [peers(x)])];
  if (tab === 'Game log') return [chart(x), gameLog(x)];
  if (tab === 'Contract') return two([contract(x), Choices(x), choices(x)], [terms(x), pastContracts(x), trail(x)]);
  if (tab === 'Schedule') { const parts = schedule(x); return parts.length > 1 ? two([parts[0]], [parts[1]]) : parts; }
  if (tab === 'News') return [news(x)];
  if (tab === 'History') return two([career(x)], [pastContracts(x), trail(x)]);
  const scored = x.p.finishes.some((f) => f.points !== null);
  return two([season(x), takes(x), ...(scored ? [chart(x), statistics(x, false)] : [career(x)])], [next(x), contract(x), peers(x), depthChart(x), trail(x)]);
}
