// §G3 lineup compliance — detection, the 24-hour anchor, and the violation ladder.
//
// Canon §G3 (Keith 2026-08-16): a lineup is a violation when it contains a
// missing starter, a player on bye, a player listed Out, or a player listed
// Doubtful who does not play. Injury-report timing is measured **24 hours
// before that player's kickoff**.
//
// Built on that anchor per Keith 2026-08-17, replacing the Friday-midnight
// snapshot in the §H proposal. A weekly anchor cannot evaluate a Wednesday or
// Thursday game, and 2026 opens WEDNESDAY Sept 9 — the same defect that retired
// the 2018 fixed-day wording ("Sunday & Monday → Friday PM"). §H's own DM
// schedule was already per-kickoff; only its violation test was weekly.
//
//
// THE SHAPE OF THE PROBLEM
//
// The failure this catches is NOT an owner submitting a short lineup — MFL
// already shows them an error on submit. It is Keith's actual case: "guys
// submit players then those players get declared out on Friday." The lineup was
// legal when submitted and became illegal afterwards, which is why the verdict
// can only be reached at kickoff, and why status has to be evaluated as of a
// moment in the past rather than as of now.
//
//
// EVALUATE AS OF THE 24-HOUR MARK, NOT AT KICKOFF
//
// The whole rule collapses into one idea: what did the owner know, 24 hours
// before this player's game? Everything follows from reading status at that
// instant rather than tracking transitions:
//
//   OUT at the mark                      -> violation   (you had a day to react)
//   DOUBTFUL at the mark + did not play  -> violation   (§G3, and §H's "start
//                                                        at own risk")
//   OUT/DOUBTFUL only AFTER the mark     -> advisory    (late news, never a fine)
//   anything else                        -> clean
//
// Tracking transitions instead would need every intermediate state and would
// still have to answer "as of when?" — this answers it once.
//
//
// IT REFUSES TO GUESS
//
// Every verdict that could cost an owner a 4th-round pick is gated on having
// actually observed the 24-hour window. If polling started late, or was down,
// the evaluator returns `unknown` and books nothing. An unobserved window and a
// clean one are indistinguishable in the data, and only one of them may produce
// a fine.

// One row per franchise per week: a week with three bad starters is ONE
// violation, because the ladder counts illegal LINEUPS (§G3).
export const LINEUP_LADDER = [
  { offense: 1, cap_k: 0,  pick: null,  membership: null,           label: "1st violation — warning, no penalty" },
  { offense: 2, cap_k: 5,  pick: "4th", membership: null,           label: "2nd violation — 4th-round pick + $5K next season" },
  { offense: 3, cap_k: 5,  pick: "2nd", membership: null,           label: "3rd violation — 2nd-round pick + a further $5K" },
  { offense: 4, cap_k: 10, pick: null,  membership: "retention",    label: "4th violation — league vote on retention; +$10K if retained" },
  { offense: 5, cap_k: 0,  pick: null,  membership: "expulsion",    label: "5th violation — automatic expulsion" },
];

export const REQUIRED_STARTERS = 18;         // §B4
export const INJURY_NOTICE_SECONDS = 24 * 3600;

// THE SATURDAY 8PM ET CAP (Keith 2026-08-17).
//
// A plain 24-hour window breaks on Monday night games. MNF kicks off ~8:15pm
// Monday, so the mark lands ~8:15pm SUNDAY — by which time every other player
// on your roster has already played and locked. Keith: "most of your players
// have already played and while you can pick up players that are FA... it's
// possible this would force you to cut a player. So let's set MNF Deadline as
// Saturday at 8PM. This allows you time to reassess your roster before sunday
// AM lineups lock."
//
// So the mark is min(kickoff − 24h, Saturday 8:00pm ET), applied only to games
// that kick off Sunday or later. For Wed/Thu/Fri/Sat games the roster is not
// locked up yet and the plain 24-hour rule already gives real time to react;
// capping those at "the previous Saturday" would demand six days of notice.
//
// The cap only ever moves the mark EARLIER, which can only turn a violation
// into an advisory. It never creates one.
export const SATURDAY_CAP_HOUR_ET = 20;

const _etOffsetSeconds = (unix) => {
  const d = new Date(unix * 1000);
  return (new Date(d.toLocaleString("en-US", { timeZone: "America/New_York" }))
        - new Date(d.toLocaleString("en-US", { timeZone: "UTC" }))) / 1000;
};

