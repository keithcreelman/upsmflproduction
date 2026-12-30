// An owner's own things on their account, in a real browser: the real page, the shipped connection and the shipped relay (each with its one switch turned on
// in memory, in this test only) and a made-up league server on this computer that answers by the real one's rules (tests/lib/fake_account.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadTools, runAxe } from './harness.mjs';
import { simLeague, simSite, SIGN_IN, ME, signInAs } from './sim_league.mjs';
import { fakeAccount } from '../lib/fake_account.mjs';
import { APP } from '../lib/files.mjs';
import { worker } from './door_site.mjs';
import { signedIn, OWNER } from '../lib/sign_in_world.mjs';
const tools = loadTools(), read = fs.readFileSync(path.join(APP, 'hosted-live/read_relay.js'), 'utf8'), on = read.replace('const SAVED_ITEMS_ENABLED = false;', 'const SAVED_ITEMS_ENABLED = true;');
const relay = await worker(() => on), IN = await signedIn(relay, [OWNER]), SHOTS = process.env.UPS_SAVED_SHOTS;

async function site(steps, { enabled = true } = {}) {
  const L = simLeague(), account = fakeAccount({ people: { [SIGN_IN]: ME }, clock: () => L.now + 60000 }), real = globalThis.fetch; if (enabled) L.patch['/js/live/saved_switch.js'] = [['SAVED_ITEMS_ENABLED = false', 'SAVED_ITEMS_ENABLED = true']];
  globalThis.fetch = async (address, o = {}) => {   // what the relay asks the league server
    const u = new URL(address); if (!/^\/api\/(read\/saved|saved\/)/.test(u.pathname)) return real(address, o); const q = Object.fromEntries(u.searchParams), out = account.answer(o.method ?? 'GET', u.pathname, q, q.MFL_USER_ID, o.body ? JSON.parse(typeof o.body === 'string' ? o.body : Buffer.from(o.body).toString()) : null);
    if (!out) throw Error('no answer'); return new Response(JSON.stringify(out[1]), { status: out[0], headers: { 'content-type': 'application/json' } });
  };
  L.live = async (req, res) => {
    const parts = []; for await (const c of req) parts.push(c); const body = Buffer.concat(parts), u = new URL('http://sim' + req.url.slice(5));
    if (/saved/.test(u.pathname)) { const h = new Headers(); for (const [k, v] of Object.entries(req.headers)) h.set(k, String(v)); if (req.headers['x-ups-viewer'] === encodeURIComponent(SIGN_IN)) for (const [k, v] of Object.entries(IN.held[0])) h.set(k, v);   // this browser's made-up cookie stands for the real one
      const r = await relay.fetch(new Request('http://' + req.headers.host + req.url, { method: req.method, headers: h, ...(body.length ? { body } : {}) }), IN.env); res.writeHead(r.status, Object.fromEntries(r.headers)); return res.end(Buffer.from(await r.arrayBuffer())); }
    const who = req.headers['x-ups-viewer']; if (who) u.searchParams.set('MFL_USER_ID', decodeURIComponent(who)); const out = await L.answer(req.method, u, null); if (!out) { res.writeHead(502); return res.end(); } res.writeHead(out[0], { 'content-type': 'application/json', ...out[2] }); return res.end(JSON.stringify(out[1]));
  };
  const server = simSite(L); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port, errors = []; let browser;
  /** Another device: its own browser storage. */
  const device = async ({ width = 1440, height = 1000, colorScheme = 'dark' } = {}) => {
    const page = await (await browser.newContext({ viewport: { width, height }, colorScheme, acceptDownloads: true })).newPage(); page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(e.message)); await page.clock.install({ time: L.now });
    const D = { page, main: page.locator('main'), dialog: page.locator('.udlg'), to: async (route) => { await page.evaluate((r) => { location.hash = '#/' + r; }, route); await page.waitForTimeout(300); }, signIn: async () => { await signInAs(page, base, SIGN_IN); await page.waitForFunction(() => /updated \d/.test(document.querySelector('#ups-ribbon')?.textContent)); },
      plan: (fn) => page.evaluate(`Promise.all([import('/js/data/plans.js'), import('/js/core/store.js')]).then(([{ planBook }, { store }]) => (${fn})(planBook(store, '${ME}', 2027)))`),
      /** Waits until everything here is on the account, by the page's own word. */
      saved: async () => { for (let i = 0; ; i++) { if (await page.evaluate(async () => { const x = (await import('/js/components/kit/saved.js')).savedAccount(); return x.status().state === 'saved' && !x.busy; })) return; assert.ok(i < 100, 'not saved in time'); await page.waitForTimeout(100); } },
      shot: async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); }, axe: async () => assert.deepEqual(await runAxe(page, tools.axeSource), []), look: () => page.evaluate(async () => { await (await import('/js/components/kit/saved.js')).savedAccount().look(); }),
      fits: async (what) => { const [w, small, low] = await page.evaluate((phone) => { const scope = document.querySelector('.udlg') ?? document.querySelector('#set-account'), all = [...scope.querySelectorAll('*')].filter((n) => n.offsetParent); return [document.documentElement.scrollWidth - innerWidth, all.filter((n) => parseFloat(getComputedStyle(n).fontSize) < 12).length, phone ? all.filter((n) => n.matches('button,input') && n.getBoundingClientRect().height < 43.5).map((n) => n.textContent) : []]; }, width < 600); assert.ok(w <= 0, `${what}: sideways by ${w}`); assert.equal(small, 0, what); if (await page.locator('.udlg').count()) assert.ok(await page.evaluate(() => { const r = document.querySelector('.udlg h2').getBoundingClientRect(); return document.elementFromPoint(r.left + 2, r.top + 2)?.closest('.udlg') && document.querySelector('.udlg').getBoundingClientRect().top >= document.querySelector('.utier').getBoundingClientRect().bottom; }), `${what}: the title is covered`); assert.deepEqual(low, [], what); } };
    return D;
  };
  try { browser = await tools.pw.chromium.launch(); await steps({ L, account, device }); assert.deepEqual(errors, []); } finally { await browser?.close(); await new Promise((r) => server.close(r)); globalThis.fetch = real; }
}
const cut = (book) => { book.rename('Spring'); book.setMoves([{ k: 'cut', id: '502' }]); };
const names = (account) => [...account.rows.values()].map((r) => r.name || r.kind).sort();

