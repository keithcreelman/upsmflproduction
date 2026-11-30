// NFL scores for the 2.0 app (Keith 2026-11-28: "Can we use sources other than MFL" → "Yes": ESPN's public scoreboard through a Worker read, MFL
// as the app's fallback). ESPN's site API is public, keyless and undocumented, so this module keeps only what the app shows and drops the rest
// (every sportsbook link and deep-link parameter included): for each game its kickoff, state, clock, TV network, both teams (code, name, score,
// record, logo, possession), the down and distance and red zone while live, and the odds ESPN lists (provider, spread, total, moneylines).
// Pure except for the one fetch; the route caches the answer for 30 seconds (the test runtime namespaces cache keys per deployment).

const ESPN = "https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard";
const s = (v) => (v == null ? "" : String(v)).trim();
const num = (v) => { const n = Number(v); return v === "" || v == null || !isFinite(n) ? null : n; };
const CODE = { WSH: "WAS" };   // ESPN's codes that differ from the common ones the app uses (MFL's WAS)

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

export function scoreboardParams(q) {
  const season = s(q.get("season")), week = s(q.get("week")), type = s(q.get("type") || "2");
  if (!/^20\d\d$/.test(season)) return { ok: false, error: "season must be a year like 2026" };
  if (!/^\d{1,2}$/.test(week) || Number(week) < 1 || Number(week) > 18) return { ok: false, error: "week must be 1 to 18" };
  if (!/^[23]$/.test(type)) return { ok: false, error: "type must be 2 (regular season) or 3 (playoffs)" };
  return { ok: true, season, week: String(Number(week)), type };
}
export function espnUrl(p) { return `${ESPN}?seasontype=${p.type}&week=${p.week}&dates=${p.season}`; }

export function normalizeScoreboard(j, map = {}) {
  const games = (Array.isArray(j && j.events) ? j.events : []).map((e) => {
    const c = (e && Array.isArray(e.competitions) ? e.competitions[0] : null) || {};
    const st = (c.status && c.status.type) || {}, sit = c.situation || {};
    const teams = (Array.isArray(c.competitors) ? c.competitors : []).map((t) => {
      const tm = t.team || {}, code = s(tm.abbreviation).toUpperCase();
      return { code: CODE[code] || code, name: s(tm.shortDisplayName || tm.name), home: s(t.homeAway) === "home", score: st.state === "pre" ? null : num(t.score),
        record: s(Array.isArray(t.records) && t.records[0] ? t.records[0].summary : ""), logo: /^https:\/\/a\.espncdn\.com\//.test(s(tm.logo)) ? s(tm.logo) : "",
        possession: st.state === "in" && s(sit.possession) !== "" && s(sit.possession) === s(tm.id) };   // only while the game is being played
    }).sort((a, b) => (a.home === b.home ? 0 : a.home ? 1 : -1));   // away first, home second
    const o = Array.isArray(c.odds) && c.odds[0] ? c.odds[0] : null;
    const ml = (side) => { const m = o && o.moneyline && o.moneyline[side]; const v = m && ((m.close && m.close.odds) || (m.open && m.open.odds)); return s(v) || null; };
    const odds = o ? { provider: s(o.provider && (o.provider.displayName || o.provider.name)), details: s(o.details), spread: num(o.spread), overUnder: num(o.overUnder), mlAway: ml("away"), mlHome: ml("home") } : null;
    const networks = (Array.isArray(c.broadcasts) ? c.broadcasts : []).flatMap((b) => (Array.isArray(b.names) ? b.names : [])).map(s).filter(Boolean);
    // the game's leaders (passing, rushing, receiving) once it has started: ESPN's own one-line summaries ("17/29, 198 YDS, 1 TD, 2 INT")
    const tidCode = {}; (Array.isArray(c.competitors) ? c.competitors : []).forEach((t) => { const tm = t.team || {}, code = s(tm.abbreviation).toUpperCase(); tidCode[s(tm.id)] = CODE[code] || code; });
    const leaders = st.state === "pre" ? [] : (Array.isArray(c.leaders) ? c.leaders : []).map((L) => {
      const top = Array.isArray(L.leaders) ? L.leaders[0] : null, ath = top && top.athlete;
      const cat = { passingYards: "Pass", rushingYards: "Rush", receivingYards: "Rec" }[s(L.name)];
      return cat && top ? { cat, name: s(ath && (ath.shortName || ath.displayName)), team: tidCode[s((top.team && top.team.id) || (ath && ath.team && ath.team.id))] || "", line: s(top.displayValue), mfl: map[s(ath && ath.id)] || "" } : null;
    }).filter(Boolean);
    return { id: s(e.id), leaders, kickoff: Math.floor(Date.parse(s(e.date)) / 1000) || null, state: s(st.state) || "pre", completed: !!st.completed, detail: s(st.shortDetail || st.detail),
      period: num(c.status && c.status.period), clock: s(c.status && c.status.displayClock), network: [...new Set(networks)].join(" / "), teams,
      situation: st.state === "in" ? { downDistance: s(sit.shortDownDistanceText || sit.downDistanceText), redZone: !!sit.isRedZone } : null, odds };
  }).filter((g) => g.teams.length === 2);
  return { season: num(j && j.season && j.season.year), week: num(j && j.week && j.week.number), games };
}

