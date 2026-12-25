// The three screens that list a season's cap adjustments, drawn by the shipped page code over the REAL worker routes:
// Front Office (its totals, Cap Adjustments popup and Cap Planning), its Salary Adjustments tab, and the phone's Cap Adj tab.
// L is a league from carried_league.mjs. No network.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { callWorker } from "./worker_harness.mjs";
import { loadFrontOfficeV2 } from "./front_office_v2_harness.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
export const TEAMS = ["0001", "0002", "0004", "0005", "0012"];
export const each = (f) => Object.fromEntries(TEAMS.map((fid) => [fid, f(fid)]));
const get = async (L, u) => { const x = new URL(String(u)); return (await callWorker(L.env, "GET", x.pathname + x.search)).json; };

// The desktop Front Office's own loaders. `between` runs after it has read MFL's list and before it reads the carried charges
// (or the other way round), which is when a charge can move. `listDown`: this page's own read of MFL's list fails.
export async function frontOffice(L, { year = "2027", between = null, listFirst = true, listDown = false, team = "__all__", players = {} } = {}) {
  const boxes = [], card = { innerHTML: "" };
  const want = ["loadMflSalaryAdjustments", "loadNextSeasonDropPenalties", "mergeMflSalaryAdjustments", "applyCarriedCharges", "capAdjTotal", "showAdjPopup", "renderCapDetailBody", "carriedNote", "loadCapRoom", "renderContractSummary", "renderCapSummary"];
  const { hooks: H } = loadFrontOfficeV2({ location: { href: `https://example.com/front_office.html?L=74598&YEAR=${year}` } }, {
    hooks: want.filter((k) => read("site/rosters/v2/front_office.js").includes("function " + k)),
    globals: { fetch: async (u) => { if (listDown && /mfl-export/.test(String(u))) return new Response("{}", { status: 503 }); return new Response(JSON.stringify(await get(L, u)), { status: 200 }); } },
    document: { querySelector: (s) => (s === "#fo-contract-summary" ? card : null), createElement: () => { const e = { style: {}, classList: { add() {}, contains: () => false }, addEventListener() {}, setAttribute() {}, appendChild() {} }; boxes.push(e); return e; } },
  });
  let mfl, next, room;
  const list = async () => { mfl = await H.loadMflSalaryAdjustments(year); }, carried = async () => { next = await H.loadNextSeasonDropPenalties(year); if (H.loadCapRoom) room = await H.loadCapRoom(year); };
  for (const step of listFirst ? [list, between, carried] : [carried, between, list]) if (step) await step();
  const teams = TEAMS.map((fid) => ({ fid, name: "Team " + fid, players: players[fid] || [], summary: { adj_cut: 0, adj_trade: 0, adj_other: 0 } }));
  H.mergeMflSalaryAdjustments(teams, mfl); if (H.applyCarriedCharges) H.applyCarriedCharges(teams, mfl, next, room);
  Object.assign(H.STATE, { teams, adjByFid: mfl.byFid, nextSeasonAdj: next, selectedTeamId: team, tagData: {}, tagPointsData: {} });
  H.showAdjPopup(); const popup = boxes[boxes.length - 1].innerHTML;
  const plan = (fid) => { try { return H.renderCapDetailBody(teams.find((x) => x.fid === fid)); } catch (e) { return "ERR " + e.message; } };
  // The summary cards above every tab, and the Cap Planning table: for the team picked, or for all of them.
  const cards = (fid = team) => { H.STATE.selectedTeamId = fid; H.renderContractSummary(); return card.innerHTML; };
  return { cards, table: () => H.renderCapSummary(), totals: each((fid) => H.capAdjTotal(teams.find((x) => x.fid === fid).summary)), popup, plan, teams, H };
}

// Front Office → Salary Adjustments. `at` is the page's season, `year` the season picked in the filter.
export async function ledgerTab(L, { at = "2027", year = "", team = "", type = "", edit = null } = {}) {
  const src = read("site/rosters/v2/front_office.js"), els = {};
  const el = (id) => (els[id] = els[id] || { innerHTML: "", addEventListener() {} });
  const c = vm.createContext({
    console, STATE: { me: null, teams: [], saladjFilter: { year, team, type } }, SEASON: at, LEAGUE_ID: "74598",
    $: (s) => el(s), $$: () => [], apiUrl: (p) => "https://worker.test" + p,
    fetchJSON: async (u) => { const j = await get(L, u); if (edit) edit(j); return j; },
    escapeHtml: (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"),
    safeInt: (v, d) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; }, pad4: (v) => String(v || "").padStart(4, "0"),
    money: (n) => { const v = Math.round(Number(n) || 0); return (v < 0 ? "-" : "") + "$" + Math.abs(v).toLocaleString("en-US"); },
  });
  vm.runInContext(src.slice(src.indexOf("  const SALADJ_TYPE_ORDER"), src.indexOf("  function renderActivityTab() {")) + "\nthis.render = renderSalaryAdjustmentsTab;", c);
  await c.render();
  return el("#fo-saladj-body").innerHTML;
}

// The phone's Contracts → Cap Adj tab. `cur` is the phone's season, `year` the season picked.
export async function phoneCapAdj(L, fid = "", { cur = "2027", year = cur } = {}) {
  let html = "", head = "";
  const body = { set innerHTML(v) { html = v; }, get innerHTML() { return html; } }, none = { addEventListener() {} };
  const box = { set innerHTML(v) { head = v; }, get innerHTML() { return head; }, querySelector: (s) => (s === ".ups-m-adj-body" ? body : none) };
  const U = { safeStr: (v) => (v == null ? "" : String(v)), safeInt: (v, d) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; }, escapeHtml: (s) => String(s), fmtUsd: (n) => (n < 0 ? "-" : "") + "$" + Math.abs(n).toLocaleString("en-US") };
  const M = { util: U, data: {}, state: { ctx: { year: cur, leagueId: "74598" }, franchises: [], adjTeamFilter: fid, adjYear: year }, api: { workerUrl: (p) => "https://worker.test" + p }, route: { registerView() {} } };
  const win = { UPS_MOBILE: M, addEventListener() {} };
  let done; const ready = new Promise((r) => { done = r; });
  vm.runInNewContext(read("site/m/views/contracts.js").replace(/\}\)\(\);\s*$/, "  window.__adj = renderContractAdjustments;\n})();"), {
    window: win, document: { createElement: () => box }, console, encodeURIComponent, parseInt, setTimeout,
    fetch: async (u) => { const j = await get(L, u); setTimeout(done, 5); return { json: async () => j }; } });
  win.__adj({ appendChild() {} }); await ready;
  return html;
}
