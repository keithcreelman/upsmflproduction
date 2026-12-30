// Puts the league's current answers into the data the pages read. Each part is all or nothing: when an answer is missing, incomplete or doesn't add up,
// the earlier copy stays, with its own date: `live` holds the time each part was read and `notUpdated` names the parts this update couldn't use. Nothing is ever guessed or filled with zero.
import { parseTeamRows, classify } from '../data/cap_adjustments.js';
import { parseContract } from '../data/contract_text.js';
import { moveOf, REF } from '../data/transaction_rows.js';
import { checkRollover } from '../data/league_season.js';
import { chargesDue } from '../data/cap_season.js';
import { etDay } from './when.js';
import { nflTeam } from '../format/index.js';
import { liveLine } from './live_points.js';
import { listingOf } from './listing.js';
import { bothSides, bracketGame, bracketGames, currentWeek, hasSchedule, isFinal, lastFinalWeek, lastRegular, lineupsOf, openWeek, scheduledGames, seasonRows } from '../components/league/season_model.js';

const STATUS = { active: 'ROSTER', ir: 'INJURED_RESERVE', taxi: 'TAXI_SQUAD' };
const INJURY = new Set(['Questionable', 'Doubtful', 'Out', 'IR', 'IR-R', 'IR-PUP', 'IR-NFI', 'Suspended', 'Holdout', 'RETIRED']);
class Refused extends Error {}
const need = (ok, why) => { if (!ok) throw new Refused(why); };
const sum = (list) => list.reduce((a, b) => a + b, 0);

/** Rosters and contracts belong together: a player can't be on one team's roster and another's books.
 *  ended: once the league year has turned, the players whose contract ended with it. MFL may still list them; they have no contract, which is not the same as one nobody can read. */
function teamsPart(s, rosters, contracts, adjustments, ended = null, held = 0, disputed = 0) {
  const ids = s.rows.map((r) => r.franchiseId).slice().sort();
  const same = (list) => list.length === 12 && list.map((t) => t.id).sort().join() === ids.join();
  need(same(rosters.data.teams) && same(contracts.data.teams), 'team coverage');
  need(contracts.data.salaryCap === s.contracts.summaries[0].capSetting, 'cap limit');
  const before = new Map(s.rosters.rows.map((r) => [r.playerId, r])), day = etDay(rosters.readAt), seen = new Set();
  // When the adjustments didn't load at all, no team's cap total can be known. The teams still update, with that total unknown. When they did load, totals must add up.
  const noAdjustments = !adjustments.data.teams?.length || adjustments.data.teams.every((t) => t.total === null && t.rows === null); let blankSalaries = 0;
  const people = [], deals = [], summaries = [], unread = [], byes = {};
  for (const t of rosters.data.teams) {
    const books = contracts.data.teams.find((x) => x.id === t.id);
    need(Array.isArray(t.players) && t.players.length && Array.isArray(books.players), 'team books');
    const total = books.salariesAgree === true && books.salariesMissing === 0 && Number.isSafeInteger(books.salaryTotal) ? books.salaryTotal : null;
    if (books.salariesMissing !== 0) blankSalaries++;
    const deal = new Map(books.players.map((p) => [p.id, p])), own = [];
    need(deal.size === t.players.length, 'contract coverage');
    for (const p of t.players) {
      const c = deal.get(p.id), was = before.get(p.id), rosterStatus = STATUS[p.status];
      need(c && rosterStatus && !seen.has(p.id) && p.name, 'player row'); seen.add(p.id);
      people.push({ franchiseId: t.id, playerId: p.id, name: was?.name ?? p.name, position: was?.position ?? p.position, nflTeam: p.nflTeam ?? was?.nflTeam ?? null, rosterStatus });
      if (p.nflTeam && p.nflTeam !== 'FA' && Number.isInteger(p.bye)) byes[nflTeam(p.nflTeam)] = p.bye;
      if (ended?.has(p.id)) continue;
      // MFL leaves a contract blank for a while after an add. That one player shows no contract; everyone else still updates.
      try { own.push({ playerId: p.id, franchiseId: t.id, rosterStatus, ...parseContract({ salary: c.salary, contractYear: c.years, contractStatus: c.type, contractInfo: c.terms ?? '' }, s.season) }); } catch { unread.push({ playerId: p.id, franchiseId: t.id, rosterStatus }); }
    }
    const subtotals = Object.values(STATUS).map((status) => ({ status, amounts: [0, 1, 2].map((i) => sum(own.filter((r) => r.rosterStatus === status).map((r) => (i < r.remainingYears ? r.salarySchedule[i] : 0)))) }));
    const limit = contracts.data.salaryCap;
    summaries.push({ franchiseId: t.id, reportedSalary: total, capSetting: limit, reportedDifference: total === null ? null : limit - total, subtotals, gross: [0, 1, 2].map((i) => sum(subtotals.map((x) => x.amounts[i]))), operativeRoom: null });
    deals.push(...own);
  }
  // most of the league can't change hands between two reads; a roster file that is far off is a bad answer, not news
  need(unread.length <= 12 + disputed && (noAdjustments ? blankSalaries : summaries.filter((x) => x.reportedSalary === null).length) <= 3 + held, 'contracts');   // held, disputed: known differences after a turn, not a bad answer
  need(ended || Math.abs(people.length - s.rosters.rows.length) <= 60, 'player count');
  const order = (a, b) => a.franchiseId.localeCompare(b.franchiseId) || a.name.localeCompare(b.name) || a.playerId.localeCompare(b.playerId);
  summaries.sort((a, b) => a.franchiseId.localeCompare(b.franchiseId));
  // who starts this week, for the teams MFL has a lineup from
  const liveLineups = { week: rosters.data.week ?? null, readAt: rosters.readAt, rows: rosters.data.teams.filter((t) => Array.isArray(t.starters) && t.starters.length).map((t) => ({ franchiseId: t.id, starters: t.starters.slice() })) };
  return { liveLineups, rosters: { ...s.rosters, snapshotDate: day, week: Number.isInteger(rosters.data.week) ? rosters.data.week : null, ...(Object.keys(byes).length ? { byes } : {}), rows: people.sort(order) }, contracts: { ...s.contracts, snapshotDate: day, rows: deals, summaries, unread }, market: freeAgents(s, seen, before, day) };
}
/** Free agents: the earlier list, less anyone now on a roster, plus anyone just dropped. */
function freeAgents(s, rostered, before, day) {
  if (!s.market) return s.market;
  const kept = s.market.rows.filter((r) => !rostered.has(r.playerId)), listed = new Set(kept.map((r) => r.playerId));
  const scores = new Map((s.playerScores?.rows || []).map((r) => [r.playerId, r]));
  const dropped = [...before.values()].filter((r) => !rostered.has(r.playerId) && !listed.has(r.playerId)).map((r) => {
    const own = scores.get(r.playerId), last = (own?.weeks || []).slice(-4).filter((v) => v !== null);
    return { playerId: r.playerId, name: r.name, position: r.position, nflTeam: r.nflTeam ?? null, nameSource: 'MFL rosters', locked: true, scoredWeeks: own ? own.scoredWeeks : 0, ppg: own?.ppg ?? null, recentWeeks: last.length, recentPPG: last.length ? sum(last) / last.length : null };
  });
  return { ...s.market, snapshotDate: day, rows: [...kept, ...dropped], identified: s.market.identified === undefined ? undefined : [...kept, ...dropped].filter((r) => r.name).length };
}
/** Everyone the pages list: UPS rosters and UPS free agents. */
function injuriesPart(s, read, people) {
  const all = read.data.players, earlier = new Map((s.injuries?.rows || []).map((r) => [r.playerId, r])), rows = [];
  need(all && Object.keys(all).length >= 100, 'injury coverage');
  for (const p of people) {
    const v = all[p.playerId], own = listingOf(v?.mfl?.status), status = own ?? listingOf(v?.roster?.status); if (!status || (!own && !INJURY.has(status))) continue;   // practice-squad and similar roster words are not injuries; a word on MFL's own injury list always is
    const was = earlier.get(p.playerId), detail = v.mfl?.details || v.report?.injury || (was?.status === status ? was.detail : null) || null;
    rows.push({ playerId: p.playerId, status, detail, expectedReturn: was && was.status === status && was.detail === detail ? was.expectedReturn : null });
  }
  return { ...s.injuries, snapshotDate: etDay(read.readAt), rows: rows.sort((a, b) => Number(a.playerId) - Number(b.playerId)) };
}
/** Itemized cap adjustments, only when they add up to the live total; otherwise the page shows the total without the list.
 *  raw: the league's own entries (reads.adjustmentRows()). A name comes from the entry's player ID or the reviewed list, never from its text. */
