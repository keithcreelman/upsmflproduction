// Every 1.0 drop confirmation names the cap season the WORKER charges (the preview's own `charge`), and with a penalty and no
// confirmed season nothing is sent (Keith 2026-12-06, contracts item 5). The bid sheet counts a drop against this season only
// when this season is the one charged. No MFL write happens here.
import fs from "node:fs";
import vm from "node:vm";
import { t, test, run } from "./fixtures/mini_test.mjs";

const read = (p) => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8");
function sliceFn(src, sig) {
  const start = src.indexOf(sig);
  if (start < 0) throw new Error(sig + " not found");
  let i = src.indexOf(") {", start) + 2, depth = 0;
  for (; i < src.length; i += 1) { if (src[i] === "{") depth += 1; else if (src[i] === "}" && --depth === 0) break; }
  return src.slice(start, i + 1);
}
const HOLD = "Not sent. The cap year for this penalty isn’t confirmed yet. Reload and try again.";
const NEXT = { ok: true, applies_to_season: 2027 };

test("the year is only the worker's exact answer: anything else is unconfirmed", () => {
  const ctx = vm.createContext({ console });
  ctx.window = ctx; ctx.addEventListener = () => {};
  ctx.UPS_MOBILE = { state: {} };
  vm.runInContext(read("site/m/front_office_penalty.js"), ctx);
  const year = (charge) => { ctx.UPS_MOBILE.state.capPenaltyMeta = charge === undefined ? null : { charge }; return vm.runInContext("UPS_FRONT_OFFICE.chargeSeason()", ctx); };
  t.equal(year(NEXT), 2027);
  for (const bad of [undefined, null, {}, { ok: false, applies_to_season: 2027 }, { ok: "yes", applies_to_season: 2027 }, { ok: true, applies_to_season: null }, { ok: true, applies_to_season: 0 }]) t.equal(year(bad), null);
});

test("claim bid sheet: a penalty charged to next season does not come off this season's cap room", () => {
  const P = read("site/m/views/players.js");
  const ctx = vm.createContext({ console });
  ctx.U = { fmtUsd: (n) => "$" + n };
  ctx.M = { state: { viewerFranchiseId: "0008", ctx: { year: "2026" } } };
  ctx.bidView = { dropPid: "1", amount: 1000 };
  ctx.dropPenalty = () => 4500;
  let after = { known: true, after: 16000, chargeSeason: "2027" };
  ctx.DATA = { computeCap: () => ({ capAmount: 300000, capRoom: 10000 }), capAfterDrop: () => after };
  vm.runInContext(sliceFn(P, "function bidAdvisoryHtml("), ctx);
  const html = () => vm.runInContext("bidAdvisoryHtml()", ctx);
  t.match(html(), /Cap room after that drop: <strong>\$16000<\/strong> The \$4500 penalty goes on your 2027 cap\./);
  after = { known: false };
  t.match(html(), /Cap room after that drop: <strong>not known yet<\/strong>/);
});

test("desktop Front Office: the confirm names the year; with a penalty and no year there is no confirm and no send", async () => {
  const FO = read("site/rosters/v2/front_office.js");
  const boot = (charge) => {
    const ctx = vm.createContext({ console });
    const confirms = [], toasts = [];
    ctx.window = { confirm: (m) => { confirms.push(m); return false; } };
    Object.assign(ctx, { STATE: { capPenaltyCharge: charge }, safeStr: (v) => String(v || ""), safeInt: (v, d) => d, fmtUSD: (n) => "$" + n,
      dropPenaltyEstimate: () => ({ amount: 4500, note: "" }), flashToast: (m) => toasts.push(m) });
    vm.runInContext(sliceFn(FO, "async function submitRosterMove("), ctx);
    return { ctx, confirms, toasts };
  };
  const ok = boot(NEXT);
  await ok.ctx.submitRosterMove("drop_player", { name: "A Player" });
  t.match(ok.confirms[0], /Estimated cap penalty: \$4500 · counts against the 2027 cap/);
  const held = boot(null);
  await held.ctx.submitRosterMove("drop_player", { name: "A Player" });
  t.equal(held.confirms.length, 0);
  t.equal(held.toasts[0], HOLD);
});

test("Roster Workbench: the confirm text names the year, and the year comes from the preview's charge", () => {
  const RW = read("site/rosters/roster_workbench.js");
  const ctx = vm.createContext({ console });
  ctx.money = (n) => "$" + n; ctx.safeStr = (v) => String(v || ""); ctx.__capPenaltyCharge = NEXT;
  vm.runInContext([sliceFn(RW, "function capPenaltyChargeSeason("), sliceFn(RW, "function dropConfirmPenaltyText(")].join("\n"), ctx);
  t.equal(vm.runInContext("capPenaltyChargeSeason()", ctx), 2027);
  t.match(vm.runInContext("dropConfirmPenaltyText({ amount: 4500 }, capPenaltyChargeSeason())", ctx), /\$4500 · counts against the 2027 cap/);
  t.match(RW, /__capPenaltyCharge = payload\.charge \|\| null;/);
  const submit = sliceFn(RW, "function submitRosterMove(");
  t.ok(submit.indexOf(HOLD) > -1 && submit.indexOf(HOLD) < submit.indexOf("window.confirm("), "held before the confirm");
});

test("all five drop paths hold with the same sentence, and the desktop popup says when a drop is not priced", () => {
  for (const f of ["site/m/player_sheet.js", "site/m/views/players.js", "site/rosters/v2/front_office.js", "site/rosters/roster_workbench.js", "site/shared/player_actions_native.js"]) {
    t.ok(read(f).indexOf(HOLD) > -1, f);
  }
  const N = read("site/shared/player_actions_native.js");
  t.match(N, /if \(pen > 0 && !year\) \{ root\.alert\(/);
  t.match(N, /counts against the " \+ year \+ " cap/);
  t.match(N, /Cap penalty: not priced yet\. It may not be \$0\./);
});

await run("drop_charge_year");
