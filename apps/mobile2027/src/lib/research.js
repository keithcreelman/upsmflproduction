/* UPS 2027 player news and NFL depth charts. TEST TARGET ONLY. Keith 2026-11-29: "Next is player news ... and also NFL Dpeth Chart";
   placement ruled "Player card + Market": Market › News and Market › Depth, and on every player card a News tab (his depth-chart spot, then
   ESPN's news on him).
   Source: ESPN through the Worker (/api/nfl-news, /api/nfl-depth). News is ESPN's OWN reporting only: the headline, when, the players and teams
   it tags, and a link to read it on espn.com. RotoWire's updates are not ours to show, so a player card links to his MFL page for those.
   Players carry MFL's id only through MFL's own espn_id (exact ids, never names). This file only draws; it has no network code. */
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(req ? require("./format.js") : root.UPS2027.format);
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.research = api; }
})(typeof self !== "undefined" ? self : this, function (F) {
  "use strict";
  var esc = F.esc;
  function arr(x) { return Array.isArray(x) ? x : []; }
  function btn(a, cls, attrs, label) { return '<button class="' + cls + '" data-act="' + a + '"' + attrs + ">" + label + "</button>"; }
  function fresh() { return { news: {}, depth: {}, nf: "all", nteam: "", dview: "pos", dpos: "QB", dteam: "", dside: "offense" }; }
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
  function item(S, M, it) {
    var ppl = arr(it.athletes).map(function (a) { return who(S, M, a.mfl, a.name); }).join(" ");
    var h = it.link ? '<a class="rsh" href="' + esc(it.link) + '" target="_blank" rel="noopener noreferrer">' + esc(it.headline) + "</a>" : '<b class="rsh">' + esc(it.headline) + "</b>";
    return '<div class="rsn">' + (ppl ? '<div class="rsp">' + ppl + "</div>" : "") + h + '<small class="mu">' + esc(ago(it.published)) + " · ESPN" + (it.kind !== "News" ? " " + esc(it.kind.toLowerCase()) : "") + (it.teams && it.teams.length ? " · " + esc(it.teams.length > 3 ? (it.teams.length >= 30 ? "League-wide" : it.teams.slice(0, 3).join(", ") + " +" + (it.teams.length - 3)) : it.teams.join(", ")) : "") + "</small></div>";
  }
  var NF = [["all", "All"], ["mine", "My players"], ["fa", "Free agents"]];
  function keep(S, M, it, f) {
    if (f === "all") return true;
    return arr(it.athletes).some(function (a) {
      var p = a.mfl && M ? M.playerOf(S, a.mfl) : null; if (!p) return false;
      return f === "fa" ? p.status === "fa" || !p.franchiseId : !!(S.me && S.me.signedIn && p.franchiseId === S.me.fid);
    });
  }
  function newsBody(S, M) {
    var X = S.rs, r = rec(S, "news", X.nteam || "all"), wait = waitOr(r, "news", "rsnretry");
    var chips = '<div class="txf" role="group" aria-label="Show">' + NF.map(function (f) { return btn("rsnf", "chipb", ' data-v="' + f[0] + '" aria-pressed="' + (X.nf === f[0]) + '"', f[1]); }).join("") + "</div>";
    var pick = '<label class="mkh" for="rsnteam">NFL team</label><select id="rsnteam" class="mksel" data-act="rsnteam"><option value="">All teams</option>' + TEAMS.map(function (c) { return '<option value="' + c + '"' + (X.nteam === c ? " selected" : "") + ">" + c + "</option>"; }).join("") + "</select>";
    if (wait) return chips + pick + wait;
    var list = arr(r.data.items).filter(function (it) { return keep(S, M, it, X.nf); });
    var body = list.length ? '<div class="card rsl">' + list.map(function (it) { return item(S, M, it); }).join("") + "</div>" :
      '<div class="ex pad">No ESPN news ' + (X.nf === "mine" ? "on your players" : X.nf === "fa" ? "on free agents" : "") + (X.nteam ? " for " + esc(X.nteam) : "") + " right now.</div>";
    return chips + pick + body + '<div class="ex">News: ESPN’s own reporting (the latest ' + (X.nteam ? "for the team" : "league-wide") + "). Tap a headline to read it on espn.com.</div>";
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
    out += '<div class="sec2">News</div>';
    var nr = team ? rec(S, "news", team) : null, nwait = team ? waitOr(nr, "news", "rsnretry") : "";
    if (nwait) out += nwait;
    else {
      var mine = nr ? arr(nr.data.items).filter(function (it) { return arr(it.athletes).some(function (a) { return a.mfl && a.mfl === p.id; }); }) : [];
      out += mine.length ? '<div class="rsl">' + mine.map(function (it) { return item(S, M, it); }).join("") + "</div>" : '<div class="ex">No recent ESPN news on him.</div>';
    }
    if (mflUrl) out += '<a class="btn blk rsmfl" href="' + esc(mflUrl) + '" target="_blank" rel="noopener noreferrer">More news on MFL ↗</a><div class="ex">MFL carries RotoWire’s updates, which aren’t ours to show here.</div>';
    return out;
  }

  return { fresh: fresh, TEAMS: TEAMS, newsBody: newsBody, depthBody: depthBody, profileTab: profileTab, spotOf: spotOf, slotsFor: slotsFor, ago: ago };
});