// ET wall-clock -> unix. Two passes because the offset itself depends on the
// instant: guess, measure the offset there, correct. Matters in November when
// the season crosses out of EDT.
const _etWallToUnix = (y, m, d, hh) => {
  const naive = Date.UTC(y, m - 1, d, hh, 0, 0) / 1000;
  let unix = naive;
  for (let i = 0; i < 2; i += 1) unix = naive - _etOffsetSeconds(unix);
  return unix;
};

const _etPartsOf = (unix) => {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", weekday: "short",
    year: "numeric", month: "2-digit", day: "2-digit", hour12: false,
  }).formatToParts(new Date(unix * 1000));
  const g = (t) => (f.find((p) => p.type === t) || {}).value;
  return { weekday: g("weekday"), y: Number(g("year")), m: Number(g("month")), d: Number(g("day")) };
};

// Saturday 8:00pm ET preceding this kickoff — or null when the cap does not
// apply (Wed through Sat games).
export function saturdayCapUnix(kickoffUnix) {
  const ko = Number(kickoffUnix) || 0;
  if (!ko) return null;
  const { weekday } = _etPartsOf(ko);
  const backTo = { Sun: 1, Mon: 2, Tue: 3 }[weekday];
  if (!backTo) return null;   // Wed/Thu/Fri/Sat — roster is not locked up yet
  const sat = _etPartsOf(ko - backTo * 86400);
  return _etWallToUnix(sat.y, sat.m, sat.d, SATURDAY_CAP_HOUR_ET);
}

// The instant an owner's notice is measured from, for one player's game.
export function noticeMarkUnix(kickoffUnix) {
  const ko = Number(kickoffUnix) || 0;
  if (!ko) return 0;
  const plain = ko - INJURY_NOTICE_SECONDS;
  const cap = saturdayCapUnix(ko);
  return cap == null ? plain : Math.min(plain, cap);
}

export function lineupLadderRung(offenseNo) {
  const n = Number(offenseNo || 0);
  if (n < 1) return null;
  // Past the written ladder there is nothing left to escalate to — #5 is
  // expulsion. Clamp rather than inventing a 6th rung.
  return LINEUP_LADDER[Math.min(n, LINEUP_LADDER.length) - 1];
}

export function lineupLadderLabel(offenseNo) {
  const rung = lineupLadderRung(offenseNo);
  return rung ? rung.label : "no violation";
}

const _s = (v) => String(v == null ? "" : v).trim();
const _up = (v) => _s(v).toUpperCase();

// MFL injury statuses vary in spelling and case across feeds. Normalize to the
// four canon cares about; everything else is ACTIVE, which is the safe default
// because only OUT and DOUBTFUL can produce a violation.
export function normalizeInjuryStatus(raw) {
  const s = _up(raw).replace(/[^A-Z]/g, "");
  if (!s) return "ACTIVE";
  if (s.startsWith("OUT")) return "OUT";
  if (s.startsWith("IR") || s.startsWith("INJUREDRESERVE")) return "IR";
  if (s.startsWith("DOUBT")) return "DOUBTFUL";
  if (s.startsWith("QUEST")) return "QUESTIONABLE";
  if (s.startsWith("PROB")) return "QUESTIONABLE";   // retired NFL tag, still in old rows
  return "ACTIVE";
}

