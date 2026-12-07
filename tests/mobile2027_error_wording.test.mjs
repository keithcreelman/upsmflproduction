// UPS 2.0 item 6 (Keith 2026-12-06): "Replace raw errors with useful wording. Say what happened and what the owner can do next. Keep rule
// refusals, operational errors, and uncertain results distinct."
//   node tests/mobile2027_error_wording.test.mjs
import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";
import { t, test, run } from "./fixtures/mini_test.mjs";

const require = createRequire(import.meta.url);
const F = require("../apps/mobile2027/src/lib/format.js");
const MK = require("../apps/mobile2027/src/lib/market.js");
const read = (p) => fs.readFileSync(new URL(`../apps/mobile2027/src/${p}`, import.meta.url), "utf8");
const CFG = { workerBase: "https://ups-test.keith-creelman.workers.dev", leagueId: "25625", season: "2026" };
const CRASH = { ok: false, error: "Worker error: TypeError: x is undefined", reason: "Worker error: TypeError: x is undefined" };
const kind = (status, body) => F.writeOutcome({ status, body }).kind;
const reason = (status, body) => F.writeOutcome({ status, body }).reason;

// the app's send module, with one answer for the POST ("throw" = no answer at all; a string = a page that isn't JSON)
function send(status, body) {
  const win = { location: { href: "https://x/m2/" }, crypto: globalThis.crypto, URL, Uint8Array, JSON, Promise, String, Object, Array, Date, Math, isFinite, Number,
    history: { replaceState() {} }, localStorage: { getItem: () => "tok", setItem() {}, removeItem() {} },
    fetch: () => status === "throw" ? Promise.reject(new TypeError("Load failed")) : Promise.resolve({ ok: status < 400, status, headers: { get: () => "" }, text: () => Promise.resolve(typeof body === "string" ? body : JSON.stringify(body)) }) };
  win.window = win; vm.runInNewContext(read("lib/format.js") + "\n;" + read("lib/submit.js"), win);
  return win.UPS2027.submit.rosterMove(CFG, "0003", "16148", "drop_player");
}

test("uncertain: a server crash, a gateway page, a success page that isn't an answer, or a dropped MFL connection", () => {
  t.equal(kind(500, CRASH), "unsure");
  t.equal(kind(524, null), "unsure");
  t.equal(kind(200, null), "unsure");
  t.equal(kind(502, { ok: false, error: "Target roster membership post failed" }), "unsure");
  t.equal(kind(502, { ok: false, error: "mfl_reject", mfl_status: 0, mfl_response: "fetch_failed: network" }), "unsure", "MFL never answered");
});

test("a rule refusal: nothing changed, in the rule's own words, never the rulebook's file name or a code", () => {
  const ERA = { ok: false, code: "ERA_FORCED_RETENTION", error: "This player was won in the 2026 Expired Rookie Auction and is under forced retention (league_context_v1.md §A3). The commissioner can override." };
  t.equal(kind(400, ERA), "refused");
  t.equal(reason(400, ERA), "This player was won in the 2026 Expired Rookie Auction and is under forced retention. The commissioner can override.");
  t.equal(kind(502, { ok: false, error: "mfl_reject", mfl_status: 200, mfl_response: "<error>Player is locked</error>" }), "refused");
  t.equal(reason(502, { ok: false, error: "mfl_reject", mfl_status: 200, mfl_response: "<error>Player is locked</error>" }), "Player is locked");
  t.equal(reason(502, { ok: false, error_code: "MFL_WRITE_NOT_VERIFIED", error: "MFL did not apply the drop_player action — player_still_on_roster." }), "MFL didn’t make the change.");
  t.equal(reason(502, { ok: false, error_code: "MFL_WRITE_REJECTED", error: "MFL refused the demote_taxi action: Taxi squad is full" }), "Taxi squad is full");
});

