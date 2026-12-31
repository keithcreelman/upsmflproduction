// Expected points on the real pages, with made-up figures: the three columns go together at every width, a provisional position says so, a suspended one is out of every
// order, and a copy without the figures says nothing about them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools, runAxe } from './harness.mjs';
import { createLocalPreview } from '../../scripts/preview_standings.mjs';
import { readPinnedProjection } from '../../scripts/lib/hosted_snapshot.mjs';
import { readStatistics } from '../../scripts/lib/statistics_snapshot.mjs';
import { expectedPointsModule } from '../../scripts/lib/expected_points_snapshot.mjs';
import { playerIndex } from '../../src/data/player_index.js';
import { XFP_KEYS, XFP_POSITIONS } from '../../src/data/expected_points.js';
import { APP } from '../lib/files.mjs';
import { OK, lines, madeUpBook } from '../fixtures/expected_points_made_up.mjs';
const tools = loadTools(), S = readPinnedProjection(APP), index = playerIndex(S), four = index.players.filter((p) => XFP_POSITIONS.includes(p.pos)), statistics = readStatistics(APP), ME = '0008';
const starter = (pos) => index.players.filter((p) => p.pos === pos && p.franchiseId === ME && p.games >= index.ppgMinimum).sort((a, b) => b.ppg - a.ppg)[0];
const seasons = { [index.season]: { through: 14, players: lines(four, 14) }, [index.season - 1]: { through: 14, players: lines(four, 14) } };
let browser, server, base; const errors = [];
test.before(async () => { if (!tools) return; browser = await tools.pw.chromium.launch(); server = createLocalPreview(S, { commit: 'f'.repeat(40), statistics }); await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port; });
test.after(async () => { await browser?.close(); server?.close(); });
async function open(route, { width = 1440, theme = 'light', status = OK, has = true } = {}) {
  const page = await browser.newPage({ viewport: { width, height: 900 } }); page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(e.message));
  if (has) await page.route('**/js/data/expected_points_book.js', (r) => r.fulfill({ contentType: 'text/javascript', body: expectedPointsModule(madeUpBook(seasons, status)) }));
  await page.addInitScript(([f, t]) => { localStorage.setItem('ups2.f0.viewingAs', JSON.stringify(f)); localStorage.setItem('ups2.f0.prefs', JSON.stringify({ theme: t })); }, [ME, theme]);
  await page.goto(`${base}/#/${route}`); await page.waitForFunction(() => window.__upsReady === true); return page;
}
const axe = async (page) => assert.deepEqual(await runAxe(page, tools.axeSource), []), shut = async (page) => { await page.close(); assert.deepEqual(errors, []); };
const efficiency = async (page) => { await page.locator('#fo-view').click(); await page.locator('.fo-view .pl-menu-list').getByRole('button', { name: 'Performance', exact: true }).click(); await page.locator('#fo-how').selectOption({ label: 'Opportunity & efficiency' }); };
/** Which of the three a table shows on screen. */
const showing = (page, at) => page.locator(at).first().evaluate((t, keys) => keys.filter((k) => { const n = t.querySelector(`thead [data-column="${k}"]`); return n && getComputedStyle(n).display !== 'none'; }), [...XFP_KEYS]);
const cellOf = (page, at, id, key) => page.locator(at).locator('tr', { has: page.locator('td,th').filter({ hasText: index.byId.get(id).name }) }).locator(`[data-column="${key}"]`).first().innerText();

