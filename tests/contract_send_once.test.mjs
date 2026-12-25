// ONE SEND AT A TIME FOR A PLAYER, AND ONLY OVER A CONTRACT THAT WAS READ. When MFL's rosters or contract list can't be read, or come back without what a check
// needs, each of these routes writes nothing and says so. When they can be read, the same request goes through. The real worker, a made-up MFL.
//   node tests/contract_send_once.test.mjs
import fs from "node:fs";
import vm from "node:vm";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { ADMIN_KEY, callWorker, makeMfl, makeWorkerEnv, newServer, quiet, workerFetch } from "./fixtures/worker_harness.mjs";
import { applyMigrations } from "./fixtures/d1_sqlite.mjs";

const wait = globalThis.setTimeout; globalThis.setTimeout = (fn, ms, ...a) => wait(fn, Math.min(Number(ms) || 0, 20), ...a);
const KEY = `&APIKEY=${ADMIN_KEY}`, OWN = { id: "15000", salary: "30000", contractYear: "2", contractStatus: "Vet-FAA", contractInfo: "CL 2|TCV 60K|AAV 30K|Y1-30K, Y2-30K" };
const page = () => new Response("<html>MyFantasyLeague is busy</html>", { status: 200, headers: { "content-type": "text/html" } });
// MFL's contract list, unread: a failed request, an error, a page, and answers without anybody on them.
const NO_LIST = { "500": (m) => { m.fail.salaries = 500; }, "an error": (m) => { m.body.salaries = { error: { $t: "busy" } }; }, "a page": (m) => { m.pages.push("salaries"); }, "nothing": (m) => { m.body.salaries = {}; }, "no league unit": (m) => { m.body.salaries = { salaries: {} }; }, "an empty league unit": (m) => { m.body.salaries = { salaries: { leagueUnit: { unit: "LEAGUE" } } }; } };
const TEAMS = ["0001", "0002", "0003", "0004", "0005", "0007", "0008", "0012"];

