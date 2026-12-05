/* UPS 2027 Reports (Keith 2026-12-04, #1619: sections "Fine for now let's build the injury report"; then, after seeing a 5th tab, "Let's keep it 4
   ... embedded within the settings or have it pinned up top": Reports opens from an icon beside 🔍 in every heading; "no need to put in settings").
   Reports: a hub in two groups (Keith 2026-12-05, approving the revised design): Current Status (Lineup check, Cap room, Contract limits) and
   Activity & Records (Roster activity, Trade activity; Trade results, Auction value, Champions & records and Eras planned), each Activity &
   Records report filtered by Seasons or Custom dates.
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

  // The hub (Keith 2026-12-05, approving the revised design: "Keep the hub split into Current Status and Activity & Records. Keep the This Week
  // lineup alert at the top."). A planned report is a row that can't be opened, tagged Planned. Trade results is rebuilt on points while rostered
  // (#1619 rulings); Auction value stays planned until the auction reconciliation (#1632 stays unmerged).
  var GROUPS = [
    { name: "Current Status", note: "", rows: [["lineup", "Lineup check", "Is my lineup legal? Who’s hurt?"], ["cap", "Cap room", "Who has space? Who’s at a roster limit?"], ["limits", "Contract limits", "Loaded, 3-year and MYMs against the limits"]] },
    { name: "Activity & Records", note: "seasons or dates", rows: [["roster", "Roster activity", "Pickups, blind-bid wins and what they cost"], ["trades", "Trade activity", "Who’s dealing, with whom, and what moved"], ["results", "Trade results", "Points while rostered, each side"], ["auction", "Auction value", "What each buy scored for the team that won it"], ["", "Champions & records", "Titles, finishes and records"], ["", "Eras", "How the league has changed"]] }];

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
    var body = strip(S) + GROUPS.map(function (g) {
      return '<p class="rplbl">' + esc(g.name) + (g.note ? ' <span class="rpgn">· ' + esc(g.note) + "</span>" : "") + '</p><div class="card rpsec">' + g.rows.map(function (r) {
        if (!r[0]) return '<div class="rprow rpplan" aria-disabled="true"><span class="in"><b>' + esc(r[1]) + "</b><small>" + esc(r[2]) + "</small></span>" + chip("", "Planned") + "</div>";
        return btn("rpopen", "rprow", ' data-v="' + esc(r[0]) + '"', '<span class="in"><b>' + esc(r[1]) + "</b><small>" + esc(r[2]) + '</small></span><span class="chev" aria-hidden="true">›</span>');
      }).join("") + "</div>";
    }).join("");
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
        return '<button class="capall rpcrow" data-act="rpcapt" data-fid="' + esc(r.t.id) + '" aria-label="' + esc(r.t.name + ", cap breakdown") + '"><span><b>' + esc(r.t.name) + "</b>" + (you ? ' <span class="sctag">Yours</span>' : "") +
          (r.flags.length ? '<small class="rpflags">' + r.flags.map(function (f) { return chip(f[0], esc(f[1])); }).join(" ") + "</small>" : "") + "</span>" +
          '<span class="' + (r.room != null && r.room < 0 ? "wn" : "") + '">' + (r.room == null ? "—" : k(r.room)) + "</span>" +
          "<span>" + r.c.active + (lim.roster ? '<small class="mu">/' + lim.roster + "</small>" : "") + "</span>" +
          "<span>" + r.c.ir + " · " + r.c.taxi + "</span></button>";
      }).join("") + "</div>" +
      '<div class="mu sm rpnote">Cap space counts IR at half and taxi at $0. Tap a team for its cap breakdown.</div>' +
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
  // the cap figures on their own labeled line under each team, apart from the limit counts (Keith 2026-12-05: "put the current-year cap space and
  // next-year committed salary on their own clearly labeled line"): this season's cap space (the Cap room figure) and next season's committed
  // salary (the All teams sheet's own figure, lib/adjust.js commitments, no adjustments); "—" when a contract amount is unknown, never a guess
  function capLine(S, t) {
    var m = S.model, season = m.season, b = t.cap && A && A.capBreakdown ? A.capBreakdown(t, t.cap) : null;
    var room = m.capLimit != null && b && b.capCharge != null ? m.capLimit - b.capCharge : null;
    var unk = { known: false, total: null, state: "unavailable" }, ys = A && A.commitments ? A.commitments(t, season, unk, unk, 2) : [], nx = ys[1], next = nx && !nx.hitsIncomplete ? nx.hits : null;
    return '<div class="rpcapl"><span>' + season + " cap space <b>" + (room == null ? "—" : k(room)) + "</b></span><span>" + (season + 1) + " committed <b>" + (next == null ? "—" : k(next)) + "</b></span></div>";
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
          (r.mym == null ? '<span class="mu">' + (mst === "error" ? "—" : "…") + "</span>" : cell(r.mym, r.mmax)) + "</button>" + capLine(S, r.t);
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

  // ---------- Activity & Records: the report filter (Keith 2026-12-05, approving the revised design) ----------
  // "Keep both filter modes. Seasons should let me select one year or several, including nonconsecutive years. Custom dates should use From and
  // To. Start with verified 2026 coverage. Default Trade Activity to the start of the league season and Roster Activity to the start of the real
  // auction. Show the exact selected years or dates. As older seasons are added, flag any known gaps so partial results are clear."
  // Coverage is what the read itself holds: MFL's transactions export for the league season (the read League › Transactions makes), from its first
  // row through today. Only that season is offered until older seasons are wired in; each season carries its known gaps (none inside 2026), and a
  // selection that touches a gap says "Partial" with the missing dates.
  function txLib() { var g = typeof globalThis !== "undefined" ? globalThis : null; return (g && g.UPS2027 && g.UPS2027.transactions) || null; }
  function trLib() { var g = typeof globalThis !== "undefined" ? globalThis : null; return (g && g.UPS2027 && g.UPS2027.trades) || null; }
  var MON3 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function etDate(unix) { try { return new Date(unix * 1000).toLocaleString("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).slice(0, 10); } catch (e) { return new Date(unix * 1000).toISOString().slice(0, 10); } }
  function todayEt(S) { return etDate(Math.floor((S && S.nowMs != null ? S.nowMs : Date.now()) / 1000)); }
  function dfmt(d, yr) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ""); return m ? MON3[parseInt(m[2], 10) - 1] + " " + parseInt(m[3], 10) + (yr ? ", " + m[1] : "") : String(d || ""); }
  function rfmt(f, t) { return f === t ? dfmt(f, true) : dfmt(f, f.slice(0, 4) !== t.slice(0, 4)) + " – " + dfmt(t, true); }
  // the real FA Auction's first nomination, after the Jul 14-17 test run (Keith 2026-12-05: "Those results from July were test results"; #1619)
  var AUCTION_START = { "2026": "2026-07-25" };
  // known gaps in MFL's transactions, by season: none inside 2026. When older seasons are added, their gaps go here (#1619: 2025-11-28 → 2026-03-07).
  var KNOWN_GAPS = {};
  function moves(S) { var r = S.lgd && S.lgd.tx, X = txLib(); return r && r.state === "ok" && X ? X.parse(r.data) : null; }
  function coverOf(S, mv) {
    var y = String(S.model.season), first = 0;
    (mv || []).forEach(function (x) { if (x.at && (!first || x.at < first)) first = x.at; });
    var to = todayEt(S);
    return first ? [{ y: y, from: etDate(first), to: to, gaps: KNOWN_GAPS[y] || [] }] : [];
  }
  function fdef(S, id) {
    var y = String(S.model.season);
    return id === "roster" && AUCTION_START[y] ? { mode: "dates", from: AUCTION_START[y], to: todayEt(S) } : { mode: "seasons", years: [y] };
  }
  // the filter in force: { label, isDef, test(unix), partial } (partial: the known gaps the selection touches, as "Mar 1 – Mar 6, 2026")
  function filt(S, id, cv) {
    var saved = (S.rp.flt || {})[id], f = saved || fdef(S, id), ys = cv.map(function (c) { return c.y; });
    if (f.mode === "seasons") {
      var sel = f.years.filter(function (y) { return ys.indexOf(y) >= 0; }).sort().reverse();
      if (!sel.length) sel = ys.slice(0, 1);
      var span = cv.filter(function (c) { return sel.indexOf(c.y) >= 0; });
      return { mode: "seasons", years: sel, label: (sel.length > 1 ? "Seasons " : "Season ") + sel.join(", "), isDef: !saved,
        test: function () { return true; }, partial: gapsIn(span, "", "") };
    }
    var lo = cv.length ? cv[cv.length - 1].from : f.from, hi = cv.length ? cv[0].to : f.to;
    var from = f.from < lo ? lo : f.from, to = f.to > hi ? hi : f.to;
    return { mode: "dates", from: from, to: to, label: rfmt(from, to), isDef: !saved,
      test: function (at) { var d = etDate(at); return d >= from && d <= to; }, partial: gapsIn(cv, from, to) };
  }
  function gapsIn(cv, from, to) {
    var out = [];
    cv.forEach(function (c) { (c.gaps || []).forEach(function (g) { if (!from || (g[0] <= to && g[1] >= from)) out.push(rfmt(g[0], g[1])); }); });
    return out;
  }
  var FL_LABEL = { roster: "Pickups", trades: "Trades", results: "Trades made", auction: "Auction wins" };
  function flButton(S, id, F) {
    return '<div class="rpdr"><span class="mkh">' + esc(FL_LABEL[id]) + "</span>" + btn("rpdr", "rpdrb", ' data-v="' + id + '" aria-haspopup="dialog"', "<span>" + esc(F.label) + (F.isDef ? ' <small class="mu">· default</small>' : "") + '</span><span class="chev" aria-hidden="true">›</span>') + "</div>" +
      (F.partial.length ? '<div class="rpcsum">' + chip("wn", esc("Partial · no MFL data " + F.partial.join(", "))) + "</div>" : "");
  }
  // the sheet: Seasons (checkboxes, any combination) or Custom dates (From / To), both limited to the coverage; Cancel / Apply; Reset to default
  function flSheet(S, cv) {
    var id = S.rp.drOpen; if (!id || !cv.length) return "";
    var F = filt(S, id, cv), dr = S.rp.fdraft || {}, mode = dr.mode || F.mode;
    var years = dr.years || (F.mode === "seasons" ? F.years : []), lo = cv[cv.length - 1].from, hi = cv[0].to;
    var from = dr.from || (F.mode === "dates" ? F.from : lo), to = dr.to || (F.mode === "dates" ? F.to : hi);
    var tabs = '<div class="seg rpfm" role="group" aria-label="Filter by">' + [["seasons", "Seasons"], ["dates", "Custom dates"]].map(function (x) { return '<button type="button" data-act="rpfm" data-v="' + x[0] + '" aria-pressed="' + (mode === x[0]) + '">' + x[1] + "</button>"; }).join("") + "</div>";
    var seasons = '<div class="rpyrs"' + (mode === "seasons" ? "" : " hidden") + ">" + cv.map(function (c) {
      return '<label class="rpyr"><input type="checkbox" name="rpyr" value="' + esc(c.y) + '"' + (years.indexOf(c.y) >= 0 ? " checked" : "") + '><span><b>' + esc(c.y) + '</b><small class="mu">' + esc(rfmt(c.from, c.to) + (c.gaps.length ? " · gaps" : "")) + "</small></span></label>";
    }).join("") + '<div class="mu sm">Pick one or more; they don’t have to be next to each other.' + (cv.length < 2 ? " Earlier seasons come with the history data." : "") + "</div></div>";
    var dates = '<div class="rpdrf"' + (mode === "dates" ? "" : " hidden") + '><label class="mkh" for="rpfrom">From</label><input id="rpfrom" class="mksel" type="date" value="' + esc(from) + '" min="' + esc(lo) + '" max="' + esc(hi) + '">' +
      '<label class="mkh" for="rpto">To</label><input id="rpto" class="mksel" type="date" value="' + esc(to) + '" min="' + esc(lo) + '" max="' + esc(hi) + '">' +
      '<div class="mu sm">Covered: ' + cv.slice().reverse().map(function (c) { return esc(rfmt(c.from, c.to)); }).join(" · ") + ".</div></div>";
    return '<div class="layer"><div class="scrim" data-act="rpdrx"></div><div class="sheet still" role="dialog" aria-modal="true" aria-label="Choose seasons or dates"><div class="grab"></div>' +
      '<div class="top"><h3>' + esc(FL_LABEL[id]) + "</h3></div>" + tabs + seasons + dates +
      '<div class="rpdrbtns">' + btn("rpdrx", "btn", "", "Cancel") + btn("rpdrok", "btn pri", "", "Apply") + "</div>" +
      '<div class="ctr">' + btn("rpdrreset", "link", ' data-v="' + id + '"', "Reset to default") + "</div></div></div>";
  }
  // the shared frame of an Activity & Records report: header with the exact selection, then the load / error states, else the body
  function actFrame(S, h, id, title, draw) {
    var m = S.model, r = S.lgd && S.lgd.tx, X = txLib();
    var head = function (label) { return '<div class="hdw"><div class="hd">' + btn("rpback", "ib rpbk", ' aria-label="Back to Reports"', "‹") + "<h1>" + esc(title) + "</h1></div>" + (label ? '<div class="asof">' + esc(label) + "</div>" : "") + "</div>"; };
    if (!m || !m.teams || !m.teams.length) return h.scroller(head(""), '<div class="card"><div class="ex">Teams aren’t loaded yet.</div></div>');
    if (!X || !S.tx) return h.scroller(head(""), '<div class="card"><div class="ex">Transactions aren’t available in this build.</div></div>');
    if (r && r.state === "error") return h.scroller(head(""), '<div class="card hl"><b>Transactions couldn’t be read.</b>' + btn("rpretry", "btn blk", "", "Try again") + "</div>");
    var mv = moves(S);
    if (!mv) return h.scroller(head(""), '<div class="mu ctr sm">Loading transactions…</div>');
    var cv = coverOf(S, mv);
    if (!cv.length) return h.scroller(head(m.season + " season"), '<div class="card"><div class="ex">No transactions yet this season.</div></div>');
    var F = filt(S, id, cv);
    return h.scroller(head(F.label), flButton(S, id, F) + draw(mv.filter(function (x) { return F.test(x.at); }), F)) + flSheet(S, cv);
  }
  function nameOf(S, fid) { var t = S.model.teams.filter(function (x) { return x.id === fid; })[0]; return t ? t.name : "Team " + fid; }
  function k1(v) { return "$" + (Math.round(v / 100) / 10) + "K"; }

  // ---------- Roster activity (Keith 2026-12-05: "keep total winning-bid dollars and show average pickup cost across all adds. Count each
  // free-agent pickup at $1K and each blind-bid pickup at its winning price. Show pickup counts at $4K or less and above $4K. Label average winning
  // bid separately if displayed."; "Waivers, free agents, blind bids and drops belong in Roster Activity") ----------
  // From the same transactions read: FREE_AGENT adds ($1K each) and BBID_WAIVER wins (the winning bid), and the drops on those moves. Auction wins
  // are not pickups (Auction value covers them). A waiver win with no bid would be counted with its price unknown, never as $0.
  function rosterRows(S, list) {
    var by = {};
    S.model.teams.forEach(function (t) { by[t.id] = { t: t, fa: 0, bb: 0, unk: 0, bid: 0, lo: 0, hi: 0, drop: 0 }; });
    list.forEach(function (x) {
      var b = by[x.fid]; if (!b || x.kind !== "waiver") return;
      b.drop += (x.drop || []).length;
      (x.add || []).forEach(function () {
        var c = x.type === "FREE_AGENT" ? 1000 : x.bid != null && isFinite(x.bid) ? x.bid : null;
        if (c == null) { b.unk++; return; }
        if (x.type === "FREE_AGENT") b.fa++; else { b.bb++; b.bid += c; }
        if (c <= 4000) b.lo++; else b.hi++;
      });
    });
    return Object.keys(by).map(function (id) { var b = by[id]; b.n = b.fa + b.bb + b.unk; b.cost = b.fa * 1000 + b.bid; b.priced = b.fa + b.bb; return b; })
      .sort(function (a, b) { return b.n - a.n || String(a.t.name).localeCompare(String(b.t.name)); });
  }
  function rosterActivity(S, h) {
    return actFrame(S, h, "roster", "Roster activity", function (list) {
      var rows = rosterRows(S, list), me = mine(S);
      var T = rows.reduce(function (a, x) { ["n", "lo", "hi", "unk", "cost", "bid", "bb", "fa", "drop", "priced"].forEach(function (f) { a[f] += x[f]; }); return a; }, { n: 0, lo: 0, hi: 0, unk: 0, cost: 0, bid: 0, bb: 0, fa: 0, drop: 0, priced: 0 });
      var ok = T.lo + T.hi + T.unk === T.n;
      var sum = chip("", esc(plural(T.n, "pickup", "pickups") + " · avg cost " + (T.priced ? k1(T.cost / T.priced) : "—"))) + " " + chip("", esc(k(T.bid) + " winning bids")) + " " +
        chip(ok ? "" : "cr", esc(T.lo + " at $4K or less + " + T.hi + " over $4K" + (T.unk ? " + " + T.unk + " price unknown" : "") + " = " + (T.lo + T.hi + T.unk))) + " " + chip("", esc(plural(T.drop, "drop", "drops")));
      return '<div class="card rpcap"><div class="rpcsum">' + sum + "</div>" +
        '<div class="capall capallh rpnum rprarow"><span>Team</span><span>Adds</span><span>Avg</span><span>≤$4K</span><span>&gt;$4K</span></div>' +
        rows.map(function (x) {
          var sub = [x.fa ? x.fa + " free agent" : "", x.bb ? x.bb + " blind bid · " + k(x.bid) + " winning bids · avg winning bid " + k1(x.bid / x.bb) : "", x.drop ? plural(x.drop, "drop", "drops") : "", x.unk ? x.unk + " price unknown" : ""].filter(Boolean).join(" · ");
          return '<div class="capall rpnum rprarow"><span><b>' + esc(x.t.name) + "</b>" + (x.t.id === me ? ' <span class="sctag">Yours</span>' : "") + "</span><span>" + x.n + "</span><span>" + (x.priced ? k1(x.cost / x.priced) : "—") + "</span><span>" + x.lo + "</span><span>" + x.hi + "</span>" +
            (sub ? '<small class="mu rptsub rpwide">' + esc(sub) + "</small>" : "") + "</div>";
        }).join("") + "</div>" +
        '<div class="mu sm rpnote">Avg = average pickup cost: $1K for a free agent, the winning bid for a blind bid.</div>';
    });
  }

  // ---------- Trade activity (Keith 2026-12-05: "Remove adds counts everywhere ... Keep trade counts, shared ranks, every tied 'Most with' partner,
  // and the players, picks and any cap money exchanged. Align the Trades, Players In/Out and Picks In/Out columns on narrow screens. Give the
  // partner list its own line so it can wrap. Remove redundant labels and fields unrelated to trades.") ----------
  // Per team in the selection: trades, a shared league rank (T = tied), players and picks In (received) and Out (sent), every partner tied for
  // "Most with" and the common count, and cap money when any moved. A tap opens that team's trades here in Reports; Back returns to the same spot.
  function isP(x) { return /^(P_)?\d+$/.test(x); }
  function isK(x) { return /^(FP|DP)_/.test(x); }
  function capOf(list) { return list.reduce(function (a, x) { var m = /^BB_(\d+(?:\.\d+)?)$/.exec(x); return a + (m ? Number(m[1]) : 0); }, 0); }
  function tradeRows(S, list) {
    var by = {};
    S.model.teams.forEach(function (t) { by[t.id] = { t: t, n: 0, partners: {}, pIn: 0, pOut: 0, kIn: 0, kOut: 0, cIn: 0, cOut: 0 }; });
    var side = function (r, got, gave, other) {
      if (!r) return; r.n++; r.partners[other] = (r.partners[other] || 0) + 1;
      r.pIn += got.filter(isP).length; r.pOut += gave.filter(isP).length; r.kIn += got.filter(isK).length; r.kOut += gave.filter(isK).length; r.cIn += capOf(got); r.cOut += capOf(gave);
    };
    list.forEach(function (m) { if (m.kind === "trade") { side(by[m.fid], m.gave2 || [], m.gave1 || [], m.fid2); side(by[m.fid2], m.gave1 || [], m.gave2 || [], m.fid); } });
    var rows = Object.keys(by).map(function (id) { return by[id]; }).sort(function (a, b) { return b.n - a.n || String(a.t.name).localeCompare(String(b.t.name)); });
    rows.forEach(function (x) {
      var above = rows.filter(function (y) { return y.n > x.n; }).length, same = rows.filter(function (y) { return y.n === x.n; }).length;
      x.rank = (same > 1 ? "T" : "") + (above + 1);
    });
    return rows;
  }
  function mostWith(S, x) {
    var ks = Object.keys(x.partners); if (!ks.length) return "";
    var top = Math.max.apply(null, ks.map(function (id) { return x.partners[id]; }));
    var tied = ks.filter(function (id) { return x.partners[id] === top; }).map(function (id) { return nameOf(S, id); }).sort(function (a, b) { return a.localeCompare(b); });
    return "Most with " + tied.join(", ") + (tied.length > 1 ? " (" + top + " each)" : top > 1 ? " (" + top + ")" : "");
  }
  function tradeActivity(S, h) {
    return actFrame(S, h, "trades", "Trade activity", function (list) {
      var rows = tradeRows(S, list), me = mine(S), n = list.filter(function (x) { return x.kind === "trade"; }).length, none = rows.filter(function (x) { return !x.n; }).length;
      return '<div class="card rpcap"><div class="rpcsum">' + chip("", esc(plural(n, "trade", "trades"))) + (none ? " " + chip("", esc(none + " " + (none === 1 ? "team hasn’t" : "teams haven’t") + " traded")) : "") + "</div>" +
        '<div class="capall capallh rpnum rptarow rpth1" aria-hidden="true"><span></span><span></span><span class="rpspan">Players</span><span class="rpspan">Picks</span></div>' +
        '<div class="capall capallh rpnum rptarow"><span>Team</span><span>Trades</span><span>In</span><span>Out</span><span>In</span><span>Out</span></div>' +
        rows.map(function (x) {
          var cap = x.cIn || x.cOut ? "Cap money " + (x.cIn ? "in " + k(x.cIn) : "") + (x.cIn && x.cOut ? " · " : "") + (x.cOut ? "out " + k(x.cOut) : "") : "";
          var sub = [mostWith(S, x), cap].filter(Boolean);
          var cells = "<span><b>" + x.n + '</b></span><span class="ok">' + x.pIn + '</span><span class="cr">' + x.pOut + '</span><span class="ok">' + x.kIn + '</span><span class="cr">' + x.kOut + "</span>";
          var name = '<span><b><span class="rprk">' + esc(x.rank) + "</span> " + esc(x.t.name) + "</b>" + (x.t.id === me ? ' <span class="sctag">Yours</span>' : "") + "</span>";
          var subs = sub.map(function (s) { return '<small class="mu rptsub rpwide">' + esc(s) + "</small>"; }).join("");
          if (!x.n) return '<div class="capall rpnum rptarow">' + name + cells + "</div>";
          return '<button class="capall rpnum rptarow" data-act="rptt" data-fid="' + esc(x.t.id) + '" aria-label="' + esc(x.t.name + ", rank " + x.rank + ", " + plural(x.n, "trade", "trades")) + '">' + name + cells + subs + "</button>";
        }).join("") + "</div>" +
        '<div class="mu sm rpnote">In = received · Out = sent · T = tied. Tap a team for its trades.</div>';
    });
  }
  // a team's trades in the selection, newest first: the date and partner, then what it received and what it sent (players, picks, cap money)
  function asset(S, tok) {
    var t = String(tok || "").toUpperCase(), TR = trLib();
    if (isP(t)) { var p = who(S, t.replace(/^P_/, "")); return '<button class="link rpname" data-act="card" data-pid="' + esc(p.id) + '" data-x="1">' + esc(p.name) + "</button>" + (p.pos ? ' <span class="mu sm">' + esc(posText(p.pos)) + "</span>" : ""); }
    return esc(TR && TR.tokenLabel ? TR.tokenLabel(S, t) : t);
  }
  function tradeTeam(S, h) {
    var fid = S.rp.ttFid, label = nameOf(S, fid);
    var out = actFrame(S, h, "trades", label, function (list) {
      var mine2 = list.filter(function (x) { return x.kind === "trade" && (x.fid === fid || x.fid2 === fid); });
      if (!mine2.length) return '<div class="card"><div class="ex">No trades in this selection.</div></div>';
      return '<div class="rpcsum">' + chip("", esc(plural(mine2.length, "trade", "trades"))) + "</div>" + mine2.map(function (x) {
        var a = x.fid === fid, other = a ? x.fid2 : x.fid, got = (a ? x.gave2 : x.gave1) || [], gave = (a ? x.gave1 : x.gave2) || [];
        var part = function (lbl, toks, cls) { return '<div class="rptxs"><span class="rplab ' + cls + '">' + lbl + "</span><span>" + (toks.length ? toks.map(function (t) { return '<span class="rptxa">' + asset(S, t) + "</span>"; }).join("") : '<span class="mu">Nothing</span>') + "</span></div>"; };
        return '<div class="card rptx"><div class="lps"><span>' + esc(dfmt(etDate(x.at), true)) + " · with " + esc(nameOf(S, other)) + "</span></div>" + part("In", got, "ok") + part("Out", gave, "cr") + "</div>";
      }).join("");
    });
    // Back returns to Trade activity where it was (not to the hub)
    return out.replace('data-act="rpback" aria-label="Back to Reports"', 'data-act="rpttback" aria-label="Back to Trade activity"');
  }

  // ---------- Cap room › a team's cap breakdown, inside Reports (Keith 2026-12-05: "Keep the Cap Room team breakdown inside Reports. Back should
  // return me to the same spot in Cap Room. Keep 'View team' as the link to the regular team page.") ----------
  // The Contracts screen's own cap card with its Breakdown open (lib/tabviews.js capCard: no second cap formula), then the roster counts.
  function tvLib() { var g = typeof globalThis !== "undefined" ? globalThis : null; return (g && g.UPS2027 && g.UPS2027.tabviews) || null; }
  function capTeam(S, h) {
    var m = S.model, t = m && m.teams ? m.teams.filter(function (x) { return x.id === S.rp.capFid; })[0] : null, T = tvLib();
    var top = '<div class="hdw"><div class="hd">' + btn("rpcapback", "ib rpbk", ' aria-label="Back to Cap room"', "‹") + "<h1>" + esc(t ? t.name : "Team") + "</h1></div>" + '<div class="asof">' + esc((m ? m.season + " · " : "") + "cap breakdown") + "</div></div>";
    if (!t || !T || !T.capCard) return h.scroller(top, '<div class="card"><div class="ex">The cap breakdown isn’t available.</div></div>');
    var S2 = Object.create(S); S2.ct = { bd: true }; S2.cxUi = null;
    var c = t.counts || { active: 0, ir: 0, taxi: 0 }, lim = m.limits || {};
    var body = T.capCard(S2, t) + '<div class="card"><div class="cl"><span>Active</span><b>' + c.active + (lim.roster ? " / " + lim.roster : "") + '</b></div><div class="cl"><span>IR</span><b>' + c.ir + '</b></div><div class="cl"><span>Taxi</span><b>' + c.taxi + "</b></div></div>" +
      '<div class="rblink"><button class="link" data-act="rpteam" data-fid="' + esc(t.id) + '">View team ›</button></div>';
    return h.scroller(top, body);
  }

  // ---------- Trade results (Keith 2026-12-05: "Keep Trade Results and Auction Value on their agreed rebuilds, using points while rostered through
  // the latest finalized week"; the scoring rulings on #1619) ----------
  // Each trade in the selection, newest first: what each side received and the points those players scored WHILE ON THAT TEAM'S ROSTER, starts and
  // bench apart, in finalized weeks only (Team › Performance's own cutoff, lib/tabviews.js completion). Attribution is MFL's finalized weekly roster
  // and lineup (weeklyResults): each player-week counted once even when a team plays more than one matchup. A blank score in a finalized week is
  // resolved against MFL's finalized player scores (playerScores): a score there is used; no row there is 0, "no points recorded"; that week's scores
  // unreadable is Unknown, never 0. A player-week on two teams' rosters is flagged for review and not counted. Picks and cap money are listed apart
  // and never scored.
  // #1636 review (Keith 2026-12-05): the stint is the trade's own: it ends at the receiving team's first drop or trade of that player after the
  // trade, so weeks after a later waiver or free-agent re-add are not counted (the drop and re-add themselves stay in Roster activity). IR and taxi
  // weeks (MFL's weekly roster status, TYPE=rosters&W=; weeklyResults lists the active roster only) are shown as their own IR/Taxi figure, never
  // added to Starts or Bench. A side with an Unknown or review week is marked incomplete.
  // Scoring breakdown (Keith 2026-12-05): Starter = points that counted in the team's score (MFL's starters; their sum is the team score in every
  // 2026 team-week), led for each side; per player starts and points per start (zeros and negatives included; "No starts" when none); Bench and
  // IR/Taxi apart; Rostered = Starter + Bench + IR/Taxi. Ownership of a week follows the player's own NFL kickoff: a trade made after his game
  // leaves that week with the old team; a drop or trade-away after his game keeps that week in this stint (MFL's weekly roster is taken at the
  // week's end and no longer lists him, so his points come from playerScores and, not having counted, are Bench, or IR/Taxi if he was there the
  // week before); a drop before his game ends the stint, so a reclaim's points are the new stint's. A blank is 0 only when the week is final,
  // its rosters were read, and that week's player scores were read and aren't empty.
  function etDay(unix) { try { return new Date(unix * 1000).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric" }); } catch (e) { return ""; } }
  function lastKick(days, w) { var g = days && days[String(w)] || [], m = 0; g.forEach(function (x) { var k2 = parseInt(x.kickoff, 10); if (k2 > m) m = k2; }); return m; }
  function arr(x) { return x == null ? [] : Array.isArray(x) ? x : [x]; }
  function num(s) { if (typeof s === "number") return isFinite(s) ? s : null; var t = String(s == null ? "" : s).trim(); return /^-?\d+(?:\.\d+)?$/.test(t) ? Number(t) : null; }
  // one week of MFL's weeklyResults -> { fid: { pid: { start: bool, score: number|null (blank) } } } (each team once) and the players on two rosters
  function rosterWeek(raw) {
    var wr = raw && raw.weeklyResults, by = {}, seen = {}, dup = {};
    var teams = [];
    arr(wr && wr.matchup).forEach(function (m) { teams = teams.concat(arr(m && m.franchise)); });
    teams = teams.concat(arr(wr && wr.franchise));
    teams.forEach(function (f) {
      var fid = String(f && f.id || ""); if (!fid || by[fid]) return;
      var r = by[fid] = {};
      var put = function (pid, start, score) { pid = String(pid || ""); if (!/^\d+$/.test(pid) || r[pid]) return; r[pid] = { start: start, score: score }; if (seen[pid] && seen[pid] !== fid) dup[pid] = true; else seen[pid] = fid; };
      var ps = arr(f.player);
      if (ps.length) ps.forEach(function (p) { put(p && p.id, String(p && p.status) === "starter", num(p && p.score)); });
      else { String(f.starters || "").split(",").forEach(function (p) { put(p.trim(), true, null); }); String(f.nonstarters || "").split(",").forEach(function (p) { put(p.trim(), false, null); }); }
    });
    return { by: by, dup: dup };
  }
  // the kickoff of club's game in week w (0 = a bye, or the club isn't known)
  function clubKick(days, w, club) {
    var c = String(club || "").toUpperCase(), k = 0; if (!c) return 0;
    (days && days[String(w)] || []).forEach(function (x) { (x && x.teams || []).forEach(function (t) { if (String(t && t.id || "").toUpperCase() === c) k = parseInt(x.kickoff, 10) || 0; }); });
    return k;
  }
  function firstKick(days, w) { var g = days && days[String(w)] || [], m = 0; g.forEach(function (x) { var k2 = parseInt(x.kickoff, 10); if (k2 && (!m || k2 < m)) m = k2; }); return m; }
  // one week of MFL's weekly rosters (TYPE=rosters&W=) -> { by: { fid: { pid: "IR" | "TAXI" } }, dup: { pid: true } }: the reserve players only
  // (the active roster comes from weeklyResults); a player listed by two teams that week is marked
  function reserveWeek(raw) {
    var by = {}, seen = {}, dup = {};
    arr(raw && raw.rosters && raw.rosters.franchise).forEach(function (f) {
      var fid = String(f && f.id || ""); if (!fid) return;
      var r = by[fid] = by[fid] || {};
      arr(f.player).forEach(function (p) {
        var pid = String(p && p.id || ""), st = String(p && p.status || "").toUpperCase(); if (!/^\d+$/.test(pid)) return;
        if (seen[pid] && seen[pid] !== fid) dup[pid] = true; else seen[pid] = fid;
        if (st === "INJURED_RESERVE") r[pid] = "IR"; else if (st === "TAXI_SQUAD") r[pid] = "TAXI";
      });
    });
    return { by: by, dup: dup };
  }
  // when team fid next let the player go after the trade (dropped him, or traded him away), from every move MFL lists; 0 = still there
  function leftAt(all, pid, fid, at) {
    var out = 0, has = function (a) { return (a || []).some(function (t) { return String(t).replace(/^P_/, "") === pid; }); };
    (all || []).forEach(function (m) {
      if (!(m.at > at) || (out && m.at >= out)) return;
      var gone = m.kind === "trade" ? (m.fid === fid && has(m.gave1)) || (m.fid2 === fid && has(m.gave2)) : m.fid === fid && has(m.drop);
      if (gone) out = m.at;
    });
    return out;
  }
  // ---------- Trade results v4 (Keith 2026-12-05): what each team received, then Total, Starter and Points vs median; a tap for players;
  // Newest or a points sort; team and date filters; a three-team deal is one card ----------
  // vs median: each start's score minus the median score of every UPS starter at his position group that week (QB, RB, WR, TE, PK, PN, DL =
  // DT+DE, LB, DB = CB+S), whatever slot he filled: a QB in the superflex slot is in the QB pool, an RB or WR in an offensive flex slot is in his
  // own pool. Even pools take the mean of the two middle scores. A week's pool is verified only when every starter's position and score is known
  // (blanks resolved as above); a start without a verified pool is shown as missing coverage, never as 0.
  // Kickoffs follow the player's NFL team THAT week (the NFL box score, lib/boxlog.js; a week without a box takes the club of the weeks on either
  // side when they agree). Where a move falls inside a week and his club that week can't be verified (and he scored), the week is Unknown and the
  // total incomplete.
  // Three-team deals: MFL stores only two-party trades, so the app's three-team engine (worker/src/trade_3way.js) runs one deal as two or three
  // MFL trades and stamps each leg's comment "[Commish-processed: 3-way] 3-way <deal id> …" (the id of its ups_3way_trades row). Legs are one
  // deal only when they carry the same deal id; timing and a team triangle never link legs (unrelated trades can share a second). Older
  // multi-team legs have no such record and stay separate cards (2026-07-22 = deal 72cea017…, three legs).
  var DEAL_RE = /\[Commish-processed: 3-way\]\s*3-way ([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/i;
  function dealId(m) { var r = DEAL_RE.exec(String((m && m.comments) || "")); return r ? r[1].toLowerCase() : ""; }
  function stLib() { var g = typeof globalThis !== "undefined" ? globalThis : null; return (g && g.UPS2027 && g.UPS2027.standings) || null; }
  function gOf(S, pid) { var ST = stLib(), p = String(who(S, pid).pos || "").toUpperCase(); return (ST && ST.GROUP && ST.GROUP[p]) || ""; }
  // the player's NFL club in week w: { club } (verified), { pending: true } (box not read yet), {} (can't be established); need[] collects box reads
  function clubIn(S, pid, w, need) {
    var r = S.intel && S.intel.box && S.intel.box[pid];
    if (!r || r.state === "loading") { if (!r && need) need[pid] = 1; return { pending: true }; }
    if (r.state !== "ok" || !r.data || !r.data.weeks) return {};
    var W0 = r.data.weeks, t = function (k) { var e = W0[k]; return e && e.box && e.box.team ? e.box.team : ""; };
    if (t(w)) return { club: t(w) };
    var a = "", b = "";
    for (var i = w - 1; i >= 1 && !a; i--) a = t(i);
    for (var j = w + 1; j <= 22 && !b; j++) b = t(j);
    var now = String(who(S, pid).team || "").toUpperCase();
    if (a && b) return a === b ? { club: a } : {};
    if (a && a === now) return { club: a };
    if (b && b === now) return { club: b };
    return {};
  }
  // a start's score and one week's pools: { fid: ..., med: { g: { v, n, mid: [{ pid, fid, v }] } | null } }
  function scoreRow(S, w, pid, row, cov) {
    if (row && row.score != null) return { v: row.score };
    var ps = S.intel && S.intel.scores && S.intel.scores[w];
    if (!ps || ps.state !== "ok" || !cov[w]) return { unk: true };
    var x = ps.data.scores[pid];
    return typeof x === "number" ? { v: x } : typeof x === "string" ? { unk: true } : { v: 0, none: true };
  }
  function medWeek(S, w, R, cov) {
    var pools = {}, bad = {}, all = false;
    Object.keys(R.by).forEach(function (fid) {
      Object.keys(R.by[fid]).forEach(function (pid) {
        var row = R.by[fid][pid]; if (!row.start) return;
        var g = gOf(S, pid); if (!g) { all = true; return; }
        var sc = scoreRow(S, w, pid, row, cov);
        if (sc.unk) { bad[g] = true; return; }
        (pools[g] = pools[g] || []).push({ pid: pid, fid: fid, v: sc.v });
      });
    });
    var out = {};
    Object.keys(pools).forEach(function (g) {
      if (all || bad[g]) { out[g] = null; return; }
      var L0 = pools[g].slice().sort(function (a, b) { return a.v - b.v || Number(a.pid) - Number(b.pid); }), n = L0.length, h = Math.floor(n / 2);
      var mid = n % 2 ? [L0[h]] : [L0[h - 1], L0[h]];
      out[g] = { v: mid.reduce(function (s, x) { return s + x.v; }, 0) / mid.length, n: n, mid: mid };
    });
    if (all) Object.keys(bad).forEach(function (g) { out[g] = null; });
    return out;
  }
  function anyRow(R, pid) { return Object.keys(R.by).some(function (f) { var r = R.by[f][pid]; return r && r.score != null; }); }
  // a received player's weeks in this trade's stint on team fid (finalized weeks 1..wk): totals and each week { w, r: "S"|"B"|"R", v, med }
  function whileRostered(S, C, pid, fid, at, wk, left, need) {
    var o = { s: 0, sw: 0, b: 0, bw: 0, r: 0, rw: 0, none: 0, unk: [], dup: [], md: 0, mc: 0, wks: [] }, days = C.days;
    for (var w = 1; w <= wk; w++) {
      var f0 = firstKick(days, w), l0 = lastKick(days, w), nx = firstKick(days, w + 1), tIn = f0 && at >= f0 && at < l0, lIn = left && f0 && left > f0 && left <= l0, kp = 0;
      if (tIn || lIn) {
        var cl = clubIn(S, pid, w, need), nil = !anyRow(C.W[w], pid) && scoreRow(S, w, pid, null, C.cov).none;   // no points recorded that week (no team's row, none in MFL's scores): no stint can gain or lose any
        if (cl.pending && !nil) { o.wait = true; continue; }
        if (cl.club) kp = clubKick(days, w, cl.club); else if (!nil && !cl.pending) { o.unk.push(w); continue; }
      }
      var end = kp || l0; if (end && at >= end) continue;              // he had played (or the week was over) when traded
      var beg = kp || f0; if (left && beg && left <= beg) break;       // let go before his game: another stint from here
      var R = C.W[w], row = R.by[fid] && R.by[fid][pid], Q = C.RS[w], res = !row && Q && Q.by[fid] && Q.by[fid][pid], gone = false;
      if (!row && !res) {
        if (left && left > (kp || l0) && (!nx || left < nx)) { var Q0 = C.RS[w - 1]; gone = true; res = Q0 && Q0.by[fid] && Q0.by[fid][pid]; }   // let go after his game this week: MFL's week-end roster no longer lists him
        else continue;
      }
      if (!gone && (R.dup[pid] || (Q && Q.dup[pid]))) { o.dup.push(w); continue; }
      var sc = scoreRow(S, w, pid, row, C.cov); if (sc.unk) { o.unk.push(w); continue; }
      if (sc.none) o.none++;
      var v = sc.v, e = { w: w, v: v };
      if (res) { o.r += v; o.rw++; e.r = "R"; } else if (row && row.start) {
        o.s += v; o.sw++; e.r = "S";
        var mw = C.med(w), M = mw[gOf(S, pid)]; if (M) { e.med = M; o.md += v - M.v; o.mc++; }
      } else { o.b += v; o.bw++; e.r = "B"; }
      o.wks.push(e);
    }
    return o;
  }
  function p1(n) { var t = (Math.round(n * 10) / 10).toFixed(1); return t === "-0.0" ? "0.0" : t.charAt(0) === "-" ? "−" + t.slice(1) : t; }
  function sg(n) { var t = p1(n); return t === "0.0" ? "±0.0" : t.charAt(0) === "−" ? t : "+" + t; }
  // a stint's vs median: the sum over benchmarked starts, and "4/5" when a start couldn't be benchmarked
  function vsMed(md, mc, sw) { return sw ? (mc ? sg(md) : "—") + (mc < sw ? ' <span class="wn">' + mc + "/" + sw + "</span>" : "") : ""; }
  function wks(n) { return n + (n === 1 ? " wk" : " wks"); }
  function shortName(S, pid) { var n = who(S, pid).name || ""; var i = n.indexOf(" "); return i > 0 ? n.charAt(0) + ". " + n.slice(i + 1) : n; }
  // the scoring context Trade results and Auction value share: finalized weeks 1..wk, each week's MFL rosters (starters, bench) and IR/Taxi, the
  // week's medians, kickoffs. { off } no module, { none } no finalized week, { bad } a read failed, { wait } still loading, else { wk, C, need, thru }.
  function prodCtx(S) {
    var T = tvLib(), cal = S.intel && S.intel.cal, C0 = T && T.completion ? T.completion(S) : { state: "error" };
    if (!T) return { off: true };
    if (C0.state === "none") return { none: true };
    var wk = C0.state === "ok" ? C0.week : 0, wr = (S.intel && S.intel.wk) || {}, rs = (S.intel && S.intel.ros) || {}, pl = S.intel && S.intel.players, bad = (cal && cal.state === "error") || C0.state === "error" || C0.state === "unavailable", wait = !cal || cal.state !== "ok" || C0.state !== "ok" || !pl || pl.state === "loading";
    for (var w = 1; w <= wk; w++) [wr[w], rs[w]].forEach(function (r1) { if (!r1 || r1.state === "loading") wait = true; else if (r1.state !== "ok") bad = true; });
    if (bad) return { bad: true };
    if (wait) return { wait: true };
    var all = moves(S) || [], sc0 = (S.intel && S.intel.scores) || {}, cov = {}, need = {}, medC = {};
    for (var w3 = 1; w3 <= wk; w3++) { var q3 = sc0[w3]; cov[w3] = !!(q3 && q3.state === "ok" && q3.data && q3.data.scores && Object.keys(q3.data.scores).length); }
    var C = { W: {}, RS: {}, cov: cov, days: cal.data.days || {}, all: all };
    for (var w2 = 1; w2 <= wk; w2++) { C.W[w2] = rosterWeek(wr[w2].data); C.RS[w2] = reserveWeek(rs[w2].data); }
    C.med = function (k2) { return medC[k2] || (medC[k2] = medWeek(S, k2, C.W[k2], cov)); };
    var thruKick = lastKick(C.days, wk);
    return { wk: wk, C: C, need: need, all: all, thru: "Points through Week " + wk + (thruKick ? " · " + etDay(thruKick) : "") };
  }
  // one player's weeks in a stint (whileRostered's result): the summary line, then each week (Start with its median, Bench, IR/Taxi)
  function weekDetail(S, pid, o, foot) {
    var bits = [];
    if (o.sw) bits.push("Per start " + p1(o.s / o.sw));
    if (o.bw) bits.push("Bench " + p1(o.b) + " (" + wks(o.bw) + ")");
    if (o.rw) bits.push("IR/Taxi " + p1(o.r) + " (" + wks(o.rw) + ")");
    if (o.sw || o.bw || o.rw) bits.push("Total " + p1(o.s + o.b + o.r));
    if (o.none) bits.push(o.none + " no points recorded");
    if (o.unk.length) bits.push("Unknown: Week " + o.unk.join(", "));
    if (o.dup.length) bits.push("Review: on two rosters in Week " + o.dup.join(", "));
    var lines = o.wks.map(function (e) {
      return '<div class="rtw"><span class="rtwk">Wk ' + e.w + '</span><span class="rtwr">' + (e.r === "S" ? "Start" : e.r === "B" ? "Bench" : "IR/Taxi") + '</span><span class="rtwv">' + p1(e.v) + "</span>" +
        (e.r === "S" ? '<span class="rtwm">' + (e.med ? "median " + p1(e.med.v) + " (" + e.med.n + " " + esc(gOf(S, pid)) + ") · " + sg(e.v - e.med.v) : '<span class="wn">median not verified</span>') + "</span>" : "") + "</div>";
    }).join("");
    return '<div class="rtd">' + (foot || "") + (bits.length ? '<div class="rpwhy' + (o.unk.length || o.dup.length ? " wn" : " mu") + '">' + esc(bits.join(" · ")) + "</div>" : "") + lines +
      '<button class="link sm" data-act="card" data-pid="' + esc(pid) + '" data-x="1">Player card ›</button></div>';
  }
  function tradeResults(S, h) {
    return actFrame(S, h, "results", "Trade results", function (list) {
      var P = prodCtx(S);
      if (P.off) return '<div class="card"><div class="ex">Trade results aren’t available in this build.</div></div>';
      if (P.none) return '<div class="card"><div class="ex">No week is finalized yet.</div></div>';
      if (P.bad) return '<div class="card hl"><b>Trade results couldn’t be read.</b>' + btn("rpretry", "btn blk", "", "Try again") + "</div>";
      if (P.wait) return '<div class="mu ctr sm">Adding up points while rostered…</div>';
      var wk = P.wk, C = P.C, need = P.need, all = P.all, thru = P.thru;
      var tid = function (t) { return String(t).replace(/^P_/, ""); };
      var me = mine(S), ft = S.rp.rtFid || "", sortBy = S.rp.rtSort || "new";
      var ex = S.rp.ex || {};
      // one side's production: items = [{ tok, at, from }] received by team fid
      var side = function (fid, items, sent) {
        var tot = { s: 0, b: 0, r: 0, rw: 0, md: 0, mc: 0, sw: 0, inc: false, wait: false }, extra = [], rows = [];
        items.forEach(function (it) {
          var t = String(it.tok).toUpperCase();
          if (!isP(t)) { var TR = trLib(); extra.push({ label: TR && TR.tokenLabel ? TR.tokenLabel(S, t) : t, from: it.from }); return; }
          var pid = tid(t), o = whileRostered(S, C, pid, fid, it.at, wk, leftAt(all, pid, fid, it.at), need);
          tot.s += o.s; tot.b += o.b; tot.r += o.r; tot.rw += o.rw; tot.md += o.md; tot.mc += o.mc; tot.sw += o.sw;
          if (o.unk.length || o.dup.length) tot.inc = true; if (o.wait) tot.wait = true;
          rows.push({ pid: pid, o: o, from: it.from });
        });
        return { fid: fid, tot: tot, extra: extra, rows: rows, sent: sent || [] };
      };
      // trades -> deals (a linked three-team deal is one), each with its teams and every side
      var tr = list.filter(function (x) { return x.kind === "trade"; }).sort(function (a, b) { return a.at - b.at; }), deals = [], used = {};
      tr.forEach(function (x, i) {
        if (used[i]) return;
        var g = [i], did = dealId(x);
        if (did) for (var j = i + 1; j < tr.length; j++) if (!used[j] && dealId(tr[j]) === did) g.push(j);
        g.forEach(function (k) { used[k] = true; });
        var legs = g.map(function (k) { return tr[k]; }), teams = {};
        legs.forEach(function (m) { teams[m.fid] = 1; teams[m.fid2] = 1; });
        var ids = legs.length > 1 ? Object.keys(teams).sort() : [x.fid, x.fid2];
        var sides = ids.map(function (fid) {
          var got = [], sent = [];
          legs.forEach(function (m) {
            if (m.fid === fid) { (m.gave2 || []).forEach(function (t) { got.push({ tok: t, at: m.at, from: m.fid2 }); }); (m.gave1 || []).forEach(function (t) { sent.push({ tok: t, to: m.fid2 }); }); }
            else if (m.fid2 === fid) { (m.gave1 || []).forEach(function (t) { got.push({ tok: t, at: m.at, from: m.fid }); }); (m.gave2 || []).forEach(function (t) { sent.push({ tok: t, to: m.fid }); }); }
          });
          return side(fid, got, sent);
        });
        deals.push({ at: x.at, key: String(x.at) + ":" + ids.join(":"), three: legs.length > 1 && ids.length === 3, teams: ids, sides: sides });
      });
      deals = deals.filter(function (d) { return !ft || d.teams.indexOf(ft) >= 0; });
      // order: Newest (default), or a points sort by the selected team's side, else by the highest side (which side set it is marked)
      var metric = function (sd) { var t2 = sd.tot; return sortBy === "total" ? t2.s + t2.b + t2.r : sortBy === "starter" ? t2.s : t2.mc ? t2.md : null; };
      deals.forEach(function (d) {
        if (sortBy === "new") { d.val = d.at; return; }
        var best = null;
        d.sides.forEach(function (sd) { if (ft && sd.fid !== ft) return; var v = metric(sd); if (v != null && (best == null || v > best.v)) best = { v: v, fid: sd.fid }; });
        d.val = best ? best.v : null; d.by = best && !ft ? best.fid : "";
      });
      deals.sort(function (a, b) { return (a.val == null) - (b.val == null) || (b.val == null ? 0 : b.val - a.val) || b.at - a.at; });
      var tokText = function (r) { var p = who(S, r.pid); return shortName(S, r.pid) + (p.pos ? " " + posText(p.pos) : ""); };
      var sentText = function (it) { var t = String(it.tok).toUpperCase(); if (isP(t)) { var p = who(S, tid(t)); return shortName(S, tid(t)) + (p.pos ? " " + posText(p.pos) : ""); } var TR = trLib(); return TR && TR.tokenLabel ? TR.tokenLabel(S, t) : t; };
      // what a side received; in a three-team deal, grouped by the team it came from, and what it sent
      var gotText = function (d, sd) {
        var items = sd.rows.map(function (r) { return { t: tokText(r), from: r.from }; }).concat(sd.extra.map(function (e) { return { t: e.label, from: e.from }; }));
        if (!d.three) return esc(items.map(function (i) { return i.t; }).join(" · ") || "nothing listed");
        var by = {}; items.forEach(function (i) { (by[i.from] = by[i.from] || []).push(i.t); });
        return Object.keys(by).map(function (f) { return esc(by[f].join(" · ")) + ' <span class="mu">from ' + esc(nameOf(S, f)) + "</span>"; }).join("; ") || "nothing";
      };
      var sendText = function (d, sd) {
        if (!d.three) return "";
        var by = {}; sd.sent.forEach(function (it) { (by[it.to] = by[it.to] || []).push(sentText(it)); });
        return '<span class="rtsent">sends ' + (Object.keys(by).map(function (f) { return esc(by[f].join(" · ")) + " to " + esc(nameOf(S, f)); }).join("; ") || "nothing") + "</span>";
      };
      // Keith 2026-12-05 ("lead with the trade"): each side first says what it received, then Total, Starter and Points vs median
      var sumRow = function (d, sd) {
        var t2 = sd.tot, mark = d.by === sd.fid ? '<span class="rtkey" title="Sets the order">▲ </span>' : "";
        var vm = t2.sw ? ' · <span class="' + (t2.mc ? (t2.md >= 0 ? "ok" : "cr") : "wn") + '">' + vsMed(t2.md, t2.mc, t2.sw) + "</span> vs median" : " · no starts";
        return '<span class="rtsd"><span class="rtgot">' + mark + "<b>" + esc(nameOf(S, sd.fid)) + "</b>" + (sd.fid === me ? ' <span class="sctag">Yours</span>' : "") + " gets " + gotText(d, sd) +
          (t2.inc ? ' <span class="wn sm">incomplete</span>' : "") + (t2.wait ? ' <span class="mu sm">checking…</span>' : "") + "</span>" + sendText(d, sd) +
          '<span class="rtnum">Total <b>' + p1(t2.s + t2.b + t2.r) + "</b> · Starter <b>" + p1(t2.s) + "</b>" + vm + "</span></span>";
      };
      var playerDetail = function (r) { return weekDetail(S, r.pid, r.o); };
      var sideFull = function (d, sd) {
        var t2 = sd.tot, head = '<div class="rtsh"><b>' + esc(nameOf(S, sd.fid)) + "</b> · Total <b>" + p1(t2.s + t2.b + t2.r) + "</b> · Starter <b>" + p1(t2.s) + "</b>" + (t2.sw ? " · " + vsMed(t2.md, t2.mc, t2.sw) + " vs median" : "") +
          '<div class="mu sm">Bench ' + p1(t2.b) + (t2.rw ? " · IR/Taxi " + p1(t2.r) : "") + (t2.inc ? ' · <span class="wn">incomplete</span>' : "") + "</div>" + (d.three ? '<div class="mu sm">' + sendText(d, sd) + "</div>" : "") + "</div>";
        var rows = sd.rows.map(function (r) {
          var o = r.o, p = who(S, r.pid), k2 = d.key + ":" + sd.fid + ":" + r.pid, open = !!ex[k2], any = o.sw || o.bw || o.rw;
          var val = o.sw ? '<span class="rtv"><b>' + p1(o.s) + '</b></span><span class="rtm ' + (o.mc ? (o.md >= 0 ? "ok" : "cr") : "mu") + '">' + vsMed(o.md, o.mc, o.sw) + "</span>" : '<span class="rtv mu">' + (any ? "No starts" : "—") + '</span><span class="rtm"></span>';
          return '<button class="rtrow rtp" data-act="rpex" data-v="' + esc(k2) + '" aria-expanded="' + open + '"><span class="rtn">' + esc(p.name) + (p.pos ? ' <span class="mu sm">' + esc(posText(p.pos)) + "</span>" : "") + (o.sw ? ' <span class="mu sm">' + o.sw + (o.sw === 1 ? " start" : " starts") + "</span>" : "") + (d.three ? ' <span class="mu sm">from ' + esc(nameOf(S, r.from)) + "</span>" : "") + "</span>" + val + '<span class="rtc" aria-hidden="true">' + (open ? "▾" : "▸") + "</span></button>" + (open ? playerDetail(r) : "");
        }).join("");
        return '<div class="rpts">' + head + rows + (sd.extra.length ? '<div class="rpwhy mu">Also: ' + esc(sd.extra.map(function (e) { return e.label + (d.three ? " from " + nameOf(S, e.from) : ""); }).join(" · ")) + " (not scored)</div>" : "") + "</div>";
      };
      var cards = deals.map(function (d) {
        var open = !!ex[d.key];
        return '<div class="rttr' + (open ? " on" : "") + '"><button class="rttop" data-act="rpex" data-v="' + esc(d.key) + '" aria-expanded="' + open + '"><span class="rtdt"><span>' + esc(dfmt(etDate(d.at), true)) + (d.three ? " · three-team" : "") + '</span><span class="rtc" aria-hidden="true">' + (open ? "▾ Close" : "Details ▸") + "</span></span>" +
          (open ? "" : d.sides.map(function (sd) { return sumRow(d, sd); }).join("")) + "</button>" + (open ? d.sides.map(function (sd) { return sideFull(d, sd); }).join("") : "") + "</div>";
      }).join("");
      S.rp.boxNeed = Object.keys(need);
      var pick = '<div class="rtctl"><div class="rpdr"><label class="mkh" for="rptfid">Team</label><select id="rptfid" class="mksel rtsel" data-act="rptfid"><option value="">All teams</option>' + S.model.teams.map(function (t2) {
        return '<option value="' + esc(t2.id) + '"' + (t2.id === ft ? " selected" : "") + ">" + esc(t2.name) + (t2.id === me ? " (you)" : "") + "</option>";
      }).join("") + "</select></div>" +
        '<div class="rpdr"><label class="mkh" for="rptsort">Sort</label><select id="rptsort" class="mksel rtsel" data-act="rptsort">' + [["new", "Newest"], ["total", "Total points"], ["starter", "Starter points"], ["vsmed", "Points vs median"]].map(function (o2) {
          return '<option value="' + o2[0] + '"' + (o2[0] === sortBy ? " selected" : "") + ">" + o2[1] + "</option>";
        }).join("") + "</select></div></div>";
      var how = sortBy === "new" ? "" : '<div class="mu sm rpnote">Points so far: older trades have had more weeks to add up. ' + (ft ? "Sorted by " + esc(nameOf(S, ft)) + "’s side." : "Sorted by each trade’s highest side; ▲ marks it.") + (sortBy === "vsmed" ? " Trades with no benchmarked starts are last." : "") + "</div>";
      return pick + '<div class="rpcsum">' + chip("", esc(plural(deals.length, "trade", "trades"))) + " " + chip("", esc(thru)) + "</div>" + how +
        (deals.length ? '<div class="card rtlist">' + cards + "</div>" : '<div class="card"><div class="ex">No trades' + (ft ? " for " + esc(nameOf(S, ft)) : "") + " in this selection.</div></div>") +
        '<div class="mu sm rpnote">Total = all points while rostered; Starter = points that counted. vs median = each start minus that week’s median UPS starter at his position; 4/5 = one start couldn’t be checked.</div>';
    });
  }
  // ---------- Auction value (Keith 2026-12-05: "show me how it will separate real FA Auction, ERA and tag wins from test rows, and how it will
  // distinguish the winning bid from the final applied contract ... what the report credits to the auction buyer and where that credit stops") ----------
  // Counted: only the season's VERIFIED auction wins (S.rp.auc: the worker's /api/auction-results, #1632, or the review copy's snapshot): the FA
  // Auction and the Expired Rookie Auction. An MFL AUCTION_WON row that isn't on that list (the July 15-17 test run) is never counted; the screen
  // says how many there were. A tagged player who was cut and won again in the FA Auction is an ordinary FA Auction win.
  // Credit: the points a buy scored FOR THE TEAM THAT WON HIM, from the win until that team first trades or drops him (whileRostered, the Trade
  // results engine: Starter, Bench, IR/Taxi, vs median). A later re-add is a waiver pickup, not an auction buy, and earns the auction nothing.
  // Spend: the winning bid, which is also the contract's AAV. The applied contract (years, TCV, this season's salary, which a loaded deal moves off
  // the bid) is shown per buy, never summed into the spend.
  function leftHow(all, pid, fid, at) {
    var out = null, has = function (a) { return (a || []).some(function (t) { return String(t).replace(/^P_/, "") === pid; }); };
    (all || []).forEach(function (m) {
      if (!(m.at > at) || (out && m.at >= out.at)) return;
      if (m.kind === "trade") { if (m.fid === fid && has(m.gave1)) out = { at: m.at, kind: "traded", to: m.fid2 }; else if (m.fid2 === fid && has(m.gave2)) out = { at: m.at, kind: "traded", to: m.fid }; }
      else if (m.fid === fid && has(m.drop)) out = { at: m.at, kind: "dropped" };
    });
    return out;
  }
  function auctionValue(S, h) {
    return actFrame(S, h, "auction", "Auction value", function (list, F) {
      var A = S.rp.auc, P = prodCtx(S);
      if ((A && A.state === "error") || P.bad) return '<div class="card hl"><b>Auction value couldn’t be read.</b>' + btn("rpretry", "btn blk", "", "Try again") + "</div>";
      if (P.off) return '<div class="card"><div class="ex">Auction value isn’t available in this build.</div></div>';
      if (P.none) return '<div class="card"><div class="ex">No week is finalized yet.</div></div>';
      if (!A || A.state !== "ok" || !A.data || !Array.isArray(A.data.wins)) return '<div class="mu ctr sm">Loading auction results…</div>';
      if (P.wait) return '<div class="mu ctr sm">Adding up points while rostered…</div>';
      var me = mine(S), ex = S.rp.ex || {}, RV = A.data.review, inSel = A.data.wins.filter(function (x) { return F.test(x.at); });
      // the verified list against MFL's own rows in the same selection: rows not on the list aren't counted; a listed win MFL doesn't show is flagged
      var keyOf = function (pid, fid, d) { return pid + ":" + fid + ":" + Math.round(d); }, onList = {}, inMfl = {};
      inSel.forEach(function (x) { onList[keyOf(x.pid, x.fid, x.bid * 1000)] = 1; });
      var off = 0; list.forEach(function (m) { if (m.type !== "AUCTION_WON") return; var kk = keyOf((m.add || [])[0] || "", m.fid, m.bid); inMfl[kk] = 1; if (!onList[kk]) off++; });
      var missing = inSel.filter(function (x) { return !inMfl[keyOf(x.pid, x.fid, x.bid * 1000)]; }).length;
      // Keith 12-05: team + auction-type filters; sorts Starter (default) / Total / Starter per $1K bids / Total winning bids
      var ft = S.rp.aFid || "", ty = S.rp.aType || "", sortBy = S.rp.aSort || "starter";
      var sel = inSel.filter(function (x) { return (!ty || (ty === "era" ? x.src === "era" : x.src !== "era")) && (!ft || x.fid === ft); });
      var by = {};
      S.model.teams.forEach(function (t) { if (!ft || t.id === ft) by[t.id] = { t: t, buys: [], fa: 0, era: 0, bid: 0, s: 0, tot: 0, sw: 0, inc: false, wait: false }; });
      sel.forEach(function (x) {
        var b = by[x.fid]; if (!b) return;
        var lv = leftHow(P.all, x.pid, x.fid, x.at), o = whileRostered(S, P.C, x.pid, x.fid, x.at, P.wk, lv ? lv.at : 0, P.need);
        b.buys.push({ x: x, lv: lv, o: o }); if (x.src === "era") b.era++; else b.fa++;
        b.bid += x.bid; b.s += o.s; b.tot += o.s + o.b + o.r; b.sw += o.sw;
        if (o.unk.length || o.dup.length) b.inc = true; if (o.wait) b.wait = true;
      });
      S.rp.boxNeed = Object.keys(P.need);
      // efficiency = the team's credited Starter points ÷ its total winning bids in $1K units
      var rows = Object.keys(by).map(function (f) { var b = by[f]; b.per = b.bid ? b.s / b.bid : null; b.buys.sort(function (p, q) { return q.o.s - p.o.s || q.x.bid - p.x.bid; }); return b; });
      var val = function (b) { return sortBy === "total" ? b.tot : sortBy === "per" ? b.per : sortBy === "bids" ? b.bid : b.s; };
      rows.sort(function (a, b) { var va = val(a), vb = val(b); return (!a.buys.length) - (!b.buys.length) || (va == null) - (vb == null) || (vb || 0) - (va || 0) || b.s - a.s || (a.t.name < b.t.name ? -1 : 1); });
      var nFa = sel.filter(function (x) { return x.src !== "era"; }).length, nEra = sel.length - nFa, spent = sel.reduce(function (a, x) { return a + x.bid; }, 0);
      var nUnv = sel.filter(function (x) { return x.ver === "unverified"; }).length;
      var money = function (kk) { return k(kk * 1000); }, season = Number(S.model.season) || 0;
      // the APPLIED contract (verified on MFL for the buyer), never the last submission; "Contract unverified" when no record shows it
      var contract = function (x) {
        if (x.ver === "unverified" || !(x.cl >= 1) || !x.ys || !x.ys.length) return ['<div class="rpwhy wn">' + esc("Contract unverified" + (x.why ? ": " + x.why + "." : ".")) + "</div>"];
        var out = ['<div class="rpwhy">' + esc("Year 1 cap hit " + money(x.ys[0])) + "</div>",
          '<div class="rpwhy">' + esc("Applied: " + (x.cl === 1 ? "1 yr (default)" : x.cl + " yrs · TCV " + money(x.tcv)) + " · " + x.ys.map(function (v, i) { return (season ? season + i + " " : "") + money(v); }).join(" · ")) + "</div>"];
        var notes = [];
        if (x.proof) notes.push("Verified on MFL " + (x.proof.how === "restructure" ? "via the restructure record, " : "") + dfmt(x.proof.on) + ".");
        if (x.fix) notes.push("A reverted submission isn’t counted.");
        if (x.later) notes.push("Later " + (x.later.kind === "mym" ? "MYM" : x.later.kind) + " (" + dfmt(etDate(x.later.at)) + ") isn’t the auction contract.");
        if (notes.length) out.push('<div class="rpwhy mu">' + esc(notes.join(" ")) + "</div>");
        return out;
      };
      var credit = function (b, z) {
        var who2 = nameOf(S, b.t.id), when = z.lv ? dfmt(etDate(z.lv.at)) : "";
        var s1 = z.lv ? "Credited to " + who2 + " until " + (z.lv.kind === "traded" ? "traded to " + nameOf(S, z.lv.to) : "dropped") + " on " + when + "." : "Still with " + who2 + ": credit continues.";
        return s1 + (z.o.wks.length ? "" : " No games while " + (z.lv ? "held." : "held so far."));
      };
      var buyRow = function (b, z) {
        var x = z.x, o = z.o, p = who(S, x.pid), k2 = "auc:" + b.t.id + ":" + x.pid, open = !!ex[k2], any = o.sw || o.bw || o.rw;
        var v2 = o.sw ? '<span class="rtv"><b>' + p1(o.s) + '</b></span><span class="rtm ' + (o.mc ? (o.md >= 0 ? "ok" : "cr") : "mu") + '">' + vsMed(o.md, o.mc, o.sw) + "</span>" : '<span class="rtv mu">' + (any ? "No starts" : "—") + '</span><span class="rtm"></span>';
        var foot = '<div class="rpwhy">' + esc((x.src === "era" ? "Expired Rookie Auction" : "FA Auction") + " · won " + dfmt(etDate(x.at)) + " · bid " + money(x.bid)) + "</div>" +
          contract(x).join("") + '<div class="rpwhy ' + (z.lv ? "wn" : "mu") + '">' + esc(credit(b, z)) + "</div>";
        return '<button class="rtrow rtp" data-act="rpex" data-v="' + esc(k2) + '" aria-expanded="' + open + '"><span class="rtn">' + esc(p.name) + (p.pos ? ' <span class="mu sm">' + esc(posText(p.pos)) + "</span>" : "") +
          ' <span class="mu sm">' + esc((x.src === "era" ? "ERA " : "") + money(x.bid) + (z.lv ? " · " + (z.lv.kind === "traded" ? "traded" : "dropped") : "") + (x.ver === "unverified" ? " · unverified" : "")) + "</span></span>" + v2 + '<span class="rtc" aria-hidden="true">' + (open ? "▾" : "▸") + "</span></button>" + (open ? weekDetail(S, x.pid, o, foot) : "");
      };
      var cards = rows.map(function (b) {
        var key = "auc:" + b.t.id, open = !!ex[key], n = b.buys.length, best = b.buys[0];
        var line = n ? plural(n, "buy", "buys") + " · " + money(b.bid) + " bids" : "No auction wins";
        var num = n ? '<span class="rtnum">Starter <b>' + p1(b.s) + "</b> · Total " + p1(b.tot) + " · <b>" + (b.per == null ? "—" : p1(b.per)) + "</b> per $1K bids</span>" : "";
        var sub = n && best && best.o.s ? '<span class="mu sm">Best: ' + esc(shortName(S, best.x.pid) + " " + money(best.x.bid) + " · " + p1(best.o.s)) + "</span>" : "";
        return '<div class="rttr' + (open ? " on" : "") + '"><button class="rttop" data-act="rpex" data-v="' + esc(key) + '" aria-expanded="' + open + '"' + (n ? "" : " disabled") + '><span class="rtdt"><span><b>' + esc(b.t.name) + "</b>" + (b.t.id === me ? ' <span class="sctag">Yours</span>' : "") +
          (b.inc ? ' <span class="wn sm">incomplete</span>' : "") + (b.wait ? ' <span class="mu sm">checking…</span>' : "") + "</span>" + (n ? '<span class="rtc" aria-hidden="true">' + (open ? "▾ Close" : "Buys ▸") + "</span>" : "") + "</span>" +
          '<span class="rtgot">' + esc(line + (!ty && b.era ? " · " + b.era + " ERA" : "")) + "</span>" + num + (open ? "" : sub) + "</button>" + (open ? '<div class="rpts">' + b.buys.map(function (z) { return buyRow(b, z); }).join("") + "</div>" : "") + "</div>";
      }).join("");
      var opt = function (id, act, label, opts, cur) {
        return '<div class="rpdr"><label class="mkh" for="' + id + '">' + label + '</label><select id="' + id + '" class="mksel rtsel" data-act="' + act + '">' + opts.map(function (o2) {
          return '<option value="' + esc(o2[0]) + '"' + (o2[0] === cur ? " selected" : "") + ">" + esc(o2[1]) + "</option>";
        }).join("") + "</select></div>";
      };
      var pick = '<div class="rtctl">' + opt("rpafid", "rpafid", "Team", [["", "All teams"]].concat(S.model.teams.map(function (t2) { return [t2.id, t2.name + (t2.id === me ? " (you)" : "")]; })), ft) +
        opt("rpatype", "rpatype", "Auction", [["", "FA Auction + ERA"], ["faa", "FA Auction"], ["era", "ERA"]], ty) +
        opt("rpasort", "rpasort", "Sort", [["starter", "Starter points"], ["total", "Total points"], ["per", "Starter per $1K bids"], ["bids", "Total winning bids"]], sortBy) + "</div>";
      var sorted = { starter: "Starter points", total: "Total points", per: "Starter points per $1K of winning bids", bids: "total winning bids" }[sortBy] || "Starter points";
      return pick + '<div class="rpcsum">' + (ty !== "era" ? chip("", esc(nFa + " FA Auction")) + " " : "") + (ty !== "faa" ? chip("", esc(nEra + " ERA")) + " " : "") + chip("", esc(money(spent) + " bids")) + " " + chip("", esc(P.thru)) + "</div>" +
        (off ? '<div class="rpcsum">' + chip("wn", esc(plural(off, "MFL auction row", "MFL auction rows") + " not counted (not a verified win)")) + "</div>" : "") +
        (missing ? '<div class="rpcsum">' + chip("cr", esc(plural(missing, "verified win", "verified wins") + " missing from MFL’s log")) + "</div>" : "") +
        (nUnv ? '<div class="rpcsum">' + chip("wn", esc(plural(nUnv, "contract", "contracts") + " unverified")) + "</div>" : "") +
        (RV && RV.note ? '<div class="rpcsum">' + chip("", esc(RV.note)) + "</div>" : "") +
        '<div class="mu sm rpnote">Sorted by ' + esc(sorted) + ".</div>" +
        (sel.length ? '<div class="card rtlist">' + cards + "</div>" : '<div class="card"><div class="ex">No auction wins' + (ft ? " for " + esc(nameOf(S, ft)) : "") + " in this selection.</div></div>") +
        '<div class="mu sm rpnote">Bids = winning bids. Per $1K bids = Starter points ÷ winning bids in $1K. Points count only while the winning team held him, until its first trade or drop; a later re-add is a waiver pickup.</div>';
    });
  }
  function screen(S, h) { return S.rp.view === "lineup" ? lineupCheck(S, h) : S.rp.view === "cap" ? capRoom(S, h) : S.rp.view === "limits" ? contractLimits(S, h) : S.rp.view === "trades" ? tradeActivity(S, h) : S.rp.view === "tradeteam" ? tradeTeam(S, h) : S.rp.view === "roster" ? rosterActivity(S, h) : S.rp.view === "capteam" ? capTeam(S, h) : S.rp.view === "results" ? tradeResults(S, h) : S.rp.view === "auction" ? auctionValue(S, h) : hub(S, h); }

  return { fresh: fresh, screen: screen, GROUPS: GROUPS, etTime: etTime, AUCTION_START: AUCTION_START, KNOWN_GAPS: KNOWN_GAPS };
});
