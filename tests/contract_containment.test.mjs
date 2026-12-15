// CONTRACT CONTAINMENT — who may write contract terms while the server doesn't work out and check them itself.
// The REAL worker on real SQLite, MFL / Discord / GitHub stubbed at the edge; nothing leaves the machine.
//   node tests/contract_containment.test.mjs
//
// Rule: every contract submission is the commissioner's (a proven commissioner session of this league, or the
// commissioner key). An owner's request for their own player writes ONE thing: a receipt with the time it arrived.
// A trade writes a contract only for an extension that was priced and checked at the accept, for a player that deal moves.
import fs from "node:fs";
import vm from "node:vm";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, bindSelf, quiet, ADMIN_KEY } from "./fixtures/worker_harness.mjs";
const { RECEIPT_LIMIT } = await import("../worker/src/contract_containment.js");
const { applyMigrations } = await import("./fixtures/d1_sqlite.mjs");

quiet();
// The contract routes pause seconds between their MFL re-reads. The stub answers at once, so the pauses are shortened.
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...args) => realTimeout(fn, Math.min(Number(ms) || 0, 20), ...args);
const MFL_KEY = "mfl-api-key", SYNC_KEY = "test-sync-key";
const ORIG = { id: "15000", salary: "30000", contractYear: "2", contractStatus: "Vet-FAA", contractInfo: "CL 2| TCV 60K| AAV 30K| Y1-30K, Y2-30K| GTD: 45K" };

let outbound = [];
function fresh(over) {
  const env = makeWorkerEnv({ LEAGUE_ID: "74598", YEAR: "2026", TEST_SYNC_API_KEY: SYNC_KEY, GITHUB_PAT: "fake-pat", ...(over || {}) });
  applyMigrations(env.UPS_MFL_DB, ["0047_restructure_submissions.sql", "0074_mym_submissions.sql"]);
  env.UPS_MFL_DB.raw.exec("ALTER TABLE ups_restructure_submissions ADD COLUMN voided_at_utc TEXT");   // present in the live table; the restructure count reads it
  const mfl = makeMfl();
  mfl.st.rosters = { "0001": [{ id: "14056", salary: 5000, contractYear: 1, contractStatus: "Vet-FAA", contractInfo: "CL 1|TCV 5K|AAV 5K|Y1-5K" }],
    "0003": [{ id: "15000", salary: 30000, status: "ROSTER", contractYear: 2, contractStatus: ORIG.contractStatus, contractInfo: ORIG.contractInfo }] };
  mfl.st.salaries = [{ ...ORIG }];
  mfl.st.otherLeague = { "tok-other": { league: "99999", fid: "0008" }, "tok-testcommish": { league: "25625", fid: "0000" } };
  mfl.install();
  const inner = globalThis.fetch;
  globalThis.fetch = async (u, i) => { outbound.push({ url: String(u), method: String((i && i.method) || "GET").toUpperCase() }); return inner(u, i); };
  return { env, mfl };
}
// Every row of every table, so ANY database change shows up.
function dbState(env) {
  const raw = env.UPS_MFL_DB.raw;
  const out = {};
  for (const { name } of raw.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all()) {
    out[name] = raw.prepare(`SELECT * FROM "${name}"`).all().map((r) => JSON.stringify(r));
  }
  return out;
}
const rows = (state) => Object.entries(state).flatMap(([table, list]) => list.map((r) => `${table} ${r}`));
const added = (before, after) => { const had = new Set(rows(before)); return rows(after).filter((r) => !had.has(r)); };
const receipts = (env) => {
  try { return env.UPS_MFL_DB.raw.prepare("SELECT key, value FROM ups_settings WHERE key LIKE 'contract_receipt:%' ORDER BY rowid").all().map((r) => ({ key: r.key, ...JSON.parse(r.value) })); }
  catch (_) { return []; }
};
// A request that changed something outside the database: any non-GET anywhere, or any call to Discord or GitHub.
const sideEffects = () => outbound.filter((c) => c.method !== "GET" || /discord\.com|api\.github\.com/.test(c.url));

const PATHS = ["/offer-mym", "/offer-restructure", "/commish-contract-update"];
const body = (extra) => ({ L: "74598", YEAR: "2026", leagueId: "74598", year: "2026", type: "MANUAL_CONTRACT_UPDATE", player_id: "15000", player_name: "Test Player", franchise_id: "0003",
  franchise_name: "Gride", position: "WR", salary: 1000, contract_year: 2, contract_status: "Vet-FAA", contract_info: "CL 2| TCV 2K| AAV 1K", ...extra });
// One request of every submission type, as the pages send it.
const KINDS = {
  extension: ["/commish-contract-update", { submission_kind: "extension", contract_status: "Vet-Ext1", contract_info: "CL 2|TCV 70K|AAV 30K, 40K|Y1-30K, Y2-40K", salary: 30000 }],
  myac: ["/commish-contract-update", { submission_kind: "myac" }],
  tag: ["/commish-contract-update", { submission_kind: "tag", contract_status: "TAG", contract_year: 1, tag_side: "OFFENSE", contract_info: "CL 1|TCV 33K|AAV 33K|TAG" , salary: 33000 }],
  untag: ["/commish-contract-update", { submission_kind: "untag", contract_year: 1, contract_info: "CL 1|TCV 30K|AAV 30K", salary: 30000 }],
  mym: ["/offer-mym", { type: "MYM", submission_kind: "mym" }],
  restructure: ["/offer-restructure", { type: "RESTRUCTURE", submission_kind: "restructure", salary: 20000, contract_info: "CL 2|TCV 60K|AAV 30K|Y1-20K, Y2-40K" }],
};
// Other spellings that reach the same code: no kind (route default), kind carried by source or status, hand-written, cleanup.
const OTHERS = {
  "route default (no kind) on /offer-mym": ["/offer-mym", { type: "MYM" }],
  "extension named by source": ["/commish-contract-update", { source: "front-office-extension-submit" }],
  "extension named by status": ["/commish-contract-update", { contract_status: "extension" }],
  "myac named by source": ["/commish-contract-update", { source: "front-office-v2-myac-submit" }],
  "restructure by type on /offer-mym": ["/offer-mym", { type: "RESTRUCTURE" }],
  "hand-written": ["/commish-contract-update", { submission_kind: "manual" }],
  "stale tag cleanup with the override flag": ["/commish-contract-update", { submission_kind: "stale_tag_cleanup", commish_override_flag: 1, silence_discord: 1 }],
  "unknown kind": ["/commish-contract-update", { submission_kind: "anything" }],
};
const NOBODY = [
  ["anonymous", ""], ["made-up session", "&MFL_USER_ID=nope"], ["another owner", "&MFL_USER_ID=tok-B"],
  ["commissioner of another league", "&MFL_USER_ID=tok-other"], ["test-league commissioner", "&MFL_USER_ID=tok-testcommish"],
  ["MFL API key", `&APIKEY=${MFL_KEY}`], ["test-sync key", `&APIKEY=${SYNC_KEY}`],
  ["MFL API key header", "", { "X-MFL-APIKEY": MFL_KEY }], ["MFL API key as commissioner header", "", { "X-COMMISH-APIKEY": MFL_KEY }], ["test-sync key bearer", "", { Authorization: `Bearer ${SYNC_KEY}` }],
];
const send = (env, path, who, payload, headers, asForm) => callWorker(env, "POST", `${path}?L=74598&YEAR=2026${who}`, asForm
  ? { body: new URLSearchParams(Object.entries(payload).map(([k, v]) => [k, String(v)])).toString(), headers: { "Content-Type": "application/x-www-form-urlencoded", ...(headers || {}) } }
  : { body: payload, headers });

test("every type, every route, every non-commissioner who isn't the owner: refused, and NOTHING is written anywhere", async () => {
  const { env, mfl } = fresh();
  const before = dbState(env);
  let n = 0;
  for (const [name, [, extra]] of Object.entries({ ...KINDS, ...OTHERS })) {
    for (const path of PATHS) {
      for (const [who, q, headers] of NOBODY) {
        for (const asForm of [false, true]) {
          outbound = [];
          const r = await send(env, path, q, body({ ...extra, commish_override_flag: 1 }), headers, asForm);
          const label = `${name} ${path} ${who} ${asForm ? "form" : "json"}`;
          t.ok([401, 403].includes(r.status), `${label}: ${r.status} ${r.text.slice(0, 120)}`);
          t.equal(sideEffects().length, 0, `${label}: ${JSON.stringify(sideEffects())}`);
          n++;
        }
      }
    }
  }
  t.equal(mfl.writes().length, 0);
  t.deepEqual(added(before, dbState(env)), [], "no database row anywhere");
  t.equal(n, (Object.keys(KINDS).length + Object.keys(OTHERS).length) * PATHS.length * NOBODY.length * 2);
});

test("the owner, own player, every type and route: never a contract write — at most one receipt, nothing else", async () => {
  for (const [name, [, extra]] of Object.entries({ ...KINDS, ...OTHERS })) {
    for (const path of PATHS) {
      for (const asForm of [false, true]) {
        const { env, mfl } = fresh();
        const before = dbState(env);
        outbound = [];
        const r = await send(env, path, "&MFL_USER_ID=tok-O", body({ ...extra, commish_override_flag: 1, override_tag_deadline: 1 }), undefined, asForm);
        const label = `${name} ${path} ${asForm ? "form" : "json"}`;
        t.equal(r.status, 403, `${label}: ${r.text.slice(0, 160)}`);
        t.ok(["held_for_commissioner", "commissioner_only"].includes(r.json.code), `${label}: ${r.json.code}`);
        t.equal(mfl.writes().length, 0, label);
        t.equal(sideEffects().length, 0, `${label}: ${JSON.stringify(sideEffects())}`);
        const diff = added(before, dbState(env));
        const saved = receipts(env);
        if (r.json.code === "held_for_commissioner") {
          t.equal(diff.length, 1, `${label}: ${diff.join("\n")}`); t.ok(diff[0].startsWith("ups_settings ") && diff[0].includes("contract_receipt:74598:2026:0003:15000:"), label);
          t.equal(saved.length, 1); t.equal(r.json.received_at_utc, saved[0].received_at_utc);
          t.match(r.json.message, /^Received .* ET\. .*no contract has changed/);
        } else {
          t.deepEqual(diff, [], `${label}: not a submission, so no receipt`);
        }
      }
    }
  }
});

test("each submission type is received under its own name, with the terms asked for", async () => {
  const { env } = fresh();
  for (const [kind, [path, extra]] of Object.entries(KINDS)) {
    const r = await send(env, path, "&MFL_USER_ID=tok-O", body(extra));
    t.equal(r.json.code, "held_for_commissioner", `${kind}: ${r.text.slice(0, 160)}`);
    const row = receipts(env).at(-1);
    t.equal(row.kind, kind); t.equal(row.franchise_id, "0003"); t.equal(row.player_id, "15000"); t.equal(row.route, path);
    t.equal(row.terms.contract_info, body(extra).contract_info);
  }
  t.equal(receipts(env).length, Object.keys(KINDS).length);
});

test("the receipt time is the server's, the same request keeps its first time, a changed request gets its own", async () => {
  const { env } = fresh();
  const [path, extra] = KINDS.myac;
  const start = Date.now();
  const first = await send(env, path, "&MFL_USER_ID=tok-O", body({ ...extra, submitted_at_utc: "2020-01-01T00:00:00Z", received_at_utc: "2020-01-01T00:00:00Z" }));
  const at = Date.parse(first.json.received_at_utc);
  t.ok(at >= start && at <= Date.now(), first.json.received_at_utc);
  await new Promise((r) => setTimeout(r, 15));
  // the page's own retry (form-encoded, new client timestamp) is the same request
  const again = await send(env, path, "&MFL_USER_ID=tok-O", body({ ...extra, submitted_at_utc: new Date().toISOString() }), undefined, true);
  t.equal(again.json.received_at_utc, first.json.received_at_utc); t.equal(receipts(env).length, 1);
  const changed = await send(env, path, "&MFL_USER_ID=tok-O", body({ ...extra, salary: 2000 }));
  t.notEqual(changed.json.received_at_utc, first.json.received_at_utc); t.equal(receipts(env).length, 2);
  t.equal(receipts(env)[0].received_at_utc, first.json.received_at_utc, "the earlier receipt is untouched");
});

