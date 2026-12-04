/* UPS 2.0 Beta: MFL's playoff brackets, read as MFL keeps them (site review B-29, Keith 2026-12-04 "Yes").
   Canon §F.1.6: read MFL's bracket, never recompute it. MFL's export gives each bracket's games by week, each side as a seed, a team
   (franchise_id, once MFL knows it), its points, or a link ("winner_of_game" / "loser_of_game", in this bracket or another one).
   This module only reads that: it fills a side from its link when the linked game is decided, and decides a game only when its week is
   complete (more points wins; a tie goes to the higher seed, canon §F.1.5). One exception, and it is labeled on screen: before MFL fills
   Round 2 of a six-team bracket, the pairing shown is the league's re-seed rule (the top seed plays the lowest seed left; the other two
   meet; tests/fixtures/bracket_reseed_vectors.json, #1370), because MFL's Round 2 links are only placeholders until Round 1 is played.
   When MFL's own Round 2 differs from that rule, `reseedDiff` says so, so the commissioner can check it.
   Plain script (browser) and CommonJS (tests). Nothing here touches the network or storage. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.bracket = api; }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function arr(v) { return Array.isArray(v) ? v : v == null ? [] : [v]; }
  function str(v) { return v == null ? "" : String(v).trim(); }
  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : null; }
  function int(v) { var n = parseInt(v, 10); return isFinite(n) ? n : null; }
  function side(s) {
    s = s || {};
    return { seed: int(s.seed), fid: /^\d{4}$/.test(str(s.franchise_id)) ? str(s.franchise_id) : null, pts: num(s.points),
      win: str(s.winner_of_game) || null, lose: str(s.loser_of_game) || null, from: str(s.bracket) || null };
  }

  // list: MFL's TYPE=playoffBrackets answer; byId: { "<id>": its TYPE=playoffBracket answer }. -> [bracket] in MFL's order, or null when the
  // list can't be read. A bracket whose own answer is missing or unreadable is left out (`missing` names it).
  function parse(list, byId) {
    var L = list && list.playoffBrackets ? arr(list.playoffBrackets.playoffBracket) : null;
    if (!L || !L.length) return null;
    var out = [], missing = [];
    L.forEach(function (b) {
      var id = str(b && b.id), raw = byId && byId[id] && byId[id].playoffBracket;
      if (!id) return;
      if (!raw || !raw.playoffRound) { missing.push(id); return; }
      var rounds = arr(raw.playoffRound).map(function (r) {
        return { week: int(r && r.week), games: arr(r && r.playoffGame).map(function (g) { return { id: str(g && g.game_id), home: side(g && g.home), away: side(g && g.away) }; }) };
      }).filter(function (r) { return r.week > 0 && r.games.length; }).sort(function (a, b) { return a.week - b.week; });
      if (!rounds.length) { missing.push(id); return; }
      out.push({ id: id, name: str(b.name), title: str(b.bracketWinnerTitle), startWeek: int(b.startWeek), teams: int(b.teamsInvolved), rounds: rounds });
    });
    if (!out.length) return null;
    out.missing = missing;
    return out;
  }

  // the higher seed is the smaller number; null when either is unknown
  function better(a, b) { return a != null && b != null ? (a < b ? -1 : a > b ? 1 : 0) : null; }

  // brackets (from parse), done(week) -> true once every game of that week is final. -> { brackets: [view], reseedDiff: [{ bracket, mfl, rule }] }
  // A view game: { id, week, a, b, state: "final" | "played" | "set" | "open", winner: fid | null, tie: bool, rule: bool }
  //   a / b: { fid | null, seed | null, pts | null, link: "Winner of …" text when the team isn't known yet, src: the bracket its seed is from }
  function resolve(brackets, done) {
    var byId = {}, games = {}, seeds = {};
    (brackets || []).forEach(function (B) { byId[B.id] = B; games[B.id] = {}; seeds[B.id] = {}; B.rounds.forEach(function (r) { r.games.forEach(function (g) {
      games[B.id][g.id] = { g: g, week: r.week };
      [g.home, g.away].forEach(function (s) { if (s.fid && s.seed != null) seeds[B.id][s.fid] = s.seed; });
    }); }); });
    var out = {};   // bracket id -> game id -> view game
    function seedOf(bid, fid) { if (!fid) return null; if (seeds[bid] && seeds[bid][fid] != null) return seeds[bid][fid]; for (var k in seeds) if (seeds[k][fid] != null) return seeds[k][fid]; return null; }
    function view(bid, gid) {
      if (out[bid] && out[bid][gid]) return out[bid][gid];
      var e = games[bid] && games[bid][gid]; if (!e) return null;
      out[bid] = out[bid] || {};
      out[bid][gid] = { id: gid, week: e.week, a: null, b: null, state: "open", winner: null, tie: false, rule: false };   // guards a looping link
      var v = out[bid][gid];
      v.a = fill(bid, e.g.home); v.b = fill(bid, e.g.away);
      var both = v.a.fid && v.b.fid;
      if (both && done(e.week) && v.a.pts != null && v.b.pts != null) {
        v.state = "final";
        if (v.a.pts !== v.b.pts) v.winner = v.a.pts > v.b.pts ? v.a.fid : v.b.fid;
        else { v.tie = true; var c = better(v.a.seed, v.b.seed); v.winner = c < 0 ? v.a.fid : c > 0 ? v.b.fid : null; }   // §F.1.5: the higher seed moves on
      } else if (both) v.state = v.a.pts != null || v.b.pts != null ? "played" : "set";
      return v;
    }
    function fill(bid, s) {
      var src = s.from || bid, t = { fid: s.fid, seed: s.seed, pts: s.pts, link: "", src: src };   // src: the bracket the seed belongs to
      if (!t.fid && (s.win || s.lose)) {
        var ref = view(src, s.win || s.lose);
        if (ref && ref.state === "final" && ref.winner) t.fid = s.win ? ref.winner : (ref.winner === ref.a.fid ? ref.b.fid : ref.a.fid);
        if (!t.fid) t.link = (s.win ? "Winner" : "Loser") + " of " + (src !== bid && byId[src] ? byId[src].name + " " : "") + "game " + (s.win || s.lose);
      }
      if (t.seed == null) t.seed = seedOf(src, t.fid);
      return t;
    }
    var diffs = [], res = [];
    (brackets || []).forEach(function (B) {
      var rounds = B.rounds.map(function (r) { return { week: r.week, games: r.games.map(function (g) { return view(B.id, g.id); }) }; });
      // six-team brackets: Round 2 by the league's re-seed rule until MFL names both teams of each game
      if (rounds.length >= 2 && rounds[0].games.length === 2 && rounds[1].games.length === 2) {
        var r1 = rounds[0].games, r2 = rounds[1].games, byes = [];
        r2.forEach(function (g) { [g.a, g.b].forEach(function (s) { if (s.seed != null && s.fid && (s.seed === 1 || s.seed === 2)) byes.push(s); }); });
        var advancers = r1.every(function (g) { return g.state === "final" && g.winner; }) ? r1.map(function (g) { return g.winner === g.a.fid ? g.a : g.b; }) : null;
        var top = byes.filter(function (s) { return s.seed === 1; })[0], two = byes.filter(function (s) { return s.seed === 2; })[0];
        if (advancers && top && two) {
          var low = advancers[0].seed != null && advancers[1].seed != null && advancers[0].seed > advancers[1].seed ? advancers[0] : advancers[1];
          var other = low === advancers[0] ? advancers[1] : advancers[0];
          var rule = [[top.fid, low.fid], [two.fid, other.fid]];
          // Codex MAT-1: game by game. A game MFL has named (both teams) stays as MFL lists it and is checked against the rule; only a game
          // MFL hasn't named yet is drawn from the rule (labeled): the rule's pairing MFL hasn't used, else the two teams left.
          var namedByMfl = r2.map(function (g) { var raw = games[B.id][g.id].g; return !!(raw.home.fid && raw.away.fid); });
          var mfl = [], used = {};
          r2.forEach(function (g, i) { if (namedByMfl[i]) { mfl.push([g.a.fid, g.b.fid]); used[g.a.fid] = 1; used[g.b.fid] = 1; } });
          // round 2 MAT-2: each of MFL's games must be one of the rule's pairings, and no pairing may be used twice
          var hit = {}, fits = mfl.every(function (p) { for (var k = 0; k < rule.length; k++) { var q = rule[k]; if (!hit[k] && ((q[0] === p[0] && q[1] === p[1]) || (q[0] === p[1] && q[1] === p[0]))) { hit[k] = 1; return true; } } return false; });
          if (mfl.length && !fits) diffs.push({ bracket: B.id, mfl: mfl, rule: rule });
          if (mfl.length < r2.length) {
            var free = rule.filter(function (q) { return !used[q[0]] && !used[q[1]]; });
            var left = [top, two, low, other].filter(function (x) { return !used[x.fid]; });
            var bySeed = function (x, y) { return (x.seed == null ? 99 : x.seed) - (y.seed == null ? 99 : y.seed); };
            var pick = function (fid) { return [top, two, low, other].filter(function (x) { return x.fid === fid; })[0]; };
            rounds[1] = { week: rounds[1].week, games: r2.map(function (g, i) {
              if (namedByMfl[i]) return g;
              var q = free.shift(), pair = q ? [pick(q[0]), pick(q[1])] : left.length === 2 ? left.slice().sort(bySeed) : null;
              if (!pair) return g;
              left = left.filter(function (x) { return x !== pair[0] && x !== pair[1]; });
              return { id: g.id, week: rounds[1].week, a: { fid: pair[0].fid, seed: pair[0].seed, pts: null, link: "", src: B.id }, b: { fid: pair[1].fid, seed: pair[1].seed, pts: null, link: "", src: B.id }, state: "set", winner: null, tie: false, rule: true };
            }) };
          }
        }
      }
      res.push({ id: B.id, name: B.name, title: B.title, startWeek: B.startWeek, teams: B.teams, rounds: rounds });
    });
    return { brackets: res, reseedDiff: diffs };
  }

  // true once MFL has placed teams in the bracket (any Round 1 side has a team): before that the app shows the projection from the standings
  function seeded(B) { return !!(B && B.rounds.length && B.rounds[0].games.some(function (g) { return g.home.fid || g.away.fid; })); }

  return { parse: parse, resolve: resolve, seeded: seeded };
});
