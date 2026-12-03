// ESPN athlete id -> MFL player id (2.0 app's player news and depth charts). Moved verbatim out of the test worker's nfl_scoreboard.js
// (#1522), whose scoreboard routes are not on the production worker; that module imports it from here when it is ported.
const s = (v) => (v == null ? "" : String(v)).trim();

// ESPN athlete id -> MFL player id, from MFL's own player list (DETAILS=1 carries espn_id), so the app can put UPS fantasy points on ESPN's
// lines (Keith 2026-11-28: "assign the fantasy points to the players and the stats"). Exact ids only; no name matching. Kept six hours.
export function espnMapFrom(j) {
  const out = {}, rows = j && j.players && j.players.player;
  (Array.isArray(rows) ? rows : rows ? [rows] : []).forEach((p) => { const e = s(p && p.espn_id), id = s(p && p.id); if (/^\d+$/.test(e) && /^\d+$/.test(id)) out[e] = id; });
  return out;
}
export async function readEspnMap(season, { fetchImpl = fetch, cache = null } = {}) {
  const key = `https://ups-cache.internal/espn-mfl-map/${season}`;
  if (cache) { const hit = await cache.match(key).catch(() => null); if (hit) return hit.json(); }
  try {
    const r = await fetchImpl(`https://api.myfantasyleague.com/${season}/export?TYPE=players&DETAILS=1&JSON=1`, { headers: { "User-Agent": "upsmflproduction-worker" } });
    if (!r.ok) return {};
    const map = espnMapFrom(await r.json());
    if (cache && Object.keys(map).length) await cache.put(key, new Response(JSON.stringify(map), { headers: { "Content-Type": "application/json", "Cache-Control": "max-age=21600" } })).catch(() => {});
    return map;
  } catch (e) { return {}; }
}
