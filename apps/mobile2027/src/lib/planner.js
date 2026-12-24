/* UPS 2027 R12 (Keith, 2026-11-23, P1): the Lineup planner. A LOCAL, unsaved what-if of the current week's lineup. Pure: no network, no storage,
   no DOM. Nothing here submits, saves or changes anything on MFL; the plan lives only in the page's memory (S.plans) until it is reset, the page is
   reloaded or the page is closed.

   The rules are the current app's, mirrored one for one so the beta never disagrees with the lineup screen owners use today (a parity test
   runs the classic files against this module, tests/mobile2027_r12_planner.test.mjs):
     - slot eligibility    site/m/front_office_lineup.js slotAccepts / site/shared/lineup_flex.js pickAccepts (a slot takes only its own positions);
     - who may start       front_office_lineup.js lineupEligibleRow (not taxi, not injured reserve, not on a bye this week);
     - locks               canon §B4 and lockedDraftEntries: once a player's game has begun he cannot be moved in or out;
     - the checks          front_office_lineup.js validateSlots (filled count, a player in two slots, ineligible, wrong slot, bye) and
                           lineup_flex.js rangeProblems (MFL's per-position ranges).
   A move is applied as a swap, so one player is never in two slots: the chosen player takes the slot and the slot's occupant takes the chosen player's
   old place (his slot, or the bench).

   UPS2027.planner:
     SLOTS                                   the beta's 18 slots (roster.js), in display order
     lockOf(S, p, wk)       -> { locked, why }        from the lineup week's NFL game status (the matchups read)
     baseDraft(S, team)     -> { ok, draft, why }     the recorded lineup as { slotId: playerId }
     draftOf(S, team)       -> { draft, base, changed: [slotId], planned }  the plan if there is one, else the recorded lineup
     options(S, team, draft, slotId) -> { slot, occupant, blocked, why, choices: [{ p, from, ok, why }] }
     apply(draft, slotId, pid)       -> a new draft (a swap)
     validate(S, team, draft)        -> { ok, complete, problems, filled, total, errors }   (validateSlots semantics)
     lineupOf(S, team, draft)        -> the lineup object the Lineup view draws (roster.js lineupFor shape) */
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(req ? require("./roster.js") : root.UPS2027.roster);
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.planner = api; }
})(typeof self !== "undefined" ? self : this, function (R) {
  "use strict";

  var SLOTS = R.SLOTS, TOTAL = SLOTS.length;
  // MFL's per-position ranges (lineup_flex.js RANGES): QB 1-2, RB 2-5, WR 2-5, TE 1-4, DL 2-3, LB 2-3, DB 2-3; K and P exactly one, by their slots.
  var RANGES = { QB: [1, 2], RB: [2, 5], WR: [2, 5], TE: [1, 4], DL: [2, 3], LB: [2, 3], DB: [2, 3] };
  var OFF = ["QB", "RB", "WR", "TE"], DEF = ["DL", "LB", "DB"];
  function slotById(id) { for (var i = 0; i < SLOTS.length; i++) if (SLOTS[i].id === id) return SLOTS[i]; return null; }
  function sideOf(slot) { return slot.acc.some(function (g) { return DEF.indexOf(g) >= 0; }) ? "D" : "O"; }
  function accepts(slot, group) { return !!slot && slot.acc.indexOf(group) >= 0; }
  function own(o, k) { return o != null && Object.prototype.hasOwnProperty.call(o, k); }

  // Locks: the lineup week's game for his CURRENT club, from the matchups read the Lineup view already has. "scheduled" = not started; any other
  // status (live, final) = started; a club with no game that week is on its bye (no lock, but he cannot start). Unknown = treated as locked, said so.
  // What time it is, in ms: the UPS server's (S.clock, site/shared/lineup_flex.js lockClock). The phone's own clock is used only while the server
  // hasn't said the time; Optimal then waits (app.js) and Submit is checked on the server.
  function lockNow(S) {
    if (S.nowMs != null) return S.nowMs;
    var t = S.clock ? S.clock.now() : null;
    return t == null ? Date.now() : t * 1000;
  }
  // When a read was taken, on that same clock: how long ago it was is right even on a phone whose clock is wrong.
  function readAt(S, rec) { return S.nowMs != null || !S.clock || S.clock.now() == null ? rec.at : lockNow(S) - Math.max(0, Date.now() - rec.at); }
  function lockOf(S, p, wk) {
    var mu = S.intel && S.intel.mu && S.intel.mu[wk];
    if (!mu || mu.state !== "ok" || !mu.data || !mu.data.games) return { locked: true, why: "Game times are not loaded" };
    var c = String(p.nflTeam || "").trim().toUpperCase(), g = c && c !== "FA" ? mu.data.games[c] : null;
    if (!g) return R.onBye(p, wk) ? { locked: false, why: "" } : { locked: true, why: "His game this week is not known" };
    var st = String(g.status || "").toLowerCase();
    // The matchups read is taken once, so a game that kicks off while the page is open still says "scheduled". Once his kickoff passes on the
    // server's clock (Keith 2026-12-24), a read taken before it (or in the five minutes after, while MFL's copy can lag) locks him too, as the
    // current app, Game Day and the server's own check at Submit do by kickoff time.
    if (st === "scheduled") {
      var ko = g.kickoff > 1e9 && g.kickoff < 4e9 ? g.kickoff * 1000 : 0;
      if (ko) return ko <= lockNow(S) && mu.at && readAt(S, mu) < ko + 5 * 60 * 1000 ? { locked: true, why: "His game has started" } : { locked: false, why: "" };
      // no usable kickoff: this week it is never read as "not started"; a later week's times may simply not be set yet
      return S.model && wk > S.model.week ? { locked: false, why: "" } : { locked: true, why: "His game time is not known" };
    }
    return { locked: true, why: st === "final" ? "His game is final" : "His game has started" };
  }
  // Can he be put INTO a starting slot this week? (lineupEligibleRow, plus the lock.)
  function startable(S, p, wk) {
    if (p.status === "ir") return { ok: false, why: "On injured reserve" };
    if (p.status === "taxi") return { ok: false, why: "On the taxi squad" };
    if (p.status !== "active") return { ok: false, why: "Not on the active roster" };
    if (R.onBye(p, wk)) return { ok: false, why: "Bye week" };
    var L = lockOf(S, p, wk);
    if (L.locked) return { ok: false, why: L.why };
    return { ok: true, why: "" };
  }

  // The week being planned (Keith 2026-11-28 ruling "A": set a lineup for a future week). The current week, unless a later week is chosen AND the
  // worker said it accepts a checked future-week lineup (S.futureOk, from /api/current-lineup-week); an older worker would write the current week.
  function planWeek(S) {
    var cur = S.model && S.model.week, w = S.wk;
    return cur && w != null && w > cur && S.futureOk ? w : cur;
  }
  function isFuture(S) { var w = planWeek(S); return !!(w && S.model && w > S.model.week); }
  // A future week's starting point: MFL's own lineup for that week when it lists one for this team; otherwise EMPTY (Keith 2026-11-28: "I don't
  // like auto copy. That should be an option not default"). MFL's answer still loading or failed turns planning off.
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
  // The optional copy of this week's lineup into a future week (the owner taps "Copy"): only players who can start THAT week, so a player on a
  // bye then (or on IR or taxi now) is left out and named. { draft, left: [{ name, why }] }, or null when this week's lineup isn't loaded.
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
  // The recorded lineup as a draft. Planning needs every recorded starter placed: a starter no slot takes, or one missing from the roster read,
  // turns the planner off for that team (said why), so a plan is never built on a lineup the screen cannot fully show.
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
  // Keith 2026-12-08 (fix #2): MFL saves WHO starts, not which slot shows him, so a plan is unsaved only when the starters differ. How many
  // players that is: the larger of those coming in and those going out.
  function playerChanges(base, draft) {
    var of = function (d) { return Object.keys(d).map(function (k) { return d[k]; }).filter(Boolean); }, a = of(base), b = of(draft);
    return Math.max(b.filter(function (x) { return a.indexOf(x) < 0; }).length, a.filter(function (x) { return b.indexOf(x) < 0; }).length);
  }
  // The plan for this team (S.plans[teamId]) if it still belongs to this week and this recorded lineup; otherwise the recorded lineup. A plan
  // marked rebase was sent and MFL showed a different lineup: it stays, now measured against what MFL has.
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

  // The choices for one slot. Only players whose position the slot takes are listed (anyone else is never a choice). A listed player who cannot
  // move says why. A starter in another slot is a slot-to-slot swap, allowed only when each player fits the other's slot and neither is locked.
  function options(S, team, draft, slotId) {
    var slot = slotById(slotId), wk = planWeek(S), byId = S.model.byId;
    if (!slot) return { slot: null, occupant: null, blocked: true, why: "Unknown slot", choices: [] };
    var occ = draft[slotId] ? byId[draft[slotId]] || null : null;
    if (occ) { var lk = lockOf(S, occ, wk); if (lk.locked) return { slot: slot, occupant: occ, blocked: true, why: lk.why + ": he can’t be moved out of " + slot.tag + ", and no one can be moved in.", choices: [] }; }
    var choices = [];
    team.players.forEach(function (p) {
      var pid = String(p.id);
      if (occ && pid === String(occ.id)) return;
      if (!accepts(slot, p.pos)) return;                                   // not a position this slot takes: never offered
      var from = slotOfPid(draft, pid), c = { p: p, from: from, ok: true, why: "" };
      if (from) {
        // R12 review fix: a starter moving into this slot must be able to start here (startable: active, not on a bye, not locked), and the occupant
        // moving into his old slot must too, so a swap never leaves a bye-week player starting. A bye-week occupant still leaves through a bench player.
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
    // usable first (bench before other slots), then the rest; by name within each group
    choices.sort(function (a, b) { return (a.ok === b.ok ? 0 : a.ok ? -1 : 1) || ((a.from ? 1 : 0) - (b.from ? 1 : 0)) || a.p.name.localeCompare(b.p.name); });
    return { slot: slot, occupant: occ, blocked: false, why: "", choices: choices };
  }

  // A swap: pid takes slotId; the slot's occupant takes pid's old slot, or goes to the bench when pid came from the bench.
  function apply(draft, slotId, pid) {
    var out = {}, k, from = slotOfPid(draft, String(pid)), occ = draft[slotId] || "";
    for (k in draft) if (own(draft, k) && draft[k]) out[k] = draft[k];
    out[slotId] = String(pid);
    if (from && from !== slotId) { if (occ) out[from] = occ; else delete out[from]; }
    return out;
  }

  // The draft with the flex slots on the latest kickoffs of the planned week (lib/roster.js, the shared early-game rule). Who starts never changes.
  function arrange(S, draft) { return R.arrangeDraft(S, draft, planWeek(S)); }

  // validateSlots (front_office_lineup.js) on the beta's slots, with rangeProblems (lineup_flex.js): the same counts and the same order of messages.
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

  // F5 (Keith 2026-11-26): "MFL Optimal Starters", the best legal lineup by projected points, as a plan to review and submit. Pure: nothing is sent.
  // The choosing is site/shared/lineup_flex.js optimal(), the one engine every UPS lineup screen uses (2026-12-24). A starter whose game has started
  // (or isn't known: treated as locked) stays a starter, but isn't tied to the slot he is shown in: MFL saves who starts, not slots.
  // { ok, draft, why }. ok is false, with the reason, when it can't really compare players: without the game times every player reads as locked,
  // and the screen used to answer "Already your best lineup."
  function optimal(S, team, draft, projOf, base) {
    var FX = (typeof globalThis !== "undefined" ? globalThis : {}).UPS_LINEUP_FLEX, wk = planWeek(S), byId = S.model.byId, now = {}, started = [];
    if (R.gameState(S, wk) !== "ok") return { ok: false, draft: draft, why: "Game times haven’t loaded, so the best lineup can’t be worked out yet." };
    if (!FX || typeof FX.optimal !== "function") return { ok: false, draft: draft, why: "The best lineup can’t be worked out right now. Reload and try again." };
    SLOTS.forEach(function (s) {
      if (draft[s.id]) now[draft[s.id]] = 1;
      // The lineup MFL holds decides who is already starting: a planned player who was never sent can't come in once his game starts.
      var pid = (base || draft)[s.id], p = pid ? byId[pid] : null;
      if (p && lockOf(S, p, wk).locked && !R.onBye(p, wk)) started.push({ id: String(pid), group: p.pos });
    });
    var held = {}; started.forEach(function (p) { held[p.id] = 1; });
    var best = FX.optimal(R.FLEX_SLOTS, team.players.filter(function (p) { return !held[String(p.id)] && startable(S, p, wk).ok; })
      .map(function (p) { return { id: String(p.id), group: p.pos, value: projOf(p), now: !!now[String(p.id)] }; }), started);
    if (best.unplaced.length) return { ok: false, draft: draft, why: "Your lineup has more started players at a position than MFL allows, so there’s no best lineup to build around it." };
    return { ok: true, draft: best.draft, why: "" };
  }

  // The plan in the shape the Lineup view already draws (roster.js lineupFor), so its warnings come from the same code (roster.js attention).
  function lineupOf(S, team, draft) {
    var byId = S.model.byId, slots = SLOTS.map(function (s) { return { slot: s, player: draft[s.id] ? byId[draft[s.id]] || null : null }; });
    var filled = slots.filter(function (x) { return x.player; }).length;
    return { state: "ok", slots: slots, extra: [], unresolved: [], count: filled, filled: filled, scores: {}, total: null, planned: true };
  }
  // Active players not starting in the draft (the plan's bench), grouped like model.benchGroups.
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
