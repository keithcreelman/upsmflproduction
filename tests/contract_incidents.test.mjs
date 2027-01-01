// CONTRACTS MFL NEVER CONFIRMED (worker/src/contract_incidents.js): no new contract goes in for him until the commissioner settles it, the commissioner is told
// once, only he settles it, and nothing else about the player waits. The real worker on real SQLite, a made-up MFL and Discord.
//   node tests/contract_incidents.test.mjs
import fs from "node:fs";
import vm from "node:vm";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { ADMIN_KEY, bindSelf, callWorker, makeMfl, makeWorkerEnv, newServer, quiet } from "./fixtures/worker_harness.mjs";
import { applyMigrations } from "./fixtures/d1_sqlite.mjs";
import { tellCommissioner } from "../worker/src/contract_incidents.js";
import { longAgo, openContracts, sayOf } from "./fixtures/contract_settle.mjs";

const wait = globalThis.setTimeout; globalThis.setTimeout = (fn, ms, ...a) => wait(fn, Math.min(Number(ms) || 0, 20), ...a);
const HOUR = 3600000, QUIET = 660000, KEITH = "123456789012345678", KEY = `L=74598&YEAR=2026&APIKEY=${ADMIN_KEY}`, OWNER = "L=74598&YEAR=2026&MFL_USER_ID=tok-O";
const FIRST = { salary: "30000", contractYear: "2", contractStatus: "Vet-FAA", contractInfo: "CL 2|TCV 60K|AAV 30K|Y1-30K, Y2-30K" };
const WEEK16 = JSON.parse(fs.readFileSync(new URL("./fixtures/lineup_locks_2026_wk16.json", import.meta.url), "utf8")).mfl16;
const change = (more) => ({ L: "74598", YEAR: "2026", type: "MANUAL_CONTRACT_UPDATE", submission_kind: "manual", player_id: "15000", player_name: "Test Player", franchise_id: "0003", position: "WR",
  salary: 20000, contract_year: 2, contract_status: "Vet-FAA", contract_info: "CL 2| TCV 40K| AAV 20K", commish_override_flag: 1, ...more });
const OTHER = () => change({ salary: 25000, contract_info: "CL 2| TCV 50K| AAV 25K" });

