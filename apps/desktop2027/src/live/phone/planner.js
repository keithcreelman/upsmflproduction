// COPY, do not edit: the released phone app's planner.js at 6180ab9d, without its comments. Made by tests/live_phone_copy.check.mjs --write.
// source sha256 f980e2471dadcdf27fd5d3f227ef68d6394cfc1434e192487c47ad8a99144b8b
/* eslint-disable */
export default function install(self) {
const window = self, globalThis = self, module = undefined, require = undefined, UPS2027 = (self.UPS2027 = self.UPS2027 || {});
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(req ? require("./roster.js") : root.UPS2027.roster);
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.planner = api; }
})(typeof self !== "undefined" ? self : this, function (R) {
  "use strict";
  var SLOTS = R.SLOTS, TOTAL = SLOTS.length;
  var RANGES = { QB: [1, 2], RB: [2, 5], WR: [2, 5], TE: [1, 4], DL: [2, 3], LB: [2, 3], DB: [2, 3] };
  var OFF = ["QB", "RB", "WR", "TE"], DEF = ["DL", "LB", "DB"];
  function slotById(id) { for (var i = 0; i < SLOTS.length; i++) if (SLOTS[i].id === id) return SLOTS[i]; return null; }
  function sideOf(slot) { return slot.acc.some(function (g) { return DEF.indexOf(g) >= 0; }) ? "D" : "O"; }
  function accepts(slot, group) { return !!slot && slot.acc.indexOf(group) >= 0; }
  function own(o, k) { return o != null && Object.prototype.hasOwnProperty.call(o, k); }
  function lockOf(S, p, wk) {
    var mu = S.intel && S.intel.mu && S.intel.mu[wk];
    if (!mu || mu.state !== "ok" || !mu.data || !mu.data.games) return { locked: true, why: "Game times are not loaded" };
    var c = String(p.nflTeam || "").trim().toUpperCase(), g = c && c !== "FA" ? mu.data.games[c] : null;
    if (!g) return R.onBye(p, wk) ? { locked: false, why: "" } : { locked: true, why: "His game this week is not known" };
    var st = String(g.status || "").toLowerCase();
    var now = S.nowMs != null ? S.nowMs : Date.now(), ko = g.kickoff > 0 ? g.kickoff * 1000 : 0;
    if (st === "scheduled") return ko && ko <= now && mu.at && mu.at < ko + 5 * 60 * 1000 ? { locked: true, why: "His game has started" } : { locked: false, why: "" };
    return { locked: true, why: st === "final" ? "His game is final" : "His game has started" };
  }
  function startable(S, p, wk) {
    if (p.status === "ir") return { ok: false, why: "On injured reserve" };
    if (p.status === "taxi") return { ok: false, why: "On the taxi squad" };
    if (p.status !== "active") return { ok: false, why: "Not on the active roster" };
    if (R.onBye(p, wk)) return { ok: false, why: "Bye week" };
    var L = lockOf(S, p, wk);
    if (L.locked) return { ok: false, why: L.why };
    return { ok: true, why: "" };
  }
  function planWeek(S) {
    var cur = S.model && S.model.week, w = S.wk;
    return cur && w != null && w > cur && S.futureOk ? w : cur;
  }
  function isFuture(S) { var w = planWeek(S); return !!(w && S.model && w > S.model.week); }
  function futureBase(S, team, wk) {
    var rec = R.lineupFor(S, team, wk);
    if (rec.state === "loading") return { ok: false, why: "Loading MFL’s Week " + wk + " lineup" };
    if (rec.state === "error") return { ok: false, why: "MFL’s Week " + wk + " lineup couldn’t be read" };
    if (!(rec.state === "ok" && rec.starters && rec.starters.length)) return { ok: true, draft: {}, why: "", from: "none" };
    var players = [], unknown = 0;
    rec.starters.forEach(function (sp) { var p = S.model.byId[String(sp.id)]; if (p && p.franchiseId === team.id) players.push(p); else unknown++; });
    var ca = R.assignSlots(players, R.kickoffFn(S, wk));
    if (unknown || (ca.extra && ca.extra.length)) return { ok: false, why: "Some of MFL’s Week " + wk + " starters fit no slot or are no longer on the roster" };
    var d = {};
    ca.slots.forEach(function (x) { if (x.player) d[x.slot.id] = String(x.player.id); });
    return { ok: true, draft: d, why: "", from: "mfl" };
  }
  function copyDraft(S, team, wk) {
    if (!team || !team.lineup || team.lineup.state !== "ok") return null;
    var keep = [], left = [];
    (team.lineup.ids || []).forEach(function (id) {
      var p = S.model.byId[String(id)]; if (!p || p.franchiseId !== team.id) return;
      var st = startable(S, p, wk);
      if (st.ok) keep.push(p); else left.push({ name: p.name, why: st.why });
    });
    var ca = R.assignSlots(keep, R.kickoffFn(S, wk)), d = {};
    ca.slots.forEach(function (x) { if (x.player) d[x.slot.id] = String(x.player.id); });
    (ca.extra || []).forEach(function (p) { left.push({ name: p.name, why: "No slot left" }); });
    return { draft: d, left: left };
  }
  function baseDraft(S, team) {
    var wk = planWeek(S);
    if (wk && team && isFuture(S)) return futureBase(S, team, wk);
    if (!wk || !team || !team.lineup || team.lineup.state !== "ok") return { ok: false, draft: {}, why: "MFL’s lineup for this week is not loaded" };
    var L = R.lineupFor(S, team, wk);
    if (!L || L.state !== "ok") return { ok: false, draft: {}, why: "MFL’s lineup for this week is not loaded" };
    if ((L.extra && L.extra.length) || (L.unresolved && L.unresolved.length)) return { ok: false, draft: {}, why: "Some recorded starters fit no slot or are not in the roster read" };
    var d = {};
    L.slots.forEach(function (x) { if (x.player) d[x.slot.id] = String(x.player.id); });
    return { ok: true, draft: d, why: "" };
  }
  function sig(d) { return SLOTS.map(function (s) { return s.id + "=" + (d[s.id] || ""); }).join(","); }
  function changedSlots(base, draft) { return SLOTS.filter(function (s) { return (base[s.id] || "") !== (draft[s.id] || ""); }).map(function (s) { return s.id; }); }
  function playerChanges(base, draft) {
    var of = function (d) { return Object.keys(d).map(function (k) { return d[k]; }).filter(Boolean); }, a = of(base), b = of(draft);
    return Math.max(b.filter(function (x) { return a.indexOf(x) < 0; }).length, a.filter(function (x) { return b.indexOf(x) < 0; }).length);
  }
  function draftOf(S, team) {
    var b = baseDraft(S, team), pl = S.plans && team ? S.plans[team.id] : null;
    if (!b.ok) return { ok: false, why: b.why, draft: {}, base: {}, changed: [], planned: false, unsaved: false, players: 0 };
    if (pl && pl.week === planWeek(S) && (pl.rebase || pl.base === sig(b.draft))) {
      var ch = changedSlots(b.draft, pl.draft), n = playerChanges(b.draft, pl.draft);
      return { ok: true, why: "", draft: pl.draft, base: b.draft, changed: ch, planned: ch.length > 0, unsaved: n > 0, players: n, note: pl.note || null, from: b.from || "" };
    }
    return { ok: true, why: "", draft: b.draft, base: b.draft, changed: [], planned: false, unsaved: false, players: 0, stale: !!pl, from: b.from || "" };
  }
  function slotOfPid(draft, pid) { for (var i = 0; i < SLOTS.length; i++) if (draft[SLOTS[i].id] === pid) return SLOTS[i].id; return null; }
  function options(S, team, draft, slotId) {
    var slot = slotById(slotId), wk = planWeek(S), byId = S.model.byId;
    if (!slot) return { slot: null, occupant: null, blocked: true, why: "Unknown slot", choices: [] };
    var occ = draft[slotId] ? byId[draft[slotId]] || null : null;
    if (occ) { var lk = lockOf(S, occ, wk); if (lk.locked) return { slot: slot, occupant: occ, blocked: true, why: lk.why + ": he can’t be moved out of " + slot.tag + ", and no one can be moved in.", choices: [] }; }
    var choices = [];
    team.players.forEach(function (p) {
      var pid = String(p.id);
      if (occ && pid === String(occ.id)) return;
      if (!accepts(slot, p.pos)) return;
      var from = slotOfPid(draft, pid), c = { p: p, from: from, ok: true, why: "" };
      if (from) {
        var fs = slotById(from), st2 = startable(S, p, wk);
        if (!st2.ok) { c.ok = false; c.why = st2.why; }
        else if (occ && !accepts(fs, occ.pos)) { c.ok = false; c.why = occ.name + " can’t play " + fs.tag; }
        else if (occ && R.onBye(occ, wk)) { c.ok = false; c.why = occ.name + " is on a bye: move him to the bench with a bench player instead"; }
      } else {
        var st = startable(S, p, wk);
        if (!st.ok) { c.ok = false; c.why = st.why; }
      }
      choices.push(c);
    });
    choices.sort(function (a, b) { return (a.ok === b.ok ? 0 : a.ok ? -1 : 1) || ((a.from ? 1 : 0) - (b.from ? 1 : 0)) || a.p.name.localeCompare(b.p.name); });
    return { slot: slot, occupant: occ, blocked: false, why: "", choices: choices };
  }
  function apply(draft, slotId, pid) {
    var out = {}, k, from = slotOfPid(draft, String(pid)), occ = draft[slotId] || "";
    for (k in draft) if (own(draft, k) && draft[k]) out[k] = draft[k];
    out[slotId] = String(pid);
    if (from && from !== slotId) { if (occ) out[from] = occ; else delete out[from]; }
    return out;
  }
  function arrange(S, draft) { return R.arrangeDraft(S, draft, planWeek(S)); }
  function validate(S, team, draft) {
    var wk = planWeek(S), byId = S.model.byId, filled = 0, dupes = 0, ineligible = 0, mismatch = 0, seen = {}, byes = [], byeWeek = 0, count = {}, fl = { O: 0, D: 0 }, tot = { O: 0, D: 0 };
    SLOTS.forEach(function (s) {
      var side = sideOf(s); tot[side]++;
      var pid = draft[s.id]; if (!pid) return;
      filled++; fl[side]++;
      if (seen[pid]) dupes++; else seen[pid] = 1;
      var p = byId[pid];
      if (p && p.pos) count[p.pos] = (count[p.pos] || 0) + 1;
      if (p && R.onBye(p, wk)) { byes.push(p.name + (p.nflTeam ? " (" + p.nflTeam + ")" : "")); byeWeek = p.bye; return; }
      if (!p || p.status === "taxi" || p.status === "ir") { ineligible++; return; }
      if (!accepts(s, p.pos)) mismatch++;
    });
    var errors = [], rc = 0;
    function check(g, side) {
      var c = count[g] || 0, r = RANGES[g];
      if (c > r[1]) { errors.push("At most " + r[1] + " " + g + " can start (you have " + c + ")"); rc++; }
      else if (fl[side] === tot[side] && c < r[0]) { errors.push("At least " + r[0] + " " + g + (r[0] === 1 ? " is" : "s are") + " needed to start (you have " + c + ")"); rc++; }
    }
    OFF.forEach(function (g) { check(g, "O"); }); DEF.forEach(function (g) { check(g, "D"); });
    if (byes.length) errors.push(byes.join(", ") + (byes.length === 1 ? " is" : " are") + " on a bye" + (byeWeek > 0 ? " in Week " + byeWeek : "") + " — bench " + (byes.length === 1 ? "him" : "them") + "; MFL won't accept a bye-week starter");
    if (filled < TOTAL) { var need = TOTAL - filled; errors.push("Fill " + need + " more slot" + (need === 1 ? "" : "s")); }
    if (dupes) errors.push(dupes + " player" + (dupes === 1 ? "" : "s") + " used in two slots");
    if (ineligible) errors.push(ineligible + " ineligible (taxi/IR/expired) selected");
    if (mismatch) errors.push(mismatch + " player" + (mismatch === 1 ? "" : "s") + " in the wrong slot");
    var problems = dupes + ineligible + mismatch + byes.length + rc;
    return { ok: problems === 0 && filled === TOTAL, complete: filled === TOTAL, problems: problems, filled: filled, total: TOTAL, errors: errors };
  }
  function optimal(S, team, draft, projOf) {
    var wk = planWeek(S), byId = S.model.byId, out = {}, used = {};
    SLOTS.forEach(function (s) {
      var pid = draft[s.id], p = pid ? byId[pid] : null;
      if (p && lockOf(S, p, wk).locked && !R.onBye(p, wk)) { out[s.id] = pid; used[pid] = 1; }
    });
    var val = function (x) { return x.v == null ? -0.001 : x.v; };
    var pool = team.players.filter(function (p) { return !used[String(p.id)] && startable(S, p, wk).ok; })
      .map(function (p) { var v = projOf(p); return { id: String(p.id), pos: p.pos, v: typeof v === "number" && isFinite(v) ? v : null }; })
      .sort(function (a, b) { return val(b) - val(a) || (a.id < b.id ? -1 : 1); });
    var open = SLOTS.filter(function (s) { return !out[s.id]; });
    open.filter(function (s) { return s.acc.length === 1; }).forEach(function (s) {
      for (var i = 0; i < pool.length; i++) if (!used[pool[i].id] && pool[i].pos === s.acc[0]) { out[s.id] = pool[i].id; used[pool[i].id] = 1; return; }
    });
    var flex = open.filter(function (s) { return s.acc.length > 1; });
    var best = { total: -Infinity, pick: [] };
    (function search(i, total, pick) {
      if (i === flex.length) { if (total > best.total) best = { total: total, pick: pick.slice() }; return; }
      var s = flex[i], tried = 0;
      for (var j = 0; j < pool.length && tried < 6; j++) {
        var x = pool[j]; if (used[x.id] || s.acc.indexOf(x.pos) < 0) continue;
        tried++; used[x.id] = 1; pick.push(x.id); search(i + 1, total + val(x), pick); pick.pop(); used[x.id] = 0;
      }
      if (!tried) { pick.push(null); search(i + 1, total, pick); pick.pop(); }
    })(0, 0, []);
    flex.forEach(function (s, i) { if (best.pick[i]) out[s.id] = best.pick[i]; });
    return out;
  }
  function lineupOf(S, team, draft) {
    var byId = S.model.byId, slots = SLOTS.map(function (s) { return { slot: s, player: draft[s.id] ? byId[draft[s.id]] || null : null }; });
    var filled = slots.filter(function (x) { return x.player; }).length;
    return { state: "ok", slots: slots, extra: [], unresolved: [], count: filled, filled: filled, scores: {}, total: null, planned: true };
  }
  function benchOf(team, draft, posOrder) {
    var inDraft = {}, k, groups = {};
    for (k in draft) if (own(draft, k) && draft[k]) inDraft[draft[k]] = true;
    team.players.forEach(function (p) { if (p.status === "active" && !inDraft[String(p.id)]) (groups[p.pos] = groups[p.pos] || []).push(p); });
    var order = (posOrder || []).concat(Object.keys(groups).filter(function (g) { return (posOrder || []).indexOf(g) < 0; }));
    return order.filter(function (g) { return groups[g] && groups[g].length; }).map(function (g) { return { pos: g, players: groups[g] }; });
  }
  return { planWeek: planWeek, isFuture: isFuture, copyDraft: copyDraft, SLOTS: SLOTS, RANGES: RANGES, slotById: slotById, lockOf: lockOf, startable: startable, baseDraft: baseDraft, sig: sig, playerChanges: playerChanges, draftOf: draftOf, changedSlots: changedSlots,
    options: options, apply: apply, arrange: arrange, optimal: optimal, validate: validate, lineupOf: lineupOf, benchOf: benchOf, slotOfPid: slotOfPid };
});
}