// The status in effect for a player at a given instant, from the first-seen
// ledger. `history` is [{ status, first_seen_unix, last_seen_unix }, ...] for
// one player-week, optionally carrying `history.polls` (the week's trusted poll
// instants, ascending; injuryHistoryForWeek attaches them).
//
// "In effect" = the LATEST status whose first sighting is at or before the
// instant. A status first seen after the instant did not exist for the owner
// yet, which is the entire point of the 24-hour rule.
//
// CLEARED DESIGNATIONS (fixed 2026-10-25, Brian Branch, Team 0009, Week 7).
// TYPE=injuries lists only players WITH a designation: a player who comes off
// the report simply stops appearing, and nothing is ever written for him. So
// a status's row kept "winning" forever after it was gone. Branch was listed
// IR early in the week, came off the report, and the pre-kickoff DM still told
// his owner to bench him, twice. When the week's polls are known, the answer
// is read from the latest trusted poll at or before the instant: a status is
// in effect only if that poll still listed it (its last_seen reaches the
// poll). Listed under nothing at that poll means ACTIVE, dated to the first
// poll that no longer listed him. Without polls (old callers, tests) the
// behavior is unchanged.
export function statusEntryAsOf(history, atUnix) {
  const at = Number(atUnix) || 0;
  const list = Array.isArray(history) ? history : [];
  let best = null;
  for (const h of list) {
    const seen = Number(h && h.first_seen_unix) || 0;
    if (!seen || seen > at) continue;
    if (!best || seen > best.first_seen_unix) best = { status: normalizeInjuryStatus(h.status), first_seen_unix: seen, last_seen_unix: Number(h && h.last_seen_unix) || 0 };
  }
  const polls = (history && Array.isArray(history.polls)) ? history.polls : null;
  if (!best || !polls || !polls.length) return best ? { status: best.status, first_seen_unix: best.first_seen_unix } : null;
  // The latest trusted poll at or before the instant.
  let p = 0;
  for (const t of polls) { if (t <= at) p = t; else break; }
  if (!p || p < best.first_seen_unix) return { status: best.status, first_seen_unix: best.first_seen_unix };
  // Which statuses did that poll list? (A poll stamps last_seen with its own instant.)
  let listed = null;
  for (const h of list) {
    const seen = Number(h && h.first_seen_unix) || 0;
    const last = Number(h && h.last_seen_unix) || 0;
    if (!seen || seen > p || !last || last < p) continue;
    if (!listed || seen > listed.first_seen_unix) listed = { status: normalizeInjuryStatus(h.status), first_seen_unix: seen };
  }
  if (listed) return listed;
  // Off the report at that poll: cleared. Date it to the first poll that no longer listed him.
  let lastListed = 0;
  for (const h of list) { const last = Number(h && h.last_seen_unix) || 0; if (last <= p && last > lastListed) lastListed = last; }
  const clearedAt = polls.find((t) => t > lastListed && t <= p) || p;
  return { status: "ACTIVE", first_seen_unix: clearedAt, cleared: true };
}

export function statusAsOf(history, atUnix) {
  const e = statusEntryAsOf(history, atUnix);
  return e ? e.status : null;   // null = nothing observed at or before the mark
}

// The latest trusted poll in a history object from injuryHistoryForWeek, or 0.
export function lastInjuryPollUnix(historyByPlayer) {
  const polls = historyByPlayer && historyByPlayer.polls;
  return Array.isArray(polls) && polls.length ? polls[polls.length - 1] : 0;
}

