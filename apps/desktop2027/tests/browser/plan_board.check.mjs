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
      /** On a phone a row can sit under the fixed bar where the page happens to be. It counts as covered only if it still is once scrolled to. */
      const covered = (n) => page.evaluate((q) => { const el = document.querySelector(q), was = scrollY; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(), free = r.height >= 24 && [r.top + 1, r.bottom - 1].every((y) => el.contains(document.elementFromPoint(r.left + r.width / 2, y))); scrollTo(0, was); return !free; }, n.split(' :: ')[0]);
      const fits = async (at) => { assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, `${at} at ${width}`); const left = []; for (const v of await runAxe(page, tools.axeSource)) { const nodes = []; for (const n of v.nodes) if (!SHARED.test(JSON.stringify(n)) && (width >= 600 || !/partially obscured/.test(n) || await covered(n))) nodes.push(n); if (nodes.length) left.push({ ...v, nodes }); } assert.deepEqual(left, [], `${at} at ${width}, ${theme}`); };
      await to('front-office/cap-plan', '.fo-mine'); const tiles = page.locator('.fo-yr'), year = async (i) => (await tiles.nth(i).innerText()).replace(/\s+/g, ' ');
      assert.equal(await tiles.count(), 4); const start = await year(1); await fits('the board');
      // one season's room, line by line
      await tiles.nth(1).click(); assert.match(await main.locator('.fo-yr-how').innerText(), /How 2027 adds up/); await tiles.nth(1).click(); assert.equal(await main.locator('.fo-yr-how').count(), 0);
      // keep a player on the row itself: next season's room falls, the row says what it does, and one press takes it back
      const id = await main.locator('.fo-dec .fo-either [data-fk$="-keep"]').first().evaluate((n) => n.closest('[data-row]').dataset.row), row = main.locator(`.fo-dec[data-row="${id}"]`), state = async () => (await row.getAttribute('class')).match(/is-(\w+)/)[1], first = await state(), keep = row.locator('[data-fk$="-keep"]'), go = row.locator('[data-fk$="-go"]');
      assert.deepEqual(await main.locator('.fo-dec .fo-allways').count(), 0, 'the prices and days of every choice wait behind a press'); assert.match(await keep.innerText(), /Keep/); assert.deepEqual([await keep.getAttribute('aria-pressed'), await go.getAttribute('aria-pressed')], ['false', 'false'], 'nothing is decided for the owner');
      // every way there is, each with its price or the reason it can't be done
      await main.locator(`[data-fk="fo-change-${id}"]`).click(); const ways = main.locator(`#fo-ways-${id} li`); await ways.first().waitFor(); assert.ok(await ways.count() >= 6, 'every choice is there'); for (const t of await ways.allInnerTexts()) assert.match(t, /\$|[a-z]{4,}/, t); assert.ok(await ways.filter({ hasText: /^Extend/ }).count()); assert.ok(await ways.filter({ hasText: /^Cut/ }).count()); await fits('every choice');
      const extend = ways.locator('button.fo-opt').first(), fk = await extend.getAttribute('data-fk'), chosen = main.locator(`[data-fk="${fk}"]`);
      await extend.click(); assert.equal(await chosen.getAttribute('aria-pressed'), 'true'); assert.equal(await state(), 'keep'); const planned = await year(1); assert.notEqual(planned, start); assert.match(planned, /was/); await fits('with a move');
      await main.getByRole('button', { name: 'Undo', exact: true }).click(); assert.equal(await year(1), start); await main.getByRole('button', { name: 'Redo', exact: true }).click(); assert.equal(await year(1), planned);
      // the auction page starts from the same plan
      await to('auctions/prepare', '.ar-stand'); assert.match(await main.locator('.ar-stand').innerText(), /1 planned move and rookies counted/); await fits('Auctions, Prepare');
      await to('front-office/cap-plan', '.fo-mine'); await keep.click(); assert.equal(await year(1), start); assert.equal(await state(), first, 'pressed again, undecided again');
      // letting go is a choice of its own: it costs nothing, it is counted, and it can be taken back
      await go.click(); assert.equal(await state(), 'go'); assert.equal(await year(1), start); await main.getByRole('button', { name: 'Undo', exact: true }).click(); assert.equal(await state(), first); await main.getByRole('button', { name: 'Redo', exact: true }).click(); assert.equal(await state(), 'go'); await page.reload(); await page.locator('.fo-mine').waitFor(); assert.equal(await state(), 'go', 'kept for the next visit'); await go.click(); assert.equal(await state(), first);
      // Contract Actions: what is open is in view, the rest one press away, and asking for one state opens it
      await to('front-office/contract-actions', '.fo-state'); assert.equal(await main.locator('section.fo-state.is-open').count(), 1); const later = main.locator('details.fo-state.is-next'); assert.equal(await later.getAttribute('open'), null); await fits('Contract Actions');
      await main.locator('[data-fk="fo-state-next"]').click(); assert.equal(await main.locator('section.fo-state').count(), 1); assert.ok(await main.locator('section.fo-state.is-next tbody tr').count());
      await page.close();
    }));
    assert.deepEqual(errors, []); assert.deepEqual(sent, []);
  } finally { await browser?.close(); await new Promise((r) => server.close(r)); }
});

