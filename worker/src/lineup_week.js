// Future-week lineups (Keith 2026-11-28, ruling "A" on #1542): "Also important to SET your lineup for future weeks."
//
// POST /api/submit-lineup normally IGNORES the page's week and writes MFL's current lineup week (a page once sent the projections week while
// the live week was still being played). That stays the default. This is the one narrow exception: a page that says intent "future" may name
// a LATER week, and only when the Worker itself can confirm it is later than the current week and no later than the season's last week.
// Anything it cannot confirm is refused before MFL is asked; a past or current week is never written through this path. Pure: no I/O.
//
//   intent     the page's body.intent ("" for the normal path)
//   requested  the page's body.week
//   current    the week resolveCurrentLineupWeek found ("" or 0 when MFL couldn't be read)
//   endWeek    MFL's league endWeek (0 when it couldn't be read)
// Returns null for the normal path (no intent), or { ok: true, week, source } / { ok: false, status, error }.
export function futureLineupWeek({ intent, requested, current, endWeek }) {
  const it = String(intent == null ? "" : intent).trim();
  if (!it) return null;
  if (it !== "future") return { ok: false, status: 400, error: "Unknown lineup intent. Nothing was sent to MFL." };
  const req = Number(String(requested == null ? "" : requested).trim()), cur = Number(current), end = Number(endWeek);
  if (!Number.isInteger(req) || req < 1) return { ok: false, status: 400, error: "A future-week lineup needs its week. Nothing was sent to MFL." };
  if (!(Number.isInteger(cur) && cur > 0)) return { ok: false, status: 409, error: "MFL's current week couldn't be read, so a future week can't be checked. Nothing was sent to MFL." };
  if (req <= cur) return { ok: false, status: 400, error: "Week " + req + " is not a future week (the current week is " + cur + "). Nothing was sent to MFL." };
  if (!(Number.isInteger(end) && end > 0)) return { ok: false, status: 409, error: "The season's last week couldn't be read, so week " + req + " can't be checked. Nothing was sent to MFL." };
  if (req > end) return { ok: false, status: 400, error: "Week " + req + " is after the season's last week (" + end + "). Nothing was sent to MFL." };
  return { ok: true, week: String(req), source: "client_future_checked" };
}
