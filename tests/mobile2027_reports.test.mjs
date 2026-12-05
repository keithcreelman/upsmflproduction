// Reports (Keith 2026-12-04, #1619): sections "Fine for now let's build the injury report"; after seeing a 5th tab, "Let's keep it 4 ... embedded
// within the settings or have it pinned up top", then "I like it in the header no need to put in settings" (so Reports opens only from an icon
// beside 🔍 in every heading); the injury report
// "should follow the same structure and guidelines as our rules in canon for violations". lib/reports.js draws the worker's /api/lineup-check
// answer (the Saturday Injury Report's engine). Rebuilt 2026-12-05 (Keith, on real Week 13 data: "Way too much words ... rebuild this report to
// match the current theme"). Proven: the hub shows the approved sections (only those with a report are tappable); Lineup check is ONE list by
// team: teams with a problem first (banded card, "Possible violation" never counted, a short lineup at risk too, or "Advisory"), one short line per problem built from the
// reason code and kickoff (never the worker's Discord sentence), the ladder as one "If it counts" line, the team's other Out or Doubtful players;
// clean teams fold into one line; IR only when there is something; a link to the Rules screen instead of rule paragraphs; My team filters every
// part; failures say so, never "clean".
//   node tests/mobile2027_reports.test.mjs
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
import vm from "node:vm";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "apps/mobile2027/src");
const require = createRequire(import.meta.url);
const RP = require(path.join(SRC, "lib/reports.js"));
const read = (f) => fs.readFileSync(path.join(SRC, f), "utf8");
const text = (h) => h.replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const H = { header: (t1, a) => "<h1>" + t1 + "</h1><div>" + a + "</div>", scroller: (top, body) => top + body, irBadge: () => '<span class="chip irb">IR</span>' };

const SUN1 = Date.UTC(2026, 11, 6, 18) / 1000;   // Sun Dec 6 2026 1:00 PM ET
const SUN425 = SUN1 + 12300;                     // Sun 4:25 PM ET
// The worker's own sentences: none of them may reach the screen
const D_SKAT = "Skattebo, Cam was listed OUT before your notice deadline (24 hours before his kickoff) — bench him before kickoff or it counts.";
const D_HOLL = "Hollins, Sam was listed DOUBTFUL before your notice deadline (24 hours before his kickoff) — bench him before kickoff or it counts.";
const D_SHORT = "Only 17 of 18 starting slots filled — it counts unless filled by the week's last kickoff.";
const D_ZERO = "Only 0 of 18 starting slots filled — it counts unless filled by the week's last kickoff.";
const P2 = { state: "ok", teams: [
  { fid: "0003", name: "Gride", rows: [{ player_id: "14136", name: "Samuel, Deebo", pos: "WR", team: "SFO", status: "OUT", kickoff: SUN1 }, { player_id: "17045", name: "Skattebo, Cam", pos: "RB", team: "NYG", status: "OUT", kickoff: SUN1 }] },
  { fid: "0002", name: "CBP", rows: [{ player_id: "17039", name: "Shough, Tyler", pos: "QB", team: "NOS", status: "OUT", kickoff: SUN1 }] },
  { fid: "0010", name: "Blake Bombers", rows: [{ player_id: "15500", name: "Hollins, Sam", pos: "RB", team: "DET", status: "DOUBTFUL", kickoff: SUN425 }, { player_id: "16269", name: "Strange, Brenton", pos: "TE", team: "JAC", status: "OUT", kickoff: SUN1 }] },
  { fid: "0011", name: "Cleon Ca$h", rows: [{ player_id: "14909", name: "Winfield, Antoine", pos: "S", team: "TBB", status: "OUT", kickoff: SUN1 }] }] };
const P3 = { state: "ok",
  can: [{ fid: "0004", name: "Mesa", player_id: "15001", player: "Okafor, Dee", pos: "LB", team: "MIA", designation: "IR-PUP", at_floor: true },
        { fid: "0010", name: "Blake Bombers", player_id: "15002", player: "Varga, Eli", pos: "LB", team: "PHI", designation: "IR", at_floor: false }],
  off: [{ fid: "0005", name: "North Shore", player_id: "15003", player: "Lind, Tom", pos: "WR", team: "SEA", designation: "" }] };
const CLEAN = [{ fid: "0001", name: "L.A. Looks" }, { fid: "0002", name: "CBP" }].concat(Array.from({ length: 7 }, (_, i) => ({ fid: "00" + (20 + i), name: "T" + i })));
const P1 = { state: "ok", clean: CLEAN, teams: [
  { fid: "0011", name: "Cleon Ca$h", verdict: "violation", counted: 0, next: "1st violation — warning, no penalty",
    lines: [{ player_id: "", verdict: "violation", reason: "missing_starter", detail: D_ZERO, kickoff: 0, notice: 0 }] },
  { fid: "0003", name: "Gride", verdict: "violation", counted: 1, next: "2nd violation — 4th-round pick + $5K next season",
    lines: [{ player_id: "17045", verdict: "violation", reason: "out_at_risk", detail: D_SKAT, kickoff: SUN1, notice: SUN1 - 86400 },
            { player_id: "", verdict: "violation", reason: "missing_starter", detail: D_SHORT, kickoff: 0, notice: 0 }] },
  { fid: "0010", name: "Blake Bombers", verdict: "violation", counted: 0, next: "1st violation — warning, no penalty",
    lines: [{ player_id: "15500", verdict: "violation", reason: "doubtful_at_risk", detail: D_HOLL, kickoff: SUN425, notice: SUN1 - 61200 }] }] };
