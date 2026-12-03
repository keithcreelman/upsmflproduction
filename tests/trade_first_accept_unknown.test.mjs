// An accept that may have reached MFL is never released automatically (D-12). Notes above the first test.
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, bindSelf, quiet, ADMIN_KEY } from "./fixtures/worker_harness.mjs";
import * as F from "./fixtures/trade_3way_fixture.mjs";
await import("./fixtures/register_md_loader.mjs");
const { handle3WayButton, execute3Way } = await import("../worker/src/trade_3way.js");

const restore = quiet();
const Q = "L=74598&YEAR=2026";
const clone = (o) => JSON.parse(JSON.stringify(o));
const player = (pid, salary = 5000) => ({ asset_id: `P_${pid}`, type: "PLAYER", player_id: String(pid), player_name: `P${pid}`, salary, taxi: false, contract_info: "" });
const LIVE = () => [{ id: "14056", salary: "5000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: "CL 1|TCV 5K|AAV 5K|Y1-5K" }, { id: "13100", salary: "5000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: "CL 1|TCV 5K|AAV 5K|Y1-5K" }];   // 13100 is the OTHER leg's incidental roster player (not itself under test) -- a resolvable, flat, non-loaded contract keeps loaded_contracts "ok" instead of "unavailable" now that a fully blank contract anywhere on a participating roster refuses the whole compliance calc (2026-09-28 review)
const EXT = () => [{
  player_id: "14056", player_name: "P14056", from_franchise_id: "0001", to_franchise_id: "0002", extension_term: "2YR", option_key: "2YR|NONE",
  new_contract_status: "Vet-Ext2", new_TCV: 55000, new_aav_future: 25000, new_contract_length: 3, preview_contract_info_string: "CL 3| TCV 55K| AAV 5K, 25K| Y1-5K, Y2-25K, Y3-25K",
}];
const payloadOf = (o) => {
  o = o || {};
  return {
    schema_version: 1, source: "test", league_id: "74598", season: "2026",
    teams: [{ role: "left", franchise_id: "0001", selected_assets: [player(14056)], traded_salary_adjustment_k: o.capK || 0, traded_salary_adjustment_dollars: (o.capK || 0) * 1000 },
      { role: "right", franchise_id: "0002", selected_assets: [player(13100)], traded_salary_adjustment_k: 0, traded_salary_adjustment_dollars: 0 }],
    extension_requests: o.ext || [], ui: { left_team_id: "0001", right_team_id: "0002" }, validation: { status: "ready" },
  };
};
function fresh(o) { const env = makeWorkerEnv(); const mfl = makeMfl({ tokens: { "tok-H": "0012" } }); mfl.install(); mfl.st.salaries = LIVE(); void o; return { env, mfl }; }
async function sendOffer(env, mfl, payload) {
  const r = await callWorker(env, "POST", `/api/trades/proposals?${Q}&MFL_USER_ID=tok-B`, { body: { league_id: "74598", season: "2026", from_franchise_id: "0001", to_franchise_id: "0002", message: "", payload } });
  t.ok(r.status < 300, `offer sent ${r.status} ${r.text.slice(0, 160)}`);
  mfl.__offer = { ...mfl.st.pending[mfl.st.pending.length - 1] };   // what MFL was sent (its ledger will list exactly this)
  return mfl.st.pending[mfl.st.pending.length - 1].trade_id;
}
const accept = (env, id) => callWorker(env, "POST", `/api/trades/proposals/action?${Q}&MFL_USER_ID=tok-C`, { body: { action: "ACCEPT", trade_id: id, league_id: "74598", franchise_id: "0002", year: "2026", message: "" } });
const acceptCount = (mfl) => mfl.st.done.filter((d) => d.response === "accept").length;
const led = (env, key) => env.UPS_MFL_DB.raw.prepare("SELECT * FROM ups_trade_executions WHERE exec_key=?").get(String(key));
const admin = (env, method, route, body) => callWorker(env, method, `${route}${route.includes("?") ? "&" : "?"}${Q}&APIKEY=${ADMIN_KEY}`, body === undefined ? {} : { body });
// MFL's ledger entry for the swap 14056 ⇄ 13100 (what `transactions` shows once MFL really executed it)
const tradeTx = (mfl) => { const o = mfl.__offer; mfl.st.transactions = [{ type: "TRADE", franchise: o.offeringteam, franchise1_gave_up: o.will_give_up, franchise2: o.offeredto, franchise2_gave_up: o.will_receive, timestamp: String(Math.floor(Date.now() / 1000)) }]; };
// Wrap the stubbed network so a test can act at the exact moment MFL executes the trade.
function onMflAccept(fn) {
  const inner = globalThis.fetch;
  globalThis.fetch = async (u, i) => {
    const key = String(u) + " " + String((i && i.body) || "");
    const res = await inner(u, i);
    if (/TYPE=tradeResponse/.test(key) && /RESPONSE=accept/i.test(key)) await fn();
    return res;
  };
}


