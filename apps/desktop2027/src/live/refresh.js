// Keeps the pages current on a connected build: once when the site opens, about every five minutes while the tab is in view, when it comes back, and when
// asked. While a starter's NFL game is on, this week's scores alone are asked for about every 30 seconds, as the phone app does. Nothing runs while the tab is hidden, while something is being sent, or while someone is typing. A part that can't be read keeps its earlier copy,
// with its own time (overlay.js); a full failure changes nothing.
import { leagueNow } from './league_clock.js';
import { overlay } from './overlay.js';
import { BUILT_LEAGUE, LEAGUE, setLeague } from '../data/league_now.js';
import { READS as OFFERED } from './reads.js';
import { resultStanding } from '../components/game_day/playoffs/model.js';
import { currentWeek, hasSchedule, isFinal, lastFinalWeek, lastRegular } from '../components/league/season_model.js';
const READS = ['rosters', 'contracts', 'injuries', 'adjustments', 'transactions'];
const AGAIN_MS = 5 * 60 * 1000, LOOK_MS = 30 * 1000, STANDINGS_MS = 30 * 60 * 1000;
// a little under 30 and 60 seconds, so a timer that fires early doesn't skip a turn; after an answer that couldn't be used the next try waits longer
const SCORES_MS = 25 * 1000, SCORES_AFTER_MISS_MS = 55 * 1000;
const good = (r) => !!r && r.state === 'ready' && !!r.data;

/** What doesn't change once it is true is asked once a visit: a finished week's results, and a standings table that already has every finished week.
 *  A later refresh that can't be read never takes a finished week away again. */
export function createFinished({ built, load, now: clock = leagueNow, offered = OFFERED }) {
  let games = null, standings = null, covers = null, refused = null, recheck = false; const weeks = {}, pairs = {}, everyone = {};
  const playoffs = !!built.postseason, runs = playoffs || hasSchedule(built), regular = lastRegular(built);
  // Two reads this site can use when it has them. While it doesn't, the saved copy stays, with its own date on the page.
  const scoresOfAll = !!built.everyone && offered.includes('allScores'), projects = (!!built.projections || (runs && !playoffs)) && offered.includes('projections');
  const last = regular + 3, saved = runs ? lastFinalWeek(built) : null, first = playoffs ? currentWeek(built) : runs ? Math.min(saved + 1, last) : null; let at = first;   // at: the week the last round found
  const settled = {}, early = () => [...new Set(built.postseason.completed.map((g) => g.week))].filter((w) => { const r = resultStanding(built, w); return r.state !== 'official' && clock() / 1000 >= r.closes; });
  const recent = () => refused && clock() - refused.read.readAt < STANDINGS_MS;
  return {
    async read(force) {
      if (!runs) return { liveScores: null };
      // this week's scores are asked beside the question of which week it is; only when a week has just ended is a second one needed
      const from = at, scores = load('liveScores', { week: from }, { force }), table = !playoffs ? null : standings ?? (recent() ? refused.read : load('standings', {}, { force })), asked = await load('games', { week: from }, { force });
      if (good(asked) && Number.isInteger(asked.data.lastCompleteWeek) && (!games || asked.data.lastCompleteWeek >= games.data.lastCompleteWeek)) games = asked;
      const done = games ? Math.min(games.data.lastCompleteWeek, last) : saved, now = Math.min(done + 1, last), use = { ...weeks }, wait = [], again = recheck; recheck = false;
      // a playoff week the copy came with, read before its scoring corrections closed: asked for once more after they have
      const settle = {}; if (playoffs) for (const w of early()) wait.push((settled[w] ?? load('scores', { week: w }, { force: true })).then((r) => { if (good(r)) { settle[w] = r; settled[w] = Promise.resolve(r); } }));
      // force: the lineup for that week may have been read while it was still being played
      for (let w = saved + 1; w <= done; w++) if (!weeks[w] || again) wait.push(load('scores', { week: w }, { force: true }).then((r) => { use[w] = good(r) ? r : weeks[w] ?? r; }));
      const all = { ...everyone }; if (scoresOfAll) for (let w = built.everyone.throughWeek + 1; w <= done; w++) if (!all[w]) wait.push(load('allScores', { week: w }, { force: true }).then((r) => { all[w] = r; }));
      // not forced: projections change a few times a week, so the read's own age limit decides when to ask again
      let projections = null; if (projects && now > done) wait.push(load('projections', { week: now }).then((r) => { projections = r; }));
      // who plays whom: only the playoffs need asking, the regular season's pairings came with the copy
      if (now > done && now > (playoffs ? first : regular)) wait.push(load('scores', { week: now }, { force }).then((r) => { use[now] = good(r) ? r : pairs[now] ?? r; }));
      // the regular season's table is asked for until it has every finished week; one that lags or differs is asked for again only now and then
      const want = Math.min(done, regular), ask = () => (standings && covers >= want ? standings : recent() && refused.want === want ? refused.read : load('standings', {}, { force }));
      let nfl = asked; if (now !== from) wait.push(load('games', { week: now }, { force }).then((r) => { nfl = r; }));
      at = now;
      const [liveScores, table2] = await Promise.all([now !== from ? load('liveScores', { week: now }, { force }) : scores, playoffs ? table : want > 0 ? ask() : null, ...wait]);
      return { games: asked, nflGames: nfl, weeks: use, settled: settle, liveScores, standings: table2, ...(scoresOfAll ? { allScores: all } : {}), ...(projects ? { projections } : {}) };
    },
    /** Keeps only what the overlay accepted. */
    accept(next, reads) {
      const now = runs ? currentWeek(next) : null, through = Math.min(lastFinalWeek(next), regular);
      const settled = playoffs ? next.live.standings : !next.notUpdated.standings && next.live.standings && (through < regular || next.postseason);
      if (settled) { standings = reads.standings; covers = next.throughWeek; }
      else if (good(reads.standings) && reads.standings !== refused?.read) {
        refused = { read: reads.standings, want: through };   // a table that differs is asked for again only now and then
        // the league may have corrected a finished week since it was read here, so those weeks are asked for once more as well
        if (!playoffs && next.notUpdated.standings === 'standings differ') recheck = true;
      }
      if (next.postseason && now > (playoffs ? first : regular) && reads.weeks?.[now] && !next.notUpdated.pairings) pairs[now] = reads.weeks[now];   // used again only for who plays whom
      for (let w = saved + 1; runs && isFinal(next, w); w++) if (reads.weeks?.[w]) weeks[w] = reads.weeks[w];
      if (built.everyone) for (let w = built.everyone.throughWeek + 1; w <= next.everyone.throughWeek; w++) if (reads.allScores?.[w]) everyone[w] = reads.allScores[w];
    },
  };
}

