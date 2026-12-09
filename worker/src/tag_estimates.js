// GET /api/tag-estimates  (read-only)           [Keith 2026-12-09: ONE route for the player profile and the league-wide Tag Estimates report]
//
//   /api/tag-estimates               every expiring contract on a roster: veterans get an estimate, rookies get offer_tag
//   /api/tag-estimates?pid=13130     that one player's row of the same payload (no second calculation)
//
// What a tag costs (canon C8, C8-A): estimate = max(tier price, floor).
//   floor      = 110% of the player's AAV AT THE WEEK 1 CONTRACT DEADLINE, rounded up to the next $1,000. That baseline is the
//                frozen record in ./tag_baseline_2026.js (data/tag_baselines/2026_week1_deadline.json, #1716) and nothing else: a
//                current salary, a later pickup or a cheap re-signing never enters it. A player absent from the record has no
//                baseline and the tier price governs. The $1,000 "no contract" baseline is NOT in this code (offseason discussion).
//   tier price = the average AAV of an AAV-ranked band of that position's players in the same record (taxi excluded), rounded up
//                to $1,000. The player's tier comes from his points rank at his position (bands: TAG_TIER_BANDS below).
//   PK/PN      = max($1,000, baseline AAV + $1,000), floored the same way. A player with no points rank (did not play) gets the
//                position's lowest tier price. Both exactly as pipelines/etl/scripts/build_tag_tracking.py computes them.
// All money is exact integer arithmetic (tagBumpFloor / tagTierBaseBid, byte-identical to the front-office copies and held to them
// by pipelines/etl/scripts/test_tag_price_exact_parity.py).
//
// Missing is never $0: no baseline for the season, no rank data, no position -> status "unavailable", reason "Estimate unavailable".
//
// Inputs and their cost (measured 2026-12-09, remote D1, rows_read; no writes anywhere):
//   baseline    bundled in the Worker; 0 reads
//   points rank src_weekly (season, is_reg=1) summed per player: 29,424 rows once per (season, week) per edge location, then cached
//               24 h. The newest-week probe is 1 row. Basis: "rank as of week N" (final once week 14, the last regular-season week, is in)
//   contracts   MFL salaries + rosters exports (public, keyless), edge-cached 120 s; 0 D1 reads
//   names       src_players by primary key for the expiring players only (about 2 reads per player)
// The assembled payload is cached 5 minutes; a profile call reads from the same cache as the report.

// ─── Tier bands ────────────────────────────────────────────────────────────────────────────────────────────────────────────
// RB bands are SETTLED for the 2027 tagging cycle: Tier 1 ranks 1-4, Tier 2 ranks 5-12, Tier 3 ranks 13-31 (Keith ruling 2026-12-09, 2027
// cycle; worksheet review: outputs/ups_tag_pricing_2026-12-09/RB_TIER2_REVIEW_2026-12-09.md). Same as build_tag_tracking.TAG_RULES (since #872).
// The 2026 tags were priced at 5-8 / 9-31 and stay exactly as applied (Etienne $19,000, Williams $30,000, ...): this route never re-prices a
// stamped tag (class "tag" is not listed), and `rbTier2LastRank: 8` exists only so a test can replay 2026 as applied.
export const RB_TIER2_LAST_RANK = 12;
export const FINAL_REGULAR_SEASON_WEEK = 14; // UPS regular season is weeks 1-14 (src_weekly.is_reg = 0 from week 15)