// roster between legs, so make an accepted trade move the players it names (exactly what MFL does).
function movePlayersOnAccept(mfl) {
  const inner = globalThis.fetch;
  globalThis.fetch = async (u, i) => {
    const k = String(u) + " " + String((i && i.body) || "");
    let offer = null;
    if (/TYPE=tradeResponse/.test(k) && /RESPONSE=accept/i.test(k)) { const id = (/TRADE_ID=(\d+)/.exec(k) || [])[1]; offer = mfl.st.pending.find((p) => p.trade_id === id) || null; }
    const res = await inner(u, i);
    if (offer && res.ok && mfl.st.done.some((d) => d.trade_id === offer.trade_id)) {
      const move = (csv, from, to) => { for (const pid of String(csv).split(",").map((x) => x.replace(/\D/g, "")).filter((x) => x.length >= 4)) {
        const src = mfl.st.rosters[from] || []; const idx = src.findIndex((p) => String(typeof p === "object" ? p.id : p) === pid);
        if (idx >= 0) { const [p] = src.splice(idx, 1); (mfl.st.rosters[to] = mfl.st.rosters[to] || []).push(p); } } };
      move(offer.will_give_up, offer.offeringteam, offer.offeredto); move(offer.will_receive, offer.offeredto, offer.offeringteam);
    }
    return res;
  };
}
function threeWay(o) {
  o = o || {};
  const env = makeWorkerEnv({ TRADE_3WAY_EXECUTE: "1" }); const mfl = makeMfl({ tokens: { "tok-H": "0012" } }); mfl.install(); movePlayersOnAccept(mfl); bindSelf(env);
  for (const [fid, d] of [["0008", DISCORD.A], ["0001", DISCORD.B], ["0012", DISCORD.C]]) env.UPS_MFL_DB.raw.prepare("INSERT INTO discord_owners VALUES (?,?,?)").run(fid, "Y", d);
  const legs = [{ from: "0008", to: "0001", asset_tokens: ["P_16614"], cap_k: 0 }, { from: "0001", to: "0012", asset_tokens: ["P_16181"], cap_k: 0 }, { from: "0012", to: "0008", asset_tokens: ["P_16650"], cap_k: 0 }];
  const ext3 = [{ player_id: "16614", player_name: "P16614", from_franchise_id: "0008", to_franchise_id: "0001", applies_to_acquirer: true, option_key: "2YR|NONE", extension_term: "2YR", loaded_indicator: "NONE",
    new_contract_status: "Vet-Ext2", new_contract_length: 3, new_TCV: 55000, new_aav_future: 25000, preview_contract_info_string: "CL 3| TCV 55K| AAV 5K, 25K| Y1-5K, Y2-25K, Y3-25K" }];
  F.seedTrade(env, { legs_json: JSON.stringify(legs), status: "executing", team_b_state: "accepted", team_c_state: "accepted", ...(o.ext ? { extension_requests_json: JSON.stringify(ext3) } : {}) });
  mfl.st.rosters = { "0008": [{ id: "16614", salary: 5000 }], "0001": [{ id: "16181", salary: 5000 }], "0012": [{ id: "16650", salary: 5000 }] };
  mfl.st.salaries = [{ id: "16614", salary: "5000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: "CL 1|TCV 5K|AAV 5K|Y1-5K" }, { id: "16181", salary: "5000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: "CL 1|TCV 5K|AAV 5K|Y1-5K" }, { id: "16650", salary: "5000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: "CL 1|TCV 5K|AAV 5K|Y1-5K" }];   // 16181/16650 are the OTHER two legs' incidental roster players -- resolvable, flat contracts, same reason as LIVE() above
  return { env, mfl };
}
const tradesDone = (mfl) => mfl.st.done.filter((d) => d.response === "accept").length;
const DISCORD = F.DISCORD;
const rows = (mfl) => mfl.st.salaryAdjustments.length;
const ext = (mfl) => mfl.st.salaries.find((r) => r.id === "14056");

// AN ACCEPT THAT MAY HAVE REACHED MFL IS NEVER RELEASED AUTOMATICALLY (D-12, "R-4").
// Once the lock is taken and the import was or may have been sent, a lost response, a timeout, a 5xx or lagging/omitting exports leave the execution
// UNKNOWN (`executing`). Absence from an export is not proof of non-execution. Only MFL's own explicit refusal (an error payload on a normal, non-5xx
// answer) releases the lock. Owners repeating the accept cause no second MFL submission; the admin reconcile may confirm an execution, never clear one.
// The REAL worker on real SQLite, MFL stubbed at the edge.   node tests/trade_first_accept_unknown.test.mjs
const W = (mfl, type) => mfl.writes(type).length;
const act = (env, id, action, fid, tok) => callWorker(env, "POST", `/api/trades/proposals/action?${Q}&MFL_USER_ID=${tok}`, { body: { action, trade_id: id, league_id: "74598", franchise_id: fid, year: "2026", message: "" } });
const setAge = (env, id, ageMs) => env.UPS_MFL_DB.raw.prepare("UPDATE ups_trade_executions SET updated_at_utc=? WHERE exec_key=?").run(new Date(Date.now() - ageMs).toISOString(), String(id));
const snap = (env, id) => JSON.stringify(led(env, id));
// MFL executes the accept; the exports then LAG: the transactions list does not show it, and (optionally) the pending list still shows the offer
function exportsLag(mfl, { stillPending }) { onMflAccept(() => { if (stillPending) mfl.st.pending.push({ ...mfl.__offer }); }); }

const LOST = [["a timeout (network reset)", "timeout"], ["a 504 gateway answer", "504"], ["a 502 answer", "502"]];
test("MFL executes but the answer is lost, and BOTH exports lag (offer still listed, trade not in the transactions): the record stays unknown, never not_executed", async () => {
  for (const [label, how] of LOST) {
    const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ capK: 2 }));
    mfl.st.loseResponseNext = how; exportsLag(mfl, { stillPending: true });
    const r = await accept(env, id);
    t.equal(r.status, 503, `${label}: ${r.text.slice(0, 160)}`); t.equal(r.json.code, "execution_unconfirmed", label); t.equal(r.json.execution_state, "executing", label);
    t.equal(acceptCount(mfl), 1, `${label}: MFL executed it once`); t.equal(led(env, id).state, "executing", `${label}: the record is unknown, not released`);
    t.equal(W(mfl, "salaryAdj"), 0, `${label}: no post-processing before MFL is confirmed`);
  }
});

