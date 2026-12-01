// #1569: every file outside worker/ that the Worker bundles is covered by Deploy worker's push paths (scripts/check_worker_bundle_paths.mjs).
//   node tests/worker_bundle_paths.test.mjs
// Proven: the import scan reads code only (comments, strings, templates and regexes, including a regex inside a template's ${...},
// never produce or hide an import); GitHub filter matching; the workflow's push paths are read or the check fails closed; on fixture
// repositories an uncovered external file, an unresolvable import, a non-literal dynamic import and a scanner that loses sync each
// fail; require() is followed and TypeScript/JSX modules are refused (#1570 review: loader.cjs and loader.ts hid site/shared/rules.js);
// every bundle input, inside worker/ too, is checked against the ordered filter (an exclusion like !worker/src/lib.js fails); and the
// real repository passes with exactly the two external files wrangler bundles today. This file must stay runnable by the safe suite.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { t, test, run } from "./fixtures/mini_test.mjs";
import * as C from "../scripts/check_worker_bundle_paths.mjs";

const specs = (src) => C.importsOf(src).imports.map((x) => x.kind + ":" + x.spec);

test("scan: static, side-effect, export-from, multi-line and dynamic imports, with their lines", () => {
  const src = [
    'import a from "./a.js";',
    'import "./side.js";',
    'export { b } from "./b.js";',
    "import {",
    "  c,",
    '} from "./c.js";',
    'const m = await import("./d.js");',
    "export * from '../../site/shared/e.js';",
  ].join("\n");
  const r = C.importsOf(src);
  t.deepEqual(r.imports.map((x) => x.kind + ":" + x.spec + "@" + x.line),
    ["static:./a.js@1", "side-effect:./side.js@2", "static:./b.js@3", "static:./c.js@6", "dynamic:./d.js@7", "static:../../site/shared/e.js@8"]);
  t.equal(r.opaque.length, 0);
});

test("scan: comments, strings, templates and regexes never produce an import", () => {
  const src = [
    '// import "./no1.js";',
    '/* import x from "./no2.js"; */',
    'const s = "import y from \\"./no3.js\\"";',
    "const q = 'from \"./no4.js\"';",
    'const tpl = `import "./no5.js" ${1 + 1} from "./no6.js"`;',
    'const re = /import "\\.\\/no7\\.js"/g;',
    'const arr = Array.from("./no8.js");',
    'const o = { from: "./no9.js" };',
  ].join("\n");
  t.deepEqual(specs(src), [], "nothing here is an import");
});

test("scan: a regex with a quote inside a template's ${...} does not swallow the code after it (the bug found while building #1569)", () => {
  const src = [
    "const msg = `${name.replace(/['-]/g, \"\")} ${amt} id:${key}`;",
    "const n = 1 / 2; const r = /'/.test(x);",
    "const nested = `a ${`b ${/\"/.source}`} c`;",
    'const later = await import("./later.js");',
  ].join("\n");
  t.deepEqual(specs(src), ["dynamic:./later.js"], "the import after them is still read");
  t.equal(C.importsOf(src).imports[0].line, 4, "and its line is right");
});

test("scan: a dynamic import of anything but a string literal is reported, never guessed", () => {
  const r = C.importsOf('const m = await import(name);\nconst k = await import("./ok.js" + suffix);');
  t.equal(r.opaque.length, 2); t.deepEqual(r.opaque.map((x) => x.line), [1, 2]); t.equal(r.imports.length, 0);
});

