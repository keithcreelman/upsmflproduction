// After an owner's MYM is applied, the player sheet stops offering 2-Year / 3-Year (site/m/player_sheet.js).
//   node tests/owner_mym_sheet_after_done.test.mjs
//
// Seen in the test league (2026-12-04): after "Done. MFL shows the new contract." the sheet behind the result kept its
// pre-MYM roster row and still showed the MYM buttons until a reload. The REAL ownerMymAnswer is cut out of the page by its
// text (never re-typed) and run with stubs: on "applied" it marks the player done for the life of the page and re-renders
// the footer at once, then refreshes the roster row after the data reload and re-renders again. The footer's MYM block is
// skipped for a marked player, also when the sheet is reopened before the reload lands. A Block note being typed is never repainted.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SHEET = fs.readFileSync(path.join(ROOT, "site/m/player_sheet.js"), "utf8");
const sliceFn = (src, sig) => {
  const at = src.indexOf(sig); if (at < 0) throw new Error("not found: " + sig);
  let i = src.indexOf("{", at), depth = 0;
  for (; i < src.length; i++) { if (src[i] === "{") depth++; else if (src[i] === "}" && --depth === 0) return src.slice(at, i + 1); }
  throw new Error("unbalanced: " + sig);
};

function load(sheetPid) {
  const log = [];
  let releaseReload;
  const reloaded = new Promise((r) => { releaseReload = r; });
  const ctx = vm.createContext({ String, Promise, console });
  ctx.footerState = { pid: sheetPid, rosterRow: { id: sheetPid, contractYear: "1" }, editingOtb: false };
  ctx.mymAppliedPids = {};
  ctx.U = { escapeHtml: (x) => String(x), fmtUsd: (n) => "$" + n };
  ctx.setExtBody = (html, sub) => { log.push(["body", sub]); return {}; };
  ctx.fmtMymTerms = () => "terms";
  ctx.rerenderFooter = () => log.push(["rerender", !!ctx.mymAppliedPids[ctx.footerState.pid], ctx.footerState.rosterRow && ctx.footerState.rosterRow.contractYear]);
  ctx.findRosterRowAcrossLeague = (pid) => ({ row: { id: pid, contractYear: "2" } });
  ctx.window = { UPS_MOBILE: {
    ui: { showToast: () => {} },
    actions: { reloadData: () => reloaded.then(() => { log.push(["reloaded"]); }) },
    route: { renderRoute: () => log.push(["route"]) },
  } };
  vm.runInContext(sliceFn(SHEET, "function ownerMymAnswer(") + "\nthis.answer = ownerMymAnswer;", ctx);
  return { ctx, log, releaseReload };
}

test("applied: the sheet's MYM is withdrawn at once, and the footer is redrawn from the reloaded roster row", async () => {
  const { ctx, log, releaseReload } = load("15261");
  const done = ctx.answer({ status: "applied", terms: { status: "Vet-MYM" } }, { pid: "15261" }, 2);
  t.equal(ctx.mymAppliedPids["15261"], true, "marked done before the reload finishes");
  t.deepEqual(log.find((x) => x[0] === "rerender"), ["rerender", true, "1"], "redrawn at once, without waiting for the reload");
  releaseReload(); await done;
  const last = log.filter((x) => x[0] === "rerender").pop();
  t.deepEqual(last, ["rerender", true, "2"], "redrawn again from the fresh roster row");
  t.ok(log.some((x) => x[0] === "route"));
});

test("applied for a player whose sheet is no longer open: the open sheet is left alone", async () => {
  const { ctx, log, releaseReload } = load("99999");
  const done = ctx.answer({ status: "applied", terms: { status: "Vet-MYM" } }, { pid: "15261" }, 2);
  releaseReload(); await done;
  t.equal(ctx.mymAppliedPids["15261"], true, "still remembered for when that player is reopened");
  t.equal(log.filter((x) => x[0] === "rerender").length, 0, "the other player's sheet is not redrawn");
});

test("a Block note being typed is not repainted; the roster row is still refreshed", async () => {
  const { ctx, log, releaseReload } = load("15261");
  ctx.footerState.editingOtb = true;
  const done = ctx.answer({ status: "applied", terms: { status: "Vet-MYM" } }, { pid: "15261" }, 2);
  releaseReload(); await done;
  t.equal(log.filter((x) => x[0] === "rerender").length, 0);
  t.equal(ctx.footerState.rosterRow.contractYear, "2");
});

test("the footer's MYM block is skipped for a marked player, and opening a sheet keeps the marks", () => {
  const footer = sliceFn(SHEET, "function renderActionsFooter(");
  t.match(footer, /if \(elig\.mymEligible && !mymAppliedPids\[String\(pid\)\]\) \{/);
  const open = sliceFn(SHEET, "function open(pid, opts)");
  t.doesNotMatch(open, /mymAppliedPids/);
});

await run("owner_mym_sheet_after_done");
