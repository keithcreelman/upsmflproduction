// UPS 2.0: a lineup save that may have reached MFL but can't be confirmed (Keith 2026-12-06, item 2): "show 'Couldn't confirm your lineup' and a
// 'Check on MFL' button. Tell the owner to check before retrying ... For ordinary lineup rejections, explain what to fix without sending an alert."
// lib/submit.js against a fake browser (no network) and views.js resultSheet. The same words as the classic app and Game Day
// (site/shared/lineup_result_modal.js uncertain(); tests/lineup_write_uncertain.test.mjs on the 1.0 branch).
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "apps", "mobile2027", "src");
const require = createRequire(import.meta.url);
const V = require(path.join(SRC, "lib/views.js"));
const SUBMIT = fs.readFileSync(path.join(SRC, "lib/submit.js"), "utf8"), APP = fs.readFileSync(path.join(SRC, "app.js"), "utf8");
const CFGT = { workerBase: "https://ups-test.keith-creelman.workers.dev", leagueId: "25625", season: "2026" };
const text = (h) => h.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();

// answers(url, opts) -> { status, body } | { raw, status } | "throw"
function browser(stored, answers) {
  const calls = [], store = Object.assign({}, stored || {});
  const win = { location: { href: "https://x/m2/" }, crypto: globalThis.crypto, URL, Uint8Array, JSON, Promise, String, Object, Array, Date,
    history: { replaceState() {} },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    fetch: (url, opts) => { calls.push({ url, opts }); const a = answers(url, opts || {});
      if (a === "throw") return Promise.reject(new TypeError("Load failed"));
      return Promise.resolve({ ok: a.status < 400, status: a.status, text: () => Promise.resolve(a.raw != null ? a.raw : JSON.stringify(a.body)), headers: { get: () => "" } }); } };
  win.window = win;
  vm.runInNewContext(fs.readFileSync(new URL("../apps/mobile2027/src/lib/format.js", import.meta.url), "utf8") + "\n;" + SUBMIT, win); /* format.js first, as the app loads them */
  return { calls, api: win.UPS2027.submit };
}
const posts = (b) => b.calls.filter((c) => c.opts && c.opts.method === "POST").length;
const weekly = (fid, ids) => ({ weeklyResults: { week: "13", matchup: [{ franchise: [{ id: fid, player: ids.map((id) => ({ id, status: "starter" })) }] }] } });
const TITLE = "Couldn’t confirm your lineup", TEXT = "It may or may not have saved on MFL. Check on MFL before you try again.";

test("the server saw MFL fail to answer (write_uncertain): Couldn't confirm, Check on MFL, the commissioner was told", async () => {
  const B = browser({ ups_mfl_user_id: "tok" }, (u, o) => o.method === "POST"
    ? { status: 502, body: { ok: false, code: "write_uncertain", error: "MFL didn't confirm this lineup.", why: "MFL didn't answer", commish_alerted: true } } : { status: 404, body: {} });
  const r = await B.api.lineup(CFGT, "0003", 13, ["1", "2"]);
  t.equal(posts(B), 1);
  t.equal(r.state, "unconfirmed"); t.equal(r.uncertain, true); t.equal(r.title, TITLE); t.equal(r.text, TEXT);
  t.equal(r.reason, "MFL didn't answer"); t.equal(r.alerted, true);
  t.equal(B.calls.filter((c) => /weeklyResults/.test(c.url)).length, 0, "no read-back of a write MFL never answered");
});

test("no answer at all, a 5xx without a readable answer, and a failed read-back are all 'Couldn't confirm' (no alert from the page)", async () => {
  const B1 = browser({ ups_mfl_user_id: "tok" }, () => "throw");
  const r1 = await B1.api.lineup(CFGT, "0003", 13, ["1"]);
  t.equal(r1.uncertain, true); t.equal(r1.title, TITLE); t.equal(r1.reason, "No answer from the UPS server"); t.equal(r1.alerted, false);
  const B2 = browser({ ups_mfl_user_id: "tok" }, (u, o) => o.method === "POST" ? { status: 503, raw: "<html>Service Unavailable</html>" } : { status: 404, body: {} });
  const r2 = await B2.api.lineup(CFGT, "0003", 13, ["1"]);
  t.equal(r2.uncertain, true); t.equal(r2.reason, "The UPS server didn’t give a clear answer.");
  const B3 = browser({ ups_mfl_user_id: "tok" }, (u, o) => o.method === "POST" ? { status: 200, body: { ok: true, week_used: "13" } } : { status: 500, body: {} });
  const r3 = await B3.api.lineup(CFGT, "0003", 13, ["1"]);
  t.equal(r3.uncertain, true); t.equal(r3.title, TITLE); t.match(r3.reason, /MFL took it, but its lineup couldn’t be read back/);
  const B4 = browser({ ups_mfl_user_id: "tok" }, (u, o) => o.method === "POST" ? { status: 200, body: { ok: true, week_used: "13" } } : { status: 200, body: weekly("0009", ["7"]) });
  const r4 = await B4.api.lineup(CFGT, "0003", 13, ["1"]);
  t.equal(r4.uncertain, true); t.match(r4.reason, /didn’t show your Week 13 lineup when we checked/);
});

