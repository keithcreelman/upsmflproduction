// No cuts from the end of the season until the commissioner confirms rollover (Keith 2026-12-25 and 2026-12-31).
//   node tests/cut_window.test.mjs
//
// The rule itself (worker/src/cut_window.js) against a pretend MFL and a pretend clock, then every path that can cut a player through the
// REAL worker. Nothing here reaches MFL, Discord or the production database: every network call is answered by the fake below.
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, bindSelf, quiet, ADMIN_KEY } from "./fixtures/worker_harness.mjs";
import { THREE_WAY_MIGRATIONS } from "./fixtures/d1_sqlite.mjs";
import { cutWindow, cutRefusal, reopenCuts, readReopening } from "../worker/src/cut_window.js";
import { WRITE_ROUTES } from "../worker/src/write_door.js";
const { createStaged2WayTrade, accept2WayTrade, select2WayLoadedContractDrops, executeDropFirstDeal } = await import("../worker/src/trade_2way.js");
const restoreConsole = quiet();

const LEAGUE = "74598", realNow = Date.now, ms = (iso) => Date.parse(iso);
const LAST_KICKOFF = { 2026: "2027-01-04T20:15:00-05:00", 2027: "2028-01-03T20:15:00-05:00", 2028: "2029-01-01T20:15:00-05:00" };
const after = (y, hours) => ms(LAST_KICKOFF[y]) + hours * 3600e3;

// MFL as a season's last week goes by: two early games and the Monday game. Everything follows from the clock.
function week17(season, now, o = {}) {
  const last = ms(LAST_KICKOFF[season]), kicks = [last - 4 * 86400e3, last - 86400e3, last], teams = [["DAL", "NYG"], ["TBB", "IND"], ["BUF", "MIA"]];
  const over = (k) => now >= k + 3.25 * 3600e3;
  return {
    games: kicks.map((k, i) => ({ kickoff: String(k / 1000), gameSecondsRemaining: over(k) ? "0" : now < k ? "3600" : "900", team: teams[i].map((id) => ({ id, hasPossession: now >= k && !over(k) && id === teams[i][0] ? "1" : "0" })) })),
    scored: kicks.flatMap((k, i) => (over(k) && !(o.noPoints && i === 2) ? teams[i] : [])),
    playing: o.stillPlaying ? 1 : kicks.filter((k) => now >= k && !over(k)).length,
  };
}
const reply = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } });
const TEAMS = ["DAL", "NYG", "TBB", "IND", "BUF", "MIA"];
/** o.down = export types that fail; o.calls collects what was asked for. */
function mflAt(clock, o = {}) {
  return async (url) => {
    const u = new URL(String(url)), type = u.searchParams.get("TYPE"), y = Number(u.pathname.split("/")[1]), W = u.searchParams.get("W");
    (o.calls || []).push(`${type} ${y}`);
    if ((o.down || []).includes(type)) return reply({ error: "boom" }, 503);
    const wk = week17(y, clock(), o);
    if (type === "league") return reply({ league: { id: o.leagueId || LEAGUE, endWeek: o.endWeek === undefined ? "17" : o.endWeek, history: { league: [{ year: String(y) }] } } });
    if (type === "nflSchedule") return reply({ nflSchedule: { week: W, matchup: wk.games } });
    if (type === "playerScores") return reply({ playerScores: { week: W, playerScore: wk.scored.map((tm) => ({ id: `9${TEAMS.indexOf(tm)}`, score: "10" })) } });
    if (type === "players") return reply({ players: { player: TEAMS.map((tm, i) => ({ id: `9${i}`, team: tm, position: "WR", name: `P${i}` })) } });
    if (type === "liveScoring") return reply({ liveScoring: { week: W, franchise: [{ id: "0001", playersCurrentlyPlaying: String(wk.playing) }] } });
    throw new Error(`unexpected read ${type}`);
  };
}
const freshDb = () => makeWorkerEnv({}).UPS_MFL_DB;
const ask = (season, now, o = {}) => cutWindow({ season, leagueId: LEAGUE, nowMs: now, db: o.db || freshDb(), fetchImpl: mflAt(() => now, o) });
const YES = (season) => ({ season, rollover_complete: true, resume_cuts: true });
const reopen = (db, season, over = {}) => reopenCuts({ db, leagueId: LEAGUE, body: YES(season), active: { ok: true, season: String(season), source: "test" }, by: { fid: "0008", reason: "ok_mfl_session" }, nowMs: ms("2027-02-20T12:00:00-05:00"), ...over });

