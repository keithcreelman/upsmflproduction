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
    { id: "cap", name: "Cap & contracts", ask: "How is each team set up?", reports: [{ id: "cap", name: "Cap room", sub: "Who has space? Who’s at a roster limit?" }] },
    { id: "trades", name: "Trades & moves", ask: "Who's dealing, and how did it go?", reports: [] },
    { id: "draft", name: "Draft & auction", ask: "Who drafted and bought well?", reports: [] },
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

  function screen(S, h) { return S.rp.view === "lineup" ? lineupCheck(S, h) : S.rp.view === "cap" ? capRoom(S, h) : hub(S, h); }

  return { fresh: fresh, screen: screen, SECTIONS: SECTIONS, etTime: etTime };
});
