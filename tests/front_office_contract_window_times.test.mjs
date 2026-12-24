// Front Office (desktop): an in-season extension or Mid-Year window closes at a time of day, and the page has to say so.
// Dec 23, 2026: three extensions closing at 7:58 PM that evening read "Dec 23, 2026 / 1d", listed below windows closing the next morning;
// the Mid-Year tab gave "13 / 14" and no closing time; and a window that had closed stayed on the Extensions list for up to a day.
//   node tests/front_office_contract_window_times.test.mjs
import fs from "node:fs";
import vm from "node:vm";
import { t as T, test, run } from "./fixtures/mini_test.mjs";
import { loadFrontOfficeV2 } from "./fixtures/front_office_v2_harness.mjs";

const t = (what, got, want) => T.deepEqual(got, want, what);
const sb = {}; vm.createContext(sb);
vm.runInContext(fs.readFileSync(new URL("../site/shared/contract_windows.js", import.meta.url), "utf8"), sb);
const CW = sb.UPS_CONTRACT_WINDOWS;
const { hooks: H } = loadFrontOfficeV2({ UPS_CONTRACT_WINDOWS: CW, location: { href: "https://example.com/front_office.html?YEAR=2026" } }, { hooks: ["contractWindowClose", "extensionCloseIsExact", "extensionWindowPassed",
  "extensionDeadlineForPlayer", "rosterContractEligibility", "openContractWindows", "windowsLineHtml", "windowsLineState", "windowClockState", "windowCells"] });
const at = (iso) => Date.parse(iso);
const NOW = at("2026-12-23T16:15:00-05:00"), DAY = 86400000;
const TRADE = at("2026-11-25T19:58:06-05:00"), CLAIM = at("2026-11-26T09:00:00-05:00");
const kick = {}; kick[1] = at("2026-09-09T20:20:00-04:00"); kick[3] = at("2026-09-24T20:15:00-04:00"); kick[5] = at("2026-10-08T20:15:00-04:00");
H.STATE.weekKickoffs = kick; H.STATE.contractDeadline = "2026-09-06";
const P = (o) => ({ id: "1", fid: "0008", position: "RB", years: 1, salary: 4000, type: "Vet-WW", special: "CL 1| TCV 4K| AAV 4K", ...o });
const traded = P({ id: "2", acquisitionTypeLabel: "Trade", acquisitionDate: "2026-11-25", acquisitionUnix: TRADE / 1000 });
const claimed = P({ id: "3", acquisitionTypeLabel: "WW blind-bid waiver claim", acquisitionDate: "2026-11-26", acquisitionUnix: CLAIM / 1000, acquisitionMymStartUnix: CLAIM / 1000 });

test("the closing time is shown, in Eastern Time, and never rounded up", () => {
  const c = (iso) => { const r = H.contractWindowClose(at(iso), true, NOW); return r.text + " | " + r.left; };
  t("tonight", c("2026-12-23T19:58:06-05:00"), "Today, 7:58 PM ET | 3h 43m");
  t("tomorrow morning is hours, not a day", c("2026-12-24T09:00:00-05:00"), "Thu, Dec 24, 9:00 AM ET | 16h 45m");
  t("7 days 16 hours is 7 days", c("2026-12-31T09:00:00-05:00"), "Thu, Dec 31, 9:00 AM ET | 7d");
  t("another year says so", c("2027-01-02T09:00:00-05:00"), "Jan 2, 2027, 9:00 AM ET | 9d");
  t("under an hour", c("2026-12-23T16:20:30-05:00"), "Today, 4:20 PM ET | 5m");
  const past = H.contractWindowClose(NOW - 1000, true, NOW); t("just passed", past.left + past.closed, "Closedtrue");
  t("a calendar deadline keeps its date only", H.contractWindowClose(at("2027-05-27T23:59:59-04:00"), false, NOW).text, "May 27, 2027");
  t("an unknown time is never a date", H.contractWindowClose(null, true, NOW).text, "—");
});

