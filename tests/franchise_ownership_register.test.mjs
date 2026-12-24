// Historical owner attribution (UPS data governance rule, Keith 2026-12-24).
//
// The register is checked against evidence that does not come from it, from D1 or from any repo owner file:
// MFL's own bracket results, MFL's win-loss records beside the commissioner's hand-kept owner records, and a
// typed list of champions. The published surfaces are then checked against the register.
//   node scripts/safe_tests/run.mjs --only franchise_ownership_register
import fs from "node:fs";
import { t, test, run } from "./fixtures/mini_test.mjs";

const read = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8"));
const REG = read("data/history/franchise_ownership_register.json");
const EV = read("tests/fixtures/ownership_independent_evidence.json");
const alias = (n) => REG.owner_aliases[n] || n;
const rows = new Map(REG.rows.map((r) => [`${r.season}/${r.franchise_id}`, r]));
const owner = (y, f) => { const r = rows.get(`${y}/${f}`); if (!r) throw new Error(`no owner for ${y}/${f}`); return r.owner; };
const finals = new Map(REG.finals.map((f) => [f.season, f]));

// Typed by hand from the evidence, never generated from the register.
const CHAMPIONS = {
  2010: "Tom Roussin", 2011: "Shawn Blake", 2012: "Kris Lake", 2013: "Derrick Whitman", 2014: "Ryan Bousquet",
  2015: "Shawn Blake", 2016: "Bear Dunn", 2017: "Steve Bousquet", 2018: "Steve Bousquet", 2019: "Josh Martel",
  2020: "Josh Martel", 2021: "Ryan Bousquet", 2022: "Matt Gerardi", 2023: "Shawn Blake", 2024: "Eric Martel", 2025: "Brian Cutting",
};
const problems = (champs) => Object.entries(CHAMPIONS).filter(([y, o]) => champs(Number(y)) !== o).map(([y]) => Number(y));

test("Tom Roussin is the 2010 champion and Keith Creelman is not", () => {
  const f = finals.get(2010);
  t.equal(f.champion, "Tom Roussin");
  t.equal(f.champion_team, "R-11");
  t.notEqual(f.champion, "Keith Creelman");
  t.equal(owner(2010, "0008"), "Tom Roussin", "0008 was Roussin's franchise in 2010");
  t.equal(owner(2010, "0007"), "Keith Creelman", "Keith had 0007 in 2010");
  t.equal(owner(2011, "0008"), "Keith Creelman", "Keith has had 0008 since 2011");
  t.equal(REG.finals.filter((x) => x.champion === "Keith Creelman").length, 0, "Keith has no title");
});

test("every champion, 2010-2025, matches the typed list", () => {
  t.deepEqual(problems((y) => finals.get(y)?.champion), []);
  t.equal(REG.finals.length, 16);
});

test("the check itself fails when today's owner is used for a past season", () => {
  const today = (f) => owner(2026, f);
  const wrong = problems((y) => today(finals.get(y).champion_franchise_id));
  t.deepEqual(wrong, [2010, 2012, 2017, 2018], "the seasons where today's owner did not win the title");
});

test("title games agree with MFL's own brackets", () => {
  for (const e of EV.finals) {
    const f = finals.get(e.season);
    t.equal(f.champion_franchise_id, e.champion_franchise_id, `${e.season} champion id`);
    t.equal(f.runner_up_franchise_id, e.runner_up_franchise_id, `${e.season} runner-up id`);
    t.ok(e.score[0] > e.score[1]);
  }
});

test("owners match the hand-kept season records, 2010-2015", () => {
  const hand = new Map(EV.hand.map((h) => [`${h.season}/${alias(h.owner)}`, h.w_l]));
  let exact = 0;
  for (const r of EV.records) {
    const w = hand.get(`${r.season}/${owner(r.season, r.franchise_id)}`);
    t.ok(w, `${r.season}/${r.franchise_id} has a hand record`);
    const off = Math.abs(w[0] - r.mfl_w_l[0]) + Math.abs(w[1] - r.mfl_w_l[1]);
    // 2011 and 2012 differ by single games between the two records; every other season must be exact.
    t.ok(r.season === 2011 || r.season === 2012 ? off <= 2 : off === 0, `${r.season}/${r.franchise_id} off by ${off}`);
    exact += off === 0;
  }
  t.equal(EV.records.length, 72, "six full seasons, 12 franchises each");
  t.ok(exact >= 63);
  // The 2016 sheet stops after two weeks, so it only proves who the 12 owners were.
  const names = (y) => new Set(EV.hand.filter((h) => h.season === y).map((h) => alias(h.owner)));
  t.deepEqual([...names(2016)].sort(), REG.rows.filter((r) => r.season === 2016).map((r) => r.owner).sort());
  t.ok(names(2016).has("Kris Lake") && !names(2016).has("Matt Gerardi"), "0003 was Kris Lake's in 2016");
});

