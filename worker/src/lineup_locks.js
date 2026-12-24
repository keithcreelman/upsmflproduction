// Lineup locks, checked where the lineup is sent (Keith 2026-12-24). Canon §B4: "Locks are per player, at his own NFL kickoff. Once his game
// begins he cannot be substituted in or out."
//
// Every app works out who is locked on the owner's phone or computer, from a page that may have been open for hours and a clock that may be wrong.
// Whether MFL refuses a lineup that moves a started player has never been verified. So POST /api/submit-lineup asks this module first, with the
// SERVER's clock and the schedule and lineup read at that moment.
//
// What counts as a move: a player in the lineup being sent who isn't in the lineup MFL holds, or the reverse. A started player who stays where he is
// never blocks anything. Slots don't matter: MFL stores a plain list of starters.
//   - no game of the week has started            -> allowed (nothing can be locked yet; MFL's lineup isn't even read)
//   - a moved player's kickoff has passed        -> refused, named
//   - a moved player's kickoff isn't known       -> refused, named (never treated as "not started")
//   - his NFL team has no game, or he has no team -> no lock (a bye or a free agent; MFL itself refuses a bye-week starter)
//   - schedule, MFL's lineup or his team can't be read once games have started -> refused: "couldn't be checked"
// The schedule is MFL's (it follows the NFL's changes); ESPN's is used only when MFL's can't be read. Nothing here writes anything.
import { credentialSafeFetch as fetch } from "./mfl_session_guard.js";   // the owner's sign-in goes to MFL and nowhere else
import { espnUrl, normalizeScoreboard } from "./nfl_scoreboard.js";

const str = (v) => (v == null ? "" : String(v)).trim();
const arr = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);
const code = (v) => str(v).toUpperCase();
const pad4 = (v) => { const d = str(v).replace(/\D/g, ""); return d ? d.padStart(4, "0").slice(-4) : ""; };
// ESPN's (common) codes -> MFL's
const TO_MFL = { GB: "GBP", KC: "KCC", LV: "LVR", NE: "NEP", NO: "NOS", SF: "SFO", TB: "TBB", JAX: "JAC" };

// A kickoff is Unix seconds inside the season it belongs to; anything else (blank, 0, milliseconds, another year) is unknown = 0, never "now".
export function kickoffSeconds(v, season) {
  const t = str(v), n = /^\d+$/.test(t) ? Number(t) : 0, y = Number(season);
  const from = Date.UTC(y, 6, 1) / 1000, to = Date.UTC(y + 1, 2, 1) / 1000;   // July 1 of the season to March 1
  return n >= from && n < to ? n : 0;
}

// One week's schedule -> { TEAM: kickoff } with 0 = has a game, time not known. null = not a readable schedule for that week.
export function scheduleFromMfl(j, season, week) {
  const s = j && j.nflSchedule;
  if (!s || Number(s.week) !== Number(week)) return null;
  const out = {}, games = arr(s.matchup);
  if (!games.length) return null;
  for (const m of games) {
    const teams = arr(m && m.team).map((t) => code(t && t.id)).filter(Boolean);
    if (teams.length !== 2) return null;
    const ko = kickoffSeconds(m.kickoff, season);
    for (const t of teams) { if (own(out, t)) return null; out[t] = ko; }   // a team listed twice: not a schedule to trust
  }
  return out;
}
export function scheduleFromEspn(j, season, week) {
  const s = normalizeScoreboard(j);
  if (s.week !== Number(week) || s.season !== Number(season) || !s.games.length || s.games.length !== arr(j.events).length) return null;
  const out = {};
  for (const g of s.games) for (const t of g.teams) { const c = TO_MFL[t.code] || t.code; if (!c || own(out, c)) return null; out[c] = kickoffSeconds(g.kickoff, season); }
  return out;
}
function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

