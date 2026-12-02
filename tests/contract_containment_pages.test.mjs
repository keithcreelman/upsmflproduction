// CONTRACT CONTAINMENT, page side: an owner's contract request is held, and the page (a) shows them the worker's
// "Received <time>" message, (b) sends it once, (c) still sends a tag request although loading a roster is refused.
// The page code itself runs here in a sandbox with a stand-in network.
//   node tests/contract_containment_pages.test.mjs
import fs from "node:fs";
import vm from "node:vm";
import { t, test, run } from "./fixtures/mini_test.mjs";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const MESSAGE = "Received Nov 30, 2026, 8:51:02 PM ET. The commissioner is entering contract changes for now, so no contract has changed yet. Your request and this time are saved.";
const HELD = { ok: false, status: "held_for_commissioner", code: "held_for_commissioner", error: MESSAGE, message: MESSAGE, details: { reason: MESSAGE, code: "held_for_commissioner" } };
const ONLY = { ok: false, code: "commissioner_only", error: "Loading or unloading a roster is commissioner-only for now. Nothing was changed." };
function network() {
  const calls = [];
  const fetch = async (url, init = {}) => {
    const roster = String(url).includes("/roster-workbench/action");
    calls.push({ url: String(url), roster, type: String((init.headers || {})["Content-Type"] || "") });
    const body = roster ? ONLY : HELD;
    return { ok: false, status: 403, text: async () => JSON.stringify(body), json: async () => body };
  };
  return { calls, fetch };
}
const sandbox = (extra) => {
  const alerts = [];
  const window = { alert: (m) => alerts.push(m), confirm: () => true };
  const ctx = vm.createContext({ window, URLSearchParams, URL, console: { log() {}, warn() {}, error() {} }, setTimeout, ...extra });
  return { ctx, window, alerts };
};

const PHONE = [
  ["front_office_mym_submit.js", "UPS_M_FO_MYM", "submitMym"],
  ["front_office_myac_submit.js", "UPS_M_FO_MYAC", "submitMyac"],
  ["front_office_extend_submit.js", "UPS_FRONT_OFFICE_EXT", "submitExtension"],
  ["front_office_restructure_submit.js", "UPS_FRONT_OFFICE_RSTR", "submitRestructure"],
  ["front_office_tag_submit.js", "UPS_FRONT_OFFICE_TAG", "submitTag"],
  ["front_office_tag_submit.js", "UPS_FRONT_OFFICE_TAG", "submitUntag"],
];
for (const [file, name, fn] of PHONE) {
  test(`phone ${fn}: shows the receipt message, sends the contract request once, reports not applied`, async () => {
    const net = network();
    const { ctx, window, alerts } = sandbox({ fetch: net.fetch });
    vm.runInContext(read(`site/m/${file}`), ctx);
    const row = { player_id: "15000", player_name: "Test", franchise_id: "0003", position: "WR", positional_group: "WR", side: "OFFENSE", tag_tier: 1, salary: 30000, tag_salary: 33000, prior_salary: 30000, contract_info: "CL 1|TCV 30K|AAV 30K" };
    const r = await window[name][fn]({ workerBase: "https://w.keith-creelman.workers.dev", leagueId: "74598", year: "2026", row, rosterRow: row, pid: "15000", fid: "0003", playerName: "Test", option: {}, calc: {}, contract: {} });
    t.deepEqual(alerts, [MESSAGE]);
    const contract = net.calls.filter((c) => !c.roster);
    t.equal(contract.length, 1, `${JSON.stringify(net.calls)} ${JSON.stringify(r)}`);
    t.equal(r.ok, false); t.match(r.error, /held for the commissioner, not applied/);
  });
}

// Pull one function's source out of a large page script.
function source(file, head) {
  const s = read(file);
  const at = s.indexOf(head);
  t.ok(at >= 0, `${file}: ${head}`);
  const indent = s.slice(s.lastIndexOf("\n", at) + 1, at);
  return s.slice(at, s.indexOf(`\n${indent}}\n`, at) + indent.length + 2);
}
const FO = "site/rosters/v2/front_office.js", RW = "site/rosters/roster_workbench.js";

test("desktop Front Office: the held answer is shown once, with no second send", async () => {
  const net = network();
  const { ctx, alerts } = sandbox({ fetch: net.fetch, appendViewerSessionQuery: (u) => u });
  vm.runInContext(source(FO, "async function postContractUpdate(url, payload)"), ctx);
  await vm.runInContext('postContractUpdate("https://w/commish-contract-update", { a: 1 }).then(() => "applied", (e) => e.message)', ctx)
    .then((m) => t.equal(m, "held for the commissioner, not applied"));
  t.deepEqual(alerts, [MESSAGE]); t.equal(net.calls.length, 1);
});
test("desktop Front Office: a tag request is still sent when loading the roster is refused", async () => {
  const sent = [], toasts = [];
  const refusal = Object.assign(new Error(ONLY.error), { code: "commissioner_only" });
  const { ctx } = sandbox({
    effectiveTagSalaryForRow: () => 33000, effectiveTagFormulaForRow: () => "x", fmtUSD: String, fmtK: String, pad4: String,
    LEAGUE_ID: "74598", SEASON: "2026", STATE: { me: { isAdmin: false } }, IS_DRY_RUN: false, EP_CONTRACT_UPDATE: () => "https://w/commish-contract-update",
    flashToast: (m) => toasts.push(m), postRosterAction: async (action) => { sent.push(action); throw refusal; },
    postContractUpdate: async (u, p) => { sent.push(`contract ${p.submission_kind}`); throw new Error("held for the commissioner, not applied"); },
  });
  vm.runInContext(source(FO, "async function submitTag(row)"), ctx);
  await vm.runInContext('submitTag({ player_id: "15000", player_name: "Test", franchise_id: "0003", side: "OFFENSE", tag_tier: 1 })', ctx);
  t.deepEqual(sent, ["load_player", "contract tag"], "no unload: nothing was loaded");
  t.match(toasts.at(-1), /Tag failed: held for the commissioner, not applied/);
});

