// Compare: up to four players side by side, or two of them in seasons of their own. Any positions. Scores use everyone's finished weeks and never change
// with a page's filters. What may be called highest, and what is hidden when seasons or positions differ, is in src/data/compare_model.js.
import { weeksText } from '../standings/as_of.js';
import { h, uid } from '../../lib/dom.js';
import { s } from '../../lib/svg.js';
import { keepPlace } from '../../lib/keep_place.js';
import { store } from '../../core/store.js';
import { ownThings, onWhose } from '../../core/whose.js';
import { Label } from '../label/label.js';
import { Button } from '../controls/controls.js';
import { openDialog } from '../dialog/dialog.js';
import { toast } from '../toast/toast.js';
import { playerIndex, playerName, contractText, positionText, acquisition } from '../../data/player_index.js';
import { officeTeam } from '../../data/cap_team.js';
import { reviewReason } from '../../data/contract_review.js';
import { payFacts, bioOf, nextGames, opponentText, POSITION_WORDS, PER_THOUSAND, middle } from '../../data/player_stats.js';
import { statisticsBook, bookSeasons, boxTotals } from '../../data/statistics_model.js';
import { periodChoices, periodIndex, rankLabel } from '../../data/browse_model.js';
import { GROUPS, LAYOUTS, readOpen, layoutOf, leaders, kindOf, firstFocus, difference, LEADS } from '../../data/compare_model.js';
import { scoringText, formatText } from '../../data/scoring_seasons.js';
import { dateLabel, moneyExact, snapshotDateLabel } from '../../format/index.js';
import { Note } from '../../screens/shared.js';
import { ask, dataOf } from './facts.js';
import { Card } from './portrait.js';
import { PlayerPicker } from './search.js';
import { Menu } from './menu.js';
import { openPlayerProfile } from './profile.js';
import { moveWords, teamName, mostWords } from './sections.js';
import { ReviewTag } from './browse.js';
import { cutState } from '../front_office/price_state.js';
import { comparison, WeekStrip, WeekLegend, COMPARE_LIMIT, freeAgentScores, projectedNote, hasScore } from './parts.js';

