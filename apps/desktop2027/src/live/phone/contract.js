// COPY, do not edit: the released phone app's contract.js at 6180ab9d, without its comments. Made by tests/live_phone_copy.check.mjs --write.
// source sha256 410e56edf89dbb82e5245073e12f060be8a53ce3f3e7750316c776466efc1252
/* eslint-disable */
export default function install(self) {
const window = self, globalThis = self, module = undefined, require = undefined, UPS2027 = (self.UPS2027 = self.UPS2027 || {});
(function (root, factory) {
  var node = typeof require === "function";
  var api = factory(node ? require("./format.js") : root.UPS2027.format, node ? require("./reviewed_extensions.js") : root.UPS2027.reviewedExtensions);
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.contract = api; }
})(typeof self !== "undefined" ? self : this, function (F, RX) {
  "use strict";
  function moneyToken(t) {
    var s = F.str(t).toUpperCase().replace(/[$,\s]/g, "");
    if (!s) return null;
    var mult = 1;
    if (/K$/.test(s)) { mult = 1000; s = s.slice(0, -1); }
    else if (/M$/.test(s)) { mult = 1000000; s = s.slice(0, -1); }
    if (!/^\d+(\.\d+)?$/.test(s)) return null;
    return Math.round(Number(s) * mult);
  }
  function parseSpecial(text) {
    var s = F.str(text);
    var out = { raw: s, cl: null, tcv: null, gtd: null, aav: [], y: {}, option: null };
    if (!s) return out;
    var m;
    if ((m = s.match(/(?:^|\|)\s*CL\s*:?\s*(\d+)/i))) out.cl = parseInt(m[1], 10);
    if ((m = s.match(/(?:^|\|)\s*TCV\s*:?\s*([^|]+)/i))) out.tcv = moneyToken(m[1]);
    if ((m = s.match(/(?:^|\|)\s*GTD\s*:?\s*([^|]+)/i))) out.gtd = moneyToken(m[1]);
    if ((m = s.match(/(?:^|\|)\s*AAV\s*:?\s*([^|]+)/i))) {
      out.aav = m[1].split(",").map(moneyToken).filter(function (v) { return v != null; });
    }
    var re = /Y(\d+)\s*-\s*([0-9]+(?:\.[0-9]+)?)\s*K?(\s*Option)?/gi;
    while ((m = re.exec(s))) {
      var idx = parseInt(m[1], 10);
      if (!(idx > 0)) continue;
      var amt = Math.round(parseFloat(m[2]) * 1000);
      if (m[3]) out.option = { idx: idx, amount: amt };
      else out.y[idx] = amt;
    }
    return out;
  }
  function schedule(player, season) {
    var c = parseSpecial(player.special);
    var years = Math.max(0, parseInt(player.years, 10) || 0);
    var raw = player.salary;
    var known = raw != null && typeof raw !== "boolean" && !(typeof raw === "string" && raw.trim() === "") && isFinite(Number(raw));
    var salary = known ? Number(raw) : null;
    var cl = c.cl || 0;
    var idx0 = (cl >= years && years > 0) ? cl - years + 1 : null;
    var out = { parsed: c, cl: cl || null, yearsLeft: years, through: years ? season + years - 1 : null, yearsPlayed: idx0 ? idx0 - 1 : null, rows: [], option: null, notes: [] };
    for (var k = 0; k < years; k++) {
      var amount = null;
      if (k === 0) amount = salary;
      else if (idx0 != null && c.y[idx0 + k] != null) amount = c.y[idx0 + k];
      out.rows.push({ year: season + k, amount: amount });
    }
    if (c.option && idx0 != null) out.option = { year: season + (c.option.idx - idx0), amount: c.option.amount };
    if (idx0 != null && c.y[idx0] != null && salary != null && c.y[idx0] !== salary) out.notes.push("current_year_token_differs");
    return out;
  }
  function history(player, season) {
    var sch = schedule(player, season), c = sch.parsed, years = sch.yearsLeft, cl = sch.cl;
    var out = { length: null, start: null, end: sch.through, yearsLeft: years, rows: [], option: sch.option, earlier: "unknown", missing: 0, complete: false, restructured: restructureYear(c.raw), startWhy: null };
    if (!years) return out;
    var idx0 = cl && cl >= years ? cl - years + 1 : null, conflict = sch.notes.indexOf("current_year_token_differs") >= 0, gap = 0;
    if (idx0 != null) {
      var first = season - (idx0 - 1), rs = out.restructured;
      if (rs != null && rs === first) {
        var ev = restructuredStart(player, season, first, out.end);
        if (ev == null) {
          out.earlier = "restructured";
          for (var j = 1; j < idx0; j++) out.rows.push({ year: first + j - 1, amount: !conflict && c.y[j] != null ? c.y[j] : null, phase: "done" });
          sch.rows.forEach(function (r, k) { out.rows.push({ year: r.year, amount: r.amount, phase: k === 0 ? "now" : "left" }); });
          out.missing = out.rows.filter(function (r) { return r.amount == null; }).length;
          return out;
        }
        out.start = ev.start; out.startWhy = ev.why; out.length = out.end - ev.start + 1;
        for (var yb = ev.start; yb < first; yb++) { gap++; out.rows.push({ year: yb, amount: null, phase: "done" }); }
      } else {
        out.length = cl; out.start = first; out.startWhy = "terms";
      }
      for (var i = 1; i < idx0; i++) {
        var a = !conflict && c.y[i] != null ? c.y[i] : null;
        if (a == null) gap++;
        out.rows.push({ year: first + i - 1, amount: a, phase: "done" });
      }
      out.earlier = out.start === season ? "none" : conflict ? "conflict" : gap ? "partial" : "recorded";
    }
    sch.rows.forEach(function (r, k) { out.rows.push({ year: r.year, amount: r.amount, phase: k === 0 ? "now" : "left" }); });
    out.missing = out.rows.filter(function (r) { return r.amount == null; }).length;
    out.complete = out.earlier !== "unknown" && out.missing === 0;
    return out;
  }
  function restructureYear(text) {
    var re = /restructur(?:ed|e)\s*:?\s*(\d{4})/gi, m, y = null;
    while ((m = re.exec(F.str(text)))) { var v = parseInt(m[1], 10); if (y == null || v > y) y = v; }
    return y;
  }
  function extYears(type) {
    var m = F.str(type).match(/(?:^|-)Ext([12])(?:-|$)/i);
    return m ? parseInt(m[1], 10) : null;
  }
  function restructuredStart(player, season, first, end) {
    var n = extYears(player.type);
    if (n) return end != null && end - first === n ? { start: first, why: "extension" } : null;
    var acq = F.str(player.acquisition).match(/^Auction\b[^()]*\((\d{4})\)\s*$/i);
    if (acq && /(?:^|-)(?:FAA|ERA)(?:-|$)/i.test(F.str(player.type))) {
      var y = parseInt(acq[1], 10);
      if (y <= first && y <= season) return { start: y, why: "auction" };
    }
    return null;
  }
  var LEGACY_EXT_NAMES = { uw: "0001", lh: "0006", cbp: "0002", cleon: "0011", sex: "0007", gride: "0003", hammer: "0005", bb: "0010", ctown: "0009", chivalry: "0009", pg: "0004", creel: "0008", hawks: "0012", hood: "0099", mafia: "0099", blake: "0010" };
  function asciiKey(s) { return F.str(s).toLowerCase().replace(/[^a-z0-9]/g, ""); }
  function looseKey(s) { return F.str(s).toLowerCase().replace(/[\s\x00-\x1f\x80-\x9f]+/g, ""); }
  function latin1Of(s) {
    var out = "", t = F.str(s);
    for (var i = 0; i < t.length; i++) {
      var cp = t.charCodeAt(i), lo = i + 1 < t.length ? t.charCodeAt(i + 1) : 0;
      if (cp >= 0xd800 && cp <= 0xdbff && lo >= 0xdc00 && lo <= 0xdfff) { cp = 0x10000 + ((cp - 0xd800) << 10) + (lo - 0xdc00); i++; }
      var b = cp < 0x80 ? [cp] : cp < 0x800 ? [0xc0 | (cp >> 6), 0x80 | (cp & 63)] : cp < 0x10000 ? [0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63)] : [0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63)];
      for (var j = 0; j < b.length; j++) out += String.fromCharCode(b[j]);
    }
    return out;
  }
  function extLineage(text) {
    var m = F.str(text).match(/(?:^|\|)\s*Ext\s*:\s*([^|]*)/i);
    if (!m) return [];
    return m[1].split(",").map(function (x) { return x.replace(/\s{2,}/g, " ").trim(); }).filter(Boolean);
  }
  function teamForName(name, teams) {
    var hits = {}, a = asciiKey(name), l = looseKey(name);
    (teams || []).forEach(function (t) {
      [t.abbrev, t.name].forEach(function (v) {
        if (!F.str(v)) return;
        if ((a && asciiKey(v) === a) || (l && (looseKey(v) === l || looseKey(latin1Of(v)) === l))) hits[t.id] = true;
      });
    });
    if (a && Object.prototype.hasOwnProperty.call(LEGACY_EXT_NAMES, a)) hits[LEGACY_EXT_NAMES[a]] = true;
    var ids = Object.keys(hits);
    if (ids.length !== 1) return null;
    var cur = (teams || []).filter(function (t) { return t.id === ids[0]; })[0];
    return cur ? cur : null;
  }
  function extension(player, season, teams) {
    var n = extYears(player.type);
    if (!n) return null;
    var h = history(player, season), year = null, why = null;
    if (h.start != null && h.startWhy === "terms") {
      var cl = h.length;
      if (cl === n || cl === n + 1) { year = h.start; why = "terms"; }
    } else if (h.start != null && h.startWhy === "extension") { year = h.start; why = "restructure_bound"; }
    var lin = extLineage(player.special), last = lin.length ? lin[lin.length - 1] : "";
    var t = last ? teamForName(last, teams) : null;
    var verified = why !== "restructure_bound", reviewed = false;
    var rx = RX && RX.lookup ? RX.lookup(player.id, player.type, player.special) : null;
    var rt = rx ? (teams || []).filter(function (x) { return x.id === rx.fid; })[0] : null;
    if (rx && rt && (year == null || year === rx.season)) { t = rt; if (year == null) why = "reviewed"; year = rx.season; verified = true; reviewed = true; }
    return { years: n, year: year, yearWhy: why, by: t ? { id: t.id, name: t.name } : null, byName: last || null, verified: verified, reviewed: reviewed, traded: !!(verified && t && player.franchiseId && t.id !== player.franchiseId), lineage: lin };
  }
  function extensionLine(e) {
    if (!e) return "";
    if (e.verified === false) return "Extended" + (e.year != null ? " · " + e.year : "") + " · team unknown";
    return "Extended" + (e.by ? " by " + e.by.name : "") + (e.year != null ? " · " + e.year : "");
  }
  function aavYears(player, season, teams) {
    var c = parseSpecial(player && player.special), a = c.aav, y = Math.max(0, parseInt(player && player.years, 10) || 0);
    var out = { state: "none", amounts: a.slice(), lines: [], unmapped: [], basis: "none", check: "na" };
    if (!a.length) return out;
    out.state = "unmapped";
    if (!y) { out.basis = "no_years_left"; return out; }
    var end = season + y - 1, n = extYears(player.type), e = n ? extension(player, season, teams) : null, rs = restructureYear(c.raw) != null;
    var near = function (x, v, tol) { return x != null && v != null && Math.abs(x - v) <= tol; };
    var later = null;
    if (!n) {
      if (a.length !== 1) { out.basis = "tiers_without_extension"; return out; }
      out.basis = "fixed_at_signing"; later = a[0];
      out.check = c.cl && c.tcv != null ? (near(a[0] * c.cl, c.tcv, 500 * c.cl) ? "pass" : "fail") : "missing";
      out.lines = [{ from: season, to: season, amount: a[0] }];
    } else {
      var extNow = !!(e && (e.year === season || e.year == null) && y === n + 1);
      if (a.length === 1 && y <= n) {
        out.basis = "added_years"; later = a[0];
        out.check = rs ? "na" : c.cl === n ? (near(n * a[0], c.tcv, 500 * n) ? "pass" : "fail") : c.cl === n + 1 && c.y[1] != null ? (near(c.y[1] + n * a[0], c.tcv, 500 * n) ? "pass" : "fail") : "missing";
        out.lines = [{ from: season, to: season, amount: a[0] }];
      } else if (a.length === 2 && extNow && e.year === season) {
        out.basis = "extension_this_season"; later = a[1];
        out.check = rs ? "na" : c.cl === n + 1 && c.y[1] != null ? (near(c.y[1] + n * a[1], c.tcv, 500 * n) ? "pass" : "fail") : "missing";
        out.lines = [{ from: season, to: season, amount: a[0] }];
      } else { out.basis = a.length === 1 && extNow ? "one_tier_extension_this_season" : "tiers_not_placeable"; return out; }
    }
    out.state = "mapped";
    if (end > season) {
      if (out.check === "pass" || out.check === "na") {
        if (later === out.lines[0].amount && out.basis !== "extension_this_season") out.lines[0].to = end;
        else out.lines.push({ from: season + 1, to: end, amount: later });
      } else for (var yr = season + 1; yr <= end; yr++) out.unmapped.push(yr);
    }
    return out;
  }
  function acquisitionOf(text) {
    var s = F.str(text).trim(), m, yr = null, ym = s.match(/\((\d{4})\)\s*$/);
    if (ym) yr = parseInt(ym[1], 10);
    if (!s) return { kind: "none", words: "", year: null };
    if ((m = s.match(/^(\d{1,2}\.\d{2})(?:\s*\(\d{4}\))?$/))) return { kind: "draft", words: "Rookie Draft, pick " + m[1], year: yr };
    if ((m = s.match(/^Auction\s+(\$[\d,]+)(?:\s*\(\d{4}\))?$/i))) return { kind: "auction", words: "Auction, " + m[1], year: yr };
    if ((m = s.match(/^BB\s+(\$[\d,]+)(?:\s*\(\d{4}\))?$/i))) return { kind: "waiver", words: "Blind bid, " + m[1], year: yr };
    if (/^FCFS$/i.test(s)) return { kind: "waiver", words: "Waiver pickup (FCFS)", year: null };
    if (/^Trade(?:\s*\(\d{4}\))?$/i.test(s)) return { kind: "trade", words: "Trade", year: yr };
    return { kind: "other", words: "", year: null };
  }
  function contractHistory(player, season, teams) {
    var type = F.str(player && player.type), up = type.toUpperCase().split("-"), ev = [], k;
    var h = history(player, season), n = extYears(type), ext = n ? extension(player, season, teams) : null, acq = acquisitionOf(player && player.acquisition);
    var src = null;
    for (k = 1; k < up.length; k++) if (SOURCE_TOKENS[up[k]]) { src = SOURCE_TOKENS[up[k]]; break; }
    var startYear = h.start != null && (h.startWhy === "terms" || h.startWhy === "auction") ? h.start : null;
    var sameAsAcq = src && ((src === "FA Auction" || src === "Expired Rookie Auction") && acq.kind === "auction" || src === "Rookie Draft" && acq.kind === "draft" || src === "Waiver Wire" && acq.kind === "waiver");
    if (src && !sameAsAcq && !n) ev.push({ kind: "origin", words: src + " contract", year: startYear, why: startYear != null ? (h.startWhy === "auction" ? "recorded" : "terms") : null });
    if (acq.kind !== "none" && acq.kind !== "other") {
      var ay = acq.year, aw = ay != null ? "recorded" : null;
      if (ay == null && sameAsAcq && startYear != null) { ay = startYear; aw = h.startWhy === "auction" ? "recorded" : "terms"; }
      ev.push({ kind: acq.kind === "trade" ? "trade" : "acquired", words: acq.kind === "trade" ? "Acquired by trade" : acq.words, year: ay, why: aw });
    }
    var lin = extLineage(player && player.special), added = n ? " (current contract, " + n + (n === 1 ? " year added)" : " years added)") : "";
    var verified = !!(ext && ext.verified !== false), rv = !!(ext && ext.reviewed);
    var lastT = lin.length ? teamForName(lin[lin.length - 1], teams) : null, rvApart = rv && !(lastT && ext.by && lastT.id === ext.by.id);
    var curWhy = !ext || ext.year == null ? null : rv && ext.yearWhy !== "terms" ? "reviewed" : "terms";
    lin.forEach(function (name, i) {
      var t = teamForName(name, teams), cur = verified && !rvApart && i === lin.length - 1;
      ev.push({ kind: "extension", words: "Extended" + (t ? " by " + t.name : " · team not identified") + (cur ? added : n && (!verified || rvApart) ? " (in the extension record)" : ""),
        year: cur ? ext.year : null, why: cur ? curWhy : null, team: t ? { id: t.id, name: t.name } : null });
    });
    if (rvApart) ev.push({ kind: "extension", words: "Extended by " + ext.by.name + added, year: ext.year, why: curWhy, team: { id: ext.by.id, name: ext.by.name }, current: true });
    else if (n && (!lin.length || !verified)) ev.push({ kind: "extension", words: "Extended · " + "team unknown" + added, year: ext ? ext.year : null, why: ext && ext.year != null ? (ext.yearWhy === "restructure_bound" ? "restructure" : "terms") : null, team: null, current: true });
    var re = /restructur(?:ed|e)\s*:?\s*(\d{4})/gi, m, seen = {};
    while ((m = re.exec(F.str(player && player.special)))) { if (!seen[m[1]]) { seen[m[1]] = 1; ev.push({ kind: "restructure", words: "Restructured", year: parseInt(m[1], 10), why: "recorded" }); } }
    if (up[0] === "TAG") ev.push({ kind: "tag", words: "Tagged", year: h.start != null && h.startWhy === "terms" ? h.start : null, why: h.start != null && h.startWhy === "terms" ? "terms" : null });
    if (up.indexOf("MYM") >= 0) ev.push({ kind: "mym", words: "Mid-Year Multi", year: null, why: null });
    var dated = ev.map(function (e, i) { return { e: e, i: i }; }).filter(function (x) { return x.e.year != null; }).sort(function (a, b) { return (a.e.year - b.e.year) || (a.i - b.i); }).map(function (x) { return x.e; });
    var undated = ev.filter(function (e) { return e.year == null; });
    var extTeams = lin.map(function (nm) { return teamForName(nm, teams); }).filter(Boolean).map(function (t) { return { id: t.id, name: t.name }; });
    if (rvApart) extTeams.push({ id: ext.by.id, name: ext.by.name });
    return { events: dated.concat(undated), complete: !undated.length && acq.kind !== "none" && acq.kind !== "other" && acq.kind !== "trade" && (!n || verified),
      extTeams: extTeams, extTeamsComplete: !n || verified, eligibility: "not_shown" };
  }
  function finite(n) { return typeof n === "number" && isFinite(n); }
  function startWeek(row, restructured) {
    var w = row ? row.acquisition_week : null;
    if (!(finite(w) && w >= 2 && w <= 17)) return null;
    return { began: row.years_played === 0 && !restructured, week: w };
  }
  function earned(row) {
    if (!row) return { kind: "unavailable", why: "The UPS cap calculation is not available" };
    if (row.needs_review) return { kind: "unavailable", why: "Not confirmed yet" };
    var rule = row.earned_rule;
    if (rule === "full_year_sub_5k") return { kind: "rule", label: "Full-year rule" };
    if (rule === "ww_earned_na") return { kind: "na", label: "Not applicable" };
    if (rule) return { kind: "unavailable", why: "Not available" };
    if (finite(row.earned)) return { kind: "amount", amount: row.earned };
    return { kind: "unavailable", why: "No earned amount in the calculation" };
  }
  function weekly(row, salary) {
    if (!row || row.needs_review || !(row.years_remaining >= 1)) return { kind: "none" };
    var pay = finite(row.current_year_salary) && row.current_year_salary > 0 ? row.current_year_salary : salary;
    if (!(finite(pay) && pay > 0)) return { kind: "none" };
    if (row.earned_rule === "full_year_sub_5k" || (pay === 1000 && row.cl >= 1 && row.cl <= 4 && row.tcv === 1000 * row.cl)) return { kind: "class", label: "$1K a year" };
    if (row.earned_rule === "ww_earned_na") return { kind: "class", label: "$" + (pay / 1000) + "K a year" };
    if (row.earned_rule) return { kind: "none" };
    var weeks = row.eligible_weeks;
    if (!(finite(weeks) && weeks >= 1 && weeks <= 17)) return { kind: "unknown" };
    return { kind: "amount", amount: Math.round(pay / weeks), from: 18 - weeks, weeks: weeks };
  }
  function fullEarn(row) {
    var f = row && row.full_earn;
    if (!f || row.needs_review || row.basis !== "guarantee_minus_earned" || !(row.penalty > 0)) return null;
    return finite(f.season) && finite(f.week) && f.week >= 1 && f.week <= 17 && f.season > 2000 ? { season: f.season, week: f.week } : null;
  }
  function remainingGuarantee(row) {
    var e = earned(row);
    if (e.kind !== "amount" || !finite(row.guaranteed)) return null;
    return Math.max(0, row.guaranteed - e.amount);
  }
  function cutNow(row) {
    if (!row) return { kind: "unavailable", why: "The cut-cost calculation is not available" };
    if (row.needs_review) return { kind: "unavailable", why: "Not confirmed yet" };
    if (!finite(row.penalty)) return { kind: "unavailable", why: "No cut cost in the calculation" };
    var why = F.str(row.exempt_reason);
    if (!why && row.basis === "guarantee_minus_earned" && finite(row.guaranteed) && finite(row.earned)) {
      why = "Guarantee " + F.money(row.guaranteed) + " minus earned " + F.money(row.earned);
    }
    return { kind: "amount", amount: row.penalty, why: why };
  }
  var CUT_RULES = {
    guarantee_minus_earned: ["guarantee", "", "Guarantee rule: the guaranteed amount not yet earned."],
    no_penalty_zero: ["guarantee", "Fully earned", "Guarantee rule: the guaranteed amount is fully earned, so nothing is owed."],
    one_year_under_5k_exempt: ["none", "No guarantee", "No-guarantee rule: a one-year original contract under $5K is cut free."],
    ww_under_5k_exempt: ["none", "No guarantee", "No-guarantee rule: a waiver pickup of $4K or less in its final year is cut free."],
    ww_under_5k_earned_na: ["none", "No guarantee", "No-guarantee rule: a waiver pickup of $4K or less in its final year is cut free."],
    full_year_1k_contract: ["onek", "$1K rule", "$1K drop rule: a contract worth under $5K costs $1K to cut while two or more years remain, and nothing in its final year."],
    tcv_under_5k_flat: ["onek", "$1K rule", "$1K drop rule: a contract worth under $5K costs $1K to cut while two or more years remain, and nothing in its final year."],
    tcv_under_5k_final_year_exempt: ["onek", "$1K rule", "$1K drop rule: a contract worth under $5K costs $1K to cut while two or more years remain, and nothing in its final year."],
    taxi_exempt: ["taxi", "Taxi", "Taxi rule: a taxi-eligible player is cut cap-free."],
    taxi_callup_exempt: ["taxi", "Taxi", "Taxi rule: a taxi-eligible player is cut cap-free."],
    taxi_eligible_exempt: ["taxi", "Taxi", "Taxi rule: a taxi-eligible player is cut cap-free."]
  };
  function cutRule(row) {
    var b = row && typeof row.basis === "string" ? row.basis : "";
    var r = Object.prototype.hasOwnProperty.call(CUT_RULES, b) ? CUT_RULES[b] : null;
    if (!r) return { rule: "unknown", tag: "", words: "Cut rule not available." };
    var tag = r[0] === "guarantee" && finite(row.penalty) && row.penalty === 0 ? "Fully earned" : r[1];
    return { rule: r[0], tag: tag, words: r[2] };
  }
  var SOURCE_TOKENS = { DRAFT: "Rookie Draft", FAA: "FA Auction", ERA: "Expired Rookie Auction", WW: "Waiver Wire" };
  function describe(player) {
    var type = F.str(player && player.type), parts = type.split("-"), up = parts.map(function (x) { return x.toUpperCase(); });
    var acq = F.str(player && player.acquisition).trim();
    var out = { type: null, source: null, sourceNote: null, changes: [], structure: null, structureWhy: null };
    out.type = up[0] === "VET" ? "Veteran" : up[0] === "ROOKIE" ? "Rookie" : null;
    for (var i = 1; i < up.length; i++) if (SOURCE_TOKENS[up[i]]) { out.source = SOURCE_TOKENS[up[i]]; break; }
    var fcfs = /^FCFS$/i.test(acq), bb = /^BB\s+\$[\d,]+(?:\s*\(\d{4}\))?$/i.test(acq), draft = /^\d{1,2}\.\d{2}(?:\s*\(\d{4}\))?$/.test(acq), auction = /^Auction\s+\$[\d,]+(?:\s*\(\d{4}\))?$/i.test(acq);
    if (!out.source) out.source = draft ? "Rookie Draft" : bb || fcfs ? "Waiver Wire" : auction ? "Auction" : null;
    if (out.source === "Waiver Wire" && fcfs) out.source = "Waiver Wire (FCFS)";
    if (!out.source && /^Trade\b/i.test(acq)) out.sourceNote = "Acquired by trade";
    var n = extYears(type);
    out.extended = n || null;
    if (n) { out.source = "Extension"; out.sourceNote = null; }
    if (up.indexOf("MYM") >= 0) out.changes.push("Mid-Year Multi");
    var rs = restructureYear(player && player.special);
    if (rs != null) out.changes.push("Restructured " + rs);
    if (up[0] === "TAG") out.changes.push("Tag");
    var last = up[up.length - 1], c = parseSpecial(player && player.special);
    if (last === "FL") out.structure = "Front-loaded";
    else if (last === "BL") out.structure = "Back-loaded";
    else {
      var ys = [], k;
      for (k = 1; c.y[k] != null; k++) ys.push(c.y[k]);
      if (c.cl === 1 || up.indexOf("MYM") >= 0) out.structure = "Flat";
      else if (n === 1) out.structure = "Flat";
      else if (n === 2) {
        var a = ys.length >= 2 && c.cl != null && ys.length === c.cl ? ys.slice(-2) : null;
        out.structure = !a ? null : a[0] === a[1] ? "Flat" : a[0] > a[1] ? "Front-loaded" : "Back-loaded";
      } else if (ys.length && c.cl != null && ys.length === c.cl && ys.every(function (v) { return v === ys[0]; })) out.structure = "Flat";
      if (n === 1 && out.structure === "Flat") out.structureWhy = "one_year_extension";
    }
    return out;
  }
  return { moneyToken: moneyToken, parseSpecial: parseSpecial, schedule: schedule, history: history, restructureYear: restructureYear, extYears: extYears,
    extLineage: extLineage, teamForName: teamForName, extension: extension, extensionLine: extensionLine, aavYears: aavYears, acquisitionOf: acquisitionOf, contractHistory: contractHistory, LEGACY_EXT_NAMES: LEGACY_EXT_NAMES, startWeek: startWeek, earned: earned, remainingGuarantee: remainingGuarantee, weekly: weekly, fullEarn: fullEarn, cutNow: cutNow,
    cutRule: cutRule, CUT_RULES: CUT_RULES, describe: describe };
});
}
