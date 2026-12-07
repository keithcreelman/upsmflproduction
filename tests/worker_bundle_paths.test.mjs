// #1569: every file the Worker bundles is covered by Deploy worker's push paths (scripts/check_worker_bundle_paths.mjs).
//   node tests/worker_bundle_paths.test.mjs
// The checker reads the dependency graph from the build itself (esbuild's metafile from wrangler's local dry-run build), so this
// test runs offline on RECORDED builds: tests/fixtures/worker_bundle_paths/<case>/ holds each case's sources and the metafile that
// the pinned build tool wrote for them (4.90.0, the version worker/package-lock.json pins), with no credentials. The cases include every false pass found in review (#1570): a require() from a .cjs loader, a .ts sibling picked
// over a .js one for an extensionless import, an import after a division of an object literal, and a worker file excluded by a
// `!` filter. Hand-written metafiles cover the fail-closed paths a real build rarely produces.
// The real repository is checked by .github/workflows/check-worker-bundle-paths.yml, which builds it on every pull request.
// This file must stay runnable by the safe suite: its own last test proves the suite's tripwire finds nothing in it.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
import * as C from "../scripts/check_worker_bundle_paths.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FX = path.join(HERE, "fixtures", "worker_bundle_paths");
const sha1 = (s) => crypto.createHash("sha1").update(s).digest("hex");

// a throwaway copy of one recorded case (or an empty repository), with a Deploy worker workflow listing `paths`
function repo(kase, paths, extra) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "wbp-"));
  if (kase) fs.cpSync(path.join(FX, kase), d, { recursive: true });
  const files = Object.assign({ ".github/workflows/deploy-worker.yml": "on:\n  push:\n    branches: [main]\n    paths:\n" + paths.map((p) => '      - "' + p + '"\n').join("") }, extra || {});
  if (!kase) files["worker/wrangler.toml"] = 'name = "w"\nmain = "src/index.js"\n';
  for (const [f, body] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), body); }
  return d;
}
const checkCase = (kase, paths) => { const d = repo(kase, paths); return C.check({ root: d, metafile: path.join(d, "meta.json") }); };
const problems = (r) => r.problems.join(" | ");

test("recorded build: shared files, a file they import, and a wrangler Text module are all bundle inputs; uncovered ones fail, covered ones pass, no worker/** edit needed", () => {
  const r = checkCase("shared", ["worker/**"]);
  t.deepEqual(r.inputs, ["docs/ctx.md", "site/shared/helper.js", "site/shared/rules.js", "worker/src/index.js", "worker/src/lib.js"]);
  t.equal(r.ok, false); t.equal(r.problems.filter((p) => /is bundled into the Worker but/.test(p)).length, 3, "docs/ctx.md, helper.js and rules.js reported");
  t.match(problems(r), /docs\/ctx\.md is bundled/, "the Text module is mapped back to its file by name and content");
  t.ok(checkCase("shared", ["worker/**", "docs/ctx.md", "site/shared/rules.js", "site/shared/helper.js"]).ok);
  t.ok(checkCase("shared", ["worker/**", "docs/*.md", "site/shared/**"]).ok, "globs cover them too");
});

test("recorded build (#1570 round 2): index.js -> loader.cjs -> require('../../site/shared/rules.js') with only worker/** covered fails", () => {
  const r = checkCase("cjs", ["worker/**"]);
  t.equal(r.ok, false); t.ok(r.inputs.includes("worker/src/loader.cjs")); t.deepEqual(r.external, ["site/shared/rules.js"]);
  t.match(problems(r), /site\/shared\/rules\.js is bundled into the Worker but/);
  t.ok(checkCase("cjs", ["worker/**", "site/shared/rules.js"]).ok);
});

test("recorded build (#1570 round 3): './loader' with loader.js AND loader.ts beside it resolves the way wrangler builds it (loader.ts), so rules.js is found", () => {
  const r = checkCase("mixed", ["worker/**"]);
  t.ok(r.inputs.includes("worker/src/loader.ts"), "the .ts sibling is the one bundled"); t.ok(!r.inputs.includes("worker/src/loader.js"), "the .js sibling is not");
  t.equal(r.ok, false); t.deepEqual(r.external, ["site/shared/rules.js"]); t.match(problems(r), /site\/shared\/rules\.js is bundled/);
  t.ok(checkCase("mixed", ["worker/**", "site/shared/rules.js"]).ok);
});

