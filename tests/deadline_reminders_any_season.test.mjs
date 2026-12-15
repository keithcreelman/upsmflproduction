// Deadline reminders work for a season that has no hard-coded row (found in UPS Desktop 2.0 Gate 1A, #1739).
//   node tests/deadline_reminders_any_season.test.mjs
//
// The hourly sweep (/admin/deadline-reminders/run) builds its event list from DEADLINE_REMINDER_CALENDAR[season].
// Only "2026" was ever written there. The commissioner's League Calendar (ups_settings 'auction_calendar') and MFL's
// own calendar can change a listed event's date, but they cannot add an event, so for 2027 the list was empty: every
// hourly sweep answered 400 "No reminder calendar configured for season 2027" and no reminder could send.
//
// The real route runs here against a fake D1, a fake MFL calendar, a fake GitHub store for the sent log and a fake
// Discord, on a fake clock. Nothing leaves the process. The 2027 calendar values below are test values shaped like the
// production /api/league-events rows for 2027 (read 2026-12-15); they are not read from production.
import { existsSync } from "node:fs";
import { makeD1 } from "./fixtures/d1_sqlite.mjs";
import { t, test, run } from "./fixtures/mini_test.mjs";
await import("./fixtures/register_md_loader.mjs");
const worker = (await import("../worker/src/index.js")).default;

const RealDate = Date;
let NOW = RealDate.parse("2027-01-11T14:05:00Z");
globalThis.Date = class extends RealDate {
  constructor(...a) { super(...(a.length ? a : [NOW])); }
  static now() { return NOW; }
};
const at = (isoEt) => (NOW = RealDate.parse(isoEt));
const unixEt = (isoEt) => String(Math.floor(RealDate.parse(isoEt) / 1000));

