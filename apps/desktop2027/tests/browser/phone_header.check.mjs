// The phone's header and Home (approved January 1, 2027), in WebKit: whose team the page shows is on the account button, what the band and the line under the header
// did is in its menu, Home says what has to be done and carries no cap figures, and from 600 px the page is as it was.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools, runAxe } from './harness.mjs';
import { simLeague, simSite, SIGN_IN, signInAs } from './sim_league.mjs';
const tools = loadTools();
async function visit(browser, width) {
  const L = simLeague(); L.off = true; const server = simSite(L); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`;
  const context = await browser.newContext({ viewport: { width, height: 800 } }), page = await context.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.setDefaultTimeout(8000);
  await page.clock.install({ time: L.now }); await signInAs(page, base, SIGN_IN); await page.waitForFunction(() => window.__upsReady === true);
  await page.evaluate(() => { location.hash = '#/home'; }); await page.locator('#home-alerts').waitFor(); await page.locator('#ups-bar [data-key="acct"]').waitFor();
  return { page, end: async () => { assert.deepEqual(errors, []); await context.close(); server.close(); server.closeAllConnections?.(); } };
}
const lookAt = (page, id) => page.evaluate(async (f) => (await import('/js/core/app_state.js')).setFranchise(f), id);
const wider = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('a phone: the account button names the team on the page and whose it is, and its menu keeps what the band and the line did', { skip: !tools }, async () => {
  const browser = await tools.pw.webkit.launch();
  try {
    for (const width of [320, 390]) {
      const a = await visit(browser, width), chip = a.page.locator('#ups-bar [data-key="acct"]');
      assert.match(await chip.innerText(), /Your team/); assert.equal(await wider(a.page), 0);
      for (const key of ['acct', 'search', 'alerts']) { const box = await a.page.locator(`#ups-bar [data-key="${key}"]`).boundingBox(); assert.ok(box.height >= 44 && box.width >= 44 && box.x + box.width <= width, key + ' ' + JSON.stringify(box)); }
      await lookAt(a.page, '0001'); await a.page.getByText('Visiting · read-only').first().waitFor();
      assert.equal(await a.page.locator('.uvab-band').count(), 0, 'said once, in the header');
      await chip.click(); const menu = a.page.locator('.upop .acm'); await menu.waitFor(); const said = await menu.innerText();
      for (const words of [/This isn’t your team\. Yours is /, /Choose another team/, /Back to my team/, /What isn’t shown/, /Refresh league data/, /About this data/, /Edit Home/, /Report an issue/, /Sign out/]) assert.match(said, words);
      assert.equal(said.match(/Back to my team/g).length, 1); assert.deepEqual(await runAxe(a.page, tools.axeSource), []);
      await menu.getByRole('button', { name: /Edit Home/ }).click(); await a.page.getByRole('dialog', { name: 'Edit Home' }).waitFor(); await a.page.keyboard.press('Escape');
      await chip.click(); await a.page.locator('.upop .acm').getByRole('button', { name: /Back to my team/ }).click(); await a.page.getByText('Your team').first().waitFor();
      await a.end();
    }
  } finally { await browser.close(); }
});

test('a phone’s Home carries no cap figures; from 600 px the header, band, line and heading are as they were', { skip: !tools }, async () => {
  const browser = await tools.pw.webkit.launch();
  try {
    const small = await visit(browser, 390), heading = await small.page.locator('.sx-band').innerText();
    assert.doesNotMatch(heading, /Cap room|\$|Edit Home/); assert.match(heading, /seed|\d+–\d+/);
    assert.doesNotMatch(await small.page.locator('#ups-main').innerText(), /nothing required here/i);
    const line = await small.page.locator('#ups-ribbon').innerText(); assert.match(line, /Private test|Local test|Local MFL/); assert.doesNotMatch(line, /About this data|Refresh/);
    await small.page.setViewportSize({ width: 844, height: 390 });   // turned sideways
    await small.page.locator('#ups-bar .ush:not(.is-compact)').waitFor(); assert.match(await small.page.locator('#ups-ribbon').innerText(), /About this data/); await small.page.locator('.sx-figs').waitFor();
    await small.end();
    const desk = await visit(browser, 1024); assert.equal(await desk.page.locator('#ups-bar .is-compact').count(), 0); assert.match(await desk.page.locator('.sx-band').innerText(), /Edit Home/);
    await lookAt(desk.page, '0001'); await desk.page.locator('.uvab-band').waitFor(); await desk.end();
  } finally { await browser.close(); }
});
