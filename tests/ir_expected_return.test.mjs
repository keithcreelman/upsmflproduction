// IR players show MFL's expected return date beside the chip (Keith 2026-11-14): site/shared/injury_status.js (backText + roster chip),
// site/shared/player_facts.js (desktop chip), site/m/player_sheet.js (phone chip), Game Day badge.
//   node scripts/safe_tests/run.mjs --only ir_expected_return
// Every case runs on a clock this file sets. The machine's date is never read.
import fs from "node:fs";
import vm from "node:vm";
import { t, test, run } from "./fixtures/mini_test.mjs";
const read = (p) => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8");
// Inside each loaded script Date.now() answers only from `clock`, and throws when no case has set it.
let clock = null;
const load = (file, name) => {
  const c = vm.createContext({}); c.window = c;
  c.testNow = () => { if (clock === null) throw new Error("clock not set: pass now, or use withClock()"); return clock; };
  vm.runInContext("Date.now = function () { return testNow(); };", c);
  vm.runInContext(read(file), c); return c[name];
};
const withClock = (at, fn) => { clock = at; try { return fn(); } finally { clock = null; } };
const IS = load("site/shared/injury_status.js", "UPSInjuryStatus");
const F = load("site/shared/player_facts.js", "UPS_PLAYER_FACTS");
const NOW = Date.UTC(2026, 10, 14);
const utc = (iso) => { const ms = Date.parse(iso); if (!/(Z|[+-]\d\d:\d\d)$/.test(iso) || Number.isNaN(ms)) throw new Error("time needs a zone: " + iso); return ms; };

test("MFL's date reads short; free text is kept as written; nothing when MFL has none", () => {
  t.equal(IS.backText("Nov 29, 2026", NOW), "Nov 29");
  t.equal(IS.backText("Jan 3, 2027", NOW), "Jan 3");
  t.equal(IS.backText("November 29, 2026", NOW), "Nov 29");
  t.equal(IS.backText("Week 14", NOW), "Week 14");
  t.equal(IS.backText("", NOW), ""); t.equal(IS.backText(null, NOW), "");
  t.ok(IS.backText("x".repeat(60), NOW).length <= 24);
  t.equal(IS.backText("Nov 13, 2026", NOW), "Nov 13", "yesterday is still shown (whole-day grace)");
  t.equal(IS.backText("Nov 12, 2026", NOW), "", "a date that has passed is hidden, not shown stale");
});
const read1 = (ro, at = NOW) => ({ state: "ok", at, data: { report_feed: { ok: true, current: true, week: 10, teams_mfl: [] }, mfl_feed: { ok: true },
  mapped_mfl_ids: ["1"], players: { 1: { roster: ro } } } });
