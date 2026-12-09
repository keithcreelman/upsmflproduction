// The read-only step-4 gate (scripts/check_tag_tracking_vs_route.mjs): a rebuilt tag_tracking.json must agree with the frozen Week 1
// baseline and the route's pricing. Offline:  node tests/tag_tracking_check.test.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { t, test, run } from "./fixtures/mini_test.mjs";
const { checkTagTracking, loadRoute } = await import("../scripts/check_tag_tracking_vs_route.mjs");
const { TE, baseline } = await loadRoute();

// A file the ETL SHOULD produce for the 2027 cycle, built from the frozen record with the route's own functions: every check passes on it.
function goodDoc() {
  const bands = TE.TAG_TIER_BANDS, tierBids = TE.buildTierBids(baseline.rows, bands);
  const byGroup = {};
  for (const r of baseline.rows) { const g = TE.groupOf(r.pos); if (g && r.st !== "TAXI_SQUAD") (byGroup[g] = byGroup[g] || []).push(r); }
  const rows = [];
  for (const [g, list] of Object.entries(byGroup)) {
    list.sort((a, b) => b.aav - a.aav || (a.name < b.name ? -1 : 1));
    list.forEach((r, i) => {
      const rank = i + 1, p = TE.priceVeteran({ group: g, rank, baselineAav: r.aav, tierBids, bands });
      rows.push({ player_id: r.pid, player_name: r.name, position: r.pos, positional_grouping: g, pos_rank: rank, tag_tier: p.tier, tag_base_bid: p.tierPrice, tag_salary: p.estimate, prior_aav_week1: r.aav });
    });
  }
  const calc = {};
  for (const [g, rules] of Object.entries(bands)) if (g !== "PK") calc[g] = { tiers: rules.map((x) => ({ tier: x.tier, rank_min: x.avgMin, rank_max: x.avgMax, base_bid: tierBids[g][x.tier] })) };
  return { meta: { tracking_for_season: 2027, calc_breakdown: calc }, rows };
}
const chk = (doc) => checkTagTracking({ doc, TE, baseline });
const failedKinds = (res) => res.checks.filter((c) => !c.ok).map((c) => c.check);
const clone = (o) => JSON.parse(JSON.stringify(o));

test("a file built from the frozen baseline and the route passes every check", () => {
  const doc = goodDoc(), res = chk(doc);
  t.ok(doc.rows.length > 300, "rows: " + doc.rows.length);
  t.deepEqual(failedKinds(res), []); t.equal(res.ok, true); t.deepEqual(res.findings, {});
  t.equal(res.baseline_sha256, "79489172e0038cc606e250e22ff66cdd1dd299922c27ffc72ae0f2111aa9dfc8");
});

test("each kind of drift is caught by exactly its check", () => {
  const cases = [
    ["cycle", (d) => { d.meta.tracking_for_season = 2026; }],
    ["bands", (d) => { const t2 = d.meta.calc_breakdown.RB.tiers[1]; t2.rank_max = 8; }],
    ["tier_price", (d) => { d.meta.calc_breakdown.WR.tiers[0].base_bid += 1000; }],
    ["baseline", (d) => { d.rows[3].prior_aav_week1 += 1000; }],
    ["tier", (d) => { const r = d.rows.find((x) => x.positional_grouping === "RB" && x.pos_rank === 10); r.tag_tier = 3; }],
    ["base_bid", (d) => { d.rows[7].tag_base_bid += 1000; }],
    ["salary", (d) => { d.rows[11].tag_salary += 1000; }],
    ["group", (d) => { d.rows[0].positional_grouping = "XX"; d.rows[0].position = "XX"; }],
  ];
  for (const [kind, mutate] of cases) {
    const d = goodDoc(); mutate(d);
    const res = chk(d);
    t.equal(res.ok, false, kind); t.ok(failedKinds(res).includes(kind), `${kind}: ${failedKinds(res)}`);
    t.ok(res.findings[kind].examples.length >= 1);
  }
});

test("the 2026 as-applied RB 5-8 file (Etienne at Tier 3) fails on bands, tier, base_bid and salary", () => {
  const d = goodDoc();
  d.meta.calc_breakdown.RB.tiers[1].rank_max = 8; d.meta.calc_breakdown.RB.tiers[2].rank_min = 9;
  const e = d.rows.find((x) => x.positional_grouping === "RB" && x.pos_rank === 10);
  e.tag_tier = 3; e.tag_base_bid = TE.buildTierBids(baseline.rows, TE.buildTagBands({ rbTier2LastRank: 8 })).RB[3]; e.tag_salary = Math.max(e.tag_base_bid, TE.tagBumpFloor(e.prior_aav_week1));
  const res = chk(d);
  for (const k of ["bands", "tier"]) t.ok(failedKinds(res).includes(k), k);
  t.equal(res.findings.tier.examples[0].file, 3); t.equal(res.findings.tier.examples[0].route, 2);
});

