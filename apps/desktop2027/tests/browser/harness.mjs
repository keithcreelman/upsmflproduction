// Browser test harness. Playwright and axe-core are NOT dependencies of the repo: point UPS_PLAYWRIGHT_DIR at a node_modules folder that has
// playwright-core and axe-core (default: the reviewer's scratch tools). The server is this app's own serve.mjs, serving dist/ on 127.0.0.1.
// Its port is a free one the computer picks each time, so two runs at once never meet on the same port.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { APP } from '../lib/files.mjs';

/** The server's address. Known once startServer() is done; read it inside a test, never while the file loads. */
export let BASE = null;
const CANDIDATES = [process.env.UPS_PLAYWRIGHT_DIR, '/private/tmp/claude-501/s/768911837464/scratchpad/c3tools/node_modules'].filter(Boolean);
export function loadTools() {
  for (const dir of CANDIDATES) {
    try {
      const req = createRequire(path.join(dir, '/'));
      const pw = req('playwright-core');
      const axePath = req.resolve('axe-core/axe.min.js');
      return { pw, axeSource: fs.readFileSync(axePath, 'utf8'), dir };
    } catch { /* try the next */ }
  }
  // Without them a browser test proves nothing, so the file fails. A skipped test counts as neither passed nor failed and reads like a clean run.
  if (process.env.UPS_BROWSER_TESTS === 'skip') return null;
  throw new Error('Browser tests need Playwright and axe-core. Set UPS_PLAYWRIGHT_DIR to a node_modules folder that has playwright-core and axe-core, or UPS_BROWSER_TESTS=skip to leave them out on purpose.');
}
export const ROUTES = ['home', 'front-office', 'game-day', 'players', 'market', 'rookie-draft', 'auctions', 'statistics', 'league', 'calendar', 'rules-help', 'ups-center', 'settings', 'settings-privacy', 'commissioner', 'reports', 'library', 'phases', 'build', 'no-such-page'];
export const THEMES = ['dark', 'light', 'hc'];
export const SCENARIOS = ['week', 'deadline', 'draft', 'quiet', 'clear', 'unavailable'];
export const WIDTHS = [1024, 1280, 1440, 1920, 2560];

let serverHandle = null;
export async function startServer() {
  const { server } = await import('../../scripts/serve.mjs');
  await new Promise((res, rej) => { server.once('error', rej); server.listen(0, '127.0.0.1', res); });
  BASE = `http://127.0.0.1:${server.address().port}`;
  serverHandle = server;
}
export const stopServer = () => new Promise((res) => (serverHandle ? serverHandle.close(() => res()) : res()));

/** Opens a page with a saved theme/scenario (through localStorage, exactly as a returning visitor would have). */
export async function openPage(browser, { theme = 'dark', route = 'home', scenario, width = 1280, height = 900, extra = {}, ctxOpts = {} } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'no-preference', ...ctxOpts });
  const page = await context.newPage();
  const requests = []; const errors = [];
  page.on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.addInitScript(({ theme, scenario, extra }) => {
    try {
      if (!localStorage.getItem('ups2.f0.prefs')) localStorage.setItem('ups2.f0.prefs', JSON.stringify({ theme, pos: 'vibrant', density: 'comfortable', motion: 'system', ...extra }));
      if (scenario) localStorage.setItem('ups2.f0.scenario', JSON.stringify(scenario));
    } catch (e) { /* ignore */ }
  }, { theme, scenario, extra });
  await page.goto(`${BASE}/#/${route}`);
  await page.waitForFunction(() => window.__upsReady === true, null, { timeout: 8000 });
  await page.waitForTimeout(500);        // the simulated alert check settles
  return { page, context, requests, errors, close: () => context.close() };
}
export async function runAxe(page, axeSource, context) {
  await page.evaluate(axeSource);
  return page.evaluate(async (ctx) => {
    const r = await window.axe.run(ctx || document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }, resultTypes: ['violations'] });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' :: ' + (n.failureSummary || '').split('\n').slice(0, 2).join(' | ').slice(0, 220)) }));
  }, context || null);
}
/** Market's list of everybody without a UPS team: a button on a wide page, one choice in a list on a phone. */
export async function everyFreeAgent(page) { const pick = page.locator('#market-view'), button = page.getByRole('button', { name: 'Every free agent' }); await pick.or(button).first().waitFor(); if (await pick.count()) await pick.selectOption('every'); else await button.click(); }
/** Signs the page's reader in as the team on screen, for what only that team's own owner is shown. No name, no password and no request: it tells the page who is here, and nothing else. */
export const signInAsShown = (page) => page.evaluate(async () => { const { franchise } = await import('/js/core/app_state.js'), team = franchise().id; (await import('/js/core/whose.js')).setWhose(() => team); });
