// Every published claim about who owned a team in a past season, checked against the ownership register
// (UPS data governance rule, Keith 2026-12-24; issue #1785). tests/franchise_ownership_register.test.mjs proves the
// register itself. This one proves two things about everything else: what is published is right, and nothing is missing.
//
// KNOWN lists the faults that exist today, exactly. A new fault fails, and so does fixing one without removing it here.
//   node scripts/safe_tests/run.mjs --only historical_ownership_coverage
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const text = (p) => fs.readFileSync(path.join(ROOT, p), "utf8"), read = (p) => JSON.parse(text(p));
const REG = read("data/history/franchise_ownership_register.json");
const alias = (n) => REG.owner_aliases[n] || n;
const ROW = new Map(REG.rows.map((r) => [`${r.season}/${r.franchise_id}`, r.owner]));
const NAMES = new Map([...REG.rows.map((r) => r.owner), ...Object.keys(REG.owner_aliases)].map((n) => [n.toLowerCase(), alias(n)]));
const SEASONS = Array.from({ length: 16 }, (_, i) => 2010 + i);

const KNOWN = {
  // Title leaders leave out the 2010 champion.
  leadersMissing: ["2010 Tom Roussin"],
  // Scripts that keep their own list of past owners. The first gets 42 of 192 team seasons wrong or blank (7 of those only write a shared
  // team's owners differently). The second starts 8 of today's 12 owners too late. Neither runs on a schedule. build_historical_records.py writes to a folder on one Mac, outside this repository.
  // 0002's 2018 season is AJ and Rico Balderelli jointly (Keith, 2026-12-06, #1329). These published files still read AJ Balderelli; each waits on Keith's own go to rebuild it.
  joint2018Published: [
    "site/rookies/rookie_ap_vs_ep.json 2018/0002 owner_name: AJ Balderelli, register AJ & Rico Balderelli",
    "site/rookies/rookie_draft_history.json 2018/0002 owner_name: AJ Balderelli, register AJ & Rico Balderelli",
  ],
  joint2018Tables: ["h2h_history", "allplay_history"],
  ownLists: { "pipelines/etl/scripts/build_historical_records.py": 42, "pipelines/etl/scripts/load_standings_history.py": 8 },
};

// Published files that put an owner beside a season and a team. `season` and `fid` say which keys the owner belongs to.
const SEASON_KEYS = ["season", "year", "draft_season", "nfl_season"], FID_KEYS = ["franchise_id", "franchiseId", "fid", "team_id"];
function claims(data) {
  const out = [];
  (function walk(o, y) {
    if (Array.isArray(o)) return o.forEach((x) => walk(x, y));
    if (!o || typeof o !== "object") return;
    for (const k of SEASON_KEYS) if (/^20[12]\d$/.test(String(o[k]))) y = Number(o[k]);
    // A player's owner in a scoring file is who has him on the roster date it names, not who had him that season.
    const season = o.current_roster_season ? Number(o.current_roster_season) : y;
    const fidKey = FID_KEYS.find((k) => /^\d{1,4}$/.test(String(o[k])) && Number(o[k]) > 0);
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === "string" && season && NAMES.has(v.toLowerCase())) {
        const own = k.startsWith("last_extension_") ? o.last_extension_franchise_id : fidKey && o[fidKey];   // the team that extended him
        if (own) out.push({ season, fid: String(own).padStart(4, "0"), owner: NAMES.get(v.toLowerCase()), key: k });
      }
      walk(v, /^20[12]\d$/.test(k) ? Number(k) : y);
    }
  })(data, null);
  return out;
}
const wrong = (list) => list.filter((c) => ROW.has(`${c.season}/${c.fid}`) && ROW.get(`${c.season}/${c.fid}`) !== c.owner);
function jsonFiles(dir) {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const p = `${dir}/${e.name}`; if (e.isDirectory()) return e.name === "_archived" ? [] : jsonFiles(p);
    return e.name.endsWith(".json") ? [p] : [];
  });
}

