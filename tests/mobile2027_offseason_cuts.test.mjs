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
  return { r: await L.loadPenalty(), asked };
}

test("closed or unknown is kept in the worker's own words; open, or no answer, holds nothing back (the worker still refuses the cut)", async () => {
  t.deepEqual((await load(CLOSED)).r.cuts, { short: "Cuts are closed", why: `Cuts are closed. ${CLOSED.message}` });
  t.equal((await load({ ...CLOSED, state: "unknown", title: "Cuts are on hold" })).r.cuts.short, "Cuts are on hold");
  for (const x of [{ ok: true, state: "open", title: "Cuts are open", message: "" }, 404, "down", {}, { ok: false, state: "closed" }, { ok: true, state: "closed" }]) {
    const { r } = await load(x); t.equal(r.cuts, null, JSON.stringify(x)); t.equal(r.state, "ok"); t.deepEqual(r.meta.charge, { ok: true, season: 2027 });
  }
  t.deepEqual((await load(CLOSED, LIVE, "down")).r.cuts.short, "Cuts are closed", "said even when the prices can't be read");
});
test("the recorded preview never asks", async () => {
  const { asked } = await load(CLOSED, { ...LIVE, projections: "worker" }); t.deepEqual(asked, ["/api/cap-penalty/preview"]);
});
test("Drop, the bid sheet and the add sheet all show it; planning doesn't ask", () => {
  const src = (f) => fs.readFileSync(path.join(SRC, "lib", f), "utf8");
  const V = src("views.js"), check = V.slice(V.indexOf("function dropCheck("), V.indexOf("function movesFor("));
  t.ok(check.indexOf("pen.cuts") > 0 && check.indexOf("pen.cuts") < check.indexOf('pen.state !== "ok"'), "before any other reason");
  const fn = new Function("PL", "ROSTER_MIN", `${check}; return dropCheck;`)({}, 27);
  t.deepEqual(fn({ penalty: { state: "error", cuts: { short: "a", why: "b" } } }, { id: "1" }, true), { ok: false, why: "b", short: "a" });
  t.equal((src("market.js").match(/\+= cutsLine\(S\)|\+ cutsLine\(S\)/g) || []).length, 2);
  for (const f of ["planner.js", "contracts_hub.js", "contract.js"]) t.ok(!/cutsLine|\.cuts\b|dropCheck/.test(src(f)), f);
});
await run("mobile2027_offseason_cuts");