test("both exports omit the executed trade (not listed as pending, not in the transactions): still unknown, nothing that allows a resend", async () => {
  for (const [label, how] of LOST) {
    const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf());
    mfl.st.loseResponseNext = how;                                  // the offer is no longer pending at MFL (it executed) and the transactions export lags
    const r = await accept(env, id);
    t.equal(r.status, 503, label); t.equal(led(env, id).state, "executing", label);
    const rec = await admin(env, "POST", "/admin/trade/reconcile-execution", { id });
    t.equal(rec.status, 409, `${label}: ${rec.text.slice(0, 160)}`); t.equal(rec.json.code, "still_ambiguous"); t.equal(led(env, id).state, "executing", `${label}: reconcile changed nothing`);
    t.equal(acceptCount(mfl), 1);
  }
});

test("a 500 answer with an error body and a 503 answer count as 'may have reached MFL': the record stays unknown", async () => {
  { const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf());
    mfl.st.failNext = { type: "tradeResponse", status: 500 };         // MFL answered 500 with an error body: could be after it executed
    const r = await accept(env, id); t.equal(r.status, 503, r.text.slice(0, 160)); t.equal(r.json.code, "execution_unconfirmed"); t.equal(led(env, id).state, "executing"); }
  { const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf());
    mfl.st.failNext = { type: "tradeResponse", status: 503, message: "" };
    const r = await accept(env, id); t.equal(r.status, 503); t.equal(led(env, id).state, "executing"); }
});