test("register is complete: 12 franchises a season, one row each, no blank owner", () => {
  for (let y = 2010; y <= 2026; y++) {
    const r = REG.rows.filter((x) => x.season === y);
    t.equal(new Set(r.map((x) => x.franchise_id)).size, 12, String(y));
    t.equal(r.length, 12);
    t.ok(r.every((x) => x.owner && x.team_name));
  }
  t.throws(() => owner(2009, "0008"), /no owner/);
});

test("takeover seasons go to the owner who auctioned the roster (canon D.2)", () => {
  t.equal(owner(2017, "0002"), "Derrick Whitman");
  t.equal(owner(2022, "0002"), "AJ Balderelli");
  t.equal(owner(2022, "0005"), "Rico Balderelli");
  t.equal(owner(2024, "0006"), "Josh Lima");
});

test("published owner files agree with the register", () => {
  const bad = [];
  const cmp = (src, y, f, name) => { if (name && alias(name) !== owner(y, f)) bad.push(`${src} ${y}/${f}: ${name}, register ${owner(y, f)}`); };
  const h2h = read("site/standings/h2h_history.json").owners;
  for (const y in h2h) for (const f in h2h[y]) cmp("h2h_history", y, f, h2h[y][f]);
  const ap = read("site/standings/allplay_history.json").seasons;
  for (const y in ap) for (const f in ap[y].franchises) cmp("allplay_history", y, f, ap[y].franchises[f].owner);
  const val = read("pipelines/etl/inputs/valuation/franchise_history_2010_2025.json");
  for (const y in val.owners) for (const f in val.owners[y]) cmp("franchise_history", y, f, val.owners[y][f]);
  const panels = read("site/champions_panels.json");
  for (const w of panels.recent_winners) if (alias(w.franchise) !== finals.get(w.year).champion) bad.push(`champions_panels ${w.year}: ${w.franchise}`);
  for (const l of panels.title_leaders) {
    const won = REG.finals.filter((f) => f.champion === alias(l.franchise)).map((f) => f.season).join(", ");
    if (won !== l.years) bad.push(`title_leaders ${l.franchise}: ${l.years}, register ${won}`);
  }
  t.deepEqual(bad, []);
  for (const y in val.finishes) {
    const f = Object.keys(val.finishes[y]).find((k) => val.finishes[y][k] === 1);
    t.equal(f, finals.get(Number(y)).champion_franchise_id, `finish history ${y}`);
  }
});

test("Wire articles: a printed list of champions names the owner of each season", () => {
  const dir = new URL("../site/wire/articles/", import.meta.url);
  const names = [...new Set(REG.rows.map((r) => r.owner))];
  const check = (html) => {
    const out = [];
    for (const m of html.matchAll(/aria-label="UPS champions by year">([\s\S]*?)<p class="caption"/g)) {
      const cells = [...m[1].matchAll(/<b[^>]*>(20\d\d)<\/b><br><span[^>]*>([^<]+)<\/span>/g)];
      if (!cells.length) out.push("unreadable champion list");
      for (const [, y, o] of cells) if (alias(o) !== finals.get(Number(y))?.champion) out.push(`${y}: ${o}`);
    }
    const text = html.replace(/<(style|script)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    for (const n of names) for (const m of text.matchAll(new RegExp(`${n}[^.]{0,40}(?:won the|won it|champion)[^.]{0,30}\\b(20[12]\\d)\\b`, "g")))
      if (Number(m[1]) < 2026 && /UPS|title|champion/i.test(m[0]) && !/Hawk|division|semifinal/i.test(m[0]) && finals.get(Number(m[1]))?.champion !== n) out.push(m[0]);
    return out;
  };
  for (const y of fs.readdirSync(dir)) for (const f of fs.readdirSync(new URL(`${y}/`, dir)).filter((x) => x.endsWith(".html")))
    t.deepEqual(check(fs.readFileSync(new URL(`${y}/${f}`, dir), "utf8")), [], f);
  // The exact markup that carried the 2010 error must be caught.
  const cell = (y, o) => `<div aria-label="UPS champions by year"><div><b>${y}</b><br><span>${o}</span></div></div><p class="caption"`;
  t.equal(check(cell(2010, "Keith Creelman")).length, 1);
  t.equal(check(cell(2010, "Tom Roussin")).length, 0);
  t.equal(check("<p>Keith Creelman was the UPS champion in 2010.</p>").length, 1);
});

run("franchise_ownership_register");