function world() {
  const env = makeWorkerEnv({ LEAGUE_ID: "74598", YEAR: "2026", TEST_SYNC_API_KEY: "sync" }), mfl = makeMfl();
  applyMigrations(env.UPS_MFL_DB, ["0029_tag_submissions.sql", "0047_restructure_submissions.sql", "0074_mym_submissions.sql"]);
  env.UPS_MFL_DB.raw.exec("ALTER TABLE ups_tag_submissions ADD COLUMN dry_run INTEGER NOT NULL DEFAULT 0");
  env.UPS_MFL_DB.raw.exec("ALTER TABLE ups_restructure_submissions ADD COLUMN voided_at_utc TEXT");
  env.UPS_MFL_DB.raw.exec("CREATE TABLE IF NOT EXISTS league_events (nfl_season TEXT, event TEXT, date TEXT); INSERT INTO league_events (nfl_season, event, date) VALUES ('2026', 'ups_contract_deadline', '2099-09-06')");
  const { id, ...own } = OWN;
  mfl.st.rosters = Object.fromEntries(TEAMS.map((f, i) => [f, [{ id: String(14000 + i), salary: 5000 }]])); mfl.st.rosters["0003"] = [{ id, ...own }];
  mfl.st.salaries = [{ ...OWN }, { id: "14000", salary: "5000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: "CL 1|TCV 5K|AAV 5K" }];
  mfl.install(); const inner = globalThis.fetch, W = { env, mfl, st: mfl.st, fail: (mfl.st.exportFail = {}), body: (mfl.st.exportBody = {}), pages: [], draft: "", asked: [], short: [], unlisted: [], status: null, forms: [] };
  // MFL's own word on each player, right or wrong lists aside. W.short: players its rosters leave out. W.unlisted: players its contract list leaves out.
  const on = (id) => Object.entries(W.st.rosters).filter(([, ps]) => ps.some((p) => String(p.id) === id)).map(([franchise_id]) => ({ franchise_id, status: "R" }));
  const statuses = (ids) => ({ playerRosterStatuses: { playerStatus: ids.map((id) => { const at = on(id); return at.length ? { id, roster_franchise: at.length > 1 ? at : at[0] } : { id, is_fa: "1" }; }) } });
  const json = (o) => new Response(JSON.stringify(o), { headers: { "content-type": "application/json" } });
  const rostersNow = () => ({ rosters: { franchise: Object.entries(W.st.rosters).map(([fid, ps]) => ({ id: fid, player: ps.map((p) => ({ id: String(p.id), status: p.status || "ROSTER" })) })) } });
  W.saved = { rosters: rostersNow(), league: "74598", season: "2026" };   // the last hourly copy, half an hour old
  // The hourly copies: W.saved an hour ago and now; W.older, when set, is the earlier one. W.copy(hours ago) → another set of them.
  W.copy = (h) => (h > 1 ? null : h && W.older !== undefined ? W.older : W.saved); W.times = {}; W.took = (h) => (W.times[h] ??= new Date(Date.now() - h * 3600000 - 1000).toISOString());   // a copy keeps the time it was taken
  env.UPS_MFL_BACKUPS = { put: async () => { W.puts = (W.puts || 0) + 1; }, get: async (key) => {
    W.gets = (W.gets || 0) + 1; const h = Array.from({ length: 30 }, (_, n) => n).find((n) => { const d = new Date(Date.now() - n * 3600000).toISOString(); return key === `snapshots/hourly/${d.slice(0, 10)}/${d.slice(11, 13)}.json`; }), c = h === undefined ? null : W.copy(h);
    return c ? { text: async () => c.text || JSON.stringify(c.rosters), customMetadata: { mfl_league_id: c.league, season: c.season, taken_at_utc: c.at === undefined ? W.took(h) : c.at } } : null;
  }, delete: async () => {} };
  globalThis.fetch = async (u, i) => {
    const url = new URL(String(u && u.url ? u.url : u)); W.asked.push(url);
    if (/draft_results\.xml$/.test(url.pathname)) return new Response(W.draft, { status: 200 });
    if (/\/export$/.test(url.pathname) && W.pages.includes(url.searchParams.get("TYPE"))) return page();
    const type = url.searchParams.get("TYPE"), get = !i || !i.method || i.method === "GET";
    if (/\/export$/.test(url.pathname) && type === "playerRosterStatus") return W.status ? W.status(url.searchParams.get("P").split(",")) : json(statuses(url.searchParams.get("P").split(",")));
    if (/\/csetup$/.test(url.pathname)) {
      if (!get) { W.forms.push({ team: url.searchParams.get("FRANCHISE"), body: String(i.body) }); return new Response("<html>Saved</html>"); }
      return new Response(`<form action="${url.pathname}?LEAGUE_ID=${url.searchParams.get("LEAGUE_ID")}&FRANCHISE=${url.searchParams.get("FRANCHISE")}&C=LOADROST"><input type="hidden" name="L" value="25625"><textarea name="PLAYER_NAMES"></textarea><select name="ROSTER"><option value="99999">Old</option></select></form>`);
    }
    if (/\/export$/.test(url.pathname) && get && !W.fail[type] && !(type in W.body) && ((type === "rosters" && W.short.length) || (type === "salaries" && W.unlisted.length))) {
      const r = await inner(u, i); if (r.status !== 200) return r; const data = await r.json();   // a redirect goes back as it is
      if (type === "rosters") for (const f of data.rosters.franchise) f.player = f.player.filter((p) => !W.short.includes(String(p.id))); else data.salaries.leagueUnit.player = data.salaries.leagueUnit.player.filter((p) => !W.unlisted.includes(String(p.id)));
      return json(data);
    }
    const r = await inner(u, i); return W.ok && i && i.method === "POST" && url.searchParams.get("TYPE") === "salaries" ? new Response("<status>OK</status>") : r;
  };
  W.sent = () => mfl.writes("salaries").filter((w) => w.method === "POST");
  W.tagged = (id, fid, side, action = "tag", at = "2026-07-20T12:00:00Z") => env.UPS_MFL_DB.raw.prepare("INSERT INTO ups_tag_submissions (league_id, season, franchise_id, player_id, position, tag_side, action, submitted_at_utc) VALUES ('74598', '2026', ?, ?, 'WR', ?, ?, ?)").run(fid, id, side, action, at);
  W.post = (path, body, q = KEY, server) => callWorker(env, "POST", `${path}?L=74598&YEAR=2026${q}`, { body, server });
  return W;
}
const refuses = async (label, arrange, call, says, status = 502) => { const W = world(); arrange(W); const r = await call(W); t.equal(W.sent().length, 0, `${label}: written`); t.equal(r.status, status, `${label}: ${r.status} ${r.text.slice(0, 300)}`); t.match(r.text, says, label); return { W, r }; };

const change = (more) => ({ L: "74598", YEAR: "2026", leagueId: "74598", year: "2026", type: "MANUAL_CONTRACT_UPDATE", submission_kind: "manual", player_id: "15000", player_name: "Test Player", franchise_id: "0003", franchise_name: "Gride", position: "WR",
  salary: 20000, contract_year: 2, contract_status: "Vet-FAA", contract_info: "CL 2| TCV 40K| AAV 20K", commish_override_flag: 1, ...more });
const ENTRIES = { "a correction": ["/commish-contract-update", change()], "a Mid-Year Multi": ["/offer-mym", change({ type: "MYM", submission_kind: "mym", contract_status: "Vet-MYM" })],
  "a restructure": ["/offer-restructure", change({ type: "RESTRUCTURE", submission_kind: "restructure", contract_info: "CL 2|TCV 60K|AAV 30K|Y1-20K, Y2-40K" })] };
test("a contract entered from the Front Office: not over a contract that couldn't be read", async () => {
  for (const [kind, [path, body]] of Object.entries(ENTRIES)) for (const [why, arrange] of Object.entries(NO_LIST)) {
    const { W, r } = await refuses(`${kind}, ${why}`, arrange, (w) => w.post(path, body), /couldn.t|unreadable|unverif/i);
    if (kind === "a correction") { t.equal(r.json.code, "CONTRACT_UNREADABLE"); t.match(r.json.reason, /nothing was changed/); }
    W.fail.salaries = 0; delete W.body.salaries; W.pages.length = 0; const again = await W.post(path, body); t.equal(again.status, 200, `${kind}, once it reads: ${again.text.slice(0, 300)}`); t.equal(W.sent().length, 1);
  }
});
test("a commissioner's correction still goes through: a player MFL's list doesn't have", async () => {
  const W = world(); W.st.salaries = W.st.salaries.filter((r) => r.id !== "15000"); const r = await W.post("/commish-contract-update", change()); t.equal(r.status, 200, r.text.slice(0, 300)); t.equal(W.sent().length, 1);
});
test("an extension needs the contract it extends: a player missing from MFL's list is refused, even with the stale-salary box checked", async () => {
  const EXT = change({ type: "MANUAL_CONTRACT_UPDATE", submission_kind: "extension", salary: 30000, contract_year: 3, contract_status: "Vet-FAA-Ext1", contract_info: "CL 3|TCV 100K|AAV 30K, 40K|Y1-30K, Y2-30K, Y3-40K|Ext: GRID" });
  for (const more of [{}, { confirm_stale_salary: 1 }]) {
    const { W, r } = await refuses("not on the list", (w) => { w.unlisted = ["15000"]; }, (w) => w.post("/commish-contract-update", { ...EXT, ...more }), /isn't on MFL's contract list/, 409); t.deepEqual([r.json.code, r.json.status, r.json.details.reason], ["CONTRACT_NOT_ON_LIST", "validation_fail", r.json.reason]);
    W.unlisted = []; const ok = await W.post("/commish-contract-update", { ...EXT, ...more }); t.equal(ok.status, 200, ok.text.slice(0, 300)); t.equal(W.sent().length, 1, "once he is on it");
  }
  const old = world(), stale = await old.post("/commish-contract-update", { ...EXT, contract_info: "CL 3|TCV 78K|AAV 8K, 40K|Y1-8K, Y2-30K, Y3-40K|Ext: GRID" }); t.deepEqual([stale.status, stale.json.error, old.sent().length], [409, "STALE_CURRENT_SALARY", 0], "the check itself is as it was");
});

// The pages' own code, against this server: each posts JSON and, when the answer isn't a 2xx, the same request again as a form.
const page_ = (p) => fs.readFileSync(new URL(`../site/${p}`, import.meta.url), "utf8");
const cut = (file, head) => { const src = page_(file), at = src.indexOf(head), indent = src.slice(src.lastIndexOf("\n", at) + 1, at); return src.slice(at, src.indexOf(`\n${indent}}\n`, at) + indent.length + 2); };
const WK = "https://worker.test/commish-contract-update?L=74598&YEAR=2026", EXT_1 = () => change({ submission_kind: "extension", salary: 30000, contract_year: 3, contract_status: "Vet-FAA-Ext1", contract_info: "CL 3|TCV 100K|AAV 30K, 40K|Y1-30K, Y2-30K, Y3-40K|Ext: GRID" });
const sandbox = (W) => { const log = [], window = { alert() {}, UPS_MOBILE: { api: { getStoredMflUserId: () => "tok-commish" } } }; return { log, window, ctx: vm.createContext({ window, URLSearchParams, fetch: workerFetch(W.env, log), appendViewerSessionQuery: (u) => `${u}&MFL_USER_ID=tok-commish`, safeStr: (v) => String(v == null ? "" : v).trim(), WK }) }; };
const posts = (heads, file) => async (W, body) => { const b = sandbox(W); vm.runInContext(heads.map((h) => cut(file, h)).join("\n"), b.ctx); b.ctx.P = body; return { said: await vm.runInContext('postContractUpdate(WK, P).then(() => "done", (e) => e.message)', b.ctx), log: b.log }; };
const PAGES = {
  "Front Office": posts(["async function postContractUpdate(url, payload)"], "rosters/v2/front_office.js"),
  "Roster Workbench": posts(["function parseMutationResult(text)", "function isContractMutationSuccessStatus(status)", "function contractMutationErrorMessage(", "function postContractUpdate(url, payload)"], "rosters/roster_workbench.js"),
  "phone": async (W, body) => { const b = sandbox(W); vm.runInContext(page_("m/front_office_extend_submit.js"), b.ctx);
    const r = await b.window.UPS_FRONT_OFFICE_EXT.submitExtension({ workerBase: "https://worker.test", leagueId: "74598", year: "2026", pid: "15000", fid: "0003", playerName: "Test", position: "WR", rosterRow: {}, commishOverride: true, option: { salaryToSend: body.salary, contractLength: body.contract_year, contractStatus: body.contract_status, contractInfo: body.contract_info } });
    return { said: r.ok ? "done" : r.error, log: b.log }; },
};
const importing = (W, answer) => { const inner = globalThis.fetch; let n = 0; globalThis.fetch = async (u, i) => { if (!(i && i.method === "POST" && /TYPE=salaries/.test(String(u)))) return inner(u, i); n += 1; return answer(() => inner(u, i)); }; return () => n; };
test("what each page says is what happened, and one request is sent to MFL once", async () => {
  const OUT = {
    "accepted": [(go) => go(), /^done$/], "sent, but it can't be read back": [async (go, W) => { const r = await go(); W.fail.salaries = 500; return r; }, /couldn't be read back, so it isn't known whether it changed\. Check his contract/],
    "MFL refuses it": [() => new Response("<error>Invalid salary</error>"), /^MFL refused this, and his contract is as it was\.$/], "MFL says OK and nothing changed": [() => new Response("<status>OK</status>"), /doesn't show a change\. Check his contract/],
    "MFL answers with a page": [() => new Response("busy", { status: 503 }), /didn't answer clearly, so it isn't known/], "a refusal, and his contract changed": [async (go) => { await go(); return new Response("<error>busy</error>"); }, /his contract isn't what it was/],
    "no answer at all": [() => { throw new Error("timed out"); }, /already sent to MFL and no answer came back, so it isn't known whether his contract changed\. Check his contract/],
  };
  for (const [page, post] of Object.entries(PAGES)) for (const [label, [answer, says]] of Object.entries(OUT)) for (const time of page === "phone" ? [{}] : [{ submitted_at_utc: "2026-12-25T15:00:00.000Z" }, {}]) {
    const W = world(), sent = importing(W, (go) => answer(go, W)), r = await post(W, { ...EXT_1(), ...time });
    t.match(r.said, says, `${page}, ${label}`); t.equal(sent(), 1, `${page}, ${label}: sent ${sent()} times`); t.equal(r.log.length, label === "accepted" ? 1 : 2, `${page}, ${label}`);
  }
  for (const [page, post] of Object.entries(PAGES)) { const W = world(); W.unlisted = ["15000"]; const r = await post(W, EXT_1()); t.match(r.said, /isn't on MFL's contract list.*nothing was changed/, page); t.equal(W.sent().length, 0); }
  const T = world(); T.fail.salaries = 500; t.match((await PAGES["Front Office"](T, { ...EXT_1(), submission_kind: "tag", contract_status: "TAG", contract_year: 1, tag_side: "OFFENSE", override_tag_deadline: 1 })).said, /Unable to verify existing franchise tags/);
});
test("entering a request again by hand sends it again, and nothing is sent that couldn't be put on file first", async () => {
  for (const time of [["2026-12-25T15:00:00.000Z", "2026-12-25T15:01:00.000Z"], [undefined, undefined]]) { const W = world(), sent = importing(W, () => new Response("<error>Invalid salary</error>")); for (const submitted_at_utc of time) await PAGES["Front Office"](W, { ...EXT_1(), submitted_at_utc }); t.equal(sent(), 2); }
  const same = world(), sent = importing(same, (go) => go()), body = { ...EXT_1(), submitted_at_utc: "2026-12-25T15:00:00.000Z" }; const [a, b] = await Promise.all([same.post("/commish-contract-update", body), same.post("/commish-contract-update", body)]); t.equal(sent(), 1, "two at once"); t.ok([a, b].some((x) => x.status === 200));
  const again = await same.post("/commish-contract-update", body); t.deepEqual([again.status, again.json.ok, sent()], [200, true, 1], "a lost answer is given again");
  await refuses("it can't be put on file", (w) => { w.env.UPS_MFL_DB.raw.exec("CREATE TABLE IF NOT EXISTS ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT); CREATE TRIGGER no_more BEFORE INSERT ON ups_settings WHEN NEW.key LIKE 'contract_send:%' BEGIN SELECT RAISE(ABORT, 'full'); END"); }, (w) => w.post("/commish-contract-update", EXT_1()), /Couldn't check whether this request was already sent, so nothing was changed/);
  const undone = world(), old = Date.now() - 3600000, form = PAGES["Front Office"]; t.equal((await form(undone, EXT_1())).said, "done"); undone.env.UPS_MFL_DB.raw.prepare("UPDATE ups_settings SET updated_at = ? WHERE key LIKE 'contract_send:%'").run(new Date(old).toISOString());
  undone.unlisted = ["15000"]; t.match((await form(undone, EXT_1())).said, /nothing was changed/, "refused now: not told the older one's answer"); t.equal(undone.sent().length, 1);
  for (const [bad, says] of [[{ salary: -1 }, /non-negative/], [{ contract_year: 0 }, /positive number/], [{ contract_info: "" }, /Missing required/]]) { const r = await PAGES.phone(world(), { ...EXT_1(), ...bad }); t.match(r.said, says); t.equal(r.log[0].status ?? 400, 400); }
  const dry = world(); for (let i = 0; i < 2; i += 1) t.equal((await dry.post("/commish-contract-update", { ...body, dry_run: 1 })).status, 200); t.equal((await dry.post("/commish-contract-update", body)).status, 200, "a dry run isn't a send"); t.equal(dry.sent().length, 1);
});

// One player's contract, one send at a time. ANSWERS: what MFL does with an import. `now` moves the kept rows back in time instead of the clock on.
const LATER = (W, ms) => { for (const r of W.env.UPS_MFL_DB.raw.prepare("SELECT key, updated_at FROM ups_settings WHERE key LIKE 'contract_send:%'").all()) W.env.UPS_MFL_DB.raw.prepare("UPDATE ups_settings SET updated_at = ? WHERE key = ?").run(new Date(Date.parse(r.updated_at) - ms).toISOString(), r.key); };
const formOf = (W, body) => workerFetch(W.env, [])(`${WK}${KEY}`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(Object.entries(body).map(([k, v]) => [k, String(v)])).toString() }).then(async (r) => ({ status: r.status, json: await r.json() }));
const EXT_2 = () => ({ ...EXT_1(), contract_year: 4, contract_status: "Vet-FAA-Ext2", contract_info: "CL 4|TCV 160K|AAV 30K, 50K|Y1-30K, Y2-30K, Y3-50K, Y4-50K|Ext: GRID" });
const TIMES = { "no time": () => ({}), "each its own time": (i) => ({ submitted_at_utc: `2026-12-25T15:${String(i).padStart(2, "0")}:00.000Z` }) };
const entered = (W) => W.env.UPS_MFL_DB.raw.prepare("SELECT COUNT(*) AS n FROM ups_extension_submissions").get().n;
const withLog = () => { const W = world(); applyMigrations(W.env.UPS_MFL_DB, ["0034_extension_submissions.sql"]); W.env.UPS_MFL_DB.raw.exec("ALTER TABLE ups_extension_submissions ADD COLUMN dry_run INTEGER NOT NULL DEFAULT 0"); return W; };
test("2 and 5 at once are one import, one log row and one announcement, with or without a time; what was turned away isn't sent by the page's repeat", async () => {
  for (const [time, at] of Object.entries(TIMES)) for (const n of [2, 5]) for (const [kind, bodies] of [["same terms", () => EXT_1()], ["different terms", (i) => (i % 2 ? EXT_2() : EXT_1())]]) {
    const label = `${n} at once, ${time}, ${kind}`, W = withLog(), told = [], sent = importing(W, async (go) => { await new Promise((r) => wait(r, 30)); return go(); });
    const inner = globalThis.fetch; globalThis.fetch = (u, i) => { if (/discord\.com\/api|api\.github\.com/.test(String(u)) && i && i.method === "POST") told.push(String(u).replace(/\d{6,}/g, "#")); return inner(u, i); };
    const all = Array.from({ length: n }, (_, i) => ({ ...bodies(i), ...at(i) })), first = await Promise.all(all.map((b) => W.post("/commish-contract-update", b)));
    t.equal(sent(), 1, label); t.equal(first.filter((r) => r.status === 200).length, 1, label); t.equal(entered(W), 1, `${label}: log`); const once = told.join(); t.ok(once, label);
    await Promise.all(all.filter((_, i) => first[i].status !== 200).map((b) => formOf(W, b))); t.equal(sent(), 1, `${label}: the form`); t.deepEqual([entered(W), told.join()], [1, once], `${label}: told once`); t.equal(new Set(told).size, told.length, `${label}: ${once}`);
    const won = all[first.findIndex((r) => r.status === 200)].contract_info; for (const [i, r] of first.entries()) if (r.status !== 200) t.match(r.json.reason, all[i].contract_info === won ? /already sent to MFL and its answer isn't known, so it wasn't sent again/ : /Another change to this player's contract was just sent.*so this one wasn't sent.*in ten minutes/, label);
  }
});
test("after a send without an answer: the same terms are a repeat and other terms wait, for ten minutes; then a person can send it again", async () => {
  for (const [time, at] of Object.entries(TIMES)) for (const landed of [false, true]) for (const n of [1, 2, 5]) {
    const W = world(), label = `${time}, landed ${landed}, ${n}`; let lose = true; const sent = importing(W, async (go) => { if (landed || !lose) { const r = await go(); if (!lose) return r; } throw new Error("connection lost"); });
    const lost = await W.post("/commish-contract-update", { ...EXT_1(), ...at(0) }); t.deepEqual([lost.status, lost.json.status, sent()], [502, "verify_unavailable", 1], label); t.match(lost.json.reason, /already sent to MFL and no answer came back.*Check his contract on MFL/);
    lose = false;
    for (const [body, says, status] of [[EXT_1, /already sent to MFL and its answer isn't known, so it wasn't sent again/, 502], [EXT_2, /Another change to this player's contract was just sent/, 409]]) for (const r of await Promise.all(Array.from({ length: n }, (_, i) => W.post("/commish-contract-update", { ...body(), ...at(i + 1) })))) { t.equal(r.status, status, label); t.match(r.json.reason, says, label); t.equal(r.json.details.reason, r.json.reason); t.equal(r.json.error, r.json.reason); }
    t.equal(sent(), 1, label); LATER(W, 595000); t.equal((await W.post("/commish-contract-update", { ...EXT_2(), ...at(7) })).status, 409, `${label}: not yet`); t.equal(sent(), 1); LATER(W, 6000);
    if (landed) continue;   // it is on MFL: the usual checks answer from here
    const again = await Promise.all(Array.from({ length: n }, (_, i) => W.post("/commish-contract-update", { ...EXT_1(), ...at(i + 20) }))); t.equal(sent(), 2, `${label}: once more`); t.equal(again.filter((r) => r.status === 200).length, 1, `${label}: ${again.map((r) => r.text.slice(0, 120))}`);
  }
});
test("after MFL refuses: the same or other terms can be sent at once, one of any number, and the page's own repeat gets the refusal", async () => {
  for (const [time, at] of Object.entries(TIMES)) for (const next of [EXT_1, EXT_2]) for (const n of [1, 2, 5]) {
    const W = world(), label = `${time}, ${n}`; let no = true; const sent = importing(W, (go) => (no ? new Response("<error>Invalid salary</error>") : go()));
    const first = { ...EXT_1(), ...at(0) }, r = await W.post("/commish-contract-update", first); t.equal(r.status, 409); t.match(r.json.reason, /MFL refused this/); no = false;
    const form = await formOf(W, first); t.deepEqual([form.status, form.json.reason, sent()], [409, r.json.reason, 1], label); await new Promise((x) => wait(x, 3));
    const all = await Promise.all(Array.from({ length: n }, (_, i) => W.post("/commish-contract-update", { ...next(), ...at(i + 1) }))); t.equal(sent(), 2, label); t.equal(all.filter((x) => x.status === 200).length, 1, `${label}: ${all.map((x) => x.text.slice(0, 160)).join("\n")}`);
  }
});
test("the terms he already has: nothing is sent, nobody waits, and it says so; for a tag the step counts as done", async () => {
  const NOW = change({ salary: "30000", contract_year: 2, contract_status: "Vet-FAA", contract_info: OWN.contractInfo }), says = "No change: those are his current terms.";
  for (const [page, post] of Object.entries(PAGES)) for (const more of [{}, { contract_status: "" }, { salary: 30000 }].slice(0, page === "phone" ? 1 : 3)) { const W = world(), r = await post(W, { ...NOW, ...more }); t.equal(r.said, says, page); t.equal(W.sent().length, 0); const next = await W.post("/commish-contract-update", change()); t.equal(next.status, 200, next.text.slice(0, 250)); t.equal(W.sent().length, 1, `${page}: straight after`); }
  const W = world(); for (const more of [{}, { submitted_at_utc: "2026-12-25T15:00:00.000Z" }]) { const r = await W.post("/commish-contract-update", { ...NOW, ...more }); t.deepEqual([r.status, r.json.ok, r.json.reason, r.json.details.reason, r.json.code, r.json.status], [409, false, says, says, "no_change", "import_no_change"]); }
  for (const differs of [{ salary: 31000 }, { contract_year: 1 }, { contract_status: "Vet-WW" }, { contract_info: "CL 2|TCV 60K|AAV 30K" }]) { const X = world(), r = await X.post("/commish-contract-update", { ...NOW, ...differs }); t.equal(r.status, 200, `${JSON.stringify(differs)}: ${r.text.slice(0, 250)}`); t.equal(X.sent().length, 1); }
  const T = world(); t.equal((await T.post("/commish-contract-update", TAG)).status, 200); const twice = await T.post("/commish-contract-update", { ...TAG, submitted_at_utc: "2026-12-25T15:01:00.000Z" }); t.deepEqual([twice.status, twice.json.ok, twice.json.details.reason, T.sent().length], [200, true, says, 1], twice.text.slice(0, 250));
  // a tag or an untag that landed while its answer was lost: entered again it isn't sent, and our own record gets it, once
  const L = world();
  const rec = () => [L.env.UPS_MFL_DB.raw.prepare("SELECT action FROM ups_tag_submissions").all().map((r) => r.action).join(), L.env.UPS_MFL_DB.raw.prepare("SELECT COUNT(*) AS n FROM ups_tag_master").get().n]; let lose = true; const sent = importing(L, async (go) => { const r = await go(); if (lose) throw new Error("lost"); return r; });
  const UNTAG = change({ submission_kind: "untag", tag_side: "OFFENSE", salary: 1000, contract_year: 1, contract_status: "WW", contract_info: "CL 1|TCV 1K|AAV 1K", override_tag_deadline: 1 });
  for (const [step, body, after] of [["tag", TAG, ["tag", 1]], ["untag", UNTAG, ["tag,untag", 0]]]) {
    const n = sent(), before = rec(); lose = true; t.equal((await L.post("/commish-contract-update", body)).status, 502, step); t.deepEqual([sent(), rec()], [n + 1, before], step); lose = false; LATER(L, 601000);
    const r = await L.post("/commish-contract-update", body); t.deepEqual([r.status, r.json.ok, sent(), rec()], [200, true, n + 1, after], `${step}: ${r.text.slice(0, 250)}`); t.match(r.json.details.reason, /nothing was sent.*tag record didn.t show this/);
    LATER(L, 601000); const more = await Promise.all([1, 2].map(() => L.post("/commish-contract-update", body))); for (const x of more) t.equal(x.json.details.reason, says); t.deepEqual([sent(), rec()], [n + 1, after], `${step}, again`);
  }
  L.env.UPS_MFL_DB.raw.prepare("INSERT INTO ups_tag_master (league_id, season, franchise_id, tag_side, player_id) VALUES ('74598', '2026', '0008', 'OFFENSE', '15000')").run(); LATER(L, 601000);   // another team's row for him isn't this untag's to clear
  const other = await L.post("/commish-contract-update", UNTAG); t.equal(other.json.details.reason, says); t.deepEqual(rec(), ["tag,untag", 1]);
  // the same terms, others, then the first again while MFL can't be read: the page isn't told the first one's success
  const Y = world(); t.equal((await Y.post("/commish-contract-update", change())).status, 200); await new Promise((r) => wait(r, 3)); t.equal((await Y.post("/commish-contract-update", { ...change(), contract_info: "CL 2| TCV 40K| AAV 20K| Y1-20K, Y2-20K" })).status, 200); Y.fail.salaries = 500; t.match((await PAGES["Front Office"](Y, change())).said, /Couldn't read this player's contract/);
  const D = world(), dry = await D.post("/commish-contract-update", { ...NOW, dry_run: 1 }); t.deepEqual([dry.json.details.reason, D.sent().length], [`DRY RUN: ${says}`, 0]);
});
// What was announced before this change is announced as it was, and nothing else is: a new post needs Keith's yes first.
const told = (W) => { const inner = globalThis.fetch; let discord = 0, activity = 0; W.env.GITHUB_PAT = "test-token"; globalThis.fetch = (u, i) => { if (i && i.method === "POST") { if (/discord\.com\/api/.test(String(u))) discord += 1; if (/api\.github\.com/.test(String(u))) { if (/log-contract-activity/.test(String(i.body))) activity += 1; return Promise.resolve(new Response(null, { status: 204 })); } } return inner(u, i); }; return () => [discord > 0, activity > 0]; };
test("a change of salary alone goes through and is on file, and isn't announced; a change of terms is announced as before", async () => {
  const NOW = change({ salary: "30000", contract_year: 2, contract_status: "Vet-FAA", contract_info: OWN.contractInfo });
  const landed = (W) => W.env.TWB_OUTBOX_DB.raw.prepare("SELECT landed FROM salary_change_log WHERE player_id = '15000'").all().map((r) => r.landed).join();
  for (const [label, more, says] of [["salary alone", { salary: 31000 }, false], ["years", { contract_year: 1 }, true], ["status", { contract_status: "Vet-WW" }, true], ["info", { contract_info: "CL 2|TCV 60K|AAV 30K" }, true], ["salary and terms", { salary: 20000, contract_info: "CL 2| TCV 40K| AAV 20K" }, true]]) {
    const W = world(), posts = told(W), r = await W.post("/commish-contract-update", { ...NOW, ...more }); t.deepEqual([r.status, r.json.ok, W.sent().length, posts()], [200, true, 1, [says, says]], `${label}: ${r.text.slice(0, 300)}`); t.equal(landed(W), "1", label);
  }
  // a tag that landed while its answer was lost, caught up later: on our record, told to nobody. A tag that goes straight through is told as before.
  const T = world(), first = told(T); t.equal((await T.post("/commish-contract-update", TAG)).status, 200); t.deepEqual(first(), [true, true], "a tag");
  const L = world(); let lose = true; importing(L, async (go) => { const r = await go(); if (lose) throw new Error("lost"); return r; }); const later = told(L);
  t.equal((await L.post("/commish-contract-update", TAG)).status, 502); lose = false; LATER(L, 601000); const r = await L.post("/commish-contract-update", TAG);
  t.deepEqual([r.status, L.env.UPS_MFL_DB.raw.prepare("SELECT COUNT(*) AS n FROM ups_tag_submissions").get().n, later()], [200, 1, [false, false]], r.text.slice(0, 300));
});
test("two tabs on two servers are one import; after a restart, a send whose answer was lost still holds him", async () => {
  const two = await newServer(), UPDATE = "/commish-contract-update"; t.ok(two !== await newServer(), "separate servers");
  for (const [time, at] of Object.entries(TIMES)) for (const other of [EXT_1, EXT_2]) for (const delay of [0, 5, 20]) {
    const W = world(), label = `${time}, ${delay}, ${other === EXT_1 ? "same" : "other"} terms`, sent = importing(W, async (go) => { await new Promise((r) => wait(r, 40)); return go(); });
    const a = W.post(UPDATE, { ...EXT_1(), ...at(0) }); await new Promise((r) => wait(r, delay)); const all = await Promise.all([a, W.post(UPDATE, { ...other(), ...at(1) }, KEY, two)]);
    t.equal(sent(), 1, label); t.equal(all.filter((r) => r.status === 200).length, 1, `${label}: ${all.map((r) => r.text.slice(0, 160)).join("\n")}`);
  }
  for (const landed of [false, true]) {
    const W = world(); let lose = true; const sent = importing(W, async (go) => { if (landed || !lose) { const r = await go(); if (!lose) return r; } throw new Error("connection lost"); });
    t.equal((await W.post(UPDATE, EXT_1())).status, 502); lose = false; const restarted = await newServer();
    for (const [body, status] of [[EXT_1(), 502], [EXT_2(), 409]]) { const r = await W.post(UPDATE, body, KEY, restarted); t.equal(r.status, status, r.text.slice(0, 250)); } t.equal(sent(), 1, `landed ${landed}`);
  }
});
test("a request whose check of his contract is older than another's send isn't sent; another player isn't held up", async () => {
  const W = world(), sent = importing(W, (go) => go()), inner = globalThis.fetch; let hold = null, reached; const at = new Promise((r) => { reached = r; }); let first = true;
  globalThis.fetch = async (u, i) => { if (first && /TYPE=salaries/.test(String(u)) && /export/.test(String(u))) { first = false; const r = await inner(u, i); await new Promise((go) => { hold = go; reached(); }); return r; } return inner(u, i); };
  const slow = W.post("/commish-contract-update", EXT_2()); await at; await new Promise((x) => wait(x, 3)); t.equal((await W.post("/commish-contract-update", EXT_1())).status, 200); hold(); const r = await slow;
  t.deepEqual([r.status, r.json.code, sent()], [409, "contract_changed_meanwhile", 1], r.text.slice(0, 200)); t.equal((await formOf(W, EXT_2())).json.reason, r.json.reason); t.equal(sent(), 1);
  const X = world(), out = importing(X, () => { throw new Error("connection lost"); }); await X.post("/commish-contract-update", change()); await X.post("/commish-contract-update", change({ player_id: "14000", franchise_id: "0001" })); t.equal(out(), 2);
});
test("another contract type is tried only when MFL refused the first, never over a send that may have landed", async () => {
  const blank = change({ contract_status: "" }); for (const [answer, times] of [[() => new Response("busy", { status: 503 }), 1], [() => { throw new Error("lost"); }, 1], [() => new Response("<status>OK</status>"), 1], [() => new Response("<error>Invalid status</error>"), 3]]) { const W = world(), sent = importing(W, answer); await W.post("/commish-contract-update", blank); t.equal(sent(), times, String(answer)); }
});

// An expired rookie: picked 3.04 in 2023 ($2,000 a year), "0" years left. A receiver's raise is $10,000 for one year and $20,000 a year for two.
const rookie = (w, row = {}, on = {}, picks = [{ round: "03", pick: "04", player: "15000", franchise: "0003" }]) => {
  Object.assign(w.st.salaries.find((r) => r.id === "15000"), { salary: "", contractYear: "0", contractStatus: "Rookie", contractInfo: "CL 3| TCV 6K| AAV 2K", ...row });
  w.st.positions = { ...w.st.positions, 15000: "WR" }; w.st.draftPicks = picks;
  w.body.rosters = { rosters: { franchise: TEAMS.map((id) => ({ id, player: id === "0003" ? { id: "15000", status: "TAXI_SQUAD", drafted: "3.04 (2023)", ...on } : { id: "14001" } })) } };
};
const DEAL = (more) => change({ submission_kind: "extension", salary: 12000, contract_year: 1, contract_status: "EXT1", contract_info: "CL 1|TCV 12K|AAV 12K|Y1-12K|Ext: GRID|GTD: 9K", ...more });
const DEAL2 = (y1, y2, more) => DEAL({ salary: y1 * 1000, contract_year: 2, contract_status: y1 === y2 ? "EXT2" : `EXT2-${y1 > y2 ? "FL" : "BL"}`, contract_info: `CL 2|TCV 44K|AAV 22K|Y1-${y1}K, Y2-${y2}K|Ext: GRID|GTD: 33K`, ...more });
const wrote = (W) => { const d = W.sent()[0].fields.DATA; return Object.fromEntries([...d.matchAll(/ (\w+)="([^"]*)"/g)].filter((m) => m[1] !== "unit").map((m) => [m[1], m[2]])); };
// The league's own rows, as MFL gave them on December 24, 2026: every kind of rookie contract there is, with its salary blanked and its years run out.
const SAVED = (file) => JSON.parse(fs.readFileSync(new URL(`../data/mfl-snapshots/2026-12-24/${file}.json`, import.meta.url), "utf8"));
const REAL = () => { const on = new Map(SAVED("rosters").rosters.franchise.flatMap((f) => [].concat(f.player || [])).map((p) => [p.id, p.drafted])); return [].concat(SAVED("salaries").salaries.leagueUnit).flatMap((u) => u.player).filter((p) => /rookie/i.test(p.contractStatus)).map((p) => ({ contractStatus: p.contractStatus, contractInfo: p.contractInfo, contractYear: p.contractYear, was: p.salary, drafted: on.get(p.id) })); };
const SMALL = (more) => DEAL({ salary: 4000, contract_status: "Vet-Ext1", contract_info: "CL 1|TCV 4K|AAV 4K|Y1-4K|Ext: GRID|GTD: 0K", ...more });
const sixth = (row) => (w) => { rookie(w, { contractStatus: row.contractStatus, contractInfo: row.contractInfo }, { drafted: row.drafted.replace("(2024)", "(2023)") }, [{ round: "06", pick: /\.(\d+)/.exec(row.drafted)[1], player: "15000" }]); w.st.positions = { ...w.st.positions, 15000: "LB" }; };
test("the write can't be read back: one import, never a second one with another status", async () => {
  const W = world(), inner = globalThis.fetch; globalThis.fetch = async (u, i) => { const r = await inner(u, i); if (i && i.method === "POST" && /TYPE=salaries/.test(String(u))) W.fail.salaries = 500; return r; };
  const r = await W.post("/commish-contract-update", change({ contract_status: "" })); t.equal(W.sent().length, 1, r.text.slice(0, 300)); t.match(W.sent()[0].fields.DATA, /contractStatus="Vet-FAA"/); t.equal(r.json.status, "verify_unavailable", r.text.slice(0, 300));
});

const TAG = change({ submission_kind: "tag", contract_status: "TAG", contract_year: 1, tag_side: "OFFENSE", contract_info: "CL 1|TCV 33K|AAV 33K|TAG", salary: 33000, override_tag_deadline: 1 });

const tagUsed = (W, listed = true) => { W.st.rosters["0003"].push({ id: "14056", salary: 9000 }); W.st.salaries.push({ id: "14056", salary: "9000", contractYear: "1", contractStatus: "Tag", contractInfo: "CL 1" }); if (!listed) W.unlisted = ["14056"]; };
const tag = (W, more) => W.post("/commish-contract-update", { ...TAG, ...more });
const noTag = async (label, arrange, says, more) => { const W = world(); arrange(W); const r = await tag(W, more); t.ok(r.status >= 400, `${label}: ${r.status} ${r.text.slice(0, 250)}`); t.equal(W.sent().length, 0, label); t.match(r.text, says, label); return W; };
test("a tag whose result isn't known: the page's step that takes the player off the roster again is refused", async () => {
  const off = (W) => W.post("/roster-workbench/action", { action: "unload_player", league_id: "74598", season: "2026", franchise_id: "0003", player_id: "15000" });
  for (const [label, answer, stays] of [["not read back", async (go, W) => { const r = await go(); W.fail.salaries = 500; return r; }, true], ["nothing changed", () => new Response("<status>OK</status>"), true], ["no answer", () => { throw new Error("timed out"); }, true], ["refused", () => new Response("<error>Invalid salary</error>"), false], ["accepted", (go) => go(), false]]) {
    const W = world(), sent = importing(W, (go) => answer(go, W)), r = await W.post("/commish-contract-update", TAG); t.equal(sent(), 1, `${label}: ${r.text.slice(0, 200)}`);
    delete W.fail.salaries; const u = await off(W); t.equal(u.json.code === "contract_not_known", stays, `${label}: ${u.status} ${u.text.slice(0, 200)}`); if (stays) { t.equal(u.status, 409); t.equal(W.forms.length, 0); t.match(u.json.error, /stays on the roster/); }
    W.env.UPS_MFL_DB.raw.prepare("UPDATE ups_settings SET updated_at = ? WHERE key LIKE 'contract_send:%'").run(new Date(Date.now() - 660000).toISOString()); t.notEqual((await off(W)).json.code, "contract_not_known", `${label}, eleven minutes later`);
  }
  const W = world(); W.env.UPS_MFL_DB.raw.exec("CREATE TABLE IF NOT EXISTS ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)"); W.env.UPS_MFL_DB.raw.prepare("INSERT INTO ups_settings VALUES ('contract_send:74598:2026:15000:x', 'not json', ?)").run(new Date().toISOString());
  const u = await off(W); t.deepEqual([u.status, u.json.code, W.forms.length], [502, "contract_not_known", 0]);
});

const PICKS = `<draftResults><draftUnit unit="LEAGUE"><draftPick round="1" pick="04" franchise="0001" player="14000" /><draftPick round="1" pick="05" franchise="0003" player="15000" /></draftUnit></draftResults>`;
const reconcile = (W) => W.post("/acquisition-hub/rookie-draft/reconcile-contracts", {});
let draftLeague = 0;

const RESET = { season: "2026", league_id: "74598" }, look = (W, more) => W.post("/admin/reset-fa-contracts", { ...RESET, ...more }), go = (W, check, more) => look(W, { dry_run: false, check, ...more });
const clear = async (W) => { const c = await look(W); return c.json.check ? go(W, c.json.check) : c; };   // the check, then the run with what it gave
test("clearing free agents' contracts: only with every team's players and the contract list", async () => {
  const cut = (W) => { W.st.salaries.push({ id: "17000", salary: "4000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: "CL 1" }); };
  const bad = { "no teams": (m) => { m.body.rosters = { rosters: {} }; }, "an error": (m) => { m.body.rosters = { error: { $t: "busy" } }; }, "a team missing": (m) => { delete m.st.rosters["0003"]; }, "a team without players": (m) => { m.st.rosters["0003"] = []; }, "one team only": (m) => { m.body.rosters = { rosters: { franchise: { id: "0001", player: { id: "14000" } } } }; }, "the league's teams can't be read": (m) => { m.fail.league = 500; } };
  for (const [why, arrange] of Object.entries(bad)) await refuses(why, (w) => { cut(w); arrange(w); }, clear, /Failed to fetch rosters|nothing was written/i);
  for (const [why, arrange] of Object.entries(NO_LIST)) await refuses(why, (w) => { cut(w); arrange(w); }, clear, /Failed to fetch salaries|nothing was written/i);
  const W = world(); cut(W); const r = await clear(W); t.equal(W.sent().length, 1, r.text.slice(0, 300)); t.deepEqual([...W.sent()[0].fields.DATA.matchAll(/id="(\d+)"/g)].map((m) => m[1]), ["17000"]);
});

const FA = { id: "17000", salary: "4000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: "CL 1" };
const cleared = (W) => [...W.sent()[0].fields.DATA.matchAll(/id="(\d+)"/g)].map((m) => m[1]);
test("clearing free agents' contracts: a player missing from the rosters but still on a team stops the whole run", async () => {
  const two = (w) => { w.st.salaries.push({ ...FA }); w.st.rosters["0003"].push({ id: "14090" }); };   // so the team still has somebody
  {
    const { W, r } = await refuses("one missing", (w) => { two(w); w.short = ["15000"]; }, look, /missing 1 player who is still on a team there\. Nothing was written/); t.deepEqual([r.json.error, r.json.still_on_a_team, r.json.player_ids], ["rosters_incomplete", 1, ["15000"]]);
    W.short = []; W.ok = true; const ok = await clear(W); t.equal(ok.status, 200, ok.text.slice(0, 200)); t.deepEqual(cleared(W), ["17000"], "read whole: only the free agent");
  }
  const { r } = await refuses("two missing", (w) => { two(w); w.st.rosters["0001"].push({ id: "14091" }); w.short = ["15000", "14000"]; }, clear, /missing 2 players who are still on a team/); t.equal(r.json.still_on_a_team, 2);
  const bad = { "a failed request": () => new Response("busy", { status: 500 }), "a page": page, "an error": () => new Response('{"error":{"$t":"busy"}}'), "nothing": () => new Response("{}"), "nobody": () => new Response('{"playerRosterStatuses":{}}'), "somebody else": () => new Response('{"playerRosterStatuses":{"playerStatus":{"id":"1","is_fa":"1"}}}'), "neither a team nor free": () => new Response('{"playerRosterStatuses":{"playerStatus":{"id":"17000"}}}') };
  for (const [why, status] of Object.entries(bad)) await refuses(why, (w) => { two(w); w.status = status; }, clear, /Couldn't check on MFL.*Nothing was written/);
});
test("clearing free agents' contracts: whoever was in the last saved copy and isn't now has to have left in MFL's log", async () => {
  const ago = (min) => String(Math.floor(Date.now() / 1000) - min * 60), tx = (type, transaction, min = 5) => ({ type, transaction, franchise: "0003", timestamp: ago(min) });
  // 14090 was on 0003 in the copy. He isn't on MFL's rosters now, and he has no contract to clear, so only the copy shows he is missing.
  const was = (w, log) => { w.st.salaries.push({ ...FA }); w.st.transactions = log; w.saved.rosters.rosters.franchise.find((f) => f.id === "0003").player.push({ id: "14090" }); };
  for (const [why, log] of Object.entries({ "nothing in the log": [], "cut before the copy": [tx("FREE_AGENT", "|14090,", 600)], "cut, then picked up again": [tx("FREE_AGENT", "|14090,", 9), tx("FREE_AGENT", "14090,|", 4)], "somebody else cut": [tx("FREE_AGENT", "|14091,")], "he was added in that move": [tx("BBID_WAIVER", "14090,|1000|14091,")], "a kind of move we don't know": [tx("OTHER", "|14090,")] })) {
    const { r } = await refuses(why, (w) => was(w, log), clear, /1 player in our last saved copies of the rosters isn't on them now, and MFL's log doesn't show why\. Nothing was written/); t.deepEqual([r.json.not_explained, r.json.player_ids], [1, ["14090"]], why);
  }
  for (const [why, log] of Object.entries({ "cut": [tx("FREE_AGENT", "|14090,")], "cut in a claim": [tx("BBID_WAIVER", "14099,|1000|14090,")], "taken off by the commissioner": [tx("LOAD_ROSTERS", "|14091,14090,")], "added, then cut": [tx("FREE_AGENT", "14090,|", 9), tx("FREE_AGENT", "|14090,", 4)] })) { const W = world(); W.ok = true; was(W, log); const r = await clear(W); t.equal(r.status, 200, `${why}: ${r.text.slice(0, 200)}`); t.deepEqual(cleared(W), ["17000"], why); }
  for (const [why, body] of Object.entries({ "an error": { error: { $t: "busy" } }, "nothing": {} })) await refuses(`the log: ${why}`, (w) => { was(w, []); w.body.transactions = body; }, clear, /log couldn't be read/);
  for (const [why, f] of Object.entries({ "no copy": (w) => { w.saved = null; }, "another league's": (w) => { w.saved.league = "25625"; }, "last season's": (w) => { w.saved.season = "2025"; }, "a copy without a team": (w) => { w.saved.rosters.rosters.franchise.pop(); }, "a copy with an empty team": (w) => { w.saved.rosters.rosters.franchise[0].player = []; }, "nowhere to look": (w) => { delete w.env.UPS_MFL_BACKUPS; } })) await refuses(why, (w) => { w.st.salaries.push({ ...FA }); f(w); }, clear, /Couldn't read two recent saved copies/);
  // The daily copies count when there are no hourly ones.
  const D = world(); D.st.salaries.push({ ...FA }); const kept = D.saved.rosters, start = Date.now(); D.env.UPS_MFL_BACKUPS = { get: async (k) => {
    for (const n of [0, 1]) { const at = new Date(start - n * 86400000 - 1000).toISOString(), day = new Date(start - n * 86400000).toISOString().slice(0, 10), v = { [`snapshots/${day}/_snapshot_meta.json`]: { iso_timestamp: at, league_id: "74598", season_year: "2026", parts: [{ name: "rosters", ok: true }] }, [`snapshots/${day}/rosters.json`]: kept }[k]; if (v) return { text: async () => JSON.stringify(v) }; }
    return null; } };
  D.ok = true; t.equal((await clear(D)).status, 200); t.deepEqual(cleared(D), ["17000"]);
  const Z = world(); Z.saved = null; const z = await clear(Z); t.deepEqual([z.status, Z.sent().length, Z.gets || 0], [200, 0, 0], `nobody to clear: ${z.text.slice(0, 200)}`);
});

const logged = (W) => { try { return W.env.UPS_MFL_DB.raw.prepare("SELECT COUNT(*) AS n FROM salary_change_log").get().n; } catch (_) { return 0; } };
const minutes = async (n, fn) => { const real = Date.now; Date.now = () => real() + n * 60000; try { return await fn(); } finally { Date.now = real; } };
const league = (w) => { w.ok = true; w.st.rosters["0001"].push({ id: "14093", status: "TAXI_SQUAD" }); w.st.salaries.push({ ...FA }, { id: "17001", salary: "0", contractYear: "0", contractStatus: "", contractInfo: "" }, { id: "16500", salary: "2000", contractYear: "1", contractStatus: "TAG", contractInfo: "CL 1" }); };
test("the look before clearing: it writes nothing, and says which copies, how many, who would be reset, and who wouldn't be and why", async () => {
  const W = world(); league(W); W.st.players = { 17000: "Free, Agent" };
  const gone = { id: "14090" }; for (const f of W.saved.rosters.rosters.franchise) if (f.id === "0003") f.player.push(gone);
  W.st.transactions = [{ type: "FREE_AGENT", transaction: "|14090,", franchise: "0003", timestamp: String(Math.floor(Date.now() / 1000) - 60) }];
  const { status, json: c, text } = await look(W); t.equal(status, 200, text.slice(0, 300));
  t.deepEqual([W.sent().length, W.puts || 0, logged(W), W.mfl.writes().length], [0, 0, 0, 0], "nothing written anywhere");
  t.deepEqual([c.teams, c.rostered_count, c.contract_rows, c.explained_departures, c.unexplained_departures], [8, 9, 5, 1, []]);
  t.deepEqual(c.copies.map((x) => [x.minutes_old, x.teams, x.players]), [[0, 8, 9], [60, 8, 9]]); t.ok(c.copies.every((x) => /^snapshots\/hourly\//.test(x.copy) && Date.parse(x.taken_at_utc)));
  t.deepEqual(c.would_reset.map((x) => [x.player_id, x.contract.contractStatus, x.contract.salary]), [["16500", "TAG", "2000"], ["17000", "Vet-FAA", "4000"]]);
  const why = Object.fromEntries(c.would_not_reset.map((x) => [x.player_id, x.reason])); t.equal(c.would_not_reset.length, 10);
  t.deepEqual([why["15000"], why["14093"], why["17001"]], ["On team 0003.", "On team 0001, taxi squad.", "On no team, and MFL already shows no contract."]);
  const done = await go(W, c.check); t.equal(done.status, 200, done.text.slice(0, 300)); t.deepEqual([cleared(W), done.json.landed_count, logged(W)], [["16500", "17000"], done.json.posted_count, 2]);
});
test("the run needs a check: given by this server, for this league and season, no more than half an hour old", async () => {
  const no = async (label, W, r, error) => { t.deepEqual([r.status, r.json.error, W.sent().length], [409, error, 0], `${label}: ${r.text.slice(0, 200)}`); t.match(r.json.message, /Nothing was written/); };
  const W = world(); league(W); const { check } = (await look(W)).json;
  for (const none of [undefined, "", null]) await no("no check", W, await go(W, none), "check_first");
  const parts = check.split("."), swap = (i, v) => parts.map((x, k) => (k === i ? v : x)).join(".");
  for (const [label, bad] of Object.entries({ "made up": "yes", "a later time": swap(2, String(Number(parts[2]) + 1000)), "another list": swap(4, "0".repeat(32)), "no signature": parts.slice(0, -1).join("."), "a true flag": true, "an object": { ok: true } })) await no(label, W, await go(W, bad), "check_not_valid");
  await no("another season", W, await go(W, check, { season: "2025" }), "check_not_valid"); await no("another league", W, await go(W, check, { league_id: "25625" }), "check_not_valid");
  await no("31 minutes later", W, await minutes(31, () => go(W, check)), "check_too_old"); await no("from the future", W, await minutes(-1, () => go(W, check)), "check_too_old");
  t.equal((await W.post("/admin/reset-fa-contracts", RESET, "")).status, 401, "the look has the run's sign-in"); t.equal(W.sent().length, 0);
});
test("the run looks again: anything on the list that changed since the check stops it", async () => {
  const CHANGES = {
    "a free agent was signed": [(w) => w.st.rosters["0003"].push({ id: "17000" }), "who_would_be_reset"], "one more to reset": [(w) => w.st.salaries.push({ ...FA, id: "17005" }), "who_would_be_reset"],
    "a contract on the list is different": [(w) => { w.st.salaries.find((x) => x.id === "17000").salary = "4500"; }, "who_would_be_reset"], "a player moved to another team": [(w) => { w.st.rosters["0008"].push(w.st.rosters["0001"].pop()); }, "who_would_not"],
    "off the taxi squad": [(w) => { w.st.rosters["0001"][1].status = "ROSTER"; }, "rosters"], "another saved copy": [(w) => { w.older = { ...w.saved, rosters: JSON.parse(JSON.stringify(w.saved.rosters)) }; w.older.rosters.rosters.franchise[0].player.push({ id: "14093" }); }, "saved_copies"],
  };
  for (const [label, [alter, part]] of Object.entries(CHANGES)) {
    const W = world(), at = Date.now(), real = Date.now; league(W); Date.now = () => at;   // so the copies' own times stay as they are
    try { const { check } = (await look(W)).json; t.ok(check, label); alter(W); const r = await go(W, check); t.deepEqual([r.status, r.json.error, W.sent().length], [409, "changed_since_check", 0], `${label}: ${r.text.slice(0, 200)}`); t.ok(r.json.changed.includes(part), `${label}: ${r.json.changed}`); } finally { Date.now = real; }
  }
  const S = world(), row = () => S.st.salaries.find((x) => x.id === "17000"); league(S); const same = (await look(S)).json.check; row().salary = "4500"; t.equal((await go(S, same)).status, 409); row().salary = "4000"; t.equal((await go(S, same)).status, 200, "and back again"); t.equal(S.sent().length, 1);
  const B = world(); league(B); const { check } = (await look(B)).json; B.short = ["15000"]; B.st.rosters["0003"].push({ id: "14090" });
  const r = await go(B, check); t.deepEqual([r.status, r.json.error, B.sent().length], [502, "rosters_incomplete", 0], "and what stops the look stops the run");
});
test("the look says plainly what MFL's player status answers, and when it leaves the teams out", async () => {
  const say = (of) => (w) => { league(w); w.status = (ids) => new Response(JSON.stringify({ playerRosterStatuses: { playerStatus: ids.map((id) => of(id)).filter(Boolean) } })); }, free = (id) => ["16500", "17000"].includes(id);
  const W = world(); league(W); const c = (await look(W)).json.status_check; t.deepEqual(c.to_reset, { asked: 2, free_agent: 2, on_a_team: 0, not_said: 0 }); t.deepEqual(c.known_on_a_team, { asked: 8, team_named: 8, called_free_agent: 0, not_said: 0 }); t.match(c.says, /names a team for all 8/);
  // Free agents are still said to be: nobody is missing, so the run goes, and the look says what it couldn't have seen.
  const noTeams = world(); say((id) => (free(id) ? { id, is_fa: "1" } : { id }))(noTeams); const n = await look(noTeams); t.equal(n.status, 200, n.text.slice(0, 200)); t.deepEqual(n.json.status_check.known_on_a_team, { asked: 8, team_named: 0, called_free_agent: 0, not_said: 8 }); t.match(n.json.status_check.says, /only 0 of 8 .*The run stops for any player it says nothing about/);
  // Nothing about anybody: always refused, with the whole list still shown.
  const { r } = await refuses("neither for anybody", say((id) => ({ id })), look, /says nothing either way for 2 of 2\. Nothing was written/); t.deepEqual([r.json.error, r.json.check, r.json.report.would_reset.length, r.json.report.copies.length, r.json.report.would_not_reset.filter((x) => /neither/.test(x.reason)).length], ["roster_status_unreadable", undefined, 0, 2, 2]);
  // A player who is missing from the rosters while the teams are left out: he is said nothing about, so it stops.
  await refuses("missing, and the teams left out", (w) => { say((id) => (free(id) ? { id, is_fa: "1" } : { id }))(w); w.short = ["15000"]; w.st.rosters["0003"].push({ id: "14091" }); }, look, /nothing either way for 1 of 3/);
  await refuses("everybody called a free agent", say((id) => ({ id, is_fa: "1" })), look, /also calls 8 players on its own rosters free agents/);
});
test("the look needs two whole saved copies: missing, old and incomplete ones don't count, and it says so", async () => {
  const short = (c) => { const x = JSON.parse(JSON.stringify(c)); x.rosters.rosters.franchise.pop(); return x; }, ago = (days) => new Date(Date.now() - days * 86400000).toISOString();
  const BAD = { "no copy": () => null, "too old": (c) => ({ ...c, at: ago(40) }), "it doesn't say when it was taken": (c) => ({ ...c, at: "" }), "a team is missing or has no players": short, "another league or season": (c) => ({ ...c, season: "2025" }), "couldn't be read": (c) => ({ ...c, text: "{" }) };
  for (const [why, make] of Object.entries(BAD)) {
    const { r } = await refuses(why, (w) => { league(w); w.older = make(w.saved); }, look, /Couldn't read two recent saved copies of the rosters to compare with \(only one\)\. Nothing was written/);
    t.deepEqual([r.json.error, r.json.check, r.json.report.copies.length, r.json.report.copies_not_used[0].why], ["roster_copy_unreadable", undefined, 1, why]); t.equal(r.json.report.would_reset.length, 2, "the list is still shown");
    const W = world(); league(W); W.copy = (h) => (h === 1 ? make(W.saved) : h < 3 ? W.saved : null); const ok = await look(W); t.deepEqual([ok.status, ok.json.copies.map((c) => c.minutes_old)], [200, [0, 120]], `${why}: the one before it is used`);
  }
  // The same copy twice is one copy.
  await refuses("one copy under two names", (w) => { league(w); const at = new Date(Date.now() - 1000).toISOString(); w.saved.at = at; }, look, /only one/);
});
test("the look compares with both copies: a player the last one had already lost still has to be explained", async () => {
  const { r } = await refuses("only the earlier copy has him", (w) => { league(w); w.older = JSON.parse(JSON.stringify(w.saved)); w.older.rosters.rosters.franchise.find((f) => f.id === "0003").player.push({ id: "14090" }); }, look, /1 player in our last saved copies/);
  t.deepEqual(r.json.report.unexplained_departures.map((x) => [x.player_id, x.was_on]), [["14090", "0003"]]); t.equal(r.json.check, undefined);
});


const back = quiet();
await run("contract_send_once");
back(); process.exit(0);
