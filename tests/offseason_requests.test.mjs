// OFFSEASON REQUESTS: the server RECEIVES an owner's tag, extension, restructure or rookie-option request and accepts none.
// The REAL worker on real SQLite; MFL is a stand-in and every outbound call is recorded. Nothing leaves the machine.
//   node tests/offseason_requests.test.mjs
// Owners: tok-O = 0003, tok-B = 0001 · commissioner: tok-A = 0008 (their own team), tok-commish = 0000 (no team).
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, quiet, ADMIN_KEY } from "./fixtures/worker_harness.mjs";
const { readSettings, BURST_LIMIT, DAY_LIMIT, ALERT_OPEN, EXPORT_FORMAT } = await import("../worker/src/offseason_requests.js");
const { WRITE_ROUTES, checkWrite } = await import("../worker/src/write_door.js");
const { isRosterWrite } = await import("../worker/src/roster_cache.js");

quiet();
const OPEN = "2027-01-09T01:00:00Z", OPEN_MS = Date.parse(OPEN);          // Friday January 8, 2027, 8:00 PM ET
const CLOSE = "2027-05-01T00:00:00Z", CLOSE_MS = Date.parse(CLOSE);         // made up for these tests: no closing time is decided
const TYPES = ["TAG", "EXTENSION", "RESTRUCTURE", "ROOKIE_OPTION"];
const ALL_ON = Object.fromEntries([["OFFSEASON_REQUEST_SEASON", "2027"], ...TYPES.flatMap((x) => [[`OFFSEASON_REQUEST_${x}_ENABLED`, "1"], [`OFFSEASON_REQUEST_${x}_OPENS_AT`, OPEN], [`OFFSEASON_REQUEST_${x}_CLOSES_AT`, CLOSE]])]);
const realNow = Date.now;
const at = (ms) => { Date.now = () => ms; };
const later = (s) => at(Date.now() + s * 1000);

function world(settings, mflOpts) {
  const env = makeWorkerEnv({ LEAGUE_ID: "74598", YEAR: "2026", ...(settings === undefined ? ALL_ON : settings) });
  const mfl = makeMfl(mflOpts);
  mfl.install();
  const inner = globalThis.fetch, sent = [], down = { rosters: false, all: false };
  globalThis.fetch = async (u, i = {}) => {
    const url = new URL(String(u && u.url ? u.url : u));
    sent.push({ host: url.hostname, path: url.pathname, type: url.searchParams.get("TYPE"), method: String(i.method || "GET").toUpperCase(), cookie: new Headers(i.headers || {}).get("cookie") || "" });
    if (down.all || (down.rosters && url.searchParams.get("TYPE") === "rosters")) throw new Error("MFL is down");
    return inner(u, i);
  };
  at(OPEN_MS + 60e3);
  return { env, mfl, sent, down, raw: env.UPS_MFL_DB.raw };
}
let n = 0;
const newId = () => `sub-${String(++n).padStart(8, "0")}`;
const TAG = (over) => ({ submission_id: newId(), kind: "tag", player_id: "15000", player_name: "Sample Player", terms: {}, ...over });
const submit = (w, tok, body, q = "") => callWorker(w.env, "POST", `/api/offseason-requests/submit?L=74598${tok ? `&MFL_USER_ID=${tok}` : ""}${q}`, { body });
const withdraw = (w, tok, receipt) => callWorker(w.env, "POST", `/api/offseason-requests/withdraw?L=74598&MFL_USER_ID=${tok}`, { body: { receipt } });
const mine = async (w, tok) => (await callWorker(w.env, "GET", `/api/offseason-requests?L=74598${tok ? `&MFL_USER_ID=${tok}` : ""}`)).json;
const all = (w, q) => callWorker(w.env, "GET", `/api/offseason-requests/all?L=74598${q}`);
const rows = (w, like = "offseason_%") => { try { return w.raw.prepare("SELECT key, value, updated_at FROM ups_settings WHERE key LIKE ? ORDER BY key").all(like); } catch (_) { return []; } };
const requests = (w) => rows(w, "offseason_request:%").map((r) => JSON.parse(r.value));
/** What every refusal must be: not ok, not saved, not accepted, no receipt, no row. */
const refused = (w, r, code, why) => {
  t.equal(r.json.code, code, `${why || code}: ${r.text}`);
  t.ok(r.status >= 400 && r.json.ok === false && r.json.saved === false && r.json.accepted === false, r.text);
  t.ok(!r.json.receipt && !r.json.submitted_at_utc && !/\bis saved\b|Submitted\./.test(r.json.message), r.text);
  t.equal(rows(w).length, 0, "nothing stored");
};

