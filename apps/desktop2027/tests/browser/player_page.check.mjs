// The player page as Quick look, as a window and as a full page, and Compare, with a made-up league that answers. No player, photo or owner here is real.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools, runAxe } from './harness.mjs';
import { PICTURE_HOSTS } from '../../scripts/lib/dist_config.mjs';
import { simLeague, simSite, SIGN_IN, NOW, ME, signInAs } from './sim_league.mjs';
const tools = loadTools();
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

async function site(browser, { theme = 'light', width = 1440, height = 1000, pictures = true, down = [], before = null } = {}) {
  const L = simLeague(), answer = L.answer, sums = { targets: 60, receptions: 40, rec_yds: 500, rush_att: 90, rush_yds: 400, rush_tds: 3, pass_att: 200, pass_cmp: 120, pass_yds: 1500, def_tackles_total: 40 };
  L.snapshot.playerScores.rows.forEach((r, i) => { const got = (r.weeks = r.weeks.map((v) => (v === null ? null : v + (i % 7)))).filter((v) => v !== null); if (got.length) { r.points = got.reduce((a, b) => a + b, 0); r.ppg = r.points / got.length; } });   // so that somebody scores more than somebody else
  L.answer = (method, u, body) => {
    const id = u.searchParams.get('mfl_id'), only = u.searchParams.get('PLAYERS'), at = u.searchParams.get('TYPE') === 'players' && only ? 'bio' : u.pathname; if (down.includes(at)) return Promise.resolve([500, { ok: false }]);
    if (at === 'bio') return Promise.resolve([200, { players: { player: [{ id: only, name: 'Last, First', position: 'RB', team: 'SEA', jersey: '7', birthdate: '915148800', height: '72', weight: '210', college: 'Made Up', draft_year: '2021', draft_round: '2', draft_pick: '5', espn_id: '4242' }] } }]);
    if (at === '/api/player-seasons') return Promise.resolve([200, { ok: true, mfl_id: id, loaded_through: 2025, seasons: [{ season: 2025, games_played: 16, points_total: 160, pos_rank: 12, pos_ppg_rank: 14 }, { season: 2023, games_played: 10, points_total: 50, pos_rank: 60, pos_ppg_rank: 61 }] }]);
    if (at === '/api/player-weekly-box') return Promise.resolve([200, { ok: true, season: 2026, mfl_id: id, box_through_week: 15, weeks: Array.from({ length: 15 }, (_, i) => ({ week: i + 1, box: { ...sums, week: i + 1, team: 'SEA' } })) }]);
    if (at === '/api/position-season-stats') return Promise.resolve([200, { ok: true, season: 2026, through: Number(u.searchParams.get('through')), group: u.searchParams.get('group'), built_utc: '2026-12-22T10:00:00Z', players: L.snapshot.rosters.rows.map((p, i) => ({ mfl_id: Number(p.playerId), games: 14, s: { ...sums, rec_yds: 500 + i, rush_yds: 400 + i } })) }]);
    return answer(method, u, body);
  };
  const server = simSite(L).unref(); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port, page = await browser.newPage({ viewport: { width, height } }), errors = [], outside = [];
  page.setDefaultTimeout(6000); await page.clock.setSystemTime(NOW); page.on('pageerror', (e) => errors.push(e.stack.slice(0, 300)));
  page.on('request', (r) => { if (!r.url().startsWith(base) && !(r.resourceType() === 'image' && PICTURE_HOSTS.some((x) => r.url().startsWith(x + '/')))) outside.push(r.url()); });
  await page.route((u) => PICTURE_HOSTS.includes(u.origin), (r) => (pictures ? r.fulfill({ contentType: 'image/png', body: PIXEL }) : r.fulfill({ status: 404, body: '' })));
  if (before) await before(page, L);
  await page.addInitScript((t) => localStorage.setItem('ups2.f0.prefs', JSON.stringify({ theme: t, pos: 'vibrant', density: 'comfortable', motion: 'system' })), theme);
  await signInAs(page, base, SIGN_IN); await page.waitForFunction(() => /updated \d/.test(document.querySelector('#ups-ribbon')?.textContent));
  const width_ = () => page.evaluate(() => Math.round(document.querySelector('.pp-dock').getBoundingClientRect().width));
  return { L, page, base, quick: page.locator('.pp-panel'), full: page.locator('.pp-full'), dockWidth: width_, focus: () => page.evaluate(() => document.activeElement.textContent), to: (r) => page.evaluate((x) => { location.hash = '#/' + x; }, r),
    // The phone bar stays at the bottom, so whatever it half covers at that moment is too small a target only until the page moves. Nothing else is set aside.
    clean: async () => { assert.deepEqual((await runAxe(page, tools.axeSource)).map((v) => ({ ...v, nodes: v.nodes.filter((n) => width >= 600 || v.id !== 'target-size' || !/partially obscured/.test(n)) })).filter((v) => v.nodes.length), []); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll'); },
    done: async () => { assert.deepEqual(errors, []); assert.deepEqual(outside, []); assert.deepEqual(L.posts, []); await page.close(); await new Promise((r) => { server.close(r); server.closeAllConnections(); }); } };
}
/** Press one of a set of choices and wait until the page shows it as chosen. The row may be redrawn in between, when an answer arrives. */
const choose = async (at, name) => { const one = at.getByRole('radio', { name, exact: true }); await one.click(); await at.locator('[role="radio"][aria-checked="true"]', { hasText: name }).first().waitFor(); };
test('Quick look: beside the page, contract first in Front Office, remembers the section and the width, steps through the list, gives focus back', { skip: !tools }, async () => {
  const browser = await tools.pw.chromium.launch();
  try {
    const { page, quick, dockWidth, focus, to, clean, done } = await site(browser), chosen = () => quick.getByRole('tab', { selected: true }).innerText(), press = (name) => quick.getByRole('button', { name, exact: true }).click();
    await to('front-office/roster-and-contracts'); const names = page.locator('.fo-contracts [data-player]'); await names.first().click(); await quick.waitFor();
    assert.equal(await page.getByRole('dialog').count(), 0, 'not a window: the page beside it stays usable'); assert.equal(await chosen(), 'Contract'); const first = await names.nth(0).innerText(), second = await names.nth(1).innerText();
    assert.equal(await focus(), first); assert.equal(await page.locator('.fo-contracts tr.is-shown').count(), 1); assert.ok(await dockWidth() >= 560); await clean();
    // the salary and the name stay on the page; anything hidden to make room is named
    assert.ok(await page.locator('.fo-contracts thead th[data-column="name"]').isVisible()); if (await page.locator('.fo-contracts th[data-fit]').evaluateAll((l) => l.some((n) => !n.offsetParent))) assert.match(await quick.innerText(), /Table columns hidden to fit: /);
    await press('Next player'); assert.equal(await quick.locator('h2').innerText(), second); assert.match(await quick.innerText(), /2 of \d+ in this list/); assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Next player');
    // the page's own names still open it, in place
    await names.nth(0).click(); assert.equal(await quick.locator('h2').innerText(), first); assert.equal(await quick.count(), 1);
    // a chosen section is kept everywhere, and through a reload
    await quick.getByRole('tab', { name: 'Schedule' }).click(); await page.keyboard.press('ArrowRight'); assert.equal(await chosen(), 'History'); assert.equal(await focus(), 'History');
    // width: Wider, then the handle by keyboard
    const auto = await dockWidth(); await press('Wider'); assert.ok(await dockWidth() > auto || auto >= 800); await press('Wider'); const before = await dockWidth(); await page.locator('.pp-grip').focus(); await page.keyboard.press('ArrowRight'); const set = await dockWidth(); assert.ok(set < before);
    await page.keyboard.press('Escape'); assert.equal(await quick.count(), 0); assert.equal(await focus(), first, 'focus returns to his name'); assert.equal(await page.locator('.is-shown').count(), 0);
    await page.reload(); await page.waitForFunction(() => window.__upsReady === true); await to('players'); await page.locator('#players-region .fo-results [data-player]').first().click(); assert.equal(await chosen(), 'History'); assert.equal(await dockWidth(), set, 'the width is remembered');
    // another page closes it; the same page redrawing does not
    await page.locator('#players-region').getByRole('button', { name: 'RB', exact: true }).click(); assert.equal(await quick.count(), 1); await to('market'); await quick.waitFor({ state: 'detached' }); await done();
  } finally { await browser.close(); }
});
test('Player page: every section in light, dark and high contrast, at desktop, tablet and phone widths', { skip: !tools }, async () => {
  const browser = await tools.pw.chromium.launch();
  try {
    await Promise.all([['light', 1440], ['dark', 1100], ['hc', 375], ['light', 320]].map(async ([theme, width]) => {
      const { L, page, quick, full, to, clean, done } = await site(browser, { theme, width }), star = L.snapshot.rosters.rows.find((p) => p.franchiseId === ME && p.position === 'RB');
      await to(`player/${star.playerId}/overview`); await full.locator('.pp-hero h1').waitFor(); await full.getByText('NFL draft: 2021, round 2, pick 5').waitFor(); await full.locator('.pp-ch').waitFor();
      assert.equal(await full.locator('h1').count(), 1); assert.match(await full.locator('.pp-hero').innerText(), /#7/);
      if (width >= 375) assert.deepEqual(await full.getByRole('tab').evaluateAll((l) => l.filter((n) => { const r = n.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1 || document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('[role=tab]') !== n; }).map((n) => n.textContent)), [], 'every section shows and can be pressed'); await page.waitForFunction(() => document.querySelector('.pp-hero .pp-shot img:not(.is-waiting)')); await clean();
      for (const mode of ['Finish', 'UPS team', 'Points']) { await full.getByRole('radio', { name: mode, exact: true }).evaluate((n) => n.scrollIntoView({ block: 'center' })); await choose(full, mode); assert.match(await full.locator('.pp-ch').getAttribute('aria-label'), new RegExp('^' + mode)); }
      for (const [tab, words] of [['Performance', /Statistics[\s\S]*UPS seasons[\s\S]*2025\s+16\s+160\.0\s+RB12\s+10\.0/], ['Game log', /Week by week[\s\S]*UPS team/], ['Contract', /Terms[\s\S]*The league has no earlier contracts on record/], ['Schedule', /Season schedule/], ['History', /One season has no record/]]) {
        await full.getByRole('tab', { name: tab, exact: true }).click(); await full.getByText('Reading earlier seasons…').waitFor({ state: 'detached' }); assert.match(await full.innerText(), words, tab); assert.deepEqual(await page.evaluate(() => (document.documentElement.scrollWidth > innerWidth ? [`${document.documentElement.scrollWidth} wide`, ...[...document.querySelectorAll('body *')].filter((n) => n.getBoundingClientRect().right > innerWidth + 1).slice(0, 6).map((n) => `${n.tagName} ${n.getAttribute('class')} ${n.textContent.slice(0, 40)}`)] : [])), [], tab); assert.equal(await full.locator('.pp-hero').count(), 0, 'the big header is Overview only'); assert.equal(await full.locator('h1').count(), 1); await clean();
        assert.deepEqual(await page.evaluate(() => { const name = document.querySelector('.pp-full h1'), on = document.querySelector('.pp-full .pp-tabs [aria-selected="true"]').getBoundingClientRect(); return [name.scrollWidth > name.clientWidth + 1 && getComputedStyle(name).overflowX !== 'visible', on.left >= -1 && on.right <= innerWidth + 1]; }), [false, true], `${width} ${tab}: his whole name shows, and so does the chosen section`);
      }
      assert.match(page.url(), /\/history$/); await full.getByRole('link', { name: 'Back to Players' }).click(); await page.locator('#players-region .fo-results [data-player]').first().click(); await quick.waitFor();
      assert.equal(await page.locator('.pp-dock').count(), width >= 1100 ? 1 : 0); assert.equal(await page.locator('.player-sheet-layer').count(), width >= 1100 ? 0 : 1); await clean();
      const name = await quick.locator('h2').last().innerText(); await quick.getByRole('button', { name: 'Full page' }).click(); await full.waitFor(); assert.equal(await full.locator('h1').innerText(), name); await full.getByRole('link', { name: 'Back to Players' }).click(); await page.locator('#players-region').waitFor();
      await to('player/99999999/overview'); await page.getByText('That player isn’t in the league data.').waitFor(); await clean(); await done();
    }));
  } finally { await browser.close(); }
});
test('Player page: one missing answer never takes the rest with it, and no picture leaves his number', { skip: !tools }, async () => {
  const browser = await tools.pw.chromium.launch();
  try {
    const { L, page, full, to, clean, done } = await site(browser, { theme: 'dark', pictures: false, down: ['/api/player-seasons', '/api/position-season-stats'] }), star = L.snapshot.rosters.rows.find((p) => p.franchiseId === ME && p.position === 'RB');
    await to(`player/${star.playerId}/performance`); await full.getByText('Couldn’t load earlier seasons.').waitFor(); await full.getByText('Couldn’t load season statistics.').waitFor(); assert.equal(await full.getByRole('button', { name: 'Try again' }).count(), 2);
    await full.getByRole('tab', { name: 'Overview' }).click(); await full.locator('.pp-shot .pp-num:not([hidden])').waitFor(); assert.equal(await full.locator('.pp-shot .pp-num').innerText(), '7'); assert.equal(await full.locator('.pp-shot img').count(), 0); await clean(); await done();
  } finally { await browser.close(); }
});
/** The private build's own names for past seasons, made up here. 2023's is one it holds back, and 2022 has none. */
const pastNames = (page) => page.route('**/js/data/draft_book.js', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const DRAFT_BOOK={season:2026,through:2025,teams:{2025:{'0002':['Old Team Name','a']},2024:{'0002':['Older Team Name','a']},2023:{'0002':['Former name under review','a']}},picks:[],trades:{through:0,rows:[]},former:{},rookies:null};" }));
test('Player page: contracts from earlier seasons under each season’s team name, the depth chart, and the trade block from the Actions menu', { skip: !tools }, async () => {
  const browser = await tools.pw.chromium.launch();
  try {
    await Promise.all([['light', 1440], ['dark', 375], ['light', 320]].map(async ([theme, width]) => {
      const book = { text: '1|25n|' }; const { L, page, full, to, clean, done } = await site(browser, { theme, width, before: async (p) => { await pastNames(p); await p.route('**/js/data/contract_history_book.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `export const CONTRACT_HISTORY=${JSON.stringify({ first: 2017, last: 2025, text: book.text })};` })); } }), star = L.snapshot.rosters.rows.find((p) => p.franchiseId === ME && p.position === 'RB'), mate = L.snapshot.rosters.rows.find((p) => p.franchiseId !== ME && p.position === 'RB'); L.market = true;
      L.pastContracts = [{ season: 2025, franchise_id: '0002', team_name: 'Old Team Name', salary: 7000, contract_year: 1, contract_status: 'BL' }, { season: 2024, team_name: 'Older Team Name', salary: null, contract_year: 2, contract_status: 'Veteran' },
        { season: 2023, franchise_id: '0002', team_name: 'Name Held Back', salary: 5000, contract_year: 1, contract_status: 'Veteran' }, { season: 2022, team_name: 'Name Nobody Knows', salary: 5000, contract_year: 1, contract_status: 'Veteran' }];
      L.depth = [{ side: 'offense', label: 'Offense', rows: [{ slot: 'RB', pos: 'RB', players: [{ name: mate.name, mfl: mate.playerId, injury: '' }, { name: star.name, mfl: star.playerId, injury: '' }, { name: 'Not Listed Here', mfl: '', injury: 'Out' }] }] }];
      await to(`player/${star.playerId}/contract`); await full.getByText('Old Team Name', { exact: true }).waitFor(); const rows = await full.getByRole('table', { name: /contracts by season/ }).locator('tbody tr').allInnerTexts();
      assert.match(rows[1], /2025\s+Old Team Name\s+\$7,000\s+(thru )?2025\s+Type not recorded\s+Back-loaded/); assert.match(rows[2], /2024\s+Older Team Name\s+Not recorded\s+(thru )?2025\s+Veteran/, 'two years left in 2024 ran through 2025');
      assert.match(await full.innerText(), /“Veteran” is MFL’s word/);
      assert.match(rows[3], /2023\s+Former name under review\s+\$5,000/); assert.match(rows[4], /2022\s+Former name under review/); assert.doesNotMatch(await page.evaluate(() => document.body.innerHTML), /Name Held Back|Name Nobody Knows/); await clean();
      // a player the checked record holds: the type apart from the loading, and each contract's beginning apart from what changed it, the same on both tabs
      const was = L.pastContracts; L.pastContracts = []; book.text = `${mate.playerId}|20k02r-f2.3,21k02r-f2.2,22c02a221201,23n,24k02t-f41.1,25k02aFl15.2|2021d20060102/e21053002l2/r21102002u-32.12;2222a220805026!221201;2424t240513028;2526a2507280210/y25090102l215.5`;
      await page.reload(); await page.waitForFunction(() => window.__upsReady === true);
      for (const tab of ['contract', 'history']) { await to(`player/${mate.playerId}/${tab}`); const box = full.locator('section.pp-s', { has: page.getByRole('heading', { name: 'Contract history', exact: true }) }); await box.getByText('Tagged at $8,000').waitFor(); const said = (await box.innerText()).replace(/\s+/g, ' ');
        assert.match(said, /2025 .{4,30} \$15,000 (thru )?2026 Auction Front-loaded/); assert.match(said, /2024 .{4,30} \$41,000 (thru )?2024 Tag /); assert.match(said, /2023 Not on a UPS team in Week 1/); assert.match(said, /2022 .{4,40} Not kept Released Dec 1 (— )?Auction/); assert.match(said, /2020 .{4,30} \$2,000 (thru )?2022 Rookie /);
        assert.match(said, /Won in the Free Agent Auction for \$10,000.*Original terms \$15,000 in 2025, \$5,000 in 2026/); assert.match(await box.locator('details').textContent(), /Drafted in the UPS Rookie Draft.*Extended2 years added.*Restructure requested.*may not have taken effect/); assert.doesNotMatch(said, /undefined|null|NaN/);
        assert.ok(await box.evaluate((e) => [...e.querySelectorAll('.pp-scroll')].every((x) => x.scrollWidth <= x.clientWidth + 1)), `no sideways scroll at ${width}`); await clean(); }
      L.pastContracts = was; await to(`player/${star.playerId}/contract`);
      await full.getByRole('tab', { name: 'Overview', exact: true }).click(); await full.getByText('(Out)').waitFor(); assert.match(await full.innerText(), /1\. .*, 2\. .*, 3\. Not Listed Here \(Out\)/); await clean();
      await full.getByRole('button', { name: 'Actions', exact: true }).click(); await clean(); await full.getByRole('button', { name: /^Put on the trade block/ }).click(); await page.locator('#market-panel').getByRole('button', { name: `Undo ${star.name}`, exact: true }).waitFor(); await clean(); await done();
    }));
  } finally { await browser.close(); }
});
/** The NFL schedule and what defenses allow, in the league server's shapes: he is on NE now (SEA in Week 15, by his box score): at BUF in Week 16 and home to KC in Week 17. */
const ahead = (page, L) => {
  const was = L.answer, game = (week, home, away, scores) => ({ week: String(week), matchup: [{ kickoff: String(Math.floor(NOW / 1000) + (week - 16) * 604800 + 86400), gameSecondsRemaining: scores ? '0' : '3600', team: [{ id: home, isHome: '1', score: scores?.[0] ?? '' }, { id: away, isHome: '0', score: scores?.[1] ?? '' }] }] });
  L.answer = (method, u, body) => {
    if (u.searchParams.get('TYPE') === 'nflSchedule' && u.searchParams.get('W') === 'ALL') return Promise.resolve([200, { fullNflSchedule: { nflSchedule: [game(15, 'SEA', 'DEN', [24, 20]), game(16, 'BUF', 'NEP'), ...(L.off ? [] : [game(17, 'NEP', 'KCC')])] } }]);
    if (u.pathname === '/api/lineup-matchups') return was(method, u, body).then(([status, d]) => [status, { ...d, weeksUsed: [1, 2, 3], ratingYear: 2026, priorSeason: false, defRatings: Object.fromEntries(['NEP', 'SEA', 'BUF', ...(L.unranked ? [] : ['KCC'])].map((t, i) => [t, Object.fromEntries(['QB', 'RB', 'WR', 'TE', 'PK', 'PN', 'DL', 'LB', 'DB'].map((g) => [g, { ppgRank: t === 'BUF' ? 5 : 30 - i, ppgOf: 32, perGame: t === 'BUF' ? 21.4 : 12 }]))])) }]);
    if (u.pathname === '/api/mfl-detailed') return L.detailed ? Promise.resolve(L.detailed(u.searchParams)) : Promise.resolve([502, { ok: false }]);
    if (u.pathname === '/api/nfl-news') { L.newsAsked = (L.newsAsked ?? 0) + 1; const at = new Date(NOW - 3600000).toISOString(); return Promise.resolve([200, { ok: true, source: 'espn', fetched_at: at, season: 2026, team: 'NE', items: [{ id: '1', headline: 'Made-up headline about him', description: 'Copied article text must not appear', published: at, link: 'https://www.espn.com/nfl/story/_/id/1/made-up', image: 'https://a.espncdn.com/photo/made-up.jpg', athletes: [{ mfl: L.star, name: 'Him' }], teams: ['SEA'] }, { id: '2', headline: 'Made-up headline about the team', published: at, link: 'https://www.espn.com/nfl/story/_/id/2/made-up', athletes: [], teams: ['SEA'] }, { id: '3', headline: 'A link that leaves ESPN', published: at, link: 'https://example.com/x', athletes: [], teams: ['SEA'] }] }]); }
    return was(method, u, body);
  };
};
test('Player page: the weeks ahead with what each opponent allows as a plain place, and how one week’s points were earned', { skip: !tools }, async () => {
  const browser = await tools.pw.chromium.launch();
  try {
    await Promise.all([['light', 1440], ['dark', 375], ['light', 320]].map(async ([theme, width]) => {
      const { L, page, full, to, clean, done } = await site(browser, { theme, width, before: ahead }), star = L.snapshot.rosters.rows.find((p) => p.franchiseId === ME && p.position === 'RB');
      await to(`player/${star.playerId}/schedule`); const later = full.getByRole('table', { name: /weeks ahead/ }); await later.waitFor(); await later.getByText('5th of 32').waitFor(); const rows = (await later.locator('tbody tr').allInnerTexts()).map((t) => t.replace(/\s+/g, ' '));
      assert.equal(rows.length, 2); assert.match(rows[0], /^16 at BUF .* ET 21\.4 5th of 32$/); assert.match(rows[1], /^17 vs KC .* 12\.0 \d+(st|nd|rd|th) of 32$/); const said = await full.innerText();
      assert.doesNotMatch(said, /Favorable|Tough|matchup score/i); assert.match(said, /1st gives up the most/); await clean();
      // one week opened: the lines, or a plain failure that is never zero points
      await full.getByRole('tab', { name: 'Game log', exact: true }).click(); const week = full.locator('.pp-log .pe-open').first(); const [, points, , n] = /^([\d.]+) points for (.+) in Week (\d+)/.exec(await week.getAttribute('aria-label')); const dialog = page.getByRole('dialog').last();
      await week.click(); await dialog.getByText('Couldn’t load the breakdown').waitFor(); assert.match(await dialog.innerText(), new RegExp(points.replace('.', '\\.'))); assert.equal(await dialog.locator('.pe-lines').count(), 0); await clean();
      L.detailed = (q) => { L.askedFor = [q.get('P'), q.get('W'), q.get('YEAR'), q.get('L')]; return [200, { ok: true, league_id: '74598', year: '2026', player_id: q.get('P'), week: q.get('W'), player: { game: 'vs Broncos' }, lines: [{ points: Number(points), stat: '1 yd Rushing TD' }], subtotal: Number(points), found: true }]; };
      await dialog.getByRole('button', { name: 'Try again' }).click(); await dialog.getByText(`add up to MFL’s ${points} points for Week ${n}`).waitFor(); assert.deepEqual(L.askedFor, [star.playerId, n, '2026', '74598']); await clean(); await page.keyboard.press('Escape'); await done();
    }));
    // a week with no game listed is never called a bye unless it is his team's
    const { L, page, full, to, done } = await site(browser, { before: (p, l) => { ahead(p, l); l.off = true; } }), star = L.snapshot.rosters.rows.find((p) => p.franchiseId === ME && p.position === 'RB'); await to(`player/${star.playerId}/schedule`); await full.getByText('5th of 32').first().waitFor(); assert.match((await full.getByRole('table', { name: /weeks ahead/ }).locator('tbody tr').last().innerText()).replace(/\s+/g, ' '), /^17 Not listed/); await done();
  } finally { await browser.close(); }
});
test('Player page: news is switched off, with no tab and nothing asked; switched on, it is headlines with their source, time and link only', { skip: !tools }, async () => {
  const browser = await tools.pw.chromium.launch();
  try {
    { const { L, full, to, done } = await site(browser, { before: ahead }), star = L.snapshot.rosters.rows.find((p) => p.franchiseId === ME && p.position === 'RB'); await to(`player/${star.playerId}/news`); await full.waitFor(); assert.equal(await full.getByRole('tab', { name: 'News' }).count(), 0);
      for (const tab of ['Overview', 'Schedule', 'History']) await full.getByRole('tab', { name: tab, exact: true }).click(); assert.equal(L.newsAsked, undefined, 'nothing is asked while it is off'); await done(); }
    await Promise.all([['light', 1440], ['dark', 320]].map(async ([theme, width]) => {
      const { L, full, to, clean, done } = await site(browser, { theme, width, before: async (page, L) => { ahead(page, L); await page.route('**/data/news_switch.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const PLAYER_NEWS_ON=true;' })); } }), star = L.snapshot.rosters.rows.find((p) => p.franchiseId === ME && p.position === 'RB'); L.star = star.playerId;
      await to(`player/${star.playerId}/news`); await full.getByRole('link', { name: /Made-up headline about him/ }).waitFor(); assert.equal(await full.getByRole('tab', { selected: true }).innerText(), 'News'); const said = await full.innerText();
      assert.match(said, /About .*\s+Made-up headline about him(\s+\(opens a new tab\))?\s+ESPN · \w+ Dec \d+, /); assert.match(said, /More about NE\s+Made-up headline about the team/); assert.doesNotMatch(said, /Copied article text|leaves ESPN/); assert.equal(await full.locator('.pp-news img').count(), 0);
      const link = full.locator('.pp-news a').first(); assert.equal(await link.getAttribute('href'), 'https://www.espn.com/nfl/story/_/id/1/made-up'); assert.equal(await link.getAttribute('rel'), 'noopener noreferrer'); await clean(); await done();
    }));
  } finally { await browser.close(); }
});
test('Compare: order, replace, folding groups, a kept view, an earlier season, and two players in focus', { skip: !tools }, async () => {
  const browser = await tools.pw.chromium.launch();
  try {
    await Promise.all([['light', 1440], ['dark', 1024], ['dark', 320]].map(async ([theme, width]) => {
      const { page, to, clean, done } = await site(browser, { theme, width }), region = page.locator('#players-region'); await to('players');
      await region.getByRole('button', { name: 'RB', exact: true }).click(); for (let i = 0; i < 3; i++) await region.locator('[data-pick]:not(:checked)').nth(i * 5).check(); await region.getByRole('button', { name: 'Open Compare' }).click();
      const table = region.getByRole('table', { name: 'Player comparison' }); await table.waitFor(); const names = () => table.locator('.pp-card .pp-nm').allInnerTexts(), first = await names();
      const change = async (item) => { await table.getByRole('button', { name: /^Change / }).first().click(); if (item === 'Replace') await clean(); await table.getByRole('button', { name: item, exact: true }).click(); };
      await change('Move right'); assert.deepEqual(await names(), [first[1], first[0], first[2]]); assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), `Change ${first[0]}`, 'focus stays with the player who moved');
      await change('Replace'); await page.locator('#compare-replace').waitFor(); await clean(); await table.getByRole('button', { name: 'Cancel', exact: true }).click(); assert.equal(await page.locator('#compare-replace').count(), 0);
      const fold = table.getByRole('button', { name: 'Consistency' }); assert.equal(await fold.getAttribute('aria-expanded'), 'true'); await fold.click(); assert.equal(await fold.getAttribute('aria-expanded'), 'false'); assert.equal(await table.getByRole('rowheader', { name: 'Top-12 weeks' }).count(), 0);
      await region.getByRole('button', { name: /^Layout/ }).click(); await region.getByRole('button', { name: /^Save as my view/ }).click(); await page.reload(); await page.waitForFunction(() => window.__upsReady === true); assert.equal(await region.locator('.pp-cmp').count(), 0, 'picks are for the visit'); await to('players');
      await region.getByRole('button', { name: 'RB', exact: true }).click(); for (let i = 0; i < 2; i++) await region.locator('[data-pick]:not(:checked)').nth(i * 5).check(); await region.getByRole('button', { name: 'Open Compare' }).click(); await table.waitFor(); assert.equal(await fold.getAttribute('aria-expanded'), 'false', 'the kept view'); await clean();
      await region.getByRole('button', { name: 'Focus two players' }).click(); const two = await region.getByLabel('Second player').locator('option').count(); assert.equal(two, 2); const who = await region.getByLabel('First player').inputValue(); await region.getByLabel('Second player').selectOption(who);
      assert.equal(await table.getByText('Difference', { exact: true }).count(), 1); assert.equal(await region.getByRole('button', { name: 'Focused: two players' }).getAttribute('aria-pressed'), 'true'); await clean();
      await region.getByRole('button', { name: 'Focused: two players' }).click(); assert.equal((await names()).length, 2, 'leaving focus restores the picks'); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); await done();
    }));
  } finally { await browser.close(); }
});
test('Player page: the game log sorts, changes view and opens a week; the contract in full; the compact row; a statistic found by name', { skip: !tools }, async () => {
  const browser = await tools.pw.chromium.launch();
  try {
    await Promise.all([['light', 1440], ['dark', 375]].map(async ([theme, width]) => {
      const { L, page, full, to, clean, done } = await site(browser, { theme, width }), star = L.snapshot.rosters.rows.find((p) => p.franchiseId === ME && p.position === 'RB');
      await to(`player/${star.playerId}/overview`); await full.locator('.pp-hero h1').waitFor(); const row = full.locator('.pp-bar');
      assert.match(await row.getAttribute('class'), /is-rest/, 'under the large header the row has no second name'); assert.equal(await row.getByRole('button', { name: 'Actions', exact: true }).isVisible(), true); assert.equal(await row.locator('.pp-nm').isVisible(), false);
      await page.waitForFunction(() => { const past = document.querySelector('.pp-hero').getBoundingClientRect().bottom; if (past > -1) scrollBy(0, past + 40); return past <= -1; }); await row.locator('.pp-nm').waitFor({ state: 'visible' });   // the large header grows when his records arrive, so scroll until it is really gone await full.getByRole('heading', { name: 'Where he stands' }).waitFor();
      await full.getByRole('tab', { name: 'Game log', exact: true }).click(); const log = full.getByRole('table', { name: /game log$/ }); await log.waitFor();
      const heading = (name) => log.getByRole('columnheader', { name, exact: true }), points = () => log.locator('tbody tr:not(.pp-detail) td:nth-child(3), tbody tr:not(.pp-detail) th + td + td').allInnerTexts();
      await log.getByRole('button', { name: 'Points', exact: true }).click(); assert.equal(await heading('Points').getAttribute('aria-sort'), 'descending'); assert.equal(await heading('Week').getAttribute('aria-sort'), 'none');
      const got = (await points()).map(parseFloat).filter(Number.isFinite); assert.ok(got.length > 3); assert.deepEqual(got, got.slice().sort((a, b) => b - a)); assert.equal(await page.evaluate(() => document.activeElement.textContent.trim().startsWith('Points')), true, 'the heading keeps the keyboard');
      const open = log.getByRole('button', { name: /open the details$/ }).first(), week = (await open.getAttribute('aria-label')).split(',')[0]; await open.click(); await log.getByText('NFL team that week').waitFor(); assert.equal(await log.getByRole('button', { name: `${week}, close the details` }).getAttribute('aria-expanded'), 'true'); await clean();
      for (const v of ['Fantasy', 'Usage', 'Red zone']) await choose(full, v); await clean();
      await full.getByRole('tab', { name: 'Contract', exact: true }).click(); for (const name of ['Remaining salary schedule', 'Contract structure']) await full.getByRole('heading', { name, exact: true }).waitFor(); await clean();
      await page.keyboard.press('Escape'); await page.getByRole('button', { name: /^Search/ }).first().click(); await page.locator('#srch-q').fill('yards per carry'); const hit = page.locator('.srch-hit', { hasText: 'Yards per carry' }); await hit.first().click(); await page.waitForFunction(() => location.hash === '#/statistics'); await page.getByRole('heading', { name: 'Statistics', level: 1 }).waitFor(); await done();
    }));
  } finally { await browser.close(); }
});
test('Compare: four players of different positions, highlights only what compares each with his own position', { skip: !tools }, async () => {
  const browser = await tools.pw.chromium.launch();
  try {
    await Promise.all([['light', 1440], ['dark', 375]].map(async ([theme, width]) => {
      const { page, to, clean, done } = await site(browser, { theme, width }), region = page.locator('#players-region'); await to('players');
      const pick = async (n) => { for (let i = 0; i < n; i++) await region.locator('[data-pick]:not(:checked)').nth(i * 15).check(); };
      await region.getByRole('button', { name: 'RB', exact: true }).click(); await pick(2); await region.getByRole('button', { name: 'Open Compare' }).click(); const table = region.getByRole('table', { name: 'Player comparison' }); await table.waitFor();
      await table.getByText(/^(’|20)23$/).first().waitFor(); assert.equal(await table.locator('thead th').count(), 2); assert.ok(await table.locator('.is-best').count() > 1, 'one position: the higher figure stands out'); for (const row of ['Salary, 2026', 'Signed through', 'Points per $1,000', 'Total contract value']) assert.equal(await table.getByRole('row').filter({ has: page.getByRole('rowheader', { name: row, exact: true }) }).locator('.is-best').count(), 0, row); await clean();
      await to('players'); await region.getByRole('button', { name: 'WR', exact: true }).click(); await pick(2); await region.getByRole('button', { name: 'Open Compare' }).evaluate((n) => { n.scrollIntoView({ block: 'end' }); n.click(); }); await table.waitFor(); assert.equal(await page.evaluate(() => document.querySelector('.kit-tabs [aria-current="page"]').getBoundingClientRect().top >= 0), true, 'it opens where the page starts'); assert.equal(await table.locator('thead th').count(), 4);
      const lit = await table.locator('tr:has(.is-best) th[scope=row]').allInnerTexts(); assert.ok(lit.every((t) => t === 'Against rostered players at his position'), lit.join()); assert.match(await region.innerText(), /different positions/); await clean();
      // who is in which column stays on screen for the whole table, in the same places as the columns, with no sideways scroll
      const strip = region.locator('.pp-strip'); await strip.waitFor({ state: 'hidden' }); assert.equal(await strip.isVisible(), false, 'not while the cards themselves show'); const last = table.getByRole('row').last();
      for (const at of [table.getByRole('rowheader', { name: 'Last 4 games' }), last]) { await at.evaluate((n) => { n.scrollIntoView({ block: 'start' }); scrollBy(0, -120); }); await strip.waitFor({ state: 'visible' }); await page.waitForTimeout(100);
        assert.ok(Math.abs(await strip.evaluate((n) => n.getBoundingClientRect().top)) < 2, 'at the top of the page'); assert.deepEqual(await strip.locator('b').evaluateAll((l) => l.map((n) => n.scrollWidth > n.clientWidth + 1)), [false, false, false, false]); }
      const edges = (s) => region.locator(s).evaluateAll((l) => l.map((n) => Math.round(n.getBoundingClientRect().left))), cols = await edges('.pp-cmp thead th'), over = await edges('.pp-strip-p'); assert.ok(cols.every((x, i) => Math.abs(x - over[i]) < 4), `${cols} / ${over}`); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); await clean();
      // a week is straight below itself for every player, and each picture says its figures
      const weeks = await region.locator('.pp-lane .pp-ch[aria-label^="Points by week"]').evaluateAll((l) => l.map((n) => [...n.querySelectorAll('text')].filter((t) => t.textContent === '5' && t.getAttribute('y') === '92').map((t) => Math.round(t.getBoundingClientRect().left)))); assert.equal(weeks.length, 4); assert.ok(weeks.every((w) => w[0] === weeks[0][0]), JSON.stringify(weeks));
      await table.getByRole('button', { name: /^Change / }).first().click(); await table.getByRole('button', { name: 'Remove', exact: true }).click(); assert.equal(await table.locator('thead th').count(), 3); assert.equal(await page.evaluate(() => document.activeElement.id), 'compare-add'); await done();
    }));
  } finally { await browser.close(); }
});