// One starter's verdict.
//
// `player`   { id, name, nfl_team }
// `ctx`      { kickoffUnix, onBye, history, observedFromUnix, nowUnix }
//
// observedFromUnix is the earliest injury poll we have for this week. If the
// notice mark falls before it, we never watched the window that decides the
// verdict and must not judge it — see the header note on refusing to guess.
//
// nowUnix is optional. Supplied (the Saturday preview, the pre-kickoff DM
// sweep) it lets a still-ahead kickoff get a forward-looking, present-tense
// verdict instead of a resolved one -- see "STILL AHEAD OF KICKOFF" below.
// Omitted (the end-of-week booking pass, which never runs until every kickoff
// in the week is hours in the past -- see WEEK_SETTLE_SEC) it falls back to
// today's always-resolved behavior, unchanged.
export function evaluateStarter(player, ctx) {
  const name = _s(player && player.name) || _s(player && player.id);
  const base = { player_id: _s(player && player.id), name };

  if (ctx && ctx.onBye) {
    // Byes are published months ahead. There is no notice question to ask, so
    // the 24-hour rule never enters into it.
    return { ...base, verdict: "violation", reason: "bye", detail: `${name} was on a bye week.` };
  }

  const kickoff = Number(ctx && ctx.kickoffUnix) || 0;
  if (!kickoff) {
    return { ...base, verdict: "unknown", reason: "no_kickoff", detail: `No kickoff time resolved for ${name}; not judged.` };
  }

  const mark = noticeMarkUnix(kickoff);
  const capped = saturdayCapUnix(kickoff) != null && saturdayCapUnix(kickoff) < kickoff - INJURY_NOTICE_SECONDS;
  const observedFrom = Number(ctx && ctx.observedFromUnix) || 0;
  const status = statusAsOf(ctx && ctx.history, mark);
  const window = capped ? "notice deadline (Sat 8pm ET)" : "24-hour mark";

  // Did we actually watch the window? A missing status could mean "healthy" or
  // "we weren't looking". Only judge when polling demonstrably covered the mark.
  if (!observedFrom || observedFrom > mark) {
    if (status === "OUT" || status === "IR" || status === "DOUBTFUL") {
      // We saw a bad designation even though coverage started late — real, judge it.
    } else {
      return { ...base, verdict: "unknown", reason: "window_unobserved",
               detail: `Injury polling for ${name} began after his notice deadline; not judged.` };
    }
  }

  // STILL AHEAD OF KICKOFF (Keith 2026-09-19, the Saturday preview post: "It
  // is Saturday ... still time to fix"). The notice mark has already passed
  // -- that part is fully decided -- but THIS PLAYER's own game has not
  // started, so "did he play" is not a fact yet and must not be asserted as
  // one. A bad-status player already past his notice mark is reported as
  // heading for a violation, present tense, with the door still open: a real
  // substitution remains possible right up to his own kickoff (a separate
  // moment from the notice mark). No "upgraded and played" / "no eligible
  // bench" softening here — those both depend on facts (what actually
  // happened, who else was available at that instant) that only exist once
  // his game is underway; the resolved verdict below applies them once it is.
  const nowUnix = Number(ctx && ctx.nowUnix) || 0;
  const kickoffPassed = nowUnix > 0 ? nowUnix >= kickoff : true;
  // Wording (fixed 2026-10-11): this player's status was set BEFORE the notice
  // deadline — that is what makes him at risk. The old text said "inside your
  // 24-hour mark", which reads as late news, and the DM footer says late news
  // "is never a violation" — so the two lines contradicted each other on the
  // one case that is a violation.
  if (!kickoffPassed && (status === "OUT" || status === "IR" || status === "DOUBTFUL")) {
    const deadline = capped ? "notice deadline (Sat 8pm ET)" : "notice deadline (24 hours before his kickoff)";
    // Since cleared (2026-10-25, Brian Branch): the report no longer lists him
    // Out/IR/Doubtful right now. If that holds at kickoff he plays, and the
    // resolved verdict is "upgraded and played" or "doubtful and played",
    // both clean, so telling the owner to bench him is wrong.
    const nowStatus = statusAsOf(ctx && ctx.history, nowUnix);
    if (nowStatus && nowStatus !== "OUT" && nowStatus !== "IR" && nowStatus !== "DOUBTFUL") {
      return { ...base, verdict: "clean", reason: "cleared_before_kickoff",
               detail: `${name} was listed ${status} before your ${deadline}, but has since come off the injury report.` };
    }
    return { ...base, verdict: "violation", reason: status === "DOUBTFUL" ? "doubtful_at_risk" : "out_at_risk",
             detail: `${name} was listed ${status} before your ${deadline} — bench him before kickoff or it counts.` };
  }

  // "Did he play?" is decided by NFL INJURY STATUS AND NOTHING ELSE (Keith
  // 2026-08-17: "do not worry about playing time or performance"). A player
  // still listed Out or IR at kickoff did not play; anyone else did.
  //
  // This is not a shortcut, it is the more honest signal. Snap counts and
  // fantasy points cannot tell "never dressed" from "played 40 snaps and caught
  // nothing" — both are 0.0. Status can.
  const atKickoff = statusAsOf(ctx && ctx.history, kickoff);
  const played = !(atKickoff === "OUT" || atKickoff === "IR");

  // REMOVED 2026-09-19 (Keith, correcting the 2026-08-17 "no replacement, no
  // penalty" ruling: "it doesn't matter if there's nobody eligible it would
  // be a violation"). A bad-status starter past his notice mark is a
  // violation regardless of who else was on the bench -- the notice, not the
  // roster, is what the rule is measuring.

  if (status === "OUT" || status === "IR") {
    // Ruled out with notice, then upgraded and played. Keith 2026-08-17: "no
    // this would never be a penalty. Upgraded Sun AM is inside the window."
    // The upgrade is late news in the owner's favour, and the same lateness
    // that excuses a late downgrade excuses this.
    if (played) {
      return { ...base, verdict: "clean", reason: "upgraded_and_played",
               detail: `${name} was listed ${status} but was upgraded before kickoff and played.` };
    }
    // A late IR designation is not a violation for the same reason a late Out
    // is not — the anchor already handles it, because a status first seen after
    // the mark is not `status` here (Keith: "even more egregious unless it's a
    // late IR submission... treat this the same as Out").
    return { ...base, verdict: "violation", reason: "out",
             detail: `${name} was listed ${status} before your ${window} and did not play.` };
  }

  if (status === "DOUBTFUL") {
    if (played) return { ...base, verdict: "clean", reason: "doubtful_played", detail: `${name} was Doubtful and played.` };
    // Doubtful at the mark and ruled out by kickoff. The Doubtful branch
    // governs, not the late Out — you were on notice (Keith 2026-08-17).
    return { ...base, verdict: "violation", reason: "doubtful_did_not_play",
             detail: `${name} was Doubtful at your ${window} and did not play.` };
  }

  // Healthy or merely Questionable at the mark. If he later turned Out, that is
  // late news — §H's "courtesy advisory", never a fine.
  if (!played) {
    return { ...base, verdict: "advisory", reason: "late_out",
             detail: `${name} was ruled ${atKickoff} after your ${window}. Not a violation.` };
  }
  return { ...base, verdict: "clean", reason: "ok", detail: "" };
}

