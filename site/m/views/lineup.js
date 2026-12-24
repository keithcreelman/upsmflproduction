/* My Team → Lineup view — slot-based lineup builder.

   18 starters (UPS 2026): 11 offense + 7 defense, presented as fixed + flex
   slots. Each slot is an eligibility-filtered dropdown; picking a player
   removes them from every other dropdown, so you can't double-start anyone.
   The header tracks fill progress live (dynamic as completed). Submission is
   the flat list of the 18 chosen player IDs — MFL auto-slots by position.

   Slot model + validation live in site/m/front_office_lineup.js. */
(function () {
  "use strict";
  if (!window.UPS_MOBILE || !window.UPS_FRONT_OFFICE_LINEUP) return;
  var M = window.UPS_MOBILE;
  var U = M.util;
  var DATA = M.data;
  var API = M.api;
  var FO = window.UPS_FRONT_OFFICE_LINEUP;
  var LS = window.UPSLive;
  var SLOTS = FO.LINEUP_SLOTS;
  var FLEX = window.UPS_LINEUP_FLEX;            // Flex / SuperFlex = the latest games, derived (site/shared/lineup_flex.js)
  var RM = window.UPS_LINEUP_RESULT_MODAL;      // the big success / failure pop-up with an OK
  var TOTAL = FO.TOTAL_STARTERS;

  // Projected points for the current scoring week. Source: MFL projectedScores
  // (keyless) via the worker /api/mfl-export proxy. Lazy-loaded + cached on
  // M.state; re-renders once it arrives. MFL is "fine for now" per Keith — a
  // better projection source can swap in behind projFor() later.
  function projMap() { return (M.state.lineupProj && M.state.lineupProj.map) || {}; }
  function projFor(pid) { var v = projMap()[String(pid)]; return v == null ? null : v; }
  function fmtProj(v) { return v == null ? "—" : (Math.round(v * 10) / 10).toFixed(1); }
  function projLoaded() { return !!(M.state.lineupProj && M.state.lineupProj.loaded && Object.keys(projMap()).length); }
  // "Has the projections fetch settled at all" — success OR failure, unlike
  // projLoaded() above which also requires actual scores. M.state.lineupWeek
  // is only ever set inside loadProjections()'s SUCCESS branch (never on a
  // failure), so this is the signal loadSubmittedLineup needs: wait for the
  // week-resolution attempt to finish one way or the other before reading it,
  // rather than racing it. Both fetches are kicked off in the same tick at
  // the top of render() — a small D1 lookup (lineup read) plausibly resolves
  // FASTER than a full MFL projectedScores pull, so without this gate the
  // lineup read would commonly fire with an unresolved (blank) week even
  // though the real week arrives moments later — misreading/miswriting a
  // just-submitted lineup as "no_record" on the very next load.
  var lockClock = FLEX ? FLEX.lockClock() : { sync: function () {}, now: function () { return null; }, age: function () { return Infinity; } };   // the server's time (lineup_flex.js)
  function projSettled() { return !!(M.state.lineupProj && M.state.lineupProj.loaded); }
  // Optimal needs three things for THIS week, or it would suggest a wrong lineup with full confidence: the week itself (the worker's answer), its
  // kickoffs (without them nobody reads as locked and a player whose game has started would be moved, canon §B4) and its projections (MFL's default
  // list rolls to NEXT week once this week's first game starts; reconcileProjWeek reads the right one). "" = ready, otherwise what to tell the owner.
  function optimalNotReady() {
    var wk = M.state.lineupWeek, ko = M.state.lineupKickoffs;
    if (!wk || !M.state.lineupWeekFromWorker) return "This week hasn’t loaded yet. Try Optimal again in a moment.";
    if (!ko || !Object.keys(ko).length || M.state.lineupKickoffsFor !== wk || lockClock.now() == null) return "Game times haven’t loaded, so Optimal can’t tell who is locked. Try again in a moment.";
    if (!projLoaded() || M.state.lineupProjWeek !== wk) return "Week " + wk + " projections haven’t loaded. Try Optimal again in a moment.";
    return "";
  }
  // Ask again for whichever of those reads is missing (each is normally asked once a week, so a failed one would stay failed).
  function retryOptimalReads() {
    var wk = M.state.lineupWeek, ko = M.state.lineupKickoffs;
    if (!wk || !M.state.lineupWeekFromWorker) loadLiveWeek();
    else if (!ko || !Object.keys(ko).length) { M.state.lineupKickoffsFor = null; loadKickoffs(); }
    else if (M.state.lineupProj && M.state.lineupProj.loaded) {
      if (!projLoaded()) { M.state.lineupProj = null; M.state.lineupProjWeekFixedFor = null; loadProjections(); }
      else { M.state.lineupProjWeekFixedFor = null; reconcileProjWeek(); }
    }
  }
  // Game times and the server's clock, no older than a minute when Optimal is pressed: a page can sit open for hours, the NFL moves games, and a
  // phone's own clock can be wrong. "" = ready, else what to tell the owner (the lineup on screen stays exactly as it is).
  var LOCKS_FRESH_MS = 60 * 1000, LOCKS_WAIT_MS = 12 * 1000;
  function locksFresh() {
    var a = Date.now() - (M.state.lineupKickoffsAt || 0);
    return a >= 0 && a < LOCKS_FRESH_MS && lockClock.age() * 1000 < LOCKS_FRESH_MS && M.state.lineupKickoffsFor === M.state.lineupWeek;
  }
  function refreshLocks() {
    var wk = M.state.lineupWeek, get = function (u, o) { return fetch(u, Object.assign({ mode: "cors", credentials: "omit" }, o)).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }); };
    var late = new Promise(function (res, rej) { setTimeout(function () { rej(new Error("timeout")); }, LOCKS_WAIT_MS); });
    return Promise.race([late, Promise.all([
      get(API.workerUrl("/api/current-lineup-week"), { cache: "no-store" }).then(function (j) { lockClock.sync(j && j.now_unix); return j; }),
      get(API.mflExportUrl("nflSchedule", { W: wk }), { cache: "no-store" })])]).then(function (r) {
      var w = parseInt((r[0] && r[0].week) || 0, 10) || 0, ko = (LS && LS.parseKickoffs(r[1], wk)) || {};
      if (w && w !== wk) { setLineupWeek(w); return "The lineup week changed to Week " + w + ". Check your lineup, then try Optimal again."; }
      if (!Object.keys(ko).length || lockClock.age() * 1000 >= LOCKS_FRESH_MS) throw new Error("unread");
      M.state.lineupKickoffs = ko; M.state.lineupKickoffsFor = wk; M.state.lineupKickoffsAt = Date.now();
      return "";
    }).catch(function () { return "Game times couldn’t be checked, so your lineup wasn’t changed. Try Optimal again in a moment."; });
  }
  // The best lineup by projection as a draft to review: { draft } or { why }. site/shared/lineup_flex.js does the choosing. Nothing is sent.
  // Who has started is worked out at the tap, never taken from the rows on screen: nothing redraws this screen at a kickoff. And it is the lineup
  // MFL holds that counts (lineupBaseSig): a player added here but never sent can't come in once his game starts, and one taken out here but
  // never sent is still starting.
  function optimalDraft(draft) {
    var why = FLEX ? optimalNotReady() : "Optimal didn’t load. Reload the page and try again.";
    if (why) return { why: why };
    var rows = buildRows(), byId = rowsById(rows), now = {};
    SLOTS.forEach(function (s) { if (draft[s.id]) now[draft[s.id]] = 1; });
    // A game whose time isn't known counts as started here: he stays where MFL has him, and Optimal never brings him in.
    function held(r) { return r.locked || r.timeUnknown; }
    var started = String(M.state.lineupBaseSig || "").split(",").filter(function (pid) { return byId[pid] && held(byId[pid]); }).map(function (pid) { return byId[pid]; });
    var best = FLEX.optimal(SLOTS, rows.filter(function (r) { return r.eligible && !held(r); }).map(function (r) {
      return { id: r.id, group: r.group, value: projFor(r.id), now: !!now[r.id] };
    }), started);
    return best.unplaced.length ? { why: "Your lineup has more started players at a position than MFL allows, so Optimal can’t build around it." } : { draft: best.draft };
  }
  // League-wide positional rank by projection (cached): { pid: { rank, group } }.
  function posRankMap() {
    if (M.state.lineupProjRank) return M.state.lineupProjRank;
    var pm = projMap(), byGroup = {};
    Object.keys(pm).forEach(function (pid) {
      var pl = DATA.playerById(pid); var g = FO.posGroup(pl && pl.position);
      if (g === "OTH") return;
      (byGroup[g] = byGroup[g] || []).push({ pid: pid, proj: pm[pid] });
    });
    var map = {};
    Object.keys(byGroup).forEach(function (g) {
      byGroup[g].sort(function (a, b) { return b.proj - a.proj; });
      byGroup[g].forEach(function (x, i) { map[x.pid] = { rank: i + 1, group: g }; });
    });
    M.state.lineupProjRank = map;
    return map;
  }
  function posRankFor(pid) { return posRankMap()[String(pid)] || null; }
  // Resolve the week an owner is SETTING A LINEUP for. Runs alongside
  // loadProjections(); whichever lands first, this wins, because
  // loadProjections only fills lineupWeek when it is still unset and this
  // always overwrites. projSettled() still gates the lineup read, and both
  // fetches start in the same tick, so the read cannot outrun them.
  //
  // Source: worker GET /api/current-lineup-week, NOT a raw liveScoring fetch
  // (Keith 2026-09-15). liveScoring.week alone is wrong in TWO different
  // windows -- too early (rolls to N+1 at week N's first kickoff, the
  // original 2026-09-10 bug) and too late (stays pinned on N through the
  // whole Tue/Wed gap after N's last game ends, until N+1's games start
  // producing live scores -- exactly when lineups for the NEXT week get set:
  // verified live 2026-09-15, this screen was showing Week 1 opponents a full
  // day after Week 1's last game had ended). The worker's
  // resolveCurrentLineupWeek() is the one place that decides this now, so the
  // screen and the POST /api/submit-lineup write (which calls the very same
  // function) can never disagree again.
  // MFL's KEYLESS projectedScores rolls forward to the NEXT week once the
  // current week's early games are underway, even though loadLiveWeek's
  // resolveCurrentLineupWeek correctly stays on the week actually being
  // played (Keith 2026-09-19: Kyler Murray and Chigoziem Okonkwo showed a
  // live "Out" tag sitting right next to a real point projection -- they're
  // projected to be BACK next week per MFL, and the keyless fetch below had
  // already rolled to next week's numbers while everything else -- the week
  // label, the injury tag -- correctly stayed on this week). Whenever the
  // resolved week (lineupWeek) and the keyless response's own week
  // (lineupProjWeek) disagree, re-fetch ONCE, pinned explicitly to
  // lineupWeek, and replace the map. lineupProjWeekFixedFor guards against
  // looping on a persistent mismatch or a failed refetch; either fetch may
  // land first (see loadLiveWeek's comment), so both call sites call this.
  function reconcileProjWeek() {
    var wk = M.state.lineupWeek;
    if (!wk || !M.state.lineupProj || !M.state.lineupProj.loaded) return;
    if (!M.state.lineupProjWeek || M.state.lineupProjWeek === wk) return;
    if (M.state.lineupProjWeekFixedFor === wk) return;
    M.state.lineupProjWeekFixedFor = wk;
    fetch(API.mflExportUrl("projectedScores", { W: wk }), { mode: "cors", credentials: "omit" })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (M.state.lineupWeek !== wk) return;   // the week moved while this was in flight (#1277)
        var map = {}, ps = j && j.projectedScores && j.projectedScores.playerScore;
        (Array.isArray(ps) ? ps : (ps ? [ps] : [])).forEach(function (p) {
          if (p && p.id) { var n = parseFloat(p.score); if (!isNaN(n)) map[String(p.id)] = n; }
        });
        M.state.lineupProj = { loaded: true, map: map };
        M.state.lineupProjWeek = wk;
        M.state.lineupProjRank = null;
        renderRoute();
      })
      .catch(function () { /* keep the mismatched map rather than show nothing */ });
  }
  function loadLiveWeek() {
    if (M.state.lineupLiveWeekLoading) return;
    M.state.lineupLiveWeekLoading = true;
    M.state.lineupWeekCheckedAt = Date.now();
    fetch(API.workerUrl("/api/current-lineup-week"), { mode: "cors", credentials: "omit", cache: "no-store" })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        M.state.lineupLiveWeekLoading = false;
        lockClock.sync(j && j.now_unix);
        var w = parseInt((j && j.week) || 0, 10) || 0;
        if (w) setLineupWeek(w);
      })
      .catch(function () { M.state.lineupLiveWeekLoading = false; /* projectedScores.week remains the fallback */ });
  }

  // ── The week flips while the app is open (#1277) ──
  // The worker moves the lineup week 7 h after week N's last kickoff. This screen used to
  // resolve the week once per app session, so an app left open across that moment kept
  // week N's opponents, projections, kickoffs, byes and injury week until a reload. The
  // week is now asked again when the app comes back to the foreground and every 5
  // minutes while Lineup is on screen. The same answer reads nothing else. A new week:
  // matchups follow by themselves (keyed by season:week), kickoffs/byes/projections are
  // read for it, and the lineup is read again from MFL for it. Unsaved changes are never
  // dropped or moved to the new week silently: the owner chooses (weekChoiceHtml).
  var WEEK_RECHECK_MS = 5 * 60 * 1000;     // while Lineup is open
  var WEEK_FOREGROUND_MS = 60 * 1000;      // back in the foreground: ask if the last ask is older than this
  function setLineupWeek(w, noRender) {
    var prev = parseInt(M.state.lineupWeek, 10) || 0, first = !M.state.lineupWeekFromWorker;
    // Never move the week under a submit in flight: the next repaint applies it.
    if (M.state.lineupSubmitting && prev && w !== prev) { M.state.lineupWeekNext = w; return; }
    M.state.lineupWeekNext = 0;
    M.state.lineupWeekFromWorker = true;
    if (w === prev) { if (first && !noRender) { reconcileProjWeek(); renderRoute(); } return; }
    M.state.lineupWeek = w;
    if (prev) weekChanged(w, !first);
    reconcileProjWeek();
    if (!noRender && (first || onLineup())) renderRoute();
  }
  // `flip`: the worker's own week moved (not its first answer replacing projectedScores'
  // fallback week).
  function weekChanged(w, flip) {
    M.state.lineupKickoffs = undefined;   // unread = no locks, never the old week's
    M.state.lineupByes = undefined;       // unread = no BYE tags, never the old week's
    M.state.lineupProjRank = null;
    var PS = PSx();
    if (flip && PS && M.state.ctx.year && !injWait) {   // this week's report / last week's final tags
      injWait = true;
      PS.load(M.state.ctx.year, true).then(function () { injWait = false; if (onLineup()) renderRoute(); }, function () { injWait = false; });
    }
    var rw = M.state.lineupReadWeek;
    if (!rw || rw === w) { M.state.lineupWeekChoice = null; return; }   // nothing read yet, or read for this week
    if (lineupDirty()) { M.state.lineupWeekChoice = { from: rw, to: w }; return; }
    resetLineupRead();
    if (flip && rw > 0) M.state.lineupMessage = { kind: "info", text: "Week " + rw + " is over: this screen now shows Week " + w + "." };
  }
  // Forget the lineup read for the old week; the next render reads it again for this one.
  function resetLineupRead() {
    M.state.lineupGen = (M.state.lineupGen || 0) + 1;   // a read still in flight is dropped when it lands
    M.state.lineupSlots = null; M.state.lineupSeed = null;
    M.state.lineupRead = null; M.state.lineupReadErr = null; M.state.lineupReadWeek = 0;
    M.state.lineupBaseSig = null; M.state.lineupWeekChoice = null; M.state.lineupCarry = null;
    M.state.lineupMessage = null;
  }
  // Unsaved = the slots differ from what MFL held when read (or from what MFL accepted
  // on the last successful submit, see noteSubmitBaseline).
  // The set of starters (what MFL receives), not the slot labels: Flex / SuperFlex are relabelled by kickoff and must never read as an edit.
  function draftSig(d) { return SLOTS.map(function (s) { return (d && d[s.id]) || ""; }).filter(Boolean).sort().join(","); }
  // Flex / SuperFlex hold the LATEST games of the chosen starters, however the lineup got here (Keith 2026-11-13). Idempotent.
  function arrangeDraft(draft, rows) {
    if (!FLEX || !draft) return draft;
    var byId = rowsById(rows);
    return FLEX.arrange(draft, function (pid) { return byId[pid] || null; }, function (r) {
      var ko = M.state.lineupKickoffs && M.state.lineupKickoffs[U.safeStr(r.team).toUpperCase()];
      return ko || 0;
    }, SLOTS);
  }
  function lineupDirty() {
    if (!M.state.lineupSlots) return false;
    return M.state.lineupBaseSig == null || draftSig(M.state.lineupSlots) !== M.state.lineupBaseSig;
  }
  // A lineup MFL accepted is saved, not "unsaved changes". handleSubmit (unchanged) sets
  // lineupSubmitting and repaints before it sends, then clears it and repaints with its
  // "ok"/"err" message: the slots at the first repaint are what was sent.
  function noteSubmitBaseline() {
    if (M.state.lineupSubmitting) { if (M.state.lineupSubmitSig == null) M.state.lineupSubmitSig = draftSig(M.state.lineupSlots); return; }
    if (M.state.lineupSubmitSig == null) return;
    if (M.state.lineupMessage && M.state.lineupMessage.kind === "ok") M.state.lineupBaseSig = M.state.lineupSubmitSig;
    M.state.lineupSubmitSig = null;
  }
  // "Keep my changes": the owner's picks on top of the new week's lineup as MFL holds it.
  // A starter whose game has kicked off stays where MFL has him, and a kept pick who has
  // kicked off (or is off the roster now) isn't added (canon §B4).
  function carryOnto(carry, read, byId) {
    var out = FO.lockedDraftEntries(read, byId), used = {};
    Object.keys(out).forEach(function (k) { used[out[k]] = 1; });
    SLOTS.forEach(function (s) {
      var pid = carry && carry[s.id];
      if (out[s.id] || !pid || used[pid] || !byId[pid] || byId[pid].locked) return;
      out[s.id] = pid; used[pid] = 1;
    });
    return out;
  }
  function weekChoiceHtml() {
    var c = M.state.lineupWeekChoice; if (!c) return "";
    return '<div class="ups-m-lineup-msg info" role="alert" id="ups-m-lu-wk-choice">' +
      U.escapeHtml((c.from > 0 ? "Week " + c.from + " is over and " : "") + "Week " + c.to + " is open. Your unsaved changes are still below.") +
      '<div class="ups-m-lineup-tools">' +
        '<button type="button" class="ups-m-lineup-tool" id="ups-m-lu-wk-load">Load my Week ' + U.escapeHtml(String(c.to)) + ' lineup</button>' +
        '<button type="button" class="ups-m-lineup-tool" id="ups-m-lu-wk-keep">Keep my changes for Week ' + U.escapeHtml(String(c.to)) + '</button>' +
      '</div></div>';
  }
  function onLineup() {
    try { return /^myteam\/lineup(\/|$)/.test(String(M.route.currentRoute())); } catch (e) { return false; }
  }
  function pageHidden() { return document.visibilityState === "hidden"; }
  // Ask again, unless the last ask is younger than minAgeMs. Only once Lineup has
  // resolved a week this session (its first load asks by itself).
  function recheckWeek(minAgeMs) {
    if (!M.state.lineupProj || !M.state.lineupWeekCheckedAt) return;
    if (Date.now() - M.state.lineupWeekCheckedAt < minAgeMs) return;
    loadLiveWeek();
  }
  var weekTimer = null;
  function armWeekTimer() {
    if (weekTimer) return;
    weekTimer = setTimeout(function () {
      weekTimer = null;
      if (!onLineup()) return;   // armed again the next time Lineup is drawn
      if (!pageHidden()) recheckWeek(WEEK_FOREGROUND_MS);
      armWeekTimer();
    }, WEEK_RECHECK_MS);
  }
  function onForeground() { if (!pageHidden() && onLineup()) recheckWeek(WEEK_FOREGROUND_MS); }
  if (document.addEventListener) document.addEventListener("visibilitychange", onForeground);
  if (window.addEventListener) window.addEventListener("pageshow", function (e) { if (e && e.persisted) onForeground(); });
  function loadProjections() {
    if (M.state.lineupProj) return;   // already loaded or in-flight
    M.state.lineupProj = { loaded: false, map: {} };
    loadLiveWeek();
    fetch(API.mflExportUrl("projectedScores"), { mode: "cors", credentials: "omit" })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var map = {}, ps = j && j.projectedScores && j.projectedScores.playerScore;
        (Array.isArray(ps) ? ps : (ps ? [ps] : [])).forEach(function (p) {
          if (p && p.id) { var n = parseFloat(p.score); if (!isNaN(n)) map[String(p.id)] = n; }
        });
        M.state.lineupProj = { loaded: true, map: map };
        // projectedScores.week is not reliably "the week being played" on its
        // own (see loadLiveWeek's comment for the full history) -- the
        // projection MAP above is still rightly projectedScores; only the
        // WEEK comes from the worker's shared resolveCurrentLineupWeek() via
        // loadLiveWeek(), and this raw projectedScores.week is kept only as
        // the last-resort fallback for when that call is unreadable.
        M.state.lineupProjWeek = parseInt((j && j.projectedScores && j.projectedScores.week) || 0, 10) || 0;
        if (!M.state.lineupWeek) M.state.lineupWeek = M.state.lineupProjWeek;
        M.state.lineupProjRank = null;  // rebuild ranks against fresh projections
        // Upgrade an un-edited salary seed to the Optimal (projection) lineup.
        if (M.state.lineupSeed === "salary") { M.state.lineupSlots = null; M.state.lineupSeed = null; }
        reconcileProjWeek();
        renderRoute();
      })
      .catch(function () { M.state.lineupProj = { loaded: true, map: {} }; renderRoute(); });
  }

  // ── Matchup info: opponent · home/away · kickoff, and where the opponent ranks in
  // MFL points allowed to this player's position, from worker /api/lineup-matchups.
  // One tappable line per player; the rest behind "Details" (Keith 2026-06-21).
  //
  // Review 2026-10-13 (#1249). The numbers are the Pts Agst board's: the same engine
  // (worker/src/fpa_engine.js), final games only, each player counted for the team he
  // played for that day, the full season through the latest completed game. Keith
  // 2026-10-13: rank and color by MFL POINTS ALLOWED PER GAME to the position (#1 = the
  // most; the board's Allowed column, high to low), green = ranks 1–10, red = the bottom
  // 10; Details keeps "vs usual" too, uncolored. Measured on 2019–2025 (review #1249, L2b): top-10 vs bottom-10 = +0.95 pts a
  // game against a player's own usual (QB +2.3; LB/DB/P and Weeks 2–4 ≈ nothing). The
  // Season/L3/L5 toggle is gone: shorter windows were less accurate, not more.
  var MU_PLURAL = { QB: "QBs", RB: "RBs", WR: "WRs", TE: "TEs", DL: "DL", LB: "LBs", DB: "DBs", PK: "Ks", PN: "Ps" };
  var MU_WORD = { QB: "quarterbacks", RB: "running backs", WR: "wide receivers", TE: "tight ends", DL: "defensive linemen", LB: "linebackers", DB: "defensive backs", PK: "kickers", PN: "punters" };
  var MU_IDP = { DL: 1, LB: 1, DB: 1 };
  var MU_STALE_MS = 5 * 60 * 1000;   // re-read a good answer after 5 minutes (the worker caches 2–5)
  var MU_RETRY_MS = 60 * 1000;       // a failed read is tried again on the next render after a minute
  // The season and week the matchups are for. Keyed by both, so an answer for one week
  // is never shown for another (the week can resolve after the first read).
  function muCtx() {
    var qp; try { qp = new URLSearchParams(location.search); } catch (e) { qp = { get: function () { return null; } }; }
    return { year: String(qp.get("mYEAR") || M.state.ctx.year || ""), week: String(qp.get("mW") || M.state.lineupWeek || "") };
  }
  function muKeyOf(c) { return c.year + ":" + c.week; }
  function muEntry() { var c = muCtx(); return c.week ? (M.state.lineupMuCache || {})[muKeyOf(c)] || null : null; }
  // Only a 200 with ok:true is an answer; anything else is a failure, never "no matchups".
  function muNormalize(d) {
    return { matchups: d.matchups || {}, defRatings: d.defRatings || {}, playerWindow: d.playerWindow || {},
      horizon: d.horizon || {}, horizonWeeks: d.horizonWeeks || [], weather: d.weather || {}, weatherState: d.weatherState || "",
      weeksUsed: d.weeksUsed || [], basis: d.ratingsBasis || "", ratingYear: String(d.ratingYear || d.year || ""),
      priorSeason: !!d.priorSeason, weeksAvailable: d.weeksAvailable || 0, readAt: d.mfl_read_at || d.as_of || "" };
  }
  function loadMatchups() {
    var c = muCtx();
    if (!M.state.lineupMuCache || typeof M.state.lineupMuCache !== "object") M.state.lineupMuCache = {};
    if (!M.state._muLoading || typeof M.state._muLoading !== "object") M.state._muLoading = {};
    // No scoring week yet: wait for the week to resolve (loadProjections / loadLiveWeek).
    if (!c.week) return;
    var key = muKeyOf(c), hit = M.state.lineupMuCache[key], now = Date.now();
    if (M.state._muLoading[key]) return;
    if (hit && hit.d && !hit.err && now - hit.at < MU_STALE_MS) return;
    if (hit && hit.err && now - hit.at < MU_RETRY_MS) return;
    M.state._muLoading[key] = 1;
    fetch(API.workerUrl("/api/lineup-matchups?YEAR=" + encodeURIComponent(c.year) + "&W=" + encodeURIComponent(c.week)), { mode: "cors", credentials: "omit" })
      .then(function (r) {
        return r.json().catch(function () { return null; }).then(function (j) {
          if (!r.ok || !j || j.ok !== true) throw new Error(j && j.error === "mfl_unavailable" ? "mfl" : "http");
          return j;
        });
      })
      .then(function (d) {
        M.state.lineupMuCache[key] = { d: muNormalize(d), at: Date.now() };
        delete M.state._muLoading[key]; renderRoute();
      }, function (e) {
        // Keep the last good answer (its read time is on screen); otherwise say why.
        var prev = M.state.lineupMuCache[key];
        M.state.lineupMuCache[key] = { d: prev && prev.d ? prev.d : null, err: e && e.message === "mfl" ? "mfl" : "net", at: Date.now() };
        delete M.state._muLoading[key]; renderRoute();
      });
  }
  function muData() { var e = muEntry(); return e && e.d ? e.d : null; }
  function fmtKick(unix) { return LS && LS.kickoffLabel ? LS.kickoffLabel(unix) : ""; }   // always Eastern
  function fmtClock(iso) {
    var t = Date.parse(iso || ""); if (isNaN(t)) return "";
    var d = new Date(t), h = d.getHours(), m = d.getMinutes();
    return (h % 12 || 12) + ":" + (m < 10 ? "0" : "") + m + " " + (h < 12 ? "AM" : "PM");
  }
  // "+29%" / "−12%" (a real minus) / "0%".
  function signedPct(p) { return p === 0 ? "0%" : (p > 0 ? "+" : "−") + Math.abs(p) + "%"; }
  function ordinal(n) { var s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  // Green = the 10 teams allowing the most per game, red = the 10 allowing the least.
  // Only with 20+ teams ranked (the first days of a season have a handful).
  function muTier(rank, of) {
    if (rank == null || !(of >= 20)) return "";
    return rank <= 10 ? "good" : (rank > of - 10 ? "tough" : "");
  }
  function muRating(d, team, grp) {
    var x = d && d.defRatings && d.defRatings[team] && d.defRatings[team][grp];
    if (!x || x.ppgRank == null) return null;
    var pct = x.ratio == null ? null : Math.round((x.ratio - 1) * 100);
    return { ppgRank: x.ppgRank, ppgOf: x.ppgOf, tier: muTier(x.ppgRank, x.ppgOf), perGame: x.perGame, games: x.games,
      usual: x.usual, pct: pct };
  }
  // Which weeks the numbers cover: "Wks 1–5", or "2025 season" in Week 1.
  function muBasis(d) { return d ? (d.priorSeason ? d.ratingYear + " season" : d.basis) : ""; }
  // Kept for callers that pass a window (the Players picker): there is one window now.
  function matchupFor(pid) {
    var pl = DATA.playerById(pid); if (!pl) return null;
    var team = U.safeStr(pl.team).toUpperCase(), grp = FO.posGroup(pl.position);
    var d = muData();
    if (!d) return null;
    var m = d.matchups[team]; if (!m) return null;
    var hz = [], seen = {};
    (d.horizon[team] || []).forEach(function (h) { seen[h.wk] = h; });
    var wks = d.horizonWeeks.length ? d.horizonWeeks : Object.keys(seen).map(Number);
    wks.slice(0, 3).forEach(function (w) {
      var h = seen[w];
      hz.push(h ? { wk: w, opp: h.opp, isHome: h.isHome, rating: muRating(d, h.opp, grp) } : { wk: w, bye: true });
    });
    return { team: team, opp: m.opp, isHome: m.isHome, kickoff: m.kickoff, spread: m.spread, grp: grp, idp: !!MU_IDP[grp],
      rating: muRating(d, m.opp, grp), basis: muBasis(d), priorSeason: d.priorSeason, ratingYear: d.ratingYear,
      avg: d.playerWindow[String(pid)] || null, horizon: hz, weather: d.weather[team] || null };
  }
  // The short chip: "#30 vs QBs" — the opponent's rank (the line already names him:
  // "@ GBP · Sun 8:20p · #30 vs QBs"); IDP "#3 vs DL" = that offense. Green or red by
  // the tier; the rank number says the same thing in text. Week 1: "(2025)".
  function chipText(mu) {
    if (!mu || !mu.rating) return "";
    return "#" + mu.rating.ppgRank + " vs " + (MU_PLURAL[mu.grp] || mu.grp) + (mu.priorSeason ? " (" + mu.ratingYear + ")" : "");
  }
  function chipSay(mu) {
    if (!mu || !mu.rating) return "";
    var r = mu.rating;
    return mu.opp + (mu.idp ? "'s offense" : "") + " is " + ordinal(r.ppgRank) + " of " + r.ppgOf + " in MFL points allowed per game to " +
      (MU_WORD[mu.grp] || mu.grp) + ", " + (r.perGame == null ? "" : r.perGame.toFixed(1) + ", ") + mu.basis +
      (r.tier === "good" ? ", among the 10 most" : (r.tier === "tough" ? ", among the 10 fewest" : ""));
  }
  function chipHtml(mu) {
    var t = chipText(mu); if (!t) return "";
    return '<span class="ups-m-mu-chip' + (mu.rating.tier ? " " + mu.rating.tier : "") + '">' + U.escapeHtml(t) + '</span>';
  }
  // "Forecast at kickoff: 54°F · wind 12 mph · P.Cloudy", "Indoors", or a neutral site
  // (London, Munich, …), where the home team's city would be the wrong forecast.
  function wxText(w, kickoff) {
    if (!w) return "";
    if (w.neutral) return "Neutral site: no forecast here";
    if (w.dome) return "Indoors";
    var bits = [];
    if (w.tempF != null) bits.push(w.tempF + "°F");
    if (w.windMph != null) bits.push("wind " + w.windMph + " mph");
    if (w.summary) bits.push(w.summary);
    if (w.precip && w.precip >= 0.05) bits.push(w.precip + '" precip');
    if (!bits.length) return "";
    return (kickoff && Date.now() / 1000 >= kickoff ? "At kickoff: " : "Forecast at kickoff: ") + bits.join(" · ");
  }
  // MFL's spread: negative = favored.
  function lineText(s) {
    if (s == null || s === 0 || !isFinite(s)) return "";
    var n = Math.abs(s);
    return (s < 0 ? "Favored by " : "Underdog by ") + (Math.round(n * 10) / 10);
  }
  function fmtAvg(v) { var S = window.UPS_MOBILE_SEASON_SCORING; return v == null ? "—" : S ? S.fmt1(v) : String(v); }   // shared half-up

  // ── Injury status (Keith 2026-10-13: "I need to see a player's injury status"; rules
  // 2026-10-14) ──
  // The app's ONE status loader (player_sheet.js UPS_MOBILE_PLAYER_STATUS) and the ONE
  // resolver (site/shared/injury_status.js), the same as the player sheet and desktop Game
  // Day: one plain chip (Q, D, OUT, IR, PUP, SUSP), MFL's designation first, the official
  // NFL report's when MFL has none. When the two disagree, Details opens with the red
  // "Injury sources disagree" note stating each (information only; Keith 2026-10-15).
  // No chip never means "healthy": Details says what each source has.
  var injWait = false;
  function PSx() { return window.UPS_MOBILE_PLAYER_STATUS || null; }
  function injSig() {
    var PS = PSx(); if (!PS) return "";
    return PS.state() + ":" + (PS._st ? PS._st.at : "");
  }
  function loadInjuries() {
    var PS = PSx();
    if (!PS || injWait || !M.state.ctx.year) return;
    var before = injSig();
    injWait = true;
    PS.load(M.state.ctx.year).then(function () {
      injWait = false;
      if (injSig() !== before) renderRoute();
    }, function () { injWait = false; });
  }
  // → { chips, warning, lines, disagree, label } for this lineup's week.
  function injInfo(pid, team) {
    var PS = PSx();
    return PS && PS.resolve ? PS.resolve(pid, team, parseInt(M.state.lineupWeek, 10) || null) : { chips: [], warning: null, lines: [], disagree: false, label: "" };
  }
  // slotTag: the row's fantasy-slot tag ("IR" for his IR slot). Keith 2026-10-15: never two tags
  // for the same designation, so his IR chip isn't repeated beside it (the sheet still has it).
  function injChipsHtml(pid, team, slotTag) {
    var PS = PSx(); if (!PS || !PS.resolvedChipsHtml) return "";
    var res = injInfo(pid, team);
    if (slotTag === "IR" && res.chips.length && res.chips[0].t === "IR") return "";
    return PS.resolvedChipsHtml(res, "lu");
  }
  // "  ·  Q" for a dropdown choice (plain text).
  function injOptText(pid, team) {
    var IS = window.UPSInjuryStatus;
    return IS ? IS.optText(injInfo(pid, team)) : "";
  }
  // A line only when the injury status is unavailable or loading ("" when all is well).
  function injNoteText() {
    var PS = PSx();
    return PS && PS.noteText ? PS.noteText(M.state.lineupWeek) : "";
  }
  // The one explanation, under About.
  function injAbout() {
    var PS = PSx();
    return PS && PS.aboutText ? PS.aboutText() : "";
  }

  // Compact, tappable matchup line (with a visible "Details" button) + the detail card.
  function slotMatchupHtml(pid) {
    var mu = matchupFor(pid); if (!mu) return "";
    var loc = (mu.isHome ? "vs " : "@ ") + mu.opp, when = fmtKick(mu.kickoff);
    // Several cards can be open at once, so opening one never moves the line you tapped.
    var open = !!(M.state.lineupMuOpen && M.state.lineupMuOpen[pid]);
    var did = "ups-m-mu-d-" + String(pid).replace(/[^\w-]/g, "");
    var say = (mu.isHome ? "Home against " : "At ") + mu.opp + (when ? ", " + when : "") + (mu.rating ? ". " + chipSay(mu) : "") + ".";
    var compact = '<button type="button" class="ups-m-slot-mu" data-mu-pid="' + U.escapeHtml(pid) + '" aria-expanded="' + (open ? "true" : "false") + '"' +
      (open ? ' aria-controls="' + did + '"' : "") + ' aria-label="' + U.escapeHtml(say + (open ? " Hide details." : " Show details.")) + '">' +
      '<span class="ups-m-mu-where">' + U.escapeHtml(loc) + (when ? " · " + U.escapeHtml(when) : "") + '</span>' +
      (mu.rating ? '<span class="ups-m-mu-sep" aria-hidden="true">·</span>' + chipHtml(mu) : "") +
      '<span class="ups-m-mu-more' + (open ? " on" : "") + '" aria-hidden="true">' + (open ? "Hide ▴" : "Details ▾") + '</span></button>';
    if (!open) return compact;
    var rows = [];
    // What MFL and the official NFL report each say about him, always, as on the player sheet:
    // the red "Injury sources disagree" note first when they disagree, then the other lines.
    var pl = DATA.playerById(pid), inj = injInfo(pid, pl && pl.team), PS = PSx();
    if (inj.warning && PS && PS.warningHtml) rows.push(PS.warningHtml(inj, "ups-m-inj-warn ups-m-mu-injwarn"));
    inj.lines.forEach(function (l) { rows.push('<div class="r ups-m-mu-inj">' + U.escapeHtml(l) + '</div>'); });
    var line = lineText(mu.spread);
    if (line) rows.push('<div class="r">' + U.escapeHtml(line) + '</div>');
    var wx = wxText(mu.weather, mu.kickoff);
    if (wx) rows.push('<div class="r ups-m-mu-wx">' + U.escapeHtml(wx) + '</div>');
    var r = mu.rating;
    if (r) {
      rows.push('<div class="r">' + U.escapeHtml(mu.opp + (mu.idp ? "’s offense" : "") + " allows " + (MU_PLURAL[mu.grp] || mu.grp)) + ' <b>' +
        U.escapeHtml(fmtAvg(r.perGame)) + '</b> a game: <span class="ups-m-mu-rk' + (r.tier ? " " + r.tier : "") + '">#' + r.ppgRank + ' of ' + r.ppgOf + '</span> · ' +
        U.escapeHtml(mu.basis) + '</div>');
      // Keith 2026-10-13: keep both — the rank (points allowed) and "vs usual" (what
      // those same players usually score; the Pts Agst board's order). Uncolored, so
      // green/red only ever comes from the rank.
      if (r.usual != null && r.pct != null) {
        rows.push('<div class="r">Those ' + U.escapeHtml(MU_PLURAL[mu.grp] || mu.grp) + ' usually score ' + U.escapeHtml(fmtAvg(r.usual)) +
          ' a game: ' + U.escapeHtml(signedPct(r.pct)) + ' vs usual</div>');
      }
    } else if (muData()) {
      rows.push('<div class="r">' + U.escapeHtml(mu.opp + " hasn’t played a final game" + (mu.basis ? " in " + mu.basis : " yet") + ".") + '</div>');
    }
    if (mu.avg && mu.avg.games) {
      rows.push('<div class="r">His avg <b>' + U.escapeHtml(fmtAvg(mu.avg.avg)) + '</b> pts a game (' + U.escapeHtml(mu.basis) + ', ' +
        mu.avg.games + (mu.avg.games === 1 ? " game" : " games") + ')</div>');
    }
    if (mu.horizon.length) {
      rows.push('<div class="r">Next: ' + mu.horizon.map(function (h) {
        if (h.bye) return '<span class="ups-m-hz">Wk ' + h.wk + ' bye</span>';
        var t = h.rating ? h.rating.tier : "";
        return '<span class="ups-m-hz">Wk ' + h.wk + " " + (h.isHome ? "" : "@") + U.escapeHtml(h.opp) +
          (h.rating ? ' <span class="ups-m-mu-rk' + (t ? " " + t : "") + '">#' + h.rating.ppgRank + '</span>' : "") + '</span>';
      }).join('<span aria-hidden="true"> · </span>') + '</div>');
    }
    return compact + '<div class="ups-m-mu-detail" id="' + did + '">' + rows.join("") + '</div>';
  }
  // The notes for the whole screen: what the rank is, which games, when MFL was read,
  // and the injury report's week. On a failure, the reason and a way to try again.
  function matchupNoteHtml() {
    var c = muCtx(); if (!c.week) return "";
    var e = muEntry(), d = e && e.d;
    var inj = injNoteText(), injHtml = inj ? '<div class="ups-m-mu-note inj">' + U.escapeHtml(inj) + '</div>' : "";
    if (!d) {
      if (e && e.err) {
        return '<div class="ups-m-mu-note warn" role="status">Matchup numbers couldn’t be read' + (e.err === "mfl" ? " from MFL" : "") +
          ' right now. <button type="button" class="ups-m-mu-retry" id="ups-m-mu-retry">Try again</button></div>' + injHtml;
      }
      return '<div class="ups-m-mu-note" role="status">Loading matchups…</div>' + injHtml;
    }
    var lead;
    if (d.priorSeason) lead = "No " + c.year + " games yet, so the ranks are from the " + d.ratingYear + " season.";
    else if (!d.weeksUsed.length) lead = "No final games yet, so there are no ranks.";
    else lead = "Rank = MFL points allowed per game to the position, " + d.basis + " (#1 = most). Green: top 10 · red: bottom 10.";
    var at = fmtClock(d.readAt);
    var read = e.err ? "Couldn’t refresh; showing MFL read " + at + "." : (at ? "MFL read " + at + "." : "");
    return '<div class="ups-m-mu-note' + (d.priorSeason || e.err ? " warn" : "") + '">' + U.escapeHtml(lead + (read ? " " + read : "")) +
      " Games already played, not a forecast. " +
      '<details class="ups-m-st-more" id="ups-m-mu-about"' + (M.state.lineupMuNoteOpen ? " open" : "") + '><summary>About</summary><div>' +
      "“@ GBP · #30 vs QBs” = Green Bay is 30th of 32 in MFL points allowed per game to quarterbacks (#1 = the most). " +
      "Only final games count, and a player counts for the team he played for that day. " +
      MU_ABOUT_EVIDENCE +
      '</div><div class="ups-m-mu-about-spread">' + MU_ABOUT_SPREAD + '</div>' +
      (injAbout() ? '<div class="ups-m-mu-about-inj">' + U.escapeHtml(injAbout()) + '</div>' : "") + '</details></div>' + injHtml;
  }
  // Where the spread comes from (Keith's wording, 2026-10-14; #1284 / #1262).
  var MU_ABOUT_SPREAD = "Spread is the current Vegas line from nflverse, the same source used by Stats → Vegas. If no line is available, the spread is left blank.";
  // The measured size of green vs red (2019–2025 games, leak-free; review #1249 L2b).
  var MU_ABOUT_EVIDENCE = "On 2019–2025 games, a player facing one of the 10 teams allowing the most to his position scored about 1 point more than facing one of the 10 allowing the least (QB about 2).";

  function nameFor(player) {
    var raw = U.safeStr(player && player.name);
    if (!raw) return "";
    if (raw.indexOf(",") >= 0) {
      var parts = raw.split(",");
      var last = (parts[0] || "").trim();
      var rest = (parts[1] || "").trim();
      return rest ? rest + " " + last : last;
    }
    return raw;
  }

  // Per-player kickoff times for M.state.lineupWeek, mirroring Game Day's
  // identical fetch -- the same LS.parseKickoffs() the Live Scoring tab
  // already trusts, so a team's kickoff can never read differently on the
  // two surfaces. Fetches once per resolved week; every row reads unlocked
  // until it lands (buildRows() re-runs on the next render either way).
  function loadKickoffs() {
    var wk = M.state.lineupWeek;
    if (!wk || M.state.lineupKickoffsFor === wk) return;
    M.state.lineupKickoffsFor = wk;
    M.state.lineupKickoffs = null;   // another week's times would read everyone as locked
    M.state.lineupKickoffsAt = 0;
    fetch(API.mflExportUrl("nflSchedule", { W: wk }), { mode: "cors", credentials: "omit" })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (M.state.lineupKickoffsFor !== wk) return; M.state.lineupKickoffs = (LS && LS.parseKickoffs(j, wk)) || {}; M.state.lineupKickoffsAt = Date.now(); renderRoute(); })
      .catch(function () { /* leave undefined -- rows stay unlocked, not wrongly locked */ });
    loadByes();
  }
  // Teams on a BYE in the lineup week, from MFL's own nflByeWeeks — the list
  // MFL's "League rules forbid starting players on a Bye week" check uses
  // (Keith 2026-10-06: Nick Bolton, KCC, Week 5, rejected with no cue on
  // screen). League-agnostic export: the worker proxy sends it to api.*
  // without L=. Unread = {} = no BYE tags, never "nobody is on bye".
  function loadByes() {
    var wk = M.state.lineupWeek;
    if (!wk || M.state.lineupByesFor === wk || !(LS && LS.parseByeTeams)) return;
    M.state.lineupByesFor = wk;
    fetch(API.mflExportUrl("nflByeWeeks", { W: wk }), { mode: "cors", credentials: "omit" })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (M.state.lineupByesFor !== wk) return; M.state.lineupByes = LS.parseByeTeams(j, wk); renderRoute(); })
      .catch(function () { /* no BYE tags rather than a wrong one */ });
  }
  // The bye week number for this team (0 = plays this week / unknown).
  function byeWeekFor(team) {
    var b = M.state.lineupByes && M.state.lineupByes[U.safeStr(team).toUpperCase()];
    return b || 0;
  }
  // Locked = his NFL team's kickoff for this week has passed. See Game Day's
  // isKickedOff() for the full rationale (canon §B4, added 2026-08-15; Keith
  // caught it live 2026-09-19 with a played-out Greg Rousseau still freely
  // swappable). A bye-week player (no kickoff entry this week) is never
  // locked by this rule -- he never "begins".
  // On the server's clock. The phone's own is used only while the server hasn't said the time (then Optimal waits, and Submit is checked there).
  function isKickedOff(team) {
    var ko = M.state.lineupKickoffs && M.state.lineupKickoffs[U.safeStr(team).toUpperCase()], now = lockClock.now();
    return !!(ko && (now == null ? Date.now() / 1000 : now) >= ko);
  }
  // He has a game this week whose kickoff isn't known. False while the week's schedule is still loading.
  function timeUnknown(team) {
    var ko = M.state.lineupKickoffs;
    return !!(FLEX && ko && Object.keys(ko).length && FLEX.lockState(team, ko, M.state.lineupByes, lockClock.now()) === "unknown");
  }
  function buildRows() {
    var fid = M.state.viewerFranchiseId;
    if (!fid) return [];
    var roster = DATA.getRosterFor(fid);
    return roster.map(function (r) {
      var player = DATA.playerById(r.id);
      var pos = U.safeStr(player && player.position).toUpperCase();
      var team = U.safeStr(player && player.team);
      var name = nameFor(player) || ("Player " + r.id);
      var cy = parseInt(r.contractYear, 10);
      var row = {
        id: r.id, name: name, pos: pos, team: team, salary: r.salary,
        group: FO.posGroup(pos),
        isTaxi: /taxi/i.test(r.status || ""),
        isIr: /ir|injured/i.test(r.status || ""),
        isExpired: cy === 0
      };
      row.bye = byeWeekFor(team);
      row.eligible = FO.lineupEligibleRow(row);
      row.locked = isKickedOff(team);
      row.timeUnknown = timeUnknown(team);
      return row;
    });
  }

  function rowsById(rows) {
    var m = {};
    rows.forEach(function (r) { m[r.id] = r; });
    return m;
  }

  // Draft = { slotId: pid }. Persisted on M.state so switching sub-tabs
  // doesn't lose work.
  //
  // Seed from the lineup MFL ACTUALLY holds — never from Optimal. This used
  // to auto-fill Optimal (by projection, falling back to salary) on every
  // first render: an owner who deliberately benched a starter (bad matchup,
  // injury hunch) came back to this tab showing Optimal with no indication
  // it wasn't their real lineup, and hitting Submit silently overwrote their
  // real choice. Same bug class Game Day was fixed for (2026-08-03); found on
  // this sibling surface by the regression audit run right after. The
  // explicit "⚡ Optimal" button (bind(), below) is still exactly how you get
  // the auto-filled lineup — it's just never the unannounced default again.
  //
  // `known` is a promise (mirrors the worker's /api/lineup contract): only a
  // known:true response may seed anything. An unreadable read leaves the
  // screen on an explicit loading/error placeholder (see render()) rather
  // than falling back to Optimal or silently starting empty — either would
  // let an owner submit over a real lineup we simply failed to read back.
  function loadSubmittedLineup(rows) {
    if (M.state.lineupRead) return;     // once per lineup week (resetLineupRead when the week moves)
    M.state.lineupRead = "loading";
    var url = API.workerUrl("/api/lineup");
    var wk = String(M.state.lineupWeek || "").replace(/\D/g, "");
    // Which week this read (and the draft seeded from it) belongs to; -1 = read with no
    // week (the worker's own), re-read once a week resolves. A read still in flight when
    // the week moves is dropped (lineupGen).
    var gen = M.state.lineupGen || 0;
    M.state.lineupReadWeek = parseInt(wk, 10) || -1;
    var qs = [];
    if (wk) qs.push("W=" + encodeURIComponent(wk));
    var uid = API.getStoredMflUserId && API.getStoredMflUserId();
    if (uid) qs.push("MFL_USER_ID=" + encodeURIComponent(uid));
    if (qs.length) url += "?" + qs.join("&");
    fetch(url, { mode: "cors", credentials: "omit" })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if ((M.state.lineupGen || 0) !== gen) return;
        if (j && j.known === true && Object.prototype.toString.call(j.starters) === "[object Array]" && j.starters.length) {
          M.state.lineupSlots = FO.slotsFromStarters(rows, j.starters);
          M.state.lineupBaseSig = draftSig(M.state.lineupSlots);
          M.state.lineupSeed = "submitted";
          M.state.lineupRead = "ok";
        } else if (j && j.state === "no_record") {
          // As of 2026-08-10 this means MFL ITSELF reports no lineup submitted
          // for this week (its playerRosterStatus export came back all-R), not
          // merely "we have no record of one". Behaviour is unchanged and
          // deliberately so: start blank and offer Optimal as an explicit
          // choice rather than silently applying it.
          M.state.lineupRead = "norecord";
        } else {
          M.state.lineupRead = "unknown";
          M.state.lineupReadErr = (j && j.error) || "Couldn't read your saved lineup.";
        }
        renderRoute();
      })
      .catch(function (e) {
        if ((M.state.lineupGen || 0) !== gen) return;
        M.state.lineupRead = "unknown";
        M.state.lineupReadErr = String((e && e.message) || e);
        renderRoute();
      });
  }

  function renderLineupReadPlaceholder() {
    if (M.state.lineupRead === "loading" || !M.state.lineupRead) {
      return '<div class="ups-m-stub">Loading your current lineup from MFL…</div>';
    }
    return '<div class="ups-m-lineup-msg err">Couldn’t read your current lineup from MFL, so nothing is shown here — ' +
      'filling in the optimal lineup could overwrite starters you set on purpose. ' +
      U.escapeHtml(M.state.lineupReadErr || "") + '</div>' +
      '<div class="ups-m-lineup-tools"><button type="button" class="ups-m-lineup-tool" id="ups-m-lineup-retry">Try again</button></div>';
  }

  function subTabs(active) {
    function tab(href, label, key) {
      return '<a class="ups-m-subtab' + (key === active ? ' active' : '') +
             '" href="#myteam/' + href + '">' + label + '</a>';
    }
    return '<div class="ups-m-subtabs">' +
      tab("roster", "Roster", "roster") +
      tab("lineup", "Lineup", "lineup") +
      tab("taxi", "Taxi", "taxi") +
      tab("ir", "IR", "ir") +
      tab("contracts", "Contracts", "contracts") +
      '</div>';
  }

  function renderMessage() {
    var msg = M.state.lineupMessage;
    if (!msg) return "";
    return '<div class="ups-m-lineup-msg ' + U.escapeHtml(msg.kind || "info") + '">' +
      U.escapeHtml(msg.text || "") + '</div>';
  }

  function renderHeader(v, projTotal) {
    var fillClass = v.ok ? "ok" : (v.filled > TOTAL ? "over" : "under");
    var pct = Math.min(100, Math.round((v.filled / TOTAL) * 100));
    var summary = v.ok
      ? '<strong>' + TOTAL + ' / ' + TOTAL + '</strong> starters · ready to submit'
      : '<strong>' + v.filled + ' / ' + TOTAL + '</strong> starters set';
    var offCls = v.bySide.O === FO.OFFENSE_STARTERS ? "ok" : "under";
    var defCls = v.bySide.D === FO.DEFENSE_STARTERS ? "ok" : "under";
    var projChip = (projTotal != null)
      ? '<span class="ups-m-lineup-chip proj" title="Projected points (MFL, current week)">' + fmtProj(projTotal) + ' Proj Pts</span>'
      : '';
    var chips = projChip +
      '<span class="ups-m-lineup-chip ' + offCls + '">Off ' + v.bySide.O + '/' + FO.OFFENSE_STARTERS + '</span>' +
      '<span class="ups-m-lineup-chip ' + defCls + '">Def ' + v.bySide.D + '/' + FO.DEFENSE_STARTERS + '</span>';
    var errorList = "";
    if (v.errors.length) {
      errorList = '<ul class="ups-m-lineup-errors">' +
        v.errors.map(function (e) { return '<li>' + U.escapeHtml(e) + '</li>'; }).join("") +
        '</ul>';
    }
    return '' +
      '<div class="ups-m-lineup-status-card">' +
        '<div class="ups-m-lineup-status-line">' + summary +
          '<span class="ups-m-lineup-chips">' + chips + '</span>' +
        '</div>' +
        '<div class="ups-m-lineup-bar"><div class="ups-m-lineup-bar-fill ' + fillClass + '" style="width:' + pct + '%"></div></div>' +
        errorList +
        '<div class="ups-m-lineup-tools">' +
          '<button type="button" class="ups-m-lineup-tool" id="ups-m-lu-autofill" title="Fills your best lineup by MFL’s projections. Players whose games have started stay where they are.">⚡ Optimal</button>' +
          '<button type="button" class="ups-m-lineup-tool" id="ups-m-lu-clear">Clear all</button>' +
        '</div>' +
        matchupNoteHtml() +
      '</div>';
  }

  // Build the option text for a candidate inside a dropdown. Salary is
  // irrelevant for a starting lineup — show the projection + positional
  // projection rank instead (Keith 2026-06-21).
  function optText(r) {
    // Player · Team · proj · POS#rank — the rank already carries the position,
    // so the standalone position token is dropped (Keith 2026-06-21).
    var line = r.name + (r.team ? "  ·  " + r.team : "") + (r.bye ? "  ·  BYE" : "") + injOptText(r.id, r.team);
    var p = projFor(r.id);
    if (p != null) {
      line += "  ·  " + fmtProj(p) + " pts";
      var rk = posRankFor(r.id);
      if (rk) line += "  ·  " + rk.group + " #" + rk.rank;
    }
    return line;
  }

  // One slot = a label tag + a <select> of eligible, not-yet-used players.
  function renderSlot(slot, rows, draft, used) {
    // A starter sitting in a Flex / SuperFlex slot can still be picked for his own position's slot (he moves).
    function inFlexSlot(pid) { return SLOTS.some(function (s) { return s.flex && s.id !== slot.id && draft[s.id] === pid; }); }
    var current = draft[slot.id] || "";
    var currentRow = current ? rows.filter(function (r) { return r.id === current; })[0] : null;
    // Locked (his game has started): stays visible and selected, but the slot
    // itself goes read-only -- canon §B4. He's also excluded below from every
    // OTHER slot's candidates, so he can't be swapped in elsewhere either.
    var isLocked = !!(currentRow && currentRow.locked);
    var isBye = !!(currentRow && currentRow.bye);
    // Candidates: eligible, group accepted, and either unused elsewhere or
    // the player already in THIS slot (so the select can show them). A saved
    // starter on a bye stays visible in HIS slot, flagged, and nowhere else.
    var cands = rows.filter(function (r) {
      if (!(r.eligible || (r.bye && r.id === current))) return false;
      if (!(FLEX ? FLEX.pickAccepts(slot, r.group) : FO.slotAccepts(slot, r.group))) return false;
      if (r.locked && r.id !== current) return false;
      return !used[r.id] || r.id === current || inFlexSlot(r.id);
    });
    // Highest projected first (players with no projection sort last), tie → salary.
    cands.sort(function (a, b) {
      var va = projFor(a.id), vb = projFor(b.id);
      va = va == null ? -1 : va; vb = vb == null ? -1 : vb;
      if (vb !== va) return vb - va;
      return (b.salary || 0) - (a.salary || 0);
    });

    var filled = !!current;
    var opts = '<option value="">— Empty —</option>';
    cands.forEach(function (r) {
      opts += '<option value="' + U.escapeHtml(r.id) + '"' +
        (r.id === current ? " selected" : "") + '>' +
        U.escapeHtml(optText(r)) + '</option>';
    });

    var labelCls = slot.flex ? "pos flex" : "pos";
    var note = slot.note ? '<span class="elig">' + U.escapeHtml(slot.note) + '</span>' : "";
    var injRow = "";
    if (currentRow) { var ic = injChipsHtml(currentRow.id, currentRow.team); if (ic) injRow = '<div class="ups-m-slot-lock-row ups-m-slot-inj">' + ic + '</div>'; }
    var selCls = "ups-m-slot-sel" + (filled ? "" : " empty");
    var emptyHint = cands.length ? "" : ' data-none="1"';
    var cur = current ? projFor(current) : null;
    var projCell = '<div class="ups-m-slot-proj' + (cur != null ? "" : " none") + '" title="Projected points">' + U.escapeHtml(fmtProj(cur)) + '</div>';
    var lockAttr = isLocked
      ? ' disabled title="Locked — his game has started; league rule says he can’t be swapped once kickoff passes."'
      : "";
    var lockBadge = isLocked
      ? '<div class="ups-m-slot-lock-row"><span class="ups-m-lock-badge">🔒 Locked — kickoff passed</span></div>'
      : (isBye ? '<div class="ups-m-slot-lock-row"><span class="ups-m-bye-badge">BYE · Week ' + U.escapeHtml(String(currentRow.bye)) +
          ' — bench him; MFL won’t accept a bye-week starter</span></div>' : "");

    return '<div class="ups-m-slot' + (filled ? " filled" : "") + (isLocked ? " locked" : "") + (isBye ? " bye" : "") + '" data-slot="' + slot.id + '"' + emptyHint + '>' +
      '<div class="ups-m-slot-tag">' +
        '<span class="' + labelCls + '">' + U.escapeHtml(slot.label) + '</span>' + note +
      '</div>' +
      '<select class="' + selCls + '" data-slot="' + U.escapeHtml(slot.id) + '"' + lockAttr + '>' + opts + '</select>' +
      projCell +
    '</div>' + lockBadge + injRow + (current ? slotMatchupHtml(current) : "");
  }

  function renderSection(side, title, count, rows, draft, used) {
    var html = '<div class="ups-m-lineup-section-head"><span>' + title + '</span><span class="n">' + count + '</span></div>';
    SLOTS.filter(function (s) { return s.side === side; }).forEach(function (s) {
      html += renderSlot(s, rows, draft, used);
    });
    return html;
  }

  function renderFooter(v, submitting) {
    var label, ready = false, disabled = false, choice = M.state.lineupWeekChoice;
    if (submitting) { label = "Submitting…"; disabled = true; }
    // The week moved under unsaved changes: nothing is sent until the owner picks one
    // (the worker writes to ITS week, so this draft would land on the new one).
    else if (choice) { label = "Choose above first (Week " + choice.to + ")"; disabled = true; }
    else if (v.problems > 0) { label = "Fix lineup errors"; disabled = true; }
    else if (v.complete) { label = "Submit Lineup to MFL"; ready = true; }
    else if (v.filled > 0) { label = "Save Lineup (" + v.filled + "/" + TOTAL + ")"; }
    else { label = "Pick your starters"; disabled = true; }
    return '<div class="ups-m-lineup-footer">' +
      '<button class="ups-m-lineup-submit' + (ready ? " ready" : "") +
              (submitting ? " busy" : "") + '" id="ups-m-lineup-submit"' +
              (disabled ? " disabled" : "") + '>' +
        U.escapeHtml(label) +
      '</button>' +
    '</div>';
  }

  function bind(mount, rows) {
    var draft = M.state.lineupSlots;
    var selects = mount.querySelectorAll(".ups-m-slot-sel");
    for (var i = 0; i < selects.length; i++) {
      selects[i].addEventListener("change", function (e) {
        var slotId = e.target.getAttribute("data-slot");
        var pid = e.target.value;
        if (pid) { SLOTS.forEach(function (s) { if (s.id !== slotId && s.flex && draft[s.id] === pid) delete draft[s.id]; }); draft[slotId] = pid; } else delete draft[slotId];
        M.state.lineupSeed = "user";
        renderRoute();
      });
    }
    var af = document.getElementById("ups-m-lu-autofill");
    if (af) af.addEventListener("click", function () {
      if (!M.state.lineupWeek || !M.state.lineupWeekFromWorker || locksFresh()) return suggest(optimalDraft(draft));
      if (M.state.lineupChecking) return;
      M.state.lineupChecking = true;
      M.state.lineupMessage = { kind: "info", text: "Checking game times…" };
      renderRoute();
      refreshLocks().then(function (why) {
        M.state.lineupChecking = false;
        if (onLineup()) suggest(why ? { why: why, asked: true } : optimalDraft(M.state.lineupSlots || {}));   // the draft as it is now
        else M.state.lineupMessage = null;
      });
    });
    function suggest(best) {
      if (best.why) {   // the lineup on screen stays exactly as it is; a read that failed is asked for again
        M.state.lineupMessage = { kind: "info", text: best.why };
        if (!best.asked) retryOptimalReads();
        renderRoute();
        return;
      }
      M.state.lineupSlots = best.draft;
      M.state.lineupSeed = "proj";
      M.state.lineupMessage = null;
      renderRoute();
    }
    var clr = document.getElementById("ups-m-lu-clear");
    // Clear keeps only the LOCKED slots -- wiping one out from under an
    // already-kicked-off player would leave his slot empty with no legal way
    // to refill it (canon §B4).
    if (clr) clr.addEventListener("click", function () {
      M.state.lineupSlots = FO.lockedDraftEntries(draft, rowsById(buildRows()));   // who is locked now, not when the screen was drawn
      M.state.lineupSeed = "user";
      M.state.lineupMessage = null;
      renderRoute();
    });
    var submit = document.getElementById("ups-m-lineup-submit");
    if (submit) submit.addEventListener("click", function () { handleSubmit(); });
    var wkLoad = document.getElementById("ups-m-lu-wk-load");
    if (wkLoad) wkLoad.addEventListener("click", function () { resetLineupRead(); renderRoute(); });
    var wkKeep = document.getElementById("ups-m-lu-wk-keep");
    if (wkKeep) wkKeep.addEventListener("click", function () {
      var carry = M.state.lineupSlots;
      resetLineupRead();
      M.state.lineupCarry = carry;   // put on top of the new week's lineup once it's read
      renderRoute();
    });
    var benchT = document.getElementById("ups-m-bench-toggle");
    if (benchT) benchT.addEventListener("click", function () { M.state.lineupShowBench = !M.state.lineupShowBench; renderRoute(); });
    var muRetry = document.getElementById("ups-m-mu-retry");
    if (muRetry) muRetry.addEventListener("click", function () {
      var c = muCtx(), k = muKeyOf(c);
      if (M.state.lineupMuCache && M.state.lineupMuCache[k] && M.state.lineupMuCache[k].err) delete M.state.lineupMuCache[k];
      renderRoute();
    });
    var muLines = mount.querySelectorAll(".ups-m-slot-mu[data-mu-pid]");
    for (var mi = 0; mi < muLines.length; mi++) {
      muLines[mi].addEventListener("click", (function (el) {
        return function () {
          var p = el.getAttribute("data-mu-pid");
          var open = M.state.lineupMuOpen || (M.state.lineupMuOpen = {});
          if (open[p]) delete open[p]; else open[p] = 1;
          M.state.lineupMuFocus = p;   // the re-render replaces the button: put focus back on it
          renderRoute();
        };
      })(muLines[mi]));
    }
    var about = document.getElementById("ups-m-mu-about");
    if (about) about.addEventListener("toggle", function () { M.state.lineupMuNoteOpen = about.open; });
    if (M.state.lineupMuFocus) {
      var back = mount.querySelector('.ups-m-slot-mu[data-mu-pid="' + String(M.state.lineupMuFocus).replace(/[^\w-]/g, "") + '"]');
      M.state.lineupMuFocus = null;
      if (back) { try { back.focus({ preventScroll: true }); } catch (e) { back.focus(); } }
    }
  }

  function handleSubmit() {
    if (M.state.lineupSubmitting) return;
    var fid = M.state.viewerFranchiseId;
    if (!fid) return;
    // Flex / SuperFlex are assigned behind the scenes at submit; the screen is left as the owner set it.
    var draft = arrangeDraft(M.state.lineupSlots || {}, buildRows()) || {};
    // Flat list of chosen player IDs, in slot order, de-duped defensively.
    var seen = {}, starters = [];
    SLOTS.forEach(function (s) {
      var pid = draft[s.id];
      if (pid && !seen[pid]) { seen[pid] = 1; starters.push(pid); }
    });
    if (!starters.length) return;  // nothing to save; button is gated on problems===0
    M.state.lineupSubmitting = true;
    M.state.lineupMessage = { kind: "info", text: "Submitting lineup to MFL…" };
    renderRoute();
    // Forward the viewer's MFL_USER_ID — /api/submit-lineup REQUIRES it to
    // authenticate the write to MFL and verifies it matches this franchise
    // (worker returns 401/403 otherwise). Cross-origin from github.io we
    // can't send the MFL cookie, so it goes as a query param — same pattern
    // as the roster-workbench actions + trade builder.
    var luUrl = API.workerUrl("/api/submit-lineup");
    var luStored = API.getStoredMflUserId && API.getStoredMflUserId();
    if (luStored) luUrl += "?MFL_USER_ID=" + encodeURIComponent(luStored);
    // week: without it the worker's ups_lineup_submissions row is stamped
    // week="" (its ONLY default when the field is simply absent — see
    // worker/src/index.js /api/submit-lineup), while GET /api/lineup matches
    // on an EXACT week. This view was omitting it entirely, so a lineup
    // submitted here could never be read back by week-scoped GETs (from either
    // surface) — the read-back fix above would have looked for
    // week=<M.state.lineupWeek> and found nothing, even for a lineup this exact
    // screen just submitted.
    //
    // CORRECTION 2026-08-10: this comment used to assert "Game Day always sends
    // its own resolved week". That was FALSE. site/gameday/gameday.html
    // computed `wk` in submitLineup() and then never put it in the POST body,
    // so its rows were stranded at week="" too — a live dump of the whole
    // ledger held one row, week length 0. Game Day now sends it; both surfaces
    // do, and both resolve "current week" from the same source -- which as of
    // 2026-09-10 is liveScoring.week, NOT projectedScores.week, because MFL
    // rolls the projection week forward at the first kickoff of a week and
    // both surfaces were posting week=2 into a Week 1 that was still open.
    // The worker overrides the week from liveScoring too (PR #1051), so the
    // body value below is now a corroborating hint rather than the authority.
    // (The ledger is now only the FALLBACK
    // for GET /api/lineup anyway — MFL's playerRosterStatus export is the
    // primary source — but a mis-stamped row is still a row nobody can read.)
    var luWeek = String(M.state.lineupWeek || "").replace(/\D/g, "");
    var outcome = null;   // the big pop-up, shown after the repaint below
    fetch(luUrl, {
      method: "POST",
      mode: "cors",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ franchiseId: fid, week: luWeek, starters: starters })
    }).then(function (r) {
      return r.json().then(function (j) { return { status: r.status, body: j }; });
    }).then(function (resp) {
      if (resp.body && resp.body.ok) {
        // Name the week the WORKER wrote, not the one this screen asked for.
        var usedWk = resp.body && (resp.body.week_used || resp.body.week);
        M.state.lineupMessage = { kind: "ok",
          text: "Lineup saved to MFL ✓" + (usedWk ? " (Week " + String(usedWk) + ")" : "") };
        outcome = { ok: true, title: "Lineup submitted",
          body: "MFL has your " + starters.length + " starter" + (starters.length === 1 ? "" : "s") + (usedWk ? " for Week " + String(usedWk) : "") + "." };
      } else {
        var err = (resp.body && resp.body.error)
                 || (resp.body && resp.body.mfl_response && resp.body.mfl_response.error && resp.body.mfl_response.error.$t)
                 || (resp.body && resp.body.mfl_response && resp.body.mfl_response.error)
                 || ("HTTP " + resp.status);
        M.state.lineupMessage = { kind: "err", text: String(err) };
        var why = RM ? RM.explain(err) : { reason: String(err), hint: "" };
        outcome = { ok: false, title: "Lineup NOT submitted", body: /^(players_locked|locks_unverified)$/.test(String(resp.body && resp.body.code)) ? "Your lineup on MFL is unchanged." : "MFL did not accept this lineup.", reason: why.reason, hint: why.hint };
      }
    }).catch(function (e) {
      M.state.lineupMessage = { kind: "err", text: "Submit failed: " + (e && e.message || e) };
      // No answer at all: we cannot say it did or did not save, so we say exactly that.
      outcome = { ok: false, title: "Couldn't reach MFL", body: "The lineup may or may not have saved.",
        reason: String(e && e.message || e || "No response"), hint: "Open this screen again and check your starters before kickoff." };
    }).then(function () {
      M.state.lineupSubmitting = false;
      renderRoute();
      if (outcome && RM) RM.show(outcome);
    });
  }

  function renderRoute() { M.route.renderRoute(); }

  // Bench (toggle) — every other active-roster player by position + projection,
  // with the same matchup intel, so you can see everyone laid out.
  var BENCH_ORDER = { QB: 0, RB: 1, WR: 2, TE: 3, PK: 4, PN: 5, DL: 6, LB: 7, DB: 8, OTH: 9 };
  // Why this player can't be started, or null if they're a real bench option.
  // The slot dropdowns already exclude them (FO.lineupEligibleRow), but this
  // list showed them identically to a startable player — so a taxi/IR guy read
  // as an available option you just couldn't find in the dropdown.
  // Falls through to a generic tag rather than no tag: anything `eligible`
  // rejects must say so, including an unrecognized position (posGroup "OTH").
  function benchBlockedTag(r) {
    if (r.isTaxi) return { cls: "taxi", label: "TAXI" };
    if (r.isIr) return { cls: "ir", label: "IR" };
    if (r.isExpired) return { cls: "exp", label: "EXPIRED" };
    if (r.bye) return { cls: "bye", label: "BYE · WK " + r.bye };
    if (!r.eligible) return { cls: "exp", label: "INELIGIBLE" };
    // Kicked off already: he's real and eligible, just no longer startable
    // this week (canon §B4) -- same reason he's absent from every slot's
    // dropdown a few lines down.
    if (r.locked) return { cls: "locked", label: "🔒 LOCKED" };
    return null;
  }
  function renderBench(rows, used) {
    var bench = rows.filter(function (r) { return !used[r.id]; }).sort(function (a, b) {
      // Unstartable players sink below the real options — a taxi player (or
      // a locked one) must never outrank a player you can actually put in
      // the lineup.
      var ba = (a.eligible && !a.locked) ? 0 : 1, bb = (b.eligible && !b.locked) ? 0 : 1;
      if (ba !== bb) return ba - bb;
      var ga = BENCH_ORDER[a.group] == null ? 9 : BENCH_ORDER[a.group], gb = BENCH_ORDER[b.group] == null ? 9 : BENCH_ORDER[b.group];
      if (ga !== gb) return ga - gb;
      var pa = projFor(a.id), pb = projFor(b.id); pa = pa == null ? -1 : pa; pb = pb == null ? -1 : pb;
      return pb - pa;
    });
    var nBlocked = bench.filter(function (r) { return !r.eligible || r.locked; }).length;
    var count = nBlocked ? (bench.length - nBlocked) + " + " + nBlocked + " unavailable" : String(bench.length);
    var show = !!M.state.lineupShowBench;
    var head = '<div class="ups-m-bench-head"><button type="button" class="ups-m-bench-toggle" id="ups-m-bench-toggle">' + (show ? "▾" : "▸") + ' Bench &amp; matchups (' + U.escapeHtml(count) + ')</button></div>';
    if (!show) return head;
    var body = bench.length ? bench.map(function (r) {
      var tag = benchBlockedTag(r);
      return '<div class="ups-m-bench-row' + (tag ? " blocked" : "") + '"><div class="ups-m-bench-id"><span class="nm">' + U.escapeHtml(r.name) + '</span>' +
        '<span class="meta">' + U.escapeHtml(r.pos || "—") + ' · ' + U.escapeHtml(r.team || "—") + '</span>' +
        (tag ? '<span class="ups-m-bench-tag ' + tag.cls + '">' + tag.label + '</span>' : "") + injChipsHtml(r.id, r.team, tag && tag.label) + '</div>' +
        '<div class="ups-m-bench-proj">' + U.escapeHtml(fmtProj(projFor(r.id))) + '</div></div>' + slotMatchupHtml(r.id);
    }).join("") : '<div class="ups-m-bench-empty">No bench players.</div>';
    return head + '<div class="ups-m-bench">' + body + '</div>';
  }
  function render(mount) {
    noteSubmitBaseline();
    if (M.state.lineupWeekNext && !M.state.lineupSubmitting) setLineupWeek(M.state.lineupWeekNext, true);
    recheckWeek(WEEK_RECHECK_MS);   // back on Lineup after a while
    armWeekTimer();
    var rows = buildRows();
    if (!rows.length) {
      mount.innerHTML = subTabs("lineup") +
        '<div class="ups-m-stub"><div>No roster found.</div></div>';
      return;
    }
    loadProjections();   // lazy fetch; re-renders when projections arrive
    loadMatchups();      // lazy: opponent/kickoff/spread + the Pts Agst numbers for that opponent
    loadInjuries();      // lazy: the shared injury/roster status (official NFL report + MFL IR/PUP)
    loadKickoffs();       // lazy: per-player kickoff -> locks a started slot
    if (!M.state.lineupSlots) {
      if (!projSettled()) {
        // Wait for the projections fetch to SETTLE (success or failure)
        // before reading/writing a lineup — it's what resolves
        // M.state.lineupWeek, and firing the week-scoped read before that
        // lands would key it off a still-unresolved (blank) week, misreading
        // a real submission as "no_record". Re-renders itself once settled
        // (loadProjections' own .then/.catch both call renderRoute()).
        mount.innerHTML = subTabs("lineup") + '<div class="ups-m-stub">Loading your current lineup from MFL…</div>';
        return;
      }
      loadSubmittedLineup(rows);   // lazy: seeds M.state.lineupSlots from MFL, never Optimal
      if (!M.state.lineupSlots) {
        if (M.state.lineupRead === "loading" || !M.state.lineupRead || M.state.lineupRead === "unknown") {
          // Nothing seeded yet (still reading) or the read FAILED. Must not
          // paint a lineup we can't vouch for — an unreadable lineup is not an
          // empty one (see loadSubmittedLineup).
          mount.innerHTML = subTabs("lineup") + renderLineupReadPlaceholder();
          var retryBtn = document.getElementById("ups-m-lineup-retry");
          if (retryBtn) retryBtn.addEventListener("click", function () {
            M.state.lineupRead = null; M.state.lineupReadErr = null; renderRoute();
          });
          return;
        }
        // "norecord": start EMPTY, never Optimal. We don't know what MFL is
        // holding (they may have set it natively) — the Optimal button is
        // right there if that's genuinely what the owner wants.
        M.state.lineupSlots = {};
        M.state.lineupBaseSig = draftSig(M.state.lineupSlots);
      }
    }
    // "Keep my changes" (#1277): only now that the new week's lineup is READ, never over
    // an unread one.
    if (M.state.lineupCarry && (M.state.lineupRead === "ok" || M.state.lineupRead === "norecord")) {
      M.state.lineupSlots = carryOnto(M.state.lineupCarry, M.state.lineupSlots, rowsById(rows));
      M.state.lineupCarry = null;
      M.state.lineupSeed = "user";
      M.state.lineupMessage = { kind: "info", text: "Your changes are now for Week " + M.state.lineupWeek + ". Not submitted yet." };
    }
    // What MFL holds / Optimal gives is shown with Flex and SuperFlex on the latest games, on refresh as well as at submit.
    // Once the owner edits a slot his placement is left exactly as he set it (it is arranged again at submit).
    if (M.state.lineupSeed !== "user") M.state.lineupSlots = arrangeDraft(M.state.lineupSlots, rows);
    var draft = M.state.lineupSlots;
    var byId = rowsById(rows);
    var v = FO.validateSlots(draft, byId);
    var submitting = !!M.state.lineupSubmitting;

    // Players already used (so each dropdown can exclude them).
    var used = {};
    SLOTS.forEach(function (s) { if (draft[s.id]) used[draft[s.id]] = 1; });

    // Sum projected points across filled slots (null until any projection loads).
    var projTotal = null;
    SLOTS.forEach(function (s) {
      var p = draft[s.id] ? projFor(draft[s.id]) : null;
      if (p != null) projTotal = (projTotal || 0) + p;
    });

    var html = subTabs("lineup");
    html += weekChoiceHtml();
    html += renderMessage();
    html += renderHeader(v, projTotal);
    html += renderSection("O", "Offense", FO.OFFENSE_STARTERS, rows, draft, used);
    html += renderSection("D", "Defense", FO.DEFENSE_STARTERS, rows, draft, used);
    html += renderBench(rows, used);
    html += renderFooter(v, submitting);
    mount.innerHTML = html;
    bind(mount, rows);
  }

  M.lineupView = { render: render };

  // ── Shared matchup/projection intel ────────────────────────────────────
  // views/players.js (the FA picker) needs the same projection + opponent +
  // matchup join this view already does. It reads it from here rather than
  // re-implementing it: same endpoint, same cache, same chip and tiers.
  //   load()            lazy fetch of projections + this week's matchups. Both
  //                     fetches are fire-and-forget with their own catch, so a
  //                     dead worker never blocks a caller's render.
  //   matchupFor(pid)   the join. Null when there's no data / no game.
  //   chipHtml(mu)      "#30 vs QBs", green top 10 / red bottom 10 in MFL points allowed.
  //   muData()          the raw answer for this week ({ defRatings, … }).
  M.lineupIntel = {
    // This week's per-team kickoffs, shared with the Players market so its
    // FCFS "Add now" locks at the same instant a lineup slot does.
    kickoffs: {
      load: loadKickoffs,
      loaded: function () { return !!M.state.lineupKickoffs && M.state.lineupKickoffsFor === M.state.lineupWeek; },
      kickedOff: isKickedOff,
      kickoffFor: function (team) {
        var ko = M.state.lineupKickoffs && M.state.lineupKickoffs[U.safeStr(team).toUpperCase()];
        return ko || null;
      }
    },
    // The argument (a window) is ignored: there is one window, the full season.
    load: function () {
      loadProjections();
      loadMatchups();
    },
    projLoaded: projLoaded,
    projFor: projFor,
    fmtProj: fmtProj,
    matchupFor: matchupFor,
    slotMatchupHtml: slotMatchupHtml,
    chipHtml: chipHtml,
    chipText: chipText,
    chipSay: chipSay,
    muData: muData,
    // Final weeks of the CURRENT season (0 ⇒ the numbers are last season's).
    weeksAvailable: function () { var s = muData(); return s ? (s.weeksAvailable || 0) : 0; },
    priorSeason: function () { var s = muData(); return !!(s && s.priorSeason); }
  };
})();