test("every published owner, season and team together match the register", () => {
  let n = 0; const files = [], bad = [];
  for (const f of jsonFiles("site")) {
    const list = claims(read(f)); if (!list.length) continue; n += list.length; files.push(f);
    for (const c of wrong(list)) bad.push(`${f} ${c.season}/${c.fid} ${c.key}: ${c.owner}, register ${ROW.get(`${c.season}/${c.fid}`)}`);
  }
  t.deepEqual([...new Set(bad)].sort(), [...KNOWN.joint2018Published].sort());
  // The scan has to keep seeing the files that carry past owners, or a silent change of shape would look like a pass.
  for (const f of ["site/rookies/rookie_draft_history.json", "site/rookies/rookie_ap_vs_ep.json", "site/champions_panels.json", "site/ccc/tag_tracking.json", "site/wire/data/forecast_backtest_2021_2025.json"]) t.ok(files.includes(f), f);
  t.ok(n >= 1500, `${n} claims in ${files.length} files`);
});

test("the scan catches today's owner on a past season, in each shape these files use", () => {
  const today = (f) => ROW.get(`2026/${f}`);
  t.equal(wrong(claims([{ season: 2010, franchise_id: "0008", owner_name: today("0008") }])).length, 1, "the 2010 title error");
  t.equal(wrong(claims({ 2010: { rows: [{ fid: "8", owner: today("0008") }] } })).length, 1, "season as a key");
  t.equal(wrong(claims([{ season: 2010, franchise_id: "0008", owner_name: "tom roussin" }])).length, 0);
  let caught = 0, changed = 0;
  for (const y of SEASONS) for (let i = 1; i <= 12; i++) { const f = String(i).padStart(4, "0"); if (ROW.get(`${y}/${f}`) !== today(f)) changed++; caught += wrong(claims([{ year: y, franchise_id: f, owner: today(f) }])).length; }
  t.equal(caught, changed); t.ok(changed > 40, `${changed} team seasons belong to someone else today`);
});

test("season tables are complete: every team in every season, on both sides of every ownership change", () => {
  const h2h = read("site/standings/h2h_history.json").owners, ap = read("site/standings/allplay_history.json").seasons;
  let changes = 0;
  for (const [name, get] of [["h2h_history", (y, f) => h2h[y]?.[f]], ["allplay_history", (y, f) => ap[y]?.franchises?.[f]?.owner]]) {
    const missing = [];
    for (const y of SEASONS) for (let i = 1; i <= 12; i++) { const f = String(i).padStart(4, "0"), o = get(y, f); if (!o) missing.push(`${y}/${f}`); else if (y === 2018 && f === "0002" && KNOWN.joint2018Tables.includes(name)) t.equal(alias(o), "AJ Balderelli", `${name} 2018/0002 still reads AJ alone (known, waits on Keith's go)`); else t.equal(alias(o), ROW.get(`${y}/${f}`), `${name} ${y}/${f}`); }
    t.deepEqual(missing, [], name);
    for (const a of REG.tenures.filter((x) => x.last_season && x.last_season < 2025)) { changes++; if (a.last_season === 2018 && a.franchise_id === "0002" && KNOWN.joint2018Tables.includes(name)) continue; t.notEqual(alias(get(a.last_season, a.franchise_id)), alias(get(a.last_season + 1, a.franchise_id)), `${name}: ${a.franchise_id} changes hands after ${a.last_season}`); }
  }
  t.equal(changes, 2 * REG.tenures.filter((x) => x.last_season).length, "every change in the register was checked");
});

