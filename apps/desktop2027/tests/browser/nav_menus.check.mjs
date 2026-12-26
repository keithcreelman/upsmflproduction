// The way around the site: header menus by mouse, keyboard and touch, the phone bar and its sheet, sliding tabs, the phone list and the position leaders.
// A made-up league answers. No player or owner here is real.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools, runAxe } from './harness.mjs';
import { simLeague, simSite, SIGN_IN, NOW, signInAs } from './sim_league.mjs';
import { NAV, BAR } from '../../src/data/nav.js';
const tools = loadTools(), skip = !tools;

async function site(browser, { theme = 'light', width = 1440, height = 900, touch = false, fail = [] } = {}) {
  const L = simLeague(), answer = L.answer, asked = []; L.answer = (m, u, b) => { if (u.searchParams.has('PLAYERS')) asked.push(u.searchParams.get('TYPE')); return fail.includes(u.searchParams.get('TYPE')) && u.searchParams.has('PLAYERS') ? Promise.resolve([500, { ok: false }]) : answer(m, u, b); };
  const server = simSite(L).unref(); await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port, ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch }), page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(6000); await page.clock.setSystemTime(NOW); page.on('pageerror', (e) => errors.push(e.stack.slice(0, 300)));
  await page.addInitScript((t) => localStorage.setItem('ups2.f0.prefs', JSON.stringify({ theme: t, pos: 'vibrant', density: 'comfortable', motion: 'system' })), theme);
  await signInAs(page, base, SIGN_IN); await page.waitForFunction(() => /updated \d/.test(document.querySelector('#ups-ribbon')?.textContent));
  return { page, asked, dest: (n) => page.locator(`[data-key="d:${n}"]`), menu: page.locator('.sec-menu'), to: async (r) => { await page.evaluate((x) => { location.hash = '#/' + x; }, r); await page.locator('#ups-h1').waitFor({ state: 'attached' }); await page.waitForTimeout(150); }, hash: () => page.evaluate(() => location.hash),
    clean: async () => { assert.deepEqual(await runAxe(page, tools.axeSource), []); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll'); },
    done: async () => { assert.deepEqual(errors, []); assert.deepEqual(L.posts, []); await ctx.close(); await new Promise((r) => { server.close(r); server.closeAllConnections(); }); } };
}
const run = async (list, f) => { const b = await tools.pw.chromium.launch(); try { await Promise.all(list.map((o) => site(b, o).then((s) => f(s, o)))); } finally { await b.close(); } };

