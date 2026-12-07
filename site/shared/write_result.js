/* What happened to an add, bid, drop, IR or taxi request (parity item 6, Keith 2026-12-06):
   "Replace raw errors with useful wording. Say what happened and what the owner can do next.
   Keep rule refusals, operational errors, and uncertain results distinct."

   read({ status, body }) answers one of:
     refused  the league or MFL said no; nothing changed
     failed   the request was never sent to MFL (sign-in, wrong team, switched off, couldn't check first)
     unsure   nobody can say; check MFL before trying again
   Used by the UPS 1.0 phone app and the desktop Front Office. UPS 2.0 has the same rules in
   apps/mobile2027/src/lib/format.js. */
(function (root) {
  "use strict";

  var UNSURE = "It may or may not have gone through. Check MFL before you try again.";
  var SIGNIN_EXPIRED = "Your sign-in expired. Sign in again.";
  var OTHER_TEAM = "That sign-in is for another team.";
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

  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  // A server sentence is shown only if it reads like one written for an owner.
  function ownerSentence(v) {
    var t = String(v == null || typeof v === "object" ? "" : v)
      .replace(/<\/?error>/gi, "").replace(/\s*\([^()]*league_context[^()]*\)/gi, "").trim();
    if (!t || t.length > 400 || t.indexOf(" ") < 0 || t === t.toUpperCase()) return "";
    if (/[{}<>_|\\]|https?:|\bHTTP\b|cookie|worker|exception|\bfailed:|\[\]|undefined|\bnull\b|payload|\bD1\b|league_context/i.test(t)) return "";
    // case matters here: "franchiseId" and "TypeError" are code, "your bid" and "did not" are English
    if (/[a-z]Id\b|[a-z]Error\b/.test(t)) return "";
    return t;
  }

  function read(r) {
    var st = (r && Number(r.status)) || 0;
    var b = r && r.body && typeof r.body === "object" ? r.body : null;
    var codes = b ? [b.error_code, b.code, b.error].filter(function (x) { return typeof x === "string" && x; }) : [];
    function has(list) { return codes.some(function (c) { return own(list, c); }); }
    function failed(reason, why) { return { kind: "failed", why: why || "", reason: reason }; }
    function unsure() { return { kind: "unsure", why: "", reason: "" }; }

    if (st === 401 || has({ MISSING_VIEWER_COOKIE: 1, unauthenticated: 1, session_expired: 1 })) return failed(SIGNIN_EXPIRED, "signin");
    if (has({ FRANCHISE_MISMATCH: 1, not_your_team: 1 }) || (st === 403 && b && /belongs to franchise/i.test(String(b.error || "")))) return failed(OTHER_TEAM, "team");
    for (var i = 0; i < codes.length; i++) if (own(NOT_SENT_WHY, codes[i])) return failed(NOT_SENT_WHY[codes[i]], codes[i]);
    if (!b) return st >= 400 && st < 500 ? failed("") : unsure();
    // a "success" status that doesn't say either way proves nothing
    if (st >= 200 && st < 300 && b.ok === undefined) return unsure();
    // "MFL rejected it" without any answer from MFL is a dropped connection, not a rejection
    if (has({ mfl_reject: 1 }) && b.mfl_status !== undefined && !(Number(b.mfl_status) > 0)) return unsure();
    if (st >= 500 && !has(KNOWN_NO)) return unsure();

    if (has({ MFL_WRITE_NOT_VERIFIED: 1 })) {
      return { kind: "refused", why: "", reason: /off-season/i.test(String(b.error || ""))
        ? "MFL didn’t make the change. MFL may be blocking taxi moves right now." : "MFL didn’t make the change." };
    }
    var details = b.error === "validation" && Array.isArray(b.details)
      ? b.details.map(function (x) { return ownerSentence(x && x.message); }).filter(Boolean).join(" ") : "";
    var mfl = typeof b.mfl_response === "string" ? b.mfl_response : "";
    var said = details || ownerSentence(b.message) || ownerSentence(b.error) || ownerSentence(mfl);
    if (has({ MFL_WRITE_REJECTED: 1 })) {
      said = ownerSentence(String(b.error || "").replace(/^MFL refused the \w+ action:\s*/i, "")) || ownerSentence(b.message) || "MFL refused it.";
    }
    return { kind: "refused", why: "", reason: said };
  }

  // Sent, answered OK, but MFL couldn't be read back to confirm it.
  function unconfirmed(body) {
    return !!(body && body.ok && (body.error_code === "MFL_WRITE_UNCONFIRMED" || body.verify_known === false));
  }

  // One line an owner can act on. `noun` is "drop", "add", "IR move", "taxi move".
  function say(noun, o) {
    if (!o || o.kind === "unsure") return "Couldn’t confirm the " + noun + ". " + UNSURE;
    var Noun = noun.charAt(0) === noun.charAt(0).toLowerCase() ? noun.charAt(0).toUpperCase() + noun.slice(1) : noun;
    if (o.kind === "failed") return Noun + " not sent to MFL. " + (o.reason || "Try again in a few minutes.");
    return Noun + " refused. Nothing changed on MFL. " + (o.reason || "No reason was given.");
  }

  var api = { UNSURE: UNSURE, SIGNIN_EXPIRED: SIGNIN_EXPIRED, ownerSentence: ownerSentence, read: read, unconfirmed: unconfirmed, say: say };
  root.UPS_WRITE_RESULT = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : this);
