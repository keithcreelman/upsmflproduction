// Behavior regression (Chromium): keyboard walks, focus return, announcements, widths, no network, preferences and retained work,
// Home order and Alerts, identity fallback, the data-tier ribbon on every screen, and "Report an issue".
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadTools, startServer, stopServer, openPage, ROUTES, WIDTHS, BASE } from './harness.mjs';

const tools = loadTools();
const skip = tools ? false : 'Playwright not found: set UPS_PLAYWRIGHT_DIR';
const EVIDENCE = process.env.UPS_EVIDENCE_DIR || path.join(os.tmpdir(), 'ups_desktop2_f0_evidence');
fs.mkdirSync(EVIDENCE, { recursive: true });
let browser;
before(async () => { if (!tools) return; await startServer(); browser = await tools.pw.chromium.launch(); });
after(async () => { if (browser) await browser.close(); await stopServer(); });
const active = (page) => page.evaluate(() => { const e = document.activeElement; return e ? { tag: e.tagName, cls: e.className, key: e.dataset && (e.dataset.key || e.dataset.fk), id: e.id, text: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 40) } : null; });
const announcements = (page) => page.evaluate(() => window.__upsAnnouncements.map((a) => a.key + '|' + a.text));

test('every route shows the data-tier ribbon first, naming Simulated; a screen without a tier cannot render', { skip }, async () => {
  for (const route of ROUTES) {
    const p = await openPage(browser, { route });
    try {
      const r = await p.page.evaluate(() => { const rb = document.querySelector('.utier'); return rb ? { text: rb.textContent, first: document.querySelector('#ups-app').firstElementChild.contains(rb) || rb === document.querySelector('#ups-ribbon').firstElementChild, tier: rb.dataset.tier } : null; });
      assert.ok(r, `#/${route} has a ribbon`); assert.equal(r.tier, 'simulated'); assert.match(r.text, /Simulated data/); assert.ok(r.first);
    } finally { await p.close(); }
  }
  const p = await openPage(browser, {});
  try {
    const res = await p.page.evaluate(async () => {
      const t = await import('./js/core/tier.js'); const out = {};
      for (const [k, def] of Object.entries({ none: { id: 'x', render() {} }, verified: { id: 'x', tier: 'verified', render() {} }, bogus: { id: 'x', tier: 'prod', render() {} } })) { try { t.defineScreen(def); out[k] = 'defined'; } catch (e) { out[k] = 'refused'; } }
      return out;
    });
    assert.deepEqual(res, { none: 'refused', verified: 'refused', bogus: 'refused' });
  } finally { await p.close(); }
});

test('keyboard: skip link first and it keeps the route; Tab walks the header in order into the page; no trap', { skip }, async () => {
  const p = await openPage(browser, { route: 'settings' });
  try {
    const seq = [];
    for (let i = 0; i < 20; i++) { await p.page.keyboard.press('Tab'); seq.push(await active(p.page)); }
    assert.match(seq[0].text, /Skip to main content/);
    const keys = seq.map((s) => s.key).filter(Boolean);
    assert.ok(keys.indexOf('mark') < keys.indexOf('d:Home') && keys.indexOf('d:Home') < keys.indexOf('d:Front Office'), 'brand, then destinations in order');
    assert.ok(keys.indexOf('search') > keys.indexOf('d:League') && keys.indexOf('alerts') > keys.indexOf('search') && keys.indexOf('acct') > keys.indexOf('alerts'), 'Search, Alerts, account after the destinations');
    await p.page.reload(); await p.page.waitForFunction(() => window.__upsReady);
    // skip link: activates, moves focus to main, does NOT change the route
    await p.page.keyboard.press('Tab');
    assert.match((await active(p.page)).text, /Skip to main content/);
    await p.page.keyboard.press('Enter');
    assert.equal((await active(p.page)).id, 'ups-main');
    assert.match(await p.page.evaluate(() => location.hash), /#\/settings/);
    // no keyboard trap: walking forward leaves the document within a bounded number of presses
    const seen = new Set(); let left = false;
    for (let i = 0; i < 120 && !left; i++) { await p.page.keyboard.press('Tab'); const a = await active(p.page); if (a.tag === 'BODY') left = true; seen.add(a.key || a.id || a.text); }
    assert.ok(left || seen.size > 20, 'focus can always move on');
  } finally { await p.close(); }
});

test('keyboard: Alerts panel opens with Enter, focus moves in, Escape closes and returns focus to Alerts', { skip }, async () => {
  const p = await openPage(browser, {});
  try {
    await p.page.focus('[data-key="alerts"]'); await p.page.keyboard.press('Enter');
    await p.page.waitForSelector('.upop .upn');
    assert.ok(await p.page.evaluate(() => !!document.activeElement.closest('.upop')), 'focus moved into the panel');
    assert.equal(await p.page.getAttribute('[data-key="alerts"]', 'aria-expanded'), 'true');
    await p.page.keyboard.press('Escape');
    assert.equal(await p.page.locator('.upop').count(), 0);
    assert.equal((await active(p.page)).key, 'alerts', 'focus returned to the Alerts button');
    // tabbing out of an open panel closes it, so a focused control is never hidden under it
    await p.page.keyboard.press('Enter'); await p.page.waitForSelector('.upop .upn');
    for (let i = 0; i < 30 && (await p.page.locator('.upop').count()); i++) await p.page.keyboard.press('Tab');
    assert.equal(await p.page.locator('.upop').count(), 0, 'panel closed when focus left it');
    // dismissing an update keeps the panel open and focus inside the page (never lost to the body)
    await p.page.click('[data-key="alerts"]'); await p.page.waitForSelector('.upop .upn');
    const before = await p.page.locator('.upop .upn-it').count();
    await p.page.locator('.upop button:has-text("Dismiss")').first().click();
    assert.equal(await p.page.locator('.upop .upn-it').count(), before - 1);
    assert.equal(await p.page.evaluate(() => document.querySelector('.ush-cnt').textContent.trim()), '2', 'dismissing an update never changes the required count');
  } finally { await p.close(); }
});

test('dialog: opens from the keyboard, traps Tab, Escape closes, focus returns to the opener, page behind is inert', { skip }, async () => {
  const p = await openPage(browser, {});
  try {
    await p.page.focus('#ups-report-issue'); await p.page.keyboard.press('Enter');
    await p.page.waitForSelector('.udlg');
    assert.ok(await p.page.evaluate(() => !!document.activeElement.closest('.udlg')));
    assert.equal(await p.page.getAttribute('#ups-app', 'inert'), '');
    for (let i = 0; i < 25; i++) { await p.page.keyboard.press('Tab'); assert.ok(await p.page.evaluate(() => !!document.activeElement.closest('.udlg')), `tab ${i} stays in the dialog`); }
    for (let i = 0; i < 25; i++) { await p.page.keyboard.press('Shift+Tab'); assert.ok(await p.page.evaluate(() => !!document.activeElement.closest('.udlg'))); }
    await p.page.keyboard.press('Escape');
    assert.equal(await p.page.locator('.udlg').count(), 0);
    assert.equal((await active(p.page)).id, 'ups-report-issue', 'focus returned to the button that opened it');
    assert.equal(await p.page.getAttribute('#ups-app', 'inert'), null);
  } finally { await p.close(); }
});

test('table sort and segmented controls work by keyboard and keep focus', { skip }, async () => {
  const p = await openPage(browser, { route: 'library', theme: 'match' });
  try {
    await p.page.focus('.sortbtn[data-k="sal"]'); await p.page.keyboard.press('Enter');
    assert.equal(await p.page.getAttribute('th:has(.sortbtn[data-k="sal"])', 'aria-sort'), 'descending');
    assert.equal((await active(p.page)).cls, 'sortbtn');
    const first = await p.page.locator('.dt tbody tr').first().innerText(); assert.match(first, /\$12,000/, 'highest salary first');
    const last = await p.page.locator('.dt tbody tr').last().innerText(); assert.match(last, /Not available/, 'an unknown salary sorts last and reads Not available, never $0');
    assert.ok(!/\$0\b/.test(await p.page.locator('.dt').innerText()), 'no $0 for an unknown value');
    assert.equal(await p.page.getAttribute('.dt-scroll', 'tabindex'), '0'); assert.equal(await p.page.getAttribute('.dt-scroll', 'role'), 'region');
    await p.page.goto(`${BASE}/#/settings`); await p.page.waitForSelector('.useg');
    await p.page.focus('.useg[data-name="theme"] [aria-checked="true"]'); await p.page.keyboard.press('ArrowRight');
    assert.equal(await p.page.evaluate(() => document.documentElement.classList.contains('ups-theme-dark')), true, 'ArrowRight selected Dark');
    assert.equal((await active(p.page)).text, 'Dark');
  } finally { await p.close(); }
});

test('announcements: one polite live region; an outcome is announced once; a toast adds no second announcement and is kept under Notices', { skip }, async () => {
  const p = await openPage(browser, { route: 'library' });
  try {
    assert.equal(await p.page.locator('[aria-live]').count(), 1, 'exactly one live region');
    assert.equal(await p.page.locator('#ups-live[role="status"][aria-live="polite"]').count(), 1);
    const before = (await announcements(p.page)).length;
    await p.page.click('text=Show a toast'); await p.page.waitForSelector('.utoast');
    const a = (await announcements(p.page)).slice(before);
    assert.equal(a.length, 1, 'one announcement for one toast: ' + a.join(';'));
    assert.equal(await p.page.locator('.utoast[role], .utoast [aria-live], .utoast [role="alert"], .utoast [role="status"]').count(), 0, 'the toast itself is not a live region');
    assert.match(await p.page.innerText('#ups-messages'), /Notices on this page \(1\)/);
    await p.page.click('#ups-messages'); await p.page.waitForSelector('.udlg');
    assert.match(await p.page.innerText('.udlg'), /Example toast/);
    await p.page.keyboard.press('Escape');
    // Report an issue: one announcement, one toast, one queue entry
    await p.page.click('#ups-report-issue'); await p.page.waitForSelector('#rep-note');
    await p.page.fill('#rep-note', 'Test note for the report');
    const b2 = (await announcements(p.page)).length;
    await p.page.click('.udlg-f .ubtn.pri'); await p.page.waitForSelector('.utoast >> text=/Report (saved|copied|shared)/', { timeout: 5000 });
    const a2 = (await announcements(p.page)).slice(b2).filter((x) => x.startsWith('report-outcome'));
    assert.equal(a2.length, 1, 'the report outcome is announced once: ' + a2.join(';'));
    assert.equal(await p.page.locator('.udlg').count(), 0, 'dialog closed after the report');
    assert.equal((await active(p.page)).id, 'ups-report-issue', 'focus returned to Report an issue');
    // pointer over a toast pauses its timer; focus inside it pauses it; Close returns focus
    await p.page.click('text=Show a toast'); await p.page.waitForSelector('.utoast >> text=Example toast');
    const t = p.page.locator('.utoast', { hasText: 'Example toast' }).last();
    await t.hover(); await p.page.waitForTimeout(8200);
    assert.ok(await t.count(), 'hovering keeps the toast past its normal time');
    await p.page.mouse.move(5, 5); await p.page.waitForTimeout(8200);
    assert.equal(await p.page.locator('.utoast', { hasText: 'Example toast' }).count(), 0, 'it leaves after the pointer does');
    await p.page.click('text=Show a toast'); await p.page.locator('.utoast', { hasText: 'Example toast' }).last().locator('button').focus(); await p.page.keyboard.press('Enter');
    assert.equal((await active(p.page)).text, 'Show a toast', 'Close returned focus to the opener');
  } finally { await p.close(); }
});

test('Report an issue: on every page; captures route, area, build, theme, viewport, tier, viewing-as; prefill from the last five actions; share/copy; queue exports; no network', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true });
  const page = await ctx.newPage(); const reqs = [];
  page.on('request', (r) => reqs.push(r.url()));
  await page.addInitScript(() => { if (!localStorage.getItem('ups2.f0.prefs')) localStorage.setItem('ups2.f0.prefs', JSON.stringify({ theme: 'light' })); delete navigator.share; });
  await page.goto(`${BASE}/#/home`); await page.waitForFunction(() => window.__upsReady);
  for (const r of ROUTES) { await page.goto(`${BASE}/#/${r}`); assert.equal(await page.locator('#ups-report-issue').count(), 1, `#/${r} has Report an issue`); }
  await page.goto(`${BASE}/#/home`); await page.waitForTimeout(400);
  await page.click('[data-key="alerts"]'); await page.keyboard.press('Escape'); await page.click('.ush-nav a:has-text("Players")'); await page.waitForTimeout(100);
  await page.click('#ups-report-issue'); await page.waitForSelector('#rep-note');
  const doing = await page.inputValue('#rep-doing');
  assert.ok(doing.split('\n').length <= 5 && /pressed: Alerts|opened: Players|screen: Players/.test(doing), 'prefilled from the last five actions: ' + doing);
  assert.equal(await page.locator('.udlg dl.ukv dd').allInnerTexts().then((x) => x.length >= 6), true);
  const body = await page.innerText('.udlg dl');
  for (const need of ['Players', 'f0-', 'Simulated', 'Looks', 'Light', '1280 x 900']) assert.ok(body.includes(need) || body.toLowerCase().includes(need.toLowerCase()), `context lists ${need}: ${body}`);
  await page.fill('#rep-note', 'The Players screen is not built yet');
  await page.setInputFiles('#rep-file', { name: 'shot.png', mimeType: 'image/png', buffer: Buffer.from('x') });
  await page.click('.udlg-f .ubtn.pri'); await page.waitForSelector('.utoast');
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  for (const need of ['issue report', 'Players', 'The Players screen is not built yet', 'shot.png', 'Build: f0-', 'Data tier: Simulated', 'Viewing as: L.A. Looks (simulated, 0001)', 'Theme: light', 'Viewport: 1280 x 900']) assert.ok(clip.includes(need), `clipboard report has ${need}\n${clip}`);
  await page.goto(`${BASE}/#/reports`); await page.waitForSelector('.ulist li');
  assert.match(await page.innerText('main'), /1 report saved/);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('text=Export as a file')]);
  assert.equal(dl.suggestedFilename(), 'ups-desktop2-reports.json');
  const j = JSON.parse(fs.readFileSync(await dl.path(), 'utf8')); assert.equal(j.reports.length, 1); assert.equal(j.reports[0].tier, 'Simulated');
  // a half-written draft is retained across a reload and a closed dialog
  await page.click('#ups-report-issue'); await page.waitForSelector('#rep-note'); await page.fill('#rep-note', 'half written note'); await page.keyboard.press('Escape');
  await page.reload(); await page.waitForFunction(() => window.__upsReady); await page.click('#ups-report-issue'); await page.waitForSelector('#rep-note');
  assert.equal(await page.inputValue('#rep-note'), 'half written note', 'the draft survived a reload');
  assert.ok(reqs.every((u) => u.startsWith(BASE + '/')), 'every request stayed on this origin');
  await ctx.close();
});