function adjustmentsPart(s, read, contracts, raw) {
  need(Array.isArray(raw), 'adjustment entries');
  need(read.data.teams.some((t) => Number.isSafeInteger(t.total)), 'adjustment totals');
  const names = new Map([...(s.transactions?.players ?? []), ...(s.market?.rows ?? []), ...s.rosters.rows].filter((r) => r.name).map((r) => [String(r.playerId), r.name]));
  const books = new Set(contracts.summaries.map((c) => c.franchiseId)), teams = [];
  need(read.data.teams.every((t) => books.has(t.id)), 'adjustment teams');
  for (const t of read.data.teams) {
    if (!Number.isSafeInteger(t.total)) continue;   // one team's total that can't be read holds back that team's list and nobody else's
    const p = parseTeamRows(raw.find((x) => x.franchiseId === t.id)?.rows, { fid: t.id, season: s.season, total: t.total, resolveName: (id) => names.get(String(id)) ?? null });
    if (!p.reconciled || p.unverified || p.duplicates) continue;
    teams.push({ franchiseId: t.id, total: p.total, items: p.items.map(({ category, amount, playerId, playerName, posted, cutDate, detail }) => ({ category, amount, playerId, playerName: playerName ? playerName.split(', ').reverse().join(' ') : null, posted: posted ?? null, cutDate, detail })) });
  }
  return { season: s.season, snapshotDate: etDay(read.readAt), teams };
}
/** Moves made since the saved copy. Proof before anything changes: every saved move is still in MFL's log, and undoing the new ones from the live rosters
 *  gives back exactly the saved rosters. Traded picks move only from the team that held them. */
