// COPY, do not edit: the released phone app's views.js (roster moves) at 6180ab9d, without its comments. Made by tests/live_phone_copy.check.mjs --write.
// source sha256 5a2423e801845dee051c8bd15f692511e2d23930de8063e1a34a8fc4db0eba70
/* eslint-disable */
export default function install(self) {
const window = self, globalThis = self, module = undefined, require = undefined, UPS2027 = (self.UPS2027 = self.UPS2027 || {});
var R = UPS2027.roster, PL = UPS2027.planner;
  var ROSTER_MIN = 27;
  var MOVE_LABEL = { deactivate_ir: "Move to IR", activate_ir: "Activate from IR", demote_taxi: "Move to taxi", promote_taxi: "Promote from taxi", drop_player: "Drop" };
  function dropCheck(S, p, swap) {
    var pen = S.penalty || {}, row = pen.state === "ok" && pen.data ? pen.data[p.id] : null, ch = pen.meta && pen.meta.charge;
    if (pen.state !== "ok") return { ok: false, why: pen.state === "loading" ? "Loading cut price…" : "Cut price not loaded." };
    if (!row) return { ok: false, why: "No cut price yet." };
    if (row.needs_review) return { ok: false, why: "Cut price not confirmed yet." };
    var amt = Number(row.penalty);
    if (row.penalty == null || !isFinite(amt) || amt < 0) return { ok: false, why: "Cut price not available." };
    if (!ch || !ch.ok) return { ok: false, why: "Charge season not confirmed." };
    if (p.status === "active" && PL.lockOf(S, p, S.model.week).locked) return { ok: false, why: "Locked: his game has started." };
    var tm = S.model.teams.filter(function (x) { return x.id === p.franchiseId; })[0];
    if (!swap && p.status === "active" && tm && tm.counts.active <= ROSTER_MIN) return { ok: false, why: "At the " + ROSTER_MIN + "-player minimum." };
    return { ok: true, why: "", penalty: amt, season: ch.season, exempt: !!row.exempt, exemptWhy: String(row.exempt_reason || "") };
  }
  function movesFor(S, p) {
    var me = S.me || {};
    if (!S.submitMode || !me.signedIn || !p || p.franchiseId !== me.fid || !S.model) return [];
    var t = S.model.teams.filter(function (x) { return x.id === p.franchiseId; })[0]; if (!t) return [];
    var active = t.counts.active, max = S.model.limits.roster, full = max != null && active >= max, out = [];
    if (p.status === "active") {
      var c = R.injuryChip(S, p), code = c && c.code ? String(c.code).toUpperCase() : "";
      if (/^(IR|SUSP|HOLD|PUP|NFI)/.test(code)) out.push({ act: "deactivate_ir", ok: active > ROSTER_MIN, why: active > ROSTER_MIN ? "" : "At the " + ROSTER_MIN + "-player minimum." });
      if (p.taxi && p.taxi.eligible) out.push({ act: "demote_taxi", ok: active > ROSTER_MIN, why: active > ROSTER_MIN ? "" : "At the " + ROSTER_MIN + "-player minimum." });
    } else if (p.status === "ir") out.push({ act: "activate_ir", ok: !full, why: full ? "Active roster full." : "" });
    else if (p.status === "taxi") out.push({ act: "promote_taxi", ok: !full, why: full ? "Active roster full." : "" });
    if (p.status === "active" || p.status === "ir" || p.status === "taxi") { var dc = dropCheck(S, p); out.push({ act: "drop_player", ok: dc.ok, why: dc.ok ? "" : dc.why }); }
    return out;
  }
UPS2027.moves = { ROSTER_MIN: ROSTER_MIN, MOVE_LABEL: MOVE_LABEL, dropCheck: dropCheck, movesFor: movesFor };
}
