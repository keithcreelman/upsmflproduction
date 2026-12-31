/* UPS 2027 Market (R14). TEST TARGET ONLY. Keith 2026-11-28: build the Market brief (PR #1537 comment 7239584569) plus the Trending strip
   (comment 7239673706): "As long as they're free agents for the strip then that's good or based on the filters".
   The design is Keith's 11-18 Market rulings: find layout A (search first, then the position chips; since D5, Keith 2026-11-30 "wrap", they wrap to a second row instead of scrolling sideways); one action per player chosen by
   MFL's window (Bid / Add now / a locked badge); conditional bids in groups, shown first; one dropdown chooses an existing group (an alternative,
   only one meant to win) or a new group (a separate pickup); arrows, amount, drop and withdraw on every bid of the chosen group, held ones too;
   one Submit sends only that group, after a fresh read of what MFL holds; the result is read back. No cart, no finalize.
   The baseline is the classic phone app (site/m/views/players.js): the same worker routes and bodies. When a player can be claimed is the worker's
   answer (/api/waivers/availability), never re-derived here. This file only draws and builds; it has no network code. */
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(req ? require("./format.js") : root.UPS2027.format, req ? require("./photo.js") : root.UPS2027.photo, req ? require("./trades.js") : root.UPS2027.trades);
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.market = api; }
})(typeof self !== "undefined" ? self : this, function (F, PH, TR) {
  "use strict";
  var esc = F.esc;
  function pad4(x) { var s = String(x == null ? "" : x).trim(); return s ? ("0000" + s).slice(-4) : ""; }
  function int(x) { var n = parseInt(x, 10); return isFinite(n) ? n : 0; }
  function arr(x) { return x == null ? [] : Array.isArray(x) ? x : [x]; }
  function k$(n) { var v = Math.round(Number(n) || 0); return v < 1000 ? "$" + v : "$" + String(Math.round(v / 100) / 10).replace(/\.0$/, "") + "K"; }

  // The positions UPS starts (league 25625 setup: QB RB WR TE PK PN DT+DE LB CB+S). MFL's team defenses and team kickers never show.
  var UPS_POS = { QB: 1, RB: 1, WR: 1, TE: 1, PK: 1, PN: 1, DT: 1, DE: 1, LB: 1, CB: 1, S: 1 };
  var GROUPS = [["all", "All"], ["QB", "QB", ["QB"]], ["RB", "RB", ["RB"]], ["WR", "WR", ["WR"]], ["TE", "TE", ["TE"]], ["K", "K", ["PK"]], ["P", "P", ["PN"]],
    ["DL", "DL", ["DT", "DE"]], ["LB", "LB", ["LB"]], ["DB", "DB", ["CB", "S"]]];
  // Keith 2026-11-28 phone review: "espn, yahoo, cbs they all show projected points". MFL's projection for the lineup week is shown and sorts first.
  // Keith 2026-11-28 ("Like this": Yahoo, ESPN and Sleeper lists): number columns on the right, sorted by tapping the column. No weekly score column
  // (Keith 2026-11-28: "I don't need to see their weekly score").
  // Parity item 6 (Keith's roadmap 2026-12-06): "Add PPG and Most Added sorts to Market." The columns still sort on a tap; the row above them
  // offers all four. The second number column shows what the list is sorted by (Season unless PPG or Most added is chosen).
  var SORTS = [["proj", "Proj"], ["pts", "Season"], ["ppg", "PPG"], ["added", "Most added"]];
  var PAGE = 40, STRIP = 15;
  function posText(p) { return p === "PK" ? "K" : p === "PN" ? "P" : p; }
  // Keith 2026-12-04 ("Market should also show the MFL injury status"): the same injury chip the Team roster draws (roster.js injuryChip, from
  // MFL's injury report through the shared resolver), handed in by the screen as h.injuryChip / h.irBadge. Nothing is drawn while the injury
  // read is loading, failed or expired: the resolver gives no chip then, so a player is never shown as healthy or hurt on a read we can't use.
  var INJ = null;
  function injTag(S, x) {
    if (!INJ || !INJ.chip || !x) return "";
    var c = INJ.chip(S, { id: String(x.id), nflTeam: x.club, status: "fa" });
    if (!c) return "";
    return " " + (c.code === "IR" && INJ.ir ? INJ.ir() : '<span class="chip ' + esc(c.cls) + ' mkinj">' + esc(c.text) + "</span>");
  }
  function inGroup(pos, g) { var G = GROUPS.filter(function (x) { return x[0] === g; })[0]; return !G || !G[2] || G[2].indexOf(pos) >= 0; }
  function first(name) { var n = String(name || ""), i = n.indexOf(", "); return i > 0 ? n.slice(i + 2) + " " + n.slice(0, i) : n; }

  function fresh() {
    return { sub: "find", who: "fa", q: "", pos: "all", sort: "proj", more: 0, st: { state: "idle" }, av: { state: "idle" }, fa: { state: "idle" }, hot: { state: "idle" },
      proj: { state: "idle" }, pend: { state: "idle" }, bs: null, ad: null, busy: false, cart: null, cartNote: "", leave: null, restored: false, building: false, clearAsk: false, delAsk: 0 };
  }

  // ---- reading the worker's answers ----
  // MFL's projectedScores for one week: { projectedScores: { week, playerScore: [{ id, score }] } }. A blank score is no projection (never 0).
  // null when the answer is not that week's list.
  function projMap(body, week) {
    var ps = body && body.projectedScores, out = {};
    if (!ps || (week && int(ps.week) !== int(week))) return null;
    arr(ps.playerScore).forEach(function (x) { var t = x && String(x.score == null ? "" : x.score).trim(), v = parseFloat(t); if (x && x.id != null && t !== "" && isFinite(v)) out[String(x.id)] = v; });
    return out;
  }
  function faIds(body) {
    var fa = body && body.freeAgents, lu = fa && fa.leagueUnit, ids = {};
    arr(lu).forEach(function (u) { arr(u && u.player).forEach(function (p) { if (p && p.id != null) ids[String(p.id)] = 1; }); });
    return ids;
  }
  function hotList(body) {
    var h = body && body.hot;
    if (!h || h.known !== true || !Array.isArray(h.players)) return null;   // unreadable is never "no one trending"
    return h.players.map(function (x) { return { id: String(x.id), pct: Number(x.percent) || 0 }; });
  }
  // MFL's most DROPPED players across its leagues (the same read; Keith 2026-11-29 "hot player news ... high add/drops"). Unreadable is null.
  function coldList(body) {
    var h = body && body.cold;
    if (!h || h.known !== true || !Array.isArray(h.players)) return null;
    return h.players.map(function (x) { return { id: String(x.id), pct: Number(x.percent) || 0 }; });
  }
  // MFL's held bids: { known, rounds: [{ round, picks: [{ add_pid, bid_dollars, drop_pid }] }] }. Unknown is never "no bids".
  function pendRounds(body) {
    if (!body || body.ok === false || body.known !== true || !Array.isArray(body.rounds)) return null;
    return body.rounds.map(function (r) {
      return { round: int(r.round), picks: arr(r.picks).map(function (p) { return { add_pid: String(p.add_pid), bid_dollars: int(p.bid_dollars), drop_pid: p.drop_pid ? String(p.drop_pid) : "" }; }) };
    }).filter(function (r) { return r.round > 0 && r.picks.length; }).sort(function (a, b) { return a.round - b.round; });
  }
  function picksOf(rounds, round) { var r = (rounds || []).filter(function (x) { return x.round === round; })[0]; return r ? r.picks : []; }
  function samePicks(a, b) {
    a = a || []; b = b || [];
    return a.length === b.length && a.every(function (p, i) { return String(p.add_pid) === String(b[i].add_pid) && int(p.bid_dollars) === int(b[i].bid_dollars) && String(p.drop_pid || "") === String(b[i].drop_pid || ""); });
  }

  // ---- who is a free agent here ----
  // loaded after this file in the page, so it is found when first needed (require in tests, the page's UPS2027 namespace otherwise)
  function TV() { return typeof require === "function" ? require("./tabviews.js") : UPS2027.tabviews; }
  function names(S) { var r = S.intel && S.intel.players; return r && r.state === "ok" && r.data && r.data.byId ? r.data.byId : null; }
  function info(S, pid) {
    var by = names(S), p = by && by[String(pid)], m = S.mk;
    if (!p) return null;
    var T = TV().seasonTable(S), rec = T.state === "ok" ? T.of(pid) : null, pts = rec && !rec.bad ? rec.total : null, ppg = rec && !rec.bad ? rec.ppg : null;
    var proj = m.proj.state === "ok" ? m.proj.data[pid] : null, hot = null;
    if (m.hot.state === "ok" && m.hot.data) m.hot.data.some(function (x) { if (x.id === String(pid)) { hot = x.pct; return true; } return false; });
    var wks = rec && !rec.bad ? rec.games : null;
    return { id: String(pid), name: first(p.name), pos: p.pos, club: p.club, pts: pts == null ? null : pts, ppg: ppg == null ? null : ppg, games: wks == null ? 0 : wks, proj: proj == null ? null : proj, hot: hot };
  }
  // This week's NFL game for a club (the Worker's lineup matchups read: opponent, home or away, kickoff, status, each club's MFL defense ranks).
  function games(S) { var wk = S.model && S.model.week, r = wk && S.intel && S.intel.mu ? S.intel.mu[wk] : null; return r && r.state === "ok" && r.data && r.data.games ? r.data.games : null; }
  function gameOf(S, club) { var g = games(S), c = String(club || "").toUpperCase(); return g && c ? g[c] || null : null; }
  function ord(n) { var v = n % 100; return n + (v >= 11 && v <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th"); }
  // MFL's own bye week for the club (its season calendar). null while that read is out; false says MFL doesn't list this week as its bye.
  function byeNow(S, club) {
    var c = S.intel && S.intel.cal;
    if (!c || c.state === "loading") return null;
    var wk = S.model && S.model.week;
    return !!(c.state === "ok" && c.data && c.data.byeOf && wk && c.data.byeOf[String(club).toUpperCase()] === wk);
  }
  // Parity item 6: written as Team › Lineup writes it: "@ MIN (MFL D 3rd) · Sun 1 PM ET" / "Final · v DEN" / "Bye week" / "Opponent unavailable";
  // a player with no NFL team gets no game line (the row already says FA). The rank stays beside the opponent it describes. The rank is the opponent's MFL defense rank against the pass (QB, WR, TE) or the run (RB);
  // #1572 (Keith 2026-12-02: each label names its metric and direction): this is MFL's OWN ranking (nflSchedule passDefenseRank / rushDefenseRank
  // on this week's game; MFL doesn't publish the formula), 1st = MFL's best defense, the hardest matchup (red); 23rd and lower the easiest (green).
  // It is a different measure from the player card's UPS points-allowed rank (1st = allows the most). Other positions get no rank.
  function gameLine(S, x) {
    var all = games(S); if (!all) return "";
    var g = gameOf(S, x.club);
    if (!g || !g.opp) {
      if (!x.club || String(x.club).toUpperCase() === "FA") return "";
      var bye = byeNow(S, x.club);
      return bye === null ? "" : bye ? "Bye week" : "Opponent unavailable";
    }
    var vs = F.oppShort(g), o = all[String(g.opp).toUpperCase()] || {};
    var rk = x.pos === "RB" ? o.rushDefRank : x.pos === "QB" || x.pos === "WR" || x.pos === "TE" ? o.passDefRank : null;
    var tag = rk ? ' <span class="mkrk' + (rk <= 10 ? " tough" : rk >= 23 ? " easy" : "") + '" aria-label="MFL ' + (x.pos === "RB" ? "run" : "pass") + " defense rank " + ord(rk) + ', 1st is the best defense">(MFL D ' + ord(rk) + ")</span>" : "";
    if (g.status === "final") return "Final · " + esc(vs);
    if (g.status === "live") return "Live · " + esc(vs) + tag;
    return esc(vs) + tag + ' · <span class="nw">' + esc((g.kickoff && F.kickShort(g.kickoff)) || "Kickoff unavailable") + "</span>";   // the day and time break together
  }
  function short(n) { var s = String(n || ""), i = s.indexOf(" "); return i > 0 ? s.charAt(0) + ". " + s.slice(i + 1) : s; }
  function isFree(S, pid) { return S.mk.fa.state === "ok" && !!S.mk.fa.data[String(pid)]; }
  // Keith 2026-12-13: "Market should give the ability to show all players. Problem is we can't see data for all players only Free Agents."
  // "All players" lists every player in MFL's player directory at a UPS position, owned or not; each owned player says which UPS team has
  // him. Free agents stay the default. Who is free is still MFL's free-agent read, so the list waits for it either way.
  function allMode(S) { return S.mk.who === "all"; }
  function owner(S, pid) { var r = S.model && S.model.byId ? S.model.byId[String(pid)] : null; return r && r.franchiseName ? r : null; }
  function pool(S) {
    var m = S.mk, by = names(S);
    if (m.fa.state !== "ok" || !by) return null;
    var q = String(m.q || "").trim().toLowerCase(), out = [];
    Object.keys(allMode(S) ? by : m.fa.data).forEach(function (id) {
      var x = info(S, id);
      if (!x || !UPS_POS[x.pos] || !inGroup(x.pos, m.pos)) return;
      if (q && x.name.toLowerCase().indexOf(q) < 0 && String((by[id] || {}).name || "").toLowerCase().indexOf(q) < 0) return;
      out.push(x);
    });
    out.sort(order(S));
    return out;
  }
  // PPG ranks players with enough scored weeks first (half the finished weeks, rounded up: the classic app's rule, Keith 2026-10-02), then the
  // rest by PPG, then players with none.
  function ppgMin(week) { return Math.max(1, Math.ceil((week || 0) / 2)); }
  // The list's order. A sort whose read isn't in (season figures, or MFL's most-added list) falls back to projection order; the note says so.
  function order(S) {
    var m = S.mk, T = TV().seasonTable(S), key = m.sort;
    if ((key === "pts" || key === "ppg") && T.state !== "ok") key = "proj";
    if (key === "added" && !addedMap(S)) key = "proj";
    function v(x) { return x == null ? -1e9 : x; }
    function name(a, b) { return a.name.localeCompare(b.name); }
    if (key === "ppg") {
      var min = ppgMin(T.week), tier = function (x) { return x.ppg == null ? 2 : x.games >= min ? 0 : 1; };
      return function (a, b) { return tier(a) - tier(b) || v(b.ppg) - v(a.ppg) || v(b.proj) - v(a.proj) || name(a, b); };
    }
    if (key === "added") return function (a, b) { return v(b.hot) - v(a.hot) || v(b.proj) - v(a.proj) || name(a, b); };
    key = key === "pts" ? "pts" : "proj";
    return function (a, b) { return v(b[key]) - v(a[key]) || v(b.pts) - v(a.pts) || name(a, b); };
  }
  function addedMap(S) { var h = S.mk.hot; return h.state === "ok" && h.data ? h.data : null; }   // null: not in, or MFL's list couldn't be read
  // The Trending strip: MFL-wide most added this week, only players free here, at UPS positions, following the position chip (Keith 11-28).
  function trending(S) {
    var m = S.mk;
    if (m.hot.state !== "ok" || !m.hot.data || m.fa.state !== "ok" || !names(S)) return null;
    return m.hot.data.filter(function (h) { var x = isFree(S, h.id) && info(S, h.id); return x && UPS_POS[x.pos] && inGroup(x.pos, m.pos); }).slice(0, STRIP).map(function (h) { return info(S, h.id); });
  }

  // ---- what an owner can do with him now: the worker's answers only ----
  function availability(S, x) {
    var a = S.mk.av.state === "ok" ? S.mk.av.data : null;
    if (!a || !x) return null;
    var now = Date.now() / 1000;
    if (a.next_run_unix && now >= a.next_run_unix) return { code: "unknown", badge: "Updating", headline: "A waiver run just happened. Updating…" };
    var t = String(x.club || "").toUpperCase();
    return (a.players && a.players[x.id]) || (t && a.by_team && a.by_team[t]) || a.no_game || null;
  }
  function windowOf(S) { var s = S.mk.st.state === "ok" ? S.mk.st.data : null; return s && s.window ? s.window : null; }
  function heldRound(S, pid) {   // the group the player is in, as the owner's plan stands (his unsent drafts included)
    var hit = 0;
    planGroups(S).some(function (g) { return g.picks.some(function (p) { if (p.add_pid === String(pid)) { hit = g.round; return true; } return false; }); });
    return hit;
  }
  function action(S, pid) {
    var st = S.mk.st, x = info(S, pid);
    if (st.state !== "ok") return { kind: "wait", badge: st.state === "error" ? "Can’t confirm" : "Checking…" };
    if (!isFree(S, pid)) return { kind: "no", badge: "Not a free agent" };
    if (st.data.write_enabled !== true) return { kind: "no", badge: "Bids off", why: "Bids are off right now." };
    var av = availability(S, x), w = windowOf(S) || {};
    if (!av) return { kind: "wait", badge: S.mk.av.state === "error" ? "Can’t confirm" : "Checking…" };
    if (w.mode === "bbid" && av.code === "waivers") return { kind: "bid", label: "Bid", held: heldRound(S, pid), why: av.headline || "" };
    if (w.mode === "fcfs" && av.code === "available_now") return { kind: "add", label: "Add", why: av.headline || "" };
    return { kind: "no", badge: av.badge || "Locked", why: av.headline || "No adds or drops right now." };
  }
  // The bidding window as a status chip under the heading (Keith 2026-12-03, "make this stand out more"): green dot when adds are open. No middle dot: on a narrow phone the gray part wraps to its own line.
  function windowLine(S) {
    var w = windowOf(S);
    function chip(cls, lead, rest) { return '<span class="wchip' + (cls ? " " + cls : "") + '"><b>' + lead + "</b>" + (rest ? "<span>" + esc(rest) + "</span>" : "") + "</span>"; }
    if (S.mk.st.state === "error") return chip("bad", "Couldn’t read the bidding window.");
    if (!w) return chip("", "Checking the bidding window…");
    if (w.mode === "bbid") return chip("on", "Blind bids", w.next_bbid_run_label ? "next run " + w.next_bbid_run_label : "");
    if (w.mode === "fcfs") return chip("on", "First come, first served", w.fcfs_closes_label ? "until " + w.fcfs_closes_label : "");
    // Keith 2026-12-04 (off-season): when adds are closed, the next league date says what comes next (this season's, else next season's)
    var nx = S.calUi && S.intel ? S.calUi.nextUp(S.intel.lcal, S.intel.lcalNext, Date.now()) : null;
    return chip("off", "No adds or drops right now", nx ? "next: " + nx.label + ", " + S.calUi.dayText(nx.date) : "");
  }

  // ---- drawing ----
  function btn(a, cls, attrs, label) { return '<button class="' + cls + '" data-act="' + a + '"' + attrs + ">" + label + "</button>"; }
  // The round button at the left of a row or card: + to Bid / Add; a check when his bid is held; a dashed + (opens his profile, which says why) otherwise.
  function plus(S, x) {
    var a = action(S, x.id), id = ' data-pid="' + esc(x.id) + '"';
    if (a.held) return btn("mkgo", "mkplus held", id + ' aria-label="Edit your bid on ' + esc(x.name) + '"', "✓");
    if (a.kind === "bid" || a.kind === "add") return btn("mkgo", "mkplus", id + ' aria-label="' + esc(a.label + " " + x.name) + '"', "+");
    return btn("mkp", "mkplus lk", id + ' aria-label="' + esc(a.badge + ": " + x.name) + '"', "+");
  }
  function photo(x) { return PH && PH.face ? PH.face("", x.id) : ""; }   // the same round headshot as the roster and trade rows
  function num(v) { return v == null ? "–" : f1(v); }
  function actBtn(S, pid, small) {
    var a = action(S, pid), cls = small ? "mkab sm" : "btn pri blk";
    if (a.kind === "bid" || a.kind === "add") return btn("mkgo", cls, ' data-pid="' + esc(pid) + '"', esc(a.label));
    return '<span class="mkbadge">' + esc(a.badge) + "</span>";
  }
  function f1(v) { return String(Math.round(v * 10) / 10); }
  function projText(S, x) { return S.mk.proj.state === "ok" ? "Proj " + (x.proj != null ? f1(x.proj) : "—") : S.mk.proj.state === "error" ? "Proj n/a" : "Proj …"; }
  // parity item 5: season figures are Performance's (finished weeks), written with its rounding
  function seasonCell(S, x) { var T = TV().seasonTable(S); return T.state === "loading" ? "…" : T.state === "error" ? "n/a" : x.pts != null ? TV().seasonF1(x.pts) : "–"; }
  function stat(S, x) {
    var T = TV().seasonTable(S);
    if (T.state === "loading") return "season points …";
    if (T.state === "error") return "season points n/a";
    if (T.state === "none") return "no week has finished yet";
    return (x.pts != null ? TV().seasonF1(x.pts) + " pts · " + TV().seasonF1(x.ppg) + "/g" : "no points") + " through Week " + T.week;
  }
  function seasonNote(S) {
    var T = TV().seasonTable(S), m = S.mk, retry = " " + btn("mkretry", "link sm", "", "Try again");
    function line(t) { return '<div class="mu sm mkpad">' + t + "</div>"; }
    if (m.sort === "added") {
      if (addedMap(S)) return line("Most added: share of all MFL leagues that added each player this week. – means not on MFL’s list.");
      if (m.hot.state === "loading" || m.hot.state === "idle") return line("Loading MFL’s most-added list… Showing projection order.");
      return line("MFL’s most-added list couldn’t be read. Showing projection order." + retry);
    }
    var bySeason = m.sort === "pts" || m.sort === "ppg";
    if (T.state === "error") return line("Season points couldn’t be read." + (bySeason ? " Showing projection order." : "") + retry);
    if (T.state === "loading") return bySeason ? line("Loading season points… Showing projection order.") : "";
    if (T.state === "none") return bySeason ? line("No week has finished yet. Showing projection order.") : "";
    var min = ppgMin(T.week);
    return line("Season: through Week " + T.week + ", finished weeks only." + (m.sort === "ppg" ? " Players with " + min + "+ scored weeks rank first." : ""));
  }
  function strip(S) {
    var m = S.mk;
    if (m.hot.state === "loading" || m.hot.state === "idle") return '<div class="mkstrip-h"><b>Trending adds</b></div><div class="mu sm mkpad">Loading…</div>';
    if (m.hot.state === "error" || (m.hot.state === "ok" && !m.hot.data)) return '<div class="mu sm mkpad">Trending unavailable.</div>';
    var list = trending(S);
    if (!list) return "";
    var g = GROUPS.filter(function (x) { return x[0] === m.pos; })[0];
    var head = '<div class="mkstrip-h"><b>Trending adds</b>' + btn("mkhotinfo", "link sm", "", "MFL-wide ⓘ") + "</div>";
    if (!list.length) return head + '<div class="mu sm mkpad">No trending free agents' + (m.pos !== "all" ? " at " + esc(g ? g[1] : m.pos) : "") + " this week.</div>";
    return head + '<div class="mkstrip" role="list" aria-label="Trending adds">' + list.map(function (x) {
      return '<div class="mkcard" role="listitem">' + plus(S, x) + '<div class="in"><div class="mkct">' + btn("mkp", "mkname", ' data-pid="' + esc(x.id) + '"', esc(short(x.name))) +
        ' <span class="mkpct">▲' + Math.round(x.hot) + "%</span>" + injTag(S, x) + "</div>" + '<div class="mu sm">' + esc(posText(x.pos) + " · " + F.commonCode(x.club || "FA") + " · " + projText(S, x)) + "</div></div></div>";
    }).join("") + "</div>";
  }
  function chips(S) {
    return '<div class="mkchips" role="group" aria-label="Position">' + GROUPS.map(function (g) {
      return '<button class="chipb" data-act="mkpos" data-v="' + g[0] + '" aria-pressed="' + (S.mk.pos === g[0]) + '">' + g[1] + "</button>";
    }).join("") + "</div>";
  }
  function sortRow(S) {
    return '<div class="seg seg4 ctsort mksorts" role="group" aria-label="Sort by">' + SORTS.map(function (s) {
      return btn("mksort", "", ' data-v="' + s[0] + '" aria-pressed="' + (S.mk.sort === s[0]) + '"', s[1]);
    }).join("") + "</div>";
  }
  // the second number column: [sort key, header]
  function metric(S) { return S.mk.sort === "ppg" ? ["ppg", "PPG"] : S.mk.sort === "added" ? ["added", "Added"] : ["pts", "Season"]; }
  function metricCell(S, x) {
    if (S.mk.sort === "added") return addedMap(S) ? (x.hot != null ? Math.round(x.hot) + "%" : "–") : S.mk.hot.state === "loading" || S.mk.hot.state === "idle" ? "…" : "n/a";
    if (S.mk.sort !== "ppg") return seasonCell(S, x);
    var T = TV().seasonTable(S);
    return T.state === "loading" ? "…" : T.state === "error" ? "n/a" : x.ppg != null ? TV().seasonF1(x.ppg) : "–";
  }
  function sorts(S) {
    return '<div class="mkhd" role="group" aria-label="Columns"><span class="mkhp">Player ' + btn("mkcols", "link sm", ' aria-label="What the columns mean"', "ⓘ") + "</span>" + [SORTS[0], metric(S)].map(function (s) {
      var on = S.mk.sort === s[0];
      return '<button class="mkcol" data-act="mksort" data-v="' + s[0] + '" aria-pressed="' + on + '">' + (on ? "▾" : "") + s[1] + "</button>";
    }).join("") + "</div>";
  }
  function row(S, x) {
    var a = action(S, x.id), gl = gameLine(S, x), flags = [];
    var own = !isFree(S, x.id) ? owner(S, x.id) : null;
    if (a.held) flags.push("<b>Bid in group " + a.held + "</b>");
    else if (own) flags.push('<span class="mkown">' + esc(own.franchiseName + (own.status === "taxi" ? " (taxi)" : own.status === "ir" ? " (IR)" : "")) + "</span>");
    // Keith 2026-11-29 (screenshot, "What is this"): "Game locked" repeated the game line under it ("Final · v CHI"), and the trending
    // percent was cut to "▲…". The lock is said once (the game line and the dashed +); the percent says what it counts and is never cut.
    else if ((a.kind === "no" || a.kind === "wait") && !(gl && /lock/i.test(a.badge || ""))) flags.push(esc(a.badge));
    if (x.hot != null && S.mk.sort !== "added") flags.push('<span class="mkup">▲' + Math.round(x.hot) + "% added</span>");   // sorted by it: the column says it
    if (S.mk.sort === "ppg" && x.ppg != null) { var T = TV().seasonTable(S); if (T.state === "ok" && x.games < ppgMin(T.week)) flags.push(x.games + (x.games === 1 ? " scored week" : " scored weeks")); }
    var pr = S.mk.proj.state === "ok" ? num(x.proj) : S.mk.proj.state === "error" ? "n/a" : "…";
    return '<div class="mkr">' + plus(S, x) + photo(x) + '<div class="in">' + btn("mkp", "mkname", ' data-pid="' + esc(x.id) + '"', esc(short(x.name))) + injTag(S, x) +
      '<div class="mu sm">' + esc(posText(x.pos) + " · " + F.commonCode(x.club || "FA")) + (flags.length ? " · " + flags.join(" · ") : "") + "</div>" + (gl ? '<div class="mu sm mkgl">' + gl + "</div>" : "") + "</div>" +
      '<span class="mkn"><b>' + pr + '</b></span><span class="mkn">' + metricCell(S, x) + "</span></div>";
  }
  function findBody(S) {
    var m = S.mk, list = pool(S), out = strip(S);
    var all = allMode(S), what = all ? "players" : "free agents";
    out += '<div class="mkpad"><div class="seg mkwho" role="group" aria-label="Show">' + [["fa", "Free agents"], ["all", "All players"]].map(function (o) {
      return btn("mkwho", "", ' data-v="' + o[0] + '" aria-pressed="' + ((all ? "all" : "fa") === o[0]) + '"', o[1]);
    }).join("") + "</div></div>";
    out += '<div class="mkpad"><input id="mkq" type="search" placeholder="Search ' + what + '" autocomplete="off" value="' + esc(m.q) + '" aria-label="Search ' + what + '"></div>' + chips(S);
    if (m.fa.state === "error") return out + '<div class="card hl"><b>Couldn’t read MFL’s free agents.</b>' + btn("mkretry", "btn blk", "", "Try again") + "</div>";
    if (!list) return out + '<div class="mu ctr sm">Loading ' + what + "…</div>";
    if (!list.length) return out + '<div class="mu ctr sm">No ' + what + " match.</div>";
    var n = PAGE * (m.more + 1);
    return out + sortRow(S) + seasonNote(S) + '<div class="card rows mkl">' + sorts(S) + list.slice(0, n).map(function (x) { return row(S, x); }).join("") + "</div>" +
      (list.length > n ? btn("mkmore", "btn blk", "", "Show " + Math.min(PAGE, list.length - n) + " more") : "") + '<div class="mu ctr sm">' + list.length + " " + (all ? (list.length === 1 ? "player" : "players") : "free agents") + "</div>";
  }
  function pickLine(S, p) {
    var x = info(S, p.add_pid), d = p.drop_pid ? (S.model && S.model.byId[p.drop_pid]) : null;
    return '<div class="mkr"><div class="in">' + btn("mkp", "mkname", ' data-pid="' + esc(p.add_pid) + '"', esc(x ? x.name : "Player " + p.add_pid)) + " " + esc(x ? posText(x.pos) : "") + injTag(S, x) + '<div class="mu sm">' + esc(k$(p.bid_dollars)) + " · " + esc(d ? "drop " + d.name : "no drop") + "</div></div></div>";
  }
  function bidsBody(S) {
    var m = S.mk;
    if (!(S.me && S.me.signedIn)) return '<div class="card"><div class="ex">' + F.signIn("see your bids") + "</div></div>";
    if (m.pend.state === "loading" || m.pend.state === "idle") return '<div class="mu ctr sm">Reading your bids on MFL…</div>';
    if (m.pend.state === "error") return '<div class="card hl"><b>Couldn’t read your bids on MFL.</b><div class="ex">' + esc(m.pend.why || "") + "</div>" + btn("mkretry", "btn blk", "", "Try again") + "</div>";
    var w = windowOf(S), runs = w && w.next_bbid_run_label ? '<div class="mu sm mkpad">Next run ' + esc(w.next_bbid_run_label) + "</div>" : "";
    var shown = heldGroups(S);
    if (!shown.length) return runs + '<div class="card"><b>No bids on MFL.</b><div class="ex">Tap Bid on a free agent to start a group.</div></div>';
    // Keith 2026-12-04: one button clears every waiver claim (asked once; ONE request with every group sent empty)
    var nb = shown.reduce(function (a, g) { return a + g.picks.length; }, 0), unsentN = Object.keys(cartSnapshot(S)).length;
    var clear = m.clearAsk ? '<div class="card hl mkclear">' + (m.clearNote ? '<div class="sm warn">' + esc(m.clearNote) + "</div>" : "") + '<b>' + esc("Withdraw all " + nb + (nb === 1 ? " bid" : " bids") + " in " + shown.length + (shown.length === 1 ? " group" : " groups") + " from MFL?") + "</b>" +
      '<div class="ex">' + esc("None of them will run" + (w && w.next_bbid_run_label ? " " + w.next_bbid_run_label : "") + "." + (unsentN ? " Bids you haven’t submitted are discarded too." : "")) + "</div>" +
      btn("mkclearyes", "btn pri blk", m.busy ? " disabled" : "", esc(m.busy ? "Withdrawing…" : "Withdraw all")) + btn("mkclearno", "btn blk", m.busy ? " disabled" : "", "Keep them") + "</div>"
      : btn("mkclearall", "btn blk mkclearbtn", m.busy ? " disabled" : "", "Withdraw all bids");
    var fit = fitPlan(S, fitGroups(S, { noDrafts: true })), fitRow = {}; fit.rows.forEach(function (r) { fitRow[r.round] = r; });
    return runs + clear + rosterCheck(S, shown) + shown.map(function (g) {
      // Keith 2026-12-04: each group can be copied (a new group with the same bids, opened on the bid sheet to adjust) or deleted (asked once)
      var acts = '<span class="mkgacts">' + btn("mkedit", "link", ' data-v="' + g.round + '"', "Edit") + btn("mkcopy", "link", ' data-v="' + g.round + '"' + (newRound(S) ? "" : " disabled"), "Copy") +
        btn("mkdelask", "link", ' data-v="' + g.round + '"' + (m.busy ? " disabled" : ""), "Delete group") + "</span>";
      var ask = m.delAsk === g.round ? '<div class="mkdel">' + (m.delNote ? '<div class="sm warn">' + esc(m.delNote) + "</div>" : "") + "<b>" + esc("Delete group " + g.round + " (" + g.picks.length + (g.picks.length === 1 ? " bid" : " bids") + ") from MFL?") + "</b>" +
        btn("mkdelyes", "btn pri blk", ' data-v="' + g.round + '"' + (m.busy ? " disabled" : ""), esc(m.busy ? "Deleting…" : "Delete group " + g.round)) + btn("mkdelno", "btn blk", m.busy ? " disabled" : "", "Keep it") + "</div>" : "";
      var fr = fitRow[g.round], note = fr && fr.bad && m.delAsk !== g.round ? fitHeldNote(S, fr) : "";   // Keith 2026-12-09: a saved group that may not fit says so; withdrawing it is its own tap
      return '<div class="card rows"><div class="mkgh"><b>Group ' + g.round + "</b>" + acts + "</div>" + ask + note + g.picks.map(function (p) { return pickLine(S, p); }).join("") + "</div>";
    }).join("") + '<div class="mu sm mkpad">Only one bid in each group can win; MFL tries them in the order shown. Each group is a separate pickup.</div>';
  }
  function screen(S, h) {
    INJ = h && h.injuryChip ? { chip: h.injuryChip, ir: h.irBadge || null } : null;
    var m = S.mk, n = heldGroups(S).reduce(function (s, g) { return s + g.picks.length; }, 0);
    var extra = h.more || [], tabs = '<div class="tabs stk' + (extra.length ? " tabs4" : "") + '" role="tablist">' + [["find", "Find"], ["bids", "Bids" + (n ? " · " + n : "")]].concat(extra).map(function (t) {
      return '<button role="tab" data-act="mksub" data-v="' + t[0] + '" aria-selected="' + (m.sub === t[0]) + '">' + esc(t[1]) + "</button>";
    }).join("") + "</div>";
    // Market › News and Market › Depth (Keith 2026-11-29, "Player card + Market"), drawn by lib/research.js when the Test target has it
    var other = extra.some(function (t) { return t[0] === m.sub; }) && h.moreBody ? h.moreBody(m.sub) : null;
    return h.scroller(h.header("Market", windowLine(S)) + tabs, other != null ? other : cartBar(S) + (m.sub === "bids" ? bidsBody(S) : findBody(S)));
  }

  // ---- the bid sheet: groups first, one dropdown, then the chosen group ----
  function myTeam(S) { return S.me && S.me.signedIn && S.model ? S.model.teams.filter(function (t) { return t.id === S.me.fid; })[0] || null : null; }
  function limits(S) { var s = S.mk.st.state === "ok" ? S.mk.st.data : null; return s && s.limits && s.limits.known ? s.limits : null; }
  // ---- Keith 2026-12-04 ruling (#1503, "Yes"): bids are built here as drafts and sent together with Submit all ----
  // S.mk.cart = { fid, runAt, rounds: { "<round>": { base, work, stale, mflNow } }: `base` is the group as MFL held it when the draft began (what is
  // checked again before sending), `work` the owner's version (picks [] = withdraw the group). A draft equal to MFL's group is no draft.
  function cartRounds(S) { var c = S.mk.cart; return c && c.rounds ? Object.keys(c.rounds).map(int).filter(function (r) { return r > 0; }).sort(function (a, b) { return a - b; }) : []; }
  function draftOf(S, round) { var c = S.mk.cart; return c && c.rounds ? c.rounds[String(round)] || null : null; }
  function heldGroups(S) { return S.mk.pend.state === "ok" ? S.mk.pend.data : []; }
  // the owner's plan: MFL's groups with each draft in place of its group (a withdrawn draft stays listed, with no picks)
  function planGroups(S) {
    var out = {};
    heldGroups(S).forEach(function (g) { out[g.round] = { round: g.round, picks: g.picks, draft: false }; });
    cartRounds(S).forEach(function (r) { var d = draftOf(S, r); out[r] = { round: r, picks: d.work, draft: true, stale: !!d.stale }; });
    return Object.keys(out).map(function (k) { return out[k]; }).sort(function (a, b) { return a.round - b.round; });
  }
  function copyPicks(a) { return (a || []).map(function (p) { return { add_pid: String(p.add_pid), bid_dollars: int(p.bid_dollars), drop_pid: p.drop_pid ? String(p.drop_pid) : "" }; }); }
  // the sheet's group goes into the drafts (or out of them, when it is back to MFL's version); runAt: the waiver run the drafts are for
  function cartPut(S, bs, runAt, fid) {
    var c = S.mk.cart || (S.mk.cart = { fid: fid, runAt: runAt || 0, rounds: {} });
    if (!c.runAt && runAt) c.runAt = runAt;
    var k = String(bs.round), old = c.rounds[k];
    if (samePicks(bs.work, bs.mfl)) delete c.rounds[k];
    else c.rounds[k] = { base: copyPicks(old ? old.base : bs.mfl), work: copyPicks(bs.work), stale: false };
    if (!cartRounds(S).length) S.mk.cart = null;
  }
  // Before sending: every draft's group on MFL must still be what it was when the draft began. Returns the rounds that changed (marked).
  function cartStale(S, now, only) {   // only: the drafts about to be sent (null = every draft)
    var out = [];
    cartRounds(S).forEach(function (r) { if (only && only.indexOf(r) < 0) return; var d = draftOf(S, r), cur = picksOf(now, r); if (!samePicks(cur, d.base)) { d.stale = true; d.mflNow = copyPicks(cur); out.push(r); } });
    return out;
  }
  // "Review" on a group that changed on MFL: the draft starts again from MFL's group as it is now (the owner's version is kept to edit)
  function cartRebase(S, round) { var d = draftOf(S, round); if (d && d.stale) { d.base = copyPicks(d.mflNow); d.stale = false; d.mflNow = null; } }
  // After Submit all: each group judged by what MFL holds now (`after`, null when it couldn't be read) against what was sent and what it held before.
  function cartGrade(r, plan, after) {
    var b = (r && r.body) || {};
    return plan.map(function (g) {
      var out = { round: g.round, want: g.picks, withdraw: !g.picks.length };
      if (after) { var got = picksOf(after, g.round); out.state = samePicks(got, g.picks) ? "saved" : samePicks(got, g.base) ? "not" : "different"; }
      else if (r && r.ok && b.ok && b.verify_known && b.verified && Array.isArray(b.verified.rounds)) out.state = samePicks(picksOf(pendRounds({ known: true, rounds: b.verified.rounds }), g.round), g.picks) ? "saved" : "different";
      else out.state = "unknown";
      if (out.state === "not") out.reason = r ? why(r) : "The UPS server didn’t answer.";
      return out;
    });
  }
  // Keith 2026-12-04: "+ Add another player" goes back to the player list with the bids kept. While they are, this bar stays on Market (Find,
  // Bids) with the way back and Submit; leaving Market asks first (app.js mkLeaveGuard). Otherwise only a note the sheet left.
  function cartBar(S) {
    var m = S.mk, n = m.building ? Object.keys(cartSnapshot(S)).length : 0;
    if (n) return '<div class="card hl mkcart"><b>Your bids aren’t on MFL yet · ' + n + (n === 1 ? " group" : " groups") + '</b><div class="ex">Tap + on a player to add another bid.</div>' +
      btn("mksubmit", "btn pri blk", m.busy ? " disabled" : "", "Submit to MFL") + btn("mkreview", "btn blk", "", "Back to my bids") + "</div>";
    return m.cartNote ? '<div class="card hl mkcart"><div class="ex">' + esc(m.cartNote) + "</div></div>" : "";
  }
  // what the screen holds that MFL doesn't: the kept groups, plus the group being edited when it differs (saved to the phone as it changes)
  function cartSnapshot(S) {
    var c = S.mk.cart, out = {};
    if (c && c.rounds) Object.keys(c.rounds).forEach(function (k) { out[k] = c.rounds[k]; });
    var bs = S.mk.bs;
    if (bs && bs.where && bs.round > 0 && changed(bs)) {
      var old = out[String(bs.round)];
      if (samePicks(bs.work, bs.mfl)) delete out[String(bs.round)];
      else out[String(bs.round)] = { base: copyPicks(old ? old.base : bs.mfl), work: copyPicks(bs.work), stale: false };
    }
    return out;
  }
  function unsent(S) { return Object.keys(cartSnapshot(S)).length > 0; }
  function usedRounds(S) { return heldGroups(S).map(function (g) { return g.round; }).concat(cartRounds(S)); }
  function newRound(S) { var L = limits(S), max = L && L.max_rounds ? int(L.max_rounds) : 8, used = usedRounds(S); for (var r = 1; r <= max; r++) if (used.indexOf(r) < 0) return r; return 0; }
  // A new bid sheet for `pid` (null = edit group `round`). The group's picks as MFL holds them are `base`; `work` is what the owner shapes.
  function openBid(S, pid, round) {
    var L = limits(S), min = L && L.bbid_minimum ? int(L.bbid_minimum) : 1000;
    var bs = { pid: pid ? String(pid) : null, round: round || 0, where: round ? String(round) : "", base: [], mfl: [], work: [], min: min, step: L && L.bbid_increment ? int(L.bbid_increment) : 1000, stale: false };
    if (!round && !usedRounds(S).length) { bs.where = "new"; bs.round = newRound(S); }
    chooseWhere(S, bs, bs.where);
    return bs;
  }
  // Copy group: a new group with the same bids (same order, amounts and drops), ready to adjust on the bid sheet; nothing is sent until Submit
  function copyBid(S, round) {
    var src = picksOf(heldGroups(S), round), nr = newRound(S);
    if (!src.length || !nr) return null;
    var bs = openBid(S, null, 0);
    chooseWhere(S, bs, "new");
    bs.work = copyPicks(src).map(function (p) { return Object.assign(p, { isNew: true }); });
    bs.copiedFrom = round;
    return bs;
  }
  function chooseWhere(S, bs, where) {
    bs.where = where; bs.stale = false;
    if (!where) { bs.round = 0; bs.base = []; bs.mfl = []; bs.work = []; return; }
    bs.round = where === "new" ? newRound(S) : int(where);
    // bs.mfl: the group as MFL holds it; bs.base: the group as the owner's plan has it (his draft, if any): what "changed" is measured against
    var d = where === "new" ? null : draftOf(S, bs.round);
    bs.mfl = where === "new" ? [] : copyPicks(picksOf(heldGroups(S), bs.round));
    bs.base = d ? copyPicks(d.work) : bs.mfl.map(function (p) { return Object.assign({}, p); });
    bs.work = bs.base.map(function (p) { return Object.assign({}, p); });
    if (bs.pid && !bs.work.some(function (p) { return p.add_pid === bs.pid; })) bs.work.push({ add_pid: bs.pid, bid_dollars: bs.min, drop_pid: "", isNew: true });
  }
  function changed(bs) { return !samePicks(bs.base, bs.work); }
  // Keith 2026-11-28 phone review: "If we have 3 groups are we really going to 29???" Each group can award one player, so the worst case is every
  // group winning: a group adds one unless EVERY bid in it names a drop. The sheet's version of its group replaces MFL's (a new group is added).
  function groupsWith(S, bs) {
    var held = planGroups(S), out = held.filter(function (g) { return !bs || !bs.where || g.round !== bs.round; }).map(function (g) { return { round: g.round, picks: g.picks }; });
    if (bs && bs.where && bs.round) out.push({ round: bs.round, picks: bs.work });
    return out.filter(function (g) { return g.picks.length; }).sort(function (a, b) { return a.round - b.round; });
  }
  // Codex (2026-12-04): the added player goes to the active roster, so a drop keeps the active count only when the dropped player is active;
  // dropping someone on IR or taxi frees no active spot
  function freesActive(S, pid) { var p = pid && S.model ? S.model.byId[pid] : null; return !!(p && p.status === "active"); }
  function rosterMax(S) { var L = limits(S); return L && L.roster_size ? int(L.roster_size) : (S.model && S.model.limits.roster) || 0; }
  function worstCase(S, groups) {
    var t = myTeam(S); if (!t) return null;
    // Keith 2026-12-10 (DR-BIDGROUPS-SHAREDDROP-01, replacing Codex round 2's "a drop another group already counted frees no spot"): MFL drops a player
    // only once, and a bid whose drop is already gone is SKIPPED, not awarded without the drop (MFL FAQ 537). So a bid with an active drop never grows
    // the roster: it wins with its drop (one in, one out) or is skipped. A group adds one only when some bid in it has no drop, or a drop that frees no
    // active spot (IR, taxi, or a player no longer on the roster).
    var adds = groups.filter(function (g) { return g.picks.some(function (p) { return !freesActive(S, p.drop_pid); }); }).map(function (g) { return g.round; });
    var seen = {}, twice = [];
    groups.forEach(function (g) { var d = {}; g.picks.forEach(function (p) { if (p.drop_pid) d[p.drop_pid] = 1; }); Object.keys(d).forEach(function (id) { seen[id] = (seen[id] || 0) + 1; if (seen[id] === 2) twice.push(id); }); });
    return { now: t.counts.active, adds: adds, total: t.counts.active + adds.length, max: rosterMax(S), twice: twice };
  }
  function listRounds(r) { return r.length === 1 ? "group " + r[0] : "groups " + r.slice(0, -1).join(", ") + " and " + r[r.length - 1]; }
  // Site review B-04: cap space now (the Contracts screen's figure: the league cap minus the team's cap charge, lib/trades.js capRoom) and after a
  // bid wins (canon §A4: the bid amount becomes his salary this season). Keith 2026-12-04 ("Dropping Josh Allen would clear up 88K of space"):
  // the drop comes off this season's cap: his cap hit this season (the Contracts rule, lib/adjust.js capBreakdown: active full, IR half, taxi $0)
  // is freed, and his cut price counts against this season only when the worker charges it to this season (today it goes to the next one).
  function capNow(S) { var t = myTeam(S); return t && TR && TR.capRoom ? TR.capRoom(S, t.id) : null; }
  // -> { freed, cut, name } for a drop with this season's figures known; null for no drop; { unknown: name } when his salary or cut isn't known
  function dropRelief(S, pid) {
    if (!pid) return null;
    var p = S.model && S.model.byId[pid]; if (!p) return { unknown: "Player " + pid };   // Codex: a drop that isn't on the roster any more
    // the cap figures only (a lock by kickoff doesn't change them): his salary, and his cut price when the worker charges it to this season
    var sal = Number(p.salary), pen = S.penalty || {}, ch = pen.meta && pen.meta.charge;
    if (p.salary == null || !isFinite(sal) || pen.state !== "ok" || !ch || !ch.ok) return { unknown: p.name };
    var freed = p.status === "taxi" ? 0 : p.status === "ir" ? sal / 2 : sal, cut = 0;
    if (String(ch.season) === String(S.model.season)) {
      var row = pen.data && pen.data[p.id], amt = row ? Number(row.penalty) : NaN;
      if (!row || row.needs_review || row.penalty == null || !isFinite(amt) || amt < 0) return { unknown: p.name };
      cut = row.exempt ? 0 : amt;
    }
    return { freed: freed, cut: cut, name: p.name };
  }
  function money$(n) { return n < 0 ? "−" + k$(-n) : k$(n); }
  // Keith 2026-12-08 (M4): "While cut prices are loading, show 'Checking cap space…' Once they load, show the result using the complete figures. If
  // prices can't be loaded, say 'Couldn't verify cap space.'" So a figure is given only when every drop in what is being judged has its figures.
  // -> "" complete (no drop named, or every one known); "wait" the cut prices are on their way; "no" they can't be had
  function capGap(S, picks) {
    var drops = picks.filter(function (p) { return p.drop_pid; });
    if (!drops.length) return "";
    var st = (S.penalty && S.penalty.state) || "idle";
    if ((st === "idle" || st === "loading") && !(S.sample && S.sample.on)) return "wait";
    return drops.some(function (p) { var r = dropRelief(S, p.drop_pid); return r && r.unknown; }) ? "no" : "";
  }
  function picksIn(groups) { return groups.reduce(function (a, g) { return a.concat(g.picks); }, []); }
  function gapLine(gap, retry) {
    if (gap === "wait") return '<div class="mu sm mkcapq">Checking cap space…</div>';
    return '<div class="mu sm warn mkcapq">Couldn’t verify cap space.' + (retry ? " " + btn("retrypen", "link", "", "Try again") : "") + "</div>";
  }
  // whether what is on screen needs the cut prices (app.js asks for them): a bid or add sheet, or Bids holding a bid with a drop
  function needsPrices(S) {
    if (S.sheet === "mkbid" || S.sheet === "mkadd") return true;
    return S.tab === "market" && !!S.mk && S.mk.sub === "bids" && picksIn(heldGroups(S)).some(function (p) { return p.drop_pid; });
  }
  function capLine(S, dollars, dropPid, when) {
    var c = capNow(S); if (c == null || !(dollars >= 0)) return "";
    var gap = capGap(S, [{ drop_pid: dropPid }]); if (gap) return gapLine(gap);
    var r = dropRelief(S, dropPid);
    var after = c - dollars + (r ? r.freed - r.cut : 0), over = after < 0;
    var why = r ? " (" + r.name + "’s " + k$(r.freed) + " off" + (r.cut ? ", plus a " + k$(r.cut) + " cap adjustment" : "") + ")" : "";
    return '<div class="mu sm' + (over ? " warn" : "") + '">' + esc("Cap space " + money$(c) + " → " + money$(after) + (when || " if this wins") + why + (over ? " · over the cap" : "")) + "</div>";
  }
  // Keith 2026-12-04 ruling: the red line under a bid that can never fit (its cost after its own drop is more than the cap room now)
  function capBlockLine(S, p) {
    var c = capNow(S); if (c == null) return "";
    var r = dropRelief(S, p.drop_pid); if (r && r.unknown) return "";
    var cost = (Number(p.bid_dollars) || 0) - (r ? r.freed - r.cut : 0);
    return cost > c ? '<div class="sm warn mkcapx"><b>' + esc("Can’t fit: " + k$(cost - c) + " over your cap room" + (r ? ", even with " + r.name + "’s drop" : "") + ". MFL wouldn’t award it.") + "</b></div>" : "";
  }
  // the chosen drop's cut price and the season it is charged to (the profile's drop check); why not, when the check refuses him
  function dropLine(S, pid) {
    if (!pid || !S.dropCheck || !S.model) return "";
    var p = S.model.byId[pid]; if (!p) return "";
    var dc = S.dropCheck(S, p, true);
    // Keith 2026-12-04: "should be results in 7.5 cap adjustment to 2027 or something like that"
    var adj = dc.exempt || !dc.penalty ? "no cap adjustment" : "a " + k$(dc.penalty) + " cap adjustment" + (dc.season ? " to " + dc.season : "");
    return '<div class="mu sm' + (dc.ok ? "" : " warn") + '">' + esc(dc.ok ? "Dropping " + p.name + " results in " + adj : "Dropping " + p.name + ": " + dc.why) + "</div>";
  }
  // the worst case: every group wins, in the way that leaves the least cap space (one bid per group). A player can be dropped once: of the chosen bids
  // naming the same drop, one wins (taken as the costliest) and MFL skips the others, so they cost nothing (Keith 2026-12-10, DR-BIDGROUPS-SHAREDDROP-01). Exact over every combination up to 20,000; past that, each group's costliest bid with no drop netted (cautious).
  function capWorst(S, groups) {
    var c = capNow(S); if (c == null || !groups.length) return "";
    var gap = capGap(S, picksIn(groups)); if (gap) return gapLine(gap, true);
    var opts = groups.map(function (g) { return g.picks.map(function (p) {
      var r = dropRelief(S, p.drop_pid);
      return { bid: Number(p.bid_dollars) || 0, drop: p.drop_pid ? String(p.drop_pid) : "", rel: r && !r.unknown ? r.freed - r.cut : 0 };
    }); }).filter(function (o) { return o.length; });
    var combos = opts.reduce(function (n, o) { return n * o.length; }, 1), worst = null;
    if (combos <= 20000) {
      (function walk(i, bid, drops) {   // drops: drop id -> the costliest net cost among the chosen bids naming him (the one that wins; the rest are skipped)
        if (i === opts.length) { var cost = bid; Object.keys(drops).forEach(function (d) { cost += drops[d]; }); if (worst == null || cost > worst) worst = cost; return; }
        opts[i].forEach(function (o) {
          if (!o.drop) return walk(i + 1, bid + o.bid, drops);
          var d = Object.assign({}, drops), net = o.bid - o.rel; d[o.drop] = o.drop in drops ? Math.max(drops[o.drop], net) : net; walk(i + 1, bid, d);
        });
      })(0, 0, {});
    } else worst = opts.reduce(function (s, o) { return s + Math.max.apply(null, o.map(function (x) { return x.bid; })); }, 0);
    var after = c - worst, over = after < 0;
    return '<div class="sm' + (over ? " warn" : "") + '">' + esc("Worst case, if every group wins: cap space " + money$(after) + (over ? ", over the cap" : "")) + "</div>";
  }
  // Keith 2026-12-04 ruling (#1503): a bid that can never fit is blocked; bids that fit alone but not if every group wins need one confirmation.
  // A bid's cost = its amount less what its own drop frees this season (dropRelief: his cap hit, less a cut charged to this season).
  // -> { room, blocked: [{ round, pid, over, drop }], unknown: bool, worstAfter: number|null }; room null = cap room not known (nothing blocked)
  // groups: what is being sent (each bid judged alone); plan: every group the owner will hold once it is sent (the worst case) — MFL's groups with
  // the sheet's changes in place (planWithSheet)
  function planWithSheet(S, only) {   // only: the drafts being sent (null = every draft); the rest are not on MFL, so they are not in the plan
    var snap = cartSnapshot(S), out = {};
    heldGroups(S).forEach(function (g) { out[g.round] = { round: g.round, picks: g.picks }; });
    Object.keys(snap).forEach(function (k) { if (only && only.indexOf(int(k)) < 0) return; out[int(k)] = { round: int(k), picks: snap[k].work }; });
    return Object.keys(out).map(function (k) { return out[k]; }).filter(function (g) { return g.picks.length; }).sort(function (a, b) { return a.round - b.round; });
  }
  function capCheck(S, groups, plan) {
    var c = capNow(S), out = { room: c, blocked: [], unknown: c == null, worstAfter: null };
    if (c == null) return out;
    groups.forEach(function (g) { g.picks.forEach(function (p) {
      var r = dropRelief(S, p.drop_pid);
      if (r && r.unknown) { out.unknown = true; return; }
      var cost = (Number(p.bid_dollars) || 0) - (r ? r.freed - r.cut : 0);
      if (cost > c) out.blocked.push({ round: g.round, pid: String(p.add_pid), over: cost - c, drop: r ? r.name : "" });
    }); });
    var w = capWorstAfter(S, plan || groups); out.worstAfter = w;
    out.gap = capGap(S, picksIn(plan || groups).concat(picksIn(groups)));
    return out;
  }
  function capWorstAfter(S, groups) {
    var c = capNow(S); if (c == null || !groups.length) return null;
    var opts = groups.map(function (g) { return g.picks.map(function (p) {
      var r = dropRelief(S, p.drop_pid); if (r && r.unknown) r = null;
      return { bid: Number(p.bid_dollars) || 0, drop: p.drop_pid ? String(p.drop_pid) : "", rel: r ? r.freed - r.cut : 0 };
    }); }).filter(function (o) { return o.length; });
    var combos = opts.reduce(function (n, o) { return n * o.length; }, 1), worst = null;
    if (combos <= 20000) {
      (function walk(i, bid, drops) {   // drops: drop id -> the costliest net cost among the chosen bids naming him (the one that wins; the rest are skipped)
        if (i === opts.length) { var cost = bid; Object.keys(drops).forEach(function (d) { cost += drops[d]; }); if (worst == null || cost > worst) worst = cost; return; }
        opts[i].forEach(function (o) {
          if (!o.drop) return walk(i + 1, bid + o.bid, drops);
          var d = Object.assign({}, drops), net = o.bid - o.rel; d[o.drop] = o.drop in drops ? Math.max(drops[o.drop], net) : net; walk(i + 1, bid, d);
        });
      })(0, 0, {});
    } else worst = opts.reduce(function (s, o) { return s + Math.max.apply(null, o.map(function (x) { return x.bid; })); }, 0);
    return c - worst;
  }
  // Keith 2026-12-10 (DR-BIDGROUPS-SHAREDDROP-01): the same drop in more than one group is allowed. It is a note, never a block: MFL can drop him only once,
  // so if one of those bids is awarded, the others are skipped. -> one sentence per shared drop, naming each bid and its group. only: { dropId: 1 } to limit it.
  function sharedDropNotes(S, groups, only) {
    var uses = {}, order = [];
    groups.forEach(function (g) { g.picks.forEach(function (p) {
      if (!p.drop_pid) return; var id = String(p.drop_pid);
      if (!uses[id]) { uses[id] = []; order.push(id); }
      uses[id].push({ round: g.round, add: p.add_pid });
    }); });
    return order.filter(function (id) { if (only && !only[id]) return false; var rs = {}; uses[id].forEach(function (u) { rs[u.round] = 1; }); return Object.keys(rs).length > 1; }).map(function (id) {
      var d = S.model && S.model.byId[id], nm = d ? d.name : "Player " + id;
      var bids = uses[id].map(function (u) { var y = info(S, u.add); return (y ? y.name : "Player " + u.add) + " (group " + u.round + ")"; });
      var list = bids.length === 2 ? bids.join(" and ") : bids.slice(0, -1).join(", ") + " and " + bids[bids.length - 1];
      return nm + " is the drop for " + list + ". MFL can drop him only once, so if one is awarded, " + (bids.length === 2 ? "the other is" : "the others are") + " skipped.";
    });
  }
  function rosterCheck(S, groups) {
    var w = worstCase(S, groups); if (!w || !groups.length) return "";
    var over = w.max && w.total > w.max;
    var head = over ? "If every group wins: " + w.total + " players, over the " + w.max + " max by " + (w.total - w.max) + ". Add a drop to a bid." : "If every group wins: " + w.total + " of " + w.max + " players.";
    var sub = w.now + " now" + (w.adds.length ? " · +1 each from " + listRounds(w.adds) : " · every bid has a drop");
    var dup = sharedDropNotes(S, groups), cw = capWorst(S, groups);
    return '<div class="mkchk' + (over || / warn"/.test(cw) ? " warn" : "") + '"><b>' + esc(head) + '</b><div class="mu sm">' + esc(sub) + "</div>" + cw + dup.map(function (x) { return '<div class="mu sm mkshared">' + esc(x) + "</div>"; }).join("") + "</div>";
  }
  // ---- Keith 2026-12-09 (blind-bid safeguard, decisions file §2): does each group fit if the groups before it win? ----
// Keith 2026-12-09, after the real-MFL test on league 25625 (#1712): MFL NUMBERS ITS GROUPS BY POSITION. Sending groups 1 and 3 made MFL hold the second as
// round 2, and clearing round 1 pulled the next group down. So only the groups that fit FROM THE START are sent: the first draft group that doesn't go
// holds every later draft too ("held to keep its order"), and a draft after an empty round is held (MFL would renumber it). Group 1 blocked sends nothing.
  // Groups are judged in round order (MFL tries them in the order shown). Group N is put together with the groups before it that will be in play, and the
  // worst-case walkers above run over them: roster (worstCase: a group adds one when some bid in it has no active drop; a drop another group also names
  // never adds one, since MFL skips the bid whose drop is already gone, and an IR or taxi drop frees no spot) against the limit by date (bidMax: 35 until the contract deadline, 30 from it), and cap (capWorstAfter:
  // each drop's relief, exact up to 20,000 combinations). In play = every group MFL holds, and every draft that fits: a draft that doesn't fit is not being
  // sent, so later groups are not judged against it. Cap keeps three answers apart (capGap): "over" is verified, "wait" the cut prices are still loading,
  // "unverified" they couldn't be had. A figure that fits even with no drop relief counted is a verified fit.
  function usd(n) { var v = Math.round(Math.abs(Number(n) || 0)); return "$" + String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function groupsText(rs) {   // [1,2,3,4] "groups 1–4"; [1,2] "groups 1 and 2"; [3] "group 3"
    var runs = [], i = 0, j, k;
    while (i < rs.length) { j = i; while (j + 1 < rs.length && rs[j + 1] === rs[j] + 1) j++; if (j - i >= 2) runs.push(rs[i] + "–" + rs[j]); else for (k = i; k <= j; k++) runs.push(String(rs[k])); i = j + 1; }
    return (rs.length === 1 ? "group " : "groups ") + (runs.length < 2 ? runs.join("") : runs.slice(0, -1).join(", ") + " and " + runs[runs.length - 1]);
  }
  function cap1(x) { return x.charAt(0).toUpperCase() + x.slice(1); }
  // every group the owner would hold: MFL's, with each draft in place of its group. opts.only: the drafts being sent (null = all); opts.noDrafts: MFL's groups only.
  function fitGroups(S, opts) {
    opts = opts || {};
    var snap = opts.noDrafts ? {} : cartSnapshot(S), out = {};
    heldGroups(S).forEach(function (g) { out[g.round] = { round: g.round, picks: g.picks, mfl: g.picks, draft: false, held: true }; });
    Object.keys(snap).forEach(function (k) {
      var r = int(k); if (opts.only && opts.only.indexOf(r) < 0) return;
      out[r] = { round: r, picks: snap[k].work, mfl: out[r] ? out[r].picks : [], draft: true, held: !!out[r] };   // held: the group is on MFL too (the draft changes it)
    });
    return Object.keys(out).map(function (k) { return out[k]; }).sort(function (a, b) { return a.round - b.round; });
  }
  // Keith 2026-12-04 / 2026-12-09: a bid that can never fit your cap room, even alone and even with its drop's relief, blocks THAT group (not Submit):
  // -> [{ pid, over, drop }] for a draft group; [] when the cap room is unknown (that is a cap that couldn't be read) or every bid could fit
  function neverFit(S, g) {
    var c = capNow(S), out = [];
    if (c == null) return out;
    g.picks.forEach(function (p) {
      var r = dropRelief(S, p.drop_pid); if (r && r.unknown) return;
      var cost = (Number(p.bid_dollars) || 0) - (r ? r.freed - r.cut : 0);
      if (cost > c) out.push({ pid: String(p.add_pid), over: cost - c, drop: r ? r.name : "" });
    });
    return out;
  }
  function fitPlan(S, groups) {
    var max = bidMax(S), c = capNow(S), incl = [], rows = [], blocked = 0;   // blocked: the round of the first draft that does not go
    // what stays true of a draft that is not sent: an older version on MFL stays active, and still counts for the groups after it
    function stays(row, g) {
      if (g.draft && g.held && g.mfl && g.mfl.length) row.lines.push("The older version stays active on MFL (" + g.mfl.map(function (p) { return nameBid(S, p); }).join(" · ") + "). Your edit stays unsent.");
      if (!row.bad) incl.push({ round: g.round, picks: g.picks }); else if (g.held && g.mfl && g.mfl.length) incl.push({ round: g.round, picks: g.mfl });
    }
    groups.forEach(function (g) {
      var row = { round: g.round, draft: !!g.draft, held: !!g.held, picks: g.picks, withdraw: !g.picks.length, roster: null, cap: null, bad: false, wait: false, unv: false, lines: [],
        prior: incl.map(function (x) { return x.round; }), order: 0, gap: 0 };
      rows.push(row);
      if (row.withdraw) return;   // a group sent empty adds nothing
      // MFL numbers groups by position (real-MFL test, league 25625): a draft is sent only if every group before it is sent or already on MFL, and only
      // while no earlier draft has been held. The first group that doesn't go holds the ones after it, so no group is ever renumbered or replaced by a later one.
      if (g.draft && blocked) {
        row.bad = true; row.order = blocked; row.cap = { state: "held", after: null, over: 0 };
        row.lines.push("Held to keep its order. Group " + blocked + " isn’t being sent, so group " + g.round + " waits behind it.");
        stays(row, g); return;
      }
      var last = incl.length ? incl[incl.length - 1].round : 0;
      if (g.draft && g.round > last + 1) {
        row.bad = true; row.gap = last + 1; blocked = g.round; row.cap = { state: "held", after: null, over: 0 };
        row.lines.push("Group " + (last + 1) + " has no bids, and MFL numbers groups by position: it would hold this as group " + (last + 1) + ", not group " + g.round + ". Put bids in group " + (last + 1) + " first, or move this group’s bids there.");
        stays(row, g); return;
      }
      var cand = incl.concat([{ round: g.round, picks: g.picks }]), wp = worstCase(S, incl), wc = worstCase(S, cand);
      if (wp && wc) {
        var adds = wc.adds.indexOf(g.round) >= 0, dropped = g.picks.some(function (p) { return p.drop_pid; });
        row.roster = { before: wp.total, after: wc.total, max: max, adds: adds, over: adds && wc.total > max };
        // Keith 2026-12-09 ("with or without a drop"): what the group does to the roster, said where the owner reads what is sent. A drop that frees a spot is counted.
        row.note = wc.total + " of " + max + " players after this group" + (!dropped ? " (it adds one)" : adds ? " (its drop frees no active spot here)" : " (its drop frees a spot, so it adds none)") + ".";
        var mine = {}; g.picks.forEach(function (p) { if (p.drop_pid) mine[String(p.drop_pid)] = 1; });
        var sh = sharedDropNotes(S, cand, mine);
        if (sh.length) row.note += " " + sh.join(" ");
      }
      if (c == null) row.cap = { state: S.bg && S.bg.state === "loading" ? "wait" : "unverified", after: null, over: 0 };   // Keith 2026-12-09: a cap balance that can't be read is a cap that can't be verified (Try again, then one Submit anyway)
      else {
        var after = capWorstAfter(S, cand), prev = incl.length ? capWorstAfter(S, incl) : c, gap = capGap(S, picksIn(cand));
        var worse = after != null && after < 0 && (prev == null || after < prev);
        row.cap = { state: !worse ? "ok" : gap === "wait" ? "wait" : gap === "no" ? "unverified" : "over", after: after, over: after < 0 ? -after : 0 };
      }
      var nv = g.draft ? neverFit(S, g) : [], nd = g.draft ? g.picks.filter(function (p) { return bidNeedsDrop(S, p); }) : []; row.never = nv; row.need = nd;
      row.bad = !!(row.roster && row.roster.over) || row.cap.state === "over" || nv.length > 0 || nd.length > 0;
      row.wait = row.cap.state === "wait" && !row.bad; row.unv = row.cap.state === "unverified" && !row.bad;   // a group that is not going anyway doesn't hold or ask
      var pre = row.prior.length ? "If " + groupsText(row.prior) + (row.prior.length === 1 ? " wins, " : " win, ") : "", me = "group " + g.round;
      // Keith 2026-12-09 (N5, applied to the group): at a full roster a new or changed bid needs an active player to drop. That group is held (not sent) and says so;
      // the other groups that fit go. The roster line below is the same problem from the group's side, so it is not said twice.
      if (nd.length) { var tm0 = myTeam(S); nd.forEach(function (p) { var y = info(S, p.add_pid); row.lines.push((y ? y.name : "Player " + p.add_pid) + " needs an active player to drop. Your roster is full (" + (tm0 ? tm0.counts.active : max) + " of " + max + ")."); }); }
      else if (row.roster && row.roster.over) row.lines.push(row.prior.length ? "If " + groupsText(row.prior) + (row.prior.length === 1 ? " wins" : " win") + ", you’d have " + wp.total + " of " + max + " players. Group " + g.round + " would make " + wc.total + "." : "You have " + wp.total + " of " + max + " players. Group " + g.round + " would make " + wc.total + ".");
      if (nv.length) nv.forEach(function (b) { var y = info(S, b.pid); row.lines.push((y ? y.name : "Player " + b.pid) + " would be " + usd(b.over) + " over your " + usd(c) + " cap room even on its own, " + (b.drop ? "with " + b.drop + "’s drop" : "with no drop") + ". MFL wouldn’t award it."); })
      else if (row.cap.state === "over") row.lines.push(pre ? pre + me + " would put you " + usd(row.cap.over) + " over the cap." : "Group " + g.round + " would put you " + usd(row.cap.over) + " over the cap.");
      // Keith 2026-12-09: an older version of the group is already on MFL: it stays active, and counts for the groups after it, while this edit stays unsent.
      // In play for the groups after it: a group that fits, or the group as MFL holds it (a draft that doesn't fit is not being sent)
      if (row.bad && g.draft) blocked = g.round;
      stays(row, g);
    });
    var drafts = rows.filter(function (r) { return r.draft; });
    return { rows: rows, max: max, problems: rows.filter(function (r) { return r.bad; }),
      sendable: drafts.filter(function (r) { return !r.bad; }).map(function (r) { return r.round; }), backs: drafts.filter(function (r) { return r.bad; }).map(function (r) { return r.round; }),
      waiting: rows.some(function (r) { return r.wait; }), unverified: rows.some(function (r) { return r.unv; }) };
  }
  // The plan with the owner's drafts, judged. A group MFL holds that was already in this state before any draft (didn't fit, or can't be judged yet) is the
  // Bids tab's note, not a new question (`old`); `problems`, `waiting` and `unverified` are about what sending would change. `only`: the drafts being sent.
  function fitAll(S, only) {
    var f = fitPlan(S, fitGroups(S, { only: only })), was = {};
    fitPlan(S, fitGroups(S, { noDrafts: true })).rows.forEach(function (r) { was[r.round] = r; });
    f.rows.forEach(function (r) { var b = was[r.round]; r.old = !r.draft && !!b && (r.bad ? b.bad : r.wait ? b.wait : r.unv ? b.unv : true); });
    f.problems = f.rows.filter(function (r) { return r.bad && !r.old; });
    f.waiting = f.rows.some(function (r) { return r.wait && !r.old; });
    f.unverified = f.rows.some(function (r) { return r.unv && !r.old; });
    return f;
  }
  function fitTitle(ps) {
    var root = ps.filter(function (r) { return !r.order; }); if (root.length) ps = root;   // a group held only to keep its order is not a second problem
    if (ps.length > 1) return ps.length + " groups may not fit";
    var r = ps[0], cap = r.cap && r.cap.state === "over", ros = r.roster && r.roster.over;
    if (r.gap) return "Group " + r.round + " would be renumbered by MFL";
    if (r.need && r.need.length) return "Group " + r.round + " needs an active player to drop";
    if (r.never && r.never.length && !ros) return "Group " + r.round + " can never fit your cap";
    return "Group " + r.round + (cap && !ros ? " could put you " + usd(r.cap.over) + " over the cap" : ros && !cap ? " could put you over the roster limit" : " may not fit");
  }
  // the pop-up Submit opens when a group won't fit: what is wrong, what Submit would send, and the three ways out
  // Keith 2026-12-09 ("show exactly which groups will be sent and which stay drafts BEFORE the owner confirms"): each list names the groups and spells out
  // every bid and drop, e.g. "Group 1 · Mason Rudolph $1K · no drop". `why` adds the reason under each group that stays.
  function fitList(S, rows, head, cls, why) {
    if (!rows.length) return "";
    var out = '<div class="mklist ' + cls + '"><b>' + esc(head) + "</b>";
    rows.forEach(function (r) {
      (r.picks.length ? r.picks : [null]).forEach(function (p, i) {
        var x = p && info(S, p.add_pid), d = p && p.drop_pid ? (S.model && S.model.byId[p.drop_pid]) : null;
        out += "<div>" + esc((i ? "" : "Group " + r.round + " · ") + (p ? (x ? x.name : "Player " + p.add_pid) + " " + k$(p.bid_dollars) + " · " + (d ? "drop " + d.name : "no drop") : "withdraw")) + "</div>";
      });
      if (why && r.lines.length) out += '<div class="mu sm">' + esc(r.lines.join(" ")) + "</div>";
      if (!why && r.note) out += '<div class="mu sm">' + esc(r.note) + "</div>";
      if (!why && r.unv) out += '<div class="mu sm">' + esc("Couldn’t verify cap space for this group.") + "</div>";
    });
    return out + "</div>";
  }
  function fitLists(S, f) {
    var stays = f.rows.filter(function (r) { return r.draft && r.bad; });
    return fitList(S, f.rows.filter(function (r) { return f.sendable.indexOf(r.round) >= 0; }), "Sends: " + cap1(groupsText(f.sendable)), "ok") +
      fitList(S, stays, "Stays here as drafts, Not sent: " + cap1(groupsText(stays.map(function (r) { return r.round; }))), "wn", true);
  }
  // the pop-up Submit opens when a group won't fit: what is wrong, what Submit would send and what stays (with every bid), and the ways out. A cap that
  // couldn't be verified (Keith 2026-12-09): "Try again" first; "Submit anyway" is the one explicit confirmation, and never sends a group that doesn't fit.
  function fitPop(S, f) {
    var m = S.mk, ps = f.problems, held = ps.filter(function (r) { return !r.draft; }), drafts = ps.filter(function (r) { return r.draft; }), n = f.sendable.length, off = m.busy ? " disabled" : "";
    var unv = f.unverified && !m.capOk, unvRows = f.rows.filter(function (r) { return r.unv && !r.old; });
    var body = ps.map(function (r) { return "<p><b>Group " + r.round + "</b>" + (r.draft && !r.held ? "" : r.draft ? " (saved on MFL; your change is not)" : " (saved on MFL)") + ". " + esc(r.lines.join(" ")) + "</p>"; }).join("");
    var out = '<h2 id="mkfit-t">' + esc(fitTitle(ps)) + "</h2>" + body + '<p class="mu">' + esc("MFL may reject a group that doesn’t fit when waivers run.") + "</p>" +
      (held.length ? '<p class="mkfitsum">' + esc(cap1(groupsText(held.map(function (r) { return r.round; }))) + (held.length === 1 ? " stays" : " stay") + " saved on MFL unless you withdraw " + (held.length === 1 ? "it." : "them.")) + "</p>" : "") +
      (!n ? '<p class="mkfitsum">Nothing would be sent.</p>' : "") +
      (unv ? '<p class="mkfitsum">Couldn’t verify cap space for ' + esc(groupsText(unvRows.map(function (r) { return r.round; }))) + ". If more than one group wins, MFL may skip a win that no longer fits. A group that doesn’t fit is still not sent.</p>" : "") +
      (f.waiting ? '<p class="mu">Checking cap space…</p>' : "") + fitLists(S, f);
    if (unv) { out += btn("retrypen", "btn pri blk", "", "Try again"); if (n) out += btn("mkfitany", "btn blk", off + (f.waiting ? " disabled" : ""), esc("Submit anyway: " + groupsText(f.sendable))); }
    else if (n) out += btn("mkfitsend", "btn pri blk", off + (f.waiting ? " disabled" : ""), esc("Submit " + groupsText(f.sendable)));
    out += btn("mkfitback", "btn blk", "", "Go back to editing") + '<div class="mu sm">Change the amount, add or change a drop, or move the bid to another group as an alternative.</div>';
    drafts.forEach(function (r) { out += btn("mkfitrm", "btn blk", ' data-v="' + r.round + '"' + off, esc(r.held ? "Undo my changes to Group " + r.round : "Remove Group " + r.round)); });
    held.forEach(function (r) { out += btn("mkfitwd", "btn blk", ' data-v="' + r.round + '"' + off, esc("Withdraw Group " + r.round + " from MFL…")); });
    return '<div class="layer ctrl mkfitl"><div class="scrim" data-act="mkfitback"></div><div class="rm wn mkfit" role="alertdialog" aria-modal="true" aria-labelledby="mkfit-t" tabindex="-1">' + out + "</div></div>";
  }
  // a group MFL holds that wouldn't fit if the groups before it win (the Bids tab, and the screenshot case): said once, with the explicit way to withdraw it
  function fitHeldNote(S, row) {
    return '<div class="mkfitn sm warn"><b>' + esc("Saved on MFL, but it may not fit.") + "</b> " + esc(row.lines.join(" ") + " MFL may reject it when waivers run.") + "<div>" +
      btn("mkdelask", "link", ' data-v="' + row.round + '"' + (S.mk.busy ? " disabled" : ""), esc("Withdraw group " + row.round)) + "</div></div>";
  }
  function rosterLine(S, p) {
    var t = myTeam(S), L = limits(S), max = L && L.roster_size ? int(L.roster_size) : (S.model && S.model.limits.roster) || 0;
    if (!t) return "";
    var frees = freesActive(S, p.drop_pid), n = t.counts.active + (frees ? 0 : 1), over = !frees && max && n > max;
    var txt = frees ? "Roster stays at " + t.counts.active : "Roster goes to " + n + (p.drop_pid ? " (his IR or taxi spot isn’t an active one)" : "");
    return '<div class="mu sm' + (over ? " warn" : "") + '">' + esc(txt) + (over ? " · over the " + max + "-player limit" + (p.drop_pid ? "" : " without a drop") : "") + "</div>";
  }
  // Site review B-02: the same check as the profile's Drop button (cut price, charge season, locked by kickoff), each choice with its cut price;
  // one the check refuses can't be chosen and says why. The 27-player minimum is not a reason here: a drop with a bid or an add is a swap.
  // Sorted by position, then salary (highest first). A drop already in a bid stays selectable as it is, so nothing changes without the owner.
  // Roadmap item 3 (Keith 2026-12-06, "at roster capacity, require an eligible drop"): the first-come add is held when the roster it would leave
  // isn't legal. The worker checks the same before sending (worker/src/add_drop_check.js). Canon §B1: 30 active at most in season; IR and taxi
  // players hold no active spot. Blind bids follow below (N5).
  var ACTIVE_MAX_IN_SEASON = 30, ADD_SALARY = 1000;
  function addMax(S) { var m = rosterMax(S); return m ? Math.min(m, ACTIVE_MAX_IN_SEASON) : ACTIVE_MAX_IN_SEASON; }
  function addNeedsSpot(S) { var t = myTeam(S); return !!t && t.counts.active >= addMax(S); }
  // Decision N5 (Keith 2026-12-07, applying his 2026-08-08 "no 'No drop' when full" rule): at a full roster a new or changed blind bid needs an active
  // player as its drop. A bid MFL already holds as it is (same player, amount and drop, wherever it now sits) stays as it is. Blind bids also run
  // before the contract deadline (canon §B1: 35 until it, 30 from it), so the limit is by date, as Classic's rosterCapMax() has it.
  function bidMax(S, nowMs) {
    var rec = S.intel && S.intel.lcal, today = new Date(nowMs || Date.now()).toISOString().slice(0, 10), dl = "";
    (rec && rec.state === "ok" && rec.data && rec.data.events || []).some(function (e) { if (e && /contract_deadline/i.test(e.event) && /^\d{4}-\d{2}-\d{2}/.test(e.date)) dl = String(e.date).slice(0, 10); return !!dl; });
    return today >= (dl || today.slice(0, 4) + "-09-06") ? 30 : 35;
  }
  function bidNeedsSpot(S) { var t = myTeam(S); return !!t && t.counts.active >= bidMax(S); }
  function onMfl(S, p) {
    var c = S.mk.cart, lists = heldGroups(S).map(function (g) { return g.picks; });
    if (c && c.rounds) Object.keys(c.rounds).forEach(function (k) { lists.push(c.rounds[k].base || []); });
    if (S.mk.bs && S.mk.bs.mfl) lists.push(S.mk.bs.mfl);
    return lists.some(function (l) { return l.some(function (q) { return String(q.add_pid) === String(p.add_pid) && int(q.bid_dollars) === int(p.bid_dollars) && String(q.drop_pid || "") === String(p.drop_pid || ""); }); });
  }
  function bidNeedsDrop(S, p) { return bidNeedsSpot(S) && !freesActive(S, p.drop_pid) && !onMfl(S, p); }
  // every bid being sent that still needs a drop: [{ round, pid }]
  function bidsMissingDrop(S, groups) {
    var out = [];
    groups.forEach(function (g) { g.picks.forEach(function (p) { if (bidNeedsDrop(S, p)) out.push({ round: g.round, pid: String(p.add_pid) }); }); });
    return out;
  }
  // "" when the add can be sent; otherwise the one line that says why not
  function addBlock(S, drop) {
    if (addNeedsSpot(S) && !freesActive(S, drop)) return "Pick an active player to drop.";
    var c = capNow(S), r = dropRelief(S, drop);
    if (c == null || (r && r.unknown)) return "";
    var added = ADD_SALARY - (r ? r.freed - r.cut : 0);
    return added > 0 && added > c ? "Not enough cap room for this add." : "";
  }
  // This season's cap space now and after a roster move: { now, after } (after null when his figures aren't known); null when the cap isn't read
  function moveCap(S, p, act) {
    var c = capNow(S); if (c == null || !p) return null;
    if (act === "drop_player") { var r = dropRelief(S, p.id); return { now: c, after: r && !r.unknown ? c + r.freed - r.cut : null }; }
    var sal = p.salary == null ? NaN : Number(p.salary);
    var d = act === "deactivate_ir" ? sal / 2 : act === "activate_ir" ? -sal / 2 : act === "demote_taxi" ? sal : act === "promote_taxi" ? -sal : NaN;
    return { now: c, after: isFinite(d) ? c + d : null };
  }
  function moveCapText(S, p, act) {
    var m = moveCap(S, p, act);
    return !m ? "" : m.after == null ? "Cap space " + money$(m.now) + " · after: not known" : "Cap space " + money$(m.now) + " → " + money$(m.after);
  }
  var POS_SORT = { QB: 1, RB: 2, WR: 3, TE: 4, PK: 5, PN: 6, DL: 7, LB: 8, DB: 9 };
  function dropSelect(S, act, i, cur, needSpot) {
    var t = myTeam(S), chk = S.dropCheck;
    var mine = t ? t.players.filter(function (p) { return p.status === "active" || p.status === "ir" || p.status === "taxi"; }) : [];
    var opts = '<option value="">' + (needSpot ? "Choose who to drop" : "No drop") + "</option>" + mine.sort(function (a, b) { return (POS_SORT[a.pos] || 99) - (POS_SORT[b.pos] || 99) || (Number(b.salary) || 0) - (Number(a.salary) || 0) || a.name.localeCompare(b.name); }).map(function (p) {
      var sel = String(cur) === String(p.id), dc = chk ? chk(S, p, true) : null;
      var noSpot = !!needSpot && p.status !== "active";
      var tail = noSpot ? " · opens no spot" : dc && dc.ok ? " · cut " + (dc.exempt ? "$0" : k$(dc.penalty)) : dc ? " · " + (dc.short || dc.why).replace(/\.$/, "") : "";
      return '<option value="' + esc(p.id) + '"' + (sel ? " selected" : "") + ((noSpot || (dc && !dc.ok)) && !sel ? " disabled" : "") + ">" + esc("Drop " + p.name + " " + posText(p.pos) + (p.status !== "active" ? " (" + p.status.toUpperCase() + ")" : "") + tail) + "</option>";
    }).join("");
    return '<select class="mksel" data-act="' + act + '"' + (i == null ? "" : ' data-i="' + i + '"') + ' aria-label="Who to drop">' + opts + "</select>";
  }
  // Keith 2026-12-04 ruling (#1503, one screen): build every bid here and finish here. Submit to MFL sends every changed group in ONE request;
  // + Add another player searches free agents in place. Leaving with unsent changes asks first (app.js). Nothing unsent is listed anywhere else.
  function cutsLine(S) { var c = S.penalty && S.penalty.cuts; return c ? '<div class="mu sm warn mkcuts">' + esc(c.why) + "</div>" : ""; }   // offseason cuts: said once on the sheet
  function nameBid(S, p) { var y = info(S, p.add_pid); return (y ? y.name : p.add_pid) + " " + k$(p.bid_dollars); }
  function bidSheet(S) {
    var m = S.mk, bs = m.bs, x = bs && bs.pid ? info(S, bs.pid) : null, snap = cartSnapshot(S), n = Object.keys(snap).length;
    var groups = planGroups(S).map(function (g) { var d = snap[String(g.round)]; return d ? { round: g.round, picks: d.work, draft: true, stale: !!(m.cart && m.cart.rounds && m.cart.rounds[String(g.round)] && m.cart.rounds[String(g.round)].stale) } : g; });
    if (bs && bs.where === "new" && snap[String(bs.round)] && !groups.some(function (g) { return g.round === bs.round; })) groups.push({ round: bs.round, picks: snap[String(bs.round)].work, draft: true });
    groups.sort(function (a, b) { return a.round - b.round; });
    var title = x ? "Bid · " + x.name : bs && bs.copiedFrom ? "Copy of group " + bs.copiedFrom : bs && bs.round ? "Edit group " + bs.round : "Your bids", out = "";
    // Keith 2026-12-09: every group judged in round order against the groups before it (roster and cap), on every redraw, so an edit to an earlier group
    // shows on the later ones at once
    var fit = fitAll(S), fr = {}; fit.rows.forEach(function (r) { fr[r.round] = r; });
    if (m.fitAsk && !fit.problems.length) m.fitAsk = false;   // what was asked about no longer applies (an edit, or the cut prices arrived): nothing is asked until Submit is tapped again
    if (m.leave) out += '<div class="card hl mkleave"><b>You have bids that aren’t on MFL yet.</b><div class="ex">Submit them now, or discard them. Nothing is kept once you leave.</div>' +
      btn("mkleavesubmit", "btn pri blk", m.busy ? " disabled" : "", "Submit to MFL") + btn("mkleavediscard", "btn blk", "", "Discard") + btn("mkleavestay", "btn blk", "", "Keep editing") + "</div>";
    if (m.restored && n) out += '<div class="card hl"><b>These bids were never sent to MFL.</b><div class="ex">You started them earlier and didn’t submit. Submit them now or discard them.</div></div>';
    var shownGroups = groups.filter(function (g) { return g.picks.length || g.draft; });
    if (shownGroups.length) out += '<div class="mkh">Your bids</div>' + shownGroups.map(function (g) {
      var editing = bs && bs.round === g.round && bs.where;
      var f = fr[g.round], fitNote = !f ? "" : f.bad ? '<span class="sm warn mkfitn">' + esc((g.draft ? "" : "Saved on MFL. ") + f.lines.join(" ")) + "</span>" : f.wait && g.draft ? '<span class="mu sm">Checking cap space…</span>' : "";
      return '<div class="mkgrow' + (g.draft ? " mkdraft" : "") + '"><span class="in"><b>Group ' + g.round + "</b>" + (g.draft ? ' <span class="mknotsent">' + (f && f.bad ? "Not sent" : "Not sent yet") + "</span>" : "") +
        '<span class="mu sm">' + esc(g.picks.length ? g.picks.map(function (p) { return nameBid(S, p); }).join(" · ") : "Withdraw this group") + "</span>" + fitNote +
        (g.stale ? '<span class="sm warn">Changed on MFL since you started it. Review before you submit.</span>' : "") + "</span>" +
        (g.stale ? btn("mkcartfix", "link", ' data-v="' + g.round + '"', "Review") : editing ? '<span class="mu sm">Editing</span>' : btn("mkedit", "link", ' data-v="' + g.round + '"', "Edit")) + "</div>";
    }).join("");
    if (bs && bs.pid) {
      var choose = groups.filter(function (g) { return g.picks.length && !(bs.where === "new" && g.round === bs.round); }), nr = newRound(S), opts = '<option value=""' + (bs.where ? "" : " selected") + ">Choose a group…</option>" + choose.map(function (g) {
        return '<option value="' + g.round + '"' + (bs.where === String(g.round) ? " selected" : "") + ">Group " + g.round + " - Add conditional</option>";
      }).join("") + (nr ? '<option value="new"' + (bs.where === "new" ? " selected" : "") + ">Group " + nr + " - New Bid</option>" : "");
      out += choose.length ? '<label class="mkh" for="mkwhere">Where does this bid go?</label><select id="mkwhere" class="mksel" data-act="mkwhere">' + opts + "</select>" : '<div class="mu sm">Your first bid: its own group.</div>';
      if (!nr && !bs.where) out += '<div class="mu sm">All ' + (limits(S) ? limits(S).max_rounds : 8) + " groups are in use, so it can only join one.</div>";
    }
    if (bs && bs.where) {
      out += '<div class="mkh">Group ' + bs.round + (bs.where === "new" ? " (new" + (bs.copiedFrom ? ", a copy of group " + bs.copiedFrom : "") + ")" : "") + "</div>";
      out += bs.work.length ? bs.work.map(function (p, i) {
        var y = info(S, p.add_pid);
        return '<div class="mkb"><div class="mkbt"><b>' + (i + 1) + ". " + esc(y ? y.name : "Player " + p.add_pid) + "</b> " + esc(y ? posText(y.pos) : "") + (p.isNew ? ' <span class="pill">New</span>' : "") +
          '<span class="mkmv">' + btn("mkmv", "ib", ' data-i="' + i + '" data-v="-1" aria-label="Move up"' + (i ? "" : " disabled"), "▲") + btn("mkmv", "ib", ' data-i="' + i + '" data-v="1" aria-label="Move down"' + (i < bs.work.length - 1 ? "" : " disabled"), "▼") +
          btn("mkrm", "ib", ' data-i="' + i + '" aria-label="Withdraw this bid"', "✕") + "</span></div>" +
          '<div class="mkbr">' + btn("mkamt", "ib", ' data-i="' + i + '" data-v="-1" aria-label="Lower bid"', "−") + '<span class="trcapbox">$<input class="mkamtin" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" value="' + Math.round(p.bid_dollars / 1000) + '" data-i="' + i + '" aria-label="Bid in thousands">K</span>' +
          btn("mkamt", "ib", ' data-i="' + i + '" data-v="1" aria-label="Raise bid"', "+") + dropSelect(S, "mkdrop", i, p.drop_pid, bidNeedsSpot(S) && !onMfl(S, p)) + "</div>" + moveSelect(S, bs, i) + capLine(S, p.bid_dollars, p.drop_pid) + dropLine(S, p.drop_pid) + capBlockLine(S, p) +
          (bidNeedsDrop(S, p) ? '<div class="sm warn mkneed"><b>Pick an active player to drop.</b></div>' : "") + "</div>";
      }).join("") : '<div class="mu sm">Every bid in this group is withdrawn.</div>';
      if (bs.where !== "new" && !samePicks(bs.base, bs.mfl)) out += '<div class="mu sm">' + esc(bs.mfl.length ? "On MFL now: " + bs.mfl.map(function (p) { return nameBid(S, p); }).join(" · ") : "Not on MFL yet: this group is new.") + "</div>";
      out += '<div class="ex">' + (bs.where === "new" ? "A separate pickup: it can win along with your other groups." : "Only one bid in this group can win. MFL tries them in this order.") + "</div>";
    }
    // the whole plan's roster and cap check (every group on MFL with the screen's changes in place)
    var plan = groups.filter(function (g) { return g.picks.length; }).map(function (g) { return { round: g.round, picks: g.picks }; });
    if (plan.length) out += rosterCheck(S, plan);
    if (bs && bs.noRun) out += '<div class="sm warn">The next waiver run isn’t known yet, so bids can’t be sent right now. Try again in a moment.</div>';
    var sent = Object.keys(snap).map(function (k) { return { round: int(k), picks: snap[k].work }; }), cc = capCheck(S, sent, planWithSheet(S));
    if (cc.blocked.length) out += '<div class="card hl warn mkcapblock"><b>' + esc(cc.blocked.length === 1 ? "1 bid can never fit your cap." : cc.blocked.length + " bids can never fit your cap.") + "</b><div class=\"ex\">" +
      esc(cc.blocked.map(function (b) { var y = info(S, b.pid); return (y ? y.name : "Player " + b.pid) + " (group " + b.round + "): " + k$(b.over) + " over your " + k$(cc.room) + " cap room" + (b.drop ? ", even with " + b.drop + "’s drop" : " with no drop"); }).join(" · ")) +
      ". Lower the bid or choose a bigger drop. MFL wouldn’t award it." + (fit.sendable.length ? " Groups that fit can still be sent." : "") + "</div></div>";
    else if (cc.room == null && n) out += (S.bg && S.bg.state === "loading" ? '<div class="mu sm mkcapq">Checking cap space…</div>' : gapLine("no", true)) + '<div class="mu sm">Submit asks you to confirm first. MFL applies its hard cap when waivers run.</div>';
    else if (cc.gap === "no" && n) out += '<div class="mu sm">Submit asks you to confirm first. MFL applies its hard cap when waivers run.</div>';
    // Keith 2026-12-09: a cap that is verified over is the pop-up's (below), and cut prices still loading hold Submit; the 2026-12-04 one-time question
    // stays only for a cap that couldn't be verified (a cut price that can't be had), as before
    if (m.capAsk && fit.unverified && !m.capOk) out += '<div class="card hl mkcapask"><b>Couldn’t verify cap space.</b><div class="ex">If more than one group wins, MFL may skip a win that no longer fits. A group that doesn’t fit is still not sent.</div>' + fitLists(S, fit) +
      btn("retrypen", "btn pri blk", "", "Try again") + btn("mkcapyes", "btn blk", m.busy || !fit.sendable.length ? " disabled" : "", esc("Submit anyway: " + groupsText(fit.sendable))) + btn("mkcapno", "btn blk", "", "Go back") + "</div>";
    // N5 (Keith 2026-12-09): a bid without the drop it needs holds its own group (Not sent, with the reason on the group); the bid being edited says so beside it
    var need = bidsMissingDrop(S, sent);
    var stale = groups.some(function (g) { return g.stale; }), can = n > 0 && !stale && !m.busy && !(bs && bs.pid && !bs.where) && !fit.waiting;
    if (n && fit.waiting) out += '<div class="mu sm mkcapq">Checking cap space…</div>';
    if (n && fit.backs.length) out += '<div class="sm warn mkfitn">' + esc("Not sent: " + groupsText(fit.backs) + ". Tap Submit to see why.") + "</div>";
    out += cutsLine(S);
    out += btn("mksubmit", "btn pri blk", can ? "" : " disabled", esc(m.busy ? "Sending…" : n ? (fit.backs.length && !fit.sendable.length ? "Nothing fits yet · tap to see why" : "Submit to MFL (" + (fit.backs.length ? fit.sendable.length + " of " + n : n) + (n === 1 ? " group)" : " groups)")) : "Submit to MFL"));
    out += btn("mkaddmore", "btn blk", m.busy || (bs && bs.pid && !bs.where) ? " disabled" : "", "+ Add another player");
    out += '<div class="mu sm ctr">' + (n ? "Not on MFL until you tap Submit to MFL." : "Nothing changed yet.") + "</div>" + btn("mkclose", "btn blk", "", n ? "Close" : "Cancel");
    return sheet(title, out) + (m.fitAsk && fit.problems.length ? fitPop(S, fit) : "");
  }
  // Keith 2026-12-09 ("move the bid into another group as an alternative"): a bid on the open group goes to another group (only one bid in a group can win)
  // or to a new one; the player can't already be in the group it goes to
  function otherNewRound(S, bs) { var L = limits(S), max = L && L.max_rounds ? int(L.max_rounds) : 8, used = usedRounds(S); for (var r = 1; r <= max; r++) if (used.indexOf(r) < 0 && r !== bs.round) return r; return 0; }
  function moveTargets(S, bs, i) {
    var p = bs && bs.work[i]; if (!p || !bs.where) return [];
    var out = planGroups(S).filter(function (g) { return g.round !== bs.round && g.picks.length && !g.picks.some(function (q) { return String(q.add_pid) === String(p.add_pid); }); }).map(function (g) { return { v: String(g.round), label: "Group " + g.round + " · as an alternative" }; });
    var nr = bs.work.length > 1 ? otherNewRound(S, bs) : 0;
    if (nr) out.push({ v: "new", label: "A new group (" + nr + ")" });
    return out;
  }
  function moveSelect(S, bs, i) {
    var t = moveTargets(S, bs, i); if (!t.length) return "";
    return '<select class="mksel mkmovesel" data-act="mkmove" data-i="' + i + '" aria-label="Move this bid to another group"><option value="">Move to another group…</option>' + t.map(function (o) { return '<option value="' + o.v + '">' + esc(o.label) + "</option>"; }).join("") + "</select>";
  }
  function addSheet(S) {
    var ad = S.mk.ad, x = info(S, ad.pid), block = addBlock(S, ad.drop);
    var out = '<div class="ex">' + esc((x ? posText(x.pos) + " · " + (x.club || "FA") + " · " : "") + "$1K · 1 year · first come, first served") + "</div>" +
      dropSelect(S, "mkadddrop", null, ad.drop, addNeedsSpot(S)) + cutsLine(S) + rosterLine(S, { drop_pid: ad.drop }) + capLine(S, ADD_SALARY, ad.drop, " after this add") + dropLine(S, ad.drop) +
      (ad.drop ? '<div class="mu sm">A drop can’t be undone.</div>' : "") + (block ? '<div class="sm warn"><b>' + esc(block) + "</b></div>" : "") +
      btn("mkaddsend", "btn pri blk", S.mk.busy || block ? " disabled" : "", S.mk.busy ? "Adding…" : "Add now") + btn("mkclose", "btn blk", "", "Cancel");
    return sheet("Add · " + (x ? x.name : "Player " + ad.pid), out);
  }
  // Market R14 (Keith 2026-11-28: "the player card should be the same player card used throughout the site"): a free agent opens the shared profile;
  // this block sits where a rostered player's Actions go: the week's projection, this season, trending, the window and one Bid / Add button.
  function profileBlock(S, p) {
    var pid = String(p.id), x = info(S, pid), a = action(S, pid), av = availability(S, x), wk = S.model && S.model.week;
    var facts = [];
    if (x) facts.push((wk ? "Week " + wk + " " : "") + (S.mk.proj.state === "ok" ? "projection " + (x.proj != null ? f1(x.proj) : "—") : "projection " + (S.mk.proj.state === "error" ? "n/a" : "…")) + " · " + stat(S, x));
    if (x && x.hot != null) facts.push("▲ " + Math.round(x.hot) + "% of MFL leagues added him this week");
    if (a.held) facts.push("Your bid is in group " + a.held + ".");
    var line = av && av.headline ? av.headline : a.why || "";
    var signed = !!(S.me && S.me.signedIn);
    return '<div class="pact"><div class="lbl">Free agent</div>' + facts.map(function (f) { return '<div class="ex">' + esc(f) + "</div>"; }).join("") + (line ? '<div class="ex">' + esc(line) + "</div>" : "") +
      (!signed ? '<div class="ex">' + F.signIn("bid or add") + "</div>" :
        a.kind === "bid" || a.kind === "add" ? btn("mkgo", "btn pri blk", ' data-pid="' + esc(pid) + '"', a.kind === "add" ? "Add now" : a.held ? "Edit bid" : "Bid") : '<div class="mkbadge">' + esc(a.badge) + "</div>") + "</div>";
  }
  function colsInfo(S) {
    var wk = S.model && S.model.week;
    return sheet("Columns", kvs([["Proj", "MFL’s projection for " + (wk ? "Week " + wk : "this week") + "."], ["Season", "His points in finished weeks, the same total Team › Performance shows. A week still being played isn’t in it."],
      ["PPG", "Season points divided by the finished weeks with a recorded score (a 0.0 counts). Sorting by PPG ranks players with at least half the finished weeks first."],
      ["Added", "Shown when sorting by Most added: the share of all MFL leagues, not just UPS, that added the player this week. MFL lists only its most-added players."],
      ["(MFL D 3rd)", "MFL’s own rank of the opponent’s defense against the pass (QB, WR, TE) or the run (RB) this week. 1st is MFL’s best defense, the hardest matchup: red is hard, green is easy. MFL doesn’t say how it ranks. The player card’s Schedule uses a different measure: UPS points allowed per game, where 1st allows the most."], ["✓", "Your bid on him is in a group."], ["▲6% added", "The share of all MFL leagues, not just UPS, that added him this week."], ["Dashed +", "Can’t be claimed now. Tap for why."]]) + btn("mkclose", "btn blk", "", "Close"));
  }
  function kvs(rows) { return '<div class="kv">' + rows.map(function (r) { return "<b>" + esc(r[0]) + "</b><span>" + esc(r[1]) + "</span>"; }).join("") + "</div>"; }
  function hotInfo() {
    return sheet("Trending adds", '<div class="ex">Most-added players across all MFL leagues this week, not just UPS. Only free agents here are shown.</div>' + btn("mkclose", "btn blk", "", "Close"));
  }
  function sheet(title, body) {
    return '<div class="layer"><div class="scrim" data-act="mkclose"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(title) + '" tabindex="-1"><div class="grab"></div><div class="top"><h3>' + esc(title) + "</h3></div>" + body + "</div></div>";
  }
  function layer(S) {
    if (S.sheet === "mkbid" && (S.mk.bs || unsent(S) || S.mk.restored)) return bidSheet(S);
    if (S.sheet === "mkadd" && S.mk.ad) return addSheet(S);
    if (S.sheet === "mkhot") return hotInfo();
    if (S.sheet === "mkcols") return colsInfo(S);
    return "";
  }

  // ---- edits to the bid sheet ----
  function move(bs, i, d) { var j = i + d; if (i < 0 || j < 0 || i >= bs.work.length || j >= bs.work.length) return; var t = bs.work[i]; bs.work[i] = bs.work[j]; bs.work[j] = t; }
  function amount(bs, i, d) { var p = bs.work[i]; if (!p) return; p.bid_dollars = Math.max(bs.min, Math.min(999000, p.bid_dollars + d * bs.step)); }
  function typed(bs, i, raw) { var p = bs.work[i]; if (!p) return; var n = int(String(raw || "").replace(/\D/g, "")); p.bid_dollars = Math.max(bs.min, Math.min(999000, n * 1000)); }
  function wire(work) { return work.map(function (p) { return { add_pid: String(p.add_pid), bid_dollars: int(p.bid_dollars), drop_pid: p.drop_pid ? String(p.drop_pid) : "" }; }); }

  // ---- what came back ----
  // A3 (Keith 2026-11-30 design review): an answer the app knows gets a fixed sentence; anything else gets the plain default, never MFL's or the
  // worker's raw text (codes, JSON, an MFL error page). A worker message is shown only when it is already a plain sentence (format.js ownerSentence).
  // why a send was not accepted, in words (item 6: format.js writeOutcome decides what kind of failure it was)
  function why(r, dflt) {
    var b = (r && r.body) || {};
    if (b.error === "waivers_inapp_disabled") return "Bids are off right now.";
    var o = F.writeOutcome(r);
    if (o.kind === "unsure") return dflt || "The UPS server didn’t give a clear answer.";
    return o.reason || dflt || "No reason was given. Check MFL before you try again.";
  }
  // a failed add or bid: unknown, never sent, or refused (nothing changed)
  function notAccepted(r) {
    var o = F.writeOutcome(r);
    return o.kind === "unsure" ? { state: "unconfirmed", unsure: true } : { state: "refused", sent: o.kind === "refused", reason: why(r) };
  }

  // A group's answer from /api/waivers/bbid-plan, judged against what the owner sent (`want`, in order).
  function bidOutcome(r, round, want) {
    var b = (r && r.body) || {};
    if (r && r.ok && b.ok) {
      if (b.verify_known && b.verified && Array.isArray(b.verified.rounds)) {
        var got = picksOf(pendRounds({ known: true, rounds: b.verified.rounds }), round);
        return samePicks(got, want) ? { state: "confirmed" } : { state: "different" };
      }
      return { state: "unconfirmed" };
    }
    if (b.error === "verify_mismatch") return { state: "different" };
    return notAccepted(r);
  }
  function addOutcome(r) {
    var b = (r && r.body) || {};
    if (r && r.ok && b.ok) return b.verified === true ? { state: "confirmed" } : { state: "unconfirmed" };
    if (b.error === "verify_mismatch") return { state: "different" };
    return notAccepted(r);
  }

  return { fresh: fresh, screen: screen, layer: layer, faIds: faIds, hotList: hotList, coldList: coldList, pendRounds: pendRounds, picksOf: picksOf, samePicks: samePicks,
    gameLine: gameLine, addBlock: addBlock, bidsMissingDrop: bidsMissingDrop, bidMax: bidMax, moveCap: moveCap, moveCapText: moveCapText, short: short, projMap: projMap, profileBlock: profileBlock, worstCase: worstCase, groupsWith: groupsWith, rosterCheck: rosterCheck, pool: pool, trending: trending, action: action, availability: availability, windowLine: windowLine, openBid: openBid, chooseWhere: chooseWhere, changed: changed,
    move: move, amount: amount, typed: typed, wire: wire, why: why, bidOutcome: bidOutcome, addOutcome: addOutcome, info: info, UPS_POS: UPS_POS, GROUPS: GROUPS, pad4: pad4,
    cartRounds: cartRounds, draftOf: draftOf, planGroups: planGroups, cartPut: cartPut, cartStale: cartStale, cartRebase: cartRebase, cartGrade: cartGrade, cartSnapshot: cartSnapshot, unsent: unsent, capCheck: capCheck, needsPrices: needsPrices, planWithSheet: planWithSheet, copyBid: copyBid, fitAll: fitAll, fitPlan: fitPlan, fitGroups: fitGroups, usd: usd, groupsText: groupsText, moveTargets: moveTargets };
});