test("the season's end: open until the last game is final, closed from then on", async () => {
  const say = async (now) => (await ask(2026, now)).state;
  t.equal(await say(ms("2026-12-31T20:14:00-05:00")), "open", "before the first game of Week 17");
  t.equal(await say(ms("2027-01-01T12:00:00-05:00")), "open", "January 1, games still to play");
  t.equal(await say(after(2026, -1 / 60)), "open", "a minute before the last kickoff");
  t.equal(await say(after(2026, 1)), "open", "during the last game");
  t.equal(await say(after(2026, 3.24)), "open", "the last seconds");
  t.equal(await say(after(2026, 3.26)), "closed", "the last game is final");
  t.equal(await say(ms("2027-01-05T09:00:00-05:00")), "closed", "January 5, the day the old rules example cut a player");
  t.equal(await say(ms("2027-03-15T12:00:00-04:00")), "closed", "a date never reopens them");
});

test("the final whistle isn't enough: both teams' points must be posted and nobody still playing", async () => {
  t.equal((await ask(2026, after(2026, 4), { noPoints: true })).state, "open");
  t.equal((await ask(2026, after(2026, 4), { stillPlaying: true })).state, "open");
});

test("a last game that never goes final can't hold cuts open, and once the week is certainly past MFL isn't needed", async () => {
  for (const o of [{ noPoints: true }, { stillPlaying: true }]) {
    t.equal((await ask(2026, ms("2027-01-07T12:00:00-05:00"), o)).state, "open", "late points: MFL has a few days");
    t.equal((await ask(2026, ms("2027-01-08T12:00:00-05:00"), o)).state, "unknown", "then it's refused");
    t.equal((await ask(2026, ms("2027-01-20T12:00:00-05:00"), o)).state, "closed");
  }
  const calls = [], feb = await ask(2026, ms("2027-02-10T12:00:00-05:00"), { calls, down: ["league"] });
  t.equal(feb.state, "closed", "an MFL outage in February doesn't make the season uncertain"); t.equal(calls.length, 0);
});

test("a season's cuts never wait on MFL before Week 17 could be over", async () => {
  const calls = [];
  const r = await ask(2026, ms("2026-12-27T12:00:00-05:00"), { calls, down: ["league", "nflSchedule"] });
  t.equal(r.state, "open"); t.equal(calls.length, 0);
});

test("what can't be read is refused, never let through", async () => {
  for (const down of [["league"], ["nflSchedule"], ["playerScores"], ["liveScoring"], ["players"]]) {
    const r = await ask(2026, after(2026, 5), { down });
    t.equal(r.state, "unknown", down.join()); t.equal(cutRefusal(r).code, "CUTS_NOT_KNOWN"); t.match(r.message, /Try again/);
  }
  t.equal((await ask(2026, after(2026, 5), { endWeek: "" })).state, "unknown", "no last week");
  t.equal((await ask(2026, after(2026, 5), { leagueId: "11111" })).state, "unknown", "another league's answer");
  for (const bad of ["", null, "abc", 0]) t.equal((await ask(bad, after(2026, 5))).state, "unknown", `season ${bad}`);
  const broken = { prepare: () => ({ bind: () => ({ first: async () => { throw new Error("D1 is down"); } }) }) };
  t.equal((await ask(2027, ms("2027-06-01T12:00:00-04:00"), { db: broken })).state, "unknown", "an unreadable confirmation isn't a missing one, and isn't a yes");
  const garbled = freshDb();
  garbled.raw.exec("CREATE TABLE IF NOT EXISTS ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)");
  garbled.raw.prepare("INSERT INTO ups_settings (key, value) VALUES (?, ?)").run("cuts_reopened:74598:2027", "{}");
  t.equal((await ask(2027, ms("2027-06-01T12:00:00-04:00"), { db: garbled })).state, "unknown");
});

