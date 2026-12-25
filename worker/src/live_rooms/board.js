// The reader and the board. MFL's list is copied into one stored row per event; every screen gets that row, and MFL is asked once however many screens there are.
//
//   • The board is written only when what MFL shows has changed. A read that finds nothing new writes one short row: when MFL was last read.
//   • One read at a time: whoever asks first after the wait claims the read. The rest get the board as it is.
//   • MFL's servers don't always agree with each other for a moment. A list that lacks a record the board already has doesn't shrink the board. The board waits,
//     says it is behind, and takes the shorter list only after MFL has kept showing it (the commissioner took something back). An auction's list that has gone empty,
//     or lost many records at once, is never taken: that is a list that didn't come back whole.
//   • Every write names the version it started from, so a slower read can't put an older board over a newer one.
import { EVENTS, HOUR, AUCTION_RULES, etDay, etHour, nominationWindow } from "./rules.js";
import { readAuction, publicRecords, recordKey, ofThisEvent, stillOpen } from "./auction.js";
import { readDraft, openingOrder } from "./draft.js";
import { standing } from "./money.js";
import { NotRead, auctionRecords, teamNames, draftRecords, rosterMap, adjustmentTotals, directory } from "./read_mfl.js";
import { getAuctionCalendar, etWallClockToUnix } from "../auction_calendar.js";

export const READ_EVERY = Object.freeze({ day: 20000, night: 300000 });
export const DOUBT = Object.freeze({ reads: 5, ms: 120000, mostLost: 5 });
const TEAMS_EVERY = 600000, NAMES_KEPT = 600000, MFL_WAIT = 8000, DAY = 24 * HOUR;
export const TEAMS = Object.freeze(Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(4, "0")));

/** MFL, asked once with a time limit. An error, a refusal or no answer is a failed read. */
export function reader(d, season) {
  return async (type, params = {}) => {
    let timer;
    const late = new Promise((_, no) => { timer = setTimeout(() => no(new NotRead(`${type} timed out`)), d.mflWaitMs || MFL_WAIT); });
    try {
      const v = await Promise.race([d.mfl(season, type, params), late]);
      if (!v || typeof v !== "object") throw new NotRead(type);
      return v;
    } catch (e) { throw e instanceof NotRead ? e : new NotRead(type); }
    finally { clearTimeout(timer); }
  };
}

/**
 * The owner's own MFL page: {maximums: Map of player → dollars, tied, count}. tied and count are MFL's own totals from the same page (the money tied up in leading bids,
 * and on how many players), and what was read has to add up to them: a page that came back without some of its rows would hide money. With the same time limit, so
 * a page that never answers holds nobody up.
 */
export async function ownPageOf(d, who) {
  let timer;
  const late = new Promise((_, no) => { timer = setTimeout(() => no(new NotRead("own page timed out")), d.mflWaitMs || MFL_WAIT); });
  try {
    const page = await Promise.race([d.ownPage(who), late]);
    if (!page || !(page.maximums instanceof Map)) throw new NotRead("own page");
    if (!Number.isFinite(page.tied) || [...page.maximums.values()].reduce((n, x) => n + x, 0) !== page.tied || (page.count !== null && page.count !== page.maximums.size)) throw new NotRead("own page");
    return page;
  } catch (e) { throw e instanceof NotRead ? e : new NotRead("own page"); }
  finally { clearTimeout(timer); }
}

/** When each event runs, from the commissioner's calendar: {id, opensAt, until, ...} or null when its date isn't set for this season. An unreadable calendar throws. */
export async function eventTimes(d, league, season, id) {
  const cal = await getAuctionCalendar(d.env, league);
  if (cal.read_error) throw new NotRead("calendar");
  const at = (key) => { const u = etWallClockToUnix(cal.faa[key]); return u && etDay(u * 1000).slice(0, 4) === season ? u * 1000 : null; };
  const faa = at("faa_open_at");
  if (id === "faa") {
    const last = at("faa_nom_deadline_at"), end = at("faa_close_at");
    return faa ? { id, opensAt: faa, lastNominationDay: last ? etDay(last) : null, contractDeadline: at("contract_deadline_at"), until: (end || faa + 21 * DAY) + 7 * DAY } : null;
  }
  if (id === "era") {
    const opensAt = at("era_open_at"), end = at("era_close_at"); if (!opensAt) return null;
    const until = (end || opensAt + 10 * DAY) + 3 * DAY;
    return { id, opensAt, windows: AUCTION_RULES.era.windows, until: faa ? Math.min(until, faa - 1) : until };
  }
  const opensAt = at("rookie_draft_at");
  return opensAt ? { id, opensAt, until: opensAt + 30 * DAY } : null;
}

