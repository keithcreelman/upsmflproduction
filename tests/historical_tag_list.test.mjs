// The list of past tags (site/ccc/tag_submissions.json) names the team that TAGGED each player, and never changes what a
// page offers for the season being played.
//
// It was built from Week 1 rosters: 13 tags sat with the team holding the player in September, one was listed twice and 40
// were absent. Front Office also ignored the season, so a past tag could turn a player's Tag button into "Submitted".
// Runs the real page code offline.
//   node tests/historical_tag_list.test.mjs
import fs from "node:fs";
import vm from "node:vm";
import { loadFrontOfficeV2 } from "./fixtures/front_office_v2_harness.mjs";
import { t, test, run } from "./fixtures/mini_test.mjs";

const json = (p) => JSON.parse(fs.readFileSync(new URL(`../site/ccc/${p}`, import.meta.url), "utf8"));
const LIST = json("tag_submissions.json"), TRACKING = json("tag_tracking.json");
const CYCLE = String(TRACKING.meta.tracking_for_season);
const plain = (x) => JSON.parse(JSON.stringify(x));

test("each tag is listed once, in the shape the pages read", () => {
  t.equal(new Set(LIST.rows.map((r) => `${r.season}|${r.player_id}`)).size, LIST.rows.length);
  for (const r of LIST.rows) {
    t.deepEqual(Object.keys(r), ["season", "franchise_id", "franchise_name", "player_id", "player_name", "pos", "side", "tag_salary", "submitted_at_utc"]);
    t.equal(r.side, ["QB", "RB", "WR", "TE"].includes(r.pos) ? "OFFENSE" : "DEFENSE", `${r.season} ${r.player_name}`);
  }
});

test("every tag carried out from 2017 to 2025 is there", () => {
  const n = {};
  for (const r of LIST.rows) n[r.season] = (n[r.season] || 0) + 1;
  const want = { 2017: 8, 2018: 7, 2019: 8, 2020: 8, 2021: 10, 2022: 8, 2023: 11, 2024: 11, 2025: 11 };
  for (const [season, count] of Object.entries(want)) t.equal(n[season], count, season);
});

test("the 13 corrected tags are with the team that tagged the player", () => {
  // season, player, tagging team, the team the old list named
  const fixed = [
    [2025, "14893", "0007", "0006"], [2024, "13737", "0008", "0001"], [2023, "13319", "0008", "0005"], [2023, "11675", "0001", "0006"],
    [2023, "13404", "0009", "0007"], [2022, "13214", "0002", "0001"], [2021, "11671", "0008", "0004"], [2021, "12164", "0006", "0005"],
    [2021, "13404", "0001", "0006"], [2021, "11232", "0009", "0010"], [2018, "10261", "0001", "0005"], [2018, "9448", "0010", "0012"],
    [2017, "9448", "0006", "0010"]];
  for (const [season, pid, tagger] of fixed) {
    t.deepEqual(LIST.rows.filter((r) => r.season === String(season) && r.player_id === pid).map((r) => r.franchise_id), [tagger], `${season} ${pid}`);
  }
});

test("this season's tags are on record, apart from the list the pages read", () => {
  const now = LIST.tagged_this_season;
  t.equal(now.season, "2026"); t.equal(now.tags.length, 10);
  t.deepEqual(now.tags.map((r) => `${r.franchise_id} ${r.player_id} ${r.tag_salary}`).sort(), ["0001 15001 4000", "0001 15287 51000", "0003 15253 19000", "0004 13198 10000", "0005 15256 30000",
    "0006 15237 37000", "0006 16241 3000", "0007 13130 62000", "0009 15762 51000", "0010 12616 16000"]);
  for (const r of now.tags) { t.equal(r.season, now.season); t.ok(!LIST.rows.some((x) => x.season === r.season && x.player_id === r.player_id)); }
  // one tag a side for each team, the league's limit
  t.equal(new Set(now.tags.map((r) => r.franchise_id + r.side)).size, now.tags.length);
  t.ok(!Array.isArray(LIST.submissions), "a second list some pages would read");
});

