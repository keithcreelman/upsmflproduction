// Two things Independent Testing found on December 31, 2026, checked for every team: a long name on the smallest phone never runs under the figure beside it,
// and Game Day never calls a finished week final while its scores can still change. The league's own saved data; nothing is sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools } from './harness.mjs';
import { APP } from '../lib/files.mjs';
import { createLocalPreview } from '../../scripts/preview_standings.mjs';
import { readPinnedProjection } from '../../scripts/lib/hosted_snapshot.mjs';
import { isUnofficial } from '../../src/components/league/result_label.js';
import { lastFinalWeek } from '../../src/components/league/season_model.js';
const tools = loadTools(), IDS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(4, '0'));
/** Names whose text reaches past their own cell, or into the figure on the same line. */
const clipped = () => [...document.querySelectorAll('.rp-results [data-phone="name"] .fo-player')].filter((b) => b.offsetParent).flatMap((b) => {
  const r = document.createRange(); r.selectNodeContents(b); const text = [...r.getClientRects()], cell = b.closest('[data-phone="name"]').getBoundingClientRect(), fig = b.closest('tr').querySelector('[data-phone="figure"]')?.getBoundingClientRect();
  return text.some((t) => t.right > cell.right + 1 || t.right > innerWidth || (fig && t.right > fig.left + 1 && t.top < fig.bottom && t.bottom > fig.top)) ? [b.textContent] : [];
});
for (const engine of ['chromium', 'webkit']) test(`${engine}: every name on every team's reports fits at 320 and 375 px, and a week that can change is never final`, { skip: !tools, timeout: 180000 }, async () => {
  const snapshot = readPinnedProjection(APP), server = createLocalPreview(snapshot, { reviewZip: null }); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`, errors = []; let browser;
  try {
    browser = await tools.pw[engine].launch(); const page = await browser.newPage({ viewport: { width: 320, height: 700 } }); page.setDefaultTimeout(15000); page.on('pageerror', (e) => errors.push(e.message));
    const as = async (id, at) => { await page.goto(`${base}/`); await page.evaluate((x) => localStorage.setItem('ups2.f0.viewingAs', JSON.stringify(x)), id); await page.goto(`${base}/?${id}#/${at}`); await page.waitForFunction(() => window.__upsReady); };
    const bad = [], week = lastFinalWeek(snapshot), open = isUnofficial(snapshot, week); let names = 0;
    for (const id of IDS) {
      await as(id, 'front-office/roster'); await page.locator('.rp-results .fo-player').first().waitFor();
      for (const width of [320, 375]) { await page.setViewportSize({ width, height: 700 }); await page.waitForTimeout(80); names += await page.locator('.rp-results [data-phone="name"] .fo-player').count(); for (const n of await page.evaluate(clipped)) bad.push([id, width, n]); }
      await page.evaluate(() => { location.hash = '#/game-day/my-matchup'; }); await page.locator('#gd-week').waitFor(); await page.locator('#gd-week').selectOption(String(week)); await page.locator('#gd-h-lineup').waitFor();
      const said = await page.locator('main').innerText(), band = await page.locator('#gd-band').innerText(); if (open) { assert.doesNotMatch(said, /\bFinal\b/, id); assert.match(band, /Unofficial/, id); } else assert.match(band, /Final/, id);
    }
    assert.ok(names > 500, `${names} names looked at`); assert.deepEqual([bad, errors], [[], []]);
  } finally { await browser?.close(); await new Promise((r) => { server.closeAllConnections(); server.close(r); }); }
});