test("requests that differ in ANY field are separate receipts, with the difference on record; sign-in values are never stored", async () => {
  const { env } = fresh();
  const [path, extra] = KINDS.mym;
  const ask = (more, who, asForm) => send(env, path, who || "&MFL_USER_ID=tok-O", body({ ...extra, ...more }), undefined, asForm);
  const a = await ask({ sub_type: "front", mym_option: "2YR" });
  await new Promise((r) => setTimeout(r, 25));
  const b = await ask({ sub_type: "back", mym_option: "2YR" });
  const c = await ask({ sub_type: "back", mym_option: "3YR" });
  const d = await ask({ sub_type: "back", mym_option: "3YR", note: "x".repeat(700) + "1" });
  const e = await ask({ sub_type: "back", mym_option: "3YR", note: "x".repeat(700) + "2" });
  t.equal(receipts(env).length, 5, "each different request is its own receipt");
  t.notEqual(a.json.received_at_utc, b.json.received_at_utc);
  t.deepEqual(receipts(env).slice(0, 3).map((r) => [r.terms.sub_type, r.terms.mym_option]), [["front", "2YR"], ["back", "2YR"], ["back", "3YR"]]);
  t.deepEqual(receipts(env).slice(3).map((r) => r.terms.note.slice(-1)), ["1", "2"], "stored whole: the difference can be read");
  // too large to keep whole → not saved, and the owner is told
  for (const more of [{ note: "x".repeat(2001) }, Object.fromEntries(Array.from({ length: 41 }, (_, i) => [`a${i}`, "1"])), Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`b${i}`, "y".repeat(1900)]))]) {
    const big = await ask(more);
    t.equal(big.status, 413, big.text.slice(0, 200)); t.equal(big.json.received_at_utc, null); t.match(big.json.message, /NOT saved/);
  }
  t.equal(receipts(env).length, 5);
  // the same request again — new page clock and ids, form-encoded — is the same receipt
  const again = await ask({ sub_type: "front", mym_option: "2YR", submitted_at_utc: "2027-01-01T00:00:00Z", submission_id: "zz", MFL_USER_ID: "tok-O", apikey: "SECRET-VALUE", auth_token: "SECRET-VALUE" }, undefined, true);
  t.equal(again.json.received_at_utc, a.json.received_at_utc); t.equal(receipts(env).length, 5);
  await ask({ sub_type: "other", MFL_USER_ID: "SECRET-VALUE", session_cookie: "SECRET-VALUE" });
  t.ok(!JSON.stringify(receipts(env)).includes("SECRET-VALUE")); t.ok(!JSON.stringify(receipts(env)).includes("tok-O"));
});

test("a commissioner sign-in writes another season only when proven commissioner in that season too; the key is the operator's", async () => {
  const writes = [["/admin/auction/push-mfl-calendar", "&commit=1", {}], ["/admin/contract-revert", "", { reverts: [{ table: "ups_extension_submissions", id: 1 }] }],
    ["/admin/commish-settings", "", { feature_flags: { WAIVERS_INAPP_ENABLED: true } }], ["/admin/auction/delete-test-lots", "", {}]];
  // MFL's answer for 2025: this sign-in holds no team in the league that year
  const onlyThisSeason = () => { const w = fresh(); const inner = globalThis.fetch; globalThis.fetch = async (u, i) => (/\/2025\/export.*TYPE=myleagues/.test(String(u)) ? Response.json({ leagues: {} }) : inner(u, i)); return w; };
  for (const [path, extra, payload] of writes) {
    for (const [q, more] of [["L=74598&YEAR=2025", {}], ["L=74598&season=2025", {}], ["L=74598", { season: "2025" }], ["L=74598", { year: "2025" }], ["L=74598&YEAR=2026x", {}], ["L=74598&YEAR=2026", { season: "2025" }]]) {
      const { env, mfl } = onlyThisSeason();
      const before = dbState(env);
      outbound = [];
      const r = await callWorker(env, "POST", `${path}?${q}${extra}&MFL_USER_ID=tok-A`, { body: { ...payload, ...more } });
      t.equal(r.status, 403, `${path} ${q} ${JSON.stringify(more)}: ${r.status} ${r.text.slice(0, 160)}`);
      t.equal(r.json.code, "season_not_proven", path);
      t.equal(mfl.writes().length, 0); t.equal(sideEffects().length, 0); t.deepEqual(added(before, dbState(env)), []);
    }
    for (const [label, world, q] of [["active season", onlyThisSeason, `L=74598&YEAR=2026${extra}&MFL_USER_ID=tok-A`], ["proven in the other season too", fresh, `L=74598&YEAR=2027${extra}&MFL_USER_ID=tok-A`], ["the key", onlyThisSeason, `L=74598&YEAR=2025${extra}&APIKEY=${ADMIN_KEY}`]]) {
      const r = await callWorker(world().env, "POST", `${path}?${q}`, { body: payload });
      t.notEqual(r.json && r.json.code, "season_not_proven", `${path} ${label}: ${r.text.slice(0, 160)}`);
    }
  }
});

test("every route that writes on a read request is bound to the proven season too", async () => {
  for (const path of ["/reconcile/extensions", "/api/trades/reconcile/extensions", "/refresh/after-trade", "/api/trades/refresh-after-trade"]) {
    for (const method of ["GET", "POST"]) {
      for (const q of ["L=74598&YEAR=2025", "L=74598&season=2025", "L=74598&YEAR=2026x"]) {
        const { env, mfl } = fresh(); const before = dbState(env); outbound = [];
        const r = await callWorker(env, method, `${path}?${q}&reconcile_extensions=1&MFL_USER_ID=tok-A`);
        // R1-C: reconcile is switched off for everyone, before any other check
        const off = /reconcile/.test(path);
        t.equal(r.status, off ? 503 : 403, `${method} ${path} ${q}: ${r.status} ${r.text.slice(0, 150)}`); t.equal(r.json.code, off ? "temporarily_disabled" : "season_not_active");
        t.equal(mfl.writes().length, 0); t.equal(sideEffects().length, 0); t.deepEqual(added(before, dbState(env)), []);
      }
    }
  }
});

test("the test-sync key keeps the stored credentials on admin routes only", async () => {
  for (const path of ["/api/waivers/availability", "/api/waivers/state", "/api/league-events", "/roster-workbench"]) {
    const { env, mfl } = fresh();
    await callWorker(env, "GET", `${path}?L=99999&YEAR=2026&APIKEY=${SYNC_KEY}`);
    t.equal(mfl.st.exports.filter((e) => /COMMISH-COOKIE/.test(e.cookie) && e.params.L === "99999").length, 0, path);
  }
});

test("the public submissions list changes nothing in the database", async () => {
  const { env } = fresh();
  applyMigrations(env.UPS_MFL_DB, ["0030_tag_master.sql"]);
  const schema = () => JSON.stringify(env.UPS_MFL_DB.raw.prepare("SELECT name, sql FROM sqlite_master ORDER BY name").all());
  env.UPS_MFL_DB.raw.exec("CREATE TABLE IF NOT EXISTS ups_extension_submissions (id INTEGER PRIMARY KEY, season TEXT, dry_run INTEGER)");
  const before = schema(), rowsBefore = dbState(env);
  for (const q of ["", "&MFL_USER_ID=tok-O", `&APIKEY=${MFL_KEY}`]) await callWorker(env, "GET", `/admin/contract-submissions?L=74598&YEAR=2026${q}`);
  t.equal(schema(), before); t.deepEqual(dbState(env), rowsBefore);
  // …including a tag table that lacks the later columns
  env.UPS_MFL_DB.raw.exec("DROP TABLE IF EXISTS ups_tag_submissions; CREATE TABLE ups_tag_submissions (id INTEGER PRIMARY KEY, season TEXT, dry_run INTEGER)");
  const bare = schema();
  await callWorker(env, "GET", "/admin/contract-submissions?L=74598&YEAR=2026");
  t.equal(schema(), bare);
  await callWorker(env, "GET", `/admin/contract-submissions?L=74598&YEAR=2026&APIKEY=${ADMIN_KEY}`);
  t.notEqual(schema(), bare, "the commissioner's request may add them");
});

test("a season written any other way than the active season is refused, wherever it is named", async () => {
  const { env, mfl } = fresh();
  for (const bad of ["2027x", "x2027", "20261", "2027", "2026x", "next"]) {
    for (const [q, payload] of [[`L=74598&YEAR=${bad}`, {}], ["L=74598", { year: bad }], ["L=74598", { season: bad }]]) {
      for (const path of ["/api/auction/bid", "/api/auction/nominate", "/roster-workbench/action", "/offer-mym"]) {
        outbound = [];
        const r = await callWorker(env, "POST", `${path}?${q}&MFL_USER_ID=tok-O`, { body: { franchise_id: "0003", player_id: "15000", action: "drop_player", amount: 1000, ...payload } });
        t.equal(r.status, 403, `${path} ${q} ${JSON.stringify(payload)}: ${r.status} ${r.text.slice(0, 150)}`);
        t.equal(sideEffects().length, 0);
      }
    }
  }
  t.equal(mfl.writes().length, 0); t.equal(receipts(env).length, 0);
});

test("no receipt for a rehearsal, a player id that isn't one, or a season or league that isn't served — and each says so", async () => {
  const { env, mfl } = fresh();
  const before = dbState(env);
  const [path, extra] = KINDS.myac;
  for (const player_id of ["abc", "15000,16000"]) {
    const r = await send(env, path, "&MFL_USER_ID=tok-O", body({ ...extra, player_id }));
    t.equal(r.json.code, "commissioner_only", r.text); t.equal(r.json.recorded, false); t.match(r.json.error, /NOT saved/);
  }
  for (const dry of [{ dry_run: 1 }, { dryRun: true }]) t.equal((await send(env, path, "&MFL_USER_ID=tok-O", body({ ...extra, ...dry }))).json.code, "commissioner_only");
  t.equal((await send(env, path, "&MFL_USER_ID=tok-O&dry_run=1", body(extra))).json.code, "commissioner_only");
  t.equal((await send(env, path, "&MFL_USER_ID=tok-O", body({ ...extra, YEAR: "2025", year: "2025" }))).status, 403);
  t.equal((await send(env, path, "&MFL_USER_ID=tok-O", body({ ...extra, L: "25625", leagueId: "25625" }))).status, 400);
  t.deepEqual(added(before, dbState(env)), []); t.equal(mfl.writes().length, 0);
});

test("a receipt that can't be saved is never claimed: the owner is told to message the commissioner", async () => {
  const { env, mfl } = fresh();
  const real = env.UPS_MFL_DB.prepare.bind(env.UPS_MFL_DB);
  env.UPS_MFL_DB.prepare = (sql) => { if (/INSERT INTO ups_settings/.test(sql)) throw new Error("D1 write limit"); return real(sql); };
  const [path, extra] = KINDS.extension;
  const r = await send(env, path, "&MFL_USER_ID=tok-O", body(extra));
  t.equal(r.status, 503, r.text); t.equal(r.json.code, "receipt_unavailable"); t.equal(r.json.received_at_utc, null);
  t.match(r.json.message, /NOT saved/); t.equal(receipts(env).length, 0); t.equal(mfl.writes().length, 0);
});

test("a team's saved requests are capped; past the cap nothing more is written", async () => {
  const { env, mfl } = fresh();
  const [path, extra] = KINDS.myac;
  for (let i = 0; i < RECEIPT_LIMIT; i++) t.equal((await send(env, path, "&MFL_USER_ID=tok-O", body({ ...extra, salary: 1000 + i }))).json.code, "held_for_commissioner");
  const over = await send(env, path, "&MFL_USER_ID=tok-O", body({ ...extra, salary: 99000 }));
  t.equal(over.status, 429); t.match(over.json.message, /NOT saved/); t.equal(receipts(env).length, RECEIPT_LIMIT);
  // a request already saved still answers with its time
  t.equal((await send(env, path, "&MFL_USER_ID=tok-O", body({ ...extra, salary: 1000 }))).json.code, "held_for_commissioner");
  t.equal(mfl.writes().length, 0);
});

// The 2026 tag, extension and restructure deadlines are long past on any clock this runs on.
const COMMISSIONERS = [["session", "&MFL_USER_ID=tok-A"], ["key", `&APIKEY=${ADMIN_KEY}`]];
test("after the deadline the commissioner can still enter every held request, and the receipt stays on record", async () => {
  for (const [kind, [path, extra]] of Object.entries(KINDS)) {
    for (const [who, q] of COMMISSIONERS) {
      const { env, mfl } = fresh();
      if (kind === "restructure") windowOpen(env, false);   // a deadline on file, passed
      const held = await send(env, path, "&MFL_USER_ID=tok-O", body(extra));
      t.equal(held.json.code, "held_for_commissioner", `${kind}: ${held.text.slice(0, 160)}`);
      const kept = JSON.stringify(receipts(env));
      const r = await send(env, path, q, body({ ...extra, commish_override_flag: 1 }));
      t.equal(r.status, 200, `${kind} ${who}: ${r.status} ${r.text.slice(0, 300)}`);
      t.ok(mfl.writes("salaries").length >= 1, `${kind} ${who}: written — ${r.text.slice(0, 300)}`);
      t.ok(mfl.writes("salaries").every((w) => w.asCommish));
      t.equal(JSON.stringify(receipts(env)), kept, `${kind} ${who}: receipt unchanged`);
    }
  }
});

