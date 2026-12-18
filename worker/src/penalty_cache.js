// The kept copy of GET /api/cap-penalty/preview (the batch: every rostered player, no what-if).
//
// Keith 2026-12-08: "The cut change stays the same for the week, is there a way to load it once and keep and only worry about
// loading the changes ie. new players picked up etc?" A cold batch reads MFL's rosters, live scoring, the schedule and the
// transactions, plus the taxi call-up table, and took 2.3-6.4 s (measured 12-08). The price of a player whose roster entry and the
// league's week did not change is the same number, so it is kept and only the changed players are priced again.
//
// Every request still reads MFL's rosters (always fresh: mflExportJson cache-busts) and the week authority, so a change made
// anywhere, on MFL directly or through this worker, is seen at once:
//   hit      nothing changed: the kept prices are answered; no transactions read, no taxi call-up query
//   partial  some players changed (added, traded, re-signed, moved to or from taxi or IR): only they are priced again, with
//            the transactions read and the call-up query limited to them
//   miss     no copy, the week or the charge season changed, the copy is over PEN_MAX_AGE_MS old, a roster write went through
//            this worker since it was built, the pricing code changed, or the copy was built from a degraded read
// A copy is kept only when nothing it used was degraded (an unreadable transactions list, a failed call-up query or draft read).
// It lives in the edge cache, not D1: keeping it costs no database write.
//
// The age limit bounds the cases a roster comparison can't see: a player dropped and picked up again by the same team at the
// same contract (a new acquisition week), and the week under way turning a taxi player's 3rd call-up into his 4th at kickoff.
// The preview is a display: the charge itself is priced again by the hourly drop job from its own reads.
// A worker roster write's purge marker (roster_cache.js) lasts 11 minutes, so after that a write is seen the same way a move made
// on MFL is: by the changed roster entries. The answer says which happened: cache { state, why (on a miss), priced }.

export const PEN_MAX_AGE_MS = 60 * 60 * 1000;
export const PEN_BUILT_AT = "x-ups-built-at";

export function penaltyCacheUrl(leagueId, season) {
  return `https://upsmfl-cap-penalty.local/cache?L=${encodeURIComponent(leagueId)}&YEAR=${encodeURIComponent(season)}`;
}

// Only the plain batch is kept: a single player or any what-if (a drop date, an acquisition week, contract overrides) is priced
// fresh every time.
export function cacheableRequest(searchParams) {
  for (const k of ["player_id", "drop_date", "acquisition_week", "salary", "contractStatus", "contractInfo", "contractYear"]) {
    if (searchParams.get(k) != null) return false;
  }
  return true;
}

// A small, stable hash (FNV-1a, 32-bit) for fingerprints and the pricing code's signature.
export function hashText(s) {
  let h = 0x811c9dc5;
  const str = String(s);
  for (let i = 0; i < str.length; i += 1) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}

// What a player's price reads from his roster entry, and which team holds him.
export function playerFingerprint(fid, pl) {
  const v = (x) => (x == null ? "" : String(x));
  return [v(fid), v(pl && pl.id), v(pl && pl.status), v(pl && pl.salary), v(pl && pl.contractStatus), v(pl && pl.contractInfo), v(pl && pl.contractYear)].join("|");
}

// What every price in the copy shares. Any difference throws the whole copy away.
export function contextSignature(c) {
  return JSON.stringify([c.code || "", String(c.season || ""), String(c.league || ""), c.earnedThroughWeek == null ? null : Number(c.earnedThroughWeek),
    String(c.weekSource || ""), c.currentLineupWeek == null ? null : Number(c.currentLineupWeek), Number(c.nflWeek) || 0,
    c.chargeSeason ? [!!c.chargeSeason.ok, c.chargeSeason.applies_to_season == null ? null : c.chargeSeason.applies_to_season, String(c.chargeSeason.bucket || "")] : null]);
}

// entry: the kept copy ({ v, ctx, builtAt, players: { pid: { fp, r } } }) or null; fps: { pid: fingerprint } for the current
// rosters. Returns which players can reuse their kept price and which must be priced again.
export function planReuse(entry, now, ctx, lastPurgeAt, fps) {
  const pids = Object.keys(fps);
  const miss = (why) => ({ state: "miss", why, reuse: {}, recompute: pids });
  if (!entry || entry.v !== 1 || !entry.players || typeof entry.players !== "object") return miss("none");
  if (entry.ctx !== ctx) return miss("context");
  const built = Number(entry.builtAt);
  if (!Number.isFinite(built) || built <= 0 || now - built > PEN_MAX_AGE_MS || now < built) return miss("age");
  if (lastPurgeAt && built <= lastPurgeAt) return miss("write");
  const reuse = {}, recompute = [];
  for (const pid of pids) {
    const k = entry.players[pid];
    if (k && k.fp === fps[pid] && k.r && typeof k.r === "object") reuse[pid] = k.r; else recompute.push(pid);
  }
  return { state: recompute.length ? "partial" : "hit", why: "", reuse, recompute };
}

// A read the prices depend on that came back degraded: such a copy is answered but never kept.
export function degradedTaxi(taxiCut) {
  return Object.keys(taxiCut || {}).some((pid) => { const t = taxiCut[pid]; return !t || t.permanent === null || t.draftKnown === false; });
}

export async function readPenaltyCache(cache, leagueId, season) {
  if (!cache) return null;
  try {
    const hit = await cache.match(new Request(penaltyCacheUrl(leagueId, season), { method: "GET" }));
    if (!hit) return null;
    const j = await hit.json();
    return j && typeof j === "object" ? j : null;
  } catch (_) { return null; }
}

export function penaltyCacheResponse(entry) {
  return new Response(JSON.stringify(entry), { status: 200, headers: {
    "Content-Type": "application/json", "Cache-Control": `public, max-age=${Math.ceil(PEN_MAX_AGE_MS / 1000)}`, [PEN_BUILT_AT]: String(entry.builtAt) } });
}

export async function writePenaltyCache(cache, leagueId, season, entry) {
  if (!cache) return false;
  try { await cache.put(new Request(penaltyCacheUrl(leagueId, season), { method: "GET" }), penaltyCacheResponse(entry)); return true; }
  catch (_) { return false; }
}
