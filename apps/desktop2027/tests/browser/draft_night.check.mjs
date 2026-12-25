// Draft Night in a real browser: every screen at every size, what's on the TV and what isn't, the commissioner's side, rehearsals, and a viewer who can't
// see, can't use a mouse or doesn't want motion. The sign-ins and the league are made up (sim_league.mjs); the draft is the saved 2026 one. Nothing is sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { loadTools, runAxe } from './harness.mjs';
import { simLeague, simSite } from './sim_league.mjs';
import { APP } from '../lib/files.mjs';
import { readRooms } from '../../scripts/lib/live_rooms_snapshot.mjs';
import { partsOf } from '../../src/components/draft_night/show_model.js';
import { readPinnedProjection } from '../../scripts/lib/hosted_snapshot.mjs';
const tools = loadTools(), SHOTS = process.env.UPS_DRAFT_NIGHT_SHOTS, CM = 'commish/value==', OWNER = 'owner/value==';
const SIZES = [[1920, 1080], [1280, 720], [1440, 900], [3840, 2160], [375, 812], [320, 640]];

async function site(steps, { reducedMotion = 'no-preference' } = {}) {
  const L = simLeague(), who = (franchise_id, is_commish) => ({ ok: true, configured: true, franchise_id, franchise_name: 'x', is_commish }), asked = [], errors = []; let browser; L.off = true;
  L.snapshot.draft = { ...L.snapshot.draft, history: readPinnedProjection(APP).draft.history }; L.people = { [CM]: who('0008', true), [OWNER]: who('0002', false) };
  const server = simSite(L); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  try {
    browser = await tools.pw.chromium.launch(); const contexts = new Map();
    const open = async (route, { width = 1920, height = 1080, signIn = '', colorScheme = 'dark', shared = null, before = null } = {}) => {
      const context = shared ?? await browser.newContext({ viewport: { width, height }, colorScheme, reducedMotion }), page = await context.newPage(); page.setDefaultTimeout(8000); await page.setViewportSize({ width, height });
      page.on('pageerror', (e) => errors.push(route + ': ' + e.message)); page.on('request', (r) => asked.push([r.method(), new URL(r.url()).origin === base ? new URL(r.url()).pathname : r.url()])); await page.clock.install({ time: L.now }); await before?.(page);
      const D = { page, context, stage: page.locator('.dn-show.is-tv'), h1: () => page.locator('#ups-h1').innerText(), run: async (ms) => { await page.clock.runFor(ms); await page.evaluate(() => document.fonts.ready); }, phase: () => page.evaluate(() => { const s = document.querySelector('.is-tv .dn-stage'); return s && [s.dataset.phase, s.dataset.part].filter(Boolean).join(' '); }),
        to: async (r) => { await page.evaluate((x) => { location.hash = '#/' + x; }, r); await page.clock.runFor(300); }, text: () => page.evaluate(() => (document.querySelector('.dn-show.is-tv') ?? document.querySelector('main')).innerText), said: () => page.evaluate(() => window.__upsAnnouncements.map((a) => a.text)),
        settleMotion: () => page.evaluate(() => document.getAnimations().forEach((a) => a.finish())), shot: async (name) => { if (!SHOTS) return; await D.settleMotion(); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
      if (signIn) { await page.goto(base + '/#MFL_USER_ID=' + encodeURIComponent(signIn)); await page.waitForFunction(() => window.__upsReady); await page.clock.runFor(400); await D.to(route); } else { await page.goto(base + '/#/' + route); await page.waitForFunction(() => window.__upsReady); await page.clock.runFor(300); }
      contexts.set(context, true); return D;
    };
    await steps({ L, open, asked });
    assert.deepEqual(errors, []); assert.deepEqual(L.posts, [], 'nothing reached the league'); assert.deepEqual(asked.filter(([m, p]) => m !== 'GET' || /^https?:|\/admin|\/commish/.test(p)), [], 'no send, and no other site');
  } finally { await browser?.close(); await new Promise((r) => server.close(r)); }
}
/** Nothing runs off the picture, nothing covers anything else, and no text is too small to read. */
const fit = (page) => page.evaluate(() => {
  const s = document.querySelector('.is-tv .dn-stage'), box = (q) => [...s.querySelectorAll(q)].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect()), phone = innerWidth <= 760, out = [], unit = Math.min(innerWidth / 1920, innerHeight / 1080);
  if (document.documentElement.scrollWidth > innerWidth) out.push('the page scrolls sideways');
  for (const e of s.querySelectorAll('.dn-body *, .dn-top *, .dn-notes *, .dn-strip *')) { const r = e.getBoundingClientRect(); if (r.width && !e.closest('.dn-sting') && (r.right > innerWidth + 1 || r.left < -1)) out.push('off the side: ' + e.className + ' ' + e.textContent.slice(0, 30)); if (e.childElementCount === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < (phone ? 11 : unit * 20.9)) out.push('too small: ' + e.textContent.slice(0, 30)); }
  for (const e of s.querySelectorAll('.dn-strip span, .dn-strip em, .dn-top *, .dn-l3 *, .dn-fr-t *')) if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') out.push('cut off: ' + e.textContent.slice(0, 40));
  for (const r of box('.dn-tool')) if (r.height < 43.9 || r.width < 43.9) out.push('a button too small to press: ' + Math.round(r.width) + ' by ' + Math.round(r.height));
  if (!phone) {
    const floor = Math.min(...[...box('.dn-strip'), ...box('.dn-tick'), ...box('.dn-l3')].map((r) => r.top)), main = [...box('.dn-main'), ...box('.dn-side'), ...box('.dn-cen'), ...box('.dn-fcard'), ...box('.dn-fr-t'), ...box('.dn-fr-art'), ...box('.dn-full')];
    for (const r of main) if (r.bottom > floor + 1) out.push('covers the bottom bars by ' + Math.round((r.bottom - floor) / unit)); for (const r of box('.dn-notes p')) if (r.bottom > floor + 1 || main.some((m) => m.bottom > r.top && m.right > r.left && m.left < r.right)) out.push('a notice covers something');
    const [m] = box('.dn-main'), [d] = box('.dn-side'); if (m && d && m.right > d.left) out.push('the two columns overlap');
  }
  return [...new Set(out)];
});
const REAL = [['clock', 'draft-night/watch/1-09/181', 0], ['settled', 'draft-night/watch/1-09/450', 29000], ['moment', 'draft-night/watch/1-09/450', 2750], ['player', 'draft-night/watch/1-09/450', 7000], ['facts', 'draft-night/watch/1-09/450', 10000], ['tonight', 'draft-night/watch/1-09/450', 16000], ['journey', 'draft-night/watch/1-09/450', 22000], ['earlier', 'draft-night/watch/6-01', 0, 16500], ['trend', 'draft-night/watch/6-01', 0, 22500], ['way', 'draft-night/watch/5-03', 0, 17500], ['titles', 'draft-night/watch/1-07/1', 73000], ['before', 'draft-night/watch', 0], ['recap', 'draft-night/watch/1-12/1440', 47500], ['report', 'draft-night/watch/end', 0], ['franchise', 'draft-night/watch/end', 37000]];

for (const [width, height] of SIZES) test(`every screen fits and reads at ${width} by ${height}`, { skip: !tools }, () => site(async ({ open }) => {
  const bad = [];
  for (const [name, route, ms, then] of REAL) {
    const D = await open(route, { width, height }); if (ms) await D.run(ms); if (then) { await D.page.keyboard.press('ArrowRight'); await D.run(then); } await D.settleMotion(); const on = await D.phase(); if (['facts', 'tonight', 'journey', 'trend'].includes(name)) assert.equal(on, 'pick ' + name); if (name === 'earlier') assert.equal(on, 'pick before'); if (name === 'way') assert.equal(on, 'pick journey'); bad.push(...(await fit(D.page)).map((x) => name + ': ' + x));
    if (SHOTS) { await D.shot(`${name}_${width}`); if (width < 800) await D.page.locator('.dn-stage').first().evaluate((s) => { s.scrollTop = s.clientHeight * 0.8; }).then(() => D.shot(`${name}_${width}_lower`)); }
    if (width < 800) assert.ok(await D.page.locator('.dn-trk').evaluate((e) => { e.closest('.dn-stage').scrollTop = 1e5; return e.getBoundingClientRect().top >= 0; }), 'who is up stays in view');
    await D.page.close();
  }
  assert.deepEqual(bad, []);
}));

test('every pick’s “tonight” screen fits, with where each pick still to come was first from', { skip: !tools }, () => site(async ({ open }) => {
  const D = await open('draft-night/watch/1-01', { width: 1280, height: 720 }), bad = []; let seen = 0;
  for (let r = 1; r <= 6; r++) for (let p = 1; p <= 12; p++) { const at = `${r}-${String(p).padStart(2, '0')}`; await D.to('draft-night/watch/' + at); await D.page.keyboard.press('ArrowRight'); for (let i = 0; i < 5 && (await D.phase()) !== 'pick tonight'; i++) await D.run(i < 1 ? 9500 : 6000); if ((await D.phase()) !== 'pick tonight') continue; seen++; await D.settleMotion(); bad.push(...(await fit(D.page)).map((x) => at + ' ' + x)); if (at === '1-09') assert.match(await D.text(), /Still to come\s+2\.09 via C-Town Chivalry · 3\.09 via C-Town Chivalry · 3\.12 via Pure Greatness · 6\.08/); }
  assert.deepEqual(bad, []); assert.ok(seen >= 20, seen + ' of them');
}));

test('the longest names in the draft still fit', { skip: !tools }, () => site(async ({ open }) => {
  const bad = [], D = await open('draft-night/watch/6-01', {});
  for (const at of ['6-01', '5-05', '2-06', '1-11', '3-12', '5-03']) { await D.to('draft-night/watch/' + at); await D.page.keyboard.press('ArrowRight'); for (const ms of [2500, 3000, 22000]) { await D.run(ms); await D.settleMotion(); bad.push(...(await fit(D.page)).map((x) => at + ' ' + x)); } if (at === '6-01') await D.shot('long_name'); }
  assert.deepEqual(bad, []);
}));

test('the pick on air, step by step; the ticker keeps the name until the show has said it; who is up never waits', { skip: !tools }, () => site(async ({ open }) => {
  const D = await open('draft-night/watch/1-09/450'), tick = () => D.page.locator('.dn-tick').innerText(); assert.equal(await D.h1(), 'DRAFT NIGHT2026 ROOKIE DRAFT'); assert.match(await D.text(), /REPLAY/);
  await D.run(1000); assert.equal(await D.phase(), 'pick sting'); assert.doesNotMatch(await tick(), /Cooper/); assert.match(await D.page.locator('.dn-strip .is-now').innerText(), /Blake Bombers[\s\S]*On the clock/); await D.shot('sting_1920');
  await D.run(1750); assert.equal(await D.phase(), 'pick franchise'); await D.shot('card_1920'); await D.run(3500); assert.equal(await D.phase(), 'pick player'); assert.match(await tick(), /1\.09\s*Real Deal Creel · Omar Cooper Jr\. WR/);
  await D.run(3500); for (const part of ['facts', 'tonight', 'journey']) { assert.equal(await D.phase(), 'pick ' + part); await D.shot(part + '_1920'); await D.run(6000); } assert.equal(await D.phase(), 'pick settle'); assert.match(await D.text(), /OFFICIAL · CONFIRMED BY MFL · 7:19 PM[\s\S]*New York Jets[\s\S]*Indiana/); assert.match(await D.page.locator('.dn-l3').innerText(), /\$7,000 × 3 years/); await D.run(20000); assert.equal(await D.phase(), 'board'); assert.match(await D.page.locator('.dn-fn').innerText(), /Blake Bombers/);
  const said = await D.said(); assert.ok(said.some((t) => /^Replay\. 1\.09: Real Deal Creel select Omar Cooper Jr\., WR, New York Jets\. Blake Bombers on the clock at 1\.10\.$/.test(t)), said.join(' | ')); assert.equal(said.filter((t) => /1\.09:/.test(t)).length, 1);
}));

/** What a person sees at this moment: the step, and whether its own picture is really painted, big enough and showing the right words. */
const seen = (page) => page.evaluate(() => {
  const s = document.querySelector('.is-tv .dn-stage'), part = s.dataset.phase === 'pick' ? s.dataset.part : s.dataset.phase, want = { sting: ['.dn-sting b', /The pick is in/i], franchise: ['.dn-fr-t .dn-h', /^Real Deal Creel$/i], player: ['.is-player .dn-h', /Omar Cooper Jr\./i], facts: ['.dn-vf', /New York Jets[\s\S]*Indiana[\s\S]*Rookie contract/i], tonight: ['.dn-fcard', /KC Concepcion[\s\S]*Omar Cooper Jr\./i], journey: ['.is-way', /C-Town Chivalry[\s\S]*Blake Bombers[\s\S]*Real Deal Creel/i], settle: ['.dn-l3', /1\.09[\s\S]*Omar Cooper Jr\.[\s\S]*3 years/i], board: ['.dn-fn', /Blake Bombers/i] }[part];
  const e = want && s.querySelector(want[0]), r = e?.getBoundingClientRect(); let clear = !!e; for (let n = e; n && n !== s; n = n.parentElement) { const c = getComputedStyle(n); if (Number(c.opacity) < 1 || c.visibility !== 'visible' || c.display === 'none') clear = false; }
  const at = r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { part, ok: clear && want[1].test(e.innerText || e.textContent) && r.width > 200 && r.height > 40 && (e.contains(at) || at?.contains(e)) };
});
for (const [pkg, button] of [['standard', null], ['compact', /^Compact/]]) test(`${pkg}: the pick is in, the franchise, the player, every beat and the settled card are each on screen for their full time`, { skip: !tools }, () => site(async ({ open, L }) => {
  const D = await open('draft-night'); if (button) await D.page.getByRole('button', { name: button }).click(); await D.page.clock.pauseAt(L.now + 60000); await D.to('draft-night/watch/1-09/420'); await D.stage.waitFor(); assert.equal(await D.phase(), 'board');
  const log = []; let t = 0; while (log.length < 2 || log.at(-1)[0] !== 'board') { assert.ok(t < 60000, 'the show ends'); await D.page.clock.runFor(100); t += 100; const before = await seen(D.page); if (!before.ok) await D.settleMotion(); const now = before.ok ? before : await seen(D.page); assert.ok(now.ok || (now.part === 'board' && log.length < 2), `${now.part} is painted at ${t}`); if (log.at(-1)?.[0] !== now.part) log.push([now.part, 0]); log.at(-1)[1] += 100; }
  const from = log.findIndex(([part]) => part === 'sting'); assert.ok(from >= 0, 'the pick is announced'); const want = partsOf(pkg, ['facts', 'tonight', 'journey']); assert.deepEqual(log.slice(from, from + want.length), want, 'every step, in order, for its whole time'); assert.equal(log[from + want.length][0], 'board'); assert.ok(want.every(([, ms]) => ms >= 1500));
}));

test('the franchise’s moment: its own artwork, large, and the same frame for everyone; letters when the artwork isn’t there', { skip: !tools }, () => site(async ({ open }) => {
  const D = await open('draft-night'), P = D.page, box = (q) => P.locator('.is-tv ' + q).boundingBox(); let broken = false;
  await P.route('**/identity/*.svg', (route) => (broken ? route.fulfill({ status: 404 }) : route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1500" height="1000"><rect width="1500" height="1000" fill="teal"/></svg>' })));
  const show = async (id) => { await D.to('draft-night'); await D.to('draft-night/watch/' + id); await P.keyboard.press('ArrowRight'); await D.run(1500); await D.settleMotion(); assert.equal(await D.phase(), 'pick franchise'); };
  await show('1-09'); assert.equal(await P.locator('.dn-fr-art').innerText(), 'RDC'); assert.ok((await box('.dn-fr-art .dn-mono')).height >= 500, 'large letters'); const frame = () => P.locator('.dn-fr-band').evaluate((e) => { const c = getComputedStyle(e); return [c.borderTopColor, c.backgroundColor, c.height]; }), first = await frame(); await D.shot('moment_letters_1920');
  await show('1-08'); assert.deepEqual(await frame(), first, 'one frame for all twelve'); assert.match(await P.locator('.dn-fr-t').innerText(), /CBP/);
  for (const at of ['1-01', '1-02', '1-03', '1-04', '1-05', '1-09', '1-10', '2-12', '3-10', '3-11', '4-01', '4-09']) { await show(at); assert.deepEqual(await fit(P), [], at); const clear = await P.evaluate(() => { const k = document.querySelector('.is-tv .dn-fr-t .dn-k').getBoundingClientRect(), s = document.querySelector('.is-tv .dn-fr-t .dn-fr-s').getBoundingClientRect(), b = document.querySelector('.is-tv .dn-fr-band').getBoundingClientRect(), rise = innerWidth * Math.tan(Math.PI / 30), edge = (x) => rise * (1 - x / innerWidth); return k.top > b.top + edge(k.left) + 12 && s.bottom < b.bottom - rise + edge(s.right) - 12; }); assert.ok(clear, at + ': the words stay inside the band'); }
  const load = async (src) => { await P.addInitScript((x) => { window.__UPS_IDENTITY__ = { version: 1, franchises: { '0008': { primary: { dark: x }, src: x } } }; }, src); await P.reload(); await P.waitForFunction(() => window.__upsReady); await D.run(300); };
  await load('./identity/0008-a.svg'); await show('1-09'); await P.locator('.dn-fr-art img').waitFor(); const art = await P.locator('.dn-fr-art img').evaluate((i) => { const r = i.getBoundingClientRect(), k = Math.min(r.width / i.naturalWidth, r.height / i.naturalHeight), c = getComputedStyle(i); return { w: i.naturalWidth * k, h: i.naturalHeight * k, filter: c.filter, mask: c.maskImage, opacity: c.opacity }; });
  assert.ok(art.w * art.h >= 1920 * 1080 * 0.2, 'at least a fifth of the screen: ' + JSON.stringify(art)); assert.deepEqual([art.filter, art.mask, art.opacity], ['none', 'none', '1'], 'never recolored or masked');
  broken = true; await load('./identity/0008-b.svg'); await show('1-09'); await P.locator('.dn-fr-art .u-init').waitFor(); assert.equal(await P.locator('.dn-fr-art').innerText(), 'RDC');
}));

test('all twelve franchises are equal, and the TV is the same whoever is signed in: nobody’s own team is marked', { skip: !tools }, () => site(async ({ L, open }) => {
  const pages = []; for (const signIn of ['', OWNER, CM]) pages.push(await open('draft-night', { signIn })); for (const D of pages) await D.page.clock.pauseAt(new Date(new Date(L.now).getTime() + 600000));   // three pages, one frozen clock: a busy computer can't put one ahead
  const picture = async (D, at, ms) => { await D.to('draft-night/watch/' + at); await D.page.keyboard.press(' '); if (ms) { await D.page.keyboard.press('ArrowRight'); await D.run(ms); } else await D.run(300); await D.settleMotion(); return D.stage.evaluate((s) => [s.innerHTML.replace(/ (id|for|aria-labelledby)="[^"]*"/g, ''), [...s.querySelectorAll('.dn-body *, .dn-strip li, .dn-strip li *, .dn-tick *')].map((e) => { const c = getComputedStyle(e); return [c.color, c.backgroundColor, c.borderTopColor, c.fontSize, c.fontWeight].join(); }).join('|')]); };
  // 1.09 is the commissioner's own team (0008) on the clock and picking; at 1.02 the owner's (0002) is up; the end has all twelve
  for (const [at, ms] of [['1-02', 0], ['1-09', 0], ['1-09', 1500], ['1-10', 0], ['end', 0], ['end/13000', 0]]) { const [none, ...rest] = await Promise.all(pages.map((D) => picture(D, at, ms))); assert.ok(none[0].length > 2000, at); for (const r of rest) { { let i = 0; while (i < r[0].length && r[0][i] === none[0][i]) i++; assert.equal(r[0].slice(i - 60 < 0 ? 0 : i - 60, i + 120), none[0].slice(i - 60 < 0 ? 0 : i - 60, i + 120), at + ': the same words and marks'); } assert.equal(r[1], none[1], at + ': the same colors and sizes'); } }
  const P = pages[1].page; await pages[1].to('draft-night/watch/1-02'); await pages[1].run(300); await pages[1].settleMotion(); const strip = await P.locator('.dn-strip li').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e), n = getComputedStyle(e.querySelector('span')); return { now: e.classList.contains('is-now'), cls: e.className, size: [Math.round(r.width), Math.round(r.height), Math.round(r.top)].join(), look: [c.backgroundColor, c.borderTopColor, n.color, n.fontSize, n.fontWeight].join() }; }));
  assert.equal(strip.length, 12); assert.equal(new Set(strip.map((x) => x.size)).size, 1, 'twelve equal places'); assert.equal(strip.filter((x) => x.now).length, 1, 'only the team on the clock is marked'); assert.equal(new Set(strip.filter((x) => !x.now).map((x) => x.look + x.cls)).size, 1, 'the other eleven look the same'); await pages[1].shot('equal_1920');
  await pages[1].to('draft-night/watch/end'); await pages[1].run(300); const report = await P.locator('.dn-rt li').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return [Math.round(r.width), Math.round(r.height), c.backgroundColor, c.borderTopColor, e.className].join(); })); assert.equal(report.length, 12); assert.equal(new Set(report).size, 1, 'and so do the twelve in the report');
}));

