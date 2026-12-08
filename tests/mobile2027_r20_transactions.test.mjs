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

// Contract moves (Keith 2026-12-08, "A" on #1701). Synthetic records in the UPS contract log's shapes.
const rec = (o) => Object.assign({ table: "ups_extension_submissions", position: "WR", franchise_id: "0003", player_name: "", source: "front-office-v2-extension-submit", prior: null }, o);
const flat = (salary, years, info, status) => ({ contract_status: status || "Vet-ERA", salary, contract_year: years, contract_info: info });
const OLD = flat(2000, 1, "CL 1| TCV 2K| AAV 2K"), MY = flat(2000, 3, "CL 3|TCV 6K|AAV 2K|Y1-2K, Y2-2K, Y3-2K|GTD: 4.5K"), BL = flat(14000, 3, "CL 3|TCV 82K|AAV 14K, 34K|Y1-14K, Y2-34K, Y3-34K|GTD: 61.5K", "Vet-Ext2-BL");
const at = (s) => "2026-11-" + s + ":00.000Z";
const LOG = { ok: true, season: "2026", league_id: "74598", submissions: [
  rec({ id: 1, kind: "extension", player_id: "13348", submitted_at_utc: at("27T15:00"), prior: OLD, new: BL }),
  rec({ id: 2, kind: "myac", player_id: "17509", source: "front-office-v2-myac-submit", submitted_at_utc: at("20T12:00"), prior: OLD, new: MY }),
  rec({ id: 3, kind: "extension", player_id: "17509", source: "worker-commish-contract-revert", submitted_at_utc: at("20T13:00"), prior: MY, new: OLD }),
  rec({ id: 4, kind: "mym", table: "ups_mym_submissions", player_id: "17078", franchise_id: "0004", source: "owner-mym", submitted_at_utc: at("19T12:00"), prior: OLD, new: Object.assign({ tcv: 6000, gtd: 4500 }, MY) }),
  rec({ id: 5, kind: "restructure", table: "ups_restructure_submissions", player_id: "14842", submitted_at_utc: at("18T12:00"), voided_at_utc: "2026-11-18T13:00:00Z", prior: OLD, new: BL }),
  rec({ id: 6, kind: "restructure", table: "ups_restructure_submissions", player_id: "15754", submitted_at_utc: "2026-11-17 12:00:00", voided_at_utc: "", prior: flat(22000, 2, "CL 2|TCV 44K|AAV 22K|Y1-22K, Y2-22K|GTD: 33K"), new: flat(9000, 2, "CL 2| TCV 44K| Y1-9K, Y2-35K| GTD: 33K") }),
  rec({ id: 7, kind: "tag", table: "ups_tag_submissions", player_id: "12801", franchise_id: "0004", submitted_at_utc: at("10T12:00"), new: Object.assign(flat(41000, 1, "", "TAG"), { tag_side: "OFFENSE" }) }),
  rec({ id: 8, kind: "tag", table: "ups_tag_submissions", player_id: "14842", franchise_id: "0004", submitted_at_utc: at("11T12:00"), new: Object.assign(flat(3000, 1, "", "TAG"), { tag_side: "DEFENSE" }) }),
  rec({ id: 9, kind: "untag", table: "ups_tag_submissions", player_id: "14842", franchise_id: "0004", submitted_at_utc: at("12T12:00"), new: flat(1000, 1, "", "WW") })
] };
const cstate = (tx, cl) => { const s = state(tx); s.lgd.cl = cl === undefined ? { state: "ok", data: LOG } : cl; return s; };

