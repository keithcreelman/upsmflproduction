// Compare: up to four players side by side, or two of them in seasons of their own. Any positions. Scores use everyone's finished weeks and never change
// with a page's filters. What may be called highest, and what is hidden when seasons or positions differ, is in src/data/compare_model.js.
import { ExpectedCell } from '../kit/expected.js';
import { XFP_KEYS, XFP_POSITIONS, expectedReader, xfpStatus } from '../../data/expected_points.js';
import {followState} from '../../core/view_state.js';
import { weeksText } from '../standings/as_of.js';
import { h, uid } from '../../lib/dom.js';
import { Meter } from '../../lib/svg.js';
import { keepPlace } from '../../lib/keep_place.js';
import { store } from '../../core/store.js';
import { ownThings, onWhose } from '../../core/whose.js';
import { Label } from '../label/label.js';
import { Button } from '../controls/controls.js';
import { toast } from '../toast/toast.js';
import { playerIndex, playerName, contractText, positionText, acquisition } from '../../data/player_index.js';
import { officeTeam } from '../../data/cap_team.js';
import { reviewReason } from '../../data/contract_review.js';
import { payFacts, bioOf, nextGames, opponentText, POSITION_WORDS, PER_THOUSAND, middle } from '../../data/player_stats.js';
import { statisticsBook, bookSeasons, boxTotals } from '../../data/statistics_model.js';
import { GAME_COUNT, GAME_WORDS, LINE_COUNT, aGame } from '../../data/games.js';
import { periodChoices, periodIndex, rankLabel, recentWeeks } from '../../data/browse_model.js';
import { GROUPS, LAYOUTS, readOpen, layoutOf, leaders, kindOf, firstFocus, difference, LEADS } from '../../data/compare_model.js';
import { scoringText, formatText } from '../../data/scoring_seasons.js';
import { recordedAav } from '../../data/contract_text.js';
import { TOP_TWELVE, availability, leftOutWords, playedWeeks, rosterWeeks, topTwelveWeeks } from '../../data/starter_level.js';
import { dateLabel, moneyExact, snapshotDateLabel } from '../../format/index.js';
import { Note } from '../../screens/shared.js';
import { ask, dataOf } from './facts.js';
import { Card, Face } from './portrait.js';
import { WeekLanes, ScoreLanes, SeasonLines } from './compare_charts.js';
import { onResearch } from './research.js';
import { PlayerPicker } from './search.js';
import { Menu } from './menu.js';
import { openPlayerProfile } from './profile.js';
import { moveWords, teamName, mostWords } from './sections.js';
import { ReviewTag } from './browse.js';
import { cutState } from '../front_office/price_state.js';
import { comparison, watchlist, WeekStrip, WeekLegend, COMPARE_LIMIT, freeAgentScores, projectedNote, hasScore } from './parts.js';
import { halfUpText } from '../../data/half_up.js';

