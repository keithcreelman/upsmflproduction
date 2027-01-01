/* contract_windows.js — UPS league §B3/§C4/§C5 WINDOW source of truth (client-side).

   Same posture as site/shared/cap_math.js: one calculation that used to live
   as multiple drifting copies. Front Office (front_office.js), Roster
   Workbench (roster_workbench.js) and mobile (front_office_actions.js) each
   kept their own restructureEligible/extensionEligible logic — none of the
   three checked a deadline at all for restructure, and mobile/Roster
   Workbench skipped the §C4 deadline check entirely for a "plain held
   veteran" (a final-year contract with no fresh acquisition/ladder path).
   That is how Dallas Goedert (traded to his current team 2025-11-27, final
   year of a Veteran deal, September 2026 deadline long passed) still showed
   as extension-eligible on mobile on 2026-09-28.

   NOT reimplemented here: the pre-season WW/FCFS/fresh-auction LADDER
   (MYAC -> MYM -> Extension). That boundary is resolved server-side
   (worker/src/league_events_ladder.js contractLadderStage) and read verbatim
   by both browsers already — see tests/ladder_single_implementation.test.mjs.
   This module covers everything else: the §B3 IR designation predicate, the
   §C5 restructure window, and the §C4 "off-ladder" extension deadline matrix
   (held veteran -> September deadline; rookie contract -> May deadline;
   in-season WW/FCFS pickup -> days 15-28; in-season trade acquisition -> 4
   weeks).

   FAILS CLOSED throughout: an unresolvable deadline is never "open" and an
   unrecognized/missing NFL designation is never "eligible".

   Loaded via window.UPS_CONTRACT_WINDOWS, ahead of front_office.js,
   roster_workbench.js and front_office_actions.js.
*/
(function (global) {
  "use strict";

  function safeStr(v) { return v == null ? "" : String(v).trim(); }
  function safeInt(v, fallback) {
    var n = parseInt(v, 10);
    return isFinite(n) ? n : (fallback == null ? 0 : fallback);
  }

  // ── §B3 IR designation eligibility ──────────────────────────────────────
  // Byte-identical to worker/src/index.js's `deactivate_ir` §B3 gate. Prefix
  // tests, not equality and not a broad substring match — "Out" / "Doubtful"
  // / "Questionable" / "Retired" must never match. "RETIRED" deliberately
  // survives the "IR" prefix test ("RETIRED".indexOf("IR") === 3, not 0) —
  // canon D2's cap-free-cut governs retirees, not §B3's 50% IR relief.
  function irDesignationEligible(desig) {
    var s = safeStr(desig).toUpperCase();
    return s.indexOf("IR") === 0        // IR, IR-PUP, IR-NFI, IR-R
        || s.indexOf("SUSPEND") === 0   // Suspended
        || s.indexOf("HOLDOUT") === 0   // canon T2.1
        || s.indexOf("COVID") >= 0;     // legacy §B3
  }

  // The September contract deadline as an INSTANT: 23:59:59 ET on the
  // deadline day. Same parser as worker/src/league_events_ladder.js
  // contractDeadlineUnixFromIso, so a client check can never disagree with
  // the worker about which second the day ends. Returns null on anything
  // unparseable — never a guessed instant.
  //
  // Used ONLY for §C5 restructure below. The worker's §C4 EXTENSION gate
  // (resolveContractDeadlineUtc / getContractDeadlineUtc in worker/src/index.js)
  // uses a DIFFERENT default cutoff — 21:00 ET, not 23:59:59 — and can be
  // pushed later still by a commish-editable calendar override this client
  // cannot read. These two worker gates already disagree with each other by
  // ~3 hours on the deadline day itself; this module does not paper over
  // that, it mirrors each one separately. See extensionVeteranDeadlineUnixMs.
  function contractDeadlineUnixMs(deadlineYmd) {
    var day = safeStr(deadlineYmd).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
    var ms = new Date(day + "T23:59:59-04:00").getTime();
    return isFinite(ms) ? ms : null;
  }

  // The §C4 extension deadline as an INSTANT: 21:00 ET on the deadline day —
  // the worker's getContractDeadlineUtc default ("21:00" when no commish
  // override is configured). desktop front_office.js's own
  // contractDeadlineDateFO already computed exactly this; callers that
  // already have their own correctly-timed Date (front_office.js) should
  // pass ctx.contractDeadlineDate instead of ctx.contractDeadlineYmd so nothing
  // here overrides it. Callers with no prior helper (Roster Workbench,
  // mobile) get this default, which matches the worker's un-configured
  // baseline (a commish override this client cannot read could push it
  // later — that gap pre-dates this module and isn't new).
  function extensionVeteranDeadlineUnixMs(deadlineYmd) {
    var day = safeStr(deadlineYmd).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
    var ms = new Date(day + "T21:00:00-04:00").getTime();
    return isFinite(ms) ? ms : null;
  }

  // ── The May deadline: expiring-rookie extensions AND franchise tags (§C4, §C8.2) ──
  // ONE rule for the calendar, the apps' wording and the worker's lock (Keith 2026-12-06): the last day to submit is the Thursday before
  // Memorial Day weekend, and it locks at 12:00 a.m. ET on the Friday. Memorial Day is the last Monday of May, always in EDT, so the lock is
  // 04:00 UTC. 2026: last day Thursday May 21. 2027: Thursday May 27, locked from Friday May 28 12:00 a.m. ET.
  // -> { lockMs, lastDay: "YYYY-MM-DD", lastDayWords: "Thursday, May 27, 2027" } | null
  function mayDeadline(season) {
    var yr = safeInt(season, 0);
    if (yr < 2000 || yr > 2099) return null;
    var memorial = 31 - ((new Date(Date.UTC(yr, 4, 31)).getUTCDay() + 6) % 7);
    var thursday = memorial - 4;
    return { lockMs: Date.UTC(yr, 4, memorial - 3, 4, 0, 0, 0), lastDay: yr + "-05-" + thursday, lastDayWords: "Thursday, May " + thursday + ", " + yr };
  }

  // ── §C5 Restructure window ──────────────────────────────────────────────
  // Mirrors worker/src/restructure_cap.js checkRestructureWindow exactly:
  // open through end-of-day on the deadline, closed after, and FAILS CLOSED
  // (not open) when the deadline can't be read — a client action must never
  // be offered when the worker cannot even tell whether it will accept it.
  function restructureWindowOpen(nowMs, deadlineYmd) {
    var now = typeof nowMs === "number" ? nowMs : Date.now();
    var deadlineMs = contractDeadlineUnixMs(deadlineYmd);
    if (deadlineMs == null) {
      return {
        open: false, reason: "window_unreadable",
        detail: "Restructure eligibility unavailable.",
        deadline_ms: null
      };
    }
    if (now <= deadlineMs) {
      return { open: true, reason: "offseason", deadline_ms: deadlineMs };
    }
    return {
      open: false, reason: "window_closed",
      detail: "Restructuring closed after the September contract deadline.",
      deadline_ms: deadlineMs
    };
  }

  // ── §C4 Extension window — the OFF-LADDER matrix ────────────────────────
  // Ported verbatim from desktop front_office.js's extensionDeadlineForPlayer
  // (its non-ladder branches only — ladder players never reach this
  // function; see each caller). `player` fields read: years, type
  // (contractStatus), special (contractInfo), acquisitionTypeLabel,
  // acquisitionDate — the shape every surface's rosterContractEligibility
  // already receives.
  //
  // ctx:
  //   season               (number|string, required; missing = nothing is open)
  //   contractDeadlineYmd  the season's ups_contract_deadline ISO day —
  //     used for the veteran branch ONLY when contractDeadlineDate (below)
  //     isn't supplied; parsed at 21:00 ET (extensionVeteranDeadlineUnixMs),
  //     matching the worker's un-configured getContractDeadlineUtc baseline.
  //   contractDeadlineDate (Date, optional) — a caller-precomputed deadline
  //     instant for the veteran branch, e.g. desktop front_office.js's own
  //     contractDeadlineDateFO(). Takes priority over contractDeadlineYmd so
  //     a caller that already has a correctly-timed value (possibly layering
  //     a commish override this module cannot read) is never overridden.
  //   isRookieLikeStatus(statusLc) -> bool   (caller's own classifier)
  //   (The May rookie deadline is mayDeadline() above; no caller supplies its own.)
  //   nowMs                (number, optional — for tests)
  function standardExtensionWindow(player, ctx) {
    ctx = ctx || {};
    var DAY = 86400000;
    var season = safeInt(ctx.season, 0);
    // Season unknown: no window can be placed, so none is open. Never the calendar year.
    if (!season) return { date: null, start: null, basis: "Season unknown", days_until: null, in_window: false, resolved: false };
    var cy = Math.max(0, safeInt(player && player.years, 0));
    var statusLc = safeStr(player && player.type).toLowerCase();
    var infoLc = safeStr(player && player.special).toLowerCase();
    var isRookieLike = typeof ctx.isRookieLikeStatus === "function"
      ? !!ctx.isRookieLikeStatus(statusLc)
      : /rookie/.test(statusLc);
    var expiredRookie = infoLc.indexOf("expired rookie") !== -1 ||
                        (isRookieLike && cy <= 0) || !!(player && player.isExpiredRookie);
    var isRookieContract = isRookieLike || expiredRookie;

    var acqLabel = safeStr(player && player.acquisitionTypeLabel).toLowerCase();
    // A season runs past New Year: a pickup or trade in January is in the same season's transaction log as one in
    // December, and the server (worker/src/extension_eligibility.js) goes by its age alone. So the season's own year or
    // the next one. An earlier year is an old acquisition and opens nothing.
    var acqYr = safeInt(safeStr(player && player.acquisitionDate).slice(0, 4), 0);
    var acquiredThisSeason = acqYr === season || acqYr === season + 1;
    // #1533 (Keith 2026-11-26): "It should be from the time of acquisition."
    // The in-season clocks run from the EXACT instant MFL recorded the claim,
    // add or trade (acquisitionUnix, from buildAcquisitionIndex below) in whole
    // 24-hour days — never from noon of the pickup day. No instant = the window
    // cannot be placed, so it is not open (fails closed).
    var acqUnix = safeInt(player && player.acquisitionUnix, 0);
    var acqMs = acqUnix > 0 ? acqUnix * 1000 : null;

    var isWW = acquiredThisSeason &&
      /\b(ww|fcfs|blind|waiver|free agent)\b/.test(acqLabel) && acqLabel.indexOf("auction") === -1;
    var isTradeAcq = acquiredThisSeason && acqLabel.indexOf("trade") !== -1;
    // A rookie contract (not a Rookie-WW waiver deal) keeps its May
    // rookie-extension window even after a trade (Keith 2026-11-26: final-year
    // rookies "can be extended"); that window always outlasts the 4-week trade
    // window, so the rookie branch governs.
    var isWwStatus = /(^|-)ww(-|$)/.test(statusLc);
    var tradeIsRookieDeal = isTradeAcq && isRookieContract && !isWwStatus;

    var date = null, start = null, basis = "", resolved = true;
    if (isWW) {
      if (acqMs == null) { resolved = false; basis = "WW/FCFS pickup — acquisition time unknown"; }
      else {
        start = new Date(acqMs + 14 * DAY);  // first 14 days = MYM
        date  = new Date(acqMs + 28 * DAY);  // days 15-28 = extension
        basis = "Waiver/FCFS pickup — 14 to 28 days after the add";
      }
    } else if (isTradeAcq && !tradeIsRookieDeal) {
      // 4 weeks from the trade, but never EARLIER than the September deadline
      // every final-year player already has: a veteran traded in July still
      // extends through September. The trade window only ever adds time.
      var vetMs = (ctx.contractDeadlineDate instanceof Date && !isNaN(ctx.contractDeadlineDate.getTime()))
        ? ctx.contractDeadlineDate.getTime() : extensionVeteranDeadlineUnixMs(ctx.contractDeadlineYmd);
      if (acqMs == null) { resolved = false; basis = "Trade-acquired — trade time unknown"; }
      else if (vetMs != null && vetMs > acqMs + 28 * DAY) {
        date  = new Date(vetMs);
        basis = "Veteran — September contract deadline";
      } else {
        date  = new Date(acqMs + 28 * DAY);
        basis = "Trade-acquired — 4 weeks from the trade";
      }
    } else if (isRookieContract && !isWwStatus) {
      // (A Rookie-WW is a one-year WAIVER contract — its window is the pickup
      // clock above, never the rookie-draft May deadline.)
      var may = mayDeadline(season + cy);
      // `date` is the last instant a submission is taken (11:59:59.999 p.m. ET Thursday), so the day a screen prints and its
      // "still open" test both agree with the worker's lock.
      date = may ? new Date(may.lockMs - 1) : null;
      basis = may ? "Rookie — last day to submit " + may.lastDayWords + " (locks 12:00 a.m. ET Friday)" : "Rookie — deadline unavailable";
      resolved = !!date;
    } else if (ctx.contractDeadlineDate instanceof Date && !isNaN(ctx.contractDeadlineDate.getTime())) {
      date = ctx.contractDeadlineDate;
      basis = "Veteran — September contract deadline";
    } else {
      var deadlineMs = extensionVeteranDeadlineUnixMs(ctx.contractDeadlineYmd);
      date = deadlineMs == null ? null : new Date(deadlineMs);
      basis = "Veteran — September contract deadline";
      resolved = !!date;
    }

    var now = typeof ctx.nowMs === "number" ? ctx.nowMs : Date.now();
    var days_until = date ? Math.ceil((date.getTime() - now) / DAY) : null;
    var in_window = resolved && !!date && now <= date.getTime() && (!start || now >= start.getTime());
    return { date: date, start: start, basis: basis, days_until: days_until,
             in_window: in_window, resolved: resolved };
  }


  // ── Acquisition index from MFL's live transaction log (#1533) ───────────
  // One builder for every browser surface (desktop Front Office, mobile,
  // Roster Workbench) so they cannot disagree. Input: MFL's
  // TYPE=transactions export for the season. Output, keyed "fid:pid" (the
  // CURRENT holder's latest acquisition — an add by a previous owner is never
  // read as this owner's):
  //   { fid, pid, kind: "pickup"|"trade"|"auction", source: "BBID"|"FCFS"|
  //     "TRADE"|"AUCTION", unix, date (ET day), label,
  //     clockUnix, mymStartUnix, cooldown: null|"cleared"|"blocked" }
  //
  // clockUnix — when the player's current §C3 clock started (the latest waiver
  //   claim / FCFS add, carried through any trades), whether or not this
  //   holder may use it.
  //
  // mymStartUnix — when this player's §C3 MYM clock started, or null:
  //   * a waiver claim / FCFS add starts it at the add instant;
  //   * a TRADE carries the clock the player already had ("The 14-day clock
  //     does NOT reset on trade" — the new team gets the rest of it), and the
  //     cooldown never follows a trade;
  //   * the reacquisition cooldown (§C3, UPDATED 2026-07-21) withholds it:
  //     a team that dropped him and re-adds him before he has cleared a full
  //     waiver run open to the league (a run starting more than 24 hours after
  //     the drop — the Section 3 dropped-player lock — and before the re-add)
  //     gets the player but no MYM. Keith 2026-11-26: a trade is not a re-add,
  //     so a trade never triggers the cooldown.
  //   * an auction win has none (the pre-season ladder governs it).
  // Waiver runs are canon's fixed cadence (Thu/Fri/Sat/Sun 9:00 AM ET):
  // MFL's own log omits runs that processed nothing, so it cannot prove a
  // run did not happen.
  //
  // Unreadable input → { ok:false } so callers can fail closed rather than
  // read "no acquisitions".
  var DAY_S = 86400;
  function pad4(v) { var d = safeStr(v).replace(/\D/g, ""); return d ? ("0000" + d).slice(-4) : ""; }
  function playerIdsOf(csv) {
    return safeStr(csv).split(",").map(function (x) { return safeStr(x); })
      .filter(function (x) { return /^\d+$/.test(x); });
  }
  function etParts(ms) {
    try {
      var parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23",
        year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" }).formatToParts(new Date(ms));
      var m = {}; parts.forEach(function (p) { m[p.type] = p.value; });
      return m;
    } catch (e) { return null; }
  }
  function etDayFromUnix(unix) {
    var m = etParts(unix * 1000);
    return m ? (m.year + "-" + m.month + "-" + m.day) : "";
  }
  // Is there a scheduled waiver run strictly inside (afterUnix, beforeUnix)?
  function waiverRunBetween(afterUnix, beforeUnix) {
    if (!(beforeUnix > afterUnix)) return false;
    // 9:00 AM ET is 13:00 or 14:00 UTC depending on daylight time.
    var firstDay = Math.floor(afterUnix / DAY_S) * DAY_S;
    for (var day = firstDay; day <= beforeUnix; day += DAY_S) {
      for (var h = 13; h <= 14; h += 1) {
        var r = day + h * 3600;
        if (r <= afterUnix || r >= beforeUnix) continue;
        var m = etParts(r * 1000);
        if (!m || m.hour !== "09" || m.minute !== "00") continue;
        if (m.weekday === "Thu" || m.weekday === "Fri" || m.weekday === "Sat" || m.weekday === "Sun") return true;
      }
    }
    return false;
  }
  // Malformed history fails closed (Codex #1567 round 3): an acquisition row (waiver/FCFS add or drop, auction win, trade) whose timestamp
  // can't be read is never silently dropped. Every player it names is listed in `unreadable`, so a caller can tell "his history can't be
  // read" from "no in-season pickup" (which would otherwise let an MYM through). A row that isn't an object at all can't be attributed to
  // anyone, so the whole index is unreadable ({ ok:false }).
  var ACQ_TYPES = { BBID_WAIVER: 1, FREE_AGENT: 1, AUCTION_WON: 1, TRADE: 1 };
  function playersNamedBy(t) {
    var type = safeStr(t.type).toUpperCase(), out = [];
    if (type === "BBID_WAIVER" || type === "FREE_AGENT") safeStr(t.transaction).split("|").forEach(function (part) { out = out.concat(playerIdsOf(part)); });
    else if (type === "AUCTION_WON") { var a = safeStr(safeStr(t.transaction).split("|")[0]).replace(/\D/g, ""); if (a) out.push(a); }
    else if (type === "TRADE") out = playerIdsOf(t.franchise1_gave_up).concat(playerIdsOf(t.franchise2_gave_up));
    return out;
  }
  function buildAcquisitionIndex(txJson) {
    if (!txJson || !txJson.transactions) return { ok: false, byKey: {} };
    var raw = txJson.transactions.transaction;
    var all = Array.isArray(raw) ? raw : (raw ? [raw] : []);
    if (all.some(function (t) { return !t || typeof t !== "object"; })) return { ok: false, byKey: {} };
    var unreadable = {};
    var rows = all.filter(function (t) {
      if (safeInt(t.timestamp, 0) > 0) return true;
      if (ACQ_TYPES[safeStr(t.type).toUpperCase()]) playersNamedBy(t).forEach(function (pid) { unreadable[pid] = true; });
      return false;
    });
    rows = rows.map(function (t, i) { return { t: t, i: i }; })
      .sort(function (a, b) { return (safeInt(a.t.timestamp, 0) - safeInt(b.t.timestamp, 0)) || (a.i - b.i); })
      .map(function (x) { return x.t; });
    var byKey = {}, holder = {}, lastDrop = {};
    function put(rec) { byKey[rec.fid + ":" + rec.pid] = rec; holder[rec.pid] = rec; }
    rows.forEach(function (t) {
      var type = safeStr(t.type).toUpperCase();
      var ts = safeInt(t.timestamp, 0);
      var fid = pad4(t.franchise);
      if (type === "BBID_WAIVER" || type === "FREE_AGENT") {
        if (!fid) return;
        var parts = safeStr(t.transaction).split("|");
        var drops = parts.length > 1 ? playerIdsOf(parts[parts.length - 1]) : [];
        drops.forEach(function (pid) {
          lastDrop[fid + ":" + pid] = ts;
          if (holder[pid] && holder[pid].fid === fid) delete holder[pid];
        });
        playerIdsOf(parts[0]).forEach(function (pid) {
          var d = lastDrop[fid + ":" + pid];
          var cooldown = null;
          if (d != null) cooldown = waiverRunBetween(d + DAY_S, ts) ? "cleared" : "blocked";
          put({ fid: fid, pid: pid, kind: "pickup", source: type === "BBID_WAIVER" ? "BBID" : "FCFS", unix: ts,
                date: etDayFromUnix(ts),
                label: type === "BBID_WAIVER" ? "WW blind-bid waiver claim" : "WW free-agent add (FCFS)",
                clockUnix: ts, mymStartUnix: cooldown === "blocked" ? null : ts, cooldown: cooldown });
        });
      } else if (type === "AUCTION_WON") {
        var apid = safeStr(safeStr(t.transaction).split("|")[0]).replace(/\D/g, "");
        if (!fid || !apid) return;
        put({ fid: fid, pid: apid, kind: "auction", source: "AUCTION", unix: ts, date: etDayFromUnix(ts),
              label: "FA Auction", clockUnix: null, mymStartUnix: null, cooldown: null });
      } else if (type === "TRADE") {
        var f1 = pad4(t.franchise), f2 = pad4(t.franchise2);
        if (!f1 || !f2) return;
        var moves = playerIdsOf(t.franchise1_gave_up).map(function (pid) { return [pid, f2]; })
          .concat(playerIdsOf(t.franchise2_gave_up).map(function (pid) { return [pid, f1]; }));
        moves.forEach(function (mv) {
          var prev = holder[mv[0]] || null;
          // The clock carries; the cooldown does not — it restricts the team
          // that re-added its own drop, and the receiving team acquired him by
          // trade (Keith 2026-11-26, Marvin Harrison Jr.).
          var clock = prev ? prev.clockUnix : null;
          put({ fid: mv[1], pid: mv[0], kind: "trade", source: "TRADE", unix: ts, date: etDayFromUnix(ts),
                label: "Trade", clockUnix: clock, mymStartUnix: clock, cooldown: null });
        });
      }
    });
    return { ok: true, byKey: byKey, unreadable: unreadable };
  }

  // §C3 in-season MYM clock for a player carrying buildAcquisitionIndex
  // fields (acquisitionMymStartUnix). Open from the clock start through
  // exactly 14 × 24 hours later, inclusive — the same edge the worker's MYM
  // guard uses. The clock is the IN-SEASON rule: a clock that started before
  // NFL Week 1's first kickoff belongs to the pre-season ladder instead.
  // ctx.week1KickoffMs unknown → not open (fails closed), unless the caller
  // passes allowUnresolvedWeek1 (desktop/mobile keep their long-standing
  // behaviour of evaluating the clock when only the kickoff fetch failed).
  function inSeasonMymWindow(player, ctx) {
    ctx = ctx || {};
    var start = safeInt(player && player.acquisitionMymStartUnix, 0);
    var wk1 = typeof ctx.week1KickoffMs === "number" && isFinite(ctx.week1KickoffMs) && ctx.week1KickoffMs > 0 ? ctx.week1KickoffMs : null;
    var now = typeof ctx.nowMs === "number" ? ctx.nowMs : Date.now();
    if (!start) return { open: false, reason: player && player.acquisitionCooldown === "blocked" ? "reacquisition_cooldown" : "no_clock", closesMs: null, daysSince: null };
    if (wk1 == null && !ctx.allowUnresolvedWeek1) return { open: false, reason: "week1_unresolved", closesMs: null, daysSince: null };
    var startMs = start * 1000;
    if (wk1 != null && startMs < wk1) return { open: false, reason: "preseason_ladder", closesMs: null, daysSince: null };
    var closesMs = startMs + 14 * DAY_S * 1000;
    return { open: now >= startMs && now <= closesMs, reason: now > closesMs ? "window_closed" : "", closesMs: closesMs,
             daysSince: Math.floor((now - startMs) / (DAY_S * 1000)) };
  }

  global.UPS_CONTRACT_WINDOWS = {
    irDesignationEligible: irDesignationEligible,
    contractDeadlineUnixMs: contractDeadlineUnixMs,
    extensionVeteranDeadlineUnixMs: extensionVeteranDeadlineUnixMs,
    restructureWindowOpen: restructureWindowOpen,
    standardExtensionWindow: standardExtensionWindow,
    mayDeadline: mayDeadline,
    buildAcquisitionIndex: buildAcquisitionIndex,
    inSeasonMymWindow: inSeasonMymWindow,
    waiverRunBetween: waiverRunBetween
  };
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this));
