// Puts the league's current answers into the data the pages read. Each part is all or nothing: when an answer is missing, incomplete or doesn't add up,
// the earlier copy stays, with its own date, and `live` says which parts are current. Nothing is ever guessed or filled with zero.
import { parseTeamRows } from '../data/cap_adjustments.js';
import { parseContract } from '../data/contract_text.js';
import { etDay } from './when.js';

const STATUS = { active: 'ROSTER', ir: 'INJURED_RESERVE', taxi: 'TAXI_SQUAD' };
const INJURY = { Questionable: 'Questionable', Doubtful: 'Doubtful', Out: 'Out', IR: 'IR', 'IR-R': 'IR-R', 'IR-PUP': 'IR-PUP', 'IR-NFI': 'IR-NFI', SUSPENDED: 'Suspended', HOLDOUT: 'Holdout', RETIRED: 'RETIRED' };
class Refused extends Error {}
const need = (ok, why) => { if (!ok) throw new Refused(why); };
const sum = (list) => list.reduce((a, b) => a + b, 0);

/** Rosters and contracts belong together: a player can't be on one team's roster and another's books. */
function teamsPart(s, rosters, contracts) {
  const ids = s.rows.map((r) => r.franchiseId).slice().sort();
  const same = (list) => list.length === 12 && list.map((t) => t.id).sort().join() === ids.join();
  need(same(rosters.data.teams) && same(contracts.data.teams), 'team coverage');
  need(contracts.data.salaryCap === s.contracts.summaries[0].capSetting, 'cap limit');
  const before = new Map(s.rosters.rows.map((r) => [r.playerId, r])), day = etDay(rosters.readAt), seen = new Set();
  const people = [], deals = [], summaries = [], unread = [];
  for (const t of rosters.data.teams) {
    const books = contracts.data.teams.find((x) => x.id === t.id);
    need(Array.isArray(t.players) && t.players.length && Array.isArray(books.players), 'team books');
    const total = books.salariesAgree === true && books.salariesMissing === 0 && Number.isSafeInteger(books.salaryTotal) ? books.salaryTotal : null;
    const deal = new Map(books.players.map((p) => [p.id, p])), own = [];
    need(deal.size === t.players.length, 'contract coverage');
    for (const p of t.players) {
      const c = deal.get(p.id), was = before.get(p.id), rosterStatus = STATUS[p.status];
      need(c && rosterStatus && !seen.has(p.id) && p.name, 'player row'); seen.add(p.id);
      people.push({ franchiseId: t.id, playerId: p.id, name: was?.name ?? p.name, position: was?.position ?? p.position, nflTeam: p.nflTeam ?? was?.nflTeam ?? null, rosterStatus });
      // MFL leaves a contract blank for a while after an add. That one player shows no contract; everyone else still updates.
      try { own.push({ playerId: p.id, franchiseId: t.id, rosterStatus, ...parseContract({ salary: c.salary, contractYear: c.years, contractStatus: c.type, contractInfo: c.terms ?? '' }, s.season) }); } catch { unread.push({ playerId: p.id, franchiseId: t.id, rosterStatus }); }
    }
    const subtotals = Object.values(STATUS).map((status) => ({ status, amounts: [0, 1, 2].map((i) => sum(own.filter((r) => r.rosterStatus === status).map((r) => (i < r.remainingYears ? r.salarySchedule[i] : 0)))) }));
    const limit = contracts.data.salaryCap;
    summaries.push({ franchiseId: t.id, reportedSalary: total, capSetting: limit, reportedDifference: total === null ? null : limit - total, subtotals, gross: [0, 1, 2].map((i) => sum(subtotals.map((x) => x.amounts[i]))), operativeRoom: null });
    deals.push(...own);
  }
  // most of the league can't change hands between two reads; a roster file that is far off is a bad answer, not news
  need(unread.length <= 12 && summaries.filter((x) => x.reportedSalary === null).length <= 3, 'contracts');
  need(Math.abs(people.length - s.rosters.rows.length) <= 60, 'player count');
  const order = (a, b) => a.franchiseId.localeCompare(b.franchiseId) || a.name.localeCompare(b.name) || a.playerId.localeCompare(b.playerId);
  summaries.sort((a, b) => a.franchiseId.localeCompare(b.franchiseId));
  // who starts this week, for the teams MFL has a lineup from
  const liveLineups = { week: rosters.data.week ?? null, readAt: rosters.readAt, rows: rosters.data.teams.filter((t) => Array.isArray(t.starters) && t.starters.length).map((t) => ({ franchiseId: t.id, starters: t.starters.slice() })) };
  return { liveLineups, rosters: { ...s.rosters, snapshotDate: day, week: rosters.data.week ?? s.rosters.week, rows: people.sort(order) }, contracts: { ...s.contracts, snapshotDate: day, rows: deals, summaries, unread }, market: freeAgents(s, seen, before, day) };
}
/** Free agents: the earlier list, less anyone now on a roster, plus anyone just dropped. */
function freeAgents(s, rostered, before, day) {
  if (!s.market) return s.market;
  const kept = s.market.rows.filter((r) => !rostered.has(r.playerId)), listed = new Set(kept.map((r) => r.playerId));
  const scores = new Map((s.playerScores?.rows || []).map((r) => [r.playerId, r]));
  const dropped = [...before.values()].filter((r) => !rostered.has(r.playerId) && !listed.has(r.playerId)).map((r) => {
    const own = scores.get(r.playerId), last = (own?.weeks || []).slice(-4).filter((v) => v !== null);
    return { playerId: r.playerId, name: r.name, position: r.position, nameSource: 'MFL rosters', locked: true, scoredWeeks: own ? own.scoredWeeks : 0, ppg: own?.ppg ?? null, recentWeeks: last.length, recentPPG: last.length ? sum(last) / last.length : null };
  });
  return { ...s.market, snapshotDate: day, rows: [...kept, ...dropped], identified: s.market.identified === undefined ? undefined : [...kept, ...dropped].filter((r) => r.name).length };
}
function injuriesPart(s, read, rosterRows) {
  const all = read.data.players, earlier = new Map((s.injuries?.rows || []).map((r) => [r.playerId, r])), rows = [];
  need(all && Object.keys(all).length >= 100, 'injury coverage');
  for (const p of rosterRows) {
    const v = all[p.playerId], said = v?.mfl?.status || v?.roster?.status; if (!said) continue;
    const status = INJURY[said]; if (!status) continue;   // practice-squad and similar roster words are not injuries
    const was = earlier.get(p.playerId), detail = v.mfl?.details || v.report?.injury || (was?.status === status ? was.detail : null) || null;
    rows.push({ playerId: p.playerId, status, detail, expectedReturn: was && was.status === status && was.detail === detail ? was.expectedReturn : null });
  }
  return { ...s.injuries, snapshotDate: etDay(read.readAt), rows: rows.sort((a, b) => Number(a.playerId) - Number(b.playerId)) };
}
/** Itemized cap adjustments, only when they add up to the live total; otherwise the page shows the total without the list.
 *  raw: the league's own entries (reads.adjustmentRows()). A name comes from the entry's player ID or the reviewed list, never from its text. */
