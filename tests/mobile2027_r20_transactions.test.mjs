// UPS 2027 League › Transactions (Keith 2026-11-28: "Transactions next"; "Owner comments are perfectly fine"). Synthetic rows in MFL's real shapes
// (taken from the test league's export, 11-28; no real comment text is kept in the repository). Proven: trades (both sides, picks and cap money
// labeled as the trade screens label them, the owners' comment), blind-bid wins with the bid, free-agent adds and drops, auction wins, IR and taxi
// moves, newest first under day headings; MFL's system rows, auction bids and submitted bids never show; filters by kind and team; the Test target
// may read the export, the Preview build still may not.
//   node tests/mobile2027_r20_transactions.test.mjs
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), SRC = path.join(HERE, "..", "apps", "mobile2027", "src");
const require = createRequire(import.meta.url);
const X = require(path.join(SRC, "lib/transactions.js")), TR = require(path.join(SRC, "lib/trades.js")), D = require(path.join(SRC, "lib/data.js"));
const text = (h) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const appJs = fs.readFileSync(path.join(SRC, "app.js"), "utf8");
const T0 = 1795788000;   // Fri Nov 27, 2026 9:00 AM ET
const RAW = { transactions: { transaction: [
  { type: "LOCK_ALL_PLAYERS", franchise: "", transaction: "", timestamp: String(T0 + 500) },
  { type: "BBID_AUTO_PROCESS_WAIVERS", franchise: "", transaction: "", timestamp: String(T0) },
  { type: "BBID_WAIVER", franchise: "0003", transaction: "13348,|1000|17509,", timestamp: String(T0) },
  { type: "BBID_WAIVER_REQUEST", franchise: "0003", transaction: "1|13348,1000,17509", timestamp: String(T0 - 9000) },
  { type: "LOAD_ROSTERS", franchise: "0003", transaction: "13604,|", by_commish: "1", timestamp: String(T0 - 60000) },
  { type: "AUCTION_BID", franchise: "0004", transaction: "12801|1500|", timestamp: String(T0 - 70000) },
  { type: "TAXI", franchise: "0003", promoted: "17078,", demoted: "", timestamp: String(T0 - 56233) },
  { type: "FREE_AGENT", franchise: "0003", transaction: "|14842,", timestamp: String(T0 - 67315) },
  { type: "IR", franchise: "0003", activated: "14842,", deactivated: "", timestamp: String(T0 - 67344) },
  { type: "AUCTION_WON", franchise: "0004", transaction: "12801|2000|", timestamp: String(T0 - 80000) },
  { type: "TRADE", franchise: "0003", franchise2: "0004", franchise1_gave_up: "15754,FP_0003_2027_1,", franchise2_gave_up: "14842,BB_5000,", comments: "Test comment: good luck", by_commish: "1", expires: "1", timestamp: String(T0 - 3204096) }
] } };
const NAMES = { "13348": ["Moore, D.J.", "WR", "BUF"], "17509": ["Brazzell, Chris", "WR", "CAR"], "17078": ["Rookie, Some", "RB", "NYJ"], "14842": ["Back, Running", "RB", "JAC"], "12801": ["Winner, Auction", "QB", "DEN"], "15754": ["Traded, Away", "WR", "LAR"] };
const M = { playerOf: (S, id) => NAMES[id] ? { id, name: NAMES[id][0].split(", ").reverse().join(" "), pos: NAMES[id][1], nflTeam: NAMES[id][2] } : null };
const state = (tx) => ({ model: { week: 12, teams: [{ id: "0003", name: "Gride" }, { id: "0004", name: "Pure Greatness" }] }, lgd: { tx: { state: "ok", data: RAW } }, tx: Object.assign(X.fresh(), tx || {}), me: { signedIn: true, fid: "0003" } });

