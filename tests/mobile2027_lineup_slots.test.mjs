// UPS 2027 Beta: lineup slots placed the way the phone app places them (Keith 2026-11-13). Each position's fixed slots show its EARLIEST
// kickoffs and the flex slots (OFX1, OFX2, SFX, DFX) the LATEST, however the lineup was submitted on MFL. The Beta calls the phone app's own
// module (site/shared/lineup_flex.js arrange), never a copy of its logic; it only relabels which slot shows which starter.
//   node tests/mobile2027_lineup_slots.test.mjs
// Offline. The real roster.js runs in a page-like sandbox with the reviewed fixture copy of lineup_flex.js (tests/fixtures/mobile2027/shared/,
// a byte copy of site/shared/lineup_flex.js; this suite never reads site/). The copy is checked against the Beta's own pin in
// apps/mobile2027/shared.lock.json, so these are the exact bytes the Beta build ships.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(HERE, "..", "apps", "mobile2027");
const SRC = path.join(APP, "src");
const FIX = path.join(HERE, "fixtures", "mobile2027", "shared");
const FLEX_SRC = fs.readFileSync(path.join(FIX, "lineup_flex.js"), "utf8");

// A page-like sandbox: the shared module (unless `noFlex`), then the Beta's format.js, roster.js and planner.js, as index.html loads them.
function page(opts = {}) {
  const c = vm.createContext({}); c.window = c; c.self = c;
  if (!opts.noFlex) vm.runInContext(FLEX_SRC, c, { filename: "shared/lineup_flex.js" });
  for (const f of ["lib/format.js", "lib/roster.js", "lib/planner.js"]) vm.runInContext(fs.readFileSync(path.join(SRC, f), "utf8"), c, { filename: f });
  return { R: c.UPS2027.roster, PL: c.UPS2027.planner, FX: c.UPS_LINEUP_FLEX, c };
}
// the phone app's slot list, for the parity check (reviewed byte copy of site/m/front_office_lineup.js)
function classicSlots() {
  const c = vm.createContext({}); c.window = c;
  vm.runInContext(FLEX_SRC, c);
  vm.runInContext(fs.readFileSync(path.join(FIX, "front_office_lineup.js"), "utf8"), c);
  return { FX: c.UPS_LINEUP_FLEX, SLOTS: c.UPS_FRONT_OFFICE_LINEUP.LINEUP_SLOTS };
}
const plain = (x) => JSON.parse(JSON.stringify(x));

// Week 13 kickoffs (Unix seconds): Thursday night, Sunday 1 PM, Sunday 4:25 PM, Sunday night, Monday night.
const THU = 1796000000, SUN1 = 1796250000, SUN4 = 1796262000, SNF = 1796278000, MNF = 1796364000;
const CLUB_KO = { DAL: THU, KCC: THU, BUF: SUN1, MIA: SUN1, NYJ: SUN1, PIT: SUN1, CIN: SUN1, BAL: SUN1, DEN: SUN4, LVR: SUN4, SFO: SNF, SEA: SNF, CHI: MNF, GBP: MNF };
const P = (id, pos, nflTeam) => ({ id, pos, nflTeam, name: id, status: "active", franchiseId: "0001" });
const koOf = (p) => CLUB_KO[p.nflTeam] || 0;
// The Beta's assignment as { slotId: playerId }, plus the extra ids
function ids(r) { const o = {}; r.slots.forEach((x) => { if (x.player) o[x.slot.id] = x.player.id; }); return plain({ slots: o, extra: r.extra.map((p) => p.id) }); }

// A standard full lineup (18 starters). Offense: WRs submitted THU first, then SNF, then 1 PM; defense: the SNF DB submitted first.
function fullLineup(over = {}) {
  return [
    P("q1", "QB", "BUF"),
    P("wThu", "WR", "DAL"), P("wSnf", "WR", "SFO"), P("wSun", "WR", "MIA"),
    P("r1", "RB", "NYJ"), P("r2", "RB", "PIT"), P("t1", "TE", "CIN"), P("r3", "RB", "BAL"), P("t2", "TE", "BUF"),
    P("k1", "PK", "SFO"), P("p1", "PN", "DAL"),
    P("bSnf", "DB", "SEA"), P("d1", "DL", "BUF"), P("d2", "DL", "MIA"), P("l1", "LB", "NYJ"), P("l2", "LB", "PIT"), P("b1", "DB", "CIN"), P("b2", "DB", "BAL"),
  ].map((p) => over[p.id] ? Object.assign(p, over[p.id]) : p);
}

