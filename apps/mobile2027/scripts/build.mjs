#!/usr/bin/env node
// Preview build: copies an explicit allowlist of files into an output folder and records what it made.
//
//   node apps/mobile2027/scripts/build.mjs [outDir]       (default: apps/mobile2027/dist, which is not committed)
//   node apps/mobile2027/scripts/build.mjs --write-lock   re-pin the shared modules after reviewing a change to one of them
//   node apps/mobile2027/scripts/build.mjs --dev [outDir]  a LOCAL working copy to open while editing (dirty tree allowed; never deployable)
//
// There is no bundler and nothing is transformed: the bytes that were reviewed are the bytes that are deployed.
// Two sources feed the artifact, both by an explicit list:
//   FILES   files under apps/mobile2027/src/
//   SHARED  files under site/shared/ that the phone app and the Front Office already use, taken BYTE FOR BYTE (one copy of
//           the rule, never a second one). Each is pinned by SHA-256 in shared.lock.json, so a change to a shared file made
//           for the classic app stops this build until someone reviews it and re-pins it on purpose.
// The manifest names every file with its SHA-256, one digest over all of them, the build mode and the git commit the files
// came from, so a deploy can cite exactly what it published and prove it. The build refuses to run if a file is missing, if
// an extra file is in src/, if a shared file no longer matches its pin, if a file looks like it holds a secret or contains
// write code (this is the Preview build: it can read, it cannot write), or if the git working tree has uncommitted changes.
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, "..");
export const SRC = path.join(ROOT, "src");
export const REPO = path.resolve(ROOT, "..", "..");
export const LOCK = path.join(ROOT, "shared.lock.json");

// The Preview build mode (published to the beta preview by deploy_preview.mjs, which accepts only this mode).
export const MODE = "preview";
// The Test target (Keith 2026-11-26, recorded on #1454: the isolated test environment of #1475 is the 2.0 test environment and
// 2.0 builds publish on its test website at /m2/). The SAME source and the SAME scans, with exactly four edits made by the build:
// config.js names the TEST worker, league 25625, live data and mode "test"; the page's content policy lets it talk to the TEST
// worker only; the recorded snapshot (production data) is left out. Each edit must match exactly once, and the result must not
// name the production league or worker anywhere. deploy_preview.mjs refuses this mode, so a test build cannot reach the beta
// preview; scripts/test_env/build_test_site.mjs (on the test-environment branch) is what publishes it.
export const TEST_MODE = "test";
export const PROD_WORKER = "https://upsmflproduction.keith-creelman.workers.dev";
export const TEST_WORKER = "https://ups-test.keith-creelman.workers.dev";
export const TEST_LEAGUE = "25625";
export const TEST_OMIT = ["recorded_data.js", "recorded_standings.js"];   // recorded_standings.js (#1503) only extends the recording, which the Test target leaves out
// Files ONLY the Test target carries (never the Preview build; deploy_preview.mjs's allowlist stays FILES). R13 F3 (Keith 2026-11-26): the lineup submit.
export const TEST_FILES = ["lib/submit.js", "lib/tradeimpact.js", "lib/trades.js", "lib/market.js", "lib/scores.js", "lib/standings_sample.js", "lib/projstand.js", "lib/schedule.js", "lib/transactions.js", "lib/research.js", "lib/contracts_hub.js", "lib/ownerext.js", "lib/ownermym.js", "lib/finder.js", "lib/calendar.js", "lib/rules.js"];   // ownerext: the owner's own extension through the worker (#1577); no network code   // rules (Keith 2026-11-30 "go"): the owner rulebook under 🔍 › Rules; no network code   // calendar (Keith 2026-11-30 "go"): Home's League dates card and the Calendar sheet; no network code   // finder (Keith 2026-11-30 "go"): Players, search and the season's leaders; no network code   // research (Keith 2026-11-29 "player news ... NFL Depth Chart", "Player card + Market"): draws Market › News, Market › Depth and the player card's News tab from ESPN through the Worker; no network code   // transactions (Keith 2026-11-28 "Transactions next"): draws League › Transactions from MFL's transactions read; no network code   // schedule (Keith 2026-11-28 "League fantasy schedule"): draws League › Schedule from the league schedule read; no network code   // projstand (Keith 2026-11-28 "projected standings"): feeds the Worker's own seeding code this week's projected scores; no network code   // standings_sample (Keith 2026-11-28 "Yes"): the labeled saved copy of the real standings the Test target's Standings shows while the test league has no results; data only   // scores (Keith 2026-11-28): Scores R15 draws Home's Live scoring card and League › Scores; no network code   // market (Keith 2026-11-28): Market R14 draws the Market screens; no network code, Preview scan   // tradeimpact (Keith 2026-11-26): the trade Review's lineup impact, pure   // Trades v1 (Keith 2026-11-26): lib/trades.js draws the trade screens; it has no network code and gets the Preview scan
export const SUBMIT_FILE = "lib/submit.js";
// The Beta target (Keith 2026-11-29: "publish this now as a live version on my production league BUT DONT REPLACE the old link"; then "I want a
// site that can read/write"; hosting ruled "Own address"). The PRODUCTION league and worker, live data, writes through the production worker's
// existing routes (the same ones today's app uses). The page sends no Idempotency-Key header. NFL scores, box scores and scoring settings
// are on (nflRoutes true) since the production worker has those three reads (#1543, Keith 2026-12-08 "NFL Scores do that").
// The same source and scans as the Test target; config names production; the page may talk to the production worker only; no recording.
export const BETA_MODE = "beta";
export const BETA_EDITS = {
  "config.js": [
    // R33 (Keith 2026-12-02): contractWrites false: Extend and MYM stay view only on the Beta (they are group 2: later, after the security release)
    ['\n  data: "recorded",', '\n  data: "live",\n  projections: "mfl",\n  nflRoutes: true,\n  newsRoutes: true,\n  savedCopy: true,\n  idempotencyHeader: false,\n  threeRespond: false,\n  contractWrites: false,\n  ownerExtension: true,\n  ownerMym: true,'],   // Stage D (Keith's go pending): the server-applied owner extension (#1577); contractWrites stays false (the page's own sends stay off)
    ['mode: "preview"', 'mode: "' + BETA_MODE + '"'],
  ],
  "index.html": [
    ['<script src="recorded_data.js"></script>\n', ""],
    ['<script src="recorded_standings.js"></script>\n', ""],
    ["<title>UPS 2027 Preview 0</title>", "<title>UPS 2.0 BETA</title>"],
    ['aria-label="UPS 2027 Preview 0"', 'aria-label="UPS 2.0 Beta"'],
    ["This preview needs JavaScript.", "UPS 2.0 needs JavaScript."],
  ],
};
export const TEST_EDITS = {
  "config.js": [
    ['workerBase: "' + PROD_WORKER + '"', 'workerBase: "' + TEST_WORKER + '"'],
    ['leagueId: "74598"', 'leagueId: "' + TEST_LEAGUE + '"'],
    // ownerExtension (#1577): Extend asks the worker first and uses its server-applied flow where the worker answers enabled: true for the league;
    // anything else keeps the page's own Extend. The Test target only; the Beta and the Preview don't carry it.
    ['\n  data: "recorded",', '\n  data: "live",\n  projections: "mfl",\n  ownerExtension: true,\n  ownerMym: true,'],   // F6 (Keith 2026-11-26 "A"): MFL's own weekly projections
    ['mode: "preview"', 'mode: "' + TEST_MODE + '"'],
  ],
  "index.html": [
    ["connect-src " + PROD_WORKER + " 'self';", "connect-src " + TEST_WORKER + " 'self';"],
    ['<script src="recorded_data.js"></script>\n', ""],
    ['<script src="recorded_standings.js"></script>\n', ""],
    ["<title>UPS 2027 Preview 0</title>", "<title>UPS TEST · UPS 2027</title>"],
    ['aria-label="UPS 2027 Preview 0"', 'aria-label="UPS 2.0 Test"'],
    ["This preview needs JavaScript.", "UPS 2.0 needs JavaScript."],
    ['<script src="app.js"></script>', '<script src="lib/submit.js"></script>\n<script src="lib/tradeimpact.js"></script>\n<script src="lib/trades.js"></script>\n<script src="lib/market.js"></script>\n<script src="lib/scores.js"></script>\n<script src="lib/standings_sample.js"></script>\n<script src="lib/projstand.js"></script>\n<script src="lib/schedule.js"></script>\n<script src="lib/transactions.js"></script>\n<script src="lib/research.js"></script>\n<script src="lib/contracts_hub.js"></script>\n<script src="lib/ownerext.js"></script>\n<script src="lib/ownermym.js"></script>\n<script src="lib/finder.js"></script>\n<script src="lib/calendar.js"></script>\n<script src="shared/rules_topics.pure.js"></script>\n<script src="lib/rules.js"></script>\n<script src="app.js"></script>'],
  ],
};
// the Beta page loads the same live-target scripts as the Test page
BETA_EDITS["index.html"].push(TEST_EDITS["index.html"].find((e) => e[0] === '<script src="app.js"></script>'));
// xFP (#1283, R31): ONLY the Test page loads the season's expected-points copy; the Beta and the Preview never carry it, so their xFP PPG and Over
// Expectations stay "Not Available" (DECISIONS.md, Release boundaries) until Keith's go. Applied after the edit above (it matches the text that edit wrote).
TEST_EDITS["index.html"].push(['<script src="lib/rules.js"></script>\n<script src="app.js"></script>', '<script src="lib/rules.js"></script>\n<script src="shared/xfp_season.pure.js"></script>\n<script src="app.js"></script>']);
// #1572 review: the Beta REVIEW copy (build.mjs --beta --review): view only, labeled as a review copy. Never part of the live Beta (BETA_EDITS).
export const REVIEW_EDITS = {
  "config.js": [['\n  contractWrites: false,', '\n  contractWrites: false,\n  writes: false,']],
  "index.html": [["<title>UPS 2.0 BETA</title>", "<title>UPS 2.0 BETA · REVIEW COPY</title>"]],
};
export function applyTestEdits(name, text, map = TEST_EDITS) {
  const edits = map[name] || [];
  let out = text; const problems = [];
  for (const [from, to] of edits) {
    const n = out.split(from).length - 1;
    if (n !== 1) { problems.push(name + ": test edit expected exactly one \"" + from.slice(0, 50) + "\", found " + n); continue; }
    out = out.split(from).join(to);
  }
  return { text: out, problems };
}

