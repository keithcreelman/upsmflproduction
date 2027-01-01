#!/usr/bin/env node
// Build the stored position season totals behind 2.0's season-stat ranks (#1515; Keith 2026-12-07 "B").
// Reads nflverse-derived D1 tables, sums them with the worker's own buildGroups (worker/src/position_season_stats.js),
// and stores the result in nfl_position_season_stats (migration 0183). Runs after the nflverse stats refresh
// (.github/workflows/position-season-stats-build.yml).
//
//   node pipelines/etl/scripts/build_position_season_stats.mjs --remote            # read production, print a summary, write NOTHING
//   node pipelines/etl/scripts/build_position_season_stats.mjs --remote --write    # also store the copy
//   --season YYYY      default: the newest season in nfl_player_weekly
//   --out <dir>        also write the built payloads as JSON files (outside the repo)
// Without --remote it does nothing: production access is an explicit opt-in. Run from a directory whose wrangler.toml
// binds ups-mfl-db (worker/). About 44k rows read per run.
//
// It refuses (exit 1, nothing written) when the box, snap or play-by-play refresh is recorded as failed, when no week is
// complete, when any read fails, or when the refresh stamps change while it is running.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { buildGroups, stampString, SQL, POSITION_GROUPS, BUILD_VERSION, STORE_TABLE } from "../../../worker/src/position_season_stats.js";

export const PART_CHARS = 50000;      // each INSERT stays well under D1's 100 kB statement limit
export const MIN_TEAMS_IN_WEEK = 26;  // a schedule listing fewer clubs than this is incomplete, not a bye week
const REQUIRED_OK = ["nflverse_weekly", "nflverse_snaps", "nflverse_pbp"];   // pfr_advstats only adds fields; missing ones show as missing

export const EXPECTED_SQL =
  "SELECT week, COUNT(DISTINCT team) AS n FROM nfl_team_vegas_weekly WHERE season = ? AND week BETWEEN 1 AND 18 GROUP BY week";
export const SEASON_SQL = "SELECT MAX(season) AS season FROM nfl_player_weekly";
export const STAMPS_SQL = "SELECT source, last_run_utc, status FROM etl_runs WHERE source IN ('nflverse_weekly', 'nflverse_snaps', 'nflverse_pbp', 'pfr_advstats')";
export const META_SQL = "SELECT through_week, payload FROM " + STORE_TABLE + " WHERE season = ? AND through_week IN (?, ?) AND pos_group = '_meta'";

export class Refusal extends Error {}

export function checkStamps(rows) {
  const by = Object.fromEntries((rows || []).map((r) => [r.source, r]));
  const bad = REQUIRED_OK.filter((s) => !by[s] || !by[s].last_run_utc || by[s].status === "error");
  if (bad.length) throw new Refusal("refresh not usable: " + bad.map((s) => s + "=" + (by[s] ? by[s].status : "never run")).join(", "));
  return stampString(rows);
}

// The last week W such that every week 1..W has box rows AND snap rows for every club the schedule lists. A week still
// being played is therefore never stored. (A week with a game that is never played would stop W before it.)
export function completeThrough(expectedRows, boxRows, snapRows) {
  const clubs = (rows) => {
    const by = {};
    for (const r of rows) if (r.team != null) (by[r.week] = by[r.week] || new Set()).add(r.team);
    return by;
  };
  const exp = Object.fromEntries((expectedRows || []).map((r) => [Number(r.week), Number(r.n)]));
  const box = clubs(boxRows), snaps = clubs(snapRows);
  let w = 0;
  while (w < 18) {
    const n = exp[w + 1];
    if (!(n >= MIN_TEAMS_IN_WEEK) || (box[w + 1]?.size || 0) < n || (snaps[w + 1]?.size || 0) < n) break;
    w += 1;
  }
  return w;
}

export function split(text, size = PART_CHARS) {
  const out = [];
  for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
  return out;
}