test('Saved to an account: the first copy, then a second device, a change on both, an answer that never comes, a scenario, a file, and deleting', { skip: !tools }, () => site(async ({ account, device }) => {
  // before a sign-in it says this browser; the first sign-in offers once, and nothing goes before a yes
  const a = await device(); await a.signIn(); await a.dialog.waitFor({ state: 'detached' }).catch(() => {}); await a.to('front-office/decisions-and-cap-plan'); await a.plan(cut); await a.to('front-office/decisions-and-cap-plan/moves'); await a.main.getByText('Saved to your account.').first().waitFor();
  assert.deepEqual(names(account).filter((n) => n === 'Spring'), ['Spring']); await a.shot('plan-saved-1440');

  // a scenario saved the way an owner saves it
  await a.to('front-office/decisions-and-cap-plan/saved'); await a.page.getByRole('button', { name: 'Save a version of “Spring”' }).click(); await a.page.locator('#fo-scenario-name').fill('Before the draft'); await a.page.keyboard.press('Enter'); await a.page.waitForTimeout(200);
  await a.saved(); assert.ok(names(account).includes('Before the draft'));

  // the second device already has a plan of its own: it is offered, and closing the window changes nothing
  const b = await device(); await b.page.goto('about:blank'); await b.signIn(); await b.main.waitFor(); await b.to('front-office/decisions-and-cap-plan/saved'); await b.main.getByText('Before the draft').first().waitFor();
  const text = await b.main.innerText(); assert.match(text, /Not a current plan/); assert.match(text, /Not checked since/); assert.equal(await b.plan((book) => book.plans.length), 1, 'the scenario made no plan by itself');
  await b.main.getByRole('button', { name: 'Before the draft', exact: true }).click(); await b.main.getByText('Saved, never changes').waitFor(); await b.main.getByRole('button', { name: 'Check against today' }).click(); await b.main.getByText('Checked against today').first().waitFor();

  // changed on both: both are shown, neither is replaced
  await b.plan((book) => book.setMoves([{ k: 'cut', id: '503' }])); await b.saved();
  await a.to('front-office/decisions-and-cap-plan'); await a.plan((book) => book.setMoves([{ k: 'cut', id: '504' }])); await a.main.getByText('You need to choose').first().waitFor(); assert.doesNotMatch(await a.main.innerText(), /Saved to your account\./); await a.shot('choose-1440');
  const see = a.main.getByRole('button', { name: 'See both: “Spring”' }).first(); await see.focus(); await a.page.keyboard.press('Enter'); await a.dialog.waitFor(); assert.match(await a.dialog.innerText(), /In this browser[\s\S]*Changed[\s\S]*On your account[\s\S]*Changed/); assert.doesNotMatch(await a.dialog.innerText(), /not known/); await a.axe(); await a.shot('both-1440');
  await a.page.keyboard.press('Escape'); assert.ok(await see.evaluate((n) => n === document.activeElement), 'focus goes back'); assert.equal((await a.plan((book) => book.plans.length)), 1, 'closing it decides nothing');
  await see.click(); await a.dialog.getByRole('button', { name: 'Keep mine as a new copy' }).click(); await a.to('front-office/decisions-and-cap-plan/moves'); await a.main.getByText('Saved to your account.').first().waitFor(); assert.deepEqual(await a.plan((book) => Object.fromEntries(book.plans.map((p) => [p.n, p.moves[0].id]))), { Spring: '503', 'Spring, this device': '504' });

  // an answer that never comes is never called saved
  account.lose = 1; await a.plan((book) => book.setMoves([{ k: 'cut', id: '505' }])); await a.main.getByText(/couldn’t confirm it was saved/).first().waitFor(); assert.doesNotMatch(await a.main.innerText(), /Saved to your account\./); await a.shot('unconfirmed-1440'); await a.main.getByRole('button', { name: 'Check again' }).first().click(); await a.main.getByText('Saved to your account.').first().waitFor();

  // out of reach: it says so and keeps working
  account.down = true; await a.look(); await a.plan((book) => book.setMoves([{ k: 'cut', id: '506' }])); await a.main.getByText(/can’t be reached right now/).first().waitFor(); account.down = false; await a.look(); await a.main.getByText('Saved to your account.').first().waitFor();

  // Settings: a file, one deleted, then everything
  await a.to('settings'); const card = a.page.locator('#set-account'); await card.getByText('Everything is saved to your account').waitFor(); await a.axe(); await a.fits('settings'); await a.shot('settings-1440');
  const [file] = await Promise.all([a.page.waitForEvent('download'), card.getByRole('button', { name: 'Save a file' }).click()]); const kept = JSON.parse(fs.readFileSync(await file.path(), 'utf8')); assert.equal(kept.from, 'account'); assert.deepEqual(kept.items.filter((i) => i.kind === 'plan').map((i) => i.name).sort(), ['Spring', 'Spring, this device']); assert.ok(!JSON.stringify(kept).includes(SIGN_IN));
  await card.getByRole('button', { name: 'Delete Spring, this device' }).click(); await a.dialog.getByRole('button', { name: 'Delete', exact: true }).click(); await a.dialog.waitFor({ state: 'detached' }); assert.ok(!names(account).includes('Spring, this device')); assert.deepEqual(await a.plan((book) => book.plans.map((p) => p.n)), ['Spring']);
  await card.getByRole('button', { name: 'Delete everything on my account' }).click(); await a.dialog.getByRole('button', { name: 'Delete everything' }).click(); await a.dialog.getByText('Type delete first.').waitFor(); assert.ok(account.rows.size > 0); await a.axe(); await a.shot('delete-all-1440');
  await a.page.keyboard.type('delete'); await a.dialog.getByRole('button', { name: 'Delete everything' }).click(); await a.dialog.waitFor({ state: 'detached' }); assert.equal(account.rows.size, 0); await card.getByText('Saved in this browser only.').waitFor(); assert.deepEqual(await a.plan((book) => book.plans.map((p) => p.n)), ['Spring']); await a.page.waitForTimeout(2500); assert.equal(account.rows.size, 0, 'nothing is put back');
}));

