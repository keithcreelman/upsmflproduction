// NFL scores for the 2.0 app (Keith 2026-11-28: "Can we use sources other than MFL" → "Yes": ESPN's public scoreboard through a Worker read, MFL
// as the app's fallback). ESPN's site API is public, keyless and undocumented, so this module keeps only what the app shows and drops the rest
// (every sportsbook link and deep-link parameter included): for each game its kickoff, state, clock, TV network, both teams (code, name, score,
// record, logo, possession), the down and distance and red zone while live, and the odds ESPN lists (provider, spread, total, moneylines).
// Pure except for the one fetch; the route caches the answer for 30 seconds (the test runtime namespaces cache keys per deployment).

const ESPN = "https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard";
const s = (v) => (v == null ? "" : String(v)).trim();
const num = (v) => { const n = Number(v); return v === "" || v == null || !isFinite(n) ? null : n; };
const CODE = { WSH: "WAS" };   // ESPN's codes that differ from the common ones the app uses (MFL's WAS)

export function scoreboardParams(q) {
  const season = s(q.get("season")), week = s(q.get("week")), type = s(q.get("type") || "2");
  if (!/^20\d\d$/.test(season)) return { ok: false, error: "season must be a year like 2026" };
  if (!/^\d{1,2}$/.test(week) || Number(week) < 1 || Number(week) > 18) return { ok: false, error: "week must be 1 to 18" };
  if (!/^[23]$/.test(type)) return { ok: false, error: "type must be 2 (regular season) or 3 (playoffs)" };
  return { ok: true, season, week: String(Number(week)), type };
}
export function espnUrl(p) { return `${ESPN}?seasontype=${p.type}&week=${p.week}&dates=${p.season}`; }

export function normalizeScoreboard(j) {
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
    return { id: s(e.id), kickoff: Math.floor(Date.parse(s(e.date)) / 1000) || null, state: s(st.state) || "pre", completed: !!st.completed, detail: s(st.shortDetail || st.detail),
      period: num(c.status && c.status.period), clock: s(c.status && c.status.displayClock), network: [...new Set(networks)].join(" / "), teams,
      situation: st.state === "in" ? { downDistance: s(sit.shortDownDistanceText || sit.downDistanceText), redZone: !!sit.isRedZone } : null, odds };
  }).filter((g) => g.teams.length === 2);
  return { season: num(j && j.season && j.season.year), week: num(j && j.week && j.week.number), games };
}

export async function readScoreboard(p, { fetchImpl = fetch, cache = null, now = Date.now } = {}) {
  const key = `https://ups-cache.internal/nfl-scoreboard/${p.season}/${p.type}/${p.week}`;
  if (cache) { const hit = await cache.match(key).catch(() => null); if (hit) return hit.json(); }
  let r;
  try { r = await fetchImpl(espnUrl(p), { headers: { "User-Agent": "upsmflproduction-worker", Accept: "application/json" } }); }
  catch (e) { return { ok: false, source: "espn", error: "ESPN could not be reached" }; }
  if (!r.ok) return { ok: false, source: "espn", error: "ESPN answered " + r.status };
  const j = await r.json().catch(() => null);
  if (!j || !Array.isArray(j.events)) return { ok: false, source: "espn", error: "ESPN's answer was not a scoreboard" };
  const out = { ok: true, source: "espn", fetched_at: new Date(now()).toISOString(), ...normalizeScoreboard(j) };
  if (cache) await cache.put(key, new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json", "Cache-Control": "max-age=30" } })).catch(() => {});
  return out;
}
