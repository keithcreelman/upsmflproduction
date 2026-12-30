// My plan as one board: the four seasons, a choice made on the row, what it does to each season, and the way back. Contract Actions keeps what is open in view.
// The league's real rosters, from the pinned copy. Axe, sideways scroll, nothing sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadTools, runAxe } from './harness.mjs';
import { createLocalPreview } from '../../scripts/preview_standings.mjs';
import { readPinnedProjection } from '../../scripts/lib/hosted_snapshot.mjs';
const tools = loadTools(), APP = fileURLToPath(new URL('../../', import.meta.url)), SHARED = /pp-num/;   // the shared portrait's initials: see office_plans_rulings

test('one page, one plan: a choice opens its own window, changes the seasons, can be undone, and every page follows the plan that is open', { skip: !tools, timeout: 170000 }, async () => {
  const server = createLocalPreview(readPinnedProjection(APP), { reviewZip: null }); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`, errors = [], sent = []; let browser;
  try {
    browser = await tools.pw.chromium.launch();
    await Promise.all([[1440, 'dark'], [375, 'light'], [320, 'hc']].map(async ([width, theme]) => {
      const page = await (await browser.newContext({ viewport: { width, height: 900 } })).newPage(); page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(e.message)); page.on('request', (r) => { if (r.method() !== 'GET') sent.push(r.url()); });
      await page.addInitScript((t) => { localStorage.setItem('ups2.f0.viewingAs', '"0008"'); localStorage.setItem('ups2.f0.prefs', JSON.stringify({ theme: t })); }, theme); await page.goto(`${base}/`); await page.waitForFunction(() => window.__upsReady);
      const to = async (at, ready) => { await page.evaluate((r) => { location.hash = `#/${r}`; }, at); await page.locator(ready).first().waitFor(); }, main = page.locator('#ups-main');
      /** On a phone a row can sit under the fixed bar where the page happens to be. It counts as covered only if it still is once scrolled to. */
      const covered = (n) => page.evaluate((q) => { const el = document.querySelector(q), was = scrollY; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(), free = r.height >= 24 && [r.top + 1, r.bottom - 1].every((y) => el.contains(document.elementFromPoint(r.left + r.width / 2, y))); scrollTo(0, was); return !free; }, n.split(' :: ')[0]);
      const fits = async (at) => { await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, `${at} at ${width}`); const left = []; for (const v of await runAxe(page, tools.axeSource)) { const nodes = []; for (const n of v.nodes) if (!SHARED.test(JSON.stringify(n)) && (!/partially obscured/.test(n) || (width >= 600 ? !/menu/.test(at) : await covered(n)))) nodes.push(n); if (nodes.length) left.push({ ...v, nodes }); } assert.deepEqual(left, [], `${at} at ${width}, ${theme}`); };
      await to('front-office/decisions-and-cap-plan', '.pb'); const tiles = page.locator('.fo-yr'), year = async (i) => (await tiles.nth(i).innerText()).replace(/\s+/g, ' '), box = page.locator('.udlg');
      const shut = async () => { await box.getByRole('button', { name: 'Close', exact: true }).last().click(); await box.waitFor({ state: 'detached' }); };
      assert.equal(await tiles.count(), 4); assert.match(await year(0), /2027 cap room/i, 'next season first'); const start = await year(0); await fits('the board');
      // one season's room, line by line
      await tiles.nth(0).click(); assert.match(await main.locator('.fo-yr-how').innerText(), /How 2027 adds up/); await tiles.nth(0).click(); assert.equal(await main.locator('.fo-yr-how').count(), 0);
      // nothing is chosen for the owner. An outlined label opens its own action and nothing else; his name opens every option, a line each with its own Plan
      assert.equal(await main.locator('.pb-p.is-planned').count(), 0); const way = main.locator('.pb .pb-way.for-mym').first(), id = (await way.getAttribute('data-fk')).split('-')[1], row = main.locator(`.pb-p[data-row="${id}"]`), cards = box.locator('.dc-card');
      await way.click(); await cards.first().waitFor(); assert.equal(await cards.count(), 1, 'only the one pressed'); assert.match(await box.locator('h2').innerText(), /^Mid-Year Multi/); assert.match(await box.innerText(), /PPG/, 'and how he has played'); await fits('one choice'); await shut();
      const who = () => main.locator(`[data-fk="pb-${id}"]`).click(), ways = box.locator('.wy'); await who(); await ways.first().waitFor(); assert.ok(await ways.count() >= 3); for (const t of await ways.allInnerTexts()) assert.match(t, /Plan/); assert.match(await ways.last().innerText(), /Cut/, 'a cut comes last'); assert.match(await box.innerText(), /This is a live transaction and will be submitted to MFL\./); await fits('every option');
      await box.locator(`[data-fk="dc-${id}-side"]`).click(); await cards.first().waitFor(); if (width < 700) assert.equal(await cards.filter({ visible: true }).count(), 1, 'one in view on a phone and the rest a press away'); for (const t of await cards.filter({ visible: true }).allInnerTexts()) assert.match(t, /Salary[\s\S]*Cap room/i, t); await fits('side by side'); await shut();
      const add = box.locator(`[data-fk="dc-${id}-mym2-plan"]`), choose = async () => { await who(); await add.click(); }; await choose(); assert.match(await add.innerText(), /Remove from plan/); const planned = await year(0); assert.notEqual(planned, start); await fits('with a move'); await shut();
      // on the board he stands with the signed players, boxed and called Planned; the plan's window has the move once, and planning it sent nothing
      assert.match(await row.innerText(), /Planned: MYM/); assert.ok(await row.evaluate((n) => n.classList.contains('is-planned') && getComputedStyle(n).borderTopStyle === 'dashed')); await page.locator('[data-fk="fo-moves"]').click(); const plan = page.locator('.fo-sheet'); await plan.waitFor(); assert.match(await plan.innerText(), /Planned, open now\s*1/); assert.equal(await plan.locator('.pl-list > li').count(), 1); await fits('the plan');
      await plan.getByRole('button', { name: 'Undo', exact: true }).click(); assert.equal(await year(0), start); await plan.getByRole('button', { name: 'Redo', exact: true }).click(); assert.equal(await year(0), planned); await page.keyboard.press('Escape'); await plan.waitFor({ state: 'detached' });
      // letting a player go is a choice for planning: he moves to Back to Auction as Planned, no figure moves, and it comes back off
      const free = (await main.locator('.pb-p:not(.is-planned) .pb-way').first().getAttribute('data-fk')).split('-')[1], open_ = async () => { await main.locator(`[data-fk="pb-${free}"]`).click(); await box.locator(`[data-fk="dc-${free}-letgo"]`).click(); await shut(); }; await open_(); assert.match(await main.locator(`.pb-p[data-row="${free}"]`).innerText(), /Planned\s+your choice/i); assert.equal(await year(0), planned); await fits('a player let go'); await open_(); assert.equal(await main.locator(`.pb-p[data-row="${free}"] .pb-way`).count() > 0, true);
      // one selector for every plan: a copy is named and opened, the first one stays as it is, and the decisions and next season's roster both follow whichever is open
      const menu = main.locator('.sc-menu'), manage = main.locator('[data-fk="fo-manage"]'); await manage.click(); await menu.waitFor(); await fits('the plan menu'); await menu.locator('[data-fk="fo-copy"]').click(); await page.locator('#fo-name').fill('Keep the money'); await page.locator('#fo-name').press('Enter'); await menu.waitFor({ state: 'detached' }); assert.match(await manage.innerText(), /Keep the money/); assert.equal(await year(0), planned);
      await choose(); await shut(); assert.equal(await year(0), start, 'taken out of the copy'); await to('front-office/decisions-and-cap-plan/by-deadline', '.pb'); assert.match(await manage.innerText(), /Keep the money/); assert.match(await main.locator('.pb').innerText(), /By \w{3}, \w{3} \d+/); const without = await main.locator('.pb').innerText(); await fits('by deadline');
      await manage.click(); await menu.locator('.sc-item').first().click(); assert.equal(await year(0), planned, 'the first is as it was'); assert.notEqual(await main.locator('.pb').innerText(), without, 'the board is the open plan’s'); await to('front-office/decisions-and-cap-plan/roster', '.pb'); assert.match(await main.locator('.pb').innerText(), /Quarterbacks/); await to('front-office/decisions-and-cap-plan/compare', '.fo-body table'); assert.match(await main.innerText(), /Keep the money/); await fits('compare'); await to('front-office/decisions-and-cap-plan', '.pb');
      // the auction page starts from the same plan
      await to('auctions/prepare', '.ar-stand'); assert.match(await main.locator('.ar-stand').innerText(), /1 planned move and rookies counted/); await fits('Auctions, Prepare');
      await page.reload(); await page.waitForFunction(() => window.__upsReady); await to('front-office/decisions-and-cap-plan', '.pb'); assert.equal(await year(0), planned, 'kept for the next visit'); await choose(); await shut(); assert.equal(await year(0), start, 'taken out again');
      // a cut after the season can be planned and never sent: the window that offers it has no way to send it, and says how to cut today
      const cut = box.locator('.dc-which'); await to('front-office/decisions-and-cap-plan/cut', '.dc-cuts'); let tried = false;
      for (const b of await main.locator('.dc-cuts [data-fk$="-cut"]').all()) { await b.click(); await box.waitFor(); if (await cut.count()) { await cut.locator('[data-fk$="-cutend"]').click(); assert.ok(await box.locator('[data-fk$="-cutend-go"]').isDisabled()); assert.equal(await box.locator('[data-fk$="-cut-go"]').count(), 0); assert.match(await box.innerText(), /To cut today, use Cut now/); assert.match(await box.innerText(), /PPG/); await fits('a cut after the season'); tried = true; } await shut(); if (tried) break; } assert.ok(tried);
      // one kind of choice, by its own address
      await to('front-office/decisions-and-cap-plan/tags', '.pb'); assert.match(await main.locator('.dc-board').innerText(), /one tag for offense \(12 players could use it\), one tag for defense, a kicker or a punter \(6 players could use it\)/); await fits('tags');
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
    await told(a); await to('home', '#ups-h1'); const seen = { office: await read('front-office/roster', '.fo-bar > .fo-fig ~ .fo-fig b'), plan: await read('front-office/decisions-and-cap-plan', '.sc-fig.is-main b'), next: await read('front-office/decisions-and-cap-plan/moves', '.sc-fig.is-main b'), auctions: await read('auctions/prepare', '.fo-money dd') };
    await to('market/trade-war-room', '#trade-mine-roster [data-add]'); if (before === null) await page.locator('#trade-mine-roster [data-add]').first().click(); const row = page.locator('.mk-impact tr').filter({ hasText: /2027 cap room|Cap room 2027/i }).first(); const cell = room(await words(row.locator('td').first())); assert.ok(cell, 'the trade shows a figure'); seen.trade = `${cell[1] ? 'at most ' : ''}${Number(cell[2].replace(/,/g, ''))}`; assert.equal(((await words(row.locator('td').first())).match(/at (most|least)/g) ?? []).length, a?.complete ? 0 : 2, 'an upper limit says so before and after the trade');
    before ??= Number(seen.office.replace(/\D/g, '')); const want = `${a?.complete ? '' : 'at most '}${before - off}`; for (const [page, got] of Object.entries(seen)) assert.equal(got, want, `${what}, ${page}`);
    // what isn't known is said, never counted as nothing
    await to('front-office/decisions-and-cap-plan', '.sc-figs'); if (!await page.locator('.fo-yr-how').count()) await page.locator('.sc-fig.is-main').click(); const mine = await words(page.locator('.fo-yr-how')); if (a?.complete) assert.doesNotMatch(mine, /penalties aren’t known/); else assert.match(mine, /penalt/i); assert.doesNotMatch(mine, /Penalties\s*\$0\b/);
    const left = await words(page.locator('.sc-fig.is-left b')); if (spend === null) spend = left; else assert.notEqual(left, spend); assert.equal(/at most/i.test(left), !a?.complete, 'and what is left to spend says the same');
  }
}));
test('auction strategies: a second one starts as a copy, a planned player changes one and not the other, both sit side by side, and another team’s page has neither', { skip: !tools, timeout: 110000 }, () => site(async ({ page, to, words }) => {
  await to('auctions/prepare', '.fo-money'); const left = () => words(page.locator('.fo-money .is-sum')), start = await left();
  await page.locator('[data-fk="ap-another"]').click(); assert.equal(await left(), start, 'a copy costs what the first one does'); await page.getByRole('button', { name: /^Add (WR|QB)/ }).first().click(); await page.waitForFunction((t) => document.querySelector('.fo-money .is-sum').innerText.replace(/\s+/g, ' ').trim() !== t, start); const second = await left();
  const ways = page.locator('.ap-ways'); assert.match(await words(ways), /My plan/); assert.match(await words(ways), /My plan, another way/); await page.getByRole('button', { name: 'Undo', exact: true }).first().click(); assert.equal(await left(), start); await page.getByRole('button', { name: 'Redo', exact: true }).first().click(); assert.equal(await left(), second);
  await to('front-office/decisions-and-cap-plan', '.sc-figs'); const money = (t) => /\$[\d,]+/.exec(t)[0]; assert.equal(money(await words(page.locator('.sc-fig.is-left b'))), money(second), 'the Cap Plan is on the same plan'); assert.match(await words(page.locator('[data-fk="fo-manage"]')), /another way/);
  await page.evaluate(() => localStorage.setItem('ups2.f0.viewingAs', '"0001"')); await page.reload(); await page.waitForFunction(() => window.__upsReady); await to('auctions/prepare', '.ar-prep'); assert.doesNotMatch(await words(page.locator('#ups-main')), /another way/);
}));

