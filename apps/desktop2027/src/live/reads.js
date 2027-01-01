// The league reads, each with one honest state:
//   not_connected  no connection was supplied          loading      asked, nothing to show yet
//   ready          read, and recent enough             stale        what is shown is older than its limit, or the last try to update it failed
//   unavailable    the source has none of it           failed       asked, and no usable answer came back
//   signed_out     only the signed-in owner may see it
// These are exactly the READ states in src/components/kit/kit.js.
// `readAt` is when the shown data was read (never when a refresh was tried). A value the source left out is null, never 0 and never an empty list.
// Built on the phone app's loader and roster model; what leaves here is reduced to league data (no owner names, contacts or messages).
import { syncLeagueClock, onLeagueClock } from './league_clock.js';
import { waiversFrom } from './answers.js';
import { blockFrom } from './market_reads.js';
import { contractsFrom, depthFrom } from './player_reads.js';
import { boardFrom, boxFrom, newsFrom } from '../data/nfl_board.js';
import { pointsFrom, rulesFrom } from '../data/points_earned.js';
import { PLAYER_NEWS_ON } from '../data/news_switch.js';
import { readTagLocks } from '../data/tag_limits.js';
import { readCutWindow } from '../data/cut_window.js';
import { activeSeasonOf } from '../data/league_season.js';
import { buildRoster } from './roster_source.js';
import { seasonGames, pointsAllowed, gameNotes, STAT_GROUPS } from '../data/player_stats.js';
const MIN = 60 * 1000;
export const MAX_AGE = Object.freeze({ league: 5 * MIN, rosters: 5 * MIN, contracts: 5 * MIN, tagLocks: 5 * MIN, cutWindow: MIN, adjustments: 5 * MIN, nextSeason: 10 * MIN, schedule: 6 * 60 * MIN, scores: 5 * MIN,
  laterLineups: 5 * MIN, liveScores: MIN, standings: 10 * MIN, players: 6 * 60 * MIN, transactions: 5 * MIN, injuries: 5 * MIN, games: 5 * MIN, gameNotes: 30 * MIN, myBids: 2 * MIN, projections: 30 * MIN, allScores: 60 * MIN,
  newSeason: 10 * MIN,   // which season MFL has open, and once that is the next one, its rosters, contracts, charges and moves
  tradeBlock: 5 * MIN, threeTeam: MIN,   // every team's trade block; the three-team trades this owner is part of
  // the league's own answers (answers.js): "unavailable" until the league server has them, and asked only by the page that needs one
  myOffers: MIN, addsNow: MIN, cutPrices: 5 * MIN, extensionTerms: 5 * MIN, midYear: 5 * MIN, restructures: 5 * MIN, deadlines: 60 * MIN, contractLog: 30 * MIN, lineupRulings: 30 * MIN, taxiCallups: 60 * MIN,
  // one player's page: who he is, his earlier seasons, his weekly statistics, everyone's season statistics at his position, the NFL schedule and what defenses allow
  playerBio: 6 * 60 * MIN, playerBios: 6 * 60 * MIN, playerSeasons: 6 * 60 * MIN, pastContracts: 6 * 60 * MIN, nflDepth: 30 * MIN, nflDepthAll: 60 * MIN, playerBox: 30 * MIN, positionPool: 60 * MIN, nflGames: 30 * MIN, allowed: 60 * MIN,
  // ESPN's games for one week, one game's box score, its headlines; MFL's report of one player's points in one week; the league's scoring settings
  nflBoard: MIN, nflGame: MIN, nflNews: 10 * MIN, pointsEarned: MIN, scoringRules: 6 * 60 * MIN });
const OWN = ['myOffers', 'addsNow', 'cutPrices', 'extensionTerms', 'midYear', 'restructures', 'deadlines', 'nextSeason', 'contractLog', 'threeTeam', 'lineupRulings', 'taxiCallups'];
const PERSONAL = ['myBids', ...OWN];   // the signed-in owner's own: dropped the moment the sign-in changes
const CORE = ['league', 'rosters', 'contracts', 'adjustments'];
const WEEKLY = ['scores', 'laterLineups', 'liveScores', 'games', 'gameNotes', 'projections', 'allScores', 'nflBoard'];
// what else a read is about, when one name covers many answers
const ABOUT = { positionPool: ['group', 'through'], playerBios: ['ids'], nflDepth: ['team'], nflNews: ['team'], nflGame: ['event'], pointsEarned: ['playerId', 'week'], contractLog: ['season'] };
/** MFL's lineups in the one shape the phone app's code reads: every team in a matchup, its starters a list of players.
 *  When MFL lists no players for a team it can still name its starters in one string. And a team without a game that week is listed apart, under franchise, where that code
 *  doesn't look: it is put in a row of its own, with nobody across, because a lineup is due every week, game or not. Only lineups are read from this, never who plays whom. */
export function listStarters(d) {
  const each = (f) => { if (!f || arr(f.player).length) return f; const ids = text(f.starters).split(',').map((x) => x.trim()).filter(Boolean); return ids.length ? { ...f, player: ids.map((id) => ({ id, status: 'starter', score: '' })) } : f; };
  const W = d?.weeklyResults; if (!W) return d;
  const { franchise, ...rest } = W, rows = [...arr(W.matchup), ...arr(franchise).filter(Boolean).map((f) => ({ franchise: [f] }))];
  return { ...d, weeklyResults: { ...rest, ...(rows.length ? { matchup: rows.map((m) => (m ? { ...m, franchise: arr(m.franchise).map(each) } : m)) } : {}) } };
}
export const READS = Object.freeze(Object.keys(MAX_AGE));