test("contract moves: only deals that stand: a revert removes what it undid and is never an extension; voided and removed tags are left out", () => {
  const L = X.parseContracts(LOG);
  t.deepEqual(L.map((m) => [m.ctype, m.pid, m.fid]), [["ext", "13348", "0003"], ["mym", "17078", "0004"], ["rst", "15754", "0003"], ["tag", "12801", "0004"]]);
  t.equal(L[2].at, Date.UTC(2026, 10, 17, 12) / 1000, "a time written without a zone is UTC");
  // a revert of a revert brings the deal back
  const again = { season: "2026", submissions: LOG.submissions.slice(1, 3).concat(rec({ id: 10, kind: "extension", player_id: "17509", source: "worker-commish-contract-revert", submitted_at_utc: at("21T12:00"), prior: OLD, new: MY })) };
  t.deepEqual(X.parseContracts(again).map((m) => [m.ctype, m.pid]), [["myac", "17509"]]);
  // two restructures of the same player both happened: both stay
  const two = { season: "2026", submissions: [LOG.submissions[5], Object.assign({}, LOG.submissions[5], { id: 11, submitted_at_utc: at("25T12:00"), prior: LOG.submissions[5].new, new: LOG.submissions[5].prior })] };
  t.equal(X.parseContracts(two).length, 2);
  // a tag removed and put back shows once, at its newest time
  const back = { season: "2026", submissions: LOG.submissions.slice(7).concat(rec({ id: 12, kind: "tag", table: "ups_tag_submissions", player_id: "14842", franchise_id: "0004", submitted_at_utc: at("13T12:00"), new: Object.assign(flat(3000, 1, "", "TAG"), { tag_side: "DEFENSE" }) })) };
  t.deepEqual(X.parseContracts(back).map((m) => [m.ctype, m.at]), [["tag", Date.UTC(2026, 10, 13, 12) / 1000]]);
});

test("contract cards: new terms and what he had before; nothing unrecorded is shown as $0", () => {
  const tx = text(X.body(cstate({ f: "contract" }), M, TR));
  t.match(tx, /^All Trades Adds & drops IR & taxi Auctions Contracts All Extensions MYM Tags Restructures Team /, "types that have no standing deal get no chip (the only MYAC was reverted)");
  t.match(tx, /Gride Extension 10:00 AM ET D\.J\. Moore WR · BUF New \$14K in 2026 · 3 years left \$82K total · \$61\.5K guaranteed Y1 \$14K · Y2 \$34K · Y3 \$34K Was \$2K · 1 year left/);
  t.match(tx, /Pure Greatness MYM .* Some Rookie RB · NYJ New \$2K in 2026 · 3 years left \$6K total · \$4\.5K guaranteed Was \$2K · 1 year left/, "equal years are not listed one by one");
  t.match(tx, /Gride Restructure .* New \$9K in 2026 · 2 years left \$44K total · \$33K guaranteed Y1 \$9K · Y2 \$35K Was \$22K · 2 years left/);
  t.match(tx, /Pure Greatness Tag .* Auction Winner QB · DEN Offense tag New \$41K in 2026 · 1 year left(?! .*guaranteed)/);
  t.doesNotMatch(tx, /\$0\b|undefined|NaN/);
  t.match(tx, /Reversed deals are left out\. A change made directly on MFL may be missing\./);
});

test("a blank earlier contract in the log (status '-', salary 0) is not a 'Was $0' line", () => {
  const one = { ok: true, season: "2026", league_id: "74598", submissions: [rec({ id: 20, kind: "extension", player_id: "13348", submitted_at_utc: at("27T15:00"), prior: { contract_status: "-", salary: 0, contract_year: null, contract_info: null }, new: BL })] };
  t.equal(X.parseContracts(one)[0].was, null);
  const tx = text(X.body(cstate({ f: "contract" }, { state: "ok", data: one }), M, TR));
  t.match(tx, /New \$14K in 2026/); t.doesNotMatch(tx, /Was|\$0\b/);
});

