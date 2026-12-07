// A lineup save MFL didn't clearly answer (Keith 2026-12-06, item 2): "if a lineup save may have reached MFL but we can't confirm it, show
// 'Couldn't confirm your lineup' and a 'Check on MFL' button. Tell the owner to check before retrying. Reuse the existing Discord wiring for one
// commissioner alert per incident. For ordinary lineup rejections, explain what to fix without sending an alert."
//
// Proven here, with the REAL worker and every outbound request captured (nothing reaches MFL or Discord):
//   no answer / MFL 5xx  -> code write_uncertain, the Check-on-MFL link, ONE commissioner DM; a retry of the same lineup sends no second DM
//   MFL rejects (bye)    -> MFL's reason, no alert
//   MFL saves            -> ok, no alert
// and the Classic phone app and Game Day show the shared "Couldn't confirm your lineup" dialog for write_uncertain and for no answer at all.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeD1 } from "./fixtures/d1_sqlite.mjs";
import "./fixtures/register_md_loader.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..");
const L = await import(pathToFileURL(path.join(ROOT, "worker", "src", "lineup_week.js")).href);

test("what MFL's answer means: saved, rejected (fix it), or uncertain (check MFL)", () => {
  t.deepEqual(L.lineupWriteOutcome({ threw: true, status: 0, text: "" }), { kind: "uncertain", why: "MFL didn't answer" });
  t.deepEqual(L.lineupWriteOutcome({ threw: false, status: 0, text: "" }), { kind: "uncertain", why: "MFL didn't answer" });
  t.deepEqual(L.lineupWriteOutcome({ status: 503, text: "Service Unavailable" }), { kind: "uncertain", why: "MFL answered HTTP 503" });
  t.deepEqual(L.lineupWriteOutcome({ status: 408, text: "" }), { kind: "uncertain", why: "MFL answered HTTP 408" });
  t.deepEqual(L.lineupWriteOutcome({ status: 200, text: '{"status":"OK"}' }), { kind: "saved", why: "" });
  t.equal(L.lineupWriteOutcome({ status: 200, text: '{"error":{"$t":"Player is on a bye week"}}' }).kind, "rejected", "MFL said why: the owner fixes it");
  t.equal(L.lineupWriteOutcome({ status: 302, text: "" }).kind, "rejected", "a redirect means MFL didn't take the POST");
  t.equal(L.lineupWriteOutcome({ status: 403, text: "" }).kind, "rejected");
  t.match(L.LINEUP_UNCERTAIN_ERROR, /may or may not have saved\. Check on MFL before you try again\./);
});

test("MFL's Lineup Details address: this team, this week", () => {
  t.equal(L.mflLineupDetailsUrl("2026", "74598", "0003", "14"), "https://www48.myfantasyleague.com/2026/options?L=74598&O=210&FRANCHISE=0003&W=14");
});

