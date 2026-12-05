// Reports (Keith 2026-12-04, #1619): sections "Fine for now let's build the injury report"; after seeing a 5th tab, "Let's keep it 4 ... embedded
// within the settings or have it pinned up top", then "I like it in the header no need to put in settings" (so Reports opens only from an icon
// beside 🔍 in every heading); the injury report
// "should follow the same structure and guidelines as our rules in canon for violations". lib/reports.js draws the worker's /api/lineup-check
// answer (the Saturday Injury Report's engine). Proven: the hub shows the approved sections (only those with a report are tappable); Part 1 is
// "Opens when ... posts" before the Saturday post and never names a starter then; after it, the worker's own sentences, "Possible violation"
// (never counted), notice deadlines and the ladder; Part 2 and Part 3 by team; My team filters every part; failures say so, never "clean".
//   node tests/mobile2027_reports.test.mjs
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "apps/mobile2027/src");
const require = createRequire(import.meta.url);
const RP = require(path.join(SRC, "lib/reports.js"));
const read = (f) => fs.readFileSync(path.join(SRC, f), "utf8");
const text = (h) => h.replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const H = { header: (t1, a) => "<h1>" + t1 + "</h1><div>" + a + "</div>", scroller: (top, body) => top + body, irBadge: () => '<span class="chip irb">IR</span>' };

const SUN1 = Date.UTC(2026, 11, 6, 18) / 1000;   // Sun Dec 6 2026 1:00 PM ET
const P2 = { state: "ok", teams: [
  { fid: "0002", name: "Iron Range", rows: [{ player_id: "14303", name: "Elliss, Kaden", pos: "LB", team: "NOS", status: "OUT", kickoff: SUN1 }] },
  { fid: "0010", name: "Blake Bombers", rows: [{ player_id: "15500", name: "Hollins, Sam", pos: "RB", team: "DET", status: "DOUBTFUL", kickoff: SUN1 }] }] };
const P3 = { state: "ok",
  can: [{ fid: "0003", name: "Mesa", player_id: "15001", player: "Okafor, Dee", pos: "LB", team: "MIA", designation: "IR-PUP", at_floor: true },
        { fid: "0010", name: "Blake Bombers", player_id: "15002", player: "Varga, Eli", pos: "LB", team: "PHI", designation: "IR", at_floor: false }],
  off: [{ fid: "0004", name: "North Shore", player_id: "15003", player: "Lind, Tom", pos: "WR", team: "SEA", designation: "" }] };
const BEFORE = { ok: true, season: 2026, week: 13, injury_as_of: SUN1 - 90000, part1: { state: "before_post" }, part2: P2, part3: P3 };
const AFTER = { ...BEFORE, part1: { state: "ok", posted_unix: SUN1 - 100000, clean: Array.from({ length: 10 }, (_, i) => ({ fid: "00" + (20 + i), name: "T" + i })).concat([{ fid: "0010", name: "Blake Bombers" }]),
  teams: [{ fid: "0002", name: "Iron Range", verdict: "violation", counted: 1, next: "2nd violation — 4th-round pick + $5K next season",
    lines: [{ player_id: "14303", verdict: "violation", reason: "out_at_risk", detail: "Elliss, Kaden was listed OUT before your notice deadline (Sat 8pm ET) — bench him before kickoff or it counts.", kickoff: SUN1, notice: SUN1 - 61200 }] }] } };
const S0 = (lc, who, signed) => ({ model: { week: 13, season: 2026 }, me: signed ? { signedIn: true, fid: "0010" } : { signedIn: false }, rp: { view: "lineup", who: who || "all", lc } });

