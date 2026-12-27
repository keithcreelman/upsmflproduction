// This week's game, the other team and the weeks still to come, for the roster's Matchups & Projections view and the week columns of its Overview.
// It shows what is on record and says where each figure comes from. It never scores a matchup or picks a starter: the ranks are a weak guide to one week.
import { h } from '../../lib/dom.js';
import { leagueNow } from '../../live/league_clock.js';
import { opponentText } from '../../data/player_stats.js';
import { openWeek, playoffsFrom, schedule, records, boxFacts, FOE_FACTS } from '../../data/matchups.js';
import { gamesFor, dataOf } from '../player/facts.js';
import { projectedTotal } from '../player/parts.js';
import { ordinal } from '../game_day/bits.js';
import { weeksText } from '../standings/as_of.js';
import { etClock } from '../../live/when.js';
import { plural } from '../../format/index.js';
import { sectionHref } from '../kit/kit.js';
import { none } from './parts.js';
import { at, small, table } from './desk.js';

const one = (v) => v.toFixed(1).replace('-', '−'), WORDS = { QB: 'quarterbacks', RB: 'running backs', WR: 'receivers', TE: 'tight ends', DL: 'defensive linemen', LB: 'linebackers', DB: 'defensive backs', PK: 'kickers', PN: 'punters' };
/** "5th most" or "3rd fewest": the place says its own direction, so 1 can't be read as the best or the worst. */
export const placeWords = ({ most, least, of }) => (most <= of / 2 ? (most === 1 ? 'the most' : `${ordinal(most)} most`) : least === 1 ? 'the fewest' : `${ordinal(least)} fewest`);
/** What a defense gives up to a position, as a place among all of them. rank 1 gives up the most. */
export const givesUp = (a) => placeWords({ most: a.rank, least: a.of - a.rank + 1, of: a.of });
/** Everything these columns read, once for a drawing of the table. onNews: called when a later answer arrives. */
export function weekFacts(d, onNews) {
  const { index } = d, week = openWeek(index), reads = gamesFor(index, week, onNews), games = dataOf(reads.games), allowed = dataOf(reads.allowed), now = leagueNow(), plans = new Map();
  let record, box; const live = d.snapshot?.liveWeek?.week === week ? new Map((d.snapshot.liveWeek.teams ?? []).flatMap((t) => [...(t.players ?? []), ...(t.bench ?? [])]).map((p) => [String(p.playerId), p])) : null; const facts = {
    index, week, reads, games, allowed, now, season: index.season, first: playoffsFrom(index.season),
    notes: (team) => (dataOf(reads.notes)?.week === week ? dataOf(reads.notes).teams[team] ?? null : null),
    of(r) { if (!r.player) return []; if (!plans.has(r.id)) plans.set(r.id, schedule(r.player, index, { games, allowed, box: reads.boxOf(r.player), now })); return plans.get(r.id); },
    /** This week's line for him, with what he has scored in it so far when that was read. */
    now_: (r) => facts.of(r).find((w) => w.state === 'now') ?? null,
    scored: (r) => { const w = facts.now_(r); return !w?.game || w.phase === 'ahead' ? null : live?.get(String(r.id))?.points ?? w.points ?? null; }, scoresAt: live ? d.snapshot.liveWeek.readAt ?? null : null,
    record: (team) => { record ??= [records(games, week ?? 18)]; return record[0]?.[team] ?? null; },
    foe: (team) => { box ??= [boxFacts(reads.book, index, week ?? 18)]; return box[0] ? { ...box[0], own: box[0].teams[team] ?? null } : null; },
  };
  return facts;
}
const resultText = (g) => `${g.us > g.them ? 'Won' : g.us < g.them ? 'Lost' : 'Tied'} ${g.us}–${g.them}`;
const whenText = (w) => (w.phase === 'over' ? `Final, ${resultText(w.game).toLowerCase()}` : w.phase === 'playing' ? `Under way${w.game.us !== null && w.game.them !== null ? `, ${w.game.us}–${w.game.them}` : ''}` : w.game.kickoff ? at(w.game.kickoff * 1000).replace(/:00/, '') : 'Kickoff time not here');
/** Who he plays this week. A finished game says so, and so does one that has begun. */
export function Opponent(f, r) {
  const w = f.now_(r); if (!r.player?.team) return none('No NFL team'); if (!f.games) return small('Not available'); if (!w) return none('The season is over'); if (w.bye || !w.game) return h('b', { class: 'mx-bye' }, 'Bye');
  return h('span', { class: `mx-game is-${w.phase ?? 'ahead'}` }, h('b', null, opponentText(w.game)), small(whenText(w)));
}
/** MFL lists 0 both for a player who hasn't scored and for one who didn't play, so a 0 is never written as a score. */
const gotWords = (f, r, got) => (got === 0 ? (f.now_(r).phase === 'playing' ? 'no points yet' : 'no points') : `scored ${one(got)}`);
/** MFL's estimate, and under it what he has really scored once his game has begun: two figures, each with its own word. */
const Projection = (f, r) => { const got = f.scored(r), p = r.player?.projected; return h('span', { class: 'mx-proj' }, p == null ? none('No projection') : h('b', null, one(p)), got === null ? null : small(gotWords(f, r, got))); };
/** One earlier score a week, newest last: a bye and a missed week each say so. */
function LastScores(r) {
  const got = r.player?.finishes?.slice(-4) ?? []; if (!got.length) return none('No games');
  const words = (x) => (x.bye ? 'bye' : x.points === null ? 'no score' : one(x.points));
  return h('span', { class: 'mx-last', role: 'img', 'aria-label': got.map((x) => `Week ${x.week}: ${words(x)}`).join(', ') }, got.map((x) => h('span', { class: x.points === null ? 'is-none' : null, 'aria-hidden': 'true' }, h('small', null, String(x.week)), x.bye ? 'Bye' : x.points === null ? '–' : one(x.points))));
}
/** One game in a run of weeks: over, this week's or still to come. Each says which in words for a screen reader and by its shape for everyone else. */
function Pill(w, scored = null) {
  const text = w.bye || !w.game ? 'Bye' : opponentText(w.game), a = w.allows, below = w.state === 'done' ? (w.points === null ? (w.bye ? '' : 'no score') : `${one(w.points)} pts`) : w.phase === 'over' || w.phase === 'playing' ? (scored === null ? (w.phase === 'over' ? 'final' : 'under way') : scored === 0 ? (w.phase === 'playing' ? 'no points yet' : 'no points') : `${one(scored)} pts${w.phase === 'playing' ? ' so far' : ''}`) : a ? givesUp(a) : w.game ? 'rank not here' : '';
  return h('span', { class: `mx-pill is-${w.state}` }, h('small', null, `Wk ${w.week}`, h('span', { class: 'sr-only' }, w.state === 'done' ? ', finished: ' : w.state === 'now' ? ', this week: ' : ', to come: ')), ' ', h('b', null, text), ' ', h('small', null, below));
}
const run = (f, r, test) => { const list = f.of(r).filter(test); return list.length ? h('span', { class: 'mx-run' }, list.map((w) => Pill(w, w.state === 'now' ? f.scored(r) : null))) : none('No games left'); };
const foeOf = (f, r) => f.now_(r)?.game?.opponent ?? null;
const factText = ([key, before, after], own) => { const v = own?.[key]; return v ? [`${before} `, h('b', null, one(v.value)), ` ${after} a game`, small(` ${placeWords(v)}`)] : null; };
const recordText = (x) => `${x.wins}–${x.losses}${x.ties ? `–${x.ties}` : ''}`, isDefender = (pos) => ['DL', 'LB', 'DB'].includes(pos);
/** How good the other team has been: its record, and the one team figure that bears most on his position. */
function Foe(f, r) {
  const team = foeOf(f, r); if (!team) return none('No game'); const rec = f.record(team), own = f.foe(team)?.own, fact = FOE_FACTS[r.pos]?.[0], main = fact ? factText(fact, own) : null, score = rec && (isDefender(r.pos) ? rec.scored : rec.allowed);
  if (!rec && !main) return small('Not available');
  return h('span', { class: 'mx-foe' }, h('span', null, rec ? [h('b', null, recordText(rec)), score ? `, ${isDefender(r.pos) ? 'scores' : 'allows'} ${one(score.value)}` : null] : 'Record not here'), main ? h('small', null, main) : score ? h('small', null, `${isDefender(r.pos) ? 'scores' : 'allows'} ${placeWords(score)} points`) : null);
}
/** The columns these views add to the contracts table. f: weekFacts(). openRow(id): draws a player's whole schedule under his row, or puts it away. */
export function matchColumns(f, { isOpen, openRow }) {
  const allows = (r) => f.now_(r)?.allows ?? null, wk = f.week ? `Week ${f.week}` : 'This week', num = (g) => (g && !g.bye && g.game ? opponentText(g.game).slice(3) : null);
  const later = f.week !== null && f.first !== null && f.week + 1 < f.first;   // before the last regular week there are games to look ahead to that aren't playoff games
  return {
    nx: { label: 'Opponent', sortValue: (r) => num(f.now_(r)), render: (r) => Opponent(f, r) },
    gm: { label: 'Game', sortValue: (r) => { const w = f.now_(r); return w?.game?.kickoff ?? (w?.game ? 1e12 : null); }, render: (r) => h('button', { type: 'button', class: 'fo-cell mx-open', 'data-fk': `mx-${r.id}`, 'aria-expanded': String(isOpen(r)), on: { click: () => openRow(r) } }, Opponent(f, r), h('span', { class: 'sr-only' }, ` ${r.name}: his schedule and this opponent`), h('span', { class: 'mx-caret', 'aria-hidden': 'true' }, isOpen(r) ? '▴' : '▾')) },
    pj: { label: 'Projection', num: true, sortValue: (r) => r.player?.projected ?? null, render: (r) => Projection(f, r) },
    ga: { label: 'Gives up', sub: 'a game to his position', num: true, sortValue: (r) => allows(r)?.perGame ?? null, render: (r) => (allows(r) ? one(allows(r).perGame) : none('Not known')) },
    mu: { label: 'Matchup rank', sortValue: (r) => allows(r)?.rank ?? null, render: (r) => { const a = allows(r); return a ? h('span', { title: `${ordinal(a.rank)} of ${a.of}. 1st gives up the most UPS points to ${WORDS[r.pos]}.` }, givesUp(a)) : f.now_(r)?.bye ? none('Bye') : none('Not known'); } },
    foe: { label: 'How good the opponent is', sortValue: (r) => { const x = f.record(foeOf(f, r)); return x?.games ? (x.wins + x.ties / 2) / x.games : null; }, render: (r) => Foe(f, r) },
    l4s: { label: 'Last four weeks', render: LastScores },
    ...(later ? { ah: { label: `Next three, after ${wk}`, render: (r) => run(f, r, (w) => w.week > f.week && w.week <= f.week + 3) } } : {}),
    po: { label: f.first ? `UPS playoffs, ${weeksText(f.first, 17)}` : 'UPS playoffs', render: (r) => (f.first ? run(f, r, (w) => w.playoffs) : none('Weeks not on record')) },
  };
}
export const weekGroup = (f) => (f.week ? `Week ${f.week}` : 'This week');

