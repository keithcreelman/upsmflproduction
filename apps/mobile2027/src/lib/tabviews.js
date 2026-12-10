/* UPS 2027 R3: the bodies of Team › Contracts and Team › Performance, and the profile's game log. Pure functions of the state object
   (no network, no storage, no DOM), drawn as HTML strings like views.js. Every piece of text that comes from a data source goes through esc().

   Rules this file keeps (owner rulings, 2026-11-21; scope record on #1475):
   - Contracts: labels and sorts follow the season the roster read reports (no year is written in this file); the salary columns are as many as
     the longest contract left; no points per game and no position rank anywhere; no link into Cap & picks. R6 (Keith, 2026-11-22/23): ONE cap card
     (Available cap space, Total cap, a closed Breakdown, the later years' Total committed cap); the separate recorded-salary card is gone.
   - R8 (Keith, 2026-11-23): the first column is "If cut now", the Worker's cut charge under the rule its basis names (guarantee, no guarantee,
     $1K drop rule, taxi), with a short rule label for the exceptions; there is no separate Remaining guarantee column. A missing or failed read
     never draws $0 (Loading, Under review, Unavailable).
   - Performance: position starter scoring (see "Starter scoring" below). A figure is withheld only when the evidence it needs is missing; none is
     drawn from a partial set. A scored game is a recorded score, 0.0 included; the label never says "games played". No matchup rating. */
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(
    req ? require("./format.js") : root.UPS2027.format,
    req ? require("./contract.js") : root.UPS2027.contract,
    req ? require("./roster.js") : root.UPS2027.roster,
    req ? require("./clubhist.js") : root.UPS2027.clubhist,
    req ? require("./adjust.js") : root.UPS2027.adjust,
    req ? require("./ranks.js") : root.UPS2027.ranks,
    req ? require("./complete.js") : root.UPS2027.complete,
    req ? require("./statranks.js") : root.UPS2027.statranks,
    req ? require("./boxlog.js") : root.UPS2027.boxlog,
    // R31 (#1283): the season's expected points, a copy ONLY the Test page loads (shared/xfp_season.pure.js). The Preview and the Beta never carry it.
    function () { var u = root && root.UPS2027; if (!u && typeof globalThis !== "undefined") u = globalThis.UPS2027; return (u && u.xfpData) || null; }
  );
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.tabviews = api; }
})(typeof self !== "undefined" ? self : this, function (F, C, R, CH, A, K, X, SR, BL, XD) {
  "use strict";

  var esc = F.esc, money = F.money;
  var GROUPS = [["QB", "QB"], ["RB", "RB"], ["WR", "WR"], ["TE", "TE"], ["PK", "K"], ["PN", "P"], ["DL", "DL"], ["LB", "LB"], ["DB", "DB"]];
  var DASH = "—", MINUS = "−";

  function chip(cls, text) { return '<span class="chip ' + cls + '">' + text + "</span>"; }
  // R9: the badge reads K and P (MFL's PK and PN stay as the color class only), the same labels as the headings and ranks
  function pcx(pos) { return '<span class="pc ' + esc(pos) + '">' + esc(pos === "PK" ? "K" : pos === "PN" ? "P" : pos) + "</span>"; }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function teamOf(S) { return S.model && (S.model.teams.filter(function (t) { return t.id === S.teamId; })[0] || S.model.teams[0]) || null; }
  function skeleton(n) {
    var s = "";
    for (var i = 0; i < n; i++) s += '<div class="rx"><div class="in"><div class="sk w60"></div><div class="sk w40"></div></div><div class="sk w20"></div></div>';
    return s;
  }
  // "$18K", "$4.5K", "$1.25M": exact to the cent-free amounts the league uses; the expanded rows print whole dollars
  function kmoney(n) {
    if (n == null || !isFinite(n)) return DASH;
    var v = Math.round(n);
    if (Math.abs(v) >= 1000000) return "$" + String(Math.round(v / 10000) / 100).replace(/\.0+$/, "") + "M";
    if (Math.abs(v) >= 1000) return "$" + String(Math.round(v / 10) / 100).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "") + "K";
    return "$" + v;
  }
  function f1(v) { return v == null || !isFinite(v) ? DASH : CH.roundHalfUp1(v).toFixed(1); }
  function signed(v) { if (v == null || !isFinite(v)) return DASH; var r = CH.roundHalfUp1(v); return (r > 0 ? "+" : r < 0 ? MINUS : "") + Math.abs(r).toFixed(1); }
  function weekSpan(ws) {
    var out = [], s = ws[0], pv = ws[0];
    for (var i = 1; i <= ws.length; i++) { var w = ws[i]; if (w === pv + 1) { pv = w; continue; } out.push(s === pv ? "Week " + s : "Weeks " + s + " to " + pv); s = w; pv = w; }
    return out.join(", ");
  }

  // ============================== Contracts ==============================
  var CT_FILTERS = [["all", "All"], ["active", "Active"], ["ir", "IR"], ["taxi", "Taxi"]];
  // The sort: one control (R9, Keith 2026-11-23: Contract exp. | Salary | Position | Name; Contract exp. stays the default), plus "If cut now"
  // (Keith 2026-12-06: sort by the current cut penalty; lowest first, as 1.0's Drop Pen column starts). Each starts
  // in its own direction (1 = ascending, -1 = descending); tapping the sort that is already active reverses it. The salary year (0 = this season to 2)
  // matters only while Salary is the sort. Contract exp. and Position draw grouped sections.
  var CT_SORTS = [["exp", "Contract exp.", "contract expiration"], ["sal", "Salary", "salary"], ["pos", "Position", "position"], ["name", "Name", "name"], ["cut", "If cut now", "cut penalty"]];
  var POS_LABEL = { PK: "K", PN: "P" };
  var CT_DIR = { exp: 1, sal: -1, pos: 1, name: 1, cut: 1 };
  function isSort(s) { return s === "sal" || s === "exp" || s === "pos" || s === "name" || s === "cut"; }
  // R9: the Loading filter (R10 label; it was "Salary structure") reads the rule classification (lib/contract.js describe().structure) only; it is
  // separate from Contract Type. A plain one-year extension is Flat and is in the Flat group.
  // R11 (Keith): the filter heading is "Salary structure" and the choices are All | Flat | Loaded; Loaded combines the supported Front-loaded and
  // Back-loaded classifications. The player's Details keep the detailed "Loading classification" wording.
  var CT_LOADS = [["all", "All", null], ["flat", "Flat", ["Flat"]], ["ld", "Loaded", ["Front-loaded", "Back-loaded"]]];
  function loadOf(v) { var r = CT_LOADS.filter(function (o) { return o[0] === v; })[0]; return r ? r : CT_LOADS[0]; }
  function ctState(S) {
    var c = S.ct || {}, s = isSort(c.s) ? c.s : "exp";
    return { f: c.f || "all", l: loadOf(c.l)[0], s: s, y: c.y === 1 || c.y === 2 ? c.y : 0, d: c.d === 1 || c.d === -1 ? c.d : CT_DIR[s], open: c.open || {}, hist: c.hist || {} };
  }
  // R9: surname order from MFL's own "Last, First" name (rawName), never the last displayed word: "Cooper Jr., Omar" is Cooper / Omar / Jr.,
  // "St. Brown, Amon-Ra" is St. Brown, "Van Ginkel, Andrew" is Van Ginkel. A name without that structure sorts by its whole displayed name.
  var SUFFIX = /^(.*\S)\s+(Jr\.?|Sr\.?|II|III|IV|V)$/i;
  function nameParts(p) {
    var raw = F.str(p && p.rawName), i = raw.indexOf(",");
    if (i < 0) return { last: F.str(p && p.name), first: "", suffix: "" };
    var last = raw.slice(0, i).trim(), first = raw.slice(i + 1).trim(), suffix = "", m = last.match(SUFFIX);
    if (m) { last = m[1]; suffix = m[2]; }
    return { last: last, first: first, suffix: suffix };
  }
  function cmpText(a, b) { return a.localeCompare(b, undefined, { sensitivity: "base" }); }
  function byName(a, b) {
    var x = nameParts(a), y = nameParts(b);
    return cmpText(x.last, y.last) || cmpText(x.first, y.first) || cmpText(x.suffix, y.suffix) || (String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0);
  }
  function posIndex(p) { for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i][0] === p.pos) return i; return GROUPS.length; }
  // What a tap on a sort segment does: { s, d }. A different sort starts in its own direction; the same sort again flips the direction.
  function ctNextSort(ct, v) {
    var cur = ctState({ ct: ct }), s = isSort(v) ? v : cur.s;
    return { s: s, d: s === cur.s ? -cur.d : CT_DIR[s] };
  }

  // one player's salary for the k-th remaining year: a number, null (a year with no recorded amount) or undefined (the contract has ended)
  function salaryAt(p, season, k) {
    var sch = C.schedule(p, season);
    return k < sch.rows.length ? sch.rows[k].amount : undefined;
  }
  function longest(team) { return team.players.reduce(function (m, p) { return Math.max(m, p.years || 0); }, 0); }

  function penaltyOf(S, id) { var d = S.penalty && S.penalty.state === "ok" ? S.penalty.data : null; return d ? d[id] || null : null; }

  // R8 (Keith, 2026-11-23): ONE primary amount, "If cut now": the Worker's cut charge (/api/cap-penalty/preview .penalty) under the rule the Worker
  // names in its basis (lib/contract.js cutRule: guarantee, no guarantee, $1K drop rule, taxi). Presentation only: no figure is recomputed.
  // -> { kind: loading | amount | review | unavailable, text, tag (a short rule label or ""), row, rule }. A missing or failed read is never $0.
  function cutCharge(S, p) {
    var st = S.penalty ? S.penalty.state : "idle";
    if (st === "idle" || st === "loading") return { kind: "loading", text: "Loading…" };
    if (st !== "ok") return { kind: "unavailable", text: "Unavailable" };
    var row = penaltyOf(S, p.id);
    if (!row) return { kind: "unavailable", text: "Unavailable" };
    if (row.needs_review) return { kind: "review", text: "Under review", why: "" };   // Keith 2026-11-26: no worker explanation on screen
    var cut = C.cutNow(row);
    if (cut.kind !== "amount") return { kind: "unavailable", text: "Unavailable", noFigure: true };   // the read worked but gave no cut charge for this contract
    var r = C.cutRule(row);
    return { kind: "amount", text: money(cut.amount), amount: cut.amount, tag: r.tag, rule: r, row: row };
  }
  function gcell(g) {
    if (g.kind === "loading") return '<span class="mu">' + esc(g.text) + "</span>";
    if (g.kind === "unavailable" || g.kind === "review") return '<span class="wn">' + esc(g.text) + "</span>";
    return "<b>" + esc(g.text) + "</b>" + (g.tag ? '<small class="mu">' + esc(g.tag) + "</small>" : "");
  }
  // The Details line for "If cut now": the amount and one sentence naming the rule (no arithmetic; the guarantee facts are their own line).
  function cutWords(g) {
    if (g.kind === "loading") return "Loading…";
    if (g.kind === "review") return "Under review" + (g.why ? ": " + esc(g.why) : "");
    if (g.kind !== "amount") return g.noFigure ? "Unavailable" : "Unavailable";
    return "<b>" + esc(g.text) + "</b><small>" + esc(g.rule.words) + "</small>";
  }
  // The original guarantee, what is earned of it and what is left, only under the guarantee rule and only when the Worker gave both figures.
  // Keith 2026-12-06: with the week it is expected to be fully earned (the Worker's full_earn) and what that does to the cut penalty.
  function guaranteeFacts(S, g) {
    if (g.kind !== "amount" || g.rule.rule !== "guarantee") return "";
    var row = g.row, wk = S.penalty && S.penalty.meta ? S.penalty.meta.earnedThroughWeek : null;
    if (!(typeof row.guaranteed === "number" && isFinite(row.guaranteed))) return "";
    var e = C.earned(row), left = C.remainingGuarantee(row), when = C.fullEarn(row), facts = "";
    if (e.kind === "amount") {
      facts = "<small>" + esc(money(e.amount) + " earned" + (wk != null ? " through Week " + wk : "")) + "</small>" +
        (left > 0 ? "<small>" + esc(money(left) + " left to earn") + "</small>" : "");
    }
    return "<b>Guarantee</b><span>" + money(row.guaranteed) + facts + "</span>" +
      (when ? "<b>Fully earned</b><span>" + esc("Expected after Week " + when.week + ", " + when.season) + "<small>No cut penalty once the guarantee is fully earned.</small></span>" : "");
  }

  // Keith 2026-12-06: this season's weekly earnings, for every contract that has one (not only under the guarantee rule)
  function weeklyFacts(S, p) {
    var w = C.weekly(penaltyOf(S, p.id), p.salary);
    if (w.kind === "none") return "";
    var season = S.penalty && S.penalty.meta && S.penalty.meta.season ? S.penalty.meta.season : S.model.season;
    var body = w.kind === "class" ? esc(w.label) + "<small>No weekly amount under this rule.</small>" : w.kind === "unknown" ? '<span class="wn">Not available</span>' :
      "About " + esc(money(w.amount)) + "<small>" + esc("Weeks " + w.from + "–17, " + season) + "</small>";
    return "<b>Earns each week</b><span>" + body + "</span>";
  }

  // The cut amount, its rule, and the cap season the Worker charges it to (only when it says which, and only for an amount owed)
  function cutLine(S, g) {
    var ch = S.penalty && S.penalty.meta ? S.penalty.meta.charge : null;
    return cutWords(g) + (g.kind === "amount" && g.amount > 0 && ch && ch.ok ? "<small>" + esc("Counts against the " + ch.season + " cap.") + "</small>" : "");
  }

  // R8: "2025–2027 (3 years) · 2 years left", the contract's dates and years remaining on one line
  function termWords(h) {
    var left = !h.yearsLeft ? "" : h.yearsLeft === 1 ? "Final year" : h.yearsLeft + " years left";
    if (h.length) return h.start + (h.end !== h.start ? "–" + h.end : "") + " (" + plural(h.length, "year", "years") + ")" + (left ? " · " + left : "");
    if (h.end) return "Start not recorded, ends " + h.end + (left ? " · " + left : "");
    return "Not recorded";
  }
  var NR = "Not recorded";

  // Keith 2026-12-06: the contract's full value as MFL records it, amounts already earned included (never added up or worked out here)
  function tcvFact(S, p) {
    var tcv = C.schedule(p, S.model.season).parsed.tcv;
    return "<b>Total Contract Value</b><span>" + (tcv == null ? NR : money(tcv)) + "</span>";
  }

  // R6 Details: the full salary schedule of the CURRENT contract (completed years included, lib/contract.js history), then (R8) the term on one line,
  // Contract Type, Contract Source, later changes, salary structure, If cut now and, under the guarantee rule only, the guarantee. A year with no
  // recorded amount says "Not recorded"; nothing is borrowed from an earlier contract.
  var PHASE = { done: "Completed", now: "This season", left: "Remaining" };
  function detailsHtml(S, p, g) {
    var season = S.model.season, h = C.history(p, season), rows = "";
    h.rows.forEach(function (r) { rows += "<span>" + r.year + '</span><span class="mu">' + PHASE[r.phase] + "</span><span>" + (r.amount == null ? '<span class="wn">Not recorded</span>' : money(r.amount)) + "</span>"; });
    if (h.option) rows += "<span>" + h.option.year + '</span><span class="mu">Option year</span><span>' + money(h.option.amount) + "</span>";
    var note = h.yearsLeft && h.earlier === "unknown" ? "Earlier years of this contract aren’t on MFL." : h.earlier === "conflict" ? "Earlier years aren’t shown: they don’t match this season’s salary." :
      h.earlier === "restructured" ? "Restructured in " + h.restructured + ". Earlier years aren’t shown." :
      h.restructured != null && h.startWhy === "auction" ? "Restructured in " + h.restructured + ". Earlier salaries aren’t shown." : "";
    // R7: who made the extension in force now, from the contract's own Ext: record (lib/contract.js extension); never the current owner by default
    var ext = C.extension(p, season, S.model.teams), extLine = C.extensionLine(ext);
    var hopen = !!ctState(S).hist[p.id];
    // R9: the current contract's schedule and facts come first; the Contract history is below them, collapsed by default
    return '<div class="det"><div class="sec2 first">Salary schedule</div>' + (extLine ? '<div class="ext">' + esc(extLine) + "</div>" : "") + '<div class="yrl">' + (rows || '<span class="mu">No years recorded</span>') + "</div>" + (note ? '<div class="ex">' + esc(note) + "</div>" : "") +
      taxiLine(S, p) + '<div class="kv">' + contractFactsFor(S, p, h, true) + tcvFact(S, p) + "<b>If cut now</b><span>" + cutLine(S, g) + "</span>" + guaranteeFacts(S, g) + weeklyFacts(S, p) + "</div>" +
      '<button class="rb dtl hsb" data-act="cth" data-v="' + esc(p.id) + '" aria-expanded="' + hopen + '" aria-label="' + (hopen ? "Hide" : "Show") + " contract history for " + esc(p.name) + '">Contract history <span aria-hidden="true">' + (hopen ? "▾" : "▸") + "</span></button>" +
      (hopen ? historyHtml(S, p) : "") + "</div>";
  }
  // R8: Term, Contract Type, Contract Source (its acquisition note when the source is not recorded), Later changes, Loading classification (R10 label;
  // R8/R9 "Salary structure"). Shared with the profile.
  // R9 adds (x, from contractFactsFor): the extension line under Source "Extension", Acquired (how this team got him, kept separate from the
  // contract's source) and the recorded AAV by year. R10 removed R9's "Rule classification; the yearly salaries differ." note.
  function contractFacts(h, d, x) {
    x = x || {};
    var srcNote = d.source === "Extension" ? (d.extended ? d.extended + (d.extended === 1 ? " year added" : " years added") : "") + (x.extLine ? " · " + x.extLine : "") : d.sourceNote || "";
    var acq = x.acq && x.acq.words ? x.acq.words + (x.acq.year != null ? " · " + x.acq.year : "") : "";
    if (acq && d.source !== "Extension") srcNote = "";   // "Acquired by trade" is then the Acquired line itself, not repeated under the source
    return "<b>Term</b><span>" + esc(termWords(h)) + "</span><b>Contract Type</b><span>" + esc(d.type || NR) + "</span><b>Contract Source</b><span>" + esc(d.source || NR) + (srcNote ? "<small>" + esc(srcNote) + "</small>" : "") + "</span>" +
      (acq ? "<b>Acquired</b><span>" + esc(acq) + "</span>" : "") +
      "<b>Later changes</b><span>" + esc(d.changes.length ? d.changes.join(" · ") : "None recorded") + "</span><b>Loading classification</b><span>" + esc(loadingWords(d)) + "</span>" +
      (x.aav ? "<b>AAV</b><span>" + aavWords(x.aav) + "</span>" : "");
  }
  // R10 (Keith, 2026-11-23): "Loading classification: Flat (one-year extension)" for a plain one-year extension (Flat by rule, §C2); otherwise the
  // classification alone (Flat / Front-loaded / Back-loaded) or Not recorded. No note about the yearly salaries.
  function loadingWords(d) {
    if (!d.structure) return NR;
    return d.structure + (d.structureWhy === "one_year_extension" ? " (one-year extension)" : "");
  }
  // "2026 · $15K" / "2027–2028 · $25K", one per line; unmapped tiers: "Recorded: $4K, $24K · years not mapped"; none: Not recorded
  // R10: when only this season is supported, the later years follow as "2027–2028 · not mapped"
  function aavWords(a) {
    if (a.state === "none") return esc(NR);
    if (a.state === "unmapped") return esc(a.amounts.map(kmoney).join(", ") + " · years unclear");
    var span = function (f, t) { return f === t ? String(f) : f + "–" + t; }, um = a.unmapped || [];
    return a.lines.map(function (l) { return esc(span(l.from, l.to) + " · " + kmoney(l.amount)); }).join("<br>") +
      (um.length ? "<small>" + esc(span(um[0], um[um.length - 1]) + " · unclear") + "</small>" : "");
  }
  // inDetails: Team › Contracts Details already print the extension line above the schedule, so the source says only how many years were added
  // (the attribution appears once); the profile, which has no such line, carries it under the source
  function contractFactsFor(S, p, h, inDetails) {
    var season = S.model.season, teams = S.model.teams;
    h = h || C.history(p, season);
    return contractFacts(h, C.describe(p), { extLine: inDetails ? "" : C.extensionLine(C.extension(p, season, teams)), acq: C.acquisitionOf(p.acquisition), aav: C.aavYears(p, season, teams) });
  }
  // R9: Contract history (collapsed by default): dated events by season, then the ones with no season; a season worked out from the contract terms
  // says so. One line says when the history is incomplete; eligibility is not judged here (the app has no extension-eligibility rules).
  var HWHY = { terms: "Season from the contract", restructure: "Season from the restructure", reviewed: "Team and season checked by UPS" };
  function historyHtml(S, p) {
    var hh = C.contractHistory(p, S.model.season, S.model.teams);
    var li = hh.events.map(function (e) {
      return "<li><b>" + (e.year != null ? esc(e.year) : DASH) + "</b><span>" + esc(e.words) + (HWHY[e.why] ? "<small>" + esc(HWHY[e.why]) + "</small>" : "") + "</span></li>";
    }).join("");
    return '<div class="hist">' + (hh.complete ? "" : '<div class="ex">Incomplete: only what the contract record and roster show' + (hh.extTeamsComplete ? "" : ", and the record may not name the team that made the current extension") + (hh.events.some(function (e) { return e.year == null; }) ? "; " + DASH + " season not recorded" : "") + ".</div>") +
      (li ? '<ol class="hil">' + li + "</ol>" : '<div class="ex">No events recorded.</div>') + '<div class="ex">Seasons only, no dates. Extension eligibility is not shown.</div></div>';
  }

  // acts (live targets only): contracts_hub teamActions, { byId: playerId -> action chips html, keys: playerId -> open action keys }.
  // Keith 2026-11-29: "I also want to see the filter on the contracts tab": a Contract actions filter that narrows THIS list (not a separate list).
  var CX_FILTERS = [["myac", "MYAC"], ["extend", "Extend"], ["restructure", "Restructure"], ["mym", "MYM"]];
  function contractsBody(S, acts) {
    var keys = acts && acts.keys ? acts.keys : null, af = keys && S.cx && S.cx.f ? S.cx.f : "";
    var t = teamOf(S), m = S.model, season = m.season, c = ctState(S), out = "";
    var ny = Math.max(1, longest(t));
    var want = loadOf(c.l)[2];
    var list = t.players.filter(function (p) { return (c.f === "all" || p.status === c.f) && (!want || want.indexOf(C.describe(p).structure) >= 0) && (!af || (keys[p.id] || []).indexOf(af) >= 0); });
    function sal(p, k) { var v = salaryAt(p, season, k); return v; }
    // Each sort is written in its own starting direction (Expiration soonest first, Salary highest first, Position QB to DB, Name A to Z by surname); the
    // direction multiplies the whole comparison, so a reversed list is the exact reverse of the first (groups and the order inside them).
    // The cut sort orders only the amounts the Worker gave: a player with no figure (loading, unavailable, under review) is last in BOTH
    // directions and is never ordered as $0.
    var owed = {};
    if (c.s === "cut") list.forEach(function (p) { var g = cutCharge(S, p); if (g.kind === "amount") owed[p.id] = g.amount; });
    var base = {
      cut: function (a, b) { return (owed[a.id] - owed[b.id]) || ((sal(b, 0) || 0) - (sal(a, 0) || 0)) || byName(a, b); },
      exp: function (a, b) { return ((a.years || 0) - (b.years || 0)) || ((sal(b, 0) || 0) - (sal(a, 0) || 0)) || byName(a, b); },
      sal: function (a, b) { return ((sal(b, c.y) || 0) - (sal(a, c.y) || 0)) || ((sal(b, 0) || 0) - (sal(a, 0) || 0)) || byName(a, b); },
      pos: function (a, b) { return (posIndex(a) - posIndex(b)) || ((sal(b, 0) || 0) - (sal(a, 0) || 0)) || byName(a, b); },
      name: byName
    }[c.s], dir = c.d * CT_DIR[c.s];   // CT_DIR[s] is the sort's own starting direction; c.d is the direction now in use
    list = list.slice().sort(function (a, b) {
      if (c.s === "cut") {
        var na = owed[a.id] == null, nb = owed[b.id] == null;
        if (na || nb) return na && nb ? byName(a, b) : na ? 1 : -1;
      }
      return dir * base(a, b);
    });

    // R6: ONE cap card (the separate recorded-salary summary card is gone; Total committed cap by year is inside the cap card)
    var cols = "g" + (ny + 1), yrs = [];
    for (var k = 0; k < ny; k++) yrs.push(season + k);
    out += S.cxUi && S.cxUi.limitsFor ? capHeader(S, t, acts) : capCard(S, t);   // D3: Draft picks is inside the cap card; live targets: the compact header (Keith 2026-12-09, Layout 2)

    // Keith 2026-11-30 ("too much wasted space"): the filters are ONE compact chip block, no heading rows and no "All" chips. Each group (Roster
    // status, Contract actions, Salary structure) is its own labeled group; nothing pressed = all players. Tapping a pressed chip clears that group.
    function fch(act, v, label, on, off, grp) {
      return '<button class="ch" data-act="' + act + '" data-v="' + (on ? off : v) + '" aria-pressed="' + on + '"' + (on ? ' aria-label="' + label + ', ' + grp + ' filter on. Tap to show all."' : "") + ">" + label + "</button>";
    }
    var fg = [], actRow = "";
    fg.push('<span class="cg" role="group" aria-label="Roster status">' + CT_FILTERS.slice(1).map(function (o) { return fch("ctf", o[0], o[1], c.f === o[0], "all", "Roster status"); }).join("") + "</span>");
    if (keys) {
      var cnt = {}; Object.keys(keys).forEach(function (id) { keys[id].forEach(function (k) { cnt[k] = (cnt[k] || 0) + 1; }); });
      var shown = CX_FILTERS.filter(function (o) { return cnt[o[0]] || af === o[0]; });
      // D3 (Keith 2026-11-30, "tighten"): the open contract actions are their own row, apart from the roster and salary filters ("Extend · 2" = two players)
      if (shown.length) actRow = '<div class="chs ctact" role="group" aria-label="Contract actions">' + shown.map(function (o) { return fch("cxf", o[0], o[1] + " · " + (cnt[o[0]] || 0), af === o[0], "", "Contract actions"); }).join("") + "</div>";
    }
    fg.push('<span class="cg" role="group" aria-label="Salary structure">' + CT_LOADS.slice(1).map(function (o) { return fch("ctl", o[0], o[1], c.l === o[0], "all", "Salary structure"); }).join("") + "</span>");
    out += actRow + '<div class="chs ctfl" role="group" aria-label="Filter contracts">' + fg.join("") + "</div>";
    // ONE sort control: Contract exp. | Salary | Position | Name. The active segment shows its direction (▲ ascending, ▼ descending) and says it in words; tapping it again reverses.
    var DIRW = { sal: ["lowest first", "highest first"], exp: ["soonest first", "latest first"], pos: ["QB first", "DB first"], name: ["A to Z", "Z to A"], cut: ["lowest first", "highest first"] };   // [ascending, descending]
    out += '<div class="seg seg5 ctsort" role="group" aria-label="Sort">' + CT_SORTS.map(function (o) {
      var on = c.s === o[0], shown = on ? DIRW[o[0]][c.d === 1 ? 0 : 1] : "";
      return '<button data-act="cts" data-v="' + o[0] + '" aria-pressed="' + on + '" aria-label="' + (on ? "Sorted by " + o[2] + ", " + shown + ". Tap to reverse." : "Sort by " + o[2]) + '">' + o[1] + (on ? ' <span aria-hidden="true">' + (c.d === 1 ? "▲" : "▼") + "</span>" : "") + "</button>";
    }).join("") + "</div>";
    if (c.s === "sal") out += '<div class="chs" role="group" aria-label="Salary year">' + [0, 1, 2].map(function (i) { return '<button class="ch" data-act="cty" data-v="' + i + '" aria-pressed="' + (c.y === i) + '" aria-label="' + (season + i) + ' salary">' + (season + i) + "</button>"; }).join("") + "</div>";

    if (c.s === "cut") {   // the list must not claim an order it doesn't have
      var cs = S.penalty ? S.penalty.state : "idle";
      if (cs === "idle" || cs === "loading") out += '<div class="ex">Cut amounts are loading.</div>';
      else if (cs !== "ok") out += '<div class="ex wn">Cut amounts didn’t load, so this list isn’t sorted by them.</div>';
    }

    // R9: the column heads sit INSIDE the list container, on the same grid and inset as the row amounts
    var thead = '<div class="thead ' + cols + '"><span>If cut now</span>' + yrs.map(function (y) { return "<span>" + y + "</span>"; }).join("") + "</div>";
    function groupHead(label, grp) {
      var sum = 0, any = false; grp.forEach(function (p) { var v = sal(p, 0); if (v != null) { sum += v; any = true; } });
      return '<div class="gh3"><span>' + label + " · " + plural(grp.length, "player", "players") + "</span><span>" + (any ? kmoney(sum) + " " + season + " salary" : DASH) + "</span></div>";
    }

    function rowHtml(p) {
      var open = !!c.open[p.id], g = cutCharge(S, p);
      var exp = p.years > 0 ? "Expires " + (season + p.years - 1) : "Expiration not recorded";
      var meta = esc(F.commonCode(p.nflTeam) || "No NFL team") + " · " + esc(exp);
      var cells = '<span class="g">' + gcell(g) + "</span>";
      for (var i = 0; i < ny; i++) { var v = sal(p, i); cells += "<span>" + (v === undefined ? '<span class="mu">' + DASH + "</span>" : v == null ? '<span class="wn">n/r</span>' : kmoney(v)) + "</span>"; }
      // Two separate controls: the player's NAME (with his position badge) opens his profile; a quiet "Details" control opens or closes the contract details.
      var h = '<div class="rw"><div class="rwh"><button class="nmb" data-act="card" data-pid="' + esc(p.id) + '" aria-label="Open ' + esc(p.name) + ' profile"><span class="l1">' + pcx(POS_LABEL[p.pos] || p.pos) + ' <span class="nmt">' + esc(p.name) + "</span>" + (p.status === "ir" ? " " + R.irBadge() : p.status === "taxi" ? " " + chip("", "Taxi") : "") + '</span></button>' +
        '<button class="rb dtl" data-act="ctx" data-v="' + esc(p.id) + '" aria-expanded="' + open + '" aria-label="' + (open ? "Hide" : "Show") + " contract details for " + esc(p.name) + '">Details <span aria-hidden="true">' + (open ? "▾" : "▸") + "</span></button></div>" +
        '<div class="l2">' + meta + '</div><div class="cells ' + cols + '">' + cells + "</div>" + (acts && acts.byId && acts.byId[p.id] ? acts.byId[p.id] : "");
      if (open) h += detailsHtml(S, p, g);
      return h + "</div>";
    }
    if (!list.length) out += '<div class="ex pad">No players in this group.</div>';
    else {
      var body = "";
      if (c.s === "exp") {
        // the groups follow the direction too: soonest expiring first, or latest first when reversed (the players inside each group are already in the reversed order)
        for (var gi = 1; gi <= ny; gi++) {
          var yl = c.d === 1 ? gi : ny + 1 - gi;
          var grp = list.filter(function (p) { return (p.years || 0) === yl; });
          if (grp.length) body += groupHead("Expires <b>" + (season + yl - 1) + "</b>", grp) + grp.map(rowHtml).join("");
        }
        var none = list.filter(function (p) { return !(p.years > 0); });
        if (none.length) body += groupHead("Expiration not recorded", none) + none.map(rowHtml).join("");
      } else if (c.s === "pos") {
        // R9: Position draws grouped sections like Contract exp., in the league's position order (reversed with the direction)
        for (var pi = 0; pi <= GROUPS.length; pi++) {
          var ix = c.d === 1 ? pi : GROUPS.length - pi;
          var pg = list.filter(function (p) { return posIndex(p) === ix; });
          if (pg.length) body += groupHead(ix < GROUPS.length ? pcx(GROUPS[ix][1]) : "Position not recorded", pg) + pg.map(rowHtml).join("");
        }
      } else body = list.map(rowHtml).join("");
      out += '<div class="card rows ctl">' + thead + body + "</div>";
    }
    // Extension history and completed moves are not on this screen (Keith 2026-12-09): one link to where they are
    if (S.cxUi && S.tx && S.sc) out += '<div class="card cxhist"><button class="link blk" data-act="cthist">Extension history and completed moves: League › Transactions › Contracts ›</button></div>';

    var st = S.penalty ? S.penalty.state : "idle";
    // What the symbols mean and where the figures come from live in the Help control (one per Team screen), not under the table.
    if (st === "error") out += failCard("retrypen");
    return out;
  }

  // The one pattern for a technical failure: a plain sentence, Retry, and a visibly disabled Report bug placeholder. The placeholder has no
  // handler of any kind: it copies nothing, sends nothing, notifies no one and logs nothing.
  function failCard(retryAct, retryV) {
    return '<div class="card warnc"><div class="big2"><b>Couldn’t load this</b></div><div><button class="btn" data-act="' + esc(retryAct) + '"' + (retryV ? ' data-v="' + esc(retryV) + '"' : "") + '>Retry</button></div></div>';
  }
  function smoney(n) { return n == null || !isFinite(n) ? DASH : (n > 0 ? "+" : n < 0 ? MINUS : "") + money(Math.abs(n)); }
  // "Taxi-eligible", once per player (R8: the cut charge itself is on the If cut now line, not repeated here; the sentence that explains it is in Help).
  function taxiLine(S, p) {
    return p.taxi && p.taxi.eligible === true ? '<div class="ex"><b class="ok">Taxi-eligible</b></div>' : "";
  }

  // ---- Help: one control per Team screen; this is its text for each tab ----
  // Keith 2026-11-29 ("unnecessary verbiage ... review all of it"): Help says what each figure means in short owner words. How the app reads
  // or checks its data is in the code and the PR record, not here.
  function screenHelp(S) {
    var rec = S && S.recorded ? "<h4>Data</h4><p>As of " + esc(S.recorded.label) + "." + (S.recorded.later ? " Stats and projections as of " + esc(S.recorded.later) + "." : "") + "</p>" : "";
    return rec + screenHelpBody(S);
  }
  function screenHelpBody(S) {
    var sub = S.sub, m = S.model, wk = S.penalty && S.penalty.meta ? S.penalty.meta.earnedThroughWeek : null, asOf = m ? F.etStamp(m.asOf) : "";
    function h(title, text) { return "<h4>" + esc(title) + "</h4><p>" + text + "</p>"; }
    if (sub === "contracts") {
      return (S.cxUi ? h("Contract actions", "A button on a player’s row means that action is open for him now, with the days left. Tap it to start.") : "") +
        h("Available cap space", "Total cap minus Cap charge. Negative means over the cap.") +
        h("Total cap", "The season’s salary cap.") +
        h("Total committed cap", "Salaries, with taxi players at $0 and IR players at half.") +
        h("Cap charge", "Total committed cap plus adjustments (cut penalties, traded salary, fines, rounding). This is what counts against the cap.") +
        h("Later years", "Assumes taxi players stay on taxi and IR players count in full. Adjustments are known for this season and next only.") +
        h("Salary schedule", "Every year of his current contract. “Not recorded” means MFL has no amount for that year.") +
        h("Extensions", "An extension keeps this season’s salary and adds one or two years. “Extended by” is the team that extended him. After a restructure, earlier years may not show.") +
        h("If cut now", "What cutting him today costs your cap. Most contracts: the unearned part of the guarantee (75% of Total Contract Value); “Fully earned” means $0. Under $5K: $1K with two or more years left, free in the final year. Some one-year deals and taxi-eligible players are free.") +
        h("Total Contract Value", "The full value of his current contract, including what’s already been earned. After an extension or restructure it counts from that season.") +
        h("Earns each week", "This season’s salary spread over the weeks the contract covers: Weeks 1–17, or from the week it began. Earning continues on IR and goes with him in a trade.") +
        h("Fully earned", "The week the earned amount is expected to reach the guarantee if the contract doesn’t change. An extension, restructure or new multi-year deal changes it.") +
        h("Contract type and source", "Type is Veteran or Rookie. Source is how the contract began; Acquired is how his team got him. Loading is Flat, Front-loaded or Back-loaded.") +
        h("AAV", "Average annual value. After an extension, this season keeps its old AAV and the added years carry the new one.") +
        h("Symbols", esc(DASH) + " contract ended · n/r no amount on MFL.") +
        h("Where the numbers come from", "Contracts: MFL" + (asOf ? ", as of " + esc(asOf) : "") + ". Earned and cut cost: UPS cap rules" + (wk != null ? ", through Week " + esc(wk) : "") + ". Dates are Eastern Time.");
    }
    if (sub === "performance") {
      return h("Through Week", "Season figures run through the last week with every NFL game final.") +
        h("Starter scoring", "Points per start at each position, for the players the team started, in the same position order as Roster. Flex and SuperFlex starters count at their own position. A start with no recorded score counts and adds no points. Open a position to see its number of starts.") +
        h("Ranks and gap", "1st is the most points per start of all teams. The signed number is this team’s figure minus the league average (the average of the teams’ figures). Tied teams share a rank (T-). A team with no start at a position isn’t ranked there.") +
        h("Last 4", "The same figures over the last four completed weeks. ▲ ranks better than the season, ▼ worse.") +
        h("Total team scoring", "The team’s own points in each completed week, ranked against all teams and shown per week. Each week counts once. Standings counts the regular season only.") +
        h("Compare all teams", "Open a position, then the Compare button under its figures, for every team’s points per start and number of starts, season or last four weeks.") +
        h("Players", "Everyone at the position now, and anyone who started there and is gone: Traded or Cut when MFL’s transactions show it, No longer on roster otherwise. Season and Last 4 under a name are his starts out of the weeks he was on the active roster. PPG is his season average per scored game on any team, with his position rank. A range like RB2–4 means the rank isn’t final yet. The rank needs scores in at least half his team’s games; " + DASH + " means no rank.") +
        (xfpData() ? h("xFP PPG", "Expected points per game from his usage: what his targets, carries and throws usually score in UPS scoring, without yardage bonuses. It isn’t a forecast. QB, RB, WR and TE only.") +
          h("Over Expectations", "His points per game from catches, yards, touchdowns, first downs, two-point plays and interceptions, minus his xFP PPG, over the same games. Yardage bonuses, sacks and fumbles count on neither side, so it can differ from his PPG minus his xFP PPG. Above zero, he scored more than his usage usually gives.") :
          // R33 (Keith 2026-12-02), A-05 (Keith 2026-12-03): where the page carries no xFP copy (the Beta), the two figures are left out; say why here
          h("xFP PPG and Over Expectations", "Not shown yet. These expected-points figures are still being checked against UPS scoring for this league. They’ll appear on each player’s row once that check is signed off.")) +
        h("Weekly results", "A boxed score means he started for this team. Bye is shown only when his NFL club that week is known. 0.0 is a score of zero. " + DASH + " means no score is recorded. NR means he wasn’t on the team’s active roster that week (before joining, after leaving, or on IR or taxi).") +
        (SR && SR.helpText ? h("Season stat ranks", "On a player’s Stats. " + esc(SR.helpText())) : "");
    }
    if (sub === "cap") return h("Cap & picks", "Coming soon.");
    return (S.submitMode ? h("Lineup", "Tap a position badge to see who can play that slot and make a change, then submit it to MFL. A player on IR, taxi or a bye can’t start, and once his game starts he can’t be moved.")
      : h("Lineup planner", "Tap a position badge to try a change. Nothing is sent to MFL. A player on IR, taxi or a bye can’t start, and once his game starts he can’t be moved.")) +
      h("Flex spots", "Flex and SuperFlex hold your latest games, so after a change a player may move to another spot. Who starts doesn’t change.") +
      h("Past weeks", "Show that week’s starters and scores only.") +
      h("Can’t check", "MFL lists him as a starter, but he isn’t on this roster.") +
      h("Doubtful", "A decision may be needed. It doesn’t mean he’s out.") +
      h("Matchup rank", "“(4th)” after an opponent is where that team ranks in UPS points allowed per game to his position. 1st allows the most, so green is a good matchup and red a tough one. For DL, LB and DB it ranks the opposing offense.") +
      h("Kickoff", "Times are Eastern.");
  }

  // ---- PR A: the cap charge, its Breakdown, and cap commitments by year ----
  // The name drawn for a cut penalty: a name the row already carries (the roster, or UPS's reviewed list), else the player id looked up in MFL's complete player
  // list (S.intel.players). While that list is loading the name is a quiet "…"; if it failed, "Name unavailable"; "Player Unknown" only when the list loaded
  // and does not hold the id, or when the row has no id and no reviewed-list match. A row with no player (a fine, a rounding, a settlement) never comes here.
  function playerLabel(S, it) {
    if (it.playerName) return { text: F.flipName(it.playerName), cls: "" };   // one display order everywhere: "First Last" (MFL's list and UPS's reviewed list write "Last, First")
    if (!it.playerId) return { text: A.UNKNOWN_PLAYER, cls: "" };
    var pl = S.intel && S.intel.players;
    if (pl && pl.state === "ok" && pl.data && pl.data.byId) { var e = pl.data.byId[it.playerId]; return e && e.name ? { text: F.flipName(e.name), cls: "" } : { text: A.UNKNOWN_PLAYER, cls: "" }; }
    if (pl && pl.state === "error") return { text: "Name unavailable", cls: "wn" };
    return { text: "…", cls: "mu" };
  }
  // R6: the four parent rows of the adjustment Breakdown, in this order. Every fine (FA auction fines included) and any unclassified adjustment sits
  // under Other; the internal categories (lib/adjust.js) are unchanged. [state key, label, internal categories]
  var ADJ_GROUPS = [["cut", "Cut penalties", ["Cut Penalty"]], ["trade", "Traded salary", ["Traded Salary"]], ["other", "Other", ["FA Auction Fine", "Other"]], ["round", "Rounding", ["Rounding"]]];
  var ORD = ["th", "st", "nd", "rd"];
  // R8: a trade date in full ("November 12, 2026"), from a valid YYYY-MM-DD only (F.dateLabel validates it); anything else is ""
  var FULL_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function fullDate(ymd) { return F.dateLabel(ymd) ? FULL_MONTHS[Number(ymd.slice(5, 7)) - 1] + " " + Number(ymd.slice(8, 10)) + ", " + ymd.slice(0, 4) : ""; }
  function ordinal(n) { var v = n % 100; return n + (v >= 11 && v <= 13 ? "th" : ORD[n % 10] || "th"); }
  // One adjustment entry. The season is in the section heading, so no row repeats it. A cut penalty: the player, the full cut date (ET), the amount.
  // A fine: which fine it is. A trade: a trade or a three-team trade. Anything else: "Other adjustment" (its reason is not guessed).
  function itemRows(S, items) {
    return items.map(function (it) {
      var who, sub = "";
      if (it.category === "Cut Penalty") {
        var pn = playerLabel(S, it);
        who = pn.cls ? '<span class="' + pn.cls + '">' + esc(pn.text) + "</span>" : esc(pn.text);
        sub = it.cutDate && F.dateLabel(it.cutDate) ? "Cut " + F.dateLabel(it.cutDate) : "Cut date not recorded";
      } else if (it.category === "Traded Salary") {
        // R8: the opposing UPS team(s) and the trade date only from a trade transaction linked to this adjustment. No read in this preview carries
        // one (the app's routes exclude MFL transactions), and the settlement text alone is not evidence, so every entry says so.
        var tr = it.trade && it.trade.linked === true && it.trade.teams && it.trade.teams.length && fullDate(it.trade.date) ? it.trade : null;
        who = tr ? "Trade with " + esc(tr.teams.join(" and ")) : it.detail && it.detail.kind === "three_team" ? "Three-team trade" : "Trade";
        sub = tr ? fullDate(tr.date) : "Trade details not recorded";
      }
      else if (it.category === "FA Auction Fine") {
        who = "FA auction fine"; var d = it.detail || {};
        sub = d.kind === "rule2_missed_nomination" ? "Rule 2, missed nomination" + (F.dateLabel(d.date) ? ", " + F.dateLabel(d.date) : "") + (d.nth > 0 ? " (" + ordinal(d.nth) + " offense)" : "") : d.kind === "rule2" ? "Rule 2" : "";
      } else who = "Other adjustment";
      return '<div class="cl"><span class="who">' + who + (sub ? '<span class="ex">' + esc(sub) + "</span>" : "") + "</span><b>" + smoney(it.amount) + "</b></div>";
    }).join("");
  }
  // cut penalties in cut-date order (earliest first; an unrecorded date last); everything else keeps the source order
  function byCutDate(rows) {
    return rows.map(function (it, i) { return { it: it, i: i }; }).sort(function (a, b) {
      var x = a.it.cutDate || "", y = b.it.cutDate || "";
      return x && y ? (x < y ? -1 : x > y ? 1 : a.i - b.i) : x ? -1 : y ? 1 : a.i - b.i;
    }).map(function (o) { return o.it; });
  }
  // The four parent rows with signed totals (a reconciled list, so an empty category is a real $0), Rounding as a plain amount, then Total adjustments.
  function categoryLines(S, adj, pre) {
    var out = "";
    ADJ_GROUPS.forEach(function (g) {
      var rows = adj.items.filter(function (it) { return g[2].indexOf(it.category) >= 0; }), sum = 0;
      rows.forEach(function (it) { sum += it.amount; });
      if (g[0] === "round" || !rows.length) { out += '<div class="cl"><span>' + g[1] + "</span><b>" + smoney(sum) + "</b></div>"; return; }   // nothing to open
      var open = !!(S.ct && S.ct.cat && S.ct.cat[pre + g[0]]);
      out += '<div class="cl pr"><button class="link" data-act="ctcat" data-v="' + esc(pre + g[0]) + '" aria-expanded="' + open + '">' + g[1] + " " + (open ? "▾" : "▸") + "</button><b>" + smoney(sum) + "</b></div>";
      if (open) out += '<div class="det adj">' + itemRows(S, g[0] === "cut" ? byCutDate(rows) : rows) + "</div>";
    });
    return out + '<div class="cl"><b>Total adjustments</b><b>' + smoney(adj.total) + "</b></div>";
  }
  // A signed dollar figure with a real minus sign for a negative ("−$5,000"); a positive one is plain.
  function negmoney(n) { return n < 0 ? MINUS + money(Math.abs(n)) : money(n); }
  // the Breakdown lines under Total cap (the same for the whole-card view and the compact Contracts header)
  function breakdownBox(S, t, b, limit, avail, over) {
    var season = S.model.season, charge = b.capCharge;
    var adj = t.adjust, lines = "";
    if (!b.ok) lines = '<div class="ex wn">The salary lines don’t add up to the cap total, so only the total is shown.</div>';
    else {
      // salaries, less the two reliefs, make Total committed cap; the adjustments move it to Cap charge; Cap charge against Total cap gives Available cap space
      lines = '<div class="cl"><span>Salaries, ' + plural(b.recordedN, "player", "players") + "</span><b>" + money(b.recorded) + "</b></div>" +
        (b.taxiN ? '<div class="cl mu"><span>Taxi relief, ' + plural(b.taxiN, "player", "players") + "</span><b>" + MINUS + money(b.taxi) + "</b></div>" : "") +
        (b.irN ? '<div class="cl mu"><span>Injured reserve (50%), ' + plural(b.irN, "player", "players") + "</span><b>" + MINUS + money(b.irRelief) + "</b></div>" : "") +
        '<div class="cl"><b>Total committed cap</b><b>' + money(b.capHits) + "</b></div>";
      if (adj && adj.reconciled && Math.abs(adj.total - t.cap.adjTotal) < 0.5) lines += '<div class="sec2">' + season + " adjustments</div>" + categoryLines(S, adj, "y26");
      else if (t.cap.adjTotal) lines += '<div class="cl"><span>Adjustments</span><b>' + smoney(t.cap.adjTotal) + '</b></div><div class="ex wn">Detail not available.</div>';
      lines += '<div class="cl"><b>Cap charge</b><b>' + money(charge) + "</b></div>";
      if (limit != null) lines += '<div class="cl"><span>Total cap</span><b>' + money(limit) + '</b></div><div class="cl"><b>Available cap space</b><b' + (over ? ' class="wn"' : "") + ">" + negmoney(avail) + "</b></div>";
      else lines += '<div class="ex wn">Total cap unavailable</div>';
    }
    return '<div class="det">' + lines + "</div>";
  }
  // ONE card: this season's cap (Available cap space large, Total cap beside it, the Breakdown) and the later years under it.
  function capCard(S, t) {
    var m = S.model, season = m.season, b = t.cap ? A.capBreakdown(t, t.cap) : null, limit = m.capLimit == null ? null : m.capLimit;
    // D3 (Keith 2026-11-30, "tighten"): All teams is a link in the card's heading row; Draft picks is a section inside this card
    var out = '<div class="card"><div class="cardh"><h2>Cap space · ' + season + "</h2>" + (S.cxUi ? '<button class="link capalll" data-act="capall" aria-label="All teams: cap space and picks">All teams ›</button>' : "") + "</div>";
    if (!b || b.capCharge == null) out += '<div class="ex">Cap total not available.</div>';
    else {
      var charge = b.capCharge, avail = limit == null ? null : limit - charge, over = avail != null && avail < 0, open = !!(S.ct && S.ct.bd);
      // D3: Breakdown sits under Total cap (its own row cost a full line)
      var bdBtn = '<button class="link" data-act="ctbd" aria-expanded="' + open + '">Breakdown ' + (open ? "▾" : "▸") + "</button>";
      // Available cap space is Total cap minus Cap charge. If the league's cap was not read, no available figure is drawn (the cap is never assumed).
      if (avail != null) out += '<div class="capfig"><div class="capa"><div class="big' + (over ? " wn" : "") + '">' + negmoney(avail) + '</div><div class="ex">Available cap space' + (over ? ' · <b class="wn">Over the cap</b>' : "") + '</div></div><div class="capt"><b>' + money(limit) + '</b><div class="ex">Total cap</div>' + bdBtn + "</div></div>";
      else out += '<div class="big">' + money(charge) + '</div><div class="ex">Cap charge</div><div class="ex wn">Total cap unavailable</div>';
      if (avail == null) out += "<div>" + bdBtn + "</div>";
      if (open) out += breakdownBox(S, t, b, limit, avail, over);
    }
    return out + laterYears(S, t, b) + picksCard(S, t) + "</div>";   // Keith 2026-11-29 "1": live targets (Test, Beta)
  }
  // ---- Team › Contracts header, live targets (Keith 2026-12-09, "Go with Layout 2, the compact overview, and shorten the header") ----
  // ONE short card: Available cap space, the limits that matter now (lib/contracts_hub.js limitsHtml), and the next deadline. Cap details (Total cap,
  // Breakdown, 2027 and 2028 with Details, All teams) and Draft picks are separate controls; each opens its own section inside the card. The contract
  // list follows directly. The Preview build (no contracts hub) keeps capCard above.
  function capHeader(S, t, acts) {
    var m = S.model, c = S.ct || {}, H = S.cxUi, b = t.cap ? A.capBreakdown(t, t.cap) : null, limit = m.capLimit == null ? null : m.capLimit;
    var cd = !!c.cd, pk = !!c.pk, nx = !!c.nx, avail = b && b.capCharge != null && limit != null ? limit - b.capCharge : null, over = avail != null && avail < 0;
    var left;
    if (!b || b.capCharge == null) left = '<div class="capa"><div class="ex wn">Cap total not available</div></div>';
    else if (avail != null) left = '<div class="capa"><div class="big cxbig' + (over ? " wn" : "") + '">' + negmoney(avail) + '</div><div class="ex">Available cap space' + (over ? ' · <b class="wn">Over the cap</b>' : "") + "</div></div>";
    else left = '<div class="capa"><div class="big cxbig">' + money(b.capCharge) + '</div><div class="ex">Cap charge</div><div class="ex wn">Total cap unavailable</div></div>';
    var out = '<div class="card cxh"><div class="cxh1">' + left + '<div class="cxbt" role="group" aria-label="Cap and picks">' +
      '<button class="ch" data-act="ctp" data-v="cd" aria-expanded="' + cd + '">Cap details ' + (cd ? "▴" : "▾") + "</button>" +
      (S.fdp ? '<button class="ch" data-act="ctp" data-v="pk" aria-expanded="' + pk + '">Draft picks ' + (pk ? "▴" : "▾") + "</button>" : "") + "</div></div>";
    out += H.limitsHtml(S, t, acts);
    var nxt = acts && acts.next;
    if (nxt) {
      var d = nxt.dl, cls = d && (d.daysUntil != null && d.daysUntil <= 3 || (d.cutMs != null && d.cutMs - Date.now() < 86400000)) ? " now" : d && d.daysUntil != null && d.daysUntil <= 14 ? " soon" : "";   // the border: red within 3 days, amber within 14
      out += '<button class="cxnext' + cls + '" data-act="ctp" data-v="nx" aria-expanded="' + nx + '"><span><b>Next</b> · ' + esc(H.nextLine(nxt)) + '</span><span aria-hidden="true">' + (nx ? "▴" : "▾") + "</span></button>" + (nx ? H.nextHtml(S, nxt) : "");
    } else if (acts && acts.head === "") out += '<div class="ex cxnone">No contract actions open now</div>';
    if (cd) {
      var bdOpen = !!c.bd;
      out += '<div class="cxdp" role="region" aria-label="Cap details">' + (limit != null ? '<div class="cl"><span>Total cap</span><b>' + money(limit) + "</b></div>" : "") +
        (b && b.capCharge != null ? '<button class="link" data-act="ctbd" aria-expanded="' + bdOpen + '">Breakdown ' + (bdOpen ? "▾" : "▸") + "</button>" + (bdOpen ? breakdownBox(S, t, b, limit, avail, over) : "") : "") +
        laterYears(S, t, b) + '<button class="link capalll" data-act="capall" aria-label="All teams: cap space and picks">All teams ›</button></div>';
    }
    if (pk && S.fdp) out += '<div class="cxdp" role="region" aria-label="Draft picks">' + picksCard(S, t) + "</div>";
    return out + "</div>";
  }
  // ---- Cap & picks (Keith 2026-11-29, "1"; ahead of the Dec 3 trade deadline): the viewed team's draft picks, and every team's cap room ----
  // Picks are MFL's futureDraftPicks (one public read for the league; S.fdp, live targets only). A pick always names the team it began with.
  // No pick SLOT is ever shown: slots come only from MFL's draft results, never standings.
  function picksBy(S) {
    var f = S.fdp, by = {};
    if (!f || f.state !== "ok" || !f.data) return null;
    var fr = f.data.franchise; fr = Array.isArray(fr) ? fr : fr ? [fr] : [];
    fr.forEach(function (x) {
      var id = String(x.id || ""), ps = x.futureDraftPick; ps = Array.isArray(ps) ? ps : ps ? [ps] : [];
      by[id] = ps.map(function (p) { return { year: parseInt(p.year, 10), round: parseInt(p.round, 10), orig: String(p.originalPickFor || "") }; })
        .filter(function (p) { return p.year > 0 && p.round > 0 && p.orig; }).sort(function (a, b) { return a.year - b.year || a.round - b.round || (a.orig < b.orig ? -1 : 1); });
    });
    return by;
  }
  // a team's short name: its abbreviation, unless that is only its number (the test league's are), then its name
  function shortName(t) { return t.abbrev && !/^\d+$/.test(t.abbrev) ? t.abbrev : t.name; }
  function abbrOf(S, fid) { var t = S.model.teams.filter(function (x) { return x.id === fid; })[0]; return t ? shortName(t) : fid; }
  function wholeK(n) { return n == null || !isFinite(n) ? DASH : (n < 0 ? MINUS : "") + "$" + Math.round(Math.abs(n) / 1000) + "K"; }
  function picksCard(S, t) {
    if (!S.fdp) return "";
    var f = S.fdp, out = '<div class="sec2">Draft picks</div>';
    if (f.state === "loading") return out + '<div class="ex" aria-busy="true">Loading picks…</div>';
    if (f.state !== "ok") return out + '<div class="ex">Couldn’t load picks. <button class="link" data-act="retryfdp">Try again</button></div>';
    var by = picksBy(S) || {}, mine = by[t.id] || [], away = [];
    Object.keys(by).forEach(function (fid) { if (fid !== t.id) by[fid].forEach(function (p) { if (p.orig === t.id) away.push({ year: p.year, round: p.round, to: fid }); }); });
    var years = {}; mine.forEach(function (p) { years[p.year] = 1; }); away.forEach(function (p) { years[p.year] = 1; });
    var ys = Object.keys(years).map(Number).sort();
    if (!ys.length) return out + '<div class="ex">No future picks on MFL.</div>';
    ys.forEach(function (y) {
      var own = mine.filter(function (p) { return p.year === y; }).sort(function (a, b) { return a.round - b.round || (a.orig === t.id ? 0 : 1) - (b.orig === t.id ? 0 : 1); }).map(function (p) { return "R" + p.round + (p.orig === t.id ? "" : " " + esc(abbrOf(S, p.orig))); });
      var gone = away.filter(function (p) { return p.year === y; }).sort(function (a, b) { return a.round - b.round; }).map(function (p) { return "R" + p.round + " to " + esc(abbrOf(S, p.to)); });
      out += '<div class="pkrow"><b>' + y + "</b><span>" + (own.length ? own.join(" · ") : "None") + (gone.length ? '<small>Traded: ' + gone.join(" · ") + "</small>" : "") + "</span></div>";
    });
    var anyAcq = mine.some(function (p) { return p.orig !== t.id; });
    return out + (anyAcq ? '<div class="ex">A team after a round is the team the pick came from.</div>' : "");
  }
  // every team's cap room this season, next season's committed cap, and next year's pick count; tap a team to view it
  function capAllSheet(S) {
    var m = S.model, season = m.season, limit = m.capLimit == null ? null : m.capLimit, by = picksBy(S);
    var rows = m.teams.map(function (t) {
      var b = t.cap ? A.capBreakdown(t, t.cap) : null, charge = b && b.capCharge != null ? b.capCharge : null;
      var ys = A.commitments(t, season, { known: false, total: null, state: "unavailable" }, { known: false, total: null, state: "unavailable" }, 2), next = ys[1];
      var pk = by ? (by[t.id] || []).filter(function (p) { return p.year === season + 1; }) : null;
      return { t: t, avail: limit != null && charge != null ? limit - charge : null, next: next && !next.hitsIncomplete ? next.hits : null, picks: pk };
    }).sort(function (a, b) { return (b.avail == null ? -1e12 : b.avail) - (a.avail == null ? -1e12 : a.avail); });
    var head = '<div class="layer"><div class="scrim" data-act="close"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="All teams" tabindex="-1"><div class="grab"></div><div class="top"><h3>All teams</h3><button class="btn" data-act="close">Close</button></div>';
    // Keith 2026-11-30 ("go": the cap adjustments ledger): the same sheet's second tab lists every team's adjustments this season, line by line
    var seg = '<div class="seg capseg" role="group" aria-label="Show">' + [["cap", "Cap &amp; picks"], ["adj", "Adjustments"]].map(function (x) {
      return '<button data-act="capalltab" data-v="' + x[0] + '" aria-pressed="' + ((S.ct && S.ct.allTab === "adj" ? "adj" : "cap") === x[0]) + '">' + x[1] + "</button>"; }).join("") + "</div>";
    if (S.ct && S.ct.allTab === "adj") return head + seg + adjAll(S) + "</div></div>";
    var th = '<div class="capall capallh"><span>Team</span><span>' + season + ' cap space</span><span>' + (season + 1) + ' committed</span>' + (by ? "<span>" + (season + 1) + " picks</span>" : "") + "</div>";
    var body = rows.map(function (r) {
      var me = S.me && S.me.signedIn && S.me.fid === r.t.id;
      var n1 = r.picks ? r.picks.filter(function (p) { return p.round === 1; }).length : 0;   // one first is the usual case: only a different count is said
      var pk = r.picks ? r.picks.length + (n1 === 1 ? "" : n1 === 0 ? " · no R1" : " · " + n1 + " R1s") : "";
      return '<button class="capall" data-act="pickteam" data-fid="' + esc(r.t.id) + '" aria-label="' + esc(r.t.name + ", view team") + '"><span>' + (me ? "<b>" : "") + esc(shortName(r.t)) + (me ? "</b>" : "") + "</span>" +
        '<span class="' + (r.avail != null && r.avail < 0 ? "wn" : "") + '">' + wholeK(r.avail) + "</span><span>" + wholeK(r.next) + "</span>" + (by ? "<span>" + esc(pk) + "</span>" : "") + "</button>";
    }).join("");
    var note = '<div class="ex">Cap space: the salary cap minus each team’s cap charge. Committed: next season’s salaries already signed (taxi at $0). Tap a team to view it.</div>';
    var pickNote = !S.fdp ? "" : S.fdp.state === "loading" ? '<div class="ex">Loading picks…</div>' : S.fdp.state !== "ok" ? '<div class="ex">Couldn’t load picks. <button class="link" data-act="retryfdp">Try again</button></div>' : "";
    return head + seg + (limit == null ? '<div class="ex wn">The salary cap isn’t available, so cap space can’t be shown.</div>' : "") + th + body + pickNote + note + "</div></div>";
  }
  // Every team's adjustments this season (the league read's own lines, the same ones each team's Breakdown shows): the team's total, then on a tap
  // its categories, each opening to its lines (the player and cut date for a cut penalty). Teams with the most in adjustments first.
  function adjAll(S) {
    var m = S.model, season = m.season, rows = m.teams.map(function (t) {
      var adj = t.adjust, ok = !!(adj && adj.reconciled && t.cap && Math.abs(adj.total - t.cap.adjTotal) < 0.5);
      return { t: t, adj: ok ? adj : null, total: ok ? adj.total : t.cap ? t.cap.adjTotal || 0 : null };
    }).sort(function (a, b) { return Math.abs(b.total || 0) - Math.abs(a.total || 0) || String(a.t.name).localeCompare(String(b.t.name)); });
    var out = '<div class="sec2">' + season + " adjustments</div>";
    rows.forEach(function (r) {
      var key = "all" + r.t.id, open = !!(S.ct && S.ct.cat && S.ct.cat[key]), me = S.me && S.me.signedIn && S.me.fid === r.t.id;
      var nm = (me ? "<b>" : "") + esc(r.t.name) + (me ? "</b>" : "");
      if (r.total == null) { out += '<div class="cl"><span>' + nm + '</span><b class="mu">—</b></div>'; return; }
      if (!r.adj || !r.adj.items.length) { out += '<div class="cl"><span>' + nm + "</span><b>" + smoney(r.total) + "</b></div>" + (r.total && !r.adj ? '<div class="ex wn">Detail not available.</div>' : ""); return; }
      out += '<div class="cl pr"><button class="link" data-act="ctcat" data-v="' + esc(key) + '" aria-expanded="' + open + '">' + nm + " " + (open ? "▾" : "▸") + "</button><b>" + smoney(r.total) + "</b></div>";
      if (open) out += '<div class="det">' + categoryLines(S, r.adj, key + "-") + "</div>";
    });
    return out + '<div class="ex">A charge adds to the team’s cap charge; a credit (−) takes from it. Tap a team for each line.</div>';
  }
  function nextAdj(S, t) {
    var ns = S.ns || { state: "idle" };
    if (ns.state === "ok") {
      var p = ns.by && ns.by[t.id];
      if (!p) return { known: false, total: null, state: "unsupported" };
      return p.reconciled && p.complete ? { known: true, total: p.total, state: "ok", parsed: p } : { known: false, total: null, state: "incomplete", parsed: p };
    }
    return { known: false, total: null, state: ns.state };
  }
  // R6: the later years, inside the cap card: one compact row per year with its Total committed cap (the planning assumption is in Help). Next season
  // opens to its supported adjustments (the UPS ledger: one read, made when the row is first opened and then reused). The year after has no adjustment
  // source, so it has no Details and no adjustment figure (never $0). A year with an unrecorded salary shows no total: an incomplete figure is not
  // drawn as complete.
  function laterYears(S, t) {
    var season = S.model.season;
    var adj0 = t.adjust && t.adjust.reconciled && t.cap && Math.abs(t.adjust.total - t.cap.adjTotal) < 0.5 ? { known: true, total: t.cap.adjTotal, state: "ok" } : { known: false, total: null, state: "unavailable" };
    var adj1 = nextAdj(S, t), ys = A.commitments(t, season, adj0, adj1, 3), out = '<div class="sec2">Committed cap, later years</div>';
    ys.forEach(function (y, i) {
      if (i === 0) return;   // this season is the figure above
      var fig = y.hitsIncomplete ? DASH : money(y.hits);
      var miss = y.hitsIncomplete ? '<div class="ex wn">' + plural(y.unknownCount, "salary", "salaries") + " not recorded</div>" : "";
      if (i === 1) {
        var open = !!(S.ct && S.ct.ns);
        out += '<button class="link blk fy" data-act="nsx" aria-expanded="' + open + '"><span class="cl"><span>' + y.year + ' <span class="dtw">Details ' + (open ? "▾" : "▸") + "</span></span><b>" + fig + "</b></span></button>" + miss;
        if (open) out += nextDetail(S, t, y);
      } else out += '<div class="cl fy"><span>' + y.year + "</span><b>" + fig + "</b></div>" + miss;
    });
    return out;
  }
  function nextDetail(S, t, y) {
    var ns = S.ns || { state: "idle" }, season = S.model.season + 1;
    if (ns.state === "idle" || ns.state === "loading") return '<div class="det"><div class="ex mu">Loading…</div></div>';
    if (ns.state === "error") return '<div class="det">' + failCard("retryns") + "</div>";
    var p = ns.by && ns.by[t.id];
    if (!p) return '<div class="det"><div class="ex">No ' + season + " adjustments are recorded for this team.</div></div>";
    var out = '<div class="det">';
    if (p.reconciled) {
      if (!p.items.length) out += '<div class="ex">No ' + season + " adjustments recorded yet.</div>";
      else {
        // the same order as this season: Total committed cap, the adjustments, then the year's Cap charge, the last only when every part is known
        // (all salaries recorded and the adjustments complete)
        var whole = y && y.total != null;
        out += (whole ? '<div class="cl"><span>Total committed cap</span><b>' + money(y.hits) + "</b></div>" : "") + '<div class="sec2' + (whole ? "" : " first") + '">' + season + " adjustments</div>" + categoryLines(S, p, "y27");
        if (whole) out += '<div class="cl"><b>Cap charge</b><b>' + money(y.total) + "</b></div>";
      }
    }
    out += '<div class="ex">Shows on MFL after the new season starts.</div>';
    if (p.waiting) out += '<div class="ex wn">' + plural(p.waiting, "cut is", "cuts are") + " waiting for a price and not counted.</div>";
    if (p.review) out += '<div class="ex wn">' + plural(p.review, "cut needs", "cuts need") + " review and not counted.</div>";
    var onMfl = (p.unverifiedWhy && p.unverifiedWhy.already_on_mfl) || 0, unv = (p.unverified || 0) - onMfl;
    if (onMfl) out += '<div class="ex wn">' + plural(onMfl, "record is", "records are") + " already on MFL and not counted here.</div>";
    if (unv > 0) out += '<div class="ex wn">' + plural(unv, "record", "records") + " not counted yet.</div>";
    if (!p.reconciled) out += '<div class="ex wn">Detail not available.</div>';
    return out + "</div>";
  }

  // ============================== Performance ==============================
  // Starter scoring (Keith 2026-12-09: design C, B's compact player rows). The rules are at "Starter scoring" below; this is the shared week and
  // the season reads every Performance figure comes from.

  var NOT_AVAILABLE = "Not Available";

  // The shared season cutoff W* (section 6): { state: "ok", week, allFinal, reason, historyThrough } once the last all-final week is established, else
  // { state, week: null } (the completion state: loading, error, none, unavailable, conflict). The Breakdown and game log use this same week.
  function seasonCutoff(S) {
    var C0 = completion(S);
    if (C0.state !== "ok") return { state: C0.state, week: null, allFinal: null, reason: null };
    var mu = S.intel.mu[S.model.week], sc = CH.seasonCutoff(C0.week, mu.data.hist);
    return { state: "ok", week: sc.week, allFinal: sc.allFinal, reason: sc.reason, historyThrough: sc.historyThrough, gap: sc.gap };
  }

  // Parity item 5 (Keith 2026-12-06): season totals and PPG on Search, Market and the trade builder are the figures Team › Performance and the
  // player card show: MFL's weekly scores, Weeks 1..W* (every game final), added up by ranks.seasonFrom. PPG = total / weeks with a recorded score (a 0.0
  // counts). A week still being played is never in them (Scores and Lineup show that week).
  // -> { state: "loading" | "error" | "none", week } or { state: "ok", week, of(pid) -> { total, games, ppg } | { bad: true } | null (no score yet) }
  var SEASON_MEMO = null;
  function seasonTable(S) {
    if (!S || !S.model || !S.intel) return { state: "loading", week: null };
    if (!S.model.week) return { state: "error", week: null };
    var C = seasonCutoff(S);
    if (C.state !== "ok") return { state: C.state === "loading" || C.state === "none" ? C.state : "error", week: null };
    var N = C.week, maps = [], waiting = false;
    if (!(N >= 1)) return { state: "none", week: null };
    for (var w = 1; w <= N; w++) {
      var r = scoresOf(S)[w];
      if (r && r.state === "error") return { state: "error", week: N };
      if (!r || r.state !== "ok" || staleScores(S, w)) waiting = true; else maps.push(r.data.scores);
    }
    if (waiting) return { state: "loading", week: N };
    var m = SEASON_MEMO;
    if (!m || m.maps.length !== N || maps.some(function (x, i) { return x !== m.maps[i]; })) {
      var wm = {}; maps.forEach(function (x, i) { wm[i + 1] = x; });
      m = SEASON_MEMO = { maps: maps, sf: K.seasonFrom(wm, N, function () { return "x"; }) };
    }
    var sf = m.sf;
    return { state: "ok", week: N, of: function (pid) {
      var id = String(pid), t = sf.totals[id];
      if (sf.invalid[id]) return { bad: true };
      return t ? { total: t.total / 100, games: t.n, ppg: t.total / 100 / t.n } : null;
    } };
  }

  // everything clubhist needs, from the state, cut at W*. null while the matchup read (latest final week, team history) is not in.
  function perfInput(S, ids) {
    var cur = S.model.week, mu = S.intel && S.intel.mu && S.intel.mu[cur];
    if (!mu || mu.state !== "ok") return { read: mu ? mu.state : "loading" };
    var d = mu.data, clubs = {}, byePlayers = [];
    S.model.teams.forEach(function (t) { t.players.forEach(function (p) { byePlayers.push({ club: p.nflTeam, bye: p.bye }); }); });
    // Market R14: a free agent's profile (on no roster) takes his NFL club from MFL's player list
    var plr = S.intel && S.intel.players && S.intel.players.state === "ok" && S.intel.players.data ? S.intel.players.data.byId : null;
    ids.forEach(function (id) { var p = S.model.byId[id], e = !p && plr ? plr[id] : null; clubs[id] = p ? p.nflTeam : e ? String(e.club || "") : ""; });
    // PR B: the last week in which EVERY game is final, judged per game (lib/complete.js); the Worker's latestFinalWeek is never used.
    var C0 = completion(S);
    if (C0.state !== "ok") return { read: "completion", completion: C0, mu: d };
    // R6: W* = that week, held back to the history's week when the history is one week behind (clubhist.seasonCutoff). Every figure, both ranks and the
    // eligibility counts (n, S and U) run through W*; a newer final week is outside the settled summary.
    var SC = CH.seasonCutoff(C0.week, d.hist), Lall = C0.week, L = SC.week, scores = {}, weeks = [], loading = false, failed = false, allWeeks = true;
    for (var aw = 1; aw <= L; aw++) {
      weeks.push(aw);
      var ra = scoresOf(S)[aw];
      if (!ra || ra.state === "loading") { allWeeks = false; loading = true; } else if (ra.state !== "ok") { allWeeks = false; failed = true; } else if (staleScores(S, aw)) { allWeeks = false; loading = true; }
    }
    Object.keys(scoresOf(S)).forEach(function (w) { var r = scoresOf(S)[w]; if (r && r.state === "ok") scores[w] = r.data.scores; });
    var through = d.hist && typeof d.hist.teamHistoryThrough === "number" ? d.hist.teamHistoryThrough : null;
    // A week after W* that is over (it is before the lineup week, or W* was held back below an all-final week) is complete: its scores are outside the figures.
    var newerFinal = { complete: !!(L && cur && (L < cur || L < Lall)), clubs: {} };
    Object.keys(d.games || {}).forEach(function (c) { newerFinal.clubs[c] = d.games[c].status === "final"; });
    // Season totals are summed from the weekly reads Weeks 1..W* (MFL's own scores). If any of those weeks is missing or failed they are withheld together.
    var season = null;
    if (allWeeks) {
      season = {};
      var wm = {}; for (var sw = 1; sw <= L; sw++) wm[sw] = scoresOf(S)[sw].data.scores;
      var sf = K.seasonFrom(wm, L, function () { return "x"; });
      ids.forEach(function (id) { var tt = sf.totals[id]; if (tt && !sf.invalid[id]) season[id] = { total: tt.total / 100, games: tt.n }; });
    }
    var badMap = {};   // per player: how many recorded scores (Weeks 1..W*) are not readable (independent of the rank reads)
    if (allWeeks) for (var bw = 1; bw <= L; bw++) { var m1 = scoresOf(S)[bw].data.scores; ids.forEach(function (bid) { if (Object.prototype.hasOwnProperty.call(m1, bid) && typeof m1[bid] === "string") badMap[bid] = (badMap[bid] || 0) + 1; }); }
    return { read: "ok", bad: badMap, mu: d, weeks: weeks, loading: loading, failed: failed, completion: C0, cutoff: SC,
      input: { through: through, latestFinal: L, allFinal: Lall, hist: d.hist, clubs: clubs, byeOf: CH.clubByeMap(byePlayers), season: season, scores: scores, ids: ids, newerFinal: newerFinal } };
  }
  // PR B: the Worker's per-team game statuses for the lineup week, by club (upper case).
  function statusMap(d) { var m = {}; Object.keys(d.games || {}).forEach(function (c) { m[c.toUpperCase()] = d.games[c].status; }); return m; }
  // Scores of a week read BEFORE the schedule read that shows it final may have been read mid-game: they are not used for a "completed games" figure.
  function staleScores(S, w) {
    var s = scoresOf(S)[w], sc = S.intel && S.intel.sched && S.intel.sched[w];
    return !!(s && s.state === "ok" && sc && sc.state === "ok" && s.at != null && sc.at != null && s.at < sc.at);
  }
  // The clubs a week's schedule must account for (every one plays or is on its bye) and their byes. MFL's own list (nflByeWeeks: all 32 clubs, the whole season) when it
  // has been read; only if that read failed, the clubs and byes of the league's rostered players (weaker: a club nobody has rostered is not checked), and then the
  // verification below says it could not be confirmed.
  function coverFor(S, w) {
    var cal = S.intel && S.intel.cal;
    if (cal && cal.state === "ok") return { clubs: cal.data.clubs, byeOf: cal.data.byeOf, week: w, authoritative: true };
    var clubs = {}, byePlayers = [];
    S.model.teams.forEach(function (t) { t.players.forEach(function (p) { var c = String(p.nflTeam || "").trim().toUpperCase(); if (c && c !== "FA") clubs[c] = true; byePlayers.push({ club: p.nflTeam, bye: p.bye }); }); });
    var list = Object.keys(clubs);
    return list.length ? { clubs: list, byeOf: CH.clubByeMap(byePlayers), week: w, authoritative: false } : null;
  }
  // Is every week from 1 to N-1 complete by the schedule (week N is the cutoff's own check)? "ok" | "checking" | "unverified" (the calendar was not read) | "problems".
  function verification(S, N) {
    var cal = S.intel && S.intel.cal;
    if (cal && cal.state === "loading") return { state: "checking" };
    if (!cal || cal.state !== "ok") return { state: "unverified" };
    var problems = X.verifyWeeks(cal.data, N - 1);
    return problems.length ? { state: "problems", problems: problems } : { state: "ok" };
  }
  function verifyNote(vr, N) {
    if (vr.state === "ok" || vr.state === "checking") return "";
    var lines = [];
    if (vr.state === "unverified") lines.push("Couldn’t confirm which weeks are complete. " + '<button class="link" data-act="retryperf">Try again</button>');
    else {
      vr.problems.slice(0, 3).forEach(function (p) {
        lines.push(p.state === "not_final" ? "Week " + p.week + " isn’t final yet (" + esc(p.clubs[0]) + " and " + esc(p.clubs[1]) + "). Figures may change."
          : p.state === "unavailable" ? "Week " + p.week + " isn’t confirmed complete."
          : "Week " + p.week + " isn’t confirmed complete.");
      });
      if (vr.problems.length > 3) lines.push(plural(vr.problems.length - 3, "more week is", "more weeks are") + " not confirmed complete.");
    }
    return '<div class="ex wn">' + lines.join('</div><div class="ex wn">') + "</div>";
  }
  // The last all-final week: { state: "loading" | "error" | "none" | "unavailable" | "conflict" | "ok", week }. Needs the Worker's lastCompleteWeek and the schedule of that week
  // (and the one before it if that week is not complete by the schedule).
  function completion(S) {
    var cur = S.model.week, mu = S.intel && S.intel.mu && S.intel.mu[cur];
    if (!mu || mu.state === "loading") return { state: "loading" };
    if (mu.state !== "ok") return { state: "error" };
    var d = mu.data, lc = d.lastComplete;
    if (lc == null) return { state: "unavailable" };
    if (!(lc >= 1)) return { state: "none" };
    var cal0 = S.intel && S.intel.cal; if (cal0 && cal0.state === "loading") return { state: "loading" };   // the authoritative club list and byes decide coverage: wait for them
    var sch = {}, sched = (S.intel && S.intel.sched) || {};
    [lc, lc - 1].forEach(function (x) {
      if (x < 1) return;
      var rec = sched[x];
      if (rec && rec.state === "ok") sch[x] = rec.data.games; else if (rec && rec.state === "error") sch[x] = null;
    });
    var r = X.cutoffWeek(lc, sch, statusMap(d), cur, coverFor(S, cur));
    if (r.state === "ok") return { state: "ok", week: r.week };
    if (r.state === "unavailable") return sch[r.need] === null ? { state: "error" } : { state: "loading", need: r.need };   // `need`: the schedule that must still be read
    return { state: r.state, why: r.why || null, week: r.week || null };
  }

  // ---- PR B: league-wide ranks. Season totals come from the weekly reads Weeks 1..W*; positions from the players read; per-game eligibility from the team-history
  // evaluation of EVERY scorer (so each competitor's eligibility is settled, or counted as unsettled, by the same rule). Memoized on the reads' identity.
  var RANK_MEMO = null;
  var RANK_GROUPS = { QB: 1, RB: 1, WR: 1, TE: 1, PK: 1, PN: 1, DL: 1, LB: 1, DB: 1 };
  function posLabel(g) { return g === "PK" ? "K" : g === "PN" ? "P" : g; }
  function rankData(S, ctx) {
    var pl = S.intel && S.intel.players;
    if (!pl || pl.state === "loading") return { state: "loading" };
    if (pl.state !== "ok") return { state: "error" };
    if (ctx.failed) return { state: "weeks" };
    if (ctx.loading || !ctx.input.season) return { state: "loading" };
    // R6: robust to a caller that passes the all-final week with a history one week behind (the confirmed defect): the week every count uses is re-derived
    // here, so the scored games n, the supported games S and the bound U always share ONE base (W*). Idempotent for perfInput's own input.
    var L0 = ctx.input.latestFinal, SC = CH.seasonCutoff(L0, ctx.input.hist), L = SC.week != null ? SC.week : L0, nScores = "";
    for (var sw0 = 1; sw0 <= L; sw0++) { var r0 = scoresOf(S)[sw0]; if (!r0 || r0.state !== "ok") return { state: "loading" }; nScores += (r0.at != null ? r0.at : "-") + ","; }   // the memo key includes when each week was read
    if (RANK_MEMO && RANK_MEMO.d === ctx.mu && RANK_MEMO.pl === pl.data && RANK_MEMO.L === L && RANK_MEMO.n === nScores) return RANK_MEMO.v;
    var wm = {}, w, byId = pl.data.byId;
    for (w = 1; w <= L; w++) wm[w] = scoresOf(S)[w].data.scores;
    // A position is used only when it is reliable: the players read names a rank group AND, for a rostered player, the roster says the same group. If the two
    // disagree (or the players read does not have him), he is unplaced: he could be in any group, so he widens every group's ranks and gets no rank himself.
    function groupOf(id) {
      var p = byId[id]; if (!p) return "";
      var g = F.posGroup(p.pos); if (!RANK_GROUPS[g]) return "";
      var mp = S.model && S.model.byId && S.model.byId[id];
      if (mp && mp.pos && F.posGroup(mp.pos) !== g) return "";
      return posLabel(g);
    }
    var sf = K.seasonFrom(wm, L, groupOf), ids = Object.keys(sf.totals), clubs = {}, season = {};
    ids.forEach(function (id) { clubs[id] = byId[id] ? byId[id].club : ""; if (!sf.invalid[id]) season[id] = { total: sf.totals[id].total / 100, games: sf.totals[id].n }; });
    var inp = {}, k; for (k in ctx.input) if (Object.prototype.hasOwnProperty.call(ctx.input, k)) inp[k] = ctx.input[k];
    inp.ids = ids; inp.clubs = clubs; inp.season = season; inp.scores = wm; inp.latestFinal = L;
    if (L < L0) inp.newerFinal = { complete: true, clubs: {} };   // the weeks after W* are all-final weeks
    // R11 (Keith, revised closeout 2026-11-23): missing or lagging team history never blanks every PPG rank. Three modes, by what the history covers:
    //   full  (history through W*): per-game eligibility from the history, as before;
    //   lag   (history through T < W*): a player the history shows with NO club change ("nochange") is judged on his current club's schedule through W*
    //         (provisional); a player with a known change (or a missing or conflicting record) is unresolved ON HIS OWN, since his known clubs are never replaced
    //         by the current one, and the history is evaluated through T only;
    //   none  (no history at all): every player is judged on his current club's schedule through W* (provisional).
    // A fallback player whose evidence contradicts the schedule (a score in his current club's bye week, more scores than his club has played, no current club,
    // no known bye) is unresolved on his own too. Points, PPG and every other rank stay visible for every player.
    var hmode = SC.reason === "complete" ? "full" : SC.reason === "history_behind" ? "lag" : "none", hT = hmode === "lag" ? SC.historyThrough : L;
    if (hmode === "lag") {
      var sfT = K.seasonFrom(wm, hT, groupOf), seasonT = {};
      Object.keys(sfT.totals).forEach(function (id) { if (!sfT.invalid[id]) seasonT[id] = { total: sfT.totals[id].total / 100, games: sfT.totals[id].n }; });
      inp.season = seasonT; inp.latestFinal = hT; inp.newerFinal = { complete: true, clubs: {} };
    }
    var ev = CH.evaluate(inp), byeOf = ctx.input.byeOf, entries = [], elig = {};
    var cal = S.intel && S.intel.cal, byeAll = cal && cal.state === "ok" && cal.data && cal.data.byeOf ? cal.data.byeOf : byeOf;
    var fb = { mode: hmode, through: hmode === "full" ? L : hmode === "lag" ? hT : null, scorers: 0, fallback: 0, proven: 0, unresolved: 0, reasons: {} };
    function unresolved(key, why) { fb.unresolved++; fb.reasons[key] = (fb.reasons[key] || 0) + 1; return { status: "unsettled", need: null, why: why, local: key }; }
    function fallbackElig(id, n) {   // his CURRENT club's calendar through W*: every week is a game except his bye
      var cur = String(clubs[id] || "").trim().toUpperCase();
      if (!cur || cur === "FA") return unresolved("no_club", "No current NFL club on file");
      var b = Object.prototype.hasOwnProperty.call(byeAll || {}, cur) ? byeAll[cur] : null;
      if (!(typeof b === "number" && b >= 1 && b <= 18)) return unresolved("no_bye", "His club’s bye week is not known");
      // A record that contradicts his current club's calendar (a score in its bye week, or more scores than it has played) means his club changed, so that calendar
      // cannot count his games. No club can have played more than L games through W*, so n >= ceil(L/2) is enough under ANY schedule ("enough under the largest
      // possible count is enough under every smaller one", the rule lib/ranks.js eligibility() applies to uncertain counts): he is placed, exactly, and is still
      // provisional. Below ceil(L/2) the contradiction stays unresolved on his own.
      var proven = n >= Math.ceil(L / 2);
      function provenElig() { fb.fallback++; fb.proven++; var pe = K.eligibility(n, L, L, "ok"); pe.provisional = true; pe.proven = true; return pe; }
      if (b <= L && wm[b] && Object.prototype.hasOwnProperty.call(wm[b], id) && K.toCents(wm[b][id]) != null) return proven ? provenElig() : unresolved("bye_score", "A score is recorded in his current club’s bye week, so his club may have changed");
      var games = L - (b <= L ? 1 : 0);
      if (n > games) return proven ? provenElig() : unresolved("more_scores", "More scored games than his current club has played");
      fb.fallback++;
      var fe = K.eligibility(n, games, games, "ok"); fe.provisional = true; return fe;
    }
    ids.forEach(function (id) {
      var g = groupOf(id), n = sf.totals[id].n, row = ev.rows[id], e;
      fb.scorers++;
      if (!row || sf.invalid[id]) e = K.eligibility(n, null, null, "missing");
      else if (hmode === "none" || (hmode === "lag" && (row.cls === "nochange" || row.cls === "none"))) e = fallbackElig(id, n);
      else if (row.elig.hist !== "ok") e = hmode === "lag" ? unresolved("lag_" + row.elig.hist, row.elig.hist === "conflict" ? "Team history conflict" : "Team history incomplete") : K.eligibility(n, null, null, row.elig.hist);
      else if (hmode === "lag") e = unresolved("lag_changed", "His club changed this season and team history runs only through Week " + hT);
      else {
        var Sg = row.elig.games, cur = String(clubs[id] || "").trim().toUpperCase(), U = Sg;
        row.elig.unknownWeeks.forEach(function (u) {   // an unknown week is a possible game unless EVERY club he could have been with (the history's candidates and his current club) had its bye
          var cs = u.clubs.slice(); if (cur) cs.push(cur);
          var possible = !cs.length || cs.some(function (c) { var b = byeOf[c]; return !(typeof b === "number" && b === u.week); });
          if (possible) U++;
        });
        e = K.eligibility(n, Sg, U, "ok");
      }
      elig[id] = e;
      // R11: a player left unresolved by the fallback (e.local) is handled on his own: no rank for him, and he neither takes a place from anyone nor widens
      // anyone else's rank into a range ("Unresolved cases do not contaminate otherwise supported players"). Status "local" matches no branch in K.perGameRank.
      if (g) entries.push({ id: id, group: g, total: sf.totals[id].total, n: n, status: e.local ? "local" : e.status, usable: !sf.invalid[id] });
    });
    var seasonEntries = sf.entries.map(function (x) { return { id: x.id, group: x.group, value: x.value }; });
    // competitors who cannot be placed (no position group, not in the players read) or whose scores are not all readable: they widen the per-game bounds too
    var unplacedGame = sf.unplaced.map(function (u) { var tt = sf.totals[u.id]; return { id: u.id, group: u.group || "", total: tt ? tt.total : 0, n: tt ? tt.n : 0, usable: u.value != null }; });
    var bad = {}; // scores that are recorded but not readable numbers, per player
    for (w = 1; w <= L; w++) { var m0 = wm[w]; for (var bid in m0) if (Object.prototype.hasOwnProperty.call(m0, bid) && K.toCents(m0[bid]) == null) bad[bid] = (bad[bid] || 0) + 1; }
    // The weekly position rank (for the game log): the player's rank among every scorer in his position group that week, from the same weekly read. Shown only
    // when EXACT. "" when the player has no reliable position group, no readable score that week, or the rank is not exact. Weeks 1..W* only.
    var weekly = {};
    function weekRank(week, id) {
      if (!(week >= 1 && week <= L)) return "";
      var m = weekly[week] || (weekly[week] = K.weekFrom(wm[week] || {}, groupOf)), r = K.totalRank(m.entries, id, m.unplaced);
      return r && r.exact ? r.group + r.best : "";   // R7 (decision 3): "WR3", exact only; no pool count
    }
    var v = { state: "ok", cutoff: L, sf: sf, ev: ev, entries: entries, elig: elig, seasonEntries: seasonEntries, groupOf: groupOf, unplacedGame: unplacedGame, bad: bad, weekRank: weekRank, fb: fb };
    RANK_MEMO = { d: ctx.mu, pl: pl.data, L: L, n: nScores, v: v };
    return v;
  }
  // R7 (decision 4): the Breakdown's rank line reads like the card ("WR1", "WR63–66"); the group size appears only in the expanded reasoning of a RANGE
  // (why it is a range, and how large the group could be). [label, rank text, reasoning or ""].
  function rng(a, b) { return a === b ? String(a) : a + "–" + b; }
  function rankLine(label, r, kind) {
    var c = K.compactRank(r);
    if (r.exact) return [label, c, ""];
    var k = r.worst - r.best;
    var who = "can’t be placed yet";
    return [label, c, "A range: " + plural(k, "player", "players") + " who could rank ahead of him " + who + ". " + r.group + " group: " + rng(r.poolLo, r.poolHi) + " players."];
  }
  // Season points, per scored game, scored games and both ranks for one player. Never a figure from a partial set.
  // seasonRank / gameRank: the compact card text ("QB2", "QB2–4", "—"); seasonRankLong / gameRankLong: with the pool ("QB 3 of 73"), kept for analysis
  // scripts only (no screen shows a pool count). detail: the Breakdown's rank lines (rankLine above).
  // `histOff`: team history is not available for the whole screen, so the per-game rank is "—" for everyone and that one fact is said once at the top.
  function statFigures(S, id, RD, histOff) {
    var o = { total: null, ppg: null, n: null, bad: 0, noPos: false, seasonRank: DASH, gameRank: DASH, seasonRankLong: "", gameRankLong: "", gameWhy: "", detail: [], range: false };
    if (!RD || RD.state !== "ok") return o;
    var t = RD.sf.totals[id];
    o.bad = (RD.bad && RD.bad[id]) || 0;
    o.noPos = !RD.groupOf(id);
    if (!t || RD.sf.invalid[id]) return o;
    o.total = t.total / 100; o.n = t.n; o.ppg = t.total / 100 / t.n;
    var sr = K.totalRank(RD.seasonEntries, id, RD.sf.unplaced);
    if (sr) { o.seasonRank = K.compactRank(sr); o.seasonRankLong = K.rankText(sr); o.detail.push(rankLine("Tot. Pts. rank", sr, "tot")); if (!sr.exact) o.range = true; }
    var pg = K.perGameRank(RD.entries, id, RD.unplacedGame), e = RD.elig[id];
    if (pg) {
      o.gameRank = K.compactRank(pg); o.gameRankLong = K.rankText(pg); o.detail.push(rankLine("PPG rank", pg, "ppg")); if (!pg.exact) o.range = true;
      if (e && e.provisional) o.detail.push(["PPG rank basis", "Provisional", e.proven ? "His scored games qualify under any team schedule." : "Based on his current team’s games."]);   // inside the opened Breakdown only; said once in Help
    }
    else if (e) {
      var why = histOff && /^Team history/.test(e.why || "") ? "" : e.why;   // a reason about this player goes to his Breakdown; "no team history" is said once, at the top
      o.gameWhy = why; if (why) o.detail.push(["PPG rank", DASH, "Not shown: " + why + "."]);
    }
    return o;
  }
  // The weeks to read for a strip ending at L (kept for callers): L-3..L, and from the history week when it is behind.
  function throughOf(d) { var h = d && d.hist; return h && typeof h.teamHistoryThrough === "number" && h.teamHistoryThrough >= 1 ? h.teamHistoryThrough : null; }
  function weeksFor(L, through) {
    var from = L - 3; if (through != null && through <= L) from = Math.min(from, through - 3);
    var w = []; for (var i = Math.max(1, from); i <= L; i++) w.push(i); return w;
  }

  function scoresOf(S) { return (S.intel && S.intel.scores) || {}; }

  // ---- the hard gates (sections 11 and 12) ----
  // Model figures (R31, #1283). The ONLY source is the xfpData global (shared/xfp_season.pure.js), the derived copy of the weekly xFP files that only the TEST page loads (build.mjs
  // TEST_EDITS; DECISIONS.md: the Preview and the Beta stay "Not Available" until Keith's go). Without it, both slots are the literal "Not Available"
  // in every view, summary and export, exactly as before; nothing else (state, player field, route) is ever read for them.
  // With it, for an offensive player (QB, RB, WR, TE: the only positions the model covers):
  //   X           = the earlier of the screen's week W* and the copy's last week (said once at the top when the copy is behind W*);
  //   the games   = his MFL scored games in Weeks 1..X that ALSO have an xFP pair (Codex #1562 MAT-1: a missing pair is missing data, never a 0;
  //                 it can be absent because the player wasn't matched, so that game leaves BOTH sides);
  //   the pair    = [expected, actual] from the SAME scoring pieces (catches, yards, TDs, first downs, two-pointers, interceptions), no yardage bonus
  //                 on either side (Keith 2026-12-01, option A on #1562). Sacks, fumbles and bonuses are in neither, so Over Exp. is NOT PPG - xFP PPG;
  //   xFP PPG     = his expected over those games / their count;
  //   Over Exp.   = (his actual - his expected) over those games / their count.
  // No scored game, no game with an xFP row, a score that didn't load or isn't a number: "—" (never 0, never a guess). Kickers, punters and
  // defenders have no model: their cards carry no xFP line (Help says so once).
  // Sums are in hundredths so the totals are exact.
  var XFP_POS = { QB: 1, RB: 1, WR: 1, TE: 1 };
  function fin(v) { return typeof v === "number" && isFinite(v); }
  function xfpData() { var d = XD ? XD() : null; return d && typeof d === "object" && d.byId && typeof d.byId === "object" && typeof d.through === "number" && d.through >= 1 ? d : null; }
  function modelSlots(S, p, ctx) {
    var d = xfpData();
    if (!d) return { state: "off", ppg: null, overExpectations: null, text: NOT_AVAILABLE };
    if (!p || !XFP_POS[p.pos]) return { state: "nopos", ppg: null, overExpectations: null, text: "" };
    var L = ctx && ctx.input ? ctx.input.latestFinal : null, X0 = L ? Math.min(L, d.through) : null;
    var none = function (why) { return { state: "none", ppg: null, overExpectations: null, text: DASH, overText: DASH, why: why, through: X0 }; };
    if (!L) return none("no_week");
    if (S && S.model && Number(S.model.season) !== Number(d.season)) return none("other_season");
    if (!ctx.input.season) return none("scores");   // every weekly read 1..W* must be in (the card's own rule)
    var row = Object.prototype.hasOwnProperty.call(d.byId, p.id) ? d.byId[p.id] : null, act = 0, n = 0, xs = 0, k = 0;
    for (var w = 1; w <= X0; w++) {
      var m = ctx.input.scores[w];
      if (!m) return none("scores");
      if (!Object.prototype.hasOwnProperty.call(m, p.id)) continue;   // not a scored game
      var v = m[p.id]; if (typeof v !== "number" || !isFinite(v)) return none("bad_score");
      n += 1;
      var pr = row && Array.isArray(row) ? row[w - 1] : null;
      if (!Array.isArray(pr) || !fin(pr[0]) || !fin(pr[1])) continue;   // no pair: this game leaves both sides
      xs += Math.round(pr[0] * 100); act += Math.round(pr[1] * 100); k += 1;
    }
    if (!n) return none("no_games");
    if (!k) return none("no_usage");
    var ppg = xs / 100 / k, over = (act - xs) / 100 / k;
    return { state: "ok", ppg: ppg, overExpectations: over, text: f1(ppg), overText: signed(over), through: X0, n: k, scored: n, lag: X0 < L };
  }
  // The one line at the top when the copy stops before W* ("" otherwise, and always "" without the copy).
  function xfpThroughNote(W) { var d = xfpData(); return d && W && d.through < W ? "xFP through Week " + d.through + "." : ""; }
  // R7 (decision 5): the secondary projection, labeled with the lineup week ("Week 11 Proj. 14.2"). Source: the stored-projection read (#1515,
  // GET /api/player-projections, loaded by D.projections(season, week, ids) in lib/data.js) kept by the page as
  //   S.intel.proj[week] = { state: "ok" | "loading" | "error" | "absent", data: { ok, season, week, provider, projections: { id: {...} | null } }, at }
  // The value is chosen ONLY by X.pregameProjection: the latest capture strictly before HIS game's kickoff (frozen at kickoff); a capture at or after
  // kickoff, no kickoff, a bye, an answer for another season or week, a failed or missing read, or no row: "Not Available" (never 0, never a guess).
  // Both stored captures are offered to the rule: the latest (captured_at) and the first (first_captured_at with first_projected), so a player whose
  // latest capture landed after kickoff (the pre-2026-10-27 writer) still gets his last pregame value if the first one was before kickoff.
  // The kickoff is his CURRENT club's game in the lineup week, from the whole-season schedule the page already reads (S.intel.cal.data.days).
  var PROJ_WHY = { no_read: "No projection yet", loading: "Loading", failed: "Projection didn’t load", absent: "No projection",
    other_week: "No projection", no_row: "No projection for him", no_kickoff: "Kickoff time unknown",
    bye: "Bye week", after_kickoff: "No projection before kickoff", no_capture: "No projection" };
  function kickoffOf(S, week, club) {
    var cal = S.intel && S.intel.cal, days = cal && cal.state === "ok" && cal.data ? cal.data.days : null, list = days && Array.isArray(days[week]) ? days[week] : null;
    var c = String(club || "").trim().toUpperCase(), hit = [], byeOf = cal && cal.state === "ok" && cal.data ? cal.data.byeOf : null;
    if (!c || c === "FA") return { ko: null, why: "no_kickoff" };
    if (!list) {   // R11: the Lineup view does not read the whole-season calendar; his club's game in the lineup week, from the matchups read it already has (Unix seconds)
      var mu = S.intel && S.intel.mu && S.intel.mu[week], g = mu && mu.state === "ok" && mu.data && mu.data.games ? mu.data.games[c] : null, k0 = g ? Number(g.kickoff) : NaN;
      return isFinite(k0) && k0 > 0 ? { ko: k0, why: "" } : { ko: null, why: "no_kickoff" };
    }
    list.forEach(function (m) { var t = m && Array.isArray(m.teams) ? m.teams : []; if (t.length === 2 && (String(t[0].id || "").toUpperCase() === c || String(t[1].id || "").toUpperCase() === c)) hit.push(m); });
    if (hit.length === 1) { var ko = Number(hit[0].kickoff); return isFinite(ko) && ko > 0 ? { ko: ko, why: "" } : { ko: null, why: "no_kickoff" }; }
    if (!hit.length && byeOf && byeOf[c] === week) return { ko: null, why: "bye" };
    return { ko: null, why: "no_kickoff" };   // not listed, or listed twice: not trusted
  }
  // `week`: a later week being set on Team › Lineup; without it, the current week
  function projectionSlot(S, p, week) {
    var wk = week || (S.model && S.model.week), season = S.model && Number(S.model.season), label = (wk ? "Week " + wk + " " : "") + "Proj.";
    var none = function (why) { return { label: label, value: null, text: NOT_AVAILABLE, why: why, provider: null, capturedAt: null, kickoff: null }; };
    var rec = S.intel && S.intel.proj && wk ? S.intel.proj[wk] : null;
    if (!rec) return none("no_read");
    if (rec.state === "loading") return none("loading");
    if (rec.state === "absent") return none("absent");
    if (rec.state !== "ok" || !rec.data || rec.data.ok !== true || !rec.data.projections || typeof rec.data.projections !== "object") return none("failed");
    if (Number(rec.data.week) !== Number(wk) || (season && Number(rec.data.season) !== season)) return none("other_week");
    var k = kickoffOf(S, wk, p.nflTeam);
    if (k.why === "bye") return none("bye");   // a bye explains the missing row; said before "no row"
    var row = Object.prototype.hasOwnProperty.call(rec.data.projections, p.id) ? rec.data.projections[p.id] : null;
    if (!row || typeof row !== "object") return none("no_row");
    // F6 (Keith 2026-11-26, "a"): the Test target's live MFL projection is shown as MFL gives it, all week (no pregame cut-off, no blanking)
    if (rec.data.live === true) { var lv = row.projected_score; return typeof lv === "number" && isFinite(lv) ? { label: label, value: lv, text: f1(lv), why: "", provider: "MFL", capturedAt: row.captured_at, kickoff: k.ko == null ? null : k.ko * 1000 } : none("no_row"); }
    if (k.ko == null) return none(k.why);
    var pick = X.pregameProjection([{ projected_score: row.projected_score, captured_at: row.captured_at }, { projected_score: row.first_projected, captured_at: row.first_captured_at }], k.ko);
    if (pick.state !== "ok") return none(pick.why);
    return { label: label, value: pick.value, text: f1(pick.value), why: "", provider: "MFL", capturedAt: pick.capturedAt, kickoff: k.ko * 1000 };
  }
  // What the page must ask for (for app.js: D.projections(season, week, ids)): the lineup week and this team's player ids. null before the roster read.
  function projectionRequest(S) {
    var t = S.model && teamOf(S);
    if (!t || !S.model.week) return null;
    return { season: Number(S.model.season), week: S.model.week, ids: t.players.map(function (p) { return String(p.id); }) };
  }
  // R8: the Breakdown no longer repeats the projection. The card shows only "Week 11 Proj. 4.6"; the capture time and kickoff stay in the slot
  // (capturedAt, kickoff: the pregame rule's evidence) and a Not Available slot keeps its reason code (why); the provider is named in Help.
  // projectionReason: the plain reason for a Not Available slot ("" otherwise), for tests and any later Details line.
  function projectionReason(g) { return g && g.value == null && PROJ_WHY[g.why] ? PROJ_WHY[g.why] : ""; }

  // One player's main-card figures (also what the Breakdown reads, so the two never disagree): { total, n, ppg, totRank, ppgRank, why, nbad, noPos, model, proj }.
  function figs(S, p, ctx) {
    var f = statFigures(S, p.id, ctx.rank, !!ctx.histOff), se = ctx.input.season && ctx.input.season[p.id];
    var total = f.total != null ? f.total : se ? se.total : null, n = f.n != null ? f.n : se ? se.games : null, ppg = f.ppg != null ? f.ppg : (se && se.games > 0 ? se.total / se.games : null);
    var loadingRanks = ctx.rank && ctx.rank.state === "loading", ranksOk = ctx.rank && ctx.rank.state === "ok";
    var tr = loadingRanks ? "…" : ranksOk ? f.seasonRank : DASH, gr = loadingRanks ? "…" : ranksOk ? f.gameRank : DASH;
    var nbad = (ctx.bad && ctx.bad[p.id]) || f.bad, why = f.gameWhy;
    if (nbad) { total = null; ppg = null; tr = DASH; gr = DASH; why = "A score didn’t load"; }
    else if (f.noPos && f.total != null) { tr = DASH; gr = DASH; why = "Position not confirmed"; }
    return { f: f, total: total, n: n, ppg: ppg, totRank: tr, ppgRank: gr, why: why, nbad: nbad, noPos: f.noPos, model: modelSlots(S, p, ctx) };
  }
  // perfInput plus the history evaluation and the ranks: what the player rows and the player card read (one cutoff, one set of figures).
  function perfCtx(S, ids) {
    var ctx = perfInput(S, ids);
    if (ctx.read !== "ok" || !ctx.input.latestFinal) return ctx;
    ctx.ev = CH.evaluate(ctx.input);
    ctx.histOff = false;   // R11: missing or lagging team history no longer blanks the PPG rank for everyone (rankData settles each player); each player's own reason is shown
    ctx.rank = rankData(S, ctx);
    return ctx;
  }

  // ============================== Starter scoring ==============================
  // One row per position, the viewed team's worst season rank first: points per start, ranked against every team, for the season (Weeks 1..W*)
  // and the last four completed weeks (W*-3..W*).
  //   - A start is a player MFL's weeklyResults marks "starter" for a franchise that week, counted under the PLAYER's position (DE, DT: DL;
  //     CB, S: DB), whatever slot he filled (his own or a Flex / SuperFlex). A team listed once per opponent in a week is counted once.
  //   - A start with no recorded score is still a start and adds no points, as in MFL's team total.
  //   - League average: the mean of the teams' per-start figures. Ties share a rank (compared exactly, never after rounding). A team with no
  //     start at a position has no rank there and is in neither that position's average nor its "of N".
  //   - Every week 1..W* must be in with every team: no figure is ever drawn from a partial set.
  var SS_LAST = 4;
  function pad4(v) { return ("0000" + String(v == null ? "" : v)).slice(-4); }
  function list(v) { return Array.isArray(v) ? v : v ? [v] : []; }
  // One week's weeklyResults -> { fid: { pid: { starter, cents (null: no recorded score), bad } } }, or null when it is not that week's answer.
  // A playoff week lists the teams without a game beside the matchups; both are read.
  function parseLineups(j, week) {
    var wr = j && j.weeklyResults;
    if (!wr || (wr.week != null && String(wr.week) !== String(week))) return null;
    var out = {}, same = true, found = [];
    list(wr.matchup).forEach(function (m) { found = found.concat(list(m && m.franchise)); });
    found.concat(list(wr.franchise)).forEach(function (f) {
      if (!f || f.id == null) return;
      var fid = pad4(f.id), players = {};
      list(f.player).forEach(function (p) {
        if (!p || p.id == null) return;
        var raw = p.score == null ? "" : String(p.score).trim(), cents = raw === "" ? null : K.toCents(p.score);
        players[String(p.id)] = { starter: p.status === "starter", cents: cents, bad: raw !== "" && cents == null };
      });
      if (!out[fid]) { out[fid] = players; return; }
      // the same team listed again (a double header): one lineup, counted once; two different ones are not trusted
      var a = out[fid], ids = Object.keys(players);
      if (ids.length !== Object.keys(a).length || ids.some(function (id) { return !a[id] || a[id].starter !== players[id].starter || a[id].cents !== players[id].cents; })) same = false;
    });
    return same && Object.keys(out).length ? out : null;
  }
  // Total team scoring is MFL's own score for the team that week (weeklyResults), the figure Standings adds up. Each week counts once: a
  // double or triple header lists a team more than once with the same score. -> { fid: cents }, or null when any listing lacks one or two differ.
  function parseTeamScores(j, week) {
    var wr = j && j.weeklyResults;
    if (!wr || (wr.week != null && String(wr.week) !== String(week))) return null;
    var out = {}, ok = true, found = [];
    list(wr.matchup).forEach(function (m) { found = found.concat(list(m && m.franchise)); });
    found.concat(list(wr.franchise)).forEach(function (f) {
      if (!f || f.id == null) return;
      var fid = pad4(f.id), cents = f.score == null || String(f.score).trim() === "" ? null : K.toCents(f.score);
      if (cents == null || (out[fid] != null && out[fid] !== cents)) ok = false; else out[fid] = cents;
    });
    return ok && Object.keys(out).length ? out : null;
  }
  // A week's lineups read before the schedule read that shows it final may have been read mid-game (as staleScores).
  function staleLineups(S, w) {
    var r = S.intel && S.intel.wk && S.intel.wk[w], sc = S.intel && S.intel.sched && S.intel.sched[w];
    return !!(r && r.state === "ok" && sc && sc.state === "ok" && r.at != null && sc.at != null && r.at < sc.at);
  }
  // -> { state: "ok", week: W*, from, lineups: { w: parsed }, scores: { w: parsed }, scoreShort: [weeks], groupOf } or { state: "loading" | "error" | "partial", week, bad: [weeks] }
  function starterWeeks(S, W) {
    var pl = S.intel && S.intel.players, lineups = {}, scores = {}, scoreShort = [], waiting = false, failed = false, short = [];
    for (var w = 1; w <= W; w++) {
      var rec = S.intel.wk && S.intel.wk[w];
      if (rec && rec.state === "error") { failed = true; continue; }
      if (!rec || rec.state !== "ok" || staleLineups(S, w)) { waiting = true; continue; }
      var parsed = parseLineups(rec.data, w);
      if (!parsed || S.model.teams.some(function (t) { return !parsed[t.id]; })) { short.push(w); continue; }
      lineups[w] = parsed;
      var team = parseTeamScores(rec.data, w);
      if (!team || S.model.teams.some(function (t) { return team[t.id] == null; })) scoreShort.push(w); else scores[w] = team;
    }
    if (pl && pl.state === "error") return { state: "error", week: W, players: true };
    if (failed) return { state: "error", week: W };
    if (short.length) return { state: "partial", week: W, bad: short };
    if (waiting || !pl || pl.state !== "ok") return { state: "loading", week: W };
    var byId = pl.data.byId;
    function known(g) { return GROUPS.some(function (x) { return x[0] === g; }); }
    function groupOf(id) {
      var e = byId[id], p = S.model.byId[id], g = e ? F.posGroup(e.pos) : "";
      if (!known(g) && p) g = p.pos;   // the players list has no position for him: the roster's
      return known(g) ? g : "";
    }
    return { state: "ok", week: W, from: Math.max(1, W - SS_LAST + 1), lineups: lineups, scores: scores, scoreShort: scoreShort, groupOf: groupOf };
  }
  // Every start in Weeks from..to -> { by: { group: { fid: { total (cents), n } } }, unplaced, bad }
  function startStats(data, from, to, fids) {
    var by = {}, unplaced = 0, bad = 0;
    for (var w = from; w <= to; w++) fids.forEach(function (fid) {
      var lineup = data.lineups[w][fid];
      Object.keys(lineup).forEach(function (pid) {
        var e = lineup[pid];
        if (!e.starter) return;
        var g = data.groupOf(pid);
        if (!g) { unplaced += 1; return; }
        if (e.bad) bad += 1;
        var a = by[g] || (by[g] = {}), t = a[fid] || (a[fid] = { total: 0, n: 0 });
        t.n += 1; t.total += e.cents || 0;
      });
    });
    return { by: by, unplaced: unplaced, bad: bad };
  }
  // One position, one team -> { n, of, per, avg, gap, rank, tied } (no rank, per or gap without a start). gap is between the two figures as
  // shown (one decimal), so the numbers on screen add up.
  function startRank(by, fid) {
    var a = by || {}, ids = Object.keys(a), me = a[fid] || null;
    var avg = ids.length ? ids.reduce(function (x, id) { return x + a[id].total / a[id].n; }, 0) / ids.length / 100 : null;
    if (!me) return { n: 0, of: ids.length, per: null, avg: avg, gap: null, rank: null, tied: false };
    var per = me.total / me.n / 100, higher = 0, equal = 0;
    ids.forEach(function (id) { var c = K.cmpPPG(a[id], me); if (c > 0) higher += 1; else if (c === 0) equal += 1; });
    return { n: me.n, of: ids.length, per: per, avg: avg, gap: CH.roundHalfUp1(per) - CH.roundHalfUp1(avg), rank: higher + 1, tied: equal > 1 };
  }
  // The screen's figures for one team: its positions in the league's lineup order, the order Roster lists them in (GROUPS is format.js POS_ORDER).
  function starterTable(S, data, fid) {
    var fids = S.model.teams.map(function (t) { return t.id; });
    var season = startStats(data, 1, data.week, fids), last = startStats(data, data.from, data.week, fids);
    var rows = GROUPS.map(function (g) { return { g: g[0], label: g[1], season: startRank(season.by[g[0]], fid), last: startRank(last.by[g[0]], fid) }; });
    return { rows: rows, unplaced: season.unplaced, bad: season.bad };
  }
  // Total team points in Weeks from..to -> { fid: { total (cents), n (weeks) } }, in the shape startRank ranks.
  function totalStats(data, from, to, fids) {
    var by = {};
    fids.forEach(function (fid) {
      var t = by[fid] = { total: 0, n: 0 };
      for (var w = from; w <= to; w++) { t.total += data.scores[w][fid]; t.n += 1; }
    });
    return by;
  }
  // Points a week as Standings works it out (cents per week, rounded to a cent, then shown to one decimal), so the two screens agree.
  function perWeek(t) { return Math.round(t.total / t.n) / 100; }
  // Every team for one position (points per start) or, with no group, for total team points (per week), best first; a team with no start
  // is listed last without a rank. Ranks, ties, "of N" and the average are startRank's, the same as the main report.
  function compareRows(S, data, group, from) {
    var fids = S.model.teams.map(function (t) { return t.id; });
    var by = group ? startStats(data, from, data.week, fids).by[group] || {} : totalStats(data, from, data.week, fids);
    var rows = S.model.teams.map(function (t) {
      var r = startRank(by, t.id), a = by[t.id];
      return { fid: t.id, name: t.name, rank: r.rank, tied: r.tied, n: r.n, per: !a ? null : group ? r.per : perWeek(a), total: a ? a.total / 100 : null };
    });
    rows.sort(function (x, y) { return (x.rank == null ? 1 : 0) - (y.rank == null ? 1 : 0) || (x.rank || 0) - (y.rank || 0) || String(x.name).localeCompare(String(y.name)); });
    return { rows: rows, avg: startRank(by, fids[0]).avg, of: Object.keys(by).length };
  }

  // Why a player who started for this team is no longer on it, from MFL's transactions: "traded" or "cut" only when the LATEST thing the record
  // shows between this team and him is that trade or that drop, and it is dated after the first kickoff of the last week MFL listed him here
  // (since, Unix seconds). Anything else (no record, a later pickup, two kinds at one moment, a commissioner load, no week to check against) is "".
  function leftReason(raw, fid, pid, since) {
    var rows = raw && raw.transactions ? list(raw.transactions.transaction) : [], events = [], undated = false;
    if (since == null) return "";
    function has(s) { return String(s || "").split(",").some(function (x) { return x.trim() === pid; }); }
    rows.forEach(function (t) {
      if (!t) return;
      var type = String(t.type || "").toUpperCase(), a = t.franchise == null ? "" : pad4(t.franchise), p = String(t.transaction || "").split("|"), kinds = [];
      if (type === "TRADE") {
        var b = t.franchise2 == null ? "" : pad4(t.franchise2);
        if (a === fid) { if (has(t.franchise1_gave_up)) kinds.push("traded"); if (has(t.franchise2_gave_up)) kinds.push("in"); }
        if (b === fid) { if (has(t.franchise2_gave_up)) kinds.push("traded"); if (has(t.franchise1_gave_up)) kinds.push("in"); }
      } else if (a === fid) {
        var added = null, dropped = null;
        if (type === "FREE_AGENT" || type === "LOAD_ROSTERS") { added = p[0]; dropped = p[1]; }
        else if (type === "BBID_WAIVER" || type === "WAIVER") { added = p[0]; dropped = p.length > 2 ? p[2] : p[1]; }
        else if (type === "AUCTION_WON") added = p[0];
        if (has(added)) kinds.push("in");
        if (has(dropped)) kinds.push(type === "LOAD_ROSTERS" ? "loaded" : "cut");
      }
      if (!kinds.length) return;
      var at = parseInt(t.timestamp, 10);
      if (!(at > 0)) { undated = true; return; }
      kinds.forEach(function (k) { events.push({ at: at, kind: k }); });
    });
    if (undated || !events.length) return "";
    var last = Math.max.apply(null, events.map(function (e) { return e.at; }));
    var kind = events.filter(function (e) { return e.at === last; }).map(function (e) { return e.kind; });
    if (!kind.every(function (k) { return k === kind[0]; })) return "";
    return (kind[0] === "traded" || kind[0] === "cut") && last > since ? kind[0] : "";
  }
  // the first kickoff of a week (Unix seconds), from the whole-season schedule the page already reads; null when it is not known
  function weekStart(cal, week) {
    var kos = (cal && cal.days && Array.isArray(cal.days[week]) ? cal.days[week] : []).map(function (m) { return Number(m && m.kickoff); }).filter(function (k) { return isFinite(k) && k > 0; });
    return kos.length ? Math.min.apply(null, kos) : null;
  }
  // The players behind one position: everyone at it on the team now (IR and Taxi included), and everyone who started there for this team in
  // Weeks 1..W* and has since left. Each carries his last four completed weeks:
  //   { week, kind: "score" | "bye" | "none" (no recorded score) | "off" (not on this team's active roster) | "wait" | "bad", score, starter }
  function startPlayers(S, team, group, data) {
    var W = data.week, ids = [], seen = {}, w;
    function add(pid) { if (!seen[pid] && data.groupOf(pid) === group) { seen[pid] = true; ids.push(pid); } }
    team.players.forEach(function (p) { add(p.id); });
    for (w = 1; w <= W; w++) Object.keys(data.lineups[w][team.id]).forEach(function (pid) { if (data.lineups[w][team.id][pid].starter) add(pid); });
    var ctx = perfCtx(S, ids), cal = S.intel.cal && S.intel.cal.state === "ok" ? S.intel.cal.data : null, byeOf = cal ? cal.byeOf : null, byeWeek = {};
    Object.keys(byeOf || {}).forEach(function (c) { byeWeek[byeOf[c]] = true; });
    var byId = S.intel.players.data.byId;
    var status = { active: 0, ir: 1, taxi: 2, left: 3 };
    var rows = ids.map(function (pid) {
      var mine = team.players.filter(function (p) { return p.id === pid; })[0] || null, known = mine || S.model.byId[pid] || null, listed = byId[pid] || null;
      var club = String(known ? known.nflTeam : listed ? listed.club : "").toUpperCase();
      var r = { id: pid, name: known ? known.name : listed ? F.flipName(listed.name) : "Player " + pid, status: mine ? mine.status : "left", why: "", listed: 0, starts: 0, lastListed: 0, lastStarts: 0, cells: [], needBox: false }, lastWeek = 0;
      // a bye is said only when his club that week is known: from team history, else from his own game rows (the player card's rule). His
      // current club alone is not enough: he may have changed clubs.
      var histBye = {}, boxRows = null, box = S.intel.box && S.intel.box[pid];
      if (ctx.read === "ok" && ctx.input.latestFinal >= 1) CH.logFor(ctx.input, pid, { fromWeek: data.from, toWeek: W }).forEach(function (e) { if (e.kind === "bye" && e.byeKnown) histBye[e.week] = true; });
      function byeState(week) {
        if (histBye[week]) return "bye";
        if (!byeWeek[week] || !BL) return "none";   // no club had a bye that week
        if (!box || box.state === "loading") { r.needBox = true; return "wait"; }
        if (box.state !== "ok") return "none";
        if (!boxRows) boxRows = BL.rows({ cutoff: W, lineupWeek: S.model.week, currentClub: club === "FA" ? "" : club, box: box.data, byeOf: byeOf, scores: {}, scoreState: {}, games: null });
        return boxRows[week - 1] && boxRows[week - 1].bye ? "bye" : "none";
      }
      for (var wk = 1; wk <= W; wk++) {
        var e = data.lineups[wk][team.id][pid] || null;
        if (e) { r.listed += 1; if (e.starter) r.starts += 1; lastWeek = wk; }
        if (wk < data.from) continue;
        if (e) { r.lastListed += 1; if (e.starter) r.lastStarts += 1; }
        r.cells.push(!e ? { week: wk, kind: "off", score: null, starter: false }
          : { week: wk, kind: e.bad ? "bad" : e.cents != null ? "score" : byeState(wk), score: e.cents != null ? e.cents / 100 : null, starter: e.starter });
      }
      // gone from the team: said why only from a good transactions read (while it is out, or if it failed, "No longer on roster")
      var moves = S.lgd && S.lgd.tx && S.lgd.tx.state === "ok" ? S.lgd.tx.data : null;
      if (r.status === "left" && moves && lastWeek) r.why = leftReason(moves, team.id, pid, weekStart(cal, lastWeek));
      // his season PPG and position rank: the player card's figures (all his scored games, whichever team he was on). R31: expected points are in
      // them only on a page that carries the xFP copy (the Test target), for QB, RB, WR and TE.
      var g = ctx.read === "ok" ? figs(S, { id: pid, pos: group }, ctx) : null;
      r.ppg = g ? g.ppg : null; r.rank = g ? g.ppgRank : "…"; r.model = g ? g.model : null;
      r.nbad = g ? g.nbad || 0 : 0;
      r.ppgText = r.nbad ? "?" : r.ppg != null ? f1(r.ppg) : !g || ctx.loading ? "…" : DASH;
      return r;
    });
    rows.sort(function (a, b) {
      return (status[a.status] - status[b.status]) || ((b.ppg == null ? -1e9 : b.ppg) - (a.ppg == null ? -1e9 : a.ppg)) || a.name.localeCompare(b.name);
    });
    return rows;
  }

  // ---- drawing ----
  var SS_NOTE = "Per start. Flex starters count by position.";
  function pts1(v) { return v == null || !isFinite(v) ? DASH : CH.roundHalfUp1(v).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
  // The team's overall rank, by total points: one tap opens every team.
  function ssTotal(S, data, team) {
    if (data.scoreShort.length) return '<div class="ex wn sstotno">MFL’s team scores for ' + weekSpan(data.scoreShort) + ' are incomplete, so total scoring isn’t shown. <button class="link" data-act="retryperf">Try again</button></div>';
    var C = compareRows(S, data, "", 1), me = C.rows.filter(function (r) { return r.fid === team.id; })[0];
    var rank = (me.tied ? "T-" : "") + ordinal(me.rank);
    return '<button class="sstot" data-act="sscmp" data-v="total" aria-haspopup="dialog" aria-label="' + esc("Total team scoring: " + (me.tied ? "tied " : "") + ordinal(me.rank) + " of " + C.of + ", " + pts1(me.per) + " points a week. Compare all " + S.model.teams.length + " teams") + '">' +
      '<span class="sstl">Total team scoring</span><span class="sstv"><b>' + rank + "</b> of " + C.of + " · <b>" + pts1(me.per) + '</b> a week</span><span class="ssgo" aria-hidden="true">▸</span></button>';
  }
  var SS_WORDS = { off: "not on the active roster", none: "no score recorded", bye: "bye", wait: "checking", bad: "score unreadable" };
  function ssCellText(c) { return c.kind === "score" ? f1(c.score) : c.kind === "bye" ? "Bye" : c.kind === "off" ? "NR" : c.kind === "wait" ? "…" : c.kind === "bad" ? "?" : DASH; }
  function ssCell(c) {
    return '<span class="sswk' + (c.starter ? " st" : "") + (c.kind === "score" ? "" : " nv") + '" data-w="' + c.week + '" data-k="' + c.kind + '"><i>W' + c.week + "</i><b>" + ssCellText(c) + "</b></span>";
  }
  function ssModel(mx) {
    if (!mx || mx.state === "off" || mx.state === "nopos") return "";
    var na = '<span aria-label="not available">' + DASH + "</span>";
    return '<span class="ssxfp"><span>xFP PPG <b>' + (mx.state === "ok" ? esc(mx.text) : na) + "</b></span><span>Over Expectations <b>" + (mx.state === "ok" ? esc(mx.overText) : na) + "</b></span></span>";
  }
  // starts of the weeks he was on the active roster, for the season and for the last four completed weeks
  function ssStarts(r) {
    if (!r.listed) return '<span class="ssst"><span>No active weeks</span></span>';
    return '<span class="ssst"><span>Season: ' + r.starts + " of " + r.listed + "</span><span>Last 4: " + (r.lastListed ? r.lastStarts + " of " + r.lastListed : "not active") + "</span></span>";
  }
  var SS_GONE = { traded: "Traded", cut: "Cut", "": "No longer on roster" };
  function ssPlayer(r) {
    var chipHtml = r.status === "ir" ? R.irBadge() : r.status === "taxi" ? chip("", "Taxi") : r.status !== "left" ? "" : r.why ? chip("", SS_GONE[r.why]) : '<span class="ssgone">' + SS_GONE[""] + "</span>";
    var starts = !r.listed ? "no active weeks" : "season: started " + r.starts + " of " + r.listed + " weeks on the roster, last four weeks: " + (r.lastListed ? r.lastStarts + " of " + r.lastListed : "not on the active roster");
    var bad = r.nbad ? plural(r.nbad, "score", "scores") + " didn’t load, so no PPG" : "";
    var said = [r.name + (r.status === "ir" ? ", injured reserve" : r.status === "taxi" ? ", taxi squad" : r.status === "left" ? ", " + SS_GONE[r.why].toLowerCase() : ""),
      "season PPG " + (r.ppg == null ? "not available" : f1(r.ppg)) + (r.rank !== DASH && r.rank !== "…" ? ", " + r.rank : ""), starts].concat(bad ? [bad] : [])
      .concat(r.cells.map(function (c) { return "Week " + c.week + " " + (c.kind === "score" ? f1(c.score) : SS_WORDS[c.kind]) + (c.starter ? ", started" : c.kind === "off" ? "" : ", did not start"); }))
      .concat(r.model && r.model.state === "ok" ? ["expected points per game " + r.model.text, "over expectations " + r.model.overText] : []);
    return '<button class="ssr" data-act="card" data-pid="' + esc(r.id) + '" data-tab="perf" data-x="1"' + (r.needBox ? ' data-bdpid="' + esc(r.id) + '"' : "") + ' aria-label="' + esc(said.join(". ") + ". Open his Stats") + '">' +
      '<span class="ssn"><span class="ssnm">' + esc(r.name) + "</span><small>" + ssStarts(r) + chipHtml + (bad ? '<span class="wn">' + bad + "</span>" : "") + "</small></span>" +
      '<span class="ssg"><b>' + r.ppgText + "</b><small>" + esc(r.rank) + "</small></span>" +
      '<span class="ssws">' + r.cells.map(ssCell).join("") + "</span>" + ssModel(r.model) + "</button>";
  }
  function ssRankWords(x) { return x.rank == null ? "no starts" : (x.tied ? "tied " : "") + ordinal(x.rank) + " of " + x.of + ", " + signed(x.gap).replace(MINUS, "minus ").replace("+", "plus ") + " per start against the league average, " + plural(x.n, "start", "starts"); }
  function ssGap(x) { return x.gap == null ? "" : '<em class="' + (CH.roundHalfUp1(x.gap) > 0 ? "ok" : CH.roundHalfUp1(x.gap) < 0 ? "wn" : "mu") + '">' + signed(x.gap) + "</em>"; }
  function ssRankCell(cls, x, mark) {
    if (x.rank == null) return '<span class="' + cls + '"><span class="ssrk"><b>' + DASH + '</b></span><em class="mu">no starts</em></span>';
    return '<span class="' + cls + '"><span class="ssrk">' + (mark || "") + "<b>" + (x.tied ? "T-" : "") + ordinal(x.rank) + "</b> <small>of " + x.of + "</small></span>" + ssGap(x) + "</span>";
  }
  function ssWindow(label, x, span) {
    return '<tr><th scope="row">' + label + "<small>Weeks " + span + '</small></th><td class="n">' + x.n + "</td><td><b>" + (x.per == null ? DASH : f1(x.per)) + "</b></td><td>" + (x.avg == null ? DASH : f1(x.avg)) + "</td></tr>";
  }
  function ssOpen(S, team, row, data) {
    var rows = startPlayers(S, team, row.g, data), W = data.week;
    var head = '<div class="sshead" aria-hidden="true"><span class="ssn">Player · starts</span><span class="ssg">PPG</span><span class="ssws">' + (rows[0] ? rows[0].cells.map(function (c) { return "<span>W" + c.week + "</span>"; }).join("") : "") + "</span></div>";
    return '<div class="ssx" id="ssx-' + row.g + '"><table class="sssum"><thead><tr><th scope="col">' + esc(row.label) + '</th><th scope="col">Starts</th><th scope="col">Per start</th><th scope="col">League avg</th></tr></thead><tbody>' +
      ssWindow("Season", row.season, rng(1, W)) + ssWindow("Last " + (W - data.from + 1), row.last, rng(data.from, W)) + "</tbody></table>" +
      '<button class="btn pri blk sscmpbtn" data-act="sscmp" data-v="' + row.g + '" aria-haspopup="dialog"><span>Compare ' + esc(row.label) + " across all " + S.model.teams.length + ' teams</span><span class="chev" aria-hidden="true">›</span></button>' +
      (rows.length ? head + rows.map(ssPlayer).join("") +
        '<div class="sskey"><span><span class="sswk st"><b>8.4</b></span> boxed: started for this team</span><span>Bye</span><span>0.0: scored zero</span><span>' + DASH + ": no score recorded</span><span>NR: not on the active roster</span><span>Starts are out of the weeks he was on the active roster</span></div>"
        : '<div class="ex">No ' + esc(row.label) + " on this team.</div>") + "</div>";
  }
  // One card: its heading says "Through Week N" (with any note about those weeks under it), then the position rows, each opening in place.
  function starterCard(S, team, W, notes, warn) {
    var data = starterWeeks(S, W), card = '<div class="card pfh ssc' + (warn ? " warnc" : "") + '"';
    var head = '<div class="sshd"><h2>Starter scoring</h2><b>Through Week ' + W + "</b></div>" + (notes ? '<div class="ssnotes">' + notes + "</div>" : "");
    if (data.state === "loading") return card + ' aria-busy="true">' + head + skeleton(6) + '<div class="mu ctr sm">Loading lineups…</div></div>';
    if (data.state === "error") return card + ">" + head + '<div class="ex wn">' + (data.players ? "Player positions didn’t load" : "Some weeks of lineups didn’t load") + ', so position figures aren’t shown. <button class="link" data-act="retryperf">Try again</button></div></div>';
    if (data.state === "partial") return card + ">" + head + '<div class="ex wn">MFL’s lineups for ' + weekSpan(data.bad) + ' are incomplete, so position figures aren’t shown. <button class="link" data-act="retryperf">Try again</button></div></div>';
    var T = starterTable(S, data, team.id);
    head += ssTotal(S, data, team);
    if (T.unplaced || T.bad) return card + ">" + head + '<div class="ex wn">' + (T.unplaced ? plural(T.unplaced, "start", "starts") + " couldn’t be placed by position" : plural(T.bad, "score", "scores") + " couldn’t be read") + ", so position figures aren’t shown.</div></div>";
    var open = (S.pf && S.pf.open) || {}, L = W - data.from + 1;
    var out = card + ">" + head + '<div class="ex ssnote">' + SS_NOTE + "</div>" +
      '<div class="sscols" aria-hidden="true"><span class="ssp">Pos</span><span class="sss">Season</span><span class="ssl">Wks ' + rng(data.from, W) + '</span><span class="ssgo"></span></div>';
    T.rows.forEach(function (row) {
      var x = row.season, y = row.last, isOpen = !!open[row.g];
      // which way the last weeks moved against the season: a shape and a word, never color alone
      var mark = x.rank == null || y.rank == null || x.rank === y.rank ? "" : '<span class="' + (y.rank < x.rank ? "ok" : "wn") + '" title="' + (y.rank < x.rank ? "better" : "worse") + ' than the season">' + (y.rank < x.rank ? "▲" : "▼") + "</span> ";
      out += '<button class="ssrow" data-act="sspos" data-v="' + row.g + '" aria-expanded="' + isOpen + '" aria-label="' + esc(row.label + ". Season: " + ssRankWords(x) + ". Last " + L + " weeks: " + ssRankWords(y)) + '">' +
        '<span class="ssp">' + pcx(row.g) + "</span>" +
        ssRankCell("sss", x) + ssRankCell("ssl", y, mark) + '<span class="ssgo" aria-hidden="true">' + (isOpen ? "▾" : "▸") + "</span></button>";
      if (isOpen) out += ssOpen(S, team, row, data);
    });
    return out + "</div>";
  }
  function performanceBody(S) {
    var t = teamOf(S), ctx = perfCtx(S, t.players.map(function (p) { return p.id; }));
    if (ctx.read === "loading") return '<div class="card rows" aria-busy="true">' + skeleton(6) + '</div><div class="mu ctr sm">Loading scores…</div>';
    if (ctx.read === "completion") {
      var cs0 = ctx.completion.state;
      if (cs0 === "loading") return '<div class="card rows" aria-busy="true">' + skeleton(6) + '</div><div class="mu ctr sm">Checking which games are final…</div>';
      if (cs0 === "none") return '<div class="card"><h2>Performance</h2><div class="ex">No week has been completed yet, so there are no scores to show.</div></div>';
      if (cs0 === "conflict" && ctx.completion.why) return '<div class="card"><h2>Performance</h2><div class="ex wn">The NFL schedule for Week ' + esc(ctx.completion.week) + ' is missing games, so season figures aren’t shown.</div></div>' + failCard("retryperf");
      return failCard("retryperf"); // no way to say which week is complete: nothing is drawn from the season, nothing is guessed
    }
    if (ctx.read !== "ok") return failCard("retryperf");
    if (!ctx.input.latestFinal) return '<div class="card"><h2>Performance</h2><div class="ex">No week has been completed yet, so there are no scores to show.</div></div>';
    // "Through Week N" once, in the card's heading, then only real issues (an unverified week, a failed read).
    var W = ctx.input.latestFinal, vr = verification(S, W);
    var warn = vr.state === "unverified" || vr.state === "problems" || ctx.failed;
    var xn = xfpThroughNote(W);   // R31: the xFP copy stops before W* (the weekly file is not in yet): said once, not on every row
    var notes = verifyNote(vr, W) + (xn ? '<div class="ex">' + esc(xn) + "</div>" : "") +
      (ctx.failed ? '<div class="ex wn">Some weeks of scores didn’t load. <button class="link" data-act="retryperf">Try again</button></div>' : ctx.loading ? '<div class="ex">Loading the latest weeks…</div>' : "");
    return starterCard(S, t, W, notes, warn);
  }

  // The league comparisons (Keith 2026-12-09), a sheet over the report so the open position stays where it was: one position by points per
  // start, or total team points by points a week. Season or the last four completed weeks. No table is drawn from a partial set.
  function compareSheet(S) {
    var c = (S.pf && S.pf.cmp) || {}, g = c.g || "", t = teamOf(S), all = S.model.teams.length;
    var label = g ? GROUPS.filter(function (x) { return x[0] === g; })[0][1] : "";
    var title = g ? label + " · all " + all + " teams" : "Total team scoring";
    var open = '<div class="layer"><div class="scrim" data-act="close"></div><div class="sheet sscmps" role="dialog" aria-modal="true" aria-label="' + esc(g ? title : title + ", all " + all + " teams") + '" tabindex="-1"><div class="grab"></div><div class="top"><h3>' + esc(title) + '</h3><button class="btn" data-act="close">Close</button></div>';
    var end = "</div></div>";
    var ctx = perfCtx(S, t.players.map(function (p) { return p.id; })), W = ctx.read === "ok" ? ctx.input.latestFinal : 0;
    var data = W ? starterWeeks(S, W) : { state: ctx.read === "loading" ? "loading" : "error" };
    if (data.state === "loading") return open + '<div class="mu ctr sm" aria-busy="true">Loading lineups…</div>' + end;
    var bad = data.state !== "ok" || (!g && data.scoreShort.length);
    if (!bad && g) { var T = startStats(data, 1, W, S.model.teams.map(function (x) { return x.id; })); bad = !!(T.unplaced || T.bad); }
    if (bad) return open + '<div class="ex wn">Not every week or team is in, so this table isn’t shown. <button class="link" data-act="retryperf">Try again</button></div>' + end;
    var last = c.win === "last", from = last ? data.from : 1, L = W - data.from + 1;
    var seg = '<div class="seg lgfull" role="group" aria-label="Weeks">' + [["season", "Season · Wks " + rng(1, W)], ["last", "Last " + L + " · Wks " + rng(data.from, W)]].map(function (o) {
      return '<button data-act="sswin" data-v="' + o[0] + '" aria-pressed="' + ((o[0] === "last") === last) + '">' + o[1] + "</button>"; }).join("") + "</div>";
    var C = compareRows(S, data, g, from), me = C.rows.filter(function (r) { return r.fid === t.id; })[0], top = C.rows[0];
    var shown = function (v) { return g ? f1(v) : pts1(v); };
    var where = me.rank == null ? " has no start in these weeks." : ": " + signed(CH.roundHalfUp1(me.per) - CH.roundHalfUp1(C.avg)) + " vs avg, " +
      (me.rank === 1 ? (me.tied ? "tied for 1st." : "1st.") : f1(CH.roundHalfUp1(top.per) - CH.roundHalfUp1(me.per)) + " behind 1st.");
    var line = '<div class="ex sscmpl">League average <b>' + (C.avg == null ? DASH : shown(C.avg)) + "</b> " + (g ? "a start" : "a week") + ".<br>" + esc(t.name) + where + "</div>";
    var table = '<table class="lgt sscmpt"><thead><tr><th class="t" scope="col">Rank</th><th class="t" scope="col">Team</th><th scope="col">' + (g ? "Per start" : "Pts/Wk") + '</th><th scope="col">' + (g ? "Starts" : "Total Pts") + "</th></tr></thead><tbody>" +
      C.rows.map(function (r) {
        return "<tr" + (r.fid === t.id ? ' class="lgme" aria-current="true"' : "") + '><td class="rk">' + (r.rank == null ? DASH : (r.tied ? "T-" : "") + r.rank) + '</td><td class="t">' + esc(r.name) + "</td><td>" + (r.per == null ? "no starts" : shown(r.per)) + "</td><td>" + (g ? r.n : pts1(r.total)) + "</td></tr>";
      }).join("") + "</tbody></table>";
    // Standings counts the regular season only; once the weeks here run past it, say so rather than let two totals look wrong
    var reg = S.model.lastRegWeek;
    var foot = g ? SS_NOTE + (C.of < all ? " A team with no start isn’t ranked or averaged." : "")
      : "Each week counts once." + (reg && W > reg ? " Includes playoff weeks; Standings counts Weeks 1–" + reg + " only." : "");
    return open + seg + line + table + '<div class="ex ssnote">' + foot + "</div>" + end;
  }

  // The exports the Breakdown and the tests read (merged into this file's API below).
  var PERF_API = { seasonCutoff: seasonCutoff, statFigures: statFigures, projectionRequest: projectionRequest, kickoffOf: kickoffOf, perfCtx: perfCtx, perfFigures: function (S, id) { var p = S.model && S.model.byId[id], ctx = p ? perfCtx(S, [id]) : null; return ctx && ctx.read === "ok" && ctx.input.latestFinal ? figs(S, p, ctx) : null; }, modelSlots: modelSlots, projectionSlot: projectionSlot, projectionReason: projectionReason, parseLineups: parseLineups, leftReason: leftReason, starterWeeks: starterWeeks, startStats: startStats, startRank: startRank, starterTable: starterTable, startPlayers: startPlayers, parseTeamScores: parseTeamScores, totalStats: totalStats, compareRows: compareRows, compareSheet: compareSheet };

  // ============================== profile game log ==============================
  // R6: the game log is the Breakdown (lib/breakdown.js): the season stats, the weekly log in position-specific views and each game's detail.
  // breakdown.js is loaded after this file and depends on it, so it is found when the log is drawn (CommonJS in tests, the page's UPS2027 namespace otherwise).
  // The main card's Breakdown control (breakdown above) calls gameLog(S, p, { summary: false }).
  // The weeks the season needs (Week 1 to the cutoff): every one is a Performance read already, so the log adds no score read of its own.
  function logWeeks(L) { var w = []; for (var i = 1; i <= L; i++) w.push(i); return w; }
  function breakdownApi() {
    if (typeof require === "function") { try { return require("./breakdown.js"); } catch (e) { return null; } }
    return typeof UPS2027 !== "undefined" && UPS2027 && UPS2027.breakdown ? UPS2027.breakdown : null;
  }
  function gameLog(S, p, opts) {
    var BD = breakdownApi();
    return BD ? BD.panel(S, p, opts) : '<div class="ex">Breakdown not available.</div>';
  }

  function mixApi(a, b) { for (var key in b) if (Object.prototype.hasOwnProperty.call(b, key) && !Object.prototype.hasOwnProperty.call(a, key)) a[key] = b[key]; return a; }
  var API = mixApi({ seasonTable: seasonTable, seasonF1: f1, capAllSheet: capAllSheet, picksBy: picksBy, rankData: rankData, completion: completion, contractsBody: contractsBody, performanceBody: performanceBody, gameLog: gameLog, screenHelp: screenHelp, failCard: failCard, capCard: capCard, ctNextSort: ctNextSort, cutCharge: cutCharge, cutWords: cutWords, cutLine: cutLine, tcvFact: tcvFact, weeklyFacts: weeklyFacts, guaranteeFacts: guaranteeFacts, contractFacts: contractFacts, contractFactsFor: contractFactsFor, historyHtml: historyHtml, nameParts: nameParts, byName: byName, termWords: termWords, perfInput: perfInput, weeksFor: weeksFor, logWeeks: logWeeks, throughOf: throughOf, kmoney: kmoney, coverFor: coverFor, verification: verification, staleScores: staleScores }, PERF_API);
  return API;
});
