// This week's game, the other team and the weeks still to come, for the roster's Matchups & Projections view and the week columns of its Overview.
// It shows what is on record and says where each figure comes from. It never scores a matchup or picks a starter: the ranks are a weak guide to one week.
import { h } from '../../lib/dom.js';
import { leagueNow } from '../../live/league_clock.js';
import { opponentText } from '../../data/player_stats.js';
import { openWeek, playoffsFrom, schedule, nextGame, playedIn, formBefore, adjustedBefore, records, boxFacts, FOE_FACTS } from '../../data/matchups.js';
import { indexForWeeks } from '../../data/player_index.js';
import { pregameOf } from '../../data/pregame.js';
import { formBeforeWeek } from '../../data/periods.js';
import { gamesFor, dataOf } from '../player/facts.js';
import { ordinal } from '../game_day/bits.js';
import { weeksText } from '../standings/as_of.js';
import { overWord } from '../league/result_label.js';
import { etClock } from '../../live/when.js';
import { plural } from '../../format/index.js';
import { sectionHref } from '../kit/kit.js';
import { none } from './parts.js';
import { at, small, table } from './desk.js';
import { changeText, halfUpText } from '../../data/half_up.js';

const one = (v) => halfUpText(v).replace('-', '−'), WORDS = { QB: 'quarterbacks', RB: 'running backs', WR: 'receivers', TE: 'tight ends', DL: 'defensive linemen', LB: 'linebackers', DB: 'defensive backs', PK: 'kickers', PN: 'punters' };
/** "5th most" or "3rd fewest": the place says its own direction, so 1 can't be read as the best or the worst. */
export const placeWords = ({ most, least, of }) => (most <= of / 2 ? (most === 1 ? 'the most' : `${ordinal(most)} most`) : least === 1 ? 'the fewest' : `${ordinal(least)} fewest`);
/** What a defense gives up to a position, as a place among all of them. rank 1 gives up the most. */
export const givesUp = (a) => placeWords({ most: a.rank, least: a.of - a.rank + 1, of: a.of });
/**
 * Everything these columns read, once for a drawing of the table. week: the one being looked at; the one being played when none is chosen.
 * A week that has begun is always shown with what was known before it: the ranks, the other team's record and the player's own form stop at the week before.
 * onNews: called when a later answer arrives.
 */