test('no network: every request is a same-origin static GET; outside and non-GET attempts are refused and recorded; no CSP violation', { skip }, async () => {
  const p = await openPage(browser, { route: 'home' });
  const violations = [];
  p.page.on('console', (m) => { if (/Content Security Policy|violates/i.test(m.text())) violations.push(m.text()); });
  try {
    for (const r of ROUTES.slice(0, 6)) { await p.page.goto(`${BASE}/#/${r}`); await p.page.waitForTimeout(150); }
    await p.page.click('[data-key="alerts"]'); await p.page.keyboard.press('Escape');
    const attempts = await p.page.evaluate(async () => {
      const out = {};
      const tryit = async (k, f) => { try { await f(); out[k] = 'allowed'; } catch (e) { out[k] = 'refused'; } };
      await tryit('fetch-outside', () => fetch('https://example.com/x.json'));
      await tryit('fetch-post', () => fetch('/build.json', { method: 'POST', body: 'x' }));
      await tryit('fetch-api', () => fetch('/api/anything'));
      await tryit('xhr', () => new XMLHttpRequest());
      await tryit('websocket', () => new WebSocket('wss://example.com'));
      await tryit('eventsource', () => new EventSource('https://example.com/e'));
      out.beacon = navigator.sendBeacon('https://example.com/b', 'x');
      out.refused = window.__upsNetRefused.length;
      return out;
    });
    assert.deepEqual({ ...attempts, refused: undefined }, { 'fetch-outside': 'refused', 'fetch-post': 'refused', 'fetch-api': 'refused', xhr: 'refused', websocket: 'refused', eventsource: 'refused', beacon: false, refused: undefined });
    assert.ok(attempts.refused >= 7);
    assert.ok(p.requests.length > 10);
    for (const r of p.requests) { const u = new URL(r.url); assert.equal(u.origin, BASE, `request to ${r.url}`); assert.equal(r.method, 'GET'); assert.ok(/\.(html|js|css|json|woff2|txt)$|\/$/.test(u.pathname) || (!!process.env.UPS_IDENTITY_REVIEW_ZIP && /^\/identity\/00(?:0[1-9]|1[0-2])-[a-f0-9]{16}\.(?:png|svg)$/.test(u.pathname)), `static: ${r.url}`); }
    assert.deepEqual(violations, [], 'no CSP violations in normal use');
    assert.deepEqual(p.errors, []);
  } finally { await p.close(); }
});

test('widths 1024/1280/1440/1920/2560: no horizontal scroll at 1280 and up; header never overflows; evidence screenshots saved', { skip }, async () => {
  const rows = [];
  for (const w of WIDTHS) for (const route of ['home', 'library', 'settings']) {
    const p = await openPage(browser, { width: w, height: 900, route, theme: 'dark' });
    try {
      const m = await p.page.evaluate(() => { const h = document.querySelector('header.ush'); return { doc: document.documentElement.scrollWidth, win: document.documentElement.clientWidth, hdr: h.scrollWidth, hdrW: h.clientWidth, steps: h.dataset.steps || '', mainOverflow: document.querySelector('#ups-main').scrollWidth > document.querySelector('#ups-main').clientWidth }; });
      rows.push(`${w}px #/${route}: doc ${m.doc}/${m.win}, header ${m.hdr}/${m.hdrW}, steps [${m.steps}]`);
      if (w >= 1280) assert.ok(m.doc <= m.win, `no horizontal scroll at ${w}px on #/${route} (${m.doc} > ${m.win})`);
      assert.ok(m.hdr <= m.hdrW, `header does not overflow at ${w}px (${m.hdr} > ${m.hdrW})`);
      if (route === 'home') await p.page.screenshot({ path: path.join(EVIDENCE, `home-${w}.png`) });
      if (w === 2560) assert.equal(m.steps, '', 'nothing folds at 2560');
    } finally { await p.close(); }
  }
  fs.writeFileSync(path.join(EVIDENCE, 'widths.txt'), rows.join('\n') + '\n');
});

