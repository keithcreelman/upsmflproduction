// Owner attribution regression check (offline).
//
// Canon docs/league_context_v1.md §D.2: a season belongs to the owner who ran
// that season's auction/draft (the auction-of-record owner). A replacement who
// takes over during, or even before, a season he didn't auction gets no credit
// for it; his career starts the first season he auctioned as owner of record.
//
// The rule is written down in four places. This test proves they agree with
// each other and with a read-only copy of the canonical D1 tables
// (src_franchises / src_standings / src_final_standings), and that owner totals
// reconcile to league totals with nothing unassigned.
//
//   1. Canon §D.2 "Known transitions" table
//   2. worker /api/standings TAKEOVERS_ALL
//   3. pipelines/etl/wire/wire_data.py ATTRIBUTION_FIXTURES
//   4. pipelines/etl/config/owner_tenure_overrides.json

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const FIX = JSON.parse(read("tests/fixtures/owner_attribution_2026_12_05.json")).rows;

let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); n++; };

// ---- the four written sources -------------------------------------------
const canonText = read("docs/league_context_v1.md");
const sec = canonText.slice(canonText.indexOf("### Known transitions"), canonText.indexOf("### Implementation note"));
ok(sec.length > 50, "canon §D.2 Known transitions table found");
const canon = [...sec.matchAll(/^\|\s*(\d{4})\s*\|\s*(\d{4})\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|/gm)]
  .map((m) => ({ season: +m[1], fid: m[2], owner: m[3], replacement: m[4] }));

const worker = read("worker/src/index.js");
const tk = worker.slice(worker.indexOf("const TAKEOVERS_ALL = ["), worker.indexOf("];", worker.indexOf("const TAKEOVERS_ALL = [")));
const takeovers = [...tk.matchAll(/season:\s*(\d{4}),\s*fid:\s*"(\d{4})",\s*credited_owner:\s*"([^"]+)",\s*replacement:\s*"([^"]+)"/g)]
  .map((m) => ({ season: +m[1], fid: m[2], owner: m[3], replacement: m[4] }));

