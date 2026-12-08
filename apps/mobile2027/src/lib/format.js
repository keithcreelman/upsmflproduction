/* UPS 2027 Preview 0: small display helpers. Plain script (browser) and CommonJS (tests).
   Nothing here touches the network or storage. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.format = api; }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function str(v) { return v == null ? "" : String(v).trim(); }

  // Whole dollars with a thousands separator. Never called with an unknown value:
  // callers show "Not available" / "Not recorded" instead of a made-up $0.
  function money(n) {
    var v = Math.round(Number(n));
    if (!isFinite(v)) return "";
    var sign = v < 0 ? "-" : "";
    var s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return sign + "$" + s;
  }

  // Keith 2026-11-26: "Get rid of the B3 nonsense across the entire app." No owner-facing text carries a rulebook reference: the worker's
  // messages and reasons ("Player placed on IR in MFL (§B3: 50% cap relief …)", "… final year (§D2).", "(league_context_v1.md §A3)") are shown
  // without them. Every piece of text the app draws goes through esc(), so it is done once, here.
  function plain(s) {
    var t = String(s == null ? "" : s);
    if (t.indexOf("§") < 0 && !/league_context/i.test(t)) return t;   // anything without a reference is left exactly as it is
    return t
      .replace(/\s*\([^()]*league_context[^()]*\)/gi, "")                                  // "(league_context_v1.md §A3)"
      .replace(/\s*\((?:canon\s+)?(?:§\s?[\w.]+(?:\/§?\s?[\w.]+)*[\s,;]*)+\)/gi, "")       // "(§D2)", "(canon §B2/§D2)", "(§D1, §D2)"
      .replace(/\((?:canon\s+)?§\s?[\w.\/§]+\s*[:,—–-]\s*/gi, "(")                           // "(§B3: 50% cap relief" -> "(50% cap relief"
      .replace(/(?:\bcanon\s+)?§\s?[\w.]+(?:\/§?\s?[\w.]+)*\s*[:,—–-]?\s*/gi, "")            // any other "§X" or "canon §X"
      .replace(/\(\s*\)/g, "").replace(/[ \t]{2,}/g, " ").replace(/\s+([.,;:)])/g, "$1").trim();
  }
  function esc(s) {
    return plain(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // MFL writes "Last, First". "Smith-Njigba, Jaxon" -> "Jaxon Smith-Njigba". Anything else is left alone.
  function flipName(n) {
    var s = str(n);
    var i = s.indexOf(",");
    if (i < 1) return s;
    var last = s.slice(0, i).trim(), first = s.slice(i + 1).trim();
    return first ? first + " " + last : last;
  }

  // MFL's IDP positions are DE/DT/CB/S; UPS lineups and the approved screens group them as DL and DB.
  var POS_GROUP = { QB: "QB", RB: "RB", WR: "WR", TE: "TE", PK: "PK", PN: "PN", DE: "DL", DT: "DL", DL: "DL", LB: "LB", CB: "DB", S: "DB", DB: "DB" };
  var POS_ORDER = ["QB", "RB", "WR", "TE", "PK", "PN", "DL", "LB", "DB"];
  function posGroup(p) { var k = str(p).toUpperCase(); return POS_GROUP[k] || k || "?"; }

  // "Fri 10:03 PM ET" in the league's time zone, or "" if the time cannot be read.
  function etStamp(iso) {
    var t = Date.parse(iso);
    if (!isFinite(t)) return "";
    try {
      var parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" }).formatToParts(new Date(t));
      var m = {}; parts.forEach(function (p) { m[p.type] = p.value; });
      return m.weekday + " " + m.hour + ":" + m.minute + " " + (m.dayPeriod || "") + " ET";
    } catch (e) { return ""; }
  }

  // Site review C-18: how old the data on screen is, in words: "just now", "4 min ago", "2 hr ago", "3 days ago" ("" if the time can't be read)
  function ageText(ms, now) {
    var d = (now == null ? Date.now() : now) - Number(ms);
    if (!isFinite(d)) return "";
    if (d < 60000) return "just now";
    var m = Math.floor(d / 60000); if (m < 60) return m + " min ago";
    var h = Math.floor(m / 60); return h < 48 ? h + " hr ago" : Math.floor(h / 24) + " days ago";
  }
  // Site review C-24: what a screen that needs the league shows without it: Loading, or, once the read has failed, the error with Try again
  // (never an endless "Loading…" after MFL or the worker didn't answer)
  function noLeague(S) {
    return S && S.load && S.load.core === "error" ? '<div class="card hl"><div class="big2"><b>Couldn’t load the league.</b></div><button class="btn pri blk" data-act="retry">Try again</button></div>'
      : '<div class="ex pad">Loading the league…</div>';
  }

  // "Sun Nov 22, 2026, 10:22 AM ET" in the league's time zone: when the recorded snapshot was taken. "" if the time cannot be read.
  function etRecorded(iso) {
    var t = Date.parse(iso);
    if (!isFinite(t)) return "";
    try {
      var parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).formatToParts(new Date(t));
      var m = {}; parts.forEach(function (p) { m[p.type] = p.value; });
      return m.weekday + " " + m.month + " " + m.day + ", " + m.year + ", " + m.hour + ":" + m.minute + " " + (m.dayPeriod || "") + " ET";
    } catch (e) { return ""; }
  }

  // R7: a capture window in the league's time zone, "10:11–10:14 PM ET" ("Sun 10:13–10:14 PM ET" with the weekday), or "" if either time cannot be read.
  function etRange(fromIso, toIso, weekday) {
    var a = Date.parse(fromIso), b = Date.parse(toIso);
    if (!isFinite(a) || !isFinite(b)) return "";
    try {
      var fmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" });
      var pa = {}, pb = {};
      fmt.formatToParts(new Date(Math.min(a, b))).forEach(function (p) { pa[p.type] = p.value; });
      fmt.formatToParts(new Date(Math.max(a, b))).forEach(function (p) { pb[p.type] = p.value; });
      var x = pa.hour + ":" + pa.minute, y = pb.hour + ":" + pb.minute, d = weekday ? pa.weekday + " " : "";
      if (x === y && pa.dayPeriod === pb.dayPeriod) return d + x + " " + (pa.dayPeriod || "") + " ET";
      return d + x + (pa.dayPeriod !== pb.dayPeriod ? " " + (pa.dayPeriod || "") : "") + "–" + y + " " + (pb.dayPeriod || "") + " ET";
    } catch (e) { return ""; }
  }

  // "Sun 1:00 PM" in the league's time zone, from a Unix time in seconds, or "" if it cannot be read.
  function etKickoff(unix) {
    var n = Number(unix);
    if (!isFinite(n) || n <= 0) return "";
    try {
      var parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" }).formatToParts(new Date(n * 1000));
      var m = {}; parts.forEach(function (p) { m[p.type] = p.value; });
      return m.weekday + " " + m.hour + ":" + m.minute + " " + (m.dayPeriod || "");
    } catch (e) { return ""; }
  }

  // Parity item 6: ONE way to write a game on Market and Lineup: "v SF" / "@ KC" (the common code), then "Sun 1 PM ET" (":00" dropped).
  function oppShort(g) { return (g && g.isHome ? "v " : "@ ") + commonCode(g && g.opp); }
  function kickShort(unix) { var t = etKickoff(unix); return t ? t.replace(":00 ", " ") + " ET" : ""; }

  // "2025-10-04" (a calendar date already in Eastern Time) -> "Oct 4, 2025", or "" when it is not a real date. No time zone is applied here:
  // the date is written out exactly as given, so it can never shift by a day.
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function dateLabel(ymd) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof ymd === "string" ? ymd : "");
    if (!m) return "";
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    var last = new Date(Date.UTC(y, mo, 0)).getUTCDate();   // days in that month (UTC, so the zone cannot matter)
    if (mo < 1 || mo > 12 || d < 1 || d > last) return "";
    return MONTHS[mo - 1] + " " + d + ", " + y;
  }

  // The common NFL abbreviation (KC, GB, SF), not MFL's spelling (KCC, GBP, SFO).
  var COMMON = { GBP: "GB", KCC: "KC", LVR: "LV", NEP: "NE", NOS: "NO", SFO: "SF", TBB: "TB", JAC: "JAX", WSH: "WAS" };
  function commonCode(code) {
    var c = String(code == null ? "" : code).trim().toUpperCase();
    return COMMON[c] || c;
  }

  // A division name as words: MFL keeps some in capitals ("LEGION OF BOOM" -> "Legion of Boom"); a name already in mixed case is left as typed.
  var SMALLW = { of: 1, the: 1, a: 1, an: 1, and: 1, "in": 1, on: 1, at: 1, to: 1, vs: 1 };
  function divName(n) {
    n = String(n == null ? "" : n).trim();
    if (!n || n !== n.toUpperCase()) return n;
    return n.toLowerCase().split(/\s+/).map(function (w, i) { return i && SMALLW[w] ? w : w.charAt(0).toUpperCase() + w.slice(1); }).join(" ");
  }
  // Keith 2026-11-29 ("Fix #1"): ONE sign-in prompt everywhere: "Sign in to <what>." and How, which opens About › Account (the one place
  // that says how to sign in, who is signed in, and Sign out). `what` is plain text.
  // Keith 2026-12-06 (roadmap item 4): the sign-in path stays 1.0 -> its link. These names are the ones on screen: the button 1.0's footer puts on MFL's
  // league pages, and the one in 1.0's settings (the gear on Home). MFL's home page has no 2.0 link of its own.
  // Keith 2026-12-08 (fix #5): "open MFL on your phone → Switch to App View → gear → Open UPS 2.0 (Beta)". The sign-in is kept by the browser it was
  // done in, so nothing here says the phone stays signed in.
  var SIGNIN_STEPS = ["Open MFL on your phone and log in.", "Tap “Switch to App View.”", "Tap the gear on Home.", "Tap “Open UPS 2.0 (Beta).”"];
  var SIGNIN_HOW = "Open MFL on your phone and log in, tap “Switch to App View,” tap the gear on Home, then “Open UPS 2.0 (Beta).”";
  var SIGNIN_EXPIRED = "Your sign-in expired. Sign in again.";
  // Item 6 (Keith 2026-12-06): "Say what happened and what the owner can do next. Keep rule refusals, operational errors, and uncertain results
  // distinct." A change the server did not accept is one of three things, and they are never worded alike:
  //   refused  a league or MFL rule said no. Nothing changed.
  //   failed   it couldn't be checked or attempted. Nothing was sent to MFL.
  //   unsure   it may or may not have happened. Never "nothing changed", never "try again" without looking first.
  var UNSURE = "It may or may not have gone through. Check MFL before you try again.";
  var NOT_SENT_WHY = {
    waivers_inapp_disabled: "This is switched off in the app right now. Use MFL.",
    temporarily_disabled: "This is switched off for now. Use MFL.",
    identity_unavailable: "Couldn’t check your sign-in with MFL. Try again in a few minutes.",
    season_unresolved: "Couldn’t read the season from MFL. Try again in a few minutes.",
    roster_unverified: "Couldn’t read your roster from MFL. Try again in a few minutes.",
    IR_ELIGIBILITY_UNKNOWN: "Couldn’t read MFL’s injury report, so IR couldn’t be checked. Try again in a few minutes.",
    TAXI_HISTORY_UNREADABLE: "Couldn’t read his call-up history. Try again in a few minutes."
  };
  // the only server failures that say for certain what happened on MFL
  var KNOWN_NO = { mfl_reject: 1, mfl_rejected: 1, MFL_WRITE_REJECTED: 1, MFL_WRITE_NOT_VERIFIED: 1, verify_mismatch: 1 };
  // a server or MFL sentence an owner can read: no codes, file names, field names, markup or program errors
  function ownerSentence(v) {
    var t = String(v == null || typeof v === "object" ? "" : v).replace(/<\/?error>/gi, "").replace(/\s*\([^()]*league_context[^()]*\)/gi, "").trim();
    if (!t || t.length > 400 || t.indexOf(" ") < 0 || t === t.toUpperCase()) return "";
    if (/[{}<>_|\\]|https?:|\bHTTP\b|cookie|worker|exception|\bfailed:|\[\]|undefined|\bnull\b|payload|\bD1\b|league_context/i.test(t)) return "";
    return /[a-z]Id\b|[a-z]Error\b/.test(t) ? "" : t;   // case matters: "franchiseId" is code, "your bid" is English
  }
  // r: { status, body } of an answer that was not a success. Returns { kind: "refused" | "failed" | "unsure", reason }.
  function writeOutcome(r) {
    var st = (r && Number(r.status)) || 0, b = r && r.body && typeof r.body === "object" ? r.body : null;
    var codes = b ? [b.error_code, b.code, b.error].filter(function (x) { return typeof x === "string" && x; }) : [];
    function has(list) { return codes.some(function (c) { return Object.prototype.hasOwnProperty.call(list, c); }); }
    function failed(reason) { return { kind: "failed", reason: reason }; }
    if (st === 401 || has({ MISSING_VIEWER_COOKIE: 1, unauthenticated: 1, session_expired: 1 })) return failed(SIGNIN_EXPIRED);
    if (has({ FRANCHISE_MISMATCH: 1, not_your_team: 1 }) || (st === 403 && b && /belongs to franchise/i.test(String(b.error || "")))) return failed("That sign-in is for another team.");
    for (var i = 0; i < codes.length; i++) if (Object.prototype.hasOwnProperty.call(NOT_SENT_WHY, codes[i])) return failed(NOT_SENT_WHY[codes[i]]);
    if (!b) return st >= 400 && st < 500 ? failed("") : { kind: "unsure", reason: "" };
    if (st >= 200 && st < 300 && b.ok === undefined) return { kind: "unsure", reason: "" };   // a "success" that doesn't say either way
    // "MFL rejected it" without any answer from MFL is a dropped connection, not a rejection
    if (has({ mfl_reject: 1 }) && b.mfl_status !== undefined && !(Number(b.mfl_status) > 0)) return { kind: "unsure", reason: "" };
    if (st >= 500 && !has(KNOWN_NO)) return { kind: "unsure", reason: "" };
    if (has({ MFL_WRITE_NOT_VERIFIED: 1 })) return { kind: "refused", reason: /off-season/i.test(String(b.error || "")) ? "MFL didn’t make the change. MFL may be blocking taxi moves right now." : "MFL didn’t make the change." };
    var details = b.error === "validation" && Array.isArray(b.details) ? b.details.map(function (x) { return ownerSentence(x && x.message); }).filter(Boolean).join(" ") : "";
    var mfl = typeof b.mfl_response === "string" ? b.mfl_response : "";
    var said = details || ownerSentence(b.message) || ownerSentence(b.error) || ownerSentence(mfl);
    if (has({ MFL_WRITE_REJECTED: 1 })) said = ownerSentence(String(b.error || "").replace(/^MFL refused the \w+ action:\s*/i, "")) || ownerSentence(b.message) || "MFL refused it.";
    return { kind: "refused", reason: said };
  }
  // #1572 review: on a view-only copy (config writes: false) every sign-in prompt says the copy can't change anything (app.js sets it once at start)
  var VIEW_ONLY = false;
  function setViewOnly(v) { VIEW_ONLY = !!v; }
  function signIn(what) { return VIEW_ONLY ? "<b>View only: this review copy can’t change anything.</b>" : "<b>Sign in to " + esc(what) + '.</b> <button class="link" data-act="about">How</button>'; }
  // Report a Bug (Keith 2026-12-08: "let's give them a manual option"). The owner copies the text; the app sends nothing.
  // Anything that looks like a sign-in value, an address or an email is cut from the lines the app adds.
  function scrub(s) {
    return String(s || "").replace(/https?:\/\/\S+/gi, "[link]").replace(/\b(MFL_USER_ID|MFL_PW_SEQ|APIKEY|token|Bearer)(\s*[=:]\s*|\s+)[^\s&;,]+/gi, "$1 [removed]")
      .replace(/[^\s@]+@[^\s@]+\.[a-z]{2,}/gi, "[email]").replace(/(?=[A-Za-z0-9+\/=_%-]*\d)[A-Za-z0-9+\/=_%-]{24,}/g, "[removed]").slice(0, 240);
  }
  function bugLines(d) {
    var p = d.problem;
    return ["Team: " + (d.team || "Not signed in"), "Screen: " + (d.screen || "Unknown"), "Week: " + (d.week || "–"), "When: " + (d.when || ""),
      "Phone: " + (d.phone || "not known"), "App version: " + (d.build || ""),
      "Last problem: " + (p ? [p.at, scrub(p.title), scrub(p.reason || p.text)].filter(Boolean).join(" · ") : "none seen since the app opened")]
      .concat(d.data ? ["League data: " + d.data] : []);
  }
  function bugReport(note, d) {
    return ["UPS 2.0 bug report", "What happened: " + (String(note || "").trim() || "(not filled in)")].concat(bugLines(d)).join("\n");
  }
  return { scrub: scrub, bugLines: bugLines, bugReport: bugReport, signIn: signIn, setViewOnly: setViewOnly, SIGNIN_STEPS: SIGNIN_STEPS, SIGNIN_HOW: SIGNIN_HOW, SIGNIN_EXPIRED: SIGNIN_EXPIRED, UNSURE: UNSURE, ownerSentence: ownerSentence, writeOutcome: writeOutcome, divName: divName, str: str, money: money, esc: esc, plain: plain, flipName: flipName, posGroup: posGroup, POS_ORDER: POS_ORDER, etStamp: etStamp, ageText: ageText, noLeague: noLeague, etRecorded: etRecorded, etRange: etRange, etKickoff: etKickoff, oppShort: oppShort, kickShort: kickShort, dateLabel: dateLabel, commonCode: commonCode };
});
