// Parity item 6, ruling A (Keith 2026-12-07): reword the UPS 1.0 phone and Game Day lineup errors. "Say what happened and what the owner
// can do next. Keep rule refusals, operational errors, and uncertain results distinct." Offline: each page's own send handler runs against
// a scripted answer, with the real shared dialog module deciding the words.
//   node tests/lineup_error_wording.test.mjs
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const RM = createRequire(import.meta.url)("../site/shared/lineup_result_modal.js");
const C = fs.readFileSync(path.join(ROOT, "site", "m", "views", "lineup.js"), "utf8");
const G = fs.readFileSync(path.join(ROOT, "site", "gameday", "gameday.html"), "utf8");
const cut = (src, a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error("missing " + a); return src.slice(i, j); };

// answer: [status, body]; "throw" = no answer at all
async function save(page, answer) {
  const shown = [], uncertain = [];
  const rm = Object.assign({}, RM, { show: (o) => shown.push(o), uncertain: (o) => uncertain.push(o) });
  const ctx = vm.createContext({ console: { warn() {} }, setTimeout, encodeURIComponent });
  ctx.RM = rm; ctx.document = { getElementById: () => null };
  ctx.fetch = async () => { if (answer === "throw") throw new TypeError("Load failed"); return { status: answer[0], json: async () => answer[1] }; };
  const head = page === "classic"
    ? 'var M = { state: { ctx: { year: "2026", leagueId: "74598" }, lineupWeek: "13" } }; function renderRoute() {} function go() { var fid = "0003", luUrl = "https://worker.invalid/x", luWeek = "13", starters = ["1"], outcome = null;\n' + cut(C, "fetch(luUrl, {", "\n  function renderRoute()")
    : 'var CTX = { year: "2026", leagueId: "74598" }, STATE = {}; function esc(s) { return String(s); } function rerender() {}\n' + cut(G, "var lineupModalKeyHandler = null;", "\n  function submitLineup() {") +
      '\nfunction go() { var url = "https://worker.invalid/x", fid = "0003", wk = "13", starters = ["1"], outcome = null;\n' + cut(G, 'fetch(url, { method: "POST"', "\n  // ---- Taxi tab ----");
  vm.runInContext(head, ctx);
  vm.runInContext("go()", ctx);
  await new Promise((r) => setTimeout(r, 10));
  const line = page === "classic" ? ctx.M.state.lineupMessage : ctx.STATE.message;
  return { shown: shown[0], uncertain: uncertain[0], line: line && line.text };
}
const PAGES = ["classic", "gameday"];
const COOKIE = [401, { ok: false, error: "MFL_USER_ID cookie required (sign in to MFL first)" }];

test("signed out: nothing was sent, in the owner's words, with each page's own way back in", async () => {
  for (const page of PAGES) {
    const r = await save(page, COOKIE);
    t.equal(r.shown.title, "Lineup NOT sent", page);
    t.equal(r.shown.body, "Nothing was sent to MFL, so your lineup there is unchanged.");
    t.equal(r.shown.reason, "Your MFL sign-in expired.");
    t.equal(r.shown.hint, page === "classic" ? "Open the MFL site and tap “Switch to App View”, then submit." : "Sign in to MFL again, then submit.");
    t.equal(r.line, "Your MFL sign-in expired.", "the line on the page too");
    t.doesNotMatch(JSON.stringify(r), /MFL_USER_ID|cookie/i);
  }
});

test("another team, a season that couldn't be read, and a sign-in that couldn't be checked each say so", async () => {
  for (const page of PAGES) {
    for (const [answer, reason] of [
      [[403, { ok: false, error: "Cookie belongs to franchise 0003, cannot submit lineup for 0005" }], "That sign-in is for another team."],
      [[401, { ok: false, error: "season_unresolved" }], "Couldn't read the season from MFL."],
      [[401, { ok: false, error: "HTTP 503" }], "Couldn't check your sign-in with MFL."]
    ]) {
      const r = await save(page, answer);
      t.equal(r.shown.title, "Lineup NOT sent", page);
      t.equal(r.shown.reason, reason, page);
    }
  }
});

test("a crash or gateway error is unknown, not \"MFL rejected it\"; no raw error text on the unknown dialog", async () => {
  for (const page of PAGES) {
    for (const answer of [[500, { ok: false, error: "TypeError: x is undefined" }], [502, { ok: false }], "throw"]) {
      const r = await save(page, answer);
      t.ok(r.uncertain && !r.shown, page + " " + JSON.stringify(answer));
      t.doesNotMatch(JSON.stringify(r), /TypeError|Load failed|HTTP \d/);
      t.equal(r.line, "Couldn't confirm your lineup. Check on MFL before you try again.");
      t.equal(r.uncertain.href, "https://www48.myfantasyleague.com/2026/options?L=74598&O=210&FRANCHISE=0003&W=13");
    }
  }
});

test("MFL's own rejection and the week refusals read as before; an unconfirmed week no longer says to fix something", async () => {
  const bye = "League rules forbid starting players on a Bye week";
  for (const page of PAGES) {
    const no = await save(page, [400, { ok: false, code: "mfl_rejected", error: bye }]);
    t.equal(no.shown.title, "Lineup NOT submitted", page);
    t.equal(no.shown.reason, bye);
    const wk = await save(page, [409, { ok: false, code: "week_unverified", error: "MFL's current lineup week couldn't be confirmed, so nothing was sent to MFL." }]);
    t.equal(wk.shown.title, "Lineup NOT sent", page);
    t.ok(!/Fix the issue/.test(wk.shown.hint || ""), "no fix-it hint");
    const later = await save(page, [400, { ok: false, error: "Week 13 is not a future week (the current week is 13). Nothing was sent to MFL." }]);
    t.equal(later.shown.title, "Lineup NOT sent", page + ": a refusal before MFL is not MFL's");
  }
});

test("opening a lineup signed out says how to get back in; other read failures show no server text", () => {
  t.equal(RM.readProblem(COOKIE[1]), "Your MFL sign-in expired. Sign in to MFL again, then tap Try again.");
  t.equal(RM.readProblem({ error: "lineup_read_failed: TypeError" }), "");
  t.equal(RM.readProblem({ error: "could not resolve your franchise" }), "Couldn't check your sign-in with MFL. Try again in a few minutes.");
  t.equal(RM.readProblem(null), "");
  for (const src of [C, G]) {
    t.match(src, /lineupReadErr = RM && RM\.readProblem \? RM\.readProblem\(j\) : "";/);
    t.doesNotMatch(src, /lineupReadErr = String\(\(e && e\.message\)/);
  }
});

await run("lineup_error_wording");