test("The hub: Reports with the approved sections; Lineup check is the one tappable report; the rest are named as coming", () => {
  const S = S0({ state: "ok", data: AFTER }); S.rp.view = "hub";
  const h = RP.screen(S, H), tx = text(h);
  t.deepEqual(RP.SECTIONS.map((s) => s.name), ["Lineups & injuries", "Cap & contracts", "Trades & moves", "Draft & auction", "Champions & records", "Eras"]);
  t.match(tx, /^‹ Reports Week 13 · 2026 season This week 1 lineup at risk \(Week 13\)/);
  t.match(h, /data-act="rpclose" aria-label="Close Reports"/, "the hub closes back to the screen it was opened from");
  t.match(tx, /Lineups & injuries Is my lineup legal\? Who's hurt\? Lineup check/);
  t.equal((h.match(/data-act="rpopen"/g) || []).length, 2, "the This week tile and the Lineup check row");
  t.match(tx, /Coming next Cap & contracts · How is each team set up\? Trades & moves .* Eras · How has the league changed\?/);
  // before the Saturday post the tile counts Out/Doubtful rostered players instead (no lineups)
  t.match(text(RP.screen({ ...S0({ state: "ok", data: BEFORE }), rp: { view: "hub", who: "all", lc: { state: "ok", data: BEFORE } } }, H)), /This week 2 rostered players Out or Doubtful \(Week 13\)/);
});

test("Before the Saturday post: Part 1 says when it opens and names no starter; Parts 2 and 3 are there", () => {
  const tx = text(RP.screen(S0({ state: "ok", data: BEFORE }, "all", true), H));
  t.match(tx, /1 · Lineup check by team Opens when the league’s Week 13 Saturday Injury Report posts \(Saturday morning\)\. Until then other teams’ lineups stay private, and your own starters are checked on Team › Lineup\./);
  t.doesNotMatch(tx, /Possible violation|bench him/);
  t.match(tx, /2 · Out or Doubtful active rosters Iron Range Kaden Elliss LB · NOS Kickoff Sun 1:00 PM ET ■ OUT Blake Bombers Yours Sam Hollins RB · DET Kickoff Sun 1:00 PM ET ▲ Doubtful/);
  t.match(tx, /3 · Injured reserve Can move to IR Dee Okafor LB · MIA Mesa · at 27 active, so IR isn’t available MFL IR-PUP Eli Varga LB · PHI Blake Bombers Yours · half his salary comes off the cap while on IR IR/);
  t.match(tx, /On IR without an IR designation Tom Lind WR · SEA North Shore · MFL lists no designation Check/);
  t.match(tx, /IR-eligible designations: IR, IR-PUP, IR-NFI, Suspended, Holdout\. Out and Doubtful are not\. A team at 27 active players can’t use IR\./);
});

test("After the Saturday post: the worker's sentence verbatim, 'Possible violation' (never counted), the notice deadline and the ladder", () => {
  const tx = text(RP.screen(S0({ state: "ok", data: AFTER }), H));
  t.match(tx, /✓ 11 teams clean Iron Range Possible violation Elliss, Kaden was listed OUT before your notice deadline \(Sat 8pm ET\) — bench him before kickoff or it counts\. Notice deadline Sat 8:00 PM ET · kickoff Sun 1:00 PM ET Counted this season: 1 · if this one counts: 2nd violation — 4th-round pick \+ \$5K next season/);
  t.match(tx, /Nothing counts until the end of the week, and the commissioner rules on each case\. Questionable never counts\./);
  t.doesNotMatch(tx, /§/, "no rulebook section numbers on screen");
});

test("My team filters every part (signed in only); a clean team says so", () => {
  const signedOut = RP.screen(S0({ state: "ok", data: AFTER }), H);
  t.doesNotMatch(signedOut, /data-act="rpwho"/, "no My team without a team");
  const tx = text(RP.screen(S0({ state: "ok", data: AFTER }, "mine", true), H));
  t.match(tx, /All teams My team 1 · Lineup check by team ✓ Your lineup is clean/);
  t.doesNotMatch(tx, /Iron Range|Mesa|North Shore/);
  t.match(tx, /Blake Bombers Yours Sam Hollins/); t.match(tx, /Eli Varga/);
  t.match(tx, /On IR without an IR designation None\./);
});

test("Failures and empty weeks say so; nothing reads as clean", () => {
  t.match(text(RP.screen(S0({ state: "loading" }), H)), /Loading the lineup check…/);
  const err = RP.screen(S0({ state: "error" }), H);
  t.match(text(err), /Couldn’t load the lineup check\. Nothing is shown rather than a guess\. Try again/); t.match(err, /data-act="rpretry"/);
  t.match(text(RP.screen(S0({ state: "ok", data: { ok: true, season: 2026, week: 0, no_week: true } }), H)), /No games this week\./);
  const p3 = text(RP.screen(S0({ state: "ok", data: { ...BEFORE, part3: { state: "unknown" } } }), H));
  t.match(p3, /MFL’s injury report couldn’t be read, so IR eligibility isn’t shown\./);
  const un = { ...AFTER, part1: { ...AFTER.part1, teams: [{ fid: "0005", name: "Gride", verdict: "unchecked", reason: "unknown", lines: [], counted: 0, next: "" }] } };
  t.match(text(RP.screen(S0({ state: "ok", data: un }), H)), /Gride Not checked The lineup couldn’t be read, so it wasn’t judged\./);
});

test("Wiring: four tabs stay; Reports opens only from an icon in every heading, only where it ships; one read of /api/lineup-check", () => {
  const views = read("lib/views.js"), app = read("app.js"), data = read("lib/data.js"), css = read("styles.css");
  t.doesNotMatch(views, /REPORTS_NAV|bar5|"reports", "Reports"/, "no 5th tab (Keith: 'Let's keep it 4')");
  t.equal((views.match(/^    \["(home|team|market|league)", /gm) || []).length, 4, "the four tabs");
  t.match(views, /\(RP_ON \? '<button class="ib" data-act="rpshow" aria-label="Reports">' \+ RP_ICON \+ "<\/button>" : ""\)/, "an icon in every heading");
  t.match(views, /RP_ON = !!S\.rpUi && !!S\.rp && !on && !!S\.model;/);
  t.match(views, /if \(RP_ON && S\.rp\.open\) screen = S\.rpUi\.screen\(S, \{ header: header, scroller: scroller, irBadge: R\.irBadge \}\);/);
  t.doesNotMatch(views, /rbrow" data-act="rpshow"/, "no Reports row in Settings (Keith: 'I don't like duplicating')");
  t.equal((views.match(/data-act="rpshow"/g) || []).length, 1, "one way in: the heading icon");
  t.match(app, /else if \(act === "rpshow" && S\.rp\) \{ S\.rp\.open = true; S\.rp\.view = "hub";.*ensureReports\(false\); \}/);
  t.match(app, /if \(S\.fd\) S\.fd\.open = false; if \(S\.rp\) S\.rp\.open = false; render\(\);/, "a tab tap closes Reports");
  t.match(app, /S\.rpUi = S\.submitMode && U\.reports \? U\.reports : null;/);
  t.match(data, /lineupCheck: base \+ "\/api\/lineup-check\?" \+ q\(\{ L: L, YEAR: Y \}\)/);
  t.doesNotMatch(css, /bar5/);
  t.doesNotMatch(read("lib/reports.js"), /fetch\(|XMLHttpRequest|localStorage/, "no network or storage code");
});

await run("mobile2027_reports");
