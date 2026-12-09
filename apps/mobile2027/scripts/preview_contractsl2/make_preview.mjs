#!/usr/bin/env node
// Review copy of the compact Team › Contracts header (Layout 2, Keith 2026-12-09): takes a Beta bundle built with
//   node apps/mobile2027/scripts/build.mjs --beta --bundle <dir>   (the safety is preview_guard.js, which refuses every non-GET; --review would also switch off the sign-in that the owner view of this header needs)
// and makes a folder that reads RECORDED data only and cannot send anything. It adds to a COPY: preview_guard.js (refuses every non-GET),
// preview_fixture.js (answers every cross-origin address from preview_data.js), preview_contractsl2.css, preview_data.js (the public sample
// team and cap from tests/fixtures/mobile2027/public_reads.json) and preview.html (the two scenarios). The bundle itself is not changed.
//   node apps/mobile2027/scripts/preview_contractsl2/make_preview.mjs /tmp/beta /tmp/beta-review
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..", "..", "..", "..");
const [src, out] = process.argv.slice(2).map((p) => p && path.resolve(p));
if (!src || !out || src === out) { console.error("usage: make_preview.mjs <beta bundle dir> <output dir>"); process.exit(2); }
if (!fs.existsSync(path.join(src, "index.html"))) { console.error("no index.html in " + src); process.exit(2); }
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(src, out, { recursive: true });

const FX = JSON.parse(fs.readFileSync(path.join(REPO, "tests", "fixtures", "mobile2027", "public_reads.json"), "utf8"));
const WB = JSON.parse(fs.readFileSync(path.join(HERE, "workbench_public.json"), "utf8"));   // the public roster-workbench read of 2026-12-09 (with the cap lines the older test fixture lacks)
const data = { roster_workbench: WB, league: FX.league, weekly_results: FX.weekly_results, cap_penalty: FX.cap_penalty, current_lineup_week: FX.current_lineup_week };
fs.writeFileSync(path.join(out, "preview_data.js"), "window.UPS_PREVIEW_DATA = " + JSON.stringify(data) + ";\n");
for (const f of ["preview_guard.js", "preview_fixture.js", "preview_contractsl2.css"]) fs.copyFileSync(path.join(HERE, f), path.join(out, f));

let html = fs.readFileSync(path.join(out, "index.html"), "utf8");
const i = html.indexOf("<script");
if (i < 0 || html.indexOf("preview_guard.js") >= 0) { console.error("index.html has no <script, or is already a review copy"); process.exit(1); }
html = html.slice(0, i) + '<script src="preview_guard.js"></script>\n<script src="preview_data.js"></script>\n<script src="preview_fixture.js"></script>\n' + html.slice(i);
if (html.indexOf("</head>") < 0) { console.error("index.html has no </head>"); process.exit(1); }
html = html.replace("</head>", '<link rel="stylesheet" href="preview_contractsl2.css">\n</head>').replace(/<title>[^<]*<\/title>/, "<title>UPS 2.0 BETA · REVIEW COPY (Contracts header)</title>");
fs.writeFileSync(path.join(out, "index.html"), html);

const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Contracts header review</title><meta name="robots" content="noindex,nofollow">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; base-uri 'none'; form-action 'none'">
<link rel="stylesheet" href="review_page.css"></head>
<body><main>
<h1>Team › Contracts: compact header (review copy)</h1>
<p><b>View only.</b> It runs on a recorded public team (Blake Bombers) and nothing you tap is sent to MFL or the UPS server. Reloading starts it over.</p>
<ol>
<li><a href="./?preview=inseason"><b>1 · In season</b></a>: cap space, <b>MYM used 2 of 4 · 2 left</b>, <b>4 players eligible now</b>, and the next deadline.</li>
<li><a href="./?preview=offseason"><b>2 · Offseason</b></a> (an illustration with next season's real dates): <b>Tags: Offense 0 of 1 · Defense/ST 1 of 1</b> and <b>Restructures 1 of 3 through Sep 5</b>.</li>
</ol>
<p>Open the link, tap <b>Team</b>, then <b>Contracts</b>. On the card, tap <b>Cap details</b> (Total cap, Breakdown, 2027 and 2028, All teams) or <b>Draft picks</b>, and tap the <b>Next</b> line to list who is due. At the bottom of the list, <b>Extension history and completed moves</b> opens League › Transactions › Contracts.</p>
<p><b>What is simulated.</b> Items marked <b>Simulated</b> on screen are made up for this review: the offseason tag and restructure counts (the Worker has no route that reports them yet), the Worker's MYM count (it needs a sign-in), and the pickup dates that make Extend and MYM show. The roster, salaries and cap are the league's recorded public data.</p>
<p class="mu">Not verified here: real iPhone Safari; the signed-in MFL session; the Worker's own counts.</p>
</main></body></html>
`;
fs.writeFileSync(path.join(out, "preview.html"), page);
fs.writeFileSync(path.join(out, "review_page.css"), "body{margin:0;background:#101418;color:#eef2f6;font:16px/1.45 -apple-system,system-ui,sans-serif}main{max-width:520px;margin:0 auto;padding:18px 16px 40px}h1{font-size:22px;line-height:1.2}a{color:#7cc4ff}li{margin:10px 0}.mu{color:#9aa7b4}\n");
console.log("review copy written to " + out);