const wire = read("pipelines/etl/wire/wire_data.py");
const af = wire.slice(wire.indexOf("ATTRIBUTION_FIXTURES = ["), wire.indexOf("]", wire.indexOf("ATTRIBUTION_FIXTURES = [")));
const fixtures = [...af.matchAll(/\((\d{4}),\s*"(\d{4})",\s*"([^"]+)"\)/g)].map((m) => ({ season: +m[1], fid: m[2], owner: m[3] }));

const overrides = JSON.parse(read("pipelines/etl/config/owner_tenure_overrides.json"));

const key = (r) => `${r.season}/${r.fid}=${r.owner}`;
const canonKeys = canon.map(key).sort();
eq(canonKeys, [
  "2017/0002=Derrick Whitman",
  "2022/0002=AJ Balderelli",
  "2022/0005=Rico Balderelli",
  "2024/0006=Josh Lima",
], "canon §D.2 lists the four documented transitions");
eq(takeovers.map(key).sort(), canonKeys, "worker TAKEOVERS_ALL matches canon §D.2");
eq(fixtures.map(key).sort(), canonKeys, "wire ATTRIBUTION_FIXTURES matches canon §D.2");
eq(takeovers.map((t) => `${t.season}/${t.fid}:${t.replacement}`).sort(),
  canon.map((t) => `${t.season}/${t.fid}:${t.replacement}`).sort(), "worker replacement labels match canon");

// ---- fixture integrity: every franchise-season assigned exactly once -----
const cell = new Map();
for (const r of FIX) {
  const k = `${r.season}/${r.fid}`;
  ok(!cell.has(k), `${k} appears once`);
  ok(typeof r.franchises_owner === "string" && r.franchises_owner.trim() !== "", `${k} has an owner of record`);
  eq(r.standings_owner, r.franchises_owner, `${k} src_standings owner = src_franchises owner`);
  cell.set(k, r);
}
const seasons = [...new Set(FIX.map((r) => r.season))].sort();
eq(seasons[0], 2010, "history starts 2010 (UPS_FOUNDING_SEASON)");
for (const s of seasons) eq(FIX.filter((r) => r.season === s).length, 12, `${s} has 12 franchises`);
const ownerOf = (s, fid) => cell.get(`${s}/${fid}`)?.franchises_owner;
const seasonsOf = (o) => FIX.filter((r) => r.franchises_owner === o).map((r) => r.season).sort();

// ---- each documented transition, in the canonical tables ----------------
for (const t of canon) eq(ownerOf(t.season, t.fid), t.owner, `${t.season}/${t.fid} credited to ${t.owner}`);

// Lima -> Cross: Lima keeps 2024; Cross has nothing before 2025.
eq(ownerOf(2023, "0006"), "Josh Lima", "2023/0006 Lima (clean preseason handoff from Steve Bousquet, Keith 2026-05-23)");
eq(ownerOf(2024, "0006"), "Josh Lima", "2024/0006 stays with Josh Lima");
eq(ownerOf(2025, "0006"), "Brian Cross", "2025/0006 is Brian Cross's first season");
eq(seasonsOf("Brian Cross")[0], 2025, "Brian Cross's career starts 2025, no 2024 record");
eq(seasonsOf("Josh Lima"), [2023, 2024], "Josh Lima = 2023-2024 only");
// 0005: Rico keeps 2022; Martel starts 2023.
eq(ownerOf(2022, "0005"), "Rico Balderelli", "2022/0005 stays with Rico Balderelli");
eq(seasonsOf("Eric Martel")[0], 2023, "Eric Martel's career starts 2023");
// 0002: Whitman 2012-2017, AJ 2018-2022, Whitman again 2023+.
for (let s = 2012; s <= 2017; s++) eq(ownerOf(s, "0002"), "Derrick Whitman", `${s}/0002 Whitman`);
for (let s = 2018; s <= 2022; s++) eq(ownerOf(s, "0002"), "AJ Balderelli", `${s}/0002 AJ Balderelli`);
for (const s of seasons.filter((x) => x >= 2023)) eq(ownerOf(s, "0002"), "Derrick Whitman", `${s}/0002 Whitman`);
eq(seasonsOf("AJ Balderelli")[0], 2018, "AJ Balderelli gets no 2017 record");

// ---- overrides JSON agrees with the canonical tables ----------------------
// Each override says: on this fid, this owner holds [start, end]; the season
// before a start (the takeover year) belongs to someone else.
for (const [fid, entries] of Object.entries(overrides).filter(([k]) => !k.startsWith("_"))) {
  for (const e of entries) {
    const end = e.tenure_end_season ?? seasons[seasons.length - 1];
    for (let s = e.tenure_start_season; s <= end; s++) eq(ownerOf(s, fid), e.owner_name, `override ${fid} ${e.owner_name} holds ${s}`);
    const before = ownerOf(e.tenure_start_season - 1, fid);
    ok(before && before !== e.owner_name, `override ${fid}: ${e.tenure_start_season - 1} is not ${e.owner_name}'s`);
  }
}

// ---- reconciliation: owner totals = league totals ------------------------
const METRICS = ["h2h", "ap_reg", "ap_playoff", "ap_full", "ap_hist"];
const league = {}, owners = {};
const add = (acc, r) => {
  acc.seasons = (acc.seasons || 0) + 1;
  for (const m of METRICS) acc[m] = (acc[m] || [0, 0, 0]).map((v, i) => v + Number(r[m][i] || 0));
  acc.pf = Math.round(((acc.pf || 0) + Number(r.pf || 0)) * 100) / 100;
  acc.titles = (acc.titles || 0) + (r.final_finish === 1 ? 1 : 0);
};
for (const r of FIX) { add(league[r.season] ||= {}, r); add(owners[r.franchises_owner] ||= {}, r); }
const sum = (objs) => { const t = {}; for (const o of objs) { t.seasons = (t.seasons || 0) + o.seasons; t.pf = Math.round(((t.pf || 0) + o.pf) * 100) / 100; t.titles = (t.titles || 0) + o.titles; for (const m of METRICS) t[m] = (t[m] || [0, 0, 0]).map((v, i) => v + o[m][i]); } return t; };
eq(sum(Object.values(owners)), sum(Object.values(league)), "owner totals = league totals for every metric (nothing excluded or unassigned)");

const lastComplete = Math.max(...FIX.filter((r) => r.final_finish != null).map((r) => r.season));
for (const s of seasons) {
  const g = league[s];
  for (const m of ["ap_reg", "ap_playoff", "ap_full", "ap_hist"]) eq(g[m][0], g[m][1], `${s} ${m}: all-play wins = losses`);
  if (s === 2010) {
    // KNOWN DATA DISCREPANCY (reported 2026-12-05, not corrected): 2010
    // head-to-head sums to 105 wins vs 106 losses, one game out of balance.
    // 2010 weekly scores are a known weak spot (MFL O=101 scrape). Kept visible
    // here so a fix, or a new imbalance, changes this line on purpose.
    eq([g.h2h[0], g.h2h[1]], [105, 106], "2010 h2h is the known 105-106 imbalance");
  } else {
    eq(g.h2h[0], g.h2h[1], `${s} h2h wins = losses`);
  }
  if (s <= lastComplete) eq(g.titles, 1, `${s} has exactly one champion`);
}

// ---- owner aliases (pipelines/etl/config/owner_aliases.json) --------------
// Source text stays as recorded; the alias map joins names for owner reports.
const ALIAS = JSON.parse(read("pipelines/etl/config/owner_aliases.json")).owners;
const canonicalOf = new Map();
for (const [owner, def] of Object.entries(ALIAS)) {
  for (const a of def.aliases) {
    eq(ownerOf(a.season, a.franchise_id), a.source_text, `alias ${a.source_text}: source text preserved at ${a.season}/${a.franchise_id}`);
    ok(!canonicalOf.has(a.source_text) || canonicalOf.get(a.source_text) === owner, `alias ${a.source_text} maps to one owner`);
    canonicalOf.set(a.source_text, owner);
  }
}
const personOf = (name) => canonicalOf.get(name) || name;
eq(personOf("Dave Murray"), "David Murray", "Dave Murray (2010) is David Murray (Keith 2026-12-05, #1329 7b)");
const murray = FIX.filter((r) => personOf(r.franchises_owner) === "David Murray").map((r) => `${r.season}/${r.fid}`);
eq(murray, ["2010/0009", "2011/0006"], "David Murray = 2010/0009 + 2011/0006");
// An alias joins names; it never re-attributes a season.
for (const t of canon) eq(personOf(ownerOf(t.season, t.fid)), t.owner, `${t.season}/${t.fid} unchanged by aliases`);
const people = {};
for (const r of FIX) add(people[personOf(r.franchises_owner)] ||= {}, r);
eq(sum(Object.values(people)), sum(Object.values(league)), "person totals (aliases applied) = league totals");
eq(Object.keys(people).length, Object.keys(owners).length - 1, "aliases merge exactly one name pair");

// ---- other committed owner-attributed files use the same attribution -------
// Season-record rulings (Keith 2026-12-06, #1329): the committed SEASON-RECORD files already carry them, while
// the D1 fixture above is the pre-apply snapshot. Per-pick attributions (rookie_draft_history) and the sealed
// valuation input follow the fixture until their pipelines regenerate / reseal after the D1 update is applied.
const AJSON = JSON.parse(read("pipelines/etl/config/owner_aliases.json"));
const RULINGS = new Map([
  ...(AJSON.season_record_rulings || []).map((r) => [`${r.season}/${r.franchise_id}`, r.owner]),
  ...Object.entries(AJSON.joint_owners || {}).flatMap(([name, d]) => (d.season_records || []).map((r) => [`${r.season}/${r.franchise_id}`, name])),
]);
eq([...RULINGS.entries()].sort(), [["2012/0003", "Kevin Bousquet"], ["2018/0002", "AJ & Rico Balderelli"]], "the two ruled season records");
const recordOf = (s, fid) => RULINGS.get(`${s}/${fid}`) ?? ownerOf(s, fid);
const allplay = JSON.parse(read("site/standings/allplay_history.json")).seasons;
for (const [s, v] of Object.entries(allplay)) for (const [fid, f] of Object.entries(v.franchises))
  eq(f.owner, recordOf(+s, fid), `allplay_history ${s}/${fid} owner`);
const h2hOwners = JSON.parse(read("site/standings/h2h_history.json")).owners;
for (const [s, m] of Object.entries(h2hOwners)) for (const [fid, o] of Object.entries(m))
  eq(o, recordOf(+s, fid), `h2h_history ${s}/${fid} owner`);
const titles = JSON.parse(read("site/champions_panels.json")).title_leaders;
ok(!titles.some((t) => t.franchise === "Kris Lake" && t.years.includes("2012")), "champions_panels: Kris Lake holds no 2012 title");
ok(titles.some((t) => t.franchise === "Kevin Bousquet" && t.years === "2012"), "champions_panels: Kevin Bousquet holds the 2012 title");
const valuation = JSON.parse(read("pipelines/etl/inputs/valuation/franchise_history_2010_2025.json")).owners;
for (const [s, m] of Object.entries(valuation)) for (const [fid, o] of Object.entries(m))
  eq(o, ownerOf(+s, fid), `valuation franchise_history ${s}/${fid} owner`);
const picks = JSON.parse(read("site/rookies/rookie_draft_history.json")).picks;
let noFid = 0;
for (const p of picks) {
  if (p.franchise_id == null) { noFid++; continue; }
  eq(p.owner_name, ownerOf(p.season, p.franchise_id), `rookie pick ${p.season} ${p.pick_label} owner`);
}
// KNOWN GAP (reported 2026-12-05, not corrected): 20 rookie picks (2012 x9,
// 2014 x2, 2016, 2017 x8) carry owner and team names but no franchise_id.
eq(noFid, 20, "rookie_draft_history: the known 20 picks without franchise_id");

console.log(`owner_attribution_transitions: ${n} assertions passed (${FIX.length} franchise-seasons, ${Object.keys(owners).length} source names = ${Object.keys(people).length} owners, seasons ${seasons[0]}-${seasons.at(-1)}, last complete ${lastComplete})`);