/** The pinned league, looked at as one team, with nothing sent. */
async function site(run, width = 1440) {
  const server = createLocalPreview(readPinnedProjection(APP), { reviewZip: null }); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`, errors = [], sent = []; let browser;
  try {
    browser = await tools.pw.chromium.launch(); const page = await (await browser.newContext({ viewport: { width, height: 900 } })).newPage(); page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(e.message)); page.on('request', (r) => { if (r.method() !== 'GET') sent.push(r.url()); });
    await page.addInitScript(() => { if (!localStorage.getItem('ups2.f0.viewingAs')) localStorage.setItem('ups2.f0.viewingAs', '"0008"'); }); await page.goto(`${base}/`); await page.waitForFunction(() => window.__upsReady);
    const words = (l) => l.innerText().then((t) => t.replace(/\s+/g, ' ').trim()), to = async (at, ready) => { await page.evaluate((r) => { location.hash = `#/${r}`; }, at); await page.locator(ready).first().waitFor(); };
    await run({ page, to, words }); assert.deepEqual(errors, []); assert.deepEqual(sent, []);
  } finally { await browser?.close(); await new Promise((r) => server.close(r)); }
}
test('next season’s room is one figure on Front Office, Cap Plan, the Trade War Room, Auctions and Contract Actions, whether the penalties are known, partly known or not known', { skip: !tools, timeout: 110000 }, () => site(async ({ page, to, words }) => {
  // made-up penalties, given to the page the way the league's own answer would be
  const told = (a) => page.evaluate(async (x) => { const { setLeagueAnswers } = await import('/js/data/league_answers.js'); setLeagueAnswers((name) => (name === 'nextSeason' && x ? { franchiseId: '0008', season: 2027, teams: [{ id: '0008', waiting: false, unpriced: [], held: [], rows: [], ...x }] } : null)); }, a);
  const room = (text) => { const m = /(at most )?\$([\d,]+)(K?)/i.exec(text); return m && [m[0], m[1], String(Number(m[2].replace(/,/g, '')) * (m[3] ? 1000 : 1))]; }, read = async (at, sel) => { await to(at, sel); const m = room(await words(page.locator(sel).first())); assert.ok(m, `${at} shows a figure`); return `${m[1] ? 'at most ' : ''}${Number(m[2].replace(/,/g, ''))}`; };
  let before = null, spend = null;
  for (const [what, a, off] of [['not known', null, 0], ['known', { total: 12345, complete: true }, 12345], ['partly known', { total: 7000, complete: false, unpriced: ['a player'] }, 7000]]) {
    await told(a); await to('home', '#ups-h1'); const seen = { office: await read('front-office/roster-and-contracts', '.fo-bar > .fo-fig b'), actions: await read('front-office/contract-actions', '.fo-bar > .fo-fig b'), plan: await read('front-office/cap-plan', '.fo-yr:nth-child(2) b'), money: await read('front-office/cap-plan', '.fo-money dd'), auctions: await read('auctions/prepare', '.fo-money dd') };
    await to('market/trade-war-room', '#trade-mine-roster [data-add]'); if (before === null) await page.locator('#trade-mine-roster [data-add]').first().click(); const row = page.locator('.mk-impact tr').filter({ hasText: /2027 cap room|Cap room 2027/i }).first(); const cell = room(await words(row.locator('td').first())); assert.ok(cell, 'the trade shows a figure'); seen.trade = `${cell[1] ? 'at most ' : ''}${Number(cell[2].replace(/,/g, ''))}`; assert.equal(((await words(row.locator('td').first())).match(/at (most|least)/g) ?? []).length, a?.complete ? 0 : 2, 'an upper limit says so before and after the trade');
    before ??= Number(seen.office.replace(/\D/g, '')); const want = `${a?.complete ? '' : 'at most '}${before - off}`; for (const [page, got] of Object.entries(seen)) assert.equal(got, want, `${what}, ${page}`);
    // what isn't known is said, never counted as nothing
    await to('front-office/cap-plan', '.fo-mine'); const mine = await words(page.locator('.fo-mine')); if (a?.complete) assert.doesNotMatch(mine, /penalties aren’t known/); else assert.match(mine, /penalt/i); assert.doesNotMatch(mine, /Penalties\s*\$0\b/);
    const left = await words(page.locator('.fo-money .is-sum')); if (spend === null) spend = left; else assert.notEqual(left, spend); assert.equal(/at most/i.test(left), !a?.complete, 'and what is left to spend says the same');
  }
}));
test('auction strategies: a second one starts as a copy, a planned player changes one and not the other, both sit side by side, and another team’s page has neither', { skip: !tools, timeout: 110000 }, () => site(async ({ page, to, words }) => {
  await to('auctions/prepare', '.fo-money'); const left = () => words(page.locator('.fo-money .is-sum')), start = await left();
  await page.locator('[data-fk="ap-another"]').click(); assert.equal(await left(), start, 'a copy costs what the first one does'); await page.getByRole('button', { name: /^Add (WR|QB)/ }).first().click(); await page.waitForFunction((t) => document.querySelector('.fo-money .is-sum').innerText.replace(/\s+/g, ' ').trim() !== t, start); const second = await left();
  const ways = page.locator('.ap-ways'); assert.match(await words(ways), /My plan/); assert.match(await words(ways), /My plan, another way/); await page.getByRole('button', { name: 'Undo', exact: true }).first().click(); assert.equal(await left(), start); await page.getByRole('button', { name: 'Redo', exact: true }).first().click(); assert.equal(await left(), second);
  await to('front-office/cap-plan', '.fo-mine'); assert.equal(await words(page.locator('.fo-money .is-sum')), second, 'the Cap Plan is on the same plan');
  await page.evaluate(() => localStorage.setItem('ups2.f0.viewingAs', '"0001"')); await page.reload(); await page.waitForFunction(() => window.__upsReady); await to('auctions/prepare', '.ar-prep'); assert.doesNotMatch(await words(page.locator('#ups-main')), /another way/);
}));

