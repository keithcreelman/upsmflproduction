// The league's scoring settings for the 2.0 app (Keith 2026-11-28: "let's have a scoring settings page accessible from the scores page").
// MFL's own rules for the league (TYPE=rules) joined with MFL's descriptions of each event code (TYPE=allRules, served only by
// api.myfantasyleague.com). Nothing is re-stated by UPS: each rule keeps MFL's code, range and points exactly, plus a plain reading of them.
// Pure except for the two fetches; cached six hours (the settings change rarely).
const s = (v) => (v == null ? "" : typeof v === "object" && "$t" in v ? String(v.$t) : String(v)).trim();
const arr = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);

export function rulesParams(q, leagueId) {
  const year = s(q.get("YEAR") || q.get("year"));
  if (!/^20\d\d$/.test(year)) return { ok: false, error: "YEAR must be a year like 2026" };
  if (!/^\d{4,6}$/.test(s(leagueId))) return { ok: false, error: "league id missing" };
  return { ok: true, year, league: s(leagueId) };
}
// "*1.3" -> 1.3 each; ".1/2.5" -> 0.1 per 2.5; "4" -> 4 (a flat value when the range is met)
export function readPoints(p) {
  const t = s(p);
  let m;
  if ((m = /^\*\s*(-?\d*\.?\d+)$/.exec(t))) return { kind: "each", value: Number(m[1]), text: Number(m[1]) + " each" };
  if ((m = /^(-?\d*\.?\d+)\s*\/\s*(\d*\.?\d+)$/.exec(t))) return { kind: "per", value: Number(m[1]), per: Number(m[2]), text: Number(m[1]) + " per " + Number(m[2]) };
  if ((m = /^(-?\d*\.?\d+)$/.exec(t))) return { kind: "flat", value: Number(m[1]), text: String(Number(m[1])) };
  return { kind: "other", text: t };
}
export function readRange(r) {
  const m = /^(-?\d+)-(-?\d+)$/.exec(s(r));
  if (!m) return { text: s(r) };
  const lo = Number(m[1]), hi = Number(m[2]);
  return { lo, hi, text: lo <= 0 && hi >= 99 ? "any" : hi >= 999 ? lo + "+" : lo === hi ? String(lo) : lo + "–" + hi };
}
export function joinRules(rulesJson, allRulesJson) {
  const desc = {};
  arr(allRulesJson && allRulesJson.allRules && allRulesJson.allRules.rule).forEach((r) => { const c = s(r.abbreviation); if (c) desc[c] = { label: s(r.shortDescription), detail: s(r.detailedDescription) }; });
  const out = [];
  arr(rulesJson && rulesJson.rules && rulesJson.rules.positionRules).forEach((g) => {
    const positions = s(g.positions).split("|").map((x) => x.trim()).filter(Boolean);
    arr(g.rule).forEach((r) => {
      const code = s(r.event), d = desc[code] || {};
      out.push({ positions, code, label: d.label || code, detail: d.detail || "", range: readRange(r.range), points: readPoints(r.points), raw: { range: s(r.range), points: s(r.points) } });
    });
  });
  return out;
}
export async function readRules(p, { fetchImpl = fetch, cache = null, now = Date.now } = {}) {
  const key = `https://ups-cache.internal/scoring-rules/${p.league}/${p.year}`;
  if (cache) { const hit = await cache.match(key).catch(() => null); if (hit) return hit.json(); }
  const H = { headers: { "User-Agent": "upsmflproduction-worker" } };
  let a, b;
  try {
    [a, b] = await Promise.all([fetchImpl(`https://www48.myfantasyleague.com/${p.year}/export?TYPE=rules&L=${p.league}&JSON=1`, H), fetchImpl(`https://api.myfantasyleague.com/${p.year}/export?TYPE=allRules&JSON=1`, H)]);
  } catch (e) { return { ok: false, error: "MFL could not be reached" }; }
  const ja = a && a.ok ? await a.json().catch(() => null) : null, jb = b && b.ok ? await b.json().catch(() => null) : null;
  if (!ja || !ja.rules) return { ok: false, error: "MFL's league rules could not be read" };
  const rules = joinRules(ja, jb || {});
  if (!rules.length) return { ok: false, error: "MFL's league rules were empty" };
  const out = { ok: true, source: "mfl", league: p.league, year: p.year, described: !!jb, fetched_at: new Date(now()).toISOString(), rules };
  if (cache) await cache.put(key, new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json", "Cache-Control": "max-age=21600" } })).catch(() => {});
  return out;
}
