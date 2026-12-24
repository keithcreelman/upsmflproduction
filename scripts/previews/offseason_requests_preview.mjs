#!/usr/bin/env node
// Builds a one-file, simulated preview of the offseason requests: the REAL owner section and the REAL commissioner list,
// answered by the REAL worker handler running in the page over an in-memory database and a pretend MFL. It contacts nothing.
//   node scripts/previews/offseason_requests_preview.mjs <out.html>        (needs esbuild: npx downloads it, or set ESBUILD=<path>)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const out = process.argv[2];
if (!out) { console.error("usage: node scripts/previews/offseason_requests_preview.mjs <out.html>"); process.exit(2); }

const args = [path.join(ROOT, "worker/src/offseason_requests.js"), "--bundle", "--format=iife", "--global-name=OSR"];
const server = execFileSync(process.env.ESBUILD || "npx", process.env.ESBUILD ? args : ["--yes", "esbuild@0.25.0", ...args], { encoding: "utf8", maxBuffer: 1e8 });
const commish = read("site/commish/commish_settings.html");
const commishCss = /<style>([\s\S]*?)<\/style>/.exec(commish)[1].replace(":root", ":host");
const from = commish.indexOf("  function offseasonRequestsHtml(d) {"), to = commish.indexOf("  // Commissioner entries that passed over a deadline");
if (from < 0 || to < from) throw new Error("the commissioner list moved in commish_settings.html");

