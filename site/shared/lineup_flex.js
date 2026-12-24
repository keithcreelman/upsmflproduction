/* lineup_flex.js — Flex / SuperFlex are never "declared": they are whoever plays LAST.
   Pure, side-effect free; shared by the phone app (site/m/views/lineup.js) and Game Day (site/gameday/gameday.html).

   Keith 2026-11-13: MFL itself only says "start 2-4 WR"; nobody declares a Flex. The 18-slot look (1 QB, 2 RB, 2 WR, 1 TE,
   2 Flex, 1 SuperFlex, K, P / 2 DL, 2 LB, 2 DB, 1 Flex) stays, but it is DERIVED from the starters chosen, never a lock:
     - the starters you pick are what counts (MFL gets the same flat list as before);
     - the fixed slots take each position's EARLIEST games, Flex / SuperFlex take the LATEST, so a late game keeps the most
       freedom (a Sunday-night WR is the Flex, not the Thursday one) — however the lineup was submitted, here, on MFL or
       by another device;
     - any QB / RB / WR / TE may be picked for any offensive slot (any DL / LB / DB for any defensive slot); only MFL's own
       ranges apply (QB 1-2, RB 2-5, WR 2-5, TE 1-4, DL 2-3, LB 2-3, DB 2-3; always 1 K, 1 P).
   A slot's player never changes WHO starts: arrange() only relabels. A player whose game has started has the earliest
   kickoff, so he always lands in a fixed slot and never loses his place (canon §B4 locks are by player, unchanged).

   API (window.UPS_LINEUP_FLEX):
     RANGES                         { QB:[1,2], RB:[2,5], WR:[2,5], TE:[1,4], PK:[1,1], PN:[1,1], DL:[2,3], LB:[2,3], DB:[2,3] }
     pickAccepts(slot, group)       may this player GROUP be chosen for this slot? (the slot's own positions, as before)
     arrange(draft, rowOf, kickoffOf, slots)  -> a new draft { slotId: pid }, flex slots holding the latest games
     rangeProblems(draft, rowOf, slots)       -> { errors: [text], count }   MFL's ranges, not slot labels
     optimal(slots, players, started)         -> { draft, unplaced }   the best lineup by projection; the ONE engine behind every Optimal button
   rowOf(pid) -> a row with .group, or null; kickoffOf(row) -> unix seconds (0 / null = unknown or no game). */