// The starters MFL holds for one team in one week, from TYPE=weeklyResults. [] = MFL holds none. null = the answer can't be read.
export function heldStarters(j, week, fid) {
  const r = j && j.weeklyResults, want = pad4(fid);
  if (!r || !want || Number(r.week) !== Number(week)) return null;
  const rows = arr(r.matchup).flatMap((m) => arr(m && m.franchise)).concat(arr(r.franchise)).filter((f) => pad4(f && f.id) === want);
  if (rows.length !== 1) return null;
  const f = rows[0];
  if (f.starters != null && typeof f.starters !== "string") return null;
  const listed = str(f.starters).split(",").map(str).filter(Boolean);
  const marked = arr(f.player).filter((p) => str(p && p.status).toLowerCase() === "starter").map((p) => str(p.id)).filter(Boolean);
  if (listed.length && marked.length && listed.slice().sort().join() !== marked.slice().sort().join()) return null;   // MFL's two lists disagree
  return listed.length ? listed : marked;
}

export function playerInfo(j) {
  const out = {};
  arr(j && j.players && j.players.player).forEach((p) => {
    const id = str(p && p.id); if (!id) return;
    const n = str(p.name), i = n.indexOf(",");
    out[id] = { team: code(p.team), name: i > 0 ? str(n.slice(i + 1)) + " " + str(n.slice(0, i)) : n };
  });
  return out;
}

export function movedPlayers(sending, held) {
  const a = [...new Set(sending.map(str).filter(Boolean))], b = [...new Set(held.map(str).filter(Boolean))];
  return a.filter((x) => !b.includes(x)).concat(b.filter((x) => !a.includes(x)));
}

export function weekHasLocks(schedule, nowUnix) { return Object.values(schedule).some((k) => !k || nowUnix >= k); }

// Which of the moved players can't be moved now. started = kickoff has passed; unknown = can't tell.
export function judgeMoves(moved, players, schedule, nowUnix) {
  const started = [], unknown = [];
  for (const id of moved) {
    const p = players[id];
    if (!p) { unknown.push({ id, name: "Player " + id }); continue; }
    if (!p.team || p.team === "FA" || !own(schedule, p.team)) continue;   // no team, or no game this week
    const k = schedule[p.team];
    if (!k) unknown.push({ id, name: p.name });
    else if (nowUnix >= k) started.push({ id, name: p.name, kickoff_unix: k });
  }
  return { started, unknown };
}

const list = (all) => { const a = all.length > 4 ? all.slice(0, 3).concat(all.length - 3 + " more") : all; return (a.length < 3 ? a.join(" and ") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]); };
const NOT_SENT = "Nothing was sent to MFL.";
export function lockRefusal(j) {
  if (j.started.length) {
    const n = j.started.map((x) => x.name), one = n.length === 1;
    return { ok: false, code: "players_locked", locked: j.started,
      error: list(n) + (one ? " can’t be moved: that game has already started. " : " can’t be moved: their games have already started. ") + NOT_SENT + " Reload the page and set your lineup again." };
  }
  return { ok: false, code: "locks_unverified", error: "The game time for " + list(j.unknown.map((x) => x.name)) + " couldn’t be confirmed. " + NOT_SENT + " Try again in a few minutes, or set your lineup on MFL." };
}
const unverified = (what) => ({ ok: false, code: "locks_unverified", detail: what, error: "Game locks couldn’t be checked just now. " + NOT_SENT + " Try again in a minute, or set your lineup on MFL." });

