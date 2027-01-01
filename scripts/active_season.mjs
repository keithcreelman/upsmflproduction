#!/usr/bin/env node
// Print the league's ACTIVE season (one line on stdout, e.g. 2026), for scheduled jobs that read MFL by season.
//   node scripts/active_season.mjs [--league 74598]
//
// The calendar year is not the season: MFL's next league does not exist until it is renewed, and Week 17 runs into
// January. This is the worker's own resolver (worker/src/league_year.js resolveActiveSeason), so a job and the worker
// (its R2 snapshots included) always agree. It moves to the next season only when that league exists AND the old season's
// last week is provably final. MFL unreadable or contradictory → exit 1 with the reason and nothing on stdout: a
// network error is never read as "that league does not exist", and no season is guessed.
//
// Reads public MFL exports only. No key, cookie, database or write.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveActiveSeason, mflSeasonReaders } from "../worker/src/league_year.js";

const STORE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "worker", "fpa_store");
// The finished-season copies the worker ships with, read from the checkout.
const recordedStore = {
  fetch: async (req) => {
    const file = path.join(STORE_DIR, new URL(req.url).pathname);
    return fs.existsSync(file) ? new Response(fs.readFileSync(file, "utf8")) : new Response("", { status: 404 });
  },
};

export async function activeSeasonForJobs({ leagueId = "74598", nowMs = Date.now(), fetchImpl = globalThis.fetch,
  attempts = 3, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const read = (url) => fetchImpl(url, { headers: { "User-Agent": "upsmflproduction-active-season" }, signal: AbortSignal.timeout(20000) });
  let r = null;
  for (let i = 0; i < attempts; i += 1) {
    if (i) await wait(10000 * i);
    r = await resolveActiveSeason({ leagueId, nowMs, ...mflSeasonReaders({ leagueId, fetchImpl: read, store: recordedStore }) });
    if (r.ok) return r;
  }
  return r;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf("--league");
  const r = await activeSeasonForJobs(at > 0 ? { leagueId: process.argv[at + 1] } : {});
  if (r.ok && /^20\d\d$/.test(r.season)) {
    console.error(`active season ${r.season} (${r.source})`);
    console.log(r.season);
  } else {
    console.error(`::error::The active season could not be read from MFL (${r.reason || r.season}). Nothing was guessed.`);
    process.exitCode = 1;
  }
}