const KEY = "league_id=? AND season=? AND event=?";
export const SQL = Object.freeze({
  reader: `SELECT version, digest, claimed_at, read_at, teams_at, doubt, doubt_since, doubt_count FROM room_reader WHERE ${KEY}`,
  board: `SELECT version, changed_at, body FROM room_board WHERE ${KEY}`,
  claim: `INSERT INTO room_reader (league_id, season, event, claimed_at) VALUES (?1,?2,?3,?4) ON CONFLICT (league_id, season, event) DO UPDATE SET claimed_at=excluded.claimed_at WHERE room_reader.claimed_at<=?5`,
  rest: `UPDATE room_reader SET claimed_at=? WHERE ${KEY}`,
  same: `UPDATE room_reader SET read_at=MAX(COALESCE(read_at,0),?), doubt=NULL, doubt_since=NULL, doubt_count=0 WHERE ${KEY} AND version=?`,
  doubt: `UPDATE room_reader SET doubt_since=CASE WHEN doubt=?1 THEN doubt_since ELSE ?2 END, doubt_count=CASE WHEN doubt=?1 THEN doubt_count+1 ELSE 1 END, doubt=?1 WHERE league_id=?3 AND season=?4 AND event=?5 AND version=?6 RETURNING doubt_since, doubt_count`,
  putBoard: `INSERT INTO room_board (league_id, season, event, version, changed_at, body) VALUES (?1,?2,?3,?4,?5,?6) ON CONFLICT (league_id, season, event) DO UPDATE SET version=excluded.version, changed_at=excluded.changed_at, body=excluded.body WHERE room_board.version=excluded.version-1`,
  putReader: `INSERT INTO room_reader (league_id, season, event, version, digest, claimed_at, read_at, teams_at) VALUES (?1,?2,?3,?4,?5,?6,?6,?7) ON CONFLICT (league_id, season, event) DO UPDATE SET version=excluded.version, digest=excluded.digest, read_at=excluded.read_at, teams_at=excluded.teams_at, doubt=NULL, doubt_since=NULL, doubt_count=0 WHERE room_reader.version=excluded.version-1`,
  addEvent: "INSERT INTO room_events (league_id, season, event, record, first_seen_at) VALUES (?,?,?,?,?) ON CONFLICT (league_id, season, event, record) DO UPDATE SET gone_at=NULL WHERE room_events.gone_at IS NOT NULL",
  seen: "SELECT record FROM room_seen WHERE league_id=?1 AND season=?2 AND event=?3 AND seen_at>=MIN(?4, COALESCE((SELECT read_at FROM room_reader WHERE league_id=?1 AND season=?2 AND event=?3), 0))",
  addSeen: "INSERT INTO room_seen (league_id, season, event, seen_at, record) VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING",
  takenBack: `SELECT 1 AS yes FROM room_events WHERE ${KEY} AND record=? AND gone_at IS NOT NULL`,
  goneEvent: `UPDATE room_events SET gone_at=? WHERE ${KEY} AND record=?`,
});

async function digestOf(text) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(b)].slice(0, 16).map((x) => x.toString(16).padStart(2, "0")).join("");
}
const pickKey = (p) => `P|${p.slice(0, 5).join("|")}`, tradeKey = (t) => `T|${t[0]}|${t[1]}|${t[2]}|${t[3].join(",")}|${t[4].join(",")}`;
/** The records of a stored or fresh board, as keys. Everything here is MFL's own public record. */
export const keysOf = (id, list) => (id === "draft" ? [...list.picks.map(pickKey), ...list.trades.map(tradeKey)] : list.records.map(recordKey));