test("without the override the passed deadline still holds, for the commissioner too", async () => {
  for (const [kind, code] of [["extension", "EXTENSION_DEADLINE_PASSED"], ["tag", "TAG_DEADLINE_PASSED"], ["untag", "TAG_DEADLINE_LOCKED"]]) {
    const { env, mfl } = fresh();
    const [path, extra] = KINDS[kind];
    const r = await send(env, path, "&MFL_USER_ID=tok-A", body(extra));
    t.equal(r.json && r.json.details && r.json.details.code, code, `${kind}: ${r.status} ${r.text.slice(0, 250)}`);
    t.equal(mfl.writes("salaries").length, 0, kind);
  }
});

test("the commissioner sees the held requests with their times; nobody else does", async () => {
  const { env } = fresh();
  const [path, extra] = KINDS.restructure;
  const held = await send(env, path, "&MFL_USER_ID=tok-O", body(extra));
  const view = (q) => callWorker(env, "GET", `/admin/contract-submissions?L=74598&YEAR=2026${q}`);
  for (const q of ["&MFL_USER_ID=tok-A", `&APIKEY=${ADMIN_KEY}`]) {
    const r = await view(q);
    t.equal(r.status, 200, r.text.slice(0, 200));
    t.equal(r.json.held_requests.length, 1); t.equal(r.json.held_requests[0].received_at_utc, held.json.received_at_utc); t.equal(r.json.held_requests[0].kind, "restructure");
  }
  // the submissions list itself is public; the held requests never ride along for anyone else
  for (const q of ["", "&MFL_USER_ID=tok-O", "&MFL_USER_ID=tok-B", "&MFL_USER_ID=tok-other", "&MFL_USER_ID=tok-testcommish", `&APIKEY=${MFL_KEY}`, `&APIKEY=${SYNC_KEY}`]) {
    const r = await view(q); t.ok(!r.text.includes("held_requests"), q); t.ok(!r.text.includes(held.json.received_at_utc), q);
  }
});

// ── the other routes that can write contract terms ─────────────────────────────────────────────────────────────────
const WRITERS = [
  ["/admin/import-salaries", { season: "2026", league_id: "74598", rows: [{ player_id: "15000", salary: "1000", contractStatus: "Vet-FAA", contractYear: "1", contractInfo: "CL 1|TCV 1K" }] }],
  ["/admin/reset-fa-contracts", { season: "2026", league_id: "74598", dry_run: false }],
  ["/admin/adds/annotate-contracts", { season: "2026", league_id: "74598" }],
  ["/admin/adds/stamp-ww-contracts", { season: "2026", league_id: "74598" }],
  ["/admin/3way/apply-extensions", { season: "2026", league_id: "74598", extension_requests: [{ player_id: "15000" }] }],
  ["/admin/3way/retry", { id: "x" }],
  ["/api/trades/outbox/replay", { season: "2026", league_id: "74598", trade_id: "1" }],
  ["/api/trades/reconcile/extensions", { season: "2026", league_id: "74598" }],
  ["/admin/trade/postprocess-retry", { id: "1" }],
  // …and every route that writes contract records into the database
  ["/admin/restructure-ingest", { league_id: "74598", season: "2026", records: [{ franchise_id: "0003", player_id: "15000", submitted_at_utc: "2026-11-01T00:00:00Z", year_salaries: [1000] }] }],
  ["/admin/extension-ingest", { league_id: "74598", records: [{ season: "2026", franchise_id: "0003", player_id: "15000", player_name: "x", contract_info: "CL 1|TCV 1K" }] }],
  ["/admin/mym-ingest", { league_id: "74598", season: "2026", records: [{ franchise_id: "0003", player_id: "15000", player_name: "x", mym_length: 2, submitted_at_utc: "2026-11-01T00:00:00Z" }] }],
  ["/admin/tag-ingest", { league_id: "74598", season: "2026", records: [{ franchise_id: "0003", player_id: "15000", player_name: "x", action: "tag" }] }],
  ["/admin/load-forum-extensions", { rows: [{ league_id: "74598", season: "2026", franchise_id: "0003", player_id: "15000" }] }],
  ["/admin/fix-extension-submission", { id: 1, new_salary: 1000 }],
  ["/admin/fix-restructure-submission", { id: 1, new_salary: 1000 }],
  ["/admin/fix-src-contract", { player_id: "15000", salary: 1000 }],
  ["/admin/drops/full-year-repair", { season: "2026", dry_run: false }],
  ["/admin/contract-revert", { season: "2026", league_id: "74598", reverts: [{ table: "ups_extension_submissions", id: 1 }] }],
];
test("the source: no route that writes contract records accepts a key other than the commissioner's", () => {
  const src = fs.readFileSync(new URL("../worker/src/index.js", import.meta.url), "utf8").split("\n");
  let route = null; const writes = new Map();
  src.forEach((line, i) => {
    const m = /^ {6}if \(path === "(\/admin\/[^"]+)"/.exec(line);
    if (m) route = { path: m[1], at: i };
    if (route && /(INSERT (OR \w+ )?INTO|UPDATE|DELETE FROM) +(ups_(extension|restructure|tag|mym)_|src_contracts)/.test(line) && i - route.at < 400) writes.set(route.path, route.at);
  });
  t.ok(writes.size >= 6, [...writes.keys()].join(" "));
  for (const [path, at] of writes) {
    const gate = src.slice(at, at + 12).join("\n");
    t.match(gate, /commishKeyProven\(\)|!sessionByApiKey|expectedKey = safeStr\(env\.COMMISH_API_KEY|commishSettingsGate|browserKey !== commishKey/, `${path}: ${gate.slice(0, 300)}`);
    t.doesNotMatch(gate, /MFL_APIKEY|TEST_SYNC/, path);
  }
});
test("the admin and replay routes that write contracts refuse owners, other leagues, and keys that don't identify the commissioner", async () => {
  const { env, mfl } = fresh();
  const before = dbState(env);
  for (const [path, payload] of WRITERS) {
    for (const [who, q, headers] of [["owner", "&MFL_USER_ID=tok-O"], ...NOBODY]) {
      outbound = [];
      const r = await send(env, path, q, payload, headers);
      const off = /^\/(trade-outbox\/replay|api\/trades\/outbox\/replay|reconcile\/extensions|api\/trades\/reconcile\/extensions|admin\/trade\/postprocess-retry|admin\/3way\/retry)$/.test(path);   // R1-C: switched off for everyone
      t.ok(off ? r.status === 503 && r.json.code === "temporarily_disabled" : [401, 403, 404].includes(r.status), `${path} ${who}: ${r.status} ${r.text.slice(0, 160)}`);
      t.equal(sideEffects().length, 0, `${path} ${who}`);
    }
  }
  t.equal(mfl.writes().length, 0); t.deepEqual(added(before, dbState(env)), []);
});
test("the commissioner key still enters contract records", async () => {
  const { env } = fresh();
  for (const [path, payload] of WRITERS.filter(([p]) => /-ingest$/.test(p))) {
    const r = await send(env, path, `&APIKEY=${ADMIN_KEY}`, payload);
    t.equal(r.status, 200, `${path}: ${r.status} ${r.text.slice(0, 300)}`);
  }
  t.equal(env.UPS_MFL_DB.raw.prepare("SELECT COUNT(*) AS n FROM ups_restructure_submissions").get().n, 1, "the record really lands");
  t.equal(env.UPS_MFL_DB.raw.prepare("SELECT COUNT(*) AS n FROM ups_mym_submissions").get().n, 1, "the record really lands");
});
test("the commissioner key still imports contracts", async () => {
  const { env, mfl } = fresh();
  const [path, payload] = WRITERS[0];
  const r = await send(env, path, `&APIKEY=${ADMIN_KEY}`, payload);
  // (the stub answers the import with JSON, not MFL's XML status, so the route's own success flag isn't judged here)
  t.equal(r.json.landed_count, 1, r.text.slice(0, 300)); t.equal(mfl.writes("salaries").length, 1); t.equal(mfl.st.salaries[0].salary, "1000");
});

// ── trades ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const player = (pid) => ({ asset_id: `P_${pid}`, type: "PLAYER", player_id: pid, player_name: `P${pid}`, salary: 5000, taxi: false, contract_info: "" });
const EXT = (pid, from, to) => ({ player_id: pid, player_name: `P${pid}`, from_franchise_id: from, to_franchise_id: to, extension_term: "2YR", option_key: "2YR|NONE", loaded_indicator: "NONE",
  new_contract_status: "EXT2", new_TCV: 55000, new_aav_future: 25000, new_contract_length: 3, preview_contract_info_string: "CL 3| TCV 55K| AAV 5K, 25K| Y1-5K, Y2-25K, Y3-25K" });
