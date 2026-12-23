// Keeps the pages current on a connected build: once when the site opens, about every five minutes while the tab is in view, when it comes back, and when
// asked. Nothing runs while the tab is hidden, while something is being sent, or while someone is typing. A part that can't be read keeps its earlier copy,
// with its own time (overlay.js); a full failure changes nothing.
import { overlay } from './overlay.js';
import { BUILT_LEAGUE, LEAGUE, setLeague } from '../data/league_now.js';
import { READS as OFFERED } from './reads.js';
import { currentWeek, isFinal, lastFinalWeek } from '../components/league/season_model.js';
const READS = ['rosters', 'contracts', 'injuries', 'adjustments', 'transactions'];
const AGAIN_MS = 5 * 60 * 1000, LOOK_MS = 30 * 1000, STANDINGS_MS = 30 * 60 * 1000;
const good = (r) => !!r && r.state === 'ready' && !!r.data;

/** What doesn't change once it is true is asked once a visit: a finished week's results, and the finished regular season's standings.
 *  A later refresh that can't be read never takes a finished week away again. */
export function createFinished({ built, load, now: clock = Date.now, offered = OFFERED }) {
  let games = null, standings = null, refused = null; const weeks = {}, pairs = {}, everyone = {};
  // Two reads this site can use when it has them. While it doesn't, the saved copy stays, with its own date on the page.
  const scoresOfAll = !!built.everyone && offered.includes('allScores'), projects = !!built.projections && offered.includes('projections');
  const first = built.postseason ? currentWeek(built) : null, saved = built.postseason ? lastFinalWeek(built) : null, last = built.throughWeek + 3;
  return {
    async read(force) {
      if (!built.postseason) return { liveScores: null };
      // this week's scores are asked beside the question of which week it is; only when a week has just ended is a second one needed
      const scores = load('liveScores', { week: first }, { force }), table = standings ?? (refused && clock() - refused.readAt < STANDINGS_MS ? refused : load('standings', {}, { force })), asked = await load('games', { week: first }, { force });
      if (good(asked) && Number.isInteger(asked.data.lastCompleteWeek) && (!games || asked.data.lastCompleteWeek >= games.data.lastCompleteWeek)) games = asked;
      const done = games ? Math.min(games.data.lastCompleteWeek, last) : saved, now = Math.min(done + 1, last), use = { ...weeks }, wait = [];
      // force: the lineup for that week may have been read while it was still being played
      for (let w = saved + 1; w <= done; w++) if (!weeks[w]) wait.push(load('scores', { week: w }, { force: true }).then((r) => { use[w] = r; }));
      const all = { ...everyone }; if (scoresOfAll) for (let w = built.everyone.throughWeek + 1; w <= done; w++) if (!all[w]) wait.push(load('allScores', { week: w }, { force: true }).then((r) => { all[w] = r; }));
      // not forced: projections change a few times a week, so the read's own age limit decides when to ask again
      let projections = null; if (projects && now > done) wait.push(load('projections', { week: now }).then((r) => { projections = r; }));
      if (now > first && now > done) wait.push(load('scores', { week: now }, { force }).then((r) => { use[now] = good(r) ? r : pairs[now] ?? r; }));
      const [liveScores, table2] = await Promise.all([now > first ? load('liveScores', { week: now }, { force }) : scores, table, ...wait]);
      return { games: asked, weeks: use, liveScores, standings: table2, ...(scoresOfAll ? { allScores: all } : {}), ...(projects ? { projections } : {}) };
    },
    /** Keeps only what the overlay accepted. */
    accept(next, reads) {
      if (next.live.standings) standings = reads.standings; else if (good(reads.standings)) refused = reads.standings;   // a table that differs is asked for again only now and then
      const now = built.postseason && currentWeek(next); if (now > first && reads.weeks?.[now] && !next.notUpdated.pairings) pairs[now] = reads.weeks[now];   // used again only for who plays whom
      for (let w = saved + 1; built.postseason && isFinal(next, w); w++) if (reads.weeks?.[w]) weeks[w] = reads.weeks[w];
      if (built.everyone) for (let w = built.everyone.throughWeek + 1; w <= next.everyone.throughWeek; w++) if (reads.allScores?.[w]) everyone[w] = reads.allScores[w];
    },
  };
}

export function createRefresh({ live, onChange, doc = document, now = Date.now, every = setInterval, stop = clearInterval, built = BUILT_LEAGUE, offered = OFFERED }) {
  let state = Object.freeze({ state: live.connected ? 'loading' : 'not_connected', readAt: null }), running = null, tried = 0;
  const set = (s) => { state = Object.freeze(s); onChange(state); };
  const load = (name, args, opts) => live.reads.load(name, args, opts).catch(() => null);
  const finished = live.connected && built ? createFinished({ built, load, now, offered }) : null, memory = {};
  function run({ force = false, quiet = false } = {}) {
    if (!live.connected || !built) return Promise.resolve(state);
    if (running) return running;
    tried = now();
    if (state.state !== 'loading' && !quiet) set({ ...state, updating: true });
    running = Promise.all([finished.read(force), ...READS.map((n) => load(n, {}, { force }))]).then(([rest, ...all]) => {
      const reads = { ...rest, ...Object.fromEntries(READS.map((n, i) => [n, all[i]])) };
      const next = overlay(built, reads, { adjustmentRows: live.reads.adjustmentRows(), memory }); finished.accept(next, reads);
      // something has to be new: when every part is an earlier copy, the pages stay as they are and the ribbon says the try failed
      const fresh = ['teams', 'injuries', 'moves', 'week', 'weeks'].filter((k) => next.live[k] && !next.notUpdated[k]);
      if (next.live.teams && fresh.length) { setLeague(next); set({ state: Object.keys(next.notUpdated).length ? 'partly' : 'ready', readAt: Math.min(...fresh.map((k) => next.live[k])) }); }
      else set({ state: LEAGUE?.live?.teams ? 'stale' : 'failed', readAt: LEAGUE?.live?.teams ?? null });
      return state;
    }).finally(() => { running = null; });
    return running;
  }
  // A send in progress marks its window busy (dialog.js). A redraw would also take the words out of a field someone is typing in, so that waits too.
  const waits = () => !!doc.querySelector('.udlg[data-busy="1"]') || !!doc.activeElement?.matches?.('input:not([type="checkbox"],[type="radio"]), textarea');
  const look = () => { if (doc.visibilityState === 'visible' && now() - tried >= AGAIN_MS && !waits()) run({ force: true, quiet: true }); };
  let watch = null;
  const inView = () => { if (doc.visibilityState === 'visible') { look(); watch ??= every(look, LOOK_MS); } else if (watch !== null) { stop(watch); watch = null; } };
  if (live.connected) { tried = now(); doc.addEventListener('visibilitychange', inView); inView(); }
  return Object.freeze({ run, current: () => state });
}
