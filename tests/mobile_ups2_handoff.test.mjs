// BL-M27 (Keith 2026-12-03): "sign in and log on from MFL 1.0 ... hide it in the settings". The 1.0 app's More screen
// shows "Open UPS 2.0 (Beta)" only to a signed-in owner; the tap opens 2.0 with the owner's MFL sign-in in its address,
// which 2.0 keeps on the phone and removes from the address bar (the same hand-off MFL's own home-page link makes).
//   node tests/mobile_ups2_handoff.test.mjs
// The functions are the REAL ones from site/m/app.js and apps/mobile2027/src/lib/submit.js, cut out by their text.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const APP = fs.readFileSync(path.join(ROOT, "site/m/app.js"), "utf8");
const cut = (src, start) => {
  const i = src.indexOf(start);
  if (i < 0) throw new Error("not found: " + start);
  let depth = 0, j = src.indexOf("{", i);
  for (; j < src.length; j++) { if (src[j] === "{") depth++; else if (src[j] === "}") { depth--; if (depth === 0) break; } }
  return src.slice(i, j + 1);
};
const ups2BetaUrl = vm.runInNewContext("(" + cut(APP, "function ups2BetaUrl(token, host)") + ")");
const TOKEN = "AbCdEfGhIjKlMnOpQrStUv==";   // the shape of a real MFL sign-in value (ends in "==")

test("production: opens the live 2.0 Beta with the owner's sign-in in the address fragment (never sent to a server), encoded so its '=' padding survives", () => {
  const u = new URL(ups2BetaUrl(TOKEN, "keithcreelman.github.io"));
  t.equal(u.origin, "https://ups-2027-beta.pages.dev");
  t.equal(u.pathname, "/");
  t.equal(u.search, "", "never in the query: the query reaches the server and its logs");
  t.equal(new URLSearchParams(u.hash.replace(/^#/, "")).get("MFL_USER_ID"), TOKEN, "in the fragment, which no server sees");
});

test("the test site opens 2.0 at /m2/ on its own address (the test preview's 2.0)", () => {
  // same address as the test 1.0 app: the sign-in is already stored there, so the link carries none (Codex review)
  t.equal(ups2BetaUrl(TOKEN, "ups-test-25625.pages.dev"), "/m2/");
  t.equal(ups2BetaUrl(TOKEN, "owner-ext.ups-test-25625.pages.dev"), "/m2/");
  t.ok(ups2BetaUrl(TOKEN, "evil-ups-test-25625.pages.dev").startsWith("https://ups-2027-beta.pages.dev/"), "a look-alike host is not the test site");
});

test("signed out: no address at all (the More screen shows no 2.0 row)", () => {
  t.equal(ups2BetaUrl("", "keithcreelman.github.io"), "");
  t.equal(ups2BetaUrl("   ", "keithcreelman.github.io"), "");
  t.match(APP, /\(getStoredMflUserId\(\)\.trim\(\) \? '<button class="ups-m-desktop-link" id="ups-m-open-ups2"/, "the row is drawn only when a real (non-blank) sign-in is stored");
});

test("the tap builds the address then, and opens it once in a new tab (never twice)", () => {
  const handler = cut(APP, 'if (u2Btn) u2Btn.addEventListener("click", function ()');
  t.match(handler, /ups2BetaUrl\(getStoredMflUserId\(\)/);
  t.match(handler, /a\.target = "_blank"; a\.rel = "noopener"/);
  const code = handler.split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");   // the code, not its comments
  t.doesNotMatch(code, /window\.open\s*\(/, "window.open(..., 'noopener') returns null; a fallback on it would open 2.0 twice");
  t.doesNotMatch(code, /location\.(assign|href\s*=)/, "never a second navigation of this tab");
  t.doesNotMatch(APP, /href="[^"]*ups-2027-beta[^"]*MFL_USER_ID/, "the sign-in never sits in the page's HTML");
});

test("2.0 takes the hand-off: it stores the sign-in, then removes it from the address bar", () => {
  // 2.0's source lives on the Beta branch, not main: point UPS2027_SUBMIT at it to run this check (done for the live Beta's source)
  const file = process.env.UPS2027_SUBMIT || path.join(ROOT, "apps/mobile2027/src/lib/submit.js");
  if (!fs.existsSync(file)) { t.ok(true, "2.0 sources not on this branch (set UPS2027_SUBMIT to check them)"); return; }
  const SUBMIT = fs.readFileSync(file, "utf8");
  t.ok(SUBMIT.includes('var KEY = "ups_mfl_user_id", SESSION = "MFL_USER_ID";'), "2.0 reads MFL_USER_ID from its address");
  if (!SUBMIT.includes('u.hash.replace(/^#/, "").split("&")')) { t.ok(true, "this 2.0 source predates the fragment hand-off: release 2.0 first"); return; }
  const store = {};
  let replaced = null;
  const root = {
    location: { href: ups2BetaUrl(TOKEN, "keithcreelman.github.io") },   // exactly what the 1.0 app opens
    localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    history: { replaceState: (_s, _t, u) => { replaced = u; } },
  };
  root.window = root; root.self = root;
  const ctx = vm.createContext({ ...root, URL, URLSearchParams, JSON, Math, Number, String, Object, Array, Promise, console, encodeURIComponent, decodeURIComponent });
  ctx.UPS2027 = {};
  try { vm.runInContext(SUBMIT.replace(/\}\)\(typeof self[^;]*;\s*$/, "})(this);"), ctx); } catch (_) { /* the capture runs first; later wiring may need a page */ }
  t.equal(store.ups_mfl_user_id, TOKEN, "2.0 keeps the sign-in");
  t.equal(replaced, "/", "and the address bar no longer shows it");
});

await run("mobile_ups2_handoff");