function movesPart(saved, now, read) {
  const s = saved.transactions; need(s && saved.draft, 'saved moves');
  const ids = new Set(saved.rows.map((r) => r.franchiseId)), dates = saved.calendar.rows.filter((r) => r.season === saved.season && r.basis === 'recorded' && r.end);
  const winKind = (at) => ['freeAgentAuction', 'expiredRookieAuction'].find((k) => dates.some((r) => r.key === k && etDay(at * 1000) >= r.start && etDay(at * 1000) <= r.end)) ?? 'unlisted';
  const rows = [], left = new Map(); let bids = 0, others = 0;
  for (const r of s.rows) if (r.kind !== 'draft') { const k = JSON.stringify(r); left.set(k, left.has(k) ? left.get(k) + 1 : 1); }
  for (const t of read.data.rows) {
    const row = moveOf(t, { ids, season: saved.season, winKind });
    if (row === 'bid') { bids++; continue; }
    if (!row) continue;
    if (row.kind === 'unlisted') { others++; continue; }
    const k = JSON.stringify(row), n = left.get(k);
    if (n) { if (n === 1) left.delete(k); else left.set(k, n - 1); } else rows.push(row);
  }
  need(left.size === 0 && bids >= s.bidsNotListed && others === s.otherAuctionWins, 'earlier moves');
  need(rows.every((r) => r.at >= s.rows[0].at), 'move order');
  const order = rows.map((r, i) => [r, i]).sort((a, b) => b[0].at - a[0].at || a[1] - b[1]).map(([r]) => r);
  const where = new Map(now.rosters.rows.map((p) => [`p${p.playerId}`, { f: p.franchiseId, s: p.rosterStatus }]));
  for (const r of order) {
    const F = r.franchiseId;
    if (r.kind === 'trade') {
      for (const [from, to, refs] of [[F, r.partnerId, r.removed], [r.partnerId, F, r.added]]) for (const ref of refs) if (ref[0] === 'p') { need(where.get(ref)?.f === to, 'a traded player'); where.set(ref, { f: from, s: '?' }); }
    } else if (r.kind === 'ir' || r.kind === 'taxi') {
      const list = r.kind === 'ir' ? 'INJURED_RESERVE' : 'TAXI_SQUAD';
      for (const [refs, after, before] of [[r.removed, 'ROSTER', list], [r.added, list, 'ROSTER']]) for (const ref of refs) { const c = where.get(ref); need(c?.f === F && [after, '?'].includes(c.s), 'a roster status'); where.set(ref, { f: F, s: before }); }
    } else {
      for (const ref of r.added) { need(where.get(ref)?.f === F, 'an added player'); where.delete(ref); }
      for (const ref of r.removed) { need(!where.has(ref), 'a released player'); where.set(ref, { f: F, s: '?' }); }
    }
  }
  need(where.size === saved.rosters.rows.length && saved.rosters.rows.every((p) => { const c = where.get(`p${p.playerId}`); return c?.f === p.franchiseId && (c.s === '?' || c.s === p.rosterStatus); }), 'the rosters before these moves');
  const held = new Map(saved.draft.inventory.map((p) => [`f${p.year}-${p.round}-${p.originalFranchiseId}`, p.holderFranchiseId]));
  for (const r of order.slice().reverse()) if (r.kind === 'trade') for (const [from, to, refs] of [[r.franchiseId, r.partnerId, r.removed], [r.partnerId, r.franchiseId, r.added]]) for (const ref of refs) {
    need(ref[0] !== 'd', 'a pick from a finished draft');
    if (ref[0] === 'f') { need(held.get(ref) === from, 'a traded pick'); held.set(ref, to); }
  }
  const listed = new Set(s.players.map((p) => p.playerId)), names = new Map([...(saved.market?.rows ?? []), ...saved.rosters.rows, ...now.rosters.rows].map((p) => [p.playerId, p]));
  const more = [...new Set(order.flatMap((r) => [...r.added, ...r.removed]).filter((x) => x[0] === 'p').map((x) => x.slice(1)))].filter((id) => !listed.has(id)).map((id) => ({ playerId: id, name: names.get(id)?.name ?? null, position: names.get(id)?.position ?? null }));
  const day = etDay(read.readAt);
  return { transactions: { ...s, snapshotDate: day, bidsNotListed: bids, players: [...s.players, ...more], rows: [...order, ...s.rows] },
    draft: { ...saved.draft, snapshotDate: day, inventory: saved.draft.inventory.map((p) => ({ ...p, holderFranchiseId: held.get(`f${p.year}-${p.round}-${p.originalFranchiseId}`) })) } };
}
/** MFL's moves of the new season, in the one shape every page reads, or null when any of them can't be read. An auction that hasn't ended yet still has its first day.
 *  MFL keeps the Rookie Draft's selections in a list of their own (draft); when that can't be read the players on the rosters explain themselves no other way, and are listed. */
function newMoves(s, season, list, draft) {
  if (!Array.isArray(list)) return null;
  const ids = new Set(s.rows.map((r) => r.franchiseId)), first = (k) => s.calendar?.rows.find((r) => r.season === season && r.key === k && r.start)?.start ?? null;
  const winKind = (at) => ['freeAgentAuction', 'expiredRookieAuction'].find((k) => first(k) && etDay(at * 1000) >= first(k)) ?? 'unlisted';
  const picks = (draft ?? []).filter((p) => ids.has(p.franchise) && /^\d{1,10}$/.test(p.player) && /^\d{10}$/.test(p.timestamp) && REF.test(`d${season}-${Number(p.round)}-${p.pick}`)).map((p) => ({ at: Number(p.timestamp), kind: 'draft', franchiseId: p.franchise, partnerId: null, added: [`p${p.player}`], removed: [`d${season}-${Number(p.round)}-${p.pick}`], amount: null, byCommissioner: false }));
  try { return [...picks, ...list.map((t) => moveOf(t, { ids, season, winKind }))].filter((r) => r && r !== 'bid').map((r, i) => [r, i]).sort((a, b) => b[0].at - a[0].at || a[1] - b[1]).map(([r]) => r); } catch { return null; }
}
/**
 * The league year. MFL opening the next season changes nothing by itself: the new season's contracts are taken only when league_season.js finds the league rolled forward
 * from the ones last confirmed here. Until then every figure stays as it is and the differences are listed. A team with a difference of its own never holds another back: its
 * contract in question is left out, its room isn't known until the difference is settled, and the other teams move on.
 *   now: this update as it stands, on the season last confirmed. read: the `newSeason` snapshot {active, books, moves, draft}. log, charges: see checkRollover().
 */
