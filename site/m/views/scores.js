/* UPS Mobile — Live Scoring scoreboard (#scores).
   ───────────────────────────────────────────────────────────────────────
   Port of the desktop GameDay Live Scoring board (site/gameday/gameday.html)
   to mobile: My team + each opponent as tap-to-expand rows (Won/Lost/Tied by
   game state), an All-Play board, live-adjusted projections, a year/week
   filter, and tap-a-player → the MFL Detailed Results breakdown (the keyless
   /api/mfl-detailed report — first downs, sack yards lost, gross punt yards,
   per-FG distances, full IDP; MFL-exact for any week).

   Data: liveScoring (current week) + weeklyResults (any past week, keyless)
   lazy-loaded per selected week; Q/D/OUT come from the official NFL injury
   report (/api/player-status), IR/PUP/Suspended from MFL's injuries export;
   projectedScores (keyless, current week) drives the live remaining-proj blend.
   Reached via the Home "Live Scoring" tile. */
(function () {
  "use strict";
  if (!window.UPS_MOBILE) return;
  var M = window.UPS_MOBILE;
  var U = M.util;
  var DATA = M.data;
  var API = M.api;

  // SIGMA_BASE: standard deviation of the final-score MARGIN between two
  // matched-up teams, not a single team's own spread -- see the matching
  // comment in site/gameday/gameday.html (Keith 2026-09-13). Measured from
  // every real regular-season matchup margin 2023-2025 (666 games): 48.75.
  // The old 30 understated this league's real volatility by ~40%.
  var SIGMA_BASE = 49, SB_POLL_MS = 30000;

  function esc(v) { return U.escapeHtml(v); }
  function pad4(v) { return U.pad4(v); }
  function asArray(v) { return U.asArray(v); }
  function s(v) { return U.safeStr(v); }
  function fmtPts(n) { return (Math.round((Number(n) || 0) * 10) / 10).toFixed(1); }
  function ctx() { return M.state.ctx; }
  function leagueId() { return ctx().leagueId; }
  function renderRoute() { M.route.renderRoute(); }
  function playerById(pid) { return DATA.playerById(pid) || {}; }
  function nameFromMfl(raw) {
    raw = s(raw);
    var i = raw.indexOf(",");
    if (i >= 0) { var last = raw.slice(0, i).trim(), rest = raw.slice(i + 1).trim(); return rest ? rest + " " + last : last; }
    return raw;
  }

  // standard normal CDF (Abramowitz-Stegun 26.2.17)
  // ---- year/week filter + data load ----
  function sbYear() { return M.state.sbYear || ctx().year; }
  function sbWeekSel() { return M.state.sbWeek || ""; }
  // "Current week" means the week the LEAGUE is in, not MFL's liveScoring week.
  // liveScoring stays pinned on week N until week N+1's games start producing
  // scores, so from Tuesday through Thursday kickoff an unfiltered board still
  // showed last week's finals (Keith 2026-09-17: "the live scoring shows current
  // and it's showing Week 1 still even though it's week 2"). The worker's
  // resolveCurrentLineupWeek already decides this for the lineup panel and for
  // POST /api/submit-lineup, so the board asks the same source instead of
  // letting MFL pick. Past seasons, and an unresolved answer, fall back to ""
  // -- MFL's own default, exactly the old behaviour.
  function sbCurrentWeekPromise() {
    if (String(sbYear()) !== String(ctx().year)) return Promise.resolve("");
    if (M.state.lineupWeek > 0) return Promise.resolve(String(M.state.lineupWeek));
    if (!M.state._cwPromise) {
      M.state._cwPromise = fetchJson(API.workerUrl("/api/current-lineup-week")).then(function (j) {
        var w = parseInt((j && j.week) || 0, 10) || 0;
        if (w) M.state.lineupWeek = w;
        return w ? String(w) : "";
      }).catch(function () { return ""; });
    }
    return M.state._cwPromise;
  }
  // Per-season MFL league_id + shard from D1 (/api/league-years). 74598 is 2017+;
  // pre-2017 seasons live on older shards under distinct ids + are cookie-gated
  // (the worker injects the cookie + the &SERVER= shard for those).
  function loadLeagueYears() {
    if (M.state.sbLeagueYears) return Promise.resolve(M.state.sbLeagueYears);
    if (M.state._lyPromise) return M.state._lyPromise;
    M.state._lyPromise = fetchJson(API.workerUrl("/api/league-years")).then(function (d) {
      var map = {};
      asArray(d && d.years).forEach(function (y) { if (y && y.season) map[String(y.season)] = { server: s(y.server) || "www48", league_id: s(y.league_id) }; });
      M.state.sbLeagueYears = map; return map;
    }).catch(function () { M.state.sbLeagueYears = {}; return {}; });
    return M.state._lyPromise;
  }
  function sbLeagueInfo(year) {
    var m = M.state.sbLeagueYears || {};
    return m[String(year)] || { server: "www48", league_id: leagueId() };
  }
  function sbLid() { return sbLeagueInfo(sbYear()).league_id; }
  function sbExportUrl(type, week) {
    var info = sbLeagueInfo(sbYear()), lid = info.league_id, srv = info.server || "www48";
    var url = API.workerUrl("/api/mfl-export") + "?TYPE=" + encodeURIComponent(type) +
      "&L=" + encodeURIComponent(lid) + "&YEAR=" + encodeURIComponent(sbYear()) + "&JSON=1&DETAILS=1";
    if (String(lid) !== "74598") url += "&SERVER=" + encodeURIComponent(srv);   // historical shard
    if (week) url += "&W=" + encodeURIComponent(week);
    return url;
  }
  function fetchJson(url) {
    return fetch(url, { mode: "cors", credentials: "omit" }).then(function (r) { return r.json(); }).catch(function () { return null; });
  }
  // Loads liveScoring (current) + weeklyResults (historical) + schedule (live-week
  // opponents) + league (that year's names) + projectedScores (live origProj) for
  // the selected week, then picks the source. Mirrors desktop loadScoreboard.
  function loadScoreboard(force) {
    if (M.state.sb && M.state.sb.loaded && !force) { scheduleSbPoll(); return; }
    if (!M.state.sb) M.state.sb = { loaded: false };
    loadOfficialReport();   // in parallel, so a refresh lands with the scores
    Promise.all([loadLeagueYears(), sbWeekSel() ? Promise.resolve("") : sbCurrentWeekPromise()]).then(function (pre) {
    var wk = sbWeekSel() || pre[1];
    Promise.all([
      fetchJson(sbExportUrl("liveScoring", wk)),
      fetchJson(sbExportUrl("weeklyResults", wk)),
      fetchJson(sbExportUrl("schedule")),
      fetchJson(sbExportUrl("league")),
      fetchJson(sbExportUrl("projectedScores", wk)),
      fetchJson(sbExportUrl("playerScores", wk)),   // every player's actual points → positional rank
      // Kickoff times ("Sun 1:00 PM" instead of "Yet"). LAST: read by position below.
      fetchJson(sbExportUrl("nflSchedule", wk)),
      // The injury feed, refreshed WITH the scoreboard (the app-global copy is
      // read once at boot). Also LAST: read by position below.
      fetchJson(sbExportUrl("injuries"))
    ]).then(function (r) {
      var live = r[0], weekly = r[1];
      try {
        if (LS.createInjuryStore) {
          if (!M.state.injuryStore) M.state.injuryStore = LS.createInjuryStore();
          M.state.injuryStore.put(r[7], { season: sbYear() });   // bucketed by the payload's own week; an older payload never replaces a newer one
        }
      } catch (e) { /* the scoreboard just shows no designation */ }
      // SOURCE SELECTION -- the same two facts that broke the desktop board.
      // MFL returns a normal week's teams inside matchup[].franchise[] and omits
      // the top-level franchise[] entirely, so counting only franchise[] was
      // always 0 and this fell through to weeklyResults; and weeklyResults for a
      // week IN PROGRESS is a full set of matchups with every score at 0.0. The
      // scoreboard therefore read 0.0 for all twelve teams while liveScoring had
      // real points.
      var liveFr = sbLiveFranchiseCount(live);
      var weeklyHasMatchup = !!(weekly && weekly.weeklyResults && asArray(weekly.weeklyResults.matchup).length);
      var weeklyScored = weeklyHasMatchup && asArray(weekly.weeklyResults.matchup).some(function (m) {
        return asArray(m.franchise).some(function (f) { return Math.abs(parseFloat(f && f.score) || 0) > 0.001; });
      });
      var source = weeklyScored ? "weekly" : (liveFr ? "live" : (weeklyHasMatchup ? "weekly" : "live"));
      var franchises = [];
      try { franchises = asArray(r[3].league.franchises.franchise).map(function (f) { return { id: pad4(f.id), name: s(f.name) }; }); } catch (e) {}
      var proj = {};
      try { asArray(r[4].projectedScores.playerScore).forEach(function (p) { if (p && p.id) { var n = parseFloat(p.score); if (!isNaN(n)) proj[String(p.id)] = n; } }); } catch (e) {}
      var scores = {};
      try { asArray(r[5].playerScores.playerScore).forEach(function (p) { if (p && p.id) { var n = parseFloat(p.score); if (!isNaN(n)) scores[String(p.id)] = n; } }); } catch (e) {}
      var kick = LS.parseKickoffs(r[6]);
      M.state.sb = { loaded: true, kick: kick, source: source, live: live, weekly: weekly, schedule: r[2],
        franchises: franchises.length ? franchises : (M.state.franchises || []), proj: proj, scores: scores };
      try { M.state.sbAt = Date.now(); } catch (e) {}
      // proj/playerScores fetched with the SELECTED week; "" (Current) on a PAST
      // season returns an empty placeholder → re-fetch for the RESOLVED week.
      var rw = sbWeek();
      if (rw && String(rw) !== String(wk) && (!Object.keys(proj).length || !Object.keys(scores).length)) {
        Promise.all([fetchJson(sbExportUrl("projectedScores", rw)), fetchJson(sbExportUrl("playerScores", rw))]).then(function (r2) {
          var p2 = {}, s2 = {};
          try { asArray(r2[0].projectedScores.playerScore).forEach(function (p) { if (p && p.id) { var n = parseFloat(p.score); if (!isNaN(n)) p2[String(p.id)] = n; } }); } catch (e) {}
          try { asArray(r2[1].playerScores.playerScore).forEach(function (p) { if (p && p.id) { var n = parseFloat(p.score); if (!isNaN(n)) s2[String(p.id)] = n; } }); } catch (e) {}
          if (M.state.sb) {
            if (Object.keys(p2).length) M.state.sb.proj = p2;
            if (Object.keys(s2).length) { M.state.sb.scores = s2; M.state.sb._posRank = null; }
            renderRoute();
          }
        }).catch(function () {});
      }
      if (force && M.state.sbPlayerExp) loadBreakdown(M.state.sbPlayerExp, true);   // the open breakdown, with the same refresh
      renderRoute(); scheduleSbPoll();
    }).catch(function () { M.state.sb = { loaded: true, error: true }; renderRoute(); });
    });
  }
  function sbSource() { return (M.state.sb && M.state.sb.source) || "live"; }
  // Teams live in ONE of two shapes depending on the week: a top-level
  // franchise[] or inside matchup[].franchise[]. sbFranchiseRaw reads both;
  // the source test has to as well.
  // WHOSE card to show. Every candidate is validated against the real franchise
  // list: MFL hands a commissioner "0000" (the league id, not a team) and
  // pad4("0000") is truthy, so an unvalidated id sailed through as a franchise
  // that does not exist and the card came back empty with no way to pick.
  // ---- shared live-scoring core (site/shared/live_scoring.js) ----
  // These used to be hand-copied here AND in gameday.html, and had already
  // drifted apart -- injuryFactor differed between the two, and four separate
  // bugs each had to be found twice. The arithmetic and classification now live
  // in ONE place; only the markup below is mobile's own.
  var LS = window.UPSLive;
  var SN = window.UPS_SCORE_NOTE;
  function injuryFactor(st) { return LS.injuryFactor(st); }
  function injuryShort(st) { return LS.injuryShort(st); }
  function normCdf(z) { return LS.normCdf(z); }
  function winProb(a, b) { return LS.winProb(a, b, SIGMA_BASE); }
  function sbLiveFranchiseCount(live) { return LS.countLiveFranchises(live); }
  function matchupState(me, o) { return LS.matchupState(sbSource(), me, o); }
  function h2hRecord(me, opps) { return LS.h2hRecord(sbSource(), me, opps); }
  function sbFranchiseRaw(fid) {
    var sb = M.state.sb || {};
    return LS.franchiseRaw(sbSource(), sb.live, sb.weekly, fid);
  }
  function sbStarterRows(raw) { return LS.starterRows(raw); }
  function sbViewFid() {
    return LS.resolveViewFid([M.state.sbViewFid, M.state.viewerFranchiseId], sbFranchises());
  }
  function sbCompute(fid) {
    var meta = sbFranchises().filter(function (f) { return f.id === pad4(fid); })[0] || { name: pad4(fid) };
    var sb = M.state.sb || {};
    var rep = officialReport();
    return LS.computeTeam(pad4(fid), meta.name, {
      source: sbSource(), live: sb.live, weekly: sb.weekly,
      injuryOf: function (pid) { return boardStatusFor(rep, pid); },
      projOf: projFor,
      metaOf: function (pid) {
        var pm = playerById(pid) || {};
        return { name: nameFromMfl(pm.name) || pid, pos: s(pm.position).toUpperCase(), nfl: s(pm.team) };
      }
    });
  }

  function sbLive() { return (M.state.sb && M.state.sb.live && M.state.sb.live.liveScoring) || null; }
  function sbWeekly() { return (M.state.sb && M.state.sb.weekly && M.state.sb.weekly.weeklyResults) || null; }
  function sbFranchises() { return (M.state.sb && M.state.sb.franchises) || M.state.franchises || []; }
  function projFor(pid) { var m = (M.state.sb && M.state.sb.proj) || {}; var v = m[String(pid)]; return v == null ? 0 : v; }
  function sbWeek() {
    if (sbSource() === "weekly") { var wr = sbWeekly(); return wr ? String(wr.week || sbWeekSel() || "") : (sbWeekSel() || ""); }
    var ls = sbLive(); return ls ? String(ls.week || "") : (sbWeekSel() || "");
  }
  // MFL's designation for a player, read for the season and week the board is
  // SHOWING -- from the same season+week store the desktop Game Day reads, never
  // from "whatever the app-global feed last said" (a phone left open across a
  // week boundary used to keep showing last week's Out). The board keeps only
  // its ROSTER kinds (boardStatusFor below).
  function injStatusFor(pid) {
    return LS.injuryStatusFor({ store: M.state.injuryStore, overrides: window.UPS_INJURY_OVERRIDES, season: sbYear(), week: sbWeek() }, pid);
  }
  // What the board tags and discounts by (Keith 2026-10-12; kept on purpose 2026-10-15):
  // Live Scoring is the ONE screen that does NOT use the MFL-first resolver the Stats →
  // Players list, search, the player sheet, Lineup and desktop Game Day show. Its tags
  // and its injury discounts feed live projections and win odds, so only the official
  // report may move them; a preliminary or lapsed MFL tag must not.
  //   • Q / D / OUT: this week's OFFICIAL NFL injury report (/api/player-status
  //     via UPS_MOBILE_PLAYER_STATUS.currentReport). MFL's own Q/D/Out are never
  //     shown or used here: its export keeps them for weeks after they lapse. While the
  //     report is loading, stale, unavailable or for another week, no player
  //     gets a Q/D/OUT tag or an injury discount, and a line says so.
  //   • IR / IR-R / PUP / NFI / Suspended / Holdout / Retired: MFL's roster
  //     designations, read and treated exactly as before (tag, no remaining
  //     projection). Same list the worker's roster feed keeps.
  var MFL_ROSTER_KINDS = { "IR": 1, "IR-R": 1, "IR-PUP": 1, "IR-NFI": 1, "SUSPENDED": 1, "HOLDOUT": 1, "RETIRED": 1 };
  // "ok" (with statusOf) only when the report is for the season+week shown;
  // it is read for the current season only.
  function officialReport() {
    var PS = window.UPS_MOBILE_PLAYER_STATUS;
    if (!PS || !PS.currentReport || String(sbYear()) !== String(ctx().year)) return { state: "unavailable" };
    var r = PS.currentReport();
    if (r.state === "ok" && (String(r.season) !== String(sbYear()) || String(r.week) !== String(sbWeek()))) return { state: "unavailable" };
    return r;
  }
  function boardStatusFor(rep, pid) {
    var mfl = injStatusFor(pid);
    if (MFL_ROSTER_KINDS[mfl]) return mfl;
    return rep.state === "ok" ? LS.injuryToken(rep.statusOf(pid)) : "";
  }
  // One read shared with the Stats list and the sheet (cached 5 min); repaints
  // once a read changes what the board can say.
  var psWait = false;
  function loadOfficialReport() {
    var PS = window.UPS_MOBILE_PLAYER_STATUS;
    if (!PS || psWait || String(sbYear()) !== String(ctx().year)) return;
    var sig = function () { var r = officialReport(); return r.state + ":" + (r.at || ""); }, before = sig();
    psWait = true;
    PS.load(ctx().year).then(function () {
      psWait = false;
      if (sig() !== before && M.state.sb && M.state.sb.loaded && M.route.currentRoute().split("/")[0] === "scores") renderRoute();
    });
  }
  // The one line when a live board can't take Q/D/OUT from the report (the
  // Stats list's wording). A final week shows no designation at all.
  function officialNote() {
    if (sbSource() !== "live") return "";
    var st = officialReport().state;
    if (st === "ok") return "";
    return '<div class="ups-m-sb-note">' + (st === "loading"
      ? "Checking this week’s injury report — no Q/D/OUT tags or injury discounts until it’s read."
      : "Injury report unavailable, so no Q/D/OUT tags or injury discounts — no tag doesn’t mean healthy.") + "</div>";
  }
  function anyGameLive() {
    if (sbSource() !== "live") return false;
    var ls = sbLive(); if (!ls) return false;
    // A normal week nests its teams under matchup[].franchise[] and sends no top-level franchise[]: without reading both, a game in progress
    // looked like none, so the 30-second refresh (and the LIVE tag) never ran.
    var teams = asArray(ls.franchise);
    asArray(ls.matchup).forEach(function (m) { teams = teams.concat(asArray(m && m.franchise)); });
    return teams.some(function (f) { return f && parseInt(f.playersCurrentlyPlaying, 10) > 0; });
  }
  // Per-franchise computed line. Live → projection blend; weekly → final.
  // Game state: "pre" (none started) | "live" | "final". Weekly is always final.
  // Outcome pill from ACTUAL scores: final → Won/Lost/Tied; live → Winning/
  // Losing/Tied; pre-game → none.
  function outcomePill(me, o) {
    var st = matchupState(me, o);
    if (st === "pre") return "";
    if (Math.abs(me.live - o.live) < 0.001) return '<span class="ups-m-sb-pill tie">Tied</span>';
    var ahead = me.live > o.live;
    if (st === "final") return ahead ? '<span class="ups-m-sb-pill win">Won</span>' : '<span class="ups-m-sb-pill lose">Lost</span>';
    return ahead ? '<span class="ups-m-sb-pill win">Winning</span>' : '<span class="ups-m-sb-pill lose">Losing</span>';
  }
  // This-week head-to-head record (the UPS double/triple-header result) — W-L[-T]
  // across the viewer's opponents, by actual score. Pre-game matchups skipped.
  function teamFinal(team) {
    if (sbSource() === "weekly") return true;
    return !!(team.starters && team.starters.length && team.starters.every(function (x) { return x.done; }));
  }
  // Single-team game state: "pre" | "live" | "final" — drives live-blend vs orig proj.
  function teamState(team) {
    if (sbSource() === "weekly") return "final";
    var ss = team.starters || [];
    if (!ss.length) return "pre";
    if (!ss.some(function (x) { return x.done || x.playing; })) return "pre";
    return ss.every(function (x) { return x.done; }) ? "final" : "live";
  }
  // Same table as UPSLive.posGroup; the scoreboard already depends on that
  // module, so one copy instead of two that could drift.
  function posGroup(pos) { return LS.posGroup(pos); }
  // Positional-group rank by ACTUAL points that week (from playerScores). Cached.
  function sbPosRank(pid) {
    if (!M.state.sb) return null;
    if (!M.state.sb._posRank) {
      var scores = M.state.sb.scores || {}, byG = {};
      Object.keys(scores).forEach(function (id) {
        var pm = playerById(id) || {}; var g = posGroup(pm.position);
        if (!g || g === "OTH") return;
        (byG[g] = byG[g] || []).push({ id: id, pts: scores[id] });
      });
      var map = {};
      Object.keys(byG).forEach(function (g) {
        byG[g].sort(function (a, b) { return b.pts - a.pts; });
        byG[g].forEach(function (x, i) { map[x.id] = { group: g, rank: i + 1 }; });
      });
      M.state.sb._posRank = map;
    }
    return M.state.sb._posRank[String(pid)] || null;
  }
  function sbOpponents() {
    var opps = [], meId = sbViewFid();
    if (sbSource() === "weekly") {
      var wr = sbWeekly();
      if (wr) asArray(wr.matchup).forEach(function (m) {
        var fr = asArray(m.franchise).map(function (f) { return pad4(f.id); });
        if (fr.indexOf(meId) >= 0) fr.forEach(function (id) { if (id !== meId && opps.indexOf(id) < 0) opps.push(id); });
      });
      return opps;
    }
    var sched = M.state.sb && M.state.sb.schedule && M.state.sb.schedule.schedule, wk = sbWeek();
    if (sched) {
      var wrow = asArray(sched.weeklySchedule).filter(function (w) { return String(w.week) === wk; })[0];
      if (wrow) asArray(wrow.matchup).forEach(function (m) {
        var fr = asArray(m.franchise).map(function (f) { return pad4(f.id); });
        if (fr.indexOf(meId) >= 0) fr.forEach(function (id) { if (id !== meId) opps.push(id); });
      });
    }
    if (!opps.length) {
      var ls = sbLive();
      if (ls) asArray(ls.matchup).forEach(function (m) {
        var fr = asArray(m.franchise).map(function (f) { return pad4(f.id); });
        if (fr.indexOf(meId) >= 0) fr.forEach(function (id) { if (id !== meId && opps.indexOf(id) < 0) opps.push(id); });
      });
    }
    return opps;
  }
  function scheduleSbPoll() {
    if (M.state.sbTimer) { clearTimeout(M.state.sbTimer); M.state.sbTimer = null; }
    if (M.route.currentRoute().split("/")[0] !== "scores") return;
    try { if (document.hidden) return; } catch (e) {}
    if (!anyGameLive()) return;
    M.state.sbTimer = setTimeout(function () { loadScoreboard(true); }, SB_POLL_MS);
  }

  // ---- per-player breakdown (reuse the keyless /api/mfl-detailed) ----
  function mflPlayerUrl(pid) {
    var wk = sbWeek(), info = sbLeagueInfo(sbYear());
    return "https://" + (info.server || "www48") + ".myfantasyleague.com/" + encodeURIComponent(sbYear()) + "/player?L=" + encodeURIComponent(info.league_id) +
      "&P=" + encodeURIComponent(pid) + (wk ? "&W=" + encodeURIComponent(wk) : "");
  }
  function bdKey(pid) { return sbYear() + ":" + (sbWeek() || "") + ":" + pid; }
  // Parity batch item 1 (Keith 2026-12-06): an open breakdown is read again with each refresh, keeping its lines on screen; one read while a
  // game ran is read again on reopening after a minute. A refresh that fails keeps the lines and says so.
  function loadBreakdown(pid, refresh) {
    if (!M.state.sbBd) M.state.sbBd = {};
    var key = bdKey(pid), have = M.state.sbBd[key];
    if (have && (have.loading || have.busy)) return;
    var kept = have && !have.error ? have : null;
    if (kept && !refresh && !(kept.running && Date.now() - kept.at > 60000)) return;
    if (!kept && have && !refresh) return;
    if (kept) kept.busy = true; else M.state.sbBd[key] = { loading: true };
    var wk = sbWeek(), running = anyGameLive();
    fetch(API.workerUrl("/api/mfl-detailed") + "?L=" + encodeURIComponent(sbLid()) +
      "&YEAR=" + encodeURIComponent(sbYear()) + "&P=" + encodeURIComponent(pid) + (wk ? "&W=" + encodeURIComponent(wk) : ""),
      { mode: "cors", credentials: "omit" })
      .then(function (r) { return r.json(); })
      // Validate on the lines array — the worker returns a catch-all {ok:true}
      // for unknown /api paths; a real DNP returns lines:[] (still an array).
      .then(function (d) {
        if (d && Array.isArray(d.lines)) { d.at = Date.now(); d.running = running; M.state.sbBd[key] = d; }
        else if (kept) { kept.busy = false; kept.failed = true; }
        else M.state.sbBd[key] = { error: true };
        renderRoute();
      })
      .catch(function () { if (kept) { kept.busy = false; kept.failed = true; } else M.state.sbBd[key] = { error: true }; renderRoute(); });
  }
  // Re-express raw breakdown lines: duplicate yardage line → milestone bonus;
  // AGGREGATE TDs by type+tier ("2 Passing TD (1-49 yd)" = +12) + 50+ bonus line;
  // DROP 0-point lines. Totals preserved. (Mirror of the desktop version.)
  var YARD_MS = { Rushing: [100, 150, 200, 250], Receiving: [100, 150, 200], Passing: [300, 375, 425] };
  function transformLines(lines) {
    var seenYd = {}, agg = {}, out = [];
    (lines || []).forEach(function (l) {
      var stat = String(l.stat || ""), pts = Number(l.points) || 0;
      var td = stat.match(/^(\d+)\s*yd\s+(.+?)\s+TD$/i);
      if (td) {
        var len = parseInt(td[1], 10), type = td[2], fifty = len >= 50, tier = fifty ? "50+" : "1-49";
        var bk = "B|" + type + "|" + tier;
        if (!agg[bk]) { agg[bk] = { count: 0, points: 0, stat: type + " TD (" + tier + " yd)" }; out.push({ ref: bk }); }
        agg[bk].count++; agg[bk].points += fifty ? (pts - 1) : pts;
        if (fifty) {
          var nk = "N|" + type;
          if (!agg[nk]) { agg[nk] = { count: 0, points: 0, stat: "Bonus 50+ yd " + type + " TD", bonus: true }; out.push({ ref: nk }); }
          agg[nk].count++; agg[nk].points += 1;
        }
        return;
      }
      var yd = stat.match(/^(\d+)\s+(Rushing|Receiving|Passing)\s+Yards$/i);
      if (yd) {
        var kind = yd[2].charAt(0).toUpperCase() + yd[2].slice(1).toLowerCase();
        if (seenYd[kind]) {
          var val = parseInt(yd[1], 10), ms = YARD_MS[kind] || [], thr = 0;
          ms.forEach(function (m) { if (val >= m) thr = m; });
          out.push({ points: pts, stat: "Bonus " + (thr || "") + "+ " + kind + " Yards", bonus: true });
        } else { seenYd[kind] = true; out.push({ points: pts, stat: stat }); }
        return;
      }
      out.push({ points: pts, stat: stat });
    });
    return out.map(function (e) {
      if (!e.ref) return e;
      var a = agg[e.ref];
      return { points: a.points, stat: a.count + " " + a.stat, bonus: a.bonus };
    }).filter(function (e) { return Math.round((Number(e.points) || 0) * 100) !== 0; });
  }
  // One projected finish for the player: the row's, built on the live score (site/shared/score_note.js).
  function projLine(p) {
    var n = SN.sheet(p);
    return '<div class="ups-m-sb-bd-exp' + (n.good == null ? "" : n.good ? " p" : " n") + '">' + esc(n.text) + '</div>';
  }
  function breakdownBlock(p) {
    var d = (M.state.sbBd || {})[bdKey(p.pid)];
    var full = '<a href="' + esc(mflPlayerUrl(p.pid)) + '" target="_blank" rel="noopener">Full profile ↗</a>';
    var inner;
    if (!d || d.loading) inner = '<div class="ups-m-sb-bd-loading">Loading breakdown…</div>';
    else if (d.error) inner = '<div class="ups-m-sb-bd-msg">Couldn’t load the breakdown. ' + full + '</div>';
    else {
      var lines = d.lines || [], pl = d.player || {}, game = SN.gameLine(pl.game || pl.score);
      var head = game ? '<div class="ups-m-sb-bd-game">' + esc(game) + '</div>' : '';
      if (!lines.length) {
        // Before kickoff "no scoring stats" is both obvious and useless -- the
        // projection is the only thing worth showing then.
        var emptyMsg = (p && p.yet) ? 'Has not played yet.'
          : 'No scoring stats for ' + esc(sbYear()) + (sbWeek() ? ' Week ' + esc(sbWeek()) : '') + '.';
        inner = head + '<div class="ups-m-sb-bd-msg">' + emptyMsg + '</div>' +
          projLine(p) +
          '<div class="ups-m-sb-bd-foot"><span>MFL Detailed Results</span>' + full + '</div>';
      } else {
        var rows = transformLines(lines).map(function (l) {
          var pos = (Number(l.points) || 0) >= 0;
          return '<div class="ups-m-sb-bd-line' + (l.bonus ? " bonus" : "") + '"><span class="st">' + esc(l.stat) + '</span>' +
            '<span class="pt ' + (pos ? "p" : "n") + '">' + (pos ? "+" : "") + fmtPts(l.points) + '</span></div>';
        }).join("");
        var subtotal = d.subtotal != null ? d.subtotal : lines.reduce(function (a, l) { return a + (Number(l.points) || 0); }, 0);
        var gap = SN.gap(p, subtotal);
        inner = head + '<div class="ups-m-sb-bd-lines">' + rows + '</div>' +
          '<div class="ups-m-sb-bd-sub"><span>Subtotal</span><span>' + fmtPts(subtotal) + '</span></div>' +
          (gap ? '<div class="ups-m-sb-bd-exp warn">' + esc(gap) + '</div>' : '') +
          (d.failed ? '<div class="ups-m-sb-bd-exp warn">' + esc(SN.staleAt(d.at)) + '</div>' : '') +
          projLine(p) +
          '<div class="ups-m-sb-bd-foot"><span>MFL Detailed Results</span>' + full + '</div>';
      }
    }
    return '<div class="ups-m-sb-bd">' + inner + '</div>';
  }

  // ---- roster list (expanded under a team row) ----
  // Roster order: "pos" = grouped by position in lineup order (default);
  // "pts" = one list by projected finish, the original order. Per device.
  var SB_ORDER_KEY = "ups_m_sb_order_v1";
  function sbOrder() {
    if (!M.state.sbOrder) {
      var v = ""; try { v = localStorage.getItem(SB_ORDER_KEY) || ""; } catch (_) {}
      M.state.sbOrder = (v === "pts") ? "pts" : "pos";
    }
    return M.state.sbOrder;
  }
  function setSbOrder(v) {
    M.state.sbOrder = (v === "pts") ? "pts" : "pos";
    try { localStorage.setItem(SB_ORDER_KEY, M.state.sbOrder); } catch (_) {}
  }
  // Starters / Bench flip (Keith 2026-09-13: "a button to show the bench as a
  // flip on then back to starters thing"), mirrors gameday.html's
  // sbRosterView. Bench rows never touch a team's live/projFinal/remaining --
  // comparison only.
  var SB_ROSTER_VIEW_KEY = "ups_m_sb_rosterview_v1";
  function sbRosterView() {
    if (!M.state.sbRosterView) {
      var v = ""; try { v = localStorage.getItem(SB_ROSTER_VIEW_KEY) || ""; } catch (_) {}
      M.state.sbRosterView = (v === "bench") ? "bench" : "starters";
    }
    return M.state.sbRosterView;
  }
  function setSbRosterView(v) {
    M.state.sbRosterView = (v === "bench") ? "bench" : "starters";
    try { localStorage.setItem(SB_ROSTER_VIEW_KEY, M.state.sbRosterView); } catch (_) {}
  }
  function rosterList(team) {
    var view = sbRosterView();
    var list = view === "bench" ? (team.bench || []) : team.starters;
    var flip = '<div class="ups-m-sb-order"><span>View</span><span class="ups-m-sb-toggle">' +
      '<button type="button" data-sbrosterview="starters"' + (view === "starters" ? ' class="on"' : '') + '>Starters</button>' +
      '<button type="button" data-sbrosterview="bench"' + (view === "bench" ? ' class="on"' : '') + '>Bench</button></span></div>';
    if (!list.length) {
      return flip + '<div class="ups-m-sb-ros-empty">' +
        (view === "bench" ? "No bench players scored." : "No starters scored.") + '</div>';
    }
    function rowHtml(p) {
      var st = p.done ? '<span class="st done">Final</span>'
        : p.playing ? '<span class="st now">● ' + Math.ceil(p.gsr / 60) + "'</span>"
        : '<span class="st yet">' + esc(LS.kickoffLabel(M.state.sb && M.state.sb.kick && M.state.sb.kick[String(p.nfl || "").toUpperCase()]) || "Yet") + '</span>';
      var inj = injuryShort(p.status) ? ' <span class="ups-m-sb-inj">' + esc(injuryShort(p.status)) + '</span>' : "";
      var open = M.state.sbPlayerExp === p.pid;
      var rk = sbPosRank(p.pid);
      var rkBadge = rk ? ' <span class="ups-m-sb-prank">' + esc(rk.group) + '#' + rk.rank + '</span>' : '';
      var row = '<div class="ups-m-sb-pl' + (open ? " open" : "") + '" data-bd-pid="' + esc(p.pid) + '">' +
        '<span class="ups-m-sb-pl-caret">' + (open ? "▾" : "▸") + '</span>' +
        '<span class="ups-m-sb-pl-id"><span class="nm">' + esc(p.name) + rkBadge + inj + '</span>' +
          '<span class="meta">' + esc(p.pos || "—") + ' · ' + esc(p.nfl || "—") + ' · ' + st + '</span></span>' +
        '<span class="ups-m-sb-pl-pts">' + fmtPts(p.live) + '<small>' + esc(SN.row(p)) + '</small></span>' +
      '</div>';
      if (open) row += breakdownBlock(p);
      return row;
    }
    var order = sbOrder();
    var toggle = '<div class="ups-m-sb-order"><span>Order</span><span class="ups-m-sb-toggle">' +
      '<button type="button" data-sborder="pos"' + (order === "pos" ? ' class="on"' : '') + '>Position</button>' +
      '<button type="button" data-sborder="pts"' + (order === "pts" ? ' class="on"' : '') + '>Points</button></span></div>';
    var body = order === "pos"
      ? LS.groupStarters(list).map(function (g) {
          return '<div class="ups-m-sb-grp"><span>' + esc(g.label) + '<small>' + g.rows.length + '</small></span>' +
            '<span>' + fmtPts(g.live) + '</span></div>' + g.rows.map(rowHtml).join("");
        }).join("")
      : list.map(rowHtml).join("");
    return flip + toggle + body;
  }

  // ---- year/week controls ----
  function weekControls() {
    var cy = parseInt(ctx().year, 10) || (new Date()).getFullYear(), years = [];
    // Floor at 2020 — earliest season MFL has weeklyResults for L=74598.
    var lyMap = M.state.sbLeagueYears;
    if (lyMap && Object.keys(lyMap).length) {
      years = Object.keys(lyMap).sort(function (a, b) { return Number(b) - Number(a); });
    } else {
      for (var y = cy; y >= 2017; y--) years.push(y);   // keyless fallback until the D1 map loads
    }
    var ySel = '<select class="ups-m-sb-sel" id="ups-m-sb-year">' + years.map(function (y) {
      return '<option value="' + y + '"' + (String(y) === String(sbYear()) ? " selected" : "") + '>' + y + '</option>';
    }).join("") + '</select>';
    var wOpts = '<option value="">Current</option>';
    for (var w = 1; w <= 18; w++) wOpts += '<option value="' + w + '"' + (String(w) === String(sbWeekSel()) ? " selected" : "") + '>Week ' + w + '</option>';
    var curT = sbViewFid();
    var tOpts = sbFranchises().map(function (f) {
      return '<option value="' + esc(pad4(f.id)) + '"' + (pad4(f.id) === curT ? " selected" : "") + '>' + esc(f.name) + '</option>';
    }).join("");
    return '<div class="ups-m-sb-controls">' + ySel +
      '<select class="ups-m-sb-sel" id="ups-m-sb-week">' + wOpts + '</select>' +
      (tOpts ? '<select class="ups-m-sb-sel" id="ups-m-sb-team">' + tOpts + '</select>' : '') + '</div>';
  }
  function resetSb() { M.state.sb = null; M.state.sbExpand = null; M.state.sbApExpand = null; M.state.sbPlayerExp = null; renderRoute(); }

  function projReady() { return SN.ready(M.state.sb && M.state.sb.proj); }
  function projPts(v) { return projReady() ? fmtPts(v) : "–"; }

  // ---- team row (Me or opponent) ----
  function teamRow(team, isMe, me, opps) {
    var open = M.state.sbExpand === (isMe ? "me" : team.fid);
    var caret = '<span class="ups-m-sb-caret">' + (open ? "▾" : "▸") + '</span>';
    var main, sub = "";
    if (isMe) {
      // H2H record (double/triple-header result) + ORIGINAL proj once my week is final.
      var h2h = (opps && opps.length) ? h2hRecord(me, opps) : null;
      var h2hChip = h2h ? ' <span class="ups-m-sb-h2h">H2H ' + esc(h2h.str) + '</span>' : '';
      // Live games → live-blend; pre-game or final → ORIGINAL proj (ties to lineup).
      var meLive = teamState(me) === "live";
      var meProjLbl = (meLive ? 'proj ' : 'orig proj ') + projPts(meLive ? team.projFinal : team.origProj);
      main = caret +
        '<span class="ups-m-sb-team"><span class="lbl">' +
          (sbViewFid() === M.state.viewerFranchiseId ? "My" : "Viewing") + '</span> ' + esc(team.name) + h2hChip + '</span>' +
        '<span class="ups-m-sb-num">' + fmtPts(team.live) + '<small>' + meProjLbl + '</small></span>';
    } else {
      var live = matchupState(me, team) === "live", pill = outcomePill(me, team), projLine;
      if (!projReady()) {
        projLine = (live ? 'proj ' : 'orig proj ') + '–';   // no projections: no totals, margin or win odds
      } else if (live) {
        var margin = me.projFinal - team.projFinal, wpPct = Math.round(winProb(me, team) * 100);
        projLine = 'proj ' + fmtPts(me.projFinal) + ' – ' + fmtPts(team.projFinal) + ' (' + (margin >= 0 ? "+" : "") + fmtPts(margin) + ')';
        sub = '<div class="ups-m-sb-wp"><div class="ups-m-sb-wpbar"><div class="fill" style="width:' + wpPct + '%"></div></div><span class="wpn">' + wpPct + '%</span></div>';
      } else {
        projLine = 'orig proj ' + fmtPts(me.origProj) + ' – ' + fmtPts(team.origProj);   // pre/final → orig proj, no bar
      }
      main = caret +
        '<span class="ups-m-sb-team"><span class="lbl">vs</span> ' + esc(team.name) + (pill ? " " + pill : "") + '</span>' +
        '<span class="ups-m-sb-num">' + fmtPts(me.live) + ' – ' + fmtPts(team.live) + '<small>' + projLine + '</small></span>';
    }
    return '<div class="ups-m-sb-row' + (isMe ? " mine" : "") + '">' +
      '<div class="ups-m-sb-row-tap" data-sbexp="' + (isMe ? "me" : esc(team.fid)) + '"><div class="ups-m-sb-row-main">' + main + '</div>' + sub + '</div>' +
      (open ? '<div class="ups-m-sb-ros">' + rosterList(team) + '</div>' : '') +
    '</div>';
  }

  function render(mount) {
    var head = '<section class="ups-m-section-head"><div class="ups-m-kicker">Game Day</div><h1>Live Scoring</h1></section>';
    if (!M.state.sb || !M.state.sb.loaded) {
      mount.innerHTML = head + weekControls() + '<div class="ups-m-stub"><div>Loading scoring…</div></div>';
      bindControls(mount);
      loadScoreboard();
      return;
    }
    var nativeUrl = "https://" + (sbLeagueInfo(sbYear()).server || "www48") + ".myfantasyleague.com/" + encodeURIComponent(sbYear()) + "/ajax_ls?L=" + encodeURIComponent(sbLid());
    if (M.state.sb.error) {
      mount.innerHTML = head + weekControls() +
        '<div class="ups-m-stub"><div>No scoring data for ' + esc(sbYear()) + (sbWeekSel() ? " Week " + esc(sbWeekSel()) : " the current week") + '. Pick another week.</div></div>';
      bindControls(mount);
      return;
    }
    loadOfficialReport();   // a read gone stale since the last poll refreshes
    var me = sbCompute(sbViewFid());
    var opps = sbOpponents().map(function (id) { return sbCompute(id); });
    var wk = sbWeek();
    var statusTag = anyGameLive() ? '<span class="ups-m-sb-livedot">● LIVE</span>'
      : (sbSource() === "weekly" ? '<span class="ups-m-sb-final">Final</span>' : '');
    var updated = "";
    try { if (M.state.sbAt) updated = "updated " + Math.max(0, Math.round((Date.now() - M.state.sbAt) / 1000)) + "s ago"; } catch (e) {}
    var top = '<div class="ups-m-sb-top"><span class="wk">' + esc(sbYear()) + ' · Week ' + esc(wk) + ' · ' + esc(me.name) + '</span>' +
      '<div class="ups-m-sb-meta">' + statusTag + esc(updated) +
      '<button type="button" id="ups-m-sb-refresh" class="ups-m-sb-refresh" title="Refresh live scoring now">↻</button></div></div>';

    var meRow = teamRow(me, true, me, opps);
    var oppRows = opps.length
      ? opps.map(function (o) { return teamRow(o, false, me); }).join("")
      : '<div class="ups-m-sb-note">No head-to-head opponent this week (bye) — your All-Play result still counts below.</div>';

    // All-Play board (every team with data, sorted by the toggle metric).
    var sbView = M.state.sbView || "proj";
    var all = sbFranchises().map(function (f) { return sbCompute(f.id); }).filter(function (x) { return x.hasData; });
    var metricOf = function (x) { return sbView === "live" || !projReady() ? x.live : x.projFinal; };
    all.sort(function (a, b) { return metricOf(b) - metricOf(a); });
    var apRows = all.map(function (x, i) {
      var beat = all.filter(function (y) { return y.fid !== x.fid && metricOf(y) < metricOf(x); }).length;
      var tied = all.filter(function (y) { return y.fid !== x.fid && metricOf(y) === metricOf(x); }).length;
      var mine = x.fid === sbViewFid();
      var apOpen = M.state.sbApExpand === x.fid;
      return '<div class="ups-m-sb-ap-row tap' + (mine ? " mine" : "") + (apOpen ? " open" : "") + '" data-apexp="' + esc(x.fid) + '">' +
        '<span class="rk">' + (i + 1) + '</span><span class="nm"><span class="ups-m-sb-apcaret">' + (apOpen ? "▾" : "▸") + '</span>' + esc(x.name) + '</span>' +
        '<span class="lv">' + fmtPts(x.live) + '</span><span class="pj">' + projPts(x.projFinal) + '</span>' +
        '<span class="bt">' + beat + '–' + (all.length - 1 - beat - tied) + (tied ? "–" + tied : "") + '</span></div>' +
        // Same starters list the head-to-head rows open, under the tapped team.
        (apOpen ? '<div class="ups-m-sb-ros ups-m-sb-ap-ros">' + rosterList(x) + '</div>' : '');
    }).join("");
    var allplay = '<div class="ups-m-sb-sec">All-Play board' +
      '<span class="ups-m-sb-toggle"><button type="button" data-sbview="proj"' + (sbView === "proj" ? ' class="on"' : '') + '>Proj</button>' +
      '<button type="button" data-sbview="live"' + (sbView === "live" ? ' class="on"' : '') + '>Live</button></span></div>' +
      '<div class="ups-m-sb-ap"><div class="ups-m-sb-ap-row head"><span class="rk">#</span><span class="nm">Team</span><span class="lv">Live</span><span class="pj">Proj</span><span class="bt">All-Play</span></div>' + apRows + '</div>';

    mount.innerHTML = head + weekControls() + top + officialNote() +
      '<div class="ups-m-sb-sec">My Week</div>' + meRow + oppRows +
      allplay +
      '<div class="ups-m-sb-actions"><a href="' + esc(nativeUrl) + '" target="_blank" rel="noopener">MFL Live Scoring ↗</a></div>';
    bindControls(mount);
    bindRows(mount);
    bindSbRefresh(mount);
    scheduleSbPoll();
  }

  function bindControls(mount) {
    var yEl = mount.querySelector("#ups-m-sb-year");
    if (yEl) yEl.addEventListener("change", function () { M.state.sbYear = yEl.value; resetSb(); });
    var tEl = mount.querySelector("#ups-m-sb-team");
    // Switching team is a re-render only -- the payload already holds all twelve.
    if (tEl) tEl.addEventListener("change", function () {
      M.state.sbViewFid = tEl.value; M.state.sbExpand = null; M.state.sbApExpand = null; M.state.sbPlayerExp = null; M.renderRoute();
    });
    var wEl = mount.querySelector("#ups-m-sb-week");
    if (wEl) wEl.addEventListener("change", function () { M.state.sbWeek = wEl.value; resetSb(); });
  }
  // Manual refresh (mirrors gameday.html's bindSbRefresh / gd-sb-refresh fix,
  // 2026-09-13 — Keith: "i don't see it on the mobile app"). loadScoreboard()
  // memoizes on M.state.sb.loaded and only refetches when called with
  // force=true; previously only the internal 30s poll timer (scheduleSbPoll)
  // ever did that, so nothing tappable on mobile could force a refresh.
  function bindSbRefresh(mount) {
    var b = mount.querySelector("#ups-m-sb-refresh");
    if (!b) return;
    b.addEventListener("click", function () {
      if (b.disabled) return;
      b.disabled = true;
      loadScoreboard(true);
    });
  }
  function bindRows(mount) {
    var rows = mount.querySelectorAll("[data-sbexp]");
    for (var i = 0; i < rows.length; i++) {
      rows[i].addEventListener("click", (function (el) {
        return function () {
          var id = el.getAttribute("data-sbexp");
          M.state.sbExpand = (M.state.sbExpand === id) ? null : id;
          M.state.sbPlayerExp = null;
          renderRoute();
        };
      })(rows[i]));
    }
    var pls = mount.querySelectorAll(".ups-m-sb-pl[data-bd-pid]");
    for (var j = 0; j < pls.length; j++) {
      pls[j].addEventListener("click", (function (el) {
        return function (e) {
          if (e.target.closest && e.target.closest("a")) return;  // let the Full-profile link work
          var pid = el.getAttribute("data-bd-pid");
          if (M.state.sbPlayerExp === pid) { M.state.sbPlayerExp = null; renderRoute(); return; }
          M.state.sbPlayerExp = pid;
          loadBreakdown(pid);
          renderRoute();
        };
      })(pls[j]));
    }
    var od = mount.querySelectorAll("[data-sborder]");
    for (var o = 0; o < od.length; o++) {
      od[o].addEventListener("click", (function (el) {
        return function (e) { e.stopPropagation(); setSbOrder(el.getAttribute("data-sborder")); renderRoute(); };
      })(od[o]));
    }
    var rv = mount.querySelectorAll("[data-sbrosterview]");
    for (var rvi = 0; rvi < rv.length; rvi++) {
      rv[rvi].addEventListener("click", (function (el) {
        return function (e) { e.stopPropagation(); setSbRosterView(el.getAttribute("data-sbrosterview")); renderRoute(); };
      })(rv[rvi]));
    }
    // All-Play: tap a team to open its starters, like the head-to-head rows.
    var ap = mount.querySelectorAll("[data-apexp]");
    for (var a = 0; a < ap.length; a++) {
      ap[a].addEventListener("click", (function (el) {
        return function () {
          var id = el.getAttribute("data-apexp");
          M.state.sbApExpand = (M.state.sbApExpand === id) ? null : id;
          M.state.sbPlayerExp = null;
          renderRoute();
        };
      })(ap[a]));
    }
    var tg = mount.querySelectorAll("[data-sbview]");
    for (var k = 0; k < tg.length; k++) {
      tg[k].addEventListener("click", (function (el) {
        return function () { M.state.sbView = el.getAttribute("data-sbview"); renderRoute(); };
      })(tg[k]));
    }
  }

  M.route.registerView("scores", render);
})();