export function buildTagBands(opts) {
  const rbLast = Number((opts && opts.rbTier2LastRank) || RB_TIER2_LAST_RANK);
  const t = (tier, rankMin, rankMax, avgMin, avgMax) => Object.freeze({ tier, rankMin, rankMax, avgMin, avgMax });
  return Object.freeze({
    QB: Object.freeze([t(1, 1, 5, 1, 5), t(2, 6, 15, 6, 15), t(3, 16, null, 16, 24)]),
    RB: Object.freeze([t(1, 1, 4, 1, 4), t(2, 5, rbLast, 5, rbLast), t(3, rbLast + 1, null, rbLast + 1, 31)]),
    WR: Object.freeze([t(1, 1, 6, 1, 6), t(2, 7, 14, 7, 14), t(3, 15, null, 15, 40)]),
    TE: Object.freeze([t(1, 1, 3, 1, 3), t(2, 4, 6, 4, 6), t(3, 7, null, 7, 13)]),
    DL: Object.freeze([t(1, 1, 6, 1, 6), t(2, 7, null, 7, 12)]),
    LB: Object.freeze([t(1, 1, 6, 1, 6), t(2, 7, null, 7, 12)]),
    DB: Object.freeze([t(1, 1, 6, 1, 6), t(2, 7, null, 7, 12)]),
    PK: Object.freeze([t(1, 1, null, null, null)]), // PK and PN: priced from the player's own baseline, not a band average
  });
}
export const TAG_TIER_BANDS = buildTagBands({ rbTier2LastRank: RB_TIER2_LAST_RANK });

// ─── Exact money helpers: byte-identical copies of site/rosters/v2/front_office.js (the parity test compares the text) ──────
  function tagBumpFloor(aav) {
    var a = Math.floor(Number(aav));
    if (!(a > 0)) return 0;
    var n = a * 11 + 9999;
    return ((n - (n % 10000)) / 10000) * 1000;
  }
  function tagTierBaseBid(sum, count) {
    var s = Math.floor(Number(sum));
    var c = Math.floor(Number(count));
    if (!(c > 0) || !(s > 0)) return 0;
    var d = c * 1000;
    var n = s + d - 1;
    return ((n - (n % d)) / d) * 1000;
  }
export { tagBumpFloor, tagTierBaseBid };

const UNAVAILABLE = "Estimate unavailable";

// MFL / src_players position -> tag group. PK and PN share one group, as in build_tag_tracking.normalize_pos_group.
export function groupOf(position) {
  const p = String(position == null ? "" : position).trim().toUpperCase();
  if (p === "QB" || p === "RB" || p === "WR" || p === "TE" || p === "LB") return p;
  if (p === "DE" || p === "DT" || p === "DL") return "DL";
  if (p === "CB" || p === "S" || p === "DB") return "DB";
  if (p === "PK" || p === "PN" || p === "K") return "PK";
  return "";
}

// Contract class from MFL's contractStatus: the part before the first "-" ("Vet-WW" -> vet, "Rookie-FAA" -> rookie, "Tag" -> tag).
export function classOf(contractStatus) {
  const head = String(contractStatus == null ? "" : contractStatus).split("-")[0].trim().toLowerCase();
  return head === "rookie" || head === "vet" || head === "tag" ? head : "";
}

const lc = (s) => String(s == null ? "" : s).toLowerCase();

// rows: [{ pid, group, points, name? }] -> Map pid -> { group, rank, points }. Rank 1 = most points in the group; ties by name then id
// (build_tag_tracking sorts (-points, name)). A player with no row has no rank.
export function rankPlayers(rows) {
  const byGroup = new Map();
  for (const r of rows || []) {
    const g = groupOf(r.group);
    if (!g || !r.pid) continue;
    if (!byGroup.has(g)) byGroup.set(g, []);
    byGroup.get(g).push({ pid: String(r.pid), points: Number(r.points) || 0, name: lc(r.name) });
  }
  const out = new Map();
  for (const [g, list] of byGroup) {
    list.sort((a, b) => b.points - a.points || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) || (a.pid < b.pid ? -1 : a.pid > b.pid ? 1 : 0));
    list.forEach((x, i) => out.set(x.pid, { group: g, rank: i + 1, points: x.points }));
  }
  return out;
}

export function baselineUsable(baseline, season) {
  return !!(baseline && baseline.meta && Number(baseline.meta.season) === Number(season) && baseline.meta.status === "APPROVED"
    && Array.isArray(baseline.rows) && baseline.rows.length > 0);
}

