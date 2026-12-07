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

// ── Verified lineup week (Keith 2026-12-06: "The shared server must refuse the save before any MFL write if it cannot verify the target
// week." Applies to every page that writes a lineup: UPS 2.0, the classic phone app and Game Day.) ──
//
// resolveCurrentLineupWeek (index.js) does the MFL reads; these two are its pure halves, so they can be tested without fetch.
//
// lineupWeekFromReads: which week is current, and whether that answer is VERIFIED.
//   liveWeek         liveScoring.week (0 when unreadable)
//   lastKickoffUnix  the last real kickoff of liveWeek from MFL's nflSchedule (0 when unreadable)
//   gamesLeft        liveScoring shows at least one player whose game isn't over (gameSecondsRemaining > 0)
//   projectedWeek    projectedScores.week, read only when liveScoring failed (0 when unreadable)
// Verified means MFL itself answers the question: liveScoring's week plus either the schedule (to judge the Tuesday bump) or a game still
// to finish (which proves the week can't have bumped yet). projectedScores rolls forward at a week's FIRST kickoff, so it is never
// verified. `source` keeps its existing values; deriveCompletedWeekFromLineupResolution reads them.
export function lineupWeekFromReads({ liveWeek, lastKickoffUnix, nowUnix, graceSec, gamesLeft, projectedWeek }) {
  const lw = Number(liveWeek) || 0, ko = Number(lastKickoffUnix) || 0, pw = Number(projectedWeek) || 0;
  if (lw > 0) {
    if (ko > 0) {
      if (Number(nowUnix) >= ko + Number(graceSec || 0)) return { week: lw + 1, source: "live_scoring_week_complete", verified: true, schedule_read: true };
      return { week: lw, source: "live_scoring", verified: true, schedule_read: true };
    }
    if (gamesLeft) return { week: lw, source: "live_scoring", verified: true, schedule_read: false, verified_by: "games_left" };
    return { week: lw, source: "live_scoring", verified: false, schedule_read: false };
  }
  if (pw > 0) return { week: pw, source: "projected_scores_fallback", verified: false, schedule_read: null };
  return { week: 0, source: "unresolved", verified: false, schedule_read: null };
}

// True when MFL's liveScoring shows any player (starter or bench, any team) whose game still has time left.
export function liveScoringHasGamesLeft(liveScoring) {
  const ms = liveScoring && liveScoring.matchup;
  for (const m of (Array.isArray(ms) ? ms : ms ? [ms] : [])) {
    const fs = m && m.franchise;
    for (const f of (Array.isArray(fs) ? fs : fs ? [fs] : [])) {
      if ((parseInt(f && f.gameSecondsRemaining, 10) || 0) > 0) return true;
      const ps = f && f.players && f.players.player;
      for (const p of (Array.isArray(ps) ? ps : ps ? [ps] : [])) if ((parseInt(p && p.gameSecondsRemaining, 10) || 0) > 0) return true;
    }
  }
  return false;
}

// The MFL page where an owner sets a lineup by hand (shown with a refusal so he has somewhere to go).
export function mflLineupPageUrl(season, leagueId) {
  return "https://www48.myfantasyleague.com/" + encodeURIComponent(String(season || "")) + "/lineup?L=" + encodeURIComponent(String(leagueId || ""));
}

// MFL's "Lineup Details" for one team and one week (Keith 2026-12-07 link review): every save attempt that week, newest data from MFL itself:
// the starters, the time, whether the commissioner set it, and "Lineup submitted via API call" or MFL's "Lineup Submission Failed" reason.
// The page is the "Lineup Details" link under each team on MFL's Starting Lineups report (options O=06), and it opens without signing in
// (checked 2026-12-07). MFL's own lineup-entry page (options O=02, or /lineup, which goes to O=47) needs a sign-in, and MFL's login
// keeps only L and O: the week and team are lost. So this is where "Check on MFL" and the commissioner's alert point.
export function mflLineupDetailsUrl(season, leagueId, franchiseId, week) {
  return "https://www48.myfantasyleague.com/" + encodeURIComponent(String(season || "")) + "/options?L=" + encodeURIComponent(String(leagueId || "")) +
    "&O=210&FRANCHISE=" + encodeURIComponent(String(franchiseId || "")) + "&W=" + encodeURIComponent(String(week || ""));
}

