// contract_incidents.js — the contract submissions MFL never confirmed: listed for the commissioner, told to him once, and settled by him.
//
// The send itself is the record (contract_send_once.js): what was asked, who asked and when, the contract before, and what came back. While one is open no
// other contract goes in for that player. Only the commissioner settles it, with a reason; time never does. Settling sends nothing to MFL.
//
// Reading compares him with MFL as it is now and writes nothing. If he was traded, cut or got another contract meanwhile, that is said beside it: those moves
// are never held up. Once settled, the whole of it is kept under its own key.
import { himself, NOT_KNOWN, playerPrefix, PREFIX, sameContract, sameTerms, when } from "./contract_send_once.js";
import { RELEASE_QUIET_MS, RUNS_TABLE } from "./owner_extension.js";
import { MYM_RUNS_TABLE } from "./owner_mym.js";

export const TEAM_WAITING_PATH = "/api/contracts/unconfirmed";
const SETTLED = "contract_settled:", MIN_REASON = 5, SENDING_MS = 120000, TRY_MS = 300000, RUNS = { "owner-extension": RUNS_TABLE, "owner-mym": MYM_RUNS_TABLE };
const s = (v) => String(v == null ? "" : v).trim(), missing = (e) => /no such table/i.test(s(e && e.message));
const KIND = { extension: "Extension", mym: "Mid-Year Multi", myac: "Multi-Year Contract", restructure: "Restructure", tag: "Tag", untag: "Untag" };
const kindLabel = (k) => KIND[k] || "Contract change";
const CAUSE = {
  no_answer: "MFL didn't answer.", not_read_back: "MFL answered, but his contract couldn't be read back.", accepted_not_shown: "MFL accepted it, but his contract didn't show it.",
  unclear_answer: "MFL's answer wasn't clear.", unfinished: "The request stopped before MFL's answer was on file.",
};
const OUTCOMES = { landed: "It landed", not_landed: "It didn't land", fixed: "Fixed on MFL" };
/** A send, from its row. sending: it may still be on its way, so it isn't an incident yet. */
function openOne(row, now) {
  const v = JSON.parse(row.value), sent = Date.parse(v.sent_at_utc);
  if (!Number.isFinite(sent) || !v.about) throw new Error("unreadable");
  return { key: row.key, ...v, ...v.about, sent, sending: !v.http && now - sent < SENDING_MS, cause: (v.back && v.back.cause) || "unfinished" };
}
async function openRows(db, [from, to]) {
  try {
    const r = await db.prepare(`SELECT key, value FROM ups_settings WHERE key >= ? AND key < ? AND ${NOT_KNOWN}`).bind(from, to).all();
    if (!r || !Array.isArray(r.results)) throw new Error("unreadable");
    return r.results;
  } catch (e) { if (missing(e)) return []; throw e; }
}
const ofLeague = (leagueId) => himself(`${PREFIX}${s(leagueId)}:`);
const years = (n) => `${n} year${Number(n) === 1 ? "" : "s"} left`, inWords = (c) => (c ? [`$${Number(c.salary || 0).toLocaleString("en-US")}`, years(c.contractYear || 0), c.contractStatus, c.contractInfo].filter(Boolean).join(" · ") : "no contract on MFL's list");

/**
 * One private message for each open incident, of this player or (no playerId) of the whole league, however often it is asked for again. `send(text)` → how
 * many got it. It never throws and changes no outcome. A try is on file before it starts and the message only once somebody got it, so one that failed or
 * never finished is tried again: with his next request, and every hour (scheduled(), index.js). At worst, a message comes twice.
 */
export async function tellCommissioner(db, { leagueId, playerId }, now, send) {
  const at = new Date(now).toISOString(), stale = new Date(now - TRY_MS).toISOString();
  let rows; try { rows = await openRows(db, playerId ? himself(playerPrefix(leagueId, playerId)) : ofLeague(leagueId)); } catch (e) { return void console.warn("[contract-incident] the commissioner wasn't told:", s(e && e.message)); }
  for (const row of rows) try {
    const x = openOne(row, now); if (x.sending || x.told_at_utc) continue;
    const mine = await db.prepare(`UPDATE ups_settings SET value = json_set(value, '$.telling_at_utc', ?) WHERE key = ? AND ${NOT_KNOWN} AND json_extract(value, '$.told_at_utc') IS NULL AND COALESCE(json_extract(value, '$.telling_at_utc'), '') < ?`).bind(at, row.key, stale).run();
    if (Number(mine?.meta?.changes) !== 1) continue;
    const got = await Promise.resolve().then(() => send([`⚠️ **Contract not confirmed: ${x.player_name || `player ${x.player_id}`}**`,
      `${kindLabel(x.kind)} for ${x.team_name || `team ${x.franchise_id}`}, entered by the ${x.by === "owner" ? "owner" : "commissioner"} ${when(x.asked_at_utc)}. ${CAUSE[x.cause]}`,
      `Asked: ${inWords(x.asked)}`, `Before: ${inWords(x.before)}`,
      "No new contract goes in for him until you settle it: Commissioner Dashboard, Health tab. Trades, cuts, claims, taxi, IR and lineups work as usual."].join("\n"))).catch(() => 0);
    await db.prepare(`UPDATE ups_settings SET value = ${got ? "json_set(json_remove(value, '$.telling_at_utc'), '$.told_at_utc', ?1)" : "json_remove(value, '$.telling_at_utc')"} WHERE key = ?2 AND json_extract(value, '$.telling_at_utc') = ?1`).bind(at, row.key).run();
  } catch (e) { console.warn("[contract-incident] the commissioner wasn't told:", s(e && e.message)); }
}

