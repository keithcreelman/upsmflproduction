#!/usr/bin/env node
// seed_missing_extension_previews.mjs — add the MISSING final-year players to site/trades/extension_previews_<season>.json,
// priced by the worker's own canonical pricer (worker/src/extension_pricing.js canonicalizePreviewRows → priceExtension). No second
// pricing implementation exists here: every number comes from that module.
//
// WHY (the extension-price dependency of #1572): the worker's /roster-workbench offers a price only for players who already have a row in
// this file (it re-prices those rows live), and the hourly refresh (refresh_extension_previews_json.py) writes the worker's answer back
// into the same file. That loop never ADDS a player: the row set was seeded in the offseason (136 players on 2026-06-01) and has only
// shrunk since (79 on 2026-11-25). Anyone who became a final-year player on a roster later (in-season waiver pickups, trade acquisitions
// such as Kirk Cousins on 2026-11-10) has no row, so no surface can show or send his extension price. The durable fix is in the worker
// (price every final-year player live, not only the file's rows), held by the worker hold; this script is the data-only bridge.
//
// What it does (read-only unless --write):
//   1. reads the LIVE /roster-workbench (current contracts, positions, franchises, salary_unresolved) and MFL's 2025 rosters (the "prior"
//      contract the pricer uses for the AAV roll-forward repair) through the worker's public read routes;
//   2. for every rostered player with exactly 1 year remaining and NO row in the file, prices 1YR and 2YR flat with canonicalizePreviewRows,
//      with the league's franchise abbreviation as the Ext: label (the same inputs the worker uses);
//   3. never invents: a player the pricer refuses (blank salary, no AAV, unknown position, …) is listed as refused, not priced;
//   4. prints a report; with --write it appends the new rows (existing rows are left byte-for-byte as they are).
// It does NOT decide eligibility or windows: the classic apps and UPS 2.0 gate the offer with the Front Office rules (extensionAvailableFor
// and the shared window rule), exactly as they do for the rows already in the file. It writes nothing to MFL, D1 or the worker.
//
//   node pipelines/etl/scripts/seed_missing_extension_previews.mjs [--season 2026] [--league 74598] [--write] [--json report.json]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..");
const P = await import(pathToFileURL(path.join(ROOT, "worker/src/extension_pricing.js")).href);
const WORKER = "https://upsmflproduction.keith-creelman.workers.dev";

function arg(name, dflt) { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : dflt; }
const season = String(arg("--season", "2026")), league = String(arg("--league", "74598"));
const out = path.join(ROOT, `site/trades/extension_previews_${season}.json`);
const asList = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);
const s = (v) => String(v == null ? "" : v).trim();

async function getJson(url) {
  const r = await fetch(url, { headers: { "User-Agent": "ups-extension-previews-seed" } });
  if (!r.ok) throw new Error(`${r.status} ${url.replace(/\?.*$/, "")}`);
  return r.json();
}

