/* site/m/front_office_mym_owner.js
 *
 * An owner's own Mid-Year Multi, where the worker applies it (worker/src/owner_mym.js). The worker decides everything:
 * whether the player can get a MYM now (window, 4-per-season count, tag, contract length) and the exact terms of each
 * option (same salary, flat, 2 or 3 years). This file only shows what the worker says and sends back the option the owner
 * picked, with the exact contract the owner was shown (different terms are refused by the worker, never written).
 *
 * loadOptions() → { enabled:false }                  the worker keeps MYMs with the commissioner here: use the receipt flow
 *               → { enabled:true, eligible, options, reason, detail, run }
 * submit()      → the worker's answer: status "applied" | "unconfirmed" | "refused" | "mfl_refused" | "already_mym" | "in_progress" | "team_busy" | …
 * status()      → the worker's record for this player this season (reads MFL again for an unconfirmed one; never sends)
 * An answer that never arrives is reported as { status: "no_answer" }: the page then reads status() instead of sending again.
 */
(function () {
  "use strict";

  function s(v) { return v == null ? "" : String(v).trim(); }
  function pad4(v) { var d = s(v).replace(/\D/g, ""); return d ? ("0000" + d).slice(-4) : ""; }

  function viewerToken() {
    try {
      var api = window.UPS_MOBILE && window.UPS_MOBILE.api;
      return api && typeof api.getStoredMflUserId === "function" ? s(api.getStoredMflUserId()) : "";
    } catch (e) { return ""; }
  }
  function urlFor(workerBase, path, q) {
    var parts = [];
    Object.keys(q).forEach(function (k) { if (q[k] != null && q[k] !== "") parts.push(encodeURIComponent(k) + "=" + encodeURIComponent(q[k])); });
    var tok = viewerToken();
    if (tok) parts.push("MFL_USER_ID=" + encodeURIComponent(tok));
    return s(workerBase).replace(/\/+$/, "") + path + "?" + parts.join("&");
  }
  function readJson(res) {
    return res.text().then(function (t) {
      var body = null; try { body = t ? JSON.parse(t) : null; } catch (e) { body = null; }
      return { http: res.status, body: body || {} };
    });
  }

  function loadOptions(a) {
    var url = urlFor(a.workerBase, "/api/contracts/mym-options", { L: a.leagueId, YEAR: a.year, franchise_id: pad4(a.fid), player_id: s(a.pid) });
    return fetch(url, { method: "GET", credentials: "omit", cache: "no-store" }).then(readJson).then(function (r) {
      // an older worker (404) or one with owner MYMs off answers enabled:false → the page keeps the receipt flow
      if (r.http === 404 || r.body.enabled === false) return { enabled: false };
      if (r.http !== 200 || !r.body.ok) return { enabled: true, eligible: false, options: [], reason: s(r.body.reason) || "unavailable", detail: s(r.body.message) || "Couldn't load the options. Nothing was changed." };
      return r.body;
    }, function () { return { enabled: false, offline: true }; });
  }

  function submit(a) {
    var url = urlFor(a.workerBase, "/api/contracts/mym", { L: a.leagueId, YEAR: a.year });
    var body = { franchise_id: pad4(a.fid), player_id: s(a.pid), option: s(a.option), expected_contract_info: s(a.expected) };
    if (a.testFault) body.test_fault = s(a.testFault);   // honored only by a test deployment that allows it
    return fetch(url, { method: "POST", credentials: "omit", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(readJson)
      .then(function (r) { return r.body && r.body.status ? r.body : { status: "no_answer", http: r.http }; },
            function () { return { status: "no_answer" }; });
  }

  function status(a) {
    var url = urlFor(a.workerBase, "/api/contracts/mym-status", { L: a.leagueId, YEAR: a.year, franchise_id: pad4(a.fid), player_id: s(a.pid) });
    return fetch(url, { method: "GET", credentials: "omit", cache: "no-store" }).then(readJson)
      .then(function (r) { return r.body && r.body.status ? r.body : { status: "no_answer", http: r.http }; }, function () { return { status: "no_answer" }; });
  }

  window.UPS_OWNER_MYM = { loadOptions: loadOptions, submit: submit, status: status };
})();