// MFL executes the accept, then the worker is handed this answer instead of MFL's own (an empty 200, an HTML page, ...)
function answerWith(body, status = 200) { const inner = globalThis.fetch; globalThis.fetch = async (u, i) => { const key = String(u) + " " + String((i && i.body) || ""); const res = await inner(u, i); if (/TYPE=tradeResponse/.test(key) && /RESPONSE=accept/i.test(key) && !(res.status >= 300 && res.status < 400)) return new Response(status === 204 ? null : body, { status, headers: { "content-type": "text/html" } }); return res; }; }
test("an HTTP-ok answer that does not carry MFL's own status OK (empty body, 204, an HTML page, even one that says OK, JSON without a status) does NOT prove the trade executed: unknown, no post-processing", async () => {
  for (const [label, body, status] of [["an empty 200", "", 200], ["an empty 204", "", 204], ["an HTML page", "<html><body>Welcome to MyFantasyLeague</body></html>", 200], ["an HTML page that merely says OK", "<html><body>OK</body></html>", 200], ["JSON without a status", "{\"tradeResponse\":{\"response\":\"accept\"}}", 200]]) {
    const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ capK: 2, ext: EXT() }));
    answerWith(body, status);
    const r = await accept(env, id);
    t.equal(r.status, 503, `${label}: ${r.text.slice(0, 160)}`); t.equal(r.json.code, "execution_unconfirmed", label); t.equal(led(env, id).state, "executing", `${label}: unknown`);
    t.equal(W(mfl, "salaryAdj"), 0, `${label}: no cap money`); t.equal(W(mfl, "salaries"), 0, `${label}: no extension`); t.equal(acceptCount(mfl), 1);
    const again = await accept(env, id); t.equal(again.status, 409, `${label}: a repeat accept is refused`); t.equal(acceptCount(mfl), 1, `${label}: MFL not sent a second accept`);
  }
});
test("the same empty answer, but MFL's transactions list shows the exact trade: that is proof, so it continues as executed (evidence from the transactions)", async () => {
  const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ capK: 2 }));
  onMflAccept(() => tradeTx(mfl)); answerWith("", 200);
  const r = await accept(env, id);
  t.equal(r.status, 200, r.text.slice(0, 200)); t.equal(r.json.executed, true); t.equal(JSON.parse(led(env, id).mfl_evidence_json).source, "transactions_reconcile"); t.equal(led(env, id).state, "completed"); t.equal(acceptCount(mfl), 1); t.equal(rows(mfl), 2);
});

