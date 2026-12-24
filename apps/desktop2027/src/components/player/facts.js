// What one player's page needs beyond the league copy: who he is, his weekly statistics, everyone's season statistics at his position, his earlier
// seasons, the NFL schedule and what defenses allow. Each is its own read with its own state. Answers are kept, so a redraw never blinks back to "loading".
import { liveRead, connected } from '../kit/act.js';
import { bioOf } from '../../data/player_stats.js';
import { PLAYER_NEWS_ON } from '../../data/news_switch.js';

const answers = new Map(), waiting = new Set();
const idOf = (name, args) => `${name}:${args.group ?? args.playerId ?? args.ids ?? args.team ?? args.week ?? ''}:${args.through ?? ''}`;
const usable = (r) => r && (r.state === 'ready' || r.state === 'stale') && r.data != null;
const FRESH = 60 * 1000;   // the reads layer keeps its own ages; this only stops a redraw from asking again at once
/** ask(name, args) -> the newest answer for it: { state, data?, readAt?, why? }. onNews() is called when a later answer arrives. */
export function ask(name, args, onNews, force = false) {
  if (!connected()) return { state: 'not_connected' };
  const id = idOf(name, args), kept = answers.get(id);
  if (!waiting.has(id) && (force || !kept || Date.now() - kept.at > FRESH)) {
    waiting.add(id);
    liveRead(name, args, force ? { force: true } : undefined).then((r) => {
      waiting.delete(id); const read = r ?? { state: 'failed' }, before = answers.get(id)?.read;
      answers.set(id, { read: usable(read) || !usable(before) ? read : { ...before, state: 'stale' }, at: Date.now() });
      if (!before || before.data !== read.data || before.state !== read.state) onNews();
    });
  }
  return kept?.read ?? { state: 'loading' };
}
/** Every read one player's page uses. weeks: the last regular-season week and the last finished week. */
export function factsFor(p, index, onNews, { whole = false } = {}) {
  const who = { playerId: p.id }, get = (name, args) => ask(name, args, onNews), group = p.pos;
  const bio = get('playerBio', who), none = { state: 'unavailable' };
  return {
    bio, who: usable(bio) ? bioOf(bio.data) : null, box: get('playerBox', who), seasons: get('playerSeasons', who), games: get('nflGames', {}), allowed: get('allowed', { week: Math.min(17, index.through + 1) }),
    regular: group ? get('positionPool', { group, through: index.regularThrough }) : none, everyWeek: group && whole && index.through > index.regularThrough ? get('positionPool', { group, through: index.through }) : null,
    contracts: () => get('pastContracts', who), depth: () => (p.team ? get('nflDepth', { team: p.team }) : none), news: () => (p.team && PLAYER_NEWS_ON ? get('nflNews', { team: p.team }) : none),   // asked only by the section that shows them
    retry: (name, args = who) => { ask(name, args, onNews, true); onNews(); },
  };
}
export const dataOf = (read) => (usable(read) ? read.data : null);
