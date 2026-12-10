// Keith 2026-12-09: after a lineup change the editor puts the early game in the fixed slot. His case: a Thursday quarterback (Cousins) replaced a
// Monday one in SuperFlex while a Sunday quarterback (Brissett) held QB.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
globalThis.UPS_LINEUP_FLEX = require("../site/shared/lineup_flex.js");
const R = require("../apps/mobile2027/src/lib/roster.js");

const P = { 1: ["QB", "AAA", 10], 2: ["QB", "THU", 1], 3: ["RB", "AAA", 10], 4: ["RB", "BBB", 10], 5: ["WR", "AAA", 10], 6: ["WR", "LAT", 12], 7: ["TE", "AAA", 10], 8: ["TE", "LAT", 12], 9: ["TE", "MID", 11] };
const byId = {}, games = {};
for (const [id, [pos, club, ko]] of Object.entries(P)) { byId[id] = { id, pos, nflTeam: club }; games[club] = { opp: "ZZZ", kickoff: ko }; }
const S = { model: { byId, week: 14 }, intel: { mu: { 14: { state: "ok", data: { games } } } } };
const draft = { QB1: "1", RB1: "3", RB2: "4", WR1: "5", WR2: "6", TE1: "7", OFX1: "9", OFX2: "8", SFX: "2" };

test("the Thursday quarterback moves to QB and the Sunday one to SuperFlex; the starters stay the same", () => {
  const out = R.arrangeDraft(S, draft, 14);
  assert.equal(out.QB1, "2");
  assert.equal(out.SFX, "1");
  assert.deepEqual(Object.values(out).sort(), Object.values(draft).sort());
});

test("with the week's games not loaded the draft is left as it is", () => {
  assert.deepEqual(R.arrangeDraft({ model: S.model, intel: { mu: {} } }, draft, 14), draft);
});

test("a short lineup keeps every player", () => {
  const short = { ...draft }; delete short.OFX1;
  assert.deepEqual(Object.values(R.arrangeDraft(S, short, 14)).sort(), Object.values(short).sort());
});