export async function readScoreboard(p, { fetchImpl = fetch, cache = null, now = Date.now, map = null } = {}) {
  const key = `https://ups-cache.internal/nfl-scoreboard/${p.season}/${p.type}/${p.week}`;
  if (cache) { const hit = await cache.match(key).catch(() => null); if (hit) return hit.json(); }
  let r;
  try { r = await fetchImpl(espnUrl(p), { headers: { "User-Agent": "upsmflproduction-worker", Accept: "application/json" } }); }
  catch (e) { return { ok: false, source: "espn", error: "ESPN could not be reached" }; }
  if (!r.ok) return { ok: false, source: "espn", error: "ESPN answered " + r.status };
  const j = await r.json().catch(() => null);
  if (!j || !Array.isArray(j.events)) return { ok: false, source: "espn", error: "ESPN's answer was not a scoreboard" };
  const out = { ok: true, source: "espn", fetched_at: new Date(now()).toISOString(), ...normalizeScoreboard(j, map || (await readEspnMap(p.season, { fetchImpl, cache }))) };
  if (cache) await cache.put(key, new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json", "Cache-Control": "max-age=30" } })).catch(() => {});
  return out;
}

// One game's box score (Keith 2026-11-28: "Can u add stats to the nfl scores"): ESPN's game summary reduced to the team comparison and each
// team's passing, rushing and receiving lines. Links, headshots, news, odds and every other part of the summary are dropped.
const TEAM_STATS = [["totalYards", "Total yards"], ["netPassingYards", "Passing"], ["rushingYards", "Rushing"], ["firstDowns", "1st downs"], ["thirdDownEff", "3rd down"],
  ["redZoneAttempts", "Red zone"], ["turnovers", "Turnovers"], ["totalPenaltiesYards", "Penalties"], ["possessionTime", "Possession"]];
// every group UPS scores (Keith 2026-11-29: "nfl stats needs our defense and kicking"): offense, then IDP defense, then kicking, punting, returns
const GROUPS = ["passing", "rushing", "receiving", "defensive", "interceptions", "fumbles", "kicking", "punting", "kickReturns", "puntReturns"];
export function gameParams(q) {
  // no calendar-year fallback: an omitted season is taken from ESPN's own game record (header.season.year) in readGame
  const ev = s(q.get("event")), season = s(q.get("season"));
  if (!/^\d{6,12}$/.test(ev)) return { ok: false, error: "event must be ESPN's game id" };
  if (season && !/^20\d\d$/.test(season)) return { ok: false, error: "season must be a year like 2026" };
  return { ok: true, event: ev, season };
}
export function normalizeGame(j, map = {}) {
  const h = (j && j.header && Array.isArray(j.header.competitions) ? j.header.competitions[0] : null) || {}, st = (h.status && h.status.type) || {};
  const order = (Array.isArray(h.competitors) ? h.competitors : []).map((c) => ({ code: (CODE[s(c.team && c.team.abbreviation).toUpperCase()] || s(c.team && c.team.abbreviation).toUpperCase()), home: s(c.homeAway) === "home", score: num(c.score) }))
    .sort((a, b) => (a.home === b.home ? 0 : a.home ? 1 : -1));
  const bs = (j && j.boxscore) || {}, codeOf = (t) => { const c = s(t && t.team && t.team.abbreviation).toUpperCase(); return CODE[c] || c; };
  const teams = order.map((o) => {
    const bt = (Array.isArray(bs.teams) ? bs.teams : []).filter((t) => codeOf(t) === o.code)[0];
    const byName = {}; (bt && Array.isArray(bt.statistics) ? bt.statistics : []).forEach((x) => { if (!(s(x.name) in byName)) byName[s(x.name)] = s(x.displayValue); });
    const bp = (Array.isArray(bs.players) ? bs.players : []).filter((t) => codeOf(t) === o.code)[0];
    const groups = GROUPS.map((g) => {
      const G = bp && Array.isArray(bp.statistics) ? bp.statistics.filter((x) => s(x.name) === g)[0] : null;
      if (!G) return null;
      return { group: g, labels: (G.labels || []).map(s), rows: (Array.isArray(G.athletes) ? G.athletes : []).map((a) => ({ name: s(a.athlete && (a.athlete.shortName || a.athlete.displayName)), mfl: map[s(a.athlete && a.athlete.id)] || "", stats: (a.stats || []).map(s) })).filter((r) => r.name) };
    }).filter(Boolean);
    return { code: o.code, home: o.home, score: o.score, stats: TEAM_STATS.filter(([k]) => k in byName).map(([k, label]) => ({ key: k, label, value: byName[k] })), groups };
  });
  return { state: s(st.state) || "pre", completed: !!st.completed, detail: s(st.shortDetail || st.detail), teams };
}
export async function readGame(p, { fetchImpl = fetch, cache = null, now = Date.now, map = null } = {}) {
  // The answer maps ESPN athletes to MFL ids for ONE season, so the cache key carries the season (the caller's, or "auto" when it gave none)
  // and a stored answer is only ever one whose season ESPN's own record confirmed.
  const key = `https://ups-cache.internal/nfl-game/${p.event}/${p.season || "auto"}`;
  if (cache) { const hit = await cache.match(key).catch(() => null); if (hit) return hit.json(); }
  let r;
  try { r = await fetchImpl(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=${p.event}`, { headers: { "User-Agent": "upsmflproduction-worker", Accept: "application/json" } }); }
  catch (e) { return { ok: false, source: "espn", error: "ESPN could not be reached" }; }
  if (!r.ok) return { ok: false, source: "espn", error: "ESPN answered " + r.status };
  const j = await r.json().catch(() => null);
  if (!j || !j.header) return { ok: false, source: "espn", error: "ESPN's answer was not a game summary" };
  const canon = s(j.header.season && j.header.season.year);   // the game's own season, from ESPN's record
  if (canon && !/^20\d\d$/.test(canon)) return { ok: false, source: "espn", error: "ESPN's game record has no usable season" };
  if (canon && p.season && canon !== p.season) return { ok: false, source: "espn", error: `event ${p.event} belongs to the ${canon} season, not ${p.season}` };
  const season = canon || p.season;
  if (!season) return { ok: false, source: "espn", error: "ESPN's game record does not say which season it belongs to; pass season" };
  const out = { ok: true, source: "espn", event: p.event, season, fetched_at: new Date(now()).toISOString(), ...normalizeGame(j, map || (await readEspnMap(season, { fetchImpl, cache }))) };
  // a finished game is kept ten minutes, one being played thirty seconds; an answer whose season ESPN did not confirm is not kept
  if (cache && canon) await cache.put(key, new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json", "Cache-Control": "max-age=" + (out.completed ? 600 : 30) } })).catch(() => {});
  return out;
}
