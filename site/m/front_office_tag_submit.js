/* site/m/front_office_tag_submit.js
 *
 * VERBATIM MIRROR of the tag/untag submit pipeline in
 * site/rosters/roster_workbench.js. Same salary computation, same
 * contract_info builder, same 2-step submission flow that Front Office
 * uses today. Mobile callers only build the payload + fire the POST;
 * the rules + math come from this file.
 *
 * DO NOT EDIT logic. If desktop changes, copy updated function bodies
 * here verbatim. Source-of-truth lines (roster_workbench.js):
 *   safeStr (201) · safeInt (226) · pad4 (315) · formatContractK (361)
 *   effectiveTagSalaryForRow (2776) · effectiveTagFormulaForRow (2789)
 *   buildTagContractInfo (2834) · buildTagContractPayload (11075)
 *   buildUntagContractPayload (11106) · submitTagPlanSelection (11216)
 *   postContractUpdate (10697) · resolveWorkerActionEndpoint (3690)
 *   resolveWorkerContractUpdateEndpoint (3703)
 */
(function () {
  "use strict";

  // ── BEGIN verbatim mirror from roster_workbench.js ───────────────────

  function safeStr(v) {
    return v == null ? "" : String(v).trim();
  }
  function safeInt(v, fallback) {
    var n = parseInt(v, 10);
    if (!isFinite(n)) return fallback == null ? 0 : fallback;
    return n;
  }
  function safeNum(v, fallback) {
    var n = Number(v);
    if (!isFinite(n)) return fallback == null ? 0 : fallback;
    return n;
  }
  function pad4(v) {
    var digits = safeStr(v).replace(/\D/g, "");
    if (!digits) return "";
    return ("0000" + digits).slice(-4);
  }
  function formatContractK(amount) {
    var dollars = Math.round(safeNum(amount, 0));
    if (dollars <= 0) return "0K";
    var k = dollars / 1000;
    var text = Math.round(k * 10) / 10;
    return String(text).replace(/\.0$/, "") + "K";
  }
  function normalizeTagSideValue(side) {
    var raw = safeStr(side).toUpperCase();
    if (raw === "OFFENSE" || raw === "OFF") return "OFFENSE";
    if (raw === "DEFENSE" || raw === "DEF" || raw === "IDP" || raw === "IDP_K") return "DEFENSE";
    return "";
  }
  function getTagSideFromPos(pos) {
    var key = safeStr(pos).toUpperCase();
    if (!key) return "";
    var OFFENSE = { QB: 1, RB: 1, WR: 1, TE: 1 };
    return OFFENSE[key] ? "OFFENSE" : "DEFENSE";
  }

  // CANON §C8-A (🔒, supersedes the earlier §C8 text; Keith 2026-08-16 "treat
  // as gospel"): the 10% bump is computed off the player's CONTRACT-DEADLINE
  // AAV SNAPSHOT and nothing else. Not current AAV, and never any salary field.
  // A player absent from that snapshot has NO bump baseline — the tier price
  // governs on its own.
  //
  // This file is the submit path (mobile, plus the native Tag button on every
  // surface via player_actions_native.js), and the worker does not re-derive a
  // tag price — whatever is computed here is what gets written. It previously
  // took max(prior_aav_week1, prior_salary_week1, aav, salary), which is the
  // live bug canon names: Malik Willis, deadline AAV $2K, claimed in-season for
  // $37K, tagged at $41K when the correct answer was his Tier 3 price of $16K.
  // The symmetric Kyler Murray case (high deadline AAV, cheap late re-sign)
  // fails the same way in the other direction.
  //
  // Matches build_tag_tracking.py, which is the canonical implementation:
  // `bump_base = prior_aav`, one value, no max.
  // EXACT TAG-PRICE ARITHMETIC (Keith 2026-12-09). `x * 1.1` is inexact in binary
  // floating point (50000 * 1.1 = 55000.00000000001), so Math.ceil pushed an
  // exact $55,000 up to $56,000. Integers only here. These two functions are
  // byte-identical in site/m/front_office_tag_submit.js, site/rosters/
  // roster_workbench.js and site/rosters/v2/front_office.js, and the Python
  // originals are tag_bump_floor / tag_tier_base_bid in build_tag_tracking.py;
  // tests/tag_price_exact_parity.test.mjs holds all of them to a Fraction
  // reference. Edit one, edit all.
  //   tagBumpFloor(aav)          -> ceil(aav * 1.10 to the next $1,000)
  //   tagTierBaseBid(sum, count) -> ceil((sum / count) to the next $1,000)
  function tagBumpFloor(aav) {
    var a = Math.floor(Number(aav));
    if (!(a > 0)) return 0;
    var n = a * 11 + 9999;
    return ((n - (n % 10000)) / 10000) * 1000;
  }
  function tagTierBaseBid(sum, count) {
    var s = Math.floor(Number(sum));
    var c = Math.floor(Number(count));
    if (!(c > 0) || !(s > 0)) return 0;
    var d = c * 1000;
    var n = s + d - 1;
    return ((n - (n % d)) / d) * 1000;
  }
  function effectiveTagSalaryForRow(row) {
    var ref = row || {};
    var baseBid = safeInt(ref.tag_base_bid, 0) || safeInt(ref.tag_salary, 0);
    var bumpBase = safeInt(ref.prior_aav_week1, 0);
    var bumpFloor = tagBumpFloor(bumpBase);
    return Math.max(baseBid, bumpFloor);
  }
  // Canonical tag floor annotation — the ONE spelling all writers emit.
  var TAG_FLOOR_NOTE = "10% AAV floor (rounded up to $1K)";
  function effectiveTagFormulaForRow(row) {
    // §C8-A: the floor is 10% over the CONTRACT-DEADLINE AAV snapshot — AAV only,
    // never salary — so "10% AAV floor" is the accurate label and "10% salary
    // floor" is the stale salary-inclusive one. Strip EITHER wording and every
    // occurrence, then write the canonical note: the old regex stripped only
    // "salary floor" while emitting "AAV floor", so it never matched its own
    // output and re-tagging appended forever (Javonte Williams carried it twice).
    // Mobile previously wrote "10% salary floor (rounded up)" — the stale
    // salary-inclusive label — and guarded on indexOf("10%"), which made it
    // idempotent but preserved whichever wording landed first.
    var formula = safeStr(row && row.tag_formula).replace(/\s*\|\s*10%\s*(?:salary|AAV)\s+floor[^|]*/ig, "");
    var baseBid = safeInt(row && row.tag_salary, 0);
    var effectiveBid = effectiveTagSalaryForRow(row);
    if (effectiveBid > baseBid) {
      formula += (formula ? " | " : "") + TAG_FLOOR_NOTE;
    }
    return formula;
  }
  function buildTagContractInfo(row, salary) {
    var amount = Math.max(0, safeInt(salary, 0));
    var guaranteed = Math.round(amount * 0.75);
    var tier = safeInt(row && row.tag_tier, 0);
    var formula = safeStr(effectiveTagFormulaForRow(row));
    var parts = [
      "CL 1",
      "TCV " + formatContractK(amount),
      "AAV " + formatContractK(amount),
      "GTD " + formatContractK(guaranteed)
    ];
    parts.push("Tag");
    if (tier > 0) parts.push("Tier " + String(tier));
    if (formula) parts.push("Formula: " + formula);
    return parts.join("| ");
  }

  // Payload builder. Caller passes ctx (leagueId, year) + the tag-plan
  // row from tag_tracking.json. commish_override_flag is 0 for owner-side
  // submissions (mobile is always owner mode).
  function buildTagContractPayload(args) {
    var row = args.row || {};
    var leagueId = safeStr(args.leagueId);
    var year = safeStr(args.year);
    var salary = effectiveTagSalaryForRow(row);
    return {
      L: leagueId,
      YEAR: year,
      type: "MANUAL_CONTRACT_UPDATE",
      submission_kind: "tag",
      dry_run: args.dryRun ? 1 : 0,
      leagueId: leagueId,
      year: year,
      player_id: safeStr(row.player_id),
      player_name: safeStr(row.player_name),
      franchise_id: pad4(row.franchise_id),
      franchise_name: safeStr(row.franchise_name),
      position: safeStr(row.position),
      side: normalizeTagSideValue(row.tag_side || row.side) || "",
      tag_side: normalizeTagSideValue(row.tag_side || row.side) || "",
      salary: salary,
      contract_year: 1,
      contract_status: "Tag",
      contract_info: buildTagContractInfo(row, salary),
      submitted_at_utc: new Date().toISOString(),
      commish_override_flag: args.commishOverride ? 1 : 0
    };
  }

  function buildUntagContractPayload(args) {
    var row = args.row || {};   // tag_tracking row (carries prior contract)
    var leagueId = safeStr(args.leagueId);
    var year = safeStr(args.year);
    var fid = pad4(args.fid);
    var pid = safeStr(args.pid);
    var salary = Math.max(0, safeInt(row.salary, 0));
    var contractYear = Math.max(1, safeInt(row.contract_year, 0));
    var contractStatus = safeStr(row.contract_status || "WW");
    var contractInfo = safeStr(row.contract_info || "CL 1|");
    if (!contractStatus || !contractInfo) return null;

    return {
      L: leagueId,
      YEAR: year,
      type: "MANUAL_CONTRACT_UPDATE",
      submission_kind: "untag",
      dry_run: args.dryRun ? 1 : 0,
      prior_tag_side: getTagSideFromPos(safeStr(args.position) || row.position) || "",
      leagueId: leagueId,
      year: year,
      player_id: pid,
      player_name: safeStr(args.playerName || row.player_name),
      franchise_id: fid,
      franchise_name: safeStr(args.franchiseName || row.franchise_name),
      position: safeStr(args.position || row.position),
      salary: salary,
      contract_year: contractYear,
      contract_status: contractStatus,
      contract_info: contractInfo,
      submitted_at_utc: new Date().toISOString(),
      commish_override_flag: args.commishOverride ? 1 : 0
    };
  }

  // ── END verbatim mirror ──────────────────────────────────────────────

  // ── HTTP submit helpers ──────────────────────────────────────────────
  // Mirrors the desktop pattern (postContractUpdate at 10697): try JSON
  // POST first; if the response is 4xx/5xx fall back to form-urlencoded.
  // Worker accepts both.

  function postJson(url, payload) {
    return fetch(url, {
      method: "POST",
      mode: "cors",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload || {})
    }).then(function (r) {
      return r.text().then(function (txt) {
        var parsed = null;
        try { parsed = txt ? JSON.parse(txt) : null; } catch (e) {}
        return { status: r.status, ok: r.ok, body: parsed, raw: txt };
      });
    });
  }
  function postForm(url, payload) {
    var form = new URLSearchParams();
    Object.keys(payload || {}).forEach(function (k) {
      var v = payload[k];
      if (v == null) return;
      form.append(k, String(v));
    });
    return fetch(url, {
      method: "POST",
      mode: "cors",
      credentials: "omit",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString()
    }).then(function (r) {
      return r.text().then(function (txt) {
        var parsed = null;
        try { parsed = txt ? JSON.parse(txt) : null; } catch (e) {}
        return { status: r.status, ok: r.ok, body: parsed, raw: txt };
      });
    });
  }
  // The worker proves who is asking before it writes a contract (2026-10-07):
  // forward the owner's MFL session, the same way the roster moves do.
  function withViewerSession(url) {
    var tok = "";
    try {
      var api = window.UPS_MOBILE && window.UPS_MOBILE.api;
      tok = api && typeof api.getStoredMflUserId === "function" ? String(api.getStoredMflUserId() || "") : "";
    } catch (e) { tok = ""; }
    if (!tok || /[?&]MFL_USER_ID=/.test(url)) return url;
    return url + (url.indexOf("?") === -1 ? "?" : "&") + "MFL_USER_ID=" + encodeURIComponent(tok);
  }
  // Contract changes are commissioner-only for now: the worker saves the request and when it arrived. Show the owner that
  // message (it stays until dismissed), and report it to the sheet as not applied.
  function showHeld(resp) {
    window.alert(resp.body.message);
    // The worker says when nothing was saved; never call that "held".
    var short = resp.body.recorded === false ? "not saved, message the commissioner"
      : resp.body.code === "tag_not_eligible" ? "he can't be tagged, not applied" : "held for the commissioner, not applied";
    resp.body.error = short;
    resp.body.reason = short;
    return resp;
  }
  function postContractUpdate(url, payload) {
    url = withViewerSession(url);
    return postJson(url, payload).then(function (resp) {
      if (resp.ok) return resp;
      if (resp.body && resp.body.status === "held_for_commissioner") return showHeld(resp);
      return postForm(url, payload).then(function (again) {
        var b = !again.ok && again.body;
        return b && (b.status === "held_for_commissioner" || b.recorded === false) ? showHeld(again) : again;
      });
    });
  }

  // Full tag submit — mirrors submitTagPlanSelection (11216). 2-step:
  // 1) POST /roster-workbench/action with action=load_player (so MFL
  //    "loads" the player into the franchise's active roster context).
  // 2) POST /commish-contract-update with the tag contract payload.
  //
  // On step-2 failure, the desktop rolls back step 1 via action=unload_player.
  // Mobile does the same.
  function submitTag(args) {
    var workerBase = String(args.workerBase || "").replace(/\/+$/, "");
    var actionUrl = workerBase + "/roster-workbench/action";
    var contractUrl = workerBase + "/commish-contract-update?L=" +
      encodeURIComponent(args.leagueId) + "&YEAR=" + encodeURIComponent(args.year);
    var payload = buildTagContractPayload(args);
    var loaded = false;

    return postJson(actionUrl, {
      action: "load_player",
      league_id: args.leagueId,
      season: args.year,
      franchise_id: pad4(args.row.franchise_id),
      player_id: safeStr(args.row.player_id)
    }).then(function (resp) {
      // Undone below only if THIS step put him on the roster. "Skipped" = he was already there: taking him off would drop a rostered player.
      loaded = !!resp.ok && !(resp.body && resp.body.skipped);
      return postContractUpdate(contractUrl, payload);
    }).then(function (resp) {
      if (resp.ok) return { ok: true, status: resp.status, body: resp.body, payload: payload };
      // Roll back the load if step 2 failed.
      var rollback = loaded
        ? postJson(actionUrl, {
            action: "unload_player",
            league_id: args.leagueId,
            season: args.year,
            franchise_id: pad4(args.row.franchise_id),
            player_id: safeStr(args.row.player_id)
          }).catch(function () { return null; })
        : Promise.resolve(null);
      return rollback.then(function () {
        return { ok: false, status: resp.status, body: resp.body, error: (resp.body && resp.body.error) || ("HTTP " + resp.status) };
      });
    });
  }

  // Mirror of desktop submitUntagPlayer (roster_workbench.js:11307). Two
  // steps:
  //   1. POST /commish-contract-update to revert the contract status from
  //      TAG back to whatever it was before the tag was applied.
  //   2. POST /roster-workbench/action with action=unload_player so the
  //      player comes off the active roster. This is what Keith saw on
  //      desktop working: untag = revert contract + unload. Without
  //      step 2 the player stays rostered with the restored contract.
  function submitUntag(args) {
    var workerBase = String(args.workerBase || "").replace(/\/+$/, "");
    var contractUrl = workerBase + "/commish-contract-update?L=" +
      encodeURIComponent(args.leagueId) + "&YEAR=" + encodeURIComponent(args.year);
    var actionUrl = workerBase + "/roster-workbench/action";
    var payload = buildUntagContractPayload(args);
    if (!payload) return Promise.resolve({ ok: false, error: "Missing prior contract data — cannot untag." });
    return postContractUpdate(contractUrl, payload).then(function (resp) {
      if (!resp.ok) {
        return { ok: false, status: resp.status, body: resp.body, error: (resp.body && resp.body.error) || ("HTTP " + resp.status) };
      }
      // Step 2 — unload the player off active. Mirrors desktop
      // submitWorkerRosterAction("unload_player", fid, pid).
      return postJson(actionUrl, {
        action: "unload_player",
        league_id: args.leagueId,
        season: args.year,
        franchise_id: pad4(args.fid),
        player_id: safeStr(args.pid)
      }).then(function (unloadResp) {
        // unload_player may report skipped/idempotent on rosters where
        // the player was already off active — treat as success either way.
        // The contract revert is the load-bearing step; this is cleanup.
        return {
          ok: true,
          status: resp.status,
          body: resp.body,
          payload: payload,
          unload: unloadResp
        };
      }).catch(function (err) {
        // Contract reverted, unload failed — surface so the caller can
        // tell the user to manually drop. Desktop has the same fallback.
        return {
          ok: true,
          contractRestored: true,
          unloadFailed: true,
          unloadError: err && err.message || String(err),
          status: resp.status,
          body: resp.body,
          payload: payload
        };
      });
    });
  }

  window.UPS_FRONT_OFFICE_TAG = {
    effectiveTagSalaryForRow: effectiveTagSalaryForRow,
    effectiveTagFormulaForRow: effectiveTagFormulaForRow,
    buildTagContractInfo: buildTagContractInfo,
    buildTagContractPayload: buildTagContractPayload,
    buildUntagContractPayload: buildUntagContractPayload,
    submitTag: submitTag,
    submitUntag: submitUntag
  };
})();
