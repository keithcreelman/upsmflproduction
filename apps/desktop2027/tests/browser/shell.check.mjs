// The shell and Home in a real browser on a made-up league: who the header says you are, what a page says about somebody else's team, and Home by time of year.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools, runAxe, THEMES } from './harness.mjs';
import { simLeague, simSite, SIGN_IN, ME, OTHER } from './sim_league.mjs';
const tools = loadTools(), CM = 'commish/value==', open = new Set(), SECRET = 'Secret plan one';
async function visit(browser, { signIn = '', theme = 'dark', width = 1440, height = 900, change = () => {}, at = '', stored = {} } = {}) {
  const L = simLeague(); L.off = true; L.people = { [CM]: { ok: true, configured: true, franchise_id: ME, franchise_name: 'x', is_commish: true } }; change(L);
  const server = simSite(L); await new Promise((r) => server.listen(0, '127.0.0.1', r)); open.add(server); const base = `http://127.0.0.1:${server.address().port}`;
  const context = await browser.newContext({ viewport: { width, height } }), page = await context.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.setDefaultTimeout(8000); await page.clock.setSystemTime(L.now);
  await page.addInitScript(([t, stored]) => { if (window.name === 'made') return; window.name = 'made'; localStorage.setItem('ups2.f0.prefs', JSON.stringify({ theme: t, pos: 'vibrant', density: 'comfortable', motion: 'system' })); for (const [k, v] of Object.entries(stored)) localStorage.setItem('ups2.f0.' + k, JSON.stringify(v)); }, [theme, stored]);
  const go = async (hash) => { await page.goto(`${base}/${hash}`); await page.waitForFunction(() => window.__upsReady && /updated \d/.test(document.querySelector('#ups-ribbon')?.textContent)); };
  await go(signIn ? `#MFL_USER_ID=${encodeURIComponent(signIn)}` : at);
  const D = { L, page, base, go, band: page.locator('#ups-band'), header: page.locator('#ups-bar'), main: page.locator('#ups-main'), key: (k) => page.locator(`#ups-bar [data-key="${k}"]`),
    to: async (r) => { await page.evaluate((x) => { location.hash = '#/' + x; }, r); await page.waitForTimeout(120); },
    look: async (id) => { await page.evaluate(async (x) => (await import('/js/core/app_state.js')).setFranchise(x), id); await page.waitForTimeout(100); },
    axe: async (why) => assert.deepEqual(await runAxe(page, tools.axeSource), [], why), fits: async (why) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll ' + (why ?? '')),
    end: async () => { assert.deepEqual(errors, []); assert.deepEqual(L.posts, [], 'nothing was sent'); await context.close(); } };
  return D;
}
const cases = {
  'signed out, Home is the league’s: no team is called yours, and the header has only the way in': async (b) => {
    for (const [width, theme] of [[1440, 'dark'], [1280, 'light'], [375, 'light'], [320, 'hc']]) {
      // a team left in this browser by an earlier version, or by whoever signed in before, is not a choice
      const D = await visit(b, { width, theme, stored: { viewingAs: ME } }), text = await D.main.innerText();
      assert.doesNotMatch(text.replace(/Sign in to see your team|You’ll return to the page you asked for\./g, ''), /\b(my|your|yours|you)\b/i); assert.match(text, /Never shown signed out: Alerts, bids, offers/); assert.match(text, /This page never guesses whose team this is/);
      assert.match(text, /You’ll return to the page you asked for/); assert.equal(await D.page.locator('.h-records tbody tr').count(), 12);
      for (const k of ['alerts', 'acct', 'cm']) assert.equal(await D.key(k).count(), 0, k); assert.equal(await D.page.locator('.ush-nav').count(), 0); assert.equal(await D.key('signin').innerText(), 'Sign in'); assert.equal(await D.band.innerText(), '');
      assert.equal(await D.page.locator('#home-alerts').count(), 0); assert.doesNotMatch(await D.page.locator('body').innerText(), /Real Deal Creel, account menu/);
      await D.fits(width); await D.axe(theme + width); await D.end();
    }
  },
  'signed out, a page about a team says which team it shows and that nobody is signed in': async (b) => {
    const D = await visit(b, { at: '#/front-office' }); assert.match(await D.band.innerText(), /You’re not signed in\. This page shows\s+(?:\S+\s+)*as the whole league can see it/); await D.axe('band');
    await D.to('statistics'); assert.equal(await D.band.innerText(), ''); await D.to('home');
    // choosing one is still possible, is said on every page, and brings the pages back
    await D.page.getByRole('button', { name: 'Look at a team' }).click(); await D.page.locator('.udlg').getByText('Hawks', { exact: true }).click(); await D.page.getByRole('button', { name: 'View this team' }).click();
    assert.match(await D.band.innerText(), /Viewing as\s+(?:\S+\s+)*Hawks/); assert.equal(await D.page.locator('.ush-nav a').count(), 9); assert.equal(await D.key('acct').count(), 0); assert.doesNotMatch(await D.main.innerText(), /\bmy (team|snapshot|path|matchups|starters)\b/i);
    await D.band.getByRole('button', { name: 'Stop viewing' }).click(); assert.equal(await D.band.innerText(), ''); assert.match(await D.main.innerText(), /This page never guesses/); await D.go('#/home'); await D.page.reload(); await D.page.waitForFunction(() => window.__upsReady); assert.equal(await D.band.innerText(), '', 'not remembered for the next visit'); await D.end();
  },
  'signing in returns to the page that was asked for, once': async (b) => {
    const D = await visit(b, { at: '#/market' }); await D.key('signin').click(); assert.match(await D.page.locator('.udlg').innerText(), /Sign in with MFL/); await D.page.keyboard.press('Escape');
    await D.go(`?again#MFL_USER_ID=${encodeURIComponent(SIGN_IN)}`); await D.page.waitForFunction(() => location.hash === '#/market'); assert.match(await D.key('acct').innerText(), /Real Deal Creel/);
    await D.go(`?third#MFL_USER_ID=${encodeURIComponent(SIGN_IN)}`); await D.page.waitForTimeout(300); assert.ok(/^(#\/home)?$/.test(await D.page.evaluate(() => location.hash)), 'only once'); await D.end();
  },
  'looking at another team: the header stays yours, a band says whose page it is, and nothing private to that owner is there': async (b) => {
    for (const [signIn, theme, width] of [[CM, 'dark', 1440], [CM, 'light', 375], [SIGN_IN, 'hc', 1440]]) {
      const D = await visit(b, { signIn, theme, width, change: (L) => { L.starters = L.starters.slice(0, 5); } });
      const mine = await D.key('alerts').getAttribute('aria-label'); assert.match(mine, /action/); assert.match(await D.page.locator('#home-alerts').innerText(), /Action required/);
      await D.page.evaluate(([id, s]) => { localStorage.setItem('ups2.f0.plans.' + id + '.2027', JSON.stringify({ v: 2, list: [{ id: 'a', n: s, moves: [] }], saved: [], checks: [], cur: 'a' })); localStorage.setItem('ups2.f0.auctionplan.' + id, JSON.stringify({ 101: { target: 77123, note: s } })); }, [OTHER, SECRET]);
      await D.look(OTHER);
      assert.match(await D.key('acct').getAttribute('class'), /ush-acct/); assert.match(await D.key('acct').textContent(), /Real Deal Creel/); assert.equal(await D.key('alerts').getAttribute('aria-label'), mine, 'the count stays the reader’s own'); assert.equal(await D.key('cm').count(), signIn === CM ? 1 : 0);
      for (const p of ['home', 'front-office/roster-and-contracts', 'front-office/cap-plan', 'market', 'auctions', 'rookie-draft', 'game-day/lineup', 'league', 'settings']) {
        await D.to(p); assert.match(await D.band.innerText(), /Viewing as\s+(?:\S+\s+)*CBP\s+Read-only/, p); const html = await D.page.evaluate(() => document.body.outerHTML); assert.ok(!html.includes(SECRET) && !html.includes('77123') && !html.includes('77,123'), p); await D.fits(p);
      }
      await D.to('home'); const text = await D.main.innerText(); assert.doesNotMatch(text, /My bids|Trade offers|Action required|\bMy (team|snapshot|path|matchups|starters|latest)\b/); assert.match(text, /private to its owner, so it isn’t shown here/);
      await D.band.getByText('What isn’t shown').click(); assert.match(await D.band.innerText(), /pending blind bids, and how many/i); await D.axe(theme);
      await D.band.getByRole('button', { name: 'Stop viewing' }).click(); assert.equal(await D.band.innerText(), ''); assert.match(await D.main.innerText(), /My /); await D.end();
    }
  },
};
test('Home and the shell', { skip: !tools, concurrency: 4 }, async (t) => {
  const browser = await tools.pw.chromium.launch().catch(() => tools.pw.chromium.launch({ channel: 'chrome' })); try { await Promise.all(Object.entries(cases).map(([name, run]) => t.test(name, () => run(browser)))); } finally { await browser.close(); for (const s of open) { s.close(); s.closeAllConnections(); } }
});
