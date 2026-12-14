/* UPS 2027 R13 F3 (Keith, 2026-11-26: "Now F3"): the app's ONE write, submitting this week's lineup. TEST TARGET ONLY.
   build.mjs adds this file only to the Test target (league 25625 through the UPS TEST worker); the Preview build never contains it, and the
   build gives it its own scan (scanSubmit): one POST, to /api/submit-lineup, with an Idempotency-Key, credentials omitted, through one
   network line. Everything else the app reads still goes through lib/data.js (GET only).

   Sign-in: the MFL session id the UPS TEST site already keeps on this device (the classic test app stores it after the 25625 home-page
   link); a link that brings it here is taken once and removed from the address bar. It is sent only to the TEST worker.
   After MFL accepts, MFL's own weekly results for the week are read again (past the worker's short cache) and compared starter by starter. */
(function (root) {
  "use strict";
  var KEY = "ups_mfl_user_id", SESSION = "MFL_USER_ID";
  var captured = "";
  // The sign-in arrives in the address: in the query from MFL's home-page link, or as a pair in the fragment from
  // the 1.0 app's "Open UPS 2.0" (BL-M27). A fragment is never sent to any server, so it can't reach a log. Either way it
  // is kept on the phone and removed from the address bar at once; the rest of the address is kept as it was.
  (function capture() {
    try {
      var u = new URL(root.location.href);
      // the fragment's parts are left exactly as written (a bare route like "home" stays "home"); only the sign-in pair goes
      // the FIRST sign-in pair decides: an empty or malformed first value is no sign-in, never a fall-through to a later one
      var parts = u.hash.replace(/^#/, "").split("&"), fromHash = "", seen = false, kept = [];
      for (var i = 0; i < parts.length; i++) {
        if (parts[i].indexOf(SESSION + "=") === 0) {
          if (!seen) { seen = true; try { fromHash = decodeURIComponent(parts[i].slice(SESSION.length + 1).replace(/\+/g, " ")).trim(); } catch (e) { fromHash = ""; } }
        } else if (parts[i]) kept.push(parts[i]);
      }
      var inHash = kept.length !== parts.filter(function (x) { return x; }).length;
      // the address's first sign-in decides: a query pair (it comes first) decides even when empty; only without one does the fragment's
      var t = u.searchParams.has(SESSION) ? String(u.searchParams.get(SESSION) || "").trim() : fromHash;
      if (!t) return;
      captured = t;
      try { root.localStorage.setItem(KEY, t); } catch (e) { /* private window: this visit only */ }
      u.searchParams.delete(SESSION);
      var hash = inHash ? (kept.length ? "#" + kept.join("&") : "") : u.hash;
      root.history.replaceState(null, "", u.pathname + u.search + hash);
    } catch (e) { /* the address is left alone */ }
  })();
  function token() { try { return root.localStorage.getItem(KEY) || captured; } catch (e) { return captured; } }
  function signOut() { captured = ""; try { root.localStorage.removeItem(KEY); } catch (e) { /* nothing stored */ } }
  function pad4(x) { var s = String(x == null ? "" : x).trim(); return s ? ("0000" + s).slice(-4) : ""; }
  function arr(x) { return x == null ? [] : Array.isArray(x) ? x : [x]; }
  // Keith 2026-11-29 ("unnecessary verbiage"): a refusal shows the reason in words; a bare code or HTTP status is never shown
  function plain(v) { var x = String(v == null ? "" : v).trim(); if (/^HTTP\s*\d+$/i.test(x) || /^\d+$/.test(x)) return ""; if (/^[A-Za-z0-9_.:-]+$/.test(x) && (/_/.test(x) || /^[A-Z0-9]+$/.test(x))) return ""; return x; }

  function address(cfg, path, params) {
    var u = new URL(String(cfg.workerBase).replace(/\/+$/, "") + path);
    u.searchParams.set("L", String(cfg.leagueId));
    Object.keys(params || {}).forEach(function (k) { if (params[k] != null && params[k] !== "") u.searchParams.set(k, String(params[k])); });
    return u.toString();
  }
  // the module's one network line
  // #1572 review (Keith 2026-12-02): a view-only copy (config writes: false, the Beta review build only) sends NO POST. Enforced here, the one place
  // every request of this file goes through, and again in post() below; the screens say "view only" and never sign in (app.js checkMe).
  function viewOnly(cfg) { var c = cfg || root.UPS2027_CONFIG; return !!(c && c.writes === false); }
  // Saved copy (Keith 2026-12-03, site review decision 3): while the page shows the phone's saved copy of the league data instead of a fresh
  // read, NOTHING is sent. The page registers its check (setHold); a check that throws or answers anything but false counts as held (fail closed).
  // The screens stop every send first with a plain "Not sent" sheet (app.js copyHeld); this is the net under them.
  var holdFn = null;
  function setHold(fn) { holdFn = typeof fn === "function" ? fn : null; }
  function held() { if (!holdFn) return false; try { return holdFn() !== false; } catch (e) { return true; } }
  function send(url, opts) {
    function no(m) { var e = new Error(m); e.local = true; return Promise.reject(e); }   // refused here, nothing sent (never "no answer")
    if (viewOnly() && String((opts && opts.method) || "GET").toUpperCase() !== "GET") return no("View-only copy: nothing was sent");
    if (held() && String((opts && opts.method) || "GET").toUpperCase() !== "GET") return no("Saved copy on screen: nothing was sent");
    return root.fetch(url, opts);
  }
  function readJson(r) { return r.text().then(function (t) { var j = null; try { j = JSON.parse(t); } catch (e) { j = null; } return { status: r.status, ok: r.ok, body: j, ledger: r.headers.get("x-ups-ledger-state") || "" }; }); }
  function getJson(url) { return send(url, { method: "GET", mode: "cors", credentials: "omit", cache: "no-store", redirect: "error" }).then(readJson); }
  // Live scoring (Keith 2026-12-10 "live scoring isn't refreshing"): a read that never answers (a phone that locked or changed
  // networks mid-read) left Scores waiting on it for good, so no refresh was ever asked again until the page reloaded.
  // The refresh reads give up after READ_LIMIT_MS (the answer and its body both), like the data.js reads (25 s); the caller then asks again.
  var READ_LIMIT_MS = 20000;
  function getJsonTimed(url, cfg) {
    var ms = cfg && cfg.readLimitMs != null ? Number(cfg.readLimitMs) : READ_LIMIT_MS;   // cfg.readLimitMs: tests only
    var ctl = typeof AbortController === "function" ? new AbortController() : null, timer = null;
    var limit = new Promise(function (res, rej) { timer = setTimeout(function () { if (ctl) ctl.abort(); rej(new Error("Timed out")); }, ms); });
    var read = send(url, { method: "GET", mode: "cors", credentials: "omit", cache: "no-store", redirect: "error", signal: ctl ? ctl.signal : undefined }).then(readJson);
    return Promise.race([read, limit]).then(function (r) { clearTimeout(timer); return r; }, function (e) { clearTimeout(timer); throw e; });
  }

  // Whose team this sign-in is: MFL's answer through the worker. No sign-in, or no team in this league, is "signed out".
  function whoami(cfg) {
    var t = token();
    if (!t) return Promise.resolve({ signedIn: false, why: "Not signed in" });
    var p = {}; p[SESSION] = t;
    return getJson(address(cfg, "/api/me", p)).then(function (r) {
      var fid = pad4(r.body && r.body.franchise_id);
      if (!r.ok || !r.body || !r.body.configured || !fid || fid === "0000") return { signedIn: false, had: true, why: "No team found for this sign-in" };
      return { signedIn: true, fid: fid, name: String(r.body.franchise_name || "") };
    }, function () { return { signedIn: false, had: true, why: "Couldn’t check the sign-in" }; });
  }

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
    "/api/contracts/extension", "/api/contracts/mym"];   // + the owner's own MYM where the worker applies it (#1607; config ownerMym)   // the owner's own extension where the worker applies it (#1577; config ownerExtension)   // Contracts R17b (Keith 2026-11-29): an extension, through the classic app's route with the owner's own sign-in   // Market R14 (Keith 2026-11-28): the classic app's blind-bid group and first-come add   // respond: a partner's answer (test worker only)   // Trades v2 (Keith 2026-11-26): the classic app's 3-team routes
  function post(cfg, route, bodyObj, key, params) {
    // a refusal made here, before anything is sent, is marked `local` so a caller never reads it as "no answer" (item 2, Keith 2026-12-06)
    function no(m) { var e = new Error(m); e.local = true; return Promise.reject(e); }
    if (viewOnly(cfg)) return no("View-only copy: nothing was sent");
    if (held()) return no("Saved copy on screen: nothing was sent");
    var t = token();
    if (WRITES.indexOf(route) < 0 || !t) return no(!t ? "Not signed in" : "Unknown write");
    var p = Object.assign({}, params || {}); p[SESSION] = t;
    // the Beta target (cfg.idempotencyHeader false): the production worker's browser rules allow only Content-Type, so the key stays in the page
    return send(address(cfg, route, p), {
      method: "POST", mode: "cors", credentials: "omit", cache: "no-store", redirect: "error",
      headers: cfg.idempotencyHeader === false ? { "Content-Type": "application/json" } : { "Content-Type": "application/json", "Idempotency-Key": key }, body: JSON.stringify(bodyObj),
    }).then(readJson);
  }

  // Keith 2026-12-06: "Verify the lineup week before saving in both apps ... Have 2.0 check before submission as well ... Never show
  // 'Confirmed · Week X' without verification." The page reads the worker's week again right before sending (data.js loadWeekNow). Returns null
  // when the lineup may be sent, else the refused result (nothing is sent). An older worker without `verified` counts only its liveScoring
  // answers; its projections fallback is never trusted. The worker refuses the same cases itself (lineup_week.js currentLineupWeekCheck).
  var NOT_SENT = { state: "refused", noTitle: "Lineup NOT sent", text: "Nothing was sent to MFL, so your lineup there is unchanged." };
  function weekCheck(read, wk, future) {
    var d = read && read.state === "ok" && read.data && read.data.ok !== false ? read.data : null;
    var cur = d ? parseInt(d.week, 10) : NaN, want = parseInt(wk, 10);
    var verified = !!d && (d.verified === true || (d.verified === undefined && /^live_scoring/.test(String(d.source || ""))));
    if (!(cur > 0) || !verified) return Object.assign({ code: "week_unverified", reason: "MFL’s current lineup week couldn’t be confirmed. Try again in a few minutes, or set it on MFL." }, NOT_SENT);
    if (future ? !(want > cur) : want !== cur) {
      return Object.assign({ code: "week_changed", week: String(cur), reason: future ? "Week " + want + " is no longer a future week: MFL is on Week " + cur + ". Reload to plan again."
        : want < cur ? "Week " + want + " is over; MFL is now on Week " + cur + ". Reload to set your Week " + cur + " lineup."
        : "This lineup was for Week " + want + ", but MFL’s lineup week is Week " + cur + ". Reload to set your Week " + cur + " lineup." }, NOT_SENT);
    }
    return null;
  }

  // The lineup write. Resolves to { state, title, text, key, week, starters } where state is "confirmed", "different", "unconfirmed" or "refused".
  // opts.future (Keith 2026-11-28 ruling "A"): a lineup for a LATER week. The worker checks it itself (later than the current week, within the
  // season) and says which week it wrote; an answer naming any other week is never shown as this lineup.
  // Keith 2026-12-06 (item 2): "if a lineup save may have reached MFL but we can't confirm it, show 'Couldn't confirm your lineup' and a 'Check on
  // MFL' button. Tell the owner to check before retrying." The same words as the classic app and Game Day (site/shared/lineup_result_modal.js
  // uncertain()). `alerted`: the worker DM'd the commissioner (it does, once per incident, when IT saw MFL fail to answer).
  function unsure(key, week, reason, alerted) {
    return { state: "unconfirmed", uncertain: true, title: "Couldn’t confirm your lineup", text: "It may or may not have saved on MFL. Check on MFL before you try again.",
      reason: reason, alerted: !!alerted, key: key, week: String(week || ""), starters: null };
  }
  function lineup(cfg, fid, week, starters, opts) {
    var t = token(), future = !!(opts && opts.future);
    if (!t) return Promise.resolve({ state: "refused", title: "Lineup NOT submitted", text: "Your lineup on MFL is unchanged.", reason: "Not signed in" });
    var key = newKey(), body = { franchiseId: fid, week: String(week), starters: starters.map(String), client: "ups2" };
    if (future) body.intent = "future";
    return post(cfg, "/api/submit-lineup", body, key).then(function (r) {
      var b = r.body || {};
      if (!r.ok || !b.ok) {
        var why = b.error || (b.mfl_response && b.mfl_response.error && (b.mfl_response.error.$t || b.mfl_response.error)) || ("HTTP " + r.status);
        // the worker's own week refusal (Keith 2026-12-06): nothing reached MFL
        if (/^week_(unverified|changed)$/.test(String(b.code || ""))) return Object.assign({ code: b.code, reason: plain(why), key: key }, NOT_SENT);
        // MFL didn't clearly answer the write (worker code write_uncertain), or the server failed without a readable answer: it may have saved
        var o = root.UPS2027.format.writeOutcome(r);
        if (b.code === "write_uncertain" || o.kind === "unsure") return unsure(key, week, b.why || "The UPS server didn’t give a clear answer.", b.commish_alerted);
        // item 6: sign-in and team problems say what to do; a league or MFL refusal keeps its own sentence
        return { state: "refused", title: "Lineup NOT submitted", text: "Your lineup on MFL is unchanged.", reason: (o.kind === "failed" ? o.reason : root.UPS2027.format.ownerSentence(why)) || "No reason was given. Check MFL before you try again.", key: key };
      }
      // any week other than the one asked for is never shown as this lineup (Keith 2026-12-06; was future weeks only)
      if (String(b.week_used || "") !== String(week)) {
        return { state: "different", title: "Check MFL: a different week was written", text: "You set Week " + week + ", but Week " + (b.week_used || "?") + " was saved. Check that week on MFL.", key: key, week: String(b.week_used || ""), starters: null };
      }
      var wk = String(b.week_used || week);
      return mflStarters(cfg, wk, fid).then(function (onMfl) {
        if (!onMfl) return unsure(key, wk, "MFL took it, but didn’t show your Week " + wk + " lineup when we checked.", false);
        var want = {}, miss = [], extra = [];
        starters.forEach(function (x) { want[String(x)] = 1; });
        starters.forEach(function (x) { if (onMfl.indexOf(String(x)) < 0) miss.push(String(x)); });
        onMfl.forEach(function (x) { if (!want[x]) extra.push(x); });
        if (!miss.length && !extra.length) return { state: "confirmed", title: future ? "Week " + wk + " lineup set" : "Lineup submitted", text: "Confirmed on MFL · week " + wk + ".", key: key, week: wk, starters: onMfl };
        return { state: "different", title: "MFL shows a different lineup", text: "MFL’s lineup is shown.", key: key, week: wk, starters: onMfl };
      }, function (e) { return unsure(key, wk, "MFL took it, but its lineup couldn’t be read back.", false); });
    }, function (e) {
      if (e && e.local) return { state: "refused", title: "Lineup NOT submitted", text: "Nothing was sent to MFL.", reason: String(e.message || e), key: key };
      return unsure(key, week, "No answer from the UPS server", false);
    });
  }

  // F8 (Keith 2026-11-26): a roster move on the owner's own player, through the classic app's route (/roster-workbench/action, owner session).
  // The worker checks the league rules it owns (IR eligibility from MFL's injury designations; the full taxi gate, failing closed), sends MFL's import
  // with the owner's own cookie, and reads the roster back (verification). Only these four moves exist here.
  var MOVES = { deactivate_ir: { ok: "Moved to IR", no: "Not moved to IR" }, activate_ir: { ok: "Activated from IR", no: "Not activated" },
    demote_taxi: { ok: "Moved to the taxi squad", no: "Not moved to taxi" }, promote_taxi: { ok: "Promoted from taxi", no: "Not promoted" },
    drop_player: { ok: "Player dropped", no: "Not dropped" } };   // Drop (Keith 2026-11-26)
  // Item 3: the cap space MFL shows after a verified add or roster move (the worker's cap_after). Nothing when it isn't known.
  function balanceText(b) {
    var c = b && b.cap_after; if (!c || !c.known || !isFinite(Number(c.room))) return "";
    var v = Math.round(Number(c.room)), a = Math.abs(v), t = a < 1000 ? "$" + a : "$" + String(Math.round(a / 100) / 10).replace(/\.0$/, "") + "K";
    return " Cap space " + (v < 0 ? "−" : "") + t + ".";
  }
  function rosterMove(cfg, fid, pid, action) {
    var M = MOVES[action];
    if (!M) return Promise.resolve({ state: "refused", noTitle: "Not moved", text: "Nothing changed on MFL.", reason: "That move isn’t available" });
    if (!token()) return Promise.resolve({ state: "refused", noTitle: M.no, text: "Nothing was sent to MFL.", reason: "Not signed in" });
    var key = newKey();
    return post(cfg, "/roster-workbench/action", { action: action, league_id: String(cfg.leagueId), season: String(cfg.season), franchise_id: fid, player_id: String(pid) }, key).then(function (r) {
      var b = r.body || {}, base = { key: key, okTitle: M.ok, noTitle: M.no, action: action };
      if (r.ok && b.ok && b.verification && b.verification.ok) return Object.assign(base, { state: "confirmed", text: "Confirmed on MFL." + balanceText(b) });   // Keith 2026-11-26: short; not the worker's message
      if (r.ok && (b.error_code === "MFL_WRITE_UNCONFIRMED" || (b.ok && !(b.verification && b.verification.ok)))) return Object.assign(base, { state: "unconfirmed", title: "Sent, not confirmed", text: "Not confirmed. Check MFL." });
      var o = root.UPS2027.format.writeOutcome(r);
      if (o.kind === "unsure") return Object.assign(base, unsureMove());
      return Object.assign(base, { state: "refused", text: o.kind === "failed" ? "Nothing was sent to MFL." : "Nothing changed on MFL.", reason: o.reason });
    }, function (e) {
      if (e && e.local) return { state: "refused", text: "Nothing was sent to MFL.", reason: String(e.message || e), key: key, okTitle: M.ok, noTitle: M.no };
      return Object.assign(unsureMove(), { key: key, okTitle: M.ok, noTitle: M.no });
    });
    function unsureMove() { return { state: "unconfirmed", title: "Couldn’t confirm the move", text: root.UPS2027.format.UNSURE }; }
  }

  // ---- Trades v1 (Keith 2026-11-26): the classic app's routes (site/m/views/trade.js), two-team offers only ----
  function signed(p) { var o = p || {}; o[SESSION] = token(); return o; }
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
  // Lineup impact reads (no sign-in): MFL's projections for one week. (Season points come from the finished weeks, lib/tabviews.js seasonTable.)
  function weekProj(cfg, w) { return getJson(address(cfg, "/api/mfl-export", { TYPE: "projectedScores", YEAR: cfg.season, W: w, JSON: 1 })); }
  // Scores R15 (Keith 2026-11-28): MFL's live scoring for one week (every team's starters, points and game clock), the read the current phone app's scoreboard makes
  function liveScoring(cfg, w) { return getJsonTimed(address(cfg, "/api/mfl-export", { TYPE: "liveScoring", YEAR: cfg.season, W: w, DETAILS: 1, JSON: 1 }), cfg); }
  // Scores R15 (Keith 2026-11-28): the stat lines behind one player's points for a week (MFL's Detailed Results, as the current app's scoreboard reads it)
  function detailed(cfg, pid, w) { return getJson(address(cfg, "/api/mfl-detailed", { YEAR: cfg.season, P: pid, W: w })); }
  // Scores batch A (Keith 2026-11-28 "A"): each NFL game's score for the week, and the league's head-to-head records
  function nflSchedule(cfg, w) { return getJsonTimed(address(cfg, "/api/mfl-export", { TYPE: "nflSchedule", YEAR: cfg.season, W: w, JSON: 1 }), cfg); }
  function standings(cfg) { return getJson(address(cfg, "/api/mfl-export", { TYPE: "leagueStandings", YEAR: cfg.season, JSON: 1 })); }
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
  // Several groups in ONE request (Keith 2026-12-04, "Submit all"): each round written with REPLACE=1 for that group only, in round order; groups not
  // listed are left alone. The worker reads MFL back afterwards; re-sending the same plan is safe (REPLACE makes it idempotent).
  function bidPlan(cfg, fid, rounds) {
    var key = newKey();
    return post(cfg, "/api/waivers/bbid-plan", { franchise_id: fid, rounds: rounds.map(function (r) { return { round: r.round, picks: r.picks }; }) }, key, { YEAR: cfg.season }).then(function (r) { return keyed(r, key); });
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
  // #1572 review 2: ONLY these exact statuses mean "held for the commissioner". The worker returns none of them today (owner writes post to MFL
  // at once); the final server permissions decide the real name, and this list is updated with them. Anything else that isn't an import_ status
  // is a refusal (e.g. offer_not_pending, approval_denied), never shown as pending.
  var PENDING = { pending_commish_approval: true, pending_approval: true };
  function contractWrite(cfg, fid, route, payload, statusOk) {
    if (cfg && cfg.contractWrites === false) return Promise.resolve({ state: "refused", reason: "Use Front Office for now" });   // R33: the Beta sends no contract write
    if (!token()) return Promise.resolve({ state: "refused", reason: "Not signed in" });
    if (!payload || Number(payload.dry_run) !== 0 || pad4(payload.franchise_id) !== fid) return Promise.resolve({ state: "refused", reason: "Not your player" });
    var key = newKey();
    return post(cfg, route, payload, key, { YEAR: cfg.season }).then(function (r) {
      var b = r.body || {}, st = String(b.status || ""), d = b.details || {};
      var why = plain(d.reason || d.message || b.reason || b.error || b.message || st);
      // #1572: a submission held for the commissioner is PENDING, never "done" and never "refused" (the worker has no such state today; if the
      // final permissions add one, the owner sees it waiting, and nothing is read back as confirmed)
      if (r.ok && PENDING[st] === true) return { state: "pending", text: "Sent for the commissioner’s approval. It isn’t on MFL yet.", key: key, status: st };
      if (!r.ok || !/^(import_ok|import_no_change|verify_unavailable)/.test(st)) return { state: "refused", reason: why, key: key, status: st };
      return contractOnMfl(cfg, fid, payload.player_id).then(function (c) {
        if (!c) return { state: "unconfirmed", text: "MFL doesn’t show him on your team.", key: key, status: st };
        var same = statusOk(c.contractStatus) && c.contractYear === Number(payload.contract_year) && c.salary === Number(payload.salary) &&
          c.contractInfo.replace(/\s+/g, "") === String(payload.contract_info).replace(/\s+/g, "");
        return same ? { state: "confirmed", text: "Confirmed on MFL.", key: key, status: st, mfl: c } : { state: "different", text: "MFL has a different contract. MFL’s is shown.", key: key, status: st, mfl: c };
      }, function (e) { return { state: "unconfirmed", text: "Sent, but not confirmed. Check MFL.", key: key, status: st }; });
    }, function (e) { return { state: "unconfirmed", text: "Check MFL before trying again.", key: key }; });
  }
  // #1572: the worker adds -FL / -BL to a loaded 2-year extension sent with a plain Ext2 status; MFL holding that suffix is the contract that was sent
  function extStatusOk(sent) { var x = String(sent || ""); return function (st) { return st === x || (/-Ext2$/i.test(x) && (st === x + "-FL" || st === x + "-BL")); }; }
  function extend(cfg, fid, payload) { return contractWrite(cfg, fid, "/commish-contract-update", payload, extStatusOk(payload && payload.contract_status)); }
  // Contracts R17c (Keith 2026-11-29 "Next"): an MYM through the classic route (/offer-mym; the worker checks the 14-day window and the 4-per-season cap)
  function mym(cfg, fid, payload) { return contractWrite(cfg, fid, "/offer-mym", payload, function (st) { return /^(Vet|Rookie)-MYM$/.test(st); }); }
  // ---- Owner extension (#1577; only where config.ownerExtension is true): the WORKER prices, checks and applies an owner's own extension where
  // it is switched on for the league. The page shows the worker's terms only and echoes back the exact contract the owner was shown (the worker
  // refuses any other: terms_changed). The worker owns idempotency here: one claim per player and season, an identical repeat is answered from
  // the claim. So this path has no page hold and no MFL read-back of its own. A reply that never arrives is { status: "no_answer" }: the page
  // then reads extensionStatus, never sends again.
  // options -> { enabled: false } (switched off, an older worker without the route, no sign-in, offline: the page keeps its own Extend)
  //         -> { enabled: true, eligible, options, reason, detail, run } (only on the worker's explicit enabled: true)
  function oxParams(cfg, fid, pid) { return signed({ YEAR: cfg.season, franchise_id: pad4(fid), player_id: String(pid == null ? "" : pid) }); }
  function oxReply(r) { var b = r && r.body; return b && typeof b === "object" && b.status ? Object.assign({}, b, { http: r.status }) : { status: "no_answer", http: r ? r.status : 0 }; }
  function extensionOptions(cfg, fid, pid) {
    if (viewOnly(cfg) || !token()) return Promise.resolve({ enabled: false });
    return getJson(address(cfg, "/api/contracts/extension-options", oxParams(cfg, fid, pid))).then(function (r) {
      var b = r.body && typeof r.body === "object" ? r.body : {};
      if (b.enabled !== true) return { enabled: false };
      if (r.status !== 200 || !b.ok) return { enabled: true, eligible: false, options: [], reason: String(b.reason || "unavailable"), detail: plain(b.message) || "Couldn’t load the options. Nothing was changed." };
      return b;
    }, function () { return { enabled: false, offline: true }; });
  }
  // req: { option: "ext1" | "ext2" | "ext2-loaded", y2 (loaded only), expected: the contract text the owner confirmed }
  function extensionSend(cfg, fid, pid, req) {
    if (viewOnly(cfg)) return Promise.resolve({ status: "refused", reason: "view_only", message: "This review copy can’t send anything." });
    if (!token()) return Promise.resolve({ status: "refused", reason: "unauthenticated", message: "Not signed in." });
    var o = String((req && req.option) || ""), body = { franchise_id: pad4(fid), player_id: String(pid), option: o, expected_contract_info: String((req && req.expected) || "") };
    if (o === "ext2-loaded") body.y2 = Number(req.y2) || 0;
    var key = newKey();
    return post(cfg, "/api/contracts/extension", body, key, { YEAR: cfg.season }).then(function (r) { return keyed(oxReply(r), key); }, function () { return { status: "no_answer", key: key }; });
  }
  // the worker's record for this player this season; it reads MFL again for an unconfirmed one and never sends anything
  function extensionStatus(cfg, fid, pid) {
    if (!token()) return Promise.resolve({ status: "no_answer" });
    return getJson(address(cfg, "/api/contracts/extension-status", oxParams(cfg, fid, pid))).then(oxReply, function () { return { status: "no_answer" }; });
  }
  // ---- Owner MYM (#1607; only where config.ownerMym is true): the same contract as the owner extension above. The worker decides eligibility
  // and the 2- and 3-year terms, claims the player once per season and applies the MYM to MFL; the page echoes the exact contract it showed.
  function mymOptions(cfg, fid, pid) {
    if (viewOnly(cfg) || !token()) return Promise.resolve({ enabled: false });
    return getJson(address(cfg, "/api/contracts/mym-options", oxParams(cfg, fid, pid))).then(function (r) {
      var b = r.body && typeof r.body === "object" ? r.body : {};
      if (b.enabled !== true) return { enabled: false };
      if (r.status !== 200 || !b.ok) return { enabled: true, eligible: false, options: [], reason: String(b.reason || "unavailable"), detail: plain(b.message) || "Couldn’t load the options. Nothing was changed." };
      return b;
    }, function () { return { enabled: false, offline: true }; });
  }
  // The signed-in owner's own limits (Team › Contracts header; Keith 2026-12-09, #1715): MYMs used, tags used by Offense and Defense/ST, restructures used
  // through the contract deadline, each with its own status ("ok" | "unavailable" | "not_applicable"). A read only. Resolves to { state: "ok", data } or
  // { state: "error" }: any other answer (not signed in, another team, a refusal, no answer) is "error" and the page says "Not available".
  function ownerUsage(cfg, fid) {
    if (viewOnly(cfg) || !token()) return Promise.resolve({ state: "error", error: "not signed in" });
    return getJson(address(cfg, "/api/contracts/usage", oxParams(cfg, fid, ""))).then(function (r) {
      var b = r.body && typeof r.body === "object" ? r.body : null;
      if (r.status !== 200 || !b || b.ok !== true || !b.mym || !b.tags || !b.restructures || String(b.franchise_id) !== pad4(fid)) return { state: "error", error: "no usable answer" };
      return { state: "ok", data: b, at: Date.now() };
    }, function () { return { state: "error", error: "no answer" }; });
  }
  // req: { option: "mym2" | "mym3", expected: the contract text the owner confirmed }
  function mymSend(cfg, fid, pid, req) {
    if (viewOnly(cfg)) return Promise.resolve({ status: "refused", reason: "view_only", message: "This review copy can’t send anything." });
    if (!token()) return Promise.resolve({ status: "refused", reason: "unauthenticated", message: "Not signed in." });
    var body = { franchise_id: pad4(fid), player_id: String(pid), option: String((req && req.option) || ""), expected_contract_info: String((req && req.expected) || "") };
    var key = newKey();
    return post(cfg, "/api/contracts/mym", body, key, { YEAR: cfg.season }).then(function (r) { return keyed(oxReply(r), key); }, function () { return { status: "no_answer", key: key }; });
  }
  function mymStatus(cfg, fid, pid) {
    if (!token()) return Promise.resolve({ status: "no_answer" });
    return getJson(address(cfg, "/api/contracts/mym-status", oxParams(cfg, fid, pid))).then(oxReply, function () { return { status: "no_answer" }; });
  }
  root.UPS2027.submit = { balanceText: balanceText, setHold: setHold, held: held, extensionOptions: extensionOptions, extensionSend: extensionSend, extensionStatus: extensionStatus, mymOptions: mymOptions, ownerUsage: ownerUsage, mymSend: mymSend, mymStatus: mymStatus, extStatusOk: extStatusOk, token: token, signOut: signOut, whoami: whoami, lineup: lineup, weekCheck: weekCheck, rosterMove: rosterMove, extend: extend, mym: mym, contractOnMfl: contractOnMfl, teamContracts: teamContracts, mflStarters: mflStarters,
    trades: { offers: tradeOffers, assets: tradeAssets, lock: tradeLock, rosterIds: rosterIds, check: tradeCheck, action: tradeAction, create: tradeCreate,
      threeList: threeList, threeCreate: threeCreate, threeCancel: threeCancel, threeRecheck: threeRecheck, threeRespond: threeRespond, threeDetail: threeDetail, counter: tradeCounter, weekProj: weekProj, liveScoring: liveScoring, detailed: detailed, nflSchedule: nflSchedule, standings: standings },
    waivers: { state: waiverState, availability: waiverAvail, pending: waiverPending, hotCold: hotCold, freeAgents: freeAgents, bid: bidGroup, bidPlan: bidPlan, add: addNow } };
})(window);