// The tier-price pool: every baseline row with a positive AAV in a tag group, taxi squad EXCLUDED.
export function buildTierBids(baselineRows, bands) {
  const pool = {};
  for (const r of baselineRows || []) {
    if (r.st === "TAXI_SQUAD") continue;
    const g = groupOf(r.pos);
    const aav = Math.floor(Number(r.aav));
    if (!g || !bands[g] || !(aav > 0)) continue;
    (pool[g] = pool[g] || []).push({ aav, name: lc(r.name) });
  }
  const out = {};
  for (const [g, rules] of Object.entries(bands)) {
    out[g] = {};
    const ranked = (pool[g] || []).sort((a, b) => b.aav - a.aav || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)).map((x) => x.aav);
    for (const rule of rules) {
      if (g === "PK" || rule.avgMin == null) { out[g][rule.tier] = 0; continue; }
      const start = Math.max(0, rule.avgMin - 1);
      const end = rule.avgMax == null ? ranked.length : Math.max(start, rule.avgMax);
      const vals = ranked.slice(start, end);
      out[g][rule.tier] = tagTierBaseBid(vals.reduce((s, v) => s + v, 0), vals.length);
    }
  }
  return out;
}

export function tierFor(group, rank, bands) {
  if (!(rank > 0)) return null;
  for (const rule of bands[group] || []) if (rank >= rule.rankMin && (rule.rankMax == null || rank <= rule.rankMax)) return rule;
  return null;
}

// One veteran's price. baselineAav = his AAV at the deadline, or 0 when he is not in the record.
export function priceVeteran({ group, rank, baselineAav, tierBids, bands }) {
  const aav = Math.floor(Number(baselineAav)) > 0 ? Math.floor(Number(baselineAav)) : 0;
  const floor = aav > 0 ? tagBumpFloor(aav) : 0;
  const rule = tierFor(group, rank, bands);
  let tier = 0, tierPrice = 0;
  if (rule) {
    tier = rule.tier;
    tierPrice = group === "PK" ? Math.max(1000, aav + 1000) : (tierBids[group] || {})[rule.tier] || 0;
  } else {
    // unranked: the position's lowest positive tier price, at least $1,000 (canon C8, Levis 2026-08-14)
    let lowest = 0;
    for (const r of bands[group] || []) { const b = (tierBids[group] || {})[r.tier] || 0; if (b > 0 && (lowest === 0 || b < lowest)) lowest = b; }
    tierPrice = Math.max(1000, lowest);
  }
  if (!(tierPrice > 0)) return null;
  return { tier, tierPrice, floor, estimate: Math.max(tierPrice, floor), governedBy: floor > tierPrice ? "floor" : "tier" };
}

function unavailableRow(pid, base) {
  return { pid, ...base, status: "unavailable", reason: UNAVAILABLE, estimate: null };
}

