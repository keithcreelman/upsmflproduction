/* site/m/front_office_extend_submit.js
 *
 * VERBATIM MIRROR of the extension option transform + submit pipeline
 * in site/rosters/roster_workbench.js. Mobile fetches the same
 * extension_previews_<year>.json that Front Office consumes, applies
 * the same case-A/case-B reshape (so 1-yr-remaining and expired-rookie
 * cases come out identical), then POSTs the same payload to
 * /commish-contract-update.
 *
 * DO NOT EDIT logic. Source-of-truth lines (roster_workbench.js):
 *   safeStr (201) · safeInt (226) · pad4 (315) · formatContractK (361)
 *   normalizeExtensionTermValue (1010)
 *   normalizeExtensionLoadedIndicator (1017)
 *   extensionOptionKey (1025)
 *   extensionActionLabel (1042) · extensionOptionSummary (1049)
 *   extensionSalaryToSendFromPreview (1076)
 *   normalizeExtensionPreviewRow (1085) · normalizeExtensionPreviewRows (1149)
 *   parseContractYearValues (1604)
 *   playerExtensionOptions (1369)  — case-A / case-B reshape
 *   submitExtensionUpdate (10839)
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
  function asArray(v) {
    if (Array.isArray(v)) return v;
    if (v == null || v === "") return [];
    return [v];
  }
  function formatContractK(amount) {
    var dollars = Math.round(safeNum(amount, 0));
    if (dollars <= 0) return "0K";
    var k = dollars / 1000;
    var text = Math.round(k * 10) / 10;
    return String(text).replace(/\.0$/, "") + "K";
  }
  function money(n) {
    var v = Math.round(safeNum(n, 0));
    var sign = v < 0 ? "-" : "";
    var abs = Math.abs(v);
    try {
      return sign + "$" + abs.toLocaleString("en-US");
    } catch (e) {
      return sign + "$" + String(abs);
    }
  }
  function parseContractMoneyToken(token) {
    var raw = safeStr(token).toUpperCase().replace(/\$/g, "");
    if (!raw) return 0;
    var cleaned = raw.replace(/[^0-9K.\-]/g, "");
    if (!cleaned) return 0;
    var mult = cleaned.indexOf("K") !== -1 ? 1000 : 1;
    cleaned = cleaned.replace(/K/g, "");
    if (!cleaned) return 0;
    var num = Number(cleaned);
    if (!isFinite(num)) return 0;
    var amount = Math.round(num * mult);
    if (mult === 1 && amount > 0 && amount < 1000) amount *= 1000;
    return amount;
  }
  function parseContractYearValues(contractInfo) {
    var info = safeStr(contractInfo);
    var out = Object.create(null);
    if (!info) return out;
    var re = /Y(\d+)\s*-\s*([0-9]+(?:\.[0-9]+)?K?)(?=\s*(?:,|\||Y\d+\s*-|$))/ig;
    var match;
    while ((match = re.exec(info))) {
      var idx = safeInt(match[1], 0);
      var amount = parseContractMoneyToken(match[2]);
      if (idx > 0 && amount > 0) out[idx] = amount;
    }
    return out;
  }
  function normalizeExtensionTermValue(term) {
    var raw = safeStr(term).toUpperCase();
    if (raw === "2" || raw.indexOf("2YR") === 0) return 2;
    if (raw === "1" || raw.indexOf("1YR") === 0) return 1;
    return 0;
  }
  // ── Canonical contract-status casing ────────────────────────────────────
  // MFL stores contractStatus verbatim, so whatever this file sends becomes the
  // contract. `.toUpperCase()` was applied to the status before sending, which
  // wrote **VET-EXT1** instead of the canonical **Vet-Ext1** — caught by the
  // nightly reconcile on Will Anderson (2026-08-25, extension submitted from
  // mobile 2026-08-24). Sam Darnold carried the same drift two days earlier.
  //
  // Uppercasing is fine for COMPARISON and stays where it is used that way. It
  // is never right for a value being written.
  var CANONICAL_CONTRACT_STATUS = (function () {
    var out = {};
    ["Rookie-Draft", "Rookie-FAA", "Rookie-WW", "Rookie-MYM",
     "Vet-FAA", "Vet-ERA", "Vet-WW", "Vet-MYM", "Vet-Ext1", "Vet-Ext2"].forEach(function (base) {
      ["", "-FL", "-BL"].forEach(function (suf) { out[(base + suf).toUpperCase()] = base + suf; });
    });
    out.TAG = "Tag";
    return out;
  })();
  // Returns the canonical spelling when we recognise the status, and the value
  // UNCHANGED when we do not — never a guess, and never a silent uppercase.
  function canonicalContractStatus(value) {
    var raw = safeStr(value);
    if (!raw) return "";
    return CANONICAL_CONTRACT_STATUS[raw.toUpperCase()] || raw;
  }
  function normalizeExtensionLoadedIndicator(indicator) {
    var raw = safeStr(indicator).toUpperCase();
    if (!raw || raw === "NONE") return "NONE";
    if (raw === "FL") return "FL";
    if (raw === "BL") return "BL";
    return raw;
  }
  function extensionOptionKey(row) {
    var explicit = safeStr(row && (row.optionKey || row.option_key));
    if (explicit) return explicit;
    var years = safeInt(row && row.yearsToAdd, 0);
    if (years !== 1 && years !== 2) {
      years = normalizeExtensionTermValue(row && (row.extension_term || row.extensionTerm || row.term));
    }
    var loaded = normalizeExtensionLoadedIndicator(row && (row.loadedIndicator || row.loaded_indicator));
    var status = safeStr(
      row && (row.contractStatus || row.new_contract_status || row.contract_status)
    ).toUpperCase();
    var info = safeStr(
      row && (row.contractInfo || row.preview_contract_info_string || row.contract_info)
    );
    return [String(years || 0), loaded || "NONE", status, info].join("|");
  }
  function extensionActionLabel(option) {
    if (!option) return "Extend";
    var label = "Extend " + (safeInt(option.yearsToAdd, 0) === 2 ? "2Y" : "1Y");
    if (safeStr(option.loadedIndicator) !== "NONE") label += " " + safeStr(option.loadedIndicator);
    return label;
  }
  function extensionOptionSummary(option) {
    var parts = [];
    var contractLength = safeInt(option && option.contractLength, 0);
    var yearsToAdd = safeInt(option && option.yearsToAdd, 0);
    if (contractLength > 0) parts.push(String(contractLength) + " years");
    if (safeInt(option && option.futureAav, 0) > 0) {
      var aavLabel = (contractLength > yearsToAdd && yearsToAdd > 0) ? "Future AAV " : "AAV ";
      parts.push(aavLabel + money(option.futureAav));
    }
    if (safeInt(option && option.tcv, 0) > 0) parts.push("TCV " + money(option.tcv));
    if (safeStr(option && option.loadedIndicator) === "FL") parts.push("Front-loaded");
    if (safeStr(option && option.loadedIndicator) === "BL") parts.push("Back-loaded");
    return parts.join(" | ");
  }
  function extensionSalaryToSendFromPreview(contractInfo, contractLength, fallbackFutureAav, fallbackCurrentAav) {
    // MFL `salary` = the CURRENT-year salary = the Y1 token (the preview schedule
    // is 1-indexed from the season being played now). Reading yearValues[
    // contractLength] shipped the LAST/extension-year salary (Hurts: 52K instead
    // of the live 67K). Prefer Y1; fall back to the current-year AAV, then future.
    // NEVER anchor to player.salary. (contractLength kept for signature stability.)
    var yearValues = parseContractYearValues(contractInfo);
    if (yearValues[1] > 0) return safeInt(yearValues[1], 0);
    var current = safeInt(fallbackCurrentAav, 0);
    if (current > 0) return current;
    return Math.max(0, safeInt(fallbackFutureAav, 0));
  }
  function normalizeExtensionPreviewRow(row) {
    var yearsToAdd = safeInt(row && row.yearsToAdd, 0);
    if (yearsToAdd !== 1 && yearsToAdd !== 2) {
      yearsToAdd = normalizeExtensionTermValue(row && (row.extension_term || row.extensionTerm || row.term));
    }
    var contractLength = safeInt(
      row && (
        row.contractLength != null
          ? row.contractLength
          : (row.new_contract_length != null
              ? row.new_contract_length
              : (row.contract_year != null ? row.contract_year : row.contractYear))
      ),
      0
    );
    var contractInfo = safeStr(
      row && (row.contractInfo || row.preview_contract_info_string || row.contract_info)
    );
    var contractStatus = canonicalContractStatus(
      row && (row.contractStatus || row.new_contract_status || row.contract_status)
    );
    var currentAav = safeInt(
      row && (
        row.currentAav != null
          ? row.currentAav
          : (row.new_aav_current != null ? row.new_aav_current : (row.newAavCurrent != null ? row.newAavCurrent : row.current_salary))
      ),
      0
    );
    var futureAav = safeInt(
      row && (
        row.futureAav != null
          ? row.futureAav
          : (row.new_aav_future != null ? row.new_aav_future : (row.newAavFuture != null ? row.newAavFuture : row.salary))
      ),
      0
    );
    var tcv = safeInt(
      row && (row.tcv != null ? row.tcv : (row.new_TCV != null ? row.new_TCV : row.newTcv)),
      0
    );
    var loadedIndicator = normalizeExtensionLoadedIndicator(
      row && (row.loadedIndicator || row.loaded_indicator)
    );
    var salaryToSend = extensionSalaryToSendFromPreview(contractInfo, contractLength, futureAav, currentAav);

    if (!yearsToAdd || contractLength <= 0 || !contractInfo || !contractStatus || salaryToSend <= 0) {
      return null;
    }

    return {
      optionKey: extensionOptionKey(row),
      yearsToAdd: yearsToAdd,
      loadedIndicator: loadedIndicator,
      contractLength: contractLength,
      contractStatus: contractStatus,
      contractInfo: contractInfo,
      currentAav: currentAav,
      futureAav: futureAav,
      tcv: tcv,
      salaryToSend: salaryToSend
    };
  }
  function normalizeExtensionPreviewRows(rows) {
    var out = [];
    var seen = Object.create(null);
    var list = asArray(rows);
    for (var i = 0; i < list.length; i += 1) {
      var option = normalizeExtensionPreviewRow(list[i]);
      if (!option) continue;
      if (seen[option.optionKey]) continue;
      seen[option.optionKey] = true;
      out.push(option);
    }
    return out;
  }

  // playerExtensionOptions case-A/case-B reshape (1369). The previews JSON
  // is computed against a roster snapshot; this re-aligns options to the
  // player's LIVE cy and salary so Y1/Y2/TCV are right.
  function applyExtensionOptionReshape(options, rosterRow) {
    if (!Array.isArray(options) || !options.length) return options || [];
    var yearsRemaining = safeInt(rosterRow && rosterRow.contractYear, 0);
    var currentSalary = safeInt(rosterRow && rosterRow.salary, 0);

    function cleanExtSegment(info) {
      return info.replace(/(Ext:\s*)([^|]*)/i, function (_m, pfx, body) {
        var cleaned = String(body).replace(/[^\x20-\x7E]/g, "");
        cleaned = cleaned.replace(/\s{2,}/g, " ").replace(/^[,\s]+|[,\s]+$/g, "");
        return pfx + cleaned;
      });
    }

    return options.map(function (opt) {
      if (!opt) return opt;
      var yearsToAdd = safeInt(opt.yearsToAdd, 0);
      if (yearsToAdd !== 1 && yearsToAdd !== 2) return opt;
      var futureAav = safeInt(opt.futureAav, 0);
      if (!futureAav) return opt;
      var originalInfo = safeStr(opt.contractInfo);

      // CASE A — cy === 1 with current salary. Y1 = current salary,
      // Y2+ = futureAav. Length = 1 + yearsToAdd.
      // NOTE: an earlier "re-anchor futureAav to live salary" attempt
      // (2026-06-27) was REVERTED — the snapshot anchors to the AAV, not the
      // loaded current-year salary, so a uniform shift to player.salary
      // corrupted loaded contracts. Stale snapshots are fixed at the source.
      if (yearsRemaining === 1 && currentSalary > 0) {
        var fixedTcvA = currentSalary + futureAav * yearsToAdd;
        var yearTokensA = ["Y1-" + formatContractK(currentSalary)];
        for (var y = 0; y < yearsToAdd; y += 1) {
          yearTokensA.push("Y" + (y + 2) + "-" + formatContractK(futureAav));
        }
        var rebuiltA = originalInfo
          .replace(/CL\s+\d+/i, "CL " + (1 + yearsToAdd))
          .replace(/TCV\s+[\d.]+K?/i, "TCV " + formatContractK(fixedTcvA))
          .replace(/Y1-[\d.]+K?/ig, yearTokensA[0])
          .replace(/Y2-[\d.]+K?/ig, yearTokensA[1] || "Y2-0K")
          .replace(/Y3-[\d.]+K?/ig, yearTokensA[2] || "Y3-0K");
        var gtdA = fixedTcvA > 4000 ? Math.round(fixedTcvA * 0.75) : Math.max(0, fixedTcvA - currentSalary);
        rebuiltA = rebuiltA.replace(/GTD:\s*[\d.]+K?/i, "GTD: " + formatContractK(gtdA));
        return Object.assign({}, opt, {
          contractLength: 1 + yearsToAdd,
          tcv: fixedTcvA,
          contractInfo: cleanExtSegment(rebuiltA),
          salaryToSend: currentSalary
        });
      }

      // CASE B — expired rookie (cy <= 0). Fresh contract, all years at
      // futureAav, length = yearsToAdd.
      if (yearsRemaining <= 0) {
        var fixedTcvB = futureAav * yearsToAdd;
        var yearTokensB = [];
        for (var i = 1; i <= yearsToAdd; i += 1) {
          yearTokensB.push("Y" + i + "-" + formatContractK(futureAav));
        }
        var parts = originalInfo.split("|");
        var yearJoined = yearTokensB.join(", ");
        var gtdB = fixedTcvB > 4000 ? Math.round(fixedTcvB * 0.75) : 0;
        var rebuiltParts = parts.map(function (p) {
          var seg = p.replace(/^\s+|\s+$/g, "");
          if (/^CL\s+/i.test(seg)) return "CL " + yearsToAdd;
          if (/^TCV\s+/i.test(seg)) return "TCV " + formatContractK(fixedTcvB);
          if (/^AAV\s+/i.test(seg)) return "AAV " + formatContractK(futureAav);
          if (/^Y\d+-/i.test(seg)) return yearJoined;
          if (/^GTD:/i.test(seg)) return "GTD: " + formatContractK(gtdB);
          return seg;
        });
        var rebuiltB = cleanExtSegment(rebuiltParts.join("|"));
        return Object.assign({}, opt, {
          contractLength: yearsToAdd,
          tcv: fixedTcvB,
          currentAav: futureAav,
          contractInfo: rebuiltB,
          salaryToSend: futureAav
        });
      }

      return Object.assign({}, opt, { contractInfo: cleanExtSegment(originalInfo) });
    });
  }

  // ── END verbatim mirror ──────────────────────────────────────────────

  // ── HTTP submit helpers (same pattern as Tag) ──────────────────────────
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
      var v = payload[k]; if (v == null) return;
      form.append(k, String(v));
    });
    return fetch(url, {
      method: "POST", mode: "cors", credentials: "omit",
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
    var short = resp.body.recorded === false ? "not saved, message the commissioner" : "held for the commissioner, not applied";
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

  // Build the extension submit payload — exactly matches the desktop
  // submitExtensionUpdate body (10853-10881). contract_year is the
  // FULL extension length (per fix #184), not -1.
  function buildExtensionPayload(args) {
    var leagueId = safeStr(args.leagueId);
    var year = safeStr(args.year);
    var option = args.option || {};
    var rosterRow = args.rosterRow || {};
    return {
      L: leagueId, YEAR: year,
      type: "MANUAL_CONTRACT_UPDATE",
      submission_kind: "extension",
      dry_run: args.dryRun ? 1 : 0,
      source: "ups-mobile-extension-submit",
      leagueId: leagueId, year: year,
      player_id: safeStr(args.pid),
      player_name: safeStr(args.playerName),
      franchise_id: pad4(args.fid),
      franchise_name: safeStr(args.franchiseName),
      position: safeStr(args.position),
      salary: safeInt(option.salaryToSend, 0),
      contract_year: Math.max(0, safeInt(option.contractLength, 0)),
      contract_status: safeStr(option.contractStatus),
      contract_info: safeStr(option.contractInfo),
      prior_contract_status: safeStr(rosterRow.contractStatus),
      prior_salary: safeInt(rosterRow.salary, 0),
      prior_contract_year: safeInt(rosterRow.contractYear, 0),
      prior_contract_info: safeStr(rosterRow.contractInfo),
      submitted_at_utc: new Date().toISOString(),
      commish_override_flag: args.commishOverride ? 1 : 0
    };
  }

  function submitExtension(args) {
    var workerBase = String(args.workerBase || "").replace(/\/+$/, "");
    var url = workerBase + "/commish-contract-update?L=" +
      encodeURIComponent(args.leagueId) + "&YEAR=" + encodeURIComponent(args.year);
    var payload = buildExtensionPayload(args);
    return postContractUpdate(url, payload).then(function (resp) {
      if (resp.ok) return { ok: true, status: resp.status, body: resp.body, payload: payload };
      // Prefer the worker's human-readable `reason` (e.g. the STALE_CURRENT_SALARY
      // guard) over the raw error code so the picker shows "reload the form…".
      return { ok: false, status: resp.status, body: resp.body,
               error: (resp.body && (resp.body.reason || resp.body.error)) || ("HTTP " + resp.status) };
    });
  }

  // Load + filter extension previews for a single player. Returns the
  // final reshaped options array (after case-A/case-B transform) — ready
  // to render in the picker.
  function loadOptionsForPlayer(args) {
    var year = safeStr(args.year);
    var pid = safeStr(args.pid);
    var fid = pad4(args.fid);
    var rosterRow = args.rosterRow || null;
    var url = "https://keithcreelman.github.io/upsmflproduction/trades/extension_previews_" + encodeURIComponent(year) + ".json";
    return fetch(url, { mode: "cors", credentials: "omit", cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (!data) return [];
        var rows = Array.isArray(data) ? data : (Array.isArray(data.rows) ? data.rows : []);
        var filtered = rows.filter(function (row) {
          if (!row) return false;
          if (safeStr(row.player_id) !== pid) return false;
          if (fid && pad4(row.franchise_id) !== fid) return false;
          return true;
        });
        var normalized = normalizeExtensionPreviewRows(filtered);
        return applyExtensionOptionReshape(normalized, rosterRow);
      })
      .catch(function () { return []; });
  }

  // ── 2-year LOADED (FL/BL) extension ─────────────────────────────────────
  // Verbatim-logic mirror of desktop openExtensionLoadedForm + submitExtensionLoaded
  // (v2/front_office.js 3808-3942). Y1 stays at the CURRENT salary; the owner
  // free-keys Y2 and Y3 auto-fills so Y2+Y3 == futureAav×2. FL/BL from the
  // Y2-vs-Y3 shape; each extension year ≥ 20% of the extension total (§C4.3).
  // The result is fed to the SAME submitExtension() path as a flat option.
  function fmtKbare(n) {
    var dollars = Math.round(Number(n) || 0);
    if (dollars <= 0) return "0";
    return String(Math.round(dollars / 100) / 10).replace(/\.0$/, "") + "K";
  }
  function roundToK(n) { return Math.round(safeInt(n, 0) / 1000) * 1000; }
  function guaranteeForContract(tcv, years) {   // §D1, verbatim from desktop
    var t = safeInt(tcv, 0);
    if (t > 4000) return Math.round(t * 0.75);
    return safeInt(years, 0) >= 2 ? 1000 : 0;
  }
  // Constraints derived from the flat +2Y option's futureAav (the escalated AAV).
  function loadedExtensionConstraints(rosterRow, futureAav) {
    var fa = safeInt(futureAav, 0);
    var extensionTotal = fa * 2;
    var currentSalary = Math.max(1000, roundToK(safeInt(rosterRow && rosterRow.salary, 0)));
    var minExtYear = Math.max(1000, Math.ceil(extensionTotal * 0.2 / 1000) * 1000);
    return { currentSalary: currentSalary, futureAav: fa, extensionTotal: extensionTotal, minExtYear: minExtYear };
  }
  function validateLoadedExtensionYears(y2, y3, minExtYear) {
    if (y2 % 1000 !== 0 || y3 % 1000 !== 0) return "Each extension year must be a whole $1,000 increment.";
    if (y2 < minExtYear || y3 < minExtYear) return "Each extension year must be ≥ " + money(minExtYear) + " (20% of the total).";
    return "";
  }
  // Build the submitExtension() `option` for a loaded extension. Y3 auto-fills.
  function buildLoadedExtensionOption(constraints, y2Raw) {
    var cur = constraints.currentSalary;
    var total = constraints.extensionTotal;
    var y2 = roundToK(y2Raw);
    var y3 = total - y2;
    var suffix = y2 > y3 ? "-FL" : y2 < y3 ? "-BL" : "";
    var status = "Vet-Ext2" + suffix;
    var tcv = cur + y2 + y3;
    var gtd = guaranteeForContract(tcv, 3);
    var futureAav = Math.round((y2 + y3) / 2);
    var contractInfo =
      "CL 3" +
      "|TCV " + fmtKbare(tcv) +
      "|AAV " + fmtKbare(cur) + ", " + fmtKbare(futureAav) +
      "|Y1-" + fmtKbare(cur) + ", Y2-" + fmtKbare(y2) + ", Y3-" + fmtKbare(y3) +
      "|GTD: " + fmtKbare(gtd);
    return {
      optionKey: "ext2-loaded", yearsToAdd: 2, contractLength: 3,
      // MFL salary = the CURRENT-year (Y1, locked) salary — NOT the first
      // extension year (y2). Y1 stays at `cur` on a loaded extension.
      salaryToSend: cur, contractStatus: status, contractInfo: contractInfo,
      tcv: tcv, gtd: gtd, futureAav: futureAav, yrs: [cur, y2, y3], status: status, loaded: true
    };
  }

  window.UPS_FRONT_OFFICE_EXT = {
    normalizeExtensionPreviewRow: normalizeExtensionPreviewRow,
    normalizeExtensionPreviewRows: normalizeExtensionPreviewRows,
    applyExtensionOptionReshape: applyExtensionOptionReshape,
    extensionActionLabel: extensionActionLabel,
    extensionOptionSummary: extensionOptionSummary,
    loadOptionsForPlayer: loadOptionsForPlayer,
    buildExtensionPayload: buildExtensionPayload,
    submitExtension: submitExtension,
    loadedExtensionConstraints: loadedExtensionConstraints,
    validateLoadedExtensionYears: validateLoadedExtensionYears,
    buildLoadedExtensionOption: buildLoadedExtensionOption
  };
})();
