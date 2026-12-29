// Back on any page brings it back as it was left, and owners' names: there for a signed-in owner, gone with the sign-in.
// The league is made up (sim_league.mjs) and so is every owner's name here. Nothing leaves this computer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { everyFreeAgent, loadTools } from './harness.mjs';
import { simLeague, simSite, signInAs } from './sim_league.mjs';
import { createLocalPreview } from '../../scripts/preview_standings.mjs';
import { pinned } from '../lib/pinned.mjs';
import { APP } from '../lib/files.mjs';
import { PAST_SEASONS } from '../../src/data/past_seasons.js';
const tools = loadTools(), MINE = 'mine/value==', HERS = 'hers/value==', ME = '0008', OTHER = '0002';
/** The server's answer with made-up names: every owner of every season, as it would give them. */
const NAMES = () => ({ version: 1, through: PAST_SEASONS.through, season: PAST_SEASONS.season, owners: PAST_SEASONS.owners.map((o, i) => ({ id: o.id, name: `Madeup Person${i + 1}`, search: [`Madeup Person${i + 1}`, `Formal Name${i + 1}`], seasons: PAST_SEASONS.seasons.flatMap((s) => s.rows.filter((t) => t.owner === o.id).map((t) => [s.season, t.id])) })) });

async function site(steps, { width = 1440, height = 700, league = null } = {}) {
  const L = simLeague(), who = (franchise_id) => ({ ok: true, configured: true, franchise_id, franchise_name: 'x', is_commish: false }), errors = [], asked = [], was = L.answer; let browser;
  L.people = { [MINE]: who(ME), [HERS]: who(OTHER) }; L.names = () => [200, NAMES()];
  L.answer = async (m, u, b) => (u.pathname === '/league/owner-names' ? (asked.push(u.searchParams.get('MFL_USER_ID')), L.names()) : was(m, u, b));
  const server = league ? createLocalPreview(league, { reviewZip: null }) : simSite(L); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  try {
    browser = await tools.pw.chromium.launch(); const page = await (await browser.newContext({ viewport: { width, height } })).newPage(); page.setDefaultTimeout(15000); page.on('pageerror', (e) => errors.push(e.message)); if (league) { await page.goto(base); await page.waitForFunction(() => window.__upsReady); } else await page.clock.install({ time: L.now });
    await page.route('**/js/data/league_history.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const LEAGUE_HISTORY = null;' }));   // as the site has it: this file never holds names
    const D = { L, page, asked, main: page.locator('main'),
      as: async (v) => { await signInAs(page, base, v); await page.waitForFunction(() => window.__upsReady); await page.waitForTimeout(400); },
      to: async (route) => { await page.evaluate((r) => { location.hash = '#/' + r; }, route); await page.waitForTimeout(200); },
      back: async () => { await page.goBack(); await page.waitForTimeout(300); }, forward: async () => { await page.goForward(); await page.waitForTimeout(300); },
      signOut: async () => { await page.locator('.ush-acct').click(); await page.locator('.acm').getByRole('button', { name: 'Sign out' }).click(); await page.waitForTimeout(300); },
      /** New data came in: the page is drawn again. */
      redraw: async () => { await page.evaluate(async () => { const s = await import('/js/core/app_state.js'); s.setFranchise(s.franchise().id); }); await page.waitForTimeout(200); } };
    await steps(D); assert.deepEqual(errors, []); assert.deepEqual(L.posts, []);
  } finally { await browser?.close(); await new Promise((r) => server.close(r)); }
}
const away = async (D) => { await D.to('player/500/overview'); await D.page.locator('.pp-full h1').waitFor(); };

const marketSide = (D, name) => D.page.locator('.market-side').getByRole('button', { name, exact: true }), title = (D) => D.main.locator('.mk-title').innerText();

