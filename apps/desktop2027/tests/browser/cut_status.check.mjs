// The cut status on a page that stays open, and on a page reached without Front Office. Made-up league; the status is whatever the test says it is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools } from './harness.mjs';
import { simLeague, simSite, SIGN_IN, signInAs } from './sim_league.mjs';
const tools = loadTools(); let browser;
const OPEN = { ok: true, state: 'open', reason: 'open', season: 2026, title: 'Cuts are open', message: '' };
const CLOSED = { ok: true, state: 'closed', reason: 'season_over', season: 2026, title: 'Cuts are closed for the 2026 season', message: 'They reopen when the commissioner confirms contract rollover.' };
const GENERAL = 'Cuts close when Week 17’s last game is final. They reopen when the commissioner confirms rollover.';
/** now.status: what the league server answers; null, and it doesn't answer. */
async function open(status, hash) {
  const L = simLeague(), now = { status }, answer = L.answer;
  L.answer = async (method, url, body) => (url.pathname === '/api/cut-window' ? (now.status ? [200, now.status] : null) : answer(method, url, body));
  const server = simSite(L); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`;
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage(), errors = []; page.setDefaultTimeout(8000); await page.clock.install({ time: L.now }); page.on('pageerror', (e) => errors.push(e.message));
  await signInAs(page, base, SIGN_IN); await page.waitForFunction(() => /updated \d/.test(document.querySelector('#ups-ribbon')?.textContent));
  await page.evaluate((h) => { location.hash = h; }, hash);
  const says = (text) => page.waitForFunction((t) => document.querySelector('#ups-main').textContent.includes(t), text);
  /** A minute passes on the open page. */
  const minute = () => page.clock.fastForward(61 * 1000);
  return { L, now, page, errors, says, minute, stop: async () => { assert.deepEqual(errors, []); await page.context().close(); await new Promise((r) => { server.close(r); server.closeAllConnections(); }); } };
}
async function cutInMenu(a) {
  const button = a.page.locator('[data-fk="pp-actions"]'); await button.waitFor(); await button.click(); await a.page.locator('.pp-menu h2, .pp-menu h3').first().waitFor();
  const has = await a.page.locator('.pp-menu').getByRole('button', { name: /^Cut\b/ }).count(); await button.click(); return has;
}
test.before(async () => { browser = await tools.pw.chromium.launch(); });
test.after(async () => { await browser?.close(); });

test('a player’s page, reached without Front Office, offers Cut only while the league says cuts are open', async () => {
  const a = await open(CLOSED, '#/player/502/contract');
  await a.page.waitForTimeout(500); assert.equal(await cutInMenu(a), 0);
  a.now.status = OPEN; await a.minute(); await a.page.waitForTimeout(500); assert.equal(await cutInMenu(a), 1);
  a.now.status = null; await a.minute(); await a.page.waitForTimeout(500); assert.equal(await cutInMenu(a), 0);
  await a.stop();
});
test('Contracts & Cuts left open follows the status: closed, reopened, and no answer', async () => {
  const a = await open(OPEN, '#/front-office');
  await a.page.locator('[data-fk="fo-view"]').first().click(); await a.page.locator('.pl-menu-item').filter({ hasText: 'Contracts & Cuts' }).first().click();
  await a.says(GENERAL);
  a.now.status = CLOSED; await a.minute(); await a.says('Cuts are closed for the 2026 season. They reopen when the commissioner confirms contract rollover.');
  a.now.status = OPEN; await a.minute(); await a.says(GENERAL);
  a.now.status = null; await a.minute(); await a.says('Cuts are on hold. This page can’t check whether they’re open. You can still plan cuts.');
  await a.stop();
});
test('the sort list closed by a click on nothing hands the keyboard back to its arrow', async () => {
  const a = await open(OPEN, '#/front-office');
  const arrow = a.page.locator('.dt-pick').first(); await arrow.click(); assert.equal(await arrow.getAttribute('aria-expanded'), 'true');
  await a.page.mouse.click(5, 500);
  assert.equal(await arrow.getAttribute('aria-expanded'), 'false'); assert.equal(await arrow.evaluate((n) => n === document.activeElement), true);
  await a.stop();
});