const WK = { ok: true, season: 2026, week: 13, injury_as_of: SUN1 - 90000, part1: P1, part2: P2, part3: P3 };
// the app's own player lookup (the roster read): "First Last", position group, NFL club
const BYID = { "17045": { id: "17045", name: "Cam Skattebo", pos: "RB", nflTeam: "NYG" } };
const S0 = (lc, who, signed, extra) => Object.assign({ model: { week: 13, season: 2026, byId: BYID }, me: signed ? { signedIn: true, fid: "0010" } : { signedIn: false }, flags: {}, rp: { view: "lineup", who: who || "all", lc } }, extra || {});

test("The hub: Reports with the approved sections; Lineup check and Cap room are tappable; the rest are named as coming", () => {
  const S = S0({ state: "ok", data: WK }); S.rp.view = "hub";
  const h = RP.screen(S, H), tx = text(h);
  t.deepEqual(RP.SECTIONS.map((s) => s.name), ["Lineups & injuries", "Cap & contracts", "Trades & moves", "Draft & auction", "Champions & records", "Eras"]);
  t.match(tx, /^‹ Reports Week 13 · 2026 season This week 3 lineups at risk Lineups & injuries Lineup check Is my lineup legal\? Who’s hurt\? ›/);
  t.match(h, /data-act="rpclose" aria-label="Close Reports"/, "the hub closes back to the screen it was opened from");
  t.equal((h.match(/data-act="rpopen"/g) || []).length, 7, "the This week tile and the Lineup check, Cap room, Contract limits, Trade activity, Trade results and Auction value rows");
  t.match(tx, /Draft & auction Auction value What each team spent and what it’s scored ›/);
  t.match(tx, /Trades & moves Trade activity Who’s dealing, with whom, and what moved › Trade results Points each side has scored since the trade ›/);
  t.match(tx, /Cap & contracts Cap room Who has space\? Who’s at a roster limit\? › Contract limits Loaded and 3-year contracts against the limits ›/);
  t.match(tx, /Coming next Champions & records · Eras$/, "coming sections by name only");
});

test("Lineup check: one list by team; problem teams first, violations before advisories; short lines from reason codes, never the worker's sentence", () => {
  const h = RP.screen(S0({ state: "ok", data: WK }, "all", true), H), tx = text(h);
  t.match(tx, /^‹ Lineup check Week 13 · injuries as of Sat 12:00 PM All teams My team Cleon Ca\$h Possible violation/);
  // Gride: the starting problem (the app's name lookup, POS · NFL team, the roster's OUT chip, "bench by" his kickoff), the short lineup, the ladder,
  // then the team's other Out or Doubtful player (the worker's row, "First Last")
  t.match(tx, /Gride Possible violation Cam Skattebo RB · NYG ■ OUT Starting · bench by Sun 1:00 PM Lineup short 17 of 18 starters set · counts unless filled by week’s end If it counts: 2nd this season → 4th-round pick \+ \$5K next season Also Out or Doubtful Deebo Samuel WR · SFO ■ OUT Blake Bombers/);
  t.match(tx, /Blake Bombers Yours Possible violation Sam Hollins RB · DET ▲ Doubtful Starting · counts if he sits · bench by Sun 4:25 PM If it counts: 1st this season → warning, no penalty Also Out or Doubtful Brenton Strange TE · JAC ■ OUT/);
  // Keith 2026-12-05 "Cleon also at risk he has no lineup set": a short lineup before the week ends is at risk (the worker says advisory)
  t.match(tx, /Cleon Ca\$h Possible violation Lineup short 0 of 18 starters set · counts unless filled by week’s end If it counts: 1st this season → warning, no penalty Also Out or Doubtful Antoine Winfield DB · TBB ■ OUT/);
  t.match(h, /class="rprow2 v"><div class="in"><b>Lineup short<\/b>/, "a short lineup is drawn in the at-risk tone");
  t.doesNotMatch(tx, /Advisory/, "no short lineup reads Advisory");
  t.match(h, /class="card bandc rpt"><h2 class="band"><span class="in">Gride<\/span><span class="chip rpvio">Possible violation<\/span>/);
  t.match(h, /class="rprow2 v">.*data-act="card" data-pid="17045" data-x="1">Cam Skattebo<\/button>/, "the name opens the player card");
  t.equal((tx.match(/Cam Skattebo/g) || []).length, 1, "a starting problem isn't listed again under Also Out or Doubtful");
  for (const d of [D_SKAT, D_HOLL, D_SHORT, D_ZERO]) t.ok(tx.indexOf(d) < 0 && tx.indexOf(d.slice(0, 30)) < 0, "no worker sentence: " + d.slice(0, 30));
  t.doesNotMatch(tx, /Kickoff|kickoff|Notice deadline|Nothing counts until|Questionable never counts|IR-eligible designations/, "no repeated kickoffs, no rule paragraphs");
  t.doesNotMatch(tx, /§/, "no rulebook section numbers on screen");
  t.doesNotMatch(tx, /1 · Lineup check|2 · Out or Doubtful|3 · Injured reserve/, "the three Discord parts are one list now");
});

