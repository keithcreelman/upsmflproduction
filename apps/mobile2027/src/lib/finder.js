/* UPS 2027 Players (R22, Keith 2026-11-30 "go": search plus stat leaders). One screen, opened from the 🔍 in every screen's heading:
     - nothing typed: the season's leaders at the chosen position (UPS fantasy points, highest first);
     - a name typed: every player in MFL's list whose name matches, rostered or free agent.
   Each row names the team that holds the player (or "FA") and opens the same player profile as everywhere else.
   Sources, all reads the app already makes, none new to the worker: MFL's player list (positions, clubs, names), the season table Team › Performance
   uses (MFL's weekly scores for the finished weeks, lib/tabviews.js seasonTable) and the rosters in the league read. Pure: no network, no storage, no DOM. */
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(req ? require("./format.js") : root.UPS2027.format);
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.finder = api; }
})(typeof self !== "undefined" ? self : this, function (F) {
  "use strict";
  var esc = F.esc;
  // the positions UPS starts (MFL's codes); team defenses and team kickers never show
  var GROUPS = [["all", "All"], ["QB", "QB", ["QB"]], ["RB", "RB", ["RB"]], ["WR", "WR", ["WR"]], ["TE", "TE", ["TE"]], ["K", "K", ["PK"]], ["P", "P", ["PN"]],
    ["DL", "DL", ["DT", "DE"]], ["LB", "LB", ["LB"]], ["DB", "DB", ["CB", "S"]]];
  var UPS_POS = { QB: 1, RB: 1, WR: 1, TE: 1, PK: 1, PN: 1, DT: 1, DE: 1, LB: 1, CB: 1, S: 1 };
  var SORTS = [["pts", "Season"], ["ppg", "PPG"]];
  var PAGE = 40;

  function fresh() { return { open: false, mode: "players", q: "", pos: "all", sort: "pts", more: 0, rq: "", topic: "" }; }   // mode: players | rules (R24); rq, topic: the Rules search and open topic
  function posText(p) { return p === "PK" ? "K" : p === "PN" ? "P" : p; }
  function inGroup(pos, g) { var G = GROUPS.filter(function (x) { return x[0] === g; })[0]; return !G || !G[2] || G[2].indexOf(pos) >= 0; }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(); }
  // "St. Brown, Amon-Ra" matches "amon", "st brown", "amon ra st brown" and "st brown amon": every typed word must start a word of the name
  function matches(rawName, q) {
    var words = norm(q).split(" ").filter(Boolean); if (!words.length) return true;
    var parts = norm(rawName.replace(",", " ")).split(" ");
    var flat = norm(F.flipName(rawName)), flat2 = norm(rawName.replace(",", " "));
    return words.every(function (w) { return parts.some(function (p) { return p.indexOf(w) === 0; }); }) || flat.indexOf(norm(q)) === 0 || flat2.indexOf(norm(q)) === 0;
  }
  function num(v) { return typeof v === "number" && isFinite(v) ? v : null; }
  // loaded after this file in the page, so it is found when first needed (require in tests, the page's UPS2027 namespace otherwise)
  function TV() { return typeof require === "function" ? require("./tabviews.js") : UPS2027.tabviews; }
  function fmt(v) { return v === undefined ? "…" : TV().seasonF1(num(v)); }
  function shortTeam(t) { return t ? (/^\d+$/.test(String(t.abbrev || "")) || !t.abbrev ? t.name : t.abbrev) : ""; }

  // what is ready: { state: "loading" | "error" | "ok", season }. A typed name is found as soon as the player list is in; the leaders need the season too.
  function readiness(S) {
    var I = S.intel || {}, pl = I.players;
    if (pl && pl.state === "error") return { state: "error" };
    if (!pl || pl.state !== "ok") return { state: "loading" };
    var T = TV().seasonTable(S);
    if (String((S.fd && S.fd.q) || "").trim()) return { state: "ok", season: T };
    return { state: T.state === "loading" || T.state === "error" ? T.state : "ok", season: T };
  }
  // the rows for the screen, already filtered and sorted. Players with a recorded season score come first, highest first.
  function list(S) {
    var I = S.intel || {}, f = S.fd, byId = I.players.data.byId, T = TV().seasonTable(S), m = S.model, teamOf = {};
    (m.teams || []).forEach(function (t) { teamOf[t.id] = t; });
    var q = String(f.q || "").trim(), out = [];
    Object.keys(byId).forEach(function (id) {
      var e = byId[id]; if (!UPS_POS[e.pos] || !inGroup(e.pos, f.pos)) return;
      if (q && !matches(e.name, q)) return;
      var held = m.byId[id], rec = T.state === "ok" ? T.of(id) : null, wait = T.state === "loading";
      var pts = wait ? undefined : rec && !rec.bad ? rec.total : null;
      if (!q && pts == null) return;   // leaders: only players with a recorded season score
      out.push({ id: id, name: F.flipName(e.name), pos: e.pos, club: e.club, pts: pts, ppg: wait ? undefined : rec && !rec.bad ? rec.ppg : null, team: held ? teamOf[held.franchiseId] : null });
    });
    var key = f.sort === "ppg" ? "ppg" : "pts";
    out.sort(function (a, b) {
      var x = a[key], y = b[key];
      if (x == null && y != null) return 1; if (y == null && x != null) return -1;
      return ((y || 0) - (x || 0)) || ((b.pts || 0) - (a.pts || 0)) || a.name.localeCompare(b.name);
    });
    return out;
  }

  // a leader's rank: 1 + the players strictly ahead on the sorted figure, so tied players share it (the stat ranks' rule); no figure, no rank
  function rankAt(all, i, key) {
    var v = all[i][key]; if (v == null) return "—";
    var r = i; while (r > 0 && all[r - 1][key] === v) r--; return r + 1;
  }
  function chips(S) {
    return '<div class="mkchips" role="group" aria-label="Position">' + GROUPS.map(function (g) {
      return '<button class="chipb" data-act="fdpos" data-v="' + g[0] + '" aria-pressed="' + (S.fd.pos === g[0]) + '">' + g[1] + "</button>";
    }).join("") + "</div>";
  }
  function head(S) {
    return '<div class="mkhd fdhd" role="group" aria-label="Sort"><span class="fdhp">Player</span>' + SORTS.map(function (s) {
      var on = S.fd.sort === s[0];
      return '<button class="mkcol" data-act="fdsort" data-v="' + s[0] + '" aria-pressed="' + on + '" aria-label="Sort by ' + (s[0] === "pts" ? "season points" : "points per game") + '">' + (on ? "▾" : "") + s[1] + "</button>";
    }).join("") + "</div>";
  }
  function row(x, rank) {
    var who = x.team ? esc(shortTeam(x.team)) : "FA";
    return '<div class="mkr fdr">' + (rank ? '<span class="fdk">' + rank + "</span>" : "") + '<div class="in"><button class="link mkname" data-act="card" data-pid="' + esc(x.id) + '" data-x="1">' + esc(x.name) + "</button>" +
      '<div class="mu sm">' + esc(posText(x.pos) + (x.club && x.club !== "FA" ? " · " + F.commonCode(x.club) : "")) + " · " + (x.team ? "<b>" + who + "</b>" : who) + "</div></div>" +   // no NFL club: not said twice ("DT · FA")
      '<span class="mkn"><b>' + fmt(x.pts) + '</b></span><span class="mkn">' + fmt(x.ppg) + "</span></div>";
  }
  // the screen (the app's heading, then the search box and the position chips, then the list), drawn with the app's own heading and scroller
  function screen(S, h, seg) {
    var f = S.fd, rd = readiness(S), q = String(f.q || "").trim();
    var top = h.header("Players", "", false);
    var ctl = (seg || "") + '<div class="fdtop"><input id="fdq" type="search" placeholder="Search all players" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(f.q) +
      '" aria-label="Search all players"><button class="btn" data-act="fdclose">Done</button></div>' + chips(S);
    var broke = '<div class="card hl"><b>Couldn’t read MFL’s players or season points.</b><button class="btn blk" data-act="fdretry">Try again</button></div>';
    if (rd.state === "error") return h.scroller(top, ctl + broke);
    if (rd.state !== "ok") return h.scroller(top, ctl + '<div class="mu ctr sm">Loading players…</div>');
    var all = list(S), T = rd.season, n = PAGE * (f.more + 1), key = f.sort === "ppg" ? "ppg" : "pts";
    var g = GROUPS.filter(function (x) { return x[0] === f.pos; })[0];
    if (!all.length) return h.scroller(top, ctl + '<div class="mu ctr sm">' + (q ? "No player matches “" + esc(q) + "”" + (f.pos !== "all" ? " at " + esc(g[1]) : "") + "." : T.state === "none" ? "No week has finished yet." : "No season points yet.") + "</div>");
    var note = q ? all.length + (all.length === 1 ? " player" : " players") : (f.pos === "all" ? "Leaders" : esc(g[1]) + " leaders") + " · UPS points";
    if (T.state === "ok") note += " · through Week " + T.week;
    return h.scroller(top, ctl + (T.state === "error" ? broke : "") + '<div class="mu sm fdnote">' + note + '</div><div class="card rows mkl fdl">' + head(S) +
      all.slice(0, n).map(function (x, i) { return row(x, q ? 0 : rankAt(all, i, key)); }).join("") + "</div>" +
      (all.length > n ? '<button class="btn blk" data-act="fdmore">Show ' + Math.min(PAGE, all.length - n) + " more</button>" : ""));
  }

  return { fresh: fresh, list: list, rankAt: rankAt, matches: matches, readiness: readiness, screen: screen, GROUPS: GROUPS };
});
