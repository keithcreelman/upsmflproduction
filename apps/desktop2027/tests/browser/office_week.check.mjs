// The roster's Overview and Matchups & Projections in a real browser, with a made-up league and stand-in answers for the NFL schedule and what each team gives up.
// A missing projection is a dash, a score and a projection are never one figure, a player who can be tagged never looks tagged, and a view keeps its filters.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools, runAxe } from './harness.mjs';
import { createLocalPreview } from '../../scripts/preview_standings.mjs';
import { season } from './sample_league.mjs';
const tools = loadTools(), ME = '0001';

test('roster views: the week, the opponent and the projection, on a computer and a phone', { skip: !tools, timeout: 120000 }, async () => {
  const { s } = season(), mine = s.rosters.rows.filter((p) => p.franchiseId === ME);
  mine.forEach((p) => { p.nflTeam = 'KC'; });
  const server = createLocalPreview(s, { reviewZip: null }); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port, errors = [], asked = []; let browser;
  try {
    browser = await tools.pw.chromium.launch();
    const open = async (width, theme) => {
      const page = await browser.newPage({ viewport: { width, height: 900 } }); page.on('pageerror', (e) => errors.push(e.message)); page.on('request', (r) => { if (!r.url().startsWith(base + '/') || r.method() !== 'GET') asked.push(r.url()); });
      await page.addInitScript(([f, t]) => { localStorage.setItem('ups2.f0.viewingAs', JSON.stringify(f)); localStorage.setItem('ups2.f0.prefs', JSON.stringify({ theme: t })); }, [ME, theme]); await page.goto(base + '/'); await page.waitForFunction(() => window.__upsReady === true);
      const at = await page.evaluate(async () => { const { setLive } = await import('/js/components/kit/act.js'), none = { state: 'unavailable', data: null }, game = (week, opponent, us, them) => ({ week, opponent, home: true, kickoff: 4e9, us, them, final: us !== null });
        const all = Array.from({ length: 17 }, (_, i) => i + 1), byTeam = { KC: all.map((w) => (w <= 13 ? game(w, 'DEN', 20, 10) : game(w, 'DEN', null, null))), DEN: all.map((w) => (w <= 13 ? game(w, 'KC', 10, 20) : game(w, 'KC', null, null))) };
        const cell = { rank: 30, of: 32, perGame: 12.3 }, teams = { DEN: Object.fromEntries(['QB', 'RB', 'WR', 'TE', 'DL', 'LB', 'DB', 'PK', 'PN'].map((p) => [p, cell])) }, answers = { nflGames: { byTeam }, allowed: { teams, prior: false, season: 2026, from: 1, to: 13 } };
        setLive({ connected: true, session: { current: () => ({ signedIn: false }), check: async () => ({ signedIn: false }), subscribe: () => () => {} }, reads: { snapshot: () => none, load: async (n) => (answers[n] ? { state: 'ready', data: answers[n], readAt: Date.now() } : none), subscribe: () => () => {} }, actions: { sending: () => false } });
        location.hash = '#/front-office/roster-and-contracts'; return true; }); assert.ok(at);
      await page.locator('.fo-contracts').getByText('vs DEN').first().waitFor(); return { page, axe: async () => assert.deepEqual(await runAxe(page, tools.axeSource), []) };
    };
    for (const theme of ['light', 'dark', 'hc']) {
      const { page, axe } = await open(1440, theme), view = (name) => page.locator('.fo-views').getByRole('button', { name, exact: true }).click(), table = page.locator('.fo-contracts');
      assert.ok(await table.locator('.dt-group').count() > 3, 'grouped by position'); assert.match(await table.innerText(), /3rd fewest/, 'the place says its own direction'); await axe();
      // every label that is filled in has something on the record behind it: none of these players has been tagged for next season
      const tags = await table.locator('.act-tag.for-tag').evaluateAll((l) => l.map((x) => [x.className, x.textContent])); assert.ok(tags.every(([c, t]) => (/at-done/.test(c) ? /^✓/.test(t) : !/Tagged/.test(t))), JSON.stringify(tags));
      if (theme !== 'light') { await view('Matchups & Projections'); await table.getByText('vs DEN').first().waitFor(); await axe(); await page.close(); continue; }
      // a filter survives a change of view
      await page.locator('#fo-pos').getByRole('button', { name: 'WR', exact: true }).click(); const n = await table.locator('tbody tr:not(.dt-group)').count(); await view('Matchups & Projections'); assert.equal(await table.locator('tbody tr:not(.dt-group)').count(), n); assert.equal(await page.locator('#fo-pos').getByRole('button', { name: 'WR', exact: true }).getAttribute('aria-pressed'), 'true');
      await page.locator('#fo-pos').getByRole('button', { name: 'All', exact: true }).click();
      const cells = await table.locator('td[data-column="pj"]').allInnerTexts(); assert.ok(cells.every((t) => !/^0(\.0)?\b/.test(t.trim())), 'no projection is ever written as a zero'); assert.match(await page.locator('.mx-line').innerText(), /projections[\s\S]*Ranks: Weeks 1–13/); await page.locator('[data-fk="mx-read"]').click(); assert.match(await page.locator('.mx-read').innerText(), /Matchup rank[\s\S]*weak guide[\s\S]*A dash is a score that isn’t here, never a zero/); await axe();
      // another week: an older one is marked final and says its figures stop before it; the way back is beside it
      const pick = page.locator('#mx-week'), open_ = await pick.inputValue(); await pick.selectOption('8'); assert.match(await page.locator('.mx-line').innerText(), /Week 8, final\. Ranks, records and form stop the week before\. This is today’s roster\./); assert.match(await table.locator('thead').innerText(), /before Week 8/); assert.match(await table.locator('thead').innerText(), /Actual/); assert.ok((await table.locator('td[data-column="mu"]').allInnerTexts()).every((x) => /No earlier games|–/.test(x)), 'no rank from later weeks stands in'); await axe(); await page.getByRole('button', { name: `Back to Week ${open_}` }).click(); assert.equal(await pick.inputValue(), open_);
      const first = table.locator('.mx-open').first(); await first.click(); const box = table.locator('.mx-detail'); await box.waitFor(); const said = await box.innerText(); assert.match(said, /DEN so far/); assert.match(said, /0–13/); assert.match(said, /Still to come/); assert.match(said, /Finished/); assert.match(said, /aren’t available in this copy/);
      assert.equal(await box.locator('.mx-weeks .is-now').count(), 1); assert.ok(await box.locator('.is-done').count() > 5); await axe(); await table.locator('.mx-open[aria-expanded="true"]').click(); assert.equal(await box.count(), 0);
      await page.locator('[data-fk="mx-check"]').click(); assert.match(await page.locator('.mx-check').innerText(), /Not very far[\s\S]*QB[\s\S]*−3\.1/); await axe();
      // an owner's own columns: moved, removed and added, kept beside the other views and after a reload, and put back with one press
      await view('Performance'); await page.locator('[data-fk="fo-columns"]').click(); const heads = () => table.locator('thead th[data-column]').evaluateAll((l) => l.map((x) => x.dataset.column)), was = await heads(); assert.deepEqual(was.slice(0, 3), ['name', 'ppg', 'pr']); await axe();
      await page.locator('[data-fk="fo-mv-ppg-1"]').click(); assert.deepEqual((await heads()).slice(0, 3), ['name', 'pr', 'ppg']); await page.locator('[data-fk="fo-col-pts"]').click(); assert.ok(!(await heads()).includes('pts')); await page.locator('[data-fk="fo-col-y0"]').click(); assert.ok((await heads()).includes('y0')); assert.match(await page.locator('.fo-about').innerText(), /You changed its columns/); await axe(); const own = await heads();
      await view('Next Season'); assert.ok(!(await heads()).includes('gms')); await axe(); await view('Contracts & Cuts'); await axe();
      // a small laptop still shows what the view is for: each year's salary, the length, what can be done, the penalty and the net effect
      const size = page.viewportSize(); await page.setViewportSize({ width: 1280, height: 800 }); await page.waitForTimeout(400); const seen = await table.locator('thead th[data-column]').evaluateAll((l) => l.filter((x) => x.getBoundingClientRect().width).map((x) => x.dataset.column)); for (const c of ['y0', 'y1', 'y2', 'len', 'win', 'cut', 'n0', 'cnet']) assert.ok(seen.includes(c), `${c} shows at 1280: ${seen}`); await page.setViewportSize(size);
      await view('Performance'); assert.deepEqual(await heads(), own, 'kept beside the other views'); await page.reload(); await page.waitForFunction(() => window.__upsReady === true); await table.locator('thead').waitFor(); await view('Performance'); assert.deepEqual(await heads(), own, 'kept after a reload'); await page.locator('[data-fk="fo-restore-top"]').click(); assert.deepEqual(await heads(), was);
      // a search, a position and an order each last from one view to the next
      await page.locator('#fo-pos').getByRole('button', { name: 'WR', exact: true }).click(); await table.locator('.sortbtn[data-k="ppg"]').click(); await page.locator('#fo-search').fill('Sample'); await view('Contracts & Cuts'); assert.equal(await page.locator('#fo-search').inputValue(), 'Sample'); assert.equal(await page.locator('#fo-pos').getByRole('button', { name: 'WR', exact: true }).getAttribute('aria-pressed'), 'true'); assert.equal(await table.locator('th[aria-sort="descending"]').getAttribute('data-column'), 'ppg'); await page.close();
    }
    const { page: phone, axe } = await open(320, 'light'); assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); await axe();
    const long = () => phone.locator('.fo-contracts').evaluate((x) => x.getBoundingClientRect().height); for (const name of ['Roster Overview', 'Contracts & Cuts', 'Performance', 'Next Season']) { await phone.locator('#fo-set').selectOption(name); await phone.locator('.fo-contracts tbody').first().waitFor(); const brief = await long(); await phone.locator('[data-fk="fo-density"]').click(); assert.ok(await long() > brief * 1.2, `${name}: the short list is shorter`); assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, name); await phone.evaluate(() => scrollTo(0, 0)); await axe(); await phone.locator('[data-fk="fo-density"]').click(); assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, name); await phone.evaluate(() => scrollTo(0, 0)); await axe(); }
    await phone.locator('#fo-set').selectOption('Matchups & Projections'); await phone.locator('.fo-contracts').getByText('vs DEN').first().waitFor(); assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); await phone.locator('.mx-open').first().click(); await phone.locator('.mx-detail').waitFor(); assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); await phone.evaluate(() => scrollTo(0, 0)); await axe();   // from the top, where the page’s fixed bars cover nothing
    assert.deepEqual([errors, asked], [[], []]);
  } finally { await browser?.close(); await new Promise((r) => server.close(r)); }
});
