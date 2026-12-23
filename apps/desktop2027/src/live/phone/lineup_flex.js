// COPY, do not edit: the released phone app's lineup_flex.js at 6180ab9d, without its comments. Made by tests/live_phone_copy.check.mjs --write.
// source sha256 e857f42918601ec10895c3a996cd32e2c0f5d5495626d65dffbf8a210912459d
/* eslint-disable */
export default function install(self) {
const window = self, globalThis = self, module = undefined, require = undefined, UPS2027 = (self.UPS2027 = self.UPS2027 || {});
(function (global) {
  "use strict";
  var RANGES = { QB: [1, 2], RB: [2, 5], WR: [2, 5], TE: [1, 4], PK: [1, 1], PN: [1, 1], DL: [2, 3], LB: [2, 3], DB: [2, 3] };
  var OFF_SKILL = ["QB", "RB", "WR", "TE"], DEF = ["DL", "LB", "DB"];
  function kickerSlot(slot) { return !!slot && slot.accepts.length === 1 && (slot.accepts[0] === "PK" || slot.accepts[0] === "PN"); }
  function groupsFor(slot) {
    if (kickerSlot(slot)) return slot.accepts;
    return slot.side === "O" ? OFF_SKILL : DEF;
  }
  function pickAccepts(slot, group) { return !!slot && slot.accepts.indexOf(group) !== -1; }
  function ko(kickoffOf, row) { var v = kickoffOf ? Number(kickoffOf(row)) : 0; return isFinite(v) && v > 0 ? v : 0; }
  function arrangeSide(slots, side, groups, pids, rowOf, kickoffOf, flexNow) {
    var fixed = slots.filter(function (s) { return s.side === side && !s.flex && !kickerSlot(s); });
    var flex = slots.filter(function (s) { return s.side === side && s.flex; });
    var min = {};
    groups.forEach(function (g) { min[g] = fixed.filter(function (s) { return s.accepts[0] === g; }).length; });
    var left = pids.slice(), count = {};
    groups.forEach(function (g) { count[g] = 0; });
    left.forEach(function (p) { count[rowOf(p).group]++; });
    var order = left.slice().sort(function (a, b) {
      var d = ko(kickoffOf, rowOf(b)) - ko(kickoffOf, rowOf(a));
      if (d) return d;
      d = (flexNow[b] ? 1 : 0) - (flexNow[a] ? 1 : 0);
      if (d) return d;
      return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
    });
    var chosen = [], qbIn = false;
    order.forEach(function (p) {
      var g = rowOf(p).group;
      if (chosen.length >= flex.length) return;
      if (count[g] - 1 < min[g]) return;
      if (g === "QB" && qbIn) return;
      count[g]--; chosen.push(p); if (g === "QB") qbIn = true;
    });
    var out = {}, placed = {};
    groups.forEach(function (g) {
      var mine = left.filter(function (p) { return chosen.indexOf(p) === -1 && rowOf(p).group === g; }).sort(function (a, b) {
        var d = ko(kickoffOf, rowOf(a)) - ko(kickoffOf, rowOf(b));
        if (d) return d;
        d = (flexNow[a] ? 1 : 0) - (flexNow[b] ? 1 : 0);
        if (d) return d;
        return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
      });
      fixed.filter(function (s) { return s.accepts[0] === g; }).forEach(function (s) {
        if (mine.length) { var p = mine.shift(); out[s.id] = p; placed[p] = 1; }
      });
    });
    var asc = chosen.slice().sort(function (a, b) {
      var d = ko(kickoffOf, rowOf(a)) - ko(kickoffOf, rowOf(b));
      if (d) return d;
      return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
    });
    var qbSlot = flex.filter(function (s) { return s.accepts.indexOf("QB") !== -1; })[0] || null;
    var qbPid = asc.filter(function (p) { return rowOf(p).group === "QB"; })[0];
    if (qbPid && qbSlot) { out[qbSlot.id] = qbPid; placed[qbPid] = 1; }
    var rest = asc.filter(function (p) { return !placed[p]; });
    flex.filter(function (s) { return !out[s.id]; }).forEach(function (s) {
      if (rest.length) { var p = rest.shift(); out[s.id] = p; placed[p] = 1; }
    });
    var overflow = left.filter(function (p) { return !placed[p]; });
    return { out: out, overflow: overflow };
  }
  function arrange(draft, rowOf, kickoffOf, slots) {
    draft = draft || {};
    var bySlot = {}, seen = {}, offense = [], defense = [], flexNow = {};
    var keep = {};
    for (var i = 0; i < slots.length; i++) {
      var s = slots[i], pid = draft[s.id];
      if (!pid) continue;
      var row = rowOf(pid);
      if (!row || !row.group) return draft;
      if (seen[pid]) return draft;
      seen[pid] = 1;
      if (kickerSlot(s)) { keep[s.id] = pid; continue; }
      if (s.flex) flexNow[pid] = 1;
      if (OFF_SKILL.indexOf(row.group) !== -1 && s.side === "O") offense.push(pid);
      else if (DEF.indexOf(row.group) !== -1 && s.side === "D") defense.push(pid);
      else return draft;
    }
    var o = arrangeSide(slots, "O", OFF_SKILL, offense, rowOf, kickoffOf, flexNow);
    var d = arrangeSide(slots, "D", DEF, defense, rowOf, kickoffOf, flexNow);
    var out = {}, k;
    for (k in keep) out[k] = keep[k];
    for (k in o.out) out[k] = o.out[k];
    for (k in d.out) out[k] = d.out[k];
    function spill(list, side) {
      list.forEach(function (p) {
        for (var j = 0; j < slots.length; j++) {
          var sl = slots[j];
          if (sl.side === side && !kickerSlot(sl) && !out[sl.id]) { out[sl.id] = p; return; }
        }
      });
    }
    spill(o.overflow, "O"); spill(d.overflow, "D");
    return out;
  }
  function rangeProblems(draft, rowOf, slots) {
    draft = draft || {};
    var count = {}, filled = { O: 0, D: 0 }, total = { O: 0, D: 0 };
    slots.forEach(function (s) {
      total[s.side]++;
      var pid = draft[s.id]; if (!pid) return;
      filled[s.side]++;
      var r = rowOf(pid); if (!r || !r.group) return;
      count[r.group] = (count[r.group] || 0) + 1;
    });
    var errors = [], names = { QB: "QB", RB: "RB", WR: "WR", TE: "TE", DL: "DL", LB: "LB", DB: "DB" };
    function check(g, side) {
      var c = count[g] || 0, r = RANGES[g];
      if (c > r[1]) errors.push("At most " + r[1] + " " + names[g] + " can start (you have " + c + ")");
      else if (filled[side] === total[side] && c < r[0]) errors.push("At least " + r[0] + " " + names[g] + (r[0] === 1 ? " is" : "s are") + " needed to start (you have " + c + ")");
    }
    OFF_SKILL.forEach(function (g) { check(g, "O"); });
    DEF.forEach(function (g) { check(g, "D"); });
    return { errors: errors, count: errors.length };
  }
  var api = { RANGES: RANGES, pickAccepts: pickAccepts, arrange: arrange, rangeProblems: rangeProblems };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.UPS_LINEUP_FLEX = api;
})(typeof window !== "undefined" ? window : this);
}