/** The rows of a salary import whose player has one open: [{ key, sending, player_id, player_name, contract, asked_at }]. Throws when that can't be read. */
export async function openAmong(db, leagueId, rows, now) {
  const ids = new Set(rows.map((r) => s(r.id)));
  return (await openRows(db, ofLeague(leagueId))).filter((r) => ids.has(r.key.split(":")[2])).map((row) => {
    let x = {}; try { x = openOne(row, now); } catch (_) { /* unreadable: still open */ }
    return { key: row.key, sending: !!x.sending, player_id: row.key.split(":")[2], player_name: x.player_name || "", contract: kindLabel(x.kind), asked_at: x.asked_at_utc || "" };
  });
}
/**
 * The last look before a salary import is sent. null: it may go. A player with one open stops all of it, unless the commissioner names every such player and
 * says why: `over` = { acknowledged: true, player_ids, reason }. That is added to the incident's own record first, and the incident stays open.
 */
export async function importOver(db, { leagueId, rows, over, now }) {
  const why = s(over && over.reason).slice(0, 500), named = new Set((Array.isArray(over && over.player_ids) ? over.player_ids : []).map(s));
  try {
    const open = await openAmong(db, leagueId, rows, now), players = open.map(({ key, sending, ...x }) => x);
    if (!open.length) return null;
    if (open.some((x) => x.sending)) return answer(409, false, "contract_being_sent", "Nothing was sent. A contract for one of these players went to MFL less than two minutes ago. Try again shortly.", { players });
    if (!over || over.acknowledged !== true || open.some((x) => !named.has(x.player_id))) return answer(409, false, "contract_not_settled", "Nothing was sent. These players have a contract MFL never confirmed. Settle them in the Commissioner Dashboard, leave them out, or send this again with override_unsettled: { acknowledged: true, player_ids: [each of them], reason }.", { players });
    if (why.length < MIN_REASON) return answer(400, false, "reason_required", "Nothing was sent. Say why, in a few words. It's kept on the record.", { players });
    const at = new Date(now).toISOString(), kept = await db.batch(open.map((x) => { const { id, ...terms } = rows.find((r) => s(r.id) === x.player_id);
      return db.prepare(`UPDATE ups_settings SET value = json_set(value, '$.imports', json_insert(COALESCE(json_extract(value, '$.imports'), '[]'), '$[#]', json(?))) WHERE key = ? AND ${NOT_KNOWN}`).bind(JSON.stringify({ at_utc: at, reason: why, terms }), x.key); }));
    return kept.every((k) => Number(k?.meta?.changes) === 1) ? null : answer(409, false, "changed_since_check", "Nothing was sent. One of these contracts was just settled. Try again.", { players });
  } catch (e) { console.warn("[contract-incident] import not sent:", s(e && e.message)); return answer(503, false, "store_unavailable", "The record of unconfirmed contracts couldn't be read or saved, so nothing was sent. Try again in a moment."); }
}

/**
 * For one team's own contract page: which of its players have one waiting. No terms and nothing from MFL's answer. MFL is read only when there is one, so
 * that it is his team now that sees it (after a trade, the new one); if MFL can't be read, the team it was sent for.
 */
export async function teamWaiting(db, { leagueId, franchiseId, live }, now) {
  const seasons = {}, open = (await openRows(db, ofLeague(leagueId))).flatMap((r) => { try { return [openOne(r, now)]; } catch (_) { return []; } }).filter((x) => !x.sending);   // one that can't be read is on the commissioner's list
  for (const x of open) seasons[x.season] ||= await live(x.season).catch(() => ({ contracts: null, teams: null }));
  return open.filter((x) => { const on = nowOf(x, seasons[x.season]); return (on.team === undefined ? x.franchise_id : on.team) === franchiseId; }).map((x) => {
    const whose = x.by !== "owner" ? "the commissioner's" : x.franchise_id === franchiseId ? "your" : "his last team's", kind = kindLabel(x.kind);
    return { player_id: x.player_id, player_name: x.player_name, kind, asked_at: x.asked_at_utc, asked_by: x.by,
      message: `${x.player_name || "A player"}: MFL hasn't confirmed ${whose} ${KIND[x.kind] ? kind : kind.toLowerCase()} from ${when(x.asked_at_utc)}. The commissioner is checking it. No new contract goes in for him until then; you can still trade, cut or start him.` };
  });
}