test("Clean teams fold into one line; their Out or Doubtful players open under it", () => {
  const shut = RP.screen(S0({ state: "ok", data: WK }), H), tx = text(shut);
  t.match(tx, /✓ 9 teams clean 1 player Out or Doubtful/);
  t.match(shut, /data-act="tog" data-v="rpclean" aria-expanded="false"/, "the app's own fold-out toggle");
  t.doesNotMatch(tx, /Tyler Shough|L\.A\. Looks/, "folded");
  const open = text(RP.screen(S0({ state: "ok", data: WK }, "all", false, { flags: { rpclean: true } }), H));
  t.match(open, /✓ 9 teams clean 1 player Out or Doubtful ▾ CBP Tyler Shough QB · NOS ■ OUT/);
  const none = { ...WK, part2: { state: "ok", teams: [] } };
  const tn = RP.screen(S0({ state: "ok", data: none }), H);
  t.match(text(tn), /✓ 9 teams clean/); t.doesNotMatch(tn, /data-v="rpclean"/, "nothing to fold out: a plain line");
});

test("Injured reserve only when there is something; a Rules link instead of rule paragraphs", () => {
  const tx = text(RP.screen(S0({ state: "ok", data: WK }, "all", false, { rulesUi: {} }), H));
  t.match(tx, /Injured reserve Dee Okafor LB · MIA IR-PUP Mesa · at 27 active, can’t use IR Eli Varga LB · PHI IR Blake Bombers · can go on IR · 50% cap relief Tom Lind WR · SEA Check North Shore · on IR, no MFL designation/);
  const h = RP.screen(S0({ state: "ok", data: WK }, "all", false, { rulesUi: {} }), H);
  t.match(h, /<div class="rblink"><button class="link" data-act="rulesopen" data-v="lineups">Lineup rules ›<\/button><\/div>/, "the Rules screen's Setting Your Lineup topic");
  t.doesNotMatch(RP.screen(S0({ state: "ok", data: WK }), H), /rulesopen/, "no link when the build has no Rules screen");
  const empty = text(RP.screen(S0({ state: "ok", data: { ...WK, part3: { state: "ok", can: [], off: [] } } }), H));
  t.doesNotMatch(empty, /Injured reserve|IR check/, "an empty IR check takes no space");
  t.match(text(RP.screen(S0({ state: "ok", data: { ...WK, part3: { state: "unknown" } } }), H)), /IR check unavailable: MFL’s injury report wasn’t read\./);
});

test("My team filters every part (signed in only); a clean team says so", () => {
  const signedOut = RP.screen(S0({ state: "ok", data: WK }), H);
  t.doesNotMatch(signedOut, /data-act="rpwho"/, "no My team without a team");
  const tx = text(RP.screen(S0({ state: "ok", data: WK }, "mine", true), H));
  t.match(tx, /All teams My team Blake Bombers Yours Possible violation Sam Hollins/);
  t.doesNotMatch(tx, /Gride|Cleon|CBP|Mesa|North Shore|teams clean/);
  t.match(tx, /Eli Varga/);
  const clean = { ...WK, part1: { ...P1, clean: CLEAN.concat([{ fid: "0010", name: "Blake Bombers" }]), teams: P1.teams.filter((x) => x.fid !== "0010") } };
  t.match(text(RP.screen(S0({ state: "ok", data: clean }, "mine", true), H)), /My team ✓ Your lineup is clean Out or Doubtful Sam Hollins RB · DET ▲ Doubtful Brenton Strange/);
  const gone = { ...WK, part1: { ...P1, teams: [] } };
  t.match(text(RP.screen(S0({ state: "ok", data: gone }, "mine", true), H)), /Your team isn’t in this week’s check\./);
});

test("Failures and empty weeks say so; nothing reads as clean", () => {
  t.match(text(RP.screen(S0({ state: "loading" }), H)), /Loading the lineup check…/);
  const err = RP.screen(S0({ state: "error" }), H);
  t.match(text(err), /Couldn’t load the lineup check\. Try again/); t.match(err, /data-act="rpretry"/);
  t.match(text(RP.screen(S0({ state: "ok", data: { ok: true, season: 2026, week: 0, no_week: true } }), H)), /No games this week\./);
  const un = { ...WK, part1: { ...P1, teams: [{ fid: "0005", name: "North Shore", verdict: "unchecked", reason: "unknown", lines: [], counted: 0, next: "" }] } };
  t.match(text(RP.screen(S0({ state: "ok", data: un }), H)), /North Shore Not checked Lineup couldn’t be read · not judged/);
  const nop1 = text(RP.screen(S0({ state: "ok", data: { ...WK, part1: { state: "unknown" } } }), H));
  t.match(nop1, /Lineups couldn’t be checked right now\. Gride Out or Doubtful Deebo Samuel WR · SFO ■ OUT/, "still shows who is Out or Doubtful");
  t.doesNotMatch(nop1, /clean|Possible violation/);
});

