// Expected points on the real pages, with made-up figures: the three columns go together at every width, a provisional position says so, a suspended one is out of every
// order, and a copy without the figures says nothing about them.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from './roster_page.mjs';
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
async function open(route, { width = 1440, theme = 'light', status = OK, has = true, own = null } = {}) {
  const page = await browser.newPage({ viewport: { width, height: 900 } }); page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(e.message));
  if (has) await page.route('**/js/data/expected_points_book.js', (r) => r.fulfill({ contentType: 'text/javascript', body: expectedPointsModule(madeUpBook(own ?? seasons, status)) }));
  await page.addInitScript(([f, t]) => { localStorage.setItem('ups2.f0.viewingAs', JSON.stringify(f)); localStorage.setItem('ups2.f0.prefs', JSON.stringify({ theme: t })); }, [ME, theme]);
  await page.goto(`${base}/#/${route}`); await page.waitForFunction(() => window.__upsReady === true); return page;
}
const axe = async (page) => assert.deepEqual(await runAxe(page, tools.axeSource), []), shut = async (page) => { await page.close(); assert.deepEqual(errors, []); };
const efficiency = async (page, pos = 'WR') => { await R.report(page, 'Performance'); await R.position(page, pos); };
/** The roster's one column for expected points: xFP a game, how far his points are from it, and the points it is compared with. */
const XF = '.rp-results td[data-column="xf"]', xfOf = async (page, id) => (await page.locator('.rp-results tbody tr', { hasText: index.byId.get(id).name }).locator('[data-column="xf"]').first().innerText()).replace(/\s+/g, ' ').trim(), hasXf = async (page) => (await R.columns(page)).includes('xf');
/** Every position on show, where an owner has added expected points himself: the UPS view has none then. */
const mixed = async (page) => { await efficiency(page, 'All'); assert.equal(await hasXf(page), false); await R.addColumn(page, 'xf'); };
/** Which of the three a table shows on screen. */
const showing = (page, at) => page.locator(at).first().evaluate((t, keys) => keys.filter((k) => { const n = t.querySelector(`thead [data-column="${k}"]`); return n && getComputedStyle(n).display !== 'none'; }), [...XFP_KEYS]);
const cellOf = (page, at, id, key) => page.locator(at).locator('tr', { has: page.locator('td,th').filter({ hasText: index.byId.get(id).name }) }).locator(`[data-column="${key}"]`).first().innerText();

