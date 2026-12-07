// The ESPN athlete id -> MFL player id map behind player news and depth charts (moved from tests/nfl_scoreboard.test.mjs on the test branch,
// #1522; the scoreboard and game parts stay there with their routes). Exact espn_id matches only; read once, then cached; never a guess.
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const N = await import(pathToFileURL(path.join(HERE, "..", "worker", "src", "espn_mfl_map.js")).href);

test("ESPN's players carry MFL's id (Keith 2026-11-28: \"assign the fantasy points to the players and the stats\"): exact espn_id matches only, from MFL's player list", async () => {
  const PL = { players: { player: [{ id: "14782", espn_id: "4036378", name: "Love, Jordan" }, { id: "16593", espn_id: "4429096" }, { id: "99999", espn_id: "" }, { id: "x", espn_id: "1" }] } };
  t.deepEqual(N.espnMapFrom(PL), { "4036378": "14782", "4429096": "16593" }, "ids only; blanks and junk dropped");
  const store = new Map(), cache = { match: async (k) => (store.has(k) ? new Response(store.get(k)) : undefined), put: async (k, r) => { store.set(k, await r.text()); } };
  let calls = 0; const f = async (u) => { calls++; t.match(String(u), /^https:\/\/api\.myfantasyleague\.com\/2026\/export\?TYPE=players&DETAILS=1&JSON=1$/); return new Response(JSON.stringify(PL)); };
  t.deepEqual(await N.readEspnMap("2026", { fetchImpl: f, cache }), N.espnMapFrom(PL)); await N.readEspnMap("2026", { fetchImpl: f, cache });
  t.equal(calls, 1, "MFL's player list read once, then cached");
  t.deepEqual(await N.readEspnMap("2026", { fetchImpl: async () => new Response("x", { status: 500 }) }), {}, "MFL unreadable: no ids, never a guess");
});


await run("espn_mfl_map");
