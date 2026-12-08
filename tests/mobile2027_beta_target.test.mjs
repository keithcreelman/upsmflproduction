// mobile2027 Beta target (Keith 2026-11-29: "publish this now as a live version on my production league BUT DONT REPLACE the old link", then
// "I want a site that can read/write"; hosting "Own address"). The same app and scans, pointed at the PRODUCTION league and worker with live
// data and the write module, without the recorded snapshot. It sends no Idempotency-Key header (the production worker's browser rules allow only
// Content-Type) and asks for none of the test-only routes until the production worker has them. The beta preview deploy refuses it.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(HERE, "..", "apps", "mobile2027");
const SRC = path.join(APP, "src");
const FIXSH = path.join(HERE, "fixtures/mobile2027/shared");
const FIXLOCK = path.join(os.tmpdir(), "m27-beta-target-lock-" + process.pid + ".json");
const B = await import(pathToFileURL(path.join(APP, "scripts/build.mjs")).href);
const D = await import(pathToFileURL(path.join(APP, "scripts/deploy_preview.mjs")).href);
fs.writeFileSync(FIXLOCK, JSON.stringify(B.computeLock(FIXSH), null, 2));
process.on("exit", () => { try { fs.rmSync(FIXLOCK, { force: true }); } catch (e) { /* ignore */ } });
const git = () => ({ commit: "b".repeat(40), dirty: false });
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "m27-bt-"));
const bld = (out, opts) => B.build(out, SRC, git, FIXSH, FIXLOCK, opts);
const walk = (d, all = []) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p, all); else all.push(p); } return all; };

test("beta target: production worker and league, live data, the write module; production-only content policy; no recording; no test names", () => {
  const out = tmp(), r = bld(out, { target: "beta" });
  t.ok(r.ok, JSON.stringify(r.problems));
  t.equal(r.manifest.mode, "beta"); t.equal(r.manifest.build, "beta");
  const cfg = fs.readFileSync(path.join(out, "config.js"), "utf8");
  t.match(cfg, /\n  workerBase: "https:\/\/upsmflproduction\.keith-creelman\.workers\.dev",/);
  t.match(cfg, /\n  leagueId: "74598",/); t.match(cfg, /\n  data: "live",/); t.match(cfg, /\n  mode: "beta"/);
  t.match(cfg, /\n  nflRoutes: true,/, "NFL scores, box scores and scoring settings on (#1543, Keith 2026-12-08; the production worker has those reads)");
  t.match(cfg, /\n  newsRoutes: true,/, "player news and depth on (Keith 2026-12-03; the production worker has those routes)");
  t.match(cfg, /\n  savedCopy: true,/, "the saved copy of the league data on (Keith 2026-12-03, site review decision 3)");
  t.match(cfg, /\n  idempotencyHeader: false,/, "no header the production worker's browser rules would refuse");
  t.match(cfg, /\n  threeRespond: false,/, "3-team partners answer with the Discord buttons until production turns the app answer on");
  const html = fs.readFileSync(path.join(out, "index.html"), "utf8");
  t.ok(html.includes('content="' + B.EXPECTED_CSP + '"'), "the reviewed policy: the production worker is the only connect-src");
  t.match(html, /<title>UPS 2\.0 BETA<\/title>/);
  t.match(fs.readFileSync(path.join(SRC, "app.js"), "utf8"), /var tname = S\.beta \? \(S\.writes === false \? "UPS 2\.0 BETA · REVIEW COPY" : "UPS 2\.0 BETA"\) :/, "the app keeps the Beta name in the tab (#1572: the review copy adds REVIEW COPY) (it showed Preview 0 on the first Beta deploy)");
  t.match(html, /<script src="lib\/submit\.js"><\/script>[\s\S]*<script src="lib\/research\.js"><\/script>\n<script src="lib\/contracts_hub\.js"><\/script>\n<script src="lib\/ownerext\.js"><\/script>\n<script src="lib\/ownermym\.js"><\/script>\n<script src="lib\/finder\.js"><\/script>\n<script src="lib\/calendar\.js"><\/script>\n<script src="shared\/rules_topics\.pure\.js"><\/script>\n<script src="lib\/rules\.js"><\/script>\n<script src="app\.js"><\/script>/, "the live-target scripts, writes included");
  t.doesNotMatch(html, /recorded_data|recorded_standings/); t.ok(!fs.existsSync(path.join(out, "recorded_data.js")));
  for (const p of walk(out)) t.ok(!/ups-test\.keith-creelman|ups-test-25625/.test(fs.readFileSync(p, "utf8")), path.relative(out, p) + ": names no test worker or site");
  fs.rmSync(out, { recursive: true, force: true });
});
test("beta target: the write module keeps its key and drops only the header when the config says so; the preview deploy refuses a beta build", () => {
  const sub = fs.readFileSync(path.join(SRC, "lib/submit.js"), "utf8");
  t.match(sub, /headers: cfg\.idempotencyHeader === false \? \{ "Content-Type": "application\/json" \} : \{ "Content-Type": "application\/json", "Idempotency-Key": key \}/);
  t.equal(B.scanSubmit("lib/submit.js", sub).length, 0, "the submit scan passes unchanged");
  const out = tmp(), r = bld(out, { target: "beta" });
  t.ok(r.ok);
  t.throws(() => D.plan([out], fs, { git, sharedDir: FIXSH, lockPath: FIXLOCK }), /not a Preview 0 build|mode is not/, "deploy_preview.mjs refuses the beta build");
  fs.rmSync(out, { recursive: true, force: true });
});
await run("mobile2027_beta_target");