for (const [width, colorScheme] of [[1440, 'light'], [375, 'dark'], [320, 'light']]) test(`Saved to an account at ${width} in ${colorScheme}: the offer, the choice and Settings fit, by keyboard, with no axe findings`, { skip: !tools }, () => site(async ({ account, device }) => {
  const a = await device({ width, height: 800, colorScheme }); await a.page.addInitScript(([k, v]) => { if (!sessionStorage.getItem('made')) { sessionStorage.setItem('made', '1'); localStorage.setItem(k, v); } }, ['ups2.f0.plans.' + ME + '.2027', JSON.stringify({ v: 1, cur: 'p1', list: [{ id: 'p1', n: 'Spring', moves: [{ k: 'cut', id: '502' }], pk: {}, buys: [], cap: {} }], saved: [], checks: [] })]);
  await a.signIn(); await a.dialog.waitFor(); assert.match(await a.dialog.innerText(), /This browser has 1 plan\. Copy it to your account, and it’ll[\s\S]*Nothing is removed from this browser/); assert.equal(account.log.filter((x) => x.method === 'POST').length, 0); await a.fits('offer'); await a.axe(); await a.shot(`offer-${width}`);
  const copy = a.dialog.getByRole('button', { name: 'Copy to my account' }); for (let i = 0; i < 6 && !(await copy.evaluate((n) => n === document.activeElement)); i++) await a.page.keyboard.press('Tab'); assert.ok(await copy.evaluate((n) => n === document.activeElement)); await a.page.keyboard.press('Enter');
  await a.to('settings'); const card = a.page.locator('#set-account'); await card.getByText('Everything is saved to your account').waitFor(); assert.deepEqual(names(account), ['Spring']); await a.fits('settings'); await a.axe(); await card.scrollIntoViewIfNeeded(); await a.shot(`settings-${width}`);
  const row = [...account.rows.values()][0]; row.version += 5; row.name = 'Spring on the phone'; await a.plan((book) => book.rename('Spring at home')); await card.getByRole('button', { name: /^See both/ }).click(); await a.fits('both'); await a.axe(); await a.shot(`both-${width}`); await a.dialog.getByRole('button', { name: 'Open the other one' }).click(); await card.getByText('Everything is saved to your account').waitFor(); assert.deepEqual(await a.plan((book) => book.plans.map((p) => p.n)), ['Spring on the phone']);
  await card.getByRole('button', { name: 'Delete everything on my account' }).click(); await a.fits('delete everything'); await a.shot(`delete-all-${width}`);
}));

test('Saved to an account, switched off as shipped: no card, no offer, nothing asked, and every line says this browser', { skip: !tools }, () => site(async ({ account, device }) => {
  const a = await device(); await a.signIn(); await a.to('front-office/decisions-and-cap-plan'); await a.plan(cut); await a.to('front-office/decisions-and-cap-plan/moves'); await a.main.getByText('Saved in this browser. Nothing here is sent.').first().waitFor(); await a.to('settings'); assert.equal(await a.page.locator('#set-account').count(), 0); assert.match(await a.main.innerText(), /Kept in this browser only/); await a.page.waitForTimeout(2000); assert.equal(account.log.length, 0); assert.equal(await a.dialog.count(), 0);
}, { enabled: false }));
