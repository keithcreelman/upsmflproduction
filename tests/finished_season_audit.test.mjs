// The finished-season check and its baseline (scripts/finished_season_audit.mjs): what it catches, that it never calls an
// unread season clean, that it can't write to MFL, and that nothing on file can be quietly changed.
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test, run, t } from "./fixtures/mini_test.mjs";
import * as A from "../scripts/finished_season_audit.mjs";

const ROOT = new URL("..", import.meta.url).pathname, REL = "data/history/mfl_contract_baseline";
const base = A.loadBaseline();
const clone = (v) => JSON.parse(JSON.stringify(v));
const now = async () => {};
const live = (edit) => { const all = clone(base.seasons); if (edit) edit(all); return async (y) => clone(all[y]); };
const go = (read, more) => A.audit({ base, active: "2026", read, wait: now, ...more });
const find = (out, y) => out.results.find((r) => r.season === y);
const rejects = async (p, re) => { let said = ""; try { await p; } catch (e) { said = e.message; } t.match(said, re); };

test("every finished season from 2010 has a baseline that matches its own digest and record count", async () => {
  t.deepEqual(Object.keys(base.manifest.seasons), Array.from({ length: 16 }, (_, i) => String(2010 + i)));
  for (const [y, m] of Object.entries(base.manifest.seasons)) { t.equal(Object.keys(base.seasons[y]).length, m.records); t.equal(m.league_id, A.leagueIdFor(y)); t.ok(m.compared_with); }
  t.equal(base.seasons["2025"]["16187"].contractStatus, "Veteran", "the restored record, not the damaged one");
  const out = await go(live()); t.equal(out.code, 0); t.ok(out.results.every((r) => r.state === "match"));
});

test("the December 2026 damage to player 16187 is caught: that record, its four fields, nothing else", async () => {
  const out = await go(live((all) => { all["2025"]["16187"] = { contractInfo: "probe", contractStatus: "x", contractYear: "0", salary: "1" }; }));
  t.equal(out.code, 1); const r = find(out, "2025");
  t.deepEqual(r.differences.map((d) => [d.player_id, d.kind, d.fields]), [["16187", "changed", ["contractInfo", "contractStatus", "contractYear", "salary"]]]);
  t.match(A.report(out, "now"), /RECORDS DIFFER[\s\S]*16187[\s\S]*TCV 14K[\s\S]*probe/);
});

test("an ordinary-looking change of one dollar, a missing record, an added one and a new blank are all caught, in any season", async () => {
  for (const y of Object.keys(base.seasons)) {
    const [a, b, c] = Object.keys(base.seasons[y]);
    const out = await go(live((all) => { all[y][a].salary = String(Number(all[y][a].salary) + 1); delete all[y][b]; all[y]["999999"] = { salary: "1000" }; all[y][c] = { ...all[y][c], extra: "" }; }), { only: y });
    t.equal(out.code, 1); t.deepEqual(find(out, y).differences.map((d) => d.kind).sort(), ["added", "changed", "changed", "missing"]);
  }
  const empty = await go(live((all) => { all["2024"] = {}; }), { only: "2024" });
  t.equal(empty.code, 1); t.equal(find(empty, "2024").differences.length, base.manifest.seasons["2024"].records, "a wiped table is every record missing");
});

test("a season that couldn't be read, answered two ways, or has no baseline is never reported as a match", async () => {
  const down = await go(async (y) => { if (y === "2019") throw new Error("MFL answered HTTP 503"); return clone(base.seasons[y]); });
  t.equal(down.code, 2); t.equal(find(down, "2019").state, "not_checked"); t.match(A.report(down, "now"), /NOT FULLY CHECKED/);
  let n = 0; const flip = await go(async (y) => { const r = clone(base.seasons[y]); if (y === "2020" && (n += 1) === 1) r["1"] = { salary: "9" }; return r; });
  t.equal(find(flip, "2020").state, "not_checked"); t.equal(flip.code, 2);
  const next = await go(live(), { active: "2027" }); t.equal(find(next, "2026").state, "not_checked"); t.match(find(next, "2026").detail, /no baseline/); t.equal(next.code, 2);
  t.equal((await go(live(), { only: "2026" })).code, 2, "a season still being played isn't judged");
  for (const bad of [null, {}, { error: { $t: "Invalid league" } }, { salaries: "" }, { salaries: {} }]) t.throws(() => A.tableFrom(bad));
  t.throws(() => A.tableFrom({ salaries: { leagueUnit: { player: [{ id: "1" }, { id: "1" }] } } }), /twice/);
  t.deepEqual(A.tableFrom({ salaries: { leagueUnit: { unit: "LEAGUE" } } }), {});
  await rejects(A.readTable("2025", { wait: now, fetchImpl: async () => new Response("busy", { status: 429 }) }), /HTTP 429/);
});