test("MFL opening the next league doesn't reopen cuts; the commissioner's confirmation does, all season, until that season ends", async () => {
  const db = freshDb();
  const feb = await ask(2027, ms("2027-02-10T12:00:00-05:00"), { db });
  t.equal(feb.state, "closed"); t.equal(feb.season_ended, 2026); t.equal(feb.season_opens, 2027);
  t.equal(feb.message, "The 2026 season is over. Cuts reopen when the commissioner confirms that contract rollover to 2027 is complete. You can still plan cuts.");
  t.equal(feb.message, (await ask(2026, after(2026, 5))).message, "one explanation, before and after MFL's new league opens");
  t.equal((await ask(2027, ms("2027-08-20T12:00:00-04:00"), { db })).state, "closed", "still closed in August without it");
  t.equal((await reopen(db, 2027)).http, 200);
  for (const at of ["2027-02-21T12:00:00-05:00", "2027-09-20T12:00:00-04:00", "2027-12-31T12:00:00-05:00"]) t.equal((await ask(2027, ms(at), { db })).state, "open", at);
  t.equal((await ask(2027, after(2027, 5), { db })).state, "closed", "and closed again when 2027 ends");
  t.match((await ask(2026, ms("2027-02-21T12:00:00-05:00"), { db })).message, /Cuts are open for 2027/, "a page still on 2026 is told so, and stays closed");
  t.equal((await ask(2026, ms("2027-02-21T12:00:00-05:00"), { db })).state, "closed");
});

test("every year needs its own confirmation, with no year written into the code", async () => {
  const db = freshDb();
  await reopen(db, 2027);
  t.equal((await ask(2028, ms("2028-03-01T12:00:00-05:00"), { db })).state, "closed");
  await reopen(db, 2028);
  t.equal((await ask(2028, ms("2028-03-01T12:00:00-05:00"), { db })).state, "open");
  t.equal((await ask(2028, after(2028, 5), { db })).state, "closed");
  t.equal((await ask(2029, ms("2029-03-01T12:00:00-05:00"), { db })).state, "closed");
});

test("the confirmation: both statements, the right season, one record that is never rewritten", async () => {
  const db = freshDb(), rows = () => { try { return db.raw.prepare("SELECT * FROM ups_settings WHERE key LIKE 'cuts_reopened:%'").all(); } catch (_) { return []; } };
  t.equal((await reopen(db, 2027, { active: { ok: true, season: "2026" } })).body.error, "rollover_not_due", "MFL still runs 2026");
  t.equal((await reopen(db, 2027, { active: { ok: false } })).http, 503);
  t.equal((await reopen(db, 2027, { body: YES(2026) })).body.error, "season_changed");
  for (const body of [null, {}, { season: 2027 }, { season: 2027, rollover_complete: true }, { season: 2027, resume_cuts: true }, { season: 2027, rollover_complete: "true", resume_cuts: 1 }])
    t.equal((await reopen(db, 2027, { body })).body.ok, false, JSON.stringify(body));
  t.equal(rows().length, 0, "nothing written by any of those");
  const first = await reopen(db, 2027);
  t.equal(first.body.ok, true); t.equal(first.body.already, false);
  t.deepEqual(first.body.record, { season_ended: 2026, season_opened: 2027, at_utc: "2027-02-20T17:00:00.000Z", by: "0008", proven_by: "ok_mfl_session",
    confirmed: ["Contract rollover to 2027 is complete.", "Cuts may resume for 2027."], active_season_source: "test", note: "" });
  const again = await reopen(db, 2027, { by: { fid: "0000", reason: "ok_mfl_session" }, nowMs: ms("2027-05-01T12:00:00-04:00") });
  t.equal(again.body.already, true); t.equal(again.body.record.by, "0008"); t.equal(rows().length, 1);
  t.equal((await readReopening(db, LEAGUE, 2027)).at_utc, "2027-02-20T17:00:00.000Z");
});