test("an operational problem: nothing was sent, and what to do", () => {
  const cases = [
    [401, { ok: false, error: "MFL_USER_ID cookie required (sign in to MFL first)" }, F.SIGNIN_EXPIRED],
    [401, { ok: false, error: "Missing MFL owner session — refresh the page so the client forwards your MFL_USER_ID, then retry.", error_code: "MISSING_VIEWER_COOKIE" }, F.SIGNIN_EXPIRED],
    [403, { ok: false, error: "Cookie belongs to franchise 0001, cannot submit lineup for 0003" }, "That sign-in is for another team."],
    [502, { ok: false, code: "IR_ELIGIBILITY_UNKNOWN", error: "Could not read MFL's injury report…" }, "Couldn’t read MFL’s injury report, so IR couldn’t be checked. Try again in a few minutes."],
    [503, { ok: false, code: "TAXI_HISTORY_UNREADABLE" }, "Couldn’t read his call-up history. Try again in a few minutes."],
    [503, { ok: false, code: "identity_unavailable", error: "x" }, "Couldn’t check your sign-in with MFL. Try again in a few minutes."],
    [503, { ok: false, error: "roster_unverified" }, "Couldn’t read your roster from MFL. Try again in a few minutes."],
  ];
  for (const [st, body, words] of cases) { t.equal(kind(st, body), "failed", words); t.equal(reason(st, body), words); }
});

test("no program text reaches an owner", () => {
  for (const raw of ["Worker error: boom", "fetch_failed: x", "HTTP 524", "franchiseId required", "starters[] required", "Missing league_id/L", "{\"a\":1}", "<html><body>Bad gateway</body></html>", "TypeError: nope", "PLAYER_LOCKED"]) t.equal(F.ownerSentence(raw), "", raw);
  t.equal(F.ownerSentence("Ja'Marr Chase is on a bye week."), "Ja'Marr Chase is on a bye week.");
});

test("roster moves say which of the three it was", async () => {
  for (const [st, body] of [[500, CRASH], [524, "<html>524</html>"], [200, "<html>ok</html>"], ["throw"]]) {
    const r = await send(st, body);
    t.equal(r.state, "unconfirmed", String(st)); t.equal(r.title, "Couldn’t confirm the move"); t.equal(r.text, "It may or may not have gone through. Check MFL before you try again.");
  }
  let r = await send(400, { ok: false, code: "R1_ACTIVE_ONLY", error: "Round 1 rookies must stay on the active roster — taxi demotion not permitted (league_context_v1.md §A1 Round 1)." });
  t.equal(r.state, "refused"); t.equal(r.text, "Nothing changed on MFL."); t.equal(r.reason, "Round 1 rookies must stay on the active roster — taxi demotion not permitted.");
  r = await send(401, { ok: false, code: "session_expired", error: "Your MFL sign-in expired. Sign in again. Nothing was changed." });
  t.equal(r.state, "refused"); t.equal(r.text, "Nothing was sent to MFL."); t.equal(r.reason, F.SIGNIN_EXPIRED);
});

test("adds and bids: an unknown answer is never a refusal", () => {
  t.deepEqual(MK.addOutcome({ ok: false, status: 500, body: CRASH }), { state: "unconfirmed", unsure: true });
  t.deepEqual(MK.bidOutcome({ ok: false, status: 524, body: null }, 1, []), { state: "unconfirmed", unsure: true });
  const locked = MK.addOutcome({ ok: false, status: 409, body: { ok: false, error: "player_locked", message: "His game has started." } });
  t.equal(locked.state, "refused"); t.equal(locked.sent, true); t.equal(locked.reason, "His game has started.");
});

test("ordinary English is not mistaken for code: \"bid\", \"did\" and \"paid\" survive; field names and error classes do not", () => {
  for (const said of ["Your bid is too low.", "MFL did not take the claim.", "He was already paid for."]) t.equal(F.ownerSentence(said), said);
  for (const raw of ["The franchiseId is required.", "TypeError happened here.", "Missing leagueId value."]) t.equal(F.ownerSentence(raw), "");
});

test("a success status that says neither ok nor not ok proves nothing", () => {
  t.equal(kind(200, {}), "unsure"); t.equal(kind(200, { ok: false, error: "That player is locked." }), "refused");
});

test("result screen: the lineup hints stay on lineups, and \"check MFL\" is never said twice", () => {
  const V = read("lib/views.js"), i = V.indexOf("function resultHint("), j = V.indexOf("function resultSheet(");
  const hint = vm.runInNewContext("(" + V.slice(i, j).trim() + ")", { F, String });
  t.equal(hint({ state: "refused", reason: "His kickoff has passed." }), "His game has started.");
  t.equal(hint({ state: "refused", action: "drop_player", reason: "Rosters are locked right now." }), "");
  t.equal(hint({ state: "refused", kind: "market", reason: "Rosters are locked right now." }), "");
  t.equal(hint({ state: "unconfirmed", action: "drop_player", text: F.UNSURE }), "");
  t.equal(hint({ state: "unconfirmed", action: "drop_player", text: "Not confirmed." }), "Check MFL before trying again.");
});

run("mobile2027_error_wording");
