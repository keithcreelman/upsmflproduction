// How the screens say what is on MFL and what isn't, for charges carried from one season to the next: the season filter's
// label, the split (On MFL / Not on MFL yet / Being checked / Total), what is left out of the total, and the notes.
//   node tests/carried_money_split.test.mjs
//
// The shipped page code draws the real worker's answers. Everything is made up. No network.
// tests/fixtures/season_screens_before_carried.json holds the same screens drawn by main BEFORE carried charges existed
// (97e11451a), for seasons with nothing carried in: those must not change by a character. If one of these screens is changed
// on purpose, redraw it with WRITE_SCREENS=1.
import fs from "node:fs";
import { NAMES, quiet } from "./fixtures/worker_harness.mjs";
import { league } from "./fixtures/carried_league.mjs";
import { frontOffice, ledgerTab, phoneCapAdj } from "./fixtures/carried_screens.mjs";
import { t, test, run } from "./fixtures/mini_test.mjs";
quiet();
for (const k of Object.keys(NAMES)) NAMES[k] = "Sample " + k;

const usd = (s) => Number(String(s).replace(/[$,]/g, ""));
const text = (h) => String(h).replace(/<[^>]*>/g, "\n").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const TRADE = { franchise_id: "0005", amount: "4000", description: "UPS traded salary settlement (trade_20270301): net +4K" };

