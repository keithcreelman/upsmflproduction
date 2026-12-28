(function () {
  "use strict";

  var BUILD = "2026.03.11.01";
  var BOOT_FLAG = "__ups_roster_workbench_boot_" + BUILD;
  if (window[BOOT_FLAG]) {
    if (typeof window.UPS_RWB_INIT === "function") window.UPS_RWB_INIT();
    return;
  }
  window[BOOT_FLAG] = true;
  var SCRIPT_BASE_URL = (function () {
    try {
      var s = document.currentScript;
      if (!s || !s.src) return "";
      var u = new URL(s.src, window.location.href);
      u.pathname = safeStr(u.pathname).replace(/[^/]+$/, "");
      u.search = "";
      u.hash = "";
      return u.toString();
    } catch (e) {
      return "";
    }
  })();

  var POSITION_GROUP_ORDER = ["QB", "RB", "WR", "TE", "DL", "DB", "LB", "PK", "PN", "OTHER"];
  var MIN_ROSTER_PLAYERS = 27;
  var MAX_ROSTER_PLAYERS = 30;
  var OFFSEASON_MAX_ROSTER_PLAYERS = 35;
  var MAX_SCORE_WEEKS = 18;
  var LIVE_POINTS_TTL_MS = 5 * 60 * 1000;
  var ROSTER_SEASON_EVENTS_FALLBACK = {
    "2024": {
      contract_deadline: "2024-09-01",
      season_complete: "2024-12-30"
    },
    "2025": {
      contract_deadline: "2025-08-31",
      season_complete: "2025-12-29"
    },
    "2026": {
      contract_deadline: "2026-09-06",
      season_complete: "2026-12-29"
    }
  };
  var CONTRACT_FILTERS = [
    { value: "", label: "All Contract Types" },
    { value: "rookie", label: "Rookies" },
    { value: "loaded", label: "Loaded (Front/Back)" },
    { value: "other", label: "All Other" }
  ];
  var ROSTER_STATUS_FILTERS = [
    { value: "", label: "All" },
    { value: "active", label: "Active Roster Only" },
    { value: "taxi", label: "Taxi Only" },
    { value: "ir", label: "IR Only" }
  ];
  var CONTRACT_ACTION_FILTERS = [
    { value: "", label: "All Contract Options" },
    { value: "rookie_option", label: "Exercise Option" },
    { value: "extension", label: "Extension" },
    { value: "restructure", label: "Restructure" },
    { value: "untag", label: "Untag" }
  ];
  var ALL_TEAMS_VALUE = "__all__";
  var BYE_IMPACT_FILTERS = [
    { value: "", label: "All Impact" },
    { value: "heavy", label: "Heavy Only" },
    { value: "medium", label: "Medium Only" },
    { value: "light", label: "Light Only" }
  ];
  var EXTENSION_RATES = {
    QB: { 1: 10000, 2: 20000 },
    RB: { 1: 10000, 2: 20000 },
    WR: { 1: 10000, 2: 20000 },
    TE: { 1: 10000, 2: 20000 },
    DL: { 1: 3000, 2: 5000 },
    DB: { 1: 3000, 2: 5000 },
    LB: { 1: 3000, 2: 5000 },
    PK: { 1: 3000, 2: 5000 },
    PN: { 1: 3000, 2: 5000 },
    OTHER: { 1: 3000, 2: 5000 }
  };
  var LOCAL_TAG_SUBMISSIONS_KEY = "ccc_tag_submissions_v1";
  var TAG_OFFENSE_POS = {
    QB: 1,
    RB: 1,
    WR: 1,
    TE: 1
  };

  // Dry-run mode — enabled via `?dry_run=1` on the page URL OR
  // `window.UPS_RWB_DRY_RUN = true` set ahead of script load. When
  // active, every tag / untag / extension / restructure / MYM
  // submission gets `dry_run: 1` in the payload, the worker
  // simulates success without touching MFL, and the audit row is
  // tagged dry_run=1. Used by Keith to stress-test the full
  // plumbing (D1 audit, Discord routing) without league side effects.
  var IS_DRY_RUN_MODE = (function () {
    try {
      var u = new URL(window.location.href);
      var q = (u.searchParams.get("dry_run") || u.searchParams.get("DRY_RUN") || "").toLowerCase();
      if (q === "1" || q === "true" || q === "yes") return true;
    } catch (e) {}
    return !!window.UPS_RWB_DRY_RUN;
  })();

  var state = {
    ctx: null,
    teams: [],
    // Server-resolved pre-season acquisition ladder (MYAC -> MYM -> Extension),
    // from /api/league-events — same source desktop front_office.js and mobile
    // front_office_actions.js already read (STATE.contractLadderServer /
    // state.contractLadder.server there). See loadContractLadder() below and
    // isPreseasonWwPickupRW/rosterContractEligibility's use of it. null/all-null
    // until that fetch resolves — never guessed, never recomputed client-side.
    contractLadderServer: null,
    weekKickoffs: { 1: null, 3: null, 5: null },
    viewerFranchiseId: "",
    viewerIsAdmin: false,
    viewerAdminReason: "",
    viewerAdminReady: false,
    viewerCommishFranchiseId: "",
    pointYears: [],
    pointsMode: "",
    pointsHistory: null,
    pointsHistoryLoading: false,
    pointsHistoryError: "",
    pointsHistoryPromise: null,
    pointsHistoryMode: "",
    pointsHistoryYearStart: "",
    pointsHistoryYearEnd: "",
    pointsHistorySeason: "",
    pointsHistoryWeekStart: "",
    pointsHistoryWeekEnd: "",
    pointsExpanded: {},
    liveSeasonPoints: null,
    liveSeasonPointsLoading: false,
    liveSeasonPointsError: "",
    liveSeasonPointsPromise: null,
    tagTrackingRows: null,
    tagTrackingMeta: null,
    tagExternalSubmissions: null,
    tagData: null,
    tagDataLoading: false,
    tagDataError: "",
    tagDataPromise: null,
    pointsWeeklyRankCacheKey: "",
    pointsWeeklyRankCache: null,
    pointsYearlyEliteRankCacheKey: "",
    pointsYearlyEliteRankCache: null,
    view: "roster",
    contractSubView: "players",
    tagSubView: "players",
    tagDisplayYear: "",
    selectedTeamId: "",
    filtersOpen: false,
    search: "",
    filterPosition: "",
    filterType: "",
    filterRosterStatus: "",
    filterContractAction: "",
    filterByeImpact: "",
    sorts: {
      roster: { key: "salary", dir: "desc" },
      contract: { key: "player", dir: "asc" },
      franchise: { key: "franchise", dir: "asc" },
      points: { key: "points", dir: "desc" }
    },
    contractPreview: {},
    // Drop preview state — keyed by "fid:pid" → true. See dropPreviewActive().
    dropPreview: {},
    actionModal: {
      open: false,
      playerId: "",
      franchiseId: "",
      mode: "actions",
      // openTab — if set ("bio"/"stats"/"gamelog"/"contract-options"/"news"),
      // the master modal opens directly on that tab. Used by the news-icon
      // click handler to land on the News tab when a player has injury/news.
      openTab: "",
      restructureYear1: "",
      restructureYear2: "",
      restructureBaseTcv: 0,
      restructureOriginalAav: 0,
      restructureYears: 2,
      restructureExtSuffix: ""
    },
    // News flags by MFL pid — populated by kickoffNewsFetch() after rosters
    // render. Shape: { "<pid>": { hasInjury, hasHeadline, hasStatus } }.
    // Drives the small icon next to player names + lets the click handler
    // skip the fetch + open the modal directly.
    newsByPid: Object.create(null),
    newsFetchKey: "",     // dedupe key — "<leagueId>:<year>"
    newsFetching: false,
    busyActionKey: "",
    rosterPointsSummaryCacheKey: "",
    rosterPointsSummaryByPlayer: Object.create(null),
    gamesLoadedByYear: Object.create(null),
    gamesLoadingByYear: Object.create(null),
    salaryCapAmount: 0,
    flash: null,
    loadError: ""
  };

  var els = {};
  var attached = false;
  var storagePrefix = "ups:rwb:unknown";

  function safeStr(v) {
    return v == null ? "" : String(v).trim();
  }

  function asArray(v) {
    if (Array.isArray(v)) return v;
    if (v == null || v === "") return [];
    return [v];
  }

  function escapeHtml(v) {
    return safeStr(v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeNum(v, fallback) {
    var n = Number(v);
    if (!isFinite(n)) return fallback == null ? 0 : fallback;
    return n;
  }

  function safeInt(v, fallback) {
    var n = parseInt(v, 10);
    if (!isFinite(n)) return fallback == null ? 0 : fallback;
    return n;
  }

  function normType(t) {
    return safeStr(t).toLowerCase();
  }

  function normRosterStatusFilter(value) {
    var raw = safeStr(value).toLowerCase();
    if (raw === "active" || raw === "taxi" || raw === "ir") return raw;
    return "";
  }

  function rosterStatusFilterLabel(value) {
    var normalized = normRosterStatusFilter(value);
    if (normalized === "active") return "Active roster only";
    if (normalized === "taxi") return "Taxi only";
    if (normalized === "ir") return "IR only";
    return "";
  }

  function normContractActionFilter(value) {
    var raw = safeStr(value).toLowerCase();
    if (raw === "rookie_option" || raw === "extension" || raw === "restructure" || raw === "untag") return raw;
    return "";
  }

  function contractActionFilterLabel(value) {
    var normalized = normContractActionFilter(value);
    if (!normalized) return "";
    for (var i = 0; i < CONTRACT_ACTION_FILTERS.length; i += 1) {
      if (CONTRACT_ACTION_FILTERS[i].value === normalized) return safeStr(CONTRACT_ACTION_FILTERS[i].label);
    }
    return "";
  }

  function normalizeTagSideValue(side) {
    var raw = safeStr(side).toUpperCase();
    if (raw === "OFFENSE" || raw === "OFF") return "OFFENSE";
    if (raw === "DEFENSE" || raw === "DEF" || raw === "IDP" || raw === "IDP_K") return "DEFENSE";
    return "";
  }

  function getTagSideFromPos(pos) {
    var key = safeStr(pos).toUpperCase();
    if (!key) return "";
    return TAG_OFFENSE_POS[key] ? "OFFENSE" : "DEFENSE";
  }

  function tagSideLabel(side) {
    var normalized = normalizeTagSideValue(side);
    if (normalized === "OFFENSE") return "Offense";
    if (normalized === "DEFENSE") return "Defense";
    return "—";
  }

  function normalizeCapPlanSubview(value) {
    return safeStr(value).toLowerCase() === "summary" ? "summary" : "players";
  }

  function normalizeTagSubview(value) {
    return safeStr(value).toLowerCase() === "breakdown" ? "breakdown" : "players";
  }

  function capPlanSummaryViewActive() {
    return state.view === "contract" && normalizeCapPlanSubview(state.contractSubView) === "summary";
  }

  function tagBreakdownActive() {
    return state.view === "tag" && normalizeTagSubview(state.tagSubView) === "breakdown";
  }

  function normByeImpactFilter(value) {
    var raw = safeStr(value).toLowerCase();
    if (raw === "heavy" || raw === "medium" || raw === "light") return raw;
    return "";
  }

  function byeImpactFilterLabel(value) {
    var normalized = normByeImpactFilter(value);
    if (normalized === "heavy") return "Heavy impact only";
    if (normalized === "medium") return "Medium impact only";
    if (normalized === "light") return "Light impact only";
    return "";
  }

  function pad4(v) {
    var digits = safeStr(v).replace(/\D/g, "");
    if (!digits) return "";
    return ("0000" + digits).slice(-4);
  }

  function parseMoney(v) {
    var raw = safeStr(v);
    if (!raw) return 0;
    var cleaned = raw.replace(/[^0-9.-]/g, "");
    if (!cleaned) return 0;
    var n = Number(cleaned);
    if (!isFinite(n)) return 0;
    return Math.round(n);
  }

  function money(n) {
    var v = Math.round(safeNum(n, 0));
    var sign = v < 0 ? "-" : "";
    var abs = Math.abs(v);
    try {
      return sign + "$" + abs.toLocaleString("en-US");
    } catch (e) {
      return sign + "$" + String(abs);
    }
  }

  function roundToK(n) {
    return Math.round(safeNum(n, 0) / 1000) * 1000;
  }

  function parseContractMoneyToken(token) {
    var raw = safeStr(token).toUpperCase().replace(/\$/g, "");
    if (!raw) return 0;
    var cleaned = raw.replace(/[^0-9K.\-]/g, "");
    if (!cleaned) return 0;
    var mult = cleaned.indexOf("K") !== -1 ? 1000 : 1;
    cleaned = cleaned.replace(/K/g, "");
    if (!cleaned) return 0;
    var num = Number(cleaned);
    if (!isFinite(num)) return 0;
    var amount = Math.round(num * mult);
    if (mult === 1 && amount > 0 && amount < 1000) amount *= 1000;
    return amount;
  }

  function formatContractK(amount) {
    var dollars = Math.round(safeNum(amount, 0));
    if (dollars <= 0) return "0K";
    var k = dollars / 1000;
    var text = Math.round(k * 10) / 10;
    return String(text).replace(/\.0$/, "") + "K";
  }

  function parseContractAavValues(contractInfo) {
    var info = safeStr(contractInfo);
    if (!info) return [];
    var match = info.match(/(?:^|\|)\s*AAV\s*([^|]+)/i);
    if (!match || !safeStr(match[1])) return [];
    var segment = safeStr(match[1]).replace(/\bY\d+\s*-[^|]*$/i, "");
    return segment
      .split(/[\/,]/)
      .map(function (token) {
        var moneyMatch = safeStr(token).match(/-?\d+(?:\.\d+)?K?/i);
        return parseContractMoneyToken(moneyMatch ? moneyMatch[0] : "");
      })
      .filter(function (amount) { return amount > 0; });
  }

  function parseContractTcvValue(contractInfo) {
    var info = safeStr(contractInfo);
    if (!info) return 0;
    var match = info.match(/(?:^|\|)\s*TCV\s+([^|]+)/i);
    if (!match || !safeStr(match[1])) return 0;
    return parseContractMoneyToken(match[1]);
  }

  // Extract the raw AAV token string VERBATIM (e.g. "42K, 52K") so a restructure
  // can preserve the extension's dual AAV byte-for-byte instead of re-averaging
  // TCV/CL (the Cook/London bug). Returns "" when no AAV token is present.
  function parseContractAavRawToken(contractInfo) {
    var info = safeStr(contractInfo);
    if (!info) return "";
    var match = info.match(/(?:^|\|)\s*AAV\s+([^|]+)/i);
    if (!match) return "";
    return safeStr(match[1]).replace(/\bY\d+\s*-[^|]*$/i, "").trim();
  }

  function parseContractGuaranteeValue(contractInfo) {
    var info = safeStr(contractInfo);
    if (!info) return 0;
    var match = info.match(/(?:^|\|)\s*GTD\s*:?\s*([^|]+)/i);
    if (!match || !safeStr(match[1])) return 0;
    return parseContractMoneyToken(match[1]);
  }

  function parseContractLengthValue(contractInfo) {
    var info = safeStr(contractInfo);
    if (!info) return 0;
    var match = info.match(/(?:^|\|)\s*CL\s*:?\s*(\d+)/i);
    return match && safeStr(match[1]) ? Math.max(0, safeInt(match[1], 0)) : 0;
  }

  function replaceContractInfoAavValue(contractInfo, nextAav) {
    var info = safeStr(contractInfo);
    var aav = Math.round(safeNum(nextAav, 0));
    if (!info || aav <= 0) return info;
    if (/AAV\s+/i.test(info)) {
      return info.replace(/AAV\s+[^|]+/i, "AAV " + formatContractK(aav));
    }
    return info;
  }

  function formatContractYearValuesSegment(yearValues) {
    var values = yearValues && typeof yearValues === "object" ? yearValues : null;
    if (!values) return "";
    var keys = Object.keys(values).map(function (key) {
      return safeInt(key, 0);
    }).filter(function (idx) {
      return idx > 0 && safeInt(values[idx], 0) > 0;
    }).sort(function (a, b) {
      return a - b;
    });
    if (!keys.length) return "";
    return keys.map(function (idx) {
      return "Y" + String(idx) + "-" + formatContractK(values[idx]);
    }).join(", ");
  }

  function appendContractInfoSegment(contractInfo, segment) {
    var info = safeStr(contractInfo).trim();
    var next = safeStr(segment).trim();
    if (!next) return info;
    if (!info) return next;
    return info + (/\|\s*$/.test(info) ? " " : "| ") + next;
  }

  function normalizeContractInfoForDisplay(contractInfo, years, priorContract) {
    var info = safeStr(contractInfo);
    if (!info) return info;
    var prior = priorContract || null;
    if (!prior) return info;

    var currentYears = Math.max(0, safeInt(years, 0));
    var priorYears = Math.max(
      0,
      safeInt(
        prior.years != null ? prior.years :
        (prior.contractYear != null ? prior.contractYear : prior.contract_year),
        0
      )
    );
    if (!currentYears || priorYears !== currentYears + 1) return info;

    var priorInfo = safeStr(prior.special || prior.contractInfo || prior.contract_info || "");
    var nextInfo = info;
    var priorAavs = parseContractAavValues(priorInfo);
    if (priorAavs.length >= 1) {
      nextInfo = replaceContractInfoAavValue(nextInfo, priorAavs[priorAavs.length - 1]);
    } else {
      var priorAav = safeInt(
        prior.aav != null
          ? prior.aav
          : (prior.currentAav != null ? prior.currentAav : 0),
        0
      );
      if (priorAav > 0) {
        nextInfo = replaceContractInfoAavValue(nextInfo, priorAav);
      }
    }

    if (!Object.keys(parseContractYearValues(nextInfo)).length) {
      var priorYearSegment = formatContractYearValuesSegment(parseContractYearValues(priorInfo));
      if (priorYearSegment) nextInfo = appendContractInfoSegment(nextInfo, priorYearSegment);
    }

    return nextInfo;
  }

  function currentAavForContractInfo(contractInfo) {
    var values = parseContractAavValues(contractInfo);
    return values.length ? safeInt(values[0], 0) : 0;
  }

  function displayAavForPlayer(player) {
    var explicitAav = currentAavForContractInfo(player && player.special);
    if (explicitAav > 0) return explicitAav;
    if (player && player.isTaxi && safeInt(player.salary, 0) > 0) return safeInt(player.salary, 0);
    return Math.max(0, safeInt(player && player.aav, 0));
  }

  function rookieTaxiYearsRemainingFromDraftSeason(draftSeason, season) {
    var drafted = safeInt(draftSeason, 0);
    var current = safeInt(season, 0);
    if (drafted <= 0 || current <= 0) return 0;
    return Math.max(0, 3 - Math.max(0, current - drafted));
  }

  function standardRookieTaxiContractInfo(salary, contractLength) {
    var years = Math.max(1, safeInt(contractLength, 0) || 3);
    var currentSalary = Math.max(1000, roundToK(safeInt(salary, 0)));
    var yearParts = [];
    for (var i = 1; i <= years; i += 1) {
      yearParts.push("Y" + i + "-" + formatContractK(currentSalary));
    }
    return [
      "CL " + years,
      "TCV " + formatContractK(currentSalary * years),
      "AAV " + formatContractK(currentSalary),
      yearParts.join(", ")
    ].join("| ");
  }

  function repairTaxiContractFallbacks(teams, season) {
    var currentSeason = safeInt(season, 0);
    var list = asArray(teams);
    for (var i = 0; i < list.length; i += 1) {
      var players = list[i] && list[i].players ? list[i].players : [];
      for (var j = 0; j < players.length; j += 1) {
        var player = players[j];
        if (!player || !player.isTaxi) continue;

        var salary = Math.max(0, safeInt(player.salary, 0));
        if (salary > 0 && safeInt(player.aav, 0) <= 0) {
          player.aav = salary;
        }

        var special = safeStr(player.special);
        if (special && special !== "-") continue;

        var years = Math.max(0, safeInt(player.years, 0));
        if (years <= 0) {
          years = rookieTaxiYearsRemainingFromDraftSeason(player.originalDraftSeason, currentSeason);
        }
        if (years > 0) {
          player.years = years;
        }

        if (salary > 0) {
          player.special = standardRookieTaxiContractInfo(salary, 3);
        }

        if (!rookieLikeContractStatus(player.type)) {
          player.type = "Rookie";
        }
        // This repair derives from the rookie-draft window, not from silence,
        // so the row is no longer "MFL has not said". Mirrors FO v2.
        player.contractUnknown = false;
      }
    }
  }

  function rookieLikeContractStatus(value) {
    var status = safeStr(value).toLowerCase();
    return status === "r" || status.indexOf("r-") === 0 || status.indexOf("rookie") !== -1;
  }

  // Demote to Taxi follows the worker's ONE taxi verdict (worker/src/taxi_rule.js → /roster-workbench
  // taxi_status.can_demote): UPS Rookie Draft Round 2+, inside the first 3 league years, never released, not
  // permanently promoted, and not already on taxi or IR. Activations 1–3 are temporary call-ups, so demotion stays
  // available after each of them (canon §B2 / T2.4). The old client-side guard, taxiDemoteLikelyForbidden(), hid
  // the button once ANY call-up was used or pending — wrong after the 1st temporary call-up — and guessed at the
  // pre-2026 cohort, which the worker now decides itself (a prior season ended active = permanent).
  function taxiCanDemote(player) {
    if (!player) return false;
    if (player.taxiStatus) return player.taxiStatus.can_demote === true;
    return false;   // an older worker without the verdict: no button (the server still gates every demote)
  }

  // §C5 restructure window + §C4 off-ladder extension window — shared with
  // front_office.js and mobile via site/shared/contract_windows.js
  // (window.UPS_CONTRACT_WINDOWS). The shared standardExtensionWindow matrix —
  // held veteran -> September deadline, rookie -> May deadline, IN-SEASON
  // WW/FCFS pickup -> days 15-28, in-season trade acquisition -> 4 weeks —
  // covers every player NOT on the pre-season acquisition ladder. This file
  // offers no MYAC/MYM actions, but a PRE-SEASON WW/FCFS pickup is still ON
  // that ladder (its real window is MYAC-now / MYM-at-deadline / Extension-
  // Week3-to-Week5, a calendar boundary — never a clock started by the
  // pickup), so it must be excluded from the off-ladder matrix and gated on
  // the server-resolved rung instead (isPreseasonWwPickupRW /
  // contractLadderStageRW below). Applying the in-season days-15-28 clock to
  // a PRE-season pickup would show a player extension-eligible under the
  // wrong clock while he is still at MYAC or MYM — see
  // rosterContractEligibility. FAILS CLOSED throughout: no shared module, no
  // resolvable deadline/rung -> not eligible, never silently "open".
  function restructureWindowOpenRW() {
    var W = window.UPS_CONTRACT_WINDOWS;
    var deadlineYmd = contractDeadlineYmdForSeason(currentYearInt());
    if (!W) return { open: false, reason: "window_unreadable", detail: "Restructure eligibility unavailable." };
    return W.restructureWindowOpen(Date.now(), deadlineYmd);
  }

  function rosterContractEligibility(player) {
    var years = Math.max(0, safeInt(player && player.years, 0));
    var salary = safeInt(player && player.salary, 0);
    var status = safeStr(player && player.type).toLowerCase();
    var info = safeStr(player && player.special).toLowerCase();
    var rookieOption = rookieOptionStateForPlayer(player);
    var noFurtherExt =
      info.indexOf("no further extensions") !== -1 ||
      info.indexOf("not eligible for tag or extension") !== -1;
    var expiredRookie =
      info.indexOf("expired rookie") !== -1 ||
      (rookieLikeContractStatus(status) && years <= 0);
    var extensionCandidate = !rookieOptionActionEligible(player) && (years === 1 || expiredRookie) &&
                              status.indexOf("tag") === -1 && !noFurtherExt;
    var extensionEligible = false;
    if (extensionCandidate) {
      var wwClass = isPreseasonWwPickupRW(player);
      if (wwClass === "yes") {
        // On the ladder: Extension is rung 3 (Week 3 kickoff -> Week 5
        // kickoff), resolved server-side — never the in-season day-count
        // clock below, which does not apply to a pre-season pickup at all.
        extensionEligible = contractLadderStageRW().stage === "extension";
      } else if (wwClass === "unknown") {
        // Can't place this WW pickup on the ladder OR confirm it's genuinely
        // in-season (Week 1 kickoff or the pickup's own acquisition instant
        // is unresolvable) — no extension window. Matches desktop/mobile's
        // extensionDeadlineForPlayer: an unresolvable window is not an open
        // one, even though this file's WW class is otherwise unused.
        extensionEligible = false;
      } else {
        var W = window.UPS_CONTRACT_WINDOWS;
        if (W) {
          var season = currentYearInt();
          var win = W.standardExtensionWindow(player, {
            season: season,
            contractDeadlineYmd: contractDeadlineYmdForSeason(season),
            isRookieLikeStatus: rookieLikeContractStatus,
            tagDeadlineDate: tagDeadlineDateForSeason
          });
          extensionEligible = !!win.in_window;
        }
        // no W -> fail closed, extensionEligible stays false
      }
    }

    return {
      extensionEligible: extensionEligible,
      rookieOptionEligible: !!(rookieOption && rookieOption.eligible && !rookieOption.exercised),
      restructureEligible: years >= 2 && years <= 3 && salary > 1000 && !rookieLikeContractStatus(status)
                            && restructureWindowOpenRW().open
    };
  }

  function parseRookieOptionToken(contractInfo) {
    var text = safeStr(contractInfo);
    var match = text.match(/(?:^|\|)\s*ROPT\s+([^|]+)/i);
    if (!match) return null;
    var blob = safeStr(match[1]);
    function parseK(label) {
      var m = blob.match(new RegExp("\\b" + label + "=([0-9]+(?:\\.[0-9]+)?)K\\b", "i"));
      return m ? Math.round(parseFloat(m[1]) * 1000) : 0;
    }
    var statusMatch = blob.match(/\bstatus=([a-z-]+)/i);
    var classMatch = blob.match(/\bclass=(\d{4})\b/i);
    var deadlineMatch = blob.match(/\bdeadline=(\d{4})\b/i);
    return {
      eligible: true,
      exercised: safeStr(statusMatch && statusMatch[1]).toLowerCase() === "exercised",
      classSeason: safeInt(classMatch && classMatch[1]),
      deadlineSeason: safeInt(deadlineMatch && deadlineMatch[1]),
      baseSalary: parseK("base"),
      optionYearSalary: parseK("option")
    };
  }

  function rookieOptionStateForPlayer(player) {
    if (!player) return null;
    if (player.rookieOptionEligible || player.rookie_option_eligible || player.rookieOptionExercised || player.rookie_option_exercised) {
      return {
        eligible: !!(player.rookieOptionEligible || player.rookie_option_eligible),
        exercised: !!(player.rookieOptionExercised || player.rookie_option_exercised),
        classSeason: safeInt(player.rookieOptionClassSeason || player.rookie_option_class_season),
        deadlineSeason: safeInt(player.rookieOptionDeadlineSeason || player.rookie_option_deadline_season),
        baseSalary: safeInt(player.rookieOptionBaseSalary || player.rookie_option_base_salary || player.salary),
        optionYearSalary: safeInt(player.rookieOptionYearSalary || player.rookie_option_year_salary || player.rookie_option_half_raise_salary)
      };
    }
    return parseRookieOptionToken(player.special || player.contract_info || "");
  }

  function rookieOptionActionEligible(player) {
    var option = rookieOptionStateForPlayer(player);
    if (!option || !option.eligible || option.exercised) return false;
    return safeInt(player && player.years, 0) === 1;
  }

  function buildRookieOptionInfoToken(optionState, exercised) {
    if (!optionState || !optionState.eligible) return "";
    return [
      "ROPT",
      "status=" + (exercised ? "exercised" : "eligible"),
      "class=" + String(safeInt(optionState.classSeason)),
      "deadline=" + String(safeInt(optionState.deadlineSeason)),
      "base=" + formatContractK(optionState.baseSalary),
      "option=" + formatContractK(optionState.optionYearSalary)
    ].join(" ");
  }

  function buildRookieOptionContractPayload(player) {
    var option = rookieOptionStateForPlayer(player);
    if (!option || !option.eligible) return null;
    var baseSalary = Math.max(1000, safeInt(option.baseSalary || (player && player.salary), 0));
    var optionSalary = Math.max(baseSalary, safeInt(option.optionYearSalary, baseSalary));
    var total = baseSalary + optionSalary;
    return {
      salary: baseSalary,
      contract_year: 2,
      contract_status: "R-OPT",
      contract_info: [
        "CL 2",
        "TCV " + formatContractK(total),
        "AAV " + formatContractK(Math.round(total / 2)),
        "Y1-" + formatContractK(baseSalary) + ", Y2-" + formatContractK(optionSalary),
        "GTD: " + formatContractK(total > 4000 ? Math.round(total * 0.75) : Math.max(0, total - baseSalary)),
        buildRookieOptionInfoToken(option, true)
      ].filter(Boolean).join("| ")
    };
  }

  function rosterCountEligible(player) {
    return !!(player && !player.isTaxi);
  }

  function rosterCountForPlayers(players) {
    var list = players || [];
    var count = 0;
    for (var i = 0; i < list.length; i += 1) {
      if (rosterCountEligible(list[i])) count += 1;
    }
    return count;
  }

  function irCountForPlayers(players) {
    var list = players || [];
    var count = 0;
    for (var i = 0; i < list.length; i += 1) {
      if (list[i] && list[i].isIr) count += 1;
    }
    return count;
  }

  // ── "MFL has not said" ──────────────────────────────────────────────
  // A fresh waiver / FCFS award arrives from MFL carrying a SALARY and nothing
  // else: contractStatus, contractYear and contractInfo are all blank until the
  // 1-yr WW contract is stamped (MFL's league-default salary row on this league
  // is itself empty, so the award writes exactly one field). Such a row reaches
  // `years <= 0` only because contractYear is blank — that is NOT the same thing
  // as an expired contract, which is a state MFL actually asserts. Rendering it
  // as "Expired" invents a claim MFL never made, exactly as fabricating a
  // 2yr/$2,000 rookie deal out of the same silence did (Brashard Smith 17049,
  // Keith 2026-08-08).
  //
  // MIRROR of site/rosters/v2/front_office.js contractUnknownForPlayer — these
  // two desktop surfaces consume the same /roster-workbench payload and must
  // not disagree about what MFL said. The worker sends `contract_unknown`
  // authoritatively; the local test below is only the stale-payload fallback,
  // and it matches the worker's rule AND finalizeWaiverContracts' blank-only
  // write guard (all three of status / year / info empty).
  //
  // The worker's flag is authoritative and is checked FIRST, because only the
  // worker can see the raw contractYear string: MFL's "" (has not said) and "0"
  // (said the contract is expired) both arrive here already parsed to 0. So the
  // fallback below is deliberately the lossy one — on a stale payload it can
  // call a cy="0" row pending. That is the safe direction: "pending" withholds
  // a claim, where "Expired" would assert one MFL never made, and it corrects
  // itself the moment a current worker payload lands.
  function contractUnknownForPlayer(player) {
    if (!player) return false;
    if (player.contractUnknown === true) return true;
    if (player.contractUnknown === false) return false;
    var t = safeStr(player.type);
    var s = safeStr(player.special);
    return safeInt(player.years, 0) <= 0 &&
           (!t || t === "-") &&
           (!s || s === "-");
  }

  function currentCapHit(salary, years, isTaxi, isIr, contractUnknown) {
    var amt = safeInt(salary, 0);
    var y = Math.max(0, safeInt(years, 0));
    if (isTaxi) return 0;
    // An undescribed contract is UNKNOWN, not expired. The player is rostered
    // and MFL recorded a real salary for him, and MFL's own cap math is
    // Σ roster salaries + adjustments, so he must still count — otherwise the
    // cap silently understates by the award amount. (Mirrors the worker's and
    // FO v2's currentCapHit.)
    if (y <= 0 && !contractUnknown) return 0;
    if (isIr) return Math.round(amt * 0.5);
    return amt;
  }

  function currentCapHitForPlayer(player) {
    if (!player) return 0;
    return currentCapHit(
      player.salary, player.years, player.isTaxi, player.isIr,
      contractUnknownForPlayer(player)
    );
  }

  function playerCountsTowardCurrentAllocation(player) {
    return currentCapHitForPlayer(player) > 0;
  }

  function displayedSalaryForPlan(player, offset) {
    var idx = safeInt(offset, 0);
    var proj = projectSalaryByYear(player, Math.max(3, idx + 1));
    if (!proj.length || idx < 0 || idx >= proj.length) return 0;
    return safeInt(proj[idx], 0);
  }

  function calculateCapSpace(capTotal, salaryAdjustmentTotal) {
    var cap = safeInt(state.salaryCapAmount, 0);
    if (cap <= 0) return null;
    return cap - (safeInt(capTotal, 0) + safeInt(salaryAdjustmentTotal, 0));
  }

  // Effective Cap Room: the room above minus confirmed charges MFL doesn't have yet (worker/src/cap_measures.js). null = the
  // charges couldn't be read. A team with nothing to say has no capCharges, and its one figure is unchanged.
  function effectiveCapSpace(team, mflSpace) {
    var c = team && team.summary && team.summary.capCharges;
    if (!c || mflSpace == null) return mflSpace;
    return c.ok ? mflSpace - safeInt(c.confirmed_total, 0) : null;
  }
  function confirmedCharges(team) { var c = team && team.summary && team.summary.capCharges; return c ? safeInt(c.confirmed_total, 0) : 0; }
  // The cell under "cap space": one figure, or the named figures and what is on hold or not verified.
  function capSpaceLinesHtml(team, mflSpace) {
    var c = team && team.summary && team.summary.capCharges;
    if (!c) return "";
    var eff = effectiveCapSpace(team, mflSpace);
    return '<div class="rwb-cap-adj-desc" style="white-space:normal;">' +
      (eff === mflSpace ? [] : ["MFL Cap Room: " + (mflSpace == null ? "—" : money(mflSpace))]).concat(asArray(c.notes)).map(escapeHtml).join("<br>") + "</div>";
  }

  function normalizePlayerName(name) {
    var raw = safeStr(name);
    if (!raw) return "Unknown Player";
    if (raw.indexOf(",") === -1) return raw;
    var parts = raw.split(",");
    var last = safeStr(parts[0]);
    var first = safeStr(parts.slice(1).join(" "));
    if (!first) return raw;
    return first + " " + last;
  }

  function parseBool(v, fallback) {
    if (typeof v === "boolean") return v;
    var s = safeStr(v).toLowerCase();
    if (!s) return !!fallback;
    if (s === "1" || s === "true" || s === "yes" || s === "on") return true;
    if (s === "0" || s === "false" || s === "no" || s === "off") return false;
    return !!fallback;
  }

  function normalizeStatus(s) {
    var raw = safeStr(s).toUpperCase();
    if (!raw) return "ROSTER";
    if (raw === "TS" || raw.indexOf("TAXI") !== -1) return "TAXI_SQUAD";
    if (raw === "IR" || raw.indexOf("INJURED") !== -1) return "INJURED_RESERVE";
    return raw;
  }

  function getCookieString() {
    try {
      return safeStr(document.cookie || "");
    } catch (e) {
      return "";
    }
  }

  function getFranchiseIdFromCookies(leagueId, year) {
    var lid = safeStr(leagueId).replace(/\D/g, "");
    if (!lid) return "";
    var yy = safeStr(year).replace(/\D/g, "");
    var raw = getCookieString();
    if (!raw) return "";

    var re = /(?:^|;\s*)MFLPlayerPopup_(\d{4})_(\d+)_(\d{1,4})=/g;
    var match;
    var hits = [];
    while ((match = re.exec(raw))) {
      var hitLeague = safeStr(match[2]).replace(/\D/g, "");
      var hitFranchise = pad4(match[3]);
      if (!hitLeague || hitLeague !== lid) continue;
      if (!hitFranchise || hitFranchise === "0000") continue;
      hits.push({ year: safeStr(match[1]), franchiseId: hitFranchise });
    }
    if (!hits.length) return "";

    if (yy) {
      for (var i = 0; i < hits.length; i += 1) {
        if (hits[i].year === yy) return hits[i].franchiseId;
      }
    }

    hits.sort(function (a, b) {
      return safeInt(b.year, 0) - safeInt(a.year, 0);
    });
    return hits[0].franchiseId;
  }

  // RULING (2026-09-29, Ext1/Ext2 classification investigation, Keith): "the Trade War Room
  // loaded-contract calculation must align with Front Office... Implement the approved
  // canon interpretation consistently on both surfaces and the worker's enforcement path...
  // Do not make Trade War Room display one count while Front Office displays another." This
  // used to be a plain suffix check on `type` alone (does the raw contractStatus string end
  // in -FL/-BL?) -- correct on every one of the league's live contracts today, per the
  // 2026-09-29 investigation, but not GUARANTEED to stay correct, since it never verified
  // the actual per-year schedule the way the Trade War Room's gate does. It now delegates to
  // the shared, schedule-verifying classifier
  // (../shared/loaded_contract_classification.js, a faithful port of the worker's own
  // worker/src/contract_classification.js -- see tests/loaded_contract_classification_parity
  // .test.mjs) so the two surfaces can never again silently disagree.
  // TRI-STATE, not boolean (2026-09-29 review, Keith): true = definitely loaded, false =
  // definitely not, null = CANNOT BE DETERMINED -- either the shared classifier script never
  // loaded, or this specific contract's own data is unresolved (the same `resolved: false`
  // case the worker's own gate fails closed on). Never silently collapsed to a naive
  // suffix-only guess: "a missing classifier should display an honest unavailable state, not
  // a potentially different count." Every caller that tallies a count from this MUST check
  // for null explicitly (see loadedContractTally below) rather than treating it as falsy.
  function isLoadedContractStatus(type, contractInfo) {
    var classifier = (typeof window !== "undefined") && window.UPS_LOADED_CONTRACT_CLASSIFICATION;
    if (!classifier || typeof classifier.resolveLoadedStatus !== "function") {
      return null; // classifier script never loaded -- honest unavailable, not a guess
    }
    var r = classifier.resolveLoadedStatus(type, contractInfo);
    if (!r || !r.resolved) return null; // this contract's own data can't be classified
    return r.loaded !== "";
  }

  // Bucket priority: TAG first (structurally can never be loaded -- canon: a 1-year deal
  // can't be loaded -- so checking it first is always safe, classifier or no classifier).
  // LOADED (including its own "unavailable" outcome) is checked BEFORE "rookie" (2026-09-29
  // review, Keith: checking rookie first "can hide a genuinely loaded Rookie-Ext2 or
  // restructured Rookie-Ext1" -- a Rookie-family status containing "rookie" would have
  // matched the old rookie check and never reached the loaded check at all). "unavailable" is
  // its own bucket, distinct from "other", so the UI can render it honestly instead of
  // silently defaulting to a veteran/other pill.
  function contractBucket(type, contractInfo) {
    var t = normType(type);
    if (!t) return "other";
    if (t === "tag" || t.indexOf("tag") !== -1) return "tag";
    var loaded = isLoadedContractStatus(type, contractInfo);
    if (loaded === null) return "unavailable";
    if (loaded) return "loaded";
    if (t.indexOf("rookie") !== -1) return "rookie";
    return "other";
  }

  function typeTone(type, contractInfo) {
    var bucket = contractBucket(type, contractInfo);
    if (bucket === "tag") return "is-tag";
    if (bucket === "unavailable") return "is-unavailable";
    if (bucket === "rookie") return "is-rookie";
    if (bucket === "loaded") return "is-loaded";
    return "is-veteran";
  }

  // Tri-state, same as isLoadedContractStatus -- true/false/null. Calls the classifier
  // directly rather than going through contractBucket's tag/rookie precedence, since this is
  // the safety-relevant question ("does this count toward the 5") and must never be gated
  // behind an unrelated display-bucket decision.
  function isLoadedContractPlayer(player) {
    return isLoadedContractStatus(player && player.type, player && player.special);
  }

  function activeRosterCountForPlayers(players) {
    var list = Array.isArray(players) ? players : [];
    var count = 0;
    for (var i = 0; i < list.length; i += 1) {
      if (!list[i] || list[i].isTaxi || list[i].isIr) continue;
      count += 1;
    }
    return count;
  }

  // THE ONE place a loaded count is tallied from a player list. Returns how many are
  // DEFINITELY loaded and, separately, how many could NOT be determined (classifier
  // unavailable, or that contract's own data unresolved) -- every caller that displays a
  // loaded count must check `unavailable` and show an honest "can't tell right now" state
  // instead of a number when it's nonzero, never silently treat those players as flat.
  function loadedContractTally(players) {
    var list = Array.isArray(players) ? players : [];
    var loaded = 0, unavailable = 0;
    for (var i = 0; i < list.length; i += 1) {
      var v = isLoadedContractPlayer(list[i]);
      if (v === null) unavailable += 1;
      else if (v) loaded += 1;
    }
    return { loaded: loaded, unavailable: unavailable };
  }

  function contractLimitSummaryForPlayers(players) {
    var list = Array.isArray(players) ? players : [];
    var threeYearNonRookie = 0;
    for (var i = 0; i < list.length; i += 1) {
      var player = list[i];
      if (!player) continue;
      if (safeInt(player.years, 0) === 3 && contractBucket(player.type, player.special) !== "rookie") {
        threeYearNonRookie += 1;
      }
    }
    var tally = loadedContractTally(list);
    return {
      threeYearNonRookie: threeYearNonRookie,
      loaded: tally.loaded,
      loadedUnavailable: tally.unavailable
    };
  }

  function attentionFilterEnabledForView() {
    return state.view === "roster" || (state.view === "contract" && !capPlanSummaryViewActive());
  }

  function contractActionFilterEnabledForView() {
    return state.view !== "bye" && state.view !== "points" && state.view !== "tag" && !capPlanSummaryViewActive();
  }

  function memorialDayForYear(year) {
    var y = safeInt(year, 0);
    if (!y) return null;
    var d = new Date(y, 4, 31, 12, 0, 0, 0);
    var day = d.getDay();
    var offset = (day + 6) % 7;
    d.setDate(d.getDate() - offset);
    return isNaN(d.getTime()) ? null : d;
  }

  function tagDeadlineDateForSeason(season) {
    var memorial = memorialDayForYear(season);
    if (!memorial) return null;
    var deadline = new Date(memorial.getTime());
    deadline.setDate(deadline.getDate() - 4);
    return deadline;
  }

  function defaultTagDisplayYear() {
    var current = currentYearInt();
    var deadline = endOfDay(tagDeadlineDateForSeason(current));
    var now = new Date();
    if (deadline && now.getTime() <= deadline.getTime()) return String(current);
    return String(current + 1);
  }

  function tagDisplayYearOptions() {
    var current = currentYearInt();
    return [
      { value: String(current), label: String(current) },
      { value: String(current + 1), label: String(current + 1) }
    ];
  }

  function normalizedSelectedTeamId() {
    return safeStr(state.selectedTeamId) === ALL_TEAMS_VALUE ? ALL_TEAMS_VALUE : pad4(state.selectedTeamId);
  }

  function orderedTeamsForDropdown() {
    var viewerTeamId = pad4(state.viewerFranchiseId || (state.ctx && state.ctx.franchiseId));
    var teams = state.teams.slice();
    teams.sort(function (a, b) {
      var aId = pad4(a && a.id);
      var bId = pad4(b && b.id);
      if (viewerTeamId) {
        if (aId === viewerTeamId && bId !== viewerTeamId) return -1;
        if (bId === viewerTeamId && aId !== viewerTeamId) return 1;
      }
      return compareText(a && a.name, b && b.name);
    });
    return teams;
  }

  function tagDisplaySeason() {
    var selected = safeStr(state.tagDisplayYear);
    var options = tagDisplayYearOptions().map(function (row) { return safeStr(row.value); });
    if (options.indexOf(selected) !== -1) return selected;
    state.tagDisplayYear = defaultTagDisplayYear();
    return state.tagDisplayYear;
  }

  function playerContractActionFlags(player) {
    var canManage = canManageRosterPlayer(player);
    var eligibility = rosterContractEligibility(player);
    return {
      rookie_option: canManage && rookieOptionActionEligible(player),
      extension: canManage && playerExtensionOptions(player).length > 0,
      restructure: canManage && !!eligibility.restructureEligible,
      untag: safeStr(player && player.type).toUpperCase() === "TAG" && (canManage || canManageTagForTeam(player && player.fid))
    };
  }

  function playerMatchesContractActionFilter(player, filterValue) {
    var selected = normContractActionFilter(filterValue);
    if (!selected) return true;
    return !!playerContractActionFlags(player)[selected];
  }

  function buildRosterGroupSalarySummaryMap() {
    var out = Object.create(null);
    var allGroups = Object.create(null);
    for (var t = 0; t < state.teams.length; t += 1) {
      var allPlayers = state.teams[t] && state.teams[t].players ? state.teams[t].players : [];
      for (var p = 0; p < allPlayers.length; p += 1) {
        var playerGroup = safeStr(allPlayers[p] && allPlayers[p].positionGroup).toUpperCase() || "OTHER";
        allGroups[playerGroup] = true;
      }
    }

    var groupKeys = Object.keys(allGroups);
    for (var g = 0; g < groupKeys.length; g += 1) {
      var groupKey = groupKeys[g];
      var leaderboard = [];
      for (var i = 0; i < state.teams.length; i += 1) {
        var team = state.teams[i] || {};
        var filtered = filteredPlayersForTeam(team);
        var salaryTotal = 0;
        var count = 0;
        for (var j = 0; j < filtered.length; j += 1) {
          var player = filtered[j];
          if ((safeStr(player && player.positionGroup).toUpperCase() || "OTHER") !== groupKey) continue;
          if (playerCountsTowardCurrentAllocation(player)) {
            salaryTotal += currentCapHitForPlayer(player);
          }
          count += 1;
        }
        leaderboard.push({
          teamId: pad4(team.id),
          name: safeStr(team.name),
          count: count,
          salaryTotal: salaryTotal
        });
      }
      leaderboard.sort(function (a, b) {
        var salaryDelta = safeInt(b.salaryTotal, 0) - safeInt(a.salaryTotal, 0);
        if (salaryDelta !== 0) return salaryDelta;
        var countDelta = safeInt(b.count, 0) - safeInt(a.count, 0);
        if (countDelta !== 0) return countDelta;
        return compareText(a.name, b.name);
      });
      for (var r = 0; r < leaderboard.length; r += 1) {
        var item = leaderboard[r];
        var teamId = pad4(item.teamId);
        if (!out[teamId]) out[teamId] = Object.create(null);
        out[teamId][groupKey] = {
          count: safeInt(item.count, 0),
          salaryTotal: safeInt(item.salaryTotal, 0),
          salaryRank: r + 1,
          leagueTeams: leaderboard.length
        };
      }
    }

    return out;
  }

  function contractPreviewKey(player) {
    return pad4(player && player.fid) + ":" + safeStr(player && player.id);
  }

  function extensionPreviewYears(player) {
    if (!playerExtensionOptions(player).length) return 0;
    return safeInt(state.contractPreview[contractPreviewKey(player)], 0);
  }

  // Drop preview state — parallel to contractPreview, keyed by
  // "fid:pid". When set, the Cap Plan row for that player shows
  // post-drop values: pre-auction → penalty in current year, future
  // years $0; in-season → current year $0, penalty in next year,
  // future years $0. Toggled by the "Drop" button in the Preview
  // column; persists alongside contractPreview.
  function dropPreviewKey(player) {
    return pad4(player && player.fid) + ":" + safeStr(player && player.id);
  }
  function dropPreviewActive(player) {
    return !!state.dropPreview[dropPreviewKey(player)];
  }
  // Cap-penalty drop mode for `season`:
  //   "pre_auction" — penalty hits CURRENT year (offseason drop)
  //   "in_season"   — penalty hits NEXT year (post-Auction drop)
  // Mirrors the Aug 1 cutoff used by isTagCutPreAuctionAssumption.
  function dropMode(season, now) {
    var yr = safeInt(season, 0);
    if (yr <= 0) return "pre_auction";
    var n = now instanceof Date ? now : new Date();
    if (n.getFullYear() < yr) return "pre_auction";
    if (n.getFullYear() > yr) return "in_season";
    return n < new Date(yr, 7, 1) ? "pre_auction" : "in_season";
  }

  function normalizeExtensionTermValue(term) {
    var raw = safeStr(term).toUpperCase();
    if (raw === "2" || raw.indexOf("2YR") === 0) return 2;
    if (raw === "1" || raw.indexOf("1YR") === 0) return 1;
    return 0;
  }

  function normalizeExtensionLoadedIndicator(indicator) {
    var raw = safeStr(indicator).toUpperCase();
    if (!raw || raw === "NONE") return "NONE";
    if (raw === "FL") return "FL";
    if (raw === "BL") return "BL";
    return raw;
  }

  // Auto-derive the FL/BL contractStatus suffix for a 2-year extension
  // (canon §C4.3). Per Keith 2026-05-15:
  //   "1-year extension: FL/BL NOT allowed."
  //   "2-year extension: -FL when Y1 > Y2; -BL when Y1 < Y2; flat = no suffix."
  // Y1 / Y2 here are the EXTENSION YEARS (the last two slots in the
  // full contract year-salary array), not the leading currently-
  // remaining year. Owners don't set the suffix manually — derive it
  // from the per-year salaries at submit time.
  function deriveExtensionLoadingSuffix(yearsToAdd, yearSalariesByIndex, contractLength) {
    if (safeInt(yearsToAdd, 0) !== 2) return "";
    var len = Math.max(0, safeInt(contractLength, 0));
    if (len < 2) return "";
    var y2nd = safeInt(yearSalariesByIndex && yearSalariesByIndex[len - 1], 0);
    var yLast = safeInt(yearSalariesByIndex && yearSalariesByIndex[len], 0);
    if (y2nd <= 0 || yLast <= 0) return "";
    if (y2nd > yLast) return "-FL";
    if (y2nd < yLast) return "-BL";
    return "";
  }

  function applyExtensionLoadingSuffix(contractStatus, suffix) {
    var status = safeStr(contractStatus).toUpperCase();
    if (!status) return contractStatus;
    if (status.indexOf("-FL") !== -1 || status.indexOf("-BL") !== -1) return status;
    if (status !== "EXT2") return status;
    var clean = safeStr(suffix).toUpperCase();
    if (clean !== "-FL" && clean !== "-BL") return status;
    return status + clean;
  }

  function extensionOptionKey(row) {
    var explicit = safeStr(row && (row.optionKey || row.option_key));
    if (explicit) return explicit;
    var years = safeInt(row && row.yearsToAdd, 0);
    if (years !== 1 && years !== 2) {
      years = normalizeExtensionTermValue(row && (row.extension_term || row.extensionTerm || row.term));
    }
    var loaded = normalizeExtensionLoadedIndicator(row && (row.loadedIndicator || row.loaded_indicator));
    var status = safeStr(
      row && (row.contractStatus || row.new_contract_status || row.contract_status)
    ).toUpperCase();
    var info = safeStr(
      row && (row.contractInfo || row.preview_contract_info_string || row.contract_info)
    );
    return [String(years || 0), loaded || "NONE", status, info].join("|");
  }

  function extensionActionLabel(option) {
    if (!option) return "Extend";
    var label = "Extend " + (safeInt(option.yearsToAdd, 0) === 2 ? "2Y" : "1Y");
    if (safeStr(option.loadedIndicator) !== "NONE") label += " " + safeStr(option.loadedIndicator);
    return label;
  }

  function extensionOptionSummary(option) {
    var parts = [];
    var contractLength = safeInt(option && option.contractLength, 0);
    var yearsToAdd = safeInt(option && option.yearsToAdd, 0);
    if (contractLength > 0) {
      parts.push(String(contractLength) + " years");
    }
    if (safeInt(option && option.futureAav, 0) > 0) {
      // "Future AAV" only makes sense when the player has a current year to
      // contrast against (contractLength > yearsToAdd, Montgomery case).
      // Expired rookies signing a fresh contract (contractLength === yearsToAdd)
      // get a single flat AAV with no "future" framing.
      var aavLabel = (contractLength > yearsToAdd && yearsToAdd > 0) ? "Future AAV " : "AAV ";
      parts.push(aavLabel + money(option.futureAav));
    }
    if (safeInt(option && option.tcv, 0) > 0) {
      parts.push("TCV " + money(option.tcv));
    }
    if (safeStr(option && option.loadedIndicator) === "FL") parts.push("Front-loaded");
    if (safeStr(option && option.loadedIndicator) === "BL") parts.push("Back-loaded");
    return parts.join(" | ");
  }

  function inlineContractInfoText(contractInfo) {
    return safeStr(contractInfo).replace(/\s*\|\s*/g, " | ");
  }

  function extensionSalaryToSendFromPreview(contractInfo, contractLength, fallbackFutureAav, fallbackCurrentAav) {
    // MFL `salary` = the CURRENT-year salary = the Y1 token (the preview schedule
    // is 1-indexed from the season being played now). Reading yearValues[
    // contractLength] shipped the LAST/extension-year salary (Hurts: 52K instead
    // of the live 67K). Prefer Y1; fall back to the current-year AAV, then future.
    // NEVER anchor to player.salary. (contractLength kept for signature stability.)
    var yearValues = parseContractYearValues(contractInfo);
    if (yearValues[1] > 0) return safeInt(yearValues[1], 0);
    var current = safeInt(fallbackCurrentAav, 0);
    if (current > 0) return current;
    return Math.max(0, safeInt(fallbackFutureAav, 0));
  }

  function normalizeExtensionPreviewRow(row) {
    var yearsToAdd = safeInt(row && row.yearsToAdd, 0);
    if (yearsToAdd !== 1 && yearsToAdd !== 2) {
      yearsToAdd = normalizeExtensionTermValue(row && (row.extension_term || row.extensionTerm || row.term));
    }
    var contractLength = safeInt(
      row && (
        row.contractLength != null
          ? row.contractLength
          : (row.new_contract_length != null
              ? row.new_contract_length
              : (row.contract_year != null ? row.contract_year : row.contractYear))
      ),
      0
    );
    var contractInfo = safeStr(
      row && (row.contractInfo || row.preview_contract_info_string || row.contract_info)
    );
    var contractStatus = safeStr(
      row && (row.contractStatus || row.new_contract_status || row.contract_status)
    ).toUpperCase();
    var currentAav = safeInt(
      row && (
        row.currentAav != null
          ? row.currentAav
          : (row.new_aav_current != null ? row.new_aav_current : (row.newAavCurrent != null ? row.newAavCurrent : row.current_salary))
      ),
      0
    );
    var futureAav = safeInt(
      row && (
        row.futureAav != null
          ? row.futureAav
          : (row.new_aav_future != null ? row.new_aav_future : (row.newAavFuture != null ? row.newAavFuture : row.salary))
      ),
      0
    );
    var tcv = safeInt(
      row && (row.tcv != null ? row.tcv : (row.new_TCV != null ? row.new_TCV : row.newTcv)),
      0
    );
    var loadedIndicator = normalizeExtensionLoadedIndicator(
      row && (row.loadedIndicator || row.loaded_indicator)
    );
    var salaryToSend = extensionSalaryToSendFromPreview(contractInfo, contractLength, futureAav, currentAav);

    if (!yearsToAdd || contractLength <= 0 || !contractInfo || !contractStatus || salaryToSend <= 0) {
      return null;
    }

    return {
      optionKey: extensionOptionKey(row),
      yearsToAdd: yearsToAdd,
      loadedIndicator: loadedIndicator,
      contractLength: contractLength,
      contractStatus: contractStatus,
      contractInfo: contractInfo,
      currentAav: currentAav,
      futureAav: futureAav,
      tcv: tcv,
      salaryToSend: salaryToSend
    };
  }

  function normalizeExtensionPreviewRows(rows) {
    var out = [];
    var seen = Object.create(null);
    var list = asArray(rows);
    for (var i = 0; i < list.length; i += 1) {
      var option = normalizeExtensionPreviewRow(list[i]);
      if (!option || seen[option.optionKey]) continue;
      seen[option.optionKey] = true;
      out.push(option);
    }
    out.sort(function (a, b) {
      var delta = safeInt(a && a.yearsToAdd, 0) - safeInt(b && b.yearsToAdd, 0);
      if (delta === 0) delta = safeStr(a && a.loadedIndicator).localeCompare(safeStr(b && b.loadedIndicator));
      if (delta === 0) delta = safeInt(a && a.contractLength, 0) - safeInt(b && b.contractLength, 0);
      return delta;
    });
    return out;
  }

  function parseExtensionHistoryTokens(contractInfo) {
    var info = safeStr(contractInfo);
    if (!info) return [];
    var match = info.match(/(?:^|\|)\s*Ext:\s*([^|]+)/i);
    if (!match || !safeStr(match[1])) return [];
    return safeStr(match[1])
      .split(/[,/;&]|\band\b/i)
      .map(function (token) { return safeStr(token); })
      .filter(Boolean);
  }

  function normalizeIdentityToken(token) {
    // Normalize a franchise identity token (team name / abbrev / Ext:
    // list entry) to a comparable slug.
    //
    // Historical behavior stripped EVERYTHING non-[a-z0-9], which works
    // for ASCII team names ("C-Town" → "ctown") but silently erased
    // emoji-only branding. HammerTime's abbrev is literally "🔨 ⏰" and
    // players they extend end up with `Ext: 🔨 ⏰` in MFL's contractInfo.
    // Stripping to empty meant every emoji-ext lookup hit the early
    // `if (!normalized) return false` and the extension-block rule
    // silently leaked — letting an already-extended player show an
    // extension button on the current owner's roster (RULE-EXT-003
    // violation, reported 2026-04-22 on CJ Stroud under HammerTime).
    //
    // Fix: keep [a-z0-9] AND every non-ASCII codepoint (emojis are in
    // the supplementary plane and show up as surrogate pairs — preserve
    // both halves so the emoji survives intact). Whitespace, hyphens,
    // slashes etc. still get stripped so "C-Town" → "ctown" still
    // collapses correctly.
    var s = safeStr(token).toLowerCase();
    var out = "";
    for (var i = 0; i < s.length; i += 1) {
      var c = s.charCodeAt(i);
      if (c <= 0x7F) {
        // ASCII: keep only letters (lowercased) and digits.
        if ((c >= 0x30 && c <= 0x39) || (c >= 0x61 && c <= 0x7A)) {
          out += s.charAt(i);
        }
        // else: ASCII whitespace / punctuation → drop
      } else {
        // Non-ASCII: preserve (covers emojis, accented letters, CJK, etc).
        out += s.charAt(i);
      }
    }
    return out;
  }

  function teamIdentityTokenMap(team) {
    var map = Object.create(null);

    function add(raw) {
      var text = safeStr(raw);
      if (!text) return;
      var normalized = normalizeIdentityToken(text);
      if (normalized) map[normalized] = true;
      var parts = text.split(/[\s/,&().-]+/);
      for (var i = 0; i < parts.length; i += 1) {
        var token = normalizeIdentityToken(parts[i]);
        if (!token) continue;
        map[token] = true;
        if (token.length >= 5 && /ers$/.test(token)) {
          map[token.slice(0, -3)] = true;
        }
        if (token.length >= 5 && /s$/.test(token)) {
          map[token.slice(0, -1)] = true;
        }
      }
    }

    add(team && team.name);
    add(team && team.abbrev);
    return map;
  }

  function lastExtensionIdentityToken(contractInfo) {
    var tokens = parseExtensionHistoryTokens(contractInfo);
    if (!tokens.length) return "";
    return normalizeIdentityToken(tokens[tokens.length - 1]);
  }

  function identityTokenMatchesTeam(token, team) {
    var normalized = normalizeIdentityToken(token);
    if (!normalized) return false;
    var identity = teamIdentityTokenMap(team);
    if (identity[normalized]) return true;
    var keys = Object.keys(identity);
    for (var i = 0; i < keys.length; i += 1) {
      var key = keys[i];
      if (!key) continue;
      if (normalized.length >= 4 && key.indexOf(normalized) === 0) return true;
      if (key.length >= 4 && normalized.indexOf(key) === 0) return true;
    }
    return false;
  }

  function extensionBlockedByCurrentOwner(player) {
    if (!player) return false;
    var team = findTeamById(player.fid);
    if (!team) return false;
    var playerToken = lastExtensionIdentityToken(player.special || player.contract_info || "");
    if (identityTokenMatchesTeam(playerToken, team)) return true;
    return false;
  }

  function extensionBlockedByHistory(player) {
    // RULE-EXT-003 clarified 2026-04-18: a player can be extended by multiple
    // DIFFERENT teams over their career — only the SAME team can't extend
    // twice. Prior behavior here blocked extension for any player with ANY
    // history, which was too restrictive (blocked Josh Downs on LH from being
    // extended even though Gride did the prior extension). Block only when
    // the CURRENT owning team is already in the history — which is what
    // extensionBlockedByCurrentOwner checks. So this always returns false.
    return false;
  }

  function extensionBlockedReason(player) {
    if (!extensionBlockedByCurrentOwner(player)) return "";
    var team = findTeamById(player && player.fid);
    return safeStr(team && team.name || player && player.teamName || "This franchise") + " has already extended this player. A player can't be extended twice by the same team.";
  }

  function extensionOwnerTokenForTeam(team, player) {
    var abbrev = safeStr(team && team.abbrev).trim();
    if (abbrev) return abbrev;
    var teamName = safeStr(team && team.name || player && player.teamName || "").trim();
    if (!teamName) return "";
    return teamName.split(/\s+/)[0];
  }

  function synthesizeExtensionOption(player, yearsToAdd, loadingChoice) {
    if (!player) return null;
    var years = safeInt(yearsToAdd, 0);
    if (years !== 1 && years !== 2) return null;
    // Loading choice (canon §C4.3): 1yr extensions are always flat (canon
    // forbids FL/BL on 1yr). 2yr extensions allow Flat / Front-load /
    // Back-load. Canonical FL/BL split = 20%/80% per the LaPorta worked
    // example (Y1-$10K / Y2-$40K with $50K TCV).
    var loading = safeStr(loadingChoice).toUpperCase();
    if (loading !== "FL" && loading !== "BL") loading = "NONE";
    if (years === 1) loading = "NONE";

    var currentYears = Math.max(0, safeInt(player && player.years, 0));
    var currentSalary = Math.max(1000, roundToK(safeInt(player && player.salary, 0)));
    var futureSalary = projectedExtensionSalary(player, years);
    if (futureSalary <= 0) return null;

    var totalLength = currentYears + years;
    if (totalLength <= 0) return null;

    var info = safeStr(player && player.special);
    var existingOwners = parseExtensionHistoryTokens(info);
    var team = findTeamById(player && player.fid);
    var ownerToken = extensionOwnerTokenForTeam(team, player);
    var ownerNorm = normalizeIdentityToken(ownerToken);
    if (ownerToken && ownerNorm) {
      var hasOwner = false;
      for (var i = 0; i < existingOwners.length; i += 1) {
        if (normalizeIdentityToken(existingOwners[i]) === ownerNorm) {
          hasOwner = true;
          break;
        }
      }
      if (!hasOwner) existingOwners.push(ownerToken);
    }

    // Distribute the extension-years salary based on loading.
    // FL: first ext year = 80%, second ext year = 20% of extension TCV.
    // BL: first ext year = 20%, second ext year = 80%.
    // Flat: both = futureSalary (i.e., 50%/50% of extension TCV).
    // Always rounded to $1K. Canon §C4.3 + LaPorta example (2026-05-15).
    var extensionTotal = futureSalary * years;
    var extYearSalaries = [];
    if (years === 2 && loading === "FL") {
      var fl1 = Math.max(1000, roundToK(Math.round(extensionTotal * 0.8)));
      extYearSalaries = [fl1, extensionTotal - fl1];
    } else if (years === 2 && loading === "BL") {
      var bl1 = Math.max(1000, roundToK(Math.round(extensionTotal * 0.2)));
      extYearSalaries = [bl1, extensionTotal - bl1];
    } else {
      for (var ey = 0; ey < years; ey += 1) extYearSalaries.push(futureSalary);
    }

    var yearParts = [];
    for (var idx = 1; idx <= totalLength; idx += 1) {
      var yearSalary = idx <= currentYears
        ? currentSalary
        : extYearSalaries[idx - currentYears - 1];
      yearParts.push("Y" + idx + "-" + formatContractK(yearSalary));
    }
    var tcv = currentSalary * currentYears + extensionTotal;
    var gtd = tcv > 4000 ? Math.round(tcv * 0.75) : Math.max(0, tcv - currentSalary);
    var aavDisplay = formatContractK(currentSalary) + ", " + formatContractK(futureSalary);
    var contractStatusBase = "EXT" + years;
    var contractStatusWithSuffix = loading === "FL"
      ? contractStatusBase + "-FL"
      : (loading === "BL" ? contractStatusBase + "-BL" : contractStatusBase);
    var contractInfo =
      "CL " + totalLength +
      "|TCV " + formatContractK(tcv) +
      "|AAV " + aavDisplay +
      "|" + yearParts.join(", ") +
      "|GTD: " + formatContractK(gtd);
    if (existingOwners.length) contractInfo += "|Ext: " + existingOwners.join(", ");
    // Salary-to-send is the FIRST extension year's salary — that's
    // what MFL's import wants as the Y1 of the new contract's
    // extension portion. For Flat both ext years are equal; for FL
    // it's the higher value; for BL it's the lower.
    var salaryToSend = extYearSalaries[0] || futureSalary;

    return {
      optionKey: [String(years), loading, contractStatusWithSuffix, contractInfo].join("|"),
      yearsToAdd: years,
      loadedIndicator: loading,
      contractLength: totalLength,
      contractStatus: contractStatusWithSuffix,
      contractInfo: contractInfo,
      currentAav: currentSalary,
      futureAav: futureSalary,
      tcv: tcv,
      salaryToSend: salaryToSend,
      synthesized: true
    };
  }

  function synthesizedExtensionOptionsForPlayer(player) {
    if (!player) return [];
    var contractEligibility = rosterContractEligibility(player);
    if (!contractEligibility.extensionEligible || extensionBlockedByCurrentOwner(player) || extensionBlockedByHistory(player)) return [];
    var out = [];
    // 1yr extension — always flat per canon §C4.3 (FL/BL not allowed).
    var opt1 = synthesizeExtensionOption(player, 1, "NONE");
    if (opt1) out.push(opt1);
    // 2yr extension — three variants per canon §C4.3: Flat, Front-load
    // (Y1 > Y2), Back-load (Y1 < Y2). Owner picks at submit time.
    var opt2Flat = synthesizeExtensionOption(player, 2, "NONE");
    if (opt2Flat) out.push(opt2Flat);
    var opt2FL = synthesizeExtensionOption(player, 2, "FL");
    if (opt2FL) out.push(opt2FL);
    var opt2BL = synthesizeExtensionOption(player, 2, "BL");
    if (opt2BL) out.push(opt2BL);
    return out;
  }

  function playerExtensionOptions(player) {
    if (!player || extensionBlockedByCurrentOwner(player) || extensionBlockedByHistory(player)) return [];
    var previews = player.extensionPreviews ? player.extensionPreviews : [];
    // Staleness check: the precomputed previews JSON is derived from a
    // snapshot of rosters_current. If the live player.aav has been corrected
    // in MFL (via /admin/import-salaries or a manual commish edit) AFTER the
    // JSON was last regenerated, the preview's currentAav will disagree with
    // the live one and every downstream number (future AAV, TCV, GTD) will
    // be wrong. Detect that and fall through to client-side synthesis, which
    // re-derives from live player.salary/aav using the extension-rate table.
    var livePlayerAav = safeInt(player.aav, 0);
    var previewsAreStale = previews.length > 0 && livePlayerAav > 0 && previews.some(function (opt) {
      var optCurrentAav = safeInt(opt && opt.currentAav, 0);
      return optCurrentAav > 0 && optCurrentAav !== livePlayerAav;
    });
    var base = (previews.length && !previewsAreStale) ? previews : synthesizedExtensionOptionsForPlayer(player);
    if (!base.length) return base;

    // Strip non-ASCII from any Ext: segment so MFL's confirmation dialog
    // doesn't mangle emojis (HammerTime 🔨 ⏰ → ð¨ â°).
    function cleanExtSegment(info) {
      return info.replace(/(Ext:\s*)([^|]*)/i, function (_m, pfx, body) {
        var cleaned = String(body).replace(/[^\x20-\x7E]/g, "");
        cleaned = cleaned.replace(/\s{2,}/g, " ").replace(/^[,\s]+|[,\s]+$/g, "");
        return pfx + cleaned;
      });
    }

    var yearsRemaining = safeInt(player.years, 0);
    var currentSalary = safeInt(player.salary, 0);

    return base.map(function (opt) {
      if (!opt) return opt;
      var yearsToAdd = safeInt(opt.yearsToAdd, 0);
      if (yearsToAdd !== 1 && yearsToAdd !== 2) return opt;
      var futureAav = safeInt(opt.futureAav, 0);
      if (!futureAav) return opt;
      var originalInfo = safeStr(opt.contractInfo);

      // CASE A — player has 1 year remaining on an existing contract
      // (Montgomery). Y1 of the extended deal must reflect current salary,
      // Y2+ use the future AAV. Total contract length = 1 + yearsToAdd.
      // NOTE: an earlier "re-anchor futureAav to live salary" attempt
      // (2026-06-27) was REVERTED — the snapshot anchors to the AAV, not the
      // loaded current-year salary, so a uniform shift corrupted loaded
      // contracts. Stale snapshots are fixed at the source (regenerate previews).
      if (yearsRemaining === 1 && currentSalary > 0) {
        var fixedTcvA = currentSalary + futureAav * yearsToAdd;
        var yearTokensA = ["Y1-" + formatContractK(currentSalary)];
        for (var y = 0; y < yearsToAdd; y += 1) {
          yearTokensA.push("Y" + (y + 2) + "-" + formatContractK(futureAav));
        }
        var rebuiltA = originalInfo
          .replace(/CL\s+\d+/i, "CL " + (1 + yearsToAdd))
          .replace(/TCV\s+[\d.]+K?/i, "TCV " + formatContractK(fixedTcvA))
          .replace(/Y1-[\d.]+K?/ig, yearTokensA[0])
          .replace(/Y2-[\d.]+K?/ig, yearTokensA[1] || "Y2-0K")
          .replace(/Y3-[\d.]+K?/ig, yearTokensA[2] || "Y3-0K");
        var gtdA = fixedTcvA > 4000 ? Math.round(fixedTcvA * 0.75) : Math.max(0, fixedTcvA - currentSalary);
        rebuiltA = rebuiltA.replace(/GTD:\s*[\d.]+K?/i, "GTD: " + formatContractK(gtdA));
        return Object.assign({}, opt, {
          contractLength: 1 + yearsToAdd,
          tcv: fixedTcvA,
          contractInfo: cleanExtSegment(rebuiltA),
          salaryToSend: currentSalary,
        });
      }

      // CASE B — expired rookie (years === 0). Extension signs a FRESH
      // contract, no current-year honor. CL = yearsToAdd, all years at
      // futureAav, TCV = futureAav * yearsToAdd. Fixes Sean Tucker (years=0,
      // salary=$2K) showing as CL 2 / Y1-2K, Y2-12K when it should be CL 1 /
      // Y1-12K for a 1-year extension.
      if (yearsRemaining <= 0) {
        var fixedTcvB = futureAav * yearsToAdd;
        var yearTokensB = [];
        for (var i = 1; i <= yearsToAdd; i += 1) {
          yearTokensB.push("Y" + i + "-" + formatContractK(futureAav));
        }
        var parts = originalInfo.split("|");
        var yearJoined = yearTokensB.join(", ");
        var gtdB = fixedTcvB > 4000 ? Math.round(fixedTcvB * 0.75) : 0;
        var rebuiltParts = parts.map(function (p) {
          var seg = p.replace(/^\s+|\s+$/g, "");
          if (/^CL\s+/i.test(seg)) return "CL " + yearsToAdd;
          if (/^TCV\s+/i.test(seg)) return "TCV " + formatContractK(fixedTcvB);
          if (/^AAV\s+/i.test(seg)) return "AAV " + formatContractK(futureAav);
          if (/^Y\d+-/i.test(seg)) return yearJoined;
          if (/^GTD:/i.test(seg)) return "GTD: " + formatContractK(gtdB);
          return seg;
        });
        var rebuiltB = cleanExtSegment(rebuiltParts.join("|"));
        return Object.assign({}, opt, {
          contractLength: yearsToAdd,
          tcv: fixedTcvB,
          currentAav: futureAav,
          contractInfo: rebuiltB,
          salaryToSend: futureAav,
        });
      }

      // Any other state (years > 1, no current salary, etc.) — pass through
      // the base preview with just the emoji strip.
      return Object.assign({}, opt, { contractInfo: cleanExtSegment(originalInfo) });
    });
  }


  function extensionRaiseForPlayer(player, yearsToAdd) {
    var y = safeInt(yearsToAdd, 0);
    if (y !== 1 && y !== 2) return 0;
    var key = safeStr(player && player.positionGroup).toUpperCase() || "OTHER";
    var rec = EXTENSION_RATES[key] || EXTENSION_RATES.OTHER;
    return safeInt(rec && rec[y], 0);
  }

  // Escalator base = the contract's AAV, NOT the loaded current-year salary
  // (canon §C4: "AAV escalator, applied to the extension years only"). This is
  // the PR #780 fix — it shipped in site/shared/pretrade_extension.js and in
  // trade_workbench.js, but this desktop duplicate never got it. On a loaded
  // deal in its final year — exactly the case the rulebook's own gotcha warns
  // about — the two bases differ: Drake London (TCV 66K / CL 2 = $33K AAV,
  // loaded to $52K in the current year) quoted 52+10 = $62K instead of the
  // correct 33+10 = $43K, a $19K overquote. Order matches the worker's
  // recomputeExtPreviewsLive: normalized aav field, then the contract-info AAV
  // token, then flat salary as a last resort.
  function extensionAavBase(player) {
    var aav = Math.max(0, safeInt(player && player.aav, 0)) ||
              Math.max(0, currentAavForContractInfo(player && player.special));
    return aav > 0 ? aav : Math.max(0, safeInt(player && player.salary, 0));
  }

  function projectedExtensionSalary(player, yearsToAdd) {
    var y = safeInt(yearsToAdd, 0);
    if (y !== 1 && y !== 2) return 0;
    return Math.max(1000, roundToK(extensionAavBase(player) + extensionRaiseForPlayer(player, y)));
  }

  function extensionTermYearsForStatus(status) {
    var raw = safeStr(status).toUpperCase();
    // New canonical vocab uses VET-EXT1 / VET-EXT2 (optionally with a
    // -FL/-BL loading suffix); the synthetic-preview path still emits the
    // bare EXT1 / EXT2 / EXT2-FL / EXT2-BL literals. Recognize both.
    if (raw === "EXT1" || raw === "VET-EXT1") return 1;
    if (/(^|-)EXT2(-FL|-BL)?$/.test(raw)) return 2;
    return 0;
  }

  function rebuiltExtensionContractInfo(termYears, yearAmounts, extSuffix) {
    var years = Math.max(1, safeInt(termYears, 0));
    var amounts = Array.isArray(yearAmounts) ? yearAmounts : [];
    if (!amounts.length) return safeStr(extSuffix);
    var tcv = amounts.reduce(function (sum, amount) {
      return sum + Math.max(0, safeInt(amount, 0));
    }, 0);
    var aav = Math.round(tcv / Math.max(1, years));
    var gtd = tcv > 4000 ? Math.round(tcv * 0.75) : Math.max(0, tcv - Math.max(0, safeInt(amounts[0], 0)));
    var yearParts = [];
    for (var i = 0; i < amounts.length; i += 1) {
      yearParts.push("Y" + String(i + 1) + "-" + formatContractK(amounts[i]));
    }
    var infoParts = [
      "CL " + String(years),
      "TCV " + formatContractK(tcv),
      "AAV " + formatContractK(aav),
      yearParts.join(", "),
      "GTD: " + formatContractK(gtd)
    ];
    if (safeStr(extSuffix)) infoParts.push(safeStr(extSuffix));
    return infoParts.join("| ");
  }

  function normalizeExpiredRookieExtensionPlayer(player) {
    if (!player) return false;
    var termYears = extensionTermYearsForStatus(player.type);
    var draftSeason = safeInt(player.originalDraftSeason || player.original_draft_season, 0);
    var currentSeason = currentYearInt();
    if (!termYears || !draftSeason || !currentSeason || currentSeason < draftSeason + 3) return false;

    var rawInfo = player.special || player.contract_info || "";
    var yearValues = parseContractYearValues(rawInfo);
    var yearKeys = Object.keys(yearValues).map(function (key) { return safeInt(key, 0); }).filter(function (key) {
      return key > 0;
    }).sort(function (a, b) {
      return a - b;
    });
    if (yearKeys.length <= termYears) return false;

    // Skip normalization when the contract_info is already well-formed:
    // CL in the string matches the number of year tokens. Example: Downs has
    // "CL 2|...|Y1-2 Y2-12" — yearKeys.length === 2, parsed CL === 2. That
    // contract is internally consistent (represents the final rookie year +
    // extension year) and should be displayed as-is (TCV $14K, CL 2), not
    // collapsed into the extension year only ($12K, CL 1). This
    // normalization is intended for players whose rookie deal EXPIRED and
    // MFL left stale rookie years alongside a new contract — in that case
    // yearKeys.length > parsed CL and the slice is correct.
    var declaredLength = parseContractLengthValue(rawInfo);
    if (declaredLength > 0 && declaredLength === yearKeys.length) return false;

    var immediateYears = yearKeys.slice(-termYears).map(function (key) {
      return safeInt(yearValues[key], 0);
    }).filter(function (amount) {
      return amount > 0;
    });
    if (immediateYears.length !== termYears) return false;

    player.salary = immediateYears[0];
    player.years = termYears;
    player.aav = Math.round(immediateYears.reduce(function (sum, amount) {
      return sum + Math.max(0, safeInt(amount, 0));
    }, 0) / Math.max(1, termYears));
    player.special = rebuiltExtensionContractInfo(termYears, immediateYears, extractExtensionSuffix(player.special || player.contract_info || ""));
    return true;
  }

  function applyContractDisplayCorrections(teams) {
    var list = Array.isArray(teams) ? teams : [];
    for (var i = 0; i < list.length; i += 1) {
      var team = list[i] || null;
      if (!team) continue;
      var changed = false;
      var players = team.players || [];
      for (var p = 0; p < players.length; p += 1) {
        if (normalizeExpiredRookieExtensionPlayer(players[p])) changed = true;
      }
      if (changed) recomputeTeamSummary(team);
    }
  }

  function projectSalaryByYear(player, offsets) {
    var years = Math.max(0, safeInt(player && player.years, 0));
    var salary = safeInt(player && player.salary, 0);
    // An undescribed contract has an unknown LENGTH, but its current-year
    // salary is not unknown — MFL wrote it on the award, and currentCapHit
    // charges it. Show that one year so the plan columns and the cap total
    // agree; the out-years stay $0 because nothing is known about them.
    if (years <= 0 && salary > 0 && contractUnknownForPlayer(player)) years = 1;
    var yearValues = contractYearValueMapForPlayer(player);
    var currentIdx = Math.max(1, contractYearIndexForPlayer(player));
    var extYears = extensionPreviewYears(player);
    var extSalary = projectedExtensionSalary(player, extYears);
    var out = [];
    for (var i = 0; i < offsets; i += 1) {
      if (i < years) {
        var scheduled = safeInt(yearValues[currentIdx + i], 0);
        out.push(scheduled > 0 ? scheduled : salary);
      } else if (extYears > 0 && i < years + extYears) {
        out.push(extSalary);
      } else {
        out.push(0);
      }
    }
    return out;
  }

  function projectedExpiryLabel(player) {
    // MFL has not described this contract, so there is no expiry to project.
    // "Pending" before "Expired": the latter would assert a state MFL never
    // claimed. See contractUnknownForPlayer.
    if (contractUnknownForPlayer(player)) return "Pending";
    var baseYear = currentYearInt();
    var totalYears = Math.max(0, safeInt(player && player.years, 0)) + extensionPreviewYears(player);
    if (totalYears <= 0) return "Expired";
    return String(baseYear + totalYears - 1);
  }

  function parseContractYearValues(contractInfo) {
    var info = safeStr(contractInfo);
    var out = Object.create(null);
    if (!info) return out;
    var re = /Y(\d+)\s*-\s*([0-9]+(?:\.[0-9]+)?K?)(?=\s*(?:,|\||Y\d+\s*-|$))/ig;
    var match;
    while ((match = re.exec(info))) {
      var idx = safeInt(match[1], 0);
      var amount = parseContractMoneyToken(match[2]);
      if (idx > 0 && amount > 0) out[idx] = amount;
    }
    return out;
  }

  function contractLengthForPlayer(player) {
    var values = parseContractYearValues(player && player.special);
    var keys = Object.keys(values);
    var explicitLength = parseContractLengthValue(player && player.special);
    var parsedLength = 0;
    if (keys.length) {
      parsedLength = keys.reduce(function (max, key) {
        return Math.max(max, safeInt(key, 0));
      }, 0);
    }
    return Math.max(parsedLength, explicitLength, Math.max(0, safeInt(player && player.years, 0)));
  }

  function contractYearIndexForPlayer(player) {
    var length = contractLengthForPlayer(player);
    var years = Math.max(0, safeInt(player && player.years, 0));
    if (length <= 0 || years <= 0) return 0;
    return Math.max(1, length - years + 1);
  }

  function currentContractYearValue(player) {
    var yearValues = parseContractYearValues(player && player.special);
    var idx = contractYearIndexForPlayer(player);
    if (idx > 0 && yearValues[idx] > 0) return safeInt(yearValues[idx], 0);
    return Math.max(0, safeInt(player && player.salary, 0));
  }

  function displaySalaryFromContractInfo(contractInfo, years, fallbackSalary) {
    var info = safeStr(contractInfo);
    var fallback = Math.max(0, safeInt(fallbackSalary, 0));
    if (!info) return fallback;
    var yearValues = parseContractYearValues(info);
    var keys = Object.keys(yearValues);
    if (!keys.length) return fallback;
    var length = Math.max(parseContractLengthValue(info), keys.reduce(function (max, key) {
      return Math.max(max, safeInt(key, 0));
    }, 0));
    var yearsInt = Math.max(0, safeInt(years, 0));
    if (length <= 0 || yearsInt <= 0) return fallback;
    var idx = Math.max(1, length - yearsInt + 1);
    if (yearValues[idx] > 0) return safeInt(yearValues[idx], fallback);
    return fallback;
  }

  function contractYearFallbackValue(player, yearIndex) {
    var idx = Math.max(1, safeInt(yearIndex, 1));
    var currentIdx = Math.max(1, contractYearIndexForPlayer(player));
    var length = Math.max(0, contractLengthForPlayer(player));
    var salary = Math.max(0, safeInt(player && player.salary, 0));
    var aavValues = parseContractAavValues(player && player.special);
    var aav = Math.max(0, safeInt(player && player.aav, 0) || currentAavForContractInfo(player && player.special));
    if (idx === currentIdx && salary > 0) return salary;
    if (aavValues[idx - 1] > 0) return safeInt(aavValues[idx - 1], 0);
    if (aavValues.length > 1 && aavValues[aavValues.length - 1] > 0) {
      return safeInt(aavValues[aavValues.length - 1], 0);
    }
    if (aav > 0) return aav;
    var explicitTcv = parseContractTcvValue(player && player.special);
    if (explicitTcv > 0 && length > 0) return Math.round(explicitTcv / Math.max(1, length));
    return salary;
  }

  function contractYearValueMapForPlayer(player) {
    var out = parseContractYearValues(player && player.special);
    var keys = Object.keys(out);
    if (keys.length) return out;

    var length = Math.max(0, contractLengthForPlayer(player));
    for (var i = 1; i <= length; i += 1) {
      var amount = contractYearFallbackValue(player, i);
      if (amount > 0) out[i] = amount;
    }
    return out;
  }

  function totalContractValueForPlayer(player) {
    var explicitTcv = parseContractTcvValue(player && player.special);
    if (explicitTcv > 0) return explicitTcv;

    var yearValues = contractYearValueMapForPlayer(player);
    var keys = Object.keys(yearValues);
    if (keys.length) {
      var total = 0;
      for (var i = 0; i < keys.length; i += 1) {
        total += safeInt(yearValues[keys[i]], 0);
      }
      if (total > 0) return total;
    }

    var length = Math.max(0, contractLengthForPlayer(player));
    return contractYearFallbackValue(player, 1) * length;
  }

  function guaranteedContractValueForPlayer(player) {
    var explicitGuarantee = parseContractGuaranteeValue(player && player.special);
    if (explicitGuarantee > 0) return explicitGuarantee;

    var total = totalContractValueForPlayer(player);
    if (total <= 0) return 0;

    if (total <= 4000) {
      var firstYear = safeInt(contractYearValueMapForPlayer(player)[1], contractYearFallbackValue(player, 1));
      return Math.max(0, total - Math.max(0, firstYear));
    }

    return Math.round(total * 0.75);
  }

  function earnedBeforeCurrentContractYear(player) {
    var idx = contractYearIndexForPlayer(player);
    if (idx <= 1) return 0;

    var explicitYearValues = parseContractYearValues(player && player.special);
    if (!Object.keys(explicitYearValues).length) {
      var length = contractLengthForPlayer(player);
      var total = totalContractValueForPlayer(player);
      var currentYearSalary = currentContractYearValue(player);
      if (length > 1 && idx >= length && total > currentYearSalary) {
        return Math.max(0, total - Math.max(0, currentYearSalary));
      }
    }

    var earned = 0;
    var yearValues = contractYearValueMapForPlayer(player);
    for (var i = 1; i < idx; i += 1) {
      earned += safeInt(yearValues[i], contractYearFallbackValue(player, i));
    }
    return earned;
  }

  function earnedToDateBreakdownForPlayer(player, season, now) {
    var years = Math.max(0, safeInt(player && player.years, 0));
    var total = totalContractValueForPlayer(player);
    if (years <= 0) {
      return {
        currentYearSalary: 0,
        priorEarned: total,
        accrued: 0,
        earned: total
      };
    }

    var currentYearSalary = currentContractYearValue(player);
    var priorEarned = earnedBeforeCurrentContractYear(player);
    var accrued = proratedEarnedForDrop(season, currentYearSalary, now);
    return {
      currentYearSalary: currentYearSalary,
      priorEarned: priorEarned,
      accrued: accrued,
      earned: priorEarned + accrued
    };
  }

  function seasonEndEstimateDate(season) {
    var yr = safeInt(season, 0);
    if (yr <= 0) return null;
    return new Date(yr, 11, 31, 23, 59, 59, 999);
  }

  function proratedEarnedForDrop(season, amount, dropDate) {
    var yr = safeInt(season, 0);
    var salary = Math.max(0, safeInt(amount, 0));
    if (yr <= 0 || salary <= 0 || !(dropDate instanceof Date) || isNaN(dropDate.getTime())) return 0;
    var milestones = [
      new Date(yr, 8, 30, 23, 59, 59, 999),
      new Date(yr, 9, 31, 23, 59, 59, 999),
      new Date(yr, 10, 30, 23, 59, 59, 999),
      seasonEndEstimateDate(yr)
    ];
    var earnedSteps = 0;
    for (var i = 0; i < milestones.length; i += 1) {
      if (milestones[i] && dropDate >= milestones[i]) earnedSteps += 1;
    }
    earnedSteps = Math.max(0, Math.min(earnedSteps, 4));
    return Math.round((salary / 4) * earnedSteps);
  }

  function acquisitionTextForPlayer(player) {
    return safeStr(
      player && (
        player.acquisitionText ||
        player.acquisition_text ||
        player.notes ||
        player.acquired ||
        player.acquiredText
      )
    ).toUpperCase();
  }

  function isLikelyWaiverPickup(player) {
    var type = safeStr(player && player.type).toUpperCase();
    var acquisition = acquisitionTextForPlayer(player);
    return !!(
      type.indexOf("WW") !== -1 ||
      acquisition.indexOf("BBID_WAIVER") !== -1 ||
      acquisition.indexOf("WAIVER") !== -1 ||
      acquisition.indexOf(" BB ") !== -1 ||
      acquisition.indexOf("BB $") !== -1 ||
      acquisition.indexOf("BB$") !== -1
    );
  }

  function isTagCutPreAuctionAssumption(player, season, now) {
    var type = safeStr(player && player.type).toUpperCase();
    if (type !== "TAG") return false;
    var yr = safeInt(season, 0);
    if (yr <= 0 || !(now instanceof Date) || isNaN(now.getTime())) return false;
    if (now.getFullYear() < yr) return true;
    if (now.getFullYear() > yr) return false;
    return now < new Date(yr, 7, 1, 0, 0, 0, 0);
  }

  // ── Cap-penalty SSOT cache ──────────────────────────────────────────────
  // Authoritative drop penalty comes from the worker's /api/cap-penalty/preview
  // (the SAME _computeDropPenalty the hourly cron uses for real charges — canon
  // §6/§D2 guarantee-minus-earned, no retired flat-35% WW). Fetched ONCE for the
  // whole roster into __capPenaltyCache so dropPenaltyEstimate stays sync; the
  // inline estimate is the fallback until the batch arrives, then renderTeams()
  // repaints with the real numbers.
  var __capPenaltyCache = null;
  var __capPenaltyCacheKey = "";
  var __capPenaltyLoading = false;
  function loadCapPenaltyCache() {
    var seasonStr;
    try { seasonStr = liveSeasonKey(); } catch (_) { seasonStr = ""; }
    if (!seasonStr || __capPenaltyLoading) return;
    if (__capPenaltyCache && __capPenaltyCacheKey === seasonStr) return;
    __capPenaltyLoading = true;
    var base, lg;
    try { base = upmResolveApiBase(); } catch (_) { base = "https://upsmflproduction.keith-creelman.workers.dev"; }
    try { lg = (state && state.ctx && state.ctx.leagueId) ? state.ctx.leagueId : "74598"; } catch (_) { lg = "74598"; }
    var url = base + "/api/cap-penalty/preview?L=" + encodeURIComponent(lg) + "&YEAR=" + encodeURIComponent(seasonStr);
    fetchJson(url, { credentials: "omit", cache: "no-store" }).then(function (payload) {
      if (payload && payload.ok && payload.players) {
        __capPenaltyCache = payload.players;
        __capPenaltyCacheKey = seasonStr;
        try { renderTeams(); } catch (_) {}
      }
    }).catch(function () {}).then(function () { __capPenaltyLoading = false; });
  }

  // The "$1K Per Yr" class (canon §A5 / §D1, Keith's 2026-09-26 ruling — worker/src/fcfs_contract.js `classifyFullYearRule`): a contract that pays exactly
  // $1,000 in EVERY contract year. TCV under $5K alone is NOT the class (a $4K one-year waiver deal is not "$1K a year").
  function isOneKPerYearPlayer(player) {
    var cl = contractLengthForPlayer(player), t = totalContractValueForPlayer(player);
    return safeInt(player && player.salary, 0) === 1000 && cl > 0 && cl <= 4 && t === 1000 * cl;
  }
  // Full-year rule: a "$1K Per Yr" contract has no weekly / cumulative earned amount, even in the pre-batch local estimate.
  function dropPenaltyEstimate(player) {
    var r = dropPenaltyEstimateRaw(player);
    // Only the PRE-BATCH local estimate is ever adjusted here: once the worker's authoritative row is loaded IT decides (a taxi $1K-per-year rookie keeps
    // its numeric earned there, and so it must here).
    if (r && !r.authoritative && !r.earnedRule && isOneKPerYearPlayer(player) && !(player && player.isTaxi)) {
      r = Object.assign({}, r, { earned: 0, priorEarned: 0, accrued: 0, earnedRule: "full_year", note: "Full-year rule: a $1K-per-year contract has no weekly or cumulative earned amount." });
    }
    return r;
  }
  function dropPenaltyEstimateRaw(player) {
    // SSOT: prefer the worker's authoritative penalty (cached batch) over the
    // inline estimate. Falls through to the legacy estimate until it loads.
    var __capPid = safeStr(player && player.id).replace(/\D/g, "");
    if (__capPenaltyCache && __capPid && __capPenaltyCache[__capPid]) {
      var __cap = __capPenaltyCache[__capPid];
      // UNPRICED: the worker could not price this drop yet (an MFL read failed, or the contract is unstamped) and sent
      // penalty null. NOT a $0 penalty — NaN with unpriced: true; every display says "under review" and it sorts last.
      if (__cap.penalty == null || __cap.basis === "week_authority_unresolved" || __cap.basis === "contract_unstamped_needs_review") {
        return {
          amount: NaN, unpriced: true, authoritative: true,
          note: safeStr(__cap.review_reason) || "The worker could not price this drop yet. It is not $0.",
          tcv: safeInt(__cap.tcv, 0), guaranteed: NaN,
          currentYearSalary: safeInt(player && player.salary, 0),
          priorEarned: NaN, accrued: 0, earned: NaN
        };
      }
      if (__cap.earned_rule === "full_year_sub_5k") {
        // "$1K Per Yr" contract: dedicated full-year rule (canon §D1 + Keith's ruling) — no weekly / cumulative earned amount.
        return {
          amount: safeInt(__cap.penalty, 0),
          note: (__cap.exempt ? (__cap.exempt_reason || "Cap-free cut.") : "Flat $1K (multi-year sub-$5K).") + " Sub-$5K contract: the dedicated full-year rule applies — no weekly or cumulative earnings.",
          tcv: safeInt(__cap.tcv, 0),
          guaranteed: safeInt(__cap.guaranteed, 0),
          currentYearSalary: safeInt(player && player.salary, 0),
          priorEarned: 0, accrued: 0, earned: 0, earnedRule: "full_year",
          authoritative: true
        };
      }
      if (__cap.earned_rule === "ww_earned_na") {
        // canon §C3 "WW under $4K — earned n/a": the worker priced it cap-free and says earned is NOT APPLICABLE (not a weekly fraction, not $0).
        return {
          amount: safeInt(__cap.penalty, 0),
          note: (__cap.exempt_reason || "Cap-free cut.") + " Earned salary is not applicable to a WW pickup of $4K or less.",
          tcv: safeInt(__cap.tcv, 0),
          guaranteed: safeInt(__cap.guaranteed, 0),
          currentYearSalary: safeInt(player && player.salary, 0),
          priorEarned: 0, accrued: 0, earned: 0, earnedRule: "ww_na",
          authoritative: true
        };
      }
      var __earnedC = safeInt(__cap.earned, 0);
      return {
        amount: safeInt(__cap.penalty, 0),
        note: __cap.exempt
          ? (__cap.exempt_reason || "Cap-free cut.")
          : ("75% guarantee (" + money(safeInt(__cap.guaranteed, 0)) + ") minus earned (" + money(__earnedC) + ")."),
        tcv: safeInt(__cap.tcv, 0),
        guaranteed: safeInt(__cap.guaranteed, 0),
        currentYearSalary: safeInt(player && player.salary, 0),
        priorEarned: __earnedC,
        accrued: 0,
        earned: __earnedC,
        authoritative: true
      };
    }
    loadCapPenaltyCache();
    var years = Math.max(0, safeInt(player && player.years, 0));
    var season = currentYearInt();
    var now = new Date();
    var totalContractValue = totalContractValueForPlayer(player);
    var earnedBreakdown = earnedToDateBreakdownForPlayer(player, season, now);
    var currentYearSalary = earnedBreakdown.currentYearSalary;
    var priorEarned = earnedBreakdown.priorEarned;
    var accrued = earnedBreakdown.accrued;
    var earned = earnedBreakdown.earned;
    var contractLength = Math.max(0, contractLengthForPlayer(player));
    var explicitGuarantee = parseContractGuaranteeValue(player && player.special);
    var guaranteed = guaranteedContractValueForPlayer(player);

    if (contractUnknownForPlayer(player)) {
      // Not "no penalty because the contract is over" — no penalty can be
      // PROJECTED because MFL has not recorded a contract to project from.
      return {
        amount: 0,
        note: "MFL has not recorded a contract for this player yet — only the salary. No drop penalty can be projected until the 1-year WW contract is stamped.",
        tcv: 0,
        guaranteed: 0,
        currentYearSalary: 0,
        priorEarned: 0,
        accrued: 0,
        earned: 0,
        contractUnknown: true
      };
    }
    if (years <= 0) {
      return {
        amount: 0,
        note: "Expired contracts do not carry a projected cap penalty.",
        tcv: totalContractValue,
        guaranteed: guaranteed,
        currentYearSalary: currentYearSalary,
        priorEarned: priorEarned,
        accrued: accrued,
        earned: earned
      };
    }
    // Cap-free cut protection follows TAXI ELIGIBILITY (the worker's one taxi verdict), not the roster slot (Keith
    // 2026-10-21, canon T5.2 / §D2): eligible immediately before the cut → $0, on taxi, active or mid call-up. A row
    // from an older worker without the verdict keeps the old taxi-slot estimate. The worker's priced row decides.
    var taxiVerdict = player && player.taxiStatus ? player.taxiStatus : null;
    if (taxiVerdict ? taxiVerdict.eligible === true : (player && player.isTaxi)) {
      return {
        amount: 0,
        note: "Taxi-eligible: a cut is cap-free wherever the player sits (§D2 / T5.2), and the release ends taxi eligibility.",
        tcv: totalContractValue,
        guaranteed: guaranteed,
        currentYearSalary: currentYearSalary,
        priorEarned: priorEarned,
        accrued: accrued,
        earned: earned
      };
    }

    if (isTagCutPreAuctionAssumption(player, season, now)) {
      return {
        amount: 0,
        note: "Pre-auction tag cut assumption: projected cap penalty is $0. Once auction opens, standard earned-salary rules apply.",
        tcv: totalContractValue,
        guaranteed: guaranteed,
        currentYearSalary: currentYearSalary,
        priorEarned: priorEarned,
        accrued: accrued,
        earned: earned
      };
    }

    var type = safeStr(player && player.type).toUpperCase();
    if (contractLength === 1 && currentYearSalary < 5000 && (/^VET/.test(type) || type.indexOf("WW") !== -1)) {
      return {
        amount: 0,
        note: "One-year veteran/waiver contracts under $5,000 are cap-free cuts under the current rule.",
        tcv: totalContractValue,
        guaranteed: guaranteed,
        currentYearSalary: currentYearSalary,
        priorEarned: priorEarned,
        accrued: accrued,
        earned: earned
      };
    }

    // REMOVED (2026-08-16). The flat 35%-of-current-year-salary branch that
    // stood here was retired by canon §D1.4 back on 2026-05-08: a WW pickup at
    // $5K+ now earns like any other contract — 75% × TCV minus per-week
    // pro-rated earning, which is what `guaranteed - earned` below already
    // computes and what the worker's _computeDropPenalty actually charges.
    //
    // site/m/front_office_penalty.js dropped it on 2026-07-30 and spelled out
    // the hazard: "an owner could be quoted $3,500 on a $10K waiver claim and
    // then be charged $7,500." This desktop original never got that fix, so the
    // understatement was still reachable here — mitigated only by the fact that
    // dropPenaltyEstimate prefers the worker's authoritative batch, which means
    // it surfaced before the batch resolved and for players missing from it.
    //
    // The cheap-WW exemption is unaffected: a 1-year deal under $5K is handled
    // by the branch directly above. isLikelyWaiverPickup() is left in place so
    // this file still diffs cleanly against the mobile mirror; it is now unused.
    var penalty = Math.max(0, guaranteed - earned);
    var guaranteeLabel = explicitGuarantee > 0
      ? "contract guarantee"
      : (totalContractValue <= 4000 ? "TCV minus year 1 salary" : "75% of TCV");

    return {
      amount: penalty,
      tcv: totalContractValue,
      guaranteed: guaranteed,
      currentYearSalary: currentYearSalary,
      priorEarned: priorEarned,
      accrued: accrued,
      earned: earned,
      note: penalty === 0
        ? "Current-rule guarantee has already been fully earned."
        : "Projected current-rule penalty: " + guaranteeLabel + " is " + money(guaranteed) + "; earned to date is " + money(earned) + "."
    };
  }

  function playerAttentionProfile(player) {
    var eligibility = rosterContractEligibility(player);
    var years = Math.max(0, safeInt(player && player.years, 0));
    var penalty = dropPenaltyEstimate(player);
    var penaltyUnpriced = !!(penalty && penalty.unpriced);
    var penaltyAmount = penaltyUnpriced ? 0 : safeInt(penalty && penalty.amount, 0);
    var previewYears = extensionPreviewYears(player);
    var unknownContract = contractUnknownForPlayer(player);
    var items = [];

    if (unknownContract) {
      // Still worth the commish's attention (a WW stamp is outstanding), but it
      // is NOT a risk chip and it is NOT "Expired".
      items.push({ key: "pending", label: "Pending", tone: "preview" });
    } else if (years <= 0) {
      items.push({ key: "expired", label: "Expired", tone: "risk" });
    } else if (years === 1) {
      items.push({ key: "expiring", label: "Expiring", tone: "risk" });
    }
    if (eligibility.extensionEligible) {
      items.push({ key: "extension", label: "Extend", tone: "action" });
    }
    if (eligibility.restructureEligible) {
      items.push({ key: "restructure", label: "Restructure", tone: "action" });
    }
    var loadedState = isLoadedContractPlayer(player);
    if (loadedState === true) {
      items.push({ key: "loaded", label: "Loaded", tone: "loaded" });
    } else if (loadedState === null) {
      // Honest unavailable state (2026-09-29, Keith) -- do NOT silently treat as "not
      // loaded"; this is a real data/classifier gap worth the commissioner's attention,
      // the same as any other "pending"/unresolved chip already shown here.
      items.push({ key: "loaded_unknown", label: "Loaded?", tone: "risk" });
    }
    if (penaltyUnpriced) {
      items.push({ key: "penalty_unpriced", label: "Penalty under review", tone: "risk" });
    } else if (penaltyAmount >= 5000) {
      items.push({ key: "penalty", label: "Penalty " + formatContractK(penaltyAmount), tone: "risk" });
    }
    if (previewYears > 0) {
      items.push({ key: "preview", label: "Preview " + String(previewYears) + "Y", tone: "preview" });
    }

    return {
      items: items,
      attentionCount: items.length,
      expiring: !unknownContract && years <= 1,
      extensionEligible: !!eligibility.extensionEligible,
      restructureEligible: !!eligibility.restructureEligible,
      loaded: loadedState,
      loadedUnavailable: loadedState === null,
      highPenalty: penaltyAmount >= 5000,
      previewActive: previewYears > 0
    };
  }

  function playerNeedsAttention(player) {
    return !!playerAttentionProfile(player).attentionCount;
  }

  function searchFilterEnabledForView() {
    return state.view !== "bye" && !capPlanSummaryViewActive() && !tagBreakdownActive();
  }

  function browseSearchEnabledForView() {
    return state.view === "points" || (state.view === "tag" && !tagBreakdownActive());
  }

  function contractTypeFilterEnabledForView() {
    return state.view !== "bye" && state.view !== "points" && state.view !== "tag" && !capPlanSummaryViewActive();
  }

  function positionFilterEnabledForView() {
    return !capPlanSummaryViewActive() && !tagBreakdownActive();
  }

  function rosterStatusFilterEnabledForView() {
    return state.view !== "tag" && !capPlanSummaryViewActive();
  }

  function tagPriorAavSubtext(row) {
    // Canon §C8: AAV-only display (Keith 2026-05-19). Removed
    // prior_salary_week1 from the MAX to align with the tag-formula
    // fix in effectiveTagSalaryForRow above.
    var season = safeStr(row && row.prior_basis_season) || safeStr(state.tagData && state.tagData.sourceSeason);
    var amount = Math.max(
      safeInt(row && row.prior_aav_week1, 0),
      safeInt(row && row.prior_aav, 0),
      safeInt(row && row.aav, 0)
    );
    var label = season ? (season + " AAV") : "Prior AAV";
    return label + ": " + (amount > 0 ? formatContractK(amount) : "—");
  }

  function teamJumpEnabledForView() {
    return state.view !== "tag" || !tagBreakdownActive();
  }

  function filtersForcedOpenForView() {
    return false;
  }

  function scoringControlEnabledForView() {
    return state.view === "points" || state.view === "bye";
  }

  function capPlanSubviewControlEnabledForView() {
    return state.view === "contract";
  }

  function tagSubviewControlEnabledForView() {
    return state.view === "tag";
  }

  function summarizeProjection(proj) {
    var out = [0, 0, 0];
    for (var i = 0; i < proj.length && i < 3; i += 1) out[i] += safeInt(proj[i], 0);
    return out;
  }

  function positionGroupKey(pos) {
    var p = safeStr(pos).toUpperCase();
    if (!p) return "OTHER";

    if (p === "DE" || p === "DT" || p === "DL" || p === "NT" || p === "EDGE" || p === "ED") return "DL";
    if (p === "CB" || p === "S" || p === "FS" || p === "SS" || p === "DB") return "DB";
    if (p === "K" || p === "PK") return "PK";
    if (p === "P" || p === "PN") return "PN";

    if (
      p === "QB" || p === "RB" || p === "WR" || p === "TE" ||
      p === "LB"
    ) {
      return p;
    }

    return "OTHER";
  }

  function positionGroupLabel(key) {
    var k = safeStr(key).toUpperCase();
    if (k === "QB") return "Quarterbacks";
    if (k === "RB") return "Running Backs";
    if (k === "WR") return "Wide Receivers";
    if (k === "TE") return "Tight Ends";
    if (k === "DL") return "Defensive Line";
    if (k === "DB") return "Defensive Backs";
    if (k === "LB") return "Linebackers";
    if (k === "PK") return "Placekickers";
    if (k === "PN") return "Punters";
    return "Other";
  }

  function positionSortValue(groupKey) {
    var idx = POSITION_GROUP_ORDER.indexOf(safeStr(groupKey).toUpperCase());
    return idx === -1 ? 999 : idx;
  }

  function currentYearInt() {
    return safeInt(state.ctx && state.ctx.year, new Date().getFullYear());
  }

  function siteIsOffseason() {
    if (typeof window.UPS_IS_OFFSEASON === "boolean") return !!window.UPS_IS_OFFSEASON;
    var season = safeStr(state.ctx && state.ctx.year);
    var year = safeInt(season, new Date().getFullYear());
    var currentYear = new Date().getFullYear();
    var today = new Date();
    if (year < currentYear || year > currentYear) return true;
    var deadlineDate = contractDeadlineDateForSeason(season);
    var seasonComplete = seasonCompleteDateForSeason(season);
    if (!deadlineDate) return true;
    if (today < deadlineDate) return true;
    if (seasonComplete && today > endOfDay(seasonComplete)) return true;
    return false;
  }

  function parseYmdDate(value) {
    var raw = safeStr(value);
    var match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return null;
    var dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0, 0);
    return isNaN(dt.getTime()) ? null : dt;
  }

  function endOfDay(date) {
    if (!(date instanceof Date) || isNaN(date.getTime())) return null;
    return new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      23,
      59,
      59,
      999
    );
  }

  function seasonEventsForRosterLimit(season) {
    var seasonKey = safeStr(season);
    if (!seasonKey) return null;

    var sources = [
      window.UPS_EVENTS,
      window.nfs_events,
      window.NFS_EVENTS
    ];
    for (var i = 0; i < sources.length; i += 1) {
      var src = sources[i];
      if (src && typeof src === "object" && src[seasonKey] && typeof src[seasonKey] === "object") {
        return src[seasonKey];
      }
    }

    return ROSTER_SEASON_EVENTS_FALLBACK[seasonKey] || null;
  }

  function contractDeadlineYmdForSeason(season) {
    var seasonKey = safeStr(season);
    var metaSeason = safeStr(window.UPS_IS_OFFSEASON_META && window.UPS_IS_OFFSEASON_META.siteSeason);
    var events = seasonEventsForRosterLimit(seasonKey) || {};
    var raw = safeStr(
      events.ups_contract_deadline ||
      events.contract_deadline ||
      events.UPS_CONTRACT_DEADLINE
    );
    if (raw) return raw;
    if (metaSeason && metaSeason === seasonKey) {
      return safeStr(window.UPS_IS_OFFSEASON_META && window.UPS_IS_OFFSEASON_META.deadline);
    }
    return "";
  }

  function contractDeadlineDateForSeason(season) {
    return parseYmdDate(contractDeadlineYmdForSeason(season));
  }

  function seasonCompleteYmdForSeason(season) {
    var seasonKey = safeStr(season);
    var events = seasonEventsForRosterLimit(seasonKey) || {};
    return safeStr(
      events.ups_season_complete ||
      events.season_complete ||
      events.UPS_SEASON_COMPLETE
    );
  }

  function seasonCompleteDateForSeason(season) {
    return parseYmdDate(seasonCompleteYmdForSeason(season));
  }

  function isSeasonCompleteForRosterPoints(season, now) {
    var seasonKey = safeStr(season);
    if (!seasonKey) return false;
    var year = safeInt(seasonKey, 0);
    var currentSeason = currentYearInt();
    if (year && year < currentSeason) return true;
    if (year && year > currentSeason) return false;
    var completeDate = endOfDay(seasonCompleteDateForSeason(seasonKey));
    var today = now instanceof Date && !isNaN(now.getTime()) ? now : new Date();
    if (completeDate) return today.getTime() > completeDate.getTime();
    return false;
  }

  function activeMaxRosterPlayers(season, now) {
    var today = now instanceof Date && !isNaN(now.getTime()) ? now : new Date();
    var deadline = contractDeadlineDateForSeason(season);
    var deadlineEnd = endOfDay(deadline);
    if (deadlineEnd && today.getTime() <= deadlineEnd.getTime()) {
      return OFFSEASON_MAX_ROSTER_PLAYERS;
    }
    return MAX_ROSTER_PLAYERS;
  }

  function rosterLimitSummary(rosterPlayers, season, now) {
    var count = Math.max(0, safeInt(rosterPlayers, 0));
    var min = MIN_ROSTER_PLAYERS;
    var max = activeMaxRosterPlayers(season, now);
    var delta = 0;
    var status = "";
    var outOfRange = false;

    if (count < min) {
      delta = min - count;
      status = delta + " under min";
      outOfRange = true;
    } else if (count > max) {
      delta = count - max;
      status = delta + " over max";
      outOfRange = true;
    } else if (count === min) {
      status = "At min";
    } else if (count === max) {
      status = "At max";
    } else {
      status = (max - count) + " under max";
    }

    return {
      min: min,
      max: max,
      count: count,
      rangeLabel: min + "-" + max,
      status: status,
      outOfRange: outOfRange,
      deadlineYmd: contractDeadlineYmdForSeason(season)
    };
  }

  function pointModeLabel(mode) {
    var normalized = safeStr(mode).toLowerCase();
    if (normalized === "cumulative") return "Cumulative";
    if (normalized === "historical") return "Historical";
    return safeStr(mode);
  }

  function viewLabel(view) {
    if (view === "contract") return capPlanSummaryViewActive() ? "Cap Plan Summary" : "Cap Plan";
    if (view === "points") return "Scoring";
    if (view === "bye") return "Bye Chart";
    if (view === "tag") return "Tagging";
    return "Contract View";
  }

  function uniqueSeasonList(values) {
    var seen = Object.create(null);
    var out = [];
    var list = Array.isArray(values) ? values : [];
    for (var i = 0; i < list.length; i += 1) {
      var season = safeStr(list[i]);
      if (!season || seen[season]) continue;
      seen[season] = true;
      out.push(season);
    }
    return out;
  }

  function rosterPointSeasonPoolDescending() {
    var seasons = state.pointsHistory
      ? historySeasonsDescending()
      : (state.pointYears && state.pointYears.length ? state.pointYears.slice() : buildPointYears());
    var liveSeason = liveSeasonKey();
    var includeLiveSeason = !!(liveSeason && !siteIsOffseason());
    seasons = uniqueSeasonList(seasons).filter(function (season) {
      if (safeStr(season) === liveSeason) return includeLiveSeason;
      return isSeasonCompleteForRosterPoints(season, new Date());
    });
    if (seasons.length) return seasons;

    var base = currentYearInt();
    return [String(base - 1), String(base - 2), String(base - 3)].filter(function (season) {
      return safeInt(season, 0) > 0;
    });
  }

  function rosterPointModeOptions() {
    var seasons = rosterPointSeasonPoolDescending();
    var options = seasons.slice(0, 3).map(function (season) {
      return { value: season, label: season };
    });
    options.push({ value: "historical", label: "Historical" });
    return options;
  }

  function normalizeRosterPointMode(mode) {
    var value = safeStr(mode);
    var options = rosterPointModeOptions();
    for (var i = 0; i < options.length; i += 1) {
      if (safeStr(options[i] && options[i].value) === value) return value;
    }
    return options.length ? safeStr(options[0].value) : "historical";
  }

  function rosterPointSeasonsForMode(mode) {
    var value = safeStr(mode);
    var seasons = rosterPointSeasonPoolDescending();
    if (value === "historical") return seasons.slice().reverse();
    if (seasons.indexOf(value) !== -1) return [value];
    return seasons.length ? [seasons[0]] : [];
  }

  function rosterPointsRangeLabel() {
    var value = normalizeRosterPointMode(state.pointsMode);
    if (value === "historical") return "Historical scoring";
    return value + " scoring";
  }

  function clearRosterPointsSummaryCache() {
    state.rosterPointsSummaryCacheKey = "";
    state.rosterPointsSummaryByPlayer = Object.create(null);
  }

  function clearPointsWeeklyRankCache() {
    state.pointsWeeklyRankCacheKey = "";
    state.pointsWeeklyRankCache = null;
    state.pointsYearlyEliteRankCacheKey = "";
    state.pointsYearlyEliteRankCache = null;
  }

  function resolvePointsHistoryUrl() {
    var candidates = [
      window.UPS_RWB_POINTS_HISTORY_URL,
      window.UPS_ROSTER_WORKBENCH_POINTS_HISTORY_URL
    ];
    for (var i = 0; i < candidates.length; i += 1) {
      var raw = safeStr(candidates[i]);
      if (!raw) continue;
      try {
        return new URL(raw, window.location.href).toString();
      } catch (e) {
        return raw;
      }
    }

    if (SCRIPT_BASE_URL) return SCRIPT_BASE_URL + "player_points_history.json";
    return "https://keithcreelman.github.io/upsmflproduction/rosters/player_points_history.json";
  }

  function resolveExtensionPreviewFallbackUrl(season) {
    var candidates = [
      window.UPS_RWB_EXTENSION_PREVIEWS_URL,
      window.UPS_ROSTER_WORKBENCH_EXTENSION_PREVIEWS_URL
    ];
    var seasonText = safeStr(season || currentYearInt());
    for (var i = 0; i < candidates.length; i += 1) {
      var raw = safeStr(candidates[i]);
      if (!raw) continue;
      raw = raw.replace(/\{YEAR\}/g, seasonText);
      try {
        return new URL(raw, window.location.href).toString();
      } catch (e) {
        return raw;
      }
    }

    if (SCRIPT_BASE_URL) {
      try {
        return new URL("../trades/extension_previews_" + encodeURIComponent(seasonText) + ".json", SCRIPT_BASE_URL).toString();
      } catch (e) {}
    }
    return "https://keithcreelman.github.io/upsmflproduction/trades/extension_previews_" + encodeURIComponent(seasonText) + ".json";
  }

  function loadExtensionPreviewFallbackRows(season) {
    var url = resolveExtensionPreviewFallbackUrl(season);
    return fetchJson(url, { credentials: "omit", cache: "no-store" }).then(function (payload) {
      if (Array.isArray(payload)) return payload;
      if (payload && Array.isArray(payload.rows)) return payload.rows;
      if (payload && Array.isArray(payload.extension_previews)) return payload.extension_previews;
      if (payload && Array.isArray(payload.extensionPreviews)) return payload.extensionPreviews;
      return [];
    }).catch(function () {
      return [];
    });
  }

  function resolveAcquisitionLookupUrl(season) {
    var candidates = [
      window.UPS_RWB_ACQUISITION_LOOKUP_URL,
      window.UPS_ROSTER_WORKBENCH_ACQUISITION_LOOKUP_URL
    ];
    var seasonText = safeStr(season || currentYearInt());
    for (var i = 0; i < candidates.length; i += 1) {
      var raw = safeStr(candidates[i]);
      if (!raw) continue;
      raw = raw.replace(/\{YEAR\}/g, seasonText);
      try {
        return new URL(raw, window.location.href).toString();
      } catch (e) {
        return raw;
      }
    }

    if (SCRIPT_BASE_URL) {
      try {
        return new URL("player_acquisition_lookup_" + encodeURIComponent(seasonText) + ".json", SCRIPT_BASE_URL).toString();
      } catch (e) {}
    }
    return "https://keithcreelman.github.io/upsmflproduction/rosters/player_acquisition_lookup_" + encodeURIComponent(seasonText) + ".json";
  }

  function loadAcquisitionLookupRows(season) {
    var url = resolveAcquisitionLookupUrl(season);
    return fetchJson(url, { credentials: "omit", cache: "no-store" }).then(function (payload) {
      if (Array.isArray(payload)) return payload;
      if (payload && Array.isArray(payload.rows)) return payload.rows;
      return [];
    }).catch(function () {
      return [];
    });
  }

  function resolveSalaryAdjustmentLedgerUrl(season) {
    var candidates = [
      window.UPS_RWB_SALARY_ADJUSTMENTS_URL,
      window.UPS_ROSTER_WORKBENCH_SALARY_ADJUSTMENTS_URL
    ];
    var seasonText = safeStr(season || currentYearInt());
    for (var i = 0; i < candidates.length; i += 1) {
      var raw = safeStr(candidates[i]);
      if (!raw) continue;
      raw = raw.replace(/\{YEAR\}/g, seasonText);
      try {
        return new URL(raw, window.location.href).toString();
      } catch (e) {
        return raw;
      }
    }

    if (SCRIPT_BASE_URL) {
      try {
        return new URL("../reports/salary_adjustments/salary_adjustments_" + encodeURIComponent(seasonText) + ".json", SCRIPT_BASE_URL).toString();
      } catch (e) {}
    }
    return "https://keithcreelman.github.io/upsmflproduction/reports/salary_adjustments/salary_adjustments_" + encodeURIComponent(seasonText) + ".json";
  }

  function loadSalaryAdjustmentLedgerRows(season) {
    var url = resolveSalaryAdjustmentLedgerUrl(season);
    return fetchJson(url, { credentials: "omit", cache: "no-store" }).then(function (payload) {
      if (Array.isArray(payload)) return { loaded: true, rows: payload };
      if (payload && Array.isArray(payload.rows)) return { loaded: true, rows: payload.rows };
      return { loaded: true, rows: [] };
    }).catch(function () {
      return { loaded: false, rows: [] };
    });
  }

  function acquisitionLookupKey(franchiseId, playerId) {
    return pad4(franchiseId) + ":" + safeStr(playerId).replace(/\D/g, "");
  }

  function mergeAcquisitionLookupRows(teams, rows) {
    var list = teams || [];
    var rawRows = asArray(rows);
    if (!list.length || !rawRows.length) return;

    var byKey = Object.create(null);
    for (var i = 0; i < rawRows.length; i += 1) {
      var row = rawRows[i] || {};
      var key = acquisitionLookupKey(row.franchise_id || row.franchiseId, row.player_id || row.playerId);
      if (!key || key === ":") continue;
      byKey[key] = row;
    }

    for (var t = 0; t < list.length; t += 1) {
      var players = list[t] && list[t].players ? list[t].players : [];
      for (var p = 0; p < players.length; p += 1) {
        var player = players[p] || {};
        var match = byKey[acquisitionLookupKey(player.fid, player.id)];
        if (!match) continue;
        player.acquisitionDate = safeStr(match.acquisition_date || match.date_et);
        player.acquisitionDateTime = safeStr(match.acquisition_datetime_et || match.datetime_et);
        player.acquisitionTypeLabel = safeStr(match.acquisition_label || match.label);
        player.acquisitionDetail = safeStr(match.acquisition_detail || match.detail);
        player.originalDraftSeason = safeInt(match.original_draft_season || match.originalDraftSeason, 0);
      }
    }
  }

  function fallbackAcquisitionLabel(rawText) {
    var text = safeStr(rawText);
    var upper = text.toUpperCase();
    if (!upper) return "";
    if (upper.indexOf("TRADE") !== -1) return "Trade";
    if (upper.indexOf("AUCTION") !== -1) return "Auction";
    if (upper.indexOf("BBID") !== -1 || upper.indexOf("WAIVER") !== -1) return "Waiver";
    if (upper.indexOf("FREE_AGENT") !== -1 || upper.indexOf("FREE AGENT") !== -1) return "Free Agent Add";
    if (upper.indexOf("DRAFT") !== -1) return "Rookie Draft";
    return text;
  }

  function formatShortDate(rawDate) {
    var text = safeStr(rawDate);
    var match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return text;
    var dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    if (isNaN(dt.getTime())) return text;
    return dt.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric"
    });
  }

  function extensionDeadlineLabelForSeason(season) {
    return formatShortDate(contractDeadlineYmdForSeason(season));
  }

  // Per RULE-DEADLINE-001 (as corrected by Keith):
  //   * rookie_may    — any rookie-contract player: deadline = tag-deadline
  //                     date (Memorial Day − 4, i.e. the Thursday before
  //                     Memorial Day) of (ctx_year + years_remaining).
  //                     - Puka Nacua 2023 rookie, years=0 in 2026 → May 2026.
  //                     - 2025 1st-rounder, years=2 in 2026 → May 2028.
  //   * option_sep    — 5th-year-option eligible rookies only: deadline =
  //                     September contract-deadline date of the final rookie
  //                     year (ctx_year + years_remaining − 1). For a 2025
  //                     1st-rounder with 2 yrs left in 2026, that's Sep 2027.
  //   * contract_sep  — non-rookie veterans with 1 yr remaining: deadline =
  //                     current-season's September contract-deadline date.
  function extensionDeadlineForPlayer(player, season) {
    var bucket = contractBucket(player && player.type, player && player.special);
    var yearsRemaining = safeInt(player && player.years, 0);
    var option = rookieOptionStateForPlayer(player);
    var ctxYear = safeInt(season, 0);

    function formatDateShort(d) {
      if (!d || isNaN(d.getTime())) return "";
      return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    }

    // Rookie-contract players get the May (tag-deadline) date governed
    // by the season (ctx_year + years_remaining). Option-eligible
    // players ALSO have a May normal-extension deadline — it's just
    // that their option has an earlier September cutoff; we surface
    // both when applicable.
    if (bucket === "rookie") {
      var rookieDeadlineYear = ctxYear + yearsRemaining;
      var mayDate = tagDeadlineDateForSeason(rookieDeadlineYear);
      var mayLabel = formatDateShort(mayDate) || ("May " + rookieDeadlineYear);

      // option may be null for rookies who don't carry a ROPT token
      // in their contract_info (e.g. pre-2025 draft classes, UDFAs
      // like Emmanuel Wilson). Guard before deref — NPE crash
      // reported 2026-04-23.
      if (option && option.eligible && !option.exercised) {
        // 2025+ MFL-1st-round rookies get a 4th-year option. Option
        // deadline = final rookie year's Sep auction-kickoff. Normal
        // rookie-extension May deadline still applies if the option
        // isn't exercised.
        var optionSeason = option.deadlineSeason || (ctxYear + Math.max(0, yearsRemaining - 1));
        var optionYmd = contractDeadlineYmdForSeason(optionSeason);
        var optionLabel = formatShortDate(optionYmd) || ("September " + optionSeason);
        return {
          kind: "option_sep",
          label: optionLabel + " (4th-year option) · extension by " + mayLabel,
          note: "4th-year rookie option (MFL 1st-rounders, 2025 class forward) must be exercised before the final-year auction kickoff. If not exercised, the normal May rookie-extension deadline still applies."
        };
      }

      return {
        kind: "rookie_may",
        label: mayLabel + " (rookie-extension deadline)",
        note: "Rookie extensions close on the Thursday before Memorial Day (tag-deadline date) of the post-rookie-contract season."
      };
    }

    // Non-rookie veteran with years remaining → current-season Sep
    var vetLabel = extensionDeadlineLabelForSeason(ctxYear);
    return {
      kind: "contract_sep",
      label: vetLabel || "September",
      note: "Non-rookie contract extensions must be filed before auction kickoff."
    };
  }

  function tagDeadlineLabelForSeason(season) {
    var deadline = tagDeadlineDateForSeason(season);
    if (!deadline || isNaN(deadline.getTime())) return "";
    return deadline.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric"
    });
  }

  function acquisitionDateLabelForPlayer(player) {
    return formatShortDate(player && (player.acquisitionDate || player.acquisition_date)) || "—";
  }

  function acquisitionTypeLabelForPlayer(player) {
    var label = safeStr(player && (player.acquisitionTypeLabel || player.acquisition_type_label));
    if (!label) label = fallbackAcquisitionLabel(acquisitionTextForPlayer(player));
    return label || "—";
  }

  function remapExtensionPreviewRowsToCurrentOwnersFallback(teams, rows) {
    var list = asArray(rows);
    if (!teams || !teams.length || !list.length) return list;

    var ownerByPlayerId = Object.create(null);
    var teamMetaById = Object.create(null);
    for (var i = 0; i < teams.length; i += 1) {
      var team = teams[i] || {};
      var fid = pad4(team.id);
      if (!fid) continue;
      teamMetaById[fid] = {
        name: safeStr(team.name),
        abbrev: safeStr(team.abbrev)
      };
      var players = team.players || [];
      for (var p = 0; p < players.length; p += 1) {
        var pid = safeStr(players[p] && players[p].id).replace(/\D/g, "");
        if (!pid) continue;
        ownerByPlayerId[pid] = fid;
      }
    }

    return list.map(function (row) {
      var next = row && typeof row === "object" ? { ...row } : row;
      var playerId = safeStr(next && (next.player_id || next.id)).replace(/\D/g, "");
      if (!playerId) return next;
      var currentOwner = ownerByPlayerId[playerId] || "";
      var previewOwner = pad4(next && (next.franchise_id || next.franchiseId));
      if (!currentOwner || !previewOwner || currentOwner === previewOwner) return next;
      next.original_franchise_id = previewOwner;
      next.franchise_id = currentOwner;
      if (teamMetaById[currentOwner]) {
        next.franchise_name = teamMetaById[currentOwner].name || safeStr(next.franchise_name);
      }
      return next;
    });
  }

  function mergeExtensionPreviewFallbackRows(teams, rows) {
    var list = teams || [];
    var extRows = remapExtensionPreviewRowsToCurrentOwnersFallback(list, rows);
    if (!list.length || !extRows.length) return;

    var byKey = Object.create(null);
    for (var i = 0; i < extRows.length; i += 1) {
      var row = extRows[i] || {};
      var playerId = safeStr(row.player_id || row.id).replace(/\D/g, "");
      var franchiseId = pad4(row.franchise_id || row.franchiseId);
      if (!playerId || !franchiseId) continue;
      var key = franchiseId + ":" + playerId;
      if (!byKey[key]) byKey[key] = [];
      byKey[key].push(row);
    }

    for (var t = 0; t < list.length; t += 1) {
      var players = list[t] && list[t].players ? list[t].players : [];
      for (var p = 0; p < players.length; p += 1) {
        var player = players[p];
        if (!player || playerExtensionOptions(player).length) continue;
        var mapKey = pad4(player.fid) + ":" + safeStr(player.id).replace(/\D/g, "");
        if (!byKey[mapKey]) continue;
        player.extensionPreviews = normalizeExtensionPreviewRows(byKey[mapKey]);
      }
    }
  }

  function resolveTagTrackingUrl() {
    var candidates = [
      window.UPS_RWB_TAG_TRACKING_URL,
      window.UPS_ROSTER_WORKBENCH_TAG_TRACKING_URL
    ];
    for (var i = 0; i < candidates.length; i += 1) {
      var raw = safeStr(candidates[i]);
      if (!raw) continue;
      try {
        return new URL(raw, window.location.href).toString();
      } catch (e) {
        return raw;
      }
    }

    if (SCRIPT_BASE_URL) {
      try {
        return new URL("../ccc/tag_tracking.json", SCRIPT_BASE_URL).toString();
      } catch (e) {}
    }
    return "https://keithcreelman.github.io/upsmflproduction/ccc/tag_tracking.json";
  }

  function resolveTagSubmissionsUrl() {
    var candidates = [
      window.UPS_RWB_TAG_SUBMISSIONS_URL,
      window.UPS_ROSTER_WORKBENCH_TAG_SUBMISSIONS_URL
    ];
    for (var i = 0; i < candidates.length; i += 1) {
      var raw = safeStr(candidates[i]);
      if (!raw) continue;
      try {
        return new URL(raw, window.location.href).toString();
      } catch (e) {
        return raw;
      }
    }

    if (SCRIPT_BASE_URL) {
      try {
        return new URL("../ccc/tag_submissions.json", SCRIPT_BASE_URL).toString();
      } catch (e) {}
    }
    return "https://keithcreelman.github.io/upsmflproduction/ccc/tag_submissions.json";
  }

  function loadLocalTagSubmissionStore() {
    try {
      localStorage.removeItem(LOCAL_TAG_SUBMISSIONS_KEY);
    } catch (e) {}
    return {};
  }

  function saveLocalTagSubmissionStore(store) {
    try {
      localStorage.removeItem(LOCAL_TAG_SUBMISSIONS_KEY);
    } catch (e) {}
  }

  function normalizeTagTrackingRow(raw) {
    var row = raw || {};
    var position = safeStr(row.position || row.pos);
    var posGroup = safeStr(row.positional_grouping || row.positionalGrouping || row.pos_group || position).toUpperCase();
    return {
      league_id: safeStr(row.league_id || row.L || row.leagueId || (state.ctx && state.ctx.leagueId)),
      source_season: safeStr(row.season || row.year),
      franchise_id: pad4(row.franchise_id || row.franchiseId),
      franchise_name: safeStr(row.franchise_name || row.franchiseName),
      player_id: safeStr(row.player_id || row.playerId || row.id).replace(/\D/g, ""),
      player_name: normalizePlayerName(row.player_name || row.playerName || row.name),
      position: safeStr(position).toUpperCase(),
      positional_grouping: posGroup || positionGroupKey(position),
      side: getTagSideFromPos(posGroup || position) || normalizeTagSideValue(row.tag_side || row.side) || "OFFENSE",
      points_total: safeNum(row.points_total, 0),
      pos_rank: safeInt(row.pos_rank, 0),
      tag_tier: safeInt(row.tag_tier, 0),
      // tag_base_bid = the tier's canonical base (avg AAV of its rank
      // band). effectiveTagSalaryForRow uses this as the floor; without
      // it the formula falls back to the JSON's precomputed (buggy)
      // tag_salary and we don't actually fix anything. Keith 2026-05-19:
      // Mahomes was still showing $75K post-fix because this was missing.
      tag_base_bid: safeInt(row.tag_base_bid, 0),
      tag_salary: safeInt(row.tag_salary || row.tag_bid || row.salary, 0),
      tag_formula: safeStr(row.tag_formula),
      is_tag_eligible: safeInt(row.is_tag_eligible, 0),
      contract_status: safeStr(row.contract_status),
      contract_year: safeInt(row.contract_year, 0),
      salary: safeInt(row.salary, 0),
      aav: safeInt(row.aav, 0),
      contract_info: safeStr(row.contract_info),
      prior_aav_week1: safeInt(row.prior_aav_week1 || row.prior_aav, 0),
      prior_salary_week1: safeInt(row.prior_salary_week1 || row.prior_salary || row.prior_contract_salary, 0),
      tag_prev_season: safeInt(row.tag_prev_season, 0),
      tag_prev_season_year: safeInt(row.tag_prev_season_year, 0)
    };
  }

  function normalizeTagSubmissionEntry(raw) {
    var row = raw || {};
    var payload = row && typeof row.payload === "object" ? row.payload : null;
    var position = safeStr(row.pos || row.position || row.positional_grouping || (payload && payload.position));
    return {
      league_id: safeStr(row.league_id || row.L || row.leagueId || (payload && (payload.league_id || payload.leagueId || payload.L))),
      season: safeStr(row.season || row.year || (payload && (payload.season || payload.year || payload.YEAR))),
      franchise_id: pad4(row.franchise_id || row.franchiseId || (payload && (payload.franchise_id || payload.franchiseId))),
      franchise_name: safeStr(row.franchise_name || row.franchiseName || (payload && (payload.franchise_name || payload.franchiseName))),
      player_id: safeStr(row.player_id || row.playerId || row.id || (payload && (payload.player_id || payload.playerId))).replace(/\D/g, ""),
      player_name: normalizePlayerName(row.player_name || row.playerName || row.name || (payload && (payload.player_name || payload.playerName))),
      pos: safeStr(position).toUpperCase(),
      side: getTagSideFromPos(position) || normalizeTagSideValue(row.side || row.tag_side || (payload && payload.side)) || "OFFENSE",
      tag_salary: safeInt(row.tag_salary || row.tag_bid || row.salary || (payload && payload.salary), 0),
      tag_formula: safeStr(row.tag_formula || (payload && payload.tag_formula)),
      tag_tier: safeInt(row.tag_tier || (payload && payload.tag_tier), 0),
      submitted_at_utc: safeStr(row.submitted_at_utc || row.submitted_at || row.submittedAt || (payload && payload.submitted_at_utc)),
      payload: payload || null,
      row_snapshot: row && typeof row.row_snapshot === "object" ? row.row_snapshot : (payload && payload.row_snapshot) || null
    };
  }

  function buildTagSelectionKey(season, franchiseId, side) {
    var leagueId = safeStr(state.ctx && state.ctx.leagueId);
    var seasonValue = safeStr(season);
    var fid = pad4(franchiseId);
    var tagSide = normalizeTagSideValue(side) || "OFFENSE";
    return [leagueId, seasonValue, fid, tagSide].join("|");
  }

  // EXACT TAG-PRICE ARITHMETIC (Keith 2026-12-09). `x * 1.1` is inexact in binary
  // floating point (50000 * 1.1 = 55000.00000000001), so Math.ceil pushed an
  // exact $55,000 up to $56,000. Integers only here. These two functions are
  // byte-identical in site/m/front_office_tag_submit.js, site/rosters/
  // roster_workbench.js and site/rosters/v2/front_office.js, and the Python
  // originals are tag_bump_floor / tag_tier_base_bid in build_tag_tracking.py;
  // tests/tag_price_exact_parity.test.mjs holds all of them to a Fraction
  // reference. Edit one, edit all.
  //   tagBumpFloor(aav)          -> ceil(aav * 1.10 to the next $1,000)
  //   tagTierBaseBid(sum, count) -> ceil((sum / count) to the next $1,000)
  function tagBumpFloor(aav) {
    var a = Math.floor(Number(aav));
    if (!(a > 0)) return 0;
    var n = a * 11 + 9999;
    return ((n - (n % 10000)) / 10000) * 1000;
  }
  function tagTierBaseBid(sum, count) {
    var s = Math.floor(Number(sum));
    var c = Math.floor(Number(count));
    if (!(c > 0) || !(s > 0)) return 0;
    var d = c * 1000;
    var n = s + d - 1;
    return ((n - (n % d)) / d) * 1000;
  }
  function effectiveTagSalaryForRow(row) {
    // CANON §C8: the 10% floor is grounded in AAV only — never
    // current/prior salary (Keith 2026-05-19). Including salary in the
    // MAX inflates the tag for back-loaded contracts (Mahomes BL Y2
    // $68K → tag $75K instead of canonical $60K). Same fix applied to
    // the FO v2 port. tag_base_bid is the tier bid (AAV-ranked);
    // tag_salary in the row is the precomputed (formerly buggy) value
    // and is NOT used as input — we use it only as a min-floor below
    // for back-compat with rows that lack tag_base_bid.
    // NARROWED 2026-08-16 to the deadline snapshot ONLY. Dropping salary from
    // the max (the 2026-05-19 fix above) was necessary but not sufficient:
    // keeping current `aav` in it still reproduced the bug canon §C8-A names,
    // because an in-season claim raises current AAV too. Malik Willis —
    // deadline AAV $2K, claimed for $37K — still priced at $41K under
    // max(prior, current) when canon says his Tier 3 price of $16K governs.
    // §C8-A is explicit: the bump base is the contract-deadline AAV snapshot
    // "and nothing else", and a player absent from that snapshot has no
    // baseline at all. Now matches build_tag_tracking.py (`bump_base =
    // prior_aav`) and the mobile submit path.
    var ref = row || {};
    var baseBid = safeInt(ref.tag_base_bid, 0) || safeInt(ref.tag_salary, 0);
    var bumpBase = safeInt(ref.prior_aav_week1, 0);
    var bumpFloor = tagBumpFloor(bumpBase);
    return Math.max(baseBid, bumpFloor);
  }

  // Canonical tag floor annotation — the ONE spelling all writers emit.
  var TAG_FLOOR_NOTE = "10% AAV floor (rounded up to $1K)";
  function effectiveTagFormulaForRow(row) {
    // §C8-A: the floor is 10% over the CONTRACT-DEADLINE AAV snapshot — AAV only,
    // never salary — so "10% AAV floor" is the accurate label and "10% salary
    // floor" is the stale salary-inclusive one. Strip EITHER wording and every
    // occurrence, then write the canonical note: the old regex stripped only
    // "salary floor" while emitting "AAV floor", so it never matched its own
    // output and re-tagging appended forever (Javonte Williams carried it twice).
    var formula = safeStr(row && row.tag_formula).replace(/\s*\|\s*10%\s*(?:salary|AAV)\s+floor[^|]*/ig, "");
    var baseBid = safeInt(row && row.tag_base_bid, 0) || safeInt(row && row.tag_salary, 0);
    var effectiveBid = effectiveTagSalaryForRow(row);
    if (effectiveBid > baseBid) {
      formula += (formula ? " | " : "") + TAG_FLOOR_NOTE;
    }
    return formula;
  }

  function pickTagTrackingSourceSeason(rows) {
    var seasons = [];
    var seen = Object.create(null);
    for (var i = 0; i < rows.length; i += 1) {
      var season = safeStr(rows[i] && rows[i].source_season);
      if (!season || seen[season]) continue;
      seen[season] = true;
      seasons.push(season);
    }
    if (!seasons.length) return "";
    seasons.sort(function (a, b) { return safeInt(a, 0) - safeInt(b, 0); });
    var current = safeInt(state.ctx && state.ctx.year, currentYearInt());
    var currentText = String(current);
    var priorText = String(Math.max(0, current - 1));
    if (seasons.indexOf(currentText) !== -1) return currentText;
    if (siteIsOffseason() && seasons.indexOf(priorText) !== -1) return priorText;
    return seasons[seasons.length - 1];
  }

  function effectiveTagCycleSeason(sourceSeason) {
    var current = safeStr(state.ctx && state.ctx.year);
    var source = safeStr(sourceSeason);
    if (!current) return source;
    var defaultTagYear = defaultTagDisplayYear();
    if (source === current) return defaultTagYear;
    if (siteIsOffseason() && safeInt(source, 0) === safeInt(current, 0) - 1) return current;
    return source;
  }

  function effectiveTagSubmissionSeason(sourceSeason, fallbackSeason) {
    var source = safeStr(sourceSeason || fallbackSeason || (state.ctx && state.ctx.year));
    if (!source) return "";
    return effectiveTagCycleSeason(source);
  }

  function buildTagContractInfo(row, salary) {
    var amount = Math.max(0, safeInt(salary, 0));
    var guaranteed = Math.round(amount * 0.75);
    var tier = safeInt(row && row.tag_tier, 0);
    var formula = safeStr(effectiveTagFormulaForRow(row));
    var parts = [
      "CL 1",
      "TCV " + formatContractK(amount),
      "AAV " + formatContractK(amount),
      "GTD " + formatContractK(guaranteed)
    ];
    parts.push("Tag");
    if (tier > 0) parts.push("Tier " + String(tier));
    if (formula) parts.push("Formula: " + formula);
    return parts.join("| ");
  }

  function tagRowKey(franchiseId, playerId) {
    return pad4(franchiseId) + ":" + safeStr(playerId).replace(/\D/g, "");
  }

  function recomputeTeamSummary(team) {
    if (!team) return team;
    var players = team.players || [];
    var taxiCount = 0;
    var irCount = 0;
    var capTotal = 0;
    for (var i = 0; i < players.length; i += 1) {
      var player = players[i] || {};
      if (player.isTaxi) taxiCount += 1;
      if (player.isIr) irCount += 1;
      capTotal += currentCapHitForPlayer(player);
    }
    var adjustmentTotal = safeInt(team.summary && team.summary.salaryAdjustmentTotal, 0);
    var adjustmentRows = asArray(team.summary && team.summary.salaryAdjustmentRows);
    var adjustmentSource = team.summary && team.summary.salaryAdjustmentSource
      ? { ...team.summary.salaryAdjustmentSource }
      : null;
    team.summary = {
      players: players.length,
      rosterPlayers: rosterCountForPlayers(players),
      taxi: taxiCount,
      ir: irCount,
      capTotal: capTotal,
      salaryAdjustmentTotal: adjustmentTotal,
      salaryAdjustmentBreakdown: cloneSalaryAdjustmentBreakdown(team.summary && team.summary.salaryAdjustmentBreakdown),
      capCharges: (team.summary && team.summary.capCharges) || null,
      compliance: deriveCompliance(capTotal + adjustmentTotal + confirmedCharges(team), state.salaryCapAmount),
      salaryAdjustmentRows: adjustmentRows,
      salaryAdjustmentSource: adjustmentSource
    };
    return team;
  }

  function clonePlayerSnapshotForTag(source, team, submission, row) {
    if (!source) return null;
    var ref = row || submission && submission.row_snapshot || {};
    var clone = {
      id: safeStr(source.id || submission && submission.player_id).replace(/\D/g, ""),
      fid: pad4(team && team.id),
      teamName: safeStr(team && team.name),
      order: 100000 + Math.max(0, safeInt(submission && submission.at, 0)),
      name: normalizePlayerName(
        source.name ||
        (submission && submission.player_name) ||
        ref.player_name ||
        ref.name
      ),
      position: safeStr(source.position || ref.position || ref.pos).toUpperCase() || "-",
      nflTeam: safeStr(source.nflTeam || source.nfl_team || ref.nfl_team || ref.team).toUpperCase(),
      points: safeNum(source.points, 0),
      bye: safeStr(source.bye),
      salary: Math.max(0, safeInt(submission && submission.tag_salary, effectiveTagSalaryForRow(ref))),
      years: 1,
      aav: Math.max(0, safeInt(submission && submission.tag_salary, effectiveTagSalaryForRow(ref))),
      type: "TAG",
      special: buildTagContractInfo(ref, Math.max(0, safeInt(submission && submission.tag_salary, effectiveTagSalaryForRow(ref)))),
      acquisitionText: "TAG PLAN",
      status: "ROSTER",
      isTaxi: false,
      isIr: false,
      pointsByYear: source.pointsByYear || Object.create(null),
      gamesByYear: source.gamesByYear || Object.create(null),
      pointsCumulative: safeNum(source.pointsCumulative, 0),
      gamesCumulative: safeInt(source.gamesCumulative, 0),
      extensionPreviews: [],
      isSyntheticTag: true,
      tagCycleSeason: safeStr(submission && submission.season),
      positionGroup: safeStr(source.positionGroup || ref.positional_grouping || positionGroupKey(source.position || ref.position || ref.pos)).toUpperCase() || "OTHER"
    };
    return enrichPlayer(clone);
  }

  function findTaggedPlayerSourceSnapshot(teamId, playerId) {
    var fid = pad4(teamId);
    var pid = safeStr(playerId).replace(/\D/g, "");
    if (!pid) return null;

    for (var t = 0; t < state.teams.length; t += 1) {
      var team = state.teams[t] || {};
      var players = team.players || [];
      for (var p = 0; p < players.length; p += 1) {
        var player = players[p] || {};
        if (safeStr(player.id).replace(/\D/g, "") !== pid) continue;
        if (fid && pad4(team.id) === fid) return player;
        return player;
      }
    }
    return null;
  }

  function buildSyntheticTaggedPlayer(team, submission, row, sourcePlayer) {
    var ref = row || submission && submission.row_snapshot || {};
    var source = clonePlayerSnapshotForTag(sourcePlayer, team, submission, ref);
    if (source) return source;
    var position = safeStr(ref.position || ref.pos || submission && submission.pos).toUpperCase();
    var posGroup = safeStr(ref.positional_grouping || positionGroupKey(position)).toUpperCase();
    var salary = Math.max(0, safeInt(submission && submission.tag_salary, effectiveTagSalaryForRow(ref)));
    return enrichPlayer({
      id: safeStr(submission && submission.player_id).replace(/\D/g, ""),
      fid: pad4(team && team.id),
      teamName: safeStr(team && team.name),
      order: 100000 + Math.max(0, safeInt(submission && submission.at, 0)),
      name: normalizePlayerName((submission && submission.player_name) || ref.player_name || ref.name),
      position: position || "-",
      nflTeam: safeStr(ref.nfl_team || ref.team).toUpperCase(),
      points: 0,
      bye: "",
      salary: salary,
      years: 1,
      aav: salary,
      type: "TAG",
      special: buildTagContractInfo(ref, salary),
      acquisitionText: "TAG PLAN",
      status: "ROSTER",
      isTaxi: false,
      isIr: false,
      pointsByYear: Object.create(null),
      pointsCumulative: 0,
      extensionPreviews: [],
      isSyntheticTag: true,
      tagCycleSeason: safeStr(submission && submission.season),
      positionGroup: posGroup || "OTHER"
    });
  }

  function applyTagOverlayToTeams(teams) {
    var list = Array.isArray(teams) ? teams : [];
    var tagData = state.tagData;
    if (!list.length || !tagData) return list;

    var submissionKeys = Object.keys(tagData.submissionsByKey || {});
    if (!submissionKeys.length) return list;

    var rowMap = tagData.rowMapByPlayer || Object.create(null);
    for (var i = 0; i < list.length; i += 1) {
      var team = list[i];
      if (!team) continue;
      var fid = pad4(team.id);
      var players = Array.isArray(team.players) ? team.players.slice() : [];
      var changed = false;

      for (var s = 0; s < submissionKeys.length; s += 1) {
        var submission = tagData.submissionsByKey[submissionKeys[s]];
        if (!submission || pad4(submission.franchise_id) !== fid) continue;
        var pid = safeStr(submission.player_id).replace(/\D/g, "");
        if (!pid) continue;
        var refRow = rowMap[tagRowKey(fid, pid)] || submission.row_snapshot || null;
        var existingIndex = -1;
        for (var p = 0; p < players.length; p += 1) {
          if (safeStr(players[p] && players[p].id).replace(/\D/g, "") === pid) {
            existingIndex = p;
            break;
          }
        }
        if (existingIndex >= 0) {
          var existing = players[existingIndex];
          var nextSalary = Math.max(0, safeInt(submission.tag_salary, effectiveTagSalaryForRow(refRow)));
          existing.salary = nextSalary;
          existing.years = 1;
          existing.aav = nextSalary;
          existing.type = "TAG";
          existing.special = buildTagContractInfo(refRow, nextSalary);
          existing.status = "ROSTER";
          existing.isTaxi = false;
          existing.isIr = false;
          existing.isSyntheticTag = !!existing.isSyntheticTag;
          existing.tagCycleSeason = safeStr(submission.season);
          existing.positionGroup = positionGroupKey(existing.position);
          players[existingIndex] = enrichPlayer(existing);
          changed = true;
        }
        // Skip synthetic tagged players who are not on the live roster — they
        // were dropped/traded after the tag submission was filed.
      }

      if (changed) {
        team.players = players;
        recomputeTeamSummary(team);
      }
    }
    return list;
  }

  function syncTagPlanFromSources() {
    var trackingRows = Array.isArray(state.tagTrackingRows) ? state.tagTrackingRows : [];
    var submissionRows = Array.isArray(state.tagExternalSubmissions) ? state.tagExternalSubmissions : [];
    var sourceSeason = pickTagTrackingSourceSeason(trackingRows);
    var cycleSeason = effectiveTagCycleSeason(sourceSeason || (state.ctx && state.ctx.year));
    var leagueId = safeStr(state.ctx && state.ctx.leagueId);
    var rows = trackingRows.filter(function (row) {
      return safeStr(row.source_season) === safeStr(sourceSeason) &&
        safeInt(row.is_tag_eligible, 0) === 1 &&
        (!leagueId || !safeStr(row.league_id) || safeStr(row.league_id) === leagueId);
    });
    rows.forEach(function (row) {
      row.cycle_season = cycleSeason;
      row.tag_salary = effectiveTagSalaryForRow(row);
      row.tag_formula = effectiveTagFormulaForRow(row);
    });

    var rowMapByPlayer = Object.create(null);
    rows.forEach(function (row) {
      rowMapByPlayer[tagRowKey(row.franchise_id, row.player_id)] = row;
    });

    var externalSubmissionMap = Object.create(null);
    submissionRows.forEach(function (row) {
      if (!row) return;
      if (safeStr(row.season) !== safeStr(cycleSeason)) return;
      if (leagueId && safeStr(row.league_id) && safeStr(row.league_id) !== leagueId) return;
      var key = buildTagSelectionKey(row.season, row.franchise_id, row.side);
      externalSubmissionMap[key] = row;
    });

    var localStore = loadLocalTagSubmissionStore();
    var localSubmissionMap = Object.create(null);
    Object.keys(localStore || {}).forEach(function (key) {
      var row = normalizeTagSubmissionEntry(localStore[key]);
      if (!row.player_id || !row.franchise_id) return;
      if (leagueId && safeStr(row.league_id) && safeStr(row.league_id) !== leagueId) return;
      if (safeStr(row.season) !== safeStr(cycleSeason)) return;
      localSubmissionMap[buildTagSelectionKey(row.season, row.franchise_id, row.side)] = row;
    });

    var merged = Object.create(null);
    Object.keys(externalSubmissionMap).forEach(function (key) {
      merged[key] = externalSubmissionMap[key];
    });
    state.tagData = {
      sourceSeason: sourceSeason,
      cycleSeason: cycleSeason,
      rows: rows,
      rowMapByPlayer: rowMapByPlayer,
      calcBreakdown: state.tagTrackingMeta && typeof state.tagTrackingMeta.calc_breakdown === "object" ? state.tagTrackingMeta.calc_breakdown : {},
      aavSnapshotWeek: safeStr(state.tagTrackingMeta && state.tagTrackingMeta.aav_snapshot_week),
      externalSubmissionsByKey: externalSubmissionMap,
      localSubmissionsByKey: localSubmissionMap,
      submissionsByKey: merged
    };
    applyTagOverlayToTeams(state.teams);
    assignPositionalContractRanks(state.teams);
  }

  function loadTagPlanData() {
    if (state.tagTrackingRows && state.tagExternalSubmissions) {
      syncTagPlanFromSources();
      return Promise.resolve(state.tagData);
    }
    if (state.tagDataPromise) return state.tagDataPromise;

    state.tagDataLoading = true;
    state.tagDataError = "";
    if (state.view === "tag") {
      renderToolbar();
      renderTeams();
    }

    state.tagDataPromise = Promise.all([
      fetchJson(resolveTagTrackingUrl(), { credentials: "omit", cache: "no-store" }).catch(function () { return {}; }),
      fetchJson(resolveTagSubmissionsUrl(), { credentials: "omit", cache: "no-store" }).catch(function () { return {}; })
    ]).then(function (parts) {
      var trackingPayload = parts[0] || {};
      var submissionsPayload = parts[1] || {};
      var trackingRowsRaw = Array.isArray(trackingPayload)
        ? trackingPayload
        : Array.isArray(trackingPayload.rows)
        ? trackingPayload.rows
        : Array.isArray(trackingPayload.tag_tracking)
        ? trackingPayload.tag_tracking
        : [];
      var submissionsRowsRaw = Array.isArray(submissionsPayload)
        ? submissionsPayload
        : Array.isArray(submissionsPayload.rows)
        ? submissionsPayload.rows
        : Array.isArray(submissionsPayload.submissions)
        ? submissionsPayload.submissions
        : [];

      state.tagTrackingRows = trackingRowsRaw.map(normalizeTagTrackingRow).filter(function (row) {
        return !!(row.player_id && row.franchise_id);
      });
      state.tagTrackingMeta = trackingPayload && trackingPayload.meta ? trackingPayload.meta : {};
      state.tagExternalSubmissions = submissionsRowsRaw.map(normalizeTagSubmissionEntry).filter(function (row) {
        return !!(row.player_id && row.franchise_id);
      });
      syncTagPlanFromSources();
      state.tagDataLoading = false;
      state.tagDataError = "";
      state.tagDataPromise = null;
      if (state.view === "tag") {
        renderToolbar();
        renderTeams();
      }
      return state.tagData;
    }).catch(function (err) {
      state.tagDataLoading = false;
      state.tagDataError = "Unable to load tag plan data. " + summarizeError(err);
      state.tagDataPromise = null;
      if (state.view === "tag") {
        renderToolbar();
        renderTeams();
      }
      throw err;
    });

    return state.tagDataPromise;
  }

  function pointsHistoryMeta() {
    return (state.pointsHistory && state.pointsHistory.meta) || {};
  }

  function historyFieldIndex(fields, name) {
    var list = Array.isArray(fields) ? fields : [];
    for (var i = 0; i < list.length; i += 1) {
      if (safeStr(list[i]) === safeStr(name)) return i;
    }
    return -1;
  }

  function pointsHistoryWeeklyFieldIndex(name) {
    return historyFieldIndex(pointsHistoryMeta().weekly_fields, name);
  }

  function weeklyHistoryFieldValue(row, fieldName, fallbackIndex) {
    if (!Array.isArray(row)) return null;
    var index = pointsHistoryWeeklyFieldIndex(fieldName);
    if (index < 0) index = safeInt(fallbackIndex, -1);
    if (index < 0 || index >= row.length) return null;
    return row[index];
  }

  function weeklyHistoryBucketLabel(row) {
    var bucketValue = weeklyHistoryFieldValue(row, "pos_bucket", -1);
    if (bucketValue == null || bucketValue === "") return "";
    var labelMap = pointsHistoryMeta().pos_bucket_codes || {};
    var mapped = labelMap[safeStr(bucketValue)];
    return safeStr(mapped != null ? mapped : bucketValue).toLowerCase();
  }

  function pointsHistoryPlayers() {
    return (state.pointsHistory && state.pointsHistory.players) || {};
  }

  function liveSeasonKey() {
    return safeStr(state.ctx && state.ctx.year);
  }

  function liveSeasonOverlayIsFresh() {
    var live = state.liveSeasonPoints;
    if (!live || safeStr(live.season) !== liveSeasonKey()) return false;
    return (Date.now() - safeInt(live.fetchedAtMs, 0)) < LIVE_POINTS_TTL_MS;
  }

  function rosteredHistorySeasonBounds() {
    if (!state.pointsHistory || !state.teams.length) return null;
    var minSeason = 0;
    var maxSeason = 0;
    for (var i = 0; i < state.teams.length; i += 1) {
      var players = state.teams[i] && state.teams[i].players ? state.teams[i].players : [];
      for (var j = 0; j < players.length; j += 1) {
        var record = playerPointsHistoryRecord(players[j]);
        if (!record || !record.y) continue;
        var seasons = Object.keys(record.y);
        for (var k = 0; k < seasons.length; k += 1) {
          var season = safeInt(seasons[k], 0);
          if (!season) continue;
          if (!minSeason || season < minSeason) minSeason = season;
          if (!maxSeason || season > maxSeason) maxSeason = season;
        }
      }
    }
    if (!minSeason || !maxSeason) return null;
    if (!siteIsOffseason()) {
      var liveSeason = safeInt(liveSeasonKey(), 0);
      if (liveSeason > maxSeason) maxSeason = liveSeason;
    }
    return {
      min: String(minSeason),
      max: String(maxSeason)
    };
  }

  function historySeasonsAscending() {
    var meta = pointsHistoryMeta();
    var raw = Array.isArray(meta.history_seasons) ? meta.history_seasons.slice() : [];
    if (state.pointYears && state.pointYears.length) {
      raw = raw.concat(state.pointYears);
    }
    var liveSeason = liveSeasonKey();
    if (liveSeason && !siteIsOffseason()) raw.push(liveSeason);
    raw = raw
      .map(function (year) { return safeStr(year); })
      .filter(function (year) { return !!year; });
    var seen = Object.create(null);
    raw = raw.filter(function (year) {
      if (seen[year]) return false;
      seen[year] = true;
      return true;
    });
    raw.sort(function (a, b) { return safeInt(a, 0) - safeInt(b, 0); });
    var bounds = rosteredHistorySeasonBounds();
    if (bounds) {
      raw = raw.filter(function (season) {
        var seasonNum = safeInt(season, 0);
        return seasonNum >= safeInt(bounds.min, 0) && seasonNum <= safeInt(bounds.max, 0);
      });
    }
    return raw;
  }

  function historySeasonsDescending() {
    return historySeasonsAscending().slice().reverse();
  }

  function historySeasonWeekMax(season) {
    var liveSeason = liveSeasonKey();
    if (
      safeStr(season) === liveSeason &&
      state.liveSeasonPoints &&
      safeStr(state.liveSeasonPoints.season) === liveSeason &&
      safeInt(state.liveSeasonPoints.weekMax, 0) > 0
    ) {
      return safeInt(state.liveSeasonPoints.weekMax, 0);
    }
    var meta = pointsHistoryMeta();
    var seasonKey = safeStr(season);
    var fromMeta = meta && meta.season_week_max ? safeInt(meta.season_week_max[seasonKey], 0) : 0;
    if (fromMeta > 0) return fromMeta;
    return MAX_SCORE_WEEKS;
  }

  function selectedHistoryYears() {
    var seasons = historySeasonsAscending();
    if (!seasons.length) return [];
    var start = safeStr(state.pointsHistoryYearStart || seasons[0]);
    var end = safeStr(state.pointsHistoryYearEnd || seasons[seasons.length - 1]);
    var startNum = safeInt(start, safeInt(seasons[0], 0));
    var endNum = safeInt(end, safeInt(seasons[seasons.length - 1], 0));
    if (startNum > endNum) {
      var swap = startNum;
      startNum = endNum;
      endNum = swap;
    }
    return seasons.filter(function (season) {
      var year = safeInt(season, 0);
      return year >= startNum && year <= endNum;
    });
  }

  function selectedHistoryWeeks() {
    var season = safeStr(state.pointsHistorySeason);
    var maxWeek = historySeasonWeekMax(season);
    var start = Math.max(1, Math.min(maxWeek, safeInt(state.pointsHistoryWeekStart, 1)));
    var end = Math.max(1, Math.min(maxWeek, safeInt(state.pointsHistoryWeekEnd, maxWeek)));
    if (start > end) {
      var swap = start;
      start = end;
      end = swap;
    }
    var weeks = [];
    for (var i = start; i <= end; i += 1) weeks.push(i);
    return weeks;
  }

  function selectionNeedsLiveSeasonOverlay() {
    var liveSeason = liveSeasonKey();
    if (!liveSeason) return false;
    if (state.pointsHistoryMode === "weekly") {
      return safeStr(state.pointsHistorySeason) === liveSeason;
    }
    return selectedHistoryYears().indexOf(liveSeason) !== -1;
  }

  function currentPointsRangeLabel() {
    if (state.pointsHistoryMode === "weekly") {
      var season = safeStr(state.pointsHistorySeason);
      var weeks = selectedHistoryWeeks();
      if (!season || !weeks.length) return "Weekly history";
      if (weeks.length === 1) return season + " Week " + weeks[0];
      return season + " Weeks " + weeks[0] + "-" + weeks[weeks.length - 1];
    }

    var years = selectedHistoryYears();
    if (!years.length) return "Yearly history";
    if (years.length === 1) return years[0] + " season";
    return years[0] + "-" + years[years.length - 1] + " seasons";
  }

  function formatRank(rank) {
    var value = safeInt(rank, 0);
    return value > 0 ? ("#" + value) : "—";
  }

  function formatStarted(value) {
    if (value === 1 || value === true) return "Start";
    if (value === 0 || value === false) return "Bench";
    return "—";
  }

  function formatStartRatio(starts, appearances) {
    var startCount = Math.max(0, safeInt(starts, 0));
    var playedCount = Math.max(0, safeInt(appearances, 0));
    if (playedCount <= 0) return "—";
    return String(startCount) + "/" + String(playedCount);
  }

  function formatYesNo(value) {
    if (value === 1 || value === true) return "Yes";
    if (value === 0 || value === false) return "No";
    return "—";
  }

  function formatTier(value) {
    var tier = safeStr(value).toLowerCase();
    if (!tier) return "—";
    if (tier === "elite") return "Elite";
    if (tier === "plus") return "Plus";
    if (tier === "neutral") return "Neutral";
    if (tier === "dud") return "Dud";
    return tier.charAt(0).toUpperCase() + tier.slice(1);
  }

  function historyBadgeHtml(text, toneClass, title) {
    var label = safeStr(text) || "—";
    var cls = "rwb-points-history-badge" + (toneClass ? (" " + toneClass) : "");
    return '<span class="' + escapeHtml(cls) + '"' + (title ? ' title="' + escapeHtml(title) + '"' : "") + '>' + escapeHtml(label) + '</span>';
  }

  function posScoreBadgeHtml(value) {
    if (value == null || value === "") return "—";
    var num = Number(value);
    if (!isFinite(num)) return "—";
    var rounded = Math.round(num * 100) / 100;
    if (Math.abs(rounded) < 0.005) rounded = 0;
    var display = Math.abs(rounded).toFixed(2);
    var toneClass = "is-neutral";
    if (rounded > 0) toneClass = "is-positive";
    else if (rounded < 0) toneClass = "is-negative";
    return historyBadgeHtml(display, toneClass, rounded > 0 ? ("+" + display) : (rounded < 0 ? ("-" + display) : display));
  }

  function startedBadgeHtml(value) {
    if (value == null || value === "") return "—";
    var started = safeInt(value, -1);
    if (started === 1) return historyBadgeHtml("Start", "is-start");
    if (started === 0) return historyBadgeHtml("Bench", "is-bench");
    return "—";
  }

  function tierBadgeHtml(value) {
    var tier = safeStr(value).toLowerCase();
    if (!tier) return "—";
    var toneClass = "is-neutral";
    if (tier === "elite") toneClass = "is-elite";
    else if (tier === "dud") toneClass = "is-dud";
    return historyBadgeHtml(formatTier(tier), toneClass);
  }

  function formatEliteNeutralDudSummary(eliteWeeks, neutralWeeks, dudWeeks) {
    return [
      String(Math.max(0, safeInt(eliteWeeks, 0))),
      String(Math.max(0, safeInt(neutralWeeks, 0))),
      String(Math.max(0, safeInt(dudWeeks, 0)))
    ].join(" / ");
  }

  function pointsStatWithRankHtml(valueText, rank) {
    var text = safeStr(valueText);
    var rankValue = safeInt(rank, 0);
    if (!text || text === "—" || rankValue <= 0) return escapeHtml(text || "—");
    return (
      '<div class="rwb-points-stat-wrap">' +
        '<span class="rwb-points-stat-main">' + escapeHtml(text) + '</span>' +
        '<span class="rwb-points-stat-sub">' + escapeHtml(formatRank(rankValue)) + '</span>' +
      '</div>'
    );
  }

  function compactContractAmount(amount) {
    var dollars = Math.round(safeNum(amount, 0));
    if (dollars <= 0) return "—";
    return formatContractK(dollars);
  }

  function compactContractAmountAllowZero(amount) {
    return formatContractK(Math.max(0, Math.round(safeNum(amount, 0))));
  }

  function compactContractValueWithRankHtml(amount, rank) {
    return pointsStatWithRankHtml(compactContractAmount(amount), rank);
  }

  function compactContractValueWithRankText(amount, rank) {
    var valueText = compactContractAmount(amount);
    var rankValue = safeInt(rank, 0);
    if (valueText === "—") return "—";
    if (rankValue <= 0) return valueText;
    return valueText + " " + formatRank(rankValue);
  }

  // ── Taxi-aware salary/amount formatters ────────────────────────────
  // Universal site rule (per Keith): taxi salaries DON'T count vs the cap
  // but they're real money and should always be visible. For active
  // players a zero salary is rendered as "—" (meaningful empty), but for
  // taxi players we always render the dollar value so trade-value math
  // is unambiguous. Falls through to the standard formatter when not
  // taxi so nothing else changes.
  function taxiAwareSalaryHtml(player, amount, rank) {
    if (player && player.isTaxi) {
      return pointsStatWithRankHtml(compactContractAmountAllowZero(amount), rank);
    }
    return compactContractValueWithRankHtml(amount, rank);
  }
  function taxiAwareSalaryText(player, amount, rank) {
    if (player && player.isTaxi) {
      var valueText = compactContractAmountAllowZero(amount);
      var rankValue = safeInt(rank, 0);
      if (rankValue <= 0) return valueText;
      return valueText + " " + formatRank(rankValue);
    }
    return compactContractValueWithRankText(amount, rank);
  }
  function taxiAwareAmountText(player, amount) {
    if (player && player.isTaxi) return compactContractAmountAllowZero(amount);
    return compactContractAmount(amount);
  }

  function capPenaltyAmountForPlayer(player) {
    var est = dropPenaltyEstimate(player);
    return est && est.unpriced ? NaN : safeInt(est && est.amount, 0);   // NaN = under review, never a $0
  }
  // The modal's Cap Penalty metric and the drop confirmation's penalty lines — "under review" for an unpriced drop, never $0.
  function capPenaltyMetricText(penalty) {
    return penalty && penalty.unpriced ? "Under review" : money(penalty && penalty.amount);
  }
  function dropConfirmPenaltyText(penalty) {
    return penalty && penalty.unpriced
      ? "\n\nCap penalty: under review — not yet priced. It is NOT $0.\n" + safeStr(penalty.note)
      : "\n\nEstimated cap penalty: " + money(penalty && penalty.amount) + "\n" + safeStr(penalty && penalty.note);
  }
  // A penalty cell's text: compact amount, or "under review" for an unpriced drop.
  function capPenaltyCellText(amount) {
    return Number.isFinite(amount) ? compactContractAmountAllowZero(amount) : "under review";
  }

  function isCurrentMobile() {
    return !!(window.matchMedia && window.matchMedia("(max-width: 760px)").matches);
  }

  function detectContext() {
    var out = {
      leagueId: "",
      year: "",
      franchiseId: "",
      hostOrigin: window.location.origin
    };
    try {
      var u = new URL(window.location.href || "");
      out.leagueId = safeStr(
        u.searchParams.get("L") ||
        window.UPS_RWB_LEAGUE_ID ||
        window.league_id ||
        window.LEAGUE_ID ||
        ""
      ).replace(/\D/g, "");
      out.year = safeStr(
        u.searchParams.get("YEAR") ||
        window.UPS_RWB_YEAR ||
        window.year ||
        window.YEAR ||
        ""
      ).replace(/\D/g, "");
      if (!out.year) {
        var pathYear = safeStr(u.pathname).match(/\/(\d{4})\//);
        if (pathYear && pathYear[1]) out.year = pathYear[1];
      }
      if (!out.leagueId) {
        var pathLeague = safeStr(u.pathname).match(/\/home\/(\d+)(?:\/|$)/i);
        if (pathLeague && pathLeague[1]) out.leagueId = pathLeague[1];
      }

      out.franchiseId = pad4(
        u.searchParams.get("FRANCHISE_ID") ||
        u.searchParams.get("FRANCHISE") ||
        u.searchParams.get("F") ||
        window.FRANCHISE_ID ||
        window.franchise_id ||
        window.franchiseId ||
        window.fid ||
        ""
      );
    } catch (e) {}

    if (!out.year) out.year = String(new Date().getFullYear());
    if (!out.franchiseId || out.franchiseId === "0000") {
      out.franchiseId = getFranchiseIdFromCookies(out.leagueId, out.year);
    }

    return out;
  }

  function storageKey(name) {
    return storagePrefix + ":" + name;
  }

  function readStorage(name, fallback) {
    try {
      var raw = sessionStorage.getItem(storageKey(name));
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function writeStorage(name, value) {
    try {
      sessionStorage.setItem(storageKey(name), JSON.stringify(value));
    } catch (e) {}
  }

  function readLocalJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeLocalJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value || {}));
    } catch (e) {}
  }

  function readCookie(name) {
    try {
      var raw = safeStr(document.cookie || "");
      if (!raw) return "";
      var parts = raw.split(";");
      for (var i = 0; i < parts.length; i += 1) {
        var p = safeStr(parts[i]);
        if (!p) continue;
        var eq = p.indexOf("=");
        if (eq < 0) continue;
        var key = safeStr(p.slice(0, eq));
        if (key !== name) continue;
        return decodeURIComponent(p.slice(eq + 1));
      }
    } catch (e) {}
    return "";
  }

  function resolveApiKey() {
    var candidates = [
      window.UPS_MFL_APIKEY,
      window.MFL_APIKEY,
      window.APIKEY,
      readCookie("MFL_APIKEY")
    ];
    for (var i = 0; i < candidates.length; i += 1) {
      var k = safeStr(candidates[i]);
      if (k) return k;
    }
    return "";
  }

  function buildExportUrl(origin, year, type, params) {
    var url;
    try {
      url = new URL(String(origin || window.location.origin).replace(/\/$/, "") + "/" + encodeURIComponent(year) + "/export");
    } catch (e) {
      url = new URL(window.location.origin + "/" + encodeURIComponent(year) + "/export");
    }

    url.searchParams.set("TYPE", type);
    url.searchParams.set("JSON", "1");

    var apiKey = resolveApiKey();
    if (apiKey) url.searchParams.set("APIKEY", apiKey);

    var obj = params || {};
    Object.keys(obj).forEach(function (key) {
      var val = obj[key];
      if (val == null || val === "") return;
      url.searchParams.set(key, String(val));
    });

    return url.toString();
  }

  function buildApiExportUrl(year, type, params) {
    return buildExportUrl("https://api.myfantasyleague.com", year, type, params);
  }

  function fetchJson(url) {
    var opts = arguments.length > 1 && arguments[1] ? arguments[1] : {};
    return fetch(url, {
      credentials: opts.credentials || "include",
      cache: opts.cache || "no-store",
      headers: opts.headers || {}
    }).then(function (res) {
      return res.text().then(function (text) {
        if (!res.ok) throw new Error("HTTP " + res.status + " for " + url);
        try {
          return JSON.parse(text || "{}");
        } catch (e) {
          throw new Error("Invalid JSON from " + url);
        }
      });
    });
  }

  function fetchLeagueExportWithApiFallback(ctx, seasonStr, type, params) {
    var hostUrl = buildExportUrl(ctx.hostOrigin, seasonStr, type, params);
    var apiUrl = buildApiExportUrl(seasonStr, type, params);

    return fetchJson(hostUrl, { credentials: "include" })
      .catch(function () {
        return fetchJson(apiUrl, { credentials: "omit" });
      });
  }

  function resolveWorkerApiEndpoint() {
    var candidates = [
      window.UPS_RWB_API,
      window.UPS_ROSTER_WORKBENCH_API,
      window.UPS_RWB_API_BASE,
      window.UPS_ROSTER_WORKBENCH_API_BASE
    ];
    for (var i = 0; i < candidates.length; i += 1) {
      var raw = safeStr(candidates[i]);
      if (!raw) continue;
      try {
        var u = new URL(raw, window.location.href);
        if (!/\/roster-workbench\/?$/i.test(safeStr(u.pathname))) {
          u.pathname = safeStr(u.pathname).replace(/\/+$/, "") + "/roster-workbench";
        }
        return u.toString();
      } catch (e) {
        return raw;
      }
    }
    return "https://upsmflproduction.keith-creelman.workers.dev/roster-workbench";
  }

  // ── Pre-season acquisition ladder (MYAC -> MYM -> Extension) ────────────
  // Server-resolved via /api/league-events, the SAME endpoint and SAME
  // response shape desktop front_office.js (loadContractDeadline) and mobile
  // front_office_actions.js (app.js fetchContractCalendar) already read — see
  // worker/src/league_events_ladder.js contractLadderStage. Not recomputed
  // client-side: two independent client copies of this boundary is exactly
  // what dropped `Ext:` from nine contracts on 2026-08-22 (one of three
  // writers never received a fix). This file is the third writer; it now
  // reads the same stamp instead of adding a fourth copy.
  //
  // Raw week_kickoffs values from the worker are unix SECONDS (see
  // worker/src/index.js nflWeekFirstKickoffUnix) — mirrors front_office.js
  // kickoffMsFromFO / mobile app.js kickoffMsFrom exactly.
  function kickoffMsFromRW(map, week) {
    var v = map ? map[String(week)] : null;
    var n = typeof v === "number" ? v : parseInt(v, 10);
    return isFinite(n) && n > 0 ? n * 1000 : null;
  }

  function contractLadderApiUrl(season) {
    try {
      var origin = new URL(resolveWorkerApiEndpoint(), window.location.href).origin;
      return origin + "/api/league-events?season=" + encodeURIComponent(season) + "&from=all&limit=50&kickoffs=1,3,5";
    } catch (e) {
      return null;
    }
  }

  // Fetched once per refreshData() cycle, ahead of renderTeams() (see
  // refreshData below), so the ladder stamp is in state before any row's
  // eligibility is computed — never a stale-then-correct flash.
  //
  // FAIL-CLOSED on any failure: state.contractLadderServer stays/becomes null,
  // which isPreseasonWwPickupRW/rosterContractEligibility already treat as
  // "unresolved" (never an open window).
  function loadContractLadder(season) {
    var url = contractLadderApiUrl(season);
    if (!url) { state.contractLadderServer = null; state.weekKickoffs = { 1: null, 3: null, 5: null }; return Promise.resolve(null); }
    return fetchJson(url, { credentials: "omit" })
      .then(function (data) {
        state.contractLadderServer = (data && data.contract_ladder) || null;
        var ko = (data && data.week_kickoffs) || null;
        state.weekKickoffs = { 1: kickoffMsFromRW(ko, 1), 3: kickoffMsFromRW(ko, 3), 5: kickoffMsFromRW(ko, 5) };
      })
      .catch(function () {
        state.contractLadderServer = null;
        state.weekKickoffs = { 1: null, 3: null, 5: null };
      });
  }

  // Which rung is open RIGHT NOW. League-wide boundaries only (no per-player
  // input) — verbatim-shape mirror of desktop's contractLadderStageFO_desktop
  // / mobile's contractLadderStageFO. FAIL-CLOSED: an absent or unresolved
  // stamp is "unresolved", never a rung.
  function contractLadderStageRW() {
    var srv = state.contractLadderServer || null;
    var stage = String((srv && srv.stage) || "").toLowerCase();
    var UNRESOLVED = { stage: "unresolved", endMs: null };
    if (!stage || stage === "unresolved") return UNRESOLVED;
    if (stage === "closed") return { stage: "closed", endMs: null };
    if (stage === "myac" || stage === "mym" || stage === "extension") {
      var endMs = null;
      var n = srv && srv.end_unix;
      if (typeof n === "number" && isFinite(n) && n > 0) endMs = n * 1000;
      return { stage: stage, endMs: endMs };
    }
    return UNRESOLVED;
  }

  // Is THIS player on the PRE-SEASON waiver rung of the ladder? Returns
  // "yes" | "no" | "unknown". Verbatim-as-possible port of desktop's
  // isPreseasonWwPickupFO / mobile's preseasonWwClassFO. Classified off the
  // CONTRACT STATUS MFL actually holds ("Vet-WW", "Vet-WW-BL", "Rookie-WW")
  // plus the acquisition date — NOT off the acquisition label alone, which
  // comes from a commish-maintained static JSON that cannot contain a claim
  // made this summer.
  //
  // "unknown" whenever Week 1's kickoff instant or this player's acquisition
  // instant cannot be established — never guessed.
  function isPreseasonWwPickupRW(player) {
    var status = safeStr(player && player.type).toLowerCase();
    if (!/\bww\b/.test(status)) return "no";
    if (status.indexOf("tag") !== -1) return "no";
    if (safeInt(player && player.years, 0) !== 1) return "no";
    // CL is the ORIGINAL contract length and never decays (a converted MYAC
    // writes CL 2/CL 3 and keeps the WW status token) — CL===1 is "still on
    // the 1-year default"; CL 2/3 is an already-converted deal, past this
    // ladder entirely.
    if (parseContractLengthValue(player && player.special) !== 1) return "no";
    if (rookieOptionActionEligible(player)) return "no";
    // A WW contract that changed hands by TRADE was not acquired on waivers
    // by its current owner — the §C4 trade clock applies, not this ladder.
    if (safeStr(player && player.acquisitionTypeLabel).toLowerCase().indexOf("trade") !== -1) return "no";

    // state.weekKickoffs already holds ms instants (converted once in
    // loadContractLadder) — not the raw unix-seconds map kickoffMsFromRW expects.
    var startMs = (state.weekKickoffs && state.weekKickoffs[1]) || null;
    // Exact acquisition instant when available (acquisitionDateTime, this
    // file's own field for it — see acquisitionDateLabelForPlayer); otherwise
    // noon ET of the acquisition day, the same fallback convention desktop
    // and mobile use.
    var acqMs = (function () {
      try {
        var dt = safeStr(player && player.acquisitionDateTime);
        if (dt) { var d1 = new Date(dt); if (!isNaN(d1.getTime())) return d1.getTime(); }
        var raw = safeStr(player && player.acquisitionDate).slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
        var d2 = new Date(raw + "T12:00:00-04:00");
        return isNaN(d2.getTime()) ? null : d2.getTime();
      } catch (e) { return null; }
    })();
    if (acqMs != null) {
      if (startMs == null) return "unknown";           // can't place the pickup
      return acqMs < startMs ? "yes" : "no";            // "no" = in-season path
    }
    // No acquisition date. Before Week 1 there is nothing to resolve — a WW
    // contract on the roster today cannot have been acquired in a week that
    // hasn't started. On or after Week 1 we genuinely don't know which rule
    // applies.
    if (startMs == null) return "unknown";
    return Date.now() < startMs ? "yes" : "unknown";
  }

  function resolveWorkerActionEndpoint() {
    try {
      var u = new URL(resolveWorkerApiEndpoint(), window.location.href);
      if (!/\/roster-workbench\/?$/i.test(safeStr(u.pathname))) {
        u.pathname = safeStr(u.pathname).replace(/\/+$/, "") + "/roster-workbench";
      }
      u.pathname = safeStr(u.pathname).replace(/\/roster-workbench\/?$/i, "/roster-workbench/action");
      return u.toString();
    } catch (e) {
      return safeStr(resolveWorkerApiEndpoint()).replace(/\/roster-workbench\/?$/i, "/roster-workbench/action");
    }
  }

  function resolveWorkerContractUpdateEndpoint() {
    var candidates = [
      window.UPS_COMMISH_CONTRACT_UPDATE_URL,
      window.UPS_CONTRACT_UPDATE_API,
      window.UPS_CCC_CONTRACT_UPDATE_URL
    ];
    for (var i = 0; i < candidates.length; i += 1) {
      var raw = safeStr(candidates[i]);
      if (!raw) continue;
      return raw;
    }
    try {
      var u = new URL(resolveWorkerApiEndpoint(), window.location.href);
      if (/\/roster-workbench(?:\/action)?\/?$/i.test(safeStr(u.pathname))) {
        u.pathname = safeStr(u.pathname).replace(/\/roster-workbench(?:\/action)?\/?$/i, "/commish-contract-update");
      } else {
        u.pathname = safeStr(u.pathname).replace(/\/+$/, "") + "/commish-contract-update";
      }
      return u.toString();
    } catch (e) {
      var raw = safeStr(resolveWorkerApiEndpoint());
      if (/\/roster-workbench(?:\/action)?\/?$/i.test(raw)) {
        return raw.replace(/\/roster-workbench(?:\/action)?\/?$/i, "/commish-contract-update");
      }
      return raw.replace(/\/+$/, "") + "/commish-contract-update";
    }
  }

  function resolveWorkerRestructureEndpoint() {
    var candidates = [
      window.UPS_OFFER_RESTRUCTURE_URL,
      window.UPS_RESTRUCTURE_API,
      window.UPS_CCC_RESTRUCTURE_URL
    ];
    for (var i = 0; i < candidates.length; i += 1) {
      var raw = safeStr(candidates[i]);
      if (!raw) continue;
      return raw;
    }
    try {
      var u = new URL(resolveWorkerApiEndpoint(), window.location.href);
      if (/\/roster-workbench(?:\/action)?\/?$/i.test(safeStr(u.pathname))) {
        u.pathname = safeStr(u.pathname).replace(/\/roster-workbench(?:\/action)?\/?$/i, "/offer-restructure");
      } else {
        u.pathname = safeStr(u.pathname).replace(/\/+$/, "") + "/offer-restructure";
      }
      return u.toString();
    } catch (e) {
      var rawApi = safeStr(resolveWorkerApiEndpoint());
      if (/\/roster-workbench(?:\/action)?\/?$/i.test(rawApi)) {
        return rawApi.replace(/\/roster-workbench(?:\/action)?\/?$/i, "/offer-restructure");
      }
      return rawApi.replace(/\/+$/, "") + "/offer-restructure";
    }
  }

  function resolveWorkerAdminStateEndpoint() {
    try {
      var u = new URL(resolveWorkerApiEndpoint(), window.location.href);
      if (/\/roster-workbench(?:\/action)?\/?$/i.test(safeStr(u.pathname))) {
        u.pathname = safeStr(u.pathname).replace(/\/roster-workbench(?:\/action)?\/?$/i, "/roster-workbench/admin-state");
      } else {
        u.pathname = safeStr(u.pathname).replace(/\/+$/, "") + "/roster-workbench/admin-state";
      }
      return u.toString();
    } catch (e) {
      var raw = safeStr(resolveWorkerApiEndpoint());
      if (/\/roster-workbench(?:\/action)?\/?$/i.test(raw)) {
        return raw.replace(/\/roster-workbench(?:\/action)?\/?$/i, "/roster-workbench/admin-state");
      }
      return raw.replace(/\/+$/, "") + "/roster-workbench/admin-state";
    }
  }

  function appendViewerSessionQuery(url) {
    var next = new URL(url.toString(), window.location.href);
    var mflUserId = readCookie("MFL_USER_ID");
    var apiKey = resolveApiKey();
    if (mflUserId) next.searchParams.set("MFL_USER_ID", mflUserId);
    if (apiKey) next.searchParams.set("APIKEY", apiKey);
    return next;
  }

  function loadViewerAdminState(ctx) {
    if (!ctx || !ctx.leagueId || !ctx.year) {
      state.viewerIsAdmin = false;
      state.viewerAdminReason = "";
      state.viewerAdminReady = true;
      state.viewerCommishFranchiseId = "";
      return Promise.resolve({
        ok: false,
        isAdmin: false,
        reason: "Missing league context",
        commishFranchiseId: ""
      });
    }

    var url = appendViewerSessionQuery(resolveWorkerAdminStateEndpoint());
    url.searchParams.set("L", safeStr(ctx.leagueId));
    url.searchParams.set("YEAR", safeStr(ctx.year));
    return fetchJson(url.toString(), { credentials: "omit", cache: "no-store" }).then(function (payload) {
      state.viewerIsAdmin = !!(payload && payload.ok && payload.isAdmin);
      state.viewerAdminReason = safeStr(payload && payload.reason);
      state.viewerAdminReady = true;
      state.viewerCommishFranchiseId = pad4(payload && payload.commishFranchiseId);
      return payload || {};
    }).catch(function (err) {
      state.viewerIsAdmin = false;
      state.viewerAdminReason = "Unable to verify commissioner access. " + summarizeError(err);
      state.viewerAdminReady = true;
      state.viewerCommishFranchiseId = "";
      return {
        ok: false,
        isAdmin: false,
        reason: state.viewerAdminReason,
        commishFranchiseId: ""
      };
    });
  }

  function useDirectMflMode() {
    var globals = [window.UPS_RWB_DIRECT_MFL, window.UPS_ROSTER_WORKBENCH_DIRECT_MFL];
    for (var i = 0; i < globals.length; i += 1) {
      if (globals[i] == null) continue;
      return parseBool(globals[i], false);
    }
    try {
      var u = new URL(window.location.href || "");
      var q = u.searchParams.get("DIRECT_MFL") ||
        u.searchParams.get("UPS_RWB_DIRECT_MFL") ||
        u.searchParams.get("UPS_ROSTER_WORKBENCH_DIRECT_MFL");
      if (q != null && q !== "") return parseBool(q, false);
    } catch (e) {}
    return false;
  }

  function toScoreMap(payload) {
    var map = Object.create(null);
    var root = payload && payload.playerScores;
    var rows = asArray(root && root.playerScore);
    for (var i = 0; i < rows.length; i += 1) {
      var row = rows[i] || {};
      var id = safeStr(row.id);
      if (!id) continue;
      map[id] = safeNum(row.score, 0);
    }
    return map;
  }

  function toByeMap(payload) {
    var map = Object.create(null);
    var root = payload && payload.nflByeWeeks;
    var teams = asArray(root && root.team);
    for (var i = 0; i < teams.length; i += 1) {
      var team = teams[i] || {};
      var id = safeStr(team.id).toUpperCase();
      if (!id) continue;
      map[id] = safeStr(team.bye_week);
    }
    return map;
  }

  function toSalaryMap(payload, rosteredPlayerIds) {
    var map = Object.create(null);
    var rosterSet = null;
    if (rosteredPlayerIds) {
      rosterSet = Object.create(null);
      for (var r = 0; r < rosteredPlayerIds.length; r += 1) {
        rosterSet[safeStr(rosteredPlayerIds[r])] = true;
      }
    }
    var root = payload && payload.salaries;
    var unit = root && root.leagueUnit;
    var rows = asArray(unit && unit.player);
    for (var i = 0; i < rows.length; i += 1) {
      var row = rows[i] || {};
      var id = safeStr(row.id);
      if (!id || id === "0000") continue;
      var rawYears = safeStr(row.contractYear);
      var yearsInt = rawYears ? safeInt(rawYears, 0) : 0;
      // Skip players with no years remaining — expired/off-roster
      if (yearsInt <= 0) continue;
      // Skip players not on any roster (salary ghost entries)
      if (rosterSet && !rosterSet[id]) continue;
      var rawSalary = safeStr(row.salary);
      var rawType = safeStr(row.contractStatus);
      var rawSpecial = safeStr(row.contractInfo);
      if (!rawSalary && !rawYears && !rawType && !rawSpecial) continue;
      map[id] = {
        salary: rawSalary ? parseMoney(rawSalary) : null,
        years: yearsInt,
        type: rawType || null,
        special: rawSpecial || null
      };
    }
    return map;
  }

  function salaryAdjustmentRowFromNode(node) {
    if (!node || typeof node !== "object" || Array.isArray(node)) return null;
    var hasFranchiseField =
      node.franchise_id != null ||
      node.franchiseId != null ||
      node.franchise != null ||
      node.franchiseid != null;
    var hasAmountField =
      node.amount != null ||
      node.value != null ||
      node.adjustment != null;
    if (!hasFranchiseField || !hasAmountField) return null;

    var rawFranchiseId =
      node.franchise_id != null ? node.franchise_id :
      node.franchiseId != null ? node.franchiseId :
      node.franchise != null ? node.franchise :
      node.franchiseid != null ? node.franchiseid : "";
    var rawAmount =
      node.amount != null ? node.amount :
      node.value != null ? node.value :
      node.adjustment != null ? node.adjustment : "";
    var franchiseId = pad4(rawFranchiseId);
    if (!franchiseId) return null;

    var rawText = safeStr(rawAmount);
    if (!rawText) return null;
    var numeric = Number(rawText.replace(/[^0-9.-]/g, ""));
    if (!isFinite(numeric)) return null;
    var amount = Math.abs(numeric) < 1000 ? Math.round(numeric * 1000) : Math.round(numeric);

    return {
      franchise_id: franchiseId,
      amount: amount,
      explanation: safeStr(node.description || node.explanation || node.note || node.notes || node.reason || "")
    };
  }

  function emptySalaryAdjustmentBreakdown() {
    return {
      cutPlayers: 0,
      tradedSalary: 0,
      other: 0
    };
  }

  function cloneSalaryAdjustmentBreakdown(input) {
    var source = input || emptySalaryAdjustmentBreakdown();
    return {
      cutPlayers: safeInt(source.cutPlayers, 0),
      tradedSalary: safeInt(source.tradedSalary, 0),
      other: safeInt(source.other, 0)
    };
  }

  function salaryAdjustmentCategory(explanation) {
    var text = safeStr(explanation).toLowerCase();
    if (!text) return "other";
    if (
      text.indexOf("type=trade") !== -1 ||
      text.indexOf("tradedsalary") !== -1 ||
      text.indexOf("traded salary") !== -1 ||
      text.indexOf("trade salary") !== -1 ||
      text.indexOf("trade settlement") !== -1 ||
      text.indexOf("trade") !== -1
    ) {
      return "tradedSalary";
    }
    if (
      text.indexOf("type=cut") !== -1 ||
      text.indexOf("cap_penalt") !== -1 ||
      text.indexOf("cap penalty") !== -1 ||
      text.indexOf("dead cap") !== -1 ||
      text.indexOf("cut") !== -1 ||
      text.indexOf("drop") !== -1
    ) {
      return "cutPlayers";
    }
    return "other";
  }

  function normalizeSalaryAdjustmentBreakdownPayload(payload, totalFallback) {
    var breakdown = emptySalaryAdjustmentBreakdown();
    if (payload && typeof payload === "object") {
      breakdown.cutPlayers = safeInt(
        payload.cutPlayers != null ? payload.cutPlayers :
        (payload.cut_players_dollars != null ? payload.cut_players_dollars :
        (payload.capPenalty != null ? payload.capPenalty : payload.cap_penalty_dollars)),
        0
      );
      breakdown.tradedSalary = safeInt(
        payload.tradedSalary != null ? payload.tradedSalary :
        (payload.traded_salary_dollars != null ? payload.traded_salary_dollars :
        (payload.trade != null ? payload.trade : payload.trade_dollars)),
        0
      );
      breakdown.other = safeInt(
        payload.other != null ? payload.other :
        (payload.other_dollars != null ? payload.other_dollars : payload.misc),
        0
      );
    }
    var total = safeInt(totalFallback, 0);
    var summed = breakdown.cutPlayers + breakdown.tradedSalary + breakdown.other;
    if (summed === 0 && total !== 0) {
      breakdown.other = total;
    } else if (summed !== total) {
      breakdown.other += (total - summed);
    }
    return breakdown;
  }

  function collectSalaryAdjustmentRows(node, out) {
    if (!out) out = [];
    if (!node) return out;
    if (Array.isArray(node)) {
      for (var i = 0; i < node.length; i += 1) collectSalaryAdjustmentRows(node[i], out);
      return out;
    }
    if (typeof node !== "object") return out;

    var direct = salaryAdjustmentRowFromNode(node);
    if (direct) {
      out.push(direct);
      return out;
    }

    var candidates = [
      node.salary_adjustment,
      node.salaryAdjustment,
      node.salary_adjustments,
      node.salaryAdjustments,
      node.leagueUnit,
      node.franchise,
      node.franchises
    ];
    for (var c = 0; c < candidates.length; c += 1) {
      if (candidates[c] != null) collectSalaryAdjustmentRows(candidates[c], out);
    }
    return out;
  }

  function toSalaryAdjustmentSummary(payload) {
    var rows = collectSalaryAdjustmentRows(
      (payload && (payload.salaryAdjustments || payload.salaryadjustments)) || payload || {},
      []
    );
    var byFranchise = Object.create(null);
    var breakdownByFranchise = Object.create(null);
    for (var i = 0; i < rows.length; i += 1) {
      var row = rows[i] || {};
      var fid = pad4(row.franchise_id);
      if (!fid) continue;
      if (!breakdownByFranchise[fid]) breakdownByFranchise[fid] = emptySalaryAdjustmentBreakdown();
      byFranchise[fid] = safeInt(byFranchise[fid], 0) + safeInt(row.amount, 0);
      breakdownByFranchise[fid][salaryAdjustmentCategory(row.explanation)] += safeInt(row.amount, 0);
    }
    return {
      byFranchise: byFranchise,
      breakdownByFranchise: breakdownByFranchise
    };
  }

  function reportSalaryAdjustmentBucket(row) {
    var bucket = safeStr(row && row.bucket).toLowerCase();
    if (bucket === "traded_salary" || bucket === "cut_players" || bucket === "other") return bucket;
    var adjustmentType = safeStr(row && row.adjustment_type).toUpperCase();
    if (adjustmentType === "TRADED_SALARY") return "traded_salary";
    if (adjustmentType === "DROP_PENALTY_CANDIDATE") return "cut_players";
    return "other";
  }

  function reportSalaryAdjustmentImportEligible(row) {
    if (!row || typeof row !== "object") return false;
    if (row.import_eligible != null) {
      var raw = row.import_eligible;
      if (raw === true || raw === 1) return true;
      var text = safeStr(raw).toLowerCase();
      return text === "true" || text === "1" || text === "yes";
    }
    var status = safeStr(row.status).toLowerCase();
    var amount = safeInt(row.amount, 0);
    if (!amount) return false;
    if (status === "review_required") return false;
    return reportSalaryAdjustmentBucket(row) === "traded_salary" || reportSalaryAdjustmentBucket(row) === "cut_players";
  }

  function formatDropDate(dtStr) {
    var text = safeStr(dtStr);
    if (!text) return "";
    var parts = text.split(/[\sT]/);
    if (!parts[0]) return "";
    var dateParts = parts[0].split("-");
    if (dateParts.length < 3) return parts[0];
    return dateParts[1] + "/" + dateParts[2] + "/" + dateParts[0];
  }

  function formatDropPenaltyDescription(row) {
    if (!row) return safeStr(row && row.description);
    var candidateRule = safeStr(row.candidate_rule);
    var adjType = safeStr(row.adjustment_type).toUpperCase();
    if (adjType !== "DROP_PENALTY_CANDIDATE" || !candidateRule) {
      return safeStr(row.description);
    }
    var dropDate = formatDropDate(row.transaction_datetime_et);
    var penalty = safeInt(row.penalty_amount || row.amount, 0);
    var tcv = safeInt(row.pre_drop_tcv, 0);
    var contractLength = safeInt(row.pre_drop_contract_length, 0);
    var contractYear = safeInt(row.pre_drop_contract_year, 0);
    var yearsRemaining = contractYear > 0 ? contractYear : Math.max(1, contractLength);

    if (candidateRule === "waiver_35pct") {
      var salary = safeInt(row.pre_drop_salary, 0);
      return "Waiver pickup, salary = " + money(salary) + ". 35% penalty = " + money(penalty) + ". Dropped on " + (dropDate || "unknown") + ".";
    }
    if (tcv > 0 && tcv <= 4000) {
      // TCV < $5K contracts: fixed $1K penalty
      return contractLength + "-year, " + money(tcv) + " contract. " +
        "Years remaining = " + yearsRemaining + ". " +
        "TCV < $5K rule: fixed cap penalty = $1,000. " +
        "Dropped on " + (dropDate || "unknown") + ".";
    }
    var guarantee = safeInt(row.original_guarantee, 0);
    var earned = safeInt(row.total_salary_earned, 0);
    return contractLength + "-year, " + money(tcv) + " contract. " +
      "GTD = " + money(guarantee) + ". " +
      "Earned = " + money(earned) + ". " +
      "Penalty = " + money(penalty) + ". " +
      "Dropped on " + (dropDate || "unknown") + ".";
  }

  function normalizeReportSalaryAdjustmentRow(row) {
    var normalized = {
      ledger_key: safeStr(row && row.ledger_key),
      franchise_id: pad4(row && row.franchise_id),
      franchise_name: safeStr(row && row.franchise_name),
      player_id: safeStr(row && row.player_id),
      player_name: safeStr(row && row.player_name),
      adjustment_type: safeStr(row && row.adjustment_type),
      bucket: reportSalaryAdjustmentBucket(row),
      amount: safeInt(row && row.amount, 0),
      status: safeStr(row && row.status),
      source_id: safeStr(row && row.source_id),
      source_season: safeInt(row && row.source_season, 0),
      import_eligible: reportSalaryAdjustmentImportEligible(row),
      import_explanation: safeStr(row && row.import_explanation),
      import_target_season: safeInt((row && (row.import_target_season != null ? row.import_target_season : row.adjustment_season)), 0),
      description: safeStr(row && row.description),
      candidate_rule: safeStr(row && row.candidate_rule),
      original_guarantee: safeInt(row && row.original_guarantee, 0),
      total_salary_earned: safeInt(row && row.total_salary_earned, 0),
      penalty_amount: safeInt(row && row.penalty_amount, 0),
      pre_drop_tcv: safeInt(row && row.pre_drop_tcv, 0),
      pre_drop_salary: safeInt(row && row.pre_drop_salary, 0),
      pre_drop_contract_length: safeInt(row && row.pre_drop_contract_length, 0),
      pre_drop_contract_year: safeInt(row && row.pre_drop_contract_year, 0),
      transaction_datetime_et: safeStr(row && row.transaction_datetime_et)
    };
    // TCV < $5K contracts: fixed $1K cap penalty (rule override).
    if (normalized.adjustment_type.toUpperCase() === "DROP_PENALTY_CANDIDATE" &&
        normalized.pre_drop_tcv > 0 && normalized.pre_drop_tcv <= 4000 &&
        normalized.amount > 0) {
      normalized.amount = 1000;
      normalized.penalty_amount = 1000;
    }
    normalized.description = formatDropPenaltyDescription(normalized) || normalized.description;
    return normalized;
  }

  function toReportSalaryAdjustmentSummary(rows, season) {
    var out = {
      byFranchise: Object.create(null),
      rowsByFranchise: Object.create(null),
      season: safeInt(season, 0)
    };
    var list = asArray(rows);
    for (var i = 0; i < list.length; i += 1) {
      var row = normalizeReportSalaryAdjustmentRow(list[i]);
      var fid = pad4(row.franchise_id);
      if (!fid || !row.import_eligible) continue;
      var targetSeason = safeInt(row.import_target_season || season, 0);
      if (safeInt(season, 0) > 0 && targetSeason > 0 && targetSeason !== safeInt(season, 0)) continue;
      if (!out.byFranchise[fid]) out.byFranchise[fid] = cloneSalaryAdjustmentBreakdown(emptySalaryAdjustmentBreakdown());
      if (!out.rowsByFranchise[fid]) out.rowsByFranchise[fid] = [];
      if (row.bucket === "traded_salary") out.byFranchise[fid].tradedSalary += safeInt(row.amount, 0);
      else if (row.bucket === "cut_players") out.byFranchise[fid].cutPlayers += safeInt(row.amount, 0);
      else out.byFranchise[fid].other += safeInt(row.amount, 0);
      out.rowsByFranchise[fid].push(row);
    }
    return out;
  }

  function mergeReportSalaryAdjustmentsIntoTeams(teams, reportPayload, season, capAmount) {
    var list = asArray(teams);
    if (!list.length) return;
    var reportLoaded = !!(reportPayload && reportPayload.loaded);
    if (!reportLoaded) return;
    var reportRows = asArray(reportPayload && reportPayload.rows);
    var reportSummary = toReportSalaryAdjustmentSummary(reportRows, season);
    for (var i = 0; i < list.length; i += 1) {
      var team = list[i] || {};
      if (!team.summary) team.summary = {};
      var fid = pad4(team.id || team.fid);
      var existingBreakdown = cloneSalaryAdjustmentBreakdown(team.summary.salaryAdjustmentBreakdown);
      var reportBreakdown = cloneSalaryAdjustmentBreakdown(reportSummary.byFranchise[fid]);
      // Use report values when present; fall back to worker/live values otherwise.
      // Report currently only covers DROP_PENALTY_CANDIDATE (cutPlayers). Trade
      // settlements come from the live MFL salaryAdjustments feed.
      var mergedBreakdown = {
        tradedSalary: safeInt(reportBreakdown.tradedSalary, 0) !== 0
          ? safeInt(reportBreakdown.tradedSalary, 0)
          : safeInt(existingBreakdown.tradedSalary, 0),
        // With charges MFL doesn't have yet, MFL's own amounts are used: the report may already hold one of them, and it
        // would count twice.
        cutPlayers: safeInt(reportBreakdown.cutPlayers, 0) !== 0 && !team.summary.capCharges
          ? safeInt(reportBreakdown.cutPlayers, 0)
          : safeInt(existingBreakdown.cutPlayers, 0),
        other: safeInt(existingBreakdown.other, 0)
      };
      team.summary.salaryAdjustmentBreakdown = mergedBreakdown;
      team.summary.salaryAdjustmentTotal =
        safeInt(mergedBreakdown.tradedSalary, 0) +
        safeInt(mergedBreakdown.cutPlayers, 0) +
        safeInt(mergedBreakdown.other, 0);
      team.summary.salaryAdjustmentRows = (reportSummary.rowsByFranchise[fid] || []).slice();
      team.summary.salaryAdjustmentSource = {
        reportLoaded: reportLoaded,
        reportSeason: safeInt(season, 0),
        rowCount: team.summary.salaryAdjustmentRows.length,
        manualOtherDollars: safeInt(mergedBreakdown.other, 0)
      };
      team.summary.compliance = deriveCompliance(
        safeInt(team.summary.capTotal, 0) + safeInt(team.summary.salaryAdjustmentTotal, 0) + confirmedCharges(team),
        capAmount
      );
    }
  }

  function parseLeagueMeta(payload) {
    var root = (payload && payload.league) || {};
    var franchises = asArray(root.franchises && root.franchises.franchise);
    var map = Object.create(null);
    for (var i = 0; i < franchises.length; i += 1) {
      var f = franchises[i] || {};
      var id = safeStr(f.id).padStart(4, "0");
      if (!id) continue;
      map[id] = {
        id: id,
        name: safeStr(f.name) || safeStr(f.abbrev) || ("Team " + id),
        abbrev: safeStr(f.abbrev),
        logo: safeStr(f.logo) || safeStr(f.icon),
        icon: safeStr(f.icon),
        division: safeStr(f.division)
      };
    }
    return {
      capAmount: parseMoney(root.salaryCapAmount),
      franchises: map
    };
  }

  function fetchPlayersMap(year, playerIds) {
    var ids = playerIds.slice();
    if (!ids.length) return Promise.resolve(Object.create(null));

    var chunkSize = 250;
    var tasks = [];
    var i;

    for (i = 0; i < ids.length; i += chunkSize) {
      (function (slice) {
        var url = new URL("https://api.myfantasyleague.com/" + encodeURIComponent(year) + "/export");
        url.searchParams.set("TYPE", "players");
        url.searchParams.set("JSON", "1");
        url.searchParams.set("PLAYERS", slice.join(","));
        var apiKey = resolveApiKey();
        if (apiKey) url.searchParams.set("APIKEY", apiKey);
        tasks.push(fetchJson(url.toString(), { credentials: "omit" }));
      })(ids.slice(i, i + chunkSize));
    }

    return Promise.all(tasks).then(function (responses) {
      var map = Object.create(null);
      for (var x = 0; x < responses.length; x += 1) {
        var payload = responses[x] || {};
        var rows = asArray(payload.players && payload.players.player);
        for (var y = 0; y < rows.length; y += 1) {
          var row = rows[y] || {};
          var id = safeStr(row.id);
          if (!id) continue;
          map[id] = {
            id: id,
            name: normalizePlayerName(row.name),
            position: safeStr(row.position).toUpperCase(),
            team: safeStr(row.team).toUpperCase()
          };
        }
      }
      return map;
    });
  }

  function collectRosterPlayerIds(rostersPayload) {
    var ids = [];
    var seen = Object.create(null);
    var franchises = asArray(rostersPayload && rostersPayload.rosters && rostersPayload.rosters.franchise);
    for (var i = 0; i < franchises.length; i += 1) {
      var players = asArray(franchises[i] && franchises[i].player);
      for (var j = 0; j < players.length; j += 1) {
        var pid = safeStr(players[j] && players[j].id);
        if (!pid || seen[pid]) continue;
        seen[pid] = true;
        ids.push(pid);
      }
    }
    return ids;
  }

  function deriveCompliance(capTotal, capAmount) {
    if (!capAmount) return { ok: true, label: "Compliant" };
    if (capTotal <= capAmount) return { ok: true, label: "Compliant" };
    return { ok: false, label: "Over " + money(capTotal - capAmount) };
  }

  function enrichPlayer(p) {
    var out = p || {};
    out.positionGroup = positionGroupKey(out.position);
    out.typeBucket = contractBucket(out.type, out.special);
    if (!out.pointsByYear) out.pointsByYear = Object.create(null);
    if (!out.gamesByYear) out.gamesByYear = Object.create(null);
    if (out.pointsByYear && Object.keys(out.pointsByYear).length === 0) {
      var py = safeStr(state.ctx && state.ctx.year);
      if (py) out.pointsByYear[py] = safeNum(out.points, 0);
    }
    out.pointsCumulative = safeNum(out.pointsCumulative, 0);
    out.gamesCumulative = safeInt(out.gamesCumulative, 0);
    out.aav = safeInt(out.aav, 0) || currentAavForContractInfo(out.special || out.contract_info || "");
    out.extensionPreviews = normalizeExtensionPreviewRows(out.extensionPreviews || out.extension_previews || []);
    return out;
  }

  function buildTeams(rostersPayload, leagueMeta, playersMap, scores, byes, salaryMap, salaryAdjustments, salaryAdjustmentBreakdowns, priorSalaryMap) {
    var teams = [];
    var franchises = asArray(rostersPayload && rostersPayload.rosters && rostersPayload.rosters.franchise);

    for (var i = 0; i < franchises.length; i += 1) {
      var fr = franchises[i] || {};
      var fid = safeStr(fr.id).padStart(4, "0");
      if (!fid) continue;

      var teamMeta = leagueMeta.franchises[fid] || {
        id: fid,
        name: "Team " + fid,
        logo: "",
        icon: ""
      };

      var rawPlayers = asArray(fr.player);
      var players = [];
      var taxiCount = 0;
      var irCount = 0;
      var capTotal = 0;

      for (var p = 0; p < rawPlayers.length; p += 1) {
        var rp = rawPlayers[p] || {};
        var pid = safeStr(rp.id);
        if (!pid) continue;

        var info = playersMap[pid] || {
          id: pid,
          name: "Player " + pid,
          position: "",
          team: ""
        };

        var overlay = salaryMap[pid] || null;
        var salary = overlay && overlay.salary != null ? safeInt(overlay.salary, 0) : parseMoney(rp.salary);
        var years = overlay && overlay.years != null ? safeInt(overlay.years, 0) : safeInt(rp.contractYear, 0);
        var contractType = overlay && overlay.type != null ? safeStr(overlay.type) : safeStr(rp.contractStatus);
        var priorContract = priorSalaryMap && priorSalaryMap[pid] ? priorSalaryMap[pid] : null;
        var special = overlay && overlay.special != null ? safeStr(overlay.special) : safeStr(rp.contractInfo);
        // Decide "MFL has not said" from the RAW fields, before
        // normalizeContractInfoForDisplay gets a chance to put a shape on them.
        // Same three-blanks test the worker and finalizeWaiverContracts use.
        var contractUnknown =
          years <= 0 &&
          (!safeStr(contractType) || safeStr(contractType) === "-") &&
          (!safeStr(special) || safeStr(special) === "-");
        special = normalizeContractInfoForDisplay(special, years, priorContract);
        salary = displaySalaryFromContractInfo(special, years, salary);

        var status = normalizeStatus(rp.status);
        var isTaxi = status === "TAXI_SQUAD";
        var isIr = status === "INJURED_RESERVE";
        var aav = currentAavForContractInfo(special);
        if (isTaxi) {
          taxiCount += 1;
        } else {
          capTotal += currentCapHit(salary, years, isTaxi, isIr, contractUnknown);
        }
        if (isIr) irCount += 1;

        players.push(enrichPlayer({
          id: pid,
          fid: fid,
          teamName: teamMeta.name,
          order: p,
          name: info.name,
          position: safeStr(info.position).toUpperCase() || "-",
          nflTeam: safeStr(info.team).toUpperCase(),
          points: safeNum(scores[pid], 0),
          bye: safeStr(byes[safeStr(info.team).toUpperCase()] || ""),
          salary: salary,
          years: years,
          aav: aav,
          type: contractType || "-",
          special: special || "-",
          contractUnknown: contractUnknown,
          acquisitionText: safeStr(rp.drafted || rp.acquired || rp.added || ""),
          status: status,
          isTaxi: isTaxi,
          isIr: isIr,
          pointsByYear: Object.create(null),
          pointsCumulative: 0,
          extensionPreviews: []
        }));
      }

      var salaryAdjustmentTotal = safeInt(salaryAdjustments && salaryAdjustments[fid], 0);
      var salaryAdjustmentBreakdown = normalizeSalaryAdjustmentBreakdownPayload(
        salaryAdjustmentBreakdowns && salaryAdjustmentBreakdowns[fid],
        salaryAdjustmentTotal
      );
      var compliance = deriveCompliance(capTotal + salaryAdjustmentTotal, leagueMeta.capAmount);
      teams.push({
        id: fid,
        fid: fid,
        name: teamMeta.name,
        abbrev: safeStr(teamMeta.abbrev),
        logo: teamMeta.logo || teamMeta.icon || "",
        players: players,
        summary: {
          players: players.length,
          rosterPlayers: rosterCountForPlayers(players),
          taxi: taxiCount,
          ir: irCount,
          capTotal: capTotal,
          salaryAdjustmentTotal: salaryAdjustmentTotal,
          salaryAdjustmentBreakdown: salaryAdjustmentBreakdown,
          compliance: compliance
        }
      });
    }

    teams.sort(function (a, b) {
      return safeStr(a.name).localeCompare(safeStr(b.name));
    });

    return teams;
  }

  function toWorkerPlayer(row, franchiseId, fallbackTeamName, orderIndex) {
    var p = row || {};
    var id = safeStr(p.id || p.player_id);
    var nflTeam = safeStr(p.nfl_team || p.nflTeam || p.team).toUpperCase();
    var status = normalizeStatus(p.status || p.roster_status);
    var isTaxi = !!p.is_taxi || !!p.isTaxi || status === "TAXI_SQUAD";
    var isIr = !!p.is_ir || !!p.isIr || status === "INJURED_RESERVE";
    var special = safeStr(p.special || p.contract_info || "-") || "-";
    var years = safeInt(p.years, 0);
    var salary = displaySalaryFromContractInfo(special, years, safeInt(p.salary, 0));
    return enrichPlayer({
      id: id,
      fid: pad4(franchiseId),
      teamName: fallbackTeamName,
      order: safeInt(p.order, orderIndex),
      name: normalizePlayerName(p.name || p.player_name || ("Player " + id)),
      position: safeStr(p.position).toUpperCase() || "-",
      nflTeam: nflTeam,
      points: safeNum(p.points, 0),
      bye: safeStr(p.bye),
      salary: salary,
      years: years,
      aav: safeInt(p.aav, 0) || currentAavForContractInfo(special),
      type: safeStr(p.type || p.contract_type || "-") || "-",
      special: special,
      // The worker decides this authoritatively (it can see the raw MFL row);
      // leave it undefined on a payload that predates the field so
      // contractUnknownForPlayer falls back to its local three-blanks test
      // rather than asserting "known" from an absent key.
      contractUnknown: (typeof p.contract_unknown === "boolean")
        ? p.contract_unknown
        : ((typeof p.contractUnknown === "boolean") ? p.contractUnknown : undefined),
      acquisitionText: safeStr(p.acquisition_text || p.notes || p.acquired || ""),
      status: status,
      isTaxi: isTaxi,
      isIr: isIr,
      pointsByYear: Object.create(null),
      pointsCumulative: 0,
      extensionPreviews: p.extension_previews || p.extensionPreviews || [],
      // Taxi call-up counter (canon §B2 + tracker Q10). Surfaced by the
      // worker per player from ups_taxi_callups; defaults to 0/3 when
      // the worker payload predates the schema.
      taxiCallupsUsed: safeInt(p.taxi_callups_used || p.taxiCallupsUsed, 0),
      taxiCallupsPending: safeInt(p.taxi_callups_pending || p.taxiCallupsPending, 0),
      taxiCallupsMax: safeInt(p.taxi_callups_max || p.taxiCallupsMax || 3, 3),
      taxiPermanentPromotion: !!(p.taxi_permanent_promotion || p.taxiPermanentPromotion),
      // Taxi-eligibility flag (canon §A1 R2-5 + §B2 3yr window). Drives
      // visibility of the Demote To Taxi button + the "Taxi · N/3"
      // eligibility chip on non-taxi rookies.
      taxiEligible: !!(p.taxi_eligible || p.taxiEligible),
      taxiStatus: p.taxi_status || p.taxiStatus || null,
      // espn_id from MFL TYPE=players&DETAILS=1; powers high-res
      // headshot rendering in the player modal (~350×254 ESPN PNG
      // vs MFL's pixelated 110×110 _thumb.jpg). Empty when the player
      // has no ESPN mapping.
      espnId: safeStr(p.espn_id || p.espnId || "")
    });
  }

  function buildTeamsFromWorkerPayload(payload) {
    var rows = asArray(payload && payload.teams);
    var salaryCap = safeInt(payload && payload.salary_cap_dollars, 0);
    var teams = [];

    for (var i = 0; i < rows.length; i += 1) {
      var team = rows[i] || {};
      var id = pad4(team.franchise_id || team.id);
      if (!id) continue;
      var name = safeStr(team.franchise_name || team.name || ("Team " + id));
      var playersRaw = asArray(team.players);
      var players = [];
      var x;
      for (x = 0; x < playersRaw.length; x += 1) {
        players.push(toWorkerPlayer(playersRaw[x], id, name, x));
      }

      var capTotalFromPlayers = players.reduce(function (acc, p) {
        return acc + currentCapHitForPlayer(p);
      }, 0);
      var taxiFromPlayers = players.reduce(function (acc, p) { return acc + (p.isTaxi ? 1 : 0); }, 0);
      var irFromPlayers = players.reduce(function (acc, p) { return acc + (p.isIr ? 1 : 0); }, 0);
      var rosterPlayersFromPlayers = rosterCountForPlayers(players);

      var summary = team.summary || {};
      var capTotal = capTotalFromPlayers;
      var salaryAdjustmentTotal = summary.salary_adjustment_total_dollars == null
        ? safeInt(summary.salaryAdjustmentTotal, 0)
        : safeInt(summary.salary_adjustment_total_dollars, 0);
      var salaryAdjustmentBreakdown = normalizeSalaryAdjustmentBreakdownPayload(
        summary.salary_adjustment_breakdown_dollars || summary.salaryAdjustmentBreakdown,
        salaryAdjustmentTotal
      );
      var taxiCount = summary.taxi == null ? taxiFromPlayers : safeInt(summary.taxi, taxiFromPlayers);
      var complianceRaw = summary.compliance || deriveCompliance(capTotal + salaryAdjustmentTotal, salaryCap);
      var compliance = {
        ok: complianceRaw.ok == null ? true : !!complianceRaw.ok,
        label: safeStr(complianceRaw.label) || (complianceRaw.ok ? "Compliant" : "Out of compliance")
      };

      teams.push({
        id: id,
        fid: id,
        name: name,
        abbrev: safeStr(team.franchise_abbrev || team.abbrev || ""),
        logo: safeStr(team.icon_url || team.logo || ""),
        players: players,
        summary: {
          players: summary.players == null ? players.length : safeInt(summary.players, players.length),
          rosterPlayers: summary.rosterPlayers == null ? rosterPlayersFromPlayers : safeInt(summary.rosterPlayers, rosterPlayersFromPlayers),
          taxi: taxiCount,
          ir: summary.ir == null ? irFromPlayers : safeInt(summary.ir, irFromPlayers),
          capTotal: capTotal,
          salaryAdjustmentTotal: salaryAdjustmentTotal,
          salaryAdjustmentBreakdown: salaryAdjustmentBreakdown,
          salaryAdjustmentRawRows: asArray(summary.salary_adjustment_raw_rows),
          capCharges: summary.cap_charges || null,
          compliance: compliance
        }
      });
    }

    teams.sort(function (a, b) {
      return safeStr(a.name).localeCompare(safeStr(b.name));
    });
    return teams;
  }

  function assignPositionalContractRanks(teams) {
    var groups = Object.create(null);
    var list = Array.isArray(teams) ? teams : [];
    for (var i = 0; i < list.length; i += 1) {
      var players = list[i] && list[i].players ? list[i].players : [];
      for (var j = 0; j < players.length; j += 1) {
        var player = players[j];
        if (!player) continue;
        player.positionSalaryRank = 0;
        player.positionAavRank = 0;
        var key = safeStr(player.positionGroup).toUpperCase() || "OTHER";
        if (!groups[key]) groups[key] = [];
        groups[key].push(player);
      }
    }

    var keys = Object.keys(groups);
    for (var k = 0; k < keys.length; k += 1) {
      var bucket = groups[keys[k]] || [];
      bucket.slice().sort(function (a, b) {
        var delta = safeInt(b.salary, 0) - safeInt(a.salary, 0);
        if (delta !== 0) return delta;
        return compareText(a.name, b.name);
      }).forEach(function (player, index) {
        player.positionSalaryRank = index + 1;
      });

      bucket.slice().sort(function (a, b) {
        var delta = safeInt(b.aav, 0) - safeInt(a.aav, 0);
        if (delta !== 0) return delta;
        return compareText(a.name, b.name);
      }).forEach(function (player, index) {
        player.positionAavRank = index + 1;
      });
    }

    return list;
  }

  function buildPointYears() {
    var start = currentYearInt();
    return [String(start), String(start - 1), String(start - 2), String(start - 3)];
  }

  function playerPointsHistoryRecord(player) {
    if (!player) return null;
    var players = pointsHistoryPlayers();
    var id = safeStr(player.id);
    return id && players[id] ? players[id] : null;
  }

  function liveSeasonSummaryForPlayer(player, season) {
    var pid = safeStr(player && player.id);
    var liveSeason = liveSeasonKey();
    if (!pid || safeStr(season) !== liveSeason) return null;
    if (!state.liveSeasonPoints || safeStr(state.liveSeasonPoints.season) !== liveSeason) return null;
    return state.liveSeasonPoints.summaryByPlayer && state.liveSeasonPoints.summaryByPlayer[pid]
      ? state.liveSeasonPoints.summaryByPlayer[pid]
      : null;
  }

  function liveSeasonWeeklyForPlayer(player, season, week) {
    var pid = safeStr(player && player.id);
    var liveSeason = liveSeasonKey();
    var weekKey = safeStr(week);
    if (!pid || !weekKey || safeStr(season) !== liveSeason) return null;
    if (!state.liveSeasonPoints || safeStr(state.liveSeasonPoints.season) !== liveSeason) return null;
    return state.liveSeasonPoints.weeklyByPlayer &&
      state.liveSeasonPoints.weeklyByPlayer[pid] &&
      state.liveSeasonPoints.weeklyByPlayer[pid][weekKey]
      ? state.liveSeasonPoints.weeklyByPlayer[pid][weekKey]
      : null;
  }

  function yearlyHistoryRow(historyRecord, season) {
    var seasonKey = safeStr(season);
    if (!historyRecord || !historyRecord.y || !historyRecord.y[seasonKey]) return null;
    return historyRecord.y[seasonKey];
  }

  function weeklyHistoryRow(historyRecord, season, week) {
    var seasonKey = safeStr(season);
    var weekKey = safeStr(week);
    if (!historyRecord || !historyRecord.w || !historyRecord.w[seasonKey] || !historyRecord.w[seasonKey][weekKey]) return null;
    return historyRecord.w[seasonKey][weekKey];
  }

  function playerYearlyHistoryRow(player, season) {
    var live = liveSeasonSummaryForPlayer(player, season);
    if (live) {
      return [
        Math.round(safeNum(live.points, 0) * 10) / 10,
        safeInt(live.games, 0),
        Math.round(safeNum(live.ppg, 0) * 1000) / 1000,
        safeInt(live.posRank, 0),
        safeInt(live.ppgRank, 0)
      ];
    }
    return yearlyHistoryRow(playerPointsHistoryRecord(player), season);
  }

  function playerWeeklyHistoryRow(player, season, week) {
    var live = liveSeasonWeeklyForPlayer(player, season, week);
    if (live) return live;
    return weeklyHistoryRow(playerPointsHistoryRecord(player), season, week);
  }

  function defaultPointsHistoryMode() {
    return "weekly";
  }

  function pointsHistoryDefaultContextKey() {
    return String(currentYearInt()) + ":" + (siteIsOffseason() ? "offseason" : "season") + ":weekly-default-v1";
  }

  function defaultWeeklyHistorySeason(seasons) {
    var list = Array.isArray(seasons) ? seasons : [];
    if (!list.length) return "";
    if (siteIsOffseason()) return safeStr(list[list.length - 1]);
    var liveSeason = liveSeasonKey();
    if (liveSeason && list.indexOf(liveSeason) !== -1) return liveSeason;
    return safeStr(list[list.length - 1]);
  }

  function ensurePointsHistorySelection() {
    var seasons = historySeasonsAscending();
    if (!state.pointsHistoryMode || (state.pointsHistoryMode !== "yearly" && state.pointsHistoryMode !== "weekly")) {
      state.pointsHistoryMode = defaultPointsHistoryMode();
    }
    if (!seasons.length) return;

    if (!state.pointsHistoryYearStart || seasons.indexOf(state.pointsHistoryYearStart) === -1) {
      state.pointsHistoryYearStart = seasons[0];
    }
    if (!state.pointsHistoryYearEnd || seasons.indexOf(state.pointsHistoryYearEnd) === -1) {
      state.pointsHistoryYearEnd = seasons[seasons.length - 1];
    }

    if (!state.pointsHistorySeason || seasons.indexOf(state.pointsHistorySeason) === -1) {
      state.pointsHistorySeason = defaultWeeklyHistorySeason(seasons);
    }

    var maxWeek = historySeasonWeekMax(state.pointsHistorySeason);
    var weekStart = safeInt(state.pointsHistoryWeekStart, 1);
    var weekEnd = safeInt(state.pointsHistoryWeekEnd, maxWeek);
    if (weekStart < 1 || weekStart > maxWeek) weekStart = 1;
    if (weekEnd < 1 || weekEnd > maxWeek) weekEnd = maxWeek;
    if (weekStart > weekEnd) {
      var swap = weekStart;
      weekStart = weekEnd;
      weekEnd = swap;
    }
    state.pointsHistoryWeekStart = String(weekStart);
    state.pointsHistoryWeekEnd = String(weekEnd);
  }

  function loadPointsHistory() {
    if (state.pointsHistory) {
      ensurePointsHistorySelection();
      return Promise.resolve(state.pointsHistory);
    }
    if (state.pointsHistoryPromise) return state.pointsHistoryPromise;

    state.pointsHistoryLoading = true;
    state.pointsHistoryError = "";
    if (state.view === "points" || state.view === "bye") {
      renderToolbar();
      renderTeams();
    }

    state.pointsHistoryPromise = fetchJson(resolvePointsHistoryUrl(), {
      credentials: "omit",
      cache: "no-store"
    }).then(function (payload) {
      state.pointsHistory = payload || { meta: {}, players: {} };
      state.pointsHistoryLoading = false;
      state.pointsHistoryError = "";
      state.pointsHistoryPromise = null;
      ensurePointsHistorySelection();
      clearRosterPointsSummaryCache();
      clearPointsWeeklyRankCache();
      state.pointsMode = normalizeRosterPointMode(state.pointsMode);
      if (state.view === "points" || state.view === "bye") {
        renderToolbar();
        renderTeams();
        if (state.view === "points") ensureLiveSeasonPointsForSelection(false);
      }
      return state.pointsHistory;
    }).catch(function (err) {
      state.pointsHistoryLoading = false;
      state.pointsHistoryError = "Unable to load stored points history. " + summarizeError(err);
      state.pointsHistoryPromise = null;
      clearRosterPointsSummaryCache();
      clearPointsWeeklyRankCache();
      if (state.view === "points" || state.view === "bye") {
        renderToolbar();
        renderTeams();
      }
      throw err;
    });

    return state.pointsHistoryPromise;
  }

  function collectLiveWeeklyRows(payload) {
    var rows = [];
    var playerIdsSeen = Object.create(null);
    var root = (payload && (payload.allWeeklyResults || payload)) || {};
    var weeks = asArray(root && root.weeklyResults);
    var weekMax = 0;

    for (var i = 0; i < weeks.length; i += 1) {
      var weekNode = weeks[i] || {};
      var weekNo = safeInt(weekNode.week, 0);
      if (weekNo <= 0) continue;
      if (weekNo > weekMax) weekMax = weekNo;

      var matchups = asArray(weekNode.matchup);
      for (var m = 0; m < matchups.length; m += 1) {
        var franchises = asArray(matchups[m] && matchups[m].franchise);
        for (var f = 0; f < franchises.length; f += 1) {
          var players = asArray(franchises[f] && franchises[f].player);
          for (var p = 0; p < players.length; p += 1) {
            var player = players[p] || {};
            var pid = safeStr(player.id);
            if (!pid) continue;
            playerIdsSeen[pid] = true;
            rows.push({
              week: weekNo,
              playerId: pid,
              playerName: normalizePlayerName(player.name || player.player_name || ("Player " + pid)),
              score: safeNum(player.score, 0),
              started: safeStr(player.status).toLowerCase() === "starter"
            });
          }
        }
      }
    }

    return {
      rows: rows,
      playerIds: Object.keys(playerIdsSeen),
      weekMax: weekMax
    };
  }

  function mergeScoreMaps(maps) {
    var out = Object.create(null);
    for (var i = 0; i < maps.length; i += 1) {
      var map = maps[i] || {};
      var ids = Object.keys(map);
      for (var j = 0; j < ids.length; j += 1) {
        out[ids[j]] = safeNum(map[ids[j]], 0);
      }
    }
    return out;
  }

  function fetchPlayerScoreMapForPlayers(ctx, seasonStr, scoreMode, playerIds) {
    var ids = (playerIds || []).slice();
    if (!ids.length) return Promise.resolve(Object.create(null));

    var chunkSize = 150;
    var tasks = [];
    for (var i = 0; i < ids.length; i += chunkSize) {
      (function (slice) {
        tasks.push(
          fetchLeagueExportWithApiFallback(ctx, seasonStr, "playerScores", {
            L: ctx.leagueId,
            W: scoreMode,
            PLAYERS: slice.join(",")
          }).then(function (payload) {
            return toScoreMap(payload);
          }).catch(function () {
            return Object.create(null);
          })
        );
      })(ids.slice(i, i + chunkSize));
    }

    return Promise.all(tasks).then(mergeScoreMaps);
  }

  function buildLiveSeasonPointsOverlay(seasonStr, weeklyPayload, playersMap, avgMap) {
    var liveRows = collectLiveWeeklyRows(weeklyPayload);
    var weeklyByPlayer = Object.create(null);
    var summaries = Object.create(null);
    var groupedWeekly = Object.create(null);
    var weekMax = safeInt(liveRows.weekMax, 0);

    for (var i = 0; i < liveRows.rows.length; i += 1) {
      var row = liveRows.rows[i] || {};
      var pid = safeStr(row.playerId);
      if (!pid) continue;
      var info = playersMap[pid] || {};
      var playerName = normalizePlayerName(info.name || row.playerName || ("Player " + pid));
      var position = safeStr(info.position).toUpperCase();
      var posGroup = positionGroupKey(position);
      var weekKey = safeStr(row.week);
      var score = Math.round(safeNum(row.score, 0) * 10) / 10;
      var started = row.started ? 1 : 0;

      if (!weeklyByPlayer[pid]) weeklyByPlayer[pid] = Object.create(null);
      weeklyByPlayer[pid][weekKey] = [score, 0, started, null, null, null, null];

      if (!summaries[pid]) {
        summaries[pid] = {
          playerId: pid,
          playerName: playerName,
          position: position,
          positionGroup: posGroup,
          points: 0,
          games: 0,
          starts: 0,
          ppg: 0,
          posRank: 0,
          ppgRank: 0
        };
      }
      summaries[pid].points += score;
      summaries[pid].games += 1;
      summaries[pid].starts += started;

      if (!groupedWeekly[weekKey]) groupedWeekly[weekKey] = Object.create(null);
      if (!groupedWeekly[weekKey][posGroup]) groupedWeekly[weekKey][posGroup] = [];
      groupedWeekly[weekKey][posGroup].push({
        playerId: pid,
        playerName: playerName,
        score: score
      });
    }

    var weekKeys = Object.keys(groupedWeekly);
    for (var w = 0; w < weekKeys.length; w += 1) {
      var weekKey = weekKeys[w];
      var groups = groupedWeekly[weekKey];
      var posGroups = Object.keys(groups);
      for (var g = 0; g < posGroups.length; g += 1) {
        var posGroupKey = posGroups[g];
        var items = groups[posGroupKey] || [];
        items.sort(function (a, b) {
          var delta = safeNum(b.score, 0) - safeNum(a.score, 0);
          if (Math.abs(delta) > 0.0001) return delta;
          return compareText(a.playerName, b.playerName);
        });
        for (var idx = 0; idx < items.length; idx += 1) {
          if (weeklyByPlayer[items[idx].playerId] && weeklyByPlayer[items[idx].playerId][weekKey]) {
            weeklyByPlayer[items[idx].playerId][weekKey][1] = idx + 1;
          }
        }
      }
    }

    var summaryIds = Object.keys(summaries);
    var minGamesForPpgRank = Math.max(1, Math.ceil(Math.max(1, weekMax) / 2));
    var groupedSummary = Object.create(null);

    for (var s = 0; s < summaryIds.length; s += 1) {
      var summary = summaries[summaryIds[s]];
      var livePpg = avgMap && avgMap[summary.playerId] != null ? safeNum(avgMap[summary.playerId], 0) : null;
      summary.ppg = livePpg == null
        ? (summary.games > 0 ? (summary.points / summary.games) : 0)
        : livePpg;
      if (!groupedSummary[summary.positionGroup]) groupedSummary[summary.positionGroup] = [];
      groupedSummary[summary.positionGroup].push(summary);
    }

    var summaryGroups = Object.keys(groupedSummary);
    for (var sg = 0; sg < summaryGroups.length; sg += 1) {
      var groupKey = summaryGroups[sg];
      var items = groupedSummary[groupKey] || [];
      items.sort(function (a, b) {
        var delta = safeNum(b.points, 0) - safeNum(a.points, 0);
        if (Math.abs(delta) > 0.0001) return delta;
        return compareText(a.playerName, b.playerName);
      });
      for (var rankIdx = 0; rankIdx < items.length; rankIdx += 1) {
        items[rankIdx].posRank = rankIdx + 1;
      }

      var eligible = items.filter(function (item) {
        return safeInt(item.games, 0) >= minGamesForPpgRank;
      });
      eligible.sort(function (a, b) {
        var delta = safeNum(b.ppg, 0) - safeNum(a.ppg, 0);
        if (Math.abs(delta) > 0.0001) return delta;
        var pointsDelta = safeNum(b.points, 0) - safeNum(a.points, 0);
        if (Math.abs(pointsDelta) > 0.0001) return pointsDelta;
        return compareText(a.playerName, b.playerName);
      });
      for (var ppgIdx = 0; ppgIdx < eligible.length; ppgIdx += 1) {
        eligible[ppgIdx].ppgRank = ppgIdx + 1;
      }
    }

    return {
      season: safeStr(seasonStr),
      weekMax: weekMax,
      fetchedAtMs: Date.now(),
      summaryByPlayer: summaries,
      weeklyByPlayer: weeklyByPlayer
    };
  }

  function loadLiveSeasonPoints(force) {
    var seasonStr = liveSeasonKey();
    if (!seasonStr || !state.ctx || !state.ctx.leagueId) return Promise.resolve(null);
    if (!force && liveSeasonOverlayIsFresh()) return Promise.resolve(state.liveSeasonPoints);
    if (!force && state.liveSeasonPointsPromise) return state.liveSeasonPointsPromise;

    state.liveSeasonPointsLoading = true;
    state.liveSeasonPointsError = "";
    if (state.view === "points") {
      renderToolbar();
      renderTeams();
    }

    state.liveSeasonPointsPromise = fetchLeagueExportWithApiFallback(state.ctx, seasonStr, "weeklyResults", {
      L: state.ctx.leagueId,
      W: "YTD",
      MISSING_AS_BYE: 1
    }).then(function (weeklyPayload) {
      var parsed = collectLiveWeeklyRows(weeklyPayload);
      if (!parsed.playerIds.length) {
        return {
          season: seasonStr,
          weekMax: safeInt(parsed.weekMax, 0),
          fetchedAtMs: Date.now(),
          summaryByPlayer: Object.create(null),
          weeklyByPlayer: Object.create(null)
        };
      }

      return Promise.all([
        fetchPlayersMap(seasonStr, parsed.playerIds),
        fetchPlayerScoreMapForPlayers(state.ctx, seasonStr, "AVG", parsed.playerIds)
      ]).then(function (parts) {
        return buildLiveSeasonPointsOverlay(
          seasonStr,
          weeklyPayload,
          parts[0] || Object.create(null),
          parts[1] || Object.create(null)
        );
      });
    }).then(function (overlay) {
      state.liveSeasonPoints = overlay || null;
      state.liveSeasonPointsLoading = false;
      state.liveSeasonPointsError = "";
      state.liveSeasonPointsPromise = null;
      clearPointsWeeklyRankCache();
      ensurePointsHistorySelection();
      if (state.view === "points") {
        renderToolbar();
        renderTeams();
      }
      return state.liveSeasonPoints;
    }).catch(function (err) {
      state.liveSeasonPointsLoading = false;
      state.liveSeasonPointsError = "Unable to sync live current-season points. " + summarizeError(err);
      state.liveSeasonPointsPromise = null;
      clearPointsWeeklyRankCache();
      if (state.view === "points") {
        renderToolbar();
        renderTeams();
      }
      throw err;
    });

    return state.liveSeasonPointsPromise;
  }

  function ensureLiveSeasonPointsForSelection(force) {
    if (!selectionNeedsLiveSeasonOverlay() && !force) return Promise.resolve(state.liveSeasonPoints);
    return loadLiveSeasonPoints(!!force).catch(function () {
      return null;
    });
  }

  function summarizeYearlyPointsSelection(player) {
    var years = selectedHistoryYears();
    var totalPoints = 0;
    var totalGames = 0;
    var bestRank = 0;
    var bestPpgRank = 0;
    var seasonsWithData = 0;
    var eliteWeeks = 0;
    var dudWeeks = 0;

    for (var i = 0; i < years.length; i += 1) {
      var row = playerYearlyHistoryRow(player, years[i]);
      if (!row) continue;
      totalPoints += safeNum(row[0], 0);
      totalGames += safeInt(row[1], 0);
      if (safeInt(row[3], 0) > 0 && (!bestRank || safeInt(row[3], 0) < bestRank)) bestRank = safeInt(row[3], 0);
      if (safeInt(row[4], 0) > 0 && (!bestPpgRank || safeInt(row[4], 0) < bestPpgRank)) bestPpgRank = safeInt(row[4], 0);
      var seasonWeekSummary = seasonEliteWeekSummaryForPlayer(player, years[i]);
      eliteWeeks += safeInt(seasonWeekSummary.eliteWeeks, 0);
      dudWeeks += safeInt(seasonWeekSummary.dudWeeks, 0);
      seasonsWithData += 1;
    }

    return {
      mode: "yearly",
      points: totalPoints,
      games: totalGames,
      ppg: totalGames > 0 ? (totalPoints / totalGames) : 0,
      bestRank: bestRank,
      bestPpgRank: bestPpgRank,
      starts: 0,
      appearances: seasonsWithData,
      eliteWeeks: eliteWeeks,
      neutralWeeks: 0,
      dudWeeks: dudWeeks,
      hasData: seasonsWithData > 0
    };
  }

  function seasonEliteWeekSummaryForPlayer(player, season) {
    var seasonKey = safeStr(season);
    var maxWeek = historySeasonWeekMax(seasonKey);
    var eliteWeeks = 0;
    var neutralWeeks = 0;
    var dudWeeks = 0;
    var bucketWeeks = 0;
    for (var week = 1; week <= maxWeek; week += 1) {
      var row = playerWeeklyHistoryRow(player, seasonKey, week);
      if (!row) continue;
      var bucket = weeklyHistoryBucketLabel(row);
      if (!bucket) continue;
      bucketWeeks += 1;
      if (bucket === "elite") eliteWeeks += 1;
      else if (bucket === "dud") dudWeeks += 1;
      else neutralWeeks += 1;
    }
    return {
      eliteWeeks: eliteWeeks,
      neutralWeeks: neutralWeeks,
      dudWeeks: dudWeeks,
      bucketWeeks: bucketWeeks
    };
  }

  function summarizeWeeklyPointsSelection(player) {
    var season = safeStr(state.pointsHistorySeason);
    var weeks = selectedHistoryWeeks();
    var totalPoints = 0;
    var appearances = 0;
    var starts = 0;
    var bestRank = 0;
    var eliteWeeks = 0;
    var neutralWeeks = 0;
    var dudWeeks = 0;

    for (var i = 0; i < weeks.length; i += 1) {
      var row = playerWeeklyHistoryRow(player, season, weeks[i]);
      if (!row) continue;
      totalPoints += safeNum(weeklyHistoryFieldValue(row, "points", 0), 0);
      appearances += 1;
      if (safeInt(weeklyHistoryFieldValue(row, "started", 2), 0) === 1) starts += 1;
      var rank = safeInt(weeklyHistoryFieldValue(row, "pos_rank", 1), 0);
      if (rank > 0 && (!bestRank || rank < bestRank)) bestRank = rank;
      var bucket = weeklyHistoryBucketLabel(row);
      if (bucket === "elite") eliteWeeks += 1;
      else if (bucket === "dud") dudWeeks += 1;
      else neutralWeeks += 1;
    }

    return {
      mode: "weekly",
      points: totalPoints,
      games: 0,
      ppg: appearances > 0 ? (totalPoints / appearances) : 0,
      bestRank: bestRank,
      bestPpgRank: 0,
      starts: starts,
      appearances: appearances,
      eliteWeeks: eliteWeeks,
      neutralWeeks: neutralWeeks,
      dudWeeks: dudWeeks,
      hasData: appearances > 0
    };
  }

  function summarizePointsSelection(player) {
    if (state.pointsHistoryMode === "weekly") return summarizeWeeklyPointsSelection(player);
    return summarizeYearlyPointsSelection(player);
  }

  function pointsWeeklyRankCacheKey() {
    if (state.pointsHistoryMode !== "weekly") return "";
    var weeks = selectedHistoryWeeks();
    var overlayStamp = 0;
    if (
      state.liveSeasonPoints &&
      safeStr(state.liveSeasonPoints.season) === safeStr(state.pointsHistorySeason)
    ) {
      overlayStamp = safeInt(state.liveSeasonPoints.fetchedAtMs, 0);
    }
    return [
      safeStr(state.pointsHistorySeason),
      weeks.join(","),
      overlayStamp,
      safeInt(state.teams.length, 0)
    ].join("|");
  }

  function comparePointsSummaryTotals(a, b) {
    var pointsDelta = safeNum(b && b.points, 0) - safeNum(a && a.points, 0);
    if (Math.abs(pointsDelta) > 0.0001) return pointsDelta;
    var ppgDelta = safeNum(b && b.ppg, 0) - safeNum(a && a.ppg, 0);
    if (Math.abs(ppgDelta) > 0.0001) return ppgDelta;
    return compareText(a && a.name, b && b.name);
  }

  function comparePointsSummaryPpg(a, b) {
    var ppgDelta = safeNum(b && b.ppg, 0) - safeNum(a && a.ppg, 0);
    if (Math.abs(ppgDelta) > 0.0001) return ppgDelta;
    var pointsDelta = safeNum(b && b.points, 0) - safeNum(a && a.points, 0);
    if (Math.abs(pointsDelta) > 0.0001) return pointsDelta;
    return compareText(a && a.name, b && b.name);
  }

  function weeklySummaryRanksByPlayer() {
    if (state.pointsHistoryMode !== "weekly") {
      return {
        points: Object.create(null),
        ppg: Object.create(null)
      };
    }

    var cacheKey = pointsWeeklyRankCacheKey();
    if (state.pointsWeeklyRankCache && state.pointsWeeklyRankCacheKey === cacheKey) {
      return state.pointsWeeklyRankCache;
    }

    var byPosition = Object.create(null);
    var seenPlayers = Object.create(null);

    for (var t = 0; t < state.teams.length; t += 1) {
      var players = state.teams[t] && state.teams[t].players ? state.teams[t].players : [];
      for (var p = 0; p < players.length; p += 1) {
        var player = players[p];
        var playerId = safeStr(player && player.id);
        if (!playerId || seenPlayers[playerId]) continue;
        seenPlayers[playerId] = true;
        var summary = summarizeWeeklyPointsSelection(player);
        if (!summary.hasData) continue;
        var groupKey = safeStr(player && player.positionGroup).toUpperCase() || "OTHER";
        if (!byPosition[groupKey]) byPosition[groupKey] = [];
        byPosition[groupKey].push({
          id: playerId,
          name: safeStr(player && player.name),
          points: safeNum(summary.points, 0),
          ppg: safeNum(summary.ppg, 0)
        });
      }
    }

    var pointRanks = Object.create(null);
    var ppgRanks = Object.create(null);
    var groups = Object.keys(byPosition);
    for (var i = 0; i < groups.length; i += 1) {
      var items = byPosition[groups[i]] || [];
      items.slice().sort(comparePointsSummaryTotals).forEach(function (item, index) {
        pointRanks[item.id] = index + 1;
      });
      items.slice().sort(comparePointsSummaryPpg).forEach(function (item, index) {
        ppgRanks[item.id] = index + 1;
      });
    }

    state.pointsWeeklyRankCacheKey = cacheKey;
    state.pointsWeeklyRankCache = {
      points: pointRanks,
      ppg: ppgRanks
    };
    return state.pointsWeeklyRankCache;
  }

  function pointsYearlyEliteRankCacheKey() {
    if (state.pointsHistoryMode !== "yearly") return "";
    var years = selectedHistoryYears();
    var liveSeason = liveSeasonKey();
    var overlayStamp = 0;
    if (
      years.indexOf(liveSeason) !== -1 &&
      state.liveSeasonPoints &&
      safeStr(state.liveSeasonPoints.season) === liveSeason
    ) {
      overlayStamp = safeInt(state.liveSeasonPoints.fetchedAtMs, 0);
    }
    return [years.join(","), overlayStamp, safeInt(state.teams.length, 0)].join("|");
  }

  function yearlyEliteRanksBySeason() {
    if (state.pointsHistoryMode !== "yearly") return Object.create(null);
    var cacheKey = pointsYearlyEliteRankCacheKey();
    if (state.pointsYearlyEliteRankCache && state.pointsYearlyEliteRankCacheKey === cacheKey) {
      return state.pointsYearlyEliteRankCache;
    }

    var years = selectedHistoryYears();
    var bySeason = Object.create(null);
    var seenPlayers = Object.create(null);

    for (var t = 0; t < state.teams.length; t += 1) {
      var players = state.teams[t] && state.teams[t].players ? state.teams[t].players : [];
      for (var p = 0; p < players.length; p += 1) {
        var player = players[p];
        var playerId = safeStr(player && player.id);
        if (!playerId || seenPlayers[playerId]) continue;
        seenPlayers[playerId] = true;
        var groupKey = safeStr(player && player.positionGroup).toUpperCase() || "OTHER";
        for (var y = 0; y < years.length; y += 1) {
          var season = safeStr(years[y]);
          var eliteSummary = seasonEliteWeekSummaryForPlayer(player, season);
          if (safeInt(eliteSummary.bucketWeeks, 0) <= 0) continue;
          if (!bySeason[season]) bySeason[season] = Object.create(null);
          if (!bySeason[season][groupKey]) bySeason[season][groupKey] = [];
          var yearlyRow = playerYearlyHistoryRow(player, season);
          bySeason[season][groupKey].push({
            id: playerId,
            name: safeStr(player && player.name),
            eliteWeeks: safeInt(eliteSummary.eliteWeeks, 0),
            points: yearlyRow ? safeNum(yearlyRow[0], 0) : 0
          });
        }
      }
    }

    var rankMap = Object.create(null);
    var seasons = Object.keys(bySeason);
    for (var i = 0; i < seasons.length; i += 1) {
      var seasonKey = seasons[i];
      rankMap[seasonKey] = Object.create(null);
      var groups = Object.keys(bySeason[seasonKey] || {});
      for (var g = 0; g < groups.length; g += 1) {
        var items = bySeason[seasonKey][groups[g]] || [];
        items.slice().sort(function (a, b) {
          var eliteDelta = safeInt(b.eliteWeeks, 0) - safeInt(a.eliteWeeks, 0);
          if (eliteDelta !== 0) return eliteDelta;
          var pointsDelta = safeNum(b.points, 0) - safeNum(a.points, 0);
          if (Math.abs(pointsDelta) > 0.0001) return pointsDelta;
          return compareText(a.name, b.name);
        }).forEach(function (item, index) {
          rankMap[seasonKey][item.id] = index + 1;
        });
      }
    }

    state.pointsYearlyEliteRankCacheKey = cacheKey;
    state.pointsYearlyEliteRankCache = rankMap;
    return rankMap;
  }

  function rosterPointsSummaryForPlayer(player) {
    var pid = safeStr(player && player.id);
    if (!pid) {
      return {
        overallPoints: 0,
        overallGames: 0,
        overallPpg: 0,
        starterPoints: 0,
        starterGames: 0,
        starterPpg: 0,
        hasOverall: false,
        hasStarter: false
      };
    }

    var cacheKey = normalizeRosterPointMode(state.pointsMode);
    if (state.rosterPointsSummaryCacheKey !== cacheKey) {
      clearRosterPointsSummaryCache();
      state.rosterPointsSummaryCacheKey = cacheKey;
    }
    if (state.rosterPointsSummaryByPlayer[pid]) return state.rosterPointsSummaryByPlayer[pid];

    var seasons = rosterPointSeasonsForMode(cacheKey);
    var overallPoints = 0;
    var overallGames = 0;
    var starterPoints = 0;
    var starterGames = 0;

    for (var i = 0; i < seasons.length; i += 1) {
      var season = seasons[i];
      var yearly = playerYearlyHistoryRow(player, season);
      if (yearly) {
        overallPoints += safeNum(yearly[0], 0);
        overallGames += safeInt(yearly[1], 0);
      }

      var maxWeek = historySeasonWeekMax(season);
      for (var week = 1; week <= maxWeek; week += 1) {
        var weekly = playerWeeklyHistoryRow(player, season, week);
        if (!weekly || safeInt(weekly[2], 0) !== 1) continue;
        starterPoints += safeNum(weekly[0], 0);
        starterGames += 1;
      }
    }

    var summary = {
      overallPoints: overallPoints,
      overallGames: overallGames,
      overallPpg: overallGames > 0 ? (overallPoints / overallGames) : 0,
      starterPoints: starterPoints,
      starterGames: starterGames,
      starterPpg: starterGames > 0 ? (starterPoints / starterGames) : 0,
      hasOverall: overallGames > 0,
      hasStarter: starterGames > 0
    };
    state.rosterPointsSummaryByPlayer[pid] = summary;
    return summary;
  }

  function sortTeamsForDisplay(teams) {
    var list = Array.isArray(teams) ? teams.slice() : [];
    var viewer = pad4(state.viewerFranchiseId || (state.ctx && state.ctx.franchiseId));
    list.sort(function (a, b) {
      var aOwn = viewer && pad4(a && a.id) === viewer ? 1 : 0;
      var bOwn = viewer && pad4(b && b.id) === viewer ? 1 : 0;
      if (aOwn !== bOwn) return bOwn - aOwn;
      return compareText(a && a.name, b && b.name);
    });
    return list;
  }

  function fetchPointsMapForYear(ctx, yearStr) {
    var hostUrl = buildExportUrl(ctx.hostOrigin, yearStr, "playerScores", {
      L: ctx.leagueId,
      W: "YTD"
    });
    var apiUrl = buildApiExportUrl(yearStr, "playerScores", {
      L: ctx.leagueId,
      W: "YTD"
    });

    function hasAnyScores(map) {
      var keys = Object.keys(map || {});
      for (var i = 0; i < keys.length; i += 1) {
        if (safeNum(map[keys[i]], 0) !== 0) return true;
      }
      return keys.length > 0;
    }

    return fetchJson(hostUrl, { credentials: "include" })
      .then(function (payload) {
        var map = toScoreMap(payload);
        if (hasAnyScores(map)) return map;
        return fetchJson(apiUrl, { credentials: "omit" }).then(function (apiPayload) {
          return toScoreMap(apiPayload);
        });
      })
      .catch(function () {
        return fetchJson(apiUrl, { credentials: "omit" }).then(function (payload) {
          return toScoreMap(payload);
        }).catch(function () {
          return Object.create(null);
        });
      });
  }

  function hydrateTeamsWithPointsHistory(ctx, teams) {
    var years = buildPointYears();
    var requests = years.map(function (y) {
      return fetchPointsMapForYear(ctx, y);
    });

    return Promise.all(requests).then(function (maps) {
      var yearIndex = Object.create(null);
      for (var i = 0; i < years.length; i += 1) yearIndex[years[i]] = maps[i] || Object.create(null);

      for (var t = 0; t < teams.length; t += 1) {
        var players = teams[t].players || [];
        for (var p = 0; p < players.length; p += 1) {
          var player = players[p];
          player.pointsByYear = Object.create(null);
          player.gamesByYear = Object.create(null);
          var cumulative = 0;
          for (var y = 0; y < years.length; y += 1) {
            var year = years[y];
            var score = safeNum(yearIndex[year][player.id], 0);
            player.pointsByYear[year] = score;
            player.gamesByYear[year] = 0;
            cumulative += score;
          }
          player.pointsCumulative = cumulative;
          player.gamesCumulative = 0;
        }
      }

      return years;
    }).catch(function () {
      var fallbackYear = safeStr(ctx && ctx.pointsFallbackYear);
      var fallbackYears = years.length ? years : buildPointYears();
      for (var t = 0; t < teams.length; t += 1) {
        var players = teams[t].players || [];
        for (var p = 0; p < players.length; p += 1) {
          var player = players[p];
          player.pointsByYear = Object.create(null);
          player.gamesByYear = Object.create(null);
          for (var y = 0; y < fallbackYears.length; y += 1) {
            player.pointsByYear[fallbackYears[y]] = 0;
            player.gamesByYear[fallbackYears[y]] = 0;
          }
          if (fallbackYear && player.pointsByYear[fallbackYear] != null) {
            player.pointsByYear[fallbackYear] = safeNum(player.points, 0);
          }
          player.pointsCumulative = fallbackYear && player.pointsByYear[fallbackYear] != null
            ? safeNum(player.pointsByYear[fallbackYear], 0)
            : 0;
          player.gamesCumulative = 0;
        }
      }
      return fallbackYears;
    });
  }

  function mergeGamesMapIntoTeams(yearStr, gamesMap) {
    var year = safeStr(yearStr);
    var map = gamesMap || Object.create(null);
    for (var t = 0; t < state.teams.length; t += 1) {
      var players = state.teams[t].players || [];
      for (var p = 0; p < players.length; p += 1) {
        var player = players[p];
        if (!player.gamesByYear) player.gamesByYear = Object.create(null);
        player.gamesByYear[year] = safeInt(map[player.id], 0);
        var totalGames = 0;
        var gameYears = Object.keys(player.gamesByYear || {});
        for (var i = 0; i < gameYears.length; i += 1) {
          totalGames += safeInt(player.gamesByYear[gameYears[i]], 0);
        }
        player.gamesCumulative = totalGames;
      }
    }
    state.gamesLoadedByYear[year] = true;
    delete state.gamesLoadingByYear[year];
  }

  function fetchWeeklyGamesMapForYear(ctx, yearStr) {
    var weeks = [];
    for (var w = 1; w <= MAX_SCORE_WEEKS; w += 1) weeks.push(w);

    function fetchWeek(weekNo) {
      var hostUrl = buildExportUrl(ctx.hostOrigin, yearStr, "playerScores", {
        L: ctx.leagueId,
        W: String(weekNo)
      });
      var apiUrl = buildApiExportUrl(yearStr, "playerScores", {
        L: ctx.leagueId,
        W: String(weekNo)
      });
      return fetchJson(hostUrl, { credentials: "include" })
        .then(function (payload) { return toScoreMap(payload); })
        .catch(function () {
          return fetchJson(apiUrl, { credentials: "omit" })
            .then(function (payload) { return toScoreMap(payload); })
            .catch(function () { return Object.create(null); });
        });
    }

    return Promise.all(weeks.map(fetchWeek)).then(function (maps) {
      var totals = Object.create(null);
      for (var i = 0; i < maps.length; i += 1) {
        var weekMap = maps[i] || {};
        var ids = Object.keys(weekMap);
        for (var j = 0; j < ids.length; j += 1) {
          var pid = ids[j];
          if (safeNum(weekMap[pid], 0) === 0) continue;
          totals[pid] = safeInt(totals[pid], 0) + 1;
        }
      }
      return totals;
    });
  }

  function ensureGamesLoadedForYear(yearStr) {
    var year = safeStr(yearStr);
    if (!year) return Promise.resolve();
    if (state.gamesLoadedByYear[year]) return Promise.resolve();
    if (state.gamesLoadingByYear[year]) return state.gamesLoadingByYear[year];

    var task = fetchWeeklyGamesMapForYear(state.ctx, year)
      .then(function (gamesMap) {
        mergeGamesMapIntoTeams(year, gamesMap);
        renderTeams();
      })
      .catch(function () {
        mergeGamesMapIntoTeams(year, Object.create(null));
      });

    state.gamesLoadingByYear[year] = task;
    return task;
  }

  function ensureGamesLoadedForCurrentMode() {
    if (safeStr(state.pointsMode).toLowerCase() === "historical") {
      return Promise.resolve();
    }
    if (state.pointsMode === "cumulative") {
      var years = state.pointYears && state.pointYears.length ? state.pointYears.slice() : buildPointYears();
      return Promise.all(years.map(ensureGamesLoadedForYear));
    }
    var year = safeStr(state.pointsMode || (state.pointYears[0] || state.ctx.year));
    return ensureGamesLoadedForYear(year);
  }

  function pointsForPlayer(player) {
    if (!player) return 0;
    if (safeStr(state.pointsMode).toLowerCase() === "historical") {
      return safeNum(rosterPointsSummaryForPlayer(player).overallPoints, 0);
    }
    if (state.pointsMode === "cumulative") return safeNum(player.pointsCumulative, 0);

    var key = safeStr(state.pointsMode || (state.pointYears[0] || state.ctx.year));
    if (!key) return 0;

    var map = player.pointsByYear || {};
    if (map[key] == null) return 0;
    return safeNum(map[key], 0);
  }

  function gamesForPlayer(player) {
    if (!player) return 0;
    if (safeStr(state.pointsMode).toLowerCase() === "historical") {
      return safeInt(rosterPointsSummaryForPlayer(player).overallGames, 0);
    }
    if (state.pointsMode === "cumulative") return safeInt(player.gamesCumulative, 0);
    var key = safeStr(state.pointsMode || (state.pointYears[0] || state.ctx.year));
    if (!key) return 0;
    var map = player.gamesByYear || {};
    return safeInt(map[key], 0);
  }

  function ppgForPlayer(player) {
    var games = gamesForPlayer(player);
    if (games <= 0) return 0;
    return safeNum(pointsForPlayer(player), 0) / games;
  }

  function formatPoints(n) {
    var v = safeNum(n, 0);
    if (Math.abs(v - Math.round(v)) < 0.001) {
      return Math.round(v).toLocaleString("en-US");
    }
    return (Math.round(v * 10) / 10).toLocaleString("en-US", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    });
  }

  function formatPpg(n, games) {
    if (safeInt(games, 0) <= 0) return "—";
    return (Math.round(safeNum(n, 0) * 10) / 10).toLocaleString("en-US", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    });
  }

  function compareText(a, b) {
    return safeStr(a).localeCompare(safeStr(b), undefined, { sensitivity: "base" });
  }

  function sortStateForView(view) {
    if (!state.sorts[view]) {
      state.sorts[view] = {
        key: view === "franchise" ? "franchise" : (view === "contract" ? "player" : (view === "points" ? "points" : "salary")),
        dir: view === "roster" || view === "points" ? "desc" : "asc"
      };
    }
    return state.sorts[view];
  }

  function sortDirMultiplier(view) {
    return sortStateForView(view).dir === "desc" ? -1 : 1;
  }

  function sortArrow(view, key) {
    var sort = sortStateForView(view);
    if (sort.key !== key) return "↕";
    return sort.dir === "desc" ? "▼" : "▲";
  }

  function sortableHeader(view, key, label, extraClass) {
    var sort = sortStateForView(view);
    var isSorted = sort.key === key;
    var cls = "is-sortable" + (isSorted ? " is-sorted" : "") + (extraClass ? " " + extraClass : "");
    return (
      '<th class="' + cls + '" data-action="sort-header" data-sort-view="' + escapeHtml(view) + '" data-sort-key="' + escapeHtml(key) + '">' +
        escapeHtml(label) + ' <span class="rwb-sort-indicator">' + escapeHtml(sortArrow(view, key)) + '</span>' +
      '</th>'
    );
  }

  function sortPlayersForRoster(players) {
    var list = (players || []).slice();
    var sort = sortStateForView("roster");
    var dir = sortDirMultiplier("roster");
    list.sort(function (a, b) {
      if (!!a.isTaxi !== !!b.isTaxi) return a.isTaxi ? 1 : -1;
      var delta = 0;
      switch (sort.key) {
        case "contract_length":
          delta = contractLengthForPlayer(a) - contractLengthForPlayer(b);
          break;
        case "years":
          delta = safeInt(a.years, 0) - safeInt(b.years, 0);
          break;
        case "guarantee":
          delta = guaranteedContractValueForPlayer(a) - guaranteedContractValueForPlayer(b);
          break;
        case "penalty": {
          var penA = capPenaltyAmountForPlayer(a), penB = capPenaltyAmountForPlayer(b);
          if (!Number.isFinite(penA) || !Number.isFinite(penB)) {
            if (Number.isFinite(penA) !== Number.isFinite(penB)) return Number.isFinite(penA) ? -1 : 1;   // unpriced last, either direction
            delta = 0;
          } else {
            delta = penA - penB;
          }
          break;
        }
        case "salary":
          delta = safeInt(a.salary, 0) - safeInt(b.salary, 0);
          break;
        case "salary_rank":
          delta = safeInt(a.positionSalaryRank || 999999, 999999) - safeInt(b.positionSalaryRank || 999999, 999999);
          break;
        case "aav":
          delta = safeInt(a.aav, 0) - safeInt(b.aav, 0);
          break;
        case "aav_rank":
          delta = safeInt(a.positionAavRank || 999999, 999999) - safeInt(b.positionAavRank || 999999, 999999);
          break;
        case "tcv":
          delta = totalContractValueForPlayer(a) - totalContractValueForPlayer(b);
          break;
        case "type":
          delta = compareText(a.type, b.type);
          break;
        case "name":
        default:
          delta = compareText(a.name, b.name);
          break;
      }
      if (delta === 0) delta = compareText(a.name, b.name);
      return delta * dir;
    });
    return list;
  }

  function sortPlayersForPlan(players) {
    var list = (players || []).slice();
    var sort = sortStateForView("contract");
    var dir = sortDirMultiplier("contract");
    list.sort(function (a, b) {
      var aProj = [displayedSalaryForPlan(a, 0), displayedSalaryForPlan(a, 1), displayedSalaryForPlan(a, 2)];
      var bProj = [displayedSalaryForPlan(b, 0), displayedSalaryForPlan(b, 1), displayedSalaryForPlan(b, 2)];
      var delta = 0;
      switch (sort.key) {
        case "position":
          delta = positionSortValue(a.positionGroup) - positionSortValue(b.positionGroup);
          if (delta === 0) delta = compareText(a.positionGroup, b.positionGroup);
          break;
        case "tcv":
          delta = totalContractValueForPlayer(a) - totalContractValueForPlayer(b);
          break;
        case "aav":
          delta = safeInt(a.aav, 0) - safeInt(b.aav, 0);
          break;
        case "expires":
          delta = compareText(projectedExpiryLabel(a), projectedExpiryLabel(b));
          break;
        case "year0":
          delta = safeInt(aProj[0], 0) - safeInt(bProj[0], 0);
          break;
        case "year1":
          delta = safeInt(aProj[1], 0) - safeInt(bProj[1], 0);
          break;
        case "year2":
          delta = safeInt(aProj[2], 0) - safeInt(bProj[2], 0);
          break;
        case "type":
          delta = compareText(a.type, b.type);
          break;
        case "player":
        default:
          delta = compareText(a.name, b.name);
          if (delta === 0) delta = positionSortValue(a.positionGroup) - positionSortValue(b.positionGroup);
          break;
      }
      if (delta === 0) delta = compareText(a.name, b.name);
      return delta * dir;
    });
    return list;
  }

  function sortPlayersForPoints(players) {
    var list = (players || []).slice();
    var sort = sortStateForView("points");
    var dir = sortDirMultiplier("points");
    list.sort(function (a, b) {
      var aSummary = summarizePointsSelection(a);
      var bSummary = summarizePointsSelection(b);
      var delta = 0;
      switch (sort.key) {
        case "position":
          delta = positionSortValue(a.positionGroup) - positionSortValue(b.positionGroup);
          if (delta === 0) delta = compareText(a.positionGroup, b.positionGroup);
          break;
        case "ppg":
          delta = safeNum(aSummary.ppg, 0) - safeNum(bSummary.ppg, 0);
          break;
        case "rank":
          if (state.pointsHistoryMode === "weekly") {
            delta = safeInt(aSummary.eliteWeeks, 0) - safeInt(bSummary.eliteWeeks, 0);
            if (delta === 0) delta = safeInt(aSummary.neutralWeeks, 0) - safeInt(bSummary.neutralWeeks, 0);
            if (delta === 0) delta = safeInt(bSummary.dudWeeks, 0) - safeInt(aSummary.dudWeeks, 0);
            if (delta === 0) delta = safeNum(aSummary.points, 0) - safeNum(bSummary.points, 0);
          } else {
            var aRank = safeInt(aSummary.bestRank, 999999);
            var bRank = safeInt(bSummary.bestRank, 999999);
            delta = aRank - bRank;
          }
          break;
        case "ppg_rank":
          var aPpgRank = safeInt(aSummary.bestPpgRank, 999999);
          var bPpgRank = safeInt(bSummary.bestPpgRank, 999999);
          delta = aPpgRank - bPpgRank;
          break;
        case "starts":
          delta = safeInt(aSummary.starts, 0) - safeInt(bSummary.starts, 0);
          break;
        case "points":
          delta = safeNum(aSummary.points, 0) - safeNum(bSummary.points, 0);
          break;
        case "player":
        default:
          delta = compareText(a.name, b.name);
          break;
      }
      if (delta === 0) delta = compareText(a.name, b.name);
      return delta * dir;
    });
    return list;
  }

  function matchesFilters(player, options) {
    var opts = options && typeof options === "object" ? options : {};
    if (!player) return false;

    if (!opts.skipSearch && searchFilterEnabledForView() && state.search) {
      var hay = [
        player.name,
        player.position,
        player.positionGroup,
        positionGroupLabel(player.positionGroup),
        player.nflTeam,
        player.type,
        player.special,
        player.teamName
      ].join(" ").toLowerCase();
      if (hay.indexOf(state.search) === -1) return false;
    }

    if (state.filterPosition && safeStr(player.positionGroup).toUpperCase() !== state.filterPosition) {
      return false;
    }

    if (contractTypeFilterEnabledForView() && state.filterType && contractBucket(player.type, player.special) !== state.filterType) {
      return false;
    }

    if (state.filterRosterStatus === "active" && (player.isTaxi || player.isIr)) {
      return false;
    }

    if (state.filterRosterStatus === "taxi" && !player.isTaxi) {
      return false;
    }

    if (state.filterRosterStatus === "ir" && !player.isIr) {
      return false;
    }

    if (!opts.skipContractAction && contractActionFilterEnabledForView() && state.filterContractAction && !playerMatchesContractActionFilter(player, state.filterContractAction)) {
      return false;
    }

    return true;
  }

  function renderDatalistOptions(listEl, values) {
    if (!listEl) return;
    var items = Array.isArray(values) ? values : [];
    listEl.innerHTML = items.map(function (value) {
      return '<option value="' + escapeHtml(safeStr(value)) + '"></option>';
    }).join("");
  }

  function searchSuggestionMatches(value, query) {
    var q = safeStr(query).trim().toLowerCase();
    var text = safeStr(value).trim().toLowerCase();
    if (!q || !text) return false;
    if (text.indexOf(q) === 0) return true;
    var parts = text.split(/[\s,./-]+/);
    for (var i = 0; i < parts.length; i += 1) {
      if (parts[i] && parts[i].indexOf(q) === 0) return true;
    }
    return false;
  }

  function currentSearchSuggestions(query) {
    var q = safeStr(query).trim().toLowerCase();
    if (!q) return [];

    var selectedTeam = normalizedSelectedTeamId();
    var seen = Object.create(null);
    var results = [];

    function addSuggestion(value) {
      var label = safeStr(value).trim();
      var key = label.toLowerCase();
      if (!label || seen[key]) return;
      if (!searchSuggestionMatches(label, q)) return;
      seen[key] = true;
      results.push(label);
    }

    if (state.view === "tag" && !tagBreakdownActive()) {
      var tagRows = currentTagPlanRows();
      for (var r = 0; r < tagRows.length; r += 1) {
        var tagRow = tagRows[r] || {};
        if (selectedTeam !== ALL_TEAMS_VALUE && pad4(tagRow.franchise_id) !== selectedTeam) continue;
        if (!tagRowMatchesFilters(tagRow, { skipSearch: true })) continue;
        addSuggestion(tagRow.player_name);
      }
    } else {
      var teams = scopedTeamsForDisplay();
      for (var t = 0; t < teams.length; t += 1) {
        var players = teams[t] && teams[t].players ? teams[t].players : [];
        for (var p = 0; p < players.length; p += 1) {
          var player = players[p] || {};
          if (!matchesFilters(player, { skipSearch: true })) continue;
          addSuggestion(player.name);
        }
      }
    }

    results.sort(compareText);
    return results.slice(0, 12);
  }

  function renderSearchSuggestions() {
    var suggestions = currentSearchSuggestions(state.search);
    renderDatalistOptions(els.searchSuggestions, suggestions);
    renderDatalistOptions(els.browseSearchSuggestions, suggestions);
  }

  function groupByPosition(players) {
    var map = Object.create(null);
    for (var i = 0; i < players.length; i += 1) {
      var p = players[i] || {};
      var key = safeStr(p.positionGroup || "OTHER").toUpperCase();
      if (!map[key]) map[key] = [];
      map[key].push(p);
    }

    var keys = Object.keys(map);
    keys.sort(function (a, b) {
      var av = positionSortValue(a);
      var bv = positionSortValue(b);
      if (av !== bv) return av - bv;
      return a.localeCompare(b);
    });

    var out = [];
    for (var x = 0; x < keys.length; x += 1) {
      var key = keys[x];
      var rows = sortPlayersForRoster(map[key]);
      out.push({ key: key, label: positionGroupLabel(key), players: rows });
    }
    return out;
  }

  function ensureMount() {
    var mount = document.getElementById("roster-workbench");
    if (mount) return mount;

    mount = document.createElement("div");
    mount.id = "roster-workbench";

    var anchor =
      document.querySelector(".ups-hotlinks-shell") ||
      document.getElementById("container-wrap") ||
      document.body;

    if (anchor && anchor.parentNode) {
      anchor.parentNode.insertBefore(mount, anchor.nextSibling);
    } else {
      document.body.appendChild(mount);
    }

    return mount;
  }

  function renderSkeleton() {
    var mount = ensureMount();
    mount.innerHTML =
      '<div id="rwbApp">' +
        '<div class="rwb-shell">' +
          // Dry-run banner — only visible when ?dry_run=1 in URL (or
          // window.UPS_RWB_DRY_RUN set). Bright teal so it can't be
          // missed when active. See IS_DRY_RUN_MODE near top of file.
          (IS_DRY_RUN_MODE
            ? '<div class="rwb-dryrun-banner" role="status">'
                + '<strong>DRY RUN MODE ACTIVE</strong>'
                + ' — contract submissions on this page will NOT be sent to MFL.'
                + ' Audit rows still land in D1 (flagged <code>dry_run=1</code>);'
                + ' Discord announcements go to the test channel only.'
                + ' Remove <code>?dry_run=1</code> from the URL to disable.'
              + '</div>'
            : '') +
          '<header class="rwb-hero">' +
            '<div class="rwb-hero-main">' +
              '<div class="rwb-hero-copy">' +
                '<div class="rwb-hero-eyebrow">UPS League Office</div>' +
                '<h1 class="rwb-title">Front Office</h1>' +
                '<div class="rwb-hero-subtitle">Contracts, cap planning, roster actions, and deadline context in one place.</div>' +
              '</div>' +
            '</div>' +
          '</header>' +
          '<section class="rwb-toolbar" aria-label="Roster toolbar">' +
            '<div class="rwb-toolbar-topline">' +
              '<div class="rwb-toolbar-note" id="rwbToolbarNote">Loading roster data...</div>' +
            '</div>' +
            '<div class="rwb-toolbar-main" id="rwbToolbarMain">' +
              '<div class="rwb-toolbar-panel rwb-toolbar-panel-nav">' +
                '<div class="rwb-toolbar-section-label">Views</div>' +
                // Scoring + Bye Chart tabs removed 2026-05-15 — those
                // belong to weekly-roster-management, not cap management
                // (Front Office's job). Player Stats covers the scoring
                // surface; Bye Chart lives more naturally on a future
                // Game Day or lineup-management page. Code paths for
                // `points` + `bye` view modes left in place (renderers,
                // state handling, etc.) so they can be revived without
                // archaeology if needed.
                // is-active class is bound to state.view so the toolbar
                // re-render after a view-switch click reflects the new
                // selection. Previously this was hardcoded on Contract
                // View so the button group always looked like Contract
                // was selected even after switching to Cap Plan/Tagging
                // (Keith 2026-05-15).
                (function () {
                  function viewBtn(id, view, label) {
                    var isActive = state.view === view;
                    return '<button type="button" id="' + id + '" class="rwb-btn rwb-btn-ghost' + (isActive ? ' is-active' : '') + '" data-action="view-switch" data-view="' + view + '" role="tab" aria-selected="' + (isActive ? 'true' : 'false') + '">' + label + '</button>';
                  }
                  return '<div class="rwb-view-switch" role="tablist" aria-label="View mode">' +
                    viewBtn("rwbViewRoster",   "roster",   "Contract View") +
                    viewBtn("rwbViewContract", "contract", "Cap Plan") +
                    viewBtn("rwbViewTag",      "tag",      "Tagging") +
                  '</div>';
                })() +
              '</div>' +
              '<div class="rwb-toolbar-panel rwb-toolbar-panel-browse">' +
                '<div class="rwb-toolbar-section-label">Browse</div>' +
                '<div class="rwb-toolbar-browse-grid" id="rwbToolbarBrowseGrid">' +
                  '<label class="rwb-field"><span>Team</span><select id="rwbJumpTeam" class="rwb-select"><option value="">Select team...</option></select></label>' +
                  '<div id="rwbPointsControls" class="rwb-toolbar-points"></div>' +
                '</div>' +
                '<div class="rwb-browse-controls" id="rwbFiltersToggleWrap">' +
                  '<button type="button" id="rwbToggleFilters" class="rwb-btn rwb-btn-ghost rwb-toolbar-disclosure-btn" aria-expanded="false" aria-controls="rwbAdvancedFilters">Filters</button>' +
                  '<button type="button" id="rwbResetFilters" class="rwb-btn rwb-btn-ghost">Clear Filters</button>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div id="rwbAdvancedFilters" class="rwb-toolbar-advanced">' +
              '<div class="rwb-toolbar-panel rwb-toolbar-panel-filters">' +
                '<div class="rwb-toolbar-section-label">Filters</div>' +
                '<div class="rwb-toolbar-filter-grid">' +
                  '<label class="rwb-field rwb-field-search"><span>Search</span><input id="rwbSearch" class="rwb-input" type="search" placeholder="Player, team, or contract" autocomplete="off" list="rwbSearchSuggestions"><datalist id="rwbSearchSuggestions"></datalist></label>' +
                  '<label class="rwb-field"><span>Position</span><select id="rwbFilterPosition" class="rwb-select"><option value="">All Groups</option></select></label>' +
                  '<label class="rwb-field"><span>Contract</span><select id="rwbFilterType" class="rwb-select"><option value="">All Contract Types</option></select></label>' +
                  '<label class="rwb-field"><span>Roster Status</span><select id="rwbFilterRosterStatus" class="rwb-select"><option value="">All</option></select></label>' +
                  '<label class="rwb-field"><span>Contract Options</span><select id="rwbFilterContractAction" class="rwb-select"><option value="">All Contract Options</option></select></label>' +
                  '<label class="rwb-field" hidden style="display:none" aria-hidden="true"><span>Impact</span><select id="rwbFilterByeImpact" class="rwb-select" disabled><option value="">All Impact</option></select></label>' +
                '</div>' +
                '<div class="rwb-toolbar-filter-footer"></div>' +
              '</div>' +
            '</div>' +
            '<div class="rwb-status" id="rwbStatus" hidden></div>' +
          '</section>' +
          '<section id="rwbTeamList" class="rwb-team-list" aria-live="polite"><div class="rwb-loading">Loading roster data...</div></section>' +
          '<div id="rwbPlayerModal" class="rwb-modal" hidden aria-hidden="true">' +
            '<div class="rwb-modal-backdrop" data-action="close-player-modal"></div>' +
            '<div class="rwb-modal-shell" role="dialog" aria-modal="true" aria-labelledby="rwbPlayerModalTitle">' +
              '<div class="rwb-modal-head">' +
                '<div id="rwbPlayerModalTitle" class="rwb-modal-title">Player Actions</div>' +
                '<button type="button" class="rwb-modal-close" data-action="close-player-modal" aria-label="Close">×</button>' +
              '</div>' +
              '<div id="rwbPlayerModalBody" class="rwb-modal-body"></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    els.app = document.getElementById("rwbApp");
    els.toolbarMain = document.getElementById("rwbToolbarMain");
    els.jumpTeam = document.getElementById("rwbJumpTeam");
    els.jumpTeamField = els.jumpTeam ? els.jumpTeam.closest(".rwb-field") : null;
    els.browsePanel = els.jumpTeam ? els.jumpTeam.closest(".rwb-toolbar-panel") : null;
    els.browseGrid = document.getElementById("rwbToolbarBrowseGrid");
    els.pointsControls = document.getElementById("rwbPointsControls");
    els.browseSearch = null;
    els.pointsMode = null;
    els.pointsHistoryMode = null;
    els.pointsHistoryYearStart = null;
    els.pointsHistoryYearEnd = null;
    els.pointsHistorySeason = null;
    els.pointsHistoryWeekStart = null;
    els.pointsHistoryWeekEnd = null;
    els.tagDisplayYear = null;
    els.search = document.getElementById("rwbSearch");
    els.searchSuggestions = document.getElementById("rwbSearchSuggestions");
    els.searchField = els.search ? els.search.closest(".rwb-field") : null;
    els.advanced = document.getElementById("rwbAdvancedFilters");
    els.toggleFiltersWrap = document.getElementById("rwbFiltersToggleWrap");
    els.toggleFilters = document.getElementById("rwbToggleFilters");
    els.filterPosition = document.getElementById("rwbFilterPosition");
    els.filterPositionField = els.filterPosition ? els.filterPosition.closest(".rwb-field") : null;
    els.filterType = document.getElementById("rwbFilterType");
    els.filterTypeField = els.filterType ? els.filterType.closest(".rwb-field") : null;
    els.filterRosterStatus = document.getElementById("rwbFilterRosterStatus");
    els.filterRosterStatusField = els.filterRosterStatus ? els.filterRosterStatus.closest(".rwb-field") : null;
    els.filterContractAction = document.getElementById("rwbFilterContractAction");
    els.filterContractActionField = els.filterContractAction ? els.filterContractAction.closest(".rwb-field") : null;
    els.filterByeImpact = document.getElementById("rwbFilterByeImpact");
    els.filterByeImpactField = els.filterByeImpact ? els.filterByeImpact.closest(".rwb-field") : null;
    els.resetFilters = document.getElementById("rwbResetFilters");
    els.note = document.getElementById("rwbToolbarNote");
    els.status = document.getElementById("rwbStatus");
    els.teamList = document.getElementById("rwbTeamList");
    els.viewRoster = document.getElementById("rwbViewRoster");
    els.viewContract = document.getElementById("rwbViewContract");
    els.viewTag = document.getElementById("rwbViewTag");
    els.viewPoints = document.getElementById("rwbViewPoints");
    els.viewBye = document.getElementById("rwbViewBye");
    els.playerModal = document.getElementById("rwbPlayerModal");
    els.playerModalTitle = document.getElementById("rwbPlayerModalTitle");
    els.playerModalBody = document.getElementById("rwbPlayerModalBody");
  }

  function renderSelectOptions(select, options, selected) {
    if (!select) return;
    var html = [];
    for (var i = 0; i < options.length; i += 1) {
      var opt = options[i] || {};
      var value = safeStr(opt.value);
      var label = safeStr(opt.label);
      html.push(
        '<option value="' + escapeHtml(value) + '"' +
        (value === selected ? " selected" : "") +
        '>' + escapeHtml(label) + '</option>'
      );
    }
    select.innerHTML = html.join("");
  }

  function buildFilterOptionSets() {
    var groupsMap = Object.create(null);
    var contractActionCounts = Object.create(null);
    var teamsForFilters = scopedTeamsForDisplay();

    if (state.view === "tag" && state.tagData && state.tagData.rows) {
      for (var t = 0; t < state.tagData.rows.length; t += 1) {
        var tagRow = state.tagData.rows[t] || {};
        var tagGroup = safeStr(tagRow.positional_grouping || tagRow.position).toUpperCase();
        if (!tagGroup) continue;
        groupsMap[tagGroup] = true;
      }
    }

    for (var i = 0; i < teamsForFilters.length; i += 1) {
      var team = teamsForFilters[i] || {};
      var players = team.players || [];
      for (var j = 0; j < players.length; j += 1) {
        var player = players[j];
        var g = safeStr(player.positionGroup).toUpperCase();
        if (!g) continue;
        groupsMap[g] = true;
        if (!contractActionFilterEnabledForView()) continue;
        if (!matchesFilters(player, { skipContractAction: true })) continue;
        var actionFlags = playerContractActionFlags(player);
        for (var a = 1; a < CONTRACT_ACTION_FILTERS.length; a += 1) {
          var actionFilter = CONTRACT_ACTION_FILTERS[a];
          if (actionFlags[actionFilter.value]) {
            contractActionCounts[actionFilter.value] = safeInt(contractActionCounts[actionFilter.value], 0) + 1;
          }
        }
      }
    }

    var keys = Object.keys(groupsMap).sort(function (a, b) {
      var av = positionSortValue(a);
      var bv = positionSortValue(b);
      if (av !== bv) return av - bv;
      return a.localeCompare(b);
    });

    return {
      positions: [{ value: "", label: "All Groups" }].concat(
        keys.map(function (k) { return { value: k, label: positionGroupLabel(k) }; })
      ),
      contractActions: [CONTRACT_ACTION_FILTERS[0]].concat(
        CONTRACT_ACTION_FILTERS.slice(1)
          .filter(function (filterDef) { return safeInt(contractActionCounts[filterDef.value], 0) > 0; })
          .map(function (filterDef) {
            return {
              value: filterDef.value,
              label: filterDef.label + " (" + String(safeInt(contractActionCounts[filterDef.value], 0)) + ")"
            };
          })
      )
    };
  }

  function renderPointsControls() {
    if (!els.pointsControls) return;

    els.browseSearch = null;
    els.browseSearchSuggestions = null;
    els.pointsMode = null;
    els.pointsHistoryMode = null;
    els.pointsHistoryYearStart = null;
    els.pointsHistoryYearEnd = null;
    els.pointsHistorySeason = null;
    els.pointsHistoryWeekStart = null;
    els.pointsHistoryWeekEnd = null;
    els.pointsControls.hidden = !(scoringControlEnabledForView() || capPlanSubviewControlEnabledForView() || tagSubviewControlEnabledForView());

    if (!(scoringControlEnabledForView() || capPlanSubviewControlEnabledForView() || tagSubviewControlEnabledForView())) {
      els.pointsControls.className = "rwb-toolbar-points";
      els.pointsControls.innerHTML = "";
      return;
    }

    var browseSearchHtml =
      '<div class="rwb-toolbar-browse-search-wrap">' +
        '<label class="rwb-field rwb-field-search rwb-toolbar-browse-search">' +
          '<span>Player Search</span>' +
          '<input id="rwbBrowseSearch" class="rwb-input" type="search" placeholder="Search players..." autocomplete="off" list="rwbBrowseSearchSuggestions">' +
          '<datalist id="rwbBrowseSearchSuggestions"></datalist>' +
        '</label>' +
      '</div>';

    if (state.view === "contract") {
      var contractSubview = normalizeCapPlanSubview(state.contractSubView);
      els.pointsControls.className = "rwb-toolbar-points is-contract-view";
      els.pointsControls.hidden = false;
      els.pointsControls.innerHTML =
        '<div class="rwb-subview-switch" role="tablist" aria-label="Cap plan mode">' +
          '<button type="button" class="rwb-btn rwb-btn-ghost' + (contractSubview === "players" ? ' is-active' : '') + '" data-action="contract-subview" data-subview="players" role="tab" aria-selected="' + (contractSubview === "players" ? "true" : "false") + '">Player View</button>' +
          '<button type="button" class="rwb-btn rwb-btn-ghost' + (contractSubview === "summary" ? ' is-active' : '') + '" data-action="contract-subview" data-subview="summary" role="tab" aria-selected="' + (contractSubview === "summary" ? "true" : "false") + '">Summary View</button>' +
        '</div>';
      return;
    }

    if (state.view === "tag") {
      var tagSubview = normalizeTagSubview(state.tagSubView);
      els.pointsControls.className = "rwb-toolbar-points is-tag-view";
      els.pointsControls.hidden = false;
      els.pointsControls.innerHTML =
        '<div class="rwb-subview-switch" role="tablist" aria-label="Tag plan mode">' +
          '<button type="button" class="rwb-btn rwb-btn-ghost' + (tagSubview === "players" ? ' is-active' : '') + '" data-action="tag-subview" data-subview="players" role="tab" aria-selected="' + (tagSubview === "players" ? "true" : "false") + '">Eligible Players</button>' +
          '<button type="button" class="rwb-btn rwb-btn-ghost' + (tagSubview === "breakdown" ? ' is-active' : '') + '" data-action="tag-subview" data-subview="breakdown" role="tab" aria-selected="' + (tagSubview === "breakdown" ? "true" : "false") + '">Calc Breakdown</button>' +
        '</div>' +
        (tagSubview === "breakdown"
          ? '<label class="rwb-field"><span>Tag Year</span><select id="rwbTagDisplayYear" class="rwb-select"></select></label>'
          : "") +
        (tagSubview === "players" ? browseSearchHtml : "");
      els.tagDisplayYear = document.getElementById("rwbTagDisplayYear");
      if (els.tagDisplayYear) {
        renderSelectOptions(els.tagDisplayYear, tagDisplayYearOptions(), tagDisplaySeason());
      }
      els.browseSearch = document.getElementById("rwbBrowseSearch");
      els.browseSearchSuggestions = document.getElementById("rwbBrowseSearchSuggestions");
      return;
    }

    if (state.view === "points") {
      ensurePointsHistorySelection();
      var seasons = historySeasonsDescending();
      if (!seasons.length) seasons = buildPointYears();
      var weeklyMode = state.pointsHistoryMode === "weekly";
      var seasonValue = safeStr(state.pointsHistorySeason || seasons[0]);
      var maxWeek = historySeasonWeekMax(seasonValue);
      var weekOptions = [];
      for (var week = 1; week <= maxWeek; week += 1) {
        weekOptions.push({ value: String(week), label: "Week " + week });
      }

      els.pointsControls.className = "rwb-toolbar-points " + (weeklyMode ? "is-history-weekly" : "is-history-yearly");
      els.pointsControls.innerHTML =
        browseSearchHtml +
        '<div class="rwb-field rwb-field-mode-toggle">' +
          '<span>View</span>' +
          '<div class="rwb-points-mode-switch" role="tablist" aria-label="Scoring history mode">' +
            '<button type="button" class="rwb-btn rwb-btn-ghost' + (weeklyMode ? ' is-active' : '') + '" data-action="points-history-mode" data-mode="weekly" role="tab" aria-selected="' + (weeklyMode ? 'true' : 'false') + '">Weekly</button>' +
            '<button type="button" class="rwb-btn rwb-btn-ghost' + (!weeklyMode ? ' is-active' : '') + '" data-action="points-history-mode" data-mode="yearly" role="tab" aria-selected="' + (!weeklyMode ? 'true' : 'false') + '">Yearly</button>' +
          '</div>' +
        '</div>' +
        (weeklyMode
          ? '<label class="rwb-field"><span>Season</span><select id="rwbPointsHistorySeason" class="rwb-select"></select></label>' +
            '<label class="rwb-field"><span>Week From</span><select id="rwbPointsHistoryWeekStart" class="rwb-select"></select></label>' +
            '<label class="rwb-field"><span>Week To</span><select id="rwbPointsHistoryWeekEnd" class="rwb-select"></select></label>'
          : '<label class="rwb-field"><span>Year From</span><select id="rwbPointsHistoryYearStart" class="rwb-select"></select></label>' +
            '<label class="rwb-field"><span>Year To</span><select id="rwbPointsHistoryYearEnd" class="rwb-select"></select></label>');

      els.pointsHistoryYearStart = document.getElementById("rwbPointsHistoryYearStart");
      els.pointsHistoryYearEnd = document.getElementById("rwbPointsHistoryYearEnd");
      els.pointsHistorySeason = document.getElementById("rwbPointsHistorySeason");
      els.pointsHistoryWeekStart = document.getElementById("rwbPointsHistoryWeekStart");
      els.pointsHistoryWeekEnd = document.getElementById("rwbPointsHistoryWeekEnd");
      els.browseSearch = document.getElementById("rwbBrowseSearch");
      els.browseSearchSuggestions = document.getElementById("rwbBrowseSearchSuggestions");

      if (weeklyMode) {
        renderSelectOptions(els.pointsHistorySeason, seasons.map(function (season) {
          return { value: season, label: season };
        }), seasonValue);
        renderSelectOptions(els.pointsHistoryWeekStart, weekOptions, safeStr(state.pointsHistoryWeekStart || "1"));
        renderSelectOptions(els.pointsHistoryWeekEnd, weekOptions, safeStr(state.pointsHistoryWeekEnd || String(maxWeek)));
      } else {
        renderSelectOptions(els.pointsHistoryYearStart, seasons.map(function (season) {
          return { value: season, label: season };
        }), safeStr(state.pointsHistoryYearStart || seasons[seasons.length - 1]));
        renderSelectOptions(els.pointsHistoryYearEnd, seasons.map(function (season) {
          return { value: season, label: season };
        }), safeStr(state.pointsHistoryYearEnd || seasons[0]));
      }
      return;
    }

    if (state.view === "bye") {
      els.pointsControls.className = "rwb-toolbar-points is-bye-view";
      els.pointsControls.hidden = false;
      els.pointsControls.innerHTML =
        '<div class="rwb-bye-legend" aria-label="Bye view legend">' +
          '<span class="rwb-bye-legend-label">Bye Impact</span>' +
          '<span class="rwb-bye-legend-chip is-clear">0 clear</span>' +
          '<span class="rwb-bye-legend-chip is-light">1-2 depth</span>' +
          '<span class="rwb-bye-legend-chip is-medium">3-5 pressure</span>' +
          '<span class="rwb-bye-legend-chip is-heavy">6+ red</span>' +
        '</div>';
      return;
    }

    els.pointsControls.className = "rwb-toolbar-points";
    els.pointsControls.hidden = false;
    els.pointsControls.innerHTML =
      '<label class="rwb-field"><span>Scoring</span><select id="rwbPointsMode" class="rwb-select"></select></label>';
    els.pointsMode = document.getElementById("rwbPointsMode");

    var pointOptions = rosterPointModeOptions();
    state.pointsMode = normalizeRosterPointMode(state.pointsMode);
    renderSelectOptions(els.pointsMode, pointOptions, state.pointsMode);
  }

  function renderToolbar() {
    if (!els.jumpTeam) return;

    // Sync view-switch (Contract View / Cap Plan / Tagging) button
    // is-active class against state.view. The viewBtn HTML is built
    // once at toolbar creation time; without this refresh, clicking
    // between views updates the data but leaves the old button visually
    // highlighted (Keith 2026-05-15: clicked Contract View → data
    // switched but Cap Plan stayed lit).
    var VIEW_BTN_MAP = {
      "rwbViewRoster":   "roster",
      "rwbViewContract": "contract",
      "rwbViewTag":      "tag",
    };
    Object.keys(VIEW_BTN_MAP).forEach(function (btnId) {
      var btn = document.getElementById(btnId);
      if (!btn) return;
      var isActive = state.view === VIEW_BTN_MAP[btnId];
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-selected", isActive ? "true" : "false");
    });

    ensureSelectedTeamId();
    var jumpOptions = [{ value: ALL_TEAMS_VALUE, label: "All Teams" }];
    var orderedTeams = orderedTeamsForDropdown();
    for (var i = 0; i < orderedTeams.length; i += 1) {
      var team = orderedTeams[i];
      jumpOptions.push({ value: team.id, label: team.name });
    }
    renderSelectOptions(els.jumpTeam, jumpOptions, normalizedSelectedTeamId());
    renderPointsControls();

    els.search.value = state.search;
    if (els.browseSearch) els.browseSearch.value = state.search;
    renderSearchSuggestions();

    var sets = buildFilterOptionSets();
    renderSelectOptions(els.filterPosition, sets.positions, state.filterPosition);
    renderSelectOptions(els.filterType, CONTRACT_FILTERS, state.filterType);
    renderSelectOptions(els.filterRosterStatus, ROSTER_STATUS_FILTERS, state.filterRosterStatus);
    if (contractActionFilterEnabledForView()) {
      var contractActionValues = sets.contractActions.map(function (row) { return safeStr(row.value); });
      if (state.filterContractAction && contractActionValues.indexOf(state.filterContractAction) === -1) {
        state.filterContractAction = "";
      }
    } else {
      state.filterContractAction = "";
    }
    renderSelectOptions(els.filterContractAction, sets.contractActions, state.filterContractAction);
    renderSelectOptions(els.filterByeImpact, BYE_IMPACT_FILTERS, state.filterByeImpact);
    var showByeImpactFilter = state.view === "bye";
    if (els.jumpTeamField) els.jumpTeamField.hidden = !teamJumpEnabledForView();
    var showAdvancedSearch = searchFilterEnabledForView() && !browseSearchEnabledForView();
    if (els.searchField) {
      els.searchField.hidden = !showAdvancedSearch;
      els.searchField.style.display = showAdvancedSearch ? "" : "none";
      els.searchField.setAttribute("aria-hidden", showAdvancedSearch ? "false" : "true");
    }
    if (els.filterPositionField) els.filterPositionField.hidden = !positionFilterEnabledForView();
    if (els.filterTypeField) els.filterTypeField.hidden = !contractTypeFilterEnabledForView();
    if (els.filterRosterStatusField) els.filterRosterStatusField.hidden = !rosterStatusFilterEnabledForView();
    if (els.filterContractActionField) els.filterContractActionField.hidden = !contractActionFilterEnabledForView();
    if (els.filterByeImpact) els.filterByeImpact.disabled = !showByeImpactFilter;
    if (els.filterByeImpactField) {
      els.filterByeImpactField.hidden = !showByeImpactFilter;
      els.filterByeImpactField.style.display = showByeImpactFilter ? "" : "none";
      els.filterByeImpactField.setAttribute("aria-hidden", showByeImpactFilter ? "false" : "true");
    }
    if (els.browsePanel) {
      els.browsePanel.hidden = !(teamJumpEnabledForView() || scoringControlEnabledForView() || capPlanSubviewControlEnabledForView() || tagSubviewControlEnabledForView());
    }
    if (els.browseGrid) {
      els.browseGrid.classList.toggle("is-single-column", !teamJumpEnabledForView());
    }

    var filtersForcedOpen = filtersForcedOpenForView();
    var effectiveFiltersOpen = filtersForcedOpen || state.filtersOpen;
    var showFiltersToggle = !filtersForcedOpen && !capPlanSummaryViewActive() && !tagBreakdownActive();
    var activeFilterCount = 0;
    if (state.search && !browseSearchEnabledForView()) activeFilterCount += 1;
    if (state.filterPosition) activeFilterCount += 1;
    if (contractTypeFilterEnabledForView() && state.filterType) activeFilterCount += 1;
    if (rosterStatusFilterEnabledForView() && state.filterRosterStatus) activeFilterCount += 1;
    if (contractActionFilterEnabledForView() && state.filterContractAction) activeFilterCount += 1;
    if (state.view === "bye" && state.filterByeImpact) activeFilterCount += 1;

    if (els.toggleFiltersWrap) els.toggleFiltersWrap.hidden = !showFiltersToggle;
    if (els.toggleFilters) {
      els.toggleFilters.hidden = !showFiltersToggle;
      els.toggleFilters.textContent = (effectiveFiltersOpen ? "Hide Filters" : "Filters") + (activeFilterCount ? " (" + activeFilterCount + ")" : "");
      els.toggleFilters.setAttribute("aria-expanded", effectiveFiltersOpen ? "true" : "false");
      els.toggleFilters.classList.toggle("is-active", effectiveFiltersOpen);
    }
    if (els.resetFilters) {
      els.resetFilters.disabled = activeFilterCount <= 0;
      els.resetFilters.textContent = activeFilterCount > 0 ? ("Clear Filters (" + activeFilterCount + ")") : "Clear Filters";
    }
    if (els.advanced) {
      els.advanced.hidden = capPlanSummaryViewActive() || tagBreakdownActive() || !effectiveFiltersOpen;
      els.advanced.classList.toggle("is-open", effectiveFiltersOpen && !capPlanSummaryViewActive() && !tagBreakdownActive());
    }

    if (els.toolbarMain) {
      els.toolbarMain.classList.toggle("is-points-view", state.view === "points" || state.view === "tag");
    }
    if (els.viewRoster && els.viewContract && els.viewPoints) {
      var rosterActive = state.view === "roster";
      var contractActive = state.view === "contract";
      var tagActive = state.view === "tag";
      var pointsActive = state.view === "points";
      var byeActive = state.view === "bye";
      els.viewRoster.classList.toggle("is-active", rosterActive);
      els.viewContract.classList.toggle("is-active", contractActive);
      if (els.viewTag) els.viewTag.classList.toggle("is-active", tagActive);
      els.viewPoints.classList.toggle("is-active", pointsActive);
      if (els.viewBye) els.viewBye.classList.toggle("is-active", byeActive);
      els.viewRoster.setAttribute("aria-selected", rosterActive ? "true" : "false");
      els.viewContract.setAttribute("aria-selected", contractActive ? "true" : "false");
      if (els.viewTag) els.viewTag.setAttribute("aria-selected", tagActive ? "true" : "false");
      els.viewPoints.setAttribute("aria-selected", pointsActive ? "true" : "false");
      if (els.viewBye) els.viewBye.setAttribute("aria-selected", byeActive ? "true" : "false");
    }

    if (els.status) {
      if (state.flash && safeStr(state.flash.text)) {
        els.status.hidden = false;
        els.status.textContent = safeStr(state.flash.text);
        els.status.className = "rwb-status " + (state.flash.type === "error" ? "is-error" : "is-success");
      } else {
        els.status.hidden = true;
        els.status.textContent = "";
        els.status.className = "rwb-status";
      }
    }
  }

  function renderToolbarNote(visiblePlayers, totalPlayers, visibleTeams, totalTeams) {
    if (!els.note) return;

    var parts = [];
    parts.push(viewLabel(state.view));
    if (capPlanSummaryViewActive()) {
      parts.push("Showing " + visibleTeams + " of " + totalTeams + " teams");
    } else if (state.view === "tag" && tagBreakdownActive()) {
      parts.push("Showing " + visiblePlayers + " of " + totalPlayers + " positions");
    } else if (state.view === "tag") {
      parts.push("Showing " + visiblePlayers + " of " + totalPlayers + " tag candidates");
    } else {
      parts.push("Showing " + visiblePlayers + " of " + totalPlayers + " players");
    }
    if (positionFilterEnabledForView() && state.filterPosition) parts.push(positionGroupLabel(state.filterPosition));
    if (contractTypeFilterEnabledForView() && state.filterType) {
      if (state.filterType === "rookie") parts.push("Rookies");
      else if (state.filterType === "loaded") parts.push("Loaded");
      else if (state.filterType === "other") parts.push("All Other");
    }
    if (rosterStatusFilterEnabledForView() && state.filterRosterStatus) parts.push(rosterStatusFilterLabel(state.filterRosterStatus));
    if (contractActionFilterEnabledForView() && state.filterContractAction) parts.push(contractActionFilterLabel(state.filterContractAction));
    if (searchFilterEnabledForView() && state.search) parts.push('Search "' + state.search + '"');
    if (state.view === "points") {
      parts.push(currentPointsRangeLabel());
      var meta = pointsHistoryMeta();
      if (safeStr(meta.history_end_season) && safeStr(meta.history_end_season) !== safeStr(state.ctx && state.ctx.year)) {
        parts.push("Stored history through " + safeStr(meta.history_end_season));
      }
      if (state.pointsHistoryLoading) parts.push("Loading history");
      if (state.pointsHistoryError) parts.push("History unavailable");
      if (selectionNeedsLiveSeasonOverlay()) {
        if (state.liveSeasonPointsLoading) parts.push("Current season syncing live");
        else if (state.liveSeasonPointsError) parts.push("Current season live sync unavailable");
        else if (state.liveSeasonPoints && safeStr(state.liveSeasonPoints.season) === liveSeasonKey()) parts.push("Current season live");
      }
    } else if (state.view === "bye") {
      var byeSeason = latestCompletedSeasonForByeView();
      parts.push("Weighted by " + (byeSeason ? (byeSeason + " PPG rank") : "latest completed-season PPG rank"));
      parts.push("Shows bye-impact score plus players for each week");
      if (state.filterByeImpact) parts.push(byeImpactFilterLabel(state.filterByeImpact));
    } else if (state.view === "tag") {
      if (state.tagData && safeStr(state.tagData.sourceSeason)) {
        parts.push("Prior season " + safeStr(state.tagData.sourceSeason));
      }
      if (state.tagData && safeStr(state.tagData.cycleSeason) && !tagBreakdownActive()) {
        parts.push("Tag cycle " + safeStr(state.tagData.cycleSeason));
      }
      if (tagBreakdownActive()) {
        parts.push("Leaguewide tag cost breakdown");
        if (tagDisplaySeason()) parts.push(tagDisplaySeason() + " tagging");
        if (tagBreakdownUsesProjectedSeason()) parts.push("Projected until contract deadline lock");
      } else {
        parts.push("One offense and one defense tag can be active per team");
      }
      if (state.tagDataLoading) parts.push("Loading tag plan");
      if (state.tagDataError) parts.push("Tag data unavailable");
    }

    els.note.textContent = parts.join(" | ");
  }

  function teamHeaderHtml(team, filteredPlayers) {
    var logo = safeStr(team.logo);
    var allPlayers = team.players || [];
    var visiblePlayers = Array.isArray(filteredPlayers) ? filteredPlayers : allPlayers;
    var totalRosterPlayers = rosterCountForPlayers(allPlayers);
    var activeCount = activeRosterCountForPlayers(allPlayers);
    var irTotal = safeInt(team && team.summary && team.summary.ir, irCountForPlayers(allPlayers));
    var taxiTotal = safeInt(team && team.summary && team.summary.taxi, 0);
    var limit = rosterLimitSummary(totalRosterPlayers, state.ctx && state.ctx.year, new Date());
    var contractLimits = contractLimitSummaryForPlayers(visiblePlayers);
    var limitTitle = "Roster limit " + limit.rangeLabel;
    if (safeStr(limit.deadlineYmd) && limit.max > MAX_ROSTER_PLAYERS) {
      limitTitle += " until " + safeStr(limit.deadlineYmd);
    }
    var logoHtml = logo
      ? '<img class="rwb-team-logo" src="' + escapeHtml(logo) + '" alt="' + escapeHtml(team.name) + ' logo" title="' + escapeHtml(team.name) + '">' 
      : '<span class="rwb-team-logo-fallback" aria-hidden="true" title="' + escapeHtml(team.name) + '">' + escapeHtml(team.fid) + "</span>";
    var chips = [
      '<span class="rwb-chip"><span class="rwb-chip-label">Active</span><span class="rwb-chip-value">' + escapeHtml(String(activeCount)) + '</span></span>',
      '<span class="rwb-chip"><span class="rwb-chip-label">IR</span><span class="rwb-chip-value">' + escapeHtml(String(irTotal)) + '</span></span>',
      '<span class="rwb-chip"><span class="rwb-chip-label">Taxi</span><span class="rwb-chip-value">' + escapeHtml(String(taxiTotal)) + '</span></span>',
      '<span class="rwb-chip' + (limit.outOfRange ? ' is-bad' : '') + '" title="' + escapeHtml(limitTitle) + '"><span class="rwb-chip-label">Roster Min/Max</span><span class="rwb-chip-value">' + escapeHtml(limit.rangeLabel) + '</span></span>',
      '<span class="rwb-chip' + (contractLimits.threeYearNonRookie > 6 ? ' is-bad' : '') + '"><span class="rwb-chip-label">3Y Non-Rookie</span><span class="rwb-chip-value">' + escapeHtml(String(contractLimits.threeYearNonRookie) + '/6') + '</span></span>',
      contractLimits.loadedUnavailable
        ? '<span class="rwb-chip is-unavailable" title="' + escapeHtml(contractLimits.loadedUnavailable + " contract(s) could not be classified -- count may be understated") + '"><span class="rwb-chip-label">Loaded</span><span class="rwb-chip-value">' + escapeHtml(String(contractLimits.loaded) + '/5 (+' + contractLimits.loadedUnavailable + ' unresolved)') + '</span></span>'
        : '<span class="rwb-chip' + (contractLimits.loaded > 5 ? ' is-bad' : '') + '"><span class="rwb-chip-label">Loaded</span><span class="rwb-chip-value">' + escapeHtml(String(contractLimits.loaded) + '/5') + '</span></span>'
    ];
    if (!team.summary.compliance.ok) {
      chips.push(
        '<span class="rwb-chip is-bad"><span class="rwb-chip-label">Compliance</span><span class="rwb-chip-value">' + escapeHtml(team.summary.compliance.label) + '</span></span>'
      );
    }
    return (
      '<header class="rwb-team-head">' +
        '<div class="rwb-team-brand" title="' + escapeHtml(team.name) + '">' +
          logoHtml +
          '<span class="rwb-visually-hidden">' + escapeHtml(team.name) + '</span>' +
        '</div>' +
        '<div class="rwb-team-head-main">' +
          '<div class="rwb-chip-row">' +
            chips.join("") +
          '</div>' +
          teamCapSummaryHtml(team) +
        '</div>' +
      '</header>'
    );
  }

  function capAdjustmentPlayerRowsHtml(rows, bucket) {
    var filtered = [];
    for (var i = 0; i < rows.length; i += 1) {
      var r = rows[i] || {};
      if (r.bucket === bucket) filtered.push(r);
    }
    if (!filtered.length) return '';
    var html = '';
    for (var j = 0; j < filtered.length; j += 1) {
      var row = filtered[j];
      var playerLabel = safeStr(row.player_name) || safeStr(row.player_id) || "Unknown";
      var desc = safeStr(row.description);
      html +=
        '<tr class="rwb-cap-adj-player-row">' +
          '<th>' + escapeHtml(playerLabel) + (desc ? ' <span class="rwb-cap-adj-desc">' + escapeHtml(desc) + '</span>' : '') + '</th>' +
          '<td class="rwb-cell-num">' + escapeHtml(money(safeInt(row.amount, 0))) + '</td>' +
        '</tr>';
    }
    return html;
  }

  function teamCapSummaryHtml(team) {
    var totalSalary = safeInt(team && team.summary && team.summary.capTotal, 0);
    var totalAdjustments = safeInt(team && team.summary && team.summary.salaryAdjustmentTotal, 0);
    var breakdown = cloneSalaryAdjustmentBreakdown(team && team.summary && team.summary.salaryAdjustmentBreakdown);
    var capSpace = calculateCapSpace(totalSalary, totalAdjustments);
    var capSpaceClass = capSpace != null && capSpace < 0 ? " is-bad" : "";
    var capSpaceText = capSpace == null ? "—" : money(capSpace);
    var hasBreakdown = totalAdjustments !== 0 || breakdown.cutPlayers !== 0 || breakdown.tradedSalary !== 0 || breakdown.other !== 0;
    var teamId = pad4(team && team.id);

    var adjustmentsRowHtml;
    if (hasBreakdown) {
      adjustmentsRowHtml =
        '<tr class="rwb-cap-adj-row">' +
          '<th>' +
            '<button type="button" class="rwb-cap-adj-toggle" data-action="cap-adj-toggle" data-franchise-id="' + escapeHtml(teamId) + '" aria-expanded="false" aria-controls="rwbCapAdj-' + escapeHtml(teamId) + '">' +
              '<span class="rwb-cap-adj-caret" aria-hidden="true">▸</span>' +
              'Total Adjustments' +
            '</button>' +
          '</th>' +
          '<td class="rwb-cell-num">' + escapeHtml(money(totalAdjustments)) + '</td>' +
        '</tr>' +
        '<tr class="rwb-cap-adj-detail" id="rwbCapAdj-' + escapeHtml(teamId) + '" hidden>' +
          '<th class="rwb-cap-adj-sub-label">Dropped Players</th>' +
          '<td class="rwb-cell-num">' + escapeHtml(money(safeInt(breakdown.cutPlayers, 0))) + '</td>' +
        '</tr>' +
        '<tr class="rwb-cap-adj-detail" data-for="rwbCapAdj-' + escapeHtml(teamId) + '" hidden>' +
          '<th class="rwb-cap-adj-sub-label">Traded Salary</th>' +
          '<td class="rwb-cell-num">' + escapeHtml(money(safeInt(breakdown.tradedSalary, 0))) + '</td>' +
        '</tr>' +
        (safeInt(breakdown.other, 0) !== 0
          ? ('<tr class="rwb-cap-adj-detail" data-for="rwbCapAdj-' + escapeHtml(teamId) + '" hidden>' +
              '<th class="rwb-cap-adj-sub-label">Other</th>' +
              '<td class="rwb-cell-num">' + escapeHtml(money(safeInt(breakdown.other, 0))) + '</td>' +
            '</tr>')
          : '');
    } else {
      adjustmentsRowHtml =
        '<tr>' +
          '<th>Total Adjustments</th>' +
          '<td class="rwb-cell-num">' + escapeHtml(money(totalAdjustments)) + '</td>' +
        '</tr>';
    }

    var breakdown = cloneSalaryAdjustmentBreakdown(team && team.summary && team.summary.salaryAdjustmentBreakdown);
    var adjRows = (team && team.summary && team.summary.salaryAdjustmentRows) || [];
    var hasBreakdown = totalAdjustments !== 0;
    var teamId = safeStr(team && team.id);

    var tradedPlayerRows = capAdjustmentPlayerRowsHtml(adjRows, "traded_salary");
    var cutPlayerRows = capAdjustmentPlayerRowsHtml(adjRows, "cut_players");
    var otherPlayerRows = capAdjustmentPlayerRowsHtml(adjRows, "other");

    // Augment trade drilldown with live MFL trade settlement rows
    // (team on the other side, date, amount from the trade_YYYYMMDD token)
    var rawAdjRows = asArray(team && team.summary && team.summary.salaryAdjustmentRawRows);
    var liveTradeRows = rawAdjRows.filter(function (r) {
      return r && (r.category === "traded_salary_dollars" || r.category === "traded_salary" ||
                   /trade/i.test(safeStr(r.explanation || "")));
    });
    if (liveTradeRows.length) {
      var liveTradeHtml = "";
      for (var lt = 0; lt < liveTradeRows.length; lt += 1) {
        var lrow = liveTradeRows[lt];
        var expl = safeStr(lrow.explanation);
        var tradeIdMatch = expl.match(/trade_(\d{4}\d{2}\d{2}|\d+)/i);
        var tradeLabel = tradeIdMatch ? tradeIdMatch[0] : "Trade";
        // Parse date from trade_YYYYMMDD pattern
        var dateLabel = "";
        if (tradeIdMatch && tradeIdMatch[1] && tradeIdMatch[1].length === 8) {
          dateLabel = tradeIdMatch[1].slice(4,6) + "/" + tradeIdMatch[1].slice(6,8) + "/" + tradeIdMatch[1].slice(0,4);
        }
        var amt = safeInt(lrow.amount, 0);
        liveTradeHtml +=
          '<tr class="rwb-cap-adj-player-row">' +
            '<th>' + escapeHtml(tradeLabel) +
              (dateLabel ? ' <span class="rwb-cap-adj-desc">' + escapeHtml(dateLabel) + '</span>' : '') +
              ' <span class="rwb-cap-adj-desc">' + escapeHtml(expl.slice(0, 80)) + '</span>' +
            '</th>' +
            '<td class="rwb-cell-num">' + escapeHtml(money(amt)) + '</td>' +
          '</tr>';
      }
      tradedPlayerRows = liveTradeHtml + tradedPlayerRows;
    }

    var showTrade = breakdown.tradedSalary !== 0;
    var showCut = breakdown.cutPlayers !== 0;
    var showOther = breakdown.other !== 0;

    var adjustmentSubRows = '';
    if (hasBreakdown) {
      if (showTrade) {
        var tradeHasPlayers = tradedPlayerRows !== '';
        adjustmentSubRows +=
          '<tr class="rwb-cap-adj-bucket-row' + (tradeHasPlayers ? ' rwb-cap-adj-expandable' : '') + '"' +
            (tradeHasPlayers ? ' data-cap-adj-bucket="trade-' + escapeHtml(teamId) + '"' : '') + '>' +
            '<th>' + (tradeHasPlayers ? '<span class="rwb-cap-adj-arrow">&#9654;</span> ' : '') + 'Trade Adj</th>' +
            '<td class="rwb-cell-num">' + escapeHtml(money(breakdown.tradedSalary)) + '</td>' +
          '</tr>';
        if (tradeHasPlayers) {
          adjustmentSubRows += '<tr class="rwb-cap-adj-player-group" data-cap-adj-players="trade-' + escapeHtml(teamId) + '" style="display:none">' +
            '<td colspan="2"><table class="rwb-cap-adj-player-table">' + tradedPlayerRows + '</table></td></tr>';
        }
      }
      if (showCut) {
        var cutHasPlayers = cutPlayerRows !== '';
        adjustmentSubRows +=
          '<tr class="rwb-cap-adj-bucket-row' + (cutHasPlayers ? ' rwb-cap-adj-expandable' : '') + '"' +
            (cutHasPlayers ? ' data-cap-adj-bucket="cut-' + escapeHtml(teamId) + '"' : '') + '>' +
            '<th>' + (cutHasPlayers ? '<span class="rwb-cap-adj-arrow">&#9654;</span> ' : '') + 'Dropped Players</th>' +
            '<td class="rwb-cell-num">' + escapeHtml(money(breakdown.cutPlayers)) + '</td>' +
          '</tr>';
        if (cutHasPlayers) {
          adjustmentSubRows += '<tr class="rwb-cap-adj-player-group" data-cap-adj-players="cut-' + escapeHtml(teamId) + '" style="display:none">' +
            '<td colspan="2"><table class="rwb-cap-adj-player-table">' + cutPlayerRows + '</table></td></tr>';
        }
      }
      if (showOther) {
        var otherHasPlayers = otherPlayerRows !== '';
        adjustmentSubRows +=
          '<tr class="rwb-cap-adj-bucket-row' + (otherHasPlayers ? ' rwb-cap-adj-expandable' : '') + '"' +
            (otherHasPlayers ? ' data-cap-adj-bucket="other-' + escapeHtml(teamId) + '"' : '') + '>' +
            '<th>' + (otherHasPlayers ? '<span class="rwb-cap-adj-arrow">&#9654;</span> ' : '') + 'Other</th>' +
            '<td class="rwb-cell-num">' + escapeHtml(money(breakdown.other)) + '</td>' +
          '</tr>';
        if (otherHasPlayers) {
          adjustmentSubRows += '<tr class="rwb-cap-adj-player-group" data-cap-adj-players="other-' + escapeHtml(teamId) + '" style="display:none">' +
            '<td colspan="2"><table class="rwb-cap-adj-player-table">' + otherPlayerRows + '</table></td></tr>';
        }
      }
    }

    // RULE-CAP-002: team-level rounding, dynamic until auction lock. Compute
    // the rounded total adjustments. When rounding changes the total,
    // show a single "Rounded Adjustments" row and use the rounded value as
    // the Cap Space Available (so owners see their effective cap).
    var roundedAdjustments = Math.round(totalAdjustments / 1000) * 1000;
    var showRounded = totalAdjustments !== 0 && roundedAdjustments !== totalAdjustments;
    var rounderDelta = roundedAdjustments - totalAdjustments;
    var effectiveAdjustments = showRounded ? roundedAdjustments : totalAdjustments;
    var mflCapSpace = calculateCapSpace(totalSalary, effectiveAdjustments);
    var capCharges = team && team.summary && team.summary.capCharges;
    // rounded together with what MFL has, so the figure is the same before and after a charge posts
    var roomNow = !capCharges ? mflCapSpace : capCharges.ok ? calculateCapSpace(totalSalary, Math.round((totalAdjustments + confirmedCharges(team)) / 1000) * 1000) : null;
    var effectiveCapSpaceText = roomNow == null ? (capCharges ? "Not available" : "—") : money(roomNow);
    var effectiveCapSpaceClass = roomNow != null && roomNow < 0 ? " is-bad" : "";

    return (
      '<div class="rwb-cap-summary">' +
        '<div class="rwb-cap-summary-head">' +
          '<div class="rwb-cap-summary-title">Cap Summary</div>' +
          '<div class="rwb-cap-summary-note">Trade and cut adjustments come from the salary-adjustments report. Manual other adjustments stay sourced from live MFL salaryAdjustments. Rounding to nearest $1K applies at the team level and is dynamic until the FA Auction. Taxi excluded. IR counts at 50%.</div>' +
        '</div>' +
        '<table class="rwb-cap-summary-table" aria-label="' + escapeHtml(team.name + ' cap summary') + '">' +
          '<tbody>' +
            '<tr>' +
              '<th>Total Salary</th>' +
              '<td class="rwb-cell-num">' + escapeHtml(money(totalSalary)) + '</td>' +
            '</tr>' +
            '<tr class="' + (hasBreakdown ? 'rwb-cap-adj-expandable' : '') + '"' +
              (hasBreakdown ? ' data-cap-adj-toggle="adj-' + escapeHtml(teamId) + '"' : '') + '>' +
              '<th>' + (hasBreakdown ? '<span class="rwb-cap-adj-arrow">&#9654;</span> ' : '') + 'Total Adjustments (raw)</th>' +
              '<td class="rwb-cell-num">' + escapeHtml(money(totalAdjustments)) + '</td>' +
            '</tr>' +
            (showRounded
              ? '<tr class="rwb-cap-adj-rounded">' +
                  '<th title="Dynamic: locks at the FA Auction">Rounded Adjustments <span class="rwb-cap-adj-desc">(locks at auction)</span></th>' +
                  '<td class="rwb-cell-num">' + escapeHtml(money(roundedAdjustments)) +
                    ' <span class="rwb-cap-adj-desc">(Δ ' + (rounderDelta >= 0 ? '+' : '−') + escapeHtml(money(Math.abs(rounderDelta))) + ')</span>' +
                  '</td>' +
                '</tr>'
              : '') +
            (hasBreakdown
              ? '<tr class="rwb-cap-adj-breakdown" data-cap-adj-detail="adj-' + escapeHtml(teamId) + '" style="display:none">' +
                  '<td colspan="2"><table class="rwb-cap-adj-sub-table">' + adjustmentSubRows + '</table></td>' +
                '</tr>'
              : '') +
            '<tr class="rwb-cap-space-row' + effectiveCapSpaceClass + '">' +
              '<th>' + (capCharges ? "Effective Cap Room" : "Cap Space Available") + '</th>' +
              '<td class="rwb-cell-num">' + escapeHtml(effectiveCapSpaceText) + capSpaceLinesHtml(team, mflCapSpace) + '</td>' +
            '</tr>' +
          '</tbody>' +
        '</table>' +
      '</div>'
    );
  }

  function summarizeTeamPlan(team, playersInput) {
    var players = Array.isArray(playersInput) ? playersInput : (team && team.players) || [];
    var summary = {
      nonTaxiPlayersUnderContract: 0,
      nonTaxiTotals: [0, 0, 0],
      taxiPlayersShown: 0,
      taxiTotals: [0, 0, 0],
      rosterPlayers: rosterCountForPlayers(players),
      totalPlayers: players.length,
      salaryAdjustmentTotal: safeInt(team && team.summary && team.summary.salaryAdjustmentTotal, 0),
      salaryAdjustmentBreakdown: cloneSalaryAdjustmentBreakdown(team && team.summary && team.summary.salaryAdjustmentBreakdown),
      capTotal: safeInt(team && team.summary && team.summary.capTotal, 0)
    };

    for (var i = 0; i < players.length; i += 1) {
      var p = players[i] || {};
      var proj = [displayedSalaryForPlan(p, 0), displayedSalaryForPlan(p, 1), displayedSalaryForPlan(p, 2)];
      var isUnderContract = proj[0] > 0 || proj[1] > 0 || proj[2] > 0;
      if (p.isTaxi) {
        summary.taxiPlayersShown += 1;
        summary.taxiTotals[0] += proj[0];
        summary.taxiTotals[1] += proj[1];
        summary.taxiTotals[2] += proj[2];
      } else {
        if (isUnderContract) summary.nonTaxiPlayersUnderContract += 1;
        summary.nonTaxiTotals[0] += proj[0];
        summary.nonTaxiTotals[1] += proj[1];
        summary.nonTaxiTotals[2] += proj[2];
      }
    }

    summary.capSpaceAvailable = effectiveCapSpace(team, calculateCapSpace(summary.capTotal, summary.salaryAdjustmentTotal));
    return summary;
  }

  function summarizeCapPlanTeam(team) {
    var players = (team && team.players) || [];
    var summary = {
      salary: safeInt(team && team.summary && team.summary.capTotal, 0),
      capSpaceAvailable: effectiveCapSpace(team, calculateCapSpace(
        safeInt(team && team.summary && team.summary.capTotal, 0),
        safeInt(team && team.summary && team.summary.salaryAdjustmentTotal, 0)
      )),
      mflCapSpace: calculateCapSpace(
        safeInt(team && team.summary && team.summary.capTotal, 0),
        safeInt(team && team.summary && team.summary.salaryAdjustmentTotal, 0)
      ),
      capCharges: (team && team.summary && team.summary.capCharges) || null,
      oneYearPlayers: 0,
      twoYearPlayers: 0,
      threeYearPlayers: 0,
      loadedContracts: 0,
      loadedContractsUnavailable: 0,
      taxiPlayers: safeInt(team && team.summary && team.summary.taxi, 0),
      salaryAdjustmentTotal: safeInt(team && team.summary && team.summary.salaryAdjustmentTotal, 0),
      salaryAdjustmentBreakdown: cloneSalaryAdjustmentBreakdown(team && team.summary && team.summary.salaryAdjustmentBreakdown)
    };

    for (var i = 0; i < players.length; i += 1) {
      var player = players[i] || {};
      if (player.isTaxi) continue;
      var years = Math.max(0, safeInt(player.years, 0));
      if (years === 1) summary.oneYearPlayers += 1;
      else if (years === 2) summary.twoYearPlayers += 1;
      else if (years >= 3) summary.threeYearPlayers += 1;
      var loadedState = isLoadedContractPlayer(player);
      if (loadedState === null) summary.loadedContractsUnavailable += 1;
      else if (loadedState) summary.loadedContracts += 1;
    }

    return summary;
  }

  function findTeamById(teamId) {
    var id = pad4(teamId);
    if (!id) return null;
    for (var i = 0; i < state.teams.length; i += 1) {
      if (pad4(state.teams[i] && state.teams[i].id) === id) return state.teams[i];
    }
    return null;
  }

  function findPlayerRecord(franchiseId, playerId) {
    var team = findTeamById(franchiseId);
    if (!team) return null;
    var players = team.players || [];
    var pid = safeStr(playerId).replace(/\D/g, "");
    for (var i = 0; i < players.length; i += 1) {
      if (safeStr(players[i] && players[i].id).replace(/\D/g, "") === pid) {
        return { team: team, player: players[i] };
      }
    }
    return null;
  }

  function isOwnRosterPlayer(player) {
    var viewer = pad4(state.viewerFranchiseId || (state.ctx && state.ctx.franchiseId));
    return !!(viewer && player && pad4(player.fid) === viewer);
  }

  function viewerCanManageAnyRoster() {
    return !!state.viewerIsAdmin;
  }

  function canManageRosterPlayer(player) {
    return !!player && (isOwnRosterPlayer(player) || viewerCanManageAnyRoster());
  }

  function canManageTagForTeam(teamId) {
    var fid = pad4(teamId);
    var viewer = pad4(state.viewerFranchiseId || (state.ctx && state.ctx.franchiseId));
    if (!fid) return false;
    return !!(viewerCanManageAnyRoster() || (viewer && viewer === fid));
  }

  function liveRosterPlayerForTagRow(row) {
    var record = findPlayerRecord(row && row.franchise_id, row && row.player_id);
    return record && record.player ? record.player : null;
  }

  function liveRosterBlocksTagRow(row) {
    if (!row) return true;
    var player = liveRosterPlayerForTagRow(row);
    if (!player) return false;
    if (player.isTaxi) return true;

    var type = safeStr(player.type).toUpperCase();
    var info = safeStr(player.special || player.contract_info).toLowerCase();
    if (type.indexOf("EXT") === 0) return true;
    if (
      info.indexOf("no further extensions") !== -1 ||
      info.indexOf("not eligible for tag or extension") !== -1
    ) {
      return true;
    }
    return false;
  }

  function currentTagPlanRows() {
    var selectedSeason = tagDisplaySeason();
    var liveSeason = safeStr(state.tagData && state.tagData.cycleSeason);
    if (selectedSeason && liveSeason && selectedSeason !== liveSeason) {
      return projectedTagPlanRows(selectedSeason);
    }
    var rows = state.tagData && Array.isArray(state.tagData.rows) ? state.tagData.rows : [];
    return rows.filter(function (row) {
      return !liveRosterBlocksTagRow(row);
    });
  }

  function projectedTagRowLookupByPlayerId() {
    var lookup = Object.create(null);
    var rows = state.tagTrackingRows || [];
    for (var i = 0; i < rows.length; i += 1) {
      var row = rows[i] || {};
      var pid = safeStr(row.player_id).replace(/\D/g, "");
      if (!pid || lookup[pid]) continue;
      lookup[pid] = row;
    }
    return lookup;
  }

  function tagProjectionBlockedForPlayer(player) {
    var info = safeStr(player && player.special).toLowerCase();
    return !!(
      rookieLikeContractStatus(player && player.type) ||
      info.indexOf("not eligible for tag or extension") !== -1 ||
      info.indexOf("no further extensions") !== -1
    );
  }

  function projectedTagPointsForPlayer(player, sourceRow) {
    if (sourceRow && safeNum(sourceRow.points_total, 0) > 0) return safeNum(sourceRow.points_total, 0);
    return safeNum(player && player.points, 0);
  }

  function projectedTagCandidates(targetSeason) {
    var season = safeInt(targetSeason, 0);
    var current = currentYearInt();
    var priorOffset = season - current - 1;
    var targetOffset = season - current;
    if (season <= current || priorOffset < 0 || targetOffset < 0) return [];

    var lookup = projectedTagRowLookupByPlayerId();
    var candidates = [];

    for (var t = 0; t < state.teams.length; t += 1) {
      var team = state.teams[t] || {};
      var players = team.players || [];
      for (var p = 0; p < players.length; p += 1) {
        var player = players[p] || {};
        if (!player || player.isTaxi) continue;
        if (tagProjectionBlockedForPlayer(player)) continue;

        var priorSalary = Math.max(0, displayedSalaryForPlan(player, priorOffset));
        var nextSalary = Math.max(0, displayedSalaryForPlan(player, targetOffset));
        if (priorSalary <= 0 || nextSalary > 0) continue;

        var pid = safeStr(player.id).replace(/\D/g, "");
        if (!pid) continue;
        var sourceRow = lookup[pid] || null;
        var posGroup = safeStr(player.positionGroup || positionGroupKey(player.position)).toUpperCase() || "OTHER";

        candidates.push({
          league_id: safeStr(state.ctx && state.ctx.leagueId),
          source_season: String(season - 1),
          prior_basis_season: String(season - 1),
          projected_tag_season: String(season),
          franchise_id: pad4(team.id),
          franchise_name: safeStr(team.name),
          player_id: pid,
          player_name: normalizePlayerName(player.name),
          position: safeStr(player.position).toUpperCase(),
          positional_grouping: posGroup,
          side: getTagSideFromPos(posGroup || player.position) || "OFFENSE",
          points_total: projectedTagPointsForPlayer(player, sourceRow),
          pos_rank: safeInt(sourceRow && sourceRow.pos_rank, 0),
          tag_tier: 0,
          tag_salary: 0,
          tag_formula: "",
          is_tag_eligible: 1,
          contract_status: safeStr(player.type),
          contract_year: Math.max(0, safeInt(player.years, 0)),
          salary: priorSalary,
          aav: priorSalary,
          contract_info: safeStr(player.special),
          prior_aav_week1: priorSalary,
          prior_salary_week1: priorSalary
        });
      }
    }

    return candidates;
  }

  // PROJECTED (2027+) tier bands. tag_tracking.json is the 2026 calc and still carries RB 5-8 / 9-31 in calc_breakdown; a projection must use
  // the ruled RB 5-12 / 13-31 (Keith 2026-12-09). Only RB tiers 2 and 3 are replaced; the JSON itself is never edited (2026 as played).
  var TAG_PROJECTED_RANGE_OVERRIDES = { RB: { 2: { lo: 5, hi: 12 }, 3: { lo: 13, hi: 31 } } };
  function projectedTierRange(posKey, tier, targetSeason) {
    var byPos = TAG_PROJECTED_RANGE_OVERRIDES[safeStr(posKey).toUpperCase()];
    var o = safeInt(targetSeason, 0) >= 2027 && byPos && byPos[safeInt(tier && tier.tier, 0)];
    if (o) return { lo: o.lo, hi: o.hi, label: "Avg Top " + o.lo + "-" + o.hi + " " + safeStr(posKey).toUpperCase() + " AAV" };
    var lo = Math.max(1, safeInt(tier && tier.rank_min, 0) || 1);
    var hi = Math.max(lo, safeInt(tier && tier.rank_max, 0) || lo);
    return { lo: lo, hi: hi, label: safeStr(tier && tier.label) };
  }

  function projectedTagTierTemplates() {
    return state.tagTrackingMeta && typeof state.tagTrackingMeta.calc_breakdown === "object"
      ? state.tagTrackingMeta.calc_breakdown
      : {};
  }

  function applyProjectedTagRanksAndTiers(rows, targetSeason) {
    var list = Array.isArray(rows) ? rows.slice() : [];
    var calc = projectedTagTierTemplates();
    var grouped = Object.create(null);

    for (var i = 0; i < list.length; i += 1) {
      var row = list[i] || {};
      var key = safeStr(row.positional_grouping).toUpperCase() || "OTHER";
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(row);
    }

    var groups = Object.keys(grouped);
    for (var g = 0; g < groups.length; g += 1) {
      var groupKey = groups[g];
      var items = grouped[groupKey] || [];
      items.sort(function (a, b) {
        var pointsDelta = safeNum(b.points_total, 0) - safeNum(a.points_total, 0);
        if (Math.abs(pointsDelta) > 0.0001) return pointsDelta;
        // AAV-only tiebreaker per canon (Keith 2026-05-19) — was MAX
        // of (prior_aav_week1, prior_salary_week1).
        var aavDelta = Math.max(safeInt(b.prior_aav_week1, 0), safeInt(b.aav, 0)) -
          Math.max(safeInt(a.prior_aav_week1, 0), safeInt(a.aav, 0));
        if (aavDelta !== 0) return aavDelta;
        return compareText(a.player_name, b.player_name);
      });

      var tiers = calc[groupKey] && Array.isArray(calc[groupKey].tiers)
        ? calc[groupKey].tiers
        : [];

      for (var r = 0; r < items.length; r += 1) {
        var row = items[r];
        var rank = r + 1;
        row.pos_rank = rank;
        row.tag_tier = 0;
        row.tag_salary = 0;
        row.tag_formula = "";

        for (var t = 0; t < tiers.length; t += 1) {
          var tier = tiers[t] || {};
          var rng = projectedTierRange(groupKey, tier, targetSeason);
          var minRank = rng.lo;
          var maxRank = rng.hi;
          if (rank < minRank || rank > maxRank) continue;
          row.tag_tier = Math.max(0, safeInt(tier.tier, 0));
          row.tag_salary = Math.max(0, safeInt(tier.base_bid, 0));
          row.tag_formula = row.tag_tier > 0
            ? ("Tier " + String(row.tag_tier) + " base bid")
            : "Base bid";
          break;
        }
      }
    }

    return list;
  }

  function projectedTagPlanRows(targetSeason) {
    return applyProjectedTagRanksAndTiers(projectedTagCandidates(targetSeason), targetSeason);
  }

  function tagSubmissionKeyForPlayer(franchiseId, playerId, side) {
    var fid = pad4(franchiseId);
    var pid = safeStr(playerId).replace(/\D/g, "");
    var tagSide = normalizeTagSideValue(side) || "OFFENSE";
    var key = buildTagSelectionKey(state.tagData && state.tagData.cycleSeason, fid, tagSide);
    var submissions = state.tagData && state.tagData.submissionsByKey ? state.tagData.submissionsByKey : {};
    if (submissions[key] && safeStr(submissions[key].player_id).replace(/\D/g, "") === pid) return key;
    var keys = Object.keys(submissions);
    for (var i = 0; i < keys.length; i += 1) {
      var row = submissions[keys[i]] || {};
      if (pad4(row.franchise_id) !== fid) continue;
      if ((normalizeTagSideValue(row.side) || "OFFENSE") !== tagSide) continue;
      if (safeStr(row.player_id).replace(/\D/g, "") !== pid) continue;
      return keys[i];
    }
    return key;
  }

  function findTagPlanRow(franchiseId, playerId) {
    var fid = pad4(franchiseId);
    var pid = safeStr(playerId).replace(/\D/g, "");
    var rows = currentTagPlanRows();
    for (var i = 0; i < rows.length; i += 1) {
      var row = rows[i] || {};
      if (pad4(row.franchise_id) !== fid) continue;
      if (safeStr(row.player_id).replace(/\D/g, "") !== pid) continue;
      return row;
    }
    return null;
  }

  function findTagTrackingReferenceRow(franchiseId, playerId) {
    var fid = pad4(franchiseId);
    var pid = safeStr(playerId).replace(/\D/g, "");
    if (!pid) return null;

    var targetSeason = safeStr(state.tagData && state.tagData.cycleSeason) || safeStr(state.ctx && state.ctx.year);
    var rows = Array.isArray(state.tagTrackingRows) ? state.tagTrackingRows : [];
    for (var i = 0; i < rows.length; i += 1) {
      var row = rows[i] || {};
      if (targetSeason && safeStr(row.source_season) && safeStr(row.source_season) !== targetSeason) continue;
      if (fid && pad4(row.franchise_id) !== fid) continue;
      if (safeStr(row.player_id).replace(/\D/g, "") !== pid) continue;
      return row;
    }

    return findTagPlanRow(fid, pid);
  }

  function trackedTaggedPlayerForFranchiseSide(franchiseId, side) {
    var normalizedSide = normalizeTagSideValue(side) || "OFFENSE";
    var fid = pad4(franchiseId);
    if (!fid) return null;

    var rows = Array.isArray(state.tagTrackingRows) ? state.tagTrackingRows : [];
    var targetSeason = safeStr(state.tagData && state.tagData.cycleSeason) || safeStr(state.ctx && state.ctx.year);
    for (var i = 0; i < rows.length; i += 1) {
      var row = rows[i] || {};
      if (targetSeason && safeStr(row.source_season) && safeStr(row.source_season) !== targetSeason) continue;
      if (pad4(row.franchise_id) !== fid) continue;
      if (safeStr(row.contract_status).toUpperCase().indexOf("TAG") === -1) continue;
      if (safeInt(row.tag_prev_season, 0)) continue;
      if (liveRosterBlocksTagRow(row)) continue;
      if ((normalizeTagSideValue(row.side) || getTagSideFromPos(row.positional_grouping || row.position) || "OFFENSE") !== normalizedSide) continue;
      return {
        id: safeStr(row.player_id).replace(/\D/g, ""),
        name: safeStr(row.player_name),
        position: safeStr(row.position),
        positionGroup: safeStr(row.positional_grouping || row.position),
        type: "TAG",
        contractStatus: safeStr(row.contract_status),
        source: "tracking"
      };
    }
    return null;
  }

  function isStaleTagFromPriorSeason(player) {
    if (!player) return false;
    var pid = safeStr(player.id || player.player_id).replace(/\D/g, "");
    if (!pid) return false;
    var rows = Array.isArray(state.tagTrackingRows) ? state.tagTrackingRows : [];
    for (var i = 0; i < rows.length; i += 1) {
      var row = rows[i] || {};
      if (safeStr(row.player_id).replace(/\D/g, "") !== pid) continue;
      if (safeInt(row.tag_prev_season, 0)) return true;
    }
    return false;
  }

  function activeTaggedPlayerForTeamSide(team, side) {
    var players = team && team.players ? team.players : [];
    var normalizedSide = normalizeTagSideValue(side) || "OFFENSE";
    for (var i = 0; i < players.length; i += 1) {
      var player = players[i] || {};
      if (safeStr(player.type).toUpperCase() !== "TAG") continue;
      if ((getTagSideFromPos(player.positionGroup || player.position) || "OFFENSE") !== normalizedSide) continue;
      if (isStaleTagFromPriorSeason(player)) continue;
      return player;
    }
    return trackedTaggedPlayerForFranchiseSide(team && team.id, normalizedSide);
  }

  function conflictingTaggedPlayerForRow(row) {
    if (!row) return null;
    var team = findTeamById(row.franchise_id);
    if (!team) return null;
    var activePlayer = activeTaggedPlayerForTeamSide(team, row.side);
    var activePid = safeStr(activePlayer && activePlayer.id).replace(/\D/g, "");
    var rowPid = safeStr(row.player_id).replace(/\D/g, "");
    if (!activePid || !rowPid || activePid === rowPid) return null;
    return activePlayer;
  }

  function tagRowMatchesFilters(row, options) {
    var opts = options && typeof options === "object" ? options : {};
    if (!row) return false;

    if (!opts.skipSearch && searchFilterEnabledForView() && state.search) {
      var hay = [
        row.player_name,
        row.position,
        row.positional_grouping,
        positionGroupLabel(row.positional_grouping),
        row.franchise_name,
        tagSideLabel(row.side),
        "Tier " + String(safeInt(row.tag_tier, 0)),
        row.tag_formula
      ].join(" ").toLowerCase();
      if (hay.indexOf(state.search) === -1) return false;
    }

    if (state.filterPosition && safeStr(row.positional_grouping).toUpperCase() !== state.filterPosition) {
      return false;
    }

    return true;
  }

  function sortTagRows(rows) {
    return (rows || []).slice().sort(function (a, b) {
      var sideDelta = compareText(tagSideLabel(a.side), tagSideLabel(b.side));
      if (sideDelta !== 0) return sideDelta;
      var posDelta = positionSortValue(a.positional_grouping) - positionSortValue(b.positional_grouping);
      if (posDelta !== 0) return posDelta;
      var salaryDelta = safeInt(b.tag_salary, 0) - safeInt(a.tag_salary, 0);
      if (salaryDelta !== 0) return salaryDelta;
      return compareText(a.player_name, b.player_name);
    });
  }

  function buildLeagueModuleUrl(moduleValue, params) {
    var base =
      window.location.origin +
      "/" + encodeURIComponent(state.ctx.year) +
      "/home/" + encodeURIComponent(state.ctx.leagueId);
    var query = ["MODULE=" + safeStr(moduleValue)];
    var extra = params || {};
    var keys = Object.keys(extra);
    for (var i = 0; i < keys.length; i += 1) {
      var key = safeStr(keys[i]);
      if (!key) continue;
      var value = extra[key];
      if (value == null || value === "") continue;
      query.push(encodeURIComponent(key) + "=" + encodeURIComponent(String(value)));
    }
    return base + "?" + query.join("&");
  }

  function buildLeagueModuleHashUrl(moduleValue, params) {
    var url;
    try {
      url = new URL(buildLeagueModuleUrl(moduleValue), window.location.href);
    } catch (e) {
      return buildLeagueModuleUrl(moduleValue, params);
    }
    var extra = params || {};
    var hash = new URLSearchParams();
    var keys = Object.keys(extra);
    for (var i = 0; i < keys.length; i += 1) {
      var key = safeStr(keys[i]);
      if (!key) continue;
      var value = extra[key];
      if (value == null || value === "") continue;
      hash.set(key, String(value));
    }
    url.hash = hash.toString();
    return url.toString();
  }

  function buildTradeModuleUrl(player) {
    var viewerId = pad4(state.viewerFranchiseId || (state.ctx && state.ctx.franchiseId));
    var playerTeamId = pad4(player && player.fid);
    var actorTeamId = viewerId || playerTeamId;
    var params = {
      twb_player_id: safeStr(player && player.id),
      twb_team_id: playerTeamId
    };
    if (actorTeamId) {
      params.twb_left_team = actorTeamId;
    }
    if (playerTeamId && actorTeamId && playerTeamId !== actorTeamId) {
      params.twb_right_team = playerTeamId;
      params.twb_side = "partner";
    } else {
      params.twb_side = "left";
    }
    return buildLeagueModuleHashUrl("MESSAGE6=N", params);
  }

  function buildContractCenterActionUrl(action, player, years) {
    var params = {
      cccAction: safeStr(action).toLowerCase(),
      cccPlayer: safeStr(player && player.id),
      cccFranchise: pad4(player && player.fid),
      cccSeason: safeStr(state.ctx && state.ctx.year)
    };
    if (safeStr(action).toLowerCase() === "extension") {
      params.cccYears = Math.max(1, Math.min(2, safeInt(years, 1) || 1));
    }
    return buildLeagueModuleHashUrl("MESSAGE2", params);
  }

  // Segments a restructure OWNS — it recomputes every one of these.
  var RESTRUCTURE_OWNED_SEGMENT = /^\s*(CL\b|TCV\b|AAV\b|Y\d+\s*-|GTD\b|[Rr]estructur)/i;
  // Everything ELSE in a prior contractInfo is recorded history this form has no
  // business editing — `Ext:` (which gates future extension eligibility) and the
  // tag quartet `Tag | Tier N | Formula: … | 10% salary floor`. Carry them verbatim.
  //
  // 🔒 Replaces a single-token `Ext:` extractor whose regex was `Ext:.*$` —
  // GREEDY and anchored to end-of-string. It assumed `Ext:` was the LAST segment.
  // When the token sits mid-string (e.g. before GTD) it captured the entire tail,
  // and Drake London lost `Ext: PG` in a restructure on 2026-08-24 — two days
  // after the same class of bug was fixed in front_office.js (#947) and applied
  // to only ONE of the three writers. Enumerating what to KEEP is the root cause;
  // preserving the unrecognized remainder is the fix, and it must live in all three.
  function preservedContractSegments(contractInfo) {
    return safeStr(contractInfo).split("|").map(function (seg) {
      return safeStr(seg).trim();
    }).filter(function (seg) {
      return seg && !RESTRUCTURE_OWNED_SEGMENT.test(seg);
    });
  }
  function extractExtensionSuffix(contractInfo) {
    var info = safeStr(contractInfo);
    if (!info) return "";
    var match = info.match(/(?:^|\|)\s*(Ext:.*)$/i);
    return match ? safeStr(match[1]) : "";
  }

  function restructureRoundToK(value) {
    var n = safeInt(value, 0);
    if (n <= 0) return 0;
    return Math.ceil(n / 1000) * 1000;
  }

  function restructureRemainingContractAmountsForPlayer(player, years) {
    var yearsInt = safeInt(years, 2) >= 3 ? 3 : 2;
    var fallback = Math.max(1000, restructureRoundToK(safeInt(player && player.salary, 0) || 1000));
    var currentIdx = Math.max(1, contractYearIndexForPlayer(player));
    var yearValues = contractYearValueMapForPlayer(player);
    var amounts = [];
    for (var i = 0; i < yearsInt; i += 1) {
      var yearIdx = currentIdx + i;
      var amount = safeInt(yearValues[yearIdx], 0);
      if (amount <= 0 && i === 0) amount = currentContractYearValue(player);
      if (amount <= 0) amount = contractYearFallbackValue(player, yearIdx);
      amounts.push(Math.max(1000, restructureRoundToK(amount || fallback)));
    }
    var tcv = amounts.reduce(function (sum, amount) {
      return sum + Math.max(0, safeInt(amount, 0));
    }, 0);
    return {
      tcv: Math.max(yearsInt * 1000, tcv),
      y1: Math.max(1000, safeInt(amounts[0], fallback)),
      y2: Math.max(1000, safeInt(amounts[1], fallback)),
      y3: yearsInt === 3 ? Math.max(1000, safeInt(amounts[2], fallback)) : 0
    };
  }

  function isThousandStep(value) {
    var n = safeInt(value, 0);
    return n > 0 && n % 1000 === 0;
  }

  function actionModalResetMode() {
    state.actionModal.mode = "actions";
    state.actionModal.openTab = "";
    state.actionModal.restructureYear1 = "";
    state.actionModal.restructureYear2 = "";
    state.actionModal.restructureBaseTcv = 0;
    state.actionModal.restructureOriginalAav = 0;
    state.actionModal.restructureYears = 2;
    state.actionModal.restructureExtSuffix = "";
  }

  function actionModalRestructureCalc(player) {
    if (!player) return { ok: false, error: "Player not found." };
    var yearsInt = safeInt(state.actionModal.restructureYears, 2) >= 3 ? 3 : 2;
    var tcv = Math.max(0, safeInt(state.actionModal.restructureBaseTcv, 0));
    // PRESERVE the prior AAV token VERBATIM — a restructure re-slots the year
    // salaries + TCV + GTD but must NOT recompute the AAV (the extension's dual
    // AAV stays fixed; TCV/CL re-averaging was the Cook/London bug). The numeric
    // `aav` (confirm display + D1 ledger) is the current-year tier; fall back to
    // the naive average ONLY when the prior contract carries no AAV token.
    var priorInfo = safeStr(player && player.special);
    var priorAavToken = parseContractAavRawToken(priorInfo);
    var priorAavValues = parseContractAavValues(priorInfo);
    var aav = priorAavValues.length
      ? safeInt(priorAavValues[0], 0)
      : (yearsInt > 0 ? Math.round((tcv / yearsInt) * 10) / 10 : 0);
    var y1 = safeInt(state.actionModal.restructureYear1, 0);
    var y2Input = safeInt(state.actionModal.restructureYear2, 0);
    var errors = [];

    if (!tcv || tcv < yearsInt * 1000) errors.push("Remaining contract value could not be determined.");
    if (!isThousandStep(y1)) errors.push("Year 1 must be in 1,000 increments.");
    var minY1 = Math.ceil((tcv * 0.2) / 1000) * 1000;
    if (y1 < minY1) errors.push("Year 1 must be at least 20% of TCV (" + money(minY1) + ").");

    var y2 = 0;
    var y3 = 0;
    if (yearsInt === 2) {
      var derivedY2 = tcv - y1;
      y2 = Math.max(0, derivedY2);
      if (!isThousandStep(derivedY2) || derivedY2 < 1000) errors.push("Year 2 must be at least 1,000 after applying Year 1.");
    } else {
      y2 = y2Input;
      if (!isThousandStep(y2) || y2 < 1000) errors.push("Year 2 must be at least 1,000 and in 1,000 increments.");
      y3 = tcv - y1 - y2;
      if (!isThousandStep(y3) || y3 < 1000) errors.push("Year 3 must be at least 1,000 after Year 1 + Year 2.");
    }

    if (errors.length) {
      return {
        ok: false,
        error: errors[0],
        years: yearsInt,
        tcv: tcv,
        y1: y1,
        y2: y2,
        y3: y3,
        aav: aav
      };
    }

    var gtd = tcv > 4000 ? Math.round(tcv * 0.75) : Math.max(0, tcv - y1);
    var yearParts = ["Y1-" + formatContractK(y1), "Y2-" + formatContractK(y2)];
    if (yearsInt === 3) yearParts.push("Y3-" + formatContractK(y3));
    // AAV segment = the prior token VERBATIM (dual preserved); fall back to the
    // naive average only when no prior AAV token existed.
    var aavSegment = priorAavToken || formatContractK(aav);
    var infoParts = [
      "CL " + yearsInt,
      "TCV " + formatContractK(tcv),
      "AAV " + aavSegment,
      yearParts.join(", "),
      "GTD: " + formatContractK(gtd)
    ];
    // Carry through every segment the restructure does not own — not just Ext:.
    var carried = preservedContractSegments(
      (state.actionModal.restructurePlayer && (state.actionModal.restructurePlayer.special ||
       state.actionModal.restructurePlayer.contract_info)) ||
      state.actionModal.restructurePriorInfo || "");
    if (!carried.length && safeStr(state.actionModal.restructureExtSuffix)) {
      carried = [safeStr(state.actionModal.restructureExtSuffix)];   // legacy fallback
    }
    carried.forEach(function (seg) { infoParts.push(seg); });
    infoParts.push("Restructured " + new Date().getFullYear());

    // §C5 / T3.4: the -FL / -BL suffix on a RESTRUCTURE follows which way the money
    // MOVED — new current-year (Y1) salary vs the PRE-restructure current-year
    // salary: LOWERED → -BL (pushed back), RAISED → -FL (pulled forward). 🔒 Keith
    // ruling 2026-07-23 — do NOT use "Y1 vs AAV" (breaks on escalated dual-AAV
    // deals: Hurts 67→47 is -BL even though Y1-47 > AAV-42). Strip any existing
    // suffix; equal = flat = no suffix.
    // BASIS = the CURRENT year's salary, i.e. Y-token
    // [contractYearIndexForPlayer(player)] — NOT [1]. Y-tokens are absolute
    // across a contract's life, so [1] is the current year ONLY on an untouched
    // deal. Reading [1] mid-contract compares against a year already earned and
    // inverts the suffix: Herbert (CL 3 | Y1-61, Y2-51, Y3-41 | 2 left) has a
    // current-year salary of $51K, so re-slotting the remaining $92K to 55/37
    // moved money UP = -FL — but against Y1-61 it reads 55 < 61 and writes -BL.
    // That mis-types the contract permanently and feeds the 5-loaded cap.
    // Every fixture that verified this rule (Hurts, London, Cook, McLaurin) is a
    // contract whose current year IS year 1, which is why the bug survived.
    var priorCurrentSalary = safeInt(currentContractYearValue(player), 0) ||
                             Math.max(1000, restructureRoundToK(safeInt(player && player.salary, 0)));
    var baseType = safeStr(player && player.type || "Veteran").replace(/-(FL|BL)$/i, "");
    var loadSuffix = (priorCurrentSalary > 0 && y1 > priorCurrentSalary) ? "-FL"
                   : ((priorCurrentSalary > 0 && y1 < priorCurrentSalary) ? "-BL" : "");

    return {
      ok: true,
      years: yearsInt,
      tcv: tcv,
      y1: y1,
      y2: y2,
      y3: y3,
      aav: aav,
      contractStatus: baseType + loadSuffix,
      gtd: gtd,
      contractInfo: infoParts.join("| ")
    };
  }

  function openRestructureEditor(player) {
    if (!player) return;
    var years = safeInt(player && player.years, 0) >= 3 ? 3 : 2;
    var parsed = restructureRemainingContractAmountsForPlayer(player, years);
    var restructureAav = years > 0 ? Math.round((parsed.tcv / years) * 10) / 10 : 0;

    state.actionModal.mode = "restructure";
    state.actionModal.restructureYears = years;
    state.actionModal.restructureBaseTcv = parsed.tcv;
    state.actionModal.restructureOriginalAav = restructureAav;
    state.actionModal.restructureExtSuffix = extractExtensionSuffix(player.special || player.contract_info || "");
    state.actionModal.restructureYear1 = String(parsed.y1);
    state.actionModal.restructureYear2 = String(parsed.y2);
    renderPlayerActionModal();
  }

  function openPlayerActionModal(franchiseId, playerId, options) {
    state.actionModal.open = true;
    state.actionModal.franchiseId = pad4(franchiseId);
    state.actionModal.playerId = safeStr(playerId).replace(/\D/g, "");
    actionModalResetMode();
    // Optional openTab — caller (e.g. news-icon click) can pin which master
    // tab opens. actionModalResetMode() wiped it; re-stash AFTER the reset.
    if (options && typeof options === "object") {
      var t = safeStr(options.openTab).toLowerCase();
      if (t === "bio" || t === "stats" || t === "gamelog" || t === "contract-options" || t === "news") {
        state.actionModal.openTab = t;
      }
    }
    renderPlayerActionModal();
  }

  function closePlayerActionModal() {
    state.actionModal.open = false;
    state.actionModal.franchiseId = "";
    state.actionModal.playerId = "";
    actionModalResetMode();
    renderPlayerActionModal();
  }

  function renderPlayerActionModal() {
    if (!els.playerModal) return;
    var record = findPlayerRecord(state.actionModal.franchiseId, state.actionModal.playerId);
    var isOpen = !!(state.actionModal.open && record && record.player);
    var content = "";

    if (isOpen) {
      var player = record.player;
      var team = record.team;
      var canManage = canManageRosterPlayer(player);
      var ownRoster = isOwnRosterPlayer(player);
      var penalty = dropPenaltyEstimate(player);
      // See contractUnknownForPlayer — MFL has recorded a salary and nothing
      // else, so every contract-shape metric in this modal is pending, not zero.
      var modalUnknownContract = contractUnknownForPlayer(player);
      var modalPendingText = "pending";
      var modalTcv = modalUnknownContract
        ? 0
        : Math.max(0, safeInt(penalty.tcv, totalContractValueForPlayer(player)));
      var modalEarned = modalUnknownContract ? 0 : Math.max(0, safeInt(penalty.earned, 0));
      var modalEarnedText = penalty.earnedRule === "full_year" ? "Full-year rule" : penalty.earnedRule === "ww_na" ? "Not applicable" : (modalEarned > 0 ? money(modalEarned) : "$0");
      if (penalty.unpriced) modalEarnedText = "Under review";   // the worker could not price this drop yet — not a $0 earned
      var extensionOptions = playerExtensionOptions(player);
      var extensionBlockReason = extensionBlockedReason(player);
      var contractEligibility = rosterContractEligibility(player);
      var rookieOption = rookieOptionStateForPlayer(player);
      var modalBusyKey = "restructure:" + safeStr(player.id);
      var restructureBusy = state.busyActionKey === modalBusyKey;
      // Two action buckets per Keith 2026-05-13:
      //   actionsRowAbove   — non-contract roster actions (Trade, Drop, IR,
      //                       Taxi, Untag). Stay above the master modal so
      //                       they're always visible regardless of tab.
      //   actionsInContractTab — contract-decision actions (Exercise Option,
      //                       Extend 1Y/2Y, Restructure). Live INSIDE the
      //                       Contract Options tab body so they sit with
      //                       the option summary text they govern.
      var actionsRowAbove = [];
      var actionsInContractTab = [];
      actionsRowAbove.push(
        '<button type="button" class="rwb-modal-action" data-action="trade-player" data-player-id="' + escapeHtml(player.id) + '" data-franchise-id="' + escapeHtml(player.fid) + '">Trade</button>'
      );
      if (canManage) {
        if (safeStr(player.type).toUpperCase() === "TAG") {
          actionsRowAbove.push(
            '<button type="button" class="rwb-modal-action" data-action="untag-player" data-player-id="' + escapeHtml(player.id) + '" data-franchise-id="' + escapeHtml(player.fid) + '">Untag</button>'
          );
        }
        if (rookieOptionActionEligible(player)) {
          actionsInContractTab.push(
            '<button type="button" class="rwb-modal-action" data-action="exercise-rookie-option" data-player-id="' + escapeHtml(player.id) + '" data-franchise-id="' + escapeHtml(player.fid) + '">Exercise Option</button>'
          );
        }
        for (var i = 0; i < extensionOptions.length; i += 1) {
          var extensionOption = extensionOptions[i];
          actionsInContractTab.push(
            '<button type="button" class="rwb-modal-action" data-action="extend-player" data-option-key="' + escapeHtml(extensionOption.optionKey) + '" data-player-id="' + escapeHtml(player.id) + '" data-franchise-id="' + escapeHtml(player.fid) + '">' + escapeHtml(extensionActionLabel(extensionOption)) + '</button>'
          );
        }
        if (contractEligibility.restructureEligible) {
          actionsInContractTab.push(
            '<button type="button" class="rwb-modal-action" data-action="restructure-player" data-player-id="' + escapeHtml(player.id) + '" data-franchise-id="' + escapeHtml(player.fid) + '">Restructure</button>'
          );
        }
        if (player.isIr) {
          actionsRowAbove.push(
            '<button type="button" class="rwb-modal-action" data-action="activate-ir-player" data-player-id="' + escapeHtml(player.id) + '" data-franchise-id="' + escapeHtml(player.fid) + '">Activate From IR</button>'
          );
        }
        if (player.isTaxi) {
          actionsRowAbove.push(
            '<button type="button" class="rwb-modal-action" data-action="promote-taxi-player" data-player-id="' + escapeHtml(player.id) + '" data-franchise-id="' + escapeHtml(player.fid) + '">Promote From Taxi</button>'
          );
        } else if (taxiCanDemote(player)) {
          // Demote to Taxi — appears for taxi-eligible non-taxi players
          // (R2-5 rookies in their 3-year window) who haven't been
          // permanently promoted. Worker enforces real rules: R1 blocked
          // (Q12), permanently-promoted blocked (Q10 follow-up).
          //
          // (Devin Neal / Kyle Williams, Keith 2026-05-19: promoted before
          // call-ups were tracked — the worker now marks a prior season
          // ended active as permanent, so the verdict hides them.)
          actionsRowAbove.push(
            '<button type="button" class="rwb-modal-action" data-action="demote-taxi-player" data-player-id="' + escapeHtml(player.id) + '" data-franchise-id="' + escapeHtml(player.fid) + '">Demote to Taxi</button>'
          );
        }
        actionsRowAbove.push(
          '<button type="button" class="rwb-modal-action" data-action="drop-player" data-player-id="' + escapeHtml(player.id) + '" data-franchise-id="' + escapeHtml(player.fid) + '">Drop</button>'
        );
      }
      // Legacy fallback path reuses the combined list — old local
      // 4-tab modal renders all actions inline in the Bio panel.
      var actions = actionsRowAbove.concat(actionsInContractTab);

      var extensionSummaryHtml = "";
      var rookieOptionSummaryHtml = "";
      if (rookieOption && rookieOption.eligible) {
        rookieOptionSummaryHtml =
          '<div class="rwb-modal-note"><strong>Rookie Option:</strong> ' +
            escapeHtml(
              rookieOption.exercised
                ? ("Exercised. Option year salary " + formatContractK(rookieOption.optionYearSalary) + ".")
                : ("Eligible. Option year salary " + formatContractK(rookieOption.optionYearSalary) + " before the " + String(safeInt(rookieOption.deadlineSeason || safeInt(state.ctx && state.ctx.year, 0), 0)) + " contract deadline.")
            ) +
          '</div>';
      }
      if (extensionOptions.length) {
        var extensionLines = [];
        // Per-player deadline classification (RULE-DEADLINE-001).
        // Expired rookies get "May of next year" — not the September
        // contract-deadline — because their extension window is the
        // pre-next-auction rookie window, not the current-auction
        // kickoff date that veterans use.
        var extensionDeadline = extensionDeadlineForPlayer(player, state.ctx && state.ctx.year);
        for (var j = 0; j < extensionOptions.length; j += 1) {
          var option = extensionOptions[j];
          extensionLines.push(
            '<div class="rwb-extension-preview-line"><strong>' + escapeHtml(extensionActionLabel(option)) + ':</strong> ' +
              escapeHtml(extensionOptionSummary(option) || inlineContractInfoText(option.contractInfo)) +
            '</div>'
          );
        }
        extensionSummaryHtml =
          '<div class="rwb-modal-note"><strong>Extension Options:</strong>' +
            '<div class="rwb-extension-preview-list">' + extensionLines.join("") + '</div>' +
            (extensionDeadline && extensionDeadline.label
              ? '<div class="rwb-extension-preview-line"><strong>Deadline:</strong> ' + escapeHtml(extensionDeadline.label) + '</div>'
              : '') +
          '</div>';
        if (player.isTaxi) {
          extensionSummaryHtml +=
            '<div class="rwb-modal-note"><strong>Taxi:</strong> Extending this player ends taxi eligibility.</div>';
        }
      } else if (canManage && contractEligibility.extensionEligible) {
        extensionSummaryHtml =
          '<div class="rwb-modal-note"><strong>Extension:</strong> ' + escapeHtml(extensionBlockReason || "No extension options are available for this player.") + '</div>';
      }
      var modalAav = displayAavForPlayer(player);
      var photoPid = safeStr(player.id).replace(/\D/g, "");
      var photoEspn = safeStr(player.espnId).replace(/\D/g, "");
      // Photo fallback chain — high-res first (canon: player_profile_master.js
      // buildPhotoChain). ESPN headshot is ~350×254 transparent-bg PNG;
      // MFL _thumb is 110×110 (pixelated when displayed at 110px on retina).
      // Skip ESPN if espn_id missing; placeholder rendered on final error.
      var photoChain = [];
      if (photoEspn) photoChain.push("https://a.espncdn.com/i/headshots/nfl/players/full/" + photoEspn + ".png");
      if (photoPid) photoChain.push("https://www48.myfantasyleague.com/player_photos_2014/" + photoPid + "_thumb.jpg");
      var photoOnError = photoChain.length > 1
        ? "(function(img,urls){var i=0;img.onerror=function(){i++;if(i<urls.length){img.src=urls[i];}else{img.replaceWith(Object.assign(document.createElement('div'),{className:'upm-player-photo upm-player-photo-placeholder'}));}};})(this," + JSON.stringify(photoChain).replace(/"/g, "&quot;") + ")"
        : "this.replaceWith(Object.assign(document.createElement('div'), {className:'upm-player-photo upm-player-photo-placeholder'}))";
      var photoUrl = photoChain[0] || "";
      var playerHeaderHtml =
        '<div class="rwb-modal-player upm-player-header">' +
          (photoUrl
            ? '<img class="upm-player-photo" src="' + escapeHtml(photoUrl) + '" alt="' + escapeHtml(player.name) + '" onerror="' + photoOnError + '">'
            : '<div class="upm-player-photo upm-player-photo-placeholder"></div>') +
          '<div class="upm-player-header-text">' +
            '<div class="rwb-modal-player-main">' +
              '<span class="rwb-pos-pill">' + escapeHtml(player.positionGroup) + '</span>' +
              '<h3>' + escapeHtml(player.name) + '</h3>' +
              (player.isTaxi ? '<span class="rwb-tag is-taxi">Taxi</span>' : '') +
              (player.isIr ? '<span class="rwb-tag is-ir">IR</span>' : '') +
              (rookieOption && rookieOption.eligible ? '<span class="rwb-tag">Rookie Option</span>' : '') +
            '</div>' +
            '<div class="rwb-modal-player-sub">' + escapeHtml(team.name) + ' | ' + escapeHtml(player.position) + ' | ' + escapeHtml(player.nflTeam || "-") + '</div>' +
          '</div>' +
        '</div>';

      if (state.actionModal.mode === "restructure") {
        var contractLength = contractLengthForPlayer(player);
        var calc = actionModalRestructureCalc(player);
        var restructureErrorHtml = calc.ok
          ? ""
          : '<div class="rwb-modal-note rwb-restructure-error">' + escapeHtml(calc.error || "Invalid restructure values.") + '</div>';
        var lockedYear2 = state.actionModal.restructureYears < 3;
        var y2Value = lockedYear2 ? String(Math.max(0, safeInt(calc.y2, safeInt(state.actionModal.restructureYear2, 0)))) : safeStr(state.actionModal.restructureYear2);
        var y2FieldHtml =
          '<label class="rwb-restructure-field">' +
            '<span>Year 2</span>' +
            '<input id="rwbRestructureYear2" class="rwb-input rwb-restructure-input" type="text" inputmode="numeric" value="' + escapeHtml(y2Value) + '" autocomplete="off"' + (lockedYear2 ? ' readonly aria-readonly="true" tabindex="-1"' : '') + '>' +
            '<small>' + escapeHtml(lockedYear2 ? "Locked to the remaining TCV after Year 1." : "Must stay in 1K increments.") + '</small>' +
          '</label>';
        var previewInfo = calc.ok ? inlineContractInfoText(calc.contractInfo) : "Waiting for a valid restructure.";

        content =
          playerHeaderHtml +
          '<div class="rwb-modal-grid">' +
            '<div class="rwb-modal-metric"><span>Current Salary</span><strong>' + escapeHtml(money(player.salary)) + '</strong></div>' +
            '<div class="rwb-modal-metric"><span>Remaining AAV</span><strong>' + escapeHtml(state.actionModal.restructureOriginalAav > 0 ? money(state.actionModal.restructureOriginalAav) : "—") + '</strong></div>' +
            '<div class="rwb-modal-metric"><span>TCV</span><strong>' + escapeHtml(modalTcv > 0 ? money(modalTcv) : "—") + '</strong></div>' +
            '<div class="rwb-modal-metric"><span>Earned To Date</span><strong>' + escapeHtml(modalEarnedText) + '</strong></div>' +
            '<div class="rwb-modal-metric"><span>Years Left</span><strong>' + escapeHtml(String(player.years)) + '</strong></div>' +
            '<div class="rwb-modal-metric"><span>Contract Length</span><strong>' + escapeHtml(contractLength > 0 ? String(contractLength) : "—") + '</strong></div>' +
            '<div class="rwb-modal-metric"><span>Acquired</span><strong>' + escapeHtml(acquisitionDateLabelForPlayer(player)) + '</strong></div>' +
            '<div class="rwb-modal-metric"><span>Via</span><strong>' + escapeHtml(acquisitionTypeLabelForPlayer(player)) + '</strong></div>' +
          '</div>' +
          '<div class="rwb-modal-subnav">' +
            '<button type="button" class="rwb-modal-action rwb-modal-action-secondary" data-action="restructure-back"' + (restructureBusy ? ' disabled' : '') + '>Back</button>' +
            '<div class="rwb-modal-subnav-copy">' +
              '<div class="rwb-modal-subnav-title">Restructure Contract</div>' +
              '<div class="rwb-modal-subnav-text">Keep the remaining contract value and redistribute salary across the remaining years.</div>' +
            '</div>' +
          '</div>' +
          '<div class="rwb-restructure-form">' +
            '<div class="rwb-restructure-grid">' +
              '<label class="rwb-restructure-field">' +
                '<span>Year 1</span>' +
                '<input id="rwbRestructureYear1" class="rwb-input rwb-restructure-input" type="text" inputmode="numeric" value="' + escapeHtml(state.actionModal.restructureYear1) + '" autocomplete="off">' +
                '<small>Minimum 20% of TCV, in 1K increments.</small>' +
              '</label>' +
              y2FieldHtml +
            '</div>' +
            '<div class="rwb-restructure-summary">' +
              '<div class="rwb-restructure-kpis">' +
                '<div class="rwb-restructure-kpi"><span>Years</span><strong>' + escapeHtml(calc.ok ? String(calc.years) : String(state.actionModal.restructureYears)) + '</strong></div>' +
                '<div class="rwb-restructure-kpi"><span>TCV</span><strong>' + escapeHtml(calc.ok ? money(calc.tcv) : "—") + '</strong></div>' +
                '<div class="rwb-restructure-kpi"><span>AAV</span><strong>' + escapeHtml(calc.ok ? money(calc.aav) : "—") + '</strong></div>' +
                '<div class="rwb-restructure-kpi"><span>GTD</span><strong>' + escapeHtml(calc.ok ? money(calc.gtd) : "—") + '</strong></div>' +
              '</div>' +
              '<div class="rwb-restructure-contract"><strong>Contract Info:</strong> ' + escapeHtml(previewInfo) + '</div>' +
              (safeStr(state.actionModal.restructureExtSuffix)
                ? '<div class="rwb-restructure-contract"><strong>Preserved:</strong> ' + escapeHtml(state.actionModal.restructureExtSuffix) + '</div>'
                : '') +
            '</div>' +
            restructureErrorHtml +
            '<div class="rwb-modal-actions-wrap">' +
              '<button type="button" class="rwb-modal-action" data-action="submit-restructure"' + ((restructureBusy || !calc.ok) ? ' disabled' : '') + '>' + escapeHtml(restructureBusy ? "Submitting..." : "Submit Restructure") + '</button>' +
            '</div>' +
          '</div>' +
          (viewerCanManageAnyRoster() && !ownRoster ? '<div class="rwb-modal-note"><strong>Commish:</strong> Acting on behalf of ' + escapeHtml(team.name) + '.</div>' : '');
      } else {
        // Parse Ext: history from contract info so we can surface "Extended by"
        var extHistoryText = "";
        var extMatch = safeStr(player.special).match(/(?:^|\|)\s*Ext:\s*([^|]+)/i);
        if (extMatch && extMatch[1]) {
          extHistoryText = safeStr(extMatch[1])
            .split(",")
            .map(function (s) { return s.trim(); })
            .filter(function (s) { return s.length > 0; })
            .join(", ");
        }
        var extendedByHtml = extHistoryText
          ? '<div class="rwb-modal-metric rwb-modal-metric-wide"><span>Extended By</span><strong>' + escapeHtml(extHistoryText) + '</strong></div>'
          : '';
        // Default (non-restructure) player profile — reshaped into a
        // 4-tab modal. Bio is the existing grid + actions block; Stats /
        // Game Log / News panels get populated async after a fetch to
        // /api/player-bundle on the Worker (same endpoint the Rookie
        // Draft Hub uses). Panels show "Loading…" until the fetch
        // returns, then render via upmRenderBundleTabs(). If the fetch
        // fails, tabs still work — Bio alone is useful.
        // Action buttons + commish/non-manage notes live outside any tab —
        // they sit above the player-profile content so they're always
        // visible regardless of which tab the user is on.
        // Per Keith 2026-05-13: action buttons split into two buckets.
        //   - actionsRowAbove  (Trade/Drop/IR/Taxi/Untag) stays above the
        //     master modal so they're always visible regardless of tab.
        //   - actionsInContractTab (Exercise Option/Extend 1Y-2Y/Restructure)
        //     moves INTO the Contract Options tab so contract decisions
        //     live with the option-summary text that governs them.
        // Notes about commish-acting / can't-manage stay above since they
        // apply to the always-visible action row.
        // Per Keith 2026-05-13: the always-visible action row + commish
        // notes used to sit ABOVE the master modal in a full-width band
        // that wasted vertical space. They now move INTO the Bio panel
        // (compact inline row next to height/weight). For the legacy
        // fallback path we still render the old above-the-modal layout.
        var bioActionsHtml = actionsRowAbove.join("");
        var bioCommishNote = "";
        if (!canManage) {
          bioCommishNote = "Roster-management actions unavailable. Trade only.";
        } else if (viewerCanManageAnyRoster() && !ownRoster) {
          bioCommishNote = "Commish — acting on behalf of " + escapeHtml(team.name) + ".";
        }
        // Legacy fallback still needs a full-width block. Master path
        // gets these via ctx.bioActionsHtml / ctx.bioCommishNote instead.
        var actionsAboveHtml =
          '<div class="rwb-modal-actions-wrap" style="margin-bottom:14px;">' + actionsRowAbove.join("") + '</div>' +
          (!canManage ? '<div class="rwb-modal-note">Roster-management actions are unavailable for this session. Trade is available from any team.</div>' : '') +
          (viewerCanManageAnyRoster() && !ownRoster ? '<div class="rwb-modal-note"><strong>Commish:</strong> Acting on behalf of ' + escapeHtml(team.name) + '.</div>' : '');

        // Branch on master-modal availability. Master gives us Rookie
        // Hub's look + the full Stats/Game Log power views + cap-math
        // strip in Bio. Legacy fallback below preserves the old local
        // 4-tab implementation in case master fails to load.
        var masterAvailable = typeof window.UPS_openPlayerProfile === "function";

        if (masterAvailable) {
          // Master takes over the 4-tab body. Action buttons stay above.
          // Stash the contract-options HTML on the modal body so the
          // delegation block below can pass it into master via ctx.
          // Layout: action buttons row → option summaries (rookie + ext) →
          // any commish notes.
          var contractOptionsBody = "";
          if (actionsInContractTab.length) {
            contractOptionsBody +=
              '<div class="rwb-modal-actions-wrap" style="margin-bottom:12px;">' +
              actionsInContractTab.join("") + '</div>';
          }
          contractOptionsBody +=
            (rookieOptionSummaryHtml || "") + (extensionSummaryHtml || "");
          state.actionModal._contractOptionsHtml = contractOptionsBody;
          // Stash the bio-row payload so the delegation block below can
          // hand it to the master modal via ctx. Master renders it inside
          // the Bio panel next to height/weight (compact) instead of as
          // a full-width band above.
          state.actionModal._bioActionsHtml = bioActionsHtml;
          state.actionModal._bioCommishNote = bioCommishNote;
          content =
            playerHeaderHtml +
            '<div id="rwb-upm-mount" data-upm-mount-pending="1"></div>';
        } else {
          state.actionModal._contractOptionsHtml = "";
          // Legacy local 4-tab implementation. Cap-math grid lives inline
          // in the Bio panel here because there's no master to render it.
          var bioContentHtml =
            '<div class="rwb-modal-grid">' +
              '<div class="rwb-modal-metric"><span>TCV</span><strong>' + escapeHtml(modalUnknownContract ? modalPendingText : (modalTcv > 0 ? money(modalTcv) : "—")) + '</strong></div>' +
              '<div class="rwb-modal-metric"><span>AAV</span><strong>' + escapeHtml(modalUnknownContract ? modalPendingText : (modalAav > 0 ? money(modalAav) : "—")) + '</strong></div>' +
              '<div class="rwb-modal-metric"><span>Salary</span><strong>' + escapeHtml(money(player.salary)) + '</strong></div>' +
              '<div class="rwb-modal-metric"><span>Yrs Remain</span><strong>' + escapeHtml(modalUnknownContract ? modalPendingText : String(player.years)) + '</strong></div>' +
              '<div class="rwb-modal-metric"><span>Earned To Date</span><strong>' + escapeHtml(modalUnknownContract ? modalPendingText : modalEarnedText) + '</strong></div>' +
              '<div class="rwb-modal-metric"><span>Cap Penalty</span><strong>' + escapeHtml(modalUnknownContract ? modalPendingText : capPenaltyMetricText(penalty)) + '</strong></div>' +
              '<div class="rwb-modal-metric"><span>Acquire Date</span><strong>' + escapeHtml(acquisitionDateLabelForPlayer(player)) + '</strong></div>' +
              '<div class="rwb-modal-metric"><span>How Acquired</span><strong>' + escapeHtml(acquisitionTypeLabelForPlayer(player)) + '</strong></div>' +
              extendedByHtml +
            '</div>' +
            // Legacy path — restore the inline extension summaries (master
            // path moves these into a Contract Options card instead).
            (rookieOptionSummaryHtml || "") +
            (extensionSummaryHtml || "") +
            actionsAboveHtml;

          var tabStripHtml =
            '<nav class="upm-view-switch" role="tablist" aria-label="Player profile sections">' +
              '<button type="button" role="tab" aria-selected="true"  data-upm-tab="bio">Bio</button>' +
              '<button type="button" role="tab" aria-selected="false" data-upm-tab="stats">Stats</button>' +
              '<button type="button" role="tab" aria-selected="false" data-upm-tab="gamelog">Game Log</button>' +
              '<button type="button" role="tab" aria-selected="false" data-upm-tab="news">News</button>' +
            '</nav>';
          var loadingMsg = '<p style="color:var(--rwb-text-dim); font-size:12px; padding:10px;">Loading…</p>';
          content =
            playerHeaderHtml +
            tabStripHtml +
            '<div class="upm-tab-panel" data-upm-panel="bio">' + bioContentHtml + '</div>' +
            '<div class="upm-tab-panel" data-upm-panel="stats" hidden>' + loadingMsg + '</div>' +
            '<div class="upm-tab-panel" data-upm-panel="gamelog" hidden>' + loadingMsg + '</div>' +
            '<div class="upm-tab-panel" data-upm-panel="news" hidden>' + loadingMsg + '</div>';
        }
      }
    }

    els.playerModal.hidden = !isOpen;
    els.playerModal.setAttribute("aria-hidden", isOpen ? "false" : "true");
    if (els.playerModalBody) els.playerModalBody.innerHTML = content;
    if (els.playerModalTitle) {
      els.playerModalTitle.textContent = isOpen ? "Player Profile" : "Player Actions";
    }
    if (document.body) {
      document.body.classList.toggle("rwb-modal-open", isOpen);
    }

    // Wire tab switching + kick off bundle fetch whenever we render the
    // default (non-restructure) player profile. Branch on the
    // data-upm-mount-pending marker the renderer emits — that's how we
    // signal master-modal mode vs. legacy-local mode.
    if (isOpen && els.playerModalBody && state.actionModal.mode !== "restructure") {
      var pendingMount = els.playerModalBody.querySelector('#rwb-upm-mount[data-upm-mount-pending]');
      if (pendingMount && typeof window.UPS_openPlayerProfile === "function") {
        // Master-modal path. Delegate the entire 4-tab body to
        // site/shared/player_profile_master.js. Match the look of
        // Rookie Hub + ship the Stats/Game Log power views.
        pendingMount.removeAttribute("data-upm-mount-pending");
        var leagueIdCtx = safeStr(
          (state.ctx && state.ctx.leagueId) ||
          window.UPS_TWB_LEAGUE_ID ||
          window.UPS_DRAFT_HUB_LEAGUE_ID ||
          window.UPS_RWB_LEAGUE_ID ||
          "74598"
        ).replace(/\D/g, "");
        var yearCtx = safeStr(
          (state.ctx && state.ctx.year) ||
          window.UPS_TWB_YEAR ||
          window.UPS_DRAFT_HUB_YEAR ||
          window.UPS_RWB_YEAR ||
          String(new Date().getUTCFullYear())
        ).replace(/\D/g, "");
        // Synthesize a live MFL salary row from the RWB player record
        // so the master modal's cap-math strip can use the LIVE contract
        // (TCV/AAV/Salary/Yrs Remain/Earned/Cap Penalty/Acquire) instead
        // of falling back to the D1 per-season snapshot. Mirrors what
        // Front Office passes via getMySalaries(). Keith 2026-05-13:
        // Brock Purdy was showing Yrs Remain=1 because the D1 fallback
        // used ch[0]'s 2025-EOS snapshot — but he's now in Y2 of 3 per
        // MFL (current contractYear=2). Live ctx.contractSalary fixes that.
        var rwbPlayerRecord = (function () {
          var rec = findPlayerRecord(state.actionModal.franchiseId, state.actionModal.playerId);
          return rec && rec.player ? rec.player : null;
        })();
        var contractSalaryShape = null;
        if (rwbPlayerRecord) {
          contractSalaryShape = {
            id: safeStr(rwbPlayerRecord.id),
            salary: safeInt(rwbPlayerRecord.salary, 0),
            contractInfo: safeStr(rwbPlayerRecord.special || ""),
            // player.years stores MFL's contractYear (1-indexed year
            // position within the contract, NOT years-remaining).
            contractYear: safeInt(rwbPlayerRecord.years, 0),
            contractStatus: safeStr(rwbPlayerRecord.type || ""),
            taxi: !!rwbPlayerRecord.isTaxi,
            injured_reserve: !!rwbPlayerRecord.isIr
          };
        }
        try {
          window.UPS_openPlayerProfile(state.actionModal.playerId, {
            apiBase: upmResolveApiBase(),
            leagueId: leagueIdCtx,
            year: yearCtx,
            mode: "roster_workbench",
            mountNode: pendingMount,
            hideHeader: true,
            hideCloseButton: true,
            // Live MFL salary row — gives the master modal its 8-card
            // cap-math strip (TCV / AAV / Salary / Yrs Remain / Earned
            // / Cap Penalty / Acquire Date / How Acquired) instead of
            // the D1-snapshot 4-card fallback.
            contractSalary: contractSalaryShape,
            // Extension options + rookie-option summaries — surfaced as
            // the master modal's "Contract Options" tab. Pre-stashed in
            // renderPlayerActionModal where the canManage gate also lives.
            contractOptionsHtml: state.actionModal._contractOptionsHtml || "",
            // Bio-inline actions + commish note — moved out of the
            // full-width band above (Keith 2026-05-13: reduce wasted space).
            bioActionsHtml: state.actionModal._bioActionsHtml || "",
            bioCommishNote: state.actionModal._bioCommishNote || "",
            // Direct-to-tab — set when caller invoked openPlayerActionModal
            // with { openTab: "news" } (e.g. clicking the news-flag icon).
            openTab: state.actionModal.openTab || undefined
          });
        } catch (e) {
          // Master crashed — leave the mount empty with a small notice
          // so the action buttons above remain useful.
          pendingMount.innerHTML = '<p style="color:var(--rwb-text-dim); font-size:12px; padding:10px;">Profile load failed.</p>';
        }
      } else {
        // Legacy local path — wire the local tabs + fetch bundle.
        upmWireTabs(els.playerModalBody);
        upmLoadPlayerBundle(state.actionModal.playerId, els.playerModalBody);
      }
    }
  }

  // ───────────────────────────────────────────────────────────────
  // Unified player-profile modal (Bio/Stats/Game Log/News)
  // helpers. Mirrors the Rookie Draft Hub's showPlayerProfileCard
  // behavior against the same Worker endpoint. Code duplication is
  // intentional — the plan explicitly scoped out a shared module.
  // ───────────────────────────────────────────────────────────────

  function upmWireTabs(root) {
    var btns = root.querySelectorAll(".upm-view-switch button[data-upm-tab]");
    if (!btns || !btns.length) return;
    btns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var target = btn.getAttribute("data-upm-tab");
        btns.forEach(function (b) {
          b.setAttribute("aria-selected", b === btn ? "true" : "false");
        });
        root.querySelectorAll(".upm-tab-panel[data-upm-panel]").forEach(function (p) {
          if (p.getAttribute("data-upm-panel") === target) p.removeAttribute("hidden");
          else p.setAttribute("hidden", "");
        });
      });
    });
  }

  var upmBundleCache = new Map();

  function upmResolveApiBase() {
    try {
      if (typeof window !== "undefined" && typeof window.UPS_DRAFT_HUB_API_BASE === "string" && window.UPS_DRAFT_HUB_API_BASE) {
        return window.UPS_DRAFT_HUB_API_BASE;
      }
    } catch (_) {}
    return "https://upsmflproduction.keith-creelman.workers.dev";
  }

  // ── News-flag pre-fetch (Roster Workbench-wide) ───────────────────
  // Keith 2026-05-13: surface an injury/news icon next to player names
  // so owners see something is up WITHOUT having to open every profile.
  // Depth-chart-only items are explicitly excluded (per Keith) — a player
  // having a depth slot isn't "news".
  //
  // Strategy:
  //   1. Collect every pid we render (across teams).
  //   2. Hit /api/player-news in 50-pid batches (endpoint cap).
  //   3. For each pid, compute { hasInjury, hasHeadline } from items.
  //   4. After each batch, repaint icons.
  // Dedupe by league+year so flipping tabs / re-rendering doesn't
  // re-fetch.
  function isRealRwbNewsItem(item) {
    if (!item || !item.type) return false;
    var t = String(item.type).toLowerCase();
    return t === "injury" || t === "status" || t === "headline";
  }

  function collectAllRosterPids() {
    var seen = Object.create(null);
    var pids = [];
    var teams = state.teams || [];
    for (var i = 0; i < teams.length; i += 1) {
      var players = (teams[i] && teams[i].players) || [];
      for (var j = 0; j < players.length; j += 1) {
        var pid = safeStr(players[j] && players[j].id).replace(/\D/g, "");
        if (!pid || seen[pid]) continue;
        seen[pid] = 1;
        pids.push(pid);
      }
    }
    return pids;
  }

  function kickoffNewsFetch() {
    if (typeof fetch !== "function") return;
    var leagueId = safeStr(
      (state.ctx && state.ctx.leagueId) ||
      window.UPS_TWB_LEAGUE_ID ||
      window.UPS_DRAFT_HUB_LEAGUE_ID ||
      window.UPS_RWB_LEAGUE_ID ||
      "74598"
    ).replace(/\D/g, "");
    var year = safeStr(
      (state.ctx && state.ctx.year) ||
      window.UPS_TWB_YEAR ||
      window.UPS_DRAFT_HUB_YEAR ||
      window.UPS_RWB_YEAR ||
      String(new Date().getUTCFullYear())
    ).replace(/\D/g, "");
    var key = leagueId + ":" + year;
    if (state.newsFetchKey === key && !state.newsFetching) {
      // Cache hit — just repaint with whatever we already have.
      paintNewsIcons();
      return;
    }
    if (state.newsFetching) {
      paintNewsIcons();
      return;
    }
    var pids = collectAllRosterPids();
    if (!pids.length) return;
    state.newsFetching = true;
    state.newsFetchKey = key;
    state.newsByPid = Object.create(null);
    var base = upmResolveApiBase();

    var batches = [];
    for (var i = 0; i < pids.length; i += 50) batches.push(pids.slice(i, i + 50));
    var completed = 0;

    batches.forEach(function (batch) {
      var url = base + "/api/player-news?pids=" + encodeURIComponent(batch.join(","))
        + "&L=" + encodeURIComponent(leagueId)
        + "&YEAR=" + encodeURIComponent(year);
      fetch(url, { credentials: "omit" })
        .then(function (r) { return r.ok ? r.json() : { items_by_pid: {} }; })
        .then(function (data) {
          var byPid = (data && data.items_by_pid) || {};
          for (var k = 0; k < batch.length; k += 1) {
            var pid = batch[k];
            var raw = byPid[pid] || [];
            var flags = { hasInjury: false, hasStatus: false, hasHeadline: false };
            for (var m = 0; m < raw.length; m += 1) {
              if (!isRealRwbNewsItem(raw[m])) continue;
              var t = String(raw[m].type).toLowerCase();
              if (t === "injury") {
                flags.hasInjury = true;
              } else if (t === "status") {
                // Worker emits `status` with headline "Injury Status: …"
                // for Sleeper injuries. Treat those as injury so the icon
                // is unambiguously injury-flavored (orange/bell) instead
                // of generic "status" (yellow).
                var headline = String(raw[m].headline || "").toLowerCase();
                if (headline.indexOf("injury") !== -1) flags.hasInjury = true;
                else flags.hasStatus = true;
              } else if (t === "headline") {
                flags.hasHeadline = true;
              }
            }
            if (flags.hasInjury || flags.hasStatus || flags.hasHeadline) {
              state.newsByPid[pid] = flags;
            }
          }
          paintNewsIcons();
        })
        .catch(function () { /* swallow — non-essential UI */ })
        .then(function () {
          completed += 1;
          if (completed === batches.length) state.newsFetching = false;
        });
    });
  }

  function newsFlagButtonHtml(pid, fid, flags) {
    if (!flags) return "";
    // Priority: injury > status > headline. One icon, with a tooltip
    // that hints at WHAT (so hovering tells you "Injury report" vs.
    // "News headline" without opening the modal).
    var label = "";
    var variant = "";
    if (flags.hasInjury) { label = "Injury report"; variant = "is-injury"; }
    else if (flags.hasStatus) { label = "Roster status"; variant = "is-status"; }
    else if (flags.hasHeadline) { label = "News headline"; variant = "is-headline"; }
    if (!variant) return "";
    // Inline SVG (no external dep) — bell / exclamation in a small circle.
    var svg = flags.hasInjury
      ? '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false"><path d="M12 2a1 1 0 0 1 1 1v8a1 1 0 0 1-2 0V3a1 1 0 0 1 1-1zm0 14a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z" fill="currentColor"/></svg>'
      : '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false"><path d="M12 2a7 7 0 0 0-7 7v3.586l-1.293 1.293A1 1 0 0 0 4.414 16H19.586a1 1 0 0 0 .707-1.707L19 13.586V9a7 7 0 0 0-7-7zm-2 16a2 2 0 1 0 4 0h-4z" fill="currentColor"/></svg>';
    return (
      '<button type="button" class="rwb-news-flag ' + variant + '"'
        + ' data-action="open-player-news"'
        + ' data-player-id="' + escapeHtml(pid) + '"'
        + ' data-franchise-id="' + escapeHtml(fid) + '"'
        + ' title="' + escapeHtml(label) + ' — click for details"'
        + ' aria-label="' + escapeHtml(label) + ' for player ' + escapeHtml(pid) + '">'
        + svg
      + '</button>'
    );
  }

  function paintNewsIcons() {
    if (!els || !els.teamList) return;
    var slots = els.teamList.querySelectorAll("[data-news-slot]");
    for (var i = 0; i < slots.length; i += 1) {
      var slot = slots[i];
      var pid = safeStr(slot.getAttribute("data-news-slot")).replace(/\D/g, "");
      var fid = pad4(slot.getAttribute("data-news-fid") || "");
      var flags = state.newsByPid[pid];
      var current = slot.innerHTML;
      var next = flags ? newsFlagButtonHtml(pid, fid, flags) : "";
      if (current !== next) slot.innerHTML = next;
    }
  }

  function newsSlotHtml(pid, fid) {
    // Empty placeholder — paintNewsIcons() fills it in after fetch.
    return (
      '<span class="rwb-news-slot" data-news-slot="' + escapeHtml(pid) + '"'
        + ' data-news-fid="' + escapeHtml(fid) + '"></span>'
    );
  }

  function upmFillPanel(root, panelName, html) {
    var el = root.querySelector('.upm-tab-panel[data-upm-panel="' + panelName + '"]');
    if (el) el.innerHTML = html;
  }

  function upmLoadPlayerBundle(pid, root) {
    var normalized = safeStr(pid).replace(/\D/g, "");
    if (!normalized) {
      upmFillPanel(root, "stats", upmNoBundleMsg());
      upmFillPanel(root, "gamelog", upmNoBundleMsg());
      upmFillPanel(root, "news", upmNoBundleMsg());
      return;
    }
    if (upmBundleCache.has(normalized)) {
      upmRenderBundleTabs(upmBundleCache.get(normalized), root);
      return;
    }
    var base = upmResolveApiBase();
    // Roster Workbench carries context on state.ctx — state.leagueId /
    // state.year don't exist. Falling through to 74598 + current year
    // was hiding the right data behind a wrong-league bundle lookup.
    var leagueId = safeStr(
      (state.ctx && state.ctx.leagueId) ||
      window.UPS_TWB_LEAGUE_ID ||
      window.UPS_DRAFT_HUB_LEAGUE_ID ||
      "74598"
    ).replace(/\D/g, "");
    var year = safeStr(
      (state.ctx && state.ctx.year) ||
      window.UPS_TWB_YEAR ||
      window.UPS_DRAFT_HUB_YEAR ||
      String(new Date().getUTCFullYear())
    ).replace(/\D/g, "");
    var qs = "pid=" + encodeURIComponent(normalized);
    if (leagueId) qs += "&L=" + encodeURIComponent(leagueId);
    if (year) qs += "&YEAR=" + encodeURIComponent(year);
    fetch(base + "/api/player-bundle?" + qs)
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then(function (bundle) {
        upmBundleCache.set(normalized, bundle);
        upmRenderBundleTabs(bundle, root);
      })
      .catch(function (e) {
        console.warn("[upm] player-bundle fetch failed:", e && e.message);
        var msg = '<p style="color:var(--rwb-text-dim); font-size:12px; padding:10px;">Live stats / game-log / news unavailable — Worker endpoint unreachable. Bio actions unaffected.</p>';
        upmFillPanel(root, "stats", msg);
        upmFillPanel(root, "gamelog", msg);
        upmFillPanel(root, "news", msg);
      });
  }

  function upmNoBundleMsg() {
    return '<p style="color:var(--rwb-text-dim); font-size:12px; padding:10px;">No live stats available for this player.</p>';
  }

  function upmEsc(v) { return escapeHtml(safeStr(v)); }

  function upmRenderBundleTabs(bundle, root) {
    if (!bundle || typeof bundle !== "object") {
      upmFillPanel(root, "stats", upmNoBundleMsg());
      upmFillPanel(root, "gamelog", upmNoBundleMsg());
      upmFillPanel(root, "news", upmNoBundleMsg());
      return;
    }
    upmLastBundleRef = bundle;
    upmFillPanel(root, "stats",    upmStatsWrappedHtml(bundle));
    upmFillPanel(root, "gamelog",  upmGameLogHtml(bundle));
    upmFillPanel(root, "news",     upmNewsHtml(bundle));
    // Wire the Basic/Advanced toggle in the Stats tab before any
    // window/selector wiring — Basic view must render before
    // upmWireWindow/upmWireGameLog look for their controls.
    upmWireStatsToggle(root);
    // Wire any sub-controls inside the freshly-rendered Stats panel.
    upmWireWindow(root, bundle);
    upmWireGameLog(root, bundle);
  }

  // Three-way Stats tab toggle (Keith 2026-04-22):
  //   Scoring (MFL) = fantasy-points view (unchanged from prior "Basic")
  //   Raw Stats     = NFL box score via nflverse + yardline bands
  //                   (GL / RZ carries, RZ / EZ targets) via PBP.
  //   Advanced      = derived metrics TBD (weighted opp, xFP, FPOE...).
  //
  // Each has its own html() helper; wrapper composes them behind the
  // toggle; upmWireStatsToggle wires click handlers + sessionStorage.
  // Per-pos-group Raw Stats templates (Keith 2026-04-22 spec).
  // Each template defines an ordered column list; each column has
  // either `key` (pull from season-totals row) or `compute` (derive
  // client-side, e.g. rates, snaps-per-game). Optional `format`:
  //   'int'     integer (default)
  //   'dec1'    1 decimal
  //   'dec2'    2 decimals
  //   'pct'     multiply by 100, 1-decimal %
  //   'pct0'    already in 0-100 range from Worker, format as %
  //   'avgfg'   avg FG distance made — weighted midpoint of buckets
  //
  // Detection: bundle.career_summary[0].pos_group (MFL-derived) first,
  // then crosswalk.position (NFL raw). 'P' vs 'K' distinction only
  // comes from crosswalk.position since MFL lumps them as PK.
  function upmDetectPosGroup(bundle) {
    var rawPos = (bundle.crosswalk && bundle.crosswalk.position || "").toUpperCase();
    if (rawPos === "P") return "punter";
    var pg = (bundle.career_summary && bundle.career_summary[0] && bundle.career_summary[0].pos_group) ||
             (bundle.nfl_weekly && bundle.nfl_weekly[0] && bundle.nfl_weekly[0].pos_group) ||
             rawPos;
    pg = String(pg || "").toUpperCase();
    if (pg === "QB") return "qb";
    if (pg === "RB" || pg === "WR" || pg === "TE" || pg === "FB") return "skill";
    if (pg === "PK" || pg === "K") return "kicker";
    if (pg === "DL" || pg === "LB" || pg === "DB") return "idp";
    if (rawPos === "K" || rawPos === "PK") return "kicker";
    if (["DE","DT","NT","EDGE"].indexOf(rawPos) >= 0) return "idp";
    if (["OLB","ILB","MLB","LB"].indexOf(rawPos) >= 0) return "idp";
    if (["CB","S","SS","FS","DB"].indexOf(rawPos) >= 0) return "idp";
    return "skill";
  }

  var UPM_RAW_TEMPLATES = {
    idp: {
      label: "IDP",
      cols: [
        { label: "G",        key: "games" },
        { label: "Snaps",    key: "def_snaps_total" },
        { label: "Snap%",    compute: function (r) { return r.def_snap_rate; }, format: "pct0" },
        { label: "Snaps/G",  compute: function (r) { return r.def_snaps_total && r.games ? r.def_snaps_total / r.games : null; }, format: "dec1" },
        { label: "Tkl",      key: "def_tackles_total" },
        { label: "Ast",      key: "def_tackles_ast" },
        { label: "TFL",      key: "def_tfl" },
        { label: "FF",       key: "def_ff" },
        { label: "FR",       key: "def_fr" },
        { label: "Sk",       key: "def_sacks", format: "dec1" },
        { label: "PD",       key: "def_pass_def" },
        { label: "Int",      key: "def_ints" },
        { label: "DefTD",    key: "def_tds" }
      ]
    },
    qb: {
      label: "QB",
      cols: [
        { label: "G",        key: "games" },
        { label: "Snaps",    key: "off_snaps_total" },
        { label: "Snap%",    compute: function (r) { return r.off_snap_rate; }, format: "pct0" },
        { label: "Snaps/G",  compute: function (r) { return r.off_snaps_total && r.games ? r.off_snaps_total / r.games : null; }, format: "dec1" },
        { label: "RuAtt",    key: "rush_att" },
        { label: "RuYd",     key: "rush_yds" },
        { label: "RuTD",     key: "rush_tds" },
        { label: "Fum",      key: "rush_fumbles" },
        { label: "FumL",     key: "rush_fumbles_lost" },
        { label: "Att",      key: "pass_att" },
        { label: "Cmp",      key: "pass_cmp" },
        { label: "Cmp%",     compute: function (r) { return r.pass_att ? r.pass_cmp / r.pass_att : null; }, format: "pct" },
        { label: "PaYd",     key: "pass_yds" },
        { label: "PaTD",     key: "pass_tds" },
        { label: "Int",      key: "pass_ints" },
        { label: "Int%",     compute: function (r) { return r.pass_att ? r.pass_ints / r.pass_att : null; }, format: "pct" },
        { label: "Drops",    key: "passing_drops", title: "Receiver drops on this QB's throws (PFR)" }
      ]
    },
    skill: {
      label: "RB / WR / TE",
      cols: [
        { label: "G",        key: "games" },
        { label: "Snaps",    key: "off_snaps_total" },
        { label: "Snap%",    compute: function (r) { return r.off_snap_rate; }, format: "pct0" },
        { label: "Snaps/G",  compute: function (r) { return r.off_snaps_total && r.games ? r.off_snaps_total / r.games : null; }, format: "dec1" },
        { label: "Tgt",      key: "targets" },
        { label: "Rec",      key: "receptions" },
        { label: "RecYd",    key: "rec_yds" },
        { label: "RecTD",    key: "rec_tds" },
        { label: "Y/T",      compute: function (r) { return r.targets ? r.rec_yds / r.targets : null; }, format: "dec2" },
        { label: "Drops",    key: "receiving_drops",          title: "Dropped passes (PFR, 2018+)" },
        { label: "BrTkl",    compute: function (r) { return (r.receiving_broken_tackles || 0) + (r.rushing_broken_tackles || 0); },
                             title: "Broken tackles combined — receiving + rushing (PFR, 2018+)" },
        { label: "RuAtt",    key: "rush_att" },
        { label: "RuYd",     key: "rush_yds" },
        { label: "YBC/A",    compute: function (r) { return r.rush_att ? (r.rushing_yards_before_contact || 0) / r.rush_att : null; }, format: "dec2",
                             title: "Rushing yards before contact per attempt (PFR, 2018+)" },
        { label: "YAC/A",    compute: function (r) { return r.rush_att ? (r.rushing_yards_after_contact || 0) / r.rush_att : null; }, format: "dec2",
                             title: "Rushing yards after contact per attempt (PFR, 2018+)" },
        { label: "RuTD",     key: "rush_tds" },
        { label: "Fum",      key: "rush_fumbles" },
        { label: "FumL",     key: "rush_fumbles_lost" }
      ]
    },
    kicker: {
      label: "Kicker",
      cols: [
        { label: "G",        key: "games" },
        { label: "XPM",      key: "xp_made" },
        { label: "XP Miss",  compute: function (r) { return (r.xp_att || 0) - (r.xp_made || 0); } },
        { label: "FGM",      key: "fg_made" },
        { label: "FG Miss",  compute: function (r) { return (r.fg_att || 0) - (r.fg_made || 0); } },
        { label: "Avg FG",   compute: function (r) {
            // Weighted midpoint of distance buckets (0-39 ≈ 25y,
            // 40-49 ≈ 44.5y, 50+ ≈ 54y — rough but consistent).
            var m = (r.fg_made_0_39 || 0) + (r.fg_made_40_49 || 0) + (r.fg_made_50plus || 0);
            if (!m) return null;
            return ((r.fg_made_0_39 || 0) * 25 + (r.fg_made_40_49 || 0) * 44.5 + (r.fg_made_50plus || 0) * 54) / m;
          }, format: "dec1" }
      ]
    },
    punter: {
      label: "Punter",
      cols: [
        { label: "G",         key: "games" },
        { label: "Punts",     key: "punts" },
        { label: "PuntYd",    key: "punt_yds" },
        { label: "Net Avg",   key: "punt_net_avg", format: "dec1" },
        { label: "Att/G",     compute: function (r) { return r.games ? r.punts / r.games : null; }, format: "dec1" },
        { label: "I20",       key: "punt_inside20" }
      ]
    }
  };

  function upmFormatCell(v, fmt, dim) {
    if (v == null || v === 0) {
      return '<td class="num" style="color:var(' + dim + ')">—</td>';
    }
    var s;
    if (fmt === "dec1") s = Number(v).toFixed(1);
    else if (fmt === "dec2") s = Number(v).toFixed(2);
    else if (fmt === "pct")  s = (Number(v) * 100).toFixed(1) + "%";
    else if (fmt === "pct0") {
      // nflverse snap_pct is already 0-100 OR 0-1 depending on version.
      // Normalize to 0-100 display.
      var n = Number(v);
      if (n > 0 && n <= 1) n = n * 100;
      s = n.toFixed(1) + "%";
    }
    else s = String(v);
    return '<td class="num">' + s + '</td>';
  }

  // Client-side season aggregator — lets us toggle UPS Season (NFL
  // regular season only, default) vs Full NFL Season (incl post)
  // without a second Worker round-trip. Operates over
  // bundle.nfl_weekly (unfiltered weeks) + bundle.nfl_snaps_by_week
  // for snap roll-ups.
  function upmAggregateNflSeasons(bundle, scope) {
    var weeks = Array.isArray(bundle.nfl_weekly) ? bundle.nfl_weekly : [];
    var snapBy = bundle.nfl_snaps_by_week || {};
    var isReg = function (w) {
      // UPS Season = NFL weeks 1-17 (Keith 2026-04-23: MFL's
      // regular-season scoring window caps at 17 for all eras).
      var wk = Number(w.week) || 0;
      return wk >= 1 && wk <= 17;
    };
    var fields = [
      "rush_att","rush_yds","rush_tds","rush_fumbles","rush_fumbles_lost",
      "targets","receptions","rec_yds","rec_tds",
      "pass_att","pass_cmp","pass_yds","pass_tds","pass_ints","pass_sacks",
      "def_tackles_ast","def_tfl","def_sacks","def_ff","def_fr","def_ints",
      "def_pass_def","def_tds",
      "fg_att","fg_made","fg_att_0_39","fg_made_0_39",
      "fg_att_40_49","fg_made_40_49","fg_att_50plus","fg_made_50plus",
      "xp_att","xp_made","punts","punt_yds","punt_inside20",
      "receiving_drops","receiving_broken_tackles",
      "rushing_broken_tackles","passing_drops",
      "rushing_yards_before_contact","rushing_yards_after_contact"
    ];
    var bySeason = {};
    for (var i = 0; i < weeks.length; i++) {
      var w = weeks[i];
      if (scope === "ups" && !isReg(w)) continue;
      var key = String(w.season);
      var tgt = bySeason[key];
      if (!tgt) {
        tgt = { season: Number(w.season), games: 0,
                _off_snaps: 0, _def_snaps: 0,
                _off_rate_sum: 0, _def_rate_sum: 0, _snap_weeks: 0 };
        for (var f = 0; f < fields.length; f++) tgt[fields[f]] = 0;
        tgt.def_tackles_solo = 0;
        bySeason[key] = tgt;
      }
      tgt.games += 1;
      for (var f2 = 0; f2 < fields.length; f2++) {
        var k = fields[f2];
        tgt[k] += (Number(w[k]) || 0);
      }
      // Tkl = solo only (Keith 2026-04-22)
      tgt.def_tackles_solo += (Number(w.def_tackles_solo) || 0);
      var snap = snapBy[w.season + "-" + w.week];
      if (snap) {
        tgt._off_snaps += Number(snap.off_snaps) || 0;
        tgt._def_snaps += Number(snap.def_snaps) || 0;
        tgt._off_rate_sum += Number(snap.off_snap_pct) || 0;
        tgt._def_rate_sum += Number(snap.def_snap_pct) || 0;
        tgt._snap_weeks += 1;
      }
    }
    var out = [];
    for (var sKey in bySeason) {
      var r = bySeason[sKey];
      r.def_tackles_total = r.def_tackles_solo;
      r.off_snaps_total = r._off_snaps || null;
      r.def_snaps_total = r._def_snaps || null;
      r.off_snap_rate = r._snap_weeks ? r._off_rate_sum / r._snap_weeks : null;
      r.def_snap_rate = r._snap_weeks ? r._def_rate_sum / r._snap_weeks : null;
      out.push(r);
    }
    out.sort(function (a, b) { return b.season - a.season; });
    return out;
  }

  function upmRawStatsHtml(bundle) {
    // Use client-side aggregator — respects UPS / Full scope toggle.
    var scope;
    try { scope = sessionStorage.getItem("upm.stats.scope") || "ups"; } catch (e) { scope = "ups"; }
    var totals = upmAggregateNflSeasons(bundle, scope);
    var crosswalk = bundle.crosswalk || null;
    if (!crosswalk || !crosswalk.gsis_id) {
      return '<p style="color:var(--rwb-text-dim); font-size:12px; padding:10px;">'
        + 'No NFL crosswalk for this player yet. Run '
        + '<code>pipelines/etl/scripts/build_player_id_crosswalk.py</code>.</p>';
    }
    if (!totals.length) {
      return '<p style="color:var(--rwb-text-dim); font-size:12px; padding:10px;">'
        + 'NFL raw stats not yet loaded for <code>' + crosswalk.gsis_id + '</code>. '
        + 'Run the nflverse fetchers + '
        + '<code>load_local_to_d1.py --only nflweekly,nflsnaps,nflredzone</code>.</p>';
    }
    var pg = upmDetectPosGroup(bundle);
    var tmpl = UPM_RAW_TEMPLATES[pg] || UPM_RAW_TEMPLATES.skill;
    var thRow = '<th>Yr</th>' + tmpl.cols.map(function (c) {
      var t = c.title ? ' title="' + c.title.replace(/"/g, "&quot;") + '"' : "";
      return '<th class="num"' + t + '>' + c.label + '</th>';
    }).join("");
    var bodyRows = totals.map(function (r) {
      var tds = '<td>' + r.season + '</td>';
      for (var i = 0; i < tmpl.cols.length; i++) {
        var c = tmpl.cols[i];
        var v = c.compute ? c.compute(r) : r[c.key];
        tds += upmFormatCell(v, c.format || "int", "--rwb-text-dim");
      }
      return '<tr>' + tds + '</tr>';
    }).join("");
    var confNote = (crosswalk.confidence && crosswalk.confidence !== "exact")
      ? '<div style="color:var(--rwb-accent); font-size:11px; margin-top:4px;">Crosswalk confidence: '
        + crosswalk.confidence + (crosswalk.match_score ? " (" + Number(crosswalk.match_score).toFixed(2) + ")" : "")
        + ' — review recommended.</div>'
      : "";
    // Note: Routes / YPRR will read "—" until load_pfr_advstats fetcher
    // populates routes_run in nfl_player_weekly.
    return ''
      + '<div style="display:flex; gap:6px; margin-bottom:8px;">'
      + '<button type="button" class="rwb-chip" data-raw-scope="ups"  aria-pressed="' + (scope === "ups" ? "true" : "false") + '" title="NFL regular season only (weeks 1-17 pre-2021, 1-18 from 2021+). Default view — matches PFR season totals.">UPS Season</button>'
      + '<button type="button" class="rwb-chip" data-raw-scope="full" aria-pressed="' + (scope === "full" ? "true" : "false") + '" title="Include NFL playoff weeks (18-22). Use this when comparing to PFR game logs that include postseason.">Full Season</button>'
      + '</div>'
      + '<div style="font-size:11px; color:var(--rwb-text-dim); margin-bottom:6px;">'
      + 'Template: <strong>' + tmpl.label + '</strong>. ' + (scope === "full" ? "Full NFL Season (incl. playoffs)." : "UPS Season (NFL regular season).") + ' Real NFL on-field counts + derived rates.</div>'
      + '<table class="upm-stats-table"><thead><tr>' + thRow + '</tr></thead>'
      + '<tbody>' + bodyRows + '</tbody></table>'
      + confNote;
  }

  function upmAdvancedStatsHtml(bundle) {
    return ''
      + '<div style="padding:10px; color:var(--rwb-text-dim); font-size:12px;">'
      + '<strong>Advanced Stats — TBD.</strong> Derived metrics — weighted opportunity '
      + '(a 1-yd carry &gt; a 50-yd carry), expected fantasy points (xFP), '
      + 'fantasy points over expected (FPOE), WOPR, ADOT, snap share — will '
      + 'land here. See <code>docs/nfl_advanced_stats_plan.md</code> §"Future enhancements".'
      + '</div>';
  }

  function upmStatsWrappedHtml(bundle) {
    return ''
      + '<div class="upm-stats-view-switch" style="display:flex; gap:6px; margin-bottom:10px; flex-wrap:wrap;">'
      + '<button type="button" class="rwb-chip" data-stats-view="scoring"  aria-pressed="true">Scoring (MFL)</button>'
      + '<button type="button" class="rwb-chip" data-stats-view="raw"      aria-pressed="false">Raw Stats</button>'
      + '<button type="button" class="rwb-chip" data-stats-view="advanced" aria-pressed="false">Advanced</button>'
      + '</div>'
      + '<div data-stats-body="scoring">'  + upmStatsHtml(bundle) + '</div>'
      + '<div data-stats-body="raw" hidden>'      + upmRawStatsHtml(bundle) + '</div>'
      + '<div data-stats-body="advanced" hidden>' + upmAdvancedStatsHtml(bundle) + '</div>';
  }

  function upmWireStatsToggle(root) {
    var pref;
    try {
      var v = sessionStorage.getItem("upm.stats.view");
      // Legacy two-way values → new three-way taxonomy.
      if (v === "basic") pref = "scoring";
      else if (v === "advanced") pref = "raw";
      else pref = v || "scoring";
    } catch (e) { pref = "scoring"; }
    var buttons = root.querySelectorAll("[data-stats-view]");
    var bodies = root.querySelectorAll("[data-stats-body]");
    buttons.forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.statsView === pref ? "true" : "false"); });
    bodies.forEach(function (d) {
      if (d.dataset.statsBody === pref) d.removeAttribute("hidden");
      else d.setAttribute("hidden", "");
    });
    buttons.forEach(function (b) {
      b.addEventListener("click", function () {
        var v = b.dataset.statsView;
        try { sessionStorage.setItem("upm.stats.view", v); } catch (e) {}
        buttons.forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        bodies.forEach(function (d) {
          if (d.dataset.statsBody === v) d.removeAttribute("hidden");
          else d.setAttribute("hidden", "");
        });
      });
    });
    // Wire UPS Season / Full Season scope toggle inside the Raw view.
    // Clicking re-renders the Raw panel (client-side aggregator reads
    // the current sessionStorage value).
    function wireScopeButtons() {
      var scopeBtns = root.querySelectorAll("[data-raw-scope]");
      if (!scopeBtns.length) return;
      scopeBtns.forEach(function (b) {
        b.addEventListener("click", function () {
          try { sessionStorage.setItem("upm.stats.scope", b.dataset.rawScope); } catch (e) {}
          var rawBody = root.querySelector("[data-stats-body='raw']");
          if (rawBody && typeof upmRawStatsHtml === "function" && upmLastBundleRef) {
            rawBody.innerHTML = upmRawStatsHtml(upmLastBundleRef);
            wireScopeButtons();  // re-bind after re-render
          }
        });
      });
    }
    wireScopeButtons();
  }
  // Keep last rendered bundle so the scope toggle can re-render the
  // Raw Stats panel without re-fetching.
  var upmLastBundleRef = null;

  function upmStatsHtml(bundle) {
    // Columns (per Keith 2026-04-22, rev2):
    //   Yr | G | MFL Starts | Pts | Pts Rk | PPG | PPG Rk |
    //   Elite% | Plus% | Dud% | APW | APW Rk | APW/G | APW/G Rk
    //
    // APW = "Adjusted All-Play Wins" = win_chunks × positional leverage β.
    // The intuitive read: how many All-Play wins this player would be
    // responsible for if every other lineup slot turned in median output.
    // Previously labeled "WC·β" — renamed for clarity.
    var career = Array.isArray(bundle.career_summary) ? bundle.career_summary : [];
    var leverage = bundle.leverage_coefs || {};
    if (!career.length) {
      return '<p style="color:var(--rwb-text-dim); font-size:12px; padding:10px;">No career data for this player.</p>';
    }
    var rows = career.slice(0, 20);
    var tot = { g: 0, starts: 0, pts: 0, wcn: 0, ep_den: 0, dud_num: 0, el_num: 0, pl_num: 0 };
    rows.forEach(function (c) {
      tot.g += c.games_played || 0;
      tot.starts += c.mfl_starts || 0;
      tot.pts += c.season_points || 0;
      var wcβ = leverage[c.pos_group] || 0;
      tot.wcn += (c.win_chunks || 0) * wcβ;
      if (c.ep_pct != null) { tot.ep_den += c.games_played; }
      if (c.dud_pct != null) tot.dud_num += c.dud_pct * c.games_played;
      if (c.elite_pct != null) tot.el_num += c.elite_pct * c.games_played;
      if (c.plus_pct != null) tot.pl_num += c.plus_pct * c.games_played;
    });
    var careerPPG = tot.g ? tot.pts / tot.g : 0;
    var careerEl = tot.ep_den ? tot.el_num / tot.ep_den : 0;
    var careerPl = tot.ep_den ? tot.pl_num / tot.ep_den : 0;
    var careerDud = tot.ep_den ? tot.dud_num / tot.ep_den : 0;

    function fmtRank(r) { return (r == null || r <= 0) ? "—" : "#" + r; }

    var rowsHtml = rows.map(function (c) {
      var wcβ = leverage[c.pos_group] || 0;
      var apw = (c.win_chunks || 0) * wcβ;
      var games = Math.max(1, c.games_played || 0);
      var apwPerG = apw / games;
      return '<tr>'
        + '<td>' + c.season + '</td>'
        + '<td class="num">' + (c.games_played || 0) + '</td>'
        + '<td class="num">' + (c.mfl_starts || 0) + '</td>'
        + '<td class="num">' + (c.season_points != null ? c.season_points.toFixed(0) : "—") + '</td>'
        + '<td class="num" style="color:var(--rwb-text-dim)">' + fmtRank(c.pos_rank) + '</td>'
        + '<td class="num">' + (c.avg_ppg != null ? c.avg_ppg.toFixed(1) : "—") + '</td>'
        + '<td class="num" style="color:var(--rwb-text-dim)">' + fmtRank(c.pos_ppg_rank) + '</td>'
        + '<td class="num">' + (c.elite_pct != null ? c.elite_pct.toFixed(0) + "%" : "—") + '</td>'
        + '<td class="num">' + (c.plus_pct != null ? c.plus_pct.toFixed(0) + "%" : "—") + '</td>'
        + '<td class="num">' + (c.dud_pct != null ? c.dud_pct.toFixed(0) + "%" : "—") + '</td>'
        + '<td class="num"><strong>' + apw.toFixed(1) + '</strong></td>'
        + '<td class="num" style="color:var(--rwb-text-dim)">' + fmtRank(c.wc_pos_rank) + '</td>'
        + '<td class="num">' + apwPerG.toFixed(2) + '</td>'
        + '<td class="num" style="color:var(--rwb-text-dim)">' + fmtRank(c.wc_per_game_pos_rank) + '</td>'
        + '</tr>';
    }).join("");

    return ''
      + '<div class="upm-window-controls">'
      + '<label>Window <select data-upm-window-select>'
      + '<option value="season">Current season</option>'
      + '<option value="4">Last 4 weeks</option>'
      + '<option value="6">Last 6 weeks</option>'
      + '<option value="8">Last 8 weeks</option>'
      + '</select></label>'
      + '<span style="font-size:11px; color:var(--rwb-text-dim)">Summary reflects the selected window.</span>'
      + '</div>'
      + '<div data-upm-window-summary class="upm-window-summary" hidden></div>'
      + '<table class="upm-stats-table"><thead><tr>'
      + '<th>Yr</th>'
      + '<th class="num" title="MFL scored weeks: weeks MFL posted a score for this player, 0.0 included. Not NFL games played.">MFL Wks</th>'
      + '<th class="num" title="Weeks in an MFL starting lineup">MFL Starts</th>'
      + '<th class="num">Pts</th>'
      + '<th class="num" title="Positional rank by total points that season">Pts Rk</th>'
      + '<th class="num" title="Points per MFL scored week, the same average MFL reports">PPG</th>'
      + '<th class="num" title="Positional rank by PPG that season">PPG Rk</th>'
      + '<th class="num">Elite%</th>'
      + '<th class="num">Plus%</th>'
      + '<th class="num">Dud%</th>'
      + '<th class="num" title="Adjusted All-Play Wins: how many All-Play wins this player would be responsible for if every other lineup slot turned in median output. win_chunks × positional leverage β.">APW</th>'
      + '<th class="num" title="Positional rank by APW that season">APW Rk</th>'
      + '<th class="num" title="APW divided by MFL scored weeks. Note: the APW/Wk Rk beside it is ranked on STARTED weeks only (player_season_wc_rank), so the two can disagree.">APW/Wk</th>'
      + '<th class="num" title="Positional rank by APW per started week that season">APW/Wk Rk</th>'
      + '</tr></thead><tbody>' + rowsHtml
      + '<tr style="border-top:2px solid var(--rwb-border-strong); font-weight:700;">'
      + '<td>Career</td>'
      + '<td class="num">' + tot.g + '</td>'
      + '<td class="num">' + tot.starts + '</td>'
      + '<td class="num">' + tot.pts.toFixed(0) + '</td>'
      + '<td class="num" style="color:var(--rwb-text-dim)">—</td>'
      + '<td class="num">' + careerPPG.toFixed(1) + '</td>'
      + '<td class="num" style="color:var(--rwb-text-dim)">—</td>'
      + '<td class="num">' + careerEl.toFixed(0) + '%</td>'
      + '<td class="num">' + careerPl.toFixed(0) + '%</td>'
      + '<td class="num">' + careerDud.toFixed(0) + '%</td>'
      + '<td class="num">' + tot.wcn.toFixed(1) + '</td>'
      + '<td class="num" style="color:var(--rwb-text-dim)">—</td>'
      + '<td class="num">' + (tot.g ? (tot.wcn / tot.g).toFixed(2) : "—") + '</td>'
      + '<td class="num" style="color:var(--rwb-text-dim)">—</td>'
      + '</tr></tbody></table>';
  }

  // Per-pos-group Game Log templates — Raw Stats per week (Keith
  // 2026-04-23). Mirrors the Stats-tab Raw Stats templates but at
  // weekly granularity, with Week / Team / Opp leading instead of Yr /
  // G / Snaps-total. Snap count + snap% look up nfl_snaps_by_week at
  // render time.
  var UPM_GAMELOG_RAW_TEMPLATES = {
    idp: {
      label: "IDP",
      cols: [
        { label: "Tkl",   key: "def_tackles_solo" },
        { label: "Ast",   key: "def_tackles_ast" },
        { label: "TFL",   key: "def_tfl" },
        { label: "FF",    key: "def_ff" },
        { label: "FR",    key: "def_fr" },
        { label: "Sk",    key: "def_sacks", format: "dec1" },
        { label: "PD",    key: "def_pass_def" },
        { label: "Int",   key: "def_ints" },
        { label: "DefTD", key: "def_tds" }
      ],
      snap: "def"
    },
    qb: {
      label: "QB",
      cols: [
        { label: "RuAtt", key: "rush_att" },
        { label: "RuYd",  key: "rush_yds" },
        { label: "RuTD",  key: "rush_tds" },
        { label: "Fum",   key: "rush_fumbles" },
        { label: "FumL",  key: "rush_fumbles_lost" },
        { label: "Att",   key: "pass_att" },
        { label: "Cmp",   key: "pass_cmp" },
        { label: "Cmp%",  compute: function (r) { return r.pass_att ? r.pass_cmp / r.pass_att : null; }, format: "pct" },
        { label: "PaYd",  key: "pass_yds" },
        { label: "PaTD",  key: "pass_tds" },
        { label: "Int",   key: "pass_ints" },
        { label: "Drops", key: "passing_drops", title: "Receiver drops on this QB's throws (PFR, 2018+)" }
      ],
      snap: "off"
    },
    skill: {
      label: "RB / WR / TE",
      cols: [
        { label: "Tgt",   key: "targets" },
        { label: "Rec",   key: "receptions" },
        { label: "RecYd", key: "rec_yds" },
        { label: "RecTD", key: "rec_tds" },
        { label: "Y/T",   compute: function (r) { return r.targets ? r.rec_yds / r.targets : null; }, format: "dec2" },
        { label: "Drops", key: "receiving_drops",          title: "Dropped passes (PFR, 2018+)" },
        { label: "BrTkl", compute: function (r) { return (r.receiving_broken_tackles || 0) + (r.rushing_broken_tackles || 0); },
                          title: "Broken tackles combined — receiving + rushing (PFR, 2018+)" },
        { label: "RuAtt", key: "rush_att" },
        { label: "RuYd",  key: "rush_yds" },
        { label: "YBC/A", compute: function (r) { return r.rush_att ? (r.rushing_yards_before_contact || 0) / r.rush_att : null; }, format: "dec2",
                          title: "Rushing yards before contact per attempt (PFR, 2018+)" },
        { label: "YAC/A", compute: function (r) { return r.rush_att ? (r.rushing_yards_after_contact || 0) / r.rush_att : null; }, format: "dec2",
                          title: "Rushing yards after contact per attempt (PFR, 2018+)" },
        { label: "RuTD",  key: "rush_tds" },
        { label: "Fum",   key: "rush_fumbles" },
        { label: "FumL",  key: "rush_fumbles_lost" }
      ],
      snap: "off"
    },
    kicker: {
      label: "Kicker",
      cols: [
        { label: "XPM",     key: "xp_made" },
        { label: "XP Miss", compute: function (r) { return (r.xp_att || 0) - (r.xp_made || 0); } },
        { label: "FGM",     key: "fg_made" },
        { label: "FG Miss", compute: function (r) { return (r.fg_att || 0) - (r.fg_made || 0); } }
      ],
      snap: null
    },
    punter: {
      label: "Punter",
      cols: [
        { label: "Punts",   key: "punts" },
        { label: "PuntYd",  key: "punt_yds" },
        { label: "Net Avg", key: "punt_net_avg", format: "dec1" },
        { label: "I20",     key: "punt_inside20" }
      ],
      snap: null
    }
  };

  function upmGameLogHtml(bundle) {
    var by = bundle.weekly_by_season || {};
    var nflBy = bundle.nfl_weekly_by_season || {};
    var seasons = Object.keys(by).length
      ? Object.keys(by).sort(function (a, b) { return b - a; })
      : Object.keys(nflBy).sort(function (a, b) { return b - a; });
    if (!seasons.length) {
      return '<p style="color:var(--rwb-text-dim); font-size:12px; padding:10px;">No weekly data for this player.</p>';
    }
    return ''
      + '<div class="upm-stats-view-switch" style="display:flex; gap:6px; margin-bottom:10px;">'
      + '<button type="button" class="rwb-chip" data-gamelog-view="scoring" aria-pressed="true">Scoring (MFL)</button>'
      + '<button type="button" class="rwb-chip" data-gamelog-view="raw"     aria-pressed="false">Raw Stats (NFL)</button>'
      + '</div>'
      + '<label style="font-size:11px; color:var(--rwb-text-dim); display:inline-block; margin-bottom:8px;">'
      + 'Season <select data-upm-gamelog-season>'
      + seasons.map(function (s) { return '<option value="' + s + '">' + s + '</option>'; }).join("")
      + '</select></label>'
      + '<div data-upm-gamelog-body></div>';
  }

  function upmWireGameLog(root, bundle) {
    var sel = root.querySelector("[data-upm-gamelog-season]");
    var body = root.querySelector("[data-upm-gamelog-body]");
    if (!sel || !body) return;

    // Scoring (MFL) view — original per-week scoring log.
    function renderScoring(seasonVal) {
      var weeks = (bundle.weekly_by_season || {})[seasonVal] || [];
      if (!weeks.length) { body.innerHTML = '<p style="color:var(--rwb-text-dim); font-size:12px;">No MFL weekly data for ' + seasonVal + '.</p>'; return; }
      var sorted = weeks.slice().sort(function (a, b) { return a.week - b.week; });
      var starts = sorted.filter(function (w) { return w.status === "starter"; }).length;
      var elite = sorted.filter(function (w) { return w.week_tier === "Elite"; }).length;
      var plus = sorted.filter(function (w) { return w.week_tier === "Plus"; }).length;
      var dud = sorted.filter(function (w) { return w.week_tier === "Dud"; }).length;
      var pts = sorted.reduce(function (s, w) { return s + (w.score || 0); }, 0);
      body.innerHTML = ''
        + '<div style="color:var(--rwb-text-dim); font-size:11px; margin-bottom:6px;">'
        + sorted.length + ' games · ' + starts + ' MFL starts · ' + pts.toFixed(1) + ' pts'
        + ' · Elite ' + elite + ' · Plus ' + plus + ' · Dud ' + dud
        + '</div>'
        + '<table class="upm-game-log-table"><thead><tr>'
        + '<th class="num">Wk</th><th class="num">Pts</th><th class="num">z</th>'
        + '<th>Tier</th><th>MFL</th><th>Team</th><th class="num">Pos Rk</th>'
        + '</tr></thead><tbody>'
        + sorted.map(function (w) {
            var playoffTag = w.is_reg === 0 ? ' <span style="color:var(--rwb-accent); font-size:10px; font-weight:700;" title="Playoffs — tier classifications use regular-season baselines only">P</span>' : '';
            var rowStyle = w.is_reg === 0 ? ' style="background:rgba(255,158,77,0.06);"' : '';
            return '<tr' + rowStyle + '>'
              + '<td class="num">' + w.week + playoffTag + '</td>'
              + '<td class="num">' + (w.score != null ? w.score.toFixed(1) : "—") + '</td>'
              + '<td class="num">' + (w.z_score != null ? (w.z_score > 0 ? "+" : "") + w.z_score.toFixed(2) : "—") + '</td>'
              + '<td>' + (w.week_tier ? '<span class="upm-tier ' + w.week_tier + '">' + w.week_tier + '</span>' : "—") + '</td>'
              + '<td>' + upmEsc(w.status || "") + '</td>'
              + '<td>' + upmEsc(w.roster_franchise_name || "") + '</td>'
              + '<td class="num">' + (w.pos_rank || "—") + '</td>'
              + '</tr>';
          }).join("")
        + '</tbody></table>';
    }

    // Raw Stats (NFL) view — per-week NFL box score, per-pos-group.
    function renderRaw(seasonVal) {
      var weeks = (bundle.nfl_weekly_by_season || {})[seasonVal] || [];
      if (!weeks.length) { body.innerHTML = '<p style="color:var(--rwb-text-dim); font-size:12px;">No NFL weekly data for ' + seasonVal + '.</p>'; return; }
      var sorted = weeks.slice().sort(function (a, b) { return a.week - b.week; });
      var pg = upmDetectPosGroup(bundle);
      var tmpl = UPM_GAMELOG_RAW_TEMPLATES[pg] || UPM_GAMELOG_RAW_TEMPLATES.skill;
      var snapBy = bundle.nfl_snaps_by_week || {};

      // Build thead: Wk · Team · Opp · [snap cols if template needs them] · <stat cols>
      var header = '<th class="num">Wk</th><th>Team</th><th>Opp</th>';
      if (tmpl.snap) {
        header += '<th class="num">Snaps</th><th class="num">Snap%</th>';
      }
      header += tmpl.cols.map(function (c) {
        var t = c.title ? ' title="' + c.title.replace(/"/g, "&quot;") + '"' : "";
        return '<th class="num"' + t + '>' + c.label + '</th>';
      }).join("");

      var bodyRows = sorted.map(function (w) {
        var snapKey = String(w.season) + "-" + String(w.week);
        var snapRow = snapBy[snapKey] || {};
        var snapCount = tmpl.snap === "def" ? snapRow.def_snaps : tmpl.snap === "off" ? snapRow.off_snaps : null;
        var snapPct   = tmpl.snap === "def" ? snapRow.def_snap_pct : tmpl.snap === "off" ? snapRow.off_snap_pct : null;

        var cells = '<td class="num">' + w.week + '</td>'
          + '<td>' + upmEsc(w.team || "") + '</td>'
          + '<td>' + upmEsc(w.opponent || "") + '</td>';
        if (tmpl.snap) {
          cells += upmFormatCell(snapCount, "int", "--rwb-text-dim");
          cells += upmFormatCell(snapPct, "pct0", "--rwb-text-dim");
        }
        for (var i = 0; i < tmpl.cols.length; i++) {
          var c = tmpl.cols[i];
          var v = c.compute ? c.compute(w) : w[c.key];
          cells += upmFormatCell(v, c.format || "int", "--rwb-text-dim");
        }
        return '<tr>' + cells + '</tr>';
      }).join("");

      body.innerHTML = ''
        + '<div style="color:var(--rwb-text-dim); font-size:11px; margin-bottom:6px;">'
        + 'Template: <strong>' + tmpl.label + '</strong>. ' + sorted.length + ' games · NFL weekly box score via nflverse.'
        + '</div>'
        + '<table class="upm-game-log-table"><thead><tr>' + header + '</tr></thead><tbody>'
        + bodyRows + '</tbody></table>';
    }

    // Toggle wiring (shares sessionStorage key so Stats-tab and
    // Game-Log preferences don't have to track separately, but uses
    // a different key so the views can diverge if user chooses).
    function currentView() {
      try { return sessionStorage.getItem("upm.gamelog.view") || "scoring"; } catch (e) { return "scoring"; }
    }
    function applyView() {
      var v = currentView();
      var buttons = root.querySelectorAll("[data-gamelog-view]");
      buttons.forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.gamelogView === v ? "true" : "false"); });
      if (v === "raw") { renderRaw(sel.value); } else { renderScoring(sel.value); }
    }
    root.querySelectorAll("[data-gamelog-view]").forEach(function (b) {
      b.addEventListener("click", function () {
        try { sessionStorage.setItem("upm.gamelog.view", b.dataset.gamelogView); } catch (e) {}
        applyView();
      });
    });
    sel.addEventListener("change", applyView);
    applyView();
  }

  function upmWireWindow(root, bundle) {
    var sel = root.querySelector("[data-upm-window-select]");
    var summary = root.querySelector("[data-upm-window-summary]");
    if (!sel || !summary) return;
    var all = Array.isArray(bundle.weekly) ? bundle.weekly : [];
    if (!all.length) { summary.setAttribute("hidden", ""); return; }
    function render(windowVal) {
      var seasonMax = Math.max.apply(null, all.map(function (w) { return w.season || 0; }));
      var win;
      if (windowVal === "season") {
        win = all.filter(function (w) { return w.season === seasonMax; });
      } else {
        var n = parseInt(windowVal, 10);
        win = all.slice().sort(function (a, b) { return (b.season - a.season) || (b.week - a.week); }).slice(0, n);
      }
      if (!win.length) { summary.setAttribute("hidden", ""); return; }
      var tot = win.length;
      var pts = win.reduce(function (s, w) { return s + (w.score || 0); }, 0);
      var elite = win.filter(function (w) { return w.week_tier === "Elite"; }).length;
      var plus = win.filter(function (w) { return w.week_tier === "Plus"; }).length;
      var dud = win.filter(function (w) { return w.week_tier === "Dud"; }).length;
      var zSum = win.reduce(function (s, w) { return s + (w.z_score || 0); }, 0);
      var meanZ = tot ? zSum / tot : 0;
      var ppg = tot ? pts / tot : 0;
      summary.removeAttribute("hidden");
      summary.innerHTML = ''
        + '<div><span class="lbl">Games</span><div class="val">' + tot + '</div></div>'
        + '<div><span class="lbl">PPG</span><div class="val">' + ppg.toFixed(1) + '</div></div>'
        + '<div><span class="lbl">Elite%</span><div class="val">' + (elite / tot * 100).toFixed(0) + '%</div></div>'
        + '<div><span class="lbl">Plus%</span><div class="val">' + (plus / tot * 100).toFixed(0) + '%</div></div>'
        + '<div><span class="lbl">Dud%</span><div class="val">' + (dud / tot * 100).toFixed(0) + '%</div></div>'
        + '<div><span class="lbl">Mean z</span><div class="val">' + (meanZ >= 0 ? "+" : "") + meanZ.toFixed(2) + '</div></div>';
    }
    sel.addEventListener("change", function (e) { render(e.target.value); });
    render("season");
  }

  function upmNewsHtml(bundle) {
    var items = [];
    var inj = bundle.injury || {};
    var add = bundle.last_add || {};
    var trades = Array.isArray(bundle.trade_history) ? bundle.trade_history : [];
    if (inj.status) {
      items.push('<div class="rwb-modal-note"><strong>Injury · ' + upmEsc(inj.status) + '</strong><br>'
        + '<span style="color:var(--rwb-text-dim); font-size:11px;">' + upmEsc(inj.details || "No additional details from MFL.") + '</span></div>');
    }
    if (add && add.datetime_et) {
      items.push('<div class="rwb-modal-note"><strong>Last Acquired</strong><br>'
        + '<span style="color:var(--rwb-text-dim); font-size:11px;">' + upmEsc(add.datetime_et.slice(0, 10)) + ' · ' + upmEsc(add.method || "") + (add.salary ? ' · $' + Number(add.salary).toLocaleString() : '') + ' by ' + upmEsc(add.franchise_name || "") + '</span></div>');
    }
    if (trades.length) {
      var rows = trades.slice(0, 10).map(function (t) {
        return '<div style="font-size:11px; color:var(--rwb-text-dim); padding:3px 0;">'
          + upmEsc((t.datetime_et || "").slice(0, 10)) + ' · ' + upmEsc(t.franchise_name || "") + ' ' + upmEsc(t.asset_role || "")
          + (t.comments ? ' — "' + upmEsc(String(t.comments).slice(0, 80)) + '"' : '')
          + '</div>';
      }).join("");
      items.push('<div class="rwb-modal-note"><strong>Recent Trades (' + trades.length + ')</strong>' + rows + '</div>');
    }
    var body = items.length ? items.join("") : '<p style="color:var(--rwb-text-dim); font-size:12px; padding:10px;">No recent news.</p>';
    return body + '<p style="color:var(--rwb-text-dim); font-size:11px; font-style:italic; margin-top:8px;">Richer player-news feed (RotoWire / ESPN) coming in v2.</p>';
  }

  function rosterGroupHtml(team, group, rosterGroupSummaryMap) {
    var rows = [];
    var teamGroupSummary = rosterGroupSummaryMap &&
      rosterGroupSummaryMap[pad4(team && team.id)] &&
      rosterGroupSummaryMap[pad4(team && team.id)][safeStr(group && group.key).toUpperCase()]
      ? rosterGroupSummaryMap[pad4(team && team.id)][safeStr(group && group.key).toUpperCase()]
      : {
          count: (group && group.players && group.players.length) || 0,
          salaryTotal: 0,
          salaryRank: 0,
          leagueTeams: state.teams.length
        };
    for (var j = 0; j < group.players.length; j += 1) {
      var p = group.players[j];
      var tags = [];
      if (p.isTaxi) {
        var used = safeInt(p.taxiCallupsUsed, 0);
        var pending = safeInt(p.taxiCallupsPending, 0);
        var max = safeInt(p.taxiCallupsMax, 3) || 3;
        // Canon §B2: 3 call-ups across the player's taxi-eligibility window.
        // Always show the counter on taxi players so owners can see their
        // remaining budget at a glance (Keith 2026-05-18). Pending shown
        // separately so click-through actions are visible pre-NFL-lock.
        var taxiLabel = "Taxi · " + used + "/" + max;
        if (pending > 0) taxiLabel += " + " + pending + " pending";
        tags.push('<span class="rwb-tag is-taxi">' + escapeHtml(taxiLabel) + '</span>');
      } else if (p.taxiPermanentPromotion) {
        // Player was permanently promoted off taxi (4th call-up) — surface
        // a single-shot indicator so owners know the cap-free-cut window
        // is gone for this player.
        tags.push('<span class="rwb-tag is-taxi-perm">Promoted</span>');
      }
      // (Was: "Taxi-Elig · N/3" chip for active-roster rookies. Removed
      // 2026-05-19 — the worker's taxi_callups_used field is unreliable
      // for the rule-transition cohort (Devin Neal, Kyle Williams,
      // others promoted before 2026-05-08 + missed by PR #246 backfill).
      // The chip was misleading owners into thinking they had unused
      // call-ups when in reality the players are grandfathered permanent.
      // The worker's taxi_status now decides that cohort (a prior season
      // ended active = permanent), so the chip could return on it.)
      if (p.isIr) tags.push('<span class="rwb-tag is-ir">IR</span>');
      // "MFL has not said" — a fresh waiver/FCFS award carries a salary and
      // nothing else. Contract length, years left, AAV, TCV, guarantee and cap
      // penalty are all unknowable for such a row, so they read "pending"
      // instead of a number computed from an empty string, and the pill says
      // PENDING instead of asserting a type. See contractUnknownForPlayer.
      var unknownContract = contractUnknownForPlayer(p);
      var contractLength = unknownContract ? 0 : contractLengthForPlayer(p);
      var totalContractValue = unknownContract ? 0 : totalContractValueForPlayer(p);
      var contractGuarantee = unknownContract ? 0 : guaranteedContractValueForPlayer(p);
      var capPenalty = unknownContract ? 0 : capPenaltyAmountForPlayer(p);
      var contractTypeText = unknownContract ? "Pending" : (safeStr(p.type) || "-");
      var pendingText = "pending";
      var pendingCellHtml =
        '<span class="rwb-pending-cell" title="MFL has not recorded a contract for this player yet — only the salary. Nothing here is known until the 1-year WW contract is stamped.">' + pendingText + '</span>';

      rows.push(
        '<tr class="rwb-player-row' + (p.isTaxi ? ' rwb-player-row-taxi' : '') + (p.isIr ? ' rwb-player-row-ir' : '') + '" data-player-id="' + escapeHtml(p.id) + '">' +
          '<td>' +
            '<div class="rwb-player-name-wrap">' +
              '<div class="rwb-player-line">' +
                '<span class="rwb-pos-pill">' + escapeHtml(safeStr(p.positionGroup)) + '</span>' +
                '<button type="button" class="rwb-player-open rwb-player-open-stack" data-action="open-player-modal" data-player-id="' + escapeHtml(p.id) + '" data-franchise-id="' + escapeHtml(p.fid) + '">' +
                  '<span class="rwb-player-name">' + escapeHtml(p.name) + '</span>' +
                  '<span class="rwb-type-pill ' + (unknownContract ? "is-pending" : typeTone(p.type, p.special)) + ' rwb-player-contract-pill">' + escapeHtml(contractTypeText) + '</span>' +
                '</button>' +
                newsSlotHtml(p.id, p.fid) +
                tags.join("") +
                '<button type="button" class="rwb-row-more" data-action="row-more" aria-expanded="false">More</button>' +
              '</div>' +
              '<dl class="rwb-mobile-details">' +
                '<div><dt>Contract Length</dt><dd>' + (unknownContract ? pendingText : escapeHtml(contractLength > 0 ? String(contractLength) : "—")) + '</dd></div>' +
                '<div><dt>Years Left</dt><dd>' + (unknownContract ? pendingText : escapeHtml(String(p.years))) + '</dd></div>' +
                '<div><dt>Salary</dt><dd>' + escapeHtml(taxiAwareSalaryText(p, p.salary, p.positionSalaryRank)) + '</dd></div>' +
                '<div><dt>AAV</dt><dd>' + (unknownContract ? pendingText : escapeHtml(taxiAwareSalaryText(p, p.aav, p.positionAavRank))) + '</dd></div>' +
                '<div><dt>TCV</dt><dd>' + (unknownContract ? pendingText : escapeHtml(taxiAwareAmountText(p, totalContractValue))) + '</dd></div>' +
                '<div><dt>Orig GTD</dt><dd>' + (unknownContract ? pendingText : escapeHtml(compactContractAmountAllowZero(contractGuarantee))) + '</dd></div>' +
                '<div><dt>Cap Pen</dt><dd>' + (unknownContract ? pendingText : escapeHtml(capPenaltyCellText(capPenalty))) + '</dd></div>' +
              '</dl>' +
            '</div>' +
          '</td>' +
          '<td class="rwb-cell-num">' + (unknownContract ? pendingCellHtml : escapeHtml(contractLength > 0 ? String(contractLength) : "—")) + '</td>' +
          '<td class="rwb-cell-num">' + (unknownContract ? pendingCellHtml : escapeHtml(String(p.years))) + '</td>' +
          // Salary IS known on a pending row — MFL writes it on the award.
          '<td class="rwb-cell-num">' + taxiAwareSalaryHtml(p, p.salary, p.positionSalaryRank) + '</td>' +
          '<td class="rwb-cell-num">' + (unknownContract ? pendingCellHtml : taxiAwareSalaryHtml(p, p.aav, p.positionAavRank)) + '</td>' +
          '<td class="rwb-cell-num">' + (unknownContract ? pendingCellHtml : escapeHtml(taxiAwareAmountText(p, totalContractValue))) + '</td>' +
          '<td class="rwb-cell-num">' + (unknownContract ? pendingCellHtml : escapeHtml(compactContractAmountAllowZero(contractGuarantee))) + '</td>' +
          '<td class="rwb-cell-num">' + (unknownContract ? pendingCellHtml : (Number.isFinite(capPenalty) ? escapeHtml(capPenaltyCellText(capPenalty))
            : '<span class="rwb-pending-cell" title="The worker could not price this drop yet — it is not $0.">under review</span>')) + '</td>' +
        '</tr>'
      );
    }

    return (
      '<details class="rwb-group" open>' +
        '<summary>' +
          '<span class="rwb-group-copy">' +
            '<span class="rwb-group-title">' + escapeHtml(group.label) + '</span>' +
            '<span class="rwb-group-meta-row">' +
              '<span class="rwb-group-meta-pill"><span class="rwb-group-meta-label">Allocated</span><span class="rwb-group-meta-value">' + escapeHtml(compactContractAmountAllowZero(teamGroupSummary.salaryTotal)) + '</span></span>' +
              '<span class="rwb-group-meta-pill"><span class="rwb-group-meta-label">League Rank</span><span class="rwb-group-meta-value">' + escapeHtml((teamGroupSummary.salaryRank > 0 ? formatRank(teamGroupSummary.salaryRank) : "—") + (teamGroupSummary.leagueTeams > 0 ? ("/" + String(teamGroupSummary.leagueTeams)) : "")) + '</span></span>' +
            '</span>' +
          '</span>' +
          '<span class="rwb-group-count-card"><span class="rwb-group-count-label">Players</span><span class="rwb-group-count-value">' + escapeHtml(String(group.players.length)) + '</span></span>' +
        '</summary>' +
        '<div class="rwb-table-wrap">' +
          '<table class="rwb-table rwb-roster-table" aria-label="' + escapeHtml(team.name + " " + group.label + " roster") + '">' +
            '<thead>' +
              '<tr>' +
                sortableHeader("roster", "name", "Player") +
                sortableHeader("roster", "contract_length", "Contract Length", "rwb-th-num") +
                sortableHeader("roster", "years", "Years Left", "rwb-th-num") +
                sortableHeader("roster", "salary", "Salary", "rwb-th-num") +
                sortableHeader("roster", "aav", "AAV", "rwb-th-num") +
                sortableHeader("roster", "tcv", "TCV", "rwb-th-num") +
                sortableHeader("roster", "guarantee", "Orig GTD", "rwb-th-num") +
                sortableHeader("roster", "penalty", "Cap Pen", "rwb-th-num") +
              '</tr>' +
            '</thead>' +
            '<tbody>' + rows.join("") + '</tbody>' +
          '</table>' +
        '</div>' +
      '</details>'
    );
  }

  function contractBodyHtml(team, filteredPlayers) {
    var base = currentYearInt();
    var years = [String(base), String(base + 1), String(base + 2)];
    var rows = [];
    var planSummary = summarizeTeamPlan(team, filteredPlayers);
    var salaryAdj = safeInt(team.summary.salaryAdjustmentTotal, 0);

    var sorted = sortPlayersForPlan(filteredPlayers);
    var nonTaxiRows = [];
    var taxiRows = [];

    // Pre-compute drop-mode for the current season so each player row
    // doesn't recompute it. Off-season today (May) is pre_auction;
    // post-Aug 1 of the current cap year is in_season.
    var capPlanSeason = currentYearInt();
    var capPlanNow = new Date();
    var capPlanDropMode = dropMode(capPlanSeason, capPlanNow);

    for (var i = 0; i < sorted.length; i += 1) {
      var p = sorted[i];
      var proj = [displayedSalaryForPlan(p, 0), displayedSalaryForPlan(p, 1), displayedSalaryForPlan(p, 2)];
      // "MFL has not said" — see contractUnknownForPlayer. Every contract-shape
      // column is genuinely unknown for such a row, so it reads "pending"
      // rather than a number derived from an empty string, and the pill says
      // PENDING rather than asserting a contract type MFL never gave.
      var unknownContract = contractUnknownForPlayer(p);
      var aav = unknownContract ? 0 : safeInt(p.aav, 0);
      var tcv = unknownContract ? 0 : totalContractValueForPlayer(p);
      var contractTypeText = unknownContract ? "Pending" : (safeStr(p.type) || "-");
      var pendingCellHtml =
        '<span class="rwb-pending-cell" title="MFL has not recorded a contract for this player yet — only the salary. Nothing here is known until the 1-year WW contract is stamped.">pending</span>';
      var extensionOptions = playerExtensionOptions(p);
      // Drop preview: when active, override the year columns to show
      // the post-drop state (penalty in red, all other years $0).
      var dropPreviewing = dropPreviewActive(p);
      var dropPenaltyAmount = 0;
      var dropPenaltyColIdx = -1; // index into proj[] that gets the penalty cell
      if (dropPreviewing) {
        var est = dropPenaltyEstimate(p);
        dropPenaltyAmount = est && est.unpriced ? NaN : Math.max(0, safeInt(est && est.amount, 0));   // NaN = under review
        dropPenaltyColIdx = capPlanDropMode === "pre_auction" ? 0 : 1;
        // Override all three year cells: zero everything, then drop
        // the penalty into the correct slot.
        proj = [0, 0, 0];
        proj[dropPenaltyColIdx] = dropPenaltyAmount;
      }
      var previewControlsHtml =
          '<div class="rwb-contract-toggle-row">' +
            (extensionOptions.length
              ? '<button type="button" class="rwb-contract-toggle' + (extensionPreviewYears(p) === 1 ? ' is-active' : '') + '" data-action="contract-preview" data-years="1" data-player-id="' + escapeHtml(p.id) + '" data-franchise-id="' + escapeHtml(p.fid) + '"' + (extensionOptions.length < 1 ? ' disabled' : '') + '>1Y</button>' +
                '<button type="button" class="rwb-contract-toggle' + (extensionPreviewYears(p) === 2 ? ' is-active' : '') + '" data-action="contract-preview" data-years="2" data-player-id="' + escapeHtml(p.id) + '" data-franchise-id="' + escapeHtml(p.fid) + '"' + (extensionOptions.length < 2 ? ' disabled' : '') + '>2Y</button>'
              : '') +
            '<button type="button" class="rwb-contract-toggle rwb-contract-toggle-drop' + (dropPreviewing ? ' is-active' : '') + '" data-action="drop-preview" data-player-id="' + escapeHtml(p.id) + '" data-franchise-id="' + escapeHtml(p.fid) + '" title="Preview cap impact if this player is dropped (' + (capPlanDropMode === "pre_auction" ? "pre-auction: penalty hits current year" : "in-season: penalty hits next year") + ')">Drop</button>' +
          '</div>';

      var rowHtml =
        '<tr class="rwb-player-row' + (p.isTaxi ? ' rwb-player-row-taxi' : '') + (p.isIr ? ' rwb-player-row-ir' : '') + (extensionPreviewYears(p) ? ' is-projected' : '') + '">' +
          '<td>' +
            '<div class="rwb-player-name-wrap">' +
              '<div class="rwb-player-line">' +
                '<button type="button" class="rwb-player-open rwb-player-open-stack" data-action="open-player-modal" data-player-id="' + escapeHtml(p.id) + '" data-franchise-id="' + escapeHtml(p.fid) + '">' +
                  '<span class="rwb-player-name">' + escapeHtml(p.name) + '</span>' +
                  '<span class="rwb-type-pill ' + (unknownContract ? "is-pending" : typeTone(p.type, p.special)) + ' rwb-player-contract-pill">' + escapeHtml(contractTypeText) + '</span>' +
                '</button>' +
                newsSlotHtml(p.id, p.fid) +
                (p.isTaxi ? '<span class="rwb-tag is-taxi">Taxi</span>' : '') +
                (p.isIr ? '<span class="rwb-tag is-ir">IR</span>' : '') +
              '</div>' +
            '</div>' +
          '</td>' +
          '<td class="rwb-cell-num">' + escapeHtml(safeStr(p.positionGroup)) + '</td>' +
          '<td class="rwb-cell-num' + (tcv === 0 && !unknownContract ? ' rwb-money-zero' : '') + '">' + (unknownContract ? pendingCellHtml : escapeHtml(tcv > 0 ? money(tcv) : "—")) + '</td>' +
          '<td class="rwb-cell-num' + (aav === 0 && !unknownContract ? ' rwb-money-zero' : '') + '">' + (unknownContract ? pendingCellHtml : escapeHtml(aav > 0 ? money(aav) : "—")) + '</td>' +
          '<td class="rwb-cell-num">' + escapeHtml(projectedExpiryLabel(p)) + '</td>' +
          '<td class="rwb-cell-num' + (proj[0] === 0 ? ' rwb-money-zero' : '') + (dropPreviewing && dropPenaltyColIdx === 0 ? ' rwb-money-penalty' : '') + '">' + escapeHtml(Number.isFinite(proj[0]) ? money(proj[0]) : "Under review") + '</td>' +
          '<td class="rwb-cell-num' + (proj[1] === 0 ? ' rwb-money-zero' : '') + (dropPreviewing && dropPenaltyColIdx === 1 ? ' rwb-money-penalty' : '') + '">' + escapeHtml(Number.isFinite(proj[1]) ? money(proj[1]) : "Under review") + '</td>' +
          '<td class="rwb-cell-num' + (proj[2] === 0 ? ' rwb-money-zero' : '') + '">' + escapeHtml(money(proj[2])) + '</td>' +
          '<td>' +
            previewControlsHtml +
          '</td>' +
        '</tr>';
      if (p.isTaxi) taxiRows.push(rowHtml);
      else nonTaxiRows.push(rowHtml);
    }

    if (!nonTaxiRows.length && !taxiRows.length) {
      return '<div class="rwb-empty">No players match the current filters for this team.</div>';
    }

    rows = nonTaxiRows.slice();
    if (taxiRows.length) {
      if (rows.length) {
        rows.push('<tr class="rwb-table-section-row"><td colspan="9"><span class="rwb-table-section-label">Taxi Squad</span></td></tr>');
      }
      rows = rows.concat(taxiRows);
    }

    return (
      '<div class="rwb-table-wrap">' +
          '<table class="rwb-table rwb-contract-table" aria-label="' + escapeHtml(team.name + " plan view") + '">' +
          '<thead>' +
            '<tr>' +
              sortableHeader("contract", "player", "Player") +
              sortableHeader("contract", "position", "Pos") +
              sortableHeader("contract", "tcv", "TCV") +
              sortableHeader("contract", "aav", "AAV") +
              sortableHeader("contract", "expires", "Expires") +
              sortableHeader("contract", "year0", years[0]) +
              sortableHeader("contract", "year1", years[1]) +
              sortableHeader("contract", "year2", years[2]) +
              '<th>Preview</th>' +
            '</tr>' +
          '</thead>' +
          '<tbody>' + rows.join("") + '</tbody>' +
          '<tfoot>' +
            '<tr class="rwb-summary-row rwb-summary-row-primary">' +
              '<th>Non-Taxi</th>' +
              '<th>—</th>' +
              '<th>—</th>' +
              '<th>—</th>' +
              '<th>' + escapeHtml(String(planSummary.nonTaxiPlayersUnderContract)) + ' players</th>' +
              '<th class="rwb-cell-num">' + escapeHtml(money(planSummary.nonTaxiTotals[0])) + '</th>' +
              '<th class="rwb-cell-num">' + escapeHtml(money(planSummary.nonTaxiTotals[1])) + '</th>' +
              '<th class="rwb-cell-num">' + escapeHtml(money(planSummary.nonTaxiTotals[2])) + '</th>' +
              '<th>Salary shown. Cap summary above applies adjustments.</th>' +
            '</tr>' +
            '<tr class="rwb-summary-row rwb-summary-row-taxi">' +
              '<th>Taxi</th>' +
              '<th>—</th>' +
              '<th>—</th>' +
              '<th>—</th>' +
              '<th>' + escapeHtml(String(planSummary.taxiPlayersShown)) + ' players</th>' +
              '<th class="rwb-cell-num">' + escapeHtml(money(planSummary.taxiTotals[0])) + '</th>' +
              '<th class="rwb-cell-num">' + escapeHtml(money(planSummary.taxiTotals[1])) + '</th>' +
              '<th class="rwb-cell-num">' + escapeHtml(money(planSummary.taxiTotals[2])) + '</th>' +
              '<th>Salary shown, excluded from cap totals</th>' +
            '</tr>' +
            (salaryAdj !== 0
              ? '<tr class="rwb-summary-row rwb-summary-row-adjustment">' +
                  '<th>Salary Adj.</th>' +
                  '<th>—</th>' +
                  '<th>—</th>' +
                  '<th>—</th>' +
                  '<th>Current season</th>' +
                  '<th class="rwb-cell-num">' + escapeHtml(money(salaryAdj)) + '</th>' +
                  '<th class="rwb-cell-num">' + escapeHtml(money(0)) + '</th>' +
                  '<th class="rwb-cell-num">' + escapeHtml(money(0)) + '</th>' +
                  '<th>Applied to cap total</th>' +
                '</tr>'
              : '') +
          '</tfoot>' +
        '</table>' +
      '</div>'
    );
  }

  function filteredPlayersForTeam(team) {
    var players = (team && team.players) || [];
    var filtered = [];
    for (var i = 0; i < players.length; i += 1) {
      if (matchesFilters(players[i])) filtered.push(players[i]);
    }
    return filtered;
  }

  function defaultSelectedTeamId() {
    var viewerTeamId = pad4(state.viewerFranchiseId || (state.ctx && state.ctx.franchiseId));
    if (viewerTeamId && findTeamById(viewerTeamId)) return viewerTeamId;
    return pad4(state.teams[0] && state.teams[0].id);
  }

  function ensureSelectedTeamId() {
    var selected = normalizedSelectedTeamId();
    if (capPlanSummaryViewActive()) {
      if (selected === ALL_TEAMS_VALUE) return selected;
      state.selectedTeamId = ALL_TEAMS_VALUE;
      return state.selectedTeamId;
    }
    if (selected === ALL_TEAMS_VALUE) return selected;
    if (selected && findTeamById(selected)) return selected;
    state.selectedTeamId = defaultSelectedTeamId();
    return state.selectedTeamId;
  }

  function scopedTeamsForDisplay() {
    var selected = ensureSelectedTeamId();
    if (!selected || selected === ALL_TEAMS_VALUE) return state.teams.slice();
    var team = findTeamById(selected);
    return team ? [team] : state.teams.slice(0, 1);
  }

  function byeWeekForPlayer(player) {
    var week = safeInt(player && player.bye, 0);
    if (week <= 0 || week > MAX_SCORE_WEEKS) return 0;
    return week;
  }

  function collectByeWeeksFromPlayers(players) {
    var seen = Object.create(null);
    var weeks = [];
    var list = Array.isArray(players) ? players : [];
    for (var i = 0; i < list.length; i += 1) {
      var week = byeWeekForPlayer(list[i]);
      if (!week || seen[week]) continue;
      seen[week] = true;
      weeks.push(String(week));
    }
    weeks.sort(function (a, b) { return safeInt(a, 0) - safeInt(b, 0); });
    return weeks;
  }

  function leagueByeWeeks() {
    var players = [];
    for (var i = 0; i < state.teams.length; i += 1) {
      var teamPlayers = (state.teams[i] && state.teams[i].players) || [];
      for (var j = 0; j < teamPlayers.length; j += 1) players.push(teamPlayers[j]);
    }
    var weeks = collectByeWeeksFromPlayers(players);
    if (weeks.length) return weeks;
    var fallback = [];
    for (var week = 5; week <= 14; week += 1) fallback.push(String(week));
    return fallback;
  }

  function latestCompletedSeasonForByeView() {
    var seasons = rosterPointSeasonPoolDescending();
    return seasons.length ? safeStr(seasons[0]) : "";
  }

  function latestAvailablePpgRankHistoryForPlayer(player) {
    var seasons = rosterPointSeasonPoolDescending();
    for (var i = 0; i < seasons.length; i += 1) {
      var row = playerYearlyHistoryRow(player, seasons[i]);
      if (row && safeInt(row[4], 0) > 0) {
        return {
          season: safeStr(seasons[i]),
          rank: safeInt(row[4], 0)
        };
      }
    }
    return { season: "", rank: 0 };
  }

  function byeImpactWeightForRank(rank) {
    var value = safeInt(rank, 0);
    if (value <= 0) return 1;
    if (value <= 3) return 6;
    if (value <= 8) return 5;
    if (value <= 16) return 4;
    if (value <= 24) return 3;
    if (value <= 36) return 2;
    return 1;
  }

  function byeImpactProfileForPlayer(player) {
    var history = latestAvailablePpgRankHistoryForPlayer(player);
    return {
      season: safeStr(history.season),
      rank: safeInt(history.rank, 0),
      weight: byeImpactWeightForRank(history.rank)
    };
  }

  function byePlayerShortName(player) {
    var name = safeStr(player && player.name);
    if (!name) return "";
    if (name.indexOf(",") !== -1) return safeStr(name.split(",")[0]);
    var parts = name.split(/\s+/);
    return safeStr(parts[parts.length - 1] || name);
  }

  function sortByePlayers(players) {
    var list = Array.isArray(players) ? players.slice() : [];
    list.sort(function (a, b) {
      var aProfile = byeImpactProfileForPlayer(a);
      var bProfile = byeImpactProfileForPlayer(b);
      var weightDelta = safeInt(bProfile.weight, 0) - safeInt(aProfile.weight, 0);
      if (weightDelta !== 0) return weightDelta;
      var rankDelta = safeInt(aProfile.rank || 999999, 999999) - safeInt(bProfile.rank || 999999, 999999);
      if (rankDelta !== 0) return rankDelta;
      return compareText(a && a.name, b && b.name);
    });
    return list;
  }

  function byeImpactScoreForPlayers(players) {
    var total = 0;
    var list = Array.isArray(players) ? players : [];
    for (var i = 0; i < list.length; i += 1) {
      total += safeInt(byeImpactProfileForPlayer(list[i]).weight, 0);
    }
    return total;
  }

  function byeCellPlayersHtml(players) {
    var list = sortByePlayers(players);
    if (!list.length) return "";
    var tags = [];
    for (var i = 0; i < list.length && i < 2; i += 1) {
      tags.push('<span class="rwb-bye-player-chip">' + escapeHtml(byePlayerShortName(list[i])) + '</span>');
    }
    if (list.length > 2) {
      tags.push('<span class="rwb-bye-player-chip is-more">+' + escapeHtml(String(list.length - 2)) + '</span>');
    }
    return '<div class="rwb-bye-player-list">' + tags.join("") + '</div>';
  }

  function byeTooltipText(week, players) {
    var list = sortByePlayers(players);
    if (!list.length) return "Week " + safeStr(week) + ": no filtered players on bye";
    var names = [];
    for (var i = 0; i < list.length; i += 1) {
      var profile = byeImpactProfileForPlayer(list[i]);
      var rankText = profile.rank > 0
        ? (safeStr(profile.season) + " PPG rk #" + String(profile.rank))
        : "unranked";
      names.push(
        safeStr(list[i].name) +
        " (" + safeStr(list[i].positionGroup || list[i].position) +
        ", " + rankText +
        ", impact " + String(profile.weight) + ")"
      );
    }
    return "Week " + safeStr(week) + ": " + names.join(", ");
  }

  function byeCellTone(score) {
    var total = Math.max(0, safeInt(score, 0));
    if (total <= 0) return "is-empty";
    if (total >= 6) return "is-heavy";
    if (total >= 3) return "is-medium";
    return "is-light";
  }

  function byeImpactMatchesFilter(score, filterValue) {
    var filter = normByeImpactFilter(filterValue);
    if (!filter) return true;
    return byeCellTone(score) === ("is-" + filter);
  }

  function summarizeTeamByes(filteredPlayers, weeks) {
    var list = Array.isArray(filteredPlayers) ? filteredPlayers : [];
    var weekKeys = Array.isArray(weeks) ? weeks : [];
    var map = Object.create(null);
    var impactByWeek = Object.create(null);
    var peakImpact = 0;
    var peakWeeks = [];
    var withBye = 0;
    var noBye = 0;
    var totalImpact = 0;
    var weekSeen = Object.create(null);

    for (var i = 0; i < weekKeys.length; i += 1) {
      map[safeStr(weekKeys[i])] = [];
      weekSeen[safeStr(weekKeys[i])] = true;
    }

    for (var p = 0; p < list.length; p += 1) {
      var player = list[p];
      var week = String(byeWeekForPlayer(player));
      if (!safeInt(week, 0) || !weekSeen[week]) {
        noBye += 1;
        continue;
      }
      map[week].push(player);
      withBye += 1;
    }

    for (var x = 0; x < weekKeys.length; x += 1) {
      var key = safeStr(weekKeys[x]);
      map[key] = sortByePlayers(map[key] || []);
      var impact = byeImpactScoreForPlayers(map[key]);
      impactByWeek[key] = impact;
      totalImpact += impact;
      if (impact > peakImpact) {
        peakImpact = impact;
        peakWeeks = [key];
      } else if (impact > 0 && impact === peakImpact) {
        peakWeeks.push(key);
      }
    }

    return {
      byWeek: map,
      impactByWeek: impactByWeek,
      withBye: withBye,
      noBye: noBye,
      peakImpact: peakImpact,
      peakWeeks: peakWeeks,
      totalImpact: totalImpact
    };
  }

  function byePeakLabel(summary) {
    var data = summary || {};
    var weeks = Array.isArray(data.peakWeeks) ? data.peakWeeks : [];
    var impact = safeInt(data.peakImpact, 0);
    if (!impact || !weeks.length) return "—";
    return "W" + weeks.join("/W") + " · " + impact;
  }

  function byeSummaryHtml(teamViews) {
    var rows = [];
    var weeks = [];
    var leaguePlayers = [];
    var byeSeason = latestCompletedSeasonForByeView();
    var impactFilter = normByeImpactFilter(state.filterByeImpact);
    for (var i = 0; i < teamViews.length; i += 1) {
      var filteredPlayers = teamViews[i] && teamViews[i].filteredPlayers ? teamViews[i].filteredPlayers : [];
      for (var j = 0; j < filteredPlayers.length; j += 1) leaguePlayers.push(filteredPlayers[j]);
    }
    weeks = collectByeWeeksFromPlayers(leaguePlayers);
    if (!weeks.length) weeks = leagueByeWeeks();

    var leagueCounts = Object.create(null);
    for (var w = 0; w < weeks.length; w += 1) leagueCounts[safeStr(weeks[w])] = 0;
    var leagueNoBye = 0;

    for (var t = 0; t < teamViews.length; t += 1) {
      var row = teamViews[t] || {};
      var team = row.team || {};
      var filtered = row.filteredPlayers || [];
      var summary = summarizeTeamByes(filtered, weeks);
      var logo = safeStr(team.logo);
      var cells = [];
      var hasImpactMatch = !impactFilter;
      var visibleWithBye = 0;

      for (var c = 0; c < weeks.length; c += 1) {
        var weekKey = safeStr(weeks[c]);
        var players = summary.byWeek[weekKey] || [];
        var count = players.length;
        var impact = safeInt(summary.impactByWeek[weekKey], 0);
        var showCell = byeImpactMatchesFilter(impact, impactFilter);
        if (showCell && impact > 0) {
          hasImpactMatch = true;
          visibleWithBye += count;
          leagueCounts[weekKey] = safeInt(leagueCounts[weekKey], 0) + impact;
        }
        cells.push(
          '<td class="rwb-bye-week-col">' +
            '<div class="rwb-bye-cell ' + byeCellTone(showCell ? impact : 0) + '" title="' + escapeHtml(showCell ? byeTooltipText(weekKey, players) : ("Week " + weekKey + ": filtered by impact")) + '">' +
              '<span class="rwb-bye-cell-count">' + escapeHtml(showCell && impact > 0 ? String(impact) : "—") + '</span>' +
              '<span class="rwb-bye-cell-meta">' + escapeHtml(showCell ? (count > 0 ? (String(count) + (count === 1 ? " player" : " players")) : "clear") : "filtered") + '</span>' +
              (showCell ? byeCellPlayersHtml(players) : "") +
            '</div>' +
          '</td>'
        );
      }

      if (!hasImpactMatch) continue;

      var metaText = safeStr(impactFilter ? visibleWithBye : summary.withBye) + " players on bye";
      leagueNoBye += safeInt(summary.noBye, 0);
      rows.push(
        '<tr id="rwb-team-' + escapeHtml(team.id) + '">' +
          '<td>' +
            '<div class="rwb-franchise-cell">' +
              (logo
                ? '<img class="rwb-franchise-icon" src="' + escapeHtml(logo) + '" alt="' + escapeHtml(team.name) + ' logo">'
                : '<span class="rwb-franchise-icon rwb-franchise-icon-fallback">' + escapeHtml(team.fid) + '</span>') +
              '<div class="rwb-franchise-copy">' +
                '<div class="rwb-franchise-name">' + escapeHtml(team.name) + '</div>' +
                '<div class="rwb-franchise-meta">' + escapeHtml(metaText) + '</div>' +
              '</div>' +
            '</div>' +
          '</td>' +
          cells.join("") +
          '<td class="rwb-cell-num">' + escapeHtml(String(summary.noBye)) + '</td>' +
        '</tr>'
      );
    }

    var footerCells = [];
    for (var f = 0; f < weeks.length; f += 1) {
      var footerWeek = safeStr(weeks[f]);
      footerCells.push(
        '<th class="rwb-cell-num">' + escapeHtml(String(safeInt(leagueCounts[footerWeek], 0))) + '</th>'
      );
    }

    if (!rows.length) return "";

    return (
      '<article class="rwb-team-card rwb-bye-summary-card">' +
        '<div class="rwb-bye-summary-head">' +
          '<div>' +
            '<div class="rwb-bye-summary-title">Bye Week Heatmap</div>' +
            '<div class="rwb-bye-summary-sub">Each cell shows weighted bye impact using ' + escapeHtml(byeSeason ? (byeSeason + " PPG rank when available") : "latest completed-season PPG rank") + ', with the actual players listed in the cell.</div>' +
          '</div>' +
          '<div class="rwb-bye-summary-legend">' +
            '<span class="rwb-bye-legend-chip is-clear">0</span>' +
            '<span class="rwb-bye-legend-chip is-light">1-2</span>' +
            '<span class="rwb-bye-legend-chip is-medium">3-5</span>' +
            '<span class="rwb-bye-legend-chip is-heavy">6+</span>' +
          '</div>' +
        '</div>' +
        '<div class="rwb-table-wrap">' +
          '<table class="rwb-table rwb-bye-table" aria-label="Bye week heatmap">' +
            '<thead>' +
              '<tr>' +
                '<th>Franchise</th>' +
                weeks.map(function (week) { return '<th class="rwb-bye-week-col">W' + escapeHtml(week) + '</th>'; }).join("") +
                '<th>No Bye</th>' +
              '</tr>' +
            '</thead>' +
            '<tbody>' + rows.join("") + '</tbody>' +
            '<tfoot>' +
              '<tr class="rwb-summary-row rwb-summary-row-primary">' +
                '<th>League Total</th>' +
                footerCells.join("") +
                '<th class="rwb-cell-num">' + escapeHtml(String(leagueNoBye)) + '</th>' +
              '</tr>' +
            '</tfoot>' +
          '</table>' +
        '</div>' +
      '</article>'
    );
  }

  function capPlanSummaryHtml(teams) {
    var rows = [];
    var rowData = [];
    var leagueCapSpace = 0;
    var hasCapSpace = safeInt(state.salaryCapAmount, 0) > 0;
    var totals = {
      salary: 0,
      capSpace: 0,
      oneYearPlayers: 0,
      twoYearPlayers: 0,
      threeYearPlayers: 0,
      loadedContracts: 0,
      loadedContractsUnavailable: 0,
      cutPlayers: 0,
      tradedSalary: 0,
      other: 0,
      taxiPlayers: 0
    };
    var showOtherAdjustments = false;

    for (var i = 0; i < teams.length; i += 1) {
      var team = teams[i] || {};
      var planSummary = summarizeCapPlanTeam(team);
      totals.salary += planSummary.salary;
      totals.oneYearPlayers += planSummary.oneYearPlayers;
      totals.twoYearPlayers += planSummary.twoYearPlayers;
      totals.threeYearPlayers += planSummary.threeYearPlayers;
      totals.loadedContracts += planSummary.loadedContracts;
      totals.loadedContractsUnavailable += planSummary.loadedContractsUnavailable;
      totals.cutPlayers += safeInt(planSummary.salaryAdjustmentBreakdown.cutPlayers, 0);
      totals.tradedSalary += safeInt(planSummary.salaryAdjustmentBreakdown.tradedSalary, 0);
      totals.other += safeInt(planSummary.salaryAdjustmentBreakdown.other, 0);
      totals.taxiPlayers += planSummary.taxiPlayers;
      showOtherAdjustments = showOtherAdjustments || safeInt(planSummary.salaryAdjustmentBreakdown.other, 0) !== 0;
      if (planSummary.capSpaceAvailable != null) {
        leagueCapSpace += planSummary.capSpaceAvailable;
        totals.capSpace = leagueCapSpace;
      }
      rowData.push({
        team: team,
        planSummary: planSummary
      });
    }

    var franchiseSort = sortStateForView("franchise");
    var franchiseDir = sortDirMultiplier("franchise");
    rowData.sort(function (a, b) {
      var left = a.planSummary || {};
      var right = b.planSummary || {};
      var delta = 0;
      switch (franchiseSort.key) {
        case "salary":
          delta = safeInt(left.salary, 0) - safeInt(right.salary, 0);
          break;
        case "one_year":
          delta = safeInt(left.oneYearPlayers, 0) - safeInt(right.oneYearPlayers, 0);
          break;
        case "two_year":
          delta = safeInt(left.twoYearPlayers, 0) - safeInt(right.twoYearPlayers, 0);
          break;
        case "three_year":
          delta = safeInt(left.threeYearPlayers, 0) - safeInt(right.threeYearPlayers, 0);
          break;
        case "loaded":
          delta = safeInt(left.loadedContracts, 0) - safeInt(right.loadedContracts, 0);
          break;
        case "capspace":
          delta = safeInt(left.capSpaceAvailable, 0) - safeInt(right.capSpaceAvailable, 0);
          break;
        case "cut_players":
          delta = safeInt(left.salaryAdjustmentBreakdown.cutPlayers, 0) - safeInt(right.salaryAdjustmentBreakdown.cutPlayers, 0);
          break;
        case "traded_salary":
          delta = safeInt(left.salaryAdjustmentBreakdown.tradedSalary, 0) - safeInt(right.salaryAdjustmentBreakdown.tradedSalary, 0);
          break;
        case "other_adjustments":
          delta = safeInt(left.salaryAdjustmentBreakdown.other, 0) - safeInt(right.salaryAdjustmentBreakdown.other, 0);
          break;
        case "taxi":
          delta = safeInt(left.taxiPlayers, 0) - safeInt(right.taxiPlayers, 0);
          break;
        case "franchise":
        default:
          delta = compareText(a.team && a.team.name, b.team && b.team.name);
          break;
      }
      if (delta === 0) delta = compareText(a.team && a.team.name, b.team && b.team.name);
      return delta * franchiseDir;
    });

    for (var j = 0; j < rowData.length; j += 1) {
      var row = rowData[j];
      var teamRow = row.team || {};
      var planSummaryRow = row.planSummary || {};
      var logo = safeStr(teamRow.logo);
      rows.push(
        '<tr id="rwb-team-' + escapeHtml(teamRow.id) + '">' +
          '<td class="rwb-summary-team-col">' +
            '<div class="rwb-summary-team-cell" title="' + escapeHtml(teamRow.name) + '">' +
              (logo
                ? '<img class="rwb-franchise-icon" src="' + escapeHtml(logo) + '" alt="' + escapeHtml(teamRow.name) + ' logo">'
                : '<span class="rwb-franchise-icon rwb-franchise-icon-fallback">' + escapeHtml(teamRow.fid) + '</span>') +
              '<span class="rwb-visually-hidden">' + escapeHtml(teamRow.name) + '</span>' +
            '</div>' +
          '</td>' +
          '<td class="rwb-cell-num">' + escapeHtml(money(planSummaryRow.salary)) + '</td>' +
          '<td class="rwb-cell-num">' + escapeHtml(String(planSummaryRow.oneYearPlayers)) + '</td>' +
          '<td class="rwb-cell-num">' + escapeHtml(String(planSummaryRow.twoYearPlayers)) + '</td>' +
          '<td class="rwb-cell-num">' + escapeHtml(String(planSummaryRow.threeYearPlayers)) + '</td>' +
          '<td class="rwb-cell-num' + (planSummaryRow.loadedContractsUnavailable ? ' rwb-cell-unavailable' : '') + '" title="' + (planSummaryRow.loadedContractsUnavailable ? escapeHtml(planSummaryRow.loadedContractsUnavailable + " contract(s) could not be classified") : '') + '">' + escapeHtml(String(planSummaryRow.loadedContracts) + (planSummaryRow.loadedContractsUnavailable ? " (+" + planSummaryRow.loadedContractsUnavailable + "?)" : "")) + '</td>' +
          '<td class="rwb-cell-num">' + escapeHtml(money(planSummaryRow.salaryAdjustmentBreakdown.tradedSalary)) + '</td>' +
          '<td class="rwb-cell-num">' + escapeHtml(money(planSummaryRow.salaryAdjustmentBreakdown.cutPlayers)) + '</td>' +
          (showOtherAdjustments ? '<td class="rwb-cell-num">' + escapeHtml(money(planSummaryRow.salaryAdjustmentBreakdown.other)) + '</td>' : '') +
          '<td class="rwb-cell-num' + (planSummaryRow.capSpaceAvailable != null && planSummaryRow.capSpaceAvailable < 0 ? ' rwb-cap-space-negative' : '') + '">' + escapeHtml(planSummaryRow.capSpaceAvailable == null ? "—" : money(planSummaryRow.capSpaceAvailable)) + (planSummaryRow.capCharges ? '<div class="rwb-cap-adj-desc">Effective Cap Room</div>' + capSpaceLinesHtml(teamRow, planSummaryRow.mflCapSpace) : "") + '</td>' +
          '<td class="rwb-cell-num">' + escapeHtml(String(planSummaryRow.taxiPlayers)) + '</td>' +
        '</tr>'
      );
    }

    return (
      '<article class="rwb-team-card rwb-franchise-summary-card">' +
        '<div class="rwb-bye-summary-head rwb-cap-plan-summary-head">' +
          '<div>' +
            '<div class="rwb-bye-summary-title">Cap Plan Summary</div>' +
            '<div class="rwb-bye-summary-sub">Salary, remaining-year mix, loaded contracts, trade and cap adjustments, then cap space.</div>' +
          '</div>' +
        '</div>' +
        '<div class="rwb-table-wrap">' +
          '<table class="rwb-table rwb-franchise-table rwb-cap-plan-summary-table" aria-label="Cap plan summary">' +
            '<thead>' +
              '<tr>' +
                sortableHeader("franchise", "franchise", "Team") +
                sortableHeader("franchise", "salary", "Salary") +
                sortableHeader("franchise", "one_year", "1 Yr") +
                sortableHeader("franchise", "two_year", "2 Yr") +
                sortableHeader("franchise", "three_year", "3 Yr") +
                sortableHeader("franchise", "loaded", "Loaded") +
                sortableHeader("franchise", "traded_salary", "Trade Adj") +
                sortableHeader("franchise", "cut_players", "Cap Adj") +
                (showOtherAdjustments ? sortableHeader("franchise", "other_adjustments", "Other") : "") +
                sortableHeader("franchise", "capspace", "Cap Space") +
                sortableHeader("franchise", "taxi", "Taxi") +
              '</tr>' +
            '</thead>' +
            '<tbody>' + rows.join("") + '</tbody>' +
            '<tfoot>' +
              '<tr class="rwb-summary-row rwb-summary-row-primary">' +
                '<th>League</th>' +
                '<th class="rwb-cell-num">' + escapeHtml(money(totals.salary)) + '</th>' +
                '<th class="rwb-cell-num">' + escapeHtml(String(totals.oneYearPlayers)) + '</th>' +
                '<th class="rwb-cell-num">' + escapeHtml(String(totals.twoYearPlayers)) + '</th>' +
                '<th class="rwb-cell-num">' + escapeHtml(String(totals.threeYearPlayers)) + '</th>' +
                '<th class="rwb-cell-num" title="' + (totals.loadedContractsUnavailable ? escapeHtml(totals.loadedContractsUnavailable + " contract(s) league-wide could not be classified") : '') + '">' + escapeHtml(String(totals.loadedContracts) + (totals.loadedContractsUnavailable ? " (+" + totals.loadedContractsUnavailable + "?)" : "")) + '</th>' +
                '<th class="rwb-cell-num">' + escapeHtml(money(totals.tradedSalary)) + '</th>' +
                '<th class="rwb-cell-num">' + escapeHtml(money(totals.cutPlayers)) + '</th>' +
                (showOtherAdjustments ? '<th class="rwb-cell-num">' + escapeHtml(money(totals.other)) + '</th>' : '') +
                '<th class="rwb-cell-num">' + escapeHtml(hasCapSpace ? money(leagueCapSpace) : "—") + '</th>' +
                '<th class="rwb-cell-num">' + escapeHtml(String(totals.taxiPlayers)) + '</th>' +
              '</tr>' +
            '</tfoot>' +
          '</table>' +
        '</div>' +
      '</article>'
    );
  }

  function summarizeTeamPointsSelection(players) {
    var summary = {
      shown: (players || []).length,
      withData: 0,
      totalPoints: 0,
      totalStarts: 0,
      totalAppearances: 0
    };

    for (var i = 0; i < players.length; i += 1) {
      var playerSummary = summarizePointsSelection(players[i]);
      summary.totalPoints += safeNum(playerSummary.points, 0);
      summary.totalStarts += safeInt(playerSummary.starts, 0);
      summary.totalAppearances += safeInt(playerSummary.appearances, 0);
      if (playerSummary.hasData) summary.withData += 1;
    }

    return summary;
  }

  function pointsHistoryToggleKey(team, player) {
    return safeStr(team && team.id) + ":" + safeStr(player && player.id);
  }

  function pointsYearlyHistoryTableHtml(player) {
    var years = selectedHistoryYears();
    var eliteRanks = yearlyEliteRanksBySeason();
    var header = ['<th>Metric</th>'];
    var pointsRow = ['<tr><th>Points</th>'];
    var rankRow = ['<tr><th>Pos Rank</th>'];
    var ppgRow = ['<tr><th>PPG</th>'];
    var ppgRankRow = ['<tr><th>PPG Rank</th>'];
    var eliteWeeksRow = ['<tr><th>Elite Weeks</th>'];
    var eliteRankRow = ['<tr><th>Elite Pos Rk</th>'];
    var dudWeeksRow = ['<tr><th>Dud Weeks</th>'];

    for (var i = 0; i < years.length; i += 1) {
      var year = years[i];
      var row = playerYearlyHistoryRow(player, year);
      var seasonWeekSummary = seasonEliteWeekSummaryForPlayer(player, year);
      var eliteRank = eliteRanks[year] ? safeInt(eliteRanks[year][safeStr(player.id)], 0) : 0;
      header.push('<th>' + escapeHtml(year) + '</th>');
      if (!row) {
        pointsRow.push('<td class="rwb-points-history-missing">—</td>');
        rankRow.push('<td class="rwb-points-history-missing">—</td>');
        ppgRow.push('<td class="rwb-points-history-missing">—</td>');
        ppgRankRow.push('<td class="rwb-points-history-missing">—</td>');
      } else {
        pointsRow.push('<td class="rwb-cell-num">' + escapeHtml(formatPoints(row[0])) + '</td>');
        rankRow.push('<td class="rwb-cell-num">' + escapeHtml(formatRank(row[3])) + '</td>');
        ppgRow.push('<td class="rwb-cell-num">' + escapeHtml(formatPpg(row[2], row[1])) + '</td>');
        ppgRankRow.push('<td class="rwb-cell-num">' + escapeHtml(formatRank(row[4])) + '</td>');
      }
      eliteWeeksRow.push(
        safeInt(seasonWeekSummary.bucketWeeks, 0) > 0
          ? '<td class="rwb-cell-num rwb-points-history-cell">' + historyBadgeHtml(String(safeInt(seasonWeekSummary.eliteWeeks, 0)), safeInt(seasonWeekSummary.eliteWeeks, 0) > 0 ? "is-elite" : "is-neutral") + '</td>'
          : '<td class="rwb-points-history-missing">—</td>'
      );
      eliteRankRow.push(
        safeInt(seasonWeekSummary.bucketWeeks, 0) > 0 && eliteRank > 0
          ? '<td class="rwb-cell-num rwb-points-history-cell">' + historyBadgeHtml(formatRank(eliteRank), "is-neutral") + '</td>'
          : '<td class="rwb-points-history-missing">—</td>'
      );
      dudWeeksRow.push(
        safeInt(seasonWeekSummary.bucketWeeks, 0) > 0
          ? '<td class="rwb-cell-num rwb-points-history-cell">' + historyBadgeHtml(String(safeInt(seasonWeekSummary.dudWeeks, 0)), safeInt(seasonWeekSummary.dudWeeks, 0) > 0 ? "is-dud" : "is-neutral") + '</td>'
          : '<td class="rwb-points-history-missing">—</td>'
      );
    }

    pointsRow.push('</tr>');
    rankRow.push('</tr>');
    ppgRow.push('</tr>');
    ppgRankRow.push('</tr>');
    eliteWeeksRow.push('</tr>');
    eliteRankRow.push('</tr>');
    dudWeeksRow.push('</tr>');

    return (
      '<div class="rwb-points-history-wrap">' +
        '<table class="rwb-table rwb-points-history-table" aria-label="' + escapeHtml(player.name + ' yearly points history') + '">' +
          '<thead><tr>' + header.join("") + '</tr></thead>' +
          '<tbody>' + pointsRow.join("") + rankRow.join("") + ppgRow.join("") + ppgRankRow.join("") + eliteWeeksRow.join("") + eliteRankRow.join("") + dudWeeksRow.join("") + '</tbody>' +
        '</table>' +
      '</div>'
    );
  }

  function pointsWeeklyHistoryTableHtml(player) {
    var season = safeStr(state.pointsHistorySeason);
    var weeks = selectedHistoryWeeks();
    var header = ['<th>Metric</th>'];
    var pointsRow = ['<tr><th>Points</th>'];
    var rankRow = ['<tr><th>Pos Rank</th>'];
    var startedRow = ['<tr><th>Started</th>'];
    var tierRow = ['<tr><th>Tier</th>'];
    var posScoreRow = ['<tr><th>Pos Score</th>'];

    for (var i = 0; i < weeks.length; i += 1) {
      var week = weeks[i];
      var row = playerWeeklyHistoryRow(player, season, week);
      header.push('<th>' + escapeHtml(String(week)) + '</th>');
      if (!row) {
        pointsRow.push('<td class="rwb-points-history-missing">—</td>');
        rankRow.push('<td class="rwb-points-history-missing">—</td>');
        startedRow.push('<td class="rwb-points-history-missing">—</td>');
        tierRow.push('<td class="rwb-points-history-missing">—</td>');
        posScoreRow.push('<td class="rwb-points-history-missing">—</td>');
        continue;
      }
      var points = weeklyHistoryFieldValue(row, "points", 0);
      var rank = weeklyHistoryFieldValue(row, "pos_rank", 1);
      var started = weeklyHistoryFieldValue(row, "started", 2);
      var bucket = weeklyHistoryBucketLabel(row);
      var posScore = weeklyHistoryFieldValue(row, "pos_week_score", -1);
      pointsRow.push('<td class="rwb-cell-num">' + escapeHtml(formatPoints(points)) + '</td>');
      rankRow.push('<td class="rwb-cell-num">' + escapeHtml(formatRank(rank)) + '</td>');
      startedRow.push('<td class="rwb-cell-num rwb-points-history-cell">' + startedBadgeHtml(started) + '</td>');
      tierRow.push('<td class="rwb-cell-num rwb-points-history-cell">' + tierBadgeHtml(bucket) + '</td>');
      posScoreRow.push('<td class="rwb-cell-num rwb-points-history-cell">' + posScoreBadgeHtml(posScore) + '</td>');
    }

    pointsRow.push('</tr>');
    rankRow.push('</tr>');
    startedRow.push('</tr>');
    tierRow.push('</tr>');
    posScoreRow.push('</tr>');

    return (
      '<div class="rwb-points-history-wrap">' +
        '<table class="rwb-table rwb-points-history-table" aria-label="' + escapeHtml(player.name + ' weekly points history for ' + season) + '">' +
          '<thead><tr>' + header.join("") + '</tr></thead>' +
          '<tbody>' + pointsRow.join("") + rankRow.join("") + startedRow.join("") + tierRow.join("") + posScoreRow.join("") + '</tbody>' +
        '</table>' +
      '</div>'
    );
  }

  function pointsHistoryDetailHtml(team, player, summary) {
    return (
      '<div class="rwb-points-detail">' +
        '<div class="rwb-points-detail-head">' +
          '<div>' +
            '<div class="rwb-points-detail-title">' + escapeHtml(player.name) + '</div>' +
          '</div>' +
        '</div>' +
        (state.pointsHistoryMode === "weekly" ? pointsWeeklyHistoryTableHtml(player) : pointsYearlyHistoryTableHtml(player)) +
      '</div>'
    );
  }

  function pointsPlayerRowHtml(team, player) {
    var summary = summarizePointsSelection(player);
    var weeklyRanks = state.pointsHistoryMode === "weekly" ? weeklySummaryRanksByPlayer() : null;
    var toggleKey = pointsHistoryToggleKey(team, player);
    var expanded = !!state.pointsExpanded[toggleKey];
    var tags = [];
    if (player.isTaxi) tags.push('<span class="rwb-tag is-taxi">Taxi</span>');
    if (player.isIr) tags.push('<span class="rwb-tag is-ir">IR</span>');
    var pointsValue = summary.hasData ? formatPoints(summary.points) : "—";
    var ppgValue = summary.hasData ? formatPpg(summary.ppg, state.pointsHistoryMode === "weekly" ? summary.appearances : summary.games) : "—";
    var pointsCell = state.pointsHistoryMode === "weekly"
      ? pointsStatWithRankHtml(pointsValue, weeklyRanks && weeklyRanks.points ? weeklyRanks.points[safeStr(player.id)] : 0)
      : escapeHtml(pointsValue);
    var ppgCell = state.pointsHistoryMode === "weekly"
      ? pointsStatWithRankHtml(ppgValue, weeklyRanks && weeklyRanks.ppg ? weeklyRanks.ppg[safeStr(player.id)] : 0)
      : escapeHtml(ppgValue);
    var detailRow = expanded
      ? (
          '<tr class="rwb-points-detail-row">' +
            '<td colspan="7">' + pointsHistoryDetailHtml(team, player, summary) + '</td>' +
          '</tr>'
        )
      : "";

    return (
      '<tr class="rwb-player-row' + (player.isTaxi ? ' rwb-player-row-taxi' : '') + (player.isIr ? ' rwb-player-row-ir' : '') + '">' +
        '<td>' +
          '<div class="rwb-player-name-wrap">' +
            '<div class="rwb-player-line">' +
              '<button type="button" class="rwb-player-open" data-action="open-player-modal" data-player-id="' + escapeHtml(player.id) + '" data-franchise-id="' + escapeHtml(player.fid) + '"><span class="rwb-player-name">' + escapeHtml(player.name) + '</span></button>' +
              newsSlotHtml(player.id, player.fid) +
              tags.join("") +
            '</div>' +
            '<div class="rwb-points-player-sub">' + escapeHtml(player.position + " | " + (player.nflTeam || "-")) + '</div>' +
          '</div>' +
        '</td>' +
        '<td><span class="rwb-pos-pill">' + escapeHtml(safeStr(player.positionGroup)) + '</span></td>' +
        '<td class="rwb-cell-num">' + pointsCell + '</td>' +
        '<td class="rwb-cell-num">' + ppgCell + '</td>' +
        '<td class="rwb-cell-num">' + escapeHtml(state.pointsHistoryMode === "weekly" ? formatStartRatio(summary.starts, summary.appearances) : formatRank(summary.bestRank)) + '</td>' +
        '<td class="rwb-cell-num">' + escapeHtml(state.pointsHistoryMode === "weekly" ? (summary.hasData ? formatEliteNeutralDudSummary(summary.eliteWeeks, summary.neutralWeeks, summary.dudWeeks) : "—") : formatRank(summary.bestPpgRank)) + '</td>' +
        '<td><button type="button" class="rwb-row-action" data-action="points-toggle" data-franchise-id="' + escapeHtml(team.id) + '" data-player-id="' + escapeHtml(player.id) + '">' + (expanded ? "Hide" : "Details") + '</button></td>' +
      '</tr>' +
      detailRow
    );
  }

  function pointsTeamCardHtml(team, filteredPlayers) {
    var logo = safeStr(team.logo);
    var rows = [];
    var summary = summarizeTeamPointsSelection(filteredPlayers);
    var sortedPlayers = sortPlayersForPoints(filteredPlayers);

    for (var i = 0; i < sortedPlayers.length; i += 1) {
      rows.push(pointsPlayerRowHtml(team, sortedPlayers[i]));
    }

    return (
      '<article class="rwb-team-card rwb-points-team-card" id="rwb-team-' + escapeHtml(team.id) + '" data-team-id="' + escapeHtml(team.id) + '">' +
        '<header class="rwb-team-head rwb-points-team-head">' +
          '<div class="rwb-points-team-brand">' +
            (logo
              ? '<img class="rwb-franchise-icon" src="' + escapeHtml(logo) + '" alt="' + escapeHtml(team.name) + ' logo">'
              : '<span class="rwb-franchise-icon rwb-franchise-icon-fallback">' + escapeHtml(team.fid) + '</span>') +
            '<div class="rwb-points-team-copy">' +
              '<div class="rwb-points-team-name">' + escapeHtml(team.name) + '</div>' +
              '<div class="rwb-points-team-range">' + escapeHtml(currentPointsRangeLabel()) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="rwb-chip-row">' +
            '<span class="rwb-chip"><span class="rwb-chip-label">Shown</span><span class="rwb-chip-value">' + escapeHtml(String(summary.shown)) + '</span></span>' +
            '<span class="rwb-chip"><span class="rwb-chip-label">With Data</span><span class="rwb-chip-value">' + escapeHtml(String(summary.withData)) + '</span></span>' +
            (state.pointsHistoryMode === "weekly"
              ? '<span class="rwb-chip"><span class="rwb-chip-label">Starts</span><span class="rwb-chip-value">' + escapeHtml(formatStartRatio(summary.totalStarts, summary.totalAppearances)) + '</span></span>'
              : '') +
          '</div>' +
        '</header>' +
        '<div class="rwb-team-body">' +
          '<div class="rwb-table-wrap">' +
            '<table class="rwb-table rwb-points-table" aria-label="' + escapeHtml(team.name + ' points view') + '">' +
              '<thead>' +
                '<tr>' +
                  sortableHeader("points", "player", "Player") +
                  sortableHeader("points", "position", "Pos") +
                  sortableHeader("points", "points", "Pts") +
                  sortableHeader("points", "ppg", state.pointsHistoryMode === "weekly" ? "Avg" : "PPG") +
                  sortableHeader("points", state.pointsHistoryMode === "weekly" ? "starts" : "rank", state.pointsHistoryMode === "weekly" ? "Starts" : "Best Rk") +
                  sortableHeader("points", state.pointsHistoryMode === "weekly" ? "rank" : "ppg_rank", state.pointsHistoryMode === "weekly" ? "Elite / Neutral / Dud" : "Best PPG Rk") +
                  '<th>Details</th>' +
                '</tr>' +
              '</thead>' +
              '<tbody>' + rows.join("") + '</tbody>' +
            '</table>' +
          '</div>' +
        '</div>' +
      '</article>'
    );
  }

  function filteredTagRowsForTeam(team) {
    var fid = pad4(team && team.id);
    var out = [];
    var rows = currentTagPlanRows();
    for (var i = 0; i < rows.length; i += 1) {
      var row = rows[i] || {};
      if (pad4(row.franchise_id) !== fid) continue;
      if (!tagRowMatchesFilters(row)) continue;
      out.push(row);
    }
    return sortTagRows(out);
  }

  function countTagRowsForTeam(team) {
    var fid = pad4(team && team.id);
    var count = 0;
    var rows = currentTagPlanRows();
    for (var i = 0; i < rows.length; i += 1) {
      if (pad4(rows[i] && rows[i].franchise_id) === fid) count += 1;
    }
    return count;
  }

  function tagStatusChipHtml(team, side) {
    var activePlayer = activeTaggedPlayerForTeamSide(team, side);
    var label = tagSideLabel(side);
    if (!activePlayer) {
      return '<span class="rwb-chip"><span class="rwb-chip-label">' + escapeHtml(label) + ' Tag</span><span class="rwb-chip-value">Open</span></span>';
    }
    return '<span class="rwb-chip is-good" title="' + escapeHtml(activePlayer.name) + '"><span class="rwb-chip-label">' + escapeHtml(label) + ' Tag</span><span class="rwb-chip-value">' + escapeHtml(activePlayer.name) + '</span></span>';
  }

  // A contract he got after the plan was built. Same rule as worker/src/tag_eligibility.js, which checks again when a tag is sent.
  function hasNewContractSincePlan(team, row) {
    var pid = safeStr(row && row.player_id), p = ((team && team.players) || []).find(function (x) { return safeStr(x && x.id) === pid; });
    var years = safeInt(p && p.years, 0), type = safeStr(p && p.type), ext = /(^|-)ext\d?($|-)/i;
    if (!p || years < 1 || /tag/i.test(type)) return false;
    return years > 1 || safeInt(p.salary, 0) !== safeInt(row.salary, 0) || (ext.test(type) && !ext.test(safeStr(row.contract_status)));
  }

  function onAnotherTeam(team, row) {
    var pid = safeStr(row && row.player_id), has = function (t) { return ((t && t.players) || []).some(function (x) { return safeStr(x && x.id) === pid; }); };
    return !has(team) && (state.teams || []).some(function (t) { return safeStr(t && t.id) !== safeStr(team && team.id) && has(t); });
  }

  function tagPlanTeamCardHtml(team, rows) {
    var list = rows || [];
    var totalEligible = countTagRowsForTeam(team);
    var canManage = canManageTagForTeam(team && team.id);
    var bodyRows = [];

    for (var i = 0; i < list.length; i += 1) {
      var row = list[i] || {};
      var activeSidePlayer = activeTaggedPlayerForTeamSide(team, row.side);
      var activePid = safeStr(activeSidePlayer && activeSidePlayer.id).replace(/\D/g, "");
      var rowPid = safeStr(row.player_id).replace(/\D/g, "");
      var isActive = !!activePid && activePid === rowPid;
      var locked = !!activeSidePlayer && !isActive;
      var actionHtml = '<span class="rwb-row-action-placeholder">—</span>';
      if (canManage) {
        if (isActive) {
          actionHtml =
            '<button type="button" class="rwb-row-action" data-action="untag-player" data-player-id="' + escapeHtml(row.player_id) + '" data-franchise-id="' + escapeHtml(team.id) + '">Untag</button>';
        } else if (locked) {
          actionHtml =
            '<button type="button" class="rwb-row-action is-disabled" disabled title="' + escapeHtml(tagSideLabel(row.side) + ' tag already used by ' + safeStr(activeSidePlayer && activeSidePlayer.name)) + '">Locked</button>';
        } else if (onAnotherTeam(team, row)) {
          actionHtml = '<button type="button" class="rwb-row-action is-disabled" disabled title="He is on another team’s roster now, so this team can’t tag him.">Other team</button>';
        } else if (hasNewContractSincePlan(team, row)) {
          actionHtml = '<button type="button" class="rwb-row-action is-disabled" disabled title="He already has a contract for this season, so he can’t be tagged.">New contract</button>';
        } else {
          actionHtml =
            '<button type="button" class="rwb-row-action" data-action="tag-player" data-player-id="' + escapeHtml(row.player_id) + '" data-franchise-id="' + escapeHtml(team.id) + '">Tag</button>';
        }
      }

      bodyRows.push(
        '<tr class="' + (isActive ? 'rwb-tag-plan-row is-active' : 'rwb-tag-plan-row') + '">' +
          '<td>' +
            '<div class="rwb-player-name-wrap">' +
              '<div class="rwb-player-line">' +
                '<span class="rwb-pos-pill">' + escapeHtml(row.positional_grouping) + '</span>' +
                // Tagging tab — name is clickable like every other tab.
                // Opens the master player profile modal via the same
                // data-action="open-player-modal" hook other tabs use.
                '<button type="button" class="rwb-player-open" data-action="open-player-modal" data-player-id="' + escapeHtml(row.player_id) + '" data-franchise-id="' + escapeHtml(team.id) + '">' +
                  '<span class="rwb-player-name">' + escapeHtml(row.player_name) + '</span>' +
                '</button>' +
                newsSlotHtml(row.player_id, team.id) +
                (isActive ? '<span class="rwb-tag is-tagged">Tagged</span>' : '') +
              '</div>' +
              '<div class="rwb-points-player-sub">' + escapeHtml(tagPriorAavSubtext(row)) + '</div>' +
            '</div>' +
          '</td>' +
          '<td><span class="rwb-tag-side-pill is-' + escapeHtml(normalizeTagSideValue(row.side).toLowerCase()) + '">' + escapeHtml(tagSideLabel(row.side)) + '</span></td>' +
          '<td class="rwb-cell-num">' + escapeHtml(formatPoints(row.points_total)) + '</td>' +
          '<td class="rwb-cell-num">' + escapeHtml(formatRank(row.pos_rank)) + '</td>' +
          '<td class="rwb-cell-num">' + escapeHtml(safeInt(row.tag_tier, 0) > 0 ? ('Tier ' + String(safeInt(row.tag_tier, 0))) : '—') + '</td>' +
          '<td class="rwb-cell-num">' + escapeHtml(formatContractK(effectiveTagSalaryForRow(row))) + '</td>' +
          '<td class="rwb-tag-calc-cell">' + escapeHtml(effectiveTagFormulaForRow(row) || "—") + '</td>' +
          '<td class="rwb-cell-num">' + actionHtml + '</td>' +
        '</tr>'
      );
    }

    return (
      '<article class="rwb-team-card rwb-tag-plan-card" id="rwb-team-' + escapeHtml(team.id) + '" data-team-id="' + escapeHtml(team.id) + '">' +
        teamHeaderHtml(team, team.players || []) +
        '<div class="rwb-team-body">' +
          '<div class="rwb-tag-plan-summary">' +
            '<span class="rwb-chip"><span class="rwb-chip-label">Eligible</span><span class="rwb-chip-value">' + escapeHtml(String(list.length) + '/' + String(totalEligible)) + '</span></span>' +
            tagStatusChipHtml(team, "OFFENSE") +
            tagStatusChipHtml(team, "DEFENSE") +
          '</div>' +
          '<div class="rwb-table-wrap">' +
            '<table class="rwb-table rwb-tag-plan-table" aria-label="' + escapeHtml(team.name + ' tag plan') + '">' +
              '<thead>' +
                '<tr>' +
                  '<th>Player</th>' +
                  '<th>Side</th>' +
                  '<th>Prior Pts</th>' +
                  '<th>Pos Rk</th>' +
                  '<th>Tier</th>' +
                  '<th>Tag Cost</th>' +
                  '<th>Tag Calc</th>' +
                  '<th>Action</th>' +
                '</tr>' +
              '</thead>' +
              '<tbody>' + bodyRows.join("") + '</tbody>' +
            '</table>' +
          '</div>' +
        '</div>' +
      '</article>'
    );
  }

  function currentTagCalcBreakdown() {
    var selectedSeason = tagDisplaySeason();
    var liveSeason = safeStr(state.tagData && state.tagData.cycleSeason);
    if (selectedSeason && liveSeason && selectedSeason !== liveSeason) {
      return projectedTagCalcBreakdown(selectedSeason);
    }
    return state.tagData && state.tagData.calcBreakdown && typeof state.tagData.calcBreakdown === "object"
      ? state.tagData.calcBreakdown
      : {};
  }

  function tagBreakdownUsesProjectedSeason() {
    var selectedSeason = tagDisplaySeason();
    var liveSeason = safeStr(state.tagData && state.tagData.cycleSeason);
    return !!(selectedSeason && liveSeason && selectedSeason !== liveSeason);
  }

  function projectedTagBasisForPlayerId(playerId, targetSeason) {
    var season = safeInt(targetSeason, 0);
    var current = currentYearInt();
    if (!season || season < current) return 0;
    var source = findTaggedPlayerSourceSnapshot("", playerId);
    if (!source) return 0;
    return Math.max(0, displayedSalaryForPlan(source, season - current));
  }

  function projectedTagCalcBreakdown(targetSeason) {
    var calcSource = state.tagTrackingMeta && typeof state.tagTrackingMeta.calc_breakdown === "object"
      ? state.tagTrackingMeta.calc_breakdown
      : {};
    var candidateRows = applyProjectedTagRanksAndTiers(projectedTagCandidates(targetSeason), targetSeason);
    var groupedCandidates = Object.create(null);
    for (var c = 0; c < candidateRows.length; c += 1) {
      var candidate = candidateRows[c] || {};
      var candidateKey = safeStr(candidate.positional_grouping).toUpperCase() || "OTHER";
      if (!groupedCandidates[candidateKey]) groupedCandidates[candidateKey] = [];
      groupedCandidates[candidateKey].push(candidate);
    }
    var output = Object.create(null);
    var positions = Object.keys(calcSource);
    for (var i = 0; i < positions.length; i += 1) {
      var posKey = positions[i];
      var ref = calcSource[posKey] || {};
      var tiers = Array.isArray(ref.tiers) ? ref.tiers : [];
      var rankedPlayers = groupedCandidates[posKey] || [];
      var nextTiers = [];
      for (var j = 0; j < tiers.length; j += 1) {
        var tier = tiers[j] || {};
        var nextPlayers = [];
        var total = 0;
        var rng = projectedTierRange(posKey, tier, targetSeason);
        var minRank = rng.lo;
        var maxRank = rng.hi;
        for (var p = 0; p < rankedPlayers.length; p += 1) {
          var player = rankedPlayers[p] || {};
          var rank = safeInt(player.pos_rank, 0);
          if (rank < minRank || rank > maxRank) continue;
          // AAV-only per canon §C8 (Keith 2026-05-19). Dropped salary +
          // prior_salary from the MAX so the tier base bid reflects
          // canonical AAV, not the higher of AAV vs back-loaded salary.
          var projectedAav = Math.max(
            safeInt(player.prior_aav_week1, 0),
            safeInt(player.aav, 0)
          );
          total += projectedAav;
          nextPlayers.push({
            rank: rank,
            player_id: safeStr(player.player_id).replace(/\D/g, ""),
            player_name: safeStr(player.player_name),
            aav: projectedAav
          });
        }
        nextPlayers.sort(function (a, b) {
          var rankDelta = safeInt(a && a.rank, 0) - safeInt(b && b.rank, 0);
          if (rankDelta !== 0) return rankDelta;
          return compareText(a && a.player_name, b && b.player_name);
        });
        nextTiers.push({
          tier: safeInt(tier.tier, 0),
          label: rng.label,
          rank_min: minRank,
          rank_max: maxRank,
          base_bid: tagTierBaseBid(total, nextPlayers.length),
          players: nextPlayers
        });
      }
      output[posKey] = { tiers: nextTiers };
    }
    return output;
  }

  function tagBreakdownPositionKeys() {
    return Object.keys(currentTagCalcBreakdown()).sort(function (a, b) {
      var av = positionSortValue(a);
      var bv = positionSortValue(b);
      if (av !== bv) return av - bv;
      return safeStr(a).localeCompare(safeStr(b));
    });
  }

  function tagTierLabel(posKey, tier) {
    return safeStr(posKey).toUpperCase() + " Tier " + String(Math.max(1, safeInt(tier, 1)));
  }

  function tagBreakdownPositionCardHtml(posKey, data) {
    var tiers = data && Array.isArray(data.tiers) ? data.tiers : [];
    var tierCards = [];

    for (var i = 0; i < tiers.length; i += 1) {
      var tier = tiers[i] || {};
      var players = Array.isArray(tier.players) ? tier.players : [];
      var rows = [];
      for (var j = 0; j < players.length; j += 1) {
        var player = players[j] || {};
        rows.push(
          '<tr>' +
            '<td class="rwb-cell-num">' + escapeHtml(formatRank(player.rank)) + '</td>' +
            '<td>' + escapeHtml(safeStr(player.player_name) || "—") + '</td>' +
            '<td class="rwb-cell-num">' + escapeHtml(formatContractK(player.aav)) + '</td>' +
          '</tr>'
        );
      }

      var baseBid = safeInt(tier.base_bid, 0);
      var baseLabel = baseBid > 0 ? formatContractK(baseBid) : "Rule Based";
      var ruleLabel = safeStr(tier.label);
      var emptyText = safeStr(posKey).toUpperCase() === "PK"
        ? "No pooled league average is used here. PK tags follow the prior AAV plus $1K rule."
        : "No contributing players were stored for this tier.";

      tierCards.push(
        '<section class="rwb-tag-tier-card">' +
          '<header class="rwb-tag-tier-head">' +
            '<div>' +
              '<div class="rwb-tag-tier-kicker">' + escapeHtml(tagTierLabel(posKey, tier.tier)) + '</div>' +
              '<div class="rwb-tag-tier-rule">' + escapeHtml(ruleLabel || "—") + '</div>' +
            '</div>' +
            '<div class="rwb-tag-tier-base">' +
              '<span class="rwb-tag-tier-base-label">Base Bid</span>' +
              '<span class="rwb-tag-tier-base-value">' + escapeHtml(baseLabel) + '</span>' +
            '</div>' +
          '</header>' +
          (rows.length
            ? '<div class="rwb-table-wrap">' +
                '<table class="rwb-table rwb-tag-breakdown-table" aria-label="' + escapeHtml(positionGroupLabel(posKey) + " " + tagTierLabel(posKey, tier.tier)) + '">' +
                  '<thead>' +
                    '<tr>' +
                      '<th>Rank</th>' +
                      '<th>Player</th>' +
                      '<th>AAV</th>' +
                    '</tr>' +
                  '</thead>' +
                  '<tbody>' + rows.join("") + '</tbody>' +
                '</table>' +
              '</div>'
            : '<div class="rwb-tag-breakdown-empty">' + escapeHtml(emptyText) + '</div>') +
        '</section>'
      );
    }

    return (
      '<article class="rwb-team-card rwb-tag-breakdown-card">' +
        '<header class="rwb-tag-breakdown-head">' +
          '<div>' +
            '<div class="rwb-tag-breakdown-kicker">' + escapeHtml(safeStr(posKey).toUpperCase()) + '</div>' +
            '<h2 class="rwb-tag-breakdown-title">' + escapeHtml(positionGroupLabel(posKey)) + '</h2>' +
          '</div>' +
          '<div class="rwb-tag-breakdown-summary">' +
            '<span class="rwb-chip"><span class="rwb-chip-label">Tag Year</span><span class="rwb-chip-value">' + escapeHtml(tagDisplaySeason() || "—") + '</span></span>' +
            '<span class="rwb-chip"><span class="rwb-chip-label">Tiers</span><span class="rwb-chip-value">' + escapeHtml(String(tiers.length)) + '</span></span>' +
          '</div>' +
        '</header>' +
        (tagBreakdownUsesProjectedSeason()
          ? '<div class="rwb-tag-breakdown-note">Projected year uses scheduled salary for that season. Expiring deals count as $0 until extended, tagged, or replaced at auction. These values remain live until the contract deadline locks them.</div>'
          : '') +
        '<div class="rwb-tag-breakdown-grid">' + tierCards.join("") + '</div>' +
      '</article>'
    );
  }

  function tagBreakdownViewHtml() {
    var keys = tagBreakdownPositionKeys();
    if (!keys.length) return "";
    var sections = [];
    for (var i = 0; i < keys.length; i += 1) {
      sections.push(tagBreakdownPositionCardHtml(keys[i], currentTagCalcBreakdown()[keys[i]]));
    }
    return '<div class="rwb-tag-breakdown-shell">' + sections.join("") + '</div>';
  }

  function teamCardHtml(team, rosterGroupSummaryMap) {
    var filtered = filteredPlayersForTeam(team);

    var bodyHtml;
    if (state.view === "contract") {
      bodyHtml = contractBodyHtml(team, filtered);
    } else {
      var grouped = groupByPosition(filtered);
      if (!grouped.length) bodyHtml = '<div class="rwb-empty">No players match the current filters for this team.</div>';
      else {
        var blocks = [];
        for (var g = 0; g < grouped.length; g += 1) {
          blocks.push(rosterGroupHtml(team, grouped[g], rosterGroupSummaryMap));
        }
        bodyHtml = blocks.join("");
      }
    }

    return (
      '<article class="rwb-team-card" id="rwb-team-' + escapeHtml(team.id) + '" data-team-id="' + escapeHtml(team.id) + '">' +
        teamHeaderHtml(team, filtered) +
        '<div class="rwb-team-body">' + bodyHtml + '</div>' +
      '</article>'
    );
  }

  function summarizeContractLeague() {
    if (state.view !== "contract") return "";

    var years = [currentYearInt(), currentYearInt() + 1, currentYearInt() + 2];
    var nonTaxiPlayers = 0;
    var nonTaxiTotals = [0, 0, 0];
    var taxiPlayers = 0;
    var taxiTotals = [0, 0, 0];
    var salaryAdjTotal = 0;

    for (var t = 0; t < state.teams.length; t += 1) {
      var players = state.teams[t].players || [];
      salaryAdjTotal += safeInt(state.teams[t].summary && state.teams[t].summary.salaryAdjustmentTotal, 0);
      for (var p = 0; p < players.length; p += 1) {
        var player = players[p];
        if (!matchesFilters(player)) continue;
        var proj = [displayedSalaryForPlan(player, 0), displayedSalaryForPlan(player, 1), displayedSalaryForPlan(player, 2)];
        if (player.isTaxi) {
          taxiPlayers += 1;
          taxiTotals[0] += proj[0];
          taxiTotals[1] += proj[1];
          taxiTotals[2] += proj[2];
        } else {
          if (proj[0] > 0 || proj[1] > 0 || proj[2] > 0) nonTaxiPlayers += 1;
          nonTaxiTotals[0] += proj[0];
          nonTaxiTotals[1] += proj[1];
          nonTaxiTotals[2] += proj[2];
        }
      }
    }

    return (
      '<article class="rwb-team-card rwb-contract-summary-league">' +
        '<div class="rwb-table-wrap">' +
          '<table class="rwb-table rwb-contract-table rwb-contract-summary-table" aria-label="League plan summary">' +
            '<thead>' +
              '<tr>' +
                '<th>League Summary</th>' +
                '<th>AAV</th>' +
                '<th>Players</th>' +
                '<th>' + escapeHtml(String(years[0])) + '</th>' +
                '<th>' + escapeHtml(String(years[1])) + '</th>' +
                '<th>' + escapeHtml(String(years[2])) + '</th>' +
                '<th colspan="2">Notes</th>' +
              '</tr>' +
            '</thead>' +
            '<tbody>' +
              '<tr class="rwb-summary-row rwb-summary-row-primary">' +
                '<th>Non-Taxi</th>' +
                '<th>—</th>' +
                '<th>' + escapeHtml(String(nonTaxiPlayers)) + ' players</th>' +
                '<th class="rwb-cell-num">' + escapeHtml(money(nonTaxiTotals[0])) + '</th>' +
                '<th class="rwb-cell-num">' + escapeHtml(money(nonTaxiTotals[1])) + '</th>' +
                '<th class="rwb-cell-num">' + escapeHtml(money(nonTaxiTotals[2])) + '</th>' +
                '<th colspan="2">Salary shown. Cap summaries remain team-level.</th>' +
              '</tr>' +
              '<tr class="rwb-summary-row rwb-summary-row-taxi">' +
                '<th>Taxi</th>' +
                '<th>—</th>' +
                '<th>' + escapeHtml(String(taxiPlayers)) + ' players</th>' +
                '<th class="rwb-cell-num">' + escapeHtml(money(taxiTotals[0])) + '</th>' +
                '<th class="rwb-cell-num">' + escapeHtml(money(taxiTotals[1])) + '</th>' +
                '<th class="rwb-cell-num">' + escapeHtml(money(taxiTotals[2])) + '</th>' +
                '<th colspan="2">Shown separately from cap totals</th>' +
              '</tr>' +
              (salaryAdjTotal !== 0
                ? '<tr class="rwb-summary-row rwb-summary-row-adjustment">' +
                    '<th>Salary Adj.</th>' +
                    '<th>—</th>' +
                    '<th>Current season</th>' +
                    '<th class="rwb-cell-num">' + escapeHtml(money(salaryAdjTotal)) + '</th>' +
                    '<th class="rwb-cell-num">' + escapeHtml(money(0)) + '</th>' +
                    '<th class="rwb-cell-num">' + escapeHtml(money(0)) + '</th>' +
                    '<th colspan="2">League-wide adjustments</th>' +
                  '</tr>'
                : '') +
            '</tbody>' +
          '</table>' +
        '</div>' +
      '</article>'
    );
  }

  function renderTeams() {
    if (!els.teamList) return;
    ensureSelectedTeamId();
    var teamsToRender = scopedTeamsForDisplay();
    var totalTeams = teamsToRender.length;

    if (state.view === "tag" && tagBreakdownActive()) {
      if (state.tagDataLoading && !state.tagData) {
        els.teamList.innerHTML = '<div class="rwb-loading">Loading tag cost breakdown...</div>';
        renderToolbarNote(0, 0, 0, 0);
        renderPlayerActionModal();
        return;
      }
      if (state.tagDataError && !state.tagData) {
        els.teamList.innerHTML = '<div class="rwb-error">' + escapeHtml(state.tagDataError) + '</div>';
        renderToolbarNote(0, 0, 0, 0);
        renderPlayerActionModal();
        return;
      }
      var breakdownKeys = tagBreakdownPositionKeys();
      var breakdownHtml = tagBreakdownViewHtml();
      if (!breakdownHtml) {
        els.teamList.innerHTML = '<div class="rwb-empty">No tag cost breakdown is available for this season.</div>';
      } else {
        els.teamList.innerHTML = breakdownHtml;
      }
      renderToolbarNote(breakdownKeys.length, breakdownKeys.length, breakdownKeys.length ? 1 : 0, 1);
      renderPlayerActionModal();
      return;
    }

    if (state.view === "tag") {
      if (state.tagDataLoading && !state.tagData) {
        els.teamList.innerHTML = '<div class="rwb-loading">Loading tag plan...</div>';
        renderToolbarNote(0, 0, 0, totalTeams);
        renderPlayerActionModal();
        return;
      }
      if (state.tagDataError && !state.tagData) {
        els.teamList.innerHTML = '<div class="rwb-error">' + escapeHtml(state.tagDataError) + '</div>';
        renderToolbarNote(0, 0, 0, totalTeams);
        renderPlayerActionModal();
        return;
      }
    }

    if (state.view === "points") {
      if (state.pointsHistoryLoading && !state.pointsHistory) {
        els.teamList.innerHTML = '<div class="rwb-loading">Loading stored points history...</div>';
        renderToolbarNote(0, 0, 0, totalTeams);
        renderPlayerActionModal();
        return;
      }
      if (state.pointsHistoryError && !state.pointsHistory) {
        els.teamList.innerHTML = '<div class="rwb-error">' + escapeHtml(state.pointsHistoryError) + '</div>';
        renderToolbarNote(0, 0, 0, totalTeams);
        renderPlayerActionModal();
        return;
      }
      ensurePointsHistorySelection();
    }

    var totalPlayers = 0;
    var visiblePlayers = 0;
    var html = [];
    var visibleTeams = [];
    var rosterGroupSummaryMap = state.view === "roster" ? buildRosterGroupSalarySummaryMap() : null;
    var summaryMode = capPlanSummaryViewActive();

    for (var i = 0; i < teamsToRender.length; i += 1) {
      var team = teamsToRender[i] || {};
      if (state.view === "tag") {
        var teamTagTotal = countTagRowsForTeam(team);
        var tagRows = filteredTagRowsForTeam(team);
        totalPlayers += teamTagTotal;
        visiblePlayers += tagRows.length;
        if (!tagRows.length) continue;
        visibleTeams.push({
          team: team,
          filteredPlayers: tagRows
        });
        html.push(tagPlanTeamCardHtml(team, tagRows));
        continue;
      }

      totalPlayers += (team.players || []).length;
      var filteredPlayers = summaryMode ? (team.players || []) : filteredPlayersForTeam(team);
      visiblePlayers += summaryMode ? (team.players || []).length : filteredPlayers.length;
      if (!filteredPlayers.length && !summaryMode) continue;
      visibleTeams.push({
        team: team,
        filteredPlayers: filteredPlayers
      });
      if (state.view === "points") {
        html.push(pointsTeamCardHtml(team, filteredPlayers));
      } else if (state.view !== "bye" && !summaryMode) {
        html.push(teamCardHtml(team, rosterGroupSummaryMap));
      }
    }

    if (state.view === "contract" && summaryMode && totalTeams) {
      html.push(capPlanSummaryHtml(teamsToRender));
    } else if (state.view === "bye" && visibleTeams.length) {
      var byeHtml = byeSummaryHtml(visibleTeams);
      if (byeHtml) html.push(byeHtml);
    }

    if (!html.length) {
      els.teamList.innerHTML = '<div class="rwb-empty">No players match the current filters.</div>';
    } else {
      els.teamList.innerHTML = html.join("");
    }

    renderToolbarNote(visiblePlayers, totalPlayers, visibleTeams.length, totalTeams);
    renderPlayerActionModal();
    // Kick off news/injury icon population — fetch is deduped by
    // leagueId:year, so repeated renders are cheap. paintNewsIcons() is
    // also called eagerly here so cached flags appear without waiting
    // for the network round-trip.
    try {
      paintNewsIcons();
      kickoffNewsFetch();
    } catch (_) { /* never let icon enrichment break rendering */ }
  }

  function collectExportRows() {
    var rows = [];
    var baseYear = currentYearInt();
    for (var i = 0; i < state.teams.length; i += 1) {
      var team = state.teams[i] || {};
      var players = team.players || [];
      for (var j = 0; j < players.length; j += 1) {
        var p = players[j] || {};
        var proj = projectSalaryByYear(p, 3);
        rows.push({
          team_id: team.id,
          team_name: team.name,
          player_id: p.id,
          player_name: p.name,
          position: p.position,
          position_group: p.positionGroup,
          points_mode: state.pointsMode,
          points_value: pointsForPlayer(p),
          salary: p.salary,
          years: p.years,
          year_1: proj[0],
          year_2: proj[1],
          year_3: proj[2],
          salary_year_1_label: String(baseYear),
          salary_year_2_label: String(baseYear + 1),
          salary_year_3_label: String(baseYear + 2),
          contract_type: p.type,
          contract_bucket: contractBucket(p.type, p.special),
          special: p.special,
          status: p.status,
          taxi: p.isTaxi ? "Y" : "N"
        });
      }
    }
    return rows;
  }

  function csvEscape(v) {
    var s = safeStr(v);
    if (!/[",\n]/.test(s)) return s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function toCsv(rows) {
    var cols = [
      "team_id",
      "team_name",
      "player_id",
      "player_name",
      "position",
      "position_group",
      "points_mode",
      "points_value",
      "salary",
      "years",
      "salary_year_1_label",
      "salary_year_2_label",
      "salary_year_3_label",
      "year_1",
      "year_2",
      "year_3",
      "contract_type",
      "contract_bucket",
      "special",
      "status",
      "taxi"
    ];
    var lines = [cols.join(",")];
    for (var i = 0; i < rows.length; i += 1) {
      var row = rows[i] || {};
      lines.push(cols.map(function (col) { return csvEscape(row[col]); }).join(","));
    }
    return lines.join("\n");
  }

  function download(filename, text, mime) {
    var blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(url);
      if (a.parentNode) a.parentNode.removeChild(a);
    }, 0);
  }

  function persistState() {
    writeStorage("search", state.search);
    writeStorage("selectedTeamId", state.selectedTeamId);
    writeStorage("filterPosition", state.filterPosition);
    writeStorage("filterType", state.filterType);
    writeStorage("filterRosterStatus", state.filterRosterStatus);
    writeStorage("filterContractAction", state.filterContractAction);
    writeStorage("filterByeImpact", state.filterByeImpact);
    writeStorage("taxiOnly", state.filterRosterStatus === "taxi");
    writeStorage("contractPreview", state.contractPreview);
    writeStorage("dropPreview", state.dropPreview);
    writeStorage("view", state.view);
    writeStorage("contractSubView", state.contractSubView);
    writeStorage("tagSubView", state.tagSubView);
    writeStorage("tagDisplayYear", state.tagDisplayYear);
    writeStorage("pointsMode", state.pointsMode);
    writeStorage("pointsHistoryMode", state.pointsHistoryMode);
    writeStorage("pointsHistoryYearStart", state.pointsHistoryYearStart);
    writeStorage("pointsHistoryYearEnd", state.pointsHistoryYearEnd);
    writeStorage("pointsHistorySeason", state.pointsHistorySeason);
    writeStorage("pointsHistoryWeekStart", state.pointsHistoryWeekStart);
    writeStorage("pointsHistoryWeekEnd", state.pointsHistoryWeekEnd);
    writeStorage("pointsHistoryDefaultContext", pointsHistoryDefaultContextKey());
    writeStorage("pointsExpanded", state.pointsExpanded);
    writeStorage("sorts", state.sorts);
  }

  function restoreState() {
    state.search = safeStr(readStorage("search", "")).toLowerCase();
    state.selectedTeamId = pad4(readStorage("selectedTeamId", ""));
    state.filterPosition = safeStr(readStorage("filterPosition", "")).toUpperCase();
    state.filterType = normType(readStorage("filterType", ""));
    state.filterRosterStatus = normRosterStatusFilter(readStorage("filterRosterStatus", ""));
    state.filterContractAction = normContractActionFilter(readStorage("filterContractAction", ""));
    state.filterByeImpact = normByeImpactFilter(readStorage("filterByeImpact", ""));
    if (!state.filterRosterStatus && !!readStorage("taxiOnly", false)) {
      state.filterRosterStatus = "taxi";
    }
    state.contractPreview = readStorage("contractPreview", {}) || {};
    state.dropPreview = readStorage("dropPreview", {}) || {};
    state.sorts = readStorage("sorts", state.sorts) || state.sorts;
    var storedView = safeStr(readStorage("view", "roster"));
    state.contractSubView = normalizeCapPlanSubview(readStorage("contractSubView", "players"));
    state.tagSubView = normalizeTagSubview(readStorage("tagSubView", "players"));
    state.tagDisplayYear = safeStr(readStorage("tagDisplayYear", ""));
    if (storedView === "franchise") {
      state.view = "contract";
      state.contractSubView = "summary";
    } else {
      state.view = storedView === "contract" || storedView === "points" || storedView === "bye" || storedView === "tag" ? storedView : "roster";
    }
    state.pointsMode = safeStr(readStorage("pointsMode", ""));
    state.pointsHistoryMode = safeStr(readStorage("pointsHistoryMode", defaultPointsHistoryMode()));
    state.pointsHistoryYearStart = safeStr(readStorage("pointsHistoryYearStart", ""));
    state.pointsHistoryYearEnd = safeStr(readStorage("pointsHistoryYearEnd", ""));
    state.pointsHistorySeason = safeStr(readStorage("pointsHistorySeason", ""));
    state.pointsHistoryWeekStart = safeStr(readStorage("pointsHistoryWeekStart", ""));
    state.pointsHistoryWeekEnd = safeStr(readStorage("pointsHistoryWeekEnd", ""));
    state.pointsExpanded = readStorage("pointsExpanded", {}) || {};
    var storedPointsHistoryContext = safeStr(readStorage("pointsHistoryDefaultContext", ""));
    var currentPointsHistoryContext = pointsHistoryDefaultContextKey();
    if (storedPointsHistoryContext !== currentPointsHistoryContext) {
      state.pointsHistoryMode = defaultPointsHistoryMode();
      state.pointsHistoryYearStart = "";
      state.pointsHistoryYearEnd = "";
      state.pointsHistorySeason = "";
      state.pointsHistoryWeekStart = "";
      state.pointsHistoryWeekEnd = "";
    }

    if (["", "rookie", "loaded", "other"].indexOf(state.filterType) === -1) {
      state.filterType = "";
    }
    state.filterRosterStatus = normRosterStatusFilter(state.filterRosterStatus);
    state.filterByeImpact = normByeImpactFilter(state.filterByeImpact);
    if (!state.sorts || typeof state.sorts !== "object") {
      state.sorts = {
        roster: { key: "salary", dir: "desc" },
        contract: { key: "player", dir: "asc" },
        franchise: { key: "franchise", dir: "asc" },
        points: { key: "points", dir: "desc" }
      };
    }
    if (!state.sorts.roster || typeof state.sorts.roster !== "object") {
      state.sorts.roster = { key: "salary", dir: "desc" };
    } else {
      var rosterSortKey = safeStr(state.sorts.roster.key);
      var validRosterSortKeys = {
        name: 1,
        contract_length: 1,
        years: 1,
        tcv: 1,
        salary: 1,
        aav: 1,
        guarantee: 1,
        penalty: 1
      };
      if (!validRosterSortKeys[rosterSortKey]) {
        state.sorts.roster = { key: "salary", dir: "desc" };
      }
    }
  }

  function jumpToTeam(teamId) {
    if (!teamId) return;
    requestAnimationFrame(function () {
      var node = document.getElementById("rwb-team-" + teamId);
      if (!node) return;
      if (node.scrollIntoView) node.scrollIntoView({ behavior: "smooth", block: "start" });
      node.classList.add("rwb-jump-flash");
      setTimeout(function () {
        node.classList.remove("rwb-jump-flash");
      }, 1200);
    });
  }

  function setFlash(type, text) {
    if (!safeStr(text)) {
      state.flash = null;
    } else {
      state.flash = { type: type === "error" ? "error" : "success", text: safeStr(text) };
    }
    renderToolbar();
  }

  function fetchJsonPost(url, payload) {
    return fetch(url, {
      method: "POST",
      credentials: "omit",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload || {})
    }).then(function (res) {
      return res.text().then(function (text) {
        var json = {};
        try {
          json = text ? JSON.parse(text) : {};
        } catch (e) {
          json = {};
        }
        if (!res.ok || !json || json.ok !== true) {
          var failure = new Error(safeStr((json && (json.error || json.reason)) || text || ("HTTP " + res.status)));
          failure.code = safeStr(json && json.code);
          throw failure;
        }
        return json;
      });
    });
  }

  function parseMutationResult(text) {
    try {
      var out = text ? JSON.parse(text) : {};
      var details = out && typeof out.details === "object" && out.details ? out.details : {};
      return {
        raw: out || {},
        status: safeStr(out && out.status).toLowerCase(),
        submissionId: safeStr(out && out.submission_id),
        details: details
      };
    } catch (e) {
      return { raw: {}, status: "", submissionId: "", details: {} };
    }
  }

  function isContractMutationSuccessStatus(status) {
    return status === "import_ok_log_dispatched" || status === "import_ok_log_failed";
  }

  function contractMutationErrorMessage(status, details, fallbackText, httpStatus) {
    var reason = safeStr(details && details.reason);
    var upstreamPreview = safeStr(details && details.upstreamPreview).slice(0, 280);
    if (status === "validation_fail") return reason || "Validation failed.";
    if (status === "import_rejected") return reason || upstreamPreview || "MFL import rejected request.";
    if (status === "import_no_change") return reason || "No contract change detected after import.";
    if (status === "verify_unavailable") {
      return reason || "Import submitted but verification export was unavailable.";
    }
    if (reason) return reason;
    if (upstreamPreview) return upstreamPreview;
    if (fallbackText) return safeStr(fallbackText).slice(0, 280);
    return "Request failed (HTTP " + String(httpStatus || 0) + ")";
  }

  function postContractUpdate(url, payload) {
    url = appendViewerSessionQuery(url).toString();
    function readResult(res) {
      return res.text().then(function (text) {
        var parsed = parseMutationResult(text);
        // Commissioner-only for now: the worker saved the request and when it arrived. Tell the owner (stays until dismissed).
        var unsaved = parsed.raw.recorded === false;
        if (parsed.status === "held_for_commissioner" || unsaved) {
          window.alert(contractMutationErrorMessage(parsed.status, parsed.details, text, res.status));
          throw new Error(unsaved ? "not saved, message the commissioner" : "held for the commissioner, not applied");
        }
        if (!res.ok || !isContractMutationSuccessStatus(parsed.status)) {
          throw new Error(contractMutationErrorMessage(parsed.status, parsed.details, text, res.status));
        }
        return parsed;
      });
    }

    return fetch(url, {
      method: "POST",
      credentials: "omit",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload || {})
    }).then(function (res) {
      if (res.ok) return readResult(res);

      var form = new URLSearchParams();
      var body = payload || {};
      var keys = Object.keys(body);
      for (var i = 0; i < keys.length; i += 1) {
        var key = keys[i];
        if (body[key] == null) continue;
        form.set(key, String(body[key]));
      }
      return fetch(url, {
        method: "POST",
        credentials: "omit",
        cache: "no-store",
        headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
        body: form.toString()
      }).then(readResult);
    });
  }

  function clearContractPreviewForPlayer(player) {
    if (!player) return;
    delete state.contractPreview[contractPreviewKey(player)];
  }

  function refreshData(noCache) {
    setFlash("", "");
    clearRosterPointsSummaryCache();
    clearPointsWeeklyRankCache();
    state.gamesLoadedByYear = Object.create(null);
    state.gamesLoadingByYear = Object.create(null);
    state.viewerIsAdmin = false;
    state.viewerAdminReason = "";
    state.viewerAdminReady = false;
    state.viewerCommishFranchiseId = "";
    if (els.teamList) {
      els.teamList.innerHTML = '<div class="rwb-loading">Refreshing roster data...</div>';
    }
    return loadData(state.ctx, { noCache: !!noCache })
      .then(function (result) {
        state.teams = sortTeamsForDisplay(result.teams || []);
        ensureSelectedTeamId();
        state.salaryCapAmount = safeInt(result.leagueMeta && result.leagueMeta.capAmount, 0);
        applyContractDisplayCorrections(state.teams);
        if (state.tagData) {
          applyTagOverlayToTeams(state.teams);
        }
        assignPositionalContractRanks(state.teams);
        state.pointYears = (result.pointYears && result.pointYears.length)
          ? result.pointYears.slice()
          : buildPointYears();
        state.pointsMode = normalizeRosterPointMode(state.pointsMode);

        var historyPromise = (state.view === "points" || state.view === "bye")
          ? loadPointsHistory().catch(function () { return null; })
          : Promise.resolve(null);
        var adminPromise = loadViewerAdminState(state.ctx);
        var tagPromise = loadTagPlanData().catch(function () { return null; });
        // Ahead of renderTeams() so extension eligibility for a preseason
        // WW/FCFS pickup reads the real ladder stage on the FIRST render, not
        // a stale-then-correct flash. Already catches internally (fail closed
        // to null/unresolved); .catch here is just symmetry with tagPromise.
        var ladderPromise = loadContractLadder(state.ctx && state.ctx.year).catch(function () { return null; });

        return Promise.all([historyPromise, adminPromise, tagPromise, ladderPromise]).then(function () {
          state.pointsMode = normalizeRosterPointMode(state.pointsMode);
          renderToolbar();
          renderTeams();
          if (state.view === "points") {
            return ensureGamesLoadedForCurrentMode().then(function () {
              return ensureLiveSeasonPointsForSelection(false);
            }).catch(function () {
              return null;
            }).then(function () {
              persistState();
              return result;
            });
          }
          persistState();
          return result;
        });
      });
  }

  function submitRosterMove(move, playerId, franchiseId, playerName, options) {
    options = options || {};
    var moveKey = move === "activate_ir"
      ? "ir:" + playerId
      : (move === "drop_player"
        ? "drop:" + playerId
        : (move === "demote_taxi"
          ? "demote:" + playerId
          : "taxi:" + playerId));
    var verb = move === "activate_ir"
      ? "activate from IR"
      : (move === "drop_player"
        ? "drop"
        : (move === "demote_taxi" ? "demote to taxi" : "promote from taxi"));
    var penaltyText = "";
    if (move === "drop_player" && options.dropPenalty) {
      penaltyText = dropConfirmPenaltyText(options.dropPenalty);
    }
    // Canon §B2 context for taxi promote/demote so owners know the rule
    // before they burn a call-up. Counter values come from the worker
    // payload (taxi_callups_used + pending + max).
    var taxiContextText = "";
    if (move === "promote_taxi" || move === "demote_taxi") {
      var record = options.playerRecord || findPlayerRecord(pad4(franchiseId), safeStr(playerId));
      var p = record && record.player;
      var used = safeInt(p && p.taxiCallupsUsed, 0);
      var pending = safeInt(p && p.taxiCallupsPending, 0);
      var max = safeInt(p && p.taxiCallupsMax, 3) || 3;
      var totalSpent = used + pending;
      var remaining = Math.max(0, max - totalSpent);
      if (move === "promote_taxi") {
        var aboutToBeNth = totalSpent + 1;
        var usedLine = "\n\nCall-ups used: " + used + " of " + max +
          (pending > 0 ? " (+" + pending + " pending)" : "") + ".";
        if (aboutToBeNth >= max + 1) {
          taxiContextText =
            usedLine +
            "\n⚠ This will be call-up #" + aboutToBeNth + " of a " + max + "-call-up budget." +
            "\n4th call-up = PERMANENT PROMOTION." +
            "\nPlayer will no longer be cap-free cut after this NFL week locks.";
        } else {
          taxiContextText =
            usedLine +
            "\nEach NFL week the player is active on your roster burns 1 call-up." +
            "\nDemoting before the next NFL week locks DOES NOT count.";
        }
      } else {
        // demote_taxi
        taxiContextText =
          "\n\nDemoting before the next NFL week locks does NOT" +
          "\nburn a call-up. Pending call-ups awaiting confirmation will be" +
          "\nautomatically cleared on the next weeklyresults sweep.";
      }
    }
    if (!window.confirm("Confirm " + verb + " for " + safeStr(playerName) + "?" + penaltyText + taxiContextText)) return;

    state.busyActionKey = moveKey;
    setFlash("success", "Submitting " + safeStr(playerName) + " to MFL...");
    if (options.closeModal !== false) closePlayerActionModal();
    renderTeams();

    // Forward viewer's MFL_USER_ID via query param so the worker has the
    // browser-session cookie for owner-restricted imports (taxi_squad,
    // ir, drop_player). Without this, the worker can only use env.MFL_COOKIE
    // (commish) which silently no-ops for owner-restricted writes. Same
    // pattern Trade Workbench uses for /api/trades/proposals.
    var rosterActionUrl = appendViewerSessionQuery(resolveWorkerActionEndpoint()).toString();
    return fetchJsonPost(rosterActionUrl, {
      action: move,
      league_id: state.ctx && state.ctx.leagueId,
      season: state.ctx && state.ctx.year,
      franchise_id: franchiseId,
      player_id: playerId
    }).then(function (payload) {
      state.busyActionKey = "";
      return refreshData(true).then(function () {
        setFlash("success", safeStr(payload && payload.message) || (safeStr(playerName) + " updated in MFL."));
      });
    }).catch(function (err) {
      state.busyActionKey = "";
      renderTeams();
      setFlash("error", "Roster move failed: " + summarizeError(err));
    });
  }

  function submitWorkerRosterAction(action, franchiseId, playerId) {
    var rosterActionUrl = appendViewerSessionQuery(resolveWorkerActionEndpoint()).toString();
    return fetchJsonPost(rosterActionUrl, {
      action: action,
      league_id: state.ctx && state.ctx.leagueId,
      season: state.ctx && state.ctx.year,
      franchise_id: franchiseId,
      player_id: playerId,
      // Dry-run flag (Keith 2026-05-21): worker honors this server-side
      // and returns a synthetic OK without touching MFL. See worker
      // /roster-workbench/action `actionDryRunFlag` block.
      dry_run: IS_DRY_RUN_MODE ? 1 : 0
    });
  }

  function submitExtensionUpdate(player, option) {
    if (!player || !option) return Promise.resolve(null);

    var confirmText = "Confirm " + extensionActionLabel(option).toLowerCase() + " for " + safeStr(player.name) + "?";
    var optionSummary = extensionOptionSummary(option);
    var contractInfoText = inlineContractInfoText(option.contractInfo);
    if (optionSummary) confirmText += "\n\n" + optionSummary;
    if (contractInfoText) confirmText += "\n" + contractInfoText;
    if (!window.confirm(confirmText)) return Promise.resolve(null);

    var leagueId = safeStr(state.ctx && state.ctx.leagueId);
    var season = safeStr(state.ctx && state.ctx.year);
    var moveKey = "extend:" + safeStr(player.id) + ":" + safeStr(option.optionKey);
    var commishOverride = viewerCanManageAnyRoster() && !isOwnRosterPlayer(player);
    // Auto-derive FL/BL suffix for 2-year extensions from the per-year
    // salary array (canon §C4.3). Owners don't set this manually; the
    // suffix follows the math. Y1=Y2 → no suffix.
    var yearValuesAtSubmit = parseContractYearValues(option && option.contractInfo);
    var loadingSuffix = deriveExtensionLoadingSuffix(
      option && option.yearsToAdd,
      yearValuesAtSubmit,
      option && option.contractLength
    );
    var derivedContractStatus = applyExtensionLoadingSuffix(
      option && option.contractStatus,
      loadingSuffix
    );
    var payload = {
      L: leagueId,
      YEAR: season,
      type: "MANUAL_CONTRACT_UPDATE",
      submission_kind: "extension",
      // See IS_DRY_RUN_MODE comment near top of file.
      dry_run: IS_DRY_RUN_MODE ? 1 : 0,
      source: "front-office-extension-submit",
      leagueId: leagueId,
      year: season,
      player_id: safeStr(player.id),
      player_name: safeStr(player.name),
      franchise_id: safeStr(player.fid),
      franchise_name: safeStr(player.teamName),
      position: safeStr(player.positionGroup || player.position),
      salary: safeInt(option.salaryToSend, 0),
      // contract_year = YEARS REMAINING per MFL semantics (cy=N for a fresh
      // N-year extension; cy=1 = LAST year; cy=0 = expired). Per league_context
      // §C4 and memory: send the full extension length, not length-1.
      // Earlier "-1" was wrong — caused LaPorta 2-yr ext to land as cy=1 on
      // MFL (Keith 2026-05-15 corrected manually). Same root cause as the
      // Discord breakdown year mis-mapping fixed in PR #180; this fixes the
      // value at the SOURCE so MFL stores the right cy.
      contract_year: Math.max(0, safeInt(option.contractLength, 0)),
      contract_status: derivedContractStatus,
      contract_info: safeStr(option.contractInfo),
      // Snapshot the pre-extension contract so the worker's
      // ups_extension_submissions audit row has a before/after
      // diff for forensics + cap-math reconstruction.
      prior_contract_status: safeStr(player.type || player.contractStatus),
      prior_salary: safeInt(player.salary, 0),
      prior_contract_year: safeInt(player.contractYear, 0),
      prior_contract_info: safeStr(player.contractInfo),
      submitted_at_utc: new Date().toISOString(),
      commish_override_flag: commishOverride ? 1 : 0
    };
    var url = resolveWorkerContractUpdateEndpoint() +
      "?L=" + encodeURIComponent(leagueId) +
      "&YEAR=" + encodeURIComponent(season);

    state.busyActionKey = moveKey;
    setFlash("success", "Submitting extension for " + safeStr(player.name) + " to MFL...");
    closePlayerActionModal();
    renderTeams();

    return postContractUpdate(url, payload).then(function (result) {
      state.busyActionKey = "";
      clearContractPreviewForPlayer(player);
      persistState();
      return refreshData(true).then(function () {
        setFlash("success", safeStr(result && result.details && result.details.reason) || (safeStr(player.name) + " extension submitted to MFL."));
      });
    }).catch(function (err) {
      state.busyActionKey = "";
      renderTeams();
      setFlash("error", "Extension failed: " + summarizeError(err));
    });
  }

  function submitRookieOptionUpdate(player) {
    if (!player) return Promise.resolve(null);
    var payloadContract = buildRookieOptionContractPayload(player);
    if (!payloadContract) return Promise.resolve(null);

    var confirmLines = [
      "Confirm rookie option exercise for " + safeStr(player.name) + "?",
      "",
      "Current Year Salary: " + money(payloadContract.salary),
      "Option Year Salary: " + money(rookieOptionStateForPlayer(player).optionYearSalary),
      "New Contract Length: 2 years",
      inlineContractInfoText(payloadContract.contract_info)
    ];
    if (!window.confirm(confirmLines.join("\n"))) return Promise.resolve(null);

    var leagueId = safeStr(state.ctx && state.ctx.leagueId);
    var season = safeStr(state.ctx && state.ctx.year);
    var moveKey = "rookie-option:" + safeStr(player.id);
    var commishOverride = viewerCanManageAnyRoster() && !isOwnRosterPlayer(player);
    var payload = {
      L: leagueId,
      YEAR: season,
      type: "MANUAL_CONTRACT_UPDATE",
      source: "front-office-rookie-option-submit",
      leagueId: leagueId,
      year: season,
      player_id: safeStr(player.id),
      player_name: safeStr(player.name),
      franchise_id: safeStr(player.fid),
      franchise_name: safeStr(player.teamName),
      position: safeStr(player.positionGroup || player.position),
      salary: safeInt(payloadContract.salary, 0),
      contract_year: safeInt(payloadContract.contract_year, 0),
      contract_status: safeStr(payloadContract.contract_status),
      contract_info: safeStr(payloadContract.contract_info),
      submitted_at_utc: new Date().toISOString(),
      commish_override_flag: commishOverride ? 1 : 0
    };
    var url = resolveWorkerContractUpdateEndpoint() +
      "?L=" + encodeURIComponent(leagueId) +
      "&YEAR=" + encodeURIComponent(season);

    state.busyActionKey = moveKey;
    setFlash("success", "Submitting rookie option for " + safeStr(player.name) + " to MFL...");
    closePlayerActionModal();
    renderTeams();

    return postContractUpdate(url, payload).then(function (result) {
      state.busyActionKey = "";
      player.type = safeStr(payloadContract.contract_status);
      player.years = safeInt(payloadContract.contract_year, 0);
      player.special = safeStr(payloadContract.contract_info);
      persistState();
      return refreshData(true).then(function () {
        setFlash("success", safeStr(result && result.details && result.details.reason) || (safeStr(player.name) + " rookie option submitted to MFL."));
      });
    }).catch(function (err) {
      state.busyActionKey = "";
      renderTeams();
      setFlash("error", "Rookie option failed: " + summarizeError(err));
    });
  }

  function submitRestructureUpdate(player) {
    if (!player) return Promise.resolve(null);
    var calc = actionModalRestructureCalc(player);
    if (!calc.ok) {
      renderPlayerActionModal();
      setFlash("error", "Restructure failed: " + safeStr(calc.error || "Invalid restructure values."));
      return Promise.resolve(null);
    }

    var confirmLines = [
      "Confirm restructure for " + safeStr(player.name) + "?",
      "",
      "Years: " + String(calc.years),
      "Year 1: " + money(calc.y1),
      "Year 2: " + money(calc.y2)
    ];
    if (calc.years >= 3) confirmLines.push("Year 3: " + money(calc.y3));
    confirmLines.push("TCV: " + money(calc.tcv));
    confirmLines.push("AAV: " + money(calc.aav));
    confirmLines.push("GTD: " + money(calc.gtd));
    if (!window.confirm(confirmLines.join("\n"))) return Promise.resolve(null);

    var leagueId = safeStr(state.ctx && state.ctx.leagueId);
    var season = safeStr(state.ctx && state.ctx.year);
    var moveKey = "restructure:" + safeStr(player.id);
    var commishOverride = viewerCanManageAnyRoster() && !isOwnRosterPlayer(player);
    var payload = {
      L: leagueId,
      YEAR: season,
      leagueId: leagueId,
      year: season,
      type: "RESTRUCTURE",
      player_id: safeStr(player.id),
      player_name: safeStr(player.name),
      franchise_id: safeStr(player.fid),
      franchise_name: safeStr(player.teamName),
      position: safeStr(player.positionGroup || player.position),
      salary: safeInt(calc.y1, 0),
      contract_year: safeInt(calc.years, 0),
      // -FL/-BL re-derived from the restructure's money-movement direction
      // (calc.contractStatus); fall back to the existing sub-type if unresolved.
      contract_status: safeStr(calc.contractStatus) || safeStr(player.type),
      contract_info: safeStr(calc.contractInfo),
      tcv: safeInt(calc.tcv, 0),
      aav: safeInt(calc.aav, 0),
      guaranteed: safeInt(calc.gtd, 0),
      submitted_at_utc: new Date().toISOString(),
      commish_override_flag: commishOverride ? 1 : 0
    };
    var url = resolveWorkerRestructureEndpoint() +
      "?L=" + encodeURIComponent(leagueId) +
      "&YEAR=" + encodeURIComponent(season);

    state.busyActionKey = moveKey;
    setFlash("success", "Submitting restructure for " + safeStr(player.name) + " to MFL...");
    renderPlayerActionModal();

    return postContractUpdate(url, payload).then(function (result) {
      state.busyActionKey = "";
      closePlayerActionModal();
      return refreshData(true).then(function () {
        setFlash("success", safeStr(result && result.details && result.details.reason) || (safeStr(player.name) + " restructure submitted to MFL."));
      });
    }).catch(function (err) {
      state.busyActionKey = "";
      renderPlayerActionModal();
      setFlash("error", "Restructure failed: " + summarizeError(err));
    });
  }

  function saveTagSubmissionToLocalStore(row) {
    var store = loadLocalTagSubmissionStore();
    var season = safeStr(state.tagData && state.tagData.cycleSeason);
    var side = normalizeTagSideValue(row && row.side) || "OFFENSE";
    var key = buildTagSelectionKey(season, row && row.franchise_id, side);
    store[key] = {
      league_id: safeStr(state.ctx && state.ctx.leagueId),
      season: season,
      franchise_id: pad4(row && row.franchise_id),
      franchise_name: safeStr(row && row.franchise_name),
      player_id: safeStr(row && row.player_id),
      player_name: safeStr(row && row.player_name),
      pos: safeStr(row && row.position),
      side: side,
      tag_salary: effectiveTagSalaryForRow(row),
      tag_formula: effectiveTagFormulaForRow(row),
      tag_tier: safeInt(row && row.tag_tier, 0),
      submitted_at_utc: new Date().toISOString(),
      row_snapshot: row || null
    };
    saveLocalTagSubmissionStore(store);
    return key;
  }

  function removeTagSubmissionFromLocalStore(key) {
    var store = loadLocalTagSubmissionStore();
    if (safeStr(key) && store && Object.prototype.hasOwnProperty.call(store, key)) {
      delete store[key];
      saveLocalTagSubmissionStore(store);
    }
  }

  function buildTagContractPayload(row) {
    var salary = effectiveTagSalaryForRow(row);
    return {
      L: safeStr(state.ctx && state.ctx.leagueId),
      YEAR: safeStr(state.ctx && state.ctx.year),
      type: "MANUAL_CONTRACT_UPDATE",
      // submission_kind is the explicit channel the worker uses to log
      // tag/untag actions into the ups_tag_submissions D1 table. Without
      // this flag the worker can't tell a tag apart from any other
      // MANUAL_CONTRACT_UPDATE (and an untag's contract_status is the
      // prior contract, not "TAG", so detection requires the flag).
      submission_kind: "tag",
      dry_run: IS_DRY_RUN_MODE ? 1 : 0,
      leagueId: safeStr(state.ctx && state.ctx.leagueId),
      year: safeStr(state.ctx && state.ctx.year),
      player_id: safeStr(row && row.player_id),
      player_name: safeStr(row && row.player_name),
      franchise_id: pad4(row && row.franchise_id),
      franchise_name: safeStr(row && row.franchise_name),
      position: safeStr(row && row.position),
      side: normalizeTagSideValue(row && row.side) || "",
      tag_side: normalizeTagSideValue(row && row.side) || "",
      salary: salary,
      contract_year: 1,
      contract_status: "Tag",
      contract_info: buildTagContractInfo(row, salary),
      submitted_at_utc: new Date().toISOString(),
      commish_override_flag: viewerCanManageAnyRoster() ? 1 : 0
    };
  }

  function buildUntagContractPayload(player) {
    var ref = findTagTrackingReferenceRow(player && player.fid, player && player.id);
    if (!ref) return null;

    var salary = Math.max(0, safeInt(ref.salary, 0));
    var contractYear = Math.max(1, safeInt(ref.contract_year, 0));
    var contractStatus = safeStr(ref.contract_status || "WW");
    var contractInfo = safeStr(ref.contract_info || "CL 1|");
    if (!contractStatus || !contractInfo) return null;

    return {
      L: safeStr(state.ctx && state.ctx.leagueId),
      YEAR: safeStr(state.ctx && state.ctx.year),
      type: "MANUAL_CONTRACT_UPDATE",
      // See buildTagContractPayload — submission_kind tells the worker
      // to log this into ups_tag_submissions. prior_tag_side preserves
      // the side this player was occupying so the audit row records it.
      submission_kind: "untag",
      dry_run: IS_DRY_RUN_MODE ? 1 : 0,
      prior_tag_side: getTagSideFromPos((player && (player.positionGroup || player.position)) || ref.position) || "",
      leagueId: safeStr(state.ctx && state.ctx.leagueId),
      year: safeStr(state.ctx && state.ctx.year),
      player_id: safeStr(player && player.id),
      player_name: safeStr((player && player.name) || ref.player_name),
      franchise_id: pad4(player && player.fid),
      franchise_name: safeStr((player && player.teamName) || ref.franchise_name),
      position: safeStr((player && player.position) || ref.position),
      salary: salary,
      contract_year: contractYear,
      contract_status: contractStatus,
      contract_info: contractInfo,
      submitted_at_utc: new Date().toISOString(),
      commish_override_flag: viewerCanManageAnyRoster() ? 1 : 0
    };
  }

  function findStaleTagPlayerForSide(team, side) {
    // Stale-tag detection (Keith 2026-05-21 — root cause of the bogus
    // "L.A. Looks / FA Contract: Trevon Moehrig" Discord post).
    //
    // ORIGINAL BUG: this function had a second loop that returned
    // players from `tagTrackingRows` even when those players weren't
    // actually on the franchise's current roster. The caller then
    // load_player → contract-update → unload_player'd them via the
    // commish endpoint — which the worker misclassified as a brand-new
    // "FA Contract" and announced to Discord (since the cleanup payload
    // omitted submission_kind). A player who was a free agent suddenly
    // appeared in the production contract channel as if their old
    // franchise had just signed them.
    //
    // FIX: only return players who are CURRENTLY on the team's roster
    // with a stale prior-season TAG contractStatus. The tracking-rows
    // fallback is gone — if no such player is on the roster, there's
    // nothing to clean up, period. Stale TAG status on free agents is
    // harmless data debt; it gets resolved when the player is signed
    // (a real new contract overwrites it) or by a separate offseason
    // pipeline sweep, NOT by a tag-submit side effect.
    var normalizedSide = normalizeTagSideValue(side) || "OFFENSE";
    var players = team && team.players ? team.players : [];
    for (var i = 0; i < players.length; i += 1) {
      var player = players[i] || {};
      if (safeStr(player.type).toUpperCase() !== "TAG") continue;
      if ((getTagSideFromPos(player.positionGroup || player.position) || "OFFENSE") !== normalizedSide) continue;
      if (isStaleTagFromPriorSeason(player)) return player;
    }
    return null;
  }

  function clearStaleTagContract(player, franchiseId) {
    if (!player) return Promise.resolve(null);
    var pid = safeStr(player.id || player.player_id);
    var fid = pad4(franchiseId);
    var ref = findTagTrackingReferenceRow(fid, pid);
    var salary = ref ? Math.max(0, safeInt(ref.salary, 0)) : safeInt(player.salary, 0);
    var contractStatus = ref ? safeStr(ref.contract_status || "Veteran") : "Veteran";
    var contractInfo = ref ? safeStr(ref.contract_info || "CL 1|") : "CL 1|";
    var contractYear = ref ? Math.max(1, safeInt(ref.contract_year, 0)) : 1;

    if (contractStatus.toUpperCase().indexOf("TAG") !== -1) {
      contractStatus = "Veteran";
    }

    // Stale-tag cleanup payload (Keith 2026-05-21):
    //   • silence_discord=1     → no Discord post for housekeeping
    //   • submission_kind="stale_tag_cleanup" → identifiable in audit
    //   • dry_run honored       → simulation never touches MFL
    var payload = {
      L: safeStr(state.ctx && state.ctx.leagueId),
      YEAR: safeStr(state.ctx && state.ctx.year),
      type: "MANUAL_CONTRACT_UPDATE",
      submission_kind: "stale_tag_cleanup",
      silence_discord: 1,
      dry_run: IS_DRY_RUN_MODE ? 1 : 0,
      source: "front-office-stale-tag-cleanup",
      leagueId: safeStr(state.ctx && state.ctx.leagueId),
      year: safeStr(state.ctx && state.ctx.year),
      player_id: pid,
      player_name: safeStr(player.name || player.player_name),
      franchise_id: fid,
      salary: salary,
      contract_year: contractYear,
      contract_status: contractStatus,
      contract_info: contractInfo,
      commish_override_flag: 1
    };

    // Dry-run short-circuit: never load/unload during simulation.
    if (IS_DRY_RUN_MODE) {
      return postContractUpdate(
        resolveWorkerContractUpdateEndpoint() +
          "?L=" + encodeURIComponent(payload.L) +
          "&YEAR=" + encodeURIComponent(payload.YEAR),
        payload
      );
    }

    return submitWorkerRosterAction("load_player", fid, pid).catch(function () {
      return null;
    }).then(function () {
      return postContractUpdate(
        resolveWorkerContractUpdateEndpoint() +
          "?L=" + encodeURIComponent(payload.L) +
          "&YEAR=" + encodeURIComponent(payload.YEAR),
        payload
      );
    }).then(function () {
      return submitWorkerRosterAction("unload_player", fid, pid).catch(function () {
        return null;
      });
    });
  }

  function submitTagPlanSelection(row) {
    if (!row) return Promise.resolve(null);
    if (state.busyActionKey) {
      setFlash("error", "Another roster action is already in progress.");
      return Promise.resolve(null);
    }

    var conflictingPlayer = conflictingTaggedPlayerForRow(row);
    if (conflictingPlayer) {
      setFlash(
        "error",
        tagSideLabel(row.side) + " tag already used by " + safeStr(conflictingPlayer.name) + ". Untag that player first."
      );
      renderTeams();
      return Promise.resolve(null);
    }

    var confirmText =
      "Tag " + safeStr(row.player_name) + " for " + formatContractK(effectiveTagSalaryForRow(row)) + "?\n\n" +
      "Side: " + tagSideLabel(row.side) + "\n" +
      "Prior Season Points: " + formatPoints(row.points_total) + "\n" +
      "Positional Rank: " + formatRank(row.pos_rank) + "\n" +
      "Tier: " + (safeInt(row.tag_tier, 0) > 0 ? ("Tier " + String(safeInt(row.tag_tier, 0))) : "—") + "\n" +
      "Tag Calc: " + safeStr(effectiveTagFormulaForRow(row) || "—");
    var tagDeadlineLabel = tagDeadlineLabelForSeason(state.tagData && state.tagData.cycleSeason);
    if (tagDeadlineLabel) {
      confirmText += "\n\nYou can untag this any time before the " + tagDeadlineLabel + " tag deadline.";
    }
    if (!window.confirm(confirmText)) return Promise.resolve(null);

    var moveKey = "tag:" + safeStr(row.player_id);
    var payload = buildTagContractPayload(row);
    var membershipResult = null;

    var team = findTeamById(row.franchise_id);
    var stalePlayer = findStaleTagPlayerForSide(team, row.side);

    state.busyActionKey = moveKey;
    setFlash("success", "Applying tag for " + safeStr(row.player_name) + "...");
    renderTeams();

    // Dry-run safety (Keith 2026-05-21): stale-tag cleanup writes to MFL
    // (load → contract update → unload) and can also fire a Discord
    // "FA Contract" post if the cleanup payload omits submission_kind.
    // Suppress the entire cleanup chain when simulating — the dry run
    // should test the tag flow, not mutate someone else's contract.
    var clearStalePromise = (stalePlayer && !IS_DRY_RUN_MODE)
      ? clearStaleTagContract(stalePlayer, row.franchise_id).catch(function () { return null; })
      : Promise.resolve(null);

    return clearStalePromise.then(function () {
      // Dry-run safety (Keith 2026-05-21): load_player writes to MFL
      // unconditionally. Skip it during dry-run so simulated tags
      // don't drop real players onto the target franchise's roster.
      if (IS_DRY_RUN_MODE) return { ok: true, skipped: true, dry_run: true, message: "Dry-run — load_player skipped." };
      // Loading a roster is commissioner-only for now: an owner's tag request still goes on to the contract step, where
      // the worker records it and when it arrived.
      return submitWorkerRosterAction("load_player", row.franchise_id, row.player_id).catch(function (e) {
        if (e && e.code === "commissioner_only") return null;
        throw e;
      });
    }).then(function (membershipPayload) {
      membershipResult = membershipPayload || null;
      return postContractUpdate(
        resolveWorkerContractUpdateEndpoint() +
          "?L=" + encodeURIComponent(payload.L) +
          "&YEAR=" + encodeURIComponent(payload.YEAR),
        payload
      );
    }).then(function () {
      return loadTagPlanData().catch(function () { return null; }).then(function () {
        state.busyActionKey = "";
        return refreshData(true).then(function () {
          var membershipMessage = safeStr(membershipResult && membershipResult.message);
          setFlash(
            "success",
            membershipMessage
              ? (safeStr(row.player_name) + " tagged. " + membershipMessage)
              : (safeStr(row.player_name) + " tagged and loaded into Front Office.")
          );
        });
      });
    }).catch(function (err) {
      var shouldRollback = !!(membershipResult && membershipResult.ok && !membershipResult.skipped);
      var rollbackPromise = shouldRollback
        ? submitWorkerRosterAction("unload_player", row.franchise_id, row.player_id).catch(function () { return null; })
        : Promise.resolve(null);
      return rollbackPromise.then(function () {
        state.busyActionKey = "";
        renderTeams();
        setFlash(
          "error",
          "Tag failed: " + summarizeError(err) + (shouldRollback ? " Player was unloaded from the roster." : "")
        );
      });
    });
  }

  function submitUntagPlayer(player) {
    if (!player) return Promise.resolve(null);
    var restorePayload = buildUntagContractPayload(player);
    if (!restorePayload) {
      setFlash("error", "Untag failed: unable to resolve the prior contract state for " + safeStr(player.name) + ".");
      return Promise.resolve(null);
    }
    if (!window.confirm(
      "Untag " + safeStr(player.name) + "?\n\n" +
      "Restore: " + safeStr(restorePayload.contract_status) + " at " + formatContractK(restorePayload.salary) + "\n" +
      "Then remove from roster."
    )) return Promise.resolve(null);

    var side = getTagSideFromPos(player.positionGroup || player.position) || "OFFENSE";
    var submissionKey = tagSubmissionKeyForPlayer(player.fid, player.id, side);
    var moveKey = "untag:" + safeStr(player.id);
    var contractRestored = false;

    state.busyActionKey = moveKey;
    setFlash("success", "Removing tag for " + safeStr(player.name) + "...");
    closePlayerActionModal();
    renderTeams();

    return postContractUpdate(
      resolveWorkerContractUpdateEndpoint() +
        "?L=" + encodeURIComponent(restorePayload.L) +
        "&YEAR=" + encodeURIComponent(restorePayload.YEAR),
      restorePayload
    ).then(function () {
      contractRestored = true;
      // Dry-run safety (Keith 2026-05-21): unload_player writes to MFL
      // unconditionally. Skip it during dry-run so simulated untags
      // don't actually remove the player from the franchise's roster.
      if (IS_DRY_RUN_MODE) return { ok: true, skipped: true, dry_run: true, message: "Dry-run — unload_player skipped." };
      return submitWorkerRosterAction("unload_player", player.fid, player.id);
    }).then(function (payload) {
      removeTagSubmissionFromLocalStore(submissionKey);
      return loadTagPlanData().catch(function () { return null; }).then(function () {
        state.busyActionKey = "";
        return refreshData(true).then(function () {
          setFlash("success", safeStr(player.name) + " untagged. " + safeStr(payload && payload.message));
        });
      });
    }).catch(function (err) {
      state.busyActionKey = "";
      renderTeams();
      setFlash(
        "error",
        "Untag failed: " + summarizeError(err) +
          (contractRestored ? " Contract was restored before the roster unload failed." : "")
      );
    });
  }

  function onClick(evt) {
    var target = evt.target;
    if (!target || !target.closest) return;

    var closeModalBtn = target.closest("[data-action='close-player-modal']");
    if (closeModalBtn) {
      closePlayerActionModal();
      return;
    }

    var rowMore = target.closest("[data-action='row-more']");
    if (rowMore) {
      var row = rowMore.closest("tr.rwb-player-row");
      if (!row) return;
      var expanded = row.classList.contains("is-expanded");
      row.classList.toggle("is-expanded", !expanded);
      rowMore.setAttribute("aria-expanded", expanded ? "false" : "true");
      rowMore.textContent = expanded ? "More" : "Less";
      return;
    }

    /* --- Cap adjustment drilldown toggles --- */
    var capAdjToggle = target.closest("[data-cap-adj-toggle]");
    if (capAdjToggle) {
      var toggleKey = capAdjToggle.getAttribute("data-cap-adj-toggle");
      var detailRow = capAdjToggle.closest("table").querySelector('[data-cap-adj-detail="' + toggleKey + '"]');
      if (detailRow) {
        var isOpen = detailRow.style.display !== "none";
        detailRow.style.display = isOpen ? "none" : "";
        var arrow = capAdjToggle.querySelector(".rwb-cap-adj-arrow");
        if (arrow) arrow.innerHTML = isOpen ? "&#9654;" : "&#9660;";
      }
      return;
    }
    var capAdjBucket = target.closest("[data-cap-adj-bucket]");
    if (capAdjBucket) {
      var bucketKey = capAdjBucket.getAttribute("data-cap-adj-bucket");
      var playerGroup = capAdjBucket.closest("table").querySelector('[data-cap-adj-players="' + bucketKey + '"]');
      if (playerGroup) {
        var bucketOpen = playerGroup.style.display !== "none";
        playerGroup.style.display = bucketOpen ? "none" : "";
        var bucketArrow = capAdjBucket.querySelector(".rwb-cap-adj-arrow");
        if (bucketArrow) bucketArrow.innerHTML = bucketOpen ? "&#9654;" : "&#9660;";
      }
      return;
    }

    var viewBtn = target.closest("[data-action='view-switch']");
    if (viewBtn) {
      var nextView = safeStr(viewBtn.getAttribute("data-view"));
      if (nextView !== "contract" && nextView !== "roster" && nextView !== "points" && nextView !== "bye" && nextView !== "tag") return;
      if (state.view !== nextView) {
        state.view = nextView;
        if (nextView === "contract" && normalizeCapPlanSubview(state.contractSubView) === "summary") {
          state.selectedTeamId = ALL_TEAMS_VALUE;
        } else if (normalizedSelectedTeamId() === ALL_TEAMS_VALUE) {
          state.selectedTeamId = defaultSelectedTeamId();
        }
        persistState();
        renderToolbar();
        renderTeams();
        if (state.view === "points" || state.view === "bye" || state.view === "tag") {
          var followUp = state.view === "tag"
            ? loadTagPlanData()
            : loadPointsHistory().then(function () {
                if (state.view === "points") return ensureLiveSeasonPointsForSelection(false);
                return null;
              });
          followUp.catch(function () {});
        }
      }
      return;
    }

    var contractSubviewBtn = target.closest("[data-action='contract-subview']");
    if (contractSubviewBtn) {
      var nextSubview = normalizeCapPlanSubview(contractSubviewBtn.getAttribute("data-subview"));
      if (state.contractSubView === nextSubview) return;
      state.contractSubView = nextSubview;
      if (nextSubview === "summary") {
        state.selectedTeamId = ALL_TEAMS_VALUE;
        state.filtersOpen = false;
      } else if (normalizedSelectedTeamId() === ALL_TEAMS_VALUE) {
        state.selectedTeamId = defaultSelectedTeamId();
      }
      persistState();
      renderToolbar();
      renderTeams();
      return;
    }

    var tagSubviewBtn = target.closest("[data-action='tag-subview']");
    if (tagSubviewBtn) {
      var nextTagSubview = normalizeTagSubview(tagSubviewBtn.getAttribute("data-subview"));
      if (state.tagSubView === nextTagSubview) return;
      state.tagSubView = nextTagSubview;
      persistState();
      renderToolbar();
      renderTeams();
      if (state.view === "tag") {
        loadTagPlanData().catch(function () {});
      }
      return;
    }

    if (target === els.toggleFilters) {
      state.filtersOpen = !state.filtersOpen;
      renderToolbar();
      return;
    }

    var pointsToggleBtn = target.closest("[data-action='points-toggle']");
    if (pointsToggleBtn) {
      var pointsTeam = findTeamById(pointsToggleBtn.getAttribute("data-franchise-id"));
      var pointsPlayerId = safeStr(pointsToggleBtn.getAttribute("data-player-id"));
      if (!pointsTeam || !pointsPlayerId) return;
      var toggleKey = pointsHistoryToggleKey(pointsTeam, { id: pointsPlayerId });
      state.pointsExpanded[toggleKey] = !state.pointsExpanded[toggleKey];
      persistState();
      renderTeams();
      return;
    }

    var pointsHistoryModeBtn = target.closest("[data-action='points-history-mode']");
    if (pointsHistoryModeBtn) {
      var nextHistoryMode = safeStr(pointsHistoryModeBtn.getAttribute("data-mode")) === "yearly" ? "yearly" : "weekly";
      if (state.pointsHistoryMode === nextHistoryMode) return;
      state.pointsHistoryMode = nextHistoryMode;
      ensurePointsHistorySelection();
      clearPointsWeeklyRankCache();
      persistState();
      renderToolbar();
      renderTeams();
      if (state.view === "points" && state.pointsHistoryMode === "weekly") {
        ensureLiveSeasonPointsForSelection(false).catch(function () {});
      }
      return;
    }

    var previewBtn = target.closest("[data-action='contract-preview']");
    if (previewBtn) {
      var previewPlayerId = safeStr(previewBtn.getAttribute("data-player-id"));
      var previewFranchiseId = pad4(previewBtn.getAttribute("data-franchise-id"));
      var previewYears = safeInt(previewBtn.getAttribute("data-years"), 0);
      if (!previewPlayerId || !previewFranchiseId || (previewYears !== 1 && previewYears !== 2)) return;
      var previewRecord = findPlayerRecord(previewFranchiseId, previewPlayerId);
      if (!previewRecord || !previewRecord.player || !playerExtensionOptions(previewRecord.player).length) return;
      var previewKey = previewFranchiseId + ":" + previewPlayerId;
      state.contractPreview[previewKey] = safeInt(state.contractPreview[previewKey], 0) === previewYears ? 0 : previewYears;
      persistState();
      renderTeams();
      return;
    }

    // Drop preview toggle — independent of contract preview (a player
    // can in theory show only one or the other; clicking Drop while
    // an extension preview is active just flips Drop on without
    // touching contractPreview).
    var dropBtn = target.closest("[data-action='drop-preview']");
    if (dropBtn) {
      var dropPlayerId = safeStr(dropBtn.getAttribute("data-player-id"));
      var dropFranchiseId = pad4(dropBtn.getAttribute("data-franchise-id"));
      if (!dropPlayerId || !dropFranchiseId) return;
      var dropKey = dropFranchiseId + ":" + dropPlayerId;
      if (state.dropPreview[dropKey]) {
        delete state.dropPreview[dropKey];
      } else {
        state.dropPreview[dropKey] = true;
      }
      persistState();
      renderTeams();
      return;
    }

    var sortHeaderBtn = target.closest("[data-action='sort-header']");
    if (sortHeaderBtn) {
      var sortView = safeStr(sortHeaderBtn.getAttribute("data-sort-view"));
      var sortKey = safeStr(sortHeaderBtn.getAttribute("data-sort-key"));
      if (!sortView || !sortKey) return;
      var sortState = sortStateForView(sortView);
      if (sortState.key === sortKey) {
        sortState.dir = sortState.dir === "asc" ? "desc" : "asc";
      } else {
        sortState.key = sortKey;
        sortState.dir = sortView === "franchise" ? "asc" : "desc";
        if (
          sortKey === "name" ||
          sortKey === "player" ||
          sortKey === "franchise" ||
          sortKey === "bye" ||
          sortKey === "type" ||
          sortKey === "special" ||
          sortKey === "expires" ||
          sortKey === "position" ||
          sortKey === "salary_rank" ||
          sortKey === "aav_rank" ||
          sortKey === "rank" ||
          sortKey === "ppg_rank"
        ) {
          sortState.dir = "asc";
        }
      }
      persistState();
      renderTeams();
      return;
    }

    // ── News-flag icon → open modal on News tab ────────────────────
    // Match BEFORE the open-player-modal handler so clicking the icon
    // doesn't fall through to the generic player-open behavior.
    var newsFlagBtn = target.closest("[data-action='open-player-news']");
    if (newsFlagBtn) {
      try {
        var _nfFid = pad4(newsFlagBtn.getAttribute("data-franchise-id"));
        var _nfPid = safeStr(newsFlagBtn.getAttribute("data-player-id"));
        openPlayerActionModal(_nfFid, _nfPid, { openTab: "news" });
      } catch (e) {
        console.error("[upm] open-player-news failed:", e);
      }
      return;
    }

    var openPlayerBtn = target.closest("[data-action='open-player-modal']");
    if (openPlayerBtn) {
      // Defensive: Keith reported 2026-04-22 that clicking rookie-
      // drafted players (e.g. Nacua pid 16211, Reed pid 16184) in
      // Front Office "did nothing". Silent failure was
      // renderPlayerActionModal's `if (isOpen)` branch bailing when
      // findPlayerRecord couldn't locate the player OR when the
      // render itself threw. Wrap in try/catch so ANY render failure
      // surfaces as a visible error modal (and a console.error) instead
      // of a silent no-op.
      try {
        var _fid = pad4(openPlayerBtn.getAttribute("data-franchise-id"));
        var _pid = safeStr(openPlayerBtn.getAttribute("data-player-id"));
        openPlayerActionModal(_fid, _pid);
        // If the modal DOM never actually shows a dialog, the record
        // lookup must have failed — surface that instead of leaving
        // the user confused.
        var _record = findPlayerRecord(_fid, _pid);
        if (!_record || !_record.player) {
          console.warn("[upm] open-player-modal: findPlayerRecord returned null for fid=" + _fid + " pid=" + _pid);
        }
      } catch (e) {
        console.error("[upm] open-player-modal failed:", e);
        window.alert("Player modal failed to open: " + (e && e.message || e) + "\n\nCheck console for details.");
      }
      return;
    }

    var tradePlayerBtn = target.closest("[data-action='trade-player']");
    if (tradePlayerBtn) {
      var tradeRecord = findPlayerRecord(
        pad4(tradePlayerBtn.getAttribute("data-franchise-id")),
        safeStr(tradePlayerBtn.getAttribute("data-player-id"))
      );
      if (!tradeRecord || !tradeRecord.player) return;
      window.location.href = buildTradeModuleUrl(tradeRecord.player);
      return;
    }

    var extensionBtn = target.closest("[data-action='extend-player']");
    if (extensionBtn) {
      if (state.busyActionKey) return;
      var extensionRecord = findPlayerRecord(
        pad4(extensionBtn.getAttribute("data-franchise-id")),
        safeStr(extensionBtn.getAttribute("data-player-id"))
      );
      if (!extensionRecord || !extensionRecord.player || !canManageRosterPlayer(extensionRecord.player)) return;
      var extensionOptionKeyValue = safeStr(extensionBtn.getAttribute("data-option-key"));
      var extensionOptions = playerExtensionOptions(extensionRecord.player);
      var selectedOption = null;
      for (var i = 0; i < extensionOptions.length; i += 1) {
        if (safeStr(extensionOptions[i] && extensionOptions[i].optionKey) === extensionOptionKeyValue) {
          selectedOption = extensionOptions[i];
          break;
        }
      }
      if (!selectedOption) {
        setFlash("error", "Extension preview could not be resolved for this player.");
        return;
      }
      submitExtensionUpdate(extensionRecord.player, selectedOption);
      return;
    }

    var rookieOptionBtn = target.closest("[data-action='exercise-rookie-option']");
    if (rookieOptionBtn) {
      if (state.busyActionKey) return;
      var rookieOptionRecord = findPlayerRecord(
        pad4(rookieOptionBtn.getAttribute("data-franchise-id")),
        safeStr(rookieOptionBtn.getAttribute("data-player-id"))
      );
      if (!rookieOptionRecord || !rookieOptionRecord.player || !canManageRosterPlayer(rookieOptionRecord.player)) return;
      if (!rookieOptionActionEligible(rookieOptionRecord.player)) {
        setFlash("error", "Rookie option is not available for this player.");
        return;
      }
      submitRookieOptionUpdate(rookieOptionRecord.player);
      return;
    }

    var restructureBackBtn = target.closest("[data-action='restructure-back']");
    if (restructureBackBtn) {
      if (state.busyActionKey) return;
      state.actionModal.mode = "actions";
      renderPlayerActionModal();
      return;
    }

    var restructureBtn = target.closest("[data-action='restructure-player']");
    if (restructureBtn) {
      var restructureRecord = findPlayerRecord(
        pad4(restructureBtn.getAttribute("data-franchise-id")),
        safeStr(restructureBtn.getAttribute("data-player-id"))
      );
      if (!restructureRecord || !restructureRecord.player) return;
      if (!canManageRosterPlayer(restructureRecord.player)) return;
      if (!rosterContractEligibility(restructureRecord.player).restructureEligible) return;
      openRestructureEditor(restructureRecord.player);
      return;
    }

    var submitRestructureBtn = target.closest("[data-action='submit-restructure']");
    if (submitRestructureBtn) {
      if (state.busyActionKey) return;
      var restructureSubmitRecord = findPlayerRecord(state.actionModal.franchiseId, state.actionModal.playerId);
      if (!restructureSubmitRecord || !restructureSubmitRecord.player) return;
      if (!canManageRosterPlayer(restructureSubmitRecord.player)) return;
      submitRestructureUpdate(restructureSubmitRecord.player);
      return;
    }

    var tagPlanBtn = target.closest("[data-action='tag-player']");
    if (tagPlanBtn) {
      if (state.busyActionKey) return;
      var tagRow = findTagPlanRow(
        pad4(tagPlanBtn.getAttribute("data-franchise-id")),
        safeStr(tagPlanBtn.getAttribute("data-player-id"))
      );
      if (!tagRow || !canManageTagForTeam(tagRow.franchise_id)) return;
      submitTagPlanSelection(tagRow);
      return;
    }

    var untagBtn = target.closest("[data-action='untag-player']");
    if (untagBtn) {
      if (state.busyActionKey) return;
      var untagRecord = findPlayerRecord(
        pad4(untagBtn.getAttribute("data-franchise-id")),
        safeStr(untagBtn.getAttribute("data-player-id"))
      );
      if (!untagRecord || !untagRecord.player) {
        var fallbackRow = findTagPlanRow(
          pad4(untagBtn.getAttribute("data-franchise-id")),
          safeStr(untagBtn.getAttribute("data-player-id"))
        );
        if (!fallbackRow || !canManageTagForTeam(fallbackRow.franchise_id)) return;
        submitUntagPlayer(buildSyntheticTaggedPlayer(findTeamById(fallbackRow.franchise_id) || { id: fallbackRow.franchise_id, name: fallbackRow.franchise_name }, normalizeTagSubmissionEntry({
          franchise_id: fallbackRow.franchise_id,
          franchise_name: fallbackRow.franchise_name,
          player_id: fallbackRow.player_id,
          player_name: fallbackRow.player_name,
          pos: fallbackRow.position,
          side: fallbackRow.side,
          tag_salary: fallbackRow.tag_salary,
          season: state.tagData && state.tagData.cycleSeason
        }), fallbackRow));
        return;
      }
      if (!canManageRosterPlayer(untagRecord.player) && !canManageTagForTeam(untagRecord.player.fid)) return;
      submitUntagPlayer(untagRecord.player);
      return;
    }

    var rosterMoveBtn = target.closest("[data-action='activate-ir-player'],[data-action='promote-taxi-player'],[data-action='demote-taxi-player'],[data-action='drop-player']");
    if (rosterMoveBtn) {
      if (state.busyActionKey) return;
      var actionName = safeStr(rosterMoveBtn.getAttribute("data-action"));
      var playerRecord = findPlayerRecord(
        pad4(rosterMoveBtn.getAttribute("data-franchise-id")),
        safeStr(rosterMoveBtn.getAttribute("data-player-id"))
      );
      if (!playerRecord || !playerRecord.player) return;
      if (!canManageRosterPlayer(playerRecord.player)) return;
      var move = actionName === "activate-ir-player"
        ? "activate_ir"
        : (actionName === "promote-taxi-player"
          ? "promote_taxi"
          : (actionName === "demote-taxi-player" ? "demote_taxi" : "drop_player"));
      submitRosterMove(
        move,
        playerRecord.player.id,
        playerRecord.player.fid,
        playerRecord.player.name,
        {
          closeModal: true,
          dropPenalty: move === "drop_player" ? dropPenaltyEstimate(playerRecord.player) : null
        }
      );
      return;
    }

    if (target === els.resetFilters) {
      state.search = "";
      state.filterPosition = "";
      state.filterType = "";
      state.filterRosterStatus = "";
      state.filterContractAction = "";
      state.filterByeImpact = "";
      if (!filtersForcedOpenForView()) state.filtersOpen = false;
      if (els.search) els.search.value = "";
      if (els.browseSearch) els.browseSearch.value = "";
      persistState();
      renderToolbar();
      renderTeams();
      return;
    }
  }

  function onChange(evt) {
    var el = evt.target;
    if (!el) return;
    var elId = safeStr(el.id);

    if (el === els.filterPosition) {
      state.filterPosition = safeStr(el.value).toUpperCase();
      persistState();
      renderToolbar();
      renderTeams();
      return;
    }

    if (el === els.filterType) {
      state.filterType = normType(el.value);
      persistState();
      renderToolbar();
      renderTeams();
      return;
    }

    if (el === els.filterRosterStatus) {
      state.filterRosterStatus = normRosterStatusFilter(el.value);
      persistState();
      renderToolbar();
      renderTeams();
      return;
    }

    if (el === els.filterContractAction) {
      state.filterContractAction = normContractActionFilter(el.value);
      persistState();
      renderToolbar();
      renderTeams();
      return;
    }

    if (el === els.filterByeImpact) {
      state.filterByeImpact = normByeImpactFilter(el.value);
      persistState();
      renderToolbar();
      renderTeams();
      return;
    }

    if (elId === "rwbTagDisplayYear") {
      state.tagDisplayYear = safeStr(el.value);
      persistState();
      renderToolbar();
      renderTeams();
      return;
    }

    if (el === els.jumpTeam) {
      state.selectedTeamId = safeStr(el.value) === ALL_TEAMS_VALUE ? ALL_TEAMS_VALUE : pad4(el.value);
      persistState();
      renderToolbar();
      renderTeams();
      return;
    }

    if (el === els.pointsMode) {
      var nextMode = normalizeRosterPointMode(el.value);
      if (!nextMode) return;
      state.pointsMode = nextMode;
      clearRosterPointsSummaryCache();
      persistState();
      renderToolbar();
      renderTeams();
      ensureGamesLoadedForCurrentMode();
      loadPointsHistory().catch(function () {});
      return;
    }

    if (elId === "rwbPointsHistoryMode") {
      state.pointsHistoryMode = safeStr(el.value) === "weekly" ? "weekly" : "yearly";
      ensurePointsHistorySelection();
      persistState();
      renderToolbar();
      renderTeams();
      ensureLiveSeasonPointsForSelection(false);
      return;
    }

    if (elId === "rwbPointsHistoryYearStart") {
      state.pointsHistoryYearStart = safeStr(el.value);
      ensurePointsHistorySelection();
      persistState();
      renderToolbar();
      renderTeams();
      ensureLiveSeasonPointsForSelection(false);
      return;
    }

    if (elId === "rwbPointsHistoryYearEnd") {
      state.pointsHistoryYearEnd = safeStr(el.value);
      ensurePointsHistorySelection();
      persistState();
      renderToolbar();
      renderTeams();
      ensureLiveSeasonPointsForSelection(false);
      return;
    }

    if (elId === "rwbPointsHistorySeason") {
      state.pointsHistorySeason = safeStr(el.value);
      ensurePointsHistorySelection();
      persistState();
      renderToolbar();
      renderTeams();
      ensureLiveSeasonPointsForSelection(false);
      return;
    }

    if (elId === "rwbPointsHistoryWeekStart") {
      state.pointsHistoryWeekStart = safeStr(el.value);
      ensurePointsHistorySelection();
      persistState();
      renderToolbar();
      renderTeams();
      ensureLiveSeasonPointsForSelection(false);
      return;
    }

    if (elId === "rwbPointsHistoryWeekEnd") {
      state.pointsHistoryWeekEnd = safeStr(el.value);
      ensurePointsHistorySelection();
      persistState();
      renderToolbar();
      renderTeams();
      ensureLiveSeasonPointsForSelection(false);
    }
  }

  function onInput(evt) {
    var el = evt.target;
    if (!el) return;
    var elId = safeStr(el.id);

    function restoreInputFocus(inputId, selectionStart, selectionEnd) {
      requestAnimationFrame(function () {
        var next = document.getElementById(inputId);
        if (!next) return;
        next.focus();
        if (selectionStart == null || !next.setSelectionRange) return;
        var nextStart = Math.min(selectionStart, safeStr(next.value).length);
        var nextEnd = Math.min(selectionEnd == null ? selectionStart : selectionEnd, safeStr(next.value).length);
        next.setSelectionRange(nextStart, nextEnd);
      });
    }

    if (elId === "rwbRestructureYear1" || elId === "rwbRestructureYear2") {
      var sanitized = safeStr(el.value).replace(/[^\d]/g, "");
      var selStart = typeof el.selectionStart === "number" ? el.selectionStart : null;
      var selEnd = typeof el.selectionEnd === "number" ? el.selectionEnd : null;
      if (elId === "rwbRestructureYear1") state.actionModal.restructureYear1 = sanitized;
      if (elId === "rwbRestructureYear2") state.actionModal.restructureYear2 = sanitized;
      renderPlayerActionModal();
      restoreInputFocus(elId, selStart, selEnd);
      return;
    }
    if (el === els.search || elId === "rwbBrowseSearch") {
      var searchSelStart = typeof el.selectionStart === "number" ? el.selectionStart : null;
      var searchSelEnd = typeof el.selectionEnd === "number" ? el.selectionEnd : null;
      state.search = safeStr(el.value || "").toLowerCase();
      persistState();
      if (elId === "rwbBrowseSearch") {
        if (els.search && els.search !== el) els.search.value = state.search;
        renderSearchSuggestions();
        renderTeams();
        return;
      }
      renderToolbar();
      renderTeams();
      restoreInputFocus(elId, searchSelStart, searchSelEnd);
    }
  }

  function bindEvents() {
    if (attached || !els.app) return;
    attached = true;

    els.app.addEventListener("click", onClick, true);
    els.app.addEventListener("change", onChange, true);
    els.app.addEventListener("input", onInput, true);

    window.addEventListener("resize", function () {
      renderToolbar();
    });
    window.addEventListener("keydown", function (evt) {
      if (evt && evt.key === "Escape" && state.actionModal.open) {
        closePlayerActionModal();
      }
    });
  }

  function fetchByesWithFallback(ctx) {
    var year = safeInt(ctx.year, new Date().getFullYear());
    var years = [String(year), String(year - 1)];

    function attempt(idx) {
      if (idx >= years.length) return Promise.resolve({ year: String(year), map: Object.create(null) });

      var y = years[idx];
      var url = new URL("https://api.myfantasyleague.com/" + encodeURIComponent(y) + "/export");
      url.searchParams.set("TYPE", "nflByeWeeks");
      url.searchParams.set("JSON", "1");
      var apiKey = resolveApiKey();
      if (apiKey) url.searchParams.set("APIKEY", apiKey);

      return fetchJson(url.toString(), { credentials: "omit" }).then(function (payload) {
        var map = toByeMap(payload);
        var hasAny = Object.keys(map).some(function (team) {
          return !!safeStr(map[team]);
        });
        if (hasAny) return { year: y, map: map };
        return attempt(idx + 1);
      }).catch(function () {
        return attempt(idx + 1);
      });
    }

    return attempt(0);
  }

  function loadDataFromDirectExports(ctx) {
    // Always hit api.myfantasyleague.com for the direct-export fallback,
    // NOT ctx.hostOrigin. When RWB is loaded inside the Team Ops iframe
    // from GitHub Pages, ctx.hostOrigin is keithcreelman.github.io and
    // every export URL 404s. The fallback only makes sense against MFL.
    var leagueUrl = buildApiExportUrl(ctx.year, "league", { L: ctx.leagueId });
    var rostersUrl = buildApiExportUrl(ctx.year, "rosters", { L: ctx.leagueId });
    var salariesUrl = buildApiExportUrl(ctx.year, "salaries", { L: ctx.leagueId });
    var salaryAdjUrl = buildApiExportUrl(ctx.year, "salaryAdjustments", { L: ctx.leagueId });
    var pointsUrl = buildApiExportUrl(ctx.year, "playerScores", { L: ctx.leagueId, W: "YTD" });

    var priorSeason = String(Math.max(0, safeInt(ctx.year, Number(ctx.year) || 0) - 1));
    var priorSalariesReq = priorSeason && priorSeason !== String(ctx.year)
      ? fetchJson(buildApiExportUrl(priorSeason, "salaries", { L: ctx.leagueId }), { credentials: "omit" }).catch(function () { return {}; })
      : Promise.resolve({});

    // credentials:"omit" — MFL responds with Access-Control-Allow-Origin: *,
    // which the browser will reject if combined with credentials:"include"
    // (the fetchJson default). This is the same reason the worker-API
    // call passes credentials:"omit" — cross-origin to MFL needs the
    // request to be cookieless from the browser's POV.
    var noCreds = { credentials: "omit" };
    return Promise.all([
      fetchJson(leagueUrl, noCreds),
      fetchJson(rostersUrl, noCreds),
      fetchJson(salariesUrl, noCreds).catch(function () { return {}; }),
      fetchJson(salaryAdjUrl, noCreds).catch(function () { return {}; }),
      fetchJson(pointsUrl, noCreds).catch(function () { return {}; }),
      fetchByesWithFallback(ctx),
      priorSalariesReq
    ]).then(function (parts) {
      var leaguePayload = parts[0] || {};
      var rostersPayload = parts[1] || {};
      var salariesPayload = parts[2] || {};
      var salaryAdjustPayload = parts[3] || {};
      var pointsPayload = parts[4] || {};
      var byeResult = parts[5] || { year: ctx.year, map: {} };
      var priorSalariesPayload = parts[6] || {};

      var playerIds = collectRosterPlayerIds(rostersPayload);
      return fetchPlayersMap(ctx.year, playerIds).then(function (playersMap) {
        var leagueMeta = parseLeagueMeta(leaguePayload);
        var salaryMap = toSalaryMap(salariesPayload, playerIds);
        var priorSalaryMap = toSalaryMap(priorSalariesPayload);
        var salaryAdjustmentSummary = toSalaryAdjustmentSummary(salaryAdjustPayload);
        var scores = toScoreMap(pointsPayload);

        var teams = buildTeams(
          rostersPayload,
          leagueMeta,
          playersMap,
          scores,
          byeResult.map || {},
          salaryMap,
          salaryAdjustmentSummary.byFranchise,
          salaryAdjustmentSummary.breakdownByFranchise,
          priorSalaryMap
        );

        return {
          teams: teams,
          leagueMeta: leagueMeta,
          pointsYear: String(ctx.year)
        };
      });
    });
  }

  function loadDataFromWorkerApi(ctx, options) {
    var endpoint = resolveWorkerApiEndpoint();
    var url = new URL(endpoint, window.location.href);
    url.searchParams.set("L", String(ctx.leagueId));
    url.searchParams.set("YEAR", String(ctx.year));
    if (options && options.noCache) url.searchParams.set("NO_CACHE", "1");
    return fetchJson(url.toString(), { credentials: "omit", cache: "no-store" }).then(function (payload) {
      if (!payload || payload.ok !== true) {
        var errMsg = safeStr(payload && payload.error) || "Worker API returned an error payload";
        throw new Error(errMsg);
      }
      var teams = buildTeamsFromWorkerPayload(payload);
      if (!teams.length) throw new Error("Worker API returned no teams");
      return {
        teams: teams,
        leagueMeta: {
          capAmount: safeInt(payload.salary_cap_dollars, 0),
          franchises: Object.create(null)
        },
        pointsYear: safeStr(payload.points_year)
      };
    });
  }

  function summarizeError(err) {
    if (!err) return "unknown error";
    return safeStr(err.message || err) || "unknown error";
  }

  function loadData(ctx, options) {
    var baseLoader = useDirectMflMode()
      ? loadDataFromDirectExports(ctx)
      : loadDataFromWorkerApi(ctx, options).catch(function (workerErr) {
          return loadDataFromDirectExports(ctx).catch(function (directErr) {
            throw new Error(
              "Worker API failed (" + summarizeError(workerErr) + "). " +
              "Direct export fallback failed (" + summarizeError(directErr) + ")."
            );
          });
        });

    return baseLoader.then(function (result) {
      var teams = result.teams || [];
      ctx.pointsFallbackYear = safeStr(result && result.pointsYear);
      return Promise.all([
        loadExtensionPreviewFallbackRows(ctx && ctx.year),
        loadAcquisitionLookupRows(ctx && ctx.year),
        loadSalaryAdjustmentLedgerRows(ctx && ctx.year)
      ]).then(function (parts) {
        var extRows = parts[0] || [];
        var acquisitionRows = parts[1] || [];
        var salaryAdjustmentReportPayload = parts[2] || { loaded: false, rows: [] };
        mergeExtensionPreviewFallbackRows(teams, extRows);
        mergeAcquisitionLookupRows(teams, acquisitionRows);
        mergeReportSalaryAdjustmentsIntoTeams(
          teams,
          salaryAdjustmentReportPayload,
          ctx && ctx.year,
          safeInt(result && result.leagueMeta && result.leagueMeta.capAmount, 0)
        );
        repairTaxiContractFallbacks(teams, ctx && ctx.year);
        return hydrateTeamsWithPointsHistory(ctx, teams).then(function (years) {
          assignPositionalContractRanks(teams);
          result.teams = teams;
          result.pointYears = years && years.length ? years : buildPointYears();
          return result;
        });
      });
    });
  }

  function renderError(message) {
    if (els.teamList) {
      els.teamList.innerHTML =
        '<div class="rwb-error">' +
          escapeHtml(message) +
          '<br><br>' +
          'If this persists, verify <code>window.UPS_RWB_API</code> points at your Worker <code>/roster-workbench</code> endpoint.' +
        '</div>';
    }
    if (els.note) els.note.textContent = message;
  }

  function init() {
    state.ctx = detectContext();
    state.viewerFranchiseId = pad4(state.ctx && state.ctx.franchiseId);

    if (!state.ctx.leagueId) {
      renderSkeleton();
      renderError("Front Office could not determine league id from this page URL.");
      return;
    }

    storagePrefix = "ups:rwb:" + state.ctx.leagueId + ":" + state.ctx.year;
    restoreState();

    renderSkeleton();
    // Ensure listeners bind to the current freshly-rendered app node.
    attached = false;
    bindEvents();

    refreshData(true)
      .catch(function (err) {
        var msg = "Unable to load roster data from API exports.";
        if (err && err.message) msg += " " + err.message;
        state.loadError = msg;
        renderError(msg);
      });
  }

  window.UPS_RWB_INIT = init;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