test('Back: Market’s list, positions, search and order come back; the same page opened by a link starts fresh', { skip: !tools }, () => site(async (D) => {
  await D.as(MINE); await D.to('market/free-agents'); const fresh = await title(D); assert.equal(fresh, 'Help my lineup');
  await marketSide(D, 'Next man up').click(); assert.equal(await title(D), 'Next man up'); await away(D); await D.back(); assert.equal(await title(D), 'Next man up');
  assert.equal(await marketSide(D, 'Next man up').getAttribute('aria-pressed'), 'true'); await D.redraw(); assert.equal(await title(D), 'Next man up', 'new data moves nothing');
  await everyFreeAgent(D.page); const search = D.page.locator('#market-search'), pos = D.main.locator('.mk-pos'); await search.fill('Agent 2'); await pos.getByRole('button', { name: 'QB', exact: true }).click(); const count = () => D.main.locator('.mk-count').innerText(), was = await count();
  await away(D); await D.back(); assert.deepEqual([await search.inputValue(), await count(), await pos.getByRole('button', { name: 'QB', exact: true }).getAttribute('aria-pressed')], ['Agent 2', was, 'false']);
  await D.to('home'); await D.to('market/free-agents'); assert.deepEqual([await title(D), await search.inputValue()], [fresh, '']);   // a new visit
  await D.back(); await D.back(); assert.equal(await search.inputValue(), 'Agent 2', 'two steps back is the first visit, as it was left'); await D.forward(); await D.forward(); assert.equal(await search.inputValue(), '', 'and Forward is the second');
}));

test('Back: League › Transactions keeps every filter and its page', { skip: !tools }, () => site(async (D) => {
  await D.as(MINE); await D.to('league/transactions'); const at = (id) => D.page.locator('#verified-move-' + id); await at('category').waitFor(); const kinds = await at('category').locator('option').evaluateAll((l) => l.map((o) => o.value));
  await at('category').selectOption(kinds[1]); await at('team').selectOption(ME); await at('search').fill('Sample'); const said = () => D.main.getByRole('status').first().innerText(), was = await said();
  await away(D); await D.back(); assert.deepEqual([await at('category').inputValue(), await at('team').inputValue(), await at('search').inputValue(), await said()], [kinds[1], ME, 'sample', was]);
  await D.redraw(); assert.equal(await at('category').inputValue(), kinds[1]); await D.to('home'); await D.to('league/transactions'); assert.deepEqual([await at('category').inputValue(), await at('search').inputValue()], ['all', '']);
}));

test('Back: the page, a table’s own scroller, its order and open explanations are where they were', { skip: !tools }, () => site(async (D) => {
  await D.as(MINE); await D.to('players/browse'); const box = D.main.locator('.dt-scroll').first(); await box.waitFor();
  const where = () => D.page.evaluate(() => [scrollY, ...(({ scrollTop, scrollLeft }) => [scrollTop, scrollLeft])(document.querySelector('main .dt-scroll'))].map(Math.round));
  await box.evaluate((n) => { n.scrollTop = 180; n.scrollLeft = 60; }); await D.page.evaluate(() => scrollTo(0, 90)); await D.page.waitForTimeout(150); const was = await where(); assert.ok(was.some((v) => v > 0), 'something scrolled: ' + was);
  await away(D); await D.back(); assert.deepEqual(await where(), was); await D.redraw(); assert.deepEqual(await where(), was, 'drawn again');
  await D.to('home'); await D.to('players/browse'); assert.deepEqual(await where(), [0, 0, 0], 'opened new');
  // a table that keeps its own order
  await D.to('league/standings'); const table = D.main.locator('table').first(), sorts = D.main.locator('.sortbtn'); if (await sorts.count()) { await sorts.last().click(); const first = await table.innerText(); await away(D); await D.back(); assert.equal(await table.innerText(), first); }
}));

