// Compare: up to four players side by side, any positions. Scores use everyone's finished weeks and never change with a page's filters.
// The best figure is highlighted only when the players share a position, or on a row that already compares each one with his own position.
// Pay, points for the money and contract rows are never highlighted: cheaper or longer isn't better by itself.
import {weeksText} from '../standings/as_of.js';
import { h } from '../../lib/dom.js';
import { s } from '../../lib/svg.js';
import { Money } from '../money/money.js';
import { playerIndex, playerName, contractText, positionText, acquisition } from '../../data/player_index.js';
import { officeTeam } from '../../data/cap_team.js';
import { payFacts, bioOf, nextGames, opponentText, POSITION_WORDS, PER_THOUSAND, middle } from '../../data/player_stats.js';
import { dateLabel, moneyExact } from '../../format/index.js';
import { Note } from '../../screens/shared.js';
import { ask, dataOf } from './facts.js';
import { Card } from './portrait.js';
import { PlayerPicker } from './search.js';
import { openPlayerProfile } from './profile.js';
import { moveWords, teamName, mostWords } from './sections.js';
import { comparison, WeekStrip, WeekLegend, COMPARE_LIMIT, freeAgentScores, projectedNote, hasScore } from './parts.js';

const one = (v) => v.toFixed(1), DASH = '—', rankWords = (p, r) => (r ? `${p.pos}${r.rank} of ${r.of}` : 'Not ranked');
const topWeeks = (p, index) => { const got = p.finishes.filter((f) => f.week <= index.regularThrough && f.points !== null); return got.length ? { top: got.filter((f) => f.place && f.place <= 12).length, games: got.length } : null; };
/** Which columns hold the best figure. -> Set of positions in the list; empty when there is nothing to call best. */
export function leaders(values) { const got = values.filter((v) => v !== null && v !== undefined); if (got.length < 2 || new Set(got).size < 2) return new Set(); const most = Math.max(...got); return new Set(values.flatMap((v, i) => (v === most ? [i] : []))); }

