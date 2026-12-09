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
<p>Each example opens on groups already built and never sent. Tap <b>Submit to MFL</b> on the sheet. A pop-up (or card) says what is wrong, then lists <b>Sends</b> and <b>Stays here as drafts, Not sent</b> with every group and bid, <i>before</i> you confirm. Choosing the send button only pretend-sends in this page. Reload to start over.</p>
<ol>
${link("roster", "<b>1 · Roster limit.</b> 29 of 30 players; group 1 and group 2 each add a player, no drop")}
</ol>
<p>Group 1 would make 30 of 30; group 2 would make 31. Pop-up: <b>Sends: Group 1</b> (Rudolph $1K, no drop). <b>Stays here as drafts, Not sent: Group 2</b> (Aiyuk $1K, no drop). Tap <b>Submit group 1</b>: group 1 shows as saved, group 2 stays a draft marked <b>Not sent</b>. Or <b>Go back to editing</b> and pick a drop, or move the bid to group 1.</p>
<ol start="2">
${link("skip", "<b>2 · Groups 1 and 3 fit, group 2 doesn't.</b> Not a prefix")}
</ol>
<p>Same 29 of 30, plus a group 3 that swaps one of your active players (so it still fits). Pop-up: <b>Sends: Groups 1 and 3</b>. Group 1 has no drop, so it says it adds one (30 of 30); group 3 has a drop, so it says the drop frees a spot and adds none (still 30 of 30). <b>Stays: Group 2</b>. Button: <b>Submit groups 1 and 3</b>.</p>
<ol start="3">
${link("cap", "<b>3 · Salary cap.</b> Five groups, none with a drop; group 5 is $2,000 over")}
</ol>
<p>Pop-up: <b>group 5 could put you $2,000 over the cap</b>. <b>Sends: Groups 1–4</b>. <b>Stays: Group 5</b>. Button: <b>Submit groups 1–4</b>.</p>
<ol start="4">
${link("never", "<b>4 · A bid too big even on its own.</b> Group 2 can never fit; groups 1 and 3 do")}
</ol>
<p>Four groups, $10,000 of room. Group 2 (no drop, $15,000) is blocked: <b>$5,000 over your $10,000 cap room even on its own</b>. Group 4 ($20,000 with a drop) is blocked even with its drop counted. Group 3 has a drop and fits. Submit is not blocked: <b>Sends: Groups 1 and 3</b>; groups 2 and 4 stay drafts, each with its reason.</p>
<ol start="5">
${link("verify", "<b>5 · Cap space can't be verified.</b> Cut prices unreadable")}
</ol>
<p>Group 2 is $2,000 over the cap for sure (it never goes). Group 3 uses a drop whose cut price can't be read, so it can't be verified. The pop-up says <b>Couldn't verify cap space for group 3</b> and offers <b>Try again</b> first (it fails again here), then <b>Submit anyway: groups 1 and 3</b>. Group 2 is not sent even with the override.</p>
<ol start="6">
${link("older", "<b>6 · An older group 2 is already on MFL.</b> It still counts until withdrawn")}
</ol>
<p>MFL holds group 2 (Linebacker $1K). Your change to it (Quiet $5K) doesn't fit, so MFL's group 2 stays and still counts: group 3 would make 31. Group 4 swaps a player (a drop that frees a spot), so it fits even with MFL's group 2 counted. Pop-up: <b>Sends: Groups 1 and 4</b>; <b>Stays: Groups 2 and 3</b>; The group says <b>The older version stays active on MFL (Linebacker $1K). Your edit stays unsent.</b> <b>Undo my changes to Group 2</b> is a separate choice from withdrawing it from MFL.</p>
<ol start="7">
${link("saved", "<b>7 · Already saved on MFL.</b> The screenshot's two groups, saved")}
</ol>
<p>Tap <b>Market</b>, then <b>Bids</b>. Group 2 says it is saved but may not fit, with <b>Withdraw group 2</b>. That asks first; nothing is sent from the note itself.</p>
<ol start="8">
${link("needdrop", "<b>8 · Full roster, a bid with no drop.</b> 30 of 30; only that group is held")}
</ol>
<p>Group 1 (Rudolph, no drop) <b>needs an active player to drop</b>, because your roster is full. Groups 2 and 3 each drop an active player (a swap that frees a spot, so each adds none: 30 of 30). Submit is not blocked: <b>Sends: Groups 2 and 3</b>; <b>Stays here as drafts, Not sent: Group 1</b>. Go back to editing to pick a drop, move the bid, or remove the group.</p>
<ol start="9">
${link("capnone", "<b>9 · The cap balance can't be read.</b> No cap figure at all")}
</ol>
<p>The sheet says <b>Couldn't verify cap space</b> before you tap Submit. Submit then asks: <b>Try again</b> first (it can't read it again here), then one <b>Submit anyway: groups 1 and 2</b>, with each group listed and a drop's roster effect shown. A known roster or cap problem still holds its own group.</p>
<p class="mu">Where an older version of a group is already on MFL and your change isn't sent, the group says so: <b>The older version stays active on MFL</b>. See example 6.</p>
<p class="mu">Not verified here: real iPhone Safari; the signed-in MFL session; what MFL does when waivers actually run.</p>
</main></body></html>
`;
fs.writeFileSync(path.join(out, "preview.html"), page);
fs.writeFileSync(path.join(out, "review_page.css"), "body{margin:0;background:#101418;color:#eef2f6;font:16px/1.45 -apple-system,system-ui,sans-serif}main{max-width:520px;margin:0 auto;padding:18px 16px 40px}h1{font-size:20px;margin:0 0 10px}a{color:#7cc4ff;font-weight:700}ol{padding-left:22px;margin:14px 0 6px}li{margin:0}p{margin:6px 0 10px}.mu{color:#9fb0c0;font-size:13px}\n");
console.log("review copy written to " + out);
