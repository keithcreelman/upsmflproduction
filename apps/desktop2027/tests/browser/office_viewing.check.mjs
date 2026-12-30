// Another owner's team in the Front Office. The commissioner (or anybody signed in) may look at it, and nothing beside it or on its plan pages may show that
// owner's plans, or read as if it did. Nobody's plan is beside it at all; the plan pages say whose what-if they are. Signed out it is the same, and the plan page
// asks for a sign-in. Their own team has the plan as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools } from './harness.mjs';
import { simLeague, simSite, signInAs } from './sim_league.mjs';
const tools = loadTools(), ME = '0008', THEM = '0002', CM = 'commish/value==', SECRET = 'Secret plan one', MINE = 'Kept by me';

test('looking at another team: no plan beside the page at any width, whose what-if it is on the plan pages, and never the other owner’s', { skip: !tools }, async () => {
  const L = simLeague(), errors = [], sent = []; let browser; L.off = true; L.people = { [CM]: { ok: true, configured: true, franchise_id: ME, franchise_name: 'x', is_commish: true } };
  const server = simSite(L); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  try {
    browser = await tools.pw.chromium.launch();
    for (const [width, piece] of [[1920, '.fo-mine'], [1440, '.fo-mine'], [375, '.fo-bottom']]) {
      const page = await (await browser.newContext({ viewport: { width, height: 900 } })).newPage(); page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(e.message)); page.on('request', (r) => { if (r.method() !== 'GET') sent.push(r.url()); }); await page.clock.install({ time: L.now });
      await page.addInitScript(([them, me, secret, mine]) => { const put = (k, n) => localStorage.setItem(`ups2.f0.${k}`, JSON.stringify({ v: 2, list: [{ id: 'a', n, moves: [] }], saved: [], checks: [], cur: 'a' })); put(`plans.${them}.2027`, secret); put(`plans.${me}.2027`, mine); }, [THEM, ME, SECRET, MINE]);
      await signInAs(page, base, CM); await page.waitForFunction(() => window.__upsReady); await page.waitForTimeout(400);
      const see = (id) => page.evaluate(async (f) => (await import('/js/core/app_state.js')).setFranchise(f), id), to = async (at) => { await page.evaluate((r) => { location.hash = '#/front-office/' + r; }, at); await page.locator('.fo-body').waitFor(); await page.waitForTimeout(150); };
      const rail = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ups-office-rail').trim());
      await see(ME); await to('decisions-and-cap-plan'); assert.equal(await page.locator(piece).count(), 1, `their own team, ${width}`); assert.match(await page.locator(piece).innerText(), new RegExp(MINE));
      await see(THEM); await page.waitForTimeout(150);
      for (const at of ['roster', 'adjustments-and-penalties', 'activity-and-history', 'decisions-and-cap-plan', 'decisions-and-cap-plan/tags', 'decisions-and-cap-plan/my-plan', 'decisions-and-cap-plan/saved', 'decisions-and-cap-plan/compare', 'decisions-and-cap-plan/roster', 'decisions-and-cap-plan/auction-contracts']) {
        await to(at); const text = await page.locator('main').innerText();
        assert.equal(await page.locator('.fo-bottom').count(), 0, `${at}, ${width}`); assert.equal(await rail(), '0px', `${at} keeps no room for it`);
        assert.ok(!(await page.evaluate(() => document.documentElement.outerHTML)).includes(SECRET), `${at}: the other owner’s plan`); assert.doesNotMatch(await page.locator('.fo-body').innerText(), /My plans?\b.*(moves|Saved)/); assert.doesNotMatch(await page.locator('.fo-body').innerText(), /My plan/, at); if (/^decisions-and-cap-plan/.test(at) && !/auction/.test(at)) assert.match(text, /Your own what-if for[\s\S]*private to them/, at);
      }
      // looking isn't acting: every button that would start a real move is off, and the page says why
      for (const at of ['', '/mym', '/restructure', '/tags', '/extend', '/rookie-options', '/cut', '/auction-contracts']) { await to(`decisions-and-cap-plan${at}`); await page.evaluate(() => document.querySelectorAll('.dc-group').forEach((n) => { n.open = true; })); const pressed = () => page.evaluate(() => [...document.querySelectorAll('.fo-body button, .dc-window button')].filter((b) => !b.disabled && b.getAttribute('aria-disabled') !== 'true').map((b) => b.textContent.trim()).filter((t) => /^(Execute|Choose|Lock|Take back|Send|Confirm|Set (the )?years|Review (contract|extension|restructure|tag|option|change))/.test(t))); assert.deepEqual(await pressed(), [], `${at}, ${width}`); for (const chip of (await page.locator('.dc-row .dc-chip, .dc-row .dc-cut, .dc-cuts .ubtn').all()).slice(0, 3)) { await chip.click(); await page.locator('.dc-window .dc-card').first().waitFor(); assert.deepEqual(await pressed(), [], `${at}, its window, ${width}`); await page.keyboard.press('Escape'); } }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width} fits`);
      await see(ME); await to('decisions-and-cap-plan'); assert.equal(await page.locator(piece).count(), 1, 'back to their own'); assert.equal(await page.locator('.fo-whose').count(), 0); assert.match(await page.locator('main').innerText(), new RegExp(MINE));
      await page.reload(); await page.waitForFunction(() => window.__upsReady); await to('decisions-and-cap-plan'); await page.locator(piece).waitFor();   // it comes once the sign-in is known, with nothing pressed
      // signed out: whose team it is isn't known, so there is no plan beside it and none that was kept
      await signInAs(page, base, ''); await page.waitForTimeout(300);
      for (const team of [ME, THEM]) { await see(team); for (const at of ['roster', 'decisions-and-cap-plan/tags', 'decisions-and-cap-plan', 'decisions-and-cap-plan/saved']) {
        await to(at); assert.equal(await page.locator('.fo-bottom').count(), 0, `signed out, ${at}, ${width}`); assert.equal(await rail(), '0px'); const html = await page.evaluate(() => document.documentElement.outerHTML); for (const x of [SECRET, MINE]) assert.ok(!html.includes(x), `signed out, ${at}: ${x}`);
        if (/^decisions-and-cap-plan/.test(at)) { const text = await page.locator('main').innerText(); assert.match(text, /Sign in to see your saved scenarios/, at); assert.doesNotMatch(await page.locator('.fo-body').innerText(), /My plan/, at); }
      } }
      await page.close();
    }
    assert.deepEqual([errors, sent, L.posts], [[], [], []]);
  } finally { await browser?.close(); await new Promise((r) => server.close(r)); }
});
