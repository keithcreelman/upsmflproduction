// The daily MFL snapshot saves the ACTIVE season's league, not the calendar year's.
//   node tests/snapshot_active_season.test.mjs
// From Jan 1 the job asked MFL for a league that does not exist until renewal, got a 404 and saved nothing. This runs the
// workflow's REAL "Fetch MFL exports" step in a temporary folder: `date` and `curl` are stubs on PATH, and
// scripts/active_season.mjs runs on a fake clock and a fake MFL (fixtures/fake_mfl_season_preload.mjs). No network.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WF = fs.readFileSync(process.env.SNAPSHOT_WORKFLOW || path.join(ROOT, ".github/workflows/mfl-daily-snapshot.yml"), "utf8");
const PRELOAD = pathToFileURL(path.join(ROOT, "tests/fixtures/fake_mfl_season_preload.mjs")).href;

// The step's shell script, with GitHub's ${{ }} expressions filled in.
function fetchStep() {
  const lines = WF.split("\n"), at = lines.findIndex((l) => l.trim() === "- name: Fetch MFL exports");
  const from = lines.findIndex((l, i) => i > at && l.trim() === "run: |") + 1, out = [];
  for (let i = from; i < lines.length && (lines[i].startsWith("          ") || !lines[i].trim()); i += 1) out.push(lines[i].slice(10));
  return out.join("\n").replace(/\$\{\{ github\.run_id \}\}/g, "1").replace(/\$\{\{ github\.sha \}\}/g, "abc");
}

// MFL's answers for one league: 12 teams of 25, every player with a full contract.
const FIELDS = { salary: "1000", contractYear: "1", contractStatus: "Vet-WW", contractInfo: "CL 1| TCV 1K| AAV 1K" };
function mflAnswers(season) {
  const teams = Array.from({ length: 12 }, (_, i) => ({ id: String(i + 1).padStart(4, "0"), player: Array.from({ length: 25 }, (_, j) => ({ id: String(10000 + i * 100 + j), status: "ROSTER", ...FIELDS })) }));
  return { rosters: { rosters: { franchise: teams } }, salaries: { salaries: { leagueUnit: { unit: "LEAGUE", player: teams.flatMap((f) => f.player) } } },
    league: { league: { id: "74598", franchises: { count: "12", franchise: teams.map((f) => ({ id: f.id })) }, history: { league: [{ year: "2025" }, { year: String(season) }] } } },
    transactions: { transactions: { transaction: [{ type: "FREE_AGENT", franchise: "0001", timestamp: "1798000000", transaction: "10000,|", comments: "a private note" }] } },
    injuries: { injuries: { injury: [{ id: "1" }] } }, freeAgents: { freeAgents: { leagueUnit: { player: [{ id: "9" }] } } }, draftResults: { draftResults: {} },
    weeklyResults: { allWeeklyResults: {} }, schedule: { schedule: {} }, leagueStandings: { leagueStandings: {} } };
}

