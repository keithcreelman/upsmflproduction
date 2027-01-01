// What one player's page needs beyond the league copy: who he is, his weekly statistics, everyone's season statistics at his position, his earlier
// seasons, the NFL schedule and what defenses allow. Each is its own read with its own state. Answers are kept, so a redraw never blinks back to "loading".
import { liveRead, connected } from '../kit/act.js';
import { bioOf } from '../../data/player_stats.js';
import { statisticsBook } from '../../data/statistics_model.js';
import { savedBox, savedPool, savedGames, savedAllowed, savedSeasons } from '../../data/profile_saved.js';
import { isShare } from '../../data/shares.js';
import { allowedBefore } from '../../data/matchups.js';
import { PLAYER_NEWS_ON } from '../../data/news_switch.js';

const answers = new Map(), waiting = new Map();   // waiting: every page that wants to hear, so one drawn again while an answer is on its way hears it too
const idOf = (name, args) => `${name}:${args.group ?? args.playerId ?? args.ids ?? args.team ?? args.week ?? ''}:${args.through ?? ''}`;
const usable = (r) => r && (r.state === 'ready' || r.state === 'stale') && r.data != null;
const FRESH = 60 * 1000;   // the reads layer keeps its own ages; this only stops a redraw from asking again at once
/** ask(name, args) -> the newest answer for it: { state, data?, readAt?, why? }. onNews() is called when a later answer arrives. */
export function ask(name, args, onNews, force = false) {
  if (!connected()) return { state: 'not_connected' };
  const id = idOf(name, args), kept = answers.get(id);
  if (!waiting.has(id) && (force || !kept || Date.now() - kept.at > FRESH)) {
    waiting.set(id, new Set());
    liveRead(name, args, force ? { force: true } : undefined).then((r) => {
      const tell = waiting.get(id); waiting.delete(id); const read = r ?? { state: 'failed' }, before = answers.get(id)?.read;
      answers.set(id, { read: usable(read) || !usable(before) ? read : { ...before, state: 'stale' }, at: Date.now() });
      if (!before || before.data !== read.data || before.state !== read.state) for (const hear of tell) { try { hear(); } catch (e) { console.error(e); } }   // one page's trouble doesn't keep the news from the others
    });
  }
  waiting.get(id)?.add(onNews);
  return kept?.read ?? { state: 'loading' };
}
/** The live answer, or what is saved with the app when that isn't here. saved: true marks the second. */
const orSaved = (read, make, book) => { if (usable(read) || !book) return read; const data = make(); return data ? { state: 'ready', data, saved: true, live: read?.state } : read; };
/** This season's weekly lines: the live ones, with the close-range and share figures only the saved copy has. */
function withSaved(read, saved) {
  if (!usable(read) || read.saved || !saved) return read;
  const extra = new Map(saved.weeks.map((w) => [w.week, w.box])), weeks = read.data.weeks.map((w) => { const b = w.box && extra.get(w.week); return b ? { ...w, box: { ...b, ...Object.fromEntries(Object.entries(w.box).filter(([, v]) => v !== null && v !== undefined)) } } : w; });
  return { ...read, data: { ...read.data, weeks } };
}
/** The season's sums: the live ones, with every share from the saved copy. The live answer's team totals leave out the games a player had none in, so they are never used. */
function withShares(read, make) {
  if (!usable(read) || read.saved) return read;
  if (!mixed.has(read.data)) { const saved = make(), mine = new Map(saved && saved.through >= read.data.through ? saved.players.map((q) => [String(q.mfl_id), q.s]) : []);
    mixed.set(read.data, { ...read.data, players: read.data.players.map((q) => ({ ...q, s: { ...q.s, ...Object.fromEntries(Object.entries(mine.get(String(q.mfl_id)) ?? {}).filter(([k]) => isShare(k))) } })) }); }
  return { ...read, data: mixed.get(read.data) };
}
const mixed = new WeakMap();   // one merged answer for one live answer, so a redraw compares equal
/** Every read one player's page uses. weeks: the last regular-season week and the last finished week. */
export function factsFor(p, index, onNews, { whole = false } = {}) {
  const who = { playerId: p.id }, get = (name, args) => ask(name, args, onNews), group = p.pos, book = statisticsBook(), savedWeeks = book ? savedBox(book, index, p) : null;
  const bio = get('playerBio', who), none = { state: 'unavailable' };
  const pool = (through) => { const make = () => savedPool(book, index, group, through); return withShares(orSaved(get('positionPool', { group, through }), make, book), make); }, liveBox = get('playerBox', who);
  if (usable(liveBox) && !mixed.has(liveBox.data)) mixed.set(liveBox.data, savedWeeks?.clubs ? { ...withSaved(liveBox, savedWeeks).data, clubs: savedWeeks.clubs } : withSaved(liveBox, savedWeeks).data);
  return {
    bio, who: usable(bio) ? bioOf(bio.data) : null, box: usable(liveBox) ? { ...liveBox, data: mixed.get(liveBox.data) } : orSaved(liveBox, () => savedWeeks, book), seasons: get('playerSeasons', who),
    past: book ? savedSeasons(book, index, p) : null,   // earlier seasons with the NFL team, the ranks and the playoffs apart; the live answer has none of the three
    games: orSaved(get('nflGames', {}), () => savedGames(book, index), book), allowed: orSaved(get('allowed', { week: Math.min(17, index.through + 1) }), () => savedAllowed(book, index), book),
    regular: group ? pool(index.regularThrough) : none, everyWeek: group && whole && index.through > index.regularThrough ? pool(index.through) : null, book,
    contracts: () => get('pastContracts', who), depth: () => (p.team ? get('nflDepth', { team: p.team }) : none), news: () => (p.team && PLAYER_NEWS_ON ? get('nflNews', { team: p.team }) : none),   // asked only by the section that shows them
    retry: (name, args = who) => { ask(name, args, onNews, true); onNews(); },
  };
}
/** What a page about many players needs to know of their games: the NFL schedule, what each team gives up, the odds, and the saved statistics. Live first, then saved. */
export function gamesFor(index, week, onNews) {
  const book = statisticsBook(), at = Math.min(17, week ?? index.through);
  return { games: orSaved(ask('nflGames', {}, onNews), () => savedGames(book, index), book), allowed: orSaved(ask('allowed', { week: at }, onNews), () => savedAllowed(book, index), book), notes: ask('gameNotes', { week: at }, onNews), book,
    // what was known before one week, from the saved box scores; and MFL's projections for a week other than the one being played
    before: (w) => (book ? allowedBefore(book, index, w) : null), projections: (w) => ask('projections', { week: w }, onNews), boxOf: (p) => (book ? savedBox(book, index, p) : null) };
}
export const dataOf = (read) => (usable(read) ? read.data : null);