function leagueYearPart(now, read, { log, charges, injuries }) {
  const { active, books, moves, draft = null } = read.data, last = now.contracts.season ?? now.season; need(Number.isInteger(active) && active >= last, 'the active season');
  if (active === last) return {};
  need(active === last + 1, 'the active season');
  if (!books) return { leagueYear: { active, exceptions: [{ franchiseId: null, playerId: null, player: null, expected: `The ${active} rosters and contracts`, shows: 'No answer that can be read' }] } };
  const rows = newMoves(now, active, moves, draft), ids = now.rows.map((r) => r.franchiseId), due = Object.fromEntries(ids.map((id) => [id, chargesDue(now, id, (at) => etDay(at * 1000))]));
  const found = checkRollover({ before: now, log, charges, moves: rows, uncharged: due, books: { season: books.season, salaryCap: books.salaryCap, teams: books.teams.map((t) => ({ id: t.id, players: t.players, adjustments: t.adjustmentTotal === null ? null : { total: t.adjustmentTotal, items: adjustmentItems(t) } })) } });
  if (!found.turns) return { leagueYear: { active, exceptions: found.exceptions } };
  const at = { state: 'ready', readAt: read.readAt }, status = { ROSTER: 'active', INJURED_RESERVE: 'ir', TAXI_SQUAD: 'taxi' }, ended = new Set(found.ended), held = new Set(found.held), asked = new Set(found.disputed), blank = { salary: null, years: null, type: null, terms: null }, fresh = { ...now, season: active };
  const part = teamsPart(fresh, { ...at, data: { week: null, teams: books.teams.map((t) => ({ id: t.id, players: t.players.map((p) => ({ ...p, status: status[p.status] })) })) } },
    { ...at, data: { salaryCap: books.salaryCap, teams: books.teams.map((t) => ({ id: t.id, players: t.players.map((p) => (asked.has(p.id) ? { ...p, ...blank } : p)), salaryTotal: held.has(t.id) || t.players.some((p) => p.salary === null && p.status !== 'TAXI_SQUAD' && !ended.has(p.id)) ? null : t.salaryTotal, salariesAgree: true, salariesMissing: t.players.filter((p) => p.salary === null && p.status !== 'TAXI_SQUAD' && !ended.has(p.id)).length })) } }, { data: { teams: null } }, ended, held.size, asked.size);
  const contracts = { ...part.contracts, season: active, ended: found.ended }, listed = attemptList(() => adjustmentsPart({ ...fresh, rosters: part.rosters, market: part.market }, { ...at, data: { teams: books.teams.map((t) => ({ id: t.id, total: t.adjustmentTotal })) } }, contracts, books.teams.map((t) => ({ franchiseId: t.id, rows: t.adjustmentRows }))));
  const names = new Map([...now.rosters.rows, ...part.rosters.rows].map((p) => [p.playerId, p])), people = [...new Set(rows.flatMap((r) => [...r.added, ...r.removed]).filter((x) => x[0] === 'p').map((x) => x.slice(1)))].map((id) => ({ playerId: id, name: names.get(id)?.name ?? null, position: names.get(id)?.position ?? null }));
  // the results keep their own week; the new season has none yet (contractView in league_season.js)
  return { rosters: { ...part.rosters, week: now.rosters.week }, contracts, market: part.market, adjustments: listed ?? undefined, ...(injuries?.state === 'ready' && now.injuries ? { injuries: attemptList(() => injuriesPart(now, injuries, [...part.rosters.rows, ...(part.market?.rows ?? [])])) ?? now.injuries } : {}),
    leagueYear: { active, exceptions: found.exceptions, held: found.held, unsettled: found.unsettled, disputed: found.disputed, review: found.review, unsure: found.unsure, before: now, transactions: { season: active, snapshotDate: etDay(read.readAt), players: people, rows: rows.filter((r) => r.kind !== 'unlisted') } } };
}
const attemptList = (make) => { try { return make(); } catch (e) { if (e instanceof Refused) return null; throw e; } };
/** One team's charges and credits as the check needs them. */
const adjustmentItems = (t) => (t.adjustmentRows ?? []).map((r) => ({ amount: Number(r.amount), cut: classify(r.explanation)?.category === 'Cut Penalty', playerId: / id:(\d{1,9})_\d{10}$/.exec(r.explanation)?.[1] ?? null, label: null }));
const tenth = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v * 10 - Math.round(v * 10)) < 1e-6;
const pairKey = (a, b) => [a, b].sort().join('|');
/** Every pairing must be one the brackets call for, and none may be missing. */
function bracketWeek(s, week, games) {
  const wanted = bothSides(s).flatMap((side) => bracketGames(side)).filter((g) => g.week === week).length;
  need(wanted > 0 && games.length === wanted && games.every((g) => bracketGame({ ...s, postseason: { ...s.postseason, completed: [...s.postseason.completed.filter((x) => x.week !== week), ...games.filter((x) => x.resultA)], upcoming: games.filter((x) => !x.resultA) } }, week, g.franchiseA, g.franchiseB)), `week ${week} pairings`);
}
/** One finished week from the league's own results: all twelve teams, starters that add up to each score, and results that match the scores.
 *  In the regular season a team meets two or three others a week and is listed each time; every listing must say the same. */
function weekResults(s, week, read, { regular = false } = {}) {
  need(read && read.state === 'ready' && read.data, `week ${week} not read`);
  const d = read.data, ids = new Set(s.rows.map((r) => r.franchiseId)), listed = [...(d.games ?? []).flat(), ...(d.withoutOpponent ?? [])], seen = new Set();
  need(d.week === week && d.games.length && d.games.every((g) => g.length === 2), `week ${week} games`);
  const own = new Map(listed.map((t) => [t.id, t])), teams = [...own.values()], says = (t) => JSON.stringify([t.score, t.players]);
  need(teams.length === ids.size && teams.every((t) => ids.has(t.id)), `week ${week} teams`);
  need(regular ? !(d.withoutOpponent ?? []).length && listed.every((t) => t === own.get(t.id) || says(t) === says(own.get(t.id))) : listed.length === ids.size, `week ${week} teams`);
  const rows = teams.map((t) => {
    need(tenth(t.score) && Array.isArray(t.players) && t.players.length > 0, `week ${week} scores`);
    for (const p of t.players) { need(/^\d{1,7}$/.test(p.id) && !seen.has(p.id) && ['starter', 'nonstarter'].includes(p.status) && (p.score === null || tenth(p.score)), `week ${week} players`); seen.add(p.id); }
    need(Math.round(sum(t.players.filter((p) => p.status === 'starter' && p.score !== null).map((p) => p.score * 10))) === Math.round(t.score * 10), `week ${week} totals`);
    return { week, franchiseId: t.id, points: t.score, players: t.players.map((p) => ({ playerId: p.id, points: p.score, status: p.status })) };
  });
  const games = d.games.map((g) => {
    const [a, b] = g.slice().sort((x, y) => (x.id < y.id ? -1 : 1)), want = a.score > b.score ? 'WL' : a.score < b.score ? 'LW' : 'TT';
    need(`${a.result}${b.result}` === want, `week ${week} results`);
    return { week, franchiseA: a.id, franchiseB: b.id, pointsA: a.score, pointsB: b.score, resultA: a.result, resultB: b.result };
  }).sort((a, b) => a.franchiseA.localeCompare(b.franchiseA) || a.franchiseB.localeCompare(b.franchiseB));
  return { games, lines: rows.sort((a, b) => (a.franchiseId < b.franchiseId ? -1 : 1)) };
}
const pairsOf = (games) => games.map((g) => pairKey(g.franchiseA, g.franchiseB)).sort().join();
/** A finished playoff week: exactly the games that were set. Anything else and the week isn't used. */
function finishedWeek(s, week, read) {
  const { games, lines } = weekResults(s, week, read);
  const set = s.postseason.upcoming.filter((g) => g.week === week);
  if (set.length) need(pairsOf(set) === pairsOf(games), `week ${week} pairings`);
  bracketWeek(s, week, games);
  return { postseason: { currentWeek: Math.min(week + 1, s.throughWeek + 3), finalThrough: week, completed: [...s.postseason.completed, ...games], upcoming: s.postseason.upcoming.filter((g) => g.week > week) },
    resultReads: [...(s.resultReads ?? []), { week, readAt: read.readAt }],
    postseasonLineups: { ...s.postseasonLineups, rows: [...s.postseasonLineups.rows, ...lines] } };
}
/** A playoff week the copy already has, read again after its scoring corrections closed. Only the same games with the same winners go in: a correction that
 *  turned a game around would change who plays next, so that one waits for a new copy and stays provisional. */
