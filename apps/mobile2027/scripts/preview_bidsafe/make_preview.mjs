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
${link("skip", "<b>2 · A blocked middle group.</b> Group 2 doesn't fit; group 3 would, but waits")}
</ol>
<p>Same 29 of 30, plus a group 3 that swaps one of your active players (so it would fit by itself). Pop-up: <b>Group 2 could put you over the roster limit</b>. <b>Sends: Group 1</b> only. <b>Stays here as drafts, Not sent: Groups 2 and 3</b>. Group 3 says <b>Held to keep its order. Group 2 isn't being sent, so group 3 waits behind it.</b> Why: MFL numbers groups by position, so sending group 3 alone would have it held as group 2 (seen on the real test league). Button: <b>Submit group 1</b>.</p>
<ol start="3">
${link("cap", "<b>3 · Salary cap.</b> Five groups, none with a drop; group 5 is $2,000 over")}
</ol>
<p>Pop-up: <b>group 5 could put you $2,000 over the cap</b>. <b>Sends: Groups 1–4</b>. <b>Stays: Group 5</b>. Button: <b>Submit groups 1–4</b>.</p>
<ol start="4">
${link("never", "<b>4 · A bid too big even on its own.</b> Group 2 can never fit; groups 3 and 4 wait")}
</ol>
<p>Four groups, $10,000 of room. Group 2 (no drop, $15,000) is blocked: <b>$5,000 over your $10,000 cap room even on its own</b>. Group 3 (with a drop) and group 4 are held to keep their order. <b>Sends: Group 1</b>; groups 2, 3 and 4 stay drafts, each with its reason.</p>
<ol start="5">
${link("verify", "<b>5 · Cap space can't be verified.</b> Cut prices unreadable")}
</ol>
<p>Group 2 uses a drop whose cut price can't be read, so it can't be verified. Group 3 ($15,000) can never fit. The pop-up says <b>Couldn't verify cap space for group 2</b> and offers <b>Try again</b> first (it fails again here), then <b>Submit anyway: groups 1 and 2</b>. Group 3 is not sent even with the override.</p>
<ol start="6">
${link("older", "<b>6 · An already-saved MFL round.</b> Group 2 is on MFL; your change to it doesn't fit")}
</ol>
<p>MFL holds group 1 (Rudolph $1K) and group 2 (Linebacker $1K). You raised group 1 to $2K (fits) and changed group 2 to Quiet $5K (does not). Groups 3 and 4 would each fit but wait. Pop-up: <b>Sends: Group 1</b> only; <b>Stays: Groups 2, 3 and 4</b>. Group 2 says <b>The older version stays active on MFL (Linebacker $1K). Your edit stays unsent.</b> Pretend-send, then tap <b>Market</b> &gt; <b>Bids</b>: MFL still holds the old group 2. Nothing already saved is replaced unless you send that edit yourself.</p>
<ol start="7">
${link("saved", "<b>7 · Already saved on MFL.</b> The screenshot's two groups, saved")}
</ol>
<p>Tap <b>Market</b>, then <b>Bids</b>. Group 2 says it is saved but may not fit, with <b>Withdraw group 2</b>. That asks first; nothing is sent from the note itself.</p>
<ol start="8">
${link("needdrop", "<b>8 · Full roster, a bid with no drop.</b> 30 of 30; group 2 is held and group 3 waits")}
</ol>
<p>Group 1 drops an active player (a swap, 30 of 30) and goes. Group 2 (Aiyuk, no drop) <b>needs an active player to drop</b>. Group 3 also swaps a player but waits behind group 2. <b>Sends: Group 1</b>; <b>Stays here as drafts, Not sent: Groups 2 and 3</b>.</p>
<ol start="9">
${link("capnone", "<b>9 · The cap balance can't be read.</b> No cap figure at all")}
</ol>
<p>The sheet says <b>Couldn't verify cap space</b> before you tap Submit. Submit then asks: <b>Try again</b> first (it can't read it again here), then one <b>Submit anyway: groups 1 and 2</b>, with each group listed and a drop's roster effect shown. A known roster or cap problem still holds its own group.</p>
<ol start="10">
${link("first", "<b>10 · The FIRST group is blocked.</b> Nothing is sent")}
</ol>
<p>30 of 30. Group 1 has no drop, so it needs one. Groups 2 and 3 each swap a player and would fit on their own, but each says <b>Held to keep its order. Group 1 isn't being sent</b>. The pop-up says <b>Nothing would be sent</b> and has no send button.</p>
<ol start="11">
${link("gap", "<b>11 · An empty group before a draft.</b> Groups 1 and 3, no group 2")}
</ol>
<p>MFL numbers groups by position, so a group 3 sent with no group 2 would be held as group 2. Group 3 says <b>Group 2 has no bids, and MFL numbers groups by position</b> and is held; <b>Sends: Group 1</b>.</p>
<ol start="12">
${link("shared", "<b>12 · NEW (2026-12-10): the same drop in two groups.</b> The owner's case: it now goes")}
</ol>
<p>30 of 30. MFL already holds group 1: Rudolph, Linebacker and Wallace at $15K, each with its own drop. You're adding group 2: Aiyuk $1K, dropping the same player as Wallace. Before this fix the app said group 2 would make 31 and held it. Now the sheet says <b>30 of 30</b> and shows a plain note: <b>[player] is the drop for Harrison Wallace (group 1) and Brandon Aiyuk (group 2). MFL can drop him only once, so if one is awarded, the other is skipped.</b> Tap <b>Submit to MFL</b>: no pop-up, group 2 pretend-sends, and <b>Market</b> &gt; <b>Bids</b> shows both groups.</p>
<p class="mu">Where an older version of a group is already on MFL and your change isn't sent, the group says so: <b>The older version stays active on MFL</b>. See example 6.</p>
<p class="mu">Not verified here: real iPhone Safari; the signed-in MFL session; what MFL does when waivers actually run; sending a group that is ahead of an empty or held group is exactly what the app now avoids, because the one real test (2026-12-09) showed MFL renumbers it.</p>
</main></body></html>
`;
fs.writeFileSync(path.join(out, "preview.html"), page);
fs.writeFileSync(path.join(out, "review_page.css"), "body{margin:0;background:#101418;color:#eef2f6;font:16px/1.45 -apple-system,system-ui,sans-serif}main{max-width:520px;margin:0 auto;padding:18px 16px 40px}h1{font-size:20px;margin:0 0 10px}a{color:#7cc4ff;font-weight:700}ol{padding-left:22px;margin:14px 0 6px}li{margin:0}p{margin:6px 0 10px}.mu{color:#9fb0c0;font-size:13px}\n");
console.log("review copy written to " + out);