// ── what each screen says ──
const label = (h, y = "2027") => (new RegExp(`<option value="${y}"[^>]*>${y} · ([^<]*)<`).exec(h) || [])[1];
const tabLine = (h) => text((/<p class="fo-saladj-split"[^>]*>(.*?)<\/p>/.exec(h) || [])[1] || "");
const tabLeft = (h) => text((/<p class="fo-saladj-left"[^>]*>(.*?)<\/p>/.exec(h) || [])[1] || "");
const tabNote = (h) => text((/<p class="fo-row-hint">💡 (.*?)<\/p>/.exec(h) || [])[1] || "");
const headTotal = (h) => (/2027 total ([^ <]+)/.exec(text(h)) || [])[1];
const popupRows = (h) => Object.fromEntries([...h.slice(h.indexOf("Where the total stands")).matchAll(/<div class="fo-adj-row[^"]*"><span>([^<]*)<\/span><span class="num">([^<]*)</g)].map((m) => [text(m[1]), m[2]]));
const foot = (h) => text(h.slice(h.indexOf('<div class="fo-adj-foot">'))).trim();
const chips = (h) => [...h.matchAll(/<span class="chip">([^<]*)</g)].map((m) => m[1]).filter((x) => /MFL|checked/.test(x));
const sentences = (s) => s.split(/(?<=[.])\s+/).filter(Boolean).length;

const all = async (L) => ({ tab: await ledgerTab(L), popup: (await frontOffice(L)).popup, phone: await phoneCapAdj(L) });
const on27 = (o = {}) => { const L = league({ season: "2027", dates: "2027", ...o }); L.adj[2027].push({ ...TRADE }); return L; };
const send = async (L) => { await L.postCuts("2027"); await L.postFines("2027"); };

// Each state: what every screen must say. Carried: two cuts ($5,000 and $3,000) and a $3,000 fine. On MFL already: a $4,000 trade.
const STATES = [
  { name: "on hold", o: { unset: true }, go: async () => {}, label: "some not on MFL yet", on: 4000, not: 11000, why: "On hold", note: /^On hold means owed, but not charged on MFL until the commissioner releases it\./ },
  { name: "released", o: {}, go: async () => {}, label: "some not on MFL yet", on: 4000, not: 11000, why: "Released", note: /^Released means approved, and waiting to be sent to MFL\./ },
  { name: "sent, answer unknown", o: {}, go: async (L) => { L.answer = "never arrived"; await L.postCuts("2027"); L.answer = "never arrived"; await L.postFines("2027"); }, label: "some being checked", on: 4000, not: 0, checking: 11000, checkWhy: "Sent, answer unknown", note: /^A person has to check charges marked ⚠; they are never re-sent automatically\./ },
  { name: "posted, but not on MFL's list", o: {}, go: async (L) => { await send(L); L.adj[2027] = [{ ...TRADE }]; }, label: "some being checked", on: 4000, not: 0, checking: 11000, checkWhy: "Sent, not on MFL's list", note: /^A person has to check/ },
  { name: "reconciled", o: {}, go: send, label: "posted on MFL", on: 15000, not: 0, note: /^Everything here is on MFL and counts against the 2027 cap now\./ },
];
for (const S of STATES) test(`${S.name}: the label, the split and the notes are true on all three screens`, async () => {
  const L = on27(S.o); await S.go(L);
  const { tab, popup, phone } = await all(L), total = S.on + S.not + (S.checking || 0), m = (n) => "$" + n.toLocaleString("en-US");
  t.equal(total, 15000);
  const not = `Not on MFL yet${S.why ? ` (${S.why})` : ""}`, chk = `Being checked (${S.checkWhy})`;
  // Front Office → Salary Adjustments
  t.equal(label(tab), S.label);
  t.equal(tabLine(tab), [`On MFL ${m(S.on)}`, `Not on MFL yet ${m(S.not)}${S.why ? ` (${S.why})` : ""}`, S.checking && `Being checked ${m(S.checking)} (${S.checkWhy})`, `Total ${m(total)}`].filter(Boolean).join(" · "));
  t.equal(headTotal(tab), "+" + m(total)); t.equal(tabLeft(tab), "");
  t.match(tabNote(tab), S.note); t.ok(sentences(tabNote(tab)) <= 3, tabNote(tab));
  if (S.not || S.checking) t.doesNotMatch(text(tab), /posted on MFL|counts against the 2027 cap now/i, "nothing says it is all posted");
  // Cap Adjustments popup
  t.deepEqual(popupRows(popup), { "On MFL": m(S.on), [not]: m(S.not), ...(S.checking ? { [chk]: m(S.checking) } : {}), "Total — 2027 cap": m(total) });
  t.match(popup, S.not || S.checking ? /<div class="fo-adj-year">2027 cap<\/div>/ : /<div class="fo-adj-year">2027 cap — in MFL now<\/div>/);
  if (S.not || S.checking) { t.match(foot(popup), /^Rows that say where they stand \(like On hold\) come from UPS’s own records; the rest come from MFL’s list\. Drop penalties round/); t.doesNotMatch(popup, /salaryAdjustments feed/); }
  else t.match(foot(popup), /^Drop \/ Trade \/ Other from MFL’s salaryAdjustments feed\. Drop penalties round/);
  // Phone
  t.deepEqual(chips(phone), [`On MFL ${m(S.on)}`, `Not on MFL yet ${m(S.not)}${S.why ? ` (${S.why})` : ""}`, ...(S.checking ? [`Being checked ${m(S.checking)} (${S.checkWhy})`] : [])]);
  t.match(phone, new RegExp(`Net \\${m(total)}<`));
});

test("owed: before the switch nothing is called on MFL, on the booked list or on 2027's own", async () => {
  const L = league({ unset: true });
  const tab = await ledgerTab(L, { at: "2026", year: "2027" });
  t.equal(label(tab), "booked for next season"); t.equal(label(tab, "2026"), "posted on MFL");
  t.equal(tabLine(tab), "Not on MFL yet $11,000 (Owed) · Total $11,000"); t.ok(sentences(tabNote(tab)) <= 3);
  t.match(tabNote(tab), /^Booked for 2027 — owed now, charged on MFL after the 2027 rollover, once the commissioner releases it\./);
  t.deepEqual(chips(await phoneCapAdj(L, "", { cur: "2026", year: "2027" })), ["Not on MFL yet $11,000 (Owed)"]);
  const popup = (await frontOffice(L, { year: "2026" })).popup;
  t.match(popup, /2027 cap — ledger only, not in MFL until the rollover/); t.doesNotMatch(popup, /Where the total stands/);
  // Someone opens 2027 while 2026 is still the active season.
  L.adj[2027].push({ ...TRADE });
  const early = await all(L);
  t.equal(label(early.tab), "some not on MFL yet"); t.equal(tabLine(early.tab), "On MFL $4,000 · Not on MFL yet $11,000 (Owed) · Total $15,000");
  t.match(tabNote(early.tab), /^Owed means 2027 isn't the active season on MFL yet\./);
  t.equal(popupRows(early.popup)["Not on MFL yet (Owed)"], "$11,000"); t.deepEqual(chips(early.phone), ["On MFL $4,000", "Not on MFL yet $11,000 (Owed)"]);
});

test("needs a check: unknown answers, a double charge and a possible by-hand copy are each named, and none is called on MFL or simply not on it", async () => {
  const L = on27({}); L.cut("107", "0004", "2026-11-12T17:00:00Z", 6000, 2027);
  L.adj[2027].push({ franchise_id: "0002", amount: "3000", description: "Entered by hand" });
  L.answer = "never arrived"; await L.postCuts("2027"); await L.postFines("2027");
  L.adj[2027].push({ ...L.adj[2027].find((r) => r.franchise_id === "0012") });
  const { tab, popup, phone } = await all(L);                                   // on MFL: 4,000 trade + 3,000 by hand + 3,000 fine twice
  t.equal(label(tab), "some being checked");
  t.equal(tabLine(tab), "On MFL $13,000 · Not on MFL yet $0 · Being checked $11,000 (Sent, answer unknown) · Total $24,000");
  const left = "Not in the total: 1 charge ($3,000, may already be on MFL, needs a check)";
  t.equal(tabLeft(tab), "⚠ " + left); t.match(tab, /⚠ On MFL more than once/);
  t.deepEqual(popupRows(popup), { "On MFL": "$13,000", "Not on MFL yet": "$0", "Being checked (Sent, answer unknown)": "$11,000", "Total — 2027 cap": "$24,000" }); t.ok(text(popup).includes(left));
  t.deepEqual(chips(phone), ["On MFL $13,000", "Not on MFL yet $0", "Being checked $11,000 (Sent, answer unknown)"]); t.ok(phone.includes(left));
  t.equal((phone.match(/· being checked</g) || []).length, 2);
  // One team at a time: each says only what is its own.
  t.equal(tabLeft(await ledgerTab(L, { team: "0001" })), ""); t.equal(tabLeft(await ledgerTab(L, { team: "0002" })), "⚠ " + left);
  t.equal(tabLeft(await ledgerTab(L, { type: "misc" })), "", "it is a cut");
  t.ok(!(await phoneCapAdj(L, "0001")).includes("Not in the total")); t.ok((await phoneCapAdj(L, "0002")).includes(left));
  t.ok(!text((await frontOffice(L, { team: "0001" })).popup).includes("Not in the total"));
});

test("two states at once, a by-hand lineup charge and rounding: the parts are named and still add up to the total", async () => {
  const L = on27({ fines: "0" }); L.cut("140", "0002", "2026-11-02T16:00:00Z", 750, 2027);
  L.ruling("0004", 9, 2, { rung: 2, cap_k: 5, cap_season: 2027, cap_description: "UPS lineup violation 2026 W9 #2" });
  const { tab, popup, phone } = await all(L), why = " (Released $8,750, On hold $3,000, To post by hand $5,000)";
  const same = (s) => s.replace(/\((.*)\)/, (_, x) => "(" + x.split(/, (?=[A-Z])/).sort().join(", ") + ")");
  t.equal(same(tabLine(tab)), same(`On MFL $4,000 · Not on MFL yet $16,750${why} · Total $20,750`));
  const p = popupRows(popup), k = Object.keys(p);
  t.deepEqual(k.map(same), ["On MFL", same("Not on MFL yet" + why), "Rounding", "Total — 2027 cap"]);
  t.equal(usd(p[k[0]]) + usd(p[k[1]]) + usd(p.Rounding), usd(p["Total — 2027 cap"])); t.equal(p.Rounding, "$250");
  t.equal(same(chips(phone)[1]), same("Not on MFL yet $16,750" + why)); t.ok(sentences(tabNote(tab)) <= 3, tabNote(tab));
});

test("MFL's list can't be read: no screen gives an 'On MFL' figure or a total as if it had been", async () => {
  const L = on27({ unset: true }); L.down = true;
  const tab = await ledgerTab(L);
  t.equal(label(tab), "MFL's list couldn't be read"); t.equal(tabLine(tab), "On MFL: couldn't be read · Not sent to MFL yet $11,000 (On hold) · Total not known"); t.equal(headTotal(tab), "not");
  L.down = false;
  const p = popupRows((await frontOffice(L, { listDown: true })).popup);
  t.deepEqual(Object.keys(p).slice(0, 2), ["From MFL, not rechecked", "Not sent to MFL yet (On hold)"]);
  // Sent and accepted, and then the list goes down: being checked, not on MFL and not unsent.
  const D = on27({}); await send(D); D.down = true;
  t.match(tabLine(await ledgerTab(D)), /^On MFL: couldn't be read · Not sent to MFL yet \$0 · Being checked \$11,000 \(Sent to MFL\) · Total not known$/);
});

test("a charge that can't be read or counted is said beside the total", async () => {
  const L = on27({ unset: true }); L.cut("150", "0001", "2026-11-02T16:00:00Z", null, 2027, { basis: "no_pre_drop_contract" }); L.cut("151", "0001", "2026-11-03T16:00:00Z", 6000, null);
  L.ruling("0004", 9, 4, { rung: 4, cap_k: 10, cap_season: 2027, membership: "retention" });
  const { tab, popup, phone } = await all(L);
  for (const s of [tabLeft(tab), text(popup), phone]) for (const part of ["1 charge (amount not known yet)", "1 charge ($6,000, cap year not known yet)", "1 charge ($10,000, depends on a league vote)"]) t.ok(s.includes(part), part);
  L.env.UPS_MFL_DB.opts.beforeRun = (sql) => { if (/ups_lineup_rulings/.test(sql)) throw new Error("D1_ERROR: timeout"); };
  t.match(tabNote(await ledgerTab(L)), /^Some charges couldn't be read, so this total may be short\./);
});

test("the pages print the worker's word on each row; they don't work it out", async () => {
  const L = on27({ unset: true });
  const h = await ledgerTab(L, { edit: (j) => { for (const r of j.years[0].rows) if (r.split) { r.split = "checking"; r.split_label = "Worker says"; } } });
  t.equal(tabLine(h), "On MFL $4,000 · Not on MFL yet $0 · Being checked $11,000 (Worker says) · Total $15,000");
});

// ── seasons with nothing carried in: exactly as before ──
const FILE = new URL("./fixtures/season_screens_before_carried.json", import.meta.url);
const OWN = (y) => [
  { id: "1", timestamp: "1787000000", franchise_id: "0001", amount: "4000", description: `UPS drop penalty P101 4000 id:101_1781107200` },
  { id: "2", timestamp: "1787000000", franchise_id: "0001", amount: "-450", description: `UPS drop penalty rounding Team -450 id:ups_drop_rounding_0001_${y}` },
  { id: "3", timestamp: "1787000000", franchise_id: "0005", amount: "-7000", description: "UPS traded salary settlement (trade_20260823): net -7K" },
  { id: "4", timestamp: "1787000000", franchise_id: "0012", amount: "3000", description: `UPS RULE 2 missed nomination ${y}-07-28 offense 1 id:ups_rule2_${y}.74598.0012.${y}-07-28.${y}` },
];
async function plainScreens() {
  const out = {};
  for (const [name, y, o] of [["2026, nothing booked for 2027", "2026", { rows: false }], ["2026, with 2027 money booked", "2026", {}], ["2027, nothing carried in", "2027", { rows: false }]]) {
    for (const down of [false, true]) {
      const L = league({ season: y, dates: y, unset: true, ...o }); L.adj[y].push(...OWN(y)); L.down = down;
      const k = name + (down ? ", MFL's list unreadable" : ""), fo = await frontOffice(L, { year: y });
      out[k] = { tab: await ledgerTab(L, { at: y, year: y }), tab_team: await ledgerTab(L, { at: y, year: y, team: "0001" }), popup: fo.popup, totals: fo.totals, plan: fo.plan("0001"), phone: await phoneCapAdj(L, "", { cur: y }), phone_team: await phoneCapAdj(L, "0005", { cur: y }) };
      if (o.rows === false) Object.assign(out[k], { next_tab: await ledgerTab(L, { at: y, year: String(Number(y) + 1) }), next_phone: await phoneCapAdj(L, "", { cur: y, year: String(Number(y) + 1) }) });
    }
  }
  return out;
}
const now = await plainScreens();
if (process.env.WRITE_SCREENS) { fs.writeFileSync(FILE, JSON.stringify(now, null, 1) + "\n"); console.log("wrote " + FILE.pathname); }
const before = JSON.parse(fs.readFileSync(FILE, "utf8"));
test("a season with nothing carried in looks exactly as it did before: 2026 today, and 2027 if nothing is owed", () => {
  t.deepEqual(Object.keys(now), Object.keys(before));
  for (const k of Object.keys(before)) for (const s of Object.keys(before[k])) t.deepEqual(now[k][s], before[k][s], `${k}: ${s}`);
  t.match(before["2026, nothing booked for 2027"].tab, /2026 · posted on MFL/); t.match(before["2026, nothing booked for 2027"].popup, /salaryAdjustments feed/);
});

await run("carried_money_split");