// A whole franchise-week.
//
// `starters` is the submitted lineup; `ctxFor(player)` supplies per-player
// context. Returns one verdict for the week plus every per-player line, because
// the DM needs the detail and the ladder needs only the verdict.
export function evaluateLineup(starters, ctxFor, opts) {
  const required = Number((opts && opts.requiredStarters) || REQUIRED_STARTERS);
  // `final` = the week is over and this is the booking pass. Before that, a
  // short lineup is still fixable, so it reads as AT RISK: a possible
  // violation (Keith 2026-12-05: "Cleon also at risk he has no lineup set"),
  // the same standing as an Out starter before his kickoff. Nothing is booked
  // until the final pass either way.
  const final = !(opts && opts.final === false);
  const list = Array.isArray(starters) ? starters : [];
  const lines = list.map((p) => evaluateStarter(p, ctxFor(p) || {}));

  // A short lineup is judged at END OF WEEK, not at kickoff — Keith 2026-08-17:
  // "if a lineup is just short, that would get penalized at the end of the week
  // because in theory you could pick someone up off waivers and start... its not
  // the same as starting an injured player and locking the position up once the
  // game starts."
  //
  // That is the real distinction: an injured starter locks the slot the moment
  // his game begins, and nothing can be done. An empty slot stays fillable right
  // up to the last kickoff of the week.
  const short = list.length < required;
  if (short) {
    lines.unshift({
      player_id: "", name: "",
      verdict: "violation",
      reason: "missing_starter",
      // the two counts as fields, so a reader never has to parse the sentence
      starters: list.length, required,
      detail: final
        ? `Only ${list.length} of ${required} starting slots filled.`
        : `Only ${list.length} of ${required} starting slots filled — it counts unless filled by the week's last kickoff.`,
    });
  }

  const violations = lines.filter((l) => l.verdict === "violation");
  const advisories = lines.filter((l) => l.verdict === "advisory");
  const unknowns   = lines.filter((l) => l.verdict === "unknown");

  return {
    // ONE verdict for the week — the ladder counts illegal lineups, not bad
    // starters, so three Out players in a week is a single violation.
    verdict: violations.length ? "violation" : advisories.length ? "advisory" : "clean",
    needs_review: violations.some((l) => l.needs_review),
    review_note: violations.filter((l) => l.needs_review).map((l) => l.detail).join(" ") || null,
    starters_seen: list.length,
    starters_required: required,
    violations, advisories, unknowns,
    lines,
  };
}

// ── ledger ──────────────────────────────────────────────────────────────────

// Record what TYPE=injuries says right now. First-seen wins and is never
// overwritten — that instant is the evidence the 24-hour rule turns on, so a
// later poll may only extend last_seen.
export async function recordInjurySnapshot(env, { season, week, rows, nowUnix }) {
  const db = env && env.UPS_MFL_DB;
  if (!db) return { ok: false, error: "no_db" };
  const at = Number(nowUnix) || Math.floor(Date.now() / 1000);
  const list = Array.isArray(rows) ? rows : [];
  let written = 0;
  for (const r of list) {
    const pid = _s(r && (r.id || r.player_id));
    if (!pid) continue;
    const status = normalizeInjuryStatus(r && (r.status || r.game_status));
    await db.prepare(
      `INSERT INTO ups_injury_status (season, week, player_id, status, first_seen_unix, last_seen_unix, details)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(season, week, player_id, status) DO UPDATE SET
         last_seen_unix = excluded.last_seen_unix`
    ).bind(Number(season), Number(week), pid, status, at, at, _s(r && r.details) || null).run();
    written += 1;
  }
  // Always log the poll, even when it wrote nothing. An empty status table is
  // otherwise ambiguous between "healthy league" and "poller was down", and
  // only one of those may lead to a fine.
  await db.prepare(
    `INSERT OR IGNORE INTO ups_injury_polls (season, week, polled_unix, rows_seen) VALUES (?, ?, ?, ?)`
  ).bind(Number(season), Number(week), at, list.length).run();
  return { ok: true, written, polled_unix: at };
}