export { leaders };
const one = (v) => halfUpText(v), DASH = '—', signed = (v, text) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${text(Math.abs(v))}`;
/** A quarterback's are counted as everywhere else in the app: over the games he played, so a 0.0 in a game he never entered isn't one. */
const topWeeks = (p, index, most = 12) => { const own = topTwelveWeeks(p, index); if (own) return { top: most === TOP_TWELVE ? own.top : playedWeeks(p, index).filter((f) => f.place && f.place <= most).length, games: own.games }; const got = p.finishes.filter((f) => f.week <= index.regularThrough && f.points !== null); return got.length ? { top: got.filter((f) => f.place && f.place <= most).length, games: got.length } : null; };
const remembered = followState('compare', new Map());   // season, open groups and the two-player view, kept for this visit
onWhose(() => remembered.clear());   // someone else's, or known only now: read the kept view again
/** What an NFL box score counts for each position, a game (games.js). Defenders are left out: how often one is used needs snap counts. */
const USED = { QB: [['Pass att', 'pass_att'], ['Rush att', 'rush_att']], RB: [['Rush att', 'rush_att'], ['Targets', 'targets']], WR: [['Targets', 'targets'], ['Air yards', 'receiving_air_yards']], TE: [['Targets', 'targets'], ['Air yards', 'receiving_air_yards']], PK: [['FG att', 'fg_att']], PN: [['Punts', 'punts']] };

export function PlayerCompare({ snapshot, franchiseId }) {
  const now = playerIndex(snapshot), book = statisticsBook(), picks = comparison(franchiseId), host = h('div', { class: 'pp-compare' }), own = ownThings(store);
  if (!remembered.has(franchiseId)) remembered.set(franchiseId, { season: now.season, open: readOpen(own.get('players.compare', null)?.open), focus: null });
  const v = remembered.get(franchiseId), periods = new Map(periodChoices(now, book).filter(([k]) => k === 'regular' || /^\d+$/.test(k)).map((c) => [c[0] === 'regular' ? now.season : Number(c[0]), c]));
  const indexOf = (season) => periodIndex(now, book, periods.get(season)), seasonsHeld = [now.season, ...bookSeasons(book).filter((y) => y < now.season)];
  const played = (id, season) => indexOf(season).byId.get(id)?.games > 0, seasonsOf = (id) => seasonsHeld.filter((y) => y === now.season ? now.byId.has(id) : played(id, y));
  let queued = false, replacing = null, seen = null, drawn = '';
  // An answer that arrives while the owner types a name or has a list open waits until he is done, and is then shown.
  const busy = () => host.contains(document.activeElement?.closest?.('.player-picker, [role=combobox], input') ?? null) || host.querySelector('.pl-menu-list:not([hidden])');
  const tell = (wait) => { if (queued) return; queued = true; setTimeout(() => { queued = false; if (!host.isConnected) return; if (busy()) tell(400); else again(); }, wait); }, news = () => tell(60);
  const again = () => keepPlace(host, null, draw);
  const open = (p, opener) => openPlayerProfile(p.id, opener, { snapshot, onClose: () => draw() });
  /** One column: a player in a season. p is that season's line; today: whether contracts, injuries and games ahead are his now. */
  const column = ({ id, season }) => { const index = indexOf(season), today = now.byId.get(id), p = index.byId.get(id) ?? (today ? { ...today, points: null, ppg: null, games: 0, pointsRank: null, ppgRank: null, finishes: [], lastFour: null, recentPPG: null, recentGames: 0 } : null); return p ? { id, season, index, p, now: today ?? p, current: season === now.season, pos: p.pos } : null; };
  const boxOf = (c) => boxTotals(book, c.index, 1, c.index.regularThrough)?.byId.get(c.id) ?? null;

  function draw(focus) {
    drawn = picks.ids().join(); const ids = picks.ids().filter((id) => now.byId.has(id)); if (v.focus && !ids.length) v.focus = null;
    if (v.focus) { v.focus = v.focus.map((c, i) => (ids.includes(c.id) ? c : { id: ids[Math.min(i, ids.length - 1)], season: now.season })); }
    const cols = (v.focus ?? ids.map((id) => ({ id, season: v.season }))).map(column).filter(Boolean), kind = kindOf(cols), two = Boolean(v.focus), current = cols.every((c) => c.current), proj = now.projections;
    const read = (name, args) => dataOf(ask(name, args, news)), games = cols.length && current ? read('nflGames', {}) : null, allowed = cols.length && current ? read('allowed', { week: Math.min(17, now.through + 1) }) : null;
    const each = (fn) => new Map([...new Set(cols.map((c) => c.id))].map((id) => [id, fn(now.byId.get(id) ?? cols.find((c) => c.id === id).p)]));
    const bio = each((p) => bioOf(read('playerBio', { playerId: p.id }))), past = each((p) => ask('playerSeasons', { playerId: p.id }, news)), pay = each((p) => payFacts(now, p)), next = each((p) => nextGames(p, games, allowed, now.through));
    const office = each((p) => (p.franchiseId && snapshot.contracts ? officeTeam(snapshot, p.franchiseId).rows.find((r) => r.id === p.id) ?? null : null));
    const quiet = (t) => h('span', { class: 'pp-mu' }, t), cell = (kids) => h('td', { role: 'cell' }, kids), differs = two && kind.onePlayer, across = String(cols.length + (differs ? 1 : 0));
    const line = (name, kids, under, diff) => h('tr', { role: 'row' }, h('th', { scope: 'row', role: 'rowheader' }, name, under ? h('small', null, under) : null), kids, differs ? h('td', { role: 'cell', class: 'pp-diff' }, diff ?? DASH) : null);
    /** A picture that takes the whole table: everyone under one another on one scale. */
    const wide = (name, picture, under) => h('tr', { role: 'row', class: 'pp-wide' }, h('th', { scope: 'row', role: 'rowheader' }, name, under ? h('small', null, under) : null), h('td', { role: 'cell', colspan: across }, picture));
    /** value(c) -> number or null; show(value, c) -> what is printed; under(c) -> the small line; of: a small line under the name */
    const row = (name, value, show, { under, highlight = kind.highlights, of, diff = false, bar = false } = {}) => {
      const values = cols.map(value), best = highlight ? leaders(values) : new Set(), next = best.size === 1 && show === one ? Math.max(...values.filter((x, i) => typeof x === 'number' && !best.has(i))) : null, by = next !== null && Number.isFinite(next) ? difference(values[[...best][0]], next) : null, d = diff ? difference(values[0], values[1]) : null;
      return line(name, cols.map((c, i) => cell([h('b', { class: best.has(i) ? 'is-best' : null }, values[i] === null || values[i] === undefined ? DASH : show(values[i], c)), best.has(i) ? h('span', { class: 'pp-high' }, by ? `Highest, by ${one(by)}` : 'Highest') : null, bar && typeof values[i] === 'number' ? Meter(values[i]) : null, under?.(c) ? h('small', null, under(c)) : null])), of, d === null ? null : signed(d, (x) => show(x, cols[0])));
    };
    const free = (name, f, of) => line(name, cols.map((c) => cell(f(c))), of), money = (x) => moneyExact(x), plain = { highlight: false };
    const group = (key, under, rows) => { const isOpen = two || v.open.includes(key), id = `pp-cg-${key}`, name = GROUPS.find((g) => g[0] === key)[1], span = String(cols.length + 1 + (differs ? 1 : 0));
      return h('tbody', { role: 'rowgroup' }, h('tr', { role: 'row', class: 'pp-cg' }, h('th', { scope: 'colgroup', role: 'columnheader', colspan: span },
        two ? [name, under ? h('small', null, under) : null] : h('button', { type: 'button', id, 'data-fk': id, 'aria-expanded': String(isOpen), on: { click: () => { v.open = isOpen ? v.open.filter((k) => k !== key) : [...v.open, key]; again(); } } }, h('span', { class: 'pp-tri', 'aria-hidden': 'true' }, isOpen ? '▾' : '▸'), name, under ? h('small', null, under) : null))), isOpen ? rows().filter(Boolean) : null); };

    // ---------- the pictures in a cell ----------
    const most = Math.max(1, ...cols.flatMap((c) => c.p.finishes.map((f) => f.points).filter((x) => x !== null)));
    const weeksWide = Math.max(1, ...cols.map((c) => c.index.regularThrough));
    const last = (c) => playerName(c.p).split(' ').slice(1).join(' ') || playerName(c.p), tagOf = (c) => h('span', { class: 'pp-who' }, Face(c.p, bio.get(c.id)), h('b', null, last(c)));
    const scored = (c) => { const f = c.p.finishes.filter((w) => w.week <= c.index.regularThrough), got = f.map((w) => w.points).filter((x) => x !== null); return { name: playerName(c.p), who: tagOf(c), weeks: f, scores: got, middle: got.length ? middle(got) : null }; };
    // Every player's chart covers the same five seasons, each season in the same place, on one scale. A season he has no score in is a dash there and a break in his line.
    const YEARS = 5, firstYear = now.season - YEARS + 1, spread = Array.from({ length: YEARS }, (_, i) => firstYear + i);
    const averages = (c) => { const held = seasonsHeld.filter((y) => y < now.season && y >= firstYear).map((y) => { const q = indexOf(y).byId.get(c.id); return q?.games ? [y, q.ppg ?? q.points / q.games] : null; }).filter(Boolean).reverse();
      const asked = book ? held : (dataOf(past.get(c.id))?.seasons ?? []).filter((r) => r.season < now.season && r.season >= firstYear && r.games).reverse().map((r) => [r.season, r.points / r.games]), mine = now.byId.get(c.id); return [...asked, ...(mine?.games ? [[now.season, mine.ppg ?? mine.points / mine.games]] : [])]; };
    const seasons = () => { const waits = cols.filter((c) => !book && !dataOf(past.get(c.id))), state = waits.length ? past.get(waits[0].id).state : null, rows = cols.map((c) => ({ name: playerName(c.p), last: last(c), seasons: new Map(averages(c)) }));
      return [SeasonLines(rows, { years: spread, now: v.season }), waits.length ? h('small', null, state === 'loading' ? 'Loading earlier seasons…' : state === 'not_connected' ? 'Earlier seasons need the league connection.' : 'Couldn’t load earlier seasons.') : null]; };

    // ---------- the rows ----------
    const rankText = (c, field) => { const r = c.p[field], label = rankLabel(c.index, c.p, field); return r ? `${c.pos} ${label} of ${r.of}` : null; };
    const got = (c) => { const m = acquisition(c.now); return h('small', null, m ? `${moveWords(m).replace(` by ${teamName(c.now.franchiseId)}`, '')}${m.amount ? `, ${moneyExact(m.amount)}` : ''}, ${dateLabel(m.at * 1000).replace(/^\w+ /, '')}` : c.now.franchiseId ? `Before ${now.season}` : 'Free agent'); };
    const later = (c) => { const a = (office.get(c.id)?.actions ?? []).filter((x) => /extend|tag|auction/i.test(x.key)); return a.length ? a.map((x) => h('small', null, h('strong', null, `${x.label}: `), c.now.franchiseId === franchiseId ? x.detail ?? x.when ?? '' : String(x.detail ?? x.when ?? '').replace(/\byour\b/g, 'their'))) : h('small', null, 'None listed'); };
    const share = (c) => { const t = topWeeks(c.p, c.index); return t ? t.top / t.games : null; }, form = (c) => c.p.lastFour ?? null, deal = (c) => c.now.contract ?? null;
    const contractRows = () => [...[1, 2].map((i) => row(`Salary, ${now.season + i}`, (c) => (deal(c) && i < deal(c).remainingYears ? deal(c).salarySchedule[i] ?? null : null), money, plain)),
      free('Signed through', (c) => (deal(c) ? [h('b', null, String(deal(c).endSeason ?? DASH)), h('small', null, contractText(deal(c))), reviewReason(deal(c)) ? h('small', { class: 'pp-review' }, ReviewTag(reviewReason(deal(c))), ' ', reviewReason(deal(c))) : null] : h('b', null, DASH))),
      row('Total contract value', (c) => deal(c)?.tcv ?? null, money, { ...plain, of: 'all years, including played' }), free('Average annual value (AAV)', (c) => { const a = recordedAav(deal(c), now.season); return a ? a.map((t) => h('b', { class: 'pp-tier' }, `${money(t.amount)}${t.when ? ` ${t.when}` : ''}`)) : h('b', null, DASH); }, 'on record, prices extensions'),
      free('Guarantee when signed', (c) => (!deal(c) ? h('b', null, DASH) : deal(c).guaranteeAmbiguous ? quiet('More than one amount is recorded') : typeof deal(c).recordedGuarantee === 'number' ? h('b', null, money(deal(c).recordedGuarantee)) : quiet('None recorded')), 'as MFL records it')];
    const cut = (c) => { const r = office.get(c.id), x = r?.cut, none = x ? cutState(franchiseId, r) : 'Not available'; return deal(c) ? [h('b', null, none ?? (x.cost ? moneyExact(x.cost) : 'Free')), none && x?.why ? h('small', null, x.why) : null, x?.guaranteed && x.earned != null ? h('small', null, `${moneyExact(x.earned)} of ${moneyExact(x.guaranteed)} earned`) : null] : h('b', null, DASH); };
    const weeksWords = kind.sameSeason && cols.length ? weeksText(1, cols[0].index.regularThrough) : null;
    const mixed = cols.length > 1 && !kind.samePosition;
    const part = (name, under) => (mixed ? h('tr', { role: 'row', class: 'pp-part' }, h('th', { scope: 'colgroup', role: 'columnheader', colspan: String(cols.length + 1 + (differs ? 1 : 0)) }, name, h('small', null, under))) : null);
    const his = (name, field) => (mixed ? free(name, (c) => (c.p[field] ? h('b', null, rankText(c, field)) : quiet('Not ranked')), 'at his position') : null);
    const against = () => (current ? row('Against rostered players at his position', (c) => pay.get(c.id).betterThan, (x) => (x === 100 ? 'Better than all of them' : `Better than ${x}%`), { highlight: !kind.onePlayer, bar: true }) : null);
    /** Comparable PPG, xFP/G and vs. xFP, all three or none, and never marked highest: a big plus isn't a better player. None when nobody here plays a position it is made for. */
    const expectedRows = () => (cols.some((c) => XFP_POSITIONS.includes(c.pos) && expectedReader(c.index).here) ? XFP_KEYS.map((k) => { const [name, under] = { cppg: ['Comparable PPG', 'the scoring xFP covers'], xfp: ['xFP/G', kind.samePosition && XFP_POSITIONS.includes(cols[0]?.pos) && xfpStatus(cols[0].pos) === 'provisional' ? 'expected points, a game · Provisional' : 'expected points, a game'], xpm: ['vs. xFP', 'Comparable PPG less xFP/G'] }[k];
      return free(name, (c) => { if (!c.p.games) return h('b', null, DASH); const at = expectedReader(c.index).rank(c.p, k); return [ExpectedCell(k, c.p, c.index, { strong: true, said: kind.samePosition }), at ? h('small', null, `${c.pos}${at.rank} of ${at.of}`) : null]; }, under); }) : []);
    const production = () => [part('Against his own position', 'The fair comparison across positions.'), his('Points rank', 'pointsRank'), his('PPG rank', 'ppgRank'), mixed ? against() : null,
      part('Raw points', 'Positions score differently, so a bigger number isn’t a better player.'), row(weeksWords ? `Points, ${weeksWords}` : 'UPS points', (c) => (c.p.games ? c.p.points : null), one, { diff: true, under: (c) => (mixed ? null : rankText(c, 'pointsRank')) }), row('PPG', (c) => (c.p.games ? c.p.ppg : null), one, { diff: true, under: (c) => (c.p.games && !mixed ? rankText(c, 'ppgRank') ?? 'Too few games to rank' : null) }),
      ...expectedRows(),
      free('Games', (c) => { const lines = boxOf(c)?.lines ?? null; return [h('b', null, `${c.p.games} · ${lines ?? DASH}`), lines === null ? h('span', { class: 'sr-only' }, 'NFL statistics not available') : null]; }, `${GAME_COUNT} · ${LINE_COUNT}`),
      mixed ? null : against(),
      row('Last 4 games', form, one, { diff: true, under: (c) => { if (!c.p.games || form(c) === null || c.p.ppg === null) return null; const by = one(Math.abs(form(c) - c.p.ppg)); return by === '0.0' ? 'Same as his average' : `${form(c) > c.p.ppg ? '+' : '−'}${by} from his average`; } }),
      row('Last 4 NFL weeks', (c) => c.p.recentPPG ?? null, one, { diff: true, under: (c) => (c.p.recentGames ? `${c.p.recentGames} ${c.p.recentGames === 1 ? 'game' : 'games'}` : null), of: weeksWords ? weeksText(...recentWeeks(cols[0].index)) : null }),
      wide('Points by week', WeekLanes(cols.map(scored), { weeks: weeksWide, most }), 'One scale for everyone. The dotted line is his median'), kind.onePlayer ? null : wide('PPG by season', seasons(), 'UPS regular seasons, one scale. A dash is a season with no score')];
    const thereOf = (c) => { const weeks = rosterWeeks(book, c.index, c.p.id); return weeks ? availability(c.p, c.index, weeks) : null; }, notThere = (c) => { const a = thereOf(c), left = a && leftOutWords(a); return a?.of ? `${a.played} of ${a.of} games${left ? `. Weeks left out: ${left}` : ''}` : null; };
    const passers = cols.length > 0 && cols.every((c) => c.pos === 'QB');   // Top-12 % is a quarterback's figure; for anyone else it is said in words
    const consistency = () => [wide('Every score', ScoreLanes(cols.map(scored), { most }), 'One dot a game, points along the bottom. The upright line is his median'), row(passers ? 'Top-12 %' : 'Weeks in the top 12 at his position', share, (x) => `${Math.round(x * 100)}%`, { under: (c) => { const t = topWeeks(c.p, c.index); return t ? `${t.top} of ${t.games} games` : null; } }), row(passers ? 'Weeks in the top 24' : 'Weeks in the top 24 at his position', (c) => { const t = topWeeks(c.p, c.index, 24); return t ? t.top / t.games : null; }, (x) => `${Math.round(x * 100)}%`, { under: (c) => { const t = topWeeks(c.p, c.index, 24); return t ? `${t.top} of ${t.games} games` : null; } }),
      row('Availability', (c) => { const a = thereOf(c); return a?.share == null ? null : a.share / 100; }, (x) => `${Math.round(x * 100)}%`, { under: notThere }),
      wide('Finish each week', h('div', { class: 'pp-lanes is-strips' }, cols.map((c) => h('div', { class: 'pp-lane' }, h('div', { class: 'pp-lane-n' }, tagOf(c)), hasScore(c.p) ? WeekStrip(c.p) : quiet('No scores')))), 'at his position')];
    const used = cols.length && kind.samePosition ? USED[cols[0].pos] ?? [] : [];
    const opportunity = () => [...used.map(([label, key]) => row(`${label} per game`, (c) => aGame(boxOf(c), (t) => t[key]), one, { diff: true })), free('Snap share', () => Label({ family: 'data', value: 'withheld' }), 'no source is cleared for use')];
    /** This season's salary alone doesn't say what comes next, so a later salary that differs stands beside it, in its own season. */
    const uneven = (c) => { const d = deal(c), k = d ? d.salarySchedule.slice(0, d.remainingYears).findIndex((v) => typeof v === 'number' && v !== d.currentSalary) : -1; return k > 0 ? `His salary is ${money(d.salarySchedule[k])} in ${now.season + k}` : null; };
    const value = () => [row(`Salary, ${now.season}`, (c) => deal(c)?.currentSalary ?? null, money, { ...plain, under: (c) => { const r = pay.get(c.id).pay; return r ? `${c.now.pos}${r.rank} of ${r.of} by salary` : null; } }),
      row(PER_THOUSAND, (c) => pay.get(c.id).perThousand, one, { ...plain, of: `on his ${now.season} salary alone`, under: (c) => [pay.get(c.id).usualPerThousand != null ? `Median of ${POSITION_WORDS[c.now.pos]}: ${one(pay.get(c.id).usualPerThousand)}` : null, uneven(c)].filter(Boolean).join('. ') || null }),
      free('Salary rank against scoring rank', (c) => { const { pay: a, scoring: b } = pay.get(c.id); return a && b ? [h('b', null, `Paid ${c.now.pos}${a.rank}, scoring ${c.now.pos}${b.rank}`), h('small', null, `of ${a.of} rostered`)] : h('b', null, DASH); }),
      row('Comparable veteran salary', (c) => pay.get(c.id).like?.salary ?? null, money, { ...plain, under: (c) => { const l = pay.get(c.id).like; return l ? `Median of ${l.players}, ${one(l.low)} to ${one(l.high)} PPG` : 'Too few score close to him'; } })];
    const ahead = () => [...[0, 1].map((i) => now.through + 1 + i).filter((w) => w <= 17).map((w) => free(`Week ${w}`, (c) => { const g = next.get(c.id).find((x) => x.game.week === w); return g ? [h('b', null, opponentText(g.game)), g.allows ? h('small', null, `Allows ${mostWords(g.allows.rank)} of ${g.allows.of} teams to ${POSITION_WORDS[c.now.pos]}`) : null] : quiet(games ? 'No game' : c.now.team ? 'NFL schedule not loaded' : 'No NFL team'); })),
      proj ? row(`Projected, Week ${proj.week}`, (c) => c.now.projected ?? null, one, { under: (c) => (c.now.projected != null ? 'MFL' : null) }) : null, free('Injury', (c) => (c.now.injury ? [h('b', null, c.now.injury.status), c.now.injury.detail ? h('small', null, c.now.injury.detail) : null] : quiet(c.now.injuryRead ? 'Not on MFL’s injury list' : c.now.injuryRead === null ? 'Not available' : 'Not recorded')))];
    const about = (what) => { const r = (c) => ask('playerBio', { playerId: c.id }, news).state; return (c) => { const x = what(bio.get(c.id)); return x ? h('b', null, String(x)) : quiet(bio.get(c.id) ? 'MFL doesn’t say' : r(c) === 'loading' ? 'Loading…' : 'Needs the league connection'); }; };
    const dynasty = () => [free('Age', about((b) => b?.age), 'today'), free('NFL draft', about((b) => b?.draft)), free('Position and bye', (c) => quiet(`${positionText(c.now)}${c.now.bye ? `, bye Week ${c.now.bye}` : ''}`))];
    const mode = () => { // two columns that aren't one season at one position: only what means the same in both
      const rows = [group('production', kind.onePlayer ? 'each season’s UPS regular season' : null, () => [row('UPS points', (c) => (c.p.games ? c.p.points : null), one, { diff: true }), row('Games', (c) => c.p.games || null, String, { diff: true, of: 'MFL score weeks' }), row('PPG', (c) => (c.p.games ? c.p.ppg : null), one, { diff: true }), ...expectedRows(),
        free('Points rank', (c) => (c.p.pointsRank ? h('b', null, `${kind.samePosition ? '' : `${c.pos} `}${rankLabel(c.index, c.p, 'pointsRank')} of ${c.p.pointsRank.of}`) : quiet('Not ranked')), 'at his position that season'), free('PPG rank', (c) => (c.p.ppgRank ? h('b', null, `${kind.samePosition ? '' : `${c.pos} `}${rankLabel(c.index, c.p, 'ppgRank')} of ${c.p.ppgRank.of}`) : quiet('Not ranked')), 'half the weeks or more'),
        kind.sameSeason ? null : free('UPS team', (c) => { const t = teamsThen(c); return t.length ? h('b', null, t.map(teamName).join(' → ')) : quiet('Not available'); }),
        kind.sameSeason ? null : free('Scoring rules', (c) => [h('b', null, formatText(c.season)), h('small', null, scoringText(c.season))])])];
      if (current) rows.push(group('contract', `as recorded by MFL · ${snapshotDateLabel(now.contractsDate)}`, () => [row(`Salary, ${now.season}`, (c) => deal(c)?.currentSalary ?? null, money, plain), ...contractRows()]));
      return rows;
    };
    /** Who had him, week by week, in order. Only this season's lineups say so. */
    function teamsThen(c) { const t = (c.p.lineups ?? []).map((x) => x?.franchiseId).filter(Boolean).filter((x, i, a) => x !== a[i - 1]); return c.current && c.p.franchiseId && t.at(-1) !== c.p.franchiseId ? [...t, c.p.franchiseId] : t; }

    // ---------- the cards ----------
    const add = PlayerPicker({ id: 'compare-add', label: 'Add a player', index: now, exclude: (p) => picks.has(p.id), onPick: (p) => { picks.add(p.id); draw('#compare-add'); } });
    const swap = (c) => PlayerPicker({ id: 'compare-replace', label: `Replace ${playerName(c.p)} with`, index: now, exclude: (p) => picks.has(p.id), onPick: (p) => { picks.replace(c.id, p.id); replacing = null; draw(`[data-fk="cmp-menu-${p.id}"]`); } });
    /** Everything that changes who is compared and in what order, behind one button on his card. */
    const tools = (c, i) => { const name = playerName(c.p), back = () => host.querySelector(`[data-fk="cmp-menu-${c.id}"]`)?.focus(), move = (by) => () => { picks.move(c.id, by); draw(); back(); };
      const menu = Menu({ label: '⋯', name: `Change ${name}`, items: () => [i > 0 ? { text: 'Move left', pick: move(-1) } : null, i < cols.length - 1 ? { text: 'Move right', pick: move(1) } : null, { text: 'Replace', pick: () => { replacing = c.id; draw('#compare-replace'); } }, { text: 'Remove', pick: () => { picks.remove(c.id); draw('#compare-add'); } }] });
      menu.button.setAttribute('aria-label', `Change ${name}`); menu.button.dataset.fk = `cmp-menu-${c.id}`; return h('div', { class: 'pp-cardmenu', 'data-nfl': c.p.team ?? '' }, menu.node); };
    const pickTwo = (c, i) => { const set = (x) => { v.focus[i] = { ...v.focus[i], ...x }; const his = seasonsOf(v.focus[i].id); if (!his.includes(v.focus[i].season)) v.focus[i].season = his[0] ?? now.season; again(); }, a = uid('pp-two'), b = uid('pp-two'), choose = (id, fk, label, value, options, change) => h('label', { class: 'fo-field', for: id }, label, h('select', { id, class: 'field', 'data-fk': fk, on: { change: (e) => change(e.target.value) } }, options.map(([x, t]) => h('option', { value: x, selected: String(x) === String(value) }, t))));
      return h('div', { class: 'pp-two-pick' }, choose(a, `two-who-${i}`, i ? 'Second player' : 'First player', c.id, ids.map((id) => [id, playerName(now.byId.get(id))]), (id) => set({ id })), choose(b, `two-when-${i}`, 'Season', c.season, seasonsOf(c.id).map((y) => [y, String(y)]), (y) => set({ season: Number(y) }))); };
    const kindWords = kind.highlights ? null : two ? `Nothing is marked highest when ${kind.sameSeason ? 'positions' : 'seasons'} differ.` : kind.sameSeason ? 'They play different positions, so raw points are never marked. Each one’s standing at his own position is the fair comparison.' : 'Nothing is marked highest when seasons differ.';
    const headline = !cols.length ? '' : kind.onePlayer ? playerName(cols[0].p) : kind.samePosition && cols[0].pos ? POSITION_WORDS[cols[0].pos][0].toUpperCase() + POSITION_WORDS[cols[0].pos].slice(1) : 'Different positions';
    const head = h('thead', { role: 'rowgroup' }, h('tr', { role: 'row' }, h('td', { role: 'cell', class: 'pp-corner' }, h('strong', null, headline)), cols.map((c, i) => h('th', { scope: 'col', role: 'columnheader' }, two ? pickTwo(c, i) : tools(c, i),
      Card(c.current ? c.p : { ...c.p, injury: null }, bio.get(c.id), { onOpen: open, under: h('small', null, c.current && !two ? (c.p.franchiseId ? teamName(c.p.franchiseId) : 'Free agent') : `${c.season} · ${weeksText(1, c.index.regularThrough)}`), end: null }),
      !two && replacing === c.id ? h('div', { class: 'pp-swap' }, swap(c), Button({ label: 'Cancel', variant: 'sm', onClick: () => { replacing = null; draw(`[data-fk="cmp-menu-${c.id}"]`); } })) : null)), differs ? h('td', { role: 'cell', class: 'pp-diff' }, h('strong', null, 'Difference')) : null));
    const full = () => [group('production', 'UPS points, MFL', production), group('consistency', `finishes among ${kind.samePosition && cols[0].pos ? POSITION_WORDS[cols[0].pos] : 'players at his position'}`, consistency),
      kind.samePosition ? group('opportunity', `NFL box scores, ${GAME_WORDS}`, opportunity) : null, ...(current ? [group('value', 'pay against points, regular season', value), group('contract', `as recorded by MFL · ${snapshotDateLabel(now.contractsDate)}`, () => [...contractRows(), free('To cut today', cut), free('Extension and tag', later), free('How his team got him', got)]), group('next', null, ahead)] : []), group('dynasty', 'facts only; no valuation', dynasty)];
    const shape = `n${cols.length}${differs ? ' has-diff' : ''}`, who = (c) => { const [first, ...more] = playerName(c.p).split(' '); return [more.length ? h('span', { class: 'pp-first' }, `${first} `) : null, more.join(' ') || first]; };
    // Who is in which column, for as long as the table is on screen: it appears once the cards above have scrolled away. The table's own headings say it to a screen reader.
    const strip = h('div', { class: `pp-strip ${shape}`, 'aria-hidden': 'true' }, h('span', { class: 'pp-strip-lead' }), cols.map((c) => h('span', { class: 'pp-strip-p', 'data-nfl': c.p.team ?? '' }, Face(c.p, bio.get(c.id)), h('span', null, h('b', null, who(c)), h('small', null, two && !(kind.sameSeason && c.current) ? String(c.season) : [c.pos, c.p.team].filter(Boolean).join(' · '))))), differs ? h('span', { class: 'pp-strip-lead' }, 'Difference') : null);
    const table = !cols.length ? null : h('div', { class: 'pp-cmp-holder' }, h('div', { class: 'pp-strip-at' }, strip), h('table', { class: `pp-cmp ${shape}`, role: 'table' }, h('caption', { class: 'sr-only' }, 'Player comparison'), head, two && !kind.highlights ? mode() : full()));
    seen?.disconnect(); if (table && 'IntersectionObserver' in globalThis) { seen = new IntersectionObserver(([e]) => strip.classList.toggle('is-on', !e.isIntersecting && e.boundingClientRect.width > 0 && e.boundingClientRect.top < 0)); seen.observe(head); }

    // ---------- the lead line, the bar and the notes ----------
    const lead = (title, valueOf, show, least = false) => { const values = cols.map(valueOf), best = leaders(least ? values.map((x) => (x === null || x === undefined ? null : -x)) : values); return best.size ? h('span', null, `${title}: `, h('b', null, cols.filter((_, i) => best.has(i)).map((c) => playerName(c.p)).join(', ')), ' ', show(values[[...best][0]])) : null; };
    const leads = cols.length < 2 || kind.onePlayer ? [] : current && !two ? [lead(LEADS.position, (c) => pay.get(c.id).betterThan, (x) => (x === 100 ? 'above everyone' : `above ${x}%`)), lead(LEADS.later, (c) => (deal(c)?.remainingYears > 1 ? deal(c).salarySchedule[1] ?? null : null), money, true)] : kind.highlights ? [lead(LEADS.ppg, (c) => c.p.ppg, one)] : [];
    const seasonMenu = Menu({ label: 'Season', value: String(v.season), items: () => [...periods].map(([y, c]) => ({ text: String(y), note: c[1].split(' · ').at(-1), on: y === v.season, pick: () => { v.season = y; draw(); seasonNow(); } })) }), seasonNow = () => host.querySelector('.pp-cmpbar .pl-menu-button')?.focus();
    const layoutMenu = Menu({ label: 'Layout', value: LAYOUTS.find((l) => l[0] === layoutOf(v.open))?.[1] ?? 'My own', items: () => LAYOUTS.map(([key, text, groups]) => ({ text, note: groups.length === GROUPS.length ? 'Every group open' : groups.map((k) => GROUPS.find((g) => g[0] === k)[1]).join(', '), on: layoutOf(v.open) === key, pick: () => { v.open = [...groups]; draw(); layoutNow(); } })).concat({ text: 'Save as my view', note: 'Compare opens with the groups open now', pick: () => { own.set('players.compare', { open: v.open }); toast({ title: 'View saved', body: 'Compare opens with these groups on this browser.', kind: 'ok' }); } }) }), layoutNow = () => host.querySelectorAll('.pp-cmpbar .pl-menu-button')[1]?.focus();
    const focusButton = h('button', { type: 'button', class: `ubtn${two ? ' pri' : ''}`, 'data-fk': 'cmp-focus', 'aria-pressed': String(two), on: { click: () => { v.focus = two ? null : firstFocus(ids, v.season, seasonsOf); replacing = null; again(); } } }, two ? 'Focused: two players' : 'Focus two players');
    const room = COMPARE_LIMIT - picks.size, bar = !cols.length ? null : h('div', { class: 'pp-cmpbar' }, two || !room ? null : add, two ? null : [seasonMenu.node, layoutMenu.node], focusButton);
    const notes = [];
    if (cols.length === 1 && !two) notes.push(Note('Add one more player to compare.'));
    if (!cols.length) notes.push(Note('Add players here, or tick Cmp beside players in Browse. Any positions, up to four.'));
    // The shortest way from a list the owner already keeps to a comparison.
    const starred = two || cols.length > 1 ? [] : watchlist(franchiseId).list().filter((id) => now.byId.has(id) && !picks.has(id)).slice(0, 8);
    if (starred.length) notes.push(h('div', { class: 'research-presets', role: 'group', 'aria-label': 'From your watchlist' }, h('span', { class: 'research-filter-label' }, 'From your watchlist'), starred.map((id) => Button({ label: `+ ${playerName(now.byId.get(id))}`, variant: 'sm', onClick: () => { picks.add(id); draw('#compare-add'); } }))));
    const after = picks.full && !two ? [Note(`Compare holds ${COMPARE_LIMIT} players. Remove or replace one to add another.`)] : [];
    if (two && cols.length > 1 && !kind.samePosition) after.push(Note('Position-specific rows (rush attempts, targets, tackles) are hidden across positions.'));
    if (cols.length && !kind.sameSeason) after.push(Note(kind.changes.length ? `Scoring changed between these seasons. ${kind.changes.map((c) => `${c.season}: ${c.what.join('; ')}`).join('. ')}.` : 'Both seasons used the same scoring rules.'));
    if (cols.length && !two && v.season !== now.season) after.push(Note(`${scoringText(v.season)}. Pay, contracts and the games ahead are today’s, so they show only with ${now.season}.`));
    if (two) after.push(Note(ids.length > 2 ? `One shared selection: the ${ids.length} players you picked stay selected underneath; leaving focus restores them.` : 'Your picks stay selected underneath; leaving focus restores them.'));
    const reading = !cols.length ? null : h('details', { class: 'pp-how' }, h('summary', null, 'How to read this'), (two ? ['Each side is one player in one season, counted over that season’s UPS regular season. Ranks are among everyone at his position that season.', 'Only points, PPG, ranks and contracts mean the same thing at every position. Points aren’t adjusted when scoring rules changed.'] : [
      '“Highest” marks a fact. Salary, points for the money and contract rows are never marked.', kind.samePosition ? null : 'Rows for one position’s statistics are left out when positions differ.', `Salaries, years, totals and guarantees are what MFL records, read ${snapshotDateLabel(now.contractsDate)}. The cost to cut a player comes from Front Office.`,
      `Total contract value covers every year, including years already played. ${PER_THOUSAND} divides his regular-season points by this season’s salary alone, so a contract whose salary changes also shows the next different one. Average annual value is the figure on record that prices extensions. It isn’t his salary and isn’t the total divided by the years.`, '“Contract under review” means the recorded years don’t fit the kind of contract MFL lists. The figures are shown as recorded.',
      current && cols.some((c) => c.p.fullSeason) ? freeAgentScores(now) : null]).filter(Boolean).map((t) => h('p', null, t)));
    host.replaceChildren(...[bar, leads.some(Boolean) ? h('div', { class: 'pp-lead' }, leads) : null, cols.length > 1 && kindWords ? h('p', { class: 'pp-say' }, kindWords) : null, cols.length ? null : add, ...notes, table, ...after, cols.length && !two && v.open.includes('consistency') ? WeekLegend() : null, cols.length && current && !two && proj && v.open.includes('next') ? Note(projectedNote(now)) : null, reading].filter(Boolean));
    if (typeof focus === 'string') (host.querySelector(focus) ?? host.querySelector('button'))?.focus();
  }
  onResearch(host, () => { if (picks.ids().join() !== drawn) again(); });
  draw(); return [host];
}
