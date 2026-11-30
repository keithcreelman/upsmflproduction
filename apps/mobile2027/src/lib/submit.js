/* UPS 2027 R13 F3 (Keith, 2026-11-26: "Now F3"): the app's ONE write, submitting this week's lineup. TEST TARGET ONLY.
   build.mjs adds this file only to the Test target (league 25625 through the UPS TEST worker); the Preview build never contains it, and the
   build gives it its own scan (scanSubmit): one POST, to /api/submit-lineup, with an Idempotency-Key, credentials omitted, through one
   network line. Everything else the app reads still goes through lib/data.js (GET only).

   Sign-in (Keith 2026-11-29 "B now", then "A"): the league home-page link opens the WORKER (GET /api/session/start), which proves the
   owner with MFL and sends the phone here with a UPS-only token in the address fragment (#ups_session=...). This page never sees MFL's
   own session id. The token is taken out of the address at once, kept on this phone (localStorage ups_session_token) and sent, in the
   X-UPS-Session header, on the owner's own calls only. A refused sign-in arrives as #ups_signin_error=<code>. Sign out ends the token.
   After MFL accepts, MFL's own weekly results for the week are read again (past the worker's short cache) and compared starter by starter. */
(function (root) {
  "use strict";
  var KEY = "ups_session_token", OWN = "__own", HEADER = "X-UPS-Session";
  var memToken = "", signinError = "";   // memToken: a private window's token (no storage)
  (function capture() {
    try {
      var u = new URL(root.location.href), h = new URLSearchParams(String(u.hash || "").replace(/^#/, ""));
      var t = h.get("ups_session"), err = h.get("ups_signin_error");
      if (!t && !err) return;
      h.delete("ups_session"); h.delete("ups_signin_error");
      var rest = h.toString();
      root.history.replaceState(null, "", u.pathname + u.search + (rest ? "#" + rest : ""));
      if (t && /^u1\.[A-Za-z0-9_-]{43}$/.test(t)) { memToken = t; try { root.localStorage.setItem(KEY, t); } catch (e) { /* this visit only */ } }
      else signinError = err || "bad_token";
    } catch (e) { /* the address is left alone */ }
  })();
  // the current visit's token first: if storing a new one failed, an older stored one never wins (Codex #1550 MIN-1)
  function token() { if (memToken) return memToken; try { return root.localStorage.getItem(KEY) || ""; } catch (e) { return ""; } }
  function forget() { memToken = ""; try { root.localStorage.removeItem(KEY); } catch (e) { /* nothing stored */ } }
  function pad4(x) { var s = String(x == null ? "" : x).trim(); return s ? ("0000" + s).slice(-4) : ""; }
  function arr(x) { return x == null ? [] : Array.isArray(x) ? x : [x]; }
  // Keith 2026-11-29 ("unnecessary verbiage"): a refusal shows the reason in words; a bare code or HTTP status is never shown
  function plain(v) { var x = String(v == null ? "" : v).trim(); if (/^HTTP\s*\d+$/i.test(x) || /^\d+$/.test(x)) return ""; if (/^[A-Za-z0-9_.:-]+$/.test(x) && (/_/.test(x) || /^[A-Z0-9]+$/.test(x))) return ""; return x; }

  var owned = {};   // addresses built for the owner's own calls: they carry the token header (never the token in the address)
  function address(cfg, path, params) {
    var u = new URL(String(cfg.workerBase).replace(/\/+$/, "") + path), mine = false;
    u.searchParams.set("L", String(cfg.leagueId));
    Object.keys(params || {}).forEach(function (k) { if (k === OWN) { mine = !!params[k]; return; } if (params[k] != null && params[k] !== "") u.searchParams.set(k, String(params[k])); });
    var out = u.toString(); if (mine) owned[out] = 1;
    return out;
  }
  function authHeaders(base) { var h = Object.assign({}, base || {}), t = token(); if (t) h[HEADER] = t; return h; }
  // the module's one network line
  function send(url, opts) { return root.fetch(url, opts); }
  function readJson(r) { return r.text().then(function (t) { var j = null; try { j = JSON.parse(t); } catch (e) { j = null; } return { status: r.status, ok: r.ok, body: j, ledger: r.headers.get("x-ups-ledger-state") || "" }; }); }
  function getJson(url) {
    var mine = !!owned[url]; delete owned[url];
    return send(url, { method: "GET", mode: "cors", credentials: "omit", cache: "no-store", redirect: "error", headers: mine ? authHeaders() : {} }).then(readJson);
  }

  // Whose team this sign-in is: MFL's answer through the worker. No sign-in, or no team in this league, is "signed out".
  var SIGNIN_WHY = { mfl_session_invalid: "MFL didn’t recognize that sign-in. Sign in to MFL and tap the link again.", not_a_member: "That MFL sign-in has no team in this league.",
    no_franchise: "That MFL sign-in has no team in this league.", mfl_unavailable: "MFL didn’t answer. Try the link again.", sessions_unconfigured: "Sign-in isn’t available right now." };
  function whoami(cfg) {
    if (signinError && !token()) { var e = signinError; signinError = ""; return Promise.resolve({ signedIn: false, why: SIGNIN_WHY[e] || "Couldn’t sign in. Tap the link on the MFL home page again." }); }
    if (!token()) return Promise.resolve({ signedIn: false, why: "Not signed in" });
    var p = {}; p[OWN] = 1;
    return getJson(address(cfg, "/api/session", p)).then(function (r) {
      var fid = pad4(r.body && r.body.franchise_id);
      if (r.status === 401) { forget(); return { signedIn: false, why: "Your sign-in expired. Sign in again." }; }
      if (!r.ok || !r.body || !r.body.ok || !fid || fid === "0000") return { signedIn: false, why: "Couldn’t check the sign-in" };
      return { signedIn: true, fid: fid, name: "" };
    }, function () { return { signedIn: false, why: "Couldn’t check the sign-in" }; });
  }
  // Sign out (Codex #1550 MAT-1): this phone forgets the token at once, whatever happens. The worker ending it everywhere is confirmed only by
  // HTTP 2xx with { ok: true }; anything else (no answer, an error) is "not confirmed", and the token is kept in memory only (never stored, never
  // sent as a sign-in) so "Try again" can end it. { ok: true } = confirmed (or nothing to end); { ok: false } = this phone only.
  var pendingEnd = "";
  function endToken(cfg, t) {
    var done;
    memToken = t;   // for the one call that ends it; cleared even if the call throws
    try { done = post(cfg, "/api/session/end", {}, newKey()); } catch (e) { done = Promise.reject(e); } finally { memToken = ""; }
    done = done.then(function (r) { return !!(r && r.ok && r.body && r.body.ok === true); }, function () { return false; });
    return done.then(function (ok) { pendingEnd = ok ? "" : t; return { ok: ok }; });
  }
  function signOut(cfg) {
    var t = token() || pendingEnd; forget();
    if (!t || !cfg) { pendingEnd = ""; return Promise.resolve({ ok: true }); }
    return endToken(cfg, t);
  }
  function signOutAgain(cfg) { return pendingEnd && cfg ? endToken(cfg, pendingEnd) : Promise.resolve({ ok: true }); }

  // MFL's weekly results for one team: the starters MFL holds now (null when the answer has no entry for the team).
  function mflStarters(cfg, week, fid) {
    var p = { TYPE: "weeklyResults", YEAR: cfg.season, W: week, JSON: 1 }; p._ = Date.now();   // past the worker's short cache
    return getJson(address(cfg, "/api/mfl-export", p)).then(function (r) {
      if (!r.ok || !r.body || !r.body.weeklyResults) throw new Error("Couldn’t confirm your Week " + week + " lineup");
      var found = null, W = r.body.weeklyResults;
      arr(W.matchup).forEach(function (m) { arr(m.franchise).forEach(function (f) { if (!found && pad4(f.id) === fid) found = f; }); });
      arr(W.franchise).forEach(function (f) { if (!found && pad4(f.id) === fid) found = f; });
      if (!found) return null;
      var st = found.starters ? String(found.starters).split(",").filter(Boolean) : arr(found.player).filter(function (x) { return x.status === "starter"; }).map(function (x) { return String(x.id); });
      return st;
    });
  }

  function newKey() {
    var c = root.crypto;
    if (c && typeof c.randomUUID === "function") return "m27-" + c.randomUUID();
    var b = new Uint8Array(16); c.getRandomValues(b);
    return "m27-" + Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join("");
  }

  // The ONE write request (both writes use it): a POST of a JSON body to one of the two write routes, with a new Idempotency-Key each time.
  // Trades v1 (Keith 2026-11-26 "go trades v1"): the classic app's three trade POSTs. The compliance check and the accept review are POSTs that
  // change nothing on MFL; the test worker ledgers every POST, so each carries its own key too.
  var WRITES = ["/api/submit-lineup", "/roster-workbench/action", "/api/trades/proposals", "/api/trades/proposals/action", "/api/trades/compliance-preview",
    "/api/trades/3way", "/api/trades/3way/cancel", "/api/trades/3way/recheck", "/api/trades/3way/respond",
    "/api/waivers/bbid-plan", "/api/waivers/fcfs",
    "/commish-contract-update", "/offer-mym",
    "/api/session/end"];   // Sign out ends the UPS sign-in token (Keith 2026-11-29 "B now")   // Contracts R17b (Keith 2026-11-29): an extension, through the classic app's route with the owner's own sign-in   // Market R14 (Keith 2026-11-28): the classic app's blind-bid group and first-come add   // respond: a partner's answer (test worker only)   // Trades v2 (Keith 2026-11-26): the classic app's 3-team routes
  function post(cfg, route, bodyObj, key, params) {
    var t = token();
    if (WRITES.indexOf(route) < 0 || !t) return Promise.reject(new Error(!t ? "Not signed in" : "Unknown write"));
    // the Beta target (cfg.idempotencyHeader false): the production worker's browser rules allow Content-Type and the token header only
    var h = cfg.idempotencyHeader === false ? { "Content-Type": "application/json" } : { "Content-Type": "application/json", "Idempotency-Key": key };
    h = authHeaders(h);
    return send(address(cfg, route, params || {}), {
      method: "POST", mode: "cors", credentials: "omit", cache: "no-store", redirect: "error",
      headers: h, body: JSON.stringify(bodyObj),
    }).then(readJson);
  }

  // The lineup write. Resolves to { state, title, text, key, week, starters } where state is "confirmed", "different", "unconfirmed" or "refused".
  // opts.future (Keith 2026-11-28 ruling "A"): a lineup for a LATER week. The worker checks it itself (later than the current week, within the
  // season) and says which week it wrote; an answer naming any other week is never shown as this lineup.
  function lineup(cfg, fid, week, starters, opts) {
    var t = token(), future = !!(opts && opts.future);
    if (!t) return Promise.resolve({ state: "refused", title: "Lineup NOT submitted", text: "Your lineup on MFL is unchanged.", reason: "Not signed in" });
    var key = newKey(), body = { franchiseId: fid, week: String(week), starters: starters.map(String) };
    if (future) body.intent = "future";
    return post(cfg, "/api/submit-lineup", body, key).then(function (r) {
      var b = r.body || {};
      if (!r.ok || !b.ok) {
        var why = b.error || (b.mfl_response && b.mfl_response.error && (b.mfl_response.error.$t || b.mfl_response.error)) || ("HTTP " + r.status);
        return { state: "refused", title: "Lineup NOT submitted", text: "Your lineup on MFL is unchanged.", reason: plain(why), key: key };
      }
      if (future && String(b.week_used) !== String(week)) {
        return { state: "different", title: "Check MFL: a different week was written", text: "You set Week " + week + ", but Week " + (b.week_used || "?") + " was saved. Check that week on MFL.", key: key, week: String(b.week_used || ""), starters: null };
      }
      var wk = String(b.week_used || week);
      return mflStarters(cfg, wk, fid).then(function (onMfl) {
        if (!onMfl) return { state: "unconfirmed", title: "Submitted, not confirmed", text: "MFL took it, but doesn’t show your Week " + wk + " lineup yet.", key: key, week: wk, starters: null };
        var want = {}, miss = [], extra = [];
        starters.forEach(function (x) { want[String(x)] = 1; });
        starters.forEach(function (x) { if (onMfl.indexOf(String(x)) < 0) miss.push(String(x)); });
        onMfl.forEach(function (x) { if (!want[x]) extra.push(x); });
        if (!miss.length && !extra.length) return { state: "confirmed", title: future ? "Week " + wk + " lineup set" : "Lineup submitted", text: "Confirmed on MFL · week " + wk + ".", key: key, week: wk, starters: onMfl };
        return { state: "different", title: "MFL shows a different lineup", text: "MFL’s lineup is shown.", key: key, week: wk, starters: onMfl };
      }, function (e) { return { state: "unconfirmed", title: "Submitted, not confirmed", text: "MFL took it, but it isn’t confirmed. Check MFL.", key: key, week: wk, starters: null }; });
    }, function (e) {
      return { state: "unconfirmed", title: "No answer", text: "Check MFL before submitting again.", key: key };
    });
  }

  // F8 (Keith 2026-11-26): a roster move on the owner's own player, through the classic app's route (/roster-workbench/action, owner session).
  // The worker checks the league rules it owns (IR eligibility from MFL's injury designations; the full taxi gate, failing closed), sends MFL's import
  // with the owner's own cookie, and reads the roster back (verification). Only these four moves exist here.
  var MOVES = { deactivate_ir: { ok: "Moved to IR", no: "Not moved to IR" }, activate_ir: { ok: "Activated from IR", no: "Not activated" },
    demote_taxi: { ok: "Moved to the taxi squad", no: "Not moved to taxi" }, promote_taxi: { ok: "Promoted from taxi", no: "Not promoted" },
    drop_player: { ok: "Player dropped", no: "Not dropped" } };   // Drop (Keith 2026-11-26)
  function rosterMove(cfg, fid, pid, action) {
    var M = MOVES[action];
    if (!M) return Promise.resolve({ state: "refused", noTitle: "Not moved", text: "Nothing changed on MFL.", reason: "That move isn’t available" });
    if (!token()) return Promise.resolve({ state: "refused", noTitle: M.no, text: "Nothing changed on MFL.", reason: "Not signed in" });
    var key = newKey();
    return post(cfg, "/roster-workbench/action", { action: action, league_id: String(cfg.leagueId), season: String(cfg.season), franchise_id: fid, player_id: String(pid) }, key).then(function (r) {
      var b = r.body || {}, base = { key: key, okTitle: M.ok, noTitle: M.no, action: action };
      if (r.ok && b.ok && b.verification && b.verification.ok) return Object.assign(base, { state: "confirmed", text: "Confirmed on MFL." });   // Keith 2026-11-26: short; not the worker's message
      if (r.ok && (b.error_code === "MFL_WRITE_UNCONFIRMED" || (b.ok && !(b.verification && b.verification.ok)))) return Object.assign(base, { state: "unconfirmed", title: "Sent, not confirmed", text: "Not confirmed. Check MFL." });
      return Object.assign(base, { state: "refused", text: "Nothing changed on MFL.", reason: plain(b.error || b.message || b.code || b.error_code) });
    }, function (e) { return { state: "unconfirmed", title: "No answer", text: "Check MFL before trying again.", key: key, okTitle: M.ok, noTitle: M.no }; });
  }

  // ---- Trades v1 (Keith 2026-11-26): the classic app's routes (site/m/views/trade.js), two-team offers only ----
  function signed(p) { var o = p || {}; o[OWN] = token() ? 1 : ""; return o; }   // marks the owner's call (address() turns it into the token header)
  function keyed(r, key) { r.key = key; return r; }
  // Offers this team sent or received: MFL's live pending trades through the worker (it needs the owner's own sign-in).
  function tradeOffers(cfg, fid) {
    if (!token()) return Promise.resolve({ ok: false, status: 401, body: null });
    return getJson(address(cfg, "/api/trades/proposals", signed({ YEAR: cfg.season, franchise_id: fid, _: Date.now() })));
  }
  // One team's players and future picks (the trade builder's lists).
  function tradeAssets(cfg, fid) { return getJson(address(cfg, "/api/franchise-assets", { YEAR: cfg.season, fid: fid })); }
  // When MFL stops accepting trades (MFL's own calendar, read by the worker).
  function tradeLock(cfg) { return getJson(address(cfg, "/api/league-events", { season: cfg.season })); }
  // MFL's roster for one team now (past the worker's short cache): the accept's read-back.
  function rosterIds(cfg, fid) {
    var p = { TYPE: "rosters", YEAR: cfg.season, FRANCHISE: fid, JSON: 1 }; p._ = Date.now();
    return getJson(address(cfg, "/api/mfl-export", p)).then(function (r) {
      if (!r.ok || !r.body || !r.body.rosters) throw new Error("MFL’s roster couldn’t be read back");
      var ids = [];
      arr(r.body.rosters.franchise).forEach(function (f) { if (pad4(f.id) === fid) arr(f.player).forEach(function (x) { ids.push(String(x.id)); }); });
      return ids;
    });
  }
  // The worker's cap, roster and loaded-contract check for a trade (changes nothing).
  function tradeCheck(cfg, fid, movements) {
    var key = newKey();
    return post(cfg, "/api/trades/compliance-preview", { league_id: String(cfg.leagueId), season: String(cfg.season), from_franchise_id: fid, movements: movements }, key).then(function (r) { return keyed(r, key); });
  }
  // accept | reject | revoke on MFL, or the read-only accept review (preview) and the cap acknowledgment (ack_cap).
  var VERBS = ["accept", "reject", "revoke", "preview", "ack_cap"];
  function tradeAction(cfg, fid, verb, tradeId, message) {
    if (VERBS.indexOf(verb) < 0) return Promise.reject(new Error("Unknown trade action"));
    var key = newKey();
    return post(cfg, "/api/trades/proposals/action", { action: verb, trade_id: String(tradeId), league_id: String(cfg.leagueId), franchise_id: fid, acting_franchise_id: fid, year: String(cfg.season), message: String(message || "").slice(0, 2000) }, key).then(function (r) { return keyed(r, key); });
  }
  // A new two-team offer (the classic builder's body). capAck: the signature of an overage the sender acknowledged.
  function tradeCreate(cfg, body, capAck) {
    var key = newKey(), b = Object.assign({}, body);
    if (capAck) b.cap_ack = { signature: String(capAck) };
    return post(cfg, "/api/trades/proposals", b, key).then(function (r) { return keyed(r, key); });
  }

  // ---- 3-team trades (the classic app's /api/trades/3way routes) ----
  function threeParams(cfg, fid, extra) { return signed(Object.assign({ YEAR: cfg.season, acting_franchise_id: fid }, extra || {})); }
  function threeList(cfg, fid) {
    if (!token()) return Promise.resolve({ ok: false, status: 401, body: null });
    return getJson(address(cfg, "/api/trades/3way", threeParams(cfg, fid, { franchise_id: fid, _: Date.now() })));
  }
  function threePost(cfg, fid, route, bodyObj) {
    var key = newKey();
    if (!token()) return Promise.resolve({ ok: false, status: 401, body: { error: "Not signed in" }, key: key });
    return post(cfg, route, bodyObj, key, { YEAR: cfg.season, acting_franchise_id: fid }).then(function (r) { return keyed(r, key); });
  }
  function threeCreate(cfg, fid, body) { return threePost(cfg, fid, "/api/trades/3way", body); }
  function threeCancel(cfg, fid, id) { return threePost(cfg, fid, "/api/trades/3way/cancel", { id: String(id), acting_franchise_id: fid }); }
  // Lineup impact reads (no sign-in): MFL's projections for one week, and this season's points (W "YTD") or points per game (W "AVG").
  function weekProj(cfg, w) { return getJson(address(cfg, "/api/mfl-export", { TYPE: "projectedScores", YEAR: cfg.season, W: w, JSON: 1 })); }
  // Scores R15 (Keith 2026-11-28): MFL's live scoring for one week (every team's starters, points and game clock), the read the current phone app's scoreboard makes
  function liveScoring(cfg, w) { return getJson(address(cfg, "/api/mfl-export", { TYPE: "liveScoring", YEAR: cfg.season, W: w, DETAILS: 1, JSON: 1 })); }
  // Scores R15 (Keith 2026-11-28): the stat lines behind one player's points for a week (MFL's Detailed Results, as the current app's scoreboard reads it)
  function detailed(cfg, pid, w) { return getJson(address(cfg, "/api/mfl-detailed", { YEAR: cfg.season, P: pid, W: w })); }
  // Scores batch A (Keith 2026-11-28 "A"): each NFL game's score for the week, and the league's head-to-head records
  function nflSchedule(cfg, w) { return getJson(address(cfg, "/api/mfl-export", { TYPE: "nflSchedule", YEAR: cfg.season, W: w, JSON: 1 })); }
  function standings(cfg) { return getJson(address(cfg, "/api/mfl-export", { TYPE: "leagueStandings", YEAR: cfg.season, JSON: 1 })); }
  function seasonScores(cfg, w) { return getJson(address(cfg, "/api/mfl-export", { TYPE: "playerScores", YEAR: cfg.season, W: w === "AVG" ? "AVG" : "YTD", JSON: 1 })); }
  function threeDetail(cfg, fid, id) { if (!token()) return Promise.resolve({ ok: false, status: 401, body: null }); return getJson(address(cfg, "/api/trades/3way", threeParams(cfg, fid, { id: String(id), _: Date.now() }))); }
  // A counter (the classic app's COUNTER): the worker declines offer `tradeId` on MFL and sends `body` (the builder's offer) back to the team that made it.
  function tradeCounter(cfg, fid, tradeId, body) {
    var key = newKey();
    return post(cfg, "/api/trades/proposals/action", { action: "COUNTER", trade_id: String(tradeId), league_id: String(cfg.leagueId), season: String(cfg.season), year: String(cfg.season),
      franchise_id: fid, acting_franchise_id: fid, message: body.message || "",
      counter_offer: { from_franchise_id: fid, to_franchise_id: body.to_franchise_id, payload: body.payload, message: body.message || "" } }, key).then(function (r) { return keyed(r, key); });
  }
  function threeRespond(cfg, fid, id, action) { return threePost(cfg, fid, "/api/trades/3way/respond", { id: String(id), action: action === "accept" ? "accept" : "decline", acting_franchise_id: fid }); }
  function threeRecheck(cfg, fid, id) { return threePost(cfg, fid, "/api/trades/3way/recheck", { id: String(id), acting_franchise_id: fid }); }

  // ---- Market R14 (Keith 2026-11-28): the classic app's waiver routes (site/m/app.js), same bodies ----
  // The window, the limits and the kill switch (public; the owner's sign-in rides along so the worker can add the viewer block).
  function waiverState(cfg) { return getJson(address(cfg, "/api/waivers/state", token() ? signed({ YEAR: cfg.season }) : { YEAR: cfg.season })); }
  // When each free agent can be claimed: the worker's one resolver (public).
  function waiverAvail(cfg) { return getJson(address(cfg, "/api/waivers/availability", { YEAR: cfg.season })); }
  // The bids MFL holds for this owner now (needs the owner's sign-in), past any short cache.
  function waiverPending(cfg) {
    if (!token()) return Promise.resolve({ ok: false, status: 401, body: null });
    return getJson(address(cfg, "/api/waivers/pending", signed({ YEAR: cfg.season, _: Date.now() })));
  }
  // MFL-wide most added (and most dropped) this week, already limited to players free in this league.
  function hotCold(cfg) { return getJson(address(cfg, "/api/hot-cold", { YEAR: cfg.season })); }
  // MFL's free agents in this league.
  function freeAgents(cfg) { return getJson(address(cfg, "/api/mfl-export", { TYPE: "freeAgents", YEAR: cfg.season, JSON: 1 })); }
  // ONE group: round present with picks [...] is written (MFL REPLACE=1 for that group only); picks [] clears it; other groups are left alone.
  function bidGroup(cfg, fid, round, picks) {
    var key = newKey();
    return post(cfg, "/api/waivers/bbid-plan", { franchise_id: fid, rounds: [{ round: round, picks: picks }] }, key, { YEAR: cfg.season }).then(function (r) { return keyed(r, key); });
  }
  // A first-come add, with an optional drop. The salary is MFL's league default ($1K, one year); nothing here sets it.
  function addNow(cfg, fid, addPid, dropPids) {
    var key = newKey();
    return post(cfg, "/api/waivers/fcfs", { franchise_id: fid, add_pid: String(addPid), drop_pids: dropPids || [] }, key, { YEAR: cfg.season }).then(function (r) { return keyed(r, key); });
  }

  root.UPS2027 = root.UPS2027 || {};
  // ---- Contracts R17b (Keith 2026-11-29 "Yes": Extend first): one extension through the classic app's route (/commish-contract-update), with the
  // owner's own sign-in. The payload is built by the Front Office mirror (shared/front_office_extend.pure.js buildExtensionPayload), never here.
  // The worker validates, sends MFL's import and verifies it itself (status import_ok_*); the app then reads the player's contract back from MFL
  // and calls it confirmed only when MFL holds exactly the contract that was sent. dry_run is never set: the worker's dry run is not side-effect free.
  function contractOnMfl(cfg, fid, pid) {
    var p = { TYPE: "rosters", YEAR: cfg.season, FRANCHISE: fid, JSON: 1 }; p._ = Date.now();
    return getJson(address(cfg, "/api/mfl-export", p)).then(function (r) {
      if (!r.ok || !r.body || !r.body.rosters) throw new Error("MFL’s roster couldn’t be read back");
      var hit = null;
      arr(r.body.rosters.franchise).forEach(function (f) { if (pad4(f.id) === fid) arr(f.player).forEach(function (x) { if (String(x.id) === String(pid)) hit = x; }); });
      return hit ? { salary: Number(hit.salary), contractYear: Number(hit.contractYear), contractStatus: String(hit.contractStatus || ""), contractInfo: String(hit.contractInfo || "") } : null;
    });
  }
  // the team's contracts on MFL right now (past the worker's short cache): the loaded-contract count before a loaded extension is sent
  function teamContracts(cfg, fid) {
    var p = { TYPE: "rosters", YEAR: cfg.season, FRANCHISE: fid, JSON: 1 }; p._ = Date.now();
    return getJson(address(cfg, "/api/mfl-export", p)).then(function (r) {
      if (!r.ok || !r.body || !r.body.rosters) throw new Error("MFL’s roster couldn’t be read");
      var rows = [];
      arr(r.body.rosters.franchise).forEach(function (f) { if (pad4(f.id) === fid) arr(f.player).forEach(function (x) { rows.push({ id: String(x.id), status: String(x.status || ""), contractStatus: String(x.contractStatus || ""), contractInfo: String(x.contractInfo || "") }); }); });
      if (!rows.length) throw new Error("MFL’s roster has no players for this team");
      return rows;
    });
  }
  // One contract write, confirmed only from MFL's read-back. statusOk says which contractStatus counts as "what was sent": the payload's own for
  // an extension; for an MYM the worker chooses Vet-MYM or Rookie-MYM itself (the payload says "Veteran"), so any -MYM status counts there.
  function contractWrite(cfg, fid, route, payload, statusOk) {
    if (!token()) return Promise.resolve({ state: "refused", reason: "Not signed in" });
    if (!payload || Number(payload.dry_run) !== 0 || pad4(payload.franchise_id) !== fid) return Promise.resolve({ state: "refused", reason: "Not your player" });
    var key = newKey();
    return post(cfg, route, payload, key, { YEAR: cfg.season }).then(function (r) {
      var b = r.body || {}, st = String(b.status || ""), d = b.details || {};
      var why = plain(d.reason || d.message || b.reason || b.error || b.message || st);
      if (!r.ok || !/^(import_ok|import_no_change|verify_unavailable)/.test(st)) return { state: "refused", reason: why, key: key, status: st };
      return contractOnMfl(cfg, fid, payload.player_id).then(function (c) {
        if (!c) return { state: "unconfirmed", text: "MFL doesn’t show him on your team.", key: key, status: st };
        var same = statusOk(c.contractStatus) && c.contractYear === Number(payload.contract_year) && c.salary === Number(payload.salary) &&
          c.contractInfo.replace(/\s+/g, "") === String(payload.contract_info).replace(/\s+/g, "");
        return same ? { state: "confirmed", text: "Confirmed on MFL.", key: key, status: st, mfl: c } : { state: "different", text: "MFL has a different contract. MFL’s is shown.", key: key, status: st, mfl: c };
      }, function (e) { return { state: "unconfirmed", text: "Sent, but not confirmed. Check MFL.", key: key, status: st }; });
    }, function (e) { return { state: "unconfirmed", text: "Check MFL before trying again.", key: key }; });
  }
  function extend(cfg, fid, payload) { return contractWrite(cfg, fid, "/commish-contract-update", payload, function (st) { return st === String(payload && payload.contract_status); }); }
  // Contracts R17c (Keith 2026-11-29 "Next"): an MYM through the classic route (/offer-mym; the worker checks the 14-day window and the 4-per-season cap)
  function mym(cfg, fid, payload) { return contractWrite(cfg, fid, "/offer-mym", payload, function (st) { return /^(Vet|Rookie)-MYM$/.test(st); }); }
  root.UPS2027.submit = { token: token, signOut: signOut, signOutAgain: signOutAgain, whoami: whoami, lineup: lineup, rosterMove: rosterMove, extend: extend, mym: mym, contractOnMfl: contractOnMfl, teamContracts: teamContracts, mflStarters: mflStarters,
    trades: { offers: tradeOffers, assets: tradeAssets, lock: tradeLock, rosterIds: rosterIds, check: tradeCheck, action: tradeAction, create: tradeCreate,
      threeList: threeList, threeCreate: threeCreate, threeCancel: threeCancel, threeRecheck: threeRecheck, threeRespond: threeRespond, threeDetail: threeDetail, counter: tradeCounter, weekProj: weekProj, seasonScores: seasonScores, liveScoring: liveScoring, detailed: detailed, nflSchedule: nflSchedule, standings: standings },
    waivers: { state: waiverState, availability: waiverAvail, pending: waiverPending, hotCold: hotCold, freeAgents: freeAgents, bid: bidGroup, add: addNow } };
})(window);
