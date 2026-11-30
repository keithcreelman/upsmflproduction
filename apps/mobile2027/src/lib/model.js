/* UPS 2027 Preview 0: turns the public reads into the model the two screens draw.
   Only an allowlist of fields is copied from each source. Nothing else the worker sends (extension previews,
   salary-adjustment rows, taxi history) is kept in memory or shown. */
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(req ? require("./format.js") : root.UPS2027.format, req ? require("./adjust.js") : root.UPS2027.adjust);
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.model = api; }
})(typeof self !== "undefined" ? self : this, function (F, A) {
  "use strict";

  function asArray(v) { return Array.isArray(v) ? v : v == null || v === "" ? [] : [v]; }
  function int(v) { var n = parseInt(v, 10); return isFinite(n) ? n : null; }
  // Number(null), Number("") and Number("  ") are all 0, which would draw a missing value as $0: those stay unknown (null).
  function num(v) {
    if (v == null || typeof v === "boolean" || (typeof v === "string" && v.trim() === "")) return null;
    var n = Number(v); return isFinite(n) ? n : null;
  }
  function pad4(v) { var d = String(v == null ? "" : v).replace(/\D/g, ""); return d ? ("0000" + d).slice(-4) : ""; }

  var STATUS = { ROSTER: "active", TAXI_SQUAD: "taxi", INJURED_RESERVE: "ir" };

  // MFL weeklyResults: { weeklyResults: { week, matchup: [ { franchise: [ { id, player: [ { id, status } ] } ] } ] } }.
  // Returns { fid: [player ids who are starters] }, or null if the answer does not have that shape.
  function startersByFranchise(weekly) {
    var wr = weekly && weekly.weeklyResults;
    if (!wr) return null;
    var out = {}, seen = 0;
    asArray(wr.matchup).forEach(function (m) {
      asArray(m && m.franchise).forEach(function (f) {
        var fid = pad4(f && f.id);
        if (!fid) return;
        seen++;
        out[fid] = asArray(f.player).filter(function (p) { return p && p.status === "starter"; }).map(function (p) { return String(p.id); });
      });
    });
    return seen ? out : null;
  }

  function limitsFrom(league) {
    var l = (league && league.league) || {};
    return { roster: int(l.rosterSize), ir: int(l.injuredReserve), taxi: int(l.taxiSquad), starters: int(l.starters && l.starters.count) };
  }

  // Each team's division from MFL's league settings (already read at start): { "0003": { id: "01", name: "LEGION OF BOOM" } }. A team without a
  // named division is left out, so Scores falls back to one list rather than guessing.
  function divisionsFrom(league) {
    var l = (league && league.league) || {}, names = {}, out = {};
    asArray(l.divisions && l.divisions.division).forEach(function (d) { var id = F.str(d && d.id); if (id) names[id] = F.str(d && d.name); });
    asArray(l.franchises && l.franchises.franchise).forEach(function (f) { var id = pad4(f && f.id), d = F.str(f && f.division); if (id && d && names[d]) out[id] = { id: d, name: names[d] }; });
    return out;
  }

  // rw: the /roster-workbench payload. league and weekly may be null when their read failed.
  function build(rw, league, weekly, week, season) {
    var limits = limitsFrom(league);
    var starters = startersByFranchise(weekly);
    var byId = {};
    var teams = asArray(rw && rw.teams).map(function (t) {
      var fid = pad4(t.franchise_id);
      var startSet = starters && starters[fid] ? starters[fid] : null;
      var startIds = {};
      (startSet || []).forEach(function (id) { startIds[id] = true; });
      var players = asArray(t.players).map(function (p) {
        var status = STATUS[p.status] || "active";
        var out = {
          id: String(p.id),
          rawName: F.str(p.name),
          name: F.flipName(p.name),
          rawPos: F.str(p.position),
          pos: F.posGroup(p.position),
          nflTeam: F.str(p.nfl_team),
          // The Front Office read sends salary 0 with salary_unresolved: true when MFL left the salary blank. That is
          // "unknown", never $0: the flag is kept, and the number is dropped.
          salary: p.salary_unresolved === true ? null : num(p.salary),
          salaryUnresolved: p.salary_unresolved === true,
          years: int(p.years) || 0,
          type: F.str(p.type),
          special: F.str(p.special),
          aav: num(p.aav),
          acquisition: F.str(p.acquisition_text),
          // Contracts R17b: the worker's extension options for him (its live re-pricing of the D1 preview rows; the same rows Front Office reads)
          extPreviews: Array.isArray(p.extension_previews) ? p.extension_previews : [],
          status: status,
          bye: int(p.bye),
          espnId: /^\d+$/.test(F.str(p.espn_id)) ? F.str(p.espn_id) : "",
          points: num(p.points),
          order: int(p.order),
          franchiseId: fid,
          franchiseName: F.str(t.franchise_name),
          starter: status === "active" && !!startIds[String(p.id)],
          taxi: { used: int(p.taxi_callups_used), max: int(p.taxi_callups_max), eligible: p.taxi_eligible === true, text: F.str(p.taxi_status && p.taxi_status.text) }
        };
        byId[out.id] = out;
        return out;
      });
      var counts = { active: 0, taxi: 0, ir: 0 };
      players.forEach(function (p) { counts[p.status]++; });
      var sm = t && t.summary && typeof t.summary === "object" ? t.summary : null;
      return {
        id: fid, name: F.str(t.franchise_name), abbrev: F.str(t.franchise_abbrev), icon: F.str(t.icon_url),
        players: players, counts: counts, lineup: startSet ? { state: "ok", count: startSet.length, ids: startSet.slice() } : { state: "unavailable" },
        // The roster read's cap summary, allowlisted: three numbers. The adjustment rows are parsed below and their text is never kept.
        cap: sm ? { capTotal: num(sm.cap_total_dollars), adjTotal: num(sm.salary_adjustment_total_dollars), unresolved: Array.isArray(sm.cap_unresolved) ? sm.cap_unresolved.length > 0 : !!sm.cap_unresolved, rawRows: Array.isArray(sm.salary_adjustment_raw_rows) ? sm.salary_adjustment_raw_rows : null } : null,
        adjust: null
      };
    });
    var resolveName = A.nameResolver({ byId: byId });
    teams.forEach(function (tm) {
      if (tm.cap) {
        var rows = tm.cap.rawRows; tm.cap.rawRows = undefined; delete tm.cap.rawRows;
        tm.adjust = A.parseTeamRows(rows, { fid: tm.id, season: season, total: tm.cap.adjTotal, resolveName: resolveName });
      }
    });
    // The league's salary cap for the season, as the roster read reports it (salary_cap_dollars). It is never typed into the app: without a real
    // number above zero the screen says the total cap is unavailable and draws no available figure.
    var capLimit = num(rw && rw.salary_cap_dollars);
    return { season: season, week: week, asOf: F.str(rw && rw.generated_at), limits: limits, capLimit: capLimit != null && capLimit > 0 ? capLimit : null, teams: teams, byId: byId, divisions: divisionsFrom(league), lastRegWeek: int(league && league.league && league.league.lastRegularSeasonWeek) || null };
  }

  // Bench groups for one team: active players who are not starters, by position group in the league's order.
  function benchGroups(team) {
    var groups = {};
    team.players.forEach(function (p) {
      if (p.status !== "active" || p.starter) return;
      (groups[p.pos] = groups[p.pos] || []).push(p);
    });
    var order = F.POS_ORDER.concat(Object.keys(groups).filter(function (k) { return F.POS_ORDER.indexOf(k) < 0; }));
    return order.filter(function (k) { return groups[k] && groups[k].length; }).map(function (k) {
      return { pos: k, players: groups[k].sort(byContract) };
    });
  }

  function byContract(a, b) {
    var sa = a.salary == null ? -1 : a.salary, sb = b.salary == null ? -1 : b.salary;
    return (sb - sa) || a.name.localeCompare(b.name);
  }

  function starters(team) { return team.players.filter(function (p) { return p.starter; }).sort(function (a, b) { return (F.POS_ORDER.indexOf(a.pos) - F.POS_ORDER.indexOf(b.pos)) || byContract(a, b); }); }
  function reserve(team, status) { return team.players.filter(function (p) { return p.status === status; }).sort(byContract); }

  // Market R14 (Keith 2026-11-28: "the player card should be the same player card used throughout the site"): one lookup for the profile. A rostered
  // player comes from the roster read; a free agent (on no roster) is drawn from MFL's player list (name, position, NFL club only), marked status "fa",
  // with no contract, salary or franchise. null while neither has him (the players read may still be loading).
  function playerOf(S, pid) {
    var id = String(pid == null ? "" : pid), m = S && S.model;
    if (!m || !id) return null;
    if (m.byId[id]) return m.byId[id];
    var r = S.intel && S.intel.players, e = r && r.state === "ok" && r.data && r.data.byId ? r.data.byId[id] : null;
    if (!e || !e.name) return null;
    return { id: id, rawName: F.str(e.name), name: F.flipName(e.name), rawPos: F.str(e.pos), pos: F.posGroup(e.pos), nflTeam: F.str(e.club), salary: null, salaryUnresolved: false,
      years: 0, type: "", special: "", aav: null, acquisition: "", status: "fa", bye: null, espnId: "", points: null, order: null, franchiseId: "", franchiseName: "", starter: false,
      taxi: { used: null, max: null, eligible: false, text: "" } };
  }

  return { build: build, divisionsFrom: divisionsFrom, startersByFranchise: startersByFranchise, benchGroups: benchGroups, starters: starters, reserve: reserve, pad4: pad4, playerOf: playerOf };
});