test('preferences persist: theme (all three plus match), Vibrant/Plain, density, motion; Home pin and collapse; viewing-as; dismissed updates', { skip }, async () => {
  const p = await openPage(browser, { route: 'settings', theme: 'dark', ctxOpts: { colorScheme: 'light' } });
  try {
    const pg = p.page;
    await pg.click('.useg[data-name="theme"] >> text=High Contrast');
    assert.ok(await pg.evaluate(() => document.documentElement.classList.contains('ups-theme-hc')));
    await pg.click('.useg[data-name="pos"] >> text=Plain'); await pg.click('.useg[data-name="density"] >> text=Compact'); await pg.click('.useg[data-name="motion"] >> text=Reduce motion');
    await pg.reload(); await pg.waitForFunction(() => window.__upsReady);
    const st = await pg.evaluate(() => ({ cls: [...document.documentElement.classList], pos: document.documentElement.dataset.upsPos, dens: document.documentElement.dataset.upsDensity, mot: document.documentElement.dataset.upsMotion, raw: localStorage.getItem('ups2.f0.prefs') }));
    assert.ok(st.cls.includes('ups-theme-hc')); assert.equal(st.pos, 'plain'); assert.equal(st.dens, 'compact'); assert.equal(st.mot, 'reduced');
    assert.deepEqual(JSON.parse(st.raw), { theme: 'hc', pos: 'plain', density: 'compact', text: 'standard', motion: 'reduced' });
    assert.equal(await pg.getAttribute('.useg[data-name="theme"] [aria-checked="true"]', 'role'), 'radio');
    // theme is applied before first paint: boot.js sets the class from localStorage on the very first frame
    const early = (await (await pg.request.get(`${BASE}/boot.js`)).text()).includes('ups2.f0.prefs'); assert.ok(early);
    // Match my device follows the device
    await pg.click('.useg[data-name="theme"] >> text=Match my device');
    assert.equal(await pg.evaluate(() => [...document.documentElement.classList].some((c) => c.startsWith('ups-theme-'))), false);
    const bgLight = await pg.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await p.page.emulateMedia({ colorScheme: 'dark' });
    const bgDark = await pg.evaluate(() => getComputedStyle(document.body).backgroundColor);
    assert.notEqual(bgLight, bgDark, 'Match my device changes with the device');
    // Home: pin, collapse, viewing-as, dismiss, all kept across a reload; reset restores the default
    await pg.goto(`${BASE}/#/home`); await pg.waitForSelector('#home-snapshot');
    await pg.click('[data-fk="home-pulse-pin"]'); await pg.click('[data-fk="home-center-toggle"]');
    const order = () => pg.evaluate(() => [...document.querySelectorAll('.hsections > *')].map((e) => e.id));
    assert.deepEqual((await order()).slice(0, 4), ['home-alerts', 'spotlight', 'home-pulse', 'home-center'], 'pinned section sits directly below the spotlight');
    assert.equal(await pg.getAttribute('[data-fk="home-center-toggle"]', 'aria-expanded'), 'false');
    await pg.click('.uvab button'); await pg.check('#va-0005'); await pg.click('.udlg-f .ubtn.pri');
    await pg.click('[data-key="alerts"]'); await pg.locator('.upop button:has-text("Dismiss")').first().click(); await pg.keyboard.press('Escape');
    await pg.reload(); await pg.waitForFunction(() => window.__upsReady); await pg.waitForTimeout(500);
    assert.deepEqual((await order()).slice(0, 4), ['home-alerts', 'spotlight', 'home-pulse', 'home-center']);
    assert.equal(await pg.getAttribute('[data-fk="home-center-toggle"]', 'aria-expanded'), 'false');
    assert.match(await pg.innerText('.uvab'), /Viewing as Real Deal Creel|Viewing as HammerTime|Viewing as Sex Manther/);
    assert.match(await pg.getAttribute('[data-key="acct"]', 'aria-expanded') !== null ? await pg.innerText('[data-key="acct"]') : '', /\S/);
    await pg.click('[data-key="alerts"]'); assert.equal(await pg.locator('.upop .upn-it:has(button)').count(), 1, 'the dismissed update stayed dismissed'); await pg.keyboard.press('Escape');
    await pg.click('text=Reset to the default layout');
    assert.deepEqual((await order()).slice(0, 5), ['home-alerts', 'spotlight', 'home-center', 'home-snapshot', 'home-pulse'].slice(0, 5).map((x) => (x === 'spotlight' ? 'spotlight' : x)));
    assert.equal(await pg.getAttribute('[data-fk="home-center-toggle"]', 'aria-expanded'), 'true');
  } finally { await p.close(); }
});