export const FILES = [
  "index.html", "styles.css", "team-colors.css", "config.js", "recorded_data.js", "recorded_standings.js", "app.js", "_headers",
  "lib/format.js", "lib/reviewed_extensions.js", "lib/contract.js", "lib/reviewed_names.js", "lib/adjust.js", "lib/model.js", "lib/roster.js", "lib/planner.js", "lib/coverage.js", "lib/data.js", "lib/recorded.js", "lib/photo.js", "lib/sample.js", "lib/clubhist.js", "lib/ranks.js", "lib/complete.js", "lib/boxlog.js", "lib/statranks.js", "lib/tabviews.js", "lib/oppctx.js", "lib/breakdown.js", "lib/standings.js", "lib/bracket.js", "lib/standview.js", "lib/plcard.js", "lib/views.js",
];

// Shared modules taken from site/shared/ unchanged: the contract-window rules and the taxi rule, which the next stages need.
// Both are pure (no network, no storage). Two shared modules are NOT here on purpose, and the scan above would refuse them:
//   site/shared/cap_math.js       calls the worker itself and hard-codes league 74598;
//   site/shared/injury_status.js  carries a loader (createLoader) that calls fetch, a second network path. It is taken as a DERIVED
//                                 copy instead (below): the same file with exactly that loader cut out.
export const SHARED_DIR = path.join(REPO, "site", "shared");
// Standings (#1503): the race module, the clinch engine and the odds display policy, byte for byte. standings_clinch.js and odds_display.js are the
// reviewed #1521 head (b5b02799), merged into this draft branch as an explicit dependency: this build cannot reach main before #1521 does.
export const SHARED = ["contract_windows.js", "taxi_rule.js", "standings_race.js", "standings_clinch.js", "odds_display.js", "loaded_contract_classification.js", "lineup_flex.js"];   // loaded_contract_classification: R17b, the loaded-contract cap (Keith 2026-11-29: "I should be able to Load the 2 yr extension"); lineup_flex: the phone app's slot arranger (Keith 2026-11-13: Flex / SuperFlex hold the LATEST kickoffs)
export const sharedOut = (name) => "shared/" + name;

