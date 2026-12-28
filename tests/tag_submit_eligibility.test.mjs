// A tag is checked against MFL's contracts at the moment it is sent, not against the list the page was built from (canon §C8).
//   node tests/tag_submit_eligibility.test.mjs
// The REAL /commish-contract-update route under Node (tests/fixtures/worker_harness.mjs), and the pages' own functions.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, quiet } from "./fixtures/worker_harness.mjs";
import { applyMigrations } from "./fixtures/d1_sqlite.mjs";
import { tagEligibility, tagSlotTaken } from "../worker/src/tag_eligibility.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const P = (over) => ({ id: "15000", salary: 20000, status: "ROSTER", contractYear: 1, contractStatus: "Veteran", contractInfo: "CL 1| TCV 20K| AAV 20K", ...over });
const other = { id: "14056", salary: 5000, contractYear: 2, contractStatus: "Veteran", contractInfo: "CL 2" };
// before the 2026 tag deadline (May 21, 2026)
const inWindow = async (fn) => { const real = Date.now; const at = Date.parse("2026-05-10T16:00:00Z"); Date.now = () => at; try { return await fn(); } finally { Date.now = real; } };

function fresh({ prior = { "0003": [P()] }, now = { "0003": [P({ contractYear: 0 })] }, fail, salaries = [], positions, book = [] } = {}) {
  const env = makeWorkerEnv({ YEAR: "2026", LEAGUE_ID: "74598" }), mfl = makeMfl();
  mfl.st.rostersByYear = { 2025: { "0001": [other], ...prior } };
  mfl.st.rosters = { "0001": [other], ...now };
  mfl.st.salaries = [{ id: "15000", salary: "20000", contractYear: "0", contractStatus: "Veteran", contractInfo: "CL 1" }, ...salaries];
  if (positions) mfl.st.positions = positions;
  applyMigrations(env.UPS_MFL_DB, ["0029_tag_submissions.sql", "0030_tag_master.sql"]);
  env.UPS_MFL_DB.raw.exec("ALTER TABLE ups_tag_submissions ADD COLUMN dry_run INTEGER NOT NULL DEFAULT 0");   // 0036
  for (const b of book) env.UPS_MFL_DB.raw.prepare("INSERT INTO ups_tag_master (league_id, season, franchise_id, tag_side, player_id, player_name, tagged_at_utc, updated_at_utc) VALUES ('74598','2026',?,?,?,?,'x','x')").run(...b);
  if (fail) mfl.st.exportFailByYear = fail;
  mfl.install();
  return { env, mfl };
}
const send = (env, over, who = "&MFL_USER_ID=tok-commish") => callWorker(env, "POST", `/commish-contract-update?L=74598&YEAR=2026${who}`, { body: {
  type: "MANUAL_CONTRACT_UPDATE", submission_kind: "tag", L: "74598", YEAR: "2026", player_id: "15000", player_name: "Test", franchise_id: "0003", franchise_name: "Gride",
  position: "WR", tag_side: "OFFENSE", salary: 25000, contract_year: 1, contract_status: "TAG", contract_info: "CL 1|TCV 25K|AAV 25K", silence_discord: 1, ...over } });
const route = async (setup, over, who) => { const restore = quiet(); try { return await inWindow(async () => { const { env, mfl } = fresh(setup); const r = await send(env, over, who); return { r, env, mfl, wrote: mfl.writes("salaries").length }; }); } finally { restore(); } };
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
test("on another team's roster now, with the same one-year row: refused", async () => refused(await route({ now: { "0002": [P()] } }), "tag_on_another_team"));

