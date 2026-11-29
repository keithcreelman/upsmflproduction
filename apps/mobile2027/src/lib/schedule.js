/* UPS 2027 League › Schedule. TEST TARGET ONLY. Keith 2026-11-28: "How about schedule next" → "League fantasy schedule": every week's fantasy
   matchups (who plays whom, division vs non-division), your team's full season, results for played weeks.
   Source: MFL's league schedule export (the same read Standings uses, kept six hours). A played week's scores and results are MFL's own; a week
   MFL recorded only zeros for is said as such, never shown as ties. Weeks after the regular season are the playoffs: their games come from the
   bracket (Standings › Playoffs), so MFL's placeholder pairings are not listed. Divisions come from MFL's league settings (model.divisions) and
   are drawn with the same blocks, bands and tags as Scores. This file only draws; it has no network code. */
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(req ? require("./format.js") : root.UPS2027.format);
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.schedule = api; }
})(typeof self !== "undefined" ? self : this, function (F) {
  "use strict";
  var esc = F.esc;
  function arr(x) { return x == null ? [] : Array.isArray(x) ? x : [x]; }
  function pad4(x) { var s = String(x == null ? "" : x).replace(/\D/g, ""); return s ? ("0000" + s).slice(-4) : ""; }
  function f1(n) { return (Math.round((Number(n) || 0) * 10) / 10).toFixed(1); }
  function btn(a, cls, attrs, label) { return '<button class="' + cls + '" data-act="' + a + '"' + attrs + ">" + label + "</button>"; }
  function fresh() { return { view: "team", wk: null, fid: "" }; }

  function teams(S) { return S.model ? S.model.teams : []; }
  function nameOf(S, fid) { var t = teams(S).filter(function (x) { return x.id === fid; })[0]; return t ? t.name : "Team " + fid; }
  function divOf(S, fid) { var d = S.model && S.model.divisions; return (d && d[fid]) || null; }
  function cur(S) { return S.model && S.model.week; }
  function lastReg(S) { return (S.model && S.model.lastRegWeek) || 0; }
  // the team on screen: the one picked here, else the signed-in owner's, else the team picked on Team
  function viewFid(S) {
    var ids = teams(S).map(function (t) { return t.id; }), c = [S.sk && S.sk.fid, S.me && S.me.signedIn ? S.me.fid : "", S.teamId];
    for (var i = 0; i < c.length; i++) if (c[i] && ids.indexOf(pad4(c[i])) >= 0) return pad4(c[i]);
    return ids[0] || "";
  }

  // MFL's schedule export -> { week: [{ a, b, as, bs, ar, br }] } (scores and results only when MFL recorded them) and which weeks were scored
  function games(raw) {
    var ws = arr(raw && raw.schedule && raw.schedule.weeklySchedule), out = {}, scored = {};
    ws.forEach(function (e) {
      var w = parseInt(e && e.week, 10); if (!(w >= 1)) return;
      out[w] = arr(e.matchup).map(function (m) {
        var f = arr(m && m.franchise); if (f.length !== 2) return null;
        var g = { a: pad4(f[0].id), b: pad4(f[1].id), as: f[0].score, bs: f[1].score, ar: f[0].result, br: f[1].result };
        if (Math.abs(parseFloat(g.as) || 0) > 0.001 || Math.abs(parseFloat(g.bs) || 0) > 0.001) scored[w] = true;
        return g;
      }).filter(Boolean);
    });
    return { byWeek: out, scored: scored };
  }
  function sched(S) { var r = S.lgd && S.lgd.fs; return r && r.state === "ok" && r.data ? games(r.data.raw) : null; }
  function played(S, G, w) { return w < cur(S) && !!G.scored[w]; }

  function tag(inDiv) { return '<span class="sctag' + (inDiv ? " dv" : "") + '">' + (inDiv ? "Division" : "Non-division") + "</span>"; }
  function weekKind(S, G, w) { return w === cur(S) ? "This week" : w > cur(S) ? "Still to play" : G.scored[w] ? "Played" : "Played · no scores recorded"; }

  // ---- Your team: the season (the Standings team sheet's order: this week, still to play, played newest first) ----
  function teamRow(S, G, fid, w) {
    var gs = (G.byWeek[w] || []).filter(function (g) { return g.a === fid || g.b === fid; }), me = divOf(S, fid);
    if (!gs.length) return '<div class="skr"><span class="skw">Wk ' + w + '</span><span class="in mu">No game</span></div>';
    var pl = played(S, G, w), wl = { W: 0, L: 0, T: 0 };
    var opp = gs.map(function (g) {
      var mine = g.a === fid, o = mine ? g.b : g.a, ms = mine ? g.as : g.bs, os = mine ? g.bs : g.as, r = String(mine ? g.ar : g.br || "").toUpperCase();
      if (pl && wl[r] != null) wl[r]++;
      return '<span class="sko"><span class="in">vs ' + esc(nameOf(S, o)) + "</span>" + (pl ? '<b class="nw">' + (r === "W" ? "W " : r === "L" ? "L " : r === "T" ? "T " : "") + f1(ms) + "–" + f1(os) + "</b>" : "") + "</span>";
    }).join("");
    var od = gs.map(function (g) { return divOf(S, g.a === fid ? g.b : g.a); });
    var inDiv = me && od.every(function (d) { return d && d.id === me.id; }), cross = me && od.every(function (d) { return d && d.id !== me.id; });
    return '<div class="skr' + (w === cur(S) ? " now" : "") + '"><span class="skw">Wk ' + w + (w === cur(S) ? "<small>now</small>" : "") + '</span><span class="skos">' + opp + "</span>" +
      '<span class="skrt">' + (me && (inDiv || cross) ? tag(inDiv) : "") + (pl ? '<b class="skrec">' + wl.W + "-" + wl.L + (wl.T ? "-" + wl.T : "") + "</b>" : "") + "</span></div>";
  }
  function teamView(S, G) {
    var fid = viewFid(S), c = cur(S), last = lastReg(S) || Math.max.apply(null, Object.keys(G.byWeek).map(Number));
    var weeks = Object.keys(G.byWeek).map(Number).filter(function (w) { return w <= last; }).sort(function (a, b) { return a - b; });
    var now = weeks.filter(function (w) { return w === c; }), ahead = weeks.filter(function (w) { return w > c; }), back = weeks.filter(function (w) { return w < c; }).reverse();
    var noScores = back.filter(function (w) { return !G.scored[w]; }).length;
    var picker = '<label class="mkh" for="skteam">Team</label><select id="skteam" class="mksel" data-act="skteam">' + teams(S).map(function (t) {
      return '<option value="' + esc(t.id) + '"' + (t.id === fid ? " selected" : "") + ">" + esc(t.name) + (S.me && S.me.signedIn && S.me.fid === t.id ? " (you)" : "") + "</option>";
    }).join("") + "</select>";
    var d = divOf(S, fid);
    var h = '<div class="card bandc skcard"><h2 class="band"><span class="in">' + esc(nameOf(S, fid)) + "</span>" + (d ? '<span class="sctag">' + esc(F.divName(d.name)) + "</span>" : "") + "</h2>";
    if (now.length) h += '<div class="lps">This week</div>' + now.map(function (w) { return teamRow(S, G, fid, w); }).join("");
    if (ahead.length) h += '<div class="lps">Still to play</div>' + ahead.map(function (w) { return teamRow(S, G, fid, w); }).join("");
    if (back.length) h += '<div class="lps">Played</div>' + back.map(function (w) { return teamRow(S, G, fid, w); }).join("");
    if (noScores) h += '<div class="ex">' + (noScores === back.length ? "MFL recorded no scores for the played weeks." : "MFL recorded no scores for " + noScores + (noScores === 1 ? " played week." : " played weeks.")) + "</div>";
    if (last && G.byWeek[last + 1]) h += '<div class="ex">Weeks ' + (last + 1) + "–" + Math.max.apply(null, Object.keys(G.byWeek).map(Number)) + " are the playoffs: the bracket sets those games (Standings › Playoffs).</div>";
    return picker + h + "</div>";
  }

  // ---- By week: one week's games in division blocks (the Scores blocks), scores for a played week; a game opens in Scores ----
  function weekOf(S) { var w = S.sk && S.sk.wk; return w || cur(S); }
  function weekBtn(S, G) {
    var w = weekOf(S), k = w === cur(S) ? "current" : w < cur(S) ? (G.scored[w] ? "final" : "played") : "ahead";
    return btn("skweeks", "wsel", ' aria-label="Week ' + w + ", " + k + '. Change week"', '<span class="r1"><span class="w1">Week ' + w + '</span><span class="w2">' + k + '</span><span class="go" aria-hidden="true">▾</span></span>');
  }
  function weekView(S, G, SC) {
    var w = weekOf(S), last = lastReg(S), fid = viewFid(S);
    if (last && w > last) return weekBtn(S, G) + '<div class="card"><div class="ex">Week ' + w + " is in the playoffs: the bracket sets its games (Standings › Playoffs).</div></div>";
    var list = (G.byWeek[w] || []).map(function (g) { return [g.a, g.b]; }), byKey = {};
    (G.byWeek[w] || []).forEach(function (g) { byKey[g.a + "|" + g.b] = g; byKey[g.b + "|" + g.a] = { a: g.b, b: g.a, as: g.bs, bs: g.as, ar: g.br, br: g.ar }; });
    if (!list.length) return weekBtn(S, G) + '<div class="ex pad">MFL lists no games for Week ' + w + ".</div>";
    var pl = played(S, G, w), tapOk = w <= cur(S);
    function row(pr, i, gs) {
      var g = byKey[pr[0] + "|" + pr[1]], nt = gs && i > 0 && gs[i - 1][0] !== pr[0];
      var mid = pl ? "<b>" + f1(g.as) + '</b><span class="mu">–</span><b>' + f1(g.bs) + "</b>" : '<span class="mu">vs</span>';
      var inner = '<span class="in">' + esc(nameOf(S, pr[0])) + "</span>" + mid + '<span class="in r">' + esc(nameOf(S, pr[1])) + "</span>";
      return tapOk ? btn("skgo", "scamr" + (nt ? " nt" : ""), ' data-v="' + w + "|" + pr[0] + "|" + pr[1] + '"', inner) : '<div class="scamr' + (nt ? " nt" : "") + '">' + inner + "</div>";
    }
    var B = SC && SC.blocks ? SC.blocks(S, list, fid) : null;
    var body = B ? B.map(function (b) {
      var gi = 0;
      return '<section class="scblk' + (b.inDiv ? " dv" : "") + '"><div class="scbh"><span class="in"><b>' + esc(F.divName(b.a.name)) + "</b>" + (b.inDiv ? "" : ' <span class="mu">vs</span> <b>' + esc(F.divName(b.b.name)) + "</b>") + "</span>" + tag(b.inDiv) + "</div>" +
        b.games.map(function (pr, i, gs) { if (i > 0 && gs[i - 1][0] !== pr[0]) gi++; return row(pr, i, gs).replace('class="scamr', 'class="scamr' + (gi % 2 ? " z" : "")); }).join("") + "</section>";
    }).join("") : '<div class="card rows">' + list.map(function (pr) { return row(pr); }).join("") + "</div>";
    var note = w < cur(S) && !G.scored[w] ? '<div class="ex">MFL recorded no scores for Week ' + w + ".</div>" : "";
    return weekBtn(S, G) + note + body;
  }
  function weekSheet(S, G) {
    var c = cur(S), w = weekOf(S), last = lastReg(S) || 17, open = !!(S.flags && S.flags.skwkpast) || w < c, back = [], ahead = [];
    for (var n = c - 1; n >= 1; n--) back.push(n);
    for (var m = c + 1; m <= last; m++) ahead.push(m);
    function opt(n, label) { var on = n === w; return btn("skweek", "so", ' data-v="' + n + '" aria-pressed="' + on + '"', '<span class="in"><b>Week ' + n + "</b><small>" + label + "</small></span>" + (on ? '<span class="ok">✓</span>' : "")); }
    var h = opt(c, "Current week");
    if (back.length) h += btn("tog", "xt", ' data-v="skwkpast" aria-expanded="' + open + '"', "<span>Played weeks · " + back.length + '</span><span class="go" aria-hidden="true">' + (open ? "▾" : "▸") + "</span>") + (open ? back.map(function (n) { return opt(n, G && G.scored[n] ? "Final" : "Played"); }).join("") : "");
    if (ahead.length) h += '<div class="lps wklater">Later weeks</div>' + ahead.map(function (n) { return opt(n, "Still to play"); }).join("");
    return '<div class="layer"><div class="scrim" data-act="close"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="Choose a week" tabindex="-1"><div class="grab"></div><div class="top"><h3>Choose a week</h3>' + btn("close", "btn", "", "Close") + "</div>" + h + "</div></div>";
  }

  function body(S, SC) {
    if (!S.model) return '<div class="ex pad">Loading the league…</div>';
    var r = S.lgd && S.lgd.fs;
    if (r && r.state === "error") return '<div class="card hl"><b>The league schedule couldn’t be read.</b>' + btn("skretry", "btn blk", "", "Try again") + "</div>";
    var G = sched(S);
    if (!G) return '<div class="ex pad">Loading the schedule…</div>';
    var v = S.sk && S.sk.view === "week" ? "week" : "team";
    var seg = '<div class="seg" role="group" aria-label="Schedule view">' + [["team", "Your team"], ["week", "By week"]].map(function (o) { return btn("skview", "", ' data-v="' + o[0] + '" aria-pressed="' + (v === o[0]) + '"', o[1]); }).join("") + "</div>";
    return seg + (v === "week" ? weekView(S, G, SC) : teamView(S, G));
  }
  function screen(S, h, SC) { var c = cur(S); return h.scroller(h.header("League", c ? "Week " + c : ""), body(S, SC)); }
  function layer(S) { return S.sheet === "skweeks" ? weekSheet(S, sched(S)) : ""; }

  return { fresh: fresh, games: games, screen: screen, body: body, layer: layer, viewFid: viewFid };
});
