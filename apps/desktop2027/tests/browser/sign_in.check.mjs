// Signing in, in real browsers: the real page, the real server code over a made-up database, and a made-up MFL. Chromium at 1440 and WebKit with iPhone
// emulation at 375. Emulation is not a real iPhone or real Safari, and no browser here offers to save a password: Keith checks both himself.
// Then every kind of window against the test strip at the top of the page, which must never cover one.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadTools, runAxe } from './harness.mjs';
import { season } from './sample_league.mjs';
import { doorSite, worker, signInEnv } from './door_site.mjs';
import { fakeMfl, isMfl, OWNER, SECOND, STRANGER } from '../lib/sign_in_world.mjs';
const tools = loadTools(), relay = await worker(), SHOTS = process.env.UPS_SIGN_IN_SHOTS;

async function site(engine, options, steps) {
  const { s } = season(), { db, env } = signInEnv(), M = fakeMfl(), secure = engine === 'webkit', server = doorSite(s, { relay, env, secure }), real = globalThis.fetch, errors = [], asked = [], said = []; let browser;
  globalThis.fetch = async (address, init) => { if (isMfl(address)) return M.answer(address, init); const u = new URL(address), p = [OWNER, SECOND].find((x) => x.id === u.searchParams.get('MFL_USER_ID')); return Response.json(u.pathname === '/api/me' && p ? { ok: true, configured: true, franchise_id: p.fid, is_commish: false } : { ok: false }, { status: u.pathname === '/api/me' ? 200 : 404 }); };
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `${secure ? 'https://localhost' : 'http://127.0.0.1'}:${server.address().port}`;
  try {
    browser = await tools.pw[engine].launch(); const context = await browser.newContext({ ignoreHTTPSErrors: true, ...options });
    const open = async (at = '/') => {
      const page = await context.newPage(); page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => said.push(m.text())); page.on('request', (r) => asked.push([r.method(), r.url()]));
      await page.goto(base + at); await page.waitForFunction(() => window.__upsReady);
      const T = { page, dialog: page.locator('.udlg'), state: () => page.evaluate(async () => { const s = (await import('/js/components/kit/act.js')).session(); return [s.state, s.fid]; }), is: async (state) => { for (let i = 0; ; i++) { const [now] = await T.state(); if (now === state) return; assert.ok(i < 100, `${now}, not ${state}`); await page.waitForTimeout(50); } },
        form: async () => { await page.locator('#ups-bar [data-key="signin"]').click(); await T.dialog.waitFor(); }, fill: async (p) => { await page.locator('#signin-name').fill(p.username); await page.locator('#signin-password').fill(p.password); }, go: () => T.dialog.getByRole('button', { name: 'Sign in', exact: true }).click(), alert: T0(page),
        signOut: async () => { await page.locator('#ups-bar [data-key="acct"]').click(); await page.locator('.acm').getByRole('button', { name: 'Sign out' }).click(); }, axe: async (why) => assert.deepEqual(await runAxe(page, tools.axeSource), [], why), shot: async (n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${n}.png`) }); } };
      return T;
    };
    await steps({ open, context, M, db, base, asked }); assert.deepEqual(errors, []);
    // nothing secret in an address, a message or anything the browser lets page code read
    const cookies = await context.cookies(), secrets = [OWNER.password, OWNER.id, SECOND.password, SECOND.id, STRANGER.id, ...cookies.map((c) => c.value.split('.')[1] ?? c.value)].filter((v) => v.length > 3), held = [];
    for (const p of context.pages()) held.push(p.url(), await p.content(), await p.evaluate(async () => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie, window.name, history.state, await indexedDB.databases?.(), await caches?.keys?.(), window.__upsAnnouncements])));
    const all = [...held, ...said, ...asked.map(([, u]) => u)].join('\n'); for (const v of secrets) for (const form of [v, encodeURIComponent(v)]) assert.ok(!all.includes(form), 'a secret got out: ' + v.slice(0, 6));
  } finally { await browser?.close(); await new Promise((r) => { server.close(r); server.closeAllConnections(); }); globalThis.fetch = real; }
}
const T0 = (page) => page.locator('.signin-said');

for (const [engine, name, options] of [['chromium', 'Chromium, 1440', { viewport: { width: 1440, height: 900 } }], ['webkit', 'WebKit as an iPhone, 375', { ...tools?.pw.devices['iPhone 13'], viewport: { width: 375, height: 667 } }]]) {
  test(`${name}: the form, every answer it can give, staying signed in, and signing out`, { skip: !tools }, () => site(engine, options, async ({ open, context, M, asked }) => {
    const A = await open(), { page, dialog } = A; await A.is('signed_out'); await A.form(); await A.axe('the form'); await A.shot(engine + '-form');
    // what a password manager looks for: one real form, its two named fields and its own submit button; and nothing that gets in the way of typing or pasting
    const F = await page.evaluate(() => { const f = document.querySelector('form.signin'), [n, p] = f.querySelectorAll('input'); return { inputs: f.querySelectorAll('input').length, submit: f.querySelector('[type=submit]').textContent, n: [n.type, n.name, n.autocomplete, n.getAttribute('autocapitalize')], p: [p.type, p.name, p.autocomplete], size: [n, p].map((x) => parseFloat(getComputedStyle(x).fontSize)), labels: [n, p].map((x) => x.labels[0].textContent), at: document.activeElement.id, method: f.method }; });
    assert.deepEqual([F.inputs, F.submit, F.n, F.p, F.at, F.method], [2, 'Sign in', ['text', 'username', 'username', 'none'], ['password', 'password', 'current-password'], 'signin-name', 'post']); assert.deepEqual(F.labels, ['MFL username or email address', 'MFL password']);
    if (engine === 'webkit') { assert.ok(F.size.every((x) => x >= 16), 'Safari zooms in on smaller fields'); assert.ok(await page.evaluate(() => [...document.querySelectorAll('.signin button, .signin input')].every((b) => b.getBoundingClientRect().height >= 43.5))); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); }
    // nothing typed
    await A.go(); assert.match(await A.alert.innerText(), /Enter your MFL username/); await page.locator('#signin-name').fill('x'); await page.locator('#signin-name').press('Enter'); assert.match(await A.alert.innerText(), /Enter your MFL password/); assert.equal(M.asked.length, 0);
    // wrong, then no team, then MFL down: one plain line each, still signed out
    await A.fill({ ...OWNER, password: 'nope' }); await A.go(); await A.alert.getByText('MFL didn’t accept that username and password.').waitFor(); assert.equal(await page.locator('#signin-password').inputValue(), ''); assert.equal(await page.locator('#signin-name').inputValue(), OWNER.username); assert.equal(await page.evaluate(() => document.activeElement.id), 'signin-password'); await A.axe('refused'); await A.shot(engine + '-wrong');
    await A.fill(STRANGER); await A.go(); await A.alert.getByText('has no team in UPS').waitFor(); M.odd = () => new Response('no', { status: 401 }); await A.fill(OWNER); await A.go(); await A.alert.getByText('MFL didn’t sign you in. Check your username and password.').waitFor(); M.odd = null; M.down = true; await A.fill(OWNER); await A.go(); await A.alert.getByText('MFL isn’t answering').waitFor(); M.down = false; assert.equal(await page.locator('#signin-password').inputValue(), OWNER.password, 'kept, to try again'); assert.equal((await A.state())[0], 'signed_out');
    // shown while typing, hidden again before it goes
    await dialog.getByRole('button', { name: 'Show password' }).click(); assert.equal(await page.locator('#signin-password').getAttribute('type'), 'text'); await page.locator('#signin-password').press('Enter'); await dialog.waitFor({ state: 'detached' }); assert.deepEqual(await A.state(), ['signed_in', '0008']); await A.shot(engine + '-in');
    const [c] = await context.cookies(); assert.deepEqual([c.name, c.httpOnly, c.secure, c.sameSite, c.path], ['__Host-ups_session', true, true, 'Strict', '/']); assert.ok(c.expires - Date.now() / 1000 > 179 * 86400); assert.ok(asked.filter(([m]) => m !== 'GET').every(([, u]) => /\/live\/session$/.test(u)));
    // closed and opened again, and a second tab; signed out in one, the other lets go by itself
    await page.close(); const B = await open(), C = await open(); await B.is('signed_in'); await C.is('signed_in'); await B.signOut(); await B.is('signed_out'); await C.is('signed_out'); assert.equal((await context.cookies()).length, 0);
    // somebody else, on the same browser: both tabs are theirs
    await C.form(); await C.fill(SECOND); await C.go(); await C.is('signed_in'); await B.is('signed_in'); assert.deepEqual(await B.state(), ['signed_in', '0002']);
    // a sign-out the site couldn't do is not called one
    await B.page.route('**/live/session/end', (r) => r.abort()); await B.signOut(); await B.page.getByText('You’re still signed in').first().waitFor(); assert.equal((await B.state())[0], 'signed_in'); await B.page.unroute('**/live/session/end');
    // MFL no longer accepts it: said on the way in, with the form ready
    M.revoked.add(SECOND.id); const real = Date.now; let later = 13 * 3600000; Date.now = () => real() + later; try { await B.page.reload(); await B.page.waitForFunction(() => window.__upsReady); await B.is('check_failed'); await B.page.getByText('Couldn’t check your sign-in', { exact: true }).first().waitFor(); assert.equal(await B.page.getByText('Not signed in', { exact: true }).count(), 0, 'not known, so not said'); assert.equal((await context.cookies()).length, 1); await B.shot(engine + '-couldnt-check');
      later += 5 * 60000; await B.page.reload(); await B.page.waitForFunction(() => window.__upsReady); await B.is('ended'); await B.form(); assert.match(await B.alert.innerText(), /Your sign-in has ended\. Sign in again\./); await B.shot(engine + '-ended'); } finally { Date.now = real; }
  }));
}

test('the password never waits in the page: too many tries stop it, and Escape or Cancel leaves nothing behind', { skip: !tools }, () => site('chromium', { viewport: { width: 1024, height: 800 } }, async ({ open, M }) => {
  const A = await open(); await A.is('signed_out'); await A.form(); for (let i = 0; i < 8; i++) { await A.fill({ ...OWNER, password: 'bad' + i }); await A.go(); await A.alert.getByText('didn’t accept').waitFor(); await A.page.waitForFunction(() => !document.querySelector('#signin-password').value); }
  const n = M.asked.length; await A.fill(OWNER); await A.go(); await A.alert.getByText('Too many tries. Wait 15 minutes').waitFor(); assert.equal(M.asked.length, n); await A.page.keyboard.press('Escape'); await A.dialog.waitFor({ state: 'detached' });
  await A.form(); assert.equal(await A.page.locator('#signin-password').inputValue(), ''); await A.dialog.getByRole('button', { name: 'Cancel' }).click(); await A.dialog.waitFor({ state: 'detached' });
}));

// U10: the strip said "test site" over the top of open windows, and on a phone it covered their titles and Close buttons
for (const width of [1440, 1024, 375, 320]) test(`${width}: no window is under the test strip, at the top or scrolled, and it follows the strip when that grows`, { skip: !tools }, () => site('chromium', { viewport: { width, height: width < 600 ? 667 : 800 } }, async ({ open }) => {
  const A = await open(), { page } = A; await A.is('signed_out');
  const clear = async (what) => { const r = await page.evaluate(async () => {
    const strip = document.querySelector('.utier').getBoundingClientRect(), layer = document.querySelector('.udlg-layer'), box = layer.querySelector('.udlg'), out = []; layer.scrollTop = 0; const seen = () => { const head = box.querySelector('.udlg-h, h2, h3').getBoundingClientRect(); return [box.getBoundingClientRect().top, head.top, head.left + 8]; };
    const [top, headTop, x] = seen(); out.push(['box starts below', top >= strip.bottom - 0.5], ['its title can be seen', layer.contains(document.elementFromPoint(x, headTop + 6))], ['the strip can be seen', !layer.contains(document.elementFromPoint(innerWidth / 2, strip.bottom - 4))], ['the layer starts at the strip', Math.abs(layer.getBoundingClientRect().top - strip.bottom) <= 1], ['and ends with the window', Math.abs(layer.getBoundingClientRect().bottom - innerHeight) <= 1]);
    layer.scrollTop = 1e6; await new Promise((r) => requestAnimationFrame(r)); const last = [...box.querySelectorAll('button')].filter((b) => b.offsetParent).at(-1)?.getBoundingClientRect(); if (last) out.push(['the last button can be reached', last.bottom <= innerHeight + 1 && last.top >= strip.bottom]); layer.scrollTop = 0; return out.filter(([, ok]) => !ok).map(([w]) => w); }); assert.deepEqual(r, [], `${what}, ${width}`); };
  await A.form(); await clear('sign-in'); await A.shot('u10-signin-' + width); await page.keyboard.press('Escape');
  // each kind of window this site has, tall and short, by the classes that place it
  for (const [name, layerClass, boxClass] of [['plain', '', ''], ['large', '', 'lg'], ['saved plans', '', 'saved-window'], ['player sheet', 'player-sheet-layer', 'player-real'], ['bid sheet', 'au-bid-layer', ''], ['auction sheet', 'ar-sheet-layer', ''], ['game window', '', 'gd-window'], ['player window', '', 'pp-window'], ['draft window', '', 'dm-window']]) for (const lines of [2, 60]) {
    await page.evaluate(async ([l, b, n]) => { const { openDialog } = await import('/js/components/dialog/dialog.js'), d = openDialog({ title: 'A window', body: Array.from({ length: n }, (_, i) => { const p = document.createElement('p'); p.textContent = 'Line ' + i; return p; }), actions: [{ label: 'Close', reason: 'cancel' }] }); if (l) d.layer.classList.add(l); if (b) d.layer.querySelector('.udlg').classList.add(b); window.__d = d; }, [layerClass, boxClass, lines]);
    if (boxClass !== 'pp-window') await clear(`${name}, ${lines} lines`); else assert.ok(await page.evaluate(() => { document.querySelector('.udlg-layer').scrollTop = 0; return document.querySelector('.udlg').getBoundingClientRect().top >= document.querySelector('.utier').getBoundingClientRect().bottom - 0.5; }), name); await page.evaluate(() => window.__d.close()); await page.waitForTimeout(20);
  }
  await A.form(); await page.evaluate(() => { document.querySelector('.utier').append(Object.assign(document.createElement('span'), { textContent: 'more words '.repeat(60) })); }); await page.waitForTimeout(100); await clear('after the strip grew');
  // the strip goes up with the page: a window opened further down starts at the top of the screen, and moves with the strip if the page does
  await page.keyboard.press('Escape'); const at = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r([Math.ceil(Math.max(0, document.querySelector('.utier').getBoundingClientRect().bottom)), document.querySelector('.udlg-layer').getBoundingClientRect().top])))));
  await page.evaluate(async () => { document.body.append(Object.assign(document.createElement('div'), { id: 'tall' })); const s = new CSSStyleSheet(); s.replaceSync('#tall{height:3000px}'); document.adoptedStyleSheets = [...document.adoptedStyleSheets, s]; scrollTo(0, 2500); const { openDialog } = await import('/js/components/dialog/dialog.js'); openDialog({ title: 'A window', body: document.createElement('p') }); });
  assert.deepEqual(await at(), [0, 0], 'no gap above a window on a page scrolled down'); await page.evaluate(() => scrollTo(0, 0)); const back = await at(); assert.ok(back[0] > 0); assert.equal(back[1], back[0], 'and back up, below the strip');
}));