(function (global) {
  "use strict";

  var RANGES = { QB: [1, 2], RB: [2, 5], WR: [2, 5], TE: [1, 4], PK: [1, 1], PN: [1, 1], DL: [2, 3], LB: [2, 3], DB: [2, 3] };
  var OFF_SKILL = ["QB", "RB", "WR", "TE"], DEF = ["DL", "LB", "DB"];

  function kickerSlot(slot) { return !!slot && slot.accepts.length === 1 && (slot.accepts[0] === "PK" || slot.accepts[0] === "PN"); }
  function groupsFor(slot) {
    if (kickerSlot(slot)) return slot.accepts;
    return slot.side === "O" ? OFF_SKILL : DEF;
  }
  // Picker eligibility is the ORIGINAL one: a slot takes only the positions it always did (a TE is never offered for QB). MFL's ranges are checked separately.
  function pickAccepts(slot, group) { return !!slot && slot.accepts.indexOf(group) !== -1; }

  function ko(kickoffOf, row) { var v = kickoffOf ? Number(kickoffOf(row)) : 0; return isFinite(v) && v > 0 ? v : 0; }

  // One side (offense skill players or defense). Returns { slotId: pid } plus any pids that found no slot.
  function arrangeSide(slots, side, groups, pids, rowOf, kickoffOf, flexNow) {
    var fixed = slots.filter(function (s) { return s.side === side && !s.flex && !kickerSlot(s); });
    var flex = slots.filter(function (s) { return s.side === side && s.flex; });
    var min = {};
    groups.forEach(function (g) { min[g] = fixed.filter(function (s) { return s.accepts[0] === g; }).length; });
    var left = pids.slice(), count = {};
    groups.forEach(function (g) { count[g] = 0; });
    left.forEach(function (p) { count[rowOf(p).group]++; });
    // Latest game first; among equal kickoffs the one already in a flex slot stays there, then by id (stable, idempotent).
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
      if (count[g] - 1 < min[g]) return;                 // that position still needs him in a fixed slot
      if (g === "QB" && qbIn) return;                    // only the SuperFlex takes a QB
      count[g]--; chosen.push(p); if (g === "QB") qbIn = true;
    });
    var out = {}, placed = {};
    // Fixed slots: each position's earliest games first.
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
    // Flex slots: earliest of the flex players first, the latest in the last flex slot (SuperFlex when there is one).
    // A QB can only sit in the SuperFlex (the slot that accepts QB).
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
    var keep = {};          // K / P slots and anything we cannot place stay exactly as they were
    for (var i = 0; i < slots.length; i++) {
      var s = slots[i], pid = draft[s.id];
      if (!pid) continue;
      var row = rowOf(pid);
      if (!row || !row.group) return draft;              // a player we know nothing about: relabel nothing
      if (seen[pid]) return draft;                       // a duplicate is the validator's to report, not ours to hide
      seen[pid] = 1;
      if (kickerSlot(s)) { keep[s.id] = pid; continue; }
      if (s.flex) flexNow[pid] = 1;
      if (OFF_SKILL.indexOf(row.group) !== -1 && s.side === "O") offense.push(pid);
      else if (DEF.indexOf(row.group) !== -1 && s.side === "D") defense.push(pid);
      else return draft;                                 // a K in a skill slot etc.: leave for the validator
    }
    var o = arrangeSide(slots, "O", OFF_SKILL, offense, rowOf, kickoffOf, flexNow);
    var d = arrangeSide(slots, "D", DEF, defense, rowOf, kickoffOf, flexNow);
    var out = {}, k;
    for (k in keep) out[k] = keep[k];
    for (k in o.out) out[k] = o.out[k];
    for (k in d.out) out[k] = d.out[k];
    // More players of a position than MFL allows (the validator names it): keep them visible in any empty slot of the side.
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

  // MFL's ranges, as errors. Maxima always; minima once a side is full (a partial lineup may still be filling up).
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

  // The best legal lineup by projection: the engine behind Optimal on the phone app, Game Day and UPS 2.0. It only suggests; nothing here sends anything.
  //   started  the starters whose NFL game has begun: [{ id, group }]. Each one stays a starter (canon §B4). The PLAYER is locked, not the slot he
  //            is shown in: MFL saves a list of starters, so he moves into his own position's slot when it is free. Holding him in a Flex he didn't
  //            need left a better bench player out (found 2026-12-24).
  //   players  everyone who may still be put in: [{ id, group, value, now }]. value = projection, null when there is none (ranked after every known
  //            number, a negative one included); now = starting at the moment (an exact tie keeps the current starter).
  // Why this is the best: a position's best player always belongs in that position's own slot, and the Flex slots then take the best of the rest,
  // the slot that also takes a QB last. tests/lineup_optimal.test.mjs checks it against every legal combination.
  // unplaced = started players no slot can take (a lineup MFL's ranges don't allow). Never dropped quietly: the caller must not use the draft then.
  function optimal(slots, players, started) {
    var draft = {}, used = {}, unplaced = [];
    var fixed = slots.filter(function (s) { return !s.flex; }), flex = slots.filter(function (s) { return s.flex; });
    flex = flex.filter(function (s) { return s.accepts.indexOf("QB") === -1; }).concat(flex.filter(function (s) { return s.accepts.indexOf("QB") !== -1; }));
    var order = fixed.concat(flex);
    function put(s, id) { draft[s.id] = String(id); used[id] = 1; }
    (started || []).forEach(function (p) {
      if (used[p.id]) return;
      var s = order.filter(function (x) { return !draft[x.id] && x.accepts.indexOf(p.group) !== -1; })[0];
      if (s) put(s, p.id); else unplaced.push(String(p.id));
    });
    function known(p) { return typeof p.value === "number" && isFinite(p.value); }
    var pool = (players || []).slice().sort(function (a, b) {
      if (known(a) !== known(b)) return known(a) ? -1 : 1;
      return (known(a) ? b.value - a.value : 0) || (b.now ? 1 : 0) - (a.now ? 1 : 0) || (String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0);
    });
    order.forEach(function (s) {
      if (draft[s.id]) return;
      for (var i = 0; i < pool.length; i++) if (!used[pool[i].id] && s.accepts.indexOf(pool[i].group) !== -1) { put(s, pool[i].id); return; }
    });
    return { draft: draft, unplaced: unplaced };
  }

  // ---- Who is locked (canon §B4: per player, at his own NFL kickoff). One clock and one rule for every lineup screen (Keith 2026-12-24) ----
  // The clock is the UPS server's, never the phone's: GET /api/current-lineup-week says what time it is (now_unix), and from there only the time
  // that has PASSED is counted. Two counters measure it and the larger wins: the page's own timer stops while a phone sleeps, and the phone's clock
  // can be turned back. now() is null until the server has said the time.
  function lockClock(wall, timer) {
    wall = wall || function () { return Date.now(); };
    timer = timer || function () { return typeof performance !== "undefined" && performance.now ? performance.now() : Date.now(); };
    var at = null, w0 = 0, t0 = 0;
    function passed() { return Math.max(0, wall() - w0, timer() - t0) / 1000; }
    return {
      sync: function (unix) { var n = Number(unix); if (!(n > 1e9 && n < 4e9)) return false; at = n; w0 = wall(); t0 = timer(); return true; },
      now: function () { return at == null ? null : at + passed(); },
      age: function () { return at == null ? Infinity : passed(); }
    };
  }
  // kickoffs: { TEAM: unix seconds, or 0 when he has a game whose time isn't known } for one week. byes: { TEAM: week }.
  // "started" = his kickoff has passed. "unknown" = his game's time isn't known: never read as "now", and never as free to move.
  // "open" = not started, or no game to wait for (a bye, or no NFL team).
  function lockState(team, kickoffs, byes, nowUnix) {
    var t = String(team == null ? "" : team).trim().toUpperCase();
    if (!t || t === "FA" || (byes && byes[t])) return "open";
    var k = kickoffs && Object.prototype.hasOwnProperty.call(kickoffs, t) ? Number(kickoffs[t]) : 0;
    if (!(k > 0)) return "unknown";
    return nowUnix >= k ? "started" : "open";
  }
  // "Sun 1:00 PM ET": NFL times are always written in Eastern Time, whatever time zone the phone is set to. "" when unknown.
  function kickoffText(unix) {
    var n = Number(unix); if (!(n > 1e9 && n < 4e9)) return "";
    try {
      var m = {}; new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" }).formatToParts(new Date(n * 1000)).forEach(function (p) { m[p.type] = p.value; });
      return m.weekday + " " + m.hour + ":" + m.minute + " " + m.dayPeriod + " ET";
    } catch (e) { return ""; }
  }

  var api = { lockClock: lockClock, lockState: lockState, kickoffText: kickoffText, RANGES: RANGES, pickAccepts: pickAccepts, arrange: arrange, rangeProblems: rangeProblems, optimal: optimal };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.UPS_LINEUP_FLEX = api;
})(typeof window !== "undefined" ? window : this);
