// Roadmap item 3, classic phone app: at a full roster the add's drop picker offers only drops that open an active spot; the confirm shows cap
// space before and after.   node tests/mobile_add_drop_full_roster.test.mjs
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const P = fs.readFileSync(path.join(ROOT, "site/m/views/players.js"), "utf8");
function sliceFn(src, sig) {
  const at = src.indexOf(sig); if (at < 0) throw new Error("missing " + sig);
  let depth = 0;
  for (let i = src.indexOf("{", at); i < src.length; i++) {
    if (src[i] === "{") depth++; else if (src[i] === "}" && --depth === 0) return src.slice(at, i + 1);
  }
  throw new Error("unclosed " + sig);
}
function app(over) {
  const confirms = [], toasts = [], sent = [];
  const ctx = vm.createContext({ console });
  ctx.window = { confirm: (m) => { confirms.push(m); return !!(over && over.yes); } };
  ctx.U = { safeStr: (v) => (v == null ? "" : String(v)), safeInt: (v, d) => (Number.isFinite(parseInt(v, 10)) ? parseInt(v, 10) : d), escapeHtml: (s) => String(s), fmtUsd: (n) => "$" + n, fmtUsdPrecise: (n) => "$" + n };
  ctx.DATA = { capAfterDrop: (pid) => (over && over.capUnknown ? { known: false } : { known: true, room: 5000, after: pid ? 14000 : 5000 }) };
  ctx.M = {
    ui: { showToast: (m, k) => toasts.push([m, k]) }, actions: { reloadData: () => Promise.resolve() },
    waivers: { submitFcfs: (p) => { sent.push(p); return Promise.resolve(over.answer); } },
  };
  ctx.nameForPid = (p) => "Player " + p; ctx.dropPenalty = () => 0; ctx.renderRoute = () => {}; ctx.showWaiverError = () => {};
  ctx.dropYear = () => 2027;
  vm.runInContext([sliceFn(P, "function fcfsDropPenaltySuffix("), sliceFn(P, "function confirmFcfsAdd(")].join("\n"), ctx);
  return { ctx, confirms, toasts, sent, run: (c) => vm.runInContext(c, ctx) };
}

