/* UPS 2.0 owner extension through the worker (#1577). LIVE TARGETS ONLY, and only where config.ownerExtension is true (the Test target).
   Where the worker answers enabled: true for this league, it decides everything: whether the player can be extended now, the price of each
   option, the loaded-extension limits and the 5-loaded cap. It claims the player once per season and applies the extension to MFL itself. This
   file shows only what the worker says, lets the owner pick and confirm the exact contract, sends that contract text back (the worker refuses
   any other: terms_changed), and shows the worker's answer. It has no network code (lib/submit.js sends; app.js wires the taps) and no MFL
   import of its own. Where the worker says enabled: false, has no such route (404) or can't be reached, Extend stays exactly as it was
   (lib/contracts_hub.js and app.js cxExtend).
   A reply that never arrives is "no answer": the page then offers Check status (a read), never a second send. */
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(root, req ? require("./format.js") : root.UPS2027.format);
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.ownerExt = api; }
})(typeof self !== "undefined" ? self : this, function (root, F) {
  "use strict";
  var esc = F.esc;
  function s(v) { return v == null ? "" : String(v).trim(); }
  function fresh() { return { probe: {}, want: null, sheet: null, sending: {} }; }
  function on(S) { return !!(S && S.oxOn && S.ox); }
  function mine(S, p) { return !!(S.me && S.me.signedIn && p && S.me.fid === p.franchiseId); }

  // ---- the loaded split, the worker's way (worker/src/owner_extension.js loadedTerms; site/m/front_office_extend_owner.js) ----
  // Each extension year at least min_year, whole $1K; Y3 = extension_total - Y2; equal years are the flat 2-year option; FL when Y2 > Y3, BL when Y2 < Y3.
  function loadedPreview(c, y2Raw) {
    c = c || {};
    var y2 = Math.round((Number(y2Raw) || 0) / 1000) * 1000, y3 = Number(c.extension_total) - y2, err = "";
    if (!(y2 > 0) || y2 < c.min_year || y3 < c.min_year) err = "Each added year must be at least " + F.money(c.min_year) + ".";
    else if (y2 === y3) err = "Equal years are the flat 2-year option.";
    return { y2: y2, y3: y3, suffix: y2 > y3 ? "FL" : y2 < y3 ? "BL" : "", error: err };
  }
  // The contract text the worker writes for a loaded split. It must match the worker's exactly (it refuses any other), so this is
  // loadedContractInfo() of site/m/front_office_extend_owner.js, unchanged.
  function fk(d) { d = Math.round(Number(d) || 0); if (d <= 0) return "0K"; var x = Math.round((d / 1000) * 10) / 10; return String(x).replace(/\.0$/, "") + "K"; }
  function loadedContractInfo(flat2Terms, y2) {
    var t = flat2Terms || {};
    var y3 = Number(t.aav_future) * 2 - y2;
    var ext = (/(?:^|\|)\s*Ext\s*:\s*([^|]*)/i.exec(s(t.contract_info)) || [])[1];
    var parts = ["CL " + t.contract_length, "TCV " + fk(t.tcv), "AAV " + fk(t.aav_current) + ", " + fk(t.aav_future),
      "Y1-" + fk(t.salary_year1) + ", Y2-" + fk(y2) + ", Y3-" + fk(y3)];
    if (ext && s(ext)) parts.push("Ext: " + s(ext));
    parts.push("GTD: " + fk(t.gtd));
    return parts.join("|");
  }
  // "23" or "23000" -> 23000; anything else -> null (the same reading as the page's own loaded box)
  function parseK(v) {
    var x = s(v).replace(/[$,\s]/g, "").replace(/k$/i, "");
    if (!/^\d{1,7}$/.test(x)) return null;
    var n = parseInt(x, 10);
    return n < 1000 ? n * 1000 : n;
  }
  function optionOf(res, key) { return ((res && res.options) || []).filter(function (o) { return o && o.key === key; })[0] || null; }
  // The exact contract the owner confirms: the worker's own terms for a flat option; for a loaded one, the worker's flat 2-year terms with the
  // owner's split (as the worker builds it). null when the choice isn't complete or valid.
  function chosen(X) {
    if (!X || !X.res) return null;
    if (X.opt === "ext1" || X.opt === "ext2") {
      var o = optionOf(X.res, X.opt), t = o && o.terms;
      if (!t || !s(t.contract_info)) return null;
      return { option: X.opt, expected: s(t.contract_info), status: s(t.status), length: Number(t.contract_length), tcv: Number(t.tcv), gtd: Number(t.gtd), years: byYear(t) };
    }
    if (X.opt === "ext2-loaded") {
      var L = optionOf(X.res, "ext2-loaded"), two = optionOf(X.res, "ext2"), ft = two && two.terms;
      if (!L || L.available === false || !L.constraints || !ft || X.y2 == null) return null;
      var pv = loadedPreview(L.constraints, X.y2);
      if (pv.error || pv.y2 !== X.y2) return null;
      return { option: "ext2-loaded", y2: pv.y2, expected: loadedContractInfo(ft, pv.y2), status: s(ft.status) + "-" + pv.suffix, length: Number(ft.contract_length), tcv: Number(ft.tcv), gtd: Number(ft.gtd),
        years: [Number(ft.salary_year1), pv.y2, pv.y3] };
    }
    return null;
  }
  function byYear(t) {
    var b = t && t.salary_by_year, out = [];
    if (b && typeof b === "object") Object.keys(b).sort(function (a, c) { return Number(a) - Number(c); }).forEach(function (k) { out.push(Number(b[k])); });
    if (out.length) return out;
    var re = /Y(\d+)\s*-\s*([0-9]+(?:\.[0-9]+)?)K/gi, m;
    while ((m = re.exec(s(t && t.contract_info)))) out[Number(m[1]) - 1] = Math.round(Number(m[2]) * 1000);
    return out;
  }

  // ---- drawing ----
  function yearsLine(season, ys) { return ys.map(function (v, i) { return (season + i) + " " + F.money(v); }).join(" · "); }
  function head(title) {
    return '<div class="layer"><div class="scrim" data-act="oxno"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="Extend a contract" tabindex="-1"><div class="grab"></div>' +
      '<div class="top"><h3>' + esc(title) + '</h3><button class="btn" data-act="oxno">Close</button></div>';
  }
  function choices(S, X) {
    var season = Number(S.model.season), res = X.res;
    return '<div class="lbl">Choose</div><div class="cxopts" role="group" aria-label="Extension length">' + (res.options || []).map(function (o) {
      if (o.key === "ext2-loaded") {
        var c = o.constraints || {}, ok = o.available !== false;
        var why = ok ? (o.loaded_count != null ? "Your loaded contracts after this: " + (Number(o.loaded_count) + 1) + " of " + (o.loaded_cap || 5) + "." : "")
          : o.reason === "loaded_cap" ? "You have the most loaded contracts allowed (" + (o.loaded_cap || 5) + ")." : "Can’t check your loaded contracts right now.";
        return '<button class="cxopt" data-act="oxopt" data-v="ext2-loaded" aria-pressed="' + (X.opt === "ext2-loaded") + '"' + (ok ? "" : " disabled") + "><b>2 more years, loaded</b>" +
          "<span>You set " + (season + 1) + "; " + (season + 2) + " fills in. Same total, " + esc(F.money(c.extension_total)) + ".</span>" + (why ? "<span>" + esc(why) + "</span>" : "") + "</button>";
      }
      var t = o.terms || {};
      return '<button class="cxopt" data-act="oxopt" data-v="' + esc(o.key) + '" aria-pressed="' + (X.opt === o.key) + '"><b>' + (o.key === "ext2" ? "2 more years" : "1 more year") + "</b> " + esc(s(t.status)) +
        "<span>" + esc(yearsLine(season, byYear(t))) + "</span><span>Total " + esc(F.money(t.tcv)) + " · Guaranteed " + esc(F.money(t.gtd)) + "</span></button>";
    }).join("") + "</div>";
  }
  // everything under the typed box (redrawn alone while typing, so the box keeps focus)
  function loadedOut(S, X) {
    var season = Number(S.model.season), L = optionOf(X.res, "ext2-loaded"), c = (L && L.constraints) || {};
    if (X.y2 == null) return '<div class="ex' + (X.y2txt ? " cxerr" : "") + '">Enter ' + (season + 1) + " in thousands.</div>";
    var pv = loadedPreview(c, X.y2);
    return '<div class="cxo"><span>' + (season + 2) + " (fills in)</span><span>" + esc(F.money(pv.y3)) + "</span></div>" +
      (pv.error ? '<div class="ex cxerr">' + esc(pv.error) + "</div>" : '<div class="cxo"><span>Contract type</span><span>' + esc(s((optionOf(X.res, "ext2") || {}).terms && optionOf(X.res, "ext2").terms.status) + "-" + pv.suffix) + "</span></div>" +
        '<button class="btn pri blk" data-act="oxnext">Review</button>');
  }
  function contractRows(S, c) {
    var season = Number(S.model.season);
    var rows = [["Contract type", c.status], ["Years", String(c.length)]];
    c.years.forEach(function (v, i) { rows.push([(season + i) + (i === 0 ? " (stays)" : ""), F.money(v)]); });
    rows.push(["Total value", F.money(c.tcv)], ["Guaranteed", F.money(c.gtd)]);
    return '<div class="card">' + rows.map(function (r) { return '<div class="cxo"><span>' + esc(r[0]) + "</span><span><b>" + esc(r[1]) + "</b></span></div>"; }).join("") + "</div>";
  }
  var RESULT = {
    applied: "Extended", unconfirmed: "Sent, not confirmed", in_progress: "Already being processed", already_extended: "Already extended",
    refused: "Not extended", mfl_refused: "Not extended", none: "Not received yet", no_check: "Couldn’t check",
  };
  function sheet(S) {
    var X = S.ox && S.ox.sheet, p = X && S.model && S.model.byId[X.pid];
    if (!X || !p) return "";
    if (!mine(S, p)) return head("Extend") + '<div class="ex">Only his owner can extend him.</div></div></div>';
    var out = head("Extend " + p.name) + '<div class="ex">Now: ' + esc(s(p.type) || "Contract") + " · " + (p.years || 0) + (p.years === 1 ? " year left" : " years left") + " · " + esc(F.money(p.salary)) + " this season</div>";
    if (X.step === "loading") return out + '<div class="ex" aria-busy="true">Getting his extension price…</div></div></div>';
    if (X.step === "result") {
      var r = X.result || {}, bad = r.kind === "refused" || r.kind === "mfl_refused";
      return out + '<div class="card" role="status"><b' + (bad ? ' class="cxerr"' : "") + ">" + esc(RESULT[r.kind] || "Not extended") + "</b>" + (r.text ? '<div class="ex">' + esc(r.text) + "</div>" : "") + "</div>" +
        (r.check ? '<button class="btn pri blk" data-act="oxchk"' + (X.checking ? " disabled" : "") + ">" + (X.checking ? "Checking…" : "Check status") + "</button>" : "") +
        (r.again ? '<button class="btn blk" data-act="oxagain">See the options</button>' : "") +
        '<button class="btn blk" data-act="oxno">Done</button></div></div>';
    }
    // Keith 2026-12-08: a sheet left open past the cutoff says "Closed" and offers nothing to send (the worker still decides every send)
    if (!X.busy && X.step !== "sending" && S.cxUi && S.cxUi.closedNow && S.cxUi.closedNow(S, p, "extend")) return out + '<div class="card" role="status"><b>Closed</b></div></div></div>';
    var res = X.res || {};
    if (!res.eligible) return out + '<div class="card"><b>Can’t be extended now.</b>' + (s(res.detail) ? '<div class="ex">' + esc(res.detail) + "</div>" : "") + "</div></div></div>";
    if (X.note) out += '<div class="ex cxerr" role="status">' + esc(X.note) + "</div>";
    if (X.step === "confirm" || X.step === "sending") {
      var c = chosen(X);
      if (!c) return out + choices(S, X) + "</div></div>";
      var busy = X.busy || X.step === "sending";
      return out + '<div class="lbl">Confirm</div>' + contractRows(S, c) +
        '<div class="ex">' + (c.years[0] === Number(p.salary) ? "No change to this season’s cap." : "This season’s salary changes to " + esc(F.money(c.years[0])) + ".") + "</div>" +
        '<button class="btn pri blk" data-act="oxgo"' + (busy ? " disabled" : "") + ">" + (busy ? "Sending…" : "Extend " + esc(p.name)) + "</button>" +
        (busy ? "" : '<button class="btn blk" data-act="oxback">Back</button>') + "</div></div>";
    }
    out += choices(S, X);
    if (X.opt === "ext2-loaded") {
      var L = optionOf(res, "ext2-loaded"), cc = (L && L.constraints) || {}, ys = byYear((optionOf(res, "ext2") || {}).terms || {});
      return out + '<div class="lbl">Set the years</div><div class="card cxld">' +
        '<div class="cxo"><span>' + Number(S.model.season) + " (stays)</span><span>" + esc(F.money(ys[0])) + "</span></div>" +
        '<label class="cxin" for="oxy2"><span><b>' + (Number(S.model.season) + 1) + '</b></span><span class="cxinw">$<input id="oxy2" type="text" inputmode="numeric" autocomplete="off" maxlength="7" value="' + esc(X.y2txt == null ? "" : X.y2txt) + '" aria-describedby="oxldh">K</span></label>' +
        '<div class="ex" id="oxldh">' + esc(F.money(cc.min_year)) + " to " + esc(F.money(cc.max_year)) + ", in thousands.</div>" +
        '<div id="oxldout">' + loadedOut(S, X) + "</div></div></div></div>";
    }
    if (X.opt === "ext1" || X.opt === "ext2") out += '<button class="btn pri blk" data-act="oxnext">Review</button>';
    return out + "</div></div>";
  }

  // ---- the Actions box and the contracts chips: the server's Extend replaces the page's own only once the worker said enabled: true ----
  // probe: { state: "loading" } | { state: "ok", res }. A player with no probe yet is asked for (app.js reads S.ox.want after drawing).
  function serverOn(S, p) { var pr = on(S) && p && S.ox.probe[p.id]; return !!(pr && pr.state === "ok" && pr.res && pr.res.enabled === true); }
  function want(S, p) { if (on(S) && p && mine(S, p) && !S.ox.probe[p.id]) S.ox.want = p.id; }
  // still waiting for the worker's answer about him (asked, or about to be): the Actions box says so instead of today's "no price" line
  function checking(S, p) { if (!on(S) || !p || !mine(S, p)) return false; var pr = S.ox.probe[p.id]; return !pr || pr.state === "loading"; }

  var CACHE_MS = 2 * 60 * 1000;   // how old the Actions box's answer may be to open Extend at once (the worker is still asked again)
  var PROBE_WAIT_MS = 12000;   // the most "Getting his extension price…" may show before today's Extend comes back
  // ---- the flow (app.js passes { S, cfg, submit, render, reload }) ----
  function controller(E) {
    var S = E.S;
    function p0(pid) { return S.model && S.model.byId[pid]; }
    function sends(pid) { return (S.ox.sent && S.ox.sent[pid]) || 0; }   // how many sends this player has had this visit
    // the sheet is the one on screen (Back and other closes clear S.sheet and may leave S.ox.sheet behind: Codex #1592 round 4)
    function live(X) { return S.ox.sheet === X && S.sheet === "oxext"; }
    function current(pid) { var X = S.ox.sheet; return X && X.pid === pid ? X : null; }
    function probe(pid) {
      var p = p0(pid); if (!on(S) || !p || !mine(S, p) || S.ox.probe[pid]) return Promise.resolve(null);
      var mark = { state: "loading" };
      S.ox.probe[pid] = mark;
      // An answer that never comes must not leave "Getting his extension price…" up for good (Codex focused review of a7ce1a63): after
      // PROBE_WAIT_MS, or on any failure, he gets today's Extend (enabled: false). A late answer after that changes nothing on screen.
      function settle(res) { if (S.ox.probe[pid] !== mark) return res; S.ox.probe[pid] = { state: "ok", res: res, at: Date.now() }; E.render(true); return res; }
      var wait = typeof E.setTimeout === "function" ? E.setTimeout : setTimeout;
      wait(function () { settle({ enabled: false, timedOut: true }); }, PROBE_WAIT_MS);
      return E.submit.extensionOptions(E.cfg, p.franchiseId, pid).then(settle, function () { return settle({ enabled: false }); });
    }
    function startStep(X, res) {
      var run = res && res.run, st = s(run && run.status);
      X.res = res; X.note = X.note || "";
      if (st === "applied") return finish(X, { kind: "already_extended", text: "His extension this season is in MFL." });
      if (st === "unconfirmed" || st === "sending") return finish(X, { kind: "unconfirmed", text: "Don’t send it again. Check its status.", check: true });
      if (st === "claimed") return finish(X, { kind: "in_progress", text: "Check its status in a minute.", check: true });
      X.step = "choose"; X.opt = null; X.y2 = null; X.y2txt = null;
    }
    function finish(X, r) { X.step = "result"; X.result = r; X.busy = false; }
    // fallback: what Extend did before (the page's own sheet or his Contract tab); used when the worker doesn't answer enabled: true
    function open(pid, fallback) {
      var p = p0(pid); if (!on(S) || !p || !mine(S, p)) { if (fallback) fallback(); return Promise.resolve(); }
      if (S.ox.sending[pid] && current(pid)) { S.sheet = "oxext"; E.render(); return Promise.resolve(); }   // a send is out: show it, start nothing
      var X = { pid: pid, step: "loading", opt: null, y2: null, y2txt: null, busy: false, note: "", gen: 1 };
      // Keith 2026-12-03 ("When I click on extend, it doesn't pop up immediately"): the worker's answer the Actions box already has (under
      // CACHE_MS old) opens the choices at once; the worker is asked again in the background and its fresh answer wins (refreshed)
      var pr = S.ox.probe[pid], held = pr && pr.state === "ok" && pr.res && pr.res.enabled === true && pr.at && Date.now() - pr.at < CACHE_MS ? pr.res : null;
      var ep = sends(pid);   // Codex #1592 MAT-2: an answer asked for before a later send is never stored (any sheet, held or not)
      S.ox.sheet = X; S.sheet = "oxext";
      if (held) startStep(X, held);
      E.render();
      // Codex #1592 round 5: an answer that never comes must not leave "Getting his extension price…" up for good (as probe() already does)
      var later = typeof E.setTimeout === "function" ? E.setTimeout : typeof setTimeout === "function" ? setTimeout : null;
      if (!held && later) later(function () {
        if (!live(X) || X.step !== "loading") return;
        S.ox.sheet = null; S.sheet = null; if (fallback) fallback(); else E.render();
      }, PROBE_WAIT_MS);
      return E.submit.extensionOptions(E.cfg, p.franchiseId, pid).then(function (res) {
        // Codex #1592 MAT-1: on the held path the owner can act before this answers; an answer for a closed sheet, or one overtaken by a send
        // or a reload (gen moved on), is thrown away and never written back (it could bring back Extend after a send landed)
        if (sends(pid) !== ep || !live(X)) return;   // Codex #1592 MAT-3/round 4: only the sheet on screen stores its answer
        if (held && ( X.gen !== 1 || X.busy || X.step === "sending" || X.step === "result")) return;
        S.ox.probe[pid] = { state: "ok", res: res, at: Date.now() };
        if (held) return refreshed(X, res, fallback);
        if (!res || res.enabled !== true) { S.ox.sheet = null; S.sheet = null; if (fallback) fallback(); else E.render(); return; }
        startStep(X, res); E.render();
      });
    }
    // the worker's fresh answer after the sheet opened on the one it already had: never mid-send; a run already under way, or Extend no longer
    // offered, takes over as on a first open; new terms replace the old, and a confirm whose terms changed goes back to the choices
    function refreshed(X, res, fallback) {
      if (X.busy || X.step === "sending" || X.step === "result") return;
      if (!res || res.enabled !== true) { S.ox.sheet = null; S.sheet = null; if (fallback) fallback(); else E.render(); return; }
      var st = s(res.run && res.run.status);
      if (st === "applied" || st === "unconfirmed" || st === "sending" || st === "claimed") { startStep(X, res); E.render(); return; }
      var before = JSON.stringify(chosen(X));
      X.res = res;
      if (X.opt && !optionOf(res, X.opt)) X.opt = null;
      if (X.step === "confirm" && JSON.stringify(chosen(X)) !== before) { X.step = "choose"; X.note = "His price was just updated. Check it again."; }
      E.render();
    }
    function choose(key) {
      var X = S.ox.sheet; if (!X || X.busy || X.step !== "choose" && X.step !== "confirm") return;
      if (["ext1", "ext2", "ext2-loaded"].indexOf(key) < 0) return;
      var o = optionOf(X.res, key); if (!o || o.available === false) return;
      X.opt = key; X.step = "choose"; X.y2 = null; X.y2txt = null; X.note = ""; E.render(true);
    }
    function typed(txt) { var X = S.ox.sheet; if (!X || X.busy) return; X.y2txt = s(txt).slice(0, 7); X.y2 = parseK(X.y2txt); }
    function review() { var X = S.ox.sheet; if (!X || X.busy || X.step !== "choose" || !chosen(X)) return; X.step = "confirm"; E.render(); }
    function back() { var X = S.ox.sheet; if (!X || X.busy || X.step !== "confirm") return; X.step = "choose"; E.render(); }
    // closing after "Extended" reloads the league (his new contract), as the page's own Extend does after a confirmed write
    function close() { var X = S.ox.sheet; if (X && X.busy) return; S.ox.sheet = null; S.sheet = null; E.render(); if (X && X.reloadOnClose && E.reload) E.reload(); }
    // ONE send per confirmation. The flag is set before anything else happens, so a second tap (or a sheet reopened meanwhile) sends nothing.
    function confirm() {
      if (E.held && E.held()) return Promise.resolve(null);   // a saved copy is on screen (app.js copyHeld shows "Not sent"): nothing is sent
      var X = S.ox.sheet, p = X && p0(X.pid);
      if (!X || X.busy || X.step !== "confirm" || !p || !mine(S, p) || S.ox.sending[X.pid]) return Promise.resolve(null);
      var c = chosen(X); if (!c) return Promise.resolve(null);
      X.busy = true; X.step = "sending"; X.gen = (X.gen || 0) + 1; S.ox.sent = S.ox.sent || {}; S.ox.sent[X.pid] = sends(X.pid) + 1; S.ox.sending[X.pid] = true; E.render(true);   // gen: a pending refresh no longer applies
      return E.submit.extensionSend(E.cfg, p.franchiseId, X.pid, { option: c.option, y2: c.y2, expected: c.expected }).then(function (r) {
        S.ox.sending[X.pid] = false; X.busy = false;
        return answered(X, p, r);
      });
    }
    function answered(X, p, r) {
      var st = s(r && r.status), why = s(r && r.reason), msg = F.plain ? F.plain(s(r && r.message)) : s(r && r.message);
      delete S.ox.probe[X.pid];
      if (st === "applied") { finish(X, { kind: "applied", text: r.duplicate ? "This extension was already in MFL." : "MFL shows his new contract." }); X.reloadOnClose = true; }
      else if (st === "unconfirmed" || st === "no_answer") finish(X, { kind: "unconfirmed", text: st === "no_answer" ? "No answer came back. Don’t send it again; check its status." : "Don’t send it again. Check its status in a minute.", check: true });
      else if (st === "refused" && why === "terms_changed") return reload(X, "The price changed. Nothing was changed; review the new terms.");
      else if (st === "already_extended") finish(X, { kind: "already_extended", text: "He was already extended this season." });
      else if (st === "in_progress") finish(X, { kind: "in_progress", text: "Check its status in a minute.", check: true });
      else if (st === "mfl_refused") finish(X, { kind: "mfl_refused", text: "MFL refused it. Nothing was applied.", again: true });
      else if (why === "unauthenticated" || why === "signin_expired") finish(X, { kind: "refused", text: "Sign in again, then try." });
      else if (/^(not_your_team|own_team_only|not_your_player)$/.test(why)) finish(X, { kind: "refused", text: "Only his owner can extend him." });
      else if (/^(season_not_active|wrong_season)$/.test(why)) finish(X, { kind: "refused", text: "Extensions are closed for this season." });
      else finish(X, { kind: "refused", text: msg || "Nothing was changed." });
      E.render();
      return X.result;
    }
    // terms_changed: the worker's current options again; the owner chooses from them (nothing is re-sent)
    function reload(X, note) {
      var p = p0(X.pid), g = X.gen = (X.gen || 0) + 1; X.step = "loading"; X.note = note || ""; E.render();
      return E.submit.extensionOptions(E.cfg, p.franchiseId, X.pid).then(function (res) {
        if (!live(X) || X.gen !== g) return;
        if (!res || res.enabled !== true) { finish(X, { kind: "refused", text: "Couldn’t load the new terms. Nothing was changed." }); E.render(); return; }
        S.ox.probe[X.pid] = { state: "ok", res: res };
        startStep(X, res); X.note = note || ""; E.render();
        return X;
      });
    }
    function again() { var X = S.ox.sheet; if (!X || X.busy || X.step !== "result" || !(X.result && X.result.again)) return Promise.resolve(); return reload(X, ""); }
    // Check status: a READ of the worker's record (it reads MFL again for an unconfirmed one). Never a send.
    function check() {
      var X = S.ox.sheet, p = X && p0(X.pid);
      if (!X || !p || X.checking || X.step !== "result" || !(X.result && X.result.check)) return Promise.resolve(null);
      X.checking = true; E.render(true);
      return E.submit.extensionStatus(E.cfg, p.franchiseId, X.pid).then(function (r) {
        X.checking = false;
        var st = s(r && r.status);
        if (st === "applied") { finish(X, { kind: "applied", text: "MFL shows his new contract." }); delete S.ox.probe[X.pid]; X.reloadOnClose = true; }
        else if (st === "unconfirmed" || st === "sending" || st === "claimed") finish(X, { kind: "unconfirmed", text: "Still not confirmed. Don’t send it again; the commissioner can see it.", check: true });
        else if (st === "none") finish(X, { kind: "none", text: "No record of it yet. Check again in a minute.", check: true });
        else if (st === "mfl_refused") finish(X, { kind: "mfl_refused", text: "MFL refused it. Nothing was applied.", again: true });
        else if (st === "released") finish(X, { kind: "refused", text: "The commissioner released it. Only the same extension can be sent again.", again: true });
        else finish(X, { kind: "no_check", text: "Try again in a moment.", check: true });
        E.render();
        return X.result;
      });
    }
    return { probe: probe, open: open, choose: choose, typed: typed, review: review, back: back, close: close, confirm: confirm, check: check, again: again };
  }

  return { PROBE_WAIT_MS: PROBE_WAIT_MS, fresh: fresh, on: on, serverOn: serverOn, want: want, checking: checking, loadedPreview: loadedPreview, loadedContractInfo: loadedContractInfo, parseK: parseK, chosen: chosen,
    sheet: sheet, loadedOut: loadedOut, controller: controller };
});
