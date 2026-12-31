/* UPS 2027 Preview 0: the controller. Loads the public reads, draws the screens, handles taps.
   The only things stored on the phone are two display choices (skin, position colors) and the last team viewed. */
(function () {
  "use strict";
  var U = window.UPS2027, cfg = window.UPS2027_CONFIG;
  var appEl = document.getElementById("app");
  // Recorded-data mode (config.js: data "recorded", the committed default): every read is answered from the snapshot bundled with the page
  // (recorded_data.js), by lib/recorded.js, and nothing is requested. `recordedInfo` carries the snapshot's time for the marker at the top.
  var recordedFeed = null, recordedInfo = null;
  if (cfg.data === "recorded") {
    var bundle = window.UPS2027_RECORDED;
    recordedFeed = U.recorded ? U.recorded.createFetch(bundle) : null;
    var recAt = bundle && bundle.meta ? bundle.meta.recordedAt : "";
    recordedInfo = { at: String(recAt || ""), label: U.format.etRecorded(recAt) || "at a time that could not be read", later: "", box: "" };
    // R7: the parts recorded after the league data (game stats, season totals, projections) and their own capture window, from meta.parts
    var parts = bundle && bundle.meta && Array.isArray(bundle.meta.parts) ? bundle.meta.parts.slice(1) : [];
    var lo = null, hi = null;
    parts.forEach(function (pt) {
      if (pt && pt.from && (lo === null || Date.parse(pt.from) < Date.parse(lo))) lo = pt.from;
      if (pt && pt.to && (hi === null || Date.parse(pt.to) > Date.parse(hi))) hi = pt.to;
      if (pt && pt.label === "game stats") recordedInfo.box = U.format.etRange(pt.from, pt.to, true);
    });
    if (lo && hi) recordedInfo.later = U.format.etRange(lo, hi, false);
  }
  // The page's one fetch. It is the loader's only way out, and it refuses outright while Sample mode is on (a third guard,
  // behind the two in loadCore/loadPenalty). In recorded mode it answers from the snapshot and NEVER reaches the network, even when the snapshot
  // is missing (the read then fails like any other failed read). Any data mode but the two known ones is refused. The build scan allows exactly the one
  // network line below and no other reference to fetch.
  function guardedFetch(url, opts) {
    if (S.sample.on) return Promise.reject(new Error("Sample mode: no requests are made"));
    if (cfg.data === "recorded") return recordedFeed ? recordedFeed(url, opts) : Promise.reject(new Error("The recorded data did not load"));
    if (cfg.data !== "live") return Promise.reject(new Error("Unknown data mode: no request is made"));
    return window.fetch(url, opts);
  }
  // The server's time for the lineup locks (site/shared/lineup_flex.js lockClock): data.js sets it from every answer about the lineup week.
  var lockClock = window.UPS_LINEUP_FLEX ? window.UPS_LINEUP_FLEX.lockClock() : { sync: function () {}, now: function () { return null; }, age: function () { return Infinity; } };
  var loader = U.data.createLoader(cfg, guardedFetch); loader.clock = lockClock;
  var known = {}; // photo addresses that already loaded this visit
  var gen = 0; // bumped whenever Sample mode changes or a load starts, so a read that finishes late is dropped
  // Site review C-25: the league read is refreshed in the background when the owner comes back after REFRESH_MS. coreGen numbers each league
  // read; a background one bumps gen only when its answer is applied, so a background read that fails cancels nothing already on its way.
  var coreGen = 0, REFRESH_MS = 5 * 60 * 1000;

  function pref(k, d) { try { var v = localStorage.getItem("ups2027-p0-" + k); return v === null ? d : v; } catch (e) { return d; } }
  function setPref(k, v) { try { localStorage.setItem("ups2027-p0-" + k, v); } catch (e) { /* private window or blocked storage: the choice just is not remembered */ } }

  var S = {
    clock: lockClock, model: null, load: { core: "loading", coreNotes: [], error: "" }, penalty: { state: "idle" },
    teamId: pref("team", ""), tab: "team", sub: "roster", view: "lineup", open: {}, flags: {},
    wk: null, // the week on screen; null means the current lineup week. Only a past week ever changes it (view-only)
    intel: { status: null, mu: {}, wk: {}, scores: {}, sched: {}, players: null, seasons: {} }, // reads added in R2/R3/PR B, by their own address: injury status, NFL games and team history, weekly lineups, weekly player scores, NFL schedules, MFL’s complete player list (positions, clubs and names)
    ct: { f: "all", l: "all", s: "exp", y: 0, d: 1, open: {}, hist: {}, bd: false, cat: {}, ns: false }, // Team › Contracts: which group; the salary structure filter (R9); the sort (exp | sal | pos | name), which Contract histories are open (R9), its salary year (0 to 2) and direction (1 or -1); which rows are open; the cap Breakdown, an open adjustment category, the next-season row
    ns: { state: "idle" }, // next season's recorded cut charges and fines (PR A): read only when the next-season row is opened
    pf: { open: {}, cmp: null }, // Team › Performance (starter scoring): which positions are open
    plans: {}, planPick: null, planFor: null, submitMode: !!(U.submit && cfg.data === "live"), me: null, submit: null, leave: null, // R13 F3: the Test target's lineup submit (lib/submit.js), the signed-in team, the last submit, a held navigation // R12: Lineup planner plans by team ({ week, base, draft }), in this page's memory only: never stored, never sent; the slot whose choices are open
    careerOn: cfg.data !== "recorded", // parity item 7: the Breakdown's Career tab asks the Worker for past seasons; the recorded preview has none to ask
    profile: null, sheet: null, skin: pref("skin", "system"), vib: pref("vib", "1"), build: cfg.build,
    requestLog: loader.log, requestSummary: loader.summary(), recorded: recordedInfo, // recorded: null in live mode, else { at, label } for the marker, Help and About
    sample: U.sample.create(), // Sample mode: client-only, labeled, off at every start (it is never stored)
    // League › Standings (#1503): what is on screen (sub-tab, Season | Week, the Season view, the week, which rows are open, the team of an open detail,
    // the breakdown view) and its reads + model (S.lgd: the standings and the league schedule by holder, the model built from them, weeks re-read once)
    lg: { sub: "race", per: "season", cset: "pts", wk: null, open: {}, team: null, brk: "pos" },
    lgd: { st: null, fs: null, model: null, sig: "", reread: {} }
  };
  // Trades v1 (Keith 2026-11-26 "go trades v1"): League › Trades, Test target only (lib/trades.js draws it, lib/submit.js sends it)
  S.tradesUi = S.submitMode && U.trades ? U.trades : null;
  S.tr = S.tradesUi ? Object.assign(U.trades.fresh(), { league: String(cfg.leagueId), season: String(cfg.season) }) : null;
  // Market R14 (Keith 2026-11-28): Market, Test target only (lib/market.js draws it, lib/submit.js reads and sends it)
  S.marketUi = S.submitMode && U.market ? U.market : null;
  S.mk = S.marketUi ? U.market.fresh() : null;
  // Scores R15 (Keith 2026-11-28): Home's Live scoring card and League › Scores (Test target only; the numbers are site/shared/live_scoring.js)
  S.scoresUi = S.submitMode && U.scores && window.UPSLive ? U.scores : null;
  S.sc = S.scoresUi ? U.scores.fresh() : null;
  if (S.sc) S.tab = "home";   // Keith 2026-12-03 ("The app should open up to the homepage not to team"): where Home exists, the app opens on it
  S.scheduleUi = S.scoresUi && U.schedule ? U.schedule : null;   // League › Schedule (Keith 2026-11-28), Test target only
  S.sk = S.scheduleUi ? U.schedule.fresh() : null;
  S.txUi = S.scoresUi && U.transactions ? U.transactions : null;   // League › Transactions (Keith 2026-11-28), Test target only
  S.tx = S.txUi ? U.transactions.fresh() : null;
  // the Beta target (Keith 2026-11-29) runs on the production worker, which doesn't have the NFL scores/stats, news, depth or scoring-settings
  // routes yet (cfg.nflRoutes false): those screens stay off until it does. The Test target has them.
  S.nflRoutes = cfg.nflRoutes !== false;
  // Keith 2026-12-03 ("News"): player news and depth charts have their own switch, on where the worker has /api/nfl-news, /api/nfl-depth and
  // /api/nfl-reported (the production worker since that release); NFL scores, game stats and scoring settings stay with nflRoutes
  S.newsRoutes = S.nflRoutes || cfg.newsRoutes === true;
  S.beta = cfg.mode === "beta";
  // R33 (Keith 2026-12-02): Extend and MYM send nothing where the config turns contract writes off (the Beta, until the security release's final
  // permissions and submission behavior are known). Their chips stay view only and open the player's Contract tab, as before R17b.
  S.contractWrites = cfg.contractWrites !== false;
  // #1572 review (Keith 2026-12-02): writes false makes the WHOLE page view only (the Beta review copy; never the live Beta): it never signs in,
  // lib/submit.js refuses every write request, and the banner and sign-in prompts say so.
  S.writes = cfg.writes !== false;
  if (!S.writes && U.format && U.format.setViewOnly) U.format.setViewOnly(true);
  S.threeRespond = cfg.threeRespond !== false;   // 3-team partners answer in the app only where the worker has the respond route on (production: off until Keith rules; Discord buttons answer)
  S.rsUi = S.scoresUi && U.research && S.newsRoutes ? U.research : null;   // player news and depth charts (Keith 2026-11-29 "Player card + Market"; on the Beta since 12-03)
  S.rs = S.rsUi ? U.research.fresh() : null;
  // Contracts R17a (Keith 2026-11-29 "Contracts - Chips and Actions Chips"): the action chips on Team › Contracts and the open-action line on a
  // player's Contract tab, live targets only, view only. Needs MFL's transactions (acquisitions), so it rides on the Transactions read.
  S.cxUi = S.txUi && U.contractsHub && window.UPS_FRONT_OFFICE_ACTIONS ? U.contractsHub : null;
  S.cx = S.cxUi ? U.contractsHub.fresh() : null;
  // #1577: the owner's own extension through the worker (lib/ownerext.js), only where config.ownerExtension is true (the Test target) and never on
  // a view-only copy. Extend asks the worker first; only its explicit enabled: true switches to the server's flow, anything else keeps Extend as it was.
  S.oxUi = S.cxUi && S.writes && cfg.ownerExtension === true && U.ownerExt && U.submit && U.submit.extensionOptions ? U.ownerExt : null;
  S.oxOn = !!S.oxUi;
  // off-season plan item 2 (#1503): the owner's own MYM through the worker (#1607), like Extend above (config ownerMym)
  S.omUi = S.cxUi && S.writes && cfg.ownerMym === true && U.ownerMym && U.submit && U.submit.mymOptions ? U.ownerMym : null;
  S.omOn = !!S.omUi;
  S.om = S.omUi ? U.ownerMym.fresh() : null;
  S.ox = S.oxUi ? U.ownerExt.fresh() : null;
  var OXC = S.oxUi ? U.ownerExt.controller({ S: S, cfg: cfg, submit: U.submit, held: function () { return copyHeld(); }, render: function (k) { render(k); }, reload: function () { S.profile = null; S.penalty = { state: "idle" }; loadCore(); } }) : null;
  var OMC = S.omUi ? U.ownerMym.controller({ S: S, cfg: cfg, submit: U.submit, held: function () { return copyHeld(); }, render: function (k) { render(k); }, reload: function () { S.profile = null; S.penalty = { state: "idle" }; loadCore(); } }) : null;
  // Players (R22, Keith 2026-11-30 "go"): search every player and the season's leaders, from the 🔍 in every heading; live targets only
  S.fdUi = S.submitMode && U.finder ? U.finder : null;
  S.fd = S.fdUi ? U.finder.fresh() : null;
  S.rulesUi = S.fdUi && U.rules ? U.rules : null;   // Rules (R24, Keith 2026-11-30): 🔍 › Rules, the owner rulebook (no reads: it ships with the app)
  // League calendar (R23, Keith 2026-11-30 "go"): Home's League dates card and the Calendar sheet, from the worker's league dates; live targets only
  S.calUi = S.submitMode && U.calendar ? U.calendar : null;
  // Front Office (MFL home message 7, as site/team_operations links it): where contract actions the phone can't send yet are done (site review A-03)
  S.foUrl = "https://www48.myfantasyleague.com/" + encodeURIComponent(String(cfg.season)) + "/home/" + encodeURIComponent(String(cfg.leagueId)) + "?MODULE=MESSAGE7";
  // fix #5 (Keith 2026-12-08): the way in from a signed-out 2.0 is MFL's own league home, where "Switch to App View" opens 1.0; the sign-in flow is unchanged
  S.mflHomeUrl = "https://www48.myfantasyleague.com/" + encodeURIComponent(String(cfg.season)) + "/home/" + encodeURIComponent(String(cfg.leagueId));
  S.backSeen = pref("backhelp") === "1";
  // site review B-02: Market's drop picker uses the profile's own drop check (cut price, charge season, locked by kickoff)
  S.dropCheck = U.views && U.views.dropCheck ? U.views.dropCheck : null;
  // Built here from this league and the signed-in team, never taken from an answer.
  // MFL's Lineup Details for one team and one week: every save attempt with its time, readable without signing in (Keith 2026-12-07 link
  // review; the same address as worker/src/lineup_week.js mflLineupDetailsUrl, Classic and Game Day). MFL's lineup-entry page needs a
  // sign-in, and MFL's login drops the week and team, so the button never points there.
  function mflLineupDetailsUrl(fid, week) {
    return "https://www48.myfantasyleague.com/" + encodeURIComponent(String(cfg.season)) + "/options?L=" + encodeURIComponent(String(cfg.leagueId)) +
      "&O=210&FRANCHISE=" + encodeURIComponent(String(fid || "")) + "&W=" + encodeURIComponent(String(week || ""));
  }
  S.mflPlayerUrl = function (pid) { return "https://www48.myfantasyleague.com/" + encodeURIComponent(String(cfg.season)) + "/player?L=" + encodeURIComponent(String(cfg.leagueId)) + "&P=" + encodeURIComponent(String(pid)); };
  S.lgSub = "scores";

  // ---- display choices ----
  var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  function applySkin() {
    var skin = S.skin;
    if (skin === "system") skin = mq && mq.matches ? "dark" : "light";
    document.documentElement.setAttribute("data-skin", skin);
    document.documentElement.setAttribute("data-vib", S.vib === "0" ? "0" : "1");
  }
  if (mq && mq.addEventListener) mq.addEventListener("change", function () { if (S.skin === "system") applySkin(); });

  // ---- drawing ----
  function focusKey() {
    var a = document.activeElement;
    if (!a || !a.getAttribute || !appEl.contains(a)) return null;
    // Keith 2026-12-04 (phone): a dropdown is never focused again after the redraw its own choice causes. On iPhone, focusing the redrawn
    // <select> opens its picker again, so a choice looked like it hadn't taken. Buttons and tabs keep their focus as before.
    if (String(a.tagName || "").toUpperCase() === "SELECT") return null;
    var act = a.getAttribute("data-act");
    if (!act) return null;
    var sel = '[data-act="' + act + '"]';
    ["data-v", "data-g", "data-pid", "data-fid"].forEach(function (k) { var v = a.getAttribute(k); if (v != null) sel += "[" + k + '="' + v + '"]'; });
    return sel;
  }
  function searchCaret() {
    var a = document.activeElement;
    if (!a || (a.id !== "mkq" && a.id !== "fdq" && a.id !== "fdrq") || !appEl.contains(a)) return null;   // Market R14: its search box too
    var s = null, e = null; try { s = a.selectionStart; e = a.selectionEnd; } catch (x) { s = e = null; }
    return { id: a.id, s: s, e: e };
  }
  function restoreCaret(c) {
    var i = document.getElementById(c.id); if (!i || !i.focus) return;
    i.focus({ preventScroll: true });
    if (c.s != null) { try { i.setSelectionRange(c.s, c.e == null ? c.s : c.e); } catch (x) { /* type=search may refuse a range on some engines */ } }
  }
  // Site review C-04 (step 6): a Home open sends about 15 reads, and each one that landed redrew the whole app (photos, focus and scroll
  // restored each time). A read that lands now asks for ONE redraw in the next frame; reads landing together share it. A redraw for a tap
  // stays immediate, and also does the waiting one's work. Without requestAnimationFrame (a test harness), the next macrotask.
  var soon = false;
  function renderSoon() {
    if (soon) return;
    soon = true;
    var next = typeof window.requestAnimationFrame === "function" ? function (f) { window.requestAnimationFrame(f); } : function (f) { setTimeout(f, 0); };
    next(function () { if (soon) render(true); });
  }
  // Keith 2026-12-08: a page left open redraws when a contract deadline's wording changes (24 hours out, midnight ET, the cutoff)
  var cxTimer = null;
  function cxClock() {
    if (cxTimer) { clearTimeout(cxTimer); cxTimer = null; }
    if (S.cxClockAt) cxTimer = setTimeout(function () { cxTimer = null; render(true); }, Math.min(Math.max(S.cxClockAt - Date.now() + 200, 200), 2147000000));
  }
  function render(keepFocus) {
    soon = false;
    var scr = document.getElementById("scroll"), sheet = appEl.querySelector(".sheet");   // R8: #scroll is the scrolling area (heading, tabs, #screen)
    var scrTop = scr ? scr.scrollTop : 0, sheetTop = sheet ? sheet.scrollTop : 0, hadSheet = !!sheet, sheetName = sheet ? sheet.getAttribute("aria-label") : null;
    var again = keepFocus ? focusKey() : null; // a toggle or tab that was just tapped keeps keyboard focus after the redraw
    var typing = searchCaret(); // R8: a redraw while the owner is in "Search players" (data arriving, a sort tapped) keeps the box focused, cursor in place
    S.requestSummary = loader.summary();
    S.cxClockAt = 0;   // contract deadline wording on this screen sets when it next changes (lib/contracts_hub.js)
    // M4: a cap figure for a bid with a drop needs the cut prices, so they are asked for before it is drawn
    if (S.mk && S.model && S.penalty.state === "idle" && U.market && U.market.needsPrices(S)) loadPenalty(false);
    appEl.innerHTML = U.views.app(S);
    cxClock();
    var scr2 = document.getElementById("scroll"); if (scr2) scr2.scrollTop = scrTop;
    var sheet2 = appEl.querySelector(".sheet");
    // Keith 2026-11-30 ("the image jumps very frequently at the onset"): a redraw of a sheet that was already open (data arriving) does not
    // play its slide-up again; only a sheet that just opened (or a different one) slides up
    if (sheet2 && hadSheet && sheet2.getAttribute("aria-label") === sheetName) sheet2.classList.add("still");
    if (sheet2) { if (hadSheet) sheet2.scrollTop = sheetTop; if (!keepFocus || !hadSheet) sheet2.focus({ preventScroll: true }); }
    var fitPop = appEl.querySelector(".mkfit"); if (fitPop && fitPop.focus) fitPop.focus({ preventScroll: true });   // the won't-fit pop-up (bid sheet) takes focus
    if (again) { var f = appEl.querySelector(again); if (f && f.focus) f.focus({ preventScroll: true }); }
    if (typing && !sheet2) restoreCaret(typing);
    if (S.rev) revealAgain();
    // Standings › Week: the selected week's chip is brought into view in its sideways strip (Week 10 is off-screen at 320 px otherwise)
    var lwk = appEl.querySelector(".lgwkc [aria-pressed=\"true\"]");
    if (lwk && lwk.parentNode && lwk.parentNode.scrollWidth > lwk.parentNode.clientWidth) lwk.parentNode.scrollLeft = Math.max(0, lwk.offsetLeft - lwk.parentNode.clientWidth / 2);
    Array.prototype.forEach.call(appEl.querySelectorAll("img[data-chain]"), function (img) {
      var urls = []; try { urls = JSON.parse(img.getAttribute("data-chain")) || []; } catch (e) { urls = []; }
      U.photo.attach(img, urls, function (src) { S.photoSource = S.photoSource || {}; S.photoSource[img.getAttribute("data-chain")] = src; }, known);
    });
    var tp = S.profile && U.model.playerOf(S, S.profile.pid);
    var tname = S.beta ? (S.writes === false ? "UPS 2.0 BETA · REVIEW COPY" : "UPS 2.0 BETA") : S.submitMode ? "UPS 2027 Test" : "UPS 2027";   // the tab keeps the build's own name (Beta deploy 2026-11-29 showed "Preview 0")
    document.title = tp ? tp.name + " · " + tname : tname;
    ensureBreakdowns();
    ensureProjections(false);
    ensureStatPools();
    if (OXC && S.ox.want) { var oxw = S.ox.want; S.ox.want = null; OXC.probe(oxw); }
    if (OMC && S.om.want) { var omw = S.om.want; S.om.want = null; OMC.probe(omw); }   // #1607: the worker's answer for a MYM on screen (once per player)   // #1577: the worker's answer for an Extend on screen (once per player)
  }

  // ---- R9: bring newly opened Breakdown content into view, keeping the player in view ----
  // kind: "bdt" (Season stats | Game log), "bdg" (one game's detail). After the redraw the opened content is scrolled
  // up only as far as needed to show it, and never so far that its anchor (the player's card, else the tapped game row) passes under the sticky
  // tabs. Works in #scroll and in the profile sheet. A read that lands within 2 s (the content grows) applies it again,
  // unless the owner has scrolled since.
  function idSel(v) { return /^[A-Za-z0-9_-]+$/.test(String(v == null ? "" : v)) ? String(v) : null; }
  function revealTargets(r) {
    var pid = idSel(r.pid); if (!pid) return null;
    var root = appEl.querySelector(".sheet") || document.getElementById("scroll");
    if (!root) return null;
    var bdx = root.querySelector('.bdx[data-bdpid="' + pid + '"]'); if (!bdx) return null;
    var card2 = bdx.closest(".rw"), anchors = [card2 || bdx];
    if (r.kind === "bdt") return { box: root, anchors: anchors, content: bdx };
    var w = idSel(r.v), gb = w && bdx.querySelector('[data-act="bdg"][data-v="' + w + '"]'), tr = gb && gb.closest("tr"), det = tr && tr.nextElementSibling;
    if (!det || !/\bbdd\b/.test(det.className)) return null;
    return { box: root, anchors: anchors.concat([tr]), content: det };
  }
  function revealNow(r) {
    var t = revealTargets(r); if (!t || !t.content) return;
    var box = t.box, br = box.getBoundingClientRect(), stick = box.querySelector(box.id === "scroll" ? ".tabs.stk" : ".ptabs");
    var top = br.top + (stick ? stick.getBoundingClientRect().height : 0) + 8, bottom = Math.min(br.bottom, window.innerHeight || br.bottom) - 8;
    var need = t.content.getBoundingClientRect().bottom - bottom, dy = 0;
    if (need > 0) {
      for (var i = 0; i < t.anchors.length; i++) { var room = t.anchors[i].getBoundingClientRect().top - top; dy = Math.max(0, Math.min(need, room)); if (room >= need) break; }
      if (dy > 0) box.scrollTop += dy;
    }
    r.top = box.scrollTop;
  }
  function revealAgain() {
    var r = S.rev;
    if (!r || Date.now() - r.at > 2000) { S.rev = null; return; }
    var t = revealTargets(r); if (!t) return;
    if (r.top != null && Math.abs(t.box.scrollTop - r.top) > 2) { S.rev = null; return; }   // the owner scrolled: leave the page where it is
    revealNow(r);
  }
  function openAndReveal(kind, pid, v) { S.rev = null; render(true); S.rev = { kind: kind, pid: pid, v: v, at: Date.now(), top: null }; revealNow(S.rev); }

  // ---- R7: the position pool behind the Breakdown's season stat ranks (draft #1515 /api/position-season-stats) ----
  // A drawn season rollup names the pool it needs in data-pss ("2026|10|WR": season, W*, the OPENED player's group). Each pool is asked for once and
  // kept in S.intel.pss[key] = { state, data, at } (the loader keeps it an hour); competitors are never read one by one. A failed pool is asked again
  // only on Try again (Retry). In recorded mode only the Week-10 pools exist; any other is "absent" and the Rank cells read "—".
  function ensureStatPools(force) {
    if (S.sample.on || !S.model || !U.statranks || !U.breakdown) return;
    var keys = {}, C = U.breakdown.cutoffOf(S);
    // the open Breakdowns whose game stats are in (only those draw a season rollup), by the same state ensureBreakdowns reads
    if (C && C.state === "ok" && C.week >= 1) Object.keys(breakdownPids()).forEach(function (pid) {
      var p = U.model.playerOf(S, pid), b = S.intel.box && S.intel.box[pid], g = p ? U.statranks.groupOf(p.pos) : "";
      if (g && b && b.state === "ok") keys[U.breakdown.statKey(S, C, g)] = true;
    });
    Array.prototype.forEach.call(appEl.querySelectorAll("[data-pss]") || [], function (el) { var k = el.getAttribute("data-pss"); if (k) keys[k] = true; });   // any other call site
    Object.keys(keys).forEach(function (k) { ensureStatPool(k, force); });
  }
  function ensureStatPool(key, force) {
    var m = /^(\d{4})\|(\d{1,2})\|([A-Z]{2})$/.exec(key);
    if (!m) return;
    S.intel.pss = S.intel.pss || {};
    var rec = S.intel.pss[key];
    if (rec && !(force && rec.state === "error")) return;
    S.intel.pss[key] = { state: "loading" };
    var mine = gen;
    loader.positionSeasonStats(m[1], parseInt(m[2], 10), m[3], !!force).then(function (r) {
      if (mine !== gen || S.sample.on || !S.intel.pss) return;
      S.intel.pss[key] = r.state === "ok" ? { state: "ok", data: r.data, at: r.at || Date.now() } : r.state === "absent" ? { state: "absent" } : { state: "error", error: r.error || "" };
      render(true);
    });
  }

  // ---- Parity item 3 (Keith 2026-12-06): one projection read per week, one freshness clock ----
  // Builds that read MFL's own projections: Lineup (this week and later weeks), Optimal, the swap lists, Performance, Market, Scores, Home and the
  // trade builder all take them from loader.weekProjections. Asked again after five minutes, whichever screen asks; a background refresh keeps
  // them; the owner's Reload reads them again. A refresh that fails keeps the last numbers and is tried again.
  var PROJ_FRESH_MS = 5 * 60 * 1000, PROJ_RETRY_MS = 30 * 1000;
  S.pj = {};   // week -> { state: "loading" | "ok" | "error", all: { id: number }, rows, at, busy, failedAt }
  function projShared() { return cfg.projections === "mfl" && !!loader.weekProjections; }
  // The two shapes the screens read: S.intel.proj[week] (tabviews.projectionSlot) and, for the current week, S.mk.proj (Market, Scores, Home)
  function projPublish(wk) {
    var r = S.pj[wk]; if (!r || !S.model) return;
    S.intel.proj = S.intel.proj || {};
    S.intel.proj[wk] = r.state === "ok" ? { state: "ok", data: { ok: true, season: Number(S.model.season), week: wk, provider: "MFL", live: true, projections: r.rows }, at: r.at } : { state: r.state };
    if (S.mk && wk === S.model.week) { S.mk.projWeek = wk; S.mk.proj = r.state === "ok" ? { state: "ok", data: r.all, at: r.at } : { state: r.state, failedAt: r.failedAt }; }
  }
  function projForget() { S.pj = {}; if (loader.forgetProjections) loader.forgetProjections(); }
  function projNeed(wk, force) {
    if (!wk || S.sample.on || !S.model || !projShared()) return;
    var r = S.pj[wk], now = Date.now();
    if (r && (r.state === "loading" || r.busy)) return projPublish(wk);
    if (r && !force) {
      if (r.failedAt && now - r.failedAt < PROJ_RETRY_MS) return projPublish(wk);
      if (r.state === "ok" && !r.failedAt && now - r.at <= PROJ_FRESH_MS) return projPublish(wk);
    }
    var store = S.pj, had = r && r.state === "ok" ? r : null, again = !!(force || (r && r.failedAt));
    store[wk] = had ? Object.assign({}, had, { busy: true }) : { state: "loading" };
    projPublish(wk);
    loader.weekProjections(wk, again).then(function (res) {
      if (S.pj !== store || S.sample.on) return;
      if (had && res.state === "ok" && res.at === had.at) { store[wk] = Object.assign({}, had, { busy: false }); return projPublish(wk); }   // the same read: nothing to redraw
      if (res.state === "ok") {
        var rows = {};
        Object.keys(res.data.all).forEach(function (id) { rows[id] = { projected_score: res.data.all[id], captured_at: res.data.at, first_projected: null, first_captured_at: null, capture_count: 1 }; });
        store[wk] = { state: "ok", all: res.data.all, rows: rows, at: res.at };
      } else store[wk] = had ? Object.assign({}, had, { busy: false, failedAt: Date.now() }) : { state: "error", failedAt: Date.now() };
      projPublish(wk); renderSoon();
    });
  }
  // The weeks the screen on show needs from a Team view: the current one, and the later week being set
  function teamProjWeeks() {
    var cur = S.model.week, P = U.planner, later = S.tab === "team" && S.sub === "roster" && S.view === "lineup" && P && P.isFuture(S) ? P.planWeek(S) : null;
    return later ? [cur, later] : [cur];
  }

  // ---- R7: the week-labeled projection (draft #1515 /api/player-projections) ----
  // Asked once per team view: the lineup week and this team's ids (tabviews.projectionRequest; the loader splits them into groups of at most 80 and keeps
  // each group's answer for its freshness window). Kept as S.intel.proj[week] = { state, data, at } for tabviews.projectionSlot, which alone decides the
  // value (latest capture before HIS kickoff). Only Team › Lineup and a profile's Performance tab read it. In recorded mode the read is answered
  // from the recording; a route that is not deployed or not recorded comes back "absent" and every card says Not Available.
  function ensureProjections(force) {
    if (S.sample.on || !S.model || !U.tabviews || !U.tabviews.projectionRequest) return;
    // R11: the Lineup view's rows show the same selected-week projection ("Proj. 19.7"), from this same read.
    if (!((S.tab === "team" && S.sub === "roster" && S.view === "lineup") || (S.profile && S.profile.tab === "perf"))) return;
    var q = U.tabviews.projectionRequest(S);
    if (!q || !q.ids.length) return;
    if (projShared()) return teamProjWeeks().forEach(function (w) { projNeed(w, !!(force && S.pj[w] && S.pj[w].failedAt)); });
    S.intel.proj = S.intel.proj || {};
    var tag = S.teamId + "|" + q.season + "|" + q.week, rec = S.intel.proj[q.week];
    if (rec && S.intel.projTag === tag && !(force && rec.state === "error")) return;
    S.intel.projTag = tag; S.intel.proj[q.week] = { state: "loading" };
    var mine = gen;
    loader.projections(q.season, q.week, q.ids, !!force).then(function (r) {
      if (mine !== gen || S.sample.on || S.intel.projTag !== tag || !S.intel.proj) return;
      S.intel.proj[q.week] = r.state === "ok" ? { state: "ok", data: { ok: true, season: r.data.season, week: r.data.week, provider: r.data.provider, live: !!r.data.live, projections: r.data.projections }, at: Date.now() }
        : r.state === "absent" ? { state: "absent" } : { state: "error", error: r.error || "" };
      render(true);
    });
  }

  // ---- R6: the Breakdown's game-stats read (one per player and season) ----
  // Every Breakdown on the screen carries data-bdpid; its player's read is asked for once, kept by the loader and in S.intel.box, and reused across views,
  // tabs and reopening the profile. A failed read is asked again only on Try again. In recorded-data mode the loader answers "absent" with no request.
  function ensureBreakdowns() {
    if (S.sample.on || !S.model) return;
    Object.keys(breakdownPids()).forEach(function (pid) { ensureBox(pid, false); if (S.careerOn && S.bd && S.bd.t && S.bd.t[pid] === "career") ensureSeasons(pid, false); });
  }
  // Parity item 7: past seasons for a Breakdown whose Career tab is open; once per player, again only on Try again
  function ensureSeasons(pid, force) {
    if (S.sample.on || !S.model || !pid) return;
    S.intel.seasons = S.intel.seasons || {};
    var rec = S.intel.seasons[pid];
    if (rec && !(force && rec.state === "error")) return;
    S.intel.seasons[pid] = { state: "loading" };
    if (force) render(true);
    var mine = gen;
    loader.loadSeasons(pid, !!force).then(function (r) {
      if (mine !== gen || S.sample.on) return;
      S.intel.seasons = S.intel.seasons || {};
      S.intel.seasons[pid] = r.state === "ok" ? { state: "ok", data: r.data, at: r.at } : { state: r.state === "absent" ? "absent" : "error" };
      render(true);
    });
  }
  function breakdownPids() {
    var ids = {};
    if (S.profile && S.profile.tab === "perf" && S.profile.pid) ids[S.profile.pid] = true;   // the profile's Performance tab is a Breakdown
    Array.prototype.forEach.call(appEl.querySelectorAll("[data-bdpid]") || [], function (el) { var v = el.getAttribute("data-bdpid"); if (v) ids[v] = true; });   // any other call site
    return ids;
  }
  // R33: what the player card's Schedule tab, injury detail and bio read: MFL's season schedule (shared with the game log), the injury read
  // (shared with the roster chips) and his MFL details (one small read, asked once per player and kept as long as the player list).
  // Each read is asked only where it is shown: the injury read on opening (the line under his name), the schedule on Schedule, the details on More.
  function ensurePlayerCard(pid, tab) {
    if (S.sample.on || !S.model) return;
    if (!S.intel.status || S.intel.status.state === "error" && tab === "more") ensureStatus(tab === "more");
    if (tab === "sched") {
      var rec = S.intel.cal; if (!rec || rec.state === "error") intelRead(S.intel, "cal", function (f) { return loader.loadCalendar(U.complete.parseCalendar, f); }, !!rec);   // no Performance follow-up
      // #1572 review: the opponent ranks are in this week's matchup read; opened from Contracts, Trades or Home it may not have been asked yet
      var cw = S.model.week, mr = cw ? S.intel.mu[cw] : null;
      if (cw && (!mr || mr.state === "error")) intelRead(S.intel.mu, cw, function (f) { return loader.loadMatchups(cw, f); }, !!mr);
    }
    if (tab === "more") ensureBio(pid, false);
  }
  function ensureBio(pid, force) {
    if (S.sample.on || !S.model || !pid || !U.plcard) return;
    S.intel.bio = S.intel.bio || {};
    if (cfg.data === "recorded") { S.intel.bio[pid] = { state: "absent" }; return; }   // the Preview's recording has no player details: the bio is left out, never asked
    var rec = S.intel.bio[pid];
    if (rec && !(force && rec.state === "error")) return;
    S.intel.bio[pid] = { state: "loading" };
    var mine = gen;
    loader.loadBio(pid, !!force).then(function (r) {
      if (mine !== gen || S.sample.on) return;
      S.intel.bio = S.intel.bio || {};
      S.intel.bio[pid] = r.state === "ok" ? { state: "ok", data: r.data, at: r.at || Date.now() } : r.state === "absent" ? { state: "absent" } : { state: "error", error: r.error || "" };
      render(true);
    });
  }
  function ensureBox(pid, force) {
    if (S.sample.on || !S.model || !U.boxlog || !pid) return;
    S.intel.box = S.intel.box || {};
    var rec = S.intel.box[pid];
    if (rec && !(force && rec.state === "error")) return;
    S.intel.box[pid] = { state: "loading" };
    var mine = gen;
    loader.loadWeeklyBox(pid, !!force).then(function (r) {
      if (mine !== gen || S.sample.on) return;
      var next;
      if (r.state === "absent") next = { state: "absent" };
      else if (r.state !== "ok") next = { state: "error", error: r.error || "" };
      else {
        var pb = U.boxlog.parseBox(r.data, pid, parseInt(cfg.season, 10));
        next = pb.state === "ok" ? { state: "ok", data: pb, at: r.at || Date.now() } : { state: "error", error: pb.why || "" };
      }
      S.intel.box = S.intel.box || {};
      S.intel.box[pid] = next;
      render(true);
    });
  }

  // ---- loading ----
  // While Sample mode is on the page starts no new request: every read goes through these two guards (and Sample screens draw no image,
  // so the browser fetches no photo). A read already out is not recalled; its answer is dropped by the generation check below.
  // ---- Saved copy (Keith 2026-12-03, site review decision 3: "Yes as u suggest") ----
  // The last complete core read (roster, league settings, this week's lineups, the week: all public league data, never the sign-in) is kept on
  // this phone. On the next open it is drawn at once, labeled "Saved copy … updating", while the fresh read runs; the fresh read replaces it.
  // While it is on screen NOTHING can be sent (copyHeld below, and the hold in lib/submit.js), and the sign-in is not checked until the fresh read
  // lands. Only the Beta turns it on (config savedCopy). A copy older than COPY_MAX_MS, for another league or season, or that fails to build, is
  // dropped. Storage that is full, blocked or private just means no copy.
  var COPY_MAX_MS = 7 * 24 * 3600 * 1000;
  function copyKey() { return "ups2027-copy-v1-" + cfg.leagueId + "-" + cfg.season; }
  function copyOn() { return cfg.savedCopy === true && !S.sample.on; }
  function saveCopy(rw, league, weekly, week) {
    if (!copyOn()) return;
    setTimeout(function () {
      var body = ""; try { body = JSON.stringify({ rw: rw, league: league, weekly: weekly }); } catch (e) { return; }
      // public league data only: a read that ever carries an email address or a sign-in-like field is not kept (fails closed: no copy)
      if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(body) || /"[A-Za-z_]*(mail|password|token|session|cookie)[A-Za-z_]*"\s*:/i.test(body)) { try { localStorage.removeItem(copyKey()); } catch (e) { /* ignore */ } return; }
      try { localStorage.setItem(copyKey(), JSON.stringify({ v: 1, at: Date.now(), league_id: String(cfg.leagueId), season: String(cfg.season), rw: rw, league: league, weekly: weekly, week: week })); }
      catch (e) { try { localStorage.removeItem(copyKey()); } catch (e2) { /* nothing kept */ } }
    }, 0);
  }
  function readCopy() {
    var c = null, raw = null;
    try { raw = localStorage.getItem(copyKey()); } catch (e) { raw = null; }
    try { c = JSON.parse(raw || "null"); } catch (e) { c = null; }
    var now = Date.now();
    var ok = c && c.v === 1 && typeof c.at === "number" && c.at <= now + 60000 && now - c.at <= COPY_MAX_MS &&
      c.league_id === String(cfg.leagueId) && c.season === String(cfg.season) &&
      c.rw && c.rw.ok === true && Array.isArray(c.rw.teams) && c.rw.teams.length > 0 &&
      c.rw.teams.every(function (t) { return t && typeof t.franchise_id === "string" && /^\d{4}$/.test(t.franchise_id) && Array.isArray(t.players); }) &&
      c.league && typeof c.league === "object" && c.league.league && typeof c.league.league === "object" &&
      c.weekly && typeof c.weekly === "object" && c.weekly.weeklyResults && typeof c.weekly.weeklyResults === "object" &&   // the two MFL answers themselves (Codex MAT-5)
      typeof c.week === "number" && Math.floor(c.week) === c.week && c.week >= 1 && c.week <= 22;   // exact shapes (Codex MAT-4)
    if (!ok) { if (raw != null) { try { localStorage.removeItem(copyKey()); } catch (e) { /* ignore */ } } return null; }   // anything kept that fails a check is dropped
    return c;
  }
  function showCopy() {
    if (!copyOn() || S.model) return;
    var c = readCopy(); if (!c) return;
    var m = null;
    try { m = U.model.build(c.rw, c.league, c.weekly, c.week, parseInt(cfg.season, 10)); } catch (e) { m = null; }
    if (!m || !m.teams || !m.teams.length) { try { localStorage.removeItem(copyKey()); } catch (e) { /* ignore */ } return; }   // a copy that won't build is dropped (MAT-5)
    S.model = m; S.copy = { at: c.at, state: "updating" };
    S.load = { core: "ok", coreNotes: [], error: "" };
    var h = hashState(), ids = m.teams.map(function (t) { return t.id; });
    if (h.t && ids.indexOf(h.t) >= 0) S.teamId = h.t;
    if (ids.indexOf(S.teamId) < 0) S.teamId = ids[0];
    render();
  }
  // Every send starts here while a saved copy is on screen: a plain "Not sent" sheet, and nothing goes out.
  function copyHeld() {
    if (!S.copy) return false;
    S.submit = { kind: "copy", state: "refused", okTitle: "", noTitle: "Not sent", text: "Nothing was sent.",
      reason: S.copy.state === "failed" ? "The app couldn’t reach the latest league data. Try again when you have a connection." : "The app is still loading the latest league data. Try again in a moment." };
    S.sheet = "result"; render(true);
    return true;
  }

  function loadCore(quiet) {
    if (S.sample.on) return Promise.resolve();
    var mine = quiet ? gen : ++gen, mc = ++coreGen;
    S.coreTried = Date.now();
    loadCuts();
    if (quiet) { S.bg = { state: "loading" }; render(true); }   // C-25: the screen stays as it is; the freshness line says "updating…"
    else if (S.copy) { S.bg = null; S.copy.state = "updating"; render(); }   // the saved copy stays on screen (labeled) while the fresh read is out
    else { S.bg = null; S.load = { core: "loading", coreNotes: [], error: "" }; render(); }
    return loader.loadCore().then(function (r) {
      if (mine !== gen || mc !== coreGen || S.sample.on) { if (quiet && mc === coreGen) S.bg = null; return; } // Sample mode, or a newer load
      var rw = r.roster.state === "ok" ? r.roster.data : null;
      if (!rw || rw.ok !== true || !Array.isArray(rw.teams) || !rw.teams.length) {
        if (quiet) { S.bg = { state: "failed", at: Date.now() }; return render(true); }   // C-25: what was on screen stays; the line says it couldn't update
        if (S.copy) { S.copy.state = "failed"; return render(); }   // offline: the saved copy stays, marked, with Try again; still nothing can be sent
        S.load = { core: "error", coreNotes: [], error: r.roster.state === "ok" ? "Couldn’t load the league." : r.roster.error };
        return render();
      }
      // C-25: a background answer is applied only if nothing was started meanwhile (a sheet, a send, an unsaved lineup); else it waits for the next turn
      if (quiet) { if (!canRefresh()) { S.bg = null; return render(true); } mine = ++gen; dropDrafts(); }
      var notes = [];
      if (r.league.state !== "ok") notes.push("Roster limits didn’t load, so counts show without them.");
      if (!r.week) notes.push("Couldn’t find this week’s lineup, so starters aren’t shown.");
      else if (r.weekly.state !== "ok") notes.push("Couldn’t load lineups from MFL.");
      S.model = U.model.build(rw, r.league.state === "ok" ? r.league.data : null, r.weekly.state === "ok" ? r.weekly.data : null, r.week, parseInt(cfg.season, 10));
      S.copy = null;   // fresh data on screen: sends are allowed again (the hold in lib/submit.js reads this)
      S.bg = null; S.coreAt = Date.now();
      if (!quiet) projForget();
      if (!quiet && S.mk) mkForget();   // B-01: Reload (and a first load) also reads Market again; a background refresh leaves it to Market's own limits
      if (!notes.length) saveCopy(rw, r.league.data, r.weekly.data, r.week);   // only a complete read becomes the next saved copy
      // Keith 2026-11-28 ("A"): a future week can be set only when the worker says it checks one (an older worker writes the current week instead)
      S.futureOk = !!(S.submitMode && r.weekRead && r.weekRead.state === "ok" && r.weekRead.data && r.weekRead.data.future_lineups === true);
      S.load = { core: notes.length ? "partial" : "ok", coreNotes: notes, error: "" };
      S.intel = { status: null, mu: {}, wk: {}, scores: {}, sched: {}, players: null, cal: null, reread: {}, bio: {}, seasons: {} }; S.wk = null; S.ns = { state: "idle" };
      S.lgd = { st: null, fs: null, model: null, sig: "", reread: {} };
      if (S.cx) S.cx.cal = null;
      S.cxu = null; S.cxuAsked = 0;   // the limits header reads again on the next look
      S.fdp = null; S.fdpStale = true; S.fdpAsked = 0;   // draft picks: read again on the next look (Reload, a confirmed trade)
      if (r.week && r.weekly.state === "ok") S.intel.wk[r.week] = { state: "ok", data: r.weekly.data, at: Date.now() };
      Object.keys(S.pj).forEach(function (w) { projPublish(Number(w)); });   // a background refresh keeps the projections already read
      if (S.submitMode && !S.me) checkMe();
      var h = hashState();
      // Market R14: the free agents' names, positions and clubs (also for a free agent's profile opened from the address); the week's projections
      if ((S.tab === "market" && S.mk) || (h.p && !S.model.byId[h.p])) ensurePlayers(false, true);
      if (S.tab === "market" && S.mk) { mkProj(false); mkGames(false); loadMarket(false); }
      if (S.fd && S.fd.open) ensureFind(false);   // Players (R22) stays open across Reload: its reads are asked again
      if (S.sc && (S.tab === "home" || S.tab === "league")) scLoad(false);
      ensureHome();
      var ids = S.model.teams.map(function (t) { return t.id; });
      if (h.t && ids.indexOf(h.t) >= 0) S.teamId = h.t;
      if (ids.indexOf(S.teamId) < 0) S.teamId = ids[0];
      if (h.p && !quiet) openProfile(h.p, true, false, h.pt); else render(quiet);
      ensureIntel();
      ensureLeague();
      if (S.tab === "league" && S.lgSub === "transactions") ensureTx(false);   // a Reload on Transactions reads them again
    });
  }

  // ---- the reads Team › Roster adds (injury status, NFL games, other weeks' lineups and scores) ----
  // Each is asked for by its exact address, once; the loader keeps the answer and gives it back when the view, the week or the
  // team changes. It asks again only after Reload, or when its freshness limit has passed and the screen is used again.
  function same(a, b) { return !!a && !!b && a.state === b.state && a.at === b.at; }
  function intelRead(holder, key, ask, force, after) {
    var mine = gen;
    if (!holder[key]) holder[key] = { state: "loading" };
    ask(force).then(function (r) {
      if (mine !== gen || S.sample.on) return;
      var next = r.state === "ok" ? { state: "ok", data: r.data, at: r.at || Date.now() } : { state: "error", error: r.error || "" };
      // Two callers can share one memoized read: the first to resolve fills the holder, and the second finds nothing changed. The follow-up
      // must still run for the second (the owner may have opened Performance while the boot read was in flight), so it is not skipped.
      if (!same(holder[key], next)) { holder[key] = next; renderSoon(); }
      if (after) after(holder[key]);
    });
  }
  // The injury read is shared by Roster and Performance (the chips on a row). Asked once and reused by the loader.
  function ensureStatus(force) {
    if (!S.intel.status) S.intel.status = { state: "loading" };
    var mine = gen;
    loader.loadStatus(force && S.intel.status.state === "error").then(function (r) {
      if (mine !== gen || S.sample.on) return;
      var next = r.state === "ok" ? { state: "ok", data: r.data, at: r.at } : { state: "error", error: r.error || "" };
      if (same(S.intel.status, next)) return;
      S.intel.status = next; renderSoon();
    });
  }
  // Team › Performance (and a profile's game log): the current week's matchup read (season totals, latest final week, team history, next three
  // weeks), then the weekly scores of the latest final week and the three before it, at most four reads.
  function ensureScores(L, through, force) {
    if (!(L >= 1) || !U.tabviews) return;
    U.tabviews.weeksFor(L, through).forEach(function (w) {
      intelRead(S.intel.scores, w, function (f) { return loader.loadScores(w, f); }, force && S.intel.scores[w] && S.intel.scores[w].state === "error");
    });
  }
  // The full-season game log reads the weeks the screen did not need, on demand ("Show earlier weeks"), and reuses every read already in memory.
  function ensureLog(force) {
    if (S.sample.on || !S.model || !S.model.week || !U.tabviews) return;
    var C0 = U.tabviews.completion(S); if (C0.state !== "ok") return;   // the log runs through the last all-final week, never the Worker's latestFinalWeek
    var L = C0.week; if (!(L >= 1)) return;
    U.tabviews.logWeeks(L).forEach(function (w) {
      intelRead(S.intel.scores, w, function (f) { return loader.loadScores(w, f); }, force && S.intel.scores[w] && S.intel.scores[w].state === "error");
    });
  }
  // Team › Performance (starter scoring): MFL's lineups and scores for every week 1..W*, one read each, shared with Standings. A week read before the
  // schedule showed it final is read again once.
  function ensureLineups(w, force) {
    var rec = S.intel.wk[w], sc = S.intel.sched[w], after = function () { ensurePerformance(false); };
    if (rec && rec.state === "ok" && sc && sc.state === "ok" && rec.at != null && sc.at != null && rec.at < sc.at && S.intel.reread["wk" + w] !== sc.at) {
      S.intel.reread["wk" + w] = sc.at;
      intelRead(S.intel.wk, w, function () { return loader.loadWeekly(w, true); }, true, after);
      return;
    }
    if (rec && !(force && rec.state === "error")) return;
    intelRead(S.intel.wk, w, function (f) { return loader.loadWeekly(w, f); }, !!rec, after);
  }
  // PR B: Team › Performance needs, in order: the matchup read (the Worker's lastCompleteWeek and the team history), the NFL schedule of that week (and of the
  // lineup week) to establish per game which week is complete, then the weekly scores Weeks 1..N for the season totals and the players read for the position
  // pools. Each step asks for its read once (the loader reuses it), and the next step starts when the one before it has arrived. A failed read is asked again
  // only on Retry.
  // `next` (R10): Byes passes its own step, so a Byes visit never starts Performance's reads. If the owner has left Byes by the time the read
  // arrives, Performance's step runs as before (a read is asked once, so its follow-up must not be lost).
  function timingNext(next) { return function () { if (next && S.view === "byes" && S.sub === "roster" && !S.profile) next(false); else ensurePerformance(false); }; }
  function ensureSched(w, force, next) {
    var rec = S.intel.sched[w];
    if (rec && !(force && rec.state === "error")) return; // asked once; the loader keeps the answer. Only Retry asks again after a failure
    intelRead(S.intel.sched, w, function (f) { return loader.loadSchedule(w, U.complete.parseSchedule, f); }, force && rec && rec.state === "error", timingNext(next));
  }
  function ensureWeekScores(w, force) {
    var rec = S.intel.scores[w], sc = S.intel.sched[w];
    // scores read while the week was still being played (the lineup week, read for its Live chip) are read again once the schedule shows the week final
    if (rec && rec.state === "ok" && sc && sc.state === "ok" && rec.at != null && sc.at != null && rec.at < sc.at && S.intel.reread[w] !== sc.at) {
      S.intel.reread[w] = sc.at;
      intelRead(S.intel.scores, w, function () { return loader.loadScores(w, true); }, true, function () { ensurePerformance(false); });
      return;
    }
    if (rec && !(force && rec.state === "error")) return;
    intelRead(S.intel.scores, w, function (f) { return loader.loadScores(w, f); }, force && rec && rec.state === "error", function () { ensurePerformance(false); });
  }
  function ensureCalendar(force, next) {
    var rec = S.intel.cal;
    if (rec && !(force && rec.state === "error")) return;
    intelRead(S.intel, "cal", function (f) { return loader.loadCalendar(U.complete.parseCalendar, f); }, force && rec && rec.state === "error", timingNext(next));
  }
  // MFL's complete player list: names the player on a cap adjustment (Team › Contracts, PR A) and gives the position pools of the ranks (Team › Performance, PR B).
  // One shared read, kept six hours. A failed read is asked again only on Retry (Performance) or, at most once a minute (the loader's own limit), the next time
  // Contracts is opened (`again`).
  function ensurePlayers(force, again) {
    if (S.sample.on || !S.model) return;
    var rec = S.intel.players;
    if (rec && rec.state !== "error") return;
    if (rec && !force && !again) return;
    intelRead(S.intel, "players", function (f) { return loader.loadPlayers(f); }, !!force && !!rec, null);
  }
  // Players (R22): MFL's player list (shared with the profile and Market) and the season table. Parity item 5: that table is Performance's (the
  // weekly scores of the finished weeks), so its reads are Performance's reads; a failed read is asked again only on Try again.
  function ensureFind(force) {
    if (!S.fd || S.sample.on || !S.model) return;
    if (force) { if (S.intel.players && S.intel.players.state === "error") S.intel.players = { state: "loading" }; render(true); }
    ensurePlayers(false, true);
    ensurePerformance(!!force);
  }
  function fdTop() { var sc = document.getElementById("scroll"); if (sc) sc.scrollTop = 0; }
  var fdTimer = null;
  function fdTyped() { if (fdTimer) clearTimeout(fdTimer); fdTimer = setTimeout(function () { fdTimer = null; render(true); }, 200); }
  function ensurePerformance(force) {
    if (S.sample.on || !S.model || !S.model.week) return;
    var cur = S.model.week, rec = S.intel.mu[cur];
    if (!rec || rec.state !== "ok") {
      // (a read another caller already started is joined, not repeated: the loader shares it, and this follow-up still runs when it arrives)
      intelRead(S.intel.mu, cur, function (f) { return loader.loadMatchups(cur, f); }, force && rec && rec.state === "error", function (next) { if (next && next.state === "ok") ensurePerformance(false); });
      return;
    }
    var lc = rec.data.lastComplete;
    if (!(lc >= 1)) return;
    ensureCalendar(force);   // MFL's club list, byes and the whole season's schedule: what every week is checked against
    ensureSched(lc, force);
    if (cur !== lc) ensureSched(cur, force);
    var C0 = U.tabviews.completion(S);
    if (C0.state === "loading" && C0.need) ensureSched(C0.need, force);   // the week before is read only when the cutoff has to step back (the schedule and the Worker's statuses together say so)
    if (C0.state === "ok") {
      for (var w = 1; w <= C0.week; w++) ensureWeekScores(w, force);
      if (S.tab === "team" && S.sub === "performance") { for (var lw = 1; lw <= C0.week; lw++) ensureLineups(lw, force); ensureDepartures(force); }   // Players and Market share the scores only
      if (cur > C0.week) ensureWeekScores(cur, force);
      ensurePlayers(force);
    }
  }
  // Why a departed starter is gone: MFL's transactions (the read League › Transactions and Contracts already use, kept two minutes), on the builds
  // allowed to read them (config projections "mfl", as lib/data.js rulesFor has it: not tied to League or sign-in, so a view-only copy reads them
  // too). A failed read is asked again only on Try again; until it answers the screen says "No longer on roster".
  function ensureDepartures(force) {
    if (cfg.projections !== "mfl" || !S.lgd) return;
    var rec = S.lgd.tx;
    if (!rec || (force && rec.state === "error") || (rec.state === "ok" && Date.now() - (rec.at || 0) > 2 * 60 * 1000)) intelRead(S.lgd, "tx", function (f) { return loader.loadTransactions(f); }, !!(force && rec && rec.state === "error"));
  }
  // Retry. When a read failed, only the reads that failed are asked again. When nothing failed (nothing to re-ask), the answers the display waits on (the matchup, the schedule of the lineup week and the calendar) are asked again; the lineup week's scores are then
  // read again once, after the new schedule (ensureWeekScores), never in parallel with it.
  function anyFailedRead() {
    var any = false;
    [S.intel.mu, S.intel.sched, S.intel.scores, S.intel.wk].forEach(function (h) { Object.keys(h || {}).forEach(function (k) { if (h[k] && h[k].state === "error") any = true; }); });
    return any || !!(S.intel.players && S.intel.players.state === "error") || !!(S.intel.cal && S.intel.cal.state === "error");
  }
  function refreshPerformance() {
    if (S.sample.on || !S.model || !S.model.week) return;
    ensureProjections(true); ensureStatPools(true);   // only a failed projection read or pool is asked again
    if (anyFailedRead()) { ensurePerformance(true); return; }
    var cur = S.model.week, after = function () { ensurePerformance(false); };
    intelRead(S.intel.mu, cur, function () { return loader.loadMatchups(cur, true); }, true, after);
    intelRead(S.intel.sched, cur, function () { return loader.loadSchedule(cur, U.complete.parseSchedule, true); }, true, after);
    intelRead(S.intel, "cal", function () { return loader.loadCalendar(U.complete.parseCalendar, true); }, true, after);   // an unfinished older game may have been played since
    ensurePerformance(true);
  }
  function ensureIntel(force) {
    if (S.sample.on || !S.model || S.tab !== "team") return;
    if (S.sub === "contracts") { // the table paints first; the guarantee column loads second; a failed read is asked again only on Try again
      if (S.ct && S.ct.ns && S.ns.state === "idle") loadNext(false); // the row is open and nothing is in flight (a reload or Sample mode dropped the answer)
      if (S.penalty.state === "idle") loadPenalty(false); else if (force && S.penalty.state === "error") loadPenalty(true);
      ensurePlayers(false, true);
      ensureCx(false); ensureFdp(false);   // contract actions and draft picks (live targets only; each a no-op elsewhere)
      return;
    }
    if (S.sub === "performance") { ensurePerformance(force); return; }
    if (S.sub !== "roster") return;
    var wi = U.roster.weekInfo(S);
    if (!wi.cur) return;
    var historical = wi.past && S.view === "lineup";
    if (S.view === "lineup" && wi.sel > wi.cur) {
      // a future week (Keith 2026-11-28 "A"): MFL's lineup for that week (if it holds one) and that week's NFL games (opponents, byes, locks)
      ensureStatus(force);
      intelRead(S.intel.wk, wi.sel, function (f) { return loader.loadWeekly(wi.sel, f); }, force && S.intel.wk[wi.sel] && S.intel.wk[wi.sel].state === "error");
      intelRead(S.intel.mu, wi.sel, function (f) { return loader.loadMatchups(wi.sel, f); }, force && S.intel.mu[wi.sel] && S.intel.mu[wi.sel].state === "error");
      return;
    }
    if (historical) {
      // a past week needs only its own lineups and scores; its NFL games are not asked for (see MAT-1 in views.js: no read says which club a player was with then)
      intelRead(S.intel.wk, wi.sel, function (f) { return loader.loadWeekly(wi.sel, f); }, force && S.intel.wk[wi.sel] && S.intel.wk[wi.sel].state === "error");
      return;
    }
    // current information: injury status and this week's games
    ensureStatus(force);
    intelRead(S.intel.mu, wi.cur, function (f) { return loader.loadMatchups(wi.cur, f); }, force && S.intel.mu[wi.cur] && S.intel.mu[wi.cur].state === "error", function () { ensureByeScores(force); });
    ensureByeScores(force);
    if (S.sc && luOn()) scLoad(false);
  }
  // R9: Byes lists taxi and IR options with their recent weekly points. R10 (Keith, 2026-11-23, decision 7): the weeks are the last three settled
  // weeks through Performance's shared cutoff W* (tabviews.seasonCutoff), established from the same reads Performance uses (the matchup read, MFL's
  // calendar and the schedule of the last complete week, and the week before it only when the cutoff must step back); then the same playerScores
  // reads, each asked once and reused. No new route.
  function ensureByeScores(force) {
    if (S.sample.on || !S.model || !S.model.week || S.view !== "byes" || !U.coverage || !U.tabviews) return;
    var mu = S.intel.mu[S.model.week];
    if (!mu || mu.state !== "ok") return;   // ensureIntel asks for it and calls back here
    var lc = mu.data.lastComplete;
    if (!(lc >= 1)) return;
    ensureCalendar(force, ensureByeScores);
    ensureSched(lc, force, ensureByeScores);
    var C0 = U.tabviews.completion(S);
    if (C0.state === "loading" && C0.need) ensureSched(C0.need, force, ensureByeScores);
    U.coverage.recentWeeks(U.tabviews.seasonCutoff(S)).forEach(function (w) {
      var rec = S.intel.scores[w];
      if (rec && !(force && rec.state === "error")) return;
      intelRead(S.intel.scores, w, function (f) { return loader.loadScores(w, f); }, force && rec && rec.state === "error");
    });
  }

  // ---- League › Standings (#1503) ----
  // Reads, each asked once and reused (switching Race, Divisions, Scoring, Season | Week, weeks or teams asks nothing): the standings (kept 10 minutes),
  // the league's schedule (6 hours), then that season's weekly lineups and scores, Weeks 1..through (the same per-week reads Team › Roster uses, S.intel.wk,
  // kept an hour). Corrections: the standings answer carries every team's weekly score, so it is the change detector. When a completed week's lineups no
  // longer add up to it, that week alone is read again, once per detected change; a week that still disagrees is shown as not reconciled, never forced.
  // The forecast and the frozen position list exist only in the recorded preview (recorded_standings.js); live mode shows "—" and no contributions.
  function leagueStatic() { var R = cfg.data === "recorded" ? window.UPS2027_RECORDED : null; return R && R.static ? R.static : null; }
  function ensureLeague(force) {
    if (S.sample.on || !S.model || S.tab !== "league" || !U.standings || (S.sc && S.lgSub !== "standings")) return;   // with Scores beside it, read only when Standings is open
    var L = S.lgd;
    if (!L.st || (force && L.st.state === "error")) intelRead(L, "st", function (f) { return loader.loadStandings(f); }, !!force, function () { buildLeague(); ensureLeague(false); });
    if (!L.fs || (force && L.fs.state === "error")) intelRead(L, "fs", function (f) { return loader.loadFantasySchedule(f); }, !!force, function () { buildLeague(); });
    var pst = leagueStatic(), thr = pst && pst.positions && L.st && L.st.state === "ok" && L.st.data.regular_season ? Number(L.st.data.regular_season.through_week) : 0;   // site review B-28
    for (var w = 1; w <= thr; w++) (function (wk) {
      var rec = S.intel.wk[wk];
      if (rec && !(force && rec.state === "error")) return;
      intelRead(S.intel.wk, wk, function (f) { return loader.loadWeekly(wk, f); }, !!(force && rec), function () { buildLeague(); });
    })(w);
    if (S.sheet === "lbrk") ensurePlayers(false);
    if (S.lg && S.lg.sub === "po") ensureBrackets(false);
  }
  // B-29: MFL's playoff brackets, read when Standings › Playoffs is open (the loader keeps them five minutes), and this week's lineup matchups,
  // whose "last complete week" decides when a playoff game is final. A failed read leaves the projection on screen.
  function ensureBrackets(force) {
    if (!U.bracket || !loader.loadBrackets || S.sample.on) return;
    var L = S.lgd, stale = L.br && L.br.state === "ok" && Date.now() - (L.br.at || 0) > 5 * 60 * 1000;
    if (!L.br || stale || (force && L.br.state === "error")) { if (stale) L.br = null; intelRead(L, "br", function (f) { return loader.loadBrackets(f); }, !!force); }
    var wk = S.model && S.model.week;
    if (wk && !S.intel.mu[wk]) intelRead(S.intel.mu, wk, function (f) { return loader.loadMatchups(wk, f); }, false);
  }
  // Tale of the Tape: MFL's offense / IDP season totals, read the first time a matchup is opened (again after a failed read)
  function ensureOffIdp() {
    var L = S.lgd;
    if (!loader.loadOffenseIdp || S.sample.on || (L.oi && L.oi.state !== "error")) return;
    intelRead(L, "oi", function (f) { return loader.loadOffenseIdp(f); }, !!L.oi);
  }
  // Projected standings in Scores: the standings so far, from the same read (and cache) Standings uses; in the Test target, the labeled sample under
  // the same rule as Standings (only after the test league answered with no scored game; a failed read says so and offers Try again).
  function projBase(force) {
    var L = S.lgd;
    function set() {
      var st = L.st, smp = st && st.state === "ok" ? leagueSample(st.data) : null;
      S.sc.base = !st || st.state === "loading" ? { state: "loading" } : st.state !== "ok" ? { state: "error" } : smp ? { state: "ok", data: smp.standings, sample: smp.label, through: smp.through } : { state: "ok", data: st.data };
    }
    if (!L.st || (force && L.st.state === "error")) intelRead(L, "st", function (f) { return loader.loadStandings(f); }, !!force, function () { set(); render(true); });
    set();
  }
  // The Test target's sample (lib/standings_sample.js): only after the test league ANSWERED with no scored game; a failed read shows Try again, never the sample
  function leagueSample(stData) {
    var smp = cfg.mode === "test" && window.UPS2027 && window.UPS2027.standingsSample;
    if (!smp || !smp.standings || !stData) return null;
    var played = (Array.isArray(stData.weekly) ? stData.weekly : []).some(function (g) { return Math.abs(Number(g && g.ts) || 0) > 0.001; });
    return played ? null : smp;
  }
  // MFL's schedule export reduced as data.loadFantasySchedule reduces it ({ byWeek, raw })
  function fantasySchedule(raw) {
    var ws = raw && raw.schedule && raw.schedule.weeklySchedule; ws = Array.isArray(ws) ? ws : ws ? [ws] : [];
    var byWeek = {};
    ws.forEach(function (e) { var w = parseInt(e && e.week, 10); if (!(w >= 1)) return; var ms = Array.isArray(e.matchup) ? e.matchup : e.matchup ? [e.matchup] : [];
      byWeek[w] = ms.map(function (m) { var f = m && Array.isArray(m.franchise) ? m.franchise : []; return f.length === 2 ? [String(f[0].id), String(f[1].id)] : null; }).filter(Boolean); });
    return { byWeek: byWeek, raw: raw };
  }
  function buildLeague() {
    var L = S.lgd;
    if (!L.st || L.st.state === "loading" || !L.fs || L.fs.state === "loading") return;
    if (L.st.state !== "ok") { L.model = null; renderSoon(); return; }
    var st0 = leagueStatic(), thr = st0 && st0.positions ? Number(L.st.data.regular_season && L.st.data.regular_season.through_week) || 0 : 0, weeks = {}, wstate = "ok", sig = [L.st.at, L.fs.at];
    for (var w = 1; w <= thr; w++) { var r = S.intel.wk[w]; if (!r || r.state === "loading") { wstate = wstate === "error" ? "error" : "loading"; } else if (r.state !== "ok") wstate = "error"; else weeks[w] = r.data; sig.push(r ? r.state + r.at : "-"); }
    var key = sig.join("|"); if (key === L.sig && L.model) return; L.sig = key;
    var st = leagueStatic(), smp = leagueSample(L.st.data);
    L.sample = smp ? { label: smp.label, through: smp.through } : null;
    if (smp) {   // Keith 2026-11-28 "Yes": the test league has no results, so the labeled saved copy of the real standings stands in (no weekly lineups: no contributions)
      L.model = U.standings.build({ standings: smp.standings, schedule: fantasySchedule(smp.scheduleRaw), weeks: null, weeksState: "error", positions: null, forecast: null, season: parseInt(cfg.season, 10),
        mods: { race: window.UPS_STANDINGS_RACE, clinch: window.UPS_STANDINGS_CLINCH, odds: window.UPS_ODDS_DISPLAY } });
      renderSoon(); return;
    }
    L.model = U.standings.build({ standings: L.st.data, schedule: L.fs.state === "ok" ? L.fs.data : null, weeks: wstate === "ok" ? weeks : null, weeksState: wstate,
      positions: st ? st.positions : null, forecast: st ? st.forecast : null, season: parseInt(cfg.season, 10),
      mods: { race: window.UPS_STANDINGS_RACE, clinch: window.UPS_STANDINGS_CLINCH, odds: window.UPS_ODDS_DISPLAY } });
    // a completed week whose lineups no longer add up to the standings: read it again, once for this answer
    var C = L.model && L.model.contrib;
    if (C && C.problems) C.problems.forEach(function (p) {
      var tag = p.w + "@" + L.st.at;
      if (/vs standings/.test(p.why) && !L.reread[tag]) { L.reread[tag] = true; intelRead(S.intel.wk, p.w, function () { return loader.loadWeekly(p.w, true); }, true, function () { buildLeague(); }); }
    });
    renderSoon();
  }

  // Offseason cuts: whether cuts are open, asked again after a minute whenever the cut prices are wanted or the league is read again
  function loadCuts() {
    var c = S.cuts || (S.cuts = { at: 0, closed: null });
    if (S.sample.on || Date.now() - c.at < 60000) return;
    c.at = Date.now();
    loader.loadCuts().then(function (closed) { if (S.cuts === c && JSON.stringify(closed) !== JSON.stringify(c.closed)) { c.closed = closed; renderSoon(); } });
  }
  function loadPenalty(force) {
    if (S.sample.on) return;
    loadCuts();
    if (!force && (S.penalty.state === "loading" || S.penalty.state === "ok")) return;
    S.penalty = { state: "loading" };
    var mine = gen;
    loader.loadPenalty().then(function (r) {
      if (mine !== gen || S.sample.on) { if (S.penalty.state === "loading") S.penalty = { state: "idle" }; return; }
      S.penalty = r; renderSoon();
    });
  }

  // Next season's ledger: parsed the moment it arrives, for every team, keeping only the allowlisted fields (category, signed amount, season, and a
  // player only when his id resolves). The answer itself is dropped; nothing from it is stored on the phone.
  function loadNext(force) {
    if (S.sample.on || !S.model) return;
    if (!force && (S.ns.state === "loading" || S.ns.state === "ok")) return;
    S.ns = { state: "loading" }; render(true);
    var mine = gen;
    loader.loadNextSeason(!!force).then(function (r) {
      if (mine !== gen || S.sample.on) { if (S.ns.state === "loading") S.ns = { state: "idle" }; return; }
      if (r.state !== "ok") { S.ns = { state: "error", why: "read" }; return render(true); }
      var season = S.model.season + 1, resolveName = U.adjust.nameResolver(S.model, null), by = {}, bad = false;
      S.model.teams.forEach(function (t) {
        var p = U.adjust.parseNextSeason(r.data, { fid: t.id, season: season, resolveName: resolveName });
        if (p.state !== "ok") bad = p.why || "unexpected"; else by[t.id] = p;
      });
      S.ns = bad ? { state: "error", why: bad } : { state: "ok", at: r.at, by: by };
      render(true);
    });
  }

  // ---- routing: the address only records the open profile, so Back closes it ----
  function hashState() {
    var o = { p: "", t: "", pt: "" };
    try { var sp = new URLSearchParams(location.hash.replace(/^#/, "")); o.p = (sp.get("p") || "").replace(/\D/g, ""); o.t = (sp.get("t") || "").replace(/\D/g, ""); o.pt = PTABS.indexOf(sp.get("pt") || "") >= 0 ? sp.get("pt") : ""; } catch (e) { /* ignore */ }
    return o;
  }
  // #1572 (Keith: "Preserve the selected tab during refreshes"): the open profile's tab is kept in the address (#p=<id>&pt=<tab>, replaced, not a new
  // history step), so reloading the page reopens the same tab. Data refreshes never change S.profile.tab. News is honored only where it exists.
  var PTABS = ["contract", "perf", "sched", "news", "more"];
  function profileTabFor(p, want) {
    if (want === "news") return S.rs ? "news" : "";
    if (want === "contract" && p && p.status === "fa") return "perf";   // a free agent has no Contract tab content of his own; he opens on Performance
    return PTABS.indexOf(want) >= 0 ? want : "";
  }
  function rememberProfileTab() {
    if (!S.profile) return;
    try { history.replaceState(history.state, "", "#p=" + encodeURIComponent(S.profile.pid) + (S.profile.tab ? "&pt=" + encodeURIComponent(S.profile.tab) : "")); } catch (e) { /* ignore */ }
  }
  // R9: a profile opened from the page remembers where it was opened (the selected team and the scroll offset of #scroll); closing it puts both back.
  // A player from "Search other teams" (keepTeam) opens WITHOUT switching the selected team, so the search, position filter and sort under the
  // profile stay exactly as they were (they live in S.pf, which the profile never changes).
  // Keith 2026-12-03 (the profile jumps): views.js holds the area under his photo until its reads are in, at most 1.5 s from opening; this
  // redraw ends the wait even when a read is still out (that line then says it is loading, as before)
  function holdRedraw(prof) { setTimeout(function () { if (S.profile === prof) render(true); }, 1550); }
  function openProfile(pid, fromAddress, keepTeam, tab) {
    var p = U.model.playerOf(S, pid), scr = document.getElementById("scroll");
    S.lastFocusPid = pid;
    S.ret = fromAddress ? null : { teamId: S.teamId, top: scr ? scr.scrollTop : 0 };
    S.profile = { pid: String(pid), tab: p && p.status === "fa" ? "perf" : "contract", at: Date.now() };   // Market R14: a free agent opens on Performance (he has no contract)
    holdRedraw(S.profile);
    if (tab === "news" && S.rs) S.profile.tab = "news";   // from News: straight to his news (Keith 2026-11-29 "make sure news goes to the individual player profile")
    else if (tab && profileTabFor(p, tab)) S.profile.tab = profileTabFor(p, tab);   // #1572: the tab kept in the address (a reload)
    S.flags = {};
    if (p && p.franchiseId && !keepTeam) { S.teamId = p.franchiseId; }
    if (!fromAddress) { try { history.pushState({ p: pid }, "", "#p=" + encodeURIComponent(pid)); } catch (e) { /* ignore */ } }
    render();
    loadPenalty(false);
    if (S.profile.tab === "perf") ensurePerformance();
    if (S.profile.tab === "news") rsProfile(false);
    if (S.profile.tab !== (p && p.status === "fa" ? "perf" : "contract")) rememberProfileTab();   // #1572 review: News (or any tab it opened on) survives Reload
    ensureCx(false);   // the profile's Actions box shows the open contract actions on every tab
    ensurePlayerCard(String(pid), S.profile.tab);   // R33: the injury line under his name, and the Schedule and More tabs
  }
  var ownBack = false;   // closeLayer's own history.back() while a sheet is up again: that popstate must not close the sheet (2026-12-07)
  // Performance's league comparison: a sheet over the report with its own history step, so Back closes it as it closes a player card.
  // The page under it isn't touched, so the open position and the scroll offset are as they were.
  function openCompare(v) {
    S.pf.cmp = { g: v === "total" ? "" : v, win: "season" };
    S.cmpBack = '[data-act="sscmp"][data-v="' + v + '"]';   // where focus returns on close
    S.sheet = "sscmp";
    try { history.pushState({ cmp: 1 }, "", location.pathname + location.search + location.hash); } catch (e) { /* Close and Escape still work */ }
    render();
  }
  function closeLayer() {
    var wasProfile = !!S.profile, wasCompare = S.sheet === "sscmp";
    S.profile = null; S.sheet = null;
    if (wasProfile) returnFromProfile(); else render(); // draw now; the popstate that history.back() causes only has to find nothing left to close (or leave a returned-to sheet alone)
    restoreFocus();
    if (wasCompare && history.state && history.state.cmp) { ownBack = true; history.back(); return; }
    if (wasProfile && history.state && history.state.p) { ownBack = !!S.sheet; history.back(); return; }
    if (wasProfile) { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* ignore */ } }
  }
  // ---- R12: the Lineup planner (plan only: nothing here reads, writes, stores or sends anything) ----
  function curTeam() { return S.model ? S.model.teams.filter(function (x) { return x.id === S.teamId; })[0] || S.model.teams[0] : null; }
  // F10: in the Test target only the signed-in owner's own team can be changed (views draw no control for any other; this refuses one anyway)
  function mayPlan(t) { return !S.submitMode || !!(t && S.me && S.me.signedIn && S.me.fid === t.id); }
  // fix #2: while this team's save is on its way the lineup isn't edited, so the answer that comes back is about the lineup on screen
  function saving(t) { return !!(t && S.submit && S.submit.state === "sending" && S.submit.fid === t.id); }
  function planOpen(slotId) {
    var t = curTeam(), P = U.planner;
    if (!mayPlan(t)) return;
    if (saving(t)) return;
    if (!t || !P || !P.slotById(slotId) || S.view !== "lineup" || (S.wk != null && !P.isFuture(S))) return;   // the current week, or a future week a checking worker accepts; Lineup view only
    S.planPick = slotId; S.sheet = "plan"; render();
  }
  // F4 (Keith 2026-11-26): a bench player's badge opens the slots he can fill; choosing one is the same move as choosing him from that slot.
  function planOpenFor(pid) {
    var t = curTeam(), P = U.planner;
    if (!mayPlan(t)) return;
    if (saving(t)) return;
    if (!t || !P || S.view !== "lineup" || (S.wk != null && !P.isFuture(S)) || !S.model || !S.model.byId[String(pid)]) return;
    S.planFor = String(pid); S.sheet = "planfor"; render();
  }
  function planForPick(slotId) {
    var pid = S.planFor; S.planFor = null;
    if (!pid || !U.planner || !U.planner.slotById(slotId)) return;
    S.planPick = slotId; planPick(pid);
  }
  // ---- R13 F3 (Keith 2026-11-26): Submit Lineup (Test target only: lib/submit.js) ----
  // Whose team this device is signed in as (MFL's answer through the worker). Submit is offered only on that team.
  function checkMe() {
    if (!S.submitMode) return;
    if (!S.writes) { S.me = { signedIn: false, why: "View-only review copy" }; return; }   // a stored sign-in is never used here
    S.me = { state: "loading" };
    U.submit.whoami(cfg).then(function (m) {
      S.me = m;
      if (S.mk) { cartLoad(); if (S.mk.restored) loadMarket(false); }   // bids the phone kept from an interrupted sheet come back at once (Market's reads with them); another team's are dropped
      // F11 (Keith 2026-11-26): signed in, the app opens on the owner's own team first
      if (m.signedIn && S.model && S.model.teams.some(function (x) { return x.id === m.fid; }) && S.teamId !== m.fid) { S.teamId = m.fid; setPref("team", m.fid); S.open = {}; }
      render(true);
      if (S.tab === "team" && S.sub === "contracts") ensureUsage(false);   // signed in: the limits header can read the owner's own counts
      if (S.tab === "team" && S.sub === "trades") loadTrades(false);
      ensureHome();   // signed in now: Home can show your bids and the trades sent to you
      if (S.rs && S.rs.nf === "mine" && S.tab === "market" && S.mk && S.mk.sub === "news") rsNews(false);
      if (S.tab === "market" && S.mk && m.signedIn) mkPending();
    });
  }
  // C-25: a background refresh never lands under something the owner is doing: an open sheet or profile, Players, a send on its way, or an
  // unsubmitted lineup plan. It waits for the next return or tab change instead.
  function canRefresh() {
    return !!S.model && !S.copy && !S.sample.on && S.load.core !== "loading" && !S.sheet && !S.profile && !(S.fd && S.fd.open) &&
      !(S.submit && S.submit.state === "sending") && !(S.mk && S.mk.busy) && !(S.tr && S.tr.busy) && !(S.cx && S.cx.ext && S.cx.ext.busy) &&
      !(S.ox && S.ox.sending && Object.keys(S.ox.sending).some(function (k) { return S.ox.sending[k]; })) &&
      !(S.om && S.om.sending && Object.keys(S.om.sending).some(function (k) { return S.om.sending[k]; })) && !ownPlan() && !trDraftOpen() && !mkCartOpen();
  }
  // round 5 MAT-1: a trade being built (or countered) is the owner's work: the refresh waits rather than swap the league under it or drop it
  function trDraftOpen() {
    var T = S.tr; if (!T) return false;
    var any = function (o) { return !!o && Object.keys(o).some(function (k) { var v = o[k]; return v && (typeof v !== "object" || Object.keys(v).length); }); };
    var d = T.d || {}, d3 = T.d3 || {};
    return !!(T.counter || d.to || any(d.give) || any(d.get) || d.capGive || d.capGet || String(d.note || "").trim() || d3.b || d3.c || any(d3.give) || any(d3.cap) || String(d3.note || "").trim());
  }
  // round 5 MAT-2: Market's automatic re-reads (coming back, the run timer) wait while a bid or add sheet is open
  function mkAuto() { if (S.tab === "market" && S.mk && S.sheet !== "mkbid" && S.sheet !== "mkadd" && !S.mk.busy) loadMarket(false); }
  // Codex MAT-1: when a background refresh lands, a bid, add or extension that was started and then closed without sending is dropped: it was
  // built from the old data, so the owner starts it again from the new (nothing in a sheet that is open is ever touched: canRefresh waits)
  function dropDrafts() {
    if (S.mk && !S.mk.busy) { S.mk.bs = null; S.mk.ad = null; }
    if (S.cx && S.cx.ext && !S.cx.ext.busy) S.cx.ext = null;
    if (S.ox && S.ox.sheet && !S.ox.sheet.busy) S.ox.sheet = null;
    if (S.om && S.om.sheet && !S.om.sheet.busy) S.om.sheet = null;
  }
  function maybeRefresh() {
    var now = Date.now();
    // C-24: back after a league read that failed (no data on screen, or an offline saved copy): try again by itself, at most every 30 s
    if ((!S.model && S.load.core === "error") || (S.copy && S.copy.state === "failed")) { if (now - (S.coreTried || 0) > 30000 && !S.sample.on) loadCore(); return; }
    if (S.bg && (S.bg.state === "loading" || (S.bg.state === "failed" && now - S.bg.at < 60000))) return;
    if (!S.coreAt || now - S.coreAt < REFRESH_MS || !canRefresh()) return;
    loadCore(true);
  }
  function ownPlan() {
    var P = U.planner;
    if (!S.submitMode || !S.me || !S.me.signedIn || !S.model || !P) return null;
    var t = S.model.teams.filter(function (x) { return x.id === S.me.fid; })[0]; if (!t) return null;
    var D = P.draftOf(S, t); return D.ok && D.unsaved ? { t: t, D: D } : null;
  }
  function doSubmit(then) {
    if (copyHeld()) return;   // a saved copy is on screen: nothing is sent
    var P = U.planner, t = curTeam(), own = ownPlan();
    if (!own || !t || own.t.id !== t.id || (S.submit && S.submit.state === "sending")) return;
    var v = P.validate(S, t, own.D.draft); if (v.problems) return;              // a broken lineup (two slots, wrong slot, bye, over a range) is never sent
    var starters = P.SLOTS.map(function (sl) { return own.D.draft[sl.id]; }).filter(Boolean);
    if (!starters.length) return;                                              // MFL refuses an empty lineup ("Missing Starters"); Keith 2026-11-26: "A"
    var wk = P.planWeek(S), future = P.isFuture(S);
    if (future && !S.futureOk) return;                                         // never a future week to a worker that would write the current one
    var sent = S.plans[t.id];
    S.submit = { state: "sending", fid: t.id }; render(true);
    // Keith 2026-12-06: read MFL's week again right before sending; a week that can't be verified, or that moved on, is never sent
    loader.loadWeekNow().then(function (read) {
      var held = U.submit.weekCheck(read, wk, future);
      return held ? held : U.submit.lineup(cfg, t.id, wk, starters, future ? { future: true } : null);
    }).then(function (r) {
      r.fid = t.id; S.submit = r;
      // Keith 2026-12-07: a rollover refusal shows no MFL button (#1649 review). A week that couldn't be confirmed says "set it on MFL", so it
      // keeps the button (decision N6), as on 1.0 and Game Day.
      if (r.code === "week_unverified") { r.link = S.mflLineupUrl; r.linkText = "Set it on MFL"; }
      // Item 2 (Keith 2026-12-06/07): it may have saved, so look first: MFL's Lineup Details for this team and the week that was sent
      if (r.uncertain) { r.link = mflLineupDetailsUrl(t.id, r.week || wk); r.linkText = "Check on MFL"; }
      // Keith 2026-12-08 (fix #2): the changes stay, marked unsaved, until MFL is read back and matches. Anything else keeps them.
      var ok = r.state === "confirmed", shows = r.starters && r.week === String(wk);   // MFL's own starters for the week that was sent
      if (ok) delete S.plans[t.id];
      else if (sent && S.plans[t.id] === sent) {
        if (shows) { sent.rebase = true; r.text = "Your changes are still here, not saved."; }
        sent.note = { text: r.state === "refused" ? "Not saved: the last send didn’t go through." : r.uncertain ? "Couldn’t confirm the last send." : shows ? "MFL shows a different lineup." : "Couldn’t confirm this week’s lineup.", link: r.link || "", linkText: r.linkText || "" };
      }
      if (shows) {
        // MFL's answer is now the saved lineup: this week's from the answer, a later week's re-read
        if (!future) { t.lineup = { state: "ok", count: r.starters.length, ids: r.starters.slice(), sent: true }; scLoad(true); }   // sent: the score feed may still hold the lineup from before the send
        else { S.intel.wk[wk] = null; intelRead(S.intel.wk, wk, function (f) { return loader.loadWeekly(wk, f); }, true); }
      }
      S.afterResult = then && r.state === "confirmed" ? then : null;
      S.sheet = "result"; render();                                            // the big result pop-up; OK closes it
    });
  }
  // "Any time you want to navigate off the page without saving have a warning": leaving the signed-in team's Lineup with changes not submitted
  // is held, and a sheet asks to submit, discard or keep editing. Closing or reloading the page asks through the browser.
  var LEAVES = { nav: function (v) { return v !== "team"; }, sub: function (v) { return v !== "roster"; }, view: function (v) { return v === "byes"; },
    pickteam: function (v, fid) { return fid !== S.teamId; }, pickweek: function (v) { return !S.model || !U.planner || String(v) !== String(U.planner.planWeek(S)); } };   // leaving the week being planned
  function leaveGuard(act, v, el) {
    if (!LEAVES[act] || !ownPlan() || S.teamId !== S.me.fid || S.tab !== "team" || S.sub !== "roster" || S.view !== "lineup") return false;
    var fid = el && el.getAttribute ? el.getAttribute("data-fid") : null;
    if (!LEAVES[act](v, fid)) return false;
    S.leave = { act: act, v: v, fid: fid }; S.sheet = "leave"; render(); return true;
  }
  function replayLeave(discard) {
    var L = S.leave, own = ownPlan(); S.leave = null; S.sheet = null;
    if (discard && own) delete S.plans[own.t.id];
    if (!L) return render();
    handle(L.act, L.v, { getAttribute: function (k) { return k === "data-fid" ? L.fid : k === "data-v" ? L.v : k === "data-act" ? L.act : null; } });
  }
  window.addEventListener("beforeunload", function (ev) { if (ownPlan() || mkBuilding()) { ev.preventDefault(); ev.returnValue = ""; } });
  // Keith 2026-12-06 "keep the manual Reload action and protect unsaved lineup edits": iPhone Safari does not ask before a page is left, so the
  // update bar's Reload asks here, with the same Submit / Discard / Keep editing sheet, on the lineup that has the changes. No script reloads the
  // page (the build scan refuses it): after Submit or Discard the owner taps Reload again.
  function holdReload() {
    var own = ownPlan(); if (!own) return false;
    if (S.profile) { S.profile = null; S.ret = null; try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* the card is closed either way */ } }
    if (S.teamId !== own.t.id) { S.teamId = own.t.id; setPref("team", own.t.id); S.open = {}; }
    S.tab = "team"; S.sub = "roster"; S.view = "lineup"; S.leave = { act: "updreload" }; S.sheet = "leave"; render(); return true;
  }

  // F5 (Keith 2026-11-26): MFL Optimal Starters. The best legal lineup by projected points (planner.optimal: started games stay, only startable
  // players, MFL's ranges by the slot model) becomes the plan; the owner reviews it and submits. Own team only, projections loaded.
  // Game times and the server's clock, no older than a minute when Optimal is pressed (Keith 2026-12-24): a page can sit open for hours, the NFL moves
  // games, and the phone's own clock can be wrong. Resolves to "" when ready, else what to tell the owner; the lineup on screen stays as it is.
  var LOCKS_FRESH = 60, LOCKS_WAIT = 12 * 1000;
  function locksFresh(wk) { var mu = S.intel.mu[wk], a = mu && mu.state === "ok" ? Date.now() - mu.at : -1; return a >= 0 && a < LOCKS_FRESH * 1000 && S.clock.age() < LOCKS_FRESH; }
  function refreshLocks(wk) {
    var no = "Game times couldn’t be checked, so your lineup wasn’t changed. Try Optimal again in a moment.", mine = gen;
    var late = new Promise(function (res) { setTimeout(function () { res(null); }, LOCKS_WAIT); });
    return Promise.race([late, Promise.all([loader.loadWeekNow(), loader.loadMatchups(wk, true)])]).then(function (r) {
      if (mine !== gen) return "gone";
      if (!r || r[0].state !== "ok" || r[1].state !== "ok" || S.clock.age() >= LOCKS_FRESH) return no;
      var w = parseInt(r[0].data && r[0].data.week, 10);
      if (w > 0 && w !== wk) return "The lineup week changed to Week " + w + ". Reload to set it.";
      S.intel.mu[wk] = { state: "ok", data: r[1].data, at: r[1].at || Date.now() };
      return "";
    }, function () { return no; });
  }
  function doOptimal(checked) {
    var t = curTeam(), P = U.planner, wk = S.model && S.model.week;
    if (P && P.isFuture(S)) return;   // Optimal uses this week's projections only
    if (!t || !P || !mayPlan(t) || !S.submitMode || !S.intel.proj || !S.intel.proj[wk] || S.intel.proj[wk].state !== "ok") return;
    var D = P.draftOf(S, t); if (!D.ok) return;
    if (checked !== true && !locksFresh(wk)) {
      if (S.optWait) return;
      S.optWait = true; S.optNote = { fid: t.id, text: "Checking game times…" }; render(true);
      refreshLocks(wk).then(function (why) {
        S.optWait = false;
        if (why === "gone" || curTeam() !== t || S.model.week !== wk) { S.optNote = null; return; }
        S.optNote = why ? { fid: t.id, text: why } : null;
        if (why) render(true); else doOptimal(true);
      });
      return;
    }
    var live = U.views.lineupLiveFor(S, t, D);   // the same number each row and swap list shows (parity item 3)
    var best = P.optimal(S, t, D.draft, function (p) { return U.views.rowProj(S, p, wk, live).value; }, D.base);
    if (!best.ok) { S.optNote = { fid: t.id, text: best.why }; render(true); return; }   // the lineup on screen stays as it is
    var next = P.arrange(S, best.draft);
    if (!P.playerChanges(D.base, next)) { delete S.plans[t.id]; S.optNote = { fid: t.id, text: "Already your best lineup." }; }
    else { S.plans[t.id] = { week: wk, base: P.sig(D.base), draft: next }; S.optNote = P.sig(next) === P.sig(D.draft) ? { fid: t.id, text: "Already your best lineup." } : null; }
    render(true);
  }
  // F8 (Keith 2026-11-26): a roster move on the owner's own player. Only a move the profile offered (views.movesFor, own team, rule-checked) is sent;
  // the result is the big pop-up; a confirmed move reloads the roster from the worker.
  function doMove() {
    if (copyHeld()) return;   // a saved copy is on screen: nothing is sent
    var mv = S.move, p = mv && S.model && S.model.byId[mv.pid];
    if (!p || !U.submit || !S.submitMode || (S.submit && S.submit.state === "sending")) return;
    var offer = U.views.movesFor(S, p).filter(function (x) { return x.act === mv.act && x.ok; })[0];
    if (!offer) return;
    S.submit = { state: "sending", fid: p.franchiseId }; S.sheet = null; render(true);
    U.submit.rosterMove(cfg, p.franchiseId, p.id, mv.act).then(function (r) {
      r.fid = p.franchiseId; S.submit = r; S.move = null;
      if (r.state === "confirmed") { S.profile = null; S.penalty = { state: "idle" }; loadCore(); }   // a drop changes the roster and the cut prices
      S.sheet = "result"; render();
    });
  }
  // F9 (Keith 2026-11-26): bench the slot's starter with no replacement. Only when the planner lists the slot as open to changes (not locked).
  function planBench() {
    var t = curTeam(), P = U.planner, slotId = S.planPick;
    if (!t || !P || !slotId || !mayPlan(t)) return;
    var D = P.draftOf(S, t); if (!D.ok || !D.draft[slotId]) return;
    var O = P.options(S, t, D.draft, slotId); if (O.blocked) return;           // a locked starter can't be moved
    var next = {}; Object.keys(D.draft).forEach(function (k) { if (k !== slotId && D.draft[k]) next[k] = D.draft[k]; });
    next = P.arrange(S, next);
    if (P.sig(next) === P.sig(D.base)) delete S.plans[t.id];
    else S.plans[t.id] = { week: P.planWeek(S), base: P.sig(D.base), draft: next };
    S.planPick = null; S.sheet = null; render(true);
  }
  function planCopy() {
    var t = curTeam(), P = U.planner;
    if (!t || !P || !mayPlan(t) || !P.isFuture(S)) return;
    var D = P.draftOf(S, t), wk = P.planWeek(S); if (!D.ok || D.from !== "none") return;
    var c = P.copyDraft(S, t, wk); if (!c) return;
    if (P.sig(c.draft) !== P.sig(D.base)) S.plans[t.id] = { week: wk, base: P.sig(D.base), draft: c.draft };
    S.copyNote = { fid: t.id, week: wk, left: c.left }; render(true);
  }
  function planPick(pid) {
    var t = curTeam(), P = U.planner, slotId = S.planPick;
    if (!t || !P || !slotId || !mayPlan(t)) return;
    var D = P.draftOf(S, t); if (!D.ok) return;
    var O = P.options(S, t, D.draft, slotId), c = O.blocked ? null : O.choices.filter(function (x) { return String(x.p.id) === String(pid) && x.ok; })[0];
    if (!c) return;                                                         // only a listed, allowed choice is ever applied
    var next = P.apply(D.draft, slotId, String(pid));
    // Keith 2026-12-09: a change in who starts is slotted by kickoff at once. A plain swap between two starters stays as the owner made it.
    if (P.playerChanges(D.draft, next)) next = P.arrange(S, next);
    if (P.sig(next) === P.sig(D.base)) delete S.plans[t.id];               // back to the recorded lineup: no plan left
    else S.plans[t.id] = { week: P.planWeek(S), base: P.sig(D.base), draft: next };
    S.planPick = null; S.sheet = null; S.optNote = null; render(true);
  }
  // ---- Trades v1 (Keith 2026-11-26): the classic app's trade flow on the test league. Every write is followed by a read-back from MFL. ----
  var TT = function () { return U.submit && U.submit.trades; };
  function trMe() { return S.tr && S.me && S.me.signedIn ? S.me.fid : ""; }
  function loadTrades(force) {
    var me = trMe(); if (!me || !TT()) { render(true); return; }
    if (force || S.tr.offers.state !== "ok") readOffers(me);
    if (force || S.tr.three.state !== "ok") readThree(me);
    if (force || S.tr.lock.state !== "ok") {
      S.tr.lock = { state: "loading" };
      TT().lock(cfg).then(function (r) { S.tr.lock = r.ok && r.body && r.body.trade_lock ? { state: "ok", data: r.body.trade_lock } : { state: "error" }; render(true); },
        function () { S.tr.lock = { state: "error" }; render(true); });
    }
    loadInv(me, false);
    render(true);
  }
  function readOffers(me) {
    S.tr.offers = { state: "loading" }; renderSoon();
    return TT().offers(cfg, me).then(function (r) {
      S.tr.offers = r.ok && r.body && r.body.ok !== false ? { state: "ok", inc: r.body.incoming || [], out: r.body.outgoing || [], at: Date.now() } : { state: "error", why: U.trades.why(r, "Couldn’t read your offers.") };
      renderSoon(); return S.tr.offers;
    }, function () { S.tr.offers = { state: "error", why: "Couldn’t connect." }; renderSoon(); return S.tr.offers; });
  }
  function readThree(me) {
    S.tr.three = { state: "loading" };
    return TT().threeList(cfg, me).then(function (r) {
      S.tr.three = r.ok && r.body && r.body.ok !== false ? { state: "ok", list: r.body.trades || r.body.three_way || [] } : { state: "error", why: U.trades.why(r) };
      renderSoon(); return S.tr.three;
    }, function () { S.tr.three = { state: "error" }; renderSoon(); return S.tr.three; });
  }
  function loadInv(fid, force) {
    if (!fid || (!force && S.tr.inv[fid] && S.tr.inv[fid].state !== "error")) return;
    S.tr.inv[fid] = { state: "loading" };
    TT().assets(cfg, fid).then(function (r) {
      S.tr.inv[fid] = r.ok && r.body && Array.isArray(r.body.players) ? { state: "ok", players: r.body.players, future_picks: r.body.future_picks || [] } : { state: "error", why: U.trades.why(r, "Couldn’t read this team.") };
      render(true);
    }, function () { S.tr.inv[fid] = { state: "error", why: "Couldn’t connect." }; render(true); });
  }
  function trDraftChanged() {
    var me = trMe();
    if (S.tr.mode === 3) {   // cap money per movement, held to its maximum
      var d3 = S.tr.d3;
      Object.keys(d3.cap).forEach(function (g) { var inv = S.tr.inv[g]; Object.keys(d3.cap[g]).forEach(function (to) { d3.cap[g][to] = Math.min(d3.cap[g][to], U.trades.maxCapK(inv, d3.give[g] || {}, to)); }); });
    } else { var d = S.tr.d, B = U.trades.build(S, me); d.capGive = B.capGive; d.capGet = B.capGet; }
    render(true);
  }
  function trBuild(me) { return S.tr.mode === 3 ? U.trades.build3(S, me) : U.trades.build(S, me); }
  function trCheck() {
    if (copyHeld()) return;   // a saved copy is on screen: nothing is sent
    var me = trMe(), B = me && trBuild(me);
    if (!B || !B.ready) return;
    S.tr.chk = { state: "loading", sig: B.sig }; render(true);
    TT().check(cfg, me, B.movements).then(function (r) {
      if (S.tr.chk.sig !== B.sig) return;   // the offer changed while it was being checked
      S.tr.chk = r.ok && r.body && r.body.ok !== false && r.body.compliance ? { state: "ok", sig: B.sig, c: r.body.compliance } : { state: "error", sig: B.sig, why: U.trades.why(r, "Couldn’t check this trade.") };
      render(true);
    }, function () { if (S.tr.chk.sig === B.sig) { S.tr.chk = { state: "error", sig: B.sig, why: "Couldn’t connect." }; render(true); } });
  }
  function trResult(r) { r.kind = "trade"; S.submit = r; S.sheet = "result"; S.tr.busy = false; if (r.state === "confirmed" && S.tr.view !== "build") S.tr.view = "list"; render(); }
  // Keith 2026-11-27: a counter went through on MFL but the phone showed "No answer" (the worker answered OK after 13 s; the reply never reached the
  // phone). So a lost reply is never the last word: the app reads MFL (or the worker's Ménage list) back and reports what is actually there.
  function pad4s(x) { var t = String(x == null ? "" : x).trim(); return t ? ("0000" + t).slice(-4) : ""; }
  function lostText(e) { return String((e && e.message) || e || "no reply"); }
  function trId(o) { return String((o && (o.trade_id || o.proposal_id)) || "").replace(/\D/g, ""); }
  function trOutIds() { var O = S.tr.offers; return O && O.state === "ok" ? (O.out || []).map(trId) : []; }
  function threeIds() { var T = S.tr.three; return T && T.state === "ok" ? (T.list || []).map(function (t) { return String(t.id); }) : []; }
  // Ménage: saved by the worker (it asks both teams); confirmed only when the worker's Ménage list for this team shows it.
  function tr3Send() {
    if (copyHeld()) return;   // a saved copy is on screen: nothing is sent
    var me = trMe(), B = me && U.trades.build3(S, me), G = U.trades.gate(S);
    if (!B || !U.trades.canSend(S, B, G)) return;
    var head = { okTitle: "Ménage sent", noTitle: "Ménage NOT sent" }, before = threeIds(), team = [pad4s(S.tr.d3.b), pad4s(S.tr.d3.c)].sort().join();
    S.tr.busy = true; render(true);
    var check = function (id, key, lost) {
      return readThree(me).then(function (L) {
        var found = L.state === "ok" && (L.list || []).some(function (t) {
          if (id) return String(t.id) === id;
          var fids = (t.participants || []).map(function (p) { return pad4s(p.fid); }).filter(function (f) { return f !== me; }).sort().join();
          return before.indexOf(String(t.id)) < 0 && fids === team;   // a lost reply: a new one with these two teams
        });
        if (found) { S.tr.d3 = U.trades.blankDraft3(); S.tr.chk = { state: "idle", sig: "" }; S.tr.note = false; S.tr.view = "list"; }
        trResult(Object.assign(head, found ? { state: "confirmed", text: "Waiting on both teams.", key: key } : lost ? { state: "unconfirmed", title: "No answer", text: "It isn’t on the Ménage list. Check before sending again." } : { state: "unconfirmed", title: "Sent, not confirmed", text: "Not on the trade list yet.", key: key }));
      });
    };
    TT().threeCreate(cfg, me, B.body).then(function (r) {
      var b = r.body || {}, id = String((b.trade && b.trade.id) || b.id || "");
      if (!r.ok || b.ok === false) return trResult(Object.assign(head, { state: "refused", text: "Nothing was sent.", reason: U.trades.why(r), key: r.key }));
      return check(id, r.key, "");
    }, function (e) { return check("", "", lostText(e)); });
  }
  function tr3Act(kind, id) {
    if (copyHeld()) return;   // a saved copy is on screen: nothing is sent
    var me = trMe(); if (!me || S.tr.busy) return;
    var head = kind === "cancel" ? { okTitle: "Ménage canceled", noTitle: "Not canceled" } : kind === "accept" ? { okTitle: "Accepted", noTitle: "NOT accepted" } :
      kind === "decline" ? { okTitle: "Ménage declined", noTitle: "NOT declined" } : { okTitle: "Re-checked", noTitle: "Still held" };
    S.tr.busy = true; S.sheet = null; render(true);
    var check = function (b, key, lost) {
      return readThree(me).then(function (L) {
        var t = L.state === "ok" ? (L.list || []).filter(function (x) { return String(x.id) === String(id); })[0] : null;
        var mineNow = t && (t.participants || []).filter(function (p) { return p.fid === me; })[0];
        var done = kind === "cancel" || kind === "decline" ? L.state === "ok" && (!t || t.status === "cancelled") :
          kind === "accept" ? L.state === "ok" && (!t || (mineNow && mineNow.state === "accepted") || t.status !== "collecting") : !lost;
        var text = kind === "accept" ? (t && t.state_view && t.state_view.label ? String(t.state_view.label) + "." : "Confirmed.") : kind === "recheck" ? String(b.message || "Checked again.") : "Confirmed.";
        trResult(Object.assign(head, done ? { state: "confirmed", text: text, key: key } : lost ? { state: "unconfirmed", title: "No answer", text: "The Ménage list doesn’t show the change." } : { state: "unconfirmed", title: "Not confirmed", text: "Not on the trade list yet.", key: key }));
      });
    };
    (kind === "cancel" ? TT().threeCancel(cfg, me, id) : kind === "accept" || kind === "decline" ? TT().threeRespond(cfg, me, id, kind) : TT().threeRecheck(cfg, me, id)).then(function (r) {
      var b = r.body || {};
      if (!r.ok || b.ok === false) return trResult(Object.assign(head, { state: "refused", text: "Nothing changed.", reason: U.trades.why(r), key: r.key }));
      return check(b, r.key, "");
    }, function (e) { return check({}, "", lostText(e)); });
  }
  function trSend(capAck) {
    if (copyHeld()) return;   // a saved copy is on screen: nothing is sent
    if (S.tr.mode === 3 && !S.tr.counter) return tr3Send();
    var me = trMe(), B = me && U.trades.build(S, me), G = U.trades.gate(S), ctr = S.tr.counter;
    if (!B || !U.trades.canSend(S, B, G)) return;
    var head = ctr ? { okTitle: "Counter sent", noTitle: "Counter NOT sent" } : { okTitle: "Offer sent", noTitle: "Offer NOT sent" }, before = trOutIds();
    S.tr.busy = true; S.sheet = null; S.tr.ack = null; render(true);
    var check = function (key, lost) {
      return readOffers(me).then(function (O) {
        var fresh = O.state === "ok" ? (O.out || []).filter(function (o) { return before.indexOf(trId(o)) < 0; }) : [];
        var found = O.state === "ok" ? U.trades.findSent(fresh, B.body.to_franchise_id, B.expect) : null;
        if (found && ctr && trOffer(ctr.tid)) found = null;   // a counter is done only when the original offer is gone too
        if (found) { S.tr.d = U.trades.blankDraft(); S.tr.chk = { state: "idle", sig: "" }; S.tr.note = false; S.tr.counter = null; S.tr.view = "list"; }
        trResult(Object.assign(head, found ? { state: "confirmed", text: "Confirmed on MFL.", key: key } : lost ? { state: "unconfirmed", title: "No answer", text: "It isn’t on MFL’s offer list. Check MFL before sending again." } : { state: "unconfirmed", title: "Sent, not confirmed", text: "Not on MFL’s offer list yet.", key: key }));
      });
    };
    // A counter is the classic app's COUNTER: the worker declines the offer on MFL and sends this one back to the team that made it.
    (ctr ? TT().counter(cfg, me, ctr.tid, B.body) : TT().create(cfg, B.body, capAck)).then(function (r) {
      var b = r.body || {};
      if (r.status === 409 && b.code === "cap_overage_ack_required" && b.cap_ack_needed && !capAck) { S.tr.busy = false; S.tr.ack = b.cap_ack_needed; S.sheet = "trackSend"; render(); return; }
      if (!r.ok || b.ok === false) return trResult(Object.assign(head, { state: "refused", text: "Nothing was sent to MFL.", reason: U.trades.why(r), key: r.key }));
      return check(r.key, "");
    }, function (e) { return check("", lostText(e)); });
  }
  function trOffer(tid) { var O = S.tr.offers; return O.state === "ok" ? (O.inc || []).concat(O.out || []).filter(function (o) { return String(o.trade_id || o.proposal_id || "").replace(/\D/g, "") === String(tid); })[0] || null : null; }
  function trReview(tid) {
    if (copyHeld()) return;   // a saved copy is on screen: nothing is sent
    var me = trMe(), o = trOffer(tid); if (!me || !o) return;
    var keep = S.tr.rv && S.tr.rv.tid === tid ? S.tr.rv.ackMsg : "";
    S.tr.rv = { tid: tid, offer: o, state: "loading", ackMsg: keep }; S.tr.view = "review"; S.sheet = null; render(); ensurePts(false);
    var x = U.trades.offerSides(S, o, me);
    // An offer to me: the worker's accept review (read-only). One I sent: the same cap / loaded-contract check, from its movements.
    var ask = x.inc ? TT().action(cfg, me, "preview", tid, "") : TT().check(cfg, me, trMovements(me, x)).then(function (r) {
      return r.ok && r.body && r.body.ok !== false && r.body.compliance ? { ok: true, status: 200, body: { ok: true, compliance: r.body.compliance } } : r; });
    ask.then(function (r) { if (S.tr.rv && S.tr.rv.tid === tid) { Object.assign(S.tr.rv, U.trades.review(r)); render(true); } },
      function () { if (S.tr.rv && S.tr.rv.tid === tid) { S.tr.rv.state = "error"; S.tr.rv.why = "Couldn’t connect."; render(true); } });
  }
  function trMovements(me, x) {
    var mv = function (from, to, toks) { var cap = 0, at = []; toks.forEach(function (t) { var m = /^BB_(\d+(?:\.\d+)?)$/.exec(t); if (m) cap += Math.round(Number(m[1]) / 1000); else at.push(/^\d+$/.test(t) ? "P_" + t : t); }); return { from: from, to: to, asset_tokens: at, cap_k: cap }; };
    return [mv(me, x.other, x.give), mv(x.other, me, x.get)].filter(function (m) { return m.asset_tokens.length || m.cap_k > 0; });
  }
  // Lineup impact: MFL's projections for the current week through Week 17, and this season's points, read once per visit (Keith 2026-11-26).
  function ensurePts(force) {
    if (!S.tr || !U.tradeimpact || !TT() || !TT().weekProj) return;
    ensurePerformance(!!force);   // season points and PPG of the players moving: the finished weeks (parity item 5)
    if (!force && S.tr.pts && S.tr.pts.state !== "error") return;
    var W = U.tradeimpact.weeks(S); if (!W.length) return;
    S.tr.pts = { state: "loading" };
    var rows = function (r, key) { var o = {}, b = r && r.ok && r.body && r.body[key], a = b && b.playerScore; (a == null ? [] : Array.isArray(a) ? a : [a]).forEach(function (x) { if (x && x.id != null) o[String(x.id)] = x.score; }); return b ? o : null; };
    var weekRows = function (w) {   // the same read, and the same freshness, as Lineup and Market (parity item 3)
      if (projShared()) return loader.weekProjections(w, !!force).then(function (r) { return r.state === "ok" ? r.data.all : null; });
      return TT().weekProj(cfg, w).then(function (r) { return rows(r, "projectedScores"); }, function () { return null; });
    };
    Promise.all(W.map(weekRows))
      .then(function (res) {
        var proj = {}, any = false; W.forEach(function (w, i) { if (res[i]) { proj[w] = res[i]; any = true; } });
        S.tr.pts = any ? { state: "ok", proj: proj } : { state: "error" };
        render(true);
      });
  }
  function tr3Review(id) {
    var me = trMe(), L = S.tr.three, t = L.state === "ok" ? (L.list || []).filter(function (x) { return String(x.id) === String(id); })[0] : null; if (!me || !t) return;
    S.tr.rv3 = { id: id, trade: t }; S.tr.view = "review3"; S.sheet = null; render(); ensurePts(false);
    TT().threeDetail(cfg, me, id).then(function (r) { if (S.tr.rv3 && S.tr.rv3.id === id && r.ok && r.body && r.body.trade) { S.tr.rv3.trade = r.body.trade; render(true); } }, function () { /* the list's copy stays */ });
  }
  function trAckCap() {
    if (copyHeld()) return;   // a saved copy is on screen: nothing is sent
    var me = trMe(), rv = S.tr.rv; if (!me || !rv || rv.ackBusy) return;
    rv.ackBusy = true; render(true);
    TT().action(cfg, me, "ack_cap", rv.tid, "").then(function (r) { rv.ackBusy = false; rv.ackMsg = r.ok && r.body && r.body.ok === true ? "Acknowledged." : U.trades.why(r, "Couldn’t acknowledge."); trReview(rv.tid); },
      function () { rv.ackBusy = false; rv.ackMsg = "Couldn’t connect."; render(true); });
  }
  // accept | reject | revoke. A confirmed result needs MFL's own answer afterwards: the offer is gone from the pending list, and for an accept the players
  // received are on the owner's MFL roster.
  var TR_ACT = { accept: { ok: "Trade accepted", no: "Trade NOT accepted" }, reject: { ok: "Offer declined", no: "Offer NOT declined" }, revoke: { ok: "Offer canceled", no: "Offer NOT canceled" } };
  function trAct(verb, tid, note) {
    if (copyHeld()) return;   // a saved copy is on screen: nothing is sent
    var me = trMe(), o = trOffer(tid), M = TR_ACT[verb]; if (!me || !o || !M || S.tr.busy) return;
    if (verb === "accept" && !(S.tr.rv && S.tr.rv.data && S.tr.rv.data.canAccept && U.trades.gate(S).ok)) return;
    var x = U.trades.offerSides(S, o, me), head = { okTitle: M.ok, noTitle: M.no };
    S.tr.busy = true; S.sheet = null; render(true);
    var check = function (key, lost, review) {
      var players = verb === "accept" ? x.get.filter(function (t) { return /^\d+$/.test(t); }) : [];
      var rosterCheck = players.length ? TT().rosterIds(cfg, me).then(function (ids) { return players.every(function (p) { return ids.indexOf(p) >= 0; }); }, function () { return false; }) : Promise.resolve(true);
      return Promise.all([readOffers(me), rosterCheck]).then(function (res) {
        var gone = res[0].state === "ok" && !trOffer(tid), done = gone && res[1];
        if (verb === "accept" && done) { S.profile = null; S.tr.inv = {}; S.penalty = { state: "idle" }; loadCore(); }
        trResult(Object.assign(head, done ? { state: "confirmed", text: "Confirmed on MFL." + (review || ""), key: key } : lost ? { state: "unconfirmed", title: "No answer", text: "MFL " + (verb === "accept" ? "doesn’t show the trade yet." : "still lists the offer.") + " Check MFL before trying again." } : { state: "unconfirmed", title: "Sent, not confirmed", text: verb === "accept" ? "Not on your MFL roster yet." : "MFL still lists the offer.", key: key }));
      });
    };
    TT().action(cfg, me, verb, tid, note || "").then(function (r) {
      var b = r.body || {};
      if (b.code === "execution_unconfirmed" || b.code === "execution_in_progress") return trResult(Object.assign(head, { state: "unconfirmed", title: "Not confirmed", text: "Not confirmed on MFL. It wasn’t sent again.", key: r.key }));
      if ((!r.ok || b.ok === false) && b.code !== "already_executed") return trResult(Object.assign(head, { state: "refused", text: "Nothing changed on MFL.", reason: U.trades.why(r), key: r.key }));
      return check(r.key, "", b.needs_review || b.execution_state === "executed_needs_review" ? " The commissioner finishes the contract step." : "");
    }, function (e) { return check("", lostText(e), ""); });
  }
  // ---- Market R14 (Keith 2026-11-28) ----
  var WV = function () { return U.submit && U.submit.waivers; };
  var MK = function () { return U.market; };
  function mkMe() { return S.mk && S.me && S.me.signedIn ? S.me.fid : ""; }
  var mkSeq = 0;
  function mkRead(key, ask, parse, also) {
    // B-01: a read asked again because it is past its limit keeps its rows on screen until the new answer arrives (busy), then replaces them.
    // Codex MAT-2: each read has a number; only the newest one for its key (and not one from before Reload) may write its answer.
    var m = S.mk, had = m[key] && m[key].state === "ok" ? m[key] : null, tok = ++mkSeq, now = Date.now();
    m.tok = m.tok || {}; m.tok[key] = tok;
    m[key] = had ? Object.assign({}, had, { busy: true, since: now }) : { state: "loading", since: now }; renderSoon();   // C-04: Market's eight reads start in one frame
    function land(v, body) { if (S.mk !== m || m.tok[key] !== tok) return m[key]; m[key] = v; if (also && body) { try { also(body); } catch (e) { /* each side list records its own error (hot/cold's does); nothing else may throw here */ } } renderSoon(); return v; }   // also: a side list from the same answer (round 2 MAT-2)
    return ask().then(function (r) {
      var d = null;
      try { d = r && r.ok && r.body && r.body.ok !== false ? parse(r.body) : null; } catch (e) { d = null; }   // round 3: an answer that can't be read is an error, never a stuck "loading"
      if (d != null) return land({ state: "ok", data: d, at: Date.now() }, r.body);
      return land({ state: "error", why: MK().why(r, "Couldn’t reach MFL."), failedAt: Date.now() });
    }, function (e) { return land({ state: "error", why: String((e && e.message) || e), failedAt: Date.now() }); });
  }
  // Keith 2026-11-28 phone review ("espn, yahoo, cbs they all show projected points"): MFL's projections for the lineup week, one read per week
  function mkProj(force) {
    var m = S.mk, wk = S.model && S.model.week, TTs = TT();
    if (!m || !wk || !TTs || !TTs.weekProj) return;
    if (projShared()) return projNeed(wk, !!(force && S.pj[wk] && S.pj[wk].failedAt));
    if (!force && m.projWeek === wk && (m.proj.state === "ok" || m.proj.state === "loading" || (m.proj.state === "error" && Date.now() - (m.proj.failedAt || 0) < 30000))) return;
    m.projWeek = wk;
    mkRead("proj", function () { return TTs.weekProj(cfg, wk); }, function (b) { return MK().projMap(b, wk); });
  }
  // Keith 2026-11-28 ("Like this"): each row's game line, from the same lineup-week matchups read Team › Performance uses
  function mkGames(force) {
    var wk = S.model && S.model.week; if (!wk || !S.mk) return;
    var mu = S.intel.mu[wk];
    if (!mu || (force && mu.state === "error")) intelRead(S.intel.mu, wk, function (f) { return loader.loadMatchups(wk, f); }, !!force);
  }
  // ---- Scores R15: one live-scoring read per week, refreshed while Home or League › Scores is on screen: every 30 s while a game is live (the
  // current phone app's SB_POLL_MS), every 5 min while a starter is yet to play, never once the week is final or the screen is left. ----
  var scTimer = null;
  // Team › Lineup on the current week shows Scores' points (parity item 2), so it uses Scores' reads and refresh
  function luOn() { if (!S.sc || !S.model || !(S.tab === "team" && S.sub === "roster" && S.view === "lineup")) return false; var wi = U.roster.weekInfo(S); return !!wi.cur && wi.sel === wi.cur; }
  function scVisible() { return !!S.sc && (S.tab === "home" || luOn() || (S.tab === "league" && S.lgSub !== "standings" && S.lgSub !== "schedule" && S.lgSub !== "transactions")) && !S.sample.on && !(document && document.hidden); }
  // League › Transactions: MFL's transactions for the season (kept two minutes), and the player list so a dropped or free-agent player has his name
  function ensureTx(force) {
    if (!S.tx || S.sample.on || !S.model) return;
    var L = S.lgd;
    if (!L.tx || force) intelRead(L, "tx", function (f) { return loader.loadTransactions(f); }, !!force, function () { render(true); });
    ensurePlayers(false, true);
    if (!L.cl || force) intelRead(L, "cl", function (f) { return loader.loadContractLog(f); }, !!force, function () { render(true); });   // contract moves (#1701)
  }
  // Contracts R17a: the contract calendar (kept ten minutes) and MFL's transactions (shared with League › Transactions, kept two minutes)
  // Cap & picks (Keith 2026-11-29 "1"): every team's future draft picks, one public read kept five minutes; live targets only (S.fdp)
  // Draft picks stay current (Codex #1551 MAT-1): a core reload (Reload, a confirmed trade) marks them stale and the next look reads MFL again past
  // the loader's cache; an answer older than the loader's 5 minutes is read again in the background (the old picks stay on screen meanwhile);
  // one read at a time.
  var FDP_TTL = 5 * 60 * 1000;
  function ensureFdp(force) {
    if (!S.cxUi || S.sample.on || !S.model) return;
    var stale = !!S.fdpStale, old = S.fdp && S.fdp.state === "ok" && Date.now() - (S.fdp.at || 0) > FDP_TTL;
    if (S.fdp && !force && !stale && !old) return;
    if (!force && S.fdpAsked && Date.now() - S.fdpAsked < 15000) return;   // a read is already out
    S.fdpStale = false; S.fdpAsked = Date.now();
    if (force) { S.fdp = { state: "loading" }; render(true); }
    intelRead(S, "fdp", function (f) { return loader.loadFuturePicks(f); }, !!(force || stale || old), function () { S.fdpAsked = 0; });
  }
  // The signed-in owner's own limits for the Contracts header (the Worker's GET /api/contracts/usage): read on the owner's own team, kept a minute,
  // read again after a Reload, a confirmed trade or a Retry. One read at a time. Anything but a usable answer is "Not available" on screen.
  var CXU_TTL = 60 * 1000;
  function ensureUsage(force) {
    if (!S.cxUi || !S.cx || S.sample.on || !S.model || !(S.me && S.me.signedIn && S.me.fid) || !U.submit || !U.submit.ownerUsage) return;
    var stale = !S.cxu || S.cxu.state === "error" || Date.now() - (S.cxu.at || 0) > CXU_TTL;
    if (S.cxu && !force && !stale) return;
    if (!force && S.cxuAsked && Date.now() - S.cxuAsked < 15000) return;   // a read is already out
    S.cxuAsked = Date.now();
    intelRead(S, "cxu", function () { return U.submit.ownerUsage(cfg, S.me.fid); }, !!force, function () { S.cxuAsked = 0; });
  }
  function ensureCx(force) {
    if (!S.cx || S.sample.on || !S.model) return;
    ensureUsage(!!force);
    if (!S.cx.cal || force) intelRead(S.cx, "cal", function (f) { return loader.loadContractCalendar(f); }, !!force);
    if (!S.lgd.tx || force) intelRead(S.lgd, "tx", function (f) { return loader.loadTransactions(f); }, !!force);
  }
  function cxExtOpen(pid) { S.cx.ext = { pid: pid, kind: "ext", opt: null, busy: false }; S.sheet = "cxext"; render(); }
  // Contracts R17b (Keith 2026-11-29 "Yes": Extend first): one extension, the payload from the Front Office mirror, confirmed only from MFL's read-back
  function cxExtend() {
    if (copyHeld()) return;   // a saved copy is on screen: nothing is sent
    var X = S.cx && S.cx.ext, p = X && S.model && S.model.byId[X.pid];
    if (!X || X.busy || !p || !U.submit || !S.submitMode || !(S.me && S.me.signedIn && S.me.fid === p.franchiseId)) return;
    if (X.kind === "mym") return cxMym(X, p);
    var typedBad = X.y2txt != null && X.y2 === null;   // the box holds something that isn't a whole number (untouched: the flat split shown)
    var LD = X.opt === "L" ? (S.cxUi.loadedCap(S, p).ok && !typedBad ? S.cxUi.loaded(S, p, X.y2) : null) : null;
    var opt = X.opt === "L" ? (LD && !LD.err ? LD.option : null) : S.cxUi.extOptions(p)[X.opt], payload = opt ? S.cxUi.extPayload(S, cfg, p, opt) : null;
    if (!payload || S.cxUi.sentHold(S, p)) return;   // #1572: one send per player until MFL shows his contract changed
    X.busy = true; S.cxUi.markSent(S, p, "sending", "", payload.contract_info, { kind: "extend", payload: payload });
    if (!S.cxUi.holdShared(S, p)) { S.cxUi.clearSent(S, p); X.busy = false; extendDone(p, { state: "refused", reason: "This browser isn’t keeping site data, so a send can’t be tracked across tabs. Nothing was sent. Use Front Office." }); return; }
    render(true);
    // Keith 2026-11-29: "make sure you check the loaded contract counts before allowing a loaded extension". The worker enforces the 5-loaded cap
    // only for restructures, so before a loaded extension is sent the team's contracts are read from MFL again and counted; at the cap, or when
    // the count can't be read or trusted, nothing is sent.
    var gate = X.opt === "L" ? U.submit.teamContracts(cfg, p.franchiseId).then(function (rows) { return S.cxUi.capFromRows(rows, p.id); }, function (e) { return { ok: false, why: "Couldn’t check your loaded contracts on MFL." }; }) : Promise.resolve({ ok: true });
    gate.then(function (g) {
      if (!g.ok) return { state: "refused", reason: g.why };
      return U.submit.extend(cfg, p.franchiseId, payload);
    }).then(function (r) { extendDone(p, r); });
  }
  function extendDone(p, r) {
    S.cx.ext = null; if (S.cxResendOk) delete S.cxResendOk[p.id];
    if (r.state !== "refused") S.cxUi.markSent(S, p, r.state); else S.cxUi.clearSent(S, p);   // sent (whatever MFL shows): no second send until his contract has changed; a refusal releases it
    S.submit = { state: r.state, okTitle: "Extended", noTitle: "Not extended", title: r.state === "different" ? "Check MFL" : r.state === "unconfirmed" ? "Sent, not confirmed" : "", text: r.state === "refused" ? "His contract is unchanged." : r.text, reason: r.reason || "", key: r.key, fid: p.franchiseId };
    if (r.state === "confirmed") { S.profile = null; S.penalty = { state: "idle" }; loadCore(); }
    S.sheet = "result"; render();
  }
  // #1572 Codex (MAT-1), tightened (Keith 2026-12-02: "A timeout or an unchanged MFL read alone must not be treated as proof that the
  // original request cannot still complete"). Check MFL never releases the hold. MFL holds the contract that was sent = it landed: reload
  // (his contract changed, which ends the hold). MFL doesn't hold it (yet): the original may still complete, so the only thing offered,
  // and only after a quiet period, is sending the IDENTICAL extension again: if both land, MFL ends up with the same contract, and a
  // repeated request keeps its first receipt. Different terms stay blocked. An MYM is never resent from here (message the commissioner).
  var RESEND_AFTER_MS = cfg.resendAfterMs != null ? Number(cfg.resendAfterMs) : 2 * 60 * 1000;
  function cxRecheck(pid) {
    var p = S.model && S.model.byId[pid], x = p && S.cxUi ? S.cxUi.sentOf(S, p) : null;
    if (!p || !x || !(x.state === "unconfirmed" || x.state === "sending") || !U.submit || !(S.me && S.me.signedIn && S.me.fid === p.franchiseId)) return;
    S.cxRecheckNote = { pid: pid, text: "Checking MFL…" }; render(true);
    U.submit.contractOnMfl(cfg, p.franchiseId, pid).then(function (c) {
      var norm = function (v) { return String(v || "").replace(/\s+/g, ""); };   // MFL holds the contract that was sent = it landed
      if (c && x.sent && norm(c.contractInfo) === norm(x.sent)) { S.cxRecheckNote = { pid: pid, text: "MFL shows the new contract. Reloading…" }; render(true); loadCore(); return; }
      if (!c) { S.cxRecheckNote = { pid: pid, text: "MFL doesn’t show him on your team. Message the commissioner." }; render(true); return; }
      // a resend is only ever offered while MFL shows EXACTLY the contract he had when the request went out (text, years, salary, status);
      // anything else (a correction, another change) is never written over from here
      var pr = x.prior || {};
      var unchanged = norm(c.contractInfo) === norm(pr.info) && Number(c.contractYear) === Number(pr.years) && Number(c.salary) === Number(pr.salary) && String(c.contractStatus || "") === String(pr.type || "");
      if (!unchanged) { S.cxRecheckNote = { pid: pid, text: "MFL shows a different contract from before your request. It can’t be sent again from here; message the commissioner." }; render(true); return; }
      if (x.state === "sending" && x.ended == null && S.cx && S.cx.ext && S.cx.ext.busy) { S.cxRecheckNote = { pid: pid, text: "Still sending. Wait for the answer." }; render(true); return; }
      if (Date.now() - (x.ended != null ? x.ended : x.at) < RESEND_AFTER_MS) { S.cxRecheckNote = { pid: pid, text: "MFL doesn’t show it yet. It may still go through; check again in a couple of minutes." }; render(true); return; }
      if (x.kind === "extend" && x.payload) { S.cxResendOk = S.cxResendOk || {}; S.cxResendOk[pid] = true; S.cxRecheckNote = { pid: pid, text: "MFL doesn’t show it. You can send the same request again; if the first one also goes through, MFL ends up with the same contract." }; }
      else S.cxRecheckNote = { pid: pid, text: "MFL doesn’t show it. Message the commissioner with the player and the terms; it can’t be sent again from here." };
      render(true);
    }, function () { S.cxRecheckNote = { pid: pid, text: "Couldn’t read MFL. Try again in a moment." }; render(true); });
  }
  // the IDENTICAL extension request, as stored when it was first sent; nothing about it can be changed here
  function cxResend(pid) {
    if (copyHeld()) return;   // a saved copy is on screen: nothing is sent
    var p = S.model && S.model.byId[pid], x = p && S.cxUi ? S.cxUi.sentOf(S, p) : null;
    if (!p || !x || !(S.cxResendOk && S.cxResendOk[pid]) || x.kind !== "extend" || !x.payload || !U.submit || !S.submitMode || !(S.me && S.me.signedIn && S.me.fid === p.franchiseId)) return;
    if (String(x.payload.contract_info || "") !== String(x.sent || "")) return;
    delete S.cxResendOk[pid]; S.cxRecheckNote = null;
    S.cxUi.markSent(S, p, "sending");
    if (!S.cxUi.holdShared(S, p)) { S.cxRecheckNote = { pid: pid, text: "This browser isn’t keeping site data, so nothing was sent. Use Front Office." }; render(true); return; }   // the hold stays in this tab
    render(true);
    U.submit.extend(cfg, p.franchiseId, x.payload).then(function (r) { extendDone(p, r); });
  }
  // Contracts R17c (Keith 2026-11-29 "Next"): one MYM, the payload from the phone app's MYM mirror, confirmed only from MFL's read-back
  function cxMym(X, p) {
    if (copyHeld()) return;   // a saved copy is on screen: nothing is sent
    var payload = (X.opt === 2 || X.opt === 3) ? S.cxUi.mymPayload(S, cfg, p, X.opt) : null;
    if (!payload || S.cxUi.sentHold(S, p)) return;
    X.busy = true; S.cxUi.markSent(S, p, "sending", "", payload.contract_info);
    if (!S.cxUi.holdShared(S, p)) { S.cxUi.clearSent(S, p); X.busy = false; S.cx.ext = null; S.submit = { state: "refused", okTitle: "MYM done", noTitle: "No MYM", title: "", text: "His contract is unchanged.", reason: "This browser isn’t keeping site data, so a send can’t be tracked across tabs. Nothing was sent. Use Front Office.", fid: p.franchiseId }; S.sheet = "result"; render(); return; }
    render(true);
    U.submit.mym(cfg, p.franchiseId, payload).then(function (r) {
      S.cx.ext = null;
      if (r.state !== "refused") S.cxUi.markSent(S, p, r.state); else S.cxUi.clearSent(S, p);
      S.submit = { state: r.state, okTitle: "MYM done", noTitle: "No MYM", title: r.state === "different" ? "Check MFL" : r.state === "unconfirmed" ? "Sent, not confirmed" : "", text: r.state === "refused" ? "His contract is unchanged." : r.text, reason: r.reason || "", key: r.key, fid: p.franchiseId };
      if (r.state === "confirmed") { S.profile = null; S.penalty = { state: "idle" }; loadCore(); }
      S.sheet = "result"; render();
    });
  }
  // League › Schedule: the league schedule read Standings shares (kept six hours); a failed read is asked again only on Try again
  function ensureSchedule(force) {
    if (!S.sk || S.sample.on || !S.model) return;
    var L = S.lgd;
    if (!L.fs || (force && L.fs.state === "error")) intelRead(L, "fs", function (f) { return loader.loadFantasySchedule(f); }, !!force, function () { render(true); });
  }
  function scSchedule() {
    if (scTimer) { clearTimeout(scTimer); scTimer = null; }
    if (!scVisible()) return;
    // a failed read is asked again in a minute (Keith 2026-12-10: live scoring stopped refreshing), not left until Try again
    var d = U.scores.anyLive(S) ? 30000 : U.scores.anyYet(S) ? 300000 : S.sc.live && S.sc.live.state === "error" ? 60000 : 0;
    if (d) scTimer = setTimeout(function () { scTimer = null; if (scVisible()) scLoad(true); }, d);
  }
  function scLoad(force) {
    var wk = S.model && S.model.week, TTs = TT(), r = S.sc && S.sc.live;
    if (!S.sc || !wk || !TTs || !TTs.liveScoring) return;
    if (S.tab === "league" && U.scores.pastWeek(S)) {
      // a played week (Keith 2026-11-28 "Scores week picker"): MFL's weekly results for it (the read Standings uses), its NFL games and scores;
      // no live-scoring read and no refresh timer
      var pw = U.scores.week(S), rec = S.intel.wk[pw];
      if (!rec || (force && rec.state === "error")) intelRead(S.intel.wk, pw, function (f) { return loader.loadWeekly(pw, f); }, !!(force && rec));
      if (!S.intel.mu[pw]) intelRead(S.intel.mu, pw, function (f) { return loader.loadMatchups(pw, f); }, false);
      if (TTs.nflSchedule && !(S.sc.nfl && S.sc.nfl.state === "ok" && Number(S.sc.nfl.data.week) === Number(pw))) TTs.nflSchedule(cfg, pw).then(function (res) { var d = res && res.ok ? U.scores.parseNfl(res.body) : null; if (d) { S.sc.nfl = { state: "ok", data: U.scores.mergeNfl(S.sc.nfl && S.sc.nfl.state === "ok" ? S.sc.nfl.data : null, d), at: Date.now() }; U.scores.noteFinals(S); render(true); } }, function () {});
      if (TTs.standings && S.sc.stand.state === "idle") { S.sc.stand = { state: "loading" }; TTs.standings(cfg).then(function (res) { var d = res && res.ok ? U.scores.parseStand(res.body) : null; S.sc.stand = d ? { state: "ok", data: d } : { state: "error" }; render(true); }, function () { S.sc.stand = { state: "error" }; }); }
      render(true); return;   // the refresh timer is left as it is: it follows the current week (Home still refreshes)
    }
    mkProj(false); mkGames(false);
    ensureStatus(false);   // injury status moves Scores (parity item 4): asked with each refresh, re-read only once the kept answer is 4.5 minutes old
    // a read still out is waited on for 45 s at most (the read itself gives up at 20 s); past that it is asked again (Keith 2026-12-10)
    if ((r.state === "loading" || r.busy) && Date.now() - (r.askedAt || 0) < 45000) return;
    if (!force && r.state === "ok" && r.data && r.data.week === wk && Date.now() - r.at < 30000) { scSchedule(); return; }
    var seq = S.sc.liveSeq = (S.sc.liveSeq || 0) + 1;   // only the newest read's answer is used; a late answer to an abandoned read is dropped
    if (r.state === "ok") { r.busy = true; r.askedAt = Date.now(); } else S.sc.live = { state: "loading", askedAt: Date.now() };
    render(true);
    if (TTs.nflSchedule) TTs.nflSchedule(cfg, wk).then(function (res) { var d = res && res.ok ? U.scores.parseNfl(res.body) : null; if (d) { S.sc.nfl = { state: "ok", data: U.scores.mergeNfl(S.sc.nfl && S.sc.nfl.state === "ok" ? S.sc.nfl.data : null, d), at: Date.now() }; U.scores.noteFinalsNow(S); render(true); } }, function () {});   // NFL scores, refreshed with live scoring
    if (TTs.standings && S.sc.stand.state === "idle") { S.sc.stand = { state: "loading" }; TTs.standings(cfg).then(function (res) { var d = res && res.ok ? U.scores.parseStand(res.body) : null; S.sc.stand = d ? { state: "ok", data: d } : { state: "error" }; render(true); }, function () { S.sc.stand = { state: "error" }; }); }   // records, once
    if (S.sheet === "scnfl" || (S.nflRoutes && ((S.tab === "league" && S.sc.mx) || luOn()))) scEspn(true);   // the NFL scores sheet, or the players open (Keith 2026-12-06: "has ball" from ESPN): ESPN with the same refresh
    if (S.sheet === "scgame" && !(S.sc.gameRec && S.sc.gameRec.data && S.sc.gameRec.data.completed)) scGame(true);   // a game being played: its stats with the same refresh
    if (S.sheet === "scbd" && S.sc.bd && U.scores.anyLive(S)) scDetail(S.sc.bd, true, true);   // Keith 2026-12-06: an open stat sheet's lines with the same refresh
    TTs.liveScoring(cfg, wk).then(function (res) {
      if (seq !== S.sc.liveSeq) return;
      var b = res && res.ok && res.body && res.body.liveScoring ? res.body : null;
      S.sc.live = b ? { state: "ok", data: { week: wk, body: b }, at: Date.now() } : (S.sc.live.state === "ok" ? Object.assign(S.sc.live, { busy: false }) : { state: "error", why: (res && res.body && (res.body.error || res.body.message)) || ("HTTP " + (res && res.status)) });
      render(true); scSchedule();
    }, function (e) { if (seq !== S.sc.liveSeq) return; S.sc.live = S.sc.live.state === "ok" ? Object.assign(S.sc.live, { busy: false }) : { state: "error", why: String((e && e.message) || e) }; render(true); scSchedule(); });
  }
  // NFL scores from ESPN (Keith 2026-11-28 "Yes"): read when the sheet opens, again with each live refresh while it is open
  function scEspn(force) {
    var w = luOn() ? S.model.week : U.scores.week(S); if (!S.sc || !w || S.sample.on || !S.nflRoutes) return;
    loader.loadNflBoard(w, force).then(function (r) { S.sc.espn = r.state === "ok" ? { state: "ok", data: r.data, week: w, at: r.at } : { state: "error", week: w, why: r.error || "" }; if (luOn()) U.scores.noteFinalsNow(S); else U.scores.noteFinals(S); if (S.sheet === "scnfl" || (S.tab === "league" && S.sc.mx) || luOn()) render(true); });
  }
  // ESPN news and depth charts (Keith 2026-11-29): each read once per freshness window; the screen redraws when it lands
  function rsRead(kind, key, ask, force) {
    if (!S.rs || S.sample.on) return;
    var h = S.rs[kind]; if (!h[key] || h[key].state !== "ok") h[key] = { state: "loading" };
    return ask(force).then(function (r) { h[key] = r.state === "ok" ? { state: "ok", data: r.data } : { state: "error", why: r.error || "" }; renderSoon(); });
  }
  function rsRep(force) { ["social", "teams"].forEach(function (part) { rsRead("rep", part, function (f) { return loader.loadNflReported(part, f); }, force); }); }   // reporters and team sites (Keith 11-29 "A")
  function rsNews(force) {
    var team = S.rs.nteam || "";
    if (S.rs.nf === "mine" && !team) rsClubs(S.rsUi.myClubs(S), force);
    else rsRead("news", team || "all", function (f) { return loader.loadNflNews(team, f); }, force);
    rsRep(force);
  }
  // "My players": each of their NFL clubs' ESPN feeds, four at a time (a roster spans up to the whole league; each feed is kept five minutes)
  function rsClubs(codes, force) {
    if (S.sample.on) return;
    var queue = codes.slice();
    queue.forEach(function (c) { if (!S.rs.news[c]) S.rs.news[c] = { state: "loading" }; });
    function next() { var c = queue.shift(); if (c) rsRead("news", c, function (f) { return loader.loadNflNews(c, f); }, force).then(next); }
    for (var i = 0; i < 4; i++) next();
  }
  function rsDepth(team, force) { rsRead("depth", team, function (f) { return loader.loadNflDepth(team, f); }, force); }
  function rsDepthView(force) { rsDepth(S.rs.dview === "team" ? S.rs.dteam || S.rsUi.TEAMS[0] : "ALL", force); }
  function rsProfile(force) {
    var p = S.profile && U.model.playerOf(S, S.profile.pid), team = p ? U.format.commonCode(p.nflTeam || "") : "";
    if (!team) { render(true); return; }
    rsDepth(team, force); rsRead("news", team, function (f) { return loader.loadNflNews(team, f); }, force); rsRep(force);
  }
  function rsHandle(act, v) {
    var X = S.rs;
    if (act === "rsnf") { X.nf = v || "all"; X.nmore = false; render(true); rsNews(false); }
    else if (act === "rsnwin") { X.nwin = v === "14" || v === "28" ? v : "7"; X.nmore = false; render(true); }   // the time window (Keith 11-29)
    else if (act === "rsnsrc" || act === "rsnsrcsel") { X.nsrc = v || "all"; X.nmore = false; render(true); }
    else if (act === "rsnmore") { X.nmore = true; render(true); }
    else if (act === "rnfold") { X.nopen = X.nopen || {}; X.nopen[v] = !X.nopen[v]; render(true); }   // a player's other updates (Keith 11-29 "consolidate")
    else if (act === "rnleague") { X.nleague = !X.nleague; render(true); }
    else if (act === "rsnteam") { X.nteam = v || ""; render(true); rsNews(false); }
    else if (act === "rsnretry") { if (S.profile) rsProfile(true); else rsNews(true); }
    else if (act === "rsdview") { X.dview = v === "team" ? "team" : "pos"; render(true); rsDepthView(false); }
    else if (act === "rsdpos") { X.dpos = v; render(true); }
    else if (act === "rsdteam" || act === "rsdteamsel") { X.dteam = v; X.dview = "team"; render(true); rsDepthView(false); }
    else if (act === "rsdside") { X.dside = v; render(true); }
    else if (act === "rsdretry") { if (S.profile) rsProfile(true); else rsDepthView(true); }
  }
  function scRules(force) {
    if (!S.sc || S.sample.on) return;
    if (!S.sc.rules || S.sc.rules.state !== "ok") S.sc.rules = { state: "loading" };
    loader.loadScoringRules(force).then(function (r) { S.sc.rules = r.state === "ok" ? { state: "ok", data: r.data } : { state: "error", why: r.error || "" }; if (S.sheet === "scrules") render(true); });
  }
  function scGame(force) {
    var ev = S.sc && S.sc.game; if (!ev || S.sample.on || !S.nflRoutes) return;
    // every player's UPS points for the week (MFL playerScores, free agents included), beside live scoring; refreshed with the game while it is played
    var sw = U.scores.week(S); if (sw) intelRead(S.intel.scores, sw, function (f) { return loader.loadScores(sw, f); }, !!force, function () { if (S.sheet === "scgame") render(true); });
    if (!S.sc.gameRec || S.sc.gameRec.ev !== ev) S.sc.gameRec = { state: "loading", ev: ev };
    loader.loadNflGame(ev, force).then(function (r) { if (S.sc.game !== ev) return; S.sc.gameRec = r.state === "ok" ? { state: "ok", ev: ev, data: r.data } : { state: "error", ev: ev, why: r.error || "" }; if (S.sheet === "scgame") render(true); });
  }
  // B2 (Keith 2026-12-06 "Update notice now ... let them choose when to reload"): the bundled page loads v/<version>/app.js; now and then it reads its
  // own index.html (same host, never cached: _headers) and, when that names a different version, a bar says a new version is ready. Nothing reloads
  // by itself: the bar's Reload is a plain link to this page that the owner taps; with a lineup plan not yet sent it asks first (holdReload), and the
  // browser's own leave-page question still covers desktop. Bids not yet sent are already kept on the phone. An unbundled build (no version in its address) never checks.
  var OWN_VER = (function () {
    if (!document || typeof document.querySelector !== "function") return null;
    var s = document.querySelector('script[src$="/app.js"]'), m = s && /(?:^|\/)v\/([0-9a-f]{12})\/app\.js$/.exec(s.getAttribute("src") || "");
    return m ? m[1] : null;
  })(), UPD_MS = 10 * 60 * 1000;
  S.upd = { ready: false, at: 0 };
  function checkUpdate() {
    if (!OWN_VER || S.upd.ready || S.sample.on || cfg.data !== "live" || (document && document.hidden)) return;
    var now = Date.now(); if (now - S.upd.at < UPD_MS / 2) return; S.upd.at = now;   // half the timer's period, so the timer never skips a turn
    guardedFetch(location.pathname, { cache: "no-store", credentials: "omit" }).then(function (r) { return r && r.ok ? r.text() : ""; }).then(function (t) {
      var m = /["\/]v\/([0-9a-f]{12})\/app\.js/.exec(t || "");
      if (m && m[1] !== OWN_VER) { S.upd.ready = true; render(true); }
    }).catch(function () { /* offline or a failed read: try again on the next check */ });
  }
  if (OWN_VER) { setTimeout(checkUpdate, 60 * 1000); setInterval(checkUpdate, UPD_MS); }   // timers only where there is a version to compare
  if (document && document.addEventListener) document.addEventListener("visibilitychange", function () {
    if (document.hidden) return;
    if (S.cxClockAt && Date.now() >= S.cxClockAt) render(true);   // a phone that slept through a cutoff catches up at once
    checkUpdate();
    if (scVisible()) scLoad(false);   // back on the page: catch up, then the timer resumes
    maybeRefresh();                    // C-25: the league data, if it is older than five minutes
    mkAuto();   // B-01: Market's reads past their limits (not under an open bid or add sheet)
  });   // back on the page: catch up, then the timer resumes
  function scHandle(act, v, el) {
    var c = S.sc, pid = el && el.getAttribute ? el.getAttribute("data-pid") : null;
    if (act === "scopen") { S.tab = "league"; S.lgSub = "scores"; S.profile = null; S.sheet = null; render(); scLoad(false); }
    else if (act === "scmu") { c.mu = v || ""; render(true); }   // one of the viewed team's games
    else if (act === "schome") { S.tab = "league"; S.lgSub = "scores"; S.profile = null; S.sheet = null; c.wk = null; c.mu = v || ""; render(); scLoad(false); }   // A8 (11-30): a Home matchup row opens that game
    else if (act === "scall") { S.sheet = "scall"; render(); }   // All matchups (Keith 11-28: no sideways strip)
    else if (act === "scweeks") { S.sheet = "scweeks"; render(); }   // the week picker (Keith 2026-11-28)
    else if (act === "scnfl") { S.sheet = "scnfl"; render(); ensureCalendar(false); scEspn(false); }   // NFL scores (Keith 2026-11-28): ESPN through the Worker; MFL's schedule (and records) the fallback
    else if (act === "scnflclose") { S.sheet = null; render(); }
    else if (act === "scgame" && v) { c.game = v; S.sheet = "scgame"; render(); scGame(false); }   // one game's box score (Keith 2026-11-28)
    else if (act === "scgameretry") scGame(true);
    else if (act === "scrules") { S.sheet = "scrules"; render(); scRules(false); }   // Scoring settings (Keith 2026-11-28)
    else if (act === "scrulesretry") scRules(true);
    else if (act === "scweek") { var sw = parseInt(v, 10), scw = S.model && S.model.week; if (sw >= 1 && scw && sw <= scw) { c.wk = sw === scw ? null : sw; c.mu = ""; c.bd = null; S.sheet = null; render(); scLoad(false); } }
    else if (act === "scpick") { c.mu = v || ""; S.sheet = null; render(); }
    else if (act === "scallclose") { S.sheet = null; render(); }
    else if (act === "scapfull") { S.sheet = "scap"; render(); }   // Keith 2026-12-06 (layout D): the full All-Play table from the links row. Team switching lives in All matchups (the scteam change listener closes that sheet on the chosen team)
    else if (act === "scbench") { c.bench = !c.bench; render(true); }
    else if (act === "scmx") { c.mx = !c.mx; render(true); if (c.mx && S.nflRoutes && U.scores.anyLive(S)) scEspn(false); }   // the chosen game's players (Keith 2026-12-03: closed by default)
    else if (act === "scps") { c.ps = !c.ps; if (c.ps) projBase(false); render(true); }   // Projected standings (Keith 2026-11-28): the standings are read only when opened
    else if (act === "scpsretry") { projBase(true); render(true); }
    else if (act === "scap") { if (v === "live" || v === "proj") { c.ap = v; render(true); } }
    else if (act === "scapfull") { S.sheet = "scap"; c.apo = ""; c.apb = false; render(); }   // All-Play table (Keith 2026-12-07), from its box
    else if (act === "scapteam") { c.apo = c.apo === v ? "" : v; c.apb = false; render(true); }
    else if (act === "scapbench") { c.apb = !c.apb; render(true); }
    else if (act === "scretry") scLoad(true);
    else if (act === "scbd" && pid) { if (el.getAttribute("data-cur")) c.wk = null; var apEl = S.sheet === "scap" && document.querySelector ? document.querySelector(".layer .sheet") : null; c.back = S.sheet === "scap" ? { top: apEl ? apEl.scrollTop : 0 } : null; c.bd = pid; S.sheet = "scbd"; render(); scDetail(pid, false); }   // Keith 2026-11-28: tap a score for its stats
    else if (act === "scbdretry" && c.bd) scDetail(c.bd, true);
    else if (act === "scbdclose") {   // a stat sheet opened from All-Play closes back to it, where the owner was
      var back = c.back; c.back = null; c.bd = null; S.sheet = back ? "scap" : null; render();
      var apBack = back && document.querySelector ? document.querySelector(".layer .sheet") : null; if (apBack) apBack.scrollTop = back.top; }
    else if (act === "scprof" && pid) { var scEl = S.sheet && document.querySelector ? document.querySelector(".layer .sheet") : null, scBack = { sheet: S.sheet, scbd: c.bd, top: scEl ? scEl.scrollTop : 0 }; c.bd = null; S.sheet = null; openProfile(pid, false, true); if (S.ret) { S.ret.sheet = scBack.sheet; S.ret.scbd = scBack.scbd; S.ret.sheetTop = scBack.top; } }   // A7: Close returns to the stat sheet
  }
  // One player's MFL Detailed Results for the lineup week: read once per week and player (a live game's lines are read again after 60 s)
  function scDetail(pid, force, quiet) {
    var wk = U.scores.week(S), key = wk + "|" + pid, rec = S.sc.bdc[key], TTs = TT();   // the week on screen
    if (!wk || !TTs || !TTs.detailed) return;
    if (rec && (rec.state === "loading" || rec.busy)) return;
    if (!force && rec && rec.state === "ok" && (!rec.live || Date.now() - rec.at < 60000)) return;
    var keep = !!(quiet && rec && rec.state === "ok");   // Keith 2026-12-06: a refresh of an open sheet keeps its lines on screen while it reads
    if (keep) rec.busy = true; else S.sc.bdc[key] = { state: "loading" };
    render(true);
    TTs.detailed(cfg, pid, wk).then(function (r) {
      var b = r && r.body, ok = b && Array.isArray(b.lines) && b.ok !== false;   // the lines array is the proof (an unknown route answers a bare ok)
      if (!ok && keep) { rec.busy = false; rec.failed = true; return render(true); }   // a failed refresh leaves the last lines on screen, said so with their read time
      S.sc.bdc[key] = ok ? { state: "ok", data: b, at: Date.now(), live: U.scores.anyLive(S) } : { state: "error", why: b && b.found === false ? "MFL didn’t return his stats." : (b && b.error) || ("HTTP " + (r && r.status)) };
      render(true);
    }, function (e) { if (keep) { rec.busy = false; rec.failed = true; return render(true); } S.sc.bdc[key] = { state: "error", why: String((e && e.message) || e) }; render(true); });
  }
  // Home › Needs you: the injury report (for the lineup check), the waiver window, and, signed in, the bids held and the trades sent to you; each
  // asked once and reused by Team, Market and Trades.
  function ensureHome() {
    if (S.tab !== "home" || !S.model || S.sample.on) return;
    if (!S.intel.status) ensureStatus(false);
    if (S.mk && WV()) {
      if (S.mk.st.state === "idle") mkRead("st", function () { return WV().state(cfg); }, function (b) { return b; });
      if (mkMe() && S.mk.pend.state === "idle") mkPending();
    }
    if (trMe() && TT() && S.tr.offers.state === "idle") readOffers(trMe());
    ensureLeagueCal(false);
  }
  // the league's dates (the worker's /api/league-events; the loader shares the read Team › Contracts makes and keeps it 10 minutes)
  function ensureLeagueCal(force) {
    if (!S.calUi || S.sample.on || !S.model) return;
    var ny = S.model.season + 1;   // Keith 2026-12-04 (off-season Home): next season's stored dates, for when this season's have all passed
    if (loader.loadLeagueDates && (!S.intel.lcalNext || force)) intelRead(S.intel, "lcalNext", function (f) { return loader.loadLeagueDates(ny, f); }, !!force, null);
    if (S.intel.lcal && !force) return;
    if (force) { S.intel.lcal = { state: "loading" }; render(true); }
    intelRead(S.intel, "lcal", function (f) { return loader.loadContractCalendar(f); }, !!force, null);
  }
  // round 2 MAT-4: the send flow's own fresh read of your bids wins over any bids read still out (its number is the newest)
  function mkSetPend(d) { if (S.mk && S.mk.delAsk && !S.mk.busy && JSON.stringify(MK().picksOf(d, S.mk.delAsk)) !== S.mk.delSeen) S.mk.delAsk = 0; mkSetPend0(d); }
  function mkSetPend0(d) { var m = S.mk; m.tok = m.tok || {}; m.tok.pend = ++mkSeq; m.pend = { state: "ok", data: d, at: Date.now() }; }
  function mkPending() { return mkMe() ? mkRead("pend", function () { return WV().pending(cfg); }, MK().pendRounds) : Promise.resolve(null); }
  // Site review B-01: how long each Market read is trusted (minutes). The waiver state, availability, free agents and the owner's bids also go
  // stale the moment a waiver run passes; hot/cold and season scores change slowly.
  var MK_FRESH = { st: 2, av: 2, fa: 2, pend: 2, hot: 10, pts: 10, ppg: 10 }, MK_RUN = { st: 1, av: 1, fa: 1, pend: 1 }, mkTimer = null;
  function mkRunAt() { var a = S.mk && S.mk.av.state === "ok" ? S.mk.av.data : null, t = a && Number(a.next_run_unix); return t > 0 ? t * 1000 : 0; }
  function mkStale(k) {
    var x = S.mk[k], now = Date.now();
    if (!x || x.state === "idle") return true;
    if (x.state === "loading" || x.busy) return now - (x.since || 0) > 60000;   // MAT-2: one read at a time (one stuck for a minute is asked again)
    if (x.state === "error") return now - (x.failedAt || 0) > 30000;             // MAT-3: after a failure, wait 30 s (Try again and Reload don't wait)
    var run = MK_RUN[k] ? mkRunAt() : 0;
    return now - (x.at || 0) > MK_FRESH[k] * 60000 || (run > 0 && x.at < run + 15000 && now >= run + 15000);   // the run settles 15 s, as mkWatchRun waits
  }
  // Market on screen when the next waiver run passes: read once, 15 s after it (the rows say "Updating…" until then)
  function mkWatchRun() {
    if (mkTimer) { clearTimeout(mkTimer); mkTimer = null; }
    var run = mkRunAt(), wait = run - Date.now() + 15000;
    if (!run || wait <= 0 || wait > 3 * 3600 * 1000) return;
    mkTimer = setTimeout(function () { mkTimer = null; if (!(document && document.hidden)) mkAuto(); }, wait);
  }
  // Reload: Market's answers are read again (the owner's choices on the screen stay)
  function mkForget() {
    var m = S.mk; ["st", "av", "fa", "hot", "proj", "pend"].forEach(function (k) { m[k] = { state: "idle" }; }); m.cold = null; m.projWeek = null; m.tok = {};
    if (mkTimer) { clearTimeout(mkTimer); mkTimer = null; }
  }
  function loadMarket(force) {
    if (!S.mk || !WV()) return;
    ensureLeagueCal(false);   // the closed-window chip names the next league date
    // N5: the bid limit goes by the contract deadline, so the calendar is read here even where Home's calendar isn't on
    if (!S.intel.lcal && !S.sample.on && loader.loadContractCalendar) intelRead(S.intel, "lcal", function (f) { return loader.loadContractCalendar(f); }, false, null);
    cartLoad(); cartExpire();   // the owner's unsent bids, kept on this phone; gone once their waiver run has passed
    ensurePlayers(false, true);
    if (!S.intel.status || (force && S.intel.status.state === "error")) ensureStatus(force);   // MFL injury status on every Market row (Keith 2026-12-04)
    var m = S.mk, M = MK(), TTs = TT();
    if (force || mkStale("st")) mkRead("st", function () { return WV().state(cfg); }, function (b) { return b; });
    if (force || mkStale("av")) mkRead("av", function () { return WV().availability(cfg); }, function (b) { return b; }).then(mkWatchRun);
    if (force || mkStale("fa")) mkRead("fa", function () { return WV().freeAgents(cfg); }, function (b) { var ids = M.faIds(b); return Object.keys(ids).length ? ids : null; });
    if (force || mkStale("hot")) mkRead("hot", function () { return WV().hotCold(cfg); }, function (b) { return M.hotList(b) || false; }, function (b) { var c = null; try { c = M.coldList(b); } catch (e) { c = null; } m.cold = c ? { state: "ok", data: c } : { state: "error" }; });   // round 4: an unreadable cold list is an error   // drops kept for News › Hot right now (Keith 11-29)
    ensurePerformance(!!force);   // season totals and PPG: the finished weeks, as Team › Performance reads them (parity item 5)
    mkProj(force); mkGames(force);
    if (force || mkStale("pend")) mkPending();
    mkWatchRun();
  }
  function mkResult(r, after) { S.mk.busy = false; r.kind = "market"; S.submit = r; S.sheet = "result"; S.afterResult = after || null; render(); }
  function mkBack(sheet) { return function () { if ((sheet === "mkbid" && (S.mk.bs || mkCartOpen())) || (sheet === "mkadd" && S.mk.ad)) { S.sheet = sheet; render(); } }; }
  function mkName(pid) { var x = MK().info(S, pid); return x ? x.name : "Player " + pid; }
  // One group, sent only after a fresh read shows MFL still holds what the sheet started from. A lost reply is settled by reading MFL back.
  // ---- Keith 2026-12-04 ruling (#1503): "Add to my bids" keeps the group on the phone; Submit all sends every unsent group at once ----
  // The group being edited joins the screen's kept groups (when it differs from MFL's). false when it can't: a run started since the sheet opened
  // (Codex MAT-5: never carried into the next run; cleared, with a note) or no known run (Codex MAT-2).
  function mkCommit() {
    var bs = S.mk.bs, me = mkMe(), M = MK();
    if (!me) return false;
    cartLoad();
    var started = !!(bs && bs.run && Date.now() >= bs.run) || !!(S.mk.cart && S.mk.cart.runAt && Date.now() >= S.mk.cart.runAt);
    if (started) {
      var had = !!S.mk.cart || !!(bs && bs.where && M.changed(bs)); if (S.mk.cart) cartExpire(true);
      S.mk.bs = null; S.mk.leave = null; S.mk.restored = false; S.mk.building = false; S.sheet = null;
      S.mk.cartNote = "The waiver run happened while your bids were open" + (had ? ", so the ones you hadn’t submitted were cleared" : "") + ". Nothing was sent. Start again for the next run.";
      cartSave(); render(); return false;
    }
    if (!bs || !bs.where || !bs.round || !M.changed(bs)) return true;   // nothing to keep
    if (!(mkRunAt() > Date.now())) { bs.noRun = true; render(true); return false; }
    if (S.mk.cart) S.mk.cart.runAt = mkRunAt();
    M.cartPut(S, bs, mkRunAt(), me); S.mk.bs = null; cartSave();
    return true;
  }
  // saved to the phone as it changes (the kept groups plus the one being edited), so a page the phone closes comes back as "never sent"
  function mkKeep(saveOnly) {
    var me = mkMe(), M = MK(); if (!S.mk || !me) return;
    var bs0 = S.mk.bs, c0 = S.mk.cart;   // Codex MAT-9: a group edited back to exactly MFL's version is no longer kept, in memory as on the phone
    if (bs0 && bs0.where && bs0.round > 0 && c0 && c0.rounds && c0.rounds[String(bs0.round)] && M.samePicks(bs0.work, bs0.mfl)) { delete c0.rounds[String(bs0.round)]; if (!Object.keys(c0.rounds).length) S.mk.cart = null; }
    if (!saveOnly) { S.mk.capAsk = false; S.mk.capOk = false; S.mk.fitAsk = false; }   // an edit after "Submit anyway" (or the won't-fit pop-up) asks again (a plain save keeps the answer)
    var snap = M.cartSnapshot(S), run = (S.mk.cart && S.mk.cart.runAt) || (S.mk.bs && S.mk.bs.run) || mkRunAt();
    if (Object.keys(snap).length && !(run > 0)) return;   // Codex MAT-8: the run isn't known yet; what the phone already keeps is left as it is (never erased)
    setPref(cartKey(me), Object.keys(snap).length ? JSON.stringify({ v: 1, L: cfg.leagueId, Y: String(cfg.season), fid: me, runAt: run, rounds: snap }) : "");
  }
  function mkDiscard() { var m = S.mk; m.cart = null; m.bs = null; m.leave = null; m.restored = false; m.building = false; m.cartNote = ""; S.sheet = null; cartSave(); render(); }
  function mkSubmitAll() {
    if (S.mk.busy) return;
    // Keith 2026-12-04 ruling, as changed 2026-12-09: a bid that can never fit blocks its own group, which is not sent and says why; the groups that fit can go.
    // N5 (a bid without the drop it needs at a full roster) holds its own group the same way (Keith 2026-12-09). The checks run BEFORE the open group is put away, so the bid to fix stays open.
    var M = MK(), snap = M.cartSnapshot(S), sent = Object.keys(snap).map(function (k) { return { round: parseInt(k, 10), picks: snap[k].work }; });
    // Keith 2026-12-09: each group is judged against the groups before it (roster and cap). Cut prices still loading hold the send; a group that doesn't fit
    // opens the pop-up (Submit the groups that fit / Go back to editing / Remove); a cap that couldn't be verified asks once (Try again first, then Submit anyway).
    var fit = M.fitAll(S);
    if (fit.waiting) { S.mk.leave = null; S.sheet = "mkbid"; render(); return; }
    if (fit.problems.length) { S.mk.fitAsk = true; S.mk.leave = null; S.sheet = "mkbid"; render(); return; }
    if (fit.unverified && !S.mk.capOk) { S.mk.capAsk = true; S.mk.leave = null; S.sheet = "mkbid"; render(); return; }
    if (!mkCommit()) return;
    S.mk.capAsk = false;   // capOk (the owner's "Submit anyway") holds through this send; any change (mkKeep) or the send's end clears it
    if (!mkCartOpen()) { S.mk.building = false; render(true); return; }
    mkSendCart(fit.sendable);
  }
  // "Submit the N groups that fit" (the pop-up): only the drafts that fit are sent; the others stay as drafts, marked Not sent
  function mkSubmitFit() {
    if (S.mk.busy) return;
    var M = MK(), fit = M.fitAll(S);
    S.mk.fitAsk = false;
    if (fit.waiting || !fit.sendable.length) { render(); return; }
    if (fit.unverified && !S.mk.capOk) { S.mk.capAsk = true; S.mk.leave = null; S.sheet = "mkbid"; render(); return; }
    var snap = M.cartSnapshot(S), sent = Object.keys(snap).map(function (k) { return { round: parseInt(k, 10), picks: snap[k].work }; }), going = sent.filter(function (g) { return fit.sendable.indexOf(g.round) >= 0; });
    if (M.capCheck(S, going, M.planWithSheet(S, fit.sendable)).blocked.length || M.bidsMissingDrop(S, going).length) { render(); return; }
    if (!mkCommit()) return;
    S.mk.capAsk = false;
    if (!mkCartOpen()) { S.mk.building = false; render(true); return; }
    mkSendCart(fit.sendable);
  }
  // Remove Group N (the pop-up): a draft group goes; a draft that changes a saved group is undone (the group stays as MFL holds it)
  function mkFitRemove(round) {
    var m = S.mk, M = MK(); if (m.busy || !round) return;
    if (m.bs && m.bs.round === round) m.bs = null;
    if (m.cart && m.cart.rounds) delete m.cart.rounds[String(round)];
    if (!M.cartRounds(S).length) m.cart = null;
    m.fitAsk = false; m.restored = false;
    if (!M.unsent(S)) { m.building = false; m.leave = null; S.sheet = null; }
    mkKeep(true); render();
  }
  // Withdraw Group N from MFL… (the pop-up): never from here; the Bids tab asks first, on its own card (the same Delete group as always)
  function mkFitWithdraw(round) {
    var m = S.mk, M = MK(); if (m.busy || !round) return;
    if (!mkCommit()) return;
    m.fitAsk = false; m.building = M.unsent(S); m.leave = null; m.restored = false; S.sheet = null; m.sub = "bids";
    m.delAsk = round; m.delNote = ""; m.delSeen = JSON.stringify(M.picksOf(m.pend.state === "ok" ? m.pend.data : [], round));
    render(); fdTop();
  }
  // Go back to editing (the pop-up): the group that doesn't fit is open on the sheet (the open one stays; else the first draft that doesn't fit)
  function mkFitBack() {
    var m = S.mk, M = MK(); m.fitAsk = false;
    var bad = M.fitAll(S).problems.filter(function (r) { return r.draft; }), open = m.bs && bad.some(function (r) { return r.round === m.bs.round; });
    if (bad.length && !open && mkMe() && !m.busy && mkCommit()) { m.bs = M.openBid(S, null, bad[0].round); m.bs.run = mkRunAt(); S.sheet = "mkbid"; mkKeep(); }
    render();
  }
  // Move to another group (Keith 2026-12-09): the bid leaves the open group for another group (an alternative: only one bid in a group can win) or a new one
  function mkMoveBid(i, val) {
    var m = S.mk, M = MK(), bs = m.bs, p = bs && bs.work[i]; if (!p || m.busy || !val || !mkMe()) return;
    if (!M.moveTargets(S, bs, i).some(function (o) { return o.v === val; })) return;
    bs.work.splice(i, 1);
    if (!mkCommit()) { bs.work.splice(i, 0, p); render(true); return; }
    var to = val === "new" ? 0 : parseInt(val, 10), nb = M.openBid(S, null, to);
    if (!to) M.chooseWhere(S, nb, "new");
    nb.work.push(Object.assign({}, p));
    m.bs = nb; nb.run = mkRunAt(); S.sheet = "mkbid"; mkKeep(); render();
  }
  // Keith 2026-12-04 ("add a button to clear all waiver claims"): every group MFL holds for the owner, withdrawn in ONE bbid-plan request (each sent
  // empty; the worker writes them with REPLACE and reads MFL back). Read fresh first, so it withdraws what MFL holds now, not what the screen last saw.
  // Bids being built and not submitted are discarded too (they were never on MFL). The answer is judged from MFL's read-back.
  function mkClearAll() {
    if (copyHeld()) return;
    var me = mkMe(), M = MK(); if (!me || S.mk.busy) return;
    S.mk.busy = true; render(true);
    var head = { okTitle: "All bids withdrawn", noTitle: "Bids NOT withdrawn" };
    function done(r, after) { S.mk.clearAsk = false; mkResult(r, after || null); }
    WV().pending(cfg).then(function (r) {
      var now = r && r.ok ? M.pendRounds(r.body) : null;
      if (!now) return done(Object.assign(head, { state: "refused", text: "Nothing was sent.", reason: "Couldn’t check your bids on MFL." }));
      mkSetPend(now);
      // Codex MAT-1: MFL's bids changed since the owner confirmed (another device): nothing is sent; the question comes back with the new count
      if (JSON.stringify(now) !== S.mk.clearSeen) { S.mk.busy = false; S.mk.clearSeen = JSON.stringify(now); S.mk.clearNote = "Your bids on MFL changed. Check the new count and confirm again."; S.mk.clearAsk = now.length > 0; render(true); return null; }
      if (!now.length) { S.mk.cart = null; S.mk.building = false; cartSave(); return done(Object.assign(head, { state: "confirmed", text: "You have no bids on MFL." })); }
      var plan = now.map(function (g) { return { round: g.round, picks: [] }; }), targets = plan.map(function (g) { return g.round; });
      function settle(res) {
        return WV().pending(cfg).then(function (r2) { return r2 && r2.ok ? M.pendRounds(r2.body) : null; }, function () { return null; }).then(function (after) {
          if (after) mkSetPend(after);
          // Codex MAT-2: judged by the groups it targeted (a group added meanwhile isn't one of them)
          var left = after ? after.filter(function (g) { return targets.indexOf(g.round) >= 0; }) : null;
          if (left && !left.length) { S.mk.cart = null; S.mk.building = false; cartSave(); return done(Object.assign(head, { state: "confirmed", text: after.length ? "Withdrawn. MFL now shows " + after.length + (after.length === 1 ? " group" : " groups") + " added since." : "MFL shows no bids for you." })); }
          if (left) return done(Object.assign(head, { state: left.length === targets.length ? "refused" : "unconfirmed", title: left.length === targets.length ? undefined : "Some bids NOT withdrawn",
            text: "MFL still shows " + (left.length === 1 ? "group " + left[0].round : "groups " + left.map(function (g) { return g.round; }).join(", ")) + ". The Bids tab shows what’s on MFL.", reason: res && !(res.ok && res.body && res.body.ok) ? M.why(res) : "" }));
          done(Object.assign(head, { state: "unconfirmed", title: "Sent, not confirmed", text: "Check the Bids tab before trying again." }));
        });
      }
      return WV().bidPlan(cfg, me, plan).then(settle, function () { return settle(null); });
    }, function () { done(Object.assign(head, { state: "refused", text: "Nothing was sent.", reason: "Couldn’t check your bids on MFL." })); });
  }
  // Keith 2026-12-04 ("delete group"): one group withdrawn on MFL (sent empty, REPLACE), after a fresh read shows it as the owner saw it; a group that changed
  // meanwhile is not touched (the question comes back with what MFL holds now). Judged from MFL's read-back.
  function mkDeleteGroup(round) {
    if (copyHeld()) return;
    var me = mkMe(), M = MK(); if (!me || S.mk.busy || S.mk.delAsk !== round) return;
    S.mk.busy = true; render(true);
    var head = { okTitle: "Group " + round + " deleted", noTitle: "Group " + round + " NOT deleted" };
    function done(r) { S.mk.delAsk = 0; S.mk.delNote = ""; mkResult(r, null); }
    WV().pending(cfg).then(function (r) {
      var now = r && r.ok ? M.pendRounds(r.body) : null;
      if (!now) return done(Object.assign(head, { state: "refused", text: "Nothing was sent.", reason: "Couldn’t check your bids on MFL." }));
      mkSetPend(now);
      var cur = M.picksOf(now, round);
      if (!cur.length) return done(Object.assign(head, { state: "confirmed", text: "MFL shows no group " + round + "." }));
      if (JSON.stringify(cur) !== S.mk.delSeen) { S.mk.busy = false; S.mk.delSeen = JSON.stringify(cur); S.mk.delNote = "Group " + round + " changed on MFL. Check it and confirm again."; render(true); return null; }
      function settle(res) {
        return WV().pending(cfg).then(function (r2) { return r2 && r2.ok ? M.pendRounds(r2.body) : null; }, function () { return null; }).then(function (after) {
          if (after) mkSetPend(after);
          if (after && !M.picksOf(after, round).length) return done(Object.assign(head, { state: "confirmed", text: "MFL no longer shows group " + round + "." }));
          if (after) return done(Object.assign(head, { state: "refused", text: "MFL still shows group " + round + ".", reason: res && !(res.ok && res.body && res.body.ok) ? M.why(res) : "" }));
          done(Object.assign(head, { state: "unconfirmed", title: "Sent, not confirmed", text: "Check the Bids tab before trying again." }));
        });
      }
      return WV().bidPlan(cfg, me, [{ round: round, picks: [] }]).then(settle, function () { return settle(null); });
    }, function () { done(Object.assign(head, { state: "refused", text: "Nothing was sent.", reason: "Couldn’t check your bids on MFL." })); });
  }
  // Leaving the bid sheet with bids not on MFL (a tab, Home's rows, Back, closing the sheet): held, and the sheet asks Submit / Discard / Keep editing
  function mkBuilding() { return !!(S.mk && MK() && (S.sheet === "mkbid" || S.mk.building || (S.profile && S.ret && S.ret.sheet === "mkbid")) && MK().unsent(S)); }
  function mkLeaveGuard(act, v) {
    if (!mkBuilding()) return false;
    if (act !== "nav" && act !== "hgo" && act !== "back") return false;
    if (act === "nav" && v === "market" && S.sheet !== "mkbid" && !S.profile) return false;   // still in Market, the bar on screen
    if (S.profile) { S.profile = null; S.ret = null; try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* the card is closed either way */ } }   // Codex MAT-2/MAT-10: a card opened from the sheet; asked on the sheet, the card's address gone
    S.mk.leave = { act: act, v: v }; S.sheet = "mkbid"; render(); return true;
  }
  // The drafts are kept on this phone (this league, season and team only) until sent or discarded, and dropped once the waiver run they were
  // built for has passed (15 s settle, as mkWatchRun): MFL ran without them, so they are not quietly sent into the next run.
  // Codex MAT-6: one key per league, season and team, so another team's drafts on this phone are never overwritten or cleared
  function cartKey(fid) { return "bidcart-" + cfg.leagueId + "-" + cfg.season + "-" + fid; }
  function cartSave() {
    var c = S.mk && S.mk.cart, fid = c ? c.fid : mkMe(); if (!fid) return;
    if (fid === mkMe()) return mkKeep(true);
    setPref(cartKey(fid), c && Object.keys(c.rounds || {}).length ? JSON.stringify({ v: 1, L: cfg.leagueId, Y: String(cfg.season), fid: c.fid, runAt: c.runAt || 0, rounds: c.rounds }) : "");
  }
  // Codex MAT-3: a kept cart is used only when every part of it reads as a cart; anything else is cleared with a note (never silently)
  function cartValid(o) {
    var pick = function (p) { return p && /^\d+$/.test(String(p.add_pid)) && Number(p.bid_dollars) > 0 && (p.drop_pid === "" || /^\d+$/.test(String(p.drop_pid))); };
    if (!o || o.v !== 1 || !(Number(o.runAt) > 0) || !o.rounds || typeof o.rounds !== "object") return false;
    var ks = Object.keys(o.rounds); if (!ks.length) return false;
    return ks.every(function (k) { var d = o.rounds[k]; return /^[1-9]\d*$/.test(k) && d && Array.isArray(d.base) && Array.isArray(d.work) && d.base.every(pick) && d.work.every(pick); });
  }
  function cartLoad() {
    var me = mkMe(); if (!S.mk) return;
    if (S.mk.cart && S.mk.cart.fid !== me) S.mk.cart = null;   // Codex MAT-1: another team signed in on this phone: its drafts are never shown or sent
    if (!me || S.mk.cart) return;
    var raw = pref(cartKey(me), ""), o = null; if (!raw) return;
    try { o = JSON.parse(raw); } catch (e) { o = null; }
    if (o && (o.L !== cfg.leagueId || o.Y !== String(cfg.season) || o.fid !== me)) return;   // another league, season or team: left as it is, not shown
    if (!cartValid(o)) { setPref(cartKey(me), ""); S.mk.cartNote = "Your unsent bids on this phone couldn’t be read, so they were cleared. Nothing was sent."; return; }
    S.mk.cart = { fid: o.fid, runAt: Number(o.runAt), rounds: o.rounds };
    if (!cartExpire() && !S.sheet) { S.mk.restored = true; S.tab = "market"; S.sheet = "mkbid"; }   // Keith's ruling: never left pending, it asks at once
  }
  function cartExpire(now) {
    var c = S.mk && S.mk.cart; if (!c) return false;
    if (!now && c.runAt && Date.now() < c.runAt + 15000) return false;   // (a cart always has its run: cartValid, mkCommit)
    S.mk.cart = null; S.mk.cartNote = "Your unsent bids were cleared: the waiver run they were for has passed. Nothing was sent."; cartSave();
    S.mk.restored = false; S.mk.leave = null;
    if (S.sheet === "mkbid" && !S.mk.bs) S.sheet = null;
    return true;
  }
  function mkCartOpen() { return !!(S.mk && S.mk.cart && S.mk.cart.rounds && Object.keys(S.mk.cart.rounds).length); }
  function mkSendCart(only) {   // only: the drafts to send (the groups that fit); the other drafts stay as they are, not sent
    if (copyHeld()) return;   // a saved copy is on screen: nothing is sent
    var me = mkMe(), M = MK();
    cartLoad();   // drops another team's drafts first
    if (!me || S.mk.busy || !S.mk.cart || S.mk.cart.fid !== me || cartExpire(S.mk.cart.runAt && Date.now() >= S.mk.cart.runAt)) { S.sheet = S.mk.cart ? S.sheet : null; render(); return; }   // MAT-4: never into a run that has started
    var rounds = M.cartRounds(S).filter(function (r) { return !only || only.indexOf(r) >= 0; }); if (!rounds.length) return;
    var kept = M.cartRounds(S).filter(function (r) { return rounds.indexOf(r) < 0; });   // drafts not being sent: still drafts afterwards
    S.mk.busy = true; render(true);
    var head = { okTitle: "Bids saved on MFL", noTitle: "Bids NOT saved" };
    WV().pending(cfg).then(function (r) {
      var now = r && r.ok ? M.pendRounds(r.body) : null;
      if (!now) return mkResult(Object.assign(head, { state: "refused", text: "Nothing was sent.", reason: "Couldn’t check your bids on MFL." }), mkBack("mkbid"));
      mkSetPend(now);
      // a group that changed on MFL since its draft began (another device, MFL's own page, a waiver run): nothing is sent; the review flags it
      if (M.cartStale(S, now, rounds).length) { S.mk.busy = false; cartSave(); S.sheet = "mkbid"; render(true); return null; }
      // Codex MAT-7: the check above took time; a run that started meanwhile gets nothing (the drafts are cleared, with a note)
      if (S.mk.cart && S.mk.cart.runAt && Date.now() >= S.mk.cart.runAt) { S.mk.busy = false; mkCommit(); return null; }
      // Codex (cap) MAT-1: the cap is checked again with MFL's groups as just read (Submit may have come before Bids had loaded)
      var sent0 = rounds.map(function (rd) { return { round: rd, picks: M.draftOf(S, rd).work }; }), cc = M.capCheck(S, sent0, M.planWithSheet(S, rounds));
      if (cc.blocked.length) { S.mk.busy = false; S.sheet = "mkbid"; render(true); return null; }
      // Keith 2026-12-09: judged again with MFL's groups as just read. A group that no longer fits asks again (the pop-up); loading holds; unverified asks once
      var fit2 = M.fitAll(S, rounds), badD = fit2.rows.filter(function (r) { return r.draft && r.bad; });   // (a saved group that stays on MFL was said in the pop-up: it doesn't stop the send)
      if (fit2.waiting || badD.length) { S.mk.busy = false; S.mk.fitAsk = badD.length > 0; S.sheet = "mkbid"; render(true); return null; }
      if (fit2.unverified && !S.mk.capOk) { S.mk.busy = false; S.mk.capAsk = true; S.sheet = "mkbid"; render(true); return null; }
      if (M.bidsMissingDrop(S, sent0).length) { S.mk.busy = false; S.sheet = "mkbid"; render(true); return null; }   // N5, with the roster and MFL's groups as now read
      var plan = rounds.map(function (rd) { var d = M.draftOf(S, rd); return { round: rd, picks: M.wire(d.work), base: d.base }; });
      function settle(res) {
        return WV().pending(cfg).then(function (r2) { return r2 && r2.ok ? M.pendRounds(r2.body) : null; }, function () { return null; }).then(function (after) {
          if (after) mkSetPend(after);
          var g = M.cartGrade(res, plan, after), c = S.mk.cart;
          g.forEach(function (x) {
            if (!c || !c.rounds[String(x.round)]) return;
            if (x.state === "saved") delete c.rounds[String(x.round)];
            else if (x.state === "different" && after) { var d = c.rounds[String(x.round)]; d.stale = true; d.mflNow = M.picksOf(after, x.round).map(function (p) { return Object.assign({}, p); }); }
          });
          if (c && !Object.keys(c.rounds).length) S.mk.cart = null;
          if (!mkCartOpen()) S.mk.building = false;   // all on MFL: the bar goes away
          S.mk.capOk = false; S.mk.restored = false;   // what is left is a mix of saved groups and drafts marked Not sent: not "never sent"
          cartSave();
          var saved = g.filter(function (x) { return x.state === "saved"; }).length, all = saved === g.length, none = !saved && g.every(function (x) { return x.state === "not"; });
          var text = g.map(function (x) {
            var name = "Group " + x.round;
            return x.state === "saved" ? name + (x.withdraw ? " · withdrawn on MFL." : " · confirmed on MFL.") : x.state === "not" ? name + " · NOT saved" + (x.reason ? ": " + x.reason : ".") :
              x.state === "different" ? name + " · MFL shows something different. Review it." : name + " · sent, not confirmed. Check the Bids tab before sending again.";
          }).join(" ") + (kept.length && S.mk.cart ? " " + kept.map(function (r) { return "Group " + r + " · NOT sent. It stays here as a draft."; }).join(" ") : "");
          mkResult(Object.assign(head, { state: all ? "confirmed" : none ? "refused" : "unconfirmed", title: all || none ? undefined : "Some bids NOT confirmed", text: text, key: res && res.key }), mkCartOpen() ? mkBack("mkbid") : null);
        });
      }
      return WV().bidPlan(cfg, me, plan.map(function (x) { return { round: x.round, picks: x.picks }; })).then(settle, function () { return settle(null); });
    }, function () { mkResult(Object.assign(head, { state: "refused", text: "Nothing was sent.", reason: "Couldn’t check your bids on MFL." }), mkBack("mkbid")); });
  }

  function mkSendAdd() {
    if (copyHeld()) return;   // a saved copy is on screen: nothing is sent
    var ad = S.mk.ad, me = mkMe(), M = MK();
    if (!ad || !me || S.mk.busy || M.addBlock(S, ad.drop)) return;   // item 3: never send an add that would leave an illegal roster
    S.mk.busy = true; render(true);
    var name = mkName(ad.pid), head = { okTitle: name + " added", noTitle: name + " NOT added" };
    function done() { S.mk.ad = null; S.profile = null; S.penalty = { state: "idle" }; loadCore(); loadMarket(true); }
    // item 6: no clear answer. MFL's roster is read; if he isn't there it may still be on its way, so the answer stays unknown
    function look(key) {
      TT().rosterIds(cfg, me).then(function (ids) {
        if (ids.indexOf(String(ad.pid)) >= 0) return mkResult(Object.assign(head, { state: "confirmed", text: "On your roster · confirmed on MFL.", key: key }), done);
        mkResult(Object.assign(head, { state: "unconfirmed", title: "Couldn’t confirm the add", text: "He isn’t on your MFL roster yet. Check MFL before you try again.", key: key }));
      }, function () { mkResult(Object.assign(head, { state: "unconfirmed", title: "Couldn’t confirm the add", text: U.format.UNSURE, key: key })); });
    }
    WV().add(cfg, me, ad.pid, ad.drop ? [ad.drop] : []).then(function (res) {
      var o = M.addOutcome(res);
      if (o.unsure) return look(res.key);
      if (o.state === "refused") return mkResult(Object.assign(head, { state: "refused", text: o.sent === false ? "Nothing was sent to MFL." : "Nothing changed on MFL.", reason: o.reason, key: res.key }), mkBack("mkadd"));
      if (o.state === "confirmed") return mkResult(Object.assign(head, { state: "confirmed", text: "On your roster · confirmed on MFL." + U.submit.balanceText(res.body), key: res.key }), done);
      mkResult(Object.assign(head, { state: "unconfirmed", title: o.state === "different" ? "MFL shows something different" : "Sent, not confirmed", text: "Check your roster before trying again.", key: res.key }), done);
    }, function (e) {
      if (e && e.local) return mkResult(Object.assign(head, { state: "refused", text: "Nothing was sent to MFL.", reason: String(e.message || e) }), mkBack("mkadd"));
      look();
    });
  }
  function mkGo(pid) {
    var a = MK().action(S, pid);
    if (!mkMe()) { openProfile(pid, false, true); return; }   // the shared profile says how to sign in
    if ((a.kind === "bid" || a.kind === "add") && S.penalty.state === "idle") loadPenalty(false);   // B-02: the drop picker's cut prices
    if (a.kind === "bid") { if (!mkCommit()) return; S.mk.bs = MK().openBid(S, pid, a.held || 0); S.mk.bs.run = mkRunAt(); S.sheet = "mkbid"; mkKeep(); render(); }
    else if (a.kind === "add") { S.mk.ad = { pid: String(pid), drop: "" }; S.sheet = "mkadd"; render(); }
  }
  function mkHandle(act, v, el) {
    var m = S.mk, M = MK(), bs = m.bs, i = el && el.getAttribute ? parseInt(el.getAttribute("data-i"), 10) : NaN, pid = el && el.getAttribute ? el.getAttribute("data-pid") : null;
    if (act === "mksub") { if (v === "find" || v === "bids" || (S.rs && (v === "news" || v === "depth"))) { if (!m.busy) { m.delAsk = 0; m.clearAsk = false; } m.sub = v; render(true); fdTop(); if (v === "bids" && mkStale("pend")) mkPending(); if (v === "news") rsNews(false); if (v === "depth") rsDepthView(false); } }
    else if (act === "mkpos") { m.pos = v; m.more = 0; render(true); }
    else if (act === "mkwho") { if (v === "fa" || v === "all") { m.who = v; m.more = 0; render(true); } }
    else if (act === "mksort") { if (/^(proj|pts|ppg|added)$/.test(v)) { m.sort = v; m.more = 0; render(true); } }
    else if (act === "mkmore") { m.more++; render(true); }
    else if (act === "mkretry") loadMarket(true);
    else if (act === "mkhotinfo") { S.sheet = "mkhot"; render(); }
    else if (act === "mkcols") { S.sheet = "mkcols"; render(); }
    else if (act === "mkp" && pid) { var mkBackSheet = S.sheet; S.sheet = null; openProfile(pid, false, true); if (S.ret) S.ret.sheet = mkBackSheet; }   // the same player profile as everywhere else; A7 (11-30): Close returns to the bid sheet, the draft kept
    else if (act === "mkgo" && pid) mkGo(pid);
    else if (act === "mkedit" && v) { if (!mkMe() || m.busy) return; m.delAsk = 0; if (S.penalty.state === "idle") loadPenalty(false); if (!mkCommit()) return; m.bs = M.openBid(S, null, parseInt(v, 10)); m.bs.run = mkRunAt(); S.sheet = "mkbid"; mkKeep(); render(); }
    else if (act === "mkmv" && bs) { M.move(bs, i, v === "1" ? 1 : -1); mkKeep(); render(true); }
    else if (act === "mkamt" && bs) { M.amount(bs, i, v === "1" ? 1 : -1); mkKeep(); render(true); }
    else if (act === "mkrm" && bs && bs.work[i]) { bs.work.splice(i, 1); mkKeep(); render(true); }
    // Keith 2026-12-04: + Add another player keeps what was built and goes back to the player list (Find); the bar there leads back or submits,
    // and + on a player reopens the sheet with everything. Leaving Market with bids not on MFL asks first (mkLeaveGuard).
    else if (act === "mkaddmore") { if (m.busy || !mkCommit()) return; m.building = M.unsent(S); m.leave = null; m.restored = false; S.sheet = null; m.sub = "find"; render(); fdTop(); }
    else if (act === "mkreview") { if (m.busy) return; m.bs = null; m.leave = null; S.sheet = "mkbid"; render(); }
    else if (act === "mksubmit") mkSubmitAll();
    else if (act === "mkcopy" && v) { if (!mkMe() || m.busy || !mkCommit()) return; m.delAsk = 0; if (S.penalty.state === "idle") loadPenalty(false); var cb = M.copyBid(S, parseInt(v, 10)); if (!cb) return render(true); m.bs = cb; m.bs.run = mkRunAt(); S.sheet = "mkbid"; mkKeep(); render(); }   // Keith 2026-12-04
    else if (act === "mkdelask" && v) { if (!mkMe() || m.busy) return; m.delAsk = parseInt(v, 10); m.delNote = ""; m.delSeen = JSON.stringify(M.picksOf(m.pend.state === "ok" ? m.pend.data : [], m.delAsk)); render(true); }
    else if (act === "mkdelno") { if (m.busy) return; m.delAsk = 0; m.delNote = ""; render(true); }
    else if (act === "mkdelyes" && v) mkDeleteGroup(parseInt(v, 10));
    else if (act === "mkclearall") { if (!mkMe() || m.busy) return; m.clearAsk = true; m.clearSeen = m.pend.state === "ok" ? JSON.stringify(m.pend.data) : ""; m.clearNote = ""; render(true); }   // the groups the owner saw counted   // Keith 2026-12-04: clear every waiver claim (asked once)
    else if (act === "mkclearno") { if (m.busy) return; m.clearAsk = false; render(true); }
    else if (act === "mkclearyes") mkClearAll();
    else if (act === "mkcapyes") { m.capOk = true; m.capAsk = false; mkSubmitAll(); }
    else if (act === "mkfitsend") mkSubmitFit();
    else if (act === "mkfitany") { m.capOk = true; mkSubmitFit(); }   // "Submit anyway" in the pop-up: the pop-up shown is the one confirmation (it lists what goes and what stays)
    else if (act === "mkfitback") mkFitBack();
    else if (act === "mkfitrm" && v) mkFitRemove(parseInt(v, 10));
    else if (act === "mkfitwd" && v) mkFitWithdraw(parseInt(v, 10));
    else if (act === "mkcapno") { m.capAsk = false; m.capOk = false; render(true); }
    else if (act === "mkcartfix" && v) { if (m.busy) return; mkCommit(); M.cartRebase(S, parseInt(v, 10)); m.bs = M.openBid(S, null, parseInt(v, 10)); m.bs.run = mkRunAt(); mkKeep(); render(); }
    // leaving with unsent bids: asked first (mkLeaveGuard); these are the prompt's three answers
    else if (act === "mkleavesubmit") { m.leave = null; mkSubmitAll(); }
    else if (act === "mkleavediscard") { var L = m.leave; mkDiscard(); if (L && L.act && L.act !== "mkclose" && L.act !== "back") handle(L.act, L.v, { getAttribute: function (k) { return k === "data-v" ? L.v : k === "data-act" ? L.act : null; } }); }
    else if (act === "mkleavestay") { m.leave = null; render(true); }
    else if (act === "mkaddsend") mkSendAdd();
    else if (act === "mkclose") { if (m.busy) return; if (S.sheet === "mkbid" && M.unsent(S)) { m.leave = { act: "mkclose" }; render(true); return; } m.bs = null; m.ad = null; m.restored = false; S.sheet = null; render(); }
  }
  var mkTimer = null;
  function mkTyped() { if (mkTimer) clearTimeout(mkTimer); mkTimer = setTimeout(function () { mkTimer = null; render(true); }, 200); }
  function mkChanged(el) {   // the sheet's dropdowns and the typed bid amount
    var m = S.mk, act = el.getAttribute && el.getAttribute("data-act"), i = parseInt(el.getAttribute && el.getAttribute("data-i"), 10), val = String(el.value == null ? "" : el.value);
    if (act === "mkwhere" && m.bs) { MK().chooseWhere(S, m.bs, val); mkKeep(); render(true); return true; }
    if (act === "mkdrop" && m.bs && m.bs.work[i]) { m.bs.work[i].drop_pid = val; mkKeep(); render(true); return true; }
    if (act === "mkmove" && m.bs && m.bs.work[i]) { mkMoveBid(i, val); return true; }
    if (act === "mkadddrop" && m.ad) { m.ad.drop = val; render(true); return true; }
    if (el.classList && el.classList.contains("mkamtin") && m.bs) { MK().typed(m.bs, i, val); mkKeep(); render(true); return true; }
    return false;
  }

  function trHandle(act, v, el) {
    var d = S.tr.d, d3 = S.tr.d3, me = trMe(), at = function (k) { return el && el.getAttribute ? el.getAttribute(k) : null; };
    var fidOk = function (f) { return /^\d{4}$/.test(f || ""); };
    if (act === "trimpact") { if (S.tr.view === "review" || S.tr.view === "review3") { S.tr.impFrom = S.tr.view; S.tr.impTeam = v || me; S.tr.view = "impact"; render(); } }
    else if (act === "trimpteam") { S.tr.impTeam = v; render(true); }
    else if (act === "trimpback") { S.tr.view = S.tr.impFrom || "list"; render(); }
    else if (act === "trpts") ensurePts(true);
    else if (act === "trpropose") { if (U.trades.gate(S).closed) return; S.tr.view = "build"; S.tr.counter = null; S.tr.chk = { state: "idle", sig: "" }; loadInv(me, false); render(); }
    else if (act === "trback") { if (S.tr.counter) { S.tr.counter = null; S.tr.d = U.trades.blankDraft(); S.tr.chk = { state: "idle", sig: "" }; } S.tr.view = "list"; S.sheet = null; S.tr.rv = null; S.tr.rv3 = null; render(); }
    else if (act === "tr3review") tr3Review(v);
    else if (act === "trcounter") {
      var co = trOffer(v); if (!co || !me) return;
      S.tr.d = U.trades.counterDraft(S, co, me); S.tr.counter = { tid: v }; S.tr.mode = 2; S.tr.chk = { state: "idle", sig: "" }; S.tr.note = false; S.tr.view = "build";
      loadInv(me, false); loadInv(S.tr.d.to, false); render();
    }
    else if (act === "trload") loadTrades(true);
    else if (act === "trinv") { Object.keys(S.tr.inv).forEach(function (f) { if (S.tr.inv[f].state === "error") loadInv(f, true); }); }
    else if (act === "trmode") { var m = v === "3" ? 3 : 2; if (S.tr.mode !== m) { S.tr.mode = m; S.tr.chk = { state: "idle", sig: "" }; } loadInv(me, false); render(true); }
    else if (act === "trteams") { if (v === "to" || v === "b" || v === "c") { S.tr.tp = v; S.sheet = "trteams"; render(); } }
    else if (act === "trteampick") {
      var slot = S.tr.tp; if (!fidOk(v) || v === me || !slot) return;
      if (slot === "to") { d.to = v; d.get = {}; d.capGet = 0; }
      else {
        var old = d3[slot]; d3[slot] = v;
        if (old && old !== v) { delete d3.give[old]; delete d3.cap[old]; Object.keys(d3.give).forEach(function (g) { Object.keys(d3.give[g]).forEach(function (t) { if (d3.give[g][t] === old) d3.give[g][t] = U.trades.ringNext(S, me, g); }); if (d3.cap[g]) delete d3.cap[g][old]; }); }
      }
      S.tr.tp = null; S.sheet = null; S.tr.chk = { state: "idle", sig: "" }; loadInv(me, false); loadInv(v, false); render(true);
    }
    else if (act === "trpick") { var pf = at("data-fid"); if (fidOk(pf)) { S.tr.pk = { fid: pf }; loadInv(pf, false); S.sheet = "trpick"; render(); } }
    else if (act === "trtoggle" || act === "trrm") {
      var f = act === "trtoggle" ? S.tr.pk && S.tr.pk.fid : at("data-fid"); if (!fidOk(f) || !v) return;
      if (S.tr.mode === 3) { var g = d3.give[f] = d3.give[f] || {}; if (g[v] || act === "trrm") delete g[v]; else g[v] = U.trades.ringNext(S, me, f); }
      else { var ids = f === me ? d.give : f === d.to ? d.get : null; if (!ids) return; if (ids[v] || act === "trrm") delete ids[v]; else ids[v] = true; }
      trDraftChanged();
    }
    else if (act === "trdest") {
      var gf = at("data-fid"), gm = fidOk(gf) && d3.give[gf]; if (!gm || !gm[v]) return;
      var two = U.trades.ring(S, me).filter(function (x) { return x !== gf; }); gm[v] = gm[v] === two[0] ? two[1] : two[0]; trDraftChanged();
    }
    else if (act === "trcapg" || act === "trcapt") { var k = act === "trcapg" ? "capGive" : "capGet"; d[k] = Math.max(0, (parseInt(d[k], 10) || 0) + (v === "1" ? 1 : -1)); trDraftChanged(); }
    else if (act === "trcap3") {
      var cg = at("data-fid"), ct = at("data-to"); if (!fidOk(cg) || !fidOk(ct)) return;
      var c = d3.cap[cg] = d3.cap[cg] || {}; c[ct] = Math.max(0, Math.min((parseInt(c[ct], 10) || 0) + (v === "1" ? 1 : -1), U.trades.maxCapK(S.tr.inv[cg], d3.give[cg] || {}, ct))); trDraftChanged();
    }
    else if (act === "trnote") { S.tr.note = true; render(true); }
    else if (act === "trcheck") trCheck();
    else if (act === "trsend") trSend(null);
    else if (act === "trsendack") { var sig = S.tr.ack && S.tr.ack.signature; if (sig) trSend(sig); }
    else if (act === "trreview") trReview(v);
    else if (act === "trretry") { if (S.tr.rv) trReview(S.tr.rv.tid); }
    else if (act === "trackcap") trAckCap();
    else if (act === "traccept") { if (S.tr.rv && S.tr.rv.data && S.tr.rv.data.canAccept && U.trades.gate(S).ok && !S.tr.busy) { S.sheet = "traccept"; render(); } }   // D6: asks first
    else if (act === "tracceptgo") { if (S.sheet === "traccept" && S.tr.rv) trAct("accept", S.tr.rv.tid, ""); }
    else if (act === "trconfback") { S.sheet = null; render(true); }   // back to the same review
    else if (act === "trdecline") { if (trOffer(v)) { S.tr.dec = { tid: v, note: "" }; S.sheet = "trdecline"; render(); } }
    else if (act === "trdeclinego") { if (S.tr.dec) trAct("reject", S.tr.dec.tid, S.tr.dec.note); }
    else if (act === "trcancel") { if (trOffer(v)) { S.tr.can = { tid: v }; S.sheet = "trcancel"; render(); } }
    else if (act === "trcancelgo") { if (S.tr.can) trAct("revoke", S.tr.can.tid, ""); }
    else if (act === "tr3cancel") { S.tr.can3 = { id: v }; S.sheet = "tr3cancel"; render(); }
    else if (act === "tr3cancelgo") { if (S.tr.can3) tr3Act("cancel", S.tr.can3.id); }
    else if (act === "tr3recheck") tr3Act("recheck", v);
    else if (act === "tr3accept" || act === "tr3decline") { S.tr.can3 = { id: v }; S.sheet = act; render(); }
    else if (act === "tr3acceptgo" || act === "tr3declinego") { if (S.tr.can3) tr3Act(act === "tr3acceptgo" ? "accept" : "decline", S.tr.can3.id); }
    else if (act === "trclose") { S.sheet = null; S.tr.rv = null; S.tr.dec = null; S.tr.can = null; S.tr.can3 = null; S.tr.ack = null; S.tr.pk = null; S.tr.tp = null; render(true); }
  }
  function returnFromProfile() {
    var r = S.ret; S.ret = null;
    if (r && r.teamId && S.model && S.model.teams.some(function (t) { return t.id === r.teamId; })) S.teamId = r.teamId;
    // A7 (Keith 2026-11-30 design review): a profile opened from a sheet (a bid being built, a player's stat lines) closes back to that sheet
    if (r && r.sheet) { S.sheet = r.sheet; if (r.scbd !== undefined && S.sc) S.sc.bd = r.scbd; }
    render();
    var scr = document.getElementById("scroll"); if (r && scr) scr.scrollTop = r.top;
    var sheetEl = r && r.sheet && r.sheetTop && document.querySelector ? document.querySelector(".layer .sheet") : null; if (sheetEl) sheetEl.scrollTop = r.sheetTop;   // and where he was in that sheet
  }
  function restoreFocus() {
    var sel = S.cmpBack || (S.lastFocusPid ? '[data-act="card"][data-pid="' + S.lastFocusPid + '"]' : "");
    if (!sel) return;
    var b = appEl.querySelector(sel);
    if (b) b.focus({ preventScroll: true });
  }
  window.addEventListener("popstate", function () {
    var h = hashState();
    if (ownBack) { ownBack = false; if (!h.p) { restoreFocus(); return; } }
    if (h.p && !S.profile && mkBuilding()) { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* stays */ } S.mk.leave = { act: "back", v: "" }; S.sheet = "mkbid"; render(); return; }   // Codex MAT-10
    if (h.p) { if (!S.profile || S.profile.pid !== h.p) { var hp = U.model.playerOf(S, h.p); S.profile = { pid: h.p, tab: profileTabFor(hp, h.pt) || (hp && hp.status === "fa" ? "perf" : "contract"), at: Date.now() }; holdRedraw(S.profile); S.flags = {}; render(); loadPenalty(false); if (S.profile.tab === "perf") ensurePerformance(); if (S.profile.tab === "news" && S.rs) rsProfile(false); ensureCx(false); ensurePlayerCard(h.p, S.profile.tab); } }   // Codex #1592 MAT-1: Back/Forward starts the same reads as a tap (Actions box, injury line)
    else if (!S.profile && mkLeaveGuard("back", "")) { try { history.pushState(history.state, "", location.href); } catch (e) { /* the sheet stays and asks */ } }
    else { var open = !!(S.profile || S.sheet), wasP = !!S.profile; S.profile = null; S.sheet = null; if (open) { if (wasP) returnFromProfile(); else render(); restoreFocus(); } }
  });

  // ---- taps ----
  // R6: the Lineup view's three section cards (Bench, Injured reserve, Taxi squad), each collapsed or expanded by its own heading
  function groupKeys() {
    var t = S.model && S.model.teams.filter(function (x) { return x.id === S.teamId; })[0];
    return t ? ["bench", "ir", "taxi"] : [];
  }
  // Sample mode: turning it on drops anything in flight and closes an open profile (no league data is drawn);
  // turning it off reloads whatever the real screens still need, so nothing is left loading or empty.
  // A read that Sample mode dropped leaves its holder at "loading" with nothing in flight: forget those records so the screen asks again.
  function dropLoading() {
    Object.keys(S.intel || {}).forEach(function (k) {
      var v = S.intel[k];
      if (v && v.state === "loading") S.intel[k] = null;
      else if (v && typeof v === "object" && !v.state) Object.keys(v).forEach(function (w) { if (v[w] && v[w].state === "loading") delete v[w]; });
    });
    if (S.ns && S.ns.state === "loading") S.ns = { state: "idle" };
  }
  function toggleSample() {
    gen++;
    dropLoading();
    S.sample.toggle();
    if (S.sample.on) {
      S.profile = null;
      if (S.penalty.state === "loading") S.penalty = { state: "idle" };
      if (S.load.core === "loading") S.load = { core: "loading", coreNotes: [], error: "" };
      render(true);
      return;
    }
    loader.clearErrors();
    if (!S.model || S.copy || S.load.core === "loading" || S.load.core === "error") { loadCore(); return; }   // a saved copy on screen: read fresh (Codex MAT-2)
    if (S.lgd.st && S.lgd.st.state === "loading") S.lgd.st = null;
    if (S.lgd.fs && S.lgd.fs.state === "loading") S.lgd.fs = null;
    render(true);
    ensureIntel();
    ensureLeague();
  }
  appEl.addEventListener("click", function (ev) {
    var el = ev.target.closest ? ev.target.closest("[data-act]") : null;
    if (!el || !appEl.contains(el)) return;
    var act = el.getAttribute("data-act"), v = el.getAttribute("data-v");
    if (act === "updreload") { if (holdReload()) ev.preventDefault(); return; }   // nothing unsent: the link itself reloads
    if (mkLeaveGuard(act, v)) return;   // Keith 2026-12-04 ruling: leaving the bid sheet with bids not on MFL asks first
    if (leaveGuard(act, v, el)) return;   // R13 F3: a navigation that would leave unsubmitted lineup changes is held first
    if (act !== "close" && act !== "sswin") S.cmpBack = null;   // a tap outside a comparison: focus no longer returns to its button
    handle(act, v, el);
  });
  function handle(act, v, el) {
    if (/^tr[a-z0-9]+$/.test(act || "")) { if (S.tr) trHandle(act, v, el); return; }   // Trades v1 (every trade tap starts "tr")
    if (/^sc[a-z]+$/.test(act || "") && S.sc && act !== "scteam") { scHandle(act, v, el); return; }
    if (/^(rs|rn)[a-z]+$/.test(act || "") && S.rs && act !== "rsnteam" && act !== "rsdteamsel" && act !== "rsnsrcsel" && act !== "rsnwin") { rsHandle(act, v); return; }   // news and depth charts (Keith 2026-11-29); the two team selects answer on change   // Scores R15 (every Scores tap starts "sc"; the team select answers on change)
    if (/^mk[a-z0-9]+$/.test(act || "")) { if (S.mk && act !== "mkwhere" && act !== "mkdrop" && act !== "mkadddrop" && act !== "mkmove") mkHandle(act, v, el); return; }   // Market R14 (every Market tap starts "mk"; dropdowns answer on change)
    if (act === "updreload") render(true);   // the sheet is answered (replayLeave): the bar stays, and its link now reloads with nothing unsent
    else if (act === "submit") doSubmit();
    else if (act === "optimal") doOptimal();
    else if (act === "projretry") { ensureProjections(true); render(true); }
    else if (act === "move") { if (S.profile && S.submitMode) { S.move = { pid: S.profile.pid, act: v }; S.sheet = "move"; render(); } }
    else if (act === "movecancel") { S.move = null; S.sheet = null; render(true); }
    else if (act === "moveconfirm") doMove();
    else if (act === "resultok") { var nx = S.afterResult; S.afterResult = null; S.sheet = null; render(true); if (nx) nx(); }
    else if (act === "leavesubmit") { var L0 = S.leave; S.leave = null; S.sheet = null; render(); doSubmit(function () { S.leave = L0; replayLeave(false); }); }
    else if (act === "leavediscard") replayLeave(true);
    else if (act === "leavestay") { S.leave = null; S.sheet = null; render(); }
    else if (act === "signcheck") { checkMe(); render(true); }
    else if (act === "backseen") { S.backSeen = true; setPref("backhelp", "1"); render(true); }
    else if (act === "signout") { if (U.submit) U.submit.signOut(); S.me = { signedIn: false, why: "Signed out" }; render(true); }
    else if (act === "hgo") {   // Home › Needs you: each row opens the screen that fixes it
      // site review A-01: the card describes the signed-in owner's team, so its rows open THAT team, not the last team browsed in Team
      if ((v === "lineup" || v === "roster" || v === "contracts") && S.me && S.me.signedIn && S.model && S.teamId !== S.me.fid && S.model.teams.some(function (x) { return x.id === S.me.fid; })) {
        S.teamId = S.me.fid; setPref("team", S.teamId); S.open = {};
      }
      if (v === "lineup" || v === "roster") { S.tab = "team"; S.sub = "roster"; if (v === "lineup") { S.view = "lineup"; S.wk = null; } }
      else if (v === "contracts") { S.tab = "team"; S.sub = "contracts"; }   // a calendar row (League dates, the Calendar sheet)
      else if (v === "trades" && S.tr) { S.tab = "team"; S.sub = "trades"; }
      else if ((v === "market" || v === "bids") && S.mk) { S.tab = "market"; S.mk.sub = v === "bids" ? "bids" : "find"; }
      else return;
      S.profile = null; S.sheet = null; render(); fdTop(); ensureIntel();
      if (S.tab === "team" && S.sub === "trades") loadTrades(false);
      if (S.tab === "team" && S.sub === "contracts") { ensureCx(false); ensureFdp(false); }
      if (S.tab === "market") loadMarket(false);
    }
    else if (act === "nav") { if (S.mk && !S.mk.busy && v !== "market") { S.mk.delAsk = 0; S.mk.clearAsk = false; }   // Codex (group actions) MAT-1: an open delete/clear question doesn't survive leaving Market
      if (v === "league" && S.model && !S.model.week && S.lgSub === "scores" && S.sc) S.lgSub = "standings";   // no live week (off-season): League opens on Standings
      S.tab = v; S.profile = null; S.sheet = null; if (S.fd) S.fd.open = false; render(); fdTop(); maybeRefresh(); ensureIntel(); ensureLeague(); ensureHome(); if (v === "league" && S.lgSub === "schedule") ensureSchedule(false); if (v === "league" && S.lgSub === "transactions") ensureTx(false); if (v === "team" && S.tr && S.sub === "trades") loadTrades(false); if (v === "market" && S.mk) loadMarket(false); if ((v === "home" || v === "league") && S.sc) scLoad(false); }
    else if (act === "lgtab") { if (S.sc && (v === "scores" || v === "standings" || (v === "schedule" && S.sk) || (v === "transactions" && S.tx))) { S.lgSub = v; render(); fdTop(); if (v === "standings") ensureLeague(); else if (v === "schedule") ensureSchedule(false); else if (v === "transactions") ensureTx(false); else scLoad(false); } }
    else if (act === "txf" && S.tx) { S.tx.f = v || "all"; S.tx.sub = "all"; S.tx.more = false; render(true); }
    else if (act === "txsub" && S.tx) { S.tx.sub = v || "all"; S.tx.more = false; render(true); }
    else if (act === "txmore" && S.tx) { S.tx.more = true; render(true); }
    else if (act === "txretry") ensureTx(true);
    else if (act === "skview" && S.sk) { if (v === "team" || v === "week") { S.sk.view = v; render(true); } }
    else if (act === "skweeks" && S.sk) { S.sheet = "skweeks"; render(); }
    else if (act === "skweek" && S.sk) { var kw = parseInt(v, 10); if (kw >= 1 && kw <= 17) { S.sk.wk = kw === (S.model && S.model.week) ? null : kw; S.sheet = null; render(); } }
    else if (act === "skretry") ensureSchedule(true);
    else if (act === "skgo" && S.sc) {   // a game from the schedule opens in Scores (that week, that game)
      var gp = String(v || "").split("|"), gw = parseInt(gp[0], 10), cw = S.model && S.model.week;
      if (gw >= 1 && cw && gw <= cw && gp.length === 3) { S.lgSub = "scores"; S.sc.wk = gw === cw ? null : gw; S.sc.mu = gp[1] + "|" + gp[2]; S.sc.fid = gp[1]; render(); scLoad(false); }
    }   // League = Scores | Standings (R15; Keith 2026-11-28: Trades moved to Team)
    // League › Standings (#1503): taps change only what is drawn; none asks for data except Try again
    else if (act === "lgsub") { if (v === "race" || v === "div" || v === "po" || v === "scoring") { S.lg.sub = v; render(true); fdTop(); if (v === "po") ensureBrackets(false); } }
    else if (act === "lgper") { if (v === "season" || v === "week") { S.lg.per = v; render(true); } }
    else if (act === "lgset") { if (v === "pts" || v === "fin" || v === "grp") { S.lg.cset = v; render(true); } }
    else if (act === "lgwk") { var lw = parseInt(v, 10), LM = S.lgd.model; if (el.getAttribute("aria-disabled") !== "true" && LM && lw >= 1 && lw <= LM.through) { S.lg.wk = lw; render(true); } }
    else if (act === "lgt") { if (v && /^[a-z0-9:]+$/i.test(v)) { S.lg.open[v] = !S.lg.open[v]; render(true); } }
    else if (act === "lgteam") { var tf = el.getAttribute("data-fid"); if (tf && /^\d{4}$/.test(tf)) { S.lg.tapeBack = S.sheet === "ltape"; S.lg.team = tf; S.sheet = "lteam"; render(); } }
    else if (act === "lgbrk") { var bf = el.getAttribute("data-fid"); if (bf && /^\d{4}$/.test(bf)) { if (v === "pos" || v === "slot") S.lg.brk = v; S.lg.team = bf; S.sheet = "lbrk"; render(); ensurePlayers(false); } }
    else if (act === "lgbv") { if (v === "pos" || v === "slot") { S.lg.brk = v; render(true); } }
    else if (act === "lgtape") {   // Tale of the Tape: "a|b|kind|week|side|round|result|scores", drawn from the standings already loaded
      var tp = String(v || "").split("|");
      if (/^\d{4}$/.test(tp[0]) && /^\d{4}$/.test(tp[1]) && /^(projected|scheduled|final)$/.test(tp[2])) {
        S.lg.tape = { a: tp[0], b: tp[1], kind: tp[2], week: parseInt(tp[3], 10) || null, side: tp[4], round: tp[5] || "", result: tp[6] || "", scores: tp[7] === "1" };
        S.sheet = "ltape"; render(); ensureOffIdp();
      }
    }
    else if (act === "lgtapesc") { S.sheet = null; handle("skgo", v, el); }
    else if (act === "lgretry") { ensureLeague(true); }
    else if (act === "sub") { S.sub = v; render(); fdTop(); ensureIntel(); if (v === "trades" && S.tr) loadTrades(false); if (v === "contracts") { ensureCx(false); ensureFdp(false); } }
    else if (act === "cxretry" && S.cx) { render(); ensureCx(true); }
    else if (act === "cxf" && S.cx) { S.cx.f = v || ""; render(); }   // Contracts: the Contract actions filter (narrows the contracts list)
    else if (act === "cxext" && S.cx && S.submitMode && S.contractWrites) { if (OXC) OXC.open(v, function () { cxExtOpen(v); }); else cxExtOpen(v); }   // #1577: the worker first; its enabled: false keeps this sheet
    else if (act === "oxext" && OXC) OXC.open(v, null);   // #1577: the worker's own Extend (shown only after it answered enabled: true)
    else if (act === "oxopt" && OXC) OXC.choose(v);
    else if (act === "oxnext" && OXC) OXC.review();
    else if (act === "oxback" && OXC) OXC.back();
    else if (act === "oxgo" && OXC) OXC.confirm();
    else if (act === "oxchk" && OXC) OXC.check();
    else if (act === "oxagain" && OXC) OXC.again();
    else if (act === "oxno" && OXC) OXC.close();
    else if (act === "ommym" && OMC) OMC.open(v, null);   // #1607: the worker's own MYM (shown only after it answered enabled: true)
    else if (act === "omopt" && OMC) OMC.choose(v);
    else if (act === "omnext" && OMC) OMC.review();
    else if (act === "omback" && OMC) OMC.back();
    else if (act === "omgo" && OMC) OMC.confirm();
    else if (act === "omchk" && OMC) OMC.check();
    else if (act === "omagain" && OMC) OMC.again();
    else if (act === "omno" && OMC) OMC.close();
    else if (act === "cxmym" && S.cx && S.submitMode && S.contractWrites) { S.cx.ext = { pid: v, kind: "mym", opt: null, busy: false }; S.sheet = "cxext"; render(); }
    else if (act === "cxopt" && S.cx && S.cx.ext && !S.cx.ext.busy) { S.cx.ext.opt = v === "L" && S.cx.ext.kind !== "mym" ? "L" : parseInt(v, 10); S.cx.ext.y2 = null; S.cx.ext.y2txt = null; render(true); }
    else if (act === "cxextno" && S.cx && S.cx.ext && !S.cx.ext.busy) { S.cx.ext = null; S.sheet = null; render(); }
    else if (act === "cxextgo") cxExtend();   // Team › Trades (Keith 2026-11-28)
    else if (act === "view") { if (v === "lineup" || v === "byes") { S.view = v; S.sheet = null; render(); ensureIntel(); } }
    else if (act === "weeks") { S.sheet = "weeks"; render(); }
    else if (act === "ctf") { S.ct.f = v; render(true); }
    else if (act === "cts") { var nx = U.tabviews.ctNextSort(S.ct, v); S.ct.s = nx.s; S.ct.d = nx.d; render(true); }   // a new sort starts in its own direction; the same sort again reverses it
    else if (act === "cty") { var yy = parseInt(v, 10); if (yy >= 0 && yy <= 2) { S.ct.y = yy; render(true); } }
    else if (act === "ctx") { S.ct.open[v] = !S.ct.open[v]; render(true); }
    else if (act === "ctl") { if (v === "all" || v === "flat" || v === "ld") { S.ct.l = v; render(true); } }   // R9: Salary structure filter
    else if (act === "cth") { S.ct.hist = S.ct.hist || {}; S.ct.hist[v] = !S.ct.hist[v]; render(true); }   // R9: a player's Contract history (collapsed by default)
    else if (act === "ctbd") { S.ct.bd = !S.ct.bd; render(true); }
    else if (act === "ctp") { if (v === "cd" || v === "pk" || v === "nx") { S.ct[v] = !S.ct[v]; render(true); } }   // the Contracts header: Cap details, Draft picks, the Next deadline list (Keith 2026-12-09)
    else if (act === "cthist") { if (S.sc && S.tx) { S.tab = "league"; S.lgSub = "transactions"; S.tx.f = "contract"; S.tx.sub = "all"; S.tx.more = false; S.profile = null; S.sheet = null; render(); fdTop(); ensureTx(false); } }   // Extension history and completed moves: League › Transactions › Contracts
    else if (act === "ctcat") { S.ct.cat[v] = !S.ct.cat[v]; render(true); }
    else if (act === "capalltab") { if (v === "cap" || v === "adj") { S.ct.allTab = v; render(true); } }   // All teams: Cap & picks | Adjustments (Keith 2026-11-30)
    else if (act === "nsx") { S.ct.ns = !S.ct.ns; render(true); if (S.ct.ns) loadNext(false); }
    else if (act === "retryns") { loadNext(true); }
    else if (act === "help") { S.sheet = "help"; render(); }
    else if (act === "sspos") { S.pf.open[v] = !S.pf.open[v]; render(true); }   // a position opens in place
    else if (act === "sscmp" && v) { openCompare(v); }
    else if (act === "sswin" && S.pf.cmp) { S.pf.cmp.win = v === "last" ? "last" : "season"; render(true); }
    else if (act === "retryperf") { refreshPerformance(); }
    else if (act === "logmore") { if (S.profile) { S.profile.all = true; render(true); ensurePerformance(); ensureLog(); } }
    else if (act === "logless") { if (S.profile) { S.profile.all = false; render(true); } }
    else if (act === "retrylog") { ensureLog(true); }
    else if (act === "bdv") { var bp = el.getAttribute("data-pid"); S.bd = S.bd || { v: {}, g: {} }; if (bp && /^[a-z]+$/.test(v || "")) { if (S.bd.v[bp] !== v) S.bd.g[bp] = null; S.bd.v[bp] = v; render(true); } }   // R6: a Breakdown view; R9: changing the view closes an open game's detail, so the weeks line up for comparison
    else if (act === "bdt") { var tp = el.getAttribute("data-pid"); S.bd = S.bd || { v: {}, g: {} }; S.bd.t = S.bd.t || {}; if (tp && (v === "season" || v === "log" || (v === "career" && S.careerOn))) { var was = S.bd.t[tp] || "season"; S.bd.t[tp] = v; if (was !== v) openAndReveal("bdt", tp); else render(true); } }   // R8: Breakdown section (Season stats | Game log)
    else if (act === "bdg") { var gp = el.getAttribute("data-pid"), gw = parseInt(v, 10); S.bd = S.bd || { v: {}, g: {} }; if (gp && gw >= 1) { S.bd.g[gp] = S.bd.g[gp] === gw ? null : gw; if (S.bd.g[gp]) openAndReveal("bdg", gp, gw); else render(true); } }   // R6: one game's detail opens or closes
    else if (act === "retrycareer") { ensureSeasons(el.getAttribute("data-pid"), true); }
    else if (act === "retrybox") { ensureBox(el.getAttribute("data-pid"), true); }
    else if (act === "pickweek") {
      var n = parseInt(v, 10), wi0 = U.roster.weekInfo(S);
      var lastWk = 17;   // the sheet's range (roster.weekChoices); the worker checks the season's real last week before anything is written
      if (isFinite(n) && wi0.cur && n >= 1 && (n <= wi0.cur || (S.futureOk && n <= lastWk))) { var again = n === wi0.sel; S.wk = n === wi0.cur ? null : n; S.sheet = null; render(); ensureIntel(again); }
    }
    else if (act === "grp") { var g = el.getAttribute("data-g"); S.open[g] = !U.views.isOpen(S, g); render(true); }
    else if (act === "expall") { var keys = groupKeys(), all = keys.every(function (k) { return U.views.isOpen(S, k); }); keys.forEach(function (k) { S.open[k] = !all; }); render(true); }
    else if (act === "card") openProfile(el.getAttribute("data-pid"), false, el.getAttribute("data-x") === "1", el.getAttribute("data-tab") || "");
    else if (act === "close" && S.sheet === "lteam" && S.lg && S.lg.tapeBack && !S.profile) { S.lg.tapeBack = false; S.sheet = "ltape"; render(); }   // a team opened from the tape closes back to it
    else if (act === "close") closeLayer();
    else if (act === "plan") planOpen(v);
    else if (act === "plancopy") planCopy();   // a future week: copy this week's lineup, as an option (Keith 2026-11-28), leaving out who can't start then
    else if (act === "planpick") planPick(v);
    else if (act === "planfor") planOpenFor(v);
    else if (act === "planbench") planBench();
    else if (act === "planforpick") planForPick(v);
    else if (act === "planreset") { var tr = curTeam(); if (tr && S.plans) delete S.plans[tr.id]; S.optNote = null; render(true); }
    else if (act === "teams") { S.sheet = "teams"; render(); }
    else if (act === "capall") { S.sheet = "capall"; render(); ensureFdp(false); }
    else if (act === "calopen" && S.calUi) { S.sheet = "cal"; render(); ensureLeagueCal(false); }   // League calendar (R23)
    else if (act === "calretry" && S.calUi) ensureLeagueCal(true);
    else if (act === "find" && S.fd) { S.fd.open = true; S.fd.mode = "players"; S.sheet = null; render(); ensureFind(false); var sc = document.getElementById("scroll"); if (sc) sc.scrollTop = 0; }   // Players (R22)
    else if (act === "fdclose" && S.fd) { S.fd.open = false; var fb = S.fd.back; S.fd.back = null; if (fb) { openProfile(fb.pid, false, true); if (S.profile && fb.tab) { S.profile.tab = fb.tab; render(); } } else render(); }
    else if (act === "rulesopen" && S.fd && S.rulesUi) {
      // from a player's profile, Done comes back to him (the profile's address is cleared so Back doesn't reopen it underneath Rules)
      S.fd.back = S.profile ? { pid: S.profile.pid, tab: S.profile.tab } : null;
      if (S.profile) { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* ignore */ } }
      S.sheet = null; S.profile = null; S.fd.open = true; S.fd.mode = "rules"; S.fd.rq = ""; S.fd.topic = v || ""; render(); fdTop(); }   // D2 (Keith 2026-11-30): League rules from Settings and the links
    else if (act === "fdmode" && S.fd) { if (v === "rules" && S.rulesUi) S.fd.mode = "rules"; else if (v === "players") { S.fd.mode = "players"; ensureFind(false); } render(); fdTop(); }
    else if (act === "rbtopic" && S.fd) { S.fd.topic = v || ""; render(); fdTop(); }   // a Rules topic ("" = back to the list or the results)
    else if (act === "fdpos" && S.fd) { S.fd.pos = v; S.fd.more = 0; render(true); }
    else if (act === "fdsort" && S.fd) { if (v === "pts" || v === "ppg") { S.fd.sort = v; S.fd.more = 0; render(true); } }
    else if (act === "fdmore" && S.fd) { S.fd.more++; render(true); }
    else if (act === "fdretry" && S.fd) ensureFind(true);
    else if (act === "retryfdp") { ensureFdp(true); }
    else if (act === "pickteam") { S.teamId = el.getAttribute("data-fid"); setPref("team", S.teamId); S.open = {}; S.sheet = null; render(); }
    else if (act === "about") { S.sheet = "about"; render(); }
    else if (act === "sample") { toggleSample(); }
    else if (act === "skin") { S.skin = v; setPref("skin", v); applySkin(); render(true); }
    else if (act === "vib") { S.vib = v; setPref("vib", v); applySkin(); render(true); }
    else if (act === "tog") { S.flags[v] = !S.flags[v]; render(true); }
    else if (act === "cxrecheck") cxRecheck(v);
    else if (act === "cxresend") cxResend(v);   // the identical extension request, after Check MFL   // #1572 Codex MAT-1: an unknown outcome, checked against MFL
    else if (act === "retrypss") ensureStatPools(true);   // #1572: a failed position-totals read (the Season stats Rank column), asked again
    else if (act === "ptab") { if (S.profile) { S.profile.tab = v; render(true); rememberProfileTab(); if (v === "perf") ensurePerformance(); if (v === "news" && S.rs) rsProfile(false); if (v === "contract") ensureCx(false); if (v === "sched" || v === "more") ensurePlayerCard(S.profile.pid, v); } }
    else if (act === "plschedretry") { if (S.profile) { ensurePlayerCard(S.profile.pid, "sched"); render(true); } }
    else if (act === "plbioretry") { if (S.profile) { ensureBio(S.profile.pid, true); render(true); } }
    else if (act === "retry") { S.sheet = null; S.penalty = { state: "idle" }; loadCore(); }
    else if (act === "retrypen") { loadPenalty(true); if (S.mk && (S.mk.capAsk || S.mk.fitAsk)) loadCore(true); render(true); }   // Try again: the cut prices, and the cap balance too when that is what couldn't be read
  }
  // Cap money typed into its box ($K): held to 0..max as it's typed, redrawn when the box is left (a short delay lets a tap on Check trade land first).
  function trCapTyped(el, done) {
    var act = el.getAttribute("data-cap"), g = el.getAttribute("data-fid"), t = el.getAttribute("data-to"), me = trMe();
    var n = Math.max(0, parseInt(String(el.value || "").replace(/\D/g, ""), 10) || 0);
    if (act === "trcapg" || act === "trcapt") {
      var inv = act === "trcapg" ? S.tr.inv[me] : S.tr.inv[pad4s(S.tr.d.to)], ids = act === "trcapg" ? S.tr.d.give : S.tr.d.get;
      S.tr.d[act === "trcapg" ? "capGive" : "capGet"] = Math.min(n, U.trades.maxCapK(inv, ids, null));
    } else if (act === "trcap3" && /^\d{4}$/.test(g || "") && /^\d{4}$/.test(t || "")) {
      var c = S.tr.d3.cap[g] = S.tr.d3.cap[g] || {}; c[t] = Math.min(n, U.trades.maxCapK(S.tr.inv[g], S.tr.d3.give[g] || {}, t));
    } else return;
    if (done) setTimeout(trDraftChanged, 250);
  }
  appEl.addEventListener("change", function (ev) { var el = ev.target; if (el && S.sc && el.getAttribute && el.getAttribute("data-act") === "scteam") { S.sc.fid = String(el.value || ""); S.sc.mu = ""; if (S.sheet === "scall") { S.sheet = null; render(); } else render(true); return; } if (el && S.sk && el.getAttribute && el.getAttribute("data-act") === "skteam") { S.sk.fid = String(el.value || ""); render(true); return; } if (el && S.tx && el.getAttribute && el.getAttribute("data-act") === "txteam") { S.tx.fid = String(el.value || ""); S.tx.more = false; render(true); return; } if (el && S.rs && el.getAttribute && (el.getAttribute("data-act") === "rsnteam" || el.getAttribute("data-act") === "rsdteamsel" || el.getAttribute("data-act") === "rsnsrcsel" || el.getAttribute("data-act") === "rsnwin")) { rsHandle(el.getAttribute("data-act"), String(el.value || "")); return; } if (el && S.mk && mkChanged(el)) return; if (el && S.tr && el.classList && el.classList.contains("trcapin")) trCapTyped(el, true); });
  appEl.addEventListener("input", function (ev) {
    var el = ev.target;
    if (el && S.tr && el.id === "trnote") { S.tr.d.note = String(el.value || "").slice(0, 2000); return; }                       // Trades v1: the offer's note (no redraw while typing)
    if (el && S.tr && el.id === "trnote3") { S.tr.d3.note = String(el.value || "").slice(0, 2000); return; }
    if (el && S.tr && el.id === "trdeclnote" && S.tr.dec) { S.tr.dec.note = String(el.value || "").slice(0, 2000); return; }    // and a decline's note
    if (el && S.tr && el.classList && el.classList.contains("trcapin")) { trCapTyped(el, false); return; }                    // cap money typed in (no redraw while typing)
    if (el && S.cx && S.cx.ext && el.id === "cxy2") {   // Contracts R17b: the loaded extension's typed 2027 salary (only the part below the box redraws)
      S.cx.ext.y2txt = String(el.value || "").slice(0, 7); S.cx.ext.y2 = S.cxUi.parseK(S.cx.ext.y2txt);
      var lp = S.model && S.model.byId[S.cx.ext.pid], ob = document.getElementById("cxldout");
      if (ob && lp) ob.innerHTML = S.cxUi.loadedOut(S, lp); else render(true);
      return;
    }
    if (el && OXC && S.ox.sheet && el.id === "oxy2") {   // #1577: the loaded extension's typed next-season salary (only the part below the box redraws)
      OXC.typed(el.value);
      var oxo = document.getElementById("oxldout");
      if (oxo) oxo.innerHTML = S.oxUi.loadedOut(S, S.ox.sheet); else render(true);
      return;
    }
    if (el && S.fd && el.id === "fdrq") { S.fd.rq = String(el.value || "").slice(0, 60); S.fd.topic = ""; fdTyped(); return; }   // Rules search
    if (el && S.fd && el.id === "fdq") { S.fd.q = String(el.value || "").slice(0, 40); S.fd.more = 0; fdTyped(); return; }   // Players search (redraws after a short pause)
    if (el && S.mk && el.id === "mkq") { S.mk.q = String(el.value || "").slice(0, 40); S.mk.more = 0; mkTyped(); return; }   // Market search (redraws after a short pause)
  });
  appEl.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && (S.profile || S.sheet)) closeLayer();
  });

  applySkin();
  if (U.submit && U.submit.setHold) U.submit.setHold(function () { return !!S.copy; });   // the net under copyHeld: nothing is sent while a saved copy is on screen
  showCopy();
  loadCore();
})();