// currentLineupWeekCheck: the refusal itself, run before any MFL write. Returns null when the write may go ahead, else
// { ok:false, status:409, code, error }.
//   resolved   resolveCurrentLineupWeek's answer (null when it threw)
//   intent     body.intent ("" normal, "future" for the checked future-week path in futureLineupWeek)
//   requested  body.week (the week the page was showing)
// A future-week write also needs a verified current week: "later than the current week" can't be judged without one.
// On the normal path, a page week that differs from the verified week is refused rather than silently moved (the old override): the
// owner arranged starters for the week on his screen, and writing them into another week is a lineup he never saw.
export function currentLineupWeekCheck({ resolved, intent, requested }) {
  const cur = Number(resolved && resolved.week) || 0;
  if (!(cur > 0) || !(resolved && resolved.verified === true)) {
    return { ok: false, status: 409, code: "week_unverified",
      error: "MFL's current lineup week couldn't be confirmed, so nothing was sent to MFL. Try again in a few minutes, or set it on MFL." };
  }
  if (String(intent == null ? "" : intent).trim()) return null;   // future path: futureLineupWeek checks the requested week
  const req = Number(String(requested == null ? "" : requested).replace(/\D/g, "")) || 0;
  if (req > 0 && req !== cur) {
    return { ok: false, status: 409, code: "week_changed",
      error: req < cur
        ? "Week " + req + " is over; MFL is now on Week " + cur + ". Nothing was sent to MFL. Reload to set your Week " + cur + " lineup."
        : "This lineup was for Week " + req + ", but MFL's lineup week is Week " + cur + ". Nothing was sent to MFL. Reload to set your Week " + cur + " lineup." };
  }
  return null;
}

// ── A lineup write MFL didn't clearly answer (Keith 2026-12-06, item 2: "if a lineup save may have reached MFL but we can't confirm it,
// show 'Couldn't confirm your lineup' and a 'Check on MFL' button ... one commissioner alert per incident. For ordinary lineup rejections,
// explain what to fix without sending an alert.") ──
//
// lineupWriteOutcome: what MFL's answer to import?TYPE=lineup means. Pure.
//   threw   the fetch itself failed (timeout, dropped connection): the POST may still have reached MFL
//   status  MFL's HTTP status (0 when there was none)
//   text    MFL's reply body
// Returns { kind: "saved" | "rejected" | "uncertain", why }.
//   saved      2xx and no error in the reply
//   rejected   MFL answered and said no (2xx with an error, any 3xx or 4xx except 408): nothing changed on MFL; the owner fixes it and resubmits
//   uncertain  no answer, 408, or 5xx: MFL may have saved it before failing, so nobody can say either way
export function lineupWriteOutcome({ threw, status, text }) {
  const st = Number(status) || 0;
  if (threw || st === 0) return { kind: "uncertain", why: "MFL didn't answer" };
  if (st === 408 || st >= 500) return { kind: "uncertain", why: "MFL answered HTTP " + st };
  if (st >= 200 && st < 300 && !/error/i.test(String(text || ""))) return { kind: "saved", why: "" };
  return { kind: "rejected", why: "MFL answered HTTP " + st };
}

// The owner-facing answer for an uncertain write. One wording for every page (Classic, Game Day and 2.0 show the same dialog).
export const LINEUP_UNCERTAIN_ERROR = "MFL didn't confirm this lineup. It may or may not have saved. Check on MFL before you try again.";

// The commissioner's DM for one uncertain write. Pure. No cookie, no MFL user id, no raw MFL reply: who, which week, what happened, where to look.
export function lineupUncertainAlert({ franchiseId, franchiseName, season, week, leagueId, why, starterCount, page }) {
  const team = (String(franchiseName || "").trim() || "Franchise") + " (" + String(franchiseId || "?") + ")";
  const n = Number(starterCount) || 0;
  return [
    "⚠️ **Lineup save not confirmed** · " + team + " · Week " + String(week || "?") + ", " + String(season || ""),
    "The lineup was sent to MFL, but " + String(why || "MFL didn't answer") + ", so it may or may not have saved.",
    "Sent from " + String(page || "a UPS page") + ": " + n + " starter" + (n === 1 ? "" : "s") + ".",
    "The owner was told: \"Couldn't confirm your lineup. Check on MFL before you try again.\"",
    "Did it land? MFL's Lineup Details for this team, Week " + String(week || "?") + " (every save attempt with its time): " +
      mflLineupDetailsUrl(season, leagueId, franchiseId, week),
  ].join("\n");
}

// One alert per incident: the same team, week and starters again (a retry) is the same incident for 24 hours (dmCommishOncePerBatch).
export function lineupUncertainIncident({ franchiseId, season, week, starters }) {
  return { alertKey: "lineup_uncertain_" + String(franchiseId || ""), batch: ["wk:" + String(season || "") + "-" + String(week || "")].concat((starters || []).map(String)) };
}