// The earliest poll this week — the start of our observed window.
export async function injuryObservedFrom(env, { season, week }) {
  const db = env && env.UPS_MFL_DB;
  if (!db) return 0;
  const r = await db.prepare(
    `SELECT MIN(polled_unix) AS first FROM ups_injury_polls WHERE season=? AND week=?`
  ).bind(Number(season), Number(week)).first();
  return Number(r && r.first) || 0;
}

// Reads week W **and W-1**, keeping the EARLIEST sighting of each status.
//
// The extra week is load-bearing, not caution. A Thursday game's 24-hour mark
// falls on WEDNESDAY, which belongs to the previous NFL week's bucket. Reading
// week W alone would miss it, and the miss is not a null — it re-dates the
// designation. A player ruled Out on Wednesday would show a first sighting of
// Thursday morning, ~10h before an 8:15pm kickoff, and score as INSIDE the
// 24-hour window: advisory instead of violation, on a designation the owner had
// a full day to act on.
//
// MIN(first_seen_unix) is what makes the overlap safe. The same status seen in
// both buckets collapses to the earlier sighting, which is the true one — a
// status carried across a week boundary gets a fresh first_seen in the new
// bucket, and taking that later value would be the same re-dating bug.
// BUG FOUND 2026-09-19 (Keith: "you need to be looking at the correct injury
// report" -- Cedric Gray showed OUT in the Saturday post when MFL had him
// Questionable). The original query GROUPed week W and week W-1 together by
// (player_id, status) and kept MIN(first_seen_unix) -- meaning a status
// string that happened to recur in BOTH weeks collapsed to the OLDER week's
// timestamp, even when the two occurrences were unrelated episodes. Gray was
// Questionable in week 1 (first seen Sep 8), then actually ruled OUT later in
// week 1 (first seen Sep 11, a real week-1 absence), then freshly
// Questionable again in week 2 (first seen Sep 18) -- a new, unrelated
// episode. The GROUP BY merged the two Questionable rows into one dated
// Sep 8, which lost the "latest first_seen wins" race in statusAsOf() to
// week 1's Sep-11 OUT row -- so week 2's evaluation used a stale week-1
// designation as if it were current.
//
// Fixed to keep week W's OWN row for a status whenever week W has one at
// all, and fall back to week W-1's row for a status ONLY when week W never
// recorded that status itself. That still serves the original purpose (a
// Thursday-kickoff game's 24-hour mark lands on Wednesday, which the poller
// may still be stamping week W-1 before its own internal week counter
// rolls) without letting an unrelated same-named status from last week
// outrank this week's own, more relevant sighting.
//
// SECOND BUG FOUND THE SAME DAY (Keith: "Treveon Henderson is ACTIVE not
// out"). Henderson has NO week-2 row at all -- he was ruled OUT during week
// 1 (last confirmed Sep 15), and by the time week 2's own polling started
// (Sep 18 -- a 70-HOUR gap) MFL had simply stopped listing him, which is how
// "healthy" looks in this feed (TYPE=injuries lists only players WITH a
// designation; there is no explicit ACTIVE row to compete with the stale
// one). The fix above still pulled his week-1 OUT row into week 2's history
// because week 2 had no OUT row to suppress it with -- a real absence of any
// week-2 designation isn't the same as an early-week-2 Wednesday poll that
// just hasn't been re-labeled yet, and the query couldn't tell them apart.
//
// Distinguished now by whether the week-1 row was STILL being reconfirmed
// (last_seen_unix) once week W's own polling began: still current at that
// moment (the Wednesday-game case) carries forward; gone stale before week W
// started being watched (Henderson: last seen Sep 15, week 2 tracking began
// Sep 18) does not. weekObservedFrom=0 (week W never polled yet) skips the
// check entirely -- evaluateStarter's own observedFrom guard already refuses
// to judge an unpolled window, so there is nothing this filter needs to add.
export async function injuryHistoryForWeek(env, { season, week }) {
  const db = env && env.UPS_MFL_DB;
  if (!db) return {};
  const weekObservedFrom = await injuryObservedFrom(env, { season, week });
  const { results } = await db.prepare(
    `SELECT player_id, status, first_seen_unix, last_seen_unix FROM ups_injury_status WHERE season=? AND week=?
     UNION ALL
     SELECT prev.player_id, prev.status, prev.first_seen_unix, prev.last_seen_unix
       FROM ups_injury_status prev
      WHERE prev.season=? AND prev.week=?
        AND NOT EXISTS (
          SELECT 1 FROM ups_injury_status cur
           WHERE cur.season=prev.season AND cur.week=? AND cur.player_id=prev.player_id AND cur.status=prev.status
        )
        AND (? = 0 OR prev.last_seen_unix >= ?)`
  ).bind(
    Number(season), Number(week),
    Number(season), Number(week) - 1, Number(week),
    weekObservedFrom, weekObservedFrom
  ).all();
  const polls = await trustedInjuryPolls(env, { season, week });
  const out = {};
  for (const r of (results || [])) {
    const pid = _s(r.player_id);
    if (!out[pid]) { out[pid] = []; Object.defineProperty(out[pid], "polls", { value: polls, enumerable: false }); }
    out[pid].push({ status: r.status, first_seen_unix: Number(r.first_seen_unix) || 0, last_seen_unix: Number(r.last_seen_unix) || 0 });
  }
  Object.defineProperty(out, "polls", { value: polls, enumerable: false });
  return out;
}

