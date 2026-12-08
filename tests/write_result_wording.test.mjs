// Parity item 6 (Keith 2026-12-06), UPS 1.0 phone and desktop: "Replace raw errors with useful wording. Say what happened and what the
// owner can do next. Keep rule refusals, operational errors, and uncertain results distinct." Offline: no request leaves the machine.
//   node tests/write_result_wording.test.mjs
import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";
import { t, test, run } from "./fixtures/mini_test.mjs";

const R = createRequire(import.meta.url)("../site/shared/write_result.js");
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const APP = read("site/m/app.js"), SHEET = read("site/m/player_sheet.js"), PLAYERS = read("site/m/views/players.js"), FO = read("site/rosters/v2/front_office.js");

function sliceFn(src, sig) {
  const at = src.indexOf(sig);
  if (at < 0) throw new Error("not found: " + sig);
  let i = src.indexOf("{", at), depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}" && --depth === 0) return src.slice(at, i + 1);
  }
  throw new Error("unbalanced: " + sig);
}
const fns = (src, names) => names.map((n) => sliceFn(src, `function ${n}(`)).join("\n");
const tick = () => new Promise((r) => setTimeout(r, 5));
const CRASH = { ok: false, error: "Worker error: TypeError: x is undefined" };
const kind = (status, body) => R.read({ status, body }).kind;
const reason = (status, body) => R.read({ status, body }).reason;

test("unsure: a crash, a gateway page, an unreadable success, a dropped MFL connection", () => {
  t.equal(kind(500, CRASH), "unsure");
  t.equal(kind(524, null), "unsure");
  t.equal(kind(200, null), "unsure");
  t.equal(kind(200, {}), "unsure");
  t.equal(kind(0, null), "unsure");
  t.equal(kind(502, { ok: false, error: "mfl_reject", mfl_status: 0 }), "unsure");
  t.equal(kind(502, { ok: false, error_code: "write_uncertain" }), "unsure");
});

test("not sent: sign-in, wrong team, switched off, or a check that couldn't run first", () => {
  t.equal(kind(401, { ok: false, error: "MISSING_VIEWER_COOKIE" }), "failed");
  t.equal(kind(403, { ok: false, error: "FRANCHISE_MISMATCH" }), "failed");
  t.equal(kind(503, { ok: false, error: "waivers_inapp_disabled" }), "failed");
  t.equal(kind(502, { ok: false, code: "IR_ELIGIBILITY_UNKNOWN", error: "x" }), "failed");
  t.equal(kind(503, { ok: false, code: "TAXI_HISTORY_UNREADABLE" }), "failed");
  t.equal(kind(503, { ok: false, error_code: "roster_unverified" }), "failed");
});

test("refused: a league or MFL rule said no, and keeps its own sentence", () => {
  t.equal(kind(400, { ok: false, code: "ERA_FORCED_RETENTION", error: "He can’t be dropped until the retention window ends (league_context_v1.md §C3)." }), "refused");
  t.equal(reason(400, { ok: false, code: "ERA_FORCED_RETENTION", error: "He can’t be dropped until the retention window ends (league_context_v1.md §C3)." }), "He can’t be dropped until the retention window ends.");
  t.equal(reason(502, { ok: false, error_code: "MFL_WRITE_NOT_VERIFIED", error: "MFL did not apply the drop_player action — player_status_did_not_change." }), "MFL didn’t make the change.");
  t.equal(reason(502, { ok: false, error_code: "MFL_WRITE_REJECTED", error: "MFL refused the drop_player action: Rosters are locked right now." }), "Rosters are locked right now.");
  t.equal(reason(502, { ok: false, error: "mfl_reject", mfl_status: 200, mfl_response: "<error>That player is already on a roster.</error>" }), "That player is already on a roster.");
});

test("no code text reaches an owner, and ordinary English is not mistaken for code", () => {
  for (const raw of ["Worker error: TypeError: x is undefined", "The franchiseId is required.", "MFL_USER_ID cookie required", "upstream HTTP 524", "{\"error\":1}"]) t.equal(R.ownerSentence(raw), "");
  for (const said of ["Your bid is too low.", "MFL did not take the claim.", "He was already paid for."]) t.equal(R.ownerSentence(said), said);
});

