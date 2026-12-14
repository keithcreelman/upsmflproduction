/* UPS 2027 Scores (R15). TEST TARGET ONLY. Keith 2026-11-28: "Live scoring needs to be accessible from Home Screen but if also League then do it".
   Home gets a Live scoring card; League gets Scores beside Trades. The screen is the current phone app's scoreboard (site/m/views/scores.js) in the
   2.0 look: the viewed team against each of its opponents this week (UPS plays three a week), live points, the live-adjusted projection and win
   odds, a head-to-head view by position, the team's lineup, and the All-Play board.
   Every number comes from site/shared/live_scoring.js (window.UPSLive), the ONE implementation Game Day and the current phone app already use:
   which payload to read, team totals (starters only), the live projection, win odds (sigma 49, as the phone app) and Won / Lost / Winning. This
   file only draws; it has no network code. */
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(req ? require("./format.js") : root.UPS2027.format, req ? require("./photo.js") : root.UPS2027.photo);
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.scores = api; }
})(typeof self !== "undefined" ? self : this, function (F, PH) {
  "use strict";
  var esc = F.esc;
  var SIGMA = 49;   // the phone app's SIGMA_BASE (site/m/views/scores.js, Keith 2026-09-13: measured from 666 real matchup margins)
  function LSmod() { var g = typeof self !== "undefined" ? self : this; return (g && g.UPSLive) || null; }
  function f1(n) { return (Math.round((Number(n) || 0) * 10) / 10).toFixed(1); }
  function pad4(x) { var s = String(x == null ? "" : x).replace(/\D/g, ""); return s ? ("0000" + s).slice(-4) : ""; }
  function arr(x) { return x == null ? [] : Array.isArray(x) ? x : [x]; }
  function short(n) { var s = String(n || ""), i = s.indexOf(" "); return i > 0 ? s.charAt(0) + ". " + s.slice(i + 1) : s; }
  function btn(a, cls, attrs, label) { return '<button class="' + cls + '" data-act="' + a + '"' + attrs + ">" + label + "</button>"; }

  // the bench is folded until tapped (Keith 2026-11-28: "need to see the bench", then "don't love the fact the bench isn't collapsible by default"); bd: the player whose stat lines are open; bdc: those reads by week|player
  function fresh() { return { live: { state: "idle" }, nfl: { state: "idle" }, stand: { state: "idle" }, fid: "", mu: "", bench: false, ap: "live", apo: "", apb: false, back: null, bd: null, bdc: {}, ps: false, base: null, mx: true }; }

  // ---- the week's reads ----
  // The week on screen (Keith 2026-11-28: "Scores week picker"): the current week, or a played week chosen in the week sheet (S.sc.wk).
  function curWeek(S) { return S.model && S.model.week; }
  function week(S) { var w = S.sc && S.sc.wk, c = curWeek(S); return w && c && w < c ? w : c; }
  function pastWeek(S) { return week(S) !== curWeek(S); }
  function liveData(S) { var r = S.sc && S.sc.live; return r && r.state === "ok" && r.data && Number(r.data.week) === Number(week(S)) ? r.data.body : null; }
  function weeklyData(S) { var w = week(S), r = w && S.intel && S.intel.wk ? S.intel.wk[w] : null; return r && r.state === "ok" ? r.data : null; }
  function projOf(S) { var m = S.mk, p = m && m.proj && m.proj.state === "ok" && m.projWeek === week(S) ? m.proj.data : null; return function (pid) { return p && p[pid] != null ? p[pid] : 0; }; }
  // Keith 2026-12-06 (Sonny Styles, Week 13): a projection that MFL didn't give (or that hasn't been read) is said as such, never shown as a
  // "Proj" equal to the points already scored
  function hasProj(S, pid) { var m = S.mk, p = m && m.proj && m.proj.state === "ok" && m.projWeek === week(S) ? m.proj.data : null; return !!(p && p[pid] != null && Number(p[pid]) > 0); }
  // Keith 2026-12-06: "If a projection is unavailable, show a dash." Whether this week's projections were read at all: without them every total,
  // win chance and projected table would only repeat the points already scored.
  function projReady(S) { var m = S.mk, p = m && m.proj && m.proj.state === "ok" && m.projWeek === week(S) ? m.proj.data : null; return !!(p && Object.keys(p).length); }
  var NO_PROJ = "Projections aren’t available right now.";
  function teamsOf(S) { return S.model ? S.model.teams : []; }
  function teamName(S, fid) { var t = teamsOf(S).filter(function (x) { return x.id === fid; })[0]; return t ? t.name : "Team " + fid; }
  // The team on screen: the signed-in owner's, else the team picked on Team, else the first.
  function viewFid(S) {
    var ids = teamsOf(S).map(function (t) { return t.id; }), c = [S.sc && S.sc.fid, S.me && S.me.signedIn ? S.me.fid : "", S.teamId];
    for (var i = 0; i < c.length; i++) if (c[i] && ids.indexOf(pad4(c[i])) >= 0) return pad4(c[i]);
    return ids[0] || "";
  }
  // Which injury status moves a Scores tag and projection (parity batch, Keith 2026-12-06: "Use MFL injury status outside live games. During a
  // game, if the official NFL report rules a player Out, stop projecting further points for that player on Scores. Projected finish should
  // equal actual points to date, while MFL can still update credited points or stat corrections."). The same rule as UPS 1.0
  // (site/shared/score_note.js): keep the two in step.
  //   • Before kickoff and after the game: MFL's game status for the week.
  //   • While the player's own game is on: this week's official report, from a read under 5 minutes old.
  //   • MFL's Out stays through the game, whatever the report says (Keith 2026-12-07, "A").
  //   • MFL's roster designations (IR, PUP, NFI, Suspended, Holdout, Retired) count either way.
  // All from the one /api/player-status answer the app already keeps (S.intel.status). Words are the ones injuryFactor reads.
  var ROSTER_WORD = { IR: "IR", "IR-R": "IR", PUP: "PUP", NFI: "NFI", SUSP: "Suspended", HOLD: "Holdout", RET: "Retired" };
  var TAG = { Out: "OUT", Doubtful: "D", Questionable: "Q", IR: "IR", PUP: "PUP", NFI: "NFI", Suspended: "SUSP", Holdout: "HOLD", Retired: "RET" };
  function statusData(S) { var st = S.intel && S.intel.status; return st && st.state === "ok" && st.data ? st.data : null; }
  function sameWeek(w, wk) { return !w || Number(w) === Number(wk); }
  function reportUsable(S) {
    var d = statusData(S); if (!d) return false;
    var g = typeof self !== "undefined" ? self : this, IS = g && g.UPSInjuryStatus, now = S.nowMs != null ? S.nowMs : Date.now();
    var f = d.report_feed || {};
    return now - (S.intel.status.at || 0) <= ((IS && IS.TTL) || 300000) && !!f.current && sameWeek(f.week, week(S));
  }
  function boardStatus(S, pid, on) {
    var d = statusData(S), p = d && d.players && d.players[pid]; if (!p) return "";
    if (p.roster && sameWeek((d.roster_feed || {}).week, week(S))) return ROSTER_WORD[p.roster.chip] || "";
    var m = p.mfl && sameWeek(p.mfl.week, week(S)) ? p.mfl.status || "" : "";
    if (!on || m === "Out") return m;
    return reportUsable(S) && p.report ? p.report.status || "" : "";
  }
  function onNow(live) {   // players whose own game is on
    var out = {}, ls = live && live.liveScoring;
    function scan(fr) { arr(fr).forEach(function (x) { arr(x && x.players && x.players.player).forEach(function (p) { var g = parseInt(p && p.gameSecondsRemaining, 10) || 0; if (g > 0 && g < 3600) out[String(p.id)] = true; }); }); }
    if (ls) { scan(ls.franchise); arr(ls.matchup).forEach(function (m) { scan(m && m.franchise); }); }
    return out;
  }
  // One line, only when a status the board needs can't be read: nothing at all, or the report while a game is on.
  function injuryLine(S) {
    var st = S.intel && S.intel.status, d = statusData(S);
    if ((st && st.state === "error") || (d && d.mfl_feed && d.mfl_feed.ok === false)) return "Injury status couldn’t be loaded, so Scores has no injury tags or discounts. No tag doesn’t mean healthy.";
    if (!anyLive(S)) return "";
    if (!d) return "Checking this week’s injury report.";
    return reportUsable(S) ? "" : "Injury report unavailable. Players in a game get only MFL’s Out, IR and suspensions. No tag doesn’t mean healthy.";
  }
  function ctx(S, h) {
    var LS = LSmod(), live = liveData(S), weekly = weeklyData(S);
    // Without MFL's live scoring, only a SCORED weekly result may stand in (an unscored week reads 0.0 for everyone, which would look like real scores)
    if (!LS || (!live && !(weekly && LS.pickSource(null, weekly) === "weekly" && scored(weekly)))) return null;
    var source = LS.pickSource(live, weekly), projF = projOf(S), on = source === "live" ? onNow(live) : {}, memo = {};
    function inj(pid) { return boardStatus(S, pid, !!on[pid]); }
    var opts = { source: source, live: live, weekly: weekly, projOf: projF, injuryOf: inj,
      metaOf: function (pid) { var p = S.model && S.model.byId[pid]; return p ? { name: p.name, pos: p.pos, nfl: p.nflTeam } : { name: "Player " + pid, pos: "", nfl: "" }; } };
    return { LS: LS, source: source, live: live, weekly: weekly,
      team: function (fid) { return memo[fid] || (memo[fid] = LS.computeTeam(fid, teamName(S, fid), opts)); } };
  }
  function scored(weekly) { return arr(weekly && weekly.weeklyResults && weekly.weeklyResults.matchup).some(function (m) { return arr(m && m.franchise).some(function (f) { return Math.abs(parseFloat(f && f.score) || 0) > 0.001; }); }); }
  // Who the team plays this week: every team paired with it in a matchup (weekly results first, then live scoring), each once.
  function opponents(c, fid) {
    var out = [];
    function scan(ms) { arr(ms).forEach(function (m) { var ids = arr(m && m.franchise).map(function (f) { return pad4(f && f.id); }); if (ids.indexOf(fid) >= 0) ids.forEach(function (id) { if (id && id !== fid && id !== "0000" && out.indexOf(id) < 0) out.push(id); }); }); }
    if (c.weekly && c.weekly.weeklyResults) scan(c.weekly.weeklyResults.matchup);
    if (!out.length && c.live && c.live.liveScoring) scan(c.live.liveScoring.matchup);
    return out;
  }
  function liveCur(S) { var r = S.sc && S.sc.live; return r && r.state === "ok" && r.data && Number(r.data.week) === Number(curWeek(S)) ? r.data.body : null; }   // the timer follows the CURRENT week, whatever week Scores shows
  function anyLive(S) {   // for the refresh timer: a game in progress anywhere in this week's live scoring
    var live = liveCur(S), ls = live && live.liveScoring;
    if (!ls) return false;
    var hit = false;
    function f(fr) { arr(fr).forEach(function (x) { if (parseInt(x && x.playersCurrentlyPlaying, 10) > 0) hit = true; }); }
    f(ls.franchise); arr(ls.matchup).forEach(function (m) { f(m && m.franchise); });
    return hit;
  }
  function anyYet(S) {   // a starter whose game has not started (the timer checks back less often until kickoff)
    var live = liveCur(S), ls = live && live.liveScoring;
    if (!ls) return false;
    var hit = false;
    function f(fr) { arr(fr).forEach(function (x) { if (parseInt(x && x.playersYetToPlay, 10) > 0) hit = true; }); }
    f(ls.franchise); arr(ls.matchup).forEach(function (m) { f(m && m.franchise); });
    return hit;
  }

  // ---- words ----
  var PILL = { won: ["Won", "ok"], lost: ["Lost", "cr"], tied: ["Tied", "mu"], winning: ["Winning", "ok"], losing: ["Losing", "cr"] };
  function pill(tok) { var p = PILL[tok]; return p ? '<span class="scpill ' + p[1] + '">' + p[0] + "</span>" : ""; }
  function pct(x) { var v = Math.round(x * 100); return (v <= 0 && x > 0 ? "<1" : v >= 100 && x < 1 ? ">99" : String(v)) + "%"; }
  function gameOf(S, club) { var w = week(S), r = w && S.intel && S.intel.mu ? S.intel.mu[w] : null, g = r && r.state === "ok" && r.data && r.data.games ? r.data.games : null; return g ? g[String(club || "").toUpperCase()] || null : null; }
  // A starter's state: Final / Live with minutes left / his kickoff and opponent
  function stateLine(S, p) {
    var st = gameState(S, p);
    if (st === "final") return "Final";
    if (st === "ot") return "Live · " + otClock(S, p);
    if (st === "end") return "End Q4";
    if (st === "none") return "No game this week";
    if (p.playing) return "Live · " + (clock(p.gsr) || Math.max(1, Math.ceil(p.gsr / 60)) + " min left");
    var g = gameOf(S, p.nfl);
    if (g && g.kickoff) return String(F.etKickoff(g.kickoff) || "").replace(":00 ", " ") + " " + (g.isHome ? "v " : "@ ") + F.commonCode(g.opp);
    return "Yet to play";
  }
  function posText(p) { return p === "PK" ? "K" : p === "PN" ? "P" : p; }
  // Keith 2026-12-06 (Live Scores): the game clock from MFL live scoring's seconds left, the same read as the points (so the clock and the points
  // never disagree). Regulation only: 3600 = not started, 0 = over. "Q3 5:32"; a quarter's last second "End Q1" / "Half" / "End Q3"; "" outside a game.
  function clock(gsr) {
    var s = Number(gsr); if (!(s > 0 && s < 3600)) return "";
    var el = 3600 - Math.round(s), q = Math.floor((el - 1) / 900) + 1, left = q * 900 - el;
    if (left <= 0) return q === 2 ? "Half" : "End Q" + q;
    return "Q" + q + " " + Math.floor(left / 60) + ":" + ("0" + (left % 60)).slice(-2);
  }
  // Keith 2026-12-06: "Team has ball" only when confirmed; never guessed, never left over. MFL can't confirm it: on 12-06 its nflSchedule copies
  // lagged live play by 4-8 minutes through the Worker and disagreed read to read (game clocks 1809, 1795, 1232 within 50 s; possession flipped),
  // and at 23:39Z its MIA-DEN flag named the other team from ESPN's. So possession comes only from ESPN's scoreboard (the Worker's /api/nfl-scoreboard,
  // #1543; the Test target today), only for a game ESPN reports in progress, and only while that read is under 90 s old (the Worker's fetched_at).
  // Without it (the Beta target), nothing shows. Individual involvement: no feed reports it, so never shown.
  var BALL_FRESH_MS = 90 * 1000;
  // Which side of the ball the player's club is on: "own" (his club has it), "opp" (the other club has it), or "" (not confirmed). Same rules as
  // above: ESPN only, a game in progress, a read under 90 s old, and one team flagged. Neither flagged (a kickoff, a change of possession): "".
  function ballSide(S, p, now) {
    if (!p || !p.playing) return "";
    var e = S.sc && S.sc.espn, t = now || Date.now();
    if (!e || e.state !== "ok" || Number(e.week) !== Number(week(S)) || !e.data || !Array.isArray(e.data.games)) return "";
    var f = Date.parse(e.data.fetched_at || ""), at = isFinite(f) ? Math.min(f, e.at || f) : e.at;
    if (!(t - at <= BALL_FRESH_MS)) return "";
    var club = F.commonCode(p.nfl), out = "";
    e.data.games.forEach(function (g) {
      if (out || !g || g.state !== "in") return;
      var ts = g.teams || [], mine = ts.filter(function (x) { return x && F.commonCode(x.code) === club; })[0];
      if (!mine) return;
      if (mine.possession === true) out = "own";
      else if (ts.some(function (x) { return x && x !== mine && x.possession === true; })) out = "opp";
    });
    return out;
  }
  function hasBall(S, p, now) { return ballSide(S, p, now) === "own"; }
  // Keith 2026-12-13: "Has the ball doesn't make sense for a defender. So it should show the opposite." A defensive player (DL, LB, DB) is on
  // the field when the OTHER club has the ball, so his tag reads "defending" then, and nothing while his own club has it. Offense, K and P: "has ball".
  var DEF_POS = { DE: 1, DT: 1, NT: 1, DL: 1, LB: 1, OLB: 1, ILB: 1, MLB: 1, CB: 1, S: 1, SS: 1, FS: 1, DB: 1 };
  function ballTag(S, p, now) {
    var side = ballSide(S, p, now), club = F.commonCode(p && p.nfl || "FA");
    if (p && DEF_POS[String(p.pos || "").toUpperCase()]) return side === "opp" ? { text: "defending", aria: club + " is on defense" } : null;
    return side === "own" ? { text: "has ball", aria: club + " has the ball" } : null;
  }

  // ---- Home: the Live scoring card ----
  function card(S, h) {
    if (S.sc && S.sc.wk) S = Object.assign({}, S, { sc: Object.assign({}, S.sc, { wk: null }) });   // Home always shows the current week
    var c = S.model ? ctx(S, h) : null, w = week(S), r = S.sc && S.sc.live;
    var head = '<h2 class="band"><span class="in">Live scoring</span>' + (w ? '<span class="sctag">Week ' + w + "</span>" : "") + "</h2>";   // the title band every boxed group uses
    if (!c && S.load && S.load.core === "error") return F.noLeague(S);   // site review C-24: the league didn't load, so say so (with Try again)
    // site review A-07: with no game week (the season is over, or MFL names none) there is nothing to load: say so instead of a spinner that never ends
    if (!c && S.model && !S.model.week) return '<div class="card bandc sccard">' + head + '<div class="ex">No games this week.</div>' + btn("scopen", "btn blk", "", "Open scores") + "</div>";
    if (!c) return '<div class="card bandc sccard">' + head + '<div class="ex">' + (r && r.state === "error" ? "Couldn’t read live scoring." : "Loading…") + "</div>" + btn("scopen", "btn blk", "", "Open scores") + "</div>";
    var fid = viewFid(S), me = c.team(fid), oppIds = opponents(c, fid), opps = oppIds.map(c.team), rec = c.LS.h2hRecord(c.source, me, me.hasData ? opps.filter(function (o) { return o.hasData; }) : []);
    // A8 (Keith 2026-11-30 design review): each game row opens that game in League › Scores
    var rows = opps.map(function (o, i) {
      return '<button class="scmini scminib" data-act="schome" data-v="' + esc(fid + "|" + oppIds[i]) + '" aria-label="' + esc("Open the game vs " + o.name) + '"><span class="in">vs ' + esc(o.name) + (lineupState(o) === "set" ? "" : '<small class="scnl">' + LINEUP_WORDS[lineupState(o)] + "</small>") + '</span><span class="scn">' + score(me) + "–" + score(o) + "<small class=\"mu\">" + (bothSet(me, o) && projReady(S) ? "Proj " + f1(me.projFinal) + "–" + f1(o.projFinal) : projWords(S, me) === "–" && projWords(S, o) === "–" ? "Proj –" : "Proj " + projWords(S, me) + " vs " + projWords(S, o)) + "</small></span>" + pill(muOutcome(S, c, me, o)) + '<span class="lgchev" aria-hidden="true"></span></button>';
    }).join("");
    // fix #5: signed out, the card says the team on it is one being browsed
    var browse = S.submitMode && S.writes !== false && S.me && S.me.state !== "loading" && !S.me.signedIn ? '<div class="ex scbrowse">You’re not signed in. Browsing:</div>' : "";
    return '<div class="card bandc sccard">' + head + browse + '<div class="scme"><span class="in"><b>' + esc(me.name) + '</b><small class="' + (lineupState(me) === "set" ? "mu" : "scnl") + '">' + teamProj(S, me) + (opps.length && (rec.w || rec.l || rec.t) ? " · this week " + rec.str : "") + '</small></span><span class="scbig">' + score(me) + "</span></div>" +
      (rows || '<div class="ex">No opponent this week.</div>') + btn("scopen", "btn pri blk", "", "Open scores") + "</div>";
  }
  function home(S, h) {
    return h.scroller(h.header("Home", h.asOf ? h.asOf(S) : ""), (h.needs ? h.needs(S) : "") + card(S, h) + (h.dates ? h.dates(S) : ""));   // R23: League dates under Live scoring
  }

  // ---- the Scores screen. Batch A (Keith 2026-11-28 "A", from his Yahoo / Sleeper / ESPN screenshots): a strip of this week's games (the viewed
  // team's three first, then the league), the chosen game's header (both teams, scores, projections, a win bar, records, players and minutes left),
  // slot-by-slot rows with the slot in the middle (flex slots included), each player's points over his projection, his NFL result and injury tag,
  // then the bench and the All-Play board. ----
  // site review D-03: the team picker sits in one context row with the week (no separate "Team" label line); the picker still names itself
  function picker(S, fid) {
    return '<select id="scteam" class="mksel" data-act="scteam" aria-label="Team">' + teamsOf(S).map(function (t) {
      return '<option value="' + esc(t.id) + '"' + (t.id === fid ? " selected" : "") + ">" + esc(t.name) + (S.me && S.me.signedIn && S.me.fid === t.id ? " (you)" : "") + "</option>";
    }).join("") + "</select>";
  }
  // Every head-to-head game this week, each once: the viewed team's own games first (it plays three), each with it on the left; then the rest.
  function pairs(c, fid) {
    var seen = {}, mine = [], rest = [];
    function scan(ms) {
      arr(ms).forEach(function (m) {
        var ids = arr(m && m.franchise).map(function (f) { return pad4(f && f.id); }).filter(function (id) { return id && id !== "0000"; });
        if (ids.length !== 2) return;
        var k = ids.slice().sort().join("|"); if (seen[k]) return; seen[k] = 1;
        if (ids.indexOf(fid) >= 0) mine.push(ids[0] === fid ? ids : [ids[1], ids[0]]); else rest.push(ids);
      });
    }
    if (c.weekly && c.weekly.weeklyResults) scan(c.weekly.weeklyResults.matchup);
    if (!mine.length && !rest.length && c.live && c.live.liveScoring) scan(c.live.liveScoring.matchup);
    return { mine: mine, rest: rest };
  }
  function pick(S, all) {
    var k = S.sc.mu, hit = null;
    if (k) all.some(function (pr) { if (pr.join("|") === k || pr.slice().reverse().join("|") === k) { hit = pr; return true; } return false; });
    return hit || all[0] || null;
  }
  // MFL's abbreviation when it is a real one; a blank or a bare number (the test league's) falls back to the team name
  function abbr(S, fid) { var t = teamsOf(S).filter(function (x) { return x.id === fid; })[0], a = t ? String(t.abbrev || "").trim() : ""; return t ? (a && !/^\d+$/.test(a) ? a : t.name) : fid; }
  // The viewed team's games (it plays three) as a fixed row of buttons, and All matchups for the rest of the league (Keith 2026-11-28: "Don't love
  // the scroll bar for the scores": no sideways strip).
  // Keith 2026-12-06 (layout D): one quiet row of text links first (All-Play place, All matchups, NFL scores), then the viewed team's games as
  // cards directly above the selected scorecard; the selected game has a clear blue outline. The team and week pickers and the division line
  // are gone from this screen: the week picker is the Week label in the header, team switching is in All matchups, and the division
  // blocks and their tally are in All matchups.
  function mine(S, c, P, sel) {
    var key = sel ? sel.join("|") : "";
    var row = P.mine.map(function (pr) {
      var A = c.team(pr[0]), B = c.team(pr[1]), on = pr.join("|") === key;
      return btn("scmu", "scg" + (on ? " on" : ""), ' data-v="' + esc(pr.join("|")) + '" aria-pressed="' + on + '" aria-label="' + esc("vs " + B.name + ", " + score(A) + " to " + score(B)) + '"',
        '<span class="scgn">vs ' + esc(abbr(S, B.fid)) + '</span><span class="scgs">' + score(A) + "–" + score(B) + "</span>");
    }).join("");
    var other = P.rest.some(function (pr) { return pr.join("|") === key; });
    return links(S, c, P, sel, other) + (row ? '<div class="scgames" role="group" aria-label="' + esc(teamName(S, P.mine.length ? P.mine[0][0] : viewFid(S)) + "’s games this week") + '">' + row + "</div>" : "");
  }
  // The viewed team's All-Play place this week (live, or projected when the table is switched to Projected)
  function apBoard(c, S) { return teamsOf(S).map(function (t) { return c.team(t.id); }).filter(function (x) { return x.hasData; }); }
  function apRecord(all, x, m) {
    var beat = all.filter(function (y) { return y.fid !== x.fid && m(y) < m(x); }).length, tie = all.filter(function (y) { return y.fid !== x.fid && m(y) === m(x); }).length;
    return beat + "-" + (all.length - 1 - beat - tie) + (tie ? "-" + tie : "");
  }
  function ord(n) { var t = ["th", "st", "nd", "rd"], v = n % 100; return n + (t[(v - 20) % 10] || t[v] || t[0]); }
  function apRank(S, c) {
    var all = apBoard(c, S), proj = S.sc.ap === "proj", m = function (x) { return proj ? x.projFinal : x.live; };
    var me = all.filter(function (x) { return x.fid === viewFid(S); })[0];
    if (!me || (proj && (!projReady(S) || lineupState(me) !== "set"))) return null;
    return { rank: 1 + all.filter(function (y) { return m(y) > m(me); }).length, of: all.length, rec: apRecord(all, me, m), proj: proj };
  }
  // Keith 2026-12-06: the links row as boxes (equal width, one row); a box with a second line shows the rank or the game being viewed
  function links(S, c, P, sel, other) {
    var r = apRank(S, c), none = S.sc.ap === "proj" && (!projReady(S) || lineupState(c.team(viewFid(S))) !== "set"), box = function (a, cls, attrs, label, sub) { return btn(a, "scl" + (cls ? " " + cls : ""), attrs, "<b>" + label + "</b>" + (sub ? "<small>" + sub + "</small>" : "")); };
    var ap = r ? box("scapfull", "", ' aria-label="' + esc("All-Play: " + ord(r.rank) + " of " + r.of + ", " + r.rec + (r.proj ? " projected" : "") + ". Open the full table") + '"', "All-Play", ord(r.rank) + " · " + r.rec) : none ? box("scapfull", "", ' aria-label="All-Play: no projected rank. Open the full table"', "All-Play", "–") : "";
    return '<div class="sclinks">' + ap + (P.rest.length ? box("scall", other ? "on" : "", "", "All matchups", other ? esc(abbr(S, sel[0]) + "–" + abbr(S, sel[1])) : "") : "") +
      box("scnfl", "", "", "NFL scores") + (S.nflRoutes === false ? "" : box("scrules", "", "", "Scoring")) + "</div>";
  }
  // The full All-Play table, as a sheet from its box
  function apSheet(S, h) {
    var c = ctx(S, h); if (!c) return "";
    return '<div class="layer"><div class="scrim" data-act="scallclose"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="All-Play" tabindex="-1"><div class="grab"></div><div class="top"><h3>All-Play · Week ' + week(S) + "</h3>" +
      btn("scallclose", "btn", "", "Close") + "</div>" + allPlay(S, c, h, true) + "</div></div>";
  }
  // ---- divisions (Keith 2026-11-28: "This should be grouped based on the matchups. Either we're playing divisional or [not]. Highlight this... block
  // it off"). Each team's division comes from MFL's league settings (model.divisions). UPS plays a week either inside the divisions (each division's
  // three teams play each other) or division against division (three against three), so the games fall into blocks. ----
  function divOf(S, fid) { var d = S.model && S.model.divisions; return (d && d[fid]) || null; }
  function divName(d) { return F.divName(d && d.name); }   // shared with Standings (format.js)
  // The games as blocks, one per pair of divisions: the viewed team's block first, its division on the left; null when any team's division is unknown.
  function blocks(S, list, fid) {
    if (!list.length || !list.every(function (pr) { return divOf(S, pr[0]) && divOf(S, pr[1]); })) return null;
    var me = divOf(S, fid), by = {}, order = [];
    list.forEach(function (pr) {
      var a = divOf(S, pr[0]), b = divOf(S, pr[1]);
      var flip = me && (a.id === me.id || b.id === me.id) ? (a.id !== me.id) : a.id > b.id;
      var g = flip ? [pr[1], pr[0]] : pr, da = flip ? b : a, db = flip ? a : b, k = da.id + "|" + db.id;
      if (!by[k]) { by[k] = { a: da, b: db, inDiv: da.id === db.id, mine: !!me && (da.id === me.id || db.id === me.id), games: [] }; order.push(k); }
      by[k].games.push(g);
    });
    // inside a block, each team's games together (MFL lists a three-on-three week interleaved), in the order each team first appears on its side
    order.forEach(function (k) {
      var g = by[k].games, L = [], R = [];
      g.forEach(function (pr) { if (L.indexOf(pr[0]) < 0) L.push(pr[0]); if (R.indexOf(pr[1]) < 0) R.push(pr[1]); });
      by[k].games = g.map(function (pr, i) { return { pr: pr, i: i }; }).sort(function (x, y) { return (L.indexOf(x.pr[0]) - L.indexOf(y.pr[0])) || (R.indexOf(x.pr[1]) - R.indexOf(y.pr[1])) || (x.i - y.i); }).map(function (o) { return o.pr; });
    });
    return order.map(function (k) { return by[k]; }).sort(function (x, y) { return (y.mine - x.mine) || (x.a.id + x.b.id < y.a.id + y.b.id ? -1 : 1); });
  }
  // How the viewed team's division is doing against the other one (Keith 2026-11-28: "always show your division on the left side. So you can see
  // how your division is doing"): its games won / lost / tied so far, from the shared core's verdicts; null before any game starts.
  function tally(S, c, B) {
    var w = 0, l = 0, t = 0, n = 0, fin = 0;
    B.games.forEach(function (g) {
      var X = c.team(g[0]), Y = c.team(g[1]), o = muOutcome(S, c, X, Y);
      if (!o) return; n++; if (muState(S, c, X, Y) === "final") fin++;
      if (o === "won" || o === "winning") w++; else if (o === "lost" || o === "losing") l++; else t++;
    });
    if (!n) return null;
    var done = fin === B.games.length;
    return { w: w, l: l, t: t, rec: w + "-" + l + (t ? "-" + t : ""), verb: w > l ? (done ? "won" : "leads") : w < l ? (done ? "lost" : "trails") : (done ? "tied" : "tied") };
  }
  function blockHead(B, T) {
    return '<div class="scbh"><span class="in">' + (B.inDiv ? "<b>" + esc(divName(B.a)) + "</b>" : "<b>" + esc(divName(B.a)) + '</b> <span class="mu">vs</span> <b>' + esc(divName(B.b)) + "</b>") +
      (T ? '<small class="sctl">' + esc(divName(B.a) + " " + T.verb + " " + T.rec) + "</small>" : "") + "</span>" +
      '<span class="sctag' + (B.inDiv ? " dv" : "") + '">' + (B.inDiv ? "Division" : "Non-division") + "</span></div>";
  }
  function allSheet(S, h) {
    var c = ctx(S, h); if (!c) return "";
    var fid = viewFid(S), P = pairs(c, fid), key = S.sc.mu, list = P.mine.concat(P.rest);
    function row(pr, i, g, z) {
      var A = c.team(pr[0]), B = c.team(pr[1]), on = pr.join("|") === key || pr.slice().reverse().join("|") === key, nt = g && i > 0 && g[i - 1][0] !== pr[0];
      return btn("scpick", "scamr" + (on ? " on" : "") + (nt ? " nt" : "") + (z ? " z" : ""), ' data-v="' + esc(pr.join("|")) + '"', '<span class="in">' + esc(A.name) + "</span><b>" + score(A) + '</b><span class="mu">–</span><b>' + score(B) + '</b><span class="in r">' + esc(B.name) + "</span>");
    }
    var bl = blocks(S, list, fid);
    var rows = bl ? bl.map(function (B) { return '<section class="scblk' + (B.inDiv ? " dv" : "") + '" aria-label="' + esc(B.inDiv ? divName(B.a) + ", division games" : divName(B.a) + " vs " + divName(B.b) + ", non-division games") + '">' + blockHead(B, B.mine && !B.inDiv ? tally(S, c, B) : null) + (function () { var gi = 0; return B.games.map(function (pr, i, g) { if (i > 0 && g[i - 1][0] !== pr[0]) gi++; return row(pr, i, g, gi % 2 === 1); }).join(""); })() + "</section>"; }).join("")
      : list.map(function (pr) { return row(pr); }).join("");
    return '<div class="layer"><div class="scrim" data-act="scallclose"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="All matchups" tabindex="-1"><div class="grab"></div><div class="top"><h3>All matchups · Week ' + week(S) + "</h3></div>" + '<label class="scteaml"><span class="mu sm">Show games for</span>' + picker(S, fid) + "</label>" + rows + btn("scallclose", "btn blk", "", "Close") + "</div></div>";
  }
  function recOf(S, fid) { var r = S.sc.stand && S.sc.stand.state === "ok" ? S.sc.stand.data[fid] : null; return r ? r.w + "-" + r.l + (r.t ? "-" + r.t : "") : ""; }
  // Keith 2026-12-08 (fix #1): an empty lineup is not a finished one. MFL lists a team that set no lineup with all its players on the bench;
  // that, and only that, is "No lineup set". A team MFL's answer leaves out, or gives no players for, is not known either way.
  function lineupState(t) { return !t || !t.hasData || !((t.starters || []).length + (t.bench || []).length) ? "unknown" : (t.starters || []).length ? "set" : "none"; }
  function bothSet(A, B) { return lineupState(A) === "set" && lineupState(B) === "set"; }
  var LINEUP_WORDS = { none: "No lineup set", unknown: "Lineup unavailable" };
  // A score MFL gave is shown as it is, zero included; a team MFL's answer leaves out has none to show
  function score(t) { return t.hasData ? f1(t.live) : "–"; }
  function projWords(S, t) { return lineupState(t) !== "set" || !projReady(S) ? "–" : f1(t.projFinal); }
  function left(S, t) { if (lineupState(t) !== "set") return ""; var n = t.starters.filter(function (p) { return !confirmedDone(S, p); }).length, m = Math.round(t.secRem / 60); return n ? n + " left · " + m + " min" : "All played"; }
  // Keith 2026-12-06: the team's projection, labeled. While any starter is yet to finish: "Proj" (score + what is left). Once all have played:
  // "Pregame proj" (the starters' projections before kickoff), as the current app's "orig proj". No projections read: "Proj –".
  function teamProj(S, t) {
    if (lineupState(t) !== "set") return LINEUP_WORDS[lineupState(t)];
    if (!projReady(S)) return "Proj –";
    var all = t.starters.length && t.starters.every(function (p) { return confirmedDone(S, p); });
    return all ? (t.origProj > 0 ? "Pregame proj " + f1(t.origProj) : "Proj –") : "Proj " + f1(t.projFinal);
  }
  function header(S, c, A, B) {
    var st = muState(S, c, A, B), wp = st === "final" ? (A.live > B.live ? 1 : A.live < B.live ? 0 : 0.5) : c.LS.winProb(A, B, SIGMA);
    var pa = Math.round(wp * 100), pb = 100 - pa, step = Math.round(pa / 5) * 5, known = A.hasData && B.hasData;
    function team(t, lr) {
      var rec = recOf(S, t.fid), ls = lineupState(t);
      return '<div class="schd ' + lr + '"><b class="schn">' + esc(t.name) + '</b><small class="mu">' + esc([rec, left(S, t)].filter(Boolean).join(" · ")) + '</small><span class="scbig">' + score(t) + '</span><small class="' + (ls === "set" ? "mu" : "scnl") + '">' + teamProj(S, t) + "</small></div>";
    }
    var mid = st === "final" && known ? pill(muOutcome(S, c, A, B)) : '<span class="mu sm">' + (st === "live" ? "Live" : "vs") + "</span>";
    var head = '<div class="schead">' + team(A, "l") + '<div class="schmid">' + mid + "</div>" + team(B, "r") + "</div>";
    // it is built on projections and both lineups; a finished game's bar is its result
    if (!known || (st !== "final" && (!projReady(S) || !bothSet(A, B)))) return head + '<div class="scwin"><span class="mu sm">Win chance –</span></div>';
    return head +
      '<div class="scwin"><b class="' + (pa >= 50 ? "ok" : "cr") + '">' + pa + '%</b><span class="scbar" role="img" aria-label="' + esc("Win chance: " + A.name + " " + pa + "%, " + B.name + " " + pb + "%") + '"><span class="a w' + step + '"></span></span><b class="' + (pb > 50 ? "ok" : "cr") + '">' + pb + "%</b></div>";
  }
  // MFL's NFL schedule for the week, by club: { us, them, final, secs } (scores as MFL serves them)
  function nfl(S, club) {
    var r = S.sc.nfl, w = week(S);
    if (!r || r.state !== "ok" || Number(r.data.week) !== Number(w)) return null;
    return r.data.clubs[String(club || "").toUpperCase()] || null;
  }
  var SLOT_TAG = { QB1: "QB", RB1: "RB", RB2: "RB", WR1: "WR", WR2: "WR", TE1: "TE", OFX1: "FLX", OFX2: "FLX", SFX: "SFX", K: "K", P: "P", DL1: "DL", DL2: "DL", LB1: "LB", LB2: "LB", DB1: "DB", DB2: "DB", DFX: "DFX" };
  // His NFL game (Keith 2026-12-06 Live Scores: "Live" / "Final" now sit beside his points, as labels): "W 27-5 v DEN", "Q3 5:32 · 14-10 @ DEN"
  // (clock from live scoring), or the kickoff and opponent
  // Keith 2026-12-06: "The regulation clock reaching zero should never be the sole reason a row says FINAL." MFL's clocks (live scoring's and
  // the NFL schedule's) count regulation only and MFL sends no quarter or status, so a tie at 0:00 (overtime) looks like the end. A clock at 0
  // is FINAL only with a second signal:
  //   - ESPN's scoreboard for this week marks the game completed (a completed game stays completed, so any read of this week counts); or
  //   - ONE read of MFL's NFL schedule shows that game's clock at 0, both scores, NOT tied (a tie at 0:00 goes to overtime) and nobody with the
  //     ball (an overtime drive). The score and clock come from the same read, so a lagging copy can't pair an old score with a new clock.
  // A past week's posted results are final. Otherwise a 0 clock reads "OT" (tied, or ESPN says overtime) or "End Q4" (not yet confirmed),
  // and a club with no game in a loaded schedule reads "No game". States: "pre" | "live" | "ot" | "end" | "final" | "none".
  function espnGame(S, club) {
    var e = S.sc && S.sc.espn, k = F.commonCode(club);
    if (!e || e.state !== "ok" || Number(e.week) !== Number(week(S)) || !e.data || !Array.isArray(e.data.games)) return null;
    return e.data.games.filter(function (g) { return g && (g.teams || []).some(function (x) { return x && F.commonCode(x.code) === k; }); })[0] || null;
  }
  function espnFresh(S, now) {
    var e = S.sc && S.sc.espn; if (!e || e.state !== "ok" || !e.data) return false;
    var f = Date.parse(e.data.fetched_at || ""), at = isFinite(f) ? Math.min(f, e.at || f) : e.at;
    return (now || Date.now()) - at <= BALL_FRESH_MS;
  }
  // MFL's NFL schedule through api.* answers from caches of different ages (12-06 capture: one read 0:00, the next 7:04 left, for minutes
  // after the game), so a game confirmed over is remembered for the week: once FINAL, an older copy never flips the row back.
  function schedFinal(g) { return !!g && g.secs === 0 && g.us != null && g.them != null && g.us !== g.them && !g.ball; }
  function noteFinals(S, now) {
    var w = week(S), sc = S.sc; if (!sc || !w) return;
    var L = sc.fin && sc.fin.w === w ? sc.fin : (sc.fin = { w: w, clubs: {} });
    var e = sc.espn, eOk = e && e.state === "ok" && Number(e.week) === Number(w) && e.data && Array.isArray(e.data.games), fresh = eOk && espnFresh(S, now);
    if (eOk) e.data.games.forEach(function (g) { if (g && g.completed === true) (g.teams || []).forEach(function (x) { if (x) L.clubs[F.commonCode(x.code)] = 1; }); });
    var r = sc.nfl;
    if (r && r.state === "ok" && Number(r.data.week) === Number(w)) Object.keys(r.data.clubs).forEach(function (k) {
      var c = F.commonCode(k), eg = eOk ? espnGame(S, c) : null;
      if (schedFinal(r.data.clubs[k]) && !(eg && eg.state === "in" && fresh)) L.clubs[c] = 1;   // a fresh ESPN "in progress" outranks MFL's copy
    });
  }
  function gameState(S, p, now) {
    if (!p) return "pre";
    if (p.playing) return "live";
    if (!(p.done && p.gsr <= 0)) return "pre";
    if (pastWeek(S)) return "final";
    var fin = S.sc && S.sc.fin;
    if (fin && Number(fin.w) === Number(week(S)) && fin.clubs[F.commonCode(p.nfl)]) return "final";
    var eg = espnGame(S, p.nfl);
    if (eg && eg.completed === true) return "final";
    if (eg && eg.state === "in" && espnFresh(S, now)) return Number(eg.period) >= 5 ? "ot" : "end";
    var r = S.sc && S.sc.nfl;
    if (!r || r.state !== "ok" || Number(r.data.week) !== Number(week(S))) return "end";
    var k = F.commonCode(p.nfl), g = r.data.clubs[String(p.nfl || "").toUpperCase()] || Object.keys(r.data.clubs).filter(function (x) { return F.commonCode(x) === k; }).map(function (x) { return r.data.clubs[x]; })[0];
    if (!g) return gameOf(S, p.nfl) || Number(p.live) ? "end" : "none";   // "No game" only with no points (a club with points but no game is a data gap)
    if (g.secs !== 0 || g.us == null || g.them == null) return "end";
    if (g.us === g.them) return "ot";
    return schedFinal(g) ? "final" : "end";
  }
  // The OT clock comes only from a fresh ESPN read ("OT 7:12"); MFL's clock does not run in overtime
  function otClock(S, p, now) {
    var eg = espnGame(S, p.nfl);
    return eg && eg.state === "in" && espnFresh(S, now) && Number(eg.period) >= 5 && eg.clock ? "OT " + eg.clock : "OT";
  }
  function confirmedDone(S, p) { var st = gameState(S, p); return st === "final" || st === "none"; }
  // The matchup (and Home's verdict pills) are final only when every starter's game is confirmed over; otherwise "live"
  function muState(S, c, X, Y) {
    var st = c.LS.matchupState(c.source, X, Y);
    if (st !== "final" || c.source === "weekly" || pastWeek(S)) return st;
    return (X.starters || []).concat(Y.starters || []).every(function (p) { return confirmedDone(S, p); }) ? "final" : "live";
  }
  function muOutcome(S, c, X, Y) {
    if (X.hasData === false || Y.hasData === false) return "";
    var o = c.LS.outcome(c.source, X, Y);
    if ((o === "won" || o === "lost") && muState(S, c, X, Y) !== "final") return o === "won" ? "winning" : "losing";
    return o;
  }
  function nflLine(S, p, now) {
    var g = gameOf(S, p.nfl), sc = nfl(S, p.nfl), vs = g ? (g.isHome ? "v " : "@ ") + F.commonCode(g.opp) : "", st = gameState(S, p, now);
    var score = sc && sc.us != null && sc.them != null ? sc.us + "-" + sc.them : "";
    if (st === "final") return ((score ? (sc.us > sc.them ? "W" : sc.us < sc.them ? "L" : "T") + " " + score : "") + (vs ? " " + vs : "")).trim();
    if (st === "live") return [clock(p.gsr) || Math.max(1, Math.ceil(p.gsr / 60)) + " min left", ((score ? score + " " : "") + vs).trim()].filter(Boolean).join(" · ");
    if (st === "ot" || st === "end") return [st === "ot" ? otClock(S, p, now) : "End Q4", ((score ? score + " " : "") + vs).trim()].filter(Boolean).join(" · ");
    if (st === "none") return "No game this week";
    return stateLine(S, p);
  }
  function tag(p) { var t = TAG[p.status]; return t ? ' <span class="scinj">' + t + "</span>" : ""; }   // the status the projection used
  function cell(S, h, p, lr, openAct, none) {
    if (!p) return '<div class="scs ' + lr + ' empty"><span class="in"><span class="mu">' + (none || "Empty") + "</span></span></div>";
    var nm = btn(openAct || "card", "plk", ' data-pid="' + esc(p.pid) + '" data-x="1"', esc(short(p.name))) + tag(p);
    // Keith 2026-12-06: every projection is labeled. Before and during his game: "Proj" = his projected finish (the same number the stat sheet
    // gives). Once his game is over: "Pregame" = MFL's projection before kickoff. No projection from MFL: "Proj –".
    var known = hasProj(S, p.pid), pj = !known ? "Proj –" : confirmedDone(S, p) ? "Pregame " + f1(p.origProj) : "Proj " + f1(p.projFinal);
    // Keith 2026-12-06 (Live Scores): a label as well as color. Live: "LIVE" beside the points and a subtle highlight; Final: "FINAL" beside the
    // points, no highlight; before kickoff: neutral, "–" instead of 0.0 (an unplayed game is not a real zero). "has ball" only when confirmed.
    var st = gameState(S, p), club = F.commonCode(p.nfl || "FA"), on = st === "live" || st === "ot";
    // OT is live (tied at 0:00); End Q4 is a 0 clock not yet confirmed over: its own muted label, no highlight, never FINAL
    var tagH = on ? '<small class="scst lv">Live</small>' : st === "final" ? '<small class="scst fn">Final</small>' : st === "end" ? '<small class="scst en">End Q4</small>' : "";
    var num = '<span class="scnum">' + ptsBtn(p, unplayed(S, p) ? "scpre" : "", unplayed(S, p)) + tagH + '<small class="mu">' + pj + "</small></span>";
    var bt = ballTag(S, p), ball = bt ? ' <span class="scball" aria-label="' + esc(bt.aria) + '">' + bt.text + "</span>" : "";
    var info = '<span class="in">' + nm + '<small class="mu">' + esc(posText(p.pos) + " · " + club) + ball + '</small><small class="mu">' + esc(nflLine(S, p)) + "</small></span>";
    return '<div class="scs ' + lr + (on ? " on lv" : "") + '">' + (lr === "l" ? info + num : num + info) + "</div>";
  }
  // Which slot shows which starter: roster.js assignSlots, with Flex / SuperFlex on the latest kickoffs of the shown week (as Game Day does).
  function slots(S, h, t) {
    var list = t.starters.map(function (p) { return { id: p.pid, pos: p.pos, row: p }; });
    var ko = function (x) { var g = x && x.row ? gameOf(S, x.row.nfl) : null, v = g ? Number(g.kickoff) : 0; return isFinite(v) && v > 0 ? v : 0; };
    var r = h && h.assignSlots ? h.assignSlots(list, ko) : { slots: [], extra: list };
    return { slots: r.slots.map(function (x) { return { slot: x.slot, p: x.player ? x.player.row : null }; }), extra: r.extra.map(function (x) { return x.row; }) };
  }
  function rows(S, c, h, A, B) {
    var a = slots(S, h, A), b = slots(S, h, B), out = "";
    var la = lineupState(A), lb = lineupState(B), ua = la === "unknown" ? "–" : "", ub = lb === "unknown" ? "–" : "";
    if (la !== "set" && lb !== "set") out = '<div class="ex">' + (la === "none" && lb === "none" ? "Neither team has set a lineup." : esc(A.name) + ": " + LINEUP_WORDS[la] + ". " + esc(B.name) + ": " + LINEUP_WORDS[lb] + ".") + "</div>";
    else a.slots.forEach(function (x, i) {
      var y = b.slots[i] || { p: null };
      out += '<div class="schr">' + cell(S, h, x.p, "l", "", ua) + '<span class="scslot">' + esc(SLOT_TAG[x.slot.tag] || x.slot.tag) + "</span>" + cell(S, h, y.p, "r", "", ub) + "</div>";
    });
    var nx = Math.max(a.extra.length, b.extra.length);
    for (var i = 0; i < nx; i++) out += '<div class="schr">' + cell(S, h, a.extra[i], "l") + '<span class="scslot">+</span>' + cell(S, h, b.extra[i], "r") + "</div>";
    var nb = Math.max(A.bench.length, B.bench.length);
    if (nb) {
      out += btn("scbench", "lsh sct", ' aria-expanded="' + !!S.sc.bench + '"', "<b>Bench</b><span class=\"mu sm\">not counted</span><span class=\"chev\" aria-hidden=\"true\">" + (S.sc.bench ? "▾" : "▸") + "</span>");
      if (S.sc.bench) for (var j = 0; j < nb; j++) out += '<div class="schr bn">' + cell(S, h, A.bench[j], "l") + '<span class="scslot">BN</span>' + cell(S, h, B.bench[j], "r") + "</div>";
    }
    return '<div class="scrows">' + out + "</div>";
  }
  // Keith 2026-12-03 ("allow the scores to be open and collapsible in default collapsed so that way you can see the score 1st, and then open with
  // the details"): the chosen game shows its score, records and win bar; its players (slots, bench) open below on Details. Closed when the app opens.
  function details(S, c, h, A, B) { return rows(S, c, h, A, B); }   // Keith 2026-12-06 (layout D): the players are open; no Details bar (Bench still folds)

  // Before kickoff (or with no game that week) an unplayed game reads "–", not a real 0.0, on the row and on the stat sheet's title alike
  function unplayed(S, p) { var st = gameState(S, p); return (st === "pre" || st === "none") && !(Number(p.live) > 0); }
  // The points are a button: tap for the stat lines behind them
  function ptsBtn(p, cls, pre) { return btn("scbd", "scpb" + (cls ? " " + cls : ""), ' data-pid="' + esc(p.pid) + '" aria-label="' + esc(p.name + (pre ? ": not played yet" : ": " + f1(p.live) + " points") + ". Show the stats") + '"', pre ? "–" : f1(p.live)); }
  // Keith 2026-12-07: Live and Projected side by side (as the current app), and a team opens to its starters where it sits in the table.
  // The switch still chooses which of the two sorts the table and gives the record.
  function allPlay(S, c, h, inSheet) {
    var all = apBoard(c, S), proj = S.sc.ap === "proj";
    var ready = projReady(S), none = proj && !ready, m = function (x) { return proj && !none ? x.projFinal : x.live; };
    all.sort(function (a, b) { return m(b) - m(a); });
    var col = function (on, text) { return '<span class="scn' + (on ? " by" : "") + '">' + text + "</span>"; };
    var rws = all.map(function (x, i) {
      var open = S.sc.apo === x.fid, live = f1(x.live), ls = lineupState(x), pj = projWords(S, x), rec = none || (proj && ls !== "set") ? "–" : apRecord(all, x, m);
      return btn("scapteam", "scap" + (x.fid === viewFid(S) ? " me" : "") + (open ? " open" : ""), ' data-v="' + esc(x.fid) + '" aria-expanded="' + open + '" aria-label="' + esc((i + 1) + ". " + x.name + ": live " + live + ", " + (ls === "set" ? "" : LINEUP_WORDS[ls].toLowerCase() + ", ") + "projected " + (pj === "–" ? "not available" : pj) + ", All-Play " + rec + ". " + (open ? "Hide" : "Show") + " starters") + '"',
        '<span class="rk">' + (i + 1) + '</span><span class="in">' + esc(x.name) + (ls === "set" ? "" : '<small class="scnl">' + LINEUP_WORDS[ls] + "</small>") + "</span>" + col(!proj, live) + col(proj, pj) + '<span class="mu sm rec">' + rec + "</span>") + (open ? apTeam(S, h, x) : "");
    }).join("");
    var seg = '<div class="seg scseg" role="group" aria-label="All-Play by">' + [["live", "Live"], ["proj", "Projected"]].map(function (s) { return btn("scap", "", ' data-v="' + s[0] + '" aria-pressed="' + (S.sc.ap === s[0]) + '"', s[1]); }).join("") + "</div>";
    var cols = '<div class="scaph" aria-hidden="true"><span class="rk">#</span><span class="in">Team</span><span class="scn">Live</span><span class="scn">Proj</span><span class="rec">Record</span></div>';
    return '<div class="card rows"><div class="sch">' + (inSheet ? "" : "<b>All-Play</b>") + '<span class="mu sm">tap a team for its starters</span></div>' + seg + (none ? '<div class="ex">' + NO_PROJ + "</div>" : "") + cols + rws + "</div>";
  }
  // One team's lineup inside the table: the same player cells as the matchup (labels, game state, tap a score for its stats)
  function apTeam(S, h, t) {
    var L = slots(S, h, t), line = function (tag, p, cls) { return '<div class="schr' + (cls || "") + '"><span class="scslot">' + esc(tag) + "</span>" + cell(S, h, p, "l", "scprof") + "</div>"; }, ls = lineupState(t);
    var out = ls !== "set" ? '<div class="ex">' + LINEUP_WORDS[ls] + ".</div>" : L.slots.map(function (x) { return line(SLOT_TAG[x.slot.tag] || x.slot.tag, x.p); }).join("") + L.extra.map(function (p) { return line("+", p); }).join("");
    if (t.bench.length) {
      out += btn("scapbench", "lsh sct", ' aria-expanded="' + !!S.sc.apb + '"', "<b>Bench</b><span class=\"mu sm\">not counted</span><span class=\"chev\" aria-hidden=\"true\">" + (S.sc.apb ? "▾" : "▸") + "</span>");
      if (S.sc.apb) out += t.bench.map(function (p) { return line("BN", p, " bn"); }).join("");
    }
    return '<div class="scapr">' + out + "</div>";
  }
  // ---- NFL scores (Keith 2026-11-28: "We need in the scores an NFL scores as well", from ESPN's sheet). MFL's NFL schedule for the week on screen:
  // live games first, then the ones to come by kickoff, then the finals; each with records (from MFL's full-season schedule, finals only), the clock or
  // kickoff, possession and red zone, MFL's spread, and how many of the viewed team's starters play in it. No TV network, total or moneyline: MFL
  // sends none, and nothing is guessed. ----
  var NICK = { ARI: "Cardinals", ATL: "Falcons", BAL: "Ravens", BUF: "Bills", CAR: "Panthers", CHI: "Bears", CIN: "Bengals", CLE: "Browns", DAL: "Cowboys", DEN: "Broncos", DET: "Lions", GB: "Packers", HOU: "Texans", IND: "Colts",
    JAX: "Jaguars", KC: "Chiefs", LV: "Raiders", LAC: "Chargers", LAR: "Rams", MIA: "Dolphins", MIN: "Vikings", NE: "Patriots", NO: "Saints", NYG: "Giants", NYJ: "Jets", PHI: "Eagles", PIT: "Steelers", SF: "49ers", SEA: "Seahawks", TB: "Buccaneers", TEN: "Titans", WAS: "Commanders" };
  function nick(id) { var c = F.commonCode(id); return NICK[c] || c; }
  // records from MFL's full-season NFL schedule (S.intel.cal.data.days): finals only; null while that read is out
  function records(S) {
    var cal = S.intel && S.intel.cal, days = cal && cal.state === "ok" && cal.data ? cal.data.days : null;
    if (!days) return null;
    var r = {};
    Object.keys(days).forEach(function (w) {
      arr(days[w]).forEach(function (g) {
        if (!g || String(g.secs) !== "0" || !g.teams || g.teams.length !== 2) return;
        var a = g.teams[0], b = g.teams[1], sa = parseFloat(a.score), sb = parseFloat(b.score); if (!isFinite(sa) || !isFinite(sb)) return;
        [[a, sa, sb], [b, sb, sa]].forEach(function (x) { var k = F.commonCode(x[0].id), o = r[k] || (r[k] = { w: 0, l: 0, t: 0 }); if (x[1] > x[2]) o.w++; else if (x[1] < x[2]) o.l++; else o.t++; });
      });
    });
    return r;
  }
  // UPS fantasy points by MFL player id for the week on screen (Keith 2026-11-28: "assign the fantasy points to the players and the stats"): MFL's
  // live scoring for the current week, its weekly results for a played week. Every rostered player in the league is in them; a free agent is not
  // (MFL records no UPS points for him), so he shows a dash.
  function ptsMap(S) {
    var out = {}, src = pastWeek(S) ? weeklyData(S) : liveData(S), root = src && (src.liveScoring || src.weeklyResults);
    if (!root) return out;
    function take(fr) { arr(fr).forEach(function (f) { var pl = f && f.players ? f.players.player : f && f.player; arr(pl).forEach(function (p) { var n = parseFloat(p && p.score); if (p && p.id != null && isFinite(n)) out[String(p.id)] = n; }); }); }
    take(root.franchise); arr(root.matchup).forEach(function (m) { take(m && m.franchise); });
    // every other player MFL has scored this week (free agents included; Keith 2026-11-28 "assign the fantasy production to every player"):
    // MFL's own playerScores for the week, the same UPS scoring. A player MFL has no score for still shows a dash: nothing is computed here.
    var w = week(S), ps = w && S.intel && S.intel.scores && S.intel.scores[w], sc = ps && ps.state === "ok" && ps.data && ps.data.scores;
    if (sc) Object.keys(sc).forEach(function (id) { if (out[id] == null && typeof sc[id] === "number") out[id] = sc[id]; });
    return out;
  }
  function allScored(S) { var w = week(S), ps = w && S.intel && S.intel.scores && S.intel.scores[w]; return !!(ps && ps.state === "ok"); }
  function owner(S, mfl) { var p = mfl && S.model ? S.model.byId[mfl] : null, t = p && S.model.teams.filter(function (x) { return x.id === p.franchiseId; })[0]; return t ? (t.abbrev && !/^\d+$/.test(t.abbrev) ? t.abbrev : t.name) : ""; }
  // ESPN's scoreboard through the Worker (Keith 2026-11-28 "Yes"): TV, odds, quarter and clock, down & distance, logos; MFL's sheet below is the fallback
  function espnSheet(S, h, E, top) {
    var c = ctx(S, h), mineBy = {};
    if (c) c.team(viewFid(S)).starters.forEach(function (p) { var k = F.commonCode(p.nfl || ""); if (k) mineBy[k] = (mineBy[k] || 0) + 1; });
    var providers = {}, PTS = ptsMap(S);
    function done(g) { return !!g.completed || (g.state !== "in" && g.state !== "pre"); }   // ESPN's finished state, without its word (the Preview scan reads it as a write verb)
    function logo(t) { return t.logo ? '<span class="nfllg" aria-hidden="true"><img alt="" data-chain="' + esc(JSON.stringify([t.logo])) + '" referrerpolicy="no-referrer"></span>' : '<span class="nfllg" aria-hidden="true"></span>'; }
    function row(t, other, g) {
      var won = g.completed && t.score != null && other.score != null && t.score > other.score;
      return '<div class="nflt' + (won ? " won" : "") + '">' + logo(t) + '<span class="in"><b>' + esc(t.name || t.code) + "</b>" + (t.possession ? ' <span class="nflp" aria-label="has the ball">●</span>' : "") +
        (t.record ? ' <small class="mu">' + esc(t.record) + "</small>" : "") + '</span><b class="nfls">' + (t.score == null ? "" : esc(String(t.score))) + "</b></div>";
    }
    function card(g) {
      var a = g.teams[0], b = g.teams[1], st = done(g) ? "Final" : g.state === "in" ? (g.period ? "Q" + g.period + " " : "") + (g.clock || "") : String(F.etKickoff(g.kickoff) || g.detail || "").replace(":00 ", " ");
      if (g.state === "in" && /half/i.test(g.detail)) st = "Halftime";
      // each piece of the odds line stays whole on a narrow phone ("CIN -546" never splits)
      var o = g.odds, nwp = function (x) { return '<span class="nw">' + esc(x) + "</span>"; };
      var odds = o ? [o.details ? "Spread: " + o.details : "", o.overUnder != null ? "Total: " + o.overUnder : "", o.mlAway ? "ML: " + a.code + " " + o.mlAway : "", o.mlHome ? (o.mlAway ? "" : "ML: ") + b.code + " " + o.mlHome : ""].filter(Boolean).map(nwp).join(" · ") : "";
      if (o && o.provider) providers[o.provider] = true;
      var mine = (mineBy[a.code] || 0) + (mineBy[b.code] || 0), sit = g.situation;
      return '<div class="card nflg' + (g.state === "in" ? " live" : "") + '"><div class="nflrows">' + row(a, b, g) + row(b, a, g) + '</div><div class="nflst"><b>' + esc(st) + "</b>" + (g.network ? "<small>" + esc(g.network) + "</small>" : "") + "</div>" +
        (sit && sit.downDistance ? '<div class="nflft"><span>' + esc(sit.downDistance) + (sit.redZone ? ' <span class="scinj">RZ</span>' : "") + "</span></div>" : "") +
        // the game's leaders and its box score once it has started (Keith 2026-11-28: "Can u add stats to the nfl scores")
        ((g.leaders || []).length ? '<div class="nfllead">' + g.leaders.map(function (L) { var pt = L.mfl && PTS[L.mfl] != null ? PTS[L.mfl] : null, ow = owner(S, L.mfl);
          return '<div><b>' + esc(L.cat) + ":</b> " + esc(L.name) + (L.team ? ' <small class="mu">' + esc(L.team) + "</small>" : "") + " " + '<span class="nw">' + esc(L.line) + "</span>" + (pt != null ? ' <b class="nw nflpts">' + f1(pt) + " pts</b>" : "") + (ow ? ' <small class="mu nw">' + esc(ow) + "</small>" : "") + "</div>"; }).join("") + "</div>" : "") +
        (g.state !== "pre" ? '<div class="nflft">' + btn("scgame", "xt nflgo", ' data-v="' + esc(g.id) + '" aria-expanded="false"', "<span>Game stats</span>" + '<span class="go" aria-hidden="true">▸</span>') + "</div>" : "") +
        (odds || mine ? '<div class="nflft">' + (odds ? '<span class="mu">' + odds + "</span>" : "<span></span>") + (mine ? '<span class="sctag">' + mine + (mine === 1 ? " starter of yours" : " starters of yours") + "</span>" : "") + "</div>" : "") + "</div>";
    }
    var gs = E.games.slice(), live = gs.filter(function (g) { return g.state === "in"; }), next = gs.filter(function (g) { return g.state === "pre"; }).sort(function (x, y) { return x.kickoff - y.kickoff; }), fin = gs.filter(function (g) { return done(g); }).sort(function (x, y) { return y.kickoff - x.kickoff; });
    var out = (live.length ? '<div class="lps wklater">Live</div>' + live.map(card).join("") : "") + (next.length ? '<div class="lps wklater">Still to play</div>' + next.map(card).join("") : "") + (fin.length ? '<div class="lps wklater">Final</div>' + fin.map(card).join("") : "");
    var src = '<div class="ex">Scores and TV: ESPN' + (Object.keys(providers).length ? "; odds: " + esc(Object.keys(providers).join(", ")) + " via ESPN" : "") + ".</div>";
    return top + (out || '<div class="ex pad">No NFL games this week.</div>') + src + btn("scnflclose", "btn blk", "", "Close") + "</div></div>";
  }
  // One NFL game's box score (ESPN through the Worker): the team comparison, the viewed team's players in it with their fantasy points, and
  // each team's passing, rushing and receiving lines (the columns that fit a phone; no sideways scroll)
  var KEEP = { passing: ["C/ATT", "YDS", "TD", "INT"], rushing: ["CAR", "YDS", "TD", "LONG"], receiving: ["REC", "YDS", "TD", "TGTS"],
    // UPS's defense and kicking (Keith 2026-11-29: "nfl stats needs our defense and kicking"); four columns each, so nothing scrolls sideways
    defensive: ["TOT", "SOLO", "SACKS", "PD"], interceptions: ["INT", "YDS", "TD"], fumbles: ["FUM", "LOST", "REC"], kicking: ["FG", "LONG", "XP", "PTS"],
    punting: ["NO", "AVG", "In 20", "LONG"], kickReturns: ["NO", "YDS", "LONG", "TD"], puntReturns: ["NO", "YDS", "LONG", "TD"] };
  var GLABEL = { defensive: "Defense", interceptions: "Interceptions", fumbles: "Fumbles", kicking: "Kicking", punting: "Punting", kickReturns: "Kick returns", puntReturns: "Punt returns" };
  function gameSheet(S, h) {
    var ev = S.sc.game, E = S.sc.espn && S.sc.espn.state === "ok" ? S.sc.espn.data : null, g0 = E ? E.games.filter(function (x) { return x.id === ev; })[0] : null;
    var R = S.sc.gameRec && S.sc.gameRec.ev === ev ? S.sc.gameRec : null, G = R && R.state === "ok" ? R.data : null;
    var title = g0 ? g0.teams[0].code + " " + (g0.teams[0].score == null ? "" : g0.teams[0].score) + " @ " + g0.teams[1].code + " " + (g0.teams[1].score == null ? "" : g0.teams[1].score) : "Game stats";
    var top = '<div class="layer"><div class="scrim" data-act="scnflclose"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="Game stats" tabindex="-1"><div class="grab"></div><div class="top"><h3>' + esc(title) + "</h3>" + btn("scnflclose", "btn", "", "Close") + "</div>" +
      btn("scnfl", "link", "", "‹ NFL scores");
    if (!R || R.state === "loading") return top + '<div class="ex pad">Loading the game’s stats…</div></div></div>';
    if (!G) return top + '<div class="card hl"><b>ESPN’s game stats couldn’t be read.</b>' + btn("scgameretry", "btn blk", "", "Try again") + "</div></div></div>";
    var a = G.teams[0], b = G.teams[1], h2 = '<div class="ex">' + esc(G.completed ? "Final" : G.detail || "") + "</div>";
    // the team comparison
    var rows = a.stats.map(function (st) { var o = b.stats.filter(function (x) { return x.key === st.key; })[0]; return "<tr><td class=\"t\">" + esc(st.label) + "</td><td>" + esc(st.value) + "</td><td>" + esc(o ? o.value : "") + "</td></tr>"; }).join("");
    var out = rows ? '<div class="card bandc"><h2 class="band"><span class="in">Team stats</span></h2><table class="lgt"><thead><tr><th class="t"></th><th>' + esc(a.code) + "</th><th>" + esc(b.code) + "</th></tr></thead><tbody>" + rows + "</tbody></table></div>" : "";
    // the viewed team's players in this game, with their fantasy points (MFL live scoring)
    var c = ctx(S, h), me = c ? c.team(viewFid(S)) : null, codes = [a.code, b.code];
    var mine = me ? me.starters.map(function (p) { return { p: p, start: true }; }).concat((me.bench || []).map(function (p) { return { p: p, start: false }; })).filter(function (x) { return codes.indexOf(F.commonCode(x.p.nfl || "")) >= 0; }) : [];
    var own = !!(S.me && S.me.signedIn && me && S.me.fid === viewFid(S));   // fix #5: "Your" only for the signed-in team
    if (mine.length) out += '<div class="card bandc"><h2 class="band"><span class="in">' + (own ? "Your players in this game" : esc(me.name) + " players in this game") + "</span></h2>" + mine.map(function (x) {
      return '<div class="txl"><span class="in">' + btn("card", "plk", ' data-pid="' + esc(x.p.pid) + '" data-x="1"', esc(short(x.p.name))) + ' <small class="mu">' + esc(posText(x.p.pos) + " · " + F.commonCode(x.p.nfl || "") + (x.start ? "" : " · bench")) + '</small></span><b class="nw">' + f1(x.p.live) + " pts</b></div>";
    }).join("") + "</div>";
    // each team's lines
    var PTS = ptsMap(S);
    G.teams.forEach(function (t) {
      var body = t.groups.map(function (gr) {
        var keep = KEEP[gr.group] || gr.labels, idx = keep.map(function (l) { return gr.labels.indexOf(l); });
        if (!gr.rows.length) return "";
        return '<div class="lps">' + esc(GLABEL[gr.group] || gr.group.charAt(0).toUpperCase() + gr.group.slice(1)) + '</div><table class="lgt"><thead><tr><th class="t"></th>' + keep.map(function (l) { return "<th>" + esc(l) + "</th>"; }).join("") + '<th class="nflptc">Pts</th></tr></thead><tbody>' +
          gr.rows.map(function (r) {
            var pt = r.mfl && PTS[r.mfl] != null ? f1(PTS[r.mfl]) : "—", ow = owner(S, r.mfl);
            var nm = r.mfl && S.model && S.model.byId[r.mfl] ? btn("card", "plk", ' data-pid="' + esc(r.mfl) + '" data-x="1"', esc(r.name)) : esc(r.name);
            return '<tr><td class="t">' + nm + (ow ? ' <small class="mu">' + esc(ow) + "</small>" : "") + "</td>" + idx.map(function (i) { return "<td>" + esc(i >= 0 ? r.stats[i] || "" : "") + "</td>"; }).join("") + '<td class="nflptc"><b>' + esc(pt) + "</b></td></tr>";
          }).join("") + "</tbody></table>";
      }).join("");
      if (body) out += '<div class="card bandc"><h2 class="band"><span class="in">' + esc(nick(t.code)) + "</span>" + (t.score == null ? "" : '<span class="sctag">' + esc(String(t.score)) + "</span>") + "</h2>" + body + "</div>";
    });
    return top + h2 + (out || '<div class="ex pad">ESPN has no stats for this game yet.</div>') + '<div class="ex">Stats: ESPN. Pts: UPS points from MFL’s scoring' + (allScored(S) ? " (— = not scored yet)" : " (rostered players only for now)") + ". The team after a name is the UPS team that has him.</div>" + btn("scrules", "link", "", "How UPS scores") + btn("scnflclose", "btn blk", "", "Close") + "</div></div>";
  }
  function nflSheet(S, h) {
    var r = S.sc.nfl, w = week(S), d = r && r.state === "ok" && r.data && Number(r.data.week) === Number(w) ? r.data : null;
    var E = S.sc.espn && S.sc.espn.state === "ok" && Number(S.sc.espn.week) === Number(w) ? S.sc.espn.data : null, espnDown = S.sc.espn && S.sc.espn.state === "error" && Number(S.sc.espn.week) === Number(w);
    var top = '<div class="layer"><div class="scrim" data-act="scnflclose"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="NFL scores" tabindex="-1"><div class="grab"></div><div class="top"><h3>NFL scores · Week ' + w + "</h3>" + btn("scnflclose", "btn", "", "Close") + "</div>";
    if (E) return espnSheet(S, h, E, top);
    if (S.nflRoutes !== false && !espnDown && !(S.sc.espn && Number(S.sc.espn.week) === Number(w))) return top + '<div class="ex pad">Loading the NFL games…</div></div></div>';   // without ESPN's route (the Beta target for now): MFL's schedule straight away
    if (!d || !d.games) return top + '<div class="ex pad">Loading the NFL games…</div></div></div>';
    var rec = records(S), c = ctx(S, h), mineBy = {};
    if (c) c.team(viewFid(S)).starters.forEach(function (p) { var k = F.commonCode(p.nfl || ""); if (k) mineBy[k] = (mineBy[k] || 0) + 1; });
    function row(t, other, g) {
      var k = F.commonCode(t.id), rc = rec && rec[k] ? rec[k].w + "-" + rec[k].l + (rec[k].t ? "-" + rec[k].t : "") : "";
      var won = g.final && t.score != null && other.score != null && t.score > other.score;
      return '<div class="nflt' + (won ? " won" : "") + '"><span class="in"><b>' + esc(nick(t.id)) + "</b>" + (t.poss && g.live ? ' <span class="nflp" aria-label="has the ball">●</span>' : "") + (t.rz && g.live ? ' <span class="scinj">RZ</span>' : "") +
        (rc ? ' <small class="mu">' + esc(rc) + "</small>" : "") + '</span><b class="nfls">' + (t.score == null ? "" : esc(String(t.score))) + "</b></div>";
    }
    function card(g) {
      var a = g.teams[0], b = g.teams[1], st = g.final ? "Final" : g.live ? "Live · " + Math.max(1, Math.ceil(g.secs / 60)) + " min left" : String(F.etKickoff(g.kickoff) || "").replace(":00 ", " ");
      var fav = [a, b].filter(function (t) { return t.spread != null && t.spread < 0; })[0], line = fav ? "Spread: " + F.commonCode(fav.id) + " " + fav.spread : [a, b].some(function (t) { return t.spread === 0; }) ? "Spread: even" : "";
      var mine = (mineBy[F.commonCode(a.id)] || 0) + (mineBy[F.commonCode(b.id)] || 0);
      return '<div class="card nflg' + (g.live ? " live" : "") + '"><div class="nflrows">' + row(a, b, g) + row(b, a, g) + '</div><div class="nflst"><b>' + esc(st) + "</b></div>" +
        '<div class="nflft">' + (line ? '<span class="mu">' + esc(line) + "</span>" : "") + (mine ? '<span class="sctag">' + mine + (mine === 1 ? " starter of yours" : " starters of yours") + "</span>" : "") + "</div></div>";
    }
    var gs = d.games.slice(), live = gs.filter(function (g) { return g.live; }), next = gs.filter(function (g) { return !g.live && !g.final; }).sort(function (x, y) { return x.kickoff - y.kickoff; }), fin = gs.filter(function (g) { return g.final; }).sort(function (x, y) { return y.kickoff - x.kickoff; });
    var out = (live.length ? '<div class="lps wklater">Live</div>' + live.map(card).join("") : "") + (next.length ? '<div class="lps wklater">Still to play</div>' + next.map(card).join("") : "") + (fin.length ? '<div class="lps wklater">Final</div>' + fin.map(card).join("") : "");
    return top + (out || '<div class="ex pad">No NFL games this week.</div>') + (rec ? "" : '<div class="ex">Records are loading.</div>') + '<div class="ex">Scores: MFL' + (S.nflRoutes === false ? "." : ". TV and odds aren’t available right now.") + "</div>" + btn("scnflclose", "btn blk", "", "Close") + "</div></div>";
  }

  // ---- the week picker: the same sheet shape as Team's (Keith 2026-11-28: "current week as an option, prior weeks as a dropdown"); no later
  // weeks (they have no scores) ----

  function weekSheet(S) {
    var c = curWeek(S), w = week(S), open = !!(S.flags && S.flags.scwkpast) || pastWeek(S), past = [];
    for (var n = c - 1; n >= 1; n--) past.push(n);
    function opt(n, label) { var on = n === w; return btn("scweek", "so", ' data-v="' + n + '" aria-pressed="' + on + '"', '<span class="in"><b>Week ' + n + "</b><small>" + label + "</small></span>" + (on ? '<span class="ok">✓</span>' : "")); }
    var h = opt(c, "Current week");
    if (past.length) h += btn("tog", "xt", ' data-v="scwkpast" aria-expanded="' + open + '"', "<span>Played weeks · " + past.length + '</span><span class="go" aria-hidden="true">' + (open ? "▾" : "▸") + "</span>") + (open ? past.map(function (n) { return opt(n, "Final"); }).join("") : "");
    return '<div class="layer"><div class="scrim" data-act="close"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="Choose a week" tabindex="-1"><div class="grab"></div><div class="top"><h3>Choose a week</h3>' + btn("close", "btn", "", "Close") + "</div>" + h + "</div></div>";
  }

  // ---- Projected standings (Keith 2026-11-28: "a projected standings, not just finalized ... if we projected a team would go 11-0 on the week
  // then what's the new projected standings"). lib/projstand.js runs the Worker's own seeding on the standings so far plus this week's games at
  // their projected final scores (the same live projection the matchup header shows). Read only when opened. ----
  function projMod() { var g = typeof self !== "undefined" ? self : this; return g && g.UPS2027 && g.UPS2027.projstand || null; }
  function projTable(S, R, b) {
    var me = viewFid(S), h = '<div class="ex">If every game ends as projected: live points plus each starter’s remaining projection. Seeds follow the same rules as Standings.</div>' +
      (b.sample ? '<div class="ex wn">Before this week: the saved sample of the real standings (' + esc(b.sample) + ", through Week " + esc(String(b.through)) + ").</div>" : "") +
      (R.unresolved ? '<div class="ex wn">A tie the rules don’t settle is open, so part of this order isn’t settled. Standings shows which teams.</div>' : "") +
      '<div class="lgtw"><table class="lgt"><thead><tr><th class="t">Seed</th><th class="t">Team</th><th>W–L</th><th>AP</th><th><span class="sr">Move</span></th></tr></thead><tbody>';
    R.rows.forEach(function (r, i) {
      if (i === 2) h += '<tr class="lgcut lgbye"><td colspan="5">Bye line</td></tr>';
      if (i === 6) h += '<tr class="lgcut"><td colspan="5">Playoff line</td></tr>';
      var mv = r.move ? '<span class="lgmv ' + (r.move > 0 ? "ok" : "wn") + '" aria-label="' + (r.move > 0 ? "up " : "down ") + Math.abs(r.move) + ' from now">' + (r.move > 0 ? "▲" : "▼") + Math.abs(r.move) + "</span>" : "";
      var nw = function (x) { return '<span class="nw">' + x + "</span>"; };
      h += "<tr" + (r.fid === me ? ' class="lgme" aria-current="true"' : "") + '><td class="rk">' + (r.seed != null ? r.seed : "H" + (r.place - 6)) + '</td><td class="t"><b>' + esc(r.name) + '</b><small class="mu scpsw">' + nw("Week " + R.week + ": " + esc(r.wkH2h)) + " · " + nw("AP " + esc(r.wkAp)) + " · " + nw((R.noLineup || {})[r.fid] ? "No lineup set" : f1(r.score) + " proj") + "</small></td><td>" + esc(r.record) + "</td><td>" + esc(r.ap) + "</td><td>" + mv + "</td></tr>";
    });
    return h + "</tbody></table></div>";
  }
  function projCard(S, c) {
    if (pastWeek(S)) return "";   // a played week's standings are on Standings
    var w = week(S), open = !!S.sc.ps;
    var head = btn("scps", "xt", ' aria-expanded="' + open + '"', "<span>Projected standings · after Week " + esc(String(w)) + '</span><span class="go" aria-hidden="true">' + (open ? "▾" : "▸") + "</span>");
    if (!open) return head;
    var b = S.sc.base, PS = projMod(), inner;
    if (!b || b.state === "loading") inner = '<div class="ex">Loading the standings…</div>';
    else if (b.state !== "ok") inner = '<div class="ex">Couldn’t read the standings.</div>' + btn("scpsretry", "btn blk", "", "Try again");
    else if (!projReady(S)) inner = '<div class="ex">' + NO_PROJ + "</div>";
    else {
      var P = pairs(c, viewFid(S)), R = PS ? PS.project(b.data, w, P.mine.concat(P.rest), function (fid) { var t = c.team(fid); return lineupState(t) === "unknown" ? NaN : t.projFinal; }) : { state: "unavailable", why: "The projection code didn’t load." };
      // a team with no lineup set projects 0.0: said plainly, so a table of ties isn't read as a forecast
      var empty = teamsOf(S).filter(function (t) { return lineupState(c.team(t.id)) === "none"; }), none = empty.map(function (t) { return t.name; });
      if (R.state === "ok") { R.noLineup = {}; empty.forEach(function (t) { R.noLineup[t.id] = true; }); }
      inner = R.state === "ok" ? (none.length ? '<div class="ex wn">' + (none.length === 1 ? esc(none[0]) + " has" : none.length + " teams have") + " no lineup set. This table counts " + (none.length === 1 ? "it" : "them") + " as scoring 0 this week.</div>" : "") + projTable(S, R, b) : '<div class="ex">' + esc(R.why) + "</div>";
    }
    return head + '<div class="card bandc scps"><h2 class="band"><span class="in">Projected standings</span><span class="sctag">After Week ' + esc(String(w)) + "</span></h2>" + inner + "</div>";
  }
  function body(S, h) {
    if (!S.model) return F.noLeague(S);   // site review C-24
    var r = S.sc.live, c = ctx(S, h), wb = "";   // the week picker is the Week label in the header (asOf)
    if (!c && pastWeek(S)) {
      var rec = S.intel && S.intel.wk ? S.intel.wk[week(S)] : null;
      return wb + (rec && rec.state === "error" ? '<div class="card hl"><b>Week ' + week(S) + " results couldn’t be read.</b>" + btn("scretry", "btn blk", "", "Try again") + "</div>"
        : rec && rec.state === "ok" ? '<div class="ex pad">MFL has no scores for Week ' + week(S) + ".</div>" : '<div class="ex pad">Loading Week ' + week(S) + "…</div>");
    }
    if (!c) return wb + (r.state === "error" ? '<div class="card hl"><b>Couldn’t read live scoring.</b><div class="ex">' + esc(r.why || "") + "</div>" + btn("scretry", "btn blk", "", "Try again") + "</div>" : '<div class="ex pad">Loading live scoring…</div>');
    var fid = viewFid(S), P = pairs(c, fid), sel = pick(S, P.mine.concat(P.rest));
    // D-03: one context row (team, week), the team's games, one line of links, then the matchup: the score is on screen without scrolling
    if (!sel) return '<div class="ex pad">No games this week.</div>' + allPlay(S, c, h);
    var A = c.team(sel[0]), B = c.team(sel[1]);
    var il = pastWeek(S) ? "" : injuryLine(S);
    return mine(S, c, P, sel) + (il ? '<div class="ex pad">' + il + "</div>" : "") + '<div class="card scmu">' + header(S, c, A, B) + details(S, c, h, A, B) + "</div>" + projCard(S, c);
  }
  // MFL nflSchedule -> { week, clubs: { CLUB: { us, them, final, secs } } }, or null when it is not that shape
  function parseNfl(j) {
    var root = j && j.nflSchedule; if (!root) return null;
    var clubs = {}, games = [];
    arr(root.matchup).forEach(function (m) {
      var t = arr(m && m.team); if (t.length !== 2) return;
      var secs = m.gameSecondsRemaining == null || String(m.gameSecondsRemaining).trim() === "" ? null : Number(m.gameSecondsRemaining);
      var sa = String(t[0].score == null ? "" : t[0].score).trim(), sb = String(t[1].score == null ? "" : t[1].score).trim();
      var na = sa === "" ? null : Number(sa), nb = sb === "" ? null : Number(sb), both = na != null && nb != null && isFinite(na) && isFinite(nb);
      var ball = t.some(function (x) { return String(x && x.hasPossession) === "1"; });   // only to confirm a final (never drawn: it lags; ESPN draws "has ball")
      clubs[String(t[0].id || "").toUpperCase()] = { us: both ? na : null, them: both ? nb : null, secs: secs, final: both && secs === 0, ball: ball };
      clubs[String(t[1].id || "").toUpperCase()] = { us: both ? nb : null, them: both ? na : null, secs: secs, final: both && secs === 0, ball: ball };
      // the game itself, for NFL scores (Keith 2026-11-28): away first, then home; MFL's spread, possession and red zone as sent
      var side = function (x, n) { return { id: String(x.id || "").toUpperCase(), score: both ? n : null, home: String(x.isHome) === "1", spread: x.spread == null || String(x.spread).trim() === "" ? null : Number(x.spread), poss: String(x.hasPossession) === "1", rz: String(x.inRedZone) === "1" }; };
      var g = [side(t[0], na), side(t[1], nb)]; if (g[0].home && !g[1].home) g.reverse();
      games.push({ kickoff: Number(m.kickoff) || 0, secs: secs, final: both && secs === 0, live: secs != null && secs > 0 && (both || secs < 3600), teams: g });
    });
    return { week: Number(root.week) || null, clubs: clubs, games: games };
  }
  // Keith 2026-12-06 (live capture): api.*'s NFL schedule answers from caches of different ages, so back-to-back reads go 0:00 39-38, then
  // 7:04 27-38, then 0:00 39-38. A game's clock never runs backwards, so each game keeps the furthest-along copy seen this week (a tie in
  // progress keeps the newer). Without this, a finished game's row flips between W 39-38 and L 27-38.
  function mergeNfl(prev, next) {
    if (!next || !prev || Number(prev.week) !== Number(next.week)) return next;
    var gone = function (x) { return x && x.secs != null && isFinite(x.secs) ? 3600 - Math.min(3600, Math.max(0, x.secs)) : -1; };
    var clubs = {}, key = function (g) { return (g.teams || []).map(function (t) { return t.id; }).sort().join("|"); };
    Object.keys(prev.clubs || {}).forEach(function (k) { clubs[k] = prev.clubs[k]; });
    Object.keys(next.clubs || {}).forEach(function (k) { var a = prev.clubs ? prev.clubs[k] : null, b = next.clubs[k]; clubs[k] = a && gone(a) > gone(b) ? a : b; });
    var pg = {}; (prev.games || []).forEach(function (g) { pg[key(g)] = g; });
    var games = (next.games || []).map(function (g) { var a = pg[key(g)]; return a && gone(a) > gone(g) ? a : g; });
    return { week: next.week, clubs: clubs, games: games };
  }
  // MFL leagueStandings -> { fid: { w, l, t } } (head-to-head), or null
  function parseStand(j) {
    var fr = j && j.leagueStandings && j.leagueStandings.franchise; if (!fr) return null;
    var out = {};
    arr(fr).forEach(function (f) { var id = pad4(f && f.id); if (id) out[id] = { w: parseInt(f.h2hw, 10) || 0, l: parseInt(f.h2hl, 10) || 0, t: parseInt(f.h2ht, 10) || 0 }; });
    return out;
  }
  // ---- the stat lines behind a player's points (MFL Detailed Results through /api/mfl-detailed) ----
  // MFL's raw lines re-expressed as the current app shows them (site/m/views/scores.js transformLines, a mirror of desktop Game Day): a second yardage
  // line is the milestone bonus; touchdowns grouped by type and length tier ("2 Passing TD (1-49 yd)") with the 50+ yard bonus on its own line; zero-point
  // lines dropped. Totals unchanged.
  var YARD_MS = { Rushing: [100, 150, 200, 250], Receiving: [100, 150, 200], Passing: [300, 375, 425] };
  function statLines(lines) {
    var seenYd = {}, agg = {}, out = [];
    (lines || []).forEach(function (l) {
      var stat = String(l.stat || ""), pts = Number(l.points) || 0;
      var td = stat.match(/^(\d+)\s*yd\s+(.+?)\s+TD$/i);
      if (td) {
        var len = parseInt(td[1], 10), type = td[2], fifty = len >= 50, tier = fifty ? "50+" : "1-49", bk = "B|" + type + "|" + tier;
        if (!agg[bk]) { agg[bk] = { count: 0, points: 0, stat: type + " TD (" + tier + " yd)" }; out.push({ ref: bk }); }
        agg[bk].count++; agg[bk].points += fifty ? (pts - 1) : pts;
        if (fifty) { var nk = "N|" + type; if (!agg[nk]) { agg[nk] = { count: 0, points: 0, stat: "Bonus 50+ yd " + type + " TD", bonus: true }; out.push({ ref: nk }); } agg[nk].count++; agg[nk].points += 1; }
        return;
      }
      var yd = stat.match(/^(\d+)\s+(Rushing|Receiving|Passing)\s+Yards$/i);
      if (yd) {
        var kind = yd[2].charAt(0).toUpperCase() + yd[2].slice(1).toLowerCase();
        if (seenYd[kind]) { var val = parseInt(yd[1], 10), thr = 0; (YARD_MS[kind] || []).forEach(function (m) { if (val >= m) thr = m; }); out.push({ points: pts, stat: "Bonus " + (thr || "") + "+ " + kind + " Yards", bonus: true }); }
        else { seenYd[kind] = true; out.push({ points: pts, stat: stat }); }
        return;
      }
      out.push({ points: pts, stat: stat });
    });
    return out.map(function (e) { if (!e.ref) return e; var a = agg[e.ref]; return { points: a.points, stat: a.count + " " + a.stat, bonus: a.bonus }; })
      .filter(function (e) { return Math.round((Number(e.points) || 0) * 100) !== 0; });
  }
  function findPlayer(S, h, pid) {
    var c = ctx(S, h); if (!c) return null;
    var hit = null;
    teamsOf(S).some(function (t) { var tm = c.team(t.id); return tm.starters.concat(tm.bench).some(function (p) { if (p.pid === pid) { hit = p; return true; } return false; }); });
    return { c: c, p: hit };
  }
  var RUNNING = /quarter|remaining|halftime|\bhalf\b|overtime/i;
  // Keith 2026-12-06: the stat sheet's projection words, every number labeled and built on the live score (the row's own number)
  function projNote(S, p) {
    if (!hasProj(S, p.pid)) return { good: null, text: "Proj –" };
    var op = p.origProj;
    var st = gameState(S, p);   // the row's state: a 0 clock not yet confirmed (End Q4) or overtime is not over
    if (st === "final") { var d = p.live - op, up = d >= 0; return { good: up, text: "Pregame proj " + f1(op) + " · " + (up ? "+" : "") + f1(d) + (up ? " above" : " below") }; }
    if (st === "live" || st === "ot" || st === "end") { var mv = p.projFinal - op, g = mv >= 0; return { good: g, text: "Projected finish " + f1(p.projFinal) + " · Pregame proj " + f1(op) + " · " + (g ? "+" : "") + f1(mv) + " since kickoff" }; }
    return { good: true, text: (f1(p.projFinal) !== f1(op) ? "Projected finish " + f1(p.projFinal) + " · " : "") + "Pregame proj " + f1(op) + " · not played yet" };
  }
  function bdSheet(S, h) {
    var pid = S.sc.bd, w = week(S), f = findPlayer(S, h, pid), p = f && f.p, m = S.model && S.model.byId[pid];
    var name = p ? p.name : m ? m.name : "Player " + pid, rec = S.sc.bdc[w + "|" + pid], out = "";
    var sub = (p ? posText(p.pos) + " · " + F.commonCode(p.nfl || "FA") + " · " : "") + "Week " + w + (p ? " · " + stateLine(S, p) : "");
    out += '<div class="ex">' + esc(sub) + "</div>";
    if (!rec || rec.state === "loading") out += '<div class="ex">Loading the stats…</div>';
    else if (rec.state === "error") out += '<div class="card hl"><b>Couldn’t load the stats.</b><div class="ex">' + esc(rec.why || "") + "</div>" + btn("scbdretry", "btn blk", "", "Try again") + "</div>";
    else {
      var d = rec.data, ls = statLines(d.lines), game = d.player && (d.player.game || d.player.score);
      // Keith 2026-12-06: one clock. While a game runs, MFL's report carries its own ("4th Quarter 09:34 Remaining") from a different read than the
      // row's; the sheet keeps only the clock above (live scoring's, the same read as the points). A finished or upcoming game's line stays.
      if (game && RUNNING.test(String(game))) game = "";
      if (game) out += '<div class="ex"><b>' + esc(game) + "</b></div>";
      if (!ls.length) out += '<div class="ex">' + (p && p.yet ? "Hasn’t played yet." : "No scoring stats this week.") + "</div>";
      else out += '<div class="scbdl">' + ls.map(function (l) { var pos = (Number(l.points) || 0) >= 0; return '<div class="scbdr' + (l.bonus ? " bn" : "") + '"><span class="in">' + esc(l.stat) + '</span><b class="' + (pos ? "ok" : "cr") + '">' + (pos ? "+" : "") + f1(l.points) + "</b></div>"; }).join("") + "</div>";
      var subtotal = d.subtotal != null ? Number(d.subtotal) : (d.lines || []).reduce(function (a, l) { return a + (Number(l.points) || 0); }, 0);
      if (ls.length) out += '<div class="scbdr tot"><span class="in">Total</span><b>' + f1(subtotal) + "</b></div>";
      // Keith 2026-12-06 (Sonny Styles, Week 13: title 10.0, Total 10.5, projected 12.1 while the row said 11.6): the stat lines are a second MFL
      // read (Detailed Results) that can be a play ahead of or behind the live score. The projection is built on the LIVE score, so the row and
      // this sheet always give the same projected finish; when the two reads differ, one line says so and when each was read.
      if (p && f1(subtotal) !== f1(p.live)) {
        var lt = S.sc.live && S.sc.live.at, bt = rec.at, clk = function (ms) { return String(F.etStamp(new Date(ms).toISOString()) || ""); };
        out += '<div class="ex wn scfresh">Stat lines show ' + f1(subtotal) + "; the live score shows " + f1(p.live) + ". They are two MFL reads" +
          (lt && bt ? " (stat lines " + esc(clk(bt)) + ", live score " + esc(clk(lt)) + ")" : "") + " and catch up within a minute or two.</div>";
      }
      if (rec.failed) out += '<div class="ex wn scstale">Couldn’t refresh the stat lines. These were read ' + esc(String(F.etStamp(new Date(rec.at).toISOString()) || "earlier")) + ".</div>";
      var note = p ? projNote(S, p) : null;
      if (note) out += '<div class="ex ' + (note.good == null ? "mu" : note.good ? "ok" : "cr") + '">' + esc(note.text) + "</div>";
      out += '<div class="mu sm">Stat lines: MFL Detailed Results' + (rec.busy ? " · updating…" : "") + "</div>";
    }
    return '<div class="layer"><div class="scrim" data-act="scbdclose"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(name) + ' stats" tabindex="-1"><div class="grab"></div><div class="top"><h3>' + esc(name) + " · " + (!p || unplayed(S, p) ? "–" : f1(p.live)) + "</h3></div>" + out +
      btn("scprof", "btn blk", ' data-pid="' + esc(pid) + '"', "Player profile") + btn("scbdclose", "btn blk", "", "Close") + "</div></div>";
  }
  // Scoring settings (Keith 2026-11-28: "a scoring settings page accessible from the scores page"): MFL's own rules for this league through the
  // Worker, each event named by MFL. Shown as MFL states them: "×1.5" is MFL's per-unit multiplier, "0.1 per 2.5" its per-step value, and a range
  // with a flat value is a tier ("300–374: +1"). Rules that differ by position come first. The category headings are display only; no rule lives here.
  var CAT = [["Passing", "PS PY IN #IT TSY P2 #P PC PA PI2"], ["Rushing", "RS RY R2 #R RA"], ["Receiving", "RC CY C2 CC #C"], ["Kicking", "FG MG EP EM #F"],
    ["Punting", "ANY PI HBP PU"], ["Returns", "PR UY KO KY MF"], ["Fumbles", "FL FC #FT FR"], ["Defense", "DR FF IR IC PD #BF BLF #BP BLP BLE SK QH SF D2 TK AS TKL"]];
  function catOf(code) { for (var i = 0; i < CAT.length; i++) if ((" " + CAT[i][1] + " ").indexOf(" " + code + " ") >= 0) return CAT[i][0]; return "Other"; }
  function ptsText(r) { var p = r.points || {}; if (p.kind === "each") return "×" + p.value; if (p.kind === "per") return p.value + " per " + p.per; if (p.kind === "flat") return (p.value > 0 ? "+" : "") + p.value; return p.text || ""; }
  // a tier's range as written, except the event's open-ended top tier ("425-999", a 50-110 yard touchdown), read as "425+"
  function tierText(r, top) { var p = r.points || {}, rg = r.range || {}; if (p.kind !== "flat") return ptsText(r); var t = rg.lo > 0 && rg.hi >= 99 && rg.hi === top ? rg.lo + "+" : rg.text; return t + ": " + ptsText(r); }
  function rulesSheet(S) {
    var R = S.sc.rules, top = '<div class="layer"><div class="scrim" data-act="scnflclose"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="Scoring settings" tabindex="-1"><div class="grab"></div><div class="top"><h3>Scoring settings</h3>' + btn("scnflclose", "btn", "", "Close") + "</div>";
    if (!R || R.state === "loading") return top + '<div class="ex pad">Loading the league’s scoring…</div></div></div>';
    if (R.state !== "ok") return top + '<div class="card hl"><b>The scoring settings couldn’t be read.</b>' + btn("scrulesretry", "btn blk", "", "Try again") + "</div></div></div>";
    var rules = R.data.rules, all = {};
    rules.forEach(function (r) { r.positions.forEach(function (p) { all[p] = true; }); });
    var every = Object.keys(all), isAll = function (r) { return every.every(function (p) { return r.positions.indexOf(p) >= 0; }); };
    // one entry per event in MFL's order; for an event that differs by position, one line per position group ("Everyone else" for the widest)
    var order = [], ev = {};
    rules.forEach(function (r) { if (!ev[r.code]) { ev[r.code] = { code: r.code, label: r.label, groups: [] }; order.push(ev[r.code]); } var e = ev[r.code], k = r.positions.join("/"), g = e.groups.filter(function (x) { return x.k === k; })[0]; if (!g) { g = { k: k, pos: r.positions, all: isAll(r), rules: [] }; e.groups.push(g); } g.rules.push(r); });
    function vals(g) { var top = g.rules.reduce(function (m, r) { return r.points && r.points.kind === "flat" && r.range && r.range.hi > m ? r.range.hi : m; }, -Infinity); return g.rules.map(function (r) { return '<span class="nw">' + esc(tierText(r, top)) + "</span>"; }).join(""); }   // one tier per line (Keith's phone: no tier split across lines)
    var byPos = order.filter(function (e) { return e.groups.length > 1 || !e.groups[0].all; }), out = "";
    if (byPos.length) out += '<div class="card bandc"><h2 class="band"><span class="in">Differs by position</span></h2>' + byPos.map(function (e) {
      var widest = e.groups.slice().sort(function (a, b) { return b.pos.length - a.pos.length; })[0], covered = {};
      e.groups.forEach(function (g) { g.pos.forEach(function (p) { covered[p] = true; }); });
      var full = every.every(function (p) { return covered[p]; });
      var other = full && e.groups.length > 1 ? widest : null;   // "Everyone else" only when the groups cover every position; it goes last
      return '<div class="lps">' + esc(e.label) + "</div>" + e.groups.filter(function (g) { return g !== other; }).concat(other ? [other] : []).map(function (g) {
        return '<div class="txl"><span class="in">' + esc(g === other ? "Everyone else" : g.pos.join(", ")) + '</span><b class="srv">' + vals(g) + "</b></div>";
      }).join("");
    }).join("") + "</div>";
    var cats = {}, corder = [];
    order.filter(function (e) { return byPos.indexOf(e) < 0; }).forEach(function (e) { var c = catOf(e.code); if (!cats[c]) { cats[c] = []; corder.push(c); } cats[c].push(e); });
    corder.sort(function (a, b) { var A = CAT.map(function (x) { return x[0]; }); return (A.indexOf(a) < 0 ? 99 : A.indexOf(a)) - (A.indexOf(b) < 0 ? 99 : A.indexOf(b)); });
    if (corder.length) out += '<div class="card bandc"><h2 class="band"><span class="in">Every position</span></h2>' + corder.map(function (c) {
      return '<div class="lps">' + esc(c) + "</div>" + cats[c].map(function (e) { return '<div class="txl"><span class="in">' + esc(e.label) + '</span><b class="srv">' + vals(e.groups[0]) + "</b></div>"; }).join("");
    }).join("") + "</div>";
    return top + out + '<div class="ex">From MFL’s settings for this league' + (R.data.described ? "" : " (MFL’s names for the stats couldn’t be read, so its codes are shown)") + ". ×N = points per unit; a range is a bonus tier or a touchdown’s length.</div>" + btn("scnflclose", "btn blk", "", "Close") + "</div></div>";
  }
  function layer(S, h) { return S.sheet === "scbd" && S.sc.bd ? bdSheet(S, h) : S.sheet === "scall" ? allSheet(S, h) : S.sheet === "scap" ? apSheet(S, h) : S.sheet === "scweeks" ? weekSheet(S) : S.sheet === "scnfl" ? nflSheet(S, h) : S.sheet === "scgame" ? gameSheet(S, h) : S.sheet === "scrules" ? rulesSheet(S) : ""; }
  function etTime(ms) { return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }).format(new Date(ms)) + " ET"; }
  function asOf(S) {
    var r = S.sc.live, w = week(S);
    var t = r.state === "ok" && r.at ? etTime(r.at) : "";
    var wk = w ? btn("scweeks", "scwk", ' aria-label="Week ' + w + (pastWeek(S) ? ", final" : ", current") + '. Change week"', "Week " + w + '<span class="go" aria-hidden="true">▾</span>') : "";
    if (pastWeek(S)) return wk + " · final";
    return wk + (t ? " · updated " + t : "") + (anyLive(S) ? " · live" : "");
  }
  function screen(S, h) { return h.scroller(h.header("League", asOf(S)), body(S, h)); }

  // ---- Team › Lineup (parity batch "Team, Lineup, Scores, and player stats" item 2, Keith 2026-12-06: "Use the same player/week data and
  // refresh path as Scores"). One team's points, projections and game states from this file's own reads, math and words, always for the
  // CURRENT week, whatever week League › Scores is showing.
  function atCurrent(S, fn) { var w = S.sc.wk; S.sc.wk = null; try { return fn(); } finally { S.sc.wk = w; } }
  function noteFinalsNow(S) { if (S.sc) atCurrent(S, function () { noteFinals(S); }); }
  var LU_TAG = { live: ["Live", "lv"], ot: ["Live", "lv"], end: ["End Q4", "en"], final: ["Final", "fn"] };
  // ids: the players drawn. planned: the starter ids of a change not yet submitted, else null.
  function sameIds(ids, players) { return ids.length === players.length && players.every(function (p) { return ids.indexOf(p.pid) >= 0; }); }
  function lineupLive(S, h, fid, ids, planned, unsaved) {
    if (!S.sc || !curWeek(S)) return null;
    return atCurrent(S, function () {
      var r = S.sc.live, c = ctx(S, h), t = c ? c.team(fid) : null;
      var out = { state: t && t.hasData ? "ok" : r.state === "error" ? "error" : r.state === "ok" ? "none" : "loading", players: {},
        asOf: "Week " + week(S) + (r.state === "ok" && r.at ? " · updated " + etTime(r.at) : "") + (anyLive(S) ? " · live" : "") };
      if (out.state !== "ok") return out;
      var by = {};
      t.starters.concat(t.bench).forEach(function (p) { by[p.pid] = p; });
      var proj = projOf(S);
      ids.forEach(function (pid) {
        var p = by[pid];
        // not in MFL's live scoring (just added, say): the same two lines, nothing claimed about a game
        if (!p) { out.players[pid] = { pre: true, pts: "–", on: false, proj: hasProj(S, pid) ? "Proj " + f1(proj(pid)) : "Proj –", value: hasProj(S, pid) ? proj(pid) : null, tag: "", cls: "", line: "" }; return; }
        var st = gameState(S, p), pre = unplayed(S, p), tg = LU_TAG[st];
        out.players[pid] = { pre: pre, pts: pre ? "–" : f1(p.live), on: st === "live" || st === "ot",
          proj: !hasProj(S, pid) ? "Proj –" : confirmedDone(S, p) ? "Pregame " + f1(p.origProj) : "Proj " + f1(p.projFinal),
          value: hasProj(S, pid) ? p.projFinal : null, tag: tg ? tg[0] : "", cls: tg ? tg[1] : "", line: tg ? nflLine(S, p) : "" };   // value: what Optimal ranks by
      });
      // the total is MFL's own for the lineup it holds; "–" until one of those starters has played
      out.total = t.starters.every(function (p) { return unplayed(S, p); }) ? "–" : f1(t.live);
      var starters = planned ? planned.map(function (id) { return by[id] || null; }) : t.starters;
      out.without = projReady(S) ? starters.filter(function (p) { return !p || !hasProj(S, p.pid); }).length : 0;
      if (!projReady(S)) out.proj = "Proj –";
      // after a send (planned, nothing unsaved) the feed may still hold the earlier starters; the total then follows the lineup on screen
      else if (!planned || (!unsaved && sameIds(planned, t.starters))) out.proj = teamProj(S, t);   // the Scores header's own words and number
      else out.proj = "Proj " + f1(starters.reduce(function (n, p) { return n + (p ? p.projFinal - p.live : 0); }, t.live)) + (unsaved ? " with your changes" : "");
      return out;
    });
  }

  return { ballSide: ballSide, ballTag: ballTag, lineupLive: lineupLive, noteFinalsNow: noteFinalsNow, week: week, pastWeek: pastWeek, ptsMap: ptsMap, ptsText: ptsText, tierText: tierText, nflRecords: records, parseNfl: parseNfl, mergeNfl: mergeNfl, parseStand: parseStand, pairs: pairs, nflLine: nflLine, clock: clock, hasBall: hasBall, gameState: gameState, noteFinals: noteFinals, muState: muState, muOutcome: muOutcome, statLines: statLines, layer: layer, fresh: fresh, home: home, card: card, screen: screen, body: body, viewFid: viewFid, opponents: opponents, ctx: ctx, blocks: blocks, tally: tally, divName: divName, anyLive: anyLive, anyYet: anyYet, stateLine: stateLine, short: short };
});
