// The May rookie-extension / franchise-tag deadline has ONE source (Keith 2026-12-06): the Thursday before Memorial Day is the
// last day to submit, and it locks at 12:00 a.m. ET on the Friday. Screens, the calendar and the server must give that answer.
import { readFileSync } from "node:fs";
import { t, test, run } from "./fixtures/mini_test.mjs";
await import("./fixtures/register_md_loader.mjs");
const { mayDeadline, mayRuleFor } = await import("../worker/src/may_deadline.js");
const { buildLeagueEvents } = await import("../worker/src/league_events_ladder.js");
const { buildLeagueEventRows } = await import("../worker/src/auction_calendar.js");
const CW = globalThis.UPS_CONTRACT_WINDOWS;
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const etDay = (d) => d.toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric", year: "numeric" });
const MAY = ["ups_rookieextension_deadline", "ups_tag_deadline"];

test("2026 and 2027: the last day is the Thursday, the lock is midnight ET entering Friday", () => {
  for (const [yr, thursday, lock] of [[2026, "2026-05-21", "2026-05-22T00:00:00-04:00"], [2027, "2027-05-27", "2027-05-28T00:00:00-04:00"]]) {
    const m = mayDeadline(yr);
    t.equal(m.lastDay, thursday);
    t.equal(m.lockMs, Date.parse(lock));
    t.equal(new Date(thursday + "T12:00:00Z").getUTCDay(), 4);
  }
  t.equal(mayDeadline(2027).lastDayWords, "Thursday, May 27, 2027");
  t.equal(mayDeadline(""), null);
  t.equal(mayDeadline("abc"), null);
  t.equal(mayRuleFor(2025), null);
});

test("a screen printing the window's date in ET shows Thursday May 27, 2027, never Friday", () => {
  const p = { years: 1, type: "Rookie-Draft", special: "CL 3| TCV 15K| AAV 5K", acquisitionTypeLabel: "Rookie Draft", acquisitionDate: "2025-05-25" };
  const at = (iso) => CW.standardExtensionWindow(p, { season: 2026, contractDeadlineYmd: "2026-09-06", isRookieLikeStatus: (s) => /rookie/.test(s), nowMs: Date.parse(iso) });
  const open = at("2027-05-27T23:59:59-04:00");
  t.equal(etDay(open.date), "Thursday, May 27, 2027");
  t.equal(open.in_window, true);
  t.equal(at("2027-05-28T00:00:00-04:00").in_window, false);
  t.ok(/last day to submit Thursday, May 27, 2027 \(locks 12:00 a\.m\. ET Friday\)/.test(open.basis), open.basis);
});

test("the calendar shows the rule's day, whatever was typed, and keeps the typed date alongside", async () => {
  const rows = MAY.map((event) => ({ event, date: "2026-05-27", nfl_season: "2026", description: "typed" }));
  const b = await buildLeagueEvents({ rows, season: "2026", from: "all", limit: 50, kickoffFor: async () => 0 });
  for (const event of MAY) {
    const hits = b.events.filter((e) => e.event === event);
    t.equal(hits.length, 1);
    t.equal(hits[0].date, "2026-05-21");
    t.equal(hits[0].stored_date, "2026-05-27");
    t.equal(hits[0].lock_unix, Date.parse("2026-05-22T00:00:00-04:00") / 1000);
  }
  const next = await buildLeagueEvents({ rows: [], season: "2027", from: "all", limit: 50, kickoffFor: async () => 0 });
  for (const event of MAY) t.equal(next.events.find((e) => e.event === event).date, "2027-05-27");
});

test("2025 and earlier keep their recorded dates", async () => {
  const rows = [{ event: "ups_tag_deadline", date: "2025-05-25", nfl_season: "2025", description: "typed" }];
  const b = await buildLeagueEvents({ rows, season: "2025", from: "all", limit: 50, kickoffFor: async () => 0 });
  t.equal(b.events.find((e) => e.event === "ups_tag_deadline").date, "2025-05-25");
  t.equal(b.events.some((e) => e.event === "ups_rookieextension_deadline"), false);
});

test("saving the commissioner calendar writes the rule's day from 2026", () => {
  const { rows } = buildLeagueEventRows({ season: "2027", faa: { rookie_ext_tag_deadline_at: "2027-05-30T12:00" } });
  for (const event of MAY) t.equal(rows.find((r) => r.event === event).date, "2027-05-27");
});

test("no screen or server file keeps its own copy of the May math for extensions and tags", () => {
  const files = ["site/rosters/v2/front_office.js", "site/rosters/roster_workbench.js", "site/trades/trade_workbench.js",
    "site/m/front_office_actions.js", "site/m/views/contracts.js"];
  for (const f of files) {
    const s = read(f);
    t.ok(/mayDeadline|standardExtensionWindow/.test(s), f + " reads the shared rule");
    t.equal(/tagDeadlineDate:|mayRookieDeadline|tagDeadlineDateFOMobile|getMemorialDayUtc|memorialDayForYear/.test(s), false);
  }
  const room = read("site/trades/trade_workbench.html");
  t.ok(room.indexOf("shared/contract_windows.js") > -1 && room.indexOf("shared/contract_windows.js") < room.indexOf("./trade_workbench.js?v="),
    "War Room loads the shared rule before its own script");
  const ix = read("worker/src/index.js");
  t.ok(/const _getTagDeadlineUtcTopLevel = \(season\) => \{\s*const may = mayDeadline\(season\);/.test(ix), "the server lock comes from the rule");
});

run("may_deadline_one_source");