const arr = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
const text = (x) => (x == null ? '' : String(x).trim());
/** A number, or null when the source left it out or sent something that is not a number. Never 0 for "missing". */
export const known = (x) => { if (x == null || typeof x === 'boolean' || text(x) === '') return null; const n = Number(x); return Number.isFinite(n) ? n : null; };
const pad4 = (x) => { const s = text(x); return s ? `0000${s}`.slice(-4) : ''; };
const PRIVATE = /owner|email|phone|address|user|discord|comment|message|note|password|cookie|token|login|real_?name/i;
/** A copy without any field that could hold a person's details or words. */
function plain(x) {
  if (Array.isArray(x)) return x.map(plain);
  if (!x || typeof x !== 'object') return x;
  return Object.fromEntries(Object.entries(x).filter(([k]) => !PRIVATE.test(k)).map(([k, v]) => [k, plain(v)]));
}
function whyFailed(e) {
  const m = text(e);
  if (/^HTTP 401$|^signed out$/.test(m)) return { state: 'signed_out', why: 'Sign in to see this.' };
  if (/^HTTP 40[34]$/.test(m)) return { state: 'unavailable', why: 'This isn’t available.' };
  if (/timed out/i.test(m)) return { state: 'failed', why: 'The league took too long to answer. Try again.' };
  if (/unexpected answer|JSON/i.test(m)) return { state: 'failed', why: 'The answer couldn’t be read. Try again.' };
  if (/week unknown/i.test(m)) return { state: 'failed', why: 'This week couldn’t be confirmed.' };
  return { state: 'failed', why: 'Couldn’t load this. Try again.' };
}

const MFL_STATUS = { active: 'ROSTER', ir: 'INJURED_RESERVE', taxi: 'TAXI_SQUAD' };
/**
 * The live contracts and adjustments in the shape capRoom() in src/data/cap_room.js takes, so live and built-in data get one cap answer from one place.
 * calendar and day (from the page's own dates) are only for whether the limit binds today.
 */
export function capSnapshot({ contracts, adjustments, season, calendar, day }) {
  if (!contracts) return null;
  return { season, snapshotDate: day, calendar,
    adjustments: adjustments ? { teams: adjustments.teams.filter((t) => t.total !== null).map((t) => ({ franchiseId: t.id, total: t.total })) } : undefined,
    contracts: { rows: contracts.teams.flatMap((t) => (t.players || []).map((p) => ({ franchiseId: t.id, playerId: p.id, rosterStatus: MFL_STATUS[p.status], salary: p.salary, remainingYears: p.years, salarySchedule: p.byYear ? p.byYear.map((y) => y.amount) : null }))),
      summaries: contracts.teams.map((t) => ({ franchiseId: t.id, capSetting: contracts.salaryCap, reportedSalary: t.salaryTotal })) } };
}