export function PlayerCompare({ snapshot, franchiseId }) {
  const index = playerIndex(snapshot), picks = comparison(franchiseId), host = h('div', { class: 'pp-compare' });
  let queued = false; const news = () => { if (queued) return; queued = true; setTimeout(() => { queued = false; if (host.isConnected && !host.contains(document.activeElement?.closest?.('.player-picker, [role=combobox], input') ?? null)) draw(); }, 60); };
  const open = (p, opener) => openPlayerProfile(p.id, opener, { snapshot, onClose: () => draw() });
  function draw(focus) {
    const list = picks.ids().map((id) => index.byId.get(id)).filter(Boolean), same = new Set(list.map((p) => p.pos)).size === 1, now = index.projections;
    const read = (name, args) => dataOf(ask(name, args, news)), games = list.length ? read('nflGames', {}) : null, allowed = list.length ? read('allowed', { week: Math.min(17, index.through + 1) }) : null;
    const bio = new Map(list.map((p) => [p.id, bioOf(read('playerBio', { playerId: p.id }))])), past = new Map(list.map((p) => [p.id, ask('playerSeasons', { playerId: p.id }, news)]));
    const pay = new Map(list.map((p) => [p.id, payFacts(index, p)])), office = new Map(list.map((p) => [p.id, p.franchiseId && snapshot.contracts ? officeTeam(snapshot, p.franchiseId).rows.find((r) => r.id === p.id) ?? null : null])), next = new Map(list.map((p) => [p.id, nextGames(p, games, allowed, index.through)]));
    const quiet = (t) => h('span', { class: 'pp-mu' }, t), cell = (kids) => h('td', { role: 'cell' }, kids);
    const line = (name, kids) => h('tr', { role: 'row' }, h('th', { scope: 'row', role: 'rowheader' }, name), kids);
    /** value(p) -> number or null; show(value, p) -> what is printed; under(p) -> the small line */
    const row = (name, value, show, { under, highlight = same } = {}) => { const v = list.map(value), best = highlight ? leaders(v) : new Set(); return line(name, list.map((p, i) => cell([h('b', { class: best.has(i) ? 'is-best' : null }, v[i] === null || v[i] === undefined ? DASH : show(v[i], p), best.has(i) ? h('span', { class: 'sr-only' }, ', highest here') : null), under?.(p) ? h('small', null, under(p)) : null]))); };
    const free = (name, f) => line(name, list.map((p) => cell(f(p)))), money = (v) => Money({ value: v }), plain = { highlight: false };
    const group = (name, rows) => h('tbody', { role: 'rowgroup' }, h('tr', { role: 'row', class: 'pp-cg' }, h('th', { scope: 'colgroup', role: 'columnheader', colspan: String(list.length + 1) }, name)), rows.filter(Boolean));
    const most = Math.max(1, ...list.flatMap((p) => p.finishes.map((f) => f.points).filter((v) => v !== null)));
    const dots = (p) => { const v = p.finishes.filter((f) => f.week <= index.regularThrough && f.points !== null).map((f) => f.points); if (!v.length) return quiet('No games'); const m = middle(v), x = (t) => 6 + (Math.max(0, t) / most) * 188;
      return [s('svg', { class: 'pp-dots', viewBox: '0 0 200 40', role: 'img', 'aria-label': `Weekly scores for ${playerName(p)}: middle ${one(m)}` }, s('line', { class: 'base', x1: 0, x2: 200, y1: 20, y2: 20 }), v.map((t) => s('circle', { cx: x(t), cy: 20, r: 5 })), s('line', { class: 'mid', x1: x(m), x2: x(m), y1: 6, y2: 34 })), h('small', null, `Middle ${one(m)}, low ${one(Math.min(...v))}, high ${one(Math.max(...v))}`)]; };
    const seasonsOf = (p) => [...(dataOf(past.get(p.id))?.seasons ?? []).filter((r) => r.season < index.season && r.games).slice(0, 4).reverse().map((r) => [r.season, r.points / r.games]), ...(p.games ? [[index.season, p.ppg ?? p.points / p.games]] : [])];
    const high = Math.max(0.1, ...list.flatMap((p) => seasonsOf(p).map((r) => r[1])));
    const trend = (p) => { const a = seasonsOf(p), state = past.get(p.id).state, note = dataOf(past.get(p.id)) ? null : h('small', null, state === 'loading' ? 'Loading earlier seasons…' : state === 'not_connected' ? 'Earlier seasons need the league connection.' : 'Couldn’t load earlier seasons.'); if (!a.length) return note ?? quiet('No scored seasons');
      return [s('svg', { class: 'pp-ch pp-trend', viewBox: '0 0 200 74', role: 'img', 'aria-label': `Points a game by season for ${playerName(p)}: ${a.map(([y, v]) => `${y}, ${one(v)}`).join('; ')}` }, a.map(([year, v], i) => { const tall = Math.max(1, (Math.max(0, v) / high) * 42); return [s('rect', { class: year === index.season ? 'c1' : 'cn', x: i * 40 + 3, width: 34, y: 58 - tall, height: tall }), s('text', { class: 'v', x: i * 40 + 20, y: 52 - tall }, one(v)), s('text', { x: i * 40 + 20, y: 72 }, `’${String(year).slice(2)}`)]; })), note]; };
    const got = (p) => { const m = acquisition(p); return h('small', null, m ? `${moveWords(m).replace(` by ${teamName(p.franchiseId)}`, '')}${m.amount ? `, ${moneyExact(m.amount)}` : ''}, ${dateLabel(m.at * 1000).replace(/^\w+ /, '')}` : p.franchiseId ? `Before ${index.season}` : 'Free agent'); };
    const later = (p) => { const a = (office.get(p.id)?.actions ?? []).filter((x) => /extend|tag/i.test(x.key)); return a.length ? a.map((x) => h('small', null, h('strong', null, `${x.label}: `), x.detail ?? x.when ?? '')) : h('small', null, 'None listed'); };
    const lead = (title, value, show) => { const v = list.map(value), best = leaders(v); return best.size ? h('span', null, `${title}: `, h('b', null, list.filter((_, i) => best.has(i)).map(playerName).join(', ')), ` ${show(v[[...best][0]])}`) : null; };
    const share = (p) => { const t = topWeeks(p, index); return t ? t.top / t.games : null; }, form = (p) => (p.lastFour ?? null);
    const add = PlayerPicker({ id: 'compare-add', label: 'Add a player', index, exclude: (p) => picks.has(p.id), onPick: (p) => { picks.add(p.id); draw(true); } });
    const head = h('thead', { role: 'rowgroup' }, h('tr', { role: 'row' }, h('td', { role: 'cell' }, h('span', { class: 'sr-only' }, 'Measure')), list.map((p) => h('th', { scope: 'col', role: 'columnheader' }, Card(p, bio.get(p.id), { onOpen: open, under: h('small', null, p.franchiseId ? teamName(p.franchiseId) : 'Free agent'),
      end: h('button', { type: 'button', class: 'pp-x', 'aria-label': `Remove ${playerName(p)}`, on: { click: () => { picks.remove(p.id); draw(true); } } }, '×') })))));
    const weeks = weeksText(1, index.regularThrough), inWeek = (i) => index.through + 1 + i;
    const table = !list.length ? null : h('div', { class: 'pp-scroll', role: 'region', tabindex: '0', 'aria-label': 'Player comparison' }, h('table', { class: `pp-cmp n${list.length}`, role: 'table' }, h('caption', { class: 'sr-only' }, 'Player comparison'), head,
      group('Production', [row(`Points, ${weeks}`, (p) => (p.games ? p.points : null), one, { under: (p) => (p.games ? `${rankWords(p, p.pointsRank)}, ${p.games} ${p.games === 1 ? 'game' : 'games'}` : null) }), row('Points a game', (p) => (p.games ? p.ppg : null), one, { under: (p) => (p.games ? rankWords(p, p.ppgRank) : null) }),
        row('Against rostered players at his position', (p) => pay.get(p.id).betterThan, (v) => `Better than ${v}%`, { highlight: true }), row('Last 4 games', form, one, { under: (p) => { if (!p.games || form(p) === null) return null; const by = one(Math.abs(form(p) - p.ppg)); return by === '0.0' ? 'Same as his average' : `${form(p) > p.ppg ? '+' : '−'}${by} from his average`; } }), free('Points a game by season', trend)]),
      group('Consistency', [free('Every week, one dot each', dots), row('Top-12 weeks', share, (v) => `${Math.round(v * 100)}%`, { under: (p) => { const t = topWeeks(p, index); return t ? `${t.top} of ${t.games} games` : null; } }), free('Finish each week', (p) => (hasScore(p) ? WeekStrip(p) : quiet('No scores')))]),
      group('Value', [row(`Salary, ${index.season}`, (p) => p.contract?.currentSalary ?? null, money, { ...plain, under: (p) => { const r = pay.get(p.id).pay; return r ? `${p.pos}${r.rank} of ${r.of} by salary` : null; } }),
        free('Pay rank and scoring rank', (p) => { const { pay: a, scoring: b } = pay.get(p.id); return a && b ? [h('b', null, `Paid ${p.pos}${a.rank}, scoring ${p.pos}${b.rank}`), h('small', null, `of ${a.of} rostered`)] : h('b', null, DASH); }),
        row('What veterans who score like him are paid', (p) => pay.get(p.id).like?.salary ?? null, money, { ...plain, under: (p) => { const l = pay.get(p.id).like; return l ? `middle of ${l.players}, ${one(l.low)} to ${one(l.high)} a game` : 'Too few score close to him'; } }),
        row(PER_THOUSAND, (p) => pay.get(p.id).perThousand, one, { ...plain, under: (p) => (pay.get(p.id).usualPerThousand != null ? `Middle of ${POSITION_WORDS[p.pos]}: ${one(pay.get(p.id).usualPerThousand)}` : null) })]),
      group('Contract', [...[1, 2].map((i) => row(`Salary, ${index.season + i}`, (p) => (p.contract && i < p.contract.remainingYears ? p.contract.salarySchedule[i] ?? null : null), money, plain)), row('Signed through', (p) => p.contract?.endSeason ?? null, String, { ...plain, under: (p) => (p.contract ? contractText(p.contract) : null) }),
        free('To cut today', (p) => { const c = office.get(p.id)?.cut; return p.contract ? [h('b', null, c?.cost == null ? 'Not known' : c.cost ? moneyExact(c.cost) : 'Free'), c?.guaranteed && c.earned != null ? h('small', null, `${moneyExact(c.earned)} of ${moneyExact(c.guaranteed)} earned`) : null] : h('b', null, DASH); }), free('Extension and tag', later), free('How his team got him', got)]),
      group('What’s next', [...[0, 1].filter((i) => inWeek(i) <= 17).map((i) => free(`Week ${inWeek(i)}`, (p) => { const g = next.get(p.id).find((x) => x.game.week === inWeek(i)); return g ? [h('b', null, opponentText(g.game)), g.allows ? h('small', null, `Allows ${mostWords(g.allows.rank)} of ${g.allows.of} teams to ${POSITION_WORDS[p.pos]}`) : null] : quiet(games ? 'No game' : p.team ? 'NFL schedule not loaded' : 'No NFL team'); })),
        now ? row(`Projected, Week ${now.week}`, (p) => p.projected ?? null, one, { under: (p) => (p.projected != null ? 'MFL' : null) }) : null, free('Injury', (p) => (p.injury ? [h('b', null, p.injury.status), p.injury.detail ? h('small', null, p.injury.detail) : null] : quiet(p.injuryRead ? 'Not listed' : p.injuryRead === null ? 'Not available' : 'Not recorded'))),
        row('Age', (p) => bio.get(p.id)?.age ?? null, String, plain), free('Position and bye', (p) => quiet(`${positionText(p)}${p.bye ? `, bye Week ${p.bye}` : ''}`))])));
    host.replaceChildren(...[list.length > 1 ? h('div', { class: 'pp-lead' }, same ? lead('Most points a game', (p) => (p.games ? p.ppg : null), one) : lead('Highest at his position', (p) => pay.get(p.id).betterThan, (v) => `above ${v}%`), same ? lead('Most top-12 weeks', (p) => topWeeks(p, index)?.top ?? null, (v) => `(${v})`) : null, lead('Signed longest', (p) => p.contract?.endSeason ?? null, (v) => `through ${v}`))
        : Note(list.length ? 'Add one more player to compare.' : 'Add players here, or tick Cmp beside players in Browse. Any positions, up to four.'), picks.full ? Note(`Compare holds ${COMPARE_LIMIT} players. Remove one to add another.`) : add, table,
      list.length > 1 && !same ? Note('These players are at different positions, so only rows that compare each one with his own position are highlighted.') : null, list.length ? WeekLegend() : null, list.length && now ? Note(projectedNote(index)) : null, list.some((p) => p.fullSeason) ? Note(freeAgentScores(index)) : null].filter(Boolean));
    if (focus) (host.querySelector('#compare-add') ?? host.querySelector('button'))?.focus();
  }
  draw(); return [host];
}
