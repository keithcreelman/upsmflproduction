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

  function fresh() { return { live: { state: "idle" }, fid: "", open: "", bench: false, ap: "live" }; }

  // ---- the week's reads ----
  function week(S) { return S.model && S.model.week; }
  function liveData(S) { var r = S.sc && S.sc.live; return r && r.state === "ok" && r.data && Number(r.data.week) === Number(week(S)) ? r.data.body : null; }
  function weeklyData(S) { var w = week(S), r = w && S.intel && S.intel.wk ? S.intel.wk[w] : null; return r && r.state === "ok" ? r.data : null; }
  function projOf(S) { var m = S.mk, p = m && m.proj && m.proj.state === "ok" && m.projWeek === week(S) ? m.proj.data : null; return function (pid) { return p && p[pid] != null ? p[pid] : 0; }; }
  function teamsOf(S) { return S.model ? S.model.teams : []; }
  function teamName(S, fid) { var t = teamsOf(S).filter(function (x) { return x.id === fid; })[0]; return t ? t.name : "Team " + fid; }
  // The team on screen: the signed-in owner's, else the team picked on Team, else the first.
  function viewFid(S) {
    var ids = teamsOf(S).map(function (t) { return t.id; }), c = [S.sc && S.sc.fid, S.me && S.me.signedIn ? S.me.fid : "", S.teamId];
    for (var i = 0; i < c.length; i++) if (c[i] && ids.indexOf(pad4(c[i])) >= 0) return pad4(c[i]);
    return ids[0] || "";
  }
  // MFL's injury designation, in the words injuryFactor reads (Out, Doubtful, Questionable, IR...). Only for the live projection.
  var INJ = { OUT: "Out", D: "Doubtful", Q: "Questionable" };
  function injuryOf(S, h) { return function (pid) { var p = S.model && S.model.byId[pid], c = p && h && h.injuryChip ? h.injuryChip(S, p) : null; return c && c.code ? INJ[c.code] || c.code : ""; }; }
  function ctx(S, h) {
    var LS = LSmod(), live = liveData(S), weekly = weeklyData(S);
    // Without MFL's live scoring, only a SCORED weekly result may stand in (an unscored week reads 0.0 for everyone, which would look like real scores)
    if (!LS || (!live && !(weekly && LS.pickSource(null, weekly) === "weekly" && scored(weekly)))) return null;
    var source = LS.pickSource(live, weekly), projF = projOf(S), inj = injuryOf(S, h), memo = {};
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
  function anyLive(S) {   // for the refresh timer: a game in progress anywhere in this week's live scoring
    var live = liveData(S), ls = live && live.liveScoring;
    if (!ls) return false;
    var hit = false;
    function f(fr) { arr(fr).forEach(function (x) { if (parseInt(x && x.playersCurrentlyPlaying, 10) > 0) hit = true; }); }
    f(ls.franchise); arr(ls.matchup).forEach(function (m) { f(m && m.franchise); });
    return hit;
  }
  function anyYet(S) {   // a starter whose game has not started (the timer checks back less often until kickoff)
    var live = liveData(S), ls = live && live.liveScoring;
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
    if (p.done && p.gsr <= 0) return "Final";
    if (p.playing) return "Live · " + Math.max(1, Math.ceil(p.gsr / 60)) + " min left";
    var g = gameOf(S, p.nfl);
    if (g && g.kickoff) return String(F.etKickoff(g.kickoff) || "").replace(":00 ", " ") + " " + (g.isHome ? "v " : "@ ") + F.commonCode(g.opp);
    return "Yet to play";
  }
  function face(S, p) { var m = S.model && S.model.byId[p.pid]; return PH && PH.face ? PH.face(m ? m.espnId : "", p.pid, "face sm") : ""; }
  function posText(p) { return p === "PK" ? "K" : p === "PN" ? "P" : p; }

  // ---- Home: the Live scoring card ----
  function card(S, h) {
    var c = S.model ? ctx(S, h) : null, w = week(S), r = S.sc && S.sc.live;
    var head = '<div class="sch"><b>Live scoring</b>' + (w ? '<span class="mu sm">Week ' + w + "</span>" : "") + "</div>";
    if (!c) return '<div class="card sccard">' + head + '<div class="ex">' + (r && r.state === "error" ? "Couldn’t read live scoring." : "Loading…") + "</div>" + btn("scopen", "btn blk", "", "Open scores") + "</div>";
    var fid = viewFid(S), me = c.team(fid), opps = opponents(c, fid).map(c.team), rec = c.LS.h2hRecord(c.source, me, opps);
    var rows = opps.map(function (o) {
      return '<div class="scmini"><span class="in">vs ' + esc(o.name) + '</span><span class="scn">' + f1(me.live) + "–" + f1(o.live) + "</span>" + pill(c.LS.outcome(c.source, me, o)) + "</div>";
    }).join("");
    return '<div class="card sccard">' + head + '<div class="scme"><span class="in"><b>' + esc(me.name) + '</b><small class="mu">Proj ' + f1(me.projFinal) + (opps.length && (rec.w || rec.l || rec.t) ? " · this week " + rec.str : "") + '</small></span><span class="scbig">' + f1(me.live) + "</span></div>" +
      (rows || '<div class="ex">No opponent this week.</div>') + btn("scopen", "btn pri blk", "", "Open scores") + "</div>";
  }
  function home(S, h) {
    return h.scroller(h.header("Home", ""), card(S, h) + '<div class="ex pad">More of Home comes later: what needs you, deadlines and your lineup check.</div>');
  }

  // ---- the Scores screen ----
  function picker(S, fid) {
    return '<label class="mkh" for="scteam">Team</label><select id="scteam" class="mksel" data-act="scteam">' + teamsOf(S).map(function (t) {
      return '<option value="' + esc(t.id) + '"' + (t.id === fid ? " selected" : "") + ">" + esc(t.name) + (S.me && S.me.signedIn && S.me.fid === t.id ? " (you)" : "") + "</option>";
    }).join("") + "</select>";
  }
  function oppRow(S, c, me, o) {
    var open = S.sc.open === o.fid, st = c.LS.matchupState(c.source, me, o), wp = st === "final" ? null : c.LS.winProb(me, o, SIGMA);
    var h = '<button class="scopp" data-act="scvs" data-v="' + esc(o.fid) + '" aria-expanded="' + open + '"><span class="in"><b>vs ' + esc(o.name) + '</b><small class="mu">' +
      (st === "final" ? "Final" : "Proj " + f1(me.projFinal) + "–" + f1(o.projFinal) + " · win " + pct(wp)) + '</small></span><span class="scn">' + f1(me.live) + "–" + f1(o.live) + "</span>" + pill(c.LS.outcome(c.source, me, o)) + '<span class="go" aria-hidden="true">' + (open ? "▾" : "▸") + "</span></button>";
    return h + (open ? h2h(S, c, me, o) : "");
  }
  // Head to head: the two lineups side by side, by position (the shared grouping), each row's points
  function h2h(S, c, me, o) {
    var A = {}, B = {}, LS = c.LS;
    LS.groupStarters(me.starters).forEach(function (g) { A[g.group] = g; });
    LS.groupStarters(o.starters).forEach(function (g) { B[g.group] = g; });
    var out = LS.POS_ORDER.filter(function (g) { return A[g] || B[g]; }).map(function (g) {
      var a = A[g] ? A[g].rows : [], b = B[g] ? B[g].rows : [], n = Math.max(a.length, b.length), rows = "";
      for (var i = 0; i < n; i++) rows += '<div class="schr">' + side(S, a[i], "l") + side(S, b[i], "r") + "</div>";
      var lab = (A[g] || B[g]).label || g;
      return '<div class="schg"><span>' + esc(lab) + '</span><span class="mu sm">' + f1(A[g] ? A[g].live : 0) + " – " + f1(B[g] ? B[g].live : 0) + "</span></div>" + rows;
    }).join("");
    return '<div class="sch2"><div class="schh"><b>' + esc(me.name) + "</b><b>" + esc(o.name) + "</b></div>" + (out || '<div class="ex">No starters reported yet.</div>') + "</div>";
  }
  function side(S, p, lr) {
    if (!p) return '<div class="scs ' + lr + '"></div>';
    var nm = btn("card", "plk", ' data-pid="' + esc(p.pid) + '" data-x="1"', esc(short(p.name)));
    var pts = '<b class="scp">' + f1(p.live) + "</b>";
    var info = '<span class="in">' + nm + '<small class="mu">' + esc(posText(p.pos) + " · " + stateLine(S, p)) + "</small></span>";
    return '<div class="scs ' + lr + (p.playing ? " on" : "") + '">' + (lr === "l" ? info + pts : pts + info) + "</div>";
  }
  function lineup(S, c, t) {
    var LS = c.LS, rows = LS.groupStarters(t.starters).map(function (g) {
      return '<div class="schg"><span>' + esc(g.label) + '</span><span class="mu sm">' + f1(g.live) + "</span></div>" + g.rows.map(function (p) { return row(S, p); }).join("");
    }).join("");
    var bench = t.bench.length ? btn("scbench", "lsh sct", ' aria-expanded="' + !!S.sc.bench + '"', "<b>Bench · " + t.bench.length + '</b><span class="chev" aria-hidden="true">' + (S.sc.bench ? "▾" : "▸") + "</span>") +
      (S.sc.bench ? t.bench.map(function (p) { return row(S, p); }).join("") : "") : "";
    return '<div class="card rows scl"><div class="sch"><b>' + esc(t.name) + " lineup</b><span class=\"mu sm\">" + f1(t.live) + " · proj " + f1(t.projFinal) + "</span></div>" + (rows || '<div class="ex">No starters reported yet.</div>') + bench + "</div>";
  }
  function row(S, p) {
    return '<div class="scr' + (p.playing ? " on" : "") + '">' + face(S, p) + '<span class="in">' + btn("card", "plk", ' data-pid="' + esc(p.pid) + '" data-x="1"', esc(short(p.name))) +
      '<small class="mu">' + esc(posText(p.pos) + " · " + F.commonCode(p.nfl || "FA") + " · " + stateLine(S, p)) + '</small></span><span class="scn"><b>' + f1(p.live) + '</b><small class="mu">' + (p.done ? "" : "proj " + f1(p.projFinal)) + "</small></span></div>";
  }
  function allPlay(S, c) {
    var all = teamsOf(S).map(function (t) { return c.team(t.id); }).filter(function (x) { return x.hasData; }), proj = S.sc.ap === "proj";
    var m = function (x) { return proj ? x.projFinal : x.live; };
    all.sort(function (a, b) { return m(b) - m(a); });
    var rows = all.map(function (x, i) {
      var beat = all.filter(function (y) { return y.fid !== x.fid && m(y) < m(x); }).length, tie = all.filter(function (y) { return y.fid !== x.fid && m(y) === m(x); }).length, lost = all.length - 1 - beat - tie;
      return '<div class="scap' + (x.fid === viewFid(S) ? " me" : "") + '"><span class="rk">' + (i + 1) + '</span><span class="in">' + esc(x.name) + '</span><span class="scn">' + f1(m(x)) + '</span><span class="mu sm rec">' + beat + "-" + lost + (tie ? "-" + tie : "") + "</span></div>";
    }).join("");
    var seg = '<div class="seg scseg" role="group" aria-label="All-Play by">' + [["live", "Live"], ["proj", "Projected"]].map(function (s) { return btn("scap", "", ' data-v="' + s[0] + '" aria-pressed="' + (S.sc.ap === s[0]) + '"', s[1]); }).join("") + "</div>";
    return '<div class="card rows"><div class="sch"><b>All-Play</b><span class="mu sm">record vs every team</span></div>' + seg + rows + "</div>";
  }
  function body(S, h) {
    if (!S.model) return '<div class="ex pad">Loading the league…</div>';
    var r = S.sc.live, c = ctx(S, h);
    if (!c) return r.state === "error" ? '<div class="card hl"><b>Couldn’t read live scoring.</b><div class="ex">' + esc(r.why || "") + "</div>" + btn("scretry", "btn blk", "", "Try again") + "</div>" : '<div class="ex pad">Loading live scoring…</div>';
    var fid = viewFid(S), me = c.team(fid), opps = opponents(c, fid).map(c.team), rec = c.LS.h2hRecord(c.source, me, opps);
    var top = '<div class="card scmecard"><div class="scme"><span class="in"><b>' + esc(me.name) + '</b><small class="mu">Proj ' + f1(me.projFinal) + (rec.w || rec.l || rec.t ? " · this week " + rec.str : "") + '</small></span><span class="scbig">' + f1(me.live) + "</span></div>" +
      (opps.length ? opps.map(function (o) { return oppRow(S, c, me, o); }).join("") : '<div class="ex">No opponent this week (bye). All-Play still counts.</div>') + "</div>";
    return picker(S, fid) + top + lineup(S, c, me) + allPlay(S, c);
  }
  function asOf(S) {
    var r = S.sc.live, w = week(S);
    var t = r.state === "ok" && r.at ? new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }).format(new Date(r.at)) + " ET" : "";
    return (w ? "Week " + w : "") + (t ? " · updated " + t : "") + (anyLive(S) ? " · live" : "");
  }
  function screen(S, h) { return h.scroller(h.header("League", asOf(S)), body(S, h)); }

  return { fresh: fresh, home: home, card: card, screen: screen, body: body, viewFid: viewFid, opponents: opponents, ctx: ctx, anyLive: anyLive, anyYet: anyYet, stateLine: stateLine, short: short };
});