test("the Beta ships the phone app's module: the fixture copy is the pinned lineup_flex.js, on the SHARED list and loaded by the page before roster.js", async () => {
  const lock = JSON.parse(fs.readFileSync(path.join(APP, "shared.lock.json"), "utf8"));
  t.equal(createHash("sha256").update(fs.readFileSync(path.join(FIX, "lineup_flex.js"))).digest("hex"), lock.files["lineup_flex.js"], "the tested bytes are the Beta's pin");
  const B = await import(new URL("file://" + path.join(APP, "scripts", "build.mjs")).href);
  t.ok(B.SHARED.includes("lineup_flex.js"), "lineup_flex.js is a shared module taken byte for byte");
  const scripts = [...fs.readFileSync(path.join(SRC, "index.html"), "utf8").matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  t.ok(scripts.includes("shared/lineup_flex.js") && scripts.indexOf("shared/lineup_flex.js") < scripts.indexOf("lib/roster.js"), "loaded before roster.js");
  const roster = fs.readFileSync(path.join(SRC, "lib/roster.js"), "utf8");
  t.match(roster, /G\.UPS_LINEUP_FLEX/, "roster.js calls the shared module");
  t.doesNotMatch(roster, /function arrangeSide|latest game first/i, "and does not carry its own copy of the arranging rule");
});

test("a Sunday-night WR is a flex, the Thursday WR keeps WR1, whatever order MFL lists them in", () => {
  const { R } = page();
  const ps = fullLineup();
  const before = ids(R.assignSlots(ps)), after = ids(R.assignSlots(ps, koOf));
  t.equal(before.slots.WR1, "wThu"); t.equal(before.slots.WR2, "wSnf", "today: the Sunday-night WR sits in WR2 because MFL listed him second");
  t.equal(after.slots.WR1, "wThu", "Thursday WR: the earliest WR, a fixed slot");
  t.equal(after.slots.WR2, "wSun", "the 1 PM WR takes the other fixed WR slot");
  t.ok(["OFX1", "OFX2", "SFX"].some((s) => after.slots[s] === "wSnf"), "the Sunday-night WR is in a flex slot");
  t.equal(after.slots.SFX, "wSnf", "the latest offensive game is in the last flex slot (SFX)");
  t.deepEqual(Object.values(after.slots).sort(), Object.values(before.slots).sort(), "the same 18 starters: only the labels change");
  t.deepEqual(after.extra, []);
  // with a later RB, the Sunday-night WR moves to an OFX and the Monday-night RB takes SFX
  const ps2 = fullLineup({ r3: { nflTeam: "CHI" } });
  const a2 = ids(R.assignSlots(ps2, koOf));
  t.equal(a2.slots.SFX, "r3", "Monday-night RB: the latest game, SFX");
  t.ok(a2.slots.OFX1 === "wSnf" || a2.slots.OFX2 === "wSnf", "Sunday-night WR: an offensive flex (OFX)");
  t.equal(a2.slots.WR1, "wThu"); t.equal(a2.slots.WR2, "wSun");
});

test("SuperFlex: a second QB is there only as the LATER of the two QBs; a lone QB stays QB1 even when he plays last", () => {
  const { R } = page();
  // two QBs, the Monday-night one listed first by MFL
  const two = fullLineup({ t2: { id: "q2", pos: "QB", nflTeam: "BUF" }, q1: { nflTeam: "GBP" } });
  const b = ids(R.assignSlots(two)), a = ids(R.assignSlots(two, koOf));
  t.equal(b.slots.QB1, "q1", "today: MFL's first QB fills QB1");
  t.equal(a.slots.QB1, "q2", "the 1 PM QB is QB1");
  t.equal(a.slots.SFX, "q1", "the Monday-night QB is the SuperFlex");
  // two QBs, the earlier listed first: still the later one in SFX
  const two2 = fullLineup({ t2: { id: "q2", pos: "QB", nflTeam: "SFO" } });
  const a3 = ids(R.assignSlots(two2, koOf));
  t.equal(a3.slots.QB1, "q1"); t.equal(a3.slots.SFX, "q2", "the Sunday-night QB is the SuperFlex");
  // one QB playing Monday night: he is the only QB, so he stays QB1; SFX is the latest of the others
  const one = fullLineup({ q1: { nflTeam: "CHI" } });
  const a4 = ids(R.assignSlots(one, koOf));
  t.equal(a4.slots.QB1, "q1", "a lone QB stays in QB1 even with the latest game");
  t.equal(a4.slots.SFX, "wSnf", "SFX: the latest non-QB game");
});

test("defense: the latest defensive game is the DFX (Defensive flex); K and P stay put", () => {
  const { R } = page();
  const ps = fullLineup();
  const b = ids(R.assignSlots(ps)), a = ids(R.assignSlots(ps, koOf));
  t.equal(b.slots.DB1, "bSnf", "today: the Sunday-night DB is DB1 because MFL listed him first");
  t.equal(a.slots.DFX, "bSnf", "the Sunday-night DB is the DFX");
  t.deepEqual([a.slots.DB1, a.slots.DB2].sort(), ["b1", "b2"], "the 1 PM DBs fill DB1 and DB2");
  t.equal(a.slots.K, "k1"); t.equal(a.slots.P, "p1", "K and P are one-position slots: unchanged");
  // a Monday-night DB takes DFX instead; the Sunday-night DB then holds a fixed DB slot
  const a2 = ids(R.assignSlots(fullLineup({ b1: { nflTeam: "GBP" } }), koOf));
  t.equal(a2.slots.DFX, "b1", "Monday-night DB: DFX");
  t.deepEqual([a2.slots.DB1, a2.slots.DB2].sort(), ["b2", "bSnf"].sort(), "the other two DBs are in fixed slots");
  // a Monday-night LB with only two LBs starting stays in an LB slot (MFL needs two LBs): DFX is the latest of a position with a spare
  const a3 = ids(R.assignSlots(fullLineup({ l2: { nflTeam: "GBP" } }), koOf));
  t.ok(a3.slots.LB1 === "l2" || a3.slots.LB2 === "l2", "the Monday-night LB keeps an LB slot"); t.equal(a3.slots.DFX, "bSnf");
});

test("a player whose game has kicked off keeps his fixed slot: an earlier kickoff is never a flex while a later one of his position is fixed", () => {
  const { R } = page();
  // MFL lists the Thursday WR LAST, so today's fill puts him in a flex slot; his game is over by Sunday
  const ps = fullLineup();
  const order = ["q1", "wSun", "wSnf", "r1", "r2", "t1", "r3", "t2", "wThu", "k1", "p1", "bSnf", "d1", "d2", "l1", "l2", "b1", "b2"];
  const listed = order.map((id) => ps.find((p) => p.id === id));
  const b = ids(R.assignSlots(listed)), a = ids(R.assignSlots(listed, koOf));
  t.ok(["OFX1", "OFX2", "SFX"].some((s) => b.slots[s] === "wThu"), "today: the Thursday WR (already played) shows in a flex slot");
  t.equal(a.slots.WR1, "wThu", "now: the Thursday WR, whose game has started, holds WR1");
  t.ok(!["OFX1", "OFX2", "SFX"].some((s) => a.slots[s] === "wThu"));
  // the same placement on every call (idempotent): placing the arranged lineup again gives the same answer
  const again = ids(R.assignSlots(R.SLOTS.map((s) => a.slots[s.id]).filter(Boolean).map((id) => ps.find((p) => p.id === id)), koOf));
  t.deepEqual(again.slots, a.slots, "arranging an arranged lineup changes nothing");
});

test("missing kickoffs: no player dropped, every slot holds a player it accepts, `extra` kept", () => {
  const { R } = page();
  const ps = fullLineup();
  const none = ids(R.assignSlots(ps, () => 0)), base = ids(R.assignSlots(ps));
  t.deepEqual(Object.values(none.slots).sort(), Object.values(base.slots).sort(), "all kickoffs unknown: the same starters placed");
  t.equal(Object.keys(none.slots).length, 18);
  const acc = (r) => r.slots.every((x) => !x.player || x.slot.acc.includes(x.player.pos));
  t.ok(acc(R.assignSlots(ps, () => 0)), "every slot accepts its player");
  t.ok(acc(R.assignSlots(ps, () => NaN)) && acc(R.assignSlots(ps, () => null)) && acc(R.assignSlots(ps, () => -5)), "NaN / null / negative are unknown, not an error");
  // only some known: an unknown kickoff counts as 0 (the phone app's rule), so that player sorts earliest and takes a fixed slot
  const some = ids(R.assignSlots(ps, (p) => (p.id === "wSnf" ? SNF : 0)));
  t.equal(some.slots.SFX, "wSnf", "the one known (late) game is still the last flex");
  // a lineup with too many QBs: the third is `extra`, exactly as before
  const qbs = [P("qa", "QB", "SFO"), P("qb", "QB", "BUF"), P("qc", "QB", "CHI"), P("ra", "RB", "BUF")];
  const xb = ids(R.assignSlots(qbs)), xa = ids(R.assignSlots(qbs, koOf));
  t.deepEqual(xa.extra, xb.extra, "the same starter is left over (`extra`)"); t.deepEqual(xa.extra, ["qc"]);
  t.deepEqual(Object.values(xa.slots).sort(), Object.values(xb.slots).sort(), "the same starters placed");
  t.equal(xa.slots.QB1, "qb"); t.equal(xa.slots.SFX, "qa", "of the placed QBs the later one is the SuperFlex");
  // a starter of an unknown position fits no slot: still `extra`, the rest still arranged
  const odd = fullLineup().concat([P("x1", "?", "BUF")]);
  const xo = ids(R.assignSlots(odd, koOf));
  t.deepEqual(xo.extra, ["x1"]); t.equal(xo.slots.SFX, "wSnf");
  // a partial lineup (positions missing) is placed, nobody dropped
  const part = [P("wa", "WR", "SFO"), P("wb", "WR", "DAL"), P("wc", "WR", "BUF"), P("da", "DB", "SEA")];
  const pa = ids(R.assignSlots(part, koOf));
  t.equal(Object.keys(pa.slots).length, 4); t.deepEqual(pa.extra, []);
  t.equal(pa.slots.WR1, "wb"); t.equal(pa.slots.WR2, "wc"); t.equal(pa.slots.OFX1, "wa", "the Sunday-night WR is a flex"); t.equal(pa.slots.DB1, "da");
});

test("no shared module at runtime (or no kickoffs passed): today's placement, never a blank lineup", () => {
  const withFx = page(), noFx = page({ noFlex: true });
  t.equal(noFx.FX, undefined, "this sandbox has no UPS_LINEUP_FLEX");
  const ps = fullLineup();
  const plainFill = ids(withFx.R.assignSlots(ps));
  t.deepEqual(ids(noFx.R.assignSlots(ps, koOf)), plainFill, "without the module: MFL-order placement, all 18 shown");
  t.equal(Object.keys(plainFill.slots).length, 18);
  // a module that throws, or answers with something that is not a relabeling, is not trusted
  const thr = page(); thr.c.UPS_LINEUP_FLEX = { arrange() { throw new Error("boom"); } };
  t.deepEqual(ids(thr.R.assignSlots(ps, koOf)), plainFill, "a throwing module: today's placement");
  const bad = page(); bad.c.UPS_LINEUP_FLEX = { arrange(d) { const o = Object.assign({}, d); delete o.WR1; return o; } };
  t.deepEqual(ids(bad.R.assignSlots(ps, koOf)), plainFill, "a module that drops a starter: today's placement");
  const wrong = page(); wrong.c.UPS_LINEUP_FLEX = { arrange(d) { const o = Object.assign({}, d); const x = o.QB1; o.QB1 = o.DL1; o.DL1 = x; return o; } };
  t.deepEqual(ids(wrong.R.assignSlots(ps, koOf)), plainFill, "a module that puts a DL at QB: today's placement");
});

test("parity: the Beta's labeling equals lineup_flex.arrange over the phone app's own slot list, for the same starters (adapter check)", () => {
  const { R } = page();
  const { FX, SLOTS: CS } = classicSlots();
  // the Beta's slot ids -> the phone app's (same order, same positions)
  const MAP = { OFX1: "OF1", OFX2: "OF2", SFX: "SF1", K: "PK1", P: "PN1", DFX: "DF1" };
  const toC = (id) => MAP[id] || id;
  t.deepEqual(plain(R.SLOTS.map((s) => toC(s.id))), plain(CS.map((s) => s.id)), "the two slot lists line up one for one");
  R.SLOTS.forEach((s, i) => { t.deepEqual(plain(s.acc), plain(CS[i].accepts), s.id + " takes what " + CS[i].id + " takes"); t.equal(!!s.flex, !!CS[i].flex); });
  t.deepEqual(plain(R.FLEX_SLOTS.map((s) => s.side)), plain(CS.map((s) => s.side)), "the adapter's offense / defense sides equal the phone app's");
  // random lineups (seeded): every case, the Beta == arrange(classic draft built from today's fill, classic slots)
  let seed = 20261113; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const POS = ["QB", "RB", "WR", "TE", "PK", "PN", "DL", "LB", "DB"], CLUBS = Object.keys(CLUB_KO).concat(["FA", "XXX"]);
  let n = 0, moved = 0;
  for (let k = 0; k < 400; k++) {
    const size = 6 + Math.floor(rnd() * 16), ps = [];
    for (let i = 0; i < size; i++) ps.push(P("p" + k + "_" + i, POS[Math.floor(rnd() * POS.length)], CLUBS[Math.floor(rnd() * CLUBS.length)]));
    const base = R.assignSlots(ps), beta = ids(R.assignSlots(ps, koOf));
    const byId = {}; ps.forEach((p) => { byId[p.id] = { group: p.pos, team: p.nflTeam }; });
    const draft = {}; base.slots.forEach((x) => { if (x.player) draft[toC(x.slot.id)] = x.player.id; });
    const want = FX.arrange(draft, (pid) => byId[pid] || null, (r) => CLUB_KO[r.team] || 0, CS);
    const got = {}; Object.keys(beta.slots).forEach((s) => { got[toC(s)] = beta.slots[s]; });
    // the Beta keeps today's placement only when arrange's answer is not a valid relabeling (a slot given a position it does not take)
    const valid = Object.keys(want).every((s) => { const sl = CS.find((c) => c.id === s); return sl.accepts.includes(byId[want[s]].group); });
    if (valid) { t.deepEqual(got, plain(want), "case " + k); n++; if (JSON.stringify(got) !== JSON.stringify(Object.fromEntries(Object.entries(draft)))) moved++; }
    else t.deepEqual(beta.slots, ids(base).slots, "case " + k + ": arrange's answer is not a relabeling, so today's placement");
    t.deepEqual(beta.extra, ids(base).extra, "case " + k + ": the same `extra`");
    // within a position, a flex player's game is never earlier than a fixed player's of the same position
    if (valid) R.SLOTS.filter((s) => s.flex).forEach((f) => {
      const fp = beta.slots[f.id] && ps.find((p) => p.id === beta.slots[f.id]); if (!fp) return;
      R.SLOTS.filter((s) => !s.flex && s.acc[0] === fp.pos).forEach((x) => { const xp = beta.slots[x.id] && ps.find((p) => p.id === beta.slots[x.id]); if (xp) t.ok(koOf(xp) <= koOf(fp), "case " + k + ": " + x.id + " plays no later than " + f.id); });
    });
  }
  t.ok(n >= 300, "most random cases compared (" + n + ")"); t.ok(moved > 50, "and many of them were relabeled (" + moved + ")");
});

test("the Lineup view's current week and the planner's base use this week's kickoffs from the matchups read", () => {
  const { R, PL } = page();
  const ps = fullLineup();
  const games = {}; Object.keys(CLUB_KO).forEach((c) => { games[c] = { opp: "XXX", isHome: true, kickoff: CLUB_KO[c], status: "scheduled" }; });
  const byId = {}; ps.forEach((p) => { byId[p.id] = p; });
  const team = { id: "0001", players: ps, lineup: { state: "ok", ids: ps.map((p) => p.id) }, counts: { active: ps.length } };
  const S = { model: { week: 13, byId, teams: [team] }, wk: 13, view: "lineup", intel: { mu: { 13: { state: "ok", data: { games } } } } };
  const L = R.lineupFor(S, team, 13), slot = (id) => L.slots.find((x) => x.slot.id === id).player.id;
  t.equal(slot("WR1"), "wThu"); t.equal(slot("SFX"), "wSnf"); t.equal(slot("DFX"), "bSnf", "the current week's lineup: flex on the latest kickoffs");
  t.equal(L.filled, 18); t.deepEqual(plain(L.extra), []);
  const bd = PL.baseDraft(S, team);
  t.ok(bd.ok); t.equal(bd.draft.SFX, "wSnf", "the planner starts from the same placement");
  // the games read not loaded yet: every kickoff unknown, still a full valid lineup
  const S2 = Object.assign({}, S, { intel: { mu: { 13: { state: "loading" } } } });
  const L2 = R.lineupFor(S2, team, 13);
  t.equal(L2.filled, 18); t.ok(L2.slots.every((x) => x.slot.acc.includes(x.player.pos)));
  t.equal(R.kickoffFn(S2, 13)(ps[0]), 0, "kickoff unknown = 0");
  t.equal(R.kickoffFn(S, 13)(ps[0]), SUN1);
});

await run("mobile2027 lineup slots");