// ── one tag per side ──
const TAGGED = (id, over) => ({ id, salary: 9000, contractYear: 1, contractStatus: "TAG", contractInfo: "CL 1", ...over });
const sal = (id) => ({ id, salary: "9000", contractYear: "1", contractStatus: "TAG", contractInfo: "CL 1" });
const POS = { 15000: "WR", 20001: "RB", 20002: "LB" };
test("the side is used: refused; a tag on the other side doesn't count", async () => {
  refused(await route({ now: { "0003": [P({ contractYear: 0 }), TAGGED("20001")] }, salaries: [sal("20001")], positions: POS }), "tag_side_used");
  const x = await route({ now: { "0003": [P({ contractYear: 0 }), TAGGED("20002")] }, salaries: [sal("20002")], positions: POS }); t.match(x.r.json.status, /^import_ok/, x.r.text.slice(0, 300));
});
test("a tag traded in is the other team's; one this team placed and traded away is still its own", async () => {
  const got = await route({ now: { "0003": [P({ contractYear: 0 }), TAGGED("20001")] }, salaries: [sal("20001")], positions: POS, book: [["0002", "OFFENSE", "20001", "Traded In"]] });
  t.match(got.r.json.status, /^import_ok/, got.r.text.slice(0, 300));
  const gave = { now: { "0003": [P({ contractYear: 0 })], "0002": [TAGGED("20001")] }, salaries: [sal("20001")], positions: POS };
  refused(await route({ ...gave, book: [["0003", "OFFENSE", "20001", "Traded Away"]] }), "tag_side_used");
  t.match((await route(gave)).r.json.status, /^import_ok/, "another team's own tag is nothing to do with this one");
});
test("an override of an eligibility limit never passes a used side", async () => {
  const x = await route({ prior: { "0003": [P({ contractStatus: "TAG" })] }, now: { "0003": [P({ contractYear: 0 }), TAGGED("20001")] }, salaries: [sal("20001")], positions: POS },
    { commish_limit_override: "tag_two_in_a_row,tag_side_used", commish_override_reason: "ruled by the commissioner" });
  refused(x, "tag_side_used");
});
test("the page's side doesn't match MFL's position, or the position can't be read: refused", async () => {
  refused(await route({}, { tag_side: "DEFENSE" }), "tag_side_mismatch");
  refused(await route({ positions: { 20001: "RB" } }), "tag_eligibility_unreadable");
});
test("who placed the tags can't be read: refused", async () => {
  const restore = quiet(); try { await inWindow(async () => {
    const { env, mfl } = fresh(), real = env.UPS_MFL_DB.prepare.bind(env.UPS_MFL_DB); env.UPS_MFL_DB.prepare = (q) => { if (/FROM ups_tag_master WHERE season/.test(q)) throw new Error("D1 down"); return real(q); };
    refused({ r: await send(env), wrote: mfl.writes("salaries").length }, "tag_eligibility_unreadable"); }); } finally { restore(); }
});
test("a slot row for a tag no longer in effect doesn't hold the side", () => t.equal(tagSlotTaken({ side: "OFFENSE", franchiseId: "0003", playerId: "1", onRoster: { OFFENSE: [] }, tagged: {}, book: [{ franchise_id: "0003", tag_side: "OFFENSE", player_id: "9" }] }).length, 0));

