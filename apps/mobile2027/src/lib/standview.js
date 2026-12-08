/* UPS 2027 preview: League › Standings screens (#1503). Pure functions of the state object, HTML strings out (like views.js). Every text that comes
   from data goes through esc(). Nothing here changes anything: a tab, a toggle, a team name (opens its detail) and that is all.
   The model is lib/standings.js (built once by the controller when its reads land, kept in S.lgd.model). */
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(req ? require("./format.js") : root.UPS2027.format, req ? require("./standings.js") : root.UPS2027.standings, req ? require("./bracket.js") : root.UPS2027.bracket);
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.standview = api; }
})(typeof self !== "undefined" ? self : this, function (F, ST, BR) {
  "use strict";
  var esc = F.esc;

  // ---- formatting: points and Pts/Wk one decimal with thousands separators; ranks with "T" when shared
  function t1(x) { if (x == null || !isFinite(Number(x))) return "—"; var v = Math.round(Number(x) * 10) / 10; return v.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
  function t2(x) { return x == null || !isFinite(Number(x)) ? "—" : (Math.round(Number(x) * 100) / 100).toFixed(2); }
  function rec(a) { return a ? a.w + "–" + a.l + (a.t ? "–" + a.t : "") : "—"; }
  function appct(a) { var n = a ? a.w + a.l + (a.t || 0) : 0; return n ? (100 * (a.w + 0.5 * (a.t || 0)) / n).toFixed(1) : "—"; }
  function rk(r, tie) { return r == null ? "—" : (tie ? "T" : "") + r; }
  function sharedRank(map, f) { var n = 0; Object.keys(map).forEach(function (g) { if (map[g] === map[f]) n++; }); return n > 1; }
  function signed(x) { var v = Math.round(Number(x) * 10) / 10; return v > 0 ? '<span class="ok">+' + v.toFixed(1) + "</span>" : v < 0 ? '<span class="wn">−' + Math.abs(v).toFixed(1) + "</span>" : "0.0"; }
  function posLabel(p) { return p === "PK" ? "K" : p === "PN" ? "P" : p; }
  function on(S, k) { return !!(S.lg && S.lg.open && S.lg.open[k]); }
  // A collapsible heading: the whole row is the button; its state is aria-expanded, shown by a chevron (no Show/Hide words)
  function tog(S, k, label, cls) { var o = on(S, k); return '<button class="lgtg' + (cls ? " " + cls : "") + '" data-act="lgt" data-v="' + esc(k) + '" aria-expanded="' + o + '"><span>' + label + '</span><span class="lgchev" aria-hidden="true"></span></button>'; }
  function plus(S, k, label) { var o = on(S, k); return '<button class="lgx" data-act="lgt" data-v="' + esc(k) + '" aria-expanded="' + o + '" aria-label="' + esc(label) + '">' + (o ? "−" : "+") + "</button>"; }
  function tn(M, f) { return '<button class="lgtn" data-act="lgteam" data-fid="' + esc(f) + '">' + esc(M.names[f] || f) + "</button>"; }
  function nm(M, f) { return esc(M.names[f] || f); }
  // the selected team (the team chosen on Team, S.teamId) is highlighted wherever it appears in a standings table
  function me(S, f) { return S.teamId && S.teamId === f ? ' class="lgme" aria-current="true"' : ""; }

  var SUBS = [["race", "Race"], ["div", "Divisions"], ["po", "Playoffs"], ["scoring", "Scoring"]];   // Playoffs (R16, Keith 2026-11-28): the playoff picture
  function tabs(S) {
    var cur = (S.lg && S.lg.sub) || "race";
    return '<div class="tabs stk" role="tablist" aria-label="Standings">' + SUBS.map(function (t) { return '<button role="tab" data-act="lgsub" data-v="' + t[0] + '" aria-selected="' + (cur === t[0]) + '">' + t[1] + "</button>"; }).join("") + "</div>";
  }
  function asOf(S) {
    var M = S.lgd && S.lgd.model;
    if (!M || M.state !== "ok") return "";
    return esc(String(M.season)) + " · through Week " + M.through + " of " + M.lastReg + " · regular season";
  }

  function body(S) {
    var L = S.lgd || {}, M = L.model;
    if (!M) {
      if (L.st && L.st.state === "error") return '<div class="card hl"><h2>Standings</h2><div class="big2"><b>Couldn’t read the standings. Try again.</b></div><div class="ex">' + esc(L.st.error || "") + '</div><button class="btn pri blk" data-act="lgretry">Try again</button></div>';
      return '<div class="card" aria-busy="true"><div class="mu ctr sm">Loading the standings…</div></div>';
    }
    if (M.state !== "ok") return '<div class="card warnc"><h2>Standings</h2><div class="ex">' + esc(typeof M.why === "string" ? M.why : "The standings are not available.") + "</div></div>";
    var sub = (S.lg && S.lg.sub) || "race";
    return sub === "div" ? divisions(S, M) : sub === "po" ? playoffs(S, M) : sub === "scoring" ? scoring(S, M) : race(S, M);
  }

  // ---------- Race ----------
  // canon §F.1.2-§F.1.4 (Keith 2026-11-25): each pool has its own steps; overall record is not one of them
  var LBL = { points_for: "total Points For", head_to_head: "the games between them" };
  var POOL_STEPS = { outside: ["all_play", "points_for", "head_to_head"], wild_card: ["all_play", "points_for", "head_to_head"], seeds3to6: ["all_play", "points_for"], bye: ["all_play"] };
  // the boundary a vs_above step was decided on (worker/src/standings_truth.js): outside the field the wild-card race, seeds 1-2 the bye race,
  // seed 3 under seed 2 the bye race for a division winner, otherwise seeds 3-6
  function abovePool(M, r) {
    var s = r.playoff_seed; if (s == null) return "outside"; if (s <= 2) return "bye";
    var up = M.rows[M.rows.indexOf(r) - 1];
    return s === 3 && up && up.playoff_seed === 2 && r.playoff_status !== "wild_card" ? "bye" : "seeds3to6";
  }
  // the pairs the Worker separated on a step after All-Play % (seed_reason), each shown once on both teams' rows
  function tiePairs(M) {
    var out = {};
    M.rows.forEach(function (r) {
      var sr = r.seed_reason || {}, pairs = [];
      if (sr.step && LBL[sr.step] && sr.rival_franchise_id) pairs.push({ rival: sr.rival_franchise_id, step: sr.step, ahead: sr.position === "ahead", pool: sr.pool });
      if (sr.vs_above && LBL[sr.vs_above.step]) pairs.push({ rival: sr.vs_above.franchise_id, step: sr.vs_above.step, ahead: false, pool: abovePool(M, r) });
      pairs.forEach(function (p) {
        var a = r.franchise_id, b = p.rival; if (!b) return;
        (out[a] = out[a] || {})[b] = { step: p.step, ahead: p.ahead, pool: p.pool };
        (out[b] = out[b] || {})[a] = { step: p.step, ahead: !p.ahead, pool: p.pool };
      });
    });
    return out;
  }
  // MAT-4: the regular-season series between two teams, from the weekly games: { a: {w,l,t}, b: {w,l,t}, games: [{w, ts, os}] } (a's view)
  function series(M, a, b) {
    var g = gamesBetween(M, a, b), s = { a: { w: 0, l: 0, t: 0 }, b: { w: 0, l: 0, t: 0 }, games: g };
    g.forEach(function (x) { if (x.ts > x.os) { s.a.w++; s.b.l++; } else if (x.ts < x.os) { s.a.l++; s.b.w++; } else { s.a.t++; s.b.t++; } });
    return s;
  }
  function meetings(M, a, b, s) {
    return '<div class="lgser">' + (s.games.length ? s.games.map(function (x) { return '<div class="lgsr"><span>Week ' + x.w + '</span><span class="n">' + t1(x.ts) + "</span><span>–</span><span>" + t1(x.os) + "</span></div>"; }).join("") : "<div>They have not played each other.</div>") + "</div>";
  }
  function tieTable(M, a, b, step, pool) {
    var A = M.byFid[a].regular_season, B = M.byFid[b].regular_season, order = POOL_STEPS[pool] && POOL_STEPS[pool].indexOf(step) >= 0 ? POOL_STEPS[pool] : POOL_STEPS.wild_card, si = order.indexOf(step);
    var s = series(M, a, b);
    var cells = { all_play: [rec(A.all_play) + " (" + appct(A.all_play) + "%)", rec(B.all_play) + " (" + appct(B.all_play) + "%)"], points_for: [t1(A.points_for), t1(B.points_for)], head_to_head: [rec(s.a), rec(s.b)] };
    var names = { all_play: "All-Play", points_for: "Points For", head_to_head: "Games between them" };
    var h = '<table class="lgtie"><thead><tr><th class="t">Step</th><th>' + esc(M.abbr[a] || M.names[a]) + "</th><th>" + esc(M.abbr[b] || M.names[b]) + "</th><th></th></tr></thead><tbody>";
    order.forEach(function (k, i) { h += '<tr><td class="t">' + names[k] + "</td><td>" + (i <= si ? cells[k][0] : "") + "</td><td>" + (i <= si ? cells[k][1] : "") + "</td><td>" + (i < si ? "level" : i === si ? "<b>decides</b>" : "not needed") + "</td></tr>"; });
    h += "</tbody></table>";
    if (step === "head_to_head") h += '<div class="lgn"><b>' + esc(M.names[a]) + "</b> scores first in each meeting:</div>" + meetings(M, a, b, s);
    return h + '<div class="ex mt4">Compared on exact records and Points For to the tenth, as MFL scores them, not on the rounded percentages.</div>';
  }
  var TIEWORDS = { bye: "All-Play % for a first-round bye", seed_1_2_order: "All-Play % for seeds 1 and 2", wild_card: "All-Play %, total Points For and the games between them for the last wild card", seeds3to6: "All-Play % and total Points For inside seeds 3–6" };
  // the clinch rules' verified outcome (site/shared/standings_clinch.js letters): bye, division, playoffs, or eliminated; "" while still open
  // a clinch is green; Eliminated is not a clinch, so it gets its own red outline (Keith 2026-12-03 review: "green = clinched" must hold)
  function clinchTag(t) { return t ? ' <span class="lgtag ' + (t === "Eliminated" ? "el" : "cl") + '">' + t + "</span>" : ""; }
  function clinchText(M, f) { var c = (M.clinch && M.clinch[f]) || {}; return c.z ? "Clinched bye" : c.y ? "Clinched division" : c.x ? "Clinched playoffs" : c.e ? "Eliminated" : ""; }
  function race(S, M) {
    // site review B-27: a target with no forecast at all (the live Beta) has no Playoff % column, rather than a column of "—"
    var TL = tiePairs(M), W = M.withheld, h = "", anyClinch = false, pctCol = !(M.forecast && M.forecast.absent), span = pctCol ? 5 : 4;
    M.rows.forEach(function (r, i) {
      var f = r.franchise_id, rs = r.regular_season, c = M.clinch[f] || {}, held = !!W.fids[f], pos = i + 1;
      var clinched = clinchText(M, f);
      if (clinched && clinched !== "Eliminated") anyClinch = true;
      var tag = held ? "" : r.playoff_status === "bye" ? "Bye" : r.playoff_status === "division_winner" ? "Division" : r.playoff_status === "wild_card" ? "Wild card" : "";
      var seed = held && W.seeds[pos] ? "—" : r.playoff_seed || "";
      if (c.lock) seed = String(c.lock);
      // the two approved cutoff lines: byes after seed 2, the playoff field after seed 6 (a line an unresolved tie spans is not drawn)
      if (i === 2 && !W.byeHidden) h += '<tr class="lgcut lgbye"><td colspan="' + span + '">Bye line</td></tr>';
      if (i === 6 && !W.cutHidden) h += '<tr class="lgcut"><td colspan="' + span + '">Playoff line</td></tr>';
      var lines = "", panels = "";
      if (!held) Object.keys(TL[f] || {}).forEach(function (o) {
        var t = TL[f][o], k = "tie:" + f + ":" + o, op = on(S, k);
        lines += '<button class="lgwhy" data-act="lgt" data-v="' + esc(k) + '" aria-expanded="' + op + '">' + (t.ahead ? "Ahead of " : "Behind ") + nm(M, o) + " on " + LBL[t.step] + (op ? " ▾" : " ›") + "</button>";
        if (op) panels += '<tr class="lgsubrow"><td colspan="' + span + '"><div class="lgwhyx">' + tieTable(M, f, o, t.step, t.pool) + "</div></td></tr>";
      });
      // at 320 px AP% and W–L move to a second line under the name (no mid-word wrapping, no smaller text)
      h += "<tr" + me(S, f) + '><td class="rk">' + esc(String(seed)) + '</td><td class="t">' + tn(M, f) + (held ? "" : move(r)) + (clinched ? clinchTag(clinched) : tag ? ' <span class="lgtag">' + tag + "</span>" : "") +
        '<span class="lgsub lgnarrow"><span class="lgnw">AP ' + appct(rs.all_play) + '%</span> · <span class="lgnw">' + rec(rs.record) + "</span></span>" + lines +
        '</td><td class="lgwide">' + appct(rs.all_play) + '</td><td class="lgwide">' + rec(rs.record) + "</td>" + (pctCol ? "<td>" + (W.pctHeld[f] ? esc(M.forecast.by[f].verified || "—") : esc(M.forecast.by[f].playoffs)) + "</td>" : "") + "</tr>" + panels;
    });
    var out = '<div class="card"><div class="lgtw"><table class="lgt"><thead><tr><th class="t">Seed</th><th class="t">Team</th><th class="lgwide">AP%</th><th class="lgwide">W–L</th>' + (pctCol ? "<th>Playoff %</th>" : "") + '</tr></thead><tbody>' + h + "</tbody></table></div>";
    if (W.noReport) out += '<div class="lgnote wn">This standings answer doesn’t list the ties no settled tiebreak decides, so no seeds, tags, cutoff lines, magic numbers or simulated Playoff % are shown for any team. Records and verified clinches and eliminations still show.</div>';
    else if (W.divisionTies.length) out += '<div class="lgnote wn">' + W.divisionTies.map(function (g) { return g.fids.length + " teams lead " + esc(F.divName(M.divisions[g.division]) || "a division") + " on win % and division win % (" + g.fids.map(function (f) { return nm(M, f); }).join(", ") + ")"; }).join("; ") + ". The rules don’t say how the games between three or more teams settle it, so no seeds, tags, cutoff lines, magic numbers or simulated Playoff % are shown for any team. Records, verified clinches and eliminations, and locked seeds still show.</div>";
    else if (W.any) out += '<div class="lgnote wn">' + W.groups.map(function (g) { return g.fids.map(function (x) { return nm(M, x.fid); }).join(" and ") + " are level on " + (TIEWORDS[g.pool] || "every settled tiebreak"); }).join("; ") + ". No settled tiebreak orders them yet, so the seeds that depend on it, and their tags, Playoff % and magic numbers, are not shown until they separate. Records and verified clinches still show.</div>";
    out += '<p class="lgn">Through Week ' + M.through + " of " + M.lastReg + ". " + (M.forecast.fresh ? "Playoff % from the forecast run after Week " + M.forecast.throughWeek + "." : pctCol ? esc(M.forecast.why || "") : "") + (anyClinch ? "" : " No team has clinched yet, so every tag is a current position.") + "</p>";
    out += tog(S, "rd", "Race details") + (on(S, "rd") ? '<div class="lgxb">' + raceDetails(M) + "</div>" : "") + "</div>";
    return out;
  }
  function raceDetails(M) {
    var m = M.magic, W = M.withheld, d = "";
    if (W.noReport) return '<div class="ex">Magic numbers are not shown: the standings answer doesn’t list which ties are still open.</div>';
    if (W.magicHidden) return '<div class="ex">Magic numbers are not shown while a division lead is unsettled: both the division and wild-card races depend on it.</div>';
    if (!m || m.status !== "ok") return '<div class="ex">Magic numbers are not available (' + esc(m && m.status || "no schedule") + ").</div>";
    d += '<div><b>Division magic numbers</b><div class="lgn">Wins by the leader plus losses by the closest rival that settle the division.</div></div>';
    Object.keys(m.division.byDivision).forEach(function (k) { var x = m.division.byDivision[k]; if (W.fids[x.leader] || W.fids[x.vs]) return;
      d += '<div class="lgl">' + esc(F.divName(M.divisions[k]) || k) + ": " + nm(M, x.leader) + " <b>" + esc(String(x.magic)) + '</b> <span class="mu">vs ' + nm(M, x.vs) + "</span></div>"; });
    if (!W.fids[m.wildCard.vs]) {
      d += '<div><b>Wild-card magic numbers</b><div class="lgn">All-Play wins by the wild card plus All-Play losses by ' + nm(M, m.wildCard.vs) + ", the first team out, that keep it ahead.</div></div>";
      m.wildCard.teams.forEach(function (x) { if (!W.fids[x.franchise_id]) d += '<div class="lgl">' + nm(M, x.franchise_id) + " <b>" + esc(String(x.magic)) + "</b></div>"; });
    }
    var last = M.rows[5] && M.rows[5].franchise_id;
    d += '<div><b>Behind the last wild card</b><div class="lgn">All-Play wins behind ' + nm(M, last) + ". Ties count half.</div></div>";
    M.rows.filter(function (r) { return r.playoff_seed == null && !W.fids[r.franchise_id]; }).forEach(function (r) { d += '<div class="lgl">' + nm(M, r.franchise_id) + " <b>" + esc(String(r.ap_back)) + "</b>" + (r.ap_back === 0 && r.seed_reason && LBL[r.seed_reason.step] ? ' <span class="mu">level on All-Play; behind on ' + LBL[r.seed_reason.step] + "</span>" : "") + "</div>"; });
    var out = M.fids.filter(function (f) { var v = M.forecast.by[f].verdicts; return v && v.division === "impossible"; });
    if (out.length) d += '<div class="lgn">Can no longer win the division: ' + out.map(function (f) { return nm(M, f); }).join(", ") + ".</div>";
    return d;
  }

  // Places gained or lost since last week (the worker's order_change), as the current phone app shows it (site/m/views/league.js moveHtml)
  function move(r) {
    var c = Number(r && r.order_change); if (!c || !isFinite(c)) return "";
    return ' <span class="lgmv ' + (c > 0 ? "ok" : "wn") + '" aria-label="' + (c > 0 ? "up " : "down ") + Math.abs(c) + ' since last week">' + (c > 0 ? "▲" : "▼") + Math.abs(c) + "</span>";
  }

  // ---------- Playoffs (R16, Keith 2026-11-28: "playoff picture") ----------
  // The shared calculator's chalk bracket (standings_race.js projectChalkBracket: the seeds' Round 1 games and the re-seed rule; the higher seed is never
  // claimed to win). No draft pick is drawn from standings (Keith 2026-11-20: pick slots come only from MFL's draft results).
  function playoffs(S, M) {
    var real = mflBracket(S, M);   // B-29: MFL's own bracket once MFL has placed the teams; the projection below until then
    if (real) return real;
    var W = M.withheld;
    if (W.noReport || W.any || W.divisionTies.length || W.byeHidden || W.cutHidden) return '<div class="card warnc"><h2>Playoffs</h2><div class="ex">A tie no settled rule decides is still open, so the bracket is not drawn. Race shows which teams it involves.</div></div>';
    var seeds = M.rows.slice(0, 12).map(function (r, i) { return { seed: r.playoff_seed != null ? Number(r.playoff_seed) : i + 1, franchise_id: r.franchise_id, franchise_name: M.names[r.franchise_id] || r.franchise_id }; });
    var B = M.Rm && M.Rm.projectChalkBracket ? M.Rm.projectChalkBracket(seeds) : null;
    if (!B || B.status !== "ok") return '<div class="card warnc"><h2>Playoffs</h2><div class="ex">The bracket couldn’t be drawn from these seeds.</div></div>';
    var mine = S.teamId || "";
    function who(e) { return e ? '<span class="lgps">' + (e.seed > 6 ? "H" + (e.seed - 6) : e.seed) + "</span>" + tn(M, e.franchise_id) : '<span class="mu">To be set</span>'; }
    function plain(e) { return e ? '<span class="lgps">' + (e.seed > 6 ? "H" + (e.seed - 6) : e.seed) + "</span>" + nm(M, e.franchise_id) : '<span class="mu">To be set</span>'; }
    // Tale of the Tape (Keith 2026-12-08, "Similar to 1.0"): a game with both teams opens the comparison
    function game(g, hk) {
      var y = g && ((g.a && g.a.franchise_id === mine) || (g.b && g.b.franchise_id === mine)), cls = "lgpg" + (y ? " lgme" : "");
      if (!(g && g.a && g.b)) return '<div class="' + cls + '"><div>' + who(g && g.a) + "</div><div>" + who(g && g.b) + "</div></div>";
      return tapeButton(M, cls, g.a.franchise_id, g.b.franchise_id, ["projected", "", hk ? "2" : "1", (hk ? "Hawk Tuah Bowl" : "UPS Playoffs") + " · Week 15"], "<div>" + plain(g.a) + "</div><div>" + plain(g.b) + "</div>");
    }
    function side(title, sd, byes, hk) {
      return '<div class="card lgpo bandc' + (hk ? " hk" : "") + '"><h2 class="band">' + title + '</h2><div class="ex"><b>Byes:</b> ' + byes.map(who).join(" · ") + "</div>" +
        '<div class="lgprd">Round 1 · Week 15</div>' + sd.r1.map(function (g) { return game(g, hk); }).join("") +
        '<div class="lgprd">Round 2 · Week 16</div><div class="ex">The ' + (hk ? "H1" : "1") + " seed plays the lowest seed left; the " + (hk ? "H2" : "2") + " seed plays the other winner.</div>" +
        '<div class="lgprd">' + (hk ? "Hawk Tuah Bowl" : "Championship") + ' · Week 17</div><div class="ex">The Round 2 winners.</div></div>';
    }
    var final = M.through >= M.lastReg;
    return '<p class="lgn">' + (final ? "Final seeds." : "If the season ended today: the games these seeds would set. Nothing is decided until it’s played.") + "</p>" +
      side("UPS Playoffs", B.champ, [seeds[0], seeds[1]], false) + side("Hawk Tuah Bowl", B.hawk, [seeds[6], seeds[7]], true);
  }

  // ---------- B-29 (Keith 2026-12-04 "Yes"): MFL's real bracket ----------
  // lib/bracket.js reads MFL's brackets as MFL keeps them (canon §F.1.6). A game is decided only when its week is complete (the lineup week has
  // moved past it, or the worker's lineup matchups say it is complete); a tie goes to the higher seed (§F.1.5). Each game opens in Scores.
  var MAIN = { "1": "UPS Playoffs", "2": "Hawk Tuah Bowl" };   // the league's names (canon: Toilet Bowl = Hawk Tuah Bowl); MFL's own for the rest
  function lastComplete(S) {
    var mu = S.intel && S.intel.mu, best = null;
    if (mu) Object.keys(mu).forEach(function (k) { var d = mu[k] && mu[k].state === "ok" && mu[k].data, n = d && d.season ? Number(d.season.lastCompleteWeek) : NaN; if (isFinite(n) && (best == null || n > best)) best = n; });
    return best;
  }
  function mflBracket(S, M) {
    var r = S.lgd && S.lgd.br;
    if (!BR || !r || r.state !== "ok" || !r.data) return "";
    var P = BR.parse(r.data.list, r.data.byId);
    if (!P || !P.some(BR.seeded)) return "";   // round 2 MAT-3: any bracket MFL has placed teams in, whatever MFL's list order
    var cur = (S.model && S.model.week) || 0, lcw = lastComplete(S), mine = S.teamId || "";
    var R = BR.resolve(P, function (w) { return w < cur || (lcw != null && w <= lcw); });
    function line(g, s, hk) {
      var won = g.winner && s.fid === g.winner, lost = g.winner && s.fid && s.fid !== g.winner;
      var seed = s.seed != null ? (hk || s.src === "2" ? "H" + s.seed : String(s.seed)) : "";   // a team from the Hawk Tuah side keeps its H seed in a placement game
      var name = s.fid ? esc(M.names[s.fid] || s.fid) : '<span class="mu">' + esc(s.link || "To be set") + "</span>";
      var pts = s.pts != null && (g.state === "final" || g.state === "played") ? t1(s.pts) : "";
      return '<div class="lgbl' + (won ? " won" : lost ? " lost" : "") + '"><span class="lgps">' + esc(seed) + '</span><span class="in">' + name + (won ? ' <span class="ok" aria-label="advances">✓</span>' : "") + '</span><span class="n">' + pts + "</span></div>";
    }
    function game(g, hk, title) {
      var y = (g.a.fid && g.a.fid === mine) || (g.b.fid && g.b.fid === mine);
      var st = g.state === "final" ? (g.tie ? "Final · tied: the higher seed advances" : "Final") : g.state === "played" ? "Scores so far" : g.rule ? "Set by the re-seed rule; MFL lists it after Round 1" : "";
      var inner = line(g, g.a, hk) + line(g, g.b, hk) + (st ? '<div class="lgbs">' + esc(st) + "</div>" : "");
      var cls = "lgpg" + (y ? " lgme" : "");
      if (!(g.a.fid && g.b.fid)) return '<div class="' + cls + '">' + inner + "</div>";
      var f = g.a.seed != null && g.b.seed != null && g.b.seed < g.a.seed ? [g.b, g.a] : [g.a, g.b];   // the better seed first, as 1.0
      var won = g.state === "final" && g.winner ? (M.names[g.winner] || g.winner) + " won " + t1(g.winner === g.a.fid ? g.a.pts : g.b.pts) + "–" + t1(g.winner === g.a.fid ? g.b.pts : g.a.pts) : "";
      return tapeButton(M, cls, f[0].fid, f[1].fid, [g.state === "final" ? "final" : "scheduled", String(g.week), hk ? "2" : "1", (title || "Playoffs") + " · Week " + g.week, won, S.sc && g.week <= cur ? "1" : ""], inner);
    }
    function roundName(B, i, n) {
      if (n === 1) return B.name || "Game";
      if (i === n - 1) return B.id === "1" ? "Championship" : B.id === "2" ? "Hawk Tuah Bowl" : "Final";
      return "Round " + (i + 1);
    }
    function card(B, hk) {
      var n = B.rounds.length, h = '<div class="card lgpo bandc' + (hk ? " hk" : "") + '"><h2 class="band"><span class="in">' + esc(MAIN[B.id] || B.name) + "</span></h2>" + (B.title ? '<div class="ex">Winner: ' + esc(B.title) + "</div>" : "");
      B.rounds.forEach(function (rd, i) { h += '<div class="lgprd">' + esc(roundName(B, i, n)) + " · Week " + rd.week + "</div>" + rd.games.map(function (g) { return game(g, hk, (MAIN[B.id] || B.name) + (n > 1 ? " · " + roundName(B, i, n) : "")); }).join(""); });
      return h + "</div>";
    }
    var byNum = function (a, b) { return Number(a.id) - Number(b.id); };   // UPS Playoffs first, then the Hawk Tuah Bowl, then the placement games in MFL's numbering
    var main = R.brackets.filter(function (B) { return MAIN[B.id]; }).sort(byNum), rest = R.brackets.filter(function (B) { return !MAIN[B.id]; }).sort(byNum);
    var out = '<p class="lgn">MFL’s bracket. Tap a game for its Tale of the Tape.</p>';
    if (R.reseedDiff.length) out += '<div class="card warnc" role="note"><b>MFL’s Round 2 doesn’t follow the re-seed rule.</b><div class="ex">The rule: the top seed plays the lowest seed left. The commissioner sets the bracket on MFL; the games MFL lists are the ones that count.</div></div>';
    out += main.map(function (B) { return card(B, B.id === "2"); }).join("");
    if (rest.length) out += '<div class="card lgpo"><h2>Placement games</h2>' + rest.map(function (B) {
      var g = B.rounds[0] && B.rounds[0].games[0];
      return '<div class="lgprd">' + esc(B.name || "Game") + " · Week " + (B.rounds[0] ? B.rounds[0].week : "") + (B.title ? ' · <span class="mu">' + esc(B.title) + "</span>" : "") + "</div>" + (g ? game(g, false, B.name || "Game") : "");
    }).join("") + "</div>";
    if (P.missing && P.missing.length) out += '<p class="lgn">Some of MFL’s bracket games didn’t load.</p>';
    return out;
  }

  // A team's schedule (R16, Keith 2026-11-28: "tap a team for its schedule"): games still to play from the league schedule, then every played week
  // (the shared calculator's teamWeeklyHistory: score, weekly rank, All-Play, each game), newest first
  function schedule(S, M, f) {
    var h = "", up = [];
    if (M.sched) Object.keys(M.sched).map(Number).filter(function (w) { return w > M.through && w <= M.lastReg; }).sort(function (a, b) { return a - b; }).forEach(function (w) {
      var opp = M.sched[w].filter(function (p) { return p[0] === f || p[1] === f; }).map(function (p) { return p[0] === f ? p[1] : p[0]; });
      if (opp.length) up.push('<div class="lgsw"><b>Week ' + w + "</b><span>" + opp.map(function (o) { return nm(M, o); }).join(" · ") + "</span></div>");
    });
    if (up.length) h += '<div class="lgprd">Still to play</div>' + up.join("");
    var hist = null; try { hist = M.Rm && M.Rm.teamWeeklyHistory ? M.Rm.teamWeeklyHistory(M.payload, f) : null; } catch (e) { hist = null; }
    if (hist && hist.status === "ok" && hist.weeks && hist.weeks.length) {
      h += '<div class="lgprd">Played</div>' + hist.weeks.slice().reverse().map(function (w) {
        var meta = w.unavailable ? "" : t1(w.score) + (w.rank ? " · #" + w.rank : "") + (w.ap ? " · AP " + rec(w.ap) : "");
        return '<div class="lgpw"><div class="lgsw"><b>Week ' + w.week + '</b><span class="mu">' + esc(meta) + "</span></div>" + (w.games || []).map(function (g) {
          return '<div class="lgsg"><span class="lgr ' + (g.result === "W" ? "ok" : g.result === "L" ? "wn" : "") + '">' + esc(g.result || "") + "</span><span>" + nm(M, g.opp) + "</span><b>" + t1(g.os) + "</b></div>";
        }).join("") + "</div>";
      }).join("");
    }
    return h ? '<div class="card"><h2>Schedule</h2>' + h + "</div>" : "";
  }

  // ---------- Divisions ----------
  var DSTEP = { DIVPCT: "division record", H2H: "the games between them", PTS: "Points For", ALL_PLAY_PCT: "All-Play %", PWR: "power rank" };
  function gamesBetween(M, a, b) {
    var out = [];
    for (var w = 1; w <= M.through; w++) { var t = M.weeks[w]; var r = t && t.rows ? t.rows.filter(function (x) { return x.franchise_id === a; })[0] : null; (r && r.games || []).forEach(function (g) { if (g.opp === b) out.push({ w: w, ts: g.ts, os: g.os }); }); }
    return out;
  }
  function divisions(S, M) {
    var h = "", anyLine = false, anyClinch = false, anyOut = false;
    // the viewed team's division first, as Scores puts it first and on the left (Keith 2026-11-28: "so you can see how your division is doing")
    var myDiv = (M.rows.filter(function (r) { return r.franchise_id === S.teamId; })[0] || {}).division;
    Object.keys(M.divisions).sort(function (a, b) { return (b === String(myDiv)) - (a === String(myDiv)) || (a < b ? -1 : 1); }).forEach(function (d) {
      var rows = M.rows.filter(function (r) { return String(r.division) === d; }).sort(function (a, b) { return a.division_rank - b.division_rank; });
      var mineD = myDiv != null && d === String(myDiv);
      h += '<div class="card bandc"><h2 class="band"><span class="in">' + esc(F.divName(M.divisions[d])) + "</span>" + (mineD ? '<span class="sctag">Your division</span>' : "") + '</h2><div class="lgtw"><table class="lgt"><thead><tr><th class="t">Team</th><th>W–L</th><th>Div</th><th>GB</th><th>PF</th></tr></thead><tbody>';
      var dtie = (M.withheld.divisionTies || []).filter(function (g) { return g.division === d; })[0];
      rows.forEach(function (r) {
        var rs = r.regular_season, va = r.division_reason && r.division_reason.vs_above, line = "", panel = "";
        // a tiebreak line expands to the figures behind it (not when the lead is unsettled: no order is claimed then)
        if (!dtie && va && va.step && va.step !== "PCT" && DSTEP[va.step]) {
          anyLine = true; var dk = "dtie:" + r.franchise_id + ":" + va.franchise_id, dop = on(S, dk);
          line = '<button class="lgwhy" data-act="lgt" data-v="' + esc(dk) + '" aria-expanded="' + dop + '">Behind ' + nm(M, va.franchise_id) + " on " + DSTEP[va.step] + (dop ? " ▾" : " ›") + "</button>";
          if (dop) panel = '<tr class="lgsubrow"><td colspan="5"><div class="lgwhyx">' + divTieTable(M, va.franchise_id, r.franchise_id, va.step) + "</div></td></tr>";
        }
        // Keith 2026-12-03 ("Division tab should have a clinched indicator"): the same verified tag the Race shows
        var cl = clinchText(M, r.franchise_id); if (cl === "Eliminated") anyOut = true; else if (cl) anyClinch = true;
        h += "<tr" + me(S, r.franchise_id) + '><td class="t">' + tn(M, r.franchise_id) + clinchTag(cl) + line + "</td><td>" + rec(rs.record) + "</td><td>" + rec(rs.division) + "</td><td>" + (r.division_games_back === 0 || r.division_games_back == null ? "—" : esc(String(r.division_games_back))) + "</td><td>" + t1(rs.points_for) + "</td></tr>" + panel;
      });
      h += "</tbody></table></div>";
      if (dtie) h += '<div class="lgnote wn">' + dtie.fids.length + " teams are level on win % and division win %. The rules don’t say how the games between three or more teams settle the lead, so this division’s order and leader are not settled here.</div>";
      h += tog(S, "h2h:" + d, "Head-to-head", "sm");
      if (on(S, "h2h:" + d)) {
        h += '<div class="lgxb">';
        for (var i = 0; i < rows.length; i++) for (var j = i + 1; j < rows.length; j++) {
          var a = rows[i].franchise_id, b = rows[j].franchise_id, g = gamesBetween(M, a, b), wa = g.filter(function (x) { return x.ts > x.os; }).length, wb = g.filter(function (x) { return x.ts < x.os; }).length, tt = g.length - wa - wb, k = "pr:" + a + ":" + b;
          // one scannable row per pair: team | series record | team | chevron (names wrap at spaces, never mid-word); weeks open below, aligned
          var op = on(S, k), lab = (M.names[a] || a) + " " + wa + "–" + wb + (tt ? "–" + tt : "") + " " + (M.names[b] || b) + ", games between them";
          h += '<button class="lgpair" data-act="lgt" data-v="' + esc(k) + '" aria-expanded="' + op + '" aria-label="' + esc(lab) + '"><span class="lgpa">' + nm(M, a) + '</span><b class="lgprec">' + wa + "–" + wb + (tt ? "–" + tt : "") + '</b><span class="lgpb">' + nm(M, b) + '</span><span class="lgchev" aria-hidden="true"></span></button>';
          if (op) h += '<div class="lgser">' + (g.length ? g.map(function (x) { return '<div class="lgsr"><span>Week ' + x.w + '</span><span class="n">' + t1(x.ts) + "</span><span>–</span><span>" + t1(x.os) + "</span></div>"; }).join("") : "<div>No games yet.</div>") + "</div>";
        }
        h += "</div>";
      }
      h += "</div>";
    });
    h += '<p class="lgn">Order: win %, division win %, head-to-head, Points For, All-Play %. ' + (anyLine ? "A line under a team names the step that separates it; tap it for the figures." : "Every division is decided on win % this week, so no tiebreak line shows.") + (anyClinch ? " Green: clinched." : "") + (anyOut ? " Red: out of the playoffs." : "") + "</p>";
    return h;
  }
  // the figures behind a division tiebreak line: each step in the league's order, the two teams' values, which step decides
  function divTieTable(M, a, b, step) {
    var A = M.byFid[a].regular_season, B = M.byFid[b].regular_season, s = series(M, a, b);
    var order = [["PCT", "Win %", rec(A.record), rec(B.record)], ["DIVPCT", "Division", rec(A.division), rec(B.division)], ["H2H", "Games between them", rec(s.a), rec(s.b)], ["PTS", "Points For", t1(A.points_for), t1(B.points_for)], ["ALL_PLAY_PCT", "All-Play %", appct(A.all_play), appct(B.all_play)]];
    var si = order.map(function (o) { return o[0]; }).indexOf(step);
    var h = '<table class="lgtie"><thead><tr><th class="t">Step</th><th>' + esc(M.names[a]) + "</th><th>" + esc(M.names[b]) + "</th><th></th></tr></thead><tbody>";
    order.forEach(function (o, i) { h += '<tr><td class="t">' + o[1] + "</td><td>" + (i <= si ? o[2] : "") + "</td><td>" + (i <= si ? o[3] : "") + "</td><td>" + (i < si ? "level" : i === si ? "<b>decides</b>" : "not needed") + "</td></tr>"; });
    h += "</tbody></table>";
    if (si >= 2) h += '<div class="lgn"><b>' + esc(M.names[a]) + "</b> scores first in each meeting:</div>" + meetings(M, a, b, s);
    return h;
  }

  // ---------- Scoring ----------
  function scoring(S, M) {
    var per = S.lg.per || "season";
    // controls, one full-width row each: Season | Week, then (Season) the three views; neither wraps at 320 or 375
    var h = '<div class="card"><div class="lgctl"><div class="seg lgfull" role="group" aria-label="Period"><button data-act="lgper" data-v="season" aria-pressed="' + (per === "season") + '">Season</button><button data-act="lgper" data-v="week" aria-pressed="' + (per === "week") + '">Week</button></div>';
    return h + (per === "week" ? "</div>" + week(S, M) : season(S, M)) + "</div>";
  }
  function season(S, M) {
    var noGrp = !!(M.contrib && M.contrib.absent), cset = S.lg.cset === "grp" && noGrp ? "pts" : S.lg.cset || "pts", B = M.sf.byFranchise, h = "";   // B-27
    h += '<div class="seg lgfull lgviews" role="group" aria-label="View">' + [["pts", "Points"], ["fin", "Weekly finishes"]].concat(noGrp ? [] : [["grp", "Contributions"]]).map(function (o) { return '<button data-act="lgset" data-v="' + o[0] + '" aria-pressed="' + (cset === o[0]) + '">' + o[1] + "</button>"; }).join("") + "</div></div>";
    var ids = M.fids.slice().sort(function (a, b) { return B[a].scored.pfRank - B[b].scored.pfRank || String(M.names[a]).localeCompare(String(M.names[b])); });
    if (cset === "pts") {
      var pr = {}; ids.forEach(function (f) { pr[f] = B[f].scored.pfRank; });
      h += '<div class="lgscope">Regular season · Weeks 1–' + M.through + ' completed</div><div class="lgtw"><table class="lgt"><thead><tr><th class="t">Rank</th><th class="t">Team</th><th>Total Pts</th><th>Pts/Wk</th></tr></thead><tbody>' +
        ids.map(function (f) { var s = B[f].scored; return "<tr" + me(S, f) + '><td class="rk">' + rk(s.pfRank, sharedRank(pr, f)) + '</td><td class="t">' + tn(M, f) + "</td><td>" + t1(s.pf) + "</td><td>" + t1(s.pfPerWeek) + "</td></tr>"; }).join("") + "</tbody></table></div>" +
        '<p class="lgn">Each week counts once, including two- and three-game weeks. Opponents’ points and luck are in each team’s detail.</p>';
    } else if (cset === "fin") {
      var Lb = M.leaders.byFranchise, ord = M.fids.slice().sort(function (a, b) { return (Lb[a].avgRank - Lb[b].avgRank) || String(M.names[a]).localeCompare(String(M.names[b])); }), ar = {};
      ord.forEach(function (f) { ar[f] = 1 + ord.filter(function (g) { return Lb[g].avgRank < Lb[f].avgRank; }).length; });
      h += '<div class="seg lgfull lgsmseg" role="group" aria-label="Weeks"><button aria-pressed="true">Regular</button><button aria-pressed="false" aria-disabled="true">Playoffs</button><button aria-pressed="false" aria-disabled="true">All</button></div><div class="lgscope">Regular season · Weeks 1–' + M.through + "</div>" +
        // at 320 px the three counts move to a second line under the name (as Race and Week do); # and Avg rk stay as columns
        '<div class="lgtw"><table class="lgt"><thead><tr><th class="t">#</th><th class="t">Team</th><th class="lgwide">Top</th><th class="lgwide">Top 3</th><th class="lgwide">Bot 3</th><th>Avg rk</th></tr></thead><tbody>' +
        ord.map(function (f) { var v = Lb[f]; return "<tr" + me(S, f) + '><td class="rk">' + rk(ar[f], sharedRank(ar, f)) + '</td><td class="t">' + tn(M, f) +
          '<span class="lgsub lgnarrow"><span class="lgnw">Top ' + v.topWeeks + '</span> · <span class="lgnw">Top 3 ' + v.top3 + '</span> · <span class="lgnw">Bot 3 ' + v.bottom3 + "</span></span>" +
          '</td><td class="lgwide">' + v.topWeeks + '</td><td class="lgwide">' + v.top3 + '</td><td class="lgwide">' + v.bottom3 + "</td><td>" + t2(v.avgRank) + "</td></tr>"; }).join("") + "</tbody></table></div>" +
        '<p class="lgn">Sorted by average weekly rank (ties from the exact averages). Playoffs and All open once playoff weeks are played.</p>';
    } else {
      var C = M.contrib;
      if (!C || (C.state !== "ok" && C.state !== "partial")) return h + '<div class="ex">' + esc(C && C.why || "Contributions are not available.") + "</div>";
      // rows, not a table: at 320 px the name takes its own line and the three values sit under it (no mid-word wrapping); the value leads, the rank is
      // smaller and muted beneath it. The last cell is a labeled button straight to that team's points by position (lineup slot one tap away in the
      // same sheet), in Pts/Wk throughout: no season-total rows here (Keith's presentation feedback, ChatGPT's review of #1526, item 5).
      h += '<div class="lgscope">Pts/Wk and league rank · Regular season · Weeks 1–' + M.through + '</div><div class="lgcg" role="table" aria-label="Contributions"><div class="lgcr h" role="row"><span class="t" role="columnheader">Team</span><span role="columnheader">Offense</span><span role="columnheader">IDP</span><span role="columnheader">K &amp; P</span><span role="columnheader">Pos</span></div>';
      ids.forEach(function (f) {
        function cell(g, label) { var x = C.groups[g][f]; return '<span role="cell" aria-label="' + label + " " + t1(x.pw) + " per week, rank " + rk(x.rank, x.tie) + '"><b class="lgv">' + t1(x.pw) + "</b>" + (x.rank == null ? "" : '<span class="lgrk">#' + rk(x.rank, x.tie) + "</span>") + "</span>"; }
        h += '<div class="lgcr' + (S.teamId === f ? " lgme" : "") + '" role="row"><span class="t" role="cell">' + tn(M, f) + "</span>" + cell("off", "Offense") + cell("idp", "IDP") + cell("kp", "Kicking and Punting") +
          '<span role="cell"><button class="lgcgo" data-act="lgbrk" data-fid="' + esc(f) + '" data-v="pos" aria-label="' + esc((M.names[f] || f) + ": points per week by position or lineup slot") + '"><span class="lgchev" aria-hidden="true"></span></button></span></div>';
      });
      h += "</div>" + (C.state === "partial" ? '<div class="lgnote wn">' + esc(C.why) + "</div>" : "") +
        '<p class="lgn">Points per week, with league rank (#) underneath. Tap › for a team’s points by position or lineup slot. Offense is QB, RB, WR, TE; IDP is DL, LB, DB; K &amp; P is kicker and punter. The three add up to each team’s Pts/Wk.</p>';
    }
    return h;
  }
  function week(S, M) {
    var sel = S.lg.wk && S.lg.wk <= M.through ? S.lg.wk : M.through, c = "", h = "";
    for (var w = 1; w <= 17; w++) {
      if (w === M.lastReg + 1) c += '<span class="lglab">Playoffs</span>';
      var done = w <= M.through;
      c += '<button data-act="lgwk" data-v="' + w + '" aria-pressed="' + (w === sel) + '"' + (done ? "" : ' aria-disabled="true"') + ' aria-label="Week ' + w + (done ? "" : ", not played yet") + '">' + w + "</button>";
    }
    var T = M.weeks[sel];
    if (!T || T.status !== "ok") return '<div class="lgwkc" role="group" aria-label="Week">' + c + '</div><div class="ex">This week’s table is not available.</div>';
    var tp = T.top, lo = T.low, rkm = {};
    T.rows.forEach(function (r) { rkm[r.franchise_id] = r.rank; });
    h += '<div class="lgwkc" role="group" aria-label="Week">' + c + "</div>";
    h += '<div class="lgsum"><div>Week ' + sel + (T.isPlayoff ? " · Playoffs" : " · Regular season") + '</div><div><span class="mu">Top score</span> ' + tp.franchise_ids.map(function (f) { return nm(M, f); }).join(", ") + " " + t1(tp.score) + (tp.margin_over_second > 0 ? ' <span class="mu">by ' + t1(tp.margin_over_second) + "</span>" : "") + '</div><div><span class="mu">Low score</span> ' + lo.franchise_ids.map(function (f) { return nm(M, f); }).join(", ") + " " + t1(lo.score) + "</div></div>";
    h += '<div class="lgtw"><table class="lgt lgwt"><thead><tr><th class="t">Rk</th><th class="t">Team</th><th>Pts</th><th class="lgwide">All-Play</th><th class="lgwide">H2H</th><th><span class="vh">Games</span></th></tr></thead><tbody>';
    T.rows.forEach(function (r) {
      var f = r.franchise_id, k = "wg:" + sel + ":" + f, gs = r.games || [], has = gs.length > 0;
      var wl = { w: 0, l: 0, t: 0 }; gs.forEach(function (g) { if (g.result === "W") wl.w++; else if (g.result === "L") wl.l++; else wl.t++; });
      var h2h = has ? rec(wl) : T.isPlayoff ? "Bye" : "—";
      h += "<tr" + me(S, f) + '><td class="rk">' + rk(r.rank, sharedRank(rkm, f)) + '</td><td class="t">' + tn(M, f) + '<span class="lgsub lgnarrow"><span class="lgnw">All-Play ' + rec(r.ap) + '</span> · <span class="lgnw">H2H ' + h2h + "</span></span></td><td>" + t1(r.score) + '</td><td class="lgwide">' + rec(r.ap) + '</td><td class="lgwide">' + h2h + "</td><td>" + plus(S, k, "Games for " + (M.names[f] || f)) + "</td></tr>";
      if (on(S, k)) h += '<tr class="lgsubrow"><td colspan="6">' + (has ? gs.map(function (g) { return "<div><b>" + esc(g.result) + "</b> vs " + nm(M, g.opp) + " · " + t1(g.os) + "</div>"; }).join("") : T.isPlayoff ? "Bye this week." : "No game recorded. Shown as missing, not 0–0.") + "</td></tr>";
    });
    h += '</tbody></table></div><p class="lgn">All-Play: the week’s score against every other team’s that week. H2H: that week’s scheduled games combined. Tap a team for its detail; + shows its games.</p>';
    return h;
  }

  // ---------- Team detail (sheet) ----------
  var CG = [["off", "Offense"], ["idp", "IDP"], ["kp", "Kicking & Punting"]];
  function teamSheet(S) {
    var M = S.lgd && S.lgd.model, f = S.lg.team;
    if (!M || M.state !== "ok" || !M.byFid[f]) return sheet("Team", '<div class="ex">This team is not in the standings that loaded.</div>');
    var r = M.byFid[f], rs = r.regular_season, Sf = M.sf.byFranchise[f], L = M.leaders.byFranchise[f], C = M.contrib, held = !!M.withheld.fids[f];
    var tag = held ? "Seed not shown (unresolved tie)" : r.playoff_status === "bye" ? "Bye" : r.playoff_status === "division_winner" ? "Division" : r.playoff_status === "wild_card" ? "Wild card" : "Outside the field";
    var h = '<div class="ex">' + esc(F.divName(M.divisions[String(r.division)]) || "") + " · " + (r.playoff_seed && !held ? "Seed " + r.playoff_seed + " · " : "") + esc(tag) + " (current position)</div>";
    h += '<div class="card"><div class="lgkv"><div class="h">Through Week ' + M.through + '</div><div class="h n">Value</div><div class="h n">Rank</div>' +
      "<div>Total Pts</div><div class=\"n\">" + t1(Sf.scored.pf) + '</div><div class="n">' + esc(String(Sf.scored.pfRank)) + "</div>" +
      '<div>Pts/Wk</div><div class="n">' + t1(Sf.scored.pfPerWeek) + '</div><div class="n"></div>' +
      '<div>Opponents’ Pts/game</div><div class="n">' + t1(Sf.faced.paPerGame) + '</div><div class="n">' + esc(String(Sf.faced.paRank)) + "</div>" +
      '<div>W–L</div><div class="n">' + rec(rs.record) + '</div><div class="n"></div>' +
      '<div>Wins expected from All-Play</div><div class="n">' + t1(Sf.overall.expectedWins) + '</div><div class="n"></div>' +
      '<div>Luck (wins above expected)</div><div class="n">' + signed(Sf.overall.luck) + '</div><div class="n"></div></div><p class="lgn">Opponents’ rank: 1 = faced the most points.</p></div>';
    if (!(C && C.absent)) h += '<div class="card"><h2>Contributions</h2>';   // B-27: no card at all on a target with no position list
    if (C && C.absent) { /* nothing */ }
    else if (C && (C.state === "ok" || C.state === "partial")) {
      h += '<div class="lgkv"><div class="h">Group</div><div class="h n">Pts/Wk</div><div class="h n">Rank</div>' + CG.map(function (g) { var x = C.groups[g[0]][f]; return "<div>" + g[1] + '</div><div class="n">' + t1(x.pw) + '</div><div class="n">' + rk(x.rank, x.tie) + "</div>"; }).join("") + "</div>";
      // straight to the breakdown, by position or by lineup slot, in Pts/Wk (no season-total rows; Total Pts above stays: it is the playoff tiebreak)
      h += [["pos", "By position"], ["slot", "By lineup slot"]].map(function (o) { return '<button class="lgtg lggo" data-act="lgbrk" data-fid="' + esc(f) + '" data-v="' + o[0] + '"><span>' + o[1] + '</span><span class="lgchev" aria-hidden="true"></span></button>'; }).join("");
    } else h += '<div class="ex">' + esc(C && C.why || "Not available.") + "</div>";
    if (!(C && C.absent)) h += "</div>";
    h += '<div class="card"><h2>Weekly scoring</h2><div class="lgcounts"><div><b>' + L.topWeeks + "</b><span>Top-score weeks</span></div><div><b>" + L.top3 + "</b><span>Top 3</span></div><div><b>" + L.bottom3 + "</b><span>Bottom 3</span></div></div>";
    h += tog(S, "twk", "Weekly points");
    if (on(S, "twk")) {
      var max = 0, rowsH = "";
      for (var w = 1; w <= M.through; w++) { var x = M.weeks[w].rows.filter(function (y) { return y.franchise_id === f; })[0]; max = Math.max(max, x ? x.score : 0, M.leagueAvg[w] || 0); }
      for (var w2 = 1; w2 <= M.through; w2++) {
        var y = M.weeks[w2].rows.filter(function (z) { return z.franchise_id === f; })[0]; if (!y) continue;
        var pct = max ? Math.max(1, Math.min(20, Math.round(y.score / max * 20))) : 1;
        rowsH += '<div class="lgbar"><span class="lgbw">Wk ' + w2 + '</span><i class="lgb w' + pct + '"></i><span class="lgbv">' + t1(y.score) + ' <span class="mu">avg ' + t1(M.leagueAvg[w2]) + " · #" + y.rank + "</span></span></div>";
      }
      h += '<div class="lgxb">' + rowsH + '<div class="lgkv mt6"><div>Average weekly rank</div><div class="n">' + t2(L.avgRank) + '</div><div class="n"></div><div>Best week</div><div class="n">' + t1(L.highScore.score) + '</div><div class="n">Wk ' + L.highScore.week + '</div><div>Worst week</div><div class="n">' + t1(L.lowScore.score) + '</div><div class="n">Wk ' + L.lowScore.week + '</div></div><p class="lgn">Avg = the league’s average score that week. Best and worst are observed weeks, not a forecast.</p></div>';
    }
    h += "</div>";
    h += schedule(S, M, f);
    return sheet(M.names[f] || "Team", h);
  }

  // ---------- Points breakdown (sheet): By position | By lineup slot ----------
  var POSL = [["QB", "QB"], ["RB", "RB"], ["WR", "WR"], ["TE", "TE"], ["DL", "DL"], ["LB", "LB"], ["DB", "DB"], ["PK", "K"], ["PN", "P"]];
  function playerName(S, id) {
    var p = S.intel && S.intel.players && S.intel.players.state === "ok" ? S.intel.players.data.byId[id] : null;
    if (!p || !p.name) return "Player " + id;
    var i = p.name.indexOf(", "); return i > 0 ? p.name.slice(i + 2) + " " + p.name.slice(0, i) : p.name;
  }
  function brkSheet(S) {
    var M = S.lgd && S.lgd.model, f = S.lg.team, C = M && M.contrib;
    if (!M || M.state !== "ok" || !M.byFid[f] || !C || (C.state !== "ok" && C.state !== "partial")) return sheet("Points breakdown", '<div class="ex">' + esc(C && C.why || "Not available.") + "</div>");
    var byPos = (S.lg.brk || "pos") === "pos";
    var groups = byPos ? POSL.map(function (p) { return { k: p[0], label: p[1], aria: p[1], tbl: C.byPos[p[0]], pick: function (a) { return a.list.filter(function (s) { return s.pos === p[0]; }).map(function (s) { return { slot: "", s: s }; }); } }; })
      : ST.SLOT_GROUPS.map(function (g) { return { k: g[0], label: g[2], aria: g[1].length > 1 ? g[2].replace(" ×2", "") + ", two slots combined" : g[2], tbl: C.bySlot[g[0]], pick: function (a) { return g[1].filter(function (s) { return a.slots[s]; }).map(function (s) { return { slot: s.replace(/[12]$/, ""), s: a.slots[s] }; }); } }; });
    var h = '<div class="ex">' + esc(M.names[f]) + "</div>";
    h += '<div class="seg" role="group" aria-label="Breakdown"><button data-act="lgbv" data-v="pos" aria-pressed="' + byPos + '">By position</button><button data-act="lgbv" data-v="slot" aria-pressed="' + !byPos + '">By lineup slot</button></div>';
    h += '<div class="lgscope">Pts/Wk · Regular season · Weeks 1–' + M.through + " · starters only, points credited to this team</div>";
    h += '<p class="lgn">Tap a ' + (byPos ? "position" : "slot") + " for its points each week; tap a week for the players.</p>";
    h += '<div class="lgbrow h"><span>' + (byPos ? "Position" : "Slot") + '</span><span class="n">Pts/Wk</span><span class="n">Rank</span><span></span></div>';
    groups.forEach(function (g) {
      var x = g.tbl[f], k = "b:" + (byPos ? "p" : "s") + ":" + g.k, o = on(S, k);
      // the whole row is the button; a chevron shows its state; the accessible name says what the figures are (combined slots say so)
      h += '<button class="lgbrow" data-act="lgt" data-v="' + esc(k) + '" aria-expanded="' + o + '" aria-label="' + esc(g.aria + ": " + t1(x.pw) + " points per week, league rank " + rk(x.rank, x.tie) + ". Weeks and players") + '"><span>' + esc(g.label) + '</span><span class="n">' + t1(x.pw) + '</span><span class="n">' + rk(x.rank, x.tie) + '</span><span class="lgchev" aria-hidden="true"></span></button>';
      if (!o) return;
      h += '<div class="lgxb">';
      for (var w = 1; w <= M.through; w++) {
        var a = C.audit[f] && C.audit[f][w]; if (!a) continue;
        // MAT-1: a week that does not reconcile (or cannot be allocated) contributes nothing shown: no sum, no players' points
        if (!a.reconciles || a.status !== "ok") { h += '<div class="lgpl"><b>Week ' + w + "</b><span>Not counted: " + esc(!a.reconciles ? "the starters’ points don’t add up to the official score" : a.why) + "</span></div>"; continue; }
        var ps = g.pick(a), sum = 0, miss = false; ps.forEach(function (p) { if (p.s.score == null) miss = true; else sum += p.s.score; });
        var wk = k + ":" + w, wo = on(S, wk);
        h += tog(S, wk, "Week " + w + " · " + t1(sum) + " pts", "sm");
        if (wo) {
          // the slot is named only when it differs from the position (SFX, OFX, DFX), never "RB · RB"
          h += ps.map(function (p) { return '<div class="lgpl"><b>' + esc(playerName(S, p.s.id)) + "</b><span>" + (p.slot && p.slot !== posLabel(p.s.pos) ? esc(p.slot) + " · " : "") + esc(posLabel(p.s.pos)) + " · " + (p.s.score == null ? "—" : t1(p.s.score)) + "</span></div>"; }).join("") || '<div class="lgpl"><span>No starter here this week.</span></div>';
          if (miss) h += '<p class="lgn">— MFL lists this player as a starter with no score; nothing is added to the total. It isn’t a recorded zero.</p>';
        }
      }
      h += "</div>";
    });
    h += '<p class="lgn">' + (byPos ? "By the player’s position." : "Slots are estimated from each week’s scores. A ×2 row is two slots together.") + " Don’t add the position and slot views together. Rank: 1–12 in the league, T = shared.</p>";
    return sheet("Points breakdown", h);
  }

  function sheet(title, inner) {
    // lgsh: the sheet's sections never shrink (a flex column with a height limit squeezed the By position | By lineup slot switch to nothing)
    return '<div class="layer"><div class="scrim" data-act="close"></div><div class="sheet full lgsh" role="dialog" aria-modal="true" aria-label="' + esc(title) + '" tabindex="-1"><div class="grab"></div><div class="top"><h3>' + esc(title) + '</h3><button class="btn" data-act="close">Close</button></div>' + inner + "</div></div>";
  }

  // ---------- Help ----------
  function help(S) {
    var M = S.lgd && S.lgd.model, C = M && M.contrib, fc = M && M.forecast;
    function h(t, x) { return "<h4>" + esc(t) + "</h4><p>" + x + "</p>"; }
    // Keith 2026-11-29 ("unnecessary verbiage"): each entry says what the owner sees, in a sentence or two; no system or approval history
    var rec0 = S.recorded ? h("Data", "As of " + esc(S.recorded.label) + (M && M.through ? ", through Week " + M.through : "") + ".") : "";
    return rec0 +
      h("Seed", "Where a team stands if the season ended today. A green tag is clinched; a red one is out of the playoffs; an outlined tag is the current position.") +
      h("Seeding order", "Seeds 1–2 (byes): the two division winners with the best All-Play %. Wild cards: the best other teams by All-Play %, then Points For, then head-to-head. Seeds 3–6: the other division winners and the wild cards, by All-Play %, then Points For. Tap the line under a team to see what separated it.") +
      h("Seeds not shown", "“—” means teams are still tied on every settled tiebreak for that spot. Records and clinches still show.") +
      h("Division order", "Win %, division win %, head-to-head, Points For, then All-Play %. When three or more teams are tied on win % and division win %, the division lead shows as unsettled.") +
      (fc && fc.absent ? "" : h("Playoff %", "Share of " + (fc && fc.runs ? Number(fc.runs).toLocaleString("en-US") : "the") + " simulated seasons that reach the playoffs. 100% and 0% only when clinched or eliminated.") +
      h("Open ties in the forecast", "When a simulated season ends in a tie the rules don’t settle, each tied team gets an equal chance.")) +
      h("Total Pts, Pts/Wk", "Points in completed regular-season weeks. Each week counts once.") +
      h("Top / Top 3 / Bot 3, Avg rk", "Weeks with the top score, a top-3 or a bottom-3 score. Avg rk is the average weekly rank (1 = highest).") +
      h("All-Play and H2H", "All-Play: each week’s score against every other team (11 results). H2H: that week’s scheduled games.") +
      (C && C.absent ? "" : h("Offense, IDP, Kicking & Punting", "Points from each team’s starters, by position, per week. The three add up to Pts/Wk. Tap › for each position’s players.")) +
      (C && C.absent ? "" : h("By lineup slot", "MFL doesn’t say which slot each starter filled, so slots are estimated from each week’s scores. A ×2 row is two slots together.")) +
      h("Bye line and Playoff line", "The Bye line is after seed 2; the Playoff line after seed 6. Your team is highlighted.") +
      h("—", "MFL lists him as a starter with no score. A real 0.0 shows as 0.0.") +
      (C && C.absent ? "" : h("Positions", "Each player’s position from a fixed list, so past weeks don’t change.")) +
      (C && C.problems && C.problems.length ? h("Contributions not shown", "A week’s starters’ points don’t add up to the team score, so contributions aren’t shown. Team scores are unaffected.<br>" + C.problems.map(function (p) { return "Week " + p.w + ", " + esc(M.names[p.fid] || p.fid); }).join("<br>")) : "") +
      h("Best / worst week", "Observed scores, not a forecast of a ceiling or floor.") + h("T", "Shared rank.");
  }
  // Standings' one information control (ⓘ in the heading) opens Help; About this preview stays one tap away inside it
  function helpSheet(S) { return sheet("Help", '<div class="helpb">' + help(S) + '</div><button class="btn blk" data-act="about">Settings</button>'); }

  // ---------- Tale of the Tape (Keith 2026-12-08: "Similar to 1.0? Click on matchup") ----------
  // The numbers are the shared calculator's (standings_race.js matchupTape and ownerSeries, the same 1.0 uses); this only draws them.
  // It says which team has been stronger in each line and never picks a winner. extra: [kind, week, side, roundLabel, result, scores]
  function tapeButton(M, cls, a, b, extra, inner) {
    var v = [a, b].concat(extra).map(function (x) { return String(x == null ? "" : x).replace(/\|/g, "/"); }).join("|"), label = (M.names[a] || a) + " vs " + (M.names[b] || b) + ". Open the Tale of the Tape";
    return '<button class="' + cls + ' lgpgb" data-act="lgtape" data-v="' + esc(v) + '" aria-label="' + esc(label) + '">' + inner + '<div class="tapego">Tale of the Tape ›</div></button>';
  }
  function ord(n) { if (n == null) return "—"; var s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  function p1(v) { return v == null || !isFinite(Number(v)) ? "—" : Number(v).toFixed(1); }
  function trow(label, a, b, edge, note) {
    function cell(h, side) { var on = edge === side; return '<td class="tv' + (on ? " edge" : "") + '">' + (on ? '<span class="te" role="img" aria-label="edge">▲</span> ' : "") + h + "</td>"; }
    return "<tr>" + cell(a, "a") + '<th scope="row">' + esc(label) + (note ? "<small>" + esc(note) + "</small>" : "") + "</th>" + cell(b, "b") + "</tr>";
  }
  function vr(value, rank, tail) { return "<b>" + value + '</b> <span class="tprk">' + ord(rank) + (tail || "") + "</span>"; }
  function wonBy(g, aN, bN) {
    if (g.result === "T") return "tie, " + p1(g.aScore) + "–" + p1(g.bScore);
    var a = g.result === "W";
    return (a ? aN : bN) + " won, " + p1(a ? g.aScore : g.bScore) + "–" + p1(a ? g.bScore : g.aScore);
  }
  function seriesBlock(M, s, aN, bN, aOwner, bOwner) {
    var h = '<div class="tser"><h4>H2H history' + (aOwner && bOwner ? " · " + esc(aOwner) + " vs " + esc(bOwner) : "") + "</h4>";
    if (!s || s.status !== "ok") return h + '<div class="mu">History unavailable.</div></div>';
    if (!s.games.length) return h + '<div class="mu">No recorded games between these two owners.</div></div>';
    var tog = s.seasonsTogether || [], span = tog.length ? tog[0] + (tog.length > 1 ? "–" + tog[tog.length - 1] : "") : "";
    var pairing = s.pairingSeasons || [], none = tog.filter(function (y) { return pairing.indexOf(y) < 0; });
    h += "<div>Regular season <b>" + rec(s.regular) + "</b> · Playoffs <b>" + rec(s.playoff) + '</b> <span class="tprk">(' + aN + " first)</span></div>" +
      '<p class="lgn">Seasons both were owner of record: ' + esc(span) + "." + (none.length ? " MFL kept no game-by-game schedule for " + esc(none.join(", ")) + ", so those seasons count playoff games only." : "") + " A team’s earlier owners’ games are not included.</p>" +
      "<ul>" + s.games.slice().reverse().slice(0, 12).map(function (g) { return "<li>" + esc(g.season) + (g.isPlayoff ? " playoffs wk " : " wk ") + esc(g.week) + ": " + wonBy(g, aN, bN) + "</li>"; }).join("") + "</ul>" +
      (s.games.length > 12 ? '<p class="lgn">Latest 12 of ' + s.games.length + " games.</p>" : "");
    return h + "</div>";
  }
  function tapeSheet(S) {
    var M = S.lgd && S.lgd.model, q = S.lg && S.lg.tape, title = "Tale of the Tape";
    if (!M || M.state !== "ok" || !q || !M.byFid[q.a] || !M.byFid[q.b] || !M.Rm || !M.Rm.matchupTape) return sheet(title, '<div class="ex">This matchup can’t be compared from the standings that loaded.</div>');
    var through = q.kind !== "projected" && q.week ? q.week - 1 : null;   // a played or set game: the teams as they stood before it
    var oiRead = S.lgd.oi, oiMap = oiRead && oiRead.state === "ok" ? oiRead.data : null;
    var t = M.Rm.matchupTape(M.payload, q.a, q.b, { offenseIdp: oiMap, throughWeek: through });
    var scores = q.scores ? '<button class="btn blk" data-act="lgtapesc" data-v="' + esc(q.week + "|" + q.a + "|" + q.b) + '">Open scores ›</button>' : "";
    if (!t || t.status !== "ok") return sheet(title, '<div class="card warnc" role="alert">' + (t && t.status === "preseason" ? "No games played yet." : "The weekly results couldn’t be verified, so nothing is compared.") + "</div>" + scores);
    var a = t.a, b = t.b, e = t.edges || {}, aN = esc(a.name), bN = esc(b.name);
    var ownerA = M.byFid[q.a].owner_name || "", ownerB = M.byFid[q.b].owner_name || "";
    var seed = function (f) { var s = M.byFid[f].playoff_seed; return s == null || (M.withheld && M.withheld.fids[f]) ? "" : q.side === "2" && s > 6 ? "H" + (s - 6) : "Seed " + s; };
    var when = q.kind === "projected" ? "Projected matchup, if the season ended today" : (q.kind === "final" ? "Final" + (q.result ? ": " + q.result : "") : "Scheduled") + (through ? " · numbers from before the game (through Week " + through + ")" : "");
    function team(side, f, owner) {
      return '<div class="tteam"><span class="mu">' + esc(seed(f)) + '</span><button class="lgtn" data-act="lgteam" data-fid="' + esc(f) + '">' + esc(side.name) + "</button><span>" + esc(owner) + '</span><span class="mu">H2H ' + rec(side.record) + '</span><span class="mu">All-Play ' + rec(side.ap) + "</span></div>";
    }
    var met = (t.meetings || []).length ? "This season: " + t.meetings.map(function (g) { return (g.isPlayoff ? "Playoff week " : "Week ") + g.week + ", " + wonBy(g, aN, bN); }).join(" · ") : "They haven’t played each other this season.";
    var head = '<div class="card tapehd"><div class="tkind">' + esc((q.round ? q.round + " · " : "") + when) + '</div><div class="tteams">' + team(a, q.a, ownerA) + '<div class="mu">vs</div>' + team(b, q.b, ownerB) + "</div><div>" + met + "</div></div>";
    function card(name, rows, foot) { return '<div class="card"><h2>' + name + '</h2><table class="tape"><tbody>' + rows + "</tbody></table>" + (foot ? '<p class="lgn">' + foot + "</p>" : "") + "</div>"; }
    var Q = t.quickEdges || { a: 0, b: 0, even: 0 }, last = (t.weeks && t.weeks.last3) || [], l3 = last.length ? "Weeks " + last[0] + "–" + last[last.length - 1] : "";
    var quick = '<div class="card"><h2>Quick edge</h2><div>' + aN + " " + Q.a + ", " + bN + " " + Q.b + (Q.even ? ", even " + Q.even : "") + ' (of 5). What has happened so far, not a prediction.</div><table class="tape"><tbody>' +
      trow("Season average", vr(p1(a.avg.value), a.avg.rank), vr(p1(b.avg.value), b.avg.rank), e.avg, "regular season, per week") +
      trow("Last 3 average", vr(p1(a.last3.avg), a.last3.rank), vr(p1(b.last3.avg), b.last3.rank), e.last3, l3) +
      trow("Last 3 All-Play", "<b>" + rec(a.last3.ap) + "</b>", "<b>" + rec(b.last3.ap) + "</b>", e.last3ap) +
      trow("All-Play wins a week", vr(p1(a.apPerWeek.value), a.apPerWeek.rank), vr(p1(b.apPerWeek.value), b.apPerWeek.rank), e.apPerWeek, "of 11") +
      trow("Consistency", "<b>" + ord(a.consistency.rank) + '</b> <span class="tprk">±' + p1(a.consistency.spread) + "</span>", "<b>" + ord(b.consistency.rank) + '</b> <span class="tprk">±' + p1(b.consistency.spread) + "</span>", e.consistency, "1st = steadiest") +
      '</tbody></table><p class="lgn">Ranks are among all 12 teams. The full season has predicted the rest of a season better than the last 3 weeks.</p></div>';
    var wk = function (w) { return w ? ' <span class="tprk">Wk ' + w + "</span>" : ""; };
    function cr(label, k) { var x = a.ceiling[k], y = b.ceiling[k]; return trow(label, vr(p1(x.value), x.rank) + wk(x.week), vr(p1(y.value), y.rank) + wk(y.week), e[k]); }
    var ceil = card("Ceiling / Typical / Floor", cr("Highest week", "high") + cr("Top 3 average", "top3") + cr("Median week", "median") + cr("Bottom 3 average", "bottom3") + cr("Lowest week", "low"), "Regular-season weekly scores.");
    var oi = a.offense && b.offense
      ? trow("Offense a week", vr(p1(a.offense.perWeek), a.offense.rank), vr(p1(b.offense.perWeek), b.offense.rank), e.offense, "offensive players") + trow("IDP a week", vr(p1(a.idp.perWeek), a.idp.rank), vr(p1(b.idp.perWeek), b.idp.rank), e.idp, "defensive players")
      : '<tr><td colspan="3" class="mu">Offense / IDP points: ' + (!oiRead || oiRead.state === "loading" ? "Loading…" : t.offenseIdpStatus === "mismatch" ? "MFL’s offense / IDP totals don’t add up to the weekly scores, so they aren’t shown." : "Not available right now.") + "</td></tr>";
    var series = null;
    var H = U_H2H();
    if (H) {
      var cur = Number(M.season) > Number(H.through_season) ? { season: Number(M.season), games: t.meetings.map(function (g) { return { week: g.week, isPlayoff: g.isPlayoff, aScore: g.aScore, bScore: g.bScore }; }) } : null;
      series = M.Rm.ownerSeries(H, ownerA, ownerB, { current: cur });
    }
    var full = '<div class="card"><h2>Full comparison</h2><table class="tape"><tbody>' + oi +
      trow("Points faced a game", "<b>" + p1(a.faced.perGame) + '</b> <span class="tprk">' + ord(a.faced.rank) + " most</span>", "<b>" + p1(b.faced.perGame) + '</b> <span class="tprk">' + ord(b.faced.rank) + " most</span>", null, "schedule, not skill") +
      "</tbody></table>" + seriesBlock(M, series, aN, bN, ownerA, ownerB) + "</div>";
    return sheet(title, head + scores + quick + ceil + full);
  }
  function U_H2H() { var r = typeof self !== "undefined" ? self : globalThis; return (r.UPS2027 && r.UPS2027.h2hHistory) || null; }

  return { tapeSheet: tapeSheet, tabs: tabs, body: body, asOf: asOf, teamSheet: teamSheet, brkSheet: brkSheet, helpSheet: helpSheet, t1: t1, t2: t2 };
});