test("the one line says what happened and what to do", () => {
  t.equal(R.say("drop", { kind: "unsure" }), "Couldn’t confirm the drop. It may or may not have gone through. Check MFL before you try again.");
  t.equal(R.say("IR move", { kind: "failed", reason: "Couldn’t read MFL’s injury report." }), "IR move not sent to MFL. Couldn’t read MFL’s injury report.");
  t.equal(R.say("taxi move", { kind: "refused", reason: "MFL didn’t make the change." }), "Taxi move refused. Nothing changed on MFL. MFL didn’t make the change.");
  t.equal(R.say("drop", null), R.say("drop", { kind: "unsure" }));
  t.equal(R.unconfirmed({ ok: true, error_code: "MFL_WRITE_UNCONFIRMED" }), true);
  t.equal(R.unconfirmed({ ok: true, verification: { ok: true } }), false);
});

// ── the phone's own functions, with one scripted answer ──
// answer: "throw" = the connection dropped; a string body = a page that isn't JSON
function phone(status, body, { reloadFails = false } = {}) {
  const seen = { toasts: [], alerts: [], confirms: [], reloads: 0 };
  const win = {
    UPS_WRITE_RESULT: R,
    confirm: (m) => { seen.confirms.push(m); return !/Open MFL/.test(m); },
    alert: (m) => seen.alerts.push(m),
    open: () => {}
  };
  const ctx = {
    window: win, console, Promise, JSON, String, Number, Date, Error, Set, Object, Array, encodeURIComponent, setTimeout,
    fetch: () => status === "throw" ? Promise.reject(new TypeError("Load failed"))
      : Promise.resolve({ ok: status < 400, status, text: () => Promise.resolve(body == null ? "" : typeof body === "string" ? body : JSON.stringify(body)) }),
    state: { viewerFranchiseId: "0008", busyActionKey: "", ctx: { leagueId: "25625", year: "2026" } },
    workerUrl: (p) => "https://w.invalid" + p, waiverUrl: (p) => "https://w.invalid" + p, getStoredMflUserId: () => "tok",
    safeStr: (v) => (v == null ? "" : String(v)).trim()
  };
  const signin = APP.match(/var SIGNIN_AGAIN = .*;/)[0];
  vm.createContext(ctx);
  vm.runInContext(signin + "\n" + fns(APP, ["readWrite", "writeProblem", "postJson", "submitDrop", "postWaiverJson", "unsureText", "waiverFailureText", "waiverErrorMessage"]), ctx);
  win.UPS_MOBILE = {
    state: ctx.state, api: { workerBase: () => "https://w.invalid", getStoredMflUserId: () => "tok" },
    ui: { showToast: (text, k) => seen.toasts.push([k, text]) },
    route: { renderRoute: () => {} },
    actions: { writeProblem: ctx.writeProblem, readWrite: ctx.readWrite, submitDrop: ctx.submitDrop,
      reloadData: () => { seen.reloads++; return reloadFails ? Promise.reject(new Error("offline")) : Promise.resolve(); } }
  };
  Object.assign(ctx, {
    U: { safeStr: ctx.safeStr, safeInt: (v, d) => (isFinite(parseInt(v, 10)) ? parseInt(v, 10) : d), pad4: (v) => String(v).padStart(4, "0") },
    DATA: { dropPenaltyFor: () => ({ amount: 0 }), irEligibilityFor: () => ({ known: true, eligible: true, designation: "Out" }), taxiCallupsFor: () => null },
    ACT: win.UPS_MOBILE.actions, footerState: { pid: "123", name: "A Player" }, setBusy: () => {}, close: () => {},
    dropConfirmPenaltyLine: () => "", capPreviewLine: () => ""
  });
  vm.runInContext(fns(SHEET, ["tellWrite", "rosterAnswer", "readAnswer", "handleTaxiRosterMove", "handleIrMove", "handleDrop"]), ctx);
  return { ctx, seen };
}
const MOVES = {
  drop: (p) => p.ctx.handleDrop("123", "A Player", { salary: 1000, contractYear: 1 }, {}),
  "taxi move": (p) => p.ctx.handleTaxiRosterMove("demote_taxi", {}),
  "IR move": (p) => p.ctx.handleIrMove("deactivate_ir", {})
};
async function move(noun, status, body, opts) { const p = phone(status, body, opts); MOVES[noun](p); await tick(); await tick(); return p.seen; }
const last = (seen) => (seen.toasts[seen.toasts.length - 1] || ["", ""]);

test("phone drop, IR and taxi: no answer, a crash page and an unreadable success all say to check MFL", async () => {
  for (const noun of Object.keys(MOVES)) {
    for (const [status, body] of [["throw", null], [524, "<html>timeout</html>"], [500, CRASH], [200, "<html>ok?</html>"]]) {
      const seen = await move(noun, status, body);
      t.equal(last(seen)[1], R.say(noun, { kind: "unsure" }), `${noun} ${status}`);
      t.equal(last(seen)[0], "err");
      t.equal(seen.alerts.length, 1, "it stays on screen until read");
    }
  }
});