// The poll instants for weeks W-1 and W that can be trusted to say who was NOT
// on the report: a poll whose row count is under half the typical count was a
// partial feed, and absence from a partial feed proves nothing. Ascending.
// Reads at most a few hundred rows (PK season, week, polled_unix).
export async function trustedInjuryPolls(env, { season, week }) {
  const db = env && env.UPS_MFL_DB;
  if (!db) return [];
  const { results } = await db.prepare(
    `SELECT polled_unix, rows_seen FROM ups_injury_polls WHERE season=? AND week IN (?, ?) ORDER BY polled_unix ASC`
  ).bind(Number(season), Number(week) - 1, Number(week)).all();
  return filterTrustedPolls(results || []);
}

export function filterTrustedPolls(rows) {
  const list = (rows || []).map((r) => ({ t: Number(r.polled_unix) || 0, n: Number(r.rows_seen) || 0 })).filter((r) => r.t);
  if (!list.length) return [];
  const counts = list.map((r) => r.n).sort((a, b) => a - b);
  const median = counts[Math.floor(counts.length / 2)];
  const floor = Math.max(1, Math.floor(median / 2));
  return list.filter((r) => r.n >= floor).map((r) => r.t).sort((a, b) => a - b);
}

// Book a franchise-week as a violation and stamp its offense number.
//
// Season-scoped by construction — this is where Keith's 2026-08-17 "violations
// reset each season" ruling actually lives. Idempotent on (season, league, fid,
// week), so a re-run cannot double-count a week.
export async function bookLineupViolation(env, { season, leagueId, fid, week, result }) {
  const db = env && env.UPS_MFL_DB;
  if (!db) return { ok: false, error: "no_db" };
  const prior = await db.prepare(
    `SELECT COUNT(*) AS n FROM ups_lineup_violations
      WHERE season=? AND league_id=? AND fid=? AND voided=0 AND week < ?`
  ).bind(Number(season), String(leagueId), String(fid), Number(week)).first();
  const offenseNo = Number(prior && prior.n || 0) + 1;
  await db.prepare(
    `INSERT INTO ups_lineup_violations
       (season, league_id, fid, week, offense_no, reasons_json, needs_review, review_note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(season, league_id, fid, week) DO UPDATE SET
       reasons_json = excluded.reasons_json,
       needs_review = excluded.needs_review,
       review_note  = excluded.review_note`
  ).bind(
    Number(season), String(leagueId), String(fid), Number(week), offenseNo,
    JSON.stringify((result && result.violations) || []),
    result && result.needs_review ? 1 : 0,
    (result && result.review_note) || null
  ).run();
  return { ok: true, fid, week, offense_no: offenseNo, rung: lineupLadderRung(offenseNo) };
}

// Commish override, same semantics as §F RULE 2: void, never delete, then
// re-derive so an excused week cannot push a later one into a heavier rung.
export async function voidLineupViolation(env, { season, leagueId, fid, week, reason, by }) {
  const db = env && env.UPS_MFL_DB;
  if (!db) return { ok: false, error: "no_db" };
  const now = new Date().toISOString();
  const r = await db.prepare(
    `UPDATE ups_lineup_violations SET voided=1, void_reason=?, voided_by=?, voided_at_utc=?
      WHERE season=? AND league_id=? AND fid=? AND week=? AND voided=0`
  ).bind(_s(reason) || null, _s(by) || null, now,
    Number(season), String(leagueId), String(fid), Number(week)).run();
  await recomputeLineupOffenses(env, { season, leagueId, fid });
  return { ok: true, voided: (r.meta && r.meta.changes) || 0 };
}

