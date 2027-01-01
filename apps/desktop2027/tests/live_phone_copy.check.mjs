// The phone modules under src/live/phone are COPIES of the released phone app's own files (commit 6180ab9d), so the league rules are written once.
// This file makes them (node tests/live_phone_copy.check.mjs --write) and, run as a test, proves they still are copies: comments are removed, each is
// wrapped as a module, and one word changes (the phone's network call becomes the injected connection). Nothing else may differ.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { SECRET_PATTERNS, NETWORK_CODE_PATTERNS } from '../scripts/deploy_private.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, '..', 'src', 'live', 'phone');
const PHONE = path.join(HERE, '..', '..', 'mobile2027', 'src', 'lib');
const SHARED = path.join(HERE, '..', '..', '..', 'site', 'shared');
export const RELEASE = '6180ab9d';
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

// The phone's two hand-reviewed tables (reviewed_extensions.js, reviewed_names.js) are NOT brought over: they hold people's names and working notes.
// Without them an older cut charge or extension that only the table explains stays unexplained; no amount changes.
// name in src/live/phone → its source. Order does not matter here; src/live/phone.js installs them in dependency order.
const FILES = {
  injury_status: [SHARED, 'injury_status.js'], lineup_flex: [SHARED, 'lineup_flex.js'], live_scoring: [SHARED, 'live_scoring.js'],
  format: [PHONE, 'format.js'], contract: [PHONE, 'contract.js'],
  adjust: [PHONE, 'adjust.js'], model: [PHONE, 'model.js'], roster: [PHONE, 'roster.js'], planner: [PHONE, 'planner.js'], trades: [PHONE, 'trades.js'],
  market: [PHONE, 'market.js'], ownerext: [PHONE, 'ownerext.js'], ownermym: [PHONE, 'ownermym.js'], data: [PHONE, 'data.js'], submit: [PHONE, 'submit.js'],
  moves: [PHONE, 'views.js'],
};

/** Removes comments only. Strings, templates and regular expressions are left exactly as written. */
export function stripComments(src) {
  let out = ''; let i = 0; let last = '';   // last: the last code character, which decides whether "/" starts a regular expression
  const word = () => (out.match(/([A-Za-z_$][\w$]*)\s*$/) || [])[1] || '';
  while (i < src.length) {
    const c = src[i]; const n = src[i + 1];
    if (c === '/' && n === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && n === '*') { const e = src.indexOf('*/', i + 2); const body = src.slice(i, e + 2); out += body.includes('\n') ? '\n' : ' '; i = e + 2; continue; }
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1; while (src[j] !== c) j += src[j] === '\\' ? 2 : 1;
      out += src.slice(i, j + 1); i = j + 1; last = c; continue;
    }
    if (c === '/' && (!/[\w$)\]"'`}]/.test(last) || /^(return|typeof|case|in|of|delete|void)$/.test(word()))) {
      let j = i + 1; let set = false;
      while (set || src[j] !== '/') { if (src[j] === '\\') j++; else if (src[j] === '[') set = true; else if (src[j] === ']') set = false; j++; }
      j++; while (/[a-z]/.test(src[j])) j++;
      out += src.slice(i, j); i = j; last = ')'; continue;
    }
    out += c; if (!/\s/.test(c)) last = c; i++;
  }
  return out.split('\n').map((l) => l.replace(/\s+$/, '')).filter(Boolean).join('\n');
}

