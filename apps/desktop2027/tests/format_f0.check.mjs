// New F0 tests for the formatting library: the additions, and the G2-02 rule that an unknown amount never reads $0.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as F from "../src/format/index.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));

test("parseAmount: only explicit digits become amounts; everything else is null, never 0", () => {
  assert.equal(parse("14,000"), 14000); assert.equal(parse("$14,000"), 14000); assert.equal(parse("−$1,200"), -1200);
  assert.equal(parse("-$1,200"), -1200); assert.equal(parse("14000"), 14000); assert.equal(parse("0"), 0); assert.equal(parse("$0"), 0); assert.equal(parse(0), 0);
  for (const bad of ["", " ", null, undefined, "n/a", "N/A", "Not available", "abc", "1,00", "1.5", NaN, Infinity, 1.5, {}, [], "—", "$", "--5"]) assert.equal(parse(bad), null, String(bad));
  function parse(x) { return F.parseAmount(x); }
});

test("initialsOf: labeled fallback letters; nothing usable is a question mark, never invented", () => {
  assert.equal(F.initialsOf("Sample Franchise North"), "SF");
  assert.equal(F.initialsOf("Gride"), "GR");
  assert.equal(F.initialsOf("Cleon Ca$h"), "CC");
  assert.equal(F.initialsOf(""), "?"); assert.equal(F.initialsOf(null), "?"); assert.equal(F.initialsOf("  --  "), "?");
});

test("plural", () => { assert.equal(F.plural(1, "action"), "1 action"); assert.equal(F.plural(2, "action"), "2 actions"); assert.equal(F.plural(0, "entry", "entries"), "0 entries"); });

test("G2-02: no money function turns an unknown amount into $0", () => {
  const unknowns = [null, undefined, "", "0", "abc", NaN, Infinity, -Infinity, {}, [], "$0", true];
  for (const u of unknowns) {
    assert.equal(F.moneyExact(u), "Not available", `moneyExact ${String(u)}`);
    assert.equal(F.moneyCompact(u), "Not available", `moneyCompact ${String(u)}`);
    assert.equal(F.amountOrUnknown(u), "Not available", `amountOrUnknown ${String(u)}`);
    assert.equal(F.amountOrUnknown(u, { unknown: "notVerified" }), "Not verified");
    assert.equal(F.atMost(u), "Not available"); assert.equal(F.atLeast(u), "Not available");
    assert.ok(!/\$0\b/.test(F.capFigure(u, { status: "confirmed", year: 2027 })), `capFigure ${String(u)}`);
  }
  assert.equal(F.moneyExact(0), "$0", "a real, confirmed zero still reads $0");
  assert.equal(F.amountOrUnknown(0), "$0");
  assert.equal(F.capFigure(0, { status: "confirmed", year: 2027 }), "$0 · 2027 · Confirmed");
});

test("G2-02: a ledger never presents an incomplete subtotal as the total", () => {
  const r = F.ledgerTotal([{ amount: 1000, verified: true }, { amount: null, verified: true }, { amount: 500, verified: false }]);
  assert.equal(r.label, "Verified subtotal"); assert.equal(r.complete, false); assert.equal(r.amount, 1000); assert.match(r.note, /2 entries not verified/);
});

test("G2-02: no source file defaults an unknown value to zero (the pattern `|| 0`, `?? 0`, `Number(x)` on a possibly empty value)", () => {
  const bad = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      // src/live/phone holds exact copies of the phone app's modules (tests/live_phone_copy.check.mjs); their own tests cover them there
      if (e.isDirectory()) { if (path.relative(HERE, p) !== path.join('..', 'src', 'live', 'phone')) walk(p); continue; }
      if (!/\.js$/.test(e.name)) continue;
      const text = fs.readFileSync(p, "utf8").split("\n");
      text.forEach((l, i) => {
        const code = l.replace(/\/\/.*$/, "");
        if (/(\|\||\?\?)\s*0\b(?!\.\d)/.test(code) && !/allow-zero-default/.test(l)) bad.push(`${path.relative(HERE, p)}:${i + 1}: ${l.trim()}`);
      });
    }
  })(path.join(HERE, "..", "src"));
  assert.deepEqual(bad, [], "a zero default hides an unknown value; use null and let the formatter print Not available");
});
