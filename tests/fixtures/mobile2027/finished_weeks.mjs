// Parity item 5: the reads behind the season table, for a lineup week of 11 with Weeks 1 to 10 finished. The calendar and Week 10's schedule are the
// recorded 2026 ones; the weekly scores are whatever the test names. Week 11 is still being played, so nothing in `live` may reach a season figure.
import fs from "node:fs";

const read = (f) => JSON.parse(fs.readFileSync(new URL("./" + f, import.meta.url), "utf8"));
const CAL = read("calendar_2026.json");
const R4 = read("r4_reads.json");

export const LAST_COMPLETE = 10;
// each: { pid: [score, weeks] } gives that score in Weeks 1..weeks; live: { pid: score } for Week 11
export function finishedWeeks(url, each, live = {}) {
  const u = new URL(url), type = u.searchParams.get("TYPE"), w = u.searchParams.get("W");
  if (type === "nflByeWeeks") return CAL.byes;
  if (type === "nflSchedule" && w === "ALL") return CAL.full;
  if (type === "nflSchedule" && w === String(LAST_COMPLETE)) return R4.schedule10;
  if (type !== "playerScores" || !/^\d+$/.test(w || "")) return null;
  const n = Number(w);
  const rows = n > LAST_COMPLETE ? Object.entries(live) : Object.entries(each).filter(([, v]) => n <= v[1]).map(([id, v]) => [id, v[0]]);
  // MFL always lists someone for a week; an empty list reads as a failed answer
  return { playerScores: { week: w, playerScore: (rows.length ? rows : [["1", 0]]).map(([id, score]) => ({ id, score: String(score) })) } };
}