// The whole payload. Pure: every input is a parameter.
//   contracts: [{ pid, franchise_id, roster_status, contract_status, contract_year }]   current MFL contracts
//   people:    { [pid]: { name, position } }                                            (src_players)
//   ranks:     Map from rankPlayers(), or null when rank data could not be read
export function computeTagEstimates({ season, baseline, bands = TAG_TIER_BANDS, contracts, people, ranks, rankWeek, finalWeek = FINAL_REGULAR_SEASON_WEEK }) {
  const asOf = {
    season: Number(season),
    baseline: baselineUsable(baseline, season) ? { season: baseline.meta.season, version: baseline.meta.version, deadline_utc: baseline.meta.deadline_utc } : null,
    basis: ranks && rankWeek > 0 ? (rankWeek >= finalWeek ? "final rank" : "rank as of week " + rankWeek) : null,
    rank_week: ranks && rankWeek > 0 ? rankWeek : null,
    tag_cycle: Number(season) + 1, // the season's Week 1 record and points rank price the NEXT cycle's tags
  };
  const candidates = (contracts || []).filter((c) => Number(c.contract_year) === 1 && (c.roster_status === "ROSTER" || c.roster_status === "INJURED_RESERVE"));
  const rowsOut = [];
  const usable = baselineUsable(baseline, season);
  const byBase = new Map(usable ? baseline.rows.map((r) => [String(r.pid), r]) : []);
  const tierBids = usable ? buildTierBids(baseline.rows, bands) : null;
  for (const c of candidates) {
    const pid = String(c.pid);
    const cls = classOf(c.contract_status);
    if (!cls || cls === "tag") continue; // not a tag candidate (already tagged, or not a contract)
    const who = people && people[pid] || {};
    const base = byBase.get(pid) || null;
    const group = groupOf(who.position || (base && base.pos));
    const row0 = { name: who.name || (base && base.name) || null, position: who.position || (base && base.pos) || null, class: cls, franchise_id: c.franchise_id };
    if (cls === "rookie") { rowsOut.push({ pid, ...row0, status: "ok", estimate: null, offer_tag: true }); continue; }
    if (!usable || !ranks || !group || !asOf.basis) { rowsOut.push(unavailableRow(pid, row0)); continue; }
    const rk = ranks.get(pid);
    const priced = priceVeteran({ group, rank: rk ? rk.rank : 0, baselineAav: base ? base.aav : 0, tierBids, bands });
    if (!priced) { rowsOut.push(unavailableRow(pid, row0)); continue; }
    rowsOut.push({
      pid, ...row0, status: "ok", offer_tag: false,
      estimate: priced.estimate, baseline: base ? base.aav : null, tier: priced.tier, tier_price: priced.tierPrice, floor: priced.floor,
      governed_by: priced.governedBy, rank: rk ? rk.rank : null, flag: base && base.flag ? base.flag : null,
    });
  }
  rowsOut.sort((a, b) => (a.franchise_id < b.franchise_id ? -1 : a.franchise_id > b.franchise_id ? 1 : 0) || lc(a.name).localeCompare(lc(b.name)) || (a.pid < b.pid ? -1 : 1));
  const status = usable && ranks && asOf.basis ? "ok" : "unavailable";
  return { ok: true, status, ...(status === "ok" ? {} : { reason: UNAVAILABLE }), as_of: asOf, players: rowsOut };
}

// One player's slice of the payload (the profile). A player with no row is not an expiring, tag-eligible contract on a roster.
export function pickPlayer(payload, pid) {
  const row = payload.players.find((p) => p.pid === String(pid)) || null;
  return { ok: true, status: row ? row.status : payload.status, ...(payload.reason ? { reason: payload.reason } : {}), as_of: payload.as_of,
    player: row, ...(row ? {} : { not_listed: "Not an expiring contract on a roster, or not tag-eligible" }) };
}

// ─── The route ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const listify = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const digits = (s) => String(s == null ? "" : s).replace(/\D/g, "");
const PAYLOAD_TTL_S = 300, RANK_TTL_S = 86400;

// edge-cache a JSON value for ttl seconds; a value for which keep(val) is false (an "unavailable" answer) is never stored
async function cached(cache, key, ttl, make, waitUntil, keep) {
  const req = cache ? new Request("https://tag-estimates.internal/v1/" + key) : null;
  if (cache) { try { const hit = await cache.match(req); if (hit) return await hit.json(); } catch (_) { /* a cache miss is fine */ } }
  const val = await make();
  if (cache && val != null && (!keep || keep(val))) {
    const put = cache.put(req, new Response(JSON.stringify(val), { headers: { "Content-Type": "application/json", "Cache-Control": "max-age=" + ttl } })).catch(() => {});
    if (waitUntil) waitUntil(put);
  }
  return val;
}

async function readRanks(db, season, cache, waitUntil) {
  const probe = await db.prepare("SELECT MAX(week) AS w FROM src_weekly WHERE season = ? AND is_reg = 1").bind(season).first();
  const week = Number(probe && probe.w) || 0;
  if (!(week > 0)) return null;
  return cached(cache, "ranks/" + season + "/" + week, RANK_TTL_S, async () => {
    const res = await db.prepare(
      "SELECT player_id AS pid, MIN(pos_group) AS g, ROUND(SUM(COALESCE(score, 0)), 1) AS pts FROM src_weekly WHERE season = ? AND is_reg = 1 AND week <= ? GROUP BY player_id"
    ).bind(season, week).all();
    return { week, rows: (res.results || []).map((r) => ({ pid: String(r.pid), group: r.g, points: Number(r.pts) || 0 })) };
  }, waitUntil);
}

