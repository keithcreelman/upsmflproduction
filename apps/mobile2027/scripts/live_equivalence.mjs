// Runs the classic live-scoring core (site/shared/live_scoring.js) and the beta's derived copy (live_scoring.pure.js, build.mjs deriveLivePure: the
// backtick dropped from two injury-text trim patterns) side by side over generated inputs and requires identical answers everywhere, with ONE known
// difference: injury TEXT wrapped in backticks keeps them in the derived copy's injuryToken / injuryShort / injuryDetail / injuryLabel. injuryFactor
// (the only injury input to totals, projections and odds) must still match for every status, backticks included. Used by check_shared.mjs (on the real classic file)
// and tests/mobile2027_r15_scores.test.mjs (on the committed reviewed copy). Pure: nothing here touches the network or the disk.
import vm from "node:vm";

export function loadLive(text, filename) {
  const ctx = vm.createContext({}); ctx.window = ctx;
  vm.runInContext(text, ctx, { filename });
  return ctx.UPSLive;
}

// Status text as MFL and the injury feeds serve it, with the punctuation the two edited regexes trim (the backtick included).
const STATUSES = ["", "Out", "OUT", "`Out`", "\"Questionable\"", " - Doubtful ", "Doubtful`", "`", "``Q``", "IR", "IR-PUP", "IR-NFI", "IR-R", "Suspended", "RETIRED", "Holdout", "NA",
  "Questionable – Knee", "(Out)", "[IR]", "|Doubtful|", "'Questionable'", "Out: Hamstring", "Probable", "Active", "—"];
const pl = (id, score, gsr, status) => ({ id: String(id), score: String(score), gameSecondsRemaining: String(gsr), status });
function payloads() {
  const out = [];
  for (const shape of ["flat", "matchup"]) for (const gsrs of [[0, 0, 0], [0, 1200, 3600], [3600, 3600, 3600], [10, 3599, 0]]) {
    const a = { id: "0001", score: "21.5", players: { player: [pl(11, 10.5, gsrs[0], "starter"), pl(12, 11, gsrs[1], "starter"), pl(13, 0, gsrs[2], "starter"), pl(14, 7, 0, "nonstarter")] } };
    const b = { id: "2", score: "19", players: { player: [pl(21, 19, gsrs[1], "starter"), pl(22, 0, gsrs[2], "starter")] } };
    const z = { id: "0000", score: "99", players: { player: [] } };
    out.push(shape === "flat" ? { liveScoring: { franchise: [a, b, z] } } : { liveScoring: { matchup: [{ franchise: [a, b] }, { franchise: [z, a] }] } });
  }
  return out;
}
const WEEKLY = [null, { weeklyResults: { matchup: [{ franchise: [{ id: "0001", score: "0.0", player: [] }, { id: "0002", score: "0.0", player: [] }] }] } },
  { weeklyResults: { matchup: [{ franchise: [{ id: "0001", score: "88.4", player: [pl(11, 40, 0, "starter"), pl(12, 48.4, 0, "starter")] }, { id: "0002", score: "70", player: [pl(21, 70, 0, "starter")] }] }], franchise: [{ id: "0003", score: "61" }] } }];

// -> { cases, diffs: [string] }
export function compareLive(originalText, derivedText) {
  const A = loadLive(originalText, "original"), B = loadLive(derivedText, "derived");
  const diffs = []; let cases = 0;
  const same = (label, a, b) => { cases++; if (JSON.stringify(a) !== JSON.stringify(b)) diffs.push(label + ": " + JSON.stringify(a).slice(0, 120) + " != " + JSON.stringify(b).slice(0, 120)); };
  same("exports", Object.keys(A).sort(), Object.keys(B).sort());
  const tick = (x) => String(x).indexOf("`") >= 0;
  for (const st of STATUSES) same("injuryFactor " + JSON.stringify(st), A.injuryFactor(st), B.injuryFactor(st));   // backticks included
  for (const st of STATUSES.filter((x) => !tick(x))) for (const f of ["injuryToken", "injuryDetail", "injuryShort"]) same(f + " " + JSON.stringify(st), A[f](st), B[f](st));
  for (const st of STATUSES.filter((x) => !tick(x))) for (const d of ["", "Knee", "Ankle – Out"]) same("injuryLabel " + st + "/" + d, A.injuryLabel(st, d), B.injuryLabel(st, d));
  const projs = [{}, { 11: 12, 12: 18, 13: 9, 21: 22, 22: 14 }];
  for (const live of payloads()) for (const weekly of WEEKLY) for (const proj of projs) for (const st of ["", "Out", "`Questionable`", "Doubtful"]) {
    const src = [A.pickSource(live, weekly), B.pickSource(live, weekly)]; same("pickSource", src[0], src[1]);
    const run = (L) => { const o = { source: src[0], live, weekly, projOf: (id) => proj[id] || 0, injuryOf: () => st, metaOf: (id) => ({ name: "P" + id, pos: Number(id) % 2 ? "WR" : "DE", nfl: "KCC" }) };
      const t1 = L.computeTeam("0001", "One", o), t2 = L.computeTeam("2", "Two", o);
      return { t1, t2, wp: L.winProb(t1, t2, 49), wp0: L.winProb(t1, t2), st: L.matchupState(src[0], t1, t2), oc: L.outcome(src[0], t1, t2), rec: L.h2hRecord(src[0], t1, [t2]), g: L.groupStarters(t1.starters),
        note: t1.starters.map((p) => L.projectionNote(p, p.live)), n: L.countLiveFranchises(live), raw: L.franchiseRaw(src[0], live, weekly, "1") }; };
    same("team " + cases, run(A), run(B));
  }
  const sched = { nflSchedule: { matchup: [{ kickoff: "1795716000", team: [{ id: "KCC" }, { id: "DEN" }] }, { kickoff: "", team: [{ id: "NEP" }] }] } };
  same("parseKickoffs", A.parseKickoffs(sched), B.parseKickoffs(sched)); same("parseKickoffs junk", A.parseKickoffs(null), B.parseKickoffs(null));
  [0, 1795716000, 1795654800, -5].forEach((u) => same("kickoffLabel " + u, A.kickoffLabel(u), B.kickoffLabel(u)));
  const byes = { nflByeWeeks: { team: [{ id: "KCC", bye_week: "10" }, { id: "DEN", bye_week: "12" }] } };
  [undefined, 10, 12].forEach((w) => same("parseByeTeams " + w, A.parseByeTeams(byes, w), B.parseByeTeams(byes, w)));
  ["QB", "fb", "PK", "k", "DT", "olb", "SS", "X", "", null].forEach((p) => same("posGroup " + p, A.posGroup(p), B.posGroup(p)));
  same("resolveViewFid", A.resolveViewFid(["", "7", "0001"], [{ id: "1" }, { id: "2" }]), B.resolveViewFid(["", "7", "0001"], [{ id: "1" }, { id: "2" }]));
  return { cases, diffs };
}