test("filter patterns: GitHub semantics (*, **, ?, a leading ! excludes, the last match wins)", () => {
  const P = ["worker/**", "docs/league_context_v1.md", "site/shared/contract_windows.js"];
  t.ok(C.covered("worker/src/index.js", P)); t.ok(C.covered("site/shared/contract_windows.js", P));
  t.ok(!C.covered("site/shared/cap_math.js", P)); t.ok(!C.covered("docs/league_context_v2.md", P));
  t.ok(C.covered("site/shared/x.js", ["site/shared/*.js"])); t.ok(!C.covered("site/shared/a/x.js", ["site/shared/*.js"]), "* stops at a slash");
  t.ok(C.covered("site/a/b/x.js", ["site/**/x.js"])); t.ok(C.covered("site/x.js", ["site/**/x.js"]), "**/ can be empty");
  t.ok(!C.covered("site/shared/x.js", ["site/**", "!site/shared/**"]), "an exclusion after the match");
  t.ok(C.covered("site/shared/x.js", ["!site/shared/**", "site/**"]), "a later include wins");
  t.ok(C.covered("docs/a.md", ["docs/?.md"])); t.ok(!C.covered("docs/ab.md", ["docs/?.md"]));
  t.ok(!C.covered("site/shared/contract_windowsXjs", ["site/shared/contract_windows.js"]), "a dot is literal");
});

test("workflow: on.push.paths read from a block or an inline list; anything it can't model fails closed", () => {
  const block = "name: x\n# a comment\non:\n  push:\n    branches: [main]\n    paths:\n      - \"worker/**\"   # src\n      - 'docs/a.md'\n  workflow_dispatch: {}\njobs: {}\n";
  t.deepEqual(C.pushPaths(block), { paths: ["worker/**", "docs/a.md"], problems: [] });
  t.deepEqual(C.pushPaths("on:\n  push:\n    paths: [\"worker/**\", site/x.js]\n").paths, ["worker/**", "site/x.js"]);
  t.match(C.pushPaths("on:\n  push:\n    paths-ignore:\n      - a\n    paths:\n      - worker/**\n").problems.join(" "), /paths-ignore/);
  t.match(C.pushPaths("on:\n  pull_request:\n").problems.join(" "), /no `on.push` block/);
  t.match(C.pushPaths("on: [push]\n").problems.join(" "), /no block-style `on:`/);
  t.match(C.pushPaths("on:\n  push:\n    branches: [main]\n").problems.join(" "), /has no `paths` filter/);
  t.equal(C.wranglerMain('name = "w"\nmain = "src/index.js" # entry\n[vars]\nmain = "no"\n'), "src/index.js");
  t.equal(C.wranglerMain('[vars]\nmain = "src/x.js"\n'), null, "only a top-level main counts");
});

// a throwaway repository: worker/ with an entry, the workflow, and whatever files a case needs
function repo(files, paths) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "wbp-"));
  const all = Object.assign({ "worker/wrangler.toml": 'name = "w"\nmain = "src/index.js"\n',
    ".github/workflows/deploy-worker.yml": "on:\n  push:\n    branches: [main]\n    paths:\n" + paths.map((p) => '      - "' + p + '"\n').join("") }, files);
  for (const [f, body] of Object.entries(all)) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), body); }
  return d;
}
const SHARED = { "worker/src/index.js": 'import { w } from "./lib.js";\nimport text from "../../docs/ctx.md";\n', "worker/src/lib.js": 'export * from "../../site/shared/rules.js";\n',
  "site/shared/rules.js": 'import "./helper.js";\nexport const w = 1;\n', "site/shared/helper.js": "export const h = 1;\n", "docs/ctx.md": "# rules\n" };

test("fixture: a bundled shared file (and what it imports) outside the filter fails; adding them to paths passes, with no worker/** change", () => {
  const d = repo(SHARED, ["worker/**", "docs/ctx.md"]);
  const r = C.check({ root: d });
  t.equal(r.ok, false); t.deepEqual(r.external, ["docs/ctx.md", "site/shared/helper.js", "site/shared/rules.js"], "followed through the shared file's own import");
  t.equal(r.problems.filter((p) => /does not cover it/.test(p)).length, 2, "both shared files reported");
  const ok = C.check({ root: repo(SHARED, ["worker/**", "docs/ctx.md", "site/shared/rules.js", "site/shared/helper.js"]) });
  t.ok(ok.ok, ok.problems.join("; ")); t.equal(ok.bundled, 5);
  t.ok(C.check({ root: repo(SHARED, ["worker/**", "docs/*.md", "site/shared/**"]) }).ok, "globs cover them too");
  t.equal(C.check({ root: repo(SHARED, ["docs/ctx.md", "site/shared/**"]) }).ok, false, "the filter must cover worker/** itself");
});

