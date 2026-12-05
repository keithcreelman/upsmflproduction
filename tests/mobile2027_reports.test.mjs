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

test("The hub (Keith 2026-12-05): Current Status and Activity & Records; the This week alert on top; planned reports can't be opened", () => {
  const S = S0({ state: "ok", data: WK }); S.rp.view = "hub";
  const h = RP.screen(S, H), tx = text(h);
  t.deepEqual(RP.GROUPS.map((g) => g.name), ["Current Status", "Activity & Records"]);
  t.match(tx, /^‹ Reports Week 13 · 2026 season This week 3 lineups at risk Current Status Lineup check Is my lineup legal\? Who’s hurt\? ›/);
  t.match(h, /data-act="rpclose" aria-label="Close Reports"/, "the hub closes back to the screen it was opened from");
  t.equal((h.match(/data-act="rpopen"/g) || []).length, 8, "the This week tile and Lineup check, Cap room, Contract limits, Roster activity, Trade activity, Trade results, Auction value");
  t.match(tx, /Cap room Who has space\? Who’s at a roster limit\? › Contract limits Loaded, 3-year and MYMs against the limits › Activity & Records · seasons or dates Roster activity Pickups, blind-bid wins and what they cost › Trade activity Who’s dealing, with whom, and what moved ›/);
  t.match(tx, /Trade results Points while rostered, each side › Auction value What each buy scored for the team that won it › Champions & records Titles, finishes and records Planned Eras How the league has changed Planned$/);
  t.equal((h.match(/rpplan" aria-disabled="true"/g) || []).length, 2, "planned rows are not buttons (Champions & records, Eras)");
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
  t.match(h, /data-act="rpcapt" data-fid="0003"/, "a row opens that team's cap breakdown, inside Reports");
  t.match(tx, /Tap a team for its cap breakdown\./);
  // the breakdown: the Contracts screen's own cap card with Breakdown open, roster counts, View team; Back returns to Cap room where it was
  globalThis.UPS2027 = { tabviews: { capCard: (S2, t2) => "<div>CAPCARD " + t2.name + " bd=" + (S2.ct && S2.ct.bd) + " allteams=" + !!S2.cxUi + " season=" + S2.model.season + "</div>" } };
  try {
    S.rp.view = "capteam"; S.rp.capFid = "0010"; S.cxUi = {};
    const h2 = RP.screen(S, H), tx2 = text(h2);
    t.match(tx2, /^‹ Thin 2026 · cap breakdown CAPCARD Thin bd=true allteams=false season=2026 Active 27 \/ 30 IR 1 Taxi 1 View team ›$/, "Breakdown open, no All teams link inside Reports");
    t.match(h2, /data-act="rpcapback" aria-label="Back to Cap room"/);
    t.match(h2, /data-act="rpteam" data-fid="0010">View team ›/, "View team goes to the regular team page");
    t.equal(S.cxUi && typeof S.cxUi, "object", "the app's own state is untouched");
    S.rp.capFid = "9999";
    t.match(text(RP.screen(S, H)), /The cap breakdown isn’t available\./);
  } finally { delete globalThis.UPS2027; }
  t.match(h, /data-act="rulesopen" data-v="salary-cap"/, "rules behind a link, not paragraphs");
  t.equal((tx.match(/§/g) || []).length, 0);
  const app = read("app.js");
  t.match(app, /act === "rpteam" && S\.rp\) \{ S\.rp\.open = false; S\.teamId = el\.getAttribute\("data-fid"\);[^\n]*S\.tab = "team"/, "a tap closes Reports and opens the team");
  t.match(app, /act === "rpcapt" && S\.rp\) \{ var sc2 = document\.getElementById\("scroll"\); S\.rp\.capScroll = sc2 \? sc2\.scrollTop : 0;/);
  t.match(app, /act === "rpcapback" && S\.rp\) \{ S\.rp\.view = "cap"; render\(\); var sc3 = document\.getElementById\("scroll"\); if \(sc3\) sc3\.scrollTop = S\.rp\.capScroll \|\| 0; \}/, "Back restores Cap room's scroll");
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
    t.match(tx, /Five Loaded At 5 loaded · no more 5 \/5 2 \/6 … 2026 cap space — 2027 committed \$78K Loaded P1 \(Back\) , P2 \(Back\) , P3 \(Front\) , P4 \(Front\) , P5 \(Front\) 3-year P1, P2 Six/);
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
// Activity & Records fixtures: MFL's transactions export as sent; the clock fixed at Sat Dec 5 2026 noon ET
const NOW = Date.UTC(2026, 11, 5, 17) * 1;
const ts = (y, mo, d) => String(Date.UTC(y, mo - 1, d, 17) / 1000);   // noon ET that day
const ACT_TEAMS = [{ id: "0001", name: "Dealer" }, { id: "0002", name: "Partner" }, { id: "0003", name: "Picker" }, { id: "0004", name: "Quiet" }, { id: "0005", name: "Third" }];
const tr = (at, f1, f2, g1, g2, c) => ({ type: "TRADE", timestamp: at, franchise: f1, franchise2: f2, franchise1_gave_up: g1, franchise2_gave_up: g2, comments: c || "" });
const ACT_RAW = { transactions: { transaction: [
  { type: "FREE_AGENT", timestamp: ts(2026, 3, 7), franchise: "0004", transaction: "13999,|" },               // before the real auction
  tr(ts(2026, 3, 27), "0001", "0002", "13001,FP_0001_2027_1,", "13002,13003,BB_5000,", "owner remark"),
  tr(ts(2026, 9, 2), "0001", "0002", "13004,", "FP_0002_2027_3,"),
  tr(ts(2026, 10, 14), "0003", "0001", "DP_0_3,", "13005,"),
  tr(ts(2026, 11, 2), "0001", "0005", "13006,", "13007,"),
  tr(ts(2026, 11, 3), "0005", "0001", "13008,", "13009,"),
  { type: "AUCTION_WON", timestamp: ts(2026, 7, 16), franchise: "0003", transaction: "14100|4000|" },       // test run: never a pickup
  { type: "AUCTION_WON", timestamp: ts(2026, 7, 27), franchise: "0003", transaction: "14101|9000|" },
  { type: "BBID_WAIVER", timestamp: ts(2026, 8, 20), franchise: "0003", transaction: "14001,|12500|14002," },
  { type: "BBID_WAIVER", timestamp: ts(2026, 9, 9), franchise: "0003", transaction: "14004,|4000|" },
  { type: "BBID_WAIVER", timestamp: ts(2026, 9, 9), franchise: "0001", transaction: "14005,|1000|14006," },
  { type: "FREE_AGENT", timestamp: ts(2026, 10, 1), franchise: "0004", transaction: "14003,|14007," },
  { type: "FREE_AGENT", timestamp: ts(2026, 10, 2), franchise: "0004", transaction: "|14003," },                // a drop alone
  { type: "IR", timestamp: ts(2026, 10, 3), franchise: "0004", deactivated: "14003," }] } };
const actS = (view, extra) => Object.assign({ model: { season: 2026, week: 13, teams: ACT_TEAMS, byId: { "13002": { id: "13002", name: "Ray Two", pos: "WR", nflTeam: "KCC" } } }, nowMs: NOW, me: { signedIn: true, fid: "0002" }, flags: {}, tx: { f: "all", fid: "" }, lgd: { tx: { state: "ok", data: ACT_RAW } }, rp: { view, who: "all", lc: { state: "idle" } } }, extra || {});
const withLibs = (fn) => { globalThis.UPS2027 = { transactions: require(path.join(SRC, "lib/transactions.js")), trades: { tokenLabel: (S, tok) => /^BB_(\d+)/.test(tok) ? "$" + (Number(/^BB_(\d+)/.exec(tok)[1]) / 1000) + "K cap" : /^FP_/.test(tok) ? "2027 R" + tok.slice(-1) : tok } }; try { fn(); } finally { delete globalThis.UPS2027; } };

test("Report filter: Seasons (checkboxes) or Custom dates (From / To), limited to the read's coverage; defaults; exact selection shown", () => withLibs(() => {
  const S = actS("trades");
  let tx = text(RP.screen(S, H));
  t.match(tx, /^‹ Trade activity Season 2026 Trades Season 2026 · default ›/, "Trade activity defaults to the league season, said exactly");
  S.rp.view = "roster";
  tx = text(RP.screen(S, H));
  t.equal(RP.AUCTION_START["2026"], "2026-07-25", "the real FA Auction's first nomination, after the Jul 14-17 test run");
  t.match(tx, /^‹ Roster activity Jul 25 – Dec 5, 2026 Pickups Jul 25 – Dec 5, 2026 · default ›/, "Roster activity defaults to the real auction's start through today");
  // the sheet: both modes, coverage from the read's first row (Mar 7) through today; only 2026 offered until older seasons are wired in
  S.rp.drOpen = "roster";
  let h = RP.screen(S, H);
  t.match(h, /<div class="rpyrs" hidden>/, "opens on the report's own mode (Custom dates)");
  t.match(h, /<input id="rpfrom" class="mksel" type="date" value="2026-07-25" min="2026-03-07" max="2026-12-05">/);
  t.match(h, /<input id="rpto" class="mksel" type="date" value="2026-12-05" min="2026-03-07" max="2026-12-05">/);
  t.match(text(h), /Covered: Mar 7 – Dec 5, 2026\./);
  t.equal((h.match(/name="rpyr"/g) || []).length, 1, "one season offered: 2026");
  t.match(text(h), /Earlier seasons come with the history data\./);
  t.match(h, /data-act="rpdrok"/); t.match(h, /data-act="rpdrx"/); t.match(h, /data-act="rpdrreset" data-v="roster"/);
  S.rp.fdraft = { mode: "seasons" };
  h = RP.screen(S, H);
  t.match(h, /<div class="rpdrf" hidden>/, "switching to Seasons hides the dates");
  t.match(h, /<input type="checkbox" name="rpyr" value="2026"><span><b>2026<\/b><small class="mu">Mar 7 – Dec 5, 2026<\/small>/);
  // a saved custom range: exact dates, clamped to coverage; the default tag goes away
  S.rp.drOpen = ""; S.rp.fdraft = {}; S.rp.flt = { roster: { mode: "dates", from: "2026-01-01", to: "2026-09-09" } };
  tx = text(RP.screen(S, H));
  t.match(tx, /^‹ Roster activity Mar 7 – Sep 9, 2026 Pickups Mar 7 – Sep 9, 2026 ›/);
  S.rp.flt = { roster: { mode: "dates", from: "2026-09-09", to: "2026-09-09" } };
  t.match(text(RP.screen(S, H)), /^‹ Roster activity Sep 9, 2026 /, "a one-day range");
  S.rp.flt = { roster: { mode: "seasons", years: ["2026"] } };
  t.match(text(RP.screen(S, H)), /^‹ Roster activity Season 2026 Pickups Season 2026 ›/);
  // a known gap the selection touches is flagged as partial (none inside 2026 today)
  RP.KNOWN_GAPS["2026"] = [["2026-03-01", "2026-03-06"]];
  try { t.match(text(RP.screen(S, H)), /Partial · no MFL data Mar 1 – Mar 6, 2026/); } finally { delete RP.KNOWN_GAPS["2026"]; }
  t.doesNotMatch(text(RP.screen(S, H)), /Partial/);
  const app = read("app.js");
  t.match(app, /if \(id && mode === "seasons" && d\.years\.length\) S\.rp\.flt\[id\] = \{ mode: "seasons", years: d\.years \};/, "Seasons needs a year ticked");
  t.match(app, /d\.from <= d\.to \? \{ mode: "dates", from: d\.from, to: d\.to \} : \{ mode: "dates", from: d\.to, to: d\.from \}/, "a reversed pair is swapped");
  t.match(app, /else if \(act === "rpdrreset" && S\.rp\) \{ S\.rp\.flt = S\.rp\.flt \|\| \{\}; delete S\.rp\.flt\[v\];/);
}));

test("Trade activity: trades, shared ranks, every tied partner, players and picks In / Out, cap money; no adds anywhere; a tap opens that team's trades", () => withLibs(() => {
  const S = actS("trades"), h = RP.screen(S, H), tx = text(h);
  t.match(tx, /Season 2026 · default › 5 trades 1 team hasn’t traded Players Picks Team Trades In Out In Out/);
  // Dealer: 5 trades (2 with Partner, 2 with Third, 1 with Picker): partners tied at 2 are both named with the common count
  t.match(tx, /1 Dealer 5 4 5 2 1 Most with Partner, Third \(2 each\) Cap money in \$5K/);
  t.match(tx, /T2 Partner Yours 2 2 2 1 1 Most with Dealer \(2\) Cap money out \$5K/);
  t.match(tx, /T2 Third 2 2 2 0 0 Most with Dealer \(2\)/);
  t.match(tx, /4 Picker 1 1 0 0 1 Most with Dealer/);
  t.match(tx, /5 Quiet 0 0 0 0 0 In = received · Out = sent · T = tied\. Tap a team for its trades\.$/, "a team that hasn't traded: zeros, no tap");
  t.doesNotMatch(tx, /\badds?\b|free-agent|waiver|blind/i, "no adds counts, adds footnote or other moves");
  t.doesNotMatch(tx, /owner remark/, "no comments");
  t.match(h, /data-act="rptt" data-fid="0001"/); t.doesNotMatch(h, /data-act="rptt" data-fid="0004"/);
  // a custom range: only the trades inside it
  S.rp.flt = { trades: { mode: "dates", from: "2026-11-01", to: "2026-11-30" } };
  t.match(text(RP.screen(S, H)), /Nov 1 – Nov 30, 2026 › 2 trades 3 teams haven’t traded .* T1 Dealer 2 2 2 0 0 Most with Third \(2\) T1 Third 2 2 2 0 0 Most with Dealer \(2\) T3 Partner Yours 0 0 0 0 0 T3 Picker/, "ranks recomputed for the range");
  S.lgd.tx = { state: "error" };
  t.match(text(RP.screen(S, H)), /Transactions couldn’t be read\. Try again/);
  S.lgd.tx = null;
  t.match(text(RP.screen(S, H)), /Loading transactions…/);
}));

test("Trade activity › a team's trades: inside Reports, the same selection, In and Out per trade (players, picks, cap money); Back returns to the same spot", () => withLibs(() => {
  const S = actS("tradeteam"); S.rp.ttFid = "0002";
  const h = RP.screen(S, H), tx = text(h);
  t.match(h, /data-act="rpttback" aria-label="Back to Trade activity"/);
  t.match(tx, /^‹ Partner Season 2026 Trades Season 2026 · default › 2 trades Sep 2, 2026 · with Dealer In Player 13004 Out 2027 R3 Mar 27, 2026 · with Dealer In Player 13001 2027 R1 Out Ray Two WR Player 13003 \$5K cap$/);
  t.doesNotMatch(tx, /owner remark|\badds?\b/i);
  S.rp.flt = { trades: { mode: "dates", from: "2026-10-01", to: "2026-12-05" } };
  t.match(text(RP.screen(S, H)), /No trades in this selection\./);
  const app = read("app.js");
  t.match(app, /act === "rptt" && S\.rp\) \{ var sc0 = document\.getElementById\("scroll"\); S\.rp\.taScroll = sc0 \? sc0\.scrollTop : 0;/);
  t.match(app, /act === "rpttback" && S\.rp\) \{ S\.rp\.drOpen = ""; S\.rp\.view = "trades"; render\(\); var sc1 = document\.getElementById\("scroll"\); if \(sc1\) sc1\.scrollTop = S\.rp\.taScroll \|\| 0; \}/);
  t.doesNotMatch(app, /act === "rptx"/, "no jump out to League › Transactions");
}));

test("Roster activity: pickups since the real auction, average cost ($1K free agent, winning bid for a blind bid), $4K buckets that add up, drops", () => withLibs(() => {
  const S = actS("roster"), tx = text(RP.screen(S, H));
  // since Jul 25: Picker 2 blind bids ($12.5K, $4K), Dealer 1 blind bid ($1K), Quiet 1 free agent; auction wins and the March add are not counted
  t.match(tx, /4 pickups · avg cost \$4\.6K \$18K winning bids 3 at \$4K or less \+ 1 over \$4K = 4 4 drops Team Adds Avg ≤\$4K &gt;\$4K/);
  t.match(tx, /Picker 2 \$8\.3K 1 1 2 blind bid · \$17K winning bids · avg winning bid \$8\.3K · 1 drop Dealer/);
  t.match(tx, /Quiet 1 \$1K 1 0 1 free agent · 2 drops Partner Yours 0 — 0 0 Third 0 — 0 0 Avg/, "zero parts are left out");
  t.match(tx, /Dealer 1 \$1K 1 0 1 blind bid · \$1K winning bids · avg winning bid \$1K · 1 drop Quiet/);
  t.match(tx, /Avg = average pickup cost: \$1K for a free agent, the winning bid for a blind bid\.$/);
  S.rp.flt = { roster: { mode: "seasons", years: ["2026"] } };
  t.match(text(RP.screen(S, H)), /5 pickups · avg cost \$3\.9K .* 4 at \$4K or less \+ 1 over \$4K = 5/, "the whole season adds the March pickup");
}));

test("Trade results: each trade leads with what each side got, then Total, Starter and vs median; a tap opens players, a tap on a player his weeks and medians; Newest or a points sort; a three-team deal is one card; team and date filters together; the week's club decides in-week timing; incomplete and Unknown said", () => {
  const TX = require(path.join(SRC, "lib/transactions.js")), ST = require(path.join(SRC, "lib/standings.js"));   // standings: the position groups
  const day = (mo, d, hr) => Date.UTC(2026, mo - 1, d, hr || 17) / 1000;
  const T1 = { type: "TRADE", timestamp: String(day(9, 16)), franchise: "0001", franchise2: "0002", franchise1_gave_up: "13001,FP_0001_2027_1,BB_5000,", franchise2_gave_up: "13002,13006,", comments: "owner remark" };
  const T2 = { type: "TRADE", timestamp: String(day(9, 22)), franchise: "0003", franchise2: "0001", franchise1_gave_up: "FP_0003_2027_2,", franchise2_gave_up: "13005," };
  const raw = (...more) => ({ transactions: { transaction: [T1, T2].concat(more) } });
  const team = (id, starters, bench) => ({ id, player: starters.map(([pid, sc]) => ({ id: pid, status: "starter", score: sc })).concat(bench.map(([pid, sc]) => ({ id: pid, status: "nonstarter", score: sc }))) });
  const wr = (fr) => ({ state: "ok", data: { weeklyResults: { matchup: fr } } });
  // Third (0005) sets Week 2's pools: WRs 4, 20.1, 30 (+ Ray Two 10.5) and two QBs, one of them in the superflex slot (12, 30); RB 9
  const T5 = team("0005", [["13101", "4"], ["13102", "20.1"], ["13106", "30"], ["13103", "12"], ["13104", "30"], ["13105", "9"]], []);
  const W1 = wr([{ franchise: [team("0001", [["13001", "7"]], [["13005", "1"]]), team("0002", [["13002", "20"]], [])] }]);
  // Week 2: Dealer plays two matchups (counted once); Week 3: 13005 on two rosters
  const W2 = wr([{ franchise: [team("0001", [["13002", "10.5"]], [["13005", "2"]]), team("0002", [["13001", ""]], [])] }, { franchise: [team("0001", [["13002", "10.5"]], [["13005", "2"]]), team("0003", [], [])] }, { franchise: [T5, team("0004", [], [])] }]);
  const w3 = (dealerBench) => wr([{ franchise: [team("0001", [], dealerBench), team("0002", [["13001", "-1.4"]], [])] }, { franchise: [team("0003", [["13005", "4"]], []), team("0005", [["13005", "4"]], [])] }]);
  // KCC plays Thu Sep 17 (Week 2) and Mon Sep 28 (Week 3's last game); NYJ Sun Sep 21
  const g = (mo, d, ...clubs) => ({ kickoff: String(day(mo, d, 21)), teams: clubs.map((id) => ({ id })) });
  const cal = { state: "ok", data: { days: { "1": [g(9, 10, "KCC"), g(9, 14)], "2": [g(9, 17, "KCC"), g(9, 21, "NYJ")], "3": [g(9, 24), g(9, 28, "KCC")] } } };
  const scores = { 1: { state: "ok", data: { scores: { "99999": 1 } } }, 2: { state: "ok", data: { scores: { "13006": 6.4 } } }, 3: { state: "ok", data: { scores: { "13002": 3.2 } } } };
  const rw = (fr) => ({ state: "ok", data: { rosters: { franchise: fr.map(([id, pl]) => ({ id, week: "1", player: pl.map(([pid, st]) => ({ id: pid, status: st })) })) } } });
  const ros = () => ({ 1: rw([["0002", [["13006", "TAXI_SQUAD"], ["13002", "ROSTER"]]]]), 2: rw([["0001", [["13006", "TAXI_SQUAD"], ["13002", "ROSTER"]]]]), 3: rw([["0001", [["13006", "TAXI_SQUAD"]]]]) });
  const P = (id, name, pos, nflTeam) => ({ id, name, pos, nflTeam });
  const BY = () => ({ "13001": P("13001", "Al One", "RB", "BUF"), "13002": P("13002", "Ray Two", "WR", "KCC"), "13005": P("13005", "Five Guy", "WR", "DAL"), "13006": P("13006", "Six Kay", "TE", "NYJ"),
    "13101": P("13101", "W One", "WR", "MIA"), "13102": P("13102", "W Two", "WR", "MIA"), "13106": P("13106", "W Six", "WR", "MIA"), "13103": P("13103", "Q One", "QB", "MIA"), "13104": P("13104", "Q Two", "QB", "MIA"), "13105": P("13105", "R Five", "RB", "MIA") });
  // each player's NFL club by week, from the NFL box scores (lib/boxlog.js shape)
  const box = (wk) => ({ state: "ok", data: { weeks: Object.fromEntries(Object.entries(wk).map(([w, c]) => [w, { box: { team: c } }])) } });
  const BOX = () => ({ "13001": box({ 1: "BUF", 2: "BUF", 3: "BUF" }), "13002": box({ 1: "KCC", 2: "KCC", 3: "KCC" }), "13005": box({ 1: "DAL", 2: "DAL", 3: "DAL" }), "13006": box({ 1: "NYJ", 2: "NYJ", 3: "NYJ" }) });
  const mk = (tx, dealerBench) => ({ model: { season: 2026, week: 4, teams: ACT_TEAMS, byId: BY() }, nowMs: NOW, me: { signedIn: true, fid: "0002" }, flags: {}, tx: { f: "all", fid: "" },
    lgd: { tx: { state: "ok", data: tx || raw() } }, intel: { cal, players: { state: "ok" }, wk: { 1: W1, 2: W2, 3: w3(dealerBench || [["13002", ""]]) }, scores: { ...scores }, ros: ros(), box: BOX() }, rp: { view: "results", who: "all", lc: { state: "idle" } } });
  const K1 = day(9, 16) + ":0001:0002", RAY = K1 + ":0001:13002", AL = K1 + ":0002:13001";
  const open = (S, ...keys) => { S.rp.ex = Object.fromEntries(keys.map((k) => [k, true])); return S; };
  globalThis.UPS2027 = { standings: ST, transactions: TX, tabviews: { completion: () => ({ state: "ok", week: 3 }) }, trades: { tokenLabel: (S, tok) => /^BB_/.test(tok) ? "$5K cap" : "2027 R" + tok.slice(-1) } };
  try {
    // collapsed by default: the date, both teams, each side's Starter points and the sum of its starts against the median; no player names
    let S = mk(), h = RP.screen(S, H), tx = text(h);
    t.match(tx, /^‹ Trade results Season 2026 Trades made Season 2026 · default › Team All teams Dealer Partner \(you\) Picker Quiet Third Sort Newest Total points Starter points Points vs median 2 trades Points through Week 3 · Mon, Sep 28 Sep 22, 2026 Details ▸ /);
    t.match(tx, /Sep 22, 2026 Details ▸ Picker gets F\. Guy WR incomplete Total 0\.0 · Starter 0\.0 · no starts Dealer gets 2027 R2 Total 0\.0 · Starter 0\.0 · no starts Sep 16, 2026 Details ▸ Dealer gets R\. Two WR · S\. Kay TE Total 20\.1 · Starter 10\.5 · −4\.8 vs median Partner Yours gets A\. One RB · 2027 R1 · \$5K cap Total −1\.4 · Starter −1\.4 · −4\.5 vs median Total = /);
    t.doesNotMatch(tx, /Ray Two|Al One|Per start|Bench \d|Wk \d|Hindsight [+−]|owner remark/, "the trade first; each player's weeks wait for a tap");
    t.equal((h.match(/data-act="rpex"/g) || []).length, 2, "one tap per trade");
    t.match(tx, /Total = all points while rostered; Starter = points that counted\. vs median = each start minus that week’s median UPS starter at his position; 4\/5 = one start couldn’t be checked\.$/);
    t.doesNotMatch(tx, /Hindsight/, "hindsight removed (Keith 2026-12-05)");
    // a trade opened: both sides (Total, Starter, vs median, Bench / IR/Taxi), one compact row per player, picks and cap money listed but not scored
    tx = text(RP.screen(open(mk(), K1), H));
    t.match(tx, /Sep 16, 2026 ▾ Close Dealer · Total 20\.1 · Starter 10\.5 · −4\.8 vs median Bench 3\.2 · IR\/Taxi 6\.4 Ray Two WR 1 start 10\.5 −4\.8 ▸ Six Kay TE No starts ▸ Partner · Total −1\.4 · Starter −1\.4 · −4\.5 vs median Bench 0\.0 Al One RB 2 starts −1\.4 −4\.5 ▸ Also: 2027 R1 · \$5K cap \(not scored\)/);
    t.doesNotMatch(tx, /owner remark|\badds?\b|waiver|free agent|blind bid|dropped/i, "only what changed hands");
    // a player opened: per start, Bench, IR/Taxi, Total; each week; each start against that week's median (pool size shown)
    // Week 2 WR pool = 4, 10.5, 20.1, 30 → median (10.5 + 20.1) / 2 = 15.3; Ray's 10.5 → −4.8
    S = mk(); tx = text(RP.screen(open(S, K1, RAY, AL), H));
    t.match(tx, /Ray Two WR 1 start 10\.5 −4\.8 ▾ Per start 10\.5 · Bench 3\.2 \(1 wk\) · Total 13\.7 Wk 2 Start 10\.5 median 15\.3 \(4 WR\) · −4\.8 Wk 3 Bench 3\.2 Player card ›/);
    // zeros and negatives count; a blank with verified scoring is 0
    t.match(tx, /Al One RB 2 starts −1\.4 −4\.5 ▾ Per start −0\.7 · Total −1\.4 · 1 no points recorded Wk 2 Start 0\.0 median 4\.5 \(2 RB\) · −4\.5 Wk 3 Start −1\.4 median −1\.4 \(1 RB\) · ±0\.0 Player card ›/);
    t.equal(S.rp.boxNeed.join(), "", "opening a player reads nothing more: no move inside a week");
    // a week whose pool has a starter with no known position: not benchmarked, shown as coverage (0/1, 1/2), never as 0
    S = mk(); delete S.model.byId["13105"];
    tx = text(RP.screen(open(S, K1, RAY), H));
    t.match(tx, /Dealer · Total 20\.1 · Starter 10\.5 · — 0\/1 vs median .* Ray Two WR 1 start 10\.5 — 0\/1 ▾ .* Wk 2 Start 10\.5 median not verified Wk 3/);
    t.match(tx, /Partner · Total −1\.4 · Starter −1\.4 · ±0\.0 1\/2 vs median/);
    // sorts (Keith 2026-12-05): Newest by default; Total, Starter or Points vs median after the filters. All teams: by each trade's highest side, ▲ on
    // that side. One team: by that team's side. No benchmarked starts: last.
    const order = (S) => [...RP.screen(S, H).matchAll(/data-act="rpex" data-v="(\d+):/g)].map((m) => m[1]).join();
    S = mk(); t.equal(order(S), [day(9, 22), day(9, 16)].join(), "Newest first by default");
    t.match(RP.screen(S, H), /<option value="new" selected>Newest<\/option><option value="total">Total points<\/option><option value="starter">Starter points<\/option><option value="vsmed">Points vs median<\/option>/);
    S = mk(); S.rp.rtSort = "total"; h = RP.screen(S, H);
    t.equal(order(S), [day(9, 16), day(9, 22)].join()); t.match(text(h), /Points so far: older trades have had more weeks to add up\. Sorted by each trade’s highest side; ▲ marks it\./);
    t.match(text(h), /Sep 16, 2026 Details ▸ ▲ Dealer gets R\. Two WR/, "Dealer's 20.1 set the order");
    S = mk(); S.rp.rtSort = "vsmed"; h = RP.screen(S, H);
    t.equal(order(S), [day(9, 16), day(9, 22)].join()); t.match(text(h), /Dealer gets R\. Two WR .* ▲ Partner Yours gets A\. One RB/, "Partner's −4.5 beats Dealer's −4.8"); t.match(text(h), /Trades with no benchmarked starts are last\./);
    S = mk(); S.rp.rtSort = "starter"; S.rp.rtFid = "0001"; h = RP.screen(S, H);
    t.equal(order(S), [day(9, 16), day(9, 22)].join()); t.match(text(h), /Sorted by Dealer’s side\./); t.doesNotMatch(text(h), /▲/);
    // a three-team deal: the engine stamps every leg "[Commish-processed: 3-way] 3-way <deal id> …" = one card, counted once, under each team
    const DID = "72cea017-d8ca-485b-8089-4122e5dc117a", tag = (id, rest) => "[Commish-processed: 3-way] 3-way " + id + " " + rest;
    const L3 = [{ type: "TRADE", timestamp: String(day(9, 23, 12)), franchise: "0003", franchise2: "0004", franchise1_gave_up: "13201,", franchise2_gave_up: "", comments: tag(DID, "A->B (pairwise)") },
      { type: "TRADE", timestamp: String(day(9, 23, 12) + 1), franchise: "0004", franchise2: "0005", franchise1_gave_up: "13202,", franchise2_gave_up: "", comments: tag(DID, "B->C (pairwise)") },
      { type: "TRADE", timestamp: String(day(9, 23, 12) + 1), franchise: "0005", franchise2: "0003", franchise1_gave_up: "FP_0005_2027_1,", franchise2_gave_up: "", comments: tag(DID.toUpperCase(), "C->A (pairwise)") }];
    const three = (legs) => { const S = mk(raw(...legs)); S.model.byId["13201"] = P("13201", "Kay Pick", "PK", "MIA"); S.model.byId["13202"] = P("13202", "Pun Ter", "PN", "MIA");
      S.intel.wk[3] = wr([{ franchise: [team("0001", [], [["13002", ""]]), team("0002", [["13001", "-1.4"]], [])] }, { franchise: [team("0003", [["13005", "4"]], []), team("0005", [["13005", "4"], ["13202", "6"]], [])] }, { franchise: [team("0004", [["13201", "8"]], [])] }]); return S; };
    S = three(L3); tx = text(RP.screen(S, H));
    t.match(tx, / 3 trades Points through Week 3 .* Sep 23, 2026 · three-team Details ▸ Picker gets 2027 R1 from Third sends K\. Pick K to Quiet Total 0\.0 · Starter 0\.0 · no starts Quiet gets K\. Pick K from Picker sends P\. Ter P to Third Total 8\.0 · Starter 8\.0 · ±0\.0 vs median Third gets P\. Ter P from Quiet sends 2027 R1 to Picker Total 6\.0 · Starter 6\.0 · ±0\.0 vs median Sep 22, 2026/);
    ["0003", "0004", "0005"].forEach((f) => { const S2 = three(L3); S2.rp.rtFid = f; t.match(text(RP.screen(S2, H)), /Sep 23, 2026 · three-team Details ▸ Picker .* Quiet .* Third /, "under " + f + "'s filter"); });
    S = three(L3); S.rp.rtFid = "0004"; t.match(text(RP.screen(S, H)), / 1 trade Points/, "counted once");
    tx = text(RP.screen(open(three(L3), day(9, 23, 12) + ":0003:0004:0005"), H));
    t.match(tx, /Quiet · Total 8\.0 · Starter 8\.0 · ±0\.0 vs median Bench 0\.0 sends P\. Ter P to Third Kay Pick K 1 start from Picker 8\.0 ±0\.0 ▸/);
    // legs the records can't link (two one-sided rows 40 seconds apart, no third leg): separate cards, as MFL lists them
    const gap = [{ type: "TRADE", timestamp: String(day(9, 23, 12)), franchise: "0004", franchise2: "0003", franchise1_gave_up: "", franchise2_gave_up: "FP_0003_2028_4," },
      { type: "TRADE", timestamp: String(day(9, 23, 12) + 40), franchise: "0004", franchise2: "0005", franchise1_gave_up: "", franchise2_gave_up: "FP_0005_2028_4," }];
    tx = text(RP.screen(mk(raw(...gap)), H));
    t.match(tx, / 4 trades /); t.doesNotMatch(tx, /three-team/);
    // timing and a triangle never link legs on their own: the same three rows with no deal id, an owner's own comment, or a staged 2-way stamp
    const strip = (c) => L3.map((x) => Object.assign({}, x, { comments: c }));
    [strip(""), strip("3-way with " + DID), strip("[Commish-processed: 3-way] staged 2-way " + DID)].forEach((legs, k) => {
      tx = text(RP.screen(three(legs), H)); t.match(tx, / 5 trades /, "unlinked " + k); t.doesNotMatch(tx, /three-team/, "unlinked " + k); });
    // two legs with different deal ids stay apart; the engine's two-trade ring (hub A: A<->B, A<->C) with one id is one three-team card
    tx = text(RP.screen(three([L3[0], Object.assign({}, L3[1], { comments: tag("00000000-0000-4000-8000-000000000000", "B->C") })]), H)); t.match(tx, / 4 trades /); t.doesNotMatch(tx, /three-team/);
    const hub = [L3[0], { type: "TRADE", timestamp: String(day(9, 23, 12) + 2), franchise: "0003", franchise2: "0005", franchise1_gave_up: "", franchise2_gave_up: "13202,", comments: tag(DID, "A<->C (hub)") }];
    tx = text(RP.screen(three(hub), H)); t.match(tx, / 3 trades .* Sep 23, 2026 · three-team Details ▸ Picker gets P\. Ter P from Third sends K\. Pick K to Quiet .* Quiet gets K\. Pick K from Picker .* Third gets nothing sends P\. Ter P to Picker/);
    // a trade inside a week: his club THAT week decides (NFL box score). Traded Fri Sep 18: KCC played Thu, so Week 2 stays with Partner
    const mid = () => mk({ transactions: { transaction: [Object.assign({}, T1, { timestamp: String(day(9, 18)) }), T2] } });
    t.match(text(RP.screen(mid(), H)), /Sep 18, 2026 Details ▸ Dealer gets R\. Two WR · S\. Kay TE Total 9\.6 · Starter 0\.0 · no starts Partner/);
    // the same trade when he played for NYJ that week (Sun Sep 21): Week 2 is Dealer's
    S = mid(); S.intel.box["13002"] = box({ 1: "KCC", 2: "NYJ", 3: "KCC" });
    t.match(text(RP.screen(S, H)), /Sep 18, 2026 Details ▸ Dealer gets R\. Two WR · S\. Kay TE Total 20\.1 · Starter 10\.5 · −4\.8 vs median Partner/);
    // no box that week: the weeks either side decide when they agree; disagreeing or unreadable = Unknown and incomplete; not read yet = checking…
    S = mid(); S.intel.box["13002"] = box({ 1: "KCC", 3: "KCC" });
    t.match(text(RP.screen(S, H)), /Sep 18, 2026 Details ▸ Dealer gets R\. Two WR · S\. Kay TE Total 9\.6 · Starter 0\.0 · no starts Partner/);
    S = mid(); S.intel.box["13002"] = box({ 1: "KCC", 3: "NYJ" });
    t.match(text(RP.screen(open(S, day(9, 18) + ":0001:0002", day(9, 18) + ":0001:0002:0001:13002"), H)), /Dealer · Total 9\.6 · Starter 0\.0 Bench 3\.2 · IR\/Taxi 6\.4 · incomplete Ray Two WR No starts ▾ Bench 3\.2 \(1 wk\) · Total 3\.2 · Unknown: Week 2/);
    S = mid(); S.intel.box["13002"] = { state: "error" };
    t.match(text(RP.screen(S, H)), /Sep 18, 2026 Details ▸ Dealer gets R\. Two WR · S\. Kay TE incomplete Total 9\.6 · Starter 0\.0 · no starts/);
    S = mid(); delete S.intel.box["13002"];
    t.match(text(RP.screen(S, H)), /Sep 18, 2026 Details ▸ Dealer gets R\. Two WR · S\. Kay TE checking… Total 9\.6 · Starter 0\.0 · no starts/); t.equal(S.rp.boxNeed.join(), "13002");
    // no points recorded that week (a blank on MFL's results, none in its scores): no stint can gain any, so an unreadable club doesn't make it Unknown
    S = mid(); S.intel.box["13001"] = { state: "error" };
    t.match(text(RP.screen(S, H)), /Partner Yours gets A\. One RB · 2027 R1 · \$5K cap Total −1\.4 · Starter −1\.4 · −4\.5 vs median Total =/);
    // let go after the week's last game: MFL's week-end roster no longer lists him, but his Week 3 points stay in this stint (Bench: not counted)
    S = mk(raw({ type: "FREE_AGENT", timestamp: String(day(9, 28, 23)), franchise: "0001", transaction: "|13002," }), [["13005", "0"]]);
    t.match(text(RP.screen(open(S, K1), H)), /Dealer · Total 20\.1 · Starter 10\.5 · −4\.8 vs median Bench 3\.2 · IR\/Taxi 6\.4/);
    // let go before his game (Fri Sep 25; KCC plays Mon Sep 28), reclaimed Sat: his Week 3 points are the reclaim's
    S = mk(raw({ type: "BBID_WAIVER", timestamp: String(day(9, 25, 12)), franchise: "0001", transaction: "13999,|4000|13002," }, { type: "BBID_WAIVER", timestamp: String(day(9, 26, 12)), franchise: "0001", transaction: "13002,|1000|13999," }));
    tx = text(RP.screen(open(S, K1), H));
    t.match(tx, /Dealer · Total 16\.9 · Starter 10\.5 · −4\.8 vs median Bench 0\.0 · IR\/Taxi 6\.4/); t.match(tx, / 2 trades Points/, "the drop and reclaim are not trades");
    // a trade away ends it too
    S = mk(raw({ type: "TRADE", timestamp: String(day(9, 23, 12)), franchise: "0001", franchise2: "0003", franchise1_gave_up: "13002,", franchise2_gave_up: "FP_0003_2028_3," }));
    t.match(text(RP.screen(open(S, K1), H)), /Sep 16, 2026 ▾ Close Dealer · Total 16\.9 · Starter 10\.5 · −4\.8 vs median Bench 0\.0 · IR\/Taxi 6\.4/);
    // unreadable or empty scoring for a week: Unknown, never 0
    S = mk(); S.intel.scores[3] = { state: "error" };
    t.match(text(RP.screen(open(S, K1, RAY), H)), /Dealer · Total 16\.9 · Starter 10\.5 · −4\.8 vs median Bench 0\.0 · IR\/Taxi 6\.4 · incomplete Ray Two WR .* Unknown: Week 3/);
    // two rosters: flagged for review, not counted
    t.match(text(RP.screen(open(mk(), day(9, 22) + ":0003:0001", day(9, 22) + ":0003:0001:0003:13005"), H)), /Picker · Total 0\.0 · Starter 0\.0 Bench 0\.0 · incomplete Five Guy WR — ▾ Review: on two rosters in Week 3/);
    // the team filter: only that team's trades, both sides shown; with the date filter; the count follows both
    S = mk(); S.rp.rtFid = "0003"; h = RP.screen(S, H);
    t.match(text(h), /› Team All teams .* 1 trade Points through Week 3 .* Sep 22, 2026 Details ▸ Picker gets F\. Guy WR incomplete Total 0\.0 · Starter 0\.0 · no starts Dealer gets 2027 R2 Total 0\.0 · Starter 0\.0 · no starts Total =/); t.match(h, /<option value="0003" selected>Picker<\/option>/);
    S = mk(); S.rp.rtFid = "0002"; t.match(text(RP.screen(S, H)), /1 trade .* Sep 16, 2026 Details ▸ Dealer gets R\. Two WR · S\. Kay TE Total 20\.1 · Starter 10\.5 · −4\.8 vs median Partner Yours gets A\. One RB · 2027 R1 · \$5K cap Total −1\.4 · Starter −1\.4 · −4\.5 vs median Total =/);
    S = mk(); S.rp.rtFid = "0001"; t.match(text(RP.screen(S, H)), /› Team .* 2 trades/);
    S.rp.flt = { results: { mode: "dates", from: "2026-09-20", to: "2026-12-05" } }; t.match(text(RP.screen(S, H)), /Sep 20 – Dec 5, 2026 › Team .* 1 trade Points through Week 3 .* Sep 22, 2026/);
    S.rp.rtFid = "0002"; t.match(text(RP.screen(S, H)), /0 trades .* No trades for Partner in this selection\./);
    // loading and failure
    S = mk(); S.intel.wk[2] = { state: "loading" }; t.match(text(RP.screen(S, H)), /Adding up points while rostered…/);
    S = mk(); S.intel.players = { state: "loading" }; t.match(text(RP.screen(S, H)), /Adding up points while rostered…/, "positions come with the player list");
    S = mk(); S.intel.wk[2] = { state: "error" }; t.match(text(RP.screen(S, H)), /Trade results couldn’t be read\. Try again/);
    S = mk(); S.intel.ros[3] = { state: "loading" }; t.match(text(RP.screen(S, H)), /Adding up points while rostered…/, "waits for the weekly roster status too");
    S = mk(); S.intel.ros[3] = { state: "error" }; t.match(text(RP.screen(S, H)), /Trade results couldn’t be read\. Try again/);
    S = mk(); globalThis.UPS2027.tabviews.completion = () => ({ state: "none" }); t.match(text(RP.screen(S, H)), /No week is finalized yet\./);
  } finally { delete globalThis.UPS2027; }
  const app = read("app.js");
  t.match(app, /else if \(act === "rpex" && S\.rp && v\) \{ S\.rp\.ex = S\.rp\.ex \|\| \{\}; S\.rp\.ex\[v\] = !S\.rp\.ex\[v\]; render\(true\); \}/);
  t.match(app, /el\.getAttribute\("data-act"\) === "rptfid"\) \{ S\.rp\.rtFid = String\(el\.value \|\| ""\); render\(true\); return; \}/);
  t.match(app, /if \(S\.rp\) S\.rp\.boxNeed = \[\];[^\n]*\n    appEl\.innerHTML = U\.views\.app\(S\);/);
  t.match(app, /if \(S\.rp && S\.rp\.open && S\.rp\.boxNeed && S\.rp\.boxNeed\.length\) S\.rp\.boxNeed\.forEach\(function \(pid\) \{ ensureBox\(pid, false\); \}\);/, "the same per-player game read as the Breakdown");
  t.match(app, /else if \(v === "results"\) \{ S\.rp\.view = v; render\(\); fdTop\(\); ensureTx\(false\); ensurePerformance\(false\); \}/);
  t.match(app, /if \(S\.rp && S\.rp\.open && \(S\.rp\.view === "results" \|\| S\.rp\.view === "auction"\)\) ensureResultWeeks\(C0\.week, force\);/, "every finalized week's rosters once the cutoff is known (Trade results and Auction value)");
  t.match(app, /else if \(v === "auction"\) \{ S\.rp\.view = v; render\(\); fdTop\(\); ensureTx\(false\); ensurePerformance\(false\); ensureAuction\(false\); \}/);
  t.match(app, /var RV = U\.auctionReview;\n    if \(RV && Array\.isArray\(RV\.wins\)\) \{ S\.rp\.auc = \{ state: "ok", data: RV, at: 0 \}; return; \}/, "the review copy's snapshot, no request");
  t.match(app, /else if \(S\.rp\.view === "auction"\) \{ ensureTx\(true\); ensurePerformance\(true\); ensureAuction\(true\); \}/);

  t.match(app, /else if \(S\.rp\.view === "results"\) \{ ensureTx\(true\); ensurePerformance\(true\); \}/);
  t.match(app, /intelRead\(S\.intel\.ros, x, function \(f\) \{ return loader\.loadRosterWeek\(x, f\); \}/, "each finalized week's roster status");
  t.match(app, /ensureLeague\(\);\n      if \(S\.rp && S\.rp\.open\) ensureRpOpen\(\);/);
  t.match(app, /if \(v === "trades" \|\| v === "tradeteam" \|\| v === "roster" \|\| v === "results" \|\| v === "auction"\) ensureTx\(false\);\n    if \(v === "results" \|\| v === "auction"\) ensurePerformance\(false\);\n    if \(v === "auction"\) ensureAuction\(false\);/);
  const data = read("lib/data.js");
  t.match(data, /rosterWeek: function \(w\) \{ return base \+ "\/api\/mfl-export\?" \+ q\(\{ TYPE: "rosters", L: L, YEAR: Y, JSON: 1, W: w \}\); \}/);
  t.match(data, /\.concat\(\["projectedScores", "transactions", "futureDraftPicks", "rosters"\]\)/, "allowed only where transactions are");
  const DATA = require(path.join(SRC, "lib/data.js"));
  t.equal(DATA.check("https://w.example/api/mfl-export?TYPE=rosters&L=74598&YEAR=2026&JSON=1&W=3", "https://w.example").ok, false, "the Preview build still refuses it");
  t.match(data, /\{ path: "\/api\/auction-results", query: \["L", "YEAR"\] \}/);
  t.match(data, /if \(!d \|\| d\.ok !== true \|\| !Array\.isArray\(d\.wins\)\) return \{ state: "error"/, "fails closed without the wins list");
});

test("Auction value: only verified wins count; credit to the buyer until its first trade or drop; the VERIFIED applied contract (or unverified); sorts; team + auction filters", () => {
  const TX = require(path.join(SRC, "lib/transactions.js")), ST = require(path.join(SRC, "lib/standings.js"));
  const day = (mo, d, hr) => Date.UTC(2026, mo - 1, d, hr || 17) / 1000;
  const AW = (pid, fid, dollars, at) => ({ type: "AUCTION_WON", timestamp: String(at), franchise: fid, transaction: pid + "|" + dollars + "|" });
  const rows = [AW("13001", "0001", 20000, day(7, 27)), AW("13001", "0002", 4000, day(7, 15)), AW("13002", "0002", 10000, day(5, 27)), AW("13006", "0003", 40000, day(7, 28)),
    { type: "FREE_AGENT", timestamp: String(day(9, 15)), franchise: "0002", transaction: "|13002," },
    { type: "BBID_WAIVER", timestamp: String(day(9, 19)), franchise: "0002", transaction: "13002,|3000|" },
    { type: "TRADE", timestamp: String(day(9, 22)), franchise: "0001", franchise2: "0003", franchise1_gave_up: "13001,", franchise2_gave_up: "" }];
  const team = (id, starters, bench) => ({ id, player: starters.map(([pid, sc]) => ({ id: pid, status: "starter", score: sc })).concat((bench || []).map(([pid, sc]) => ({ id: pid, status: "nonstarter", score: sc }))) });
  const wr = (fr) => ({ state: "ok", data: { weeklyResults: { matchup: fr } } });
  const W = { 1: wr([{ franchise: [team("0001", [["13001", "15"]]), team("0002", [["13002", "8"]])] }, { franchise: [team("0003", [], [["13006", "50"]])] }]),
    2: wr([{ franchise: [team("0001", [["13001", "12"]]), team("0002", [])] }, { franchise: [team("0003", [["13006", "5"]])] }]),
    3: wr([{ franchise: [team("0003", [["13001", "30"]]), team("0002", [["13002", "9"]])] }]) };
  const g = (mo, d, ...clubs) => ({ kickoff: String(day(mo, d, 21)), teams: clubs.map((id) => ({ id })) });
  const cal = { state: "ok", data: { days: { "1": [g(9, 10), g(9, 14)], "2": [g(9, 17), g(9, 21)], "3": [g(9, 24), g(9, 28)] } } };
  const sc = { state: "ok", data: { scores: { "99999": 1 } } }, rw = { state: "ok", data: { rosters: { franchise: [] } } };
  const P = (id, name, pos) => ({ id, name, pos, nflTeam: "MIA" });
  const wins = [{ pid: "13001", fid: "0001", src: "faa", bid: 20, at: day(7, 27), ver: "multi", cl: 3, tcv: 60, ys: [12, 24, 24], proof: { on: "2026-09-20", how: "roster" } },
    { pid: "13002", fid: "0002", src: "era", bid: 10, at: day(5, 27), ver: "default", cl: 1, tcv: 10, ys: [10], proof: { on: "2026-09-14", how: "roster" }, fix: true, later: { kind: "mym", at: day(9, 10) } },
    { pid: "13005", fid: "0004", src: "faa", bid: 1, at: day(8, 1), ver: "unverified", cl: null, tcv: null, ys: null, proof: null, why: "no MFL roster record after the Aug 2 submission" },
    { pid: "13006", fid: "0003", src: "faa", bid: 40, at: day(7, 28), ver: "default", cl: 1, tcv: 40, ys: [40], proof: { on: "2026-12-05", how: "roster" } }];
  const mk = (auc) => ({ model: { season: 2026, week: 4, teams: ACT_TEAMS, byId: { "13001": P("13001", "Al One", "RB"), "13002": P("13002", "Ray Two", "WR"), "13005": P("13005", "Five Guy", "WR"), "13006": P("13006", "Six Guy", "TE") } }, nowMs: NOW, me: { signedIn: true, fid: "0002" }, flags: {}, tx: { f: "all", fid: "" },
    lgd: { tx: { state: "ok", data: { transactions: { transaction: rows } } } }, intel: { cal, players: { state: "ok" }, wk: W, scores: { 1: sc, 2: sc, 3: sc }, ros: { 1: rw, 2: rw, 3: rw }, box: {} },
    rp: { view: "auction", who: "all", lc: { state: "idle" }, auc: auc === undefined ? { state: "ok", data: { ok: true, wins } } : auc } });
  globalThis.UPS2027 = { format: require(path.join(SRC, "lib/format.js")), transactions: TX, standings: ST, tabviews: { completion: () => ({ state: "ok", week: 3 }) }, trades: { tokenLabel: (S2, x) => x } };
  const order = (tx) => (tx.match(/(Dealer|Partner(?: Yours)?|Picker|Quiet) Buys ▸/g) || []).map((x) => x.split(" ")[0]).join(",");
  let S = mk(), tx = text(RP.screen(S, H));
  t.match(tx, /Team All teams .* Auction FA Auction \+ ERA FA Auction ERA Sort Starter points Total points Starter per \$1K bids Total winning bids/, "team, auction-type and sort controls");
  t.match(tx, /3 FA Auction 1 ERA \$71K bids Points through Week 3/);
  t.match(tx, /1 MFL auction row not counted \(not a verified win\)/, "the Jul 15 test-run row");
  t.match(tx, /1 verified win missing from MFL’s log/, "a listed win MFL doesn't show is flagged, still listed");
  t.match(tx, /1 contract unverified/);
  t.match(tx, /Sorted by Starter points\./, "Starter points is the default sort");
  t.equal(order(tx), "Dealer,Partner,Picker,Quiet");
  t.match(tx, /Dealer Buys ▸ 1 buy · \$20K bids Starter 27\.0 · Total 27\.0 · 1\.4 per \$1K bids/, "efficiency = credited Starter ÷ winning bids in $1K (27 ÷ 20)");
  t.match(tx, /Picker Buys ▸ 1 buy · \$40K bids Starter 5\.0 · Total 55\.0 · 0\.1 per \$1K bids/, "Week 3's traded-in Al One is never Picker's auction credit");
  S.rp.aSort = "total"; t.equal(order(text(RP.screen(S, H))), "Picker,Dealer,Partner,Quiet");
  S.rp.aSort = "per"; tx = text(RP.screen(S, H)); t.equal(order(tx), "Dealer,Partner,Picker,Quiet"); t.match(tx, /Sorted by Starter points per \$1K of winning bids\./);
  S.rp.aSort = "bids"; t.equal(order(text(RP.screen(S, H))), "Picker,Dealer,Partner,Quiet");
  S.rp.aSort = ""; S.rp.aType = "era"; tx = text(RP.screen(S, H));
  t.match(tx, /1 ERA \$10K bids/); t.doesNotMatch(tx, /FA Auction \$|Dealer Buys/, "ERA on its own: teams with no ERA buy show none");
  t.match(tx, /Partner Yours Buys ▸ 1 buy · \$10K bids Starter 8\.0/);
  S.rp.aType = "faa"; tx = text(RP.screen(S, H)); t.match(tx, /3 FA Auction \$61K bids/); t.match(tx, /Partner Yours No auction wins/);
  S.rp.aType = ""; S.rp.aFid = "0001"; tx = text(RP.screen(S, H)); t.equal(order(tx), "Dealer", "one team"); t.match(tx, /1 FA Auction 0 ERA \$20K bids/);
  S.rp.aFid = "0002"; S.rp.aType = "faa"; t.match(text(RP.screen(S, H)), /No auction wins for Partner in this selection\./);
  S.rp.aFid = ""; S.rp.aType = "";
  S.rp.ex = { "auc:0001": true, "auc:0001:13001": true, "auc:0002": true, "auc:0002:13002": true, "auc:0004": true, "auc:0004:13005": true }; tx = text(RP.screen(S, H));
  t.match(tx, /FA Auction · won Jul 27 · bid \$20K Year 1 cap hit \$12K Applied: 3 yrs · TCV \$60K · 2026 \$12K · 2027 \$24K · 2028 \$24K Verified on MFL Sep 20\. Credited to Dealer until traded to Picker on Sep 22\./, "Year 1 cap hit + the applied schedule; the bid stays the bid");
  t.match(tx, /Expired Rookie Auction · won May 27 · bid \$10K Year 1 cap hit \$10K Applied: 1 yr \(default\) · 2026 \$10K Verified on MFL Sep 14\. A reverted submission isn’t counted\. Later MYM \(Sep 10\) isn’t the auction contract\. Credited to Partner until dropped on Sep 15\./, "a correction and a later change");
  t.match(tx, /Five Guy WR \$1K · unverified .* Contract unverified: no MFL roster record after the Aug 2 submission\./, "no terms shown without proof");
  t.doesNotMatch(tx, /no multi-year contract submitted|Year 1 cap hit \$1K/);
  t.match(tx, /Wk 1 Start 15\.0 .* Wk 2 Start 12\.0/); t.doesNotMatch(tx, /Wk 3 Start 30\.0|Wk 3 Start 9\.0/, "after the first trade or drop nothing is credited");
  t.match(tx, /Bids = winning bids\. Per \$1K bids = Starter points ÷ winning bids in \$1K\. Points count only while the winning team held him, until its first trade or drop; a later re-add is a waiver pickup\./);
  t.match(text(RP.screen(mk({ state: "loading" }), H)), /Loading auction results…/);
  t.match(text(RP.screen(mk({ state: "error" }), H)), /Auction value couldn’t be read\. Try again/, "fails closed");
  S = mk({ state: "ok", data: { ok: true, wins, review: { note: "Review copy: verified auction records as of Dec 5" } } }); t.match(text(RP.screen(S, H)), /Review copy: verified auction records as of Dec 5/);
  // the app's change handler keeps the three selects in S.rp
  t.match(read("app.js"), /\/\^rpa\(fid\|type\|sort\)\$\/\.test\(el\.getAttribute\("data-act"\) \|\| ""\)\) \{ var aa = el\.getAttribute\("data-act"\); S\.rp\[aa === "rpafid" \? "aFid" : aa === "rpatype" \? "aType" : "aSort"\] = String\(el\.value \|\| ""\); render\(true\); return; \}/);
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
  t.match(app, /act === "rpretry" && S\.rp\) \{ if \(S\.rp\.view === "limits"\) ensureMymUsed\(true\); else if \(S\.rp\.view === "trades" \|\| S\.rp\.view === "tradeteam" \|\| S\.rp\.view === "roster"\) ensureTx\(true\); else if \(S\.rp\.view === "results"\)/);
  t.match(app, /else if \(v === "trades" \|\| v === "roster"\) \{ S\.rp\.view = v; render\(\); fdTop\(\); ensureTx\(false\); \}/, "both read transactions (the same read League › Transactions makes)");
});

await run("mobile2027_reports");
