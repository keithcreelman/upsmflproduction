// 2.0 site review step 6 (C-04): reads that land together redraw the app ONCE, in the next frame; a tap still redraws at once.
//   node tests/mobile2027_speed.test.mjs
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const APP = fs.readFileSync(path.join(ROOT, "apps/mobile2027/src/app.js"), "utf8");
const VIEWS = fs.readFileSync(path.join(ROOT, "apps/mobile2027/src/lib/views.js"), "utf8");
const sliceFn = (src, sig) => {
  const at = src.indexOf(sig); if (at < 0) throw new Error("not found: " + sig);
  let i = src.indexOf("{", at), depth = 0;
  for (; i < src.length; i++) { if (src[i] === "{") depth++; else if (src[i] === "}" && --depth === 0) return src.slice(at, i + 1); }
  throw new Error("unbalanced: " + sig);
};

// The real renderSoon, with a render that only counts (it clears the flag exactly as the real one's first line does).
function world(withRaf) {
  const frames = [], timers = [], draws = [];
  const ctx = { draws, frames, timers, setTimeout: (f) => timers.push(f) };
  ctx.window = withRaf ? { requestAnimationFrame: (f) => frames.push(f) } : {};
  const head = APP.slice(APP.indexOf("  var soon = false;"), APP.indexOf("  function render(keepFocus) {"));
  t.match(APP.slice(APP.indexOf("  function render(keepFocus) {"), APP.indexOf("  function render(keepFocus) {") + 60), /\{\n    soon = false;/, "render's first line clears the waiting redraw");
  vm.runInNewContext(head + "\nfunction render(k) { soon = false; draws.push(k); }\nthis.renderSoon = renderSoon; this.render = render;", ctx);
  return ctx;
}

test("fifteen reads landing together: one redraw, in the next frame, keeping focus", () => {
  const w = world(true);
  for (let i = 0; i < 15; i++) w.renderSoon();
  t.equal(w.draws.length, 0, "nothing drawn yet"); t.equal(w.frames.length, 1, "one frame asked for");
  w.frames.shift()();
  t.deepEqual(w.draws, [true], "one redraw, as render(true)");
  w.renderSoon(); t.equal(w.frames.length, 1, "a read after that frame asks for the next one");
});

test("a tap's redraw is immediate and does the waiting redraw's work: the frame then draws nothing", () => {
  const w = world(true);
  w.renderSoon(); w.render(); t.deepEqual(w.draws, [undefined]);
  w.frames.shift()(); t.deepEqual(w.draws, [undefined], "no second redraw");
});

test("without requestAnimationFrame (the test harnesses): the next macrotask", () => {
  const w = world(false);
  w.renderSoon(); w.renderSoon(); t.equal(w.timers.length, 1); w.timers.shift()(); t.deepEqual(w.draws, [true]);
});

test("the reads that land in bulk use it: Team and Home reads, injury status, standings, penalty, Market, news, offers", () => {
  const intel = sliceFn(APP, "function intelRead(");
  t.match(intel, /holder\[key\] = next; renderSoon\(\);/); t.doesNotMatch(intel, /render\(true\)/);
  t.match(sliceFn(APP, "function ensureStatus("), /S\.intel\.status = next; renderSoon\(\);/);
  const bl = sliceFn(APP, "function buildLeague(");
  t.equal((bl.match(/renderSoon\(\)/g) || []).length, 3); t.doesNotMatch(bl, /render\(true\)/);
  t.match(sliceFn(APP, "function loadPenalty("), /S\.penalty = r; renderSoon\(\);/);
  const mk = sliceFn(APP, "function mkRead(");
  t.equal((mk.match(/renderSoon\(\)/g) || []).length, 2); t.doesNotMatch(mk, /render\(true\)/);
  t.match(sliceFn(APP, "function rsRead("), /renderSoon\(\); \}\);/);
  for (const f of ["function readOffers(", "function readThree("]) t.doesNotMatch(sliceFn(APP, f), /render\(true\)/, f);
  // a tap still draws at once: opening a sheet, a profile, a send
  t.match(sliceFn(APP, "function openAndReveal("), /render\(true\); S\.rev =/);
});

test("Settings says how old the rosters can be, and that the owner's own moves show at once", () => {
  t.match(VIEWS, /Rosters can be up to ten minutes old while a newer copy is fetched; the line at the top of Home and Team shows their age\. Your own moves show at once\./);
  t.doesNotMatch(VIEWS, /Each answer is kept for up to a minute/);
});

await run("mobile2027_speed");