let TRADE_EVENTS = [];
const GH = new Map();
let GH_SHA = 0;
let POSTS = [];
const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { "content-type": "application/json" } });
globalThis.fetch = async (input, init) => {
  const u = new URL(typeof input === "string" ? input : input.url);
  const method = (init?.method || "GET").toUpperCase();
  if (/myfantasyleague\.com$/.test(u.hostname)) {
    if (u.searchParams.get("TYPE") === "calendar") return json({ calendar: { event: TRADE_EVENTS } });
    return json({ error: "test: no such export" }, 503);
  }
  if (u.hostname === "api.github.com") {
    const path = decodeURIComponent(u.pathname.replace(/^\/repos\/[^/]+\/[^/]+\/contents\//, ""));
    if (method === "GET") { const f = GH.get(path); return f ? json({ content: f.content, sha: f.sha }) : json({ message: "Not Found" }, 404); }
    if (method === "PUT") { const b = JSON.parse(init.body); GH.set(path, { content: b.content, sha: "sha" + (++GH_SHA) }); return json({ content: { sha: "sha" + GH_SHA } }); }
  }
  if (u.hostname === "discord.com") {
    if (method === "POST" && /\/channels\/(\d+)\/messages$/.test(u.pathname)) {
      const b = JSON.parse(init.body || "{}");
      POSTS.push({ channel: u.pathname.split("/")[4], embed: (b.embeds || [])[0] || {} });
      return json({ id: "msg" + POSTS.length });
    }
    return json({ id: "x" });
  }
  throw new Error("test: unexpected network call " + method + " " + u.href);
};

// Test values shaped like production's 2027 League Calendar rows (league_events, 2026-12-15).
const CAL_2027 = {
  season: "2027",
  faa: {
    rookie_ext_tag_deadline_at: "2027-05-27T23:59", rookie_draft_at: "2027-05-30T13:00", faa_roster_lock_at: "2027-07-28T21:00",
    faa_open_at: "2027-07-31T12:00", contract_deadline_at: "2027-09-05T23:59", trade_deadline_at: "",
  },
};
const CAL_2026 = {
  season: "2026",
  faa: { trade_deadline_at: "2026-11-25T20:00", rookie_draft_at: "2026-05-24T13:00", faa_roster_lock_at: "2026-07-23T00:00",
    faa_open_at: "2026-07-25T12:00", rookie_ext_tag_deadline_at: "2026-05-27T23:59", contract_deadline_at: "2026-09-06T23:59" },
};

let CHANNEL = 700;
function league(cfg, { unreadableCalendar = false } = {}) {
  CHANNEL += 1;
  GH.clear(); POSTS = []; TRADE_EVENTS = [];
  const db = makeD1({});
  db.raw.exec("CREATE TABLE ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)");
  if (cfg) db.raw.prepare("INSERT INTO ups_settings (key, value, updated_at) VALUES ('auction_calendar', ?, '2026-12-01T00:00:00Z')").run(JSON.stringify(cfg));
  // A D1 that fails every query, as D1 did live on 2026-08-05 ("exceeded its CPU time limit [code: 7429]").
  const brokenDb = { prepare() { throw new Error("D1_ERROR: exceeded its CPU time limit [code: 7429]"); } };
  const env = { UPS_MFL_DB: unreadableCalendar ? brokenDb : db, COMMISH_API_KEY: "admin", MFL_COOKIE: "COMMISH", DISCORD_BOT_TOKEN: "bot",
    DISCORD_REMINDER_CHANNEL_ID: String(CHANNEL), DISCORD_REMINDER_TEST_CHANNEL_ID: String(CHANNEL + 5000), GITHUB_PAT: "pat", DISCORD_DM_USER_IDS: "" };
  const call = async (path, year, body) => {
    const res = await worker.fetch(new Request(`https://w.test${path}?APIKEY=admin&L=74598&YEAR=${year}`,
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
      env, { waitUntil() {}, passThroughOnException() {} });
    const text = await res.text();
    let j = null; try { j = JSON.parse(text); } catch (_) {}
    return { status: res.status, json: j, text };
  };
  const sweep = (year) => call("/admin/deadline-reminders/run", year, { spacing_seconds: 0 });
  const testSend = (year, eventKey, reminderCode) => call("/admin/deadline-reminders/test-discord", year, { event_key: eventKey, reminder_code: reminderCode });
  return { sweep, testSend };
}
const titles = () => POSTS.map((p) => p.embed.title);

test("2027, Thu 5-20 9:05 AM ET: the 1-week tag / rookie-extension reminder sends (main answered 400, no reminder calendar for 2027)", async () => {
  const L = league(CAL_2027);
  at("2027-05-20T09:05:00-04:00");
  const r = await L.sweep(2027);
  t.equal(r.status, 200, r.text.slice(0, 300));
  t.deepEqual(titles(), ["Reminder: Expiring Rookie Extensions + Tag Deadline in 1 Week"]);
  t.match(POSTS[0].embed.description, /^Thursday, May 27, 2027 at 11:59 PM ET\n/);
  t.deepEqual(r.json.undated_events, [], "every event has a 2027 date");
  t.ok(GH.has("site/rosters/contract_submissions/deadline_reminders_2027.json"), "logged in the 2027 sent log");
});

test("2027, the whole offseason: each reminder sends once, on its day, with the League Calendar's date", async () => {
  const L = league(CAL_2027);
  const ticks = [];
  for (let d = RealDate.parse("2027-05-15T00:00:00Z"); d <= RealDate.parse("2027-09-06T00:00:00Z"); d += 86400e3) {
    const day = new RealDate(d).toISOString().slice(0, 10);
    for (const hh of ["09", "12", "21"]) ticks.push(`${day}T${hh}:05:00-04:00`);
  }
  ticks.push("2027-05-30T12:05:00-04:00");   // 1 hour before the draft
  ticks.sort();
  for (const tk of ticks) { at(tk); await L.sweep(2027); }
  t.deepEqual(titles(), [
    "Reminder: Expiring Rookie Extensions + Tag Deadline in 1 Week",
    "Reminder: Rookie Draft in 1 Week",
    "Reminder: Expiring Rookie Extensions + Tag Deadline in 48 Hours",
    "Reminder: Expiring Rookie Extensions + Tag Deadline in 24 Hours",
    "Reminder: Rookie Draft in 72 Hours",
    "Reminder: Rookie Draft in 1 Hour",
    "Reminder: Auction Cut Deadline in 1 Week",
    "Reminder: Free Agent Auction Opens in 1 Week",
    "Reminder: Auction Cut Deadline in 24 Hours",
    "Reminder: Free Agent Auction Opens in 24 Hours",
    "Reminder: Contract Deadline in 1 Week",
    "Reminder: Contract Deadline in 24 Hours",
  ]);
  const desc = (title) => POSTS.find((p) => p.embed.title === title).embed.description.split("\n")[0];
  t.equal(desc("Reminder: Rookie Draft in 1 Week"), "Sunday, May 30, 2027 at 1:00 PM ET");
  t.equal(desc("Reminder: Auction Cut Deadline in 1 Week"), "Wednesday, July 28, 2027 at 9:00 PM ET");
  t.equal(desc("Reminder: Free Agent Auction Opens in 1 Week"), "Saturday, July 31, 2027 at 12:00 PM ET");
  t.equal(desc("Reminder: Contract Deadline in 1 Week"), "Sunday, September 5, 2027 at 11:59 PM ET");
});

test("2027 trade deadline: date and time come from MFL's 2027 calendar, as in 2026", async () => {
  const L = league(CAL_2027);
  TRADE_EVENTS = [{ id: "1", type: "TRADE", start_time: unixEt("2027-11-24T20:15:00-05:00") }];
  at("2027-11-17T09:05:00-05:00");
  const r = await L.sweep(2027);
  t.equal(r.status, 200, r.text.slice(0, 300));
  t.deepEqual(titles(), ["Reminder: Trade Deadline in 1 Week"]);
  t.match(POSTS[0].embed.description, /^Wednesday, November 24, 2027 at 8:15 PM ET\n/);
});

// With #1677 merged, the tag / rookie-extension reminder takes the one May rule (Thursday before Memorial Day) whatever
// either calendar holds, so it has a 2027 date even when the League Calendar has none. Without #1677 that event is
// undated like the rest. Both are checked, so this file passes in either merge order.
const MAY_RULE_IN_TREE = existsSync(new URL("../worker/src/may_deadline.js", import.meta.url));
const REST = ["rookie_draft", "cut_deadline", "free_agent_auction", "contract_deadline"];
const expectOnlyMayRuleOrNothing = (r, label) => {
  t.ok(!POSTS.some((p) => /2026/.test(p.embed.description || "")), label + ": no reminder states a 2026 date: " + titles().join(", "));
  if (MAY_RULE_IN_TREE) {
    t.equal(r.status, 200, label + ": " + r.text.slice(0, 300));
    t.deepEqual(titles(), ["Reminder: Expiring Rookie Extensions + Tag Deadline in 1 Week"], label + ": only the May-rule event has a date");
    t.match(POSTS[0].embed.description, /^Thursday, May 27, 2027 at 11:59 PM ET\n/);
  } else {
    t.equal(POSTS.length, 0, label + ": nothing sends: " + titles().join(", "));
    t.equal(r.json.ok, false, label);
  }
};

test("League Calendar still saved for 2026: no 2027 date is guessed or carried over; the undated events are named", async () => {
  const L = league(CAL_2026);
  at("2027-05-20T09:05:00-04:00");
  const r = await L.sweep(2027);
  expectOnlyMayRuleOrNothing(r, "saved for 2026");
  if (!MAY_RULE_IN_TREE) {
    t.equal(r.status, 400, r.text.slice(0, 300));
    t.match(r.json.error, /No reminder dates set for season 2027/);
  }
  t.deepEqual(r.json.undated_events, MAY_RULE_IN_TREE ? REST : ["rookie_extensions_and_tags", ...REST]);
  t.deepEqual(r.json.out_of_season_events, []);
  t.equal(r.json.calendar_read_error, "");
});

test("League Calendar saved with NO season and 2026 dates: those dates are not 2027 dates — ignored and named (review finding 1)", async () => {
  const L = league({ faa: CAL_2026.faa });
  at("2027-05-20T09:05:00-04:00");
  const r = await L.sweep(2027);
  expectOnlyMayRuleOrNothing(r, "no season");
  const out = r.json.out_of_season_events.map((x) => x.event_key);
  t.deepEqual(out, MAY_RULE_IN_TREE ? REST : ["rookie_extensions_and_tags", ...REST], JSON.stringify(r.json.out_of_season_events));
  t.ok(r.json.out_of_season_events.every((x) => x.deadline_date_et.startsWith("2026-")));
  t.deepEqual(r.json.undated_events, []);
});

test("a 2027 League Calendar with one mistyped year: that event is ignored and named, the rest send", async () => {
  const L = league({ season: "2027", faa: { ...CAL_2027.faa, contract_deadline_at: "2026-09-05T23:59" } });
  at("2027-07-24T09:05:00-04:00");
  await L.sweep(2027);
  // (the cut deadline's 1-week reminder, due 7-21, catches up truthfully labeled with the 4 days left)
  t.deepEqual(titles(), ["Reminder: Auction Cut Deadline in 4 Days", "Reminder: Free Agent Auction Opens in 1 Week"], "the correctly dated events still send");
  at("2027-08-29T09:05:00-04:00");
  const r = await L.sweep(2027);
  t.equal(r.status, 200, r.text.slice(0, 300));
  t.equal(POSTS.length, 2, "no contract reminder for a 2026 date: " + titles().join(", "));
  t.deepEqual(r.json.out_of_season_events, [{ event_key: "contract_deadline", deadline_date_et: "2026-09-05" }]);
});

test("League Calendar unreadable (D1 fault): reported as calendar_read_error, not as 'no date set'; next readable tick sends (review finding 2)", async () => {
  const L = league(CAL_2027, { unreadableCalendar: true });
  at("2027-05-20T09:05:00-04:00");
  const r = await L.sweep(2027);
  expectOnlyMayRuleOrNothing(r, "unreadable");
  t.match(r.json.calendar_read_error, /7429/);
  if (!MAY_RULE_IN_TREE) {
    t.equal(r.status, 503, r.text.slice(0, 300));
    t.match(r.json.error, /League Calendar could not be read/);
    t.equal(r.json.retryable, true);
  }
  const L2 = league(CAL_2027);
  at("2027-05-20T10:05:00-04:00");
  const r2 = await L2.sweep(2027);
  t.equal(r2.status, 200, r2.text.slice(0, 300));
  t.deepEqual(titles(), ["Reminder: Expiring Rookie Extensions + Tag Deadline in 1 Week"]);
});

test("test-discord for an event with no 2027 date: a clear 400 naming it, not 'Could not resolve reminder entry' (review finding 4)", async () => {
  const L = league({ season: "2027", faa: { ...CAL_2027.faa, contract_deadline_at: "" } });
  at("2027-05-01T10:00:00-04:00");
  const r = await L.testSend(2027, "contract_deadline", "one_week");
  t.equal(r.status, 400, r.text.slice(0, 300));
  t.equal(r.json.error, "event_has_no_date_for_season");
  t.ok(r.json.undated_events.includes("contract_deadline"));
  t.equal(POSTS.length, 0);
  const ok = await L.testSend(2027, "free_agent_auction", "one_week");
  t.equal(ok.status, 200, ok.text.slice(0, 300));
  t.equal(POSTS.length, 1);
  t.equal(POSTS[0].channel, String(CHANNEL + 5000), "the test channel, never the league channel");
  t.match(POSTS[0].embed.description, /^Saturday, July 31, 2027 at 12:00 PM ET\n/);
});

test("trade deadline withheld and nothing else dated: the 400 says the trade reminder was withheld too (review finding 5)", async () => {
  const L = league(null);
  TRADE_EVENTS = [];
  at("2027-11-17T09:05:00-05:00");
  const r = await L.sweep(2027);
  t.equal(r.json.trade_deadline_reminder_withheld, true, r.text.slice(0, 300));
  t.equal(POSTS.length, 0, "nothing due in November");
  if (!MAY_RULE_IN_TREE) {
    t.equal(r.status, 400, r.text.slice(0, 300));
    t.deepEqual(r.json.undated_events, ["rookie_extensions_and_tags", ...REST], "the five League Calendar events");
  }
});

test("a 2027 calendar with some dates blank: the dated events send, the blank ones are listed, none gets a guessed date", async () => {
  const L = league({ season: "2027", faa: { ...CAL_2027.faa, faa_roster_lock_at: "", contract_deadline_at: "" } });
  at("2027-07-24T09:05:00-04:00");
  const r = await L.sweep(2027);
  t.equal(r.status, 200, r.text.slice(0, 300));
  t.deepEqual(titles(), ["Reminder: Free Agent Auction Opens in 1 Week"]);
  t.deepEqual(r.json.undated_events, ["cut_deadline", "contract_deadline"]);
});

test("2026 is unchanged: with the 2026 League Calendar, the 24-hour contract reminder on 9-05 states its time", async () => {
  const L = league(CAL_2026);
  at("2026-09-05T09:05:00-04:00");
  const r = await L.sweep(2026);
  t.equal(r.status, 200, r.text.slice(0, 300));
  t.deepEqual(titles(), ["Reminder: Contract Deadline in 24 Hours"]);
  t.match(POSTS[0].embed.description, /^Sunday, September 6, 2026 at 11:59 PM ET\n/);
  t.deepEqual(r.json.undated_events, []);
});

test("2026 with NO League Calendar row: the recorded 2026 dates still send (the hardcoded row is the fallback)", async () => {
  const L = league(null);
  at("2026-09-05T09:05:00-04:00");
  const r = await L.sweep(2026);
  t.equal(r.status, 200, r.text.slice(0, 300));
  t.deepEqual(titles(), ["Reminder: Contract Deadline in 24 Hours"]);
  t.match(POSTS[0].embed.description, /^Sunday, September 6, 2026 at 9:00 PM ET\n/);
});

await run("deadline_reminders_any_season");
globalThis.Date = RealDate;