// ── 1. The season is the server's ──
test("CONFIG MISSING OR WRONG: closed, no MFL call, no database read", async () => {
  for (const [why, s] of [["nothing set", {}], ["no season", { ...ALL_ON, OFFSEASON_REQUEST_SEASON: "" }], ["season not a year", { ...ALL_ON, OFFSEASON_REQUEST_SEASON: "2027x" }], ["season as a word", { ...ALL_ON, OFFSEASON_REQUEST_SEASON: "next" }]]) {
    const w = world(s);
    refused(w, await submit(w, "tok-O", TAG()), "closed", why);
    t.deepEqual(await mine(w, "tok-O"), { ok: true, visible: false });
    t.deepEqual((await all(w, "&MFL_USER_ID=tok-A")).json, { ok: true, configured: false, requests: [] });
    t.equal(w.sent.length, 0, "no outbound call"); t.equal(w.env.UPS_MFL_DB.log.length, 0, "no query");
  }
});
test("A SEASON THAT DOESN'T FIT the league's active one is closed: a setting left over from another year can't stay open", async () => {
  for (const [season, open] of [["2025", false], ["2026", true], ["2027", true], ["2028", false]]) {
    const w = world({ ...ALL_ON, OFFSEASON_REQUEST_SEASON: season });
    const r = await submit(w, "tok-O", TAG());
    if (!open) { refused(w, r, "closed", season); t.equal((await mine(w, "tok-O")).visible, false); }
    else { t.equal(r.status, 201, r.text); t.equal(requests(w)[0].target_season, season); }
  }
});
test("NEVER the calendar year: the same instant saves whatever season the server is set to", async () => {
  const w = world(); at(Date.parse("2026-12-30T12:00:00Z"));
  w.env.OFFSEASON_REQUEST_TAG_OPENS_AT = "2026-12-30T00:00:00Z";
  t.equal((await submit(w, "tok-O", TAG())).json.target_season, "2027");
  const src = fs.readFileSync(new URL("../worker/src/offseason_requests.js", import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
  t.doesNotMatch(src, /getUTCFullYear|getFullYear|["'`]20\d\d["'`]/, "no calendar year and no season written into the code");
});

// ── 2. Off by default, one switch and one opening instant each ──
test("SHIPPED SETTINGS: every type off, no season, not moved", () => {
  const toml = fs.readFileSync(new URL("../worker/wrangler.toml", import.meta.url), "utf8");
  const vars = Object.fromEntries([...toml.matchAll(/^(OFFSEASON_REQUEST\w*) = "([^"]*)"$/gm)].map((m) => [m[1], m[2]]));
  t.equal(Object.keys(vars).length, 14);
  for (const x of TYPES) { t.equal(vars[`OFFSEASON_REQUEST_${x}_ENABLED`], "0"); t.equal(vars[`OFFSEASON_REQUEST_${x}_OPENS_AT`], ""); t.equal(vars[`OFFSEASON_REQUEST_${x}_CLOSES_AT`], "", "no closing time is chosen here"); }
  const c = readSettings(vars);
  t.equal(c.season, ""); t.equal(c.movedTo, ""); t.ok(Object.values(c.types).every((x) => !x.on));
});
test("A SWITCH is on only as exactly 1 with a real UTC opening AND closing, the closing after the opening", () => {
  const on = (o) => readSettings({ ...ALL_ON, ...o }).types.tag.on;
  t.ok(on({}));
  for (const v of ["0", "", "true", "yes", "01", undefined]) t.ok(!on({ OFFSEASON_REQUEST_TAG_ENABLED: v }), String(v));
  for (const v of ["", undefined, "soon", "2027-01-08", "2027-01-08T20:00:00", "2027-01-08T20:00:00-05:00", "2027-02-30T01:00:00Z", "2027-13-01T00:00:00Z"]) for (const end of ["OPENS_AT", "CLOSES_AT"]) t.ok(!on({ [`OFFSEASON_REQUEST_TAG_${end}`]: v }), `${end} ${v}`);
  for (const [v, ok] of [[OPEN, false], ["2027-01-09T00:59:59Z", false], ["2026-05-01T00:00:00Z", false], ["2027-01-09T01:00:01Z", true]]) t.equal(on({ OFFSEASON_REQUEST_TAG_CLOSES_AT: v }), ok, `closing ${v}`);
});
test("EACH TYPE HAS ITS OWN SWITCH AND OPENING: the others stay closed, with no receipt", async () => {
  const kinds = { TAG: ["tag", "untag"], EXTENSION: ["extension"], RESTRUCTURE: ["restructure"], ROOKIE_OPTION: ["rookie_option"] };
  const terms = { extension: { years: "1" }, restructure: { year_salaries: "$20K, $40K" } };
  for (const on of TYPES) {
    const w = world({ OFFSEASON_REQUEST_SEASON: "2027", [`OFFSEASON_REQUEST_${on}_ENABLED`]: "1", [`OFFSEASON_REQUEST_${on}_OPENS_AT`]: OPEN, [`OFFSEASON_REQUEST_${on}_CLOSES_AT`]: CLOSE });
    for (const x of TYPES.filter((y) => y !== on)) for (const k of kinds[x]) refused(w, await submit(w, "tok-O", TAG({ kind: k, terms: terms[k] || {} })), "type_off", `${k} with only ${on} on`);
    for (const k of kinds[on]) t.equal((await submit(w, "tok-O", TAG({ kind: k, terms: terms[k] || {} }))).status, 201, k);
  }
  const w = world({ ...ALL_ON, OFFSEASON_REQUEST_RESTRUCTURE_OPENS_AT: "2027-03-01T05:00:00Z" });
  t.equal((await submit(w, "tok-O", TAG({ kind: "restructure", terms: { year_salaries: "1, 2" } }))).json.code, "not_open_yet");
  t.equal((await submit(w, "tok-O", TAG())).status, 201);
});
test("ALL OFF: signed in or not, the page has nothing to show, and MFL isn't asked", async () => {
  const w = world({ OFFSEASON_REQUEST_SEASON: "2027" });
  t.deepEqual(await mine(w, "tok-O"), { ok: true, visible: false }); t.deepEqual(await mine(w, ""), { ok: true, visible: false });
  t.equal(w.sent.length, 0, "no MFL call while nothing is on and nobody has asked for anything");
});
test("ALL OFF AGAIN after requests came in: an owner still sees theirs, also when the first look fails", async () => {
  const w = world(); await submit(w, "tok-O", TAG());
  for (const x of TYPES) w.env[`OFFSEASON_REQUEST_${x}_ENABLED`] = "0";
  t.equal((await mine(w, "tok-O")).requests.length, 1); t.deepEqual(await mine(w, "tok-B"), { ok: true, visible: false });
  w.env.UPS_MFL_DB.opts.beforeRun = (sql) => { if (/LIMIT 1$/.test(sql)) throw new Error("D1_ERROR"); };
  t.equal((await mine(w, "tok-O")).requests.length, 1);
});
test("THE OPENING: one second before is refused with the time, at the second and one after are saved", async () => {
  for (const [ms, ok] of [[-1000, false], [-1, false], [0, true], [1000, true]]) {
    const w = world(); at(OPEN_MS + ms);
    const r = await submit(w, "tok-O", TAG());
    if (ok) { t.equal(r.status, 201, `${ms} ${r.text}`); t.equal(r.json.submitted_at_utc, new Date(OPEN_MS + ms).toISOString()); }
    else { refused(w, r, "not_open_yet", String(ms)); t.match(r.json.message, /open Jan 8, 2027, 8:00 PM ET/); t.doesNotMatch(r.json.message, /counts as when you asked/, "a message before the opening is not promised a time"); }
  }
});
test("THE TIME IS WHEN IT ARRIVED: slow MFL answers don't move it, and don't carry an early request past the opening", async () => {
  for (const [arrive, status] of [[OPEN_MS + 5000, 201], [OPEN_MS - 1000, 403]]) {
    const w = world(), inner = globalThis.fetch;
    globalThis.fetch = async (...a) => { later(4); return inner(...a); };
    at(arrive);
    const r = await submit(w, "tok-O", TAG());
    t.equal(r.status, status, r.text);
    if (status === 201) t.equal(r.json.submitted_at_utc, new Date(arrive).toISOString());
  }
});

// ── Who is asking ──
test("SIGNED OUT, a made-up sign-in, another league's owner, the commissioner key alone: never a receipt", async () => {
  for (const [tok, q, code] of [["", "", "unauthenticated"], ["nope", "", "session_expired"], ["tok-x", "", "forbidden"], ["", `&APIKEY=${ADMIN_KEY}`, "unauthenticated"], ["tok-commish", "", "no_team"]]) {
    const w = world(), r = await submit(w, tok, TAG(), q);
    refused(w, r, code, tok || q); t.match(r.json.message, /NOT saved/);
  }
});
test("THE TEAM IS THE SIGN-IN'S: a page naming another team or season is ignored, kept for the commissioner, and changes neither", async () => {
  for (const [body, q, named] of [
    [{ franchise_id: "0001", season: "2027" }, "", { seasons: [], teams: ["0001"] }],
    [{ franchise_id: "0003", season: "2031" }, "", { seasons: ["2031"], teams: [] }],
    [{ franchiseId: "0001", year: "2026" }, "&YEAR=2026&franchise_id=0001", { seasons: ["2026"], teams: ["0001"] }],
  ]) {
    const w = world(), r = await submit(w, "tok-O", TAG(body), q);
    t.equal(r.status, 201, r.text);
    const [row] = requests(w);
    t.equal(row.franchise_id, "0003"); t.equal(row.target_season, "2027"); t.deepEqual(row.page_named, named);
    t.equal((await mine(w, "tok-B")).requests.length, 0, "the named team sees nothing");
  }
  const w = world(); await submit(w, "tok-O", TAG({ franchise_id: "0003", season: "2027" })); t.equal(requests(w)[0].page_named, undefined);
});
test("ANOTHER LEAGUE named anywhere: refused at the door, worded as not saved", async () => {
  const w = world();
  const r = await callWorker(w.env, "POST", "/api/offseason-requests/submit?L=99999&MFL_USER_ID=tok-O", { body: TAG() });
  refused(w, r, "league_not_served"); t.match(r.json.message, /NOT saved/);
});
test("THE DOOR FOR EVERYONE ELSE is unchanged: naming next season is still refused on every other write route", async () => {
  const w = world();
  for (const [path, rule] of Object.entries(WRITE_ROUTES)) {
    if (!["handler", "owner", "commish"].includes(rule.authority)) continue;
    const request = new Request(`https://w.test${path}?L=74598&YEAR=2027&MFL_USER_ID=tok-A`, { method: "POST", body: JSON.stringify({ season: "2027", franchise_id: "0008" }) });
    const d = await checkWrite({ request, url: new URL(request.url), env: w.env, activeSeason: async () => ({ ok: true, season: "2026" }), fetchImpl: (u, i) => fetch(u, i) });
    t.ok(!d.allow && d.body.code === "season_not_active", path);
  }
  t.deepEqual(Object.keys(WRITE_ROUTES).filter((p) => WRITE_ROUTES[p].authority === "intake"), ["/api/offseason-requests/submit", "/api/offseason-requests/withdraw"]);
  t.ok(!isRosterWrite("POST", "/api/offseason-requests/submit"), "a saved request changes no roster, so the roster copies stay");
});

// ── 3. Kept through an outage, or plainly not saved ──
test("ROSTERS DOWN: saved and marked, never lost; the owner is told", async () => {
  const w = world(); w.down.rosters = true;
  const r = await submit(w, "tok-O", TAG());
  t.equal(r.status, 201); t.equal(r.json.roster_check, "couldnt_check"); t.match(r.json.message, /still saved/);
  t.equal(r.json.price_check, "not_checked", "no price is ever claimed");
  t.equal((await all(w, "&MFL_USER_ID=tok-A")).json.requests[0].roster_check, "couldnt_check");
});
test("ROSTER ANSWERS: on the team, not on the team, malformed", async () => {
  for (const [set, pid, want] of [[null, "15000", "on_roster"], [null, "14056", "not_on_roster"], [{ rosters: {} }, "15000", "couldnt_check"], [{ error: { $t: "x" } }, "15000", "couldnt_check"], [{ rosters: { franchise: [{ id: "0003" }] } }, "15000", "couldnt_check"]]) {
    const w = world(); if (set) w.mfl.st.exportBody = { rosters: set };
    const r = await submit(w, "tok-O", TAG({ player_id: pid }));
    t.equal(r.status, 201); t.equal(r.json.roster_check, want);
  }
  const w = world(), r = await submit(w, "tok-O", TAG({ player_id: "", player_name: "Typed Name" }));
  t.equal(r.status, 201, "a typed name is enough when there is no list to choose from"); t.equal(r.json.roster_check, "couldnt_check");
});
test("MFL DOWN, so nobody can be identified: not a receipt, said plainly, with how to keep the time", async () => {
  for (const how of ["throws", "503", "season"]) {
    const w = world(undefined, how === "503" ? { myleaguesDown: true } : {});
    if (how !== "503") w.down.all = true;
    if (how === "season") delete w.env.YEAR;
    const r = await submit(w, "tok-O", TAG());
    refused(w, r, "identity_unavailable", how); t.equal(r.status, 503);
    t.match(r.json.message, /NOT saved/); t.match(r.json.message, /commissioner by Discord or text/); t.match(r.json.message, /counts as when you asked/);
  }
  const w = world(); w.down.all = true; at(OPEN_MS - 1000);
  refused(w, await submit(w, "tok-O", TAG()), "not_open_yet", "before the opening an outage doesn't earn a time either");
});
test("DATABASE DOWN: never says saved, whichever step fails", async () => {
  for (const fail of [/^SELECT/i, /^INSERT/i, /./]) {
    const w = world(); await submit(w, "tok-B", TAG());                // the table exists
    w.env.UPS_MFL_DB.opts.beforeRun = (sql) => { if (fail.test(sql.trim())) throw new Error("D1_ERROR: down"); };
    const r = await submit(w, "tok-O", TAG());
    // a save that was sent and failed may still land, so only a tap that sent nothing is called not saved
    const sent = String(fail) === "/^INSERT/i";
    t.equal(r.status, 503, r.text); t.equal(r.json.ok, false); t.equal(r.json.code, sent ? "not_confirmed" : "not_saved"); t.equal(r.json.saved, sent ? null : false); t.ok(!r.json.receipt); t.match(r.json.message, sent ? /couldn't confirm.*Discord or text/ : /NOT saved.*Discord or text/);
    const list = await mine(w, "tok-O"), every = await all(w, "&MFL_USER_ID=tok-A");
    if (String(fail) !== "/^INSERT/i") { t.equal(list.requests, null); t.match(list.requests_error, /doesn't mean there are none/); t.equal(every.status, 503); t.equal(every.json.requests, undefined); }
    w.env.UPS_MFL_DB.opts.beforeRun = null;
    t.equal(requests(w).filter((x) => x.franchise_id === "0003").length, 0);
  }
  const none = world(); none.env.UPS_MFL_DB = undefined;
  t.equal((await submit(none, "tok-O", TAG())).json.code, "not_saved");
});
test("THE ANSWER WAS LOST after the save landed: the insert reports a failure, the read-back finds it, one row", async () => {
  const w = world(); await submit(w, "tok-B", TAG());
  const db = w.env.UPS_MFL_DB, real = db.prepare.bind(db);
  db.prepare = (sql) => (!/^INSERT/.test(sql) ? real(sql) : { bind: (...a) => ({ run: async () => { await real(sql).bind(...a).run(); throw new Error("D1_ERROR: timeout"); } }) });
  const r = await submit(w, "tok-O", TAG());
  t.equal(r.status, 201, r.text); t.equal(requests(w).filter((x) => x.franchise_id === "0003").length, 1);
});
/** The next save of this kind lands or not, its answer is lost, and it can't be read back until `mend`. */
function loseAnswers(w, record, { lands }) {
  const db = w.env.UPS_MFL_DB, real = db.prepare.bind(db); let sent = false;
  db.prepare = (sql) => ({ bind: (...a) => {
    const q = real(sql).bind(...a), mineToo = String(a[0]).startsWith(`offseason_${record}:`);
    if (/^INSERT/.test(sql) && mineToo) return { run: async () => { sent = true; if (lands) await q.run(); throw new Error("D1_ERROR: timeout"); } };
    if (sent && mineToo) return { first: async () => { throw new Error("D1_ERROR: down"); }, all: async () => { throw new Error("D1_ERROR: down"); } };
    return q;
  } });
  return () => { db.prepare = real; };
}
test("SENT AND NOT READ BACK: never told saved or not saved, whether or not it landed; the next tap settles it as one request", async () => {
  for (const lands of [true, false]) {
    const w = world(); await submit(w, "tok-B", TAG());
    const mend = loseAnswers(w, "request", { lands }), body = TAG(), r = await submit(w, "tok-O", body);
    t.equal(r.status, 503); t.equal(r.json.code, "not_confirmed"); t.equal(r.json.status, "unconfirmed"); t.equal(r.json.saved, null, "neither true nor false"); t.equal(r.json.ok, false); t.equal(r.json.accepted, false);
    t.ok(!r.json.receipt); t.doesNotMatch(r.json.message, /NOT saved|\bis saved\b|Submitted/); t.match(r.json.message, /couldn't confirm.*Tap Submit again.*won't count twice.*Discord or text/);
    t.equal(requests(w).filter((x) => x.franchise_id === "0003").length, lands ? 1 : 0);
    mend(); later(5);
    const again = await submit(w, "tok-O", body);
    t.equal(again.status, lands ? 200 : 201, again.text); t.equal(again.json.already_received, lands); t.equal(requests(w).filter((x) => x.franchise_id === "0003").length, 1);
  }
});
test("A SAVE THAT LANDS AFTER THE READ-BACK: never called not saved, and the next tap finds it", async () => {
  for (const what of ["request", "withdrawal"]) {
    const w = world(), body = TAG(); let q = null; await submit(w, "tok-B", TAG()); if (what === "withdrawal") q = await submit(w, "tok-O", body);
    const db = w.env.UPS_MFL_DB, real = db.prepare.bind(db); let land = null;
    db.prepare = (sql) => ({ bind: (...a) => (/^INSERT/.test(sql) && String(a[0]).startsWith(`offseason_${what}:`) ? { run: async () => { land = () => real(sql).bind(...a).run(); throw new Error("D1_ERROR: timeout"); } } : real(sql).bind(...a)) });
    const go = () => (q ? withdraw(w, "tok-O", q.json.receipt) : submit(w, "tok-O", body)), r = await go();
    t.equal(r.json.code, "not_confirmed", r.text); t.doesNotMatch(r.json.message, /NOT/);
    db.prepare = real; await land(); later(9);
    const again = await go(); t.equal(again.json.status, q ? "withdrawn" : "submitted", again.text); if (!q) t.equal(again.json.already_received, true);
    t.equal(rows(w, `offseason_${what}:74598:2027:0003:%`).length, 1);
  }
});
test("NO TABLE AND NONE CAN BE MADE: nothing was sent, so it says not saved", async () => {
  const w = world(); w.env.UPS_MFL_DB.opts.beforeRun = (sql) => { if (/^CREATE/.test(sql)) throw new Error("D1_ERROR"); };
  refused(w, await submit(w, "tok-O", TAG()), "not_saved");
});
test("A FIRST-EVER SAVE whose answer is lost is unconfirmed too, not \"not saved\"", async () => {
  const w = world(), db = w.env.UPS_MFL_DB, real = db.prepare.bind(db); let made = false;
  db.prepare = (sql) => { if (/^CREATE/.test(sql)) made = true; return !made || /^CREATE/.test(sql) ? real(sql) : { bind: (...a) => ({ run: async () => { await real(sql).bind(...a).run(); throw new Error("D1_ERROR: timeout"); }, first: async () => { throw new Error("D1_ERROR: down"); } }) }; };
  const r = await submit(w, "tok-O", TAG());
  t.equal(r.json.code, "not_confirmed", r.text); t.equal(requests(w).length, 1);
});
test("A RETRY WE COULDN'T LOOK UP: only this tap is called not saved, because the first one may be", async () => {
  for (const how of ["database", "mfl", "signed out"]) {
    const w = world(), body = TAG(); t.equal((await submit(w, "tok-O", body)).status, 201);
    if (how === "database") w.env.UPS_MFL_DB.opts.beforeRun = () => { throw new Error("D1_ERROR: down"); };
    if (how === "mfl") w.down.all = true;
    const r = await submit(w, how === "signed out" ? "" : "tok-O", body);
    w.env.UPS_MFL_DB.opts.beforeRun = null;
    t.equal(r.json.ok, false); t.equal(r.json.earlier_unknown, true, how); t.match(r.json.message, /This tap was NOT saved\. If you had already sent it, it will be in your list/); t.doesNotMatch(r.json.message, /This request was NOT saved/);
    t.equal(requests(w).length, 1);
  }
});
test("A WITHDRAWAL SENT AND NOT READ BACK: never told it wasn't withdrawn; the next tap shows the first time", async () => {
  for (const lands of [true, false]) {
    const w = world(), q = await submit(w, "tok-O", TAG()), mend = loseAnswers(w, "withdrawal", { lands }), r = await withdraw(w, "tok-O", q.json.receipt);
    t.equal(r.status, 503); t.equal(r.json.code, "not_confirmed"); t.equal(r.json.saved, null); t.doesNotMatch(r.json.message, /NOT withdrawn/); t.match(r.json.message, /couldn't confirm this was withdrawn/);
    mend(); later(60);
    const again = await withdraw(w, "tok-O", q.json.receipt); t.equal(again.json.status, "withdrawn"); t.equal(rows(w, "offseason_withdrawal:%").length, 1);
    if (lands) t.equal(again.json.withdrawn_at_utc, q.json.submitted_at_utc, "the first tap's time");
  }
});
test("A CHECK THAT COULDN'T BE SAVED leaves the request saved and reads as couldn't check", async () => {
  const w = world(); await submit(w, "tok-B", TAG());
  w.env.UPS_MFL_DB.opts.beforeRun = (sql, args) => { if (/^INSERT/.test(sql) && /^offseason_check/.test(args[0])) throw new Error("D1_ERROR"); };
  const r = await submit(w, "tok-O", TAG());
  t.equal(r.status, 201); t.equal(r.json.roster_check, "couldnt_check");
});

// ── Closing: judged when the request arrives, and nothing afterwards promises a time ──
const KEEPS_TIME = /Discord|counts as when you asked|commissioner by/i;
test("THE CLOSING: one second before and AT the closing instant are in time; one millisecond and one second after are late", async () => {
  for (const [ms, ok] of [[-1000, true], [0, true], [1, false], [1000, false], [90 * 86400e3, false]]) {
    const w = world(); at(CLOSE_MS + ms);
    const r = await submit(w, "tok-O", TAG());
    if (ok) { t.equal(r.status, 201, `${ms} ${r.text}`); t.equal(r.json.submitted_at_utc, new Date(CLOSE_MS + ms).toISOString()); }
    else { refused(w, r, "past_closing", String(ms)); t.equal(r.status, 403); t.match(r.json.message, /^Tag or untag requests closed Apr 30, 2027, 8:00 PM ET\. .*nothing was saved/); t.doesNotMatch(r.text, KEEPS_TIME); t.equal(r.json.closes_at_utc, "2027-05-01T00:00:00.000Z"); }
  }
});
test("ARRIVED IN TIME, saved after the closing: slow MFL answers don't make it late, and don't let a late one in", async () => {
  for (const [arrive, status] of [[CLOSE_MS - 1000, 201], [CLOSE_MS + 1, 403]]) {
    const w = world(), inner = globalThis.fetch;
    globalThis.fetch = async (...a) => { later(4); return inner(...a); };
    at(arrive); const r = await submit(w, "tok-O", TAG());
    t.equal(r.status, status, r.text); if (status === 201) t.equal(r.json.submitted_at_utc, new Date(arrive).toISOString());
  }
});
test("EACH TYPE CLOSES ON ITS OWN, and a closing with seconds is shown with them", async () => {
  const w = world({ ...ALL_ON, OFFSEASON_REQUEST_TAG_CLOSES_AT: "2027-02-01T04:59:59Z" }); at(Date.parse("2027-02-01T05:00:00Z"));
  const r = await submit(w, "tok-O", TAG()); refused(w, r, "past_closing"); t.match(r.json.message, /closed Jan 31, 2027, 11:59:59 PM ET/);
  t.equal((await submit(w, "tok-O", TAG({ kind: "extension", terms: { years: "1" } }))).status, 201);
});
test("AFTER CLOSING: requests stay visible, a withdrawal works, and a retry of a saved one gets its first receipt", async () => {
  const w = world(), body = TAG(), r = await submit(w, "tok-O", body); at(CLOSE_MS + 60e3);
  let d = await mine(w, "tok-O"); t.equal(d.visible, true); t.deepEqual(d.requests.map((x) => x.receipt), [r.json.receipt]); t.ok(d.types.every((x) => x.state === "past_closing"));
  const again = await submit(w, "tok-O", body); t.equal(again.status, 200); t.equal(again.json.receipt, r.json.receipt); t.equal(again.json.submitted_at_utc, r.json.submitted_at_utc);
  t.equal((await submit(w, "tok-O", TAG())).json.code, "past_closing"); t.equal(requests(w).length, 1);
  const gone = await withdraw(w, "tok-O", r.json.receipt); t.equal(gone.status, 200); t.equal(gone.json.withdrawn_at_utc, new Date(CLOSE_MS + 60e3).toISOString());
  const no = await submit(w, "tok-O", TAG()); t.equal(no.json.code, "past_closing", "withdrawing after the closing doesn't make room for a new one");
  d = await mine(w, "tok-O"); t.equal(d.requests[0].status, "withdrawn"); t.equal((await mine(world(), "tok-O")).visible, true);
});
test("LATE, AND WE COULDN'T LOOK for an earlier tap: refused without claiming the earlier one wasn't saved", async () => {
  for (const how of ["mfl", "db"]) {
    const w = world(), body = TAG(); await submit(w, "tok-O", body); at(CLOSE_MS + 1000);
    if (how === "mfl") w.down.all = true; else w.env.UPS_MFL_DB.opts.beforeRun = () => { throw new Error("D1_ERROR"); };
    const r = await submit(w, "tok-O", body);
    t.equal(r.json.code, "past_closing", how); t.equal(r.json.earlier_unknown, true); t.match(r.json.message, /couldn't check whether you had already sent it/); t.ok(!r.json.receipt); t.doesNotMatch(r.text, KEEPS_TIME);
  }
});
test("MESSAGE THE COMMISSIONER is said only while that type is open: never before its opening, after its closing, when off or moved", async () => {
  const say = async (w, breakIt) => { if (breakIt === "mfl") w.down.all = true; else w.env.UPS_MFL_DB.opts.beforeRun = () => { throw new Error("D1_ERROR"); }; return [(await submit(w, "tok-O", TAG())).text, JSON.stringify(await mine(w, "tok-O"))]; };
  for (const [ms, open] of [[OPEN_MS - 1, false], [OPEN_MS, true], [CLOSE_MS, true], [CLOSE_MS + 1, false]]) for (const how of ["mfl", "db"]) {
    const w = world(); at(ms); const [sent, list] = await say(w, how);
    t.equal(KEEPS_TIME.test(sent), open, `submit ${how} ${ms - CLOSE_MS}: ${sent}`);
    t.equal(KEEPS_TIME.test(list), open && how === "mfl", `page ${how} ${ms - CLOSE_MS}: ${list}`);
  }
  for (const o of [{ OFFSEASON_REQUESTS_MOVED_TO: "x" }, Object.fromEntries(TYPES.map((x) => [`OFFSEASON_REQUEST_${x}_ENABLED`, "0"]))]) for (const text of await say(world({ ...ALL_ON, ...o }), "mfl")) t.doesNotMatch(text, KEEPS_TIME);
  for (const [tok, name] of [["", "signed out"], ["nope", "expired"]]) { const w = world(); at(CLOSE_MS + 1); t.doesNotMatch((await submit(w, tok, TAG())).text, KEEPS_TIME, name); }
});
test("MFL DOWN WITH ONE TYPE OPEN AND ONE CLOSED: the advice names the open one only, with its closing, and says when it lapses", async () => {
  const w = world({ ...ALL_ON, OFFSEASON_REQUEST_TAG_CLOSES_AT: "2027-02-01T01:00:00Z", OFFSEASON_REQUEST_RESTRUCTURE_ENABLED: "0", OFFSEASON_REQUEST_ROOKIE_OPTION_OPENS_AT: "2027-04-01T00:00:00Z" }); at(Date.parse("2027-02-02T00:00:00Z")); w.down.all = true;
  const d = await mine(w, "tok-O");
  const every = world(); every.down.all = true; t.match((await mine(every, "tok-O")).while_open, /\(Tag or untag, Extension, Restructure, Rookie option, until Apr 30, 2027, 8:00 PM ET\)/, "one closing time is said once");
  at(Date.parse("2027-02-02T00:00:00Z"));
  t.match(d.while_open, /For what is open now \(Extension, until Apr 30, 2027, 8:00 PM ET\)/); t.doesNotMatch(d.while_open, /Tag|Rookie|Restructure/); t.equal(d.while_open_until_utc, "2027-05-01T00:00:00.000Z");
});
test("THE COMMISSIONER'S LIST carries each type's times and state, and points out a switch left on without good times", async () => {
  const w = world({ ...ALL_ON, OFFSEASON_REQUEST_EXTENSION_CLOSES_AT: "" });
  const types = (await all(w, "&MFL_USER_ID=tok-A")).json.settings.types, by = Object.fromEntries(types.map((x) => [x.type, x]));
  t.equal(by.tag.state, "open"); t.equal(by.tag.closes_at_et, "Apr 30, 2027, 8:00 PM ET"); t.equal(by.tag.misdated, false);
  t.equal(by.extension.on, false); t.equal(by.extension.state, "off"); t.equal(by.extension.misdated, true);
  refused(w, await submit(w, "tok-O", TAG({ kind: "extension", terms: { years: "1" } })), "type_off");
});

// ── 4, 5. Receipt, time, and "submitted" ──
test("SUBMITTED, NOT ACCEPTED: in the answer, the row and the lists; the receipt and both clocks are there", async () => {
  const w = world(), r = await submit(w, "tok-O", TAG());
  t.match(r.json.receipt, /^UPS27-[0-9A-Z]{5}-[0-9A-Z]{5}$/);
  t.equal(r.json.status, "submitted"); t.equal(r.json.accepted, false); t.match(r.json.message, /^Submitted\. Not accepted\./); t.match(r.json.message, /No contract has changed/);
  t.equal(r.json.submitted_at_utc, "2027-01-09T01:01:00.000Z"); t.equal(r.json.submitted_at_et, "Jan 8, 2027, 8:01:00 PM ET");
  t.equal(requests(w)[0].status, "submitted");
  for (const x of [(await mine(w, "tok-O")).requests[0], (await all(w, "&MFL_USER_ID=tok-A")).json.requests[0]]) { t.equal(x.accepted, false); t.equal(x.status, "submitted"); t.equal(x.receipt, r.json.receipt); }
});
test("NOTHING CHANGES A SAVED RECORD: no update, delete or replace in the module, no accept route, and every action leaves the row byte for byte", async () => {
  const src = fs.readFileSync(new URL("../worker/src/offseason_requests.js", import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
  t.doesNotMatch(src, /\bUPDATE\b|\bDELETE\b|\bREPLACE INTO\b|DO UPDATE|DROP TABLE/); t.doesNotMatch(src, /TYPE=salaries|\/import\?|discord\.com|DISCORD_|MFL_COOKIE|accepted: true/);
  const w = world(), body = TAG(), r = await submit(w, "tok-O", body), before = rows(w);
  for (const b of [body, { ...body, terms: { note: "changed" } }, { ...body, player_id: "14056" }]) await submit(w, "tok-O", b);
  later(60); await withdraw(w, "tok-O", r.json.receipt); await withdraw(w, "tok-O", r.json.receipt); await submit(w, "tok-O", body);
  const after = rows(w); for (const row of before) t.deepEqual(after.find((x) => x.key === row.key), row);
  for (const p of ["accept", "approve", "decline", "delete"]) t.equal((await callWorker(w.env, "POST", `/api/offseason-requests/${p}?L=74598&MFL_USER_ID=tok-A`, { body: { receipt: r.json.receipt } })).status, 404, p);
});

// ── 7. One submission ID, one request ──
test("DOUBLE TAP AND RETRY: one row, the first receipt and time, also after the type closes", async () => {
  const w = world(), body = TAG();
  const two = await Promise.all([submit(w, "tok-O", body), submit(w, "tok-O", body)]);
  t.equal(requests(w).length, 1); t.equal(two[0].json.receipt, two[1].json.receipt);
  later(300); const again = await submit(w, "tok-O", body);
  t.equal(again.status, 200); t.equal(again.json.already_received, true); t.equal(again.json.submitted_at_utc, two[0].json.submitted_at_utc);
  for (const o of [{ OFFSEASON_REQUEST_TAG_ENABLED: "0" }, { OFFSEASON_REQUESTS_MOVED_TO: "https://ups.example/new" }]) {
    Object.assign(w.env, o); const r = await submit(w, "tok-O", body);
    t.equal(r.json.receipt, two[0].json.receipt, "its receipt already existed"); t.equal(requests(w).length, 1);
  }
});
test("THE SAME ID WITH DIFFERENT TERMS is refused, not answered with the first receipt", async () => {
  const w = world(), body = TAG(); await submit(w, "tok-O", body);
  for (const o of [{ player_id: "14056" }, { kind: "untag" }, { terms: { note: "x" } }]) { const r = await submit(w, "tok-O", { ...body, ...o }); t.equal(r.json.code, "submission_id_used"); t.equal(r.json.saved, false); t.ok(!r.json.receipt); }
  t.equal(requests(w).length, 1);
  t.equal((await submit(w, "tok-B", body)).status, 201, "another team's ID is another team's");
});
test("SUBMIT, WITHDRAW, SUBMIT THE SAME AGAIN: a new request, new receipt, new time, not withdrawn; the first stays in the history", async () => {
  const w = world(), first = await submit(w, "tok-O", TAG());
  later(600); const gone = await withdraw(w, "tok-O", first.json.receipt);
  t.equal(gone.status, 200); t.equal(gone.json.status, "withdrawn"); t.equal(gone.json.submitted_at_utc, first.json.submitted_at_utc);
  later(600); const second = await submit(w, "tok-O", TAG());
  t.equal(second.status, 201); t.notEqual(second.json.receipt, first.json.receipt); t.equal(second.json.status, "submitted"); t.equal(second.json.withdrawn_at_utc, null);
  t.equal(Date.parse(second.json.submitted_at_utc) - Date.parse(first.json.submitted_at_utc), 1200e3);
  const list = (await mine(w, "tok-O")).requests;
  t.deepEqual(list.map((r) => [r.receipt, r.status]), [[second.json.receipt, "submitted"], [first.json.receipt, "withdrawn"]]);
  t.deepEqual(list[1].terms, first.json.terms);
});
test("A LATE RETRY of a withdrawn request doesn't bring it back or pretend it is open", async () => {
  const w = world(), body = TAG(), r = await submit(w, "tok-O", body); await withdraw(w, "tok-O", r.json.receipt);
  const again = await submit(w, "tok-O", body);
  t.equal(again.json.code, "already_withdrawn"); t.equal(again.json.saved, false); t.equal((await mine(w, "tok-O")).requests[0].status, "withdrawn");
});
test("WITHDRAWING: twice keeps the first time; only your own team's; allowed with every type off and the season unset", async () => {
  const w = world(), r = await submit(w, "tok-O", TAG());
  for (const tok of ["tok-B", "tok-A"]) { const x = await withdraw(w, tok, r.json.receipt); t.equal(x.json.code, "not_found"); t.doesNotMatch(x.text, /Sample Player/); }
  t.equal((await withdraw(w, "nope", r.json.receipt)).status, 401); t.equal((await withdraw(w, "tok-O", "UPS27-00000-00000")).status, 404); t.equal((await withdraw(w, "tok-O", "x")).status, 400);
  for (const k of Object.keys(ALL_ON)) w.env[k] = "";
  const one = await withdraw(w, "tok-O", r.json.receipt); later(60); const two = await withdraw(w, "tok-O", r.json.receipt);
  t.equal(one.status, 200, one.text); t.equal(two.json.withdrawn_at_utc, one.json.withdrawn_at_utc); t.equal(rows(w, "offseason_withdrawal:%").length, 1);
  const d = world(), q = await submit(d, "tok-O", TAG()); d.env.UPS_MFL_DB.opts.beforeRun = (sql) => { if (/^INSERT/.test(sql)) throw new Error("D1_ERROR"); };
  const no = await withdraw(d, "tok-O", q.json.receipt); t.equal(no.status, 503); t.equal(no.json.code, "not_confirmed"); t.equal(no.json.saved, null); t.equal(no.json.ok, false); t.equal(rows(d, "offseason_withdrawal:%").length, 0);
  const e = world(), f = await submit(e, "tok-O", TAG()); e.env.UPS_MFL_DB.opts.beforeRun = () => { throw new Error("D1_ERROR"); };
  const none = await withdraw(e, "tok-O", f.json.receipt); t.equal(none.json.code, "not_saved"); t.match(none.json.message, /This tap did NOT withdraw it/);
});

// ── 6. Protection that isn't a league limit ──
test("FAR PAST 60: a team that keeps asking is never refused; the commissioner is told instead", async () => {
  const w = world();
  for (let i = 0; i < 150; i += 1) { later(5); const r = await submit(w, "tok-O", TAG({ terms: { note: String(i) } })); t.equal(r.status, 201, `${i} ${r.text}`); }
  const d = (await all(w, "&MFL_USER_ID=tok-A")).json;
  t.equal(d.count, 150); t.deepEqual(d.alerts, [{ franchise_id: "0003", code: "many_open", open: 150 }]); t.ok(150 > ALERT_OPEN);
  t.equal((await submit(w, "tok-B", TAG())).status, 201, "another team is unaffected");
});
test("A BURST no person can type is slowed, clears by itself, and never touches retries or withdrawals", async () => {
  const w = world(), first = TAG(), got = await submit(w, "tok-O", first);
  for (let i = 1; i < BURST_LIMIT; i += 1) t.equal((await submit(w, "tok-O", TAG())).status, 201, String(i));
  const body = TAG(), r = await submit(w, "tok-O", body);
  t.equal(r.status, 429); t.equal(r.json.code, "too_fast"); t.equal(r.json.saved, false); t.match(r.json.message, /NOT saved/); t.equal(requests(w).length, BURST_LIMIT);
  t.equal((await submit(w, "tok-O", first)).json.receipt, got.json.receipt, "a retry is free");
  t.equal((await withdraw(w, "tok-O", got.json.receipt)).status, 200, "a withdrawal is never refused for room");
  t.equal((await submit(w, "tok-B", TAG())).status, 201, "another team is unaffected");
  t.ok((await all(w, "&MFL_USER_ID=tok-A")).json.alerts.some((a) => a.code === "speed_limit_reached"));
  later(61); t.equal((await submit(w, "tok-O", body)).status, 201, "a minute later the same tap is saved");
});
test("THE DAILY SPEED LIMIT also clears by itself", async () => {
  const w = world();
  for (let i = 0; i < DAY_LIMIT; i += 1) { later(10); if (i % 50 === 0 || i === DAY_LIMIT - 1) t.equal((await submit(w, "tok-O", TAG())).status, 201); else await submit(w, "tok-O", TAG()); }
  later(10); t.equal((await submit(w, "tok-O", TAG())).status, 429);
  later(86400); t.equal((await submit(w, "tok-O", TAG())).status, 201);
});

// ── What is asked ──
test("WHAT IS ASKED is kept whole, without sign-in values; an unfinished form is sent back", async () => {
  const w = world();
  const r = await submit(w, "tok-O", TAG({ kind: "restructure", terms: { year_salaries: "$20K, $40K", note: "Back-load <b>it</b>", api_key: "SECRET", deep: { token: "SECRET", keep: 1 } } }));
  t.deepEqual(r.json.terms, { deep: '{"keep":1}', note: "Back-load <b>it</b>", year_salaries: "$20K, $40K" }); t.doesNotMatch(JSON.stringify(rows(w)), /SECRET|tok-O/);
  const e = world();
  for (const [o, m] of [[{ player_id: "", player_name: "" }, /Choose a player/], [{ kind: "extension" }, /1-year or 2-year/], [{ kind: "extension", terms: { years: "3" } }, /1-year or 2-year/], [{ kind: "restructure" }, /new salary/], [{ submission_id: "" }, /submission ID/], [{ submission_id: "a:b/c%def" }, /submission ID/]]) {
    const x = await submit(e, "tok-O", TAG(o)); refused(e, x, "incomplete"); t.match(x.json.message, m);
  }
  refused(e, await submit(e, "tok-O", TAG({ kind: "cut" })), "bad_request"); refused(e, await submit(e, "tok-O", "not json"), "bad_request");
  refused(e, await submit(e, "tok-O", TAG({ terms: { note: "x".repeat(5000) } })), "too_large");
});

// ── Who sees what ──
test("PRIVACY: an owner sees only their own; the commissioner sees all in arrival order; nobody else sees anything", async () => {
  const w = world(), names = ["First Sample", "Second Sample", "Third Sample"];
  for (const [i, tok] of ["tok-B", "tok-O", "tok-A"].entries()) { later(1); await submit(w, tok, TAG({ player_name: names[i] })); }
  for (const [tok, name] of [["tok-B", names[0]], ["tok-O", names[1]], ["tok-A", names[2]]]) {
    const d = await mine(w, tok); t.deepEqual(d.requests.map((r) => r.player_name), [name]); t.ok(!("franchise_id" in d.requests[0]) && !("repeats_open_receipt" in d.requests[0]));
  }
  for (const q of ["&MFL_USER_ID=tok-A", "&MFL_USER_ID=tok-commish", `&APIKEY=${ADMIN_KEY}`]) {
    const d = (await all(w, q)).json; t.deepEqual(d.requests.map((r) => r.player_name), names); t.deepEqual(d.requests.map((r) => r.commissioner_own_team), [false, false, true]);
  }
  for (const [q, status] of [["", 401], ["&MFL_USER_ID=nope", 401], ["&MFL_USER_ID=tok-O", 403], ["&MFL_USER_ID=tok-x", 403], ["&APIKEY=mfl-api-key", 401], ["&APIKEY=wrong", 401]]) {
    const r = await all(w, q); t.equal(r.status, status, q); t.doesNotMatch(r.text, /Sample|UPS27|count/);
  }
  const out = await mine(w, ""); t.equal(out.ok, false); t.equal(out.requests, undefined); t.doesNotMatch(JSON.stringify(out), /Sample|UPS27/);
});
test("THE SAME REQUEST FROM TWO DEVICES with their own IDs: both kept, and the list says the second repeats the first", async () => {
  const w = world(), a = await submit(w, "tok-O", TAG()); later(1); const b = await submit(w, "tok-O", TAG());
  let d = (await all(w, "&MFL_USER_ID=tok-A")).json; t.deepEqual(d.requests.map((r) => r.repeats_open_receipt), [null, a.json.receipt]);
  await withdraw(w, "tok-O", a.json.receipt); d = (await all(w, "&MFL_USER_ID=tok-A")).json;
  t.deepEqual(d.requests.map((r) => [r.receipt, r.repeats_open_receipt]), [[a.json.receipt, null], [b.json.receipt, null]], "once the first is withdrawn the second stands alone");
});

// ── 8. Moving to the permanent system ──
test("CLOSED BY THE SWITCH: new requests are refused and pointed on; saved ones stay readable and can be withdrawn", async () => {
  const w = world(), r = await submit(w, "tok-O", TAG());
  w.env.OFFSEASON_REQUESTS_MOVED_TO = "https://ups.example/requests";
  const no = await submit(w, "tok-O", TAG()); t.equal(no.status, 410); t.equal(no.json.code, "moved"); t.equal(no.json.moved_to, "https://ups.example/requests"); t.equal(no.json.saved, false); t.equal(requests(w).length, 1);
  const d = await mine(w, "tok-O"); t.equal(d.moved_to, "https://ups.example/requests"); t.deepEqual(d.types, []); t.equal(d.requests.length, 1);
  const gone = await withdraw(w, "tok-O", r.json.receipt); t.equal(gone.status, 200); t.equal(gone.json.moved_to, "https://ups.example/requests"); t.match(gone.json.message, /Check there/);
  w.env.OFFSEASON_REQUEST_SEASON = ""; t.equal((await submit(w, "tok-O", TAG())).json.code, "moved", "still points on with the season cleared");
});
test("THE EXPORT carries every request over exactly once, with its terms, IDs, receipt, times and withdrawal", async () => {
  const w = world(), want = [];
  for (const [i, tok] of ["tok-O", "tok-B", "tok-O", "tok-A", "tok-B"].entries()) { later(7); const b = TAG({ kind: "extension", terms: { years: "2", note: `n${i}` } }), r = await submit(w, tok, b); want.push({ b, r: r.json }); }
  later(30); const gone = await withdraw(w, "tok-B", want[1].r.receipt);
  const get = async () => (await all(w, `&APIKEY=${ADMIN_KEY}`)).json;
  const first = await get();
  t.equal(first.format, EXPORT_FORMAT); t.equal(first.target_season, "2027"); t.equal(first.league_id, "74598"); t.equal(first.count, 5); t.equal(first.withdrawn_count, 1);
  // a stand-in for the permanent system: the receipt is its unique key; a repeat adds nothing but a later withdrawal
  const db = new DatabaseSync(":memory:"); db.exec("CREATE TABLE pending (receipt TEXT PRIMARY KEY, submission_id TEXT, team TEXT, season TEXT, kind TEXT, player TEXT, terms TEXT, submitted_at TEXT, withdrawn_at TEXT)");
  const load = (d) => d.requests.forEach((r) => db.prepare("INSERT INTO pending VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(receipt) DO UPDATE SET withdrawn_at = COALESCE(withdrawn_at, excluded.withdrawn_at)")
    .run(r.receipt, r.submission_id, r.franchise_id, r.target_season, r.kind, r.player_id, JSON.stringify(r.terms), r.submitted_at_utc, r.withdrawn_at_utc));
  load(first); load(first);
  w.env.OFFSEASON_REQUESTS_MOVED_TO = "https://ups.example/requests"; await submit(w, "tok-O", TAG()); load(await get());
  const got = db.prepare("SELECT * FROM pending ORDER BY submitted_at").all();
  t.equal(got.length, 5);
  got.forEach((g, i) => { const { b, r } = want[i]; t.deepEqual({ ...g }, { receipt: r.receipt, submission_id: b.submission_id, team: ["0003", "0001", "0003", "0008", "0001"][i], season: "2027", kind: "extension", player: "15000", terms: JSON.stringify({ note: `n${i}`, years: "2" }), submitted_at: r.submitted_at_utc, withdrawn_at: i === 1 ? gone.json.withdrawn_at_utc : null }); });
  w.env.OFFSEASON_REQUEST_SEASON = "2026"; t.equal((await all(w, `&APIKEY=${ADMIN_KEY}&target_season=2027`)).json.count, 5, "readable after the setting moves on");
});

// ── 9. Nothing leaves ──
test("ZERO MFL WRITES, ZERO DISCORD, ZERO ACCEPTANCE: across every action, only two kinds of MFL read, and only offseason rows written", async () => {
  const w = world(), before = w.raw.prepare("SELECT name FROM sqlite_master ORDER BY name").all().length;
  const r = await submit(w, "tok-O", TAG());
  for (const k of ["untag", "extension", "restructure", "rookie_option"]) t.equal((await submit(w, "tok-O", TAG({ kind: k, terms: { years: "1", year_salaries: "1" } }))).status, 201);
  await withdraw(w, "tok-O", r.json.receipt); await mine(w, "tok-O"); await all(w, "&MFL_USER_ID=tok-A");
  t.ok(w.sent.length > 5);
  for (const c of w.sent) { t.equal(c.method, "GET"); t.ok(/\.myfantasyleague\.com$/.test(c.host) && /\/export$/.test(c.path), JSON.stringify(c)); t.ok(["myleagues", "rosters"].includes(c.type), c.type); t.ok(c.type === "rosters" ? !c.cookie : /tok-/.test(c.cookie), "the worker's own MFL sign-in is never used"); }
  t.deepEqual(w.mfl.st.imports, []); t.deepEqual(w.mfl.st.discord, []);
  t.equal(w.raw.prepare("SELECT COUNT(*) AS n FROM ups_settings WHERE key NOT LIKE 'offseason_%'").get().n, 0);
  t.ok(w.raw.prepare("SELECT name FROM sqlite_master ORDER BY name").all().length <= before + 2, "no table but ups_settings (and its index)");
});
test("INDEXED: every query searches the primary key; none scans the table", async () => {
  const w = world(), r = await submit(w, "tok-O", TAG()); await withdraw(w, "tok-O", r.json.receipt); await mine(w, "tok-O"); await all(w, "&MFL_USER_ID=tok-A");
  const seen = new Set();
  for (const { sql, args } of w.env.UPS_MFL_DB.log.filter((q) => /ups_settings/.test(q.sql) && !/^CREATE/.test(q.sql))) {
    if (seen.has(sql)) continue; seen.add(sql);
    for (const { detail } of w.raw.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...args)) t.doesNotMatch(detail, /SCAN ups_settings/, `${detail}\n${sql}`);
  }
  t.ok(seen.size >= 4, String(seen.size));
});

await run("offseason_requests");
Date.now = realNow;