export { leaders };
const one = (v) => v.toFixed(1), DASH = '—', signed = (v, text) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${text(Math.abs(v))}`;
const topWeeks = (p, index, most = 12) => { const got = p.finishes.filter((f) => f.week <= index.regularThrough && f.points !== null); return got.length ? { top: got.filter((f) => f.place && f.place <= most).length, games: got.length } : null; };
const remembered = new Map();   // season, open groups and the two-player view, kept for this visit
onWhose(() => remembered.clear());   // someone else's, or known only now: read the kept view again
/** What an NFL box score counts for each position, per NFL game. Defenders are left out: how often one is used needs snap counts. */
const USED = { QB: [['Throws', 'pass_att'], ['Carries', 'rush_att']], RB: [['Carries', 'rush_att'], ['Targets', 'targets']], WR: [['Targets', 'targets'], ['Air yards', 'receiving_air_yards']], TE: [['Targets', 'targets'], ['Air yards', 'receiving_air_yards']], PK: [['Field goals tried', 'fg_att']], PN: [['Punts', 'punts']] };

export function PlayerCompare({ snapshot, franchiseId }) {
  const now = playerIndex(snapshot), book = statisticsBook(), picks = comparison(franchiseId), host = h('div', { class: 'pp-compare' }), own = ownThings(store);
  if (!remembered.has(franchiseId)) remembered.set(franchiseId, { season: now.season, open: readOpen(own.get('players.compare', null)?.open), focus: null });
  const v = remembered.get(franchiseId), periods = new Map(periodChoices(now, book).filter(([k]) => k === 'regular' || /^\d+$/.test(k)).map((c) => [c[0] === 'regular' ? now.season : Number(c[0]), c]));
  const indexOf = (season) => periodIndex(now, book, periods.get(season)), seasonsHeld = [now.season, ...bookSeasons(book).filter((y) => y < now.season)];
  const played = (id, season) => indexOf(season).byId.get(id)?.games > 0, seasonsOf = (id) => seasonsHeld.filter((y) => y === now.season ? now.byId.has(id) : played(id, y));
  let queued = false, replacing = null;
  const news = () => { if (queued) return; queued = true; setTimeout(() => { queued = false; if (host.isConnected && !host.contains(document.activeElement?.closest?.('.player-picker, [role=combobox], input') ?? null)) again(); }, 60); };
  const again = () => keepPlace(host, host.querySelector('.pp-scroll'), draw);
  const open = (p, opener) => openPlayerProfile(p.id, opener, { snapshot, onClose: () => draw() });
  /** One column: a player in a season. p is that season's line; today: whether contracts, injuries and games ahead are his now. */
  const column = ({ id, season }) => { const index = indexOf(season), today = now.byId.get(id), p = index.byId.get(id) ?? (today ? { ...today, points: null, ppg: null, games: 0, pointsRank: null, ppgRank: null, finishes: [], lastFour: null, recentPPG: null, recentGames: 0 } : null); return p ? { id, season, index, p, now: today ?? p, current: season === now.season, pos: p.pos } : null; };
  const boxOf = (c) => boxTotals(book, c.season, 1, c.index.regularThrough, (id) => c.index.byId.get(id)?.pos)?.byId.get(c.id) ?? null;

  function draw(focus) {
    const ids = picks.ids().filter((id) => now.byId.has(id)); if (v.focus && !ids.length) v.focus = null;
    if (v.focus) { v.focus = v.focus.map((c, i) => (ids.includes(c.id) ? c : { id: ids[Math.min(i, ids.length - 1)], season: now.season })); }
    const cols = (v.focus ?? ids.map((id) => ({ id, season: v.season }))).map(column).filter(Boolean), kind = kindOf(cols), two = Boolean(v.focus), current = cols.every((c) => c.current), proj = now.projections, slot = !two && !picks.full && cols.length > 0;
    const read = (name, args) => dataOf(ask(name, args, news)), games = cols.length && current ? read('nflGames', {}) : null, allowed = cols.length && current ? read('allowed', { week: Math.min(17, now.through + 1) }) : null;
    const each = (fn) => new Map([...new Set(cols.map((c) => c.id))].map((id) => [id, fn(now.byId.get(id) ?? cols.find((c) => c.id === id).p)]));
    const bio = each((p) => bioOf(read('playerBio', { playerId: p.id }))), past = each((p) => ask('playerSeasons', { playerId: p.id }, news)), pay = each((p) => payFacts(now, p)), next = each((p) => nextGames(p, games, allowed, now.through));
    const office = each((p) => (p.franchiseId && snapshot.contracts ? officeTeam(snapshot, p.franchiseId).rows.find((r) => r.id === p.id) ?? null : null));
    const quiet = (t) => h('span', { class: 'pp-mu' }, t), cell = (kids) => h('td', { role: 'cell' }, kids), differs = two && kind.onePlayer;
    const empty = () => (slot ? h('td', { role: 'cell', class: 'pp-void' }) : null);
    const line = (name, kids, under, diff) => h('tr', { role: 'row' }, h('th', { scope: 'row', role: 'rowheader' }, name, under ? h('small', null, under) : null), kids, differs ? h('td', { role: 'cell', class: 'pp-diff' }, diff ?? DASH) : null, empty());
    /** value(c) -> number or null; show(value, c) -> what is printed; under(c) -> the small line; of: a small line under the name */
    const row = (name, value, show, { under, highlight = kind.highlights, of, diff = false } = {}) => {
      const values = cols.map(value), best = highlight ? leaders(values) : new Set(), d = diff ? difference(values[0], values[1]) : null;
      return line(name, cols.map((c, i) => cell([h('b', { class: best.has(i) ? 'is-best' : null }, values[i] === null || values[i] === undefined ? DASH : show(values[i], c)), best.has(i) ? h('span', { class: 'pp-high' }, 'Highest') : null, under?.(c) ? h('small', null, under(c)) : null])), of, d === null ? null : signed(d, (x) => show(x, cols[0])));
    };
    const free = (name, f, of) => line(name, cols.map((c) => cell(f(c))), of), money = (x) => moneyExact(x), plain = { highlight: false };
    const group = (key, under, rows) => { const isOpen = two || v.open.includes(key), id = `pp-cg-${key}`, name = GROUPS.find((g) => g[0] === key)[1], span = String(cols.length + 1 + (slot || differs ? 1 : 0));
      return h('tbody', { role: 'rowgroup' }, h('tr', { role: 'row', class: 'pp-cg' }, h('th', { scope: 'colgroup', role: 'columnheader', colspan: span },
        two ? name : h('button', { type: 'button', id, 'data-fk': id, 'aria-expanded': String(isOpen), on: { click: () => { v.open = isOpen ? v.open.filter((k) => k !== key) : [...v.open, key]; again(); } } }, h('span', { class: 'pp-tri', 'aria-hidden': 'true' }, isOpen ? '▾' : '▸'), name), under ? h('small', null, under) : null)), isOpen ? rows().filter(Boolean) : null); };

    // ---------- the pictures in a cell ----------
    const most = Math.max(1, ...cols.flatMap((c) => c.p.finishes.map((f) => f.points).filter((x) => x !== null)));
    const dots = (c) => { const got = c.p.finishes.filter((f) => f.week <= c.index.regularThrough && f.points !== null).map((f) => f.points); if (!got.length) return quiet('No games'); const m = middle(got), x = (t) => 6 + (Math.max(0, t) / most) * 188;
      return [s('svg', { class: 'pp-dots', viewBox: '0 0 200 40', role: 'img', 'aria-label': `Weekly scores for ${playerName(c.p)}: median ${one(m)}` }, s('line', { class: 'base', x1: 0, x2: 200, y1: 20, y2: 20 }), got.map((t) => s('circle', { cx: x(t), cy: 20, r: 5 })), s('line', { class: 'mid', x1: x(m), x2: x(m), y1: 6, y2: 34 })), h('small', null, `Median ${one(m)}, low ${one(Math.min(...got))}, high ${one(Math.max(...got))}`)]; };
    const weeksWide = Math.max(1, ...cols.map((c) => c.index.regularThrough)), top = one(most);
    const weekBars = (c) => { const f = c.p.finishes.filter((w) => w.week <= c.index.regularThrough); if (!f.some((w) => w.points !== null)) return quiet('No games'); const wide = 200 / weeksWide;
      return s('svg', { class: 'pp-bars', viewBox: '0 0 200 72', role: 'img', 'aria-label': `Points by week for ${playerName(c.p)}: ${f.map((w) => `Week ${w.week} ${w.points === null ? (w.bye ? 'bye' : 'no score') : one(w.points)}`).join('; ')}` }, f.map((w) => { const tall = w.points === null ? 6 : Math.max(1, (Math.max(0, w.points) / most) * 52); return s('rect', { class: w.points === null ? 'none' : 'c1', x: (w.week - 1) * wide + 1.5, width: wide - 3, y: 53 - tall, height: tall }); }), s('text', { class: 'start', x: 0, y: 68 }, 'Week 1'), s('text', { class: 'end', x: 200, y: 68 }, String(weeksWide))); };
    // Every player's chart covers the same five seasons, each season in the same place, on one scale. A season he has no score in is a dash there, never a gap closed up.
    const YEARS = 5, firstYear = now.season - YEARS + 1, spread = Array.from({ length: YEARS }, (_, i) => firstYear + i);
    const averages = (c) => { const held = seasonsHeld.filter((y) => y < now.season && y >= firstYear).map((y) => { const q = indexOf(y).byId.get(c.id); return q?.games ? [y, q.ppg ?? q.points / q.games] : null; }).filter(Boolean).reverse();
      const asked = book ? held : (dataOf(past.get(c.id))?.seasons ?? []).filter((r) => r.season < now.season && r.season >= firstYear && r.games).reverse().map((r) => [r.season, r.points / r.games]), mine = now.byId.get(c.id); return [...asked, ...(mine?.games ? [[now.season, mine.ppg ?? mine.points / mine.games]] : [])]; };
    const high = Math.max(0.1, ...cols.flatMap((c) => averages(c).map((r) => r[1])));
    const trend = (c) => { const a = averages(c), state = past.get(c.id).state, note = book || dataOf(past.get(c.id)) ? null : h('small', null, state === 'loading' ? 'Loading earlier seasons…' : state === 'not_connected' ? 'Earlier seasons need the league connection.' : 'Couldn’t load earlier seasons.'); if (!a.length) return note ?? quiet('No scored seasons');
      return [s('svg', { class: 'pp-ch pp-trend', viewBox: '0 0 200 74', role: 'img', 'aria-label': `Points per game by season for ${playerName(c.p)}: ${a.map(([y, x]) => `${y}, ${one(x)}`).join('; ')}` }, spread.map((year, i) => { const x = a.find((r) => r[0] === year)?.[1] ?? null, name = s('text', { x: i * 40 + 20, y: 72 }, `’${String(year).slice(2)}`); if (x === null) return [s('text', { x: i * 40 + 20, y: 56 }, DASH), name]; const tall = Math.max(1, (Math.max(0, x) / high) * 42); return [s('rect', { class: year === c.season ? 'c1' : 'cn', x: i * 40 + 3, width: 34, y: 58 - tall, height: tall }), s('text', { class: 'v', x: i * 40 + 20, y: 52 - tall }, one(x)), name]; })), note]; };

    // ---------- the rows ----------
    const rankText = (c, field) => { const r = c.p[field], label = rankLabel(c.index, c.p, field); return r ? `${c.pos} ${label} of ${r.of}` : null; };
    const got = (c) => { const m = acquisition(c.now); return h('small', null, m ? `${moveWords(m).replace(` by ${teamName(c.now.franchiseId)}`, '')}${m.amount ? `, ${moneyExact(m.amount)}` : ''}, ${dateLabel(m.at * 1000).replace(/^\w+ /, '')}` : c.now.franchiseId ? `Before ${now.season}` : 'Free agent'); };
    const later = (c) => { const a = (office.get(c.id)?.actions ?? []).filter((x) => /extend|tag/i.test(x.key)); return a.length ? a.map((x) => h('small', null, h('strong', null, `${x.label}: `), x.detail ?? x.when ?? '')) : h('small', null, 'None listed'); };
    const share = (c) => { const t = topWeeks(c.p, c.index); return t ? t.top / t.games : null; }, form = (c) => c.p.lastFour ?? null, deal = (c) => c.now.contract ?? null;
    const contractRows = () => [...[1, 2].map((i) => row(`Salary, ${now.season + i}`, (c) => (deal(c) && i < deal(c).remainingYears ? deal(c).salarySchedule[i] ?? null : null), money, plain)),
      free('Signed through', (c) => (deal(c) ? [h('b', null, String(deal(c).endSeason ?? DASH)), h('small', null, contractText(deal(c))), reviewReason(deal(c)) ? h('small', { class: 'pp-review' }, ReviewTag(reviewReason(deal(c))), ' ', reviewReason(deal(c))) : null] : h('b', null, DASH))),
      row('Total contract value', (c) => deal(c)?.tcv ?? null, money, { ...plain, of: 'all years, including played' }), row('Average a year, as recorded', (c) => deal(c)?.aavSegments?.at(-1) ?? null, money, plain),
      free('Guarantee when signed', (c) => (!deal(c) ? h('b', null, DASH) : deal(c).guaranteeAmbiguous ? quiet('More than one amount is recorded') : typeof deal(c).recordedGuarantee === 'number' ? h('b', null, money(deal(c).recordedGuarantee)) : quiet('None recorded')), 'as MFL records it')];
    const cut = (c) => { const r = office.get(c.id), x = r?.cut, none = x ? cutState(franchiseId, r) : 'Not available'; return deal(c) ? [h('b', null, none ?? (x.cost ? moneyExact(x.cost) : 'Free')), none && x?.why ? h('small', null, x.why) : null, x?.guaranteed && x.earned != null ? h('small', null, `${moneyExact(x.earned)} of ${moneyExact(x.guaranteed)} earned`) : null] : h('b', null, DASH); };
    const weeksWords = kind.sameSeason && cols.length ? weeksText(1, cols[0].index.regularThrough) : null;
    const mixed = cols.length > 1 && !kind.samePosition;
    const part = (name, under) => (mixed ? h('tr', { role: 'row', class: 'pp-part' }, h('th', { scope: 'colgroup', role: 'columnheader', colspan: String(cols.length + 1 + (slot || differs ? 1 : 0)) }, name, h('small', null, under))) : null);
    const his = (name, field) => (mixed ? free(name, (c) => (c.p[field] ? h('b', null, rankText(c, field)) : quiet('Not ranked')), 'at his position') : null);
    const against = () => (current ? row('Against rostered players at his position', (c) => pay.get(c.id).betterThan, (x) => (x === 100 ? 'Better than all of them' : `Better than ${x}%`), { highlight: !kind.onePlayer }) : null);
    const production = () => [part('Raw points', 'What he scored. Positions score differently, so a bigger number here isn’t a better player.'), row(weeksWords ? `Points, ${weeksWords}` : 'UPS points', (c) => (c.p.games ? c.p.points : null), one, { diff: true, under: (c) => (mixed ? null : rankText(c, 'pointsRank')) }), row('PPG', (c) => (c.p.games ? c.p.ppg : null), one, { diff: true, under: (c) => (c.p.games && !mixed ? rankText(c, 'ppgRank') ?? 'Too few games to rank' : null) }),
      free('Games', (c) => { const nfl = boxOf(c)?.games ?? null; return [h('b', null, `${c.p.games} · ${nfl ?? DASH}`), nfl === null ? h('span', { class: 'sr-only' }, 'NFL games not available') : null]; }, 'MFL score weeks · NFL games'),
      mixed ? null : against(),
      row('Last 4 games', form, one, { diff: true, under: (c) => { if (!c.p.games || form(c) === null || c.p.ppg === null) return null; const by = one(Math.abs(form(c) - c.p.ppg)); return by === '0.0' ? 'Same as his average' : `${form(c) > c.p.ppg ? '+' : '−'}${by} from his average`; } }),
      row('Last 4 NFL weeks', (c) => c.p.recentPPG ?? null, one, { diff: true, under: (c) => (c.p.recentGames ? `${c.p.recentGames} ${c.p.recentGames === 1 ? 'game' : 'games'}` : null), of: weeksWords ? weeksText(Math.max(1, cols[0].index.regularThrough - 3), cols[0].index.regularThrough) : null }),
      free('Points by week', weekBars, `Same weeks and same scale for everyone: a full-height bar is ${top}. A dashed box is a week with no score`), kind.onePlayer ? null : free('PPG by season', trend, 'UPS regular seasons, same years and same scale for everyone. A dash is a season with no score'),
      part('Against his own position', 'How he stands among players he can be compared with. Use this across positions.'), his('Points rank', 'pointsRank'), his('PPG rank', 'ppgRank'), mixed ? against() : null];
    const consistency = () => [free('Every week, one dot each', dots, `one scale for everyone, 0 to ${top}`), row('Top-12 weeks', share, (x) => `${Math.round(x * 100)}%`, { under: (c) => { const t = topWeeks(c.p, c.index); return t ? `${t.top} of ${t.games} games` : null; } }), row('Top-24 weeks', (c) => { const t = topWeeks(c.p, c.index, 24); return t ? t.top / t.games : null; }, (x) => `${Math.round(x * 100)}%`, { under: (c) => { const t = topWeeks(c.p, c.index, 24); return t ? `${t.top} of ${t.games} games` : null; } }),
      free('Finish each week', (c) => (hasScore(c.p) ? WeekStrip(c.p) : quiet('No scores')))];
    const used = cols.length && kind.samePosition ? USED[cols[0].pos] ?? [] : [];
    const opportunity = () => [...used.map(([label, key]) => row(`${label} per game`, (c) => { const b = boxOf(c), n = b?.totals?.[key]; return b?.games && typeof n === 'number' ? n / b.games : null; }, one, { diff: true })), free('Snap share', () => Label({ family: 'data', value: 'withheld' }), 'no source is cleared for use')];
    const value = () => [row(`Salary, ${now.season}`, (c) => deal(c)?.currentSalary ?? null, money, { ...plain, under: (c) => { const r = pay.get(c.id).pay; return r ? `${c.now.pos}${r.rank} of ${r.of} by salary` : null; } }),
      row(PER_THOUSAND, (c) => pay.get(c.id).perThousand, one, { ...plain, under: (c) => (pay.get(c.id).usualPerThousand != null ? `Median of ${POSITION_WORDS[c.now.pos]}: ${one(pay.get(c.id).usualPerThousand)}` : null) }),
      free('Salary rank against scoring rank', (c) => { const { pay: a, scoring: b } = pay.get(c.id); return a && b ? [h('b', null, `Paid ${c.now.pos}${a.rank}, scoring ${c.now.pos}${b.rank}`), h('small', null, `of ${a.of} rostered`)] : h('b', null, DASH); }),
      row('Comparable veteran salary', (c) => pay.get(c.id).like?.salary ?? null, money, { ...plain, under: (c) => { const l = pay.get(c.id).like; return l ? `Median of ${l.players}, ${one(l.low)} to ${one(l.high)} PPG` : 'Too few score close to him'; } })];
    const ahead = () => [...[0, 1].map((i) => now.through + 1 + i).filter((w) => w <= 17).map((w) => free(`Week ${w}`, (c) => { const g = next.get(c.id).find((x) => x.game.week === w); return g ? [h('b', null, opponentText(g.game)), g.allows ? h('small', null, `Allows ${mostWords(g.allows.rank)} of ${g.allows.of} teams to ${POSITION_WORDS[c.now.pos]}`) : null] : quiet(games ? 'No game' : c.now.team ? 'NFL schedule not loaded' : 'No NFL team'); })),
      proj ? row(`Projected, Week ${proj.week}`, (c) => c.now.projected ?? null, one, { under: (c) => (c.now.projected != null ? 'MFL' : null) }) : null, free('Injury', (c) => (c.now.injury ? [h('b', null, c.now.injury.status), c.now.injury.detail ? h('small', null, c.now.injury.detail) : null] : quiet(c.now.injuryRead ? 'Not on MFL’s injury list' : c.now.injuryRead === null ? 'Not available' : 'Not recorded')))];
    const about = (what) => { const r = (c) => ask('playerBio', { playerId: c.id }, news).state; return (c) => { const x = what(bio.get(c.id)); return x ? h('b', null, String(x)) : quiet(bio.get(c.id) ? 'MFL doesn’t say' : r(c) === 'loading' ? 'Loading…' : 'Needs the league connection'); }; };
    const dynasty = () => [free('Age', about((b) => b?.age), 'today'), free('NFL draft', about((b) => b?.draft)), free('Position and bye', (c) => quiet(`${positionText(c.now)}${c.now.bye ? `, bye Week ${c.now.bye}` : ''}`))];
    const mode = () => { // two columns that aren't one season at one position: only what means the same in both
      const rows = [group('production', kind.onePlayer ? 'each season’s UPS regular season' : null, () => [row('UPS points', (c) => (c.p.games ? c.p.points : null), one, { diff: true }), row('Games', (c) => c.p.games || null, String, { diff: true, of: 'MFL score weeks' }), row('PPG', (c) => (c.p.games ? c.p.ppg : null), one, { diff: true }),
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
    const swap = (c) => PlayerPicker({ id: 'compare-replace', label: `Replace ${playerName(c.p)} with`, index: now, exclude: (p) => picks.has(p.id), onPick: (p) => { picks.replace(c.id, p.id); replacing = null; draw(`[data-fk="cmp-swap-${p.id}"]`); } });
    const small = (label, text, run, fk, more = {}) => h('button', { type: 'button', class: 'pp-tool', 'aria-label': label, title: label, 'data-fk': fk, ...more, on: { click: run } }, text);
    const tools = (c, i) => { const name = playerName(c.p), move = (by) => () => { picks.move(c.id, by); again(); const fk = `cmp-${by < 0 ? 'left' : 'right'}-${c.id}`, b = host.querySelector(`[data-fk="${fk}"]`); (b?.disabled ? host.querySelector(`[data-fk="cmp-${by < 0 ? 'right' : 'left'}-${c.id}"]`) : b)?.focus(); };
      return h('div', { class: 'pp-ctools' }, small(`Move ${name} left`, '◂', move(-1), `cmp-left-${c.id}`, { disabled: i === 0 }), small(`Move ${name} right`, '▸', move(1), `cmp-right-${c.id}`, { disabled: i === cols.length - 1 }),
        small(`Replace ${name}`, '⇄ Replace', () => { replacing = replacing === c.id ? null : c.id; draw(replacing ? '#compare-replace' : `[data-fk="cmp-swap-${c.id}"]`); }, `cmp-swap-${c.id}`, { 'aria-expanded': String(replacing === c.id) })); };
    const pickTwo = (c, i) => { const set = (x) => { v.focus[i] = { ...v.focus[i], ...x }; const his = seasonsOf(v.focus[i].id); if (!his.includes(v.focus[i].season)) v.focus[i].season = his[0] ?? now.season; again(); }, a = uid('pp-two'), b = uid('pp-two'), choose = (id, fk, label, value, options, change) => h('label', { class: 'fo-field', for: id }, label, h('select', { id, class: 'field', 'data-fk': fk, on: { change: (e) => change(e.target.value) } }, options.map(([x, t]) => h('option', { value: x, selected: String(x) === String(value) }, t))));
      return h('div', { class: 'pp-two-pick' }, choose(a, `two-who-${i}`, i ? 'Second player' : 'First player', c.id, ids.map((id) => [id, playerName(now.byId.get(id))]), (id) => set({ id })), choose(b, `two-when-${i}`, 'Season', c.season, seasonsOf(c.id).map((y) => [y, String(y)]), (y) => set({ season: Number(y) }))); };
    const kindWords = two && !kind.highlights ? `Nothing is marked highest when ${kind.sameSeason ? 'positions' : 'seasons'} differ` : kind.highlights ? 'Same season, same position: the highest is marked' : kind.sameSeason ? 'Only rows that set each one against his own position mark a highest' : 'Nothing is marked highest when seasons differ';
    const headline = !cols.length ? '' : kind.onePlayer ? playerName(cols[0].p) : kind.samePosition && cols[0].pos ? POSITION_WORDS[cols[0].pos][0].toUpperCase() + POSITION_WORDS[cols[0].pos].slice(1) : 'Different positions';
    const head = h('thead', { role: 'rowgroup' }, h('tr', { role: 'row' }, h('td', { role: 'cell', class: 'pp-corner' }, h('strong', null, headline), h('small', null, kindWords)), cols.map((c, i) => h('th', { scope: 'col', role: 'columnheader' }, two ? pickTwo(c, i) : tools(c, i),
      Card(c.current ? c.p : { ...c.p, injury: null }, bio.get(c.id), { onOpen: open, under: h('small', null, c.current && !two ? (c.p.franchiseId ? teamName(c.p.franchiseId) : 'Free agent') : `${c.season} · ${weeksText(1, c.index.regularThrough)}`), end: two ? null : h('button', { type: 'button', class: 'pp-x', 'aria-label': `Remove ${playerName(c.p)}`, on: { click: () => { picks.remove(c.id); draw('#compare-add'); } } }, '×') }),
      !two && replacing === c.id ? h('div', { class: 'pp-swap' }, swap(c)) : null)), differs ? h('td', { role: 'cell', class: 'pp-diff' }, h('strong', null, 'Difference')) : null, slot ? h('td', { role: 'cell', class: 'pp-slot' }, h('div', null, add)) : null));
    const full = () => [group('production', 'UPS points, MFL', production), group('consistency', `finishes among ${kind.samePosition && cols[0].pos ? POSITION_WORDS[cols[0].pos] : 'players at his position'}`, consistency),
      kind.samePosition ? group('opportunity', 'NFL box scores, per NFL game', opportunity) : null, ...(current ? [group('value', 'pay against points, regular season', value), group('contract', `as recorded by MFL · ${snapshotDateLabel(now.contractsDate)}`, () => [...contractRows(), free('To cut today', cut), free('Extension and tag', later), free('How his team got him', got)]), group('next', null, ahead)] : []), group('dynasty', 'facts only; no valuation', dynasty)];
    const table = !cols.length ? null : h('div', { class: 'pp-scroll', role: 'region', tabindex: '0', 'aria-label': 'Player comparison' }, h('table', { class: `pp-cmp n${cols.length}${slot ? ' has-slot' : ''}${differs ? ' has-diff' : ''}`, role: 'table' }, h('caption', { class: 'sr-only' }, 'Player comparison'), head, two && !kind.highlights ? mode() : full()));

    // ---------- the lead line, the bar and the notes ----------
    const lead = (title, valueOf, show, least = false) => { const values = cols.map(valueOf), best = leaders(least ? values.map((x) => (x === null || x === undefined ? null : -x)) : values); return best.size ? h('span', null, `${title}: `, h('b', null, cols.filter((_, i) => best.has(i)).map((c) => playerName(c.p)).join(', ')), ' ', show(values[[...best][0]])) : null; };
    const leads = cols.length < 2 || kind.onePlayer ? [] : current && !two ? [lead(LEADS.position, (c) => pay.get(c.id).betterThan, (x) => (x === 100 ? 'above everyone' : `above ${x}%`)), lead(LEADS.later, (c) => (deal(c)?.remainingYears > 1 ? deal(c).salarySchedule[1] ?? null : null), money, true)] : kind.highlights ? [lead(LEADS.ppg, (c) => c.p.ppg, one)] : [];
    const seasonMenu = Menu({ label: 'Season', value: periods.get(v.season)[1].replace(/^Regular season (\d+)/, (_, y) => `${y} · regular season`), items: () => [...periods].map(([y, c]) => ({ text: String(y), note: c[1].split(' · ').at(-1), on: y === v.season, pick: () => { v.season = y; draw(); seasonNow(); } })) }), seasonNow = () => host.querySelector('.pp-cmpbar .pl-menu-button')?.focus();
    const layoutMenu = Menu({ label: 'Layout', value: LAYOUTS.find((l) => l[0] === layoutOf(v.open))?.[1] ?? 'My own', items: () => LAYOUTS.map(([key, text, groups]) => ({ text, note: groups.length === GROUPS.length ? 'Every group open' : groups.map((k) => GROUPS.find((g) => g[0] === k)[1]).join(', '), on: layoutOf(v.open) === key, pick: () => { v.open = [...groups]; draw(); host.querySelectorAll('.pp-cmpbar .pl-menu-button')[1]?.focus(); } })) });
    const focusButton = h('button', { type: 'button', class: `ubtn sm${two ? ' pri' : ''}`, 'data-fk': 'cmp-focus', 'aria-pressed': String(two), on: { click: () => { v.focus = two ? null : firstFocus(ids, v.season, seasonsOf); replacing = null; again(); } } }, two ? 'Focused: two players' : 'Focus two players');
    const help = h('button', { type: 'button', class: 'pl-link', 'data-fk': 'cmp-help', on: { click: () => openHelp(help) } }, h('span', { class: 'pl-ask', 'aria-hidden': 'true' }, '?'), two ? ' Comparing across seasons and positions ▸' : ' How Compare reads contracts ▸');
    const bar = !cols.length ? null : h('div', { class: 'pp-cmpbar' }, two ? null : [seasonMenu.node, layoutMenu.node], focusButton, two ? h('span', { class: 'pp-mu' }, 'Highlights are off whenever seasons or positions differ') : null,
      h('div', { class: 'pl-bar-end' }, two ? null : Button({ label: 'Save as my view', variant: 'sm', onClick: () => { own.set('players.compare', { open: v.open }); toast({ title: 'View saved', body: 'Compare opens with these groups on this browser.', kind: 'ok' }); } }), help));
    const notes = [];
    if (cols.length === 1 && !two) notes.push(Note('Add one more player to compare.'));
    if (!cols.length) notes.push(Note('Add players here, or tick Cmp beside players in Browse. Any positions, up to four.'));
    const after = picks.full && !two ? [Note(`Compare holds ${COMPARE_LIMIT} players. Remove or replace one to add another.`)] : [];
    if (cols.length > 1 && !kind.samePosition) after.push(Note(two ? 'Position-specific rows (carries, targets, tackles) are hidden across positions, and nothing is marked highest.' : 'These players are at different positions, so rows for one position’s statistics are left out, and only rows that compare each one with his own position are marked.'));
    if (cols.length && !kind.sameSeason) after.push(Note(kind.changes.length ? `Scoring changed between these seasons. ${kind.changes.map((c) => `${c.season}: ${c.what.join('; ')}`).join('. ')}.` : 'Both seasons used the same scoring rules.'));
    if (cols.length && !two && v.season !== now.season) after.push(Note(`${scoringText(v.season)}. Pay, contracts and the games ahead are today’s, so they show only with ${now.season}.`));
    if (two) after.push(Note(ids.length > 2 ? `One shared selection: the ${ids.length} players you picked stay selected underneath; leaving focus restores them.` : 'Your picks stay selected underneath; leaving focus restores them.'));
    if (cols.length > 1 && !two) after.push(Note('“Highest” marks a fact and is printed as a word. Salary, points for the money and contract rows are never marked.'));
    host.replaceChildren(...[bar, leads.some(Boolean) ? h('div', { class: 'pp-lead' }, leads) : null, ...notes, cols.length ? null : add, table, ...after, cols.length && !two && v.open.includes('consistency') ? WeekLegend() : null, cols.length && current && !two && proj && v.open.includes('next') ? Note(projectedNote(now)) : null, current && !two && cols.some((c) => c.p.fullSeason) ? Note(freeAgentScores(now)) : null].filter(Boolean));
    if (typeof focus === 'string') (host.querySelector(focus) ?? host.querySelector('button'))?.focus();
  }
  function openHelp(opener) {
    openDialog({ title: v.focus ? 'Comparing across seasons and positions' : 'How Compare reads contracts', returnFocus: opener, actions: [{ label: 'Close', variant: 'pri' }], body: v.focus ? [
      h('p', null, 'Each side is one player in one season, counted over that season’s UPS regular season. Ranks are among everyone at his position that season.'), h('p', null, 'Only points, PPG, ranks and contracts mean the same thing at every position, so the other rows are hidden when positions differ.'), h('p', null, 'Seasons can use different scoring rules. When they do, what changed is written under the table, and points aren’t adjusted.')] : [
      h('p', null, `Salaries, years, totals and guarantees are what MFL records, read ${snapshotDateLabel(now.contractsDate)}. The cost to cut a player comes from Front Office.`), h('p', null, `Total contract value covers every year of the contract, including years already played. ${PER_THOUSAND} divides his regular-season points by this season’s salary.`), h('p', null, '“Contract under review” means the recorded years don’t fit the kind of contract MFL lists. The figures are shown as recorded.')] });
  }
  draw(); return [host];
}
