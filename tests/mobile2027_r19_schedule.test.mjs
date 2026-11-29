// UPS 2027 League › Schedule (Keith 2026-11-28: "How about schedule next" → "League fantasy schedule"). Run against the real UPS schedule in the
// saved sample (MFL's export, scores through Week 11). Proven: a team's season (this week, still to play, played newest first) with each week's
// opponents, scores and results as MFL recorded them, the Division / Non-division tag and the week's record; a played week MFL recorded only
// zeros for is said as such; the playoff weeks point to the bracket; By week draws a week's games in the Scores division blocks, a played or
// current week's game opens in Scores, a later week's is plain; the week sheet has the shared shape.
//   node tests/mobile2027_r19_schedule.test.mjs
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), SRC = path.join(HERE, "..", "apps", "mobile2027", "src");
const require = createRequire(import.meta.url);
const K = require(path.join(SRC, "lib/schedule.js")), SC = require(path.join(SRC, "lib/scores.js"));
const sctx = { self: null }; sctx.self = sctx; vm.createContext(sctx);
vm.runInContext(fs.readFileSync(path.join(SRC, "lib/standings_sample.js"), "utf8"), sctx);
const SAMPLE = JSON.parse(JSON.stringify(sctx.UPS2027.standingsSample));
const text = (h) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const appJs = fs.readFileSync(path.join(SRC, "app.js"), "utf8");
function state(over) {
  const rows = SAMPLE.standings.rows, divisions = {};
  rows.forEach((r) => { divisions[r.franchise_id] = { id: String(r.division), name: r.division_name }; });
  const S = { model: { week: 12, lastRegWeek: 14, teams: rows.map((r) => ({ id: r.franchise_id, name: r.franchise_name })), divisions, byId: {} },
    lgd: { fs: { state: "ok", data: { raw: JSON.parse(JSON.stringify(SAMPLE.scheduleRaw)) } } }, sk: K.fresh(), flags: {}, me: { signedIn: true, fid: "0003" }, teamId: "0003", sheet: null };
  return Object.assign(S, over || {});
}

test("Your team: this week, still to play, played newest first; opponents, MFL's scores and results, the Division tag and the week's record", () => {
  const S = state(), tx = text(K.body(S, SC));
  t.match(tx, /Your team By week Team .*Gride Legion of Boom This week Wk 12 now vs /, "the team's band names its division; this week first");
  t.match(tx, /Still to play Wk 13 .* Wk 14 /);
  t.ok(tx.indexOf("Played Wk 11") > tx.indexOf("Still to play"), "played weeks last, newest first");
  t.match(tx, /Wk 1 vs CBP L 230\.1–251\.4 vs Blake Bombers W 230\.1–180\.8 Division 1-1/, "Week 1 as MFL recorded it: two division games, split");
  t.match(tx, /Weeks 15–17 are the playoffs: the bracket sets those games \(Standings › Playoffs\)\./);
  t.doesNotMatch(tx, /Wk 15/, "MFL's placeholder playoff pairings are not listed");
  t.match(K.body(S, SC), /<div class="skr now"><span class="skw">Wk 12<small>now<\/small>/);
});

test("a played week MFL recorded only zeros for is said as such, never shown as ties", () => {
  const S = state(), w1 = S.lgd.fs.data.raw.schedule.weeklySchedule.find((w) => w.week === "1" || w.week === 1);
  w1.matchup.forEach((m) => m.franchise.forEach((f) => { f.score = "0"; f.result = "T"; }));
  const tx = text(K.body(S, SC));
  t.match(tx, /MFL recorded no scores for 1 played week\./);
  t.doesNotMatch(tx, /Wk 1 vs CBP T 0\.0–0\.0/);
  t.match(tx, /Wk 1 vs CBP vs Blake Bombers Division MFL recorded no scores/, "the games stay, without a result or record");
});

test("By week: the week's games in the Scores division blocks; a played or current week's game opens in Scores; a later week's is plain; playoffs point to the bracket", () => {
  const S = state(); S.sk.view = "week"; S.sk.wk = 11;
  let h = K.body(S, SC);
  t.match(h, /data-act="skweeks"[^>]*aria-label="Week 11, final\. Change week"/);
  t.ok((h.match(/<section class="scblk/g) || []).length >= 1, "division blocks");
  t.match(h, /<span class="sctag( dv)?">(Division|Non-division)<\/span>/);
  t.match(h, /data-act="skgo" data-v="11\|\d{4}\|\d{4}"/, "a played game opens in Scores");
  t.match(text(h), /\d+\.\d – \d+\.\d/, "with its score");
  S.sk.wk = 13; h = K.body(S, SC);
  t.doesNotMatch(h, /data-act="skgo"/, "a later week's game is plain");
  t.match(text(h), / vs /);
  S.sk.wk = 15; t.match(text(K.body(S, SC)), /Week 15 is in the playoffs: the bracket sets its games \(Standings › Playoffs\)\./);
});

test("the week sheet: current week, played weeks folded, later weeks through the regular season", () => {
  const S = state(); S.sheet = "skweeks";
  let h = K.layer(S);
  t.match(text(h), /Choose a week Close Week 12 Current week ✓ Played weeks · 11 ▸ Later weeks Week 13 Still to play Week 14 Still to play$/);
  S.flags.skwkpast = true; h = K.layer(S);
  t.match(h, /data-act="skweek" data-v="1" aria-pressed="false"><span class="in"><b>Week 1<\/b><small>Final<\/small>/);
});

test("app.js: Schedule is a League tab that reads the shared schedule; a game opens that week's game in Scores; no live polling on Schedule", () => {
  t.match(appJs, /else if \(v === "schedule"\) ensureSchedule\(false\);/);
  t.match(appJs, /S\.lgSub = "scores"; S\.sc\.wk = gw === cw \? null : gw; S\.sc\.mu = gp\[1\] \+ "\|" \+ gp\[2\];/);
  t.match(appJs, /S\.lgSub !== "standings" && S\.lgSub !== "schedule"/, "the 30-second refresh is not for Schedule");
  t.match(appJs, /intelRead\(L, "fs", function \(f\) \{ return loader\.loadFantasySchedule\(f\); \}/, "the read Standings shares");
});

test("the Test target may read the league schedule: its MFL-projections rule list is the full list plus projections (found live 11-28: a hand-kept copy refused it)", () => {
  const D = require(path.join(SRC, "lib/data.js"));
  const all = D.RULES.find((r) => r.path === "/api/mfl-export").types, test = D.rulesFor({ projections: "mfl" }).find((r) => r.path === "/api/mfl-export").types;
  for (const ty of all) t.ok(test.includes(ty), ty + " is readable in the Test target too");
  t.ok(test.includes("schedule")); t.ok(test.includes("projectedScores")); t.ok(!all.includes("projectedScores"), "projections stay Test-only");
});

await run("mobile2027_r19_schedule");
