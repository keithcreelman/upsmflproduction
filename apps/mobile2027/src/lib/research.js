/* UPS 2027 player news and NFL depth charts. TEST TARGET ONLY. Keith 2026-11-29: "Next is player news ... and also NFL Dpeth Chart";
   placement ruled "Player card + Market": Market › News and Market › Depth, and on every player card a News tab (his depth-chart spot, then
   ESPN's news on him).
   Source: ESPN through the Worker (/api/nfl-news, /api/nfl-depth). News is ESPN's OWN reporting only: the headline, when, the players and teams
   it tags, and a link to read it on espn.com. RotoWire's updates are not ours to show, so a player card links to his MFL page for those.
   Players carry MFL's id only through MFL's own espn_id (exact ids, never names). This file only draws; it has no network code. */
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(req ? require("./format.js") : root.UPS2027.format, req ? require("./photo.js") : root.UPS2027.photo);
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.research = api; }
})(typeof self !== "undefined" ? self : this, function (F, PH) {
  "use strict";
  var esc = F.esc;
  function arr(x) { return Array.isArray(x) ? x : []; }
  function btn(a, cls, attrs, label) { return '<button class="' + cls + '" data-act="' + a + '"' + attrs + ">" + label + "</button>"; }
  function fresh() { return { news: {}, rep: {}, nsrc: "all", nmore: false, nopen: {}, nleague: false, depth: {}, nf: "all", nteam: "", dview: "pos", dpos: "QB", dteam: "", dside: "offense" }; }
  var TEAMS = ["ARI", "ATL", "BAL", "BUF", "CAR", "CHI", "CIN", "CLE", "DAL", "DEN", "DET", "GB", "HOU", "IND", "JAX", "KC", "LAC", "LAR", "LV", "MIA", "MIN", "NE", "NO", "NYG", "NYJ", "PHI", "PIT", "SEA", "SF", "TB", "TEN", "WAS"];

  function ago(iso) {
    var t = Date.parse(iso); if (!isFinite(t)) return "";
    var m = Math.max(0, Math.round((Date.now() - t) / 60000));
    return m < 60 ? m + "m ago" : m < 48 * 60 ? Math.round(m / 60) + "h ago" : Math.round(m / 1440) + "d ago";
  }
  function teamOf(S, fid) { return S.model ? S.model.teams.filter(function (x) { return x.id === fid; })[0] : null; }
  function abbr(t) { return t ? (t.abbrev && !/^\d+$/.test(t.abbrev) ? t.abbrev : t.name) : ""; }
  // who has him in UPS: "yours", the team's short name, or FA
  function tag(S, M, mfl) {
    var p = mfl && M ? M.playerOf(S, mfl) : null; if (!p) return "";
    if (p.status === "fa" || !p.franchiseId) return '<span class="rstg fa">FA</span>';
    var mine = S.me && S.me.signedIn && S.me.fid === p.franchiseId;
    return '<span class="rstg' + (mine ? " me" : "") + '">' + esc(mine ? "Yours" : abbr(teamOf(S, p.franchiseId))) + "</span>";
  }
  function who(S, M, mfl, name) {
    var p = mfl && M ? M.playerOf(S, mfl) : null;
    return (p ? btn("card", "plk", ' data-pid="' + esc(mfl) + '" data-x="1"', esc(name || p.name)) : '<span>' + esc(name) + "</span>") + tag(S, M, mfl);
  }
  function rec(S, kind, key) { var h = S.rs && S.rs[kind]; return h ? h[key] || null : null; }
  function waitOr(r, what, retry) {
    if (!r || r.state === "loading") return '<div class="ex pad">Loading ' + what + "…</div>";
    if (r.state !== "ok") return '<div class="card hl"><b>ESPN’s ' + what + " couldn’t be read.</b>" + btn(retry, "btn blk", "", "Try again") + "</div>";
    return "";
  }

  // ---------- news ----------
  function idsOf(it) { return arr(it.athletes).concat(arr(it.mentions)).map(function (a) { return a.mfl; }).filter(Boolean); }
  var NF = [["all", "All"], ["mine", "My players"], ["fa", "Free agents"]];
  var SRC = [["all", "All sources"], ["espn", "ESPN"], ["bluesky", "Reporters"], ["team", "Team sites"]];
  function keep(S, M, it, f) {
    if (f === "all") return true;
    return idsOf(it).some(function (id) {
      var p = M ? M.playerOf(S, id) : null; if (!p) return false;
      return f === "fa" ? p.status === "fa" || !p.franchiseId : !!(S.me && S.me.signedIn && p.franchiseId === S.me.fid);
    });
  }
  function onTeam(S, M, it, code) {
    if (!code) return true;
    if (arr(it.teams).indexOf(code) >= 0) return true;
    return idsOf(it).some(function (id) { var p = M ? M.playerOf(S, id) : null; return p && F.commonCode(p.nflTeam || "") === code; });
  }
  function partLine(r, what) {
    if (!r || r.state === "loading") return what + " loading";
    if (r.state !== "ok") return what + " couldn’t be read";
    return arr(r.data.missing).length ? "no answer from " + r.data.missing.join(", ") : "";
  }
  // The NFL clubs the signed-in owner's players are on. "My players" reads each club's own ESPN feed: ESPN returns at most 50 stories a
  // request (no paging), which league-wide is under a day and for one club about two weeks (measured 2026-12-07).
  function myClubs(S) {
    var t = S.me && S.me.signedIn ? teamOf(S, S.me.fid) : null, out = [];
    arr(t && t.players).forEach(function (p) { var c = F.commonCode(p.nflTeam || ""); if (TEAMS.indexOf(c) >= 0 && out.indexOf(c) < 0) out.push(c); });
    return out.sort();
  }
  var DAY = typeof Intl !== "undefined" ? new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" }) : null;
  // ESPN's stories from one feed or several, each story once; how far back every feed reaches (floor), what is still loading or failed
  function espnPart(feeds) {
    var seen = {}, out = { items: [], wait: 0, bad: [], ok: 0, floor: 0 };
    feeds.forEach(function (f) {
      if (!f.r || f.r.state === "loading") { out.wait++; return; }
      if (f.r.state !== "ok") { out.bad.push(f.code); return; }
      var oldest = 0; out.ok++;
      arr(f.r.data.items).forEach(function (it) {
        var at = Date.parse(it.published); if (isFinite(at) && (!oldest || at < oldest)) oldest = at;
        var k = it.id || it.headline; if (seen[k]) return; seen[k] = 1; out.items.push(it);
      });
      if (oldest > out.floor) out.floor = oldest;
    });
    return out;
  }
  // Market › News, one card per PLAYER (Keith 2026-11-29: "feels messy ... any way to consolidate?"; the layout of the Research › Player News
  // screen he sent): his photo, name, position and team, who has him in UPS, then the newest headline with its source and time. Every other
  // update about him folds under "N more". A story naming no player goes to League headlines, folded at the bottom.
  // the time window (Keith 2026-11-29: "default last 7 days but also give last 14 and 28"); an item with no readable time is kept
  var WIN = [["7", "7 days"], ["14", "14 days"], ["28", "28 days"]];
  function days(S) { var d = parseInt(S.rs && S.rs.nwin, 10); return d === 14 || d === 28 ? d : 7; }
  function within(d) { return function (e) { var t = Date.parse(e.at); return !isFinite(t) || Date.now() - t <= d * 864e5; }; }
  function entryOf(it) {
    var exact = arr(it.athletes).filter(function (a) { return a.mfl; }), named = arr(it.mentions).filter(function (a) { return a.mfl; });
    // every player the story is about (tagged first, then named; up to three), so it counts for each (Keith 11-29: ESPN tagged Rodgers second, behind Rudolph)
    var pids = []; exact.concat(named).forEach(function (a) { if (pids.indexOf(a.mfl) < 0 && pids.length < 3) pids.push(a.mfl); });
    var who2 = pids[0] || "";
    var src = it.source === "bluesky" ? it.author.name : it.source === "team" ? it.author.site : "ESPN";
    return { it: it, pid: who2, pids: pids, exactIds: exact.map(function (a) { return a.mfl; }), exact: !!exact.length, at: it.published || "", src: src, url: it.url || it.link || "", text: it.headline, post: it.source === "bluesky" };
  }
  function line(e, big) {
    var meta = esc(ago(e.at)) + " · " + esc(e.src) + (e.post ? " on Bluesky" : "") + (e.exact ? "" : " · names him");
    var h = e.url ? '<a class="' + (big ? "rnl" : "rnl sm") + (e.post ? " post" : "") + '" href="' + esc(e.url) + '" target="_blank" rel="noopener noreferrer">' + esc(e.text) + "</a>" : '<b class="rnl">' + esc(e.text) + "</b>";
    return h + '<small class="mu rnm">' + meta + "</small>";
  }
  function playerCard(S, M, g, open) {
    var p = M ? M.playerOf(S, g.pid) : null, first = g.list[0], rest = g.list.slice(1);
    var head = p ? '<div class="rnh">' + (PH && PH.face ? PH.face(p.espnId || "", p.id, "face rnf") : "") + '<div class="rnw">' + btn("card", "plk", ' data-pid="' + esc(p.id) + '" data-x="1" data-tab="news"', esc(p.name)) +
      '<small class="mu">' + esc((p.pos || "") + (p.nflTeam ? " · " + F.commonCode(p.nflTeam) : "")) + "</small>" + tag(S, M, p.id) + "</div></div>" : "";
    var more = rest.length ? (open ? '<div class="rnx">' + rest.map(function (e) { return '<div class="rnxi">' + line(e, false) + "</div>"; }).join("") + "</div>" + btn("rnfold", "link sm", ' data-v="' + esc(g.pid) + '"', "Show less") :
      btn("rnfold", "link sm", ' data-v="' + esc(g.pid) + '"', rest.length + " more update" + (rest.length > 1 ? "s" : "") + " ▸")) : "";
    return '<div class="rnc">' + head + line(first, true) + more + "</div>";
  }
  // Hot right now (Keith 2026-11-29: "a hot player news if there's lots of news for a player and/or if that player is trending with high
  // add/drops"): the players with the most updates in the window, and those MFL's leagues are adding or dropping most this week (MFL's own
  // topAdds / topDrops by MFL id, the read Market's Trending adds uses). Up to five, the strongest first; the same filters apply.
  var HOT_NEWS = 3, HOT_PCT = 10;
  var UPS_POS = { QB: 1, RB: 1, WR: 1, TE: 1, K: 1, P: 1, PK: 1, PN: 1, DL: 1, LB: 1, DB: 1 };   // UPS starts no team defense (MFL's "DEF" is left out)
  function trendMap(S) {
    var out = {}, mk = S.mk || {};
    if (mk.hot && mk.hot.state === "ok") arr(mk.hot.data).forEach(function (x) { (out[x.id] = out[x.id] || {}).add = x.pct; });
    if (mk.cold && mk.cold.state === "ok") arr(mk.cold.data).forEach(function (x) { (out[x.id] = out[x.id] || {}).drop = x.pct; });
    return out;
  }
  function hotCard(S, M, groups, X, loading) {
    var T = trendMap(S), byPid = {}, cand = [];
    groups.forEach(function (g) { byPid[g.pid] = g; });
    function allowed(p) {
      if (!p || !UPS_POS[String(p.pos || "").toUpperCase()]) return false;
      if (X.nf === "fa" && !(p.status === "fa" || !p.franchiseId)) return false;
      if (X.nf === "mine" && !(S.me && S.me.signedIn && p.franchiseId === S.me.fid)) return false;
      if (X.nteam && F.commonCode(p.nflTeam || "") !== X.nteam) return false;
      return true;
    }
    var seen = {};
    groups.concat(Object.keys(T).map(function (id) { return { pid: id, list: [] }; })).forEach(function (g) {
      if (seen[g.pid]) return; seen[g.pid] = 1;
      var p = M ? M.playerOf(S, g.pid) : null, n = (byPid[g.pid] || g).list.length, t = T[g.pid] || {}, add = t.add || 0, drop = t.drop || 0;
      if (!allowed(p) || !(n >= HOT_NEWS || add >= HOT_PCT || drop >= HOT_PCT)) return;
      cand.push({ p: p, n: n, add: add, drop: drop, g: byPid[g.pid] || null, heat: n * 10 + Math.max(add, drop) });   // one update counts like 10% of MFL's leagues moving on him
    });
    if (!cand.length) return "";
    // two short groups (live, news volume crowded MFL's movers out of a single ranking): the most-covered players, then the biggest movers on MFL
    var news = cand.filter(function (c) { return c.n >= HOT_NEWS; }).sort(function (a, b) { return b.n - a.n || Math.max(b.add, b.drop) - Math.max(a.add, a.drop); }).slice(0, 3);
    var inNews = {}; news.forEach(function (c) { inNews[c.p.id] = 1; });
    var moves = cand.filter(function (c) { return !inNews[c.p.id] && (c.add >= HOT_PCT || c.drop >= HOT_PCT); }).sort(function (a, b) { return Math.max(b.add, b.drop) - Math.max(a.add, a.drop); }).slice(0, 3);
    function row(c) {
      var badges = (c.n >= HOT_NEWS ? '<span class="rnb">' + c.n + " updates</span>" : "") + (c.add >= HOT_PCT ? '<span class="rnb up">▲ ' + Math.round(c.add) + "% adding</span>" : "") + (c.drop >= HOT_PCT ? '<span class="rnb dn">▼ ' + Math.round(c.drop) + "% dropping</span>" : "");
      var latest = c.g && c.g.list[0] ? '<div class="rnhl">' + line(c.g.list[0], false) + "</div>" : '<small class="mu">' + (loading ? "Loading news…" : "No news on him in the last " + days(S) + " days.") + "</small>";
      return '<div class="rnhr"><div class="rnh">' + (PH && PH.face ? PH.face(c.p.espnId || "", c.p.id, "face rnf") : "") + '<div class="rnw">' + btn("card", "plk", ' data-pid="' + esc(c.p.id) + '" data-x="1" data-tab="news"', esc(c.p.name)) +
        '<small class="mu">' + esc((c.p.pos || "") + (c.p.nflTeam ? " · " + F.commonCode(c.p.nflTeam) : "")) + "</small>" + tag(S, M, c.p.id) + '</div></div><div class="rnbs">' + badges + "</div>" + latest + "</div>";
    }
    return '<div class="card bandc rnhot"><h2 class="band"><span class="in">Hot right now</span></h2>' +
      (news.length ? '<div class="lps">Most news</div>' + news.map(row).join("") : "") +
      (moves.length ? '<div class="lps">Most added or dropped on MFL</div>' + moves.map(row).join("") : "") +
      '<div class="ex">Most news: ' + HOT_NEWS + "+ updates. Added or dropped: " + HOT_PCT + "%+ of MFL leagues this week.</div></div>";
  }
  function newsBody(S, M) {
    var X = S.rs, src = X.nsrc || "all", so = rec(S, "rep", "social"), tm = rec(S, "rep", "teams");
    var chips = '<div class="txf" role="group" aria-label="Show">' + NF.map(function (f) { return btn("rsnf", "chipb", ' data-v="' + f[0] + '" aria-pressed="' + (X.nf === f[0]) + '"', f[1]); }).join("") + "</div>";
    if (X.nf === "mine" && !(S.me && S.me.signedIn)) return chips + (S.me && S.me.state === "loading" ? '<div class="ex pad">Checking your sign-in…</div>' : '<div class="card"><div class="ex">' + F.signIn("see news on your players") + "</div></div>");
    var sel = function (id, act, opts, cur) { return '<select id="' + id + '" class="mksel" data-act="' + act + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (cur === o[0] ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select>"; };
    var pickers = '<div class="rnsel"><label><span class="mkh">When</span>' + sel("rsnwin", "rsnwin", WIN, String(days(S))) + '</label><label><span class="mkh">Source</span>' + sel("rsnsrcsel", "rsnsrcsel", SRC.map(function (x) { return [x[0], x[0] === "all" ? "All" : x[1]]; }), src) + '</label><label><span class="mkh">NFL team</span>' + sel("rsnteam", "rsnteam", [["", "All"]].concat(TEAMS.map(function (c) { return [c, c]; })), X.nteam || "") + "</label></div>";
    var raw = [], issues = [], inWin = within(days(S)), loading = false, okAny = false, floor = 0;
    function take(it) { var e = entryOf(it); if (inWin(e)) raw.push(e); }
    if (src === "all" || src === "espn") {
      var E = espnPart(X.nf === "mine" && !X.nteam ? myClubs(S).map(function (c) { return { code: c, r: rec(S, "news", c) }; }) : [{ code: "", r: rec(S, "news", X.nteam || "all") }]);
      E.items.forEach(take); floor = E.floor;
      if (E.wait) { loading = true; issues.push("ESPN loading"); }
      if (E.ok) okAny = true;
      var named = E.bad.filter(Boolean);
      if (named.length) issues.push("no answer from ESPN for " + named.join(", ")); else if (E.bad.length) issues.push("ESPN couldn’t be read");
    }
    function add(r, what, want) {
      if (!(src === "all" || src === want)) return;
      var l = partLine(r, what); if (l) issues.push(l);
      if (!r || r.state === "loading") loading = true;
      if (r && r.state === "ok") { okAny = true; arr(r.data.items).forEach(take); }
    }
    add(so, "Reporters", "bluesky"); add(tm, "Team sites", "team");
    // the window asks for more than ESPN's feed holds: say how far it goes
    var short = floor && DAY && Date.now() - floor < days(S) * 864e5 ? '<div class="ex">ESPN here only goes back to ' + esc(DAY.format(floor)) + (X.nf !== "mine" && !X.nteam ? ". Pick an NFL team for more." : ".") + "</div>" : "";
    raw.sort(function (a, b) { return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; });
    var groups = [], byPid = {}, league = [];
    raw.forEach(function (e) {
      if (!keep(S, M, e.it, X.nf) || !onTeam(S, M, e.it, X.nteam)) return;
      var placed = false;
      e.pids.forEach(function (pid) {
        var p = M ? M.playerOf(S, pid) : null; if (!p) return;
        if (X.nf === "mine" && !(S.me && S.me.signedIn && p.franchiseId === S.me.fid)) return;
        if (X.nf === "fa" && !(p.status === "fa" || !p.franchiseId)) return;
        if (!byPid[pid]) { byPid[pid] = { pid: pid, list: [] }; groups.push(byPid[pid]); }
        byPid[pid].list.push(Object.assign({}, e, { exact: e.exactIds.indexOf(pid) >= 0 }));
        placed = true;
      });
      if (!placed && X.nf === "all") league.push(e);
    });
    var shown = groups.slice(0, X.nmore ? groups.length : 30), open = X.nopen || {};
    var body = shown.length ? '<div class="rnlist">' + shown.map(function (g) { return playerCard(S, M, g, !!open[g.pid]); }).join("") + "</div>" + (shown.length < groups.length ? btn("rsnmore", "btn blk", "", "Show all " + groups.length + " players") : "") :
      loading ? '<div class="ex pad">Loading news…</div>' : !okAny && issues.length ? '<div class="card hl"><b>News couldn’t be read.</b>' + btn("rsnretry", "btn blk", "", "Try again") + "</div>" :
      '<div class="ex pad">No player news ' + (X.nf === "mine" ? "on your players" : X.nf === "fa" ? "on free agents" : "") + (X.nteam ? " for " + esc(X.nteam) : "") + " in the last " + days(S) + " days.</div>";
    var lg = league.length ? '<button class="xt" data-act="rnleague" aria-expanded="' + !!X.nleague + '"><span>League headlines · ' + league.length + '</span><span class="go" aria-hidden="true">▸</span></button>' +
      (X.nleague ? '<div class="card rnlist">' + league.slice(0, 40).map(function (e) { return '<div class="rnxi">' + line(e, false) + "</div>"; }).join("") + "</div>" : "") : "";
    return chips + pickers + short + hotCard(S, M, groups, X, loading) + body + lg + '<div class="ex">ESPN, reporters on Bluesky and the teams’ own sites. “Names him” means matched by name, not an official tag.' + (issues.length ? " (" + esc(issues.join("; ")) + ".)" : "") + "</div>";
  }

  // ---------- depth charts ----------
  // the positions the by-position view offers, and which of ESPN's slots each covers (DL, LB, DB as UPS starts them)
  var POS = [["QB", ["QB"]], ["RB", ["RB"]], ["WR", ["WR"]], ["TE", ["TE"]], ["K", ["PK"]], ["P", ["P"]], ["DL", ["DE", "DT", "NT"]], ["LB", ["LB", "OLB", "ILB", "MLB"]], ["DB", ["CB", "S", "SS", "FS", "NB"]]];
  function slotsFor(groups, pos) {
    var want = (POS.filter(function (x) { return x[0] === pos; })[0] || [0, []])[1], out = [];
    arr(groups).forEach(function (g) { arr(g.rows).forEach(function (r) { if (want.indexOf(r.pos) >= 0) out.push(r); }); });
    return out;
  }
  // Depth charts as a plain grid (Keith 2026-11-29: "Depth chart is clunky"): one line per spot, Starter | Backup, short names, and a small
  // mark for who has him in UPS (yours highlighted, FA, or the team's short code). No pills, no extra buttons.
  function inj(p) { return p.injury ? '<span class="rsinj">' + esc(p.injury.charAt(0).toUpperCase()) + "</span>" : ""; }
  function shortName(n) { var w = String(n || "").trim().split(/\s+/); if (w.length < 2) return n || ""; var last = w.slice(1).join(" "); return w[0].charAt(0) + ". " + last; }
  function mark(S, M, mfl) {
    var p = mfl && M ? M.playerOf(S, mfl) : null; if (!p) return { cls: "", tag: "" };
    if (p.status === "fa" || !p.franchiseId) return { cls: " fa", tag: '<span class="rsm fa">FA</span>' };
    if (S.me && S.me.signedIn && S.me.fid === p.franchiseId) return { cls: " me", tag: '<span class="rsm me">You</span>' };
    var t = teamOf(S, p.franchiseId), a = t && t.abbrev && !/^\d+$/.test(t.abbrev) ? t.abbrev : "";
    return { cls: "", tag: a ? '<span class="rsm">' + esc(a) + "</span>" : "" };
  }
  function cell(S, M, p) {
    if (!p) return '<span class="rsc mu">—</span>';
    var m = mark(S, M, p.mfl), nm = esc(shortName(p.name)), known = p.mfl && M && M.playerOf(S, p.mfl);
    return '<span class="rsc' + m.cls + '">' + (known ? btn("card", "rsn2", ' data-pid="' + esc(p.mfl) + '" data-x="1" aria-label="' + esc(p.name) + '"', nm) : '<span class="rsn2">' + nm + "</span>") + inj(p) + m.tag + "</span>";
  }
  // everyone behind the starter, in ESPN's order (Keith 2026-11-29: "needs to see more than just the backup"); the list wraps, never scrolls
  function behind(S, M, list) { var b = list.slice(1); return b.length ? b.map(function (p, i) { return '<span class="rsbi"><span class="rso">' + (i + 2) + "</span>" + cell(S, M, p) + "</span>"; }).join("") : cell(S, M, null); }
  function grid(head, rows) { return '<div class="rsg" role="table"><div class="rsgh" role="row"><span>' + head + "</span><span>Starter</span><span>Behind him</span></div>" + rows + "</div>"; }
  function byPosition(S, M, all) {
    var X = S.rs, chips = '<div class="txf" role="group" aria-label="Position">' + POS.map(function (x) { return btn("rsdpos", "chipb", ' data-v="' + x[0] + '" aria-pressed="' + (X.dpos === x[0]) + '"', x[0]); }).join("") + "</div>";
    var rows = Object.keys(all.teams || {}).sort().map(function (code) {
      var sl = slotsFor(all.teams[code], X.dpos); if (!sl.length) return "";
      return '<div class="rsgt" role="rowgroup">' + sl.map(function (r, i) {
        return '<div class="rsgr" role="row">' + (i === 0 ? btn("rsdteam", "rsgc", ' data-v="' + esc(code) + '" aria-label="' + esc(code) + ' depth chart"', esc(code)) : "<span></span>") +
          cell(S, M, r.players[0]) + '<span class="rsb">' + behind(S, M, r.players) + "</span></div>";
      }).join("") + "</div>";
    }).join("");
    var miss = arr(all.missing).length ? '<div class="ex">ESPN didn’t answer for ' + esc(all.missing.join(", ")) + ".</div>" : "";
    return chips + '<div class="card rsgw">' + (rows ? grid("Team", rows) : '<div class="ex pad">No players listed.</div>') + "</div>" + miss;
  }
  function byTeam(S, M, team) {
    var X = S.rs, r = rec(S, "depth", team), wait = waitOr(r, "depth chart", "rsdretry");
    var pick = '<label class="mkh" for="rsdteamsel">NFL team</label><select id="rsdteamsel" class="mksel" data-act="rsdteamsel">' + TEAMS.map(function (c) { return '<option value="' + c + '"' + (team === c ? " selected" : "") + ">" + c + "</option>"; }).join("") + "</select>";
    if (wait) return pick + wait;
    var groups = arr(r.data.groups), sides = groups.map(function (g) { return g.side; }), side = sides.indexOf(X.dside) >= 0 ? X.dside : sides[0];
    var seg = '<div class="seg scseg" role="group" aria-label="Unit">' + groups.map(function (g) { return '<button data-act="rsdside" data-v="' + esc(g.side) + '" aria-pressed="' + (g.side === side) + '">' + esc(g.label.replace("Special teams", "Special")) + "</button>"; }).join("") + "</div>";
    var g = groups.filter(function (x) { return x.side === side; })[0];
    return pick + seg + (g ? '<div class="card rsgw">' + grid("Spot", g.rows.map(function (rw) {
      return '<div class="rsgr" role="row"><span class="rsgs">' + esc(rw.slot) + "</span>" + cell(S, M, rw.players[0]) + '<span class="rsb">' + behind(S, M, rw.players) + "</span></div>";
    }).join("")) + '<div class="ex">' + esc(team + " · " + g.formation) + "</div></div>" : "");
  }
  function names(S, M, list) { return list.map(function (p) { return cell(S, M, p); }).join(""); }
  function depthBody(S, M) {
    var X = S.rs, seg = '<div class="seg scseg" role="group" aria-label="View"><button data-act="rsdview" data-v="pos" aria-pressed="' + (X.dview === "pos") + '">By position</button><button data-act="rsdview" data-v="team" aria-pressed="' + (X.dview === "team") + '">By team</button></div>';
    var note = '<div class="ex">Depth charts: ESPN. FA free agent · You yours · no mark: on a UPS team. O out · Q questionable · D doubtful · I injured reserve. Tap a team for its full chart.</div>';
    if (X.dview === "team") return seg + byTeam(S, M, X.dteam || TEAMS[0]) + note;
    var r = rec(S, "depth", "ALL"), wait = waitOr(r, "depth charts", "rsdretry");
    return seg + (wait || byPosition(S, M, r.data)) + note;
  }

  // ---------- the player card's News tab ----------
  // his spot on his NFL team's chart, the others at that spot, then ESPN's news that tags him; and his MFL page (RotoWire's updates are there)
  function spotOf(groups, mfl) {
    var hit = null;
    arr(groups).forEach(function (g) { arr(g.rows).forEach(function (r) { r.players.forEach(function (p, i) { if (!hit && p.mfl && p.mfl === mfl) hit = { slot: r.slot, rank: i + 1, of: r.players.length, row: r, unit: g.label }; }); }); });
    return hit;
  }
  function ord(n) { return n + (n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"); }
  function profileTab(S, M, p, mflUrl) {
    var team = F.commonCode(p.nflTeam || ""), out = '<div class="sec2 first">Depth chart</div>';
    if (!team) out += '<div class="ex">No NFL team.</div>';
    else {
      var r = rec(S, "depth", team), wait = waitOr(r, "depth chart", "rsdretry");
      if (wait) out += wait;
      else {
        var sp = spotOf(r.data.groups, p.id);
        out += sp ? '<div class="rsdl"><span class="rsds">' + esc(sp.slot) + '</span><b class="nw">' + esc(ord(sp.rank) + " of " + sp.of) + '</b><small class="mu">' + esc(team + " " + sp.unit.toLowerCase()) + "</small></div>" +
          '<div class="rsdl rsrow">' + names(S, M, sp.row.players) + "</div>" : '<div class="ex">Not on ' + esc(team) + "’s ESPN depth chart.</div>";
      }
    }
    // one list, newest first: ESPN stories tagging him, reporters' posts and team-site headlines naming him (Keith 11-29 "consolidate")
    out += '<div class="sec2">News</div>';
    var nr = team ? rec(S, "news", team) : null, all = [], waiting = !nr || nr.state === "loading";
    if (nr && nr.state === "ok") arr(nr.data.items).forEach(function (it) { if (arr(it.athletes).some(function (a) { return a.mfl === p.id; })) all.push(entryOf(it)); });
    ["social", "teams"].forEach(function (k) { var r2 = rec(S, "rep", k); if (!r2 || r2.state === "loading") waiting = true; if (r2 && r2.state === "ok") arr(r2.data.items).forEach(function (it) { if (arr(it.mentions).some(function (m) { return m.mfl === p.id; })) { var e = entryOf(it); e.exact = false; all.push(e); } }); });
    all = all.filter(within(days(S)));
    all.sort(function (a, b) { return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; });
    out += all.length ? '<div class="rnlist">' + all.slice(0, 15).map(function (e) { return '<div class="rnxi">' + line(e, false) + "</div>"; }).join("") + "</div>" :
      '<div class="ex">' + (waiting && team ? "Loading news…" : "No recent news on him.") + "</div>";
    if (mflUrl) out += '<a class="btn blk rsmfl" href="' + esc(mflUrl) + '" target="_blank" rel="noopener noreferrer">More news on MFL ↗</a>';
    return out;
  }

  return { fresh: fresh, TEAMS: TEAMS, myClubs: myClubs, newsBody: newsBody, depthBody: depthBody, profileTab: profileTab, spotOf: spotOf, slotsFor: slotsFor, ago: ago };
});