async function readPeople(db, season, pids) {
  const out = {};
  for (let i = 0; i < pids.length; i += 90) { // D1 caps bound parameters per statement
    const chunk = pids.slice(i, i + 90);
    const res = await db.prepare("SELECT player_id AS pid, name, position FROM src_players WHERE season = ? AND player_id IN (" + chunk.map(() => "?").join(",") + ")").bind(season, ...chunk).all();
    for (const r of res.results || []) out[String(r.pid)] = { name: r.name, position: r.position };
  }
  return out;
}

async function readContracts(fetchImpl, season, leagueId) {
  const get = async (type) => {
    const res = await fetchImpl(`https://www48.myfantasyleague.com/${season}/export?TYPE=${type}&L=${leagueId}&JSON=1`, { headers: { "User-Agent": "upsmflproduction-worker" }, cf: { cacheTtl: 120 } });
    if (!res.ok) throw new Error("MFL " + type + " HTTP " + res.status);
    return res.json();
  };
  const [sal, ros] = await Promise.all([get("salaries"), get("rosters")]);
  const status = new Map();
  const fr = new Map();
  for (const f of listify(ros && ros.rosters && ros.rosters.franchise)) for (const p of listify(f.player)) { status.set(String(p.id), String(p.status || "")); fr.set(String(p.id), String(f.id)); }
  const out = [];
  for (const p of listify(sal && sal.salaries && sal.salaries.leagueUnit && sal.salaries.leagueUnit.player)) {
    const pid = String(p.id);
    if (!status.has(pid)) continue;
    out.push({ pid, franchise_id: fr.get(pid), roster_status: status.get(pid), contract_status: p.contractStatus || "", contract_year: Number(p.contractYear) || 0 });
  }
  return out;
}

// handleTagEstimates({ url, env, fetchImpl, cache, waitUntil, baseline, bands, season, leagueId }) -> { status, body }
export async function handleTagEstimates({ url, env, fetchImpl, cache = null, waitUntil = null, baseline, bands = TAG_TIER_BANDS, season, leagueId = "74598" }) {
  const pidParam = digits(url.searchParams.get("pid"));
  if (url.searchParams.get("pid") != null && !pidParam) return { status: 400, body: { ok: false, error: "pid must be a player id" } };
  const yr = Number(digits(season));
  const unavailable = (reason) => ({ status: 200, body: { ok: true, status: "unavailable", reason: UNAVAILABLE, detail: reason, as_of: { season: yr, baseline: null, basis: null, rank_week: null, tag_cycle: yr + 1 }, ...(pidParam ? { player: null } : { players: [] }) } });
  // No baseline for this season: say so before touching D1 or MFL (the 2027 baseline does not exist until its Week 1 deadline).
  if (!baselineUsable(baseline, yr)) return unavailable("no approved Week 1 baseline for " + yr);
  let payload;
  try {
    payload = await cached(cache, "payload/" + yr, PAYLOAD_TTL_S, async () => {
      const db = env && env.UPS_MFL_DB;
      const contracts = await readContracts(fetchImpl, yr, leagueId);
      let ranks = null, rankWeek = 0, people = {};
      if (db) {
        const r = await readRanks(db, yr, cache, waitUntil);
        if (r) { ranks = rankPlayers(r.rows); rankWeek = r.week; }
        const cand = contracts.filter((c) => c.contract_year === 1 && (c.roster_status === "ROSTER" || c.roster_status === "INJURED_RESERVE")).map((c) => c.pid);
        if (cand.length) people = await readPeople(db, yr, cand);
      }
      return computeTagEstimates({ season: yr, baseline, bands, contracts, people, ranks, rankWeek });
    }, waitUntil, (v) => v.status === "ok");
  } catch (e) {
    return unavailable("read failed: " + String(e && e.message || e));
  }
  return { status: 200, body: pidParam ? pickPlayer(payload, pidParam) : payload };
}