test("the alert text: who, which week, what happened, where to look; no cookie or MFL reply", () => {
  const a = L.lineupUncertainAlert({ franchiseId: "0003", franchiseName: "Team Three", season: "2026", week: "13", leagueId: "74598",
    why: "MFL answered HTTP 503", starterCount: 18, page: "Game Day" });
  t.match(a, /^⚠️ \*\*Lineup save not confirmed\*\* · Team Three \(0003\) · Week 13, 2026\n/);
  t.match(a, /The lineup was sent to MFL, but MFL answered HTTP 503, so it may or may not have saved\./);
  t.match(a, /Sent from Game Day: 18 starters\./);
  t.match(a, /The owner was told: "Couldn't confirm your lineup\. Check on MFL before you try again\."/);
  // Keith 2026-12-07 link review: the affected team's Lineup Details for that week, not the league home page
  t.match(a, /Did it land\? MFL's Lineup Details for this team, Week 13 \(every save attempt with its time\): https:\/\/www48\.myfantasyleague\.com\/2026\/options\?L=74598&O=210&FRANCHISE=0003&W=13$/);
  t.doesNotMatch(a, /\/home\//);
  t.doesNotMatch(a, /MFL_USER_ID|cookie|tok-/i);
  t.deepEqual(L.lineupUncertainIncident({ franchiseId: "0003", season: "2026", week: "13", starters: ["1", "2"] }),
    { alertKey: "lineup_uncertain_0003", batch: ["wk:2026-13", "1", "2"] });
});

// ── the real worker ──
const now = Math.floor(Date.now() / 1000);
let MODE = "ok";
const sent = [];
const WHO = { "tok-owner": { "74598": "0003" } };
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input && input.url ? input.url : input)); const method = (init.method || "GET").toUpperCase();
  const headers = new Headers(init.headers || {}); const tok = (/MFL_USER_ID=([^;]+)/.exec(headers.get("cookie") || "") || [])[1] || "";
  sent.push({ method, url, body: init.body ? String(init.body) : "" });
  if (url.hostname === "discord.com") return Response.json(/\/users\/@me\/channels$/.test(url.pathname) ? { id: "dm-channel" } : { id: "msg" });
  if (!/myfantasyleague\.com$/.test(url.hostname)) return Response.json({});
  const type = url.searchParams.get("TYPE"), lg = url.searchParams.get("L"), mine = WHO[tok] || {};
  if (/\/import$/.test(url.pathname) && type === "lineup") {
    if (MODE === "throw") throw new Error("Network connection lost.");
    if (MODE === "503") return new Response("Service Unavailable", { status: 503 });
    if (MODE === "bye") return Response.json({ error: { $t: "Error(s) submitting lineup:<br>Ja'Marr Chase is on a bye week." } });
    return Response.json({ status: "OK" });
  }
  if (type === "myleagues") return Response.json({ leagues: { league: Object.entries(mine).map(([league_id, franchise_id]) => ({ league_id, franchise_id, franchise_name: "Team Three" })) } });
  if (type === "league") return Response.json({ league: { id: lg, endWeek: "17", franchises: { franchise: [{ id: "0003", name: "Team Three" }] } } });
  if (type === "liveScoring") return Response.json({ liveScoring: { week: "13", matchup: [{ franchise: [{ id: "0003", gameSecondsRemaining: "1800" }] }] } });
  if (type === "nflSchedule") return Response.json({ nflSchedule: { week: "13", matchup: [{ kickoff: String(now - 86400) }, { kickoff: String(now + 3600) }] } });
  return Response.json({ status: "OK" });
};
const quiet = { log: console.log, warn: console.warn, error: console.error };
const worker = (await import(pathToFileURL(path.join(ROOT, "worker", "src", "index.js")).href)).default;
const db = makeD1({});
const mdir = path.join(ROOT, "worker", "migrations");
for (const f of fs.readdirSync(mdir).filter((f) => f.endsWith(".sql")).sort()) {
  try { db.raw.exec(fs.readFileSync(path.join(mdir, f), "utf8")); } catch { try { db.raw.exec("ROLLBACK"); } catch {} }
}
const env = { UPS_MFL_DB: db, TWB_OUTBOX_DB: db, MFL_COOKIE: "MFL_USER_ID=FAKE", MFL_APIKEY: "FAKE", LEAGUE_ID: "74598", YEAR: "2026",
  DISCORD_BOT_TOKEN: "FAKE", COMMISH_DISCORD_USER_ID: "111111111111111111,222222222222222222" };
const ctx = { waitUntil() {}, passThroughOnException() {} };
env.SELF = { fetch: async (u, i) => worker.fetch(new Request(String(u), i), env, ctx) };

async function submit(mode, starters = ["15000", "16000"], client = "gameday") {
  MODE = mode; sent.length = 0;
  console.log = console.warn = console.error = () => {};
  try {
    const res = await worker.fetch(new Request("https://worker.test/api/submit-lineup?L=74598&YEAR=2026&MFL_USER_ID=tok-owner", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ franchiseId: "0003", week: "13", starters, client }) }), env, ctx);
    const body = await res.json();
    const dms = sent.filter((s) => s.url.hostname === "discord.com" && /\/messages$/.test(s.url.pathname)).map((s) => JSON.parse(s.body).content);
    const imports = sent.filter((s) => /\/import$/.test(s.url.pathname));
    return { status: res.status, body, dms, imports };
  } finally { Object.assign(console, quiet); }
}