function correctedWeek(s, week, read) {
  const { games, lines } = weekResults(s, week, read), was = s.postseason.completed.filter((g) => g.week === week), says = (list) => list.map((g) => [g.franchiseA, g.franchiseB, g.resultA].join()).sort().join('|');
  const played = games.filter((g) => was.some((x) => pairKey(x.franchiseA, x.franchiseB) === pairKey(g.franchiseA, g.franchiseB)));
  need(was.length && games.length === was.length && says(played) === says(was), `week ${week} results`);
  return { postseason: { ...s.postseason, completed: [...s.postseason.completed.filter((g) => g.week !== week), ...games] }, resultReads: [...(s.resultReads ?? []).filter((r) => r.week !== week), { week, readAt: read.readAt }],
    postseasonLineups: { ...s.postseasonLineups, rows: [...s.postseasonLineups.rows.filter((r) => r.week !== week), ...lines] } };
}
/** A finished regular-season week: exactly the pairings the copy was saved with. Its results, lineups and player scores are the league's own and final.
 *  The standings, records and All-Play don't take it in until the league's own table has it (regularStandings). */
function finishedRegularWeek(s, week, read) {
  const { games, lines } = weekResults(s, week, read, { regular: true }), set = scheduledGames(s, week);
  need(set.length && pairsOf(set) === pairsOf(games), `week ${week} pairings`);
  return { regular: { finalThrough: week, games: [...(s.regular?.games ?? []), ...games] }, resultReads: [...(s.resultReads ?? []), { week, readAt: read.readAt }], ...(s.playerScores ? { playerScores: scoresWith(s.playerScores, week, lines) } : {}) };
}
/** The players' recorded weeks with one more. No score that week stays null. */
function scoresWith(was, week, lines) {
  need(was.throughWeek === week - 1, `week ${week} player scores`);
  const got = new Map(lines.flatMap((l) => l.players.map((p) => [p.playerId, p.points])));
  return { ...was, throughWeek: week, lineups: [...was.lineups, ...lines], rows: was.rows.map((r) => {
    const weeks = [...r.weeks, got.get(r.playerId) ?? null], scored = weeks.filter((v) => v !== null), points = scored.length ? Math.round(sum(scored.map((v) => v * 10))) / 10 : null;
    return { ...r, weeks, scoredWeeks: scored.length, points, ppg: scored.length ? points / scored.length : null };
  }) };
}
/** One more week of every player's scores. Used only for a week the league's own results already gave, and only when every score in those results is
 *  the same here; the saved weeks are never replaced. */
function everyonePart(s, week, read) {
  const d = read?.state === 'ready' ? read.data : null; need(d && d.week === week && s.everyone.throughWeek === week - 1, `week ${week} scores of every player`);
  const ids = Object.keys(d.players); need(ids.length >= 500 && ids.every((id) => tenth(d.players[id])), `week ${week} scores of every player`);
  for (const line of lineupsOf(s, week)) for (const p of line.players) need((d.players[p.playerId] ?? null) === p.points, `week ${week} scores differ`);
  const known = new Set([...s.rosters.rows, ...s.market.rows, ...s.everyone.rows].map((r) => r.playerId)), had = new Map(s.everyone.rows.map((r) => [r.playerId, r.weeks]));
  const rows = [...known].filter((id) => had.has(id) || Object.hasOwn(d.players, id)).map((id) => ({ playerId: id, weeks: [...(had.get(id) ?? Array(week - 1).fill(null)), d.players[id] ?? null] }));
  return { everyone: { ...s.everyone, throughWeek: week, later: [...(s.everyone.later ?? []), { week, readAt: read.readAt }], rows } };
}
/** MFL's projections, only for the week being played. */
function projectionsPart(s, read) {
  const d = read.data; need(d.week === openWeek(s), 'projections week');
  const rows = Object.entries(d.players); need(rows.length >= 300 && rows.every(([id, v]) => /^\d{1,7}$/.test(id) && Number.isFinite(v)), 'projections');
  return { projections: { week: d.week, readAt: read.readAt, rows: rows.map(([playerId, points]) => ({ playerId, points })) } };
}
/** Who plays whom next, once the week before it is final. The league's own pairings, checked against the brackets. */
function pairingsPart(s, read) {
  const week = s.postseason.currentWeek, d = read.data; need(d.week === week && d.games.every((g) => g.length === 2), 'pairings');
  const games = d.games.map((g) => { const [franchiseA, franchiseB] = g.map((t) => t.id).sort(); return { week, franchiseA, franchiseB }; });
  bracketWeek(s, week, games);
  return { postseason: { ...s.postseason, upcoming: games } };
}
/** The regular season doesn't change once it is over, so the live standings only confirm it: every regular-season game in them is the saved one, and the
 *  six championship seeds match. A regular-season week must carry the league's own regular-season flag; later weeks are never compared or counted. */