export function createRefresh({ live, onChange, doc = document, now = leagueNow, every = setInterval, stop = clearInterval, built = BUILT_LEAGUE, offered = OFFERED, put = setLeague }) {
  let state = Object.freeze({ state: live.connected ? 'loading' : 'not_connected', readAt: null }), running = null, scoring = null, tried = 0, scoredAt = 0, missed = false, held = 0, reads = null, shown = null;
  const set = (s) => { state = Object.freeze(s); onChange(state); };
  const load = (name, args, opts) => live.reads.load(name, args, opts).catch(() => null);
  /** Which season MFL has open. The answer is kept for a while unless the next one is already open: from then on it changes as often as any roster. */
  const yearNow = (force) => (offered.includes('newSeason') ? load('newSeason', {}, { force: force && reads?.newSeason?.data?.active > Number(built.season) }) : null);
  /** What the league has already told the signed-in owner, for the check when the league year turns (overlay.js). Nothing is asked for it. */
  const told = () => { const of = (name) => live.reads.snapshot?.(name)?.data ?? null, next = of('nextSeason'); return { contractLog: of('contractLog')?.rows ?? null, charges: next && { season: next.season, byTeam: Object.fromEntries(next.teams.map((t) => [t.id, t.rows.filter((r) => r.amount)])) } }; };
  const finished = live.connected && built ? createFinished({ built, load, now, offered }) : null, memory = {};
  /** Puts a set of answers into the pages. Something has to be new: when every part is an earlier copy, the pages stay as they are and the ribbon says the try failed. */
  function show(answers) {
    const next = overlay(built, answers, { adjustmentRows: live.reads.adjustmentRows(), memory, ...told() });
    const fresh = ['teams', 'injuries', 'moves', 'week', 'weeks'].filter((k) => next.live[k] && !next.notUpdated[k]);
    if (next.live.teams && fresh.length) { shown = next; put(next); set({ state: Object.keys(next.notUpdated).length ? 'partly' : 'ready', readAt: Math.min(...fresh.map((k) => next.live[k])) }); }
    else set({ state: LEAGUE?.live?.teams ? 'stale' : 'failed', readAt: LEAGUE?.live?.teams ?? null });
    return next;
  }
  function run({ force = false, quiet = false } = {}) {
    if (!live.connected || !built) return Promise.resolve(state);
    if (running) return running;
    tried = scoredAt = now(); missed = false;
    if (state.state !== 'loading' && !quiet) set({ ...state, updating: true });
    running = Promise.all([scoring, finished.read(force), yearNow(force), ...READS.map((n) => load(n, {}, { force }))]).then(([, rest, newSeason, ...all]) => {
      reads = { ...rest, ...(newSeason ? { newSeason } : {}), ...Object.fromEntries(READS.map((n, i) => [n, all[i]])) };
      finished.accept(show(reads), reads);
      return state;
    }).finally(() => { running = null; });
    return running;
  }
  /** Only this week's scores, beside everything else from the last full update. */
  function scores() {
    scoredAt = now();
    scoring = load('liveScores', { week: shown.liveWeek.week }, { force: true }).then((r) => {
      missed = !good(r);
      if (running || waits() || doc.visibilityState !== 'visible') return;   // a full update has begun, or someone is busy: this answer isn't worth interrupting for
      reads = { ...reads, liveScores: r }; show(reads);
    }).finally(() => { scoring = null; });
  }
  const gamesOn = () => !!reads && !!shown?.liveWeek?.teams.some((t) => t.playing > 0);
  // A send in progress marks its window busy (dialog.js). A redraw would also take the words out of a field someone is typing in, so that waits too.
  const waits = () => !!doc.querySelector('.udlg[data-busy="1"]') || !!doc.activeElement?.matches?.('input:not([type="checkbox"],[type="radio"]), textarea');
  // A list someone just opened would close under them, so the scores give it a minute.
  const choosing = () => { held = doc.activeElement?.matches?.('select') ? held + 1 : 0; return held > 0 && held <= 2; };
  const look = () => {
    if (doc.visibilityState !== 'visible' || waits()) return;
    if (now() - tried >= AGAIN_MS) run({ force: true, quiet: true });
    else if (!running && !scoring && gamesOn() && now() - scoredAt >= (missed ? SCORES_AFTER_MISS_MS : SCORES_MS) && !choosing()) scores();
  };
  let watch = null;
  const inView = () => { if (doc.visibilityState === 'visible') { look(); watch ??= every(look, LOOK_MS); } else if (watch !== null) { stop(watch); watch = null; } };
  if (live.connected) { tried = now(); doc.addEventListener('visibilitychange', inView); inView(); }
  return Object.freeze({ run, current: () => state });
}
