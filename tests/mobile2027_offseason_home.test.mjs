// Keith 2026-12-04 (off-season plan item 1, site review A-07, A-08, B "League opens on Scores", B off-season Market): once this season's dates have
// passed, Home's League dates card shows next season's stored dates; the Calendar lists them; Live scoring says "No games this week" instead of a
// spinner; League opens on Standings with no live week; Market's closed-window chip names the next league date.
//   node tests/mobile2027_offseason_home.test.mjs
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "apps/mobile2027/src");
const require = createRequire(import.meta.url);
const CAL = require(path.join(SRC, "lib/calendar.js"));
const read = (f) => fs.readFileSync(path.join(SRC, f), "utf8");
const text = (h) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

// the live worker's answers on 2026-12-04 (after the 2027 rows were stored): 2026 has nothing left; 2027 has the spring and summer dates
const Y2026 = { ok: true, season: "2026", events: [
  { event: "ups_rookie_draft", date: "2026-05-24" }, { event: "ups_fa_auction_start", date: "2026-07-25" },
  { event: "ups_contract_deadline", date: "2026-09-06" }, { event: "ups_trade_deadline", date: "2026-11-25" }] };
const Y2027 = { ok: true, season: "2027", events: [
  { event: "ups_tag_deadline", date: "2027-05-27" }, { event: "ups_rookieextension_deadline", date: "2027-05-27" },
  { event: "ups_expired_rookie_auction_start", date: "2027-05-29" }, { event: "ups_rookie_draft", date: "2027-05-30" },
  { event: "ups_last_day_for_cuts", date: "2027-07-28" }, { event: "ups_fa_auction_start", date: "2027-07-31" },
  { event: "ups_faa_nom_deadline", date: "2027-08-10" }, { event: "ups_contract_deadline", date: "2027-09-05" },
  { event: "preseason_mymdeadline", date: null }] };
const NOW = Date.parse("2026-12-04T17:00:00Z");
const ok = (data) => ({ state: "ok", data });

test("Home's League dates: with this season's dates all passed, next season's first date shows (both on a shared day), labeled with the season", () => {
  const h = text(CAL.card({}, ok(Y2026), NOW, ok(Y2027), 2027));
  t.match(h, /League dates Calendar Next · 2027 season Thu, May 27 in 174 days Franchise tag deadline Thu, May 27 in 174 days Rookie extension deadline/);
  t.doesNotMatch(h, /No more league dates/);
  // in season, this season's next date comes first and next season's isn't mentioned
  const mid = text(CAL.card({}, ok(Y2026), Date.parse("2026-11-01T12:00:00Z"), ok(Y2027), 2027));
  t.match(mid, /Next Wed, Nov 25 in 24 days Trade deadline/); t.doesNotMatch(mid, /2027 season/);
  // next season not read yet: the card waits rather than saying "no more"; can't be read: the old line
  t.match(text(CAL.card({}, ok(Y2026), NOW, { state: "loading" }, 2027)), /League dates Calendar Loading next season’s dates…/, "the card stays while next season loads (Codex MAT-1)");
  t.match(text(CAL.card({}, ok(Y2026), NOW, { state: "error" }, 2027)), /No more league dates this season\./);
  t.match(text(CAL.card({}, ok(Y2026), NOW, null, 2027)), /No more league dates this season\./);
});

test("The Calendar sheet lists next season's dates between Coming up and Passed; dates the worker can't resolve are left out", () => {
  const h = text(CAL.sheet({}, ok(Y2026), NOW, 2026, ok(Y2027), 2027));
  t.match(h, /No more league dates this season\. 2027 season Thu, May 27 in 174 days Franchise tag deadline .* Sat, May 29 Expired rookie auction opens Sun, May 30 Rookie draft Wed, Jul 28 in 236 days Last day for cuts before the auction Sat, Jul 31 Free agent auction opens Tue, Aug 10 in 249 days Last day to nominate in the auction Sun, Sep 5 in 275 days Contract deadline \(extensions, MYAC\) Passed/);
  t.doesNotMatch(h, /MYM deadline for preseason pickups/, "an unresolved 2027 date isn't listed");
});