function snapshot(fake) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "snap-")), bin = path.join(dir, "bin");
  fs.mkdirSync(bin);
  for (const d of ["scripts", "worker", "pipelines"]) fs.symlinkSync(path.join(ROOT, d), path.join(dir, d));
  const sh = (name, body) => fs.writeFileSync(path.join(bin, name), "#!/bin/sh\n" + body, { mode: 0o755 });
  // Should the job also keep MFL's player list, a full-size one (a short list is refused).
  fs.writeFileSync(path.join(dir, "players"), JSON.stringify({ players: { player: Array.from({ length: 1200 }, (_, i) => ({ id: String(i) })) } }));
  for (const y of [2026, 2027]) for (const [type, doc] of Object.entries({ ...mflAnswers(y), ...(fake.answers || {}) })) fs.writeFileSync(path.join(dir, `${y}-${type}`), typeof doc === "string" ? doc : JSON.stringify(doc));
  const iso = new Date(fake.now).toISOString();
  sh("date", `case "$*" in "-u +%Y-%m-%d") echo ${iso.slice(0, 10)};; "-u +%Y") echo ${iso.slice(0, 4)};; "-u +%Y-%m-%dT%H:%M:%SZ") echo ${iso.slice(0, 19)}Z;; *) exit 9;; esac\n`);
  // curl -f: a 404 (a league year that does not exist) is exit 22
  sh("curl", `while [ $# -gt 0 ]; do case "$1" in -o) out="$2"; shift;; http*) url="$1";; esac; shift; done
echo "$url" >> "${dir}/urls"
case "$url" in */2026/*) ;; */2027/*) [ "${fake.renewed ? 1 : 0}" = 1 ] || exit 22;; *) exit 22;; esac
case "$url" in *TYPE=players*) cp "${dir}/players" "$out"; exit 0;; esac
type=$(echo "$url" | sed 's/.*TYPE=\\([A-Za-z]*\\).*/\\1/'); y=$(echo "$url" | sed 's#.*com/\\([0-9]*\\)/.*#\\1#')
if [ "$type" = "${fake.failsOnce || "-"}" ] && [ ! -f "${dir}/failed" ]; then touch "${dir}/failed"; echo '{"error":{"$t":"busy"}}' > "$out"; exit 0; fi
cp "${dir}/$y-$type" "$out"\n`);
  sh("sleep", "exit 0\n");
  const r = spawnSync("bash", ["-c", fetchStep()], { cwd: dir, encoding: "utf8", env: { ...process.env, LEAGUE_ID: "74598",
    PATH: bin + path.delimiter + path.dirname(process.execPath) + path.delimiter + process.env.PATH, FAKE_MFL: JSON.stringify(fake), NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --import=${PRELOAD}` } });
  const day = path.join(dir, "data/mfl-snapshots", iso.slice(0, 10)), meta = path.join(day, "_snapshot_meta.json");
  const res = { code: r.status, log: r.stdout + r.stderr, files: fs.existsSync(day) ? fs.readdirSync(day).sort() : [],
    urls: fs.existsSync(path.join(dir, "urls")) ? fs.readFileSync(path.join(dir, "urls"), "utf8").trim().split("\n") : [],
    meta: fs.existsSync(meta) ? JSON.parse(fs.readFileSync(meta, "utf8")) : null };
  fs.rmSync(dir, { recursive: true, force: true });
  return res;
}

const saved = (label, fake, season) => test(`${label}: ${season} is saved`, () => {
  const r = snapshot(fake);
  t.equal(r.code, 0, r.log);
  t.equal(r.meta.season_year, season);
  t.equal(r.meta.snapshot_date_utc, fake.now.slice(0, 10), "the folder is still the UTC date");
  for (const f of ["rosters", "salaries", "transactions", "league", "leagueStandings"]) t.ok(r.files.includes(`${f}.json`), f);
  t.ok(r.urls.length >= 10 && r.urls.every((u) => u.includes(`/${season}/export?`)), r.urls.join("\n"));
});

saved("Dec 31, 6:59 PM ET", { now: "2026-12-31T23:59:00Z" }, "2026");
saved("Dec 31, 7:01 PM ET (Jan 1 UTC)", { now: "2027-01-01T00:01:00Z" }, "2026");
saved("Jan 1, 09:05 UTC", { now: "2027-01-01T09:05:00Z" }, "2026");
saved("Jan 4, 09:05 UTC", { now: "2027-01-04T09:05:00Z" }, "2026");
saved("Jan 8, 09:05 UTC", { now: "2027-01-08T09:05:00Z" }, "2026");
saved("2027 league created early, Week 17 not finished (Jan 4)", { now: "2027-01-04T09:05:00Z", renewed: true }, "2026");
saved("Feb 14, not renewed yet", { now: "2027-02-14T09:05:00Z" }, "2026");
saved("Feb 15, renewed", { now: "2027-02-15T09:05:00Z", renewed: true }, "2027");
saved("September", { now: "2027-09-15T09:05:00Z", renewed: true }, "2027");

test("the time the snapshot was taken is recorded, for the roster check's age limit", () => {
  t.equal(snapshot({ now: "2026-12-31T16:28:11Z" }).meta.taken_at_utc, "2026-12-31T16:28:11Z");
});

for (const [label, down] of [["a network error", "throw"], ["an MFL 500", 500], ["an MFL 403", 403]]) {
  test(`${label} on Jan 1 is not "no such league": the job fails, asks for no export and saves nothing`, () => {
    const r = snapshot({ now: "2027-01-01T09:05:00Z", down });
    t.notEqual(r.code, 0);
    t.deepEqual([r.urls, r.files], [[], []]);
    t.match(r.log, /::error::The active season could not be read from MFL \(league_2027_unreadable/);
  });
}

// MFL answers many errors with HTTP 200. None of these may end in a commit.
const league = mflAnswers(2026), clone = (o) => JSON.parse(JSON.stringify(o));
const less = (type, change) => { const d = clone(league[type]); change(d); return { [type]: d }; };
for (const [label, answers, why] of [
  ["an MFL error message with HTTP 200", { rosters: { error: { $t: "API limit" } } }, /rosters: MFL answered with an error/],
  ["an empty file", { salaries: "" }, /salaries: not readable JSON/],
  ["an empty roster list", { rosters: { rosters: {} } }, /rosters: 0 teams, expected 12/],
  ["11 teams", less("rosters", (d) => d.rosters.franchise.pop()), /rosters: 11 teams, expected 12/],
  ["a team with no players", less("rosters", (d) => { d.rosters.franchise[4].player = []; }), /no players for team 0005/],
  ["contracts missing for 10 rostered players", less("salaries", (d) => d.salaries.leagueUnit.player.splice(0, 10)), /10 rostered players have no contract row/],
  ["another league", less("league", (d) => { d.league.id = "25625"; }), /this is league 25625, not 74598/],
  ["another season", less("league", (d) => { d.league.history.league = [{ year: "2025" }]; }), /isn't the 2026 league/],
]) test(`${label}: the job fails, so nothing is committed`, () => {
  const r = snapshot({ now: "2027-01-01T09:05:00Z", answers });
  t.notEqual(r.code, 0); t.match(r.log, why);
});
test("one bad answer is asked for again, and the good one is saved", () => {
  const r = snapshot({ now: "2027-01-01T09:05:00Z", failsOnce: "rosters" });
  t.equal(r.code, 0, r.log); t.equal(r.urls.filter((u) => /TYPE=rosters/.test(u)).length, 2);
});
test("a saved copy records what was checked", () => {
  const v = snapshot({ now: "2027-01-01T09:05:00Z" }).meta.verified;
  t.deepEqual([v.teams, v.rostered_players, v.contract_rows], [12, 300, 300]);
});
test("a run that saved nothing can't end green", () => {
  const step = WF.slice(WF.indexOf("- name: Commit"));
  t.match(step.slice(step.indexOf("git diff --cached --quiet"), step.indexOf("git commit")), /::error::[^\n]*\n\s*exit 1/);
});

await run("snapshot_active_season");