test("reviewed corrections (Keith 2026-12-08): the test entry is left out, Mahomes shows the corrected schedule, Stroud's earlier extension is added", () => {
  const WRONG = flat(58000, 3, "CL 3| TCV 144K| AAV 48K| Y1-58K, Y2-58K, Y3-28K| GTD: 108K| Restructured 2026", "Vet-FAA-FL");
  const watson = rec({ id: 7, kind: "extension", player_id: "16803", player_name: "Blake Watson", franchise_id: "0008", submitted_at_utc: "2026-05-18T13:30:43.106Z", prior: flat(0, null, null, "-"), new: BL });
  const mahomes = rec({ id: 18, kind: "restructure", table: "ups_restructure_submissions", player_id: "13116", player_name: "Mahomes, Patrick", submitted_at_utc: "2026-07-27T15:11:42.907Z", voided_at_utc: "", prior: flat(48000, 3, "CL 3|TCV 144K|AAV 48K|Y1-48K, Y2-48K, Y3-48K|GTD: 108K"), new: WRONG });
  const log = (rows, o) => Object.assign({ ok: true, season: "2026", league_id: "74598", submissions: rows }, o || {});
  const src = log([watson, mahomes]), before = JSON.stringify(src);
  const L = X.parseContracts(X.reviewed(src));
  t.deepEqual(L.map((m) => [m.ctype, m.pid, m.now.salary]), [["rst", "13116", 28000], ["ext", "16150", 22000]]);
  t.deepEqual(L[0].now.by.map((y) => y.amount), [28000, 58000, 58000]);
  t.equal(JSON.stringify(src), before, "the read itself is not altered");
  const tx = text(X.body(cstate({ f: "contract" }, { state: "ok", data: src }), M, TR));
  t.match(tx, /Mahomes, Patrick New \$28K in 2026 · 3 years left \$144K total · \$108K guaranteed Y1 \$28K · Y2 \$58K · Y3 \$58K Was \$48K · 3 years left Corrected schedule\. First submitted as Y1 \$58K, Y2 \$58K, Y3 \$28K\./);
  t.match(tx, /Tue, Mar 10 Team 0005 Extension Stroud, C\.J\. New \$22K in 2026 · 1 year left \$16\.5K guaranteed From league records: made before this log began\./, "no time of day: none was settled");
  t.doesNotMatch(tx, /Blake Watson|\$58K in 2026/);
});

test("reviewed corrections apply only to these records: another season, a different entry, or a source already fixed passes as recorded", () => {
  const row = (o) => rec(Object.assign({ id: 7, kind: "extension", player_id: "16803", submitted_at_utc: "2026-05-18T13:30:43.106Z", prior: OLD, new: BL }, o));
  const log = (rows, o) => Object.assign({ ok: true, season: "2026", league_id: "74598", submissions: rows }, o || {});
  const ids = (a) => X.parseContracts(X.reviewed(a)).map((m) => m.pid + ":" + m.now.salary);
  t.deepEqual(ids(log([row()])), ["16150:22000"], "the reviewed test entry goes; the log that holds it gets Stroud");
  t.deepEqual(ids(log([row()], { season: "2027" })), ["16803:14000"]);
  t.deepEqual(ids(log([row({ id: 9 })])), ["16803:14000"], "another entry for the same player stays, and an unrecognized log gets nothing added");
  t.deepEqual(ids(log([row({ submitted_at_utc: "2026-06-18T13:30:43.106Z" })])), ["16803:14000"]);
  t.deepEqual(ids(LOG).filter((x) => x.startsWith("16150")), [], "this file's own synthetic log is not the real one");
  const fixed = rec({ id: 18, kind: "restructure", table: "ups_restructure_submissions", player_id: "13116", submitted_at_utc: "2026-07-27T15:11:42.907Z", voided_at_utc: "", prior: OLD, new: flat(30000, 3, "CL 3| TCV 144K| Y1-30K, Y2-57K, Y3-57K") });
  const f = X.parseContracts(X.reviewed(log([fixed])))[0];
  t.deepEqual([f.now.salary, f.note], [30000, ""], "a source fix wins over the correction");
  const logged = rec({ id: 900, kind: "extension", player_id: "16150", franchise_id: "0005", submitted_at_utc: "2026-03-10T13:00:00Z", prior: OLD, new: BL });
  t.deepEqual(ids(log([row(), logged])), ["16150:14000"], "Stroud is not added twice once the log has it");
});