function standingsAgree(s, read) {
  const d = read.data, last = s.throughWeek; need(isFinal(s, last + 1) || s.postseason?.currentWeek > last, 'season not over');
  need(Array.isArray(d.weekly) && !d.weekly_errors, 'standings games');
  const regular = d.weekly.filter((g) => g.w <= last), saved = new Map(s.matchups.flatMap((g) => [[`${g.week}|${g.franchiseA}|${g.franchiseB}`, [g.pointsA, g.pointsB]], [`${g.week}|${g.franchiseB}|${g.franchiseA}`, [g.pointsB, g.pointsA]]]));
  need(regular.every((g) => g.po === 0), 'playoff weeks in the standings');
  need(regular.length === saved.size && new Set(regular.map((g) => `${g.w}|${g.fid}|${g.opp}`)).size === saved.size, 'standings coverage');
  need(regular.every((g) => { const own = saved.get(`${g.w}|${g.fid}|${g.opp}`); return own && Math.round(own[0] * 10) === Math.round(g.ts * 10) && Math.round(own[1] * 10) === Math.round(g.os * 10); }), 'standings differ');
  if (s.seeds) { const top = new Map(d.rows.filter((r) => Number.isInteger(r.playoff_seed)).map((r) => [String(r.franchise_id).padStart(4, '0'), r.playoff_seed])); need(top.size === 6 && s.seeds.rows.every((r) => (top.get(r.franchiseId) ?? null) === (r.order <= 6 ? r.order : null)), 'standings differ'); }
  return {};
}
/** Records from a list of games: points once a week, however many opponents a team had. */
function recordsOf(s, games) {
  return s.rows.map((r) => {
    const own = games.filter((g) => g.franchiseA === r.franchiseId || g.franchiseB === r.franchiseId).map((g) => (g.franchiseA === r.franchiseId ? { week: g.week, us: g.pointsA, them: g.pointsB, result: g.resultA } : { week: g.week, us: g.pointsB, them: g.pointsA, result: g.resultB }));
    const count = (x) => own.filter((g) => g.result === x).length, tenths = (list) => Math.round(sum(list.map((v) => v * 10)));
    return { ...r, wins: count('W'), losses: count('L'), ties: count('T'), pointsFor: tenths([...new Map(own.map((g) => [g.week, g.us])).values()]) / 10, pointsAgainst: own.length ? Math.round((tenths(own.map((g) => g.them)) * 10) / own.length) / 100 : null };
  });
}
/** The regular season as it goes: finished weeks join the standings only through the newest week in the league's own table, and only when every game and every
 *  record in that table is the same as the league's weekly results. Otherwise the earlier copy stays whole. */
function regularStandings(s, read) {
  const d = read.data, last = lastRegular(s), final = lastFinalWeek(s); need(Array.isArray(d.weekly) && !d.weekly_errors, 'standings games');
  const table = d.weekly.filter((g) => g.w <= last), through = Math.max(0, ...table.map((g) => g.w));
  need(table.every((g) => g.po === 0), 'playoff weeks in the standings'); need(through >= s.throughWeek && through <= final && through > 0, 'standings weeks');
  const games = [...s.matchups, ...(s.regular?.games ?? [])].filter((g) => g.week <= through), key = (w, a, b) => `${w}|${a}|${b}`;
  const ours = new Map(games.flatMap((g) => [[key(g.week, g.franchiseA, g.franchiseB), [g.pointsA, g.pointsB]], [key(g.week, g.franchiseB, g.franchiseA), [g.pointsB, g.pointsA]]]));
  need(table.length === ours.size && new Set(table.map((g) => key(g.w, g.fid, g.opp))).size === ours.size, 'standings coverage');
  need(table.every((g) => { const own = ours.get(key(g.w, g.fid, g.opp)); return own && Math.round(own[0] * 10) === Math.round(g.ts * 10) && Math.round(own[1] * 10) === Math.round(g.os * 10); }), 'standings differ');
  const same = (a, b) => a.wins === b.wins && a.losses === b.losses && a.ties === b.ties, saved = recordsOf(s, s.matchups), rows = recordsOf(s, games);
  need(s.rows.every((r, i) => same(r, saved[i]) && Math.round(r.pointsFor * 10) === Math.round(saved[i].pointsFor * 10)), 'standings differ');
  const theirs = new Map((d.rows ?? []).map((r) => [String(r.franchise_id).padStart(4, '0'), { wins: r.h2h_w, losses: r.h2h_l, ties: r.h2h_t }]));
  need(theirs.size === rows.length && rows.every((r) => theirs.has(r.franchiseId) && same(r, theirs.get(r.franchiseId))), 'standings differ');
  return through === s.throughWeek ? {} : { throughWeek: through, matchups: games, rows, regular: { ...s.regular, games: s.regular.games.filter((g) => g.week > through) } };
}
/** From the last regular week into the brackets. The seeds are the league's own order, only once its table says the regular season is complete with nothing left
 *  to settle, and the Round 1 pairings must be the ones those seeds call for. pairs: the league's Week 15, or null when that week's results are already final. */
function bracketsPart(s, table, pairs) {
  const d = table.data, r = d.regular_season, last = lastRegular(s), order = d.rows.map((x) => String(x.franchise_id).padStart(4, '0'));
  need(s.throughWeek === last && d.standings_basis === 'regular_season_ladder' && r?.complete === true && r.last_regular_season_week === last && !r.unresolved?.length, 'the league’s seeds');
  need(order.length === s.rows.length && new Set(order).size === order.length && d.rows.every((x, i) => (x.playoff_seed ?? null) === (i < 6 ? i + 1 : null)), 'the league’s seeds');
  const own = new Map(seasonRows(s).map((x) => [x.franchiseId, x.allPlayPct]));
  need(order.slice(6).every((id, i, list) => own.has(id) && (!i || own.get(id) <= own.get(list[i - 1]) + 1e-9)), 'the league’s seeds');
  const next = { seeds: { throughWeek: last, pairingWeeksChecked: 0, rows: order.map((franchiseId, i) => ({ franchiseId, seed: i < 6 ? String(i + 1) : 'H' + (i - 5), order: i + 1 })) },
    postseason: { currentWeek: last + 1, completed: [], upcoming: [] }, postseasonLineups: { rows: [] } };
  return pairs ? { ...next, ...pairingsPart({ ...s, ...next }, pairs) } : next;
}
/** This week's games as they stand. Scores appear only for a team whose games have started, and a team with several opponents is listed once.
 *  nfl: this week's NFL games, when they were read. injured: true when the injury list came from the league this visit; a dated list says nothing about today. */
