// UPS 2027 fix A (Keith 2026-11-28 "Fix a"; ruled on #1537 11-28: "one versioned file", required before production). Proven: build --bundle
// writes the page's scripts as ONE file under a versioned folder, each script byte for byte in the page's own order (it splits back exactly into
// the reviewed files), the style sheets beside it, an index.html that loads only that file, and a _headers rule that lets the host keep the
// folder for a year; any changed byte makes a new folder name; a page loading a file that isn't built is refused. Without --bundle nothing changes.
//   node tests/mobile2027_fixa_bundle.test.mjs
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(HERE, "..", "apps", "mobile2027"), SRC = path.join(APP, "src");
const B = await import(pathToFileURL(path.join(APP, "scripts", "build.mjs")).href);
const FIXSH = path.join(HERE, "fixtures/mobile2027/shared"), FIXLOCK = path.join(os.tmpdir(), "m27-fixa-lock-" + process.pid + ".json");
fs.writeFileSync(FIXLOCK, JSON.stringify(B.computeLock(FIXSH), null, 2));
process.on("exit", () => { try { fs.rmSync(FIXLOCK, { force: true }); } catch (e) { /* ignore */ } });
const git = () => ({ commit: "c".repeat(40), dirty: false });
const out = () => fs.mkdtempSync(path.join(os.tmpdir(), "m27-fixa-"));
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");

test("--bundle: one versioned script, byte for byte in the page's order; style sheets beside it; the host may keep the folder", () => {
  const plain = out(), bun = out();
  const p = B.build(plain, SRC, git, FIXSH, FIXLOCK, { target: "test" }), q = B.build(bun, SRC, git, FIXSH, FIXLOCK, { target: "test", bundle: true });
  t.ok(p.ok && q.ok, JSON.stringify((p.problems || []).concat(q.problems || [])));
  const order = [...fs.readFileSync(path.join(plain, "index.html"), "utf8").matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
  const html = fs.readFileSync(path.join(bun, "index.html"), "utf8"), v = q.manifest.bundle.version;
  t.match(v, /^[0-9a-f]{12}$/);
  t.deepEqual([...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]), ["v/" + v + "/app.js"], "the page loads one script");
  t.deepEqual([...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => m[1]), ["v/" + v + "/styles.css", "v/" + v + "/team-colors.css"]);
  const js = fs.readFileSync(path.join(bun, "v", v, "app.js"), "utf8"), back = B.unbundle(js);
  t.deepEqual(back.map((x) => x.path), order, "every script, in the page's own order");
  for (const x of back) t.equal(sha(Buffer.from(x.text, "utf8")), sha(fs.readFileSync(path.join(plain, x.path))), x.path + ": byte for byte");
  t.equal(q.manifest.bundle.sha256, sha(fs.readFileSync(path.join(bun, "v", v, "app.js"))));
  t.deepEqual(q.manifest.bundle.of.map((x) => x.path), order);
  for (const c of ["styles.css", "team-colors.css"]) t.equal(sha(fs.readFileSync(path.join(bun, "v", v, c))), sha(fs.readFileSync(path.join(plain, c))));
  for (const f of order) t.ok(!fs.existsSync(path.join(bun, f)), f + " is only inside the bundle");
  t.match(fs.readFileSync(path.join(bun, "_headers"), "utf8"), /\n\/v\/\*\n  Cache-Control: public, max-age=31536000, immutable\n$/);
  t.doesNotMatch(fs.readFileSync(path.join(bun, "_headers"), "utf8"), /^\s*!\s*Cache-Control/m, "the page's no-cache is kept on the folder: a missing file answered with the page must never be kept for a year (C-01, 12-04)");
  t.equal(q.digest, p.digest, "the reviewed files (and so the artifact digest) are the same with or without the bundle");
  t.doesNotMatch(fs.readFileSync(path.join(plain, "index.html"), "utf8"), /v\/[0-9a-f]{12}\//, "without --bundle nothing changes");
});

test("a changed byte makes a new folder; a page loading a file that isn't built is refused", () => {
  const files = [{ path: "index.html", buf: Buffer.from('<html><head><link rel="stylesheet" href="s.css"></head><body>\n<script src="a.js"></script>\n<script src="b.js"></script>\n</body></html>') }, { path: "a.js", buf: Buffer.from("var a = 1") }, { path: "b.js", buf: Buffer.from("(function(){})()") }, { path: "s.css", buf: Buffer.from("x{}") }]
    .map((x) => Object.assign(x, { bytes: x.buf.length, sha256: sha(x.buf) }));
  const one = B.makeBundle(files); t.ok(one.ok);
  t.match(one.files.find((x) => x.path.endsWith("app.js")).buf.toString("utf8"), /var a = 1\n;\/\*@@UPS2027 b\.js /, "a ';' keeps two files from running together");
  const two = B.makeBundle(files.map((x) => x.path === "b.js" ? Object.assign({}, x, { buf: Buffer.from("(function(){ })()"), sha256: sha(Buffer.from("(function(){ })()")) }) : x));
  t.notEqual(one.version, two.version, "one changed byte, a new folder");
  t.equal(B.makeBundle(files.filter((x) => x.path !== "b.js")).ok, false, "a script that isn't built");
});

await run("mobile2027_fixa_bundle");