// Every page with something to choose: change what is there, leave, come back, and compare everything a reader set.
const PAGES = ['players/browse', 'players/buy-low', 'players/leaders', 'players/injuries', 'players/watchlist', 'players/points-earned', 'market/results', 'market/trade-block', 'market/trade-history', 'league/standings', 'league/standings/weekly', 'league/standings/all-play', 'league/scores-and-schedule', 'league/transactions/traded-picks', 'league/franchises/league-trackers', 'league/history/season-archive', 'league/history/team-names', 'league/history/records', 'league/calendar', 'calendar',
  'statistics/player-stats', 'statistics/value', 'statistics/records', 'statistics/teams', 'statistics/trends', 'statistics/outcomes', 'statistics/corrections', 'statistics/draft-prices', 'statistics/weekly', 'rookie-draft/results', 'rookie-draft/drafts', 'rookie-draft/how-picks-turned-out', 'rookie-draft/owner-tendencies', 'rookie-draft/pick-trades', 'rookie-draft/round-6-order', 'rookie-draft/all-picks', 'rookie-draft/prospects', 'auctions/my-results', 'auctions/league-results', 'auctions/auction-research', 'auctions/history', 'game-day/scoreboard', 'game-day/nfl-games', 'game-day/player-weeks'];
const choices = () => { const m = document.querySelector('main'), seen = (n) => n.offsetParent && !n.closest('form,.udlg-layer'); return { at: location.hash,
  selects: [...m.querySelectorAll('select')].filter(seen).map((n) => [n.id || n.getAttribute('aria-label'), n.value]), typed: [...m.querySelectorAll('input[type=search]')].filter(seen).map((n) => [n.id, n.id === 'watch-add' ? '' : n.value.toLowerCase()]),
  pressed: [...m.querySelectorAll('[aria-pressed=true],[role=radio][aria-checked=true]')].filter(seen).map((n) => n.textContent), sorted: [...m.querySelectorAll('th[aria-sort]')].filter(seen).map((n) => [n.textContent, n.getAttribute('aria-sort')]).filter(([, v]) => v !== 'none'), rows: [...m.querySelectorAll('table')].filter(seen).map((t) => t.rows.length) }; };
test('Back: every page with something to choose comes back as it was left', { skip: !tools, timeout: 170000 }, async () => { const { league } = await pinned(APP, { league: true }), id = league.rosters.rows[0].playerId; await site(async (D) => {
  const wrong = [], changed = [];
  for (const route of PAGES) {
    await D.to('home'); await D.to(route); await D.page.waitForTimeout(250); const start = await D.page.evaluate(choices);
    for (let i = 0; i < 3; i += 1) await D.page.evaluate((i) => { const n = [...document.querySelectorAll('main .fo-panel select, main section select, main .pg select')].filter((x) => x.offsetParent && !x.closest('form,.fo-menu') && x.options.length > 1 && !x.classList.contains('lg-year'))[i]; if (n) { const o = [...n.options].filter((x) => !x.disabled); n.value = o[Math.min(o.length - 1, 1 + (n.selectedIndex === 1))].value; n.dispatchEvent(new Event('change', { bubbles: true })); } }, i);
    await D.page.evaluate(() => { const n = [...document.querySelectorAll('main input[type=search]')].find((x) => x.offsetParent); if (n) { n.value = 'a'; n.dispatchEvent(new Event('input', { bubbles: true })); } });
    await D.page.evaluate(() => { const n = [...document.querySelectorAll('main .research-presets button[aria-pressed=false]:not(:disabled)')].find((x) => x.offsetParent); n?.click(); });
    await D.page.evaluate(() => { [...document.querySelectorAll('main .sortbtn')].filter((x) => x.offsetParent)[1]?.click(); }); await D.page.waitForTimeout(150);
    if (!(await D.page.evaluate(() => location.hash)).startsWith('#/' + route.split('/')[0])) { wrong.push([route, 'left the page']); continue; }
    const was = await D.page.evaluate(choices); if (JSON.stringify(was) !== JSON.stringify(start)) changed.push(route); await D.to(`player/${id}/overview`); await D.page.locator('.pp-full h1').waitFor(); await D.back(); await D.page.waitForTimeout(150); const now = await D.page.evaluate(choices);
    if (JSON.stringify(now) !== JSON.stringify(was)) wrong.push([route, Object.keys(was).filter((k) => JSON.stringify(was[k]) !== JSON.stringify(now[k])).map((k) => [k, was[k], now[k]])]);
  }
  assert.ok(changed.length >= 38, 'the choices really were changed: ' + changed.length); assert.deepEqual(wrong, [], JSON.stringify(wrong, null, 1).slice(0, 6000));
}, { league }); });

