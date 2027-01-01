// COPY, do not edit: the released phone app's data.js at 6180ab9d, without its comments. Made by tests/live_phone_copy.check.mjs --write.
// source sha256 0d8b7bc441b0ee788aec09e4c7dd66ea87404dd36c6043258ed3a18c36d4782e
/* eslint-disable */
export default function install(self) {
const window = self, globalThis = self, module = undefined, require = undefined, UPS2027 = (self.UPS2027 = self.UPS2027 || {});
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.data = api; }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var RULES = [
    { path: "/roster-workbench", query: ["L", "YEAR"] },
    { path: "/api/mfl-export", query: ["TYPE", "L", "YEAR", "JSON", "W", "DETAILS", "PLAYERS", "BRACKET_ID"], types: ["league", "weeklyResults", "playerScores", "players", "nflSchedule", "nflByeWeeks", "schedule", "playoffBrackets", "playoffBracket", "leagueStandings"] },
    { path: "/api/standings", query: ["year"] },
    { path: "/api/current-lineup-week", query: ["L", "YEAR"] },
    { path: "/api/cap-penalty/preview", query: ["L", "YEAR"] },
    { path: "/api/player-status", query: ["season", "L"] },
    { path: "/api/lineup-matchups", query: ["YEAR", "W"] },
    { path: "/api/cap-adjustments/next-season", query: ["L", "YEAR"] },
    { path: "/api/player-weekly-box", query: ["season", "mfl_id", "L"] },
    { path: "/api/player-seasons", query: ["mfl_id", "L"] },
    { path: "/api/player-projections", query: ["season", "week", "ids"] },
    { path: "/api/position-season-stats", query: ["season", "through", "group", "L"] }
  ];
  var MFL_PROJ_TYPES = RULES.filter(function (r) { return r.path === "/api/mfl-export"; })[0].types.concat(["projectedScores", "transactions", "futureDraftPicks"]);
  var TEST_RULES = [{ path: "/api/nfl-scoreboard", query: ["season", "week", "type"] }, { path: "/api/nfl-game", query: ["event", "season"] }, { path: "/api/scoring-rules", query: ["L", "YEAR"] },
    { path: "/api/nfl-news", query: ["season", "team"] }, { path: "/api/nfl-depth", query: ["team", "season"] },
    { path: "/api/nfl-reported", query: ["part", "season"] },
    { path: "/api/league-events", query: ["season", "from", "limit", "kickoffs"] },
    { path: "/admin/contract-submissions", query: ["L", "YEAR"] }];
  function rulesFor(cfg) {
    if (!cfg || cfg.projections !== "mfl") return RULES;
    return RULES.map(function (r) { return r.types ? { path: r.path, query: r.query, types: MFL_PROJ_TYPES } : r; }).concat(TEST_RULES);
  }
  var SECRET_NAME = /mfl_user_id|apikey|api_key|key|token|session|cookie|password|auth/i;
  var PROJECTION_IDS = 80;
  var POSITION_GROUPS = ["QB", "RB", "WR", "TE", "PK", "PN", "DL", "LB", "DB"];
  function normIds(ids) {
    var raw = Array.isArray(ids) ? ids : String(ids == null ? "" : ids).split(","), seen = {}, out = [];
    for (var i = 0; i < raw.length; i++) {
      var id = String(raw[i] == null ? "" : raw[i]).trim();
      if (!id && !Array.isArray(ids)) continue;
      if (!/^\d{1,7}$/.test(id)) return null;
      if (!seen[id]) { seen[id] = 1; out.push(id); }
    }
    return out.sort(function (a, b) { return Number(a) - Number(b); });
  }
  function numOrNull(v) { return typeof v === "number" && isFinite(v) ? v : null; }
  function strOrNull(v) { return typeof v === "string" && v ? v : null; }
  function check(url, workerBase, rules) {
    rules = rules || RULES;
    var u;
    try { u = new URL(url); } catch (e) { return { ok: false, reason: "not a web address" }; }
    var base;
    try { base = new URL(workerBase); } catch (e) { return { ok: false, reason: "no worker address configured" }; }
    if (u.protocol !== "https:" || u.origin !== base.origin) return { ok: false, reason: "not the UPS worker" };
    if (u.username || u.password || u.hash) return { ok: false, reason: "address carries credentials or a fragment" };
    var rule = null;
    for (var i = 0; i < rules.length; i++) if (rules[i].path === u.pathname) rule = rules[i];
    if (!rule) return { ok: false, reason: "path not allowed: " + u.pathname };
    var type = null;
    var names = [];
    u.searchParams.forEach(function (v, k) { names.push(k); if (k === "TYPE") type = v; });
    for (var j = 0; j < names.length; j++) {
      if (SECRET_NAME.test(names[j])) return { ok: false, reason: "credential-like query name: " + names[j] };
      if (rule.query.indexOf(names[j]) < 0) return { ok: false, reason: "query name not allowed: " + names[j] };
    }
    if (rule.types && rule.types.indexOf(type) < 0) return { ok: false, reason: "export type not allowed: " + type };
    return { ok: true, rule: rule };
  }
  function createLoader(cfg, fetchImpl) {
    var log = [];
    function q(o) { return Object.keys(o).map(function (k) { return encodeURIComponent(k) + "=" + encodeURIComponent(o[k]); }).join("&"); }
    var base = String(cfg.workerBase).replace(/\/+$/, "");
    var L = cfg.leagueId, Y = cfg.season;
    var urls = {
      roster: base + "/roster-workbench?" + q({ L: L, YEAR: Y }),
      league: base + "/api/mfl-export?" + q({ TYPE: "league", L: L, YEAR: Y, JSON: 1 }),
      week: base + "/api/current-lineup-week?" + q({ L: L, YEAR: Y }),
      weekly: function (w) { return base + "/api/mfl-export?" + q({ TYPE: "weeklyResults", L: L, YEAR: Y, JSON: 1, W: w }); },
      mflProjections: function (w) { return base + "/api/mfl-export?" + q({ TYPE: "projectedScores", L: L, YEAR: Y, JSON: 1, W: w }); },
      scores: function (w) { return base + "/api/mfl-export?" + q({ TYPE: "playerScores", L: L, YEAR: Y, JSON: 1, W: w }); },
      players: base + "/api/mfl-export?" + q({ TYPE: "players", L: L, YEAR: Y, JSON: 1 }),
      penalty: base + "/api/cap-penalty/preview?" + q({ L: L, YEAR: Y }),
      status: base + "/api/player-status?" + q({ season: Y, L: L }),
      matchups: function (w) { return base + "/api/lineup-matchups?" + q({ YEAR: Y, W: w }); },
      nextSeason: base + "/api/cap-adjustments/next-season?" + q({ L: L, YEAR: Y }),
      schedule: function (w) { return base + "/api/mfl-export?" + q({ TYPE: "nflSchedule", L: L, YEAR: Y, JSON: 1, W: w }); },
      byes: base + "/api/mfl-export?" + q({ TYPE: "nflByeWeeks", L: L, YEAR: Y, JSON: 1 }),
      standings: base + "/api/standings?" + q({ year: Y }),
      fantasySchedule: base + "/api/mfl-export?" + q({ TYPE: "schedule", L: L, YEAR: Y, JSON: 1 }),
      leagueStandings: base + "/api/mfl-export?" + q({ TYPE: "leagueStandings", L: L, YEAR: Y, JSON: 1 }),
      brackets: base + "/api/mfl-export?" + q({ TYPE: "playoffBrackets", L: L, YEAR: Y, JSON: 1 }),
      bracket: function (id) { return base + "/api/mfl-export?" + q({ TYPE: "playoffBracket", L: L, YEAR: Y, JSON: 1, BRACKET_ID: id }); },
      transactions: base + "/api/mfl-export?" + q({ TYPE: "transactions", L: L, YEAR: Y, JSON: 1 }),
      contractLog: base + "/admin/contract-submissions?" + q({ L: L, YEAR: Y }),
      futurePicks: base + "/api/mfl-export?" + q({ TYPE: "futureDraftPicks", L: L, YEAR: Y, JSON: 1 }),
      bio: function (id) { return base + "/api/mfl-export?" + q({ TYPE: "players", L: L, YEAR: Y, JSON: 1, DETAILS: 1, PLAYERS: id }); },
      nflBoard: function (w) { return base + "/api/nfl-scoreboard?" + q({ season: Y, week: w }); },
      nflGame: function (ev) { return base + "/api/nfl-game?" + q({ event: ev, season: Y }); },
      scoringRules: base + "/api/scoring-rules?" + q({ L: L, YEAR: Y }),
      nflNews: function (team) { return base + "/api/nfl-news?" + q(team ? { season: Y, team: team } : { season: Y }); },
      nflReported: function (part) { return base + "/api/nfl-reported?" + q({ part: part, season: Y }); },
      nflDepth: function (team) { return base + "/api/nfl-depth?" + q({ team: team, season: Y }); },
      fullSchedule: base + "/api/mfl-export?" + q({ TYPE: "nflSchedule", L: L, YEAR: Y, JSON: 1, W: "ALL" }),
      contractCalendar: base + "/api/league-events?" + q({ season: Y, from: "all", limit: 50, kickoffs: "1,3,5" }),
      leagueDates: function (season) { return base + "/api/league-events?" + q({ season: season, from: "all", limit: 50 }); },
      box: function (id) { return base + "/api/player-weekly-box?" + q({ season: Y, mfl_id: id, L: L }); },
      seasons: function (id) { return base + "/api/player-seasons?" + q({ mfl_id: id, L: L }); },
      projections: function (season, week, ids) { return base + "/api/player-projections?" + q({ season: season, week: week, ids: ids }); },
      positionStats: function (season, through, group) { return base + "/api/position-season-stats?" + q(cfg.data === "recorded" ? { season: season, through: through, group: group } : { season: season, through: through, group: group, L: L }); }
    };
    function get(url, label) {
      var entry = { label: label, method: "GET", at: Date.now(), path: "", type: "", status: null, bytes: null, ms: null, refused: "" };
      log.push(entry);
      var chk = check(url, base, rulesFor(cfg));
      try { var pu = new URL(url); entry.path = pu.pathname; entry.type = pu.searchParams.get("TYPE") || ""; } catch (e) { entry.path = String(url).slice(0, 60); }
      if (!chk.ok) { entry.refused = chk.reason; return Promise.reject(new Error("Request refused: " + chk.reason)); }
      var t0 = Date.now();
      var ctl = typeof AbortController === "function" ? new AbortController() : null;
      var timer = ctl ? setTimeout(function () { ctl.abort(); }, 25000) : null;
      return fetchImpl(url, { method: "GET", credentials: "omit", mode: "cors", cache: "no-store", redirect: "error", signal: ctl ? ctl.signal : undefined })
        .then(function (r) {
          entry.status = r.status;
          if (!r.ok) throw new Error("HTTP " + r.status);
          return r.text();
        })
        .then(function (text) {
          entry.bytes = text.length; entry.ms = Date.now() - t0;
          return JSON.parse(text);
        })
        .then(function (j) { if (timer) clearTimeout(timer); return j; }, function (e) {
          if (timer) clearTimeout(timer);
          entry.ms = Date.now() - t0;
          if (e && e.name === "AbortError") throw new Error("Timed out");
          throw e;
        });
    }
    function settle(p) {
      return p.then(function (data) { return { state: "ok", data: data }; }, function (e) { return { state: "error", data: null, error: String(e && e.message || e) }; });
    }
    var memo = {}, projMemo = {};
    var LIMIT = { status: 4 * 60 * 1000 + 30 * 1000, matchups: 5 * 60 * 1000, weekly: 60 * 60 * 1000, scores: 10 * 60 * 1000, players: 6 * 60 * 60 * 1000, box: 60 * 60 * 1000, projections: 5 * 60 * 1000, positionStats: 60 * 60 * 1000 };
    function cached(key, limit, run, force, store) {
      var box = store || memo, m = box[key], now = Date.now();
      if (!force && m) {
        if (m.state === "loading") return m.promise;
        if ((m.state === "ok" || m.state === "absent") && now - m.at <= limit) return m.promise;
        if (m.state === "error" && now - m.at <= 60 * 1000) return m.promise;
      }
      var rec = { state: "loading", at: now, promise: null };
      rec.promise = run().then(function (r) { rec.state = r.state; rec.at = Date.now(); return r; });
      box[key] = rec;
      return rec.promise;
    }
    function clearErrors() { [memo, projMemo].forEach(function (box) { Object.keys(box).forEach(function (k) { if (box[k].state === "error" || box[k].state === "loading") delete box[k]; }); }); }
    function clearAll() { memo = {}; }
    function forgetProjections() { projMemo = {}; }
    function stripReturn(j) {
      var out = {}; Object.keys(j).forEach(function (k) { if (k !== "players" && k !== "returns") out[k] = j[k]; });
      out.players = {}; out.returns = {};
      Object.keys(j.players).forEach(function (id) {
        var e = j.players[id] || {}, c = {};
        Object.keys(e).forEach(function (k) {
          var v = e[k];
          if ((k === "mfl" || k === "roster") && v && typeof v === "object") {
            var w = {}, r = null; Object.keys(v).forEach(function (f) { if (f !== "exp_return" && f !== "return_date") w[f] = v[f]; else { r = r || {}; r[f] = v[f]; } });
            v = w;
            if (r) { out.returns[id] = out.returns[id] || {}; out.returns[id][k] = r; }
          }
          c[k] = v;
        });
        out.players[id] = c;
      });
      return out;
    }
    function loadStatus(force) {
      return cached("status", LIMIT.status, function () {
        return settle(get(urls.status, "injury status")).then(function (r) {
          if (r.state !== "ok") return r;
          var j = r.data;
          if (!j || j.ok !== true || !j.players || typeof j.players !== "object") return { state: "error", data: null, error: "Unexpected answer" };
          return { state: "ok", data: stripReturn(j), at: Date.now() };
        });
      }, force);
    }
    function loadMatchups(week, force) {
      return cached("mu:" + week, LIMIT.matchups, function () {
        return settle(get(urls.matchups(week), "NFL games, week " + week)).then(function (r) {
          if (r.state !== "ok") return r;
          var j = r.data;
          if (!j || j.ok === false || !j.matchups || typeof j.matchups !== "object") return { state: "error", data: null, error: "Unexpected answer" };
          var games = {}, avg = {}, season = {};
          Object.keys(j.matchups).forEach(function (t) { var g = j.matchups[t] || {}; var rr = Number(g.rushDefRank), pr = Number(g.passDefRank); games[t] = { opp: String(g.opp || ""), isHome: g.isHome === true, kickoff: Number(g.kickoff) || 0, status: String(g.status || ""),
            rushDefRank: rr >= 1 && rr <= 32 && Math.floor(rr) === rr ? rr : null, passDefRank: pr >= 1 && pr <= 32 && Math.floor(pr) === pr ? pr : null }; });
          Object.keys(j.playerWindow || {}).forEach(function (id) { var w = j.playerWindow[id] || {}; if (isFinite(Number(w.avg)) && w.avg != null) avg[id] = { avg: Number(w.avg), games: Number(w.games) || 0 }; if (w.total != null && isFinite(Number(w.total)) && w.games != null && isFinite(Number(w.games))) season[id] = { total: Number(w.total), games: Number(w.games) }; });
          var latest = j.season && isFinite(Number(j.season.latestFinalWeek)) ? Number(j.season.latestFinalWeek) : null;
          var lastComplete = j.season && j.season.lastCompleteWeek != null && isFinite(Number(j.season.lastCompleteWeek)) ? Number(j.season.lastCompleteWeek) : null;
          var horizon = {};
          Object.keys(j.horizon || {}).forEach(function (t) { var a = j.horizon[t]; if (Array.isArray(a)) horizon[t] = a.map(function (g) { return { wk: Number(g && g.wk), opp: String(g && g.opp || ""), isHome: !!(g && g.isHome) }; }); });
          var defPpg = {}, wu = Array.isArray(j.weeksUsed) ? j.weeksUsed.map(Number).filter(function (x) { return x >= 1 && x <= 18 && Math.floor(x) === x; }) : [];
          Object.keys(j.defRatings && typeof j.defRatings === "object" ? j.defRatings : {}).forEach(function (t) {
            var row = j.defRatings[t] || {}, o = {};
            Object.keys(row).forEach(function (g) { var c = row[g] || {}, n = Number(c.ppgRank), of = Number(c.ppgOf); if (n >= 1 && of >= n && of <= 32 && Math.floor(n) === n && Math.floor(of) === of) o[g] = { n: n, of: of }; });
            defPpg[String(t).toUpperCase()] = o;
          });
          var defWeeks = wu.length ? { from: Math.min.apply(null, wu), to: Math.max.apply(null, wu) } : null;
          return { state: "ok", data: { week: Number(j.week) || Number(week), games: games, avg: avg, season: season, latestFinal: latest, lastComplete: lastComplete, horizon: horizon, horizonWeeks: Array.isArray(j.horizonWeeks) ? j.horizonWeeks.map(Number) : [], hist: pickHist(j), asOf: String(j.as_of || ""),
            defPpg: defPpg, defWeeks: defWeeks, defYear: String(j.ratingYear || ""), defPrior: j.priorSeason === true }, at: Date.now() };
        });
      }, force);
    }
    var HIST_KEYS = ["teamHistoryState", "teamHistoryReason", "teamHistoryThrough", "teamHistory", "teamHistoryMissing", "teamHistoryConflict", "teamHistoryFirst"];
    function pickHist(j) {
      var any = false, o = {};
      HIST_KEYS.forEach(function (k) { if (Object.prototype.hasOwnProperty.call(j, k)) { any = true; o[k] = j[k]; } });
      return any ? o : null;
    }
    function loadScores(week, force) {
      return cached("ps:" + week, LIMIT.scores, function () {
        return settle(get(urls.scores(week), "player scores, week " + week)).then(function (r) {
          if (r.state !== "ok") return r;
          var ps = r.data && r.data.playerScores, rows = ps && ps.playerScore;
          rows = Array.isArray(rows) ? rows : rows ? [rows] : [];
          if (!ps || !rows.length) return { state: "error", data: null, error: "Unexpected answer" };
          var map = {};
          rows.forEach(function (e) {
            if (!e || e.id == null) return;
            var sc = e.score, pid = String(e.id);
            if (sc == null || (typeof sc === "string" && sc.trim() === "")) return;
            var n = typeof sc === "number" ? sc : typeof sc === "string" && /^-?\d+(?:\.\d+)?$/.test(sc.trim()) ? Number(sc.trim()) : NaN;
            var unreadable = !isFinite(n) || Math.abs(n * 100 - Math.round(n * 100)) > 1e-6;
            if (unreadable) map[pid] = typeof sc === "string" ? sc.trim() : "unreadable"; else if (typeof map[pid] !== "string") map[pid] = n;
          });
          return { state: "ok", data: { week: Number(week), scores: map }, at: Date.now() };
        });
      }, force);
    }
    function loadWeekly(week, force) {
      return cached("wk:" + week, LIMIT.weekly, function () {
        return settle(get(urls.weekly(week), "lineups and scores, week " + week)).then(function (r) {
          if (r.state === "ok" && !(r.data && r.data.weeklyResults)) return { state: "error", data: null, error: "Unexpected answer" };
          if (r.state === "ok") r.at = Date.now();
          return r;
        });
      }, force);
    }
    function loadWeekNow() { return settle(get(urls.week, "lineup week check")); }
    function loadCore() {
      clearAll();
      var rw = settle(get(urls.roster, "roster and contracts"));
      var league = settle(get(urls.league, "league limits"));
      var weekRead = settle(get(urls.week, "current lineup week"));
      return Promise.all([rw, league, weekRead]).then(function (r) {
        var wk = r[2].state === "ok" && r[2].data && r[2].data.ok !== false ? parseInt(r[2].data.week, 10) : NaN;
        var week = isFinite(wk) ? wk : null;
        var weeklyP = week ? loadWeekly(week, true) : Promise.resolve({ state: "error", data: null, error: "Lineup week unknown" });
        return weeklyP.then(function (weekly) { return { roster: r[0], league: r[1], week: week, weekRead: r[2], weekly: weekly }; });
      });
    }
    function loadNextSeason(force) {
      return cached("ns", 10 * 60 * 1000, function () {
        return settle(get(urls.nextSeason, "next-season adjustments")).then(function (r) {
          if (r.state !== "ok") return r;
          if (!r.data || typeof r.data !== "object") return { state: "error", data: null, error: "Unexpected answer" };
          return { state: "ok", data: r.data, at: Date.now() };
        });
      }, force);
    }
    function loadPlayers(force) {
      return cached("players", LIMIT.players, function () {
        return settle(get(urls.players, "player list")).then(function (r) {
          if (r.state !== "ok") return r;
          var pl = r.data && r.data.players, rows = pl && pl.player;
          rows = Array.isArray(rows) ? rows : rows ? [rows] : [];
          if (!rows.length) return { state: "error", data: null, error: "Unexpected answer" };
          var byId = {};
          rows.forEach(function (e) {
            if (!e || e.id == null) return;
            var id = String(e.id).trim(), name = typeof e.name === "string" ? e.name.trim() : "";
            if (id && name) byId[id] = { pos: String(e.position == null ? "" : e.position).trim(), club: String(e.team == null ? "" : e.team).trim(), name: name };
          });
          if (!Object.keys(byId).length) return { state: "error", data: null, error: "Unexpected answer" };
          return { state: "ok", data: { byId: byId }, at: Date.now() };
        });
      }, force);
    }
    function loadCalendar(parse, force) {
      return cached("cal", 10 * 60 * 1000, function () {
        return Promise.all([settle(get(urls.byes, "NFL bye weeks")), settle(get(urls.fullSchedule, "NFL schedule, all weeks"))]).then(function (rs) {
          if (rs[0].state !== "ok") return rs[0];
          if (rs[1].state !== "ok") return rs[1];
          var cal = null; try { cal = parse(rs[0].data, rs[1].data); } catch (e) { cal = null; }
          if (!cal) return { state: "error", data: null, error: "Unexpected answer" };
          cal.days = gameDays(rs[1].data);
          return { state: "ok", data: cal, at: Date.now() };
        });
      }, force);
    }
    function gameDays(j) {
      var out = {}, fs = j && j.fullNflSchedule, list = fs ? fs.nflSchedule : null;
      list = Array.isArray(list) ? list : list ? [list] : [];
      list.forEach(function (e) {
        if (!e || e.week == null) return;
        var ms = Array.isArray(e.matchup) ? e.matchup : e.matchup ? [e.matchup] : [];
        out[String(e.week).trim()] = ms.map(function (m) {
          var tm = m && Array.isArray(m.team) ? m.team : [];
          return { kickoff: m && m.kickoff != null ? String(m.kickoff) : null, secs: m && m.gameSecondsRemaining != null ? String(m.gameSecondsRemaining) : null,
            teams: tm.map(function (t) { return { id: String(t && t.id || ""), isHome: t && t.isHome != null ? String(t.isHome) : null, score: t && t.score != null ? String(t.score) : null }; }) };
        });
      });
      return out;
    }
    function settleStatus(url, label) {
      var p = get(url, label), entry = log[log.length - 1];
      return settle(p).then(function (r) { r.status = entry ? entry.status : null; return r; });
    }
    function absentIf404(r) { return r.state === "error" && r.status === 404 ? { state: "absent", data: null, error: "Not available" } : r; }
    function loadBio(id, force) {
      var pid = String(id == null ? "" : id).trim();
      if (!/^\d{1,7}$/.test(pid)) return Promise.resolve({ state: "error", data: null, error: "Unexpected player id" });
      return cached("bio:" + pid, LIMIT.players, function () {
        return settleStatus(urls.bio(pid), "player details " + pid).then(function (r) {
          if (cfg.data === "recorded") r = absentIf404(r);
          if (r.state !== "ok") return r;
          var pl = r.data && r.data.players, row = pl && pl.player;
          row = Array.isArray(row) ? row[0] : row;
          if (!row || String(row.id) !== pid) return { state: "error", data: null, error: "Unexpected answer" };
          return { state: "ok", data: row, at: Date.now() };
        });
      }, force);
    }
    function loadSeasons(id, force) {
      var pid = String(id == null ? "" : id).trim();
      if (!/^\d{1,7}$/.test(pid)) return Promise.resolve({ state: "error", data: null, error: "Unexpected player id" });
      var bad = { state: "error", data: null, error: "Unexpected answer" };
      return cached("seasons:" + pid, LIMIT.players, function () {
        return settleStatus(urls.seasons(pid), "past seasons, player " + pid).then(function (r) {
          r = absentIf404(r);
          if (r.state !== "ok") return r;
          var j = r.data;
          if (!j || j.ok !== true || String(j.mfl_id) !== String(Number(pid)) || !Array.isArray(j.seasons)) return bad;
          var seen = {}, out = [];
          for (var i = 0; i < j.seasons.length; i++) {
            var x = j.seasons[i], y = x ? Number(x.season) : NaN;
            if (!(Math.floor(y) === y && y > 2000) || seen[y]) return bad;
            seen[y] = true;
            var g = numOrNull(x.games_played), pts = numOrNull(x.points_total), rk = numOrNull(x.pos_ppg_rank);
            var held = x.rank_pending && Array.isArray(x.rank_pending.fields) && x.rank_pending.fields.indexOf("pos_ppg_rank") >= 0;
            out.push({ season: y, group: /^[A-Z]{1,3}$/.test(String(x.pos_group || "")) ? String(x.pos_group) : "",
              games: g != null && g >= 0 && Math.floor(g) === g ? g : null, points: pts, seasonRank: !held && rk != null && rk >= 1 ? rk : null, pending: !!held });
          }
          out.sort(function (a, b) { return b.season - a.season; });
          return { state: "ok", data: { through: numOrNull(j.loaded_through), seasons: out }, at: Date.now() };
        });
      }, force);
    }
    function loadWeeklyBox(id, force) {
      var pid = String(id == null ? "" : id).trim();
      if (!/^\d{1,7}$/.test(pid)) return Promise.resolve({ state: "error", data: null, error: "Unexpected player id" });
      return cached("box:" + pid, LIMIT.box, function () {
        return settleStatus(urls.box(pid), "game stats, player " + pid).then(function (r) {
          if (cfg.data === "recorded") r = absentIf404(r);
          if (r.state !== "ok") return r;
          var j = r.data;
          if (!j || j.ok !== true || !Array.isArray(j.weeks)) return { state: "error", data: null, error: "Unexpected answer" };
          return { state: "ok", data: j, at: Date.now() };
        });
      }, force);
    }
    function projections(season, week, ids, force) {
      var s = String(season == null ? "" : season).trim(), w = Number(week);
      if (!/^\d{4}$/.test(s) || !(Math.floor(w) === w && w >= 1 && w <= 22)) return Promise.resolve({ state: "error", data: null, error: "Unexpected season or week" });
      var list = normIds(ids);
      if (!list) return Promise.resolve({ state: "error", data: null, error: "Unexpected player id" });
      if (!list.length) return Promise.resolve({ state: "ok", data: { season: Number(s), week: w, provider: "", projections: {} } });
      if (cfg.projections === "mfl") return mflProjections(s, w, list, force);
      var groups = [];
      for (var i = 0; i < list.length; i += PROJECTION_IDS) groups.push(list.slice(i, i + PROJECTION_IDS));
      return Promise.all(groups.map(function (g) {
        var url = urls.projections(s, w, g.join(","));
        return cached("proj:" + url, LIMIT.projections, function () {
          return settleStatus(url, "projections, week " + w).then(function (r) {
            r = absentIf404(r);
            if (r.state !== "ok") return r;
            var j = r.data;
            if (!j || j.ok !== true || Number(j.season) !== Number(s) || Number(j.week) !== w || !j.projections || typeof j.projections !== "object" || Array.isArray(j.projections)) return { state: "error", data: null, error: "Unexpected answer" };
            var out = {};
            for (var k = 0; k < g.length; k++) {
              var e = Object.prototype.hasOwnProperty.call(j.projections, g[k]) ? j.projections[g[k]] : undefined;
              if (e === undefined) return { state: "error", data: null, error: "Unexpected answer" };
              if (e !== null && (typeof e !== "object" || Array.isArray(e))) return { state: "error", data: null, error: "Unexpected answer" };
              out[g[k]] = e === null ? null : { projected_score: numOrNull(e.projected_score), captured_at: strOrNull(e.captured_at), first_projected: numOrNull(e.first_projected), first_captured_at: strOrNull(e.first_captured_at), capture_count: numOrNull(e.capture_count) };
            }
            return { state: "ok", data: { provider: String(j.provider || ""), projections: out }, at: Date.now() };
          });
        }, force);
      })).then(function (rs) {
        for (var a = 0; a < rs.length; a++) if (rs[a].state === "error") return { state: "error", data: null, error: rs[a].error };
        for (var b = 0; b < rs.length; b++) if (rs[b].state !== "ok") return { state: "absent", data: null, error: "Not available" };
        var merged = {}, provider = "";
        rs.forEach(function (r) { provider = provider || r.data.provider; Object.keys(r.data.projections).forEach(function (id) { merged[id] = r.data.projections[id]; }); });
        return { state: "ok", data: { season: Number(s), week: w, provider: provider, projections: merged } };
      });
    }
    function weekProjections(w, force) {
      w = Number(w);
      if (cfg.projections !== "mfl") return Promise.resolve({ state: "absent", data: null, error: "Not available" });
      if (!(Math.floor(w) === w && w >= 1 && w <= 22)) return Promise.resolve({ state: "error", data: null, error: "Unexpected week" });
      return cached("mproj:" + w, LIMIT.projections, function () {
        return settle(get(urls.mflProjections(w), "MFL projections, week " + w)).then(function (r) {
          if (r.state !== "ok") return r;
          var ps = r.data && r.data.projectedScores;
          if (!ps || Number(ps.week) !== w) return { state: "error", data: null, error: "Unexpected answer" };
          var rows = ps.playerScore == null ? [] : Array.isArray(ps.playerScore) ? ps.playerScore : [ps.playerScore], all = {};
          rows.forEach(function (x) { var v = String(x && x.score == null ? "" : x.score).trim(); if (x && /^\d+$/.test(String(x.id)) && /^-?\d+(\.\d{1,2})?$/.test(v)) all[String(x.id)] = Number(v); });
          return { state: "ok", data: { all: all, at: new Date().toISOString() }, at: Date.now() };
        });
      }, force, projMemo);
    }
    function mflProjections(s, w, list, force) {
      return weekProjections(w, force).then(function (r) {
        if (r.state !== "ok") return r;
        var out = {};
        list.forEach(function (id) { var v = Object.prototype.hasOwnProperty.call(r.data.all, id) ? r.data.all[id] : null; out[id] = v == null ? null : { projected_score: v, captured_at: r.data.at, first_projected: null, first_captured_at: null, capture_count: 1 }; });
        return { state: "ok", data: { season: Number(s), week: w, provider: "MFL", live: true, projections: out } };
      });
    }
    function positionSeasonStats(season, through, group, force) {
      var s = String(season == null ? "" : season).trim(), t = Number(through), g = String(group == null ? "" : group).trim().toUpperCase();
      if (!/^\d{4}$/.test(s) || !(Math.floor(t) === t && t >= 1 && t <= 18) || POSITION_GROUPS.indexOf(g) < 0) return Promise.resolve({ state: "error", data: null, error: "Unexpected season, week or group" });
      var url = urls.positionStats(s, t, g);
      return cached("pss:" + url, LIMIT.positionStats, function () {
        return settleStatus(url, "season totals, " + g + " through week " + t).then(function (r) {
          r = absentIf404(r);
          if (r.state !== "ok") return r;
          var j = r.data;
          if (!j || j.ok !== true || Number(j.season) !== Number(s) || Number(j.through) !== t || j.group !== g || !Array.isArray(j.players)) return { state: "error", data: null, error: "Unexpected answer" };
          return { state: "ok", data: j, at: Date.now() };
        });
      }, force);
    }
    function loadStandings(force) {
      return cached("standings", 10 * 60 * 1000, function () {
        return settle(get(urls.standings, "standings")).then(function (r) {
          if (r.state !== "ok") return r;
          var j = r.data;
          if (!j || j.ok !== true || !Array.isArray(j.rows)) return { state: "error", data: null, error: "Unexpected answer" };
          return { state: "ok", data: j, at: Date.now() };
        });
      }, force);
    }
    function loadBrackets(force) {
      return cached("brackets", 5 * 60 * 1000, function () {
        return settle(get(urls.brackets, "playoff brackets")).then(function (r) {
          if (r.state !== "ok") return r;
          var L = r.data && r.data.playoffBrackets ? r.data.playoffBrackets.playoffBracket : null;
          var ids = (Array.isArray(L) ? L : L ? [L] : []).map(function (b) { return String(b && b.id || ""); }).filter(function (id) { return /^\d{1,2}$/.test(id); }).slice(0, 10);
          if (!ids.length) return { state: "error", data: null, error: "No brackets" };
          return Promise.all(ids.map(function (id) { return settle(get(urls.bracket(id), "playoff bracket " + id)); })).then(function (rs) {
            var byId = {}; rs.forEach(function (x, i) { if (x.state === "ok" && x.data && x.data.playoffBracket) byId[ids[i]] = x.data; });
            return { state: "ok", data: { list: r.data, byId: byId }, at: Date.now() };
          });
        });
      }, force);
    }
    function loadOffenseIdp(force) {
      return cached("offidp", 5 * 60 * 1000, function () {
        return settle(get(urls.leagueStandings, "offense and IDP totals")).then(function (r) {
          if (r.state !== "ok") return r;
          var fr = r.data && r.data.leagueStandings && r.data.leagueStandings.franchise;
          fr = Array.isArray(fr) ? fr : fr ? [fr] : [];
          if (!fr.length) return { state: "error", data: null, error: "Unexpected answer" };
          var map = {}; fr.forEach(function (f) { if (f && /^\d{4}$/.test(String(f.id))) map[f.id] = { op: f.op, dp: f.dp }; });
          return { state: "ok", data: map, at: Date.now() };
        });
      }, force);
    }
    function loadFantasySchedule(force) {
      return cached("fsched", 6 * 60 * 60 * 1000, function () {
        return settle(get(urls.fantasySchedule, "league schedule")).then(function (r) {
          if (r.state !== "ok") return r;
          var ws = r.data && r.data.schedule && r.data.schedule.weeklySchedule;
          ws = Array.isArray(ws) ? ws : ws ? [ws] : [];
          if (!ws.length) return { state: "error", data: null, error: "Unexpected answer" };
          var byWeek = {}, bad = false;
          ws.forEach(function (e) {
            var w = parseInt(e && e.week, 10); if (!(w >= 1)) { bad = true; return; }
            var ms = Array.isArray(e.matchup) ? e.matchup : e.matchup ? [e.matchup] : [];
            byWeek[w] = ms.map(function (m) { var f = m && Array.isArray(m.franchise) ? m.franchise : []; return f.length === 2 ? [String(f[0].id), String(f[1].id)] : null; });
            if (byWeek[w].some(function (p) { return !p; })) bad = true;
          });
          if (bad) return { state: "error", data: null, error: "Unexpected answer" };
          return { state: "ok", data: { byWeek: byWeek, raw: r.data }, at: Date.now() };
        });
      }, force);
    }
    function loadTransactions(force) {
      return cached("tx", 2 * 60 * 1000, function () {
        return settle(get(urls.transactions, "transactions")).then(function (r) {
          if (r.state !== "ok") return r;
          if (!r.data || !r.data.transactions) return { state: "error", data: null, error: "Unexpected answer" };
          return { state: "ok", data: r.data, at: Date.now() };
        });
      }, force);
    }
    function loadContractLog(force) {
      return cached("clog", 2 * 60 * 1000, function () {
        return settle(get(urls.contractLog, "contract log")).then(function (r) {
          if (r.state !== "ok") return r;
          var d = r.data;
          if (!d || d.ok !== true || !Array.isArray(d.submissions) || String(d.season) !== String(Y) || String(d.league_id) !== String(L)) return { state: "error", data: null, error: "Unexpected answer" };
          return { state: "ok", data: d, at: Date.now() };
        });
      }, force);
    }
    function loadFuturePicks(force) {
      return cached("fdp", 5 * 60 * 1000, function () {
        return settle(get(urls.futurePicks, "future draft picks")).then(function (r) {
          if (r.state !== "ok") return r;
          if (!r.data || !r.data.futureDraftPicks) return { state: "error", data: null, error: "Unexpected answer" };
          return { state: "ok", data: r.data.futureDraftPicks, at: Date.now() };
        });
      }, force);
    }
    function loadNflBoard(week, force) {
      return cached("nflb:" + week, 30 * 1000, function () {
        return settle(get(urls.nflBoard(week), "NFL scores")).then(function (r) {
          if (r.state !== "ok") return r;
          if (!r.data || r.data.ok !== true || !Array.isArray(r.data.games)) return { state: "error", data: null, error: "Unexpected answer" };
          return { state: "ok", data: r.data, at: Date.now() };
        });
      }, force);
    }
    function loadNflGame(ev, force) {
      return cached("nflg:" + ev, 30 * 1000, function () {
        return settle(get(urls.nflGame(ev), "NFL game stats")).then(function (r) {
          if (r.state !== "ok") return r;
          if (!r.data || r.data.ok !== true || !Array.isArray(r.data.teams)) return { state: "error", data: null, error: "Unexpected answer" };
          return { state: "ok", data: r.data, at: Date.now() };
        });
      }, force);
    }
    function loadNflNews(team, force) {
      return cached("nfln:" + (team || "all"), 5 * 60 * 1000, function () {
        return settle(get(urls.nflNews(team), "NFL news")).then(function (r) {
          if (r.state !== "ok") return r;
          if (!r.data || r.data.ok !== true || !Array.isArray(r.data.items)) return { state: "error", data: null, error: "Unexpected answer" };
          return { state: "ok", data: r.data, at: Date.now() };
        });
      }, force);
    }
    function loadNflReported(part, force) {
      return cached("nflr:" + part, 5 * 60 * 1000, function () {
        return settle(get(urls.nflReported(part), part === "social" ? "reporters' posts" : "team-site news")).then(function (r) {
          if (r.state !== "ok") return r;
          if (!r.data || r.data.ok !== true || !Array.isArray(r.data.items)) return { state: "error", data: null, error: "Unexpected answer" };
          return { state: "ok", data: r.data, at: Date.now() };
        });
      }, force);
    }
    function loadNflDepth(team, force) {
      return cached("nfld:" + team, 30 * 60 * 1000, function () {
        return settle(get(urls.nflDepth(team), "NFL depth chart")).then(function (r) {
          if (r.state !== "ok") return r;
          var d = r.data, ok = d && d.ok === true && (team === "ALL" ? d.teams && typeof d.teams === "object" : Array.isArray(d.groups));
          if (!ok) return { state: "error", data: null, error: "Unexpected answer" };
          return { state: "ok", data: d, at: Date.now() };
        });
      }, force);
    }
    function loadContractCalendar(force) {
      return cached("ccal", 10 * 60 * 1000, function () {
        return settle(get(urls.contractCalendar, "contract calendar")).then(function (r) {
          if (r.state !== "ok") return r;
          if (!r.data || !Array.isArray(r.data.events)) return { state: "error", data: null, error: "Unexpected answer" };
          return { state: "ok", data: r.data, at: Date.now() };
        });
      }, force);
    }
    function loadLeagueDates(season, force) {
      return cached("ldates:" + season, 10 * 60 * 1000, function () {
        return settle(get(urls.leagueDates(season), "league dates " + season)).then(function (r) {
          if (r.state !== "ok") return r;
          if (!r.data || !Array.isArray(r.data.events)) return { state: "error", data: null, error: "Unexpected answer" };
          return { state: "ok", data: r.data, at: Date.now() };
        });
      }, force);
    }
    function loadScoringRules(force) {
      return cached("rules", 6 * 60 * 60 * 1000, function () {
        return settle(get(urls.scoringRules, "scoring settings")).then(function (r) {
          if (r.state !== "ok") return r;
          if (!r.data || r.data.ok !== true || !Array.isArray(r.data.rules) || !r.data.rules.length) return { state: "error", data: null, error: "Unexpected answer" };
          return { state: "ok", data: r.data, at: Date.now() };
        });
      }, force);
    }
    function loadSchedule(week, parse, force) {
      return cached("sched:" + week, 2 * 60 * 1000, function () {
        return settle(get(urls.schedule(week), "NFL schedule, week " + week)).then(function (r) {
          if (r.state !== "ok") return r;
          var games = null; try { games = parse(r.data, week); } catch (e) { games = null; }
          if (!games) return { state: "error", data: null, error: "Unexpected answer" };
          return { state: "ok", data: { week: Number(week), games: games }, at: Date.now() };
        });
      }, force);
    }
    function chargeOf(c) {
      if (!c || typeof c !== "object") return null;
      var y = Number(c.applies_to_season);
      return c.ok === true && Math.floor(y) === y && y > 2000 ? { ok: true, season: y } : { ok: false, reason: String(c.reason || "unresolved") };
    }
    function loadPenalty() {
      return settle(get(urls.penalty, "contract calculations")).then(function (r) {
        if (r.state !== "ok") return r;
        var j = r.data;
        if (!j || j.ok !== true || !j.players || typeof j.players !== "object") return { state: "error", data: null, error: "Unexpected answer" };
        return { state: "ok", data: j.players, meta: { calculatedAt: String(j.calculated_at || ""), earnedThroughWeek: j.earned_through_week == null ? null : Number(j.earned_through_week), season: String(j.season || "") , charge: chargeOf(j.charge) } };
      });
    }
    function summary() {
      var by = { requests: log.length, ok: 0, failed: 0, refused: 0, nonGet: 0 };
      log.forEach(function (e) {
        if (e.method !== "GET") by.nonGet++;
        if (e.refused) by.refused++;
        else if (e.status && e.status >= 200 && e.status < 300) by.ok++;
        else by.failed++;
      });
      return by;
    }
    return { urls: urls, log: log, get: get, loadWeekNow: loadWeekNow, loadCore: loadCore, loadPenalty: loadPenalty, loadNextSeason: loadNextSeason, loadPlayers: loadPlayers, loadCalendar: loadCalendar, loadSchedule: loadSchedule, loadStatus: loadStatus, loadMatchups: loadMatchups, loadScores: loadScores, loadWeekly: loadWeekly, loadStandings: loadStandings, loadBrackets: loadBrackets, loadOffenseIdp: loadOffenseIdp, loadFantasySchedule: loadFantasySchedule, loadTransactions: loadTransactions, loadContractLog: loadContractLog, loadFuturePicks: loadFuturePicks, loadNflBoard: loadNflBoard, loadNflGame: loadNflGame, loadScoringRules: loadScoringRules, loadContractCalendar: loadContractCalendar, loadLeagueDates: loadLeagueDates, loadNflNews: loadNflNews, loadNflDepth: loadNflDepth, loadNflReported: loadNflReported, loadWeeklyBox: loadWeeklyBox, loadSeasons: loadSeasons, loadBio: loadBio, projections: projections, weekProjections: weekProjections, forgetProjections: forgetProjections, positionSeasonStats: positionSeasonStats, clearErrors: clearErrors, summary: summary };
  }
  return { RULES: RULES, rulesFor: rulesFor, check: check, createLoader: createLoader, PROJECTION_IDS: PROJECTION_IDS, POSITION_GROUPS: POSITION_GROUPS, normIds: normIds };
});
}
