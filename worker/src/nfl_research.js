// Player news and NFL depth charts for the 2.0 app (Keith 2026-11-29: "Next is player news ... and also NFL Depth Chart"; placement ruled
// "Player card + Market"). Both from ESPN's public site API, reduced to what the app shows. News is ESPN's OWN reporting only (headline, time,
// players and teams tagged, a link to espn.com); third-party text (RotoWire and the like) is never passed on, and nothing is summarized.
// Players carry MFL's id through MFL's own espn_id (exact ids, never names). No D1.
import { readEspnMap } from "./espn_mfl_map.js";
const SITE = "https://site.api.espn.com/apis/site/v2/sports/football/nfl";
const H = { headers: { "User-Agent": "upsmflproduction-worker", Accept: "application/json" } };
const s = (v) => (v == null ? "" : String(v)).trim();
const arr = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);
const TO_ESPN = { WAS: "WSH" }, FROM_ESPN = { WSH: "WAS" };   // the app's common codes (MFL's WAS) vs ESPN's
const common = (c) => FROM_ESPN[s(c).toUpperCase()] || s(c).toUpperCase();

// The news routes' edge cache, namespaced by this worker's host: workers.dev's caches.default is shared by every worker in the account and its
// keys ignore the host, so the test worker (same modules, same keys) must never answer for production (Codex review 2026-12-03).
export function newsCache(host, base = typeof caches !== "undefined" && caches ? caches.default : null) {
  if (!base) return null;
  const ns = (k) => String(k).replace(/^https:\/\/ups-cache\.internal\//, "https://ups-cache.internal/" + encodeURIComponent(String(host || "unknown").toLowerCase()) + "/");
  return { match: (k) => base.match(ns(k)), put: (k, r) => base.put(ns(k), r) };
}
async function cached(cache, key, ttl, make) {
  if (cache) { const hit = await cache.match(key).catch(() => null); if (hit) return hit.json(); }
  const out = await make();
  if (cache && out && out.ok) await cache.put(key, new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json", "Cache-Control": "max-age=" + ttl } })).catch(() => {});
  return out;
}
async function getJson(fetchImpl, url) {
  let r; try { r = await fetchImpl(url, H); } catch (e) { return { err: "ESPN could not be reached" }; }
  if (!r || !r.ok) return { err: "ESPN answered " + (r ? r.status : "nothing") };
  const j = await r.json().catch(() => null);
  return j ? { j } : { err: "ESPN's answer could not be read" };
}
// the common code -> ESPN team id, from ESPN's team list (kept a day)
export function teamIdsFrom(j) {
  const out = {};
  arr(j && j.sports && j.sports[0] && j.sports[0].leagues && j.sports[0].leagues[0] && j.sports[0].leagues[0].teams).forEach((x) => { const t = x && x.team; if (t && t.id && t.abbreviation) out[common(t.abbreviation)] = s(t.id); });
  return out;
}
export async function readTeamIds({ fetchImpl = fetch, cache = null } = {}) {
  const r = await cached(cache, "https://ups-cache.internal/espn-team-ids", 86400, async () => { const g = await getJson(fetchImpl, SITE + "/teams"); if (g.err) return { ok: false }; const ids = teamIdsFrom(g.j); return Object.keys(ids).length >= 30 ? { ok: true, ids } : { ok: false }; });
  return r && r.ok ? r.ids : {};
}

// ── depth charts ──
export function depthParams(q) {
  const team = s(q.get("team")).toUpperCase(), season = s(q.get("season"));
  if (!/^[A-Z]{2,3}$/.test(team)) return { ok: false, error: "team must be a team code like DEN, or ALL" };
  if (!/^20\d\d$/.test(season)) return { ok: false, error: "season must be a year like 2026" };
  return { ok: true, team, season };
}
const DEFPOS = { DE: 1, DT: 1, NT: 1, DL: 1, LB: 1, OLB: 1, ILB: 1, MLB: 1, CB: 1, S: 1, SS: 1, FS: 1, DB: 1, NB: 1 };
const SKIP = { LT: 1, LG: 1, C: 1, RG: 1, RT: 1, T: 1, G: 1, OT: 1, OG: 1, OL: 1, LS: 1, H: 1 };
const SIDE = { OFF: ["offense", "Offense", 0], DEF: ["defense", "Defense", 1], ST: ["special", "Special teams", 2] };
export function normalizeDepth(j, map = {}) {
  const groups = [];
  arr(j && j.depthchart).forEach((g) => {
    const rows = [];
    let side = null;
    Object.keys((g && g.positions) || {}).forEach((key) => {
      const p = g.positions[key], pos = p && p.position, par = s(pos && pos.parent && pos.parent.abbreviation).toUpperCase();
      // ESPN marks offense and special teams by the position's parent; a defensive position's parent is itself (DE, LB, CB ...), so it is read by position
      if (!side) side = SIDE[par] || (DEFPOS[s(pos && pos.abbreviation).toUpperCase()] ? SIDE.DEF : null);
      const players = arr(p && p.athletes).map((a) => {
        const espn = s(a && a.id), inj = arr(a && a.injuries)[0];
        return { name: s(a && a.displayName), espn, mfl: map[espn] || "", injury: inj ? s(inj.status || (inj.type && inj.type.abbreviation) || "") : "" };
      }).filter((x) => x.name);
      if (SKIP[s(pos && pos.abbreviation).toUpperCase()]) return;   // offensive line, long snapper, holder: no fantasy role in UPS
      if (players.length) rows.push({ slot: key.toUpperCase(), pos: s(pos && pos.abbreviation).toUpperCase(), players });
    });
    if (rows.length) groups.push({ side: side ? side[0] : "other", label: side ? side[1] : s(g.name), formation: s(g.name), order: side ? side[2] : 9, rows });
  });
  groups.sort((a, b) => a.order - b.order);
  groups.forEach((g) => delete g.order);
  return { team: common(j && j.team && j.team.abbreviation), groups };
}
export async function readDepth(p, { fetchImpl = fetch, cache = null, now = Date.now, map = null, ids = null } = {}) {
  return cached(cache, `https://ups-cache.internal/nfl-depth/${p.season}/${p.team}`, 3600, async () => {
    const T = ids || (await readTeamIds({ fetchImpl, cache })), id = T[p.team];
    if (!id) return { ok: false, source: "espn", error: "ESPN's team list has no " + p.team };
    const g = await getJson(fetchImpl, `${SITE}/teams/${id}/depthcharts`);
    if (g.err) return { ok: false, source: "espn", error: g.err };
    const d = normalizeDepth(g.j, map || (await readEspnMap(p.season, { fetchImpl, cache })));
    if (!d.groups.length) return { ok: false, source: "espn", error: "ESPN has no depth chart for " + p.team };
    return { ok: true, source: "espn", fetched_at: new Date(now()).toISOString(), team: p.team, groups: d.groups };
  });
}

// every team at once, for the by-position view (Keith's screenshot: QB, RB, WR ... one row per NFL team). One ESPN read per team (32), each
// kept an hour on its own, the whole kept an hour; a team ESPN can't answer for is listed as missing, never dropped silently.
export async function readDepthAll(p, { fetchImpl = fetch, cache = null, now = Date.now, map = null, ids = null } = {}) {
  return cached(cache, `https://ups-cache.internal/nfl-depth/${p.season}/ALL`, 3600, async () => {
    const T = ids || (await readTeamIds({ fetchImpl, cache })), codes = Object.keys(T).sort();
    if (codes.length < 30) return { ok: false, source: "espn", error: "ESPN's team list could not be read" };
    const M = map || (await readEspnMap(p.season, { fetchImpl, cache }));
    const got = await Promise.all(codes.map((c) => readDepth({ team: c, season: p.season }, { fetchImpl, cache, now, map: M, ids: T })));
    const teams = {}, missing = [];
    got.forEach((d, i) => { if (d && d.ok) teams[codes[i]] = d.groups; else missing.push(codes[i]); });
    if (!Object.keys(teams).length) return { ok: false, source: "espn", error: "ESPN answered for no team" };
    return { ok: true, source: "espn", fetched_at: new Date(now()).toISOString(), team: "ALL", teams, missing };
  });
}

// ── news ──
export function newsParams(q) {
  const team = s(q.get("team")).toUpperCase(), season = s(q.get("season"));
  if (team && !/^[A-Z]{2,3}$/.test(team)) return { ok: false, error: "team must be a team code like DEN" };
  if (!/^20\d\d$/.test(season)) return { ok: false, error: "season must be a year like 2026" };
  return { ok: true, team, season };
}
const KEEP = { HeadlineNews: "News", Story: "Story", Recap: "Recap", Preview: "Preview" };   // ESPN's own written reporting; video and others left out
export function normalizeNews(j, map = {}) {
  const items = [];
  arr(j && j.articles).forEach((a) => {
    const kind = KEEP[s(a && a.type)]; if (!kind || a.premium === true) return;
    const href = s(a.links && a.links.web && a.links.web.href);
    const link = /^https:\/\/(www\.)?espn\.com\//.test(href) ? href : "";
    const athletes = [], teams = [];
    arr(a.categories).forEach((c) => {
      if (c && c.type === "athlete" && c.athleteId != null) { const e = s(c.athleteId); athletes.push({ espn: e, mfl: map[e] || "", name: s(c.description) }); }
      else if (c && c.type === "team" && c.team && c.team.abbreviation) teams.push(common(c.team.abbreviation));
    });
    const headline = s(a.headline); if (!headline) return;
    items.push({ id: s(a.id), kind, headline, published: s(a.published), link, athletes, teams });
  });
  items.sort((x, y) => (x.published < y.published ? 1 : x.published > y.published ? -1 : 0));
  return items;
}
export async function readNews(p, { fetchImpl = fetch, cache = null, now = Date.now, map = null, ids = null } = {}) {
  return cached(cache, `https://ups-cache.internal/nfl-news/${p.season}/${p.team || "all"}`, 600, async () => {
    let url = `${SITE}/news?limit=50`;
    if (p.team) { const T = ids || (await readTeamIds({ fetchImpl, cache })), id = T[p.team]; if (!id) return { ok: false, source: "espn", error: "ESPN's team list has no " + p.team }; url += "&team=" + id; }
    const g = await getJson(fetchImpl, url);
    if (g.err) return { ok: false, source: "espn", error: g.err };
    const items = normalizeNews(g.j, map || (await readEspnMap(p.season, { fetchImpl, cache })));
    return { ok: true, source: "espn", fetched_at: new Date(now()).toISOString(), team: p.team || null, items };
  });
}