function adjustmentsPart(s, read, contracts, raw) {
  need(Array.isArray(raw), 'adjustment entries');
  need(read.data.teams.every((t) => Number.isSafeInteger(t.total)), 'adjustment totals');
  const names = new Map([...(s.transactions?.players ?? []), ...(s.market?.rows ?? []), ...s.rosters.rows].filter((r) => r.name).map((r) => [String(r.playerId), r.name]));
  const books = new Set(contracts.summaries.map((c) => c.franchiseId)), teams = [];
  need(read.data.teams.every((t) => books.has(t.id)), 'adjustment teams');
  for (const t of read.data.teams) {
    const p = parseTeamRows(raw.find((x) => x.franchiseId === t.id)?.rows, { fid: t.id, season: s.season, total: t.total, resolveName: (id) => names.get(String(id)) ?? null });
    if (!p.reconciled || p.unverified || p.duplicates) continue;
    teams.push({ franchiseId: t.id, total: p.total, items: p.items.map(({ category, amount, playerId, playerName, posted, cutDate, detail }) => ({ category, amount, playerId, playerName: playerName ? playerName.split(', ').reverse().join(' ') : null, posted: posted ?? null, cutDate, detail })) });
  }
  return { season: s.season, snapshotDate: etDay(read.readAt), teams };
}
/** This week's games as they stand. Scores appear only for a team whose games have started. */
function weekPart(s, read) {
  const week = s.postseason?.currentWeek; need(week && read.data.week === week, 'week');
  const known = new Set(s.rows.map((r) => r.franchiseId));
  need(read.data.games.every((g) => g.length === 2 && g.every((f) => known.has(f.id))), 'games');
  return { week, readAt: read.readAt, teams: read.data.games.flat().map((f) => ({ franchiseId: f.id, started: f.started === true, points: f.started ? f.score : null, playing: f.playing, toPlay: f.toPlay })) };
}

/** overlay(snapshot, reads) → a NEW snapshot. reads: { rosters, contracts, injuries, adjustments, liveScores }, each a snapshot from src/live/reads.js. */
export function overlay(snapshot, reads, { adjustmentRows = null } = {}) {
  let next = { ...snapshot }; const live = {}, kept = {};
  const use = (name, needs, make) => {
    const parts = needs.map((n) => reads[n]);
    if (parts.some((r) => !r || r.state !== 'ready' || !r.data)) { kept[name] = 'not read'; return; }
    try { next = { ...next, ...make(...parts) }; live[name] = Math.min(...parts.map((r) => r.readAt)); } catch (e) { kept[name] = e instanceof Refused ? e.message : 'unreadable'; }
  };
  use('teams', ['rosters', 'contracts'], (r, c) => teamsPart(next, r, c));
  use('injuries', ['injuries'], (r) => ({ injuries: injuriesPart(next, r, next.rosters.rows) }));
  if (live.teams) { next = { ...next, adjustments: undefined }; use('adjustments', ['adjustments'], (r) => ({ adjustments: adjustmentsPart(next, r, next.contracts, adjustmentRows) })); }
  use('week', ['liveScores'], (r) => ({ liveWeek: weekPart(next, r) }));
  return Object.freeze({ ...next, live: Object.freeze(live), notUpdated: Object.freeze(kept) });
}