/** MFL's list for one event, now. */
async function readList(d, league, season, event, whose = "names") {
  const mfl = reader(d, season);
  if (event.id === "draft") {
    const [results, trades] = await Promise.all([mfl("draftResults"), mfl("transactions", { TRANS_TYPE: "TRADE" })]);
    const r = draftRecords(results, trades, { season, from: event.opensAt });
    return { order: openingOrder(r.holders, r.trades), holders: r.holders, picks: r.picks, trades: r.trades, unread: r.unread };
  }
  const memoKey = `${whose}|${league}|${season}`, kept = d.memo.get(memoKey), now = d.nowMs();
  const [answer, names] = await Promise.all([mfl("transactions", { TRANS_TYPE: "AUCTION_INIT,AUCTION_BID,AUCTION_WON" }), kept && now >= kept.at && now < kept.at + NAMES_KEPT ? kept.names : mfl("league").then(teamNames)]);
  if (!kept || kept.names !== names) d.memo.set(memoKey, { names, at: now });
  const r = auctionRecords(answer, { names, from: event.opensAt });
  return { records: ofThisEvent(r.records, event), unread: r.unread };
}
/** Rosters, adjustments and the positions the board doesn't have yet. */
export async function readTeams(d, season, board, pos = {}) {
  const mfl = reader(d, season), [rosters, adjustments] = await Promise.all([mfl("rosters").then(rosterMap), mfl("salaryAdjustments").then(adjustmentTotals)]);
  const want = [...new Set([...rosters.keys(), ...board.open.map((p) => p.playerId)])].filter((id) => !(id in pos)), next = { ...pos };
  if (want.length) for (const [id, p] of directory(await mfl("players", { PLAYERS: want.join(","), DETAILS: "1" }))) next[id] = p.pos;
  return { rosters, adjustments, pos: next };
}
/** Where one team stands. holds(player) gives what each leading bid ties up. */
export function teamStanding({ rosters, adjustments, pos }, board, team, holds) {
  const roster = []; for (const [id, p] of rosters) if (p.team === team) roster.push({ status: p.status, salary: p.salary, pos: pos[id] || null });
  return standing({ roster, adjustments: adjustments[team], leading: board.open.filter((p) => p.leader === team).map((p) => ({ holds: holds(p), pos: pos[p.playerId] || null })) });
}
/** What everyone may know about every team's room: at most, because only the public prices are counted. */
function publicTeams(read, board) {
  return TEAMS.map((team) => {
    const t = teamStanding(read, board, team, (p) => p.price);
    return { team, roomAtMost: t.available, size: t.size, taxi: t.taxi, ir: t.ir, unknownPositions: t.unknown, counts: t.counts, salary: t.salary, adjustments: t.adjustments };
  });
}

const wait = (now) => (etHour(now) >= 8 ? READ_EVERY.day : READ_EVERY.night);
/** Nothing can change on this board soon: not scheduled, not near its opening, over, or every pick made. */
const quiet = (event, now, list = null) => !event || now < event.opensAt - HOUR || (now > event.until && !(list && list.records && stillOpen(list.records, event, now))) || !!(list && list.holders && list.picks.length === list.holders.length);