test('Front Office: Performance shows all three together at every width, and says Provisional for a quarterback', { skip: !tools }, async () => {
  const three = /^\d+\.\d( [A-Z]{2}\d+)? [+−]\d+\.\d vs\. xFP comparable \d+\.\d$/;
  await Promise.all([['light', 1440], ['dark', 1100], ['hc', 900]].map(async ([theme, width]) => {
    const page = await open('front-office/roster', { width, theme }); await efficiency(page, 'QB'); assert.match(await xfOf(page, starter('QB').id), three, width); assert.match(await page.locator('.rp-results thead [data-column="xf"]').first().innerText(), /Provisional/);
    for (const pos of ['RB', 'WR', 'TE']) { await efficiency(page, pos); assert.match(await xfOf(page, starter(pos).id), three, `${pos} ${width}`); assert.doesNotMatch(await page.locator('.rp-results thead [data-column="xf"]').first().innerText(), /Provisional|Suspended/); } assert.match(await xfOf(page, starter('TE').id), /\+0\.5/);
    await axe(page); await shut(page);
  }));
  const phone = await open('front-office/roster', { width: 375 }); await mixed(phone); assert.match(await xfOf(phone, starter('QB').id), /17\.0.*Provisional.*\+0\.5/); assert.equal(await R.sideways(phone), 0); await shut(phone);
});
test('a suspended position: no figure, no place in any order, and words on the player page', { skip: !tools }, async () => {
  const status = { ...OK, RB: 'suspended' }, rb = starter('RB'), wr = starter('WR');
  await Promise.all([(async () => {
    const page = await open('front-office/roster', { status }); await mixed(page); assert.equal(await xfOf(page, rb.id), 'Suspended'); assert.match(await xfOf(page, wr.id), /^\d/); await page.locator('#rp-sort').selectOption('xfp'); const rows = await page.locator('.rp-results tbody tr:not(.dt-group):not(.dt-more)').evaluateAll((l) => l.map((n) => [n.querySelector('.rp-who, [data-column="name"]').innerText, n.querySelector('[data-column="xf"]').innerText.trim()])), backs = rows.filter(([who]) => /\bRB · /.test(who)); assert.ok(backs.length > 1 && backs.every(([, t]) => t === 'Suspended'), 'no back has a figure or a place'); assert.ok(rows.some(([who, t]) => /\bWR · /.test(who) && /^\d/.test(t))); await shut(page);
  })(), (async () => {
    const page = await open(`player/${rb.id}/performance`, { status }), box = page.locator('section.pp-s', { has: page.getByRole('heading', { name: 'Expected points', exact: true }) }); await box.waitFor(); const said = await box.innerText(); assert.match(said, /Suspended: RB xFP hasn’t passed its latest check/); assert.doesNotMatch(said, /\d\.\d|Comparable/); await shut(page);
  })()]);
});
test('player page: PPG and the three, each season, on a computer and a phone', { skip: !tools }, async () => {
  await Promise.all([['QB', 1280, 'light'], ['WR', 375, 'dark'], ['TE', 320, 'hc']].map(async ([pos, width, theme]) => {
    const p = starter(pos), page = await open(`player/${p.id}/performance`, { width, theme }), box = page.locator('section.pp-s', { has: page.getByRole('heading', { name: 'Expected points', exact: true }) }); await box.waitFor(); const said = (await box.innerText()).replace(/\s+/g, ' ');
    assert.equal((said.match(/Provisional/g) ?? []).length, pos === 'QB' ? 2 : 0, 'beside the figure and in the sentence, and on no season’s row'); assert.match(said, /Expected points through Week 14, 2026/);
    assert.match(said, /PPG, his official figure .*Comparable PPG, .*xFP\/G.*\+0\.5 vs\. xFP/); assert.equal(/Provisional/.test(said), pos === 'QB'); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); await axe(page); await shut(page);
  }));
});
test('on a phone nothing runs off: a quarterback’s seasons keep vs. xFP on the screen, and Market’s rates have their own line', { skip: !tools }, async () => {
  await Promise.all([...[375, 320].map(async (width) => {
    const page = await open(`player/${starter('QB').id}/performance`, { width }), box = page.locator('.pp-scroll', { has: page.locator('table.pp-xfp') }); await box.waitFor(); assert.doesNotMatch(await box.innerText(), /Provisional/);
    assert.equal(await box.evaluate((n) => n.scrollWidth - n.clientWidth), 0, `${width}`); await shut(page);
  }), (async () => {
    const page = await open('market', { width: 375 }); await page.locator('select').filter({ hasText: 'Highest recent PPG' }).first().selectOption({ label: 'Efficiency' }); const cell = page.locator('.market-ledger tbody [data-column="ef"]').first(); await cell.waitFor();
    assert.equal(await cell.evaluate((n) => { const at = n.getBoundingClientRect(); return [...n.parentElement.children].filter((c) => c !== n && c.getClientRects().length).some((c) => { const b = c.getBoundingClientRect(); return b.top < at.bottom - 1 && b.bottom > at.top + 1; }); }), false); await shut(page);
  })()]);
});
test('Players, Compare, Market and Statistics: the three come together, and Compare marks none of them highest', { skip: !tools }, async () => {
  await Promise.all([(async () => {
    const page = await open('players'); await page.getByRole('button', { name: /^Columns/ }).first().click(); await page.getByText('NFL statistics for the position').first().click(); assert.deepEqual(await showing(page, '.fo-results, #ups-main'), [...XFP_KEYS]);
    await page.getByRole('button', { name: 'LB', exact: true }).first().click(); assert.deepEqual(await showing(page, '#ups-main'), [], 'not for a linebacker'); await page.getByRole('button', { name: 'RB', exact: true }).first().click(); for (const i of [0, 1]) await page.locator('[data-pick]').nth(i).check(); await page.getByRole('button', { name: 'Open Compare' }).click();
    const table = page.getByRole('table', { name: 'Player comparison' }); await table.waitFor(); for (const name of ['Comparable PPG', 'xFP/G', 'vs. xFP']) { const row = table.getByRole('row').filter({ has: page.getByRole('rowheader', { name: new RegExp('^' + name.replace(/[/.]/g, '\\$&')) }) }).first(); assert.match(await row.innerText(), /\d\.\d/, name); assert.equal(await row.locator('.is-best').count(), 0, name); } await shut(page);
  })(), (async () => {
    const page = await open('market'); await page.locator('select').filter({ hasText: 'Highest recent PPG' }).first().selectOption({ label: 'Efficiency' }); assert.deepEqual(await showing(page, '#ups-main'), [], 'several positions: a choice in Columns');
    for (const p of ['QB', 'RB', 'TE']) await page.getByRole('button', { name: p, exact: true }).first().click(); assert.deepEqual(await showing(page, '#ups-main'), [...XFP_KEYS]); await shut(page);
  })(), (async () => {
    const page = await open('statistics/player-stats'); assert.deepEqual(await showing(page, '.st-research, #ups-main'), []); await page.locator('#stats-columns').click(); await page.locator('[data-group="xfp"] input').check(); await page.keyboard.press('Escape'); assert.deepEqual(await showing(page, '#ups-main'), [...XFP_KEYS]);
    await page.locator('.st-ledger thead').getByRole('button', { name: /^xFP/ }).click(); assert.match(await page.locator('.st-ledger tbody tr').first().locator('[data-column="xfp"]').innerText(), /#1$/); assert.match(await page.locator('#ups-main').innerText(), /ffopportunity \/ nflverse, CC BY-SA 4\.0/); await axe(page); await shut(page);
  })()]);
});
test('a copy without the figures has no column, no choice and no section for them', { skip: !tools }, async () => {
  await Promise.all([(async () => { const page = await open('front-office/roster', { has: false }); await efficiency(page); assert.equal(await hasXf(page), false); await R.panel(page, 'c'); assert.doesNotMatch(await page.locator('#rp-panel').innerText(), /xFP|Expected points/); await shut(page); })(),
    (async () => { const page = await open(`player/${starter('RB').id}/performance`, { has: false }); await page.getByRole('heading', { name: 'Statistics', exact: true }).first().waitFor(); assert.equal(await page.getByRole('heading', { name: 'Expected points', exact: true }).count(), 0); await shut(page); })(),
    (async () => { const page = await open('players', { has: false }); await production(page, 'RB'); assert.doesNotMatch(await page.locator('#ups-main').innerText(), /expected points/i); await page.getByRole('button', { name: /^Columns/ }).first().click(); await page.getByText('Choose your own').first().click(); assert.doesNotMatch(await page.locator('.pl-columns').innerText(), /expected points/i); await shut(page); })(),
    (async () => { const page = await open('statistics/player-stats', { has: false }); await page.locator('#stats-columns').click(); assert.equal(await page.locator('[data-group="xfp"]').count(), 0); await shut(page); })()]);
});

/** The figures of the three that a phone shows in a list's first full row. */
const onPhone = (page) => page.locator('tr:has([data-column="xfp"]) >> visible=true').filter({ has: page.locator('td') }).first().evaluate((tr, keys) => keys.filter((k) => { const n = tr.querySelector(`[data-column="${k}"]`); return n && getComputedStyle(n).display !== 'none'; }), [...XFP_KEYS]);
const csvOf = async (page, press) => { const [file] = await Promise.all([page.waitForEvent('download'), press()]), parts = []; for await (const c of await file.createReadStream()) parts.push(c); return Buffer.concat(parts).toString('utf8'); };
const production = async (page, pos) => { const wait = page.getByRole('button', { name: 'View options' }); if (await wait.isVisible()) await wait.click(); await page.getByRole('button', { name: /^Columns/ }).first().click(); await page.getByText('NFL statistics for the position').first().click(); await page.getByRole('button', { name: pos, exact: true }).first().click(); };

test('a season he played at another position stands on that position’s status', { skip: !tools }, async () => {
  const { pastIndex } = await import('../../src/data/statistics_model.js'), found = [1, 2, 3, 4, 5].flatMap((n) => { const was = index.season - n, before = pastIndex(statistics, was, index); return four.filter((p) => p.games && before.byId.get(p.id)?.games && XFP_POSITIONS.includes(before.byId.get(p.id).pos) && before.byId.get(p.id).pos !== p.pos).map((p) => ({ p, was, old: before.byId.get(p.id).pos })); })[0]; assert.ok(found, 'somebody changed position');
  const { p, was, old } = found, own = { [index.season]: seasons[index.season], [was]: { through: 14, players: lines([{ id: p.id, pos: old }], 14) } };
  const page = await open(`player/${p.id}/performance`, { own, status: { ...OK, [old]: 'suspended', [p.pos]: 'validated' } }), row = page.locator('table.pp-table tr', { hasText: `${was}, as a ${old}` }); await row.waitFor(); const said = await row.innerText(); assert.match(said, /Suspended/); assert.equal((said.match(/\d+\.\d/g) ?? []).length, 1, 'only his PPG'); await shut(page);
  const again = await open(`player/${p.id}/performance`, { own, status: { ...OK, [old]: 'provisional', [p.pos]: 'suspended' } }), there = again.locator('table.pp-table tr', { hasText: `${was}, as a ${old}` }); await there.waitFor(); assert.match((await there.innerText()).replace(/\s+/g, ' '), /\d+\.\d Provisional/, 'today’s position doesn’t hide it'); await shut(again);
});
test('on a phone the roster shows all three together, and in Players ordering by one brings the other two', { skip: !tools }, async () => {
  await Promise.all([(async () => {
    const page = await open('front-office/roster', { width: 375 }); await efficiency(page); assert.ok(await page.locator(XF).first().isVisible()); assert.match(await xfOf(page, starter('WR').id), /vs\. xFP.*comparable/); await shut(page);
  })(), (async () => {
    const page = await open('players', { width: 375 }); await production(page, 'QB'); assert.deepEqual(await page.locator('[data-phone="under-set"]').count(), 0); await page.getByLabel('Sort by').selectOption({ label: 'vs. xFP, Comparable less xFP/G' });
    assert.deepEqual(await onPhone(page), [...XFP_KEYS]); assert.equal(await page.locator('.dt-said').innerText(), 'QB xFP is Provisional.'); assert.doesNotMatch(await page.locator('[data-phone="under-set"][data-column="xfp"]').first().innerText(), /Provisional/); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); await axe(page); await shut(page);
  })()]);
});
test('files keep each figure’s own name and its status', { skip: !tools }, async () => {
  await Promise.all([(async () => {
    const page = await open('players'); await production(page, 'QB'); await page.getByRole('button', { name: /^Export/ }).first().click(); const text = await csvOf(page, () => page.getByText('Only the rows shown').click()); assert.match(text, /Comparable PPG"?,"?xFP\/G"?,"?xFP status"?,"?vs\. xFP/); assert.match(text, /,"?provisional"?,/); await shut(page);
  })(), (async () => {
    const page = await open('market'); await page.locator('select').filter({ hasText: 'Highest recent PPG' }).first().selectOption({ label: 'Efficiency' }); for (const p of ['RB', 'WR', 'TE']) await page.getByRole('button', { name: p, exact: true }).first().click();
    const text = await csvOf(page, () => page.getByRole('button', { name: /CSV|Export|Download/ }).first().click()); assert.match(text, /Comparable PPG"?,"?xFP\/G"?,"?xFP status"?,"?vs\. xFP/); assert.match(text, /provisional/); assert.doesNotMatch(text, /Expected points: Comparable/);
    await page.locator('.market-ledger thead').getByRole('button', { name: /^xFP/ }).click(); await page.getByRole('button', { name: 'WR', exact: true }).first().click(); assert.deepEqual(await showing(page, '#ups-main'), []); assert.equal(await page.locator('.market-ledger th[aria-sort]').count(), 1, 'the order is one that shows'); await shut(page);
  })()]);
});
test('Quick look beside the roster leaves expected points whole', { skip: !tools }, async () => {
  await Promise.all([1200, 1500, 1900].map(async (width) => {
    const page = await open('front-office/roster', { width }); await efficiency(page); await page.locator('.rp-results [data-player]').first().click(); await page.locator('.pp-dock').waitFor(); await page.waitForTimeout(300); assert.match(await xfOf(page, starter('WR').id), /vs\. xFP.*comparable/, `${width}`); assert.equal(await R.sideways(page), 0); await shut(page);
  }));
});
test('Statistics: a season without the figures is never left in their order', { skip: !tools }, async () => {
  const page = await open('statistics/player-stats'); await page.locator('#stats-columns').click(); await page.locator('[data-group="xfp"] input').check(); await page.keyboard.press('Escape'); await page.locator('.st-ledger thead').getByRole('button', { name: /^xFP/ }).click(); assert.equal(await page.locator('.st-ledger th[aria-sort]').getAttribute('data-column'), 'xfp');
  await page.locator('#stats-season').evaluate((n, y) => { n.value = y; n.dispatchEvent(new Event('change', { bubbles: true })); }, String(index.season - 3)); await page.waitForFunction(() => !document.querySelector('.st-ledger [data-column="xfp"]')); assert.equal(await page.locator('.st-ledger th[aria-sort]').getAttribute('data-column'), 'pointsRank');
  await page.locator('#stats-season').evaluate((n, y) => { n.value = y; n.dispatchEvent(new Event('change', { bubbles: true })); }, String(index.season)); await page.locator('.st-ledger [data-column="xfp"]').first().waitFor(); assert.equal(await page.locator('.st-ledger th[aria-sort]').getAttribute('data-column'), 'xfp', 'the order he chose is back'); await shut(page);
});
test('Players: too few rushes for a rate is gray, after everyone who has enough', { skip: !tools }, async () => {
  const page = await open('players'); await production(page, 'RB'); await page.locator('.players-ledger thead').getByRole('button', { name: /^Yds\/rush/ }).click();
  const cells = await page.locator('.players-ledger tbody [data-column="s:Yards per carry"]').evaluateAll((l) => l.map((n) => ({ text: n.innerText.trim(), few: Boolean(n.querySelector('.muted small')) }))); assert.ok(cells.length > 10); const at = cells.findIndex((c) => c.few); assert.ok(at === -1 || cells.slice(at).every((c) => c.few || !/^\d/.test(c.text))); assert.ok(!cells[0].few); await shut(page);
});
test('a table of quarterbacks says Provisional once, and a mixed table on each quarterback', { skip: !tools }, async () => {
  await Promise.all([1440, 375].map(async (width) => {
    const page = await open('front-office/roster', { width }), seen = () => page.locator('.rp-results').evaluate((t) => { const walk = document.createTreeWalker(t, NodeFilter.SHOW_TEXT); let n = 0; while (walk.nextNode()) { const e = walk.currentNode.parentElement; if (/Provisional/.test(walk.currentNode.data) && e.getClientRects().length && e.getBoundingClientRect().width > 2) n++; } return n; });
    await mixed(page); const mine = index.players.filter((p) => p.pos === 'QB' && p.franchiseId === ME && p.games).length; assert.equal(await seen(), mine, `${width}: each quarterback in a mixed table`);
    await R.position(page, 'QB'); if (width < 768) assert.match(await page.locator(XF).first().getAttribute('data-label'), /Provisional/, 'a phone has no headings, so it is in the name over each figure'); else assert.equal(await seen(), 1, `${width}: once`); await shut(page);
  }));
});
