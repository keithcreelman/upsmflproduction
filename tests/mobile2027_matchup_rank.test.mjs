// Keith 2026-12-09: lineup rows show the opponent's rank against the position ("similar to yahoo"), and the Schedule tab ranks this week too.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const views = readFileSync(new URL("../apps/mobile2027/src/lib/views.js", import.meta.url), "utf8");
const card = readFileSync(new URL("../apps/mobile2027/src/lib/plcard.js", import.meta.url), "utf8");

test("lineup rows carry the rank next to the opponent, from the loaded games read", () => {
  assert.match(views, /parts\.push\(nw\(opp\) \+ \(S\.view === "lineup" \? matchupRank\(S, p, wk\) : ""\)\)/);
  assert.match(views, /PC\.defRank\(mr\.data/);
});

test("the schedule's season table ranks the current week's opponent, not only later weeks", () => {
  assert.match(card, /x\.state !== "final" && x\.state !== "live" && w >= \(cur \|\| 0\)/);
});
