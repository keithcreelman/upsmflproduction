/* Mobile player sheet — slim bottom-sheet view of a player.
   Independent of site/shared/player_profile_master.js (per plan: do not
   touch the regular site). Loads /api/player-bundle for season stats. */
(function () {
  "use strict";
  if (!window.UPS_MOBILE) return;

  var U = window.UPS_MOBILE.util;
  var API = window.UPS_MOBILE.api;
  var DATA = window.UPS_MOBILE.data;
  var ACT = window.UPS_MOBILE.actions;

  var bundleCache = {};
  var newsCache = {};          // pid → rendered-ready items[] from /api/player-news (see loadPlayerNews)
  var activeTab = "actions";   // player sheet tab: actions | stats | news | bio
  var currentBundle = null;    // /api/player-bundle result for the open player
  var bundleState = "loading"; // "loading" | "ok" | "error" — the Stats tab never waits forever
  // The game log's own read (/api/player-weekly-box, 2026-10-10): box score,
  // snap counts and red-zone plays per week through the VERIFIED id map — the
  // bundle's crosswalk predates the 2026 draft, so every rookie's log was
  // empty. "unavailable" = the route isn't deployed: fall back to the bundle.
  var weeklyBox = null, weeklyBoxState = "loading", glView = "box";

  // "2026-10-08" → "Oct 8, 2026". Same shape the Contracts list prints, so a
  // window date reads identically wherever the owner meets it. Parsed as a
  // plain y/m/d — never through Date's timezone handling, which would shift an
  // ISO day back one in every US timezone.
  var SHEET_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function prettyIsoDay(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(U.safeStr(iso));
    if (!m) return U.safeStr(iso);
    var mo = parseInt(m[2], 10);
    if (!(mo >= 1 && mo <= 12)) return U.safeStr(iso);
    return SHEET_MONTHS[mo - 1] + " " + parseInt(m[3], 10) + ", " + m[1];
  }

  function ensureMount() {
    var mount = document.getElementById("ups-m-sheet-mount");
    if (!mount) return null;
    if (!mount.firstChild) {
      mount.innerHTML =
        '<div class="ups-m-sheet-overlay" id="ups-m-sheet-overlay">' +
        '  <div class="ups-m-sheet" id="ups-m-sheet" role="dialog" aria-modal="true" aria-label="Player details">' +
        '    <button class="ups-m-sheet-close" id="ups-m-sheet-close" aria-label="Close">×</button>' +
        '    <div class="ups-m-sheet-grip"></div>' +
        '    <div class="ups-m-sheet-head" id="ups-m-sheet-head"></div>' +
        '    <div class="ups-m-sheet-tabs" id="ups-m-sheet-tabs" role="tablist"></div>' +
        '    <div class="ups-m-sheet-body" id="ups-m-sheet-body"></div>' +
        '    <div class="ups-m-sheet-foot" id="ups-m-sheet-foot"></div>' +
        '  </div>' +
        '</div>';
      var overlay = document.getElementById("ups-m-sheet-overlay");
      overlay.addEventListener("click", function (e) {
        if (e.target === overlay) close();
      });
      document.getElementById("ups-m-sheet-close").addEventListener("click", close);
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && overlay.classList.contains("open")) close();
      });
      // Tab switching (Actions / Stats / Bio). Delegated so it survives the
      // per-open re-render of the tab labels.
      var tabsNav = document.getElementById("ups-m-sheet-tabs");
      if (tabsNav) tabsNav.addEventListener("click", function (e) {
        var btn = e.target && e.target.closest ? e.target.closest(".ups-m-sheet-tab") : null;
        if (btn && btn.getAttribute("data-tab")) setTab(btn.getAttribute("data-tab"));
      });
    }
    return mount;
  }

  function close() {
    var overlay = document.getElementById("ups-m-sheet-overlay");
    if (overlay) overlay.classList.remove("open");
    document.body.style.overflow = "";
  }

  function fmtPlayerName(raw) {
    // MFL stores names as "Lastname, Firstname [Suffix]".
    var s = U.safeStr(raw);
    if (!s) return "";
    if (s.indexOf(",") >= 0) {
      var parts = s.split(",");
      var last = (parts[0] || "").trim();
      var rest = (parts[1] || "").trim();
      return rest ? rest + " " + last : last;
    }
    return s;
  }

  var CAP_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  // "2026-10-10T00:14:56.821Z" → "Oct 9, 8:14 PM" (viewer's clock); "" if unreadable.
  function capTime(iso) {
    var t = Date.parse(U.safeStr(iso));
    if (isNaN(t)) return "";
    var d = new Date(t), h = d.getHours(), m = d.getMinutes();
    return CAP_MONTHS[d.getMonth()] + " " + d.getDate() + ", " + ((h % 12) || 12) + ":" + (m < 10 ? "0" : "") + m + " " + (h < 12 ? "AM" : "PM");
  }
  function usd(n) { return "$" + Math.round(Number(n) || 0).toLocaleString("en-US"); }
  // Table cells: the same whole dollars without the "$" (the caption says so),
  // so a five-column year table fits a 320px phone.
  function dol(n) { return Math.round(Number(n) || 0).toLocaleString("en-US"); }
  function wkSpan(a, b) { return a === b ? "Wk " + a : "Wks " + a + "–" + b; }

  // ── Contract money (Keith 2026-10-10) ──
  // The headline is REMAINING GUARANTEED SALARY FOR THE WHOLE CONTRACT, not
  // this season's unpaid salary. Canon (league_context_v1.md §D1 / §6.C1 /
  // §C5.1): the guarantee is ONE pool for the contract, 75% of its total value
  // (TCV re-based by a restructure, reset by an extension), minus every dollar
  // earned under that contract — each finished season in full plus this season
  // week by week over the contract's own earning window. That is exactly what
  // the league cap engine (/api/cap-penalty/preview, the same function the drop
  // cron charges with) returns as `penalty` for the standard rule, so the sheet
  // shows the ENGINE's number and only explains it; nothing is computed here
  // that could disagree with it:
  //   - shown only when penalty = max(0, guaranteed − earned) holds on the row;
  //   - the year-by-year split uses the guarantee in year order (verified to
  //     sum to the engine's figure on all 218 standard contracts, 2026-10-10)
  //     and is hidden when it doesn't add up or MFL's schedule is incomplete;
  //   - the other rules (taxi, sub-$5K, small waiver deals) say what they are.
  // It is NOT "salary − this season's earned" (Josh Allen: $88,000 − $20,706
  // = $67,294, but his remaining guarantee is $66,000 − $20,706 = $45,294).
  var STD_BASES = { guarantee_minus_earned: 1, no_penalty_zero: 1 };
  var RULE_COPY = {
    tcv_under_5k_flat: { amt: "flat", why: "A multi-year contract under $5K total costs a flat $1,000 to cut while 2 or more years remain (canon §D1). It is a set price, not salary earned down." },
    full_year_1k_contract: { amt: "flat", why: "A $1,000-a-year contract costs a flat $1,000 to cut while 2 or more years remain (canon §D1). It has no weekly earning." },
    tcv_under_5k_final_year_exempt: { amt: "zero", why: "A contract under $5K in its final year carries no guarantee (canon §D1/§D2)." },
    one_year_under_5k_exempt: { amt: "zero", why: "A one-year contract under $5K carries no guarantee (canon §D2)." },
    ww_under_5k_exempt: { amt: "zero", why: "A one-year waiver deal under $5K carries no guarantee (canon §D2)." },
    ww_under_5k_earned_na: { amt: "zero", why: "A one-year waiver deal of $4K or less carries no guarantee; earned doesn’t apply (canon §6.C3)." },
    taxi_exempt: { amt: "zero", why: "Taxi-squad players carry no guarantee and don’t count against the cap while on the taxi squad (canon §B2/§D2)." },
    taxi_callup_exempt: { amt: "zero", why: "A taxi-eligible player cut after temporary call-ups, never permanently promoted: cap-free (canon §B2/§D2/T5.2)." },
    taxi_eligible_exempt: { amt: "zero", why: "A taxi-eligible player cut from the active roster: cap-free, wherever he sits (canon T5.2/§D2). The release ends his taxi eligibility." }
  };
  // MFL's year schedule through the shared parser (site/shared/cap_math.js,
  // the same one Front Office uses: bare "Y1-11" tokens are $K too). Unexercised
  // rookie option years ("Y4-20K Option") are kept apart, never in the contract.
  function contractSchedule(rosterRow, cap, season) {
    var CM = window.UPS_CAP_MATH;
    var info = U.safeStr(rosterRow && rosterRow.contractInfo);
    var parsed = CM && CM.parseContractInfo ? CM.parseContractInfo(info) : { yearVals: {}, length: 0 };
    var cl = Number(cap && cap.cl) || parsed.length || 0;
    var played = Number(cap && cap.years_played);
    if (!isFinite(played)) played = Math.max(0, cl - (parseInt(rosterRow && rosterRow.contractYear, 10) || 0));
    // A one-year contract carries no Y-tokens in MFL (145 of them, 2026-10-10):
    // its only year is this season's salary.
    if (cl === 1 && parsed.yearVals[1] == null) {
      var sal1 = Number(cap && cap.current_year_salary) || Number(rosterRow && rosterRow.salary) || 0;
      if (sal1 > 0) parsed.yearVals[1] = sal1;
    }
    var opt = {}, re = /Y(\d+)\s*[-:]\s*\$?[0-9.]+\s*K?\s*Option/gi, m;
    while ((m = re.exec(info))) opt[Number(m[1])] = true;
    var years = [], complete = cl > 0;
    for (var i = 1; i <= cl; i++) {
      var v = parsed.yearVals[i];
      if (v == null || opt[i]) complete = false;
      years.push({ i: i, season: season - played + (i - 1), salary: v == null ? null : v });
    }
    var options = Object.keys(parsed.yearVals).map(Number).filter(function (k) { return k > cl || opt[k]; })
      .map(function (k) { return { i: k, season: season - played + (k - 1), salary: parsed.yearVals[k] }; });
    var sum = years.reduce(function (n, y) { return n + (y.salary || 0); }, 0);
    if (Number(cap && cap.tcv) > 0 && sum !== Number(cap.tcv)) complete = false;
    return { years: years, options: options, complete: complete, played: played, cl: cl };
  }
  // The guarantee used up in year order → per year { gtd, earned, left }.
  function allocateGuarantee(sched, cap) {
    var G = Number(cap.guaranteed) || 0, cum = 0, cur = sched.played + 1;
    return sched.years.map(function (y) {
      var sal = y.salary || 0;
      var gtd = Math.max(0, Math.min(sal, G - cum));
      cum += sal;
      var earned = y.i < cur ? sal : (y.i === cur ? (Number(cap.current_year_earned) || 0) : 0);
      return { season: y.season, salary: sal, earned: earned, gtd: gtd, left: Math.max(0, gtd - earned), current: y.i === cur, past: y.i < cur };
    });
  }

  function contractMoneyHtml(pid, rosterRow) {
    var year = parseInt(window.UPS_MOBILE.state.ctx && window.UPS_MOBILE.state.ctx.year, 10) || 0;
    var meta = DATA.capPenaltyMeta ? DATA.capPenaltyMeta() : null;
    var cap = DATA.capPenaltyFor ? DATA.capPenaltyFor(pid) : null;
    var block = function (inner) { return '<div class="ups-m-sheet-block ups-m-sheet-money"><h4>Contract money</h4>' + inner + '</div>'; };
    var warn = function (t) { return block('<div class="ups-m-sheet-how warn">' + U.escapeHtml(t) + '</div>'); };
    if (!meta) return warn("Loading the remaining guarantee from the league cap engine…");
    if (meta.status !== "ok") return warn("Remaining guaranteed is unavailable: the league cap engine couldn’t be reached. Reload to retry; this block shows no estimate in its place.");
    var at = capTime(meta.calculatedAt);
    var src = "League cap engine" + (at ? ", calculated " + at : "") + ".";
    if (!cap) return warn("Remaining guaranteed is unavailable: this player isn’t in the league cap engine’s list. " + src);
    if (cap.needs_review) return warn("Remaining guaranteed is under review" + (cap.review_reason ? " (" + cap.review_reason + ")" : "") + " — no number is shown. " + src);
    var sched = contractSchedule(rosterRow, cap, year);
    var kv = function (rows) {
      return '<div class="ups-m-sheet-kv">' + rows.map(function (r) {
        return '<div class="lbl' + (r[2] ? " hl" : "") + '">' + U.escapeHtml(r[0]) + '</div><div class="val' + (r[2] ? " hl" : "") + '">' +
          U.escapeHtml(r[1]) + (r[3] ? '<small>' + U.escapeHtml(r[3]) + '</small>' : '') + '</div>';
      }).join("") + '</div>';
    };
    var optionRows = sched.options.map(function (o) {
      return '<tr class="opt"><td>' + o.season + '</td><td>' + dol(o.salary) + '</td><td colspan="3">option — not exercised</td></tr>';
    }).join("");
    var rule = RULE_COPY[cap.basis];
    if (rule) {
      var amt = Number(cap.penalty) || 0;
      var schedLine = sched.years.filter(function (y) { return y.salary != null; }).map(function (y) { return y.season + " " + usd(y.salary); }).join(" · ");
      return block(kv([["Remaining guaranteed", (rule.amt === "flat" ? usd(amt) + " flat" : usd(0)), true],
          ["Salary by year", schedLine || "—"]]) +
        (optionRows ? '<table class="ups-m-gtd-table"><tbody>' + optionRows + '</tbody></table>' : '') +
        '<div class="ups-m-sheet-how"><b>Why.</b> ' + U.escapeHtml(rule.why + " " + src) + '</div>');
    }
    if (!STD_BASES[cap.basis]) return warn("Remaining guaranteed is unavailable: the cap engine priced this contract with a rule this screen doesn’t describe (" + U.safeStr(cap.basis) + "). " + src);
    var G = Number(cap.guaranteed), E = Number(cap.earned), P = Number(cap.penalty);
    if (!(isFinite(G) && isFinite(E) && isFinite(P)) || P !== Math.max(0, G - E)) {
      return warn("Remaining guaranteed is unavailable: the cap engine’s figures for this contract don’t reconcile (guaranteed − earned ≠ its total). Nothing is shown in its place. " + src);
    }
    var tcv = Number(cap.tcv) || 0;
    var alloc = sched.complete ? allocateGuarantee(sched, cap) : null;
    var allocSum = alloc ? alloc.reduce(function (n, y) { return n + y.left; }, 0) : null;
    if (alloc && allocSum !== P) alloc = null;   // never show a split that doesn't add up to the engine's figure
    var earnedParts = [];
    if (alloc) alloc.forEach(function (y) { if (y.past || y.current) earnedParts.push(y.season + " " + usd(y.earned) + (y.current && meta.earnedThroughWeek != null ? " thru Wk " + meta.earnedThroughWeek : "")); });
    var gtdNote = (tcv > 0 && G === Math.floor(tcv * 0.75)) ? "of " + usd(G) + " guaranteed (75% of " + usd(tcv) + ")" : "of " + usd(G) + " guaranteed";
    var rows = [["Remaining guaranteed", usd(P), true, gtdNote], ["Earned so far", usd(E), false, earnedParts.join(" · ")]];
    var table = "";
    if (alloc) {
      table = '<table class="ups-m-gtd-table"><thead><tr><th>Year</th><th>Salary</th><th>Earned</th><th>Gtd</th><th>Left</th></tr></thead><tbody>' +
        alloc.map(function (y) {
          return '<tr' + (y.current ? ' class="cur"' : '') + '><td>' + y.season + '</td><td>' + dol(y.salary) + '</td><td>' + dol(y.earned) +
            '</td><td>' + dol(y.gtd) + '</td><td>' + dol(y.left) + '</td></tr>';
        }).join("") + optionRows +
        '<tr class="tot"><td>Total</td><td>' + dol(alloc.reduce(function (n, y) { return n + y.salary; }, 0)) + '</td><td>' + dol(E) + '</td><td>' + dol(G) + '</td><td>' + dol(P) + '</td></tr>' +
        '</tbody></table><div class="ups-m-gtd-cap">Dollars by contract year. Gtd = the guarantee used up in year order; Left = guaranteed and not yet earned.</div>';
    } else {
      table = '<div class="ups-m-sheet-how warn">MFL’s year-by-year schedule for this contract is incomplete, so the split by year isn’t shown. The totals above are the cap engine’s.</div>';
    }
    // This season's earning, from the same row (the Front Office "Per Wk" rule:
    // salary ÷ this contract's own eligible weeks — never an assumed 17).
    var how = (tcv > 0 && G === Math.floor(tcv * 0.75) ? "Guaranteed = 75% of the " + usd(tcv) + " total value = " + usd(G) + ". " : "Guaranteed = " + usd(G) + " (cap engine). ");
    var seasonRows = [];
    var weeks = cap.eligible_weeks != null ? Number(cap.eligible_weeks) : NaN;
    var base = Number(cap.current_year_salary) > 0 ? Number(cap.current_year_salary) : Number(rosterRow && rosterRow.salary) || 0;
    var cye = cap.current_year_earned == null ? NaN : Number(cap.current_year_earned);
    var thru = meta.earnedThroughWeek;
    if (weeks >= 1 && isFinite(cye)) {
      var start = 18 - weeks, perWk = Math.round(base / weeks);
      seasonRows = [[year + " salary", usd(base)], ["Earning window", wkSpan(start, 17) + " · " + weeks + " wk" + (weeks === 1 ? "" : "s")],
        ["Per week", "≈ " + usd(perWk)], ["Earned this season", usd(cye) + (thru != null ? " · thru Wk " + thru : "")]];
      var counted = thru != null ? Math.max(0, Math.min(weeks, thru - start + 1)) : null;
      var prior = Number(cap.prior_earned) || 0;
      how += "Earned counts each finished season in full" + (prior ? " (" + usd(prior) + ")" : "") + " plus this season by completed week: " +
        ((counted != null && Math.round(base * counted / weeks) === cye)
          ? usd(base) + " × " + counted + " ÷ " + weeks + " = " + usd(cye)
          : usd(cye) + " so far") + " (this season’s earning window: " + wkSpan(start, 17) + "). ";
    } else {
      how += "Earned so far " + usd(E) + ". ";
    }
    how += (E >= G
      ? "Earned " + usd(E) + " already covers the " + usd(G) + " guarantee, so remaining guaranteed is " + usd(P) + "."
      : "Remaining guaranteed = " + usd(G) + " − " + usd(E) + " = " + usd(P) + ", what cutting him now would cost before the team’s rounding.");
    if (alloc) {
      var leftYears = alloc.filter(function (y) { return y.left > 0; }).map(function (y) { return y.season + " " + usd(y.left); });
      if (leftYears.length) how += " By year the guarantee is used up in order, leaving " + leftYears.join(" and ") + ".";
    }
    how += " " + src;
    return block(kv(rows) + table + (seasonRows.length ? kv(seasonRows) : "") +
      '<div class="ups-m-sheet-how"><b>How it’s calculated.</b> ' + U.escapeHtml(how) + '</div>');
  }

  function contractBlockHtml(pid, rosterRow) {
    if (!rosterRow) return '';
    var cy = U.safeStr(rosterRow.contractYear);
    var status = U.safeStr(rosterRow.contractStatus);
    var info = U.safeStr(rosterRow.contractInfo);
    var live = U.safeStr(rosterRow.status);
    var yrsRem = (cy && Number(cy) > 0) ? cy + " yr" + (cy === "1" ? "" : "s") + " left" :
                 (cy === "0" ? "Expired" : "—");
    var cap = DATA.capPenaltyFor ? DATA.capPenaltyFor(pid) : null;
    var terms = [];
    if (cap && Number(cap.cl) > 0) terms.push(["Length", cap.cl + " yr" + (Number(cap.cl) === 1 ? "" : "s") + " · " + yrsRem]);
    else terms.push(["Years left", yrsRem]);
    if (cap && Number(cap.tcv) > 0) terms.push(["Total value", usd(cap.tcv)]);
    if (status) terms.push(["Type", status]);
    if (live) terms.push(["Status", live]);
    return contractMoneyHtml(pid, rosterRow) +
      '<div class="ups-m-sheet-block">' +
        '<h4>Contract</h4>' +
        '<div class="ups-m-sheet-kv">' + terms.map(function (r) { return '<div class="lbl">' + U.escapeHtml(r[0]) + '</div><div class="val">' + U.escapeHtml(r[1]) + '</div>'; }).join("") + '</div>' +
        (info ? '<div class="ups-m-sheet-mflnote">MFL contract note: ' + U.escapeHtml(info) + '</div>' : '') +
      '</div>';
  }

  // The verified UPS owner, under the name: Your team / {franchise} / Free
  // agent / Owner unknown — the app's one ownership rule (DATA.ownerOfPid),
  // the same one the Stats list's "TEAM · owner" tag reads.
  function ownerChipHtml(pid) {
    var own = ownerOf(pid);
    var viewer = window.UPS_MOBILE.state.viewerFranchiseId;
    var cls, txt;
    if (!own.known) { cls = "unk"; txt = "Owner unknown"; }
    else if (own.free) { cls = "fa"; txt = "Free agent"; }
    else if (viewer && U.pad4(viewer) === own.fid) { cls = "mine"; txt = "Your team"; }
    else { cls = "other"; txt = own.name || "Rostered"; }
    return '<div class="ups-m-own-chip ' + cls + '">' + U.escapeHtml(txt) + '</div>';
  }

  function findRosterRowAcrossLeague(pid) {
    // Search every franchise's roster for this pid. Returns { row, fid } or null.
    var s = window.UPS_MOBILE.state;
    if (!s.rosters || !s.rosters.rosters) return null;
    var fr = U.asArray(s.rosters.rosters.franchise);
    for (var i = 0; i < fr.length; i++) {
      var players = U.asArray(fr[i].player);
      for (var j = 0; j < players.length; j++) {
        if (String(players[j].id) === String(pid)) {
          return {
            fid: U.pad4(fr[i].id),
            row: {
              id: String(players[j].id),
              status: U.safeStr(players[j].status),
              salary: Number(players[j].salary || 0),
              contractYear: U.safeStr(players[j].contractYear),
              contractStatus: U.safeStr(players[j].contractStatus),
              contractInfo: U.safeStr(players[j].contractInfo)
            }
          };
        }
      }
    }
    return null;
  }

  function renderStatsBlock(bundle) {
    // Show 3 seasons, anchored to the latest one whose points can be trusted.
    // Fill missing historical data with zeros (Keith 2026-05-15).
    //
    // Sources from /api/player-bundle:
    //   bundle.career_summary  → [{ season, season_points }, ...]   (worker-built)
    //   bundle.profile.playerProfile.seasons.season → [{ year, games, fantasyPoints, ... }]  (MFL)
    //
    // PPG Rank is not yet exposed in the bundle, so we render 0 for now.
    // Wire real ranks later via the advanced-stats-leaderboard endpoint.
    var ctx = window.UPS_MOBILE.state.ctx;
    var curYear = Number(ctx.year) || (new Date().getUTCFullYear());
    // Seed the year window from the latest year with REAL data, not the
    // calendar year. In the NFL offseason ctx.year flips to N before any
    // games have been played, and showing a "2026" row before any 2026
    // games exist duplicates 2025 data into it. latestYearWithData (set
    // by app.js fetchAdvancedStatsLeaderboard) points at the most recent
    // year whose leaderboard returned rows.
    var getLatest = window.UPS_MOBILE.data.getAdvancedStatsLatestYear;
    var anchor = (getLatest && getLatest()) || curYear;
    var seasonScoring = window.UPS_MOBILE.data.getSeasonScoring
      ? window.UPS_MOBILE.data.getSeasonScoring() : null;
    // The leaderboard / D1 career_summary copies lag MFL by a sync. If MFL's
    // own scoring failed, or MFL has posted no current-season score yet, those
    // copies cannot stand in for current-season actual points.
    if (!seasonScoring || !seasonScoring.known || !seasonScoring.seasonWeeks || !seasonScoring.seasonWeeks.length) {
      anchor = Math.min(anchor, curYear - 1);
    }
    var years = [anchor, anchor - 1, anchor - 2];
    ctx.curYearForLeaderboard = anchor;

    var careerByYear = {};
    if (bundle && Array.isArray(bundle.career_summary)) {
      bundle.career_summary.forEach(function (r) {
        if (!r) return;
        careerByYear[Number(r.season)] = r;
      });
    }
    var seasonsByYear = {};
    if (bundle && bundle.profile) {
      var pp = bundle.profile.playerProfile || {};
      U.asArray(pp.seasons && pp.seasons.season).forEach(function (s) {
        if (!s) return;
        seasonsByYear[Number(s.year || s.season)] = s;
      });
    }

    // Per-year leaderboard stats from Advanced Stats Workbench (real PPG +
    // positional rank). Each of the 3 displayed years gets its own
    // leaderboard map; we preload all three at app boot.
    var pid = (window.UPS_MOBILE.state && window.UPS_MOBILE.state._sheetPid) || "";
    var getStats = window.UPS_MOBILE.data.getAdvancedStatsFor;
    // CURRENT season: MFL's own YTD, a week in progress included
    // (site/m/season_scoring.js) — the exact numbers the Players market shows
    // on the row that opened this sheet. career_summary is built from D1
    // src_weekly, which lags MFL by a sync and on 2026-09-29 held no free-agent
    // or taxi weeks at all (Chase McLaughlin: no 2026 row vs MFL's 42.1; Lukas
    // Van Ness: 1 G / 3.5 vs MFL's 3 G / 37.5). Earlier seasons are unchanged.
    var live = liveSeasonRow(pid);
    // A posted week of MFL scoring IS real current-season data, even on the
    // days before the stats leaderboard has rebuilt with any rows for it.
    if (live && live.season > years[0]) {
      years = [live.season, live.season - 1, live.season - 2];
      ctx.curYearForLeaderboard = live.season;
    }
    var pendingYears = [];
    var rows = years.map(function (y) {
      var c = careerByYear[y] || {};
      var s = seasonsByYear[y] || {};
      var stats = getStats ? getStats(pid, y) : null;
      var games, pts, ppg, ppgRank;
      if (live && y === live.season) {
        return statRowHtml(y, live.games, live.pts, live.ppg, live.rank);
      }
      // Prefer career_summary — the SAME source the desktop master profile
      // uses (site/shared/player_profile_master.js). It carries games_played,
      // season_points, avg_ppg AND pos_ppg_rank and is internally consistent,
      // so the table matches desktop. Fall back to the Advanced-Stats
      // leaderboard (league-wide, may omit a player in a given year), then to
      // MFL playerProfile.seasons.
      if (c && (c.season_points != null || c.games_played != null)) {
        games = Number(c.games_played || 0);
        pts = Number(c.season_points || 0);
        ppg = Number(c.avg_ppg != null ? c.avg_ppg : (games > 0 ? pts / games : 0));
        // A rank the worker holds back until the #1307 recount comes as null
        // with rank_pending: "—" and the note below, never 0.
        if (c.rank_pending && c.rank_pending.fields && c.rank_pending.fields.indexOf("pos_ppg_rank") !== -1) {
          ppgRank = "—";
          pendingYears.push(y);
        } else {
          ppgRank = Number(c.pos_ppg_rank || 0);
        }
      } else if (stats) {
        // The column is MFL SCORED WEEKS (0.0 included), like career_summary's
        // games_played and MFL's own AVG. The leaderboard's `games` is nflverse
        // NFL games played — a different count — so derive the MFL count from
        // its own pts/PPG instead (exact: mfl_ppg = mfl_points / weeks scored).
        // A 0.0-PPG season can't be divided back out, so it shows "—".
        pts = Number(stats.mfl_points || 0);
        ppg = Number(stats.mfl_ppg || 0);
        games = ppg ? Math.round(pts / ppg) : null;
        ppgRank = Number(stats.posRank || 0);
      } else if (s.games != null || s.gamesPlayed != null || s.fantasyPoints != null || s.points != null) {
        // MFL's playerProfile counts NFL games, not MFL scored weeks, so its
        // count (and any PPG divided by it) can't sit under this header.
        pts = Number(s.fantasyPoints || s.points || s.total || 0) || 0;
        games = null;
        ppg = null;
        ppgRank = Number(s.pos_ppg_rank || 0) || 0;
      } else {
        games = 0; pts = 0; ppg = 0; ppgRank = 0;   // no data at all: zeros (Keith 2026-05-15)
      }
      return statRowHtml(y, games, pts, ppg, ppgRank);
    }).join("");

    return '' +
      '<div class="ups-m-gl-wrap"><table class="ups-m-stat-table">' +
        '<thead><tr><th>Year</th><th title="MFL scored weeks: weeks MFL posted a score, 0.0 included. Not NFL games played.">MFL Wks</th>' +
          '<th>Pts</th><th title="Points per MFL scored week">PPG</th><th>PPG Rk</th></tr></thead>' +
        '<tbody>' + rows + '</tbody>' +
      '</table></div>' +
      '<div class="ups-m-stat-basis">' + U.escapeHtml(live
        ? live.season + ": " + live.basis
        : (!seasonScoring || !seasonScoring.known)
          ? curYear + ": points unavailable — MFL's scoring could not be read"
          : "No " + curYear + " MFL scores yet. Rows above are earlier seasons, each under its year.") + '</div>' +
      (pendingYears.length
        ? '<div class="ups-m-stat-basis">' + pendingYears.join(", ") + " PPG Rk: Rank pending historical reconciliation.</div>"
        : "");
  }

  // ── Game log (Stats tab, Keith 2026-10-10) ──
  // One row per week of this season: MFL's own league-scored points for that
  // week (the same W=ALL read as every points number in the app) beside that
  // week's box score from the player bundle the sheet already loads (nflverse,
  // which runs a few days behind MFL). Week labels:
  //   points        MFL posted a score row (0.0 included); ● = week in progress
  //   BYE           no row and it's his NFL team's bye week (MFL's bye list)
  //   DNP           no row in a finished week that wasn't his bye
  //   not played    no row yet in the week still being played
  var byeCache = { year: "", map: null, loading: false, failed: false };
  function loadByes(year) {
    if (byeCache.year === year && (byeCache.map || byeCache.loading)) return;
    byeCache = { year: year, map: null, loading: true, failed: false };
    var ctx = window.UPS_MOBILE.state.ctx || {};
    fetch(API.workerUrl("/api/mfl-export?TYPE=nflByeWeeks&L=" + encodeURIComponent(ctx.leagueId || "") +
        "&YEAR=" + encodeURIComponent(year) + "&JSON=1"), { mode: "cors", credentials: "omit" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        var m = {};
        U.asArray(j && j.nflByeWeeks && j.nflByeWeeks.team).forEach(function (t) {
          if (t && t.id) m[String(t.id).toUpperCase()] = parseInt(t.bye_week, 10);
        });
        byeCache.map = m; byeCache.loading = false; byeCache.failed = !j;
        if (activeTab === "stats") renderTabBody();
      })
      .catch(function () {
        byeCache.map = {}; byeCache.loading = false; byeCache.failed = true;
        if (activeTab === "stats") renderTabBody();
      });
  }
  function gameLogCols(grp) {
    function n(v) { return v == null ? null : Number(v); }
    function pair(a, b) { return (a == null && b == null) ? null : (Number(a) || 0) + "/" + (Number(b) || 0); }
    // "att-yds"; a loss reads "3-(−3)", not "3--3"
    function dash(a, b) { if (a == null && b == null) return null; var y = Number(b) || 0; return (Number(a) || 0) + "-" + (y < 0 ? "(−" + (-y) + ")" : y); }
    // Columns sized to fit a 320px sheet (agent measurements 2026-10-10).
    // TD columns say whose TDs they count, the Stats list's labels (QA 2026-10-11:
    // a receiver's rushing TD read "TD 0" next to his points); RB's TD = all of his.
    if (grp === "QB") return [["Yds", function (r) { return n(r.pass_yds); }], ["PaTD", function (r) { return n(r.pass_tds); }],
      ["Int", function (r) { return n(r.pass_ints); }], ["Rush", function (r) { return dash(r.rush_att, r.rush_yds); }]];
    if (grp === "RB") return [["Rush", function (r) { return dash(r.rush_att, r.rush_yds); }], ["Rec", function (r) { return dash(r.receptions, r.rec_yds); }],
      ["TD", function (r) { return (r.rush_tds == null && r.rec_tds == null) ? null : (Number(r.rush_tds) || 0) + (Number(r.rec_tds) || 0); }]];
    if (grp === "WR" || grp === "TE") return [["Tgt", function (r) { return n(r.targets); }], ["Rec", function (r) { return n(r.receptions); }],
      ["Yds", function (r) { return n(r.rec_yds); }], ["RecTD", function (r) { return n(r.rec_tds); }]];
    if (grp === "DL" || grp === "LB") return [["Solo", function (r) { return n(r.def_tackles_solo); }], ["Ast", function (r) { return n(r.def_tackles_ast); }],
      ["Sk", function (r) { return n(r.def_sacks); }], ["TFL", function (r) { return n(r.def_tfl); }]];
    if (grp === "DB") return [["Solo", function (r) { return n(r.def_tackles_solo); }], ["Ast", function (r) { return n(r.def_tackles_ast); }],
      ["PD", function (r) { return n(r.def_pass_def); }], ["INT", function (r) { return n(r.def_ints); }]];
    if (grp === "PK") return [["FG", function (r) { return pair(r.fg_made, r.fg_att); }], ["XP", function (r) { return pair(r.xp_made, r.xp_att); }]];
    if (grp === "PN") return [["Punts", function (r) { return n(r.punts); }], ["Yds", function (r) { return n(r.punt_yds); }], ["I20", function (r) { return n(r.punt_inside20); }]];
    return [];
  }
  // Red-zone view of the game log (QB/RB/WR/TE): inside the 20, two-point
  // tries excluded. No red-zone row in a week he has a box score = no red-zone
  // plays (0); a field the data doesn't have yet (pre-0168 rows) = "—".
  function gameLogRzCols(grp) {
    function n(v) { return v == null ? null : Number(v); }
    if (grp === "QB") return [["Att", function (z) { return n(z.pass_att_i20); }], ["Cmp", function (z) { return n(z.pass_cmp_i20); }],
      ["TD", function (z) { return n(z.pass_tds_i20); }], ["Sk", function (z) { return n(z.sacks_i20); }]];
    if (grp === "RB") return [["Car", function (z) { return n(z.rush_att_i20); }], ["I5", function (z) { return n(z.rush_att_i5); }],
      ["TD", function (z) { return n(z.rush_tds_i20); }], ["Tgt", function (z) { return n(z.targets_i20); }]];
    if (grp === "WR" || grp === "TE") return [["Tgt", function (z) { return n(z.targets_i20); }], ["Rec", function (z) { return n(z.rec_i20); }],
      ["TD", function (z) { return n(z.rec_tds_i20); }], ["EZ", function (z) { return n(z.targets_ez); }]];
    return [];
  }
  // Usage view (RB/WR/TE, 2026-10-10): his offensive snaps, his share of his
  // team's offensive snaps in that game, and targets. A week with no snap row
  // is "—" (not 0%); 0 offensive snaps with his team's total known is a real 0%.
  function gameLogUsageCols() {
    return [["Snaps", function (u) { return u.off; }],
      // Never over 100%: his snaps above his team's that game is a bad source row, so "—".
      ["Snap%", function (u) { return u.off == null || !u.team_off || u.off < 0 || u.off > u.team_off ? null : Math.round(100 * u.off / u.team_off) + "%"; }],
      ["Tgt", function (u) { return u.tgt; }]];
  }
  var RZ_ZERO = { pass_att_i20: 0, pass_cmp_i20: 0, pass_tds_i20: 0, sacks_i20: 0, rush_att_i20: 0, rush_att_i5: 0, rush_tds_i20: 0,
                  targets_i20: 0, rec_i20: 0, rec_tds_i20: 0, targets_ez: 0 };
  function gameLogHtml(pid, bundle, state) {
    var SSMOD = window.UPS_MOBILE_SEASON_SCORING;
    var ss = DATA.getSeasonScoring ? DATA.getSeasonScoring() : null;
    if (!SSMOD || !ss || !ss.known || !ss.seasonWeeks || !ss.seasonWeeks.length) return "";
    var season = Number(ss.season), last = ss.latestWeek;
    var pl = DATA.playerById(pid);
    var FOL = window.UPS_FRONT_OFFICE_LINEUP;
    var grp = FOL && FOL.posGroup ? FOL.posGroup(U.safeStr(pl && pl.position).toUpperCase()) : "";
    var team = U.safeStr(pl && pl.team).toUpperCase();
    loadByes(String(season));
    var bye = byeCache.map ? byeCache.map[team] : null;
    var st = ss.byPid[String(pid)];
    var pts = (st && st.weeks) || {};
    // Box score + snaps + red zone: the game log's own route when it answers,
    // else the bundle's nfl_weekly (box only).
    var wb = weeklyBoxState === "ok" && weeklyBox ? weeklyBox : null;
    var box = {}, snaps = {}, rz = {}, boxMax = 0;
    if (wb) {
      U.asArray(wb.weeks).forEach(function (x) {
        var w = Number(x.week);
        if (x.box) { box[w] = x.box; boxMax = Math.max(boxMax, w); }
        if (x.snaps) snaps[w] = x.snaps;
        if (x.redzone) rz[w] = x.redzone;
      });
    } else {
      U.asArray(bundle && bundle.nfl_weekly).forEach(function (r) {
        if (r && Number(r.season) === season) { box[Number(r.week)] = r; boxMax = Math.max(boxMax, Number(r.week) || 0); }
      });
    }
    var rzCols = wb ? gameLogRzCols(grp) : [];
    var hasSnaps = Object.keys(snaps).length > 0;
    var useUsage = !!wb && hasSnaps && (grp === "RB" || grp === "WR" || grp === "TE");
    var view = rzCols.length && glView === "rz" ? "rz" : useUsage && glView === "usage" ? "usage" : "box";
    var cols = view === "rz" ? rzCols : view === "usage" ? gameLogUsageCols() : gameLogCols(grp);
    var live = {}; ss.liveWeeks.forEach(function (w) { live[w] = true; });
    var boxState = wb ? "ok" : (weeklyBoxState === "loading" ? "loading" : state);
    // Most recent week first: by Week 17 the live week would otherwise sit at
    // the bottom of 17 rows.
    var byesKnown = !!byeCache.map && !byeCache.failed;
    var rows = [];
    for (var w = last; w >= 1; w--) {
      var has = Object.prototype.hasOwnProperty.call(pts, w), b = box[w] || null, sn = snaps[w] || null;
      var snapTot = sn ? (Number(sn.off) || 0) + (Number(sn.def) || 0) + (Number(sn.st) || 0) : null;
      var label, cls = "", ttl = "";
      if (has) label = window.UPS_MOBILE_SEASON_SCORING.fmt1(pts[w]) + (live[w] ? '<span class="ups-m-gl-live" title="Week in progress"></span>' : "");
      else if (bye === w) { label = "BYE"; cls = "bye"; }
      else if (live[w] || w > ss.finalThrough) { label = "—"; cls = "dim"; ttl = "Not played yet"; }
      // With snap counts: say what happened. A snap row with 0 snaps, or no
      // snap row while his team played, is "no snaps" — not a guess.
      // (only for a player with snap rows this season: no rows at all = no NFL team, not "no snaps")
      else if (wb && wb.pfr_id && hasSnaps && (snapTot === 0 || (!sn && w <= (wb.box_through_week || 0)))) { label = "0 snp"; cls = "dnp"; ttl = "His team played; he had no snaps"; }
      // DNP only when the bye list was read: otherwise a bye would be called DNP.
      else if (byesKnown) { label = "DNP"; cls = "dnp"; ttl = "No MFL score this week"; }
      else { label = "—"; cls = "dim"; }
      // Red zone and usage stop where the box score does: a week past its
      // coverage (e.g. Thursday's game before the week is in) reads "—", not
      // numbers under a "Box score: Wks 1–4" note (QA 2026-10-11).
      var pastBox = !!(wb && wb.box_through_week && w > wb.box_through_week);
      var src = pastBox && view !== "box" ? null
        : view === "rz" ? (rz[w] || (b ? RZ_ZERO : null))
        : view === "usage" ? (sn || b ? { off: sn ? (sn.off == null ? null : Number(sn.off)) : null, team_off: sn && sn.team_off ? Number(sn.team_off) : null,
                                          tgt: b ? (b.targets == null ? null : Number(b.targets)) : null } : null)
        : b;
      var cell = function (c) {
        if (!src) return '<td>' + (boxState === "loading" && has ? "…" : "—") + '</td>';
        var v = c[1](src); return '<td>' + (v == null ? "—" : U.escapeHtml(String(v))) + '</td>';
      };
      rows.push('<tr class="' + cls + '"' + (ttl ? ' title="' + ttl + '"' : "") + '><td>' + w + (b && b.opponent ? ' <small>' + U.escapeHtml(b.opponent) + '</small>' : '') + '</td><td class="pts">' + label + '</td>' +
        cols.map(cell).join("") + '</tr>');
    }
    var liveTxt = ss.liveWeeks.length ? " (● Wk " + ss.liveWeeks.join(", ") + " in progress)" : "";
    var vbtn = function (id, label) {
      return '<button type="button" data-glview="' + id + '" aria-pressed="' + (view === id) + '"' + (view === id ? ' class="on"' : "") + '>' + label + '</button>';
    };
    var toggle = rzCols.length || useUsage
      ? '<div class="ups-m-gl-views" role="group" aria-label="Game log view">' + vbtn("box", "Box score") +
          (useUsage ? vbtn("usage", "Usage") : "") + (rzCols.length ? vbtn("rz", "Red zone") : "") + '</div>'
      : "";
    var boxNote = boxState === "error" ? "Box score couldn’t be loaded — close and reopen to retry."
      : boxState === "loading" ? "Loading the box score…"
      : wb && !wb.gsis_id ? "Box score unavailable: no verified NFL id for this player, so only MFL points show."
      : boxMax ? "Box score: nflverse" + (wb && wb.box_through_week ? ", Wks 1–" + wb.box_through_week : "; his latest row is Wk " + boxMax) + "."
      : wb ? "No NFL stat rows for him this season" + (wb.box_through_week ? " (through Wk " + wb.box_through_week + ")" : "") + "."
      : ss.finalThrough >= 1 && Object.keys(pts).length
        ? "Box score isn’t linked for him: the player data has no NFL stat rows under his ID (often a rookie not yet matched), so only MFL points show."
        : "No box score yet this season.";
    return '<h4 class="ups-m-gl-h">' + season + ' game log</h4>' + toggle +
      '<div class="ups-m-gl-wrap"><table class="ups-m-gl-table"><thead><tr><th>Wk · opp</th><th>Pts</th>' + cols.map(function (c) { return '<th>' + c[0] + '</th>'; }).join("") + '</tr></thead>' +
        '<tbody>' + rows.join("") + '</tbody></table></div>' +
      '<div class="ups-m-stat-basis">Pts: actual MFL points, UPS scoring, ' + U.escapeHtml(SSMOD.weeksLabel(ss.seasonWeeks)) + (liveTxt ? " " + U.escapeHtml(liveTxt) : "") + '. ' +
        boxNote + (view === "rz" ? " Red zone: inside the opponent’s 20; two-point tries excluded; sacks are not attempts." : "") +
        (view === "usage" ? " Usage: nflverse snap counts. Snap% = his offensive snaps ÷ his team’s offensive snaps that game; — = no snap row (Snaps, Snap%) or no box-score row (Tgt)." : "") +
        (wb && wb.pfr_id && hasSnaps ? " 0 snp = his team played and he had no snaps." : "") +
        (byeCache.failed ? " Bye weeks couldn’t be read, so a week without a score shows —, not DNP." : " DNP = no MFL score in a finished week that wasn’t his bye.") +
        '</div>';
  }

  // Points/PPG text below: the ONE shared formatter, season_scoring.js fmt1 (decimal half-up: 19.35 → 19.4),
  // the same function the desktop Front Office uses (Keith 2026-10-21).
  function statRowHtml(y, games, pts, ppg, ppgRank) {
    return '<tr>' +
      '<td>' + y + '</td>' +
      '<td>' + (games == null ? "—" : games) + '</td>' +
      '<td>' + window.UPS_MOBILE_SEASON_SCORING.fmt1(pts) + '</td>' +
      '<td>' + (ppg == null ? "—" : window.UPS_MOBILE_SEASON_SCORING.fmt1(ppg)) + '</td>' +
      // A string is a word in place of a number ("unranked", current season).
      '<td>' + (typeof ppgRank === "string" ? U.escapeHtml(ppgRank) : (ppgRank > 0 ? ppgRank : 0)) + '</td>' +
    '</tr>';
  }

  // Actions tab: this season's actual MFL points in one line — the SAME
  // numbers (liveSeasonRow) as the sheet's Stats tab, the Stats list row that
  // opened it and Search (seasonPoints / seasonPointsBasis below). When MFL's
  // scoring can't be read it says so instead of disappearing.
  function pointsSummaryHtml(pid) {
    var sp = seasonPoints(pid);
    var basis = seasonPointsBasis();
    if (!sp) {
      return '<div class="ups-m-sheet-block ups-m-sheet-pts">' +
        '<div class="ups-m-stat-basis' + (basis.warn ? " warn" : "") + '">' + U.escapeHtml(basis.text) + '</div></div>';
    }
    var tile = function (v, l) { return '<div><b>' + U.escapeHtml(v) + '</b><small>' + U.escapeHtml(l) + '</small></div>'; };
    return '<div class="ups-m-sheet-block ups-m-sheet-pts">' +
      '<div class="ups-m-sheet-pts-row">' +
        tile(window.UPS_MOBILE_SEASON_SCORING.fmt1(sp.pts), "Pts · " + sp.weeks) +
        tile(sp.ppg != null ? window.UPS_MOBILE_SEASON_SCORING.fmt1(sp.ppg) : "—", "PPG · " + sp.games + " MFL wk" + (sp.games === 1 ? "" : "s")) +
        tile(sp.rankLabel, "PPG rank") +
      '</div>' +
      '<div class="ups-m-stat-basis">' + U.escapeHtml(basis.text) + '</div>' +
    '</div>';
  }

  // ONE reading of this season's points for every surface that shows them:
  // this sheet (Actions and Stats tabs) and Search (Keith 2026-10-12: "Search
  // and the player sheet must show the same points, rank, source weeks and
  // freshness state"). Search used to read the D1 leaderboard copy, which stops
  // at the last sync (Dak Prescott 107.5 there, 125.5 on MFL with Week 5 in
  // progress) and ranked by its own rule. Both now read MFL's W=ALL through
  // liveSeasonRow, and neither falls back to an older copy: no MFL scoring = no
  // points, said on screen.
  function clockLabel(ms) {
    if (!ms) return "";
    var d = new Date(ms); if (isNaN(d.getTime())) return "";
    var h = d.getHours(), m = d.getMinutes();
    return ((h % 12) || 12) + ":" + (m < 10 ? "0" : "") + m + " " + (h < 12 ? "AM" : "PM");
  }
  // { ok, warn, text }: the source, weeks, week in progress, rank minimum and
  // when MFL was read — the line under the points wherever they show.
  function seasonPointsBasis() {
    var D = window.UPS_MOBILE.data;
    var SSMOD = window.UPS_MOBILE_SEASON_SCORING;
    var ss = D && D.getSeasonScoring ? D.getSeasonScoring() : null;
    var yr = (ss && ss.season) || U.safeStr((window.UPS_MOBILE.state.ctx || {}).year);
    // Until MFL posts a score for THIS season: "—" and this line, never an
    // earlier season's points or rank (Keith 2026-10-12). Earlier seasons
    // appear only in the sheet's Stats tab, each row under its own year.
    if (ss && (ss.reason === "season_mismatch" || ss.reason === "season_unverified")) return { ok: false, warn: true, text: "Points unavailable: MFL’s scores aren’t marked as " + yr + ", so none are shown." };
    if (!SSMOD || !ss || !ss.known) return { ok: false, warn: true, text: "Points unavailable: MFL’s scoring couldn’t be read, so no points or ranks are shown." };
    if (!ss.seasonWeeks || !ss.seasonWeeks.length) return { ok: false, warn: false, text: "No " + yr + " MFL scores yet." };
    var min = ss.rankMinimum ? ss.rankMinimum(0) : 1;
    var at = clockLabel(ss.fetchedAt);
    // The season is named, so a final season shown after the calendar turns
    // still reads as which season it is.
    return { ok: true, warn: false, text: "Actual " + yr + " MFL points, UPS scoring · " + SSMOD.weeksLabel(ss.seasonWeeks) +
      (ss.liveWeeks.length ? " · Wk " + ss.liveWeeks.join(", ") + " in progress" : ss.finalKnown ? " (final)" : "") +
      " · Rank needs " + min + "+ MFL wk" + (min === 1 ? "" : "s") + (at ? " · MFL read " + at : "") };
  }
  // { season, weeks, games, pts, ppg (null with no MFL week), rank (number or
  // null), rankLabel ("#4 QB" / "unranked" / "—") } or null when there is
  // nothing current to show (see seasonPointsBasis for why).
  function seasonPoints(pid) {
    var live = liveSeasonRow(pid);
    if (!live) return null;
    var SSMOD = window.UPS_MOBILE_SEASON_SCORING;
    var ss = DATA.getSeasonScoring ? DATA.getSeasonScoring() : null;
    var pl = DATA.playerById(pid);
    var FOL = window.UPS_FRONT_OFFICE_LINEUP;
    var grp = FOL && FOL.posGroup ? FOL.posGroup(U.safeStr(pl && pl.position).toUpperCase()) : "";
    var ranked = typeof live.rank === "number" && live.rank > 0;
    return {
      season: live.season,
      weeks: SSMOD.weeksLabel(ss.seasonWeeks),
      games: live.games,
      pts: live.pts,
      ppg: live.games > 0 ? live.ppg : null,
      rank: ranked ? live.rank : null,
      rankLabel: ranked ? "#" + live.rank + (grp && grp !== "OTH" ? " " + grp : "") : (live.games > 0 ? "unranked" : "—")
    };
  }

  // { season, games, pts, ppg, rank, basis } for the current season from MFL's
  // league scoring (its YTD), or null when MFL has posted nothing to show.
  function liveSeasonRow(pid) {
    var D = window.UPS_MOBILE.data;
    var SSMOD = window.UPS_MOBILE_SEASON_SCORING;
    var ss = D && D.getSeasonScoring ? D.getSeasonScoring() : null;
    if (!pid || !SSMOD || !ss || !ss.known || !ss.seasonWeeks || !ss.seasonWeeks.length || !ss.season) return null;
    var FOL = window.UPS_FRONT_OFFICE_LINEUP;
    // Same rank minimum as the Players market (season_scoring rankMinimum):
    // below it the PPG stays and the rank cell says "unranked".
    var min = ss.rankMinimum ? ss.rankMinimum(0) : 1;
    if (!ss._sheetRank) {
      ss._sheetRank = SSMOD.rankMap(ss.byPid, function (id) {
        var pl = D.playerById(id);
        var g = FOL && FOL.posGroup ? FOL.posGroup(U.safeStr(pl && pl.position).toUpperCase()) : "";
        return (g && g !== "OTH") ? g : "";
      }, min);
    }
    var st = ss.byPid[String(pid)];
    var rk = ss._sheetRank[String(pid)];
    return {
      season: Number(ss.season),
      games: st ? st.games : 0,
      pts: st ? st.pts : 0,
      ppg: st && st.ppg != null ? st.ppg : 0,
      rank: rk ? rk.rank : (st && st.games > 0 ? "unranked" : 0),
      basis: "MFL's YTD, league scoring, " + SSMOD.weeksLabel(ss.seasonWeeks) +
        (ss.liveWeeks.length ? " — Wk " + ss.liveWeeks.join(", ") + " in progress, games already played count"
          : ss.finalKnown ? " (final)" : "") +
        " · PPG rank needs " + min + "+ MFL wk" + (min === 1 ? "" : "s")
    };
  }

  var weeklyBoxCache = {};
  function loadWeeklyBox(pid) {
    var ctx = window.UPS_MOBILE.state.ctx || {};
    var ss = DATA.getSeasonScoring ? DATA.getSeasonScoring() : null;
    var season = (ss && ss.season) || ctx.year;
    var key = pid + "|" + season;
    if (weeklyBoxCache[key]) return Promise.resolve(weeklyBoxCache[key]);
    return fetch(API.workerUrl("/api/player-weekly-box?season=" + encodeURIComponent(season) + "&mfl_id=" + encodeURIComponent(pid) +
        "&L=" + encodeURIComponent(ctx.leagueId || "")), { mode: "cors", credentials: "omit" })
      .then(function (r) {
        if (r.status === 404) return { state: "unavailable", data: null };
        return r.ok ? r.json().then(function (j) { return j && j.ok ? { state: "ok", data: j } : { state: "error", data: null }; }) : { state: "error", data: null };
      })
      .then(function (res) { if (res.state === "ok") weeklyBoxCache[key] = res; return res; })
      .catch(function () { return { state: "error", data: null }; });
  }

  // ── Injury and roster status (Keith 2026-10-10) ──
  // ONE loader for the Stats → Players list and this sheet. /api/player-status
  // gives this week's OFFICIAL NFL injury report designation (Out / Doubtful /
  // Questionable, via nflverse) and the NFL roster designation (IR, IR – to
  // return, PUP, NFI, Suspended — from MFL), each with its source's updated
  // time. MFL's own Q/D/Out are NOT used: its export keeps them for weeks after
  // they lapse (Wk 5 2026: 66 on free agents, 26 more absent from the official
  // report). Never "healthy" by default: an unread or stale report is said in
  // words, and "not on his team's report" needs that report to have been read.
  var PSTAT = (function () {
    var st = { season: "", state: "idle", data: null, at: 0, p: null };
    var TTL = 5 * 60 * 1000;
    // A read older than TTL is never shown as current (2026-10-11): while its
    // refresh is in flight the sheet and list say they're checking, and a
    // failed refresh says "couldn't be loaded" — an old "not on the report"
    // must never read as this week's finding.
    function load(season, force) {
      season = String(season || "");
      if (!force && st.season === season && st.p) return st.p;
      if (!force && st.season === season && st.state === "ok" && Date.now() - st.at < TTL) return Promise.resolve(st);
      var ctx = window.UPS_MOBILE.state.ctx || {};
      if (st.season !== season) { st.data = null; st.state = "loading"; }
      st.season = season;
      st.p = fetch(API.workerUrl("/api/player-status?season=" + encodeURIComponent(season) + "&L=" + encodeURIComponent(ctx.leagueId || "")),
          { mode: "cors", credentials: "omit" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          st.data = j && j.ok ? j : null; st.state = st.data ? "ok" : "error"; st.at = Date.now(); st.p = null;
          st.mapped = null;
          if (st.data && st.data.mapped_mfl_ids) { st.mapped = {}; st.data.mapped_mfl_ids.forEach(function (id) { st.mapped[String(id)] = 1; }); }
          return st;
        })
        .catch(function () { st.data = null; st.state = "error"; st.at = Date.now(); st.p = null; st.mapped = null; return st; });
      return st.p;
    }
    // For Live Scoring ONLY (views/scores.js), on purpose: its Q / D / OUT tags and its
    // injury discounts to live projections and win odds come from the OFFICIAL NFL report
    // alone, so a preliminary or lapsed MFL designation never moves a live win probability
    // (Keith 2026-10-15). Every other screen shows MFL first through resolve() below.
    // "ok" only for a fresh, current report.
    function currentReport() {
      if (st.state !== "ok" || !st.data || (Date.now() - st.at) > TTL) return { state: st.state === "error" ? "unavailable" : "loading" };
      var f = st.data.report_feed || {}, players = st.data.players || {};
      if (!f.current) return { state: "unavailable" };
      return { state: "ok", season: st.season, week: parseInt(f.week, 10) || 0, at: st.at,
        statusOf: function (pid) { var p = players[U.safeStr(pid)]; return (p && p.report && p.report.status) || ""; } };
    }
    // Last week's final designation for a player whose team has no report yet this
    // week ({ week, status, injury, team } or null), from a fresh read only. Lineup
    // shows it labeled with its week (Keith 2026-10-13); nothing else uses it.
    function prior(pid) {
      if (st.state !== "ok" || !st.data || (Date.now() - st.at) > TTL) return null;
      var p = (st.data.players || {})[U.safeStr(pid)];
      return p && p.prior && p.prior.status ? p.prior : null;
    }
    // The weeks those last-week designations come from (fresh read only), e.g. [5].
    function priorWeeks() {
      if (st.state !== "ok" || !st.data || (Date.now() - st.at) > TTL) return [];
      var f = st.data.report_feed || {};
      return f.prior_weeks && f.prior_weeks.length ? f.prior_weeks : [];
    }
    // ── What an owner is told (Keith 2026-10-14 / 10-15): the shared resolver,
    // site/shared/injury_status.js, on this same read — one plain designation chip, MFL's
    // first; the official report checked against it; a disagreement called out on the
    // player page; IR / PUP from MFL. Used by this sheet, Lineup, Stats → Players and player
    // search (desktop Game Day calls the same resolver), so a player reads the same everywhere.
    // Live Scoring alone keeps currentReport() above (see there).
    // week: the week the screen is for (Lineup's week; every other screen passes screenWeek()).
    // While there's no fresh read, MFL's own export as this app read it (M.state.injuryStore).
    function resolve(pid, team, week) {
      var IS = window.UPSInjuryStatus;
      if (!IS) return { chips: [], lines: [], disagree: false, label: "" };
      // No week from the caller (the sheet before Lineup has been opened): the app's lineup week.
      var wk = parseInt(week, 10) || parseInt(screenWeek(), 10) || 0, ctx = window.UPS_MOBILE.state.ctx || {};
      var fb = wk ? IS.fromMflStore(window.UPS_MOBILE.state.injuryStore, ctx.year, wk, pid) : null;
      return IS.resolve(st, pid, team, { week: wk || null, fallback: fb });
    }
    // The one chip (a plain designation: Q, D, OUT, IR, PUP, SUSP), colored by severity.
    function resolvedChipsHtml(res, extra) {
      return (res && res.chips || []).map(function (c) {
        return '<span class="ups-m-inj-chip ' + c.cls + (extra ? " " + extra : "") + '" title="' + U.escapeHtml(c.title) + '" role="img" aria-label="' + U.escapeHtml(c.title) + '">' + U.escapeHtml(c.t) + "</span>";
      }).join("");
    }
    // MFL's expected return, "Nov 29" ("" when MFL has none): shown in the player popup and on the IR page, never beside a chip.
    function backOf(res) { var c = res && res.chips && res.chips[0]; return c && c.back ? c.back : ""; }
    // The red "Injury sources disagree" block (Keith 2026-10-15): each source stated plainly,
    // information only. cls: the surface's own class for the block.
    function warningHtml(res, cls) {
      var w = res && res.warning; if (!w) return "";
      return '<div class="' + (cls || "ups-m-inj-warn") + '" role="note"><b>' + U.escapeHtml(w.title) + "</b>" +
        w.lines.map(function (l) { return "<div>" + U.escapeHtml(l) + "</div>"; }).join("") + "</div>";
    }
    function aboutText() { var IS = window.UPSInjuryStatus; return IS && IS.aboutText ? IS.aboutText() : ""; }
    // A line ONLY when a source is unavailable or still loading ("" when all is well). It
    // mentions the app's own MFL read only when that read covers the week, as resolve() uses it.
    function noteText(week) {
      var IS = window.UPSInjuryStatus; if (!IS) return "";
      var S = window.UPS_MOBILE.state, wk = parseInt(week, 10) || parseInt(screenWeek(), 10) || 0, store = S.injuryStore;
      var fb = !!(wk && store && store.known && store.known((S.ctx || {}).year, wk));
      return IS.noteText(st, { week: wk || null, fallback: fb });
    }
    // The week a screen that isn't Lineup resolves for: Lineup's week once Lineup has set it,
    // else the app's startup answer from the same /api/current-lineup-week (lineupWeekResolution),
    // else none (the read's own week). resolve() falls back to it when a caller passes no week.
    function screenWeek() {
      var S = window.UPS_MOBILE.state, r = S.lineupWeekResolution;
      return S.lineupWeek || (r && parseInt(r.week, 10)) || null;
    }
    // For a phone still running an older Stats script for a few minutes after a release (the
    // CDN can pair it with this file): the SAME resolver tags and note, never the old rule.
    function chipsHtml(pid, team, extra) { return resolvedChipsHtml(resolve(pid, team, null), extra); }
    function listLine() { return noteText(screenWeek()); }
    return { load: load, currentReport: currentReport, prior: prior, priorWeeks: priorWeeks,
      resolve: resolve, resolvedChipsHtml: resolvedChipsHtml, backOf: backOf, warningHtml: warningHtml, noteText: noteText, aboutText: aboutText, screenWeek: screenWeek,
      chipsHtml: chipsHtml, listLine: listLine,
      state: function () { return st.state; }, _st: st, TTL: TTL };
  })();
  window.UPS_MOBILE_PLAYER_STATUS = PSTAT;

  function loadBundle(pid) {
    if (bundleCache[pid]) return Promise.resolve(bundleCache[pid]);
    // /api/player-bundle REQUIRES &L= (else it 400s "Missing L param" and the
    // career_summary fallback for the Season Stats table is empty — players
    // missing from the leaderboard, e.g. Michael Mayer in 2024/25, then show
    // 0 pts). Pass L+YEAR exactly like the desktop master profile
    // (site/shared/player_profile_master.js fetchBundle).
    var ctx = window.UPS_MOBILE.state.ctx;
    var url = API.workerUrl("/api/player-bundle?pid=" + encodeURIComponent(pid) +
      "&L=" + encodeURIComponent(ctx.leagueId) + "&YEAR=" + encodeURIComponent(ctx.year));
    return fetch(url, { mode: "cors", credentials: "omit" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (b) { if (b) bundleCache[pid] = b; return b; })
      .catch(function () { return null; });
  }

  function isOwnRoster(pid) {
    var s = window.UPS_MOBILE.state;
    if (!s.viewerFranchiseId || !s.rosters || !s.rosters.rosters) return false;
    var fr = U.asArray(s.rosters.rosters.franchise);
    for (var i = 0; i < fr.length; i++) {
      if (U.pad4(fr[i].id) !== s.viewerFranchiseId) continue;
      var players = U.asArray(fr[i].player);
      for (var j = 0; j < players.length; j++) {
        if (String(players[j].id) === String(pid)) return true;
      }
    }
    return false;
  }

  // Acquisition block for an UNROSTERED player — the sheet's answer to
  // "can I get this guy right now?". Resolved by M.waiverUI.cta
  // (views/players.js) off GET /api/waivers/state — the mode is the SERVER's
  // `window.mode`, never re-derived here (contract v2 §4):
  //   blind-bid window → a Bid button   ·   FCFS window → an Add button
  //   blackout / not-open / unknown → context text, NO button.
  // docs/ups_v2/.../add_action_rule.md is explicit that a disabled Add is
  // worse than no Add, so we never render one.
  //
  // Contract v2 §5: when the server reports write_enabled:false there is no
  // button at all — the sheet shows the context line plus a link to MFL's own
  // add/drop page. A CTA whose only possible outcome is a 503 is not a CTA.
  function renderAcquisitionBlock(pid) {
    var WUI = window.UPS_MOBILE.waiverUI;
    if (!WUI) return "";
    var cta = WUI.cta(pid, { longLabel: true });
    var info = WUI.modeInfo();
    var staged = WUI.stagedRoundsFor(pid);
    var parts = [];
    // When he can actually be claimed, and why (Keith 2026-10-17): the same
    // server answer the Market badge shows, with its reasons.
    if (WUI.availability && WUI.availPanelHtml && (info.mode === "bbid" || info.mode === "fcfs")) {
      parts.push(WUI.availPanelHtml(WUI.availability(pid)));
    }
    if (staged.length) {
      parts.push('<div class="ups-m-acq-note staged">Claimed in ' +
        (staged.length > 1 ? "groups " : "group ") + U.escapeHtml(staged.join(", ")) +
        ' · <button class="lnk" data-act="waiver-claims">Review claims</button></div>');
    }
    if (info.detail) {
      parts.push('<div class="ups-m-acq-note">' + U.escapeHtml(info.detail) + '</div>');
    }
    // A status badge (cta.avail / cta.loading) is the panel above, already.
    if (cta.html && !cta.avail && !cta.loading) {
      parts.push('<div class="ups-m-sheet-actions">' + cta.html + '</div>');
    } else if (cta.readOnly && info.nativeLink &&
               (info.mode === "bbid" || info.mode === "fcfs")) {
      parts.push('<div class="ups-m-sheet-actions">' +
        '<a class="ups-m-acq-native" href="' + U.escapeHtml(info.nativeLink) +
        '" target="_blank" rel="noopener">Add/drop on MFL</a></div>');
    }
    if (!parts.length) return "";
    return '<div class="ups-m-sheet-acq">' + parts.join("") + '</div>';
  }

  // The player's owner by the app's one rule (app.js ownerOfPid): on a
  // roster / a CONFIRMED free agent / unknown. No rosterRow is NOT proof of a
  // free agent: an unreadable, empty or partial MFL rosters read can't find
  // anyone. A missing helper is unknown (fail closed).
  function ownerOf(pid) {
    return (DATA.ownerOfPid && DATA.ownerOfPid(pid)) || { known: false, free: false, fid: "" };
  }
  // Why ownership is unknown, in one plain clause.
  function unknownWhy() {
    var own = DATA.rosterOwnership ? DATA.rosterOwnership() : null;
    if (!own || !own.readable) return "MFL’s rosters couldn’t be read, so we can’t tell whether he’s available.";
    return "MFL’s rosters didn’t fully load, so we can’t tell whether he’s available.";
  }

  // A full active roster takes nobody back from IR or taxi: Activate and Promote are off and say why, as in UPS 2.0 (decision N4, Keith
  // 2026-12-07). The same count and ceiling as the add's drop picker (rosterHeadroom); when either can't be read, the buttons stay on and
  // MFL applies its limit.
  function activeRosterFull() {
    var fid = window.UPS_MOBILE.state.viewerFranchiseId;
    var cap = fid && DATA.computeCap ? DATA.computeCap(fid) : null;
    var max = DATA.rosterCapMax ? U.safeInt(DATA.rosterCapMax(), 0) : 0;
    var active = cap && U.safeInt(cap.rosterCount, 0) > 0 && cap.activeCount != null ? U.safeInt(cap.activeCount, -1) : -1;
    return max > 0 && active >= max;
  }
  function backToActiveHtml(act, label) {
    var full = activeRosterFull();
    return '<div class="ups-m-sheet-actions">' +
      '<button class="btn-act ext" data-act="' + act + '"' + (full ? " disabled" : "") + '>' + label + '</button>' +
    '</div>' + (full ? '<div class="ups-m-ir-note">Active roster full.</div>' : "");
  }

  function renderActionsFooter(pid, rosterRow, ownsPlayer, opts) {
    opts = opts || {};
    if (!ownsPlayer) {
      var closeBtn = '<button class="btn" id="ups-m-sheet-foot-close">Close</button>';
      var own = ownerOf(pid);
      // OWNERSHIP UNKNOWN (MFL's rosters unreadable or partial): no add, no
      // bid, no FCFS — and no trade either, since we can't say whose he is.
      if (!own.known) {
        return '<div class="ups-m-sheet-acq"><div class="ups-m-acq-note">Ownership unknown — ' + U.escapeHtml(unknownWhy()) +
          ' No add or bid until MFL’s rosters load; pull down to refresh.</div></div>' + closeBtn;
      }
      // Another team's player: Propose trade opens the EXISTING builder with
      // him preloaded on the "get" side. Opening it only reads both rosters;
      // nothing is sent until "Send offer" on its review step.
      if (!own.free) {
        var viewerFid = window.UPS_MOBILE.state.viewerFranchiseId;
        var canTrade = own.fid && viewerFid && window.UPS_MOBILE.tradeView && window.UPS_MOBILE.tradeView.openBuilder;
        return (canTrade
          ? '<div class="ups-m-sheet-actions one"><button class="btn-act trade" data-act="propose-trade" data-fid="' +
              U.escapeHtml(own.fid) + '" data-pid="' + U.escapeHtml(String(pid)) + '">Propose trade to ' + U.escapeHtml(own.name || "their team") + '</button></div>'
          : '') + closeBtn;
      }
      // A CONFIRMED free agent → the live acquisition path (unchanged).
      return renderAcquisitionBlock(pid) + closeBtn;
    }
    var s = window.UPS_MOBILE.state;
    var otbIds = DATA.getMyTradeBaitIds();
    var onBlock = otbIds.has(String(pid));
    var existingNote = DATA.getMyTradeBaitNoteFor(pid);
    // Penalty comes from the worker's /api/cap-penalty/preview batch (the same
    // _computeDropPenalty the cron uses to post the real charge). When that
    // hasn't landed, dropPenaltyFor falls back to local math — say "est." so
    // the number is never mistaken for the authoritative charge.
    var penalty = DATA.dropPenaltyFor(rosterRow, s.ctx.year);
    var penaltyLabel = penaltyLabelHtml(penalty);
    // Eligibility from the verbatim Front Office mirror (same predicates the
    // desktop Roster Workbench uses). Tag check now consults the league
    // tag plan (site/ccc/tag_tracking.json) + per-team-side conflict scan
    // — matches Front Office exactly.
    var FOA = window.UPS_FRONT_OFFICE_ACTIONS;
    var viewerFid = window.UPS_MOBILE.state.viewerFranchiseId;
    // extensionAvailableFor combines the base eligibility check with the
    // RULE-EXT-003 block (SAME UPS franchise cannot extend twice). Catches
    // tagged players (status indexOf("tag") !== -1 → Trevor Lawrence) AND
    // already-extended-by-current-owner players (CJ Stroud on HammerTime
    // with "Ext: 🔨 ⏰" in contractInfo).
    var elig = FOA ? FOA.eligibilityForRosterRow(rosterRow, viewerFid) :
               { extensionEligible: false, rookieOptionEligible: false, restructureEligible: false };
    var extAvail = FOA && FOA.extensionAvailableFor
      ? FOA.extensionAvailableFor(rosterRow, viewerFid)
      : { ok: elig.extensionEligible, reason: "" };
    elig.extensionEligible = !!extAvail.ok;
    elig.extensionBlockedReason = extAvail.reason;
    var tagAction = { kind: "none" };
    if (FOA) {
      // Build a roster-row list with position attached (player.position
      // comes from state.players, not rosters export). That's what the
      // FO tag scan needs to match offense/defense slots.
      var s2 = window.UPS_MOBILE.state;
      var teamRows = window.UPS_MOBILE.data.getRosterFor(footerState.pid ? s2.viewerFranchiseId : s2.viewerFranchiseId);
      // Above line just gets the viewer franchise's roster — same fid
      // as the sheet (we only show contract actions on own roster players).
      var teamRowsWithPos = (teamRows || []).map(function (r) {
        var p = window.UPS_MOBILE.data.playerById(r.id);
        return { id: r.id, contractStatus: r.contractStatus, position: (p && p.position) || "" };
      });
      tagAction = FOA.tagActionForPlayer({
        rosterRow: rosterRow,
        fid: s2.viewerFranchiseId,
        rosterRowsWithPos: teamRowsWithPos,
        tagTracking: s2.tagTracking || [],
        tagSubmissions: s2.tagSubmissions || [],
        currentSeason: s2.ctx && s2.ctx.year
      });
    }
    var tagEligible = (tagAction.kind === "tag" || tagAction.kind === "untag");
    var html = '';
    if (opts.editingOtb) {
      var headerText = onBlock ? "Update Block note" : "Add to On the Block";
      var initialNote = (typeof opts.noteDraft === "string") ? opts.noteDraft : existingNote;
      html +=
        '<div class="ups-m-otb-edit">' +
          '<div class="ups-m-otb-edit-title">' + U.escapeHtml(headerText) + '</div>' +
          '<textarea id="ups-m-otb-note" class="ups-m-otb-note" rows="3" maxlength="240" ' +
            'placeholder="Optional note — what you want, condition, contender preference, etc.">' +
            U.escapeHtml(initialNote) +
          '</textarea>' +
          '<div class="ups-m-otb-edit-actions">' +
            (onBlock ? '<button class="btn-act drop" data-act="otb-remove">Remove from Block</button>' : '') +
            '<button class="btn-act" data-act="otb-cancel">Cancel</button>' +
            '<button class="btn-act otb on" data-act="otb-save">' + (onBlock ? "Update" : "Add to Block") + '</button>' +
          '</div>' +
        '</div>';
    } else {
      html += '<div class="ups-m-sheet-actions">' +
        '<button class="btn-act otb' + (onBlock ? ' on' : '') + '" data-act="otb">' +
          (onBlock ? '✓ On the Block' : 'Add to Block') +
        '</button>' +
        '<button class="btn-act drop" data-act="drop">Drop' + penaltyLabel + '</button>' +
      '</div>';

      // Promote / Demote from Taxi (canon §B2 + Q10/Q18). Surfaces only
      // when applicable: Promote for players currently on taxi; Demote
      // for non-taxi non-IR players on a Rookie contract who haven't
      // been permanently promoted yet. The worker enforces all real
      // rules (R1-rookie block per Q12, became_permanent=1 block per Q10
      // follow-up); this UI is the entry point for the action.
      var rrStatus = U.safeStr(rosterRow && rosterRow.status).toUpperCase();
      var rrIsTaxi = rrStatus.indexOf("TAXI") !== -1;
      // MFL's roster status vocabulary is ROSTER / TAXI_SQUAD / INJURED_RESERVE
      // (MFL_IMPORT_EXPORT_DETAILED.md ~677). This line used to read
      // `rrStatus.indexOf("IR") !== -1`, and "INJURED_RESERVE" does not contain
      // the substring "IR" — the I is followed by an N. So the check was always
      // false and "Activate from IR" has never once rendered on mobile; the
      // button existed but was unreachable. Match the canonical normalizer in
      // site/rosters/roster_workbench.js normalizeStatus() (~822), which accepts
      // both the long form and a bare "IR", and the IR view's own
      // /ir|injured|reserve/i filter — three surfaces, one meaning.
      var rrIsIr = rrStatus === "IR" || rrStatus.indexOf("INJURED") !== -1 || rrStatus.indexOf("RESERVE") !== -1;
      // Demote-eligibility — use the canonical isTaxiEligibleFor helper
      // (canon §A1 R2-5 + §B2 3yr window). Replaces the rough
      // /rookie/i contractStatus check which would show Demote for R1
      // rookies (worker would reject per Q12, but cleaner to hide it).
      var canDemote = !rrIsTaxi && !rrIsIr && (DATA.isTaxiEligibleFor ? DATA.isTaxiEligibleFor(pid, rosterRow && rosterRow.contractStatus) : false);
      if (rrIsTaxi) {
        html += backToActiveHtml("promote-taxi", "Promote from Taxi");
      } else if (canDemote) {
        html += '<div class="ups-m-sheet-actions">' +
          '<button class="btn-act rstr" data-act="demote-taxi">Demote to Taxi</button>' +
        '</div>';
      }

      // IR, both directions (canon §B3 — IR gives 50% cap relief + takes the
      // player off the active roster max). "Activate from IR" for players
      // currently on IR (worker activate_ir → MFL TYPE=ir ACTIVATE); "Place on
      // IR" for an active player holding an IR-eligible NFL designation
      // (worker deactivate_ir → MFL TYPE=ir DEACTIVATE). The option-DOWN half
      // was deferred for a while because MFL's `ir` import field for placing
      // wasn't confirmed; it is now (MFL_IMPORT_EXPORT_DETAILED.md ~623).
      //
      // Eligibility is DATA.irEligibilityFor — the one §B3 predicate — and its
      // `known` flag decides what this footer is allowed to claim:
      //   known && eligible  → offer it, plain confirm
      //   known && !eligible → no button; our gate agrees with the worker's
      //   !known             → offer it, but the confirm says outright that we
      //                        could NOT verify eligibility. That is not
      //                        fail-open: nothing is granted here, the request
      //                        goes to the worker, which does its own §B3 read
      //                        and refuses on its own unknown
      //                        (IR_ELIGIBILITY_UNKNOWN). Hiding the button
      //                        instead would silently strip a legitimate move
      //                        because OUR fetch failed — a different lie.
      // "Does IR even apply?" is a SEPARATE question from "is he eligible?",
      // and conflating them would mean inventing an eligibility answer for
      // players the question was never asked about. A taxi player is off the
      // active roster already, so IR buys him nothing; a player already on IR
      // takes the Activate branch instead. DATA.irEligibilityFor being absent
      // lands here too — that can only happen under version skew (a cached old
      // app.js against this file), and hiding the button beats offering a write
      // whose consequences this build cannot describe. irElig stays null in all
      // three cases rather than pretending to a `known: true` we never checked.
      var irApplies = !rrIsIr && !rrIsTaxi && !!DATA.irEligibilityFor;
      var irElig = irApplies ? DATA.irEligibilityFor(pid) : null;
      if (rrIsIr) {
        html += backToActiveHtml("activate-ir", "Activate from IR");
      } else if (irElig && (irElig.eligible || !irElig.known)) {
        html += '<div class="ups-m-sheet-actions">' +
          '<button class="btn-act rstr" data-act="deactivate-ir">Place on IR' +
            (irElig.designation ? ' · ' + U.escapeHtml(irElig.designation) : '') +
          '</button>' +
        '</div>';
        if (!irElig.known) {
          html += '<div class="ups-m-ir-note">MFL\'s injury report didn\'t load, so §B3 eligibility is <b>unverified</b> here. The server checks it before writing.</div>';
        }
      }

      // §C2 MYAC — when a fresh 1-yr auction default (Vet-ERA win or a
      // this-season FA-auction Veteran) can be set to a 2-/3-year contract at
      // the SAME salary (TCV = bid × years, NO escalator). Shown INSTEAD of
      // Extend pre-deadline — the FO eligibility mirror already suppresses
      // extensionEligible when myacEligible (desktop parity: nobody extends
      // when they can MYAC). Flat submits directly; Loaded opens a Y1 free-key
      // form. Mirrors v2/front_office.js renderActions MYAC block (2955).
      // A player on the pre-season ladder gets THEIR window's end date, which is
      // the same boundary the Contracts list and the Discord waiver post print
      // for them. Everyone else keeps the league-wide September deadline.
      // ladderWindowEnd is "" when the boundary could not be resolved — and in
      // that case eligibility has already withheld the action, so this only ever
      // decorates a window we actually established.
      var ladderOrDeadlineNote = function (label) {
        var iso = U.safeStr(elig.ladderWindowEnd);
        if (elig.ladderStage) {
          return iso ? ' ' + label + ' ' + U.escapeHtml(prettyIsoDay(iso)) + '.' : '';
        }
        return s.contractDeadline ? ' ' + label + ' ' + U.escapeHtml(s.contractDeadline) + '.' : '';
      };
      if (elig.myacEligible) {
        var dlNote = ladderOrDeadlineNote('Window closes');
        html += '<div class="ups-m-myac-head">Multi-Year Contract (MYAC) · §C2' +
          '<span class="ups-m-myac-sub">Set this 1-yr deal to 2 or 3 years at the same salary — no raise. ' +
          '<strong>Loaded</strong> free-keys Y1 (FL/BL).' + dlNote + '</span></div>';
        html += '<div class="ups-m-sheet-actions">' +
          '<button class="btn-act myac" data-act="contract" data-contract-action="myac" data-myac-total="2">2-Year</button>' +
          '<button class="btn-act myac" data-act="contract" data-contract-action="myac-loaded" data-myac-total="2">2-Yr Loaded…</button>' +
        '</div>' +
        '<div class="ups-m-sheet-actions">' +
          '<button class="btn-act myac" data-act="contract" data-contract-action="myac" data-myac-total="3">3-Year</button>' +
          '<button class="btn-act myac" data-act="contract" data-contract-action="myac-loaded" data-myac-total="3">3-Yr Loaded…</button>' +
        '</div>';
      }

      // §C3 MYM — an IN-SEASON WW/FCFS/waiver pickup can lock into a FLAT 2- or
      // 3-year deal at the same base salary within 14 days of acquisition (no
      // raise, cannot be loaded; max 4/team/season). Math + payload live in
      // front_office_mym_submit.js (UPS_M_FO_MYM); worker route /offer-mym.
      // MYM reaches this sheet by TWO different rules and they are not
      // interchangeable, so the copy must not be either:
      //   • rung 2 of the pre-season ladder — a window that runs to NFL Week 3's
      //     kickoff, with nothing to do with when the player was picked up;
      //   • the §C3 IN-SEASON clock — days 1-14 from the acquisition date.
      // The sheet used to print the day-based wording for both, because
      // eligibility handed it a day-count either way. It now takes the branch
      // from ladderStage — the SAME field the eligibility gate itself used —
      // and mymDaysSinceAcq is null for ladder players, so the two cannot part
      // company.
      // Not again for a player whose MYM this app just applied (a roster row read before it would still offer one).
      if (elig.mymEligible && !mymAppliedPids[String(pid)]) {
        var mymBlurb, mymNote;
        if (elig.ladderStage === "mym") {
          mymBlurb = 'Lock this pre-season pickup into a flat 2- or 3-year deal at the same salary — no raise, can\'t be loaded. Max 4 per team a season.';
          mymNote = ladderOrDeadlineNote('Window closes at NFL Week 3 kickoff,');
        } else {
          mymBlurb = 'Lock this in-season pickup into a flat 2- or 3-year deal at the same salary — no raise, can\'t be loaded. Max 4 per team a season.';
          mymNote = (elig.mymDaysSinceAcq != null) ? ' Day ' + elig.mymDaysSinceAcq + ' of 14.' : '';
        }
        html += '<div class="ups-m-myac-head">Mid-Year Multi (MYM) · §C3' +
          '<span class="ups-m-myac-sub">' + mymBlurb + mymNote + '</span></div>';
        html += '<div class="ups-m-sheet-actions">' +
          '<button class="btn-act mym" data-act="contract" data-contract-action="mym" data-mym-total="2">2-Year</button>' +
          '<button class="btn-act mym" data-act="contract" data-contract-action="mym" data-mym-total="3">3-Year</button>' +
        '</div>';
      }

      // Contract-action grid: Extension / Restructure / Tag — eligibility comes
      // from the FO mirror. Each button runs the action in-app via the verbatim
      // Front Office submit mirrors (no deep-links).
      var tagLabel = tagAction.kind === "untag" ? "Untag" : "Tag";
      var tagAct = tagAction.kind === "untag" ? "untag" : "tag";
      // Rookie Option intentionally not exposed on mobile yet (Keith
      // 2026-05-15 — skip for now). When ready, mirror submitRookieOptionUpdate
      // from roster_workbench.js:10912 the same way Tag/Extend were ported.
      var contractActions = [
        { key: "extension", label: "Extend", eligible: elig.extensionEligible, css: "ext" },
        { key: "restructure", label: "Restructure", eligible: elig.restructureEligible, css: "rstr" },
        { key: tagAct, label: tagLabel, eligible: tagEligible, css: "tag" }
      ];
      var anyEligible = contractActions.some(function (a) { return a.eligible; });
      if (anyEligible) {
        html += '<div class="ups-m-sheet-actions">';
        contractActions.forEach(function (a) {
          if (!a.eligible) return;
          html += '<button class="btn-act ' + a.css + '" data-act="contract" data-contract-action="' +
            U.escapeHtml(a.key) + '">' + U.escapeHtml(a.label) + '</button>';
        });
        html += '</div>';
      }

      // Partial-untag recovery: a player who was TAGGED this season but
      // whose contractStatus is no longer "TAG" got partway through an
      // untag — the contract revert succeeded but the unload step didn't
      // fire. The data state is "still on roster with prior contract."
      // Expose a one-tap cleanup that just calls unload_player (no
      // additional contract update, no cap penalty). This is the Malik
      // Willis case from 2026-05-16.
      var subs = (window.UPS_MOBILE.state.tagSubmissions) || [];
      var curYear = window.UPS_MOBILE.state.ctx && window.UPS_MOBILE.state.ctx.year;
      var pidDigits = String(rosterRow.id || "").replace(/\D/g, "");
      var hadTagThisSeason = false;
      for (var ti = 0; ti < subs.length; ti++) {
        var sub = subs[ti] || {};
        if (String(sub.player_id || "").replace(/\D/g, "") !== pidDigits) continue;
        if (curYear && String(sub.season || sub.year || "") && String(sub.season || sub.year) !== String(curYear)) continue;
        var k = String(sub.submission_kind || sub.kind || "tag").toLowerCase();
        if (k === "tag") { hadTagThisSeason = true; break; }
      }
      var currentlyTagged = U.safeStr(rosterRow.contractStatus).toUpperCase() === "TAG";
      if (hadTagThisSeason && !currentlyTagged) {
        html += '<div class="ups-m-sheet-actions">' +
          '<button class="btn-act drop" data-act="unload-cleanup" ' +
            'title="Was tagged this season but unload step didn\'t complete. Tap to remove from active roster (no penalty).">' +
            '⚠ Complete untag (cleanup)' +
          '</button>' +
        '</div>';
      }

      if (onBlock && existingNote) {
        html += '<div class="ups-m-otb-note-display"><span class="lbl">Note:</span> ' + U.escapeHtml(existingNote) + '</div>';
      }
    }
    html += '<button class="btn" id="ups-m-sheet-foot-close">Close</button>';
    return html;
  }

  // Cached per-sheet state. Cleared each time `open` is called.
  var footerState = { pid: null, name: "", rosterRow: null, editingOtb: false };
  // Players whose MYM this app applied, for as long as the page is open: reopening the player before the data reload
  // lands must not offer the MYM again (once the reload lands, the new contract itself rules it out).
  var mymAppliedPids = {};

  function rerenderFooter() {
    var foot = document.getElementById("ups-m-sheet-foot");
    if (!foot || !footerState.pid) return;
    var ownsPlayer = isOwnRoster(footerState.pid);
    foot.innerHTML = renderActionsFooter(footerState.pid, footerState.rosterRow, ownsPlayer, {
      editingOtb: footerState.editingOtb
    });
    wireFooterActions();
  }

  // ERA forced retention (league_context_v1.md §A3) is enforced by the WORKER
  // on the real drop: /roster-workbench/action runs _eraRetentionBlocked for
  // drop_player and unload_player before it touches MFL, and handleDrop shows
  // its refusal ("Drop failed: …won in the 2026 Expired Rookie Auction…").
  // The sheet used to POST a dry-run drop_player the moment one of your ERA
  // players was OPENED, to hide the Drop button early. Opening a player must
  // never call a write route — and that probe had been refused (403, no
  // MFL_USER_ID) since 2026-08-07, so it hid nothing. Removed 2026-10-09.

  function wireFooterActions() {
    var foot = document.getElementById("ups-m-sheet-foot");
    if (!foot) return;
    var close = document.getElementById("ups-m-sheet-foot-close");
    if (close) close.addEventListener("click", window.UPS_MOBILE.sheet.close);
    var otb = foot.querySelector('[data-act="otb"]');
    var drop = foot.querySelector('[data-act="drop"]');
    var save = foot.querySelector('[data-act="otb-save"]');
    var cancel = foot.querySelector('[data-act="otb-cancel"]');
    var remove = foot.querySelector('[data-act="otb-remove"]');
    if (otb) otb.addEventListener("click", function () {
      footerState.editingOtb = true;
      rerenderFooter();
      var ta = document.getElementById("ups-m-otb-note");
      if (ta) { ta.focus(); }
    });
    if (cancel) cancel.addEventListener("click", function () {
      footerState.editingOtb = false;
      rerenderFooter();
    });
    if (save) save.addEventListener("click", function () { handleOTBSave(save); });
    if (remove) remove.addEventListener("click", function () { handleOTBRemove(remove); });
    if (drop) drop.addEventListener("click", function () { handleDrop(footerState.pid, footerState.name, footerState.rosterRow, drop); });
    // Propose trade (another team's player): close the sheet, open the builder.
    var trade = foot.querySelector('[data-act="propose-trade"]');
    if (trade) trade.addEventListener("click", function () {
      var tfid = this.getAttribute("data-fid"), tpid = this.getAttribute("data-pid");
      window.UPS_MOBILE.sheet.close();
      var TV = window.UPS_MOBILE.tradeView;
      if (TV && TV.openBuilder) TV.openBuilder({ toFid: tfid, preGetPid: tpid });
    });
    // Waiver acquisition (unrostered players). The flows live in
    // views/players.js (M.waiverUI) so the Market tab and this sheet can
    // never disagree about what window we're in. Close the sheet first —
    // the bid/drop/claims overlays stack above it and it would just be a
    // dead layer underneath.
    var waiverBtns = foot.querySelectorAll('[data-act="waiver-bid"],[data-act="waiver-add"],[data-act="waiver-claims"]');
    for (var wi = 0; wi < waiverBtns.length; wi++) {
      waiverBtns[wi].addEventListener("click", function () {
        var WUI = window.UPS_MOBILE.waiverUI;
        if (!WUI) return;
        var act = this.getAttribute("data-act");
        var wpid = this.getAttribute("data-pid") || footerState.pid;
        window.UPS_MOBILE.sheet.close();
        if (act === "waiver-bid") WUI.openBid(wpid);
        else if (act === "waiver-add") WUI.startFcfs(wpid);
        else WUI.openClaims();
      });
    }
    var unloadCleanup = foot.querySelector('[data-act="unload-cleanup"]');
    if (unloadCleanup) unloadCleanup.addEventListener("click", function () {
      handleUnloadCleanup(unloadCleanup);
    });
    var promoteTaxi = foot.querySelector('[data-act="promote-taxi"]');
    if (promoteTaxi) promoteTaxi.addEventListener("click", function () {
      handleTaxiRosterMove("promote_taxi", promoteTaxi);
    });
    var demoteTaxi = foot.querySelector('[data-act="demote-taxi"]');
    if (demoteTaxi) demoteTaxi.addEventListener("click", function () {
      handleTaxiRosterMove("demote_taxi", demoteTaxi);
    });
    var activateIr = foot.querySelector('[data-act="activate-ir"]');
    if (activateIr) activateIr.addEventListener("click", function () {
      handleIrMove("activate_ir", activateIr);
    });
    var deactivateIr = foot.querySelector('[data-act="deactivate-ir"]');
    if (deactivateIr) deactivateIr.addEventListener("click", function () {
      handleIrMove("deactivate_ir", deactivateIr);
    });
    var contractButtons = foot.querySelectorAll('[data-act="contract"]');
    for (var ci = 0; ci < contractButtons.length; ci++) {
      contractButtons[ci].addEventListener("click", function () {
        handleContractAction(this.getAttribute("data-contract-action"), this);
      });
    }
  }

  // Taxi promote / demote — mobile mirror of desktop Roster Workbench's
  // taxi roster moves. Posts to /roster-workbench/action with action=
  // "promote_taxi" or "demote_taxi". Worker enforces all the real rules
  // (R1-rookie block per Q12, became_permanent block per Q10 follow-up,
  // verification-honored failure per Q19). UI shows the worker's error
  // message directly so off-season blocks + permanent-promotion blocks
  // are visible to the owner.
  function handleTaxiRosterMove(action, btn) {
    var s = window.UPS_MOBILE.state;
    var name = footerState.name || "this player";
    var verb = action === "promote_taxi" ? "promote from taxi" : "demote to taxi";
    var verbCap = action === "promote_taxi" ? "Promote" : "Demote";
    // Canon §B2 context so owners see the rule before clicking.
    var pid = footerState.pid;
    var callup = (DATA.taxiCallupsFor && DATA.taxiCallupsFor(pid)) || null;
    var used = callup ? U.safeInt(callup.used, 0) : 0;
    var pending = callup ? U.safeInt(callup.pending, 0) : 0;
    var max = callup ? (U.safeInt(callup.max, 3) || 3) : 3;
    var totalSpent = used + pending;
    var ctx = "";
    if (action === "promote_taxi" && DATA.taxiCallupsKnown && !DATA.taxiCallupsKnown()) {
      // Counts not read (yet, or at all): say so — "0 of 3" here could talk an
      // owner into a 4th call-up, which is a permanent promotion.
      ctx =
        "\n\nCall-ups used: unknown — the count couldn't be loaded." +
        "\nA 4th call-up is a PERMANENT PROMOTION. Check the count on My Team → Taxi first.";
    } else if (action === "promote_taxi") {
      var aboutToBeNth = totalSpent + 1;
      var usedLine =
        "\n\nCall-ups used: " + used + " of " + max +
        (pending > 0 ? " (+" + pending + " pending)" : "") + ".";
      if (aboutToBeNth >= max + 1) {
        ctx =
          usedLine +
          "\n⚠ This will be call-up #" + aboutToBeNth + " of a " + max + "-call-up budget." +
          "\n4th call-up = PERMANENT PROMOTION." +
          "\nPlayer will no longer be cap-free cut after this NFL week locks.";
      } else {
        ctx =
          usedLine +
          "\nEach NFL week the player is active on your roster burns 1 call-up." +
          "\nDemoting before the next NFL week locks DOES NOT count.";
      }
    } else {
      ctx =
        "\n\nDemoting before the next NFL week locks does NOT burn a call-up. " +
        "Pending call-ups awaiting confirmation will be cleared on the next weeklyresults sweep.";
    }
    if (!window.confirm(verbCap + " " + name + "?" + ctx)) return;
    setBusy(btn, true, verbCap + "ing…");
    // Forward viewer's MFL_USER_ID via query param — required for
    // owner-restricted writes (taxi_squad). Without this the worker
    // can only use env.MFL_COOKIE (commish) which silently no-ops.
    var url = window.UPS_MOBILE.api.workerBase() + "/roster-workbench/action";
    var getStored = window.UPS_MOBILE.api.getStoredMflUserId;
    var stored = getStored ? getStored() : "";
    if (stored) url += "?MFL_USER_ID=" + encodeURIComponent(stored);
    fetch(url, {
      method: "POST",
      credentials: "omit",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action: action,
        league_id: s.ctx.leagueId,
        season: s.ctx.year,
        franchise_id: U.pad4(s.viewerFranchiseId),
        player_id: U.safeStr(footerState.pid)
      })
    }).then(function (r) {
      return r.json().then(function (b) { return { ok: r.ok, status: r.status, body: b }; });
    }).then(function (resp) {
      setBusy(btn, false);
      if (resp.ok && resp.body && resp.body.ok) {
        var msg = U.safeStr(resp.body.message) || (verbCap + " complete");
        window.UPS_MOBILE.ui.showToast(msg, "ok");
        return window.UPS_MOBILE.actions.reloadData().then(function () {
          window.UPS_MOBILE.route.renderRoute();
          close();
        });
      }
      // Q19: worker returns 502 + verification.ok=false when MFL didn't
      // actually apply the action (off-season gate, permanent-promotion
      // block, etc.). Surface the error message directly.
      var err = (resp.body && (resp.body.error || resp.body.message)) || ("HTTP " + resp.status);
      window.UPS_MOBILE.ui.showToast(verbCap + " failed: " + err, "err");
    }).catch(function (err) {
      setBusy(btn, false);
      window.UPS_MOBILE.ui.showToast(verbCap + " failed: " + (err && err.message || err), "err");
    });
  }

  // IR, BOTH directions — mobile mirror of desktop's activate-ir / place-on-IR.
  // Posts /roster-workbench/action with action="activate_ir" (worker → MFL
  // TYPE=ir ACTIVATE) or "deactivate_ir" (→ TYPE=ir DEACTIVATE). Same
  // MFL_USER_ID forwarding as the taxi moves — see the note on that call.
  //
  // Canon §B3 / T2.1. Placing on IR is a CAP action, not a cosmetic one: the
  // player's hit drops to 50% (MFL includeIRWithSalary=50) and he stops
  // counting against the active-roster max. So the confirm below states both
  // consequences and the fact that it is reversible, rather than asking "are
  // you sure?" about a number the owner can't see.
  //
  // Eligibility is enforced SERVER-SIDE (the worker re-reads MFL's injury
  // report and refuses on its own unknown). This function's job on failure is
  // simply to repeat what the server said — see the typed-error handling below.
  function handleIrMove(action, btn) {
    var s = window.UPS_MOBILE.state;
    var name = footerState.name || "this player";
    var placing = action === "deactivate_ir";
    var verbCap = placing ? "Place on IR" : "Activate";
    var confirmMsg;
    if (placing) {
      // Designation is context, not permission — if our injuries read failed
      // irElig.known is false and renderActionsFooter has already said so on
      // screen. Repeat it here, because the confirm is the last thing between
      // the owner and a write, and "we couldn't verify" belongs at that moment.
      var elig = DATA.irEligibilityFor ? DATA.irEligibilityFor(footerState.pid) : { known: false, eligible: false, designation: "" };
      confirmMsg = "Place " + name + " on Injured Reserve?" +
        (elig.known && elig.designation ? "\n\nNFL designation: " + elig.designation : "") +
        "\n\nLeague rule §B3:" +
        "\n• Cap hit drops to 50% while he's on IR." +
        "\n• He stops counting against your active-roster max." +
        "\n• Reversible — activate him again any time (15 IR slots)." +
        (elig.known ? "" : "\n\n⚠ MFL's injury report didn't load, so eligibility could NOT be checked here. The server checks it before writing and will refuse if he doesn't qualify.");
    } else {
      confirmMsg = "Activate " + name + " from IR?\n\nThis returns them to your active roster — full cap hit and they count against the active-roster max again.";
    }
    if (!window.confirm(confirmMsg)) return;
    setBusy(btn, true, placing ? "Placing…" : "Activating…");
    var url = window.UPS_MOBILE.api.workerBase() + "/roster-workbench/action";
    var getStored = window.UPS_MOBILE.api.getStoredMflUserId;
    var stored = getStored ? getStored() : "";
    if (stored) url += "?MFL_USER_ID=" + encodeURIComponent(stored);
    fetch(url, {
      method: "POST",
      credentials: "omit",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action: action,
        league_id: s.ctx.leagueId,
        season: s.ctx.year,
        franchise_id: U.pad4(s.viewerFranchiseId),
        player_id: U.safeStr(footerState.pid)
      })
    }).then(function (r) {
      return r.json().then(function (b) { return { ok: r.ok, status: r.status, body: b }; });
    }).then(function (resp) {
      setBusy(btn, false);
      if (resp.ok && resp.body && resp.body.ok) {
        window.UPS_MOBILE.ui.showToast(
          U.safeStr(resp.body.message) || (placing ? "Placed on IR" : "Activated from IR"), "ok");
        return window.UPS_MOBILE.actions.reloadData().then(function () {
          window.UPS_MOBILE.route.renderRoute();
          close();
        });
      }
      // The §B3 refusals carry a written-out reason naming the actual NFL
      // designation (400 IR_NOT_ELIGIBLE) or saying the injury report couldn't
      // be read at all (502 IR_ELIGIBILITY_UNKNOWN). Both are surfaced VERBATIM
      // — flattening them into "Place on IR failed" would throw away the only
      // information that tells the owner whether to pick a different player or
      // to just try again in a minute. A toast is short-lived, so these two get
      // an alert as well; they are the difference between "you can't" and "we
      // don't know yet".
      var code = U.safeStr(resp.body && resp.body.code);
      var err = (resp.body && (resp.body.error || resp.body.message)) || ("HTTP " + resp.status);
      window.UPS_MOBILE.ui.showToast(verbCap + " failed: " + err, "err");
      if (code === "IR_NOT_ELIGIBLE" || code === "IR_ELIGIBILITY_UNKNOWN") {
        window.alert(
          (code === "IR_NOT_ELIGIBLE" ? "Not IR-eligible" : "IR eligibility couldn't be verified") +
          "\n\n" + err + "\n\nNothing was written to MFL.");
      }
    }).catch(function (err) {
      setBusy(btn, false);
      window.UPS_MOBILE.ui.showToast(verbCap + " failed: " + (err && err.message || err), "err");
    });
  }

  // Recovery for the partial-untag case. Calls /roster-workbench/action
  // with unload_player only — no contract update (the contract was
  // already reverted by the original untag) and no cap penalty (this is
  // cleanup of a previously incomplete action).
  function handleUnloadCleanup(btn) {
    var s = window.UPS_MOBILE.state;
    var name = footerState.name || "this player";
    if (!window.confirm("Complete the untag for " + name + "?\n\n" +
      "This removes them from your active roster. No cap penalty — the contract was already reverted by the earlier untag.")) return;
    setBusy(btn, true, "Unloading…");
    var url = window.UPS_MOBILE.api.workerBase() + "/roster-workbench/action";
    var getStored = window.UPS_MOBILE.api.getStoredMflUserId;
    var stored = getStored ? getStored() : "";
    if (stored) url += "?MFL_USER_ID=" + encodeURIComponent(stored);
    fetch(url, {
      method: "POST",
      credentials: "omit",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action: "unload_player",
        league_id: s.ctx.leagueId,
        season: s.ctx.year,
        franchise_id: U.pad4(s.viewerFranchiseId),
        player_id: U.safeStr(footerState.pid)
      })
    }).then(function (r) {
      return r.json().then(function (b) { return { ok: r.ok, status: r.status, body: b }; });
    }).then(function (resp) {
      setBusy(btn, false);
      if (resp.ok) {
        window.UPS_MOBILE.ui.showToast(name + " removed ✓", "ok");
        return window.UPS_MOBILE.actions.reloadData().then(function () {
          window.UPS_MOBILE.route.renderRoute();
          close();
        });
      }
      var err = (resp.body && (resp.body.error || resp.body.message)) || ("HTTP " + resp.status);
      window.UPS_MOBILE.ui.showToast("Cleanup failed: " + err, "err");
    }).catch(function (err) {
      setBusy(btn, false);
      window.UPS_MOBILE.ui.showToast("Cleanup failed: " + (err && err.message || err), "err");
    });
  }

  // All contract actions run in-app via the verbatim Front Office mirrors
  // (site/rosters/v2/front_office.js — the source of truth). The old MFL
  // Contract Command Center deep-link (MODULE=MESSAGE2) is retired
  // (Keith 2026-05-15 — see memory feedback_roster_workbench_is_truth_not_ccc).
  // No deep-link fallback.
  function handleContractAction(action, btn) {
    if (action === "tag") return handleTagSubmit();
    if (action === "untag") return handleUntagSubmit();
    if (action === "extension") return handleExtensionPick();
    if (action === "restructure") return handleRestructurePick();
    if (action === "myac") return handleMyacPick(btn);
    if (action === "myac-loaded") return handleMyacLoadedPick(btn);
    if (action === "mym") return handleMymPick(btn);
    window.UPS_MOBILE.ui.showToast("Action not yet available on mobile.", "err");
  }

  // §C3 MYM. Where the worker applies owners' MYMs (front_office_mym_owner.js), its own terms and answer are used;
  // otherwise (or with an older worker, or a player whose MYM is the commissioner's to judge) today's flow below.
  function handleMymPick(btn) {
    var OM = window.UPS_OWNER_MYM;
    if (!OM) return handleMymPickLegacy(btn);
    var years = U.safeInt(btn && btn.getAttribute("data-mym-total"), 2) || 2;
    var a = ownerMymArgs();
    extSheetTitle = "Mid-Year Multi · " + footerState.name;
    showExtensionLoadingSheet();
    OM.loadOptions(a).then(function (res) {
      if (!res || !res.enabled || (!res.eligible && res.reason === "needs_commissioner" && !res.run)) {
        closeExtSheet(); extSheetTitle = "";
        return handleMymPickLegacy(btn);
      }
      renderOwnerMymSheet(res, a, years);
    });
  }
  function ownerMymArgs() {
    var s = window.UPS_MOBILE.state;
    return { workerBase: window.UPS_MOBILE.api.workerBase(), leagueId: s.ctx.leagueId, year: s.ctx.year, pid: footerState.pid, fid: s.viewerFranchiseId,
      testFault: (function () { try { return new URLSearchParams(window.location.search).get("mym_test_fault") || ""; } catch (e) { return ""; } })() };
  }
  function fmtMymTerms(t) {
    return "Per year " + U.fmtUsd(t.salary_year1) + " (flat) · TCV " + U.fmtUsd(t.tcv) + " · GTD " + U.fmtUsd(t.gtd);
  }
  function renderOwnerMymSheet(res, a, years) {
    if (res.run && (res.run.status === "applied" || res.run.status === "unconfirmed" || res.run.status === "sending")) return ownerMymAnswer(res.run, a, years);
    if (!res.eligible) {
      return setExtBody('<div class="ups-m-sheet-empty">' + U.escapeHtml(res.detail || "This player can't get a Mid-Year Multi right now.") + '</div>', "Not available");
    }
    var opt = (res.options || []).filter(function (o) { return o.key === "mym" + years && o.terms; })[0];
    if (!opt) return setExtBody('<div class="ups-m-sheet-empty">That option isn\'t available for this player.</div>', "Not available");
    var t = opt.terms;
    var left = (res.mym_used != null && res.mym_max) ? (res.mym_max - res.mym_used) + " of " + res.mym_max + " left this season" : "";
    var closes = res.window_closes_unix ? new Date(res.window_closes_unix * 1000).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET" : "";
    var body = setExtBody(
      '<div class="ups-m-rstr-summary"><div class="row"><span class="lbl">New contract:</span> <span class="val">' + U.escapeHtml(t.years + " years · " + t.status) + '</span></div>' +
      '<div class="row"><span class="lbl">Terms:</span> <span class="val">' + U.escapeHtml(fmtMymTerms(t)) + '</span></div>' +
      (closes ? '<div class="row"><span class="lbl">Window closes:</span> <span class="val">' + U.escapeHtml(closes) + '</span></div>' : "") +
      (left ? '<div class="row"><span class="lbl">MYMs:</span> <span class="val">' + U.escapeHtml(left) + '</span></div>' : "") + '</div>' +
      '<button class="btn-act mym" id="ups-m-om-go" style="width:100%;margin-top:12px">Lock in ' + t.years + '-year MYM</button>',
      "The league checks it and writes it to MFL.");
    if (!body) return;
    document.getElementById("ups-m-om-go").addEventListener("click", function () {
      if (!window.confirm("Give " + footerState.name + " a " + t.years + "-year Mid-Year Multi?\n\n" + t.status + "\n" + fmtMymTerms(t) + "\n\nThis changes the contract in MFL.")) return;
      setExtBody('<div class="ups-m-sheet-loading">Sending to MFL…</div>', "Working");
      window.UPS_OWNER_MYM.submit({ workerBase: a.workerBase, leagueId: a.leagueId, year: a.year, pid: a.pid, fid: a.fid, option: opt.key, expected: t.contract_info, testFault: a.testFault })
        .then(function (r) { return ownerMymAnswer(r, a, years); });
    });
  }
  // One place shows every answer. An answer that never arrived is never re-sent: the status is read instead.
  function ownerMymAnswer(r, a, years) {
    var st = r && r.status;
    if (st === "no_answer") {
      setExtBody('<div class="ups-m-sheet-loading">No answer came back. Checking what MFL shows…</div>', "Checking");
      return window.UPS_OWNER_MYM.status(a).then(function (x) {
        if (x.status === "none") return setExtBody('<div class="ups-m-sheet-empty">Nothing was recorded, so nothing was sent to MFL. You can try again.</div>', "Not sent");
        return ownerMymAnswer(x.status === "no_answer" ? { status: "unconfirmed", message: "The league couldn't be reached. Don't send it again; check again in a minute." } : x, a, years);
      });
    }
    if (st === "applied") {
      window.UPS_MOBILE.ui.showToast("MYM done ✓ " + ((r.terms && r.terms.status) || ""), "ok");
      setExtBody('<div class="ups-m-sheet-empty">' + U.escapeHtml(r.message || "Done. MFL shows the new contract.") + (r.terms ? '<br>' + U.escapeHtml(r.terms.status + " — " + fmtMymTerms(r.terms)) : "") + '</div>', "Done");
      // The player sheet behind this one stops offering the MYM at once, then shows the new contract once the data reloads.
      // A Block note being typed is never repainted (its editor already hides the MYM).
      mymAppliedPids[String(a.pid)] = true;
      if (String(footerState.pid) === String(a.pid) && !footerState.editingOtb) rerenderFooter();
      return window.UPS_MOBILE.actions.reloadData().then(function () {
        if (String(footerState.pid) === String(a.pid)) {
          footerState.rosterRow = (findRosterRowAcrossLeague(footerState.pid) || {}).row || footerState.rosterRow;
          if (!footerState.editingOtb) rerenderFooter();
        }
        window.UPS_MOBILE.route.renderRoute();
      });
    }
    if (st === "unconfirmed" || st === "sending") {
      var body = setExtBody('<div class="ups-m-sheet-empty">' + U.escapeHtml(r.message || "Sent to MFL and not confirmed yet. Don't send it again.") + '</div>' +
        '<button class="btn-act mym" id="ups-m-om-check" style="width:100%;margin-top:12px">Check status</button>', "Not confirmed yet");
      var b = document.getElementById("ups-m-om-check");
      if (b) b.addEventListener("click", function () { setExtBody('<div class="ups-m-sheet-loading">Checking MFL…</div>', "Checking"); window.UPS_OWNER_MYM.status(a).then(function (x) { ownerMymAnswer(x, a, years); }); });
      return body;
    }
    if (r && r.reason === "terms_changed") {
      return window.UPS_OWNER_MYM.loadOptions(a).then(function (res) {
        renderOwnerMymSheet(res, a, years);
        window.UPS_MOBILE.ui.showToast("The terms changed. Review them; nothing was changed.", "err");
      });
    }
    return setExtBody('<div class="ups-m-sheet-empty" style="color:var(--danger)">' + U.escapeHtml((r && r.message) || "Not changed.") + '</div>', "Not done");
  }

  // Today's flow: the page builds the terms and sends them to /offer-mym (where owners' requests are kept for the commissioner).
  // Math + payload in front_office_mym_submit.js (UPS_M_FO_MYM); mirrors handleMyacPick.
  function handleMymPickLegacy(btn) {
    var MM = window.UPS_M_FO_MYM;
    if (!MM) return;
    var totalYears = U.safeInt(btn && btn.getAttribute("data-mym-total"), 2) || 2;
    var rosterRow = footerState.rosterRow;
    var player = window.UPS_MOBILE.data.playerById(footerState.pid);
    var perYear = U.safeInt(rosterRow && rosterRow.salary, 0);
    var err = MM.validateMym(perYear, totalYears);
    if (err) { window.UPS_MOBILE.ui.showToast(err, "err"); return; }
    var acqLabel = U.safeStr(player && player.acquisitionTypeLabel);
    var subType = MM.mymSubType(rosterRow && rosterRow.contractStatus, acqLabel);
    var contract = MM.buildMymContract(perYear, totalYears, subType);
    confirmAndSubmitMym(contract, player, acqLabel);
  }

  function confirmAndSubmitMym(contract, player, acqLabel) {
    var lines = ["Submit " + contract.totalYears + "-year MYM for " + footerState.name + "?", "",
      "Sub-type: " + contract.subType,
      "Per year: " + U.fmtUsd(contract.perYear) + " (flat — cannot be loaded)",
      "TCV: " + U.fmtUsd(contract.tcv) + " · GTD: " + U.fmtUsd(contract.gtd)];
    var msg = lines.join("\n") + "\n\nThis writes to MFL and cannot be undone from the app.";
    if (!window.confirm(msg)) return;
    window.UPS_MOBILE.ui.showToast("Submitting MYM…", "ok");
    var MM = window.UPS_M_FO_MYM;
    var s = window.UPS_MOBILE.state;
    return MM.submitMym({
      workerBase: window.UPS_MOBILE.api.workerBase(),
      leagueId: s.ctx.leagueId,
      year: s.ctx.year,
      pid: footerState.pid,
      playerName: U.safeStr(player && player.name) || footerState.name,
      fid: s.viewerFranchiseId,
      franchiseName: (s.viewerFranchise && s.viewerFranchise.name) || "",
      position: U.safeStr(player && player.position),
      contract: contract,
      rosterRow: footerState.rosterRow,
      acquisitionDate: U.safeStr(player && player.acquisitionDate),
      acquisitionType: U.safeStr(acqLabel),
      dryRun: false,
      commishOverride: window.UPS_MOBILE.isCommishOverride()
    }).then(function (resp) {
      if (resp.ok) {
        window.UPS_MOBILE.ui.showToast(contract.totalYears + "-yr MYM submitted ✓ (" + contract.subType + ")", "ok");
        return window.UPS_MOBILE.actions.reloadData().then(function () {
          window.UPS_MOBILE.route.renderRoute();
          close();
        });
      }
      window.UPS_MOBILE.ui.showToast("MYM failed: " + (resp.error || "unknown"), "err");
    }).catch(function (e) {
      window.UPS_MOBILE.ui.showToast("MYM failed: " + (e && e.message ? e.message : e), "err");
    });
  }

  // In-app Extend. Where the worker applies owners' extensions (front_office_extend_owner.js), its own options and answer
  // are used; otherwise (or with an older worker) the precomputed options and the commissioner-receipt flow below.
  function handleExtensionPick() {
    var OX = window.UPS_OWNER_EXT;
    var s = window.UPS_MOBILE.state;
    extSheetTitle = "";
    showExtensionLoadingSheet();
    if (!OX) return handleExtensionPickLegacy();
    var a = ownerExtArgs();
    OX.loadOptions(a).then(function (res) {
      if (res && res.enabled) return renderOwnerExtensionSheet(res, a);
      return handleExtensionPickLegacy();
    });
  }
  function ownerExtArgs() {
    var s = window.UPS_MOBILE.state;
    return { workerBase: window.UPS_MOBILE.api.workerBase(), leagueId: s.ctx.leagueId, year: s.ctx.year, pid: footerState.pid, fid: s.viewerFranchiseId,
      testFault: (function () { try { return new URLSearchParams(window.location.search).get("ext_test_fault") || ""; } catch (e) { return ""; } })() };
  }
  function fmtTerms(t) {
    var by = t.salary_by_year || {};
    var years = Object.keys(by).sort().map(function (k) { return "Y" + k + " " + U.fmtUsd(by[k]); }).join(" · ");
    return years + " — TCV " + U.fmtUsd(t.tcv) + " · GTD " + U.fmtUsd(t.gtd);
  }
  function setExtBody(html, sub) {
    ensureExtMount();
    var subEl = document.getElementById("ups-m-ext-sub");
    if (subEl && sub != null) subEl.textContent = sub;
    var body = document.getElementById("ups-m-ext-body");
    if (body) body.innerHTML = html;
    return body;
  }
  function renderOwnerExtensionSheet(res, a) {
    if (res.run && (res.run.status === "applied" || res.run.status === "unconfirmed" || res.run.status === "sending")) return ownerExtAnswer(res.run, a);
    if (!res.eligible) {
      return setExtBody('<div class="ups-m-sheet-empty">' + U.escapeHtml(res.detail || "This player can't be extended right now.") + '</div>', "Not available");
    }
    var rows = (res.options || []).filter(function (o) { return o.terms; }).map(function (o) {
      return '<button class="ups-m-drop-row" data-ox-key="' + U.escapeHtml(o.key) + '"><div class="body">' +
        '<div class="name">' + U.escapeHtml(o.label) + ' → ' + U.escapeHtml(o.terms.status) + '</div>' +
        '<div class="sub">' + U.escapeHtml(fmtTerms(o.terms)) + '</div></div></button>';
    }).join("");
    var loaded = (res.options || []).filter(function (o) { return o.key === "ext2-loaded"; })[0];
    if (loaded) {
      rows += loaded.available
        ? '<button class="ups-m-drop-row" data-ox-key="ext2-loaded" style="border-top:1px dashed var(--line);margin-top:6px"><div class="body"><div class="name" style="color:var(--accent)">Extend 2 years, loaded (FL/BL)…</div>' +
          '<div class="sub">Year 1 stays at the current salary; split years 2 and 3 (each at least ' + U.fmtUsd(loaded.constraints.min_year) + ').</div></div></button>'
        : '<div class="ups-m-sheet-empty">Loaded extension not available: ' + U.escapeHtml(loaded.reason === "loaded_cap" ? "your team is at the 5-loaded limit." : "your loaded contracts couldn't be counted right now.") + '</div>';
    }
    var body = setExtBody(rows, "Pick an option. The league checks it and writes it to MFL.");
    if (!body) return;
    var btns = body.querySelectorAll("[data-ox-key]");
    for (var i = 0; i < btns.length; i++) btns[i].addEventListener("click", function () {
      var key = this.getAttribute("data-ox-key");
      var opt = (res.options || []).filter(function (o) { return o.key === key; })[0];
      if (!opt) return;
      if (key === "ext2-loaded") return renderOwnerLoadedSheet(res, opt, a);
      confirmOwnerExtension(a, key, opt.terms.contract_info, opt.terms.status + "\n" + fmtTerms(opt.terms));
    });
  }
  function renderOwnerLoadedSheet(res, opt, a) {
    var OX = window.UPS_OWNER_EXT, c = opt.constraints;
    var flat2 = ((res.options || []).filter(function (o) { return o.key === "ext2"; })[0] || {}).terms;
    var y2 = c.future_aav;
    var body = setExtBody(
      '<div class="ups-m-rstr-summary"><div class="row"><span class="lbl">Year 1 (stays):</span> <span class="val">' + U.fmtUsd(c.current_salary) + '</span></div>' +
      '<div class="row"><span class="lbl">Years 2 + 3:</span> <span class="val">' + U.fmtUsd(c.extension_total) + '</span></div>' +
      '<div class="row"><span class="lbl">Each year at least</span> <span class="val">' + U.fmtUsd(c.min_year) + '</span></div></div>' +
      '<div class="ups-m-rstr-field"><label>Year 2 salary ($1,000 steps)</label><input type="number" step="1000" id="ups-m-oxl-y2" inputmode="numeric" value="' + y2 + '" /></div>' +
      '<div class="ups-m-rstr-derived"><div class="row"><span class="lbl">Year 3:</span> <span class="val" id="ups-m-oxl-y3">—</span></div>' +
      '<div class="row"><span class="lbl">Status:</span> <span class="val" id="ups-m-oxl-st">—</span></div></div>' +
      '<div id="ups-m-oxl-msg"></div><button class="btn-act ext" id="ups-m-oxl-go" style="width:100%;margin-top:12px">Extend (loaded)</button>',
      "Loaded 2-year extension");
    if (!body) return;
    var inp = document.getElementById("ups-m-oxl-y2"), go = document.getElementById("ups-m-oxl-go");
    function upd() {
      var p = OX.loadedPreview(c, inp.value);
      document.getElementById("ups-m-oxl-y3").textContent = U.fmtUsd(p.y3);
      document.getElementById("ups-m-oxl-st").textContent = p.suffix ? "Vet-Ext2-" + p.suffix : "—";
      document.getElementById("ups-m-oxl-msg").innerHTML = p.error ? '<div class="ups-m-rstr-err">' + U.escapeHtml(p.error) + '</div>' : "";
      go.disabled = !!p.error;
      return p;
    }
    inp.addEventListener("input", upd);
    go.addEventListener("click", function () {
      var p = upd(); if (p.error) return;
      var info = OX.loadedContractInfo(flat2, p.y2);
      a.y2 = p.y2;
      confirmOwnerExtension(a, "ext2-loaded", info, "Vet-Ext2-" + p.suffix + "\nY1 " + U.fmtUsd(c.current_salary) + " · Y2 " + U.fmtUsd(p.y2) + " · Y3 " + U.fmtUsd(p.y3));
    });
    upd();
  }
  function confirmOwnerExtension(a, key, expected, summary) {
    if (!window.confirm("Extend " + footerState.name + "?\n\n" + summary + "\n\nThis changes the contract in MFL.")) return;
    setExtBody('<div class="ups-m-sheet-loading">Sending to MFL…</div>', "Working");
    window.UPS_OWNER_EXT.submit({ workerBase: a.workerBase, leagueId: a.leagueId, year: a.year, pid: a.pid, fid: a.fid, option: key, expected: expected, y2: a.y2, testFault: a.testFault })
      .then(function (r) { return ownerExtAnswer(r, a); });
  }
  // One place shows every answer. An answer that never arrived is never re-sent: the status is read instead.
  function ownerExtAnswer(r, a) {
    var st = r && r.status;
    if (st === "no_answer") {
      setExtBody('<div class="ups-m-sheet-loading">No answer came back. Checking what MFL shows…</div>', "Checking");
      return window.UPS_OWNER_EXT.status(a).then(function (x) {
        if (x.status === "none") return setExtBody('<div class="ups-m-sheet-empty">Nothing was recorded, so nothing was sent to MFL. You can try again.</div>', "Not sent");
        return ownerExtAnswer(x.status === "no_answer" ? { status: "unconfirmed", message: "The league couldn't be reached. Don't send it again; check again in a minute." } : x, a);
      });
    }
    if (st === "applied") {
      window.UPS_MOBILE.ui.showToast("Extended ✓ " + ((r.terms && r.terms.status) || ""), "ok");
      setExtBody('<div class="ups-m-sheet-empty">' + U.escapeHtml(r.message || "Extended. MFL shows the new contract.") + (r.terms ? '<br>' + U.escapeHtml(r.terms.status + " — " + fmtTerms(r.terms)) : "") + '</div>', "Done");
      return window.UPS_MOBILE.actions.reloadData().then(function () { window.UPS_MOBILE.route.renderRoute(); });
    }
    if (st === "unconfirmed" || st === "sending") {
      var body = setExtBody('<div class="ups-m-sheet-empty">' + U.escapeHtml(r.message || "Sent to MFL and not confirmed yet. Don't send it again.") + '</div>' +
        '<button class="btn-act ext" id="ups-m-ox-check" style="width:100%;margin-top:12px">Check status</button>', "Not confirmed yet");
      var b = document.getElementById("ups-m-ox-check");
      if (b) b.addEventListener("click", function () { setExtBody('<div class="ups-m-sheet-loading">Checking MFL…</div>', "Checking"); window.UPS_OWNER_EXT.status(a).then(function (x) { ownerExtAnswer(x, a); }); });
      return body;
    }
    if (r && r.reason === "terms_changed") {
      return window.UPS_OWNER_EXT.loadOptions(a).then(function (res) {
        renderOwnerExtensionSheet(res, a);
        window.UPS_MOBILE.ui.showToast("The price changed. Review the new terms; nothing was changed.", "err");
      });
    }
    return setExtBody('<div class="ups-m-sheet-empty" style="color:var(--danger)">' + U.escapeHtml((r && r.message) || "Not extended.") + '</div>', "Not extended");
  }

  function handleExtensionPickLegacy() {
    var FOX = window.UPS_FRONT_OFFICE_EXT;
    if (!FOX) return;
    var s = window.UPS_MOBILE.state;
    var rosterRow = footerState.rosterRow;
    var pid = footerState.pid;

    showExtensionLoadingSheet();
    FOX.loadOptionsForPlayer({
      year: s.ctx.year,
      pid: pid,
      fid: s.viewerFranchiseId,
      rosterRow: rosterRow
    }).then(function (options) {
      renderExtensionOptionsSheet(options);
    }).catch(function (err) {
      showExtensionErrorSheet("Failed to load options: " + (err && err.message || err));
    });
  }

  var extSheetTitle = "";   // "" = "Extend <player>"; the MYM flow names its own
  function ensureExtMount() {
    var existing = document.getElementById("ups-m-ext-overlay");
    if (existing) existing.remove();
    var html =
      '<div class="ups-m-drop-overlay" id="ups-m-ext-overlay">' +
        '<div class="ups-m-drop-sheet">' +
          '<div class="ups-m-drop-head">' +
            '<button class="ups-m-drop-close" id="ups-m-ext-close" aria-label="Close">×</button>' +
            '<div class="grip"></div>' +
            '<div class="title">' + U.escapeHtml(extSheetTitle || ("Extend " + footerState.name)) + '</div>' +
            '<div class="sub" id="ups-m-ext-sub">Loading available options…</div>' +
          '</div>' +
          '<div class="ups-m-drop-body" id="ups-m-ext-body"></div>' +
        '</div>' +
      '</div>';
    var mount = document.getElementById("ups-m-app");
    if (!mount) return null;
    mount.insertAdjacentHTML("beforeend", html);
    document.body.style.overflow = "hidden";
    var overlay = document.getElementById("ups-m-ext-overlay");
    overlay.addEventListener("click", function (e) { if (e.target === overlay) closeExtSheet(); });
    document.getElementById("ups-m-ext-close").addEventListener("click", closeExtSheet);
    return overlay;
  }
  function closeExtSheet() {
    var ov = document.getElementById("ups-m-ext-overlay");
    if (ov) ov.remove();
    extSheetTitle = "";
    document.body.style.overflow = "";
  }
  function showExtensionLoadingSheet() {
    ensureExtMount();
    var body = document.getElementById("ups-m-ext-body");
    if (body) body.innerHTML = '<div class="ups-m-sheet-loading">Loading…</div>';
  }
  function showExtensionErrorSheet(msg) {
    ensureExtMount();
    var body = document.getElementById("ups-m-ext-body");
    if (body) body.innerHTML = '<div class="ups-m-sheet-empty">' + U.escapeHtml(msg) + '</div>';
  }
  function renderExtensionOptionsSheet(options) {
    ensureExtMount();
    var sub = document.getElementById("ups-m-ext-sub");
    var body = document.getElementById("ups-m-ext-body");
    if (!body) return;
    if (!options || !options.length) {
      if (sub) sub.textContent = "No extension previews available for this player.";
      body.innerHTML = '<div class="ups-m-sheet-empty">No extension options available for this player.</div>';
      return;
    }
    if (sub) sub.textContent = "Pick the option to submit. Writes to MFL on confirm.";
    var FOX = window.UPS_FRONT_OFFICE_EXT;
    var html = options.map(function (opt) {
      // Right-column Y1/TCV is intentionally omitted — the summary line
      // ("Future AAV / TCV") + the contract_info breakdown below already
      // carry the same numbers. Keith 2026-05-15: don't repeat ourselves.
      return '<button class="ups-m-drop-row" data-option-key="' + U.escapeHtml(opt.optionKey) + '">' +
        '<div class="body">' +
          '<div class="name">' + U.escapeHtml(FOX.extensionActionLabel(opt)) + '</div>' +
          '<div class="sub">' + U.escapeHtml(FOX.extensionOptionSummary(opt)) + '</div>' +
          '<div class="sub" style="margin-top:4px;font-family:monospace;font-size:10px;opacity:0.7">' +
            U.escapeHtml((opt.contractInfo || "").slice(0, 120)) + '</div>' +
        '</div>' +
      '</button>';
    }).join("");
    body.innerHTML = html;
    var rows = body.querySelectorAll(".ups-m-drop-row");
    for (var i = 0; i < rows.length; i++) {
      rows[i].addEventListener("click", function () {
        var key = this.getAttribute("data-option-key");
        var picked = options.filter(function (o) { return o.optionKey === key; })[0];
        if (picked) confirmAndSubmitExtension(picked);
      });
    }
    // +2Y Loaded (FL/BL) — desktop parity. Surfaces when a flat 2-year option
    // exists (its futureAav drives the loaded math). Consumes a §C2 loaded slot.
    var twoYr = options.filter(function (o) { return U.safeInt(o.yearsToAdd, 0) === 2; })[0];
    if (twoYr && U.safeInt(twoYr.futureAav, 0) >= 1000 && window.UPS_FRONT_OFFICE_EXT.buildLoadedExtensionOption) {
      body.insertAdjacentHTML("beforeend",
        '<button class="ups-m-drop-row" id="ups-m-ext-loaded-btn" style="border-top:1px dashed var(--line);margin-top:6px">' +
          '<div class="body"><div class="name" style="color:var(--accent)">Extend +2Y — Loaded (FL/BL)…</div>' +
          '<div class="sub">Y1 stays at the current salary; set Y2 and Y3 auto-fills. Front- or back-load the two new years.</div></div>' +
        '</button>');
      var lb = document.getElementById("ups-m-ext-loaded-btn");
      if (lb) lb.addEventListener("click", function () { handleExtensionLoadedPick(twoYr); });
    }
  }

  // ── 2-year Loaded extension form (mirrors the MYAC-loaded sheet) ──────────
  var extLoadedState = { constraints: null, y2: 0 };
  function handleExtensionLoadedPick(twoYrOption) {
    var FOX = window.UPS_FRONT_OFFICE_EXT;
    var MY = window.UPS_M_FO_MYAC;
    if (!FOX) return;
    var futureAav = U.safeInt(twoYrOption && twoYrOption.futureAav, 0);
    if (futureAav < 1000) { window.UPS_MOBILE.ui.showToast("No 2-year preview available for a loaded extension.", "err"); return; }
    // §C2 5-loaded cap — a loaded extension also consumes a loaded slot.
    if (MY) {
      var myRoster = window.UPS_MOBILE.data.getRosterFor(window.UPS_MOBILE.state.viewerFranchiseId) || [];
      var extLoadedCountState = MY.loadedContractCount(myRoster);
      // FAIL CLOSED on uncertainty (2026-09-29, Keith), not just on a proven violation: refuse
      // rather than risk silently permitting a 6th loaded contract when the count can't be trusted.
      if (extLoadedCountState.unavailable) {
        window.UPS_MOBILE.ui.showToast("Can't verify your loaded-contract count right now — try again in a moment.", "err");
        return;
      }
      if (extLoadedCountState.count >= MY.LOADED_MAX) {
        window.UPS_MOBILE.ui.showToast("At the " + MY.LOADED_MAX + "-loaded cap — trade or cut a loaded player first.", "err");
        return;
      }
    }
    var constraints = FOX.loadedExtensionConstraints(footerState.rosterRow, futureAav);
    extLoadedState = { constraints: constraints, y2: constraints.futureAav };
    renderExtensionLoadedSheet();
  }
  function renderExtensionLoadedSheet() {
    ensureExtMount();
    var sub = document.getElementById("ups-m-ext-sub");
    if (sub) sub.textContent = "+2Y Loaded — Y1 locked, set Y2, Y3 auto-fills.";
    var body = document.getElementById("ups-m-ext-body");
    if (!body) return;
    var c = extLoadedState.constraints;
    body.innerHTML = '' +
      '<div class="ups-m-rstr-summary">' +
        '<div class="row"><span class="lbl">Y1 (locked):</span> <span class="val">' + U.fmtUsd(c.currentSalary) + '</span></div>' +
        '<div class="row"><span class="lbl">Y2 + Y3 total:</span> <span class="val">' + U.fmtUsd(c.extensionTotal) + '</span> <span class="lbl">(' + U.fmtUsd(c.futureAav) + ' AAV × 2)</span></div>' +
        '<div class="row"><span class="lbl">Each year ≥</span> <span class="val">' + U.fmtUsd(c.minExtYear) + ' (20%)</span></div>' +
      '</div>' +
      '<div class="ups-m-rstr-field">' +
        '<label>Year 2 salary (min ' + U.fmtUsd(c.minExtYear) + ', 1K increments)</label>' +
        '<input type="number" step="1000" min="' + c.minExtYear + '" value="' + extLoadedState.y2 + '" id="ups-m-extl-y2" inputmode="numeric" />' +
      '</div>' +
      '<div class="ups-m-rstr-derived">' +
        '<div class="row"><span class="lbl">Year 3 (auto):</span> <span class="val" id="ups-m-extl-y3">—</span></div>' +
        '<div class="row"><span class="lbl">Status:</span> <span class="val" id="ups-m-extl-status">—</span></div>' +
        '<div class="row"><span class="lbl">TCV · GTD:</span> <span class="val" id="ups-m-extl-tcv">—</span></div>' +
      '</div>' +
      '<div id="ups-m-extl-msg"></div>' +
      '<button class="btn-act ext" id="ups-m-extl-submit" style="width:100%;margin-top:12px">Submit Loaded Extension</button>';
    var y2Inp = document.getElementById("ups-m-extl-y2");
    if (y2Inp) y2Inp.addEventListener("input", function (e) { extLoadedState.y2 = parseInt(e.target.value, 10) || 0; updateExtensionLoadedPreview(); });
    var submit = document.getElementById("ups-m-extl-submit");
    if (submit) submit.addEventListener("click", function () {
      var FOX2 = window.UPS_FRONT_OFFICE_EXT;
      var cc = extLoadedState.constraints;
      var y2 = Math.round((parseInt(extLoadedState.y2, 10) || 0) / 1000) * 1000;
      var y3 = cc.extensionTotal - y2;
      var err = FOX2.validateLoadedExtensionYears(y2, y3, cc.minExtYear);
      if (err) { window.UPS_MOBILE.ui.showToast(err, "err"); return; }
      confirmAndSubmitExtensionLoaded(FOX2.buildLoadedExtensionOption(cc, y2));
    });
    updateExtensionLoadedPreview();
  }
  function updateExtensionLoadedPreview() {
    var FOX = window.UPS_FRONT_OFFICE_EXT;
    var c = extLoadedState.constraints;
    var y2 = Math.round((parseInt(extLoadedState.y2, 10) || 0) / 1000) * 1000;
    var y3 = c.extensionTotal - y2;
    var opt = FOX.buildLoadedExtensionOption(c, y2);
    function setText(id, t) { var el = document.getElementById(id); if (el) el.textContent = t; }
    setText("ups-m-extl-y3", U.fmtUsd(y3));
    setText("ups-m-extl-status", opt.status);
    setText("ups-m-extl-tcv", U.fmtUsd(opt.tcv) + " · " + U.fmtUsd(opt.gtd));
    var err = FOX.validateLoadedExtensionYears(y2, y3, c.minExtYear);
    var msg = document.getElementById("ups-m-extl-msg");
    if (msg) msg.innerHTML = err ? '<div class="ups-m-rstr-err">' + U.escapeHtml(err) + '</div>' : '<div class="ups-m-rstr-ok">Ready to submit.</div>';
    var submit = document.getElementById("ups-m-extl-submit");
    if (submit) submit.disabled = !!err;
  }
  function confirmAndSubmitExtensionLoaded(option) {
    var s = window.UPS_MOBILE.state;
    var newSal = Number(option.salaryToSend) || 0;
    var curSal = Number(footerState.rosterRow && footerState.rosterRow.salary) || 0;
    var capLine = capPreviewLine(newSal - curSal);
    var lines = ["Submit +2Y loaded extension for " + footerState.name + "?", "",
      "Status: " + option.status,
      "Y1: " + U.fmtUsd(option.yrs[0]) + " (locked)",
      "Y2: " + U.fmtUsd(option.yrs[1]),
      "Y3: " + U.fmtUsd(option.yrs[2]),
      "TCV: " + U.fmtUsd(option.tcv) + " · GTD: " + U.fmtUsd(option.gtd)];
    if (!window.confirm(lines.join("\n") + capLine + "\n\nThis writes to MFL and cannot be undone from the app.")) return;
    var body = document.getElementById("ups-m-ext-body");
    if (body) body.innerHTML = '<div class="ups-m-sheet-loading">Submitting…</div>';
    var player = window.UPS_MOBILE.data.playerById(footerState.pid);
    window.UPS_FRONT_OFFICE_EXT.submitExtension({
      workerBase: window.UPS_MOBILE.api.workerBase(),
      leagueId: s.ctx.leagueId, year: s.ctx.year,
      pid: footerState.pid,
      playerName: U.safeStr(player && player.name) || footerState.name,
      fid: s.viewerFranchiseId,
      franchiseName: (s.viewerFranchise && s.viewerFranchise.name) || "",
      position: U.safeStr(player && player.position),
      option: option, rosterRow: footerState.rosterRow, dryRun: false, commishOverride: window.UPS_MOBILE.isCommishOverride()
    }).then(function (resp) {
      if (resp.ok) {
        window.UPS_MOBILE.ui.showToast(option.status + " extension submitted ✓", "ok");
        closeExtSheet();
        return window.UPS_MOBILE.actions.reloadData().then(function () { window.UPS_MOBILE.route.renderRoute(); close(); });
      }
      var slot = document.getElementById("ups-m-ext-body");
      if (slot) slot.innerHTML = '<div class="ups-m-sheet-empty" style="color:var(--danger)">Loaded extension failed: ' + U.escapeHtml(resp.error || "unknown") + '</div>';
    }).catch(function (err) {
      var slot = document.getElementById("ups-m-ext-body");
      if (slot) slot.innerHTML = '<div class="ups-m-sheet-empty" style="color:var(--danger)">Loaded extension failed: ' + U.escapeHtml(err && err.message || String(err)) + '</div>';
    });
  }
  function confirmAndSubmitExtension(option) {
    var FOX = window.UPS_FRONT_OFFICE_EXT;
    var s = window.UPS_MOBILE.state;
    var rosterRow = footerState.rosterRow;
    // U6 — cap impact preview. Extension changes the current-year salary
    // to option.salaryToSend; the delta vs the existing rosterRow.salary
    // is what shifts the cap.
    var newSal = Number(option && option.salaryToSend) || 0;
    var curSal = Number(rosterRow && rosterRow.salary) || 0;
    var capLine = capPreviewLine(newSal - curSal);
    var msg = "Submit extension for " + footerState.name + "?\n\n" +
              FOX.extensionActionLabel(option) + "\n" +
              FOX.extensionOptionSummary(option) +
              capLine +
              "\n\nThis writes to MFL and cannot be undone from the app.";
    if (!window.confirm(msg)) return;

    var body = document.getElementById("ups-m-ext-body");
    if (body) body.innerHTML = '<div class="ups-m-sheet-loading">Submitting…</div>';

    var player = window.UPS_MOBILE.data.playerById(footerState.pid);
    FOX.submitExtension({
      workerBase: window.UPS_MOBILE.api.workerBase(),
      leagueId: s.ctx.leagueId,
      year: s.ctx.year,
      pid: footerState.pid,
      playerName: U.safeStr(player && player.name) || footerState.name,
      fid: s.viewerFranchiseId,
      franchiseName: s.viewerFranchise && s.viewerFranchise.name || "",
      position: U.safeStr(player && player.position),
      option: option,
      rosterRow: rosterRow,
      dryRun: false,
      commishOverride: window.UPS_MOBILE.isCommishOverride()
    }).then(function (resp) {
      if (resp.ok) {
        window.UPS_MOBILE.ui.showToast("Extension submitted ✓", "ok");
        closeExtSheet();
        return window.UPS_MOBILE.actions.reloadData().then(function () {
          window.UPS_MOBILE.route.renderRoute();
          close();
        });
      }
      var slot = document.getElementById("ups-m-ext-body");
      if (slot) slot.innerHTML = '<div class="ups-m-sheet-empty" style="color:var(--danger)">Extension failed: ' +
        U.escapeHtml(resp.error || "unknown error") + '</div>';
    }).catch(function (err) {
      var slot = document.getElementById("ups-m-ext-body");
      if (slot) slot.innerHTML = '<div class="ups-m-sheet-empty" style="color:var(--danger)">Extension failed: ' +
        U.escapeHtml(err && err.message || String(err)) + '</div>';
    });
  }

  // In-app Restructure — editor sheet with Y1 input + auto-derived
  // Y2 (2yr) or Y2 input + auto-derived Y3 (3yr). Validation matches
  // restructureCalc() (verbatim from roster_workbench.js).
  var restructureState = { years: 2, tcv: 0, y1: 0, y2: 0 };

  function handleRestructurePick() {
    var FOR = window.UPS_FRONT_OFFICE_RSTR;
    if (!FOR) return;
    var rosterRow = footerState.rosterRow;
    var adapted = FOR.adaptRosterRow(rosterRow);
    var cy = U.safeInt(rosterRow && rosterRow.contractYear, 0);
    var years = cy >= 3 ? 3 : 2;
    var baseline = FOR.restructureBaselineForPlayer(adapted, years);
    restructureState = {
      years: years,
      tcv: baseline.tcv,
      y1: baseline.y1,
      y2: years === 2 ? (baseline.tcv - baseline.y1) : baseline.y2,
      // Prior-contract context so restructureCalc can PRESERVE the AAV token
      // verbatim and derive the -FL/-BL suffix from the money-movement direction.
      special: U.safeStr(adapted && adapted.special),
      priorStatus: U.safeStr(rosterRow && rosterRow.contractStatus),
      priorSalary: U.safeInt(rosterRow && rosterRow.salary, 0)
    };
    renderRestructureSheet();
  }

  function ensureRstrMount() {
    var existing = document.getElementById("ups-m-rstr-overlay");
    if (existing) existing.remove();
    var html =
      '<div class="ups-m-drop-overlay" id="ups-m-rstr-overlay">' +
        '<div class="ups-m-drop-sheet">' +
          '<div class="ups-m-drop-head">' +
            '<button class="ups-m-drop-close" id="ups-m-rstr-close" aria-label="Close">×</button>' +
            '<div class="grip"></div>' +
            '<div class="title">Restructure ' + U.escapeHtml(footerState.name) + '</div>' +
            '<div class="sub">TCV is preserved. Move money between years to flatten or front/back-load.</div>' +
          '</div>' +
          '<div class="ups-m-drop-body" id="ups-m-rstr-body" style="padding:14px 16px"></div>' +
        '</div>' +
      '</div>';
    var mount = document.getElementById("ups-m-app");
    if (!mount) return null;
    mount.insertAdjacentHTML("beforeend", html);
    document.body.style.overflow = "hidden";
    var overlay = document.getElementById("ups-m-rstr-overlay");
    overlay.addEventListener("click", function (e) { if (e.target === overlay) closeRstrSheet(); });
    document.getElementById("ups-m-rstr-close").addEventListener("click", closeRstrSheet);
    return overlay;
  }
  function closeRstrSheet() {
    var ov = document.getElementById("ups-m-rstr-overlay");
    if (ov) ov.remove();
    document.body.style.overflow = "";
  }
  // Restructure renderer — builds the sheet ONCE, then per-keystroke
  // calls updateRestructurePreview() to refresh derived spans / error
  // line / submit button state IN PLACE. Keeps focus on the input.
  function renderRestructureSheet() {
    ensureRstrMount();
    var body = document.getElementById("ups-m-rstr-body");
    if (!body) return;
    var s = restructureState;
    var minY1 = Math.ceil((s.tcv * 0.2) / 1000) * 1000;
    body.innerHTML = '' +
      '<div class="ups-m-rstr-summary">' +
        '<div class="row"><span class="lbl">TCV (fixed):</span> <span class="val">' + U.fmtUsd(s.tcv) + '</span></div>' +
        '<div class="row"><span class="lbl">Years:</span> <span class="val">' + s.years + '</span></div>' +
      '</div>' +
      '<div class="ups-m-rstr-field">' +
        '<label>Year 1 salary (min ' + U.fmtUsd(minY1) + ', 1K increments)</label>' +
        '<input type="number" step="1000" min="' + minY1 + '" max="' + (s.tcv - (s.years - 1) * 1000) + '" ' +
          'value="' + s.y1 + '" id="ups-m-rstr-y1" inputmode="numeric" />' +
      '</div>' +
      (s.years === 3 ? '<div class="ups-m-rstr-field">' +
        '<label>Year 2 salary (1K increments)</label>' +
        '<input type="number" step="1000" min="1000" value="' + s.y2 + '" id="ups-m-rstr-y2" inputmode="numeric" />' +
      '</div>' : '') +
      '<div class="ups-m-rstr-derived">' +
        (s.years === 2
          ? '<div class="row"><span class="lbl">Year 2 (auto):</span> <span class="val" id="ups-m-rstr-y2auto">—</span></div>'
          : '<div class="row"><span class="lbl">Year 3 (auto):</span> <span class="val" id="ups-m-rstr-y3auto">—</span></div>') +
        '<div class="row"><span class="lbl">AAV:</span> <span class="val" id="ups-m-rstr-aav">—</span></div>' +
        '<div class="row"><span class="lbl">GTD:</span> <span class="val" id="ups-m-rstr-gtd">—</span></div>' +
      '</div>' +
      '<div id="ups-m-rstr-status"></div>' +
      '<button class="btn-act otb on" id="ups-m-rstr-submit" style="width:100%;margin-top:12px">' +
        'Submit Restructure' +
      '</button>';

    var y1Inp = document.getElementById("ups-m-rstr-y1");
    if (y1Inp) y1Inp.addEventListener("input", function (e) {
      restructureState.y1 = parseInt(e.target.value, 10) || 0;
      updateRestructurePreview();
    });
    var y2Inp = document.getElementById("ups-m-rstr-y2");
    if (y2Inp) y2Inp.addEventListener("input", function (e) {
      restructureState.y2 = parseInt(e.target.value, 10) || 0;
      updateRestructurePreview();
    });
    var submit = document.getElementById("ups-m-rstr-submit");
    if (submit) submit.addEventListener("click", function () {
      var FOR = window.UPS_FRONT_OFFICE_RSTR;
      var calc = FOR.restructureCalc({
        years: restructureState.years, tcv: restructureState.tcv,
        y1: restructureState.y1, y2: restructureState.y2,
        priorContractInfo: restructureState.special,
        priorContractStatus: restructureState.priorStatus,
        priorSalary: restructureState.priorSalary
      });
      if (calc.ok) confirmAndSubmitRestructure(calc);
    });
    updateRestructurePreview();
  }

  function updateRestructurePreview() {
    var FOR = window.UPS_FRONT_OFFICE_RSTR;
    var s = restructureState;
    var calc = FOR.restructureCalc({
      years: s.years, tcv: s.tcv, y1: s.y1, y2: s.y2,
      priorContractInfo: s.special,
      priorContractStatus: s.priorStatus,
      priorSalary: s.priorSalary
    });
    function setText(id, txt) { var el = document.getElementById(id); if (el) el.textContent = txt; }
    if (s.years === 2) setText("ups-m-rstr-y2auto", U.fmtUsd(s.tcv - s.y1));
    else setText("ups-m-rstr-y3auto", U.fmtUsd(s.tcv - s.y1 - s.y2));
    setText("ups-m-rstr-aav", U.fmtUsd(calc.aav));
    setText("ups-m-rstr-gtd", calc.ok ? U.fmtUsd(calc.gtd) : "—");
    var status = document.getElementById("ups-m-rstr-status");
    if (status) {
      status.innerHTML = calc.ok
        ? '<div class="ups-m-rstr-ok">Ready to submit.</div>'
        : '<div class="ups-m-rstr-err">' + window.UPS_MOBILE.util.escapeHtml(calc.error || "") + '</div>';
    }
    var submit = document.getElementById("ups-m-rstr-submit");
    if (submit) submit.disabled = !calc.ok;
  }

  function confirmAndSubmitRestructure(calc) {
    // U6 — cap impact preview. Restructure swaps the current-year salary
    // for calc.y1; the delta vs the existing rosterRow.salary is the cap shift.
    var curSal = Number(footerState.rosterRow && footerState.rosterRow.salary) || 0;
    var capLine = capPreviewLine(Number(calc.y1) - curSal);
    var msg = "Submit restructure for " + footerState.name + "?\n\n" +
              "Years: " + calc.years + "\n" +
              "Year 1: " + U.fmtUsd(calc.y1) + "\n" +
              "Year 2: " + U.fmtUsd(calc.y2) + "\n" +
              (calc.years >= 3 ? "Year 3: " + U.fmtUsd(calc.y3) + "\n" : "") +
              "TCV: " + U.fmtUsd(calc.tcv) + "\n" +
              "AAV: " + U.fmtUsd(calc.aav) + "\n" +
              "GTD: " + U.fmtUsd(calc.gtd) +
              capLine;
    if (!window.confirm(msg)) return;
    var body = document.getElementById("ups-m-rstr-body");
    if (body) body.innerHTML = '<div class="ups-m-sheet-loading">Submitting…</div>';

    var FOR = window.UPS_FRONT_OFFICE_RSTR;
    var s = window.UPS_MOBILE.state;
    var rosterRow = footerState.rosterRow;
    var player = window.UPS_MOBILE.data.playerById(footerState.pid);
    FOR.submitRestructure({
      workerBase: window.UPS_MOBILE.api.workerBase(),
      leagueId: s.ctx.leagueId,
      year: s.ctx.year,
      pid: footerState.pid,
      playerName: U.safeStr(player && player.name) || footerState.name,
      fid: s.viewerFranchiseId,
      franchiseName: s.viewerFranchise && s.viewerFranchise.name || "",
      position: U.safeStr(player && player.position),
      priorContractStatus: U.safeStr(rosterRow && rosterRow.contractStatus),
      calc: calc,
      commishOverride: window.UPS_MOBILE.isCommishOverride()
    }).then(function (resp) {
      if (resp.ok) {
        window.UPS_MOBILE.ui.showToast("Restructure submitted ✓", "ok");
        closeRstrSheet();
        return window.UPS_MOBILE.actions.reloadData().then(function () {
          window.UPS_MOBILE.route.renderRoute();
          close();
        });
      }
      var slot = document.getElementById("ups-m-rstr-body");
      if (slot) slot.innerHTML = '<div class="ups-m-rstr-err">Restructure failed: ' + U.escapeHtml(resp.error || "unknown error") + '</div>';
    }).catch(function (err) {
      var slot = document.getElementById("ups-m-rstr-body");
      if (slot) slot.innerHTML = '<div class="ups-m-rstr-err">Restructure failed: ' + U.escapeHtml(err && err.message || String(err)) + '</div>';
    });
  }

  // ── In-app MYAC (§C2) ──────────────────────────────────────────────
  // Math + payload live in front_office_myac_submit.js (UPS_M_FO_MYAC),
  // a verbatim mirror of v2/front_office.js. Flat submits after a confirm
  // (no form needed — TCV = bid × years). Loaded opens a Y1 free-key form
  // sheet that parallels Restructure: Y1 (and Y2 for 3-yr) are owner-keyed,
  // the last year auto-computes, TCV stays fixed.
  var myacLoadedState = { totalYears: 2, statusBase: "Vet-FAA", constraints: null, loadedN: 0, y1: 0, y2: 0 };

  function handleMyacPick(btn) {
    var MY = window.UPS_M_FO_MYAC;
    if (!MY) return;
    var totalYears = U.safeInt(btn && btn.getAttribute("data-myac-total"), 2) || 2;
    var rosterRow = footerState.rosterRow;
    var flat = MY.flatMyacYears(rosterRow, totalYears);
    if (flat.error) { window.UPS_MOBILE.ui.showToast(flat.error, "err"); return; }
    var contract = MY.buildMyacContract(totalYears, flat.yrs, MY.myacStatusBase(rosterRow));
    confirmAndSubmitMyac(contract);
  }

  function confirmAndSubmitMyac(contract) {
    // U6 — cap impact preview. MYAC sets the current-year salary to Y1;
    // the delta vs the existing rosterRow.salary is the cap shift.
    var newSal = Number(contract.yrs[0]) || 0;
    var curSal = Number(footerState.rosterRow && footerState.rosterRow.salary) || 0;
    var capLine = capPreviewLine(newSal - curSal);
    var lines = ["Submit " + contract.totalYears + "-year MYAC for " + footerState.name + "?", "",
      "Status: " + contract.status];
    for (var i = 0; i < contract.yrs.length; i++) lines.push("Y" + (i + 1) + ": " + U.fmtUsd(contract.yrs[i]));
    lines.push("TCV: " + U.fmtUsd(contract.tcv) + " · GTD: " + U.fmtUsd(contract.gtd));
    var msg = lines.join("\n") + capLine + "\n\nThis writes to MFL and cannot be undone from the app.";
    if (!window.confirm(msg)) return;
    window.UPS_MOBILE.ui.showToast("Submitting MYAC…", "ok");
    submitMyacContract(contract);
  }

  function submitMyacContract(contract) {
    var MY = window.UPS_M_FO_MYAC;
    var s = window.UPS_MOBILE.state;
    var rosterRow = footerState.rosterRow;
    var player = window.UPS_MOBILE.data.playerById(footerState.pid);
    return MY.submitMyac({
      workerBase: window.UPS_MOBILE.api.workerBase(),
      leagueId: s.ctx.leagueId,
      year: s.ctx.year,
      pid: footerState.pid,
      playerName: U.safeStr(player && player.name) || footerState.name,
      fid: s.viewerFranchiseId,
      franchiseName: s.viewerFranchise && s.viewerFranchise.name || "",
      position: U.safeStr(player && player.position),
      contract: contract,
      rosterRow: rosterRow,
      dryRun: false,
      commishOverride: window.UPS_MOBILE.isCommishOverride()
    }).then(function (resp) {
      if (resp.ok) {
        window.UPS_MOBILE.ui.showToast(contract.totalYears + "-yr MYAC submitted ✓ (" + contract.status + ")", "ok");
        closeMyacSheet();
        return window.UPS_MOBILE.actions.reloadData().then(function () {
          window.UPS_MOBILE.route.renderRoute();
          close();
        });
      }
      var slot = document.getElementById("ups-m-myac-body");
      if (slot) slot.innerHTML = '<div class="ups-m-rstr-err">MYAC failed: ' + U.escapeHtml(resp.error || "unknown error") + '</div>';
      else window.UPS_MOBILE.ui.showToast("MYAC failed: " + (resp.error || "unknown error"), "err");
    }).catch(function (err) {
      var slot = document.getElementById("ups-m-myac-body");
      if (slot) slot.innerHTML = '<div class="ups-m-rstr-err">MYAC failed: ' + U.escapeHtml(err && err.message || String(err)) + '</div>';
      else window.UPS_MOBILE.ui.showToast("MYAC failed: " + (err && err.message || String(err)), "err");
    });
  }

  function ensureMyacMount() {
    var existing = document.getElementById("ups-m-myac-overlay");
    if (existing) existing.remove();
    var html =
      '<div class="ups-m-drop-overlay" id="ups-m-myac-overlay">' +
        '<div class="ups-m-drop-sheet">' +
          '<div class="ups-m-drop-head">' +
            '<button class="ups-m-drop-close" id="ups-m-myac-close" aria-label="Close">×</button>' +
            '<div class="grip"></div>' +
            '<div class="title">MYAC — ' + U.escapeHtml(footerState.name) + '</div>' +
            '<div class="sub">Loaded: free-key Y1 in whole $1,000s. Last year auto-computes. TCV is fixed (bid × years).</div>' +
          '</div>' +
          '<div class="ups-m-drop-body" id="ups-m-myac-body" style="padding:14px 16px"></div>' +
        '</div>' +
      '</div>';
    var mount = document.getElementById("ups-m-app");
    if (!mount) return null;
    mount.insertAdjacentHTML("beforeend", html);
    document.body.style.overflow = "hidden";
    var overlay = document.getElementById("ups-m-myac-overlay");
    overlay.addEventListener("click", function (e) { if (e.target === overlay) closeMyacSheet(); });
    document.getElementById("ups-m-myac-close").addEventListener("click", closeMyacSheet);
    return overlay;
  }
  function closeMyacSheet() {
    var ov = document.getElementById("ups-m-myac-overlay");
    if (ov) ov.remove();
    document.body.style.overflow = "";
  }

  function handleMyacLoadedPick(btn) {
    var MY = window.UPS_M_FO_MYAC;
    if (!MY) return;
    var totalYears = U.safeInt(btn && btn.getAttribute("data-myac-total"), 3) || 3;
    var rosterRow = footerState.rosterRow;
    var bid = U.safeInt(rosterRow && rosterRow.salary, 0);
    if (bid < 1000) { window.UPS_MOBILE.ui.showToast("MYAC needs a base salary ≥ $1,000.", "err"); return; }
    // §C2 loaded-contract cap (5 per roster) — block before opening the form.
    var myRoster = window.UPS_MOBILE.data.getRosterFor(window.UPS_MOBILE.state.viewerFranchiseId) || [];
    var myacLoadedCountState = MY.loadedContractCount(myRoster);
    // FAIL CLOSED on uncertainty (2026-09-29, Keith), not just on a proven violation.
    if (myacLoadedCountState.unavailable) {
      window.UPS_MOBILE.ui.showToast("Can't verify your loaded-contract count right now — try again in a moment.", "err");
      return;
    }
    if (myacLoadedCountState.count >= MY.LOADED_MAX) {
      window.UPS_MOBILE.ui.showToast("At the " + MY.LOADED_MAX + "-loaded cap — trade or cut a loaded player, or use a flat MYAC.", "err");
      return;
    }
    var constraints = MY.loadedMyacConstraints(rosterRow, totalYears);
    myacLoadedState = {
      totalYears: totalYears,
      statusBase: MY.myacStatusBase(rosterRow),
      constraints: constraints,
      loadedN: myacLoadedCountState.count,
      y1: constraints.aav,
      y2: constraints.aav
    };
    renderMyacLoadedSheet();
  }

  function renderMyacLoadedSheet() {
    ensureMyacMount();
    var body = document.getElementById("ups-m-myac-body");
    if (!body) return;
    var st = myacLoadedState;
    var c = st.constraints;
    var rows3 = st.totalYears === 3;
    body.innerHTML = '' +
      '<div class="ups-m-rstr-summary">' +
        '<div class="row"><span class="lbl">TCV (fixed):</span> <span class="val">' + U.fmtUsd(c.tcv) + '</span> <span class="lbl">(' + U.fmtUsd(c.aav) + ' × ' + st.totalYears + ')</span></div>' +
        '<div class="row"><span class="lbl">Records as:</span> <span class="val">' + U.escapeHtml(st.statusBase) + '</span></div>' +
        '<div class="row"><span class="lbl">Loaded used:</span> <span class="val">' + st.loadedN + ' / ' + window.UPS_M_FO_MYAC.LOADED_MAX + '</span></div>' +
      '</div>' +
      '<div class="ups-m-rstr-field">' +
        '<label>Year 1 salary (min ' + U.fmtUsd(c.minY1) + ', 1K increments)</label>' +
        '<input type="number" step="1000" min="' + c.minY1 + '" value="' + st.y1 + '" id="ups-m-myac-y1" inputmode="numeric" />' +
      '</div>' +
      (rows3 ? '<div class="ups-m-rstr-field">' +
        '<label>Year 2 salary (1K increments)</label>' +
        '<input type="number" step="1000" min="1000" value="' + st.y2 + '" id="ups-m-myac-y2" inputmode="numeric" />' +
      '</div>' : '') +
      '<div class="ups-m-rstr-derived">' +
        '<div class="row"><span class="lbl">Year ' + st.totalYears + ' (auto):</span> <span class="val" id="ups-m-myac-last">—</span></div>' +
        '<div class="row"><span class="lbl">AAV:</span> <span class="val">' + U.fmtUsd(c.aav) + '</span></div>' +
        '<div class="row"><span class="lbl">Shape:</span> <span class="val" id="ups-m-myac-shape">—</span></div>' +
      '</div>' +
      '<div id="ups-m-myac-status"></div>' +
      '<button class="btn-act otb on" id="ups-m-myac-submit" style="width:100%;margin-top:12px">Submit ' + U.escapeHtml(st.statusBase) + ' MYAC</button>';

    var y1Inp = document.getElementById("ups-m-myac-y1");
    if (y1Inp) y1Inp.addEventListener("input", function (e) {
      myacLoadedState.y1 = parseInt(e.target.value, 10) || 0;
      updateMyacLoadedPreview();
    });
    var y2Inp = document.getElementById("ups-m-myac-y2");
    if (y2Inp) y2Inp.addEventListener("input", function (e) {
      myacLoadedState.y2 = parseInt(e.target.value, 10) || 0;
      updateMyacLoadedPreview();
    });
    var submit = document.getElementById("ups-m-myac-submit");
    if (submit) submit.addEventListener("click", function () {
      var MY = window.UPS_M_FO_MYAC;
      var yrs = MY.loadedMyacYears(myacLoadedState.constraints, myacLoadedState.y1, rows3 ? myacLoadedState.y2 : 0);
      var err = MY.validateLoadedYears(yrs, myacLoadedState.constraints.minY1);
      if (err) { window.UPS_MOBILE.ui.showToast(err, "err"); return; }
      // Re-check the loaded cap at submit (another tab may have added one).
      var myRoster = window.UPS_MOBILE.data.getRosterFor(window.UPS_MOBILE.state.viewerFranchiseId) || [];
      var submitLoadedCountState = MY.loadedContractCount(myRoster);
      // FAIL CLOSED on uncertainty (2026-09-29, Keith), not just on a proven violation — this
      // is the LAST gate before a real MFL write, so it never gets a pass on this standard.
      if (submitLoadedCountState.unavailable) {
        window.UPS_MOBILE.ui.showToast("Can't verify your loaded-contract count right now — try again in a moment.", "err");
        return;
      }
      if (submitLoadedCountState.count >= MY.LOADED_MAX) {
        window.UPS_MOBILE.ui.showToast("At the " + MY.LOADED_MAX + "-loaded cap — can't add another.", "err");
        return;
      }
      var contract = MY.buildMyacContract(myacLoadedState.totalYears, yrs, myacLoadedState.statusBase);
      confirmAndSubmitMyacLoaded(contract);
    });
    updateMyacLoadedPreview();
  }

  function updateMyacLoadedPreview() {
    var MY = window.UPS_M_FO_MYAC;
    var st = myacLoadedState;
    var rows3 = st.totalYears === 3;
    var yrs = MY.loadedMyacYears(st.constraints, st.y1, rows3 ? st.y2 : 0);
    function setText(id, txt) { var el = document.getElementById(id); if (el) el.textContent = txt; }
    setText("ups-m-myac-last", U.fmtUsd(yrs[yrs.length - 1]));
    var err = MY.validateLoadedYears(yrs, st.constraints.minY1);
    // FL/BL shape preview — derived the same way buildMyacContract does.
    var aav = st.constraints.aav;
    var shape = yrs.every(function (v) { return v === yrs[0]; })
      ? "Flat" : (yrs[0] > aav ? "Front-loaded (FL)" : "Back-loaded (BL)");
    setText("ups-m-myac-shape", shape);
    var status = document.getElementById("ups-m-myac-status");
    if (status) status.innerHTML = err
      ? '<div class="ups-m-rstr-err">' + U.escapeHtml(err) + '</div>'
      : '<div class="ups-m-rstr-ok">Ready to submit.</div>';
    var submit = document.getElementById("ups-m-myac-submit");
    if (submit) submit.disabled = !!err;
  }

  function confirmAndSubmitMyacLoaded(contract) {
    var newSal = Number(contract.yrs[0]) || 0;
    var curSal = Number(footerState.rosterRow && footerState.rosterRow.salary) || 0;
    var capLine = capPreviewLine(newSal - curSal);
    var lines = ["Submit " + contract.totalYears + "-year loaded MYAC for " + footerState.name + "?", "",
      "Status: " + contract.status];
    for (var i = 0; i < contract.yrs.length; i++) lines.push("Y" + (i + 1) + ": " + U.fmtUsd(contract.yrs[i]));
    lines.push("TCV: " + U.fmtUsd(contract.tcv) + " · GTD: " + U.fmtUsd(contract.gtd));
    var msg = lines.join("\n") + capLine + "\n\nThis writes to MFL and cannot be undone from the app.";
    if (!window.confirm(msg)) return;
    var body = document.getElementById("ups-m-myac-body");
    if (body) body.innerHTML = '<div class="ups-m-sheet-loading">Submitting…</div>';
    submitMyacContract(contract);
  }

  // In-app Tag submit. Pipeline lives in front_office_tag_submit.js
  // (verbatim mirror of roster_workbench.js submitTagPlanSelection).
  function handleTagSubmit() {
    var FOA = window.UPS_FRONT_OFFICE_ACTIONS;
    var FOT = window.UPS_FRONT_OFFICE_TAG;
    if (!FOA || !FOT) return;
    var s = window.UPS_MOBILE.state;
    // Re-run tagActionForPlayer to get the matched plan row.
    var teamRows = (window.UPS_MOBILE.data.getRosterFor(s.viewerFranchiseId) || []).map(function (r) {
      var p = window.UPS_MOBILE.data.playerById(r.id);
      return { id: r.id, contractStatus: r.contractStatus, position: (p && p.position) || "" };
    });
    var action = FOA.tagActionForPlayer({
      rosterRow: footerState.rosterRow,
      fid: s.viewerFranchiseId,
      rosterRowsWithPos: teamRows,
      tagTracking: s.tagTracking || [],
      tagSubmissions: s.tagSubmissions || [],
      currentSeason: s.ctx && s.ctx.year
    });
    if (action.kind !== "tag" || !action.row) {
      window.UPS_MOBILE.ui.showToast("This player isn't in the tag plan.", "err");
      return;
    }
    var row = action.row;
    var salary = FOT.effectiveTagSalaryForRow(row);
    var formula = FOT.effectiveTagFormulaForRow(row);
    var msg = "Tag " + (row.player_name || footerState.name) + " for " + U.fmtUsd(salary) + "?\n\n" +
              "Side: " + U.safeStr(row.tag_side || row.side) + "\n" +
              (row.tag_tier ? "Tier: " + row.tag_tier + "\n" : "") +
              (formula ? "Formula: " + formula + "\n" : "") +
              "\nThis writes to MFL and logs to UPS tag history.";
    if (!window.confirm(msg)) return;

    var btn = document.querySelector('[data-act="tag"]') || document.querySelector('[data-contract-action="tag"]');
    setBusy(btn, true, "Tagging…");
    FOT.submitTag({
      workerBase: window.UPS_MOBILE.api.workerBase(),
      leagueId: s.ctx.leagueId,
      year: s.ctx.year,
      row: row,
      dryRun: false,
      commishOverride: window.UPS_MOBILE.isCommishOverride()
    }).then(function (resp) {
      setBusy(btn, false);
      if (resp.ok) {
        // Optimistic — tag_submissions.json regenerates on a schedule
        // so the slot would otherwise show "Open" until the next ETL.
        if (DATA.pushOptimisticTagSubmission) {
          DATA.pushOptimisticTagSubmission({
            season: String(s.ctx.year),
            franchise_id: U.pad4(s.viewerFranchiseId),
            franchise_name: s.viewerFranchise && s.viewerFranchise.name || "",
            player_id: U.safeStr(row.player_id || footerState.pid),
            player_name: U.safeStr(row.player_name || footerState.name),
            pos: U.safeStr(row.position),
            side: U.safeStr(row.tag_side || row.side).toUpperCase(),
            tag_side: U.safeStr(row.tag_side || row.side).toUpperCase(),
            tag_salary: FOT.effectiveTagSalaryForRow(row),
            submitted_at_utc: new Date().toISOString(),
            submission_kind: "tag"
          });
        }
        window.UPS_MOBILE.ui.showToast((row.player_name || footerState.name) + " tagged ✓", "ok");
        return window.UPS_MOBILE.actions.reloadData().then(function () {
          window.UPS_MOBILE.route.renderRoute();
          close();
        });
      }
      window.UPS_MOBILE.ui.showToast("Tag failed: " + (resp.error || "unknown error"), "err");
    }).catch(function (err) {
      setBusy(btn, false);
      window.UPS_MOBILE.ui.showToast("Tag failed: " + (err && err.message || err), "err");
    });
  }

  function handleUntagSubmit() {
    var FOA = window.UPS_FRONT_OFFICE_ACTIONS;
    var FOT = window.UPS_FRONT_OFFICE_TAG;
    if (!FOA || !FOT) return;
    var s = window.UPS_MOBILE.state;
    var teamRows = (window.UPS_MOBILE.data.getRosterFor(s.viewerFranchiseId) || []).map(function (r) {
      var p = window.UPS_MOBILE.data.playerById(r.id);
      return { id: r.id, contractStatus: r.contractStatus, position: (p && p.position) || "" };
    });
    var action = FOA.tagActionForPlayer({
      rosterRow: footerState.rosterRow,
      fid: s.viewerFranchiseId,
      rosterRowsWithPos: teamRows,
      tagTracking: s.tagTracking || [],
      tagSubmissions: s.tagSubmissions || [],
      currentSeason: s.ctx && s.ctx.year
    });
    if (action.kind !== "untag" || !action.row) {
      window.UPS_MOBILE.ui.showToast("This player isn't currently tagged.", "err");
      return;
    }
    var row = action.row;
    var playerLabel = row.player_name || footerState.name;
    // Untag = revert contract + unload from active (matches desktop
    // submitUntagPlayer roster_workbench.js:11307). The unload step is
    // baked into FOT.submitUntag so callers get both in one call.
    if (!window.confirm("Untag " + playerLabel + "?\n\n" +
        "Restore: " + U.safeStr(row.contract_status) + " at " + U.fmtUsd(row.salary) + "\n" +
        "Then remove from roster.")) return;

    var player = window.UPS_MOBILE.data.playerById(footerState.pid);
    var btn = document.querySelector('[data-contract-action="untag"]');
    setBusy(btn, true, "Untagging…");
    FOT.submitUntag({
      workerBase: window.UPS_MOBILE.api.workerBase(),
      leagueId: s.ctx.leagueId,
      year: s.ctx.year,
      fid: s.viewerFranchiseId,
      pid: footerState.pid,
      playerName: U.safeStr(player && player.name) || footerState.name,
      franchiseName: s.viewerFranchise && s.viewerFranchise.name || "",
      position: U.safeStr(player && player.position),
      row: row,
      dryRun: false,
      commishOverride: window.UPS_MOBILE.isCommishOverride()
    }).then(function (resp) {
      setBusy(btn, false);
      if (!resp.ok) {
        window.UPS_MOBILE.ui.showToast("Untag failed: " + (resp.error || "unknown error"), "err");
        return;
      }
      // Optimistic untag — the slot frees up immediately rather than
      // waiting on the ETL JSON regen.
      if (DATA.pushOptimisticTagSubmission) {
        DATA.pushOptimisticTagSubmission({
          season: String(s.ctx.year),
          franchise_id: U.pad4(s.viewerFranchiseId),
          franchise_name: s.viewerFranchise && s.viewerFranchise.name || "",
          player_id: U.safeStr(footerState.pid),
          player_name: playerLabel,
          pos: U.safeStr(player && player.position),
          side: U.safeStr(row.tag_side || row.side).toUpperCase(),
          tag_side: U.safeStr(row.tag_side || row.side).toUpperCase(),
          submitted_at_utc: new Date().toISOString(),
          submission_kind: "untag"
        });
      }
      if (resp.unloadFailed) {
        window.UPS_MOBILE.ui.showToast(playerLabel + " untagged — manual drop needed (unload failed)", "err");
      } else {
        window.UPS_MOBILE.ui.showToast(playerLabel + " untagged ✓", "ok");
      }
      return window.UPS_MOBILE.actions.reloadData().then(function () {
        window.UPS_MOBILE.route.renderRoute();
        close();
      });
    }).catch(function (err) {
      setBusy(btn, false);
      window.UPS_MOBILE.ui.showToast("Untag failed: " + (err && err.message || err), "err");
    });
  }

  function setBusy(btn, busy, busyText) {
    if (!btn) return;
    if (busy) {
      btn.setAttribute("data-original", btn.textContent || "");
      btn.textContent = busyText || "Working…";
      btn.disabled = true;
      btn.classList.add("busy");
    } else {
      var orig = btn.getAttribute("data-original");
      if (orig != null) btn.textContent = orig;
      btn.removeAttribute("data-original");
      btn.disabled = false;
      btn.classList.remove("busy");
    }
  }

  function handleOTBSave(btn) {
    var ta = document.getElementById("ups-m-otb-note");
    var note = ta ? String(ta.value || "").trim() : "";
    setBusy(btn, true, "Saving…");
    ACT.submitOTBToggle(footerState.pid, footerState.name, { action: "add", note: note }).then(function (res) {
      return ACT.reloadData().then(function () {
        setBusy(btn, false);
        footerState.editingOtb = false;
        window.UPS_MOBILE.ui.showToast("Added to On the Block ✓", "ok");
        // Refresh roster row reference (cy/salary unchanged but harmless).
        footerState.rosterRow = (findRosterRowAcrossLeague(footerState.pid) || {}).row;
        rerenderFooter();
        window.UPS_MOBILE.route.renderRoute();
      });
    }).catch(function (err) {
      setBusy(btn, false);
      window.UPS_MOBILE.ui.showToast("Failed: " + (err && err.message || err), "err");
    });
  }

  function handleOTBRemove(btn) {
    if (!window.confirm("Remove " + footerState.name + " from On the Block?")) return;
    setBusy(btn, true, "Removing…");
    ACT.submitOTBToggle(footerState.pid, footerState.name, { action: "remove" }).then(function (res) {
      return ACT.reloadData().then(function () {
        setBusy(btn, false);
        footerState.editingOtb = false;
        window.UPS_MOBILE.ui.showToast("Removed from On the Block ✓", "ok");
        footerState.rosterRow = (findRosterRowAcrossLeague(footerState.pid) || {}).row;
        rerenderFooter();
        window.UPS_MOBILE.route.renderRoute();
      });
    }).catch(function (err) {
      setBusy(btn, false);
      window.UPS_MOBILE.ui.showToast("Failed: " + (err && err.message || err), "err");
    });
  }

  // U6 helper — given a current-year cap-charge delta, append a
  // post-action cap state preview to the confirm body so the user
  // sees the consequence before tapping submit. Uses computeCap so the
  // numbers match the Contracts cap card exactly.
  //
  // Labels:
  //   "This-year cap change" = how this action shifts the current cap line
  //                            (Drop: penalty − current salary;
  //                             Extension/Restructure: new Y1 − current Y1)
  //   "Cap after this action" = total committed after the change
  //   "Room left"             = $300K − cap after  (negative = over cap)
  //   "%"                     = cap after / $300K cap ceiling
  //
  // Uses fmtUsdPrecise so a $1.5K penalty shows as "$1.5K" not "$2K".
  function capPreviewLine(deltaUsd) {
    var s = window.UPS_MOBILE.state;
    if (!s.viewerFranchiseId || !DATA.computeCap) return "";
    var cap = DATA.computeCap(s.viewerFranchiseId);
    if (!cap || !cap.capAmount) return "";
    var newTotal = (cap.capTotal || 0) + (deltaUsd || 0);
    var newRoom = (cap.capAmount || 0) - newTotal;
    var newPct = Math.round((newTotal / cap.capAmount) * 100);
    var sign = (deltaUsd > 0) ? "+" : (deltaUsd < 0 ? "−" : "");
    var absDelta = Math.abs(deltaUsd || 0);
    return "\n\nThis-year cap change: " + sign + U.fmtUsdPrecise(absDelta) +
      "\nCap after this action: " + U.fmtUsdPrecise(newTotal) +
      "\nRoom left: " + U.fmtUsdPrecise(newRoom) + " (" + newPct + "% of $300K cap)";
  }

  // The drop penalty as the sheet shows it. UNPRICED (the worker could not price it yet — front_office_penalty.js) is
  // "under review", never "no penalty" and never a $0.
  function penaltyLabelHtml(penalty) {
    if (penalty && penalty.unpriced) return ' <span class="pn">(penalty under review)</span>';
    if (penalty && typeof penalty.amount === "number") {
      var estTag = penalty.authoritative ? "" : "est. ";
      return penalty.amount > 0
        ? ' <span class="pn">(' + estTag + U.fmtUsd(penalty.amount) + ' penalty)</span>'
        : ' <span class="pn ok">(no penalty)</span>';
    }
    return ' <span class="pn">(penalty TBD)</span>';
  }
  // season: the cap season the worker charges (null = not confirmed, and nothing is claimed)
  function dropConfirmPenaltyLine(penalty, season) {
    if (penalty && penalty.unpriced) return "\nCap penalty: under review — not yet priced. It is NOT $0." + (season ? " It will count against the " + season + " cap." : "");
    if (penalty && typeof penalty.amount === "number") {
      return penalty.amount > 0
        ? "\nEstimated cap penalty: " + U.fmtUsdPrecise(penalty.amount) + (season ? " · counts against the " + season + " cap" : "")
        : "\nNo dead-cap penalty.";
    }
    return "\nCap penalty: unknown (pre-2019 or unparseable contract).";
  }

  function handleDrop(pid, name, rosterRow, btn) {
    var penalty = DATA.dropPenaltyFor(rosterRow, window.UPS_MOBILE.state.ctx.year);
    var FO = window.UPS_FRONT_OFFICE;
    var season = FO && FO.chargeSeason ? FO.chargeSeason() : null;
    // A penalty with no confirmed cap year is not sent: the owner must see the year before confirming (UPS 2.0 holds it the same way).
    if (penalty && !penalty.unpriced && penalty.amount > 0 && !season) {
      window.UPS_MOBILE.ui.showToast("Not sent. The cap year for this penalty isn’t confirmed yet. Reload and try again.", "err");
      return;
    }
    var penaltyLine = dropConfirmPenaltyLine(penalty, season);
    // U6 — cap impact preview: show user the post-drop cap state before
    // they commit. What comes off this season is the player's cap charge today
    // (active in full, IR half, taxi and expired nothing); the penalty comes off
    // it only when the worker charges it to this season (DATA.capAfterDrop).
    // An UNPRICED drop's cost is unknown — never previewed as if it were free. Nor is one with no penalty at all.
    var priced = !!penalty && !penalty.unpriced && typeof penalty.amount === "number";
    var after = DATA.capAfterDrop(pid);
    var capLine = !priced ? "\nCap room after the drop: unknown until the penalty is priced."
      : !after.known ? "\nCap room after the drop: not known yet."
      : capPreviewLine(after.cut - after.freed);
    if (!window.confirm("Drop " + name + "?" + penaltyLine + capLine + "\n\nThis writes to MFL and cannot be undone from the app.")) return;
    setBusy(btn, true, "Dropping…");
    ACT.submitDrop(pid, name).then(function (resp) {
      return ACT.reloadData().then(function () {
        setBusy(btn, false);
        var bal = resp && resp.cap_after && resp.cap_after.known ? " Cap space now " + U.fmtUsdPrecise(resp.cap_after.room) + "." : "";
        window.UPS_MOBILE.ui.showToast(((resp && resp.message) || (name + " dropped ✓")) + bal, "ok");
        close();
        window.UPS_MOBILE.route.renderRoute();
      });
    }).catch(function (err) {
      setBusy(btn, false);
      window.UPS_MOBILE.ui.showToast("Drop failed: " + (err && err.message || err), "err");
    });
  }

  // ── Tabs (Actions / Stats / News / Bio) — mirrors the desktop FO slide-over
  // and Team Ops' player profile modal, which carries the same NEWS tab.
  function renderTabNav() {
    var tabs = [["actions", "Actions"], ["stats", "Stats"], ["news", "News"], ["bio", "Bio"]];
    return tabs.map(function (t) {
      return '<button class="ups-m-sheet-tab' + (t[0] === activeTab ? " active" : "") +
        '" role="tab" data-tab="' + t[0] + '">' + t[1] + '</button>';
    }).join("");
  }
  function setTab(tab) {
    activeTab = tab;
    var nav = document.getElementById("ups-m-sheet-tabs");
    if (nav) {
      var btns = nav.querySelectorAll(".ups-m-sheet-tab");
      for (var i = 0; i < btns.length; i++) {
        btns[i].classList.toggle("active", btns[i].getAttribute("data-tab") === tab);
      }
    }
    // Actions live in the sticky foot — show it only on the Actions tab.
    var foot = document.getElementById("ups-m-sheet-foot");
    if (foot) foot.style.display = (tab === "actions") ? "" : "none";
    renderTabBody();
  }
  function renderTabBody() {
    var body = document.getElementById("ups-m-sheet-body");
    if (!body) return;
    if (!body.__upsGlBound) {   // the game log's Box score / Red zone switch (delegated: the body re-renders)
      body.__upsGlBound = true;
      body.addEventListener("click", function (ev) {
        var t = ev && ev.target && ev.target.closest ? ev.target.closest("[data-glview]") : null;
        if (!t) return;
        var gv = t.getAttribute("data-glview");
        glView = gv === "rz" || gv === "usage" ? gv : "box";
        renderTabBody();
      });
    }
    if (activeTab === "stats") {
      // Earlier seasons' PPG rank and the fallback rows come from the stats
      // leaderboards: read the first time any Stats tab opens (shared, kept for
      // the app load); ups-advanced-stats-ready repaints this tab.
      if (DATA.ensureAdvancedStats) DATA.ensureAdvancedStats();
      body.innerHTML = '<div class="ups-m-sheet-block"><h4>Season Stats</h4>' +
        '<div id="ups-m-sheet-stats">' +
          // MFL points don't wait for the bundle (it only adds earlier seasons'
          // history and the box scores), and a failed bundle says so instead of
          // "Loading…" forever.
          (currentBundle ? renderStatsBlock(currentBundle)
            : '<div class="ups-m-sheet-loading">' + (bundleState === "error"
                ? "Season history couldn’t be loaded — close and reopen to retry."
                : "Loading season history…") + '</div>') +
          gameLogHtml(footerState.pid, currentBundle, bundleState) +
        '</div></div>';
    } else if (activeTab === "news") {
      body.innerHTML = '<div class="ups-m-sheet-block"><h4>Player News</h4>' +
        '<div id="' + newsContainerId(footerState.pid) + '">' +
          '<div class="ups-m-sheet-loading">Loading news…</div>' +
        '</div></div>';
      loadPlayerNews(footerState.pid);
    } else if (activeTab === "bio") {
      body.innerHTML = renderBioBlock(footerState.pid, currentBundle);
    } else {
      // Actions tab — contract context; the action buttons sit in the foot.
      // No roster row is "Free agent" only for a CONFIRMED free agent.
      body.innerHTML = pointsSummaryHtml(footerState.pid) + (contractBlockHtml(footerState.pid, footerState.rosterRow) ||
        (ownerOf(footerState.pid).free
          ? '<div class="ups-m-sheet-block"><div class="ups-m-sheet-empty">Free agent — no contract on file.</div></div>'
          : '<div class="ups-m-sheet-block"><div class="ups-m-sheet-empty">Ownership unknown — couldn’t read all of MFL’s rosters, ' +
            'so we can’t tell whether he’s on a team. Close this and pull down to refresh.</div></div>'));
    }
  }
  // ── Player News ───────────────────────────────────────────────────────────
  // Same worker endpoint the desktop uses — /api/player-news, the multi-source
  // aggregator (Sleeper structured status/depth notes + ESPN team articles
  // fuzzy-matched on last name). Mirrors _topsLoadProfileNews in
  // site/team_operations/team_operations.js (~3412), including the response
  // shape { items_by_pid: { "<pid>": [ {type,source,timestamp,headline,body,url} ] } }.
  // MFL's own playerProfile.news field is deprecated and returns empty for
  // everyone — that was the v1.7.36 mistake; do not reach for it.
  //
  // ⚠️ THE FEED IS HTML-ENTITY ENCODED. ESPN/Sleeper prose arrives carrying
  // "&#8217;", "&#39;", "&quot;". escapeHtml() re-encodes the ampersand first,
  // so "Falcons&#8217;" would paint those literal characters on screen. Every
  // string below therefore goes decodeEntities → escapeHtml, in that order and
  // never one without the other: decode ONCE so it reads as prose, then escape
  // so a literal <script> in the feed lands as &lt;script&gt;. Both helpers
  // live in app.js (ported verbatim from the desktop) — read their comments
  // before touching this.
  function newsContainerId(pid) { return "ups-m-sheet-news-" + U.safeStr(pid).replace(/\W/g, ""); }

  function loadPlayerNews(pid) {
    pid = U.safeStr(pid);
    if (!pid) return;
    if (newsCache[pid]) { paintPlayerNews(pid, newsCache[pid], ""); return; }
    var s = window.UPS_MOBILE.state;
    var url = API.workerBase() + "/api/player-news" +
      "?L=" + encodeURIComponent(s.ctx.leagueId) +
      "&YEAR=" + encodeURIComponent(s.ctx.year) +
      "&pids=" + encodeURIComponent(pid);
    // credentials:"omit" — the worker answers cross-origin with ACAO `*`, which
    // the browser refuses to honour on a credentialed request. Every mobile →
    // worker fetch in this app carries it; see feedback_mobile_cors_credentials_omit.
    fetch(url, { mode: "cors", credentials: "omit", cache: "no-store" })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then(function (data) {
        // No items_by_pid node at all = we did not get an answer we understand.
        // That is an ERROR state, not "no news" — the two look identical on
        // screen otherwise, and only one of them is worth retrying.
        if (!data || !data.items_by_pid) throw new Error("unexpected response");
        var items = data.items_by_pid[pid] || [];
        if (!Array.isArray(items)) items = [];
        newsCache[pid] = items;
        paintPlayerNews(pid, items, "");
      })
      .catch(function (err) {
        // Never cached — a failure must be retryable by reopening the tab.
        paintPlayerNews(pid, null, U.safeStr(err && err.message) || "fetch failed");
      });
  }

  // items === null means "couldn't read" and MUST render as such. An empty
  // array means the aggregator answered and genuinely has nothing. Rendering
  // both as a blank panel is the same lie the IR bucket used to tell.
  function paintPlayerNews(pid, items, errMsg) {
    var el = document.getElementById(newsContainerId(pid));
    if (!el) return;   // sheet closed, or moved to another player mid-flight
    if (items === null) {
      el.innerHTML = '<div class="ups-m-sheet-empty">Couldn\'t load news' +
        (errMsg ? ' (' + U.escapeHtml(errMsg) + ')' : '') +
        '.<br>Reopen this tab to retry.</div>';
      return;
    }
    if (!items.length) {
      el.innerHTML = '<div class="ups-m-sheet-empty">No recent news, injury notes, or depth-chart info for this player.</div>';
      return;
    }
    el.innerHTML = '<ul class="ups-m-news-list">' + items.map(newsItemHtml).join("") + '</ul>';
  }

  function newsItemHtml(n) {
    var when = "";
    var ts = Number(n && n.timestamp);
    // Timestamps are Unix SECONDS. Guard the parse rather than printing
    // "Invalid Date" or a 1970 stamp when a source omits it.
    if (isFinite(ts) && ts > 0) {
      var d = new Date(ts * 1000);
      if (!isNaN(d.getTime())) when = d.toLocaleDateString();
    }
    var type = U.safeStr(n && n.type);
    var typeClass = type === "status" ? " is-status" : (type === "depth" ? " is-depth" : "");
    var typeBadge = type === "status" ? '<span class="ups-m-news-badge is-status">INJURY</span>'
                  : type === "depth" ? '<span class="ups-m-news-badge is-depth">DEPTH</span>'
                  : '';
    var src = U.safeStr(n && n.source);
    // decode ONCE, before the trim, then escape at the sink — see the block
    // comment above loadPlayerNews.
    var headline = U.decodeEntities(n && n.headline);
    var body = U.decodeEntities(n && n.body);
    // safeHttpUrl, not escapeHtml alone: escaping encodes & < > " ' but does
    // NOT neutralise a `javascript:` scheme, and this feed is third-party and
    // partly user-submitted (the aggregator includes reddit). A non-http(s)
    // url renders no link at all rather than a clickable script. Matches the
    // desktop XSS fix in team_operations.js.
    var safeUrl = U.safeHttpUrl(n && n.url);
    var linkHtml = safeUrl
      ? '<a class="ups-m-news-link" href="' + U.escapeHtml(safeUrl) + '" target="_blank" rel="noopener noreferrer">Read full →</a>'
      : '';
    var meta = typeBadge + U.escapeHtml(when) + (src ? (when ? ' · ' : '') + U.escapeHtml(src) : '');
    return '<li class="ups-m-news-item' + typeClass + '">' +
      (meta ? '<div class="ups-m-news-meta">' + meta + '</div>' : '') +
      (headline ? '<div class="ups-m-news-head">' + U.escapeHtml(headline) + '</div>' : '') +
      (body ? '<div class="ups-m-news-body">' + U.escapeHtml(body.slice(0, 800)) + '</div>' : '') +
      linkHtml +
      '</li>';
  }

  function computeAge(bdate) {
    bdate = U.safeStr(bdate);
    if (!bdate) return 0;
    var d = null, m = bdate.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    else if (/^\d{9,10}$/.test(bdate)) d = new Date(parseInt(bdate, 10) * 1000); // MFL birthdates are Unix SECONDS; a 9-digit ts (born before 2001-09) is still seconds — the old `length===10?1000:1` made pre-2001 birthdays land in 1970 → age 56 (e.g. Rashee Rice). Keith 2026-06-28.
    else { var m2 = bdate.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m2) d = new Date(Date.UTC(+m2[3], +m2[1] - 1, +m2[2])); }
    if (!d || isNaN(d.getTime())) return 0;
    var now = new Date();
    var age = now.getUTCFullYear() - d.getUTCFullYear();
    var mo = now.getUTCMonth() - d.getUTCMonth();
    if (mo < 0 || (mo === 0 && now.getUTCDate() < d.getUTCDate())) age -= 1;
    return (age > 0 && age < 70) ? age : 0;
  }
  function renderBioBlock(pid, bundle) {
    var player = DATA.playerById(pid) || {};
    var pp = (bundle && bundle.profile && bundle.profile.playerProfile) || {};
    function pick() { for (var i = 0; i < arguments.length; i++) { var v = U.safeStr(arguments[i]); if (v) return v; } return ""; }
    var age = computeAge(pick(player.birthdate, player.dob, pp.birthdate));
    var wt = pick(player.weight, pp.weight);
    var dY = pick(player.draft_year, pp.draft_year);
    var dR = pick(player.draft_round, pp.draft_round);
    var dP = pick(player.draft_pick, pp.draft_pick);
    var dT = pick(player.draft_team, pp.draft_team);
    var drafted = dY ? (dY + (dR ? " · R" + dR + (dP ? "." + dP : "") : "") + (dT ? " · " + dT : "")) : "";
    var rows = [
      ["Position", pick(player.position, pp.position)],
      ["NFL Team", pick(player.team, pp.team)],
      ["Age", age ? (age + " yrs") : ""],
      ["Height", pick(player.height, pp.height)],
      ["Weight", wt ? (wt + " lb") : ""],
      ["College", pick(player.college, pp.college)],
      ["Drafted (NFL)", drafted]
    ].filter(function (r) { return r[1]; });
    if (!rows.length) {
      return '<div class="ups-m-sheet-block"><div class="ups-m-sheet-empty">Bio details unavailable for this player.</div></div>';
    }
    var kv = rows.map(function (r) {
      return '<div class="lbl">' + U.escapeHtml(r[0]) + '</div><div class="val">' + U.escapeHtml(r[1]) + '</div>';
    }).join("");
    return '<div class="ups-m-sheet-block"><h4>Bio</h4><div class="ups-m-sheet-kv">' + kv + '</div></div>';
  }

  function open(pid, opts) {
    opts = opts || {};
    ensureMount();
    var overlay = document.getElementById("ups-m-sheet-overlay");
    var head = document.getElementById("ups-m-sheet-head");
    var body = document.getElementById("ups-m-sheet-body");
    var foot = document.getElementById("ups-m-sheet-foot");
    if (!overlay || !head || !body || !foot) return;

    overlay.classList.add("open");
    document.body.style.overflow = "hidden";

    // The Drop label, the contract-money block and the taxi buttons read the
    // penalty batch and the call-up counts, which the app no longer reads at
    // boot: one shared request per app load (app.js lazyRead). They repaint
    // this sheet when they land (listeners below). The leaderboards wait for
    // the Stats tab (renderTabBody).
    if (DATA.ensureCapPenaltyPreview) DATA.ensureCapPenaltyPreview();
    if (DATA.ensureTaxiCallups) DATA.ensureTaxiCallups();

    var player = DATA.playerById(pid);
    var name = fmtPlayerName(player && player.name);
    var pos = U.safeStr(player && player.position);
    var team = U.safeStr(player && player.team);
    var espnId = U.safeStr(player && (player.espn_id || player.espnId)).replace(/\D/g, "");
    var photoPid = U.safeStr(pid).replace(/\D/g, "");

    // Photo fallback chain — ESPN high-res (350×254 PNG) → MFL thumb
    // (110×110, pixelated) → placeholder. Mirrors the desktop modal
    // chain in site/rosters/roster_workbench.js.
    var photoChain = [];
    if (espnId) photoChain.push("https://a.espncdn.com/i/headshots/nfl/players/full/" + espnId + ".png");
    if (photoPid) photoChain.push("https://www48.myfantasyleague.com/player_photos_2014/" + photoPid + "_thumb.jpg");
    var photoUrl = photoChain[0] || "";
    var photoOnError = photoChain.length > 1
      ? "(function(img,urls){var i=0;img.onerror=function(){i++;if(i<urls.length){img.src=urls[i];}else{img.replaceWith(Object.assign(document.createElement('div'),{className:'ups-m-sheet-photo-placeholder'}));}};})(this," + JSON.stringify(photoChain).replace(/"/g, "&quot;") + ")"
      : "this.replaceWith(Object.assign(document.createElement('div'),{className:'ups-m-sheet-photo-placeholder'}))";
    var photoHtml = photoUrl
      ? '<img class="ups-m-sheet-photo" src="' + U.escapeHtml(photoUrl) + '" alt="' + U.escapeHtml(name || pid) + '" onerror="' + photoOnError + '">'
      : '<div class="ups-m-sheet-photo-placeholder"></div>';

    // The injury chip beside the name and the lines under it, from the shared resolver
    // (PSTAT.resolve → site/shared/injury_status.js), the same as every other screen:
    // one plain designation (Q, D, OUT, IR, PUP, SUSP), MFL's first; when MFL and the
    // official NFL report disagree, a red "Injury sources disagree" block states each
    // (Keith 2026-10-15). OUT red, D amber, Q yellow; IR / PUP / NFI / SUSP / RET the
    // reserve tone; HOLD its own. No chip is never a claim of health.
    var ctxYear = (DATA.getSeasonScoring && DATA.getSeasonScoring() && DATA.getSeasonScoring().season) || (window.UPS_MOBILE.state.ctx || {}).year;
    function statusHtml() {
      var res = PSTAT.resolve(pid, team, window.UPS_MOBILE.state.lineupWeek || null);
      return { chips: PSTAT.resolvedChipsHtml(res), lines: res.lines, warning: PSTAT.warningHtml(res), back: PSTAT.backOf(res) };
    }
    function headHtml(stNow) {
      return '<div class="ups-m-sheet-head-row">' +
        photoHtml +
        '<div class="ups-m-sheet-head-text">' +
          '<div class="name">' + (U.escapeHtml(name) || ('Player ' + U.escapeHtml(pid))) + stNow.chips + '</div>' +
          '<div class="sub">' + U.escapeHtml(pos) + (team ? ' · ' + U.escapeHtml(team) : '') + '</div>' +
          (stNow.back ? '<div class="ups-m-sheet-back">Expected back <b>' + U.escapeHtml(stNow.back) + '</b></div>' : '') +
          stNow.warning +
          '<div class="ups-m-sheet-inj" id="ups-m-sheet-inj">' + stNow.lines.map(function (l) { return '<div>' + U.escapeHtml(l) + '</div>'; }).join("") + '</div>' +
          ownerChipHtml(pid) +
        '</div>' +
      '</div>';
    }
    var stFirst = statusHtml();
    head.innerHTML = headHtml(stFirst);

    var rosterRow = opts.rosterRow || (findRosterRowAcrossLeague(pid) || {}).row || null;
    var ownsPlayer = isOwnRoster(pid);

    footerState.pid = pid;
    footerState.name = name || ("Player " + pid);
    footerState.rosterRow = rosterRow;
    footerState.editingOtb = false;
    // Used by renderStatsBlock to look up leaderboard stats for THIS player.
    window.UPS_MOBILE.state._sheetPid = pid;

    // Tabs default to Actions; the action buttons render into the sticky foot
    // (shown only on the Actions tab). Stats/Bio lazy-render from the bundle.
    currentBundle = null;
    bundleState = "loading";
    weeklyBox = null; weeklyBoxState = "loading"; glView = "box";
    activeTab = "actions";
    var tabsNav = document.getElementById("ups-m-sheet-tabs");
    if (tabsNav) tabsNav.innerHTML = renderTabNav();

    foot.innerHTML = renderActionsFooter(pid, rosterRow, ownsPlayer);
    wireFooterActions();
    foot.style.display = "";   // Actions tab is active on open

    renderTabBody();

    /* Guard against the bundle race: open(A) then open(B) before A's fetch
     * resolves used to let A's .then fire AFTER B's header/footer were already
     * on screen, unconditionally overwriting currentBundle with A's data and
     * re-rendering the Stats/Bio tab under B's name — a fast double-tap or the
     * global player search (player_search.js) reopening in quick succession
     * both reach this. Same pattern already used for the ERA drop-gate fetch
     * for news at paintPlayerNews,
     * just checked against footerState.pid instead of a DOM node's presence
     * since the bundle has no DOM identity of its own to test. */
    var pidAtFire = pid;
    PSTAT.load(ctxYear).then(function () {
      if (U.safeStr(footerState.pid) !== U.safeStr(pidAtFire)) return;   // sheet moved on
      var now = statusHtml();
      if (now.chips !== stFirst.chips || now.warning !== stFirst.warning || now.back !== stFirst.back || now.lines.join(" ") !== stFirst.lines.join(" ")) head.innerHTML = headHtml(now);
    });
    loadWeeklyBox(pid).then(function (res) {
      if (U.safeStr(footerState.pid) !== U.safeStr(pidAtFire)) return;   // sheet moved on
      weeklyBox = res.data; weeklyBoxState = res.state;
      if (activeTab === "stats") renderTabBody();
    });
    loadBundle(pid).then(function (bundle) {
      if (U.safeStr(footerState.pid) !== U.safeStr(pidAtFire)) return;   // sheet moved on
      currentBundle = bundle;
      bundleState = bundle ? "ok" : "error";
      if (activeTab === "stats" || activeTab === "bio") renderTabBody();
    });
  }

  // The cap batch lands after the sheet opened (open() asks for it): repaint
  // the contract block so "Loading…" turns into the worker's numbers, and the
  // footer so the Drop label stops saying "est." (not while a trade-bait note
  // is being typed there).
  window.addEventListener("ups-cap-penalty-ready", function () {
    var ov = document.getElementById("ups-m-sheet-overlay");
    if (!ov || !ov.classList.contains("open")) return;
    if (activeTab === "actions") renderTabBody();
    if (!footerState.editingOtb) rerenderFooter();
  });

  // The taxi call-up counts landed: the Demote / Promote buttons depend on them.
  window.addEventListener("ups-taxi-callups-ready", function () {
    var ov = document.getElementById("ups-m-sheet-overlay");
    if (!ov || !ov.classList.contains("open")) return;
    if (activeTab === "actions") renderTabBody();
    if (!footerState.editingOtb) rerenderFooter();
  });

  // The stats leaderboards landed (the Stats tab asked): earlier seasons' rows.
  window.addEventListener("ups-advanced-stats-ready", function () {
    var ov = document.getElementById("ups-m-sheet-overlay");
    if (ov && ov.classList.contains("open") && activeTab === "stats") renderTabBody();
  });

  // The availability answer landed or changed (app.js fetchWaiverAvailability):
  // repaint the acquisition block so "Checking…" becomes the real status.
  window.addEventListener("ups-waiver-availability", function () {
    var ov = document.getElementById("ups-m-sheet-overlay");
    if (ov && ov.classList.contains("open") && activeTab === "actions") renderTabBody();
  });

  // MFL's YTD was re-read and moved (app.js refreshSeasonScoringIfStale, from
  // any screen): the points on an open sheet follow, so it never shows older
  // numbers than the Search or Stats row behind it.
  window.addEventListener("ups-season-scoring-changed", function () {
    var ov = document.getElementById("ups-m-sheet-overlay");
    if (ov && ov.classList.contains("open") && (activeTab === "actions" || activeTab === "stats")) renderTabBody();
  });

  window.UPS_MOBILE.sheet = {
    open: open,
    close: close,
    seasonPoints: seasonPoints,
    seasonPointsBasis: seasonPointsBasis,
    // Called from app.js reloadData() so contract changes mid-session
    // (extension/restructure/drop) don't serve stale /api/player-bundle
    // responses on the next open. News rides along: a refresh is exactly when
    // an owner expects the injury note that prompted it to have landed.
    clearCache: function () { bundleCache = {}; newsCache = {}; }
  };
})();
