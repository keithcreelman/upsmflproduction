// A January pickup or trade keeps its extension window (the off-season after the 2026 season).
//
// The shared window rule compared the YEAR of the pickup with the season, so a player added or traded for on or after Jan 1
// Eastern Time counted as "not acquired this season": no Extend option inside a valid four-week window, while the server,
// which reads the season's own transaction log and only the age of the acquisition, accepted the same extension.
//
// Each case runs the page's rule (site/shared/contract_windows.js) and the server's (worker/src/extension_eligibility.js) on
// the same MFL transaction rows and the same clock, and they have to agree.
//   node tests/extension_window_new_year.test.mjs
import fs from "node:fs";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { evaluateExtensionEligibility, latestAcquisition } from "../worker/src/extension_eligibility.js";
import { loadFrontOfficeV2 } from "./fixtures/front_office_v2_harness.mjs";
await import("../site/shared/contract_windows.js");
const CW = globalThis.UPS_CONTRACT_WINDOWS;

const at = (iso) => Date.parse(iso), DAY = 86400000, FID = "0008", PID = "100";
const SEPT = { 2026: "2026-09-06" };
const mayDeadline = (y) => new Date(Date.UTC(y, 4, 28, 4));
const log = (rows) => ({ transactions: { transaction: rows } });
const row = (kind, iso) => {
  const timestamp = String(at(iso) / 1000);
  if (kind === "trade") return { type: "TRADE", franchise: "0003", franchise1_gave_up: PID + ",", franchise2: FID, franchise2_gave_up: "200,", timestamp };
  if (kind === "waiver") return { type: "BBID_WAIVER", franchise: FID, transaction: `${PID},|1000|`, timestamp };
  return { type: "FREE_AGENT", franchise: FID, transaction: `${PID},|`, timestamp };
};

function page(tx, season, nowMs, status = "Vet-WW") {
  const a = CW.buildAcquisitionIndex(tx).byKey[`${FID}:${PID}`];
  return CW.standardExtensionWindow(
    { years: 1, type: status, special: "CL 1| TCV 4K| AAV 4K", acquisitionTypeLabel: a ? a.label : "", acquisitionDate: a ? a.date : "", acquisitionUnix: a ? a.unix : 0 },
    { season, contractDeadlineYmd: SEPT[season] || null, isRookieLikeStatus: (s) => /rookie/.test(s), tagDeadlineDate: mayDeadline, nowMs });
}
function server(tx, season, nowMs, status = "Vet-WW") {
  return evaluateExtensionEligibility({
    request: { player_id: PID, from_franchise_id: FID }, nowUnix: Math.floor(nowMs / 1000),
    facts: { tradeLeagueId: "74598", tradeSeason: String(season || ""), currentSeason: String(season || ""), ownerFid: FID,
      contract: { cy: "1", status, salary: "4000", info: "CL 1| TCV 4K| AAV 4K" }, tagged: false,
      septDeadlineUnix: SEPT[season] ? CW.extensionVeteranDeadlineUnixMs(SEPT[season]) / 1000 : null,
      rookieFinalYearWindowOpen: nowMs <= mayDeadline(Number(season) + 1).getTime(),
      acquisition: latestAcquisition(tx, PID, FID), extension: { thisSeason: false, pairActive: false }, restructuredSinceOffer: false,
      plan: { year1Salary: 4000 } },
  });
}
const both = (tx, season, iso) => { const n = at(iso); return `page ${page(tx, season, n).in_window}, server ${server(tx, season, n).ok}`; };
const YES = "page true, server true", NO = "page false, server false";

// When he was acquired (Eastern Time), across the year boundary.
const ACQUIRED = ["2026-12-31T18:59:00-05:00", "2026-12-31T19:01:00-05:00", "2026-12-31T23:59:00-05:00", "2027-01-01T00:01:00-05:00",
  "2027-01-04T09:00:00-05:00", "2027-01-08T19:59:00-05:00", "2027-01-08T20:01:00-05:00", "2027-01-17T09:00:00-05:00", "2027-02-02T09:00:00-05:00"];

