// COPY, do not edit: the released phone app's adjust.js at 6180ab9d, without its comments. Made by tests/live_phone_copy.check.mjs --write.
// source sha256 23c7ae6096e4d673fa757fbe0313553bf998cb3768f13b7648e888778bb8c395
/* eslint-disable */
export default function install(self) {
const window = self, globalThis = self, module = undefined, require = undefined, UPS2027 = (self.UPS2027 = self.UPS2027 || {});
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(req ? require("./format.js") : root.UPS2027.format, req ? require("./contract.js") : root.UPS2027.contract, req ? require("./reviewed_names.js") : root.UPS2027.reviewedNames);
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.adjust = api; }
})(typeof self !== "undefined" ? self : this, function (F, C, N) {
  "use strict";
  var CATEGORIES = ["Cut Penalty", "Traded Salary", "FA Auction Fine", "Rounding", "Other"];
  var UNKNOWN_PLAYER = "Player Unknown";
  function pad4(v) { var d = String(v == null ? "" : v).trim(); return /^\d{1,4}$/.test(d) ? ("0000" + d).slice(-4) : ""; }
  function amountOf(v) {
    if (typeof v === "number") return isFinite(v) ? v : null;
    if (typeof v === "string" && /^-?\d+(?:\.\d+)?$/.test(v.trim())) return Number(v.trim());
    return null;
  }
  var P_TRADE = /^UPS traded salary settlement \(([A-Za-z0-9_. -]{1,60})\): net [+-]?\d+(?:\.\d+)?K$/;
  var P_ROUND = /^UPS drop penalty rounding (.+) -?\d+(?:\.\d+)? id:ups_drop_rounding_\d{4}_\d{4}$/;
  var P_RULE2 = /^UPS RULE 2 missed nomination \d{4}-\d{2}-\d{2} offense \d+(?: id:\S+)?$/;
  var P_CUT = /^UPS drop penalty (.+) -?\d+(?:\.\d+)? id:(\S+)$/;
  var K_PLAYER = /^(\d{1,9})_(\d{10})$/, K_ADDDROP = /^adddrop\d{4}_\d+\.\d+$/;
  function classify(text) {
    var s = typeof text === "string" ? text.trim() : "";
    if (!s) return null;
    if (P_TRADE.test(s)) return { category: "Traded Salary", idForm: null, playerId: null };
    if (P_ROUND.test(s)) return { category: "Rounding", idForm: null, playerId: null };
    if (P_RULE2.test(s)) return { category: "FA Auction Fine", idForm: null, playerId: null };
    var m = P_CUT.exec(s);
    if (m) {
      var key = m[2], pm = K_PLAYER.exec(key);
      if (pm) return { category: "Cut Penalty", idForm: "player", playerId: pm[1], key: key };
      if (K_ADDDROP.test(key)) return { category: "Cut Penalty", idForm: "adddrop", playerId: null, key: key };
    }
    return null;
  }
  var D_RULE2 = /^UPS RULE 2 missed nomination (\d{4}-\d{2}-\d{2}) offense (\d+)(?: id:\S+)?$/;
  function detailOf(text, category) {
    var s = typeof text === "string" ? text.trim() : "", m;
    if (category === "FA Auction Fine" && (m = D_RULE2.exec(s))) return { kind: "rule2_missed_nomination", date: m[1], nth: Number(m[2]) };
    if (category === "Traded Salary" && (m = P_TRADE.exec(s))) return { kind: /^3-way /.test(m[1]) ? "three_team" : "trade" };
    return null;
  }
  var ET_DATE = typeof Intl !== "undefined" && Intl.DateTimeFormat ? new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }) : null;
  function etDate(v) {
    var n = typeof v === "number" ? v : typeof v === "string" && /^\d{10,13}$/.test(v.trim()) ? Number(v.trim()) : NaN;
    if (!isFinite(n) || Math.floor(n) !== n) return null;
    var sec = n >= 1e11 ? n / 1000 : n;
    if (!(sec >= 1500000000 && sec <= 2000000000) || !ET_DATE) return null;
    var m = {};
    try { ET_DATE.formatToParts(new Date(Math.floor(sec) * 1000)).forEach(function (p) { m[p.type] = p.value; }); } catch (e) { return null; }
    return m.year && m.month && m.day ? m.year + "-" + m.month + "-" + m.day : null;
  }
  function etDateFromIso(s) {
    if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(s.trim())) return null;
    var ms = Date.parse(s.trim());
    return isFinite(ms) ? etDate(Math.round(ms / 1000) * 1000) : null;
  }
  function zeroByCat() { var o = {}; CATEGORIES.forEach(function (c) { o[c] = 0; }); return o; }
  function newResult(season) {
    return { season: season, items: [], unverified: 0, unverifiedWhy: {}, duplicates: 0, byCategory: zeroByCat(), total: 0, reconciled: false, mismatch: null };
  }
  function addUnverified(res, why) { res.unverified++; res.unverifiedWhy[why] = (res.unverifiedWhy[why] || 0) + 1; }
  function finish(res, expectedTotal) {
    res.items.forEach(function (it) { res.byCategory[it.category] += it.amount; res.total += it.amount; });
    var exp = amountOf(expectedTotal);
    if (exp == null) { res.reconciled = false; res.mismatch = "no total to reconcile to"; }
    else if (res.unverified > 0) { res.reconciled = false; res.mismatch = res.unverified + " record" + (res.unverified === 1 ? "" : "s") + " could not be verified"; }
    else if (Math.abs(res.total - exp) > 0.5) { res.reconciled = false; res.mismatch = "the items do not add up to the total"; }
    else res.reconciled = true;
    return res;
  }
  function parseTeamRows(rows, o) {
    var res = newResult(o.season), seen = {};
    if (!Array.isArray(rows)) { res.unverified = 0; res.reconciled = false; res.mismatch = "no adjustment rows were read"; res.unavailable = true; return res; }
    rows.forEach(function (r) {
      var amt = amountOf(r && r.amount), fid = pad4(r && r.franchise_id);
      if (amt == null) return addUnverified(res, "amount");
      if (!fid || fid !== o.fid) return addUnverified(res, "team");
      if (!(o.season >= 2000)) return addUnverified(res, "season");
      var text = typeof (r && r.explanation) === "string" ? r.explanation.trim() : "";
      var cl = classify(text), tok = cl && cl.key ? cl.key : ((/ id:(\S+)/.exec(text) || [])[1] || null);
      if (tok) {
        var k = tok + "|" + amt;
        if (seen[k]) { res.duplicates++; return; }
        seen[k] = true;
      }
      var item = { category: cl ? cl.category : "Other", amount: amt, season: o.season, playerId: null, playerName: null, nameSource: null, cutDate: null, detail: cl ? detailOf(text, cl.category) : null };
      if (cl && cl.idForm === "player") {
        item.playerId = cl.playerId;
        if (typeof o.resolveName === "function") { var nm = o.resolveName(cl.playerId); if (nm) { item.playerName = nm; item.nameSource = "direct"; } }
        item.cutDate = etDate(Number(K_PLAYER.exec(cl.key)[2]));
      } else if (cl && cl.idForm === "adddrop" && tok && N) {
        var rv = N.lookup(cl.key, fid, o.season, amt);
        if (rv) { item.playerId = rv.id; item.playerName = rv.name; item.nameSource = "reviewed_mapping"; item.cutDate = /^\d{4}-\d{2}-\d{2}$/.test(rv.cutDate || "") ? rv.cutDate : null; }
      }
      res.items.push(item);
    });
    return finish(res, o.total);
  }
  function parseNextSeason(json, o) {
    if (!json || typeof json !== "object" || json.ok !== true || !Array.isArray(json.rows)) {
      return { state: "error", why: json && json.error === "auction_start_unresolved" ? "unresolved_start" : "unexpected" };
    }
    var res = newResult(o.season), seen = {}, ledgerTotal = null;
    var by = json.by_fid && typeof json.by_fid === "object" ? json.by_fid[o.fid] : null;
    if (by && amountOf(by.total) != null) ledgerTotal = amountOf(by.total);
    res.inMfl = 0;
    json.rows.forEach(function (r) {
      if (pad4(r && r.franchise_id) !== o.fid) return;
      var amt = amountOf(r && r.amount);
      if (amt == null) return addUnverified(res, "amount");
      if (Number(r && r.applies_to_season) !== o.season) return addUnverified(res, "season");
      if (r && r.in_mfl === true) { res.inMfl++; return addUnverified(res, "already_on_mfl"); }
      var kind = r && typeof r.kind === "string" ? r.kind.trim() : "";
      var category = kind === "Drop (next season)" ? "Cut Penalty" : kind === "RULE 2 fine (next season)" ? "FA Auction Fine" : "Other";
      var pid = r && /^\d{1,9}$/.test(String(r.player_id == null ? "" : r.player_id)) ? String(r.player_id) : null;
      var key = category + "|" + String(r && (r.player_id || r.dropped_at_iso || "")) + "|" + amt;
      if (pid && r.dropped_at_iso) { if (seen[key + "|" + r.dropped_at_iso]) { res.duplicates++; return; } seen[key + "|" + r.dropped_at_iso] = true; }
      var item = { category: category, amount: amt, season: o.season, playerId: null, playerName: null, nameSource: null, cutDate: null, detail: category === "FA Auction Fine" ? { kind: "rule2" } : null };
      if (category === "Cut Penalty") {
        if (pid) {
          item.playerId = pid;
          if (typeof o.resolveName === "function") { var nm = o.resolveName(pid); if (nm) { item.playerName = nm; item.nameSource = "direct"; } }
        }
        item.cutDate = etDateFromIso(r && r.dropped_at_iso);
      }
      res.items.push(item);
    });
    var waiting = Array.isArray(json.held_unpriced) ? json.held_unpriced.filter(function (h) { return pad4(h && h.franchise_id) === o.fid; }).length : 0;
    var review = Array.isArray(json.needs_review) ? json.needs_review.filter(function (h) { return pad4(h && h.franchise_id) === o.fid; }).length : 0;
    finish(res, ledgerTotal == null ? 0 : ledgerTotal);
    if (ledgerTotal == null && res.items.length === 0 && res.unverified === 0) res.reconciled = true;
    res.state = "ok"; res.waiting = waiting; res.review = review;
    res.complete = waiting === 0 && review === 0 && res.unverified === 0;
    return res;
  }
  var NEXT_SEASON_GAP = {
    completeness: "Source completeness is not confirmed: the UPS ledger lists the cuts it recorded, and the check that each one was priced from a complete roster snapshot is still pending, so the list may be missing a charge.",
    reconciliation: "Reconciliation: the listed amounts add up to the ledger’s own team total. They are not on MFL until the rollover, so there is no MFL figure to match yet.",
    calculation: "Calculation: each amount is UPS’s cut-charge calculation, stored when the cut was recorded. This preview does not recompute it, and no per-charge certification exists yet. Nothing here says an amount is wrong."
  };
  function capBreakdown(team, sum) {
    var rec = 0, n = 0, taxi = 0, taxiN = 0, ir = 0, irN = 0, missing = 0;
    team.players.forEach(function (p) {
      if (p.status === "gone") return;
      if (p.salary == null) { missing++; return; }
      rec += p.salary; n++;
      if (p.status === "taxi") { taxi += p.salary; taxiN++; }
      else if (p.status === "ir") { ir += p.salary; irN++; }
    });
    var hits = rec - taxi - ir / 2;
    var ok = !!sum && !sum.unresolved && sum.capTotal != null && missing === 0 && Math.abs(hits - sum.capTotal) < 0.5;
    var charge = !!sum && !sum.unresolved && sum.capTotal != null && sum.adjTotal != null ? sum.capTotal + sum.adjTotal : null;
    return { recorded: rec, recordedN: n, taxi: taxi, taxiN: taxiN, ir: ir, irN: irN, irRelief: ir / 2, capHits: hits, missing: missing, ok: ok, capCharge: charge };
  }
  function commitments(team, season, adjThis, adjNext, years) {
    var out = [], n = years || 3;
    for (var k = 0; k < n; k++) {
      var hits = 0, unknown = 0;
      team.players.forEach(function (p) {
        if (p.status === "gone") return;
        var sch = C.schedule(p, season);
        if (!sch.rows.length) { unknown++; return; }
        if (k >= sch.rows.length) return;
        var amt = sch.rows[k].amount;
        if (amt == null) { unknown++; return; }
        if (p.status === "taxi") return;
        hits += p.status === "ir" && k === 0 ? amt / 2 : amt;
      });
      var adj = k === 0 ? adjThis : k === 1 ? adjNext : null;
      var a = adj && adj.known ? adj.total : null;
      out.push({ year: season + k, hits: hits, hitsIncomplete: unknown > 0, unknownCount: unknown, adj: a, adjState: adj ? adj.state : "unsupported", total: unknown === 0 && a != null ? hits + a : null });
    }
    return out;
  }
  function nameResolver(model, extra) {
    return function (id) {
      var p = model && model.byId && model.byId[String(id)];
      if (p && p.name) return p.name;
      var e = extra && extra[String(id)];
      return e ? String(e) : null;
    };
  }
  return {
    CATEGORIES: CATEGORIES, UNKNOWN_PLAYER: UNKNOWN_PLAYER, NEXT_SEASON_GAP: NEXT_SEASON_GAP,
    etDate: etDate, etDateFromIso: etDateFromIso, classify: classify, detailOf: detailOf, amountOf: amountOf, parseTeamRows: parseTeamRows, parseNextSeason: parseNextSeason,
    capBreakdown: capBreakdown, commitments: commitments, nameResolver: nameResolver
  };
});
}