// pure core (tested offline): -> { rows: [new rows], refused: [{ pid, name, reason }], candidates }
// preview_ts (Keith 2026-12-02: "record the actual generation time or explicitly identify an unknown time"): the moment of the LIVE contracts
// these prices were computed from (/roster-workbench generated_at), in UTC, in the "YYYY-MM-DD HH:MM:SS" shape every reader sorts on, with the
// zone written out; preview_ts_source says where it came from. No generated_at -> "unknown" (never a made-up time).
export function previewStamp(generatedAt) {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(?:\.\d+)?Z$/.exec(String(generatedAt || ""));
  return m ? { preview_ts: `${m[1]} ${m[2]} UTC`, preview_ts_source: "seed_missing_extension_previews.mjs: /roster-workbench generated_at (the live contracts priced), UTC" }
    : { preview_ts: "unknown", preview_ts_source: "seed_missing_extension_previews.mjs: /roster-workbench gave no generated_at; generation time unknown" };
}
export function seedRows({ workbench, priorRosters, existing, season: yr }) {
  const stamp = previewStamp(workbench && workbench.generated_at);
  const have = new Set(asList(existing).map((r) => s(r.player_id)));
  const assetsByFranchise = {}, abbrevByFid = {}, meta = {};
  for (const t of asList(workbench && workbench.teams)) {
    const fid = s(t.franchise_id);
    abbrevByFid[fid] = s(t.franchise_abbrev);
    assetsByFranchise[fid] = asList(t.players).map((p) => ({ type: "PLAYER", player_id: s(p.id), position: s(p.position), salary: p.salary, years: p.years,
      contract_info: s(p.special) === "-" ? "" : s(p.special), salary_blank: p.salary_unresolved === true }));
    for (const p of asList(t.players)) meta[s(p.id)] = { fid, fname: s(t.franchise_name), name: s(p.name), pos: s(p.position), years: Number(p.years) };
  }
  // last season's contracts by player (MFL rosters export of season - 1); null when unreadable, which makes the pricer offer nothing
  let prior = null;
  if (priorRosters && priorRosters.rosters) {
    prior = {};
    for (const f of asList(priorRosters.rosters.franchise)) for (const p of asList(f.player)) prior[s(p.id)] = { years: s(p.contractYear), info: s(p.contractInfo) };
  }
  const want = [], candidates = [];
  for (const pid of Object.keys(meta)) {
    const m = meta[pid];
    if (m.years !== 1 || have.has(pid)) continue;
    candidates.push(pid);
    for (const term of ["1YR", "2YR"]) want.push({ player_id: pid, franchise_id: m.fid, extension_term: term, loaded_indicator: "NONE" });
  }
  const c = P.canonicalizePreviewRows({ rows: want, assetsByFranchise, abbrevByFid, prior });
  const priced = new Set(c.rows.map((r) => r.player_id + "|" + r.extension_term));
  const refused = [];
  for (const w of want) {
    if (priced.has(w.player_id + "|" + w.extension_term)) continue;
    const m = meta[w.player_id], a = assetsByFranchise[m.fid].find((x) => x.player_id === w.player_id);
    const why = P.priceExtension({ position: a.position, yearsRemaining: a.years, salary: a.salary, contractInfo: a.contract_info, prior: prior ? prior[w.player_id] || null : undefined, term: w.extension_term, loaded: "NONE" });
    refused.push({ pid: w.player_id, name: m.name, term: w.extension_term, reason: a.salary_blank ? "salary_blank" : !prior ? "prior_unreadable" : why.ok ? "dropped" : why.reason });
  }
  const rows = c.rows.map((r) => {
    const m = meta[r.player_id];
    return { nfl_season: yr, franchise_id: m.fid, player_id: r.player_id, preview_ts: stamp.preview_ts, preview_ts_source: stamp.preview_ts_source, extension_term: r.extension_term, loaded_indicator: "NONE",
      success: 1, error_message: null, new_contract_status: r.new_contract_status, new_contract_length: r.new_contract_length, new_TCV: r.new_TCV,
      new_aav_current: r.new_aav_current, new_aav_future: r.new_aav_future, new_contract_guarantee: r.new_contract_guarantee,
      preview_contract_info_string: r.preview_contract_info_string, franchise_name: m.fname, player_name: m.name, position: m.pos,
      committed: 0, committed_ts: null, committed_event_id: null, mfl_post_status: null, mfl_post_ts: null, mfl_post_error: null,
      reverted: 0, reverted_ts: null, reverted_event_id: null, mfl_revert_status: null, mfl_revert_ts: null, mfl_revert_error: null };
  });
  return { rows, refused, candidates };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const existing = JSON.parse(fs.readFileSync(out, "utf8"));
  const workbench = await getJson(`${WORKER}/roster-workbench?L=${league}&YEAR=${season}`);
  const priorRosters = await getJson(`${WORKER}/api/mfl-export?TYPE=rosters&L=${league}&YEAR=${Number(season) - 1}&JSON=1`);
  const r = seedRows({ workbench, priorRosters, existing, season });
  console.log(`pricer ${P.PRICING_VERSION}; workbench generated_at ${workbench.generated_at}`);
  console.log(`final-year players with no row: ${r.candidates.length}; rows priced: ${r.rows.length}; refused: ${r.refused.length}`);
  for (const x of r.refused) console.log(`  refused ${x.name} (${x.pid}) ${x.term}: ${x.reason}`);
  const rep = arg("--json", "");
  if (rep) fs.writeFileSync(rep, JSON.stringify({ generated_at: workbench.generated_at, pricing_version: P.PRICING_VERSION, ...r }, null, 1));
  if (process.argv.includes("--write")) {
    let id = existing.reduce((m, x) => Math.max(m, Number(x.id) || 0), 0);
    const merged = existing.concat(r.rows.map((x) => ({ id: ++id, ...x })));
    // the same bytes as the hourly refresh writes (Python json.dump, ensure_ascii): non-ASCII as \uXXXX, so existing rows don't change
    const ascii = JSON.stringify(merged, null, 1).replace(/[\u0080-\uffff]/g, (ch) => "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0"));
    fs.writeFileSync(out, ascii + "\n");
    console.log(`wrote ${merged.length} rows -> ${path.relative(ROOT, out)}`);
  } else console.log("dry run: nothing written (pass --write)");
}