// ---------- under a player's row ----------
const Week = (w, scored = null) => h('li', { class: `mx-week is-${w.state}${w.playoffs ? ' is-playoffs' : ''}` }, h('small', null, `Week ${w.week}${w.playoffs ? ', UPS playoffs' : ''}`), h('b', null, w.bye || !w.game ? (w.bye ? 'Bye' : 'No game on record') : opponentText(w.game)),
  w.state === 'done' ? [w.game?.final ? h('span', null, resultText(w.game)) : null, h('span', { class: 'mx-pts' }, w.points === null ? (w.bye ? '' : 'No score') : [h('b', null, one(w.points)), ' points', w.place ? small(` ${ordinal(w.place)} of ${w.of}`) : null])]
    : w.game ? [h('span', null, w.state === 'now' ? whenText(w) : w.game.kickoff ? at(w.game.kickoff * 1000).replace(/:00/, '') : 'Kickoff time not here'), scored === null ? null : scored === 0 ? h('span', { class: 'mx-pts' }, w.phase === 'over' ? 'No UPS points' : 'No UPS points yet') : h('span', { class: 'mx-pts' }, h('b', null, one(scored)), w.phase === 'over' ? ' UPS points, not official yet' : ' UPS points so far'), h('span', null, w.allows ? [h('b', null, one(w.allows.perGame)), ` a game, ${givesUp(w.allows)}`] : 'Matchup rank not here')] : null);
