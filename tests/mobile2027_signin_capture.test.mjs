// 2.0 sign-in hand-off (BL-M27): the sign-in arrives in the address — the query (MFL's home-page link) or the fragment
// (#MFL_USER_ID=…, the 1.0 app's "Open UPS 2.0"; a fragment never reaches a server). 2.0 keeps it on the phone and
// removes it from the address bar, leaving the rest of the address as it was.
//   node tests/mobile2027_signin_capture.test.mjs
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = fs.readFileSync(path.join(ROOT, "apps/mobile2027/src/lib/submit.js"), "utf8");
const TOKEN = "AbCdEfGhIjKlMnOpQrStUv==";

function load(href) {
  const store = {}; const out = { replaced: null };
  const root = {
    location: { href },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    history: { replaceState: (_s, _t, u) => { out.replaced = u; } },
  };
  root.window = root; root.self = root; root.UPS2027 = {};
  const ctx = vm.createContext({ ...root, URL, URLSearchParams, JSON, Math, Number, String, Object, Array, Promise, console, encodeURIComponent, decodeURIComponent, setTimeout, clearTimeout });
  try { vm.runInContext(SRC, ctx); } catch (_) { /* the capture runs first; later wiring may need a page */ }
  return { store, out };
}

test("query (MFL's home-page link): kept, removed from the address, the route fragment kept", () => {
  const a = load("https://ups-2027-beta.pages.dev/?MFL_USER_ID=" + encodeURIComponent(TOKEN) + "#p=16617");
  t.equal(a.store.ups_mfl_user_id, TOKEN); t.equal(a.out.replaced, "/#p=16617");
});

test("fragment (the 1.0 app's hand-off): kept, removed from the address; nothing else in the address", () => {
  const a = load("https://ups-2027-beta.pages.dev/#MFL_USER_ID=" + encodeURIComponent(TOKEN));
  t.equal(a.store.ups_mfl_user_id, TOKEN); t.equal(a.out.replaced, "/");
});

test("fragment with routing pairs: only the sign-in pair is removed", () => {
  const a = load("https://ups-2027-beta.pages.dev/?x=1#p=16617&MFL_USER_ID=" + encodeURIComponent(TOKEN) + "&pt=contract");
  t.equal(a.store.ups_mfl_user_id, TOKEN); t.equal(a.out.replaced, "/?x=1#p=16617&pt=contract");
});

test("no sign-in in the address: nothing stored, the address (including a plain #home) untouched", () => {
  const a = load("https://ups-2027-beta.pages.dev/#home");
  t.equal(a.store.ups_mfl_user_id, undefined); t.equal(a.out.replaced, null);
  const b = load("https://ups-2027-beta.pages.dev/#MFL_USER_ID=");
  t.equal(b.store.ups_mfl_user_id, undefined, "an empty value is not a sign-in"); t.equal(b.out.replaced, null);
});

test("a bare route in the fragment stays exactly as written (Codex round 3: #home&MFL_USER_ID=… must not become #home=)", () => {
  const a = load("https://ups-2027-beta.pages.dev/#home&MFL_USER_ID=" + encodeURIComponent(TOKEN));
  t.equal(a.store.ups_mfl_user_id, TOKEN); t.equal(a.out.replaced, "/#home");
  const b = load("https://ups-2027-beta.pages.dev/#MFL_USER_ID=" + encodeURIComponent(TOKEN) + "&home");
  t.equal(b.out.replaced, "/#home");
  const c = load("https://ups-2027-beta.pages.dev/#MFL_USER_ID=%E0%A4%A");
  t.equal(c.store.ups_mfl_user_id, undefined, "a malformed encoding is not a sign-in"); t.equal(c.out.replaced, null);
});

test("duplicates: the first sign-in pair decides; an empty or malformed first value is no sign-in (Codex round 4)", () => {
  const a = load("https://ups-2027-beta.pages.dev/#MFL_USER_ID=&MFL_USER_ID=" + encodeURIComponent(TOKEN));
  t.equal(a.store.ups_mfl_user_id, undefined); t.equal(a.out.replaced, null);
  const b = load("https://ups-2027-beta.pages.dev/#MFL_USER_ID=%E0%A4%A&MFL_USER_ID=" + encodeURIComponent(TOKEN));
  t.equal(b.store.ups_mfl_user_id, undefined);
  const c = load("https://ups-2027-beta.pages.dev/#MFL_USER_ID=" + encodeURIComponent(TOKEN) + "&MFL_USER_ID=other");
  t.equal(c.store.ups_mfl_user_id, TOKEN, "the first value, not the second"); t.equal(c.out.replaced, "/");
});

test("query and fragment together: the query comes first and decides, even when empty (Codex round 5)", () => {
  const a = load("https://ups-2027-beta.pages.dev/?MFL_USER_ID=#MFL_USER_ID=" + encodeURIComponent(TOKEN));
  t.equal(a.store.ups_mfl_user_id, undefined, "an empty query sign-in never falls through to the fragment");
  const b = load("https://ups-2027-beta.pages.dev/?MFL_USER_ID=" + encodeURIComponent(TOKEN) + "#MFL_USER_ID=other");
  t.equal(b.store.ups_mfl_user_id, TOKEN); t.equal(b.out.replaced, "/", "both pairs leave the address");
});

await run("mobile2027_signin_capture");