test('Home: Alerts wording, the editorial lead rule, the live-event spotlight, markers, unknown values, and a failed check that never says "No alerts"', { skip }, async () => {
  const txt = (pg) => pg.innerText('#ups-main');
  let p = await openPage(browser, { scenario: 'week' });
  try {
    const t = await txt(p.page);
    for (const need of ['Alerts', 'Action required', 'counted', 'Updates', 'not counted', 'Injury update', 'Outbid update', 'Configure', 'Found by Game Day and Home', 'shown once', 'Not available']) assert.ok(t.includes(need), `Home has "${need}"`);
    assert.equal(await p.page.locator('.ush-nav a[aria-label="Game Day, Live"]').count(), 1, 'the Live marker is on Game Day with a spoken name');
    assert.ok(!/\$0\b/.test(t), 'an unknown value is never $0');
    assert.match(t, /Dead money room[\s\S]{0,80}Not available[\s\S]{0,80}Open Front Office/, 'unknown dead-money room reads Not available and links to Front Office');
    assert.match(t, /Cap room[\s\S]{0,60}\$8,000[\s\S]{0,40}Provisional/);
  } finally { await p.close(); }
  p = await openPage(browser, { scenario: 'quiet' });
  try {
    assert.deepEqual((await p.page.evaluate(() => [...document.querySelectorAll('.hsections > *')].map((e) => e.id))).slice(0, 3), ['home-alerts', 'home-center', 'spotlight'], 'editorial lead rule: UPS Center above the spotlight');
    assert.match(await txt(p.page), /editorial lead rule holds/); assert.match(await txt(p.page), /No actions required/);
    assert.ok(!/✓ No alerts/.test(await p.page.evaluate(() => document.querySelector('#home-alerts').innerText)), 'updates exist, so it is not "No alerts"');
  } finally { await p.close(); }
  p = await openPage(browser, { scenario: 'draft' });
  try {
    assert.deepEqual((await p.page.evaluate(() => [...document.querySelectorAll('.hsections > *')].map((e) => e.id))).slice(0, 2), ['home-alerts', 'spotlight'], 'never during a live event');
    assert.match(await txt(p.page), /Rookie Draft: live now/); assert.equal(await p.page.locator('.ush-nav a[aria-label="Rookie Draft, On the clock"]').count(), 1);
  } finally { await p.close(); }
  p = await openPage(browser, { scenario: 'deadline' });
  try { assert.equal(await p.page.locator('.ush-nav a[aria-label="Market, Deadline today"]').count(), 1); assert.match(await txt(p.page), /Contract deadline checklist/); } finally { await p.close(); }
  p = await openPage(browser, { scenario: 'clear' });
  try { assert.match(await p.page.innerText('#home-alerts'), /✓ No alerts/); assert.equal(await p.page.getAttribute('[data-key="alerts"]', 'aria-label'), 'Alerts, no actions required'); } finally { await p.close(); }
  p = await openPage(browser, { scenario: 'unavailable' });
  try {
    const a = await p.page.innerText('#home-alerts');
    assert.match(a, /Not confirmed: 1 check couldn’t run/); assert.ok(!/✓ No alerts|✓ No actions required/.test(a), 'never "No alerts" when a check could not run');
    assert.match(await p.page.getAttribute('[data-key="alerts"]', 'aria-label'), /a check couldn't run/);
    await p.page.click('#home-alerts button:has-text("Check again")'); await p.page.waitForTimeout(900);
    assert.ok(!/Not confirmed: 1 check/.test(await p.page.innerText('#home-alerts')), 'the check recovered on retry');
  } finally { await p.close(); }
  // pending: the header says "checking", never zero, before the check finishes
  const ctx = await browser.newContext(); const pg = await ctx.newPage();
  await pg.goto(`${BASE}/#/home`); await pg.waitForFunction(() => window.__upsReady);
  assert.ok(['Alerts, checking', 'Alerts, 2 actions required'].includes(await pg.getAttribute('[data-key="alerts"]', 'aria-label')));
  await ctx.close();
});

test('identity slot: labeled initials fallback with an empty manifest; artwork appears when a manifest names it (no component change)', { skip }, async () => {
  let p = await openPage(browser, { route: 'library' });
  if (process.env.UPS_IDENTITY_REVIEW_ZIP) {
    await p.page.addInitScript(()=>{window.__UPS_IDENTITY__={version:0,franchises:{}};});
    await p.page.reload();await p.page.waitForFunction(()=>window.__upsReady);
  }
  try {
    const n = await p.page.locator('#lib-identity .u-ident.u-init').count(); assert.ok(n >= 5);
    assert.match(await p.page.getAttribute('#lib-identity .u-ident.u-init', 'aria-label'), /initials; artwork not available/);
    assert.equal(await p.page.locator('.u-ident.is-art').count(), 0);
    assert.equal((await p.page.request.get(`${BASE}/identity/manifest.json`)).status(), 404, 'no identity manifest file ships in this build');
  } finally { await p.close(); }
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  await page.addInitScript(() => { window.__UPS_IDENTITY__ = { version: 1, franchises: { '0001': { src: './identity/test.svg' } } }; });
  await page.route('**/identity/test.svg', (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>' }));
  await page.goto(`${BASE}/#/home`); await page.waitForFunction(() => window.__upsReady);
  assert.ok(await page.locator('.u-ident.is-art img').count() >= 1, 'artwork shown from the manifest');
  await ctx.close();
});

test('Front Office: filters, sort, detail focus return, cap plan and new sections at desktop and phone widths', { skip }, async () => {
  for (const width of [320, 375, 1024, 1920]) {
    const p = await openPage(browser, { route: 'front-office', width });
    try {
      const pg = p.page;
      assert.equal(await pg.locator('.fo-results tbody tr:not(.dt-group)').count(), 30);
      assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.equal(await pg.locator('.fo-results .dt-group').count(), 6);
      await pg.getByRole('button',{name:'Collapse all',exact:true}).click();
      assert.equal(await pg.locator('.fo-player').count(),0);
      await pg.getByRole('button',{name:'Expand all',exact:true}).click();
      assert.equal(await pg.locator('.fo-player').count(),30);
      await pg.getByText('Display',{exact:true}).click();
      await pg.check('#fo-display-cut');
      assert.ok(await pg.getByRole('columnheader',{name:'If cut now'}).count());
      await pg.uncheck('#fo-display-cut');
      assert.equal(await pg.getByRole('columnheader',{name:'If cut now'}).count(),0);
      await pg.getByText('Display',{exact:true}).click();
      await pg.selectOption('#fo-term', 'tag');
      await pg.selectOption('#fo-pos', 'QB');
      assert.equal(await pg.locator('.fo-results tbody tr:not(.dt-group)').count(), 2);
      await pg.fill('#fo-search', 'nonexistent');
      assert.match(await pg.locator('.fo-results').innerText(), /No sample players/);
      await pg.getByRole('button', {name:'Reset filters'}).click();
      assert.equal(await pg.locator('.fo-results tbody tr:not(.dt-group)').count(), 30);
      await pg.locator('.fo-results button[data-k="salary"]').click();
      assert.equal(await pg.locator('.fo-results th[aria-sort="descending"]').count(), 1);
      await pg.locator('.fo-player').first().click();
      assert.equal(await pg.getByRole('dialog').count(), 1);
      await pg.keyboard.press('Escape');
      assert.equal(await pg.locator('.fo-player').first().evaluate(el => el === document.activeElement), true);
      await pg.getByRole('button', { name:'Cap Plan', exact:true }).click();
      assert.equal(await pg.locator('#fo-panel tbody tr').count(), 3);
      assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await pg.getByRole('button', { name:'Contract Actions', exact:true }).click();
      await pg.getByRole('button',{name:'Preview action'}).click();
      assert.match(await pg.getByRole('dialog').innerText(), /action validation pending/);
      await pg.keyboard.press('Escape');
      await pg.selectOption('#fo-response-case','unconfirmed');
      await pg.getByRole('button',{name:'Start response rehearsal'}).click();
      await pg.getByRole('button',{name:'Run simulation'}).click();
      assert.match(await pg.locator('.fo-rehearsal').innerText(),/Not confirmed/);
      assert.equal(await pg.getByRole('button',{name:'Start response rehearsal'}).isDisabled(),true);
      await pg.getByRole('button',{name:'Check submission status'}).click();
      assert.match(await pg.locator('.fo-rehearsal').innerText(),/Sample response: Applied/);
      await pg.getByRole('button',{name:'Reset rehearsal'}).click();
      assert.equal(await pg.getByRole('button',{name:'Start response rehearsal'}).isEnabled(),true);
      await pg.getByRole('button',{name:'Draft Picks',exact:true}).click();
      await pg.selectOption('#fo-pick-status','Forfeited');
      assert.equal(await pg.locator('#fo-panel tbody tr').count(),1);
      await pg.getByRole('button',{name:'Adjustments & Penalties',exact:true}).click();
      await pg.selectOption('#fo-ledger-year','2027');
      assert.match(await pg.locator('#fo-panel').innerText(),/Not available/);
      await pg.getByRole('button',{name:'Activity & History',exact:true}).click();
      await pg.selectOption('#fo-activity-filter','Rulings');
      assert.equal(await pg.locator('#fo-panel tbody tr').count(),1);
      assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(p.errors, []);
    } finally { await p.close(); }
  }
});

test('Players: Browse filters, profile, browser-local Watchlist, Compare and injury estimates', {skip}, async()=>{
  for(const width of [375,1024,1920]){
    const p=await openPage(browser,{route:'players',width});
    try{
      const pg=p.page;
      assert.equal(await pg.locator('#players-region tbody tr').count(),39);
      await pg.selectOption('#players-ownership','Free agent');
      assert.equal(await pg.locator('#players-region tbody tr').count(),9);
      await pg.fill('#players-search','nonexistent');
      assert.match(await pg.locator('#players-region').innerText(),/No sample players match/);
      await pg.getByRole('button',{name:'Reset filters'}).click();
      await pg.locator('#players-region .fo-player').first().click();
      const dialog=pg.getByRole('dialog');
      assert.equal(await dialog.count(),1);
      await dialog.getByRole('button',{name:'Game log',exact:true}).click();
      assert.equal(await dialog.locator('tbody tr').count(),14);
      await dialog.getByRole('button',{name:'Add to watchlist'}).click();
      await pg.keyboard.press('Escape');
      await pg.getByRole('link',{name:'Watchlist',exact:true}).click();await pg.waitForFunction(n=>document.querySelector('.kit-tabs [aria-current=page]')?.textContent===n,'Watchlist');
      assert.equal(await pg.locator('#players-region tbody tr').count(),1);
      await pg.reload();
      // The address keeps the section on reload; the saved watchlist is retained.
      await pg.getByRole('link',{name:'Watchlist',exact:true}).click();await pg.waitForFunction(n=>document.querySelector('.kit-tabs [aria-current=page]')?.textContent===n,'Watchlist');
      assert.equal(await pg.locator('#players-region tbody tr').count(),1);
      await pg.getByRole('link',{name:'Compare',exact:true}).click();await pg.waitForFunction(n=>document.querySelector('.kit-tabs [aria-current=page]')?.textContent===n,'Compare');
      assert.equal(await pg.locator('#players-region tbody tr').count(),8);
      await pg.selectOption('#compare-player-1','roster-1');
      assert.match(await pg.locator('#players-region').innerText(),/Choose two different players/);
      await pg.getByRole('link',{name:'Injuries',exact:true}).click();await pg.waitForFunction(n=>document.querySelector('.kit-tabs [aria-current=page]')?.textContent===n,'Injuries');
      await pg.selectOption('#players-injury','Injured reserve');
      assert.match(await pg.locator('#players-region').innerText(),/Through season end/);
      assert.ok(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.deepEqual(p.errors,[]);
    }finally{await p.close();}
  }
});

test('Statistics: filters retain rank, weekly finishes, saved view and shared profile', {skip}, async()=>{
  for(const width of [375,1024,1920]){
    const p=await openPage(browser,{route:'statistics',width});
    try{
      const pg=p.page;
      assert.equal(await pg.locator('#stats-region tbody tr').count(),32);
      await pg.selectOption('#stats-pos','QB');
      assert.equal(await pg.locator('#stats-region tbody tr').count(),3);
      await pg.getByRole('button',{name:'Save view on this device'}).click();
      await pg.getByRole('button',{name:'Reset filters'}).click();
      assert.equal(await pg.locator('#stats-region tbody tr').count(),32);
      await pg.getByRole('button',{name:'Load saved view'}).click();
      assert.equal(await pg.locator('#stats-region tbody tr').count(),3);
      await pg.locator('#stats-region .fo-player').first().click();
      await pg.getByRole('dialog').getByRole('button',{name:'Performance',exact:true}).click();
      assert.match(await pg.getByRole('dialog').innerText(),/Points rank/);
      await pg.keyboard.press('Escape');
      await pg.getByRole('button',{name:'Weekly finishes',exact:true}).click();
      await pg.selectOption('#stats-week','1');
      assert.match(await pg.locator('#stats-region thead').innerText(),/Week 1 points/);
      await pg.getByRole('checkbox',{name:'Show week-by-week finishes'}).focus();
      await pg.keyboard.press('Space');
      assert.match(await pg.locator('#stats-region thead').innerText(),/W14 finish/);
      await pg.getByRole('button',{name:'Opportunity',exact:true}).click();
      assert.match(await pg.locator('#stats-region').innerText(),/Source review/);
      await pg.getByRole('button',{name:'Waiver',exact:true}).click();
      assert.equal(await pg.locator('#stats-region tbody tr').count(),9);
      assert.ok(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await pg.getByRole('button',{name:'Compare players',exact:true}).click();
      await pg.waitForSelector('#players-region');
      assert.match(await pg.locator('#players-heading').innerText(),/Compare/);
      assert.deepEqual(p.errors,[]);
    }finally{await p.close();}
  }
});


test('Home visual reconciliation: editorial rail, wide layout, narrow reflow and full-page evidence', { skip }, async () => {
  for (const theme of ['dark', 'light', 'hc']) for (const width of [375, 1280, 2560]) {
    const p = await openPage(browser, { width, theme, scenario: 'week' });
    try {
      await p.page.evaluate(() => document.fonts.ready);
      const boxes = await p.page.evaluate(() => {
        const box = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return { x: r.x, y: r.y, right: r.right, bottom: r.bottom }; };
        return { a: box('home-alerts'), s: box('home-snapshot'), c: box('home-center'), p: box('home-pulse'), review: document.querySelector('.hreview').getBoundingClientRect().top, doc: document.documentElement.scrollWidth, win: document.documentElement.clientWidth };
      });
      if (width >= 1280) {
        assert.ok(boxes.s.x >= boxes.a.right, 'team snapshot is beside the main editorial column');
        assert.ok(Math.abs(boxes.a.y - boxes.s.y) < 2, 'top edges align');
      } else assert.ok(boxes.s.y >= boxes.c.bottom, 'single-column reading order on phones');
      if (width === 2560) assert.ok(boxes.p.x >= boxes.s.right, 'wide league pulse column');
      assert.ok(boxes.review >= Math.max(boxes.s.bottom, boxes.p.bottom, boxes.c.bottom), 'test tools follow content');
      if (width >= 1280) assert.ok(boxes.doc <= boxes.win, 'no desktop document overflow');
      assert.equal(await p.page.locator('.hcontents li').count(), 8);
      assert.equal(await p.page.locator('.hmatch-own').count(),1,'the viewing franchise projection is rendered only once');
      assert.equal(await p.page.locator('.hmatch-opponent').count(),1,'one sample opponent, no invented games');
      assert.match(await p.page.locator('.hmatch-own').innerText(),/Projected points · Sample/);
      await p.page.screenshot({ path: path.join(EVIDENCE, `home-editorial-${theme}-${width}.png`), fullPage: true });
      if(width===1280){
        await p.page.getByRole('link',{name:'Read the issue',exact:true}).click();
        await p.page.waitForSelector('.lg-reader');
        assert.match(await p.page.locator('.lg-reader').innerText(),/not published/);
        await p.page.screenshot({path:path.join(EVIDENCE,`center-reader-${theme}.png`),fullPage:true});
        await p.page.goto(`${BASE}/#/home`);
        await p.page.getByRole('link',{name:'Earlier issues',exact:true}).click();
        await p.page.waitForSelector('#center-heading');
        assert.equal(await p.page.locator('#center-heading').innerText(),'Earlier issues');
      }
    } finally { await p.close(); }
  }
});


test('Shell: More contains only folded navigation items and footer distinguishes test controls', {skip}, async()=>{
  for (const width of [1024,1280,2560]) {
    const p=await openPage(browser,{width,scenario:'draft'});
    try {
      const pg=p.page, folded=await pg.evaluate(()=>[...document.querySelectorAll('.ush-u')].filter(e=>getComputedStyle(e).display==='none').map(e=>e.textContent));
      const more=pg.locator('[data-key="more"]');
      assert.equal(await more.isVisible(),folded.length>0);
      if(folded.length){await more.click();assert.deepEqual(await pg.locator('.upop .umenu a').allTextContents(),folded);await pg.keyboard.press('Escape');}
      assert.equal(await pg.locator('.ufoot-links a').allTextContents().then(a=>a.join('|')),'Classic MFL ↗ (opens outside Desktop 2.0)|UPS Center|Discord ↗ (opens outside Desktop 2.0)|Mobile 2.0 ↗ (opens outside Desktop 2.0)|About this data');
      assert.ok(await pg.locator('.ufoot-review #ups-report-issue').count());
    } finally { await p.close(); }
  }
});

test('Front Office visual evidence: grouped roster, cap reconciliation and contract display in all themes', {skip}, async()=>{
  for (const theme of ['dark','light','hc']) {
    const p=await openPage(browser,{route:'front-office',width:1280,theme});
    try {
      await p.page.evaluate(()=>document.fonts.ready);
      assert.equal(await p.page.locator('.fo-results .dt-group').count(),6);
      assert.equal(await p.page.locator('.fo-reconcile tbody tr').count(),5);
      assert.equal(await p.page.getByRole('columnheader',{name:'If cut now'}).count(),0);
      const groupSums=await p.page.locator('.fo-results tbody').evaluateAll(groups=>groups.map(g=>{
        const dollars=t=>Number(t.replace(/[^0-9]/g,''));
        return {subtotal:dollars(g.querySelector('.dt-group-total .money').textContent),sum:[...g.querySelectorAll('tr:not(.dt-group)')].reduce((sum,row)=>sum+dollars(row.cells[7].textContent),0)};
      }));
      assert.ok(groupSums.every(g=>g.subtotal===g.sum),'position salary subtotals reconcile to each group');
      await p.page.screenshot({path:path.join(EVIDENCE,`front-office-reconciled-${theme}.png`),fullPage:true});
      // Select a non-default row and compare stable identity rather than
      // innerText, which can include line breaks around the NFL team code.
      const playerRow=p.page.locator('.fo-player[data-player-id="2"]');
      const playerId=await playerRow.getAttribute('data-player-id');
      await playerRow.click();
      assert.equal(await p.page.locator('.fo-contract-layer').count(),1);
      assert.match(await p.page.getByRole('dialog').innerText(),/Net cap impact/);
      await p.page.screenshot({path:path.join(EVIDENCE,`front-office-contract-sheet-${theme}.png`),fullPage:true});
      await p.page.getByRole('button',{name:'Review contract actions',exact:true}).click();
      assert.match(await p.page.locator('#fo-panel-title').innerText(),/Contract Actions/);
      const selected=await p.page.locator('#fo-action-player').inputValue();
      assert.equal(selected,playerId,'contract action preselects the exact player ID from the ledger');
      const label=await p.page.locator('#fo-action-player option:checked').textContent();
      await p.page.getByRole('button',{name:'Preview action',exact:true}).click();
      assert.ok((await p.page.getByRole('dialog').locator('h2').innerText()).endsWith(label.split(' · ')[0]),'quote preview uses the same player');
      await p.page.keyboard.press('Escape');
    } finally {await p.close();}
  }
});


test('Research tables: compare four players, preserve weekly zero/missing and render the same position ranks', {skip}, async()=>{
  const p=await openPage(browser,{route:'players',width:1440});
  try{
    const pg=p.page;
    assert.ok(await pg.locator('.research-strip .missing').count());
    assert.ok(await pg.locator('.research-strip .zero').count());
    const checkboxes=pg.locator('#players-region input[data-compare]');
    for(let i=0;i<4;i++)await checkboxes.nth(i).check();
    assert.ok(await checkboxes.nth(4).isDisabled());
    await pg.getByRole('button',{name:'Open Compare',exact:true}).click();await pg.waitForSelector('#compare-player-0');
    assert.equal(await pg.locator('#players-region thead th').count(),5);
    await pg.locator('[data-key="d:Statistics"]').click();
    await pg.waitForSelector('#stats-region');
    assert.match(await pg.locator('.research-tray').innerText(),/Compare \(4 of 4\)/);
    const label=await pg.locator('.research-strip').first().getAttribute('aria-label');
    assert.match(label,/Week 1:/);
    await pg.getByRole('checkbox',{name:'View weekly finishes as numbers'}).focus();
    await pg.keyboard.press('Space');
    assert.equal(await pg.locator('.research-strip.bars').count(),0);
    await pg.getByRole('checkbox',{name:'Only players with 7 scored games'}).focus();
    await pg.keyboard.press('Space');
    assert.equal(await pg.locator('#stats-region tbody tr').count(),38);
    assert.ok(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(p.errors,[]);
  }finally{await p.close();}
});
test('Research visual evidence: Players and Statistics in all three themes', {skip},async()=>{
  for(const theme of ['dark','light','hc'])for(const route of ['players','statistics']){
    const p=await openPage(browser,{route,theme,width:1440});
    try{
      await p.page.evaluate(()=>document.fonts.ready);
      await p.page.screenshot({path:path.join(EVIDENCE,`research-${route}-${theme}.png`),fullPage:true});
      assert.ok(await p.page.locator('.research-strip').count()>0);
      // A wide ledger may fit without scrolling. Exercise the frozen columns
      // at the narrow desktop breakpoint, where both ledgers must overflow.
      await p.page.setViewportSize({width:1024,height:900});
      const anchored=await p.page.locator('.fo-results .dt-scroll').evaluate(async sc=>{
        const settle=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        await settle();
        const keys=['compare','watch','pointsRank','ppgRank','name'];
        const read=()=>[sc.querySelector('thead tr'),sc.querySelector('tbody tr')].map(row=>
          [...row.querySelectorAll('[data-column]')].filter(c=>keys.includes(c.dataset.column)).map(c=>{
            const r=c.getBoundingClientRect();
            return {key:c.dataset.column,left:r.left,right:r.right,sticky:getComputedStyle(c).position==='sticky'};
          }));
        sc.scrollLeft=0;
        await settle();
        const before=read();
        sc.scrollLeft=Math.min(160,sc.scrollWidth-sc.clientWidth);
        await settle();
        const after=read();
        const moved=sc.scrollLeft;
        // Both headers and body must remain anchored, with no gaps or overlaps.
        const stable=before.every((row,j)=>row.every((c,i)=>c.sticky &&
          Math.abs(c.left-after[j][i].left)<2 &&
          (i===0 || Math.abs(c.left-row[i-1].right)<2) &&
          (i===0 || Math.abs(after[j][i].left-after[j][i-1].right)<2)));
        sc.scrollLeft=0;
        return {moved,stable,before,after,scrollWidth:sc.scrollWidth,clientWidth:sc.clientWidth};
      });
      assert.ok(anchored.moved>0 && anchored.stable,
        `compare, ranks and player remain anchored: ${route}/${theme} ${JSON.stringify(anchored)}`);
      await p.page.setViewportSize({width:1440,height:900});
      if(route==='players'){
        assert.ok(await p.page.getByRole('columnheader',{name:'Last 4 G · PPG'}).count());
        assert.match(await p.page.locator('.fo-results').innerText(),/Not verified/);
      } else assert.match(await p.page.locator('.fo-results thead').innerText(),/Over expectations/);
      await p.page.locator('.fo-results .fo-player').first().click();
      assert.ok(await p.page.locator('.player-sheet-layer').count());
      await p.page.screenshot({path:path.join(EVIDENCE,`research-${route}-profile-${theme}.png`),fullPage:true});
      await p.page.keyboard.press('Escape');
    }finally{await p.close();}
  }
});

test('Market: sample research, recent releases, local bid drafts, disabled transactions and trade workspace', {skip}, async()=>{
  for(const width of [375,1280]){
    const p=await openPage(browser,{route:'market',width});
    try{
      const pg=p.page;
      // a phone's destinations are behind its Menu button (approved December 24)
      const go=async name=>{const menu=pg.locator('[data-key="menu"]');if(await menu.isVisible()){await menu.click();await pg.locator('.phone-menu').getByRole('link',{name:new RegExp('^'+name)}).click();}else await pg.locator('[data-key="d:'+name+'"]').click();};
      assert.equal(await pg.locator('#market-panel tbody tr').count(),7);
      assert.equal(await pg.locator('.market-summary > div').count(),4);
      assert.equal(await pg.locator('.market-results thead th').count(),8,'paired G / PPG research columns');
      assert.equal(await pg.locator('.market-legend > span').count(),8);
      await pg.selectOption('#market-sort','recentGames');
      const gameCounts=await pg.locator('.market-period').evaluateAll(cells=>cells.filter((_,i)=>i%2===0).map(c=>Number(c.querySelector('span').textContent)));
      assert.deepEqual(gameCounts,[...gameCounts].sort((a,b)=>b-a));
      assert.ok(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await pg.getByRole('button',{name:'Recently released',exact:true}).first().click();
      assert.equal(await pg.locator('#market-panel tbody tr').count(),2);
      assert.match(await pg.locator('.market-results').innerText(),/Locked/);
      await pg.getByRole('button',{name:'All players',exact:true}).click();
      assert.equal(await pg.locator('#market-panel tbody tr').count(),9);
      await pg.getByRole('button',{name:'Bid',exact:true}).first().click();
      const dialog=pg.getByRole('dialog');
      assert.ok(await dialog.getByRole('button',{name:'Submit bid',exact:true}).isDisabled());
      assert.ok(await dialog.getByRole('button',{name:'Save sample draft',exact:true}).isDisabled());
      await pg.fill('#market-amount','2000');
      await pg.selectOption('#market-drop','1');
      assert.ok(await dialog.getByRole('button',{name:'Save sample draft',exact:true}).isEnabled());
      await dialog.getByRole('button',{name:'Save sample draft',exact:true}).click();await pg.waitForSelector('.market-bid-plan');
      assert.match(await pg.locator('#market-heading').innerText(),/My bids/);
      assert.ok(await pg.getByRole('button',{name:'Submit group',exact:true}).isDisabled());
      assert.equal(await pg.locator('.market-bid-plan tbody tr').count(),3);
      await pg.evaluate(()=>location.hash='#/settings');await pg.waitForSelector('#set-fr');
      const oldId=await pg.locator('#set-fr').inputValue();
      await pg.selectOption('#set-fr',oldId==='0001'?'0002':'0001');
      await go('Market');
      await pg.getByRole('link',{name:'My bids',exact:true}).click();await pg.waitForFunction(n=>document.querySelector('.kit-tabs [aria-current=page]')?.textContent===n,'My bids');
      assert.equal(await pg.locator('.market-bid-plan tbody tr').count(),2,'draft is not shown for another simulated franchise');
      await go('Home');
      await pg.evaluate(()=>location.hash='#/settings');await pg.waitForSelector('#set-fr');
      await pg.selectOption('#set-fr',oldId);
      await go('Market');
      await pg.getByRole('link',{name:'My bids',exact:true}).click();await pg.waitForFunction(n=>document.querySelector('.kit-tabs [aria-current=page]')?.textContent===n,'My bids');
      assert.equal(await pg.locator('.market-bid-plan tbody tr').count(),3,'draft remains in the original simulated franchise session');
      await pg.getByRole('link',{name:'Trade war room',exact:true}).click();await pg.waitForFunction(n=>document.querySelector('.kit-tabs [aria-current=page]')?.textContent===n,'Trade war room');
      await pg.selectOption('#trade-mine','2');
      assert.ok(await pg.getByRole('button',{name:'Send offer',exact:true}).isDisabled());
      await pg.getByRole('button',{name:'Offers',exact:true}).click();
      assert.match(await pg.locator('.market-trade-content').innerText(),/No sample incoming/);
      await pg.getByRole('link',{name:'Results',exact:true}).click();await pg.waitForFunction(n=>document.querySelector('.kit-tabs [aria-current=page]')?.textContent===n,'Results');
      assert.equal(await pg.locator('#market-panel tbody tr').count(),2);
      assert.ok(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.deepEqual(p.errors,[]);
    }finally{await p.close();}
  }
});


test('Market visual evidence across themes and sample first-come window', {skip}, async()=>{
  for(const theme of ['dark','light','hc']){
    const p=await openPage(browser,{route:'market',width:1440,theme});
    try{
      const pg=p.page;
      await pg.evaluate(()=>document.fonts.ready);
      const layout=await pg.evaluate(()=>{
        const panels=[...document.querySelectorAll('.market-summary > div')].map(e=>e.getBoundingClientRect());
        const sidebar=document.querySelector('.market-side').getBoundingClientRect();
        const results=document.querySelector('.market-results').getBoundingClientRect();
        return {oneStrip:panels.every(r=>r.top===panels[0].top),sideBySide:sidebar.right<=results.left,overflow:document.documentElement.scrollWidth>innerWidth};
      });
      assert.deepEqual(layout,{oneStrip:true,sideBySide:true,overflow:false});
      await pg.screenshot({path:path.join(EVIDENCE,`market-free-agents-${theme}.png`),fullPage:true});
      await pg.getByText('Test controls',{exact:true}).click();
      await pg.selectOption('#market-window','first-come');
      await pg.getByRole('button',{name:'All players',exact:true}).click();
      await pg.getByRole('button',{name:'Add',exact:true}).first().click();
      assert.ok(await pg.getByRole('button',{name:'Confirm add',exact:true}).isDisabled());
      await pg.keyboard.press('Escape');
      await pg.getByRole('link',{name:'My bids',exact:true}).click();await pg.waitForFunction(n=>document.querySelector('.kit-tabs [aria-current=page]')?.textContent===n,'My bids');
      await pg.screenshot({path:path.join(EVIDENCE,`market-bids-${theme}.png`),fullPage:true});
      assert.deepEqual(p.errors,[]);
    }finally{await p.close();}
  }
});

test('Game Day: stage a sample starter, review without sending, keep draft on navigation, discard',{skip},async()=>{
 const p=await openPage(browser,{route:'game-day',scenario:'week'});
 try{
  assert.ok(await p.page.getByRole('button',{name:'Swap QB',exact:true}).isDisabled());
  await p.page.getByRole('button',{name:'Fill Def flex',exact:true}).click();
  await p.page.getByRole('button',{name:/^Choose Sample Player/}).first().click();
  assert.match(await p.page.locator('.gd-sticky').innerText(),/18 of 18 slots filled/);
  // Staging focuses the section heading. Verify that moving focus to the review
  // control does not change its position, then exercise a real pointer click.
  const review=p.page.getByRole('button',{name:'Review and save',exact:true});
  const heading=p.page.locator('#gd-heading');
  await heading.focus();
  const headingHeight=await heading.evaluate(el=>el.getBoundingClientRect().height);
  await review.focus();
  assert.equal(await heading.evaluate(el=>el.getBoundingClientRect().height),headingHeight,'heading does not reflow on blur');
  await heading.focus();
  await review.click();
  const reviewDialog=p.page.getByRole('dialog',{name:'Review your sample lineup'});
  await reviewDialog.waitFor({state:'visible'});
  assert.ok(await reviewDialog.getByRole('button',{name:'Save lineup',exact:true}).isDisabled());
  await p.page.keyboard.press('Escape');
  await p.page.getByRole('link',{name:'Scoreboard',exact:true}).click();
  await p.page.getByRole('region',{name:'Week 13 sample scoreboard'}).waitFor();
  assert.equal(await p.page.getByRole('region',{name:'Week 13 sample scoreboard'}).locator('tbody tr').count(),12);
  await p.page.getByRole('link',{name:'Lineup',exact:true}).click();
  await p.page.locator('.gd-sticky').waitFor();
  assert.match(await p.page.locator('.gd-sticky').innerText(),/18 of 18 slots filled/);
  await p.page.getByRole('button',{name:'Discard',exact:true}).click();
  assert.match(await p.page.locator('.gd-sticky').innerText(),/17 of 18 slots filled/);
  assert.deepEqual(p.errors,[]);
 }finally{await p.close();}
});

test('Game Day visual evidence: score band, lineup, kickoff rail and scoreboard in all themes',{skip},async()=>{
 for(const theme of ['dark','light','hc']){
  const p=await openPage(browser,{route:'game-day',theme,scenario:'week',width:1920});
  try{
   const pg=p.page;
   await pg.evaluate(()=>document.fonts.ready);
   assert.equal(await pg.locator('.gd-match .gd-score').count(),1,'one score card per opponent');
   assert.equal(await pg.locator('.gd-score .gd-team').count(),2);
   assert.match(await pg.locator('.gd-team').first().innerText(),/Live win chance: Not available/);
   assert.equal(await pg.locator('.gd-starters tbody tr:not(.dt-group)').count(),18);
   assert.equal(await pg.locator('.gd-starters tbody [data-column="opponent"]').count(),18);
   assert.ok((await pg.locator('.gd-starters tbody [data-column="opponent"]').allTextContents()).every(v=>v==='Not available'));
   assert.equal(await pg.locator('.gd-kickoff-group').count(),2,'same kickoff times are grouped together');
   const position=await pg.locator('.gd-workspace').evaluate(w=>{
     const ledger=w.querySelector('.gd-ledger').getBoundingClientRect(),rail=w.querySelector('.gd-rail').getBoundingClientRect();
     return {side:rail.left>=ledger.right-1,sticky:getComputedStyle(document.querySelector('.gd-sticky')).position};
   });
   assert.ok(position.side && position.sticky==='sticky');
   await pg.screenshot({path:path.join(EVIDENCE,`game-day-matchup-${theme}.png`),fullPage:true});
   await pg.setViewportSize({width:1024,height:900});
   // The shared header folds on a debounced resize, so wait for the settled
   // layout, not the transient frame with the 1920px header still expanded.
   await pg.waitForTimeout(150);
   const overflow=await pg.evaluate(()=>{
     const doc=document.documentElement,main=document.querySelector('#ups-main'),head=document.querySelector('header.ush');
     const boxes=[...document.querySelectorAll('.gd-page,.gd-matches,.gd-sticky,.gd-workspace,.gd-ledger,.gd-rail,.gd-page .dt-scroll')].map(el=>{
       const b=el.getBoundingClientRect();
       return {name:el.className,right:Math.round(b.right),width:Math.round(b.width),client:el.clientWidth,scroll:el.scrollWidth};
     });
     return {document:doc.scrollWidth,viewport:doc.clientWidth,main:main.scrollWidth,mainWidth:main.clientWidth,header:head.scrollWidth,headerWidth:head.clientWidth,boxes};
   });
   assert.ok(overflow.document<=overflow.viewport && overflow.main<=overflow.mainWidth && overflow.header<=overflow.headerWidth,
     '1024 keeps scroll inside the table: '+JSON.stringify(overflow));
   await pg.getByRole('link',{name:'Scoreboard',exact:true}).click();
   await pg.locator('.gd-board').waitFor();
   assert.equal(await pg.locator('.gd-board tbody tr').count(),12);
   assert.ok((await pg.locator('.gd-board tbody [data-column="chance"]').allTextContents()).every(v=>v==='Not available'));
   await pg.screenshot({path:path.join(EVIDENCE,`game-day-scoreboard-${theme}.png`),fullPage:true});
   await pg.getByRole('button',{name:'By game',exact:true}).click();
   assert.equal(await pg.locator('.gd-game-pair').count(),1,'only known sample matchup is drawn');
   assert.match(await pg.locator('.gd-by-game').innerText(),/Other matchups: Not available/);
   await pg.getByRole('button',{name:'All teams',exact:true}).click();
   assert.equal(await pg.locator('.gd-board tbody tr').count(),12);
   assert.deepEqual(p.errors,[]);
  }finally{await p.close();}
 }
});

test('Rookie Draft: private board, Round 6 practice, stale and restricted picks never submit',{skip},async()=>{
 const p=await openPage(browser,{route:'rookie-draft',scenario:'quiet'});
 try{
  await p.page.getByRole('button',{name:'Prospects',exact:true}).click();
  await p.page.getByRole('button',{name:'Rank Sample Prospect 01',exact:true}).click();
  await p.page.getByRole('button',{name:'My board',exact:true}).click();
  await p.page.getByRole('textbox',{name:'Note for Sample Prospect 01'}).fill('My sample note');
  await p.page.getByRole('button',{name:'Queue Sample Prospect 01'}).click();
  assert.match(await p.page.locator('#rd-heading').locator('..').innerText(),/My queue/);
  await p.page.getByRole('button',{name:'Mock draft',exact:true}).click();
  await p.page.getByRole('button',{name:'Practice Round 6',exact:true}).click();
  assert.ok(await p.page.getByRole('button',{name:'Mock select Sample Prospect 64',exact:true}).isDisabled());
  await p.page.getByRole('button',{name:'Mock select Sample Prospect 68',exact:true}).click();
  await p.page.getByRole('button',{name:'Confirm mock pick',exact:true}).click();
  assert.ok(await p.page.getByRole('button',{name:'Mock select Sample Prospect 68',exact:true}).isDisabled());
  await p.page.getByRole('button',{name:'Results',exact:true}).click();
  assert.match(await p.page.locator('#rd-heading').locator('..').innerText(),/Not applied/);
  assert.deepEqual(p.errors,[]);
 }finally{await p.close();}
});

test('Rookie Draft visual evidence: round board, private context and safe sample room in all themes',{skip},async()=>{
 for(const theme of ['dark','light','hc']){
  const wide=await openPage(browser,{route:'rookie-draft',theme,scenario:'draft',width:1920});
  try{
   const pg=wide.page;
   await pg.evaluate(()=>document.fonts.ready);
   assert.equal(await pg.locator('.rd-grid-round').count(),6);
   assert.equal(await pg.locator('.rd-grid .rd-cell').count(),72);
   assert.equal(await pg.locator('.rd-grid [data-pick-state="current"]').count(),1);
   assert.equal(await pg.locator('.rd-grid [data-pick-state="confirmed"]').count(),12);
   assert.match(await pg.locator('.rd-clock').innerText(),/Draft clock: proposed, not enforced/);
   assert.equal(await pg.locator('.rd-queue .ulist li').count(),3,'only three latest sample selections');
   assert.ok(await pg.getByRole('button',{name:'Select Sample Prospect 13',exact:true}).isDisabled());
   await pg.screenshot({path:path.join(EVIDENCE,`rookie-draft-grid-${theme}.png`),fullPage:true});
   await pg.getByRole('button',{name:'By round',exact:true}).click();
   assert.equal(await pg.locator('.rd-round-list').count(),2);
   await pg.getByRole('button',{name:'Round 1',exact:true}).click();
   assert.equal(await pg.locator('.rd-round-list [data-pick-state="confirmed"]').count(),12);
   await pg.getByRole('button',{name:'By franchise',exact:true}).click();
   assert.equal(await pg.locator('.rd-franchise-list .rd-cell').count(),6);
   assert.deepEqual(wide.errors,[]);
  }finally{await wide.close();}
  const narrow=await openPage(browser,{route:'rookie-draft',theme,scenario:'draft',width:1024});
  try{
   const pg=narrow.page;
   await pg.evaluate(()=>document.fonts.ready);
   assert.equal(await pg.locator('.rd-round-list').count(),2);
   const geometry=await pg.locator('.rd-rounds').evaluate(el=>{
    const [a,b]=Array.from(el.children).map(e=>e.getBoundingClientRect());
    const main=document.querySelector('#ups-main');
    return {columns:b.left>=a.right-1,mainWidth:main.clientWidth,mainScroll:main.scrollWidth};
   });
   assert.ok(geometry.columns && geometry.mainScroll<=geometry.mainWidth,JSON.stringify(geometry));
   await pg.screenshot({path:path.join(EVIDENCE,`rookie-draft-rounds-1024-${theme}.png`),fullPage:true});
   await pg.getByRole('button',{name:'Prepare',exact:true}).click();
   assert.match(await pg.locator('.rd-side').innerText(),/Not remaining cap room/);
   await pg.screenshot({path:path.join(EVIDENCE,`rookie-draft-preparation-${theme}.png`),fullPage:true});
   assert.deepEqual(narrow.errors,[]);
  }finally{await narrow.close();}
 }
});

test('Auctions: proxy uncertainty blocks resubmission and recovers via status',{skip},async()=>{
 const p=await openPage(browser,{route:'auctions',scenario:'quiet'});
 try{
  await p.page.getByRole('button',{name:'Room',exact:true}).click();
  await p.page.getByRole('button',{name:/^Raise max ·/}).first().click();
  await p.page.getByLabel('Rehearsal outcome').selectOption('unconfirmed');
  await p.page.getByRole('button',{name:'Confirm rehearsal bid',exact:true}).click();
  assert.ok(await p.page.getByRole('button',{name:/^Raise max ·/}).first().isDisabled());
  await p.page.getByRole('button',{name:'Check status · applied',exact:true}).click();
  assert.ok(await p.page.getByRole('button',{name:/^Raise max ·/}).first().isEnabled());
  assert.deepEqual(p.errors,[]);
 }finally{await p.close();}
});

test('Auctions visual evidence: private bid sheet, public room and spending power in all themes',{skip},async()=>{
 for(const theme of ['dark','light','hc']){
  const p=await openPage(browser,{route:'auctions',theme,scenario:'quiet',width:1920});
  try{
   const pg=p.page;
   await pg.evaluate(()=>document.fonts.ready);
   assert.equal(await pg.locator('.au-milestones tbody tr').count(),5);
   await pg.screenshot({path:path.join(EVIDENCE,`auction-prepare-${theme}.png`),fullPage:true});
   await pg.getByRole('button',{name:'Room',exact:true}).click();
   assert.equal(await pg.locator('.au-active tbody tr').count(),5);
   assert.equal(await pg.locator('.au-tracker tbody tr').count(),12);
   assert.equal(await pg.locator('.au-private-max').count(),1,'only own maximum is present');
   assert.match(await pg.locator('.au-rail').innerText(),/Rehearsal only · not cap room/);
   assert.match(await pg.locator('.au-available').innerText(),/\$27,000/);
   assert.match(await pg.locator('.au-summary').innerText(),/\$27,000/,'summary and rail must both render the same figure');
   await pg.screenshot({path:path.join(EVIDENCE,`auction-room-${theme}.png`),fullPage:true});
   await pg.getByRole('button',{name:/^Raise max ·/}).first().click();
   const sheet=pg.locator('.au-bid-layer');
   assert.match(await sheet.innerText(),/Other owners’ proxy maxima\s*Withheld/);
   assert.match(await sheet.locator('.au-impact').innerText(),/\$26,000/);
   await pg.getByLabel('Your new maximum (private)').fill('7000');
   assert.match(await sheet.locator('.au-impact').innerText(),/\$25,000/);
   await pg.screenshot({path:path.join(EVIDENCE,`auction-bid-sheet-${theme}.png`),fullPage:true});
   await pg.getByLabel('Rehearsal outcome').selectOption('outbid');
   await pg.getByRole('button',{name:'Confirm rehearsal bid',exact:true}).click();
   assert.equal(await pg.locator('.au-private-max').count(),0);
   assert.match(await pg.locator('.au-available').innerText(),/\$32,000/);
   assert.match(await pg.locator('.au-summary').innerText(),/\$32,000/,'both placements update after release');
   assert.equal(await pg.locator('.au-outbid li').count(),1);
   await pg.setViewportSize({width:1024,height:900});
   await pg.waitForTimeout(150);
   const main=await pg.locator('#ups-main').evaluate(el=>({scroll:el.scrollWidth,width:el.clientWidth}));
   assert.ok(main.scroll<=main.width,JSON.stringify(main));
   await pg.getByRole('button',{name:'Results',exact:true}).click();
   assert.match(await pg.locator('.au-results').innerText(),/Not applied/);
   assert.deepEqual(p.errors,[]);
  }finally{await p.close();}
 }
});

test('League: independent rank columns, franchise preview, report search and in-site reading',{skip},async()=>{
 const p=await openPage(browser,{route:'league',scenario:'quiet'});
 try{
  const standings=p.page.getByRole('region',{name:'Sample championship standings'});
  await standings.waitFor();
  assert.equal(await standings.locator('tbody tr').count(),6);
  await p.page.getByLabel('Optional columns').check();
  assert.equal(await standings.getByRole('columnheader',{name:'Total points against'}).count(),1);
  await standings.locator('tbody button').first().click();
  assert.match(await p.page.getByRole('dialog').innerText(),/Owner name and tenure/);
  await p.page.keyboard.press('Escape');
  await p.page.getByRole('button',{name:'Divisions',exact:true}).click();
  assert.equal(await p.page.getByRole('region',{name:/Division [A-D] sample standings/}).count(),4);
  await p.page.getByRole('link',{name:'History',exact:true}).click();
  await p.page.getByRole('button',{name:'Reports Library',exact:true}).waitFor();
  await p.page.getByRole('button',{name:'Reports Library',exact:true}).click();
  await p.page.getByRole('searchbox',{name:'Search Reports Library'}).fill('Stat Corrections');
  const report=p.page.getByRole('region',{name:'Reports Library'});
  assert.equal(await report.locator('tbody tr').count(),1);
  assert.match(await report.innerText(),/Statistics & Methods/);
  await p.page.evaluate(()=>location.hash='#/ups-center');
  await p.page.getByRole('button',{name:'Read sample issue',exact:true}).click();
  assert.match(await p.page.locator('#center-heading').locator('..').innerText(),/not published/);
  assert.deepEqual(p.errors,[]);
 }finally{await p.close();}
});

test('Commissioner rehearsal: reason required, account unchanged, protected fields withheld, no owner alerts added',{skip},async()=>{
 const p=await openPage(browser,{route:'commissioner',scenario:'quiet'});
 try{
  const pg=p.page;assert.equal(await pg.locator('[data-key="cm"]').count(),0);
  const account=await pg.locator('[data-key="acct"]').innerText();
  await pg.getByRole('button',{name:'Start commissioner rehearsal'}).click();
  assert.match(await pg.locator('[data-key="cm"]').innerText(),/rehearsal/);
  await pg.getByRole('button',{name:'View sample franchise'}).click();
  await pg.getByRole('button',{name:'Record reason and view'}).click();
  assert.match(await pg.getByRole('dialog').innerText(),/Choose a reason/);
  await pg.getByLabel('Reason required').selectOption('Review reported problem');
  await pg.getByRole('button',{name:'Record reason and view'}).click();
  assert.equal(await pg.getByRole('region',{name:'Withheld private fields'}).locator('tbody tr').count(),6);
  assert.equal(await pg.locator('[data-key="acct"]').innerText(),account);
  await pg.getByRole('button',{name:'End franchise view'}).click();
  await pg.getByRole('button',{name:/^Rules and compliance/}).click();
  await pg.getByRole('button',{name:'Review sample excuse'}).click();
  await pg.keyboard.press('Escape');
  await pg.getByRole('button',{name:'Back to my franchise'}).click();
  await pg.waitForURL('**/#/home');
  await pg.locator('[data-key="cm"]').waitFor({state:'detached'});
  assert.equal(await pg.locator('[data-key="cm"]').count(),0);
  assert.deepEqual(p.errors,[]);
 }finally{await p.close();}
});

test('Utilities visual evidence: rule context, settings navigation and commissioner workspace in all themes',{skip},async()=>{
 for(const theme of ['dark','light','hc']){
  const p=await openPage(browser,{route:'rules-help',theme,scenario:'quiet',width:1920});
  try{
   const pg=p.page;
   await pg.getByRole('button',{name:'Contracts, tags and cap',exact:true}).click();
   assert.match(await pg.locator('.ut-rule').innerText(),/\$12,000/);
   assert.match(await pg.locator('.ut-context').innerText(),/Not imported/);
   await pg.screenshot({path:path.join(EVIDENCE,`rules-help-${theme}.png`),fullPage:true});
   await pg.evaluate(()=>location.hash='#/settings');
   await pg.getByRole('navigation',{name:'Settings sections'}).getByRole('button',{name:'Privacy and data',exact:true}).click();
   assert.equal(await pg.evaluate(()=>document.activeElement.closest('section')?.id),'set-privacy');
   await pg.screenshot({path:path.join(EVIDENCE,`settings-${theme}.png`),fullPage:true});
   await pg.getByRole('link',{name:'Open Privacy and data'}).click();
   await pg.getByRole('region',{name:'Privacy protections and evidence'}).waitFor();
   assert.equal(await pg.getByRole('region',{name:'Privacy protections and evidence'}).locator('tbody tr').count(),6);
   await pg.screenshot({path:path.join(EVIDENCE,`privacy-${theme}.png`),fullPage:true});
   await pg.evaluate(()=>location.hash='#/commissioner');
   await pg.getByRole('button',{name:'Start commissioner rehearsal'}).click();
   assert.equal(await pg.getByRole('navigation',{name:'Commissioner sections'}).getByRole('button').count(),8);
   assert.match(await pg.locator('.ut-cmbanner').innerText(),/no verified authority/);
   assert.equal(await pg.locator('.ut-cm-queue li').count(),2);
   await pg.screenshot({path:path.join(EVIDENCE,`commissioner-overview-${theme}.png`),fullPage:true});
   await pg.getByRole('button',{name:'View sample franchise'}).click();
   await pg.getByLabel('Reason required').selectOption('Verify roster display');
   await pg.getByRole('button',{name:'Record reason and view'}).click();
   assert.match(await pg.locator('.ut-viewbanner').innerText(),/Read only/);
   assert.equal(await pg.getByRole('region',{name:'Withheld private fields'}).locator('tbody tr').count(),6);
   await pg.screenshot({path:path.join(EVIDENCE,`commissioner-view-${theme}.png`),fullPage:true});
   await pg.getByRole('button',{name:'End franchise view'}).click();
   await pg.getByRole('button',{name:'Audit history',exact:true}).click();
   assert.match(await pg.getByRole('region',{name:'Sample commissioner audit history'}).innerText(),/Verify roster display/);
   await pg.getByRole('button',{name:'Seasonal events',exact:true}).click();
   assert.ok(await pg.getByRole('button',{name:'Open live console'}).isDisabled());
   assert.equal(await pg.locator('.ut-rehearsal a').count(),1);
   await pg.setViewportSize({width:1024,height:900});
   const main=await pg.locator('#ups-main').evaluate(el=>({scroll:el.scrollWidth,width:el.clientWidth}));
   assert.ok(main.scroll<=main.width,JSON.stringify(main));
   assert.deepEqual(p.errors,[]);
  }finally{await p.close();}
 }
});

test('Identity review: every franchise, slot and theme loads its pinned asset; empty manifest falls back',{skip},async()=>{
 const review=!!process.env.UPS_IDENTITY_REVIEW_ZIP;
 for(const theme of ['dark','light','hc']){
  const p=await openPage(browser,{route:'league',theme,scenario:'quiet',width:1920});
  try {
   const pg=p.page;
   const result=await pg.evaluate(async()=>{
    const {Identity,SLOTS}=await import('./js/components/identity/identity.js');
    const {SIM_FRANCHISES}=await import('./js/data/sim_franchises.js');
    const {REVIEW_FRANCHISES}=await import('./js/data/identity_review.js');
    const wrap=document.createElement('div');document.querySelector('#ups-main').append(wrap);
    const checks=[];
    for(const f of SIM_FRANCHISES)for(const slot of Object.keys(SLOTS)){
     const el=Identity({franchise:f,slot});wrap.append(el);
     const img=el.querySelector('img');
     const families={tableCell:'small',headerLogo:'large',accountMark:'large',standingsMark:'large',homeSpotlight:'primary',matchupBand:'primary',eventBroadcast:'primary',franchiseLockup:'lockup',franchiseBanner:'banner'};
     const expected=REVIEW_FRANCHISES[f.id][families[slot]][document.documentElement.classList.contains('ups-theme-hc')?'hc':document.documentElement.classList.contains('ups-theme-dark')?'dark':'light'];
     if(img) await img.decode().catch(()=>{});
     checks.push({art:!!img,valid:!!img&&img.naturalWidth>0&&img.getAttribute('src')===expected, fallback:el.classList.contains('u-init')});
    }
    wrap.remove();return checks;
   });
   assert.equal(result.length,108);
   assert.ok(result.every(r=>review?r.art&&r.valid:r.fallback),JSON.stringify(result));
   if(review){
    assert.match(await pg.locator('.utier').innerText(),/Franchise artwork under review/);
    for(const route of ['home','front-office','game-day','league','rookie-draft','auctions']){
     await pg.evaluate(r=>location.hash='#/'+r,route);
     await pg.waitForURL('**/#/'+route);
     await pg.locator('.u-ident.is-art img').first().waitFor();
     const slot={home:'#spotlight .u-ident-home-spotlight', 'front-office':'.fo-context .u-ident-franchise-lockup','game-day':'.gd-score .u-ident-matchup-band',league:'.u-ident-standings-mark','rookie-draft':'.pg-title .u-ident-event-broadcast',auctions:'.au-title .u-ident-event-broadcast'}[route];
     const mark=pg.locator(slot+'.is-art').first();
     await mark.waitFor();
     const w=await mark.evaluate(el=>el.getBoundingClientRect().width);
     assert.ok(w>=({home:90,'front-office':180,'game-day':76,league:30,'rookie-draft':90,auctions:90}[route]),route+' uses a prominent mark, width '+w);
     await pg.screenshot({path:path.join(EVIDENCE,`identity-${route}-${theme}.png`),fullPage:true});
    }
   }
   assert.deepEqual(p.errors,[]);
  }finally{await p.close();}
 }
});
