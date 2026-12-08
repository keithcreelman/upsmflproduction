// UPS 2.0 Report a Bug (Keith 2026-12-08: "add in the gears, a 'Report a Bug' feature ... for now let's give them a manual option").
// The owner copies the text; the app sends nothing.
//   node tests/mobile2027_report_bug.test.mjs
import fs from "node:fs";
import { createRequire } from "node:module";
import { t, test, run } from "./fixtures/mini_test.mjs";

const require = createRequire(import.meta.url);
const F = require("../apps/mobile2027/src/lib/format.js");
const read = (p) => fs.readFileSync(new URL(`../apps/mobile2027/src/${p}`, import.meta.url), "utf8");
const INFO = { team: "Example Team", screen: "Team › Roster › Lineup", week: 14, when: "Tue 1:05 PM ET", phone: "iPhone or iPad, 375 by 667", build: "abc123",
  problem: { at: "Tue 1:04 PM ET", title: "Couldn’t confirm your lineup", reason: "MFL didn’t answer.", text: "" }, data: "" };

test("the report says what happened, where, on what, and the last thing that didn't go through", () => {
  const r = F.bugReport("  My lineup would not submit ", INFO).split("\n");
  t.equal(r[0], "UPS 2.0 bug report");
  t.equal(r[1], "What happened: My lineup would not submit");
  ["Team: Example Team", "Screen: Team › Roster › Lineup", "Week: 14", "When: Tue 1:05 PM ET", "Phone: iPhone or iPad, 375 by 667", "App version: abc123",
    "Last problem: Tue 1:04 PM ET · Couldn’t confirm your lineup · MFL didn’t answer."].forEach((line) => t.ok(r.includes(line), line));
});

test("signed out, nothing typed and no problem seen each say so", () => {
  const r = F.bugReport("", { screen: "Home" });
  t.ok(r.includes("What happened: (not filled in)"));
  t.ok(r.includes("Team: Not signed in"));
  t.ok(r.includes("Last problem: none seen since the app opened"));
  t.ok(F.bugReport("", { data: "didn’t load" }).includes("League data: didn’t load"));
});

test("sign-in values, addresses and emails never ride along in the lines the app adds", () => {
  const bad = "failed https://x.test/a?MFL_USER_ID=aB3dEfGhIjKlMnOpQrStUvWxYz012345 MFL_USER_ID=short1 Bearer zzz9 me@example.com token: q1w2";
  const r = F.bugReport("", { problem: { at: "now", title: "Not sent", reason: bad } });
  ["x.test", "aB3dEfGh", "short1", "zzz9", "me@example.com", "q1w2"].forEach((s) => t.ok(!r.includes(s), s));
  t.ok(!F.scrub("aB3dEfGhIjKlMnOpQrStUvWxYz012345%3D").includes("aB3d"));
  t.equal(F.scrub("MFL didn’t make the change."), "MFL didn’t make the change.");
});

test("the gear has the row, the sheet says nothing is sent, and the report code makes no request", () => {
  const views = read("lib/views.js"), app = read("app.js");
  t.ok(views.includes('data-act="bugopen"'));
  t.ok(views.includes("Nothing is sent from here."));
  const block = app.slice(app.indexOf("function noteProblem"), app.indexOf("function render(keepFocus)"));
  t.ok(block.length > 500);
  t.ok(!/fetch\(|XMLHttpRequest|sendBeacon|U\.submit|navigator/.test(block), "no send, and nothing the build's guard bans");
});

test("a report opened before the app finished loading is brought up to date, and never calls an unchecked sign-in signed out", () => {
  const app = read("app.js");
  t.ok(app.includes('S.me ? "" : "Sign-in not checked yet"'));
  t.ok(app.includes('S.bug.info = bugInfo(); S.bug.full ='), "copy reads the facts again");
});

run("mobile2027_report_bug");
