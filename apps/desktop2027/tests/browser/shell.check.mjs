// The shell and Home in a real browser on a made-up league: who the header says you are, what a page says about somebody else's team, and Home by time of year.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools, runAxe, THEMES } from './harness.mjs';
import { simLeague, simSite, SIGN_IN, ME, OTHER } from './sim_league.mjs';
const tools = loadTools(), CM = 'commish/value==', open = new Set(), SECRET = 'Secret plan one';
// the league's dates for the year, typed in
const day = (season, key, start, time = null) => ({ season, key, basis: 'recorded', start, end: null, time }), DATES = [day(2026, 'contractDeadline', '2026-09-06'), day(2026, 'playoffs2', '2026-12-24'), day(2026, 'tradeDeadline', '2026-12-30', '20:00'), day(2026, 'finals', '2026-12-31'), day(2027, 'tagDeadline', '2027-05-27'), day(2027, 'rookieDraft', '2027-05-30'), day(2027, 'expiredRookieAuction', '2027-05-31', '06:00'), day(2027, 'cutDeadline', '2027-07-29', '12:00'), day(2027, 'freeAgentAuction', '2027-07-31', '12:00'), day(2027, 'contractDeadline', '2027-09-05')];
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
    await D.band.getByRole('button', { name: 'Stop viewing' }).click(); assert.equal(await D.band.innerText(), ''); assert.match(await D.main.innerText(), /This page never guesses/); await D.page.reload({ timeout: 20000 }); await D.page.waitForFunction(() => window.__upsReady); assert.equal(await D.band.innerText(), '', 'not remembered for the next visit'); await D.end();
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
  'Home by time of year, on the league’s own dates; the season points to a page and never moves anyone there': async (b) => {
    const year = [['2026-12-24T18:00:00Z', 'playoffs', /Week 16/], ['2026-12-30T17:00:00Z', 'deadline', /Trade deadline[\s\S]*Closes|Trade deadline/], ['2027-03-10T17:00:00Z', 'offseason', /My offseason checklist[\s\S]*Tag and extension choices[\s\S]*Optional/], ['2027-05-30T18:00:00Z', 'draft', /Rookie Draft · today[\s\S]*No pick clock and no auto-pick in UPS[\s\S]*Not available/],
      ['2027-06-01T23:30:00Z', 'era', /Expired Rookie Auction[\s\S]*window 4 of 6[\s\S]*No new high bid for 36 hours/], ['2027-08-02T23:30:00Z', 'faa', /Free Agent Auction[\s\S]*Two until your roster can fill a legal lineup[\s\S]*No new high bid for 24 hours/], ['2027-08-20T23:30:00Z', 'preseason', /Before Week 1[\s\S]*Active roster at 27 to 30/]];
    await Promise.all(year.map(async ([at, phase, says], i) => {
      const D = await visit(b, { signIn: SIGN_IN, theme: THEMES[i % THEMES.length], width: [1440, 375, 1024, 320, 1280, 768, 375][i], change: (L) => { L.now = Date.parse(at); L.snapshot.calendar = { ...L.snapshot.calendar, snapshotDate: at.slice(0, 10), rows: DATES }; } });
      assert.equal(await D.page.locator('.hsections').getAttribute('data-phase'), phase, at); assert.match(await D.page.locator('#home-lead').innerText(), says, phase); if (!['playoffs', 'deadline'].includes(phase)) assert.doesNotMatch(await D.page.locator('#home-alerts').innerText(), /empty lineup|starters? (on a bye|listed)/, 'nothing about a lineup when no week is played');
      assert.doesNotMatch(await D.main.innerText(), /undefined|NaN|\bnull\b/); await D.fits(phase); await D.axe(phase);
      // the header is drawn from the same checks on every page, not only on Home
      const label = await D.key('alerts').getAttribute('aria-label'), marks = () => D.page.locator('#ups-bar .ush-nav').innerText(), nav = await marks(); await D.to('league'); assert.equal(await D.key('alerts').getAttribute('aria-label'), label, phase); assert.equal(await marks(), nav, phase); assert.match(label, /^Alerts, /);
      assert.equal(/Open/.test(nav), ['era', 'faa'].includes(phase), phase); assert.equal(/Deadline today/.test(nav), phase === 'deadline', phase);
      if (phase === 'draft') { await D.to('rookie-draft'); const line = D.page.locator('.season-line'); assert.match(await line.innerText(), /Draft day:\s+open the Draft Room[\s\S]*You stay on Prepare/); assert.match(await D.page.evaluate(() => location.hash), /^#\/rookie-draft$/); await D.axe('line'); await line.getByRole('link').click(); await D.page.waitForFunction(() => location.hash === '#/rookie-draft/draft-room'); await line.waitFor({ state: 'detached' }); await D.to('auctions'); assert.equal(await line.count(), 0, 'only in the area it is about'); }
      if (phase === 'offseason') for (const r of ['rookie-draft', 'auctions', 'market', 'game-day']) { await D.to(r); assert.equal(await D.page.locator('.season-line').count(), 0, r); }
      await D.end();
    }));
  },
  'the section an owner puts first is above My starters, whichever it is': async (b) => {
    const D = await visit(b, { signIn: SIGN_IN });
    for (const key of ['center', 'snapshot', 'news', 'market', 'pulse']) {
      await D.page.evaluate(async (k) => (await import('/js/core/app_state.js')).setHome({ pinned: k, collapsed: [] }), key); await D.page.getByText('Prioritized by you').waitFor();
      const [first, starters] = await D.page.evaluate(() => [...document.querySelectorAll('*')].filter((n) => n.childElementCount === 0 && n.textContent === 'Prioritized by you').concat(document.querySelector('#home-starters')).map((n) => n?.getBoundingClientRect().top)); assert.ok(first < starters, `${key}: ${first} above ${starters}`);
    }
    await D.end();
  },
  'an owner’s own Home: collapse, put one first, reset; Alerts stays first and an update dismissed here is dismissed in the panel too': async (b) => {
    const D = await visit(b, { signIn: SIGN_IN, width: 1440 }), order = () => D.page.evaluate(() => [...document.querySelectorAll('.hsections section[id]')].map((e) => e.id)), panel = D.page.locator('.udlg');
    assert.equal((await order())[0], 'home-alerts');
    await D.page.getByRole('button', { name: 'Edit Home' }).click(); assert.match(await panel.innerText(), /Alerts\s+Always first · can’t be hidden/); await D.axe('edit'); await panel.getByRole('switch', { name: /Market/ }).click(); await panel.getByRole('radio', { name: 'League pulse' }).check(); await panel.getByRole('button', { name: 'Done' }).click();
    assert.match(await D.page.locator('#home-market').innerText(), /Collapsed by you · tap to open/); assert.match(await D.page.locator('#home-pulse').innerText(), /Prioritized by you/); const now = await order(); assert.equal(now[0], 'home-alerts'); assert.ok(now.indexOf('home-pulse') < now.indexOf('home-center')); await D.axe('collapsed');
    await D.page.locator('#home-market').getByRole('button').click(); assert.match(await D.page.locator('#home-market').innerText(), /Next blind-bid run/);
    await D.page.getByRole('button', { name: 'Edit Home' }).click(); await panel.getByRole('button', { name: 'Reset to default layout' }).click(); await panel.getByRole('button', { name: 'Done' }).click(); assert.doesNotMatch(await D.page.locator('#home-pulse').innerText(), /Prioritized/);
    const update = D.page.locator('#home-alerts').getByRole('button', { name: /^Dismiss: / });
    if (await update.count()) { const count = await D.key('alerts').getAttribute('aria-label'); await update.first().click(); assert.match(await D.page.locator('#home-alerts').innerText(), /1 update dismissed on this device/); assert.equal(await D.key('alerts').getAttribute('aria-label'), count, 'updates are never counted'); await D.key('alerts').click(); const pane = D.page.locator('.upop'); assert.match(await pane.innerText(), /1 update dismissed on this device/); await D.axe('panel'); await pane.getByRole('button', { name: 'Show again' }).click(); assert.equal(await update.count(), 1); }
    await D.end();
  },
};
test('Home and the shell', { skip: !tools, concurrency: 4 }, async (t) => {
  const browser = await tools.pw.chromium.launch().catch(() => tools.pw.chromium.launch({ channel: 'chrome' })); try { await Promise.all(Object.entries(cases).map(([name, run]) => t.test(name, () => run(browser)))); } finally { await browser.close(); for (const s of open) { s.close(); s.closeAllConnections(); } }
});