// ---- D-13: the success marker is PARSED, not searched for ----
const NOT_MFLS_STATUS = [
  ["an HTML page that contains the marker", "<html><body><p>Result</p><status>OK</status></body></html>"],
  ["an HTML page whose script holds the JSON marker", "<html><script>var r = {\"status\":\"OK\"};</script></html>"],
  ["JSON whose status is nested under another key", "{\"tradeResponse\":{\"status\":\"OK\",\"response\":\"accept\"}}"],
  ["JSON where the marker is the value of an unrelated key", "{\"message\":\"<status>OK</status>\"}"],
  ["JSON where the marker is text inside an unrelated value", "{\"note\":\"the answer was \\\"status\\\":\\\"OK\\\" earlier\"}"],
  ["JSON whose own status is not OK but a nested one is", "{\"status\":\"FAILED\",\"detail\":{\"status\":\"OK\"}}"],
  ["a JSON array", "[{\"status\":\"OK\"}]"],
  ["an XML comment holding the marker", "<?xml version=\"1.0\" encoding=\"UTF-8\"?><!-- <status>OK</status> -->"],
  ["CDATA holding the marker", "<reply><![CDATA[<status>OK</status>]]></reply>"],
  ["a status element nested inside another element", "<response><status>OK</status></response>"],
  ["a status OK followed by a second element", "<status>OK</status><status>FAILED</status>"],
  ["a different status first, the marker second", "<status>FAILED</status><status>OK</status>"],
  ["text before the marker", "Maintenance notice <status>OK</status>"],
  ["a status element that holds more than the word OK", "<status>OK<detail>x</detail></status>"],
  ["a comment before the status", "<!-- hello --><status>OK</status>"],
  ["a status element with junk in its tag", "<status garbage>OK</status>"],
  ["a status element with an attribute", "<status code=\"1\">OK</status>"],
  ["an invalid XML declaration", "<?xml bogus?><status>OK</status>"],
  ["an empty XML declaration", "<?xml?><status>OK</status>"],
  ["another letter case in the tag", "<STATUS>OK</STATUS>"],
  ["another letter case in the text (XML)", "<status>ok</status>"],
  ["JSON with a padded status value", "{\"status\":\" OK \"}"],
  ["JSON with another letter case", "{\"status\":\"ok\"}"],
  ["JSON with the status repeated, OK first", "{\"status\":\"OK\",\"status\":\"FAILED\"}"],
  ["JSON with the status repeated, OK last", "{\"status\":\"FAILED\",\"status\":\"OK\"}"],
  ["JSON with another status nested inside", "{\"status\":\"OK\",\"note\":{\"status\":\"X\"}}"],
  ["JSON with the status repeated through an escaped spelling, OK last", "{\"\\u0073tatus\":\"FAILED\",\"\\u0073tatus\":\"OK\"}"],
  ["JSON with an escaped second status after the first", "{\"status\":\"OK\",\"\\u0073tatus\":\"X\"}"],
  ["JSON with an escaped status nested inside", "{\"status\":\"OK\",\"n\":{\"\\u0073tatus\":\"X\"}}"],
  ["an XML declaration whose quotes do not match", "<?xml version=\"1.0' ?><status>OK</status>"],
  ["an XML declaration whose encoding quotes do not match", "<?xml version=\"1.0\" encoding=\"UTF-8'?><status>OK</status>"],
  ["a vertical tab inside the status text", "<status>\u000bOK</status>"],
  ["a vertical tab after the status text", "<status>OK\u000b</status>"],
  ["a vertical tab inside the XML declaration", "<?xml version=\"1.0\"\u000b?><status>OK</status>"],
  ["a no-break space before the status", "\u00a0<status>OK</status>"],
  ["a no-break space after the status", "<status>OK</status>\u00a0"],
  ["JSON followed by stray text", "{\"status\":\"OK\"} x"],
  ["a Unicode line separator after the status (not XML whitespace)", "<status>OK</status>\u2028"],
  ["a Unicode paragraph separator after the status", "<status>OK</status>\u2029"],
  ["a next-line character after the status", "<status>OK</status>\u0085"],
  ["a Unicode line separator after the JSON", "{\"status\":\"OK\"}\u2028"],
];
test("D-13: a success marker that is not MFL's own top-level status (in HTML, an unrelated field, a comment, CDATA, nested, doubled) leaves the trade unknown: 503, record stays executing, nothing resent, no follow-up", async () => {
  for (const [label, body] of NOT_MFLS_STATUS) {
    const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ capK: 2, ext: EXT() }));
    answerWith(body, 200);
    const r = await accept(env, id);
    t.equal(r.status, 503, `${label}: ${r.text.slice(0, 160)}`); t.equal(r.json.code, "execution_unconfirmed", label); t.equal(led(env, id).state, "executing", `${label}: unknown, not completed`);
    t.equal(W(mfl, "salaryAdj"), 0, `${label}: no cap money`); t.equal(W(mfl, "salaries"), 0, `${label}: no extension`); t.equal(acceptCount(mfl), 1, `${label}: MFL accepted it once`); t.equal(W(mfl, "tradeResponse"), 1, `${label}: one accept attempt`);
    const again = await accept(env, id); t.equal(again.status, 409, `${label}: a repeat accept is refused`); t.equal(acceptCount(mfl), 1, `${label}: no second accept sent`); t.equal(W(mfl, "tradeResponse"), 1, `${label}: no second attempt either (the stand-in records every attempt, applied or not)`);
  }
});
const MFLS_OWN_OK = [
  ["XML: a bare status OK", "<status>OK</status>"],
  ["XML: with a declaration and a newline", "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<status>OK</status>\n"],
  ["XML: with surrounding XML whitespace", "\r\n  <status> OK </status>  \t\n"],
  ["XML: single-quoted declaration with standalone", "<?xml version='1.0' encoding='utf-8' standalone='yes' ?><status>OK</status>"],
  ["JSON: a top-level status OK", "{\"status\":\"OK\"}"],
  ["JSON: a top-level status OK, the word status in an unrelated value", "{\"status\":\"OK\",\"note\":\"the word status: fine\"}"],
  ["JSON: spaces around the colon", "{\"status\" : \"OK\"}"],
  ["JSON: a top-level status OK beside other keys", "{\"status\": \"OK\", \"tradeResponse\": {\"response\": \"accept\"}}"],
];
test("D-13: MFL's own top-level status OK, as XML or as JSON, still confirms the accept and the trade continues as executed", async () => {
  for (const [label, body] of MFLS_OWN_OK) {
    const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ capK: 2 }));
    answerWith(body, 200);
    const r = await accept(env, id);
    t.equal(r.status, 200, `${label}: ${r.text.slice(0, 160)}`); t.equal(r.json.executed, true, label); t.equal(led(env, id).state, "completed", label); t.equal(acceptCount(mfl), 1, label); t.equal(W(mfl, "tradeResponse"), 1, `${label}: one attempt`); t.equal(rows(mfl), 2, `${label}: cap money posted once`);
  }
});
test("D-13: the parser itself (pure): the same cases, and anything that is not text", async () => {
  const { mflImportAnswerIsOk } = await import("../worker/src/trade_execution.js");
  for (const [label, body] of NOT_MFLS_STATUS) t.equal(mflImportAnswerIsOk(body), false, `not OK: ${label}`);
  for (const [label, body] of MFLS_OWN_OK) t.equal(mflImportAnswerIsOk(body), true, `OK: ${label}`);
  t.equal(mflImportAnswerIsOk("\uFEFF<status>OK</status>"), false, "the parser itself skips no byte-order mark (reading a response as text already drops them, so none reaches it)");
  for (const [label, v] of [["empty", ""], ["spaces", "   "], ["null", null], ["undefined", undefined], ["a number", 200], ["an object", { status: "OK" }], ["not JSON", "{status: OK}"], ["a truncated JSON", "{\"status\":\"OK\""], ["JSON status not a string", "{\"status\":true}"], ["JSON with an error beside it", "{\"status\":\"OK\",\"error\":\"x\"}"], ["status of another value", "<status>FAILED</status>"]]) t.equal(mflImportAnswerIsOk(v), false, `not OK: ${label}`);
});
test("repeated owner acceptance after an unknown accept, sequential and simultaneous: zero second MFL submissions, no lock re-acquire, no ledger move", async () => {
  for (const stillPending of [true, false]) {
    const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ capK: 2 }));
    mfl.st.loseResponseNext = "timeout"; exportsLag(mfl, { stillPending });
    await accept(env, id); const before = snap(env, id); const n = W(mfl);
    for (const [a, f, k] of [["ACCEPT", "0002", "tok-C"], ["ACCEPT", "0001", "tok-B"], ["ACK_CAP", "0002", "tok-C"], ["SELECT_DROPS", "0002", "tok-C"]]) {
      const r = await act(env, id, a, f, k); t.ok(r.status < 500 || r.json.code === "execution_unconfirmed", `${a} ${f}: ${r.status} ${r.text.slice(0, 120)}`);
    }
    const rs = await Promise.all([1, 2, 3, 4].map(() => accept(env, id)));
    t.ok(rs.every((r) => r.status === 409 || r.status === 503), JSON.stringify(rs.map((r) => r.status)));
    t.equal(acceptCount(mfl), 1, `pending=${stillPending}: MFL was never sent a second accept`); t.equal(W(mfl), n, "no MFL write of any kind"); t.equal(snap(env, id), before, "the ledger row is byte-identical");
  }
});

