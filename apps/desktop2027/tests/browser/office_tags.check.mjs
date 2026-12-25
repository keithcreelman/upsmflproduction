// The Tags pages and the decision guide in a real browser: choose, change, take back and lock with sending off; the league tracker; what another person sees.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools, runAxe } from './harness.mjs';
import { fileURLToPath } from 'node:url';
import { createLocalPreview } from '../../scripts/preview_standings.mjs';
import { readPinnedProjection } from '../../scripts/lib/hosted_snapshot.mjs';
const tools = loadTools(), APP = fileURLToPath(new URL('../../', import.meta.url));

test('tags: a private choice for each side, a tracker with no trace of it, and nothing sent', { skip: !tools, timeout: 110000 }, async () => {
  const server = createLocalPreview(readPinnedProjection(APP), { reviewZip: null }); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`, errors = [], sent = []; let browser;
  try {
    browser = await tools.pw.chromium.launch();
    for (const [width, theme] of [[1440, 'light'], [1024, 'dark'], [375, 'light'], [320, 'dark']]) {
      const page = await (await browser.newContext({ viewport: { width, height: 900 } })).newPage(); page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(e.message)); page.on('request', (r) => { if (r.method() !== 'GET') sent.push(r.url()); });
      await page.addInitScript((t) => { localStorage.setItem('ups2.f0.viewingAs', '"0008"'); localStorage.setItem('ups2.f0.prefs', JSON.stringify({ theme: t })); }, theme); await page.goto(`${base}/`); await page.waitForFunction(() => window.__upsReady);
      const to = async (at) => { await page.evaluate((r) => { location.hash = `#/front-office/${r}`; }, at); await page.locator('.fo-body').waitFor(); await page.waitForTimeout(150); }, main = page.locator('.fo-body'), fits = async (at) => { assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, `${at} at ${width}`); const bar = (to) => page.evaluate((v) => document.querySelectorAll('.fo-bar,.fo-bottom,.fo-say').forEach((e) => e.style.setProperty('position', v)), to); await bar('static'); /* the bars and the note that float over the page cover whatever is scrolled under them, which axe reads as too small to press */ assert.deepEqual(await runAxe(page, tools.axeSource), [], `${at} at ${width}, ${theme}`); await bar(''); };
      await to('contract-actions/tags'); const lines = main.locator('.fo-tag-lines'); assert.match(await lines.innerText(), /Offense: none chosen/); assert.ok(await main.getByRole('button', { name: 'Lock now' }).isDisabled(), 'the window opens January 8');
      await main.getByRole('button', { name: 'Review Kyler Murray', exact: true }).click(); assert.ok(await page.evaluate(() => document.activeElement?.textContent.includes('Kyler Murray')), 'the reader is taken to him'); await main.getByRole('button', { name: 'Choose', exact: true }).click(); assert.match(await lines.innerText(), /Offense: Kyler Murray chosen, not locked/);
      await main.getByRole('button', { name: 'Review CeeDee Lamb', exact: true }).click(); await main.getByRole('button', { name: 'Choose', exact: true }).click(); assert.match(await lines.innerText(), /Offense: CeeDee Lamb chosen, not locked/); assert.equal(await main.locator('.fo-taglist').getByText('Chosen, not locked').count(), 1, 'one for a side');
      assert.match(await main.innerText(), /Official tag salary\s*Not set yet/); assert.match(await main.innerText(), /This site’s estimate is \$71,000/); await fits('tags');
      await page.reload(); await page.waitForFunction(() => window.__upsReady); await to('contract-actions/tags'); assert.match(await lines.innerText(), /CeeDee Lamb chosen/, 'kept on this device');
      // the choice is on the two pages that list what is waiting, and on no other
      await to('cap-plan/dates'); assert.match(await main.innerText(), /Offense: CeeDee Lamb chosen, not locked/); assert.match(await main.innerText(), /Required now\s*Nothing/); await fits('dates'); await to('contract-actions'); assert.match(await main.locator('#fo-outcomes').innerText(), /Chosen, not locked[\s\S]*CeeDee Lamb[\s\S]*won’t lock by itself/); await fits('contract actions'); await to('contract-actions/tags');
      await main.getByRole('button', { name: 'League tags' }).click(); await page.waitForTimeout(100); assert.match(await page.evaluate(() => location.hash), /contract-actions\/tags\/league$/); assert.doesNotMatch(await main.innerText(), /[Cc]hosen, not locked|undefined|NaN/); assert.match(await main.innerText(), /217 players/); await fits('league tags');
      await page.locator('#fo-tt-team').selectOption('0008'); await page.locator('#fo-tt-side').focus(); await page.locator('#fo-tt-side').selectOption('offense'); assert.doesNotMatch(await main.innerText(), /217 players/); assert.ok(await page.evaluate(() => document.activeElement?.id === 'fo-tt-side'), 'the filter keeps the focus');
      await page.locator('#fo-tt-team').selectOption(''); await page.locator('#fo-tt-side').selectOption(''); await page.locator('#fo-tt-season').selectOption('2023'); assert.match(await main.innerText(), /Tyreek Hill[\s\S]*\$51,000/); await page.locator('#fo-tt-season').selectOption('2020'); assert.match(await main.innerText(), /No tag is on record for 2020\. That doesn’t mean nobody was tagged/);
      await main.getByRole('button', { name: 'Mine', exact: true }).click(); await main.getByRole('button', { name: 'Take back your choice' }).click(); assert.match(await lines.innerText(), /Offense: none chosen/); await page.close();
    }
    assert.deepEqual([errors, sent], [[], []]);
  } finally { await browser?.close(); await new Promise((r) => server.close(r)); }
});