test("an active season read one year low leaves the newest season not checked, never left out", async () => {
  const out = await go(live((all) => { all["2025"]["16187"] = { salary: "1" }; }), { active: "2025" }); t.equal(find(out, "2025").state, "not_checked"); t.match(find(out, "2025").detail, /read as earlier/); t.equal(out.code, 2);
});

test("a correction without its reason, approval, date or whole record stops the check, even when the list's own digests are right", async () => {
  const good = { n: 1, season: "2025", player_id: "16187", before: base.seasons["2025"]["16187"], after: { salary: "1" }, reason: "Restore the record a test write damaged", approval_ref: "https://github.com/keithcreelman/upsmflproduction/issues/1503", approved_on: "2026-12-29", prev: "0".repeat(64) };
  t.equal(A.readCorrections(`${A.correctionLine(good)}\n`).length, 1);
  for (const bad of [{ reason: "" }, { reason: "fix" }, { approval_ref: "" }, { approval_ref: "https://example.com" }, { approved_on: "yes" }, { player_id: "" }, { season: "" }, { before: undefined }, { after: "gone" }]) t.throws(() => A.readCorrections(`${A.correctionLine({ ...good, ...bad })}\n`), /line 1/);
});

test("the baseline is held to the one first committed: a rewritten file with a matching digest, and an edited correction, are both caught", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "baseline-history-")), g = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...a], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  try {
    const file = path.join(dir, "2025.json"), list = path.join(dir, "corrections.jsonl"), commit = (m) => { g("add", "."); g("commit", "-qm", m); };
    fs.writeFileSync(file, "as captured\n"); fs.writeFileSync(list, ""); t.match(A.historyProblems(dir).join(), /history couldn't be read/); g("init", "-q"); t.match(A.historyProblems(dir).join(), /history couldn't be read|never committed/);
    commit("first"); t.deepEqual(A.historyProblems(dir), []);
    fs.writeFileSync(list, "one\n"); commit("a correction"); fs.writeFileSync(list, "one\ntwo\n"); commit("another"); t.deepEqual(A.historyProblems(dir), []);
    // a pull request that rewords its own draft correction, and recaptures its own new season, before it is merged with a merge commit
    const main = g("rev-parse", "--abbrev-ref", "HEAD").trim(), next = path.join(dir, "2026.json"); g("checkout", "-q", "-b", "draft"); fs.writeFileSync(list, "one\ntwo\nthre\n"); fs.writeFileSync(next, "early\n"); commit("draft"); fs.writeFileSync(list, "one\ntwo\nthree\n"); fs.writeFileSync(next, "final\n"); commit("reworded");
    g("checkout", "-q", main); g("merge", "-q", "--no-ff", "--no-edit", "draft"); t.deepEqual(A.historyProblems(dir), [], "a merged pull request's own drafts don't count");
    fs.writeFileSync(next, "early\n"); t.match(A.historyProblems(dir).join(), /2026\.json isn't the one first committed/, "what landed does"); fs.writeFileSync(next, "final\n");
    fs.writeFileSync(file, "rewritten\n"); t.match(A.historyProblems(dir).join(), /2025\.json isn't the one first committed/); commit("with its digest"); t.match(A.historyProblems(dir).join(), /2025\.json isn't the one first committed/, "committed or not");
    g("rm", "-q", "2025.json"); g("commit", "-qm", "gone"); fs.writeFileSync(file, "rewritten\n"); commit("added again"); t.match(A.historyProblems(dir).join(), /2025\.json isn't/, "removed and added again");
    fs.writeFileSync(file, "as captured\n"); fs.writeFileSync(list, "changed\ntwo\nthree\n"); commit("edited"); t.match(A.historyProblems(dir).join(), /edited or removed/);
    fs.writeFileSync(path.join(dir, ".git", "shallow"), g("rev-parse", "HEAD")); t.match(A.historyProblems(dir).join(), /no history/, "a copy made without its history can't say");
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  const out = await go(live(), { problems: ["2025.json isn't the one first committed"] }); t.equal(out.code, 2); t.match(A.report(out, "now"), /NOT FULLY CHECKED[\s\S]*can't be trusted[\s\S]*2025\.json/);
});

test("it can only read: one GET to MFL's export page, no key, no way to write, and the workflow has no schedule, secret or write permission", async () => {
  const asked = []; await A.readTable("2014", { wait: now, fetchImpl: async (u, i) => { asked.push([u, i.method, Object.keys(i.headers).join()]); return new Response(JSON.stringify({ salaries: { leagueUnit: { player: [] } } })); } });
  t.deepEqual(asked, [["https://api.myfantasyleague.com/2014/export?TYPE=salaries&L=30590&JSON=1", "GET", "User-Agent,Cache-Control"]]);
  const src = fs.readFileSync(path.join(ROOT, "scripts/finished_season_audit.mjs"), "utf8");
  t.equal((src.match(/\bfetch\w*\(/g) || []).join(), "fetchImpl(", "one request in the file"); t.doesNotMatch(src, /["'`]POST|\/import\b|MFL_USER_ID|APIKEY|discord|process\.env\.(?!GITHUB_STEP_SUMMARY)/i);
  // the one program it starts is git, and only to look
  t.deepEqual(src.match(/\b(execFileSync|execSync|spawn\w*|exec)\(\s*"?\w+/g), ['execFileSync("git']); t.deepEqual([...new Set([...src.matchAll(/git\(dir, \["([\w-]+)"/g)].map((m) => m[1]))].sort(), ["log", "rev-parse", "show"]);
  const wf = fs.readFileSync(path.join(ROOT, ".github/workflows/finished-season-audit.yml"), "utf8").split("\n").filter((l) => !/^\s*#/.test(l)).join("\n");
  t.doesNotMatch(wf, /schedule|cron|secrets\.|write|pull_request|push:/); t.match(wf, /permissions:\n  contents: read/);
});

const DAMAGE = { contractInfo: "CL 2| TCV 14K| AAV 2K, 14K", contractStatus: "Veteran", contractYear: "2", salary: "2000" };
const sandbox = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "baseline-")); fs.cpSync(path.join(ROOT, REL), d, { recursive: true }); return d; };
const correction = (o) => ({ season: "2025", player_id: "16187", before: base.seasons["2025"]["16187"], after: DAMAGE, reason: "The contract text is shortened as ruled", approval_ref: "https://github.com/keithcreelman/upsmflproduction/issues/1503#issuecomment-1", approved_on: "2026-12-29", ...o });

test("an approved correction is accepted by name; every other change in the same season is still reported", async () => {
  const dir = sandbox(), read = live((all) => { all["2025"]["16187"] = DAMAGE; all["2025"]["7394"].salary = "24001"; });
  const { entry, still_different } = await A.approve({ dir, correction: correction(), read, nowIso: "2026-12-29T00:00:00Z" });
  t.equal(entry.n, 1); t.equal(still_different, 1, "and it says so when the correction is recorded");
  const after = A.loadBaseline(dir), out = await A.audit({ base: after, active: "2026", read, wait: now });
  t.equal(out.code, 1); t.deepEqual(find(out, "2025").differences.map((d) => d.player_id), ["7394"]); t.equal(find(out, "2025").corrections, 1);
  t.equal(fs.readFileSync(path.join(dir, "2025.json"), "utf8"), fs.readFileSync(path.join(ROOT, REL, "2025.json"), "utf8"), "the original capture is untouched");
  // a second correction of the same player starts from the first; a removal and an addition are recorded the same way
  await A.approve({ dir, correction: correction({ before: DAMAGE, after: null }), read: live((all) => { delete all["2025"]["16187"]; }), nowIso: "x" });
  await A.approve({ dir, correction: correction({ before: null, after: DAMAGE }), read, nowIso: "x" });
  t.equal(A.loadBaseline(dir).corrections.length, 3);
});

test("a correction is refused without a reason, an approval, a date, the right starting record, or when MFL shows something else", async () => {
  const dir = sandbox(), read = live((all) => { all["2025"]["16187"] = DAMAGE; });
  for (const [o, re] of [[{ reason: "fix" }, /reason/], [{ approval_ref: "Keith said so" }, /approval_ref/], [{ approval_ref: "https://github.com/someone/else/issues/1" }, /approval_ref/], [{ approved_on: "" }, /approved_on/], [{ before: DAMAGE, after: null }, /on file/],
    [{ before: { ...DAMAGE, salary: "5" } }, /on file/], [{ after: { ...DAMAGE, salary: "5" } }, /MFL doesn't show/], [{ after: base.seasons["2025"]["16187"] }, /the same/], [{ season: "2026" }, /no baseline/], [{ after: undefined, before: undefined }, /must both be given/]]) await rejects(A.approve({ dir, correction: correction(o), read, nowIso: "x" }), re);
  t.equal(fs.readFileSync(path.join(dir, "corrections.jsonl"), "utf8"), "");
});

test("editing a captured file, the manifest's digest alone, or an earlier correction stops the check", async () => {
  const one = sandbox(), f = path.join(one, "2025.json"); fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace('"salary":"24000"', '"salary":"24001"')); t.throws(() => A.loadBaseline(one), /isn't the one that was captured/);
  const two = sandbox(), read = live((all) => { all["2025"]["16187"] = DAMAGE; }); await A.approve({ dir: two, correction: correction(), read, nowIso: "x" });
  await A.approve({ dir: two, correction: correction({ before: DAMAGE, after: base.seasons["2025"]["16187"] }), read: live(), nowIso: "x" });
  const c = path.join(two, "corrections.jsonl"), text = fs.readFileSync(c, "utf8"); fs.writeFileSync(c, text.replace("as ruled", "as I like")); t.throws(() => A.loadBaseline(two), /was edited/);
  fs.writeFileSync(c, text.split("\n").slice(1).join("\n")); t.throws(() => A.loadBaseline(two), /was edited/);
});

test("a season is captured once, only when it is finished, and only when two reads agree", async () => {
  const dir = sandbox(), table = { "1": { salary: "1000" } }, ok = { dir, season: "2026", active: "2027", read: async () => clone(table), nowIso: "x", wait: now };
  await rejects(A.capture({ ...ok, active: "2026" }), /isn't a finished season/); await rejects(A.capture({ ...ok, season: "2025" }), /already has a baseline/);
  let n = 0; await rejects(A.capture({ ...ok, read: async () => ({ "1": { salary: String(n += 1) } }) }), /didn't agree/); await rejects(A.capture({ ...ok, read: async () => ({}) }), /didn't agree/);
  t.equal((await A.capture(ok)).records, 1); t.deepEqual(A.loadBaseline(dir).seasons["2026"], table); await rejects(A.capture(ok), /already has a baseline/);
});

test("against main: no captured season, manifest entry or recorded correction was changed or removed", async () => {
  const git = (...a) => { try { return execFileSync("git", a, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 27, stdio: ["ignore", "pipe", "ignore"] }); } catch (_) { return null; } };
  const parents = (git("rev-list", "--parents", "-n", "1", "HEAD") || "").trim().split(" ").slice(1);
  const refs = [parents.length > 1 ? parents[0] : "", (git("merge-base", "HEAD", "origin/main") || "").trim()].filter(Boolean);
  t.ok(refs.length, "nothing to compare with: this can't be judged, so it doesn't pass");
  for (const ref of refs) {
    const old = git("show", `${ref}:${REL}/manifest.json`); if (old == null) { t.equal((git("ls-tree", "-r", "--name-only", ref, REL) || "").trim(), "", "main has no baseline yet"); continue; }
    for (const [y, m] of Object.entries(JSON.parse(old).seasons)) { t.deepEqual(base.manifest.seasons[y], m, `${y}'s entry`); t.equal(crypto.createHash("sha256").update(fs.readFileSync(path.join(ROOT, REL, `${y}.json`))).digest("hex"), m.sha256); }
    t.ok(fs.readFileSync(path.join(ROOT, REL, "corrections.jsonl"), "utf8").startsWith(git("show", `${ref}:${REL}/corrections.jsonl`)), "corrections are only ever added");
  }
});

await run("finished_season_audit");