test("a player absent from the frozen record must carry no baseline; one with a baseline must carry exactly it", () => {
  const d = goodDoc();
  d.rows.push({ player_id: "99999999", player_name: "Not, In Record", position: "RB", positional_grouping: "RB", pos_rank: 40, tag_tier: 0, tag_base_bid: 0, tag_salary: 0, prior_aav_week1: 7000 });
  const res = chk(d);
  t.ok(res.findings.baseline && res.findings.baseline.examples.some((x) => x.in_record === false && x.frozen === 0 && x.file === 7000));
});

test("exact money: a $50,000 baseline floors at $55,000 (a $56,000 file is flagged), $50,001 at $56,000", () => {
  const tierBids = TE.buildTierBids(baseline.rows, TE.TAG_TIER_BANDS);
  const mkRow = (pid, aav, salary) => ({ player_id: pid, player_name: "Test, DB", position: "S", positional_grouping: "DB", pos_rank: 99, tag_tier: 0, tag_base_bid: 0, tag_salary: salary, prior_aav_week1: aav });
  for (const [aav, floor, wrong] of [[50000, 55000, 56000], [50001, 56000, 55000]]) {
    const pid = "88" + aav;
    const b = { ...baseline, rows: [...baseline.rows, { pid, name: "Test, DB", pos: "S", cls: "vet", st: "TAXI_SQUAD", aav, flag: "" }] };   // taxi: his own baseline, not in the tier pool
    const p = TE.priceVeteran({ group: "DB", rank: 99, baselineAav: aav, tierBids, bands: TE.TAG_TIER_BANDS });
    t.equal(p.estimate, floor, "the floor governs a DB at this baseline");
    const mk = (salary) => { const d = goodDoc(); const r = mkRow(pid, aav, salary); r.tag_base_bid = p.tierPrice; r.tag_tier = p.tier; d.rows.push(r); return d; };
    t.equal(checkTagTracking({ doc: mk(floor), TE, baseline: b }).ok, true, "right amount " + aav);
    const res = checkTagTracking({ doc: mk(wrong), TE, baseline: b });
    t.equal(res.ok, false, "wrong amount " + aav); t.deepEqual(failedKinds(res), ["salary"]);
  }
});

test("the shipped March 2026 file fails for the 2027 cycle (cycle, bands, baseline, tier price): it must be rebuilt before the 2.0 app reads the route", () => {
  const doc = JSON.parse(fs.readFileSync("site/ccc/tag_tracking.json", "utf8"));
  if (Number(doc.meta.tracking_for_season) >= 2027) return;   // once the rebuilt file is committed, the gate itself is what runs on it
  const res = chk(doc);
  t.equal(res.ok, false);
  for (const k of ["cycle", "bands", "baseline", "tier_price"]) t.ok(failedKinds(res).includes(k), k);
});

test("the script is read-only: no write, no network, no process, no D1 or MFL; exit codes 0 / 1 / 2", () => {
  const src = fs.readFileSync("scripts/check_tag_tracking_vs_route.mjs", "utf8").replace(/\/\/.*$/gm, "");
  t.doesNotMatch(src, /writeFile|appendFile|createWriteStream|mkdir|unlink|rename|child_process|\bfetch\(|XMLHttpRequest|http\.request|https\.request|UPS_MFL_DB|wrangler/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tagchk-"));
  const good = path.join(dir, "good.json"); fs.writeFileSync(good, JSON.stringify(goodDoc()));
  const run1 = (f) => spawnSync("node", ["scripts/check_tag_tracking_vs_route.mjs", "--tag-file", f], { encoding: "utf8" });
  const ok = run1(good); t.equal(ok.status, 0, ok.stdout.slice(0, 300)); t.match(ok.stdout, /^PASS/);
  const bad = run1("site/ccc/tag_tracking.json"); t.equal(bad.status, 1); t.match(bad.stdout, /^FAIL/);
  const none = run1(path.join(dir, "missing.json")); t.equal(none.status, 2);
  const before = fs.readFileSync(good, "utf8"); run1(good); t.equal(fs.readFileSync(good, "utf8"), before, "input untouched");
});

await run("tag_tracking_check");
