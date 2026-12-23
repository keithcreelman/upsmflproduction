// Keeps the pages current on a connected build: once when the site opens, again when the tab comes back after a while, and when asked.
// Never on a timer while hidden. A part that can't be read keeps its earlier copy (overlay.js); a full failure changes nothing.
import { overlay } from './overlay.js';
import { BUILT_LEAGUE, LEAGUE, setLeague } from '../data/league_now.js';
const READS = ['rosters', 'contracts', 'injuries', 'adjustments', 'transactions', 'liveScores'];
const AGAIN_MS = 5 * 60 * 1000;

export function createRefresh({ live, onChange, doc = document, now = Date.now }) {
  let state = Object.freeze({ state: live.connected ? 'loading' : 'not_connected', readAt: null }), running = null, tried = 0;
  const set = (s) => { state = Object.freeze(s); onChange(state); };
  function run({ force = false } = {}) {
    if (!live.connected || !BUILT_LEAGUE) return Promise.resolve(state);
    if (running) return running;
    tried = now();
    if (state.state !== 'loading') set({ ...state, updating: true });
    running = Promise.all(READS.map((n) => live.reads.load(n, n === 'liveScores' ? { week: BUILT_LEAGUE.postseason?.currentWeek } : {}, { force }).catch(() => null))).then((all) => {
      const next = overlay(BUILT_LEAGUE, Object.fromEntries(READS.map((n, i) => [n, all[i]])), { adjustmentRows: live.reads.adjustmentRows() });
      if (next.live.teams) { setLeague(next); set({ state: Object.keys(next.notUpdated).length ? 'partly' : 'ready', readAt: next.live.teams }); }
      else set({ state: LEAGUE.live?.teams ? 'stale' : 'failed', readAt: LEAGUE.live?.teams ?? null });
      return state;
    }).finally(() => { running = null; });
    return running;
  }
  if (live.connected) doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'visible' && now() - tried > AGAIN_MS) run({ force: true }); });
  return Object.freeze({ run, current: () => state });
}