test('Back to …: the link on a player’s page goes back to the list as it was left', { skip: !tools }, () => site(async (D) => {
  await D.as(MINE); await D.to('market/free-agents'); await everyFreeAgent(D.page); await D.page.locator('#market-search').fill('Agent'); await D.main.locator('.fo-player').first().click();
  await D.page.getByRole('button', { name: 'Full page' }).click(); await D.page.locator('.pp-full h1').waitFor(); const n = await D.page.evaluate(() => history.length);
  await D.page.getByRole('link', { name: /^Back to/ }).first().click(); await D.page.waitForTimeout(400); assert.deepEqual([await D.page.locator('#market-search').inputValue(), await title(D), await D.page.evaluate(() => history.length)], ['Agent', 'Every free agent', n]);
}));

test('signing out, or somebody else signing in, forgets it all', { skip: !tools }, () => site(async (D) => {
  await D.as(MINE); await D.to('market/free-agents'); await everyFreeAgent(D.page); await D.page.locator('#market-search').fill('Agent 3'); await away(D); await D.as(HERS); await D.back();
  assert.deepEqual([await D.page.locator('#market-search').inputValue(), await title(D)], ['', 'Help my lineup']); await D.page.locator('#market-search').fill('Agent 1'); await away(D); await D.signOut(); await D.back(); assert.equal(await D.page.locator('#market-search').count(), 0); await D.as(HERS); assert.equal(await D.page.locator('#market-search').inputValue(), '');
}));

test('owners’ names: only with a sign-in, on the right seasons, found by search, gone at sign-out', { skip: !tools }, () => site(async (D) => {
  const html = () => D.page.evaluate(() => document.documentElement.outerHTML), all = NAMES().owners, of = (y, id) => all.find((o) => o.seasons.some(([s, t]) => s === y && t === id)), years = PAST_SEASONS.seasons.map((s) => s.season), id = PAST_SEASONS.seasons[0].rows.map((t) => t.id).find((t) => new Set(years.map((y) => of(y, t)?.id)).size > 1), page = `league/franchises/${id}/history`;
  const find = async (q) => { await D.page.keyboard.press('/'); await D.page.locator('#srch-q').fill(q); await D.page.waitForTimeout(250); const t = await D.page.locator('.srch-panel').innerText(); await D.page.keyboard.press('Escape'); return t; };
  await D.as(''); await D.to(page); assert.deepEqual((await html()).match(/.{30}(?:Madeup|Who has owned this franchise).{60}/g), null); assert.deepEqual(D.asked, [], 'nobody signed in: not even asked'); assert.doesNotMatch(await find('Madeup Person1'), /Madeup Person1\b[\s\S]*League › History/);
  await D.as(MINE); await D.to(page); await D.page.getByText('Who has owned this franchise').waitFor(); const text = await D.main.innerText(); for (const y of years) if (of(y, id)) assert.ok(text.includes(of(y, id).name), `${y}`);
  const somebody = of(years[0], id), n = somebody.name.slice('Madeup Person'.length); assert.match(await find('Formal Name' + n), new RegExp(somebody.name), 'a recorded name finds the person'); await D.to('home'); assert.doesNotMatch(await D.main.innerText(), /Madeup/, 'not on the owner’s own Home');
  await D.to(page); await D.signOut(); await D.page.waitForTimeout(200); assert.doesNotMatch(await html(), /Madeup|Formal Name|Who has owned this franchise/); assert.ok(!(await D.page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))).includes('Madeup'), 'never stored');
}));

test('owners’ names: an answer that failed or doesn’t fit changes nothing', { skip: !tools }, () => site(async (D) => {
  const odd = NAMES(); odd.owners[0].seasons = [[2026, '0001']]; for (const answer of [[401, { state: 'signed_out' }], [404, { state: 'not_in_this_build' }], [500, 'no'], [200, odd]]) {
    D.L.names = () => answer; await D.as(''); await D.as(MINE); await D.to('league/franchises/0008/history'); assert.doesNotMatch(await D.page.evaluate(() => document.documentElement.outerHTML), /Madeup|Who has owned this franchise/, String(answer[0])); }
}));