// ── who may send, and sending twice ──
const kept = (env) => env.UPS_MFL_DB.raw.prepare("SELECT value FROM ups_settings WHERE key LIKE 'contract_receipt:%'").all().map((r) => JSON.parse(r.value));
test("no sign-in, a made-up one, or another team's owner: refused and nothing kept", async () => {
  for (const [who, http] of [["", 401], ["&MFL_USER_ID=made-up", null], ["&MFL_USER_ID=tok-C", 403]]) {
    const x = await route({}, {}, who); t.ok(x.r.status >= 401 && x.r.status < 600 && (!http || x.r.status === http), `${who}: ${x.r.status} ${x.r.text.slice(0, 160)}`); t.equal(x.r.json.ok, false);
    t.equal(x.wrote, 0); let rows = []; try { rows = kept(x.env); } catch (e) { t.match(String(e.message), /no such table/); } t.equal(rows.length, 0, who);
  }
});
test("the owner's own good tag is kept for the commissioner, with no false warning", async () => {
  const x = await route({ now: {} }, {}, "&MFL_USER_ID=tok-O"); t.equal(x.r.json.code, "held_for_commissioner", x.r.text.slice(0, 300)); t.equal(x.wrote, 0);
  t.ok(!/on your roster/.test(x.r.json.message), x.r.json.message); const [k] = kept(x.env); t.equal(k.tag_check, undefined); t.equal(k.roster_check, undefined);
});
test("the owner is told why a tag can't go in, and his time is still on record", async () => {
  const x = await route({ now: { "0003": [P({ contractStatus: "Vet-Ext1", salary: 30000 })] } }, {}, "&MFL_USER_ID=tok-O");
  t.equal(x.r.json.code, "tag_not_eligible", x.r.text.slice(0, 300)); t.equal(x.r.json.status, "held_for_commissioner", "every page shows the message for this status"); t.equal(x.wrote, 0);
  t.match(x.r.json.message, /^This tag can't go in\. He already has a contract for 2026/); const [k] = kept(x.env); t.equal(k.tag_check.rule, "tag_has_new_contract"); t.ok(k.received_at_utc);
});
test("the owner's tag couldn't be checked: said so, not called eligible", async () => {
  const x = await route({ fail: { 2025: { rosters: 503 } } }, {}, "&MFL_USER_ID=tok-O"); t.equal(x.r.json.code, "tag_not_checked", x.r.text.slice(0, 300)); t.match(x.r.json.message, /isn't confirmed/); t.equal(kept(x.env)[0].tag_check.rule, "tag_eligibility_unreadable");
});
test("the same tag sent twice, one after the other or at once, reaches MFL once", async () => {
  const restore = quiet(); try { await inWindow(async () => {
    for (const both of [async (go) => [await go(), await go()], (go) => Promise.all([go(), go()])]) {
      const { env, mfl } = fresh(); const answers = await both(() => send(env, { submitted_at_utc: "2026-05-10T15:59:00Z" }));
      t.equal(mfl.writes("salaries").length, 1, answers.map((a) => a.text.slice(0, 160)).join(" | ")); t.equal(env.UPS_MFL_DB.raw.prepare("SELECT COUNT(*) n FROM ups_tag_submissions WHERE action='tag'").get().n, 1);
    }
  }); } finally { restore(); }
});

// ── the phone page and shared card ──
test("a refused tag never takes a player off the roster he was already on", async () => {
  const src = fs.readFileSync(path.join(ROOT, "site/m/front_office_tag_submit.js"), "utf8"), row = { franchise_id: "0003", player_id: "15000", player_name: "Test", position: "WR", side: "OFFENSE", tag_base_bid: 25000 };
  for (const [skipped, undo] of [[true, 0], [false, 1]]) {
    const sent = [], answer = (status, body) => Promise.resolve({ ok: status < 300, status, text: async () => JSON.stringify(body) });
    const window = { alert() {} }; new Function("window", "fetch", src)(window, (u, o) => { const b = String(o.body); sent.push(b); return /load_player/.test(b) ? answer(200, { ok: true, skipped }) : answer(422, { ok: false, status: "validation_fail", error: "He already has a contract" }); });
    const r = await window.UPS_FRONT_OFFICE_TAG.submitTag({ workerBase: "http://x", leagueId: "74598", year: "2026", row }); t.equal(r.ok, false);
    t.equal(sent.filter((b) => /"unload_player"/.test(b)).length, undo, `already on the roster: ${skipped}`);
  }
});
test("the phone's Tagging page reads his contract as it is now, and the pages refuse a player on another team", () => {
  const src = fs.readFileSync(path.join(ROOT, "site/m/front_office_actions.js"), "utf8"), window = {}; new Function("window", src)(window); const act = window.UPS_FRONT_OFFICE_ACTIONS.tagActionForPlayer;
  const plan = { player_id: "15000", franchise_id: "0003", is_tag_eligible: 1, contract_status: "Veteran", salary: 20000, tag_side: "OFFENSE", position: "WR" };
  const ask = (rosterRow, more) => { const a = act({ rosterRow, fid: "0003", tagTracking: [plan], currentSeason: "2026", ...more }); return a.reason || a.kind; };
  t.equal(ask({ id: "15000", contractStatus: "Veteran" }), "tag"); t.equal(ask({ id: "15000", contractStatus: "Vet-Ext1", contractYear: "1", salary: "30000" }, { onTeam: "0003" }), "has_new_contract");
  t.equal(ask({ id: "15000", contractStatus: "Veteran", contractYear: "1", salary: "20000" }, { onTeam: "0002" }), "on_another_team");
  t.match(fs.readFileSync(path.join(ROOT, "site/m/views/tagging.js"), "utf8"), /getRosterFor\(own\.fid\)/);
});
test("on another team's roster now: Front Office and the workbench offer no tag either; a player on nobody's roster is still offered", () => {
  const row = { player_id: "1", franchise_id: "0003" }, him = [{ id: "1", years: 1, type: "Veteran", salary: 20000 }];
  for (const [mine, theirs, want] of [[him, [], false], [[], him, true], [[], [], false]]) {
    const fo = frontOffice({ teams: [{ fid: "0003", players: mine }, { fid: "0002", players: theirs }], optimisticTags: {}, optimisticUntags: {} })("1", "0003", row); t.equal(!!fo.onAnotherTeam, want, "front office");
    const teams = [{ id: "0003", players: mine }, { id: "0002", players: theirs }]; t.equal(new Function("state", "safeStr", `${pageFn("site/rosters/roster_workbench.js", "onAnotherTeam")}; return onAnotherTeam;`)({ teams }, safeStr)(teams[0], row), want, "workbench");
  }
  t.match(fs.readFileSync(path.join(ROOT, "site/rosters/v2/front_office.js"), "utf8"), /live\.onAnotherTeam\) return false/); t.match(fs.readFileSync(path.join(ROOT, "site/rosters/roster_workbench.js"), "utf8"), /else if \(onAnotherTeam\(team, row\)\)/);
});
await run("tag_submit_eligibility");