test("the confirm shows cap space before and after, and that a drop can't be undone", () => {
  const m = app();
  m.run('confirmFcfsAdd("9002", ["101"])');
  t.match(m.confirms[0], /Cap space: \$5000 → \$13000/);
  t.match(m.confirms[0], /A drop can't be undone/);
  t.equal(m.sent.length, 0, "cancelled: nothing sent");
  const n = app({ capUnknown: true });
  n.run('confirmFcfsAdd("9002", [])');
  t.match(n.confirms[0], /Cap space after: not known yet/);
  t.doesNotMatch(n.confirms[0], /can't be undone/);
});

test("a verified add shows the confirmed balance; an unknown balance shows no number", async () => {
  const m = app({ yes: true, answer: { ok: true, verified: true, contract_note: "1-yr WW", cap_after: { known: true, room: 13000 } } });
  m.run('confirmFcfsAdd("9002", ["101"])');
  await new Promise((r) => setTimeout(r, 10));
  t.match(m.toasts[1][0], /added ✓ — 1-yr WW Cap space now \$13000\./);
  const n = app({ yes: true, answer: { ok: true, verified: true, contract_note: "1-yr WW", cap_after: { known: false } } });
  n.run('confirmFcfsAdd("9002", ["101"])');
  await new Promise((r) => setTimeout(r, 10));
  t.doesNotMatch(n.toasts[1][0], /Cap space/);
});

test("at a full roster, IR and taxi players are listed but can't be the drop", () => {
  t.match(P, /allowNone: !hr\.full,\s*activeOnly: hr\.full,/, "the add picker asks for a drop that opens a spot");
  t.match(P, /querySelectorAll\("button\.ups-m-drop-row"\)/, "only buttons are tappable");
  const ctx = vm.createContext({ console });
  ctx.M = { state: { viewerFranchiseId: "0008" } };
  ctx.U = { escapeHtml: (s) => String(s), fmtUsd: (n) => "$" + n };
  ctx.DATA = { computeCap: () => ({}) };
  ctx.dropRowPenaltyHtml = () => "";
  ctx.dropCandidateRows = () => [
    { id: "1", name: "Active One", pos: "WR", salary: 5000, activeSlot: true, authoritative: true },
    { id: "2", name: "Taxi Two", pos: "RB", salary: 4000, activeSlot: false, authoritative: true },
  ];
  vm.runInContext(sliceFn(P, "function renderDropSheet("), ctx);
  const full = vm.runInContext('renderDropSheet({ activeOnly: true, allowNone: false })', ctx);
  t.match(full, /<button class="ups-m-drop-row" data-drop-pid="1">/);
  t.doesNotMatch(full, /data-drop-pid="2"/);
  t.match(full, /Taxi Two<\/div><div class="sub">RB · IR or taxi: opens no active spot/);
  const room = vm.runInContext('renderDropSheet({ activeOnly: false, allowNone: true })', ctx);
  t.match(room, /data-drop-pid="2"/);
});

test("decision N5: at a full roster a blind claim needs an active player as its drop; below the limit nothing changes", () => {
  t.equal(P.match(/activeOnly: hr\.full,/g).length, 2, "both the add and the claim picker refuse IR and taxi at a full roster");
  const confirm = (full, dropPid) => {
    const toasts = [];
    const ctx = vm.createContext({ console });
    ctx.M = { ui: { showToast: (m) => toasts.push(m) } };
    ctx.U = { safeInt: (v, d) => d };
    ctx.document = { getElementById: () => null };
    ctx.waiverLimits = () => ({ min: 1000, step: 1000 });
    ctx.dropRequired = () => (full ? { active: 30, max: 30 } : null);
    ctx.dropCandidateRows = () => [{ id: "1", activeSlot: true }, { id: "2", activeSlot: false }];
    ctx.bidView = { addPid: "9", dropPid, amount: 1000 };
    let passed = false;
    ctx.parseBidK = () => null; ctx.legalBid = () => { passed = true; return 1000; };
    ctx.clonePlan = () => { throw new Error("past the check"); };
    vm.runInContext(sliceFn(P, "function confirmBid("), ctx);
    try { vm.runInContext("confirmBid()", ctx); } catch (e) { if (e.message !== "past the check") throw e; }
    return { passed, toasts };
  };
  t.match(confirm(true, "").toasts[0], /choose the player this claim replaces/);
  t.match(confirm(true, "2").toasts[0], /choose an active player\. That drop opens no spot/);
  t.match(confirm(true, "77").toasts[0], /opens no spot/, "a drop no longer on the roster");
  t.equal(confirm(true, "1").passed, true);
  t.equal(confirm(false, "").passed, true);
  t.equal(confirm(false, "2").passed, true);
});

test("decision N4: at a full active roster Activate and Promote are off and say why; with a spot, or an unread count, they're on", () => {
  const SH = fs.readFileSync(path.join(ROOT, "site/m/player_sheet.js"), "utf8");
  const button = (cap, max) => {
    const ctx = vm.createContext({ console });
    ctx.window = { UPS_MOBILE: { state: { viewerFranchiseId: "0010" } } };
    ctx.U = { safeInt: (v, d) => (Number.isFinite(parseInt(v, 10)) ? parseInt(v, 10) : d) };
    ctx.DATA = { computeCap: () => cap, rosterCapMax: () => max };
    vm.runInContext([sliceFn(SH, "function activeRosterFull("), sliceFn(SH, "function backToActiveHtml(")].join("\n"), ctx);
    return vm.runInContext('backToActiveHtml("activate-ir", "Activate from IR")', ctx);
  };
  const full = button({ rosterCount: 38, activeCount: 30 }, 30);
  t.match(full, /data-act="activate-ir" disabled>Activate from IR<\/button>/);
  t.match(full, /Active roster full\./);
  for (const [cap, max, why] of [[{ rosterCount: 37, activeCount: 29 }, 30, "a spot is open"], [{ rosterCount: 38, activeCount: 30 }, 35, "before the contract deadline"], [null, 30, "the roster isn't read"], [{ rosterCount: 0, activeCount: 0 }, 30, "an empty read"]]) {
    const h = button(cap, max);
    t.doesNotMatch(h, /disabled|Active roster full/, why);
  }
  t.match(SH, /backToActiveHtml\("promote-taxi", "Promote from Taxi"\)/);
  t.match(SH, /backToActiveHtml\("activate-ir", "Activate from IR"\)/);
});

await run("mobile_add_drop_full_roster");
