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
      await to('front-office/decisions-and-cap-plan', '.dc-board'); const tiles = page.locator('.fo-yr'), year = async (i) => (await tiles.nth(i).innerText()).replace(/\s+/g, ' ');
      assert.equal(await tiles.count(), 4); const start = await year(1); await fits('the board');
      // one season's room, line by line
      await tiles.nth(1).click(); assert.match(await main.locator('.fo-yr-how').innerText(), /How 2027 adds up/); await tiles.nth(1).click(); assert.equal(await main.locator('.fo-yr-how').count(), 0);
      // nothing is chosen for the owner, and every choice opens beside the others: its salaries, its room and its two ways on
      assert.equal(await main.locator('.dc-row .is-plan').count(), 0); const id = await main.locator('.dc-group.is-due .dc-row').filter({ has: page.locator('.dc-set.for-mym') }).first().getAttribute('data-row'), row = main.locator(`.dc-row[data-row="${id}"]`);
      await row.locator(`[data-fk="dc-${id}-mym2"]`).click(); const cards = row.locator('.dc-card'); await cards.first().waitFor(); if (width < 700) { assert.equal(await cards.filter({ visible: true }).count(), 1, 'the one pressed is in view and the rest are a press away'); await row.locator(`[data-fk="dc-${id}-rest"]`).click(); }
      assert.ok(await cards.count() >= 3, 'side by side'); for (const t of await cards.allInnerTexts()) { assert.match(t, /Salary[\s\S]*Cap room/i, t); assert.match(t, /Add to Plan/); assert.match(t, /Execute/); } await fits('every choice');
      const add = main.locator(`[data-fk="dc-${id}-mym2-plan"]`); await add.click(); assert.match(await add.innerText(), /Remove from plan/); const planned = await year(1); assert.notEqual(planned, start); await fits('with a move');
      // the choice is in the plan once, as Planned; planning it sent nothing. On a phone the plan is one press away along the bottom
      if (width <= 1000) await page.locator('.fo-bottom').click(); const plan = page.locator(width <= 1000 ? '.fo-sheet' : '.fo-mine'); assert.match(await plan.innerText(), /Planned, open now\s*1/); assert.equal(await plan.locator('.pl-list > li').count(), 1); await fits('the plan'); if (width <= 1000) await page.keyboard.press('Escape');
      await main.getByRole('button', { name: 'Undo', exact: true }).first().click(); assert.equal(await year(1), start); await main.getByRole('button', { name: 'Redo', exact: true }).first().click(); assert.equal(await year(1), planned);
      // the auction page starts from the same plan
      await to('auctions/prepare', '.ar-stand'); assert.match(await main.locator('.ar-stand').innerText(), /1 planned move and rookies counted/); await fits('Auctions, Prepare');
      await page.reload(); await page.waitForFunction(() => window.__upsReady); await to('front-office/decisions-and-cap-plan', '.dc-board'); assert.equal(await year(1), planned, 'kept for the next visit');
      if (!(await main.locator(`[data-fk="dc-${id}-mym2-plan"]`).count())) await main.locator(`[data-fk="dc-${id}-mym2"]`).click(); await main.locator(`[data-fk="dc-${id}-mym2-plan"]`).click(); assert.equal(await year(1), start, 'taken out again');
      // one kind of choice, by its own address
      await to('front-office/decisions-and-cap-plan/tags', '.dc-board'); assert.match(await main.locator('.dc-board').innerText(), /one tag for offense \(12 players could use it\), one tag for defense, a kicker or a punter \(6 players could use it\)/); await fits('tags');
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
test('next season’s room is one figure on the roster, Decisions & Cap Plan, the Trade War Room and Auctions, whether the penalties are known, partly known or not known', { skip: !tools, timeout: 110000 }, () => site(async ({ page, to, words }) => {
  // made-up penalties, given to the page the way the league's own answer would be
  const told = (a) => page.evaluate(async (x) => { const { setLeagueAnswers } = await import('/js/data/league_answers.js'); setLeagueAnswers((name) => (name === 'nextSeason' && x ? { franchiseId: '0008', season: 2027, teams: [{ id: '0008', waiting: false, unpriced: [], held: [], rows: [], ...x }] } : null)); }, a);
  const room = (text) => { const m = /(at most )?\$([\d,]+)(K?)/i.exec(text); return m && [m[0], m[1], String(Number(m[2].replace(/,/g, '')) * (m[3] ? 1000 : 1))]; }, read = async (at, sel) => { await to(at, sel); const m = room(await words(page.locator(sel).first())); assert.ok(m, `${at} shows a figure`); return `${m[1] ? 'at most ' : ''}${Number(m[2].replace(/,/g, ''))}`; };
  let before = null, spend = null;
  for (const [what, a, off] of [['not known', null, 0], ['known', { total: 12345, complete: true }, 12345], ['partly known', { total: 7000, complete: false, unpriced: ['a player'] }, 7000]]) {
    await told(a); await to('home', '#ups-h1'); const seen = { office: await read('front-office/roster', '.fo-bar > .fo-fig ~ .fo-fig b'), actions: await read('front-office/decisions-and-cap-plan', '.fo-bar > .fo-fig ~ .fo-fig b'), plan: await read('front-office/decisions-and-cap-plan', '.fo-yr:nth-child(2) b'), now: await read('front-office/decisions-and-cap-plan', '.pl-top dd'), money: await read('front-office/decisions-and-cap-plan', '.fo-money dd'), auctions: await read('auctions/prepare', '.fo-money dd') };
    await to('market/trade-war-room', '#trade-mine-roster [data-add]'); if (before === null) await page.locator('#trade-mine-roster [data-add]').first().click(); const row = page.locator('.mk-impact tr').filter({ hasText: /2027 cap room|Cap room 2027/i }).first(); const cell = room(await words(row.locator('td').first())); assert.ok(cell, 'the trade shows a figure'); seen.trade = `${cell[1] ? 'at most ' : ''}${Number(cell[2].replace(/,/g, ''))}`; assert.equal(((await words(row.locator('td').first())).match(/at (most|least)/g) ?? []).length, a?.complete ? 0 : 2, 'an upper limit says so before and after the trade');
    before ??= Number(seen.office.replace(/\D/g, '')); const want = `${a?.complete ? '' : 'at most '}${before - off}`; for (const [page, got] of Object.entries(seen)) assert.equal(got, want, `${what}, ${page}`);
    // what isn't known is said, never counted as nothing
    await to('front-office/decisions-and-cap-plan', '.fo-mine'); const mine = await words(page.locator('.fo-mine')); if (a?.complete) assert.doesNotMatch(mine, /penalties aren’t known/); else assert.match(mine, /penalt/i); assert.doesNotMatch(mine, /Penalties\s*\$0\b/);
    const left = await words(page.locator('.fo-money .is-sum')); if (spend === null) spend = left; else assert.notEqual(left, spend); assert.equal(/at most/i.test(left), !a?.complete, 'and what is left to spend says the same');
  }
}));
test('auction strategies: a second one starts as a copy, a planned player changes one and not the other, both sit side by side, and another team’s page has neither', { skip: !tools, timeout: 110000 }, () => site(async ({ page, to, words }) => {
  await to('auctions/prepare', '.fo-money'); const left = () => words(page.locator('.fo-money .is-sum')), start = await left();
  await page.locator('[data-fk="ap-another"]').click(); assert.equal(await left(), start, 'a copy costs what the first one does'); await page.getByRole('button', { name: /^Add (WR|QB)/ }).first().click(); await page.waitForFunction((t) => document.querySelector('.fo-money .is-sum').innerText.replace(/\s+/g, ' ').trim() !== t, start); const second = await left();
  const ways = page.locator('.ap-ways'); assert.match(await words(ways), /My plan/); assert.match(await words(ways), /My plan, another way/); await page.getByRole('button', { name: 'Undo', exact: true }).first().click(); assert.equal(await left(), start); await page.getByRole('button', { name: 'Redo', exact: true }).first().click(); assert.equal(await left(), second);
  await to('front-office/decisions-and-cap-plan', '.fo-mine'); assert.equal(await words(page.locator('.fo-money .is-sum')), second, 'the Cap Plan is on the same plan');
  await page.evaluate(() => localStorage.setItem('ups2.f0.viewingAs', '"0001"')); await page.reload(); await page.waitForFunction(() => window.__upsReady); await to('auctions/prepare', '.ar-prep'); assert.doesNotMatch(await words(page.locator('#ups-main')), /another way/);
}));