// Re-derive offense numbers from surviving weeks, oldest first. Exactly the
// reasoning in §T4.3a: excusing someone's 2nd violation must not leave their
// 3rd priced as a 3rd — that would be holding the excused week against them,
// which is the one thing an excuse is supposed to prevent.
export async function recomputeLineupOffenses(env, { season, leagueId, fid }) {
  const db = env && env.UPS_MFL_DB;
  if (!db) return [];
  const { results } = await db.prepare(
    `SELECT week FROM ups_lineup_violations
      WHERE season=? AND league_id=? AND fid=? AND voided=0
      ORDER BY week ASC`
  ).bind(Number(season), String(leagueId), String(fid)).all();
  const out = [];
  for (let i = 0; i < (results || []).length; i += 1) {
    const week = Number(results[i].week);
    const offenseNo = i + 1;
    await db.prepare(
      `UPDATE ups_lineup_violations SET offense_no=? WHERE season=? AND league_id=? AND fid=? AND week=?`
    ).bind(offenseNo, Number(season), String(leagueId), String(fid), week).run();
    out.push({ week, offense_no: offenseNo, rung: lineupLadderRung(offenseNo) });
  }
  return out;
}

export async function lineupStandings(env, { season, leagueId }) {
  const db = env && env.UPS_MFL_DB;
  const out = new Map();
  if (!db) return out;
  const { results } = await db.prepare(
    `SELECT fid, COUNT(*) AS n, MAX(needs_review) AS review
       FROM ups_lineup_violations
      WHERE season=? AND league_id=? AND voided=0
      GROUP BY fid`
  ).bind(Number(season), String(leagueId)).all();
  for (const r of (results || [])) {
    const n = Number(r.n || 0);
    out.set(_s(r.fid), { violations: n, rung: lineupLadderRung(n), needs_review: Number(r.review || 0) === 1 });
  }
  return out;
}

// ── the DM (§H) ─────────────────────────────────────────────────────────────

// §H's requirement, and the thing that makes this usable rather than noise:
// "possible lineup violation" and "courtesy heads-up" must not read the same.
export function composeLineupDm({ franchiseName, week, result, windowLabel, injuryAsOfUnix }) {
  const L = [];
  const wk = `Week ${week}`;
  if (result.verdict === "violation") {
    L.push(`🚨 **Possible lineup violation — ${wk}**`);
    L.push(`${windowLabel ? windowLabel + " · " : ""}${franchiseName}`);
    L.push("");
    for (const v of result.violations) L.push(`• ${v.detail}`);
    L.push("");
    L.push("_You can still fix this if the game hasn't kicked off._");
    if (result.violations.some((v) => v.reason === "missing_starter")) L.push("_An empty starting slot can be filled until the week's last kickoff._");
    L.push("_A player ruled out **inside** 24 hours of his kickoff is never a violation — this is flagging the ones you had a day's notice on (§G3)._");
  } else if (result.verdict === "advisory") {
    L.push(`⚠️ **Heads up — ${wk}** (not a violation)`);
    L.push(`${windowLabel ? windowLabel + " · " : ""}${franchiseName}`);
    L.push("");
    for (const a of result.advisories) L.push(`• ${a.detail}`);
    L.push("");
    L.push("_Late news, inside the 24-hour window. Nothing counts against you — you just might want to swap._");
  } else {
    L.push(`✅ **Lineup looks clean — ${wk}**`);
    if (windowLabel) L.push(windowLabel);
  }
  if (result.unknowns && result.unknowns.length) {
    L.push("");
    L.push(`_${result.unknowns.length} starter${result.unknowns.length === 1 ? "" : "s"} couldn't be checked (no kickoff or injury data). Not judged either way._`);
  }
  // When the injury data was last read (2026-10-25): lets an owner, and us,
  // see at a glance whether a flag is stale.
  const asOf = Number(injuryAsOfUnix) || 0;
  if (asOf) {
    L.push("");
    L.push(`_Injury report as of ${new Date(asOf * 1000).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" })} ET._`);
  }
  return L.join("\n");
}