test('the lowest cost is never given as advice: Howden and White show what a tag uses up, and Keep picks nothing (reviewed Dec 27, 2026)', { skip: !tools, timeout: 60000 }, async () => {
  const server = createLocalPreview(readPinnedProjection(APP), { reviewZip: null }); await new Promise((r) => server.listen(0, '127.0.0.1', r)); let browser;
  try {
    browser = await tools.pw.chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); page.setDefaultTimeout(8000);
    await page.addInitScript(() => localStorage.setItem('ups2.f0.viewingAs', '"0008"')); await page.goto(`http://127.0.0.1:${server.address().port}/#/front-office/cap-plan`); await page.locator('.fo-dec').first().waitFor();
    const main = page.locator('#ups-main'), row = (n) => main.locator('.fo-dec', { hasText: n }); assert.doesNotMatch(await main.innerText(), /Cheapest|Recommended|Best way/i);
    assert.match(await main.innerText(), /The lowest 2027 cost isn’t a recommendation[\s\S]*A team has two tags at most: one offense tag, for 11 players who could use it; one defense tag, for 6 players who could use it, and 1 is awaiting review/);
    // a $3,000 tag for one season and the one defense tag, against two seasons at $4,000: both are on the row
    assert.match(await row('Jordan Howden').innerText(), /Lowest 2027 cost: tag, estimate \$3,000\. One year, and the one defense tag\. Longer: MYM, two years at \$4,000/);
    assert.match(await row('Devin White').innerText(), /Lowest 2027 cost: .*\$4,000[\s\S]*Longer: /);
    // Keep with more than one way opens them and changes nothing
    const before = await page.locator('.fo-yr').nth(1).innerText(); await row('Jordan Howden').locator('[data-fk$="-keep"]').click(); await main.locator('[id^="fo-ways-"] li').first().waitFor(); assert.equal(await page.locator('.fo-yr').nth(1).innerText(), before); assert.equal(await main.locator('.fo-dec.is-keep').count(), 0);
  } finally { await browser?.close(); await new Promise((r) => server.close(r)); }
});