const Weeks = (title, note, list, cls) => (list.length ? h('section', { class: `mx-part ${cls}` }, h('h4', null, title, ' ', small(note)), h('ol', { class: 'mx-weeks' }, list.map((w) => Week(w)))) : null);
/** A player's whole season under his row: this week and the other team first, then what is to come, then what is over. */
export function MatchupDetail(f, r) {
  const all = f.of(r), now = f.now_(r), team = foeOf(f, r), rec = team ? f.record(team) : null, box = team ? f.foe(team) : null, own = box?.own, notes = r.player?.team ? f.notes(r.player.team) : null;
  const fact = (k, v) => (v ? h('div', null, h('dt', null, k), h('dd', null, v)) : null), pts = (v, words) => (v ? [h('b', null, one(v.value)), ` a game, ${words} ${placeWords(v)}`] : null), done = all.filter((w) => w.state === 'done');
  const card = team ? h('section', { class: 'mx-part is-foe' }, h('h4', null, `${team} so far `, small(rec ? `${plural(rec.games, 'finished game')} before Week ${f.week}` : '')), h('dl', { class: 'mx-facts' }, fact('Record', rec ? h('b', null, recordText(rec)) : null), fact('Points scored', rec ? pts(rec.scored, '') : null), fact('Points allowed', rec ? pts(rec.allowed, '') : null),
    (FOE_FACTS[r.pos] ?? []).map((x) => { const v = own?.[x[0]]; return v ? fact(`${x[1]}, ${x[2]}`, [h('b', null, one(v.value)), ` a game, ${placeWords(v)}`]) : null; }),
    fact('UPS points to his position', now?.allows ? [h('b', null, one(now.allows.perGame)), ` a game, ${givesUp(now.allows)}`] : null), fact(now?.phase === 'ahead' ? 'Betting line' : 'Betting line before the game', notes?.spread == null ? null : notes.spread === 0 ? 'Even' : `${r.player.team} ${notes.spread < 0 ? `favored by ${-notes.spread}` : `the underdog by ${notes.spread}`}${notes.total == null ? '' : `, ${notes.total} points expected in all`}`), fact('Weather', notes?.sky ?? null)),
    small(box ? `Yards, sacks and plays are added up from NFL box scores through Week ${box.through}${box.readAt ? `, read ${etClock(box.readAt, f.now)}` : ''}.` : 'Yards, sacks and plays aren’t available in this copy.')) : null;
  return h('div', { class: 'mx-detail' }, h('div', { class: 'mx-top' }, now ? h('section', { class: 'mx-part is-this' }, h('h4', null, `Week ${f.week}`), h('ol', { class: 'mx-weeks' }, Week(now, f.scored(r))), h('p', null, now.phase === 'over' ? 'Before the game MFL projected ' : 'MFL projects ', r.player.projected == null ? h('b', null, 'nothing for him') : [h('b', null, one(r.player.projected)), ' UPS points'], '. ', r.player.ppg == null ? '' : `He averages ${one(r.player.ppg)}, and ${r.player.lastFour == null ? 'has no recent score' : `${one(r.player.lastFour)} over his last four games`}.`)) : null, card),
    Weeks('Still to come', 'with what each team gives up to his position', all.filter((w) => w.state === 'later'), 'is-later'), Weeks('Finished', 'his UPS points and the NFL result', done.slice().reverse(), 'is-done'));
}