test("champions: nobody credited wrongly, and nobody left out", () => {
  const p = read("site/champions_panels.json"), shown = new Set();
  for (const l of p.title_leaders) for (const y of l.years.split(", ")) shown.add(`${y} ${alias(l.franchise)}`);
  const all = REG.finals.map((f) => `${f.season} ${f.champion}`);
  t.deepEqual([...shown].filter((x) => !all.includes(x)), [], "credited wrongly");
  t.deepEqual(all.filter((x) => !shown.has(x)), KNOWN.leadersMissing, "left out");
  const recent = p.recent_winners.map((w) => w.year); t.deepEqual(recent, Array.from({ length: 10 }, (_, i) => 2025 - i), "ten straight seasons, none skipped");
});

// How many teams a piece of code ties to an owner by name: "0001": then, before the next team, an owner in quotes.
function ownList(code) {
  const ids = new Set(), parts = code.split(/["'](00(?:0[1-9]|1[0-2]))["']\s*:/);
  for (let i = 1; i < parts.length; i += 2) { const near = parts[i + 1].slice(0, 80).toLowerCase(); if ([...NAMES.keys()].some((n) => near.includes(`"${n}"`) || near.includes(`'${n}'`))) ids.add(parts[i]); }
  return ids.size;
}
test("no script keeps its own list of past owners, apart from the two already known", () => {
  // A list of owners by team, written into code: "0001": ... an owner's name close behind, for most of the league.
  const found = {};
  const dir = (d) => {
    for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) {
      const p = `${d}/${e.name}`; if (e.isDirectory()) { if (!/node_modules|_archived/.test(e.name)) dir(p); continue; }
      if (!/\.(py|js|mjs)$/.test(e.name) || /^test_/.test(e.name)) continue;
      if (ownList(text(p)) >= 6) found[p] = 1;
    }
  };
  ["pipelines", "scripts", "worker/src"].forEach(dir);
  t.deepEqual(Object.keys(found).sort(), Object.keys(KNOWN.ownLists).sort());
  t.equal(ownList('X = {"0001": "Ryan Bousquet", "0002": "Kris Lake", "0003": "Kris Lake", "0004": "Bear Dunn", "0005": "Bear Dunn", "0006": "Bear Dunn"}'), 6, "one line, team after team");
  const block = (p, name) => text(p).match(new RegExp(`${name} = \\{\\n([\\s\\S]*?)\\n\\}\\n`))[1];
  // build_historical_records.py: owner and seasons for each team.
  let bad = 0; const lists = block("pipelines/etl/scripts/build_historical_records.py", "OWNER_HISTORY").split(/\n(?= {4}"00)/), said = new Map();
  for (const b of lists) { const f = b.match(/"(00\d\d)"/)[1]; for (const m of b.matchAll(/"owner": "([^"]+)", "seasons": (?:list\(range\((\d+), (\d+)\)\)|\[([\d, ]+)\])/g)) for (const y of m[4] ? m[4].split(", ").map(Number) : Array.from({ length: m[3] - m[2] }, (_, i) => Number(m[2]) + i)) said.set(`${y}/${f}`, m[1]); }
  for (const y of SEASONS) for (let i = 1; i <= 12; i++) { const k = `${y}/${String(i).padStart(4, "0")}`; if (alias(said.get(k)) !== ROW.get(k)) bad++; }
  t.equal(bad, KNOWN.ownLists["pipelines/etl/scripts/build_historical_records.py"]); t.equal(said.get("2010/0008") === ROW.get("2010/0008"), false, "it still gives 2010 to the wrong owner");
  // load_standings_history.py: the first season of each current owner.
  let late = 0; for (const m of block("pipelines/etl/scripts/load_standings_history.py", "OWNER_TENURE").matchAll(/"(00\d\d)": \{"owner": "([^"]+)", "first_season": (\d+)/g)) { const now = REG.tenures.find((x) => x.franchise_id === m[1] && !x.last_season); t.equal(m[2], now.owner); if (Number(m[3]) !== now.first_season) late++; }
  t.equal(late, KNOWN.ownLists["pipelines/etl/scripts/load_standings_history.py"]);
});

await run("historical_ownership_coverage");
