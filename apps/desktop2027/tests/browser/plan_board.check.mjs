// My plan as one board: the four seasons, a choice made on the row, what it does to each season, and the way back. Contract Actions keeps what is open in view.
// The league's real rosters, from the pinned copy. Axe, sideways scroll, nothing sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadTools, runAxe } from './harness.mjs';
import { createLocalPreview } from '../../scripts/preview_standings.mjs';
import { readPinnedProjection } from '../../scripts/lib/hosted_snapshot.mjs';
const tools = loadTools(), APP = fileURLToPath(new URL('../../', import.meta.url)), SHARED = /pp-num/;   // the shared portrait's initials: see office_plans_rulings

test('the plan board: a choice changes the seasons, can be changed and undone, and the auction page reads the same plan', { skip: !tools, timeout: 110000 }, async () => {
  const server = createLocalPreview(readPinnedProjection(APP), { reviewZip: null }); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`, errors = [], sent = []; let browser;
  try {
    browser = await tools.pw.chromium.launch();
    await Promise.all([[1440, 'dark'], [375, 'light'], [320, 'hc']].map(async ([width, theme]) => {
      const page = await (await browser.newContext({ viewport: { width, height: 900 } })).newPage(); page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(e.message)); page.on('request', (r) => { if (r.method() !== 'GET') sent.push(r.url()); });
      await page.addInitScript((t) => { localStorage.setItem('ups2.f0.viewingAs', '"0008"'); localStorage.setItem('ups2.f0.prefs', JSON.stringify({ theme: t })); }, theme); await page.goto(`${base}/`); await page.waitForFunction(() => window.__upsReady);
      const to = async (at, ready) => { await page.evaluate((r) => { location.hash = `#/${r}`; }, at); await page.locator(ready).first().waitFor(); }, main = page.locator('#ups-main');
      const fits = async (at) => { assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, `${at} at ${width}`); assert.deepEqual((await runAxe(page, tools.axeSource)).map((v) => ({ ...v, nodes: v.nodes.filter((n) => !SHARED.test(JSON.stringify(n))) })).filter((v) => v.nodes.length), [], `${at} at ${width}, ${theme}`); };
      await to('front-office/cap-plan', '.fo-mine'); const tiles = page.locator('.fo-yr'), year = async (i) => (await tiles.nth(i).innerText()).replace(/\s+/g, ' ');
      assert.equal(await tiles.count(), 4); const start = await year(1); await fits('the board');
      // one season's room, line by line
      await tiles.nth(1).click(); assert.match(await main.locator('.fo-yr-how').innerText(), /How 2027 adds up/); await tiles.nth(1).click(); assert.equal(await main.locator('.fo-yr-how').count(), 0);
      // keep a player on the row itself: next season's room falls, the row says what it does, and one press takes it back
      const extend = main.locator('.fo-decs [data-fk^="fo-opt-"][data-fk$="Extend 1 year"]').first(), fk = await extend.getAttribute('data-fk'), chosen = main.locator(`[data-fk="${fk}"]`), stay = main.locator(`[data-fk="${fk.replace(/[^-]+$/, 'stay')}"]`);
      assert.equal(await stay.getAttribute('aria-pressed'), 'true'); await extend.click(); assert.equal(await chosen.getAttribute('aria-pressed'), 'true'); assert.equal(await stay.getAttribute('aria-pressed'), 'false'); const planned = await year(1); assert.notEqual(planned, start); assert.match(planned, /was/); await fits('with a move');
      await main.getByRole('button', { name: 'Undo', exact: true }).click(); assert.equal(await year(1), start); await main.getByRole('button', { name: 'Redo', exact: true }).click(); assert.equal(await year(1), planned);
      // the auction page starts from the same plan
      await to('auctions/prepare', '.ar-stand'); assert.match(await main.locator('.ar-stand').innerText(), /1 planned move and rookies counted/); await fits('Auctions, Prepare');
      await to('front-office/cap-plan', '.fo-mine'); await stay.click(); assert.equal(await year(1), start);
      // Contract Actions: what is open is in view, the rest one press away, and asking for one state opens it
      await to('front-office/contract-actions', '.fo-state'); assert.equal(await main.locator('section.fo-state.is-open').count(), 1); const later = main.locator('details.fo-state.is-next'); assert.equal(await later.getAttribute('open'), null); await fits('Contract Actions');
      await main.locator('[data-fk="fo-state-next"]').click(); assert.equal(await main.locator('section.fo-state').count(), 1); assert.ok(await main.locator('section.fo-state.is-next tbody tr').count());
      await page.close();
    }));
    assert.deepEqual(errors, []); assert.deepEqual(sent, []);
  } finally { await browser?.close(); await new Promise((r) => server.close(r)); }
});