test("past the lease the owner is told a commissioner will check it, whether MFL still lists the offer or not", async () => {
  for (const stillPending of [true, false]) {
    const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf());
    mfl.st.loseResponseNext = "timeout"; exportsLag(mfl, { stillPending }); await accept(env, id);
    const quick = await accept(env, id); t.equal(quick.status, 409); t.equal(quick.json.code, "execution_in_progress", "within the lease: give it a moment");
    setAge(env, id, 10 * 60000); const before = snap(env, id);
    const r = await accept(env, id); t.equal(r.status, 409, r.text.slice(0, 160)); t.equal(r.json.code, "execution_unconfirmed"); t.match(r.json.message, /commissioner/i); t.equal(r.json.needs_commissioner_review, true);
    t.equal(acceptCount(mfl), 1); t.equal(snap(env, id), before, "no ledger change");
  }
});

test("later confirmation: the export now shows it executed; the admin reconcile resolves unknown to mfl_executed and nothing else (post-processing NOT started)", async () => {
  const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ capK: 2, ext: EXT() }));
  mfl.st.loseResponseNext = "timeout"; exportsLag(mfl, { stillPending: true }); await accept(env, id);
  t.equal(led(env, id).state, "executing"); const n = W(mfl);
  mfl.st.pending = []; tradeTx(mfl);                                // MFL's exports catch up
  const rec = await admin(env, "POST", "/admin/trade/reconcile-execution", { id });
  t.equal(rec.json.code, "reconciled_executed", rec.text.slice(0, 200)); t.equal(rec.json.state, "mfl_executed"); t.equal(led(env, id).state, "mfl_executed");
  t.ok(JSON.parse(led(env, id).mfl_evidence_json || "null"), "MFL's evidence is recorded");
  t.equal(W(mfl), n, "reconcile sent nothing to MFL"); t.equal(W(mfl, "salaryAdj"), 0, "no cap money"); t.equal(W(mfl, "salaries"), 0, "no extension"); t.equal(acceptCount(mfl), 1);
  for (const [a, f, k] of [["ACCEPT", "0002", "tok-C"], ["ACK_CAP", "0001", "tok-B"]]) await act(env, id, a, f, k);
  t.equal(W(mfl), n, "owner requests afterwards change nothing");
});