test('Front Office: Performance shows all three at every width, and says Provisional for a quarterback', { skip: !tools }, async () => {
  await Promise.all([['light', 1440], ['dark', 1100], ['hc', 900]].map(async ([theme, width]) => {
    const page = await open('front-office/roster', { width, theme }); await efficiency(page); assert.deepEqual(await showing(page, '.fo-contracts'), [...XFP_KEYS], width);
    const qb = starter('QB'), rb = starter('RB'); assert.match(await cellOf(page, '.fo-contracts', qb.id, 'xfp'), /^\d+\.\d\s+Provisional$/); assert.match(await cellOf(page, '.fo-contracts', rb.id, 'xfp'), /^\d+\.\d$/); assert.match(await cellOf(page, '.fo-contracts', rb.id, 'xpm'), /^\+0\.5$/);
    await axe(page); await shut(page);
  }));
  const phone = await open('front-office/roster', { width: 375 }); await efficiency(phone); assert.match(await phone.locator('.fo-contracts').innerText(), /17\.0\s*Provisional\s+\+0\.5/); assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); await shut(phone);
});
test('a suspended position: no figure, no place in any order, and words on the player page', { skip: !tools }, async () => {
  const status = { ...OK, RB: 'suspended' }, rb = starter('RB'), wr = starter('WR');
  await Promise.all([(async () => {
    const page = await open('front-office/roster', { status }); await efficiency(page); for (const k of XFP_KEYS) assert.equal((await cellOf(page, '.fo-contracts', rb.id, k)).trim(), 'Suspended'); assert.match(await cellOf(page, '.fo-contracts', wr.id, 'xfp'), /^\d/); await shut(page);
  })(), (async () => {
    const page = await open(`player/${rb.id}/performance`, { status }), box = page.locator('section.pp-s', { has: page.getByRole('heading', { name: 'Expected points', exact: true }) }); await box.waitFor(); const said = await box.innerText(); assert.match(said, /Suspended: RB xFP hasn’t passed its latest check/); assert.doesNotMatch(said, /\d\.\d|Comparable/); await shut(page);
  })()]);
});
test('player page: PPG and the three, each season, on a computer and a phone', { skip: !tools }, async () => {
  await Promise.all([['QB', 1280, 'light'], ['WR', 375, 'dark'], ['TE', 320, 'hc']].map(async ([pos, width, theme]) => {
    const p = starter(pos), page = await open(`player/${p.id}/performance`, { width, theme }), box = page.locator('section.pp-s', { has: page.getByRole('heading', { name: 'Expected points', exact: true }) }); await box.waitFor(); const said = (await box.innerText()).replace(/\s+/g, ' ');
    assert.match(said, /PPG, his official figure .*Comparable PPG, .*xFP.*\+0\.5 \+\/-/); assert.equal(/Provisional/.test(said), pos === 'QB'); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); await axe(page); await shut(page);
  }));
});
test('Players, Compare, Market and Statistics: the three come together, and Compare marks none of them highest', { skip: !tools }, async () => {
  await Promise.all([(async () => {
    const page = await open('players'); await page.getByRole('button', { name: /^Columns/ }).first().click(); await page.getByText('NFL statistics for the position').first().click(); assert.deepEqual(await showing(page, '.fo-results, #ups-main'), [...XFP_KEYS]);
    await page.getByRole('button', { name: 'LB', exact: true }).first().click(); assert.deepEqual(await showing(page, '#ups-main'), [], 'not for a linebacker'); await page.getByRole('button', { name: 'RB', exact: true }).first().click(); for (const i of [0, 1]) await page.locator('[data-pick]').nth(i).check(); await page.getByRole('button', { name: 'Open Compare' }).click();
    const table = page.getByRole('table', { name: 'Player comparison' }); await table.waitFor(); for (const name of ['Comparable PPG', 'xFP', '+/-']) { const row = table.getByRole('row').filter({ has: page.getByRole('rowheader', { name: new RegExp('^' + name.replace(/[+/]/g, '\\$&')) }) }).first(); assert.match(await row.innerText(), /\d\.\d/, name); assert.equal(await row.locator('.is-best').count(), 0, name); } await shut(page);
  })(), (async () => {
    const page = await open('market'); await page.locator('select').filter({ hasText: 'Highest recent PPG' }).first().selectOption({ label: 'Efficiency' }); assert.deepEqual(await showing(page, '#ups-main'), [], 'several positions: a choice in Columns');
    for (const p of ['QB', 'RB', 'TE']) await page.getByRole('button', { name: p, exact: true }).first().click(); assert.deepEqual(await showing(page, '#ups-main'), [...XFP_KEYS]); await shut(page);
  })(), (async () => {
    const page = await open('statistics/player-stats'); assert.deepEqual(await showing(page, '.st-research, #ups-main'), []); await page.locator('#stats-columns').click(); await page.locator('[data-group="xfp"] input').check(); await page.keyboard.press('Escape'); assert.deepEqual(await showing(page, '#ups-main'), [...XFP_KEYS]);
    await page.locator('.st-ledger thead').getByRole('button', { name: /^xFP/ }).click(); assert.match(await page.locator('.st-ledger tbody tr').first().locator('[data-column="xfp"]').innerText(), /#1$/); assert.match(await page.locator('#ups-main').innerText(), /ffopportunity \/ nflverse, CC BY-SA 4\.0/); await axe(page); await shut(page);
  })()]);
});
test('a copy without the figures has no column, no choice and no section for them', { skip: !tools }, async () => {
  await Promise.all([(async () => { const page = await open('front-office/roster', { has: false }); await efficiency(page); assert.deepEqual(await showing(page, '.fo-contracts'), []); await page.locator('[data-fk="fo-columns"]').click(); assert.doesNotMatch(await page.locator('#fo-editor').innerText(), /xFP|Expected points/); await shut(page); })(),
    (async () => { const page = await open(`player/${starter('RB').id}/performance`, { has: false }); await page.getByRole('heading', { name: 'Statistics', exact: true }).first().waitFor(); assert.equal(await page.getByRole('heading', { name: 'Expected points', exact: true }).count(), 0); await shut(page); })(),
    (async () => { const page = await open('statistics/player-stats', { has: false }); await page.locator('#stats-columns').click(); assert.equal(await page.locator('[data-group="xfp"]').count(), 0); await shut(page); })()]);
});
