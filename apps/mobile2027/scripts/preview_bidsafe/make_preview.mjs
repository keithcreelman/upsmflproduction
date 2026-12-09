#!/usr/bin/env node
// Review copy of the blind-bid safeguard (decisions file §2): takes a Beta bundle (build.mjs --beta --bundle <dir>) and makes a folder that reads
// RECORDED data only and cannot send anything. It adds, to a COPY: preview_guard.js (refuses every non-GET), preview_fixture.js (answers every
// cross-origin address in the page from preview_data.js), preview_bidsafe.css, preview_data.js (the public sample team and cap read from
// tests/fixtures/mobile2027/public_reads.json) and preview.html (the three scenarios, with what to tap). The bundle itself is not changed.
//   node apps/mobile2027/scripts/build.mjs --beta --bundle /tmp/beta && node apps/mobile2027/scripts/preview_bidsafe/make_preview.mjs /tmp/beta /tmp/beta-review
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
// a bundled build holds config.js inside v/<version>/app.js; an unbundled one has config.js
const cfgFile = fs.existsSync(path.join(out, "config.js")) ? path.join(out, "config.js") : path.join(out, (fs.readFileSync(path.join(out, "index.html"), "utf8").match(/<script src="(v\/[^"]+\/app\.js)">/) || [])[1] || "config.js");
const cfg = fs.readFileSync(cfgFile, "utf8");
const pickCfg = (k) => (cfg.match(new RegExp(k + ':\\s*"([^"]*)"')) || [])[1] || "";
const data = { roster_workbench: FX.roster_workbench, league: FX.league, weekly_results: FX.weekly_results, cap_penalty: FX.cap_penalty, current_lineup_week: FX.current_lineup_week, config: { leagueId: pickCfg("leagueId"), season: pickCfg("season") } };
fs.writeFileSync(path.join(out, "preview_data.js"), "window.UPS_PREVIEW_DATA = " + JSON.stringify(data) + ";\n");
for (const f of ["preview_guard.js", "preview_fixture.js", "preview_bidsafe.css"]) fs.copyFileSync(path.join(HERE, f), path.join(out, f));

let html = fs.readFileSync(path.join(out, "index.html"), "utf8");
const i = html.indexOf("<script");
if (i < 0 || html.indexOf("preview_guard.js") >= 0) { console.error("index.html has no <script, or is already a review copy"); process.exit(1); }
// the guard goes before the page's first script; the recorded worker after it (still before the app)
html = html.slice(0, i) + '<script src="preview_guard.js"></script>\n<script src="preview_data.js"></script>\n<script src="preview_fixture.js"></script>\n' + html.slice(i);
if (html.indexOf("</head>") < 0) { console.error("index.html has no </head>"); process.exit(1); }
html = html.replace("</head>", '<link rel="stylesheet" href="preview_bidsafe.css">\n</head>').replace(/<title>[^<]*<\/title>/, "<title>UPS 2.0 BETA · REVIEW COPY (bid safeguard)</title>");
fs.writeFileSync(path.join(out, "index.html"), html);

const link = (s, label) => '<li><a href="./?preview=' + s + '">' + label + "</a></li>";
const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Bid safeguard review</title><meta name="robots" content="noindex,nofollow">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; base-uri 'none'; form-action 'none'">
<link rel="stylesheet" href="preview_bidsafe.css"><link rel="stylesheet" href="review_page.css"></head>
<body><main>
<h1>Blind-bid safeguard: review copy</h1>
<p><b>Nothing here is real.</b> It runs on a recorded sample team, and nothing you tap is sent to MFL or the UPS server. Reloading a scenario starts it over.</p>
<ol>
${link("roster", "<b>1 · The screenshot case.</b> 29 of 30 players, two groups built (each adds a player, no drop), never sent")}
</ol>
<p>It opens on your two unsent groups (group 1: Rudolph $1K, group 2: Aiyuk $1K, both with no drop). Group 2 is amber: group 1 would make 30 of 30, group 2 would make 31. Tap <b>Submit to MFL (1 of 2 groups)</b>. The pop-up says why and lists <b>Sent when you tap Submit</b> (group 1 only, with its drop) and <b>Stays here to edit</b> (group 2). Try <b>Submit the 1 group that fits</b> (it is only pretend-sent): group 1 shows as saved, group 2 stays a draft marked <b>Not sent</b>. Or try <b>Go back to editing</b> and pick a drop, or move the bid to group 1.</p>
<ol start="2">
${link("cap", "<b>2 · Cap over by $2,000.</b> Five groups already built, never sent")}
</ol>
<p>It opens on your five unsent groups. Group 5 is amber. Every bid has no drop. Tap <b>Submit to MFL (4 of 5 groups)</b>. The pop-up says <b>group 5 could put you $2,000 over the cap</b> and lists <b>Sent when you tap Submit</b> (groups 1–4, each bid and drop) and <b>Stays here to edit</b> (group 5). Try <b>Submit the 4 groups that fit</b>, <b>Go back to editing</b> or <b>Remove Group 5</b>.</p>
<ol start="3">
${link("saved", "<b>3 · Already saved on MFL.</b> The screenshot's two groups, saved")}
</ol>
<p>Tap <b>Market</b>, then <b>Bids</b>. Group 2 says it is saved but may not fit, with <b>Withdraw group 2</b>. That asks first; nothing is sent from the note itself.</p>
<p class="mu">Not verified here: real iPhone Safari; the signed-in MFL session; what MFL does when waivers actually run.</p>
</main></body></html>
`;
fs.writeFileSync(path.join(out, "preview.html"), page);
fs.writeFileSync(path.join(out, "review_page.css"), "body{margin:0;background:#101418;color:#eef2f6;font:16px/1.45 -apple-system,system-ui,sans-serif}main{max-width:520px;margin:0 auto;padding:18px 16px 40px}h1{font-size:20px;margin:0 0 10px}a{color:#7cc4ff;font-weight:700}ol{padding-left:22px;margin:14px 0 6px}li{margin:0}p{margin:6px 0 10px}.mu{color:#9fb0c0;font-size:13px}\n");
console.log("review copy written to " + out);