test("the admin reconcile never clears an unknown trade: MFL still listing the offer is not proof (409, nothing changed)", async () => {
  const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf());
  mfl.st.loseResponseNext = "timeout"; exportsLag(mfl, { stillPending: true }); await accept(env, id);
  const before = snap(env, id);
  const rec = await admin(env, "POST", "/admin/trade/reconcile-execution", { id });
  t.equal(rec.status, 409, rec.text.slice(0, 200)); t.equal(rec.json.code, "still_ambiguous"); t.ok(["offer_still_listed_not_proof", "not_pending_and_not_in_transactions"].includes(rec.json.reason), "ambiguous either way (the test deployment tree's stand-in does not list pending offers the same way): " + rec.json.reason);
  t.equal(snap(env, id), before, "the record is unchanged"); t.equal(acceptCount(mfl), 1);
  t.equal((await accept(env, id)).status, 409, "an owner still cannot accept it again");
});

test("a DEFINITIVE refusal (MFL's own error answer on a normal HTTP status) is handled as before: not_executed, a clear refusal, and a legitimate re-accept works once", async () => {
  const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ capK: 2 }));
  mfl.st.failNext = { type: "tradeResponse", status: 200, message: "That trade is no longer valid." };    // MFL says no, in its own words
  const r = await accept(env, id);
  t.equal(r.status, 502, r.text.slice(0, 200)); t.equal(r.json.code, "mfl_rejected"); t.equal(led(env, id).state, "not_executed", "provably not executed: released"); t.equal(mfl.st.done.length, 0);
  const ok = await accept(env, id); t.equal(ok.status, 200, ok.text.slice(0, 200)); t.equal(acceptCount(mfl), 1); t.equal(led(env, id).state, "completed"); t.equal(rows(mfl), 2);
});

test("first acceptance still works end to end, and a trade held for the cap (blocked_cap) is still accepted once it clears", async () => {
  { const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ capK: 2, ext: EXT() }));
    const r = await accept(env, id); t.equal(r.json.executed, true); t.equal(acceptCount(mfl), 1); t.equal(rows(mfl), 2); t.equal(W(mfl, "salaries"), 1); t.equal(led(env, id).state, "completed"); }
  { const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf());
    mfl.st.failNext = { type: "tradeResponse", status: 200, message: "No." }; await accept(env, id);          // creates the ledger row
    env.UPS_MFL_DB.raw.prepare("UPDATE ups_trade_executions SET state='blocked_cap', lock_token=NULL WHERE exec_key=?").run(String(id));
    const r = await accept(env, id); t.equal(r.status, 200, r.text.slice(0, 200)); t.equal(r.json.executed, true); t.equal(acceptCount(mfl), 1); t.equal(led(env, id).state, "completed"); }
});

await run("trade_first_accept_unknown");
restore();