// ---------- above and below the table ----------
/** Where the projections and the ranks come from, how fresh each is, and how many players have none. rows: the players in the table. */
export function MatchupSource(f, rows, { brief = false } = {}) {
  const { index, week, allowed } = f, p = index.projections, missing = projectedTotal(rows.map((r) => r.player).filter(Boolean)).without, reads = f.reads.allowed, games = f.reads.games;
  if (brief) return h('p', { class: 'mx-line' }, h('b', null, 'Projection'), p ? ` MFL’s estimate for Week ${p.week}, read ${etClock(p.readAt, f.now)}, not a score${missing ? `. ${plural(missing, 'player')} ${missing === 1 ? 'has' : 'have'} none` : ''}. ` : ' MFL’s projections aren’t available here. ', h('b', null, 'Matchup rank'), ' how much the opponent gives up to his position. A weak guide to one week.');
  return h('div', { class: 'mx-source' }, h('p', null, h('b', null, 'Projection'), ' ', p ? `MFL’s estimate of UPS points for Week ${p.week}, read ${etClock(p.readAt, f.now)}. It isn’t a score. ${missing ? `${plural(missing, 'player')} here ${missing === 1 ? 'has' : 'have'} none: a dash, never a zero.` : 'Everyone here has one.'}` : `MFL’s projections${week ? ` for Week ${week}` : ''} aren’t available here, so every one is a dash.`),
    h('p', null, h('b', null, 'Matchup rank'), ' ', allowed ? `What each team has given up a game to the position, in UPS points${allowed.prior ? `, from the ${allowed.season} season` : allowed.to ? `, ${weeksText(allowed.from, allowed.to)}${week && allowed.to >= week ? ', this week’s finished games included' : ''}` : ''}${reads.saved ? ', saved with this version' : reads.state === 'stale' ? ', from an earlier read' : ''}. “The most” is the most generous. It says what happened, and it is a weak guide to one week.` : 'What each team gives up isn’t available here.'),
    games?.saved ? h('p', null, h('b', null, 'Schedule'), ' The saved copy has no kickoff times.') : null,
    h('p', null, h('a', { class: 'ulink', href: sectionHref('game-day', 'Lineup') }, 'Set your lineup in Game Day')));
}
// What the ranks were worth when they were checked: [position, player games, the ten most generous, the ten stingiest, link]. Worked out December 27, 2026, from
// the 2026 season alone: each week's ranks used only the weeks before it, and each score is set against the player's own average before it.
export const RANK_CHECK = Object.freeze({ on: 'December 27, 2026', season: 2026, from: 7, to: 16, rows: Object.freeze([['QB', 247, 0.4, -3.1, 0.11], ['RB', 422, 1.9, -0.6, 0.12], ['WR', 700, -0.3, -0.8, 0.04], ['TE', 343, -0.3, -1.6, 0.08], ['DL', 550, -0.5, -0.7, 0.00], ['LB', 475, -0.1, -0.5, 0.04], ['DB', 1096, -0.1, -0.6, 0.04], ['PK', 252, 0.0, -1.0, 0.08], ['PN', 261, -0.1, -1.0, 0.07]]) });
const signedOne = (v) => (v > 0 ? `+${one(v)}` : v < 0 ? `−${one(-v)}` : one(0));
/** How the ranks did when they were tested, in the page that uses them. The full method is written up beside the review. */
export const HowRanksDid = () => h('details', { class: 'fo-how mx-check', 'data-more': 'mx-check' }, h('summary', { 'data-fk': 'mx-check' }, 'How far to trust a matchup rank'), h('p', null, h('b', null, 'Not very far. '), `Checked ${RANK_CHECK.on}, on Weeks ${RANK_CHECK.from} to ${RANK_CHECK.to} of ${RANK_CHECK.season}. For each week, teams were ranked from the weeks before it only. Each player’s score was then set against his own average before that week.`),
  table('What a matchup rank was worth, by position', [['Position', 'l'], 'Player games', 'Against the 10 most generous', 'Against the 10 stingiest', 'Link between rank and score'], RANK_CHECK.rows.map(([pos, n, easy, hard, r]) => [pos, String(n), signedOne(easy), signedOne(hard), r.toFixed(2)]), { cls: 'mx-check-t' }),
  h('p', null, 'The two middle columns are UPS points above or below a player’s own average. The link runs from 0, none, to 1, a perfect guide. Only running backs had a gap clearly bigger than luck, about 2 points, and a running back’s score usually swings by more than 8. Quarterbacks had the widest gap, but it could be chance.'), h('p', { class: 'muted' }, `One season, ${RANK_CHECK.season}, only. Players with fewer than four earlier games, or a low average, were left out.`));