test("fixture: an import that resolves to no file, or a non-literal dynamic import, fails closed", () => {
  const miss = C.check({ root: repo({ "worker/src/index.js": 'import "../../site/shared/gone.js";\n' }, ["worker/**"]) });
  t.equal(miss.ok, false); t.match(miss.problems.join(" "), /does not resolve to a file/);
  const dyn = C.check({ root: repo({ "worker/src/index.js": "const m = await import(name);\n" }, ["worker/**"]) });
  t.equal(dyn.ok, false); t.match(dyn.problems.join(" "), /not a string literal/);
  const bare = C.check({ root: repo({ "worker/src/index.js": 'import x from "node:crypto";\nimport y from "some-package";\n' }, ["worker/**"]) });
  t.ok(bare.ok, "runtime modules and packages live in the runtime or worker/node_modules (worker/**)"); t.deepEqual(bare.external, []);
});

test("desync guard: if the scanner misses an import a plain line pattern sees, the walk fails closed", () => {
  const d = repo(SHARED, ["worker/**", "docs/ctx.md", "site/shared/**"]);
  const blind = (src) => { const r = C.importsOf(src); return { imports: r.imports.filter((x) => !/rules/.test(x.spec)), opaque: r.opaque }; };
  const w = C.walkBundle(path.join(d, "worker/src/index.js"), blind);
  t.match(w.problems.join(" "), /looks like an import the scanner did not read/);
  t.ok(!w.files.some((f) => /rules\.js$/.test(f)), "the missed file is not silently assumed");
});

test("the real repository: wrangler.toml main, every relative import followed, and exactly the two files outside worker/ that wrangler bundles are covered", () => {
  const r = C.check();
  t.ok(r.ok, r.problems.join("\n"));
  // the same two outside files as wrangler's own local build listing of its inputs (PR #1570 evidence: 69 JS inputs + the Text module)
  t.deepEqual(r.external, ["docs/league_context_v1.md", "site/shared/contract_windows.js"]);
  t.ok(r.bundled >= 60, "the whole worker graph is walked (" + r.bundled + " files)");
  t.ok(r.paths.includes("site/shared/contract_windows.js"), "the shared file redeploys the Worker on its own");
  const wf = fs.readFileSync(path.join(C.ROOT, ".github/workflows/check-worker-bundle-paths.yml"), "utf8");
  t.match(wf, /on:\n  pull_request:\n/); t.match(wf, /node scripts\/check_worker_bundle_paths\.mjs/);
  t.doesNotMatch(wf, /paths:/, "runs on every pull request: a new import anywhere in worker/ can open the gap");
});

test("#1570 review: index.js -> loader.cjs -> require('../../site/shared/rules.js') with only worker/** covered fails, naming rules.js", () => {
  const files = { "worker/src/index.js": 'import "./loader.cjs";\n', "worker/src/loader.cjs": 'const r = require("../../site/shared/rules.js");\nmodule.exports = r;\n', "site/shared/rules.js": "exports.w = 1;\n" };
  const r = C.check({ root: repo(files, ["worker/**"]) });
  t.equal(r.ok, false, "never a successful verification"); t.deepEqual(r.external, ["site/shared/rules.js"], "the require is followed");
  t.match(r.problems.join(" "), /site\/shared\/rules\.js is bundled into the Worker but/);
  t.ok(C.check({ root: repo(files, ["worker/**", "site/shared/rules.js"]) }).ok, "covered: passes");
  t.deepEqual(specs('const a = require("./a.cjs");\nconst b = obj.require("./no.js");\nconst c = typeof require;\n'), ["require:./a.cjs"], "a method named require is not one");
  const opq = C.importsOf("const m = require(name);\nconst req = createRequire(import.meta.url);\n").opaque;
  t.deepEqual(opq.map((o) => o.line), [1, 2]); t.match(opq.map((o) => o.why).join(" "), /require\(\) whose argument.*createRequire/);
  t.equal(C.check({ root: repo({ "worker/src/index.js": "const m = require(name);\n" }, ["worker/**"]) }).ok, false, "a non-literal require fails closed");
});

