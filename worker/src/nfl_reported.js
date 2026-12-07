// The "reported" news layer for the 2.0 app (Keith 2026-11-29 ruled "A" on #1356, decision record 7255023468): reporters' public Bluesky posts
// and the 32 NFL team sites' own news feeds, shown with credit and a link. These sources carry NO player ids, so a player named in a post is a
// labeled MENTION (an exact full-name match against MFL's player list, unambiguous names only): it never sets a status, and nothing here is a
// fact. Facts (injury status, IR) stay with the sources that carry exact ids. No X, no D1, nothing stored: each read is fresh (10 or 30 minutes
// at the edge), so a deleted post drops out on the next read. Free: Bluesky's open public API, team-site RSS.
const s = (v) => (v == null ? "" : String(v)).trim();
const arr = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);
const UA = { headers: { "User-Agent": "upsmflproduction-worker", Accept: "application/json, application/rss+xml, text/xml" } };

// Hand-checked 2026-11-29: each is the reporter's own account (not a mirror bot), active on Bluesky. Add only after the same check.
export const BLUESKY = [
  ["rapsheet.bsky.social", "Ian Rapoport"], ["profootballtalk.bsky.social", "ProFootballTalk"], ["rotoworld-fb.bsky.social", "Rotoworld Football"],
  ["mattbarrows.bsky.social", "Matt Barrows"], ["mikereiss.bsky.social", "Mike Reiss"], ["jourdanrodrigue.bsky.social", "Jourdan Rodrigue"],
  ["aaronwilsonnfl.bsky.social", "Aaron Wilson"], ["kevinseifert.bsky.social", "Kevin Seifert"], ["tompelissero.bsky.social", "Tom Pelissero"]];
// Each team's own site (all 32 answered /rss/news 2026-11-29). Headline, time and link only: never the article text.
export const TEAM_SITES = { ARI: "azcardinals.com", ATL: "atlantafalcons.com", BAL: "baltimoreravens.com", BUF: "buffalobills.com", CAR: "panthers.com",
  CHI: "chicagobears.com", CIN: "bengals.com", CLE: "clevelandbrowns.com", DAL: "dallascowboys.com", DEN: "denverbroncos.com", DET: "detroitlions.com",
  GB: "packers.com", HOU: "houstontexans.com", IND: "colts.com", JAX: "jaguars.com", KC: "chiefs.com", LAC: "chargers.com", LAR: "therams.com", LV: "raiders.com",
  MIA: "miamidolphins.com", MIN: "vikings.com", NE: "patriots.com", NO: "neworleanssaints.com", NYG: "giants.com", NYJ: "newyorkjets.com",
  PHI: "philadelphiaeagles.com", PIT: "steelers.com", SEA: "seahawks.com", SF: "49ers.com", TB: "buccaneers.com", TEN: "tennesseetitans.com", WAS: "commanders.com" };
const NICK = { ARI: "cardinals", ATL: "falcons", BAL: "ravens", BUF: "bills", CAR: "panthers", CHI: "bears", CIN: "bengals", CLE: "browns", DAL: "cowboys",
  DEN: "broncos", DET: "lions", GB: "packers", HOU: "texans", IND: "colts", JAX: "jaguars", KC: "chiefs", LAC: "chargers", LAR: "rams", LV: "raiders",
  MIA: "dolphins", MIN: "vikings", NE: "patriots", NO: "saints", NYG: "giants", NYJ: "jets", PHI: "eagles", PIT: "steelers", SEA: "seahawks", SF: "49ers",
  TB: "buccaneers", TEN: "titans", WAS: "commanders" };

// ── names: MFL's player list -> "first last" -> MFL id, unambiguous names only ──
const FANTASY = { QB: 1, RB: 1, WR: 1, TE: 1, PK: 1, PN: 1, DE: 1, DT: 1, LB: 1, CB: 1, S: 1 };
export function norm(t) {
  return s(t).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’'.]/g, "").replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, " ").replace(/\s+/g, " ").trim();
}
export function nameIndexFrom(j) {
  const seen = {}, out = {};
  arr(j && j.players && j.players.player).forEach((p) => {
    // free agents count too (Keith 2026-11-29: Aaron Rodgers, released, had "no news" while PFT posted about him daily)
    if (!p || !FANTASY[s(p.position).toUpperCase()]) return;
    const parts = s(p.name).split(","), full = norm(parts.length > 1 ? parts.slice(1).join(" ") + " " + parts[0] : parts[0]);
    if (full.split(" ").length < 2) return;
    (seen[full] = seen[full] || []).push(s(p.id));
  });
  Object.keys(seen).forEach((k) => { if (seen[k].length === 1) out[k] = seen[k][0]; });   // two players with one name: never guessed
  return out;
}
export async function readNameIndex(season, { fetchImpl = fetch, cache = null } = {}) {
  const key = `https://ups-cache.internal/mfl-name-index/${season}`;
  if (cache) { const hit = await cache.match(key).catch(() => null); if (hit) return hit.json(); }
  try {
    const r = await fetchImpl(`https://api.myfantasyleague.com/${season}/export?TYPE=players&JSON=1`, UA);
    if (!r.ok) return {};
    const idx = nameIndexFrom(await r.json());
    if (cache && Object.keys(idx).length) await cache.put(key, new Response(JSON.stringify(idx), { headers: { "Content-Type": "application/json", "Cache-Control": "max-age=21600" } })).catch(() => {});
    return idx;
  } catch (e) { return {}; }
}
// every unambiguous MFL full name in the text (two- and three-word runs), in order, once each
export function mentions(text, idx) {
  const w = norm(text).split(" "), out = [], got = {};
  for (let i = 0; i < w.length; i++) for (let n = 3; n >= 2; n--) {
    if (i + n > w.length) continue;
    const k = w.slice(i, i + n).join(" "), id = idx[k];
    if (id && !got[id]) { got[id] = 1; out.push({ mfl: id, said: k }); break; }
  }
  return out;
}
function teamsIn(text) { const t = " " + norm(text) + " "; return Object.keys(NICK).filter((c) => t.includes(" " + NICK[c] + " ")); }