for (const kind of ["waiver", "free agent", "trade"]) {
  test(`${kind}: whatever side of New Year he arrived, the window opens and closes at the same instants as the server's`, () => {
    for (const iso of ACQUIRED) {
      const tx = log([row(kind, iso)]), opens = at(iso) + (kind === "trade" ? 0 : 14 * DAY), closes = at(iso) + 28 * DAY;
      const see = (ms) => both(tx, 2026, new Date(ms).toISOString());
      if (kind !== "trade") t.equal(see(opens - 1000), NO, `${iso}: a second before day 15`);
      t.equal(see(opens), YES, `${iso}: opens`);
      t.equal(see(closes), YES, `${iso}: the last instant`);
      t.equal(see(closes + 1000), NO, `${iso}: a second after`);
    }
  });
}

test("page and server agree at every instant that matters, for every acquisition time", () => {
  const nows = ["2026-12-31T18:59:00-05:00", "2026-12-31T19:01:00-05:00", "2026-12-31T23:59:00-05:00", "2027-01-01T00:01:00-05:00", "2027-01-04T12:00:00-05:00",
    "2027-01-08T19:59:00-05:00", "2027-01-08T20:01:00-05:00", "2027-01-17T12:00:00-05:00", "2027-02-02T12:00:00-05:00", "2027-02-20T12:00:00-05:00"];
  let open = 0;
  for (const kind of ["waiver", "free agent", "trade"]) for (const acq of [...ACQUIRED, "2026-12-10T09:00:00-05:00", "2026-12-20T09:00:00-05:00"]) for (const now of nows) {
    if (at(now) < at(acq)) continue;
    const got = both(log([row(kind, acq)]), 2026, now);
    t.ok(got === YES || got === NO, `${kind} ${acq} seen ${now}: ${got}`);
    if (got === YES) open += 1;
  }
  t.ok(open > 40, "the sweep covers open windows, not only closed ones: " + open);
});

test("last season's acquisition still opens nothing this season", () => {
  t.equal(page(log([row("trade", "2025-12-30T12:00:00-05:00")]), 2026, at("2026-12-31T12:00:00-05:00")).basis, "Veteran — September contract deadline");
  t.equal(page(log([row("trade", "2025-11-27T12:00:00-05:00")]), 2026, at("2026-09-28T12:00:00-04:00")).in_window, false);
});

test("a rookie contract in its final year keeps the May deadline when he is traded in January", () => {
  const tx = log([row("trade", "2027-01-05T12:00:00-05:00")]), now = at("2027-03-01T12:00:00-05:00");
  const p = page(tx, 2026, now, "Rookie-Draft");
  t.equal(p.basis, "Rookie — last day to submit Thursday, May 27, 2027 (locks 12:00 a.m. ET Friday)"); t.equal(p.in_window, true);
  t.equal(server(tx, 2026, now, "Rookie-Draft").ok, true);
});

test("MFL renewed and 2027 active: the 2026 pickup isn't in 2027's log, and page and server give the same answer", () => {
  t.equal(both(log([]), 2027, "2027-01-25T12:00:00-05:00"), NO);
});

test("season unknown: nothing is open, and the calendar never stands in for it", () => {
  for (const season of [undefined, null, "", 0, NaN]) {
    const w = page(log([row("trade", "2027-01-04T09:00:00-05:00")]), season, at("2027-01-05T12:00:00-05:00"));
    t.equal(w.in_window, false, String(season)); t.equal(w.resolved, false, String(season)); t.equal(w.date, null, String(season));
  }
  t.equal(page(log([]), "", at("2027-01-05T12:00:00-05:00"), "Rookie-Draft").in_window, false, "a rookie's May deadline needs the season too");
});