/** W.lose: what happens to the next contract sent: "before" or "after" MFL applies it, the answer is lost; or a function (go) => the answer. */
function world(over) {
  const env = makeWorkerEnv({ LEAGUE_ID: "74598", COMMISH_DISCORD_USER_ID: KEITH, ...(over || {}) }), mfl = makeMfl();
  applyMigrations(env.UPS_MFL_DB, ["0029_tag_submissions.sql", "0047_restructure_submissions.sql", "0074_mym_submissions.sql", "0048_taxi_callups.sql", "0049_taxi_callups_pending.sql"]);
  env.UPS_MFL_DB.raw.exec("ALTER TABLE ups_tag_submissions ADD COLUMN dry_run INTEGER NOT NULL DEFAULT 0; ALTER TABLE ups_restructure_submissions ADD COLUMN voided_at_utc TEXT; CREATE TABLE IF NOT EXISTS ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT); CREATE TABLE IF NOT EXISTS league_events (nfl_season TEXT, event TEXT, date TEXT); INSERT INTO league_events VALUES ('2026', 'ups_contract_deadline', '2099-09-06')");
  const plain = { salary: "5000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: "CL 1|TCV 5K|AAV 5K" };
  mfl.st.rosters = { "0001": [{ id: "14056", ...plain }], "0002": [{ id: "13100", ...plain }], "0003": [{ id: "15000", ...FIRST }, { id: "15001", ...plain, status: "TAXI_SQUAD" }] };
  mfl.st.salaries = [{ id: "15000", ...FIRST }, { id: "14056", ...plain }];
  mfl.install(); const inner = globalThis.fetch, W = { env, mfl, lose: "", discordDown: false, tried: 0 };
  globalThis.fetch = async (u, i) => {
    const url = String(u);
    if (/discord\.com/.test(url) && W.discordDown) { W.tried += 1; return new Response("down", { status: 500 }); }
    if (/\/import\?/.test(url) && /TYPE=salaries/.test(url) && i && i.method === "POST" && W.lose) {
      const how = W.lose; W.lose = ""; if (typeof how === "function") return how(() => inner(u, i));
      if (how === "after") await inner(u, i); else mfl.st.imports.push({ type: "salaries", method: "POST", fields: {} });
      throw new Error("connection lost");
    }
    return inner(u, i);
  };
  W.sent = () => mfl.writes("salaries").filter((w) => w.method === "POST").length;
  W.enter = (body, server) => callWorker(env, "POST", `/commish-contract-update?${KEY}`, { body, server });
  W.dms = () => mfl.st.discord.filter((d) => /\/channels\/dm-/.test(d.url)); W.posts = () => mfl.st.discord.filter((d) => !/\/channels\/dm-|\/users\/@me\/channels/.test(d.url));
  W.one = async (server) => { const r = await openContracts(env, undefined, server); t.equal(r.status, 200, r.text.slice(0, 300)); t.equal(r.json.items.length, 1, r.text.slice(0, 300)); return r.json.items[0]; };
  W.rows = (like) => env.UPS_MFL_DB.raw.prepare("SELECT key, value FROM ups_settings WHERE key LIKE ?").all(like).map((r) => ({ key: r.key, ...JSON.parse(r.value) }));
  return W;
}
const lost = async (W, how = "before", body = change()) => { W.lose = how; const r = await W.enter(body); t.equal(r.status, 502, r.text.slice(0, 300)); t.equal(W.sent(), 1); return r; };

test("no time frees him: hours later, months later and after a restart nothing new is sent, whatever the terms or the page; settled, one goes in", async () => {
  for (const age of [QUIET, 5 * HOUR, 90 * 24 * HOUR]) {
    const W = world(); await lost(W); longAgo(W.env, age); const restarted = await newServer();
    for (const server of [undefined, restarted]) for (const [body, status] of [[change(), 502], [OTHER(), 409], [change({ submitted_at_utc: new Date().toISOString() }), 502], [change({ submission_kind: "extension", salary: 30000, contract_year: 3, contract_status: "Vet-FAA-Ext1", contract_info: "CL 3|TCV 100K|AAV 30K, 40K|Y1-30K, Y2-30K, Y3-40K|Ext: GRID" }), 409]]) {
      const r = await W.enter(body, server); t.equal(r.status, status, r.text.slice(0, 250)); t.match(r.json.reason, /No new contract goes in for him until the commissioner settles that one.*Everything else about him works as usual/); t.doesNotMatch(r.json.reason, /minutes/);
    }
    t.equal(W.sent(), 1); const said = await sayOf(W.env, await W.one(restarted), "not_landed", {}, undefined, restarted); t.equal(said.status, 200, said.text); t.match(said.json.message, /can go in again/); t.equal(W.sent(), 1, "settling sends nothing");
    const [a, b] = await Promise.all([W.enter(OTHER()), W.enter(change())]); t.equal(W.sent(), 2, "one of two"); t.equal([a, b].filter((r) => r.status === 200).length, 1); t.equal((await openContracts(W.env)).json.items.length, 0);
  }
  const X = world(); await lost(X); for (const r of X.env.UPS_MFL_DB.raw.prepare("SELECT key FROM ups_settings WHERE key LIKE 'contract_send:%'").all()) X.env.UPS_MFL_DB.raw.prepare("UPDATE ups_settings SET key = ? WHERE key = ?").run(r.key.replace(":2026:", ":2025:"), r.key);
  longAgo(X.env, QUIET); t.equal((await X.enter(OTHER())).status, 409, "one from another season"); t.equal(X.sent(), 1);
});

test("what is on file: what was asked, who and when, the contract before, MFL's answer without a sign-in or markup, and the read-back; it stays after it is settled", async () => {
  const W = world(); const r = (W.lose = async () => new Response(`<html><b>Try later</b> MFL_USER_ID=abc%3D123 cookie: x9 ${"Ab1".repeat(20)}</html>`, { status: 503 }), await W.enter(change())); t.equal(r.status, 502, r.text.slice(0, 200));
  longAgo(W.env, QUIET); const x = await W.one();
  t.deepEqual([x.asked, x.before, x.now, x.read_back], [{ salary: "20000", contractYear: "2", contractStatus: "Vet-FAA", contractInfo: "CL 2| TCV 40K| AAV 20K" }, FIRST, FIRST, FIRST]);
  t.deepEqual([x.kind, x.player_name, x.franchise_id, x.asked_by, x.season, x.mfl_status, x.shows, x.team_now, x.discrepancies, x.state], ["contract", "Test Player", "0003", "commissioner", "2026", 503, "before", "0003", [], "outcome_unknown"]);
  t.ok(Date.parse(x.asked_at)); t.match(x.cause, /answer wasn't clear/); t.match(x.mfl_answer, /Try later/); t.doesNotMatch(JSON.stringify(W.rows("contract_%")), /abc%3D123|x9|Ab1Ab1|<b>|COMMISH-COOKIE|admin-key/);
  const said = await sayOf(W.env, x, "not_landed", { reason: "Looked on MFL, still the old one" }); t.equal(said.status, 200, said.text);
  const kept = W.rows("contract_settled:%"); t.equal(kept.length, 1); t.deepEqual([kept[0].about.asked, kept[0].about.before, kept[0].back.cause, kept[0].back.mfl_status, kept[0].settled.outcome, kept[0].settled.reason, kept[0].settled.mfl_showed.contract], [x.asked, FIRST, "unclear_answer", 503, "not_landed", "Looked on MFL, still the old one", FIRST]);
  t.equal((await W.enter(change())).status, 200); t.equal(W.rows("contract_settled:%").length, 1, "a later contract leaves it alone");
  t.ok(W.rows("contract_send:%").every((v) => !v.about), "a confirmed contract keeps no details");
  for (const [how, cause] of [["before", /didn't answer/], [async (go) => { await go(); W2.mfl.st.exportFail = { salaries: 500 }; return new Response("<status>OK</status>"); }, /couldn't be read back/], [async () => new Response("<status>OK</status>"), /accepted it, but his contract didn't show it/]]) {
    var W2 = world(); W2.lose = how; t.equal((await W2.enter(change())).status, 502); W2.mfl.st.exportFail = {}; t.match((await W2.one()).cause, cause);
  }
});

test("settling: a reason, not too soon, only what MFL shows, only what he was shown, once, and nothing while MFL can't be read", async () => {
  const W = world(); await lost(W); let x = await W.one();
  const no = async (item, outcome, more, status, error) => { const r = await sayOf(W.env, item, outcome, more); t.deepEqual([r.status, r.json.ok, r.json.error], [status, false, error], r.text); t.ok(r.json.message); t.equal((await openContracts(W.env)).json.items.length, 1, "still open"); };
  await no(x, "not_landed", {}, 409, "too_soon"); longAgo(W.env, QUIET);
  await no(x, "not_landed", { reason: " " }, 400, "reason_required"); await no(x, "maybe", {}, 400, "bad_outcome"); await no(x, "landed", {}, 409, "it_did_not_land"); await no({ ...x, charge_id: "contract_send:74598:1:2026:x" }, "fixed", {}, 404, "not_open"); await no({ ...x, charge_id: "feature_flags" }, "fixed", {}, 404, "not_open");
  Object.assign(W.mfl.st.salaries[0], { salary: "21000" }); await no(x, "fixed", {}, 409, "changed_since_check"); x = await W.one(); t.equal(x.shows, "other"); t.match(x.discrepancies.join(), /neither the one asked for nor the one before/);
  for (const type of ["salaries", "rosters"]) { W.mfl.st.exportFail = { [type]: 500 }; const seen = await W.one(); t.deepEqual([seen.now_read, seen.shows, seen.discrepancies], [false, "unread", []], type); await no({ ...x, seen: seen.seen }, "fixed", {}, 503, "mfl_unreadable"); await no(x, "fixed", {}, 503, "mfl_unreadable"); W.mfl.st.exportFail = {}; }
  Object.assign(W.mfl.st.salaries[0], { salary: "20000", contractInfo: "CL 2| TCV 40K| AAV 20K" }); x = await W.one(); t.equal(x.shows, "asked"); await no(x, "not_landed", {}, 409, "it_landed");
  W.env.UPS_MFL_DB.raw.exec("CREATE TRIGGER full BEFORE INSERT ON ups_settings WHEN NEW.key LIKE 'contract_settled:%' BEGIN SELECT RAISE(ABORT, 'full'); END"); await no(x, "landed", {}, 502, "not_saved"); W.env.UPS_MFL_DB.raw.exec("DROP TRIGGER full");
  const both = await Promise.all([sayOf(W.env, x, "landed"), sayOf(W.env, x, "fixed", {}, undefined, await newServer())]); t.deepEqual(both.map((r) => r.status).sort(), [200, 404]); t.equal(W.rows("contract_settled:%").length, 1);
  t.equal(W.sent(), 1, "nothing was sent"); t.equal((await W.enter(OTHER())).status, 200); t.equal(W.sent(), 2);
});

test("only the commissioner reads or settles them", async () => {
  const W = world(); await lost(W); longAgo(W.env, QUIET); const x = await W.one();
  for (const q of ["L=74598", "L=74598&MFL_USER_ID=tok-O", "L=74598&MFL_USER_ID=tok-A", "L=74598&APIKEY=wrong"]) { const r = await openContracts(W.env, q), s = await sayOf(W.env, x, "fixed", {}, q); for (const a of [r, s]) { t.ok([401, 403].includes(a.status), `${q}: ${a.status}`); t.doesNotMatch(a.text, /TCV|Test Player/); } }
  t.equal((await W.one()).charge_id, x.charge_id); const all = await callWorker(W.env, "GET", `/admin/salary-adjustments/unresolved?${KEY}`); t.equal(all.json.items.filter((i) => i.kind === "contract").length, 1, "on the Unresolved list too");
  t.equal((await sayOf(W.env, x, "not_landed", {}, "L=74598&MFL_USER_ID=tok-commish")).status, 200, "his own sign-in"); t.ok(W.rows("contract_settled:%")[0].settled.by, "who is on file");
});

test("the commissioner gets one private message for each, however often it is asked again; one that fails changes nothing and is tried with the next request", async () => {
  const W = world(); const before = await lost(W); t.equal(W.dms().length, 1); const said = W.dms()[0].body.content;
  t.match(said, /Contract not confirmed: Test Player/); t.match(said, /\$20,000 · 2 years left.*TCV 40K/); t.match(said, /Before: \$30,000/); t.match(said, /Trades, cuts, claims, taxi, IR and lineups work as usual/); t.ok(W.mfl.st.discord.some((d) => d.body?.recipient_id === KEITH)); t.equal(new Set(W.mfl.st.discord.filter((d) => d.body?.recipient_id).map((d) => d.body.recipient_id)).size, 1, "nobody else");
  const elsewhere = await newServer(); await Promise.all([...Array(4)].flatMap((_, i) => [W.enter(change()), W.enter(OTHER(), elsewhere), W.enter(change({ submitted_at_utc: `2026-12-25T15:0${i}:00.000Z` }))])); await openContracts(W.env); longAgo(W.env, 5 * HOUR); await W.enter(OTHER());
  t.equal(W.dms().length, 1); t.equal(W.posts().length, 0, JSON.stringify(W.posts())); t.equal(W.sent(), 1);
  await sayOf(W.env, await W.one(), "not_landed"); t.equal(W.dms().length, 1, "settling tells nobody"); W.lose = "before"; await W.enter(change()); t.equal(W.dms().length, 2, "another one, another message");
  const D = world(); D.discordDown = true; const down = await lost(D); t.deepEqual([down.status, down.json.reason, down.json.status], [before.status, before.json.reason, before.json.status]); t.ok(D.tried > 0); t.equal(D.dms().length, 0);
  D.discordDown = false; const later = await Promise.all([D.enter(OTHER()), D.enter(change())]); t.deepEqual(later.map((r) => r.status), [409, 502]); t.equal(D.dms().length, 1); await D.enter(OTHER()); t.equal(D.dms().length, 1);
  const ok = world(); t.equal((await ok.enter(change())).status, 200); t.equal(ok.dms().length, 0, "nothing to tell"); ok.lose = async () => new Response("<error>Invalid salary</error>"); t.equal((await ok.enter(OTHER())).status, 409); t.equal(ok.dms().length, 0, "refused: known");
});

const worker = await newServer();
const hourly = async (W, cron = "5 * * * *") => { const waits = []; await worker.scheduled({ cron, scheduledTime: Date.now() }, W.env, { waitUntil: (p) => waits.push(Promise.resolve(p).catch(() => {})), passThroughOnException() {} }); await Promise.all(waits); };
const about = (W) => W.dms().filter((d) => /Contract not confirmed/.test(d.body.content)).length;
test("a message that failed, never finished or was never started goes out with the hour, without anybody asking; one that got through isn't repeated", async () => {
  const W = world(); W.discordDown = true; await lost(W); W.discordDown = false; longAgo(W.env, 48 * HOUR); await openContracts(W.env); t.equal(about(W), 0, "reading tells nobody"); t.equal((await openContracts(W.env)).json.items.length, 1, "on the dashboard, told or not"); await hourly(W, "*/5 * * * *"); t.equal(about(W), 0);
  await hourly(W); t.equal(about(W), 1, "failed"); for (let i = 0; i < 3; i += 1) await hourly(W); await W.enter(OTHER()); t.equal(about(W), 1); t.equal(W.sent(), 1, "and MFL is sent nothing");
  const still = world(); still.discordDown = true; await lost(still); await hourly(still); t.equal(about(still), 0); still.discordDown = false; await hourly(still); t.equal(about(still), 1, "down for the first hour too");
  const S = world(); S.discordDown = true; await lost(S); S.discordDown = false; const db = S.env.UPS_MFL_DB, who = { leagueId: "74598", playerId: "15000" }; let tried = 0, now = Date.now();
  tellCommissioner(db, who, now, () => { tried += 1; return new Promise(() => {}); }); await new Promise((r) => wait(r, 20)); t.equal(tried, 1, "never finished");
  await tellCommissioner(db, who, now + 60000, () => (tried += 1)); t.equal(tried, 1, "it may still be on its way"); await tellCommissioner(db, { leagueId: "74598" }, now + HOUR, () => (tried += 1)); t.equal(tried, 2, "tried again"); await tellCommissioner(db, { leagueId: "74598" }, now + 2 * HOUR, () => (tried += 1)); t.equal(tried, 2);
  const C = world(); C.lose = (go) => { C.env.UPS_MFL_DB.raw.exec("CREATE TRIGGER stuck BEFORE UPDATE ON ups_settings WHEN NEW.key LIKE 'contract_send:%' BEGIN SELECT RAISE(ABORT, 'full'); END"); throw new Error("lost"); }; await C.enter(change()); C.env.UPS_MFL_DB.raw.exec("DROP TRIGGER stuck");
  await hourly(C); t.equal(about(C), 0, "it may still be on its way"); longAgo(C.env, HOUR); await hourly(C); t.equal(about(C), 1, "stopped before its answer was on file"); await hourly(C); t.equal(about(C), 1);
  const ok = world(); await lost(ok); t.equal(about(ok), 1); await hourly(ok); t.equal(about(ok), 1, "told at once: not again"); longAgo(ok.env, QUIET); await sayOf(ok.env, await ok.one(), "not_landed"); await hourly(ok); t.equal(about(ok), 1, "settled"); t.equal(ok.mfl.st.discord.filter((d) => d.body?.recipient_id && d.body.recipient_id !== KEITH).length, 0, "nobody else");
});

test("the salary import: a player with one waiting stops it, by name; the commissioner can go over it with a reason, which is kept, and it stays open", async () => {
  const row = (id) => ({ player_id: id, salary: "5000", contractStatus: "Vet-FAA", contractYear: "1", contractInfo: "CL 1|TCV 5K|AAV 5K" }), go = (W, ids, more) => { W.lose = async (send) => { await send(); return new Response("<status>OK</status>"); }; return callWorker(W.env, "POST", `/admin/import-salaries?${KEY}`, { body: { season: "2026", league_id: "74598", reason: "a test", rows: ids.map(row), ...more } }); };
  const none = world(); t.equal((await go(none, ["14056", "15000"])).status, 200, "none waiting: as before"); t.equal(none.sent(), 1); const W = world();
  await lost(W); let n = W.sent(); t.equal((await go(W, ["14056"])).status, 200, "another player"); t.equal(W.sent(), n += 1);
  const no = await go(W, ["14056", "15000"]); t.deepEqual([no.status, no.json.error, no.json.players.map((p) => [p.player_id, p.contract]), W.sent()], [409, "contract_not_settled", [["15000", "Contract change"]], n]); t.match(no.json.message, /override_unsettled/);
  const dry = await go(W, ["14056", "15000"], { dry_run: true }); t.deepEqual([dry.status, dry.json.contracts_not_settled.map((p) => p.player_id)], [200, ["15000"]], "the preview warns");
  const over = (o) => ({ override_unsettled: { acknowledged: true, player_ids: ["15000"], reason: "MFL has the wrong year", ...o } });
  for (const [o, code] of [[{ acknowledged: false }, "contract_not_settled"], [{ acknowledged: "true" }, "contract_not_settled"], [{ player_ids: ["14056"] }, "contract_not_settled"], [{ player_ids: "15000" }, "contract_not_settled"], [{ reason: " " }, "reason_required"]]) t.equal((await go(W, ["15000"], over(o))).json.error, code, JSON.stringify(o));
  t.equal(W.sent(), n); t.deepEqual((await W.one()).imports, []);
  const yes = await go(W, ["14056", "15000"], over()); t.equal(yes.status, 200, yes.text.slice(0, 300)); t.equal(W.sent(), n += 1);
  const one = await W.one(); t.deepEqual(one.imports.map((i) => [i.reason, i.terms.salary]), [["MFL has the wrong year", "5000"]]); t.equal(one.shows, "other"); t.equal((await W.enter(OTHER())).status, 409, "still open: no new contract"); t.equal(W.sent(), n);
  await go(W, ["15000"], over({ reason: "once more, to be sure" })); t.equal((await W.one()).imports.length, 2); t.equal(about(W), 1, "and one message in all");
  longAgo(W.env, QUIET); t.equal((await sayOf(W.env, await W.one(), "fixed")).status, 200); const kept = W.env.UPS_MFL_DB.raw.prepare("SELECT value FROM ups_settings WHERE key LIKE 'contract_settled:%'").all().map((r) => JSON.parse(r.value)); t.deepEqual([kept.length, kept[0].imports.length, kept[0].settled.outcome], [1, 2, "fixed"], "kept with what settled it");
  t.equal((await go(W, ["15000"])).status, 200, "settled: as before");
  const B = world(); B.env.UPS_MFL_DB.raw.exec("DROP TABLE ups_settings; CREATE TABLE ups_settings (key TEXT PRIMARY KEY)"); t.equal((await go(B, ["15000"])).status, 503, "can't be read"); t.equal(B.sent(), 0);
  const F = world(); await lost(F); F.env.UPS_MFL_DB.raw.exec("CREATE TRIGGER full BEFORE UPDATE ON ups_settings BEGIN SELECT RAISE(ABORT, 'full'); END"); t.equal((await go(F, ["15000"], over())).status, 503, "the reason can't be kept"); t.equal(F.sent(), 1);
  const S = world(); await lost(S); S.env.UPS_MFL_DB.raw.exec("UPDATE ups_settings SET value = json_remove(value, '$.http')"); t.equal((await go(S, ["15000"], over())).json.error, "contract_being_sent", "it may still be on its way"); t.equal(S.sent(), 1);
});

test("MFL's list is behind its own answer: the contract is confirmed on another look, sent once, and nobody is told", async () => {
  for (const reads of [1, 2]) {
    const W = world(); let old = null, left = 0; W.lose = async (go) => { old = JSON.parse(JSON.stringify(W.mfl.st.salaries)); left = reads; return go(); };
    const inner = globalThis.fetch; globalThis.fetch = async (u, i) => { if (left && /\/export\?/.test(String(u)) && /TYPE=salaries/.test(String(u))) { left -= 1; return new Response(JSON.stringify({ salaries: { leagueUnit: { player: old } } })); } return inner(u, i); };
    const r = await W.enter(change()); t.equal(r.status, 200, r.text.slice(0, 300)); t.equal(W.sent(), 1); t.equal(about(W), 0); t.equal((await openContracts(W.env)).json.items.length, 0);
  }
});

test("a tag's ten minutes hold the tag page only, not a trade's own drop step", async () => {
  const W = world(); await lost(W); const un = (more) => callWorker(W.env, "POST", `/roster-workbench/action?${KEY}`, { body: { action: "unload_player", league_id: "74598", season: "2026", franchise_id: "0003", player_id: "15000", ...more } });
  t.equal((await un()).json.code, "contract_not_known"); t.doesNotMatch((await un({ trade_drop: 1 })).text, /contract_not_known/);
});

test("what can't be put on file or read isn't sent", async () => {
  const W = world(); W.env.UPS_MFL_DB.raw.exec("CREATE TRIGGER full BEFORE INSERT ON ups_settings WHEN NEW.key LIKE 'contract_send:%' BEGIN SELECT RAISE(ABORT, 'full'); END"); const r = await W.enter(change()); t.equal(r.status, 502); t.match(r.json.reason, /nothing was changed/); t.equal(W.sent(), 0);
  const B = world(); B.env.UPS_MFL_DB.raw.prepare("INSERT INTO ups_settings (key, value, updated_at) VALUES ('contract_send:74598:15000:2026:x', 'not json', ?)").run(new Date().toISOString()); const b = await B.enter(change()); t.equal(b.status, 502, b.text.slice(0, 200)); t.equal(B.sent(), 0);
  const l = await openContracts(B.env); t.deepEqual([l.json.ok, l.json.errors], [false, ["contracts"]], "the list says so");
  B.lose = "before"; t.equal((await B.enter(change({ player_id: "14056" }))).status, 502); longAgo(B.env, 0); const rest = await openContracts(B.env); t.deepEqual([rest.json.items.map((i) => i.player_id), rest.json.errors], [["14056"], ["contracts"]], "the others are still listed"); B.env.UPS_MFL_DB.raw.prepare("UPDATE ups_settings SET value = json_set(value, '$.sent_at_utc', ?) WHERE key LIKE 'contract_send:74598:14056:%'").run(new Date(Date.now() - QUIET).toISOString()); t.equal((await sayOf(B.env, (await openContracts(B.env)).json.items[0], "not_landed")).status, 200, "and can be settled");
  const S = world(); S.lose = (go) => { S.env.UPS_MFL_DB.raw.exec("CREATE TRIGGER stuck BEFORE UPDATE ON ups_settings WHEN NEW.key LIKE 'contract_send:%' BEGIN SELECT RAISE(ABORT, 'full'); END"); throw new Error("lost"); }; t.equal((await S.enter(change())).status, 502); S.env.UPS_MFL_DB.raw.exec("DROP TRIGGER stuck");
  t.equal((await S.enter(OTHER())).status, 409, "its answer couldn't be kept either: still held"); longAgo(S.env, 3 * HOUR); const x = await S.one(); t.match(x.cause, /stopped before MFL's answer was on file/); t.equal(x.asked.salary, "20000"); t.equal((await S.enter(OTHER())).status, 409); t.equal(S.sent(), 0); t.equal(S.dms().length, 1);
});

test("nothing else about him waits: a trade, a cut, a claim, taxi, IR and a lineup answer and write the same with one open, and a move shows beside it", async () => {
  const at = (iso, fn) => { const real = Date.now; Date.now = () => Date.parse(iso); return Promise.resolve(fn()).finally(() => { Date.now = real; }); };
  const post = (W, path, body, q = OWNER) => callWorker(W.env, "POST", `${path}?${q}`, { body }), act = (action, player_id = "15000") => (W) => post(W, "/roster-workbench/action", { action, franchise_id: "0003", player_id });
  const flags = (W, f) => W.env.UPS_MFL_DB.raw.prepare("INSERT OR REPLACE INTO ups_settings (key, value) VALUES ('feature_flags', ?)").run(JSON.stringify(f)), game = (iso, a, b) => ({ kickoff: String(Date.parse(iso) / 1000), team: [{ id: a }, { id: b }] });
  const MOVES = {
    "a trade offer": (W) => post(W, "/api/trade", { from_fid: "0003", to_fid: "0002", give: ["P_15000"], receive: ["P_13100"], comments: "", simulate: false }),
    "a trade accepted": (W) => { const id = W.mfl.addPending({ offeringteam: "0002", offeredto: "0003", will_give_up: "13100,", will_receive: "15000,", comments: "" }); return post(W, "/api/trades/proposals/action", { action: "ACCEPT", trade_id: id, league_id: "74598", season: "2026", acting_franchise_id: "0003" }); },
    "a cut": (W) => at("2026-10-06T12:00:00-04:00", () => act("drop_player")(W)),   // in season, when cuts are open (cut_window.js)
    "taxi down": act("demote_taxi"), "taxi up": act("promote_taxi", "15001"), "IR": act("deactivate_ir"),
    "a claim": (W) => { flags(W, { WAIVERS_INAPP_ENABLED: "1" }); return at("2026-10-06T12:00:00-04:00", () => post(W, "/api/waivers/bbid-plan", { franchise_id: "0003", rounds: [{ round: 1, picks: [{ add_pid: "16641", bid_dollars: 1000, drop_pid: "15000" }] }] })); },
    // the made-up league is in Week 16, so the lineup is sent on that week's clock (the Worker moves on once a week's last game is over)
    "a lineup": (W) => { W.mfl.st.exportBody = { ...W.mfl.st.exportBody, liveScoring: { liveScoring: { week: "16" } }, nflSchedule: WEEK16, weeklyResults: { weeklyResults: { week: "16", franchise: [{ id: "0003", starters: "15000," }] } } }; return at("2026-12-24T17:00:00Z", () => post(W, "/api/submit-lineup", { franchiseId: "0003", starters: ["15000"] })); },
  };
  for (const [move, go] of Object.entries(MOVES)) {
    const seen = [];
    for (const open of [false, true]) {
      const W = world(); bindSelf(W.env); W.env.TWR_TEST_NOW_MS = String(Date.parse(move === "a claim" ? "2026-10-06T12:00:00-04:00" : "2026-08-20T16:00:00Z")); W.mfl.st.draftPicks = [{ round: "2", pick: "1", franchise: "0003", player: "15000" }];
      W.mfl.st.exportBody = { injuries: { injuries: { injury: [{ id: "15000", status: "IR" }] } }, calendar: { calendar: { event: [{ type: "WAIVER_BBID", start_time: "1786194000", end_time: "", happens: "22" }] } }, nflSchedule: { nflSchedule: { week: "5", matchup: [game("2026-10-08T20:15:00-04:00", "PIT", "CLE")] } } };
      if (open) { await lost(W); W.mfl.st.imports.length = 0; W.mfl.st.discord.length = 0; }
      if (move === "taxi down") for (const p of [W.mfl.st.rosters["0003"][0], W.mfl.st.salaries[0]]) Object.assign(p, { contractStatus: "Rookie-Draft", contractYear: "3", contractInfo: "CL 3|TCV 15K|AAV 5K" });
      const r = await go(W); seen.push({ status: r.status, text: r.text.replace(/\d{4}-\d\d-\d\dT[\d:.]+Z|"[^"]*(_ms|_ts|elapsed)[^"]*":\d+|\b1[78]\d{8,11}\b|[0-9a-f-]{32,36}/g, "~"), writes: W.mfl.writes().map((w) => [w.type, w.fields.DROP || w.fields.STARTERS || w.fields.RESPONSE || ""]), done: W.mfl.st.done.length, discord: W.mfl.st.discord.length });
    }
    t.deepEqual(seen[1], seen[0], move); t.ok(seen[0].writes.length >= 1 || seen[0].status < 300, `${move} went through: ${seen[0].status} ${seen[0].text.slice(0, 300)}`);
  }
  for (const [move, arrange, says] of [["traded", (st) => { st.rosters["0002"].push(st.rosters["0003"].shift()); }, /on team 0002 now, not 0003/], ["cut", (st) => { st.rosters["0003"].shift(); }, /on no team now: cut/]]) {
    const W = world(); await lost(W); longAgo(W.env, QUIET); t.deepEqual((await W.one()).discrepancies, []); arrange(W.mfl.st); const x = await W.one(); t.match(x.discrepancies.join(), says, move); t.match(x.note, says); t.equal((await W.enter(OTHER())).status, 409, "still held");
    t.equal((await sayOf(W.env, x, "fixed")).status, 200); t.equal(W.sent(), 1);
  }
});

test("the owner: his own page says which of his players has one, in words without terms; another team can't read it; a request he makes is kept and told of it", async () => {
  const W = world(); const ask = (fid, tok) => callWorker(W.env, "GET", `/api/contracts/unconfirmed?L=74598&franchise_id=${fid}${tok ? `&MFL_USER_ID=${tok}` : ""}`);
  t.deepEqual((await ask("0003", "tok-O")).json, { ok: true, waiting: [] }); await lost(W); const mine = await ask("0003", "tok-O"); t.equal(mine.json.waiting.length, 1, mine.text); t.match(mine.json.waiting[0].message, /Test Player: MFL hasn't confirmed the commissioner's contract change from .*you can still trade, cut or start him/); t.doesNotMatch(mine.text, /TCV|salary|20000/);
  t.deepEqual((await ask("0001", "tok-B")).json.waiting, [], "another team's own page"); for (const [fid, tok] of [["0003", "tok-B"], ["0003", ""], ["0003", "tok-commish"], ["", "tok-O"]]) t.ok((await ask(fid, tok)).status >= 400, `${fid} ${tok}`);
  const st = W.mfl.st, him = st.rosters["0003"].shift(); st.rosters["0001"].push(him); t.deepEqual([(await ask("0003", "tok-O")).json.waiting.length, (await ask("0001", "tok-B")).json.waiting.length], [0, 1], "after a trade his new team sees it");
  st.exportFail = { rosters: 500 }; t.equal((await ask("0003", "tok-O")).json.waiting.length, 1, "MFL unread: the team it was for"); st.exportFail = {}; st.rosters["0001"].pop(); st.rosters["0003"].unshift(him);
  const r = await callWorker(W.env, "POST", `/offer-mym?${OWNER}`, { body: change({ type: "MYM", submission_kind: "mym", contract_status: "Vet-MYM", commish_override_flag: 0 }) }); t.equal(W.sent(), 1); t.match(r.text, /nothing new goes in for him until the commissioner settles that one/, r.text.slice(0, 400)); t.equal(W.rows("contract_receipt:%").length, 1);
  t.equal(W.mfl.st.discord.filter((d) => d.body?.recipient_id && d.body.recipient_id !== KEITH).length, 0, "no owner is messaged");
  longAgo(W.env, QUIET); await sayOf(W.env, await W.one(), "not_landed"); t.deepEqual((await ask("0003", "tok-O")).json.waiting, []);
});

test("reading them: one search of this league's own rows, and it changes nothing", async () => {
  const W = world(); await lost(W); const db = W.env.UPS_MFL_DB.raw; for (let i = 0; i < 300; i += 1) db.prepare("INSERT INTO ups_settings (key, value, updated_at) VALUES (?, '{}', '')").run(`other:${i}`);
  const n = () => db.prepare("SELECT total_changes() AS n").get().n, before = n(); await openContracts(W.env); await callWorker(W.env, "GET", `/api/contracts/unconfirmed?${OWNER}&franchise_id=0003`); t.equal(n(), before);
  const plan = db.prepare("EXPLAIN QUERY PLAN SELECT key, value FROM ups_settings WHERE key >= ? AND key < ? AND (json_extract(value, '$.held') IS NULL)").all("contract_send:74598:", "contract_send:74598;").map((r) => r.detail).join(); t.match(plan, /SEARCH .*key>\? AND key<\?/);
});

test("the commissioner's page: MFL's own two pages for the season the server says is active, never the page's year; no season, no link", async () => {
  const src = fs.readFileSync(new URL("../site/commish/commish_settings.html", import.meta.url), "utf8"), part = src.slice(src.indexOf("  var CI = {"), src.indexOf("  function ciSettle("));
  for (const [answer, year] of [[{ ok: true, season: 2026 }, "2026"], [{ ok: true, season: "2027" }, "2027"], [{ ok: false, season: 2026 }, ""], [{ ok: true, season: "" }, ""], [null, ""], ["down", ""]]) for (const today of ["2026-12-31T23:00:00-05:00", "2027-01-01T00:30:00-05:00"]) {
    const box = { innerHTML: "" }, ctx = vm.createContext({ document: { getElementById: () => box }, $$: () => [], L: "74598", HOST: "www48.myfantasyleague.com", YEAR: "1999", apiUrl: (p) => p, encodeURIComponent, Number, Date: class extends Date { constructor(...a) { super(...(a.length ? a : [today])); } }, esc: (v) => String(v), franchiseName: (f) => f, s: (v) => String(v || "").trim(), csPill: (_, l) => l,
      fetchJSON: () => (answer === "down" ? Promise.reject(new Error("down")) : Promise.resolve(answer)) });
    await vm.runInContext(`${part}; ciSeason()`, ctx); const links = [...box.innerHTML.matchAll(/<a href="([^"]+)"[^>]*>([^<]+)</g)].map((m) => [m[2], m[1]]);
    t.deepEqual(links, year ? [["Unlock All Players", `https://www48.myfantasyleague.com/${year}/locked_players?L=74598`], ["Edit Player Salaries and Contracts", `https://www48.myfantasyleague.com/${year}/csetup?L=74598&C=SALARIES`]] : [], `${JSON.stringify(answer)} on ${today}`);
  }
});

test("the reset tool is gone", async () => {
  const W = world(), r = await callWorker(W.env, "POST", `/admin/reset-fa-contracts?${KEY}`, { body: { season: "2026", dry_run: true } }); t.equal(r.status, 404, r.text.slice(0, 200)); t.equal(W.sent(), 0);
});

quiet();
await run("contract_incidents");
