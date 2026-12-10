// Keith 2026-12-09: "let's order IR based on return date".
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const PC = require("../apps/mobile2027/src/lib/plcard.js");

const players = ["a", "b", "c", "d", "e"].map((id) => ({ id }));
const mfl = (return_date) => ({ return_date });
const S = { intel: { status: { state: "ok", data: {
  players: { a: { mfl: {} }, b: { mfl: {} }, c: { mfl: {} }, e: { mfl: {} } },
  returns: { a: { mfl: mfl("2027-01-03") }, b: { mfl: mfl("2026-12-14") }, c: { mfl: mfl("2026-11-01") }, e: { mfl: mfl("2026-12-21") } },
} } } };
const now = Date.parse("2026-12-09T20:00:00Z");
const ids = (o) => PC.irOrder(S, players, o).map((p) => p.id).join("");

test("soonest return first; a passed date and no date keep their order at the end", () => {
  assert.equal(ids({ now, fresh: true }), "beacd");
});

test("without a fresh injury read the order is unchanged", () => {
  assert.equal(ids({ now, fresh: false }), "abcde");
});
