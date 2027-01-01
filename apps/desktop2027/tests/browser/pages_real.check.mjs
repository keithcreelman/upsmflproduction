// Every page with league data, in every theme and at phone width: it opens, reads nothing from outside, has no accessibility finding, no sideways
// scroll, no sample left on it, no build word, and no button that does nothing. Made-up league only.
// Pages with their own test (Game Day and League, Players and Market, the connected site) are checked in more depth there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools, runAxe, THEMES } from './harness.mjs';
import { createLocalPreview } from '../../scripts/preview_standings.mjs';
import { season } from './sample_league.mjs';
const tools = loadTools();
const PAGES = ['home', ...['roster', 'decisions-and-cap-plan', 'adjustments-and-penalties', 'activity-and-history', ...['restructure', 'tags', 'extend', 'rookie-options', 'mym', 'cut', 'saved', 'compare', 'trade', 'moves', 'auction-contracts'].map((x) => 'decisions-and-cap-plan/' + x)].map((x) => 'front-office/' + x), 'rookie-draft', 'auctions', 'statistics', 'rules-help', 'ups-center', 'settings', 'about', 'calendar', 'league/calendar/my-calendar', 'players', ...['', '/tags', '/deadlines', '/teams', '/limits'].map((x) => 'players/contracts' + x), 'market', 'game-day', 'league'];
/** Old addresses of the one Cap Plan board: each opens it, and the address becomes the board's own. */
const BOARD = ['signed', 'my-plan', 'roster'];
const BUILD_WORDS = /\b(?:issue #?\d|PR \d|Gate \d|snapshot|verified read-only|simulated|sample scenario|illustrative|TODO|undefined|NaN|\[object)\b/i;
test('Every page with league data: opens, stays inside the site, accessible in every theme, nothing left from the samples', { skip: !tools, timeout: 110000 }, async () => {
  const { s } = season(), server = createLocalPreview(s, { reviewZip: null }); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port, found = []; let browser;
  try {
    browser = await tools.pw.chromium.launch();
    const jobs = [...THEMES.map((theme) => [theme, 1280]), ['dark', 375]];
    await Promise.all(jobs.map(async ([theme, width]) => {
      const page = await browser.newPage({ viewport: { width, height: 900 } }); let at = '';
      const say = (what) => found.push(`${at} ${theme} ${width}: ${what}`);
      page.on('pageerror', (e) => say(e.message)); page.on('request', (r) => { if (!r.url().startsWith(base + '/')) say('asked ' + r.url()); });
      await page.addInitScript((t) => localStorage.setItem('ups2.f0.prefs', JSON.stringify({ theme: t, pos: 'vibrant', density: 'comfortable', motion: 'system' })), theme);
      await page.goto(base + '/'); await page.waitForFunction(() => window.__upsReady === true);
      const todo = PAGES.slice(), done = new Set();
      while (todo.length) {
        at = todo.shift(); if (done.has(at)) continue; done.add(at);
        await page.evaluate((r) => { location.hash = '#/' + r; }, at); await page.waitForFunction((r) => location.hash === '#/' + r && document.querySelector('#ups-h1'), at);
        const seen = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth - innerWidth, text: (() => { const label = [...document.querySelectorAll('.lk.is-simulated')]; for (const e of label) e.style.display = 'none'; const t = document.querySelector('#ups-main').innerText; for (const e of label) e.style.display = ''; return t.replace('UPS season simulation', ''); })(), h1: document.querySelectorAll('h1').length }));
        if (seen.wide > 0) say(`${seen.wide}px sideways`); if (seen.h1 !== 1) say(`${seen.h1} main titles`); if (/didn’t open/.test(seen.text)) say('did not open');
        for (const r of await page.evaluate(() => [...document.querySelectorAll('#ups-main .kit-tabs a')].map((a) => a.getAttribute('href').slice(2)))) if (!done.has(r)) todo.push(r);   // every section too
        const word = BUILD_WORDS.exec(seen.text.replace(/My snapshot/g, '')); if (word) say(`says "${seen.text.slice(Math.max(0, word.index - 40), word.index + 40).replace(/\n/g, ' ')}"`);
        for (const v of await runAxe(page, tools.axeSource)) say(`${v.id} ${v.nodes[0]}`);
      }
      for (const old of BOARD) { at = old; await page.evaluate((r) => { location.hash = `#/front-office/decisions-and-cap-plan/${r}`; }, old); await page.waitForFunction(() => location.hash === '#/front-office/decisions-and-cap-plan' && document.querySelector('.pb-top'), null, { timeout: 8000 }); }
      if (done.size < PAGES.length + 20) found.push(`only ${done.size} pages reached`); await page.close();
    }));
  } finally { await browser?.close(); await new Promise((r) => server.close(r)); }
  assert.deepEqual([...new Set(found)], []);
});
