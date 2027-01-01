// No page scrolls sideways on a phone, and no menu is crushed to a sliver, in the iPhone engine and in Chromium. Made-up league, signed in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools } from './harness.mjs';
import { simLeague, simSite, SIGN_IN, signInAs } from './sim_league.mjs';
const tools = loadTools();
const ROUTES = ['home', 'front-office', 'front-office/decisions-and-cap-plan', 'front-office/adjustments-and-penalties', 'front-office/activity-and-history', 'game-day', 'game-day/scoreboard', 'game-day/prime-time',
  'game-day/playoffs', 'players', 'market', 'statistics', 'league', 'calendar', 'rules-help', 'ups-center', 'settings', 'rookie-draft', 'auctions', 'player/502/contract'];
const REPORTS = ['Overview', 'Contracts & Cuts', 'Performance', 'Next Season', 'Matchups & Projections'];
/** What is wrong with the page as drawn: how far it scrolls sideways, and any menu too narrow to read. */
const wrong = (page) => page.evaluate(() => ({ over: Math.max(0, document.documentElement.scrollWidth - innerWidth - 1),
  thin: [...document.querySelectorAll('#ups-main select')].filter((s) => s.offsetHeight && s.getBoundingClientRect().width < 44).map((s) => s.id || s.getAttribute('aria-label')) }));
for (const engine of ['webkit', 'chromium']) {
  test(`${engine}: every page keeps to the phone’s width, and every menu can be read`, async () => {
    const browser = await tools.pw[engine].launch(), L = simLeague(), server = simSite(L); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`, bad = [];
    try {
      for (const width of [320, 390, 430]) {
        const context = await browser.newContext({ viewport: { width, height: 844 } }), page = await context.newPage(); await page.clock.install({ time: L.now });
        await signInAs(page, base, SIGN_IN); await page.waitForFunction(() => window.__upsReady === true);
        const look = async (name) => { await page.waitForTimeout(400); const w = await wrong(page); if (w.over || w.thin.length) bad.push({ width, name, ...w }); };
        // every press target on Home, Front Office and Game Day is a thumb each way; a player's name written as a link keeps its line
        const thumbs = async (name) => { for (const small of await page.locator('#ups-main :is(button, select, summary, a.btn):not(.fo-player):not(.fo-nm):visible').evaluateAll((list) => list.filter((e) => { const b = e.getBoundingClientRect(); return getComputedStyle(e).display !== 'inline' && (b.width < 43.5 || b.height < 43.5); }).map((e) => `${e.className || e.tagName} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`))) bad.push({ width, name, small }); };
        for (const route of ROUTES) { await page.evaluate((r) => { location.hash = '#/' + r; }, route); await look(route); if (route === 'home' || route.startsWith('front-office/') || route.startsWith('game-day')) await thumbs(route); }
        // Game Day's menus are full height too: WebKit leaves a native menu small unless it is given one
        for (const route of ROUTES.filter((r) => r.startsWith('game-day'))) {
          await page.evaluate((r) => { location.hash = '#/' + r; }, route); await page.waitForTimeout(400);
          for (const menu of await page.locator('#ups-main select:visible').all()) { const box = await menu.boundingBox(); if (box.height < 43.5) bad.push({ width, name: route, menu: await menu.getAttribute('id'), height: Math.round(box.height) }); }
        }
        await page.evaluate(() => { location.hash = '#/front-office'; });
        for (const report of REPORTS) {
          await page.locator('[data-fk="fo-view"]').first().click(); await page.locator('.pl-menu-item').filter({ hasText: report }).first().click(); await look(report);
          await thumbs(report);
          for (const control of await page.locator('.rp-tbar :is(#fo-view, #rp-pos, #rp-view, #mx-week, #rp-psort, .rp-more):visible').all()) {
            const box = await control.boundingBox(); if (box.width < 44 || box.height < 44) bad.push({ width, name: report, control: await control.getAttribute('id'), box: [Math.round(box.width), Math.round(box.height)] });
          }
        }
        await context.close();
      }
    } finally { await browser.close(); server.close(); server.closeAllConnections(); }
    assert.deepEqual(bad, []);
  });
}