export function weekFacts(d, onNews, chosen = null) {
  const { index } = d, open = openWeek(index), week = chosen ?? open, reads = gamesFor(index, week, onNews), games = dataOf(reads.games), allowed = dataOf(reads.allowed), now = leagueNow(), plans = new Map(), boxes = new Map(), past = week !== null && (open === null || week < open);
  // the week being played has games that are over, so its ranks come from the weeks before it when those are here
  const known = week !== null && (past || week === open) ? reads.before(week) : null, early = open === null ? null : week === open ? known : reads.before(open), ranks = known ?? (past ? null : allowed);
  let record, box, before, level; const live = open !== null && d.snapshot?.liveWeek?.week === open ? new Map((d.snapshot.liveWeek.teams ?? []).flatMap((t) => [...(t.players ?? []), ...(t.bench ?? [])]).map((p) => [String(p.playerId), p])) : null;
  const kept_ = new Map(), keptFor = (w) => { if (!kept_.has(w)) kept_.set(w, pregameOf(d.snapshot, w)); return kept_.get(w); };   // projections kept with proof they were read before kickoff
  const linesOf = (r) => { if (!boxes.has(r.id)) boxes.set(r.id, reads.boxOf(r.player)); return boxes.get(r.id); };
  const facts = {
    index, week, open, past, reads, games, allowed: ranks, latest: allowed, now, season: index.season, first: playoffsFrom(index.season),
    notes: (team) => (dataOf(reads.notes)?.week === week ? dataOf(reads.notes).teams[team] ?? null : null),
    of(r) { if (!r.player) return []; if (!plans.has(r.id)) plans.set(r.id, schedule(r.player, index, { games, allowed, before: early, box: linesOf(r), now })); return plans.get(r.id); },
    /** His line for the week being looked at. */
    now_(r) { const w = facts.of(r).find((x) => x.week === week); return !w ? null : w.state === 'done' ? { ...w, allows: w.game ? ranks?.teams[w.game.opponent]?.[r.player.pos] ?? null : null } : w; },
    /** His next game still to play, this week's or a later one. */
    next: (r) => nextGame(facts.of(r)),
    /** MFL's projection for him in one week: a number, or null for none. */
    projected: (r, w = week) => { if (!r.player || w === null) return null; const held = keptFor(w)?.get(r.id); if (held !== undefined) return held; if (w === open && index.projections) return r.player.projected ?? null; const got = dataOf(reads.projections(w)); return got?.week === w ? got.players[r.id] ?? null : null; },
    /**
     * What is known about when that projection was read: 'ahead', his game hasn't begun; 'pregame', it was read before his kickoff; 'late', it was read after it; 'unknown', one of the two times isn't here;
     * 'archived', the week is over and MFL doesn't say when the figure last changed. Only the first two are what was expected before the game.
     */
    readWhen(r, w = week) {
      const line = facts.of(r).find((x) => x.week === w), kept = keptFor(w); if (kept?.has(r.id)) return 'pregame'; if (open === null || w < open) return 'archived'; if (!line?.game || line.phase === 'ahead' || line.state === 'later') return 'ahead';
      const at_ = w === open && index.projections ? index.projections.readAt : reads.projections(w)?.readAt ?? null; return !at_ || !line.game.kickoff ? 'unknown' : at_ < line.game.kickoff * 1000 ? 'pregame' : 'late';
    },
    projectionsAt: (w) => (w === open && index.projections ? index.projections.readAt : reads.projections(w)?.readAt ?? null), projectionsHere: (w) => Boolean((w === open && index.projections) || dataOf(reads.projections(w))),
    /** What he has scored in the week being played: { points, phase, played, finish }. finish: MFL's projection run down with the clock, only while his game is being played. */
    result(r, w = week) {
      const line = facts.of(r).find((x) => x.week === w); if (!line?.game) return { bye: Boolean(line?.bye), teamUnknown: Boolean(line?.teamUnknown), points: line?.points ?? null, phase: null, played: null, finish: null };
      if (line.state === 'done') return { points: line.points, phase: 'over', played: line.points ? null : playedIn(linesOf(r), w), finish: null };
      if (line.state === 'later' || line.phase === 'ahead') return { points: null, phase: 'ahead', played: null, finish: null };
      const got = live?.get(String(r.id)); return { points: got?.points ?? line.points ?? null, phase: line.phase, played: null, finish: line.phase === 'playing' && got?.state === 'playing' ? got.finish ?? null : null };
    },
    over: (w) => overWord(d.snapshot, w).toLowerCase(), scored: (r) => facts.result(r).points, scoresAt: live ? d.snapshot.liveWeek.readAt ?? null : null,
    /** His own form: all season for this week and later ones, and only the weeks before it for an older one. */
    /** The other team's place allowing for who it has faced, from finished weeks before the one being looked at. */
    adjusted: (r) => (r.player ? facts.adjustedFor(facts.now_(r)?.game?.opponent, r.player.pos) : null),
    /** One week for one player, with what his opponent had given up when the week being looked at began: { game, bye, allows, adjusted }, or null. For weeks shown side by side (kit/weeks_ahead.js). */
    inRun: (r, w) => { const x = r.player ? inRun(facts, r, w) : null; return x && { ...x, adjusted: x.game ? facts.adjustedFor(x.game.opponent, r.player.pos) : null }; },
    adjustedFor: (team, pos) => { if (!team || week === null) return null; level ??= [reads.book ? adjustedBefore(reads.book, index, Math.min(week, reads.book.seasons?.[reads.book.season]?.through + 1 || week)) : null]; return level[0]?.teams[team]?.[pos] ?? null; },
    form(r) { const p = r.player; if (!p) return null; if (!past) return { ppg: p.ppg, rank: p.pointsRank, lastFour: p.recentPPG ?? null }; if (week < 2) return null; before ??= indexForWeeks(index, 1, week - 1); return { ...formBefore(p, before, week), lastFour: formBeforeWeek(index, week).of(r.id)?.last?.ppg ?? null }; },
    record: (team) => { record ??= [records(games, week ?? 18)]; return record[0]?.[team] ?? null; },
    foe: (team) => { box ??= [boxFacts(reads.book, index, week ?? 18)]; return box[0] ? { ...box[0], own: box[0].teams[team] ?? null } : null; },
  };
  return facts;
}
const resultText = (g) => `${g.us > g.them ? 'Won' : g.us < g.them ? 'Lost' : 'Tied'} ${g.us}–${g.them}`;
const whenText = (w) => (w.phase === 'over' ? `Final, ${resultText(w.game).toLowerCase()}` : w.phase === 'playing' ? `Under way${w.game.us !== null && w.game.them !== null ? `, ${w.game.us}–${w.game.them}` : ''}` : w.game.kickoff ? at(w.game.kickoff * 1000).replace(/:00/, '') : 'Kickoff time not here');
/** The first word of when, then the rest, which the short list on a phone leaves out. */
const When = (text, more = null) => { const [first, ...rest] = text.split(','); return small(first, h('span', { class: 'mx-when' }, rest.map((x) => `,${x}`).join(''), more)); };
const dayOf = (w) => (w.game.kickoff ? at(w.game.kickoff * 1000).replace(/:00/, '') : 'time not here');
/** Who he plays in one week. A finished game says so, and so does one that has begun. */
export function Opponent(f, r) {
  const w = f.now_(r); if (!r.player?.team) return none('No NFL team'); if (!f.games) return small('Not available'); if (!w) return none('The season is over'); if (w.teamUnknown) return h('span', { title: 'Which NFL team he was on that week isn’t on file' }, small('Team not known')); if (w.bye || !w.game) return h('b', { class: 'mx-bye' }, 'Bye');
  return h('span', { class: `mx-game is-${w.phase ?? 'ahead'}` }, h('b', null, opponentText(w.game)), When(whenText(w)));
}
/** His next game still to play, with its week and day: the one a decision is about. */
function NextGame(f, r) {
  if (!r.player?.team) return none('No NFL team'); if (!f.games) return small('Not available'); const w = f.next(r); if (!w) return none('No games left');
  return h('span', { class: 'mx-game is-next' }, h('b', null, opponentText(w.game)), small(`Wk ${w.week}, `, When(dayOf(w), w.byes.length ? `, bye Wk ${w.byes.join(' and ')}` : null)));
}
/** MFL lists 0 both for a player who scored nothing and for one who didn't play, so a 0 always says which it was, or that nobody here knows. */
const listedOut = (r) => (/^(Out|IR|Suspended)/.test(r.player?.injury?.status ?? '') ? r.player.injury.status : null), zeroWords = (r, got) => (got.played === true ? 'played' : got.played === false ? 'no NFL stats' : listedOut(r) ? `listed ${listedOut(r)}` : got.phase === 'playing' ? 'so far' : 'unknown if played');
/** What he really scored: a figure, a zero that says what kind it is, or why there is none. */
function Result(f, r, w) {
  const got = f.result(r, w); if (got.bye) return small('Bye'); if (got.teamUnknown && !got.points) return none('Team not known'); if (got.phase === null) return none('No game'); if (got.phase === 'ahead') return small('Not played yet');
  if (got.points === null) return h('span', { class: 'mx-proj' }, none('Score not here'), small('no score here'));
  return h('span', { class: 'mx-proj' }, h('b', null, one(got.points)), got.points === 0 ? small(zeroWords(r, got)) : got.phase === 'playing' ? small('so far') : null);
}
const Projection = (f, r, w) => { const p = f.projected(r, w); return p == null ? none('No projection') : one(p); };
/** Which fifth of the league a team is in: 5 gives up the most, 1 the least. */
const fifth = (a) => Math.max(1, Math.ceil(((a.of - a.rank + 1) / a.of) * 5)), givesTitle = (a, pos) => `Gives up ${one(a.perGame)} UPS points a game to ${WORDS[pos]}: ${ordinal(a.rank)} most of ${a.of}.`;
/** What the place means, one name for each fifth. It says what has happened, not what will. */
const GIVES = ['Allows little', 'Below average', 'Average', 'Above average', 'Allows a lot'];
export const givesWords = (a) => GIVES[fifth(a) - 1];
/** The place itself, on a color for its fifth of the league. The middle fifth has none. The words say the same thing, so the color is never the only sign. */
export const Chip = (a, title = null) => h('span', { class: `mx-chip is-f${fifth(a)}`, title }, givesUp(a));
const Rank = (a, pos) => h('span', { class: 'mx-rank' }, Chip(a, `${givesWords(a)}. ${givesTitle(a, pos)}`), h('small', { class: 'mx-avg' }, `${one(a.perGame)} a game`));
const signedBy = (v) => changeText(v);
/** Second to the plain rank: the same place, allowing for who that team has faced. */
const Adjusted = (a, pos) => h('span', { class: 'mx-rank is-second' }, Chip(a, `Against ${plural(a.games, 'opponent')}, it gave up ${signedBy(a.by)} UPS points a game to ${WORDS[pos]} compared with what those teams scored in their other games: ${ordinal(a.rank)} most of ${a.of}.`), h('small', { class: 'mx-avg' }, signedBy(a.by)));
/** The colors and what they mean, for the line above a table that shows them. */
export const ChipKey = () => h('span', { class: 'mx-key' }, [[5, 'allows a lot'], [4, 'above average'], [2, 'below average'], [1, 'allows little']].map(([k, t]) => h('span', { class: `mx-chip is-f${k}` }, t)), small('no color: average'));
/** One earlier score a week, newest last: a bye and a missed week each say so. */
function LastScores(f, r) {
  const got = (f.past ? r.player?.finishes?.filter((x) => x.week < f.week) : r.player?.finishes)?.slice(-4).map((x) => ({ ...x, bye: f.of(r).find((w) => w.week === x.week)?.bye ?? x.bye })) ?? []; if (!got.length) return none('No games');
  const words = (x) => (x.bye ? 'bye' : x.points === null ? 'no score' : one(x.points));
  return h('span', { class: 'mx-last', role: 'img', 'aria-label': got.map((x) => `Week ${x.week}: ${words(x)}`).join(', ') }, got.map((x) => h('span', { class: x.points === null ? 'is-none' : null, 'aria-hidden': 'true' }, h('small', null, String(x.week)), x.bye ? 'Bye' : x.points === null ? '–' : one(x.points))));
}
/** One game in a run of weeks: over, this week's or still to come. Each says which in words for a screen reader and by its shape for everyone else. */
function Pill(w, scored = null) {
  const text = w.game ? opponentText(w.game) : w.bye ? 'Bye' : 'Not known', a = w.allows, below = w.state === 'done' ? (w.points === null ? (w.bye ? '' : 'no score') : `${one(w.points)} pts`) : w.phase === 'over' || w.phase === 'playing' ? (scored === null ? (w.phase === 'over' ? 'game over' : 'under way') : scored === 0 ? (w.phase === 'playing' ? 'no points yet' : 'no points') : `${one(scored)} pts${w.phase === 'playing' ? ' so far' : ''}`) : a ? givesUp(a) : w.game ? 'rank not here' : '';
  return h('span', { class: `mx-pill is-${w.state}` }, h('small', null, `Wk ${w.week}`, h('span', { class: 'sr-only' }, w.state === 'done' ? ', finished: ' : w.state === 'now' ? ', this week: ' : ', to come: ')), ' ', h('b', null, text), ' ', h('small', null, below));
}
const run = (f, r, test) => { const list = f.of(r).filter(test); return list.length ? h('span', { class: 'mx-run' }, list.map((w) => Pill(w, w.state === 'now' ? f.result(r, w.week).points : null))) : none('No games left'); };
const foeOf = (f, r) => f.now_(r)?.game?.opponent ?? null;
const factText = ([key, before, after], own) => { const v = own?.[key]; return v ? [`${before} `, h('b', null, one(v.value)), ` ${after} a game, `, small(placeWords(v))] : null; };
const recordText = (x) => `${x.wins}–${x.losses}${x.ties ? `–${x.ties}` : ''}`, isDefender = (pos) => ['DL', 'LB', 'DB'].includes(pos);
/** How good the other team has been: its record, and the one team figure that bears most on his position. */
export function FoeText(f, r) {
  const team = foeOf(f, r); if (!team) return none(f.now_(r)?.teamUnknown ? 'Not known' : 'No game'); const rec = f.record(team), own = f.foe(team)?.own, fact = FOE_FACTS[r.pos]?.[0], main = fact ? factText(fact, own) : null, score = rec && (isDefender(r.pos) ? rec.scored : rec.allowed);
  if (!rec && !main) return small('Not available');
  return h('span', { class: 'mx-foe' }, h('span', null, rec ? [h('b', null, recordText(rec)), score ? `, ${isDefender(r.pos) ? 'scores' : 'allows'} ${one(score.value)}` : null] : 'Record not here'), main ? h('small', null, main) : score ? h('small', null, `${isDefender(r.pos) ? 'scores' : 'allows'} ${placeWords(score)} points`) : null);
}
/** The columns the Overview has for the week: the next game first, and what he did in the week being played apart from it. */
export function nextColumns(f, rows = []) {
  const begun = f.open !== null && rows.some((r) => ['over', 'playing'].includes(f.result(r, f.open).phase)), line = (r) => f.next(r), num = (w) => (w ? opponentText(w.game).slice(3) : null);
  return {
    nx: { label: 'Next opponent', sortValue: (r) => num(line(r)), render: (r) => NextGame(f, r) },
    mu: { label: 'Matchup', menuLabel: 'Matchup rank', sub: 'points allowed', sortValue: (r) => line(r)?.allows?.rank ?? null, render: (r) => { const a = line(r)?.allows; return a ? Rank(a, r.pos) : none('Not known'); } },
    pj: { label: 'Projection', phoneLabel: 'Proj.', num: true, sortValue: (r) => { const w = line(r); return w ? f.projected(r, w.week) : null; }, render: (r) => { const w = line(r); return w ? Projection(f, r, w.week) : none('No games left'); } },
    // only once one of these players' games has begun: before that it would be a column of nothing
    ...(begun ? { tw: { label: f.open ? `Week ${f.open} points` : 'Last week', phoneLabel: f.open ? `Wk ${f.open}` : 'Last week', num: true, sortValue: (r) => f.result(r, f.open).points, render: (r) => (f.open ? Result(f, r, f.open) : none('The season is over')) } } : {}),
  };
}
/** The columns Matchups & Projections adds, all for the week being looked at. openRow(row): draws a player's whole schedule under his row, or puts it away. rows: the players shown. */
export function matchColumns(f, { isOpen, openRow, rows = [] }) {
  const allows = (r) => f.now_(r)?.allows ?? null, wk = f.week ? `Week ${f.week}` : 'This week', begun = f.past || rows.some((r) => ['over', 'playing'].includes(f.result(r).phase)), playing = !f.past && rows.some((r) => f.result(r).phase === 'playing'), so = f.past ? `before ${wk}` : null;
  const season = f.past ? so : `Wk 1–${f.index.regularThrough}`, latest = f.past ? so : `to Wk ${f.index.through}`, late = (r) => (begun && !f.past && f.projected(r) != null && ['late', 'unknown'].includes(f.readWhen(r)) ? small(f.readWhen(r) === 'late' ? 'read after kickoff' : 'timing unknown') : null);
  const later = f.week !== null && f.first !== null && f.week + 1 < f.first, form = (k) => (r) => f.form(r)?.[k] ?? null, num = (v) => (v == null ? none('None') : halfUpText(v));   // before the last regular week there are games to look ahead to that aren't playoff games
  return {
    gm: { label: 'Game', sortValue: (r) => { const w = f.now_(r); return w?.game?.kickoff ?? (w?.game ? 1e12 : null); }, render: (r) => h('button', { type: 'button', class: 'fo-cell mx-open', 'data-fk': `mx-${r.id}`, 'aria-expanded': String(isOpen(r)), on: { click: () => openRow(r) } }, Opponent(f, r), h('span', { class: 'sr-only' }, ` ${r.name}: his schedule and this opponent`), h('span', { class: 'mx-caret', 'aria-hidden': 'true' }, isOpen(r) ? '▴' : '▾')) },
    ...(begun ? { act: { label: 'Actual', sub: 'UPS points', num: true, sortValue: (r) => f.result(r).points, render: (r) => Result(f, r, f.week) } } : {}),
    pj: { label: f.past ? 'Archived projection' : 'Projection', phoneLabel: f.past ? 'Archived proj.' : 'Proj.', sub: f.past ? 'MFL, timing unknown' : 'MFL', num: true, sortValue: (r) => f.projected(r), render: (r) => (f.now_(r)?.bye ? small('Bye') : late(r) ? h('span', { class: 'mx-proj' }, h('span', null, Projection(f, r, f.week)), late(r)) : f.past && f.readWhen(r) === 'pregame' ? h('span', { class: 'mx-proj' }, h('span', null, Projection(f, r, f.week)), small('read before kickoff')) : Projection(f, r, f.week)) },
    ...(playing ? { lv: { label: 'Live projection', phoneLabel: 'Live proj.', sub: 'so far + time left', num: true, sortValue: (r) => f.result(r).finish, render: (r) => { const g = f.result(r); return g.finish == null || (g.finish === 0 && listedOut(r)) ? none(g.finish === 0 ? `Listed ${listedOut(r)}` : g.phase === 'over' ? 'His game is over' : 'Not playing now') : h('i', null, one(g.finish)); } } } : {}),
    mu: { label: 'Matchup', menuLabel: 'Matchup rank', sub: so || 'points allowed', sortValue: (r) => allows(r)?.rank ?? null, render: (r) => { const a = allows(r); return a ? Rank(a, r.pos) : f.now_(r)?.bye ? none('Bye') : none(f.past ? 'No earlier games to rank from' : 'Not known'); } },
    adj: { label: 'Adjusted', menuLabel: 'Matchup rank, adjusted for who they played', sub: so || 'for who they played', sortValue: (r) => f.adjusted(r)?.rank ?? null, render: (r) => { const a = f.adjusted(r); return a ? Adjusted(a, r.pos) : f.now_(r)?.bye ? none('Bye') : none(f.past ? 'No earlier games to compare' : 'Not known'); } },
    ga: { label: 'Gives up', sub: 'a game to his position', num: true, sortValue: (r) => allows(r)?.perGame ?? null, render: (r) => (allows(r) ? one(allows(r).perGame) : none('Not known')) },
    foe: { label: 'Opponent so far', menuLabel: 'How good the opponent has been', sub: so, sortValue: (r) => { const x = f.record(foeOf(f, r)); return x?.games ? (x.wins + x.ties / 2) / x.games : null; }, render: (r) => FoeText(f, r) },
    ppg: { label: 'PPG', sub: season, num: true, sortValue: form('ppg'), render: (r) => num(form('ppg')(r)) }, l4: { label: 'Last 4', sub: latest, num: true, sortValue: form('lastFour'), render: (r) => num(form('lastFour')(r)) },
    pr: { label: 'Points rank', sub: season, num: true, sortValue: (r) => form('rank')(r)?.rank ?? null, render: (r) => { const p = form('rank')(r); return p ? r.pos + p.rank : none('Not ranked'); } },
    l4s: { label: f.past ? 'The four weeks before' : 'Last four weeks', render: (r) => LastScores(f, r) },
    ...(later ? { ah: { label: `Next three, after ${wk}`, render: (r) => run(f, r, (w) => w.week > f.week && w.week <= f.week + 3) } } : {}),
    po: { label: f.first ? `UPS playoffs, ${weeksText(f.first, 17)}` : 'UPS playoffs', render: (r) => (f.first ? run(f, r, (w) => w.playoffs) : none('Weeks not on record')) },
  };
}
// ---------- several weeks side by side ----------
/** The weeks shown together: up to six from the one being looked at, and never past the last UPS week. */
export const runWeeks = (f) => (f.week === null ? [] : Array.from({ length: 6 }, (_, i) => f.week + i).filter((w) => w <= 17));
/** One week for one player. Each has what the opponent had given up when the first of these weeks began, so the whole row is measured the same way. */
const inRun = (f, r, w) => { const line = f.of(r).find((x) => x.week === w); return !line ? null : { ...line, allows: line.game ? (f.past ? f.allowed?.teams[line.game.opponent]?.[r.pos] : line.allows ?? f.allowed?.teams[line.game.opponent]?.[r.pos]) ?? null : null }; };
/** A plain average of what the opponents shown give up a game to his position, and how many games it covers. No weighting, and not a rating. */
export function runAverage(f, r) { const got = runWeeks(f).map((w) => inRun(f, r, w)?.allows).filter(Boolean); return got.length ? { value: got.reduce((a, x) => a + x.perGame, 0) / got.length, games: got.length } : null; }
function RunCell(f, r, w) {
  if (!r.player?.team) return none('No NFL team'); if (!f.games) return small('Not available'); const x = inRun(f, r, w); if (!x) return none('No game on record'); if (!x.game) return h('b', { class: 'mx-bye', title: x.bye ? null : 'He changed NFL teams around this week, so his opponent isn’t known.' }, x.bye ? 'Bye' : 'Changed teams'); const a = x.allows;
  return h('span', { class: 'mx-wk' }, h('b', null, opponentText(x.game)), a ? Chip(a, `${givesWords(a)}. ${givesTitle(a, r.pos)}`) : small('rank not here'));
}
/** The columns of Upcoming Schedule. UPS playoff weeks stand under a heading of their own. */
export function runColumns(f) {
  const cols = Object.fromEntries(runWeeks(f).map((w, i) => { const cup = f.first !== null && w >= f.first; return [`w${i}`, { label: `Week ${w}`, phoneLabel: `Wk ${w}${cup ? ', playoffs' : ''}`, menuLabel: `Week ${w}`, group: cup ? { key: 'cup', label: 'UPS playoffs' } : { key: 'run', label: 'Regular season' }, sortValue: (r) => inRun(f, r, w)?.allows?.rank ?? null, render: (r) => RunCell(f, r, w) }]; }));
  return { ...cols, savg: { label: 'Average given up', phoneLabel: 'Avg.', menuLabel: 'Average given up by these opponents', sub: 'a game, to his position', num: true, sortValue: (r) => runAverage(f, r)?.value ?? null, render: (r) => { const a = runAverage(f, r); return a ? h('span', { class: 'mx-proj' }, h('b', null, one(a.value)), small(plural(a.games, 'game'))) : none('No games to average'); } } };
}
/** What the cells mean, how fresh the ranks are, and when there is little season left. */
export function RunSource(f) {
  const weeks = runWeeks(f), ranks = f.allowed, span = ranks ? (ranks.prior ? `the ${ranks.season} season` : ranks.to ? weeksText(ranks.from, ranks.to) : 'this season') : null;
  return h('div', { class: 'mx-line' }, h('p', null, f.past ? [h('b', null, `As it stood before Week ${f.week}, for today’s roster. `)] : null, weeks.length < 3 ? [h('b', null, weeks.length === 1 ? 'One week is left. ' : `${weeks.length === 2 ? 'Two' : 'No'} weeks are left. `), 'Choose an earlier week to see a longer run as it stood then. '] : null,
    ChipKey(), ` ${span ? `Ranks: ${span}.` : 'Ranks aren’t available here.'}`),
    h('details', { class: 'fo-how mx-read', 'data-more': 'mx-run' }, h('summary', { 'data-fk': 'mx-run' }, 'What these mean'), h('dl', { class: 'fo-box-d fo-means' }, h('dt', null, 'A week'), h('dd', null, 'His opponent, and its place among 32 for UPS points given up a game to his position. Teal means it gives up more than most, orange less, and the middle fifth has no color. For a defender, the opponent is the other offense.'),
      h('dt', null, 'Average given up'), h('dd', null, 'The plain average of those per-game figures over the weeks shown. It compares players at one position, not one position with another. It isn’t a projection.'), h('dt', null, 'What it can’t tell you'), h('dd', null, 'Ranks move as the season goes on, and they are a weak guide to any one week. Injuries, weather and roles aren’t in them.'))));
}
export const weekGroup = (f) => (f.week ? `Week ${f.week}` : 'This week');
/** Every week that can be looked at, each saying where it stands: [[week, words]], newest first, so what is ahead is at the top. */
export const weekChoices = (f) => Array.from({ length: 17 }, (_, i) => 17 - i).map((w) => [String(w), `Week ${w}${f.open === null || w < f.open ? `, ${f.over(w)}` : w === f.open ? ', being played' : w === f.open + 1 ? ', next' : ', to come'}${f.first !== null && w >= f.first ? ' (UPS playoffs)' : ''}`]);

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
  const pj = f.projected(r), form = f.form(r), got = f.result(r), other = all.filter((w) => w.state === 'now' && w.week !== f.week);
  return h('div', { class: 'mx-detail' }, h('div', { class: 'mx-top' }, now ? h('section', { class: 'mx-part is-this' }, h('h4', null, `Week ${f.week}`), h('ol', { class: 'mx-weeks' }, Week(now, now.state === 'now' ? got.points : null)), h('p', null, pj == null ? 'MFL has no projection for him. ' : [{ ahead: 'MFL projects ', pregame: 'Before kickoff MFL projected ', late: 'MFL’s projection is ', unknown: 'MFL’s projection is ', archived: 'MFL’s archived projection is ' }[f.readWhen(r)], h('b', null, one(pj)), ' UPS points', { ahead: '. ', pregame: '. ', unknown: ', and when it was read isn’t known. ', late: ', read after kickoff, so it may not be what MFL said before the game. ', archived: '. When it last changed isn’t known, so it may not be what MFL said before the game. ' }[f.readWhen(r)]], form?.ppg == null ? '' : `${f.past ? 'Before that week he averaged' : 'He averages'} ${one(form.ppg)}, and ${form.lastFour == null ? 'had no recent score' : `${one(form.lastFour)} ${f.past ? 'over the four weeks before it' : 'over the last four weeks'}`}.`)) : null, card),
    Weeks('Being played now', `Week ${f.open}`, other, 'is-now'), Weeks('Still to come', 'with what each team gives up to his position', all.filter((w) => w.state === 'later' && w.week !== f.week), 'is-later'), Weeks('Finished', 'his UPS points and the NFL result', done.slice().reverse(), 'is-done'));
}

