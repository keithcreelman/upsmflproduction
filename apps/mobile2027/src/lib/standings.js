/* UPS 2027 Standings (R16). TEST TARGET ONLY. Keith 2026-11-28: League gets Standings beside Scores and Trades: the league table (record, All-Play,
   Points For and Against, the latest week), the playoff picture, and a team's schedule on tap.
   Every seed, status, games-back figure and tiebreak reason comes from the worker's /api/standings (it applies canon §F.1 and §F.2) and from
   site/shared/standings_race.js (window.UPS_STANDINGS_RACE), the ONE race calculator the current phone app and the desktop standings already use.
   This file only draws; it has no network code. No draft pick is ever shown from standings (Keith 2026-11-20: pick slots come only from MFL's
   draft results). While the test league has no results, the screen shows the labeled sample in lib/standings_sample.js (Keith 2026-11-28 "Yes"). */
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(req ? require("./format.js") : root.UPS2027.format);
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.standings = api; }
})(typeof self !== "undefined" ? self : this, function (F) {
  "use strict";
  var esc = F.esc;
  function RACE() { var g = typeof self !== "undefined" ? self : this; return (g && g.UPS_STANDINGS_RACE) || null; }
  function SAMPLE() { var g = typeof self !== "undefined" ? self : this; return (g && g.UPS2027 && g.UPS2027.standingsSample) || null; }
  function pad4(x) { var s = String(x == null ? "" : x).replace(/\D/g, ""); return s ? ("0000" + s).slice(-4) : ""; }
  function arr(x) { return x == null ? [] : Array.isArray(x) ? x : [x]; }
  function f1(n) { return (Math.round((Number(n) || 0) * 10) / 10).toFixed(1); }
  function pct3(v) { if (v == null || !isFinite(Number(v))) return "—"; var s = Number(v).toFixed(3); return s.charAt(0) === "0" ? s.slice(1) : s; }
  function rec(r) { return r ? (r.w || 0) + "-" + (r.l || 0) + (r.t ? "-" + r.t : "") : "—"; }
  function btn(a, cls, attrs, label) { return '<button class="' + cls + '" data-act="' + a + '"' + attrs + ">" + label + "</button>"; }
  function ord(n) { var s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }

  // sub: table | playoffs; fid: the team whose sheet is open
  function fresh() { return { live: { state: "idle" }, sched: { state: "idle" }, sub: "table", fid: "", how: false }; }

  // ---- which payload: the test league's own, once it has a scored game; until then the labeled sample ----
  function played(p) { return !!p && Array.isArray(p.rows) && p.rows.length > 0 && arr(p.weekly).some(function (g) { return Math.abs(Number(g && g.ts) || 0) > 0.001; }); }
  function source(S) {
    var L = S.sd && S.sd.live, live = L && L.state === "ok" ? L.data : null;
    if (live && played(live)) return { kind: "live", p: live, sched: S.sd.sched.state === "ok" ? S.sd.sched.data : {}, through: (live.regular_season && live.regular_season.through_week) || null };
    var smp = SAMPLE();
    // only after the test league answered with no scored game: a failed read says so (Try again), it never falls back to the sample
    if (smp && smp.standings && live) return { kind: "sample", p: smp.standings, sched: smp.schedule || {}, through: smp.through, label: smp.label };
    return null;
  }
  // MFL's schedule export → { week: [[a, b], ...] } for the weeks not yet in the standings.
  function parseSched(j, through) {
    var out = {}, ws = j && j.schedule ? arr(j.schedule.weeklySchedule) : [];
    ws.forEach(function (w) {
      var wk = Number(w && w.week); if (!wk || (through && wk <= through)) return;
      var games = arr(w.matchup).map(function (m) { var fs = arr(m && m.franchise); return fs.length === 2 ? [pad4(fs[0].id), pad4(fs[1].id)] : null; }).filter(Boolean);
      if (games.length) out[String(wk)] = games;
    });
    return out;
  }

  // ---- the numbers, all from the payload and the shared race calculator ----
  function view(S) {
    var src = source(S), R = RACE(); if (!src || !R) return null;
    var p = src.p, rows = arr(p.rows), race = null;
    try { race = R.race(p); } catch (e) { race = null; }
    var by = {}; rows.forEach(function (r) { by[pad4(r.franchise_id)] = r; });
    var final = p.standings_basis === "recorded_final_standings" || !!p.season_complete || !!(p.regular_season && p.regular_season.complete);
    return { src: src, p: p, rows: rows, by: by, race: race, R: R, final: final, me: myFid(S) };
  }
  function myFid(S) { return S.me && S.me.signedIn && S.me.fid ? pad4(S.me.fid) : pad4(S.teamId); }
  function nm(r) { return (r && r.franchise_name) || "Team " + (r && r.franchise_id); }
  function reg(r) { return (r && r.regular_season) || null; }
  function recOf(r) { var g = reg(r); return g ? g.record : { w: r.h2h_w, l: r.h2h_l, t: r.h2h_t }; }
  function apOf(r) { var g = reg(r); return g ? g.all_play : { w: r.allplay_w, l: r.allplay_l, t: r.allplay_t, pct: r.allplay_pct }; }
  function pfOf(r) { var g = reg(r); return g ? g.points_for : r.pf_total; }
  // Back: the worker's ap_back, All-Play wins behind the last wild card (never a division winner). A negative figure can't come from the ladder.
  function back(r) { var v = r ? r.ap_back : null; return v == null || !isFinite(Number(v)) || Number(v) < 0 ? null : Number(v); }
  // Form: the record over the team's last n regular-season weeks (UPS plays two or three games a week, so half the league splits a week and a
  // game-by-game streak has no order inside a week). n = 1 is the table's Last column; the team sheet shows the last three weeks.
  function form(V, fid, n) {
    var log = V.race && V.race.byFranchise[fid] ? V.race.byFranchise[fid].gameLog || [] : [];
    log = log.filter(function (g) { return !g.is_playoff; });
    var wks = []; log.forEach(function (g) { if (wks.indexOf(g.week) < 0) wks.push(g.week); });
    wks = wks.sort(function (a, b) { return a - b; }).slice(-n);
    if (!wks.length) return null;
    var r = { w: 0, l: 0, t: 0, from: wks[0], to: wks[wks.length - 1] };
    log.forEach(function (g) { if (wks.indexOf(g.week) >= 0) { if (g.result === "W") r.w++; else if (g.result === "L") r.l++; else if (g.result === "T") r.t++; } });
    return r;
  }
  function formCls(r) { return !r ? "" : r.w && !r.l ? "ok" : r.l && !r.w ? "cr" : ""; }
  function status(V, r) { return V.R.statusForRow(r); }   // BYE | DIV | WC | null
  var ST_WORD = { BYE: "Bye", DIV: "Division winner", WC: "Wild card" };
  function chip(st, proj) { return st ? '<span class="sdst ' + st.toLowerCase() + '" title="' + esc(ST_WORD[st] + (proj ? ", if the season ended today" : "")) + '">' + st + "</span>" : ""; }
  // The worker's order is the seed order: 1-6, then the Hawk Tuah Bowl seeds H1-H6 (7th-12th), as the current phone app reads it.
  function seedCell(r, i) { return r.playoff_seed != null ? String(r.playoff_seed) : i >= 6 && i < 12 ? "H" + (i - 5) : "—"; }

  // ---- League › Standings ----
  function seg(S) {
    var cur = S.sd.sub;
    return '<div class="seg sdseg" role="group" aria-label="Standings view">' + [["table", "Table"], ["playoffs", "Playoff picture"]].map(function (t) {
      return btn("sdsub", "", ' data-v="' + t[0] + '" aria-pressed="' + (cur === t[0]) + '"', t[1]);
    }).join("") + "</div>";
  }
  function sampleNote(V) {
    if (V.src.kind !== "sample") return "";
    return '<div class="card sdsample" role="note"><b>Sample: real UPS standings, ' + esc(V.src.label) + "</b><div class=\"ex\">Through Week " + esc(String(V.src.through)) +
      ". The test league has no results yet, so this saved copy stands in. It never updates.</div></div>";
  }
  function table(S, V) {
    var proj = !V.final, rows = V.rows.map(function (r, i) {
      var fid = pad4(r.franchise_id), st = status(V, r), g = reg(r), b = back(r), lw = form(V, fid, 1), you = fid === V.me;
      // Avg: points for and against per game (a team's weekly score counts in each of its games, so its PF per week is also its PF per game)
      var sub = (g ? "Avg " + Math.round(g.pf_per_week) + "–" + Math.round(g.pa_per_game) : "PA " + Math.round(Number(r.pa) || 0)) + (b != null && r.playoff_seed == null ? " · " + b + " back" : "");
      var row = btn("sdteam", "sdrow" + (you ? " you" : "") + (r.playoff_seed == null ? " hk" : ""), ' data-v="' + esc(fid) + '" aria-label="' + esc(nm(r) + ", seed " + seedCell(r, i) + ", schedule") + '"',
        '<span class="sdseed">' + esc(seedCell(r, i)) + '</span><span class="sdnm"><span class="sdn">' + esc(nm(r)) + "</span>" + '<small class="mu">' + chip(st, proj) + esc(sub) + "</small></span>" +
        '<span class="sdc">' + esc(rec(recOf(r))) + '</span><span class="sdc">' + pct3(apOf(r).pct) + '</span><span class="sdc">' + esc(String(Math.round(Number(pfOf(r)) || 0))) + '</span><span class="sdc ' + formCls(lw) + '">' + esc(lw ? rec(lw) : "—") + "</span>");
      var line = Number(r.playoff_seed) === 2 ? '<div class="sdline">First-round byes above</div>' : Number(r.playoff_seed) === 6 ? '<div class="sdline hk">Playoff line · below play the Hawk Tuah Bowl</div>' : "";
      return row + line;
    }).join("");
    var head = '<div class="sdhead" aria-hidden="true"><span class="sdseed">#</span><span class="sdnm">Team</span><span class="sdc">H2H</span><span class="sdc">AP%</span><span class="sdc">PF</span><span class="sdc">Last</span></div>';
    return '<div class="card sdcard"><h2>' + (V.final ? "Final seeds" : "Seeds if the season ended today") + "</h2>" + head + rows + facts(V) + "</div>" +
      '<div class="ex sdkey">H2H: record in scheduled games. AP%: share of the other 11 teams outscored each week. PF: Points For. Avg: points for and against per game. Last: record in the latest week' + (V.src.through ? " (Week " + esc(String(V.src.through)) + ")" : "") + '. Tap a team for its schedule.</div>' +
      btn("sdhow", "btn blk", "", S.sd.how ? "Hide how seeding works" : "How seeding works") + (S.sd.how ? how() : "");
  }
  function facts(V) {
    var rs = V.p.regular_season || {}, out = rs.next_out ? V.by[pad4(rs.next_out)] : null, b = back(out), bits = [];
    var seeded = V.rows.filter(function (r) { return r.playoff_seed != null; });
    if (seeded.length < 6) return "";
    if (out && !V.final) bits.push("<b>Next out:</b> " + esc(nm(out)) + (b != null ? ", " + b + " All-Play win" + (b === 1 ? "" : "s") + " back" : ""));
    return bits.length ? '<div class="ex sdfacts">' + bits.join(" · ") + "</div>" : "";
  }
  // The rule in the current phone app's words (site/m/views/league.js howSeedingHtml; canon §F.1 and §F.2). The draft-order line is left out on purpose.
  function how() {
    return '<div class="card"><ol class="sdhow">' +
      "<li>The four division winners make the playoffs. A division is won on H2H record, then division record, then the H2H games between the tied teams (MFL’s order).</li>" +
      "<li>The two best division winners are seeds 1 and 2 and get a first-round bye.</li>" +
      "<li>Seeds 3–6 are the other two division winners and the two best other teams (wild cards), in ladder order.</li>" +
      "<li>Ladder: All-Play %, then H2H record, then Points For, then the H2H games between the tied teams. Only regular-season weeks count.</li>" +
      "<li>The other six teams play the Hawk Tuah Bowl, seeded H1–H6 in standings order. H1 and H2 get a first-round bye.</li>" +
      '</ol><div class="mu sm">League rule §F.1</div></div>';
  }

  // ---- the playoff picture: the shared chalk bracket (the higher seed wins every projected game) ----
  function seeds12(V) { return V.rows.slice(0, 12).map(function (r, i) { return { seed: r.playoff_seed != null ? Number(r.playoff_seed) : i + 1, franchise_id: pad4(r.franchise_id), franchise_name: nm(r) }; }); }
  function who(e) { return e ? '<span class="sdps">' + (e.seed > 6 ? "H" + (e.seed - 6) : e.seed) + "</span>" + esc(e.franchise_name) : '<span class="mu">To be set</span>'; }
  function game(g, you) {
    var mine = g && ((g.a && g.a.franchise_id === you) || (g.b && g.b.franchise_id === you));
    return '<div class="sdg' + (mine ? " you" : "") + '"><span class="in">' + who(g && g.a) + '</span><span class="in">' + who(g && g.b) + "</span></div>";
  }
  function side(title, s, byes, weeks, you, hk) {
    var w = weeks || [15, 16, 17];
    return '<div class="card sdside' + (hk ? " hk" : "") + '"><h2>' + esc(title) + "</h2>" +
      '<div class="ex"><b>Byes:</b> ' + byes.map(function (e) { return '<span class="sdby">' + who(e) + "</span>"; }).join(" · ") + "</div>" +
      '<div class="sdrd">Round 1 · Week ' + w[0] + "</div>" + s.r1.map(function (g) { return game(g, you); }).join("") +
      '<div class="sdrd">Round 2 · Week ' + w[1] + '</div><div class="ex">The ' + (hk ? "H1" : "1") + " seed plays the lowest seed left; the " + (hk ? "H2" : "2") + " seed plays the other winner.</div>" +
      '<div class="sdrd">' + (hk ? "Hawk Tuah Bowl" : "Championship") + " · Week " + w[2] + '</div><div class="ex">Round 2 winners.</div></div>';
  }
  function playoffs(S, V) {
    var B = V.R.projectChalkBracket(seeds12(V));
    if (!B || B.status !== "ok") return '<div class="card"><b>Playoff picture unavailable.</b><div class="ex">The seeds couldn’t be read.</div></div>';
    var sd = seeds12(V), you = V.me, pw = arr(V.p.meta && V.p.meta.playoff_weeks).length === 3 ? V.p.meta.playoff_weeks : null;
    var weeks = pw || [15, 16, 17];
    var lead = V.final ? "Final seeds." : "If the season ended today: the games the seeds would set. Nothing is decided until it’s played.";
    return '<div class="ex sdlead">' + esc(lead) + "</div>" +
      side("UPS Playoffs", B.champ, [sd[0], sd[1]], weeks, you, false) + clinch(V) +
      side("Hawk Tuah Bowl", B.hawk, [sd[6], sd[7]], weeks, you, true);
  }
  // Magic numbers, only where the shared calculator could compute them (the wild-card race; a division race needs the full schedule).
  function clinch(V) {
    if (V.final || !V.R.magicNumbers) return "";
    var m = null; try { m = V.R.magicNumbers(V.p); } catch (e) { m = null; }
    var wc = m && m.status === "ok" && m.wildCard && m.wildCard.status === "ok" ? m.wildCard : null;
    if (!wc || !wc.teams || !wc.teams.length) return "";
    var vs = V.by[pad4(wc.vs)];
    return '<div class="card"><h2>Wild-card magic numbers</h2>' + wc.teams.map(function (t) {
      var r = V.by[pad4(t.franchise_id)];
      return '<div class="sdmg"><span class="in">' + esc(nm(r)) + "</span><b>" + (t.clinched ? "Clinched" : esc(String(t.magic))) + "</b></div>";
    }).join("") + '<div class="ex">All-Play wins by the team, or All-Play losses by ' + esc(nm(vs)) + " (the first team out), that lock the spot. " + esc(String(m.apGamesLeft)) + " All-Play games are left for each team.</div></div>";
  }

  // ---- a team's sheet: where it stands and its schedule ----
  function teamSheet(S, V) {
    var fid = S.sd.fid, r = V.by[fid]; if (!r) return "";
    var i = V.rows.indexOf(r), st = status(V, r), b = V.race && V.race.byFranchise[fid], g = reg(r), ap = apOf(r);
    var why = b && b.whySeed && b.whySeed.text ? b.whySeed.text : "";
    var sub = (r.playoff_seed != null ? "Seed " + r.playoff_seed : seedCell(r, i) !== "—" ? "Hawk Tuah Bowl " + seedCell(r, i) : "") + (st ? " · " + ST_WORD[st] : "") + (st && !V.final ? " if the season ended today" : "");
    var stats = [["H2H", rec(recOf(r))], ["Division", rec(g ? g.division : { w: r.div_w, l: r.div_l })], ["All-Play", rec(ap) + " (" + pct3(ap.pct) + ")"],
      ["Points For", f1(pfOf(r)) + (g ? " · " + f1(g.pf_per_week) + "/wk" : "")], ["Points Against", f1(g ? g.pa_per_game : r.pa) + " a game"]];
    var f3 = form(V, fid, 3); if (f3) stats.push([f3.from === f3.to ? "Week " + f3.to : "Weeks " + f3.from + "–" + f3.to, rec(f3)]);
    if (back(r) != null && r.playoff_seed == null) stats.push(["Back", back(r) + " All-Play wins"]);
    var out = '<div class="ex">' + esc(sub) + "</div>" + (why ? '<div class="ex">' + esc(why) + "</div>" : "") +
      '<div class="sdstats">' + stats.map(function (x) { return '<div><small class="mu">' + esc(x[0]) + "</small><b>" + esc(x[1]) + "</b></div>"; }).join("") + "</div>" +
      division(V, r) + upcoming(V, fid) + playedWeeks(V, fid);
    return '<div class="layer"><div class="scrim" data-act="sdclose"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(nm(r)) + '" tabindex="-1"><div class="grab"></div><div class="top"><h3>' + esc(nm(r)) + "</h3></div>" +
      out + btn("sdclose", "btn blk", "", "Close") + "</div></div>";
  }
  function division(V, r) {
    var list = V.race && V.race.byFranchise[pad4(r.franchise_id)] ? V.race.byFranchise[pad4(r.franchise_id)].divisionRace : null;
    if (!list || !list.length) return "";
    return '<h2 class="sdh">' + esc(r.division_name || "Division") + "</h2>" + list.map(function (d) {
      var me = d.franchise_id === pad4(r.franchise_id);
      return '<div class="sdmg' + (me ? " me" : "") + '"><span class="in">' + esc(d.franchise_name) + (d.is_division_leader ? ' <span class="mu sm">leads</span>' : "") + "</span><b>" + esc(rec(d.overall)) + '</b><span class="mu sm sdgb">' + (d.games_back ? esc(String(d.games_back)) + " GB" : "—") + "</span></div>";
    }).join("");
  }
  function upcoming(V, fid) {
    var wks = Object.keys(V.src.sched || {}).map(Number).filter(function (w) { return !V.src.through || w > V.src.through; }).sort(function (a, b) { return a - b; });
    var items = wks.map(function (w) {
      var opp = V.src.sched[String(w)].filter(function (g) { return g.indexOf(fid) >= 0; }).map(function (g) { return g[0] === fid ? g[1] : g[0]; });
      return opp.length ? '<div class="sdwk"><b>Week ' + w + '</b><span class="in">' + opp.map(function (o) { return esc(nm(V.by[o])); }).join(" · ") + "</span></div>" : "";
    }).join("");
    return items ? '<h2 class="sdh">Still to play</h2>' + items : "";
  }
  function playedWeeks(V, fid) {
    var h = null; try { h = V.R.teamWeeklyHistory(V.p, fid); } catch (e) { h = null; }
    if (!h || h.status !== "ok" || !h.weeks || !h.weeks.length) return "";
    return '<h2 class="sdh">Played</h2>' + h.weeks.slice().reverse().map(function (w) {
      var games = (w.games || []).map(function (g) {
        return '<div class="sdgm"><span class="sdr ' + (g.result === "W" ? "ok" : g.result === "L" ? "cr" : "") + '">' + esc(g.result || "") + '</span><span class="in">' + esc(g.opp_name || nm(V.by[g.opp])) + "</span><b>" + f1(g.os) + "</b></div>";
      }).join("");
      var meta = w.unavailable ? "" : f1(w.score) + (w.rank ? " · " + ord(w.rank) + " of 12" : "") + (w.ap ? " · AP " + rec(w.ap) : "");
      return '<div class="sdpw"><div class="sdwk"><b>Week ' + w.week + (w.isPlayoff ? " · playoffs" : "") + '</b><span class="in mu">' + esc(meta) + "</span></div>" + games + "</div>";
    }).join("");
  }

  function body(S) {
    var L = S.sd.live, V = view(S);
    if (!V) {
      if (L.state === "loading" || L.state === "idle") return '<div class="card" aria-busy="true"><div class="ex">Loading the standings…</div></div>';
      return '<div class="card hl"><b>Couldn’t load the standings.</b><div class="ex">' + esc(L.why || "") + "</div>" + btn("sdretry", "btn blk", "", "Try again") + "</div>";
    }
    if (V.p.standings_basis === "unavailable") return sampleNote(V) + '<div class="card hl" role="alert"><b>Seeds unavailable.</b><div class="ex">The weekly results couldn’t be verified, so no team is ranked.</div></div>';
    return sampleNote(V) + seg(S) + (S.sd.sub === "playoffs" ? playoffs(S, V) : table(S, V));
  }
  function asOf(S) { var V = view(S); return V ? (V.final ? "Final" : "Through Week " + (V.src.through || "?")) + (V.src.kind === "sample" ? " · sample" : "") : ""; }
  function screen(S, h) { return h.scroller(h.header("League", esc(asOf(S))), body(S)); }
  function layer(S) { var V = S.sheet === "sdteam" && S.sd.fid ? view(S) : null; return V ? teamSheet(S, V) : ""; }

  return { fresh: fresh, parseSched: parseSched, played: played, source: source, view: view, form: form, screen: screen, body: body, layer: layer, asOf: asOf };
});
