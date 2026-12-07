/* The words around a Scores projection (parity batch item 1, Keith 2026-12-06): "The same player and week should show the same actual points
   and projected finish on the Scores row and in the stat sheet. Clearly distinguish actual points, projected finish, and the original pregame
   projection... flag stale breakdowns, and reconcile conflicting clock readings. If a projection is unavailable, show a dash."
   Used by the UPS 1.0 phone app and Game Day. UPS 2.0 says the same things in apps/mobile2027/src/lib/scores.js: keep the two in step.
   The arithmetic stays in live_scoring.js; this file chooses what to say and which injury status it is given. `p` is a computeTeam() player row. */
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

  // Which injury status moves a Scores tag and projection (parity batch, Keith 2026-12-06): "Use MFL injury status outside live games. During a
  // game, if the official NFL report rules a player Out, stop projecting further points for that player on Scores. Projected finish should
  // equal actual points to date, while MFL can still update credited points or stat corrections."
  //   • Before kickoff and after the game: MFL's status for the week shown.
  //   • While the player's own game is on: this week's official report (its Q and D keep the 2026-10-14 discounts).
  //   • MFL's Out stays through the game, whatever the report says (Keith 2026-12-07, "A").
  //   • MFL's roster designations (IR, PUP, NFI, Suspended, Holdout, Retired) count either way.
  var ROSTER_KINDS = { "IR": 1, "IR-R": 1, "IR-PUP": 1, "IR-NFI": 1, "SUSPENDED": 1, "HOLDOUT": 1, "RETIRED": 1 };
  function gameOn(gsr) { var g = parseInt(gsr, 10) || 0; return g > 0 && g < 3600; }
  function onNow(players) {   // MFL liveScoring player rows → { pid: true } for those whose game is on
    var out = {};
    (players || []).forEach(function (p) { if (p && gameOn(p.gameSecondsRemaining)) out[String(p.id)] = true; });
    return out;
  }
  function injury(mfl, official, on) { return ROSTER_KINDS[mfl] || mfl === "OUT" ? mfl : (on ? official || "" : mfl || ""); }
  // The one line a live board shows when it can't read the report for players mid-game. report: "ok" | "loading" | "unavailable".
  function injuryNote(report) {
    if (report === "ok") return "";
    return report === "loading"
      ? "Checking this week’s injury report. Until it’s read, players in a game get only MFL’s Out, IR and suspensions."
      : "Injury report unavailable. Players in a game get only MFL’s Out, IR and suspensions. No tag doesn’t mean healthy.";
  }

  var api = { known: known, ready: ready, row: row, sheet: sheet, gap: gap, gameLine: gameLine, staleAt: staleAt,
    gameOn: gameOn, onNow: onNow, injury: injury, injuryNote: injuryNote };
  root.UPS_SCORE_NOTE = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : this);
