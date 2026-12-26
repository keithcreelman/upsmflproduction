// Phone check: WebKit with iPhone EMULATION at 375 and 320 CSS px (Home and the shell). This is emulation, not a real iPhone and not real Safari.
// Evidence level 2 at most. It proves layout and behavior in the WebKit engine; it does not prove touch feel, the real Safari UI, or VoiceOver.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadTools, startServer, stopServer, runAxe, BASE } from './harness.mjs';

const tools = loadTools();
const skip = tools ? false : 'Playwright not found: set UPS_PLAYWRIGHT_DIR';
const EVIDENCE = process.env.UPS_EVIDENCE_DIR || path.join(os.tmpdir(), 'ups_desktop2_f0_evidence');
fs.mkdirSync(EVIDENCE, { recursive: true });
let browser;
before(async () => { if (!tools) return; await startServer(); browser = await tools.pw.webkit.launch(); });
after(async () => { if (browser) await browser.close(); await stopServer(); });

for (const width of [375, 320]) for (const theme of ['dark', 'light', 'hc']) {
  test(`WebKit emulation ${width}px, ${theme}: Home and shell fit without sideways scroll, header usable, axe clean, no errors`, { skip }, async () => {
    const base = tools.pw.devices['iPhone 13'];
    const ctx = await browser.newContext({ ...base, viewport: { width, height: 740 }, screen: { width, height: 740 } });
    const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript((t) => localStorage.setItem('ups2.f0.prefs', JSON.stringify({ theme: t })), theme);
    await page.goto(`${BASE}/#/home`); await page.waitForFunction(() => window.__upsReady); await page.waitForTimeout(500);
    const m = await page.evaluate(() => {
      const h = document.querySelector('header.ush'); const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), vis: b.width > 0 && b.height > 0 && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none' }; };
      return { doc: document.documentElement.scrollWidth, win: document.documentElement.clientWidth, hdr: h.scrollWidth, hdrW: h.clientWidth, steps: h.dataset.steps || '', bar: Math.round(h.getBoundingClientRect().height), row: parseFloat(getComputedStyle(h).getPropertyValue('--ups-header-height')), search: r('.ush-search'), alerts: r('.ush-alerts'), acct: r('.ush-acct'), menu: r('#ups-bottom [data-key="menu"]'), bottom: r('#ups-bottom'), four: [...document.querySelectorAll('#ups-bottom a')].map((a) => a.textContent.trim()), ribbon: r('.utier'), title: document.querySelector('#ups-h1').textContent };
    });
    assert.ok(m.doc <= m.win, `no sideways scroll at ${width}px (${m.doc} > ${m.win}); header steps [${m.steps}]`);
    assert.ok(m.hdr <= m.hdrW, `header fits (${m.hdr} > ${m.hdrW})`);
    assert.ok(m.bar <= m.row + 2, `one row, as approved on December 24, 2026: ${m.bar} px [${m.steps}]`);
    for (const k of ['search', 'alerts', 'acct', 'menu']) assert.ok(m[k] && m[k].vis, `${k} is visible at ${width}px`);
    assert.deepEqual(m.four, ['Home', 'Front Office', 'Game Day', 'Players']); assert.ok(m.bottom.h <= 70, `the bar stays small: ${m.bottom.h}`);
    // the Menu has every destination in the approved order, says which one is open, then the utilities; it takes the reader there
    await page.tap('[data-key="menu"]'); const list = page.getByRole('navigation', { name: 'Primary' }); await list.waitFor(); const links = list.locator('a, button');
    assert.deepEqual((await links.allInnerTexts()).map((x) => x.split('\n')[0].trim()).map((x) => x.replace(/ (Live|Open|On the clock|Deadline today).*$/, '')), ['Home', 'Front Office', 'Game Day', 'Players', 'Market', 'Rookie Draft', 'Auctions', 'Statistics', 'League', 'Calendar', 'Rules & Help', 'UPS Center']);
    assert.equal(await list.locator('[aria-current="page"]').innerText().then((x) => x.split('\n')[0].trim()), 'Home');
    for (const b of await links.evaluateAll((a) => a.map((x) => { const r = x.getBoundingClientRect(); return [r.height, r.left, r.right]; }))) assert.ok(b[0] >= 43.5 && b[1] >= 0 && b[2] <= width, JSON.stringify(b));
    assert.equal((await runAxe(page, tools.axeSource)).length, 0, 'the open Menu'); await page.screenshot({ path: path.join(EVIDENCE, `phone-webkit-${width}-${theme}-menu.png`) });
    await page.keyboard.press('Escape'); assert.equal(await page.evaluate(() => document.activeElement.dataset.key), 'menu', 'Escape goes back to the button');
    await page.tap('[data-key="menu"]'); await list.getByRole('link', { name: /^Players/ }).tap(); await page.waitForFunction(() => location.hash === '#/players'); assert.equal(await page.locator('.upop').count(), 0); await page.goto(`${BASE}/#/home`); await page.waitForTimeout(200);
    // the Alerts panel opens and fits
    await page.tap('[data-key="alerts"]'); await page.waitForSelector('.upop .upn');
    const pb = await page.evaluate(() => { const b = document.querySelector('.upop').getBoundingClientRect(); return { l: b.left, r: b.right, w: innerWidth }; });
    assert.ok(pb.l >= -1 && pb.r <= pb.w + 1, `Alerts panel inside the viewport: ${JSON.stringify(pb)}`);
    await page.keyboard.press('Escape');
    // a dialog fits and closes
    await page.tap('#ups-report-issue'); await page.waitForSelector('.udlg');
    const db = await page.evaluate(() => { const b = document.querySelector('.udlg').getBoundingClientRect(); return { l: b.left, r: b.right, w: innerWidth }; });
    assert.ok(db.l >= -1 && db.r <= db.w + 1, `dialog inside the viewport: ${JSON.stringify(db)}`);
    await page.keyboard.press('Escape'); assert.equal(await page.locator('.udlg').count(), 0);
    await page.screenshot({ path: path.join(EVIDENCE, `phone-webkit-${width}-${theme}-home.png`), fullPage: false });
    if (theme === 'dark') await page.screenshot({ path: path.join(EVIDENCE, `phone-webkit-${width}-home-full.png`), fullPage: true });
    const v = await runAxe(page, tools.axeSource);
    assert.equal(v.length, 0, v.map((x) => `${x.id}: ${x.nodes.join(' || ')}`).join('\n'));
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}