const q = (v) => (typeof v === "number" ? String(v) : "'" + String(v).replace(/'/g, "''") + "'");

// Statements for one window. Unchanged sums (same hash and build version): only the meta row is rewritten (new stamps).
export function planWindow({ season, through, groups, stamps, builtUtc, existing }) {
  const text = Object.fromEntries(POSITION_GROUPS.map((g) => [g, JSON.stringify(groups[g])]));
  const hash = crypto.createHash("sha256").update(POSITION_GROUPS.map((g) => text[g]).join("\n")).digest("hex");
  const parts = Object.fromEntries(POSITION_GROUPS.map((g) => [g, split(text[g])]));
  const meta = { v: BUILD_VERSION, stamps, built_utc: builtUtc, hash, parts: Object.fromEntries(POSITION_GROUPS.map((g) => [g, parts[g].length])) };
  const unchanged = !!existing && existing.v === BUILD_VERSION && existing.hash === hash;
  const insert = (grp, part, payload) =>
    `INSERT OR REPLACE INTO ${STORE_TABLE} (season, through_week, pos_group, part, payload) VALUES (${q(season)}, ${q(through)}, ${q(grp)}, ${q(part)}, ${q(payload)});`;
  const sql = [];
  if (!unchanged) {
    sql.push(`DELETE FROM ${STORE_TABLE} WHERE season = ${q(season)} AND through_week = ${q(through)};`);
    for (const g of POSITION_GROUPS) parts[g].forEach((p, i) => sql.push(insert(g, i, p)));
  }
  sql.push(insert("_meta", 0, JSON.stringify(meta)));
  const chars = POSITION_GROUPS.reduce((n, g) => n + text[g].length, 0);
  return { through, unchanged, sql, text, chars, parts: meta.parts, players: Object.fromEntries(POSITION_GROUPS.map((g) => [g, groups[g].players.length])) };
}

// query(sql, ...binds) -> rows, and throws on failure. Reads only.
export async function planBuild({ query, season = null, now = () => new Date() }) {
  const yr = season || Number((await query(SEASON_SQL))[0]?.season);
  if (!(yr >= 2000)) throw new Refusal("no season in nfl_player_weekly");
  const stamps = checkStamps(await query(STAMPS_SQL));
  const expected = await query(EXPECTED_SQL, yr);
  const box = await query(SQL.box, yr, 18);
  const snaps = await query(SQL.snaps, yr, 18);
  const latest = completeThrough(expected, box, snaps);
  if (!latest) throw new Refusal(`no complete week yet for ${yr}`);
  const ext = await query(SQL.ext, yr, latest);
  const rz = await query(SQL.rz, yr, latest);
  const map = await query(SQL.map);
  const rzMarks = await query(SQL.rzMarks, yr, latest);
  // The newest complete week and the one before: the app asks for the last week whose games are all final, which can
  // trail the stored data by one while MFL catches up.
  const throughs = latest > 1 ? [latest, latest - 1] : [latest];
  let existing = [];
  try { existing = await query(META_SQL, yr, latest, latest > 1 ? latest - 1 : latest); } catch (e) { if (!/no such table/i.test(String(e.message))) throw e; }
  const metaOf = Object.fromEntries(existing.map((r) => { try { return [r.through_week, JSON.parse(r.payload)]; } catch (_) { return [r.through_week, null]; } }));
  const builtUtc = now().toISOString();
  const windows = throughs.map((through) => {
    const upTo = (rows) => rows.filter((r) => Number(r.week) <= through);
    const groups = buildGroups({ box: upTo(box), ext: upTo(ext), rz: upTo(rz), snaps: upTo(snaps), map, rzMarks: upTo(rzMarks) }, yr, through);
    return planWindow({ season: yr, through, groups, stamps, builtUtc, existing: metaOf[through] });
  });
  // keep only these windows
  const cleanup = [`DELETE FROM ${STORE_TABLE} WHERE season < ${q(yr)} OR (season = ${q(yr)} AND through_week < ${q(Math.min(...throughs))});`];
  return { season: yr, latest, stamps, windows, sql: [...windows.flatMap((w) => w.sql), ...cleanup] };
}

// Plan, then (only if asked) store: the stamps must still be the ones the sums were read under.
export async function build({ query, execFile = null, season = null, now }) {
  const plan = await planBuild({ query, season, now });
  if (!execFile) return { ...plan, written: false };
  if (checkStamps(await query(STAMPS_SQL)) !== plan.stamps) throw new Refusal("a stats refresh ran during the build; run it again");
  await execFile(plan.sql.join("\n") + "\n");
  return { ...plan, written: true };
}

// ── command line ──
function wrangler(args) {
  const [bin, ...pre] = (process.env.D1_WRANGLER || "npx --yes wrangler@4.131.2").split(" ");
  try {
    return execFileSync(bin, [...pre, "d1", "execute", "ups-mfl-db", "--remote", ...args], { maxBuffer: 1 << 29, stdio: ["ignore", "pipe", "pipe"] }).toString();
  } catch (e) {
    // with --json wrangler reports a SQL error on stdout, so both streams belong in the message
    throw new Error(("wrangler failed: " + (e.stdout || "") + " " + (e.stderr || "")).replace(/\s+/g, " ").slice(0, 600));
  }
}
function remoteQuery(tally) {
  return async (sql, ...binds) => {
    let i = 0;
    const text = sql.replace(/\?/g, () => { const v = binds[i++]; if (!Number.isInteger(v)) throw new Error("bind"); return String(v); });
    if (!/^SELECT\b/i.test(text)) throw new Error("refused: only SELECT is read this way");
    const out = wrangler(["--json", "--command", text]);
    const res = JSON.parse(out.slice(out.indexOf("[")))[0];
    tally.rowsRead += Number(res.meta?.rows_read || 0);
    return res.results;
  };
}
async function main() {
  const args = process.argv.slice(2);
  const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
  if (!args.includes("--remote")) { console.error("Nothing done. Pass --remote to read production D1 (add --write to store the copy)."); process.exit(2); }
  const write = args.includes("--write");
  const tally = { rowsRead: 0 };
  const execFile = !write ? null : async (sql) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pss-")), file = path.join(dir, "store.sql");
    fs.writeFileSync(file, sql);
    wrangler(["--file", file]);   // one file = one transaction
  };
  let out;
  try {
    out = await build({ query: remoteQuery(tally), execFile, season: opt("--season") ? Number(opt("--season")) : null });
  } catch (e) {
    const err = String(e.message || e).slice(0, 600);
    console.error(`::error title=position season totals::${e instanceof Refusal ? "not built: " : "failed: "}${err.replace(/\n/g, " ")}`);
    process.exit(1);
  }
  const dir = opt("--out");
  if (dir) {
    fs.mkdirSync(dir, { recursive: true });
    for (const w of out.windows) for (const g of POSITION_GROUPS) fs.writeFileSync(path.join(dir, `${out.season}-${w.through}-${g}.json`), w.text[g]);
  }
  console.log(`season ${out.season}, complete through week ${out.latest}; ${out.written ? "STORED" : "dry run, nothing written"}; rows read ${tally.rowsRead}`);
  for (const w of out.windows) {
    const parts = Object.values(w.parts).reduce((a, b) => a + b, 0);
    console.log(`  through ${w.through}: ${w.unchanged ? "unchanged (stamps only)" : "rewrite"}; ${parts} parts + 1 meta; ${w.chars} chars; players ${JSON.stringify(w.players)}`);
  }
  console.log(`  statements ${out.sql.length}, longest ${Math.max(...out.sql.map((s) => Buffer.byteLength(s)))} bytes`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
