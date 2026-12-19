// LOCAL-ONLY DATA: analysis inputs and generated outputs that stay out of the tracked tree and off the site.
//   node tests/local_only_data_paths.test.mjs
//
// Requires:
//   * none of the listed paths is tracked (they are generated or kept locally, under the git-ignored pipelines/etl/data/);
//   * no site file requests the removed Stats Workbench data file, and the Workbench defines none of its columns;
//   * the auction builders write their bid-level outputs to the git-ignored local folder, not to a tracked one.
// Reads files only. Nothing is sent anywhere.
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { t, test, run } from "./fixtures/mini_test.mjs";

const tracked = execFileSync("git", ["ls-files"], { encoding: "utf8" }).split("\n").filter(Boolean);

const LOCAL_ONLY = [
  /^data\/discord-archives\//,
  /^data\/misc_data\/PFF_/i,
  /^site\/stats_workbench\/pff_separation_/,
  /^pipelines\/etl\/scripts\/build_pff_separation\.py$/,
  /^docs\/auction\/analysis_v6_war_room\.md$/,
  /^docs\/auction\/data\/(auction_intel\.json|auction_scouting\.json|bids_enriched\.csv|master_bids_tiers\.csv)$/,
];

test("local-only paths are not tracked", () => {
  const hits = tracked.filter((p) => LOCAL_ONLY.some((re) => re.test(p)));
  t.deepEqual(hits, [], `tracked local-only paths: ${hits.join(", ")}`);
});

test("no site file requests the removed Workbench data file", () => {
  const siteFiles = tracked.filter((p) => /^(site\/.*|header_custom_v2\.html|footer_custom_v2\.html)$/.test(p) && /\.(html|js|mjs|json)$/.test(p));
  const hits = siteFiles.filter((p) => /pff_separation_/i.test(fs.readFileSync(p, "utf8")));
  t.deepEqual(hits, [], `site files referencing it: ${hits.join(", ")}`);
});

test("the Stats Workbench defines none of the removed columns", () => {
  const html = fs.readFileSync("site/stats_workbench/stats_workbench.html", "utf8");
  t.doesNotMatch(html, /route_separation/);
  t.doesNotMatch(html, /\bsep_(man|zone|pct|rt)\b/);
  t.doesNotMatch(html, /sepByGsis/);
  t.doesNotMatch(html, /\bPFF\b/);
  t.match(html, /ngs_sep:/, "NGS separation (a different source) stays");
});

test("auction builders keep bid-level outputs in the git-ignored local folder", () => {
  const intel = fs.readFileSync("pipelines/etl/scripts/build_auction_intel.py", "utf8");
  t.match(intel, /OUT_DIR = REPO \/ "pipelines" \/ "etl" \/ "data" \/ "private" \/ "auction"/);
  const tiers = fs.readFileSync("pipelines/etl/scripts/build_auction_tier_dataset.py", "utf8");
  t.match(tiers, /os\.path\.join\(PRIVATE,\s*"master_bids_tiers\.csv"\)/);
  t.match(tiers, /os\.path\.join\(PRIVATE,\s*"bids_enriched\.csv"\)/);
  const ignore = fs.readFileSync(".gitignore", "utf8");
  t.match(ignore, /^pipelines\/etl\/data\/$/m);
});

await run("local_only_data_paths");