test('an official pick, draft context and editorial coverage each look different and say what they are; nothing grades or advises', { skip: !tools }, () => site(async ({ open }) => {
  const before = (page) => page.route('**/data/center_articles.js', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const CENTER_ARTICLES = { issues: [{ headline: 'A made-up headline', dek: 'A made-up line of coverage.' }] };" }));   // normal builds have no coverage
  const D = await open('draft-night/watch/1-09', { signIn: CM, before }), P = D.page, look = (q) => P.locator('.is-tv ' + q).first().evaluate((e) => { const c = getComputedStyle(e), n = (x) => (x === 'rgba(0, 0, 0, 0)' ? 'none' : x); return { text: e.innerText.trim(), back: n(c.backgroundColor), line: c.borderLeftStyle }; }), words = [];
  const read = async () => { await D.settleMotion(); words.push(await D.text()); };
  await P.keyboard.press('ArrowRight'); for (const ms of [1000, 1750, 3500, 3500, 6000, 6000, 6000]) { await D.run(ms); await read(); } assert.equal(await D.phase(), 'pick settle'); const official = await look('.dn-off'), context = await look('.dn-ctx'), contextTag = await look('.dn-ctx .dn-lbl'); assert.match(official.text, /^✓\s*Official · confirmed by MFL/i); assert.match(contextTag.text, /^Draft context$/i);
  const desk = await open('draft-night/controls', { signIn: CM, shared: D.context, before }); const both = async () => { await D.run(700); await desk.run(700); await D.run(300); await desk.run(300); }; await both(); assert.match(await desk.text(), /The TV window is open/);
  for (const name of [/UPS Center feature/, /At this pick before/, /Draft trends/, /Pick trades/, /Franchise recap/, /Owner’s record/, /Franchise’s earlier picks/, /Franchise achievements/, /League history/]) await desk.page.getByRole('switch', { name }).click(); await both(); let at = 0; while (!(await P.locator('.is-tv .dn-ctx.is-feature').count()) && at++ < 60) await D.run(1000); await read();
  const coverage = await look('.dn-ctx.is-feature'), coverageTag = await look('.dn-ctx.is-feature .dn-ed-tag'); assert.match(coverageTag.text, /^Editorial$/i); assert.match(coverage.text, /UPS Center coverage\. Not an official result\./); assert.equal(await P.locator('.is-tv .dn-side').getAttribute('aria-label'), 'Editorial coverage'); assert.equal(await P.locator('.is-tv .dn-ctx.is-feature .dn-lbl').count(), 0, 'not labeled as context'); await D.shot('editorial_1920');
  assert.equal(new Set([official.back, contextTag.back, coverageTag.back]).size, 3, 'three labels'); assert.deepEqual([context.line, coverage.line], ['solid', 'dashed']); assert.notEqual(context.back, coverage.back);
  for (const to of ['draft-night/watch/end', 'draft-night/watch/6-05', 'draft-night/recaps/0008']) { await D.to(to); await D.run(13000); await read(); }
  const text = words.join('\n').replace(/labeled as coverage\. No grades\./gi, ''); assert.ok(text.length > 4000); assert.doesNotMatch(text.replaceAll(coverage.text, ''), /\bgrades?\b|\bsteals?\b|\breach(ed)?\b|\bbusts?\b|\bsleepers?\b|\bwinners?\b|\blosers?\b|best pick|worst|should (have|take|pick)|recommend|\brat(ed|ing)\b|great pick|bad pick|good value|bargain/i);
}));

test('nothing private is read or shown: not a board, queue, note or rank kept in this browser, on the TV, the recaps, the controls or the viewer link', { skip: !tools }, () => site(async ({ open }) => {
  const D = await open('draft-room', { signIn: CM }), P = D.page; await P.evaluate(() => { for (const k of ['board', 'draftBoard', 'draft.board', 'draft.queue', 'draft.notes', 'mock', 'lr.targets', 'players.watch', 'viewingAsNotes', 'contacts']) for (const who of ['', '.0008', ':0008', '.74598.0008']) localStorage.setItem('ups2.f0.' + k + who, JSON.stringify({ PRIVATEWORD: ['PRIVATEWORD'] })); window.__read = []; const was = Storage.prototype.getItem; Storage.prototype.getItem = function (k) { window.__read.push(k); return was.call(this, k); }; });
  for (const to of ['draft-night', 'draft-night/recaps/0008', 'draft-night/controls', 'draft-night/viewer-link', 'draft-night/watch/1-09']) { await D.to(to); await D.run(1500); assert.doesNotMatch(await P.evaluate(() => document.documentElement.outerHTML), /PRIVATEWORD/, to); }
  await P.evaluate(() => { window.__read = []; }); await P.keyboard.press('ArrowRight'); for (let i = 0; i < 12; i++) await D.run(12000); assert.doesNotMatch(await D.text(), /PRIVATEWORD|@|my board|my queue|my notes?|your (board|queue|rank|notes?)/i);
  assert.deepEqual([...new Set(await P.evaluate(() => window.__read))].filter((k) => /board|queue|note|rank|mock|target|watch(?!er)|contact/i.test(k)), [], 'the show never opens them');
}));

test('the buttons on the TV are at least 44 px at every width, in one row inside the top bar, and cover nothing', { skip: !tools }, () => site(async ({ open }) => {
  const bad = [];
  for (const [width, height] of [[761, 1000], [900, 700], [1024, 768], [1280, 720], [1440, 900], [1920, 1080], [3840, 2160]]) for (const route of ['watch/1-12/60', 'watch/end', 'watch/connection', 'watch/fast', 'watch/order']) {
    const D = await open('draft-night/' + route, { signIn: CM, width, height }); await D.run(1500); await D.page.mouse.move(width / 2, height / 2); await D.run(400); await D.settleMotion();
    bad.push(...(await D.page.evaluate(() => {
      const s = document.querySelector('.is-tv .dn-stage'), all = (q) => [...s.querySelectorAll(q)].filter((e) => e.getClientRects().length), tools = all('.dn-tool'), bar = s.querySelector('.dn-top').getBoundingClientRect(), out = []; if (tools.length < 2) out.push('no buttons');
      if (getComputedStyle(s.querySelector('.dn-tools')).opacity !== '1') out.push('not showing'); if (new Set(tools.map((e) => Math.round(e.getBoundingClientRect().top))).size !== 1) out.push('more than one row');
      const others = [...all('.dn-top > :not(.dn-tools)'), ...all('.dn-behind, .dn-band, .dn-notes p, .dn-strip, .dn-tick, .dn-body *').filter((e) => e.childElementCount === 0 || e.matches('p, .dn-strip, .dn-band'))];
      for (const e of tools) { const r = e.getBoundingClientRect(), what = e.textContent; if (r.height < 43.9 || r.width < 43.9) out.push(`${what} is ${Math.round(r.width)} by ${Math.round(r.height)}`); if (e.scrollWidth > e.clientWidth + 1 || r.height > Math.max(48, innerWidth / 38)) out.push(what + ' wraps or is cut off'); if (r.top < bar.top - 0.5 || r.bottom > bar.bottom + 0.5) out.push(what + ' leaves the bar');
        for (const o of others) { const x = o.getBoundingClientRect(); if (x.width && x.right > r.left + 0.5 && x.left < r.right - 0.5 && x.bottom > r.top + 0.5 && x.top < r.bottom - 0.5) out.push(`${what} covers ${o.className || o.tagName} ${o.textContent.slice(0, 20)}`); } }
      return out;
    })).map((x) => `${width} ${route}: ${x}`)); if (route === 'watch/1-12/60' || route === 'watch/order') await D.shot(`buttons_${route.split('/')[1]}_${width}`); await D.page.close();
  }
  assert.deepEqual(bad, []);
}));

test('keyboard and screen reader: space, arrows, Tab, a visible ring, and no commissioner control on the TV', { skip: !tools }, () => site(async ({ open }) => {
  const D = await open('draft-night/watch/1-09/1'), P = D.page, tool = (n) => P.locator('.dn-tools').getByText(n, { exact: true }); assert.equal(await P.locator('.dn-tools').evaluate((e) => getComputedStyle(e).opacity), '0', 'out of the way');
  for (const id of ['#ups-header', '#ups-ribbon', '#ups-footer']) assert.equal(await P.locator(id).isVisible(), false); assert.doesNotMatch(await D.text(), /\bTake\b|Skip segment|Mute|Manual|Return to board/);
  await P.keyboard.press(' '); assert.equal(await tool('Play').count(), 1); const clock = await P.locator('.dn-clk').textContent(); await D.run(5000); assert.equal(await P.locator('.dn-clk').textContent(), clock); await P.keyboard.press(' '); await D.run(3000); assert.notEqual(await P.locator('.dn-clk').textContent(), clock);
  await P.keyboard.press('ArrowRight'); await D.run(500); assert.match(await D.phase(), /^pick/); assert.match(await P.locator('.dn-trk').innerText(), /PICK 9/); await P.keyboard.press('ArrowLeft'); await D.run(500); assert.match(await P.locator('.dn-trk').innerText(), /PICK 8/);
  await P.locator('#ups-h1').focus(); await P.keyboard.press('Tab'); assert.equal(await P.evaluate(() => document.activeElement.textContent), 'Back a pick'); await D.run(400); await D.settleMotion(); const ring = await P.evaluate(() => { const s = getComputedStyle(document.activeElement); return [s.outlineStyle, parseFloat(s.outlineWidth) >= 2, getComputedStyle(document.querySelector('.dn-tools')).opacity]; }); assert.deepEqual(ring, ['solid', true, '1']);
  await tool('Leave').click(); await D.run(300); assert.equal(await D.h1(), 'Draft Night'); assert.equal(await P.locator('#ups-header').isVisible(), true); assert.equal(await P.locator('.dn-show.is-tv').count(), 0);
}));

test('less motion: nothing on the show moves', { skip: !tools }, () => site(async ({ open }) => {
  const D = await open('draft-night/watch/1-09/450'); await D.page.evaluate(() => { window.__moves = 0; new MutationObserver(() => { window.__moves += document.getAnimations().filter((a) => a.effect.getComputedTiming().activeDuration > 1).length; }).observe(document.querySelector('.dn-stage'), { subtree: true, childList: true }); });
  for (const ms of [1000, 1500, 3500, 3500, 18500]) { await D.run(ms); await D.page.evaluate(() => new Promise((r) => queueMicrotask(r))); } assert.equal(await D.page.evaluate(() => window.__moves), 0); assert.equal(await D.phase(), 'pick settle');
}, { reducedMotion: 'reduce' }));

test('the commissioner’s pages are closed to everyone else, by address too, and close with the sign-in', { skip: !tools }, () => site(async ({ open }) => {
  for (const signIn of ['', OWNER]) { const D = await open('draft-night', { signIn, width: 1440, height: 900 }); assert.doesNotMatch(await D.text(), /Controls|Rehearsal|Viewer link/); for (const r of ['controls', 'rehearsal', 'viewer-link', 'watch/fast', 'watch/connection', 'watch/order']) { await D.to('draft-night/' + r); assert.match(await D.text(), /This page isn’t open to you/, r); assert.equal(await D.page.locator('.dn-ct-mons, .dn-btns, .dn-scn, .dn-stage').count(), 0, r); } }
  const C = await open('draft-night/watch/fast', { signIn: CM }); assert.match(await C.text(), /Nothing here reaches MFL/); await C.page.evaluate(() => { location.hash = '#/draft-night/controls'; }); await C.run(400); assert.equal(await C.page.locator('.dn-ct-mons .is-monitor').count(), 2);
  await C.page.locator('.ush-acct').click(); await C.page.locator('.upn, [role=menu]').getByText(/^Signed in/).first().click(); await C.page.locator('.udlg').getByRole('button', { name: 'Sign out' }).click(); await C.run(400); assert.match(await C.text(), /This page isn’t open to you/); assert.equal(await C.page.locator('.dn-ct-mons').count(), 0);
}));

test('the controls run the TV in the other window, and say so when there isn’t one', { skip: !tools }, () => site(async ({ open }) => {
  const C = await open('draft-night/controls', { signIn: CM, width: 1440, height: 1100 }), press = async (n) => { await C.page.getByRole('button', { name: n, exact: true }).click(); await C.run(300); }, air = () => C.page.locator('.dn-ct-mons figcaption').first().innerText();
  assert.match(await C.text(), /No TV window is open/); const ticks = () => C.page.locator('.dn-ct-slot').evaluateAll((l) => l.map((i) => i.getAttribute('aria-checked') === 'true')); assert.deepEqual(await ticks(), [true, true, true, true, true, true, true, true, false], 'the switches show what is on'); await press('Next pick'); assert.match(await air(), /The pick is in · 0:0\d of 0:41/); assert.match(await C.text(), /On air\s*1\.01 the pick is in/); await press('Skip segment'); assert.match(await air(), /Franchise card/); await press('Return to board'); assert.match(await air(), /The board/); await press('Replay last'); assert.match(await air(), /The pick is in/); assert.match(await C.text(), /REPLAY\s*Replay of the 2026 draft|Replay\s*Replay of the 2026 draft/); assert.doesNotMatch(await C.text(), /Live league draft|\bSample\b/); await press('Pause presentation'); assert.match(await air(), /Paused/); await press('Resume presentation'); await press('Return to board');
  const T = await open('draft-night/watch/1-09/1', { shared: C.context }), both = async (ms = 700) => { await T.run(ms); await C.run(ms); await T.run(300); await C.run(300); }; await both(); assert.match(await C.text(), /The TV window is open/);
  await press('Next pick'); await both(); assert.match(await T.phase(), /^pick/); await press('Pause presentation'); await both(); assert.match(await T.text(), /THE SHOW IS PAUSED[\s\S]*on the clock at 1\.10\. The draft goes on/); await T.shot('paused_1920'); await press('Resume presentation');
  await press('Manual'); await both(); const was = await T.phase(); await T.run(30000); assert.equal(await T.phase(), was, 'manual holds'); await C.run(300); await T.run(600); await C.run(300); await press('Take'); await both(); assert.notEqual(await T.phase(), was);
  await press('Automatic'); await both(); await press('Correction: 1.09 under review'); await both(); assert.match(await T.text(), /1\.09 is under review by the commissioner/); assert.doesNotMatch(await T.page.locator('.dn-tick').innerText(), /1\.09/);
  assert.match(await T.page.locator('.dn-off').innerText(), /under review/i, 'the card may stay, with its badge'); await press('Return to board'); await both(); assert.match(await T.page.locator('.dn-chk').innerText(), /^1\.09 is still being checked\.$/); const mine = T.page.locator('.dn-strip li', { hasText: 'RDC' }); assert.match(await mine.innerText(), /1 made/, '1.07, and not 1.09'); await T.shot('checking_1920'); assert.deepEqual(await fit(T.page), []); await T.page.setViewportSize({ width: 1280, height: 720 }); await T.run(300); assert.deepEqual(await fit(T.page), []); await T.shot('checking_1280'); await T.page.setViewportSize({ width: 1920, height: 1080 });
  // any other tab on this site can speak on the same channel, and the TV takes nothing from it
  const X = await open('draft-night', { shared: C.context }), stray = (name, arg, more = {}) => X.page.evaluate((m) => new BroadcastChannel('ups-draft-night').postMessage(m), { to: 'tv', name, arg, ...more }); await T.run(300); const before = await T.phase(); await stray('review', '1.09'); await stray('replayLast'); await stray('next'); await both(1500); assert.equal(await T.phase(), before); assert.match(await T.text(), /1\.09 is under review/, 'a stray message clears nothing');
  await C.page.getByRole('switch', { name: /UPS Center feature/ }).click(); await both(); await C.page.getByRole('switch', { name: /Pick trades/ }).click(); await both(1500); assert.deepEqual(await ticks(), [true, true, false, true, true, true, true, true, true]);
}));

test('a TV window without the commissioner’s sign-in takes no command, even one that claims to come from the controls', { skip: !tools }, () => site(async ({ open }) => {
  for (const signIn of ['', OWNER]) {
    const T = await open('draft-night/watch/1-09/1', { signIn }), X = await open('draft-night', { shared: T.context }), now = async () => [await T.phase(), await T.page.locator('.dn-trk').innerText(), /show is paused/i.test(await T.text())]; const was = await now(); assert.deepEqual([was[0], was[2]], ['board', false]);
    await X.page.evaluate(() => { const b = new BroadcastChannel('ups-draft-night'); for (const name of ['next', 'replayLast', 'pause']) b.postMessage({ to: 'tv', name, from: 'commissioner' }); }); await T.run(600); assert.deepEqual(await now(), was, 'signed in as ' + (signIn || 'nobody')); await X.page.close(); await T.page.close();
  }
}));

test('the Draft Room and Draft Night name the same original franchise for every pick on the Draft Room’s own grid', { skip: !tools }, (t) => site(async ({ open }) => {
  const R = await open('rookie-draft/draft-room', { signIn: OWNER, width: 1440, height: 900 }), next = R.page.locator('[data-fk="replay-next"]'); for (let i = 0; i < 80 && (await next.count()) && (await next.isEnabled()); i++) { await next.click(); await R.run(50); }   // to the end: every pick with the team that used it
  const grid = R.page.locator('[data-fk="lr-layout:grid"]'); if (await grid.count()) await grid.click(); await R.run(300);
  const room = new Map(await R.page.locator('.dm-grid td').evaluateAll((l) => l.map((c) => [c.querySelector('.dm-no').textContent, c.querySelector('.dm-via')?.textContent ?? null]))); if (![...room.values()].some(Boolean)) { t.skip('this copy of the Draft Room doesn’t show “via” yet: that comes with desktop2-restore-draft'); return; }
  // four were traded while they were on the clock, so both are read once the draft is over
  const T = await open('draft-night/recaps'), ours = new Map(); for (const id of ['0001', '0002', '0003', '0004', '0005', '0006', '0007', '0008', '0009', '0010', '0011', '0012']) { await T.to('draft-night/recaps/' + id); for (const [label, text] of await T.page.locator('.dn-grid.is-franchise li').evaluateAll((l) => l.map((e) => [e.querySelector('b').textContent, e.innerText]))) ours.set(label, text.match(/via .+$/m)?.[0].trim() ?? null); }
  assert.equal(room.size, 72); assert.equal(ours.size, 72); assert.deepEqual([...room].filter(([l, via]) => ours.get(l) !== via).map(([l, via]) => [l, via, ours.get(l)]), []); assert.equal([...room.values()].filter(Boolean).length, 49);
}));

test('a rehearsal can’t be taken for the real thing, and shows each problem the way it should look', { skip: !tools }, () => site(async ({ open }) => {
  const list = await open('draft-night/rehearsal', { signIn: CM, width: 1440, height: 1100 }); await list.shot('rehearsal_list_1440'); assert.match(await list.text(), /Proposed/); const D = await open('draft-night/watch/connection', { signIn: CM }), P = D.page, look = async (what, ms, re, not) => { await D.to('draft-night/watch/' + what); await D.run(ms); await D.settleMotion(); const t = await D.text(); assert.match(t, re, what); if (not) assert.doesNotMatch(t, not, what); assert.match(t, /REHEARSAL\s*Nothing here reaches MFL, Discord or the league/, what); assert.doesNotMatch(t, /\bREPLAY\b|OFFICIAL (PICKS|REPORT|·)|CONFIRMED BY MFL ·/i, what); await D.shot('rehearse_' + what + '_1920'); assert.deepEqual(await fit(P), [], what); };
  await look('connection', 62000, /Connection to MFL lost\. Last checked at/); const lime = await P.locator('.dn-band').evaluate((e) => getComputedStyle(e).backgroundColor); assert.notEqual(lime, 'rgb(198, 255, 0)');
  await look('unconfirmed', 10000, /A pick at 1\.09 is waiting for MFL to confirm it/, /Cooper/); await look('round6', 66000, /under review and isn’t shown as official\. Round 6 is for defensive players, kickers and punters/, /Practice Player/); await look('duplicate', 66000, /already selected at 1\.09/);
  await look('contract', 34000, /Not confirmed[\s\S]*The pick stands/); await look('undo', 42000, /CORRECTION[\s\S]*isn’t official any more/); await look('fast', 20000, /The picks are in|more picks? in/i); await look('traded', 12000, /ON THE CLOCK[\s\S]*Gride/); await look('finish', 230000, /REHEARSAL/);
}));

test('the Round 6 order reveal: a pretend draw, tile by tile from 6.12, and it says so the whole time', { skip: !tools }, () => site(async ({ open }) => {
  const D = await open('draft-night/watch/order', { signIn: CM }), P = D.page, tiles = () => P.locator('.dn-or li').evaluateAll((l) => l.map((e) => e.innerText.replace(/\s+/g, ' ')));
  assert.equal(await D.h1(), 'ROUND 6 ORDER REVEAL2027'); let t = await tiles(); assert.equal(t.length, 12); assert.match(t[0], /^6\.12/); assert.match(t[11], /^6\.01/); assert.ok(t.every((x) => /To come$/.test(x))); assert.match(await D.text(), /SAMPLE[\s\S]*It isn’t the 2027 order, and nothing is saved or published/);
  await D.run(4500); assert.match((await tiles())[0], /Revealing/); await D.run(20500); t = await tiles(); assert.ok(t.slice(0, 4).every((x) => !/To come|Revealing/.test(x))); await D.run(5000); await D.settleMotion(); await D.shot('order_1920'); assert.deepEqual(await fit(P), []); assert.match(await P.locator('.dn-or-left').innerText(), /STILL TO BE PLACED · \d FRANCHISES, EQUAL CHANCES/);
  await P.keyboard.press(' '); const was = JSON.stringify(await tiles()); await D.run(15000); assert.equal(JSON.stringify(await tiles()), was, 'paused'); for (let i = 0; i < 12; i++) await P.keyboard.press('ArrowRight'); await D.run(300); t = await tiles(); assert.equal(new Set(t.map((x) => x.replace(/^6\.\d\d /, ''))).size, 12, 'every franchise once'); assert.match(await D.text(), /ALL 12 PLACED/); assert.equal((await D.said()).filter((x) => /^Sample\. 6\./.test(x)).length > 0, true);
  for (const [width, height] of [[1280, 720], [375, 812], [320, 640]]) { await P.setViewportSize({ width, height }); await D.run(300); assert.equal(await P.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.dn-or-body *')].every((e) => e.getBoundingClientRect().right <= innerWidth + 1)), true, width); await D.shot('order_' + width); }
}));

test('the controls as approved, at every width', { skip: !tools }, () => site(async ({ open }) => {
  for (const [width, height] of [[1600, 1100], [1440, 1100], [1024, 1100], [375, 812], [320, 640]]) {
    const D = await open('draft-night/controls', { signIn: CM, width, height }), P = D.page; for (let i = 0; i < 9; i++) { await P.getByRole('button', { name: 'Next pick', exact: true }).click(); await D.run(300); } await D.run(29000); const t = await D.text();
    for (const re of [/Commissioner · Draft Night controls/, /verified commissioner/, /Rehearsal is a separate space/, /The presentation never blocks it/, /Program · on air/, /Settle · 0:\d\d of 0:45/, /Preview · next/, /Back to the board/, /Last MFL-confirmed\s*1\.09/, /On air\s*1\.09 settle/, /Viewer link[\s\S]*Read-only, this event only[\s\S]*Not available[\s\S]*When the draft ends/, /0 clips cleared for 2026/, /Identical for all 12/, /Cut to it/]) assert.match(t, re, width + ' ' + re);
    for (const n of ['Copy link', 'Revoke now']) assert.equal(await P.getByRole('button', { name: n }).isDisabled(), true); assert.equal(await P.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, width);
    if (SHOTS) { await D.settleMotion(); await P.screenshot({ path: path.join(SHOTS, `controls_${width}.png`), fullPage: width < 1400 }); } await P.close();
  }
}));

/** A made-up league server in front of a page: a draft that is under way. w.made: how many picks it has. */
function liveDraft(L) {
  const R = readRooms(APP).draft, start = L.now, shift = start - R.picks[7][4] * 1000 - 60000, w = { made: 8, down: false, contracts: undefined, bump: 0 }, asked = [], made = [];
  /** A pick is stamped when it's first served, never later than the server's own clock. */
  const stamp = (i, t, at) => (made[i] ??= Math.min(Math.round((t * 1000 + shift) / 1000), Math.floor(at / 1000)));
  const board = (at) => ({ event: { id: 'draft', opensAt: start - 86400000, until: null }, order: R.order, holders: [], contracts: w.contracts, trades: R.trades.map((t) => [t[0] + Math.round(shift / 1000), ...t.slice(1)]), picks: R.picks.slice(0, w.made).map((p, i) => [...p.slice(0, 4), stamp(i, p[4], at), p[5]]) });
  const before = async (page) => {
    await page.exposeFunction('__board', async (p) => { asked.push(p); if (w.down) return null; const at = await page.evaluate(() => Date.now()); return { status: 200, body: { ok: true, notConfirmed: ['SECRET'], ranks: ['SECRET'], email: 'SECRET', phone: 'SECRET', status: 'ok', event: 'draft', season: '2026', version: w.made * 100 + w.bump, mflReadAt: at, behind: false, asOf: at, readAgain: { in: 40000, sooner: 20000 }, queue: 'SECRET', board: { ...board(at), note: 'SECRET' } } }; });
    await page.route('**/components/draft_night/server.js', (r) => r.fulfill({ contentType: 'text/javascript', body: "import { ROOMS_REPLAY } from '../../data/live_rooms_replay.js'; export const SHOW_SERVER = { practice: true, league: ROOMS_REPLAY, read: async (p) => { window.__waiting = (window.__waiting || 0) + 1; try { const a = await window.__board(p); if (!a) throw new Error('no'); return a; } finally { window.__waiting -= 1; } } };" }));
  };
  // the pretend clock waits for the made-up server, so a busy computer can't look like a lost connection
  const beat = async (D, ms) => { for (let t = 0; t < ms; t += 1000) { await D.run(1000); while (await D.page.evaluate(() => window.__waiting > 0)) await D.page.waitForTimeout(5); } };
  return { w, asked, before, beat };
}
test('a live draft, with a made-up server in front of the page: it follows confirmed picks, survives a lost connection, and only ever asks for the board', { skip: !tools }, () => site(async ({ L, open }) => {
  const live = liveDraft(L), { w, asked } = live, D = await open('draft-night', { before: live.before }), P = D.page, beat = (ms) => live.beat(D, ms);
  await P.getByRole('link', { name: 'Watch the live draft' }).click(); await D.stage.waitFor(); await beat(2000); assert.match(await D.text(), /LIVE/); assert.doesNotMatch(await D.text(), /REPLAY|REHEARSAL/); assert.match(await P.locator('.dn-fn').innerText(), /Real Deal Creel/); assert.equal(await P.locator('.dn-tools').getByText(/^(Pause|Next pick|Back a pick)$/).count(), 0, 'nothing to pause or move');
  await beat(3000); await D.shot('live_board_1920'); w.made = 9; await beat(23000); assert.match(await D.phase(), /^pick/); assert.match(await P.locator('.dn-strip .is-now').innerText(), /Blake Bombers/); await D.shot('live_pick_1920'); await beat(24000); assert.equal(await D.phase(), 'pick settle'); assert.match(await P.locator('.dn-l3-c').innerText(), /rookie contract · scheduled/i, 'nobody has said MFL has it'); assert.doesNotMatch(await D.text(), /Connection to MFL lost/, 'no false alarm'); await D.shot('live_settled_1920');
  w.down = true; await beat(24000); assert.match(await D.text(), /Connection to MFL lost\. Last checked at/); w.made = 10; w.down = false; await beat(90000); assert.match(await P.locator('.dn-strip .is-now').innerText(), /Gride/); assert.doesNotMatch(await P.evaluate(() => document.documentElement.outerHTML), /SECRET/);
  assert.ok(asked.length > 3); for (const p of asked) assert.match(p, /^draft\/board(\?since=\d+)?$/);
}));
test('the controls in a live draft: the red band, when MFL was read, how far behind the show is, what MFL shows of the contracts, and nothing that could make a pick', { skip: !tools }, () => site(async ({ L, open }) => {
  const live = liveDraft(L), { w } = live, C = await open('draft-night/controls', { signIn: CM, before: live.before }), P = C.page, sync = () => P.locator('.dn-ct-rail .dn-ct-sec').first().innerText(), band = P.locator('.dn-ct-band'); await live.beat(C, 3000);
  assert.match(await band.getAttribute('class'), /is-live/); assert.match(await band.innerText(), /Live[\s\S]*Live league draft · picks entered in the Draft Room go to MFL and are announced to the league[\s\S]*Rehearsal is a separate space/); const red = await band.evaluate((e) => getComputedStyle(e).backgroundColor);
  assert.match(await sync(), /MFL last read\s+\d+:\d\d [AP]M · \d+ s ago/); assert.match(await sync(), /MFL\s+Connected/); assert.match(await sync(), /Rookie contracts\s+Not known: the league’s server doesn’t send this yet/); assert.match(await sync(), /Lag\s+0 s · the show is up to date/); await C.shot('controls_live_1920');
  await P.getByRole('button', { name: 'Manual' }).click(); w.made = 10; w.contracts = { '1.01': 'applied', '1.02': 'failed', '1.03': 'pending' }; await live.beat(C, 30000); assert.match(await sync(), /Lag\s+\d+ s · 2 picks waiting for the show/); assert.match(await sync(), /1 in MFL · 1 being checked · 1 not confirmed · 7 not known/); assert.match(await sync(), /On the clock\s+1\.11/, 'the draft goes on');
  for (const no of ['Next pick', 'Play the replay', 'Pause the replay']) assert.equal(await P.getByRole('button', { name: no }).isVisible(), false, no); assert.equal(await P.getByRole('button', { name: /make|enter|submit|undo|send/i }).count(), 0); w.down = true; await live.beat(C, 45000); assert.match(await sync(), /MFL\s+Connection lost/); assert.doesNotMatch(await P.evaluate(() => document.documentElement.outerHTML), /SECRET/);
  const R = await open('draft-night/controls', { signIn: CM }); assert.match(await R.page.locator('.dn-ct-band').getAttribute('class'), /is-replay/); assert.notEqual(await R.page.locator('.dn-ct-band').evaluate((e) => getComputedStyle(e).backgroundColor), red, 'a recording never has the red band'); assert.doesNotMatch(await R.text(), /Live league draft/);
}));
test('the order reveal from the commissioner’s desk: Program and Preview, by hand or by itself, with the TV in another window, and nobody told a franchise early', { skip: !tools }, () => site(async ({ open }) => {
  const C = await open('draft-night/controls', { signIn: CM }), P = C.page; await P.getByRole('link', { name: 'Round 6 Order Reveal' }).click(); await P.locator('h1', { hasText: 'Round 6 Order Reveal controls' }).waitFor(); await C.run(400); assert.equal(await C.h1(), 'Commissioner · Round 6 Order Reveal controls'); const main = () => P.locator('main').innerText(), mon = (n) => P.locator('.dn-ct-mon').nth(n), press = async (name, D = C) => { await P.getByRole('button', { name, exact: true }).click(); await C.run(700); if (D !== C) { await D.run(700); await C.run(700); } };
  assert.match(await main(), /No TV window is open/); assert.match(await main(), /TV output\s+Not open/); assert.match(await main(), /Preview never says which franchise is next/); await press('Manual'); await press('Start'); await C.run(60000); assert.match(await mon(0).innerText(), /0 of 12 placed/, 'by hand, nothing starts by itself'); assert.match(await mon(1).innerText(), /Revealing 6\.12/);
  await press('Take: reveal 6.12'); assert.match(await mon(0).innerText(), /Revealing…/); await press('Take: open 6.12'); assert.match(await main(), /Last opened\s+6\.12/); assert.match(await main(), /Still to be placed\s+11/); await C.shot('reveal_controls_1920');
  const T = await open('draft-night/watch/order', { shared: C.context }); await T.run(1200); await C.run(700); assert.match(await main(), /The TV window is open/); assert.match(await main(), /TV output\s+Connected/); assert.match(await mon(0).innerText(), /0 of 12 placed/, 'Program is the TV’s own');
  await press('Manual', T); await press('Take: reveal 6.12', T); assert.match(await T.text(), /REVEALING 6\.12/i); assert.doesNotMatch(await mon(1).innerText(), /undefined|null/); await press('Take: open 6.12', T); const on = await T.stage.locator('.is-in').first().innerText(); assert.equal(await mon(0).locator('.is-in').first().innerText(), on, 'the same franchise in both'); await T.run(60000); assert.equal(await T.stage.locator('.is-in').count(), 1);
  await T.to('draft-night'); await C.run(500); assert.match(await main(), /TV output\s+Not open/, 'closed on purpose isn’t lost'); await P.getByRole('link', { name: 'The draft', exact: true }).click(); await P.locator('h1', { hasText: 'Draft Night controls' }).waitFor(); await C.run(300); assert.equal(await C.h1(), 'Commissioner · Draft Night controls');
  const V = await open('draft-night/controls/order', { signIn: OWNER }); assert.match(await V.text(), /isn’t open to you/); assert.equal(await V.page.locator('.dn-ct').count(), 0);
}));
test('the order reveal’s own page, where the calendar leads: open to everyone, no date invented, and practice only for the commissioner', { skip: !tools }, () => site(async ({ open }) => {
  for (const [signIn, practice] of [['', 0], [OWNER, 0], [CM, 1]]) { const D = await open('draft-night/round-6-order', { signIn, width: 1280, height: 720 }), t = await D.text(); assert.match(t, /Round 6 Order Reveal/); assert.match(t, /No date set/); assert.doesNotMatch(t, /\b(January|February|March|April|May|June|July|August)\b|\b20\d\d-\d\d|\d+:\d\d/); assert.equal(await D.page.getByRole('link', { name: 'Practice the reveal' }).count(), practice); await D.shot('order_page_1280' + (practice ? '_commish' : '')); await D.page.close(); }
}));
test('every research metric says what it is and how much it rests on, wherever it’s shown; plain facts don’t', { skip: !tools }, () => site(async ({ open }) => {
  const seen = new Set(), look = async (D, name) => { const bad = await D.page.evaluate(() => { const metric = /\b(QB|RB|WR|TE|DL|LB|DB|PK|PN)\d+ · first 3 seasons|\d+ of \d+ started|middle: |Not enough history/, out = [], show = document.querySelector('.is-tv .dn-body'), boxes = [...show.querySelectorAll('.dn-ctx, .dn-fcard')]; for (const b of boxes) { const has = metric.test(b.innerText), says = /UPS research metric · definition pending Advanced Analytics validation\. (Rank: at least 10 scoring weeks|Needs at least 5 finished picks)\./.test(b.innerText.replace(/\s+/g, ' ')); if (has !== says) out.push((has ? 'unlabeled: ' : 'labeled for nothing: ') + b.innerText.slice(0, 120)); if (says) out.push('ok'); } if (metric.test([...show.children].filter((c) => !c.matches('.dn-side, .dn-fcard')).map((c) => c.innerText).join(' '))) out.push('a metric outside a labeled panel'); return out; }); assert.deepEqual(bad.filter((x) => x !== 'ok'), [], name); if (bad.includes('ok')) seen.add(name.split(' ')[0]); };
  for (const spot of ['1-09', '3-02', '5-08', '6-03']) { const D = await open('draft-night'); await D.page.evaluate(() => localStorage.setItem('ups2.f0.draftnight.viewer', JSON.stringify({ pace: 'real' }))); await D.page.reload(); await D.page.waitForFunction(() => window.__upsReady); await D.to('draft-night/watch/' + spot + '/1');   // real time, so every panel gets its turn
    for (let i = 0; i < 9; i++) { await look(D, 'clock ' + spot + ' ' + i); if (/Owner’s record/i.test(await D.text())) { seen.add('owner'); await D.settleMotion(); assert.deepEqual(await fit(D.page), []); await D.shot('owner_' + spot); } await D.run(12000); if (!/^board/.test(await D.phase())) break; } await D.page.close(); }
  for (const spot of ['1-04', '2-06', '6-01']) { const D = await open('draft-night/watch/' + spot); await D.page.keyboard.press('ArrowRight'); for (let i = 0; i < 23; i++) { await D.run(2000); const on = await D.phase(); if (/^pick/.test(on)) await look(D, on.split(' ')[1] + ' ' + spot); } await D.page.close(); }
  for (const k of ['clock', 'owner', 'before', 'settle']) assert.ok(seen.has(k), k + ' was checked');
}));

test('the viewer link is plainly not available, and asks for nothing', { skip: !tools }, () => site(async ({ open, asked }) => {
  const D = await open('draft-night/viewer-link', { signIn: CM, width: 1440, height: 900 }), n = asked.length; assert.match(await D.text(), /The viewer link isn’t available yet/); for (const b of ['Create the link', 'Copy link', 'Revoke now']) assert.equal(await D.page.getByRole('button', { name: b }).isDisabled(), true); assert.equal(await D.page.locator('main input').count(), 0); assert.equal(asked.length, n); await D.shot('viewer_link_1440');
}));

test('starting a replay, and every franchise’s recap', { skip: !tools }, () => site(async ({ open }) => {
  const D = await open('draft-night', { width: 375, height: 812, colorScheme: 'light' }), P = D.page; assert.match(await D.text(), /No draft is running/); await D.shot('start_375'); await P.getByRole('button', { name: 'Real time' }).click(); assert.equal(await P.getByRole('button', { name: 'Real time' }).getAttribute('aria-pressed'), 'true'); assert.equal(await P.evaluate(() => document.activeElement.textContent), 'Real time');
  await P.getByLabel('Start at').selectOption('1-09'); await P.getByRole('link', { name: /^Watch the 2026 replay/ }).click(); await P.locator('.dn-clk').waitFor(); await D.run(10000); assert.equal(await P.locator('.dn-clk').textContent(), '0:10'); await D.to('draft-night/recaps/0008'); assert.match(await D.text(), /Real Deal Creel[\s\S]*Omar Cooper Jr\. WR/); assert.deepEqual(await P.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.className)), []); await D.shot('recap_375');
  await P.getByRole('combobox', { name: 'Franchise' }).selectOption('0009'); await D.run(300); assert.match(await D.text(), /C-Town Chivalry[\s\S]*Caleb Downs/);
}));

test('no accessibility problem on any screen, in either theme', { skip: !tools }, () => site(async ({ open }) => {
  const bad = []; for (const colorScheme of ['dark', 'light']) for (const [name, route, ms] of [...REAL.filter((r) => !r[3]), ['start', 'draft-night', 0], ['recaps', 'draft-night/recaps', 0], ['controls', 'draft-night/controls', 0], ['rehearsal', 'draft-night/rehearsal', 0], ['order', 'draft-night/watch/order', 15000], ['link', 'draft-night/viewer-link', 0], ['lost', 'draft-night/watch/connection', 62000], ['contract', 'draft-night/watch/contract', 34000]]) {
    const D = await open(route, { signIn: CM, colorScheme }); if (ms) await D.run(ms); await D.settleMotion(); bad.push(...(await runAxe(D.page, tools.axe ?? tools.axeSource)).map((v) => `${colorScheme} ${name} ${v.id}: ${v.nodes[0]}`)); await D.page.close();
  }
  assert.deepEqual(bad, []);
}));