test("recorded build (#1570 round 3): `const ratio = {} / 2; import \"../../site/shared/rules.js\";` bundles rules.js and it is checked", () => {
  t.match(fs.readFileSync(path.join(FX, "division/worker/src/index.js"), "utf8"), /^const ratio = \{\} \/ 2; import "\.\.\/\.\.\/site\/shared\/rules\.js";/, "the fixture is the review's source");
  const r = checkCase("division", ["worker/**"]);
  t.equal(r.ok, false); t.deepEqual(r.external, ["site/shared/rules.js"]); t.equal(r.inputs.length, 2);
  t.ok(checkCase("division", ["worker/**", "site/shared/rules.js"]).ok);
});

test("recorded build (#1570 round 2): every input, inside worker/ too, against the ordered filter: worker/** then !worker/src/lib.js fails on lib.js only", () => {
  const all = ["worker/**", "docs/ctx.md", "site/shared/**"];
  const r = checkCase("shared", all.concat(["!worker/src/lib.js"]));
  t.equal(r.ok, false); t.match(problems(r), /worker\/src\/lib\.js is bundled into the Worker but/);
  t.doesNotMatch(problems(r), /worker\/src\/index\.js is bundled/); t.equal(r.problems.length, 1);
  const cfg = checkCase("shared", ["worker/src/**", "docs/ctx.md", "site/shared/**"]);
  t.match(problems(cfg), /worker\/wrangler\.toml is a Worker build input but/, "the config redeploys the Worker too");
});

// hand-written metafiles: the fail-closed paths
const meta = (inputs, externals) => JSON.stringify({ inputs: Object.fromEntries(inputs.map((k) => [k, { bytes: 1, imports: [] }])),
  outputs: { "out/index.js": { imports: (externals || []).map((p) => ({ path: p, kind: "import-statement", external: true })), inputs: {} } } });
function synthetic(m, files, paths) {
  const d = repo(null, paths || ["worker/**"], Object.assign({ "meta.json": m, "worker/src/index.js": "export default {};\n" }, files || {}));
  return C.check({ root: d, metafile: path.join(d, "meta.json") });
}

