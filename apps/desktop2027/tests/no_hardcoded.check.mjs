// GC-1: no hard-coded league values, and no hard-coded design values. Colors, sizes, spacing, radii and widths come from tokens;
// league numbers (cap, salaries, deadlines, rookie scale) come from data or the format library, never from screen or component code.
import { execFileSync } from 'node:child_process';
import { REGISTER_PIN } from '../scripts/lib/ownership_register.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { APP, read, srcFiles, rel } from './lib/files.mjs';

const stripCssComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
test('CSS: no color literals, no px/rem/em/vh/vw lengths, no raw numeric sizes (allowed: 0, 100%, 1, ch counts, var(), calc() of tokens)', () => {
  const bad = [];
  for (const f of srcFiles('.css')) {
    const css = stripCssComments(read(f));
    for (const [i, line] of css.split('\n').entries()) {
      const l = line.replace(/var\(--[a-z0-9-]+\)/g, 'VAR').replace(/\b1em\b/g, 'EM1'); // 1em = the surrounding text size (icons), not a design value
      if (/#[0-9a-fA-F]{3,8}\b/.test(l)) bad.push(`${rel(f)}:${i + 1} color literal: ${line.trim().slice(0, 90)}`);
      if (/\brgba?\(|\bhsla?\(/.test(l)) bad.push(`${rel(f)}:${i + 1} color function: ${line.trim().slice(0, 90)}`);
      if (/(^|[^a-z0-9-])-?\d*\.?\d+(px|rem|em|pt|vh|vw|vmin|vmax|ms|s)\b/.test(l.replace(/@(?:media|container)[^{]*/, ''))) bad.push(`${rel(f)}:${i + 1} length/time literal: ${line.trim().slice(0, 90)}`);
    }
  }
  assert.deepEqual(bad, [], 'hard-coded design values in CSS');
});
test('CSS: font-size, spacing, border-width, radius and z-index always use a token or an allowed literal', () => {
  const bad = [];
  const props = /(font-size|margin[a-z-]*|padding[a-z-]*|gap|row-gap|column-gap|border-radius|border-width|z-index|line-height|width|height|min-width|max-width|min-height|max-height|top|left|right|bottom|inset)\s*:\s*([^;}]+)/g;
  for (const f of srcFiles('.css')) {
    for (const m of stripCssComments(read(f)).replace(/@(?:media|container)[^{]*\{/g, '{').matchAll(props)) {
      const v = m[2].replace(/var\(--[a-z0-9-]+\)/g, 'VAR').replace(/!important/, '').replace(/\*\s*\d+/g, '* N').replace(/\d+%/g, 'PCT').replace(/\b1em\b/g, 'EM1');
      const nums = v.match(/(?<![a-z0-9-])-?\d*\.?\d+(?![a-z0-9]*\()/g) || [];
      for (const n of nums) if (!['0', '1', '100', '2'].includes(n.replace('-', '')) && !/ch\b/.test(v)) bad.push(`${rel(f)} ${m[1]}: ${m[2].trim().slice(0, 60)}`);
    }
  }
  assert.deepEqual(bad, [], 'raw numbers in sized properties');
});
test('JS: no inline style attributes, no hex colors, no pixel sizes (the CSP forbids inline style)', () => {
  const bad = [];
  for (const f of srcFiles('.js')) {
    if (rel(f).startsWith(`src${path.sep}data${path.sep}`)) continue;
    const s = read(f).replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    if (/\.style\s*[.\[=]|\bstyle\s*:\s*['"`]|setAttribute\(\s*['"]style['"]/.test(s)) bad.push(`${rel(f)}: inline style`);
    if (/['"`]#[0-9a-fA-F]{3,8}['"`]/.test(s)) bad.push(`${rel(f)}: hex color`);
    if (/\b\d+px\b/.test(s)) bad.push(`${rel(f)}: px value`);
  }
  assert.deepEqual(bad, []);
});
test('league values (GC-1): screen and component code holds no money literals or deadline dates; they come from src/data or src/format', () => {
  const bad = [];
  for (const f of srcFiles('.js')) {
    const r = rel(f);
    if (r.startsWith(`src${path.sep}data${path.sep}`) || r.startsWith(`src${path.sep}format${path.sep}`) || r.startsWith(`src${path.sep}live${path.sep}phone${path.sep}`)) continue;   // phone copies are exact (live_phone_copy.check.mjs)
    const s = read(f).replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    if (/\$\d[\d,]*/.test(s)) bad.push(`${r}: dollar literal`);
    if (/\b(20[12]\d)-\d\d-\d\d\b/.test(s)) bad.push(`${r}: calendar date literal`);
    if (/\b\d{2,3},\d{3}\b/.test(s)) bad.push(`${r}: money-like literal`);
  }
  assert.deepEqual(bad, []);
});
test('no owner names and no secrets anywhere in the app folder (franchise names only)', () => {
  const owners = /keith|creelman/i;
  const secrets = /(api[_-]?key|secret|token)\s*[:=]\s*['"][A-Za-z0-9_\-]{12,}['"]|MFL_API|-----BEGIN [A-Z ]*PRIVATE KEY|cookie\s*[:=]/i;
  const bad = [];
  const skip = new Set(['dist', 'dist-placeholder', 'node_modules']);
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (skip.has(e.name) ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  // The deploy and verify scripts hold the secret PATTERNS they scan for (and the one cookie name they accept), and the release-note
  // writer holds the one name pattern it neutralizes. They hold no value: deploy_private.check.mjs proves which environment variables they read.
  const scanners = /scripts[\\/](deploy_private|verify_private_deploy)\.mjs$|scripts[\\/]lib[\\/]release_notes\.mjs$/;
  for (const f of walk(APP)) {
    if (!/\.(js|mjs|css|html|json|md)$/.test(f) || /ups-tokens|reference\.css|build_manifest|tests[\\/]/.test(f)) continue;
    // the relay names the one league server and UPS Center's public pages; those two addresses are the only places the word may stand
    // the saved statistics list NFL players by name, and some share an owner's first name: the list is held to whole names below, the rest of the file to this test
    const s = /captures[\\/]statistics\.json$/.test(f) ? JSON.stringify({ ...JSON.parse(read(f)), names: null }) : /hosted-live[\\/]read_relay\.js$/.test(f) ? read(f).replace("const LEAGUE_SERVER = 'https://upsmflproduction.keith-creelman.workers.dev';", '').replace("const CENTER = 'https://keithcreelman.github.io/upsmflproduction/wire/';", '') : /hosted-live[\\/]sign_in_server\.js$/.test(f) ? read(f).replace('headers: { cookie: `MFL_USER_ID=${encodeURIComponent(id)}`', '') : read(f);   // the sign-in server's one line that hands MFL its own ID back holds no value
    if (owners.test(s) && !/DEPLOY_SAFETY|ARCHITECTURE|VELOCITY|OPEN_QUESTIONS|ACCEPTANCE|A2_RUNBOOK/.test(f) && !scanners.test(f)) bad.push(`${rel(f)}: owner name`);
    if (secrets.test(s) && !scanners.test(f) && !/src[\\/]live[\\/]phone[\\/]format\.js$/.test(f)) bad.push(`${rel(f)}: secret-like text`);
  }
  const register = JSON.parse(execFileSync('git', ['cat-file', 'blob', REGISTER_PIN.blob], { cwd: APP, maxBuffer: 1 << 24 })), people = new Set(register.rows.map((r) => r.owner.toLowerCase()));
  assert.ok(people.size >= 12);
  if (Object.values(JSON.parse(read(path.join(APP, 'captures/statistics.json'))).names).some((n) => people.has(n.toLowerCase()) || /creelman/i.test(n))) bad.push('captures/statistics.json: an owner in the list of players');
  assert.deepEqual(bad, []);
});
