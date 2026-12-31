// The player page's sections, drawn once for Quick look and for the full page. Every number comes from src/data (player_index, player_stats, cap_team).
//   x: { p, index, snapshot, me, view, facts, full, redraw(), open(id), start(action, opener) }     body(x, tab) -> Node[]
import { expiring } from '../../data/expiring.js';
import { h, uid } from '../../lib/dom.js';
import { s, Meter, StackBar, UprightBar } from '../../lib/svg.js';
import { Segmented } from '../controls/controls.js';
import { Money } from '../money/money.js';
import { franchiseById } from '../../data/sim_franchises.js';
import { playerName, contractText, moveText } from '../../data/player_index.js';
import { tagHold } from '../../data/tag_holds.js';
import { officeTeam, extensionPrice, cutEffect } from '../../data/cap_team.js';
import { leagueNow } from '../../live/league_clock.js';
import { recordedAav } from '../../data/contract_text.js';
import { dateLabel, timeLabel, snapshotDateLabel, moneyExact, contractType } from '../../format/index.js';
import { POSITION_WORDS, LOG_COLUMNS, viewColumns, LAST_WEEK, logRows, sumWeeks, sumBoxes, inPool, statRows, signature, nextGames, opponentText, recentForm, payFacts, beside } from '../../data/player_stats.js';
import { ask, dataOf } from './facts.js';
import { careerOf, playoffsNow, seasonLine, pointsByTeam, savedChances } from '../../data/profile_saved.js';
import { shareSums } from '../../data/shares.js';
import { wholeContract, guaranteeYears, changesIn, LOG_SEASON } from '../../data/contract_facts.js';
import { wholeTrade } from '../../data/whole_trade.js';
import { askStatistics } from '../../data/statistics_ask.js';
import { scoringYears, scoringText, SCORING_CHANGES } from '../../data/scoring_seasons.js';
import { reviewReason } from '../../data/contract_review.js';
import { returnOf, ROSTER_PLACE } from '../../data/injury_list.js';
import { todayOr } from '../../data/today.js';
import { KINDS } from '../../data/contract_log.js';
import { openDialog } from '../dialog/dialog.js';
import { statisticsBook } from '../../data/statistics_model.js';
import { SMALL_WORDS, availability, leftOutWords, missedWords, rosterWeeks, scoreLadder, scoringSplit, startableWeeks, topTwelveWeeks, usualSplit } from '../../data/starter_level.js';
import { SplitBar, SplitKey, SplitPanel, SplitSum } from './split.js';
import { RedZone, COVERED, hasRedZone } from './red_zone.js';
import { ReviewTag } from './browse.js';
import { canStart, actionNote, connected, TagNote } from '../kit/act.js';
import { ProfileDecision } from '../front_office/decision.js';
import { ActionTag, actionKey } from '../front_office/action_tag.js';
import { ContractHistory } from './contract_past.js';
import { PointsButton } from './points_earned.js';
import { PLAYER_NEWS_ON } from '../../data/news_switch.js';
import { cutState, oldPrices } from '../front_office/price_state.js';
import { playerStories } from '../standings/center_mentions.js';
import { pendingScores } from '../standings/as_of.js';
import { issueHref } from '../standings/center_reader.js';
import { issueTitle } from '../standings/center_verified.js';
import { changeText, halfUpText } from '../../data/half_up.js';
import { columnName } from '../../data/statistics_columns.js';
import { XFP_CREDIT, XFP_MEANS, XFP_POSITIONS, expectedBook, expectedReader, expectedWhen, gapWords, overText, shownOf, statusWords, unpricedWords, xfpStatus, xfpText } from '../../data/expected_points.js';
import { isCommissioner } from '../commissioner/access.js';

export const TABS = Object.freeze(['Overview', 'Performance', 'Game log', 'Contract', 'Schedule', ...(PLAYER_NEWS_ON ? ['News'] : []), 'History']);
const DASH = '—', one = (v) => (v == null ? DASH : halfUpText(v)), money = (v) => Money({ value: v }), exact = (v) => (v < 0 ? '−' : '') + moneyExact(Math.abs(v));
/** "5th most", and plain "the most" for the first. */
export const mostWords = (n) => (n === 1 ? 'the most' : `${ordinal(n)} most`);
export const ordinal = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
const rank = (pos, r) => (r ? pos + r.rank : DASH), weeksText = (a, b) => (b < a ? 'no finished weeks yet' : a === b ? `Week ${a}` : `Weeks ${a}–${b}`);
export const teamName = (id) => franchiseById(id)?.name ?? 'A UPS team that isn’t identified';
const listWords = (w) => (w.length < 2 ? w.join('') : `${w.slice(0, -1).join(', ')} and ${w.at(-1)}`);
const words = (p) => POSITION_WORDS[p.pos] ?? 'players';
const day = (at) => dateLabel(at * 1000).replace(/^\w+ /, '');

let level = 3;   // under his name, which is the page's h1 on the full page and an h2 in Quick look
const Section = (title, under, children, { tools = null, cls = '' } = {}) => h('section', { class: `pp-s ${cls}`.trim() }, h('div', { class: 'pp-sh' }, h('div', { class: 'pp-st' }, h(`h${level}`, null, title), under ? h('p', { class: 'pp-mu' }, under) : null), tools), children);
const Text = (...t) => h('p', { class: 'pp-p' }, ...t);
const how = (label, lines) => h('details', { class: 'pp-how' }, h('summary', null, label), lines.map((t) => h('p', null, t)));
const table = (caption, head, rows, cls = '') => h('div', { class: 'pp-scroll', role: 'region', tabindex: '0', 'aria-label': caption }, h('table', { class: `pp-table ${cls}`.trim() }, h('caption', { class: 'sr-only' }, caption),
  h('thead', null, h('tr', null, head.map(([label, left, more]) => h('th', { scope: 'col', class: left ? 'l' : null, ...more }, label)))), h('tbody', null, rows)));
const cells = (list, attrs) => h('tr', attrs, list.map((c) => (Array.isArray(c) ? h('td', { class: 'l' }, c[0]) : h('td', null, c))));

/** What to say in place of figures that aren't here. null when they are. */
function waiting(x, read, what, name, args) {
  if (dataOf(read)) return read.state === 'stale' ? h('p', { class: 'pp-mu' }, `Couldn’t be refreshed. This is from ${timeLabel(read.readAt)}.`) : null;
  const again = () => h('button', { type: 'button', class: 'ubtn sm', on: { click: () => x.facts.retry(name, args) } }, 'Try again');
  const text = { loading: `Loading ${what}…`, not_connected: `${what[0].toUpperCase()}${what.slice(1)} need the league connection, which isn’t available here.`, signed_out: `Sign in to see ${what}.`, unavailable: `The league has no ${what} for him right now.` }[read?.state] ?? `Couldn’t load ${what}.`;
  return h('p', { class: 'pp-wait', role: read?.state === 'loading' ? 'status' : null }, text, ' ', ['failed', 'unavailable'].includes(read?.state) ? again() : null);
}

