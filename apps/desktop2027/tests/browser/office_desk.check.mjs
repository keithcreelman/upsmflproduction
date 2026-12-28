// The parts of the Front Office every page shares, on the league's own saved data: the header that folds and stays, the plan panel and its width, the roster's
// filters and column sets, the whole league's actions, the teams and contracts pages, and the filters on Activity & History.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadTools } from './harness.mjs';
import { createLocalPreview } from '../../scripts/preview_standings.mjs';
import { readPinnedProjection } from '../../scripts/lib/hosted_snapshot.mjs';
const tools = loadTools(), APP = fileURLToPath(new URL('../../', import.meta.url));

test('the office: header, plan panel, roster filters and columns, league pages and activity filters', { skip: !tools, timeout: 110000 }, async () => {
  const server = createLocalPreview(readPinnedProjection(APP), { reviewZip: null }); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`, errors = [], sent = []; let browser;
  try {
    browser = await tools.pw.chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1920, height: 900 } })).newPage(); page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(e.message)); page.on('request', (r) => { if (r.method() !== 'GET') sent.push(r.url()); });
    await page.addInitScript(() => localStorage.setItem('ups2.f0.viewingAs', '"0008"')); const ready = () => page.waitForFunction(() => window.__upsReady); await page.goto(`${base}/`); await ready();
    const to = async (at) => { await page.evaluate((r) => { location.hash = `#/front-office/${r}`; }, at); await page.locator('.fo-body').waitFor(); await page.waitForTimeout(200); }, body = page.locator('.fo-body'), again = async (at) => { await page.reload(); await ready(); await to(at); };
    const count = async () => Number((await page.locator('.fo-count').innerText()).match(/^(\d+) players?/)[1]), heads = () => page.locator('.fo-contracts thead').innerText();
    // the header: folds, stays folded on the next visit, and stays on screen while the page scrolls
    await to('roster-and-contracts'); const more = page.locator('[data-fk="fo-more"]'), open = () => page.locator('#fo-cap').isVisible(), was = await open(); await more.click(); assert.equal(await open(), !was); await again('roster-and-contracts'); assert.equal(await open(), !was, 'remembered');
    await page.evaluate(() => scrollTo(0, 600)); await page.waitForTimeout(200); const bar = await page.locator('.fo-bar').boundingBox(); assert.ok(bar.y >= 0 && bar.y < 200, `header at ${bar.y} after scrolling`); await page.evaluate(() => scrollTo(0, 0));
    // the plan panel: resized by keyboard, remembered, and folded to a strip
    const wide = async () => Math.round((await page.locator('.fo-panel-box').boundingBox()).width), first = await wide(); await page.locator('.fo-grip').focus(); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); const now = await wide(); assert.ok(now > first, `${first} to ${now}`);
    await again('roster-and-contracts'); assert.equal(await wide(), now, 'its width is remembered'); await page.locator('[data-fk="fo-hide"]').click(); assert.equal(await page.locator('.fo-strip').count(), 1); await again('contract-actions'); assert.equal(await page.locator('.fo-strip').count(), 1, 'stays folded');
    // the roster: position, situation and name each narrow it, by the number the menu gives
    await to('roster-and-contracts'); const all = await count(); assert.ok(all > 27); await page.locator('#fo-pos').getByRole('button', { name: 'WR', exact: true }).click(); const wr = await count(); assert.ok(wr > 0 && wr < all); await page.locator('#fo-pos').getByRole('button', { name: 'All', exact: true }).click(); assert.equal(await count(), all);
    const picks = await page.locator('#fo-status option').evaluateAll((os) => os.map((o) => [o.value, Number(o.textContent.match(/\((\d+)\)$/)?.[1])])); assert.ok(picks.length >= 20, `${picks.length} situations`); for (const [value, n] of picks.filter(([, n]) => n > 0)) { await page.locator('#fo-status').selectOption(value); assert.equal(await count(), n, value); } await page.locator('#fo-status').selectOption('all');
    await page.locator('#fo-search').fill('crosby'); assert.equal(await count(), 1); await page.locator('#fo-search').fill('');
    // the six views differ, and the one chosen is kept
    const seen = new Set(), show = (set) => page.locator('.fo-views').getByRole('button', { name: set, exact: true }).click(); for (const set of ['Roster Overview', 'Matchups & Projections', 'Upcoming Schedule', 'Contracts & Cuts', 'Performance', 'Next Season']) { await show(set); seen.add(await heads()); } assert.equal(seen.size, 6); const last = await heads(); await again('roster-and-contracts'); assert.equal(await heads(), last); await show('Roster Overview');
    // compact density: rows get shorter, the choice is kept, and the column names stay in view while the list scrolls
    const row = async () => (await page.locator('.fo-contracts tbody tr:not(.dt-group)').first().boundingBox()).height, roomy = await row(), keep = (density) => page.evaluate((d) => { const k = 'ups2.f0.prefs'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) ?? '{}'), density: d })); }, density);
    await keep('compact'); await again('roster-and-contracts'); const tight = await row(); assert.ok(tight < roomy, `${tight} against ${roomy}`); await again('roster-and-contracts'); assert.equal(await row(), tight, 'kept on the next visit');
    await page.evaluate(() => scrollTo(0, 700)); await page.waitForTimeout(200); const under = await page.evaluate(() => { const bar = document.querySelector('.fo-bar').getBoundingClientRect(); return [...document.querySelectorAll('.fo-contracts thead th[data-column]')].map((th) => { const r = th.getBoundingClientRect(); return [Math.round(r.top - bar.bottom), th.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))]; }); }); assert.ok(under.length > 5 && under.every(([gap, seen]) => gap === 0 && seen), `column names right under the header, nothing over them: ${JSON.stringify(under)}`); await page.evaluate(() => scrollTo(0, 0)); await keep('comfortable'); await again('roster-and-contracts'); assert.equal(await row(), roomy);
    // the whole league: more actions than one team has, and every team named
    await to('contract-actions'); const states = async () => Number((await page.locator('.fo-states .ubtn').first().innerText()).match(/\d+/)[0]), mine = await states(); await body.getByRole('button', { name: 'Whole league', exact: true }).click(); assert.ok(await states() > mine * 5);
    await to('cap-plan/teams'); assert.equal(await body.locator('table').first().locator('tbody tr').count(), 13, '12 teams and the league'); await to('cap-plan/contracts'); assert.ok(await count() > 400);
    // activity: a name, a period and another team each change the list; nothing typed is lost on the way
    await to('activity-and-history'); const events = () => body.locator('.fo-event').count(), full = await events(); assert.ok(full > 5); await page.locator('#fo-activity-search').fill('godwin'); const some = await events(); assert.ok(some > 0 && some < full); for (const t of await body.locator('.fo-event').allInnerTexts()) assert.match(t, /Godwin/); await page.locator('#fo-activity-search').fill('');
    const whose = await body.innerText(); await page.locator('#fo-activity-team').selectOption('0002'); await page.waitForTimeout(150); assert.notEqual(await body.innerText(), whose); await body.getByRole('button', { name: 'Clear filters', exact: true }).click(); assert.equal(await page.locator('#fo-activity-team').inputValue(), '0008');
    assert.deepEqual([errors, sent], [[], []]);
  } finally { await browser?.close(); await new Promise((r) => server.close(r)); }
});