// ── through the real worker ──
// `at` runs one request with the clock at that instant; MFL's last week follows it.
function setup(over = {}) {
  const env = makeWorkerEnv({ YEAR: "2026", LEAGUE_ID: LEAGUE, ...over });
  const mfl = makeMfl(); mfl.install();
  mfl.st.rosters = { "0001": ["14056"], "0003": ["15000", "15001"], "0008": ["16614"] };
  const inner = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const u = new URL(String(input && input.url ? input.url : input)), type = u.searchParams.get("TYPE");
    if (/export$/.test(u.pathname) && ["nflSchedule", "playerScores", "players", "liveScoring"].includes(type) && (u.searchParams.get("W") === "17" || (type === "players" && !u.searchParams.get("P") && !u.searchParams.get("PLAYERS")))) return mflAt(Date.now, { down: over.__down })(u);
    if (type === "calendar") return reply({ calendar: { event: over.__calendar || [] } });
    return inner(input, init);
  };
  return { env, mfl };
}
async function at(now, fn) { Date.now = () => now; try { return await fn(); } finally { Date.now = realNow; } }
const OPEN = ms("2027-01-02T12:00:00-05:00"), CLOSED = after(2026, 5);
const Q = (season = 2026, who = "&MFL_USER_ID=tok-O") => `?L=${LEAGUE}&YEAR=${season}${who}`;
const act = (env, body, who, season = 2026) => callWorker(env, "POST", `/roster-workbench/action${Q(season, who)}`, { body: { league_id: LEAGUE, season: String(season), franchise_id: "0003", player_id: "15000", ...body } });
const UNSURE = (over = {}) => setup({ __down: ["nflSchedule"], ...over });   // after the last game, with MFL unable to say so
const cutsSent = (mfl) => mfl.st.imports.filter((x) => x.fields.DROP || /_\d+_[1-9]\d*/.test(x.fields.PICKS || ""));

test("path 1, the Cut button: sent before the season ends, refused after it, for an owner and for the commissioner", async () => {
  const { env, mfl } = setup();
  const r = await at(OPEN, () => act(env, { action: "drop_player" }));
  t.ok(r.json.code !== "CUTS_CLOSED" && cutsSent(mfl).length === 1, `an ordinary cut still goes to MFL: ${r.status} ${r.text.slice(0, 160)}`);
  mfl.st.imports.length = 0;
  for (const who of ["&MFL_USER_ID=tok-O", "&MFL_USER_ID=tok-commish", `&APIKEY=${ADMIN_KEY}`]) for (const extra of [{}, { dry_run: 1 }, { override_era_retention: true }]) {
    const no = await at(CLOSED, () => act(env, { action: "drop_player", ...extra }, who));
    t.equal(no.status, 409, `${who} ${JSON.stringify(extra)} ${no.text.slice(0, 200)}`); t.equal(no.json.code, "CUTS_CLOSED");
    t.match(no.json.error, /^Cuts are closed\. The 2026 season is over\. Cuts reopen when the commissioner confirms/);
  }
  t.equal(mfl.st.imports.length, 0, "nothing was sent to MFL");
});

test("moves that aren't cuts never ask: IR, taxi and the commissioner's roster loading", async () => {
  const { env } = setup();
  for (const action of ["activate_ir", "deactivate_ir", "promote_taxi", "demote_taxi"]) {
    const r = await at(CLOSED, () => act(env, { action, dry_run: 1 }));
    t.ok(!/^CUTS/.test(String(r.json && r.json.code)), `${action}: ${r.text.slice(0, 160)}`);
  }
  for (const action of ["load_player", "unload_player"]) {
    const r = await at(CLOSED, () => act(env, { action, dry_run: 1 }, `&APIKEY=${ADMIN_KEY}`));
    t.equal(r.status, 200, `${action}: ${r.text.slice(0, 200)}`);
  }
});