test('no choice is given as advice: Howden and White show each choice at its own cost, and opening one picks nothing (reviewed Dec 27, 2026)', { skip: !tools, timeout: 60000 }, () => site(async ({ page, to, words }) => {
  await to('front-office/decisions-and-cap-plan', '.pb'); const main = page.locator('#ups-main'), row = (n) => main.locator('.pb-p', { hasText: n }), box = page.locator('.dc-window'); assert.doesNotMatch(await words(main), /Cheapest|Recommended|Best way|Lowest/i);
  await page.getByRole('button', { name: 'By deadline' }).click(); assert.match(await words(main), /one tag for offense \(12 players could use it\), one tag for defense, a kicker or a punter \(6 players could use it\)/);
  // a $3,000 tag for one season against two seasons at $4,000: both are on the row, and neither is marked as better
  assert.match(await words(row('Jordan Howden')), /MYM.*Extend.*Tag/i);
  const before = await page.locator('.fo-yr').nth(0).innerText(); await row('Jordan Howden').locator('.fo-nm').click(); await box.waitFor(); assert.match(await words(box), /MYM, 2 years.*\$4,000.*Franchise tag.*\$3,000/i); assert.doesNotMatch(await words(box), /Cheapest|Recommended|Best way|Lowest/i); assert.equal(await page.locator('.fo-yr').nth(0).innerText(), before); assert.equal(await main.locator('.pb-p.is-planned').count(), 0); await box.getByRole('button', { name: 'Compare them side by side' }).click(); const cards = box.locator('.dc-card');
  assert.match(await words(cards.filter({ hasText: 'Franchise tag' })), /Defense tag, 2027: 1 of 1 \(now 0\)/, 'the tag says what it uses up');
}));