test("contract moves in All by date; the second row and the team filter; MFL's own chips unchanged", () => {
  const all = text(X.body(cstate(), M, TR));
  t.ok(all.indexOf("Blind bid") < all.indexOf("MYM") && all.indexOf("MYM") < all.indexOf("Restructure") && all.indexOf("Restructure") < all.indexOf("Gride ⇄"), "one timeline, newest first");
  t.doesNotMatch(X.body(cstate(), M, TR), /data-act="txsub"/, "the second row only under Contracts");
  let tx = text(X.body(cstate({ f: "contract", sub: "tag" }), M, TR));
  t.match(tx, /Auction Winner QB · DEN Offense tag/); t.doesNotMatch(tx, /D\.J\. Moore/);
  tx = text(X.body(cstate({ f: "contract", fid: "0004" }), M, TR));
  t.match(tx, /Pure Greatness MYM/); t.doesNotMatch(tx, /Gride Extension/);
  tx = text(X.body(cstate({ f: "contract", sub: "ext", fid: "0004" }), M, TR));
  t.match(tx, /No contract moves match\./);
  tx = text(X.body(cstate({ f: "trade" }), M, TR));
  t.doesNotMatch(tx, /Extension|MYM \$/);
});

test("a contract log that can't be read is said so, never shown as none; MFL's moves still show", () => {
  const bad = { state: "error", error: "HTTP 500" };
  let tx = text(X.body(cstate({}, bad), M, TR));
  t.match(tx, /Contracts Team .* Contract moves couldn’t be read\. Try again .*Blind bid/);
  tx = text(X.body(cstate({ f: "contract" }, bad), M, TR));
  t.match(tx, /Contract moves couldn’t be read\./); t.doesNotMatch(tx, /No contract moves/);
  tx = text(X.body(cstate({ f: "contract" }, { state: "loading" }), M, TR));
  t.match(tx, /Loading contract moves…/); t.doesNotMatch(tx, /No contract moves/);
  const s = cstate({ f: "contract" }); s.lgd.tx = { state: "error" };
  t.match(text(X.body(s, M, TR)), /D\.J\. Moore/, "Contracts does not need MFL's transactions");
  t.match(text(X.body(state(), M, TR)), /^All Trades Adds & drops IR & taxi Auctions Team /, "no log asked, no chip");
});

test("reads: only the Test target may read the contract log, only that one /admin address, and the answer must be this league's season", async () => {
  const W = "https://ups-test.keith-creelman.workers.dev", u = W + "/admin/contract-submissions?L=74598&YEAR=2026", rules = D.rulesFor({ projections: "mfl" });
  t.equal(D.check(u, W, rules).ok, true);
  t.equal(D.check(u, W).ok, false, "the Preview build refuses it");
  t.equal(D.check(W + "/admin/contract-revert?L=74598&YEAR=2026", W, rules).ok, false);
  t.equal(D.check(u + "&APIKEY=x", W, rules).ok, false);
  const asked = [];
  const make = (body) => D.createLoader({ workerBase: W, leagueId: "74598", season: "2026", projections: "mfl" }, (url, o) => { asked.push([url, o.method, o.credentials]); return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(body)) }); });
  t.equal((await make(LOG).loadContractLog()).state, "ok");
  t.deepEqual(asked[0], [u, "GET", "omit"]);
  for (const body of [{ ok: true, season: "2025", league_id: "74598", submissions: [] }, { ok: true, season: "2026", league_id: "25625", submissions: [] }, { ok: true, season: "2026", league_id: "74598" }, { ok: false }]) t.equal((await make(body).loadContractLog()).state, "error");
  t.match(appJs, /if \(!L\.cl \|\| force\) intelRead\(L, "cl", function \(f\) \{ return loader\.loadContractLog\(f\); \}/);
  t.match(appJs, /act === "txsub" && S\.tx/);
});

await run("mobile2027_r20_transactions");
