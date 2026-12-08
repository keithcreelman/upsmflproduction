/* UPS 2027 League › Transactions. TEST TARGET ONLY. Keith 2026-11-28: "Transactions next"; "Owner comments are perfectly fine".
   Source: MFL's transactions export for the season (one read, kept two minutes). Shown: trades (both sides, picks and cap money labeled exactly as
   the trade screens label them, and the owners' comments), blind-bid waiver wins with the bid, free-agent adds and drops, auction wins with the
   price, IR and taxi moves. Not shown: MFL's system rows (lock / unlock, the waiver-run marker, commissioner roster loads), auction bids and
   nominations, and submitted blind bids (a bid is not a move until it wins). Read positionally by type, as the Worker reads them (shapes confirmed
   2026-08-16 against every stored row): FREE_AGENT "added,|dropped,", BBID_WAIVER "added,|bid|dropped,", AUCTION_WON "player|price|".
   CONTRACT MOVES (Keith 2026-12-08, "A" on #1701): extensions, MYAC, MYM, tags and restructures from the UPS contract log (the Worker's public
   /admin/contract-submissions read, the one the Front Office's Contract Log uses), mixed into All by date and listed under a Contracts chip with its
   own second row. Only deals that still stand are shown: a commissioner revert removes the deal it put back (and never reads as an extension), a
   voided restructure is left out, and a tag shows only while its newest tag / untag record is a tag. A later restructure does NOT remove an earlier
   one: both were made. The log is what UPS recorded; a change typed straight into MFL is not in it.
   This file only draws; it has no network code. */
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(req ? require("./format.js") : root.UPS2027.format, req ? require("./contract.js") : root.UPS2027.contract);
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.transactions = api; }
})(typeof self !== "undefined" ? self : this, function (F, C) {
  "use strict";
  var esc = F.esc;
  function arr(x) { return x == null ? [] : Array.isArray(x) ? x : [x]; }
  function pad4(x) { var s = String(x == null ? "" : x).replace(/\D/g, ""); return s ? ("0000" + s).slice(-4) : ""; }
  function ids(s) { return String(s || "").split(",").map(function (x) { return x.trim(); }).filter(function (x) { return /^\d{3,6}$/.test(x); }); }
  function toks(s) { return String(s || "").split(",").map(function (x) { return x.trim().toUpperCase(); }).filter(function (x) { return x && !/^BB_0*(\.0+)?$/.test(x); }); }
  function btn(a, cls, attrs, label) { return '<button class="' + cls + '" data-act="' + a + '"' + attrs + ">" + label + "</button>"; }
  function fresh() { return { f: "all", fid: "", sub: "all" }; }

  var KIND = { TRADE: "trade", BBID_WAIVER: "waiver", WAIVER: "waiver", FREE_AGENT: "waiver", AUCTION_WON: "auction", IR: "irtaxi", TAXI: "irtaxi" };
  // MFL's export -> moves, newest first: { kind, type, at, fid, fid2, add, drop, bid, gave1, gave2, comments, irOn, irOff, up, down }
  function parse(raw) {
    var out = [];
    arr(raw && raw.transactions && raw.transactions.transaction).forEach(function (t) {
      var type = String(t && t.type || "").toUpperCase(), kind = KIND[type]; if (!kind) return;
      var m = { kind: kind, type: type, at: parseInt(t.timestamp, 10) || 0, fid: pad4(t.franchise), comments: String(t.comments || "").trim() };
      var p = String(t.transaction || "").split("|");
      if (type === "TRADE") { m.fid2 = pad4(t.franchise2); m.gave1 = toks(t.franchise1_gave_up); m.gave2 = toks(t.franchise2_gave_up); }
      else if (type === "FREE_AGENT") { m.add = ids(p[0]); m.drop = ids(p[1]); }
      else if (type === "BBID_WAIVER" || type === "WAIVER") { m.add = ids(p[0]); m.bid = p.length > 2 ? parseFloat(p[1]) : null; m.drop = ids(p.length > 2 ? p[2] : p[1]); }
      else if (type === "AUCTION_WON") { m.add = ids(p[0]); m.bid = parseFloat(p[1]); m.drop = []; }
      else if (type === "IR") { m.irOn = ids(t.deactivated); m.irOff = ids(t.activated); }
      else if (type === "TAXI") { m.down = ids(t.demoted); m.up = ids(t.promoted); }
      if (!m.fid) return;
      out.push(m);
    });
    return out.sort(function (a, b) { return b.at - a.at; });
  }

  var CTYPE = { extension: "ext", myac: "myac", mym: "mym", tag: "tag", restructure: "rst" };
  function stamp(v) {   // the log's times are UTC; a few older rows were written without the zone
    var s = String(v || "").trim().replace(" ", "T");
    if (!s) return 0;
    if (!/(Z|[+-]\d\d:?\d\d)$/i.test(s)) s += "Z";
    var ms = Date.parse(s);
    return isFinite(ms) ? Math.floor(ms / 1000) : 0;
  }
  function num(v) { return v == null || v === "" || typeof v === "boolean" || !isFinite(Number(v)) ? null : Number(v); }
  function sameKey(c) { c = c || {}; return [num(c.salary), num(c.contract_year), String(c.contract_info || "").replace(/\s+/g, "").toLowerCase()].join("~"); }
  // one side of a contract record as the card reads it; anything not recorded stays null (never $0)
  function terms(c) {
    if (!c) return null;
    var p = C.parseSpecial(c.contract_info), by = Object.keys(p.y).map(Number).sort(function (a, b) { return a - b; }).map(function (i) { return { n: i, amount: p.y[i] }; });
    var salary = num(c.salary);
    var t = { salary: salary > 0 ? salary : null, years: num(c.contract_year), tcv: p.tcv != null ? p.tcv : num(c.tcv), gtd: p.gtd != null ? p.gtd : num(c.gtd), by: by };
    return t.salary == null && t.years == null && t.tcv == null && !by.length ? null : t;
  }
  // The UPS contract log -> the moves that still stand, newest first: { kind: "contract", ctype, at, fid, pid, name, season, now, was, side }
  function parseContracts(answer) {
    var rows = arr(answer && answer.submissions).map(function (r) {
      var kind = String(r && r.kind || "").toLowerCase();
      return { r: r || {}, kind: kind, at: stamp(r && r.submitted_at_utc), id: Number(r && r.id) || 0, key: String(r && r.player_id || "").replace(/\D/g, "") + "|" + pad4(r && r.franchise_id),
        revert: /contract-revert/i.test(String(r && r.source || "")), voided: !!String(r && r.voided_at_utc || "").trim(), gone: false, undid: null };
    }).sort(function (a, b) { return (a.at - b.at) || (a.id - b.id); });
    var done = [], tag = {};
    rows.forEach(function (x) {
      if (x.kind === "tag" || x.kind === "untag") { tag[x.key] = x; return; }   // the newest tag / untag record says whether the tag is on
      if (x.revert) {   // put back what this revert replaced: the newest earlier deal (same player and team) whose new terms it undid
        x.gone = true;
        var undone = sameKey(x.r.prior);
        for (var i = done.length - 1; i >= 0; i--) {
          var d = done[i];
          if (d.key !== x.key || d.voided || d.reverted || sameKey(d.r["new"]) !== undone) continue;
          d.reverted = true; x.undid = d;
          if (d.revert && d.undid) d.undid.reverted = false;   // a revert of a revert brings the deal back
          break;
        }
      }
      done.push(x);
    });
    var keep = done.filter(function (x) { return !x.gone && !x.reverted && !x.voided; })
      .concat(Object.keys(tag).map(function (k) { return tag[k]; }).filter(function (x) { return x.kind === "tag" && !x.revert && !x.voided; }));
    var season = String(answer && answer.season || "");
    return keep.map(function (x) {
      var r = x.r, n = r["new"] || {};
      return { kind: "contract", ctype: CTYPE[x.kind] || "", at: x.at, fid: pad4(r.franchise_id), pid: String(r.player_id || "").replace(/\D/g, ""), name: String(r.player_name || ""), season: season,
        now: terms(n), was: x.kind === "tag" ? null : terms(r.prior), side: x.kind === "tag" ? String(n.tag_side || "").toUpperCase() : "" };
    }).filter(function (m) { return m.ctype && m.pid && m.fid; }).sort(function (a, b) { return b.at - a.at; });
  }

  function teams(S) { return S.model ? S.model.teams : []; }
  function teamName(S, fid) { var t = teams(S).filter(function (x) { return x.id === fid; })[0]; return t ? t.name : "Team " + fid; }
  function k$(d) { var n = Number(d) || 0; return "$" + (n >= 1000 ? (Math.round(n / 100) / 10) + "K" : String(n)); }
  // a player as everywhere else: the name opens the shared profile; position and club after it
  function who(S, M, pid) {
    var p = M && M.playerOf ? M.playerOf(S, pid) : null;
    if (!p) return '<span class="mu">Player ' + esc(pid) + "</span>";
    return btn("card", "plk", ' data-pid="' + esc(pid) + '" data-x="1"', esc(p.name)) + ' <small class="mu">' + esc((p.pos || "") + (p.nflTeam ? " · " + F.commonCode(p.nflTeam) : "")) + "</small>";
  }
  function asset(S, M, TR, tok) { return /^\d+$/.test(tok) ? who(S, M, tok) : esc(TR && TR.tokenLabel ? TR.tokenLabel(S, tok) : tok); }
  function line(sign, html) { return '<div class="txl"><span class="txs ' + (sign === "+" ? "ok" : sign === "−" ? "cr" : "") + '" aria-hidden="true">' + sign + "</span><span class=\"in\">" + html + "</span></div>"; }
  var LABEL = { TRADE: "Trade", BBID_WAIVER: "Blind bid", WAIVER: "Waiver", FREE_AGENT: "Free agent", AUCTION_WON: "Auction", IR: "IR", TAXI: "Taxi" };
  function time(at) { return at ? new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }).format(new Date(at * 1000)) + " ET" : ""; }
  function day(at) { return at ? new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric" }).format(new Date(at * 1000)) : "Date unknown"; }

  function card(S, M, TR, m) {
    var head = '<div class="txh"><b>' + esc(m.kind === "trade" ? teamName(S, m.fid) + " ⇄ " + teamName(S, m.fid2) : teamName(S, m.fid)) + '</b><span class="sctag">' + esc(LABEL[m.type] || m.type) + '</span><small class="mu">' + esc(time(m.at)) + "</small></div>";
    var body = "";
    if (m.kind === "trade") {
      body = '<div class="txside"><div class="lps">' + esc(teamName(S, m.fid2)) + " gets</div>" + m.gave1.map(function (t) { return line("+", asset(S, M, TR, t)); }).join("") + "</div>" +
        '<div class="txside"><div class="lps">' + esc(teamName(S, m.fid)) + " gets</div>" + m.gave2.map(function (t) { return line("+", asset(S, M, TR, t)); }).join("") + "</div>" +
        (m.comments ? '<div class="txc">“' + esc(m.comments) + "”</div>" : "");
    } else if (m.kind === "irtaxi") {
      body = (m.irOn || []).map(function (p) { return line("→", who(S, M, p) + ' <span class="mu">to IR</span>'); }).join("") + (m.irOff || []).map(function (p) { return line("←", who(S, M, p) + ' <span class="mu">back from IR</span>'); }).join("") +
        (m.down || []).map(function (p) { return line("→", who(S, M, p) + ' <span class="mu">to taxi</span>'); }).join("") + (m.up || []).map(function (p) { return line("←", who(S, M, p) + ' <span class="mu">up from taxi</span>'); }).join("");
    } else {
      body = (m.add || []).map(function (p) { return line("+", who(S, M, p) + (m.bid != null && isFinite(m.bid) ? ' <b class="nw">' + k$(m.bid) + "</b>" : "")); }).join("") + (m.drop || []).map(function (p) { return line("−", who(S, M, p)); }).join("");
    }
    return '<div class="card txcard">' + head + (body || '<div class="ex">No players listed.</div>') + "</div>";
  }

  var CLABEL = { ext: "Extension", myac: "MYAC", mym: "MYM", tag: "Tag", rst: "Restructure" };
  function yearsLeft(n) { return n == null ? "" : n + (n === 1 ? " year left" : " years left"); }
  function money(d) { return '<b class="nw">' + k$(d) + "</b>"; }
  // "Y1 $14K · Y2 $34K", only when the recorded years are not all the same amount
  function byYear(t) {
    if (!t || t.by.length < 2 || t.by.every(function (y) { return y.amount === t.by[0].amount; })) return "";
    return t.by.map(function (y) { return '<span class="nw">Y' + y.n + " " + k$(y.amount) + "</span>"; }).join(" · ");
  }
  function termLines(label, t, season, full) {
    if (!t) return "";
    var first = [], more = [], split = byYear(t);
    if (t.salary != null) first.push(money(t.salary) + (full && season ? " in " + esc(season) : ""));
    if (t.years != null) first.push('<span class="nw">' + yearsLeft(t.years) + "</span>");
    if (full && t.tcv != null && !(t.years === 1 && t.tcv === t.salary)) more.push('<span class="nw">' + k$(t.tcv) + " total</span>");
    if (full && t.gtd != null) more.push('<span class="nw">' + k$(t.gtd) + " guaranteed</span>");
    return '<div class="txk"><span class="txkl">' + label + '</span><span class="in">' + [first.join(" · "), more.join(" · "), split].filter(function (x) { return x; }).map(function (x) { return '<span class="txkr">' + x + "</span>"; }).join("") + "</span></div>";
  }
  function contractCard(S, M, m) {
    var p = M && M.playerOf ? M.playerOf(S, m.pid) : null;
    var player = p ? who(S, M, m.pid) : m.name ? esc(m.name) : who(S, M, m.pid);
    var side = m.side === "OFFENSE" ? "Offense tag" : m.side === "DEFENSE" ? "Defense tag" : "";
    return '<div class="card txcard"><div class="txh"><b>' + esc(teamName(S, m.fid)) + '</b><span class="sctag">' + CLABEL[m.ctype] + '</span><small class="mu">' + esc(time(m.at)) + "</small></div>" +
      '<div class="txl"><span class="in">' + player + (side ? ' <small class="mu">' + side + "</small>" : "") + "</span></div>" +
      (termLines("New", m.now, m.season, true) || '<div class="ex">Terms not recorded.</div>') + termLines("Was", m.was, m.season, false) + "</div>";
  }

  var FILTERS = [["all", "All"], ["trade", "Trades"], ["waiver", "Adds & drops"], ["irtaxi", "IR & taxi"], ["auction", "Auctions"], ["contract", "Contracts"]];
  var SUBS = [["all", "All"], ["ext", "Extensions"], ["myac", "MYAC"], ["mym", "MYM"], ["tag", "Tags"], ["rst", "Restructures"]];
  function failed(what) { return '<div class="card hl"><b>' + what + " couldn’t be read.</b>" + btn("txretry", "btn blk", "", "Try again") + "</div>"; }
  function body(S, M, TR) {
    if (!S.model) return F.noLeague(S);   // site review C-24
    var X = S.tx || fresh(), r = S.lgd && S.lgd.tx, c = S.lgd && S.lgd.cl;   // c: the contract log read (absent where it was never asked)
    var only = X.f === "contract";
    if (!only && r && r.state === "error") return failed("Transactions");
    if (!only && (!r || r.state !== "ok")) return '<div class="ex pad">Loading transactions…</div>';
    var moves = r && r.state === "ok" ? parse(r.data) : [], deals = c && c.state === "ok" ? parseContracts(c.data) : [], has = {};
    moves.forEach(function (m) { has[m.kind] = true; });
    // the Contracts chip stays while the log is loading or unreadable: "couldn't be read" is never shown as "no contract moves"
    has.contract = !!c && (c.state !== "ok" || deals.length > 0);
    var chip = function (act, v, label, on) { return btn(act, "chipb", ' data-v="' + v + '" aria-pressed="' + on + '"', label); };
    var chips = '<div class="txf" role="group" aria-label="Kind">' + FILTERS.filter(function (f) { return f[0] === "all" || has[f[0]]; }).map(function (f) { return chip("txf", f[0], f[1], X.f === f[0]); }).join("") + "</div>";
    var sub = X.sub || "all";
    if (only && deals.length) {
      var kinds = {}; deals.forEach(function (m) { kinds[m.ctype] = true; });
      chips += '<div class="txf txsub" role="group" aria-label="Contract type">' + SUBS.filter(function (f) { return f[0] === "all" || kinds[f[0]]; }).map(function (f) { return chip("txsub", f[0], f[1], sub === f[0]); }).join("") + "</div>";
    }
    var picker = '<label class="mkh" for="txteam">Team</label><select id="txteam" class="mksel" data-act="txteam"><option value="">All teams</option>' + teams(S).map(function (t) {
      return '<option value="' + esc(t.id) + '"' + (t.id === X.fid ? " selected" : "") + ">" + esc(t.name) + (S.me && S.me.signedIn && S.me.fid === t.id ? " (you)" : "") + "</option>";
    }).join("") + "</select>";
    var top = chips + picker;
    if (only && (!c || c.state === "loading")) return top + '<div class="ex pad">Loading contract moves…</div>';
    if (only && c.state === "error") return top + failed("Contract moves");
    if (X.f === "all" && c && c.state === "error") top += failed("Contract moves");
    else if (X.f === "all" && c && c.state === "loading") top += '<div class="ex">Loading contract moves…</div>';
    if (only) top += '<div class="ex">Reversed deals are left out. A change made directly on MFL may be missing.</div>';
    var all = X.f === "all" ? moves.concat(deals).sort(function (a, b) { return b.at - a.at; }) : only ? deals.filter(function (m) { return sub === "all" || m.ctype === sub; }) : moves.filter(function (m) { return m.kind === X.f; });
    var list = all.filter(function (m) { return !X.fid || m.fid === X.fid || m.fid2 === X.fid; });
    if (!list.length) return top + '<div class="ex pad">No ' + (only ? "contract moves" : "transactions") + (X.f !== "all" || X.fid ? " match." : " yet this season.") + "</div>";
    var h = "", lastDay = "", shown = list.slice(0, X.more ? list.length : 60);
    shown.forEach(function (m) { var d = day(m.at); if (d !== lastDay) { h += '<div class="lps txday">' + esc(d) + "</div>"; lastDay = d; } h += m.kind === "contract" ? contractCard(S, M, m) : card(S, M, TR, m); });
    if (shown.length < list.length) h += btn("txmore", "btn blk", "", "Show all " + list.length);
    return top + h;
  }
  function screen(S, h, M, TR) { return h.scroller(h.header("League", S.model && S.model.week ? "Week " + S.model.week : ""), body(S, M, TR)); }

  return { fresh: fresh, parse: parse, parseContracts: parseContracts, body: body, screen: screen };
});