function weekPart(s, read, nfl, injured) {
  const week = openWeek(s); need(week && read.data.week === week, 'week');
  const known = new Set(s.rows.map((r) => r.franchiseId)), set = scheduledGames(s, week), own = new Map(), alone = read.data.withoutOpponent ?? [];   // a team with no opponent still plays its week
  need(read.data.games.every((g) => g.length === 2 && g.every((f) => known.has(f.id))) && alone.every((f) => known.has(f.id)), 'games');
  if (!s.postseason && set.length) { const pairs = new Set(set.map((g) => pairKey(g.franchiseA, g.franchiseB))); need(read.data.games.every((g) => pairs.has(pairKey(g[0].id, g[1].id))), 'games'); }
  for (const f of [...read.data.games.flat(), ...alone]) { if (own.has(f.id)) need(JSON.stringify(own.get(f.id)) === JSON.stringify(f), 'games'); else own.set(f.id, f); }
  if (!s.postseason && set.length) need(own.size === known.size, 'games');
  const games = nfl?.state === 'ready' && nfl.data?.week === week ? nfl.data.teams : null, about = { games, week, at: read.readAt };
  const people = new Map(s.rosters?.rows.map((r) => [r.playerId, r])), hurt = injured ? new Map(s.injuries.rows.map((r) => [r.playerId, r.status])) : null;
  const projected = s.projections?.week === week ? new Map(s.projections.rows.map((r) => [r.playerId, r.points])) : new Map();
  const line = (p) => { const club = people.get(p.id)?.nflTeam ?? null; return liveLine(p, { nflTeam: club, bye: club ? s.rosters.byes?.[nflTeam(club)] ?? null : null, projected: projected.get(p.id) ?? null, injury: hurt ? hurt.get(p.id) ?? '' : null }, about); };
  return { week, readAt: read.readAt, teams: [...own.values()].map((f) => {
    const all = f.players?.length ? f.players.map((p) => ({ ...line(p), starter: p.starter })) : null, begun = (p) => ['playing', 'over', 'final'].includes(p.state);
    // a player on a bye has a clock at zero too, so with the players here a team has started only when one of them has, or it has points
    const started = f.started === true && (!all || Boolean(f.score) || all.some(begun));
    return { franchiseId: f.id, started, points: started ? f.score : null, playing: f.playing, toPlay: f.toPlay, secondsLeft: f.secondsLeft ?? null,
      ...(all ? { players: all.filter((p) => p.starter).map(({ starter, ...p }) => p), bench: all.filter((p) => !p.starter).map(({ starter, ...p }) => p) } : {}) };
  }) };
}

/** This week's starters, as the last read that had them gave them. Only for the week being played, and only teams whose starters are all still active there. */
function earlierLineups(s, was) {
  if (!was || !Number.isInteger(was.week) || ((s.postseason || hasSchedule(s)) && was.week !== currentWeek(s))) return null;
  const active = new Set(s.rosters.rows.filter((r) => r.rosterStatus === 'ROSTER').map((r) => `${r.franchiseId}|${r.playerId}`));
  const rows = was.rows.filter((l) => l.starters.every((id) => active.has(`${l.franchiseId}|${id}`)));
  return rows.length ? { ...was, rows } : null;
}

/** overlay(snapshot, reads) → a NEW snapshot. reads: { rosters, contracts, injuries, adjustments, transactions, liveScores, games, standings }, each a snapshot from
 *  src/live/reads.js, and weeks: { 16: the `scores` snapshot for Week 16, … } for the weeks after the saved copy.
 *  In the regular season the same reads move a copy saved with its remaining schedule (season_model.js: schedule) on one finished week at a time, from Week 1
 *  through the last regular week and into the brackets. nflGames: the `games` snapshot for the week being played, when `games` was asked for an earlier one.
 *  Two more are used when they are given: allScores, { 16: the `allScores` snapshot for Week 16, … }, and projections for the week being played. Neither is
 *  part of the ribbon's list: without them the saved copy stays, with its own week and date on the page.
 *  Always built from the saved copy, so nothing piles up. memory holds the last answers each part accepted; this function fills it. When a part can't be used
 *  now, its last good answer goes through the SAME checks against the data as it is now. If it still holds, the part keeps it, with its own time in `live`,
 *  and `notUpdated` still names the part. If it doesn't, the saved copy stays.
 *  newSeason, when it is given: what MFL has once it opens the next season. contractLog and charges: what the league has told the signed-in owner, for that check. */