test("parse: the moves an owner makes, newest first; MFL's system rows, auction bids, submitted bids and commissioner loads never show", () => {
  const L = X.parse(RAW);
  t.deepEqual(L.map((m) => m.type), ["BBID_WAIVER", "TAXI", "FREE_AGENT", "IR", "AUCTION_WON", "TRADE"]);
  t.deepEqual(L[0], { kind: "waiver", type: "BBID_WAIVER", at: T0, fid: "0003", comments: "", add: ["13348"], bid: 1000, drop: ["17509"] });
  t.deepEqual(L[2].add, []); t.deepEqual(L[2].drop, ["14842"], "FREE_AGENT 'added,|dropped,': a drop only");
  t.deepEqual([L[4].add, L[4].bid], [["12801"], 2000], "AUCTION_WON 'player|price|'");
  t.deepEqual([L[5].gave1, L[5].gave2, L[5].comments], [["15754", "FP_0003_2027_1"], ["14842", "BB_5000"], "Test comment: good luck"]);
});

test("the screen: day headings; a blind bid with its bid; a trade's two sides labeled as the trade screens label them, with the owners' comment", () => {
  const h = X.body(state(), M, TR), tx = text(h);
  t.match(tx, /^All Trades Adds & drops IR & taxi Auctions Team All teams Gride \(you\) Pure Greatness /, "a chip for each kind present, then the team picker");
  t.match(tx, /Fri, Nov 27 Gride Blind bid 9:00 AM ET \+ D\.J\. Moore WR · BUF \$1K − Chris Brazzell WR · CAR/);
  t.match(tx, /Gride ⇄ Pure Greatness Trade .* Pure Greatness gets \+ Away Traded WR · LAR \+ 2027 R1 \(Gride\) Gride gets \+ Running Back RB · JAX \+ \$5K cap “Test comment: good luck”/);
  t.match(tx, /Some Rookie RB · NYJ up from taxi/); t.match(tx, /Running Back RB · JAX back from IR/);
  t.match(tx, /Pure Greatness Auction .* \+ Auction Winner QB · DEN \$2K/);
  t.match(h, /data-act="card" data-pid="13348" data-x="1"/, "a name opens the shared player profile");
  t.doesNotMatch(tx, /LOCK_ALL|BBID_AUTO|LOAD_ROSTERS|AUCTION_BID|REQUEST/);
  t.doesNotMatch(h, /class="mkchips"/, "chips wrap; no sideways strip");
});

test("filters: by kind and by team; nothing matching says so", () => {
  let tx = text(X.body(state({ f: "trade" }), M, TR));
  t.match(tx, /Gride ⇄ Pure Greatness Trade/); t.doesNotMatch(tx, /Blind bid/);
  tx = text(X.body(state({ fid: "0004" }), M, TR));
  t.match(tx, /Pure Greatness Auction/); t.match(tx, /Gride ⇄ Pure Greatness/, "a trade shows for either team"); t.doesNotMatch(tx, /Gride Blind bid/);
  tx = text(X.body(state({ f: "irtaxi", fid: "0004" }), M, TR));
  t.match(tx, /No transactions match\./);
});

test("reads: the Test target may read MFL's transactions; the Preview build still may not; the app reads them once per two minutes and names every player", () => {
  const W = "https://ups-test.keith-creelman.workers.dev", u = W + "/api/mfl-export?TYPE=transactions&L=25625&YEAR=2026&JSON=1";
  t.ok(D.rulesFor({ projections: "mfl" }).find((r) => r.path === "/api/mfl-export").types.includes("transactions"), "Test target");
  t.ok(!D.RULES.find((r) => r.path === "/api/mfl-export").types.includes("transactions"), "Preview build unchanged");
  t.equal(D.check(u, W).ok, false, "the Preview check still refuses it");
  t.match(appJs, /function ensureTx\(force\) \{[\s\S]{0,300}loader\.loadTransactions\(f\)[\s\S]{0,200}ensurePlayers\(false, true\);/);
  t.match(appJs, /S\.lgSub !== "transactions"\)\) && !S\.sample\.on/, "no live polling on Transactions");
});

await run("mobile2027_r20_transactions");
