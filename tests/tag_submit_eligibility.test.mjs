// A tag is checked against MFL's contracts at the moment it is sent, not against the list the page was built from (canon §C8).
//   node tests/tag_submit_eligibility.test.mjs
// The REAL /commish-contract-update route under Node (tests/fixtures/worker_harness.mjs), and the pages' own functions.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, quiet } from "./fixtures/worker_harness.mjs";
import { tagEligibility } from "../worker/src/tag_eligibility.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const P = (over) => ({ id: "15000", salary: 20000, status: "ROSTER", contractYear: 1, contractStatus: "Veteran", contractInfo: "CL 1| TCV 20K| AAV 20K", ...over });
const other = { id: "14056", salary: 5000, contractYear: 2, contractStatus: "Veteran", contractInfo: "CL 2" };
// before the 2026 tag deadline (May 21, 2026)
const inWindow = async (fn) => { const real = Date.now; const at = Date.parse("2026-05-10T16:00:00Z"); Date.now = () => at; try { return await fn(); } finally { Date.now = real; } };

function fresh({ prior = { "0003": [P()] }, now = { "0003": [P({ contractYear: 0 })] }, fail } = {}) {
  const env = makeWorkerEnv({ YEAR: "2026", LEAGUE_ID: "74598" }), mfl = makeMfl();
  mfl.st.rostersByYear = { 2025: { "0001": [other], ...prior } };
  mfl.st.rosters = { "0001": [other], ...now };
  mfl.st.salaries = [{ id: "15000", salary: "20000", contractYear: "0", contractStatus: "Veteran", contractInfo: "CL 1" }];
  if (fail) mfl.st.exportFailByYear = fail;
  mfl.install();
  return { env, mfl };
}
const send = (env, over) => callWorker(env, "POST", "/commish-contract-update?L=74598&YEAR=2026&MFL_USER_ID=tok-commish", { body: {
  type: "MANUAL_CONTRACT_UPDATE", submission_kind: "tag", L: "74598", YEAR: "2026", player_id: "15000", player_name: "Test", franchise_id: "0003", franchise_name: "Gride",
  position: "WR", tag_side: "OFFENSE", salary: 25000, contract_year: 1, contract_status: "TAG", contract_info: "CL 1|TCV 25K|AAV 25K", silence_discord: 1, ...over } });
const route = async (setup, over) => { const restore = quiet(); try { return await inWindow(async () => { const { env, mfl } = fresh(setup); const r = await send(env, over); return { r, wrote: mfl.writes("salaries").length }; }); } finally { restore(); } };
const refused = ({ r, wrote }, rule) => { t.equal(r.json.status, "validation_fail", r.text.slice(0, 300)); t.equal(r.json.details.rule, rule); t.equal(wrote, 0, "nothing is written to MFL"); };

test("a player whose contract ran out is tagged", async () => { const x = await route({}); t.match(x.r.json.status, /^import_ok/, x.r.text.slice(0, 300)); t.ok(x.wrote >= 1); });
test("extended by ANOTHER team in an earlier season: still tagged", async () => {
  const x = await route({ prior: { "0003": [P({ contractStatus: "Vet-Ext1" })] }, now: { "0003": [P({ contractStatus: "Vet-Ext1" })] } });
  t.match(x.r.json.status, /^import_ok/, x.r.text.slice(0, 300));
});
test("an expired contract MFL still shows at one year does not stop the tag (Javonte Williams, 2026)", async () => { const x = await route({ now: { "0003": [P()] } }); t.match(x.r.json.status, /^import_ok/, x.r.text.slice(0, 300)); });
test("extended after the list was built: refused, nothing written", async () => {
  refused(await route({ now: { "0003": [P({ contractStatus: "Vet-Ext1", salary: 30000 })] } }), "tag_has_new_contract");
  refused(await route({ now: { "0003": [P({ contractStatus: "Vet-Ext2", salary: 20000, contractYear: 2 })] } }), "tag_has_new_contract");
  refused(await route({ prior: { "0003": [P({ contractStatus: "Vet-Ext1" })] }, now: { "0003": [P({ contractStatus: "Vet-Ext1", salary: 30000 })] } }), "tag_has_new_contract");
});
test("tagged last season, years left, another team's player, already tagged elsewhere: each refused", async () => {
  refused(await route({ prior: { "0003": [P({ contractStatus: "TAG" })] } }), "tag_two_in_a_row");
  refused(await route({ prior: { "0003": [P({ contractYear: 2 })] } }), "tag_not_expiring");
  refused(await route({ prior: { "0002": [P()] } }), "tag_not_on_final_roster");
  refused(await route({ now: { "0002": [P({ contractStatus: "TAG" })] } }), "tag_held_elsewhere");
});
test("last season's contracts can't be read: refused, and no override passes it", async () => {
  const x = await route({ fail: { 2025: { rosters: 503 } } }, { commish_limit_override: "tag_eligibility_unreadable", commish_override_reason: "testing the override" });
  refused(x, "tag_eligibility_unreadable"); t.equal(x.r.status, 503);
});
test("the commissioner can pass a named limit with a reason; the deadline flag alone doesn't", async () => {
  const two = { prior: { "0003": [P({ contractStatus: "TAG" })] } };
  refused(await route(two, { commish_override_flag: 1 }), "tag_two_in_a_row");
  const x = await route(two, { commish_limit_override: "tag_two_in_a_row", commish_override_reason: "ruled by the commissioner" });
  t.match(x.r.json.status, /^import_ok/, x.r.text.slice(0, 300));
});
test("an untag is not held to these", async () => { const x = await route({ now: { "0003": [P({ contractStatus: "TAG", salary: 25000 })] }, prior: { "0003": [P({ contractStatus: "TAG" })] } }, { submission_kind: "untag", contract_status: "Veteran", salary: 20000 }); t.ok(!/tag_/.test(String(x.r.json.details && x.r.json.details.rule)), x.r.text.slice(0, 300)); });
test("empty rosters are unreadable, not 'eligible'", () => { for (const bad of [null, {}, { "0003": [] }]) t.equal(tagEligibility({ season: 2026, franchiseId: "0003", playerId: "1", now: bad, prior: { "0003": [{ player_id: "1" }] } }).rule, "tag_eligibility_unreadable"); });

