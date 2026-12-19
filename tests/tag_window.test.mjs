// The tag window, decided by a pure function with an injected clock (no Date.now). Offline:
//   node tests/tag_window.test.mjs
// Boundaries: 1 ms before the opening refuses, the opening instant accepts; the deadline reuses the Worker's strict `>`
// comparison (hasTagDeadlinePassed), so the 04:00:00.000 UTC instant is still accepted and 1 ms later is refused.
import { t, test, run } from "./fixtures/mini_test.mjs";
const W = await import("../worker/src/tag_window.js");

const OPEN = "2027-01-09T01:00:00Z";                    // RULED (Keith 2026-12-09): Friday 2027-01-08 8:00 PM ET (EST, UTC-5). The shipped config value stays empty until the queue and the MFL gate land
const OPEN_MS = Date.parse(OPEN);
const DEADLINE_MS = Date.UTC(2027, 4, 28, 4, 0, 0, 0);   // 2027-05-28 04:00 UTC, midnight ET Thu->Fri before Memorial Day (getTagDeadlineUtc(2027))
const st = (nowMs, over = {}) => W.tagWindowState({ season: "2027", nowMs, opensRaw: OPEN, deadlineMs: DEADLINE_MS, ...over });

test("before the opening: refused (not_open), with the opening named", () => {
  for (const now of [Date.UTC(2026, 11, 9), Date.UTC(2027, 0, 1), Date.UTC(2027, 0, 8, 20, 0, 0), OPEN_MS - 1]) {   // 20:00Z Jan 8 is only 3 PM ET: still closed
    const s = st(now); t.equal(s.state, "not_open"); t.equal(s.open, false); t.equal(s.opens_utc, "2027-01-09T01:00:00.000Z");
  }
});

test("opening boundary: 1 ms before refuses, the opening instant accepts, 1 ms after accepts", () => {
  t.equal(st(OPEN_MS - 1).open, false); t.equal(st(OPEN_MS).open, true); t.equal(st(OPEN_MS + 1).open, true);
  t.equal(st(OPEN_MS).state, "open");
});

test("between the opening and the deadline: accepted", () => {
  for (const now of [OPEN_MS + 86400000, Date.UTC(2027, 1, 14), Date.UTC(2027, 3, 15), DEADLINE_MS - 1]) t.equal(st(now).open, true);
});

test("deadline boundary (existing strict '>'): the 04:00:00.000 UTC instant is still accepted, 1 ms later is closed; after: closed", () => {
  t.equal(st(DEADLINE_MS).open, true);
  t.equal(st(DEADLINE_MS + 1).state, "closed"); t.equal(st(DEADLINE_MS + 1).open, false);
  t.equal(st(DEADLINE_MS + 86400000).state, "closed");
  // the same comparison the Worker uses today
  t.equal(DEADLINE_MS + 1 > DEADLINE_MS, true); t.equal(DEADLINE_MS > DEADLINE_MS, false);
});

test("fail closed: nothing set, blank, unreadable, no zone, or set for another season: refused, never open", () => {
  const now = OPEN_MS + 1000;
  for (const [raw, state] of [[undefined, "unconfigured"], [null, "unconfigured"], ["", "unconfigured"], ["   ", "unconfigured"],
    ["soon", "unreadable"], ["2027-03-11", "unreadable"], ["2027-03-11T14:00:00", "unreadable"], ["2027-13-40T99:00:00Z", "unreadable"]]) {
    const s = W.tagWindowState({ season: "2027", nowMs: now, opensRaw: raw, deadlineMs: DEADLINE_MS });
    t.equal(s.open, false, String(raw)); t.equal(s.state, state, String(raw));
  }
  const other = W.tagWindowState({ season: "2028", nowMs: now, opensRaw: OPEN, deadlineMs: Date.UTC(2028, 4, 26, 4) });
  t.equal(other.open, false); t.equal(other.state, "unconfigured"); t.match(other.detail, /is for 2027, not 2028/);
});

test("a season whose deadline has passed is 'closed' whatever the opening says (2026 behaviour unchanged)", () => {
  const d26 = Date.UTC(2026, 4, 22, 4);
  for (const raw of [undefined, "", OPEN, "junk"]) t.equal(W.tagWindowState({ season: "2026", nowMs: Date.UTC(2026, 11, 9), opensRaw: raw, deadlineMs: d26 }).state, "closed");
});

test("offsets are read as instants, and the season is the UTC year of the instant", () => {
  const s = W.parseTagWindowOpens("2027-01-08T20:00:00-05:00");   // Friday 2027-01-08 8:00 PM ET, written with its Eastern offset
  t.equal(s.ok, true); t.equal(s.iso, "2027-01-09T01:00:00.000Z"); t.equal(s.year, 2027); t.equal(s.ms, Date.parse(OPEN));
  t.equal(W.parseTagWindowOpens("2026-12-31T23:30:00-05:00").year, 2027);   // 2027-01-01T04:30Z
});

test("the ruled opening is exactly Friday 2027-01-08 8:00 PM Eastern = 2027-01-09T01:00:00Z, and Eastern is on standard time that day", () => {
  t.equal(OPEN_MS, Date.UTC(2027, 0, 9, 1, 0, 0, 0));
  const d = new Date(OPEN_MS);
  const eastern = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "long", year: "numeric", month: "2-digit", day: "2-digit", hour: "numeric", minute: "2-digit", hour12: true, timeZoneName: "short" }).format(d);
  t.match(eastern, /Friday/); t.match(eastern, /01\/08\/2027/); t.match(eastern, /8:00 PM/); t.match(eastern, /EST/);
});

await run("tag_window");
