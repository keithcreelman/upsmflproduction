// The roster's five reports in a real browser, with a made-up league and stand-in answers for the NFL schedule and what each team gives up. The parts run side by side, each on pages of its own.
// A missing projection is a dash, a score and a projection are never one figure, a player who can be tagged never looks tagged, and a report keeps its position, order and search.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools, runAxe } from './harness.mjs';
import { report, position, positionOn, lens, panel, closePanel, addColumn, columns, players, sideways, table } from './roster_page.mjs';
import { createLocalPreview } from '../../scripts/preview_standings.mjs';
import { season } from './sample_league.mjs';
const tools = loadTools(), ME = '0001', REPORTS = ['Overview', 'Contracts & Cuts', 'Performance', 'Next Season', 'Matchups & Projections'];

test('the roster’s reports, on a computer and a phone', { skip: !tools, timeout: 180000, concurrency: 4 }, async (t) => {
  const { s } = season(), mine = s.rosters.rows.filter((p) => p.franchiseId === ME);
  mine.forEach((p) => { p.nflTeam = 'KC'; });
  const server = createLocalPreview(s, { reviewZip: null }); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port, errors = [], asked = []; let browser;
  try {
    browser = await tools.pw.chromium.launch();
    const pickView = report, onView = async (page) => (await page.locator('#fo-view strong').innerText()).trim(), names = async (page) => { await page.locator('#fo-view').click(); const l = await page.locator('.fo-view .pl-menu-list').getByRole('button').allInnerTexts(); await page.keyboard.press('Escape'); return l.map((x) => x.trim()); };
    const top = (page) => page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));   // a name half under a bar that stays on the screen isn't a small target
    const open = async (width, theme, { plain = false } = {}) => {
      const page = await browser.newPage({ viewport: { width, height: 900 } }); page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(e.message)); page.on('request', (r) => { if (!r.url().startsWith(base + '/') || r.method() !== 'GET') asked.push(r.url()); });
      await page.addInitScript(([f, t_]) => { localStorage.setItem('ups2.f0.viewingAs', JSON.stringify(f)); localStorage.setItem('ups2.f0.prefs', JSON.stringify({ theme: t_ })); }, [ME, theme]); await page.goto(base + (plain ? '/#/front-office/roster' : '/')); await page.waitForFunction(() => window.__upsReady === true);
      const axe = async () => assert.deepEqual(await runAxe(page, tools.axeSource), []); if (plain) { await table(page).locator('thead').waitFor(); return { page, axe }; }   // a copy with no sign-in keeps an owner's views in this browser
      const at = await page.evaluate(async () => { const { setLive } = await import('/js/components/kit/act.js'), none = { state: 'unavailable', data: null }, game = (week, opponent, us, them) => ({ week, opponent, home: true, kickoff: 4e9, us, them, final: us !== null });
        const all = Array.from({ length: 17 }, (_, i) => i + 1), byTeam = { KC: all.map((w) => (w <= 13 ? game(w, 'DEN', 20, 10) : game(w, 'DEN', null, null))), DEN: all.map((w) => (w <= 13 ? game(w, 'KC', 10, 20) : game(w, 'KC', null, null))) };
        const cell = { rank: 30, of: 32, perGame: 12.3 }, teams = { DEN: Object.fromEntries(['QB', 'RB', 'WR', 'TE', 'DL', 'LB', 'DB', 'PK', 'PN'].map((p) => [p, cell])) }, answers = { nflGames: { byTeam }, allowed: { teams, prior: false, season: 2026, from: 1, to: 13 } };
        setLive({ connected: true, session: { current: () => ({ signedIn: false }), check: async () => ({ signedIn: false }), subscribe: () => () => {} }, reads: { snapshot: () => none, load: async (n) => (answers[n] ? { state: 'ready', data: answers[n], readAt: Date.now() } : none), subscribe: () => () => {} }, actions: { sending: () => false } });
        location.hash = '#/front-office/roster'; return true; }); assert.ok(at);
      await table(page).getByText('vs DEN').first().waitFor(); return { page, axe };
    };
    const part = (name, fn) => t.test(name, fn), rowsOf = (page) => table(page).locator('tbody tr:not(.dt-group):not(.dt-more)');
    await Promise.all([
      ...['light', 'dark', 'hc'].map((theme) => part(`every report reads well in ${theme}`, async () => {
        const { page, axe } = await open(1440, theme); assert.ok(await table(page).locator('.dt-group').count() > 3, 'grouped by position');
        // every label that is filled in has something on the record behind it: none of these players has been tagged for next season
        const tags = await table(page).locator('.act-tag.for-tag').evaluateAll((l) => l.map((x) => [x.className, x.textContent])); assert.ok(tags.every(([c, x]) => (/at-done/.test(c) ? /^✓/.test(x) : !/Tagged/.test(x))), JSON.stringify(tags));
        for (const name of REPORTS) { await report(page, name); await table(page).locator('tbody tr').first().waitFor(); assert.equal(await sideways(page), 0, name); assert.doesNotMatch(await page.locator('main').innerText(), /\bnull|undefined|NaN/, name); await axe(); }
        await page.close();
      })),
      part('the week: no zero for a missing projection, no hindsight, and what stands behind a row', async () => {
        const { page, axe } = await open(1440, 'light'); await report(page, 'Matchups & Projections'); await table(page).getByText('vs DEN').first().waitFor(); const now = await page.locator('#mx-week').inputValue();
        assert.ok((await table(page).locator('td[data-column="mp"]').allInnerTexts()).every((x) => !/^0(\.0)?\b/.test(x.trim())), 'no projection is ever written as a zero');
        // another week: ranks and form stop before it, the lineup sentence goes, and the way back is the week list
        await page.locator('#mx-week').selectOption('8'); assert.match(await page.locator('.rp-said').innerText(), /Looking back: ranks and form are what was known before Week 8\. This is today’s roster\./); assert.doesNotMatch(await page.locator('.rp-said').innerText(), /Set your lineup/);
        const head = (await table(page).locator('thead').innerText()).replace(/\s+/g, ' '); assert.match(head, /Actual points/); assert.match(head, /before Week 8/); assert.doesNotMatch(await page.locator('.rp-report').innerText(), /pregame/i, 'nothing on an old week is called a pregame figure'); assert.ok((await table(page).locator('td[data-column="ma"]').allInnerTexts()).every((x) => !/30 of 32|3rd fewest/.test(x)), 'no rank from later weeks stands in'); await axe();
        await page.locator('#mx-week').selectOption(now); assert.match(await page.locator('.rp-said').innerText(), /Set your lineup in Game Day/);
        const first = table(page).locator('[data-fk^="mx-"]').first(); await first.click(); const box = table(page).locator('.mx-detail'); await box.waitFor(); const said = await box.innerText(); assert.match(said, /Still to come/); assert.match(said, /Finished/); assert.ok(await box.locator('.is-done').count() > 0); await axe(); await table(page).locator('[data-fk^="mx-"][aria-expanded="true"]').click(); assert.equal(await box.count(), 0);
        // four weeks side by side, and never a week after the UPS season
        await lens(page, 'Next four weeks'); const weeks = () => table(page).locator('thead th[data-column^="ru"]').evaluateAll((l) => l.map((x) => x.textContent.match(/Week \d+/)[0])); await page.locator('#mx-week').selectOption('10'); assert.deepEqual(await weeks(), ['Week 10', 'Week 11', 'Week 12', 'Week 13']); await axe();
        await page.locator('#mx-week').selectOption('16'); assert.deepEqual(await weeks(), ['Week 16', 'Week 17']); assert.match((await table(page).locator('thead').innerText()).replace(/\s+/g, ' '), /UPS playoffs/); await page.close();
      }),
      part('Performance: a position brings its own statistics, PPG keeps its period, and small numbers are said to be small', async () => {
        const { page, axe } = await open(1440, 'light'); await report(page, 'Performance'); assert.equal((await columns(page))[1], 'ppg'); const all = await columns(page); assert.deepEqual(all, ['name', 'ppg', 'l4', 'st', 'vol', 'volt']);
        for (const [p, own] of [['QB', ['db', 'rz5']], ['RB', ['share', 'ropp', 'rz5']], ['WR', ['rec', 'tshare', 'pt', 'ez']], ['DL', ['qbh', 'sack', 'tfl']], ['LB', ['tfl', 'sack']], ['PK', ['fgu45', 'fg4559', 'fg60', 'fgp']], ['PN', ['pavg', 'in20c', 'in10', 'in5']]]) { await position(page, p); assert.deepEqual(await columns(page), [...all, ...own], p); assert.equal(await sideways(page), 0, p); await axe(); }
        // a view this position doesn't have gives way to one it does
        await position(page, 'WR'); await lens(page, 'Opportunity'); assert.ok((await columns(page)).includes('tshare')); await position(page, 'LB'); assert.ok(!(await columns(page)).includes('tshare')); assert.ok((await columns(page)).includes('ppg'));
        await position(page, 'All'); await page.locator('#rp-per').selectOption('last4'); assert.match(await page.locator('.rp-said').innerText(), /Wk \d+–\d+/); await report(page, 'Contracts & Cuts'); assert.match(await page.locator('.rp-said').innerText(), /Penalties are as of the last finished week, Week \d+, whatever period you choose\./); await report(page, 'Performance'); assert.equal(await page.locator('#rp-per').inputValue(), 'last4', 'the period is kept'); await page.close();
      }),
      part('columns and saved views: changed for now, refused a UPS name, kept, updated, taken away, and there after a reload', async () => {
        const { page, axe } = await open(1440, 'light', { plain: true }); await report(page, 'Performance'); const was = await columns(page), sorted = () => table(page).locator('th[aria-sort="descending"]').evaluateAll((l) => l.map((x) => x.dataset.column));
        const change = async () => { await panel(page, 'c'); await page.locator('[data-fk="rp-mv-l4--1"]').click(); await page.locator('[data-fk="rp-out-volt"]').click(); await page.locator('[data-fk="rp-in-gms"], [data-fk="rp-in-age"]').first().click(); };
        await change(); const own = await columns(page); assert.deepEqual(own.slice(0, 3), ['name', 'l4', 'ppg']); assert.ok(!own.includes('volt')); await axe(); await page.locator('[data-fk="rp-reset"]').click(); assert.deepEqual(await columns(page), was, 'Use the default columns');
        // a UPS view's name is refused; the columns, the order and the position are all kept under his own
        await change(); await closePanel(page, 'c'); await table(page).locator('.sortbtn[data-k="ppg"]').click(); await position(page, 'WR'); await panel(page, 'c'); if ((await columns(page)).includes('st')) await page.locator('[data-fk="rp-out-st"]').click(); const mine_ = await columns(page); await panel(page, 's'); await page.locator('#rp-name').fill('Overview'); await page.locator('[data-fk="rp-save-new"]').click(); assert.match(await page.locator('#rp-trouble').innerText(), /UPS view/); assert.equal(await page.locator('#rp-name').inputValue(), 'Overview', 'what he typed is still there'); await axe();
        await page.locator('#rp-name').fill('Steady ones'); await page.locator('#rp-name').press('Enter'); assert.equal(await onView(page), 'Steady ones'); assert.deepEqual([await columns(page), await positionOn(page), await sorted()], [mine_, 'WR', ['ppg']]);
        await report(page, 'Performance'); assert.equal(await onView(page), 'Performance'); await report(page, 'Steady ones'); assert.deepEqual([await columns(page), await positionOn(page), await sorted()], [mine_, 'WR', ['ppg']], 'it opens the way it was saved');
        // changed again: the saved one stays until he updates it
        await panel(page, 'c'); await page.locator('[data-fk="rp-out-vol"]').click(); const less = await columns(page); assert.ok(!less.includes('vol')); await page.reload(); await page.waitForFunction(() => window.__upsReady === true); await table(page).locator('thead').waitFor(); assert.equal(await onView(page), 'Steady ones'); assert.deepEqual([await columns(page), await positionOn(page), await sorted()], [mine_, 'WR', ['ppg']], 'after a reload, as saved');
        await panel(page, 'c'); await page.locator('[data-fk="rp-out-vol"]').click(); await panel(page, 's'); await page.locator('[data-fk="rp-update"]').click(); assert.deepEqual(await columns(page), less); await report(page, 'Overview'); await report(page, 'Steady ones'); assert.deepEqual(await columns(page), less);
        await panel(page, 's'); await page.locator('[data-fk="rp-delete"]').click(); assert.ok(!(await names(page)).includes('Steady ones')); assert.equal(await onView(page), 'Performance'); assert.ok(await table(page).locator('tbody tr').count() > 0); await page.close();
      }),
      part('a position, a search and an order carry over, an address opens a report, and a laptop shows what the contracts are for', async () => {
        const { page } = await open(1440, 'light'); await position(page, 'WR'); const n = await players(page); await report(page, 'Matchups & Projections'); assert.equal(await positionOn(page), 'WR'); assert.equal(await players(page), n);
        await page.locator('#fo-search').fill('Sample'); await report(page, 'Contracts & Cuts'); assert.ok(!(await columns(page)).some((c) => ['ppg', 'l4', 'st'].includes(c)), 'no scoring among the contracts'); assert.equal(await page.locator('#fo-search').inputValue(), 'Sample'); assert.equal(await positionOn(page), 'WR'); await report(page, 'Overview'); assert.equal(await page.locator('#fo-search').inputValue(), 'Sample'); await page.locator('#fo-search').fill('');
        await page.evaluate(() => { location.hash = '#/front-office/roster/matchups-and-projections'; }); await page.waitForFunction(() => location.hash === '#/front-office/roster'); await page.locator('#fo-view strong').filter({ hasText: 'Matchups & Projections' }).waitFor(); await position(page, 'All');
        await page.setViewportSize({ width: 1280, height: 800 }); await report(page, 'Contracts & Cuts'); const seen = await table(page).locator('thead th[data-column]').evaluateAll((l) => l.filter((x) => { const r = x.getBoundingClientRect(); return r.width && r.right <= innerWidth + 1; }).map((x) => x.dataset.column)); for (const c of ['ct', 'sa0', 'y1', 'y2', 'cutc', 'gain', 'nxt', 'ac']) assert.ok(seen.includes(c), `${c} shows at 1280: ${seen}`);
        for (const name of REPORTS) { await report(page, name); assert.ok(await table(page).evaluate((box) => box.querySelector('table').getBoundingClientRect().right <= box.getBoundingClientRect().right + 1), `${name}: the table stays inside its panel at 1280`); } await report(page, 'Contracts & Cuts');
        // a filter names itself and has a way off
        await panel(page, 'f'); await page.locator('#rp-fv').fill('1'); await page.locator('[data-fk="rp-addf"]').click(); const chip = page.locator('[data-fk="rp-f-0"]'); await chip.waitFor(); await chip.click(); assert.equal(await chip.count(), 0); await page.close();
      }),
      part('a phone, 320 pixels wide: every report fits, opens to the rest of a player, and keeps its controls one press away', async () => {
        const { page, axe } = await open(320, 'light'); const down = await page.evaluate(() => document.querySelector('.rp-results tbody tr:not(.dt-group)').getBoundingClientRect().top - document.querySelector('.rp-report').getBoundingClientRect().top); assert.ok(down < 360, `the first player is ${down} px down`);
        for (const name of REPORTS) { await report(page, name); await rowsOf(page).first().waitFor(); assert.equal(await sideways(page), 0, name); await top(page); await axe(); const more = table(page).locator('.dt-rest-b').first(); if (await more.count()) { const row = table(page).locator('tbody tr', { has: page.locator('.dt-rest-b') }).first(), before = (await row.boundingBox()).height; assert.equal(await more.getAttribute('aria-expanded'), 'false'); await more.click(); await table(page).locator('.dt-rest-b[aria-expanded="true"]').waitFor(); const after = (await row.boundingBox()).height; assert.ok(after > before, `${name}: opens, ${before} to ${after}`); assert.equal(await sideways(page), 0, `${name}, opened`); await top(page); await axe(); await more.click(); assert.equal(await more.getAttribute('aria-expanded'), 'false'); } }
        for (const key of ['f', 'c', 's']) { await panel(page, key); assert.equal(await sideways(page), 0, key); await top(page); await axe(); await closePanel(page, key); }
        await report(page, 'Matchups & Projections'); await table(page).locator('[data-fk^="mx-"]').first().click(); await page.locator('.mx-detail').waitFor(); assert.equal(await sideways(page), 0); await top(page); await axe(); await page.close();
      }),
      part('every contract in the league, on a phone', async () => {
        const { page: phone, axe } = await open(320, 'light');
        // every contract: efficiency is one choice there too, for all twelve teams, with the same button for small samples
        await phone.evaluate(() => { location.hash = '#/players/contracts'; }); await phone.locator('.fo-roster h3', { hasText: 'Every contract' }).waitFor(); await pickView(phone, 'Efficiency'); const card = phone.locator('.fo-contracts tbody tr').first(), inSight = () => card.locator('td').evaluateAll((l) => l.filter((x) => x.getBoundingClientRect().height).map((x) => x.dataset.column)); await card.locator('[data-column="ef"]').waitFor(); for (const c of ['own', 'y0', 'ef', 'stw', 'ppg']) assert.ok((await inSight()).includes(c), `${c} shows on a phone: ${await inSight()}`);
        // the view says what matters: narrowing it to a position takes nothing away that the view is for, nor the team and the salary
        for (const [p, keys] of [['QB', ['qepa', 'qcpoe', 'rush', 'kneel', 'rz20']], ['RB', ['rsucc', 'ypr', 'rshare', 'tshare', 'rz20']], ['WR', ['cepa', 'catchp', 'tgt', 'tshare', 'air']]]) { await phone.locator('#fo-pos-pick').selectOption(p); await card.locator(`[data-column="${keys[0]}"]`).waitFor(); const seen = await inSight(); for (const c of [...keys, 'own', 'y0', 'stw']) assert.ok(seen.includes(c), `${p}: ${c} shows on a phone: ${seen}`); assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, p); }
        await phone.locator('#fo-pos-pick').selectOption('all'); for (const v of ['Contracts', 'Performance', 'Off-season', 'Usual']) { await pickView(phone, v); await card.waitFor(); const seen = await inSight(); assert.ok(seen.includes('own') && seen.some((c) => /^y\d$/.test(c)), `${v}: team and salary show on a phone: ${seen}`); assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, v); await phone.evaluate(() => scrollTo(0, 0)); await axe(); } await pickView(phone, 'Efficiency'); await phone.locator('[data-fk="fo-small"]').click(); assert.match(await phone.locator('.mx-warn').innerText(), /Small samples are showing/);
        await phone.close();
      }),
    ]);
    assert.deepEqual([errors, asked], [[], []]);
  } finally { await browser?.close(); await new Promise((r) => { server.close(r); server.closeAllConnections(); }); }
});