function pageFn(file, name) {
  const src = fs.readFileSync(path.join(ROOT, file), "utf8"), at = src.indexOf(`function ${name}(`); let i = src.indexOf("{", at), d = 0, j = i;
  for (; j < src.length; j++) { if (src[j] === "{") d++; else if (src[j] === "}" && !--d) { j++; break; } }
  return src.slice(at, j);
}
const safeInt = (v, d) => { const n = Number(v); return Number.isFinite(n) ? Math.trunc(n) : (d || 0); }, safeStr = (v) => (v == null ? "" : String(v));
const phone = new Function(`${pageFn("site/m/front_office_actions.js", "hasNewContractSincePlan")}; return hasNewContractSincePlan;`)();
const workbench = new Function("safeInt", "safeStr", `${pageFn("site/rosters/roster_workbench.js", "hasNewContractSincePlan")}; return hasNewContractSincePlan;`)(safeInt, safeStr);
const frontOffice = (STATE) => new Function("STATE", "safeInt", "safeStr", `${pageFn("site/rosters/v2/front_office.js", "currentRosterStateFor")}; return currentRosterStateFor;`)(STATE, safeInt, safeStr);
test("the three pages and the server agree on what a new contract is", () => {
  const plan = (status, salary = 20000) => ({ player_id: "1", franchise_id: "0003", contract_status: status, salary });
  for (const [years, status, salary, before, want] of [
    [0, "Veteran", 20000, "Veteran", false], [1, "Veteran", 20000, "Veteran", false], [1, "Vet-Ext1", 20000, "Vet-Ext1", false], [1, "EXT1", 20000, "EXT1", false],
    [1, "Vet-Ext1", 30000, "Veteran", true], [2, "Vet-Ext2-BL", 20000, "Vet-Ext1", true], [1, "EXT1", 20000, "Veteran", true], [1, "Vet-Ext1", 30000, "Vet-Ext1", true], [1, "TAG", 25000, "Veteran", false]]) {
    const row = plan(before), p = { id: "1", years, type: status, salary }, why = JSON.stringify([years, status, salary, before]);
    t.equal(phone({ contractYear: String(years), contractStatus: status, salary: String(salary) }, row), want, "phone " + why);
    t.equal(workbench({ players: [p] }, row), want, "workbench " + why);
    t.equal(frontOffice({ teams: [{ fid: "0003", players: [p] }], optimisticTags: {}, optimisticUntags: {} })("1", "0003", row).isExtended, want, "front office " + why);
    const server = tagEligibility({ season: 2026, franchiseId: "0003", playerId: "1", prior: { "0003": [{ player_id: "1", contract_year: "1", contract_status: before, salary: "20000" }] },
      now: { "0003": [{ player_id: "1", contract_year: String(years), contract_status: status, salary: String(salary) }] } });
    t.equal(server.rule === "tag_has_new_contract", want, "server " + why);
  }
});
test("the phone offers no tag for a player the plan marks ineligible", () => {
  const src = fs.readFileSync(path.join(ROOT, "site/m/front_office_actions.js"), "utf8");
  t.match(src, /is_tag_eligible\) !== 1\) return \{ kind: "none", reason: "not_eligible" \}/);
});
await run("tag_submit_eligibility");
