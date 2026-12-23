// Puts the league's current answers into the data the pages read. Each part is all or nothing: when an answer is missing, incomplete or doesn't add up,
// the earlier copy stays, with its own date: `live` holds the time each part was read and `notUpdated` names the parts this update couldn't use. Nothing is ever guessed or filled with zero.
import { parseTeamRows } from '../data/cap_adjustments.js';
import { parseContract } from '../data/contract_text.js';
import { moveOf } from '../data/transaction_rows.js';
import { etDay } from './when.js';
import { bothSides, bracketGame, bracketGames, isFinal, lastFinalWeek } from '../components/league/season_model.js';

const STATUS = { active: 'ROSTER', ir: 'INJURED_RESERVE', taxi: 'TAXI_SQUAD' };
const INJURY = { Questionable: 'Questionable', Doubtful: 'Doubtful', Out: 'Out', IR: 'IR', 'IR-R': 'IR-R', 'IR-PUP': 'IR-PUP', 'IR-NFI': 'IR-NFI', SUSPENDED: 'Suspended', HOLDOUT: 'Holdout', RETIRED: 'RETIRED' };
class Refused extends Error {}
const need = (ok, why) => { if (!ok) throw new Refused(why); };
const sum = (list) => list.reduce((a, b) => a + b, 0);

/** Rosters and contracts belong together: a player can't be on one team's roster and another's books. */
function teamsPart(s, rosters, contracts, adjustments) {
  const ids = s.rows.map((r) => r.franchiseId).slice().sort();
  const same = (list) => list.length === 12 && list.map((t) => t.id).sort().join() === ids.join();
  need(same(rosters.data.teams) && same(contracts.data.teams), 'team coverage');
  need(contracts.data.salaryCap === s.contracts.summaries[0].capSetting, 'cap limit');
  const before = new Map(s.rosters.rows.map((r) => [r.playerId, r])), day = etDay(rosters.readAt), seen = new Set();
  // When the adjustments didn't load at all, no team's cap total can be known. The teams still update, with that total unknown. When they did load, totals must add up.
  const noAdjustments = !adjustments.data.teams?.length || adjustments.data.teams.every((t) => t.total === null && t.rows === null); let blankSalaries = 0;
  const people = [], deals = [], summaries = [], unread = [];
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
      // MFL leaves a contract blank for a while after an add. That one player shows no contract; everyone else still updates.
      try { own.push({ playerId: p.id, franchiseId: t.id, rosterStatus, ...parseContract({ salary: c.salary, contractYear: c.years, contractStatus: c.type, contractInfo: c.terms ?? '' }, s.season) }); } catch { unread.push({ playerId: p.id, franchiseId: t.id, rosterStatus }); }
    }
    const subtotals = Object.values(STATUS).map((status) => ({ status, amounts: [0, 1, 2].map((i) => sum(own.filter((r) => r.rosterStatus === status).map((r) => (i < r.remainingYears ? r.salarySchedule[i] : 0)))) }));
    const limit = contracts.data.salaryCap;
    summaries.push({ franchiseId: t.id, reportedSalary: total, capSetting: limit, reportedDifference: total === null ? null : limit - total, subtotals, gross: [0, 1, 2].map((i) => sum(subtotals.map((x) => x.amounts[i]))), operativeRoom: null });
    deals.push(...own);
  }
  // most of the league can't change hands between two reads; a roster file that is far off is a bad answer, not news
  need(unread.length <= 12 && (noAdjustments ? blankSalaries : summaries.filter((x) => x.reportedSalary === null).length) <= 3, 'contracts');
  need(Math.abs(people.length - s.rosters.rows.length) <= 60, 'player count');
  const order = (a, b) => a.franchiseId.localeCompare(b.franchiseId) || a.name.localeCompare(b.name) || a.playerId.localeCompare(b.playerId);
  summaries.sort((a, b) => a.franchiseId.localeCompare(b.franchiseId));
  // who starts this week, for the teams MFL has a lineup from
  const liveLineups = { week: rosters.data.week ?? null, readAt: rosters.readAt, rows: rosters.data.teams.filter((t) => Array.isArray(t.starters) && t.starters.length).map((t) => ({ franchiseId: t.id, starters: t.starters.slice() })) };
  return { liveLineups, rosters: { ...s.rosters, snapshotDate: day, week: Number.isInteger(rosters.data.week) ? rosters.data.week : null, rows: people.sort(order) }, contracts: { ...s.contracts, snapshotDate: day, rows: deals, summaries, unread }, market: freeAgents(s, seen, before, day) };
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
    const v = all[p.playerId], said = v?.mfl?.status || v?.roster?.status; if (!said) continue;
    const status = INJURY[said] ?? (v.mfl?.status ? said : null); if (!status) continue;   // practice-squad and similar roster words are not injuries; a word on MFL's own injury list always is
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
const tenth = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v * 10 - Math.round(v * 10)) < 1e-6;
const pairKey = (a, b) => [a, b].sort().join('|');
/** Every pairing must be one the brackets call for, and none may be missing. */
function bracketWeek(s, week, games) {
  const wanted = bothSides(s).flatMap((side) => bracketGames(side)).filter((g) => g.week === week).length;
  need(wanted > 0 && games.length === wanted && games.every((g) => bracketGame({ ...s, postseason: { ...s.postseason, completed: [...s.postseason.completed.filter((x) => x.week !== week), ...games.filter((x) => x.resultA)], upcoming: games.filter((x) => !x.resultA) } }, week, g.franchiseA, g.franchiseB)), `week ${week} pairings`);
}
/** One finished playoff week from the league's own results: all twelve teams once, starters that add up to each score, results that match the scores,
 *  and exactly the games that were set. Anything else and the week isn't used. */
