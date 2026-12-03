/* UPS 2027 projected standings. TEST TARGET ONLY. Keith 2026-11-28: "I'd like to see a projected standings, not just finalized ... if we projected
   a team would go 11-0 on the week then what's the new projected standings."
   The seeds are the Worker's OWN code (worker/src/standings_truth.js + seeding.js, packaged unchanged as shared/standings_truth.pure.js and
   shared/seeding.pure.js; scripts/check_shared.mjs proves the copies answer exactly like the originals). This file only feeds it: the standings
   read's played games (every week before this one) plus this week's games at their projected final scores, then compares the result with the
   order before this week. No rule lives here, and there is no network code. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.projstand = api; }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  function g() { return typeof self !== "undefined" ? self : this; }
  function arr(x) { return Array.isArray(x) ? x : []; }
  function rec(x) { return x ? x.w + "-" + x.l + (x.t ? "-" + x.t : "") : ""; }

  // payload: the Worker's /api/standings answer (rows, weekly, weeklyScores, meta, standings_sort).
  // week: the week being played. pairs: [[fidA, fidB], ...] this week's head-to-head games. scoreOf(fid): that team's projected final score.
  // Returns { state: "ok", week, rows: [...] } in projected order, or { state, why } when it cannot be shown honestly.
  function project(payload, week, pairs, scoreOf, engines) {
    var E = engines || { T: g().UPSStandingsTruth, L: g().UPSSeeding };
    if (!E.T || !E.L) return { state: "unavailable", why: "The seeding code didn’t load." };
    var p = payload || {}, meta = p.meta || {}, lastReg = Number(meta.last_regular_season_week);
    if (!Array.isArray(p.rows) || !Array.isArray(p.weekly) || !Array.isArray(p.weeklyScores) || !(lastReg > 0)) return { state: "unavailable", why: "The standings answer is missing the games the projection needs." };
    week = Number(week);
    if (!(week >= 1)) return { state: "unavailable", why: "No week is being played." };
    if (week > lastReg) return { state: "over", why: "The regular season is over, so the seeds are set." };
    var ws = p.weeklyScores.filter(function (r) { return Number(r.w) < week; }).map(function (r) { return { week: Number(r.w), franchise_id: r.fid, team_score: r.ts, is_playoff: r.po }; });
    var gs = p.weekly.filter(function (r) { return Number(r.w) < week; }).map(function (r) { return { week: Number(r.w), franchise_id: r.fid, opponent_franchise_id: r.opp, team_score: r.ts, opponent_score: r.os, is_playoff: r.po }; });
    var through = ws.reduce(function (m, r) { return Math.max(m, r.week); }, 0);
    if (through !== week - 1) return { state: "gap", why: "The standings run through Week " + through + ", so Week " + week + " can’t be added on yet." };
    var fr = p.rows.map(function (r) { return { franchise_id: r.franchise_id, franchise_name: r.franchise_name, division: r.division }; });
    var name = {}; fr.forEach(function (f) { name[f.franchise_id] = f.franchise_name; });
    var score = {}, missing = [];
    fr.forEach(function (f) { var s = Number(scoreOf(f.franchise_id)); if (isFinite(s) && s >= 0) score[f.franchise_id] = Math.round(s * 10) / 10; else missing.push(f.franchise_name); });
    if (missing.length) return { state: "missing", why: "No projection yet for " + missing.join(", ") + "." };
    var games = arr(pairs).filter(function (pr) { return pr && pr.length === 2 && score[pr[0]] != null && score[pr[1]] != null; });
    if (!games.length) return { state: "missing", why: "This week’s games aren’t in live scoring yet." };
    var ladder = { playoffLadders: E.L.playoffLadders, playoffField: E.L.playoffField };
    function seed(w, gm) { return E.T.seedCurrentSeason({ franchises: fr, weeklyScores: w, games: gm, lastRegularSeasonWeek: lastReg, standingsSort: p.standings_sort, ladder: ladder, history: false }); }
    var now = through ? seed(ws, gs) : null;
    var ws2 = ws.concat(fr.map(function (f) { return { week: week, franchise_id: f.franchise_id, team_score: score[f.franchise_id], is_playoff: 0 }; }));
    var gs2 = gs.slice();
    games.forEach(function (pr) {
      gs2.push({ week: week, franchise_id: pr[0], opponent_franchise_id: pr[1], team_score: score[pr[0]], opponent_score: score[pr[1]], is_playoff: 0 });
      gs2.push({ week: week, franchise_id: pr[1], opponent_franchise_id: pr[0], team_score: score[pr[1]], opponent_score: score[pr[0]], is_playoff: 0 });
    });
    var next = seed(ws2, gs2);
    if (next.status !== "ok") return { state: "unavailable", why: "The seeding code couldn’t rank this week (" + next.status + ")." };
    var nowAt = {}; if (now && now.status === "ok") now.order.forEach(function (f, i) { nowAt[f] = i; });
    // this week alone: head to head from the games, All-Play against every other team's projected score
    var ids = fr.map(function (f) { return f.franchise_id; });
    function weekOf(fid) {
      var h = { w: 0, l: 0, t: 0 }, a = { w: 0, l: 0, t: 0 };
      games.forEach(function (pr) { var i = pr.indexOf(fid); if (i < 0) return; var me = score[fid], op = score[pr[1 - i]]; if (me > op) h.w++; else if (me < op) h.l++; else h.t++; });
      ids.forEach(function (o) { if (o === fid) return; if (score[fid] > score[o]) a.w++; else if (score[fid] < score[o]) a.l++; else a.t++; });
      return { h2h: h, ap: a };
    }
    var rows = next.order.map(function (fid, i) {
      var t = next.teams[fid], rs = t.regular_season, wk = weekOf(fid);
      return { fid: fid, name: name[fid], seed: t.playoff_seed == null ? null : t.playoff_seed, place: i + 1, status: t.playoff_status, unresolved: !!t.seed_unresolved,
        record: rec(rs.record), ap: rec(rs.all_play), pf: rs.points_for, score: score[fid], wkH2h: rec(wk.h2h), wkAp: rec(wk.ap),
        move: nowAt[fid] == null ? null : nowAt[fid] - i };
    });
    return { state: "ok", week: week, through: through, rows: rows, unresolved: arr(next.unresolved).length > 0 };
  }
  return { project: project };
});