test("path 2, a trade's drop: the drop step is refused, and the whole deal isn't started or changed", async () => {
  const { env, mfl } = setup();
  const step = await at(CLOSED, () => act(env, { action: "unload_player", trade_drop: 1 }, `&APIKEY=${ADMIN_KEY}`));
  t.equal(step.status, 409); t.equal(step.json.code, "CUTS_CLOSED"); t.equal(mfl.st.imports.length, 0);

  const MIGRATIONS = [...THREE_WAY_MIGRATIONS, "0162_ups_trade_cap_acknowledgments.sql", "0163_ups_trade_conditional_drops.sql", "0164_ups_2way_trades.sql"];
  const s = setup({ __migrations: MIGRATIONS, TRADE_2WAY_STAGING_ENABLED: "1", TRADE_2WAY_DROP_EXECUTE_ENABLED: "1" });
  bindSelf(s.env);
  const loaded = (id) => ({ id, salary: "5000", contractYear: "2", contractStatus: "Vet-BL", contractInfo: "CL 2|TCV 20K|AAV 10K|Y1-5K|Y2-15K" });
  const flat = (id) => ({ id, salary: "5000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: "CL 1|TCV 5K|AAV 5K|Y1-5K" });
  s.mfl.st.rosters["0008"] = [...["80000", "80001", "80002", "80003", "80004", "80005"].map(loaded), flat("90000")];
  s.mfl.st.rosters["0001"] = [flat("13100")];
  await at(CLOSED, async () => {
    const made = await createStaged2WayTrade(s.env, {}, { leagueId: LEAGUE, season: "2026", from: { fid: "0008", name: "Real Deal Creel" }, to: { fid: "0001", name: "L.A. Looks" }, movements: [{ from: "0008", to: "0001", asset_tokens: ["90000"], cap_k: 0 }] });
    await select2WayLoadedContractDrops(s.env, made.id, { fid: "0008", leagueId: LEAGUE, season: "2026" }, ["80000"]);
    await accept2WayTrade(s.env, { waitUntil: (p) => p }, made.id, { fid: "0001", leagueId: LEAGUE, season: "2026" }, {});
    const row = () => JSON.stringify([s.env.UPS_MFL_DB.raw.prepare("SELECT status, to_state FROM ups_2way_trades WHERE id=?").get(made.id), s.env.UPS_MFL_DB.raw.prepare("SELECT state, steps_json FROM ups_trade_executions WHERE exec_key=?").get(made.id)]);
    const before = row(), r = await executeDropFirstDeal(s.env, {}, made.id);
    t.equal(r.kind, "cuts_closed", JSON.stringify(r)); t.equal(row(), before, "it can go on once cuts reopen");
    t.equal(s.mfl.st.imports.length, 0); t.ok(!s.env.__selfCalls.some((u) => /roster-workbench/.test(u)));
    const ours = globalThis.fetch; globalThis.fetch = async (i, n) => (/TYPE=nflSchedule/.test(String(i && i.url ? i.url : i)) ? reply({ error: "boom" }, 503) : ours(i, n));
    const u = await executeDropFirstDeal(s.env, {}, made.id); globalThis.fetch = ours;
    t.equal(u.kind, "cuts_closed", "and the same when MFL can't say"); t.match(u.message, /Cuts are on hold/); t.equal(row(), before);
  });
});

test("path 3, a blind-bid claim: refused with a cut in it, not without one, and withdrawing always goes through", async () => {
  const { env, mfl } = setup({ WAIVERS_INAPP_ENABLED: "1" });
  const plan = (rounds, now, extra) => at(now, () => callWorker(env, "POST", `/api/waivers/bbid-plan${Q()}`, { body: { rounds, ...extra } }));
  const withCut = [{ round: 1, picks: [{ add_pid: "17000", bid_dollars: 1000, drop_pid: "15000" }, { add_pid: "17001", bid_dollars: 1000 }] }, { round: 2, picks: [{ add_pid: "17002", bid_dollars: 1000, drop_pid: "15001" }] }];
  for (const extra of [{}, { dry_run: true }]) {
    const no = await plan(withCut, CLOSED, extra);
    t.equal(no.status, 409, no.text.slice(0, 200)); t.equal(no.json.details.length, 1, "said once, however many cuts are in it");
    t.equal(no.json.details[0].code, "CUTS_CLOSED"); t.equal(no.json.details[0].drop_pid, "15000"); t.match(no.json.message, /This claim includes a cut\. Cuts are closed\./);
  }
  t.equal(mfl.st.imports.length, 0);
  for (const [name, rounds, now] of [["no cut, after the season", [{ round: 1, picks: [{ add_pid: "17001", bid_dollars: 1000 }] }], CLOSED], ["withdrawing, after the season", [{ round: 1, picks: [] }], CLOSED], ["with a cut, during Week 17", withCut, OPEN]]) {
    const r = await plan(rounds, now, { dry_run: true });
    t.ok(!/CUTS_/.test(r.text), `${name}: ${r.text.slice(0, 200)}`); t.equal(r.status, 200, `${name}: ${r.text.slice(0, 200)}`);
  }
});

test("path 4, a first-come add: refused with a cut in it, not without one", async () => {
  const { env, mfl } = setup({ WAIVERS_INAPP_ENABLED: "1" });
  const add = (body, now) => at(now, () => callWorker(env, "POST", `/api/waivers/fcfs${Q()}`, { body: { add_pid: "17000", dry_run: true, ...body } }));
  const no = await add({ drop_pids: ["15000"] }, CLOSED);
  t.equal(no.status, 409, no.text.slice(0, 200)); t.equal(no.json.details[0].code, "CUTS_CLOSED"); t.match(no.json.message, /This add includes a cut\./);
  for (const [name, body, now] of [["no cut, after the season", {}, CLOSED], ["with a cut, during Week 17", { drop_pids: ["15000"] }, OPEN]]) {
    const r = await add(body, now); t.equal(r.status, 200, `${name}: ${r.text.slice(0, 200)}`);
  }
  t.equal(mfl.st.imports.length, 0);
});

test("when MFL can't say whether the season is over, all four paths refuse", async () => {
  const { env, mfl } = UNSURE({ WAIVERS_INAPP_ENABLED: "1" }), send = (path, body) => at(CLOSED, () => callWorker(env, "POST", `${path}${Q()}`, { body }));
  for (const [name, r] of [
    ["cut", await at(CLOSED, () => act(env, { action: "drop_player" }))],
    ["trade drop", await at(CLOSED, () => act(env, { action: "unload_player", trade_drop: 1 }, `&APIKEY=${ADMIN_KEY}`))],
    ["claim", await send("/api/waivers/bbid-plan", { rounds: [{ round: 1, picks: [{ add_pid: "17000", bid_dollars: 1000, drop_pid: "15000" }] }] })],
    ["add", await send("/api/waivers/fcfs", { add_pid: "17000", drop_pids: ["15000"], dry_run: true })],
  ]) { t.equal(r.status, 409, `${name}: ${r.text.slice(0, 160)}`); t.match(r.text, /CUTS_NOT_KNOWN/, `${name}: ${r.text.slice(0, 300)}`); }
  t.equal(mfl.st.imports.length, 0);
});

test("the status every app shows, and the commissioner's control, for 2027 before and after he confirms", async () => {
  const { env } = setup({ YEAR: "2027" }), FEB = ms("2027-02-20T12:00:00-05:00");
  const status = () => at(FEB, () => callWorker(env, "GET", "/api/cut-window"));
  const panel = (who) => at(FEB, () => callWorker(env, "GET", `/admin/cuts/reopen?L=${LEAGUE}${who}`));
  const confirm = (body, who) => at(FEB, () => callWorker(env, "POST", `/admin/cuts/reopen?L=${LEAGUE}${who}`, { body }));
  const KEY = `&APIKEY=${ADMIN_KEY}`;
  let r = await status();
  t.equal(r.status, 200); t.equal(r.json.state, "closed"); t.equal(r.json.planning_open, true); t.equal(r.json.title, "Cuts are closed");
  t.equal((await panel(KEY)).json.can_reopen, true);
  for (const who of ["", "&MFL_USER_ID=tok-O", "&MFL_USER_ID=made-up", "&APIKEY=wrong"]) {
    const x = await confirm(YES(2027), who); t.ok(x.status === 401 || x.status === 403, `${who || "nobody"}: ${x.status}`);
    const g = await panel(who); t.ok(g.status === 401 || g.status === 403, `read as ${who || "nobody"}: ${g.status}`);
  }
  t.equal((await status()).json.state, "closed", "nobody else opened them");
  t.equal((await confirm({ season: 2027 }, KEY)).status, 400);
  t.equal((await at(FEB, () => act(env, { action: "drop_player", dry_run: 1 }, undefined, 2027))).json.code, "CUTS_CLOSED");
  const yes = await confirm(YES(2027), KEY);
  t.equal(yes.status, 200, yes.text); t.equal(yes.json.message, "Cuts are open for 2027.");
  r = await status();
  t.equal(r.json.state, "open"); t.ok(!/by|0008|apikey/.test(JSON.stringify(Object.keys(r.json))), "who confirmed isn't public");
  const p = (await panel(KEY)).json;
  t.equal(p.can_reopen, false); t.equal(p.record.season_opened, 2027); t.equal(p.record.by, "apikey");
  t.equal((await at(FEB, () => act(env, { action: "drop_player", dry_run: 1 }, undefined, 2027))).status, 200, "an owner can cut again");
});

test("reopening needs the commissioner himself, proven once, and a store that answers", async () => {
  const FEB = ms("2027-02-20T12:00:00-05:00"), post = (env, who) => at(FEB, () => callWorker(env, "POST", `/admin/cuts/reopen?L=${LEAGUE}${who}`, { body: YES(2027) }));
  const rows = (env) => { try { return env.UPS_MFL_DB.raw.prepare("SELECT value FROM ups_settings WHERE key LIKE 'cuts_reopened:%'").all(); } catch (_) { return []; } };
  const s = setup({ YEAR: "2027", MFL_APIKEY: "mfl-key", TEST_SYNC_API_KEY: "sync-key" });
  for (const k of ["mfl-key", "sync-key"]) for (const who of [`&APIKEY=${k}`, `&MFL_APIKEY=${k}`]) { const r = await post(s.env, who); t.ok(r.status === 401 || r.status === 403, `${k}: ${r.status}`); }
  t.equal(rows(s.env).length, 0);
  const mine = await post(s.env, "&MFL_USER_ID=tok-commish"); t.equal(mine.status, 200, mine.text.slice(0, 200));
  t.match(mine.json.record.proven_by, /^ok_/, "whoever was let in is on the record"); t.ok(mine.json.record.by && mine.json.record.by !== "unknown");
  t.equal((await reopen(null, 2027)).body.error, "store_unavailable");
  const lost = { prepare: () => ({ run: async () => ({}), bind: () => ({ first: async () => null, run: async () => ({}) }) }) };
  t.equal((await reopen(lost, 2027)).body.error, "not_saved", "a write that can't be read back is not a yes");
  t.equal((await cutWindow({ season: 2026, leagueId: LEAGUE, nowMs: CLOSED, db: freshDb(), fetchImpl: () => { throw new Error("no network"); } })).state, "unknown");
});

test("the reopen control can't be used while the ending season is still MFL's active one", async () => {
  const { env } = setup();
  const r = await at(CLOSED, () => callWorker(env, "POST", `/admin/cuts/reopen?L=${LEAGUE}&APIKEY=${ADMIN_KEY}`, { body: YES(2027) }));
  t.equal(r.status, 409); t.equal(r.json.error, "rollover_not_due");
  const g = await at(CLOSED, () => callWorker(env, "GET", `/admin/cuts/reopen?L=${LEAGUE}&APIKEY=${ADMIN_KEY}`));
  t.equal(g.json.cut_window.state, "closed"); t.equal(g.json.can_reopen, false);
});

test("the live pages show the server's own words, and only the commissioner's page can reopen", async () => {
  const fs = await import("node:fs"), page = (f) => fs.readFileSync(new URL(`../site/${f}`, import.meta.url), "utf8"), fo = page("rosters/v2/front_office.js"), cs = page("commish/commish_settings.html");
  const gate = fo.slice(fo.indexOf("function gateCutWindowFO("), fo.indexOf("// ERA forced retention"));
  t.ok(gate.includes("/api/cut-window") && gate.includes('w.title + ". " + w.message') && !/season is over/.test(gate), "no copy of the sentence in the page");
  t.ok(/gateEraRetentionDropFO\(body, p\);\s*gateCutWindowFO\(body\);/.test(fo), "asked whenever his moves are drawn");
  const go = cs.slice(cs.indexOf("function cwReopen("), cs.indexOf("function renderHealth("));
  t.ok(/!CW\.done \|\| !CW\.resume/.test(go) && go.indexOf("window.confirm") > 0 && go.indexOf("window.confirm") < go.indexOf("postJSON"), "both statements, then a question, then the request");
  t.ok(cs.includes("cwPaint(); cwLoad(); ciPaint();"), "on the first tab, first");
  t.ok(!fo.includes("/admin/cuts/reopen"));
});

test("no other route can cut a player", async () => {
  t.ok(WRITE_ROUTES["/roster-workbench/action"] && WRITE_ROUTES["/api/waivers/bbid-plan"] && WRITE_ROUTES["/api/waivers/fcfs"]);
  const fs = await import("node:fs"), src = fs.readFileSync(new URL("../worker/src/index.js", import.meta.url), "utf8");
  t.equal((src.match(/await cutWindowNow\(env, \{ season/g) || []).length, 5, "three owner paths, the status and the commissioner's panel");
  t.equal((src.match(/importFields\.DROP =|body: \{ ADD: addPid, DROP:/g) || []).length, 2, "the two places a DROP is sent to MFL");
});

await run("cut_window");
restoreConsole();
