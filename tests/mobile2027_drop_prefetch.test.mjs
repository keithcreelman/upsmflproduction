// Keith 2026-12-08: "when I opened up a player profile, it takes a long time for the player's drop option to pop up".
// Drop waits for the league's cut prices (a 2-6 s read). A signed-in owner's app asks for them right after the league loads; signed out, never.
//   node tests/mobile2027_drop_prefetch.test.mjs
import fs from "node:fs";
import { t, test, run } from "./fixtures/mini_test.mjs";

const app = fs.readFileSync(new URL("../apps/mobile2027/src/app.js", import.meta.url), "utf8");
const fn = app.slice(app.indexOf("function prefetchPrices"), app.indexOf("function loadPenalty("));

test("the prefetch runs only for a signed-in owner with a team, once, when nothing has asked yet", () => {
  t.ok(fn.length > 200, "prefetchPrices exists before loadPenalty");
  ["S.submitMode", "S.writes === false", "me.signedIn", "S.model", "S.sample.on", 'S.penalty.state !== "idle"', "t.id === me.fid"].forEach((g) => t.ok(fn.includes(g), g));
  t.ok(/loadPenalty\(false\)/.test(fn), "never forces a re-read");
  t.ok(!/fetch\(|loader\./.test(fn), "goes through loadPenalty, not its own request");
});

test("it is asked after the sign-in check and after the league loads (whichever finishes last finds both ready)", () => {
  const me = app.slice(app.indexOf("function checkMe"), app.indexOf("function canRefresh"));
  t.ok(me.includes("prefetchPrices();"), "after the sign-in check");
  const core = app.slice(app.indexOf("function loadCore"), app.indexOf("function same(a, b)"));
  t.ok(core.includes("prefetchPrices();"), "after the league load");
});

run("mobile2027_drop_prefetch");