test("phone drop, IR and taxi: sent but not read back from MFL is not shown as done", async () => {
  const body = { ok: true, verified: false, verify_known: false, error_code: "MFL_WRITE_UNCONFIRMED", message: "sent, not read back" };
  for (const noun of Object.keys(MOVES)) {
    const seen = await move(noun, 200, body);
    t.equal(last(seen)[1], R.say(noun, { kind: "unsure" }), noun);
    t.equal(seen.toasts.filter((x) => x[0] === "ok").length, 0, "no success toast");
  }
});

test("phone drop, IR and taxi: a refusal keeps the rule's sentence; an expired sign-in says it was not sent", async () => {
  for (const noun of Object.keys(MOVES)) {
    const no = await move(noun, 400, { ok: false, code: "SOME_RULE", error: "Rosters are locked right now." });
    t.equal(last(no)[1], R.say(noun, { kind: "refused", reason: "Rosters are locked right now." }), noun);
    const out = await move(noun, 401, { ok: false, error_code: "MISSING_VIEWER_COOKIE", error: "Missing MFL owner session" });
    t.match(last(out)[1], /not sent to MFL\. Your app sign-in expired\. Open the MFL site/);
  }
});

test("phone drop, IR and taxi: a confirmed move reads as done even if the reload afterwards fails", async () => {
  for (const noun of Object.keys(MOVES)) {
    const seen = await move(noun, 200, { ok: true, verification: { ok: true } }, { reloadFails: true });
    t.equal(last(seen)[0], "ok", noun);
    t.equal(seen.alerts.length, 0, "no problem is reported");
  }
});

async function waiver(status, body) {
  const p = phone(status, body);
  try { await p.ctx.postWaiverJson("/api/waivers/fcfs", {}); return null; } catch (e) { return e; }
}

test("phone add and bid sends: each failure carries its kind and a sentence, never a status code", async () => {
  for (const [status, body] of [["throw", null], [524, "<html></html>"], [500, CRASH]]) {
    const e = await waiver(status, body);
    t.equal(e.outcome.kind, "unsure"); t.equal(e.message, R.UNSURE);
  }
  const off = await waiver(503, { ok: false, error: "waivers_inapp_disabled" });
  t.equal(off.outcome.kind, "failed"); t.equal(off.message, "In-app waiver claims are switched off right now.");
  const no = await waiver(409, { ok: false, error: "player_locked", message: "His game has started." });
  t.equal(no.outcome.kind, "refused"); t.equal(no.message, "His game has started.");
  const half = await waiver(502, { ok: false, error: "verify_mismatch", message: "Part of it applied. Don't resend." });
  t.equal(half.message, "Part of it applied. Don't resend.");
});

test("phone first-come add: the pop-up names which of the three it was, and after an unknown asks to check MFL", async () => {
  for (const [outcome, title, ask] of [
    ["unsure", "Couldn’t confirm the add", "Open MFL to check?"],
    ["failed", "Add not sent to MFL", "Open MFL's own waiver page instead?"],
    ["refused", "Add refused, nothing changed", "Open MFL's own waiver page instead?"]
  ]) {
    const seen = { toasts: [], confirms: [] };
    const err = Object.assign(new Error("Because."), { outcome: { kind: outcome }, body: {} });
    const ctx = {
      window: { confirm: (m) => { seen.confirms.push(m); return /^Add /.test(m) && /now\?/.test(m); }, open: () => {} },
      M: { ui: { showToast: (x) => seen.toasts.push(x) }, waivers: { submitFcfs: () => Promise.reject(err) }, actions: { reloadData: () => Promise.resolve() } },
      U: { safeStr: (v) => String(v || "") }, nameForPid: () => "A Player", dropPenalty: () => 0, fcfsDropPenaltySuffix: () => "", nativeLink: () => "https://mfl.invalid/add", renderRoute: () => {}, String, Promise
    };
    vm.createContext(ctx);
    vm.runInContext(fns(PLAYERS, ["showWaiverError", "confirmFcfsAdd"]), ctx);
    ctx.confirmFcfsAdd("123", []); await tick();
    t.equal(seen.toasts[seen.toasts.length - 1], title + ": Because.");
    t.equal(seen.confirms[seen.confirms.length - 1], `${title}.\n\nBecause.\n\n${ask}`);
  }
});