function take(name) {
  const [dir, file] = FILES[name];
  const full = fs.readFileSync(path.join(dir, file), 'utf8');
  if (name !== 'moves') return { file, src: full, code: stripComments(full) };
  // the roster-move rules live inside the phone's views.js: this block, and nothing else of that file
  const a = full.indexOf('  var ROSTER_MIN = 27;'); const b = full.indexOf('  function movesFor(S, p) {'); const e = full.indexOf('\n  }\n', b) + 5;
  assert.ok(a > 0 && b > a && e > b, 'the roster-move block was not found in views.js');
  const block = full.slice(a, e);
  return { file: 'views.js (roster moves)', src: block, code: `var R = UPS2027.roster, PL = UPS2027.planner;\n${stripComments(block)}\nUPS2027.moves = { ROSTER_MIN: ROSTER_MIN, MOVE_LABEL: MOVE_LABEL, dropCheck: dropCheck, movesFor: movesFor };` };
}
export function render(name) {
  const t = take(name); let code = t.code;
  if (name === 'submit') {
    assert.equal(code.split('root.fetch(').length, 2, 'submit.js must have exactly one network line');
    code = code.replace('root.fetch(', 'root.connect(');
  }
  return [
    `// COPY, do not edit: the released phone app's ${t.file} at ${RELEASE}, without its comments. Made by tests/live_phone_copy.check.mjs --write.`,
    `// source sha256 ${sha(t.src)}`,
    '/* eslint-disable */',
    'export default function install(self) {',
    'const window = self, globalThis = self, module = undefined, require = undefined, UPS2027 = (self.UPS2027 = self.UPS2027 || {});',
    code,
    '}',
    '',
  ].join('\n');
}

if (process.argv.includes('--write')) {
  fs.mkdirSync(OUT, { recursive: true });
  for (const n of Object.keys(FILES)) fs.writeFileSync(path.join(OUT, `${n}.js`), render(n));
  console.log(`wrote ${Object.keys(FILES).length} copies`);
} else {
  test('every phone copy matches the released phone source (the source may move on; then the pinned copy is reported, not failed)', (t) => {
    const have = fs.readdirSync(OUT).filter((f) => f.endsWith('.js')).sort();
    assert.deepEqual(have, Object.keys(FILES).map((n) => `${n}.js`).sort());
    for (const n of Object.keys(FILES)) {
      const now = fs.readFileSync(path.join(OUT, `${n}.js`), 'utf8');
      const pinned = (now.match(/^\/\/ source sha256 ([0-9a-f]{64})$/m) || [])[1];
      assert.ok(pinned, `${n}: no pinned source`);
      if (sha(take(n).src) !== pinned) { t.diagnostic(`${n}: the phone source changed after ${RELEASE}; the pinned copy stays until it is brought over on purpose`); continue; }
      assert.equal(now, render(n), `${n}: the copy was edited by hand`);
    }
  });
  test('what ships in src/live makes no call of its own and names no address, person or secret', () => {
    const files = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else files.push(p); } })(path.join(OUT, '..'));
    const bad = [];
    const every = [...SECRET_PATTERNS, ...NETWORK_CODE_PATTERNS, ['an outside address', /https?:\/\/[^\s'"`)<>]+/], ['a personal name', /keith|creelman/i], ['a console line', /\bconsole\s*\./],
      ['an inline style', /\.style\s*[.[=]|\bstyle\s*:\s*['"`]|setAttribute\(\s*['"]style['"]/], ['a pixel size', /\b\d+px\b/], ['a color', /['"`]#[0-9a-fA-F]{3,8}['"`]/],
      ['a calendar date', /\b(20[12]\d)-\d\d-\d\d\b/], ['a money-like number', /\b\d{2,3},\d{3}\b/]];
    // the phone's own rule sentences name dollar amounts, and one of its error codes ends in "COOKIE"; the files written here have neither
    const mine = [['a dollar amount', /\$\d[\d,]*/], ['secret-like text', /(api[_-]?key|secret|token)\s*[:=]\s*['"][A-Za-z0-9_-]{12,}['"]|cookie\s*[:=]/i]];
    for (const f of files) {
      const rel = path.relative(path.join(OUT, '..'), f).split(path.sep).join('/');
      if (!/^[A-Za-z0-9_/-]+\.js$/.test(rel)) bad.push(`${rel}: file name`);
      const s = fs.readFileSync(f, 'utf8');
      for (const [what, re] of rel.startsWith('phone/') ? every : [...every, ...mine]) { const m = s.match(re); if (m) bad.push(`${rel}: ${what}: ${m[0].slice(0, 60)}`); }
    }
    assert.deepEqual(bad, []);
  });
}
