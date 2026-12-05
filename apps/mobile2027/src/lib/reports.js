/* UPS 2027 Reports (Keith 2026-12-04, #1619: sections "Fine for now let's build the injury report"; then, after seeing a 5th tab, "Let's keep it 4
   ... embedded within the settings or have it pinned up top": Reports opens from an icon beside 🔍 in every heading; "no need to put in settings").
   Reports: a hub with the approved owner-question sections (Lineups & injuries, Cap & contracts, Trades & moves, Draft & auction,
   Champions & records, Eras) and the first report, Lineups & injuries › Lineup check.
   Lineup check is the Saturday Injury Report on demand (Keith: "the injury report should follow the same structure and guidelines as our rules
   in canon for violations"): the worker's /api/lineup-check runs the same §G3 engine the Saturday thread uses and the §B3 IR check. Its three
   parts follow that thread: 1 Lineup check by team, 2 Out or Doubtful by team, 3 Injured reserve. Nothing here judges a rule: every verdict and
   sentence is the worker's. Part 1 names starters, so the worker withholds it until that week's Saturday post is out, and this says so.
   A violation is never shown as counted: canon books it at end of week and the commissioner rules on it, so it reads "Possible violation".
   Pure: no network, no storage, no DOM. */
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(req ? require("./format.js") : root.UPS2027.format);
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.reports = api; }
})(typeof self !== "undefined" ? self : this, function (F) {
  "use strict";
  var esc = F.esc;

  // The approved sections (Keith 2026-12-04, "Fine for now"). A section shows on the hub once it has a report; the rest are named as coming.
  var SECTIONS = [
    { id: "lineups", name: "Lineups & injuries", ask: "Is my lineup legal? Who's hurt?", reports: [{ id: "lineup", name: "Lineup check", sub: "The Saturday Injury Report, any time: lineups, Out and Doubtful players, injured reserve" }] },
    { id: "cap", name: "Cap & contracts", ask: "How is each team set up?", reports: [] },
    { id: "trades", name: "Trades & moves", ask: "Who's dealing, and how did it go?", reports: [] },
    { id: "draft", name: "Draft & auction", ask: "Who drafted and bought well?", reports: [] },
    { id: "records", name: "Champions & records", ask: "Who's been best, and who's been lucky?", reports: [] },
    { id: "eras", name: "Eras", ask: "How has the league changed?", reports: [] }
  ];
  // Owner text carries no rulebook section numbers (format.js plain() strips them everywhere in the app)
  var IR_NOTE = "IR-eligible designations: IR, IR-PUP, IR-NFI, Suspended, Holdout. Out and Doubtful are not. A team at 27 active players can’t use IR.";

  function fresh() { return { open: false, view: "hub", who: "all", lc: { state: "idle" } }; }

  function chip(cls, text) { return '<span class="chip ' + cls + '">' + text + "</span>"; }
  function btn(act, cls, extra, label) { return '<button class="' + cls + '" data-act="' + act + '"' + (extra || "") + ">" + label + "</button>"; }
  // "Sun 1:00 PM ET" in the league's own time zone
  function etTime(unix) {
    if (!(unix > 0)) return "";
    try {
      var d = new Date(unix * 1000);
      var wd = d.toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short" });
      var tm = d.toLocaleString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });
      return wd + " " + tm + " ET";
    } catch (e) { return ""; }
  }
  // MFL sends "Last, First"; the app shows "First Last"
  function nice(n) { var s = String(n || ""), i = s.indexOf(", "); return i > 0 ? s.slice(i + 2) + " " + s.slice(0, i) : s; }
  function mine(S) { return S.me && S.me.signedIn ? S.me.fid : ""; }
  function data(S) { var lc = S.rp && S.rp.lc; return lc && lc.state === "ok" ? lc.data : null; }
  function keep(S, fid) { return S.rp.who !== "mine" || fid === mine(S); }

  // ---------- the hub ----------
  // "This week": what the Lineup check says right now, the one live report's own numbers
  function strip(S) {
    var d = data(S), lc = S.rp.lc, b, t;
    if (lc.state === "loading" || lc.state === "idle") { b = "…"; t = "Lineup check"; }
    else if (!d || lc.state !== "ok") { b = "—"; t = "Lineup check couldn’t be read"; }
    else if (d.no_week) { b = "0"; t = "No games this week"; }
    else if (d.part1 && d.part1.state === "ok") { var n = d.part1.teams.filter(function (x) { return x.verdict === "violation"; }).length; b = String(n); t = n === 1 ? "lineup at risk (Week " + d.week + ")" : "lineups at risk (Week " + d.week + ")"; }
    else { var o = (d.part2 && d.part2.teams || []).reduce(function (s, x) { return s + x.rows.length; }, 0); b = String(o); t = "rostered players Out or Doubtful (Week " + d.week + ")"; }
    return '<p class="rplbl">This week</p><div class="rpstrip">' + btn("rpopen", "rptile" + (b !== "0" && b !== "…" && b !== "—" ? " hot" : ""), ' data-v="lineup"', "<b>" + esc(b) + "</b><span>" + esc(t) + "</span>") + "</div>";
  }
  function hub(S, h) {
    var live = SECTIONS.filter(function (s) { return s.reports.length; }), soon = SECTIONS.filter(function (s) { return !s.reports.length; });
    var body = strip(S) + live.map(function (s) {
      return '<div class="card rpsec"><h2>' + esc(s.name) + '</h2><div class="mu sm">' + esc(s.ask) + "</div>" + s.reports.map(function (r) {
        return btn("rpopen", "rprow", ' data-v="' + esc(r.id) + '"', '<span class="in"><b>' + esc(r.name) + "</b><small>" + esc(r.sub) + '</small></span><span class="chev" aria-hidden="true">›</span>');
      }).join("") + "</div>";
    }).join("") +
      '<div class="card rpsoon"><h2>Coming next</h2><div class="mu sm">' + soon.map(function (s) { return "<b>" + esc(s.name) + "</b> · " + esc(s.ask); }).join("<br>") + "</div></div>";
    var asof = S.model ? "Week " + (S.model.week || "—") + " · " + S.model.season + " season" : "";
    var top = '<div class="hdw"><div class="hd">' + btn("rpclose", "ib rpbk", ' aria-label="Close Reports"', "‹") + "<h1>Reports</h1></div>" + (asof ? '<div class="asof">' + esc(asof) + "</div>" : "") + "</div>";
    return h.scroller(top, body);
  }

  // ---------- Lineup check ----------
  function filters(S) {
    if (!mine(S)) return "";
    return '<div class="rpf" role="group" aria-label="Show">' + [["all", "All teams"], ["mine", "My team"]].map(function (x) {
      return '<button type="button" data-act="rpwho" data-v="' + x[0] + '" aria-pressed="' + (S.rp.who === x[0]) + '">' + x[1] + "</button>";
    }).join("") + "</div>";
  }
  function yours(S, fid) { return fid && fid === mine(S) ? " " + chip("pl", "Yours") : ""; }
  function part1(S, d) {
    var p = d.part1 || {}, h = '<div class="card rpcard"><h2>1 · Lineup check <small>by team</small></h2>';
    if (p.state === "before_post") {
      return h + '<div class="ex">Opens when the league’s Week ' + esc(d.week) + " Saturday Injury Report posts (Saturday morning). Until then other teams’ lineups stay private" +
        (mine(S) ? ", and your own starters are checked on Team › Lineup." : ".") + "</div></div>";
    }
    if (p.state !== "ok") return h + '<div class="ex">Not available.</div></div>';
    var teams = p.teams.filter(function (x) { return keep(S, x.fid); });
    var cleanMine = S.rp.who === "mine" && p.clean.some(function (c) { return c.fid === mine(S); });
    if (S.rp.who === "all") h += '<div class="rpclean">✓ ' + p.clean.length + (p.clean.length === 1 ? " team" : " teams") + " clean</div>";
    else if (cleanMine) h += '<div class="rpclean">✓ Your lineup is clean</div>';
    teams.forEach(function (x) {
      var tag = x.verdict === "violation" ? chip("rpvio", "Possible violation") : x.verdict === "advisory" ? chip("rpadv", "Advisory") : chip("", "Not checked");
      h += '<div class="rpteam"><div class="rptn"><b>' + esc(x.name) + "</b>" + yours(S, x.fid) + " " + tag + "</div>";
      if (x.verdict === "unchecked") h += '<div class="rpline">The lineup couldn’t be read, so it wasn’t judged.</div>';
      x.lines.forEach(function (l) {
        var when = [l.notice ? "Notice deadline " + etTime(l.notice) : "", l.kickoff ? "kickoff " + etTime(l.kickoff) : ""].filter(Boolean).join(" · ");
        h += '<div class="rpline ' + (l.verdict === "violation" ? "v" : "a") + '">' + esc(l.detail) + (when ? '<span class="mu sm">' + esc(when) + "</span>" : "") + "</div>";
      });
      if (x.verdict === "violation") h += '<div class="mu sm">Counted this season: <b>' + esc(x.counted) + "</b> · if this one counts: <b>" + esc(x.next) + "</b></div>";
      h += "</div>";
    });
    if (S.rp.who === "mine" && !teams.length && !cleanMine) h += '<div class="ex">Your team isn’t in this week’s check.</div>';
    return h + '<div class="mu sm rpfoot">Nothing counts until the end of the week, and the commissioner rules on each case. Questionable never counts.</div></div>';
  }
  function playerBtn(pid, name) { return '<button class="link rpname" data-act="card" data-pid="' + esc(pid) + '" data-x="1">' + esc(nice(name)) + "</button>"; }
  function part2(S, d) {
    var p = d.part2 || {}, h = '<div class="card rpcard"><h2>2 · Out or Doubtful <small>active rosters</small></h2>';
    var teams = (p.teams || []).filter(function (x) { return keep(S, x.fid); });
    if (!teams.length) return h + '<div class="ex">Nobody ' + (S.rp.who === "mine" ? "on your active roster" : "on an active roster") + " is listed Out or Doubtful.</div></div>";
    teams.forEach(function (x) {
      h += '<p class="rpgrp">' + esc(x.name) + yours(S, x.fid) + "</p>";
      x.rows.forEach(function (r) {
        h += '<div class="rprow2"><div class="in">' + playerBtn(r.player_id, r.name) + ' <span class="mu sm">' + esc((r.pos || "") + (r.team ? " · " + r.team : "")) + "</span>" +
          '<div class="mu sm">' + esc(r.kickoff ? "Kickoff " + etTime(r.kickoff) : "Kickoff not known") + "</div></div>" + chip(r.status === "OUT" ? "cr" : "wn", r.status === "OUT" ? "■ OUT" : "▲ Doubtful") + "</div>";
      });
    });
    return h + "</div>";
  }
  function part3(S, d, irBadge) {
    var p = d.part3 || {}, h = '<div class="card rpcard"><h2>3 · Injured reserve</h2>';
    if (p.state !== "ok") return h + '<div class="ex">MFL’s injury report couldn’t be read, so IR eligibility isn’t shown.</div></div>';
    var can = p.can.filter(function (x) { return keep(S, x.fid); }), off = p.off.filter(function (x) { return keep(S, x.fid); });
    h += '<p class="rpgrp">Can move to IR</p>';
    if (!can.length) h += '<div class="ex">No active player has an IR-type designation.</div>';
    can.forEach(function (r) {
      var badge = /^IR$/i.test(r.designation) && irBadge ? irBadge() : chip("cr", esc("MFL " + r.designation));
      h += '<div class="rprow2"><div class="in">' + playerBtn(r.player_id, r.player) + ' <span class="mu sm">' + esc((r.pos || "") + (r.team ? " · " + r.team : "")) + "</span>" +
        '<div class="mu sm">' + esc(r.name) + yours(S, r.fid) + (r.at_floor ? " · at 27 active, so IR isn’t available" : " · half his salary comes off the cap while on IR") + "</div></div>" + badge + "</div>";
    });
    h += '<p class="rpgrp">On IR without an IR designation</p>';
    if (!off.length) h += '<div class="ex">None.</div>';
    off.forEach(function (r) {
      h += '<div class="rprow2"><div class="in">' + playerBtn(r.player_id, r.player) + ' <span class="mu sm">' + esc((r.pos || "") + (r.team ? " · " + r.team : "")) + "</span>" +
        '<div class="mu sm">' + esc(r.name) + yours(S, r.fid) + " · " + esc(r.designation ? "MFL lists " + r.designation : "MFL lists no designation") + "</div></div>" + chip("wn", "Check") + "</div>";
    });
    return h + '<div class="mu sm rpfoot">' + esc(IR_NOTE) + "</div></div>";
  }
  function lineupCheck(S, h) {
    var lc = S.rp.lc, d = data(S), top = '<div class="hdw"><div class="hd">' + btn("rpback", "ib rpbk", ' aria-label="Back to Reports"', "‹") + "<h1>Lineup check</h1></div>";
    var asof = d && !d.no_week ? "Week " + d.week + (d.injury_as_of ? " · injury report as of " + etTime(d.injury_as_of) : "") : "";
    top += (asof ? '<div class="asof">' + esc(asof) + "</div>" : "") + "</div>";
    var body;
    if (lc.state === "loading" || lc.state === "idle") body = '<div class="mu ctr sm">Loading the lineup check…</div>';
    else if (!d) body = '<div class="card hl"><b>Couldn’t load the lineup check.</b><div class="ex">Nothing is shown rather than a guess.</div>' + btn("rpretry", "btn blk", "", "Try again") + "</div>";
    else if (d.no_week) body = '<div class="card"><div class="ex">No games this week.</div></div>';
    else body = filters(S) + part1(S, d) + part2(S, d) + part3(S, d, h.irBadge);
    return h.scroller(top, body);
  }

  function screen(S, h) { return S.rp.view === "lineup" ? lineupCheck(S, h) : hub(S, h); }

  return { fresh: fresh, screen: screen, SECTIONS: SECTIONS, etTime: etTime };
});