test("older roster page: the held answer is shown once", async () => {
  const net = network();
  const { ctx, alerts } = sandbox({ fetch: net.fetch, appendViewerSessionQuery: (u) => u, isContractMutationSuccessStatus: () => false,
    safeStr: (v) => String(v == null ? "" : v).trim() });
  vm.runInContext([source(RW, "function parseMutationResult(text)"), source(RW, "function contractMutationErrorMessage("), source(RW, "function postContractUpdate(url, payload)")].join("\n"), ctx);
  const m = await vm.runInContext('postContractUpdate("https://w/commish-contract-update", { a: 1 }).then(() => "applied", (e) => e.message)', ctx);
  t.equal(m, "held for the commissioner, not applied"); t.deepEqual(alerts, [MESSAGE]);
});
test("older roster page: a tag request is still sent when loading the roster is refused", async () => {
  const sent = [], flashes = [];
  const refusal = Object.assign(new Error(ONLY.error), { code: "commissioner_only" });
  const text = (v) => String(v == null ? "" : v);
  const { ctx } = sandbox({
    state: {}, safeStr: text, safeInt: Number, conflictingTaggedPlayerForRow: () => null, tagSideLabel: text, formatContractK: text, formatPoints: text, formatRank: text,
    effectiveTagSalaryForRow: () => 33000, effectiveTagFormulaForRow: () => "x", tagDeadlineLabelForSeason: () => "", buildTagContractPayload: () => ({ L: "74598", YEAR: "2026", submission_kind: "tag" }),
    findTeamById: () => null, findStaleTagPlayerForSide: () => null, clearStaleTagContract: async () => null, IS_DRY_RUN_MODE: false, renderTeams: () => {}, setFlash: (k, m) => flashes.push(m),
    submitWorkerRosterAction: async (action) => { sent.push(action); throw refusal; },
    resolveWorkerContractUpdateEndpoint: () => "https://w/commish-contract-update",
    postContractUpdate: async (u, p) => { sent.push(`contract ${p.submission_kind}`); throw new Error("held for the commissioner, not applied"); },
    loadTagPlanData: async () => {}, refreshData: async () => {}, summarizeError: (e) => e.message,
  });
  vm.runInContext(source(RW, "function submitTagPlanSelection(row)"), ctx);
  await vm.runInContext('submitTagPlanSelection({ player_id: "15000", player_name: "Test", franchise_id: "0003", side: "OFFENSE" })', ctx);
  t.deepEqual(sent, ["load_player", "contract tag"]);
  t.match(flashes.at(-1), /Tag failed: held for the commissioner, not applied/);
});

const UNSAVED_TEXT = "Your sign-in wasn't sent. NOT saved, and no contract changed. Send it to the commissioner by Discord or text with the player, action and terms. That message's time counts as when you asked, not for terms you change later. League rules still apply.";
const UNSAVED = { ok: false, recorded: false, status: "unauthorized", code: "unauthenticated", error: UNSAVED_TEXT, reason: UNSAVED_TEXT, message: UNSAVED_TEXT, details: { reason: UNSAVED_TEXT } };
const refusing = () => { const calls = []; return { calls, fetch: async (url) => { calls.push(String(url)); return { ok: false, status: 401, text: async () => JSON.stringify(UNSAVED), json: async () => UNSAVED }; } }; };
for (const [file, name, fn] of PHONE) {
  test(`phone ${fn}: a request that was NOT saved is said so, and never called held`, async () => {
    const net = refusing();
    const { ctx, window, alerts } = sandbox({ fetch: net.fetch });
    vm.runInContext(read(`site/m/${file}`), ctx);
    const row = { player_id: "15000", player_name: "Test", franchise_id: "0003", position: "WR", positional_group: "WR", side: "OFFENSE", tag_tier: 1, salary: 30000, tag_salary: 33000, prior_salary: 30000, contract_info: "CL 1|TCV 30K|AAV 30K" };
    const r = await window[name][fn]({ workerBase: "https://w.keith-creelman.workers.dev", leagueId: "74598", year: "2026", row, rosterRow: row, pid: "15000", fid: "0003", playerName: "Test", option: {}, calc: {}, contract: {} });
    t.deepEqual(alerts, [UNSAVED_TEXT]); t.equal(r.ok, false); t.equal(r.error, "not saved, message the commissioner");
  });
}
for (const [label, setup] of [["desktop Front Office", () => [[source(FO, "async function postContractUpdate(url, payload)")], { appendViewerSessionQuery: (u) => u }]],
  ["older roster page", () => [[source(RW, "function parseMutationResult(text)"), source(RW, "function contractMutationErrorMessage("), source(RW, "function postContractUpdate(url, payload)")],
    { appendViewerSessionQuery: (u) => u, isContractMutationSuccessStatus: () => false, safeStr: (v) => String(v == null ? "" : v).trim() }]]]) {
  test(`${label}: a request that was NOT saved is shown and stays on screen`, async () => {
    const net = refusing(); const [code, extra] = setup();
    const { ctx, alerts } = sandbox({ fetch: net.fetch, ...extra });
    vm.runInContext(code.join("\n"), ctx);
    const m = await vm.runInContext('postContractUpdate("https://w/commish-contract-update", { a: 1 }).then(() => "applied", (e) => e.message)', ctx);
    t.equal(m, "not saved, message the commissioner"); t.deepEqual(alerts, [UNSAVED_TEXT]);
  });
}

await run("contract_containment_pages");