// ---------- above and below the table ----------
/** One line on what is being looked at and how fresh it is; how to read it is a press away. rows: the players in the table. next: the Overview, where every player has his own next game. */
export function MatchupSource(f, rows, { next = false } = {}) {
  const { week, open, past, allowed, latest, reads } = f, who = rows.filter((r) => r.player), weekOf = (r) => (next ? f.next(r)?.week ?? null : f.now_(r)?.game ? week : null), weeks = [...new Set(who.map(weekOf).filter(Boolean))].sort((a, b) => a - b);
  const here = weeks.filter((w) => f.projectionsHere(w)), reading = weeks.some((w) => !f.projectionsHere(w) && reads.projections(w)?.state === 'loading'), read = here.map((w) => f.projectionsAt(w)).filter(Boolean).sort((a, b) => a - b)[0] ?? null, none_ = here.length ? who.filter((r) => { const w = weekOf(r); return w && f.projected(r, w) === null; }).length : 0;
  const ranks = next ? latest : allowed, partial = !next && !past && week === open && ranks === latest && ranks?.to >= week, span = ranks ? (ranks.prior ? `from the ${ranks.season} season` : ranks.to ? weeksText(ranks.from, ranks.to) : 'this season') : null;
  const B = (x) => h('b', null, x), wk = `Week ${week}`;
  const lead = next ? [] : past ? [B(`${wk}, ${f.over(week)}. `), 'Ranks, records and form stop the week before. This is today’s roster. '] : [B(`${wk}${week === open ? ', being played' : week === open + 1 ? ', next' : ''}. `)];
  const after = !past && !next ? who.filter((r) => f.projected(r) != null && ['late', 'unknown'].includes(f.readWhen(r))).length : 0;
  const proj = here.length ? `${past ? 'Archived projections: MFL’s, and when each last changed isn’t known' : 'Projections: MFL’s'}${past ? '' : read ? `, read ${etClock(read, f.now)}` : ''}${none_ ? `; ${plural(none_, 'player')} ${none_ === 1 ? 'has' : 'have'} none` : ''}. ${after ? `${plural(after, 'projection')} read after that game’s kickoff, so not a pregame figure. ` : ''}` : reading ? 'Reading MFL’s projections. ' : 'MFL’s projections aren’t available here, so each is a dash. ';
  const rank = ranks ? `Ranks: ${span}${partial ? ', this week’s finished games included' : ''}${next && reads.allowed.saved ? ', saved with this version' : ''}.` : past ? `Ranks: ${week < 2 ? 'no earlier weeks to rank from' : 'the weekly records for that week aren’t in this copy'}.` : 'Ranks aren’t available here.';
  const point = (k, v) => [h('dt', null, k), h('dd', null, v)];
  return h('div', { class: 'mx-line' }, h('p', null, lead, proj, rank, !next && !past ? [' ', h('a', { class: 'ulink', href: sectionHref('game-day', 'My Matchup') }, 'Set your lineup in Game Day')] : null, who.length ? [' ', ChipKey()] : null),
    h('details', { class: 'fo-how mx-read', 'data-more': 'mx-read' }, h('summary', { 'data-fk': 'mx-read' }, 'What these mean'), h('dl', { class: 'fo-box-d fo-means' },
      next ? point('Next game', 'The opponent, rank and projection are for each player’s next game, which isn’t the same week for a player on a bye.') : null,
      point('Matchup rank', [ChipKey(), ' “The most” is the team that gives up the most UPS points a game to his position, of 32. The color says which fifth of the league that is: dark teal allows a lot, light teal is above average, no color is average, light orange is below average and dark orange allows little. It says what has happened. It is a weak guide to one week.']),
      point('Adjusted', 'The same rank, allowing for who that team has played: what it gave up in each game, less what that opponent scored at the position in its other games. It is there for context. When it was tested, it was no better than the plain rank at saying what a player would do next.'),
      point('Actual', 'UPS points he has scored. A zero says which kind it is: he played and scored nothing, he has no NFL statistics for that week, or nobody here knows yet. A dash is a score that isn’t here, never a zero.'),
      point('Projection', 'MFL’s estimate of his UPS points. Once his game has begun, a figure read after kickoff says so, because it may not be what MFL said before the game. A dash means MFL has none for him. It isn’t a score, and it isn’t xFP.'),
      point('Archived projection', 'What MFL has on file for a finished week. MFL doesn’t say when it last changed, so it isn’t called a pregame projection. One that was kept with proof it was read before kickoff says “read before kickoff.”'),
      point('Live projection', 'Only while his game is being played: his points so far, plus his projection for the time left on the clock.'),
      point('An earlier week', 'Ranks, the opponent’s record, PPG, Last 4 and his place at his position use only the weeks before it, so none of those knew the result. The archived projection may not be that old.'),
      reads.games?.saved ? point('Schedule', 'The saved copy has no kickoff times.') : null)));
}
// What the ranks were worth when they were checked: [position, player games, the ten most generous, the ten stingiest, link]. Worked out December 27, 2026, from
// the 2026 season alone: each week's ranks used only the weeks before it, and each score is set against the player's own average before it.
export const RANK_CHECK = Object.freeze({ on: 'December 27, 2026', season: 2026, from: 7, to: 16, rows: Object.freeze([['QB', 247, 0.4, -3.1, 0.11], ['RB', 422, 1.9, -0.6, 0.12], ['WR', 700, -0.3, -0.8, 0.04], ['TE', 343, -0.3, -1.6, 0.08], ['DL', 550, -0.5, -0.7, 0.00], ['LB', 475, -0.1, -0.5, 0.04], ['DB', 1096, -0.1, -0.6, 0.04], ['PK', 252, 0.0, -1.0, 0.08], ['PN', 261, -0.1, -1.0, 0.07]]) });
const signedOne = (v) => (v > 0 ? `+${one(v)}` : v < 0 ? `−${one(-v)}` : one(0));
/** How the ranks did when they were tested, in the page that uses them. The full method is written up beside the review. */
export const HowRanksDid = () => h('details', { class: 'fo-how mx-check', 'data-more': 'mx-check' }, h('summary', { 'data-fk': 'mx-check' }, 'How far to trust a matchup rank'), h('p', null, h('b', null, 'Not very far. '), `Checked ${RANK_CHECK.on}, on Weeks ${RANK_CHECK.from} to ${RANK_CHECK.to} of ${RANK_CHECK.season}. For each week, teams were ranked from the weeks before it only. Each player’s score was then set against his own average before that week.`),
  table('What a matchup rank was worth, by position', [['Position', 'l'], 'Player games', 'Against the 10 most generous', 'Against the 10 stingiest', 'Link between rank and score'], RANK_CHECK.rows.map(([pos, n, easy, hard, r]) => [pos, String(n), signedOne(easy), signedOne(hard), r.toFixed(2)]), { cls: 'mx-check-t' }),
  h('p', null, 'The two middle columns are UPS points above or below a player’s own average. The link runs from 0, none, to 1, a perfect guide. Only running backs had a gap clearly bigger than luck, about 2 points, and a running back’s score usually swings by more than 8. Quarterbacks had the widest gap, but it could be chance.'), h('p', { class: 'muted' }, `One season, ${RANK_CHECK.season}, only. Players with fewer than four earlier games, or a low average, were left out.`));