test("fails closed: no metafile, an unreadable one, one that isn't esbuild's, or one with no inputs", () => {
  t.match(problems(C.check({ root: repo(null, ["worker/**"]) })), /no --metafile/);
  t.match(problems(C.check({ root: repo(null, ["worker/**"]), metafile: "/nonexistent/meta.json" })), /can't be read/);
  t.match(problems(synthetic("{not json")), /can't be read/);
  t.match(problems(synthetic('{"inputs":{}}')), /not an esbuild metafile/);
  t.match(problems(synthetic(meta([]))), /lists no input files/);
});

test("fails closed: an input in a virtual namespace, outside the repository, or missing from the checkout", () => {
  t.match(problems(synthetic(meta(["src/index.js", "virtual:middleware"]))), /virtual namespace \("virtual:middleware"\)/);
  t.match(problems(synthetic(meta(["src/index.js", "<stdin>"]))), /virtual namespace/);
  t.match(problems(synthetic(meta(["src/index.js", "../../elsewhere/x.js"]))), /outside the repository/);
  t.match(problems(synthetic(meta(["src/index.js", "src/gone.js"]))), /worker\/src\/gone\.js: a bundle input that does not exist/);
  t.ok(synthetic(meta(["src/index.js"])).ok, "control");
});

test("fails closed: an external that is not a runtime module, and a module file that maps to no file or to two", () => {
  t.ok(synthetic(meta(["src/index.js"], ["node:crypto", "cloudflare:sockets", "__STATIC_CONTENT_MANIFEST"])).ok, "runtime modules are allowed");
  t.match(problems(synthetic(meta(["src/index.js"], ["some-package"]))), /not a runtime module or a wrangler module file \("some-package"\)/);
  const body = "# x\n";
  t.match(problems(synthetic(meta(["src/index.js"], ["./" + sha1("other") + "-a.md"]), { "docs/a.md": body })), /maps to 0 repository files/);
  const two = synthetic(meta(["src/index.js"], ["./" + sha1(body) + "-a.md"]), { "docs/a.md": body, "site/a.md": body }, ["worker/**", "docs/**", "site/**"]);
  t.match(problems(two), /maps to 2 repository files/, "ambiguous content: never guessed");
  const one = synthetic(meta(["src/index.js"], ["./" + sha1(body) + "-a.md"]), { "docs/a.md": body }, ["worker/**"]);
  t.match(problems(one), /docs\/a\.md is bundled into the Worker but/, "mapped, then checked like any input");
});

test("package code in the bundle: worker/package.json and package-lock.json must redeploy the Worker", () => {
  const files = { "worker/package.json": "{}", "worker/package-lock.json": "{}" };
  const r = synthetic(meta(["src/index.js", "node_modules/some-package/index.js"]), files, ["worker/src/**", "worker/wrangler.toml"]);
  t.equal(r.packages, true); t.match(problems(r), /worker\/package\.json is a Worker build input/); t.match(problems(r), /worker\/package-lock\.json is a Worker build input/);
  t.ok(synthetic(meta(["src/index.js", "node_modules/some-package/index.js"]), files, ["worker/**"]).ok);
  t.ok(synthetic(meta(["src/index.js"]), files, ["worker/src/**", "worker/wrangler.toml"]).ok, "no package code: the manifests are not required");
});

test("filter patterns: GitHub semantics (*, **, a leading ! excludes, the last match wins)", () => {
  const P = ["worker/**", "docs/league_context_v1.md", "site/shared/contract_windows.js"];
  t.ok(C.covered("worker/src/index.js", P)); t.ok(C.covered("site/shared/contract_windows.js", P));
  t.ok(!C.covered("site/shared/cap_math.js", P)); t.ok(!C.covered("docs/league_context_v2.md", P));
  t.ok(C.covered("site/shared/x.js", ["site/shared/*.js"])); t.ok(!C.covered("site/shared/a/x.js", ["site/shared/*.js"]), "* stops at a slash");
  t.ok(C.covered("site/a/b/x.js", ["site/**/x.js"])); t.ok(C.covered("site/x.js", ["site/**/x.js"]), "**/ can be empty");
  t.ok(!C.covered("site/shared/x.js", ["site/**", "!site/shared/**"]), "an exclusion after the match");
  t.ok(C.covered("site/shared/x.js", ["!site/shared/**", "site/**"]), "a later include wins");
  t.ok(!C.covered("site/shared/contract_windowsXjs", ["site/shared/contract_windows.js"]), "a dot is literal");
});

test("filter patterns (#1570 round 4): ? = zero or one of the preceding character, + = one or more of it, [ ] = one letter or digit, \\ escapes", () => {
  t.ok(C.covered("page.js", ["*.jsx?"])); t.ok(C.covered("page.jsx", ["*.jsx?"]), "the docs' own example");
  t.ok(!C.covered("page.jsy", ["*.jsx?"]), "? is not an arbitrary character"); t.ok(!C.covered("page.jsxx", ["*.jsx?"]));
  t.ok(C.covered("site/shared/rules.js", ["site/shared/rules?.js"]), "rules?.js matches rules.js (the s is optional)");
  t.ok(C.covered("site/shared/rule.js", ["site/shared/rules?.js"])); t.ok(!C.covered("site/shared/rulesX.js", ["site/shared/rules?.js"]));
  t.ok(C.covered("site/shared/rules.js", ["site/shared/rule+s.js"]), "rule+s.js matches rules.js (one or more e)");
  t.ok(C.covered("site/shared/ruleees.js", ["site/shared/rule+s.js"])); t.ok(!C.covered("site/shared/ruls.js", ["site/shared/rule+s.js"]));
  t.ok(!C.covered("site/shared/rule+s.js", ["site/shared/rule+s.js"]), "+ is not literal");
  t.ok(C.covered("Cat", ["[CB]at"])); t.ok(C.covered("200", ["[1-2]00"])); t.ok(!C.covered("300", ["[1-2]00"]));
  t.ok(C.covered("a?b+.js", ["a\\?b\\+.js"]), "an escaped ? and + are literal"); t.ok(!C.covered("ab.js", ["a\\?b\\+.js"]));
});

test("filter patterns (#1570 round 4): syntax the check cannot verify fails the check, never a guess", () => {
  for (const pat of ["docs/?.md", "?x", "site/*?.js", "site/**+", "a??.js", "a+?.js", "[^a].js", "[.]js", "[z-a].js", "[a-Z].js", "[ab", "a].js", "a{b,c}.js", "a(b).js", "a\\"]) {
    let msg = ""; try { C.filterRegExp(pat); } catch (e) { msg = e.message; }
    t.match(msg, /cannot verify/, pat + " is refused");
  }
  const r = checkCase("shared", ["worker/**", "docs/ctx.md", "site/shared/**", "!site/shared/*?.js"]);
  t.equal(r.ok, false); t.match(problems(r), /"site\/shared\/\*\?\.js" uses/, "an unverifiable pattern fails the whole check");
});

test("recorded build (#1570 round 4): the review's two exclusions, !site/shared/rules?.js and !site/shared/rule+s.js, exclude the bundled rules.js and fail", () => {
  t.ok(checkCase("cjs", ["worker/**", "site/shared/**"]).ok, "the control: site/shared/** covers it");
  for (const ex of ["!site/shared/rules?.js", "!site/shared/rule+s.js"]) {
    const r = checkCase("cjs", ["worker/**", "site/shared/**", ex]);
    t.equal(r.ok, false, ex + " fails"); t.match(problems(r), /site\/shared\/rules\.js is bundled into the Worker but/, ex + " names rules.js");
    t.equal(r.problems.length, 1, ex + ": only rules.js");
  }
});

test("workflow: on.push.paths read from a block or an inline list; anything it can't model fails closed", () => {
  const block = "name: x\n# a comment\non:\n  push:\n    branches: [main]\n    paths:\n      - \"worker/**\"   # src\n      - 'docs/a.md'\n  workflow_dispatch: {}\njobs: {}\n";
  t.deepEqual(C.pushPaths(block), { paths: ["worker/**", "docs/a.md"], problems: [] });
  t.deepEqual(C.pushPaths("on:\n  push:\n    paths: [\"worker/**\", site/x.js]\n").paths, ["worker/**", "site/x.js"]);
  t.match(C.pushPaths("on:\n  push:\n    paths-ignore:\n      - a\n    paths:\n      - worker/**\n").problems.join(" "), /paths-ignore/);
  t.match(C.pushPaths("on:\n  pull_request:\n").problems.join(" "), /no `on.push` block/);
  t.match(C.pushPaths("on: [push]\n").problems.join(" "), /no block-style `on:`/);
  t.match(C.pushPaths("on:\n  push:\n    branches: [main]\n").problems.join(" "), /has no `paths` filter/);
});

test("the repository's wiring: the shared contract file redeploys the Worker; the PR workflow builds with the pinned wrangler, no credentials, and checks", () => {
  const dw = C.pushPaths(fs.readFileSync(path.join(C.ROOT, ".github/workflows/deploy-worker.yml"), "utf8"));
  t.deepEqual(dw.problems, []); t.ok(dw.paths.includes("site/shared/contract_windows.js")); t.ok(dw.paths.includes("worker/**")); t.ok(dw.paths.includes("docs/league_context_v1.md"));
  const wf = fs.readFileSync(path.join(C.ROOT, ".github/workflows/check-worker-bundle-paths.yml"), "utf8");
  t.match(wf, /on:\n  pull_request:\n\npermissions:\n  contents: read\n/, "every pull request, read-only token");
  t.doesNotMatch(wf, /paths:/, "no path filter: a new import anywhere can open the gap");
  t.doesNotMatch(wf, /secrets\.|CLOUDFLARE|API_TOKEN/, "no credentials reach the build");
  t.match(wf, /npm ci/); t.match(wf, /--dry-run/); t.match(wf, /--metafile "\$RUNNER_TEMP\/worker-bundle\.json"/);
  t.match(wf, /node scripts\/check_worker_bundle_paths\.mjs --metafile "\$RUNNER_TEMP\/worker-bundle\.json"/);
});

test("this test file stays runnable: the safe suite's tripwire finds nothing in it, and the checker it runs spawns nothing", async () => {
  const R = await import("../scripts/safe_tests/run.mjs");
  t.deepEqual(R.tripwireText(fs.readFileSync(new URL(import.meta.url), "utf8")), []);
  const chk = fs.readFileSync(path.join(C.ROOT, "scripts/check_worker_bundle_paths.mjs"), "utf8");
  t.doesNotMatch(chk, /child_process|\bspawn(Sync)?\(|\bexecSync\(|\bexecFile(Sync)?\(|[^.\w]exec\(|\bfetch\(/, "the checker only reads files; the build runs in the workflow");
});

await run("worker_bundle_paths");