test("which deadlines are exact clocks comes from the shared rule", () => {
  const rule = (p) => CW.standardExtensionWindow(p, { season: 2026, contractDeadlineYmd: "2026-09-06", nowMs: NOW, tagDeadlineDate: (y) => new Date(Date.UTC(y, 4, 28)) });
  t("a trade", H.extensionCloseIsExact(rule(traded)), true);
  t("a waiver claim", H.extensionCloseIsExact(rule(claimed)), true);
  t("a rookie contract's May deadline is a date", H.extensionCloseIsExact(rule(P({ type: "Rookie-Draft" }))), false);
  t("a veteran's September deadline is a date", H.extensionCloseIsExact(rule(P({ type: "Vet-FAA" }))), false);
});

test("a window that has closed leaves the list at that moment", () => {
  const dl = { date: new Date(TRADE + 28 * DAY) };
  t("one minute before", H.extensionWindowPassed(dl, TRADE + 28 * DAY - 60000), false);
  t("one minute after (days_until still rounds to 0)", H.extensionWindowPassed(dl, TRADE + 28 * DAY + 60000), true);
  t("an unknown date is not a passed one", H.extensionWindowPassed({ date: null }, NOW), false);
});

test("the Rosters line counts windows closing within 48 hours and names the first", () => {
  const ms = (h) => NOW + h * 3600000, row = (kind, h) => ({ kind, ms: ms(h), pid: "1" });
  const line = H.windowsLineHtml([row("extension", 4), row("mym", 20), row("mym", 30), row("extension", 200)], NOW);
  t("counts", /48 hours:<\/strong> 1 extension window and 2 Mid-Year Multi windows\. First: Today, 8:15 PM ET\./.test(line), true);
  t("nothing soon: the next one", /Next contract window closes Fri, Jan|Next contract window closes Jan 1, 2027/.test(H.windowsLineHtml([row("mym", 200)], NOW)), true);
  t("none open: no line", H.windowsLineHtml([], NOW), "");
});

test("the line waits for the kickoffs and never shows a short count", () => {
  const keep = H.STATE.weekKickoffs; H.STATE.liveAcquisitionsOk = true;
  H.STATE.contractDatesSettled = false; t("kickoffs still loading", H.windowsLineState(), "waiting");
  H.STATE.contractDatesSettled = true; t("both read", H.windowsLineState(), "ready");
  H.STATE.weekKickoffs = { 1: null }; t("kickoffs unreadable", H.windowsLineState(), "unavailable");
  H.STATE.weekKickoffs = keep; H.STATE.liveAcquisitionsOk = false; t("transaction log unreadable", H.windowsLineState(), "unavailable");
  H.STATE.liveAcquisitionsOk = true;
});

test("the Mid-Year closing time is the rule's own instant", () => {
  const start = Date.now() - 13 * DAY, e = H.rosterContractEligibility({ ...claimed, acquisitionUnix: start / 1000 | 0, acquisitionMymStartUnix: start / 1000 | 0, acquisitionDate: new Date(start).toISOString().slice(0, 10) });
  t("14 whole days from the claim", e.mymClosesMs, (start / 1000 | 0) * 1000 + 14 * DAY);
});
test("a page left open wakes at the closing instant and knows a window was crossed", () => {
  const s = (list, since, now) => { const r = H.windowClockState(list, since, now); return r.crossed + " " + r.waitMs; };
  t("nothing near: every 15 seconds", s([NOW + DAY], NOW - 15000, NOW), "false 15000");
  t("closing in 4 seconds: wakes just after it", s([NOW + 4000, NOW + DAY], NOW - 15000, NOW), "false 4050");
  t("crossed since the last look", s([NOW - 1000, NOW + DAY], NOW - 15000, NOW), "true 15000");
  t("a laptop asleep for ten hours", s([NOW - 5 * 3600000], NOW - 10 * 3600000, NOW), "true 15000");
  t("already handled", s([NOW - 20000], NOW - 15000, NOW), "false 15000");
  t("at the instant itself it is still open, as the rule says", s([NOW], NOW - 15000, NOW), "false 250");
  t("an unknown time never triggers", s([null, NaN, Infinity], 0, NOW), "false 15000");
  t("an unknown time is never written on a row", H.windowCells(null, undefined), "");
  t("a known one is", H.windowCells(NOW, null), ' data-fo-closes="' + NOW + '"');
});
await run("Front Office: contract window times");
