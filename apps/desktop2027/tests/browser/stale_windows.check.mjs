// A window that starts a move belongs to the page, the team, the person and the league data it was opened for. Back, Forward, a link, a menu choice, a team or a
// sign-in change closes it, and its button refuses even if somebody still holds it. A move that has already gone out keeps its result. Made-up league; sending is
// on only in the copy this test serves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools } from './harness.mjs';
import { simLeague, simSite, SIGN_IN, OTHER, signInAs } from './sim_league.mjs';
const tools = loadTools(), ACTION = '/roster-workbench/action', ELSE = 'else/value==', ROSTER = '#/front-office/roster', MOVES = '#/player/502/contract', HISTORY = '#/front-office/activity-and-history';
let browser;
async function open(patch = {}) {
  const L = simLeague(); L.patch = patch; L.people = { [ELSE]: { ok: true, configured: true, franchise_id: OTHER, franchise_name: 'x' } }; let gate = null; const answer = L.answer;
  L.answer = async (method, ...rest) => { if (method === 'POST' && gate) await gate.wait; return answer(method, ...rest); };
  const server = simSite(L); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`;
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage(), errors = []; page.setDefaultTimeout(6000); await page.clock.setSystemTime(L.now); page.on('pageerror', (e) => errors.push(e.message));
  await signInAs(page, base, SIGN_IN); await page.waitForFunction(() => /updated \d/.test(document.querySelector('#ups-ribbon')?.textContent));
  const windows = page.locator('.udlg'), a = {
    L, page, base, windows, errors, box: windows.last(),
    to: async (at) => { await page.evaluate((h) => { location.hash = h; }, at); await page.waitForFunction((h) => location.hash === h && !document.querySelector('.udlg'), at); },
    none: () => page.waitForFunction(() => !document.querySelector('.udlg') && !document.querySelector('#ups-app').hasAttribute('inert')),
    /** Opens the review of a real move and holds its button outside the page as `held`. */
    async review(key = 'cut') {
      await page.locator(`[data-fk="dc-502-${key}-go"]`).click(); await page.getByRole('button', { name: 'Drop', exact: true }).waitFor();
      await page.evaluate(() => { window.held = [...document.querySelectorAll('.udlg-f button')].find((b) => b.textContent === 'Drop'); });
    },
    press: () => page.evaluate(async () => { window.held.disabled = false; window.held.click(); await new Promise((r) => setTimeout(r, 400)); }),
    hold: () => { let go; gate = { wait: new Promise((r) => { go = r; }) }; return () => { gate = null; go(); }; },
    sent: () => L.count(ACTION), stop: async () => { await page.context().close(); await new Promise((r) => { server.close(r); server.closeAllConnections(); }); },
  };
  return a;
}
const focused = (p) => p.evaluate(() => ({ body: document.activeElement === document.body, main: !!document.activeElement.closest('#ups-main'), id: document.activeElement.id }));
/** Each way of leaving, from the review on a player's page. Home was opened before it, so Back and Forward have somewhere to go. */
const LEAVE = {
  Back: { go: (p) => p.goBack(), at: HISTORY }, Forward: { before: async (a) => { await a.to(ROSTER); await a.page.goBack(); await a.page.waitForFunction((h) => location.hash === h, MOVES); }, go: (p) => p.goForward(), at: ROSTER },
  'a link': { go: (p) => p.evaluate(() => document.querySelector('#ups-bar a[href="#/market"]').click()), at: '#/market' }, 'an address': { go: (p) => p.evaluate(() => { location.hash = '#/home'; }), at: '#/home' },
  'another player': { go: (p) => p.evaluate(() => { location.hash = '#/player/503/contract'; }), at: '#/player/503/contract' },
  'another team': { go: (p) => p.evaluate(async (id) => (await import('/js/core/app_state.js')).setFranchise(id), OTHER) }, 'signing out': { go: (p, base) => signInAs(p, base, '') }, 'somebody else signing in': { go: (p, base) => signInAs(p, base, ELSE) },
  'a page the browser kept whole': { go: (p) => p.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))) },
};
const flows = {
  ...Object.fromEntries(Object.entries(LEAVE).map(([name, { before, go, at }]) => [`${name}: the window closes and its button sends nothing`, async (a) => {
    await a.to(HISTORY); await a.to(MOVES); await before?.(a); await a.review(); await go(a.page, a.base); await a.none(); if (at) { assert.equal(await a.page.evaluate(() => location.hash), at); const f = await focused(a.page); assert.ok(f.main && !f.body, JSON.stringify(f)); }
    const asked = a.L.asked.length; await a.press(); assert.equal(a.sent(), 0); assert.equal(await a.windows.count(), 0); assert.ok(!a.L.asked.slice(asked).some((x) => /cap-penalty|cut-prices/.test(x)), 'nor is anything checked again');
  }])),
  'Back and then Forward: the player’s page is there again with no window on it': async (a) => {
    await a.to(HISTORY); await a.to(MOVES); await a.review(); await a.page.goBack(); await a.none(); await a.page.goForward(); await a.page.waitForFunction((h) => location.hash === h, MOVES); await a.page.locator('[data-fk="dc-502-cut-go"]').waitFor(); assert.equal(await a.windows.count(), 0);
    await a.press(); assert.equal(a.sent(), 0, 'the same address, but another visit'); await a.page.reload({ timeout: 30000 }); await a.page.waitForFunction(() => window.__upsReady); await a.page.locator('[data-fk="dc-502-cut-go"]').waitFor(); assert.equal(await a.windows.count(), 0, 'nor after the page loads again');
  },
  'a window of choices, the check that is running and any other window close too, whole stacks at once': async (a) => {
    await a.to(HISTORY); await a.to('#/front-office/decisions-and-cap-plan'); await a.page.locator('[data-fk="pb-502"]').click(); await a.page.locator('.dc-window').waitFor(); await a.page.locator('[data-fk="dc-502-cut-more"]').click(); await a.page.locator('[data-fk="dc-502-cut-go"]').click();
    await a.page.getByRole('button', { name: 'Drop', exact: true }).waitFor(); assert.equal(await a.windows.count(), 2); await a.page.goBack(); await a.none();
    // the browser has the new address before the page hears of it: a press in between starts nothing, and what was being checked opens nothing on the next page
    await a.to('#/front-office/decisions-and-cap-plan'); await a.page.locator('[data-fk="pb-502"]').click(); await a.page.locator('[data-fk="dc-502-cut-more"]').click();
    await a.page.evaluate(() => { const go = document.querySelector('[data-fk="dc-502-cut-go"]'); go.click(); location.hash = '#/home'; go.click(); }); await a.none(); await a.page.waitForTimeout(500); assert.equal(await a.windows.count(), 0);
    assert.equal(a.sent(), 0);
  },
  'pressed after the address changed and before the page heard: nothing goes out': async (a) => {
    await a.to(MOVES); await a.review(); await a.page.evaluate(() => { location.hash = '#/home'; window.held.click(); }); await a.none(); await a.page.waitForTimeout(300); assert.equal(a.sent(), 0);
  },
  'the league’s data changed behind an open review: it says so and nothing goes out; opened again, it can': async (a) => {
    await a.to(MOVES); await a.review(); await a.page.evaluate(async () => { const m = await import('/js/data/league_now.js'), L = m.LEAGUE; m.setLeague(Object.freeze({ ...L, rosters: { ...L.rosters, rows: L.rosters.rows.slice(1) } })); }); await a.press();
    assert.match(await a.box.innerText(), /rosters or contracts were updated after this was opened\. Open it again/); assert.equal(a.sent(), 0); await a.box.getByRole('button', { name: 'Close', exact: true }).click(); await a.none();
    // new scores alone don't stop anybody
    await a.review(); await a.page.evaluate(async () => { const m = await import('/js/data/league_now.js'); m.setLeague(Object.freeze({ ...m.LEAGUE, liveWeek: null })); }); await a.press(); await a.box.getByText('Completed. MFL shows the change.').waitFor(); assert.equal(a.sent(), 1);
  },
  'gone out already: leaving the page neither closes it nor loses its answer, and the receipt goes when it is closed': async (a) => {
    await a.to(HISTORY); await a.to(MOVES); await a.review(); const go = a.hold(), out = a.page.waitForRequest((r) => r.method() === 'POST' && r.url().includes(ACTION));   // "gone out": the request has left the page, however long the last checks took
    await a.page.getByRole('button', { name: 'Drop', exact: true }).click(); await a.page.waitForFunction(() => /Sending…/.test(document.querySelector('.udlg').textContent)); await out;
    await a.page.goBack(); await a.page.waitForFunction((h) => location.hash === h, HISTORY); await a.page.waitForTimeout(200); assert.match(await a.box.innerText(), /Sending…/); await a.press(); go();
    await a.box.getByText('Completed. MFL shows the change.').waitFor(); assert.equal(a.sent(), 1); await a.page.goForward(); await a.page.waitForTimeout(200); assert.match(await a.box.innerText(), /Completed/, 'and it is there until it is read');
    await a.box.getByRole('button', { name: 'Close', exact: true }).click(); await a.none(); const f = await focused(a.page); assert.ok(!f.body, JSON.stringify(f)); assert.equal(a.L.teams['0008'].some((p) => p.id === '502'), false);
  },
  'left while the last check was still running, before anything went out: it isn’t sent, and the window says so': async (a) => {
    await a.to(HISTORY); await a.to(MOVES); await a.review(); let free; const wait = new Promise((r) => { free = r; }), answer = a.L.answer; a.L.answer = async (method, ...x) => { if (method === 'GET') await wait; return answer(method, ...x); };
    await a.page.getByRole('button', { name: 'Drop', exact: true }).click(); await a.page.waitForFunction(() => /Sending…/.test(document.querySelector('.udlg').textContent)); await a.page.goBack(); await a.page.waitForFunction((h) => location.hash === h, HISTORY); free();
    await a.box.getByText(/You left the page this was opened on\..*Nothing was sent\./).waitFor(); assert.equal(a.sent(), 0); const kept = await a.page.evaluate(() => Object.keys(localStorage).filter((k) => /sends\./.test(k)).map((k) => localStorage[k]).join()); assert.ok(!/502/.test(kept), kept);
  },
  'a receipt read on its own page goes with the page': async (a) => {
    await a.to(HISTORY); await a.to(MOVES); await a.review(); await a.press(); await a.box.getByText('Completed. MFL shows the change.').waitFor(); await a.page.goBack(); await a.none();
  },
};
/** The second guard by itself: here the shared window is made to forget both of its own, so an old review stays open over the next page. */
const LEFT_OPEN = { 'the review by itself: still open over another page, its button refuses': { '/js/components/dialog/dialog.js': [['for (const w of [...stack].reverse()) if', 'for (const w of []) if'], ["if (!api.busy && !api.kept && movedOn(api.from)) { api.close('left'); return; }", '']] } };
flows[Object.keys(LEFT_OPEN)[0]] = async (a) => {
  await a.page.evaluate((h) => { location.hash = h; }, MOVES); await a.review(); await a.page.evaluate(() => { location.hash = '#/home'; }); await a.page.waitForTimeout(300); assert.equal(await a.windows.count(), 1, 'the made-up fault is there');
  await a.press(); assert.match(await a.box.innerText(), /You left the page this was opened on\. Open it again/); assert.equal(await a.page.getByRole('button', { name: 'Drop', exact: true }).count(), 0); await a.press(); assert.equal(a.sent(), 0);
};
const only = process.env.SIM_ONLY;
test('Windows left behind', { skip: !tools, concurrency: 4 }, async (t) => {
  browser = await tools.pw.chromium.launch();
  try { await Promise.all(Object.entries(flows).filter(([n]) => !only || n.includes(only)).map(([name, run]) => t.test(name, async () => { const a = await open(LEFT_OPEN[name]); try { await run(a); assert.deepEqual(a.errors, []); } finally { await a.stop(); } }))); } finally { await browser.close(); }
});