test("worker: MFL never answers -> write_uncertain, Check-on-MFL link, one DM to each commissioner account", async () => {
  const r = await submit("throw");
  t.equal(r.imports.length, 1, "the write was sent once");
  t.equal(r.status, 502);
  t.equal(r.body.code, "write_uncertain");
  t.equal(r.body.error, L.LINEUP_UNCERTAIN_ERROR);
  t.equal(r.body.native_link, "https://www48.myfantasyleague.com/2026/options?L=74598&O=210&FRANCHISE=0003&W=13", "the owner's Lineup Details for the attempted week");
  t.equal(r.body.commish_alerted, true);
  t.equal(r.dms.length, 2, "both configured commissioner accounts");
  t.match(r.dms[0], /Lineup save not confirmed\*\* · Team Three \(0003\) · Week 13, 2026/);
  t.match(r.dms[0], /but MFL didn't answer, so it may or may not have saved/);
  t.match(r.dms[0], /Sent from Game Day: 2 starters\./);
  t.doesNotMatch(r.dms[0], /tok-owner|MFL_USER_ID|Network connection lost/, "no session or raw error text in the DM");
  fs.writeFileSync(process.env.UPS_ALERT_SAMPLE_OUT || "/dev/null", r.dms[0]);
});

test("worker: the same lineup again is the same incident (no second DM); a different lineup is a new one", async () => {
  const again = await submit("throw");
  t.equal(again.body.code, "write_uncertain");
  t.equal(again.dms.length, 0, "a retry of the same incident within 24 h sends no DM");
  t.equal(again.body.commish_alerted, false);
  const other = await submit("503", ["15000", "17000"], "classic");
  t.equal(other.body.code, "write_uncertain");
  t.equal(other.body.why, "MFL answered HTTP 503");
  t.equal(other.dms.length, 2, "new starters: a new incident");
  t.match(other.dms[0], /but MFL answered HTTP 503/);
  t.match(other.dms[0], /Sent from the Classic app: 2 starters\./);
});

test("worker: an ordinary rejection explains itself and alerts nobody; a clean save alerts nobody", async () => {
  const bye = await submit("bye", ["15000", "18000"]);
  t.equal(bye.body.ok, false);
  t.equal(bye.body.code, "mfl_rejected");
  t.match(bye.body.error, /Ja'Marr Chase is on a bye week\./);
  t.equal(bye.dms.length, 0, "no alert for a rejection");
  const ok = await submit("ok", ["15000", "19000"]);
  t.equal(ok.status, 200);
  t.equal(ok.body.ok, true);
  t.equal(ok.dms.length, 0);
});

test("Classic and Game Day: write_uncertain and no answer show the shared dialog; rejections keep the fix-it reason", () => {
  const rm = fs.readFileSync(path.join(ROOT, "site", "shared", "lineup_result_modal.js"), "utf8");
  t.match(rm, /title: "Couldn't confirm your lineup",/);
  t.match(rm, /body: "It may or may not have saved on MFL\. Check on MFL before you try again\.",/);
  t.match(rm, /label: "Check on MFL"/);
  t.match(rm, /hint: o\.alerted \? "The commissioner has been told\." : ""/);
  t.ok(rm.includes("myfantasyleague\\.com\\//i.test(String(opts.link.href"), "the button opens only an MFL address");
  const m = fs.readFileSync(path.join(ROOT, "site", "m", "views", "lineup.js"), "utf8");
  const gd = fs.readFileSync(path.join(ROOT, "site", "gameday", "gameday.html"), "utf8");
  for (const [name, src] of [["classic", m], ["gameday", gd]]) {
    t.match(src, /=== "write_uncertain"/, name + " recognizes write_uncertain");
    t.match(src, /RM\.uncertain\(\{ reason: /, name + " uses the shared dialog");
    t.match(src, /No answer from the UPS server/, name + ": no answer at all is uncertain too");
    t.doesNotMatch(src, /Couldn't reach MFL/, name + ": the old wording is gone");
  }
  t.match(m, /client: "classic"/); t.match(gd, /client: "gameday"/);
  // a dropped connection (no worker answer) builds the same address the worker gives: this team, the week that was sent
  t.match(m, /href: mflLineupHref\(fid, luWeek\), alerted: false \}/); t.match(gd, /href: mflLineupHref\(fid, wk\), alerted: false \}/);
  for (const src of [m, gd]) t.match(src, /"&O=210&FRANCHISE=" \+ encodeURIComponent\(String\(fid \|\| ""\)\) \+ "&W=" \+ encodeURIComponent\(String\(week \|\| ""\)\)/);
});

await run("lineup_write_uncertain");
