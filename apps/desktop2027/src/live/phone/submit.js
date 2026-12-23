// COPY, do not edit: the released phone app's submit.js at 6180ab9d, without its comments. Made by tests/live_phone_copy.check.mjs --write.
// source sha256 c15a42963537ad39557c048e67e4e28e0198487de8d1fa565437b4f1964c2557
/* eslint-disable */
export default function install(self) {
const window = self, globalThis = self, module = undefined, require = undefined, UPS2027 = (self.UPS2027 = self.UPS2027 || {});
(function (root) {
  "use strict";
  var KEY = "ups_mfl_user_id", SESSION = "MFL_USER_ID";
  var captured = "";
  (function capture() {
    try {
      var u = new URL(root.location.href);
      var parts = u.hash.replace(/^#/, "").split("&"), fromHash = "", seen = false, kept = [];
      for (var i = 0; i < parts.length; i++) {
        if (parts[i].indexOf(SESSION + "=") === 0) {
          if (!seen) { seen = true; try { fromHash = decodeURIComponent(parts[i].slice(SESSION.length + 1).replace(/\+/g, " ")).trim(); } catch (e) { fromHash = ""; } }
        } else if (parts[i]) kept.push(parts[i]);
      }
      var inHash = kept.length !== parts.filter(function (x) { return x; }).length;
      var t = u.searchParams.has(SESSION) ? String(u.searchParams.get(SESSION) || "").trim() : fromHash;
      if (!t) return;
      captured = t;
      try { root.localStorage.setItem(KEY, t); } catch (e) {   }
      u.searchParams.delete(SESSION);
      var hash = inHash ? (kept.length ? "#" + kept.join("&") : "") : u.hash;
      root.history.replaceState(null, "", u.pathname + u.search + hash);
    } catch (e) {   }
  })();
  function token() { try { return root.localStorage.getItem(KEY) || captured; } catch (e) { return captured; } }
  function signOut() { captured = ""; try { root.localStorage.removeItem(KEY); } catch (e) {   } }
  function pad4(x) { var s = String(x == null ? "" : x).trim(); return s ? ("0000" + s).slice(-4) : ""; }
  function arr(x) { return x == null ? [] : Array.isArray(x) ? x : [x]; }
  function plain(v) { var x = String(v == null ? "" : v).trim(); if (/^HTTP\s*\d+$/i.test(x) || /^\d+$/.test(x)) return ""; if (/^[A-Za-z0-9_.:-]+$/.test(x) && (/_/.test(x) || /^[A-Z0-9]+$/.test(x))) return ""; return x; }
  function address(cfg, path, params) {
    var u = new URL(String(cfg.workerBase).replace(/\/+$/, "") + path);
    u.searchParams.set("L", String(cfg.leagueId));
    Object.keys(params || {}).forEach(function (k) { if (params[k] != null && params[k] !== "") u.searchParams.set(k, String(params[k])); });
    return u.toString();
  }
  function viewOnly(cfg) { var c = cfg || root.UPS2027_CONFIG; return !!(c && c.writes === false); }
  var holdFn = null;
  function setHold(fn) { holdFn = typeof fn === "function" ? fn : null; }
  function held() { if (!holdFn) return false; try { return holdFn() !== false; } catch (e) { return true; } }
  function send(url, opts) {
    function no(m) { var e = new Error(m); e.local = true; return Promise.reject(e); }
    if (viewOnly() && String((opts && opts.method) || "GET").toUpperCase() !== "GET") return no("View-only copy: nothing was sent");
    if (held() && String((opts && opts.method) || "GET").toUpperCase() !== "GET") return no("Saved copy on screen: nothing was sent");
    return root.connect(url, opts);
  }
  function readJson(r) { return r.text().then(function (t) { var j = null; try { j = JSON.parse(t); } catch (e) { j = null; } return { status: r.status, ok: r.ok, body: j, ledger: r.headers.get("x-ups-ledger-state") || "" }; }); }
  function getJson(url) { return send(url, { method: "GET", mode: "cors", credentials: "omit", cache: "no-store", redirect: "error" }).then(readJson); }
  var READ_LIMIT_MS = 20000;
  function getJsonTimed(url, cfg) {
    var ms = cfg && cfg.readLimitMs != null ? Number(cfg.readLimitMs) : READ_LIMIT_MS;
    var ctl = typeof AbortController === "function" ? new AbortController() : null, timer = null;
    var limit = new Promise(function (res, rej) { timer = setTimeout(function () { if (ctl) ctl.abort(); rej(new Error("Timed out")); }, ms); });
    var read = send(url, { method: "GET", mode: "cors", credentials: "omit", cache: "no-store", redirect: "error", signal: ctl ? ctl.signal : undefined }).then(readJson);
    return Promise.race([read, limit]).then(function (r) { clearTimeout(timer); return r; }, function (e) { clearTimeout(timer); throw e; });
  }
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
  function mflStarters(cfg, week, fid) {
    var p = { TYPE: "weeklyResults", YEAR: cfg.season, W: week, JSON: 1 }; p._ = Date.now();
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
  var WRITES = ["/api/submit-lineup", "/roster-workbench/action", "/api/trades/proposals", "/api/trades/proposals/action", "/api/trades/compliance-preview",
    "/api/trades/3way", "/api/trades/3way/cancel", "/api/trades/3way/recheck", "/api/trades/3way/respond",
    "/api/waivers/bbid-plan", "/api/waivers/fcfs",
    "/commish-contract-update", "/offer-mym",
    "/api/contracts/extension", "/api/contracts/mym"];
  function post(cfg, route, bodyObj, key, params) {
    function no(m) { var e = new Error(m); e.local = true; return Promise.reject(e); }
    if (viewOnly(cfg)) return no("View-only copy: nothing was sent");
    if (held()) return no("Saved copy on screen: nothing was sent");
    var t = token();
    if (WRITES.indexOf(route) < 0 || !t) return no(!t ? "Not signed in" : "Unknown write");
    var p = Object.assign({}, params || {}); p[SESSION] = t;
    return send(address(cfg, route, p), {
      method: "POST", mode: "cors", credentials: "omit", cache: "no-store", redirect: "error",
      headers: cfg.idempotencyHeader === false ? { "Content-Type": "application/json" } : { "Content-Type": "application/json", "Idempotency-Key": key }, body: JSON.stringify(bodyObj),
    }).then(readJson);
  }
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
        if (/^week_(unverified|changed)$/.test(String(b.code || ""))) return Object.assign({ code: b.code, reason: plain(why), key: key }, NOT_SENT);
        var o = root.UPS2027.format.writeOutcome(r);
        if (b.code === "write_uncertain" || o.kind === "unsure") return unsure(key, week, b.why || "The UPS server didn’t give a clear answer.", b.commish_alerted);
        return { state: "refused", title: "Lineup NOT submitted", text: "Your lineup on MFL is unchanged.", reason: (o.kind === "failed" ? o.reason : root.UPS2027.format.ownerSentence(why)) || "No reason was given. Check MFL before you try again.", key: key };
      }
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
  var MOVES = { deactivate_ir: { ok: "Moved to IR", no: "Not moved to IR" }, activate_ir: { ok: "Activated from IR", no: "Not activated" },
    demote_taxi: { ok: "Moved to the taxi squad", no: "Not moved to taxi" }, promote_taxi: { ok: "Promoted from taxi", no: "Not promoted" },
    drop_player: { ok: "Player dropped", no: "Not dropped" } };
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
      if (r.ok && b.ok && b.verification && b.verification.ok) return Object.assign(base, { state: "confirmed", text: "Confirmed on MFL." + balanceText(b) });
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
  function signed(p) { var o = p || {}; o[SESSION] = token(); return o; }
  function keyed(r, key) { r.key = key; return r; }
  function tradeOffers(cfg, fid) {
    if (!token()) return Promise.resolve({ ok: false, status: 401, body: null });
    return getJson(address(cfg, "/api/trades/proposals", signed({ YEAR: cfg.season, franchise_id: fid, _: Date.now() })));
  }
  function tradeAssets(cfg, fid) { return getJson(address(cfg, "/api/franchise-assets", { YEAR: cfg.season, fid: fid })); }
  function tradeLock(cfg) { return getJson(address(cfg, "/api/league-events", { season: cfg.season })); }
  function rosterIds(cfg, fid) {
    var p = { TYPE: "rosters", YEAR: cfg.season, FRANCHISE: fid, JSON: 1 }; p._ = Date.now();
    return getJson(address(cfg, "/api/mfl-export", p)).then(function (r) {
      if (!r.ok || !r.body || !r.body.rosters) throw new Error("MFL’s roster couldn’t be read back");
      var ids = [];
      arr(r.body.rosters.franchise).forEach(function (f) { if (pad4(f.id) === fid) arr(f.player).forEach(function (x) { ids.push(String(x.id)); }); });
      return ids;
    });
  }
  function tradeCheck(cfg, fid, movements) {
    var key = newKey();
    return post(cfg, "/api/trades/compliance-preview", { league_id: String(cfg.leagueId), season: String(cfg.season), from_franchise_id: fid, movements: movements }, key).then(function (r) { return keyed(r, key); });
  }
  var VERBS = ["accept", "reject", "revoke", "preview", "ack_cap"];
  function tradeAction(cfg, fid, verb, tradeId, message) {
    if (VERBS.indexOf(verb) < 0) return Promise.reject(new Error("Unknown trade action"));
    var key = newKey();
    return post(cfg, "/api/trades/proposals/action", { action: verb, trade_id: String(tradeId), league_id: String(cfg.leagueId), franchise_id: fid, acting_franchise_id: fid, year: String(cfg.season), message: String(message || "").slice(0, 2000) }, key).then(function (r) { return keyed(r, key); });
  }
  function tradeCreate(cfg, body, capAck) {
    var key = newKey(), b = Object.assign({}, body);
    if (capAck) b.cap_ack = { signature: String(capAck) };
    return post(cfg, "/api/trades/proposals", b, key).then(function (r) { return keyed(r, key); });
  }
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
  function weekProj(cfg, w) { return getJson(address(cfg, "/api/mfl-export", { TYPE: "projectedScores", YEAR: cfg.season, W: w, JSON: 1 })); }
  function liveScoring(cfg, w) { return getJsonTimed(address(cfg, "/api/mfl-export", { TYPE: "liveScoring", YEAR: cfg.season, W: w, DETAILS: 1, JSON: 1 }), cfg); }
  function detailed(cfg, pid, w) { return getJson(address(cfg, "/api/mfl-detailed", { YEAR: cfg.season, P: pid, W: w })); }
  function nflSchedule(cfg, w) { return getJsonTimed(address(cfg, "/api/mfl-export", { TYPE: "nflSchedule", YEAR: cfg.season, W: w, JSON: 1 }), cfg); }
  function standings(cfg) { return getJson(address(cfg, "/api/mfl-export", { TYPE: "leagueStandings", YEAR: cfg.season, JSON: 1 })); }
  function threeDetail(cfg, fid, id) { if (!token()) return Promise.resolve({ ok: false, status: 401, body: null }); return getJson(address(cfg, "/api/trades/3way", threeParams(cfg, fid, { id: String(id), _: Date.now() }))); }
  function tradeCounter(cfg, fid, tradeId, body) {
    var key = newKey();
    return post(cfg, "/api/trades/proposals/action", { action: "COUNTER", trade_id: String(tradeId), league_id: String(cfg.leagueId), season: String(cfg.season), year: String(cfg.season),
      franchise_id: fid, acting_franchise_id: fid, message: body.message || "",
      counter_offer: { from_franchise_id: fid, to_franchise_id: body.to_franchise_id, payload: body.payload, message: body.message || "" } }, key).then(function (r) { return keyed(r, key); });
  }
  function threeRespond(cfg, fid, id, action) { return threePost(cfg, fid, "/api/trades/3way/respond", { id: String(id), action: action === "accept" ? "accept" : "decline", acting_franchise_id: fid }); }
  function threeRecheck(cfg, fid, id) { return threePost(cfg, fid, "/api/trades/3way/recheck", { id: String(id), acting_franchise_id: fid }); }
  function waiverState(cfg) { return getJson(address(cfg, "/api/waivers/state", token() ? signed({ YEAR: cfg.season }) : { YEAR: cfg.season })); }
  function waiverAvail(cfg) { return getJson(address(cfg, "/api/waivers/availability", { YEAR: cfg.season })); }
  function waiverPending(cfg) {
    if (!token()) return Promise.resolve({ ok: false, status: 401, body: null });
    return getJson(address(cfg, "/api/waivers/pending", signed({ YEAR: cfg.season, _: Date.now() })));
  }
  function hotCold(cfg) { return getJson(address(cfg, "/api/hot-cold", { YEAR: cfg.season })); }
  function freeAgents(cfg) { return getJson(address(cfg, "/api/mfl-export", { TYPE: "freeAgents", YEAR: cfg.season, JSON: 1 })); }
  function bidGroup(cfg, fid, round, picks) {
    var key = newKey();
    return post(cfg, "/api/waivers/bbid-plan", { franchise_id: fid, rounds: [{ round: round, picks: picks }] }, key, { YEAR: cfg.season }).then(function (r) { return keyed(r, key); });
  }
  function bidPlan(cfg, fid, rounds) {
    var key = newKey();
    return post(cfg, "/api/waivers/bbid-plan", { franchise_id: fid, rounds: rounds.map(function (r) { return { round: r.round, picks: r.picks }; }) }, key, { YEAR: cfg.season }).then(function (r) { return keyed(r, key); });
  }
  function addNow(cfg, fid, addPid, dropPids) {
    var key = newKey();
    return post(cfg, "/api/waivers/fcfs", { franchise_id: fid, add_pid: String(addPid), drop_pids: dropPids || [] }, key, { YEAR: cfg.season }).then(function (r) { return keyed(r, key); });
  }
  root.UPS2027 = root.UPS2027 || {};
  function contractOnMfl(cfg, fid, pid) {
    var p = { TYPE: "rosters", YEAR: cfg.season, FRANCHISE: fid, JSON: 1 }; p._ = Date.now();
    return getJson(address(cfg, "/api/mfl-export", p)).then(function (r) {
      if (!r.ok || !r.body || !r.body.rosters) throw new Error("MFL’s roster couldn’t be read back");
      var hit = null;
      arr(r.body.rosters.franchise).forEach(function (f) { if (pad4(f.id) === fid) arr(f.player).forEach(function (x) { if (String(x.id) === String(pid)) hit = x; }); });
      return hit ? { salary: Number(hit.salary), contractYear: Number(hit.contractYear), contractStatus: String(hit.contractStatus || ""), contractInfo: String(hit.contractInfo || "") } : null;
    });
  }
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
  var PENDING = { pending_commish_approval: true, pending_approval: true };
  function contractWrite(cfg, fid, route, payload, statusOk) {
    if (cfg && cfg.contractWrites === false) return Promise.resolve({ state: "refused", reason: "Use Front Office for now" });
    if (!token()) return Promise.resolve({ state: "refused", reason: "Not signed in" });
    if (!payload || Number(payload.dry_run) !== 0 || pad4(payload.franchise_id) !== fid) return Promise.resolve({ state: "refused", reason: "Not your player" });
    var key = newKey();
    return post(cfg, route, payload, key, { YEAR: cfg.season }).then(function (r) {
      var b = r.body || {}, st = String(b.status || ""), d = b.details || {};
      var why = plain(d.reason || d.message || b.reason || b.error || b.message || st);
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
  function extStatusOk(sent) { var x = String(sent || ""); return function (st) { return st === x || (/-Ext2$/i.test(x) && (st === x + "-FL" || st === x + "-BL")); }; }
  function extend(cfg, fid, payload) { return contractWrite(cfg, fid, "/commish-contract-update", payload, extStatusOk(payload && payload.contract_status)); }
  function mym(cfg, fid, payload) { return contractWrite(cfg, fid, "/offer-mym", payload, function (st) { return /^(Vet|Rookie)-MYM$/.test(st); }); }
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
  function extensionSend(cfg, fid, pid, req) {
    if (viewOnly(cfg)) return Promise.resolve({ status: "refused", reason: "view_only", message: "This review copy can’t send anything." });
    if (!token()) return Promise.resolve({ status: "refused", reason: "unauthenticated", message: "Not signed in." });
    var o = String((req && req.option) || ""), body = { franchise_id: pad4(fid), player_id: String(pid), option: o, expected_contract_info: String((req && req.expected) || "") };
    if (o === "ext2-loaded") body.y2 = Number(req.y2) || 0;
    var key = newKey();
    return post(cfg, "/api/contracts/extension", body, key, { YEAR: cfg.season }).then(function (r) { return keyed(oxReply(r), key); }, function () { return { status: "no_answer", key: key }; });
  }
  function extensionStatus(cfg, fid, pid) {
    if (!token()) return Promise.resolve({ status: "no_answer" });
    return getJson(address(cfg, "/api/contracts/extension-status", oxParams(cfg, fid, pid))).then(oxReply, function () { return { status: "no_answer" }; });
  }
  function mymOptions(cfg, fid, pid) {
    if (viewOnly(cfg) || !token()) return Promise.resolve({ enabled: false });
    return getJson(address(cfg, "/api/contracts/mym-options", oxParams(cfg, fid, pid))).then(function (r) {
      var b = r.body && typeof r.body === "object" ? r.body : {};
      if (b.enabled !== true) return { enabled: false };
      if (r.status !== 200 || !b.ok) return { enabled: true, eligible: false, options: [], reason: String(b.reason || "unavailable"), detail: plain(b.message) || "Couldn’t load the options. Nothing was changed." };
      return b;
    }, function () { return { enabled: false, offline: true }; });
  }
  function ownerUsage(cfg, fid) {
    if (viewOnly(cfg) || !token()) return Promise.resolve({ state: "error", error: "not signed in" });
    return getJson(address(cfg, "/api/contracts/usage", oxParams(cfg, fid, ""))).then(function (r) {
      var b = r.body && typeof r.body === "object" ? r.body : null;
      if (r.status !== 200 || !b || b.ok !== true || !b.mym || !b.tags || !b.restructures || String(b.franchise_id) !== pad4(fid)) return { state: "error", error: "no usable answer" };
      return { state: "ok", data: b, at: Date.now() };
    }, function () { return { state: "error", error: "no answer" }; });
  }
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
}
