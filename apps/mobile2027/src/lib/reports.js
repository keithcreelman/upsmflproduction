/* UPS 2027 Reports (Keith 2026-12-04, #1619: sections "Fine for now let's build the injury report"; then, after seeing a 5th tab, "Let's keep it 4
   ... embedded within the settings or have it pinned up top": Reports opens from an icon beside 🔍 in every heading; "no need to put in settings").
   Reports: a hub with the approved owner-question sections (Lineups & injuries, Cap & contracts, Trades & moves, Draft & auction,
   Champions & records, Eras) and the first report, Lineups & injuries › Lineup check.
   Lineup check is the Saturday Injury Report on demand (Keith: "the injury report should follow the same structure and guidelines as our rules
   in canon for violations"): the worker's /api/lineup-check runs the same lineup-violation engine the Saturday thread uses, plus the IR check.
   Rebuilt 2026-12-05 (Keith, on real Week 13 data: "Way too much words ... rebuild this report to match the current theme"): ONE list by team.
   Teams with a problem come first, each a banded card (the Home "Needs you" look) with its starting problems (red) and its other Out or
   Doubtful players; clean teams fold into one line. Every line is built here from the worker's structured fields (player id, reason code,
   kickoff), never the worker's Discord sentence (`detail`). Nothing here judges a rule: every verdict is the worker's, with one reading on top:
   a short lineup before the week ends is AT RISK (Keith 2026-12-05: "Cleon also at risk he has no lineup set"; canon: fewer than 18 starters is a
   violation, judged at end of week, still fixable until then), so it reads "Possible violation" like an Out starter, never "Advisory".
   A violation is never shown as counted: canon books it at end of week and the commissioner rules on it, so it reads "Possible violation".
   Pure: no network, no storage, no DOM. */
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(req ? require("./format.js") : root.UPS2027.format, req ? require("./adjust.js") : root.UPS2027.adjust);
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.reports = api; }
})(typeof self !== "undefined" ? self : this, function (F, A) {
  "use strict";
  var esc = F.esc;

  // The approved sections (Keith 2026-12-04, "Fine for now"). A section shows on the hub once it has a report; the rest are named as coming.
  var SECTIONS = [
    { id: "lineups", name: "Lineups & injuries", ask: "Is my lineup legal? Who's hurt?", reports: [{ id: "lineup", name: "Lineup check", sub: "Is my lineup legal? Who’s hurt?" }] },
    { id: "cap", name: "Cap & contracts", ask: "How is each team set up?", reports: [{ id: "cap", name: "Cap room", sub: "Who has space? Who’s at a roster limit?" }, { id: "limits", name: "Contract limits", sub: "Loaded and 3-year contracts against the limits" }] },
    { id: "trades", name: "Trades & moves", ask: "Who's dealing, and how did it go?", reports: [{ id: "trades", name: "Trade activity", sub: "Who’s dealing, with whom, and what moved" }, { id: "results", name: "Trade results", sub: "Points each side has scored since the trade" }] },
    { id: "draft", name: "Draft & auction", ask: "Who drafted and bought well?", reports: [{ id: "auction", name: "Auction value", sub: "What each team spent and what it’s scored" }] },
    { id: "records", name: "Champions & records", ask: "Who's been best, and who's been lucky?", reports: [] },
    { id: "eras", name: "Eras", ask: "How has the league changed?", reports: [] }
  ];

  function fresh() { return { open: false, view: "hub", who: "all", lc: { state: "idle" } }; }

  function chip(cls, text) { return '<span class="chip' + (cls ? " " + cls : "") + '">' + text + "</span>"; }
  function btn(act, cls, extra, label) { return '<button class="' + cls + '" data-act="' + act + '"' + (extra || "") + ">" + label + "</button>"; }
  // "Sun 1:00 PM ET" in the league's own time zone (kept for callers; the screen itself uses format.js etKickoff, "Sun 1:00 PM")
  function etTime(unix) { var s = F.etKickoff(unix); return s ? s + " ET" : ""; }
  function mine(S) { return S.me && S.me.signedIn ? S.me.fid : ""; }
  function data(S) { var lc = S.rp && S.rp.lc; return lc && lc.state === "ok" ? lc.data : null; }
  function keep(S, fid) { return S.rp.who !== "mine" || fid === mine(S); }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  // at risk: a violation line, or a short lineup the week hasn't judged yet (it counts unless filled by week's end)
  function atRisk(l) { return l.verdict === "violation" || l.reason === "missing_starter"; }
  function tv(x) { return (x.lines || []).some(atRisk) ? "violation" : x.verdict; }

  // ---------- the hub ----------
  // "This week": the one live report's own number
  function strip(S) {
    var d = data(S), lc = S.rp.lc, b, t;
    if (lc.state === "loading" || lc.state === "idle") { b = "…"; t = "Lineup check"; }
    else if (!d || lc.state !== "ok") { b = "—"; t = "Lineup check couldn’t be read"; }
    else if (d.no_week) { b = "0"; t = "No games this week"; }
    else if (d.part1 && d.part1.state === "ok") { var n = d.part1.teams.filter(function (x) { return tv(x) === "violation"; }).length; b = String(n); t = n === 1 ? "lineup at risk" : "lineups at risk"; }
    else { b = "—"; t = "Lineup check"; }
    return '<p class="rplbl">This week</p><div class="rpstrip">' + btn("rpopen", "rptile" + (b !== "0" && b !== "…" && b !== "—" ? " hot" : ""), ' data-v="lineup"', "<b>" + esc(b) + "</b><span>" + esc(t) + "</span>") + "</div>";
  }
  function hub(S, h) {
    var live = SECTIONS.filter(function (s) { return s.reports.length; }), soon = SECTIONS.filter(function (s) { return !s.reports.length; });
    var body = strip(S) + live.map(function (s) {
      return '<div class="card rpsec"><h2>' + esc(s.name) + "</h2>" + s.reports.map(function (r) {
        return btn("rpopen", "rprow", ' data-v="' + esc(r.id) + '"', '<span class="in"><b>' + esc(r.name) + "</b><small>" + esc(r.sub) + '</small></span><span class="chev" aria-hidden="true">›</span>');
      }).join("") + "</div>";
    }).join("") +
      '<div class="card rpsoon"><h2>Coming next</h2><div class="mu sm">' + soon.map(function (s) { return esc(s.name); }).join(" · ") + "</div></div>";
    var asof = S.model ? "Week " + (S.model.week || "—") + " · " + S.model.season + " season" : "";
    var top = '<div class="hdw"><div class="hd">' + btn("rpclose", "ib rpbk", ' aria-label="Close Reports"', "‹") + "<h1>Reports</h1></div>" + (asof ? '<div class="asof">' + esc(asof) + "</div>" : "") + "</div>";
    return h.scroller(top, body);
  }

  // ---------- Lineup check: the words ----------
  function posText(p) { return p === "PK" ? "K" : p === "PN" ? "P" : p || ""; }
  // who a player is: the app's roster read first, then MFL's player list, then the worker's own row; "First Last"
  function who(S, pid, row) {
    var id = String(pid || ""), m = S.model && S.model.byId ? S.model.byId[id] : null;
    if (m && m.name) return { id: id, name: m.name, pos: m.pos, team: m.nflTeam };
    var r = S.intel && S.intel.players, e = r && r.state === "ok" && r.data && r.data.byId ? r.data.byId[id] : null;
    if (e && e.name) return { id: id, name: F.flipName(e.name), pos: F.posGroup(e.pos), team: F.str(e.club) };
    if (row && row.name) return { id: id, name: F.flipName(row.name), pos: F.posGroup(row.pos), team: F.str(row.team) };
    return { id: id, name: "Player " + id, pos: "", team: "" };
  }
  // the same chips the Team roster draws (roster.js injuryChip): ■ OUT red, ▲ Doubtful amber, the one IR badge, ▲ Bye week
  function statusChip(st, h) {
    st = String(st || "").toUpperCase();
    if (st === "OUT") return chip("cr", "■ OUT");
    if (st === "DOUBTFUL") return chip("wn", "▲ Doubtful");
    if (st === "IR") return h && h.irBadge ? h.irBadge() : chip("cr", "■ IR");
    if (st === "BYE") return chip("wn", "▲ Bye week");
    return "";
  }
  // a starting problem's status: the worker's Out/Doubtful row for him, else what the reason code implies
  function lineStatus(l, row) {
    if (row && row.status) return row.status;
    if (l.reason === "bye") return "BYE";
    if (/doubtful/.test(l.reason || "")) return "DOUBTFUL";
    if (/\blisted IR\b/.test(l.detail || "")) return "IR";
    return /out/.test(l.reason || "") ? "OUT" : "";
  }
  // one short line per problem, from the reason code and his kickoff (canon: the notice deadline is the earlier of 24 hours before his kickoff and
  // Saturday 8:00 PM ET; an Out or Doubtful starter can still be benched up to his own kickoff)
  function why(l) {
    var ko = F.etKickoff(l.kickoff), by = ko ? "bench by " + ko : "bench before his kickoff";
    switch (l.reason) {
      case "out_at_risk": return "Starting · " + by;
      case "doubtful_at_risk": return "Starting · counts if he sits · " + by;
      case "out": return "Started · Out at the deadline, didn’t play";
      case "doubtful_did_not_play": return "Started · Doubtful at the deadline, didn’t play";
      case "bye": return "Starting on a bye · bench him";
      case "late_out": return "Ruled out after the deadline · not a violation";
      default: return l.verdict === "violation" ? "Possible violation" : "Advisory";
    }
  }
  // "17 of 18 starters set": the worker's own counts (fields when sent, else its sentence). The Lineup check is always the week-in-progress view
  // (the worker's final:false pass, which since #1624 also says "violation" for a short lineup), so the slot can always still be filled.
  function shortText(l) {
    var m = l.starters != null && l.required ? [0, l.starters, l.required] : /(\d+) of (\d+)/.exec(l.detail || "");
    return (m ? m[1] + " of " + m[2] + " starters set" : "Starting slots empty") + " · counts unless filled by week’s end";
  }
  // the season ladder, from the worker's canon label ("2nd violation — 4th-round pick + $5K next season")
  function ladder(x) {
    var s = String(x.next || ""), i = s.indexOf(" — ");
    if (!s) return "";
    if (i < 0) return "If it counts: " + s;
    return "If it counts: " + s.slice(0, i).replace(/\s*violation$/i, "") + " this season → " + s.slice(i + 3);
  }

  // ---------- Lineup check: the rows ----------
  function prow(p, chipHtml, line, tone) {
    var meta = [posText(p.pos), p.team].filter(Boolean).join(" · ");
    return '<div class="rprow2' + (tone ? " " + tone : "") + '"><div class="in"><button class="link rpname" data-act="card" data-pid="' + esc(p.id) + '" data-x="1">' + esc(p.name) + "</button>" +
      (meta ? ' <span class="mu sm">' + esc(meta) + "</span>" : "") + "</div>" + chipHtml + (line ? '<div class="rpwhy">' + esc(line) + "</div>" : "") + "</div>";
  }
  function hurtRows(S, rows, h) { return rows.map(function (r) { return prow(who(S, r.player_id, r), statusChip(r.status, h), "", "q"); }).join(""); }
  function yoursTag(S, fid) { return fid && fid === mine(S) ? '<span class="sctag">Yours</span>' : ""; }
  // a team with something to look at: band = name + verdict; its starting problems; the ladder if it counts; its other Out or Doubtful players
  function teamCard(S, x, hurt, h) {
    var v = tv(x), tag = v === "violation" ? chip("rpvio", "Possible violation") : v === "advisory" ? chip("rpadv", "Advisory") : x.verdict === "unchecked" ? chip("", "Not checked") : "";
    var out = '<div class="card bandc rpt"><h2 class="band"><span class="in">' + esc(x.name) + "</span>" + yoursTag(S, x.fid) + tag + "</h2>";
    var byPid = {}; (hurt || []).forEach(function (r) { byPid[String(r.player_id)] = r; });
    var shown = {};
    if (x.verdict === "unchecked") out += '<div class="rprow2 q"><div class="in rpwhy">Lineup couldn’t be read · not judged</div></div>';
    (x.lines || []).forEach(function (l) {
      var tone = atRisk(l) ? "v" : "a";
      if (!l.player_id) { out += '<div class="rprow2 ' + tone + '"><div class="in"><b>Lineup short</b><div class="rpwhy">' + esc(l.reason === "missing_starter" ? shortText(l) : why(l)) + "</div></div></div>"; return; }
      var row = byPid[String(l.player_id)]; shown[String(l.player_id)] = true;
      out += prow(who(S, l.player_id, row), statusChip(lineStatus(l, row), h), why(l), tone);
    });
    if (v === "violation" && ladder(x)) out += '<div class="mu sm rplad">' + esc(ladder(x)) + "</div>";
    var rest = (hurt || []).filter(function (r) { return !shown[String(r.player_id)]; });
    if (rest.length) out += '<div class="lps">' + ((x.lines || []).length || x.verdict === "unchecked" ? "Also Out or Doubtful" : "Out or Doubtful") + "</div>" + hurtRows(S, rest, h);
    return out + "</div>";
  }
  // the clean teams: one line; their Out or Doubtful players fold out under it
  function cleanBlock(S, clean, hurtBy, h) {
    if (!clean.length) return "";
    if (S.rp.who === "mine") {
      var rows = hurtBy[mine(S)] || [];
      return '<div class="card rpok"><div class="rpclean">✓ Your lineup is clean</div>' + (rows.length ? '<div class="lps">Out or Doubtful</div>' + hurtRows(S, rows, h) : "") + "</div>";
    }
    var withHurt = clean.filter(function (c) { return (hurtBy[c.fid] || []).length; });
    var n = withHurt.reduce(function (k, c) { return k + hurtBy[c.fid].length; }, 0);
    var label = '<span class="ok">✓</span> ' + esc(plural(clean.length, "team", "teams") + " clean");
    if (!n) return '<div class="card rpok"><div class="rpclean">' + label + "</div></div>";
    var open = !!(S.flags && S.flags.rpclean);
    var head = btn("tog", "xt rpxt", ' data-v="rpclean" aria-expanded="' + open + '"', "<span><b>" + label + "</b><small>" + esc(plural(n, "player", "players") + " Out or Doubtful") + '</small></span><span class="go" aria-hidden="true">' + (open ? "▾" : "▸") + "</span>");
    if (!open) return head;
    return head + '<div class="card rpok rplist">' + withHurt.map(function (c) {
      return '<div class="lps"><span>' + esc(c.name) + "</span>" + (c.fid === mine(S) ? chip("pl", "Yours") : "") + "</div>" + hurtRows(S, hurtBy[c.fid], h);
    }).join("") + "</div>";
  }
  // injured reserve: only when there is something to do
  function irCard(S, d, h) {
    var p = d.part3 || {};
    if (p.state !== "ok") return '<div class="mu sm rpnote">IR check unavailable: MFL’s injury report wasn’t read.</div>';
    var can = (p.can || []).filter(function (x) { return keep(S, x.fid); }), off = (p.off || []).filter(function (x) { return keep(S, x.fid); });
    if (!can.length && !off.length) return "";
    var out = '<div class="card rpir"><h2>Injured reserve</h2>';
    can.forEach(function (r) {
      var badge = /^IR$/i.test(r.designation) && h.irBadge ? h.irBadge() : chip("cr", esc(r.designation || "IR"));
      out += prow(who(S, r.player_id, { name: r.player, pos: r.pos, team: r.team }), badge, r.name + " · " + (r.at_floor ? "at 27 active, can’t use IR" : "can go on IR · 50% cap relief"), "");
    });
    off.forEach(function (r) {
      out += prow(who(S, r.player_id, { name: r.player, pos: r.pos, team: r.team }), chip("wn", "Check"), r.name + " · on IR, " + (r.designation ? "MFL lists " + r.designation : "no MFL designation"), "");
    });
    return out + "</div>";
  }
  function lineupBody(S, d, h) {
    var p1 = d.part1 || {}, p2 = d.part2 || {}, hurtBy = {};
    (p2.teams || []).forEach(function (t) { hurtBy[t.fid] = t.rows || []; });
    var out = "";
    if (p1.state === "ok") {
      var rank = { violation: 0, advisory: 1, unchecked: 2 };
      var teams = (p1.teams || []).filter(function (x) { return keep(S, x.fid); }).slice().sort(function (a, b) { return (rank[tv(a)] != null ? rank[tv(a)] : 3) - (rank[tv(b)] != null ? rank[tv(b)] : 3); });
      out += teams.map(function (x) { return teamCard(S, x, hurtBy[x.fid], h); }).join("");
      var clean = (p1.clean || []).filter(function (c) { return keep(S, c.fid); });
      out += cleanBlock(S, clean, hurtBy, h);
      if (S.rp.who === "mine" && !teams.length && !clean.length) out += '<div class="card"><div class="ex">Your team isn’t in this week’s check.</div></div>';
    } else {
      // the lineups couldn't be judged: say so once, and still show who is Out or Doubtful, by team
      out += '<div class="card"><div class="ex">Lineups couldn’t be checked right now.</div></div>' +
        (p2.teams || []).filter(function (t) { return keep(S, t.fid) && (t.rows || []).length; }).map(function (t) { return teamCard(S, { fid: t.fid, name: t.name, verdict: "", lines: [] }, t.rows, h); }).join("");
    }
    out += irCard(S, d, h);
    if (S.rulesUi) out += '<div class="rblink"><button class="link" data-act="rulesopen" data-v="lineups">Lineup rules ›</button></div>';
    return out;
  }
  function filters(S) {
    if (!mine(S)) return "";
    return '<div class="rpf" role="group" aria-label="Show">' + [["all", "All teams"], ["mine", "My team"]].map(function (x) {
      return '<button type="button" data-act="rpwho" data-v="' + x[0] + '" aria-pressed="' + (S.rp.who === x[0]) + '">' + x[1] + "</button>";
    }).join("") + "</div>";
  }
  function lineupCheck(S, h) {
    var lc = S.rp.lc, d = data(S), top = '<div class="hdw"><div class="hd">' + btn("rpback", "ib rpbk", ' aria-label="Back to Reports"', "‹") + "<h1>Lineup check</h1></div>";
    var asof = d && !d.no_week ? "Week " + d.week + (d.injury_as_of ? " · injuries as of " + F.etKickoff(d.injury_as_of) : "") : "";
    top += (asof ? '<div class="asof">' + esc(asof) + "</div>" : "") + "</div>";
    var body;
    if (lc.state === "loading" || lc.state === "idle") body = '<div class="mu ctr sm">Loading the lineup check…</div>';
    else if (!d) body = '<div class="card hl"><b>Couldn’t load the lineup check.</b>' + btn("rpretry", "btn blk", "", "Try again") + "</div>";
    else if (d.no_week) body = '<div class="card"><div class="ex">No games this week.</div></div>';
    else body = filters(S) + lineupBody(S, d, h);
    return h.scroller(top, body);
  }

  // ---------- Cap room (Keith 2026-12-05 "mock up cap room next") ----------
  // Every team's cap space now and where it sits against the roster limits. All from the league read the app already holds (no new request):
  // cap space = the league cap minus the team's cap charge (lib/adjust.js capBreakdown, the Contracts screen's own figure; IR at half, taxi $0);
  // active / IR / taxi counts from MFL's roster read; the active maximum and the IR and taxi limits from MFL's league settings. The 27-player active
  // minimum is canon (IR and taxi don't count as active, so a team at 27 can't drop, use IR or demote without adding first).
  var ACTIVE_MIN = 27;
  function k(n) { return (n < 0 ? "−" : "") + "$" + Math.round(Math.abs(n) / 1000) + "K"; }
  function capRows(S) {
    var m = S.model, lim = m.limits || {};
    return m.teams.map(function (t) {
      var b = t.cap && A && A.capBreakdown ? A.capBreakdown(t, t.cap) : null, charge = b && b.capCharge != null ? b.capCharge : null;
      var room = m.capLimit != null && charge != null ? m.capLimit - charge : null, c = t.counts || { active: 0, ir: 0, taxi: 0 }, flags = [];
      if (room != null && room < 0) flags.push(["cr", "Over the cap"]);
      if (lim.roster && c.active > lim.roster) flags.push(["cr", "Over " + lim.roster + " active"]);
      if (c.active < ACTIVE_MIN) flags.push(["cr", "Under " + ACTIVE_MIN + " active"]);
      else if (c.active === ACTIVE_MIN) flags.push(["wn", "At " + ACTIVE_MIN + " · add before a drop"]);
      if (lim.ir && c.ir > lim.ir) flags.push(["cr", "Over the IR limit"]);
      if (lim.taxi && c.taxi > lim.taxi) flags.push(["cr", "Over the taxi limit"]);
      return { t: t, room: room, c: c, flags: flags };
    }).sort(function (a, b) { return (b.room == null ? -1e12 : b.room) - (a.room == null ? -1e12 : a.room) || String(a.t.name).localeCompare(String(b.t.name)); });
  }
  function capRoom(S, h) {
    var m = S.model, lim = (m && m.limits) || {};
    var top = '<div class="hdw"><div class="hd">' + btn("rpback", "ib rpbk", ' aria-label="Back to Reports"', "‹") + "<h1>Cap room</h1></div>" +
      (m ? '<div class="asof">' + esc(m.season + " season" + (m.capLimit != null ? " · " + k(m.capLimit) + " cap" : "") + (lim.roster ? " · " + ACTIVE_MIN + "–" + lim.roster + " active" : "")) + "</div>" : "") + "</div>";
    if (!m || !m.teams || !m.teams.length) return h.scroller(top, '<div class="card"><div class="ex">Teams aren’t loaded yet.</div></div>');
    var rows = capRows(S), me = mine(S);
    var nOver = rows.filter(function (r) { return r.room != null && r.room < 0; }).length, nFull = rows.filter(function (r) { return lim.roster && r.c.active >= lim.roster; }).length, nMin = rows.filter(function (r) { return r.c.active <= ACTIVE_MIN; }).length;
    // the summary: what's unusual, plus how many rosters are full (most are, in season: a full team drops to add, so it's said once, not per row)
    var sum = [[nOver, "over the cap", "cr"], [nMin, "at the " + ACTIVE_MIN + " minimum", "wn"]].filter(function (x) { return x[0]; })
      .map(function (x) { return chip(x[2], esc(x[0] + " " + x[1])); }).join(" ");
    var fullTxt = lim.roster ? nFull + " of " + rows.length + " rosters full (" + lim.roster + " active) · a full team drops to add" : "";
    var body = '<div class="card rpcap">' + (sum ? '<div class="rpcsum">' + sum + "</div>" : "") + (fullTxt ? '<div class="mu sm rpcfull">' + esc(fullTxt) + "</div>" : "") +
      (m.capLimit == null ? '<div class="ex wn">The salary cap isn’t available, so cap space can’t be shown.</div>' : "") +
      '<div class="capall capallh rpcrow"><span>Team</span><span>Cap space</span><span>Active</span><span>IR · Taxi</span></div>' +
      rows.map(function (r) {
        var you = r.t.id === me;
        return '<button class="capall rpcrow" data-act="rpteam" data-fid="' + esc(r.t.id) + '" aria-label="' + esc(r.t.name + ", open team") + '"><span><b>' + esc(r.t.name) + "</b>" + (you ? ' <span class="sctag">Yours</span>' : "") +
          (r.flags.length ? '<small class="rpflags">' + r.flags.map(function (f) { return chip(f[0], esc(f[1])); }).join(" ") + "</small>" : "") + "</span>" +
          '<span class="' + (r.room != null && r.room < 0 ? "wn" : "") + '">' + (r.room == null ? "—" : k(r.room)) + "</span>" +
          "<span>" + r.c.active + (lim.roster ? '<small class="mu">/' + lim.roster + "</small>" : "") + "</span>" +
          "<span>" + r.c.ir + " · " + r.c.taxi + "</span></button>";
      }).join("") + "</div>" +
      '<div class="mu sm rpnote">Cap space counts IR at half and taxi at $0. Tap a team to open it.</div>' +
      (S.rulesUi ? '<div class="rblink"><button class="link" data-act="rulesopen" data-v="salary-cap">Cap &amp; roster rules ›</button></div>' : "");
    return h.scroller(top, body);
  }

  // ---------- Contract limits (Keith 2026-12-05 "Yes build contract limits, loaded and 3 yr first") ----------
  // Canon: at most 5 LOADED contracts per roster (front + back combined; IR counts; taxi is never loaded; a plain extension doesn't count) and at most
  // 6 THREE-YEAR contracts, meaning 3 years remaining (Keith 2026-05-16), rookie deals excluded. Counted exactly as the classic Front Office counts them
  // (site/rosters/roster_workbench.js contractLimitSummaryForPlayers): the shared loaded-contract classifier (the worker's enforcement logic, ported and
  // parity-tested), tri-state, so a contract it can't classify is said, never counted as flat. From the league read the app already holds.
  var LOADED_MAX = 5, THREE_MAX = 6, MYM_MAX = 4;
  // MYMs used this season (Keith 2026-12-05 "Yes add MYMs used next"): the worker's own 4-per-season count (/api/mym-used, the guard's rows).
  // null while loading or when unreadable: then the column says so and no MYM tag is drawn, never "0 used".
  function mymUsed(S) { var r = S.rp && S.rp.mym; return r && r.state === "ok" && r.data && r.data.used ? r.data : null; }
  function lcls() { var g = typeof globalThis !== "undefined" ? globalThis : null; return (g && g.UPS_LOADED_CONTRACT_CLASSIFICATION) || null; }
  function loadedOf(p) {   // true / false / null (can't tell)
    var c = lcls(); if (!c || typeof c.resolveLoadedStatus !== "function") return null;
    var r = c.resolveLoadedStatus(p.type, p.special); if (!r || !r.resolved) return null;
    return r.loaded !== "" ? r.loaded : false;
  }
  function bucketRookie(p, ld) { var t = String(p.type || "").toLowerCase(); return !(t === "tag" || t.indexOf("tag") >= 0) && ld === false && t.indexOf("rookie") >= 0; }
  function limitRows(S) {
    var mu = mymUsed(S), mmax = mu && mu.max > 0 ? mu.max : MYM_MAX;
    return S.model.teams.map(function (t) {
      var loaded = [], unknown = [], three = [];
      (t.players || []).forEach(function (p) {
        if (p.status === "gone") return;
        var ld = loadedOf(p);
        if (ld === null) unknown.push(p); else if (ld) loaded.push({ p: p, how: /BL|back/i.test(String(ld)) ? "Back" : "Front" });
        if ((p.years | 0) === 3 && !bucketRookie(p, ld)) three.push(p);
      });
      var flags = [];
      if (loaded.length > LOADED_MAX) flags.push(["cr", "Over " + LOADED_MAX + " loaded"]); else if (loaded.length === LOADED_MAX && !unknown.length) flags.push(["wn", "At " + LOADED_MAX + " loaded · no more"]);
      if (unknown.length) flags.push(["wn", plural(unknown.length, "contract", "contracts") + " unreadable"]);
      if (three.length > THREE_MAX) flags.push(["cr", "Over " + THREE_MAX + " three-year"]); else if (three.length === THREE_MAX) flags.push(["wn", "At " + THREE_MAX + " three-year · no more"]);
      var mym = mu ? (mu.used[t.id] || 0) : null;
      if (mym != null && mym > mmax) flags.push(["cr", "Over " + mmax + " MYMs"]); else if (mym != null && mym === mmax) flags.push(["wn", "At " + mmax + " MYMs · no more this season"]);
      return { t: t, loaded: loaded, unknown: unknown, three: three, mym: mym, mmax: mmax, flags: flags, use: Math.max(loaded.length / LOADED_MAX, three.length / THREE_MAX, mym == null ? 0 : mym / mmax) };
    }).sort(function (a, b) { return b.use - a.use || b.loaded.length - a.loaded.length || String(a.t.name).localeCompare(String(b.t.name)); });
  }
  // the names behind a count, small and plain (Keith 2026-12-05: "Names are unnecessarily big"): "Bijan Robinson (Back), Chig Okonkwo (Front)"
  function nameList(S, list) {
    return list.map(function (x) { var p = x.p || x; return esc(p.name) + (x.how ? ' <span class="mu">(' + x.how + ")</span>" : ""); }).join(", ");
  }
  // each MYM this season, from the worker's own rows (Keith 2026-12-05: "you don't capture the MYM details"): "Cam Little · 3 yrs · $1K · Sep 26".
  // The name is the app's (roster read, then MFL's player list), else the worker's; a MYM'd player since traded or dropped is still listed.
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function mymLines(S, fid) {
    var mu = mymUsed(S), list = mu && mu.players ? mu.players[fid] || [] : null;
    if (!list) return "";
    if (!list.length) return '<div><span class="rplab">MYM</span><span class="mu">none this season</span></div>';
    return '<div><span class="rplab">MYM</span>' + list.map(function (u) {
      var p = who(S, u.pid, { name: u.name, pos: u.pos }), d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(u.at || "");
      var bits = [p.name, u.years ? u.years + (u.years === 1 ? " yr" : " yrs") : "", u.salary != null ? k(u.salary) : "", d ? MON[parseInt(d[2], 10) - 1] + " " + parseInt(d[3], 10) : ""].filter(Boolean);
      return '<div class="rpmym">' + esc(bits.join(" · ")) + "</div>";
    }).join("") + "</div>";
  }
  function contractLimits(S, h) {
    var m = S.model;
    var top = '<div class="hdw"><div class="hd">' + btn("rpback", "ib rpbk", ' aria-label="Back to Reports"', "‹") + "<h1>Contract limits</h1></div>" +
      '<div class="asof">' + esc((m ? m.season + " season · " : "") + "max " + LOADED_MAX + " loaded · " + THREE_MAX + " three-year · " + MYM_MAX + " MYMs") + "</div></div>";
    if (!m || !m.teams || !m.teams.length) return h.scroller(top, '<div class="card"><div class="ex">Teams aren’t loaded yet.</div></div>');
    if (!lcls()) return h.scroller(top, '<div class="card hl"><b>Loaded contracts can’t be counted right now.</b><div class="ex">The contract classifier didn’t load.</div></div>');
    var rows = limitRows(S), me = mine(S);
    var atL = rows.filter(function (r) { return r.loaded.length >= LOADED_MAX; }).length, at3 = rows.filter(function (r) { return r.three.length >= THREE_MAX; }).length;
    var atM = rows.filter(function (r) { return r.mym != null && r.mym >= r.mmax; }).length, mst = S.rp.mym ? S.rp.mym.state : "idle";
    var sum = [[atL, "at the loaded limit"], [at3, "at the three-year limit"], [atM, "out of MYMs"]].filter(function (x) { return x[0]; }).map(function (x) { return chip("wn", esc(x[0] + " " + x[1])); }).join(" ");
    var mymNote = mst === "error" ? '<div class="ex">MYMs used couldn’t be read. ' + btn("rpretry", "link", "", "Try again") + "</div>" : "";
    var body = '<div class="card rpcap">' + (sum ? '<div class="rpcsum">' + sum + "</div>" : '<div class="rpclean">✓ Every team under ' + (mymUsed(S) ? "all three limits" : "both contract limits") + "</div>") + mymNote +
      '<div class="capall capallh rplrow"><span>Team</span><span>Loaded</span><span>3-year</span><span>MYM</span></div>' +
      rows.map(function (r) {
        var key = "rplim" + r.t.id, open = !!(S.flags && S.flags[key]), you = r.t.id === me;
        var cell = function (n, max) { return '<span class="' + (n > max ? "wn" : "") + '">' + n + '<small class="mu">/' + max + "</small></span>"; };
        var out = '<button class="capall rplrow" data-act="tog" data-v="' + key + '" aria-expanded="' + open + '"><span><b>' + esc(r.t.name) + "</b>" + (you ? ' <span class="sctag">Yours</span>' : "") +
          (r.flags.length ? '<small class="rpflags">' + r.flags.map(function (f) { return chip(f[0], esc(f[1])); }).join(" ") + "</small>" : "") + "</span>" +
          cell(r.loaded.length, LOADED_MAX).replace("</span>", (r.unknown.length ? "+?" : "") + "</span>") + cell(r.three.length, THREE_MAX) +
          (r.mym == null ? '<span class="mu">' + (mst === "error" ? "—" : "…") + "</span>" : cell(r.mym, r.mmax)) + "</button>";
        if (open) out += '<div class="rplist2">' +
          '<div><span class="rplab">Loaded</span>' + (r.loaded.length ? nameList(S, r.loaded) : '<span class="mu">none</span>') + "</div>" +
          (r.unknown.length ? '<div><span class="rplab">Can’t tell</span>' + nameList(S, r.unknown) + "</div>" : "") +
          '<div><span class="rplab">3-year</span>' + (r.three.length ? nameList(S, r.three) : '<span class="mu">none</span>') + "</div>" + mymLines(S, r.t.id) + "</div>";
        return out;
      }).join("") + "</div>" +
      '<div class="mu sm rpnote">3-year = 3 years left; rookie deals don’t count. IR counts toward loaded. MYM = used this season. Tap a team for names.</div>' +
      (S.rulesUi ? '<div class="rblink"><button class="link" data-act="rulesopen" data-v="extending-restructuring">Contract rules ›</button></div>' : "");
    return h.scroller(top, body);
  }

  // ---------- Trade activity (Keith 2026-12-05 "Merge and next": Trades & moves) ----------
  // Who's dealing this season, from MFL's transactions read the app already holds for League › Transactions (no new request), parsed by that
  // screen's own lib (lib/transactions.js parse). Per team: trades, the partner it dealt with most, players and picks in (received) and out (sent),
  // and its adds (free-agent, waiver and blind-bid wins). The trades themselves are not repeated here: a tap opens League › Transactions filtered to
  // that team's trades.
  function txLib() { var g = typeof globalThis !== "undefined" ? globalThis : null; return (g && g.UPS2027 && g.UPS2027.transactions) || null; }
  function tradeRows(S, moves) {
    var by = {};
    S.model.teams.forEach(function (t) { by[t.id] = { t: t, trades: 0, partners: {}, pIn: 0, pOut: 0, kIn: 0, kOut: 0, adds: 0 }; });
    var isP = function (x) { return /^(P_)?\d+$/.test(x); }, isK = function (x) { return /^(FP|DP)_/.test(x); };
    var side = function (r, got, gave, other) {
      if (!r) return; r.trades++; r.partners[other] = (r.partners[other] || 0) + 1;
      r.pIn += got.filter(isP).length; r.pOut += gave.filter(isP).length; r.kIn += got.filter(isK).length; r.kOut += gave.filter(isK).length;
    };
    moves.forEach(function (m) {
      if (m.kind === "trade") { side(by[m.fid], m.gave2 || [], m.gave1 || [], m.fid2); side(by[m.fid2], m.gave1 || [], m.gave2 || [], m.fid); }
      else if (m.kind === "waiver" && by[m.fid]) by[m.fid].adds += (m.add || []).length;
    });
    return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.trades - a.trades || b.adds - a.adds || String(a.t.name).localeCompare(String(b.t.name)); });
  }
  function nameOf(S, fid) { var t = S.model.teams.filter(function (x) { return x.id === fid; })[0]; return t ? t.name : "Team " + fid; }
  function tradeActivity(S, h) {
    var m = S.model, r = S.lgd && S.lgd.tx, X = txLib();
    var top = '<div class="hdw"><div class="hd">' + btn("rpback", "ib rpbk", ' aria-label="Back to Reports"', "‹") + "<h1>Trade activity</h1></div>" + (m ? '<div class="asof">' + esc(m.season + " season") + "</div>" : "") + "</div>";
    if (!m || !m.teams || !m.teams.length) return h.scroller(top, '<div class="card"><div class="ex">Teams aren’t loaded yet.</div></div>');
    if (!X || !S.tx) return h.scroller(top, '<div class="card"><div class="ex">Transactions aren’t available in this build.</div></div>');
    if (r && r.state === "error") return h.scroller(top, '<div class="card hl"><b>Transactions couldn’t be read.</b>' + btn("rpretry", "btn blk", "", "Try again") + "</div>");
    if (!r || r.state !== "ok") return h.scroller(top, '<div class="mu ctr sm">Loading transactions…</div>');
    var moves = X.parse(r.data), rows = tradeRows(S, moves), me = mine(S);
    var n = moves.filter(function (x) { return x.kind === "trade"; }).length, none = rows.filter(function (x) { return !x.trades; }).length;
    var pm = function (a, b) { return a || b ? '<span class="ok">+' + a + '</span> <span class="cr">−' + b + "</span>" : '<span class="mu">—</span>'; };
    var body = '<div class="card rpcap"><div class="rpcsum">' + chip("", esc(plural(n, "trade", "trades") + " this season")) + (none ? " " + chip("", esc(none + " " + (none === 1 ? "team hasn’t" : "teams haven’t") + " traded")) : "") + "</div>" +
      '<div class="capall capallh rptrow"><span>Team</span><span>Trades</span><span>Players</span><span>Picks</span></div>' +
      rows.map(function (x) {
        var best = Object.keys(x.partners).sort(function (a, b) { return x.partners[b] - x.partners[a]; })[0];
        var sub = [best ? "Most with " + nameOf(S, best) + (x.partners[best] > 1 ? " (" + x.partners[best] + ")" : "") : "", plural(x.adds, "add", "adds")].filter(Boolean).join(" · ");
        return '<button class="capall rptrow" data-act="rptx" data-fid="' + esc(x.t.id) + '" aria-label="' + esc(x.t.name + ", its trades") + '"><span><b>' + esc(x.t.name) + "</b>" + (x.t.id === me ? ' <span class="sctag">Yours</span>' : "") +
          '<small class="mu rptsub">' + esc(sub) + "</small></span><span>" + x.trades + "</span><span>" + pm(x.pIn, x.pOut) + "</span><span>" + pm(x.kIn, x.kOut) + "</span></button>";
      }).join("") + "</div>" +
      '<div class="mu sm rpnote">+ received, − sent. Adds = free-agent, waiver and blind-bid pickups. Tap a team for its trades.</div>';
    return h.scroller(top, body);
  }

  // ---------- Trade results (Keith 2026-12-05 "Merge 1630 and next"; the section's own question: "how did it go?") ----------
  // Each trade this season, newest first: what each side received, and the MFL points those players have scored since, every game whether started or
  // not, through the last week every game is final (Team › Performance's own cutoff, lib/tabviews.js completion). A week counts only when its first
  // kickoff came after the trade. Picks and cap money aren't scored. All from reads the app already makes (transactions, the season schedule, each
  // week's player scores); no new request.
  function tvLib() { var g = typeof globalThis !== "undefined" ? globalThis : null; return (g && g.UPS2027 && g.UPS2027.tabviews) || null; }
  // "Oct 29", the trade's date in the league's own time zone
  function etDay(unix) { try { return new Date(unix * 1000).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }); } catch (e) { return ""; } }
  function firstKick(days, w) { var g = days && days[String(w)] || [], m = 0; g.forEach(function (x) { var k = parseInt(x.kickoff, 10); if (k > 0 && (!m || k < m)) m = k; }); return m; }
  function pidOf(tok) { var m = /^(?:P_)?(\d+)$/.exec(tok); return m ? m[1] : ""; }
  function short(S, toks) {
    var ps = [], picks = 0, cap = 0;
    toks.forEach(function (x) { var p = pidOf(x); if (p) ps.push(who(S, p, null).name); else if (/^(FP|DP)_/.test(x)) picks++; else { var m = /^BB_(\d+(?:\.\d+)?)$/.exec(x); if (m) cap += Number(m[1]); } });
    if (picks) ps.push(plural(picks, "pick", "picks"));
    if (cap) ps.push(k(cap) + " cap");
    return ps.join(", ") || "nothing";
  }
  function tradeResults(S, h) {
    var m = S.model, r = S.lgd && S.lgd.tx, X = txLib(), T = tvLib(), cal = S.intel && S.intel.cal;
    var C0 = m && T && T.completion ? T.completion(S) : { state: "error" };
    var top = '<div class="hdw"><div class="hd">' + btn("rpback", "ib rpbk", ' aria-label="Back to Reports"', "‹") + "<h1>Trade results</h1></div>" +
      (m ? '<div class="asof">' + esc(m.season + " season" + (C0.state === "ok" ? " · through Week " + C0.week : "")) + "</div>" : "") + "</div>";
    if (!m || !m.teams || !m.teams.length) return h.scroller(top, '<div class="card"><div class="ex">Teams aren’t loaded yet.</div></div>');
    if (!X || !S.tx || !T) return h.scroller(top, '<div class="card"><div class="ex">Trade results aren’t available in this build.</div></div>');
    var failed = (r && r.state === "error") || (cal && cal.state === "error") || C0.state === "error";
    var sc = S.intel && S.intel.scores || {}, wk = C0.state === "ok" ? C0.week : 0, missing = false, bad = false;
    for (var w = 1; w <= wk; w++) { var s1 = sc[w]; if (!s1 || s1.state === "loading") missing = true; else if (s1.state !== "ok") bad = true; }
    if (failed || bad) return h.scroller(top, '<div class="card hl"><b>Trade results couldn’t be read.</b>' + btn("rpretry", "btn blk", "", "Try again") + "</div>");
    if (!r || r.state !== "ok" || !cal || cal.state !== "ok" || C0.state !== "ok" || missing) return h.scroller(top, '<div class="mu ctr sm">Adding up points since each trade…</div>');
    var days = cal.data.days || {}, kick = {}; for (var w2 = 1; w2 <= wk; w2++) kick[w2] = firstKick(days, w2);
    var pts = function (toks, from) {
      var tot = 0;
      toks.forEach(function (x) { var p = pidOf(x); if (!p) return; for (var w3 = from; w3 <= wk; w3++) { var v = sc[w3].data.scores[p]; if (typeof v === "number") tot += v; } });
      return Math.round(tot * 10) / 10;
    };
    var me = mine(S), trades = X.parse(r.data).filter(function (x) { return x.kind === "trade" && keep2(S, x); });
    function keep2(S2, x) { return S2.rp.who !== "mine" || x.fid === mine(S2) || x.fid2 === mine(S2); }
    var body = filters(S) + trades.map(function (x) {
      var from = 1; while (from <= wk && !(kick[from] > x.at)) from++;   // the first week whose first kickoff came after the trade
      var n = Math.max(0, wk - from + 1), dt = etDay(x.at);
      var a = { fid: x.fid, got: x.gave2 || [] }, b = { fid: x.fid2, got: x.gave1 || [] };
      a.pts = pts(a.got, from); b.pts = pts(b.got, from);
      var lead = n && a.pts !== b.pts ? (a.pts > b.pts ? a.fid : b.fid) : "";
      var side = function (sd) {
        return '<div class="rprow2' + (sd.fid === lead ? " rpwin" : "") + '"><div class="in"><b>' + esc(nameOf(S, sd.fid)) + "</b>" + (sd.fid === me ? ' <span class="sctag">Yours</span>' : "") +
          '<div class="rpwhy mu">' + esc(short(S, sd.got)) + "</div></div><b class=\"rppts\">" + (n ? esc(sd.pts.toFixed(1)) : "—") + "</b></div>";
      };
      var when = dt + " · " + (n ? plural(n, "week", "weeks") + " since" : "no games since yet");
      return '<div class="card rpt"><div class="lps"><span>' + esc(when) + "</span></div>" + side(a) + side(b) + "</div>";
    }).join("") + (trades.length ? "" : '<div class="card"><div class="ex">No trades' + (S.rp.who === "mine" ? " for your team" : "") + " this season.</div></div>") +
      '<div class="mu sm rpnote">Points the players received have scored since the trade, started or not. Picks and cap money aren’t scored.</div>';
    return h.scroller(top, body);
  }

  // ---------- Auction value (Keith 2026-12-05 "yes let's create the next one": Draft & auction, "who bought well?") ----------
  // Every auction win this season, with its winning price (MFL's AUCTION_WON rows), and the MFL points each player has scored this season (W=YTD, every
  // game, started or not). Keith 2026-12-05: "any auction that occurred before July is the ERA and anything after July or during July into August is the
  // free agent auction"; "Those results from July were test results". So a win dated (ET) before July is the Expired Rookie Auction, counted as MFL has
  // it; a July-or-later win is the FA Auction and counts only when the worker finalized that player for that team (/api/auction-results), which leaves
  // out the July 15-17 test run still in MFL's log. Per team: spent, buys, their points, points per $1K; a tap lists its buys, best first.
  function etMonth(unix) { try { return parseInt(new Date(unix * 1000).toLocaleString("en-US", { timeZone: "America/New_York", month: "numeric" }), 10) || 0; } catch (e) { return 0; } }
  function auctionRows(S, moves, ytd, faa) {
    var by = {}, ok = {};
    (faa || []).forEach(function (f) { ok[f.pid + "|" + f.fid] = true; });
    S.model.teams.forEach(function (t) { by[t.id] = { t: t, spent: 0, n: 0, era: 0, pts: 0, buys: [] }; });
    // the FA Auction's own win for a player is his LAST July-or-later win (a team that won him in the test run and again for real is counted once)
    var last = {};
    moves.forEach(function (m) { if (m.type === "AUCTION_WON" && (m.add || []).length && etMonth(m.at) >= 7 && !(last[m.add[0]] >= m.at)) last[m.add[0]] = m.at; });
    moves.forEach(function (m) {
      if (m.type !== "AUCTION_WON" || !by[m.fid] || !(m.add || []).length || !(m.bid > 0)) return;
      var pid = m.add[0], era = etMonth(m.at) < 7;
      if (!era && (!ok[pid + "|" + m.fid] || m.at !== last[pid])) return;   // an FA Auction win the worker never finalized, or not his last (the July test run)
      var v = ytd[pid], p = typeof v === "number" ? v : 0, r = by[m.fid];
      r.spent += m.bid; r.n++; if (era) r.era++; r.pts += p; r.buys.push({ pid: pid, price: m.bid, pts: p, era: era });
    });
    return Object.keys(by).map(function (k) { var r = by[k]; r.per = r.spent ? r.pts / (r.spent / 1000) : 0; r.buys.sort(function (a, b) { return b.pts - a.pts; }); return r; })
      .sort(function (a, b) { return b.per - a.per || b.pts - a.pts; });
  }
  function auctionValue(S, h) {
    var m = S.model, r = S.lgd && S.lgd.tx, X = txLib(), Y = S.intel && S.intel.ytd, A = S.rp.auc;
    var top = '<div class="hdw"><div class="hd">' + btn("rpback", "ib rpbk", ' aria-label="Back to Reports"', "‹") + "<h1>Auction value</h1></div>" + (m ? '<div class="asof">' + esc(m.season + " season · points to date") + "</div>" : "") + "</div>";
    if (!m || !m.teams || !m.teams.length) return h.scroller(top, '<div class="card"><div class="ex">Teams aren’t loaded yet.</div></div>');
    if (!X || !S.tx || !S.fd) return h.scroller(top, '<div class="card"><div class="ex">Auction value isn’t available in this build.</div></div>');
    if ((r && r.state === "error") || (Y && Y.state === "error") || (A && A.state === "error")) return h.scroller(top, '<div class="card hl"><b>Auction value couldn’t be read.</b>' + btn("rpretry", "btn blk", "", "Try again") + "</div>");
    if (!r || r.state !== "ok" || !Y || Y.state !== "ok" || !A || A.state !== "ok") return h.scroller(top, '<div class="mu ctr sm">Loading auction results…</div>');
    var rows = auctionRows(S, X.parse(r.data), (Y.data && Y.data.scores) || {}, A.data.faa), me = mine(S);
    var spent = rows.reduce(function (a, x) { return a + x.spent; }, 0), n = rows.reduce(function (a, x) { return a + x.n; }, 0), ne = rows.reduce(function (a, x) { return a + x.era; }, 0);
    var body = '<div class="card rpcap"><div class="rpcsum">' + chip("", esc((n - ne) + " FA Auction")) + " " + chip("", esc(ne + " Expired Rookie Auction")) + " " + chip("", esc(k(spent) + " spent")) + "</div>" +
      '<div class="capall capallh rptrow"><span>Team</span><span>Spent</span><span>Points</span><span>Per $1K</span></div>' +
      rows.map(function (x) {
        var key = "rpauc" + x.t.id, open = !!(S.flags && S.flags[key]), best = x.buys[0];
        var sub = best ? "Best: " + who(S, best.pid, null).name + " " + k(best.price) : "No auction wins";
        var out = '<button class="capall rptrow" data-act="tog" data-v="' + key + '" aria-expanded="' + open + '"><span><b>' + esc(x.t.name) + "</b>" + (x.t.id === me ? ' <span class="sctag">Yours</span>' : "") +
          '<small class="mu rptsub">' + esc((x.n - x.era) + " FA · " + x.era + " ERA · " + sub) + "</small></span><span>" + (x.n ? k(x.spent) : "—") + "</span><span>" + (x.n ? esc(x.pts.toFixed(1)) : "—") + "</span><span>" + (x.n ? esc(x.per.toFixed(1)) : "—") + "</span></button>";
        if (open && x.buys.length) out += '<div class="rplist2">' + x.buys.map(function (b) { return '<div class="rpmym">' + esc(who(S, b.pid, null).name + (b.era ? " (ERA)" : "") + " · " + k(b.price) + " · " + b.pts.toFixed(1) + " pts") + "</div>"; }).join("") + "</div>";
        return out;
      }).join("") + "</div>" +
      '<div class="mu sm rpnote">ERA = wins before July; FA Auction = July and August. Points this season, started or not, whoever holds him now. Tap a team for its buys.</div>';
    return h.scroller(top, body);
  }

  function screen(S, h) { return S.rp.view === "lineup" ? lineupCheck(S, h) : S.rp.view === "cap" ? capRoom(S, h) : S.rp.view === "limits" ? contractLimits(S, h) : S.rp.view === "trades" ? tradeActivity(S, h) : S.rp.view === "results" ? tradeResults(S, h) : S.rp.view === "auction" ? auctionValue(S, h) : hub(S, h); }

  return { fresh: fresh, screen: screen, SECTIONS: SECTIONS, etTime: etTime };
});
