// A test can never reach the real league, however it is started: `node tests/x.test.mjs` has the same network block as
// the safe runner, because every test that loads worker code loads the block itself.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test, run, t } from "./fixtures/mini_test.mjs";

const ROOT = new URL("..", import.meta.url).pathname, GUARD = "scripts/safe_tests/guards/no_network.mjs";
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
// Everything a file loads by relative path, directly or through its fixtures.
function reaches(file, seen = new Set()) {
  if (seen.has(file) || !fs.existsSync(path.join(ROOT, file))) return seen;
  seen.add(file);
  if (file.startsWith("worker/src/") || file === GUARD) return seen;
  for (const m of read(file).matchAll(/(?:from|import|require)\s*\(?\s*["'`](\.{1,2}\/[^"'`?]+)|new URL\(\s*["'`](\.{1,2}\/[^"'`?]+\.m?js)["'`]/g)) reaches(path.join(path.dirname(file), m[1] || m[2]), seen);
  return seen;
}

test("every Node test that loads worker code blocks the network itself", async () => {
  const tests = fs.readdirSync(path.join(ROOT, "tests")).filter((f) => /(\.test\.mjs|_test\.js)$/.test(f)).map((f) => `tests/${f}`);
  const loads = tests.map((f) => [f, [...reaches(f)]]).filter(([f, r]) => r.some((x) => x.startsWith("worker/src/")) || /worker\/src/.test(read(f)));   // imported, or read as text and run
  t.ok(loads.length > 150, `${loads.length} found`);
  t.deepEqual(loads.filter(([, r]) => !r.includes(GUARD)).map(([f]) => f), [], "these load worker code without the block: import ../scripts/safe_tests/guards/no_network.mjs");
});

test("started directly, with no runner: MFL, the live worker and Discord can't be reached; this computer can", async () => {
  const say = `import "./tests/fixtures/mini_test.mjs"; for (const u of ["https://www48.myfantasyleague.com/2025/import?TYPE=salaries&L=74598", "https://api.myfantasyleague.com/2026/export?TYPE=league&L=74598", "https://upsmflproduction.keith-creelman.workers.dev/", "https://discord.com/api"]) { try { await fetch(u, { method: "HEAD" }); console.log("REACHED"); } catch (e) { console.log(e.code || (e.cause && e.cause.code)); } }`;
  const out = execFileSync(process.execPath, ["--input-type=module", "-e", say], { cwd: ROOT, encoding: "utf8", env: { PATH: process.env.PATH }, stdio: ["ignore", "pipe", "ignore"] });
  t.deepEqual(out.trim().split("\n"), Array(4).fill("ESAFETESTS_NETWORK_BLOCKED"));
});

test("the Python code that writes to MFL refuses inside a test", async () => {
  for (const f of ["pipelines/etl/scripts/mfl_write_client.py", "scripts/ci_restore_salaries.py"]) t.match(read(f), /startswith\("test_"\) or "unittest" in \(sys\.argv\[0\] or ""\) or "pytest" in sys\.modules:\n\s+raise RuntimeError\("refused: a test tried to write to the real UPS league"\)/);
  const py = "import sys; sys.argv=['x/test_a.py']; sys.path.insert(0,'pipelines/etl/scripts'); import mfl_write_client as m\ntry:\n    m._post('salaries', {})\n    print('SENT')\nexcept RuntimeError as e:\n    print(e)";
  for (const argv of ["x/test_a.py", "python3 -m unittest"]) t.match(execFileSync("python3", ["-c", py.replace("x/test_a.py", argv)], { cwd: ROOT, encoding: "utf8" }), /^refused: a test tried/);
  t.match(execFileSync("python3", ["-c", py.replace("x/test_a.py", "x/pick.py")], { cwd: ROOT, encoding: "utf8" }), /^refused: salaries go through the worker/, "outside a test, contracts still can't go this way");
});

await run("tests_stay_offline");