export function overlay(snapshot, reads, { adjustmentRows = null, memory = {}, contractLog = null, charges = null } = {}) {
  let next = { ...snapshot }; const live = {}, kept = {};
  const always = (data) => ({ state: 'ready', data, readAt: Infinity });
  const all = { ...reads, entries: adjustmentRows ? always(adjustmentRows) : null, totals: reads.adjustments?.state === 'ready' && reads.adjustments.data ? reads.adjustments : always({ teams: null }) };
  const attempt = (parts, make) => {
    if (parts.some((r) => !r || r.state !== 'ready' || !r.data)) return 'not read';
    try { next = { ...next, ...make(...parts) }; return null; } catch (e) { return e instanceof Refused ? e.message : 'unreadable'; }
  };
  const timeOf = (parts) => Math.min(...parts.map((r) => r.readAt));
  const use = (name, needs, make) => {
    const parts = needs.map((n) => all[n]), why = attempt(parts, make);
    if (!why) { live[name] = timeOf(parts); memory[name] = parts; return; }
    kept[name] = why;
    if (memory[name] && !attempt(memory[name], make)) live[name] = timeOf(memory[name]);
  };
  // Finished weeks go in one at a time and in order, so a bad answer for one leaves a whole copy through the week before it.
  // `lastCompleteWeek` means every game of that week is final. (`latestFinalWeek` means any one of them, and is not used.)
  // A finished week the league already gave stays, even when it was asked for again and the new answer can't be used.
  const playoffs = Boolean(snapshot.postseason && snapshot.postseasonLineups && snapshot.seeds), season = !snapshot.postseason && hasSchedule(snapshot), regular = lastRegular(snapshot);
  if (playoffs || season) {
    const from = lastFinalWeek(snapshot), known = memory.weeks?.[0].data.lastCompleteWeek; let done = 0;
    use('weeks', ['games'], (r) => { const w = r.data.lastCompleteWeek; need(Number.isInteger(w) && w >= from && (known === undefined || w >= known), 'finished weeks'); done = Math.min(w, regular + 3); return {}; });
    const lost = (why) => { kept.weeks = why; if (lastFinalWeek(next) === from) delete live.weeks; };
    const upTo = (last, make) => {
      for (let w = lastFinalWeek(next) + 1; w <= Math.min(done, last); w++) {
        const why = attempt([reads.weeks?.[w]], () => make(next, w, reads.weeks[w])), held = why && memory.finished?.[w];
        if (why && (!held || attempt([held], (r) => make(next, w, r)))) return lost(why === 'not read' ? `week ${w} not read` : why);
        const read = why ? held : reads.weeks[w]; (memory.finished ??= {})[w] = read; live.weeks = Math.min(live.weeks, read.readAt);
      }
    };
    if (season) {
      upTo(regular, finishedRegularWeek);
      if (lastFinalWeek(next) > 0) use('standings', ['standings'], (r) => regularStandings(next, r));
      if (live.standings && !kept.standings && next.throughWeek < Math.min(lastFinalWeek(next), regular)) kept.standings = `week ${lastFinalWeek(next)} not in the standings`;
      if (live.standings && next.throughWeek === regular) {
        const first = regular + 1, open = done <= regular, why = attempt([memory.standings[0], ...(open ? [reads.weeks?.[first]] : [])], (t, r) => bracketsPart(next, t, r ?? null));
        if (why) { kept.pairings = why; if (!open) lost(`week ${first} pairings`); }
      }
    }
    if (playoffs) for (const [w, r] of Object.entries(reads.settled ?? {})) attempt([r], (x) => correctedWeek(next, Number(w), x));
    if (next.postseason) upTo(regular + 3, finishedWeek);
    const now = next.postseason?.currentWeek;
    if (now > (snapshot.postseason?.currentWeek ?? regular + 1) && !isFinal(next, now)) { const why = attempt([reads.weeks?.[now]], (r) => pairingsPart(next, r)); if (why) kept.pairings = why; }
  }
  // Everyone's scores and the projections stand beside the league's results, so they are never what makes an update incomplete.
  if (next.everyone && reads.allScores) for (let w = next.everyone.throughWeek + 1; isFinal(next, w) && reads.allScores[w]; w++) if (attempt([reads.allScores[w]], (r) => everyonePart(next, w, r))) break;
  if (reads.projections) for (const r of [reads.projections, memory.projections]) if (r && !attempt([r], (x) => projectionsPart(next, x))) { memory.projections = r; break; }
  if (snapshot.matchups && !season) use('standings', ['standings'], (r) => standingsAgree(next, r));
  use('teams', ['rosters', 'contracts', 'totals'], (r, c, a) => teamsPart(next, r, c, a));
  use('injuries', ['injuries'], (r) => ({ injuries: injuriesPart(next, r, [...next.rosters.rows, ...(next.market?.rows ?? [])]) }));
  if (live.teams) {
    next = { ...next, adjustments: undefined };
    const itemized = (r, rows) => ({ adjustments: adjustmentsPart(next, r, next.contracts, rows.data) });
    // the list explains one salary total, so it only ever goes with the roster read it came with
    if (!kept.teams) { delete memory.adjustments; use('adjustments', ['adjustments', 'entries'], itemized); }
    else { kept.adjustments = 'not read'; if (memory.adjustments && !attempt(memory.adjustments, itemized)) live.adjustments = timeOf(memory.adjustments); }
    // Which week it is decides what a cut costs. An earlier roster read keeps its week only when this update confirms it is still that week.
    const confirmed = !kept.teams || (live.weeks && !kept.weeks && !isFinal(next, next.rosters.week) && next.rosters.week === currentWeek(next));
    if (!confirmed) next.rosters = { ...next.rosters, week: null };
    const why = kept.teams ? 'not read' : !Number.isInteger(next.liveLineups.week) ? 'week not read' : reads.rosters.why ? 'not read' : null;
    if (why) { kept.lineups = why; next.liveLineups = earlierLineups(next, memory.lineups) ?? { ...next.liveLineups, rows: [] }; } else memory.lineups = next.liveLineups;
  }
  if (live.teams && snapshot.transactions) use('moves', ['transactions'], (r) => movesPart(snapshot, next, r));
  // A copy with nothing to play yet still says that this week's scores aren't here; one whose last week is final has none to miss.
  if (!next.postseason || openWeek(next)) use('week', ['liveScores'], (r) => ({ liveWeek: weekPart(next, r, reads.nflGames ?? reads.games, Boolean(live.injuries)) }));
  // Last, on the finished update for the season confirmed so far. A turn that was proven once this visit isn't taken back by an answer that can't be read, or by a
  // later change nobody has explained yet: the proven copy stays, with its own time, and what doesn't fit is listed.
  if (live.teams && reads.newSeason && next.rows) {
    const known = { log: contractLog, charges: charges?.season === (next.contracts.season ?? next.season) + 1 ? charges.byTeam : {}, injuries: live.injuries ? reads.injuries : null };
    const from = Object.freeze({ ...next, live: Object.freeze({ ...live }), notUpdated: Object.freeze({ ...kept }) }), now = { why: attempt([reads.newSeason], (r) => leagueYearPart(from, r, known)) }, found = now.why ? null : next.leagueYear;
    if (found?.before) { live.leagueYear = reads.newSeason.readAt; memory.newSeason = reads.newSeason; }
    else {
      if (memory.newSeason) {
        next = from; const again = attempt([memory.newSeason], (r) => leagueYearPart(from, r, known));
        if (!again && next.leagueYear?.before) { live.leagueYear = memory.newSeason.readAt; if (found) next = { ...next, leagueYear: { ...next.leagueYear, exceptions: found.exceptions } }; kept.leagueYear = now.why ?? 'exceptions'; }
        else next = { ...from, leagueYear: found ?? { active: null, exceptions: [], why: now.why } };
      } else if (now.why) next = { ...next, leagueYear: { active: null, exceptions: [], why: now.why } };
    }
  }
  return Object.freeze({ ...next, live: Object.freeze(live), notUpdated: Object.freeze(kept) });
}
