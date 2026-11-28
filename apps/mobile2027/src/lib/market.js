/* UPS 2027 Market (R14). TEST TARGET ONLY. Keith 2026-11-28: build the Market brief (PR #1537 comment 7239584569) plus the Trending strip
   (comment 7239673706): "As long as they're free agents for the strip then that's good or based on the filters".
   The design is Keith's 11-18 Market rulings: find layout A (search first, position chips that scroll sideways); one action per player chosen by
   MFL's window (Bid / Add now / a locked badge); conditional bids in groups, shown first; one dropdown chooses an existing group (an alternative,
   only one meant to win) or a new group (a separate pickup); arrows, amount, drop and withdraw on every bid of the chosen group, held ones too;
   one Submit sends only that group, after a fresh read of what MFL holds; the result is read back. No cart, no finalize.
   The baseline is the classic phone app (site/m/views/players.js): the same worker routes and bodies. When a player can be claimed is the worker's
   answer (/api/waivers/availability), never re-derived here. This file only draws and builds; it has no network code. */
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(req ? require("./format.js") : root.UPS2027.format);
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.market = api; }
})(typeof self !== "undefined" ? self : this, function (F) {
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
  var SORTS = [["pts", "Points"], ["ppg", "Per game"], ["hot", "Trending"]];
  var PAGE = 40, STRIP = 15;
  function posText(p) { return p === "PK" ? "K" : p === "PN" ? "P" : p; }
  function inGroup(pos, g) { var G = GROUPS.filter(function (x) { return x[0] === g; })[0]; return !G || !G[2] || G[2].indexOf(pos) >= 0; }
  function first(name) { var n = String(name || ""), i = n.indexOf(", "); return i > 0 ? n.slice(i + 2) + " " + n.slice(0, i) : n; }

  function fresh() {
    return { sub: "find", q: "", pos: "all", sort: "pts", more: 0, st: { state: "idle" }, av: { state: "idle" }, fa: { state: "idle" }, hot: { state: "idle" },
      pts: { state: "idle" }, ppg: { state: "idle" }, pend: { state: "idle" }, p: null, bs: null, ad: null, busy: false };
  }

  // ---- reading the worker's answers ----
  function scoreMap(body) {
    var out = {}, ps = body && body.playerScores;
    arr(ps && ps.playerScore).forEach(function (x) { var s = parseFloat(x && x.score); if (x && x.id != null && isFinite(s)) out[String(x.id)] = s; });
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
  function names(S) { var r = S.intel && S.intel.players; return r && r.state === "ok" && r.data && r.data.byId ? r.data.byId : null; }
  function info(S, pid) {
    var by = names(S), p = by && by[String(pid)], m = S.mk;
    if (!p) return null;
    var pts = m.pts.state === "ok" ? m.pts.data[pid] : null, ppg = m.ppg.state === "ok" ? m.ppg.data[pid] : null, hot = null;
    if (m.hot.state === "ok" && m.hot.data) m.hot.data.some(function (x) { if (x.id === String(pid)) { hot = x.pct; return true; } return false; });
    return { id: String(pid), name: first(p.name), pos: p.pos, club: p.club, pts: pts == null ? null : pts, ppg: ppg == null ? null : ppg, hot: hot };
  }
  function isFree(S, pid) { return S.mk.fa.state === "ok" && !!S.mk.fa.data[String(pid)]; }
  function pool(S) {
    var m = S.mk, by = names(S);
    if (m.fa.state !== "ok" || !by) return null;
    var q = String(m.q || "").trim().toLowerCase(), out = [];
    Object.keys(m.fa.data).forEach(function (id) {
      var x = info(S, id);
      if (!x || !UPS_POS[x.pos] || !inGroup(x.pos, m.pos)) return;
      if (q && x.name.toLowerCase().indexOf(q) < 0 && String((by[id] || {}).name || "").toLowerCase().indexOf(q) < 0) return;
      out.push(x);
    });
    var key = m.sort === "ppg" ? "ppg" : m.sort === "hot" ? "hot" : "pts";
    out.sort(function (a, b) { var av = a[key] == null ? -1 : a[key], bv = b[key] == null ? -1 : b[key]; return bv - av || (b.pts || 0) - (a.pts || 0) || a.name.localeCompare(b.name); });
    return out;
  }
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
  function heldRound(S, pid) {
    var r = S.mk.pend.state === "ok" ? S.mk.pend.data : null, hit = 0;
    (r || []).some(function (g) { return g.picks.some(function (p) { if (p.add_pid === String(pid)) { hit = g.round; return true; } return false; }); });
    return hit;
  }
  function action(S, pid) {
    var st = S.mk.st, x = info(S, pid);
    if (st.state !== "ok") return { kind: "wait", badge: st.state === "error" ? "Can’t confirm" : "Checking…" };
    if (!isFree(S, pid)) return { kind: "no", badge: "Not a free agent" };
    if (st.data.write_enabled !== true) return { kind: "no", badge: "Bids off", why: "In-app bids are switched off right now." };
    var av = availability(S, x), w = windowOf(S) || {};
    if (!av) return { kind: "wait", badge: S.mk.av.state === "error" ? "Can’t confirm" : "Checking…" };
    if (w.mode === "bbid" && av.code === "waivers") return { kind: "bid", label: "Bid", held: heldRound(S, pid), why: av.headline || "" };
    if (w.mode === "fcfs" && av.code === "available_now") return { kind: "add", label: "Add", why: av.headline || "" };
    return { kind: "no", badge: av.badge || "Locked", why: av.headline || "No adds or drops right now." };
  }
  function windowLine(S) {
    var w = windowOf(S);
    if (S.mk.st.state === "error") return "Couldn’t read the waiver window.";
    if (!w) return "Checking the waiver window…";
    if (w.mode === "bbid") return "Blind bids" + (w.next_bbid_run_label ? " · next run " + w.next_bbid_run_label : "");
    if (w.mode === "fcfs") return "First come, first served" + (w.fcfs_closes_label ? " · until " + w.fcfs_closes_label : "");
    return "No adds or drops right now";
  }

  // ---- drawing ----
  function btn(a, cls, attrs, label) { return '<button class="' + cls + '" data-act="' + a + '"' + attrs + ">" + label + "</button>"; }
  function actBtn(S, pid, small) {
    var a = action(S, pid), cls = small ? "mkab sm" : "btn pri blk";
    if (a.kind === "bid" || a.kind === "add") return btn("mkgo", cls, ' data-pid="' + esc(pid) + '"', esc(a.label));
    return '<span class="mkbadge">' + esc(a.badge) + "</span>";
  }
  function stat(x) { return x.pts != null ? (Math.round(x.pts * 10) / 10) + " pts" + (x.ppg != null ? " · " + (Math.round(x.ppg * 10) / 10) + "/g" : "") : "No points yet"; }
  function strip(S) {
    var m = S.mk;
    if (m.hot.state === "loading" || m.hot.state === "idle") return '<div class="mkstrip-h"><b>Trending adds</b></div><div class="mu sm mkpad">Loading…</div>';
    if (m.hot.state === "error" || (m.hot.state === "ok" && !m.hot.data)) return '<div class="mu sm mkpad">Trending unavailable.</div>';
    var list = trending(S);
    if (!list) return "";
    var g = GROUPS.filter(function (x) { return x[0] === m.pos; })[0];
    var head = '<div class="mkstrip-h"><b>Trending adds</b>' + btn("mkhotinfo", "link sm", "", "% of MFL leagues · this week ⓘ") + "</div>";
    if (!list.length) return head + '<div class="mu sm mkpad">No trending free agents' + (m.pos !== "all" ? " at " + esc(g ? g[1] : m.pos) : "") + " this week.</div>";
    return head + '<div class="mkstrip" role="list" aria-label="Trending adds">' + list.map(function (x) {
      return '<div class="mkcard" role="listitem">' + btn("mkp", "mkname", ' data-pid="' + esc(x.id) + '"', esc(x.name)) +
        '<div class="mu sm">' + esc(posText(x.pos) + " · " + (x.club || "FA")) + '</div><div class="mkrow2"><span class="mkup">▲ ' + Math.round(x.hot) + "%</span>" + actBtn(S, x.id, true) + "</div></div>";
    }).join("") + "</div>";
  }
  function chips(S) {
    return '<div class="mkchips" role="group" aria-label="Position">' + GROUPS.map(function (g) {
      return '<button class="chipb" data-act="mkpos" data-v="' + g[0] + '" aria-pressed="' + (S.mk.pos === g[0]) + '">' + g[1] + "</button>";
    }).join("") + "</div>";
  }
  function sorts(S) {
    return '<div class="seg mkseg" role="group" aria-label="Sort">' + SORTS.map(function (s) { return '<button data-act="mksort" data-v="' + s[0] + '" aria-pressed="' + (S.mk.sort === s[0]) + '">' + s[1] + "</button>"; }).join("") + "</div>";
  }
  function row(S, x) {
    var a = action(S, x.id);
    return '<div class="mkr">' + '<div class="in">' + btn("mkp", "mkname", ' data-pid="' + esc(x.id) + '"', esc(x.name)) +
      '<div class="mu sm">' + esc(posText(x.pos) + " · " + (x.club || "FA") + " · " + stat(x)) + (a.held ? " · <b>Bid in group " + a.held + "</b>" : "") + "</div></div>" + actBtn(S, x.id, true) + "</div>";
  }
  function findBody(S) {
    var m = S.mk, list = pool(S), out = strip(S);
    out += '<div class="mkpad"><input id="mkq" type="search" placeholder="Search free agents" autocomplete="off" value="' + esc(m.q) + '" aria-label="Search free agents"></div>' + chips(S) + sorts(S);
    if (m.fa.state === "error") return out + '<div class="card hl"><b>Couldn’t read MFL’s free agents.</b>' + btn("mkretry", "btn blk", "", "Try again") + "</div>";
    if (!list) return out + '<div class="mu ctr sm">Loading free agents…</div>';
    if (!list.length) return out + '<div class="mu ctr sm">No free agents match.</div>';
    var n = PAGE * (m.more + 1);
    return out + '<div class="card rows mkl">' + list.slice(0, n).map(function (x) { return row(S, x); }).join("") + "</div>" +
      (list.length > n ? btn("mkmore", "btn blk", "", "Show " + Math.min(PAGE, list.length - n) + " more") : "") + '<div class="mu ctr sm">' + list.length + " free agents</div>";
  }
  function pickLine(S, p) {
    var x = info(S, p.add_pid), d = p.drop_pid ? (S.model && S.model.byId[p.drop_pid]) : null;
    return '<div class="mkr"><div class="in"><b>' + esc(x ? x.name : "Player " + p.add_pid) + "</b> " + esc(x ? posText(x.pos) : "") + '<div class="mu sm">' + esc(k$(p.bid_dollars)) + " · " + esc(d ? "drop " + d.name : "no drop") + "</div></div></div>";
  }
  function bidsBody(S) {
    var m = S.mk;
    if (!(S.me && S.me.signedIn)) return '<div class="card"><b>Sign in to see your bids.</b><div class="ex">Open the test league home page link on this phone.</div></div>';
    if (m.pend.state === "loading" || m.pend.state === "idle") return '<div class="mu ctr sm">Reading your bids on MFL…</div>';
    if (m.pend.state === "error") return '<div class="card hl"><b>Couldn’t read your bids on MFL.</b><div class="ex">' + esc(m.pend.why || "") + "</div>" + btn("mkretry", "btn blk", "", "Try again") + "</div>";
    var w = windowOf(S), runs = w && w.next_bbid_run_label ? '<div class="mu sm mkpad">Next run ' + esc(w.next_bbid_run_label) + "</div>" : "";
    if (!m.pend.data.length) return runs + '<div class="card"><b>No bids on MFL.</b><div class="ex">Tap Bid on a free agent to start a group.</div></div>';
    return runs + m.pend.data.map(function (g) {
      return '<div class="card rows"><div class="mkgh"><b>Group ' + g.round + "</b>" + btn("mkedit", "link", ' data-v="' + g.round + '"', "Edit group") + "</div>" + g.picks.map(function (p) { return pickLine(S, p); }).join("") + "</div>";
    }).join("") + '<div class="mu sm mkpad">Each group is tried top to bottom; the first bid MFL can award wins and the rest of that group is skipped. Groups don’t outrank each other.</div>';
  }
  function screen(S, h) {
    var m = S.mk, n = m.pend.state === "ok" ? m.pend.data.reduce(function (s, g) { return s + g.picks.length; }, 0) : 0;
    var tabs = '<div class="tabs stk" role="tablist">' + [["find", "Find"], ["bids", "Bids" + (n ? " · " + n : "")]].map(function (t) {
      return '<button role="tab" data-act="mksub" data-v="' + t[0] + '" aria-selected="' + (m.sub === t[0]) + '">' + esc(t[1]) + "</button>";
    }).join("") + "</div>";
    return h.scroller(h.header("Market", windowLine(S)) + tabs, m.sub === "bids" ? bidsBody(S) : findBody(S));
  }

  // ---- the bid sheet: groups first, one dropdown, then the chosen group ----
  function myTeam(S) { return S.me && S.me.signedIn && S.model ? S.model.teams.filter(function (t) { return t.id === S.me.fid; })[0] || null : null; }
  function limits(S) { var s = S.mk.st.state === "ok" ? S.mk.st.data : null; return s && s.limits && s.limits.known ? s.limits : null; }
  function usedRounds(S) { return S.mk.pend.state === "ok" ? S.mk.pend.data.map(function (g) { return g.round; }) : []; }
  function newRound(S) { var L = limits(S), max = L && L.max_rounds ? int(L.max_rounds) : 8, used = usedRounds(S); for (var r = 1; r <= max; r++) if (used.indexOf(r) < 0) return r; return 0; }
  // A new bid sheet for `pid` (null = edit group `round`). The group's picks as MFL holds them are `base`; `work` is what the owner shapes.
  function openBid(S, pid, round) {
    var L = limits(S), min = L && L.bbid_minimum ? int(L.bbid_minimum) : 1000;
    var bs = { pid: pid ? String(pid) : null, round: round || 0, where: round ? String(round) : "", base: [], work: [], min: min, step: L && L.bbid_increment ? int(L.bbid_increment) : 1000, stale: false };
    if (!round && !usedRounds(S).length) { bs.where = "new"; bs.round = newRound(S); }
    chooseWhere(S, bs, bs.where);
    return bs;
  }
  function chooseWhere(S, bs, where) {
    bs.where = where; bs.stale = false;
    if (!where) { bs.round = 0; bs.base = []; bs.work = []; return; }
    bs.round = where === "new" ? newRound(S) : int(where);
    bs.base = where === "new" ? [] : picksOf(S.mk.pend.data, bs.round).map(function (p) { return Object.assign({}, p); });
    bs.work = bs.base.map(function (p) { return Object.assign({}, p); });
    if (bs.pid && !bs.work.some(function (p) { return p.add_pid === bs.pid; })) bs.work.push({ add_pid: bs.pid, bid_dollars: bs.min, drop_pid: "", isNew: true });
  }
  function changed(bs) { return !samePicks(bs.base, bs.work); }
  function rosterLine(S, p) {
    var t = myTeam(S), L = limits(S), max = L && L.roster_size ? int(L.roster_size) : (S.model && S.model.limits.roster) || 0;
    if (!t) return "";
    var n = t.counts.active + (p.drop_pid ? 0 : 1);
    var txt = p.drop_pid ? "Roster stays at " + t.counts.active : "Roster goes to " + n;
    return '<div class="mu sm' + (!p.drop_pid && max && n > max ? " warn" : "") + '">' + esc(txt) + (!p.drop_pid && max && n > max ? " · over the " + max + "-player limit without a drop" : "") + "</div>";
  }
  function dropSelect(S, act, i, cur) {
    var t = myTeam(S);
    var opts = '<option value="">No drop</option>' + (t ? t.players.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).map(function (p) {
      return '<option value="' + esc(p.id) + '"' + (String(cur) === String(p.id) ? " selected" : "") + ">" + esc("Drop " + p.name + " " + p.pos + (p.status !== "active" ? " (" + p.status.toUpperCase() + ")" : "")) + "</option>";
    }).join("") : "");
    return '<select class="mksel" data-act="' + act + '"' + (i == null ? "" : ' data-i="' + i + '"') + ' aria-label="Who to drop">' + opts + "</select>";
  }
  function bidSheet(S) {
    var bs = S.mk.bs, x = bs.pid ? info(S, bs.pid) : null, groups = S.mk.pend.state === "ok" ? S.mk.pend.data : [];
    var title = x ? "Bid · " + x.name : "Edit group " + bs.round, out = "";
    if (groups.length) out += '<div class="mkh">Your groups on MFL</div>' + groups.map(function (g) {
      return '<div class="mu sm">Group ' + g.round + ": " + esc(g.picks.map(function (p) { var y = info(S, p.add_pid); return (y ? y.name : p.add_pid) + " " + k$(p.bid_dollars); }).join(" · ")) + "</div>";
    }).join("");
    if (bs.pid) {
      var nr = newRound(S), opts = '<option value=""' + (bs.where ? "" : " selected") + ">Choose a group…</option>" + groups.map(function (g) {
        return '<option value="' + g.round + '"' + (bs.where === String(g.round) ? " selected" : "") + ">Group " + g.round + " — alternative: only one is meant to win</option>";
      }).join("") + (nr ? '<option value="new"' + (bs.where === "new" ? " selected" : "") + ">New group " + nr + " — a separate pickup</option>" : "");
      out += groups.length ? '<label class="mkh" for="mkwhere">Where does this bid go?</label><select id="mkwhere" class="mksel" data-act="mkwhere">' + opts + "</select>" : '<div class="mu sm">Your first bid: its own group.</div>';
      if (!nr && !bs.where) out += '<div class="mu sm">All ' + (limits(S) ? limits(S).max_rounds : 8) + " groups are in use, so it can only join one.</div>";
    }
    if (bs.where) {
      out += '<div class="mkh">Group ' + bs.round + (bs.where === "new" ? " (new)" : "") + "</div>";
      out += bs.work.length ? bs.work.map(function (p, i) {
        var y = info(S, p.add_pid);
        return '<div class="mkb"><div class="mkbt"><b>' + (i + 1) + ". " + esc(y ? y.name : "Player " + p.add_pid) + "</b> " + esc(y ? posText(y.pos) : "") + (p.isNew ? ' <span class="pill">New</span>' : "") +
          '<span class="mkmv">' + btn("mkmv", "ib", ' data-i="' + i + '" data-v="-1" aria-label="Move up"' + (i ? "" : " disabled"), "▲") + btn("mkmv", "ib", ' data-i="' + i + '" data-v="1" aria-label="Move down"' + (i < bs.work.length - 1 ? "" : " disabled"), "▼") +
          btn("mkrm", "ib", ' data-i="' + i + '" aria-label="Withdraw this bid"', "✕") + "</span></div>" +
          '<div class="mkbr">' + btn("mkamt", "ib", ' data-i="' + i + '" data-v="-1" aria-label="Lower bid"', "−") + '<span class="trcapbox">$<input class="mkamtin" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" value="' + Math.round(p.bid_dollars / 1000) + '" data-i="' + i + '" aria-label="Bid, in thousands">K</span>' +
          btn("mkamt", "ib", ' data-i="' + i + '" data-v="1" aria-label="Raise bid"', "+") + dropSelect(S, "mkdrop", i, p.drop_pid) + "</div>" + rosterLine(S, p) + "</div>";
      }).join("") : '<div class="mu sm">Every bid in this group is withdrawn.</div>';
      out += '<div class="ex">' + (bs.where === "new" ? "Its own group: it can be awarded along with your other groups." : "Tried top to bottom: the first bid MFL can award wins and the rest of this group is skipped.") + "</div>";
    }
    if (bs.stale) out += '<div class="card hl"><b>This group changed on MFL. Nothing was sent.</b>' + btn("mkreload", "btn blk", "", "Reload group and review") + "</div>";
    var can = bs.where && changed(bs) && !bs.stale && !S.mk.busy && bs.round > 0;
    var label = S.mk.busy ? "Sending…" : !bs.work.length && bs.base.length ? "Withdraw group " + bs.round : "Submit group " + (bs.round || "");
    out += btn("mksend", "btn pri blk", can ? "" : " disabled", esc(label)) + btn("mkclose", "btn blk", "", "Cancel");
    return sheet(title, out);
  }
  function addSheet(S) {
    var ad = S.mk.ad, x = info(S, ad.pid);
    var out = '<div class="ex">' + esc((x ? posText(x.pos) + " · " + (x.club || "FA") + " · " : "") + "$1K · 1 year · first come, first served") + "</div>" +
      dropSelect(S, "mkadddrop", null, ad.drop) + rosterLine(S, { drop_pid: ad.drop }) +
      btn("mkaddsend", "btn pri blk", S.mk.busy ? " disabled" : "", S.mk.busy ? "Adding…" : "Add now") + btn("mkclose", "btn blk", "", "Cancel");
    return sheet("Add · " + (x ? x.name : "Player " + ad.pid), out);
  }
  function playerSheet(S) {
    var pid = S.mk.p, x = info(S, pid), a = action(S, pid), av = availability(S, x);
    if (!x) return sheet("Player", '<div class="ex">This player isn’t in MFL’s player list.</div>' + btn("mkclose", "btn blk", "", "Close"));
    var out = '<div class="ex">' + esc(posText(x.pos) + " · " + (x.club || "FA")) + '</div><div class="kvs"><div><span class="mu">This season</span> ' + esc(stat(x)) + "</div>" +
      (x.hot != null ? '<div><span class="mu">Trending</span> ▲ ' + Math.round(x.hot) + "% of MFL leagues added him this week</div>" : "") +
      (a.held ? "<div><b>Your bid is in group " + a.held + ".</b></div>" : "") + "</div>" +
      (av && av.headline ? '<div class="ex">' + esc(av.headline) + "</div>" : a.why ? '<div class="ex">' + esc(a.why) + "</div>" : "") +
      (S.mk.signNote ? '<div class="card hl"><b>Sign in to bid or add.</b><div class="ex">Open the test league home page link on this phone.</div></div>' : "") +
      (a.kind === "bid" || a.kind === "add" ? actBtn(S, pid, false) : '<div class="mkbadge">' + esc(a.badge) + "</div>") + btn("mkclose", "btn blk", "", "Close");
    return sheet(x.name, out);
  }
  function hotInfo() {
    return sheet("Trending adds", '<div class="ex">MFL’s most added players across all its leagues this week, with the share of leagues that added each one. Most are ordinary yearly leagues without individual defenders, so this shows what’s hot league-wide, not what UPS owners are doing. Only players who are free agents here are shown, at the position you picked.</div>' + btn("mkclose", "btn blk", "", "Close"));
  }
  function sheet(title, body) {
    return '<div class="layer"><div class="scrim" data-act="mkclose"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(title) + '" tabindex="-1"><div class="grab"></div><div class="top"><h3>' + esc(title) + "</h3></div>" + body + "</div></div>";
  }
  function layer(S) {
    if (S.sheet === "mkbid" && S.mk.bs) return bidSheet(S);
    if (S.sheet === "mkadd" && S.mk.ad) return addSheet(S);
    if (S.sheet === "mkp" && S.mk.p) return playerSheet(S);
    if (S.sheet === "mkhot") return hotInfo();
    return "";
  }

  // ---- edits to the bid sheet ----
  function move(bs, i, d) { var j = i + d; if (i < 0 || j < 0 || i >= bs.work.length || j >= bs.work.length) return; var t = bs.work[i]; bs.work[i] = bs.work[j]; bs.work[j] = t; }
  function amount(bs, i, d) { var p = bs.work[i]; if (!p) return; p.bid_dollars = Math.max(bs.min, Math.min(999000, p.bid_dollars + d * bs.step)); }
  function typed(bs, i, raw) { var p = bs.work[i]; if (!p) return; var n = int(String(raw || "").replace(/\D/g, "")); p.bid_dollars = Math.max(bs.min, Math.min(999000, n * 1000)); }
  function wire(work) { return work.map(function (p) { return { add_pid: String(p.add_pid), bid_dollars: int(p.bid_dollars), drop_pid: p.drop_pid ? String(p.drop_pid) : "" }; }); }

  // ---- what came back ----
  function why(r, dflt) {
    var b = (r && r.body) || {};
    if (b.error === "MISSING_VIEWER_COOKIE") return "Your sign-in expired. Open the test league home page link again.";
    if (b.error === "waivers_inapp_disabled") return "In-app bids are switched off right now.";
    if (b.error === "FRANCHISE_MISMATCH") return "That sign-in is for a different team.";
    if (b.error === "validation" && Array.isArray(b.details) && b.details.length) return b.details.map(function (d) { return String((d && (d.message || d.code)) || ""); }).filter(Boolean).join(" · ");
    if (b.message) return String(b.message);
    if (b.mfl_response) return String(typeof b.mfl_response === "string" ? b.mfl_response : JSON.stringify(b.mfl_response)).replace(/<\/?error>/gi, "").slice(0, 300);
    if (b.error) return String(b.error);
    return dflt || ("HTTP " + (r && r.status));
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
    return { state: "refused", reason: why(r) };
  }
  function addOutcome(r) {
    var b = (r && r.body) || {};
    if (r && r.ok && b.ok) return b.verified === true ? { state: "confirmed" } : { state: "unconfirmed" };
    if (b.error === "verify_mismatch") return { state: "different" };
    return { state: "refused", reason: why(r) };
  }

  return { fresh: fresh, screen: screen, layer: layer, scoreMap: scoreMap, faIds: faIds, hotList: hotList, pendRounds: pendRounds, picksOf: picksOf, samePicks: samePicks,
    pool: pool, trending: trending, action: action, availability: availability, windowLine: windowLine, openBid: openBid, chooseWhere: chooseWhere, changed: changed,
    move: move, amount: amount, typed: typed, wire: wire, why: why, bidOutcome: bidOutcome, addOutcome: addOutcome, info: info, UPS_POS: UPS_POS, GROUPS: GROUPS, pad4: pad4 };
});
