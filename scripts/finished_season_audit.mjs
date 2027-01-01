#!/usr/bin/env node
// Has any finished season's MFL contract table changed since its baseline was taken?
//
//   node scripts/finished_season_audit.mjs                          compare every finished season (the daily check)
//   node scripts/finished_season_audit.mjs --season 2025            one season
//   node scripts/finished_season_audit.mjs capture --season 2026    first baseline of a season that has just finished
//   node scripts/finished_season_audit.mjs approve correction.json  record a correction the commissioner approved
//
// It reads MFL's public exports and nothing else: no key, no cookie, no database, and NO WAY TO WRITE TO MFL. It never
// corrects a record. `capture` and `approve` write files in this repository only, for a pull request the commissioner reviews.
//
// Baseline (data/history/mfl_contract_baseline/): <season>.json is each table as captured and never changes afterwards.
// corrections.jsonl is the list of approved corrections, added to and never edited. What MFL should show is the original
// plus those corrections, so an approved change stays visible as one, and nothing else is accepted along with it.
//
// Exit code: 0 every season matches · 1 something differs · 2 something couldn't be checked (never reported as a match).
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { activeSeasonForJobs } from "./active_season.mjs";
import { ARCHIVED_UPS_LEAGUES } from "../worker/src/mfl_session_guard.js";

export const BASELINE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "history", "mfl_contract_baseline");
export const FIRST_SEASON = 2010;
const s = (v) => (v == null ? "" : String(v).trim());
const sha256 = (text) => crypto.createHash("sha256").update(text).digest("hex");
const GENESIS = "0".repeat(64);

/** Before 2017 every season was its own MFL league. */
export function leagueIdFor(season) {
  const old = Object.entries(ARCHIVED_UPS_LEAGUES).find(([, y]) => y === String(season));
  return old ? old[0] : "74598";
}

// ── Reading MFL ─────────────────────────────────────────────────────────────
/** MFL's answer → { "<player id>": every attribute as sent }. Throws on anything that isn't a salaries table. */
export function tableFrom(data) {
  if (!data || typeof data !== "object" || data.error) throw new Error(`MFL answered with an error: ${s(data && (data.error?.$t || JSON.stringify(data.error))).slice(0, 120) || "no data"}`);
  if (!data.salaries || typeof data.salaries !== "object" || !("leagueUnit" in data.salaries)) throw new Error("MFL's answer isn't a salaries table");
  const out = {};
  for (const unit of [data.salaries.leagueUnit].flat()) {
    for (const p of [unit && unit.player].flat().filter(Boolean)) {
      const { id, ...rest } = p;
      if (!s(id)) throw new Error("MFL sent a row without a player id");
      if (out[id]) throw new Error(`MFL sent player ${id} twice`);
      out[id] = Object.fromEntries(Object.keys(rest).sort().map((k) => [k, String(rest[k] ?? "")]));
    }
  }
  return out;
}

