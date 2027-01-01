// node --import preload: the clock and MFL that scripts/active_season.mjs sees in tests/snapshot_active_season.test.mjs.
// FAKE_MFL = JSON { now (ISO), renewed (the 2027 league exists), down: "throw" | 500 (every read fails) }. No network.
import fs from "node:fs";
const F = JSON.parse(process.env.FAKE_MFL);
const WK17 = JSON.parse(fs.readFileSync(new URL("./nfl_schedule_2026_wk17.json", import.meta.url), "utf8"));
const RealDate = Date, NOW = RealDate.parse(F.now);
globalThis.Date = class extends RealDate {
  constructor(...a) { super(...(a.length ? a : [NOW])); }
  static now() { return NOW; }
};
globalThis.setTimeout = ((real) => (fn, ms, ...a) => real(fn, Math.min(ms || 0, 1), ...a))(globalThis.setTimeout);   // retry waits
const json = (o) => new Response(JSON.stringify(o), { status: 200 });
const over = (g) => NOW >= g.kickoff * 1000 + 4 * 3600e3;
globalThis.fetch = async (input) => {
  const u = new URL(String(input)), y = Number(u.pathname.split("/")[1]), type = u.searchParams.get("TYPE"), w = u.searchParams.get("W");
  if (!/(^|\.)myfantasyleague\.com$/.test(u.hostname)) throw new Error("test: unexpected host " + u.hostname);
  if (F.down === "throw") throw new TypeError("fetch failed");
  if (F.down) return new Response("MFL error", { status: Number(F.down) });
  if (y > (F.renewed ? 2027 : 2026)) return new Response("<H1>Not Found</H1>", { status: 404 });
  if (type === "league") {
    const last = F.renewed ? 2027 : 2026;
    return json({ league: { id: "74598", endWeek: "17", history: { league: Array.from({ length: last - 2009 }, (_, i) => ({ year: String(2010 + i) })) } } });
  }
  if (y !== 2026 || (w && w !== "17")) return new Response("test: not served", { status: 503 });
  if (type === "nflSchedule") return json({ nflSchedule: { week: "17", matchup: WK17.games.map((g) => ({ kickoff: String(g.kickoff), gameSecondsRemaining: over(g) ? "0" : "3600", team: g.teams.map((id) => ({ id, hasPossession: "0" })) })) } });
  const teams = WK17.games.filter(over).flatMap((g) => g.teams);
  if (type === "playerScores") return json({ playerScores: { week: "17", playerScore: teams.map((id) => ({ id: "P_" + id, score: "9.5" })) } });
  if (type === "players") return json({ players: { player: WK17.games.flatMap((g) => g.teams).map((id) => ({ id: "P_" + id, team: id, position: "PK", name: "Kicker, " + id })) } });
  if (type === "liveScoring") return json({ liveScoring: { week: "17", matchup: [{ franchise: [{ id: "0001", playersCurrentlyPlaying: "0" }] }] } });
  return new Response("test: not served", { status: 503 });
};