// Cap room (Keith 2026-12-05 "mock up cap room next"): every team's cap space (the Contracts screen's figure: cap minus cap charge, IR at half,
// taxi $0) and its active / IR / taxi counts against MFL's limits; the 27 active minimum is canon. Most room first; tags only for what's unusual.
test("Cap room: cap space and roster limits for every team, most room first; tags only for exceptions; a tap opens the team", () => {
  const pl = (st, sal, n) => Array.from({ length: n }, () => ({ status: st, salary: sal }));
  const team = (id, name, act, ir, taxi, capTotal, adj) => {
    const players = pl("active", 9000, act).concat(pl("ir", 4000, ir), pl("taxi", 1000, taxi));
    const hits = act * 9000 + ir * 2000;
    return { id, name, players, counts: { active: act, ir, taxi }, cap: { capTotal: capTotal == null ? hits : capTotal, adjTotal: adj || 0, unresolved: false } };
  };
  const teams = [team("0001", "Full Team", 30, 2, 5), team("0002", "Roomy", 29, 0, 3), team("0003", "Over Cap", 30, 4, 2, null, 50000), team("0010", "Thin", 27, 1, 1), team("0011", "No Cap Read", 30, 0, 0)];
  teams[4].cap = null;
  const S = { model: { season: 2026, week: 13, capLimit: 300000, limits: { roster: 30, ir: 10, taxi: 10 }, teams }, me: { signedIn: true, fid: "0010" }, flags: {}, rulesUi: {}, rp: { view: "cap", who: "all", lc: { state: "idle" } } };
  const h = RP.screen(S, H), tx = text(h);
  t.match(tx, /^‹ Cap room 2026 season · \$300K cap · 27–30 active/);
  t.match(tx, /27–30 active 1 over the cap 1 at the 27 minimum 3 of 5 rosters full \(30 active\) · a full team drops to add Team Cap space Active IR · Taxi/);
  // most room first: Thin 300-243-2 = $55K, Roomy 300-261 = $39K, Full 300-270-4 = $26K, Over Cap 300-(270+8)-50 = −$28K; no cap read last
  t.match(tx, /Thin Yours At 27 · add before a drop \$55K 27 \/30 1 · 1 Roomy \$39K 29 \/30 0 · 3 Full Team \$26K 30 \/30 2 · 5 Over Cap Over the cap −\$28K 30 \/30 4 · 2 No Cap Read — 30 \/30 0 · 0/);
  t.doesNotMatch(tx, /Full · drop to add/, "a full roster is said once at the top, not on every row");
  t.match(h, /data-act="rpteam" data-fid="0003"/, "a row opens that team");
  t.match(h, /data-act="rulesopen" data-v="salary-cap"/, "rules behind a link, not paragraphs");
  t.equal((tx.match(/§/g) || []).length, 0);
  const app = read("app.js");
  t.match(app, /act === "rpteam" && S\.rp\) \{ S\.rp\.open = false; S\.teamId = el\.getAttribute\("data-fid"\);[^\n]*S\.tab = "team"/, "a tap closes Reports and opens the team");
});