/** Stores what MFL shows, if it is new. now is when MFL was asked, not when it answered: a slow answer is an old one. → {board (what is stored now), version, state: 'same' | 'new' | 'behind'}. Throws when the store can't be read or written. */
async function store(d, league, season, event, list, now) {
  const db = d.env.UPS_MFL_DB, at = [league, season, event.id];
  const keys = keysOf(event.id, list), digest = await digestOf(JSON.stringify([event, event.id === "draft" ? [list.order, list.holders, list.picks, list.trades] : list.records, list.unread]));
  for (let tries = 0; tries < 3; tries++) {
    const was = await db.prepare(SQL.reader).bind(...at).first(), version = was ? Number(was.version) : 0;
    const teamsDue = event.id === "faa" && !quiet(event, now, list) && !(was && was.teams_at && now - Number(was.teams_at) < TEAMS_EVERY);
    if (was && version && was.digest === digest && !teamsDue) {
      const done = await db.prepare(SQL.same).bind(now, ...at, version).run();
      if (done.meta.changes) return { version, state: "same", list };
      continue;
    }
    const old = version ? await db.prepare(SQL.board).bind(...at).first() : null, stored = old ? JSON.parse(old.body) : null;
    if (version && (!old || Number(old.version) !== version)) continue;   // another read is moving it
    const have = new Set(keys), before = stored ? keysOf(event.id, stored) : [], missing = before.filter((k) => !have.has(k));
    if (missing.length) {
      const doubt = await db.prepare(SQL.doubt).bind(digest, now, ...at, version).first();
      if (!doubt) continue;
      if ((list.records && (!list.records.length || missing.length > DOUBT.mostLost)) || Number(doubt.doubt_count) < DOUBT.reads || now - Number(doubt.doubt_since) < DOUBT.ms) return { version, state: "behind" };
    }
    const body = event.id === "draft" ? { event, order: list.order, holders: list.holders, picks: list.picks, trades: list.trades, unread: list.unread } : { event, records: list.records, unread: list.unread };
    let teamsAt = was ? was.teams_at : null;
    if (event.id === "faa") {
      const board = readAuction(list.records, { event, now }), pos = (stored && stored.pos) || {};
      try { const read = await readTeams(d, season, board, pos); Object.assign(body, { teams: publicTeams(read, board), pos: read.pos, teamsAt: now }); teamsAt = now; }
      catch (e) {
        if (!(e instanceof NotRead)) throw e;
        // nothing happened in the auction since the last figures, so they stand, with their own time on them; tried again on the next read
        if (stored && was.digest === digest && stored.teams) { await db.prepare(SQL.same).bind(now, ...at, version).run(); return { version, state: "same", list }; }
        Object.assign(body, { teams: null, pos, teamsAt: null }); teamsAt = null;   // the auction moved on: no figure is better than an old one
      }
      const same = stored && was.digest === digest && JSON.stringify([stored.teams, stored.pos]) === JSON.stringify([body.teams, body.pos]);
      if (same) {
        const done = await db.prepare(`UPDATE room_reader SET read_at=?, teams_at=?, doubt=NULL, doubt_since=NULL, doubt_count=0 WHERE ${KEY} AND version=?`).bind(now, teamsAt, ...at, version).run();
        if (done.meta.changes) return { version, state: "same", list };
        continue;
      }
    }
    const known = new Set(before), added = keys.filter((k) => !known.has(k));
    const done = await db.batch([
      db.prepare(SQL.putBoard).bind(...at, version + 1, now, JSON.stringify(body)),
      db.prepare(SQL.putReader).bind(...at, version + 1, digest, now, teamsAt),
      ...added.map((k) => db.prepare(SQL.addEvent).bind(...at, k, now)), ...missing.map((k) => db.prepare(SQL.goneEvent).bind(now, ...at, k)),
    ]);
    if (done[0].meta.changes && done[1].meta.changes) return { version: version + 1, state: "new", list, added };
  }
  throw new NotRead("the board moved while it was being saved");
}
/** How long a record only a request has seen is expected in the next list, and at least until the shared board has been read again. */
const SEEN_FOR = 300000;
/**
 * MFL's list for one owner's request: {event, list}, or null when the event has no date. The shared board, its version, its "last read" time and its cache stay exactly as they
 * were: a read out of step with no new record in it would tell everyone that somebody had just raised a maximum nobody can see. The board gets what this read found at its
 * own next read. A list that lacks something the board has, or something another request saw since the board was last read (and in the last few minutes, whatever the board says), is from a server that is behind: not one to act on.
 */
