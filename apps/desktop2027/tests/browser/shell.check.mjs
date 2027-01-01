// The shell and Home in a real browser on a made-up league: who the header says you are, what a page says about somebody else's team, and Home by time of year.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools, runAxe, THEMES } from './harness.mjs';
import { simLeague, simSite, signInAs, SIGN_IN, ME, OTHER } from './sim_league.mjs';
const tools = loadTools(), CM = 'commish/value==', open = new Set(), SECRET = 'Secret plan one';
// the league's dates for the year, typed in
const day = (season, key, start, time = null) => ({ season, key, basis: 'recorded', start, end: null, time }), DATES = [day(2026, 'contractDeadline', '2026-09-06'), day(2026, 'playoffs2', '2026-12-24'), day(2026, 'tradeDeadline', '2026-12-30', '20:00'), day(2026, 'finals', '2026-12-31'), day(2027, 'tagDeadline', '2027-05-27'), day(2027, 'rookieDraft', '2027-05-30'), day(2027, 'expiredRookieAuction', '2027-05-31', '06:00'), day(2027, 'cutDeadline', '2027-07-29', '12:00'), day(2027, 'freeAgentAuction', '2027-07-31', '12:00'), day(2027, 'contractDeadline', '2027-09-05')];
async function visit(browser, { signIn = '', theme = 'dark', width = 1440, height = 900, change = () => {}, at = '', stored = {} } = {}) {
  const L = simLeague(); L.off = true; L.people = { [CM]: { ok: true, configured: true, franchise_id: ME, franchise_name: 'x', is_commish: true } }; change(L);
  const server = simSite(L); await new Promise((r) => server.listen(0, '127.0.0.1', r)); open.add(server); const base = `http://127.0.0.1:${server.address().port}`;
  const context = await browser.newContext({ viewport: { width, height } }), page = await context.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.setDefaultTimeout(25000); await page.clock.setSystemTime(L.now);
  await page.addInitScript(([t, stored]) => { if (window.name === 'made') return; window.name = 'made'; localStorage.setItem('ups2.f0.prefs', JSON.stringify({ theme: t, pos: 'vibrant', density: 'comfortable', motion: 'system' })); for (const [k, v] of Object.entries(stored)) localStorage.setItem('ups2.f0.' + k, JSON.stringify(v)); }, [theme, stored]);
  const go = async (hash) => { await page.goto(`${base}/${hash}`); await page.waitForFunction(() => window.__upsReady && /updated \d/.test(document.querySelector('#ups-ribbon')?.textContent)); };
  if (signIn) await context.addCookies([{ name: 'sim_who', value: encodeURIComponent(signIn), url: base }]); await go(signIn ? '' : at);
  const D = { L, page, base, go, band: page.locator('#ups-band'), header: page.locator('#ups-bar'), main: page.locator('#ups-main'), key: (k) => page.locator(`:is(#ups-bar, #ups-bottom) [data-key="${k}"]`),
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
      for (const k of width < 600 ? ['alerts', 'cm'] : ['alerts', 'acct', 'cm']) assert.equal(await D.key(k).count(), 0, k);
      // a phone keeps one menu for what the line under the header holds; it names no team
      if (width < 600) { assert.match(await D.key('acct').innerText(), /Choose a team[\s\S]*Not signed in/); await D.key('acct').click(); const menu = D.page.locator('.upop .acm'); await menu.waitFor(); const said = await menu.innerText(); assert.match(said, /About this data/); assert.doesNotMatch(said, /Real Deal Creel|L\.A\. Looks|My franchise/); await D.page.keyboard.press('Escape'); } assert.equal(await D.page.locator('.ush-nav').count(), 0); assert.equal(await D.key('signin').innerText(), 'Sign in'); assert.equal(await D.band.innerText(), '');
      assert.equal(await D.page.locator('#home-alerts').count(), 0); assert.doesNotMatch(await D.page.locator('body').innerText(), /Real Deal Creel, account menu/);
      await D.fits(width); await D.axe(theme + width); await D.end();
    }
  },
  'signed out, a page about one team asks which team, and never opens on one by itself': async (b) => {
    const D = await visit(b, { at: '#/front-office' });
    for (const at of ['front-office', 'front-office/decisions-and-cap-plan', 'market', 'market/trade-war-room', 'game-day', 'game-day/my-matchup', 'rookie-draft', 'auctions/prepare']) {   // nobody has chosen a team, so none is shown
      await D.to(at); const text = await D.main.innerText(); assert.match(text, /Which team would you like to see\?/, at); assert.doesNotMatch(text, /\$\d|\bmy\b|You send/i, at); assert.equal(await D.page.locator('.whose-list button').count(), 12, at); assert.equal(await D.band.innerText(), '', at);
    }
    await D.axe('whose'); await D.fits(1440); await D.to('game-day/scoreboard'); assert.doesNotMatch(await D.main.innerText(), /Which team would you like/);
    await D.to('front-office'); await D.page.locator('.whose-list').getByText('Hawks', { exact: true }).click(); assert.match(await D.band.innerText(), /Visiting\s+(?:\S+\s+)*Hawks\s+\(you’re not signed in\)/); assert.match(await D.main.innerText(), /Hawks/); await D.axe('band'); await D.band.getByRole('button', { name: 'Stop viewing' }).click();
    await D.to('statistics'); assert.equal(await D.band.innerText(), ''); await D.to('home');
    // choosing one is still possible, is said on every page, and brings the pages back
    await D.page.getByRole('button', { name: 'Look at a team' }).click(); await D.page.locator('.udlg').getByText('Hawks', { exact: true }).click(); await D.page.getByRole('button', { name: 'View this team' }).click();
    assert.match(await D.band.innerText(), /Visiting\s+(?:\S+\s+)*Hawks/); assert.equal(await D.page.locator('.ush-nav a').count(), 9); assert.equal(await D.key('acct').count(), 0); assert.doesNotMatch(await D.main.innerText(), /\bmy (team|snapshot|path|matchups|starters)\b/i);
    await D.band.getByRole('button', { name: 'Stop viewing' }).click(); assert.equal(await D.band.innerText(), ''); assert.match(await D.main.innerText(), /This page never guesses/); await D.page.reload({ timeout: 60000 }); await D.page.waitForFunction(() => window.__upsReady); assert.equal(await D.band.innerText(), '', 'not remembered for the next visit'); await D.end();
  },
  'signed out and visiting a team: no page calls it yours, nothing personal is asked for, and leftover notices go when the person changes': async (b) => {
    const D = await visit(b, { at: '#/home' }), asked = []; D.page.on('request', (r) => asked.push(new URL(r.url()).pathname + new URL(r.url()).search)); await D.look(ME);
    // Words that would say the visitor owns this team. What a visitor tries here (a plan, a star) is their own, so "your plan" is allowed.
    const claims = /\b(?:your|my) (?:roster|team|players|picks|contracts|cap|cap room|snapshot|bids|offers|results|winning bids|board|queue|matchups|starters|tags?|taxi squad|offseason|penalties|expiring contracts|own \d{4} picks)\b/i, all = [];
    for (const p of ['home', 'front-office/roster', 'front-office/decisions-and-cap-plan', 'front-office/decisions-and-cap-plan/roster', 'front-office/decisions-and-cap-plan/mym', 'front-office/decisions-and-cap-plan/tags', 'front-office/decisions-and-cap-plan/extend', 'front-office/decisions-and-cap-plan/restructure', 'rookie-draft/all-picks', 'front-office/adjustments-and-penalties', 'front-office/activity-and-history', 'market/results', 'market/trade-war-room', 'auctions/prepare', 'rookie-draft/my-picks', 'rookie-draft/my-board', 'game-day/my-matchups', 'game-day/my-matchup', 'league/standings', 'calendar']) {
      await D.to(p); assert.match(await D.band.innerText(), /Visiting[\s\S]*you’re not signed in[\s\S]*Read-only/, p); const said = (await D.main.innerText()).split('\n').filter((x) => claims.test(x) && !/^My bids|^Sign in to see /.test(x)); for (const x of said) all.push(`${p}: ${x}`);
    }
    assert.deepEqual(all, []);
    const personal = asked.filter((x) => /pending|offers?\b|watchlist|proxy|inbox|messages|saved/i.test(x) && !/\.(js|css|svg|png|woff2?)(\?|$)/.test(x)); assert.deepEqual(personal, [], 'nothing private is even asked for'); assert.equal(asked.some((x) => new RegExp(encodeURIComponent(SIGN_IN)).test(x)), false);
    await D.page.evaluate(async () => (await import('/js/components/toast/toast.js')).toast?.({ title: 'Left over', body: 'From before' })); await signInAs(D.page, D.base, SIGN_IN); await D.page.waitForTimeout(400); assert.doesNotMatch(await D.page.locator('body').innerText(), /Left over/); await D.end();
  },
  'signing in returns to the page that was asked for, once': async (b) => {
    const D = await visit(b, { at: '#/market' }); await D.key('signin').click(); assert.match(await D.page.locator('.udlg').innerText(), /Sign in with MFL/); await D.page.keyboard.press('Escape');
    await signInAs(D.page, D.base, SIGN_IN); await D.page.waitForFunction(() => location.hash === '#/market'); assert.match(await D.key('acct').innerText(), /Real Deal Creel/);
    await D.go('?third'); await D.page.waitForTimeout(300); assert.ok(/^(#\/home)?$/.test(await D.page.evaluate(() => location.hash)), 'only once'); await D.end();
  },
  'looking at another team: the header stays yours, a band says whose page it is, and nothing private to that owner is there': async (b) => {
    for (const [signIn, theme, width] of [[CM, 'dark', 1440], [CM, 'light', 375], [SIGN_IN, 'hc', 1440]]) {
      const D = await visit(b, { signIn, theme, width, change: (L) => { L.starters = L.starters.slice(0, 5); } });
      const mine = await D.key('alerts').getAttribute('aria-label'); assert.match(mine, /action/); assert.match(await D.page.locator('#home-alerts').innerText(), /Action required/);
      await D.page.evaluate(([id, s]) => { localStorage.setItem('ups2.f0.plans.' + id + '.2027', JSON.stringify({ v: 2, list: [{ id: 'a', n: s, moves: [] }], saved: [], checks: [], cur: 'a' })); localStorage.setItem('ups2.f0.auctionplan.' + id, JSON.stringify({ 101: { target: 77123, note: s } })); }, [OTHER, SECRET]);
      await D.look(OTHER);
      assert.match(await D.key('acct').getAttribute('class'), /ush-acct/); const phone = width < 600; assert.match(await D.key('acct').textContent(), phone ? /CBP[\s\S]*Visiting · read-only/ : /Real Deal Creel/, 'a phone’s header names the team on the page'); assert.equal(await D.key('alerts').getAttribute('aria-label'), mine, 'the count stays the reader’s own'); assert.equal(await D.key('cm').count(), signIn === CM ? 1 : 0);
      for (const p of ['home', 'front-office/roster', 'front-office/decisions-and-cap-plan', 'market', 'auctions', 'rookie-draft', 'game-day/my-matchup', 'league', 'settings']) {
        await D.to(p); if (phone) { assert.equal(await D.band.innerText(), '', p); assert.match(await D.key('acct').innerText(), /CBP[\s\S]*Visiting · read-only/, p); } else assert.match(await D.band.innerText(), /Visiting\s+(?:\S+\s+)*CBP\s+\(not your team: yours is Real Deal Creel\)\s+Read-only/, p); const html = await D.page.evaluate(() => document.body.outerHTML); assert.ok(!html.includes(SECRET) && !html.includes('77123') && !html.includes('77,123'), p); await D.fits(p);
      }
      await D.to('home'); const text = await D.main.innerText(); assert.doesNotMatch(text, /My bids|Trade offers|Action required|\bMy (team|snapshot|path|matchups|starters|latest)\b/); assert.match(text, phone ? /private to its owner\./ : /private to its owner, so it isn’t shown here/);
      if (phone) await D.key('acct').click();
      const holder = phone ? D.page.locator('.upop .acm') : D.band; await holder.getByText('What isn’t shown').click(); assert.match(await holder.innerText(), /pending blind bids, and how many/i); assert.match(await holder.innerText(), /[Yy]ours is Real Deal Creel/); if (process.env.SHOT_BAND && phone) await D.page.screenshot({ path: process.env.SHOT_BAND }); await D.axe(theme);
      await holder.getByRole('button', { name: 'Back to my team' }).click(); assert.equal(await D.band.innerText(), ''); assert.match(await D.main.innerText(), /My /); await D.end();
    }
  },
  'Home by time of year, on the league’s own dates; the season points to a page and never moves anyone there': async (b) => {
    const year = [['2026-12-24T18:00:00Z', 'playoffs', /Week 16/], ['2026-12-30T17:00:00Z', 'deadline', /Trade deadline[\s\S]*Closes|Trade deadline/], ['2027-03-10T17:00:00Z', 'offseason', /My offseason · 2027[\s\S]*Decide who stays[\s\S]*The whole offseason, step by step/], ['2027-05-30T18:00:00Z', 'draft', /Rookie Draft · today[\s\S]*No pick clock and no auto-pick in UPS[\s\S]*Not available/],
      ['2027-06-01T23:30:00Z', 'era', /Expired Rookie Auction[\s\S]*window 4 of 6[\s\S]*No new high bid for 36 hours/], ['2027-08-02T23:30:00Z', 'faa', /Free Agent Auction[\s\S]*Two until your roster can fill a legal lineup[\s\S]*No new high bid for 24 hours/], ['2027-08-20T23:30:00Z', 'preseason', /Before Week 1[\s\S]*Active roster at 27 to 30/]];
    await Promise.all(year.map(async ([at, phase, says], i) => {
      const D = await visit(b, { signIn: SIGN_IN, theme: THEMES[i % THEMES.length], width: [1440, 375, 1024, 320, 1280, 768, 375][i], change: (L) => { L.now = Date.parse(at); L.snapshot.calendar = { ...L.snapshot.calendar, snapshotDate: at.slice(0, 10), rows: DATES }; } });
      assert.equal(await D.page.locator('.hsections').getAttribute('data-phase'), phase, at); assert.match(await D.page.locator('#home-lead').innerText(), says, phase); if (!['playoffs', 'deadline'].includes(phase)) assert.doesNotMatch(await D.page.locator('#home-alerts').innerText(), /empty lineup|starters? (on a bye|listed)/, 'nothing about a lineup when no week is played');
      assert.doesNotMatch(await D.main.innerText(), /undefined|NaN|\bnull\b/); await D.fits(phase); await D.axe(phase);
      // the header is drawn from the same checks on every page, not only on Home
      const label = await D.key('alerts').getAttribute('aria-label'), marks = () => D.page.locator('#ups-bar .ush-nav').innerText(), nav = await marks(); await D.to('league'); assert.equal(await D.key('alerts').getAttribute('aria-label'), label, phase); assert.equal(await marks(), nav, phase); assert.match(label, /^Alerts, /);
      assert.equal(/Open/.test(nav), ['era', 'faa'].includes(phase), phase); assert.equal(/Deadline today/.test(nav), phase === 'deadline', phase);
      if (phase === 'draft') { await D.to('rookie-draft'); const line = D.page.locator('.season-line'); assert.match(await line.innerText(), /Draft day:\s+open the Draft Room/); assert.match(await line.textContent(), /You stay on Prepare/); assert.match(await D.page.evaluate(() => location.hash), /^#\/rookie-draft$/); await D.axe('line'); await line.getByRole('link').click(); await D.page.waitForFunction(() => location.hash === '#/rookie-draft/draft-room'); await line.waitFor({ state: 'detached' }); await D.to('auctions'); assert.equal(await line.count(), 0, 'only in the area it is about'); }
      if (phase === 'offseason') { await D.to('home'); assert.match(await D.page.locator('#home-lead').textContent(), /Tag and extension choices[\s\S]*Optional/, 'every step is still there, folded'); }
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
    await D.page.getByRole('button', { name: 'Edit Home' }).click(); assert.match(await panel.innerText(), /Alerts\s+Always first · can’t be hidden/); await D.axe('edit'); await panel.getByRole('switch', { name: /Market/ }).click(); await panel.getByRole('radio', { name: 'UPS Wire' }).check(); await panel.getByRole('button', { name: 'Done' }).click();
    assert.match(await D.page.locator('#home-market').innerText(), /Collapsed by you · tap to open/); assert.match(await D.page.locator('#home-pulse').innerText(), /Prioritized by you/); const now = await order(); assert.equal(now[0], 'home-alerts'); assert.ok(now.indexOf('home-pulse') < now.indexOf('home-center')); await D.axe('collapsed');
    await D.page.locator('#home-market').getByRole('button').click(); assert.match(await D.page.locator('#home-market').innerText(), /Next blind-bid run/);
    await D.page.getByRole('button', { name: 'Edit Home' }).click(); await panel.getByRole('button', { name: 'Reset to default layout' }).click(); await panel.getByRole('button', { name: 'Done' }).click(); assert.doesNotMatch(await D.page.locator('#home-pulse').innerText(), /Prioritized/);
    const update = D.page.locator('#home-alerts').getByRole('button', { name: /^Dismiss: / });
    if (await update.count()) { const count = await D.key('alerts').getAttribute('aria-label'); await update.first().click(); assert.match(await D.page.locator('#home-alerts').innerText(), /1 update dismissed on this device/); assert.equal(await D.key('alerts').getAttribute('aria-label'), count, 'updates are never counted'); await D.key('alerts').click(); const pane = D.page.locator('.upop'); assert.match(await pane.innerText(), /1 update dismissed on this device/); await D.axe('panel'); await pane.getByRole('button', { name: 'Show again' }).click(); assert.equal(await update.count(), 1); }
    await D.end();
  },
  'the header’s panels: Calendar, Search and the account, by click and by keyboard, in every theme and down to a phone': async (b) => {
    await Promise.all([[1440, 'dark'], [1024, 'light'], [375, 'hc'], [320, 'light']].map(async ([width, theme]) => {
      const D = await visit(b, { signIn: SIGN_IN, width, theme }), P = D.page, focused = () => P.evaluate(() => document.activeElement?.dataset.key ?? document.activeElement?.id);
      const inside = async (sel) => { const r = await P.locator(sel).boundingBox(); assert.ok(r.x >= 0 && r.x + r.width <= width + 1, `${sel} stays on the page at ${width}`); await D.fits(sel + width); };
      // An open panel lies over part of the page until it closes, so what it half covers is too small a target for that moment. Only that is set aside, and only outside the panel.
      const axe = async (sel, why) => { const own = (n) => P.evaluate(([s, q]) => { const x = document.querySelector(q); return !x || !!x.closest(s); }, [sel, n.split(' :: ')[0]]), left = []; for (const v of await runAxe(P, tools.axeSource)) { const nodes = []; for (const n of v.nodes) if (v.id !== 'target-size' || !/partially obscured/.test(n) || await own(n)) nodes.push(n); if (nodes.length) left.push({ ...v, nodes }); } assert.deepEqual(left, [], why); };
      // Calendar: its own button, More when it is folded away, or the phone header's Menu
      if (await D.key('u:calendar').isVisible()) { await D.key('u:calendar').click(); assert.equal(await D.key('u:calendar').getAttribute('aria-expanded'), 'true'); } else { await D.key(await D.key('menu').isVisible() ? 'menu' : 'more').click(); await P.locator('.umenu').getByRole('button', { name: 'Calendar' }).click(); }
      const cal = P.locator('.cal-p'); await cal.waitFor(); assert.match(await cal.innerText(), /This week[\s\S]*Coming up/); await inside('.cal-p'); await axe('.cal-p', 'calendar ' + theme);
      await cal.getByRole('button', { name: 'League', exact: true }).click(); assert.equal(await cal.getByRole('button', { name: 'League', exact: true }).getAttribute('aria-pressed'), 'true'); assert.equal(await P.evaluate(() => document.activeElement?.textContent), 'League', 'the keyboard stays where it was');
      await P.keyboard.press('Escape'); assert.equal(await cal.count(), 0); assert.match(await focused(), /^(u:calendar|more|menu)$/);
      // Search: in the header, no window over the page; Escape gives the keyboard back
      await P.evaluate(() => document.activeElement?.blur()); await P.keyboard.press('/'); assert.equal(await focused(), 'srch-q'); assert.equal(await P.locator('.udlg').count(), 0); await P.keyboard.type('auction hub'); await P.locator('.srch-hit').first().waitFor();
      assert.match(await P.locator('.srch-hit').first().innerText(), /Auction Hub[\s\S]*Now Auctions/); await inside('.srch-panel'); await inside('.srch-field'); await axe('.srch', 'search ' + theme); await P.keyboard.press('Escape'); assert.equal(await P.locator('.srch').count(), 0); assert.equal(await focused(), 'search');
      await P.keyboard.press('/'); await P.keyboard.type('auction hub'); await P.keyboard.press('ArrowDown'); await P.keyboard.press('Enter'); await P.waitForFunction(() => location.hash.startsWith('#/auctions')); assert.equal(await P.locator('.srch').count(), 0); assert.doesNotMatch(await P.locator('#ups-main').innerText(), /Formerly/, 'the old name is in Search, not beside the title');
      // the account: one click changes the theme and the menu stays open
      await D.key('acct').click(); const menu = P.locator('.acm'); await menu.waitFor(); await inside('.acm'); assert.match(await menu.innerText(), /My franchise[\s\S]*Settings[\s\S]*Theme[\s\S]*Classic MFL[\s\S]*Lite Mode[\s\S]*Current UPS site[\s\S]*Sign out/); assert.doesNotMatch(await menu.innerText(), /[Cc]ommissioner/); await axe('.acm', 'account ' + theme);
      const other = theme === 'light' ? ['Dark', 'dark'] : ['Light', 'light']; await menu.getByRole('button', { name: other[0], exact: true }).click(); assert.equal(await P.evaluate((c) => document.documentElement.classList.contains('ups-theme-' + c), other[1]), true); assert.equal(await menu.getByRole('button', { name: other[0], exact: true }).getAttribute('aria-pressed'), 'true');
      await P.keyboard.press('Escape'); assert.equal(await focused(), 'acct'); await D.end();
    }));
  },
  'the first visit: one welcome, closed for good by either button or Escape, and never a tour': async (b) => {
    for (const [width, theme, close] of [[1440, 'dark', 'Got it'], [320, 'hc', 'Escape'], [1280, 'light', 'Where did everything go?']]) {
      const D = await visit(b, { signIn: SIGN_IN, width, theme, change: (L) => { L.welcome = true; } }), box = D.page.locator('.udlg'); await box.waitFor(); const text = await box.innerText();
      assert.match(text, /Welcome to the new UPS site[\s\S]*Alerts[\s\S]*Search[\s\S]*Moved\?/); assert.equal(await box.getByRole('button').count(), 2); await D.axe('welcome'); await D.fits('welcome');
      if (/Today: no actions/.test(text)) assert.doesNotMatch(await D.page.locator('#home-alerts').innerText(), /Couldn’t check/);
      if (close === 'Escape') await D.page.keyboard.press('Escape'); else await box.getByRole('button', { name: close }).click(); assert.equal(await box.count(), 0); if (/Where/.test(close)) await D.page.waitForFunction(() => /where-did-everything-go/.test(location.hash));
      await D.to('league'); await D.to('home'); assert.equal(await box.count(), 0); await D.go('?again#/home'); await D.page.waitForTimeout(200); assert.equal(await box.count(), 0, 'not after a reload either'); await D.end();
    }
    const out = await visit(b, { change: (L) => { L.welcome = true; } }); assert.equal(await out.page.locator('.udlg').count(), 0, 'nobody is welcomed before they sign in'); await out.end();
  },
  'Settings: six sections with their own addresses, choices that say what they do, and a reset that keeps saved views': async (b) => {
    for (const [width, theme] of [[1440, 'dark'], [375, 'light'], [320, 'hc']]) {
      const D = await visit(b, { signIn: SIGN_IN, width, theme }), P = D.page, main = D.main, rail = P.locator('nav[aria-label="Settings sections"]');
      await P.evaluate(async (me) => { const { store } = await import('/js/core/store.js'), { ownPlace, personal } = await import('/js/core/whose.js'), p = ownPlace(store); p.store.set(p.key('statsViews.' + me), [{ name: 'My IDP columns', section: 'Player stats', pos: 'all', team: 'all', minimum: false, period: { kind: 'season' }, hidden: [], sort: { key: 'points', dir: 'desc' } }]); personal(store).set('office.sets.roster', { 'Expiring deals': ['end'] }); personal(store).set('office.set.roster', 'Expiring deals'); }, ME);
      for (const s of ['account', 'notifications', 'appearance-and-accessibility', 'saved-views', 'privacy-and-data', 'access-history']) { await D.to('settings/' + s); assert.equal(await rail.locator('[aria-current="page"]').getAttribute('href'), '#/settings/' + s); await D.fits(s + width); await D.axe(s + theme); }
      assert.match(await main.innerText(), /Not built yet\. Nothing is being recorded/);
      await D.to('settings/notifications'); assert.match(await main.innerText(), /Not connected[\s\S]*don’t change any alert yet[\s\S]*Always in Alerts[\s\S]*Can’t be turned off/); const news = main.getByRole('switch', { name: 'Player news on this site' }); await news.click(); assert.equal(await news.getAttribute('aria-checked'), 'false'); assert.equal(await main.getByRole('switch').count(), 6, 'required actions have no switch');
      await D.to('settings/appearance-and-accessibility'); const size = () => P.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.sx-set-row p')).fontSize)), was = await size(); await main.getByRole('switch', { name: 'Larger text' }).click(); assert.ok(await size() > was, 'larger text is larger');
      for (const r of ['home', 'front-office', 'league/standings', 'settings/appearance-and-accessibility']) { await D.to(r); await D.fits('larger ' + r); } await D.axe('larger ' + theme);
      await main.getByRole('radio', { name: /^Dark/ }).click(); assert.equal(await main.getByRole('switch', { name: 'Match my device' }).getAttribute('aria-checked'), 'false'); await P.keyboard.press('ArrowRight'); assert.equal(await main.getByRole('radio', { name: /^Light/ }).getAttribute('aria-checked'), 'true'); await main.getByRole('radio', { name: 'Compact' }).click();
      await main.getByRole('button', { name: 'Reset to default' }).click(); assert.equal(await size(), was); assert.equal(await main.getByRole('switch', { name: 'Match my device' }).getAttribute('aria-checked'), 'true'); assert.equal(await P.evaluate(() => document.documentElement.dataset.upsDensity ?? ''), '');
      await D.to('settings/saved-views'); assert.match(await main.innerText(), /My IDP columns[\s\S]*Statistics › Player stats[\s\S]*Expiring deals[\s\S]*Front Office › Roster\t/);
      await main.getByRole('button', { name: 'Rename Expiring deals' }).click(); await P.locator('#set-view-name').fill('Contracts'); await P.locator('.udlg').getByRole('button', { name: 'Rename' }).click(); assert.match(await P.locator('.udlg').innerText(), /That is a UPS view’s name\. Choose another\./); await P.locator('#set-view-name').fill('Ending soon'); await P.locator('.udlg').getByRole('button', { name: 'Rename' }).click(); assert.match(await main.innerText(), /Ending soon/);
      assert.equal(await P.evaluate(async () => { const { store } = await import('/js/core/store.js'), { personal } = await import('/js/core/whose.js'); return personal(store).get('office.set.roster'); }), 'Ending soon', 'the table in use follows the new name');
      await main.getByRole('button', { name: 'Delete My IDP columns' }).click(); await P.locator('.udlg').getByRole('button', { name: 'Delete' }).click(); assert.doesNotMatch(await main.innerText(), /My IDP columns/); await D.end();
    }
  },
  'Back returns to the same place on the page, and a page opened new starts at its top': async (b) => {
    const D = await visit(b, { signIn: SIGN_IN, height: 500 }), P = D.page, y = () => P.evaluate(() => Math.round(scrollY));
    await D.to('league/standings'); await P.evaluate(() => scrollTo(0, 260)); await P.waitForTimeout(120); const was = await y(); assert.ok(was > 100); await D.to('rules-help'); assert.equal(await y(), 0, 'a new page starts at its top');
    await P.goBack(); await P.waitForFunction(() => location.hash === '#/league/standings'); await P.waitForTimeout(200); assert.equal(await y(), was); await P.goForward(); await P.waitForFunction(() => location.hash === '#/rules-help'); await P.waitForTimeout(150); assert.equal(await y(), 0); await D.end();
  },
  'every old name opens a real page': async (b) => {
    const D = await visit(b, { signIn: SIGN_IN }), list = await D.page.evaluate(async () => (await import('/js/data/old_names.js')).OLD_NAMES.map((o) => [o.old, o.href]));
    for (const [old, href] of list) { await D.to(href.slice(2)); assert.doesNotMatch(await D.page.locator('#ups-h1').innerText(), /not found|doesn’t exist/i, old); const tab = href.split('/')[2]; if (tab) assert.equal(await D.page.locator(`.kit-tabs a:is([href="${href}"],[href^="${href}/"])[aria-current="page"]`).count(), 1, old + ' → ' + href); } await D.end();
  },
};
test('Home and the shell', { skip: !tools, concurrency: 4 }, async (t) => {
  const browser = await tools.pw.chromium.launch().catch(() => tools.pw.chromium.launch({ channel: 'chrome' })); try { await Promise.all(Object.entries(cases).map(([name, run]) => t.test(name, () => run(browser)))); } finally { await browser.close(); for (const s of open) { s.close(); s.closeAllConnections(); } }
});