// Contract limits (Keith 2026-12-05 "Yes build contract limits, loaded and 3 yr first"): canon's 5 loaded per roster (front + back, IR counts, taxi
// never loaded) and 6 three-year (3 years LEFT, Keith 2026-05-16; rookie deals excluded), counted with the shared classifier exactly as the classic
// Front Office counts them; a contract the classifier can't read is said, never counted as flat. Names on a tap are small plain text, and each
// MYM this season is listed (Keith 2026-12-05: "Names are unnecessarily big and you don't capture the MYM details").
test("Contract limits: loaded (shared classifier) and 3-year (3 left, not rookie) per team; at-limit tags; names on a tap; unreadable said", () => {
  const ctx = {}; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "site/shared/loaded_contract_classification.js"), "utf8"), ctx);
  globalThis.UPS_LOADED_CONTRACT_CLASSIFICATION = ctx.UPS_LOADED_CONTRACT_CLASSIFICATION;
  try {
    let n = 0;
    const P = (status, type, special, years) => ({ id: String(20000 + n++), name: "P" + n, status, type, special, years });
    const BL = (st) => P(st || "active", "Vet-FAA-BL", "CL 3| TCV 60K| AAV 20K| Y1-12K, Y2-24K, Y3-24K", 3);
    const FL = () => P("active", "Vet-FAA-FL", "CL 2| TCV 40K| AAV 20K| Y1-30K, Y2-10K", 2);
    const flat3 = () => P("active", "Vet-FAA", "CL 3| TCV 30K| AAV 10K| Y1-10K, Y2-10K, Y3-10K", 3);
    const rook3 = () => P("taxi", "Rookie", "CL 3| TCV 3K| AAV 1K| Y1-1K, Y2-1K, Y3-1K", 3);
    const teams = [
      { id: "0001", name: "Five Loaded", players: [BL(), BL("ir"), FL(), FL(), FL(), rook3(), rook3()] },
      { id: "0002", name: "Six Three", players: [flat3(), flat3(), flat3(), flat3(), flat3(), flat3(), FL()] },
      { id: "0003", name: "Quiet", players: [flat3(), P("active", "Vet-FAA", "", 1)] },
      { id: "0004", name: "Unreadable", players: [P("active", "Vet-FAA", "CL 3| TCV 60K| AAV 20K| Y1-10K, Y2-10K, Y3-10K", 2), FL()] }];   // its years don't add up to its TCV
    const S = { model: { season: 2026, week: 13, teams }, me: { signedIn: true, fid: "0003" }, flags: { rplim0001: true }, rulesUi: {}, rp: { view: "limits", who: "all", lc: { state: "idle" } } };
    const h = RP.screen(S, H), tx = text(h);
    // MYMs used not read yet: the column says "…" and no MYM tag is drawn
    t.match(tx, /^‹ Contract limits 2026 season · max 5 loaded · 6 three-year · 4 MYMs 1 at the loaded limit 1 at the three-year limit Team Loaded 3-year MYM/);
    // Five Loaded: 2 back (one on IR, which counts) + 3 front = 5; its two BL deals have 3 left (counted), rookie 3-year deals are not
    t.match(tx, /Five Loaded At 5 loaded · no more 5 \/5 2 \/6 … Loaded P1 \(Back\) , P2 \(Back\) , P3 \(Front\) , P4 \(Front\) , P5 \(Front\) 3-year P1, P2 Six/);
    t.match(tx, /Six Three At 6 three-year · no more 1 \/5 6 \/6 …/);
    t.match(tx, /Unreadable 1 contract unreadable 1 \/5 \+\? 0 \/6 …/, "a contract the classifier can't read is said, never counted");
    t.match(tx, /Quiet Yours 0 \/5 1 \/6 …/);
    // MYMs used (the worker's 4-per-season count): a team with none reads 0, at 4 it is tagged and sorts first
    S.rp.mym = { state: "ok", data: { ok: true, season: 2026, max: 4, used: { "0003": 4, "0001": 1 } } };
    const tm = text(RP.screen(S, H));
    t.match(tm, /1 at the loaded limit 1 at the three-year limit 1 out of MYMs Team Loaded 3-year MYM/);
    t.match(tm, /Quiet Yours At 4 MYMs · no more this season 0 \/5 1 \/6 4 \/4/);
    t.match(tm, /Five Loaded At 5 loaded · no more 5 \/5 2 \/6 1 \/4/);
    t.match(tm, /Six Three At 6 three-year · no more 1 \/5 6 \/6 0 \/4/);
    // the MYM details on a tap (Keith 2026-12-05 "you don't capture the MYM details"): player · length · new salary · date, oldest first;
    // a player not on any roster any more keeps the worker's name, flipped to "First Last"
    S.rp.mym.data.players = { "0001": [{ pid: "20000", name: "Zed, Old", pos: "RB", years: 3, salary: 1000, at: "2026-09-26" }],
      "0003": [{ pid: "99001", name: "Gone, Gary", pos: "WR", years: 2, salary: 26000, at: "2026-10-18" }, { pid: "99002", name: "", pos: "", years: null, salary: null, at: "2026-11-02" }] };
    S.flags.rplim0003 = true; S.model.byId = { "20000": { name: "P1", pos: "RB", nflTeam: "NYG" } };
    const td = text(RP.screen(S, H));
    t.match(td, /Five Loaded .*MYM P1 · 3 yrs · \$1K · Sep 26/, "the app's own name for a rostered player");
    t.match(td, /Quiet Yours .*MYM Gary Gone · 2 yrs · \$26K · Oct 18 Player 99002 · Nov 2/, "worker's name when he's gone; unknown length and salary left out, never $0");
    S.rp.mym.data.players = {}; 
    t.match(text(RP.screen(S, H)), /MYM none this season/);
    delete S.flags.rplim0003;
    // unreadable: says so with a retry, shows no MYM numbers, never "0 used"
    S.rp.mym = { state: "error", error: "x" };
    const te = RP.screen(S, H);
    t.match(text(te), /MYMs used couldn’t be read\. Try again/);
    t.match(te, /data-act="rpretry"/);
    t.doesNotMatch(text(te), /\/4/);
    delete S.rp.mym;
    t.match(h, /data-act="tog" data-v="rplim0002" aria-expanded="false"/, "a tap opens the names");
    t.doesNotMatch(h, /rplist2[\s\S]*<button class="link rpname"/, "names behind a count are small plain text (Keith: \"Names are unnecessarily big\")");
    t.match(h, /data-act="rulesopen" data-v="extending-restructuring"/);
    t.equal((tx.match(/§/g) || []).length, 0);
    delete globalThis.UPS_LOADED_CONTRACT_CLASSIFICATION;
    t.match(text(RP.screen(S, H)), /Loaded contracts can’t be counted right now\./, "no classifier: says so, shows no counts");
  } finally { delete globalThis.UPS_LOADED_CONTRACT_CLASSIFICATION; }
});

