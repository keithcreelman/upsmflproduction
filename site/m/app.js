/* UPS Mobile — app shell + data layer.
   Mirrors site/team_operations/team_operations.js fetch + cap patterns
   exactly so mobile and desktop produce the same numbers from the same
   MFL exports. CTA parity rule (memory: feedback_cta_parity_and_canonical_rules).
*/
(function () {
  "use strict";

  // ---------- Constants ----------
  // Single source of truth for the running build. MUST match version.json.build
  // and the ?v= cache-buster in index.html — bump all three together on each
  // ship. The boot-time checkForUpdate() compares this to the DEPLOYED
  // version.json and surfaces a reload banner when a stale cache is detected.
  var BUILD = "2026.12.07.6";
  var WORKER_BASE_DEFAULT = "https://upsmflproduction.keith-creelman.workers.dev";
  var LEAGUE_ID_DEFAULT = "74598";

  function workerBase() {
    var override = (window.UPS_MOBILE_API_BASE || window.UPS_TEAMOPS_API_BASE || "").trim();
    return (override || WORKER_BASE_DEFAULT).replace(/\/+$/, "");
  }
  function workerUrl(p) { return workerBase() + p; }

  // ---------- Helpers (mirror team_operations.js:19-43) ----------
  function safeStr(v) { return v == null ? "" : String(v).trim(); }
  function safeInt(v, dflt) {
    var n = parseInt(v, 10);
    return isFinite(n) ? n : (dflt == null ? 0 : dflt);
  }
  function pad4(v) {
    var d = String(v || "").replace(/\D/g, "");
    return d ? d.padStart(4, "0").slice(-4) : "";
  }
  function escapeHtml(v) {
    return safeStr(v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  // ── decodeEntities — ONLY for text the upstream news feed already encoded ──
  // Ported verbatim from site/team_operations/team_operations.js:84 (the
  // desktop Player News surface) when mobile's player sheet grew a News tab.
  // Same feed, same bug, so deliberately the same code rather than a second
  // dialect of it.
  //
  // The /api/player-news aggregator hands us HTML-entity-encoded prose (ESPN
  // article bodies and Sleeper notes arrive as "&#39;", "&quot;", "&amp;").
  // escapeHtml() re-encodes the ampersand first, so "&#39;" became "&amp;#39;"
  // and the browser painted the literal characters &#39; on screen:
  //   Todd Monken calls debate &#39;really silly&#39;
  // The fix is to decode ONCE, then escape. escapeHtml still runs last, so a
  // literal <script> in the feed decodes to <script> and is escaped right back
  // to &lt;script&gt; — inert.
  //
  // SECURITY: this decodes with a plain regex over an explicit ALLOWLIST and
  // never touches the DOM. Decoding via innerHTML / a detached element /
  // DOMParser parses markup, which would let a feed carrying
  // <img src=x onerror=...> turn a display fix into an injection vector on a
  // surface that renders untrusted third-party text. Nothing below builds or
  // parses a node.
  //
  // Unknown or malformed tokens ("&notanentity;", "&#999999999;") are returned
  // EXACTLY as they arrived — never dropped, never guessed at.
  // NOTE for the next editor: this literal is module-level and carries /g.
  // That is safe HERE because String.prototype.replace resets lastIndex on
  // every call — but .test()/.exec() on a /g regex do NOT, and would return
  // alternating results across calls. Use it only with .replace().
  var ENTITY_TOKEN_RE = /&(#[0-9]{1,10}|#[xX][0-9a-fA-F]{1,8}|lt|gt|quot|apos|amp);/g;
  function decodeEntities(v) {
    var s = safeStr(v);
    if (!s || s.indexOf("&") === -1) return s;
    // ONE pass, and `amp` is deliberately the LAST alternative. Order is
    // load-bearing: a decoder that resolves &amp; before the others (or that
    // chains sequential .replace() calls with &amp; anywhere but last) turns
    // "&amp;lt;" into "&lt;" and then into "<" — double-decoding, which is
    // exactly how an escaped tag climbs back out of its escaping. String
    // .replace() never re-scans the text a replacement produced, so this single
    // pass cannot double-decode: "&amp;#39;" yields the literal text "&#39;".
    return s.replace(ENTITY_TOKEN_RE, function (whole, token) {
      if (token.charAt(0) === "#") {
        var isHex = token.charAt(1) === "x" || token.charAt(1) === "X";
        var cp = parseInt(isHex ? token.slice(2) : token.slice(1), isHex ? 16 : 10);
        // Reject anything that is not a real, lone code point: NaN, zero,
        // beyond Unicode's ceiling, or a surrogate half.
        if (!isFinite(cp) || cp <= 0 || cp > 0x10FFFF || (cp >= 0xD800 && cp <= 0xDFFF)) return whole;
        try { return String.fromCodePoint(cp); } catch (e) { return whole; }
      }
      if (token === "lt") return "<";
      if (token === "gt") return ">";
      if (token === "quot") return '"';
      if (token === "apos") return "'";
      if (token === "amp") return "&";
      return whole;
    });
  }

  // Is this a URL we are willing to put in an href?
  //
  // escapeHtml() encodes & < > " ' — it does NOT neutralise a URL SCHEME, so
  // escaping alone lets `javascript:...` through as a clickable, same-origin
  // script link. The news feed is genuinely third-party and partly
  // user-submitted (the worker aggregates six upstreams including reddit's
  // /r/nfl/new.json), and the item url is passed along unvalidated, so the
  // scheme has to be checked at the sink. http/https only; anything else
  // renders as plain text instead of a link. Protocol-relative "//host" is
  // deliberately NOT allowed — it inherits the page's scheme and reads as a
  // path to a careless reader.
  function safeHttpUrl(v) {
    // .trim() matches the desktop copy exactly. It is safe BEFORE an anchored
    // test, not after: " javascript:x" trims to "javascript:x", which still
    // fails ^https?:// and still renders as no link. Without the trim a
    // legitimate url with stray feed whitespace would silently lose its link.
    var s = safeStr(v).trim();
    return /^https?:\/\//i.test(s) ? s : "";
  }

  // Whole-K rounding here silently ate real money on the cap hero card: a
  // team at $279,500 (a $1,000 IR player contributing its rounded-DOWN half
  // salary — see front_office_cap.js) displayed as "$280K", $500 too high,
  // even after computeCapMath itself was fixed (PR #901) to stop rounding
  // the underlying total. The bug had moved from computation to display.
  // One decimal place whenever the value isn't a clean multiple of $1K —
  // same rule already proven correct for the Discord drop-penalty messages
  // (worker/src/lib/waiver_run_post.js fmtK) — fixes it without truncating
  // at some upper magnitude the way fmtUsdPrecise does. Individual player
  // salaries are always set in whole $1K per canon, so this only ever
  // surfaces on aggregates (cap totals, adjustments, penalties) — nowhere
  // does a normal salary chip start showing decimals.
  function fmtUsd(n) {
    var x = Number(n || 0);
    if (!isFinite(x)) return "$0";
    var neg = x < 0;
    var abs = Math.abs(x);
    var out;
    if (abs >= 1000) {
      var k = abs / 1000;
      out = "$" + (Number.isInteger(k) ? k : Math.round(k * 10) / 10) + "K";
    } else {
      out = "$" + Math.round(abs);
    }
    // Sign leads the whole string ("-$20.5K"), not stuck between the $ and
    // the number ("$-20.5K") — a pre-existing bug in the old whole-K path
    // too (Math.round(-20500/1000) = -20 -> "$-20K"), just never noticed
    // because capRoom rarely if ever posted as a fraction until this fix.
    return neg ? "-" + out : out;
  }
  // Rookie salary derivation — verbatim from league_context_v1.md §A1.4.
  // Returns the per-year salary for a given UPS draft pick. Flat across
  // all 3 contract years; option-year salary for 1st-rounders is computed
  // separately (Y3 + $5K per §C6).
  //
  // §A1.4 table:
  //   1.01           → $15K
  //   1.02 – 1.12    → decrements by $1K per slot, floor $5K
  //                    (1.02 = $14K, 1.03 = $13K, ..., 1.11 = $5K, 1.12 = $5K)
  //   2.01 – 2.12    → $5K  (TCV $15K)
  //   3.01 – 5.12    → $2K  (TCV $6K)
  //   6.01 – 6.12    → $1K  (TCV $3K, IDP only)
  function rookieSalaryForPick(round, pick) {
    var r = parseInt(round, 10);
    var p = parseInt(pick, 10);
    if (!isFinite(r) || !isFinite(p) || r < 1 || p < 1) return 0;
    if (r === 1) {
      // 1.01 = $15K; each subsequent slot drops $1K; floor at $5K.
      var sal = 15000 - (p - 1) * 1000;
      return Math.max(5000, sal);
    }
    if (r === 2) return 5000;
    if (r >= 3 && r <= 5) return 2000;
    if (r === 6) return 1000;
    return 0;
  }

  // Parse a roster row's `drafted` field. MFL stores UPS draft slot for
  // players the franchise selected directly ("R.PP (YYYY)"), trade
  // origination ("Trade (YYYY)"), or FA acquisition ("FA (YYYY)").
  // Returns { round, pick, year } when parseable as a direct pick,
  // { tradeYear } for trade-acquired, or null otherwise.
  function parseDraftedField(s) {
    var str = safeStr(s);
    if (!str) return null;
    var m = str.match(/^(\d+)\.(\d+)\s*\((\d{4})\)/);
    if (m) {
      return { round: parseInt(m[1], 10), pick: parseInt(m[2], 10), year: parseInt(m[3], 10) };
    }
    var t = str.match(/^Trade\s*\((\d{4})\)/i);
    if (t) return { tradeYear: parseInt(t[1], 10) };
    return null;
  }

  // Derive the contracted salary for a taxi player. MFL strips the
  // salary field for taxi-status players in both rosters + salaries
  // exports (verified 2026-05-16 against pid 16212), so we fall back
  // to the rookie salary table when the player's draft slot is known.
  //
  // Two derivation paths:
  //   1. `drafted: "R.PP (YYYY)"` → direct parse of own franchise's pick
  //   2. `drafted: "Trade (YYYY)"` → look up the player in the historical
  //      draft index (past 3 years of draftResults across all franchises)
  //      to find the original UPS draft slot. Per §A1.4 the salary is
  //      identical regardless of which franchise made the original pick.
  function deriveTaxiSalary(rosterRow) {
    if (!rosterRow) return { ok: false, salary: 0, reason: "no_row" };
    var parsed = parseDraftedField(rosterRow.drafted);
    if (parsed && parsed.round && parsed.pick) {
      var sal = rookieSalaryForPick(parsed.round, parsed.pick);
      return {
        ok: sal > 0,
        salary: sal,
        round: parsed.round,
        pick: parsed.pick,
        year: parsed.year,
        source: "rookie-table-direct"
      };
    }
    // Trade-acquired or unknown origin — consult the historical draft
    // index keyed by player_id.
    var pid = String(rosterRow.id || "");
    var idx = state.historicalDraftByPid || {};
    if (pid && idx[pid]) {
      var hit = idx[pid];
      var sal2 = rookieSalaryForPick(hit.round, hit.pick);
      return {
        ok: sal2 > 0,
        salary: sal2,
        round: hit.round,
        pick: hit.pick,
        year: hit.year,
        source: "rookie-table-historical"
      };
    }
    if (parsed && parsed.tradeYear) {
      return { ok: false, salary: 0, reason: "trade_acquired_unfound", tradeYear: parsed.tradeYear };
    }
    return { ok: false, salary: 0, reason: "unknown_origin" };
  }

  // Precise USD — preserves sub-$1K resolution so a $1,500 penalty
  // displays as "$1.5K" instead of being rounded to "$2K". Used by
  // the drop/extension/restructure confirm modals where the difference
  // between $1K and $2K is material.
  function fmtUsdPrecise(n) {
    var x = Number(n || 0);
    if (!isFinite(x)) return "$0";
    var abs = Math.abs(x);
    if (abs >= 10000) return "$" + Math.round(x / 1000) + "K";
    if (abs >= 1000) return "$" + (Math.round(x / 100) / 10) + "K";
    if (abs >= 100) return "$" + (Math.round(x / 100) / 10) + "K";
    return "$" + Math.round(x);
  }
  function asArray(v) {
    if (Array.isArray(v)) return v;
    if (v == null || v === "") return [];
    return [v];
  }
  function readCookie(name) {
    try {
      var m = document.cookie.match(new RegExp("(?:^|;\\s*)" + name + "=([^;]+)"));
      return m ? decodeURIComponent(m[1]) : "";
    } catch (e) { return ""; }
  }
  // Inline icon helper — UPS_ICONS svg string (or "" before icons.js loads).
  // For leading icons in static view markup; tinted via currentColor.
  function ic(name, size) {
    if (!window.UPS_ICONS) return "";
    return window.UPS_ICONS.svg(name, { size: size || 16, cls: "ups-ic-inline" });
  }

  // ---------- State ----------
  var state = {
    ctx: { leagueId: LEAGUE_ID_DEFAULT, year: "", embed: false },   // year: set by fetchSeason (#1237), never the calendar
    league: null,
    franchises: [],
    viewerFranchiseId: "",
    viewerFranchise: null,
    rosters: null,
    salaries: null,
    salaryAdjustments: null,
    players: null,
    tradeBait: null,
    tradeBaitNotes: null,     // { [pid]: "note text" } for viewer's franchise
    tradeOffers: null,        // { incoming: [], outgoing: [] } for viewer's franchise
    playerScoresYtd: null,    // MFL playerScores W=YTD export
    playerScoresAll: null,    // MFL playerScores W=ALL export — every week, league scoring (season_scoring.js)
    lineupWeekResolution: null, // /api/current-lineup-week { week, source } — which weeks are COMPLETE
    playerScoresAllAt: 0,     // ms epoch the W=ALL read above landed (0 = never) — the "MFL as of" time
    tagTracking: null,        // site/ccc/tag_tracking.json rows
    tagSubmissions: null,     // site/ccc/tag_submissions.json rows
    optimisticTagSubmissions: null, // pending tag/untag pushes that survive reloadData() until ETL JSON confirms them
    salaryAdjustmentReport: null, // site/reports/salary_adjustments/<year>.json — overlays the MFL feed
    advancedStatsByPid: null,  // map for the most recent year with real leaderboard data (FA browser display)
    advancedStatsByYear: null, // { [year]: { [pid]: { mfl_points, mfl_ppg, games, pos, posRank } } }
    advancedStatsLatestYear: 0, // most recent season with rows; equals ctx.year during the season, ctx.year-1 in offseason
    advancedStatsReadAt: 0,    // ms epoch the leaderboards landed (0 = not read yet — ensureAdvancedStats)
    taxiCallupsByPid: null,    // /api/taxi-callups players map; null = not read yet / unreadable (ensureTaxiCallups)
    taxiCallupsOk: null,       // true = that read worked; false = it failed; null = not read yet. Only true counts as known.
    rookieProspects: null,     // site/rookies/rookie_prospects_<year>.json rows
    draftResults: null,        // /api/mfl-export?TYPE=draftResults
    historicalDraftByPid: null, // { [pid]: { year, round, pick } } — past 3 years for taxi salary derivation
    leagueEvents: null,        // /api/league-events?season=<year>&from=today (UPS deadline calendar)
    contractDeadline: "",      // §C2 MYAC window-close date (ISO yyyy-mm-dd) from /api/league-events?from=all; mirrors desktop v2/front_office.js STATE.contractDeadline
    contractLadder: null,      // pre-season MYAC→MYM→Extension ladder boundaries. contractDeadline is an ISO day from the league calendar; seasonStartMs / mymWindowEndMs / extensionWindowEndMs are NFL Week 1/3/5 first-kickoff INSTANTS (epoch ms) from MFL's nflSchedule, with ISO twins for display only. null/"" = unknown, which is never "open". See fetchContractCalendar.
    acquisitionByKey: null,    // { "fid:pid": { label, date } } from player_acquisition_lookup_<year>.json — gates the MYAC fresh-FA-auction branch (desktop mergeAcquisitionLookupRows)
    acquisitionFromTxByKey: null, // { "fid:pid": { label, date, unix } } — waiver/FA adds parsed from MFL's live transaction log; leads the static lookup when newer (see acquisitionForPlayer)
    injuriesByPid: null,       // { pid: "IR"|"IR-PUP"|"IR-NFI"|"SUSPENDED"|"HOLDOUT"|"QUESTIONABLE"|"OUT"|"RETIRED" } from MFL injuries export — IR view §B3 "eligible to option down" bucket. Values are MFL's own strings, uppercased; do NOT assume canon's prose names appear here (there is no bare "PUP"/"NFI").
    injuriesFeedOk: false,     // did the injuries export actually READ? false ⇒ injuriesByPid is UNKNOWN, not "nobody is hurt". Never collapse the two — see fetchInjuries.
    injuriesRowCount: 0,       // rows the export returned (339 league-wide on 2026-08-15). Meaningful only when injuriesFeedOk — it distinguishes "read it, genuinely nobody" from "never got to look".
    capAmount: 0,
    // ── Waivers (in-app BBID / FCFS) ──────────────────────────────────────
    // MFL runs this league as BBID_FCFS. The worker mirrors MFL's own
    // calendar (WAIVER_BBID runs / WAIVER_NONE blackout spans) — we never
    // re-derive waiver timing locally, we only read /api/waivers/state.
    waiverState: null,          // GET /api/waivers/state payload (whole envelope)
    waiverStateAt: 0,           // ms epoch of the last successful state fetch
    waiverStatePromise: null,   // in-flight guard so tab-focus can't stampede
    waiverPending: null,        // GET /api/waivers/pending — { known, rounds }.
                                // `known:false` means we could NOT read MFL;
                                // it is never the same as "no claims".
    waiverPlan: null,           // LOCAL staged plan:
                                //   [{round, picks:[{add_pid,bid_dollars,drop_pid}], clear}]
                                // clear:true + picks:[] = "clear this round at MFL"
    waiverPlanVerified: "",     // signature of the last plan the server verified.
                                // Default only — getWaiverPlan() restores the
                                // real value from storage (Keith 2026-09-03),
                                // so a genuinely-submitted, unchanged plan
                                // reads as clean across a cold start too.
    waiverMflSig: null,         // mflHoldingsSignature() of what MFL was holding
                                // when this plan was last hydrated from it.
                                // PERSISTED with the plan; null = never seen,
                                // which is UNKNOWN, not "MFL holds nothing".
    waiverTargetRun: null,      // unix SECONDS of the BBID run this plan aims at
                                // to be AT MFL — set only by adoptVerifiedPlan
                                // (a submit MFL echoed back, or a /pending read
                                // of what MFL is holding), never by a local
                                // edit. PERSISTED with the plan; null = never
                                // submitted / unknown, which is NOT 0 and NOT
                                // "now". Paired with /api/waivers/state's
                                // last_run to notice that a real waiver run has
                                // since processed this plan.
    waiverReconcileResult: null, // last change reconcileWaiverPlanAfterRun made (notice text)
    waiverCheckedRun: null,     // unix SECONDS of the newest waiver run this plan
                                // has been reconciled against MFL after (or was
                                // adopted from MFL after). PERSISTED with the
                                // plan; null = never — so a plan saved before
                                // this existed is reconciled once.
    capPenaltyByPid: null,      // /api/cap-penalty/preview BATCH — authoritative drop penalties
    capPenaltyMeta: null,       // how that read went: null (pending) | { status: "ok"|"error", calculatedAt, earnedThroughWeek }
    // ── Hot/Cold (MFL platform-wide add/drop trend, Market screen sort) ────
    // GET /api/hot-cold — MFL's own topAdds ("Who's Hot?") / topDrops
    // ("Who's Cold?") export, free agents only. Lazy: fetched only when the
    // Market screen's Hot or Cold sort tab is first tapped (see players.js),
    // never on the Market screen's default render.
    hotCold: null,               // { hot: {pid:percent}|null, cold: {pid:percent}|null,
                                  //   hotError, coldError, fetchedAt } — a null side means
                                  //   UNKNOWN (fetch failed / MFL export unreadable), never "no players"
    hotColdAt: 0,                // ms epoch of the last successful fetch
    hotColdPromise: null,        // in-flight guard so two taps can't stampede
    loaded: false,
    loadingPromise: null,
    loadingPromiseFid: "",  // fid active when current loadAllData started; race guard
    loadErrors: [],
    meConfigured: false,    // true when /api/me resolved a real session; gates mutating UI
    busyActionKey: "",
    isCommish: false,       // true iff the REAL logged-in identity is a commish franchise
    realFranchiseId: "",    // the true logged-in fid (often "0000" for commish, never used to view/roster)
  };

  // ---------- Context detection ----------
  function detectContext() {
    var qs = new URLSearchParams(window.location.search);
    var leagueId = qs.get("L") || window.UPS_M_LEAGUE_ID || LEAGUE_ID_DEFAULT;
    var year = qs.get("YEAR") || qs.get("year") || window.UPS_M_YEAR || "";
    state.ctx.leagueId = String(leagueId).replace(/\D/g, "") || LEAGUE_ID_DEFAULT;
    // An explicit year is used as given. Otherwise there is none until fetchSeason(), the
    // first step of loadAllData, reads the active season from the worker (#1237).
    state.ctx.year = String(year).replace(/\D/g, "").slice(0, 4);
    state.ctx.yearExplicit = !!state.ctx.year;
    // Embed mode: a stripped-down chrome for one-off deep links (e.g. the
    // desktop header's Add/Drop link) opened in their own tab. Left in the
    // URL on purpose (unlike MFL_USER_ID below, embed=1 is not sensitive) so
    // a manual refresh preserves it.
    state.ctx.embed = qs.get("embed") === "1";
    if (state.ctx.embed) document.body.classList.add("ups-m-embed");
    // Optional explicit franchise via URL: ?FRANCHISE_ID=0008 — useful for
    // testing and for the "Switch team" flow from the More tab.
    var fidQs = qs.get("FRANCHISE_ID") || qs.get("franchise_id");
    if (fidQs) {
      try { window.localStorage && window.localStorage.setItem("rdh_my_fid", pad4(fidQs)); } catch (e) {}
    }
    // MFL identity bootstrap (Keith 2026-05-16: "shouldn't need to pick
    // franchise — should auto-auth"). The Switch-to-App-View button on
    // the desktop MFL site reads document.cookie["MFL_USER_ID"] (same-
    // origin from myfantasyleague.com) and forwards it here as a URL
    // param. We persist it in localStorage so subsequent visits skip
    // the picker too. fetchMe() forwards it to /api/me which resolves
    // the owning franchise via MFL's myleagues lookup.
    var mflUserIdQs = qs.get("MFL_USER_ID") || qs.get("mfl_user_id");
    if (mflUserIdQs) {
      try {
        window.localStorage && window.localStorage.setItem("ups_mfl_user_id", String(mflUserIdQs));
      } catch (e) {}
      // Security: once captured into localStorage, strip the session token
      // from the visible URL/history so it doesn't linger in the address
      // bar, bookmarks, PWA recents, or any outbound Referer. Guarded so a
      // failure here never blocks boot.
      try {
        if (window.history && window.history.replaceState) {
          var cleanUrl = new URL(window.location.href);
          cleanUrl.searchParams.delete("MFL_USER_ID");
          cleanUrl.searchParams.delete("mfl_user_id");
          window.history.replaceState(null, "", cleanUrl.toString());
        }
      } catch (e) {}
    }
    // Trade-DM deep-link: a Discord DM button lands here with
    // ?focus_trade=<id>&intent=view|decline|counter to open the Trades view
    // straight to that offer. Capture + scrub (mirror the MFL_USER_ID scrub),
    // then ensure the trade route. Acts with the owner's OWN stored session.
    var focusTrade = qs.get("focus_trade");
    if (focusTrade) {
      state.pendingTradeFocus = {
        tradeId: String(focusTrade).replace(/\D/g, ""),
        intent: String(qs.get("intent") || "view").toLowerCase()
      };
      try {
        if (window.history && window.history.replaceState) {
          var ctUrl = new URL(window.location.href);
          ctUrl.searchParams.delete("focus_trade");
          ctUrl.searchParams.delete("intent");
          window.history.replaceState(null, "", ctUrl.toString());
        }
      } catch (e) {}
      try {
        if (!/^#?league\/trade/.test(window.location.hash || "")) {
          window.location.hash = "#league/trade";
        }
      } catch (e) {}
    }
  }

  // ---------- Season (#1237) ----------
  // The season comes from the worker's GET /api/active-season, never from the calendar. The
  // worker decides from MFL alone (worker/src/league_year.js resolveActiveSeason): the old
  // season stays until its last scheduled week is complete (2026: UPS Week 17, through the
  // Monday Jan 4 night game) AND the new league is live, so creating 2027 early changes
  // nothing. If the season can't be resolved, nothing loads and the screen says so (the
  // load fails with seasonUnresolved); it never guesses a year. Asked once per app open.
  var seasonSettled = false;
  function fetchSeason() {
    if (seasonSettled || state.ctx.yearExplicit) return Promise.resolve(state.ctx.year);
    var fail = function (why) {
      var e = new Error("Couldn’t tell which season is active from MFL (" + why + "), so nothing is shown. The app never guesses the season from the date.");
      e.seasonUnresolved = true;
      throw e;
    };
    return fetch(workerUrl("/api/active-season?L=" + encodeURIComponent(state.ctx.leagueId)), { mode: "cors", credentials: "omit", cache: "no-store" })
      .then(function (r) {
        return r.json().catch(function () { return null; }).then(function (j) {
          var y = j && j.ok === true ? String(j.season || "") : "";
          if (!/^\d{4}$/.test(y)) fail((j && (j.reason || j.error)) || ("HTTP " + r.status));
          state.ctx.year = y;
          state.ctx.seasonSource = String(j.source || "");
          seasonSettled = true;
          return y;
        });
      }, function () { fail("the worker couldn’t be reached"); });
  }

  // BL-M27 (Keith 2026-12-03: "sign in and log on from MFL 1.0 ... hide it in the settings"): the address that opens
  // UPS 2.0 signed in as this owner. The 2.0 app reads MFL_USER_ID from its address once, keeps it on the phone and
  // removes it from the address bar (apps/mobile2027/src/lib/submit.js capture(), which reads the query from MFL's home-page
  // link and the fragment from here). The test site serves 2.0 at /m2/ on the same address, where the sign-in is already shared.
  function ups2BetaUrl(token, host) {
    var t = String(token || "").trim();
    if (!t) return "";
    // the test site serves 2.0 at /m2/ on this same address, where the sign-in is already stored: nothing to carry
    if (/(^|\.)ups-test-25625\.pages\.dev$/i.test(String(host || ""))) return "/m2/";
    // in the fragment, never the query: a fragment is not sent to any server, so the sign-in can't reach a log (Codex review)
    return "https://ups-2027-beta.pages.dev/#MFL_USER_ID=" + encodeURIComponent(t);
  }
  function getStoredMflUserId() {
    try {
      var v = window.localStorage && window.localStorage.getItem("ups_mfl_user_id");
      return v ? String(v) : "";
    } catch (e) { return ""; }
  }

  // ---------- Data fetch ----------
  // Fresh reads right after a move (Keith 2026-10-16). The worker's /api/mfl-export keeps each MFL answer for 60 seconds
  // (cf cacheTtl), so the reload that follows a move (IR, taxi, drop, claim, trade, tag, draft) or a pull-to-refresh got
  // the pre-move roster back: Will Shipley still showed on the active roster after being placed on IR. For FRESH_READ_MS
  // after reloadData(), the exports a move can change carry a unique `_`, so they miss that cache and come straight from
  // MFL. MFL ignores the parameter (checked 10-16: identical rosters with and without it), and the worker's own MFL reader
  // busts its cache the same way. Every other read keeps the shared 60-second cache.
  var FRESH_READ_MS = 20000;
  var FRESH_AFTER_MOVE_TYPES = { rosters: 1, salaries: 1, salaryAdjustments: 1, tradeBait: 1, transactions: 1, pendingTrades: 1, draftResults: 1, freeAgents: 1 };
  var freshReadsUntil = 0;
  function mflExportUrl(type, extra) {
    return mflExportUrlForYear(type, state.ctx.year, extra);
  }
  function mflExportUrlForYear(type, year, extra) {
    var url = workerUrl("/api/mfl-export") +
      "?TYPE=" + encodeURIComponent(type) +
      "&L=" + encodeURIComponent(state.ctx.leagueId) +
      "&YEAR=" + encodeURIComponent(year) +
      "&JSON=1";
    if (extra && typeof extra === "object") {
      for (var k in extra) {
        if (Object.prototype.hasOwnProperty.call(extra, k) && extra[k] != null && extra[k] !== "") {
          url += "&" + encodeURIComponent(k) + "=" + encodeURIComponent(extra[k]);
        }
      }
    }
    if (FRESH_AFTER_MOVE_TYPES[type] && Date.now() < freshReadsUntil) url += "&_=" + Date.now();
    return url;
  }

  // Build pid → { year, round, pick } from a draftResults JSON response.
  function indexDraftPicks(draftResults, year) {
    var out = {};
    if (!draftResults) return out;
    var unit = draftResults.draftResults && draftResults.draftResults.draftUnit;
    if (Array.isArray(unit)) unit = unit[0];
    var picks = unit && unit.draftPick ? unit.draftPick : [];
    if (!Array.isArray(picks)) picks = [picks];
    picks.forEach(function (pk) {
      if (!pk || !pk.player) return;
      out[String(pk.player)] = {
        year: year,
        round: parseInt(pk.round, 10),
        pick: parseInt(pk.pick, 10)
      };
    });
    return out;
  }

  // Build the historical pid→pick map by fetching past 3 years of
  // draftResults (the taxi-eligibility window) and merging. Used to
  // derive salary for trade-acquired taxi players whose `drafted` field
  // only carries the trade year, not the original pick.
  // curYearRead: this season's draftResults read when the caller already has
  // one in flight (loadAllData), so the same export isn't requested twice.
  function fetchHistoricalDraftIndex(curYear, curYearRead) {
    var seasonInt = parseInt(curYear, 10);
    if (!(seasonInt > 0)) return Promise.resolve({});   // no season, no guess (#1237)
    var years = [seasonInt, seasonInt - 1, seasonInt - 2, seasonInt - 3];
    // A draft inside the 3-league-year taxi window that couldn't be read makes taxi eligibility UNKNOWN for
    // everyone (a missing pick would read "not drafted"), never a guessed "no" or "yes": recorded as __ok.
    var windowOk = true;
    var fetches = years.map(function (y) {
      var read = (y === seasonInt && curYearRead) ? curYearRead : fetchJson(mflExportUrlForYear("draftResults", y));
      return read
        .then(function (j) { if (!j && y > seasonInt - 3) windowOk = false; return indexDraftPicks(j, y); })
        .catch(function () { if (y > seasonInt - 3) windowOk = false; return {}; });
    });
    return Promise.all(fetches).then(function (maps) {
      // Merge — later years overwrite earlier, but a pid only appears
      // in ONE year's draftResults so this is effectively a union.
      var merged = {};
      maps.forEach(function (m) {
        Object.keys(m).forEach(function (pid) { merged[pid] = m[pid]; });
      });
      Object.defineProperty(merged, "__ok", { value: windowOk, enumerable: false });
      return merged;
    });
  }

  function fetchJson(url) {
    var controller = ("AbortController" in window) ? new AbortController() : null;
    var timeout = setTimeout(function () { if (controller) controller.abort(); }, 10000);
    var opts = { credentials: "omit", mode: "cors" };
    if (controller) opts.signal = controller.signal;
    return fetch(url, opts)
      .then(function (r) {
        clearTimeout(timeout);
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .catch(function (err) {
        clearTimeout(timeout);
        var tag = (url.split("TYPE=")[1] || url).split("&")[0];
        state.loadErrors.push(tag + ": " + (err && err.message ? err.message : String(err)));
        return null;
      });
  }

  function fetchMe() {
    // /api/me — viewer franchise resolution via the MFL_USER_ID URL param
    // (forwarded by the Switch-to-App-View button from MFL's cookie, then
    // persisted to localStorage). The worker reads it off the query string
    // and resolves franchise_id + franchise_name via _rdhDetectFranchise.
    //
    // MUST be credentials:"omit". This is a CROSS-ORIGIN call (github.io ->
    // workers.dev) and the worker replies Access-Control-Allow-Origin: *.
    // A wildcard ACAO is illegal on a credentialed request, so
    // credentials:"include" makes the browser BLOCK the response ("Failed
    // to fetch") -> fetchMe returns null -> meConfigured never flips true
    // -> the app is stuck on "Sign in" even with a valid token. (Bug
    // shipped 2026-06-10; only reproduces cross-origin, so same-origin
    // localhost testing missed it.) The app authenticates purely via the
    // URL param, never a worker-domain cookie, so omit costs nothing.
    var url = workerUrl("/api/me");
    var stored = getStoredMflUserId();
    if (stored) url += "?MFL_USER_ID=" + encodeURIComponent(stored);
    return fetch(url, { credentials: "omit", mode: "cors" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  // Tag-plan data — mirrors what Front Office loads via loadTagPlanData
  // (roster_workbench.js:3097). Same JSON files Pages serves, no auth.
  function fetchTagTracking() {
    return fetch("/upsmflproduction/ccc/tag_tracking.json", { mode: "cors", credentials: "omit", cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j) return [];
        if (Array.isArray(j)) return j;
        if (Array.isArray(j.rows)) return j.rows;
        return [];
      })
      .catch(function () { return []; });
  }
  // Advanced Stats Workbench leaderboard — canonical UPS-scored fantasy
  // points + PPG + game count per player. Mirrors stats_workbench.html's
  // /api/advanced-stats-leaderboard usage. The worker accepts pos-group
  // aliases (qb / skill / idp / kicker), NOT individual MFL positions —
  // sending pos=RB returns HTTP 400. We fetch by alias and bucket-then-rank
  // by row.position so each player's posRank is within their own position.
  var LEADERBOARD_ALIASES = ["qb", "skill", "idp", "kicker"];
  // Fetch one season's leaderboard across all alias groups. Returns
  // { map, failed }: map is pid-keyed { mfl_points, mfl_ppg, games, pos, posRank };
  // failed counts the alias reads that errored (HTTP or network). A failed alias
  // still contributes no rows, as before, but the read is reported as failed so
  // ensureAdvancedStats can retry it instead of keeping the gap for the session.
  // Each board that DID answer is kept (lbBoards, dropped with the leaderboard
  // copy — see dropLazyReads), so a retry asks again only for the ones that failed.
  var lbBoards = {};   // board URL → rows
  function fetchAdvancedStatsLeaderboardForSeason(seasonInt) {
    var failed = 0;
    var fetches = LEADERBOARD_ALIASES.map(function (pos) {
      var url = workerUrl("/api/advanced-stats-leaderboard?season=" + encodeURIComponent(seasonInt) +
                          "&pos=" + encodeURIComponent(pos) + "&min_games=1");
      if (lbBoards[url]) return Promise.resolve(lbBoards[url]);
      return fetch(url, { mode: "cors", credentials: "omit" })
        .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(function (j) { var rows = (j && Array.isArray(j.rows)) ? j.rows : []; lbBoards[url] = rows; return rows; })
        .catch(function () { failed += 1; return []; });
    });
    return Promise.all(fetches).then(function (arrays) {
      return { map: buildLeaderboardMap(arrays), failed: failed };
    });
  }

  // Fetch a 4-year window of leaderboards (curYear + 3 prior) so the player
  // sheet's year-by-year table has real games/pts/PPG/rank for the last 3
  // real seasons even during the offseason when curYear has no rows yet.
  //
  // Returns { byYear: { [year]: pidMap }, latestYearWithData: <int>, ok }.
  // - byYear preserves per-year keys verbatim (no silent aliasing — earlier
  //   versions copied byYear[curYear] = byYear[curYear-1] in preseason,
  //   which caused the player sheet to render two identical rows. See the
  //   2026-05-16 bug fix.)
  // - latestYearWithData lets the FA browser fall back to prior-season
  //   ranks without conflating years.
  // - ok is false when any of the 16 reads failed (see ensureAdvancedStats).
  function fetchAdvancedStatsLeaderboard(year) {
    var seasonInt = parseInt(year, 10);
    if (!(seasonInt > 0)) return Promise.resolve({ byYear: {}, latestYearWithData: 0, ok: false });   // no season, no guess (#1237)
    var years = [seasonInt, seasonInt - 1, seasonInt - 2, seasonInt - 3];
    var fetches = years.map(function (y) {
      return fetchAdvancedStatsLeaderboardForSeason(y).then(function (m) {
        return { year: y, map: m.map, failed: m.failed };
      });
    });
    return Promise.all(fetches).then(function (results) {
      var byYear = {}, failed = 0;
      results.forEach(function (r) { byYear[r.year] = r.map; failed += r.failed; });
      var latest = seasonInt;
      while (latest >= seasonInt - 3 && (!byYear[latest] || Object.keys(byYear[latest]).length === 0)) {
        latest--;
      }
      return { byYear: byYear, latestYearWithData: latest, ok: failed === 0 };
    });
  }

  // Rookie prospects JSON — consensus rankings from rookie_draft_hub.
  // Use this list as the "Available" rookie pool ordering on Draft view.
  function fetchRookieProspects(year) {
    var url = "/upsmflproduction/rookies/rookie_prospects_" + encodeURIComponent(year) + ".json";
    return fetch(url, { mode: "cors", credentials: "omit", cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j) return [];
        if (Array.isArray(j)) return j;
        if (Array.isArray(j.prospects)) return j.prospects;
        return [];
      })
      .catch(function () { return []; });
  }

  // §C2 MYAC contract deadline — the September date that closes the MYAC
  // window. Verbatim mirror of v2/front_office.js loadContractDeadline (2004):
  // pulls the `contract_deadline` row from the D1 league-events calendar with
  // from=all. NOTE: this is a SEPARATE fetch from state.leagueEvents (which
  // uses from=today for the upcoming-deadlines display) — from=today drops the
  // event once it passes, which would wrongly reopen the MYAC window.
  //
  // The SAME from=all read also resolves the rest of the pre-season contract
  // ladder (canon ~379 / ~1211 / ~1214, and the ladder the Discord waiver post
  // prints for exactly these players):
  //   Multi-Year Contract (MYAC)  now              → contract deadline
  //   Mid-Year Multi (MYM)        contract deadline → NFL Week 3 kickoff
  //   Extension                   Week 3 kickoff    → NFL Week 5 kickoff
  //
  // SOURCES, and why they differ:
  //   • the September contract deadline is COMMISH-OWNED — it is a league
  //     decision, it lives in the league calendar (`ups_contract_deadline`),
  //     and it is read from there.
  //   • Week 1 / Week 3 / Week 5 are NFL KICKOFFS. They are facts about the NFL
  //     schedule, not league decisions, and they come from MFL's own
  //     nflSchedule via `&kickoffs=1,3,5` on this same request — the SAME
  //     worker helper the Discord waiver post uses to print these players'
  //     windows.
  //
  // This used to read the calendar's hand-entered `nfl_kickoff`,
  // `preseason_mymdeadline` and `preseason_extensiondeadline` rows instead, and
  // they DRIFT from the real schedule: for 2026 the calendar says Week 5 = Oct 7
  // (real first kickoff Oct 8) and Week 1 = Sep 10 (Week 1 actually opens
  // WEDNESDAY Sep 9). Mobile therefore printed a different ladder than Discord
  // did for the same player, which is precisely what the feature exists to
  // prevent. The client does not fetch nflSchedule itself: TYPE=nflSchedule is
  // not on the /api/mfl-export allowlist, and adding it there would not work
  // anyway — that proxy sends league 74598 to the www48 shard, and www48
  // rejects nflSchedule. A worker-side field on a request mobile already makes
  // is both cheaper and drift-proof.
  //
  // Returns:
  //   contractDeadline                      ISO yyyy-mm-dd | ""   (calendar)
  //   seasonStartMs / mymWindowEndMs /
  //     extensionWindowEndMs                epoch ms | null       (kickoffs)
  //   seasonStart / mymWindowEnd /
  //     extensionWindowEnd                  ISO yyyy-mm-dd | ""   (the ET day
  //                                         of that kickoff — DISPLAY ONLY; the
  //                                         windows are compared against the ms
  //                                         instants, never the day)
  // A boundary that does not resolve is null/"" and the window it bounds is
  // treated as UNRESOLVED by front_office_actions.js — never as open, never
  // with a guessed date.
  function ladderEventDate(events, matches, notBefore) {
    // Events arrive date-ASC from the worker. Take the first match that is not
    // before `notBefore`.
    for (var i = 0; i < events.length; i += 1) {
      var e = events[i] || {};
      var key = String(e.event || "").toLowerCase().replace(/^ups_/, "").replace(/^preseason_/, "");
      var date = String(e.date || "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      if (!matches(key)) continue;
      if (notBefore && date < notBefore) continue;
      return date;
    }
    return "";
  }
  function emptyContractLadder() {
    return {
      contractDeadline: "",
      seasonStart: "", seasonStartMs: null,
      mymWindowEnd: "", mymWindowEndMs: null,
      extensionWindowEnd: "", extensionWindowEndMs: null,
      // The rung the WORKER resolved (/api/league-events contract_ladder).
      // null = the server did not answer, which is never "open".
      server: null
    };
  }
  function kickoffMsFrom(map, week) {
    var v = map ? map[String(week)] : null;
    var n = typeof v === "number" ? v : parseInt(v, 10);
    return isFinite(n) && n > 0 ? n * 1000 : null;
  }
  function fetchContractCalendar(year) {
    var url = workerUrl("/api/league-events?season=" + encodeURIComponent(year) +
      "&from=all&limit=50&kickoffs=1,3,5");
    return fetch(url, { mode: "cors", credentials: "omit", cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        var out = emptyContractLadder();
        if (!data) return out;
        var evs = data.events || [];
        out.contractDeadline = ladderEventDate(evs, function (k) {
          return k.indexOf("contract_deadline") >= 0;
        }, "");
        var ko = data.week_kickoffs || null;
        out.seasonStartMs = kickoffMsFrom(ko, 1);          // pre-season / in-season line
        out.mymWindowEndMs = kickoffMsFrom(ko, 3);         // MYM window closes
        out.extensionWindowEndMs = kickoffMsFrom(ko, 5);   // Extension window closes
        out.seasonStart = out.seasonStartMs ? isoEtDayFromUnix(out.seasonStartMs / 1000) : "";
        out.mymWindowEnd = out.mymWindowEndMs ? isoEtDayFromUnix(out.mymWindowEndMs / 1000) : "";
        out.extensionWindowEnd = out.extensionWindowEndMs ? isoEtDayFromUnix(out.extensionWindowEndMs / 1000) : "";
        // The rung itself, resolved server-side. The ISO/ms boundaries above are
        // still read for DISPLAY (which date a window ends on); the open/closed
        // DECISION now comes from here so mobile and desktop cannot drift apart.
        // Verified identical to the local math before the switch (2026-08-22).
        out.server = data.contract_ladder || null;
        return out;
      })
      .catch(function () { return emptyContractLadder(); });
  }

  // Acquisition lookup — the commish-maintained
  // player_acquisition_lookup_<year>.json asset desktop Front Office consumes.
  // Mobile needs each player's acquisition LABEL + DATE to gate the MYAC
  // fresh-FA-auction branch (§C2): a 1-yr Veteran auctioned THIS season can
  // MYAC, a HELD final-year Veteran cannot — the date is what separates them.
  // Returns a map keyed "paddedFid:pid" → { label, date }. Mirror of
  // v2/front_office.js loadAcquisitionLookup (780) + mergeAcquisitionLookupRows.
  function fetchAcquisitionLookup(year) {
    var url = "/upsmflproduction/rosters/player_acquisition_lookup_" + encodeURIComponent(year) + ".json";
    return fetch(url, { mode: "cors", credentials: "omit", cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        var rows = j ? (Array.isArray(j) ? j : (Array.isArray(j.rows) ? j.rows : [])) : [];
        var map = {};
        rows.forEach(function (row) {
          if (!row) return;
          var fid = pad4(row.franchise_id || row.franchiseId);
          var pid = safeStr(row.player_id || row.playerId).replace(/\D/g, "");
          if (!fid || !pid) return;
          map[fid + ":" + pid] = {
            label: safeStr(row.acquisition_label || row.label),
            date: safeStr(row.acquisition_date || row.date_et).slice(0, 10)
          };
        });
        return map;
      })
      .catch(function () { return {}; });
  }

  // LIVE waiver / free-agent acquisitions, straight from MFL's transaction log
  // → { "paddedFid:pid": { label, date, unix } }.
  //
  // Why this exists: player_acquisition_lookup_<year>.json (above) is a static
  // commish-maintained asset. The 2026 file was generated 2026-03-10, so every
  // player claimed since — including the whole August waiver run — resolves to
  // NO acquisition at all, and any rule keyed off the acquisition label or date
  // silently took the wrong branch for them. MFL's own log is authoritative and
  // current, so it leads and the static file backfills.
  //
  // Only the two ADD shapes are parsed, because they are the only ones that are
  // unambiguous from the string alone:
  //   BBID_WAIVER  "16594,|1000|16252,"  → added | bid | dropped
  //   FREE_AGENT   "16594,|16252,"       → added | dropped   (added may be
  //                                         empty — that row is a DROP, not an
  //                                         acquisition, and is skipped)
  // AUCTION_WON and TRADE are deliberately left alone: auction acquisition is
  // already resolved off contractStatus (Vet-FAA / Vet-ERA), and a trade's
  // asset lists mix players with draft picks and BBID dollars.
  //
  // Keyed by FRANCHISE + player, so an add by a PREVIOUS owner is not read as
  // the current owner's acquisition (a player waiver-claimed in March and
  // traded in June was acquired by TRADE, on trade rules).
  //
  // NOT fail-soft. Once NFL Week 1 has kicked off, an entire class of contract
  // — every WW pickup — can only be placed on the right ladder by knowing WHEN
  // it was acquired, and the static lookup cannot help: it holds ZERO rows dated
  // this season. If this read fails after Week 1 the classifier answers
  // "unknown" and withholds the action (correct), but the owner would otherwise
  // see a silently emptier Contracts tab with no indication anything was wrong.
  // A failure is pushed to state.loadErrors so the reload banner says so.
  function fetchWaiverAcquisitionIndex(year) {
    return fetchJson(mflExportUrlForYear("transactions", year))
      .then(function (j) {
        // fetchJson already recorded a transport failure (it returns null and
        // pushes to loadErrors), so don't double-count it — just stop.
        if (!j) return {};
        if (!j.transactions) throw new Error("transactions export had no transactions");
        // #1533: every acquisition kind (waiver, FCFS, trade, auction) plus the
        // §C3 MYM clock, from the ONE shared builder desktop uses too
        // (site/shared/contract_windows.js buildAcquisitionIndex).
        var CW = window.UPS_CONTRACT_WINDOWS;
        if (!CW || typeof CW.buildAcquisitionIndex !== "function") throw new Error("contract_windows.js acquisition index not loaded");
        var ix = CW.buildAcquisitionIndex(j);
        if (!ix.ok) throw new Error("transactions export unreadable");
        return ix.byKey;
      })
      .catch(function (err) {
        state.loadErrors.push("waiver acquisitions (transactions): " +
          (err && err.message ? err.message : String(err)));
        return {};
      });
  }
  // Unix seconds → the ISO calendar day in Eastern time (the timezone every UPS
  // deadline is expressed in). Returns "" rather than a fallback date.
  function isoEtDayFromUnix(unix) {
    try {
      var parts = new Date(unix * 1000).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
      return /^\d{4}-\d{2}-\d{2}$/.test(parts) ? parts : "";
    } catch (e) { return ""; }
  }

  // NFL injury designations (MFL injuries export) → { byPid: { pid: STATUS }, ok, rows }.
  //
  // This used to end `.catch(function () { return {}; })` and hand back a bare
  // map. That was benign while the IR view (§B3) was DISPLAY-only — an empty map
  // just meant an empty bucket. It stopped being benign the moment a WRITE hung
  // off it (Place on IR), because {} then reads as the confident statement
  // "nobody on your roster is IR-eligible" when what actually happened was that
  // we never got to look. That is precisely the fail-open shape this codebase
  // has been burned by (see rule_no_fail_open_guards): an unreadable input is
  // never "empty".
  //
  // So the three states stay distinguishable all the way to the screen:
  //   ok:true,  rows>0  — real designations, gate on them
  //   ok:true,  rows=0  — the export read fine and is genuinely empty
  //   ok:false          — UNKNOWN. Show it as unknown; do not render it as zero.
  //
  // ⚠️ THE L= TRAP — why this view showed "nobody eligible" for its whole life.
  // `injuries` is one of MFL's LEAGUE-AGNOSTIC exports and MFL rejects it when
  // L= is present at all. The rejection arrives as an HTTP **200** carrying
  // `{"error":{"$t":"Invalid request. This API request must go to
  // api.myfantasyleague.com"}}` — it parses fine, it just has no `injuries`
  // node — so nothing threw and every player read as "no designation".
  // Verified live 2026-08-15, season 2026: with L= → 0 rows; without → 339
  // (IR 32, IR-PUP 2, IR-NFI 1, Suspended 8, Holdout 2, RETIRED 19,
  // Questionable 234, Out 41). Dropping `&L=` from the URL built here does NOT
  // fix it — the worker's global pre-handler guard 400s "Missing L param"
  // first, and /api/mfl-export re-appended L= upstream regardless. The strip
  // therefore lives in the worker (`leagueAgnosticTypes`, /api/mfl-export).
  // We keep sending L= so that guard stays satisfied.
  //
  // The `!j.injuries` check below is what makes the two halves safe to deploy
  // in EITHER order: against a worker that hasn't picked up the strip yet, the
  // error envelope lands as ok:false (UNKNOWN, said out loud) instead of
  // silently reverting to the old "0 eligible" lie.
  //
  // Callers must go through DATA.irEligibilityFor(), which returns `known` so
  // "not eligible" and "we couldn't tell" can never be confused at the call
  // site. The worker re-checks §B3 server-side and fails CLOSED on its own
  // unreadable feed (IR_ELIGIBILITY_UNKNOWN), so this is honesty, not the gate.
  function fetchInjuries() {
    return fetchJson(mflExportUrl("injuries")).then(function (j) {
      // fetchJson returns null on any transport/HTTP/parse failure (and has
      // already pushed the reason onto state.loadErrors for the banner).
      // A payload with no `injuries` node at all is equally unreadable — MFL
      // error envelopes look like that — so it is UNKNOWN, not empty.
      if (!j || !j.injuries) return { byPid: {}, ok: false, rows: 0 };
      var rows = asArray(j.injuries.injury);
      // ONE parser for desktop and mobile (site/shared/live_scoring.js): the same
      // status normalization, so the two surfaces can never disagree about what
      // a designation "is". The raw payload rides along so the season+week
      // store below can bucket it by the week MFL wrote it for.
      var LS = window.UPSLive;
      var map = {};
      if (LS && LS.parseInjuries) map = LS.parseInjuries(j);
      else rows.forEach(function (it) { if (it && it.id != null && safeStr(it.status)) map[String(it.id)] = safeStr(it.status).toUpperCase(); });
      return { byPid: map, ok: true, rows: rows.length, payload: j };
    }).catch(function () { return { byPid: {}, ok: false, rows: 0 }; });
  }

  // Authoritative drop cap-penalties — /api/cap-penalty/preview in BATCH mode
  // (no player_id) returns { players: { "<pid>": { penalty, guaranteed, earned,
  // exempt, exempt_reason, ... } } } for every rostered player in the league,
  // computed by the SAME _computeDropPenalty the drop-penalty cron uses to post
  // real charges. This is the SSOT for every penalty number mobile shows —
  // the drop picker, the player-sheet Drop label, the waiver conditional-drop
  // list. site/m/front_office_penalty.js reads state.capPenaltyByPid first and
  // only falls back to its local estimate when this hasn't landed (offline /
  // worker down). Read by the screens that show a penalty (ensureCapPenaltyPreview
  // below), not at boot; a failed read leaves {} so a worker blip never blocks a
  // screen. (Keith: the owner-facing preview must equal the actual charge.)
  //
  // state.capPenaltyMeta records how that read went, so a screen can say WHY a
  // number is missing instead of guessing one: null = not back yet, status
  // "ok" with the worker's own calculated_at + earned_through_week (the last
  // completed week its "earned" counts), or status "error". The player sheet's
  // contract block cites both. Returns { players, meta }; the caller stores them.
  function fetchCapPenaltyPreview() {
    var url = workerUrl("/api/cap-penalty/preview") +
      "?L=" + encodeURIComponent(state.ctx.leagueId) +
      "&YEAR=" + encodeURIComponent(state.ctx.year);
    var failed = function () { return { players: {}, meta: { status: "error", readAt: Date.now() } }; };
    return fetch(url, { mode: "cors", credentials: "omit", cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (j && j.ok && j.players) {
          return { players: j.players, meta: {
            status: "ok", readAt: Date.now(),
            calculatedAt: safeStr(j.calculated_at),
            earnedThroughWeek: j.earned_through_week == null ? null : Number(j.earned_through_week),
            season: safeStr(j.season)
          } };
        }
        return failed();
      })
      .catch(failed);
  }

  // ---------- Reads a screen asks for (phone boot requests, 2026-10-20) ----------
  // Three reads used to run at EVERY app load, the signed-out Sign-in screen included, and again on every
  // pull-to-refresh and after every move, whether or not anything on screen showed them: the stats leaderboards
  // (16 /api/advanced-stats-leaderboard calls: this season and the 3 before it × qb/skill/idp/kicker), the
  // drop-penalty batch (/api/cap-penalty/preview) and the taxi call-up counts (/api/taxi-callups). Home shows none
  // of them. Now the screen that shows one asks for it:
  //   leaderboards   the player sheet's Stats tab; Stats when MFL's scoring can't be used; the Players market
  //                  before MFL has posted a score this season          → ensureAdvancedStats()
  //   penalty batch  the player sheet; the Players market (claims and their drop pickers) → ensureCapPenaltyPreview()
  //   taxi call-ups  My Team; the player sheet                             → ensureTaxiCallups()
  // Rules (lazyRead):
  //   - In flight: a second caller shares the first request.
  //   - Answered: kept for this app load. Going back to a screen or switching tabs asks nothing again.
  //   - Refresh: pull-to-refresh and Refresh data drop every copy, and the next screen that needs one asks again.
  //     The reload after a move drops the penalty batch and the taxi counts (a move can change both) and asks for
  //     them again at once if this load had read them; the leaderboards are kept (a move doesn't change stats).
  //     Sign-out drops everything. The key carries league and season, so another league or season never shares.
  //   - Failed: kept as a failure for LAZY_RETRY_MS only, so screens repainting in that time don't ask again; the
  //     next screen that needs it after that asks once more, and a pull-to-refresh asks at once.
  var LAZY_RETRY_MS = 30 * 1000;
  var lazyReads = {};    // "name|league|season" → { promise, ok, failedAt }
  function lazyKey(name) { return name + "|" + state.ctx.leagueId + "|" + state.ctx.year; }
  // load(isCurrent) → Promise<ok>. It stores its own answer, only while isCurrent() (its copy wasn't dropped
  // while it was in flight), and never rejects.
  function lazyRead(name, load) {
    var key = lazyKey(name), e = lazyReads[key];
    if (e) {
      if (e.promise) return e.promise;
      if (e.ok || Date.now() - e.failedAt < LAZY_RETRY_MS) return Promise.resolve(e.ok);
    }
    var entry = { promise: null, ok: false, failedAt: 0 };
    lazyReads[key] = entry;
    var isCurrent = function () { return lazyReads[key] === entry; };
    entry.promise = Promise.resolve()
      .then(function () { return load(isCurrent); })
      .then(function (ok) { return !!ok; }, function () { return false; })
      .then(function (ok) {
        entry.promise = null;
        entry.ok = ok;
        if (!ok) entry.failedAt = Date.now();
        return ok;
      });
    return entry.promise;
  }
  // Drops the named copies (all of them without names). Returns the names this load had asked for.
  function dropLazyReads(names) {
    var had = [];
    Object.keys(lazyReads).forEach(function (key) {
      var name = key.split("|")[0];
      if (names && names.indexOf(name) < 0) return;
      if (had.indexOf(name) < 0) had.push(name);
      delete lazyReads[key];
    });
    if (!names || names.indexOf("leaderboard") >= 0) lbBoards = {};
    return had;
  }
  function lazyEvent(type) { try { window.dispatchEvent(new Event(type)); } catch (_) {} }

  function ensureAdvancedStats() {
    if (!state.ctx.year) return Promise.resolve(false);
    return lazyRead("leaderboard", function (isCurrent) {
      return fetchAdvancedStatsLeaderboard(state.ctx.year).then(function (res) {
        if (!isCurrent()) return res.ok;
        // results[10] used to be this, read at boot. Older callers (FA browser)
        // read state.advancedStatsByPid, which points at the latest year that
        // actually has data — so the FA list still shows meaningful PPG ranks
        // during the offseason without conflating year labels.
        state.advancedStatsByYear = res.byYear || {};
        state.advancedStatsLatestYear = res.latestYearWithData || 0;
        state.advancedStatsByPid = state.advancedStatsLatestYear
          ? (state.advancedStatsByYear[state.advancedStatsLatestYear] || {})
          : {};
        state.advancedStatsReadAt = Date.now();
        lazyEvent("ups-advanced-stats-ready");
        return res.ok;
      });
    });
  }
  function ensureCapPenaltyPreview() {
    if (!state.ctx.year) return Promise.resolve(false);
    return lazyRead("capPenalty", function (isCurrent) {
      return fetchCapPenaltyPreview().then(function (res) {
        if (!isCurrent()) return res.meta.status === "ok";
        state.capPenaltyByPid = res.players;
        state.capPenaltyMeta = res.meta;
        // Repaint anything already on screen that was showing a fallback
        // penalty estimate before the authoritative batch landed.
        lazyEvent("ups-cap-penalty-ready");
        return res.meta.status === "ok";
      });
    });
  }
  // Taxi call-up counter (canon §B2 + tracker Q10). One row per player with
  // call-ups; empty entries (used=0) are omitted by the worker. Until it is
  // read (or when it can't be), state.taxiCallupsByPid stays null = UNKNOWN:
  // chips show no count and isTaxiEligibleFor says no, never "0 used".
  function ensureTaxiCallups() {
    return lazyRead("taxiCallups", function (isCurrent) {
      return fetch(workerUrl("/api/taxi-callups"), { mode: "cors", credentials: "omit" })
        .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(function (j) {
          if (!j || !j.players || typeof j.players !== "object" || j.ok === false) throw new Error("no players");
          if (!isCurrent()) return true;
          state.taxiCallupsByPid = j.players;
          state.taxiCallupsOk = true;
          lazyEvent("ups-taxi-callups-ready");
          return true;
        })
        .catch(function (err) {
          // Unreadable: permanent promotion stays UNKNOWN (taxiStatusFor → no Demote), never "no call-ups".
          if (isCurrent()) state.taxiCallupsOk = false;
          throw err;
        });
    });
  }

  function buildLeaderboardMap(perAliasArrays) {
    // Each alias response (skill / idp) returns multiple positions
    // (RB+WR+TE, or DB+LB+DL etc.). Bucket by row.position FIRST so a WR's
    // rank is among WRs, not among all skill players combined. Then sort
    // each bucket by mfl_ppg descending and assign posRank.
    var map = {};
    var buckets = {};
    perAliasArrays.forEach(function (rows) {
      rows.forEach(function (row) {
        if (!row || !row.mfl_pid) return;
        // Rank within the IDP/offense GROUP (DL/LB/DB/QB/RB/WR/TE/PK), not the
        // raw nflverse position — otherwise DT/DE/OLB each get their own #1 and
        // a "DL" shows four rank-1s (Keith 2026-06-20). pos_group is clean.
        var pos = String(row.pos_group || row.position || "").toUpperCase();
        if (!buckets[pos]) buckets[pos] = [];
        buckets[pos].push(row);
      });
    });
    Object.keys(buckets).forEach(function (pos) {
      var sorted = buckets[pos].slice().sort(function (a, b) {
        return Number(b.mfl_ppg || 0) - Number(a.mfl_ppg || 0);
      });
      sorted.forEach(function (row, idx) {
        map[String(row.mfl_pid)] = {
          mfl_points: Number(row.mfl_points || 0),
          mfl_ppg: Number(row.mfl_ppg || 0),
          games: Number(row.games || 0),
          pos: pos,
          posRank: idx + 1
        };
      });
    });
    return map;
  }

  // Salary-adjustments report ledger. Front Office overlays this on top
  // of the live MFL salaryAdjustments feed (see roster_workbench.js
  // loadSalaryAdjustmentLedgerRows + mergeReportSalaryAdjustmentsIntoTeams).
  // LH's −$16K cap credit lives in this file, not the MFL feed.
  function fetchSalaryAdjustmentReport(year) {
    var url = "/upsmflproduction/reports/salary_adjustments/salary_adjustments_" + encodeURIComponent(year) + ".json";
    return fetch(url, { mode: "cors", credentials: "omit", cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j) return [];
        if (Array.isArray(j)) return j;
        if (Array.isArray(j.rows)) return j.rows;
        return [];
      })
      .catch(function () { return []; });
  }

  function fetchTagSubmissions() {
    return fetch("/upsmflproduction/ccc/tag_submissions.json", { mode: "cors", credentials: "omit", cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j) return [];
        if (Array.isArray(j)) return j;
        if (Array.isArray(j.rows)) return j.rows;
        if (Array.isArray(j.submissions)) return j.submissions;
        return [];
      })
      .catch(function () { return []; });
  }

  function fetchTradeBaitNotes(fid) {
    if (!fid) return Promise.resolve(null);
    return fetch(workerUrl("/api/trade-bait-notes?franchiseId=" + encodeURIComponent(fid)), { mode: "cors", credentials: "omit" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (resp) {
        if (!resp) return {};
        // Worker returns { ok, franchiseId, notes: [{ player_id, note }, ...] }
        // OR { ok, notes: { [pid]: text } }. Normalize to a flat map.
        if (resp.notes && Array.isArray(resp.notes)) {
          var map = {};
          resp.notes.forEach(function (row) {
            if (row && row.player_id) map[String(row.player_id)] = safeStr(row.note);
          });
          return map;
        }
        if (resp.notes && typeof resp.notes === "object") {
          var m = {};
          Object.keys(resp.notes).forEach(function (k) { m[String(k)] = safeStr(resp.notes[k]); });
          return m;
        }
        return {};
      })
      .catch(function () { return {}; });
  }

  // Taxi-contract repair (canon §A1; mirror of desktop's
  // repairTaxiContractFallbacks in site/rosters/roster_workbench.js).
  //
  // MFL's API suppresses contract metadata (contractYear, contractStatus,
  // contractInfo) for TAXI-squad players. Without a fallback, taxi
  // rookies surface as "expired" (contractYear=0). This walks the
  // rosters payload, looks up each taxi player's draft_year in the
  // players export, and infers years remaining on their 3yr rookie
  // contract. Synthesizes a flat Y-array contractInfo string when
  // salary is known so the contracts view has something to render.
  //
  // Mutates rostersPayload in place — all downstream consumers
  // (front_office_cap.js, contracts view, etc.) benefit.
  function repairTaxiContractsInPlace(rostersPayload, playersPayload, currentSeason) {
    if (!rostersPayload || !rostersPayload.rosters) return;
    if (!playersPayload || !playersPayload.players) return;
    var seasonInt = parseInt(currentSeason, 10) || 0;
    if (seasonInt <= 0) return;
    var draftYearById = {};
    asArray(playersPayload.players.player).forEach(function (p) {
      if (!p || p.id == null) return;
      var dy = parseInt(p.draft_year || p.draftYear, 10);
      if (!isNaN(dy) && dy > 0) draftYearById[String(p.id)] = dy;
    });
    asArray(rostersPayload.rosters.franchise).forEach(function (fr) {
      asArray(fr && fr.player).forEach(function (p) {
        if (!p || p.id == null) return;
        var dy = draftYearById[String(p.id)];
        // Apply whenever the player has empty contract data AND is in
        // their rookie window — covers both taxi players (MFL suppresses)
        // and just-promoted rookies (MFL doesn't restore contract data
        // on TAXI→ROSTER). Keith 2026-05-18.
        var inRookieWindow = !!dy && (seasonInt - dy) < 3;
        if (!inRookieWindow) return;
        var cy = parseInt(p.contractYear, 10);
        var hasYear = !isNaN(cy) && cy > 0;
        var hasInfo = !!(p.contractInfo && p.contractInfo !== "-");
        if (hasYear && hasInfo) return; // MFL data is complete; skip.
        var yearsRemaining = hasYear
          ? cy
          : Math.max(0, 3 - Math.max(0, seasonInt - dy));
        if (!hasYear && yearsRemaining > 0) {
          p.contractYear = String(yearsRemaining);
        }
        if (!p.contractStatus) {
          // "Rookie-Draft" exactly — not bare "Rookie". Found by a full
          // session regression audit (2026-08-03): isTaxiEligibleFor and the
          // server's _checkR1RookieDemoteGate both require an exact
          // /^rookie-draft$/i match (a cut permanently forfeits taxi
          // eligibility, so "still on the original entry contract" has to be
          // checked precisely — see commit 394948d9). A player MFL leaves
          // blank here (this whole repair fires only when MFL suppressed the
          // contract fields, e.g. right after a taxi promotion) is by
          // definition still on that untouched entry contract, so the
          // synthesized value has to say so exactly, or this repair silently
          // hides the Demote-to-Taxi option for a genuinely eligible rookie.
          // Currently dormant (verified against live rosters: nobody is in
          // this suppressed-data state today), but a real gap the moment MFL
          // does suppress a promoted rookie's fields again.
          p.contractStatus = "Rookie-Draft";
        }
        var salaryNum = parseInt(p.salary, 10) || 0;
        if (yearsRemaining > 0 && salaryNum > 0 && !hasInfo) {
          var sK = Math.max(1, Math.round(salaryNum / 1000));
          var yearParts = [];
          for (var i = 1; i <= yearsRemaining; i += 1) {
            yearParts.push("Y" + i + "-" + sK + "K");
          }
          p.contractInfo =
            "CL " + yearsRemaining +
            "|TCV " + (sK * yearsRemaining) + "K" +
            "|AAV " + sK + "K" +
            "|" + yearParts.join(", ");
        }
      });
    });
  }

  // Trade offers (incoming + outgoing) — used both by views/trade.js for
  // the offer list and by the bottom-nav badge counter on the League tab.
  //
  // Always resolves to { incoming, outgoing, status } where status is one of
  //   "ok"         — the worker answered: the lists are REAL (an empty list is a true "0 offers")
  //   "signed_out" — no/invalid/expired MFL session: the answer is "sign in", NOT an empty inbox
  //   "error"      — the request failed or came back malformed: an explicit load error, NOT an empty inbox
  // The arrays stay present (empty) on the two failure statuses so a count read is safe, but every
  // surface that SHOWS offers must look at `status` first — an unavailable inbox is never displayed as
  // "0 offers" (Keith 2026-09-25).
  function tradeOffersUnavailable(status, message) {
    return { incoming: [], outgoing: [], status: status, error: message || "" };
  }
  function fetchTradeOffers(fid) {
    var stored = getStoredMflUserId && getStoredMflUserId();
    if (!stored) return Promise.resolve(tradeOffersUnavailable("signed_out", "Sign in to view trades"));
    if (!fid) return Promise.resolve(tradeOffersUnavailable("error", "Couldn't tell which team is yours yet"));
    // Listing offers pulls MFL's pendingTrades export AS THE OWNER — the
    // worker returns 401 "missing_owner_session_mfl_user_id" (empty in/out)
    // without it. Forward MFL_USER_ID + YEAR, same as the write/action paths.
    var url = workerUrl("/api/trades/proposals?L=" +
      encodeURIComponent(state.ctx.leagueId) +
      "&YEAR=" + encodeURIComponent(state.ctx.year) +
      "&franchise_id=" + encodeURIComponent(fid) +
      // include_payload=1 → offers carry payload.extension_requests so the trade
      // cards can show pre-trade extensions (the comment-tag isn't written in prod).
      "&include_payload=1");
    url += "&MFL_USER_ID=" + encodeURIComponent(stored);
    return fetch(url, { mode: "cors", credentials: "omit" })
      .then(function (r) {
        if (r.status === 401 || r.status === 403) return tradeOffersUnavailable("signed_out", "Sign in to view trades");
        if (!r.ok) {
          // An older worker answered an expired session as 502 with MFL's own 401 inside; treat that as
          // "sign in" too (it IS a signed-out owner, not a broken feed).
          return r.json().catch(function () { return null; }).then(function (b) {
            var up = Number(b && b.pending_lookup && b.pending_lookup.upstream_status);
            return up === 401 || up === 403
              ? tradeOffersUnavailable("signed_out", "Sign in to view trades")
              : tradeOffersUnavailable("error", "Couldn't load trade offers (HTTP " + r.status + ")");
          });
        }
        return r.json().then(function (j) {
          var why = (j && (j.error || j.reason || j.code)) || "";
          if (j && j.ok === false) {
            return /MFL_USER_ID|owner session|missing_owner_session|unauthenticated|session_expired/i.test(why)
              ? tradeOffersUnavailable("signed_out", "Sign in to view trades")
              : tradeOffersUnavailable("error", "Couldn't load trade offers");
          }
          // A body that doesn't carry both lists is not an empty inbox — it is a bad answer.
          if (!j || !Array.isArray(j.incoming) || !Array.isArray(j.outgoing)) return tradeOffersUnavailable("error", "Couldn't load trade offers");
          return { incoming: j.incoming, outgoing: j.outgoing, status: "ok" };
        });
      })
      .catch(function () { return tradeOffersUnavailable("error", "Couldn't reach the server to load trade offers"); });
  }

  function loadAllData() {
    if (state.loadingPromise) return state.loadingPromise;
    // Reset error tag list so long-lived sessions don't grow it unbounded
    // and so the surface-banner only reflects the current reload's failures.
    state.loadErrors = [];
    // Snapshot the fid active at load start. The trade-bait-notes resolve
    // (the only fid-dependent step) will bail if the user switched teams
    // mid-flight to avoid applying the wrong team's notes.
    var startFid = state.viewerFranchiseId;
    state.loadingPromiseFid = startFid;
    // When this load's MFL reads began: a waiver run after it can have moved
    // players on or off rosters (waiverAvailabilityFor).
    state.rostersReadAt = Date.now();
    // The season first (from MFL, #1237): every read below uses state.ctx.year.
    var p = fetchSeason().then(function () {
      // This season's draftResults is ALSO the newest year of the taxi draft
      // index: one request, shared (it used to be read twice per load).
      var draftNow = fetchJson(mflExportUrl("draftResults"));
      return Promise.all([
      fetchJson(mflExportUrl("league")),
      fetchJson(mflExportUrl("rosters")),
      fetchJson(mflExportUrl("salaries")),
      fetchJson(mflExportUrl("salaryAdjustments")),
      fetchJson(mflExportUrl("players", { DETAILS: 1 })),
      fetchJson(mflExportUrl("tradeBait", { INCLUDE_DRAFT_PICKS: 1 })),
      fetchJson(mflExportUrl("playerScores", { W: "YTD" })).catch(function () { return null; }),
      fetchTagTracking(),
      fetchTagSubmissions(),
      fetchSalaryAdjustmentReport(state.ctx.year),
      // [10] was the 16 stats leaderboards. No screen on a boot path shows
      // them; the screens that do ask (ensureAdvancedStats).
      null,
      fetchRookieProspects(state.ctx.year),
      draftNow,
      fetch(workerUrl("/api/league-events?season=" + encodeURIComponent(state.ctx.year) + "&from=today&limit=30"))
        .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
      fetchMe(),
      fetchHistoricalDraftIndex(state.ctx.year, draftNow),
      // [16] was the taxi call-up counts: My Team and the player sheet ask
      // (ensureTaxiCallups).
      null,
      // [17] the contract-ladder calendar (§C2 MYAC close + the Week 3 / Week 5
      // boundaries + NFL Week 1); [18] acquisition label/date map. Both gate
      // contract-action eligibility (front_office_actions.js), which Home's
      // attention queue counts. A missing boundary is UNRESOLVED, not open —
      // see fetchContractCalendar.
      fetchContractCalendar(state.ctx.year),
      fetchAcquisitionLookup(state.ctx.year),
      fetchInjuries(),
      // [20] was the drop-penalty batch: the player sheet and the Players
      // market ask (ensureCapPenaltyPreview). [21] waiver window (Home's waiver
      // card) — READ-only and fail-open; the waiver READ routes stay live even
      // when the WAIVERS_INAPP_ENABLED write flag is dark, so the UI can
      // always tell the owner what window they're in.
      null,
      fetchWaiverState(true).catch(function () { return null; }),
      // [22] LIVE waiver/FA acquisitions from MFL's own transaction log. The
      // static lookup at [18] is regenerated by hand (the 2026 file was built
      // in March) and therefore cannot know about a claim made this week —
      // which is exactly the population whose contract window we have to get
      // right. Fail-soft to {}: the lookup + the pre-Week-1 inference still
      // answer, and an unresolvable window is refused, never widened.
      fetchWaiverAcquisitionIndex(state.ctx.year),
      // [23] every player's per-week score under THIS league's scoring, straight
      // from MFL, and [24] the worker's "which week is being played" — together
      // the Players market's actual-points source (season_scoring.js). Fail-soft
      // to null: the market then says points are unavailable rather than
      // falling back to a number it can't stand behind.
      fetchJson(mflExportUrl("playerScores", { W: "ALL" })).catch(function () { return null; }),
      fetch(workerUrl("/api/current-lineup-week"), { mode: "cors", credentials: "omit" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return null; })
    ]); }).then(function (results) {
      state.league = results[0];
      state.rosters = results[1];
      state.salaries = results[2];
      state.salaryAdjustments = results[3];
      state.players = results[4];
      // Taxi-contract fallback (mirror of
      // site/rosters/roster_workbench.js repairTaxiContractFallbacks).
      // MFL suppresses contractYear / contractInfo for TAXI-squad
      // players in its rosters payload; without this fallback Tre
      // Harris, Isaac TeSlaa, and ~20 other 2024-2025 rookies surface
      // as "expired" (contractYear=0). Compute years remaining from
      // draft_year per canon §A1 (3yr rookie deals).
      repairTaxiContractsInPlace(state.rosters, state.players, state.ctx.year);
      state.tradeBait = results[5];
      state.playerScoresYtd = results[6];
      state.tagTracking = results[7] || [];
      // Merge: canonical JSON rows + any unratified optimistic entries.
      // An optimistic entry is "ratified" when the canonical list shows
      // the same (player_id, season, submission_kind); after that we
      // drop the optimistic copy. Until then it lives alongside.
      var canonical = results[8] || [];
      var pending = Array.isArray(state.optimisticTagSubmissions) ? state.optimisticTagSubmissions : [];
      var canonKey = {};
      canonical.forEach(function (r) {
        if (!r) return;
        var k = String(r.player_id || "") + "|" + String(r.season || r.year || "") + "|" +
                String(r.submission_kind || r.kind || "tag").toLowerCase();
        canonKey[k] = true;
      });
      var stillPending = [];
      pending.forEach(function (r) {
        var k = String(r.player_id || "") + "|" + String(r.season || r.year || "") + "|" +
                String(r.submission_kind || r.kind || "tag").toLowerCase();
        if (!canonKey[k]) stillPending.push(r);
      });
      state.optimisticTagSubmissions = stillPending;
      state.tagSubmissions = canonical.concat(stillPending);
      state.salaryAdjustmentReport = results[9] || [];
      // results[10] (leaderboards) and [16] (taxi call-ups): see ensureAdvancedStats / ensureTaxiCallups.
      state.rookieProspects = results[11] || [];
      state.draftResults = results[12] || null;
      state.leagueEvents = results[13] || null;
      state.historicalDraftByPid = results[15] || {};
      state.contractLadder = results[17] || emptyContractLadder();
      state.contractDeadline = state.contractLadder.contractDeadline || "";
      state.acquisitionByKey = results[18] || {};
      state.acquisitionFromTxByKey = results[22] || {};
      state.playerScoresAll = results[23] || null;
      state.playerScoresAllAt = results[23] ? Date.now() : 0;
      state.lineupWeekResolution = (results[24] && results[24].ok) ? results[24] : null;
      state._seasonScoringCache = null;
      // results[19] is { byPid, ok, rows } — the readable/empty/unknown split.
      // No `|| {}` shortcut on the envelope: a missing envelope is unknown, and
      // unknown must NOT land in state as ok:true with an empty map.
      var injuriesResp = results[19] || { byPid: {}, ok: false, rows: 0 };
      state.injuriesByPid = injuriesResp.byPid || {};
      state.injuriesFeedOk = injuriesResp.ok === true;
      state.injuriesRowCount = safeInt(injuriesResp.rows, 0);
      // The week-keyed injury model the SCORES view reads (see
      // UPSLive.createInjuryStore): bucketed by season + the payload's own week,
      // queried by season + week + player. injuriesByPid above stays the
      // "current designation" map the IR / contracts views already use.
      try {
        if (window.UPSLive && window.UPSLive.createInjuryStore) {
          if (!state.injuryStore) state.injuryStore = window.UPSLive.createInjuryStore();
          if (injuriesResp.payload) state.injuryStore.put(injuriesResp.payload, { season: state.ctx.year });
        }
      } catch (_) { /* a store failure must never break boot; the scoreboard then shows no designation */ }
      // results[20] (drop-penalty batch): see ensureCapPenaltyPreview.
      parseLeague();
      resolveViewerFranchise(results[14]);
      // reconcileWaiverPlanAfterRun() also runs the instant fetchWaiverState
      // resolves (see that function) — but at COLD BOOT that fetch is one of
      // ~20 fired in parallel above, so it typically resolves BEFORE this line,
      // while state.viewerFranchiseId is still whatever it was before this
      // load (usually blank). waiverPlanKey() folds the fid into the
      // localStorage key, so that earlier call reconciles the WRONG (or an
      // empty "none") slot and silently no-ops on the real one — the plan
      // read/write key changes under it the instant the line above runs. Re-run
      // it now that the fid is actually known, so cold boot gets the same
      // correct behavior the foreground-resume path already had for free.
      reconcileWaiverPlanAfterRun();
      // Now that we know the viewer franchise, fetch their UPS-side trade
      // bait notes (D1-backed). Keep state.loaded=true regardless so a
      // notes-endpoint failure doesn't gate the rest of the app.
      var notesFid = state.viewerFranchiseId;
      return Promise.all([
        fetchTradeBaitNotes(notesFid),
        fetchTradeOffers(notesFid)
      ]).then(function (pair) {
        // Race guard: if user switched teams while these were in flight,
        // discard the responses — a fresh reload is or will be running.
        if (state.viewerFranchiseId === notesFid) {
          state.tradeBaitNotes = pair[0] || {};
          state.tradeOffers = pair[1] || tradeOffersUnavailable("error", "Couldn't load trade offers");
        }
        state.loaded = true;
        return state;
      });
    });
    state.loadingPromise = p;
    return p;
  }

  // Re-fetch league data after a roster mutation. Same shape as loadAllData
  // but skips the franchise resolution (we already know the viewer).
  // opts.refresh: the owner asked for fresh data (pull-to-refresh, Refresh data),
  // not the reload after a move — see the refresh rule at lazyRead.
  var refreshGen = 0;   // bumped by every owner-asked refresh and by sign-out; views drop their own copies on a change
  function reloadData(opts) {
    var ownerRefresh = !!(opts && opts.refresh);
    freshReadsUntil = Date.now() + FRESH_READ_MS;   // the reload after a move reads the roster fresh (see mflExportUrl)
    state.loadingPromise = null;
    state.loaded = false;
    // rosterOwnership() is keyed on the state.rosters object, so it rebuilds by
    // itself when loadAllData replaces it. Dropping it here as well just frees it.
    state._rosterOwnershipCache = null;
    state._ytdScoresCache = null;
    state._seasonScoringCache = null;
    // Invalidate the player sheet's bundleCache so stats reflect any
    // contract changes that just happened. The sheet module exposes
    // clearCache() once player_sheet.js has loaded.
    if (window.UPS_MOBILE && window.UPS_MOBILE.sheet && window.UPS_MOBILE.sheet.clearCache) {
      window.UPS_MOBILE.sheet.clearCache();
    }
    if (ownerRefresh) refreshGen += 1;
    // A move can change drop penalties and call-up counts, so those copies go, and if this load had read them they
    // are asked for again alongside the reload. Until they land they read as "not back yet", never the pre-move
    // numbers. An owner refresh also drops the leaderboards; the next screen that needs them asks again.
    var had = dropLazyReads(ownerRefresh ? null : ["capPenalty", "taxiCallups"]);
    var redoCap = had.indexOf("capPenalty") >= 0, redoTaxi = had.indexOf("taxiCallups") >= 0;
    if (redoCap) { state.capPenaltyByPid = null; state.capPenaltyMeta = null; }
    if (redoTaxi) { state.taxiCallupsByPid = null; state.taxiCallupsOk = null; }
    var load = loadAllData();
    if (redoCap) ensureCapPenaltyPreview();
    if (redoTaxi) ensureTaxiCallups();
    return load;
  }

  function parseLeague() {
    if (!state.league || !state.league.league) return;
    var lg = state.league.league;
    state.capAmount = Number(lg.salaryCapAmount || 0) || 0;
    state.franchises = asArray(lg.franchises && lg.franchises.franchise).map(function (f) {
      return {
        id: pad4(f.id),
        name: safeStr(f.name),
        // abbrev is REQUIRED for the extension-block helpers — teamIdentityTokenMap
        // reads team.name AND team.abbrev to build the matching token set. For
        // HammerTime, abbrev is the emoji "🔨 ⏰" which IS the literal Ext: token
        // appearing in contractInfo, so omitting it leaks RULE-EXT-003.
        abbrev: safeStr(f.abbrev),
        icon: safeStr(f.icon),
        logo: safeStr(f.logo),
        owner: safeStr(f.owner_name)
      };
    });
  }

  // findFranchiseById — mobile equivalent of desktop's findTeamById.
  // Used by extensionBlockedByCurrentOwner to resolve player.fid to the
  // current owning franchise's identity tokens.
  function findFranchiseById(fid) {
    var id = pad4(fid);
    if (!id) return null;
    for (var i = 0; i < state.franchises.length; i += 1) {
      if (pad4(state.franchises[i] && state.franchises[i].id) === id) return state.franchises[i];
    }
    return null;
  }

  // acquisitionForPlayer — resolve a roster player to their acquisition
  // { label, date }. front_office_actions.js reads this to gate the MYAC
  // fresh-FA-auction branch and the pre-season waiver ladder; null when neither
  // source knows the player (→ MYAC's ERA/FAA status branches still work).
  //
  // Two sources, newest wins: MFL's live transaction log (waiver / FA adds,
  // always current) and the static commish lookup (every acquisition KIND,
  // including trades and auctions, but only as fresh as its last rebuild).
  // Comparing ISO dates is enough — a trade recorded after a waiver claim is
  // the later acquisition and must take precedence, and vice versa.
  function acquisitionForPlayer(fid, pid) {
    var key = pad4(fid) + ":" + safeStr(pid).replace(/\D/g, "");
    var stat = (state.acquisitionByKey || {})[key] || null;
    var live = (state.acquisitionFromTxByKey || {})[key] || null;
    if (live && stat) return safeStr(live.date) >= safeStr(stat.date) ? live : stat;
    return live || stat || null;
  }

  function resolveViewerFranchise(meResp) {
    // Priority: (1) /api/me, (2) localStorage rdh_my_fid (shared with desktop hubs),
    // (3) MFL_LAST_LOGIN_FRANCHISE_ID cookie, (4) MFL_USER_ID cookie match.
    //
    // isCommish / realFranchiseId (Keith 2026-08-03, "can I as commish act on
    // mobile on behalf of another owner"): captured from the RAW /api/me
    // response BEFORE the "drop 0000" logic below, so they reflect the true
    // logged-in identity regardless of which team is currently being viewed.
    //
    // = meResp.is_commish, i.e. the server's commish ALLOWLIST check
    // ("0008,0000" — Keith's own playing team + the dedicated MFL commish
    // pseudo-login). This was ORIGINALLY narrowed to require realFranchiseId
    // === "0000" exactly, to honor Keith's separate standing rule that his
    // regular 0008 login should behave as a plain owner elsewhere in the app
    // ("when im 0008 I dont want commish functionality, i want to be a
    // regular owner" — desktop's viewerIsAdmin makes the same distinction).
    // Keith then asked specifically for Switch Team to work "whether logged
    // in as commish or not" (2026-08-03) — i.e. reachable from 0008 too, so
    // he isn't forced to log out and back in as 0000 just to help another
    // owner. That widens ONLY this one capability back to the full allowlist;
    // it does not reopen any other commish-gated behavior, since isCommish
    // has no other consumer in this file.
    state.realFranchiseId = meResp && meResp.franchise_id ? pad4(meResp.franchise_id) : "";
    state.isCommish = !!(meResp && meResp.is_commish);
    var fid = "";
    if (meResp && meResp.configured && meResp.franchise_id) fid = pad4(meResp.franchise_id);
    // The commish login (0000) isn't a playing team — pinning the viewer to it
    // makes every roster / trade / offer fetch come back empty. Drop it so we
    // fall through to the remembered team (rdh_my_fid) or the franchise picker;
    // the commish then picks which team to act as (Keith 2026-06-11, mirrors the
    // desktop FO "Acting as" switcher). switchTeam() already re-opens the picker.
    if (fid === "0000") fid = "";
    if (!fid) {
      try {
        var ls = window.localStorage && window.localStorage.getItem("rdh_my_fid");
        if (ls) fid = pad4(ls);
      } catch (e) {}
    }
    if (!fid) {
      var lastLogin = readCookie("MFL_LAST_LOGIN_FRANCHISE_ID");
      if (lastLogin) fid = pad4(lastLogin);
    }
    if (!fid && state.league) {
      var fr = asArray(state.league.league && state.league.league.franchises && state.league.league.franchises.franchise);
      var userId = readCookie("MFL_USER_ID");
      if (userId) {
        for (var i = 0; i < fr.length; i++) {
          var owner = safeStr(fr[i].username || fr[i].owner_id || fr[i].owner_name);
          if (owner && owner.indexOf(userId) !== -1) {
            fid = pad4(fr[i].id);
            break;
          }
        }
      }
    }
    // Validate the resolved fid against this league's franchise list.
    // Stored rdh_my_fid persists across leagues and across reloads — if the
    // user opened a different ?L=... that fid won't exist here, so drop it
    // and fall through to the franchise picker rather than rendering an
    // empty roster + broken cap card.
    var match = fid ? state.franchises.find(function (f) { return f.id === fid; }) : null;
    if (fid && !match) {
      try { window.localStorage && window.localStorage.removeItem("rdh_my_fid"); } catch (e) {}
      fid = "";
    }
    state.viewerFranchiseId = fid;
    state.viewerFranchise = match || null;
    state.meConfigured = !!(meResp && meResp.configured);
    if (fid) {
      try { window.localStorage && window.localStorage.setItem("rdh_my_fid", fid); } catch (e) {}
    }
  }

  // Drop-penalty: delegate to the verbatim Front Office mirror so mobile
  // shows the exact same number a UPS owner sees on the desktop Roster
  // Workbench Front Office tab. Source-of-truth lives in
  // site/m/front_office_penalty.js (verbatim from roster_workbench.js).
  // Never reimplement the rules here — fix in the mirror file (and keep
  // it in sync with desktop).
  function dropPenaltyFor(rosterRow, season) {
    if (!rosterRow) return null;
    if (!window.UPS_FRONT_OFFICE || !window.UPS_FRONT_OFFICE.dropPenaltyFor) return null;
    return window.UPS_FRONT_OFFICE.dropPenaltyFor(rosterRow, season);
  }

  // Authoritative penalty row for one player straight from the cached
  // /api/cap-penalty/preview batch, or null if the batch hasn't landed.
  // Callers that just need "is this number trustworthy?" check truthiness;
  // dropPenaltyFor() already prefers this internally and only falls back to
  // the local estimate when it's null.
  function capPenaltyFor(playerId) {
    var map = state.capPenaltyByPid;
    if (!map) return null;
    return map[String(playerId).replace(/\D/g, "")] || null;
  }

  // ---------- Trade Bait helpers ----------
  // Canonical MFL shape (verified 2026-05-15):
  //   { tradeBaits: { tradeBait: [{ franchise_id, willGiveUp, inExchangeFor, timestamp }, ...] } }
  // willGiveUp is a CSV that can include:
  //   - player IDs (e.g. "13113")
  //   - DP_RR_PP for current-year picks (round-1, pick-1 from MFL convention)
  //   - FP_FFFF_YYYY_R for future picks (franchise, year, round)
  //   - BB_NN for blind-bid dollars
  function _tradeBaitEntries() {
    if (!state.tradeBait) return [];
    // Be defensive about both pluralized and singular root keys, since some
    // MFL endpoints return the data wrapped differently across years.
    var t = state.tradeBait;
    var root = (t.tradeBaits && t.tradeBaits.tradeBait) ||
               (t.tradeBait && t.tradeBait.tradeBait) ||
               (t.tradeBait) ||
               t;
    return asArray(root);
  }
  function getMyTradeBaitIds() {
    // Returns Set of player-id-only entries (excludes draft picks + BB$).
    var ids = new Set();
    var fid = state.viewerFranchiseId;
    if (!fid) return ids;
    _tradeBaitEntries().forEach(function (e) {
      if (!e) return;
      if (pad4(e.franchise_id || e.id || "") !== fid) return;
      var csv = safeStr(e.willGiveUp || e.will_give_up || "");
      csv.split(",").forEach(function (id) {
        var t = id.trim();
        // Skip draft pick + blind-bid tokens — they're not real player IDs.
        if (t && t.indexOf("DP_") !== 0 && t.indexOf("FP_") !== 0 && t.indexOf("BB_") !== 0) {
          ids.add(t);
        }
      });
    });
    return ids;
  }
  // Roster-level contract limits — verbatim mirror of desktop's
  // contractLimitSummaryForPlayers (roster_workbench.js:814-830). Per §6G:
  //   loaded ≤ 5 (FL/BL combined: MYAC + Ext2 + Restructure)
  //   threeYearNonRookie ≤ 6 (excludes rookie 3-yr deals)
  //
  // Per Keith 2026-05-16: the 3-year cap counts contracts with YEARS
  // REMAINING == 3 (i.e. newly-signed 3-year MYACs that haven't played
  // a year yet), not original contract length. A 3-year MYAC signed in
  // 2025 has years=2 going into 2026 and stops counting. Pre-FA-auction
  // in any given year the count is always 0 (no fresh 3-year deals yet).
  // This is the intended behavior — the cap exists to throttle MYAC
  // submissions in a single window, not to count every multi-year deal
  // in the league's history.
  function contractLimitsFor(fid) {
    var rows = getRosterFor(fid);
    var threeYearNonRookie = 0;
    var loaded = 0;
    rows.forEach(function (r) {
      if (!r) return;
      var t = safeStr(r.contractStatus).toLowerCase().replace(/[^a-z0-9]/g, "");
      var isRookie = t.indexOf("rookie") !== -1 || t === "r" || /^r-/.test(t);
      var isLoaded =
        t === "fl" ||
        t === "bl" ||
        // New canonical vocab loads contracts via a `-FL`/`-BL` SUFFIX on
        // the base type (e.g. `Vet-FAA-FL`). `t` has non-alnums stripped
        // above, so the suffix collapses to a TRAILING `fl`/`bl`. Mirror
        // of roster_workbench.js contractBucket() -fl/-bl suffix matching.
        /fl$/.test(t) ||
        /bl$/.test(t) ||
        t.indexOf("frontloaded") !== -1 ||
        t.indexOf("backloaded") !== -1;
      if (safeInt(r.contractYear, 0) === 3 && !isRookie) threeYearNonRookie += 1;
      if (isLoaded) loaded += 1;
    });
    return { loaded: loaded, threeYearNonRookie: threeYearNonRookie };
  }

  // ══ Roster ownership: the ONE answer every mobile surface reads ═══════
  // Who owns a player, from LIVE MFL rosters (state.rosters, the TYPE=rosters
  // read loadAllData makes at boot and on every reloadData). The Players list,
  // the player sheet, global search and the waiver Bid / Add controls all read
  // it through DATA.rosterOwnership() / DATA.ownerOfPid() — and so does the
  // Stats list (views/stats.js), which used to carry its own copy (#1203).
  //
  // fetchJson returns null on ANY failure, and MFL can also answer with an
  // empty or partial payload (a franchise missing, or listed with no players).
  // On 2026-10-09, with that read failed, the Players tab listed EVERY player as
  // a free agent, Jeremiyah Love (Cleon Ca$h's) included, and his sheet said
  // "Free agent — no contract on file" and offered Bid. So:
  //   - a player FOUND on a roster is that franchise's (positive evidence);
  //   - a player on NO roster is a free agent ONLY when the read is CONFIRMED
  //     COMPLETE: state.franchises (the league export) is non-empty and every
  //     franchise in it is present with at least one player;
  //   - otherwise his ownership is UNKNOWN: never "FA", never offered an add,
  //     a bid or an FCFS claim.
  // Cached on the state.rosters / state.franchises OBJECTS themselves, so the
  // reload that replaces them rebuilds it (a trade or claim shows its new owner,
  // and a complete read restores free agents). There is no flag to forget, and
  // a render while the reload is still running can't re-cache the old copy.
  //   → { readable, complete, missing: [fid…], byPid: {pid: fid}, pids: Set }
  function rosterOwnership() {
    var src = state.rosters, fr = state.franchises || [];
    var c = state._rosterOwnershipCache;
    if (c && c.src === src && c.fr === fr) return c.own;
    var rs = src && src.rosters;
    var byPid = {}, pids = new Set(), count = {};
    if (rs) {
      asArray(rs.franchise).forEach(function (f) {
        var fid = pad4(f && f.id);
        if (!fid) return;
        asArray(f.player).forEach(function (p) {
          var pid = safeStr(p && p.id);
          if (!pid) return;
          byPid[pid] = fid;
          pids.add(pid);
          count[fid] = (count[fid] || 0) + 1;
        });
      });
    }
    var missing = [];
    fr.forEach(function (f) {
      var fid = pad4(f && f.id);
      if (!(count[fid] > 0)) missing.push(fid);
    });
    var own = {
      readable: !!rs,
      complete: !!rs && fr.length > 0 && missing.length === 0,
      missing: missing,
      byPid: byPid,
      pids: pids
    };
    state._rosterOwnershipCache = { src: src, fr: fr, own: own };
    return own;
  }
  // One player's owner under the rule above:
  //   { known: true, free: false, fid, name }  on a roster
  //   { known: true, free: true,  fid: "" }    a CONFIRMED free agent
  //   { known: false, free: false, fid: "" }   ownership unknown
  function ownerOfPid(pid) {
    // No id → unknown. Looking up "" read as a CONFIRMED free agent whenever the
    // rosters were complete (3 Stats rows carried no MFL id on 2026-10-09).
    if (!safeStr(pid)) return { known: false, free: false, fid: "" };
    var own = rosterOwnership();
    var fid = own.byPid[safeStr(pid)] || "";
    if (fid) {
      var f = findFranchiseById(fid);
      return { known: true, free: false, fid: fid, name: (f && f.name) || "" };
    }
    return own.complete
      ? { known: true, free: true, fid: "" }
      : { known: false, free: false, fid: "" };
  }

  // Every pid on ANY franchise's roster: positive evidence only. NOT a
  // free-agent test: a pid missing from this Set is a free agent only when
  // rosterOwnership().complete (see above).
  function getAllRosteredPids() {
    return rosterOwnership().pids;
  }

  // Build a Set of pids on the VIEWER'S OWN roster only — contrast with
  // getAllRosteredPids just above, which spans every franchise. Feeds the
  // Claims screen's roster-membership sweep (players.js sweepResolvedPicks):
  // a player can't simultaneously be "still awaiting a bid result" and
  // "already on my own roster", so this is an independent, unambiguous
  // signal that a staged claim already resolved.
  //
  // CORRECTION (2026-08-09, supersedes the note this replaces). The original
  // comment here claimed MFL's pendingWaivers export "keeps echoing an
  // already-processed round back". That is FALSE and was never verified: a
  // live authenticated read of TYPE=pendingWaivers for this league, taken
  // hours after a processed run, returned literally
  // {"version":"1.0","pendingWaivers":{},"encoding":"utf-8"} — MFL had
  // correctly cleared the round and was holding nothing.
  //
  // The stale thing is entirely on OUR side: the LOCAL draft plan persisted
  // under waiverPlanKey(), which outlives the run, plus two client guards that
  // between them stop it ever being reconciled away —
  //   1. players.js openClaimsScreen() only seed-fetches /pending when NOTHING
  //      is staged locally, so a stale staged claim suppresses the very read
  //      that would correct it; and
  //   2. players.js checkMflHoldingsChanged() returns early when the stored
  //      basis is null — which is exactly what a plan restored from a v1/v2
  //      on-disk record has (see getWaiverPlan below) — and even with a basis,
  //      a cold-restored plan reads as dirty (waiverPlanVerified is
  //      session-only), and the dirty branch only shows a banner.
  //
  // So this Set is a complementary FAST PATH for the WIN case: it can clear a
  // won pick the instant roster data shows it, without waiting on anything
  // else. It cannot see a LOST bid at all — the player never lands on the
  // roster — which is why the authoritative signal is the league-wide
  // last-run marker (waiverLastRun below), and this is the useful shortcut
  // beside it, not the primary mechanism.
  //
  // Reads the same state.rosters loadAllData() already fetched — no new
  // network call for the common case. Deliberately uncached (unlike
  // getAllRosteredPids): called rarely, and a stale cached Set would defeat
  // the point right after a reload.
  function getOwnRosteredPids() {
    var ids = new Set();
    if (!state.rosters || !state.rosters.rosters || !state.viewerFranchiseId) return ids;
    var fr = asArray(state.rosters.rosters.franchise);
    fr.forEach(function (f) {
      if (!f || pad4(f.id) !== pad4(state.viewerFranchiseId)) return;
      asArray(f.player).forEach(function (p) {
        if (p && p.id) ids.add(String(p.id));
      });
    });
    return ids;
  }

  // Build a map of pid → YTD score (number).
  function getYtdScoresMap() {
    if (state._ytdScoresCache) return state._ytdScoresCache;
    var map = {};
    if (state.playerScoresYtd && state.playerScoresYtd.playerScores) {
      asArray(state.playerScoresYtd.playerScores.playerScore).forEach(function (ps) {
        if (!ps || !ps.id) return;
        var n = Number(ps.score);
        map[String(ps.id)] = isFinite(n) ? n : 0;
      });
    }
    state._ytdScoresCache = map;
    return map;
  }

  // MFL's own league-scored season totals — the Players market's actual-points
  // source. See site/m/season_scoring.js for the rules: "Season" is MFL's
  // W=YTD with a week in progress included; only the last-N windows are
  // limited to final weeks. known:false when MFL's scoring didn't load:
  // callers show "unavailable".
  function getSeasonScoring() {
    if (state._seasonScoringCache) return state._seasonScoringCache;
    var SS = window.UPS_MOBILE_SEASON_SCORING;
    var out;
    if (!SS) {
      out = { known: false, reason: "module_missing", latestWeek: 0, seasonWeeks: [],
              finalKnown: false, finalThrough: 0, finalWeeks: [], liveWeeks: [], byPid: {},
              windowFor: function () { return {}; } };
    } else {
      // season: the export must be THIS season's (a 2026 payload read as 2027
      // would show last season's points as this season's).
      out = SS.build(state.playerScoresAll, { completedWeek: SS.completedWeekFrom(state.lineupWeekResolution),
                                              season: safeInt(state.ctx && state.ctx.year, 0) });
    }
    out.season = safeInt(state.ctx && state.ctx.year, 0);
    out.fetchedAt = state.playerScoresAllAt || 0;
    state._seasonScoringCache = out;
    return out;
  }

  // Re-read the two season-scoring inputs once they are older than maxAgeMs.
  // MFL's YTD moves while games are being played, and the boot read is the
  // only other one — a Players screen left open since the morning would keep
  // the morning's totals all afternoon. Resolves true only when the numbers
  // actually changed (the caller re-renders), false otherwise.
  //   - A failed or error-envelope W=ALL read changes NOTHING: the numbers on
  //     screen and their older "as of" time both stay, so staleness shows.
  //   - The week check is replaced together with the scores, failure included:
  //     a stale "Week 4 is live" must not label scores read after it ended.
  //   - At most one attempt a minute (the worker caches MFL for 60s anyway),
  //     so a search box re-rendering per keystroke can't hammer a dead MFL.
  var seasonScoringRefresh = null, seasonScoringTriedAt = 0;
  function refreshSeasonScoringIfStale(maxAgeMs) {
    if (seasonScoringRefresh) return seasonScoringRefresh;
    var now = Date.now();
    if (!state.loaded) return Promise.resolve(false);
    if (state.playerScoresAllAt && now - state.playerScoresAllAt < maxAgeMs) return Promise.resolve(false);
    if (now - seasonScoringTriedAt < 60000) return Promise.resolve(false);
    seasonScoringTriedAt = now;
    seasonScoringRefresh = Promise.all([
      fetchJson(mflExportUrl("playerScores", { W: "ALL" })).catch(function () { return null; }),
      fetch(workerUrl("/api/current-lineup-week"), { mode: "cors", credentials: "omit" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return null; })
    ]).then(function (res) {
      seasonScoringRefresh = null;
      var payload = res[0];
      if (!payload || payload.error || !payload.playerScoresAllWeeks) return false;
      var wk = (res[1] && res[1].ok) ? res[1] : null;
      var changed = JSON.stringify(payload) !== JSON.stringify(state.playerScoresAll) ||
        JSON.stringify(wk) !== JSON.stringify(state.lineupWeekResolution);
      state.playerScoresAll = payload;
      state.playerScoresAllAt = Date.now();
      state.lineupWeekResolution = wk;
      state._seasonScoringCache = null;
      // Every open surface showing these points follows the new read (the
      // player sheet; Search) — not only the screen that asked for it.
      if (changed) { try { window.dispatchEvent(new Event("ups-season-scoring-changed")); } catch (e) {} }
      return changed;
    }, function () { seasonScoringRefresh = null; return false; });
    return seasonScoringRefresh;
  }

  function getMyTradeBaitNoteFor(pid) {
    if (!state.tradeBaitNotes) return "";
    return safeStr(state.tradeBaitNotes[String(pid)] || "");
  }

  function getMyTradeBaitLookingFor() {
    var fid = state.viewerFranchiseId;
    if (!fid) return "";
    var entries = _tradeBaitEntries();
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (!e) continue;
      if (pad4(e.franchise_id || e.id || "") === fid) {
        // MFL field is `inExchangeFor`; older legacy aliases kept as fallbacks.
        return safeStr(e.inExchangeFor || e.willTake || e.willTakeText || e.WILL_TAKE_TEXT || e.lookingFor || "");
      }
    }
    return "";
  }

  // Format a willGiveUp token for display:
  //   "13113"               → player name (looked up)
  //   "DP_02_05"            → "2026 R3.06" (MFL uses round-1/pick-1)
  //   "FP_0005_2027_2"      → "2027 R2 (from 0005)"
  //   "BB_10"               → "$10 BB$"
  function describeTradeBaitToken(token, year) {
    var t = safeStr(token);
    if (!t) return "";
    if (t.indexOf("DP_") === 0) {
      var parts = t.split("_");
      var r = parseInt(parts[1], 10) + 1;
      var p = parseInt(parts[2], 10) + 1;
      return safeStr(year) + " R" + r + (isFinite(p) ? "." + (p < 10 ? "0" : "") + p : "");
    }
    if (t.indexOf("FP_") === 0) {
      var p2 = t.split("_");
      // FP_FFFF_YYYY_R — round IS actual round here. Show the originating
      // franchise's NAME, not the raw id (Keith 2026-06-11) — mirrors
      // team_operations.js. Falls back to the id if the franchise isn't found.
      var fromFr = findFranchiseById(p2[1]);
      var fromLabel = (fromFr && fromFr.name) ? fromFr.name : p2[1];
      return p2[2] + " R" + p2[3] + " (from " + fromLabel + ")";
    }
    if (t.indexOf("BB_") === 0) {
      return "$" + t.slice(3) + " BB$";
    }
    // Player ID — look up name.
    var p = playerById(t);
    if (!p) return "Player " + t;
    var raw = safeStr(p.name);
    if (raw.indexOf(",") >= 0) {
      var nameParts = raw.split(",");
      return ((nameParts[1] || "").trim() + " " + (nameParts[0] || "").trim()).trim();
    }
    return raw;
  }

  // ---------- Submit actions (mirror desktop endpoints exactly) ----------
  var SIGNIN_AGAIN = "Your app sign-in expired. Open the MFL site and tap “Switch to App View” to refresh your session, then try again.";

  // What happened to a write: refused, failed (never sent) or unsure (item 6,
  // site/shared/write_result.js). If that file didn't load, nothing is claimed.
  function readWrite(status, body) {
    var R = window.UPS_WRITE_RESULT;
    var o = R ? R.read({ status: status, body: body }) : { kind: "unsure", why: "", reason: "" };
    if (o.why === "signin") o.reason = SIGNIN_AGAIN;
    return o;
  }
  // One line for a failed drop / IR / taxi request. An error with no outcome on
  // it came from the connection dropping, so the result is unknown.
  function writeProblem(noun, err) {
    var o = (err && err.outcome) || { kind: "unsure", reason: "" };
    var R = window.UPS_WRITE_RESULT;
    return R ? R.say(noun, o) : "Couldn’t confirm the " + noun + ". Check MFL before you try again.";
  }

  function postJson(url, payload) {
    return fetch(url, {
      method: "POST",
      mode: "cors",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload || {})
    }).then(function (r) {
      return r.text().then(function (body) {
        var parsed = null;
        try { parsed = body ? JSON.parse(body) : null; } catch (e) {}
        if (!r.ok) {
          // Expired/absent app sign-in: the worker can't act as this owner, so
          // every owner write (drop/taxi/IR/lineup/trade/OTB) 4xx's with
          // MISSING_VIEWER_COOKIE. Translate that ONE technical error into a
          // mobile-actionable message — the fix is re-doing "Switch to App
          // View", not "refresh the page" as the raw worker text says. (Keith
          // 2026-07-20: HammerTime's drop button "didn't work" = a stale token.)
          var rawErr = String((parsed && (parsed.error || parsed.message)) || "");
          if ((parsed && parsed.error_code === "MISSING_VIEWER_COOKIE") ||
              /missing mfl owner session|forwards your mfl_user_id/i.test(rawErr)) {
            var authErr = new Error(SIGNIN_AGAIN);
            authErr.ownerAuthExpired = true;
            authErr.outcome = { kind: "failed", why: "signin", reason: SIGNIN_AGAIN };
            throw authErr;
          }
          var msg = rawErr || ("HTTP " + r.status);
          var failErr = new Error(msg);
          failErr.outcome = readWrite(r.status, parsed);
          throw failErr;
        }
        return parsed || {};
      });
    });
  }

  // Drop — mirrors roster_workbench.js:10794 submitRosterMove.
  // POST {worker}/roster-workbench/action with action=drop_player.
  function submitDrop(playerId, playerName) {
    var fid = state.viewerFranchiseId;
    var notSent = function (text) {
      var e = new Error(text);
      e.outcome = { kind: "failed", why: "", reason: text };
      return Promise.reject(e);
    };
    if (!fid) return notSent("Your team hasn’t loaded yet. Reload and try again.");
    if (state.busyActionKey) return notSent("Another move is still sending. Wait for it to finish.");
    state.busyActionKey = "drop:" + playerId;
    // Forward viewer's MFL_USER_ID via query param — required for
    // owner-restricted writes (drop_player, taxi_squad, ir). Without
    // this the worker can only use env.MFL_COOKIE (commish) which
    // silently no-ops. Same pattern desktop uses via appendViewerSessionQuery.
    var url = workerUrl("/roster-workbench/action");
    var stored = getStoredMflUserId();
    if (stored) url += (url.indexOf("?") >= 0 ? "&" : "?") + "MFL_USER_ID=" + encodeURIComponent(stored);
    return postJson(url, {
      action: "drop_player",
      league_id: state.ctx.leagueId,
      season: state.ctx.year,
      franchise_id: fid,
      player_id: String(playerId)
    }).then(function (resp) {
      state.busyActionKey = "";
      if (!resp || resp.ok !== true) {
        var odd = new Error("The drop was not confirmed.");
        odd.outcome = readWrite(200, resp && resp.ok === false ? resp : null);
        throw odd;
      }
      return resp;
    }).catch(function (e) {
      state.busyActionKey = "";
      throw e;
    });
  }

  // Toggle a player on/off the On-the-Block list.
  // /api/submit-trade-bait is a BULK OVERWRITE — we read the current list,
  // flip the player, and re-submit. Preserves lookingFor + other players'
  // notes. Accepts an optional per-player note when adding/updating.
  //
  // Args:
  //   playerId — pid to toggle
  //   playerName — display name (used in toast/Discord)
  //   opts.action — "add" | "remove" | undefined (auto-toggle based on current state)
  //   opts.note — string note to attach when adding/updating. Empty string = clear.
  function submitOTBToggle(playerId, playerName, opts) {
    opts = opts || {};
    var fid = state.viewerFranchiseId;
    if (!fid) return Promise.reject(new Error("No franchise"));
    if (state.busyActionKey) return Promise.reject(new Error("Another action is in progress"));
    state.busyActionKey = "otb:" + playerId;
    var pid = String(playerId);
    var current = getMyTradeBaitIds();
    var willBeOn;
    if (opts.action === "add") willBeOn = true;
    else if (opts.action === "remove") willBeOn = false;
    else willBeOn = !current.has(pid);
    if (willBeOn) current.add(pid);
    else current.delete(pid);
    var willGiveUp = [];
    current.forEach(function (id) { willGiveUp.push(id); });
    var playerNames = {};
    willGiveUp.forEach(function (id) {
      var p = playerById(id);
      playerNames[id] = safeStr(p && p.name) || id;
    });
    // Preserve existing notes for OTHER players. Only mutate the toggled
    // player's entry. If removing, drop the entry. If adding with no new
    // note text supplied, retain any existing note for that pid.
    var notes = {};
    var existing = state.tradeBaitNotes || {};
    Object.keys(existing).forEach(function (k) {
      if (k !== pid && current.has(k)) notes[k] = existing[k];
    });
    if (willBeOn) {
      if (typeof opts.note === "string") {
        // Caller passed an explicit note (possibly empty string to clear).
        if (opts.note) notes[pid] = opts.note;
      } else if (existing[pid]) {
        // No new note supplied — retain prior note if any.
        notes[pid] = existing[pid];
      }
    }
    var franchiseName = state.viewerFranchise && state.viewerFranchise.name || "";
    var lookingFor = getMyTradeBaitLookingFor();
    // Forward the stored sign-in token — the worker's owner-identity gate
    // 401s without it ("MFL_USER_ID cookie required"). Every other mobile
    // write appends this; its absence here is why Add-to-Block always
    // failed on mobile (Shawn Blake / Puka, 2026-07-20).
    var otbUrl = workerUrl("/api/submit-trade-bait");
    var storedTok = getStoredMflUserId();
    if (storedTok) otbUrl += "?MFL_USER_ID=" + encodeURIComponent(storedTok);
    return postJson(otbUrl, {
      franchiseId: fid,
      franchiseName: franchiseName,
      willGiveUp: willGiveUp,
      lookingFor: lookingFor,
      notes: notes,
      playerNames: playerNames
    }).then(function (resp) {
      state.busyActionKey = "";
      return { resp: resp, isOnBlock: willBeOn, note: notes[pid] || "" };
    }).catch(function (e) {
      state.busyActionKey = "";
      throw e;
    });
  }

  // ---------- Waivers: in-app BBID claims + FCFS adds ----------
  // Contract: worker owns ALL waiver truth. We never re-derive run times,
  // blackout spans, bid minimums or round counts — they come from
  // GET /api/waivers/state, which itself mirrors MFL's league calendar.
  //
  // Auth: owner identity is the stored MFL_USER_ID forwarded as a query param,
  // exactly like submitDrop. Mobile never uses an APIKEY. Every fetch is
  // credentials:"omit" — the worker answers with ACAO `*`, which the browser
  // rejects outright on a credentialed cross-origin request.
  function waiverUrl(path) {
    var url = workerUrl(path) +
      "?L=" + encodeURIComponent(state.ctx.leagueId) +
      "&YEAR=" + encodeURIComponent(state.ctx.year);
    var stored = getStoredMflUserId();
    // /state is public but returns the `viewer` block when it can identify us;
    // /pending and the two writes REQUIRE it.
    if (stored) url += "&MFL_USER_ID=" + encodeURIComponent(stored);
    return url;
  }

  var WAIVER_STATE_TTL_MS = 60 * 1000;

  // GET /api/waivers/state — window + limits + raw WAIVER_* calendar events.
  // Cached for a minute; refreshed on tab focus (see boot). Fail-open: on
  // error we keep whatever we had, and a null state means "unknown", which
  // renders as NO action button at all (never a dead one).
  function fetchWaiverState(force) {
    if (!force && state.waiverState && (Date.now() - state.waiverStateAt) < WAIVER_STATE_TTL_MS) {
      return Promise.resolve(state.waiverState);
    }
    if (state.waiverStatePromise) return state.waiverStatePromise;
    // RETRY a transient failure. A single failed fetch used to leave
    // state.waiverState null, and every waiver surface reads that as
    // read-only — so one dropped request told the whole league "in-app waiver
    // moves are switched off" until they force-quit the app. Owners will not
    // do that, and should not have to. Three attempts, short backoff.
    function attempt(n) {
      return fetch(waiverUrl("/api/waivers/state"), { mode: "cors", credentials: "omit", cache: "no-store" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          if (j && j.ok) return j;
          if (n < 2) return new Promise(function (res) { setTimeout(res, n === 0 ? 600 : 1500); }).then(function () { return attempt(n + 1); });
          return null;
        })
        .catch(function () {
          if (n < 2) return new Promise(function (res) { setTimeout(res, n === 0 ? 600 : 1500); }).then(function () { return attempt(n + 1); });
          return null;
        });
    }
    var p = attempt(0)
      .then(function (j) {
        state.waiverStatePromise = null;
        if (j && j.ok) {
          state.waiverState = j;
          state.waiverStateAt = Date.now();
          // See reconcileWaiverPlanAfterRun below. This covers the
          // foreground-resume path (viewerFranchiseId is already resolved by
          // then, this app instance was already running) and any other
          // fetchState(true) caller. At COLD BOOT, viewerFranchiseId is not
          // resolved yet when this particular fetch settles — see the second
          // call, right after resolveViewerFranchise() in loadAllData — so
          // this one is a harmless no-op there (wrong/empty localStorage key)
          // rather than the fix for that path.
          reconcileWaiverPlanAfterRun();
          // Availability follows every waiver-state read (boot, pull-to-refresh,
          // back to the app), so the two never describe different moments.
          fetchWaiverAvailability(true);
        }
        return state.waiverState;
      })
      .catch(function () { state.waiverStatePromise = null; return state.waiverState; });
    state.waiverStatePromise = p;
    return p;
  }

  // ── Waiver availability (Keith 2026-10-17, Demario Davis) ───────────────
  // GET /api/waivers/availability says WHEN each free agent can actually be
  // claimed: MFL's dropped-player lock ("locked until the first waivers run
  // after 1 day"), the run schedule and the game lock, resolved once on the
  // server (worker/src/waiver_availability.js). Every surface reads
  // waiverAvailabilityFor(pid) and renders that state; nothing in the app
  // re-derives the rule. Public, so no MFL_USER_ID rides along.
  function fetchWaiverAvailability(force) {
    if (!force && state.waiverAvail) return Promise.resolve(state.waiverAvail);
    if (state.waiverAvailPromise) return state.waiverAvailPromise;
    var url = workerUrl("/api/waivers/availability") +
      "?L=" + encodeURIComponent(state.ctx.leagueId) + "&YEAR=" + encodeURIComponent(state.ctx.year);
    var before = waiverAvailSignature(state.waiverAvail);
    // Retried like fetchWaiverState: one dropped request must not leave every
    // free agent on "Can't confirm" until a pull-to-refresh.
    function attempt(n) {
      return fetch(url, { mode: "cors", credentials: "omit", cache: "no-store" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return null; })
        .then(function (j) {
          if ((j && j.ok) || n >= 2) return j;
          return new Promise(function (res) { setTimeout(res, n === 0 ? 600 : 1500); }).then(function () { return attempt(n + 1); });
        });
    }
    var p = attempt(0)
      .then(function (j) {
        state.waiverAvailPromise = null;
        state.waiverAvailTriedAt = Date.now();
        if (j && j.ok) { state.waiverAvail = j; state.waiverAvailError = ""; }
        else if (!state.waiverAvail) state.waiverAvailError = "the availability check didn't load";
        var after = waiverAvailSignature(state.waiverAvail);
        if (after !== before || !state.waiverAvail) {
          try { window.dispatchEvent(new CustomEvent("ups-waiver-availability")); } catch (_) {}
          try { renderRoute(); } catch (_) {}
        }
        scheduleWaiverAvailabilityTick();
        return state.waiverAvail;
      });
    state.waiverAvailPromise = p;
    return p;
  }
  // What the screen shows, without the read time: a re-read that changes no
  // state repaints nothing.
  function waiverAvailSignature(av) {
    return av ? JSON.stringify([av.players, av.by_team, av.no_game, av.next_run_unix, av.last_run_unix, av.last_run_processed]) : "";
  }
  // Time moves the answer on by itself (Keith 2026-10-17): a run, a kickoff,
  // the first-come close and the weekly rollover all happen while the app sits
  // open. Re-read at the instant the server says the answer can change
  // (changes_at_unix, +2 s), or every 30 s while reads are failing.
  function scheduleWaiverAvailabilityTick() {
    if (state.waiverAvailTimer) { clearTimeout(state.waiverAvailTimer); state.waiverAvailTimer = null; }
    var av = state.waiverAvail;
    var wait = av && av.changes_at_unix ? av.changes_at_unix * 1000 + 2000 - Date.now() : (state.waiverAvailError ? 30000 : 0);
    if (!wait) return;
    wait = Math.max(5000, Math.min(wait, 6 * 3600 * 1000));
    state.waiverAvailTimer = setTimeout(function () { state.waiverAvailTimer = null; fetchWaiverAvailability(true); }, wait);
  }
  // After a run MFL has posted, re-read the rosters once by ourselves — the
  // same reload pull-to-refresh runs — so a claimed player leaves the free
  // agents and a dropped one arrives. Held while the owner is in the middle
  // of something (a bid, a drop, the Claims screen); tried again shortly.
  function reloadRostersAfterRun(ran) {
    if (state.autoReloadRun === ran) return;
    var busy = ["ups-m-bid-overlay", "ups-m-claims-overlay", "ups-m-drop-overlay"].some(function (id) { return !!document.getElementById(id); });
    if (busy) { setTimeout(function () { try { renderRoute(); } catch (_) {} }, 20000); return; }
    state.autoReloadRun = ran;
    reloadData().then(function () {
      state.rostersSyncedRun = ran;
      try { renderRoute(); } catch (_) {}
    }, function () {
      setTimeout(function () { if (state.autoReloadRun === ran) state.autoReloadRun = 0; }, 60000);
    });
  }

  // One free agent's state: players[pid] (a recent drop) || by_team[his NFL
  // team] || no_game (bye week, or no NFL team). null = still loading.
  //   code: available_now · waivers · waivers_later · game_locked ·
  //         not_before_kickoff · closed · unknown
  // Past the instant the answer was good until (a run, a kickoff), it is
  // re-read; past a RUN, rosters may have changed too, so it says so and asks
  // for a refresh rather than show a pre-run answer as current.
  function waiverAvailabilityFor(pid, team) {
    var av = state.waiverAvail;
    if (!av) {
      if (!state.waiverAvailError) return null;
      // Still failing: try again in the background, at most every 30 s.
      if (!state.waiverAvailTriedAt || Date.now() - state.waiverAvailTriedAt > 30000) fetchWaiverAvailability(true);
      return { code: "unknown", badge: "Can't confirm", lines: [],
        headline: "Availability could not be confirmed — " + state.waiverAvailError + ". Trying again automatically." };
    }
    var nowS = Date.now() / 1000;
    if (av.changes_at_unix && nowS >= av.changes_at_unix &&
        (!state.waiverAvailTriedAt || Date.now() - state.waiverAvailTriedAt > 15000)) {
      fetchWaiverAvailability(true);
    }
    // A waiver run moves players on and off rosters. The latest run at or
    // before now (or the one this answer said was next, if that has passed):
    // rosters read before it, or within 15 minutes after it, may be pre-run.
    var ran = 0, ranLabel = "", posted = false;
    if (av.next_run_unix && nowS >= av.next_run_unix) { ran = av.next_run_unix; ranLabel = av.next_run_label; }
    else if (av.last_run_unix && nowS >= av.last_run_unix) { ran = av.last_run_unix; ranLabel = av.last_run_label; posted = av.last_run_processed === true; }
    // The rosters on screen already show that run when every player it
    // awarded (last_run_adds, from MFL's log) is on a roster here.
    var reflected = posted && (av.last_run_adds || []).every(function (apid) {
      var o = ownerOfPid(apid);
      return !!(o && o.known && !o.free);
    });
    if (ran && !reflected && ran > (state.rostersSyncedRun || 0) && (state.rostersReadAt || 0) / 1000 < ran + 900) {
      // MFL has posted the run (or 15 minutes have passed): re-read rosters
      // now. Before that: say it's processing; the 20-second re-read and
      // then the reload happen by themselves (no pull-to-refresh needed).
      var waited = nowS >= ran + 900;
      if (posted || waited) reloadRostersAfterRun(ran);
      return { code: "unknown", badge: "Updating", lines: [], stale: true,
        headline: "Availability could not be confirmed yet — " + (ranLabel || "a waiver run") +
          (posted || waited ? " is in; updating the rosters now." : " is processing; this updates by itself.") };
    }
    var t = String(team || "").toUpperCase();
    return (av.players && av.players[String(pid)]) || (t && av.by_team && av.by_team[t]) || av.no_game || null;
  }

  // ── Reconcile the saved plan with MFL after a waiver run ─────────────────
  // Keith 2026-10-03: "Owners should not need to use 'Reload from MFL' after a
  // waiver run." After Saturday's 9:00 AM run his Claims screen still showed
  // "Clear every claim in group 1 — withdrawing" and the Market "Finalize
  // claims 1": the local plan is persisted, so it outlives the run that
  // processed it. (Before 2026-10-03 this was a whole-board clear keyed on the
  // plan's target run — which never fired in season, because MFL's calendar
  // export lists no in-season runs, and which also wiped unsent bids.)
  //
  // ONE reconcile, used by every surface: the waiver-state load (Market badge,
  // Home tile — reconcileWaiverPlanAfterRun below) and the Claims screen
  // (players.js, via M.waivers.reconcile). Group by group, against MFL's
  // current holdings (`block`, a known:true /api/waivers/pending read):
  //   plan == MFL                         → in sync: MFL's copy. A staged
  //                                         withdrawal of a group MFL holds
  //                                         nothing in is moot → gone.
  //   plan unchanged since MFL last       → MFL processed or replaced it →
  //   confirmed it, MFL now differs         MFL's copy (a processed claim
  //                                         clears).
  //   staged withdrawal, MFL still holds  → kept: it still means something.
  //   anything else (an unsent bid or     → KEPT, still unsent. Never dropped
  //   edit that doesn't match MFL)          on a guess.
  //   a group MFL holds the plan omits    → MFL's copy.
  //
  // block === null is the no-read fallback (signed out, MFL unreadable). It is
  // allowed ONLY when the run this plan was aimed at (target_run, stamped when
  // MFL last echoed it back) has passed: a run processes every claim MFL was
  // holding (a /pending read hours after a run returns {} — see players.js
  // sweepResolvedPicks), so MFL is treated as holding nothing for the groups
  // it had confirmed. Unsent changes are still kept. No target, or a target
  // still ahead → null, nothing changes (rule_no_fail_open_guards).
  //
  // opts.expect = { plan, verified } signatures taken when the read STARTED:
  // if the plan moved while the read was in flight (a submit landed, the owner
  // edited), the answer describes a plan that's gone → null, nothing changes.
  //
  // Local only: this never writes to MFL. Returns null when it did nothing,
  // else { changed, ran_unix, ran_label, cleared_claims:[{round, add_pid}],
  // cleared_withdrawals:[round], kept_unsent:[round], adopted:[round] }.
  function waiverPicksKey(picks) {
    return JSON.stringify((picks || []).map(function (p) {
      return [String(p.add_pid || ""), safeInt(p.bid_dollars, 0), String(p.drop_pid || "")];
    }));
  }
  function reconcileWaiverPlanWithMfl(block, opts) {
    opts = opts || {};
    var lr = waiverLastRun();
    var ranUnix = (lr && lr.known === true && lr.unix > 0) ? lr.unix : null;
    var plan = getWaiverPlan();
    if (opts.expect && (planSignature(plan) !== opts.expect.plan ||
        (state.waiverPlanVerified || "") !== opts.expect.verified)) return null;
    var read = !!(block && block.known === true && Array.isArray(block.rounds));
    if (!read) {
      var target = state.waiverTargetRun;
      if (!(ranUnix && typeof target === "number" && target > 0 && ranUnix >= target)) return null;
    }
    // MFL's groups, normalized exactly as adoptVerifiedPlan does.
    var atMfl = {};
    (read ? block.rounds : []).forEach(function (g) {
      var r = safeInt(g && g.round, 0);
      var picks = ((g && g.picks) || []).map(function (p) {
        return { add_pid: String(p.add_pid || ""), bid_dollars: safeInt(p.bid_dollars, 0), drop_pid: p.drop_pid ? String(p.drop_pid) : null };
      });
      if (r > 0 && picks.length) atMfl[r] = picks;
    });
    // What MFL last confirmed, from the persisted verified signature
    // (planSignature's own JSON: [[round, clear, [[add, bid, drop], …]], …]).
    var confirmed = {};
    try {
      (JSON.parse(state.waiverPlanVerified || "[]") || []).forEach(function (g) {
        if (Array.isArray(g) && safeInt(g[0], 0) > 0 && !g[1]) confirmed[safeInt(g[0], 0)] = JSON.stringify(g[2] || []);
      });
    } catch (e) { confirmed = {}; }
    var out = [], res = { changed: false, ran_unix: ranUnix, ran_label: (lr && lr.label) || "",
      cleared_claims: [], cleared_withdrawals: [], kept_unsent: [], adopted: [] };
    var seen = {};
    plan.forEach(function (g) {
      var r = safeInt(g.round, 0);
      if (!(r > 0)) return;
      seen[r] = true;
      var picks = g.picks || [];
      var mfl = atMfl[r] || [];
      var pk = waiverPicksKey(picks), mk = waiverPicksKey(mfl);
      if (pk === mk) {                                   // in sync (incl. a moot withdrawal)
        if (mfl.length) out.push({ round: r, picks: mfl, clear: false });
        else if (!picks.length) res.cleared_withdrawals.push(r);
        return;
      }
      if (!picks.length) {                               // withdrawal; MFL still holds claims here
        out.push({ round: r, picks: [], clear: true });
        return;
      }
      if (confirmed[r] === pk) {                         // MFL processed / replaced it
        picks.forEach(function (p) { res.cleared_claims.push({ round: r, add_pid: String(p.add_pid || "") }); });
        if (mfl.length) { out.push({ round: r, picks: mfl, clear: false }); res.adopted.push(r); }
        return;
      }
      out.push({ round: r, picks: picks, clear: false }); // unsent — kept
      res.kept_unsent.push(r);
    });
    Object.keys(atMfl).forEach(function (k) {             // live at MFL, not on screen
      var r = safeInt(k, 0);
      if (!seen[r]) { out.push({ round: r, picks: atMfl[r], clear: false }); res.adopted.push(r); }
    });
    out.sort(function (a, b) { return a.round - b.round; });
    res.changed = planSignature(out) !== planSignature(plan);
    // The new clean baseline is MFL's own copy, so every kept unsent change
    // still reads "edited — not submitted" and nothing else does.
    var mflPlan = Object.keys(atMfl).map(function (k) { return { round: safeInt(k, 0), picks: atMfl[k], clear: false }; })
      .sort(function (a, b) { return a.round - b.round; });
    if (read) {
      state.waiverMflSig = mflHoldingsSignature(block);
      if (ranUnix) state.waiverCheckedRun = ranUnix;
    } else {
      state.waiverMflSig = null;                         // we did not read MFL
    }
    state.waiverPlanVerified = planSignature(mflPlan);
    // MFL's groups now wait for the next run; with nothing confirmed left (the
    // fallback, or MFL holding nothing) there is no run to aim at.
    setWaiverPlan(out, { targetRun: (read && mflPlan.length) ? waiverNextRunUnix() : null });
    return res;
  }

  // The waiver-state-load trigger (boot, foreground, every fetchWaiverState).
  // Reads MFL once per run: only when a run has passed since this plan was
  // last reconciled or adopted (checked_run), and only when something is
  // staged. Repaints the current screen (Market badge, Home tile) and tells
  // an open Claims screen when the plan changed.
  var waiverReconcilePromise = null;
  function reconcileWaiverPlanAfterRun() {
    if (waiverReconcilePromise) return waiverReconcilePromise;
    if (!state.viewerFranchiseId) return Promise.resolve(null);
    var lr = waiverLastRun();
    if (!lr || lr.known !== true || !(lr.unix > 0)) return Promise.resolve(null);
    var plan = getWaiverPlan();
    if (!plan.length) return Promise.resolve(null);
    var checked = state.waiverCheckedRun;
    if (typeof checked === "number" && checked >= lr.unix) return Promise.resolve(null);
    var key = waiverPlanKey();
    var expect = { plan: planSignature(plan), verified: state.waiverPlanVerified || "" };
    var finish = function (block) {
      if (waiverPlanKey() !== key) return null;          // team switched mid-read
      var res = reconcileWaiverPlanWithMfl(block, { expect: expect });
      if (res && res.changed) {
        state.waiverReconcileResult = res;
        try { window.dispatchEvent(new CustomEvent("ups-waiver-plan-reconciled", { detail: res })); } catch (_) {}
        try { renderRoute(); } catch (_) {}
      }
      return res;
    };
    waiverReconcilePromise = fetchPendingClaims()
      .then(finish, function () { return finish(null); })
      .then(function (res) { waiverReconcilePromise = null; return res; },
            function () { waiverReconcilePromise = null; return null; });
    return waiverReconcilePromise;
  }

  // GET /api/waivers/pending — the claims MFL currently holds for this owner.
  //
  // CONTRACT v2 §1 — "empty" and "unknown" are DIFFERENT values:
  //   { known:true,  rounds:[...] }  we read and parsed MFL. `[]` here really
  //                                  does mean "no claims on file".
  //   { known:false, rounds:null  }  the export failed / came back in a shape
  //                                  the normalizer couldn't read. NOTHING in
  //                                  here may be adopted as truth.
  // The v1 client took `rounds:[]` as gospel either way, which silently wiped
  // owners' live, cap-spending claims off the Claims screen. Never again.
  function fetchPendingClaims() {
    return fetch(waiverUrl("/api/waivers/pending"), { mode: "cors", credentials: "omit", cache: "no-store" })
      .then(function (r) {
        return r.text().then(function (body) {
          var j = null;
          try { j = body ? JSON.parse(body) : null; } catch (e) {}
          if (!r.ok || !j || !j.ok) {
            var err = new Error(waiverErrorMessage(r.status, j));
            err.status = r.status;
            err.body = j || {};
            err.ownerAuthExpired = !!(j && j.error === "MISSING_VIEWER_COOKIE");
            throw err;
          }
          // Belt and braces: `known` is true only when the server SAYS true and
          // actually handed us an array. A degraded/older worker that omits the
          // flag therefore reads as unknown — never as "you have no claims".
          j.known = (j.known === true) && Array.isArray(j.rounds);
          if (!j.known) j.rounds = null;
          state.waiverPending = j;
          return j;
        });
      });
  }

  // Turn a waiver-route error envelope into owner-readable text.
  // MFL's own rejection string (e.g. the WAIVER_NONE blackout message) is
  // authoritative and is surfaced VERBATIM — we never paraphrase or invent
  // a reason of our own.
  function waiverErrorMessage(status, parsed) {
    if (!parsed) return "HTTP " + status;
    // ORDER IS LOAD-BEARING (P2). `mfl_response` used to be read first, but on a
    // `verify_mismatch` the write was ACCEPTED — so that field holds MFL's raw
    // SUCCESS body, which we would have shown the owner as the reason their move
    // "failed". Worse, it hid the one sentence that says whether a resend is
    // safe. The worker's own `message` (grep-verified on the fcfs
    // verify_mismatch envelope and the 401) now outranks MFL's raw body; MFL's
    // verbatim words still win for a genuine mfl_reject, which carries no
    // `message` and is the only envelope that means "nothing landed, try again".
    if (parsed.error === "MISSING_VIEWER_COOKIE") {
      return "Your app sign-in expired. Open the MFL site and tap “Switch to App View” to refresh your session, then try again.";
    }
    if (parsed.error === "waivers_inapp_disabled") {
      return "In-app waiver claims are switched off right now.";
    }
    if (parsed.error === "FRANCHISE_MISMATCH") {
      return "That claim belongs to a different franchise" +
        (parsed.detected_franchise ? " (" + parsed.detected_franchise + ")" : "") + ".";
    }
    if (parsed.error === "validation" && parsed.details && parsed.details.length) {
      return parsed.details.map(function (d) { return safeStr(d && (d.message || d.code)); })
        .filter(function (x) { return !!x; }).join(" · ");
    }
    // The worker's own owner-facing sentence — the only text that knows whether
    // a resend is safe (it distinguishes "nothing took effect" from "part of it
    // landed, do NOT resend").
    if (parsed.message) return safeStr(parsed.message);
    if (parsed.error === "verify_mismatch") {
      return "MFL accepted the write but the read-back didn't match. Check MFL before sending it again.";
    }
    // MFL's own words, verbatim — an mfl_reject means nothing landed.
    if (parsed.mfl_response) {
      return safeStr(String(parsed.mfl_response).replace(/<\/?error>/gi, "")) ||
             ("MFL rejected the request (HTTP " + (parsed.mfl_status || status) + ").");
    }
    return safeStr(parsed.error) || ("HTTP " + status);
  }

  // Waiver writes need the FULL error envelope surfaced (MFL's verbatim reject
  // text in `mfl_response`; a 503's `native_link` fallback), so they use their
  // own poster instead of postJson's message-only throw.
  function postWaiverJson(path, payload) {
    return fetch(waiverUrl(path), {
      method: "POST",
      mode: "cors",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload || {})
    }).then(function (r) {
      return r.text().then(function (body) {
        var parsed = null;
        try { parsed = body ? JSON.parse(body) : null; } catch (e) {}
        if (r.ok && parsed && parsed.ok) return parsed;
        var outcome = readWrite(r.status, parsed);
        var err = new Error(waiverFailureText(r.status, parsed, outcome));
        err.outcome = outcome;
        err.status = r.status;
        err.body = parsed || {};
        err.nativeLink = safeStr(parsed && parsed.native_link);
        err.ownerAuthExpired = !!(parsed && parsed.error === "MISSING_VIEWER_COOKIE");
        throw err;
      });
    }, function () {
      var lost = new Error(unsureText());
      lost.outcome = { kind: "unsure", why: "", reason: "" };
      lost.body = {};
      throw lost;
    });
  }

  function unsureText() {
    var R = window.UPS_WRITE_RESULT;
    return R ? R.UNSURE : "It may or may not have gone through. Check MFL before you try again.";
  }
  // The sentence for a failed claim or add. A read-back mismatch keeps the
  // server's own text (it says whether a resend is safe); so does the switch.
  function waiverFailureText(status, parsed, o) {
    var code = parsed && parsed.error;
    if (code === "verify_mismatch" || code === "waivers_inapp_disabled" ||
        code === "MISSING_VIEWER_COOKIE" || code === "FRANCHISE_MISMATCH") return waiverErrorMessage(status, parsed);
    if (o.kind === "unsure") return unsureText();
    return o.reason || (o.kind === "refused" ? "MFL didn’t say why." : "Try again in a few minutes.");
  }

  // POST /api/waivers/bbid-plan — CONTRACT v2 §2. This is NOT a full replace:
  //   round present with picks [...]  → written at MFL
  //   round present with picks []     → EXPLICITLY cleared at MFL
  //   round absent from `rounds`      → left exactly as it is
  // So `rounds: []` means "change nothing", and withdrawing a claim means
  // sending that round back with an empty picks list (see withdrawAllPlan).
  // v1's "absent means clear" turned every incomplete client view into a
  // silent mass-withdrawal.
  function submitWaiverPlan(plan, opts) {
    opts = opts || {};
    var fid = state.viewerFranchiseId;
    if (!fid) return Promise.reject(new Error("No franchise"));
    // Empty groups are KEPT — they ARE the clear instruction. The local-only
    // `clear` marker is not part of the wire shape.
    var rounds = (plan || []).filter(function (g) {
      return g && safeInt(g.round, 0) > 0;
    }).map(function (g) {
      return { round: safeInt(g.round, 0), picks: (g.picks || []) };
    });
    return postWaiverJson("/api/waivers/bbid-plan", {
      franchise_id: fid,
      rounds: rounds,
      dry_run: !!opts.dryRun
    });
  }

  // POST /api/waivers/fcfs — one-shot add (+ optional drops). $1K / 1-yr WW
  // comes from MFL's own league default salary row; we never write salary.
  function submitFcfs(payload) {
    payload = payload || {};
    var fid = state.viewerFranchiseId;
    if (!fid) return Promise.reject(new Error("No franchise"));
    return postWaiverJson("/api/waivers/fcfs", {
      franchise_id: fid,
      add_pid: String(payload.addPid || payload.add_pid || ""),
      drop_pids: payload.dropPids || payload.drop_pids || [],
      dry_run: !!payload.dryRun
    });
  }

  // ── The kill switch, straight from the server ─────────────────────────
  // CONTRACT v2 §5: /api/waivers/state carries `write_enabled` — the live
  // value of WAIVERS_INAPP_ENABLED. STRICT true: false, missing, or "we never
  // loaded state" all resolve to read-only, because the only thing a submit
  // button can produce in those cases is a 503.
  function waiverWriteEnabled() {
    return !!(state.waiverState && state.waiverState.write_enabled === true);
  }

  // Did we ever actually LOAD waiver state? The write gate above is strict on
  // purpose — no state means no submit button, because the only thing it could
  // produce is a 503. But "we could not reach the server" is NOT "the commish
  // switched waivers off", and telling owners the second thing when the first
  // is true sent the league to MFL's add/drop page on a live waiver night
  // (2026-08-22). Copy branches on this; the gate does not.
  function waiverStateKnown() {
    return !!(state.waiverState && state.waiverState.ok);
  }

  // MFL's own add/drop page — the escape hatch every read-only waiver surface
  // links to. The worker hands the same URL back as `native_link` on a dark
  // 503; we mirror it so a surface can offer the way out WITHOUT having to
  // fail a write first.
  function waiverNativeLink() {
    var st = state.waiverState;
    var fromServer = safeStr(st && st.native_link);
    if (fromServer) return fromServer;
    return "https://www48.myfantasyleague.com/" + encodeURIComponent(state.ctx.year) +
      "/add_drop?L=" + encodeURIComponent(state.ctx.leagueId);
  }

  // ── Which acquisition CTA is legal right now? ──────────────────────────
  // CONTRACT v2 §4: the SERVER decides the mode. `window.mode` is exactly one
  // of "bbid" | "fcfs" | "blackout" | "closed", mirrored from MFL's own
  // calendar. We render off that string and infer NOTHING locally.
  //
  // v1 derived the mode here and got it wrong: it returned "bbid" whenever a
  // future blind-bid run existed — which is ALWAYS true during the real FCFS
  // window (after one run, before the next) — so the FCFS branch was
  // unreachable and the league's immediate-add window was never offered.
  // That derivation is deleted, not patched.
  //
  //   bbid     → a Bid button (claim goes into the next blind-bid run)
  //   fcfs     → an Add button (immediate, one-shot)
  //   blackout / closed / unknown → NO button, context line only.
  // A mode we don't recognise, or a state we never loaded, is "unknown": a
  // dead button is worse than no button (docs/ups_v2/.../add_action_rule.md).
  //
  // Returns { mode, label, detail, writeEnabled, nativeLink }. `writeEnabled`
  // is the §5 gate: even in a live bbid/fcfs window, a dark flag means the
  // surfaces render read-only with the MFL link and no submit CTA at all.
  function waiverMode() {
    var st = state.waiverState;
    var w = st && st.window;
    var link = waiverNativeLink();
    var out = { mode: "unknown", label: "", detail: "Waiver window unavailable.",
                writeEnabled: false, nativeLink: link };
    if (!st || !w) return out;

    var mode = safeStr(w.mode);
    if (mode === "bbid") {
      out.mode = "bbid";
      out.label = "Bid";
      out.detail = "Blind bids run " +
        (w.next_bbid_run_label || waiverWhen(w.next_bbid_run_unix) || "at MFL's next scheduled run");
    } else if (mode === "fcfs") {
      out.mode = "fcfs";
      out.label = "Add now";
      // The window MFL itself allows (worker: the Sunday 9:00 AM ET run →
      // the Monday 9:00 PM ET re-lock), and the per-player rule inside it.
      var closes = w.fcfs_closes_label || (w.fcfs_closes_unix ? waiverWhen(w.fcfs_closes_unix) : "");
      out.detail = "First come, first served" + (closes ? " until " + closes : "") +
        " — adds are immediate; a player locks when his game kicks off.";
    } else if (mode === "blackout") {
      out.mode = "blackout";
      var until = (w.blackout && w.blackout.end_unix) ? waiverWhen(w.blackout.end_unix) : "";
      out.detail = (w.blackout && w.blackout.season_end)
        ? "No add/drops — the season's add/drop window has closed."
        : "No add/drops right now" + (until ? " — league blackout until " + until : "") + ".";
    } else if (mode === "closed") {
      out.mode = "closed";
      var opensAt = w.next_bbid_run_label ||
        (w.waivers_open_at_unix ? waiverWhen(w.waivers_open_at_unix) : "");
      out.detail = opensAt ? ("Waivers open " + opensAt) : "Waivers haven't opened yet.";
    } else {
      // Server sent a mode we don't know (or none at all) — stay silent
      // rather than guessing our way back into the v1 bug.
      return out;
    }

    var acquisitionWindow = (out.mode === "bbid" || out.mode === "fcfs");
    out.writeEnabled = acquisitionWindow && waiverWriteEnabled();
    if (acquisitionWindow && !out.writeEnabled) {
      out.label = "";
      // Distinguish a real kill switch from a failed load. Retrying is already
      // in flight (fetchWaiverState); say so instead of sending them away.
      out.detail += waiverStateKnown()
        ? " In-app waiver moves are switched off — use MFL's own add/drop page."
        : " Couldn't reach the waiver service — retrying. You can also use MFL's own add/drop page.";
    }
    return out;
  }

  function waiverLimits() {
    var lim = state.waiverState && state.waiverState.limits;
    if (!lim) return null;
    // `limits.known` is the server's own answer to "did MFL's league export
    // actually give us these numbers?" — grep-verified in /api/waivers/state,
    // where every unread limit is NULL rather than a plausible default. The
    // numbers alone can't distinguish read from invented, so the flag is the
    // gate: known:false → null → NO bid UI (never a hardcoded minimum).
    if (lim.known !== true) return null;
    var min = safeInt(lim.bbid_minimum, 0);
    var step = safeInt(lim.bbid_increment, 0);
    var rounds = safeInt(lim.max_rounds, 0);
    // Belt and braces on the shape: a missing/zero limit means we can't build a
    // legal bid — callers treat null as "no bid UI".
    if (min <= 0 || step <= 0 || rounds <= 0) return null;
    // `conditional` is null when MFL did not say, which is not "off": pass the
    // tri-state through so a surface can stay quiet instead of asserting.
    return {
      min: min, step: step, maxRounds: rounds,
      conditional: lim.conditional === true,
      conditionalKnown: lim.conditional === true || lim.conditional === false
    };
  }

  // ── The last waiver run MFL can PROVE happened ─────────────────────────
  // Mirrors /api/waivers/state's `last_run` envelope, derived server-side from
  // MFL's own BBID_WAIVER transaction log (never from the calendar — a run TIME
  // passing says nothing about whether MFL processed anything).
  //
  // Returns { known, unix, unknown_reason }, normalised so a caller only ever
  // has to check two things:
  //   known:true  + unix:<number>  a run demonstrably happened at that second.
  //   known:true  + unix:null      the log was read and holds no run in the
  //                                lookback window — an observed absence.
  //   known:false + unix:null      unreadable, OR we are talking to a worker
  //                                that predates the field, OR we never loaded
  //                                state at all. NOT "no run happened".
  // Callers MUST do nothing at all on anything but the first case. This is the
  // fail-closed half of the Claims screen's run-based clear: an unreadable
  // input is never an empty one (rule_no_fail_open_guards).
  function waiverLastRun() {
    var lr = state.waiverState && state.waiverState.last_run;
    if (!lr || typeof lr !== "object" || lr.known !== true) {
      return {
        known: false,
        unix: null,
        unknown_reason: safeStr((lr && lr.unknown_reason) || "") ||
          (lr ? "unknown" : (state.waiverState ? "field_absent" : "state_unavailable"))
      };
    }
    var n = safeInt(lr.unix, 0);
    // `label` is the worker's ET rendering. Carried through rather than
    // re-derived: this is a league-wide 9:00 AM ET event, and formatting it
    // with the device's timezone would show a Pacific owner "6:00 AM".
    return { known: true, unix: n > 0 ? n : null, label: safeStr(lr.label), unknown_reason: "" };
  }

  // MFL's next scheduled BBID run instant (window.next_bbid_run_unix), or null
  // when the calendar has none upcoming / the state hasn't loaded. This is what
  // a freshly staged or freshly adopted plan is aiming at, and it is stamped
  // onto the plan so the plan carries its own "which run am I waiting for".
  function waiverNextRunUnix() {
    var w = state.waiverState && state.waiverState.window;
    var n = safeInt(w && w.next_bbid_run_unix, 0);
    return n > 0 ? n : null;
  }

  // NOTE (2026-08-08): there is deliberately no waiver-specific roster-ceiling
  // accessor here. `limits.roster_size` carries MFL's `rosterSize` setting,
  // which is NOT the UPS active-roster ceiling — see rosterCapMax() below and
  // the block above it. Anything needing the ceiling calls rosterCapMax().

  var WAIVER_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  // Absolute label for a unix second. Only used when the worker didn't hand us
  // a pre-formatted label (it owns ET formatting; we don't guess a timezone).
  function waiverWhen(unixSec) {
    var n = safeInt(unixSec, 0);
    if (!n) return "";
    var d = new Date(n * 1000);
    if (isNaN(d.getTime())) return "";
    var h = d.getHours();
    var ampm = h >= 12 ? "PM" : "AM";
    var h12 = h % 12; if (h12 === 0) h12 = 12;
    var mm = d.getMinutes();
    return WAIVER_MONTHS[d.getMonth()] + " " + d.getDate() + ", " + h12 +
      (mm ? ":" + (mm < 10 ? "0" + mm : mm) : ":00") + " " + ampm;
  }
  // Relative countdown, anchored to the SERVER clock (now_unix) so a skewed
  // phone clock can't show "in -3h".
  function waiverCountdown(unixSec) {
    var target = safeInt(unixSec, 0);
    if (!target) return "";
    var st = state.waiverState;
    var serverNow = safeInt(st && st.now_unix, 0);
    var base = serverNow || Math.floor(Date.now() / 1000);
    var drift = serverNow ? Math.floor((Date.now() - state.waiverStateAt) / 1000) : 0;
    var secs = target - (base + Math.max(0, drift));
    if (secs <= 0) return "now";
    var days = Math.floor(secs / 86400);
    var hours = Math.floor((secs % 86400) / 3600);
    var mins = Math.floor((secs % 3600) / 60);
    if (days > 0) return "in " + days + "d " + hours + "h";
    if (hours > 0) return "in " + hours + "h " + mins + "m";
    return "in " + Math.max(1, mins) + "m";
  }

  // ── Local staged plan ─────────────────────────────────────────────────
  // Picks are staged locally first (the Bid sheet never writes), then the
  // Claims screen submits the whole plan in one POST. Persisted per
  // league+season+franchise so closing the PWA doesn't lose staged work.
  function waiverPlanKey() {
    return "ups_waiver_plan_" + state.ctx.leagueId + "_" + state.ctx.year + "_" +
      (state.viewerFranchiseId || "none");
  }
  function planSignature(plan) {
    // Order-sensitive: reordering picks inside a group IS a real change
    // (MFL honours claim order within a round). A pending CLEAR is part of the
    // signature too — "withdraw group 2" is an unsubmitted edit like any other.
    return JSON.stringify((plan || []).map(function (g) {
      return [safeInt(g.round, 0), g.clear ? 1 : 0, (g.picks || []).map(function (p) {
        return [String(p.add_pid || ""), safeInt(p.bid_dollars, 0), String(p.drop_pid || "")];
      })];
    }));
  }
  // Signature of what MFL ITSELF is holding, taken from a `{known, rounds}`
  // envelope (/pending, or a submit's `verified` block). This is the basis the
  // Claims screen compares against to notice that MFL's copy moved underneath
  // it — a waiver run processing, another device, the commish.
  //
  // Returns null — not "", not "[]" — for anything that is not `known:true`.
  // An unreadable MFL read is UNKNOWN and must compare neither equal nor
  // unequal to anything (contract v2 §1); callers check for a string.
  //
  // Deliberately NOT planSignature. Rounds are a SET keyed by round number, so
  // they are sorted: two reads of an unchanged MFL that come back in a
  // different round order must not read as a change. Pick order INSIDE a round
  // is left alone — that order is MFL's claim priority, so a reshuffle there
  // is a genuine change. planSignature answers "did the owner edit" and stays
  // fully order-sensitive; this one answers "is MFL holding the same thing".
  function mflHoldingsSignature(block) {
    if (!block || block.known !== true || !Array.isArray(block.rounds)) return null;
    var rounds = (block.rounds || []).map(function (g) {
      return [safeInt(g.round, 0), (g.picks || []).map(function (p) {
        return [String(p.add_pid || ""), safeInt(p.bid_dollars, 0), String(p.drop_pid || "")];
      })];
    }).filter(function (g) { return g[0] > 0 && g[1].length; });
    rounds.sort(function (a, b) { return a[0] - b[0]; });
    return JSON.stringify(rounds);
  }
  // The in-memory copy is keyed so a team switch (or a season/league change)
  // can never surface the previous franchise's staged claims.
  var _waiverPlanCacheKey = "";
  function getWaiverPlan() {
    var key = waiverPlanKey();
    if (state.waiverPlan && _waiverPlanCacheKey === key) return state.waiverPlan;
    var stored = null;
    try {
      var raw = window.localStorage && window.localStorage.getItem(key);
      if (raw) stored = JSON.parse(raw);
    } catch (e) { stored = null; }
    // Four on-disk shapes, read in one place so they can't drift:
    //   { plan:[...], mfl:"<sig>", target_run:<unix|null>, verified:"<sig>"|"" }
    //                                current — the plan, the MFL holdings it
    //                                was hydrated against, WHICH BBID RUN it
    //                                is aiming at, and the plan-content
    //                                signature the server last echoed back,
    //                                stored together so a restored plan can
    //                                never be paired with a basis (or a
    //                                target, or a verified stamp) from some
    //                                other read.
    //   { plan:[...], mfl:"<sig>", target_run:<unix|null> }
    //                                v3, written before verified existed.
    //   { plan:[...], mfl:"<sig>" }  v2, written before target_run existed.
    //   [...]                        v1, written before the basis existed.
    // A missing/blank basis stays null: UNKNOWN, never "MFL was holding
    // nothing". Callers do nothing at all with null rather than infer a change
    // that may not have happened. Same for target_run — a record without one
    // reads as null (we do not know which run this plan was for), NEVER 0.
    // 0 would sit before every run in history, so the run-based clear would
    // read any run at all as having processed this plan, and wipe a live one.
    //
    // `verified` (Keith 2026-09-03: "i had a submitted claim not
    // unsubmitted") used to live ONLY on state, not in this record — so a
    // plan that was genuinely submitted and echoed back by MFL read as
    // "edited — not submitted" the instant the app cold-started (a relaunch,
    // a service-worker update, a background/foreground cycle that dropped
    // memory), because the in-memory verified stamp doesn't survive that, even
    // though the plan content on disk is byte-identical to what MFL confirmed.
    // The Claims screen then refused to auto-reconcile a resolved waiver run
    // against it and demanded a manual "Reload from MFL" for a claim that was
    // never actually at risk. Persisting it here is safe: waiverPlanDirty()
    // compares CONTENT signatures (planSignature is a pure, deterministic
    // JSON.stringify with no timestamps), so a genuine local edit still
    // naturally produces a different signature and correctly reads as dirty
    // regardless of what verified stamp is on disk. Only a plan that is
    // truly unchanged since the server last confirmed it benefits — exactly
    // the case that should read as clean.
    if (stored && !Array.isArray(stored) && Array.isArray(stored.plan)) {
      state.waiverPlan = stored.plan;
      state.waiverMflSig = (typeof stored.mfl === "string") ? stored.mfl : null;
      state.waiverTargetRun =
        (typeof stored.target_run === "number" && isFinite(stored.target_run) && stored.target_run > 0)
          ? stored.target_run : null;
      state.waiverPlanVerified = (typeof stored.verified === "string") ? stored.verified : "";
      state.waiverCheckedRun =
        (typeof stored.checked_run === "number" && isFinite(stored.checked_run) && stored.checked_run > 0)
          ? stored.checked_run : null;
    } else {
      state.waiverPlan = Array.isArray(stored) ? stored : [];
      state.waiverMflSig = null;
      state.waiverTargetRun = null;
      state.waiverPlanVerified = "";
      state.waiverCheckedRun = null;
    }
    _waiverPlanCacheKey = key;
    return state.waiverPlan;
  }
  // A group in the plan is one of two things:
  //   picks:[...]              → claims to write for that round
  //   picks:[] + clear:true    → an EXPLICIT "clear this round at MFL"
  // The second kind MUST survive here. v1 filtered every empty group out, so
  // an owner who deleted their only claim produced a plan the round was simply
  // ABSENT from — which under contract v2 §2 means "leave it alone", i.e. the
  // claim they just withdrew would quietly stay live and keep spending cap.
  //
  // `opts.targetRun` is the ONLY way to move the target-run marker from
  // outside this module, and it is deliberately opt-in: an ordinary
  // setPlan(plan) — notably the Claims screen's resolved-pick sweep — leaves
  // the target exactly where it was, because filtering already-won picks out
  // of a plan does not change WHICH RUN the rest of it is waiting for. Pass
  // `{ targetRun: null }` to forget it (the run-based clear does this: the
  // board it leaves behind is empty and aimed at nothing). It rides in the
  // same single write as plan + mfl.
  function setWaiverPlan(plan, opts) {
    _waiverPlanCacheKey = waiverPlanKey();
    if (opts && Object.prototype.hasOwnProperty.call(opts, "targetRun")) {
      var tr = opts.targetRun;
      state.waiverTargetRun =
        (typeof tr === "number" && isFinite(tr) && tr > 0) ? Math.floor(tr) : null;
    }
    state.waiverPlan = (Array.isArray(plan) ? plan : []).filter(function (g) {
      if (!g || safeInt(g.round, 0) <= 0) return false;
      if (g.picks && g.picks.length) return true;
      return g.clear === true;
    }).map(function (g) {
      var picks = (g.picks || []);
      return { round: safeInt(g.round, 0), picks: picks, clear: !picks.length };
    });
    try {
      if (window.localStorage) {
        // The MFL basis, the submitted-at stamp, AND the verified-content
        // signature ride in the SAME record as the plan — one key, one write,
        // so none of the four can ever be restored out of step with each
        // other. Local edits do not disturb any of them: "what MFL was
        // holding when we last looked", "when this plan was last at MFL", and
        // "what content MFL last confirmed" are facts about MFL, not about
        // the draft on top of it — persisting the current in-memory
        // `waiverPlanVerified` here (rather than resetting it) is exactly
        // that: an ordinary edit changes `state.waiverPlan`, which changes
        // its own signature, which naturally stops matching whatever
        // verified value is written below — no special-casing needed.
        window.localStorage.setItem(waiverPlanKey(), JSON.stringify({
          plan: state.waiverPlan,
          mfl: (typeof state.waiverMflSig === "string") ? state.waiverMflSig : null,
          target_run:
            (typeof state.waiverTargetRun === "number" && isFinite(state.waiverTargetRun) &&
             state.waiverTargetRun > 0)
              ? state.waiverTargetRun : null,
          verified: (typeof state.waiverPlanVerified === "string") ? state.waiverPlanVerified : "",
          checked_run:
            (typeof state.waiverCheckedRun === "number" && isFinite(state.waiverCheckedRun) &&
             state.waiverCheckedRun > 0)
              ? state.waiverCheckedRun : null
        }));
      }
    } catch (e) {}
    return state.waiverPlan;
  }
  function waiverPickCount() {
    return getWaiverPlan().reduce(function (n, g) { return n + ((g.picks || []).length); }, 0);
  }
  // How many rounds are staged for an explicit clear (a pending withdrawal).
  // These carry no picks, so pickCount() can't see them — but they ARE
  // submittable work, and the Submit CTA has to know that.
  function waiverClearCount() {
    return getWaiverPlan().filter(function (g) {
      return g.clear && !(g.picks && g.picks.length);
    }).length;
  }
  // The payload that withdraws EVERYTHING: every round we have reason to think
  // is live, sent with picks:[] (contract v2 §2 — clearing is explicit, never
  // implied by absence). Prefers the rounds MFL actually reported; when the
  // pending read is UNKNOWN we fall back to every legal round, so nothing can
  // hide behind a failed read.
  function waiverWithdrawAllPlan() {
    var seen = {};
    var pend = state.waiverPending;
    if (pend && pend.known === true && Array.isArray(pend.rounds)) {
      pend.rounds.forEach(function (g) {
        var r = safeInt(g.round, 0);
        if (r > 0 && (g.picks || []).length) seen[r] = true;
      });
    } else {
      var lim = waiverLimits();
      var max = lim ? lim.maxRounds : 0;
      for (var i = 1; i <= max; i++) seen[i] = true;
    }
    getWaiverPlan().forEach(function (g) {
      var r = safeInt(g.round, 0);
      if (r > 0) seen[r] = true;
    });
    return Object.keys(seen).map(function (k) { return safeInt(k, 0); })
      .sort(function (a, b) { return a - b; })
      .map(function (r) { return { round: r, picks: [], clear: true }; });
  }
  // "edited — not submitted": the staged plan differs from whatever the server
  // last echoed back in its `verified` block.
  function waiverPlanDirty() {
    return planSignature(getWaiverPlan()) !== state.waiverPlanVerified;
  }
  // Adopt the server's block as both the local plan and the clean baseline.
  //
  // CONTRACT v2 §1/§3 — takes the WHOLE block, `{ known, rounds }`, never a
  // bare array, and adopts ONLY when `known === true`:
  //   known:false (failed or unparseable MFL read)  → keep the local plan,
  //                                                   caller shows a warning
  //   dry runs (verified is always known:false)     → nothing to adopt; the
  //                                                   caller renders would_write
  // v1 called this with `resp.verified.rounds || []` and treated the resulting
  // `[]` as truth — so one unreadable MFL response erased an owner's live
  // claims from their screen. Returns true only when the plan was replaced.
  function adoptVerifiedPlan(block) {
    if (!block || block.known !== true || !Array.isArray(block.rounds)) return false;
    var rounds = block.rounds;
    var normalized = (rounds || []).map(function (g) {
      return {
        round: safeInt(g.round, 0),
        picks: (g.picks || []).map(function (p) {
          return {
            add_pid: String(p.add_pid || ""),
            bid_dollars: safeInt(p.bid_dollars, 0),
            drop_pid: p.drop_pid ? String(p.drop_pid) : null
          };
        })
      };
    }).filter(function (g) { return g.round > 0 && g.picks.length; });
    // Record what MFL was holding at THIS hydration before the plan is written
    // — setWaiverPlan persists the three together. This is the basis the Claims
    // screen later re-reads MFL against to notice its copy has moved.
    state.waiverMflSig = mflHoldingsSignature(block);
    // …and WHEN. This is the only place the stamp is ever set, and it is set
    // here rather than at the submit call site because this is the function
    // that runs when the SERVER has echoed back what it actually wrote (a
    // submit's `verified` block) or what it is actually holding (a /pending
    // read). Either way the plan below is, as of this instant, MFL's own copy.
    //
    // A purely local edit (staging a bid, reordering, Remove) never reaches
    // here — those go through commitPlan → setWaiverPlan(plan) with no opts —
    // so an unsubmitted draft never acquires a stamp and can never be mistaken
    // for something a waiver run has processed.
    // Which run is this plan waiting for? MFL's own next scheduled BBID
    // instant, straight off the calendar the server already read — NOT a
    // device clock reading. Both sides of the staleness test (this, and
    // last_run.unix) then come from the same MFL calendar, so a skewed phone
    // clock cannot make a live plan look processed. There is no arithmetic on
    // "now" anywhere in the comparison.
    // MFL's own copy, read now, is current through the newest run so far — so
    // the after-run reconcile has nothing to do until the NEXT run passes.
    var lrNow = waiverLastRun();
    if (lrNow && lrNow.known === true && lrNow.unix > 0) state.waiverCheckedRun = lrNow.unix;
    setWaiverPlan(normalized, { targetRun: waiverNextRunUnix() });
    state.waiverPlanVerified = planSignature(state.waiverPlan);
    // setWaiverPlan already wrote plan+mfl+target_run to storage, but that
    // write happened BEFORE waiverPlanVerified above was updated — so the
    // persisted `verified` field would be one step stale (the value from
    // whatever was verified before THIS adoption), reintroducing the exact
    // cold-start-reads-as-dirty bug this is meant to close. Re-persist now
    // that all four fields agree; plan/mfl/target_run are unchanged so this
    // is a no-op write for them.
    setWaiverPlan(state.waiverPlan);
    return true;
  }

  // ---------- Data shaping (mirror team_operations.js) ----------
  function playerById(id) {
    if (!state.players || !state.players.players) return null;
    var list = asArray(state.players.players.player);
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].id) === String(id)) return list[i];
    }
    return null;
  }

  // THE mobile active-roster ceiling. Every mobile surface that needs one
  // calls this — displays (home.js, contracts.js) and the waiver "No drop"
  // gate (views/players.js rosterHeadroom()) alike. Do not add a second.
  //
  // 35 pre-deadline, 30 after (canon docs/league_context_v1.md §B1 ~302:
  // "Size: 27 (min, at close of auction) – 30 (max, after contract deadline)",
  // "Auction window: 27 (close min) – 35 (max)"). The boundary is the
  // September contract deadline — the SAME date state.contractDeadline already
  // carries for the MYAC window. Mirrors team_operations.js rosterCaps()
  // (~1020), which resolves the identical boundary off its own desktop-only
  // findEvent(["ups_contract_deadline"]) helper; this reads the ISO string
  // mobile already has instead, since that's simpler here than porting
  // desktop's calendar-event lookup. ISO dates ("YYYY-MM-DD") compare
  // correctly as plain strings — no Date parsing/TZ handling needed. Falls
  // back to a fixed Sept 6 boundary if the deadline hasn't loaded yet, same
  // fallback team_operations.js uses.
  //
  // This is an ACTIVE ceiling, so it may only ever be compared against an
  // ACTIVE count (computeCap().activeCount = roster − IR − taxi). Neither IR
  // nor taxi bodies occupy an active spot. team_operations.js ~3198 has the
  // scar from getting that wrong: an owner with 28 active + 3 IR + 7 taxi was
  // told "38 rostered · max 30".
  //
  // NOT MFL's `rosterSize` (league export → worker _wvRosterLimit →
  // limits.roster_size). That number is not the UPS rule and never was:
  // team_operations.js ~1020 records it reading "50" — offseason trading
  // headroom — which is why desktop stopped trusting it. It happens to read 35
  // right now, and it will NOT fall to 30 on its own when the contract
  // deadline passes, so anything gated on it silently stops working from
  // September onward. If you are here to "restore" it: don't.
  function rosterCapMax() {
    var dl = state.contractDeadline;
    var afterDeadline;
    if (dl) {
      var today = new Date().toISOString().slice(0, 10);
      afterDeadline = today >= dl;
    } else {
      var now = new Date();
      afterDeadline = (now.getUTCMonth() > 8) || (now.getUTCMonth() === 8 && now.getUTCDate() >= 6);
    }
    return afterDeadline ? 30 : 35;
  }

  // Roster + cap math: delegate to the verbatim Front Office mirror so
  // mobile shows identical numbers to desktop Team Operations.
  // Source-of-truth: site/m/front_office_cap.js (verbatim from
  // site/team_operations/team_operations.js). Never reimplement here.
  function getRosterFor(fid) {
    if (!window.UPS_FRONT_OFFICE_CAP) return [];
    return window.UPS_FRONT_OFFICE_CAP.getRosterRowsFor(state.rosters, fid);
  }
  function getAdjustmentTotalFor(fid) {
    if (!window.UPS_FRONT_OFFICE_CAP) return 0;
    return window.UPS_FRONT_OFFICE_CAP.getAdjustmentTotalFor(state.salaryAdjustments, fid);
  }
  function computeCap(fid) {
    if (!window.UPS_FRONT_OFFICE_CAP) {
      return { capAmount: 0, playerSalaryUsed: 0, adjustmentTotal: 0, capTotal: 0,
               capRoom: 0, pct: 0, taxiSalary: 0, irSalaryFull: 0, expiredSalary: 0,
               rosterCount: 0, activeCount: 0, irCount: 0, taxiCount: 0 };
    }
    return window.UPS_FRONT_OFFICE_CAP.computeCapFor(state, fid);
  }

  // ---------- Router ----------
  var routes = {};
  function registerView(name, renderFn) { routes[name] = renderFn; }

  function currentRoute() {
    var hash = (window.location.hash || "").replace(/^#/, "");
    // Default landing is the Home command center (Owner Actions), not a raw
    // roster table — the mobile redesign makes Home the front door.
    return hash || "home";
  }
  function navigate(hash) {
    if (hash[0] !== "#") hash = "#" + hash;
    if (window.location.hash !== hash) window.location.hash = hash;
    else renderRoute();
  }

  function updateNavActive(route) {
    // Match the FULL sub-route via data-subroute (longest prefix wins) so
    // #myteam/lineup vs #myteam/contracts and #league/rosters vs
    // #league/standings light the correct single tab. Routes with no nav
    // entry (e.g. #myteam/taxi, #market) leave the bar un-highlighted.
    var items = document.querySelectorAll(".ups-m-nav-item");
    var best = null, bestLen = -1;
    for (var i = 0; i < items.length; i++) {
      items[i].classList.remove("active");
      var sub = items[i].getAttribute("data-subroute") || items[i].getAttribute("data-route") || "";
      if (sub && (route === sub || route.indexOf(sub + "/") === 0) && sub.length > bestLen) {
        best = items[i];
        bestLen = sub.length;
      }
    }
    if (best) best.classList.add("active");
  }

  // Select which franchise the commish is currently acting as. Same-object
  // fields resolveViewerFranchise sets, updated in place so every view that
  // already reads state.viewerFranchiseId picks the change up on the very
  // next renderRoute() — no data reload needed, since loadAllData already
  // pulled league-wide rosters/salaries/etc., not a per-franchise slice.
  function selectTeamAsCommish(fid) {
    var padded = pad4(fid);
    var match = state.franchises.find(function (f) { return f.id === padded; });
    if (!match) return;
    state.viewerFranchiseId = padded;
    state.viewerFranchise = match;
    try { window.localStorage && window.localStorage.setItem("rdh_my_fid", padded); } catch (e) {}
    renderRoute();
  }

  function renderFranchisePicker(main) {
    // Shown ONLY when /api/me couldn't resolve a franchise (no
    // MFL_USER_ID forwarded via the Switch-to-App-View button on the
    // desktop site, and no MFL session cookie on the worker domain) —
    // OR (below) when a real commish session has no team selected yet.
    // The clean path is: log into MFL → tap "Switch to App View" → land
    // here pre-authenticated. This picker is the fallback for cold
    // visits that bypassed the desktop entry.
    // MFL-only sign-in (Keith 2026-06-08): no manual team picker for a
    // REGULAR owner — they sign in via MFL's "Switch to App View" bounce,
    // which forwards MFL_USER_ID (one-and-done; persisted in localStorage
    // thereafter), and /api/me always resolves back to their own exact team.
    //
    // The COMMISH is the one case that genuinely needs a manual list (Keith
    // 2026-08-03, "can I as commish act on mobile on behalf of another
    // owner... whether logged in as commish or not"): reachable from EITHER
    // of Keith's logins — the dedicated 0000 pseudo-account (whose /api/me
    // can never hand back a specific playing fid at all) or his own 0008 —
    // so he isn't forced to log out and back in as 0000 just to help another
    // owner. state.isCommish/realFranchiseId are set in resolveViewerFranchise
    // from the raw /api/me response, independent of whatever team is (or isn't)
    // currently selected, so this branch is reachable even with no
    // viewerFranchiseId yet.
    if (state.isCommish) {
      var rows = (state.franchises || []).slice().sort(function (a, b) {
        return String(a.name).localeCompare(String(b.name));
      }).map(function (f) {
        return '<button class="ups-m-team-pick" data-fid="' + escapeHtml(f.id) + '">' +
          escapeHtml(f.name) + (f.owner ? ' <span class="owner">· ' + escapeHtml(f.owner) + '</span>' : '') +
        '</button>';
      }).join("");
      main.innerHTML =
        '<div class="ups-m-card">' +
          '<div class="ups-m-card-title">Act as which team?</div>' +
          '<div style="font-size:13px;color:var(--fg-muted);margin-bottom:10px;line-height:1.5">' +
            'You\'re signed in as commish. Pick a franchise to view its roster and submit contract moves on its behalf — every submission is recorded as a commish action.' +
          '</div>' +
          '<div class="ups-m-team-pick-list">' + rows + '</div>' +
        '</div>';
      Array.prototype.forEach.call(main.querySelectorAll("[data-fid]"), function (btn) {
        btn.addEventListener("click", function () { selectTeamAsCommish(btn.getAttribute("data-fid")); });
      });
      return;
    }
    var mflHome = "https://www48.myfantasyleague.com/" +
      encodeURIComponent(state.ctx.year) + "/home/" + encodeURIComponent(state.ctx.leagueId);
    var loginIcon = window.UPS_ICONS ? window.UPS_ICONS.svg("log-in", { size: 18 }) : "";
    main.innerHTML =
      '<div class="ups-m-card">' +
        '<div class="ups-m-card-title">Sign in</div>' +
        '<div style="font-size:13px;color:var(--fg-muted);margin-bottom:12px;line-height:1.5">' +
          'Sign in through MyFantasyLeague so the app knows your franchise. Open the UPS league on MFL while logged in, then tap <b>"📱 Switch to App View."</b> You stay signed in after that.' +
        '</div>' +
        '<a class="ups-m-signin-btn" href="' + mflHome + '" target="_blank" rel="noopener">' +
          loginIcon + '<span>Sign in with MFL</span>' +
        '</a>' +
      '</div>';
  }

  // Can this visitor be anyone at all? These are exactly the sources
  // resolveViewerFranchise() reads: /api/me (which can only answer for a saved
  // MFL session — without one it answers configured:false and calls nobody),
  // the remembered team, and MFL's own cookies. With none of them the viewer
  // resolves to no team and no commish, i.e. the Sign-in card.
  function hasIdentityHint() {
    if (getStoredMflUserId()) return true;
    try { if (window.localStorage && window.localStorage.getItem("rdh_my_fid")) return true; } catch (e) {}
    return !!(readCookie("MFL_LAST_LOGIN_FRANCHISE_ID") || readCookie("MFL_USER_ID"));
  }
  // The signed-out Sign-in card. Its only read is the active season (MFL via
  // the worker, no D1): the "Sign in with MFL" link opens that season's league.
  function renderSignedOut(main) {
    main.innerHTML = renderSkeletonForRoute("");
    updateHeader();
    fetchSeason().then(function () {
      if (state.loaded || UNGATED_ROUTES[currentRoute().split("/")[0]] || hasIdentityHint()) return;   // moved on
      renderFranchisePicker(main);
      updateHeader();
    }, function (e) { renderLoadFailure(main, e); });
  }
  var UNGATED_ROUTES = { more: 1, scores: 1 };
  function renderLoadFailure(main, e) {
    if (e && e.seasonUnresolved) {
      // #1237: no season, no data, no guess. Try again asks the worker again.
      main.innerHTML = '<div class="ups-m-error" role="alert" id="ups-m-season-fail">' + escapeHtml(e.message) +
        '<div style="margin-top:10px"><button type="button" class="ups-m-lineup-tool" id="ups-m-season-retry">Try again</button></div></div>';
      var again = document.getElementById("ups-m-season-retry");
      if (again) again.addEventListener("click", function () { state.loadingPromise = null; renderRoute(); });
      return;
    }
    main.innerHTML = '<div class="ups-m-error">Failed to load: ' + escapeHtml(e && e.message || String(e)) + '</div>';
  }

  function renderRoute() {
    var route = currentRoute();
    updateNavActive(route);
    var main = document.getElementById("ups-m-main");
    if (!main) return;
    var parts = route.split("/");
    var top = parts[0];
    var renderFn = routes[top];
    if (!renderFn) {
      main.innerHTML = '<div class="ups-m-stub"><h3>Coming soon</h3><div>' + escapeHtml(top) + '</div></div>';
      return;
    }
    // Franchise gate: the roster/contract views genuinely need to know WHOSE
    // team they are acting on. LIVE SCORING DOES NOT -- it is a league-wide
    // scoreboard, it carries its own team picker, and it falls back to a real
    // franchise when there is no identity. Gating it meant the commissioner
    // (whose /api/me can hand back no playing franchise at all) was shown a
    // franchise picker, or worse the plain "Sign in" card, instead of the
    // scores -- while every number needed to draw that board had already
    // loaded.
    var UNGATED = UNGATED_ROUTES;
    if (!state.loaded) {
      // Signed out (phone boot requests, 2026-10-20): with no identity at all, every gated route ends on the
      // Sign-in card, so nothing is loaded for it but the season its MFL link names. It used to run the whole app
      // load first (about 38 requests, 16 of them stats leaderboards) and then show the card anyway.
      if (!UNGATED[top] && !hasIdentityHint()) { renderSignedOut(main); return; }
      main.innerHTML = renderSkeletonForRoute(top);
      // Embed mode's Close/fallback affordance must not wait on data load --
      // the nav is already hidden by boot() the instant embed=1 is seen, so
      // without this the user has zero way out during the load window.
      if (state.ctx.embed) updateHeader();
      loadAllData().then(function () { renderRoute(); }).catch(function (e) { renderLoadFailure(main, e); });
      return;
    }
    if (!state.viewerFranchiseId && !UNGATED[top]) {
      renderFranchisePicker(main);
      updateHeader();
      return;
    }
    try {
      renderFn(main, parts.slice(1));
    } catch (e) {
      main.innerHTML = '<div class="ups-m-error">Render error: ' + escapeHtml(e && e.message || String(e)) + '</div>';
    }
    renderLoadErrorsBanner(main);
    updateHeader();
    updateNavBadges();
  }

  // Skeleton placeholder while loadAllData is in flight. Replaces the
  // generic "Loading…" with a grey-shimmer shape that roughly matches the
  // target route's content, so perceived speed feels closer to native.
  function renderSkeletonForRoute(top) {
    function row() {
      return '<div class="ups-m-skel-row">' +
        '<div class="pos ups-m-skeleton"></div>' +
        '<div class="body">' +
          '<div class="ln1 ups-m-skeleton"></div>' +
          '<div class="ln2 ups-m-skeleton"></div>' +
        '</div>' +
        '<div class="right ups-m-skeleton"></div>' +
      '</div>';
    }
    var rows = "";
    for (var i = 0; i < 7; i++) rows += row();
    var topCard = (top === "myteam")
      ? '<div class="ups-m-skel-card ups-m-skeleton"></div>'
      : '';
    return topCard + rows;
  }

  // Surface any silently-failed parallel fetches from loadAllData so a
  // half-rendered view isn't mistaken for a complete one. Inserts above
  // whatever the route already rendered.
  function renderLoadErrorsBanner(main) {
    if (!state.loadErrors || !state.loadErrors.length) return;
    var existing = main.querySelector(".ups-m-load-err-banner");
    if (existing) existing.remove();
    var banner = document.createElement("div");
    banner.className = "ups-m-load-err-banner";
    banner.innerHTML = '<span class="ico">⚠️</span>' +
      '<span class="msg">' + state.loadErrors.length + ' data source' +
      (state.loadErrors.length === 1 ? '' : 's') + ' failed — pull to retry</span>' +
      '<button class="dismiss" type="button" aria-label="Dismiss">×</button>';
    banner.title = state.loadErrors.join("\n");
    main.insertBefore(banner, main.firstChild);
    var dismiss = banner.querySelector(".dismiss");
    if (dismiss) {
      dismiss.addEventListener("click", function () {
        state.loadErrors = [];
        banner.remove();
      });
    }
  }

  function switchTeam() {
    try { window.localStorage && window.localStorage.removeItem("rdh_my_fid"); } catch (e) {}
    state.viewerFranchiseId = "";
    state.viewerFranchise = null;
    // Navigate OFF "more" rather than re-rendering in place. The franchise
    // gate in renderRoute() deliberately exempts the "more" route (so a
    // signed-out user can still reach Sign in / Sign out from it) — which is
    // exactly the route this button lives on, so a bare renderRoute() here
    // would just repaint "more" with "No team selected" and never show the
    // team picker at all. "#home" hits the gate and renderFranchisePicker
    // branches to the commish team list since state.isCommish is still true.
    navigate("#home");
  }

  // Full sign-out — clears BOTH the remembered franchise and the persisted
  // MFL session (ups_mfl_user_id). Sign-in is one-and-done (the MFL "Switch to
  // App View" bounce stores MFL_USER_ID, reused every open); this is the only
  // thing that ends it, dropping the user back to the picker / sign-in.
  function signOut() {
    try {
      window.localStorage && window.localStorage.removeItem("rdh_my_fid");
      window.localStorage && window.localStorage.removeItem("ups_mfl_user_id");
    } catch (e) {}
    state.viewerFranchiseId = "";
    state.viewerFranchise = null;
    state.meConfigured = false;
    // Nothing read for (or as) this owner outlives the sign-out: their trade
    // offers and notes, their MFL-held claims, the commish flag, and every copy
    // a screen asked for this session (see lazyRead). The league-wide exports
    // stay; the next owner's own reads come with their sign-in.
    state.tradeOffers = null;
    state.tradeBaitNotes = null;
    state.waiverPending = null;
    state.isCommish = false;
    state.realFranchiseId = "";
    dropLazyReads();
    refreshGen += 1;
    renderRoute();
  }

  function updateHeader() {
    var title = document.getElementById("ups-m-header-title");
    var meta = document.getElementById("ups-m-header-meta");
    if (state.ctx.embed) {
      if (title) title.textContent = "Add / Drop";
      if (meta && !document.getElementById("ups-m-embed-close")) {
        meta.textContent = "";
        var wrap = document.createElement("div");
        wrap.className = "ups-m-embed-actions";
        var closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.id = "ups-m-embed-close";
        closeBtn.className = "ups-m-embed-close";
        closeBtn.setAttribute("aria-label", "Close");
        closeBtn.title = "Close, back to MFL";
        closeBtn.textContent = "✕ Close";
        closeBtn.addEventListener("click", function () { window.close(); });
        wrap.appendChild(closeBtn);
        // Fallback for browsers that refuse to script-close a tab they did
        // not open via window.open() -- notably Safari (desktop + every
        // iOS browser, which all run on WebKit). Verified this session:
        // window.close() DOES work in Chromium here, including after an
        // in-app hash route change, but Safari has long been stricter about
        // this regardless of history length. A one-tap way back must not
        // depend on Close actually working.
        var mflLink = document.createElement("a");
        mflLink.className = "ups-m-embed-desktop-link";
        mflLink.href = "https://www48.myfantasyleague.com/" +
          encodeURIComponent(state.ctx.year) + "/home/" + encodeURIComponent(state.ctx.leagueId);
        mflLink.textContent = "MFL";
        mflLink.title = "If Close didn't work, open MFL here";
        wrap.appendChild(mflLink);
        meta.appendChild(wrap);
      }
      return;
    }
    if (title) {
      title.textContent = state.viewerFranchise
        ? state.viewerFranchise.name
        : "UPS Mobile";
    }
    if (meta) {
      meta.textContent = state.ctx.year;
    }
  }

  function showToast(text, kind) {
    var el = document.getElementById("ups-m-toast");
    if (!el) return;
    el.textContent = text;
    el.className = "ups-m-toast show " + (kind || "");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(function () {
      el.className = "ups-m-toast " + (kind || "");
    }, kind === "warn" ? 9000 : 2400);   // a warning carries a sentence the owner has to read (e.g. "executed, needs commissioner review")
    // Haptic on success/error so submits feel grounded on Android.
    // (iOS Safari ignores vibrate by Apple policy — no-op there.)
    if (window.navigator && navigator.vibrate) {
      try {
        if (kind === "ok") navigator.vibrate(10);
        else if (kind === "err") navigator.vibrate([10, 40, 10]);
      } catch (e) {}
    }
    // U4 — submit-button busy state. When the "…ing" toast fires (kind=info),
    // disable every visible sheet-footer submit button so a double-tap can't
    // fire a duplicate write while the network round-trip is in flight.
    // Re-enable on kind=ok or kind=err. Safety timer guarantees we never
    // strand a stuck-disabled UI longer than 8s.
    if (kind === "info") {
      setSubmitButtonsBusy(true);
      clearTimeout(showToast._busyTimer);
      showToast._busyTimer = setTimeout(function () { setSubmitButtonsBusy(false); }, 8000);
    } else if (kind === "ok" || kind === "err" || kind === "warn") {
      clearTimeout(showToast._busyTimer);
      setSubmitButtonsBusy(false);
    }
  }

  function setSubmitButtonsBusy(busy) {
    // Targets all submit-style buttons in any open sheet, plus inline
    // confirm buttons on the trade tab (.btn-act). disabled+aria-busy
    // + a CSS class for the spinner.
    var sel = ".ups-m-sheet-foot .btn, .btn-act, .ups-m-pick-row.ups-m-busy-target";
    var btns = document.querySelectorAll(sel);
    for (var i = 0; i < btns.length; i++) {
      btns[i].disabled = !!busy;
      btns[i].setAttribute("aria-busy", busy ? "true" : "false");
      btns[i].classList.toggle("ups-m-busy", !!busy);
    }
  }

  // ---------- Stub renderers for views not yet built (Phase 2+) ----------
  function stubView(label, sub) {
    return function (mount) {
      mount.innerHTML =
        '<div class="ups-m-stub">' +
        '<h3>' + escapeHtml(label) + '</h3>' +
        '<div>' + escapeHtml(sub || "Coming in a later phase.") + '</div>' +
        '</div>';
    };
  }
  registerView("players", stubView("Players", "Free-agent browser ships in Phase 3."));
  registerView("league", stubView("League", "Rosters, standings, and On the Block ship in Phase 4."));
  registerView("more", function (mount, subParts) {
    var sub = (subParts && subParts[0]) || "";
    if (sub === "rules") {
      var header = '<div class="ups-m-card" style="margin-bottom:0">' +
        '<a href="#more" style="color:var(--accent);text-decoration:none;font-size:13px">← Back to More</a>' +
      '</div>';
      mount.innerHTML = header;
      if (window.UPS_MOBILE.rulesView && window.UPS_MOBILE.rulesView.render) {
        var slot = document.createElement("div");
        mount.appendChild(slot);
        // subParts[1] is a rule anchor — #more/rules/s1-b2 opens the rulebook
        // scrolled to B2 Taxi Squad. That's what the per-rule "Copy link"
        // button hands out, so a link pasted into Discord lands on the rule.
        window.UPS_MOBILE.rulesView.render(slot, (subParts && subParts[1]) || "");
      }
      return;
    }
    var accountLine = state.viewerFranchise
      ? escapeHtml(state.viewerFranchise.name) + (state.viewerFranchise.owner ? ' · ' + escapeHtml(state.viewerFranchise.owner) : '')
      : "No team selected";
    // Switch Team stays hidden for a REGULAR owner — the worker rebinds them
    // to their one authoritative fid on next load regardless, so reopening the
    // picker would just confuse "whose data am I looking at?" with no real
    // choice behind it. The COMMISH is the one real exception, and shows this
    // from EITHER of Keith's logins (2026-08-03: "whether logged in as
    // commish or not") — same as desktop's "Acting as" switcher.
    var switchTeamBtn = state.isCommish
      ? '<button class="ups-m-desktop-link" id="ups-m-switch-team" style="margin:4px 0 0;cursor:pointer;background:none;font-size:14px">Switch team (commish)</button>'
      : "";
    // MFL-only auth: signed in → Sign out; signed out → Sign in with MFL.
    var mflHomeUrl = "https://www48.myfantasyleague.com/" +
      encodeURIComponent(state.ctx.year) + "/home/" + encodeURIComponent(state.ctx.leagueId);
    // Signed in (franchise resolved OR a stored token) → Sign out; only a
    // truly signed-out user sees "Sign in with MFL". Keeps this in lockstep
    // with the Home Sign-in pill so the two never disagree.
    var authBtn = (state.viewerFranchiseId || getStoredMflUserId())
      ? '<button class="ups-m-desktop-link" id="ups-m-sign-out" style="margin:8px 0 0;cursor:pointer;background:none;font-size:14px;color:var(--danger)">Sign out</button>'
      : '<a class="ups-m-signin-btn" href="' + mflHomeUrl + '" target="_blank" rel="noopener" style="margin-top:8px">' + ic("log-in", 18) + '<span>Sign in with MFL</span></a>';
    mount.innerHTML =
      '<div class="ups-m-card">' +
        '<div class="ups-m-card-title">Your team</div>' +
        '<div style="font-size:14px;margin-bottom:10px">' + accountLine + '</div>' +
        authBtn +
        switchTeamBtn +
      '</div>' +
      '<a class="ups-m-desktop-link" href="#more/rules">' + ic("book-open") + 'Rules</a>' +
      // BL-M27: only when signed in; the link is built at the tap, so the sign-in never sits in the page
      (getStoredMflUserId().trim() ? '<button class="ups-m-desktop-link" id="ups-m-open-ups2" style="cursor:pointer;background:none;font-size:14px">' + ic("external-link") + 'Open UPS 2.0 (Beta)</button>' : '') +
      // Explicit refresh button (Keith MobileNotesV1: previously the only
      // refresh affordance was the pull-to-refresh gesture, which Keith
      // noted "doesn't do anything" — likely because it's only visible
      // mid-pull. This button reloads everything via reloadData(). Text-only
      // (no icon) because the handler swaps its textContent during refresh.
      '<button class="ups-m-desktop-link" id="ups-m-refresh-data" style="cursor:pointer;background:none;font-size:14px">Refresh data</button>' +
      '<a class="ups-m-desktop-link" href="https://www48.myfantasyleague.com/' + escapeHtml(state.ctx.year) + '/home/' + escapeHtml(state.ctx.leagueId) + '" target="_blank" rel="noopener">' + ic("external-link") + 'Switch to Desktop View</a>' +
      '<div class="ups-m-stub"><div>UPS Mobile · ' + escapeHtml(BUILD) + '</div><div style="font-size:11px;margin-top:6px">League ' + escapeHtml(state.ctx.leagueId) + ' · ' + escapeHtml(state.ctx.year) + '</div></div>';
    var soBtn = document.getElementById("ups-m-sign-out");
    if (soBtn) soBtn.addEventListener("click", function () {
      if (window.confirm("Sign out? You'll need to sign in via MFL again to make changes.")) signOut();
    });
    var u2Btn = document.getElementById("ups-m-open-ups2");
    if (u2Btn) u2Btn.addEventListener("click", function () {
      var url = ups2BetaUrl(getStoredMflUserId(), window.location && window.location.hostname);
      if (!url) return;
      // one new tab (the 1.0 app stays as it was). window.open(..., "noopener") always returns null, so a fallback on its
      // return value would open 2.0 twice; a temporary link opens it exactly once.
      var a = document.createElement("a");
      a.href = url; a.target = "_blank"; a.rel = "noopener";
      document.body.appendChild(a); a.click(); a.remove();
    });
    var stBtn = document.getElementById("ups-m-switch-team");
    if (stBtn) stBtn.addEventListener("click", switchTeam);
    var refreshBtn = document.getElementById("ups-m-refresh-data");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", function () {
        refreshBtn.disabled = true;
        var originalText = refreshBtn.textContent;
        refreshBtn.textContent = "Refreshing…";
        reloadData({ refresh: true }).then(function () {
          refreshBtn.textContent = "✓ Refreshed";
          renderRoute();
          setTimeout(function () {
            if (document.getElementById("ups-m-refresh-data")) {
              document.getElementById("ups-m-refresh-data").textContent = originalText;
              document.getElementById("ups-m-refresh-data").disabled = false;
            }
          }, 1200);
        }).catch(function () {
          refreshBtn.textContent = "Refresh failed — try again";
          refreshBtn.disabled = false;
        });
      });
    }
  });

  // ---------- Pull-to-refresh ----------
  // Touch-handler attached at boot. When the user drags the page down past
  // the threshold while scrollTop=0, fire reloadData() + re-render. Mirrors
  // the platform-standard gesture so users don't reach for browser reload.
  function installPullToRefresh() {
    if (!document.getElementById("ups-m-ptr")) {
      var ind = document.createElement("div");
      ind.id = "ups-m-ptr";
      ind.className = "ups-m-ptr";
      ind.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>';
      document.body.appendChild(ind);
    }
    var ind = document.getElementById("ups-m-ptr");
    var startY = 0, dragging = false, ready = false, busy = false;
    var THRESHOLD = 70;
    var main = document.getElementById("ups-m-main");
    if (!main) return;
    main.addEventListener("touchstart", function (e) {
      if (busy) return;
      if (window.scrollY > 0) return;
      startY = e.touches[0].clientY;
      dragging = true;
      ready = false;
    }, { passive: true });
    main.addEventListener("touchmove", function (e) {
      if (!dragging || busy) return;
      var dy = e.touches[0].clientY - startY;
      if (dy <= 0) { ind.classList.remove("show"); ready = false; return; }
      if (dy >= THRESHOLD) {
        if (!ready) {
          ind.classList.add("show");
          ready = true;
        }
      } else if (ready) {
        ind.classList.remove("show");
        ready = false;
      }
    }, { passive: true });
    main.addEventListener("touchend", function () {
      if (!dragging) return;
      dragging = false;
      if (ready && !busy) {
        busy = true;
        ind.classList.add("show", "spin");
        reloadData({ refresh: true }).then(function () {
          renderRoute();
        }).catch(function () {}).then(function () {
          setTimeout(function () {
            ind.classList.remove("show", "spin");
            busy = false;
            ready = false;
          }, 300);
        });
      } else {
        ind.classList.remove("show");
      }
    });
  }

  // ---------- Nav badges ----------
  // Red-dot indicator on the League tab when there are pending incoming
  // trade offers for the viewer. Re-computed on each render + after reload.
  function updateNavBadges() {
    // Incoming-offer indicator rides the HOME tab now — Trades lives on the
    // Home command center, and the Trades card carries the in-page alert.
    var homeAnchor = document.querySelector(".ups-m-nav-item[data-route='home'] .ups-m-nav-icon");
    if (!homeAnchor) return;
    var existing = homeAnchor.querySelector(".ups-m-nav-badge");
    if (existing) existing.remove();
    var count = countIncomingOffers();
    if (count > 0) {
      var b = document.createElement("span");
      b.className = "ups-m-nav-badge";
      b.textContent = count > 9 ? "9+" : String(count);
      homeAnchor.appendChild(b);
    }
  }
  function countIncomingOffers() {
    // pendingTrades from MFL is on state.pendingTrades — but it isn't
    // currently in loadAllData. Use the trade-bait incoming proxy: trade
    // offers live in /api/mfl-export?TYPE=pendingTrades. Cheap fallback —
    // count tradeBait entries from other franchises that mention the
    // viewer's roster pids (i.e. offers TO the viewer).
    var fid = state.viewerFranchiseId;
    if (!fid) return 0;
    if (state.tradeOffers && Array.isArray(state.tradeOffers.incoming)) {
      return state.tradeOffers.incoming.length;
    }
    return 0;
  }

  // ---------- Update check ----------
  // registerServiceWorker() below is CACHE-FIRST for every .js/.css asset,
  // keyed by its own ?v= URL (see sw.js) — a browser can be running a stale
  // app.js indefinitely after a deploy, since cache-first never re-validates
  // on its own. version.json is the one thing sw.js deliberately does NOT
  // intercept, so it's the only signal that can still reach a stale client.
  // Fetch it fresh (no-store); if its build differs from the BUILD baked
  // into this running code, show a dismissible "Update available — Reload"
  // banner (Keith 2026-06-07).
  function checkForUpdate() {
    try {
      fetch("./version.json?_=" + Date.now(), { cache: "no-store", credentials: "omit" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (v) {
          if (!v || !v.build || String(v.build) === String(BUILD)) return;
          showUpdateBanner(String(v.build));
        })
        .catch(function () {});
    } catch (_) {}
  }
  function showUpdateBanner(newBuild) {
    if (document.getElementById("ups-m-update-banner")) return;
    var bar = document.createElement("div");
    bar.id = "ups-m-update-banner";
    bar.className = "ups-m-update-banner";
    bar.innerHTML =
      '<span class="ups-m-update-msg">⬆️ New version available</span>' +
      '<button type="button" id="ups-m-update-reload">Reload</button>' +
      '<button type="button" id="ups-m-update-dismiss" aria-label="Dismiss">✕</button>';
    document.body.appendChild(bar);
    var reload = document.getElementById("ups-m-update-reload");
    if (reload) reload.addEventListener("click", function () {
      // Bust the HTML cache too: a fresh query forces Pages to serve the newest
      // index.html (and thus the newest ?v= asset URLs). Hash is preserved.
      try { var u = new URL(window.location.href); u.searchParams.set("_v", newBuild); window.location.replace(u.toString()); }
      catch (_) { window.location.reload(); }
    });
    var dismiss = document.getElementById("ups-m-update-dismiss");
    if (dismiss) dismiss.addEventListener("click", function () { bar.remove(); });
  }

  // ---------- Boot ----------
  function registerServiceWorker() {
    // Cache the app shell so opens don't pay 27 network round-trips against GitHub Pages'
    // 10-min cache. Registered after `load` so it never competes with the first paint.
    if (!("serviceWorker" in navigator)) return;
    window.addEventListener("load", function () {
      try { navigator.serviceWorker.register("./sw.js").catch(function () {}); } catch (_) {}
    });
  }
  function boot() {
    registerServiceWorker();
    detectContext();
    // ups-cap-penalty-ready / ups-taxi-callups-ready / ups-advanced-stats-ready
    // now land after a screen asked (see lazyRead), so each screen that shows
    // them repaints itself (player sheet, Players overlays, My Team, Stats) —
    // a whole-route repaint here would reset the scroll under an open sheet.
    window.addEventListener("hashchange", function () {
      // The waiver overlays are appended to #ups-m-app, a SIBLING of the
      // #ups-m-main that renderRoute() repaints — so navigating (Android Back,
      // a nav-bar tap) used to swap the route silently UNDERNEATH a still-open
      // full-screen overlay. Back appeared to do nothing, and the overlay's ‹
      // then dropped you on a screen you never chose. Dismiss them first.
      // #players/claims is the one route that legitimately owns an overlay.
      if (currentRoute() !== "players/claims" &&
          window.UPS_MOBILE && window.UPS_MOBILE.waiverUI &&
          window.UPS_MOBILE.waiverUI.dismissOverlays) {
        window.UPS_MOBILE.waiverUI.dismissOverlays();
      }
      renderRoute();
      updateNavBadges();
    });
    // Waiver windows move on their own (a 9:00 AM BBID run flips the CTA from
    // Bid to Add; a WAIVER_NONE span opens/closes). Re-check whenever the PWA
    // comes back to the foreground, and repaint if anything actually changed
    // so nobody taps a button the league no longer allows.
    //
    // The staleness check used to compare `window` alone — so a run firing
    // while the PWA sat backgrounded (last_run advances, but the NEXT
    // scheduled run in `window` is often unchanged) never repainted at all.
    // fetchWaiverState's success path now also runs
    // reconcileWaiverPlanAfterRun(), which can clear a processed claim from a staged
    // plan the instant fresh state lands — so `plan` has to be in this
    // comparison too, or the Home badge stays showing the pre-clear count
    // until something else happens to repaint the screen (Keith 2026-09-01:
    // "I need to reload").
    function waiverFreshnessSignature(st) {
      return JSON.stringify({
        window: (st && st.window) || null,
        lastRun: (st && st.last_run) || null,
        plan: planSignature(getWaiverPlan())
      });
    }
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState !== "visible") return;
      var before = waiverFreshnessSignature(state.waiverState);
      fetchWaiverState(true).then(function (st) {
        var after = waiverFreshnessSignature(st);
        if (before !== after) { try { renderRoute(); } catch (_) {} }
      });
    });
    renderRoute();
    installPullToRefresh();
    setTimeout(updateNavBadges, 0);
    setTimeout(checkForUpdate, 1500);   // after first paint
  }

  // Is the CURRENT submission a commish acting on someone else's behalf?
  // FAITHFUL MIRROR of desktop's `commish_override_flag = !!me.isAdmin &&
  // me.franchise_id !== p.fid` (site/rosters/v2/front_office.js:2956/4369).
  // One shared helper rather than repeating the expression at every submit
  // call site — every mobile submit used to hardcode commishOverride:false,
  // which under-reported every commish-on-behalf-of action in the audit
  // trail (Keith 2026-08-03).
  function isCommishOverride() {
    return !!state.isCommish && !!state.viewerFranchiseId && state.viewerFranchiseId !== state.realFranchiseId;
  }

  // ---------- Hot/Cold (MFL platform-wide "who's trending" sort) ----------
  // GET /api/hot-cold mirrors MFL's own topAdds/topDrops exports — free
  // agents only, most-added ("Hot") / most-dropped ("Cold") across every
  // MFL-hosted league this week. The worker already caches this for 30
  // minutes at the edge, so this client cache just avoids re-fetching on
  // every tab tap within a session; it does not need to be tight.
  var HOT_COLD_TTL_MS = 5 * 60 * 1000;

  // Lazy on purpose — only called from players.js when the owner actually
  // taps the Hot or Cold sort button, never from the Market screen's
  // unconditional render/boot path (this is not needed for the default view).
  function fetchHotCold(force) {
    if (!force && state.hotCold && (Date.now() - state.hotColdAt) < HOT_COLD_TTL_MS) {
      return Promise.resolve(state.hotCold);
    }
    if (state.hotColdPromise) return state.hotColdPromise;
    var reqUrl = workerUrl("/api/hot-cold") +
      "?L=" + encodeURIComponent(state.ctx.leagueId) +
      "&YEAR=" + encodeURIComponent(state.ctx.year);
    var p = fetch(reqUrl, { mode: "cors", credentials: "omit", cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        state.hotColdPromise = null;
        // Contract (worker /api/hot-cold): hot/cold are independently
        // known/unknown. known:true + players:[...] → a real map, [] included.
        // known:false + players:null → UNKNOWN — never fall back to {} here,
        // an empty map would read to the UI as "nobody is trending" instead
        // of "couldn't read MFL".
        var hotMap = null, coldMap = null, hotError = "", coldError = "";
        if (j && j.hot && j.hot.known === true && Array.isArray(j.hot.players)) {
          hotMap = {};
          j.hot.players.forEach(function (row) {
            var pid = safeStr(row && row.id);
            var pct = Number(row && row.percent);
            if (pid && isFinite(pct)) hotMap[pid] = pct;
          });
        } else {
          hotError = safeStr(j && j.hot && j.hot.error) || "Couldn't read MFL's most-added list.";
        }
        if (j && j.cold && j.cold.known === true && Array.isArray(j.cold.players)) {
          coldMap = {};
          j.cold.players.forEach(function (row) {
            var pid = safeStr(row && row.id);
            var pct = Number(row && row.percent);
            if (pid && isFinite(pct)) coldMap[pid] = pct;
          });
        } else {
          coldError = safeStr(j && j.cold && j.cold.error) || "Couldn't read MFL's most-dropped list.";
        }
        state.hotCold = { hot: hotMap, cold: coldMap, hotError: hotError, coldError: coldError, fetchedAt: Date.now() };
        // Only stamp the TTL clock on a FULLY successful read (both sides
        // known). Stamping it unconditionally (as an earlier version of this
        // did) meant a transient MFL/worker hiccup left the UI showing
        // "couldn't read MFL's list" for the full 5-minute TTL -- the Hot/Cold
        // buttons stay enabled the whole time (they only disable while a
        // fetch is actually in flight), so tapping one again silently
        // no-ops via the TTL short-circuit above instead of retrying. Leaving
        // hotColdAt at its prior value (0 on first failure) means the very
        // next tap -- Hot, Cold, either -- attempts a fresh fetch instead of
        // serving stale failure state. Mirrors fetchWaiverState's own
        // "only stamp on success" rule directly above in this file.
        if (hotMap != null && coldMap != null) state.hotColdAt = Date.now();
        return state.hotCold;
      })
      .catch(function () { state.hotColdPromise = null; return state.hotCold; });
    state.hotColdPromise = p;
    return p;
  }

  // ---------- Public API ----------
  window.UPS_MOBILE = {
    boot: boot,
    isCommishOverride: isCommishOverride,
    state: state,
    // BUILD lets a view cache-bust its own lazily-injected assets in lockstep
    // with the app release. Toasts go through ui.showToast below.
    BUILD: BUILD,
    util: {
      safeStr: safeStr,
      safeInt: safeInt,
      pad4: pad4,
      escapeHtml: escapeHtml,
      // Feed-text pair — decodeEntities THEN escapeHtml, never one without the
      // other, and safeHttpUrl at every href sink. See their definitions above.
      decodeEntities: decodeEntities,
      safeHttpUrl: safeHttpUrl,
      fmtUsd: fmtUsd,
      fmtUsdPrecise: fmtUsdPrecise,
      asArray: asArray,
      readCookie: readCookie
    },
    api: {
      workerBase: workerBase,
      workerUrl: workerUrl,
      mflExportUrl: mflExportUrl,
      fetchJson: fetchJson,
      loadAllData: loadAllData,
      // Returns the viewer's MFL_USER_ID for URL-param forwarding on
      // owner-restricted worker writes. Stored in localStorage by the
      // mobile bootstrap (set from ?MFL_USER_ID= URL param when the
      // user clicks "Switch to App View" on the MFL site).
      getStoredMflUserId: getStoredMflUserId
    },
    data: {
      playerById: playerById,
      getRosterFor: getRosterFor,
      findFranchiseById: findFranchiseById,
      acquisitionForPlayer: acquisitionForPlayer,
      getAdjustmentTotalFor: getAdjustmentTotalFor,
      computeCap: computeCap,
      rosterCapMax: rosterCapMax,
      contractLimitsFor: contractLimitsFor,
      rookieSalaryForPick: rookieSalaryForPick,
      parseDraftedField: parseDraftedField,
      deriveTaxiSalary: deriveTaxiSalary,
      // Taxi call-up counter lookup (canon §B2 + tracker Q10). Returns
      // { used, max, permanent_promotion } or null if no call-ups have
      // been recorded for the player. Views use this to render the
      // "Taxi · N/3" chip + the "Promoted" indicator.
      taxiCallupsFor: function (playerId) {
        var map = state.taxiCallupsByPid || {};
        return map[String(playerId)] || null;
      },
      // Taxi-eligibility check (canon §A1 R2-5 + §B2 3yr window).
      // Returns true if the player is in their taxi-eligibility window:
      // drafted R2-5, within 3 league years of their draft, and not
      // permanently promoted. Used to gate the eligibility chip on
      // active-roster rookies + the Demote button.
      // contractStatus: the player's CURRENT contract label (rosterRow.contractStatus).
      // Optional param for back-compat with any caller not yet updated, but
      // every real caller now passes it — see the note below on why.
      // Taxi eligibility = the ONE rule (site/shared/taxi_rule.js, twin of the worker's taxi_rule.js, canon §A1 /
      // §B2 / T2.4): UPS Rookie Draft Round 2 or later (never the NFL round), inside the first 3 league years,
      // never released (still exactly "Rookie-Draft": a cut wipes the contract and a re-acquisition writes a
      // fresh one; a trade keeps it), not permanently promoted — the tracked rule (4th activation recorded from 2026,
      // or a marked call-up: tracked_permanent) or the 2025 legacy rule (on an active roster or IR in any 2025 week:
      // legacy_2025), both from /api/taxi-callups. Activations 1–3 are temporary: demotion stays allowed, after the
      // third too. An older worker without those flags: permanent_promotion stands for both.
      // historicalDraftByPid is the merged UPS draft index of the last 3–4 drafts (windowIndexOnly).
      // An unreadable draft index or call-up history makes the answer UNKNOWN → not eligible here, no Demote.
      taxiStatusFor: function (playerId, contractStatus, isTaxi, isIr) {
        var R = window.UPS_TAXI_RULE;
        var pid = String(playerId || "");
        if (!R || !pid) return null;
        var ups = (state.historicalDraftByPid || {})[pid] || null;
        var callup = (state.taxiCallupsByPid || {})[pid] || null;
        // The call-up counts are read when My Team or a player sheet opens (ensureTaxiCallups), not at boot:
        // until they land, or when they can't be read, permanent promotion is UNKNOWN, never "not promoted".
        var countsKnown = !!state.taxiCallupsByPid && state.taxiCallupsOk !== false;
        var draftOk = !state.historicalDraftByPid || state.historicalDraftByPid.__ok !== false;
        return R.taxiEligibility({
          upsRound: ups ? parseInt(ups.round, 10) : 0, upsYear: ups ? parseInt(ups.year, 10) : 0,
          season: parseInt(state.ctx && state.ctx.year, 10), contractStatus: contractStatus,
          isTaxi: !!isTaxi, isIr: !!isIr, used: callup ? callup.used : 0, pending: callup ? callup.pending : 0,
          draftKnown: draftOk && !!state.historicalDraftByPid, windowIndexOnly: true,
          permanent: !countsKnown ? null
            : !!(callup && (callup.tracked_permanent != null ? callup.tracked_permanent : callup.permanent_promotion)),
          legacy2025: !countsKnown ? null : !!(callup && callup.legacy_2025),
        });
      },
      isTaxiEligibleFor: function (playerId, contractStatus) {
        var host = (this && this.taxiStatusFor) ? this : (window.UPS_MOBILE && window.UPS_MOBILE.data);
        var st = host && host.taxiStatusFor ? host.taxiStatusFor(playerId, contractStatus, false, false) : null;
        return !!(st && st.eligible === true);
      },
      // §B3 IR eligibility — the ONE copy on the mobile side.
      //
      // Canon §B3 / T2.1: IR is for a player holding an NFL IR-type
      // designation. IR carries 50% cap relief (MFL includeIRWithSalary=50)
      // and takes the player off the active-roster max, so who qualifies is a
      // real cap question, not cosmetics.
      //
      // ⚠️ The predicate is matched against the strings MFL ACTUALLY SENDS, not
      // against canon's prose names. Observed live 2026-08-15 across all 339
      // rows: IR (32), IR-PUP (2), IR-NFI (1), Suspended (8), Holdout (2),
      // RETIRED (19), Questionable (234), Out (41). The version this replaces
      // tested `s === "PUP"` / `s === "NFI"`, which can NEVER match, because
      // MFL prefixes both — the real strings are "IR-PUP" / "IR-NFI". It also
      // had no HOLDOUT branch although canon T2.1 lists holdouts explicitly.
      //
      // `indexOf("IR") === 0`, anchored, is doing real work: RETIRED contains
      // "IR" at index 3, and retirees are deliberately NOT IR-eligible — canon
      // D2 handles them with the cap-free-cut rule, a different mechanic with a
      // different cap consequence. A `>= 0` here would quietly hand 19 retired
      // players 50% cap relief.
      //
      // This is character-for-character the expression in worker/src/index.js
      // (the deactivate_ir §B3 gate). Keep them identical: the client decides
      // what to OFFER and the server decides what to ALLOW, and an owner shown
      // a button the server then refuses is the drift we are avoiding.
      //
      // Returns { known, eligible, designation }. `known` is the whole point:
      // when MFL's injuries export didn't read, eligible:false means "we could
      // not tell", NOT "no". Callers must branch on `known` before they say
      // anything to the owner, and must never treat unknown as permission —
      // the worker re-checks server-side and refuses on its own unknown
      // (IR_ELIGIBILITY_UNKNOWN, 502).
      irEligibilityFor: function (playerId) {
        var pid = String(playerId == null ? "" : playerId);
        if (!pid) return { known: false, eligible: false, designation: "" };
        if (!state.injuriesFeedOk) return { known: false, eligible: false, designation: "" };
        var s = (state.injuriesByPid || {})[pid] || "";
        return {
          known: true,
          eligible: s.indexOf("IR") === 0        // IR, IR-PUP, IR-NFI
                 || s.indexOf("SUSPEND") === 0   // Suspended
                 || s.indexOf("HOLDOUT") === 0   // canon T2.1
                 || s.indexOf("COVID") >= 0,     // legacy §B3
          designation: s
        };
      },
      // Read-state of the MFL injuries export, for views that must explain WHY
      // an IR bucket is empty. ok:false = unreadable (unknown); ok:true with
      // rows:0 = read fine and genuinely empty.
      injuryFeedState: function () {
        return { ok: state.injuriesFeedOk === true, rows: safeInt(state.injuriesRowCount, 0) };
      },
      // Optimistic-update helpers — after a successful tag/untag the
      // static tag_submissions.json (ETL-regenerated on a schedule) AND
      // MFL salaries export are stale for ~minutes. Without this the UI
      // shows "Open" slot / "Tag" button even though we JUST submitted.
      // Pushes a synthetic row into BOTH the live state.tagSubmissions
      // (for the immediate render after this call) AND a sidecar list
      // (state.optimisticTagSubmissions) that survives reloadData()
      // overwrites until the canonical JSON confirms the change.
      pushOptimisticTagSubmission: function (entry) {
        if (!entry) return;
        entry.__optimistic = 1;
        if (!Array.isArray(state.tagSubmissions)) state.tagSubmissions = [];
        if (!Array.isArray(state.optimisticTagSubmissions)) state.optimisticTagSubmissions = [];
        state.tagSubmissions.push(entry);
        state.optimisticTagSubmissions.push(entry);
      },
      // Drop-penalty + contract math: delegated entirely to
      // window.UPS_FRONT_OFFICE (site/m/front_office_penalty.js).
      // Callers that need contract math should use UPS_FRONT_OFFICE.* directly
      // so we don't fork copies of the formulas across the mobile codebase.
      dropPenaltyFor: dropPenaltyFor,
      // Authoritative /api/cap-penalty/preview row for one pid (or null).
      capPenaltyFor: capPenaltyFor,
      capPenaltyMeta: function () { return state.capPenaltyMeta; },
      getMyTradeBaitIds: getMyTradeBaitIds,
      getMyTradeBaitLookingFor: getMyTradeBaitLookingFor,
      getMyTradeBaitNoteFor: getMyTradeBaitNoteFor,
      getAllRosteredPids: getAllRosteredPids,
      // Live MFL roster ownership: known / free agent / UNKNOWN. The one rule
      // every surface uses before calling anyone a free agent (see above).
      rosterOwnership: rosterOwnership,
      ownerOfPid: ownerOfPid,
      getYtdScoresMap: getYtdScoresMap,
      getSeasonScoring: getSeasonScoring,
      refreshSeasonScoringIfStale: refreshSeasonScoringIfStale,
      getAdvancedStatsFor: function (pid, year) {
        // year-specific lookup. Defaults to current year.
        var byYear = state.advancedStatsByYear || {};
        if (year != null) {
          var m = byYear[Number(year)];
          return (m && m[String(pid)]) || null;
        }
        if (!state.advancedStatsByPid) return null;
        return state.advancedStatsByPid[String(pid)] || null;
      },
      getAdvancedStatsMap: function (year) {
        if (year != null) {
          return (state.advancedStatsByYear && state.advancedStatsByYear[Number(year)]) || {};
        }
        return state.advancedStatsByPid || {};
      },
      getAdvancedStatsLatestYear: function () { return state.advancedStatsLatestYear || 0; },
      // Reads a screen asks for when it opens (see lazyRead): one shared
      // request per app load; each resolves true when its answer is in state.
      ensureAdvancedStats: ensureAdvancedStats,
      ensureCapPenaltyPreview: ensureCapPenaltyPreview,
      ensureTaxiCallups: ensureTaxiCallups,
      // Have the leaderboards been read this session? Until then the getters
      // above return nothing, which is "not read yet", not "no rows".
      advancedStatsKnown: function () { return !!state.advancedStatsReadAt; },
      taxiCallupsKnown: function () { return !!state.taxiCallupsByPid && state.taxiCallupsOk !== false; },
      // Bumped by pull-to-refresh / Refresh data and by sign-out: a view that
      // keeps its own copies drops them when this changes.
      refreshGen: function () { return refreshGen; },
      getRookieProspects: function () { return state.rookieProspects || []; },
      tradeBaitEntries: function () { return _tradeBaitEntries(); },
      describeTradeBaitToken: function (token) {
        return describeTradeBaitToken(token, state.ctx && state.ctx.year);
      }
    },
    actions: {
      submitDrop: submitDrop,
      writeProblem: writeProblem,
      readWrite: readWrite,
      submitOTBToggle: submitOTBToggle,
      reloadData: reloadData
    },
    // Waiver plumbing — read state/pending, submit a BBID plan or an FCFS
    // add, plus the shared window/limit/plan helpers every waiver surface
    // (Market rows, player sheet, Claims screen, Home card) reads from.
    waivers: {
      fetchState: fetchWaiverState,
      fetchAvailability: fetchWaiverAvailability,
      availability: waiverAvailabilityFor,
      fetchPending: fetchPendingClaims,
      submitPlan: submitWaiverPlan,
      submitFcfs: submitFcfs,
      mode: waiverMode,
      // §5 kill switch + the read-only escape hatch every surface links to.
      writeEnabled: waiverWriteEnabled,
      // Exposed so a view can tell "switched off" from "could not load" —
      // players.js branches its copy on this.
      stateKnown: waiverStateKnown,
      nativeLink: waiverNativeLink,
      limits: waiverLimits,
      when: waiverWhen,
      countdown: waiverCountdown,
      getPlan: getWaiverPlan,
      setPlan: setWaiverPlan,
      pickCount: waiverPickCount,
      clearCount: waiverClearCount,
      withdrawAllPlan: waiverWithdrawAllPlan,
      // Last /pending envelope, `{ known, rounds }` — read `known` before
      // treating `rounds` as anything (contract v2 §1).
      getPending: function () { return state.waiverPending; },
      isDirty: waiverPlanDirty,
      // What MFL was holding the last time this plan was hydrated from it, and
      // the function that puts a fresh /pending envelope in the same terms.
      // Compare the two to learn that MFL's copy moved. Either can be null =
      // UNKNOWN; a caller that gets null must do nothing rather than guess.
      // getPlan() first, so a plan (and basis) still on disk is hydrated.
      mflBasis: function () { getWaiverPlan(); return state.waiverMflSig; },
      // WHICH BBID run this plan is waiting on, unix seconds — or null, which
      // is UNKNOWN ("restored from a record written before this field
      // existed", or written while the calendar had no upcoming run). Never 0.
      // getPlan() first, for the same reason mflBasis does: a plan (and its
      // target) still on disk has to be hydrated before the field is read.
      targetRun: function () { getWaiverPlan(); return state.waiverTargetRun; },
      // MFL's next scheduled BBID run, for stamping a plan's target.
      nextRun: waiverNextRunUnix,
      // The most recent BBID run that has already passed. Pair it with
      // targetRun() to learn that MFL has already processed what is staged
      // here. See waiverLastRun above for the known/unknown contract.
      lastRun: waiverLastRun,
      mflSignature: mflHoldingsSignature,
      adoptVerified: adoptVerifiedPlan,
      // After-run reconcile against a /pending block (or null = the no-read
      // fallback, run-passed-only). See reconcileWaiverPlanWithMfl.
      reconcile: function (block, opts) { return reconcileWaiverPlanWithMfl(block, opts); },
      planSignature: planSignature,
      verifiedSignature: function () { getWaiverPlan(); return state.waiverPlanVerified || ""; },
      // The last change the waiver-state-load reconcile made, for the Claims
      // screen's notice ({cleared_claims, cleared_withdrawals, kept_unsent, …}).
      lastReconcile: function () { return state.waiverReconcileResult || null; },
      errorMessage: waiverErrorMessage,
      // Ground-truth roster-membership check (contract v2's "already resolved"
      // signal) — the viewer's own rostered pids, independent of MFL's
      // pendingWaivers export. See getOwnRosteredPids above.
      getOwnRosterPids: getOwnRosteredPids
    },
    // MFL platform-wide "who's trending" (topAdds/topDrops, FA only). Lazy —
    // fetch() is only ever called from players.js on the first Hot/Cold tap.
    hotCold: {
      fetch: fetchHotCold,
      get: function () { return state.hotCold; },
      isLoading: function () { return !!state.hotColdPromise; }
    },
    route: {
      registerView: registerView,
      navigate: navigate,
      currentRoute: currentRoute,
      renderRoute: renderRoute
    },
    ui: {
      showToast: showToast,
      updateHeader: updateHeader
    }
  };
})();
