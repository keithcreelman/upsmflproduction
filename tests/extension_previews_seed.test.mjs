// The extension-price bridge (#1572 dependency): seed_missing_extension_previews.mjs adds final-year players who have no row, priced ONLY by
// worker/src/extension_pricing.js. Offline: small synthetic inputs in the shapes of /roster-workbench and MFL's rosters export.
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const S = await import(pathToFileURL(path.join(HERE, "../pipelines/etl/scripts/seed_missing_extension_previews.mjs")).href);
const P = await import(pathToFileURL(path.join(HERE, "../worker/src/extension_pricing.js")).href);
const wb = (players) => ({ teams: [{ franchise_id: "0008", franchise_abbrev: "RealDeal", franchise_name: "Real Deal Creel", players }] });
const pl = (o) => Object.assign({ id: "10700", name: "Cousins, Kirk", position: "QB", salary: 5000, years: 1, special: "CL 1| TCV 5K| AAV 5K", salary_unresolved: false }, o);
const prior = { rosters: { franchise: [{ id: "0011", player: [] }] } };

test("a traded-in final-year QB with no row gets both flat terms, priced exactly as the worker prices them", () => {
  const r = S.seedRows({ workbench: wb([pl({})]), priorRosters: prior, existing: [], season: "2026" });
  t.equal(r.candidates.length, 1); t.equal(r.rows.length, 2); t.equal(r.refused.length, 0);
  const one = r.rows.find((x) => x.extension_term === "1YR"), two = r.rows.find((x) => x.extension_term === "2YR");
  t.deepEqual([one.new_aav_current, one.new_aav_future, one.new_TCV, one.new_contract_guarantee, one.new_contract_length, one.new_contract_status], [5000, 15000, 20000, 15000, 2, "Vet-Ext1"]);
  t.deepEqual([two.new_aav_future, two.new_TCV, two.new_contract_guarantee, two.new_contract_length, two.new_contract_status], [25000, 55000, 41250, 3, "Vet-Ext2"]);
  t.equal(two.preview_contract_info_string, "CL 3|TCV 55K|AAV 5K, 25K|Y1-5K, Y2-25K, Y3-25K|Ext: RealDeal|GTD: 41.3K");
  const w = P.priceExtension({ position: "QB", yearsRemaining: 1, salary: 5000, contractInfo: "CL 1| TCV 5K| AAV 5K", term: "2YR", loaded: "NONE", extLineage: "RealDeal" });
  t.equal(w.terms.contract_info, two.preview_contract_info_string, "the same string the worker's pricer writes");
});
test("players who already have a row, multi-year players and blank salaries are never added; unreadable prior offers nothing", () => {
  const r = S.seedRows({ workbench: wb([pl({}), pl({ id: "2", years: 2 }), pl({ id: "3", salary_unresolved: true })]), priorRosters: prior, existing: [{ player_id: "10700" }], season: "2026" });
  t.equal(r.rows.length, 0); t.deepEqual(r.candidates, ["3"]); t.deepEqual(r.refused.map((x) => x.reason), ["salary_blank", "salary_blank"]);
  const n = S.seedRows({ workbench: wb([pl({})]), priorRosters: null, existing: [], season: "2026" });
  t.equal(n.rows.length, 0); t.equal(n.refused[0].reason, "prior_unreadable", "fails closed, never a guess");
});
test("a rolled-forward contract uses last season's last AAV tier (the worker's roll-forward repair)", () => {
  const pr = { rosters: { franchise: [{ id: "0008", player: [{ id: "10700", contractYear: "2", contractInfo: "CL 2| TCV 20K| AAV 8K, 12K" }] }] } };
  const r = S.seedRows({ workbench: wb([pl({ salary: 12000, special: "CL 2| TCV 20K| AAV 8K" })]), priorRosters: pr, existing: [], season: "2026" });
  t.equal(r.rows.find((x) => x.extension_term === "1YR").new_aav_current, 12000);
});
await run("extension_previews_seed");