// Trade activity (Keith 2026-12-05 "Merge and next"): who's dealing, from MFL's transactions read League › Transactions already makes, parsed by
// that screen's own lib; per team trades, top partner, players and picks in/out, adds; a tap opens League › Transactions on that team's trades.
test("Trade activity: per-team trades, partners, players and picks in and out, adds; busiest first; a tap opens that team's trades", () => {
  const TX = require(path.join(SRC, "lib/transactions.js"));
  globalThis.UPS2027 = { transactions: TX };
  try {
    const tr = (f1, f2, g1, g2) => ({ type: "TRADE", timestamp: "1790000000", franchise: f1, franchise2: f2, franchise1_gave_up: g1, franchise2_gave_up: g2 });
    const raw = { transactions: { transaction: [
      tr("0001", "0002", "13001,FP_0001_2027_1,", "13002,13003,BB_5000,"),
      tr("0001", "0002", "13004,", "FP_0002_2027_3,"),
      tr("0003", "0001", "DP_0_3,", "13005,"),
      { type: "BBID_WAIVER", timestamp: "1790000001", franchise: "0003", transaction: "14001,|12.5|14002," },
      { type: "FREE_AGENT", timestamp: "1790000002", franchise: "0004", transaction: "14003,|" },
      { type: "IR", timestamp: "1790000003", franchise: "0004", deactivated: "14003," }] } };
    const teams = [{ id: "0001", name: "Dealer" }, { id: "0002", name: "Partner" }, { id: "0003", name: "Picker" }, { id: "0004", name: "Quiet" }];
    const S = { model: { season: 2026, week: 13, teams }, me: { signedIn: true, fid: "0002" }, flags: {}, tx: TX.fresh(), lgd: { tx: { state: "ok", data: raw } }, rp: { view: "trades", who: "all", lc: { state: "idle" } } };
    const h = RP.screen(S, H), tx = text(h);
    t.match(tx, /^‹ Trade activity 2026 season 3 trades this season 1 team hasn’t traded Team Trades Players Picks/);
    // Dealer: 3 trades; got 13002, 13003 (+2) and the 3rd-rounder and Picker's draft pick (+2); sent 13001, 13004, 13005 (−3) and its 1st (−1);
    // cap money is neither a player nor a pick
    t.match(tx, /Dealer Most with Partner \(2\) · 0 adds 3 \+2 −3 \+2 −1/);
    t.match(tx, /Partner Yours Most with Dealer \(2\) · 0 adds 2 \+2 −2 \+1 −1/);
    t.match(tx, /Picker Most with Dealer · 1 add 1 \+1 −0 \+0 −1/);
    t.match(tx, /Quiet 1 add 0 — —/, "a team that hasn't traded: dashes, its adds still counted");
    t.ok(tx.indexOf("Dealer") < tx.indexOf("Partner Yours") && tx.indexOf("Picker") < tx.indexOf("Quiet"), "busiest first");
    t.match(h, /data-act="rptx" data-fid="0001"/, "a row opens that team's trades");
    t.equal((tx.match(/§/g) || []).length, 0);
    S.lgd.tx = { state: "error" };
    t.match(text(RP.screen(S, H)), /Transactions couldn’t be read\. Try again/);
    S.lgd.tx = null;
    t.match(text(RP.screen(S, H)), /Loading transactions…/);
  } finally { delete globalThis.UPS2027; }
  const app = read("app.js");
  t.match(app, /else if \(v === "trades"\) \{ S\.rp\.view = v; render\(\); fdTop\(\); ensureTx\(false\); \}/, "opening it reads transactions (the same read League › Transactions makes)");
  t.match(app, /act === "rptx" && S\.rp && S\.tx\) \{ S\.rp\.open = false; S\.tab = "league"; S\.lgSub = "transactions"; S\.tx\.f = "trade"; S\.tx\.fid = el\.getAttribute\("data-fid"\)/);
  t.match(app, /else if \(S\.rp\.view === "trades"\) ensureTx\(true\);/);
});

// Trade results (Keith 2026-12-05 "Merge 1630 and next"; the section asks "how did it go?"): each trade, newest first, each side's received players and
// the MFL points they've scored since, every game started or not, through the last all-final week (Performance's own cutoff); a week counts only when
// its first kickoff came after the trade; picks and cap money aren't scored.
test("Trade results: points since each trade per side, from the week after it, through the last all-final week; the side ahead in green", () => {
  const TX = require(path.join(SRC, "lib/transactions.js"));
  const K1 = 1790000000, K2 = K1 + 7 * 86400, K3 = K2 + 7 * 86400;   // the first kickoff of Weeks 1-3
  globalThis.UPS2027 = { transactions: TX, tabviews: { completion: () => ({ state: "ok", week: 3 }) } };
  try {
    const tr = (at, f1, f2, g1, g2) => ({ type: "TRADE", timestamp: String(at), franchise: f1, franchise2: f2, franchise1_gave_up: g1, franchise2_gave_up: g2 });
    const raw = { transactions: { transaction: [tr(K1 - 3600, "0001", "0002", "101,FP_0001_2027_1,", "102,BB_5000,"), tr(K2 + 3600, "0002", "0003", "103,", "104,DP_0_2,"), tr(K3 + 60, "0001", "0003", "105,", "106,")] } };
    const days = { "1": [{ kickoff: String(K1) }], "2": [{ kickoff: String(K2 + 7200) }, { kickoff: String(K2) }], "3": [{ kickoff: String(K3) }] };
    const wk = (w, m) => ({ state: "ok", data: { week: w, scores: m } });
    const scores = { 1: wk(1, { "101": 10, "102": 5, "103": 7 }), 2: wk(2, { "101": 12, "102": 6, "103": 3, "104": 8 }), 3: wk(3, { "101": 1.5, "102": 20, "103": "unreadable", "104": 2, "105": 30 }) };
    const teams = [{ id: "0001", name: "Ace" }, { id: "0002", name: "Bee" }, { id: "0003", name: "Cee" }];
    const byId = { "101": { name: "Pat One" }, "102": { name: "Pat Two" }, "103": { name: "Pat Three" }, "104": { name: "Pat Four" }, "105": { name: "Pat Five" }, "106": { name: "Pat Six" } };
    const S = { model: { season: 2026, week: 4, teams, byId }, me: { signedIn: true, fid: "0002" }, flags: {}, tx: TX.fresh(), lgd: { tx: { state: "ok", data: raw } },
      intel: { cal: { state: "ok", data: { days } }, scores }, rp: { view: "results", who: "all", lc: { state: "idle" } } };
    const h = RP.screen(S, H), tx = text(h);
    t.match(tx, /^‹ Trade results 2026 season · through Week 3 All teams My team/);
    // newest first. Trade 3 came after Week 3's first kickoff: no week since yet, no points shown
    t.match(tx, /no games since yet Ace Pat Six — Cee Pat Five —/);
    // trade 2 came an hour after Week 2's first kickoff: only Week 3 counts. Bee got 104 + a pick (2 pts); Cee got 103, whose Week 3 is unreadable (0 counted)
    t.match(tx, /1 week since Bee Yours Pat Four, 1 pick 2\.0 Cee Pat Three 0\.0/);
    // trade 1, before Week 1: Weeks 1-3. Ace got 102 + $5K cap (31.0); Bee got 101 + a pick (23.5); cap money and picks aren't scored
    t.match(tx, /3 weeks since Ace Pat Two, \$5K cap 31\.0 Bee Yours Pat One, 1 pick 23\.5/);
    t.match(h, /class="rprow2 rpwin"><div class="in"><b>Ace<\/b>/, "the side ahead is drawn green");
    t.equal((h.match(/rpwin/g) || []).length, 2, "one leader per trade with games since, none for the trade with no games yet");
    // My team keeps only that team's trades
    S.rp.who = "mine"; t.equal((text(RP.screen(S, H)).match(/weeks? since|no games since/g) || []).length, 2, "Bee is in two of the three trades"); S.rp.who = "all";
    // a week's scores still loading: says it's adding up, shows no partial totals; a failed read: Try again
    S.intel.scores[2] = { state: "loading" }; t.match(text(RP.screen(S, H)), /Adding up points since each trade…/);
    S.intel.scores[2] = { state: "error" }; t.match(text(RP.screen(S, H)), /Trade results couldn’t be read\. Try again/);
  } finally { delete globalThis.UPS2027; }
  const app = read("app.js");
  t.match(app, /else if \(v === "results"\) \{ S\.rp\.view = v; render\(\); fdTop\(\); ensureTx\(false\); ensurePerformance\(false\); \}/, "the same reads Transactions and Performance make");
});