/** What MFL's return date is worth. A date that has gone by says so and says nothing about his health. */
export function returnWords(injury, date) {
  const r = returnOf(injury, { season: Number(String(date).slice(0, 4)), today: todayOr(date) }); if (r.kind === 'none') return null;
  return r.kind === 'seasonEnd' ? 'out through season end, by MFL’s date' : r.passed ? `MFL’s return date, ${r.date}, has passed and his return isn’t confirmed` : `MFL’s return date is ${r.date}, not confirmed`;
}
export function injuryLine(p, date) {
  const as = snapshotDateLabel(date);
  if (p.injury) return `${p.injury.status} · ${[p.injury.detail ?? 'injury not recorded', returnWords(p.injury, date)].filter(Boolean).join(' · ')} · MFL injury list, ${as}`;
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
  const against = (r) => (r ? `, ${rank(p.pos, r)} of ${r.of}` : ''), twelve = regular ? topTwelveWeeks(p, index) : null;   // a quarterback's: the same figure as Performance and Compare
  return Section(title, periodText(x), [sum ? h('div', { class: 'pp-figs' }, fig(one(sum.total), `points${regular ? against(p.pointsRank) : ''}`), fig(one(sum.average), `a game${regular ? (p.ppgRank ? against(p.ppgRank) : ', too few games to rank') : ''}`),
    twelve ? fig(`${Math.round(twelve.share)}%`, `Top-12 %, ${twelve.top} of ${twelve.games} ${twelve.games === 1 ? 'game' : 'games'}`) : fig([String(sum.top), h('span', null, ` of ${sum.games}`)], `weeks in the top 12 at ${p.pos ?? 'his position'}`), fig(one(sum.best), 'best week'), fig(one(sum.lowest), 'lowest week')) : Text('No score in these weeks.'), regular ? fourShort(x) : null, gaps(x)], { tools: PeriodPick(x, 'season') });
}
/** The same four parts in two lines, under his season's figures. */
function fourShort({ p, index }) {
  const t = scoringSplit(p, index), all = startableWeeks(p, index), usual = usualSplit(p.pos, index); if (!t || !all) return null;
  return h('div', { class: 'split-short' }, h('p', null, SplitSum(t, all), '.', usual ? h('small', null, ` UPS ${p.pos} starters: ${Math.round(usual.share.boom + usual.share.start)}%.`) : null, t.small ? h('small', null, ` ${SMALL_WORDS}`) : null), SplitBar(t), SplitKey(t));
}
/** His regular-season games in four parts, beside UPS starters at his position. Nothing in a season whose 0.0 weeks haven't been checked. */
function fourParts(x) {
  const { p, index } = x, t = scoringSplit(p, index), all = startableWeeks(p, index); if (!t || !all) return null; const usual = usualSplit(p.pos, index), line = scoreLadder(index)[p.pos], up = usual ? usual.share.boom + usual.share.start : null;
  return Section('Boom to bust', `${weeksText(1, index.regularThrough)}, games he played`, [h('p', { class: 'pp-p' }, SplitSum(t, all), '. ', up === null ? null : `UPS ${p.pos} starters: ${Math.round(up)}%.`, t.small ? ` ${SMALL_WORDS}` : ''),
    SplitPanel(t, usual, p.pos), how('How the four are set', [`Boom: a top-${line.boom} score at ${p.pos} that week. Startable only: the rest of the top ${line.line}, about how many ${p.pos}s UPS teams start in a week. Below starter level: under that line, with at least half the points of the last startable score. Bust: less than half.`, `${usual?.games ? `UPS starters are the ${usual.games} games UPS teams started a ${p.pos} in, over the same weeks. ` : ''}It describes what happened. It isn’t a grade or a forecast. A game he missed isn’t in it.`])]);
}
/** A quarterback's Top-12, in a section of its own: a fixed place among NFL quarterbacks, which is neither one of the four parts nor the line UPS teams' lineups set. */
function topTwelve(x) {
  const { p, index } = x, t = topTwelveWeeks(p, index); if (!t) return null;
  return Section('Top-12', `${weeksText(1, index.regularThrough)}, games he played`, [h('p', { class: 'pp-p' }, h('b', null, `${Math.round(t.share)}%`), `, ${t.top} of ${t.games} ${t.games === 1 ? 'game' : 'games'}`, t.small ? `. ${SMALL_WORDS}` : ''),
    how('What counts', ['A game he finished among the week’s top 12 NFL quarterbacks in UPS points, whether or not a UPS team had him or started him. Ties at 12th all count, and a game he missed isn’t in it.', 'It isn’t part of Boom to bust, and it doesn’t use the startable line, which counts how many quarterbacks UPS teams start.'])]);
}
/** How often he was there to play, from the NFL's weekly rosters: every week left out is said. A game he played always counts, and a listing's reason isn't on record. */
function there(x) {
  const { p, index } = x, weeks = rosterWeeks(statisticsBook(), index, p.id); if (weeks === undefined) return null; const a = availability(p, index, weeks), left = a && leftOutWords(a);
  return Section('Availability', weeksText(1, index.regularThrough), [a ? h('p', { class: 'pp-p' }, a.share === null ? 'No game applies' : [h('b', null, `${Math.round(a.share)}%`), `, ${a.played} of ${a.of} ${a.of === 1 ? 'game' : 'games'} he could have played`], left ? `. Weeks left out: ${left}` : '', '.', a.small && a.of ? ` ${SMALL_WORDS}` : '') : h('p', { class: 'pp-p' }, 'No NFL roster has him this season.'), a?.missed.length ? h('p', { class: 'pp-p' }, `Missed: ${missedWords(a)}.`) : null,
    how('What counts', ['Games he was active with no UPS score, inactive, suspended, exempt or on a reserve list count against him. A game he played without an MFL score can be counted as missed. Weeks on a practice squad or with no NFL team are left out. A bye is neither.', 'It comes from the NFL’s weekly rosters, which give no reason for a listing. A game with an MFL score counts as played, whatever they called him. It doesn’t change his PPG or any rank.'])]);
}
/** What a cut costs today. With no price it says which kind of "no": loading, under review or not available, as Front Office does. */
export const cutWords = (row, me) => { const state = row?.cut ? cutState(me, row) : 'Not available'; return state ? (row?.cut?.either ? `Cut penalty: free or ${exact(row.cut.either)}` : `Cut penalty ${state.toLowerCase()}`) : row.cut.cost === 0 ? 'No penalty to cut him today' : `${exact(row.cut.cost)} penalty to cut him today${row.chargeSeason ? `, on the ${row.chargeSeason} cap` : ''}`; };
/** What a cut takes off and puts on, season by season: salary and penalty are different amounts, and often land in different seasons. */
const effectLines = (row, season) => (cutEffect(row, season)?.years ?? []).filter((y, i) => i < 2 || y.released || y.penalty).map((y) => h('p', { class: 'pp-p' }, h('b', null, `${y.season} cap: `), y.released ? `${exact(y.released)} salary off` : 'no salary to take off', y.penalty === null ? ', penalty not known.' : y.penalty ? `, ${exact(y.penalty)} penalty on. Net ${y.net < 0 ? `${exact(-y.net)} less room` : y.net ? `${exact(y.net)} more room` : 'no change'}.` : ', no penalty.'));
/** The same as a sentence, with the reason when there is no price. */
const cutSentence = (row, me) => `${cutWords(row, me)}.${row?.cut && cutState(me, row) && row.cut.why ? ` ${row.cut.why}` : ''}`;
/** His line in his own team's Front Office: contract, cut cost and what can be done. */
export const officeRow = (x) => (x.p.franchiseId && x.snapshot.contracts ? officeTeam(x.snapshot, x.p.franchiseId).rows.find((r) => r.id === x.p.id) ?? null : null);
function takes(x) {
  const { p, index } = x, out = [], form = recentForm(p), pay = payFacts(index, p), row = officeRow(x), c = p.contract;
  if (form) out.push([`${one(form.lately)} PPG lately, ${one(form.before)} a game before that`, `Last 4 games (Weeks ${listWords(form.weeks)}) and the ${form.games - 4} before them.`]);
  if (pay.pay && pay.scoring) out.push([`Paid ${rank(p.pos, pay.pay)}, scoring ${rank(p.pos, pay.scoring)}`, `Of ${pay.pay.of} rostered ${words(p)}.${pay.like ? ` ${pay.like.players} who score like him are paid about ${exact(pay.like.salary)}. He is paid ${exact(c.currentSalary)}.` : ''}`]);
  const allowed = dataOf(x.facts.allowed), next = nextGames(p, dataOf(x.facts.games), allowed, index.through, leagueNow())[0];
  if (next?.allows) out.push([`Next: ${opponentText(next.game)}`, `${next.game.opponent} allows ${one(next.allows.perGame)} per game to ${words(p)}, ${mostWords(next.allows.rank)} of ${next.allows.of} teams${allowed.prior ? ` in ${allowed.season}` : ''}.`]);
  if (c) out.push(c.endSeason === index.contractSeason ? [expiring(row)?.why ?? 'Expiring this season', cutSentence(row, x.me)] : [`Signed through ${c.endSeason}`, `${c.salarySchedule[1] === null || c.salarySchedule[1] === undefined ? '' : `${exact(c.salarySchedule[1])} next season. `}${cutSentence(row, x.me)}`]);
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
/** Which season Performance and the game log show: this one, or an earlier one he has saved scores in. */
const seasonsOf = (x) => (x.facts.past ?? []).map((r) => r.season);
const chosen = (x) => (x.view.season && seasonsOf(x).includes(x.view.season) ? x.view.season : null);
const SeasonPick = (x, where) => { const list = seasonsOf(x); if (!list.length) return null; const id = uid('pp-season');
  return h('label', { class: 'pp-pick', for: id }, 'Season', h('select', { id, class: 'field', 'data-fk': `pp-season-${where}`, on: { change: (e) => { const y = Number(e.target.value); x.view.season = y === x.index.season ? null : y; x.view.openWeek = null; x.redraw(); } } }, [x.index.season, ...list].map((y) => h('option', { value: y, selected: y === (chosen(x) ?? x.index.season) }, String(y))))); };
const pickers = (...list) => { const got = list.filter(Boolean); return got.length ? h('div', { class: 'pp-tools-row' }, got) : null; };
/** Opens Statistics on this player with his position's columns. */
const InStatistics = (x, text, set) => h('button', { type: 'button', class: 'ubtn', on: { click: () => { askStatistics({ pos: x.p.pos, query: playerName(x.p), set }); x.leave('#/statistics'); } } }, text);
function statistics(x, all) {
  const { p, index } = x, title = all ? 'Statistics' : 'How he produces', when = period(x); if (!p.pos) return null;
  const y = all ? chosen(x) : null; if (y) return pastStatistics(x, y);
  const pooled = when === PERIODS[0] ? x.facts.regular : when === 'All weeks' ? (x.facts.everyWeek ?? x.facts.regular) : x.facts.box, through = when === 'All weeks' ? index.through : index.regularThrough;
  const wait = waiting(x, pooled, when === 'Playoffs' ? 'weekly statistics' : 'season statistics', when === 'Playoffs' ? 'playerBox' : 'positionPool', when === 'Playoffs' ? undefined : { group: p.pos, through });
  const tools = all ? pickers(PeriodPick(x, 'stats'), SeasonPick(x, 'stats')) : null, options = { tools, cls: all ? 'is-wide' : '' };
  if (!dataOf(pooled)) return Section(title, periodText(x), wait, options);
  const partOf = (from, to) => savedChances(x.facts.book, index, p, from, to), late = when === 'Playoffs' ? sumBoxes(pooled.data.weeks.filter((w) => w.week > index.regularThrough).map((w) => w.box)) : null;
  const data = when === 'Playoffs' ? { totals: late && { ...late, ...shareSums(partOf(index.regularThrough + 1, index.through)) }, pool: null } : inPool(pooled.data, p.id);
  if (!data?.totals) return all || p.games ? Section(title, periodText(x), Text('No NFL statistics in these weeks.'), options) : null;
  const rows = statRows(p.pos, data.totals, data.pool, through).filter((r) => r.value !== null || !pooled.saved);
  const from = when === 'Playoffs' ? index.regularThrough + 1 : 1, to = when === PERIODS[0] ? index.regularThrough : index.through;
  const zone = all && hasRedZone(p.pos) ? RedZone({ book: x.facts.book, season: index.season, from, to, id: p.id, pos: p.pos, attempts: data.totals.rush_att, posOf: (id) => index.byId.get(id)?.pos, ordinal, heading: level + 1, partOf: (to_) => partOf(from, to_) }) : null, blocks = statBlocks(rows, all, zone, Boolean(data.pool));
  return Section(title, `${periodText(x)}.${data.pool ? ` Ranks are among ${words(p)}.` : ''}`, [wait, when === PERIODS[0] ? source(signature(p.pos, data.totals)) : null, blocks, all && rows.some((r) => r.value === null) ? h('p', { class: 'pp-mu' }, 'A dash is a statistic nobody has for him in these weeks. It isn’t a zero.') : null, all && data.pool && rows.some((r) => r.value !== null && r.sample && r.sample.had < r.sample.least) ? h('p', { class: 'pp-mu' }, 'A rate that says “needs” has no rank: it comes from fewer chances than the number beside it.') : null, all && p.pos === 'PN' ? h('p', { class: 'pp-mu' }, 'Net average is left out until it can match the official figure.') : null,
    all ? InStatistics(x, 'More in Statistics', 'every') : h('button', { type: 'button', class: 'ubtn', on: { click: () => x.tab('Performance') } }, 'All his statistics')], options);
}
/** zone: the red-zone rushing block, last. When it has figures, the ones it covers leave the older list. */
function statBlocks(list, all, zone = null, ranks = true) {
  const rows = zone?.known ? list.filter((r) => !COVERED.includes(r.label)) : list, groups = [...new Set(rows.map((r) => r.group))], shown = all ? groups : groups.slice(0, 3);
  return h('div', { class: 'pp-groups' }, shown.map((g) => h('div', null, h(`h${level + 1}`, null, g), rows.filter((r) => r.group === g).slice(0, all ? undefined : groups.length > 2 ? 3 : 5).map((r) => h('div', { class: 'pp-stat' }, h('span', null, columnName(r.group, r.label)), h('b', null, r.text ?? DASH), r.rank?.above == null ? h('span') : Meter(r.rank.above), h('span', { class: 'pp-rk' }, r.rank ? `${ordinal(r.rank.rank)} of ${r.rank.of}` : ranks && r.value !== null && r.sample && r.sample.had < r.sample.least ? `needs ${r.sample.least}` : ''))))), zone?.node);
}
// ---------- expected points ----------
/** Comparable PPG, xFP/G and vs. xFP for the season the page shows, then every season on record. Only for the four positions it is made for, and only when this copy has it. */
function expected(x) {
  const { p, index } = x, book = expectedBook(); if (!book || !XFP_POSITIONS.includes(p.pos)) return null;
  const y = chosen(x), line = y ? seasonLine(x.facts.book, index, p, y) : { index, p }; if (!line) return null;
  const seasons = [index.season, ...seasonsOf(x)].map((s) => { const l = s === index.season ? { index, p } : seasonLine(x.facts.book, index, p, s), r = l ? expectedReader(l.index) : null; return l && l.p.games && r.here && r.of(l.p) ? { season: s, l, r, of: r.of(l.p) } : null; }).filter(Boolean);
  const now = seasons.find((s) => s.season === line.index.season); if (!now) return null;
  const status = xfpStatus(line.p.pos), where = `${line.index.season}, ${weeksText(1, line.index.regularThrough)}, a game`;
  // each season stands on the status of the position he played that season; the one the figures above already say isn't said again on every row
  const mark = (s) => xfpStatus(s.l.p.pos), hidden = (s) => mark(s) === 'suspended' && !isCommissioner(), row = (s) => cells([[`${s.season}${s.l.p.pos === line.p.pos ? '' : `, as a ${s.l.p.pos}`}`], String(s.of.used), one(s.l.p.ppg), ...(hidden(s) ? [h('span', { class: 'muted' }, 'Suspended'), DASH, DASH] : [cell(s, 'cppg'), mark(s) === 'validated' || (mark(s) === status && status === 'provisional') ? cell(s, 'xfp') : [cell(s, 'xfp'), h('small', null, ' ', mark(s) === 'suspended' ? 'Suspended' : 'Provisional')], cell(s, 'xpm')].map((c) => (Array.isArray(c) ? h('span', null, c) : c)))], { class: s === now ? 'is-me' : null });
  const fig = (key, name) => { const v = shownOf(now.of, key), at = now.r.rank(line.p, key); return h('div', null, h('b', null, v === null ? DASH : key === 'xpm' ? overText(v) : xfpText(v)), h('small', null, name, at ? h('span', null, `, ${line.p.pos}${at.rank} of ${at.of}`) : null)); };
  const few = !now.r.enough(line.p) && status !== 'suspended' ? `Not ranked: ${now.of.used} of the ${line.index.ppgMinimum} games it takes.` : null, notes = [...[...new Set([line.p.pos, ...seasons.map((s) => s.l.p.pos)])].map((pos) => statusWords(pos, xfpStatus(pos))), ...(hidden(now) ? [] : [few, unpricedWords(now.of), gapWords(now.of)]), line.index === index ? expectedWhen(index) : null].filter(Boolean);
  const cell = (s, key) => { const v = shownOf(s.of, key); return v === null ? DASH : key === 'xpm' ? overText(v) : xfpText(v); };
  return Section('Expected points', where, [hidden(now) ? null : h('div', { class: 'pp-figs' }, h('div', null, h('b', null, one(line.p.ppg)), h('small', null, 'PPG, his official figure')), fig('cppg', 'Comparable PPG'), fig('xfp', status === 'validated' ? 'xFP/G' : `xFP/G, ${status === 'suspended' ? 'Suspended' : 'Provisional'}`), fig('xpm', 'vs. xFP')),
    notes.map((t) => h('p', { class: 'pp-mu' }, t)),
    seasons.length > 1 && !seasons.every(hidden) ? table(`${playerName(p)}, expected points by season`, [['Season', 1], ['Games'], ['PPG'], ['Comparable PPG'], ['xFP/G'], ['vs. xFP']], seasons.map(row), 'pp-seasons pp-xfp') : null,
    how('What these mean', [...XFP_MEANS.map(([k, t]) => `${k}: ${t}`), XFP_CREDIT])]);
}
/** An earlier season: the whole UPS regular season, which is all that is kept of its NFL statistics. */
function pastStatistics(x, y) {
  const line = seasonLine(x.facts.book, x.index, x.p, y), options = { tools: pickers(SeasonPick(x, 'stats')), cls: 'is-wide' }, weeks = weeksText(1, line.index.regularThrough), pos = line.p.pos;
  if (!line.totals) return Section('Statistics', `${y}, ${weeks}`, Text('No NFL statistics that season.'), options);
  const rows = statRows(pos, line.totals, line.pool, line.index.regularThrough).filter((r) => r.value !== null);
  const zone = hasRedZone(pos) ? RedZone({ book: x.facts.book, season: y, from: 1, to: line.index.regularThrough, id: line.p.id, pos, attempts: line.totals.rush_att, posOf: (id) => line.index.byId.get(id)?.pos, ordinal, heading: level + 1, partOf: () => line.chances }) : null;
  return Section('Statistics', `${y}, ${weeks}, for ${line.p.team ?? 'an NFL team that isn’t recorded'}. Ranks are among ${POSITION_WORDS[pos] ?? 'players'} that season.`, [source(signature(pos, line.totals)), statBlocks(rows, true, zone), h('p', { class: 'pp-mu' }, 'NFL statistics for an earlier season cover the UPS regular season as a whole, not single weeks or the playoffs.')], options);
}
function source(sig) {
  if (!sig) return null;
  if (sig.kind === 'made') return h('div', { class: 'pp-made' }, sig.parts.map((q) => h('div', null, h('span', null, q.label), Meter((q.value / q.of) * 100, 'tall'), h('b', null, `${q.value} of ${q.of}`))));
  return [StackBar(sig.parts.map((q, i) => [`c${i + 1}`, (q.value / sig.total) * 100]), 'tall'), h('div', { class: 'pp-key' }, sig.parts.map((q, i) => h('span', null, s('svg', { class: 'pp-key-i', viewBox: '0 0 12 12', 'aria-hidden': 'true' }, s('rect', { class: `c${i + 1}`, width: 12, height: 12, rx: 2 })), `${q.label} ${q.value.toLocaleString('en-US')} ${sig.unit} (${Math.round((q.value / sig.total) * 100)}%)`)))];
}
// ---------- games ----------
function next(x) {
  const { p, index } = x, games = dataOf(x.facts.games), allowed = dataOf(x.facts.allowed), list = nextGames(p, games, allowed, index.through, leagueNow()), now = index.projections, back = p.injury ? returnWords(p.injury, index.injuriesDate) : null;
  const hurt = p.injury ? h('p', { class: 'pp-p' }, h('b', null, p.injury.status === 'IR' ? 'Injured reserve' : p.injury.status), p.injury.detail ? `, ${p.injury.detail.toLowerCase()}` : '', '. ', back ? `${back[0].toUpperCase()}${back.slice(1)}. ` : '', h('small', null, `MFL, ${snapshotDateLabel(index.injuriesDate)}`)) : h('p', { class: 'pp-mu' }, injuryLine(p, index.injuriesDate) + '.');
  const games_ = !p.team ? Text(p.noTeam ? 'He isn’t on an NFL team.' : 'His NFL team isn’t listed.') : !games ? waiting(x, x.facts.games, 'NFL games', 'nflGames', {}) : !list.length ? Text('No games left this fantasy season.')
    : list.map(({ game, allows }) => h('div', { class: 'pp-game' }, h('span', { class: 'pp-mu' }, `Week ${game.week}`), h('b', null, opponentText(game)), h('span', { class: 'pp-tone' }, allows ? (allows.rank === 1 ? 'Most allowed' : `${ordinal(allows.rank)} most allowed`) : ''),
      h('small', null, [game.kickoff ? `${dateLabel(game.kickoff * 1000)}, ${timeLabel(game.kickoff * 1000)}` : null, allows ? `Allows ${one(allows.perGame)} per game to ${words(p)}${allowed.prior ? ` (${allowed.season})` : ''}` : null, now?.week === game.week && p.projected != null ? `${one(p.projected)} projected by MFL` : null].filter(Boolean).join('. '))));
  return Section('Next games', null, [hurt, games_]);
}
/** Finished weeks with what he did, then the weeks to come with what each opponent allows his position: a plain place among the 32 teams, no color and no advice. */
function schedule(x) {
  const { p, index } = x, wait = p.team ? waiting(x, x.facts.games, 'NFL games', 'nflGames', {}) : null, allowed = dataOf(x.facts.allowed), games = dataOf(x.facts.games), ahead = nextGames(p, games, allowed, index.through, leagueNow()), last = Math.max(LAST_WEEK, index.through);
  const later = !p.team || !games ? [] : Array.from({ length: last - index.through }, (_, i) => index.through + 1 + i).map((week) => ({ week, next: ahead.find((n) => n.game.week === week) ?? null, bye: p.bye === week }));
  const to = `Allowed to ${p.pos ?? 'his position'}`, noRank = () => h('span', { class: 'pp-mu' }, 'Not ranked');
  const basis = allowed ? `Allowed is points per game to ${words(p)}${allowed.from ? `, ${allowed.prior ? `the ${allowed.season} season, ` : ''}${weeksText(allowed.from, allowed.to)}` : ''}. 1st gives up the most.` : null;
  return [later.length ? Section('Weeks ahead', basis, [allowed ? null : waiting(x, x.facts.allowed, 'what each defense allows', 'allowed', { week: Math.min(LAST_WEEK, index.through + 1) }), table(`${playerName(p)}, weeks ahead`, [['Week', 1], ['Game', 1], [to], ['Rank']], later.map(({ week, next: n, bye }) => cells([[String(week)], [n ? [opponentText(n.game), h('small', { class: 'pp-kick' }, n.game.kickoff ? `${dateLabel(n.game.kickoff * 1000)}, ${timeLabel(n.game.kickoff * 1000)}` : x.facts.games.saved ? 'Time not available' : 'Time not set')] : bye ? 'Bye' : 'Not listed'],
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
const VIEWS = ['Statistics', 'Fantasy', 'Usage', 'Red zone'], SORTS = { week: (r) => r.week, points: (r) => r.points, place: (r) => r.place };
/** The game log: any season he has scores in, sorted by week, points or finish, in four views. A week opens to everything known about it. */
function gameLog(x) {
  const { index } = x, y = chosen(x), past = y ? seasonLine(x.facts.book, index, x.p, y) : null, p = past?.p ?? x.p, regular = past ? past.index.regularThrough : index.regularThrough, keep = past ? (w) => period(x) === 'All weeks' || (period(x) === 'Playoffs' ? w > regular : w <= regular) : inPeriod(x);
  const views = VIEWS.filter((v) => v === 'Fantasy' || (!past && viewColumns(v, p.pos))), view = views.includes(x.view.log) ? x.view.log : views[0], columns = view === 'Fantasy' ? [] : viewColumns(view, p.pos), sort = SORTS[x.view.sort?.key] ? x.view.sort : { key: 'week', dir: 'desc' };
  const every = past ? logRows(p, null, null) : rowsOf(x), value = SORTS[sort.key], sign = sort.dir === 'desc' ? -1 : 1, rows = every.filter((r) => keep(r.week)).sort((a, b) => { const v = value(a), w = value(b); return v === null || w === null ? (v === w ? b.week - a.week : v === null ? 1 : -1) : (v - w) * sign || b.week - a.week; });
  const later = past || period(x) === PERIODS[0] || sort.key !== 'week' ? [] : [...p.later].reverse(), sum = sumWeeks(rows), fantasy = view === 'Fantasy';
  const unsure = past ? [] : pendingScores(x.snapshot, period(x) === PERIODS[0] ? index.regularThrough : index.through);   // the newest week shown, when its scores can still change
  const foe = (r) => (past?.foes ? past.foes[r.week - 1] : undefined);   // null: that team's bye; undefined: not known
  const team = (r) => (past ? [h('span', { class: 'pp-mu' }, 'Not available')] : [r.franchiseId ? [teamName(r.franchiseId), r.started ? null : h('small', null, ' not in lineup')] : DASH]);
  const by = (key, label, left) => [h('button', { type: 'button', class: 'sortbtn', 'data-fk': `pp-sort-${key}`, on: { click: () => { x.view.sort = { key, dir: sort.key === key ? (sort.dir === 'desc' ? 'asc' : 'desc') : key === 'place' ? 'asc' : 'desc' }; x.redraw(); } } }, label, h('span', { class: 'arr', 'aria-hidden': 'true' }, sort.key === key ? (sort.dir === 'desc' ? ' ▾' : ' ▴') : '')), left, { 'aria-sort': sort.key === key ? (sort.dir === 'desc' ? 'descending' : 'ascending') : 'none' }];
  const wide = 5 + columns.length + (fantasy ? 1 : 0), id = uid('pp-week'), week = (r) => { const open = x.view.openWeek === r.week; return h('button', { type: 'button', class: 'pp-open', 'aria-expanded': String(open), 'aria-controls': open ? id : null, 'aria-label': `Week ${r.week}, ${open ? 'close' : 'open'} the details`, 'data-fk': `pp-week-${r.week}`, on: { click: () => { x.view.openWeek = open ? null : r.week; x.redraw(); } } }, h('span', { 'aria-hidden': 'true' }, open ? '▾ ' : '▸ '), String(r.week)); };
  const away = (r) => { const d = r.points === null || !sum ? null : r.points - sum.average; return d === null ? DASH : changeText(d); };
  const earned = (r) => (past ? h('b', null, one(r.points)) : Earned(x, r)), text = past ? `${y}, ${period(x) === 'Playoffs' ? weeksText(regular + 1, past.index.through) : weeksText(1, period(x) === 'All weeks' ? past.index.through : regular)}. ${scoringText(y)}` : periodText(x);
  const summary = sum ? h('p', { class: 'pp-mu' }, [`${sum.games} ${sum.games === 1 ? 'game' : 'games'}`, past ? null : `${rows.filter((r) => r.started).length} in a UPS lineup`, `${one(sum.total)} points`, `${one(sum.average)} PPG`, ...[12, 24].map((n) => { const k = rows.filter((r) => r.place && r.place <= n).length; return `${k} top-${n} ${k === 1 ? 'finish' : 'finishes'}`; })].filter(Boolean).join(' · ')) : null;
  return Section('Game log', text, [views.length > 1 ? h('div', { class: 'pp-tools-row' }, Segmented({ name: 'pp-logview', label: 'What the game log shows', options: views.map((v) => ({ id: v, label: v })), value: view, onChange: (v) => { x.view.log = v; x.redraw(); } })) : null, past ? null : waiting(x, x.facts.box, 'weekly statistics', 'playerBox'), summary,
    table(`${playerName(p)}, game log`, [by('week', 'Week', 1), [past ? 'Opponent' : 'Game', 1], by('points', 'Points'), by('place', 'Finish'), ...(fantasy ? [['From his average']] : []), ...columns.map(([label]) => [label]), ['UPS team', 1]], [
      ...later.map((r) => cells([[String(r.week)], [DASH], Earned(x, r), 'Not ranked yet', ...(fantasy ? [DASH] : []), ...columns.map(() => DASH), team({ franchiseId: r.lineup?.franchiseId, started: r.lineup?.started })])),
      ...rows.flatMap((r) => [cells([[week(r)], [r.bye || foe(r) === null ? 'Bye' : foe(r) ? foe(r) : [r.game ? opponentText(r.game) : DASH, r.result ? h('small', null, ` ${r.result}`) : null]], earned(r), r.place ? h('span', null, String(r.place), h('span', { class: 'pp-of' }, ` of ${r.of}`)) : DASH, ...(fantasy ? [away(r)] : []), ...columns.map(([, value_]) => (r.box ? value_(r.box)?.toLocaleString('en-US') ?? DASH : DASH)), team(r)], { class: r.week > regular ? 'is-late' : null }),
        x.view.openWeek === r.week ? h('tr', { class: 'pp-detail', id }, h('td', { colspan: String(wide), class: 'l' }, weekDetail(x, p, r, past))) : null].filter(Boolean))], 'pp-log'),
    index.missing && !past ? h('p', { class: 'pp-mu' }, `${weeksText(index.missing.from, index.missing.to)} ${index.missing.from === index.missing.to ? 'isn’t' : 'aren’t'} ranked yet: not every player’s score is in.`) : null,
    unsure.length ? h('p', { class: 'pp-mu' }, `${unsure.join('. ')}.`) : null,
    past ? h('p', { class: 'pp-mu' }, `Points and finishes are as they were scored that season.${past.foes ? ` Opponents are those of ${p.team}, the NFL team he is recorded with that season.` : ''} Game scores, weekly NFL statistics and UPS lineups aren’t available here.`) : view === 'Usage' || view === 'Red zone' ? h('p', { class: 'pp-mu' }, 'From NFL box scores. A dash is a week with no figure, not a zero. Snap counts aren’t shown: no source is cleared for use.') : null], { tools: pickers(PeriodPick(x, 'log'), SeasonPick(x, 'log')) });
}
/** One week in full: his game, the NFL team he was on, who had him, and every statistic he has for it. */
function weekDetail(x, p, r, past) {
  const facts = [[past ? 'Opponent' : 'Game', r.bye || (past?.foes && past.foes[r.week - 1] === null) ? 'Bye' : past?.foes?.[r.week - 1] ? past.foes[r.week - 1] : r.game ? `${opponentText(r.game)}${r.result ? `, ${r.result}` : ''}` : 'Not available'], ['NFL team that week', (past ? null : r.nflTeam) ?? 'Not available'], ['UPS team', past ? 'Not available' : r.franchiseId ? `${teamName(r.franchiseId)}, ${r.started ? 'in the lineup' : 'not in the lineup'}` : 'None'], ['UPS points', r.points === null ? 'No score' : one(r.points)], ['Finish', r.place ? `${p.pos}${r.place} of ${r.of}` : 'Not ranked']];
  if (r.game?.kickoff) facts.splice(1, 0, ['Kickoff', `${dateLabel(r.game.kickoff * 1000)}, ${timeLabel(r.game.kickoff * 1000)}`]);
  const a = r.game && !past ? dataOf(x.facts.allowed) : null, foe = a && !a.prior ? a.teams[r.game.opponent]?.[p.pos] : null;
  if (foe) facts.push([`${r.game.opponent} this season`, `Allows ${one(foe.perGame)} per game to ${words(p)}, ${ordinal(foe.rank)} most of ${foe.of}`]);
  const stats = r.box ? statRows(p.pos, r.box, null, 1).filter((q) => q.value !== null) : [], list = (rows) => h('dl', { class: 'pp-terms' }, rows.map(([k, v]) => [h('dt', null, k), h('dd', null, v)]));
  return h('div', { class: 'pp-week' }, h('div', null, list(facts)), h('div', null, stats.length ? list(stats.map((q) => [q.group === 'Share of his team' ? `${q.label}, share of his team` : q.label, q.text])) : h('p', { class: 'pp-mu' }, r.bye ? 'No game.' : 'No NFL statistics for this week.')));
}
// ---------- contract ----------
/** MFL's own record, flagged when it can't be right. The figures are never changed. */
const Flag = (c) => { const why = reviewReason(c); return why ? h('p', { class: 'pp-flag' }, ReviewTag(why), ' ', why, ' MFL’s figures are shown as recorded.') : null; };
function contract(x, title = 'Contract') {
  const { p, index } = x, c = p.contract; if (!c) return Section('Contract', null, Text(p.franchiseId ? x.snapshot.leagueYear?.disputed?.includes(p.id) ? 'MFL’s contract for him differs from the last one confirmed. It isn’t shown until the commissioner has settled it.' : 'No contract is recorded for him.' : 'Free agent. No UPS contract.'));
  const years = c.salarySchedule.slice(0, c.remainingYears), most = Math.max(1, ...years.filter((v) => v !== null)), row = officeRow(x), cut = row?.cut;
  const bars = years.length === 1 ? h('p', { class: 'pp-one' }, h('b', null, money(years[0])), ` in ${index.contractSeason}, the last year of the contract. ${expiring(row)?.why.replace(/^Expiring after \d+\. /, '') ?? ''}`.trim()) : h('div', { class: 'pp-years' }, years.map((v, i) => h('div', null, v === null ? 'Not recorded' : money(v), UprightBar(v === null ? 0 : Math.max(3, (v / most) * 100)), h('small', null, String(index.contractSeason + i)))));
  const old = cut && p.franchiseId === x.me ? oldPrices(x.me) : null, charge = !cut ? null : [h('b', null, cutWords(row, x.me)), effectLines(row, index.contractSeason),
    cut.guaranteed && cut.earned != null && cut.cost != null ? [StackBar([['good', Math.min(100, (cut.earned / cut.guaranteed) * 100)], ['bad', (cut.cost / cut.guaranteed) * 100]]), h('small', null, `${exact(cut.earned)} earned of ${exact(cut.guaranteed)} guaranteed`)] : cut.why ? [h('br'), h('small', null, cut.why)] : null, old ? h('p', { class: 'pp-mu' }, old) : null];
  return Section(title, contractText(c), [Flag(c), bars, charge]);
}
/** The whole contract with the years already paid, apart from what is still to come. */
function original(x) {
  const { p, index } = x, c = p.contract; if (!c) return null; const whole = wholeContract(c, index.contractSeason), changes = changesIn(index.contractSeason, p.id).filter((r) => r.team === p.franchiseId), last = changes[0];
  const years = whole ? [table(`${playerName(p)}, the whole contract`, [['Season', 1], ['Salary'], ['Status', 1]], whole.years.map((y) => cells([[String(y.season)], y.salary === null ? h('span', { class: 'pp-mu' }, 'Not recorded') : money(y.salary), [y.paid ? 'Paid' : y.season === index.contractSeason ? 'This season' : 'To come']], { class: y.paid ? 'is-paid' : null }))),
    whole.paidTogether !== null ? h('p', { class: 'pp-mu' }, `The paid years come to ${exact(whole.paidTogether)} together. MFL keeps the total, not each paid year.`) : null] : Text('The years of this contract aren’t all recorded.');
  return Section('Contract structure', `${c.term} ${c.term === 1 ? 'year' : 'years'}, ${exact(c.tcv)} total value, after every change on record`, [years,
    changes.map((r) => h('p', { class: 'pp-p' }, `${KINDS[r.kind] ?? 'Change'}, ${day(r.at)}: `, r.was?.years?.length ? `${r.was.years.map(exact).join(', ')} became ` : '', h('b', null, r.now.years.map(exact).join(', ')))),
    h('p', { class: 'pp-mu' }, `${last ? `Changes made in ${index.contractSeason}.` : index.contractSeason === LOG_SEASON ? `No change to this contract is on record in ${index.contractSeason}.` : `Changes made in ${index.contractSeason} aren’t available here yet.`} Earlier ones are in Contract history.`)]);
}
/** What is guaranteed, year by year, and when the last of it is earned. Only for a contract whose cut cost comes from the guarantee. */
function guarantee(x) {
  const { p, index, snapshot } = x, row = officeRow(x), g = p.contract && row?.cut ? guaranteeYears(p.contract, row.cut, index.contractSeason, snapshot.transactions?.rows) : null; if (!g) return null;
  const when = g.done ? 'All of the guarantee is already earned.' : g.earnedBy ? `The guarantee is fully earned after Week ${g.earnedBy.week}, ${g.earnedBy.season}, if he stays on the contract.` : 'The guarantee isn’t earned before the contract ends.';
  return Section('Guarantee by year', `${exact(row.cut.guaranteed)} guaranteed. He earns ${exact(g.weekly)} a week this season.`, [table(`${playerName(p)}, guarantee by year`, [['Through', 1], ['Salary'], ['Earned by then'], ['Still guaranteed']], g.rows.map((r) => cells([[r.season === null ? `Before ${index.contractSeason}` : String(r.season)], money(r.salary), money(r.earned), r.left ? money(r.left) : 'None']))), h('p', { class: 'pp-p' }, when)]);
}
function terms(x) {
  const { p, index } = x, c = p.contract; if (!c) return null;
  const pay = payFacts(index, p).pay, type = contractType(c.contractStatus), aav = recordedAav(c, index.contractSeason), row = officeRow(x), left = c.salarySchedule.slice(0, c.remainingYears), sum = left.every((v) => typeof v === 'number') ? left.reduce((a, b) => a + b, 0) : null;
  // The price is the one every other page uses, and only where he can be extended now or next season.
  const priced = row?.actions?.some((a) => (a.key === 'extend' || a.key === 'extendLater') && a.state !== 'closed') ? { 1: extensionPrice(row, 1, index.contractSeason), 2: extensionPrice(row, 2, index.contractSeason) } : {};
  for (const n of [1, 2]) if (!priced[n]?.ok) delete priced[n];
  const price = priced[1] ?? priced[2] ?? null;
  return Section('Terms', null, [h('dl', { class: 'pp-terms' }, [['Type', [type.label, ...type.modifiers.map((m) => m.toLowerCase())].join(' · ')], ['Years left', String(c.remainingYears)], ['Final season', String(c.endSeason)], ['Total contract value (TCV)', [money(c.tcv), c.remainingYears < c.term ? h('small', { class: 'pp-mu' }, ' every year, including those already paid') : null]],
    c.remainingYears > 1 ? ['Salary left on the contract', sum === null ? 'Not recorded' : [money(sum), h('small', { class: 'pp-mu' }, ` ${index.contractSeason} through ${c.endSeason}`)]] : null, typeof row?.counts === 'number' ? [`Counts on the ${index.contractSeason} cap`, [money(row.counts), row.status === 'ir' ? h('small', { class: 'pp-mu' }, ' half, on injured reserve') : row.status === 'taxi' ? h('small', { class: 'pp-mu' }, ' taxi squad') : null]] : null,
    ['Average annual value (AAV)', !aav ? 'Not recorded' : aav.length === 1 ? money(aav[0].amount) : aav.map((a) => h('span', { class: 'pp-tier' }, `${exact(a.amount)} ${a.when}`))], price ? ['An extension is priced from', [`${exact(price.average)} AAV`, h('small', { class: 'pp-mu' }, ` plus ${[1, 2].filter((n) => priced[n]).map((n) => `${exact(priced[n].raise)} ${n === 1 ? 'for one year' : 'a year for two'}`).join(', or ')}`)]] : null, ['Guarantee when signed', c.guaranteeAmbiguous ? 'More than one amount is recorded' : c.recordedGuarantee === null ? 'Not recorded' : money(c.recordedGuarantee)], pay ? ['Salary rank', `${rank(p.pos, pay)} of ${pay.of}`] : null].filter(Boolean).map(([k, v]) => [h('dt', null, k), h('dd', null, v)])),
  h('p', { class: 'pp-mu' }, `From MFL, ${snapshotDateLabel(index.contractsDate)}.`)]);
}
function choices(x) {
  const { p, me } = x, row = officeRow(x); if (!row?.actions?.length) return null;
  const mine = p.franchiseId === me, note = mine ? actionNote(me) : null, limits = row.actions.some((a) => ['extend', 'extendLater', 'mym', 'tag'].includes(a.key) && a.state !== 'closed') ? TagNote('p', 'pp-mu') : null;
  return Section(mine ? 'What you can do, and when' : `What ${teamName(p.franchiseId)} can do`, null, [row.actions.map((a) => {
    const go = mine && a.state === 'now' ? x.starts(row, a) : [];
    const kind = actionKey(a.key), stage = a.state === 'now' ? 'open' : a.state === 'closed' ? null : kind === 'tag' && tagHold(row) ? 'ask' : ['tag', 'restructure'].includes(kind) ? 'can' : 'soon';
    return h('div', { class: 'pp-do' }, kind && stage ? ActionTag(kind, stage, a.label) : h('b', null, a.label), go.length ? h('span', { class: 'pp-dos' }, go.map((b) => h('button', { type: 'button', class: 'ubtn', disabled: !canStart(me), 'aria-label': `Review: ${b.full}, ${playerName(p)}`, on: { click: (e) => x.start(b, e.currentTarget) } }, go.length > 1 ? b.label : 'Review'))) : h('span', { class: 'pp-mu' }, a.state === 'now' ? 'Now' : a.state === 'closed' ? a.say ?? 'Not now' : 'Later'),
      h('small', null, [a.when ? `${a.when[0].toUpperCase()}${a.when.slice(1)}.` : null, mine ? a.detail : (a.detail ?? '').replace(/\byour\b/g, 'their')].filter(Boolean).join(' ')));
  }), note ? h('p', { class: 'pp-mu' }, note) : null, limits]);
}
/** One recorded move with both teams named. */
export function moveWords(m) {
  if (m.kind === 'trade') return m.side === 'added' ? `Traded from ${teamName(m.partnerId)} to ${teamName(m.franchiseId)}` : `Traded from ${teamName(m.franchiseId)} to ${teamName(m.partnerId)}`;
  if (m.kind === 'commissioner') return `${m.side === 'added' ? 'Added to' : 'Removed from'} ${teamName(m.franchiseId)} by the commissioner`;
  return `${moveText(m)}${m.kind === 'ir' || m.kind === 'taxi' ? ', ' : ' by '}${teamName(m.franchiseId)}`;
}
/** His pick in the UPS Rookie Draft, under the name his team had that season. */
export const upsPick = (x) => (x.snapshot.draft?.history ?? []).filter((d) => String(d.playerId) === x.p.id).sort((a, b) => b.year - a.year)[0] ?? null;
/** The whole trade, with everything each team got. */
function openTrade(x, trade, opener) {
  const item = (i) => h('li', null, i.playerId && i.playerId !== x.p.id && x.index.byId.get(i.playerId) ? h('button', { type: 'button', class: 'pp-link', on: { click: () => { d.close('go'); x.open(i.playerId); } } }, i.text) : i.playerId === x.p.id ? h('b', null, i.text) : i.text, i.pos ? h('small', null, ` ${i.pos}`) : null);
  const d = openDialog({ title: `Trade, ${dateLabel(trade.at * 1000)}`, returnFocus: opener, actions: [{ label: 'Close', variant: 'pri' }], body: h('div', { class: 'pp pp-trade' }, trade.sides.map((s_) => h('section', null, h('h3', null, `${teamName(s_.franchiseId)} got`), s_.got.length ? h('ul', null, s_.got.map(item)) : Text('Nothing recorded.'))), h('p', { class: 'pp-mu' }, `From MFL’s record of the season’s moves${trade.byCommissioner ? '. Entered by the commissioner' : ''}.`)) });
}
const WINS = { freeAgentAuction: /FAA|Auction/i, expiredRookieAuction: /ERA/i, blindBid: /WW|Waiver/i };
/** A winning bid beside the contract it became. They are separate amounts: the contract can add years and spread the money. */
function became(x, m) {
  const c = x.p.contract, latest = x.p.moves.find((q) => q.side === 'added' && WINS[q.kind]); if (!WINS[m.kind] || m.side !== 'added') return null;
  if (m !== latest || !c) return h('small', null, 'Winning bid. The contract it became isn’t his contract now.');
  return h('small', null, `Winning bid ${exact(m.amount)}. `, WINS[m.kind].test(c.contractStatus ?? '') ? `Contract: ${c.term} ${c.term === 1 ? 'year' : 'years'}, ${exact(c.tcv)} in all.` : `His contract has changed since: ${contractText(c)}, ${exact(c.tcv)} in all.`);
}
function trail(x) {
  const { p, index } = x, pick = upsPick(x), log = p.moves.map((m) => { const trade = wholeTrade(x.snapshot.transactions, p.id, m); return [day(m.at), [`${moveWords(m)}${m.amount && !WINS[m.kind] ? `, ${exact(m.amount)}` : ''}${m.byCommissioner && m.kind !== 'commissioner' ? ' (entered by the commissioner)' : ''}`, m.amount ? became(x, m) : null, trade ? h('button', { type: 'button', class: 'pp-link is-more', 'aria-label': `Whole trade, ${day(m.at)}`, on: { click: (e) => openTrade(x, trade, e.currentTarget) } }, 'Whole trade') : null]]; });
  if (pick) log.push([String(pick.year), `Drafted ${pick.round}.${String(pick.slot).padStart(2, '0')} in the UPS Rookie Draft${pick.teamName ? ` by ${pick.teamName}` : '. The draft’s own list doesn’t name the team'}`]);
  const from = pick && pick.year < index.season ? `${index.season} moves and his UPS draft. Earlier contracts are in Contract history.` : `${index.season} moves.`;
  return Section('How he got here', from, log.length ? log.map(([when, what]) => h('div', { class: 'pp-step' }, h('span', { class: 'pp-mu' }, when), h('span', null, what))) : Text(`No moves in ${index.season}.`));
}
const STORIES = 5;
const plainName = (name) => String(name).toLowerCase().replace(/[^a-z, ]/g, '').replace(/\b(jr|sr|ii|iii|iv|v)\b/g, '').replace(/\s+/g, ' ').replace(/ ?, ?/, ',').trim(), named = new WeakMap();
/** Does another player in MFL's list have this name, with or without a Jr. or III? Then a story that says it can't be matched to either. */
export function sharesName(index, p) {
  if (!named.has(index)) { const n = new Map(); for (const q of index.players) { const k = plainName(q.name); n.set(k, (n.get(k) ?? []).concat(q.id)); } named.set(index, n); }
  return (named.get(index).get(plainName(p.name)) ?? []).some((id) => id !== p.id);
}
/** Published UPS Center issues that name him in full, newest first. Nothing at all when none does. */
function stories(x) {
  const list = playerStories(x.snapshot.center, x.p.name); if (!list.length) return null;
  if (sharesName(x.index, x.p)) return Section('In UPS Center', null, Text('Another NFL player has the same name, so the issues that say it aren’t matched to either.'));
  const line = ({ issue, section }) => h('div', { class: 'pp-step' }, h('span', { class: 'pp-mu' }, snapshotDateLabel(issue.publishedOn).replace(`, ${x.index.season}`, '')), h('span', null, h('a', { class: 'ulink', href: issueHref(issue) }, issue.kind === 'team' ? `${teamName(issue.franchiseId)} preview` : issueTitle(issue)), h('small', null, section)));
  return Section('In UPS Center', 'Issues that name him.', [list.slice(0, STORIES).map(line), list.length > STORIES ? h('details', { class: 'pp-how' }, h('summary', null, `${list.length - STORIES} earlier`), list.slice(STORIES).map(line)) : null]);
}
/** His UPS career. Also the whole of the page of someone who isn't in MFL's current player list. */
export const pastContracts = (x) => ContractHistory(x, { Section, table, cells, teamName, playerName, level, upsPick });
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
  return Section(`Beside the top ${words(p)}`, weeksText(1, index.regularThrough), [table(`Top ${words(p)}`, [['Player', 1], ['Points'], ['PPG'], ['Salary']], list.map((q) => cells([[[`${q.pointsRank.rank}. `, q.id === p.id ? playerName(q) : h('button', { type: 'button', class: 'pp-link', on: { click: () => x.open(q.id) } }, playerName(q))]], one(q.points), one(q.ppg), q.contract ? money(q.contract.currentSalary) : DASH], { class: q.id === p.id ? 'is-me' : null }))),
    h('button', { type: 'button', class: 'ubtn', on: { click: () => x.compareTop(list.filter((q) => q.id !== p.id).slice(0, 3)) } }, 'Compare him with the top three')]);
}
function career(x) {
  const { p, index } = x, held = x.facts.past, live = held ? null : dataOf(x.facts.seasons), wait = held ? null : waiting(x, x.facts.seasons, 'earlier seasons', 'playerSeasons');
  const now = p.games || playoffsNow(p, index) ? { season: index.season, pos: p.pos, team: p.team, games: p.games, points: p.games ? p.points : null, pointsRank: p.pointsRank?.rank ?? null, averageRank: p.ppgRank?.rank ?? null, playoffs: playoffsNow(p, index), weeks: index.regularThrough, now: true } : null;
  const rows = [now, ...(held ?? (live?.seasons ?? []).filter((r) => r.season < index.season && r.games).map((r) => ({ ...r, pos: p.pos, team: undefined, playoffs: undefined })))].filter(Boolean);
  if (!rows.length) return Section('UPS seasons', null, wait ?? Text('No scored seasons yet.'));
  const old = rows.filter((r) => !r.now).map((r) => r.season), gaps = old.length ? old[0] - old.at(-1) + 1 - old.length : 0, avg = (r) => (r.games ? r.points / r.games : null), most = Math.max(0.1, ...rows.map(avg).filter((v) => v !== null)), pending = (live?.seasons ?? []).some((r) => r.pending), all = held ? careerOf(rows) : null;
  const fig = (value, small) => h('div', null, h('b', null, value), h('small', null, small)), late = rows.some((r) => r.playoffs), columns = 7 + (held ? 1 : 0) + (late ? 1 : 0), eras = new Set(rows.map((r) => scoringYears(r.season)?.from));
  const line = (r, i) => [held && eras.size > 1 && scoringYears(r.season)?.from !== scoringYears(rows[i - 1]?.season)?.from ? h('tr', { class: 'pp-era' }, h('th', { scope: 'rowgroup', colspan: String(columns), class: 'l' }, scoringText(r.season))) : null,
    cells([[String(r.season)], ...(held ? [[r.team ?? h('span', { class: 'pp-mu' }, 'None')]] : []), String(r.games), r.points === null ? DASH : one(r.points), r.pointsRank ? r.pos + r.pointsRank : DASH, avg(r) === null ? DASH : one(avg(r)), avg(r) === null ? null : Meter(Math.max(0, avg(r) / most) * 100), r.averageRank ? r.pos + r.averageRank : DASH, ...(late ? [r.playoffs ? h('span', null, one(r.playoffs.points), h('small', null, ` in ${r.playoffs.games}`)) : DASH] : [])], { class: r.now ? 'is-me' : null })];
  const changes = held ? SCORING_CHANGES.filter((c) => c.season > rows.at(-1).season && c.season <= rows[0].season) : [];
  return Section('UPS seasons', `${held ? 'Regular seasons, with the UPS playoffs apart. ' : live ? 'Earlier seasons are complete. ' : ''}${p.games ? `${index.season} is ${weeksText(1, index.regularThrough)}.` : ''}${gaps ? ` ${gaps === 1 ? 'One season has' : `${gaps} seasons have`} no record.` : ''}`, [wait,
    all ? h('div', { class: 'pp-figs' }, fig(all.points.toLocaleString('en-US', { minimumFractionDigits: 1 }), `points in ${all.seasons} regular seasons`), fig(one(all.average), `PPG, ${all.games} games`), all.best ? fig(String(all.best.season), `best season, ${one(avg(all.best))} PPG`) : null, all.playoffs ? fig(one(all.playoffs.points), `playoff points in ${all.playoffs.games} ${all.playoffs.games === 1 ? 'game' : 'games'}`) : null) : null,
    table(`${playerName(p)}, season by season`, [['Season', 1], ...(held ? [['NFL team', 1]] : []), ['Games'], ['Points'], ['Rank'], ['PPG'], [h('span', { class: 'sr-only' }, 'PPG as a bar')], ['Rank'], ...(late ? [['Playoffs']] : [])], rows.flatMap(line).filter(Boolean), 'pp-seasons'),
    held ? how('Which scoring rules applied', ['Every season keeps the points it was scored with. Nothing is scored again under later rules.', ...changes.map((c) => `${c.season}: ${c.what.join('. ')}.`), ...(changes.length ? [] : ['The scoring rules were the same in all of these seasons.'])]) : null,
    pending ? h('p', { class: 'pp-mu' }, 'A missing rank for an earlier season is still being checked.') : null]);
}
/** Points while a UPS team had him, and the part that came from its starting lineup. */
function forTeams(x) {
  const { p, index } = x, list = pointsByTeam(p);
  return Section('Points for UPS teams', `${index.season}, ${weeksText(1, index.through)}, playoffs included`, [list.length ? table(`${playerName(p)}, points for UPS teams`, [['Team', 1], ['Weeks'], ['On the roster'], ['In the lineup'], ['Weeks started']], list.map((r) => cells([[teamName(r.franchiseId)], String(r.weeks), one(r.points), one(r.inLineup), String(r.started)]))) : Text(`No UPS team had him in a finished week of ${index.season}.`),
    h('p', { class: 'pp-mu' }, 'On the roster counts every week the team had him active. Earlier seasons’ lineups aren’t available here.')]);
}
// The lineup spots each position can fill, from the UPS lineup rules.
const SPOTS = { QB: 'QB or SuperFlex', RB: 'RB, Flex or SuperFlex', WR: 'WR, Flex or SuperFlex', TE: 'TE, Flex or SuperFlex', DL: 'DL or Defensive Flex', LB: 'LB or Defensive Flex', DB: 'DB or Defensive Flex', PK: 'PK', PN: 'PN' };
/** Where he stands today: his roster place, this week's lineup, the injury list, and a pending bid. Each says where it comes from. */
function standing(x) {
  const { p, index, me, snapshot } = x, last = p.lineups.at(-1), next = p.later?.find?.((r) => r.week === index.through + 1)?.lineup ?? null, as = snapshot.rosters?.snapshotDate ? `, ${snapshotDateLabel(snapshot.rosters.snapshotDate)}` : '';
  const line = (l) => (l?.franchiseId ? `${l.started ? 'In the lineup' : 'Not in the lineup'} for ${teamName(l.franchiseId)}` : 'Not on a UPS active roster'), rows = [['UPS roster', p.franchiseId ? `${ROSTER_PLACE[p.rosterStatus] ?? 'Place not recorded'}, ${teamName(p.franchiseId)}` : 'Free agent', `MFL rosters${as}`]];
  if (SPOTS[p.pos]) rows.push(['Lineup spots', SPOTS[p.pos], 'UPS lineup rules']);
  if (next) rows.push([`Week ${index.through + 1}`, line(next), 'MFL lineups']); if (last && index.through) rows.push([`Week ${index.through}`, line(last), 'MFL lineups']);
  rows.push(['Injury', p.injury ? `${p.injury.status}, ${p.injury.detail ?? 'injury not recorded'}` : p.injuryRead ? 'Not on MFL’s injury list' : p.injuryRead === null ? 'Not available' : 'Not covered: free agents aren’t in this read', index.injuriesDate ? `MFL injury list, ${snapshotDateLabel(index.injuriesDate)}` : 'MFL injury list']);
  if (!p.franchiseId) { const bids = connected() ? ask('myBids', {}, x.redraw) : null, groups = dataOf(bids)?.groups, mine = groups?.flatMap((g) => g.picks.filter((q) => String(q.add_pid) === p.id).map((q) => `Group ${g.round}, ${exact(q.bid_dollars)}`)) ?? [];
    rows.push(['Your bids on him', groups ? (mine.length ? mine.join('; ') : 'None pending') : 'Not available: needs your sign-in', 'MFL waiver bids'], ['Can he be added?', 'The Actions menu asks the league and gives the reason.', null]); }
  return Section('Where he stands', null, h('dl', { class: 'pp-terms is-wide' }, rows.map(([k, v, from]) => [h('dt', null, k), h('dd', null, v, from ? h('small', null, ` ${from}`) : null)])));
}
// ---------- the page ----------
export const careerOnly = (x) => { level = 2; return pastContracts(x); };
export function body(x, tab) {
  level = x.full ? 2 : 3;
  const two = (a, b, cls = '') => (x.full ? [h('div', { class: `pp-two ${cls}`.trim() }, h('div', null, a), h('div', null, b))] : [...a, ...b]);
  if (tab === 'Performance') return [fourParts(x), topTwelve(x), there(x), expected(x), statistics(x, true), ...two([career(x)], [peers(x)])].filter(Boolean);
  if (tab === 'Game log') return [chart(x), gameLog(x)];
  if (tab === 'Contract') return two([...(x.full || x.p.franchiseId !== x.me ? [contract(x, 'Remaining salary schedule'), ProfileDecision(x)] : [ProfileDecision(x), contract(x, 'Remaining salary schedule')]), x.p.franchiseId === x.me ? null : choices(x), guarantee(x)], [terms(x), original(x), pastContracts(x), trail(x)], 'is-roomy');
  if (tab === 'Schedule') { const parts = schedule(x); return parts.length > 1 ? two([parts[0], standing(x)], [parts[1]], 'is-even') : [...parts, standing(x)]; }
  if (tab === 'News') return [news(x)];
  if (tab === 'History') return two([career(x), forTeams(x)], [pastContracts(x), trail(x), stories(x)], 'is-roomy');
  const scored = x.p.finishes.some((f) => f.points !== null);
  return two([season(x), takes(x), ...(scored ? [chart(x), statistics(x, false)] : [career(x)])], [next(x), contract(x), peers(x), trail(x), stories(x), standing(x), depthChart(x)]);
}