test('Header menus: resting opens, moving on switches, leaving closes, a click goes; the arrows and Escape do the same', { skip }, () => run([{ theme: 'light' }, { theme: 'dark', width: 1100 }, { theme: 'hc' }], async (s) => {
  const { page, dest, menu } = s; await s.to('home');
  await dest('Front Office').hover(); await menu.waitFor(); assert.deepEqual(await menu.locator('.sec-menu-page b').allInnerTexts(), NAV['Front Office'].pages.map(([p]) => p)); assert.equal(await s.hash(), '#/home', 'opening a menu goes nowhere');
  assert.equal(await dest('Front Office').getAttribute('aria-expanded'), 'true'); await s.clean();
  await dest('Market').hover(); await page.waitForFunction(() => /^Market/.test(document.querySelector('.sec-menu')?.textContent)); await page.mouse.move(400, 850); await menu.waitFor({ state: 'detached' });
  await s.to('statistics'); const stated = /scores through Week (\d+)/.exec(await page.locator('#ups-main').innerText())[1]; await dest('Statistics').hover(); await menu.waitFor(); assert.match(await menu.innerText(), new RegExp(`Scores are in through Week ${stated}\\.`), 'the menu and the page state the same week'); await page.mouse.move(400, 850); await menu.waitFor({ state: 'detached' });
  await dest('Game Day').focus(); await page.keyboard.press('ArrowDown'); await menu.waitFor(); const first = await page.evaluate(() => document.activeElement.textContent); assert.ok(first.startsWith(NAV['Game Day'].pages[0][0]) || first.startsWith('Game Day'), first);
  await page.keyboard.press('ArrowDown'); assert.notEqual(await page.evaluate(() => document.activeElement.textContent), first); await page.keyboard.press('Escape'); assert.equal(await menu.count(), 0); assert.equal(await page.evaluate(() => document.activeElement.dataset.key), 'd:Game Day');
  await dest('League').hover(); await menu.getByRole('link', { name: /^Calendar/ }).click(); await page.waitForFunction(() => location.hash === '#/league/calendar'); await menu.waitFor({ state: 'detached' }); await dest('League').and(page.locator('[aria-current="page"]')).waitFor(); assert.equal(await dest('League').getAttribute('aria-current'), 'page');
  await dest('Players').click(); await page.waitForFunction(() => location.hash === '#/players'); await page.waitForTimeout(500); assert.equal(await menu.count(), 0, 'a click leaves the menu shut while the mouse rests there'); await s.done();
}));
test('Touch on a wide screen: the first tap opens the menu, the second goes to the page', { skip }, () => run([{ width: 1366, touch: true }], async (s) => {
  await s.to('home'); await s.dest('Market').tap(); await s.menu.waitFor(); assert.equal(await s.hash(), '#/home'); await s.dest('Market').tap(); await s.page.waitForFunction(() => location.hash === '#/market'); await s.done();
}));
test('Phone and tablet: the bar holds four pages and the menu, says where you are, and covers nothing fixed; tabs stay on one line', { skip }, () => run([{ theme: 'dark', width: 375, height: 800, touch: true }, { theme: 'light', width: 320, height: 700, touch: true }, { theme: 'hc', width: 820, height: 1100, touch: true }], async (s, o) => {
  const { page } = s, bar = page.getByRole('navigation', { name: 'Main pages' }); await s.to('home'); assert.deepEqual((await bar.locator('a').allInnerTexts()).map((x) => x.trim()), BAR);
  await bar.getByRole('link', { name: 'Players' }).tap(); await page.waitForFunction(() => location.hash === '#/players' && /Players/.test(document.querySelector('#ups-bottom [aria-current="page"]')?.textContent)); assert.equal(await bar.locator('[aria-current="page"]').innerText().then((x) => x.trim()), 'Players');
  for (const r of ['league', 'statistics', 'market', 'players']) { await s.to(r); const t = await page.evaluate(() => { const row = document.querySelector('.kit-tabs'), on = row.querySelector('[aria-current="page"]').getBoundingClientRect(), tops = new Set([...row.children].map((c) => Math.round(c.getBoundingClientRect().top + c.getBoundingClientRect().height / 2))); return { lines: tops.size, seen: on.left >= -1 && on.right <= innerWidth + 1, bottom: document.querySelector('#ups-bottom').getBoundingClientRect() }; }); assert.equal(t.lines, 1, r); assert.ok(t.seen, r); assert.equal(Math.round(t.bottom.bottom), o.height, r); }
  await s.to('market'); const button = page.locator('#ups-bottom [data-key="menu"]'); assert.match(await button.innerText(), /Market/); await button.tap(); const sheet = page.locator('.phone-menu'); await sheet.waitFor(); await s.clean();
  assert.equal(await sheet.locator('[aria-current="page"]').innerText().then((x) => x.split('\n')[0].trim()), 'Market'); await sheet.getByRole('link', { name: /^Rookie Draft/ }).tap(); await page.waitForFunction(() => location.hash === '#/rookie-draft'); await sheet.waitFor({ state: 'detached' }); await s.done();
}));
test('Players on a phone: a list with a Sort menu, the rest behind View options, and the leaders closed until asked for', { skip }, () => run([{ theme: 'dark', width: 375, height: 800 }, { theme: 'light', width: 1440 }], async (s, o) => {
  const { page } = s, phone = o.width < 600, region = page.locator('#players-region'); await s.to('players'); const leaders = region.locator('.pl-leaders'); await leaders.waitFor(); assert.equal(await leaders.getAttribute('open'), null);
  if (phone) { const box = await region.locator('tbody tr').first().boundingBox(); assert.ok(box.y < 700, `the first player starts on the first screen: ${box.y}`); assert.equal(await region.locator('table.is-list thead').isVisible(), false); await region.getByRole('combobox', { name: 'Sort by' }).selectOption('ppg'); assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Sort by'); assert.equal(await region.getByRole('button', { name: 'Export' }).isVisible(), false); await region.getByRole('button', { name: 'View options' }).click(); assert.equal(await region.getByRole('button', { name: /^Export/ }).isVisible(), true); }
  await region.getByRole('button', { name: 'RB', exact: true }).click(); assert.match(await leaders.innerText(), /^Running backs/); await leaders.locator('summary').click(); await page.waitForTimeout(100); await s.clean(); await s.to('home'); await s.to('players'); assert.notEqual(await leaders.getAttribute('open'), null, 'left open, it stays open');
  await region.getByRole('searchbox').fill('zz'); assert.equal(await leaders.count(), 0, 'out of the way while the owner searches'); await s.done();
}));
test('Birth dates that don’t load are asked for once, not over and over', { skip }, () => run([{ fail: ['players'] }], async (s) => {
  await s.to('players'); await s.page.waitForTimeout(1500); const n = s.asked.filter((x) => x === 'players').length; assert.ok(n >= 1 && n <= 3, `asked ${n} times`); await s.done();
}));