// DERIVED copies (stage R2). The injury resolver is one classic file that mixes ~200 lines of pure rules with a small loader that calls
// fetch. The Preview build may not contain a fetch reference, and the classic file may not change for the beta, so the build derives
// the beta's copy by cutting out exactly two spans: the createLoader function and its entry in the export list. Nothing else is
// touched. The lock pins BOTH hashes (the classic source and the derived result); the build and the deploy refuse a source that no
// longer matches its pin, an anchor that is not found exactly once, or a result that differs from its pin. tests/ run the original and
// the derived file side by side and require identical answers.
const LOADER_START = "  // A small loader for a page that has no status loader of its own (desktop Game Day).\n";
const LOADER_END = "    return { load: load, read: function () { return st; } };\n  }\n\n";
const LOADER_EXPORT = "createLoader: createLoader, ";
function findOnce(text, piece) { const i = text.indexOf(piece); return i >= 0 && text.indexOf(piece, i + 1) < 0 ? i : -1; }
export function deriveInjuryPure(text) {
  const a = findOnce(text, LOADER_START), b = findOnce(text, LOADER_END), c = findOnce(text, LOADER_EXPORT);
  if (a < 0) return { ok: false, why: "the loader's opening comment was not found exactly once" };
  if (b < 0) return { ok: false, why: "the loader's closing lines were not found exactly once" };
  if (c < 0) return { ok: false, why: "the loader's export entry was not found exactly once" };
  if (!(a < b && b < c)) return { ok: false, why: "the loader and its export entry are not in the expected order" };
  const out = text.slice(0, a) + text.slice(b + LOADER_END.length, c) + text.slice(c + LOADER_EXPORT.length);
  return { ok: true, text: out };
}
// Scores R15 (Keith 2026-11-28): site/shared/live_scoring.js is the ONE scoreboard core Game Day and the current phone app share (which payload,
// team totals, live projection, win odds). It is pure, but the Preview scan refuses any backtick (and any \x40-\x7F escape), and it has four: two
// inside the character classes of the two regexes that trim punctuation from injury text, and two in comments. The derived copy removes the backtick
// from those two classes and turns the comment ones into plain quotes; nothing else changes. The one effect: injury text wrapped in backticks keeps
// them in injuryToken / injuryShort / injuryDetail / injuryLabel. injuryFactor, and so every total, projection and win chance, is unchanged
// (scripts/live_equivalence.mjs checks it). Any other backtick, or a different count, refuses the build.
export function deriveLivePure(text) {
  const lines = text.split("\n"); let code = 0, note = 0, bad = "";
  const out = lines.map((ln, i) => {
    if (ln.indexOf("`") < 0) return ln;
    if (/^\s*\/\//.test(ln)) { note++; return ln.split("`").join("'"); }
    if (/\.replace\(\/\^\[/.test(ln) && /\[[^\]]*`[^\]]*\]/.test(ln)) { code++; return ln.split("`").join(""); }
    bad = bad || "line " + (i + 1) + " has a backtick outside a regex character class or comment";
    return ln;
  });
  if (bad) return { ok: false, why: bad };
  if (code !== 2 || note !== 2) return { ok: false, why: "expected 2 backticks in regex classes and 2 in comments, found " + code + " and " + note };
  return { ok: true, text: out.join("\n") };
}
// Projected standings (Keith 2026-11-28: "I'd like to see a projected standings, not just finalized"): the Worker's OWN seeding code, never a
// second copy of the rules. worker/src/standings_truth.js (records, division order, seeds) and worker/src/seeding.js (the §F.1 ladders) are pure ES
// modules with no imports. The derived copy changes only their packaging: each "export " keyword is dropped, the file is wrapped in a function that
// publishes the same names on one global, and the backticks in comments become quotes (the Preview scan refuses a backtick anywhere). Code with a
// backtick, an import, or a different set of exports refuses the build. scripts/check_shared.mjs runs the original and the copy side by side.
export function deriveEsmGlobal(globalName, names) {
  return function (text) {
    if (/^\s*import\s/m.test(text)) return { ok: false, why: "the module imports something; only a self-contained module can be packaged" };
    const found = [], bad = [];
    const lines = text.split("\n").map((ln, i) => {
      const m = /^export (function|const) ([A-Za-z_$][\w$]*)/.exec(ln);
      if (m) { found.push(m[2]); ln = ln.slice("export ".length); }
      else if (/^\s*export\b/.test(ln)) bad.push("line " + (i + 1) + " exports in a way the packaging does not handle");
      if (ln.indexOf("`") >= 0) { if (/^\s*\/\//.test(ln)) ln = ln.split("`").join("'"); else bad.push("line " + (i + 1) + " has a backtick in code"); }
      return ln;
    });
    if (bad.length) return { ok: false, why: bad[0] };
    if (found.slice().sort().join(",") !== names.slice().sort().join(",")) return { ok: false, why: "expected exports " + names.join(", ") + "; found " + found.join(", ") };
    const out = "/* Derived from worker/src (see apps/mobile2027/scripts/build.mjs deriveEsmGlobal): the Worker's own code, packaged for the page. */\n" +
      "(function (root) {\n\"use strict\";\n" + lines.join("\n") + "\nroot." + globalName + " = { " + names.map((n) => n + ": " + n).join(", ") + " };\n})(typeof self !== \"undefined\" ? self : this);\n";
    return { ok: true, text: out };
  };
}
// Contracts R17 (Keith 2026-11-29: "Contracts - Chips and Actions Chips"): the current phone app's contract-action eligibility, which is the Front Office's
// own rules mirrored verbatim (site/m/front_office_actions.js), taken unchanged so 2.0 never carries a second copy of a contract rule. The Preview scan
// refuses any backtick, and the file has them only in comments: the derived copy turns those into plain quotes and nothing else. The build proves it:
// the file with comments removed must be identical before and after, so a backtick anywhere in code refuses the build.
export function deriveCommentQuotes(text) {
  const out = text.split("`").join("'");
  if (stripComments(out) !== stripComments(text)) return { ok: false, why: "a backtick is in code, not only in comments" };
  return { ok: true, text: out };
}
// Contracts R17b (Keith 2026-11-29 "Yes": Extend first). The current phone app's Extend file (site/m/front_office_extend_submit.js, the verbatim
// mirror of the Front Office's option reshape and submit payload) mixes those pure pieces with its own network code. The derived copy cuts out
// exactly the network spans (its POST helpers, submitExtension, and loadOptionsForPlayer, which reads a site file the page can't reach; 2.0 takes
// the same option rows from the roster read) and their two export entries, and writes one regex class without escapes ([^\x20-\x7E] -> [^ -~],
// the same characters) because the Preview scan refuses escaped letters. Nothing else changes; every anchor must be found exactly once.
const EXT_CUTS = [
  ["  // \u2500\u2500 HTTP submit helpers (same pattern as Tag)", "  // Build the extension submit payload"],
  ["  function submitExtension(args) {", "  // \u2500\u2500 2-year LOADED (FL/BL) extension"]];
export function deriveExtendPure(text) {
  let out = text;
  for (const [a, b] of EXT_CUTS) {
    const i = findOnce(out, a), j = findOnce(out, b);
    if (i < 0 || j < 0 || j < i) return { ok: false, why: "a network span's anchors were not found exactly once, in order" };
    out = out.slice(0, i) + out.slice(j);
  }
  for (const e of ["    loadOptionsForPlayer: loadOptionsForPlayer,\n", "    submitExtension: submitExtension,\n"]) {
    if (findOnce(out, e) < 0) return { ok: false, why: "an export entry was not found exactly once" };
    out = out.split(e).join("");
  }
  const cls = "[^\\x20-\\x7E]";
  if (findOnce(out, cls) < 0) return { ok: false, why: "the printable-character class was not found exactly once" };
  out = out.split(cls).join("[^ -~]");
  if (/(?:^|[^A-Za-z0-9_$])fetch\b/.test(stripComments(out))) return { ok: false, why: "network code is left" };
  return { ok: true, text: out };
}
// Contracts R17b, loaded 2-year extension (Keith 2026-11-29): the 5-loaded-contract cap count lives in the phone app's MYAC file
// (site/m/front_office_myac_submit.js loadedContractCount / LOADED_MAX, over the shared classifier). The derived copy cuts exactly its network spans
// (POST helpers and submitMyac) and that export entry; every anchor must match exactly once.
export function deriveMyacPure(text) {
  let out = text;
  const cuts = [["  // \u2500\u2500 HTTP submit helpers (same pattern as front_office_extend_submit.js)", "  function buildMyacPayload(args) {"], ["  function submitMyac(args) {", "  window.UPS_M_FO_MYAC = {"]];
  for (const [a, b] of cuts) {
    const i = findOnce(out, a), j = findOnce(out, b);
    if (i < 0 || j < 0 || j < i) return { ok: false, why: "a network span's anchors were not found exactly once, in order" };
    out = out.slice(0, i) + out.slice(j);
  }
  const e = "    buildMyacPayload: buildMyacPayload,\n    submitMyac: submitMyac\n";
  if (findOnce(out, e) < 0) return { ok: false, why: "the submitMyac export entry was not found exactly once" };
  out = out.split(e).join("    buildMyacPayload: buildMyacPayload\n");
  if (/(?:^|[^A-Za-z0-9_$])fetch\b/.test(stripComments(out))) return { ok: false, why: "network code is left" };
  return { ok: true, text: out };
}
// Contracts R17c, MYM (Keith 2026-11-29 "Next"): the phone app's MYM file (site/m/front_office_mym_submit.js: mymSubType, buildMymContract,
// validateMym, buildMymPayload) minus exactly its network spans (POST helpers and submitMym) and that export entry.
export function deriveMymPure(text) {
  let out = text;
  const cuts = [["  // \u2500\u2500 HTTP submit helpers (same pattern as front_office_myac_submit.js)", "  // Build the MYM submit payload"], ["  function submitMym(args) {", "  window.UPS_M_FO_MYM = {"]];
  for (const [a, b] of cuts) {
    const i = findOnce(out, a), j = findOnce(out, b);
    if (i < 0 || j < 0 || j < i) return { ok: false, why: "a network span's anchors were not found exactly once, in order" };
    out = out.slice(0, i) + out.slice(j);
  }
  const e = "    buildMymPayload: buildMymPayload,\n    submitMym: submitMym\n";
  if (findOnce(out, e) < 0) return { ok: false, why: "the submitMym export entry was not found exactly once" };
  out = out.split(e).join("    buildMymPayload: buildMymPayload\n");
  if (/(?:^|[^A-Za-z0-9_$])fetch\b/.test(stripComments(out))) return { ok: false, why: "network code is left" };
  return { ok: true, text: out };
}
// Rules (R24, Keith 2026-11-30 "go ... make sure it is user friendly"): the owner rulebook the classic phone app shows, generated from canon by
// scripts/build_rulebook_data.py into site/m/data/rules_data.js. Only the owner topics are taken (plain text, no HTML): title, one-liner, the rule
// today, numbers, table, timeline, examples, watch-outs, the four groups and the common questions. Canon's verbatim sections (which carry
// commissioner notes), open questions, history notes and rule ids are left out. Output: a global, UPS2027.rulesData.
export function deriveRulesTopics(text) {
  const m = /window\.UPS_RULES_DATA\s*=\s*(\{[\s\S]*\})\s*;\s*$/.exec(String(text || ""));
  if (!m) return { ok: false, why: "no window.UPS_RULES_DATA object" };
  let d; try { d = JSON.parse(m[1]); } catch (e) { return { ok: false, why: "the rulebook data is not JSON" }; }
  const str = (v) => (typeof v === "string" ? v : "");
  const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string") : []);
  if (!Array.isArray(d.topics) || !d.topics.length) return { ok: false, why: "no topics" };
  const topics = d.topics.map((t) => ({
    key: str(t.key), group: str(t.group), title: str(t.title), one_liner: str(t.one_liner), today: list(t.today), gotchas: list(t.gotchas),
    numbers: (Array.isArray(t.numbers) ? t.numbers : []).map((n) => ({ label: str(n && n.label), value: str(n && n.value) })).filter((n) => n.label && n.value),
    table: t.table && Array.isArray(t.table.rows) ? { caption: str(t.table.caption), head: list(t.table.head), rows: t.table.rows.map(list) } : null,
    timeline: (Array.isArray(t.timeline) ? t.timeline : []).map((e) => ({ when: str(e && e.when), what: str(e && e.what), detail: str(e && e.detail) })).filter((e) => e.when && e.what),
    examples: (Array.isArray(t.examples) ? t.examples : []).map((e) => ({ title: str(e && e.title), lines: list(e && e.lines) })).filter((e) => e.title),
  })).filter((t) => t.key && t.title);
  const out = {
    version: str(d.version), updated: str(d.canon_date).slice(0, 10),
    groups: (Array.isArray(d.groups) ? d.groups : []).map((g) => ({ key: str(g.key), title: str(g.title), blurb: str(g.blurb) })).filter((g) => g.key && g.title),
    quick: (Array.isArray(d.quick) ? d.quick : []).map((q) => ({ q: str(q.q), topic: str(q.topic) })).filter((q) => q.q && topics.some((t) => t.key === q.topic)),
    topics,
  };
  if (/<[a-z!/]/i.test(JSON.stringify(out))) return { ok: false, why: "the owner topics carry HTML" };
  return { ok: true, text: "/* DERIVED from site/m/data/rules_data.js (generated from canon) by apps/mobile2027/scripts/build.mjs deriveRulesTopics. Do not edit. */\n" +
    "(function (root) { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.rulesData = " + JSON.stringify(out) + "; })(typeof self !== \"undefined\" ? self : this);\n" };
}
// Tale of the Tape (Keith 2026-12-08): the owner-vs-owner history 1.0 reads (site/standings/h2h_history.json, public), packaged as one global.
export function deriveH2hHistory(text) {
  let d; try { d = JSON.parse(String(text || "")); } catch (e) { return { ok: false, why: "the history file is not JSON" }; }
  if (!d || !(d.through_season > 2000) || !Array.isArray(d.games) || !d.games.length || !Array.isArray(d.columns) || !d.owners) return { ok: false, why: "the history file does not have games, columns, owners and through_season" };
  return { ok: true, text: "/* DERIVED from site/standings/h2h_history.json by apps/mobile2027/scripts/build.mjs deriveH2hHistory. Do not edit. */\n" +
    "(function (root) { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.h2hHistory = " + JSON.stringify(d) + "; })(typeof self !== \"undefined\" ? self : this);\n" };
}
export const DERIVED = [{ name: "injury_status.js", out: "injury_status.pure.js", derive: deriveInjuryPure }, { name: "live_scoring.js", out: "live_scoring.pure.js", derive: deriveLivePure },
  { name: "seeding.js", dir: "worker/src", out: "seeding.pure.js", derive: deriveEsmGlobal("UPSSeeding", ["SEED_STEPS", "LADDERS", "playoffLadders", "HAWK_TUAH_STEPS", "playoffField", "legacyStandingsTiebreak", "modernField"]) },
  { name: "standings_truth.js", dir: "worker/src", out: "standings_truth.pure.js", derive: deriveEsmGlobal("UPSStandingsTruth", ["playoffFlag", "regularSeasonTotals", "divisionOrder", "seedCurrentSeason"]) },
  { name: "front_office_actions.js", dir: "site/m", out: "front_office_actions.pure.js", derive: deriveCommentQuotes },
  { name: "front_office_extend_submit.js", dir: "site/m", out: "front_office_extend.pure.js", derive: deriveExtendPure },
  { name: "front_office_myac_submit.js", dir: "site/m", out: "front_office_myac.pure.js", derive: deriveMyacPure },
  { name: "front_office_mym_submit.js", dir: "site/m", out: "front_office_mym.pure.js", derive: deriveMymPure },
  { name: "rules_data.js", dir: "site/m/data", out: "rules_topics.pure.js", derive: deriveRulesTopics },
  { name: "h2h_history.json", dir: "site/standings", out: "h2h_history.pure.js", derive: deriveH2hHistory }];
// Where a derived copy's source lives: worker/src for the Worker's modules, else the shared folder (tests pass a fixture copy of site/shared).
export const derivedSrc = (d, sharedDir = SHARED_DIR) => d.dir ? path.join(REPO, d.dir, d.name) : path.join(sharedDir, d.name);
export const derivedLabel = (d) => (d.dir || "site/shared") + "/" + d.name;
export const derivedOut = (d) => "shared/" + d.out;
// The derived bytes for one entry, from the classic source in `sharedDir` (null if the source is missing or does not derive).
export function derivedBytes(d, sharedDir = SHARED_DIR) {
  const p = derivedSrc(d, sharedDir);
  if (!fs.existsSync(p)) return null;
  const r = d.derive(fs.readFileSync(p, "utf8"));
  return r.ok ? Buffer.from(r.text, "utf8") : null;
}
// xFP (#1283, R31): the season's usage-based expected points, a TEST-ONLY derived copy. Source: the weekly files the UPS Center pipeline writes
// (pipelines/etl/wire/wire_xfp.py fetch -> site/wire/data/xfp_<season>_wk<NN>.json: nflverse ffopportunity, re-scored with UPS rules by the
// Stats Workbench's score_offense). Every weekly file is pinned in shared.lock.json (xfp.sources) together with the derived result (xfp.output),
// so a new week reaches the app only through a reviewed re-pin (build.mjs --write-lock).
// Taken (Keith 2026-12-01, option A on #1562: the same scoring pieces on both sides, no yardage bonus on either): for every row with an MFL id,
// the week's pair [expected, actual] = [xfpBase, fpBase] (2 decimals), both re-scored by wire_xfp.py from one nflverse pull. A week with no row,
// or a row the components pass did not score, is null (that game has no evidence and leaves both sides). The Wire's own xfp (bonuses on expected
// yards) is not taken. A file the components pass never ran on (no componentsAtUtc) refuses the copy. Weeks must run 1..N with no gap. Names,
// game ids and the usage components are left out. Output: a global, UPS2027.xfpData = { season, through, fetched, components, unmatched,
// unscored, byId }.
export const XFP_OUT = "shared/xfp_season.pure.js";
export const XFP_SEASON = 2026;
export const XFP_DIR = path.join(REPO, "site", "wire", "data");
// Where the weekly files are read from: the repository's for the real shared folder; a test's fixture shared folder carries its own (shared/xfp/).
export const xfpDirFor = (sharedDir = SHARED_DIR) => sharedDir === SHARED_DIR ? XFP_DIR : path.join(sharedDir, "xfp");
export function xfpSources(dir, season = XFP_SEASON) {
  if (!fs.existsSync(dir)) return [];
  const re = new RegExp("^xfp_" + season + "_wk(\\d{2})\\.json$");
  return fs.readdirSync(dir).map((n) => { const m = re.exec(n); return m ? { name: n, week: Number(m[1]), file: path.join(dir, n) } : null; }).filter(Boolean).sort((a, b) => a.week - b.week);
}
export function deriveXfpSeason(docs, season = XFP_SEASON) {
  if (!Array.isArray(docs) || !docs.length) return { ok: false, why: "no weekly xFP files" };
  const byId = {}, fetched = [], components = [], unmatched = [], unscored = [], through = docs.length;
  const num = (v) => typeof v === "number" && isFinite(v);
  for (let i = 0; i < docs.length; i++) {
    const w = i + 1, x = docs[i];
    if (!x || x.week !== w) return { ok: false, why: "the weeks do not run 1.." + through + " without a gap (week " + w + " is missing)" };
    let d; try { d = JSON.parse(x.text); } catch (e) { return { ok: false, why: x.name + " is not JSON" }; }
    if (Number(d.season) !== season || Number(d.week) !== w) return { ok: false, why: x.name + " is for " + d.season + " week " + d.week };
    if (!d.players || typeof d.players !== "object") return { ok: false, why: x.name + " has no players" };
    if (!/^\d{4}-\d{2}-\d{2}T/.test(String(d.componentsAtUtc || ""))) return { ok: false, why: x.name + " has no matched-components scores (run wire_xfp.py components)" };
    const seen = {}; let miss = 0, bare = 0;
    for (const k of Object.keys(d.players)) {
      const r = d.players[k], id = r && r.mfl != null ? String(r.mfl) : "";
      if (!id) { miss++; continue; }
      if (!/^\d{1,6}$/.test(id)) return { ok: false, why: x.name + ": an MFL id that is not a number (" + id.slice(0, 12) + ")" };
      if (seen[id]) return { ok: false, why: x.name + ": two rows for MFL id " + id };
      seen[id] = true;
      const hasX = Object.prototype.hasOwnProperty.call(r, "xfpBase"), hasA = Object.prototype.hasOwnProperty.call(r, "fpBase");
      if (!hasX && !hasA) { bare++; (byId[id] || (byId[id] = new Array(through).fill(null))); continue; }   // not in the components pull: no evidence that week
      if (!num(r.xfpBase) || !num(r.fpBase)) return { ok: false, why: x.name + ": a missing or unreadable expected or actual score for MFL id " + id };
      (byId[id] || (byId[id] = new Array(through).fill(null)))[i] = [Math.round(r.xfpBase * 100) / 100, Math.round(r.fpBase * 100) / 100];
    }
    fetched.push(String(d.fetchedAtUtc || "").slice(0, 10)); components.push(String(d.componentsAtUtc).slice(0, 10)); unmatched.push(miss); unscored.push(bare);
  }
  const ids = Object.keys(byId).sort((a, b) => Number(a) - Number(b)), sorted = {};
  ids.forEach((id) => { sorted[id] = byId[id]; });
  const out = { season, through, fetched, components, unmatched, unscored, byId: sorted };
  return { ok: true, text: "/* DERIVED from site/wire/data/xfp_" + season + "_wk01..wk" + String(through).padStart(2, "0") + ".json (nflverse ffopportunity: [expected, actual] from the same scoring pieces, no yardage bonus, UPS rules) by apps/mobile2027/scripts/build.mjs deriveXfpSeason. Test target only. Do not edit. */\n" +
    "(function (root) { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.xfpData = " + JSON.stringify(out) + "; })(typeof self !== \"undefined\" ? self : this);\n" };
}
// The weekly sources read and derived together: { sources: { name: sha }, r } (r is deriveXfpSeason's answer).
export function xfpDerive(dir) {
  const src = xfpSources(dir), sources = {};
  const docs = src.map((x) => { const buf = fs.readFileSync(x.file); sources[x.name] = sha(buf); return { name: x.name, week: x.week, text: buf.toString("utf8") }; });
  return { sources, r: deriveXfpSeason(docs) };
}

// Every file in the artifact, in the order the digest is computed.
export const ALL_PATHS = FILES.concat(SHARED.map(sharedOut), DERIVED.map(derivedOut));

// Text that must never be in a published file. The page holds no credential, so any of these is a mistake.
export const SECRET_PATTERNS = [
  [/mfl_user_id\s*[=:]/i, "an MFL session id assignment"],
  [/apikey\s*[=:]/i, "an API key assignment"],
  [/bearer\s+[a-z0-9._~+\/-]{12,}/i, "a bearer token"],
  [/ups_b[sh]_[A-Za-z0-9_-]{8,}/, "a beta session or handoff credential"],
  [/\b[0-9a-f]{40,}\b/i, "a long hex secret"],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, "an email address"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "a private key"],
];

export function scan(name, text) {
  const hits = [];
  for (const [re, what] of SECRET_PATTERNS) if (re.test(text)) hits.push(`${name}: looks like ${what}`);
  return hits;
}

// ── The Preview scan ────────────────────────────────────────────────────────────────────────────────────────────────
// The Preview build can read and cannot write. Four layers keep it that way, and this scan is only the first:
//   1. this scan: a LINT against accidents and the obvious. It cannot prove arbitrary JavaScript harmless, and does not claim to;
//   2. the loader's own allowlist: lib/data.js refuses any address, method or query outside six GET routes before the network;
//   3. the page's content policy and the response headers, both pinned below (connect-src names the worker, plus 'self' so the page can read its
//      own index.html for the update notice, Keith 2026-12-06: a GET of a static file on the page's own host; nothing else);
//   4. tests that run the real app against a fake fetch and count every request, including while Sample mode is on.
// The scan refuses what it recognizes: network and write APIs, a method other than a literal GET, credentials other than
// omit, computed access to the global object, dynamic code, loading properties set from script, and any `fetch` except the one
// sanctioned line in app.js (which hands the loader a guarded fetch). Comments are ignored by a small tokenizer that keeps
// strings, so a "//" or "/*" inside a string cannot hide code. Template literals are not allowed in Preview scripts: they
// would need a full parser to read safely.
export const SANCTIONED_FETCH = { "app.js": "window.fetch(url, opts)" };
export const SRC_ASSIGN_FILES = ["lib/photo.js"]; // images are loaded by assigning src; the content policy limits which hosts
export const WRITE_PATTERNS = [
  [/\bFormData\b/, "FormData"],
  [/\bXMLHttpRequest\b/, "XMLHttpRequest"],
  [/\bsendBeacon\b/, "sendBeacon"],
  [/\bWebSocket\b/, "WebSocket"],
  [/\bEventSource\b/, "EventSource"],
  [/\bimportScripts\b/, "importScripts"],
  [/\beval\b/, "eval"],
  [/(?<![.\w$])Function\s*\(/, "the Function constructor"],
  [/\bnew\s+Function\b/, "new Function"],
  [/\bimport\s*\(/, "dynamic import"],
  [/\bnew\s+(?:Image|Worker|SharedWorker|Request|Audio)\b/, "an object that can load or send"],
  [/\b(?:window|self|globalThis|top|parent|frames)\s*\[/, "computed access to the global object"],
  [/\bnavigator\s*\./, "navigator"],
  [/\blocation\s*=(?!=)|\blocation\s*\.\s*(?:href|hash|pathname|search|protocol|host|hostname|port)\s*=(?!=)|\blocation\s*\.\s*(?:assign|replace|reload)\b/, "navigating or rewriting the address from script"],
  [/\bwindow\s*\.\s*open\b/, "window.open"],
  [/\bpostMessage\b/, "postMessage"],
  [/\bBroadcastChannel\b/, "BroadcastChannel"],
  [/\bserviceWorker\b/, "serviceWorker"],
  [/\bdocument\s*\.\s*(?:write|writeln|createElement|createElementNS|cookie|domain)\b/, "document write, create or cookie"],
  [/\.\s*setAttribute\s*\(\s*["'](?:src|href|action|formaction|ping|srcset|data)["']/i, "setting a loading attribute"],
  [/\\u00[4-7][0-9a-fA-F]|\\x[4-7][0-9a-fA-F]/, "an escaped ASCII letter (it can hide a name)"],
  [/`/, "a template literal (not allowed in Preview scripts)"],
  [/["'](?:POST|PUT|PATCH|DELETE)["']/i, "a write verb as a string"],
  [/\bmethod\s*[:=](?!=)(?!\s*["']GET["'])/, "a request method other than a literal GET"],
  [/\bcredentials\s*[:=](?!=)(?!\s*["']omit["'])/, "credentials other than omit"],
];
export function stripComments(text) {
  const out = []; const n = text.length; let i = 0, last = "";
  const regexOk = () => last === "" || "(,=:[!&|?{};+-*%<>~^".includes(last);
  while (i < n) {
    const c = text[i], d = text[i + 1];
    if (c === "/" && d === "/") { while (i < n && text[i] !== "\n") i++; continue; }
    if (c === "/" && d === "*") { i += 2; while (i < n && !(text[i] === "*" && text[i + 1] === "/")) i++; i += 2; out.push(" "); continue; }
    if (c === '"' || c === "'") {
      out.push(c); i++;
      while (i < n && text[i] !== c && text[i] !== "\n") { if (text[i] === "\\") { out.push(text[i], text[i + 1] || ""); i += 2; continue; } out.push(text[i++]); }
      if (text[i] === c) { out.push(c); i++; }
      last = c; continue;
    }
    if (c === "/" && regexOk()) {
      out.push(c); i++; let cls = false;
      while (i < n && text[i] !== "\n") {
        const e = text[i];
        if (e === "\\") { out.push(e, text[i + 1] || ""); i += 2; continue; }
        if (e === "[") cls = true; else if (e === "]") cls = false; else if (e === "/" && !cls) { out.push(e); i++; break; }
        out.push(e); i++;
      }
      last = "/"; continue;
    }
    out.push(c); if (!/\s/.test(c)) last = c; i++;
  }
  return out.join("");
}

// The content policy of the page, exactly as reviewed. A different policy stops the build.
export const EXPECTED_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src https://a.espncdn.com https://*.myfantasyleague.com data:; connect-src https://upsmflproduction.keith-creelman.workers.dev 'self'; base-uri 'none'; form-action 'none'";
// The Test target's write module (lib/submit.js) is not allowed the Preview scan's "no write" rules, so it has its own, narrower one: exactly one
// network line (root.fetch(url, opts)), exactly one write verb (a POST), only the worker routes it needs (two writes, two reads), the Idempotency-Key header,
// credentials omitted, and every other Preview rule (no XHR, beacon, socket, eval, template literal, address rewrite, document write ...).
export const SUBMIT_FETCH = "root.fetch(url, opts)";
export const SUBMIT_ROUTES = ["/api/submit-lineup", "/roster-workbench/action", "/api/me", "/api/mfl-export",   // F8 (Keith 2026-11-26): the roster-move route
  "/api/trades/proposals", "/api/trades/proposals/action", "/api/trades/compliance-preview", "/api/franchise-assets", "/api/league-events",   // Trades v1 (Keith 2026-11-26)
  "/api/trades/3way", "/api/trades/3way/cancel", "/api/trades/3way/recheck", "/api/trades/3way/respond",   // Trades v2: the classic app's 3-team routes
  "/api/waivers/state", "/api/waivers/availability", "/api/waivers/pending", "/api/hot-cold", "/api/waivers/bbid-plan", "/api/waivers/fcfs",   // Market R14 (Keith 2026-11-28)
  "/api/mfl-detailed",
  "/commish-contract-update", "/offer-mym",
  "/api/contracts/extension-options", "/api/contracts/extension", "/api/contracts/extension-status",
  "/api/contracts/usage",   // the signed-in owner's own limits, a read (#1715, Contracts header)
  "/api/contracts/mym-options", "/api/contracts/mym", "/api/contracts/mym-status"];      // + the owner's own MYM, applied by the worker where switched on (#1607; config ownerMym)   // the owner's own extension, applied by the worker where switched on (#1577; config ownerExtension, Test target only)   // Contracts R17b (Keith 2026-11-29 "Yes": Extend first): the classic app's contract write (site/m/front_office_extend_submit.js)   // Scores R15 (Keith 2026-11-28: "see the details when you click on the score"): MFL's Detailed Results lines for one player and week
export function scanSubmit(name, text) {
  const hits = [], code = stripComments(text);
  const relaxed = new Set(["a write verb as a string", "a request method other than a literal GET"]);
  for (const [re, what] of WRITE_PATTERNS) if (!relaxed.has(what) && re.test(code)) hits.push(`${name}: write code: ${what}`);
  if (/\.\s*(?:src|href|action|formAction|srcset)\s*=(?!=)/.test(code)) hits.push(`${name}: write code: assigning a loading property from script`);
  const verbs = [...code.matchAll(/["'](POST|PUT|PATCH|DELETE)["']/gi)].map((m) => m[1].toUpperCase());
  if (verbs.length !== 1 || verbs[0] !== "POST") hits.push(`${name}: the submit module must name exactly one write verb, a POST (found ${verbs.join(",") || "none"})`);
  const methods = [...code.matchAll(/\bmethod\s*:\s*["']([A-Z]+)["']/g)].map((m) => m[1]);
  if (methods.filter((x) => x !== "GET").join(",") !== "POST" || /\bmethod\s*[:=](?!=)\s*[^"'\s]/.test(code)) hits.push(`${name}: methods must be literal GETs and exactly one literal POST`);
  if (code.split(SUBMIT_FETCH).length !== 2) hits.push(`${name}: exactly one network line (${SUBMIT_FETCH})`);
  if (/(?:^|[^A-Za-z0-9_$])fetch\b/.test(code.split(SUBMIT_FETCH).join(""))) hits.push(`${name}: a reference to fetch outside the one network line`);
  const routes = [...code.matchAll(/["'](\/[A-Za-z0-9_\/-]+)["']/g)].map((m) => m[1]);
  for (const r of routes) if (!SUBMIT_ROUTES.includes(r)) hits.push(`${name}: a route outside the submit module's list: ${r}`);
  if (!code.includes('"/api/submit-lineup"') || !code.includes('"Idempotency-Key": key')) hits.push(`${name}: the POST must go to /api/submit-lineup with an Idempotency-Key`);
  return hits;
}

// The Test target's policy: identical except that the page may talk only to the TEST worker.
export const TEST_CSP = EXPECTED_CSP.replace("connect-src " + PROD_WORKER + " 'self';", "connect-src " + TEST_WORKER + " 'self';");
// The response headers the page may set (names, and the one content-policy value), exactly as reviewed.
export const ALLOWED_HEADERS = ["cache-control", "x-content-type-options", "referrer-policy", "x-robots-tag", "x-frame-options", "content-security-policy", "permissions-policy"];

function scanHtml(name, text, expectedCsp = EXPECTED_CSP) {
  const hits = []; const h = text.replace(/<!--[\s\S]*?-->/g, "");
  const bad = [
    [/<form\b/i, "a form"], [/<iframe\b/i, "an iframe"], [/<(?:object|embed|applet|frame|frameset)\b/i, "an embedded object"],
    [/<img\b/i, "an image tag (images are loaded by the page's code, under the content policy)"], [/<base\b/i, "a base tag"],
    [/<style\b/i, "an inline style block"], [/\sstyle\s*=/i, "an inline style"], [/\son[a-z]+\s*=/i, "an event handler"],
    [/http-equiv\s*=\s*["']?refresh/i, "a refresh"],
    [/<script(?![^>]*\ssrc\s*=)[^>]*>/i, "an inline script"],
    [/\s(?:src|href|action|formaction|data|ping|poster|srcset)\s*=\s*["']?\s*(?:[a-z][a-z0-9+.-]*:|\/\/)/i, "an absolute or protocol-relative address"],
  ];
  for (const [re, what] of bad) if (re.test(h)) hits.push(`${name}: page: ${what}`);
  const csp = /http-equiv\s*=\s*"Content-Security-Policy"\s+content\s*=\s*"([^"]*)"/i.exec(h);
  if (!csp) hits.push(`${name}: page: no content policy`);
  else if (csp[1] !== expectedCsp) hits.push(`${name}: page: the content policy is not the reviewed one`);
  return hits;
}
function scanCss(name, text) {
  const t = stripComments(text); const hits = [];
  for (const [re, what] of [[/@import/i, "@import"], [/url\s*\(/i, "url()"], [/expression\s*\(/i, "expression()"], [/behavior\s*:/i, "behavior"], [/javascript:/i, "javascript:"]]) if (re.test(t)) hits.push(`${name}: style: ${what}`);
  return hits;
}
function scanHeaders(name, text) {
  const hits = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim(); if (!line || line.startsWith("#") || line.startsWith("/")) continue;
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (!m || !ALLOWED_HEADERS.includes(m[1].toLowerCase())) { hits.push(`${name}: header not on the reviewed list: ${line.slice(0, 40)}`); continue; }
    if (m[1].toLowerCase() === "content-security-policy" && m[2].trim() !== "frame-ancestors 'none'") hits.push(`${name}: the header content policy is not the reviewed one`);
  }
  return hits;
}

export function scanWriteCode(name, text, expectedCsp = EXPECTED_CSP) {
  const hits = [];
  if (/(?:^|[\/_.\-])(?:submit|write|post|put|delete|save|upload|send|xhr|beacon|form|sync)(?:[\/_.\-]|$)/i.test(name)) hits.push(`${name}: the file name says it writes or sends (a Preview file must not)`);
  if (name.endsWith(".html")) return hits.concat(scanHtml(name, text, expectedCsp));
  if (name.endsWith(".css")) return hits.concat(scanCss(name, text));
  if (name === "_headers") return hits.concat(scanHeaders(name, text));
  if (!name.endsWith(".js")) return hits;
  let code = stripComments(text);
  for (const [re, what] of WRITE_PATTERNS) {
    if (re.test(code)) hits.push(`${name}: write code: ${what}`);
  }
  if (!SRC_ASSIGN_FILES.includes(name) && /\.\s*(?:src|href|action|formAction|srcset)\s*=(?!=)/.test(code)) hits.push(`${name}: write code: assigning a loading property from script`);
  if (SANCTIONED_FETCH[name]) code = code.split(SANCTIONED_FETCH[name]).join("");
  if (/(?:^|[^A-Za-z0-9_$])fetch\b/.test(code)) hits.push(`${name}: network code: a reference to fetch (the page has one sanctioned line, in app.js; everything else goes through the loader)`);
  return hits;
}

// The one canonical artifact digest: SHA-256 over "<path>\n<sha256>\n" for each file in allowlist order.
// build.mjs writes it and deploy_preview.mjs recomputes it from the verified files; both must use this function.
export function digestOf(entries) {
  return crypto.createHash("sha256").update(entries.map((x) => `${x.path}\n${x.sha256}\n`).join("")).digest("hex");
}

// What the repository says right now: the commit at HEAD and whether anything is uncommitted (tracked changes or untracked files).
// `cwd` is only passed by tests, to try it on a throwaway repository.
export function gitState(cwd = ROOT) {
  const env = { ...process.env }; delete env.GIT_DIR; delete env.GIT_WORK_TREE; delete env.GIT_INDEX_FILE;
  const run = (args) => execFileSync("git", args, { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  return { commit: run(["rev-parse", "HEAD"]).trim(), dirty: run(["status", "--porcelain"]).trim() !== "" };
}

function listSrc(dir, base = dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listSrc(p, base));
    else out.push(path.relative(base, p).split(path.sep).join("/"));
  }
  return out.sort();
}

const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

// The pins: the SHA-256 of each shared module as reviewed. `sharedDir` and `lockPath` are only passed by tests.
export function readLock(lockPath = LOCK) {
  try { return JSON.parse(fs.readFileSync(lockPath, "utf8")); } catch (e) { return null; }
}
export function computeLock(sharedDir = SHARED_DIR) {
  const files = {}, derived = {}, xd = xfpDerive(xfpDirFor(sharedDir));
  if (!xd.r.ok && Object.keys(xd.sources).length) throw new Error("cannot derive " + XFP_OUT + ": " + xd.r.why);   // no weekly files at all: no pin (a Test build then refuses)
  for (const n of SHARED) files[n] = sha(fs.readFileSync(path.join(sharedDir, n)));
  for (const d of DERIVED) {
    const r = d.derive(fs.readFileSync(derivedSrc(d, sharedDir), "utf8"));
    if (!r.ok) throw new Error(`cannot derive ${d.out} from ${derivedLabel(d)}: ${r.why}`);
    derived[d.name] = { source: sha(fs.readFileSync(derivedSrc(d, sharedDir))), output: sha(Buffer.from(r.text, "utf8")) };
  }
  return { note: "SHA-256 of each shared module as reviewed, and, for each derived copy, of the classic source and of the derived result. If a classic-app change touches one, review whether the beta may take it, then run: node apps/mobile2027/scripts/build.mjs --write-lock", from: "site/shared", files, derived,
    xfp: xd.r.ok ? { from: "site/wire/data", season: XFP_SEASON, sources: xd.sources, output: sha(Buffer.from(xd.r.text, "utf8")) } : null };
}

// `srcDir`, `git`, `sharedDir` and `lockPath` are only passed by tests, to prove the build refuses a missing file, an extra
// file, a secret, write code, a changed shared module, a wrong mode and a dirty tree.
// `opts.dev` makes a LOCAL working copy to look at while editing (the page needs the shared files next to it, which a plain
// folder server cannot give). It skips only the clean-tree check, and its manifest carries `dev: true`, which the deploy
// script does not accept: a dev build can be opened on this machine and cannot be deployed.
export function build(outDir, srcDir = SRC, git = gitState, sharedDir = SHARED_DIR, lockPath = LOCK, opts = {}) {
  const problems = [];
  let state = null;
  try { state = git(); } catch (e) { problems.push("could not read the git state, so the build cannot name its source commit: " + e.message); }
  if (state && !/^[0-9a-f]{40}$/.test(state.commit)) problems.push("the source commit is not a full 40-character git commit id");
  if (state && state.dirty && !opts.dev) problems.push("the git working tree has uncommitted changes: commit them first, so the build names the commit it came from");
  const test = opts.target === TEST_MODE, beta = opts.target === BETA_MODE, live = test || beta;   // live: the Test or the Beta target
  const review = beta && !!opts.review;   // the Beta review copy (view only)
  if (opts.review && !beta) problems.push("--review is only for the Beta target");
  if (opts.target && !live) problems.push(`unknown build target "${opts.target}"`);
  const present = listSrc(srcDir);
  for (const f of FILES) if (!present.includes(f)) problems.push(`missing from src/: ${f}`);
  for (const f of present) if (!FILES.includes(f) && !TEST_FILES.includes(f)) problems.push(`not on the allowlist (add it to FILES on purpose, or remove it): ${f}`);
  for (const f of TEST_FILES) if (!present.includes(f)) problems.push(`missing from src/: ${f}`);
  const files = [];
  for (const f of FILES) {
    if (!present.includes(f)) continue;
    if (live && TEST_OMIT.includes(f)) continue;
    let buf = fs.readFileSync(path.join(srcDir, f));
    let text = buf.toString("utf8");
    if (live) {
      const e = applyTestEdits(f, text, test ? TEST_EDITS : BETA_EDITS);
      problems.push(...e.problems);
      text = e.text;
      // R33 (Keith 2026-12-02, "correct build stamp"): About › Build names the target and the source commit, never the Preview's "preview0.2"
      if (f === "config.js" && state && state.commit) {
        const st = applyTestEdits(f, text, { "config.js": [['build: "preview0.2"', 'build: "' + (test ? "test" : review ? "beta-review" : "beta") + " " + state.commit.slice(0, 8) + '"']] });
        problems.push(...st.problems); text = st.text;
      }
      // #1572 review (Keith 2026-12-02): the Beta REVIEW copy only (--beta --review): the whole page is view only; separate from the live Beta config
      if (review) { const rv = applyTestEdits(f, text, REVIEW_EDITS); problems.push(...rv.problems); text = rv.text; }
      buf = Buffer.from(text, "utf8");
      if (test && (text.includes("74598") || text.includes(PROD_WORKER))) problems.push(`${f}: the test build still names the production league or worker`);
      if (beta && (text.includes(TEST_WORKER) || text.includes('"' + TEST_LEAGUE + '"'))) problems.push(`${f}: the beta build names the test league or worker`);
    }
    problems.push(...scan(f, text), ...scanWriteCode(f, text, test ? TEST_CSP : EXPECTED_CSP));
    files.push({ path: f, bytes: buf.length, sha256: sha(buf), buf });
  }
  if (live) for (const f of TEST_FILES) {
    if (!present.includes(f)) continue;
    const buf = fs.readFileSync(path.join(srcDir, f)), text = buf.toString("utf8");
    if (test && (text.includes("74598") || text.includes(PROD_WORKER))) problems.push(`${f}: the test build still names the production league or worker`);
    if (beta && text.includes(TEST_WORKER)) problems.push(`${f}: the beta build names the test worker`);
    problems.push(...scan(f, text), ...(f === SUBMIT_FILE ? scanSubmit(f, text) : scanWriteCode(f, text, test ? TEST_CSP : EXPECTED_CSP)));
    files.push({ path: f, bytes: buf.length, sha256: sha(buf), buf });
  }
  const lock = readLock(lockPath);
  if (!lock || !lock.files) problems.push("shared.lock.json is missing or unreadable: run build.mjs --write-lock after reviewing the shared modules");
  for (const n of SHARED) {
    const p = path.join(sharedDir, n);
    if (!fs.existsSync(p)) { problems.push(`missing shared module: site/shared/${n}`); continue; }
    const buf = fs.readFileSync(p);
    const text = buf.toString("utf8");
    problems.push(...scan(sharedOut(n), text), ...scanWriteCode(sharedOut(n), text));
    if (test && (text.includes("74598") || text.includes(PROD_WORKER))) problems.push(`${sharedOut(n)}: the test build would publish a shared module that names the production league or worker`);
    if (lock && lock.files && lock.files[n] !== sha(buf)) problems.push(`shared module changed since it was pinned: site/shared/${n}. Review the change, then run build.mjs --write-lock.`);
    files.push({ path: sharedOut(n), bytes: buf.length, sha256: sha(buf), buf });
  }
  if (lock && lock.files) for (const n of Object.keys(lock.files)) if (!SHARED.includes(n)) problems.push(`shared.lock.json pins a module that is not on the SHARED list: ${n}`);
  for (const d of DERIVED) {
    const p = derivedSrc(d, sharedDir);
    if (!fs.existsSync(p)) { problems.push(`missing shared module: ${derivedLabel(d)}`); continue; }
    const srcBuf = fs.readFileSync(p);
    const pin = lock && lock.derived && lock.derived[d.name];
    if (!pin) { problems.push(`shared.lock.json has no pin for the derived copy of ${d.name}: review it, then run build.mjs --write-lock`); continue; }
    if (pin.source !== sha(srcBuf)) { problems.push(`shared module changed since it was pinned: ${derivedLabel(d)} (the beta derives ${d.out} from it). Review the change, then run build.mjs --write-lock.`); continue; }
    const r = d.derive(srcBuf.toString("utf8"));
    if (!r.ok) { problems.push(`cannot derive ${d.out} from ${derivedLabel(d)}: ${r.why}`); continue; }
    const buf = Buffer.from(r.text, "utf8");
    if (pin.output !== sha(buf)) { problems.push(`the derived copy ${d.out} does not match its pin (the extraction changed)`); continue; }
    problems.push(...scan(derivedOut(d), r.text), ...scanWriteCode(derivedOut(d), r.text));
    files.push({ path: derivedOut(d), bytes: buf.length, sha256: sha(buf), buf });
  }
  if (lock && lock.derived) for (const n of Object.keys(lock.derived)) if (!DERIVED.some((d) => d.name === n)) problems.push(`shared.lock.json pins a derived copy that is not on the DERIVED list: ${n}`);
  // xFP (#1283): the Test target only. Every weekly source must match its pin (no file added, changed or removed since the review) and so must the result.
  if (test) {
    const xd = xfpDerive(opts.xfpDir || xfpDirFor(sharedDir)), pin = lock && lock.xfp;
    if (!pin || !pin.sources) problems.push("shared.lock.json has no pin for the xFP weekly files: review them, then run build.mjs --write-lock");
    else if (JSON.stringify(Object.keys(pin.sources).sort()) !== JSON.stringify(Object.keys(xd.sources).sort()) || Object.keys(xd.sources).some((n) => pin.sources[n] !== xd.sources[n])) problems.push("the xFP weekly files changed since they were pinned (a week added, changed or removed). Review them, then run build.mjs --write-lock.");
    else if (!xd.r.ok) problems.push("cannot derive " + XFP_OUT + ": " + xd.r.why);
    else {
      const buf = Buffer.from(xd.r.text, "utf8");
      if (pin.output !== sha(buf)) problems.push("the derived copy " + XFP_OUT + " does not match its pin (the extraction changed)");
      else { problems.push(...scan(XFP_OUT, xd.r.text), ...scanWriteCode(XFP_OUT, xd.r.text)); files.push({ path: XFP_OUT, bytes: buf.length, sha256: sha(buf), buf }); }
    }
  }
  // the page's own configuration names the mode; it must be the one mode this build makes
  const cfg = files.find((x) => x.path === "config.js");
  const m = cfg ? /\bmode\s*:\s*"([a-z]+)"/.exec(cfg.buf.toString("utf8")) : null;
  if (!m) problems.push("config.js does not name a build mode");
  else if (m[1] !== (test ? TEST_MODE : beta ? BETA_MODE : MODE)) problems.push(`config.js says mode "${m[1]}", but this build only makes "${test ? TEST_MODE : beta ? BETA_MODE : MODE}"`);
  if (problems.length) return { ok: false, problems };
  const digest = digestOf(files);
  const manifest = { build: test ? "test" : review ? "beta-review" : beta ? "beta" : "preview0", mode: test ? TEST_MODE : beta ? BETA_MODE : MODE, source: { commit: state.commit }, digest, files: files.map(({ path: p, bytes, sha256 }) => ({ path: p, bytes, sha256 })) };
  if (opts.dev) manifest.dev = true; // not accepted by deploy_preview.mjs
  let written = files;
  if (opts.bundle) {
    const b = makeBundle(files);
    if (!b.ok) return { ok: false, problems: b.problems };
    written = b.files.map((x) => x.path === "_headers" ? Object.assign({}, x, { buf: Buffer.from(x.buf.toString("utf8").replace(/\n*$/, "\n") + BUNDLE_HEADERS, "utf8") }) : x);
    manifest.bundle = { version: b.version, path: b.dir + "app.js", sha256: b.files[1].sha256, of: b.of, css: b.css.map((p) => b.dir + p) };
  }
  fs.rmSync(outDir, { recursive: true, force: true });
  for (const x of written) {
    const dest = path.join(outDir, x.path);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, x.buf);
  }
  fs.writeFileSync(path.join(outDir, "build-manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  return { ok: true, digest, manifest, outDir };
}

// Fix A (Keith 2026-11-28 "Fix a"; ruled 11-28 on #1537: "one versioned file", required before production). Measured 11-28 on the test site:
// the page loads 42 scripts and the phone asks the server about each one on every open (about 1.7-2.4 s before the app can start its first read).
// --bundle writes the SAME reviewed bytes as one file under a versioned folder (v/<version>/app.js, plus the style sheets there), which the host may
// let the phone keep for a year (the folder name changes whenever a byte does), and an index.html that loads only that file. Nothing is
// transformed: the bundle is each script, in the page's own order, byte for byte, between marker comments (and a ";" so no two files run
// together); unbundle() splits it back and checks every segment against the reviewed file's SHA-256 before anything is written.
export const BUNDLE_DIR = "v";
const MARK = (p, h, n) => "\n;/*@@UPS2027 " + p + " sha256:" + h + " bytes:" + n + "@@*/\n";
export function makeBundle(files) {
  const idx = files.find((x) => x.path === "index.html");
  if (!idx) return { ok: false, problems: ["no index.html to bundle"] };
  const html = idx.buf.toString("utf8");
  const srcs = [...html.matchAll(/<script src="([^"]+)"><\/script>\n?/g)].map((m) => m[1]);
  const csss = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => m[1]);
  const byPath = Object.fromEntries(files.map((x) => [x.path, x]));
  const problems = [];
  for (const p of srcs.concat(csss)) if (!byPath[p]) problems.push(`index.html loads ${p}, which is not in the build`);
  if (!srcs.length) problems.push("index.html loads no script");
  if (problems.length) return { ok: false, problems };
  const js = "/* UPS 2027: the page's scripts in its own order, byte for byte (apps/mobile2027/scripts/build.mjs makeBundle) */" +
    srcs.map((p) => MARK(p, byPath[p].sha256, byPath[p].bytes) + byPath[p].buf.toString("utf8")).join("") + "\n";
  const back = unbundle(js);
  if (back.length !== srcs.length || back.some((b, i) => b.path !== srcs[i] || sha(Buffer.from(b.text, "utf8")) !== byPath[srcs[i]].sha256)) return { ok: false, problems: ["the bundle does not split back into the reviewed files"] };
  const version = crypto.createHash("sha256").update(js).update(csss.map((p) => byPath[p].buf.toString("utf8")).join("\n")).digest("hex").slice(0, 12);
  const dir = BUNDLE_DIR + "/" + version + "/";
  let out = html.replace(/<script src="[^"]+"><\/script>\n?/g, "");
  out = out.replace(/<link rel="stylesheet" href="([^"]+)">/g, (m, p) => '<link rel="stylesheet" href="' + dir + p + '">');
  out = out.replace("</body>", '<script src="' + dir + 'app.js"></script>\n</body>');
  if (out.indexOf('<script src="' + dir + 'app.js"></script>') < 0) return { ok: false, problems: ["index.html has no </body> to load the bundle before"] };
  const add = (p, buf) => ({ path: p, bytes: buf.length, sha256: sha(buf), buf });
  const outFiles = [add("index.html", Buffer.from(out, "utf8")), add(dir + "app.js", Buffer.from(js, "utf8"))].concat(csss.map((p) => add(dir + p, byPath[p].buf)));
  const keep = files.filter((x) => x.path !== "index.html" && srcs.indexOf(x.path) < 0 && csss.indexOf(x.path) < 0);
  return { ok: true, version, dir, files: outFiles.concat(keep), of: srcs.map((p) => ({ path: p, sha256: byPath[p].sha256 })), css: csss };
}
// The bundle back into its files: [{ path, sha256, text }] in order (the marker's own hash, and the exact bytes between markers).
export function unbundle(js) {
  const re = /\n;\/\*@@UPS2027 (\S+) sha256:([0-9a-f]{64}) bytes:(\d+)@@\*\/\n/g, out = [];
  let m, last = null;
  while ((m = re.exec(js))) { if (last) last.text = js.slice(last.from, m.index); last = { path: m[1], sha256: m[2], from: re.lastIndex }; out.push(last); }
  if (last) last.text = js.slice(last.from, js.length - 1);
  return out.map((x) => ({ path: x.path, sha256: x.sha256, text: x.text }));
}
// The host may keep a versioned bundle for a year; the page itself is always asked again.
// Pages applies every matching rule, so the folder also gets the page's "/*" no-cache: the header reads "no-cache, public, max-age=31536000,
// immutable" and the phone re-checks the bundle on each open (site review C-01). Do NOT detach that no-cache ("! Cache-Control"): tried 12-04
// on a preview, a missing v/ file is answered with index.html (200, text/html) under the same rule, and a phone that asks during a deploy keeps
// that page as its app.js for a year (seen: the preview stayed blank after reload). no-cache makes the phone check again, so it recovers.
export const BUNDLE_HEADERS = "/" + BUNDLE_DIR + "/*\n  Cache-Control: public, max-age=31536000, immutable\n";

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--write-lock")) {
    fs.writeFileSync(LOCK, JSON.stringify(computeLock(), null, 2) + "\n");
    console.log("Pinned " + SHARED.length + " shared modules in " + path.relative(process.cwd(), LOCK));
  } else {
    const dev = process.argv.includes("--dev");
    const target = process.argv.includes("--test") ? TEST_MODE : process.argv.includes("--beta") ? BETA_MODE : undefined;   // --test: the Test target (TEST_EDITS); --beta: the Beta target (BETA_EDITS)
    const out = path.resolve(process.argv.slice(2).find((a) => !a.startsWith("--")) || path.join(ROOT, target ? (dev ? "dist-" + target + "-dev" : "dist-" + target) : (dev ? "dist-dev" : "dist")));
    const r = build(out, SRC, gitState, SHARED_DIR, LOCK, { dev, target, bundle: process.argv.includes("--bundle"), review: process.argv.includes("--review") });   // --review: the Beta review copy (view only)   // --bundle: fix A (one versioned file)
    if (!r.ok) { console.error("Build refused:\n  " + r.problems.join("\n  ")); process.exit(1); }
    console.log(`Built ${r.manifest.files.length} files (mode ${r.manifest.mode}) into ${out}\nsource commit ${r.manifest.source.commit}\nartifact digest ${r.digest}`);
  }
}
