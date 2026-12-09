/* UPS 2027 Team › Contracts actions (R17a-c). LIVE TARGETS ONLY (Test and Beta).
   Keith 2026-11-29, asked "action chips on Team › Contracts (like today), or profile actions only?": "Contracts - Chips and Actions Chips";
   then, after seeing it: "let's have contracts up with actions. We don't need a separate bucket." So the contracts list is the screen and each
   player's row carries the actions open for him now (teamActions); his Contract tab says the same and holds the buttons (profileLine).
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
  function fresh() { return {}; }
  var DAY = 86400000;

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
  // 2025 (last changed 2026-02-16). It is left EMPTY here: exactly what the current app sees today (a player tagged and then untagged this
  // season isn't caught). Not said on screen (Keith 2026-11-29: no system wording); it is in the PR record.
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
      return { date: ladder.date, basis: ladder.basis, cutMs: ladder.endMs != null ? ladder.endMs : null, daysUntil: lEnd != null ? Math.ceil((lEnd - lNow) / DAY) : null, inWindow: lEnd != null && lNow < lEnd };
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
      if (mw.closesMs != null) return { date: new Date(mw.closesMs), cutMs: mw.closesMs, basis: tradedIn ? "The rest of his 14-day MYM window" : "14 days from his pickup", daysUntil: Math.ceil((mw.closesMs - now) / DAY), inWindow: mw.open };
      if (mw.reason === "reacquisition_cooldown") return { date: null, basis: "No MYM: dropped and re-added before waivers ran", daysUntil: null, inWindow: false };
    }
    var w = CW.standardExtensionWindow(shaped, { season: seasonInt, contractDeadlineYmd: M.state.contractDeadline, isRookieLikeStatus: rookieLikeStatus });
    return { date: w.date, cutMs: w.date ? w.date.getTime() : null, basis: w.basis, daysUntil: w.days_until, inWindow: !!w.in_window };
  }
  // the shared window rule's basis, in owner words ("Trade-acquired — 4 weeks from the trade" -> "Traded for: 4 weeks from the trade to extend.")
  function basisWords(b) {
    var t = s(b);
    if (/^Trade-acquired — 4 weeks/i.test(t)) return "Traded for: 4 weeks from the trade to extend.";
    if (/time unknown/i.test(t)) return "The trade or pickup time isn’t known, so the window can’t be placed.";
    return t ? t.replace(/\s+—\s+/g, ": ") + (/[.!]$/.test(t) ? "" : ".") : "";
  }
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function fmtDate(d) {
    if (!d) return "—";
    try {
      var m = {}; new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "numeric", day: "numeric" }).formatToParts(d).forEach(function (p) { m[p.type] = p.value; });
      return MONTHS[parseInt(m.month, 10) - 1] + " " + parseInt(m.day, 10) + ", " + m.year;
    } catch (e) { return MONTHS[d.getUTCMonth()] + " " + d.getUTCDate() + ", " + d.getUTCFullYear(); }
  }
  // #1572: a window measured from an exact moment (a trade, a pickup: whole 24-hour days from MFL's timestamp, the #1533 rule the worker also
  // enforces) closes at a time of day, so the time is shown in Eastern Time: "Dec 8, 2026, 2:27 PM ET". A calendar deadline shows its date.
  function exactWindow(dl) { return !!(dl && dl.date && /Trade-acquired|Waiver\/FCFS|14 days from|rest of his 14-day/i.test(s(dl.basis))); }
  function fmtWhen(dl) {
    if (!dl || !dl.date) return "—";
    if (!exactWindow(dl)) return fmtDate(dl.date);
    try {
      var m = {}; new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }).formatToParts(dl.date).forEach(function (p) { m[p.type] = p.value; });
      return fmtDate(dl.date) + ", " + m.hour + ":" + m.minute + " " + (m.dayPeriod || "") + " ET";
    } catch (e) { return fmtDate(dl.date); }
  }
  // #1572 duplicate protection: the worker has no idempotency for contract writes, so the page sends at most ONE extension or MYM per player
  // until MFL shows his contract changed (any answer but a refusal holds it; a reload keeps it for this browser tab's session).
  // #1572 (Codex retry review): the hold is shared by every tab of this site (localStorage, not one tab's sessionStorage) and keyed by league,
  // season, team and player, so another tab, another team or another season never sees or reuses it.
  function store() { try { return root.localStorage || (typeof localStorage !== "undefined" ? localStorage : null); } catch (e) { return null; } }
  function cfgOf(k) { return root.UPS2027_CONFIG ? s(root.UPS2027_CONFIG[k]) : ""; }
  function sentKey(p, S) {
    var lg = s(S && S.model && S.model.leagueId) || cfgOf("leagueId"), yr = s(S && S.model && S.model.season) || cfgOf("season");
    return "ups2027_cxsent_" + lg + "_" + yr + "_" + s(p && p.franchiseId) + "_" + s(p && p.id);
  }
  // #1572 review 2: the hold starts BEFORE the request goes out ("sending"), so a sheet reopened mid-send can't send a second write; a refusal
  // releases it (clearSent), any other answer keeps it with its outcome
  function clearSent(S, p) { if (S.cxSent) delete S.cxSent[p.id]; try { var st = store(); if (st) st.removeItem(sentKey(p, S)); } catch (e) { /* ignore */ } }
  // resend: { kind, payload } of the request as sent, kept so the SAME request can be sent again (an extension only; see app.js cxResend).
  // prior: his whole contract when the first request went out (text, years, salary, status); ended: when the latest attempt finished
  // (the quiet period before a resend runs from there, never from the start of the attempt).
  function markSent(S, p, state, receivedAt, sentInfo, resend) {
    var srv = receivedAt ? Date.parse(receivedAt) : NaN;
    var prev = sentOf(S, p);   // the contract text that was SENT stays with the hold (Check MFL compares MFL with it)
    var x = { at: isFinite(srv) ? srv : prev && state !== "sending" ? prev.at : Date.now(), info: s(p.special), years: p.years, state: state, sent: s(sentInfo || (prev && prev.sent) || ""),
      kind: (resend && resend.kind) || (prev && prev.kind) || "", payload: (resend && resend.payload) || (prev && prev.payload) || null,
      prior: (prev && prev.prior) || { info: s(p.special), years: Number(p.years), salary: Number(p.salary), type: s(p.type) },
      ended: state === "sending" ? null : Date.now() };
    S.cxSent = S.cxSent || {}; S.cxSent[p.id] = x;
    try { var st = store(); if (st) st.setItem(sentKey(p, S), JSON.stringify(x)); } catch (e) { /* ignore */ }
  }
  function sentOf(S, p) {
    // the shared record first (another tab may have moved it on); this tab's own copy when there is none (storage unreadable, or a save
    // that failed): a hold is never lost because storage misbehaved
    var x = null, st = store();
    try { if (st) { var raw = st.getItem(sentKey(p, S)); x = raw ? JSON.parse(raw) : null; } } catch (e) { x = null; }
    if (!x) x = S.cxSent && S.cxSent[p.id] || null;
    if (x && !(x.info === s(p.special) && x.years === p.years)) { clearSent(S, p); return null; }   // his contract changed since: the hold is over (and forgotten)
    return x || null;
  }
  function sentHold(S, p) { return !!sentOf(S, p); }
  // fail closed (#1572 retry re-review): a send goes out only if its hold is in storage every tab of this site reads; without that, another
  // tab couldn't see it and could send a second write, so nothing is sent
  function holdShared(S, p) { try { var st = store(), raw = st && st.getItem(sentKey(p, S)); return !!(raw && JSON.parse(raw)); } catch (e) { return false; } }
  function sentLine(S, p) {
    var x = sentOf(S, p); if (!x) return "";
    var t = ""; try { var m = {}; new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }).formatToParts(new Date(x.at)).forEach(function (q) { m[q.type] = q.value; }); t = m.hour + ":" + m.minute + " " + (m.dayPeriod || "") + " ET"; } catch (e) { t = ""; }
    if (x.state === "sending") return "Sending…";
    return (x.state === "pending" ? "Sent for approval" : "Sent") + (t ? " at " + t : "") + ". Check MFL before sending again.";
  }
  function daysText(n) { return n == null ? "" : n < 0 ? "passed" : n === 0 ? "today" : n + "d left"; }
  // Keith 2026-12-08 ("Due today at 2:27 PM ET"): under 24 hours the day and the cutoff time are said in Eastern Time, never rounded up to a day;
  // from the cutoff on it reads "Closed". Wording only: the cutoff is the rule's own instant, and eligibility is untouched. A window known only by
  // its date (no instant) keeps the day count.
  function etParts(ms, opts) { var m = {}; new Intl.DateTimeFormat("en-US", Object.assign({ timeZone: "America/New_York" }, opts)).formatToParts(new Date(ms)).forEach(function (x) { m[x.type] = x.value; }); return m; }
  function isClosed(dl, now) { return !!(dl && dl.cutMs != null && (now == null ? Date.now() : now) >= dl.cutMs); }
  function soon(dl, now) { var t = now == null ? Date.now() : now; return !!(dl && dl.cutMs != null && dl.cutMs - t < DAY); }
  function dueText(dl, now) {
    var t = now == null ? Date.now() : now;
    if (!dl) return "";
    if (!soon(dl, t)) return daysText(dl.daysUntil);
    if (isClosed(dl, t)) return "Closed";
    try {
      var day = { year: "numeric", month: "numeric", day: "numeric" }, c = etParts(dl.cutMs, day), n = etParts(t, day);
      var h = etParts(dl.cutMs, { hour: "numeric", minute: "2-digit" }), w = etParts(dl.cutMs, { weekday: "short", month: "short", day: "numeric" });
      var today = c.year === n.year && c.month === n.month && c.day === n.day;
      return "Due " + (today ? "today" : w.weekday + " " + w.month + " " + w.day) + " at " + h.hour + ":" + h.minute + " " + (h.dayPeriod || "") + " ET";
    } catch (e) { return daysText(dl.daysUntil); }
  }
  // the next moment any wording drawn here changes (24 hours out, midnight ET, the cutoff): app.js redraws then, so a page left open keeps up
  function watch(S, dl) {
    var t = Date.now(); if (!dl || dl.cutMs == null || dl.cutMs <= t) return;
    var at = dl.cutMs - DAY > t ? dl.cutMs - DAY : dl.cutMs;
    if (soon(dl, t)) { var h = etParts(t, { hour: "numeric", minute: "numeric", second: "numeric", hour12: false }), mid = t + DAY - (((+h.hour % 24) * 3600 + +h.minute * 60 + +h.second) * 1000) - (t % 1000); if (mid > t && mid < at) at = mid; }
    if (!S.cxClockAt || S.cxClockAt <= t || at < S.cxClockAt) S.cxClockAt = at;
  }

  // ---- drawing ----
  // Keith 2026-11-29 (after R17a): "let's have contracts up with actions. We don't need a separate bucket." The contracts list stays the
  // screen; each player's row carries the actions open for him now, with how long each stays open. No per-action list.
  function retryCard(inp) {
    return '<div class="card"><b>Couldn’t check contract actions.</b><button class="btn blk" data-act="cxretry">Try again</button></div>';
  }
  // the actions open for one player now: [{ key, label, dl }] in the chips' order
  function openFor(S, p, fid) {
    var A = FOA(); if (!A) return [];
    var row = rowOf(p), e = A.eligibilityForRosterRow(row, fid), ext = A.extensionAvailableFor(row, fid), open = [];
    if (e.myacEligible) open.push({ key: "myac", label: "MYAC" });
    if (ext.ok) open.push({ key: "extend", label: "Extend" });
    if (e.restructureEligible) open.push({ key: "restructure", label: "Restructure" });
    if (e.mymEligible) open.push({ key: "mym", label: "MYM" });
    open.forEach(function (o) { o.dl = o.key === "restructure" ? null : deadlineFor(S, row, fid, o.key); });
    return open;
  }
  // The actions whose cutoff passed in the last 24 hours (Keith 2026-12-08: "At the cutoff, show Closed"). The rules drop a closed action, so
  // they are asked what was open 24 hours ago (the same functions, the clock moved back for this synchronous call only); nothing is made open.
  function closedFor(S, p, fid, open) {
    var now = Date.now(), real = Date.now, was;
    try { Date.now = function () { return now - DAY; }; was = openFor(S, p, fid); } catch (e) { was = []; } finally { Date.now = real; }
    return was.filter(function (o) { return (o.key === "extend" || o.key === "mym") && o.dl && o.dl.cutMs != null && o.dl.cutMs <= now && now - o.dl.cutMs < DAY && !open.some(function (x) { return x.key === o.key; }); });
  }
  // for a sheet already open: has this action's own cutoff passed?
  function closedNow(S, p, action) {
    var inp = inputs(S); if (inp.state !== "ok" || !p) return false;
    install(S, inp);
    if (openFor(S, p, p.franchiseId).some(function (o) { watch(S, o.dl); return o.key === action && !isClosed(o.dl); })) return false;
    return closedFor(S, p, p.franchiseId, []).some(function (o) { return o.key === action; });
  }
  // "Extend open until May 27, 2027 · 170d left", or under 24 hours "Extend · Due today at 2:27 PM ET"
  function openWords(when, due) { return due ? " · " + esc(due) : " open" + (when ? " " + esc(when) : ""); }
  // { head, byId }: a line above the list while the rules' reads load or fail, and each player's action chips. A chip opens the action itself
  // when the signed-in owner can take it here (Extend with a price, MYM); otherwise it opens his Contract tab, which says what to do.
  function teamActions(S, t) {
    var inp = inputs(S);
    if (inp.state === "loading") return { head: '<div class="ex cxwait" aria-busy="true">Checking contract actions…</div>', byId: {}, keys: {} };
    if (inp.state === "error") return { head: retryCard(inp), byId: {}, keys: {} };
    install(S, inp);
    var byId = {}, keys = {}, soonest = [];
    t.players.forEach(function (p) {
      var open = openFor(S, p, t.id), shut = closedFor(S, p, t.id, open);
      var live = open.filter(function (o) { return !isClosed(o.dl); }); shut = shut.concat(open.filter(function (o) { return isClosed(o.dl); }));
      if (!live.length && !shut.length) return;
      if (live.length) keys[p.id] = live.map(function (o) { return o.key; });
      live.forEach(function (o) { if (o.dl && o.dl.cutMs != null && o.dl.cutMs > Date.now()) soonest.push({ p: p, o: o }); });   // the header's Next deadline
      byId[p.id] = '<div class="cxacts">' + live.map(function (o) {
        watch(S, o.dl);
        var n = o.dl ? o.dl.daysUntil : null, cls = n == null ? "" : n <= 14 ? " now" : n <= 45 ? " soon" : "";
        if (o.dl && soon(o.dl)) cls = " now";
        var direct = S.submitMode && S.contractWrites !== false && mine(S, p) && !sentHold(S, p) && (o.key === "mym" || (o.key === "extend" && extOptions(p).length));   // R33: never where contract writes are off
        // #1577: once the worker answered enabled: true for him, his Extend chip opens the worker's own flow; otherwise nothing here changes
        var ox = o.key === "extend" && S.submitMode && S.oxUi && mine(S, p) && S.oxUi.serverOn(S, p);
        // #1607: the same for MYM once the worker answered enabled: true for him (his owner only)
        var om = o.key === "mym" && S.submitMode && S.omUi && mine(S, p) && !sentHold(S, p) && (S.omUi.want(S, p), S.omUi.serverOn(S, p));   // Codex MAT-1: never past a classic MYM still on its way
        var act = ox ? 'data-act="oxext" data-v="' + esc(p.id) + '"' : om ? 'data-act="ommym" data-v="' + esc(p.id) + '"' : direct ? 'data-act="' + (o.key === "mym" ? "cxmym" : "cxext") + '" data-v="' + esc(p.id) + '"' : 'data-act="card" data-pid="' + esc(p.id) + '" data-tab="contract"';
        var when = o.dl && o.dl.date ? dueText(o.dl) : "";
        return '<button class="cxa' + cls + '" ' + act + ' aria-label="' + esc(o.label + " " + p.name + (o.dl && o.dl.date ? ", open until " + fmtWhen(o.dl) : "")) + '">' + esc(o.label) + (when ? " · " + esc(when) : "") + "</button>";
      }).join("") + shut.map(function (o) {
        return '<button class="cxa shut" data-act="card" data-pid="' + esc(p.id) + '" data-tab="contract" aria-label="' + esc(o.label + " " + p.name + ", closed " + fmtWhen(o.dl)) + '">' + esc(o.label) + " · Closed</button>";
      }).join("") + "</div>";
    });
    return { head: "", byId: byId, keys: keys, next: nextOf(soonest) };
  }
  // ---- Team › Contracts header (compact Layout 2; Keith 2026-12-09 "Go with Layout 2, the compact overview, and shorten the header") ----
  // The limits that matter NOW, for the signed-in owner's own team only (a count of what a team has used is never guessed for another team):
  //   in season (the contract deadline has passed)         MYM used x of 4 · y left, and, apart from it, how many players are eligible now
  //   off-season, while the contract deadline is ahead     Restructures x of 3 through that deadline
  //   off-season, while the tag deadline is ahead          Tags: Offense x of 1 · Defense/ST x of 1
  // Every count is the Worker's own (S.cxu = GET /api/contracts/usage, #1715): the MYM count the owner MYM route shows, the tags in force per side
  // (a tag and its untag net to none), and the restructure count that enforces the 3. Where the Worker could not verify one (not signed in, offline,
  // "unavailable", or the page and the Worker disagree on the window) the line says "Not available". It is never filled from the contract log, from
  // the number of eligible players, or from a default. The limits themselves (1 + 1 tags, 3 restructures, 4 MYMs) are the league rules
  // (docs/league_context_v1.md C3, C5, C8).
  // root.UPS2027_REVIEW_LIMITS is set ONLY by a review copy (scripts/preview_contractsl2), whose fixture answers the usage read with example counts: the
  // header then says "Simulated". Nothing in a release build sets it.
  function etDay(ms) { try { var p = new Date(ms).toLocaleDateString("en-CA", { timeZone: "America/New_York" }); return /^\d{4}-\d{2}-\d{2}$/.test(p) ? p : ""; } catch (e) { return ""; } }
  function calDate(S, re) {
    var cal = S.cx && S.cx.cal && S.cx.cal.state === "ok" ? S.cx.cal.data : null, evs = cal && Array.isArray(cal.events) ? cal.events : [];
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i] || {}, key = s(e.event).toLowerCase().replace(/^ups_/, ""), d = s(e.date).slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(d) && re.test(key)) return d;
    }
    return "";
  }
  function shortDate(iso) { var m = s(iso).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? MONTHS[+m[2] - 1] + " " + +m[3] : ""; }
  function isMine(S, t) { return !!(S.me && S.me.signedIn && t && S.me.fid === t.id); }
  function simLimits() { var x = root.UPS2027_REVIEW_LIMITS; return x && typeof x === "object" ? x : null; }
  function cnt(x) { return x != null && x !== "" && isFinite(x) && Number(x) >= 0 && Math.floor(Number(x)) === Number(x) ? Number(x) : null; }
  // the Worker's answer for the owner's team: "checking" while it is out, "unavailable" for anything but a usable answer, else the data
  function usageOf(S, t) {
    var u = S.cxu;
    if (!u || u.state === "loading") return { state: "checking" };
    var d = u.state === "ok" ? u.data : null;
    return d && d.ok === true && s(d.franchise_id) === t.id ? { state: "ok", d: d } : { state: "unavailable" };
  }
  // { own, simulated, mym, tags, restructures }: each null when it does not matter now (or is not this owner's); a shown one is
  // { state: "ok" | "checking" | "unavailable", ... } with the Worker's own numbers
  function limitsFor(S, t, acts) {
    var sim = simLimits(), out = { own: isMine(S, t), simulated: !!sim, mym: null, tags: null, restructures: null };
    if (!out.own) return out;
    var inp = inputs(S); if (inp.state !== "ok") return out;
    var today = etDay(Date.now()), dl = inp.ladder.contractDeadline, tagDl = calDate(S, /(^|_)tag_deadline$/), u = usageOf(S, t);
    function bad(f) { return !f || typeof f !== "object" || f.status !== "ok"; }
    if (dl && today > dl) {
      var keys = acts && acts.keys ? acts.keys : {}, elig = Object.keys(keys).filter(function (id) { return keys[id].indexOf("mym") >= 0; }).length;
      out.mym = { state: u.state, eligible: elig };
      var m = u.state === "ok" ? u.d.mym : null;
      if (u.state === "ok") {
        var mu = !bad(m) ? cnt(m.used) : null, mx = !bad(m) ? cnt(m.max) : null;
        if (mu != null && mx != null && mx > 0) { out.mym.used = mu; out.mym.max = mx; out.mym.left = Math.max(0, mx - mu); } else out.mym.state = "unavailable";
      }
    } else if (dl) {
      out.restructures = { state: u.state, max: 3, through: dl };
      var r = u.state === "ok" ? u.d.restructures : null;
      if (u.state === "ok") {
        var ru = !bad(r) ? cnt(r.used) : null, rm = !bad(r) ? cnt(r.max) : null;
        if (ru != null && rm != null && rm > 0) { out.restructures.used = ru; out.restructures.max = rm; if (s(r.through)) out.restructures.through = s(r.through).slice(0, 10); } else out.restructures.state = "unavailable";   // "not applicable" while the page says the window is open: the two disagree, so nothing is shown as a count
      }
    }
    if (tagDl && today <= tagDl) {
      out.tags = { state: u.state, through: tagDl };
      var g = u.state === "ok" ? u.d.tags : null;
      if (u.state === "ok") {
        var o = !bad(g) && g.offense ? cnt(g.offense.used) : null, d2 = !bad(g) && g.defense_st ? cnt(g.defense_st.used) : null, om = !bad(g) && g.offense ? cnt(g.offense.max) : null, dm = !bad(g) && g.defense_st ? cnt(g.defense_st.max) : null;
        if (o != null && d2 != null && om != null && dm != null && om > 0 && dm > 0) { out.tags.offense = o; out.tags.defense = d2; out.tags.omax = om; out.tags.dmax = dm; } else out.tags.state = "unavailable";
      }
    }
    return out;
  }
  function limitsHtml(S, t, acts) {
    var L = limitsFor(S, t, acts), h = "", simb = "";   // review copy only (L.simulated): ONE "Simulated" line heads the block instead of a badge on every number
    var na = function (st) { return '<span class="mu">' + (st === "checking" ? "checking…" : "Not available") + "</span>"; };
    if (L.mym) {
      var m = L.mym;
      if (m.state === "ok") h += '<div class="cxl" data-m="mym">MYM used <b>' + m.used + " of " + m.max + "</b> · <b>" + m.left + " left</b>" + simb + "</div>";
      else h += '<div class="cxl" data-m="mym">MYM used ' + na(m.state) + "</div>";
      h += '<div class="cxl" data-m="elig"><b>' + m.eligible + "</b> " + (m.eligible === 1 ? "player" : "players") + " eligible now</div>";
    }
    if (L.tags) {
      var g = L.tags;
      h += '<div class="cxl" data-m="tags">Tags: ' + (g.state === "ok"
        ? "Offense <b>" + g.offense + " of " + g.omax + "</b> · Defense/ST <b>" + g.defense + " of " + g.dmax + "</b>" + simb
        : na(g.state)) + "</div>";
    }
    if (L.restructures) {
      var r = L.restructures;
      h += '<div class="cxl" data-m="restr">Restructures ' + (r.state === "ok" ? "<b>" + r.used + " of " + r.max + "</b>" + simb + ' <span class="mu">through ' + esc(shortDate(r.through)) + "</span>"
        : na(r.state)) + "</div>";
    }
    if (h && L.simulated) h = '<div class="cxl"><i class="cxsim">Simulated</i> <span class="mu">example counts</span></div>' + h;
    return h ? '<div class="cxlim">' + h + "</div>" : "";
  }
  // the next deadline among the actions open now: every live action whose cutoff falls on the same Eastern day as the earliest one
  function nextOf(list) {
    if (!list.length) return null;
    list.sort(function (a, b) { return a.o.dl.cutMs - b.o.dl.cutMs; });
    var day = etDay(list[0].o.dl.cutMs), grp = list.filter(function (x) { return etDay(x.o.dl.cutMs) === day; });
    return { cutMs: list[0].o.dl.cutMs, dl: list[0].o.dl, items: grp, n: grp.length };
  }
  // "Dec 10, 9 AM ET" (the year only when it is not this year); a window known only by its date has no time
  function shortWhen(dl) {
    if (!dl || !dl.date) return "—";
    try {
      var d = etParts(dl.date, { month: "short", day: "numeric" }), y = etParts(dl.date, { year: "numeric" }).year, ty = etParts(Date.now(), { year: "numeric" }).year;
      var base = d.month + " " + d.day + (y !== ty && !(dl.daysUntil != null && dl.daysUntil <= 330) ? ", " + y : "");   // the year only when it is a year or more away
      if (!exactWindow(dl)) return base;
      var h = etParts(dl.date, { hour: "numeric", minute: "2-digit" });
      return base + ", " + h.hour + (h.minute === "00" ? "" : ":" + h.minute) + " " + (h.dayPeriod || "") + " ET";
    } catch (e) { return fmtWhen(dl); }
  }
  function nextLine(nx) {
    if (!nx) return "";
    var dl = nx.dl, when = soon(dl) ? dueText(dl) : shortWhen(dl) + (dl.daysUntil != null ? " · " + daysText(dl.daysUntil) : "");
    return when + " · " + nx.n + (nx.n === 1 ? " action" : " actions");
  }
  function nextHtml(S, nx) {
    if (!nx) return "";
    return '<div class="cxnxl">' + nx.items.map(function (x) {
      var d = x.o.dl, w = soon(d) ? dueText(d) : fmtWhen(d);
      return '<button class="cxnr" data-act="card" data-pid="' + esc(x.p.id) + '" data-tab="contract" aria-label="' + esc(x.o.label + " " + x.p.name + ", " + w) + '"><span class="cxnn">' + esc(x.p.name) + "</span><span>" + esc(x.o.label) + " · " + esc(w) + "</span></button>";
    }).join("") + "</div>";
  }
  // ---- the player profile's ONE Actions box (Keith 2026-11-29, with a screenshot of Drop in Actions and MYM in a separate "Open now" card: "I
  // wanted to see one box for action for example Drop & MYM"). views.js actionsBlock puts these beside the roster moves. Each open contract action
  // is a button with its deadline for the signed-in owner when it can be done here; otherwise one line saying it is open and until when.
  function profileActions(S, p) {
    var none = { items: [], note: "" };
    if (!p || p.status === "fa" || !p.franchiseId) return none;
    var inp = inputs(S);
    if (inp.state === "loading") return { items: [], note: '<div class="ex" aria-busy="true">Checking contract actions…</div>' };
    if (inp.state === "error") return { items: [], note: '<div class="ex">Couldn’t check contract actions. <button class="link" data-act="cxretry">Try again</button></div>' };
    install(S, inp);
    var own = !!S.submitMode && mine(S, p);
    var open = openFor(S, p, p.franchiseId), live = open.filter(function (o) { return !isClosed(o.dl); });
    var shut = closedFor(S, p, p.franchiseId, open).concat(open.filter(function (o) { return isClosed(o.dl); })).map(function (o) {
      return '<div class="cxpi"><span><b>' + esc(o.label) + "</b> · Closed</span><small>" + esc("Cutoff was " + fmtWhen(o.dl) + ".") + "</small>" + (sentHold(S, p) ? "<small>" + esc(sentLine(S, p)) + "</small>" : "") + "</div>";
    });
    return { note: "", items: live.map(function (o) {
      watch(S, o.dl);
      var due = o.dl && o.dl.date && soon(o.dl) ? dueText(o.dl) : "";
      var when = due ? due : o.dl && o.dl.date ? "until " + fmtWhen(o.dl) + (o.dl.daysUntil != null ? " · " + daysText(o.dl.daysUntil) : "") : "";
      var held = sentHold(S, p);
      var go = own && S.contractWrites !== false && !held && (o.key === "mym" || (o.key === "extend" && extOptions(p).length));   // R33: never where contract writes are off
      // Keith 2026-11-29: "no reason ... to make the buttons that large and take up 2 rows": one compact button, the days left inline; the date is in its label
      var left = o.dl && o.dl.date && o.dl.daysUntil != null ? dueText(o.dl) : "";
      var note = S.cxRecheckNote && S.cxRecheckNote.pid === p.id ? "<small>" + esc(S.cxRecheckNote.text) + "</small>" : "";
      // #1577: his owner's Extend asks the worker once (lib/ownerext.js); only its enabled: true replaces what follows with the worker's own flow
      if (o.key === "extend" && own && S.oxUi) {
        S.oxUi.want(S, p);
        if (S.oxUi.serverOn(S, p)) return '<button class="btn pri cxpb" data-act="oxext" data-v="' + esc(p.id) + '" aria-label="' + esc(o.label + " " + p.name + (when ? ", " + when : "")) + '">' + esc(o.label) + (left ? " · " + esc(left) : "") + "</button>";
        // while the answer is on its way, say so (never the "no price" line, which is about today's flow)
        if (S.oxUi.checking && S.oxUi.checking(S, p)) return '<div class="cxpi" aria-busy="true"><span><b>' + esc(o.label) + "</b>" + openWords(when, due) + "</span><small>Getting his extension price…</small></div>";
      }
      // #1607: his owner's MYM asks the worker once (lib/ownermym.js); only its enabled: true replaces what follows with the worker's own flow
      if (o.key === "mym" && own && S.omUi && !held) {   // Codex MAT-1: a classic MYM still on its way keeps today's flow (its Check status)
        S.omUi.want(S, p);
        if (S.omUi.serverOn(S, p)) return '<button class="btn pri cxpb" data-act="ommym" data-v="' + esc(p.id) + '" aria-label="' + esc(o.label + " " + p.name + (when ? ", " + when : "")) + '">' + esc(o.label) + (left ? " · " + esc(left) : "") + "</button>";
        if (S.omUi.checking && S.omUi.checking(S, p)) return '<div class="cxpi" aria-busy="true"><span><b>' + esc(o.label) + "</b>" + openWords(when, due) + "</span><small>Checking his Mid-Year Multi…</small></div>";
      }
      if (go) return '<button class="btn pri cxpb" data-act="' + (o.key === "mym" ? "cxmym" : "cxext") + '" data-v="' + esc(p.id) + '" aria-label="' + esc(o.label + " " + p.name + (when ? ", " + when : "")) + '">' + esc(o.label) + (left ? " · " + esc(left) : "") + "</button>" + note;
      // #1572 (Keith's phone review, Kirk Cousins): three separate facts, never folded into one: WHY the action is open (the window rule that
      // applies to him, from the shared window module), whether a price exists for him (the worker's extension options; none is ever made up),
      // and what THIS copy can do (the review copy sends nothing; Beta sends no contract writes yet). The owner sees all three; others the first two.
      var facts = [], noPrice = o.key === "extend" && !extOptions(p).length;
      if ((o.key === "extend" || o.key === "mym") && o.dl && o.dl.basis) facts.push(basisWords(o.dl.basis));
      if (noPrice) facts.push("No extension price for him yet, so it can’t be sent from here.");
      if (held && (o.key === "extend" || o.key === "mym")) facts.push(sentLine(S, p));
      // #1572 Codex (MAT-1): an outcome that is UNKNOWN (no answer, or a send cut off) can be checked against MFL; if MFL still shows the same
      // contract, the hold is released and the same request may be sent again (an identical resend changes nothing more on the worker)
      var hx = held ? sentOf(S, p) : null, recheck = own && hx && (hx.state === "unconfirmed" || hx.state === "sending") && (o.key === "extend" || o.key === "mym");
      var resend = recheck && o.key === "extend" && hx.kind === "extend" && hx.payload && S.cxResendOk && S.cxResendOk[p.id] === true;
      if (S.writes === false) facts.push("This review copy can’t send anything.");
      else if (own && !noPrice) facts.push("Use Front Office for now.");
      return '<div class="cxpi"><span><b>' + esc(o.label) + "</b>" + openWords(when, due) + "</span>" + facts.map(function (f) { return "<small>" + esc(f) + "</small>"; }).join("") +
        (S.writes !== false && own && !noPrice && S.foUrl ? '<a class="link cxfo" href="' + esc(S.foUrl) + '" target="_blank" rel="noopener noreferrer">Open Front Office ↗</a>' : "") +   // site review A-03
        (recheck ? '<button class="link" data-act="cxrecheck" data-v="' + esc(p.id) + '">Check MFL</button>' : "") +
        (resend ? '<button class="link" data-act="cxresend" data-v="' + esc(p.id) + '">Send the same request again</button>' : "") + note + "</div>";
    }).concat(shut) };
  }

  // ---- Extend (R17b, Keith 2026-11-29 "Yes"): the worker's options for him, reshaped by the Front Office mirror (shared/front_office_extend.pure.js:
  // normalizeExtensionPreviewRows, then applyExtensionOptionReshape against his live contract, exactly as today's phone app does), a before/after
  // review, then one write. Only the signed-in owner's own player. A player with no option rows gets no price: never one made up here.
  function EXT() { return root.UPS_FRONT_OFFICE_EXT || null; }
  function extOptions(p) {
    var E = EXT(); if (!E || !p) return [];
    return (E.applyExtensionOptionReshape(E.normalizeExtensionPreviewRows(p.extPreviews || []), rowOf(p)) || []).filter(Boolean);
  }
  function mine(S, p) { return !!(S.me && S.me.signedIn && p && S.me.fid === p.franchiseId); }
  // the salary by year an option writes, read from its own contract text (display only; the payload sends the text itself)
  function yearsOf(info) {
    var out = [], re = /Y(\d+)\s*-\s*([0-9]+(?:\.[0-9]+)?)K?/gi, m;
    while ((m = re.exec(s(info)))) out.push({ y: int(m[1]), k: Number(m[2]) });
    return out;
  }
  function kText(n) { return n == null || !isFinite(n) ? "—" : "$" + (Math.round(n * 10) / 10).toString().replace(/\.0$/, "") + "K"; }
  function gtdOf(info) { var m = /GTD:\s*([0-9]+(?:\.[0-9]+)?)K?/i.exec(s(info)); return m ? Number(m[1]) : null; }
  // ---- the LOADED 2-year extension (Keith 2026-11-29: "I should be able to Load the 2 yr extension"; canon §C4: Ext2 may be FL or BL, each
  // extension year at least 20% of the extension total, counts toward the 5-loaded cap). The rules are the Front Office mirror's own
  // (loadedExtensionConstraints / buildLoadedExtensionOption / validateLoadedExtensionYears) over the flat 2-year option's escalated AAV, and the
  // cap is the phone app's loadedContractCount over the shared classifier, failing closed when the count can't be trusted.
  // ONE deliberate difference from today's apps: their loaded contract text drops the "Ext:" history segment that the flat options carry (desktop
  // and phone build it without one, and the worker only reads Ext: from the text it is sent), so the extending team is lost and the
  // can't-extend-twice rule can't see it. Here the Ext: segment of the worker's own 2-year option for him is carried onto the loaded text. Keith's
  // ruling on this is asked on #1546 before any loaded write.
  function MYAC() { return root.UPS_M_FO_MYAC || null; }
  function twoYearFlat(opts) { return opts.filter(function (o) { return o.yearsToAdd === 2 && o.loadedIndicator === "NONE"; })[0] || null; }
  // Canon §C4 limits the roster that RESULTS from the extension to 5 loaded contracts. The player being extended is counted as what he becomes
  // (loaded), never as what he is now, so replacing his own loaded contract with a loaded extension doesn't count him twice (Codex #1546 MAT-1).
  // The others must all be classifiable; an unknown classification still refuses.
  function resultingLoaded(M, rows, pid) {
    var others = rows.filter(function (r) { return String(r.id) !== String(pid); });
    var c = M.loadedContractCount(others);
    if (c.unavailable) return { ok: false, why: "Can’t check your loaded contracts right now." };
    if (c.count + 1 > M.LOADED_MAX) return { ok: false, why: "You have the most loaded contracts allowed (" + M.LOADED_MAX + "). Trade or cut one first." };
    return { ok: true, count: c.count + 1, max: M.LOADED_MAX };
  }
  function loadedCap(S, p) {
    var M = MYAC(), t = S.model.teams.filter(function (x) { return x.id === p.franchiseId; })[0];
    if (!M || !t) return { ok: false, why: "Can’t check your loaded contracts right now." };
    return resultingLoaded(M, t.players.map(rowOf), p.id);
  }
  function loaded(S, p, y2) {
    var E = EXT(), two = twoYearFlat(extOptions(p));
    if (!E || !two || !(Number(two.futureAav) >= 1000)) return null;
    var c = E.loadedExtensionConstraints(rowOf(p), two.futureAav);
    var y = y2 == null ? c.futureAav : y2, o = E.buildLoadedExtensionOption(c, y);
    var err = E.validateLoadedExtensionYears(o.yrs[1], o.yrs[2], c.minExtYear);
    var ext = /(?:^|\|)\s*(Ext:\s*[^|]*)/i.exec(s(two.contractInfo));
    if (ext) o.contractInfo += "|" + ext[1].trim();
    return { c: c, y2: o.yrs[1], option: o, err: err };
  }
  // Keith 2026-11-29: "Prefer to have the person enter the number". The owner types 2027 in whole thousands ("23" or "23000"); anything else
  // is no number at all (the sheet says so and offers nothing to send). Typing redraws only the part below the box (loadedOut), so the box
  // keeps focus.
  function parseK(v) {
    var x = s(v).replace(/[$,\s]/g, "").replace(/k$/i, "");
    if (!/^\d{1,7}$/.test(x)) return null;
    var n = parseInt(x, 10);
    return n < 1000 ? n * 1000 : n;
  }
  function baTable(S, p, pick, X, go) {
    go = go || { act: "cxextgo", label: "Extend " + p.name };
    var season = S.model.season, diff = (Number(pick.salaryToSend) || 0) - (Number(p.salary) || 0);
    var rows = [["Contract type", s(p.type) || "—", pick.contractStatus], ["Years left", String(p.years || 0), String(pick.contractLength)],
      [season + " salary", F.money(p.salary), F.money(pick.salaryToSend)], ["Contract", s(p.special) || "—", pick.contractInfo]];
    return '<div class="lbl">Before and after</div><div class="cxba" role="table" aria-label="Before and after">' +
      '<div role="row" class="cxbh"><span role="columnheader"></span><span role="columnheader">Now</span><span role="columnheader">After</span></div>' +
      rows.map(function (r) { return '<div role="row"><span role="rowheader">' + esc(r[0]) + '</span><span role="cell">' + esc(r[1]) + '</span><span role="cell"><b>' + esc(r[2]) + "</b></span></div>"; }).join("") + "</div>" +
      '<div class="ex">' + (diff === 0 ? "No change to this season’s cap." : "This season’s cap changes by " + esc(F.money(diff)) + ".") + "</div>" +
      '<button class="btn pri blk" data-act="' + go.act + '"' + (X.busy ? " disabled" : "") + ">" + (X.busy ? "Sending…" : esc(go.label)) + "</button>";
  }
  // everything under the typed box: 2028, the label, the floor, any problem, then the review and the button (only when the numbers are valid)
  function loadedOut(S, p) {
    var X = S.cx.ext, season = S.model.season, cap = loadedCap(S, p);
    if (!cap.ok) return '<div class="ex cxerr">' + esc(cap.why) + "</div>";
    if (X.y2 === null && X.y2txt != null) return '<div class="ex cxerr">Enter ' + (season + 1) + " in thousands, like 23.</div>";
    var L = loaded(S, p, X.y2); if (!L) return "";
    var out = '<div class="cxo"><span>' + (season + 2) + " (fills in)</span><span>" + esc(F.money(L.option.yrs[2])) + "</span></div>" +
      '<div class="cxo"><span>Contract type</span><span>' + esc(L.option.contractStatus) + "</span></div>" +
      (L.err ? '<div class="ex cxerr">' + esc(L.err) + "</div>" : "");
    if (L.err) return out;
    return out + baTable(S, p, { contractStatus: L.option.contractStatus, contractLength: L.option.contractLength, salaryToSend: L.option.salaryToSend, contractInfo: L.option.contractInfo }, X);
  }
  // ---- MYM (R17c, Keith 2026-11-29 "Next"; canon §C3): 2 or 3 years at the SAME salary, flat, never loaded. The contract text, the sub-type and
  // the payload are the phone app's MYM mirror (shared/front_office_mym.pure.js), unchanged. The worker sets the status (Vet-MYM or Rookie-MYM)
  // and checks the 14-day window and the 4-per-season cap; the sheet shows the window from the shared rule.
  function MYMX() { return root.UPS_M_FO_MYM || null; }
  function mymOption(S, p, years) {
    var M = MYMX(); if (!M) return null;
    var acq = root.UPS_MOBILE && root.UPS_MOBILE.data ? root.UPS_MOBILE.data.acquisitionForPlayer(p.franchiseId, p.id) : null;
    var c = M.buildMymContract(p.salary, years, M.mymSubType(p.type, acq ? acq.label : ""));
    return { c: c, err: M.validateMym(c.perYear, years), acq: acq };
  }
  function mymStatus(p) { return /rookie/i.test(s(p.type)) ? "Rookie-MYM" : "Vet-MYM"; }
  function mymSheet(S, X, p, head) {
    var season = S.model.season, inp = inputs(S);
    var out = head + '<div class="top"><h3>MYM ' + esc(p.name) + '</h3><button class="btn" data-act="cxextno">Close</button></div>' +
      '<div class="ex">Now: ' + esc(s(p.type) || "Contract") + " · " + (p.years || 0) + (p.years === 1 ? " year left" : " years left") + " · " + esc(F.money(p.salary)) + " this season</div>";
    if (inp.state !== "ok") return out + '<div class="card"><b>The MYM window can’t be checked right now.</b></div></div></div>';
    install(S, inp);
    var dl = deadlineFor(S, rowOf(p), p.franchiseId, "mym");
    if (closedNow(S, p, "mym") && !X.busy) return out + '<div class="card" role="status"><b>Closed</b>' + (dl && dl.date ? '<div class="ex">Cutoff was ' + esc(fmtWhen(dl)) + ".</div>" : "") + "</div></div></div>";
    out += '<div class="ex">' + (dl && dl.date ? (soon(dl) ? esc(dueText(dl)) : "Open until " + esc(fmtWhen(dl)) + (dl.daysUntil != null ? " · " + esc(daysText(dl.daysUntil)) : "")) + ". " : "") + "Same salary each year. Up to 4 MYMs a season.</div>";
    out += '<div class="lbl">Choose</div><div class="cxopts" role="group" aria-label="MYM length">' + [2, 3].map(function (n) {
      var o = mymOption(S, p, n); if (!o) return "";
      return '<button class="cxopt" data-act="cxopt" data-v="' + n + '" aria-pressed="' + (X.opt === n) + '"><b>' + n + " years</b> " + esc(mymStatus(p)) +
        "<span>" + yearsOf(o.c.contractInfo).map(function (x) { return (season + x.y - 1) + " " + kText(x.k); }).join(" · ") + "</span><span>Total " + esc(F.money(o.c.tcv)) + " · Guaranteed " + esc(F.money(o.c.gtd)) + "</span></button>";
    }).join("") + "</div>";
    var pick = X.opt === 2 || X.opt === 3 ? mymOption(S, p, X.opt) : null;
    if (!pick) return out + "</div></div>";
    if (pick.err) return out + '<div class="ex cxerr">' + esc(pick.err) + "</div></div></div>";
    return out + baTable(S, p, { contractStatus: mymStatus(p), contractLength: X.opt, salaryToSend: pick.c.perYear, contractInfo: pick.c.contractInfo }, X, { act: "cxextgo", label: "MYM " + p.name }) + "</div></div>";
  }
  function mymPayload(S, cfg, p, years) {
    var M = MYMX(), o = mymOption(S, p, years); if (!M || !o || o.err) return null;
    var t = S.model.teams.filter(function (x) { return x.id === p.franchiseId; })[0];
    return M.buildMymPayload({ leagueId: cfg.leagueId, year: cfg.season, contract: o.c, rosterRow: rowOf(p), pid: p.id, playerName: p.rawName, fid: p.franchiseId,
      franchiseName: t ? t.name : "", position: p.rawPos, acquisitionDate: o.acq ? o.acq.date : "", acquisitionType: o.acq ? o.acq.label : "", dryRun: false, commishOverride: false });
  }
  function extSheet(S) {
    var X = S.cx && S.cx.ext, p = X && S.model && S.model.byId[X.pid];
    var head = '<div class="layer"><div class="scrim" data-act="cxextno"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="Extend a contract" tabindex="-1"><div class="grab"></div>';
    if (!p || !mine(S, p)) return head + '<div class="top"><h3>Extend</h3><button class="btn" data-act="cxextno">Close</button></div><div class="ex">Only his owner can extend him.</div></div></div>';
    if (X.kind === "mym") return mymSheet(S, X, p, head);
    var season = S.model.season, opts = extOptions(p), pick = X.opt != null && X.opt !== "L" ? opts[X.opt] : null;
    var out = head + '<div class="top"><h3>Extend ' + esc(p.name) + '</h3><button class="btn" data-act="cxextno">Close</button></div>' +
      '<div class="ex">Now: ' + esc(s(p.type) || "Contract") + " · " + (p.years || 0) + (p.years === 1 ? " year left" : " years left") + " · " + esc(F.money(p.salary)) + " this season</div>";
    if (!opts.length) return out + '<div class="card"><b>No extension price for him yet.</b></div></div></div>';
    // Keith 2026-11-29: "make sure you check the loaded contract counts before allowing a loaded extension". The count shows on the choice
    // itself, and the choice is off at the cap or when the count can't be trusted; app.js counts again from a fresh MFL read before sending.
    var two = twoYearFlat(opts), cap = two ? loadedCap(S, p) : null;
    out += '<div class="lbl">Choose</div><div class="cxopts" role="group" aria-label="Extension length">' + opts.map(function (o, i) {
      var ys = yearsOf(o.contractInfo).map(function (x) { return (season + x.y - 1) + " " + kText(x.k); }).join(" · ");
      return '<button class="cxopt" data-act="cxopt" data-v="' + i + '" aria-pressed="' + (X.opt === i) + '"><b>' + (o.yearsToAdd === 2 ? "2 more years" : "1 more year") + "</b> " + esc(o.contractStatus) +
        "<span>" + esc(ys) + "</span><span>Total " + esc(F.money(o.tcv)) + (gtdOf(o.contractInfo) != null ? " · Guaranteed " + esc(kText(gtdOf(o.contractInfo))) : "") + "</span></button>";
    }).join("") + (two ? '<button class="cxopt" data-act="cxopt" data-v="L" aria-pressed="' + (X.opt === "L") + '"' + (cap.ok ? "" : " disabled") + '><b>2 more years, loaded</b> Vet-Ext2-FL or -BL' +
      "<span>You set " + (season + 1) + "; " + (season + 2) + " fills in. Same total.</span>" +
      "<span>" + (cap.ok ? "Your loaded contracts after this: " + cap.count + " of " + cap.max + "." : esc(cap.why)) + "</span></button>" : "") + "</div>";
    if (X.opt === "L") {
      if (!cap || !cap.ok) return out + "</div></div>";
      var L = loaded(S, p, X.y2 == null ? null : X.y2);
      if (!L) return out + '<div class="card"><b>No 2-year price for him, so it can’t be loaded.</b></div></div></div>';
      var shown = X.y2txt != null ? X.y2txt : String(L.c.futureAav / 1000);
      return out + '<div class="lbl">Set the years</div><div class="card cxld">' +
        '<div class="cxo"><span>' + season + " (stays)</span><span>" + esc(F.money(L.option.yrs[0])) + "</span></div>" +
        '<label class="cxin" for="cxy2"><span><b>' + (season + 1) + '</b></span><span class="cxinw">$<input id="cxy2" type="text" inputmode="numeric" autocomplete="off" maxlength="7" value="' + esc(shown) + '" aria-describedby="cxldh">K</span></label>' +
        '<div class="ex" id="cxldh">' + esc(kText(L.c.minExtYear / 1000)) + " to " + esc(kText((L.c.extensionTotal - L.c.minExtYear) / 1000)) + ", in thousands.</div>" +
        '<div id="cxldout">' + loadedOut(S, p) + "</div></div></div></div>";
    }
    if (!pick) return out + "</div></div>";
    return out + baTable(S, p, pick, X) + "</div></div>";
  }
  // the payload, built by the Front Office mirror (never here); dry_run 0, no commissioner override
  function extPayload(S, cfg, p, option) {
    var E = EXT(); if (!E || !option) return null;
    var t = S.model.teams.filter(function (x) { return x.id === p.franchiseId; })[0];
    return E.buildExtensionPayload({ leagueId: cfg.leagueId, year: cfg.season, option: option, rosterRow: rowOf(p), pid: p.id, playerName: p.rawName,
      fid: p.franchiseId, franchiseName: t ? t.name : "", position: p.rawPos, dryRun: false, commishOverride: false });
  }
  // a team's loaded count from a fresh MFL roster read (app.js asks for one right before a loaded extension is sent)
  function capFromRows(rows, pid) {
    var M = MYAC(); if (!M) return { ok: false, why: "Can’t check your loaded contracts right now." };
    if (!pid || !rows.some(function (r) { return String(r.id) === String(pid); })) return { ok: false, why: "He isn’t on your roster on MFL right now." };
    return resultingLoaded(M, rows, pid);
  }
  return { dueText: dueText, closedNow: closedNow, mymPayload: mymPayload, parseK: parseK, loadedOut: loadedOut, capFromRows: capFromRows, loaded: loaded, loadedCap: loadedCap, extOptions: extOptions, extSheet: extSheet, extPayload: extPayload, fresh: fresh, teamActions: teamActions, limitsFor: limitsFor, limitsHtml: limitsHtml, nextLine: nextLine, nextHtml: nextHtml, openFor: openFor, profileActions: profileActions, inputs: inputs, ladderFrom: ladderFrom, eligible: eligible, deadlineFor: deadlineFor, install: install, rowOf: rowOf, fmtDate: fmtDate, fmtWhen: fmtWhen, markSent: markSent, clearSent: clearSent, sentHold: sentHold, sentOf: sentOf, holdShared: holdShared, sentLine: sentLine };
});