// Auction value (Keith 2026-12-05): "any auction that occurred before July is the ERA and anything after July or during July into August is the free
// agent auction"; "Those results from July were test results". An ERA win (before July, ET) counts as MFL has it; a July-or-later win counts only when the
// worker finalized that player for that team, and only his last July-or-later win (the test run may have given him to the same team first).
test("Auction value: ERA before July; FA Auction only when finalized and the player's last win; spent, points, per $1K; best first", () => {
  const TX = require(path.join(SRC, "lib/transactions.js"));
  globalThis.UPS2027 = { transactions: TX };
  try {
    const et = (s) => String(Date.parse(s) / 1000);
    const won = (at, fid, pid, price) => ({ type: "AUCTION_WON", timestamp: et(at), franchise: fid, transaction: pid + "|" + price + "|" });
    const raw = { transactions: { transaction: [
      won("2026-05-27T20:00:00-04:00", "0001", "201", 3000),     // ERA: counted as MFL has it
      won("2026-06-30T23:30:00-04:00", "0001", "202", 1000),     // still June in ET: ERA
      won("2026-07-16T13:47:00-04:00", "0002", "301", 4000),     // test run, re-won by another team: not counted
      won("2026-07-17T16:19:00-04:00", "0001", "302", 12000),    // test run, then won for real by the same team: counted once, the real price
      won("2026-07-16T12:38:00-04:00", "0002", "303", 1000),     // test run, never finalized: not counted
      won("2026-07-27T21:00:00-04:00", "0002", "301", 88000),
      won("2026-07-28T21:00:00-04:00", "0001", "302", 13000),
      won("2026-08-02T21:00:00-04:00", "0003", "304", 5000)] } };
    const faa = [{ pid: "301", fid: "0002", k: 88 }, { pid: "302", fid: "0001", k: 13 }, { pid: "304", fid: "0003", k: 5 }];
    const ytd = { "201": 40, "202": 0, "301": 280, "302": 50.5, "303": 99, "304": 100 };
    const teams = [{ id: "0001", name: "Ace" }, { id: "0002", name: "Bee" }, { id: "0003", name: "Cee" }];
    const byId = { "201": { name: "Era One" }, "202": { name: "Era Two" }, "301": { name: "Big Star" }, "302": { name: "Mid Guy" }, "303": { name: "Test Only" }, "304": { name: "Value Buy" } };
    const S = { model: { season: 2026, week: 13, teams, byId }, me: { signedIn: true, fid: "0003" }, flags: { rpauc0001: true }, tx: TX.fresh(), fd: {},
      lgd: { tx: { state: "ok", data: raw } }, intel: { ytd: { state: "ok", data: { scores: ytd } } }, rp: { view: "auction", who: "all", lc: { state: "idle" }, auc: { state: "ok", data: { ok: true, faa } } } };
    const h = RP.screen(S, H), tx = text(h);
    t.match(tx, /^‹ Auction value 2026 season · points to date 3 FA Auction 2 Expired Rookie Auction \$110K spent Team Spent Points Per \$1K/);
    // per $1K: Cee 100/5 = 20.0; Ace (3+1+13 = $17K, 90.5 pts) = 5.3; Bee 280/88 = 3.2
    t.match(tx, /Cee Yours 1 FA · 0 ERA · Best: Value Buy \$5K \$5K 100\.0 20\.0 Ace 1 FA · 2 ERA · Best: Mid Guy \$13K \$17K 90\.5 5\.3/);
    t.match(tx, /Mid Guy · \$13K · 50\.5 pts Era One \(ERA\) · \$3K · 40\.0 pts Era Two \(ERA\) · \$1K · 0\.0 pts Bee 1 FA · 0 ERA · Best: Big Star \$88K \$88K 280\.0 3\.2/);
    t.doesNotMatch(tx, /Test Only|\$4K|\$12K/, "the July test run never counts");
    S.rp.auc = { state: "error" }; t.match(text(RP.screen(S, H)), /Auction value couldn’t be read\. Try again/, "no finalized list: nothing counted, never every MFL row");
    S.rp.auc = { state: "loading" }; t.match(text(RP.screen(S, H)), /Loading auction results…/);
  } finally { delete globalThis.UPS2027; }
  const data = read("lib/data.js");
  t.match(data, /\{ path: "\/api\/auction-results", query: \["L", "YEAR"\] \}/, "the request rules allow the read");
});