// ── Bluesky ──
export function bskyItems(feed, handle, name, idx) {
  return arr(feed && feed.feed).filter((f) => f && f.post && !f.reason && s(f.post.author && f.post.author.handle) === handle).map((f) => {
    const p = f.post, text = s(p.record && p.record.text).slice(0, 300), rkey = s(p.uri).split("/").pop();
    const m = mentions(text, idx), tm = teamsIn(text);
    return { id: "bsky:" + s(p.uri), kind: "Post", source: "bluesky", author: { handle, name }, headline: text, published: s(p.record && p.record.createdAt),
      url: rkey ? `https://bsky.app/profile/${handle}/post/${rkey}` : "", mentions: m, teams: tm };
  }).filter((x) => x.headline && (x.mentions.length || x.teams.length));   // football only: a post naming no NFL player or team is left out
}
// ── team-site RSS (headline, time, link) ──
function unxml(t) {
  return s(t).replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, "$1").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).trim();
}
// the team's own site only: https, and the host itself or www. (Codex review 2026-12-03: a substring test let https://evil.example/patriots.com through)
export function teamLink(link, host) {
  let u; try { u = new URL(link); } catch (e) { return false; }
  const h = u.hostname.toLowerCase();
  return u.protocol === "https:" && !u.username && !u.password && (h === host || h === "www." + host);
}
export function rssItems(xml, code, idx, max = 25) {
  const out = [], host = TEAM_SITES[code];
  const blocks = s(xml).match(/<item[\s>][\s\S]*?<\/item>/g) || [];
  blocks.slice(0, 60).forEach((b) => {
    const tag = (n) => { const m = new RegExp("<" + n + "[^>]*>([\\s\\S]*?)</" + n + ">").exec(b); return m ? unxml(m[1]) : ""; };
    const title = tag("title"), link = tag("link"), when = Date.parse(tag("pubDate"));
    if (!title || !teamLink(link, host)) return;   // the team's own site only
    const m = mentions(title, idx);
    if (!m.length) return;   // a team story naming no player is left out (features, podcasts, tickets)
    out.push({ id: "team:" + link, kind: "Team site", source: "team", author: { team: code, site: host }, headline: title.slice(0, 300),
      published: isFinite(when) ? new Date(when).toISOString() : "", url: link, mentions: m, teams: [code] });
  });
  return out.slice(0, max);
}

export function reportedParams(q) {
  const part = s(q.get("part")), season = s(q.get("season"));
  if (part !== "social" && part !== "teams") return { ok: false, error: "part must be social or teams" };
  if (!/^20\d\d$/.test(season)) return { ok: false, error: "season must be a year like 2026" };
  return { ok: true, part, season };
}
// one part per call keeps each Worker invocation under 50 outside reads (social: 9 + 1; teams: 32 + 1)
export async function readReported(p, { fetchImpl = fetch, cache = null, now = Date.now, idx = null } = {}) {
  const key = `https://ups-cache.internal/nfl-reported/${p.season}/${p.part}`, ttl = p.part === "social" ? 600 : 1800;
  if (cache) { const hit = await cache.match(key).catch(() => null); if (hit) return hit.json(); }
  const I = idx || (await readNameIndex(p.season, { fetchImpl, cache }));
  if (!Object.keys(I).length) return { ok: false, error: "MFL's player list could not be read, so no player can be named" };
  const jobs = p.part === "social"
    ? BLUESKY.map(([h, n]) => ({ label: n, url: `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(h)}&limit=100&filter=posts_no_replies`, read: (r) => r.json().then((j) => bskyItems(j, h, n, I)) }))
    : Object.keys(TEAM_SITES).map((c) => ({ label: c, url: `https://www.${TEAM_SITES[c]}/rss/news`, read: (r) => r.text().then((x) => rssItems(x, c, I)) }));
  const missing = [], items = [];
  await Promise.all(jobs.map(async (j) => {
    try { const r = await fetchImpl(j.url, UA); if (!r || !r.ok) { missing.push(j.label); return; } (await j.read(r)).forEach((x) => items.push(x)); }
    catch (e) { missing.push(j.label); }
  }));
  if (!items.length && missing.length === jobs.length) return { ok: false, error: "No source answered" };
  // the app offers 7, 14 or 28 days (Keith 2026-11-29); nothing older is sent
  const since = now() - 28 * 864e5;
  const kept = items.filter((x) => { const t = Date.parse(x.published); return !isFinite(t) || t >= since; });
  kept.sort((a, b) => (a.published < b.published ? 1 : a.published > b.published ? -1 : 0));
  items.length = 0; kept.forEach((x) => items.push(x));
  const out = { ok: true, layer: "reported", part: p.part, fetched_at: new Date(now()).toISOString(), items, missing: missing.sort() };
  if (cache) await cache.put(key, new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json", "Cache-Control": "max-age=" + ttl } })).catch(() => {});
  return out;
}