test("Calendar rows (Keith 2026-12-06): deadlines count down in days; a row with a matching screen opens it; openings and passed dates do neither", () => {
  const by = Object.fromEntries(CAL.rows(Y2027, NOW).map((r) => [r.key, r]));
  t.deepEqual([by.ups_tag_deadline.go, by.ups_rookieextension_deadline.go, by.ups_contract_deadline.go, by.ups_last_day_for_cuts.go], ["contracts", "contracts", "contracts", "roster"]);
  for (const k of ["ups_rookie_draft", "ups_expired_rookie_auction_start", "ups_fa_auction_start"]) t.deepEqual([by[k].left, by[k].go], ["", ""], k + ": not a deadline, and 2.0 has no screen for it");
  t.deepEqual([by.ups_faa_nom_deadline.left, by.ups_faa_nom_deadline.go], ["in 249 days", ""], "counted, nowhere to open");
  const day = (iso) => CAL.rows(Y2027, Date.parse(iso)).find((r) => r.key === "ups_tag_deadline");
  t.equal(day("2027-05-26T16:00:00Z").left, "Tomorrow");
  t.deepEqual([day("2027-05-27T16:00:00Z").left, day("2027-05-27T16:00:00Z").today], ["", true], "the day itself says Today, once");
  t.equal(day("2027-05-27T03:30:00Z").left, "Tomorrow", "11:30 PM ET the night before is still the day before");
  t.deepEqual([day("2027-05-28T16:00:00Z").left, day("2027-05-28T16:00:00Z").go], ["", ""], "passed");
  const h = CAL.sheet({}, ok(Y2026), NOW, 2026, ok(Y2027), 2027);
  t.match(h, /<button class="calr calgo" data-act="hgo" data-v="contracts"><span class="cald">Thu, May 27<small>in 174 days<\/small>/);
  t.doesNotMatch(h, /<button[^>]*>(?:(?!<\/button>).)*Rookie draft/, "no tap target on a row with nowhere to go");
  t.doesNotMatch(h.split(">Passed<")[1], /calgo|<small>in /, "nothing passed links or counts");
});

test("nextUp: this season's next date, else next season's; none when neither has one", () => {
  t.equal(CAL.nextUp(ok(Y2026), ok(Y2027), NOW).key, "ups_tag_deadline");
  t.equal(CAL.nextUp(ok(Y2026), ok(Y2027), Date.parse("2026-11-01T12:00:00Z")).key, "ups_trade_deadline");
  t.equal(CAL.nextUp(ok(Y2026), null, NOW), null);
});

test("Live scoring with no game week says so (no endless Loading); League opens on Standings; Market's closed chip names the next date; next season is read", () => {
  const sc = read("lib/scores.js"), app = read("app.js"), mk = read("lib/market.js"), data = read("lib/data.js"), views = read("lib/views.js");
  t.match(sc, /if \(!c && S\.model && !S\.model\.week\) return '<div class="card bandc sccard">' \+ head \+ '<div class="ex">No games this week\.<\/div>'/);
  t.match(app, /if \(v === "league" && S\.model && !S\.model\.week && S\.lgSub === "scores" && S\.sc\) S\.lgSub = "standings";/);
  t.match(mk, /return chip\("off", "No adds or drops right now", nx \? "next: " \+ nx\.label \+ ", " \+ S\.calUi\.dayText\(nx\.date\) : ""\);/);
  t.match(app, /intelRead\(S\.intel, "lcalNext", function \(f\) \{ return loader\.loadLeagueDates\(ny, f\); \}/);
  t.match(data, /leagueDates: function \(season\) \{ return base \+ "\/api\/league-events\?" \+ q\(\{ season: season, from: "all", limit: 50 \}\); \}/);
  t.match(views, /CALUI\.card\(S2, S2\.intel && S2\.intel\.lcal, Date\.now\(\), S2\.intel && S2\.intel\.lcalNext, S2\.model \? S2\.model\.season \+ 1 : ""\)/);
  t.match(app, /ensureLeagueCal\(false\);   \/\/ the closed-window chip names the next league date/);
});

await run("mobile2027_offseason_home");
