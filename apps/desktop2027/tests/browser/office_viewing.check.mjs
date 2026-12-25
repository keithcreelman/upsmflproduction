// Another owner's team in the Front Office. The commissioner (or anybody signed in) may look at it, and nothing beside it or on its plan pages may show that
// owner's plans, or read as if it did. Nobody's plan is beside it at all; the plan pages say whose what-if they are. Signed out it is the same, and the plan page
// asks for a sign-in. Their own team has the plan as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools } from './harness.mjs';
import { simLeague, simSite } from './sim_league.mjs';
const tools = loadTools(), ME = '0008', THEM = '0002', CM = 'commish/value==', SECRET = 'Secret plan one', MINE = 'Kept by me';

test('looking at another team: no plan beside the page at any width, whose what-if it is on the plan pages, and never the other owner’s', { skip: !tools }, async () => {
  const L = simLeague(), errors = [], sent = []; let browser; L.off = true; L.people = { [CM]: { ok: true, configured: true, franchise_id: ME, franchise_name: 'x', is_commish: true } };
  const server = simSite(L); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  try {
    browser = await tools.pw.chromium.launch();
    for (const [width, piece] of [[1920, '.fo-panel-box'], [1440, '.fo-strip'], [375, '.fo-bottom']]) {
      const page = await (await browser.newContext({ viewport: { width, height: 900 } })).newPage(); page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(e.message)); page.on('request', (r) => { if (r.method() !== 'GET') sent.push(r.url()); }); await page.clock.install({ time: L.now });
      await page.addInitScript(([them, me, secret, mine]) => { const put = (k, n) => localStorage.setItem(`ups2.f0.${k}`, JSON.stringify({ v: 2, list: [{ id: 'a', n, moves: [] }], saved: [], checks: [], cur: 'a' })); put(`plans.${them}.2027`, secret); put(`plans.${me}.2027`, mine); }, [THEM, ME, SECRET, MINE]);
      await page.goto(`${base}/#MFL_USER_ID=${encodeURIComponent(CM)}`); await page.waitForFunction(() => window.__upsReady); await page.waitForTimeout(400);
      const see = (id) => page.evaluate(async (f) => (await import('/js/core/app_state.js')).setFranchise(f), id), to = async (at) => { await page.evaluate((r) => { location.hash = '#/front-office/' + r; }, at); await page.locator('.fo-body').waitFor(); await page.waitForTimeout(150); };
      const rail = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ups-office-rail').trim());
      await see(ME); await to('roster-and-contracts'); assert.equal(await page.locator(piece).count(), 1, `their own team, ${width}`); if (width === 1920) assert.match(await page.locator(piece).innerText(), new RegExp(MINE));
      await see(THEM); await page.waitForTimeout(150);
      for (const at of ['roster-and-contracts', 'contract-actions', 'contract-actions/tags', 'draft-picks', 'adjustments-and-penalties', 'activity-and-history', 'cap-plan', 'cap-plan/saved', 'cap-plan/compare', 'cap-plan/trade', 'cap-plan/teams', 'cap-plan/dates']) {
        await to(at); const text = await page.locator('main').innerText();
        assert.equal(await page.locator('.fo-panel-box,.fo-strip,.fo-bottom').count(), 0, `${at}, ${width}`); assert.equal(await rail(), '0px', `${at} keeps no room for it`);
        assert.ok(!(await page.evaluate(() => document.documentElement.outerHTML)).includes(SECRET), `${at}: the other owner’s plan`); assert.doesNotMatch(await page.locator('.fo-body').innerText(), /My plans?\b.*(moves|Saved)/); assert.doesNotMatch(await page.locator('.fo-body').innerText(), /My plan/, at); if (/^cap-plan(\/(saved|compare|trade))?/.test(at) && !/teams|dates/.test(at)) assert.match(text, /Your own what-if for[\s\S]*private to them/, at);
      }
      // looking isn't acting: every button that would start a real move is off, and the page says why
      for (const at of ['restructure', 'tags', 'extend', 'option', 'auction']) { await to(`contract-actions/${at}`); const on = await page.evaluate(() => [...document.querySelectorAll('.fo-body button')].filter((b) => !b.disabled && b.getAttribute('aria-disabled') !== 'true').map((b) => b.textContent.trim()).filter((t) => /^(Choose|Lock|Take back|Send|Confirm|Set (the )?years|Review (contract|extension|restructure|tag|option|change))/.test(t))); assert.deepEqual(on, [], `${at}, ${width}`); }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width} fits`);
      await see(ME); await to('roster-and-contracts'); assert.equal(await page.locator(piece).count(), 1, 'back to their own'); await to('cap-plan'); assert.equal(await page.locator('.fo-whose').count(), 0); assert.match(await page.locator('main').innerText(), new RegExp(MINE));
      await page.reload(); await page.waitForFunction(() => window.__upsReady); await to('roster-and-contracts'); await page.locator(piece).waitFor();   // it comes once the sign-in is known, with nothing pressed
      // signed out: whose team it is isn't known, so there is no plan beside it and none that was kept
      await page.evaluate(async () => { const key = (await import('/js/live/phone.js')).SIGN_IN_KEY; localStorage.removeItem(key); window.dispatchEvent(new StorageEvent('storage', { key })); }); await page.waitForTimeout(300);
      for (const team of [ME, THEM]) { await see(team); for (const at of ['roster-and-contracts', 'contract-actions/tags', 'cap-plan', 'cap-plan/saved']) {
        await to(at); assert.equal(await page.locator('.fo-panel-box,.fo-strip,.fo-bottom').count(), 0, `signed out, ${at}, ${width}`); assert.equal(await rail(), '0px'); const html = await page.evaluate(() => document.documentElement.outerHTML); for (const x of [SECRET, MINE]) assert.ok(!html.includes(x), `signed out, ${at}: ${x}`);
        if (/^cap-plan/.test(at)) { const text = await page.locator('main').innerText(); assert.match(text, /Sign in to see your saved plans/, at); assert.doesNotMatch(await page.locator('.fo-body').innerText(), /My plan/, at); }
      } }
      await page.close();
    }
    assert.deepEqual([errors, sent, L.posts], [[], [], []]);
  } finally { await browser?.close(); await new Promise((r) => server.close(r)); }
});