export async function readFor(d, who, id) {
  const event = await eventTimes(d, who.league, who.season, id); if (!event) return null;
  const asked = d.nowMs(), list = await readList(d, who.league, who.season, event, "asked"), db = d.env.UPS_MFL_DB, at = [who.league, who.season, id], keys = new Set(keysOf(id, list));
  const [row, seen] = await Promise.all([db.prepare(SQL.board).bind(...at).first(), db.prepare(SQL.seen).bind(...at, asked - SEEN_FOR).all()]);
  const known = new Set(row ? keysOf(id, JSON.parse(row.body)) : []), lately = new Set(seen.results.map((r) => r.record));
  for (const k of known) if (!keys.has(k)) throw new NotRead("behind");
  // one the board has had and MFL has since taken back isn't missing
  for (const k of lately) if (!keys.has(k) && !(await db.prepare(SQL.takenBack).bind(...at, k).first())) throw new NotRead("behind");
  const added = [...keys].filter((k) => !known.has(k) && !lately.has(k));
  if (added.length) await db.batch(added.map((k) => db.prepare(SQL.addSeen).bind(...at, asked, k)));
  if (d.onList) await d.onList(who.league, who.season, event, list, asked, who.fid);
  return { event, list };
}
/** Reads MFL and stores what it shows: the shared reader's, and nobody else's. */
async function readNow(d, league, season, id, event = undefined) {
  const times = event === undefined ? await eventTimes(d, league, season, id) : event;
  if (!times) return { event: null, state: "not_scheduled" };
  const asked = d.nowMs(), out = await store(d, league, season, times, await readList(d, league, season, times), asked);
  // also when nothing is new: the read that first saw a change may have stopped before it settled what the change settles
  if (out.list && d.onList) await d.onList(league, season, times, out.list, asked);
  return { event: times, ...out };
}
/** The shared reader: reads MFL if it is time and nobody else is. Never throws: a failed read leaves the board, and its age, as they were. led: this call did the reading. */
export async function keepUp(d, league, season, id) {
  const db = d.env.UPS_MFL_DB, now = d.nowMs(), row = await db.prepare(SQL.reader).bind(league, season, id).first();
  const every = row && row.doubt ? READ_EVERY.day : wait(now);
  if (row && now - Number(row.claimed_at) < every) return row;
  let claimed;
  try { claimed = (await db.prepare(SQL.claim).bind(league, season, id, now, now - every).run()).meta.changes; } catch { return row; }
  if (!claimed) return row && { ...row, claimed_at: now };   // somebody else's question took it on, a moment ago
  try {
    const r = await readNow(d, league, season, id);
    if (quiet(r.event, now, r.list)) await db.prepare(SQL.rest).bind(Math.min(now + READ_EVERY.night - every, r.event && now < r.event.opensAt ? r.event.opensAt - every : Infinity), league, season, id).run();
  } catch (e) { console.warn(`[rooms] ${id}: MFL not read (${e instanceof NotRead ? e.message : "store"})`); }
  const after = await db.prepare(SQL.reader).bind(league, season, id).first();
  return after ? { ...after, led: true } : after;
}

/** What everyone may see of a stored board: MFL's own public record, less the name of any team whose losing bid raised a price. */
export function publicBody(id, body) {
  if (id === "draft") return { event: body.event, order: body.order, holders: body.holders, picks: body.picks, trades: body.trades };
  return { event: body.event, records: publicRecords(body.records), teams: body.teams || null, teamsReadAt: body.teamsAt || null };
}
/** Whether a room is known to be over: nothing left to nominate, to win or to pick. A last nomination day nobody has set is not "over". */
export function roomClosed(id, body, now) {
  if (!body || !body.event || now < body.event.opensAt) return false;
  if (id === "draft") return readDraft({ ...body, opensAt: body.event.opensAt }, now).done || now > body.event.until;
  if (readAuction(body.records, { event: body.event, now }).open.length) return false;
  return now > body.event.until || ((id !== "faa" || !!body.event.lastNominationDay) && nominationWindow(body.event, now).phase === "over");
}
/** The records that don't fit, for the commissioner. */
export function problemsOf(id, body, now) {
  const found = id === "draft" ? readDraft({ ...body, opensAt: body.event.opensAt }, now).problems.map((p) => ({ what: typeof p.what === "string" ? p.what : p.what.slice(0, 4).join("|"), why: p.why }))
    : readAuction(body.records, { event: body.event, now }).problems.map((p) => ({ what: recordKey(p.record), why: p.why }));
  if (id === "faa" && !Number.isFinite(body.event.contractDeadline)) found.push({ what: "The contract deadline isn’t on the calendar", why: "the roster limit goes from 35 to 30 then, so every bid is refused until it is set" });
  if (id === "faa" && !body.event.lastNominationDay) found.push({ what: "The last nomination day isn’t on the calendar", why: "every nomination is refused until it is set" });
  if (body.unread) found.push({ what: `${body.unread} in MFL’s list`, why: "couldn’t be understood and aren’t on the board" });
  return found;
}
export { EVENTS };
