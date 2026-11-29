/* UPS 2027 Team › Contracts action chips (R17a). LIVE TARGETS ONLY (Test and Beta). VIEW ONLY: nothing here submits.
   Keith 2026-11-29, asked "action chips on Team › Contracts (like today), or profile actions only?": "Contracts - Chips and Actions Chips".
   Like the current phone app (site/m/views/contracts.js "Contracts hub"): a chip per contract action; each lists the team's eligible players
   with each player's own deadline; a player's Contract tab says which action is open for him now.
   The RULES are not here. Eligibility is the current phone app's verbatim Front Office mirror (site/m/front_office_actions.js, taken byte for
   byte as shared/front_office_actions.pure.js) and the deadlines are the shared window rule (site/shared/contract_windows.js). This file only
   feeds them the state they read (window.UPS_MOBILE, the same shape the current phone app gives them) and draws the answers. It has no network
   code: the contract calendar and MFL's transactions are read by lib/data.js. */
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(root, req ? require("./format.js") : root.UPS2027.format);
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.contractsHub = api; }
})(typeof self !== "undefined" ? self : this, function (root, F) {
  "use strict";
  var esc = F.esc;
  function s(v) { return v == null ? "" : String(v).trim(); }
  function int(v) { var n = parseInt(v, 10); return isFinite(n) ? n : 0; }
  function pad4(v) { var d = s(v).replace(/\D/g, ""); return d ? ("0000" + d).slice(-4) : ""; }
  function fresh() { return { a: "" }; }
  var DAY = 86400000;

  // The chips, in the current phone app's order, with its own one-line descriptions (site/m/views/contracts.js CONTRACT_ACTIONS), without the rulebook references (Keith 2026-11-26: none on screen).
  var ACTIONS = [
    { key: "myac", label: "MYAC", blurb: "Set a fresh 1-year auction win or pre-season waiver pickup to a 2- or 3-year deal, through the contract deadline." },
    { key: "extend", label: "Extend", blurb: "Add years to a final-year contract before its deadline." },
    { key: "restructure", label: "Restructure", blurb: "Reshape salary across the remaining years: offseason, 3 per season." },
    { key: "mym", label: "MYM", blurb: "Flat 2- or 3-year deal: pre-season pickups from the contract deadline to Week 3 kickoff; in-season pickups within 14 days." },
    { key: "tag", label: "Tag", blurb: "Keep an expiring player one more year: 1 offense and 1 defense." }
  ];
  function actionOf(k) { for (var i = 0; i < ACTIONS.length; i++) if (ACTIONS[i].key === k) return ACTIONS[i]; return null; }

  // ---- the state the Front Office mirror reads (the current phone app's window.UPS_MOBILE, built from 2.0's own reads) ----
  // the contract calendar answer -> the ladder the mirror reads; site/m/app.js fetchContractCalendar, the same parsing
  function isoEtDayFromUnix(unix) {
    try { var p = new Date(unix * 1000).toLocaleDateString("en-CA", { timeZone: "America/New_York" }); return /^\d{4}-\d{2}-\d{2}$/.test(p) ? p : ""; } catch (e) { return ""; }
  }
  function kickoffMs(map, week) { var v = map ? map[String(week)] : null, n = typeof v === "number" ? v : parseInt(v, 10); return isFinite(n) && n > 0 ? n * 1000 : null; }
  function ladderFrom(cal) {
    var out = { contractDeadline: "", seasonStart: "", seasonStartMs: null, mymWindowEnd: "", mymWindowEndMs: null, extensionWindowEnd: "", extensionWindowEndMs: null, server: null };
    if (!cal) return out;
    var evs = Array.isArray(cal.events) ? cal.events : [];
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i] || {}, key = s(e.event).toLowerCase().replace(/^ups_/, "").replace(/^preseason_/, ""), date = s(e.date).slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(date) && key.indexOf("contract_deadline") >= 0) { out.contractDeadline = date; break; }
    }
    var ko = cal.week_kickoffs || null;
    out.seasonStartMs = kickoffMs(ko, 1); out.mymWindowEndMs = kickoffMs(ko, 3); out.extensionWindowEndMs = kickoffMs(ko, 5);
    out.seasonStart = out.seasonStartMs ? isoEtDayFromUnix(out.seasonStartMs / 1000) : "";
    out.mymWindowEnd = out.mymWindowEndMs ? isoEtDayFromUnix(out.mymWindowEndMs / 1000) : "";
    out.extensionWindowEnd = out.extensionWindowEndMs ? isoEtDayFromUnix(out.extensionWindowEndMs / 1000) : "";
    out.server = cal.contract_ladder || null;
    return out;
  }
  // { state: "ok"|"loading"|"error", ... } of the two reads the rules need: the calendar and MFL's transactions (acquisitions)
  function inputs(S) {
    var cal = S.cx && S.cx.cal, tx = S.lgd && S.lgd.tx;
    if (!cal || !tx || cal.state === "loading" || tx.state === "loading") return { state: "loading" };
    if (cal.state !== "ok") return { state: "error", what: "the contract calendar", error: cal.error || "" };
    if (tx.state !== "ok") return { state: "error", what: "MFL’s transactions", error: tx.error || "" };
    var CW = root.UPS_CONTRACT_WINDOWS, ix = CW && typeof CW.buildAcquisitionIndex === "function" ? CW.buildAcquisitionIndex(tx.data) : null;
    if (!ix || !ix.ok) return { state: "error", what: "MFL’s transactions", error: "Unexpected answer" };
    return { state: "ok", ladder: ladderFrom(cal.data), acq: ix.byKey };
  }
  // Tag submissions: the current phone app reads site/ccc/tag_submissions.json, which the page may not reach and which holds no row after
  // 2025 (last changed 2026-02-16). It is left EMPTY here and the Extend list says so (TAG_NOTE): exactly what the current app sees today.
  var TAG_NOTE = "Tags made this season aren’t published, so a player tagged and then untagged this season isn’t caught here.";
  function install(S, inp) {
    var teams = (S.model && S.model.teams) || [];
    root.UPS_MOBILE = {
      state: { ctx: { year: String(S.model ? S.model.season : "") }, contractDeadline: inp.ladder.contractDeadline, contractLadder: inp.ladder, tagSubmissions: [], tagTracking: [] },
      data: {
        findFranchiseById: function (fid) { var id = pad4(fid); for (var i = 0; i < teams.length; i++) if (teams[i].id === id) return { id: id, name: teams[i].name, abbrev: teams[i].abbrev }; return null; },
        acquisitionForPlayer: function (fid, pid) { return inp.acq[pad4(fid) + ":" + s(pid).replace(/\D/g, "")] || null; }
      }
    };
  }
  // a 2.0 player as the current phone app's roster row (the MFL field names the mirror adapts)
  function rowOf(p) { return { id: p.id, contractYear: p.years, salary: p.salary, contractInfo: p.special, contractStatus: p.type, status: p.status, position: p.rawPos }; }
  function FOA() { return root.UPS_FRONT_OFFICE_ACTIONS || null; }

  // ---- eligibility and deadlines: site/m/views/contracts.js eligiblePlayersForAction / contractActionDeadlineFor (as of #1539), unchanged rules ----
  function eligible(t, action) {
    var A = FOA(); if (!A) return [];
    return t.players.filter(function (p) {
      var row = rowOf(p);
      if (action === "extend") return A.extensionAvailableFor ? A.extensionAvailableFor(row, t.id).ok : false;
      var e = A.eligibilityForRosterRow ? A.eligibilityForRosterRow(row, t.id) : {};
      if (action === "myac") return !!e.myacEligible;
      if (action === "mym") return !!e.mymEligible;
      if (action === "restructure") return !!e.restructureEligible;
      return false;
    });
  }
  function rookieLikeStatus(v) { v = s(v).toLowerCase(); return v === "r" || v.indexOf("r-") === 0 || v.indexOf("rookie") !== -1; }
  function mayRookieDeadline(year) {
    var yr = parseInt(year, 10); if (!yr) return null;
    var may31 = new Date(Date.UTC(yr, 4, 31)), lastMon = 31 - ((may31.getUTCDay() + 6) % 7), dl = new Date(Date.UTC(yr, 4, lastMon));
    dl.setUTCDate(dl.getUTCDate() - 3); dl.setUTCHours(4, 0, 0, 0);
    return dl;
  }
  function isoDeadlineDate(iso) { var m = s(iso).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12, 0, 0)) : null; }
  var LADDER_BASIS = {
    myac: "Auction / pre-season waiver pickup: MYAC through the contract deadline",
    mym: "Auction / pre-season waiver pickup: MYM through NFL Week 3 kickoff",
    extension: "Auction / pre-season waiver pickup: Extension through NFL Week 5 kickoff",
    closed: "Auction / pre-season waiver pickup: all contract windows have closed",
    unresolved: "Auction / pre-season waiver pickup: window can’t be confirmed (schedule or calendar unavailable)"
  };
  function ladderDeadlineFor(row, fid) {
    var A = FOA(); if (!A || !A.contractWindowForRosterRow) return null;
    var w = A.contractWindowForRosterRow(row, fid);
    if (!w.onLadder) return null;
    return { date: isoDeadlineDate(w.endDate), endMs: w.endMs, basis: LADDER_BASIS[w.stage] || LADDER_BASIS.unresolved };
  }
  function deadlineFor(S, row, fid, action) {
    var M = root.UPS_MOBILE, seasonInt = parseInt(M.state.ctx.year, 10) || new Date().getUTCFullYear();
    var acq = M.data.acquisitionForPlayer(fid, row.id);
    var tradedIn = s(acq && acq.kind) === "trade";
    var ladder = tradedIn ? null : ladderDeadlineFor(row, fid);
    if (ladder) {
      var lNow = Date.now(), lEnd = ladder.endMs != null ? ladder.endMs : (ladder.date ? ladder.date.getTime() : null);
      return { date: ladder.date, basis: ladder.basis, daysUntil: lEnd != null ? Math.ceil((lEnd - lNow) / DAY) : null, inWindow: lEnd != null && lNow < lEnd };
    }
    var CW = root.UPS_CONTRACT_WINDOWS;
    if (!CW || typeof CW.standardExtensionWindow !== "function") return { date: null, basis: "", daysUntil: null, inWindow: false };
    var shaped = {
      years: row.contractYear, type: row.contractStatus, special: row.contractInfo,
      acquisitionTypeLabel: acq ? acq.label : "", acquisitionDate: acq ? acq.date : "",
      acquisitionUnix: acq ? int(acq.unix) : 0, acquisitionMymStartUnix: acq ? int(acq.mymStartUnix) : 0, acquisitionCooldown: acq && acq.cooldown ? acq.cooldown : null
    };
    var now = Date.now();
    if (action === "mym" && typeof CW.inSeasonMymWindow === "function") {
      var A = FOA(), wk1 = A && A.contractLadderDates ? A.contractLadderDates().seasonStartMs : null;
      var mw = CW.inSeasonMymWindow(shaped, { week1KickoffMs: wk1, allowUnresolvedWeek1: true });
      if (mw.closesMs != null) return { date: new Date(mw.closesMs), basis: tradedIn ? "Rest of the 14-day MYM clock (it carries through a trade)" : "In-season pickup: 14 days from acquisition", daysUntil: Math.ceil((mw.closesMs - now) / DAY), inWindow: mw.open };
      if (mw.reason === "reacquisition_cooldown") return { date: null, basis: "Re-added after the team’s own drop before a waiver run cleared: no MYM", daysUntil: null, inWindow: false };
    }
    var w = CW.standardExtensionWindow(shaped, { season: seasonInt, contractDeadlineYmd: M.state.contractDeadline, isRookieLikeStatus: rookieLikeStatus, tagDeadlineDate: mayRookieDeadline });
    return { date: w.date, basis: w.basis, daysUntil: w.days_until, inWindow: !!w.in_window };
  }
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function fmtDate(d) {
    if (!d) return "—";
    try {
      var m = {}; new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "numeric", day: "numeric" }).formatToParts(d).forEach(function (p) { m[p.type] = p.value; });
      return MONTHS[parseInt(m.month, 10) - 1] + " " + parseInt(m.day, 10) + ", " + m.year;
    } catch (e) { return MONTHS[d.getUTCMonth()] + " " + d.getUTCDate() + ", " + d.getUTCFullYear(); }
  }
  function daysText(n) { return n == null ? "" : n < 0 ? "passed" : n === 0 ? "today" : n + "d left"; }

  // ---- what an action list says when it is empty for a reason the owner should know ----
  function windowNote(action) {
    var CW = root.UPS_CONTRACT_WINDOWS, M = root.UPS_MOBILE;
    if (action === "restructure" && CW && typeof CW.restructureWindowOpen === "function") {
      var r = CW.restructureWindowOpen(Date.now(), M.state.contractDeadline);
      if (!r.open) return r.detail ? s(r.detail) : "The restructure window is closed.";
    }
    return "";
  }

  // ---- drawing ----
  function chipRow(S) {
    var a = (S.cx && S.cx.a) || "";
    return '<div class="lbl">Contract actions</div><div class="chs cxch" role="group" aria-label="Contract actions">' +
      '<button class="ch" data-act="cxa" data-v="" aria-pressed="' + (a === "") + '">All contracts</button>' +
      ACTIONS.map(function (o) { return '<button class="ch" data-act="cxa" data-v="' + o.key + '" aria-pressed="' + (a === o.key) + '">' + esc(o.label) + "</button>"; }).join("") + "</div>";
  }
  function retryCard(inp) {
    return '<div class="card"><b>Couldn’t read ' + esc(inp.what) + ".</b><div class=\"ex\">Contract windows can’t be confirmed without it, so no action is listed.</div>" +
      '<button class="btn blk" data-act="cxretry">Try again</button></div>';
  }
  // the action list for one team (the chip's screen)
  function actionBody(S, t) {
    var meta = actionOf(S.cx.a); if (!meta) return "";
    var head = '<div class="card cxbl"><b>' + esc(meta.label) + '</b><div class="ex">' + esc(meta.blurb) + "</div></div>";
    if (meta.key === "tag") return head + '<div class="card"><b>The tag plan isn’t in this build yet.</b><div class="ex">Tags are set in the offseason. Today’s phone app and Front Office still have the tag screen.</div></div>';
    var inp = inputs(S);
    if (inp.state === "loading") return head + '<div class="card" aria-busy="true"><div class="ex">Loading the contract calendar…</div></div>';
    if (inp.state === "error") return head + retryCard(inp);
    install(S, inp);
    var list = eligible(t, meta.key).slice().sort(function (a, b) { return (Number(b.salary) || 0) - (Number(a.salary) || 0); });
    var note = meta.key === "extend" ? '<div class="ex cxnote">' + esc(TAG_NOTE) + "</div>" : "";
    if (!list.length) {
      var why = windowNote(meta.key);
      return head + '<div class="card"><b>No players are eligible to ' + esc(meta.label) + " right now.</b>" + (why ? '<div class="ex">' + esc(why) + "</div>" : "") + "</div>" + note;
    }
    var dated = meta.key === "extend" || meta.key === "myac" || meta.key === "mym";
    var rows = list.map(function (p) {
      var dl = dated ? deadlineFor(S, rowOf(p), t.id, meta.key) : null, n = dl ? dl.daysUntil : null;
      var cls = n == null ? "" : n < 0 ? " past" : n <= 14 ? " now" : n <= 45 ? " soon" : "";
      return '<button class="cxr" data-act="card" data-pid="' + esc(p.id) + '" data-tab="contract" aria-label="' + esc(p.name + ", " + meta.label) + '">' +
        '<span class="cxn"><b>' + esc(p.name) + "</b> " + esc(p.pos) + (p.nflTeam ? " · " + esc(p.nflTeam) : "") + "</span>" +
        '<span class="cxs">' + esc(s(p.type) || "Contract") + " · " + (p.years || 0) + (p.years === 1 ? " yr left" : " yrs left") + (dl && dl.basis ? "<br>" + esc(dl.basis) : "") + "</span>" +
        '<span class="cxd' + cls + '">' + (dl ? esc(fmtDate(dl.date)) + "<i>" + esc(daysText(n)) + "</i>" : esc(F.money ? F.money(p.salary) : String(p.salary))) + "</span></button>";
    }).join("");
    return head + '<div class="card cxl"><div class="gh3"><span>Eligible · ' + list.length + "</span></div>" + rows + "</div>" + note;
  }
  // a player's Contract tab: which action is open for him now (or none, with the extension's own reason when one blocks it)
  function profileLine(S, p) {
    if (!p || p.status === "fa" || !p.franchiseId) return "";
    var inp = inputs(S);
    if (inp.state === "loading") return '<div class="card cxp" aria-busy="true"><div class="ex">Checking contract actions…</div></div>';
    if (inp.state === "error") return '<div class="card cxp"><b>Contract actions can’t be checked.</b><div class="ex">Couldn’t read ' + esc(inp.what) + '.</div><button class="btn blk" data-act="cxretry">Try again</button></div>';
    install(S, inp);
    var A = FOA(); if (!A) return "";
    var row = rowOf(p), fid = p.franchiseId, e = A.eligibilityForRosterRow(row, fid), ext = A.extensionAvailableFor(row, fid), open = [];
    if (e.myacEligible) open.push(["myac", "MYAC"]);
    if (ext.ok) open.push(["extend", "Extend"]);
    if (e.restructureEligible) open.push(["restructure", "Restructure"]);
    if (e.mymEligible) open.push(["mym", "MYM"]);
    if (!open.length) return '<div class="card cxp"><b>No contract action is open for him now.</b>' + (ext.reason ? '<div class="ex">' + esc(ext.reason) + "</div>" : "") + "</div>";
    return '<div class="card cxp"><b>Open now</b>' + open.map(function (o) {
      var dl = o[0] === "restructure" ? null : deadlineFor(S, row, fid, o[0]);
      return '<div class="cxo"><span>' + esc(o[1]) + "</span><span>" + (dl && dl.date ? "until " + esc(fmtDate(dl.date)) + (dl.daysUntil != null ? " · " + esc(daysText(dl.daysUntil)) : "") : "") + "</span></div>";
    }).join("") + '<div class="ex">View only in this build: submit with today’s phone app or Front Office.</div></div>';
  }
  return { fresh: fresh, ACTIONS: ACTIONS, chipRow: chipRow, actionBody: actionBody, profileLine: profileLine, inputs: inputs, ladderFrom: ladderFrom, eligible: eligible, deadlineFor: deadlineFor, install: install, rowOf: rowOf, fmtDate: fmtDate, TAG_NOTE: TAG_NOTE };
});