const FINAL = (id) => ({ id, salary: "5000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: "CL 1|TCV 5K|AAV 5K|Y1-5K" });
function tradeWorld(over) {
  const w = fresh(over);
  w.mfl.st.salaries = ["14056", "13100", "15000"].map(FINAL);
  w.mfl.st.rosters = { "0001": [FINAL("14056")], "0002": [FINAL("13100")], "0003": [FINAL("15000")] };
  return w;
}
async function offer(env, mfl, ext) {
  const r = await callWorker(env, "POST", `/api/trades/proposals?L=74598&YEAR=2026&MFL_USER_ID=tok-B`, { body: { league_id: "74598", season: "2026", from_franchise_id: "0001", to_franchise_id: "0002", message: "",
    payload: { schema_version: 1, source: "test", league_id: "74598", season: "2026", extension_requests: ext, ui: { left_team_id: "0001", right_team_id: "0002" }, validation: { status: "ready" },
      teams: [{ role: "left", franchise_id: "0001", selected_assets: [player("14056")], traded_salary_adjustment_k: 0 }, { role: "right", franchise_id: "0002", selected_assets: [player("13100")], traded_salary_adjustment_k: 0 }] } } });
  t.ok(r.status < 300, `offer sent: ${r.status} ${r.text.slice(0, 200)}`);
  return mfl.st.pending.at(-1).trade_id;
}
const accept = (env, id) => callWorker(env, "POST", `/api/trades/proposals/action?L=74598&YEAR=2026&MFL_USER_ID=tok-C`, { body: { action: "ACCEPT", trade_id: id, league_id: "74598", franchise_id: "0002", year: "2026", message: "" } });
const nothingTraded = (mfl, label) => { t.equal(mfl.st.done.length, 0, `${label}: not accepted`); t.equal(mfl.writes("salaries").length, 0, `${label}: no contract write`); t.equal(mfl.writes("salaryAdj").length, 0, label); };

test("an extension named only in the offer's comment is never applied — the accept is refused before MFL is touched", async () => {
  const meta = "[UPS_TWB_META:" + Buffer.from(JSON.stringify({ ext: [EXT("14056", "0001", "0002")] })).toString("base64url") + "]";
  for (const [name, comment] of [["metadata tag", meta], ["typed line", "Pre-trade extension: Extend P14056 2 years"]]) {
    for (const now of ["2026-08-20T16:00:00Z", "2026-11-30T16:00:00Z"]) {
      const { env, mfl } = tradeWorld({ TWR_TEST_NOW_MS: String(Date.parse(now)) });
      const id = await offer(env, mfl, []);
      mfl.st.pending.at(-1).comments = comment;
      const r = await accept(env, id);
      t.equal(r.status, 409, `${name}: ${r.text.slice(0, 200)}`); t.equal(r.json.code, "extension_not_verified", name);
      nothingTraded(mfl, name);
    }
  }
});
test("a trade can't extend a player it doesn't move — a third team's, or one the extending team keeps", async () => {
  for (const [name, row] of [["third team's player", EXT("15000", "0003", "0001")], ["third team, sent to a party", EXT("15000", "0003", "0002")], ["a side's player, wrong direction", EXT("14056", "0001", "0003")]]) {
    const { env, mfl } = tradeWorld();
    const id = await offer(env, mfl, [row]);
    const r = await accept(env, id);
    t.equal(r.status, 409, `${name}: ${r.text.slice(0, 250)}`);
    t.ok((r.json.skipped || []).some((x) => x.reason === "extension_player_not_in_trade"), `${name}: ${r.text.slice(0, 300)}`);
    nothingTraded(mfl, name);
  }
});
test("the staged and three-team gate refuses the same thing", async () => {
  const { env } = tradeWorld();
  const ask = async (row) => {
    const r = await callWorker(env, "POST", `/admin/3way/compliance?L=74598&YEAR=2026&APIKEY=${ADMIN_KEY}`, { body: { league_id: "74598", season: "2026", offer_created_at_utc: new Date().toISOString(),
      movements: [{ from: "0001", to: "0002", tokens: ["P_14056"] }, { from: "0002", to: "0001", tokens: ["P_13100"] }], extension_requests: [row] } });
    t.equal(r.status, 200, r.text.slice(0, 200)); return r.json.compliance.extension_skipped.map((x) => x.reason);
  };
  t.deepEqual(await ask(EXT("14056", "0001", "0002")), [], "control: a moved player is allowed");
  t.deepEqual(await ask(EXT("15000", "0003", "0001")), ["extension_player_not_in_trade"]);
});
test("R1-C: a replay is switched off: whatever is stored, the commissioner key gets 503 and nothing is written", async () => {
  const teams = [{ role: "left", franchise_id: "0001", selected_assets: [player("14056")], traded_salary_adjustment_k: 0 }, { role: "right", franchise_id: "0002", selected_assets: [player("13100")], traded_salary_adjustment_k: 0 }];
  const XML = '<salaries><leagueUnit unit="LEAGUE"><player id="15000" salary="1000" contractYear="3" contractInfo="x" contractStatus="Vet-Ext2" /></leagueUnit></salaries>';
  for (const [name, ext, xml, code] of [["another team's player", [EXT("15000", "0003", "0001")], "", "extension_no_longer_eligible"], ["stored data with no request", [], XML, "unverified_extension_data"]]) {
    const { env, mfl } = tradeWorld();
    await offer(env, mfl, []);   // creates the saved-offer table
    env.UPS_MFL_DB.raw.prepare("INSERT INTO twb_trade_outbox (league_id, season, trade_id, action_type, status, from_franchise_id, to_franchise_id, payload_xml_extensions, payload_json, created_ts, updated_ts) VALUES ('74598','2026','9001','ACCEPT','FAILED','0001','0002',?,?,?,?)")
      .run(xml, JSON.stringify({ league_id: "74598", season: "2026", teams, extension_requests: ext }), new Date().toISOString(), new Date().toISOString());
    const r = await callWorker(env, "POST", `/api/trades/outbox/replay?L=74598&YEAR=2026&APIKEY=${ADMIN_KEY}`, { body: { league_id: "74598", season: "2026", trade_id: "9001" } });
    void code;   // (the replay's own checks are not reached: the route is off)
    t.equal(r.status, 503, `${name}: ${r.status} ${r.text.slice(0, 250)}`); t.equal(r.json.code, "temporarily_disabled", name);
    t.equal(mfl.writes("salaries").length, 0, name); t.equal(mfl.writes("salaryAdj").length, 0, name);
  }
});

test("a three-team Discord button answers only the team's current owner, in the active season", async () => {
  const { handle3WayButton } = await import("../worker/src/trade_3way.js");
  const F = await import("./fixtures/trade_3way_fixture.mjs");
  const press = (action, id) => ({ data: { custom_id: `tr3:${action}:${F.TRADE_ID}` }, member: { user: { id } } });
  const say = async (r) => (await r.json()).data.content;
  const world = (over) => { const env = F.makeEnv({}); F.seedTrade(env, over); return env; };
  for (const action of ["accept", "decline"]) {
    const env = world();
    env.UPS_MFL_DB.raw.prepare("UPDATE discord_owners SET active_owner = 'N' WHERE discord_user_id = ?").run(F.DISCORD.B);   // the team changed hands
    env.UPS_MFL_DB.raw.prepare("INSERT INTO discord_owners VALUES (?,?,?)").run(F.FR.B, "Y", "100000000000000099");
    t.match(await say(await handle3WayButton(press(action, F.DISCORD.B), env, { waitUntil() {} })), /no longer listed/, action);
    t.equal(F.readRow(env).team_b_state, "pending"); t.equal(F.readRow(env).status, "collecting");
  }
  for (const action of ["accept", "decline"]) {
    const env = world(); env.UPS_MFL_DB.raw.prepare("UPDATE ups_3way_trades SET league_id = '99999'").run();
    t.match(await say(await handle3WayButton(press(action, F.DISCORD.B), env, { waitUntil() {} })), /different league/, action);
    t.equal(F.readRow(env).team_b_state, "pending"); t.equal(F.readRow(env).status, "collecting");
  }
  const unreadable = world(); unreadable.UPS_MFL_DB.raw.exec("DROP TABLE discord_owners");
  t.match(await say(await handle3WayButton(press("accept", F.DISCORD.B), unreadable, { waitUntil() {} })), /Couldn't confirm you own/);
  t.equal(F.readRow(unreadable).team_b_state, "pending");
  for (const action of ["accept", "decline"]) for (const [season, re] of [[{ ok: true, season: "2027" }, /different season/], [{ ok: false }, /Couldn't confirm the active season/]]) {
    const env = world();
    t.match(await say(await handle3WayButton(press(action, F.DISCORD.B), env, { waitUntil() {} }, { activeSeason: async () => season })), re, action);
    t.equal(F.readRow(env).team_b_state, "pending"); t.equal(F.readRow(env).status, "collecting");
  }
});

test("reading the trade list resolves reminders only for the caller's own team (or the commissioner's reading)", async () => {
  for (const path of ["/trade-offers", "/api/trades/proposals"]) {
    for (const [who, q, expected] of [["another owner", "&MFL_USER_ID=tok-B", "active"], ["the team itself", "&MFL_USER_ID=tok-C", "resolved"], ["signed out", "", "active"]]) {
      const { env } = fresh();
      const db = env.UPS_MFL_DB.raw;
      db.exec("CREATE TABLE IF NOT EXISTS trade_offer_dm (trade_id TEXT PRIMARY KEY, league_id TEXT, season TEXT, to_franchise_id TEXT, state TEXT, resolved_reason TEXT, updated_at_utc TEXT, reoffer_pending INTEGER)");
      // team 0002 has a reminder for an offer that is no longer pending for it
      db.prepare("INSERT INTO trade_offer_dm (trade_id, league_id, season, to_franchise_id, state) VALUES ('7777','74598','2026','0002','active')").run();
      await callWorker(env, "GET", `${path}?L=74598&YEAR=2026&FRANCHISE_ID=0002${q}`);
      t.equal(db.prepare("SELECT state FROM trade_offer_dm WHERE trade_id='7777'").get().state, expected, `${path}: ${who}`);
    }
  }
});

test("a checked extension on a moved player still goes through with the accept", async () => {
  const { env, mfl } = tradeWorld();
  const id = await offer(env, mfl, [EXT("14056", "0001", "0002")]);
  const r = await accept(env, id);
  t.equal(r.status, 200, r.text.slice(0, 300)); t.equal(r.json.extensions.ok, true, JSON.stringify(r.json.extensions).slice(0, 300));
  t.equal(mfl.writes("salaries").length, 1); t.match(mfl.writes("salaries")[0].fields.DATA, /player id="14056"/);
});

// ── a request the roster check can't confirm is still kept; one that isn't kept says so ────────────────────────────
test("a player MFL doesn't show on the team, or unreadable rosters: the request is kept, marked, and nothing else changes", async () => {
  for (const [label, arrange, pid, mark] of [
    ["not on this team", () => {}, "14056", "not_on_roster"],
    ["on no roster at all", () => {}, "99999", "not_on_roster"],
    ["rosters unreadable", (mfl) => { mfl.st.exportFail = { rosters: 500 }; }, "15000", "unverified"]]) {
    const { env, mfl } = fresh(); arrange(mfl);
    const before = dbState(env); outbound = [];
    const [path, extra] = KINDS.extension;
    const r = await send(env, path, "&MFL_USER_ID=tok-O", body({ ...extra, player_id: pid }));
    t.equal(r.json.code, "held_for_commissioner", `${label}: ${r.text.slice(0, 200)}`); t.equal(r.json.recorded, true);
    t.match(r.json.message, /also message the commissioner/, label);
    const kept = receipts(env);
    t.equal(kept.length, 1, label); t.equal(kept[0].roster_check, mark, label); t.equal(kept[0].franchise_id, "0003", label);
    t.ok(added(before, dbState(env)).every((row) => /^ups_settings .*contract_receipt:/.test(row)), `${label}: only the receipt`);
    t.equal(mfl.writes().length, 0, label); t.equal(sideEffects().length, 0, label);
    const seen = await callWorker(env, "GET", `/admin/contract-submissions?L=74598&YEAR=2026&APIKEY=${ADMIN_KEY}`);
    t.equal(seen.json.held_requests[0].roster_check, mark, `${label}: the commissioner sees the mark`);
  }
  const { env } = fresh();
  const [path, extra] = KINDS.myac;
  await send(env, path, "&MFL_USER_ID=tok-O", body(extra));
  t.equal(receipts(env)[0].roster_check, undefined, "a confirmed player carries no mark");
});

test("every refusal that saves nothing says so, in the fields older pages show", async () => {
  const says = (r, label) => {
    t.equal(r.json.recorded, false, `${label}: ${r.text.slice(0, 200)}`);
    for (const text of [r.json.error, r.json.reason, r.json.message, r.json.details.reason]) t.match(String(text), /NOT saved.*Send it to the commissioner by Discord or text with the player, action and terms/, label);
  };
  const [path, extra] = KINDS.myac;
  for (const [label, q, payload] of [["old page, no sign-in", "", {}], ["sign-in MFL doesn't know", "&MFL_USER_ID=nope", {}],
    ["another team's sign-in", "&MFL_USER_ID=tok-B", {}], ["no team named", "&MFL_USER_ID=tok-O", { franchise_id: "" }]]) {
    const { env } = fresh();
    const r = await send(env, path, q, body({ ...extra, ...payload }));
    t.ok(r.status >= 400, label); says(r, label); t.equal(receipts(env).length, 0, label);
  }
  const { env } = fresh();
  const wrongSeason = await send(env, path, "&MFL_USER_ID=tok-O", body({ ...extra, YEAR: "2025", year: "2025" }));
  t.equal(wrongSeason.status, 403); says(wrongSeason, "refused at the front door");
  // older tag screens load the player first and stop at this refusal, so their tag never arrives
  const load = await callWorker(env, "POST", "/roster-workbench/action?L=74598&YEAR=2026&MFL_USER_ID=tok-O", { body: { action: "load_player", franchise_id: "0003", player_id: "15000" } });
  t.equal(load.json.code, "commissioner_only", load.text); t.match(load.json.message, /nothing was saved.*Send it to the commissioner by Discord or text/i);
  t.match(load.json.message, /League rules still apply/);
});

test("requests arriving together can't pass the saved-request limit", async () => {
  const { env } = fresh();
  const [path, extra] = KINDS.myac;
  for (let i = 0; i < RECEIPT_LIMIT - 1; i++) await send(env, path, "&MFL_USER_ID=tok-O", body({ ...extra, salary: 1000 + i }));
  const both = await Promise.all([70000, 71000, 72000].map((salary) => send(env, path, "&MFL_USER_ID=tok-O", body({ ...extra, salary }))));
  t.equal(receipts(env).length, RECEIPT_LIMIT);
  t.equal(both.filter((r) => r.json.code === "held_for_commissioner").length, 1);
  t.equal(both.filter((r) => r.json.code === "receipt_limit" && r.json.recorded === false).length, 2);
});

// ── commissioner entry keeps the league's limits ───────────────────────────────────────────────────────────────────
const NOW_S = () => Math.floor(Date.now() / 1000);
const entries = (env) => {
  try { return env.UPS_MFL_DB.raw.prepare("SELECT value FROM ups_settings WHERE key LIKE 'contract_entry:%' ORDER BY rowid").all().map((r) => JSON.parse(r.value)); }
  catch (_) { return []; }
};
function insertRows(env, table, n, over) {
  const raw = env.UPS_MFL_DB.raw;
  const cols = raw.prepare(`PRAGMA table_info(${table})`).all().filter((c) => !c.pk);
  for (let i = 0; i < n; i++) {
    const row = {};
    for (const c of cols) if (c.notnull && c.dflt_value === null) row[c.name] = /INT|REAL|NUM/i.test(c.type) ? i : `x${i}`;
    Object.assign(row, { league_id: "74598", season: "2026", franchise_id: "0003", dry_run: 0 }, over || {});
    const have = Object.keys(row).filter((k) => cols.some((c) => c.name === k));
    raw.prepare(`INSERT INTO ${table} (${have.join(",")}) VALUES (${have.map(() => "?").join(",")})`).run(...have.map((k) => row[k]));
  }
}
const windowOpen = (env, open) => {
  env.UPS_MFL_DB.raw.exec("CREATE TABLE IF NOT EXISTS league_events (nfl_season TEXT, event TEXT, date TEXT)");
  env.UPS_MFL_DB.raw.prepare("INSERT INTO league_events (nfl_season, event, date) VALUES ('2026', 'ups_contract_deadline', ?)").run(open ? "2099-09-06" : "2020-09-06");
};
const enter = (env, kind, who, over) => { const [path, extra] = KINDS[kind]; return send(env, path, who, body({ ...extra, ...over })); };
const A = "&MFL_USER_ID=tok-A", KEY = `&APIKEY=${ADMIN_KEY}`;
const OVERRIDE = (rule) => ({ commish_limit_override: rule, commish_override_reason: "league vote, recorded in the minutes" });
// Refused (with or without deadline relief, session or key), then allowed only by naming the rule with a reason, on record.
async function limitHolds(label, kind, rule, arrange, over) {
  for (const [who, q] of [["session", A], ["key", KEY]]) {
    for (const flags of [{}, { commish_override_flag: 1 }, { commish_override_flag: 1, override_tag_deadline: 1 },
      { commish_override_flag: 1, commish_limit_override: rule }, { commish_override_flag: 1, commish_override_reason: "no rule named here" }, { ...OVERRIDE("some_other_rule"), commish_override_flag: 1 }]) {
      const { env, mfl } = fresh(); arrange(env, mfl);
      const r = await enter(env, kind, q, { ...over, ...flags });
      t.ok(r.status >= 400, `${label} ${who} ${JSON.stringify(flags)}: ${r.status} ${r.text.slice(0, 250)}`);
      t.equal(mfl.writes("salaries").length, 0, `${label} ${who}: nothing sent to MFL`);
      t.equal(entries(env).length, 0, `${label} ${who}: nothing recorded as passed over`);
    }
    const { env, mfl } = fresh(); arrange(env, mfl);
    const r = await enter(env, kind, q, { ...over, commish_override_flag: 1, ...OVERRIDE(rule) });
    t.equal(r.status, 200, `${label} ${who} override: ${r.status} ${r.text.slice(0, 300)}`);
    t.ok(mfl.writes("salaries").length >= 1, `${label} ${who} override: written`);
    const kept = entries(env);
    t.equal(kept.length, 1, `${label} ${who}: recorded`);
    t.ok(kept[0].waived.some((w) => w.rule === rule && w.by === "limit_override"), `${label}: ${JSON.stringify(kept[0].waived)}`);
    t.equal(kept[0].reason, OVERRIDE(rule).commish_override_reason); t.equal(kept[0].player_id, "15000");
  }
}

test("Mid-Year Multi season limit: deadline relief and the key don't pass it; a named, reasoned override does", async () => {
  await limitHolds("mym cap", "mym", "mym_season_cap", (env) => insertRows(env, "ups_mym_submissions", 4));
});
// What can't be read can't be passed: no flag, override, key or session. The owner's saved request keeps its time, and
// the same entry goes through (with the late-entry flag) once the history reads again.
const EVERY_RULE = "mym_count_unreadable,mym_window_unreadable,mym_acquisition_unreadable,extension_window_unreadable,guard_error,mym_season_cap,mym_window_closed,reacquisition_cooldown,extension_window_not_open,extension_deadline,mym_not_checked,extension_not_checked";
async function neverPasses(label, kind, rule, arrange, heal) {
  for (const [who, q] of [["session", A], ["key", KEY]]) {
    for (const flags of [{}, { commish_override_flag: 1 }, { commish_override_flag: 1, override_tag_deadline: 1 }, { commish_override_flag: 1, ...OVERRIDE(rule) }, { commish_override_flag: 1, ...OVERRIDE(EVERY_RULE) }]) {
      const { env, mfl } = fresh();
      const held = await enter(env, kind, "&MFL_USER_ID=tok-O", {});
      t.equal(held.json.code, "held_for_commissioner", held.text.slice(0, 200));
      const kept = JSON.stringify(receipts(env));
      arrange(env, mfl);
      const r = await enter(env, kind, q, flags);
      t.ok(r.status >= 400, `${label} ${who} ${JSON.stringify(flags).slice(0, 120)}: ${r.status} ${r.text.slice(0, 250)}`);
      const d = r.json.details || {};
      t.ok(d.rule === rule || d.code === rule, `${label}: ${r.text.slice(0, 250)}`);
      t.match(String(d.record_note || d.reason), /stays? on record/, label);
      t.equal(mfl.writes("salaries").length, 0, `${label} ${who}: nothing sent to MFL`);
      t.equal(entries(env).length, 0); t.equal(JSON.stringify(receipts(env)), kept, `${label}: the request and its time are untouched`);
      if (heal) {
        heal(env, mfl);
        const ok = await enter(env, kind, q, { commish_override_flag: 1 });
        t.equal(ok.status, 200, `${label} ${who} after recovery: ${ok.status} ${ok.text.slice(0, 300)}`);
        t.equal(JSON.stringify(receipts(env)), kept);
      }
    }
  }
}
const noLog = (_env, mfl) => { mfl.st.exportFail = { transactions: 500 }; };
const logBack = (_env, mfl) => { mfl.st.exportFail = null; };
const addHistory = (env) => env.UPS_MFL_DB.raw.exec("CREATE TABLE ups_add_events (season TEXT, league_id TEXT, player_id TEXT, franchise_id TEXT, acquired_at_unix INTEGER, source TEXT)");

test("an unreadable Mid-Year Multi count refuses everyone, whatever the entry names", async () => {
  await neverPasses("mym count", "mym", "mym_count_unreadable",
    (env) => env.UPS_MFL_DB.raw.exec("ALTER TABLE ups_mym_submissions RENAME COLUMN franchise_id TO fid_gone"),
    (env) => env.UPS_MFL_DB.raw.exec("ALTER TABLE ups_mym_submissions RENAME COLUMN fid_gone TO franchise_id"));
});
test("an unreadable transaction history refuses a Mid-Year Multi for everyone, with or without database add history", async () => {
  await neverPasses("mym, no add history", "mym", "mym_window_unreadable", noLog, logBack);
  // the guard's own stand-in finds no add and would let it through (#1567): refused here all the same
  await neverPasses("mym, add history finds nothing", "mym", "mym_acquisition_unreadable", (env, mfl) => { noLog(env, mfl); addHistory(env); }, logBack);
  // a history row for this player whose time can't be read
  await neverPasses("mym, unreadable row", "mym", "mym_window_unreadable",
    (_env, mfl) => { mfl.st.transactions = [{ type: "FREE_AGENT", franchise: "0003", transaction: "15000,|", timestamp: "" }]; },
    (_env, mfl) => { mfl.st.transactions = []; });
});
test("an unreadable transaction history refuses an extension for everyone", async () => {
  await neverPasses("extension", "extension", "ACQUISITION_UNRESOLVED", noLog, logBack);
  await neverPasses("extension, unreadable row", "extension", "ACQUISITION_UNRESOLVED",
    (_env, mfl) => { mfl.st.transactions = [{ type: "FREE_AGENT", franchise: "0003", transaction: "15000,|", timestamp: "abc" }]; },
    (_env, mfl) => { mfl.st.transactions = []; });
});

test("the reacquisition cooldown is not a deadline", async () => {
  await limitHolds("cooldown", "mym", "reacquisition_cooldown", (env, mfl) => { mfl.st.transactions = [
    { type: "FREE_AGENT", franchise: "0003", transaction: "|15000,", timestamp: String(NOW_S() - 3600) },
    { type: "FREE_AGENT", franchise: "0003", transaction: "15000,|", timestamp: String(NOW_S() - 1800) }]; });
});
test("restructure season limit holds the same way", async () => {
  await limitHolds("restructure cap", "restructure", "cap_reached", (env) => { windowOpen(env, true); insertRows(env, "ups_restructure_submissions", 3); });
});
test("the five-loaded-contracts limit holds the same way, and an unreadable roster counts as not passed", async () => {
  const loaded = (n) => (env, mfl) => { windowOpen(env, true);
    mfl.st.rosters["0003"] = [mfl.st.rosters["0003"][0], ...Array.from({ length: n }, (_, i) => ({ id: String(20000 + i), salary: 1000, contractYear: 2, contractStatus: "Vet-FAA-FL" }))]; };
  const asLoaded = { contract_status: "Vet-FAA-FL", contract_info: "CL 2|TCV 60K|AAV 30K|Y1-40K, Y2-20K", salary: 40000 };
  await limitHolds("loaded cap", "restructure", "loaded_cap", loaded(5), asLoaded);
  await limitHolds("loaded unreadable", "restructure", "loaded_cap_unreadable", (env, mfl) => { windowOpen(env, true); mfl.st.exportFail = { rosters: 500 }; }, asLoaded);
  const { env, mfl } = fresh(); loaded(4)(env, mfl);
  t.equal((await enter(env, "restructure", A, asLoaded)).status, 200, "a fifth loaded contract is allowed");
  t.equal(entries(env).length, 0, "nothing passed over, nothing recorded");
});
test("an extension window that hasn't opened is not a deadline", async () => {
  await limitHolds("too early", "extension", "extension_window_not_open", (env, mfl) => { mfl.st.transactions = [{ type: "FREE_AGENT", franchise: "0003", transaction: "15000,|", timestamp: String(NOW_S() - 86400) }]; });
});
test("deadline relief passes closed windows only when the entry carries it, and each use is on record", async () => {
  const late = (kind, arrange, rule) => [kind, arrange, rule];
  for (const [kind, arrange, rule] of [
    late("mym", (env, mfl) => { mfl.st.transactions = [{ type: "FREE_AGENT", franchise: "0003", transaction: "15000,|", timestamp: String(NOW_S() - 20 * 86400) }]; }, "mym_window_closed"),
    late("restructure", (env) => windowOpen(env, false), "window_closed"),
    late("extension", () => {}, "extension_deadline"), late("tag", () => {}, "tag_deadline"), late("untag", () => {}, "tag_deadline_untag")]) {
    for (const q of [A, KEY]) {
      const refused = fresh(); arrange(refused.env, refused.mfl);
      const r = await enter(refused.env, kind, q, {});
      t.ok(r.status >= 400, `${rule} without relief: ${r.status} ${r.text.slice(0, 200)}`);
      t.equal(refused.mfl.writes("salaries").length, 0, rule); t.equal(entries(refused.env).length, 0, rule);
      const ok = fresh(); arrange(ok.env, ok.mfl);
      const done = await enter(ok.env, kind, q, { commish_override_flag: 1 });
      t.equal(done.status, 200, `${rule} with relief: ${done.status} ${done.text.slice(0, 300)}`);
      t.deepEqual(entries(ok.env).flatMap((e) => e.waived.map((w) => `${w.rule}:${w.by}`)), [`${rule}:deadline_relief`], rule);
    }
  }
});

test("an entry that can't be recorded is not sent to MFL; the commissioner can read the record, owners can't", async () => {
  const { env, mfl } = fresh(); windowOpen(env, false);
  const real = env.UPS_MFL_DB.prepare.bind(env.UPS_MFL_DB);
  env.UPS_MFL_DB.prepare = (sql) => { if (/INSERT INTO ups_settings/.test(sql)) throw new Error("D1 write limit"); return real(sql); };
  const r = await enter(env, "restructure", A, { commish_override_flag: 1 });
  t.equal(r.status, 503, r.text.slice(0, 300)); t.equal(r.json.error, "OVERRIDE_NOT_RECORDED"); t.equal(mfl.writes("salaries").length, 0);
  env.UPS_MFL_DB.prepare = real;
  t.equal((await enter(env, "restructure", A, { commish_override_flag: 1 })).status, 200);
  const view = (q) => callWorker(env, "GET", `/admin/contract-submissions?L=74598&YEAR=2026${q}`);
  t.equal((await view(A)).json.commish_entries.length, 1);
  for (const q of ["", "&MFL_USER_ID=tok-O"]) t.ok(!(await view(q)).text.includes("commish_entries"), q);
});

test("a rehearsal records nothing and sends nothing, whatever it asks to pass over", async () => {
  const { env, mfl } = fresh(); insertRows(env, "ups_mym_submissions", 4);
  const r = await enter(env, "mym", A, { dry_run: 1, commish_override_flag: 1, ...OVERRIDE("mym_season_cap") });
  t.equal(r.status, 200, r.text.slice(0, 250)); t.equal(mfl.writes("salaries").length, 0); t.equal(entries(env).length, 0);
});

test("a revert restores a recorded contract even inside a pickup's closed window, and is itself recorded", async () => {
  const { env, mfl } = fresh(); bindSelf(env);
  mfl.st.transactions = [{ type: "FREE_AGENT", franchise: "0003", transaction: "15000,|", timestamp: String(NOW_S() - 86400) }];
  env.UPS_MFL_DB.raw.exec("CREATE TABLE IF NOT EXISTS ups_extension_submissions (id INTEGER PRIMARY KEY, season TEXT, player_id TEXT, player_name TEXT, position TEXT, franchise_id TEXT, source TEXT, prior_salary INTEGER, prior_contract_year INTEGER, prior_contract_status TEXT, prior_contract_info TEXT, new_salary INTEGER, new_contract_year INTEGER, new_contract_status TEXT, new_contract_info TEXT, dry_run INTEGER)");
  env.UPS_MFL_DB.raw.prepare("INSERT INTO ups_extension_submissions (id, season, player_id, player_name, position, franchise_id, prior_salary, prior_contract_year, prior_contract_status, prior_contract_info, new_salary, new_contract_year, new_contract_status, new_contract_info) VALUES (1,'2026','15000','Test','WR','0003',30000,2,'Vet-FAA',?,30000,3,'Vet-Ext1','CL 3|TCV 100K')").run(ORIG.contractInfo);
  const r = await callWorker(env, "POST", `/admin/contract-revert?L=74598&YEAR=2026&APIKEY=${ADMIN_KEY}`, { body: { season: "2026", league_id: "74598", reverts: [{ table: "ups_extension_submissions", id: 1 }] } });
  t.equal(r.status, 200, r.text.slice(0, 300));
  t.ok(mfl.writes("salaries").length >= 1, r.text.slice(0, 600));
  t.ok(entries(env).some((e) => e.waived.some((w) => w.rule === "extension_window_not_open" && w.by === "limit_override") && /revert/.test(e.reason)), JSON.stringify(entries(env)));
});

test("relief does not pass a window that can't be read, only one that closed", async () => {
  await limitHolds("restructure window unreadable", "restructure", "window_unreadable", (env) => env.UPS_MFL_DB.raw.exec("CREATE TABLE IF NOT EXISTS league_events (nfl_season TEXT, event TEXT, date TEXT)"));
});

test("how a request is labelled doesn't switch a limit off", async () => {
  // a restructure sent with a manual-update type, on either route
  for (const [path, extra] of [["/offer-restructure", { type: "MANUAL_CONTRACT_UPDATE", submission_kind: "restructure" }],
    ["/offer-restructure", { type: "MANUAL_CONTRACT_UPDATE", submission_kind: "" }], ["/commish-contract-update", { type: "MANUAL_CONTRACT_UPDATE", submission_kind: "restructure" }],
    ["/offer-restructure", { type: "MANUAL_CONTRACT_UPDATE", submission_kind: "untag", override_tag_deadline: 1 }]]) {
    const { env, mfl } = fresh(); windowOpen(env, true); insertRows(env, "ups_restructure_submissions", 3);
    const r = await send(env, path, A, body({ ...KINDS.restructure[1], ...extra }));
    t.ok(r.status >= 400, `${path} ${JSON.stringify(extra)}: ${r.status} ${r.text.slice(0, 250)}`);
    t.equal(r.json.details.rule, "cap_reached", r.text.slice(0, 250)); t.equal(mfl.writes("salaries").length, 0);
  }
  // a Mid-Year Multi sent under another kind, or with an extension / MYAC label
  for (const [path, extra] of [["/offer-mym", { type: "MYM", submission_kind: "tag" }], ["/offer-mym", { type: "MYM", submission_kind: "untag", override_tag_deadline: 1 }],
    ["/commish-contract-update", { type: "MANUAL_CONTRACT_UPDATE", submission_kind: "mym", source: "front-office-extension-submit", commish_override_flag: 1 }],
    ["/offer-mym", { type: "MYM", submission_kind: "extension" }],
    ["/offer-mym", { type: "MANUAL_CONTRACT_UPDATE", submission_kind: "extension", source: "front-office-extension-submit", contract_status: "Vet-MYM" }],
    ["/offer-mym", { type: "MANUAL_CONTRACT_UPDATE", submission_kind: "tag", contract_status: "Rookie-MYM", commish_override_flag: 1 }],
    ["/commish-contract-update", { type: "MANUAL_CONTRACT_UPDATE", submission_kind: "extension", contract_status: "Vet-MYM", commish_override_flag: 1 }],
    ["/commish-contract-update", { type: "MANUAL_CONTRACT_UPDATE", submission_kind: "myac", contract_status: "WW-MYM", commish_override_flag: 1 }]]) {
    const { env, mfl } = fresh(); insertRows(env, "ups_mym_submissions", 4);
    const r = await send(env, path, A, body({ ...extra }));
    t.ok(r.status >= 400, `${path} ${JSON.stringify(extra)}: ${r.status} ${r.text.slice(0, 250)}`);
    t.equal(r.json.details.rule, "mym_season_cap", r.text.slice(0, 250)); t.equal(mfl.writes("salaries").length, 0);
  }
  // extension terms sent as a tag or a MYAC still meet the extension window
  for (const submission_kind of ["tag", "myac"]) {
    const early = fresh();
    early.mfl.st.transactions = [{ type: "FREE_AGENT", franchise: "0003", transaction: "15000,|", timestamp: String(NOW_S() - 86400) }];
    const x = await send(early.env, "/commish-contract-update", A, body({ ...KINDS.extension[1], submission_kind, contract_status: "Vet-Ext2-FL", commish_override_flag: 1 }));
    t.equal(x.json && x.json.details && x.json.details.code, "EXTENSION_WINDOW_NOT_OPEN", `${submission_kind}: ${x.text.slice(0, 300)}`);
    t.equal(early.mfl.writes("salaries").length, 0);
  }
  // an extension calling itself an untag still meets its window
  const { env, mfl } = fresh();
  mfl.st.transactions = [{ type: "FREE_AGENT", franchise: "0003", transaction: "15000,|", timestamp: String(NOW_S() - 86400) }];
  const r = await enter(env, "extension", A, { submission_kind: "untag", source: "front-office-extension-submit", override_tag_deadline: 1 });
  t.equal(r.json && r.json.details && r.json.details.code, "EXTENSION_WINDOW_NOT_OPEN", r.text.slice(0, 300)); t.equal(mfl.writes("salaries").length, 0);
});

test("a revert may put back a Mid-Year Multi even with the season's four used", async () => {
  const { env, mfl } = fresh(); bindSelf(env); insertRows(env, "ups_mym_submissions", 4);
  env.UPS_MFL_DB.raw.exec("CREATE TABLE IF NOT EXISTS ups_extension_submissions (id INTEGER PRIMARY KEY, season TEXT, player_id TEXT, player_name TEXT, position TEXT, franchise_id TEXT, source TEXT, prior_salary INTEGER, prior_contract_year INTEGER, prior_contract_status TEXT, prior_contract_info TEXT, new_salary INTEGER, new_contract_year INTEGER, new_contract_status TEXT, new_contract_info TEXT, dry_run INTEGER)");
  env.UPS_MFL_DB.raw.prepare("INSERT INTO ups_extension_submissions (id, season, player_id, player_name, position, franchise_id, prior_salary, prior_contract_year, prior_contract_status, prior_contract_info, new_salary, new_contract_year, new_contract_status, new_contract_info) VALUES (1,'2026','15000','Test','WR','0003',30000,2,'Vet-MYM',?,30000,3,'Vet-Ext1','CL 3|TCV 100K')").run(ORIG.contractInfo);
  const r = await callWorker(env, "POST", `/admin/contract-revert?L=74598&YEAR=2026&APIKEY=${ADMIN_KEY}`, { body: { season: "2026", league_id: "74598", reverts: [{ table: "ups_extension_submissions", id: 1 }] } });
  t.equal(r.status, 200, r.text.slice(0, 300)); t.ok(mfl.writes("salaries").length >= 1, r.text.slice(0, 600));
  t.ok(entries(env).some((e) => e.waived.some((w) => w.rule === "mym_season_cap")), JSON.stringify(entries(env)));
});

test("a read re-runs no contract change, whoever asks", async () => {
  for (const path of ["/reconcile/extensions", "/api/trades/reconcile/extensions", "/refresh/after-trade", "/api/trades/refresh-after-trade"]) {
    for (const q of [A, KEY]) {
      const { env, mfl } = fresh(); bindSelf(env); const before = dbState(env); outbound = [];
      const r = await callWorker(env, "GET", `${path}?L=74598&YEAR=2026&reconcile_extensions=1&trade_id=2001${q}`);
      const off = /reconcile/.test(path);   // R1-C: reconcile is switched off for everyone
      t.equal(r.status, off ? 503 : 405, `${path} ${q}: ${r.status} ${r.text.slice(0, 200)}`); t.equal(r.json.code, off ? "temporarily_disabled" : "post_required");
      t.equal(env.__selfCalls.length, 0, path); t.equal(mfl.writes().length, 0); t.equal(sideEffects().length, 0); t.deepEqual(added(before, dbState(env)), []);
    }
  }
});

test("no path creates a Mid-Year Multi or an extension without its checks, whatever it names", async () => {
  const cases = [
    ["restructure → MYM", "/offer-restructure", { ...KINDS.restructure[1], contract_status: "Vet-MYM" }, "mym_not_checked"],
    ["restructure → extension", "/offer-restructure", { ...KINDS.restructure[1], contract_status: "Vet-Ext2" }, "extension_not_checked"],
    ["hand-written → MYM", "/commish-contract-update", { submission_kind: "manual", contract_status: "Vet-MYM" }, "mym_not_checked"],
    ["hand-written → extension", "/commish-contract-update", { submission_kind: "manual", contract_status: "Vet-Ext1" }, "extension_not_checked"],
    ["untag → MYM on an untagged contract", "/commish-contract-update", { ...KINDS.untag[1], contract_status: "WW-MYM", override_tag_deadline: 1 }, "mym_not_checked"],
    ["cleanup → MYM", "/commish-contract-update", { submission_kind: "stale_tag_cleanup", contract_status: "Vet-MYM" }, "mym_not_checked"],
  ];
  for (const [label, path, extra, rule] of cases) {
    for (const [who, q] of [["session", A], ["key", KEY]]) {
      for (const [world, arrange] of [["all readable", () => {}], ["history unreadable", noLog], ["contract unreadable", (_env, mfl) => { mfl.st.exportFail = { salaries: 500 }; }]]) {
        const { env, mfl } = fresh(); windowOpen(env, true); arrange(env, mfl);
        const r = await send(env, path, q, body({ ...extra, commish_override_flag: 1, ...OVERRIDE(EVERY_RULE) }));
        t.ok(r.status >= 400, `${label} ${who} ${world}: ${r.status} ${r.text.slice(0, 250)}`);
        if (world !== "history unreadable" || !/MYM$/.test(label)) t.equal(r.json.rule || (r.json.details || {}).rule, rule, `${label} ${world}: ${r.text.slice(0, 250)}`);
        t.equal(mfl.writes("salaries").length, 0, `${label} ${who} ${world}`); t.equal(entries(env).length, 0);
      }
    }
  }
  // a contract that already is one keeps its status through a restructure or a correction
  const keeps = fresh(); windowOpen(keeps.env, true); keeps.mfl.st.salaries[0].contractStatus = "Vet-MYM";
  t.equal((await enter(keeps.env, "restructure", A, { contract_status: "Vet-MYM" })).status, 200);
  // a tagged contract is no way round: untag, cleanup and hand-written changes are all refused
  for (const extra of [{ ...KINDS.untag[1], override_tag_deadline: 1 }, { submission_kind: "stale_tag_cleanup" }, { submission_kind: "" }]) {
    for (const [status, rule] of [["Vet-MYM", "mym_not_checked"], ["Vet-Ext2", "extension_not_checked"]]) {
      const tagged = fresh(); tagged.mfl.st.salaries[0].contractStatus = "TAG";
      const back = await send(tagged.env, "/commish-contract-update", A, body({ ...extra, contract_status: status }));
      t.equal(back.status, 409, `${JSON.stringify(extra).slice(0, 60)} ${status}: ${back.text.slice(0, 300)}`); t.equal(back.json.rule, rule);
      t.equal(tagged.mfl.writes("salaries").length, 0);
    }
  }
  const plain = fresh(); plain.mfl.st.salaries[0].contractStatus = "TAG";
  t.equal((await send(plain.env, "/commish-contract-update", A, body({ ...KINDS.untag[1], contract_status: "Vet-FAA", override_tag_deadline: 1 }))).status, 200, "an untag back to an ordinary contract still works");
});

test("a revert is refused too while the transaction history can't be read", async () => {
  for (const [priorStatus, said] of [["Vet-FAA", /extension window can't be confirmed/], ["Vet-MYM", /history could not be read|couldn't check when your team picked up/]]) {
    const { env, mfl } = fresh(); bindSelf(env); noLog(env, mfl);
    env.UPS_MFL_DB.raw.exec("CREATE TABLE IF NOT EXISTS ups_extension_submissions (id INTEGER PRIMARY KEY, season TEXT, player_id TEXT, player_name TEXT, position TEXT, franchise_id TEXT, source TEXT, prior_salary INTEGER, prior_contract_year INTEGER, prior_contract_status TEXT, prior_contract_info TEXT, new_salary INTEGER, new_contract_year INTEGER, new_contract_status TEXT, new_contract_info TEXT, dry_run INTEGER)");
    env.UPS_MFL_DB.raw.prepare("INSERT INTO ups_extension_submissions (id, season, player_id, player_name, position, franchise_id, prior_salary, prior_contract_year, prior_contract_status, prior_contract_info, new_salary, new_contract_year, new_contract_status, new_contract_info) VALUES (1,'2026','15000','Test','WR','0003',30000,2,?,?,30000,3,'Vet-Ext1','CL 3|TCV 100K')").run(priorStatus, ORIG.contractInfo);
    const r = await callWorker(env, "POST", `/admin/contract-revert?L=74598&YEAR=2026&APIKEY=${ADMIN_KEY}`, { body: { season: "2026", league_id: "74598", reverts: [{ table: "ups_extension_submissions", id: 1 }] } });
    t.equal(mfl.writes("salaries").length, 0, `${priorStatus}: ${r.text.slice(0, 600)}`);
    t.match(String(r.json.results[0].error), said, r.text.slice(0, 700)); t.equal(r.json.ok, false); t.equal(entries(env).length, 0);
  }
});

test("an extension sent to the MYM route with a manual type is judged as an extension", async () => {
  const sent = { ...KINDS.extension[1], type: "MANUAL_CONTRACT_UPDATE", contract_status: "Vet-Ext2" };
  // the four used Mid-Year Multis don't matter to it, and with the late-entry flag it is entered
  const { env, mfl } = fresh(); insertRows(env, "ups_mym_submissions", 4);
  const ok = await send(env, "/offer-mym", A, body({ ...sent, commish_override_flag: 1 }));
  t.equal(ok.status, 200, ok.text.slice(0, 300)); t.ok(mfl.writes("salaries").length >= 1);
  t.deepEqual(entries(env).flatMap((e) => e.waived.map((w) => w.rule)), ["extension_deadline"]);
  // and the extension's own deadline holds without it
  const late = fresh();
  const r = await send(late.env, "/offer-mym", A, body(sent));
  t.equal(r.json && r.json.details && r.json.details.code, "EXTENSION_DEADLINE_PASSED", r.text.slice(0, 300)); t.equal(late.mfl.writes("salaries").length, 0);
});

test("the three-team apply route finishes only an accepted, executed trade's own stored extensions", async () => {
  const F = await import("./fixtures/trade_3way_fixture.mjs");
  const reqs = [{ player_id: "15000", from_franchise_id: "0003", to_franchise_id: "0001" }];
  const send3 = (env, payload) => callWorker(env, "POST", `/admin/3way/apply-extensions?L=74598&YEAR=2026&APIKEY=${ADMIN_KEY}`, { body: { league_id: "74598", season: "2026", ...payload } });
  const cases = [
    ["no trade named", {}, { extension_requests: reqs }],
    ["a trade that doesn't exist", {}, { three_way_id: "nope", extension_requests: reqs }],
    ["not accepted by both", { team_b_state: "accepted", team_c_state: "pending" }, { three_way_id: F.TRADE_ID, extension_requests: reqs }],
    ["accepted but never executed", { team_b_state: "accepted", team_c_state: "accepted" }, { three_way_id: F.TRADE_ID, extension_requests: reqs }],
  ];
  for (const [label, over, payload] of cases) {
    const { env, mfl } = fresh();
    F.seedTrade(env, { ...over, extension_requests_json: JSON.stringify(reqs) });
    const r = await send3(env, payload);
    t.equal(r.status, 409, `${label}: ${r.status} ${r.text.slice(0, 250)}`); t.equal(r.json.code, "not_an_accepted_trade", label);
    t.equal(mfl.writes("salaries").length, 0, label);
  }
  const { makeLedger, EXEC } = await import("../worker/src/trade_execution.js");
  // The engine's own call holds the trade's lock (`postprocessing` with its token); nothing else can apply.
  const executedWorld = async (state) => {
    const w = tradeWorld();
    const stored = [EXT("14056", "0001", "0002")];
    F.seedTrade(w.env, { status: "executing", team_b_state: "accepted", team_c_state: "accepted", extension_requests_json: JSON.stringify(stored) });
    const ledger = makeLedger(w.env.UPS_MFL_DB), key = { leagueId: "74598", season: "2026", execKey: F.TRADE_ID };
    const got = await ledger.acquire(key, { kind: "three_way" });
    const mv = async (from, to, set) => t.equal(await ledger.move(key, { from, to, token: got.token, ...(set ? { set } : {}) }), true);
    if (state === "leg_2") { await mv(EXEC.EXECUTING, EXEC.NEEDS_REVIEW, { failed_step: "leg_2" }); return { ...w, stored, token: got.token }; }
    await mv(EXEC.EXECUTING, EXEC.MFL_EXECUTED); await mv(EXEC.MFL_EXECUTED, EXEC.POSTPROCESSING);
    if (state === "completed") await mv(EXEC.POSTPROCESSING, EXEC.COMPLETED);
    if (state === "needs_review") await mv(EXEC.POSTPROCESSING, EXEC.NEEDS_REVIEW, { failed_step: "extensions" });
    return { ...w, stored, token: got.token };
  };
  const ok = await executedWorld();
  const done = await send3(ok.env, { three_way_id: F.TRADE_ID, extension_requests: ok.stored, lock_token: ok.token });
  t.equal(done.status, 200, done.text.slice(0, 400)); t.ok(ok.mfl.writes("salaries").length >= 1, done.text.slice(0, 600));
  for (const [label, state, rows, token] of [["rows that aren't the stored ones", "", [EXT("15000", "0003", "0001")], true], ["altered terms", "", [{ ...EXT("14056", "0001", "0002"), new_TCV: 1 }], true],
    ["already completed", "completed", null, true], ["a later leg never landed", "leg_2", null, true], ["no lock token", "", null, false], ["a wrong lock token", "", null, "guess"], ["a trade waiting for review (not running)", "needs_review", null, true]]) {
    const w = await executedWorld(state);
    const r = await send3(w.env, { three_way_id: F.TRADE_ID, extension_requests: rows || w.stored, ...(token ? { lock_token: token === true ? w.token : token } : {}) });
    t.equal(r.status, 409, `${label}: ${r.status} ${r.text.slice(0, 250)}`); t.equal(r.json.code, "not_an_accepted_trade", label); t.equal(w.mfl.writes("salaries").length, 0, label);
  }
});

test("a hand-written change is on file before it reaches MFL", async () => {
  const { env, mfl } = fresh();
  const r = await send(env, "/commish-contract-update", A, body({ submission_kind: "manual" }));
  t.equal(r.status, 200, r.text.slice(0, 300)); t.ok(mfl.writes("salaries").length >= 1);
  t.deepEqual(entries(env).flatMap((e) => e.waived.map((w) => w.rule)), ["hand_written_change"]);
});

// ---------- R1-C: ONE league per contract request, bound to the caller's proof ----------
const sendQ = (env, path, query, payload) => callWorker(env, "POST", `${path}?${query}`, { body: payload });
const CONFLICTS = [
  ["address 74598, body leagueId 25625", "L=74598&YEAR=2026", { leagueId: "25625" }],
  ["address 74598, body L 99999", "L=74598&YEAR=2026", { L: "99999" }],
  ["address 74598, body league_id 25625", "L=74598&YEAR=2026", { league_id: "25625" }],
  ["no address L, body L 74598 vs LEAGUEID 25625", "YEAR=2026", { L: "74598", leagueId: undefined, LEAGUEID: "25625" }],
  ["no address L, body leagueId 74598 vs League_Id 25625", "YEAR=2026", { L: undefined, leagueId: "74598", League_Id: "25625" }],
];
const FOREIGN = [
  ["no address L, body leagueId 25625 only", "YEAR=2026", { L: undefined, leagueId: "25625" }],
  ["address and body all 25625", "L=25625&YEAR=2026", { L: "25625", leagueId: "25625" }],
];
const strip = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
test("R1-C league binding: an owner's request names ONE league (any alias, any case) or is refused before a receipt", async () => {
  for (const [name, [path, extra]] of Object.entries(KINDS)) {
    for (const [label, q, over] of [...CONFLICTS, ...FOREIGN]) {
      const { env, mfl } = fresh(); const before = dbState(env); outbound = [];
      const r = await sendQ(env, path, `${q}&MFL_USER_ID=tok-O`, strip(body({ ...extra, ...over })));
      t.ok([400, 403].includes(r.status), `${name} ${label}: ${r.status} ${r.text.slice(0, 160)}`);
      t.ok(["league_mismatch", "league_not_served"].includes(r.json.code), `${name} ${label}: ${r.json.code}`);
      t.deepEqual(added(before, dbState(env)), [], `${name} ${label}: no receipt, nothing saved`); t.equal(mfl.writes().length, 0); t.equal(sideEffects().length, 0);
    }
    // the same league under every alias, with or without the address L: one receipt, in that league
    for (const [label, q, over] of [["all aliases 74598", "L=74598&YEAR=2026", { L: "74598", leagueId: "74598", league_id: "74598" }], ["no address L, body leagueId 74598", "YEAR=2026", { L: undefined, leagueId: "74598" }]]) {
      const { env, mfl } = fresh();
      const r = await sendQ(env, path, `${q}&MFL_USER_ID=tok-O`, strip(body({ ...extra, ...over })));
      t.equal(r.status, 403, `${name} ${label}: ${r.text.slice(0, 160)}`); t.equal(r.json.code, "held_for_commissioner", `${name} ${label}`);
      const saved = receipts(env); t.equal(saved.length, 1, `${name} ${label}`); t.ok(saved[0].key.startsWith("contract_receipt:74598:2026:0003:15000:"), saved[0].key);
      t.equal(mfl.writes().length, 0);
    }
  }
});
test("R1-C league binding: the commissioner's session and the commissioner key are refused on conflicting leagues before any write", async () => {
  const [path, extra] = KINDS.extension;
  for (const [who, auth] of [["commissioner session", "&MFL_USER_ID=tok-A"], ["commissioner key", `&APIKEY=${ADMIN_KEY}`]]) {
    for (const [label, q, over] of CONFLICTS) {
      const { env, mfl } = fresh(); const before = dbState(env); outbound = [];
      const r = await sendQ(env, path, `${q}${auth}`, strip(body({ ...extra, ...over })));
      t.equal(r.status, 400, `${who} ${label}: ${r.status} ${r.text.slice(0, 160)}`); t.equal(r.json.code, "league_mismatch", `${who} ${label}`);
      t.deepEqual(added(before, dbState(env)), [], `${who} ${label}: nothing saved`); t.equal(mfl.writes().length, 0, `${who} ${label}: nothing sent to MFL`); t.equal(sideEffects().length, 0);
    }
  }
  // a session that isn't the key can't name another league at all; the key (the operator) may, but never with this league's stored credential
  for (const [label, q, over] of FOREIGN) {
    const { env, mfl } = fresh(); const before = dbState(env);
    const r = await sendQ(env, path, `${q}&MFL_USER_ID=tok-A`, strip(body({ ...extra, ...over })));
    t.equal(r.status, 403, `session ${label}: ${r.text.slice(0, 160)}`); t.equal(r.json.code, "league_not_served"); t.deepEqual(added(before, dbState(env)), []); t.equal(mfl.writes().length, 0);
    const k = fresh();
    await sendQ(k.env, path, `${q}&APIKEY=${ADMIN_KEY}`, strip(body({ ...extra, ...over })));
    t.equal(k.mfl.commishCookieWrites().length, 0, `key ${label}: the stored commissioner credential is never used for another league`);
  }
});

test("R1-C (round 32): a sign-in value is never stored, at any depth or inside a list", async () => {
  const [path, extra] = KINDS.extension;
  const { env, mfl } = fresh();
  const secretBits = { meta: { token: "SECRET-TOKEN-1", note: "keep me" }, credentials: { cookie: "SECRET-COOKIE-2" }, list: [{ session: "SECRET-SESSION-3", x: 1 }, { MFL_USER_ID: "SECRET-UID-4" }],
    deep: { a: { b: { apiKey: "SECRET-KEY-5", authorization: "Bearer SECRET-6" } } } };
  const r = await send(env, path, "&MFL_USER_ID=tok-O", body({ ...extra, ...secretBits }));
  t.equal(r.json.code, "held_for_commissioner", r.text.slice(0, 160));
  const raw = env.UPS_MFL_DB.raw.prepare("SELECT value FROM ups_settings WHERE key LIKE 'contract_receipt:%'").all().map((x) => x.value).join("\n");
  for (const bad of ["SECRET-TOKEN-1", "SECRET-COOKIE-2", "SECRET-SESSION-3", "SECRET-UID-4", "SECRET-KEY-5", "SECRET-6", "tok-O"]) t.ok(!raw.includes(bad), `${bad} is not stored`);
  t.ok(raw.includes("keep me"), "the rest of the request is kept"); t.equal(mfl.writes().length, 0);
});
test("R1-C (round 32): a league named in a list or nested anywhere counts; another league is refused before a receipt or write", async () => {
  const [path, extra] = KINDS.extension;
  const SHAPES = [["league: [25625]", { league: ["25625"] }], ["leagueId: [74598, 25625]", { leagueId: ["74598", "25625"] }], ["nested meta.league_id 25625", { meta: { league_id: "25625" } }],
    ["list of objects with L 25625", { items: [{ L: "25625" }] }]];
  for (const [label, over] of SHAPES) {
    for (const [who, auth, codes] of [["owner", "&MFL_USER_ID=tok-O", ["league_mismatch", "league_not_served"]], ["commissioner key", `&APIKEY=${ADMIN_KEY}`, ["league_mismatch"]]]) {
      const { env, mfl } = fresh(); const before = dbState(env); outbound = [];
      const r = await sendQ(env, path, `L=74598&YEAR=2026${auth}`, body({ ...extra, ...over }));
      t.ok([400, 403].includes(r.status) && codes.includes(r.json.code), `${who} ${label}: ${r.status} ${r.text.slice(0, 160)}`);
      t.deepEqual(added(before, dbState(env)), [], `${who} ${label}: nothing saved`); t.equal(mfl.writes().length, 0, `${who} ${label}`); t.equal(sideEffects().length, 0);
    }
  }
  // the same league in a list is fine: one receipt
  const { env } = fresh();
  const ok = await sendQ(env, path, "L=74598&YEAR=2026&MFL_USER_ID=tok-O", body({ ...extra, league: ["74598"] }));
  t.equal(ok.json.code, "held_for_commissioner", ok.text.slice(0, 160)); t.equal(receipts(env).length, 1);
});

// ---------- the 1st-round rookie option (canon §A1/§C6) ----------
// Both desktop pages send it as a MANUAL_CONTRACT_UPDATE with no kind of its own. Until this was fixed, an owner's
// request was refused with "commissioner-only" and NOTHING recorded, while a tag, MYAC or extension got a receipt.
// The payloads come from the pages' own submit code, run here in a sandbox: what the pages send is what is checked.
const pageSource = (file, head) => {
  const src = fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  const at = src.indexOf(head);
  if (at < 0) throw new Error(`${file}: ${head} not found`);
  const indent = src.slice(src.lastIndexOf("\n", at) + 1, at);
  return src.slice(at, src.indexOf(`\n${indent}}\n`, at) + indent.length + 2);
};
const ROOKIE = { id: "15000", name: "Test Rookie", fid: "0003", franchise: "Gride", teamName: "Gride", position: "RB", positionGroup: "RB",
  salary: 15000, years: 1, type: "Rookie-Draft", rookieOptionEligible: true, rookieOptionExercised: false, rookieOptionClassSeason: 2025,
  rookieOptionDeadlineSeason: 2027, rookieOptionBaseSalary: 15000, rookieOptionYearSalary: 20000 };
async function rookieOptionPayloads() {
  const text = (v) => String(v == null ? "" : v).trim(), int = (v) => Number.parseInt(v, 10) || 0;
  // the same logic as the pages' K formatting (front_office.js fmtK without its "$", roster_workbench.js formatContractK); a copy, not their code
  const k = (v) => { const d = Math.round(Number(v) || 0); return d <= 0 ? "0K" : String(Math.round((d / 1000) * 10) / 10).replace(/\.0$/, "") + "K"; };
  const sent = {};
  const fo = vm.createContext({ window: { confirm: () => true }, console, safeInt: int, safeStr: text, fmtUSD: String, fmtK: (v) => `$${k(v)}`,
    LEAGUE_ID: "74598", SEASON: "2026", IS_DRY_RUN: false, EP_CONTRACT_UPDATE: () => "https://w/commish-contract-update", commishOverrideFor: () => false,
    flashToast: () => {}, loadRosterData: async () => {}, renderRosterTable: () => {}, closeSlideover: () => {},
    parseDraftSlotDetail: () => ({}), postContractUpdate: async (u, p) => { sent.desktop_front_office = p; } });
  vm.runInContext([pageSource("site/rosters/v2/front_office.js", "function rookieOptionStateForPlayer(p)"),
    pageSource("site/rosters/v2/front_office.js", "async function submitRookieOption(p)")].join("\n"), fo);
  await vm.runInContext(`submitRookieOption(${JSON.stringify(ROOKIE)})`, fo);
  const rw = vm.createContext({ window: { confirm: () => true }, console, safeInt: int, safeStr: text, formatContractK: k, money: String,
    inlineContractInfoText: String, state: { ctx: { leagueId: "74598", year: "2026" } }, viewerCanManageAnyRoster: () => false, isOwnRosterPlayer: () => true,
    resolveWorkerContractUpdateEndpoint: () => "https://w/commish-contract-update", setFlash: () => {}, closePlayerActionModal: () => {}, renderTeams: () => {},
    persistState: () => {}, refreshData: async () => {}, summarizeError: (e) => e.message,
    postContractUpdate: async (u, p) => { sent.older_roster_page = p; return {}; } });
  const RW = "site/rosters/roster_workbench.js";
  vm.runInContext(["function rookieOptionStateForPlayer(player)", "function buildRookieOptionInfoToken(optionState, exercised)",
    "function buildRookieOptionContractPayload(player)", "function submitRookieOptionUpdate(player)"].map((h) => pageSource(RW, h)).join("\n"), rw);
  await vm.runInContext(`submitRookieOptionUpdate(${JSON.stringify(ROOKIE)})`, rw);
  return sent;
}

test("rookie option: what both desktop pages send is a rookie option with no kind of its own", async () => {
  const sent = await rookieOptionPayloads();
  t.deepEqual(Object.keys(sent).sort(), ["desktop_front_office", "older_roster_page"]);
  for (const [page, p] of Object.entries(sent)) {
    t.equal(p.type, "MANUAL_CONTRACT_UPDATE", page); t.equal(p.submission_kind, undefined, page);
    t.match(p.source, /rookie-option-submit$/, page); t.match(p.contract_status, /^R-?OPT$/, page); t.equal(p.player_id, "15000", page);
  }
});

test("rookie option: the owner's request, as each page sends it (JSON and the form resend), is held with its time; nothing else is written", async () => {
  for (const [page, payload] of Object.entries(await rookieOptionPayloads())) {
    for (const asForm of [false, true]) {
      const { env, mfl } = fresh();
      const before = dbState(env);
      outbound = [];
      const r = await send(env, "/commish-contract-update", "&MFL_USER_ID=tok-O", payload, undefined, asForm);
      const label = `${page} ${asForm ? "form" : "json"}`;
      t.equal(r.status, 403, `${label}: ${r.text.slice(0, 200)}`);
      t.equal(r.json.code, "held_for_commissioner", `${label}: ${r.text.slice(0, 200)}`);
      t.equal(r.json.recorded, true, label); t.match(r.json.message, /^Received .* ET\./, label);
      const saved = receipts(env);
      t.equal(saved.length, 1, label); t.equal(saved[0].kind, "rookie_option", label); t.equal(saved[0].received_at_utc, r.json.received_at_utc, label);
      t.equal(saved[0].franchise_id, "0003", label); t.equal(saved[0].player_id, "15000", label);
      t.equal(saved[0].terms.contract_info, payload.contract_info, `${label}: the terms asked for are kept`);
      t.equal(added(before, dbState(env)).length, 1, `${label}: the receipt is the only row`);
      t.equal(mfl.writes().length, 0, label); t.equal(sideEffects().length, 0, `${label}: ${JSON.stringify(sideEffects())}`);
    }
  }
});

test("rookie option: one click, its form resend and a later click of the same request are ONE receipt with the first time; a changed request is its own", async () => {
  for (const [page, payload] of Object.entries(await rookieOptionPayloads())) {
    const { env, mfl } = fresh();
    const first = await send(env, "/commish-contract-update", "&MFL_USER_ID=tok-O", payload);
    const resend = await send(env, "/commish-contract-update", "&MFL_USER_ID=tok-O", payload, undefined, true);
    await new Promise((r) => setTimeout(r, 15));
    const later = await send(env, "/commish-contract-update", "&MFL_USER_ID=tok-O", { ...payload, submitted_at_utc: new Date().toISOString() });
    for (const [label, r] of [["first", first], ["form resend", resend], ["later click", later]]) {
      t.equal(r.json.code, "held_for_commissioner", `${page} ${label}: ${r.text.slice(0, 160)}`);
      t.equal(r.json.received_at_utc, first.json.received_at_utc, `${page} ${label}: keeps the first time`);
    }
    t.equal(receipts(env).length, 1, `${page}: one receipt`);
    const changed = await send(env, "/commish-contract-update", "&MFL_USER_ID=tok-O", { ...payload, contract_info: `${payload.contract_info} ` + "changed" });
    t.notEqual(changed.json.received_at_utc, first.json.received_at_utc, page);
    t.equal(receipts(env).length, 2, `${page}: a changed request is its own receipt`);
    t.equal(receipts(env)[0].received_at_utc, first.json.received_at_utc, `${page}: the first receipt is untouched`);
    t.equal(mfl.writes().length, 0, page);
  }
});

test("rookie option: a page that names the kind is held the same way; a rehearsal, another owner and other kinds are not", async () => {
  const held = [{ submission_kind: "rookie_option", contract_status: "ROPT" }, { submission_kind: "ROOKIE_OPTION" }, { source: "front-office-rookie-option-submit" }, { contract_status: "R-OPT" }];
  for (const extra of held) {
    const { env } = fresh();
    const r = await send(env, "/commish-contract-update", "&MFL_USER_ID=tok-O", body(extra));
    t.equal(r.json.code, "held_for_commissioner", `${JSON.stringify(extra)}: ${r.text.slice(0, 160)}`); t.equal(receipts(env)[0].kind, "rookie_option");
  }
  const refused = [
    ["a rehearsal", "&MFL_USER_ID=tok-O", { source: "front-office-v2-rookie-option-submit", contract_status: "ROPT", dry_run: 1 }],
    ["a hand-written change carrying the status", "&MFL_USER_ID=tok-O", { submission_kind: "manual", contract_status: "ROPT" }],
    ["a cleanup carrying the source", "&MFL_USER_ID=tok-O", { submission_kind: "stale_tag_cleanup", source: "front-office-rookie-option-submit" }],
    ["a status that only contains the letters", "&MFL_USER_ID=tok-O", { contract_status: "Vet-ROPT-X" }],
  ];
  for (const [label, who, extra] of refused) {
    const { env, mfl } = fresh(); const before = dbState(env);
    const r = await send(env, "/commish-contract-update", who, body(extra));
    t.equal(r.status, 403, `${label}: ${r.text.slice(0, 160)}`); t.equal(r.json.code, "commissioner_only", label);
    t.deepEqual(added(before, dbState(env)), [], `${label}: nothing recorded`); t.equal(mfl.writes().length, 0, label);
  }
  // another owner's request for this team's player: refused before anything is read or written
  const { env, mfl } = fresh(); const before = dbState(env);
  const r = await send(env, "/commish-contract-update", "&MFL_USER_ID=tok-B", body({ source: "front-office-v2-rookie-option-submit", contract_status: "ROPT" }));
  t.ok([401, 403].includes(r.status), r.text.slice(0, 160)); t.notEqual(r.json.code, "held_for_commissioner");
  t.deepEqual(added(before, dbState(env)), []); t.equal(mfl.writes().length, 0);
});

test("rookie option: the commissioner's entry is unchanged — still a hand-written change, on file before MFL", async () => {
  const { env, mfl } = fresh();
  const r = await send(env, "/commish-contract-update", A, body({ source: "front-office-v2-rookie-option-submit", contract_status: "ROPT" }));
  t.equal(r.status, 200, r.text.slice(0, 300)); t.ok(mfl.writes("salaries").length >= 1);
  t.deepEqual(entries(env).flatMap((e) => e.waived.map((w) => w.rule)), ["hand_written_change"]);
  t.equal(receipts(env).length, 0, "the commissioner gets no receipt");
});

await run("contract_containment");