test("an IR player's chip carries the return; no date, no extra text", () => {
  const withD = IS.resolve(read1({ status: "IR", label: "Injured reserve", chip: "IR", detail: "Knee", exp_return: "Nov 29, 2026" }), "1", "DAL", { now: NOW });
  t.equal(withD.chips[0].t, "IR"); t.equal(withD.chips[0].back, "Nov 29");
  t.match(withD.chips[0].title, /expected back Nov 29/); t.ok(withD.lines.some((l) => /expected back Nov 29/.test(l)));
  const none = IS.resolve(read1({ status: "IR", label: "Injured reserve", chip: "IR", detail: null, exp_return: null }), "1", "DAL", { now: NOW });
  t.equal(none.chips[0].back, undefined); t.ok(!/expected back/.test(none.chips[0].title));
});
test("chips stay clean; the date is in the popups and on the IR page", () => {
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const res = IS.resolve(read1({ status: "IR", label: "Injured reserve", chip: "IR", exp_return: "Nov 29, 2026" }), "1", "DAL", { now: NOW });
  t.ok(!/back/.test(F.chipHtml(res, esc, "fo-inj").replace(/title="[^"]*"/, "")), "no date beside the desktop chip");
  t.match(read("site/rosters/v2/front_office.js"), /fo-so-back/);
  t.match(read("site/m/player_sheet.js"), /ups-m-sheet-back/);
  t.match(read("site/m/views/contracts.js"), /ups-m-irrow-back/);
  t.ok(!/gd-inj-back|ups-m-inj-back|upf-inj-back/.test(read("site/gameday/gameday.html") + read("site/m/player_sheet.js") + read("site/shared/player_facts.js")));
});

// The date at one instant, through every way the product asks for it: backText, and a fresh read's chip, tooltip and page line.
const seen = (exp, at, shown, why) => {
  const label = exp + " at " + new Date(at).toISOString() + ": " + why;
  t.equal(IS.backText(exp, at), shown, label);
  const res = IS.resolve(read1({ status: "IR", label: "Injured reserve", chip: "IR", exp_return: exp }, at), "1", "DAL", { now: at });
  t.equal(res.chips[0].t, "IR", label + " (the IR chip stays)");
  t.equal(res.chips[0].back, shown || undefined, label);
  t.equal(res.chips[0].title.includes("expected back"), !!shown, label);
  t.equal(res.lines.some((l) => l.includes("expected back")), !!shown, label);
};

test("the day before, the day of and the day after the expected return", () => {
  seen("Nov 29, 2026", utc("2026-11-28T12:00:00Z"), "Nov 29", "day before");
  seen("Nov 29, 2026", utc("2026-11-29T00:00:00.000Z"), "Nov 29", "the day starts");
  seen("Nov 29, 2026", utc("2026-11-29T23:59:59.999Z"), "Nov 29", "the day's last millisecond");
  seen("Nov 29, 2026", utc("2026-11-30T00:00:00.000Z"), "Nov 29", "the cutoff instant itself still shows");
  seen("Nov 29, 2026", utc("2026-11-30T00:00:00.001Z"), "", "one millisecond past the cutoff");
  seen("Nov 29, 2026", utc("2026-11-30T12:00:00Z"), "", "day after");
});
// CURRENT BEHAVIOR: "the whole day" is the UTC day, so a US Eastern evening on the return date is already past it.
test("the cutoff is UTC midnight, which is 7:00 PM Eastern (8:00 PM in daylight time) on the return date", () => {
  seen("Nov 29, 2026", utc("2026-11-29T19:00:00.000-05:00"), "Nov 29", "7:00 PM EST");
  seen("Nov 29, 2026", utc("2026-11-29T19:00:00.001-05:00"), "", "just after 7:00 PM EST");
  seen("Nov 29, 2026", utc("2026-11-30T00:00:00.000-05:00"), "", "Eastern midnight is not the cutoff");
  seen("Oct 18, 2026", utc("2026-10-18T20:00:00.000-04:00"), "Oct 18", "8:00 PM EDT");
  seen("Oct 18, 2026", utc("2026-10-18T20:00:00.001-04:00"), "", "just after 8:00 PM EDT");
});
test("the year rolls over: the year decides, not the month and day", () => {
  seen("Dec 31, 2026", utc("2026-12-30T12:00:00Z"), "Dec 31", "day before");
  seen("Dec 31, 2026", utc("2027-01-01T00:00:00.000Z"), "Dec 31", "the cutoff instant, already next year");
  seen("Dec 31, 2026", utc("2027-01-01T00:00:00.001Z"), "", "passed");
  seen("Jan 1, 2027", utc("2026-12-31T23:59:59.999Z"), "Jan 1", "day before, still last year");
  seen("Jan 1, 2027", utc("2027-01-01T23:59:59.999Z"), "Jan 1", "day of");
  seen("Jan 1, 2027", utc("2027-01-02T00:00:00.001Z"), "", "day after");
  seen("Jan 3, 2027", utc("2026-12-31T12:00:00Z"), "Jan 3", "next January seen in December");
  seen("Jan 3, 2026", utc("2026-12-31T12:00:00Z"), "", "last January is long past");
  seen("Nov 29, 2027", utc("2026-11-30T12:00:00Z"), "Nov 29", "a year ahead has not passed");
});
test("with no time passed in, the clock is Date.now()", () => {
  const ro = { status: "IR", label: "Injured reserve", chip: "IR", exp_return: "Nov 29, 2026" };
  for (const [at, shown] of [[utc("2026-11-30T00:00:00.000Z"), "Nov 29"], [utc("2026-11-30T00:00:00.001Z"), ""]]) {
    withClock(at, () => {
      t.equal(IS.backText(ro.exp_return), shown);
      t.equal(IS.resolve(read1(ro, at), "1", "DAL").chips[0].back, shown || undefined);
    });
  }
  t.throws(() => IS.backText(ro.exp_return), /clock not set/, "an unset clock fails; it never falls through to the machine's date");
});
await run("ir_expected_return");