test("#1570 review: index.js -> loader.ts -> import '../../site/shared/rules.js' with only worker/** covered fails: TypeScript and JSX are refused", () => {
  const files = { "worker/src/index.js": 'import { w } from "./loader.ts";\n', "worker/src/loader.ts": 'import { w } from "../../site/shared/rules.js";\nexport const v: number = w;\n', "site/shared/rules.js": "export const w = 1;\n" };
  for (const paths of [["worker/**"], ["worker/**", "site/shared/rules.js"]]) {
    const r = C.check({ root: repo(files, paths) });
    t.equal(r.ok, false, "refused even when rules.js happens to be covered: the .ts file's own imports were never read (" + paths.join(",") + ")");
    t.match(r.problems.join(" "), /worker\/src\/loader\.ts: an unsupported module type \(\.ts\)/);
  }
  const ext = C.check({ root: repo({ "worker/src/index.js": 'import "./loader";\n', "worker/src/loader.ts": "export {};\n" }, ["worker/**"]) });
  t.match(ext.problems.join(" "), /loader\.ts: an unsupported module type/, "an extensionless import that resolves to .ts is found and refused, not missed");
  const jsx = C.check({ root: repo({ "worker/src/index.js": 'import "./v.jsx";\n', "worker/src/v.jsx": "export {};\n" }, ["worker/**"]) });
  t.match(jsx.problems.join(" "), /unsupported module type \(\.jsx\)/);
  const data = C.check({ root: repo({ "worker/src/index.js": 'import d from "./d.json";\nimport t2 from "./t.txt";\n', "worker/src/d.json": "{}", "worker/src/t.txt": "x" }, ["worker/**"]) });
  t.ok(data.ok, "JSON and text modules load nothing: terminal, allowed " + data.problems.join(";"));
});

test("#1570 review: every discovered input is checked against the ordered filter, inside worker/ too (worker/** then !worker/src/lib.js fails)", () => {
  const files = { "worker/src/index.js": 'import { w } from "./lib.js";\n', "worker/src/lib.js": "export const w = 1;\n" };
  const r = C.check({ root: repo(files, ["worker/**", "!worker/src/lib.js"]) });
  t.equal(r.ok, false); t.match(r.problems.join(" "), /worker\/src\/lib\.js is bundled into the Worker but/);
  t.doesNotMatch(r.problems.join(" "), /worker\/src\/index\.js is bundled/, "only the excluded file is reported");
  t.ok(C.check({ root: repo(files, ["worker/**"]) }).ok);
  const cfg = C.check({ root: repo(files, ["worker/src/**"]) });
  t.match(cfg.problems.join(" "), /worker\/wrangler\.toml is a Worker build input but/, "the config redeploys the Worker too");
  const pkgFiles = Object.assign({}, files, { "worker/src/index.js": 'import lib from "some-package";\nimport "./lib.js";\n', "worker/package.json": "{}", "worker/package-lock.json": "{}" });
  const pkg = C.check({ root: repo(pkgFiles, ["worker/src/**", "worker/wrangler.toml"]) });
  t.match(pkg.problems.join(" "), /worker\/package\.json is a Worker build input/, "a bundled package: its manifests must redeploy the Worker");
  t.match(pkg.problems.join(" "), /worker\/package-lock\.json is a Worker build input/);
  t.ok(C.check({ root: repo(Object.assign({}, files, { "worker/src/index.js": 'import c from "node:crypto";\nimport "./lib.js";\n', "worker/package.json": "{}" }), ["worker/src/**", "worker/wrangler.toml"]) }).ok,
    "a runtime module needs no package manifest");
});

test("this test file stays runnable: the safe suite's tripwire finds nothing in it (it never invokes production tooling)", async () => {
  const R = await import("../scripts/safe_tests/run.mjs");
  t.deepEqual(R.tripwireText(fs.readFileSync(new URL(import.meta.url), "utf8")), []);
  t.deepEqual(R.tripwireText(fs.readFileSync(path.join(C.ROOT, "scripts/check_worker_bundle_paths.mjs"), "utf8")), [], "nor in the checker it runs");
});

await run("worker_bundle_paths");