export async function readTable(season, { fetchImpl = globalThis.fetch, wait = (ms) => new Promise((r) => setTimeout(r, ms)), tries = 4 } = {}) {
  const url = `https://api.myfantasyleague.com/${season}/export?TYPE=salaries&L=${leagueIdFor(season)}&JSON=1`;
  let last = null;
  for (let i = 0; i < tries; i += 1) {
    if (i) await wait(5000 * i);
    try {
      const res = await fetchImpl(url, { method: "GET", headers: { "User-Agent": "ups-finished-season-audit", "Cache-Control": "no-cache" }, signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(`MFL answered HTTP ${res.status}`);
      return tableFrom(JSON.parse(await res.text()));
    } catch (e) { last = e; }
  }
  throw last;
}

// ── The baseline ────────────────────────────────────────────────────────────
const rowLine = (row) => JSON.stringify(row);
/** One player per line, so a change to one player is a change to one line. */
export function seasonFileText({ season, league_id, captured_at, rows }) {
  const ids = Object.keys(rows).sort((a, b) => Number(a) - Number(b) || (a < b ? -1 : 1));
  return `{\n"season": "${season}",\n"league_id": "${league_id}",\n"captured_at": "${captured_at}",\n"rows": {\n${ids.map((id) => `${JSON.stringify(id)}: ${rowLine(rows[id])}`).join(",\n")}\n}\n}\n`;
}

const APPROVAL = /^https:\/\/github\.com\/keithcreelman\/upsmflproduction\/(issues|pull)\/\d+(#[\w-]+)?$/;
/** "" when an entry says everything an approved correction must, or what is missing. Checked when it is added AND every time the list is read. */
export function correctionProblem(c) {
  const row = (r) => r === null || (r && typeof r === "object" && !Array.isArray(r) && Object.values(r).every((v) => typeof v === "string"));
  if (!/^20\d\d$/.test(s(c.season))) return "season is missing";
  if (!/^\d+$/.test(s(c.player_id))) return "player_id is missing";
  if (s(c.reason).length < 20) return "reason must say what was corrected and why";
  if (!APPROVAL.test(s(c.approval_ref))) return "approval_ref must link the issue or pull request that holds the commissioner's approval";
  if (!/^20\d\d-\d\d-\d\d$/.test(s(c.approved_on))) return "approved_on must be a date (YYYY-MM-DD)";
  if (!("before" in c) || !("after" in c) || !row(c.before) || !row(c.after)) return "before and after must both be given (null for no record)";
  return "";
}
export const correctionLine = (entry) => JSON.stringify(entry);
export function readCorrections(text) {
  const lines = s(text) ? text.replace(/\n$/, "").split("\n") : [];
  let prev = GENESIS;
  return lines.map((line, i) => {
    let e; try { e = JSON.parse(line); } catch (_) { throw new Error(`corrections.jsonl line ${i + 1} can't be read`); }
    if (e.n !== i + 1 || e.prev !== prev) throw new Error(`corrections.jsonl line ${i + 1} doesn't follow the one before it: the list was edited`);
    const problem = correctionProblem(e); if (problem) throw new Error(`corrections.jsonl line ${i + 1}: ${problem}`);
    prev = sha256(line);
    return e;
  });
}

/** Everything on file, checked against its own digests. Throws when a file isn't what the manifest says. */
export function loadBaseline(dir = BASELINE_DIR) {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8"));
  const seasons = {};
  for (const [season, m] of Object.entries(manifest.seasons)) {
    const text = fs.readFileSync(path.join(dir, `${season}.json`), "utf8");
    if (sha256(text) !== m.sha256) throw new Error(`the ${season} baseline file isn't the one that was captured`);
    seasons[season] = JSON.parse(text).rows;
  }
  return { manifest, seasons, corrections: readCorrections(fs.readFileSync(path.join(dir, "corrections.jsonl"), "utf8")) };
}

const git = (dir, args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", maxBuffer: 64e6, stdio: ["ignore", "pipe", "pipe"] });
/**
 * Is what is on file what was first committed? The digests above can be rewritten along with a file; the repository's history can't without
 * replacing it. Every season file must equal the version it was first added as, and every earlier version of the list of corrections must be
 * the start of today's. Only what landed counts (--first-parent): a draft reworded inside its own pull request was never the baseline. → [] or what is wrong. A copy without its history can't say, and that is a problem too.
 */
export function historyProblems(dir = BASELINE_DIR) {
  try {
    if (s(git(dir, ["rev-parse", "--is-shallow-repository"])) !== "false") return ["this copy of the repository has no history, so the baseline can't be compared with the one first committed"];
    const commits = (file, ...more) => s(git(dir, ["log", "--first-parent", "--full-history", "--format=%H", ...more, "--", file])).split("\n").filter(Boolean);
    const at = (sha, file) => git(dir, ["show", `${sha}:./${file}`]), out = [];
    for (const file of fs.readdirSync(dir).filter((f) => /^\d{4}\.json$/.test(f)).sort()) {
      const first = commits(file, "--diff-filter=A").pop();
      if (!first) out.push(`${file} was never committed`);
      else if (at(first, file) !== fs.readFileSync(path.join(dir, file), "utf8")) out.push(`${file} isn't the one first committed (${first.slice(0, 9)})`);
    }
    const list = fs.readFileSync(path.join(dir, "corrections.jsonl"), "utf8"), versions = commits("corrections.jsonl");
    if (!versions.length) out.push("corrections.jsonl was never committed");
    for (const sha of versions) {
      let was = ""; try { was = at(sha, "corrections.jsonl"); } catch (_) { out.push(`corrections.jsonl was removed in ${sha.slice(0, 9)}`); continue; }
      if (!list.startsWith(was)) out.push(`corrections.jsonl no longer starts with the list committed in ${sha.slice(0, 9)}: an approved correction was edited or removed`);
    }
    return out;
  } catch (e) { return [`the baseline's history couldn't be read (${s(e && e.message).split("\n")[0].slice(0, 160)})`]; }
}

const sameRow = (a, b) => (a == null || b == null ? a == null && b == null
  : [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => a[k] === b[k]));

/** The captured table with the approved corrections applied in order. Each must start from what the last one left. */
export function expectedTable(base, season) {
  const rows = { ...base.seasons[season] };
  for (const c of base.corrections.filter((x) => x.season === String(season))) {
    if (!sameRow(rows[c.player_id] ?? null, c.before)) throw new Error(`correction ${c.n} doesn't start from what was on file for player ${c.player_id}`);
    if (c.after) rows[c.player_id] = c.after; else delete rows[c.player_id];
  }
  return rows;
}

/** Every player whose record isn't exactly as expected. */
export function compareTables(expected, live) {
  const out = [];
  for (const id of new Set([...Object.keys(expected), ...Object.keys(live)])) {
    const e = expected[id] ?? null, l = live[id] ?? null;
    if (sameRow(e, l)) continue;
    out.push({ player_id: id, kind: !l ? "missing" : !e ? "added" : "changed", expected: e, live: l,
      fields: e && l ? [...new Set([...Object.keys(e), ...Object.keys(l)])].filter((k) => e[k] !== l[k]).sort() : [] });
  }
  return out.sort((a, b) => Number(a.player_id) - Number(b.player_id));
}

// ── The check ───────────────────────────────────────────────────────────────
export async function audit({ base, active, only = "", read, problems = [], wait = (ms) => new Promise((r) => setTimeout(r, ms)), confirmMs = 20000 }) {
  const finished = [];
  for (let y = FIRST_SEASON; y < Number(active); y += 1) finished.push(String(y));
  const results = [];
  // every season with a baseline is looked at too, so one read as "still being played" by mistake is said, never left out
  const due = [...new Set([...finished, ...Object.keys(base.seasons)])].sort();
  for (const season of only ? [only] : due) {
    const r = { season, state: "match", differences: [], detail: "", corrections: base.corrections.filter((c) => c.season === season).length };
    results.push(r);
    if (!finished.includes(season)) { r.state = "not_checked"; r.detail = base.seasons[season] ? "it has a baseline, but the active season was read as earlier" : "this season isn't finished"; continue; }
    if (!base.seasons[season]) { r.state = "not_checked"; r.detail = "no baseline has been captured for this finished season"; continue; }
    try {
      const expected = expectedTable(base, season);
      r.players = Object.keys(expected).length;
      const first = compareTables(expected, await read(season));
      if (first.length) {
        // A difference is reported only when MFL shows the same thing twice.
        await wait(confirmMs);
        const again = compareTables(expected, await read(season));
        if (JSON.stringify(again) !== JSON.stringify(first)) throw new Error("MFL gave two different answers; nothing is concluded from either");
        r.state = "differs"; r.differences = first;
      }
    } catch (e) { r.state = "not_checked"; r.detail = s(e && e.message); }
    await wait(1000);
  }
  const has = (st) => results.some((r) => r.state === st);
  return { active, results, problems, code: has("differs") ? 1 : has("not_checked") || !results.length || problems.length ? 2 : 0 };
}

const show = (row) => (row ? Object.entries(row).map(([k, v]) => `${k}=${v === "" ? "(blank)" : v}`).join("; ") : "(no record)").replace(/[|`\n\r]/g, (c) => (c === "|" ? "/" : " "));
export function report({ active, results, code, problems = [] }, checkedAt) {
  const L = [`# Finished-season contract check: ${code === 0 ? "every season matches" : code === 1 ? "RECORDS DIFFER" : "NOT FULLY CHECKED"}`, "",
    `Checked ${checkedAt}. Active season ${active}. This check only reads; nothing was changed.`, "", "| Season | Result | Records | Approved corrections |", "|---|---|---|---|"];
  if (problems.length) L.splice(3, 0, "", "**The baseline itself can't be trusted, so nothing below is a clean result:**", ...problems.map((p) => `- ${p}`));
  for (const r of results) L.push(`| ${r.season} | ${r.state === "match" ? "matches" : r.state === "differs" ? `**${r.differences.length} differ**` : `**not checked**: ${r.detail}`} | ${r.players ?? ""} | ${r.corrections} |`);
  for (const r of results.filter((x) => x.differences.length)) {
    L.push("", `## ${r.season}: ${r.differences.length} records`, "", "| MFL player | What | Expected | MFL shows |", "|---|---|---|---|");
    for (const d of r.differences.slice(0, 100)) L.push(`| ${d.player_id} | ${d.kind}${d.fields.length ? `: ${d.fields.join(", ")}` : ""} | ${show(d.expected)} | ${show(d.live)} |`);
    if (r.differences.length > 100) L.push("", `First 100 of ${r.differences.length} shown; the rest are in the JSON result (--json).`);
  }
  return `${L.join("\n")}\n`;
}

// ── Adding to the baseline (files in this repository; reviewed as a pull request) ───
export async function capture({ dir = BASELINE_DIR, season, active, read, nowIso, note = "", wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const base = loadBaseline(dir);
  if (!/^20\d\d$/.test(s(season)) || !(Number(season) < Number(active))) throw new Error(`${season} isn't a finished season (active: ${active})`);
  if (base.manifest.seasons[season] || fs.existsSync(path.join(dir, `${season}.json`))) throw new Error(`${season} already has a baseline. It is never taken again: record a correction instead`);
  const rows = await read(season);
  await wait(5000);
  if (!Object.keys(rows).length || compareTables(rows, await read(season)).length) throw new Error("two reads in a row didn't agree (or were empty); nothing was saved");
  const text = seasonFileText({ season, league_id: leagueIdFor(season), captured_at: nowIso, rows });
  base.manifest.seasons[season] = { league_id: leagueIdFor(season), captured_at: nowIso, records: Object.keys(rows).length, sha256: sha256(text), compared_with: note || "nothing older: this capture is the only copy" };
  fs.writeFileSync(path.join(dir, `${season}.json`), text, { flag: "wx" });
  fs.writeFileSync(path.join(dir, "manifest.json"), `${JSON.stringify(base.manifest, null, 2)}\n`);
  return base.manifest.seasons[season];
}

/**
 * correction: { season, player_id, before, after, reason, approval_ref, approved_on }   before / after: the whole record, or null
 * Recorded only when `before` is what is on file, `after` is what MFL shows now, and an approval is linked. Only that
 * player's record is accepted: any other difference in the season stays reported.
 */
export async function approve({ dir = BASELINE_DIR, correction: c, read, nowIso }) {
  const base = loadBaseline(dir), season = s(c.season), id = s(c.player_id);
  if (!base.seasons[season]) throw new Error(`${season || "(no season)"} has no baseline`);
  const problem = correctionProblem(c); if (problem) throw new Error(problem);
  const norm = (r) => (r == null ? null : Object.fromEntries(Object.keys(r).sort().map((k) => [k, String(r[k])])));
  const before = norm(c.before), after = norm(c.after), expected = expectedTable(base, season), live = await read(season);
  if (sameRow(before, after)) throw new Error("before and after are the same");
  if (!sameRow(before, expected[id] ?? null)) throw new Error(`before isn't what is on file for player ${id}`);
  if (!sameRow(after, live[id] ?? null)) throw new Error(`MFL doesn't show the approved record for player ${id}`);
  const file = path.join(dir, "corrections.jsonl"), text = fs.readFileSync(file, "utf8"), lines = text ? text.replace(/\n$/, "").split("\n") : [];
  const entry = { n: lines.length + 1, season, player_id: id, before, after, reason: s(c.reason), approval_ref: s(c.approval_ref), approved_on: s(c.approved_on), recorded_at: nowIso, prev: lines.length ? sha256(lines[lines.length - 1]) : GENESIS };
  fs.appendFileSync(file, `${correctionLine(entry)}\n`);
  return { entry, still_different: compareTables(expectedTable(loadBaseline(dir), season), live).length };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i >= 0 ? s(args[i + 1]) : ""; };
  const nowIso = new Date().toISOString();
  try {
    if (args[0] === "approve") {
      const { entry, still_different } = await approve({ correction: JSON.parse(fs.readFileSync(args[1], "utf8")), read: readTable, nowIso });
      console.log(`Recorded correction ${entry.n} (${entry.season}, player ${entry.player_id}). Other records that still differ in ${entry.season}: ${still_different}.`);
    } else {
      const act = await activeSeasonForJobs({});
      if (!act.ok) throw new Error(`the active season couldn't be read (${act.reason})`);
      if (args[0] === "capture") {
        const m = await capture({ season: opt("--season"), active: act.season, read: readTable, nowIso });
        console.log(`Captured ${opt("--season")}: ${m.records} records, sha256 ${m.sha256}.`);
      } else {
        const out = await audit({ base: loadBaseline(), active: act.season, only: opt("--season"), read: readTable, problems: historyProblems() });
        const text = report(out, nowIso);
        console.log(text);
        if (opt("--json")) fs.writeFileSync(opt("--json"), `${JSON.stringify({ checked_at: nowIso, ...out }, null, 1)}\n`);
        if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
        process.exitCode = out.code;
      }
    }
  } catch (e) { console.error(`NOT CHECKED: ${s(e && e.message)}`); process.exitCode = 2; }
}