// Him on MFL now. live(season) → { contracts: rows | null, teams: { fid: [player ids] } | null }.
function nowOf(x, live) {
  const row = live.contracts && live.contracts.find((p) => s(p.id) === x.player_id);
  const contract = live.contracts ? (row ? { salary: s(row.salary), contractYear: s(row.contractYear), contractStatus: s(row.contractStatus), contractInfo: s(row.contractInfo) } : null) : undefined;
  const team = live.teams ? (Object.keys(live.teams).find((f) => live.teams[f].includes(x.player_id)) || "") : undefined;
  const read = contract !== undefined && team !== undefined, shows = !read ? "unread" : contract && sameTerms(contract, x.asked) ? "asked" : sameContract(contract || { found: false }, x.before || { found: false }) ? "before" : "other";
  const differs = [];
  if (read && team !== x.franchise_id) differs.push(team ? `He is on team ${team} now, not ${x.franchise_id}: a trade or a new pickup since then.` : `He is on no team now: cut or taken off team ${x.franchise_id} since then.`);
  if (shows === "other") differs.push(contract ? "MFL shows a contract that is neither the one asked for nor the one before." : "MFL shows no contract for him now.");
  return { read, contract, team, shows, differs, seen: read ? JSON.stringify([team, contract]) : "" };
}
const SHOWS = { asked: "MFL shows the contract that was asked for.", before: "MFL still shows the contract from before.", other: "MFL shows something else.", unread: "MFL couldn't be read just now. Check again in a moment." };

/** { items, errors }, in the shape of the unresolved charges (unresolved_charges.js). names(ids) → { id: name } fills in what the request didn't carry. */
export async function readContractIncidents(db, { leagueId, now, live, names }) {
  const out = { items: [], errors: [] }, open = [];
  try { for (const row of await openRows(db, ofLeague(leagueId))) { try { open.push(openOne(row, now)); } catch (_) { out.errors = ["contracts"]; } } } catch (_) { return { items: [], errors: ["contracts"] }; }
  const unnamed = [...new Set(open.filter((x) => !x.player_name).map((x) => x.player_id))], known = unnamed.length && names ? await Promise.resolve().then(() => names(unnamed)).catch(() => null) : null;
  const seasons = {}; for (const x of open) seasons[x.season] ||= await live(x.season).catch(() => ({ contracts: null, teams: null }));
  for (const x of open.sort((a, b) => a.sent - b.sent)) {
    const on = nowOf(x, seasons[x.season]), name = x.player_name || (known && s(known[x.player_id])) || `Player ${x.player_id}`;
    out.items.push({ kind: "contract", kind_label: "Contract", charge_id: x.key, franchise_id: x.franchise_id, player_id: x.player_id, player_name: name, label: `${kindLabel(x.kind)}: ${name}`, season: x.season, amount: null,
      sent_at: x.sent_at_utc, asked_at: x.asked_at_utc, asked_by: x.by, cause: CAUSE[x.cause], mfl_status: (x.back && x.back.mfl_status) || 0, mfl_answer: (x.back && x.back.mfl_answer) || "",
      asked: x.asked, before: x.before, read_back: (x.back && x.back.seen) || null, now: on.contract || null, team_now: on.team === undefined ? null : on.team, now_read: on.read, shows: on.shows, seen: on.seen, discrepancies: on.differs, imports: x.imports || [],
      sending: x.sending, state: x.sending ? "sending_now" : "outcome_unknown", state_label: x.sending ? "Being sent now" : "Sent, not confirmed",
      note: [x.sending ? "It was sent less than two minutes ago." : CAUSE[x.cause], SHOWS[on.shows], ...on.differs, "No new contract goes in for him until you settle it in the Commissioner Dashboard."].join(" "), cap_room: "Settling it sends nothing to MFL." });
  }
  return out;
}

const answer = (http, ok, error, message, more) => ({ http, body: { ok, ...(error ? { error } : {}), message, ...more } });
const TAGS = " If the league's own tag record doesn't have it, enter it once more: he already has the terms, so nothing goes to MFL.";
/**
 * The commissioner's word on one. The caller has proven him; `by` is who that was. `seen` is what "Check MFL now" showed him: if MFL shows something else by
 * now, he looks again first. → { http, body }, and `applied` (the path of an owner's own request whose history is still to be written).
 */
