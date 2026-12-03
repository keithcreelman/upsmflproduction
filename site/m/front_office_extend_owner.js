/* site/m/front_office_extend_owner.js
 *
 * An owner's own extension, where the worker applies it (worker/src/owner_extension.js). The worker decides everything:
 * whether the player can be extended now, the price of each option, the loaded-extension limits and the 5-loaded cap.
 * This file only shows what the worker says and sends back the option the owner picked, with the exact contract the
 * owner was shown (a changed price is refused by the worker, never written).
 *
 * loadOptions() → { enabled:false }                  the worker keeps extensions with the commissioner here: use the receipt flow
 *               → { enabled:true, eligible, options, reason, detail, run }
 * submit()      → the worker's answer: status "applied" | "unconfirmed" | "refused" | "mfl_refused" | "already_extended" | "in_progress" | …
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
    var url = urlFor(a.workerBase, "/api/contracts/extension-options", { L: a.leagueId, YEAR: a.year, franchise_id: pad4(a.fid), player_id: s(a.pid) });
    return fetch(url, { method: "GET", credentials: "omit", cache: "no-store" }).then(readJson).then(function (r) {
      // an older worker (404) or one with owner extensions off answers enabled:false → the page keeps the receipt flow
      if (r.http === 404 || r.body.enabled === false) return { enabled: false };
      if (r.http !== 200 || !r.body.ok) return { enabled: true, eligible: false, options: [], reason: s(r.body.reason) || "unavailable", detail: s(r.body.message) || "Couldn't load the options. Nothing was changed." };
      return r.body;
    }, function () { return { enabled: false, offline: true }; });
  }

  function submit(a) {
    var url = urlFor(a.workerBase, "/api/contracts/extension", { L: a.leagueId, YEAR: a.year });
    var body = { franchise_id: pad4(a.fid), player_id: s(a.pid), option: s(a.option), expected_contract_info: s(a.expected) };
    if (a.option === "ext2-loaded") body.y2 = Number(a.y2) || 0;
    if (a.testFault) body.test_fault = s(a.testFault);   // honored only by a test deployment that allows it
    return fetch(url, { method: "POST", credentials: "omit", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(readJson)
      .then(function (r) { return r.body && r.body.status ? r.body : { status: "no_answer", http: r.http }; },
            function () { return { status: "no_answer" }; });
  }

  function status(a) {
    var url = urlFor(a.workerBase, "/api/contracts/extension-status", { L: a.leagueId, YEAR: a.year, franchise_id: pad4(a.fid), player_id: s(a.pid) });
    return fetch(url, { method: "GET", credentials: "omit", cache: "no-store" }).then(readJson)
      .then(function (r) { return r.body && r.body.status ? r.body : { status: "no_answer", http: r.http }; }, function () { return { status: "no_answer" }; });
  }

  // The loaded split the worker will accept, computed the worker's way (each extension year ≥ the minimum, whole $1K; FL when Y2 > Y3).
  function loadedPreview(constraints, y2Raw) {
    var c = constraints || {};
    var y2 = Math.round((Number(y2Raw) || 0) / 1000) * 1000;
    var y3 = Number(c.extension_total) - y2;
    var err = "";
    if (y2 < c.min_year || y3 < c.min_year) err = "Each extension year must be at least $" + Number(c.min_year).toLocaleString("en-US") + ".";
    else if (y2 === y3) err = "Equal years are the flat 2-year option.";
    return { y2: y2, y3: y3, suffix: y2 > y3 ? "FL" : (y2 < y3 ? "BL" : ""), error: err };
  }
  // The contract string the worker will write for a loaded split (it must match exactly; the worker refuses any other).
  function loadedContractInfo(flat2Terms, y2) {
    var t = flat2Terms || {};
    var fk = function (d) { d = Math.round(Number(d) || 0); if (d <= 0) return "0K"; var x = Math.round((d / 1000) * 10) / 10; return String(x).replace(/\.0$/, "") + "K"; };
    var y3 = Number(t.aav_future) * 2 - y2;
    var ext = (/(?:^|\|)\s*Ext\s*:\s*([^|]*)/i.exec(s(t.contract_info)) || [])[1];
    var parts = ["CL " + t.contract_length, "TCV " + fk(t.tcv), "AAV " + fk(t.aav_current) + ", " + fk(t.aav_future),
      "Y1-" + fk(t.salary_year1) + ", Y2-" + fk(y2) + ", Y3-" + fk(y3)];
    if (ext && s(ext)) parts.push("Ext: " + s(ext));
    parts.push("GTD: " + fk(t.gtd));
    return parts.join("|");
  }

  window.UPS_OWNER_EXT = { loadOptions: loadOptions, submit: submit, status: status, loadedPreview: loadedPreview, loadedContractInfo: loadedContractInfo };
})();
