// A phone's report rows (approved January 1, 2027), in WebKit: the main figure says what it is and stays the same figure whatever the order, the four under it are
// named once in the strip above the list and again to a screen reader, a penalty says which season's cap it counts against, and from 600 px it is a table again.
// Made-up league, signed in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools } from './harness.mjs';
import { simLeague, simSite, SIGN_IN, signInAs } from './sim_league.mjs';
const tools = loadTools();
const REPORTS = ['Overview', 'Contracts & Cuts', 'Performance', 'Next Season', 'Matchups & Projections'];
/** What each row shows: its main figure's column and the words naming it, the columns under it, and the strip over the list. */
const read = (page) => page.evaluate(() => {
  const rows = [...document.querySelectorAll('.rp-results tbody tr:not(.dt-group,.dt-more)')], said = (td) => { const before = getComputedStyle(td, '::before').content; return td.querySelector('.rp-lead')?.innerText ?? (before === 'none' ? '' : before.replace(/^"|"$/g, '')); };
  return { strip: [...document.querySelectorAll('.rp-results .dt-phead>span')].map((s) => s.textContent), main: [...new Set(rows.map((r) => r.querySelector('[data-phone="figure"]')?.dataset.column))],
    unnamed: rows.filter((r) => !said(r.querySelector('[data-phone="figure"]')).trim()).length, under: [...rows[0].querySelectorAll('[data-phone^="under"]')].map((td) => td.dataset.label),
    over: document.documentElement.scrollWidth - document.documentElement.clientWidth };
});

