// GET /api/scoring-rules (Keith 2026-11-28: "let's have a scoring settings page accessible from the scores page"): MFL's own rules for the league,
// each event code described by MFL's allRules. Synthetic rows in MFL's real shapes (checked 11-28 against 25625 and 74598). Proven: points read
// exactly as MFL writes them ("*1.3", ".1/2.5", "4"); ranges read as written; positions split; codes MFL does not describe stay as codes; a bad
// year is refused; the league comes from the request's own league id; a cached answer is served without asking MFL; MFL failing is said.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const R = await import(pathToFileURL(path.join(HERE, "..", "worker", "src", "scoring_rules.js")).href);
const SRC = fs.readFileSync(path.join(HERE, "..", "worker", "src", "index.js"), "utf8");
const RULES = { rules: { positionRules: [
  { positions: "QB|RB|WR|TE", rule: [{ event: { $t: "PY" }, range: { $t: "-50-999" }, points: { $t: ".1/2.5" } }, { event: { $t: "PY" }, range: { $t: "300-374" }, points: { $t: "1" } }, { event: { $t: "PY" }, range: { $t: "425-999" }, points: { $t: "3" } }] },
  { positions: "TE", rule: { event: { $t: "CC" }, range: { $t: "0-99" }, points: { $t: "*1.5" } } },
  { positions: "CB|S", rule: [{ event: { $t: "ZZ" }, range: { $t: "1-1" }, points: { $t: "-2" } }] }
] } };
const ALL = { allRules: { rule: [{ abbreviation: { $t: "PY" }, shortDescription: { $t: "Passing Yards" }, detailedDescription: { $t: "Gross passing yards." } }, { abbreviation: "CC", shortDescription: "Receptions", detailedDescription: "" }] } };

test("points and ranges read exactly as MFL writes them", () => {
  t.deepEqual(R.readPoints("*1.5"), { kind: "each", value: 1.5, text: "1.5 each" });
  t.deepEqual(R.readPoints(".1/2.5"), { kind: "per", value: 0.1, per: 2.5, text: "0.1 per 2.5" });
  t.deepEqual(R.readPoints("-2"), { kind: "flat", value: -2, text: "-2" });
  t.equal(R.readPoints("weird").kind, "other");
  t.equal(R.readRange("-50-999").text, "any"); t.equal(R.readRange("300-374").text, "300–374"); t.equal(R.readRange("425-999").text, "425+"); t.equal(R.readRange("1-1").text, "1");
});
test("join: one row per MFL rule with MFL's description; undescribed codes stay as codes", () => {
  const rows = R.joinRules(RULES, ALL);
  t.equal(rows.length, 5);
  t.deepEqual(rows[0].positions, ["QB", "RB", "WR", "TE"]); t.equal(rows[0].label, "Passing Yards"); t.equal(rows[0].detail, "Gross passing yards.");
  t.deepEqual(rows[0].raw, { range: "-50-999", points: ".1/2.5" }, "MFL's own text kept");
  t.equal(rows[3].label, "Receptions"); t.equal(rows[3].points.text, "1.5 each");
  t.equal(rows[4].label, "ZZ", "no description: the code itself, nothing invented");
});
test("params: a year is required; the league comes from the request's league id", () => {
  t.equal(R.rulesParams(new URLSearchParams("YEAR=2026"), "25625").ok, true);
  t.equal(R.rulesParams(new URLSearchParams("YEAR=26"), "25625").ok, false);
  t.equal(R.rulesParams(new URLSearchParams("YEAR=2026"), "x").ok, false);
  t.ok(/rulesParams\(url\.searchParams, _rdhLeagueId\(\)\)/.test(SRC), "the route reads the league the same way every read route does");
});
test("read: fetches the league's rules and MFL's descriptions; a cached answer asks nothing", async () => {
  const seen = [], fake = async (u) => { seen.push(u); return { ok: true, json: async () => (u.includes("allRules") ? ALL : RULES) }; };
  const store = new Map(), cache = { match: async (k) => (store.has(k) ? new Response(store.get(k)) : undefined), put: async (k, r) => { store.set(k, await r.text()); } };
  const a = await R.readRules({ league: "25625", year: "2026" }, { fetchImpl: fake, cache, now: () => 0 });
  t.equal(a.ok, true); t.equal(a.described, true); t.equal(a.rules.length, 5);
  t.ok(seen.some((u) => u === "https://www48.myfantasyleague.com/2026/export?TYPE=rules&L=25625&JSON=1"));
  t.ok(seen.some((u) => u === "https://api.myfantasyleague.com/2026/export?TYPE=allRules&JSON=1"));
  const n = seen.length, b = await R.readRules({ league: "25625", year: "2026" }, { fetchImpl: fake, cache, now: () => 0 });
  t.equal(seen.length, n, "served from cache"); t.equal(b.rules.length, 5);
});
test("MFL failing is said, never guessed; missing descriptions still show the rules", async () => {
  const down = await R.readRules({ league: "25625", year: "2026" }, { fetchImpl: async () => { throw new Error("x"); } });
  t.equal(down.ok, false);
  const noRules = await R.readRules({ league: "25625", year: "2026" }, { fetchImpl: async () => ({ ok: false }) });
  t.equal(noRules.ok, false);
  const half = await R.readRules({ league: "25625", year: "2026" }, { fetchImpl: async (u) => (u.includes("allRules") ? { ok: false } : { ok: true, json: async () => RULES }) });
  t.equal(half.ok, true); t.equal(half.described, false); t.equal(half.rules[0].label, "PY");
});
await run("scoring_rules");