test("Wiring: four tabs stay; Reports opens only from an icon in every heading, only where it ships; one read of /api/lineup-check", () => {
  const views = read("lib/views.js"), app = read("app.js"), data = read("lib/data.js"), css = read("styles.css");
  t.doesNotMatch(views, /REPORTS_NAV|bar5|"reports", "Reports"/, "no 5th tab (Keith: 'Let's keep it 4')");
  t.equal((views.match(/^    \["(home|team|market|league)", /gm) || []).length, 4, "the four tabs");
  t.match(views, /\(RP_ON \? '<button class="ib" data-act="rpshow" aria-label="Reports">' \+ RP_ICON \+ "<\/button>" : ""\)/, "an icon in every heading");
  t.match(views, /RP_ON = !!S\.rpUi && !!S\.rp && !on && !!S\.model;/);
  t.match(views, /if \(RP_ON && S\.rp\.open\) screen = S\.rpUi\.screen\(S, \{ header: header, scroller: scroller, irBadge: R\.irBadge \}\);/);
  t.doesNotMatch(views, /rbrow" data-act="rpshow"/, "no Reports row in Settings (Keith: 'I don't like duplicating')");
  t.equal((views.match(/data-act="rpshow"/g) || []).length, 1, "one way in: the heading icon");
  t.match(app, /else if \(act === "rpshow" && S\.rp\) \{ S\.rp\.open = true; S\.rp\.view = "hub";.*ensureReports\(false\); \}/);
  t.match(app, /if \(S\.fd\) S\.fd\.open = false; if \(S\.rp\) S\.rp\.open = false; render\(\);/, "a tab tap closes Reports");
  t.match(app, /S\.rpUi = S\.submitMode && U\.reports \? U\.reports : null;/);
  t.match(data, /lineupCheck: base \+ "\/api\/lineup-check\?" \+ q\(\{ L: L, YEAR: Y \}\)/);
  t.doesNotMatch(css, /bar5/);
  t.doesNotMatch(read("lib/reports.js"), /fetch\(|XMLHttpRequest|localStorage/, "no network or storage code");
  // the page's own request rules must allow the read (a live review found it refused before the network: "Couldn't load the lineup check")
  t.match(data, /\{ path: "\/api\/lineup-check", query: \["L", "YEAR"\] \}/);
  const D = require(path.join(SRC, "lib/data.js"));
  const cfgL = { workerBase: "https://w.example", leagueId: "74598", season: 2026, projections: "mfl" };
  const u = D.createLoader(cfgL, async () => { throw new Error("no network in this test"); }).urls.lineupCheck;
  t.equal(u, "https://w.example/api/lineup-check?L=74598&YEAR=2026");
  t.equal(D.check(u, cfgL.workerBase, D.rulesFor(cfgL)).ok, true, "the live targets' request rules allow it");
  // Contract limits' MYMs used: one read, allowed by the same rules, fetched only when Contract limits opens (and on its retry)
  const um = D.createLoader(cfgL, async () => { throw new Error("no network in this test"); }).urls.mymUsed;
  t.equal(um, "https://w.example/api/mym-used?L=74598&YEAR=2026");
  t.equal(D.check(um, cfgL.workerBase, D.rulesFor(cfgL)).ok, true, "the request rules allow the MYM read");
  t.match(app, /else if \(v === "cap" \|\| v === "limits"\) \{ S\.rp\.view = v; render\(\); fdTop\(\); if \(v === "limits"\) ensureMymUsed\(false\); \}/);
  t.match(app, /act === "rpretry" && S\.rp\) \{ if \(S\.rp\.view === "limits"\) ensureMymUsed\(true\); else if \(S\.rp\.view === "trades"\) ensureTx\(true\); else if \(S\.rp\.view === "results"\) \{ ensureTx\(true\); ensurePerformance\(true\); \} else if \(S\.rp\.view === "auction"\) \{ ensureTx\(true\); ensureFind\(true\); ensureAuction\(true\); \} else ensureReports\(true\); \}/);
});

await run("mobile2027_reports");