test('a phone’s report rows name their figures, keep the main one whatever the order, and fit', { skip: !tools }, async () => {
  const browser = await tools.pw.webkit.launch(), L = simLeague(); L.off = true; const server = simSite(L); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`;
  try {
    for (const width of [320, 390]) {
      const context = await browser.newContext({ viewport: { width, height: 844 } }), page = await context.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.setDefaultTimeout(8000);
      await page.clock.install({ time: L.now }); await signInAs(page, base, SIGN_IN); await page.waitForFunction(() => window.__upsReady === true);
      await page.evaluate(() => { location.hash = '#/front-office'; });
      for (const report of REPORTS) {
        await page.locator('[data-fk="fo-view"]').first().click(); await page.locator('.pl-menu-item').filter({ hasText: report }).first().click(); await page.locator('.rp-results tbody tr:not(.dt-group)').first().waitFor();
        const first = await read(page); assert.equal(first.over, 0, report); assert.equal(first.unnamed, 0, `${report}: every main figure is named`); assert.equal(first.main.length, 1, report);
        if (report === 'Next Season') assert.deepEqual(first.strip, [], 'read as lines, with no strip');
        else { assert.deepEqual(first.strip, first.under, `${report}: the strip names the figures under each player, in order`); assert.ok(first.strip.length >= 3 && first.strip.every(Boolean), `${report}: ${first.strip}`); }
        if (report === 'Contracts & Cuts') assert.ok(first.strip.some((s) => /^\d{4} penalty, cut today$|season not known/.test(s)), `a penalty says its season: ${first.strip}`);
        // another order leaves the main figure as it was
        await page.locator('[data-fk="rp-psort"]').click(); const items = page.locator('.pl-menu-item'); await items.filter({ hasText: /^Name$/ }).click();
        const sorted = await read(page); assert.deepEqual(sorted.main, first.main, `${report}: the main figure stays by name order`); assert.equal(sorted.unnamed, 0); assert.equal(sorted.over, 0);
        await page.locator('[data-fk="rp-psort"]').click(); await items.filter({ hasText: /^Default:/ }).click();
        const arrow = page.locator('.rp-results .dt-rest-b').first();
        if (await arrow.count()) { const box = await arrow.boundingBox(); assert.ok(box.width >= 44 && box.height >= 44, `${report}: ${JSON.stringify(box)}`); await arrow.click(); assert.equal(await arrow.getAttribute('aria-expanded'), 'true'); assert.equal((await read(page)).over, 0); assert.match(await arrow.textContent(), /for /, 'the arrow still says whose row it opens'); await arrow.click(); }
      }
      await page.setViewportSize({ width: 1024, height: 800 }); await page.evaluate(() => { location.hash = '#/home'; }); await page.evaluate(() => { location.hash = '#/front-office'; }); await page.locator('.rp-results table thead th').first().waitFor();
      assert.equal(await page.locator('.rp-results .dt-phead, .rp-results .is-arrow, .rp-lead').count(), 0, 'from 600 px the reports are tables as before');
      assert.deepEqual(errors, []); await context.close();
    }
  } finally { await browser.close(); server.close(); server.closeAllConnections?.(); }
});

test('a phone: one cap line where the room decides something, and three seasons with each figure saying what it is', { skip: !tools }, async () => {
  const browser = await tools.pw.webkit.launch(), L = simLeague(); L.off = true; const server = simSite(L); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } }), page = await context.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.setDefaultTimeout(8000);
    await page.clock.install({ time: L.now }); await signInAs(page, base, SIGN_IN); await page.waitForFunction(() => window.__upsReady === true);
    const go = async (h) => { await page.evaluate((x) => { location.hash = '#/' + x; }, h); await page.locator('#ups-h1').waitFor({ state: 'attached' }); };
    const report = async (name) => { await page.locator('[data-fk="fo-view"]').first().click(); await page.locator('.pl-menu-item').filter({ hasText: name }).first().click(); await page.locator('.rp-results tbody tr:not(.dt-group)').first().waitFor(); };
    const figures = () => page.locator('.fo-head .fo-fig:visible').count();
    await go('front-office'); await report('Overview');
    const line = await page.locator('.fo-head .fo-bar.is-line').innerText(); assert.match(line, /\d{4} room/); assert.match(line, /confirmed/); assert.match(line, /projected|ceiling|at most|only if/i); assert.equal(await figures(), 2);
    assert.equal(await page.locator('.fo-head .fo-bar.is-line').evaluate((e) => getComputedStyle(e).position), 'static', 'it scrolls away with the page');
    for (const name of ['Contracts & Cuts', 'Performance', 'Matchups & Projections']) { await report(name); assert.equal(await figures(), 0, name); }
    await report('Next Season'); assert.equal(await figures(), 0); assert.match(await page.locator('.rp-nxline').innerText(), /\d{4} room/);
    for (const h of ['front-office/adjustments-and-penalties', 'front-office/activity-and-history']) { await go(h); assert.equal(await figures(), 0, h); }
    await go('front-office/decisions-and-cap-plan'); const years = page.locator('.sc-years > .fo-yr'); await years.first().waitFor({ state: 'attached' });
    assert.equal(await figures(), 0, 'the plan has its own figures');
    const shown = () => years.evaluateAll((l) => l.filter((e) => e.getBoundingClientRect().height).map((e) => e.innerText.replace(/\s+/g, ' ')));
    const first = await shown(); assert.equal(first.length, 2, `two beside next season: ${first}`); for (const s of first) assert.match(s, /^\d{4} .*room, \w+/, 'each says what it is');
    const y0 = Number(first[0].slice(0, 4)); assert.equal(Number(first[1].slice(0, 4)), y0 + 2, `three seasons running from ${y0}`);
    const more = page.locator('[data-fk="sc-years"]'); if (await more.count()) { assert.match(await more.innerText(), /^Show \d{4}/); await more.click(); assert.equal((await shown()).length, await years.count()); }
    await page.setViewportSize({ width: 1024, height: 800 }); await go('front-office'); await report('Overview'); await page.locator('.fo-head .fo-bar.ondark').waitFor(); assert.equal(await page.locator('.fo-bar.is-line').count(), 0, 'from 600 px the bar is as before');
    assert.deepEqual(errors, []); await context.close();
  } finally { await browser.close(); server.close(); server.closeAllConnections?.(); }
});
