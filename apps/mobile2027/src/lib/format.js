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
  var SIGNIN_HOW = "Open your league’s MFL home page on this phone, signed in to MFL, and tap the UPS 2.0 link. This phone then stays signed in.";
  var SIGNIN_EXPIRED = "Your sign-in expired. Sign in again.";
  // #1572 review: on a view-only copy (config writes: false) every sign-in prompt says the copy can't change anything (app.js sets it once at start)
  var VIEW_ONLY = false;
  function setViewOnly(v) { VIEW_ONLY = !!v; }
  function signIn(what) { return VIEW_ONLY ? "<b>View only: this review copy can’t change anything.</b>" : "<b>Sign in to " + esc(what) + '.</b> <button class="link" data-act="about">How</button>'; }
  return { signIn: signIn, setViewOnly: setViewOnly, SIGNIN_HOW: SIGNIN_HOW, SIGNIN_EXPIRED: SIGNIN_EXPIRED, divName: divName, str: str, money: money, esc: esc, plain: plain, flipName: flipName, posGroup: posGroup, POS_ORDER: POS_ORDER, etStamp: etStamp, ageText: ageText, noLeague: noLeague, etRecorded: etRecorded, etRange: etRange, etKickoff: etKickoff, oppShort: oppShort, kickShort: kickShort, dateLabel: dateLabel, commonCode: commonCode };
});