function finishedWeek(s, week, read) {
  need(read && read.state === 'ready' && read.data, `week ${week} not read`);
  const d = read.data, ids = new Set(s.rows.map((r) => r.franchiseId)), teams = [...(d.games ?? []).flat(), ...(d.withoutOpponent ?? [])], seen = new Set();
  need(d.week === week && d.games.length && d.games.every((g) => g.length === 2), `week ${week} games`);
  need(teams.length === ids.size && new Set(teams.map((t) => t.id)).size === ids.size && teams.every((t) => ids.has(t.id)), `week ${week} teams`);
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
  }).sort((a, b) => (a.franchiseA < b.franchiseA ? -1 : 1));
  const set = s.postseason.upcoming.filter((g) => g.week === week).map((g) => pairKey(g.franchiseA, g.franchiseB)).sort();
  if (set.length) need(set.join() === games.map((g) => pairKey(g.franchiseA, g.franchiseB)).sort().join(), `week ${week} pairings`);
  bracketWeek(s, week, games);
  return { postseason: { currentWeek: Math.min(week + 1, s.throughWeek + 3), finalThrough: week, completed: [...s.postseason.completed, ...games], upcoming: s.postseason.upcoming.filter((g) => g.week > week) },
    resultReads: [...(s.resultReads ?? []), { week, readAt: read.readAt }],
    postseasonLineups: { ...s.postseasonLineups, rows: [...s.postseasonLineups.rows, ...rows.sort((a, b) => (a.franchiseId < b.franchiseId ? -1 : 1))] } };
}
/** One more week of every player's scores. Used only for a week the league's own results already gave, and only when every score in those results is
 *  the same here; the saved weeks are never replaced. */
