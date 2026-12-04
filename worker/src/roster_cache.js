// The stored copy of /roster-workbench (2.0 site review step 6, C-02).
//
// A cold /roster-workbench makes 11-14 MFL calls and took 6.3 s; a stored copy answers in well under a second. The old copy
// lasted 60 s, so with twelve owners spread over the day most opens found it gone and waited the full 6 s.
//
// Now the copy is kept for up to RW_STALE_MS:
//   fresh  (built under RW_FRESH_MS ago)  answered as is
//   stale  (built under RW_STALE_MS ago)  answered at once, and a new copy is built in the background (the next open gets it)
//   miss   (older, absent, or built before the last write)  built while the caller waits, as before
// The answer's own generated_at is unchanged, so the phone app's "Data as of … · N min ago" line shows the copy's true age.
//
// A write through this worker clears the copies for its league before its answer goes back (purgeAfterWrite), so the
// writer's next read is rebuilt. It also leaves a purge marker in the same edge cache, which every isolate in that data
// center reads: a copy whose build started at or before the marker is neither served nor stored (Codex MAT-1, 12-04). Moves made directly on MFL, or by a scheduled job, show up within RW_STALE_MS at most,
// and usually on the next open after that.
import { writeRuleFor } from "./write_door.js";
import { homeLeagueId } from "./admin_authority.js";

export const RW_FRESH_MS = 60 * 1000;
export const RW_STALE_MS = 10 * 60 * 1000;
export const RW_BUILT_AT = "x-ups-built-at";
export const RW_PURGED_AT = "x-ups-purged-at";
// A background rebuild holds its slot until it finishes, or for this long if it never reports back (waitUntil work is cut
// off about 30 s after the answer, so a rebuild can't legitimately run longer).
export const RW_REFRESH_LEASE_MS = 90 * 1000;

// This isolate's memory: the last purge of each copy, and a background rebuild in progress (one at a time per copy).
const purgedAt = new Map();
const refreshing = new Map();

export function rosterCacheUrl(leagueId, season) {
  return `https://upsmfl-roster-workbench.local/cache?L=${encodeURIComponent(leagueId)}&YEAR=${encodeURIComponent(season)}`;
}
export function rosterPurgeUrl(leagueId, season) {
  return `https://upsmfl-roster-workbench.local/purged?L=${encodeURIComponent(leagueId)}&YEAR=${encodeURIComponent(season)}`;
}

// builtAt: when the stored copy's build STARTED (ms). A copy whose build started at or before the last purge this isolate
// saw is a miss: it may have read MFL before the write landed.
export function rosterCacheState(builtAt, now, lastPurge) {
  if (!Number.isFinite(builtAt) || builtAt <= 0) return "miss";
  if (lastPurge && builtAt <= lastPurge) return "miss";
  const age = now - builtAt;
  if (age > RW_STALE_MS) return "miss";
  return age <= RW_FRESH_MS ? "fresh" : "stale";
}

// The latest purge of this copy: this isolate's memory, or the marker any isolate in this data center left.
export async function lastPurge(cache, leagueId, season) {
  let at = purgedAt.get(rosterCacheUrl(leagueId, season)) || 0;
  if (cache) {
    try {
      const m = await cache.match(new Request(rosterPurgeUrl(leagueId, season), { method: "GET" }));
      const v = m ? Number(m.headers.get(RW_PURGED_AT)) : 0;
      if (Number.isFinite(v) && v > at) at = v;
    } catch (_) {}
  }
  return at;
}

// One background rebuild per copy per isolate, held until it finishes (or the lease runs out).
export function claimRefresh(key, now) {
  if (refreshing.has(key) && now - refreshing.get(key) < RW_REFRESH_LEASE_MS) return false;
  refreshing.set(key, now);
  return true;
}
export function releaseRefresh(key) { refreshing.delete(key); }

// A POST that can change a roster or a contract. Read-only POSTs and beacons are left out, so they don't throw the copy away.
const READ_ONLY_POSTS = new Set(["/api/trades/compliance-preview"]);
const WRITE_AUTHORITIES = new Set(["handler", "owner", "commish", "signature"]);
export function isRosterWrite(method, path) {
  if (String(method || "").toUpperCase() !== "POST") return false;
  if (path === "/admin" || String(path || "").startsWith("/admin/")) return true;
  if (READ_ONLY_POSTS.has(path)) return false;
  const rule = writeRuleFor(path);
  return !!(rule && WRITE_AUTHORITIES.has(rule.authority));
}

// The copies a write may have changed: every league it names (query or body: `named`, write_door.js namedTargets, read
// before the handler used the body) and this deployment's league, for the seasons it names and the calendar years around
// now (the offseason roll-over makes next year's league live in the old calendar year). Returns [league, season] pairs.
export function purgeTargets(url, env, now, named) {
  const digits = (v) => String(v == null ? "" : v).replace(/\D/g, "");
  const leagues = new Set([url.searchParams.get("L"), homeLeagueId(env), ...((named && named.leagues) || [])].map(digits).filter(Boolean));
  const y = new Date(now).getUTCFullYear();
  const seasons = new Set([url.searchParams.get("YEAR"), url.searchParams.get("season"), url.searchParams.get("year"), env && env.YEAR, y - 1, y, y + 1,
    ...((named && named.seasons) || [])].map((v) => digits(v).slice(0, 4)).filter((v) => v.length === 4));
  const out = [];
  for (const l of leagues) for (const s of seasons) out.push([l, s]);
  return out;
}

export async function purgeAfterWrite(request, env, now, cache, named) {
  const url = new URL(request.url);
  if (!isRosterWrite(request.method, url.pathname)) return 0;
  const pairs = purgeTargets(url, env, now, named);
  for (const [l, s] of pairs) purgedAt.set(rosterCacheUrl(l, s), now);
  if (!cache) return pairs.length;
  await Promise.all(pairs.map(([l, s]) => Promise.all([
    cache.delete(new Request(rosterCacheUrl(l, s), { method: "GET" })).catch(() => false),
    cache.put(new Request(rosterPurgeUrl(l, s), { method: "GET" }),
      new Response("", { status: 200, headers: { "Cache-Control": "public, max-age=660", [RW_PURGED_AT]: String(now) } })).catch(() => false),
  ])));
  return pairs.length;
}

// Tests only.
export function _resetRosterCacheMemory() { purgedAt.clear(); refreshing.clear(); }