const page = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Offseason requests preview</title>
<meta name="claude:search" content="A simulated preview of a fantasy league page where a team sends an offseason contract request and gets a receipt. Controls switch the clock, the signed-in team and outages. Sample names, draft wording, nothing is sent.">
<style>${read("site/m/app.css")}
html,body{height:auto;overflow:auto;position:static}body{background:var(--bg);color:var(--fg)}
.pv{max-width:560px;margin:0 auto;padding-bottom:40px}
.pv-bar{margin:12px;padding:12px;border:2px dashed #fbbf24;border-radius:10px;background:#1a2230}
.pv-bar p{margin:0 0 8px;font-size:14px;line-height:1.45}.pv-bar label{display:block;margin-top:8px;font-size:13px}
.pv-bar select{width:100%;min-height:44px;font-size:16px;background:#0e1320;color:#e8edf5;border:1px solid #3a455c;border-radius:8px;padding:8px}
.pv h2{margin:22px 14px 0;font-size:16px}.pv-c{padding:12px}
</style></head><body><div class="pv">
<section class="pv-bar" id="bar"><p><b>Preview. Nothing here is real or sent.</b> Sample teams and players. The wording is a draft.</p>
<label for="pv-time">Pretend it is</label><select id="pv-time"><option value="before">One second before the opening</option><option value="open">Jan 8, 2027, 8:00 PM ET, the opening</option><option value="after" selected>One minute after the opening</option><option value="closing">One minute before closing (wait and watch it close)</option><option value="closed">After closing</option></select><p style="margin-top:8px">The closing time here, Jan 10, 2027, 8:00 PM ET, is made up. None has been decided.</p>
<label for="pv-who">Signed in as</label><select id="pv-who"><option value="0001" selected>Sample Team A</option><option value="0002">Sample Team B</option><option value="">Nobody</option></select>
<label for="pv-on">Switched on</label><select id="pv-on"><option value="all" selected>All four kinds</option><option value="tag">Tags only</option><option value="none">Nothing (as it would ship)</option><option value="moved">Closed: the permanent page took over</option></select>
<label for="pv-bad">Something is broken</label><select id="pv-bad"><option value="" selected>Everything works</option><option value="rosters">MFL rosters can't be read</option><option value="mfl">MFL is down</option><option value="db">Saving fails</option><option value="lost">The answer gets lost once</option></select></section>
<h2>What the owner sees</h2><div id="owner"></div>
<h2>What the commissioner sees</h2><div class="pv-c" id="commish"></div>
</div>
<script>${server}</script>
<script>${read("site/m/offseason_requests.js")}</script>
<script>{
const $ = (id) => document.getElementById(id), OPEN = Date.parse("2027-01-09T01:00:00Z"), CLOSE = Date.parse("2027-01-11T01:00:00Z");
const TIMES = { before: OPEN - 1000, open: OPEN, after: OPEN + 60000, closing: CLOSE - 60000, closed: CLOSE + 60000 };
const TEAMS = { "0001": "Sample Team A", "0002": "Sample Team B" };
const PLAYERS = { "0001": [["101", "Alex Sample", "WR"], ["102", "Blake Example", "QB"], ["103", "Casey Placeholder", "LB"]], "0002": [["201", "Drew Sample", "RB"], ["202", "Evan Example", "TE"]] };
// The few statements the handler sends, over a Map. The tests run the same code on real SQLite.
const rows = new Map();
let lose = false, page = null;
const db = { prepare(sql) { return { bind: (...a) => {
  const go = () => { if ($("pv-bad").value === "db") throw new Error("simulated: the database is down"); };
  const within = (lo, hi) => [...rows].filter(([k]) => k >= lo && k < hi).map(([key, r]) => ({ key, ...r }));
  return { async first() { go(); return rows.get(a[0]) || null; },
    async all() { go(); return { results: [0, 2, 4].flatMap((i) => within(a[i], a[i + 1])) }; },
    async run() { go(); if (a.length > 3) { const day = within(a[4], a[5]).filter((r) => r.updated_at >= a[6]); if (day.filter((r) => r.updated_at >= a[3]).length >= a[7] || day.length >= a[8]) return; }
      if (!rows.has(a[0])) rows.set(a[0], { value: a[1], updated_at: a[2] }); } }; } }; } };
let started = Date.now();
const now = () => { const at = $("pv-time").value; return TIMES[at] + (at === "before" ? 0 : Date.now() - started); };
const env = () => { const on = $("pv-on").value, e = { UPS_MFL_DB: db, LEAGUE_ID: "1", COMMISH_API_KEY: "preview", OFFSEASON_REQUEST_SEASON: "2027", OFFSEASON_REQUESTS_MOVED_TO: on === "moved" ? "Use the new Contracts page." : "" };
  for (const t of ["TAG", "EXTENSION", "RESTRUCTURE", "ROOKIE_OPTION"]) { e["OFFSEASON_REQUEST_" + t + "_ENABLED"] = on === "none" || (on === "tag" && t !== "TAG") ? "0" : "1"; e["OFFSEASON_REQUEST_" + t + "_OPENS_AT"] = "2027-01-09T01:00:00Z"; e["OFFSEASON_REQUEST_" + t + "_CLOSES_AT"] = "2027-01-11T01:00:00Z"; }
  return e; };
const mfl = async (u) => { const bad = $("pv-bad").value, who = $("pv-who").value; if (bad === "mfl" || (bad === "rosters" && /rosters/.test(u))) throw new Error("simulated: MFL is down");
  return Response.json(/myleagues/.test(u) ? { leagues: { league: [{ league_id: "1", franchise_id: who }] } } : { rosters: { franchise: Object.keys(PLAYERS).map((id) => ({ id, player: PLAYERS[id].map((p) => ({ id: p[0] })) })) } }); };
const server = async (u, i = {}) => { const request = new Request(u, { method: i.method || "GET", body: i.body, headers: i.headers });
  return OSR.handleOffseasonRequests({ request, url: new URL(u), env: env(), activeSeason: async () => ({ ok: true, season: "2026" }), fetchImpl: mfl, nowMs: now }); };
const send = async (u, i) => { await new Promise((r) => setTimeout(r, 250)); const r = await server(u, i); setTimeout(commissioner, 0);
  if (i.body && $("pv-bad").value === "lost" && !lose) { lose = true; throw new Error("simulated: the answer was lost"); }
  return { json: async () => JSON.parse(JSON.stringify(r.body)) }; };
function owner() { const box = document.createElement("div"), who = $("pv-who").value; $("owner").replaceChildren(box); lose = false;
  page = UPS_OFFSEASON_REQUESTS.mount(box, { workerBase: "https://preview.invalid", leagueId: "1", token: () => who && "preview", players: (PLAYERS[who] || []).map((p) => ({ id: p[0], name: p[1], position: p[2] })), fetch: send });
  return page.load().then(() => { if (!box.textContent.trim()) box.innerHTML = '<p style="margin:12px 14px;color:var(--fg-muted);font-size:14px">(Nothing is shown. The Contracts page looks as it does today.)</p>'; }); }
const esc = (v) => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const franchiseName = (f) => TEAMS[f] || f;
${commish.slice(from, to)}
const shadow = $("commish").attachShadow({ mode: "open" });
async function commissioner() { const r = await server("https://preview.invalid/api/offseason-requests/all?APIKEY=preview");
  shadow.innerHTML = "<style>${commishCss.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, " ")}</style>" + (r.http === 200 ? offseasonRequestsHtml(r.body) : '<div class="fo-card">' + esc(r.body.message) + "</div>"); }
$("bar").addEventListener("change", (e) => { if (e.target.id === "pv-time") started = Date.now(); owner(); commissioner(); });
(async () => { $("pv-who").value = "0002"; await server("https://preview.invalid/api/offseason-requests/submit?MFL_USER_ID=x", { method: "POST", body: JSON.stringify({ submission_id: "sample-0001", kind: "extension", player_id: "202", player_name: "Evan Example", terms: { years: "2" } }) }); $("pv-who").value = "0001";
  await owner(); await commissioner(); })();
}</script></body></html>`;
fs.writeFileSync(out, page);
console.log(`${out}  ${Math.round(page.length / 1024)} KB`);