export async function resolveContractIncident(db, { leagueId, id, outcome, reason, seen, by, now, live }) {
  const why = s(reason).slice(0, 500), key = s(id);
  if (!OUTCOMES[outcome]) return answer(400, false, "bad_outcome", "Say whether it landed, didn't land, or you fixed it on MFL.");
  if (why.length < MIN_REASON) return answer(400, false, "reason_required", "Say why, in a few words. It's kept on the record.");
  const NOT_SAVED = answer(502, false, "not_saved", "That couldn't be saved, so it is still open. Try again in a moment.");
  let x;
  try {
    const row = (await openRows(db, ofLeague(leagueId))).find((r) => r.key === key);
    if (!row) return answer(404, false, "not_open", "That one isn't open any more. Reload the list.");
    x = openOne(row, now);
  } catch (_) { return answer(502, false, "list_unreadable", "The record couldn't be read, so nothing was changed. Try again in a moment."); }
  if ((!x.http || outcome === "not_landed") && now - x.sent < RELEASE_QUIET_MS) return answer(409, false, "too_soon", `It was sent less than ${RELEASE_QUIET_MS / 60000} minutes ago; MFL may still apply it. Check again later.`);
  const on = nowOf(x, await live(x.season).catch(() => ({ contracts: null, teams: null })));
  if (!on.read) return answer(503, false, "mfl_unreadable", "MFL couldn't be read, so it is still open. Try again in a moment.");
  if (on.seen !== s(seen)) return answer(409, false, "changed_since_check", "MFL shows something else than when you checked. Check MFL again, then choose.");
  if (outcome === "not_landed" && on.shows === "asked") return answer(409, false, "it_landed", "MFL shows the contract that was asked for, so it landed.");
  if (outcome === "landed" && on.shows === "before") return answer(409, false, "it_did_not_land", "MFL still shows the contract from before, so it hasn't landed.");

  const at = new Date(now).toISOString(), done = { outcome, reason: why, by: s(by), at_utc: at, mfl_showed: { team: on.team, contract: on.contract } };
  const said = `The commissioner settled this one (${OUTCOMES[outcome].toLowerCase()}), so this request wasn't sent. If he still needs a new contract, reload the player and enter it again.`;
  const still = `key = ? AND ${NOT_KNOWN} AND json_extract(value, '$.sent_at_utc') = ?`, mine = [key, x.sent_at_utc], table = RUNS[x.path];
  // an owner's own request: applied when it landed; when a Mid-Year Multi was entered by hand it still counts for his team; otherwise it can be asked again
  const state = outcome === "landed" || on.shows === "asked" ? "applied" : outcome === "fixed" && x.path === "owner-mym" && /MYM/i.test(s(on.contract && on.contract.contractStatus)) ? "released" : "expired";
  try {
    const all = await db.batch([
      db.prepare(`INSERT INTO ups_settings (key, value, updated_at) SELECT ?, json_set(value, '$.settled', json(?)), ? FROM ups_settings WHERE ${still} ON CONFLICT(key) DO NOTHING`).bind(`${SETTLED}${key.slice(PREFIX.length)}:${x.sent_at_utc}`, JSON.stringify(done), at, ...mine),
      ...(table ? [db.prepare(`UPDATE ${table} SET state = ?, detail = ?, settled_at_utc = ?, updated_at_utc = ? WHERE league_id = ? AND season = ? AND player_id = ? AND state IN ('sending', 'unconfirmed', 'released') AND EXISTS (SELECT 1 FROM ups_settings WHERE ${still})`)
        .bind(state, `settled:${outcome}`, at, at, s(leagueId), x.season, x.player_id, ...mine)] : []),
      db.prepare(`UPDATE ups_settings SET value = json_patch(value, ?), updated_at = ? WHERE ${still}`).bind(JSON.stringify({ http: 409, body: { ok: false, status: "validation_fail", error: said, reason: said, code: "settled", details: { reason: said, code: "settled" } }, answered_at_utc: at, about: null, back: null }), at, ...mine),
    ]);
    const changed = all[all.length - 1];
    if (Number(changed?.meta?.changes) !== 1) return answer(404, false, "not_open", "That one isn't open any more. Reload the list.");
  } catch (e) { console.error("[contract-incident] not settled:", s(e && e.message)); return NOT_SAVED; }
  return { ...answer(200, true, "", `Settled: ${OUTCOMES[outcome].toLowerCase()}. New contracts for him can go in again.${outcome !== "not_landed" && (x.kind === "tag" || x.kind === "untag") ? TAGS : ""}`, { settled: done }), applied: table && state === "applied" ? { path: x.path, season: x.season, player_id: x.player_id } : null };
}
