// The roster's Overview and Matchups & Projections in a real browser, with a made-up league and stand-in answers for the NFL schedule and what each team gives up.
// A missing projection is a dash, a score and a projection are never one figure, a player who can be tagged never looks tagged, and a view keeps its filters.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools, runAxe } from './harness.mjs';
import { createLocalPreview } from '../../scripts/preview_standings.mjs';
import { season } from './sample_league.mjs';
const tools = loadTools(), ME = '0001';

test('roster views: the week, the opponent and the projection, on a computer and a phone', { skip: !tools, timeout: 90000 }, async () => {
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
      const cells = await table.locator('td[data-column="pj"]').allInnerTexts(); assert.ok(cells.every((t) => !/^0(\.0)?\b/.test(t.trim())), 'no projection is ever written as a zero'); assert.match(await page.locator('.mx-source').innerText(), /Projection[\s\S]*Matchup rank[\s\S]*Weeks 1–13[\s\S]*weak guide/);
      const first = table.locator('.mx-open').first(); await first.click(); const box = table.locator('.mx-detail'); await box.waitFor(); const said = await box.innerText(); assert.match(said, /DEN so far/); assert.match(said, /0–13/); assert.match(said, /Still to come/); assert.match(said, /Finished/); assert.match(said, /aren’t available in this copy/);
      assert.equal(await box.locator('.mx-weeks .is-now').count(), 1); assert.ok(await box.locator('.is-done').count() > 5); await axe(); await table.locator('.mx-open[aria-expanded="true"]').click(); assert.equal(await box.count(), 0);
      await page.locator('[data-fk="mx-check"]').click(); assert.match(await page.locator('.mx-check').innerText(), /Not very far[\s\S]*QB[\s\S]*−3\.1/); await axe(); await page.close();
    }
    const { page: phone, axe } = await open(320, 'light'); assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); await axe();
    await phone.locator('#fo-set').selectOption('Matchups & Projections'); await phone.locator('.fo-contracts').getByText('vs DEN').first().waitFor(); assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); await phone.locator('.mx-open').first().click(); await phone.locator('.mx-detail').waitFor(); assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); await phone.evaluate(() => scrollTo(0, 0)); await axe();   // from the top, where the page’s fixed bars cover nothing
    assert.deepEqual([errors, asked], [[], []]);
  } finally { await browser?.close(); await new Promise((r) => server.close(r)); }
});