const LIMIT_MS = 6000, PAUSES_MS = [600, 1500, 3000];
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
// One JSON read under one deadline, headers and body both. Any failure is null.
async function readOnce(fetchImpl, url, init, limitMs) {
  const ctl = new AbortController(); let timer = null;
  const late = new Promise((res) => { timer = setTimeout(() => { ctl.abort(); res({ late: true }); }, limitMs); });
  const read = (async () => { const r = await fetchImpl(url, { ...init, signal: ctl.signal }); return { j: r.ok ? await r.json() : null }; })().catch(() => ({ j: null }));
  try { return await Promise.race([read, late]); } finally { clearTimeout(timer); }
}
// Reads (never writes) again after a pause: MFL answers 429 to quick repeat requests from one address, and the worker shares its addresses.
// `use` turns the answer into what's needed, or null. A read that hung isn't repeated: the owner has waited long enough.
async function read(fetchImpl, url, init, use, { limitMs, pausesMs }) {
  for (let i = 0; ; i++) {
    const a = await readOnce(fetchImpl, url(), init, limitMs), v = a.j ? use(a.j) : null;
    if (v || a.late || i >= pausesMs.length) return v || null;
    await pause(pausesMs[i]);
  }
}

// The check itself. cookie: the owner's own MFL sign-in header, so MFL answers as that owner. Returns { ok: true, state } or a refusal.
// `fetch` is the guarded one, so the sign-in only ever reaches MFL. The lineup is always read fresh. The schedule may be a minute old and the player list an hour (Cloudflare's cache, good answers only).
export async function checkLineupLocks({ season, leagueId, week, franchiseId, starters, cookie }, { fetchImpl = fetch, now = Date.now, limitMs = LIMIT_MS, pausesMs = PAUSES_MS } = {}) {
  const yr = encodeURIComponent(str(season)), wk = encodeURIComponent(str(week)), lid = encodeURIComponent(str(leagueId)), o = { limitMs, pausesMs };
  if (!/^20\d\d$/.test(yr) || !(Number(week) >= 1)) return unverified("week");
  const headers = { "User-Agent": "upsmflproduction-worker", Accept: "application/json" };
  const kept = (ttl) => ({ headers, cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": ttl, "300-599": -1 } } });
  const mine = { headers: { ...headers, ...(cookie ? { Cookie: cookie } : {}) }, cf: { cacheTtl: 0, cacheEverything: false } };
  let source = "mfl", schedule = await read(fetchImpl, () => `https://api.myfantasyleague.com/${yr}/export?TYPE=nflSchedule&W=${wk}&JSON=1`, kept(60), (j) => scheduleFromMfl(j, season, week), o);
  if (!schedule) {
    source = "espn";
    schedule = await read(fetchImpl, () => espnUrl({ season: yr, week: wk, type: "2" }), kept(60), (j) => scheduleFromEspn(j, season, week), o);
  }
  if (!schedule) return unverified("schedule");
  const at = () => Math.floor(now() / 1000);
  if (!weekHasLocks(schedule, at())) return { ok: true, state: "no_game_started", source };
  const host = `https://www48.myfantasyleague.com/${yr}/export?L=${lid}&JSON=1`; let n = 0;
  const held = await read(fetchImpl, () => `${host}&TYPE=weeklyResults&W=${wk}&_=${now()}${n++}`, mine, (j) => heldStarters(j, week, franchiseId), o);
  if (!held) return unverified("lineup");
  const moved = movedPlayers(starters, held);
  if (!moved.length) return { ok: true, state: "nothing_moved", source };
  const all = (m) => m && moved.every((id) => m[id]) ? m : null;
  // the whole player list, shared by every owner's save; a player it doesn't have yet is asked for by name
  let players = await read(fetchImpl, () => `${host}&TYPE=players`, kept(3600), (j) => all(playerInfo(j)), { limitMs, pausesMs: [] });
  if (!players) players = await read(fetchImpl, () => `${host}&TYPE=players&PLAYERS=${encodeURIComponent(moved.join(","))}`, { headers }, (j) => (j.players ? playerInfo(j) : null), o);
  if (!players) return unverified("players");
  const j = judgeMoves(moved, players, schedule, at());
  return j.started.length || j.unknown.length ? lockRefusal(j) : { ok: true, state: "checked", source, moved: moved.length };
}
