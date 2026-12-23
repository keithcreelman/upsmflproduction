// COPY, do not edit: the released phone app's format.js at 6180ab9d, without its comments. Made by tests/live_phone_copy.check.mjs --write.
// source sha256 20e11d28275491f8f645b6a5af8e06fbfb47db1a3639dffa2474ce8387db0dcc
/* eslint-disable */
export default function install(self) {
const window = self, globalThis = self, module = undefined, require = undefined, UPS2027 = (self.UPS2027 = self.UPS2027 || {});
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.format = api; }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  function str(v) { return v == null ? "" : String(v).trim(); }
  function money(n) {
    var v = Math.round(Number(n));
    if (!isFinite(v)) return "";
    var sign = v < 0 ? "-" : "";
    var s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return sign + "$" + s;
  }
  function plain(s) {
    var t = String(s == null ? "" : s);
    if (t.indexOf("§") < 0 && !/league_context/i.test(t)) return t;
    return t
      .replace(/\s*\([^()]*league_context[^()]*\)/gi, "")
      .replace(/\s*\((?:canon\s+)?(?:§\s?[\w.]+(?:\/§?\s?[\w.]+)*[\s,;]*)+\)/gi, "")
      .replace(/\((?:canon\s+)?§\s?[\w.\/§]+\s*[:,—–-]\s*/gi, "(")
      .replace(/(?:\bcanon\s+)?§\s?[\w.]+(?:\/§?\s?[\w.]+)*\s*[:,—–-]?\s*/gi, "")
      .replace(/\(\s*\)/g, "").replace(/[ \t]{2,}/g, " ").replace(/\s+([.,;:)])/g, "$1").trim();
  }
  function esc(s) {
    return plain(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function flipName(n) {
    var s = str(n);
    var i = s.indexOf(",");
    if (i < 1) return s;
    var last = s.slice(0, i).trim(), first = s.slice(i + 1).trim();
    return first ? first + " " + last : last;
  }
  var POS_GROUP = { QB: "QB", RB: "RB", WR: "WR", TE: "TE", PK: "PK", PN: "PN", DE: "DL", DT: "DL", DL: "DL", LB: "LB", CB: "DB", S: "DB", DB: "DB" };
  var POS_ORDER = ["QB", "RB", "WR", "TE", "PK", "PN", "DL", "LB", "DB"];
  function posGroup(p) { var k = str(p).toUpperCase(); return POS_GROUP[k] || k || "?"; }
  function etStamp(iso) {
    var t = Date.parse(iso);
    if (!isFinite(t)) return "";
    try {
      var parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" }).formatToParts(new Date(t));
      var m = {}; parts.forEach(function (p) { m[p.type] = p.value; });
      return m.weekday + " " + m.hour + ":" + m.minute + " " + (m.dayPeriod || "") + " ET";
    } catch (e) { return ""; }
  }
  function ageText(ms, now) {
    var d = (now == null ? Date.now() : now) - Number(ms);
    if (!isFinite(d)) return "";
    if (d < 60000) return "just now";
    var m = Math.floor(d / 60000); if (m < 60) return m + " min ago";
    var h = Math.floor(m / 60); return h < 48 ? h + " hr ago" : Math.floor(h / 24) + " days ago";
  }
  function noLeague(S) {
    return S && S.load && S.load.core === "error" ? '<div class="card hl"><div class="big2"><b>Couldn’t load the league.</b></div><button class="btn pri blk" data-act="retry">Try again</button></div>'
      : '<div class="ex pad">Loading the league…</div>';
  }
  function etRecorded(iso) {
    var t = Date.parse(iso);
    if (!isFinite(t)) return "";
    try {
      var parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).formatToParts(new Date(t));
      var m = {}; parts.forEach(function (p) { m[p.type] = p.value; });
      return m.weekday + " " + m.month + " " + m.day + ", " + m.year + ", " + m.hour + ":" + m.minute + " " + (m.dayPeriod || "") + " ET";
    } catch (e) { return ""; }
  }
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
  function etKickoff(unix) {
    var n = Number(unix);
    if (!isFinite(n) || n <= 0) return "";
    try {
      var parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" }).formatToParts(new Date(n * 1000));
      var m = {}; parts.forEach(function (p) { m[p.type] = p.value; });
      return m.weekday + " " + m.hour + ":" + m.minute + " " + (m.dayPeriod || "");
    } catch (e) { return ""; }
  }
  function oppShort(g) { return (g && g.isHome ? "v " : "@ ") + commonCode(g && g.opp); }
  function kickShort(unix) { var t = etKickoff(unix); return t ? t.replace(":00 ", " ") + " ET" : ""; }
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function dateLabel(ymd) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof ymd === "string" ? ymd : "");
    if (!m) return "";
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    var last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    if (mo < 1 || mo > 12 || d < 1 || d > last) return "";
    return MONTHS[mo - 1] + " " + d + ", " + y;
  }
  var COMMON = { GBP: "GB", KCC: "KC", LVR: "LV", NEP: "NE", NOS: "NO", SFO: "SF", TBB: "TB", JAC: "JAX", WSH: "WAS" };
  function commonCode(code) {
    var c = String(code == null ? "" : code).trim().toUpperCase();
    return COMMON[c] || c;
  }
  var SMALLW = { of: 1, the: 1, a: 1, an: 1, and: 1, "in": 1, on: 1, at: 1, to: 1, vs: 1 };
  function divName(n) {
    n = String(n == null ? "" : n).trim();
    if (!n || n !== n.toUpperCase()) return n;
    return n.toLowerCase().split(/\s+/).map(function (w, i) { return i && SMALLW[w] ? w : w.charAt(0).toUpperCase() + w.slice(1); }).join(" ");
  }
  var SIGNIN_STEPS = ["Open MFL on your phone and log in.", "Tap “Switch to App View.”", "Tap the gear on Home.", "Tap “Open UPS 2.0 (Beta).”"];
  var SIGNIN_HOW = "Open MFL on your phone and log in, tap “Switch to App View,” tap the gear on Home, then “Open UPS 2.0 (Beta).”";
  var SIGNIN_EXPIRED = "Your sign-in expired. Sign in again.";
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
  var KNOWN_NO = { mfl_reject: 1, mfl_rejected: 1, MFL_WRITE_REJECTED: 1, MFL_WRITE_NOT_VERIFIED: 1, verify_mismatch: 1 };
  function ownerSentence(v) {
    var t = String(v == null || typeof v === "object" ? "" : v).replace(/<\/?error>/gi, "").replace(/\s*\([^()]*league_context[^()]*\)/gi, "").trim();
    if (!t || t.length > 400 || t.indexOf(" ") < 0 || t === t.toUpperCase()) return "";
    if (/[{}<>_|\\]|https?:|\bHTTP\b|cookie|worker|exception|\bfailed:|\[\]|undefined|\bnull\b|payload|\bD1\b|league_context/i.test(t)) return "";
    return /[a-z]Id\b|[a-z]Error\b/.test(t) ? "" : t;
  }
  function writeOutcome(r) {
    var st = (r && Number(r.status)) || 0, b = r && r.body && typeof r.body === "object" ? r.body : null;
    var codes = b ? [b.error_code, b.code, b.error].filter(function (x) { return typeof x === "string" && x; }) : [];
    function has(list) { return codes.some(function (c) { return Object.prototype.hasOwnProperty.call(list, c); }); }
    function failed(reason) { return { kind: "failed", reason: reason }; }
    if (st === 401 || has({ MISSING_VIEWER_COOKIE: 1, unauthenticated: 1, session_expired: 1 })) return failed(SIGNIN_EXPIRED);
    if (has({ FRANCHISE_MISMATCH: 1, not_your_team: 1 }) || (st === 403 && b && /belongs to franchise/i.test(String(b.error || "")))) return failed("That sign-in is for another team.");
    for (var i = 0; i < codes.length; i++) if (Object.prototype.hasOwnProperty.call(NOT_SENT_WHY, codes[i])) return failed(NOT_SENT_WHY[codes[i]]);
    if (!b) return st >= 400 && st < 500 ? failed("") : { kind: "unsure", reason: "" };
    if (st >= 200 && st < 300 && b.ok === undefined) return { kind: "unsure", reason: "" };
    if (has({ mfl_reject: 1 }) && b.mfl_status !== undefined && !(Number(b.mfl_status) > 0)) return { kind: "unsure", reason: "" };
    if (st >= 500 && !has(KNOWN_NO)) return { kind: "unsure", reason: "" };
    if (has({ MFL_WRITE_NOT_VERIFIED: 1 })) return { kind: "refused", reason: /off-season/i.test(String(b.error || "")) ? "MFL didn’t make the change. MFL may be blocking taxi moves right now." : "MFL didn’t make the change." };
    var details = b.error === "validation" && Array.isArray(b.details) ? b.details.map(function (x) { return ownerSentence(x && x.message); }).filter(Boolean).join(" ") : "";
    var mfl = typeof b.mfl_response === "string" ? b.mfl_response : "";
    var said = details || ownerSentence(b.message) || ownerSentence(b.error) || ownerSentence(mfl);
    if (has({ MFL_WRITE_REJECTED: 1 })) said = ownerSentence(String(b.error || "").replace(/^MFL refused the \w+ action:\s*/i, "")) || ownerSentence(b.message) || "MFL refused it.";
    return { kind: "refused", reason: said };
  }
  var VIEW_ONLY = false;
  function setViewOnly(v) { VIEW_ONLY = !!v; }
  function signIn(what) { return VIEW_ONLY ? "<b>View only: this review copy can’t change anything.</b>" : "<b>Sign in to " + esc(what) + '.</b> <button class="link" data-act="about">How</button>'; }
  return { signIn: signIn, setViewOnly: setViewOnly, SIGNIN_STEPS: SIGNIN_STEPS, SIGNIN_HOW: SIGNIN_HOW, SIGNIN_EXPIRED: SIGNIN_EXPIRED, UNSURE: UNSURE, ownerSentence: ownerSentence, writeOutcome: writeOutcome, divName: divName, str: str, money: money, esc: esc, plain: plain, flipName: flipName, posGroup: posGroup, POS_ORDER: POS_ORDER, etStamp: etStamp, ageText: ageText, noLeague: noLeague, etRecorded: etRecorded, etRange: etRange, etKickoff: etKickoff, oppShort: oppShort, kickShort: kickShort, dateLabel: dateLabel, commonCode: commonCode };
});
}