test("phone bids: three different sentences, and a failed preview says nothing was sent", () => {
  const block = PLAYERS.slice(PLAYERS.indexOf("function submitClaims("), PLAYERS.indexOf("function showWaiverError("));
  t.match(block, /if \(opts\.dryRun\) \{\s*claimsNotice = \{ tone: "warn", text: "The preview didn’t load\. Nothing was sent to MFL\. Try again\." \};/);
  t.match(block, /unsure: "Couldn’t confirm your claims\. ", failed: "Not sent to MFL\. ", refused: "Refused\. Nothing changed on MFL\. "/);
  t.doesNotMatch(block, /Not submitted: /);
});

test("desktop Front Office: the roster move uses the same reader and never calls an unread move a success", () => {
  const post = sliceFn(FO, "async function postRosterAction(");
  t.match(post, /lost\.outcome = \{ kind: "unsure"/);
  t.match(post, /if \(!r\.ok \|\| !parsed \|\| data\.ok === false\)/, "an unreadable answer is not a success");
  const submit = sliceFn(FO, "async function submitRosterMove(");
  t.match(submit, /reader \? reader\.unconfirmed\(answer\)/);
  t.doesNotMatch(submit, /Roster move failed/);
});

test("desktop Front Office, run: unknown, refused, unread and done each read differently, and a failed reload isn't a failed move", async () => {
  const go = async (answer, { reloadFails = false } = {}) => {
    const seen = { toasts: [], alerts: [] };
    const ctx = {
      window: { UPS_WRITE_RESULT: R, confirm: () => true, alert: (m) => seen.alerts.push(m) }, console: { error: () => {} },
      Math, JSON, Object, String, Error, Promise, encodeURIComponent,
      fetch: () => answer === "throw" ? Promise.reject(new TypeError("Load failed"))
        : Promise.resolve({ ok: answer[0] < 400, status: answer[0], json: () => (typeof answer[1] === "string" ? Promise.reject(new Error("not json")) : Promise.resolve(answer[1])) }),
      appendViewerSessionQuery: (u) => u, EP_ROSTER_ACTION: () => "https://w.invalid/roster-workbench/action", LEAGUE_ID: "25625", SEASON: "2026", IS_DRY_RUN: false,
      safeStr: (v) => String(v || ""), safeInt: (v, d) => d, fmtUSD: String, activeMaxFO: () => 30, dropPenaltyEstimate: () => ({ amount: 0, note: "" }),
      flashToast: (m, k) => seen.toasts.push([k, m]),
      loadRosterData: () => reloadFails ? Promise.reject(new Error("offline")) : Promise.resolve(), renderRosterTable: () => {}, closeSlideover: () => {}
    };
    vm.createContext(ctx);
    vm.runInContext("async " + sliceFn(FO, "function postRosterAction(") + "\nasync " + sliceFn(FO, "function submitRosterMove("), ctx);
    await ctx.submitRosterMove("drop_player", { id: "123", fid: "0008", name: "A Player" });
    return seen;
  };
  const unsure = R.say("drop", { kind: "unsure" });
  for (const a of ["throw", [524, "<html>"], [500, CRASH], [200, "<html>"], [200, { ok: true, verify_known: false }]]) {
    const seen = await go(a);
    t.deepEqual(seen.alerts, [unsure], JSON.stringify(a));
    t.equal(seen.toasts.filter((x) => /submitted\.$/.test(x[1])).length, 0, "never shown as done");
  }
  t.deepEqual((await go([400, { ok: false, error: "Rosters are locked right now." }])).alerts, [R.say("drop", { kind: "refused", reason: "Rosters are locked right now." })]);
  t.deepEqual((await go([401, { ok: false, error_code: "MISSING_VIEWER_COOKIE" }])).alerts, ["Drop not sent to MFL. Your MFL sign-in expired. Reload this page, sign in to MFL, and try again."]);
  const done = await go([200, { ok: true }], { reloadFails: true });
  t.deepEqual(done.alerts, []);
  t.equal(done.toasts[done.toasts.length - 1][1], "A Player drop submitted.");
});

test("the reader is loaded by the phone app, the desktop page and the MFL embed", () => {
  const index = read("site/m/index.html");
  t.ok(index.indexOf("shared/write_result.js") > 0 && index.indexOf("shared/write_result.js") < index.indexOf("./app.js"), "before app.js");
  const page = read("site/rosters/v2/front_office.html");
  t.ok(page.indexOf("shared/write_result.js") > 0 && page.indexOf("shared/write_result.js") < page.indexOf('src="front_office.js'), "before front_office.js");
  t.match(read("site/rosters/fo_embed_loader.js"), /injectScript\(writeResultCandidates/);
});

run("write_result_wording");