function everyonePart(s, week, read) {
  const d = read?.state === 'ready' ? read.data : null; need(d && d.week === week && s.everyone.throughWeek === week - 1, `week ${week} scores of every player`);
  const ids = Object.keys(d.players); need(ids.length >= 500 && ids.every((id) => tenth(d.players[id])), `week ${week} scores of every player`);
  for (const line of s.postseasonLineups.rows) if (line.week === week) for (const p of line.players) need((d.players[p.playerId] ?? null) === p.points, `week ${week} scores differ`);
  const known = new Set([...s.rosters.rows, ...s.market.rows, ...s.everyone.rows].map((r) => r.playerId)), had = new Map(s.everyone.rows.map((r) => [r.playerId, r.weeks]));
  const rows = [...known].filter((id) => had.has(id) || Object.hasOwn(d.players, id)).map((id) => ({ playerId: id, weeks: [...(had.get(id) ?? Array(week - 1).fill(null)), d.players[id] ?? null] }));
  return { everyone: { ...s.everyone, throughWeek: week, later: [...(s.everyone.later ?? []), { week, readAt: read.readAt }], rows } };
}
/** MFL's projections, only for the week being played. */
function projectionsPart(s, read) {
  const d = read.data; need(d.week === s.postseason?.currentWeek && !isFinal(s, d.week), 'projections week');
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
/** This week's games as they stand. Scores appear only for a team whose games have started. */
function weekPart(s, read) {
  const week = s.postseason?.currentWeek; need(week && read.data.week === week, 'week');
  const known = new Set(s.rows.map((r) => r.franchiseId));
  need(read.data.games.every((g) => g.length === 2 && g.every((f) => known.has(f.id))), 'games');
  return { week, readAt: read.readAt, teams: read.data.games.flat().map((f) => ({ franchiseId: f.id, started: f.started === true, points: f.started ? f.score : null, playing: f.playing, toPlay: f.toPlay })) };
}

/** This week's starters, as the last read that had them gave them. Only for the week being played, and only teams whose starters are all still active there. */
function earlierLineups(s, was) {
  if (!was || !Number.isInteger(was.week) || (s.postseason && was.week !== s.postseason.currentWeek)) return null;
  const active = new Set(s.rosters.rows.filter((r) => r.rosterStatus === 'ROSTER').map((r) => `${r.franchiseId}|${r.playerId}`));
  const rows = was.rows.filter((l) => l.starters.every((id) => active.has(`${l.franchiseId}|${id}`)));
  return rows.length ? { ...was, rows } : null;
}

/** overlay(snapshot, reads) → a NEW snapshot. reads: { rosters, contracts, injuries, adjustments, transactions, liveScores, games, standings }, each a snapshot from
 *  src/live/reads.js, and weeks: { 16: the `scores` snapshot for Week 16, … } for the weeks after the saved copy.
 *  Two more are used when they are given: allScores, { 16: the `allScores` snapshot for Week 16, … }, and projections for the week being played. Neither is
 *  part of the ribbon's list: without them the saved copy stays, with its own week and date on the page.
 *  Always built from the saved copy, so nothing piles up. memory holds the last answers each part accepted; this function fills it. When a part can't be used
 *  now, its last good answer goes through the SAME checks against the data as it is now. If it still holds, the part keeps it, with its own time in `live`,
 *  and `notUpdated` still names the part. If it doesn't, the saved copy stays. */
export function overlay(snapshot, reads, { adjustmentRows = null, memory = {} } = {}) {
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
  if (snapshot.postseason && snapshot.postseasonLineups && snapshot.seeds) {
    const from = lastFinalWeek(snapshot), known = memory.weeks?.[0].data.lastCompleteWeek; let done = 0;
    use('weeks', ['games'], (r) => { const w = r.data.lastCompleteWeek; need(Number.isInteger(w) && w >= from && (known === undefined || w >= known), 'finished weeks'); done = Math.min(w, snapshot.throughWeek + 3); return {}; });
    for (let w = from + 1; w <= done; w++) {
      try { next = { ...next, ...finishedWeek(next, w, reads.weeks?.[w]) }; live.weeks = Math.min(live.weeks, reads.weeks[w].readAt); } catch (e) { kept.weeks = e instanceof Refused ? e.message : 'unreadable'; if (w === from + 1) delete live.weeks; break; }
    }
    const now = next.postseason.currentWeek;
    if (now > snapshot.postseason.currentWeek && !isFinal(next, now)) { const why = attempt([reads.weeks?.[now]], (r) => pairingsPart(next, r)); if (why) kept.pairings = why; }
  }
  // Everyone's scores and the projections stand beside the league's results, so they are never what makes an update incomplete.
  if (next.everyone && reads.allScores) for (let w = next.everyone.throughWeek + 1; isFinal(next, w) && reads.allScores[w]; w++) if (attempt([reads.allScores[w]], (r) => everyonePart(next, w, r))) break;
  if (reads.projections) for (const r of [reads.projections, memory.projections]) if (r && !attempt([r], (x) => projectionsPart(next, x))) { memory.projections = r; break; }
  if (snapshot.matchups) use('standings', ['standings'], (r) => standingsAgree(next, r));
  use('teams', ['rosters', 'contracts', 'totals'], (r, c, a) => teamsPart(next, r, c, a));
  use('injuries', ['injuries'], (r) => ({ injuries: injuriesPart(next, r, [...next.rosters.rows, ...(next.market?.rows ?? [])]) }));
  if (live.teams) {
    next = { ...next, adjustments: undefined };
    const itemized = (r, rows) => ({ adjustments: adjustmentsPart(next, r, next.contracts, rows.data) });
    // the list explains one salary total, so it only ever goes with the roster read it came with
    if (!kept.teams) { delete memory.adjustments; use('adjustments', ['adjustments', 'entries'], itemized); }
    else { kept.adjustments = 'not read'; if (memory.adjustments && !attempt(memory.adjustments, itemized)) live.adjustments = timeOf(memory.adjustments); }
    // Which week it is decides what a cut costs. An earlier roster read keeps its week only when this update confirms it is still that week.
    const confirmed = !kept.teams || (live.weeks && !kept.weeks && !isFinal(next, next.rosters.week) && next.rosters.week === next.postseason?.currentWeek);
    if (!confirmed) next.rosters = { ...next.rosters, week: null };
    const why = kept.teams ? 'not read' : !Number.isInteger(next.liveLineups.week) ? 'week not read' : reads.rosters.why ? 'not read' : null;
    if (why) { kept.lineups = why; next.liveLineups = earlierLineups(next, memory.lineups) ?? { ...next.liveLineups, rows: [] }; } else memory.lineups = next.liveLineups;
  }
  if (live.teams && snapshot.transactions) use('moves', ['transactions'], (r) => movesPart(snapshot, next, r));
  if (!isFinal(next, next.postseason?.currentWeek)) use('week', ['liveScores'], (r) => ({ liveWeek: weekPart(next, r) }));
  return Object.freeze({ ...next, live: Object.freeze(live), notUpdated: Object.freeze(kept) });
}