export function createReads({ phone, now = Date.now }) {
  const U = phone.U; const loader = phone.loader;
  const kept = new Map();     // key → { data, readAt, failed, loading, promise, gen }
  const listeners = new Set();
  const raw = { roster: null, league: null, model: null, week: null, weekly: null };   // for the actions, which use the phone's own rules on it
  const key = (name, args) => (ABOUT[name] ? [name, ...ABOUT[name].map((k) => args[k] ?? '')].join(':') : WEEKLY.includes(name) ? `${name}:${args.week ?? ''}` : args.playerId != null ? `${name}:${args.playerId}` : name);
  const tell = (name, args) => { const s = snapshot(name, args); for (const fn of listeners) fn(name, s, args); };

  function snapshot(name, args = {}) {
    if (!Object.hasOwn(MAX_AGE, name)) throw new Error(`Unknown read: ${name}`);
    const base = { name, data: null, readAt: null, why: '', updating: false };
    if (!phone.connected) return Object.freeze({ ...base, state: 'not_connected', why: 'Not connected to the league.' });
    let r = kept.get(key(name, args));
    if (PERSONAL.includes(name) && r && r.who !== U.submit.token()) { kept.delete(key(name, args)); r = undefined; }   // one owner's answers are never shown to the next person on this browser
    if (PERSONAL.includes(name) && !U.submit.token()) { const s = phone.standing(); return Object.freeze({ ...base, ...(s === 'checking' ? { state: 'loading' } : s === 'failed' ? { state: 'failed', why: 'Couldn’t check your sign-in. Try again.' } : { state: 'signed_out', why: 'Sign in to see this.' }) }); }
    if (!r) return Object.freeze({ ...base, state: 'loading' });
    if (r.data == null) return Object.freeze(r.failed && !r.loading ? { ...base, state: r.failed.state, why: r.failed.why } : { ...base, state: 'loading', updating: r.loading });
    const old = now() - r.readAt > MAX_AGE[name];
    const why = r.outdated ? 'Something was just sent, so this needs to be read again.' : r.failed ? 'The last update didn’t load, so this is an earlier copy.' : old ? 'This may be out of date.' : r.gaps || '';
    return Object.freeze({ ...base, state: r.failed || old || r.outdated ? 'stale' : 'ready', data: r.data, readAt: onLeagueClock(r.readAt), why, updating: !!r.loading, ...(r.failed ? { failed: true } : {}) });
  }

  // one result for one read: an earlier copy is kept, with its own time, when the new answer is no use
  function keep(k, res) {
    const r = kept.get(k) || {};
    if (res.state === 'ok') kept.set(k, { ...r, data: res.data, readAt: res.at, failed: null, gaps: res.gaps || '', outdated: false, loading: false });
    else kept.set(k, { ...r, failed: res.state === 'absent' ? { state: 'unavailable', why: 'This isn’t available.' } : whyFailed(res.error), loading: false });
  }
  const settle = (p) => Promise.resolve(p).then((r) => r, (e) => ({ state: 'error', error: e && e.message }));
  const shaped = (r, f) => { if (r.state !== 'ok') return r; let d = null; try { d = f(r.data); } catch { d = null; } return d == null ? { state: 'error', error: 'Unexpected answer' } : { state: 'ok', data: d, at: r.at || now(), gaps: r.gaps }; };

  // ---- league, rosters, contracts and adjustments: one set of answers, the phone's own core read ----
  let core = null; let coreGen = 0;
  function loadCore() {
    if (core) return core;
    const g = ++coreGen;
    for (const n of CORE) kept.set(n, { ...(kept.get(n) || {}), loading: true });
    for (const n of CORE) tell(n, {});
    core = loader.loadCore().then((r) => {
      if (g !== coreGen) return;
      if (r.weekRead?.state === 'ok') syncLeagueClock(r.weekRead.data?.now_unix);   // asked for just now, never a kept answer
      const at = now(); const rw = r.roster.state === 'ok' ? r.roster.data : null;
      const rosterOk = !!rw && rw.ok === true && Array.isArray(rw.teams) && rw.teams.length > 0;
      const leagueOk = r.league.state === 'ok' && !!(r.league.data && r.league.data.league);
      if (rosterOk) {
        raw.roster = rw; raw.league = leagueOk ? r.league.data : null; raw.week = r.week; raw.weekly = r.weekly.state === 'ok' ? listStarters(r.weekly.data) : null; raw.at = at;
        raw.later = r.weekRead?.state === 'ok' && r.weekRead.data?.future_lineups === true;
        raw.model = U.model.build(rw, raw.league, raw.weekly, r.week, Number(phone.cfg.season));
      }
      const gaps = !r.week ? 'This week couldn’t be confirmed, so starters aren’t shown.' : r.weekly.state !== 'ok' ? 'Lineups didn’t load, so starters aren’t shown.' : '';
      const bad = r.roster.state === 'ok' ? { state: 'error', error: 'Unexpected answer' } : r.roster;
      keep('league', leagueOk ? { state: 'ok', data: leagueOf(r.league.data, rosterOk ? raw.model : null, r.week), at } : r.league.state === 'ok' ? { state: 'error', error: 'Unexpected answer' } : r.league);
      keep('rosters', rosterOk ? { state: 'ok', data: rostersOf(raw), at, gaps } : bad);
      keep('contracts', rosterOk ? { state: 'ok', data: contractsOf(raw), at } : bad);
      keep('adjustments', rosterOk ? { state: 'ok', data: adjustmentsOf(raw), at } : bad);
    }, (e) => { if (g === coreGen) for (const n of CORE) keep(n, { state: 'error', error: e && e.message }); }).finally(() => { if (g === coreGen) core = null; for (const n of CORE) tell(n, {}); });
    return core;
  }

  function leagueOf(json, model, week) {
    const l = json.league; const names = {};
    for (const d of arr(l.divisions && l.divisions.division)) names[text(d.id)] = text(d.name);
    const lim = { roster: known(l.rosterSize), ir: known(l.injuredReserve), taxi: known(l.taxiSquad), starters: known(l.starters && l.starters.count) };
    const teams = arr(l.franchises && l.franchises.franchise).map((f) => ({ id: pad4(f.id), name: text(f.name) || null, division: names[text(f.division)] || null }));
    return { season: Number(phone.cfg.season), week: week || null, lastRegularWeek: known(l.lastRegularSeasonWeek), limits: lim, salaryCap: model ? model.capLimit : null, teams: teams.length ? teams : null };
  }
  const rawPlayers = (r) => { const m = new Map(); for (const t of r.roster.teams) for (const p of arr(t.players)) m.set(String(p.id), p); return m; };
  const listed = (r, id) => { const t = r.roster.teams.find((x) => pad4(x.franchise_id) === id); return !!t && Array.isArray(t.players); };
  /** The lineups MFL already holds for a week that hasn't come yet: { week, teams: { id: [player id] } }. A team MFL lists no starters for has an empty list, which is "none yet". */
  function laterOf(d, w) {
    const W = listStarters(d).weeklyResults; if (known(W.week) !== null && known(W.week) !== w) return null;
    return { week: w, teams: Object.fromEntries(arr(W.matchup).flatMap((m) => arr(m && m.franchise)).map((f) => [pad4(f.id), arr(f.player).filter((p) => p.status === 'starter').map((p) => String(p.id))])) };
  }
  function rostersOf(r) {
    // laterWeeks: true only when the league server itself says it takes a lineup for a later week. An older one would write this week's instead.
    return { week: r.week || null, laterWeeks: r.later === true, teams: r.model.teams.map((t) => { const starters = t.lineup.state === 'ok' ? t.lineup.ids.slice() : null; return { id: t.id, name: t.name || null, counts: listed(r, t.id) ? { ...t.counts } : null, starters,
      players: listed(r, t.id) ? t.players.map((p) => ({ id: p.id, name: p.name, position: p.pos, nflTeam: p.nflTeam || null, status: p.status, bye: p.bye, starting: starters ? p.status === 'active' && starters.includes(p.id) : null })) : null }; }) };
  }
  // the contract text without its extension note, which names the owners who extended him
  const termsOf = (s) => text(s).split('|').map((x) => x.trim()).filter((x) => x && !/^Ext\s*:/i.test(x)).join(' | ') || null;
  /** The new season's list, reduced to what the check and the pages use. A total MFL's own rows can't settle is null. */
  function newBooks(b) {
    return { season: b.season, salaryCap: b.salary_cap_dollars, teams: b.teams.map((t) => {
      const s = t.summary, adjustmentTotal = s.salary_adjustment_total_dollars;
      return { id: pad4(t.franchise_id), adjustmentTotal, adjustmentRows: s.salary_adjustment_raw_rows && s.salary_adjustment_raw_rows.map((r) => ({ amount: r.amount, franchise_id: pad4(r.franchise_id), explanation: text(r.explanation), posted: text(r.timestamp) })),
        // an ended contract counts nothing, so its blank salary leaves nothing open; any other one does
        salaryTotal: adjustmentTotal === null || t.players.some((p) => p.salary === null && p.years !== 0 && p.status !== 'TAXI_SQUAD' && !p.contract_unknown) ? null : s.cap_total_dollars + adjustmentTotal,
        players: t.players.map((p) => ({ id: p.id, name: p.name, position: p.position, nflTeam: p.nfl_team || null, status: p.status, salary: p.salary, years: p.years, type: p.type || null, terms: termsOf(p.special) })) };
    }) };
  }
  function contractsOf(r) {
    const src = rawPlayers(r);
    return { salaryCap: r.model.capLimit, teams: r.model.teams.map((t) => {
      const has = listed(r, t.id); const b = t.cap && has ? U.adjust.capBreakdown(t, t.cap) : null;
      return { id: t.id, name: t.name || null, salaryTotal: b ? b.capCharge : null, salariesAgree: b ? b.ok : null, salariesMissing: b ? b.missing : null,
        players: has ? t.players.map((p) => { const s = src.get(p.id) || {}; const y = known(s.years);
          return { id: p.id, name: p.name, position: p.pos, status: p.status, salary: p.salary, years: y, aav: p.aav, type: p.type || null, terms: termsOf(p.special),
            byYear: y == null ? null : U.contract.schedule(p, r.model.season).rows.map((x) => ({ season: x.year, amount: x.amount })) }; }) : null };
    }) };
  }
  const rowsOf = (a) => a.items.map((i) => ({ kind: i.category, amount: i.amount, season: i.season, playerId: i.playerId || null, playerName: i.playerName || null, cutDate: i.cutDate || null }));
  function adjustmentsOf(r) {
    return { season: r.model.season, teams: r.model.teams.map((t) => {
      const a = t.adjust;
      // the amount in force is the league's own total; the rows explain it, and say so when they don't add up to it
      return !a || a.unavailable ? { id: t.id, total: t.cap ? t.cap.adjTotal : null, rows: null, unread: null, agrees: false }
        : { id: t.id, total: t.cap ? t.cap.adjTotal : null, rows: rowsOf(a), unread: a.unverified, agrees: a.reconciled === true };
    }) };
  }

  // ---- everything else ----
  const wk = async (args) => { if (args.week == null && !raw.model) await loadCore(); const w = known(args.week ?? raw.week); return w && w >= 1 && w <= 18 && Number.isInteger(w) ? w : null; };
  const noWeek = { state: 'error', error: 'Lineup week unknown' }; const noPlayer = { state: 'error', error: 'No player' };
  // One plain read by the phone loader's own address and its own checks, for answers the loader itself would cut down. 404 is "not available", not an error.
  const plainRead = (address, arg, label) => { const u = loader.urls[address]; return loader.get(typeof u === 'function' ? u(arg) : u, label).then((data) => ({ state: 'ok', data, at: now() }), (e) => ({ state: /^HTTP 404$/.test(e?.message) ? 'absent' : 'error', error: e?.message })); };
  const own = (name, { playerId, season } = {}, asked = false) => phone.answers.ask(name, { playerId, season }, { force: asked });
  const RUN = {
    // the signed-in owner's own team only: what is already charged to next season's cap, by name
    nextSeason: async (args, force, asked) => shaped(await own('nextSeason', {}, asked), (d) => ({ franchiseId: d.franchiseId, season: d.next, teams: [{ id: d.franchiseId, total: d.total, complete: d.complete, waiting: d.waiting.length, unpriced: d.waiting.filter((r) => r.amount === null).map((r) => r.label).filter(Boolean), held: d.waiting.filter((r) => r.amount !== null),
      rows: d.rows.map((r) => ({ kind: /^Drop/.test(r.kind) ? 'Cut Penalty' : /fine/i.test(r.kind) ? 'FA Auction Fine' : 'Other', amount: r.amount, playerId: r.playerId, playerName: /^Drop/.test(r.kind) ? r.label || null : null, label: r.label, date: r.date, open: r.open, nth: Number(/offense (\d+)$/.exec(r.label)?.[1]) || null })) }] })),
    // who is under a tag's limits: every team's, and nobody has to be signed in. The same answer read again is the same object, so a page has nothing to draw again
    tagLocks: async () => { let r; try { r = await phone.read('/api/tag-locks', { YEAR: phone.cfg.season }); } catch { return { state: 'error', error: 'No answer' }; }
      if (r.status !== 200) return { state: r.status === 404 || phone.notOffered('/api/tag-locks') ? 'absent' : 'error', error: `HTTP ${r.status}` };
      return shaped({ state: 'ok', data: r.body }, (b) => { const d = readTagLocks(b, phone.cfg.season), had = kept.get('tagLocks')?.data; return JSON.stringify(had) === JSON.stringify(d) ? had : d; }); },
    // whether a team may cut now: the server's one answer, for everyone, nobody signed in. 404: a server without the rule, which decides for itself.
    cutWindow: async () => { let r; try { r = await phone.read('/api/cut-window'); } catch { return { state: 'error', error: 'No answer' }; }
      if (r.status !== 200) return { state: r.status === 404 || phone.notOffered('/api/cut-window') ? 'absent' : 'error', error: `HTTP ${r.status}` };
      return shaped({ state: 'ok', data: r.body }, (b) => { const d = readCutWindow(b), had = kept.get('cutWindow')?.data; return JSON.stringify(had) === JSON.stringify(d) ? had : d; }); },
    cutPrices: (args, force, asked) => own('cutPrices', {}, asked),
    // the contract text and the names in it stay behind; the pages get numbers
    extensionTerms: async (args, force, asked) => (args.playerId == null ? noPlayer : shaped(await own('extension', args, asked), ({ options, run, ...d }) => ({ ...d, asked: !!run }))),
    midYear: async (args, force, asked) => shaped(await own('midYear', args, asked), ({ player, ...d }) => { if (!player) return { ...d, player }; const { options, run, ...p } = player; return { ...d, player: { ...p, asked: !!run } }; }),
    restructures: (args, force, asked) => own('restructures', {}, asked),
    deadlines: (args, force, asked) => own('deadlines', {}, asked),
    lineupRulings: (args, force, asked) => own('lineupRulings', {}, asked),
    taxiCallups: (args, force, asked) => own('taxiCallups', {}, asked),
    // the league's record of contract moves this season, every team's
    contractLog: async (args, force, asked) => shaped(await own('contractLog', { season: args?.season ?? null }, asked), (d) => ({ ...d, readAt: now() })),
    schedule: async (args, force) => shaped(await loader.loadFantasySchedule(force), (d) => ({ weeks: Object.keys(d.byWeek).map(Number).sort((a, b) => a - b).map((w) => ({ week: w, games: d.byWeek[w].map((g) => g.map(pad4)) })) })),
    scores: async (args, force) => { const w = await wk(args); return w ? shaped(await loader.loadWeekly(w, force), (d) => scoresOf(d, w)) : noWeek; },
    laterLineups: async (args, force) => { const w = await wk(args); return w ? shaped(await loader.loadWeekly(w, force), (d) => laterOf(d, w)) : noWeek; },
    liveScores: async (args) => { const w = await wk(args); if (!w) return noWeek; const r = await U.submit.trades.liveScoring(phone.cfg, w); return r.ok ? shaped({ state: 'ok', data: r.body }, (d) => liveOf(d, w)) : { state: 'error', error: `HTTP ${r.status}` }; },
    games: async (args, force) => { const w = await wk(args); return w ? shaped(await loader.loadMatchups(w, force), (d) => (Object.keys(d.games).length ? { week: d.week, teams: d.games, lastCompleteWeek: d.lastComplete } : null)) : noWeek; },
    // What surrounds one week's NFL games, from the same answer as their kickoffs: the point spread and game total, and the forecast. Context, never a projection.
    gameNotes: async (args) => { const w = await wk(args); return w ? shaped(await plainRead('matchups', w, 'NFL game notes'), (d) => gameNotes(d, w)) : noWeek; },
    // MFL's projections for one week: { playerId: points }. A player it leaves out has none, which is not a zero.
    projections: async (args, force) => { const w = await wk(args); if (!w) return noWeek; return shaped(await loader.weekProjections(w, force), (d) => (Object.keys(d.all ?? {}).length ? { week: w, players: d.all } : null)); },
    // Every player's score for one week, on a UPS roster or not.
    allScores: async (args, force) => { const w = await wk(args); if (!w) return noWeek; return shaped(await loader.loadScores(w, force), (d) => (d.week === w && Object.keys(d.scores).length >= 500 && Object.values(d.scores).every(Number.isFinite) ? { week: w, players: d.scores } : null)); },
    standings: async (args, force) => shaped(await loader.loadStandings(force), (d) => (d.rows.length ? plain(d) : null)),
    players: async (args, force) => shaped(await loader.loadPlayers(force), (d) => d),
    // The league server says which season is open; nothing is worked out from the date. Only when it is the one after this copy's are that season's own lists asked
    // for, all together, and only the overlay decides whether they prove anything. books: null when they can't be read, never an empty league.
    newSeason: async () => {
      const said = await phone.read('/api/active-season'), active = said?.status === 200 ? activeSeasonOf(said.body) : null, own = Number(phone.cfg.season);
      if (active === null) return said?.status === 404 || phone.notOffered('/api/active-season') ? { state: 'absent', error: 'HTTP 404' } : { state: 'error', error: said ? `HTTP ${said.status}` : 'No answer' };
      if (active === own) return { state: 'ok', data: { active, books: null, moves: null }, at: now() };
      if (active !== own + 1) return { state: 'error', error: 'Unexpected answer' };
      const ask = (type) => phone.read('/api/mfl-export', { TYPE: type, YEAR: String(active), JSON: 1 }).then((r) => (r.status === 200 && r.body && !r.body.error ? r.body : null), () => null);
      const [league, rosters, players, adjustments, moves, draft] = await Promise.all(['league', 'rosters', 'players', 'salaryAdjustments', 'transactions', 'draftResults'].map(ask));
      const built = buildRoster({ league, rosters, players, adjustments, byes: null, season: active, at: new Date(now()).toISOString() });
      return { state: 'ok', data: { active, books: built && newBooks(built), moves: moves && Object.hasOwn(moves, 'transactions') ? arr(moves.transactions?.transaction).map(plain) : null,
        draft: draft && Object.hasOwn(draft, 'draftResults') ? arr(draft.draftResults?.draftUnit).flatMap((u) => arr(u?.draftPick)).map((p) => ({ round: text(p.round), pick: text(p.pick), franchise: pad4(p.franchise), player: text(p.player), timestamp: text(p.timestamp) })) : null }, at: now() };
    },
    transactions: async (args, force) => shaped(await loader.loadTransactions(force), (d) => ({ rows: arr(d.transactions.transaction).map(plain) })),
    // the owner's own waiver bids, as MFL holds them; null is "couldn't be read", an empty list is "none"
    myBids: async () => { if (!U.submit.token()) return { state: 'error', error: 'signed out' }; const r = await U.submit.waivers.pending(phone.cfg); return r.ok ? shaped({ state: 'ok', data: r.body }, (d) => { const g = U.market.pendRounds(d); return g && { groups: g }; }) : { state: 'error', error: `HTTP ${r.status}` }; },
    // Every team's trade block from MFL, with the league's own notes beside the names. Without the notes the block still shows, and says so.
    tradeBlock: async () => {
      const bait = await phone.read('/api/mfl-export', { TYPE: 'tradeBait', YEAR: phone.cfg.season, JSON: 1 }).catch(() => null); if (bait?.status !== 200) return { state: 'error', error: bait ? `HTTP ${bait.status}` : 'No answer' };
      const notes = await phone.read('/api/trade-bait-notes', { year: phone.cfg.season }).catch(() => null);
      return shaped({ state: 'ok', data: bait.body }, (d) => blockFrom(d, notes?.status === 200 ? notes.body : null, Number(phone.cfg.season)));
    },
    threeTeam: (args, force, asked) => own('threeTeam', {}, asked),
    // the offers waiting on this owner and the ones they made. Whose they are comes from the sign-in, never from the page.
    myOffers: async (args, force, asked) => shaped(await own('tradeOffers', {}, asked), (d) => offersOf(d, d.franchiseId)),
    // what the league says can be done with each free agent right now, by the phone's own rule. Never worked out from the clock.
    addsNow: async (args, force, asked) => {
      const said = await own('waivers', {}, asked); if (said.state !== 'ok') return said;
      const [fa, names] = await Promise.all([U.submit.waivers.freeAgents(phone.cfg), loader.loadPlayers()]);
      if (!fa.ok || !fa.body) return { state: 'error', error: fa.ok ? 'Unexpected answer' : `HTTP ${fa.status}` }; if (names.state !== 'ok') return names;
      return shaped(said, (d) => {
        const free = U.market.faIds(fa.body); if (!Object.keys(free).length) return null;
        const S = { model: null, intel: { players: names }, mk: { ...U.market.fresh(), ...waiversFrom(d, true), fa: { state: 'ok', data: free } } };   // bids on: a review may start; sending asks again
        const each = Object.keys(free).map((id) => [id, U.market.action(S, id)]), players = Object.fromEntries(each.filter(([, a]) => a.kind === 'add' || a.kind === 'bid').map(([id, a]) => [id, a.kind]));
        // everyone else, with the league's reason: locked for now, or not something the league can say
        const others = Object.fromEntries(each.filter(([id]) => !players[id]).map(([id, a]) => [id, { sure: !/confirm|Checking|Updating/i.test(a.badge), why: text(a.why).replace(/'/g, '’') }]));
        return { franchiseId: d.franchiseId, window: d.mode, closes: d.closes, nextRun: d.nextRun, nextRunAt: d.nextRunAt, limits: d.limits, unsure: !d.sure && !Object.keys(players).length, players, others };
      });
    },
    // MFL's own page for one player. plain() keeps his details and drops anything about an owner.
    playerBio: async (args, force) => (args.playerId == null ? noPlayer : shaped(await loader.loadBio(args.playerId, force), (d) => ({ ...plain(d), twitter_username: d.twitter_username ?? null }))),
    // The same details for up to 80 players at once, so a table can show ages: { players: { id: row } }. ids: '1,2,3'.
    playerBios: async (args) => (!/^\d+(,\d+){0,79}$/.test(args.ids ?? '') ? noPlayer : shaped(await plainRead('bio', args.ids, 'player details'), (d) => ({ players: Object.fromEntries(arr(d.players?.player).map((p) => [String(p.id), plain(p)])) }))),
    // Every finished season on record, both ranks as stored. A rank that is still being checked is left out.
    playerSeasons: async (args) => { const id = known(args.playerId); if (id === null) return noPlayer;
      return shaped(await plainRead('seasons', id, 'past seasons'), (d) => (d.ok !== true || Number(d.mfl_id) !== id ? null : { through: known(d.loaded_through), seasons: arr(d.seasons).map((r) => {
        const held = arr(r.rank_pending?.fields), rank = (k) => { const v = known(r[k]); return held.includes(k) || v === null || v < 1 ? null : v; };
        return { season: known(r.season), games: known(r.games_played), points: known(r.points_total), pointsRank: rank('pos_rank'), averageRank: rank('pos_ppg_rank'), pending: held.length > 0 };
      }).filter((r) => r.season).sort((a, b) => b.season - a.season) })); },
    // Contracts from earlier seasons, and the NFL team's depth chart. The site's door passes only the parts of the first that contractsFrom reads.
    // the league's own small answer with a sign-in, once its server has it; otherwise the older one, which anyone can read
    pastContracts: async (args, force, asked) => { if (!/^\d{1,9}$/.test(args.playerId ?? '')) return noPlayer; const fits = (d) => contractsFrom(d, args.playerId, Number(phone.cfg.season));
      await phone.settle(); if (U.submit.token()) { const mine = shaped(await own('pastContracts', args, asked), fits); if (mine.state === 'ok') return mine; }
      const r = await phone.read('/api/player-bundle', { pid: args.playerId }).catch(() => null);
      return r?.status === 200 ? shaped({ state: 'ok', data: r.body }, fits) : { state: 'error', error: r ? `HTTP ${r.status}` : 'No answer' }; },
    nflDepth: async (args, force) => (/^[A-Z]{2,3}$/.test(args.team ?? '') ? shaped(await loader.loadNflDepth(args.team, force), (d) => depthFrom(d, args.team)) : noPlayer),   // by the loader's own address: the door refuses this one with a league number in it
    nflDepthAll: async (args, force) => shaped(await loader.loadNflDepth('ALL', force), (d) => (d?.ok === true && d.teams ? { ok: true, at: Number.isFinite(Date.parse(d.fetched_at)) ? Date.parse(d.fetched_at) : null, teams: d.teams } : null)),   // every team's, for Home's own list
    // ESPN's NFL games for one week, and one game's box score.
    nflBoard: async (args, force) => { const w = await wk(args); return w ? shaped(await loader.loadNflBoard(w, force), (d) => boardFrom(d, { season: Number(phone.cfg.season), week: w })) : noWeek; },
    nflGame: async (args, force) => (/^\d{6,12}$/.test(args.event ?? '') ? shaped(await loader.loadNflGame(args.event, force), (d) => boxFrom(d, { season: Number(phone.cfg.season), event: args.event })) : { state: 'error', error: 'No game' }),
    // Off until news_switch.js says otherwise: nothing is asked.
    nflNews: async (args, force) => (!PLAYER_NEWS_ON ? { state: 'absent' } : !/^[A-Z]{2,3}$/.test(args.team ?? '') ? noPlayer : shaped(await loader.loadNflNews(args.team, force), (d) => newsFrom(d, args.team))),
    // MFL's own report of how one player's points were earned in one week of this season. Asked for one player, when an owner opens it.
    pointsEarned: async (args) => { if (!/^\d{1,9}$/.test(args.playerId ?? '') || !Number.isInteger(args.week) || args.week < 1 || args.week > 18) return noPlayer; const r = await phone.read('/api/mfl-detailed', { YEAR: phone.cfg.season, P: args.playerId, W: args.week }).catch(() => null);
      return r?.status === 200 ? shaped({ state: 'ok', data: r.body }, (d) => pointsFrom(d, { playerId: args.playerId, week: args.week, season: Number(phone.cfg.season) })) : { state: 'error', error: r ? `HTTP ${r.status}` : 'No answer' }; },
    scoringRules: async (args, force) => shaped(await loader.loadScoringRules(force), (d) => rulesFrom(d, Number(phone.cfg.season))),
    playerBox: async (args, force) => (args.playerId == null ? noPlayer : shaped(await loader.loadWeeklyBox(args.playerId, force), (d) => ({ through: known(d.box_through_week), weeks: d.weeks.map((w) => ({ week: known(w.week), box: w.box ?? null })) }))),
    // Season sums for every player at one position, through one week: { players: [{ mfl_id, games, s }] }.
    positionPool: async (args, force) => { if (!STAT_GROUPS.includes(args.group) || !Number.isInteger(args.through)) return { state: 'error', error: 'No position' };
      return shaped(await loader.positionSeasonStats(phone.cfg.season, args.through, args.group, force), (d) => ({ through: args.through, group: args.group, builtAt: text(d.built_utc) || null, players: d.players.map((p) => ({ mfl_id: String(p.mfl_id), games: known(p.games), s: p.s ?? {} })) })); },
    nflGames: async () => shaped(await plainRead('fullSchedule', null, 'NFL schedule, all weeks'), seasonGames),
    allowed: async (args) => { const w = await wk(args); return w ? shaped(await plainRead('matchups', w, 'points allowed'), pointsAllowed) : noWeek; },
    injuries: async (args, force) => shaped(await loader.loadStatus(force), (d) => ({ players: d.players })),
  };
  /** What is being traded, with whom, when, and the note written with it. No names. listed: MFL has it, so it can be answered. */
  function offersOf(d, fid) {
    const side = (all) => { const known = all.filter((t) => /^(?:P_\d+|\d+|BB_\d+|DP_\d_\d{1,2}|FP_\d{4}_\d{4}_\d)$/.test(t)); return { known, unread: all.length - known.length }; };   // MFL's own tokens, nothing else
    const row = (raw, incoming) => {
      const x = U.trades.offerSides({}, raw, fid); const [from, to] = [pad4(raw.from_franchise_id), pad4(raw.to_franchise_id)];
      if (from === to || (raw.listed && !x.tid) || (incoming ? to : from) !== fid) return null;
      const give = side(x.give), get = side(x.get); const at = Date.parse(text(raw.created_at));
      return { id: raw.listed ? x.tid : null, incoming, team: x.other, give: give.known, get: get.known, unread: give.unread + get.unread, at: Number.isFinite(at) ? at : null, note: text(raw.message) };
    };
    const offers = [...d.incoming.map((o) => row(o, true)), ...d.outgoing.map((o) => row(o, false))];
    return { offers: offers.filter(Boolean), unread: offers.filter((o) => !o).length };
  }
  function scoresOf(d, w) {
    const W = d.weeklyResults; if (known(W.week) !== null && known(W.week) !== w) return null;
    const side = (f) => {
      const ps = arr(f.player); const any = ps.some((p) => known(p.score) !== null); const n = known(f.score);
      return { id: pad4(f.id), score: n === 0 && !any ? null : n, result: text(f.result) || null, starters: f.starters || ps.length ? ps.filter((p) => p.status === 'starter').map((p) => ({ id: String(p.id), score: known(p.score) })) : null,
        players: f.starters || ps.length ? ps.map((p) => ({ id: String(p.id), score: known(p.score), status: p.status })) : null };
    };
    const games = arr(W.matchup).map((m) => arr(m.franchise).map(side)); const alone = arr(W.franchise).map(side);
    return games.length || alone.length ? { week: w, games, withoutOpponent: alone } : null;
  }
  function liveOf(d, w) {
    const L = d && d.liveScoring; if (!L || (known(L.week) !== null && known(L.week) !== w)) return null;
    const side = (f) => {
      const ps = arr(f.players && f.players.player); const n = known(f.score); const left = known(f.gameSecondsRemaining);
      const begun = (n !== null && n !== 0) || ps.some((p) => { const s = known(p.gameSecondsRemaining); return s !== null && s < 3600; });
      // each player as MFL sent him; what his clock means is decided in live_points.js, beside this week's NFL games
      const players = ps.map((p) => ({ id: String(p.id), starter: p.status === 'starter', points: known(p.score), secondsLeft: known(p.gameSecondsRemaining) }));
      return { id: pad4(f.id), started: begun, score: begun ? n : null, secondsLeft: left, playing: known(f.playersCurrentlyPlaying), toPlay: known(f.playersYetToPlay), players: players.length ? players : null };
    };
    const games = arr(L.matchup).map((m) => arr(m.franchise).map(side));
    return games.length || arr(L.franchise).length ? { week: w, games, withoutOpponent: arr(L.franchise).map(side) } : null;
  }

  /** Reads `name`; the answer is its snapshot. Asking again while it is out joins the same question. force: ask now, whatever its age. */
  function load(name, args = {}, { force = false } = {}) {
    const s = snapshot(name, args);
    if (!phone.connected) return Promise.resolve(s);
    if (s.state === 'ready' && !force) return Promise.resolve(s);
    if (PERSONAL.includes(name) && !U.submit.token()) return phone.standing() === 'checking' ? phone.settle().then(() => (U.submit.token() ? load(name, args, { force }) : snapshot(name, args))) : Promise.resolve(s);   // whose it is comes first
    if (CORE.includes(name)) return loadCore().then(() => snapshot(name, args));
    const k = key(name, args); const r = kept.get(k) || {};   // (an earlier owner's own answers were dropped by snapshot() above)
    if (r.promise) return r.promise;
    const run = settle(RUN[name](args, force || !!r.data || !!r.failed, force)).then((res) => { if (kept.get(k)?.promise !== run) return snapshot(name, args); keep(k, res); kept.get(k).promise = null; tell(name, args); return snapshot(name, args); });
    kept.set(k, { ...r, loading: true, promise: run, ...(PERSONAL.includes(name) ? { who: U.submit.token() } : {}) }); tell(name, args);
    return run;
  }

  return Object.freeze({
    load, snapshot, subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    /** After anything was sent: what is held may no longer be true, so the next use asks again and nothing old is treated as ready. */
    invalidate: () => { coreGen++; core = null; for (const [k, r] of [...kept]) if ([...CORE, 'transactions', 'laterLineups', 'tradeBlock', 'tagLocks', 'cutWindow', ...PERSONAL].includes(k.split(':')[0])) kept.set(k, { ...r, outdated: true, loading: false, promise: null }); },
    /** For src/live/actions.js only: the phone's own model of the last roster read. */
    /** The league's own adjustment entries from the last roster read, for parseTeamRows() in src/data/cap_adjustments.js, which knows the reviewed names.
     *  null before a read; a team's rows are null when its entries didn't load. `explanation` is for matching only and is never drawn. */
    adjustmentRows: () => (!raw.roster ? null : raw.roster.teams.map((t) => {
      const rows = t.summary && t.summary.salary_adjustment_raw_rows; const franchiseId = pad4(t.franchise_id);
      return { franchiseId, rows: Array.isArray(rows) ? rows.map((r) => ({ amount: r.amount, franchise_id: pad4(r.franchise_id), explanation: text(r.explanation), posted: text(r.timestamp) })) : null };
    })),
    forActions: () => ({ model: raw.model, week: raw.week, later: raw.later === true, weekly: raw.weekly, leagueKnown: !!raw.league, readAt: raw.at == null ? null : onLeagueClock(raw.at) }),
  });
}
