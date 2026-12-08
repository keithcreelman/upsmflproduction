/* The words around a Scores projection (parity batch item 1, Keith 2026-12-06): "The same player and week should show the same actual points
   and projected finish on the Scores row and in the stat sheet. Clearly distinguish actual points, projected finish, and the original pregame
   projection... flag stale breakdowns, and reconcile conflicting clock readings. If a projection is unavailable, show a dash."
   Used by the UPS 1.0 phone app and Game Day. UPS 2.0 says the same things in apps/mobile2027/src/lib/scores.js: keep the two in step.
   The arithmetic stays in live_scoring.js; this file only chooses what to say. `p` is a computeTeam() player row. */
(function (root) {
  "use strict";

  function fmt1(n) { return (Math.round((Number(n) || 0) * 10) / 10).toFixed(1); }
  // MFL gave this player a projection for the week. Without one, "Proj" would only repeat the points already scored.
  function known(p) { return !!(p && Number(p.origProj) > 0); }
  // The week's projections were read at all (team totals, win chance and All-Play are built on them).
  function ready(projMap) { return !!(projMap && Object.keys(projMap).length); }

  // The small number on a player row. Before and during the game: the projected finish. Once it is over: the pregame projection.
  function row(p) {
    if (!known(p)) return "Proj –";
    return p.done ? "Pregame " + fmt1(p.origProj) : "Proj " + fmt1(p.projFinal);
  }

  // The stat sheet's line, built on the live score (the row's own number), never on the stat lines' total.
  function sheet(p) {
    if (!known(p)) return { good: null, text: "Proj –" };
    var op = Number(p.origProj);
    if (p.done) { var d = p.live - op, up = d >= 0; return { good: up, text: "Pregame proj " + fmt1(op) + " · " + (up ? "+" : "") + fmt1(d) + (up ? " above" : " below") }; }
    if (p.playing) { var mv = p.projFinal - op, g = mv >= 0; return { good: g, text: "Projected finish " + fmt1(p.projFinal) + " · Pregame proj " + fmt1(op) + " · " + (g ? "+" : "") + fmt1(mv) + " since kickoff" }; }
    return { good: true, text: (fmt1(p.projFinal) !== fmt1(op) ? "Projected finish " + fmt1(p.projFinal) + " · " : "") + "Pregame proj " + fmt1(op) + " · not played yet" };
  }

  // The stat lines are a second MFL read and can be a play ahead of or behind the live score.
  function gap(p, subtotal) {
    if (!p || fmt1(subtotal) === fmt1(p.live)) return "";
    return "Stat lines show " + fmt1(subtotal) + "; the live score shows " + fmt1(p.live) + ". They are two MFL reads and catch up within a minute or two.";
  }

  // MFL's report line carries its own game clock, from a different read than the row's. While a game runs, only the row's clock is shown.
  var RUNNING = /quarter|remaining|halftime|\bhalf\b|overtime/i;
  function gameLine(text) { var t = String(text || ""); return RUNNING.test(t) ? "" : t; }

  function staleAt(at) {
    var when = "";
    try { if (at) when = new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); } catch (e) {}
    return "Couldn’t refresh the stat lines. These were read " + (when ? "at " + when : "earlier") + ".";
  }

  var api = { known: known, ready: ready, row: row, sheet: sheet, gap: gap, gameLine: gameLine, staleAt: staleAt };
  root.UPS_SCORE_NOTE = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : this);
