// Offseason cuts in Mobile 2.0: the worker says whether cuts are open (/api/cut-window), and the app shows its words wherever a cut starts.
// The worker refuses the cut itself; this is what the owner sees before he tries.
//   node tests/mobile2027_offseason_cuts.test.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { t, test, run } from "./fixtures/mini_test.mjs";
const require = createRequire(import.meta.url), SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "../apps/mobile2027/src");
const D = require(path.join(SRC, "lib/data.js"));
const fs = require("node:fs");

const LIVE = { workerBase: "https://ups-test.keith-creelman.workers.dev", leagueId: "25625", season: "2026", projections: "mfl" };
const CLOSED = { ok: true, state: "closed", title: "Cuts are closed", message: "The 2026 season is over. Cuts reopen when the commissioner confirms that contract rollover to 2027 is complete. You can still plan cuts." };
const PRICES = { ok: true, players: { "1": { penalty: 0 } }, charge: { ok: true, applies_to_season: 2027 } };
async function load(cuts, cfg = LIVE, prices = PRICES) {
  const asked = [], answer = (b) => (b === "down" ? Promise.reject(new Error("down")) : Promise.resolve(b === 404 ? { ok: false, status: 404, text: async () => "" } : { ok: true, status: 200, text: async () => JSON.stringify(b) }));
  const L = D.createLoader(cfg, (u) => { asked.push(new URL(u).pathname); return answer(/cut-window/.test(u) ? cuts : prices); });
  const cutsNow = await L.loadCuts(), r = await L.loadPenalty(); return { r, cutsNow, asked };
}

test("closed or unknown is kept in the worker's own words; open, or no answer, holds nothing back (the worker still refuses the cut)", async () => {
  t.deepEqual((await load(CLOSED)).cutsNow, { short: "Cuts are closed", why: `Cuts are closed. ${CLOSED.message}` });
  t.equal((await load({ ...CLOSED, state: "unknown", title: "Cuts are on hold" })).cutsNow.short, "Cuts are on hold");
  for (const x of [{ ok: true, state: "open", title: "Cuts are open", message: "" }, 404, "down", {}, { ok: false, state: "closed" }, { ok: true, state: "closed" }]) {
    const { r, cutsNow } = await load(x); t.equal(cutsNow, null, JSON.stringify(x)); t.equal(r.state, "ok"); t.deepEqual(r.meta.charge, { ok: true, season: 2027 });
  }
  t.deepEqual((await load(CLOSED, LIVE, "down")).cutsNow.short, "Cuts are closed", "said even when the prices can't be read");
});
test("the recorded preview never asks", async () => {
  const { asked } = await load(CLOSED, { ...LIVE, projections: "worker" }); t.deepEqual(asked, ["/api/cap-penalty/preview"]);
});
test("Drop, the bid sheet and the add sheet all show it; planning doesn't ask", () => {
  const src = (f) => fs.readFileSync(path.join(SRC, "lib", f), "utf8");
  const V = src("views.js"), check = V.slice(V.indexOf("function dropCheck("), V.indexOf("function movesFor("));
  t.ok(check.indexOf("S.cuts") > 0 && check.indexOf("S.cuts") < check.indexOf('pen.state !== "ok"'), "before any other reason");
  const fn = new Function("PL", "ROSTER_MIN", `${check}; return dropCheck;`)({}, 27);
  t.deepEqual(fn({ cuts: { closed: { short: "a", why: "b" } }, penalty: { state: "error" } }, { id: "1" }, true), { ok: false, why: "b", short: "a" });
  t.equal((src("market.js").match(/\+= cutsLine\(S\)|\+ cutsLine\(S\)/g) || []).length, 2);
  for (const f of ["planner.js", "contracts_hub.js", "contract.js"]) t.ok(!/cutsLine|\.cuts\b|dropCheck/.test(src(f)), f);
});
test("the status has its own short life: prices don't wait for it, and it is asked again after a minute", async () => {
  const app = fs.readFileSync(path.join(SRC, "app.js"), "utf8"), body = app.slice(app.indexOf("  function loadCuts()"), app.indexOf("  function loadPenalty("));
  const said = [CLOSED, { ...CLOSED, state: "open" }], S = { sample: { on: false } }; let now = 1e6, asks = 0, draws = 0;
  const loadCuts = new Function("S", "loader", "renderSoon", "Date", `${body}; return loadCuts;`)(S, { loadCuts: async () => { const x = said[asks++]; return x.state === "open" ? null : { short: x.title, why: "w" }; } }, () => { draws++; }, { now: () => now });
  loadCuts(); loadCuts(); await null; await null; t.equal(asks, 1); t.equal(S.cuts.closed.short, "Cuts are closed"); t.equal(draws, 1);
  now += 59e3; loadCuts(); t.equal(asks, 1); now += 2e3; loadCuts(); await null; await null; t.equal(asks, 2, "a reopening shows without a reload"); t.equal(S.cuts.closed, null); t.equal(draws, 2);
  t.equal((app.match(/^\s+loadCuts\(\);/gm) || []).length, 2, "with the cut prices and with every read of the league, the quiet ones included");
});
await run("mobile2027_offseason_cuts");