test('no choice is given as advice: Howden and White show each choice at its own cost, and opening one picks nothing (reviewed Dec 27, 2026)', { skip: !tools, timeout: 60000 }, () => site(async ({ page, to, words }) => {
  await to('front-office/decisions-and-cap-plan', '.dc-board'); const main = page.locator('#ups-main'), row = (n) => main.locator('.dc-row', { hasText: n }); assert.doesNotMatch(await words(main), /Cheapest|Recommended|Best way|Lowest/i);
  assert.match(await words(main), /one tag for offense \(12 players could use it\), one tag for defense, a kicker or a punter \(6 players could use it\)/);
  // a $3,000 tag for one season against two seasons at $4,000: both are on the row, and neither is marked as better
  assert.match(await words(row('Jordan Howden')), /MYM.*\$4K.*Tag.*est\. \$3K/i); assert.match(await words(row('Devin White')), /\$4K/);
  const before = await page.locator('.fo-yr').nth(1).innerText(); await row('Jordan Howden').locator('.dc-chip').first().click(); const cards = row('Jordan Howden').locator('.dc-card'); await cards.first().waitFor(); assert.equal(await page.locator('.fo-yr').nth(1).innerText(), before); assert.equal(await main.locator('.dc-row .is-plan').count(), 0);
  assert.match(await words(cards.filter({ hasText: 'Franchise tag' })), /Defense tag, 2027: 1 of 1 \(now 0\)/, 'the tag says what it uses up');
}));
