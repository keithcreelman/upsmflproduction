// Keith 2026-12-04 (phone): choosing a group in Market's bid sheet reopened the picker. The redraw after a dropdown's own choice
// must not focus the redrawn <select> (on iPhone that opens it again); a tapped button or tab still keeps focus.
//   node tests/mobile2027_select_refocus.test.mjs
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const APP = fs.readFileSync(path.join(ROOT, "apps/mobile2027/src/app.js"), "utf8");
const sliceFn = (src, sig) => {
  const at = src.indexOf(sig); if (at < 0) throw new Error("not found: " + sig);
  let i = src.indexOf("{", at), depth = 0;
  for (; i < src.length; i++) { if (src[i] === "{") depth++; else if (src[i] === "}" && --depth === 0) return src.slice(at, i + 1); }
  throw new Error("unbalanced: " + sig);
};
// the real focusKey, against a stub document
function focusKeyFor(el) {
  const ctx = { document: { activeElement: el }, appEl: { contains: () => true } };
  vm.runInNewContext(sliceFn(APP, "function focusKey()") + "\nthis.focusKey = focusKey;", ctx);
  return ctx.focusKey();
}
const el = (tagName, attrs) => ({ tagName, getAttribute: (k) => (k in attrs ? attrs[k] : null) });

test("a dropdown is not focused again after its choice redraws the screen (Market's group, a drop, the team pickers)", () => {
  for (const act of ["mkwhere", "mkdrop", "mkadddrop", "scteam", "skteam", "txteam", "rsnteam"])
    t.equal(focusKeyFor(el("SELECT", { "data-act": act, "data-i": "0" })), null, act);
  t.equal(focusKeyFor(el("select", { "data-act": "mkwhere" })), null, "lower-case tag name too");
});

test("a tapped button or tab keeps its focus, as before", () => {
  t.equal(focusKeyFor(el("BUTTON", { "data-act": "nav", "data-v": "market" })), '[data-act="nav"][data-v="market"]');
  t.equal(focusKeyFor(el("BUTTON", { "data-act": "mkgo", "data-pid": "123" })), '[data-act="mkgo"][data-pid="123"]');
  t.equal(focusKeyFor(el("DIV", {})), null, "no data-act: nothing to restore");
});

test("Market's dropdowns redraw with keepFocus, so the guard is what stops the picker reopening", () => {
  const mk = sliceFn(APP, "function mkChanged(");
  t.match(mk, /act === "mkwhere"[^\n]*render\(true\)/);
});

await run("mobile2027_select_refocus");
