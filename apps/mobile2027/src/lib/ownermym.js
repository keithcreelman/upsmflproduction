/* UPS 2.0 owner MYM through the worker (off-season plan item 2, #1503; worker #1607, switched on per league by #1609). LIVE TARGETS ONLY, and only where
   config.ownerMym is true. Where the worker answers enabled: true for this league, it decides everything: whether the player can be given a
   Mid-Year Multi now (§C3: 1-year contract, the 14-day window, the reacquisition cooldown, the 4-per-season cap, tags), the terms of the 2- and
   3-year options (same salary, flat, GTD per §D1), and it applies the MYM to MFL itself, once per player per season. This file shows only what the
   worker says, lets the owner pick and confirm the exact contract, sends that contract text back (the worker refuses any other: terms_changed),
   and shows the worker's answer. Modeled on lib/ownerext.js (owner extension, #1577); no network code of its own (lib/submit.js sends; app.js
   wires the taps). Where the worker says enabled: false, has no such route or can't be reached, MYM stays exactly as it was (lib/contracts_hub.js).
   A reply that never arrives is "no answer": the page then offers Check status (a read), never a second send. */
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(root, req ? require("./format.js") : root.UPS2027.format);
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.ownerMym = api; }
})(typeof self !== "undefined" ? self : this, function (root, F) {
  "use strict";
  var esc = F.esc;
  var KEYS = ["mym2", "mym3"];
  function s(v) { return v == null ? "" : String(v).trim(); }
  function fresh() { return { probe: {}, want: null, sheet: null, sending: {}, sent: {} }; }
  function on(S) { return !!(S && S.omOn && S.om); }
  function mine(S, p) { return !!(S.me && S.me.signedIn && p && S.me.fid === p.franchiseId); }
  function optionOf(res, key) { return ((res && res.options) || []).filter(function (o) { return o && o.key === key; })[0] || null; }
  function byYear(t) {
    var b = t && t.salary_by_year, out = [];
    if (b && typeof b === "object") Object.keys(b).sort(function (a, c) { return Number(a) - Number(c); }).forEach(function (k) { out.push(Number(b[k])); });
    if (out.length) return out;
    var re = /Y(\d+)\s*-\s*([0-9]+(?:\.[0-9]+)?)K/gi, m;
    while ((m = re.exec(s(t && t.contract_info)))) out[Number(m[1]) - 1] = Math.round(Number(m[2]) * 1000);
    return out;
  }
  // The exact contract the owner confirms: the worker's own terms for the chosen option. null when no valid choice is made.
  function chosen(X) {
    if (!X || !X.res || KEYS.indexOf(X.opt) < 0) return null;
    var o = optionOf(X.res, X.opt), t = o && o.terms;
    if (!t || !s(t.contract_info)) return null;
    return { option: X.opt, expected: s(t.contract_info), status: s(t.status), length: Number(t.contract_length || t.years), tcv: Number(t.tcv), gtd: Number(t.gtd), years: byYear(t) };
  }

  // ---- drawing ----
  function yearsLine(season, ys) { return ys.map(function (v, i) { return (season + i) + " " + F.money(v); }).join(" · "); }
  function head(title) {
    return '<div class="layer"><div class="scrim" data-act="omno"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="Mid-Year Multi" tabindex="-1"><div class="grab"></div>' +
      '<div class="top"><h3>' + esc(title) + '</h3><button class="btn" data-act="omno">Close</button></div>';
  }
  function choices(S, X) {
    var season = Number(S.model.season), res = X.res;
    return '<div class="lbl">Choose</div><div class="cxopts" role="group" aria-label="MYM length">' + KEYS.map(function (k) {
      var o = optionOf(res, k); if (!o) return "";
      var t = o.terms || {};
      return '<button class="cxopt" data-act="omopt" data-v="' + k + '" aria-pressed="' + (X.opt === k) + '"><b>' + (k === "mym3" ? "3 years" : "2 years") + "</b> " + esc(s(t.status)) +
        "<span>" + esc(yearsLine(season, byYear(t))) + "</span><span>Total " + esc(F.money(t.tcv)) + " · Guaranteed " + esc(F.money(t.gtd)) + "</span></button>";
    }).join("") + "</div>" + (res.mym_max ? '<div class="ex">' + esc("MYMs used this season: " + (Number(res.mym_used) || 0) + " of " + res.mym_max + ". This one would be " + ((Number(res.mym_used) || 0) + 1) + ".") + "</div>" : "");
  }
  function contractRows(S, c) {
    var season = Number(S.model.season);
    var rows = [["Contract type", c.status], ["Years", String(c.length)]];
    c.years.forEach(function (v, i) { rows.push([String(season + i), F.money(v)]); });
    rows.push(["Total value", F.money(c.tcv)], ["Guaranteed", F.money(c.gtd)]);
    return '<div class="card">' + rows.map(function (r) { return '<div class="cxo"><span>' + esc(r[0]) + "</span><span><b>" + esc(r[1]) + "</b></span></div>"; }).join("") + "</div>";
  }
  var RESULT = {
    applied: "MYM done", unconfirmed: "Sent, not confirmed", in_progress: "Already being processed", already_mym: "Already has a MYM",
    refused: "No MYM given", mfl_refused: "No MYM given", none: "Not received yet", no_check: "Couldn’t check",
  };
  function sheet(S) {
    var X = S.om && S.om.sheet, p = X && S.model && S.model.byId[X.pid];
    if (!X || !p) return "";
    if (!mine(S, p)) return head("Mid-Year Multi") + '<div class="ex">Only his owner can give him a Mid-Year Multi.</div></div></div>';
    var out = head("MYM " + p.name) + '<div class="ex">Now: ' + esc(s(p.type) || "Contract") + " · " + (p.years || 0) + (p.years === 1 ? " year left" : " years left") + " · " + esc(F.money(p.salary)) + " this season</div>";
    if (X.step === "loading") return out + '<div class="ex" aria-busy="true">Checking his Mid-Year Multi…</div></div></div>';
    if (X.step === "result") {
      var r = X.result || {}, bad = r.kind === "refused" || r.kind === "mfl_refused";
      return out + '<div class="card" role="status"><b' + (bad ? ' class="cxerr"' : "") + ">" + esc(RESULT[r.kind] || "No MYM given") + "</b>" + (r.text ? '<div class="ex">' + esc(r.text) + "</div>" : "") + "</div>" +
        (r.check ? '<button class="btn pri blk" data-act="omchk"' + (X.checking ? " disabled" : "") + ">" + (X.checking ? "Checking…" : "Check status") + "</button>" : "") +
        (r.again ? '<button class="btn blk" data-act="omagain">See the options</button>' : "") +
        '<button class="btn blk" data-act="omno">Done</button></div></div>';
    }
    // Keith 2026-12-08: a sheet left open past the cutoff says "Closed" and offers nothing to send (the worker still decides every send)
    if (!X.busy && X.step !== "sending" && S.cxUi && S.cxUi.closedNow && S.cxUi.closedNow(S, p, "mym")) return out + '<div class="card" role="status"><b>Closed</b></div></div></div>';
    var res = X.res || {};
    if (!res.eligible) return out + '<div class="card"><b>Can’t be given a MYM now.</b>' + (s(res.detail) ? '<div class="ex">' + esc(res.detail) + "</div>" : "") + "</div></div></div>";
    if (X.note) out += '<div class="ex cxerr" role="status">' + esc(X.note) + "</div>";
    if (X.step === "confirm" || X.step === "sending") {
      var c = chosen(X);
      if (!c) return out + choices(S, X) + "</div></div>";
      var busy = X.busy || X.step === "sending";
      return out + '<div class="lbl">Confirm</div>' + contractRows(S, c) + '<div class="ex">Same salary every year. No change to this season’s cap.</div>' +
        '<button class="btn pri blk" data-act="omgo"' + (busy ? " disabled" : "") + ">" + (busy ? "Sending…" : "Give " + esc(p.name) + " the MYM") + "</button>" +
        (busy ? "" : '<button class="btn blk" data-act="omback">Back</button>') + "</div></div>";
    }
    out += choices(S, X);
    if (X.opt) out += '<button class="btn pri blk" data-act="omnext">Review</button>';
    return out + "</div></div>";
  }

  // ---- the Actions box and the contract chips: the worker's MYM replaces the page's own only once the worker said enabled: true ----
  function serverOn(S, p) { var pr = on(S) && p && S.om.probe[p.id]; return !!(pr && pr.state === "ok" && pr.res && pr.res.enabled === true); }
  function want(S, p) { if (on(S) && p && mine(S, p) && !S.om.probe[p.id]) S.om.want = p.id; }
  function checking(S, p) { if (!on(S) || !p || !mine(S, p)) return false; var pr = S.om.probe[p.id]; return !pr || pr.state === "loading"; }

  var CACHE_MS = 2 * 60 * 1000;   // how old the Actions box's answer may be to open the sheet at once (the worker is still asked again)
  var PROBE_WAIT_MS = 12000;      // the most "Checking his Mid-Year Multi…" may show before today's MYM comes back
  // ---- the flow (app.js passes { S, cfg, submit, render, reload, held, setTimeout }) ----
  function controller(E) {
    var S = E.S;
    function p0(pid) { return S.model && S.model.byId[pid]; }
    function sends(pid) { return (S.om.sent && S.om.sent[pid]) || 0; }
    function live(X) { return S.om.sheet === X && S.sheet === "ommym"; }
    function current(pid) { var X = S.om.sheet; return X && X.pid === pid ? X : null; }
    function later() { return typeof E.setTimeout === "function" ? E.setTimeout : typeof setTimeout === "function" ? setTimeout : null; }
    function probe(pid) {
      var p = p0(pid); if (!on(S) || !p || !mine(S, p) || S.om.probe[pid]) return Promise.resolve(null);
      var mark = { state: "loading" };
      S.om.probe[pid] = mark;
      function settle(res) { if (S.om.probe[pid] !== mark) return res; S.om.probe[pid] = { state: "ok", res: res, at: Date.now() }; E.render(true); return res; }
      var w = later(); if (w) w(function () { settle({ enabled: false, timedOut: true }); }, PROBE_WAIT_MS);
      return E.submit.mymOptions(E.cfg, p.franchiseId, pid).then(settle, function () { return settle({ enabled: false }); });
    }
    function startStep(X, res) {
      var run = res && res.run, st = s(run && run.status);
      X.res = res; X.note = X.note || "";
      if (st === "applied") return finish(X, { kind: "already_mym", text: "His Mid-Year Multi this season is in MFL." });
      if (st === "unconfirmed" || st === "sending") return finish(X, { kind: "unconfirmed", text: "Don’t send it again. Check its status.", check: true });
      if (st === "claimed") return finish(X, { kind: "in_progress", text: "Check its status in a minute.", check: true });
      X.step = "choose"; X.opt = null;
    }
    function finish(X, r) { X.step = "result"; X.result = r; X.busy = false; }
    // fallback: what MYM did before (his Contract tab); used when the worker doesn't answer enabled: true
    function open(pid, fallback) {
      var p = p0(pid); if (!on(S) || !p || !mine(S, p)) { if (fallback) fallback(); return Promise.resolve(); }
      if (S.om.sending[pid] && current(pid)) { S.sheet = "ommym"; E.render(); return Promise.resolve(); }   // a send is out: show it, start nothing
      var X = { pid: pid, step: "loading", opt: null, busy: false, note: "", gen: 1 };
      var pr = S.om.probe[pid], held = pr && pr.state === "ok" && pr.res && pr.res.enabled === true && pr.at && Date.now() - pr.at < CACHE_MS ? pr.res : null;
      var ep = sends(pid);
      S.om.sheet = X; S.sheet = "ommym";
      if (held) startStep(X, held);
      E.render();
      var w = later();
      if (!held && w) w(function () {
        if (!live(X) || X.step !== "loading") return;
        S.om.sheet = null; S.sheet = null; if (fallback) fallback(); else E.render();
      }, PROBE_WAIT_MS);
      return E.submit.mymOptions(E.cfg, p.franchiseId, pid).then(function (res) {
        if (sends(pid) !== ep || !live(X)) return;   // only the sheet on screen, and never one a send has overtaken, stores the answer
        if (held && (X.gen !== 1 || X.busy || X.step === "sending" || X.step === "result")) return;
        S.om.probe[pid] = { state: "ok", res: res, at: Date.now() };
        if (held) return refreshed(X, res, fallback);
        if (!res || res.enabled !== true) { S.om.sheet = null; S.sheet = null; if (fallback) fallback(); else E.render(); return; }
        startStep(X, res); E.render();
      });
    }
    // the worker's fresh answer after the sheet opened on the one it already had: never mid-send; new terms replace the old, and a confirm whose
    // terms changed goes back to the choices
    function refreshed(X, res, fallback) {
      if (X.busy || X.step === "sending" || X.step === "result") return;
      if (!res || res.enabled !== true) { S.om.sheet = null; S.sheet = null; if (fallback) fallback(); else E.render(); return; }
      var st = s(res.run && res.run.status);
      if (st === "applied" || st === "unconfirmed" || st === "sending" || st === "claimed") { startStep(X, res); E.render(); return; }
      var before = JSON.stringify(chosen(X));
      X.res = res;
      if (X.opt && !optionOf(res, X.opt)) X.opt = null;
      if (X.step === "confirm" && JSON.stringify(chosen(X)) !== before) { X.step = "choose"; X.note = "His terms were just updated. Check them again."; }
      E.render();
    }
    function choose(key) {
      var X = S.om.sheet; if (!X || X.busy || X.step !== "choose" && X.step !== "confirm") return;
      if (KEYS.indexOf(key) < 0 || !optionOf(X.res, key)) return;
      X.opt = key; X.step = "choose"; X.note = ""; E.render(true);
    }
    function review() { var X = S.om.sheet; if (!X || X.busy || X.step !== "choose" || !chosen(X)) return; X.step = "confirm"; E.render(); }
    function back() { var X = S.om.sheet; if (!X || X.busy || X.step !== "confirm") return; X.step = "choose"; E.render(); }
    // closing after "MYM done" reloads the league (his new contract), as the page's own MYM does after a confirmed write
    function close() { var X = S.om.sheet; if (X && X.busy) return; S.om.sheet = null; S.sheet = null; E.render(); if (X && X.reloadOnClose && E.reload) E.reload(); }
    // ONE send per confirmation. The flag is set before anything else happens, so a second tap (or a sheet reopened meanwhile) sends nothing.
    function confirm() {
      if (E.held && E.held()) return Promise.resolve(null);   // a saved copy is on screen (app.js copyHeld shows "Not sent"): nothing is sent
      var X = S.om.sheet, p = X && p0(X.pid);
      if (!X || X.busy || X.step !== "confirm" || !p || !mine(S, p) || S.om.sending[X.pid]) return Promise.resolve(null);
      var c = chosen(X); if (!c) return Promise.resolve(null);
      X.busy = true; X.step = "sending"; X.gen = (X.gen || 0) + 1; S.om.sent[X.pid] = sends(X.pid) + 1; S.om.sending[X.pid] = true; E.render(true);
      return E.submit.mymSend(E.cfg, p.franchiseId, X.pid, { option: c.option, expected: c.expected }).then(function (r) {
        S.om.sending[X.pid] = false; X.busy = false;
        return answered(X, p, r);
      });
    }
    function answered(X, p, r) {
      var st = s(r && r.status), why = s(r && r.reason), msg = F.plain ? F.plain(s(r && r.message)) : s(r && r.message);
      delete S.om.probe[X.pid];
      if (st === "applied") { finish(X, { kind: "applied", text: r.duplicate ? "This MYM was already in MFL." : "MFL shows his new contract." }); X.reloadOnClose = true; }
      else if (st === "unconfirmed" || st === "no_answer") finish(X, { kind: "unconfirmed", text: st === "no_answer" ? "No answer came back. Don’t send it again; check its status." : "Don’t send it again. Check its status in a minute.", check: true });
      else if (st === "refused" && why === "terms_changed") return reload(X, "His terms changed. Nothing was changed; review the new terms.");
      else if (st === "already_mym") finish(X, { kind: "already_mym", text: "He already got a Mid-Year Multi this season." });
      else if (st === "in_progress") finish(X, { kind: "in_progress", text: "Check its status in a minute.", check: true });
      else if (st === "released_to_commissioner") finish(X, { kind: "refused", text: msg || "The commissioner is handling this one." });
      else if (st === "mfl_refused") finish(X, { kind: "mfl_refused", text: "MFL refused it. Nothing was applied.", again: true });
      else if (why === "unauthenticated" || why === "signin_expired") finish(X, { kind: "refused", text: "Sign in again, then try." });
      else if (/^(not_your_team|own_team_only|not_your_player)$/.test(why)) finish(X, { kind: "refused", text: "Only his owner can give him a Mid-Year Multi." });
      else if (/^(season_not_active|wrong_season)$/.test(why)) finish(X, { kind: "refused", text: "Mid-Year Multis are closed for this season." });
      else finish(X, { kind: "refused", text: msg || "Nothing was changed." });
      E.render();
      return X.result;
    }
    // terms_changed: the worker's current options again; the owner chooses from them (nothing is re-sent)
    function reload(X, note) {
      var p = p0(X.pid), g = X.gen = (X.gen || 0) + 1; X.step = "loading"; X.note = note || ""; E.render();
      return E.submit.mymOptions(E.cfg, p.franchiseId, X.pid).then(function (res) {
        if (!live(X) || X.gen !== g) return;
        if (!res || res.enabled !== true) { finish(X, { kind: "refused", text: "Couldn’t load the new terms. Nothing was changed." }); E.render(); return; }
        S.om.probe[X.pid] = { state: "ok", res: res, at: Date.now() };
        startStep(X, res); X.note = note || ""; E.render();
        return X;
      });
    }
    function again() { var X = S.om.sheet; if (!X || X.busy || X.step !== "result" || !(X.result && X.result.again)) return Promise.resolve(); return reload(X, ""); }
    // Check status: a READ of the worker's record (it reads MFL again for an unconfirmed one). Never a send.
    function check() {
      var X = S.om.sheet, p = X && p0(X.pid);
      if (!X || !p || X.checking || X.step !== "result" || !(X.result && X.result.check)) return Promise.resolve(null);
      X.checking = true; E.render(true);
      return E.submit.mymStatus(E.cfg, p.franchiseId, X.pid).then(function (r) {
        X.checking = false;
        var st = s(r && r.status);
        if (st === "applied") { finish(X, { kind: "applied", text: "MFL shows his new contract." }); delete S.om.probe[X.pid]; X.reloadOnClose = true; }
        else if (st === "unconfirmed" || st === "sending" || st === "claimed") finish(X, { kind: "unconfirmed", text: "Still not confirmed. Don’t send it again; the commissioner can see it.", check: true });
        else if (st === "none") finish(X, { kind: "none", text: "No record of it yet. Check again in a minute.", check: true });
        else if (st === "mfl_refused") finish(X, { kind: "mfl_refused", text: "MFL refused it. Nothing was applied.", again: true });
        else if (st === "released") finish(X, { kind: "refused", text: "The commissioner is handling this one." });
        else finish(X, { kind: "no_check", text: "Try again in a moment.", check: true });
        E.render();
        return X.result;
      });
    }
    return { probe: probe, open: open, choose: choose, review: review, back: back, close: close, confirm: confirm, check: check, again: again };
  }

  return { PROBE_WAIT_MS: PROBE_WAIT_MS, KEYS: KEYS, fresh: fresh, on: on, serverOn: serverOn, want: want, checking: checking, chosen: chosen, sheet: sheet, controller: controller };
});
