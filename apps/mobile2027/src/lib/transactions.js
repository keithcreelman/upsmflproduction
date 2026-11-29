/* UPS 2027 League › Transactions. TEST TARGET ONLY. Keith 2026-11-28: "Transactions next"; "Owner comments are perfectly fine".
   Source: MFL's transactions export for the season (one read, kept two minutes). Shown: trades (both sides, picks and cap money labeled exactly as
   the trade screens label them, and the owners' comments), blind-bid waiver wins with the bid, free-agent adds and drops, auction wins with the
   price, IR and taxi moves. Not shown: MFL's system rows (lock / unlock, the waiver-run marker, commissioner roster loads), auction bids and
   nominations, and submitted blind bids (a bid is not a move until it wins). Read positionally by type, as the Worker reads them (shapes confirmed
   2026-08-16 against every stored row): FREE_AGENT "added,|dropped,", BBID_WAIVER "added,|bid|dropped,", AUCTION_WON "player|price|".
   This file only draws; it has no network code. */
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(req ? require("./format.js") : root.UPS2027.format);
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.transactions = api; }
})(typeof self !== "undefined" ? self : this, function (F) {
  "use strict";
  var esc = F.esc;
  function arr(x) { return x == null ? [] : Array.isArray(x) ? x : [x]; }
  function pad4(x) { var s = String(x == null ? "" : x).replace(/\D/g, ""); return s ? ("0000" + s).slice(-4) : ""; }
  function ids(s) { return String(s || "").split(",").map(function (x) { return x.trim(); }).filter(function (x) { return /^\d{3,6}$/.test(x); }); }
  function toks(s) { return String(s || "").split(",").map(function (x) { return x.trim().toUpperCase(); }).filter(function (x) { return x && !/^BB_0*(\.0+)?$/.test(x); }); }
  function btn(a, cls, attrs, label) { return '<button class="' + cls + '" data-act="' + a + '"' + attrs + ">" + label + "</button>"; }
  function fresh() { return { f: "all", fid: "" }; }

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

  var FILTERS = [["all", "All"], ["trade", "Trades"], ["waiver", "Adds & drops"], ["irtaxi", "IR & taxi"], ["auction", "Auctions"]];
  function body(S, M, TR) {
    if (!S.model) return '<div class="ex pad">Loading the league…</div>';
    var r = S.lgd && S.lgd.tx;
    if (r && r.state === "error") return '<div class="card hl"><b>Transactions couldn’t be read.</b>' + btn("txretry", "btn blk", "", "Try again") + "</div>";
    if (!r || r.state !== "ok") return '<div class="ex pad">Loading transactions…</div>';
    var all = parse(r.data), X = S.tx || fresh(), has = {};
    all.forEach(function (m) { has[m.kind] = true; });
    var chips = '<div class="txf" role="group" aria-label="Kind">' + FILTERS.filter(function (f) { return f[0] === "all" || has[f[0]]; }).map(function (f) {
      return btn("txf", "chipb", ' data-v="' + f[0] + '" aria-pressed="' + (X.f === f[0]) + '"', f[1]);
    }).join("") + "</div>";
    var picker = '<label class="mkh" for="txteam">Team</label><select id="txteam" class="mksel" data-act="txteam"><option value="">All teams</option>' + teams(S).map(function (t) {
      return '<option value="' + esc(t.id) + '"' + (t.id === X.fid ? " selected" : "") + ">" + esc(t.name) + (S.me && S.me.signedIn && S.me.fid === t.id ? " (you)" : "") + "</option>";
    }).join("") + "</select>";
    var list = all.filter(function (m) { return (X.f === "all" || m.kind === X.f) && (!X.fid || m.fid === X.fid || m.fid2 === X.fid); });
    if (!list.length) return chips + picker + '<div class="ex pad">No transactions' + (X.f !== "all" || X.fid ? " match." : " yet this season.") + "</div>";
    var h = "", lastDay = "", shown = list.slice(0, X.more ? list.length : 60);
    shown.forEach(function (m) { var d = day(m.at); if (d !== lastDay) { h += '<div class="lps txday">' + esc(d) + "</div>"; lastDay = d; } h += card(S, M, TR, m); });
    if (shown.length < list.length) h += btn("txmore", "btn blk", "", "Show all " + list.length);
    return chips + picker + h;
  }
  function screen(S, h, M, TR) { return h.scroller(h.header("League", S.model && S.model.week ? "Week " + S.model.week : ""), body(S, M, TR)); }

  return { fresh: fresh, parse: parse, body: body, screen: screen };
});
