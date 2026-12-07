// Pages that let the URL pick the worker address may only pick this project's own workers — their requests carry the
// viewer's MFL sign-in and, on commissioner pages, the commissioner key. The real function from each page, offline.
//   node tests/page_worker_override.test.mjs
import fs from "node:fs";
import { t, test, run } from "./fixtures/mini_test.mjs";

const ROOT = new URL("../site/", import.meta.url);
// [file, the URL parameters it reads an address from]
const PAGES = [
  ["auction/auction_hub.js", ["worker_base"]], ["rosters/v2/front_office.js", ["worker_base"]], ["rookies/rookie_draft_hub.js", ["api"]],
  ["trades/trade_workbench.js", ["api"]], ["standings/mfl_hpm_standings_v2.html", ["worker"]], ["mcm/mcm_frame.html", ["api"]],
  ["mcm_embed_loader.js", ["MCM_API"]], ["ups_options_widget.js", ["WORKER_URL", "UPS_WORKER_URL"]], ["commish/trade_review_queue.html", ["worker_base"]],
  ["commish/commish_settings.html", ["worker_base"]], ["gameday/gameday.html", ["worker_base"]],
];
const read = (f) => fs.readFileSync(new URL(f, ROOT), "utf8");
function pageFn(source, pageHost) {
  const at = source.indexOf("function upsOwnWorker(raw) {");
  t.ok(at > 0, "upsOwnWorker defined");
  const lineStart = source.lastIndexOf("\n", at) + 1, indent = source.slice(lineStart, at);
  const end = source.indexOf(`\n${indent}}\n`, at);
  return new Function("window", `${source.slice(at, end + indent.length + 2)}; return upsOwnWorker;`)({ location: { hostname: pageHost } });
}
const OWN = ["https://upsmflproduction.keith-creelman.workers.dev", "https://upsmflproduction.keith-creelman.workers.dev/trade-workbench", "https://ups-test.keith-creelman.workers.dev/"];
const NOT_OWN = ["https://collector.example.test", "http://upsmflproduction.keith-creelman.workers.dev", "https://keith-creelman.workers.dev.example.test",
  "https://evil-keith-creelman.workers.dev", "https://upsmflproduction.someone-else.workers.dev", "https://upsmflproduction.keith-creelman.workers.dev@collector.example.test",
  "https://u:p@upsmflproduction.keith-creelman.workers.dev", "//collector.example.test", "/trade-workbench", "javascript:alert(1)", "http://localhost:8787", "", null];

test("every page accepts its own workers and nothing else", () => {
  for (const [file] of PAGES) {
    for (const host of ["keithcreelman.github.io", "www48.myfantasyleague.com"]) {
      const f = pageFn(read(file), host);
      for (const u of OWN) t.equal(f(u), u.replace(/\/+$/, ""), `${file} ${u}`);
      for (const u of NOT_OWN) t.equal(f(u), "", `${file} on ${host}: ${u}`);
    }
  }
});
test("a local page may point at a local dev worker, not at someone else", () => {
  for (const [file] of PAGES) {
    const f = pageFn(read(file), "localhost");
    t.equal(f("http://localhost:8787"), "http://localhost:8787", file);
    t.equal(f("https://collector.example.test"), "", file);
  }
});
test("every URL-supplied address goes through the check", () => {
  for (const [file, params] of PAGES) {
    const src = read(file);
    for (const p of params) {
      const reads = [...src.matchAll(new RegExp(`[\\w.]*\\.get\\("${p}"\\)`, "g"))];
      t.ok(reads.length, `${file} ${p}`);
      for (const m of reads) t.ok(src.slice(Math.max(0, m.index - 20), m.index).includes("upsOwnWorker("), `${file}: ${m[0]} is used unchecked`);
    }
  }
});
test("no other page takes a worker address from its URL", () => {
  const walk = (dir) => fs.readdirSync(new URL(dir, ROOT), { withFileTypes: true }).flatMap((e) => e.name === "_archived" ? [] : e.isDirectory() ? walk(`${dir}${e.name}/`) : /\.(js|html)$/.test(e.name) ? [`${dir}${e.name}`] : []);
  // (the trade loader only asks whether its frame address already names `api`; the frame page itself checks the value)
  const listed = new Set([...PAGES.map(([f]) => f), "trades/mfl_hpm_embed_loader.js"]);
  const re = /\.get\(\s*["'](worker_base|worker|api|api_base|apiBase|workerBase|WORKER_URL|UPS_WORKER_URL|MCM_API)["']\s*\)/;
  for (const f of walk("")) if (!listed.has(f)) t.doesNotMatch(read(f), re, f);
});

await run("page_worker_override");