test("the desktop Front Office offers it: a Jan 4 trade and a Jan 1 claim, seen in January", () => {
  let now = 0;
  class Clock extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
  const saved = globalThis.Date;
  const { hooks: H } = loadFrontOfficeV2({ UPS_CONTRACT_WINDOWS: CW, location: { href: "https://example.com/front_office.html?YEAR=2026" } }, { hooks: ["rosterContractEligibility", "extensionDeadlineForPlayer"] });
  H.STATE.contractDeadline = SEPT[2026];
  H.STATE.weekKickoffs = { 1: at("2026-09-09T20:20:00-04:00"), 3: at("2026-09-24T20:15:00-04:00"), 5: at("2026-10-08T20:15:00-04:00") };
  const seen = (kind, acq, iso) => {
    const a = CW.buildAcquisitionIndex(log([row(kind, acq)])).byKey[`${FID}:${PID}`];
    const p = { id: PID, fid: FID, position: "RB", years: 1, salary: 4000, type: "Vet-WW", special: "CL 1| TCV 4K| AAV 4K",
      acquisitionTypeLabel: a.label, acquisitionDate: a.date, acquisitionUnix: a.unix, acquisitionMymStartUnix: a.mymStartUnix || 0 };
    now = at(iso);
    globalThis.Date = Clock;                         // the shared rule reads this clock when a page passes none
    try { return H.extensionDeadlineForPlayer(p).in_window; } finally { globalThis.Date = saved; }
  };
  t.equal(seen("trade", "2027-01-04T12:00:00-05:00", "2027-01-08T12:00:00-05:00"), true);
  t.equal(seen("waiver", "2027-01-01T09:00:00-05:00", "2027-01-10T12:00:00-05:00"), false, "still in his first 14 days");
  t.equal(seen("waiver", "2027-01-01T09:00:00-05:00", "2027-01-17T12:00:00-05:00"), true);
  t.equal(seen("waiver", "2027-01-01T09:00:00-05:00", "2027-02-02T12:00:00-05:00"), false, "28 days are up");
});

test("the phone app offers it: the same trade and claim, through its own eligibility code", () => {
  const seen = (kind, acq, iso, season = "2026") => {
    const a = CW.buildAcquisitionIndex(log([row(kind, acq)])).byKey[`${FID}:${PID}`], now = at(iso);
    const state = { ctx: { year: season }, contractDeadline: SEPT[2026], weekKickoffs: {}, contractLadder: null };
    const win = { UPS_CONTRACT_WINDOWS: { ...CW, standardExtensionWindow: (p, c) => CW.standardExtensionWindow(p, { ...c, nowMs: now }),
      inSeasonMymWindow: (p, c) => CW.inSeasonMymWindow(p, { ...c, nowMs: now }) }, UPS_MOBILE: { state } };
    new Function("window", "document", fs.readFileSync(new URL("../site/m/front_office_actions.js", import.meta.url), "utf8"))(win, {});
    return win.UPS_FRONT_OFFICE_ACTIONS.rosterContractEligibility({ id: PID, fid: FID, position: "RB", years: 1, salary: 4000, type: "Vet-FAA",
      special: "CL 1| TCV 4K| AAV 4K", acquisitionKind: a.kind, acquisitionTypeLabel: a.label, acquisitionDate: a.date, acquisitionUnix: a.unix, acquisitionMymStartUnix: a.mymStartUnix || 0 }).extensionEligible;
  };
  t.equal(seen("trade", "2027-01-04T12:00:00-05:00", "2027-01-08T12:00:00-05:00"), true);
  t.equal(seen("trade", "2027-01-04T12:00:00-05:00", "2027-02-02T12:00:00-05:00"), false, "28 days are up");
  t.equal(seen("trade", "2027-01-04T12:00:00-05:00", "2027-01-08T12:00:00-05:00", ""), false, "season unknown");
});

await run("extension_window_new_year");