test("ordinary rejection: what to fix, MFL unchanged, not 'Couldn't confirm'; a refusal made before sending says nothing was sent", async () => {
  const B = browser({ ups_mfl_user_id: "tok" }, () => ({ status: 200, body: { ok: false, code: "mfl_rejected", error: "Ja'Marr Chase is on a bye week." } }));
  const r = await B.api.lineup(CFGT, "0003", 13, ["1"]);
  t.equal(r.state, "refused"); t.ok(!r.uncertain); t.equal(r.text, "Your lineup on MFL is unchanged."); t.match(r.reason, /bye week/);
  const html = V.resultSheet({ submit: r });
  t.match(text(html), /Lineup NOT submitted Your lineup on MFL is unchanged\. Why: Ja'Marr Chase is on a bye week\. Bench the bye-week player\. OK/);
  t.doesNotMatch(html, /rmmfl/, "no Check on MFL for a rejection");
  // view-only copy: post() refuses before sending; that is never "no answer"
  const B2 = browser({ ups_mfl_user_id: "tok" }, () => { throw new Error("must not be called"); });
  const r2 = await B2.api.lineup(Object.assign({ writes: false }, CFGT), "0003", 13, ["1"]);
  t.equal(B2.calls.length, 0);
  t.equal(r2.state, "refused"); t.ok(!r2.uncertain); t.equal(r2.text, "Nothing was sent to MFL.");
});

test("the dialog: amber '?', the message, the reason without 'Why:', the commissioner line only when alerted, Check on MFL then OK", () => {
  const base = { state: "unconfirmed", uncertain: true, title: TITLE, text: TEXT, reason: "MFL didn't answer", link: "https://www48.myfantasyleague.com/2026/lineup?L=74598", linkText: "Check on MFL" };
  const a = V.resultSheet({ submit: Object.assign({ alerted: true }, base) });
  t.match(a, /<div class="rm wn unsure" role="alertdialog"/);
  t.match(a, /<div class="rm-ic" aria-hidden="true">\?<\/div>/);
  t.equal(text(a), "? Couldn’t confirm your lineup It may or may not have saved on MFL. Check on MFL before you try again. MFL didn't answer The commissioner has been told. Check on MFL OK");
  t.ok(a.indexOf('class="btn blk rmmfl"') < a.indexOf('data-act="resultok"'), "Check on MFL comes before OK");
  t.match(a, /href="https:\/\/www48\.myfantasyleague\.com\/2026\/lineup\?L=74598" target="_blank" rel="noopener noreferrer">Check on MFL<\/a>/);
  const b = V.resultSheet({ submit: Object.assign({ alerted: false }, base) });
  t.doesNotMatch(b, /commissioner/);
  t.match(APP, /if \(r\.uncertain\) \{ r\.link = mflLineupDetailsUrl\(t\.id, r\.week \|\| wk\); r\.linkText = "Check on MFL"; \}/, "every uncertain result gets this team's Lineup Details for the week sent");
  t.match(APP, /"&O=210&FRANCHISE=" \+ encodeURIComponent\(String\(fid \|\| ""\)\) \+ "&W=" \+ encodeURIComponent\(String\(week \|\| ""\)\)/, "Lineup Details: this team, this week (Keith 2026-12-07)");
  t.doesNotMatch(APP, /if \(r\.code === "week_unverified" \|\| r\.code === "week_changed"\) r\.link/, "a week refusal has no MFL button (Keith 2026-12-07)");
  t.match(SUBMIT, /client: "ups2"/);
});

await run("mobile2027_lineup_uncertain");