test("no row is for the season being tagged: a page would read it as a live tag", () => {
  t.deepEqual(LIST.rows.filter((r) => Number(r.season) >= Number(CYCLE)), []);
});

// Front Office's Tagging table, drawn by the page's own code. Before the tag deadline, so an open row shows a Tag button.
async function tagTable(rows, tracking = TRACKING) {
  const NOW = Date.parse(`${tracking.meta.tracking_for_season}-04-01T12:00:00Z`);
  class Clock extends Date { constructor(...a) { super(...(a.length ? a : [NOW])); } static now() { return NOW; } }
  const fetch = async (u) => ({ ok: true, status: 200, json: async () => (String(u).includes("tag_submissions") ? { rows } : tracking) });
  const { hooks } = loadFrontOfficeV2({ location: { href: `https://example.com/site/rosters/v2/front_office.html?YEAR=${tracking.meta.tracking_for_season}` } },
    { hooks: ["loadTagPlanData", "renderTagEligible"], globals: { fetch, Date: Clock } });
  hooks.STATE.tagData = null; hooks.STATE.tagDataLoading = false;
  await hooks.loadTagPlanData();
  t.equal(hooks.STATE.tagData.rows.length, tracking.rows.length);
  return hooks.renderTagEligible();
}
const tagOf = (r, season) => ({ season, franchise_id: r.franchise_id, player_id: r.player_id, side: ["QB", "RB", "WR", "TE"].includes(r.positional_grouping) ? "OFFENSE" : "DEFENSE", tag_salary: 1000 });

test("Front Office: the list of past tags changes nothing in the Tagging table", async () => {
  t.equal(await tagTable(LIST.rows), await tagTable([]));
});

test("Front Office: a tag from an earlier season never reads as Submitted; one from this season does", async () => {
  const open = TRACKING.rows.filter((r) => r.is_tag_eligible);
  t.ok(open.length > 100);
  t.doesNotMatch(await tagTable(open.map((r) => tagOf(r, String(CYCLE - 1)))), /Submitted/);
  t.match(await tagTable([tagOf(open[0], CYCLE)]), /Submitted/);
});

test("2027 table: no past tag keeps a player from being tagged, Jonathan Taylor (tagged 2025) included", async () => {
  const past = [...new Map(LIST.rows.map((r) => [r.player_id, r])).values()];
  t.ok(past.some((r) => r.player_id === "14802"));
  const like = TRACKING.rows.find((r) => r.is_tag_eligible);
  const rows = past.map((r) => ({ ...like, player_id: r.player_id, player_name: r.player_name, franchise_id: r.franchise_id, positional_grouping: r.pos }));
  const table = await tagTable(LIST.rows, { meta: { ...TRACKING.meta, tracking_for_season: 2027 }, rows });
  t.doesNotMatch(table, /Submitted/);
  t.equal(table, await tagTable([], { meta: { ...TRACKING.meta, tracking_for_season: 2027 }, rows }));
});

test("phone pages and the native player actions: the list changes no tag action this season or next", () => {
  const window = {};
  vm.runInNewContext(fs.readFileSync(new URL("../site/m/front_office_actions.js", import.meta.url), "utf8"), { window, console, Date });
  const act = (r, fid, currentSeason, tagSubmissions) => plain(window.UPS_FRONT_OFFICE_ACTIONS.tagActionForPlayer({
    rosterRow: { id: r.player_id }, fid, rosterRowsWithPos: [], tagTracking: TRACKING.rows, tagSubmissions, currentSeason }));
  const players = TRACKING.rows.concat(LIST.rows);
  for (const season of [CYCLE, String(Number(CYCLE) + 1)]) {
    t.deepEqual(players.map((r) => act(r, r.franchise_id, season, LIST.rows)), players.map((r) => act(r, r.franchise_id, season, [])), season);
  }
});

run("historical_tag_list");
