// The player page as Quick look, as a window and as a full page, and Compare, with a made-up league that answers. No player, photo or owner here is real.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools, runAxe } from './harness.mjs';
import { PICTURE_HOSTS } from '../../scripts/lib/dist_config.mjs';
import { simLeague, simSite, SIGN_IN, NOW, ME, signInAs } from './sim_league.mjs';
import { madeUpModule } from '../fixtures/contract_history_made_up.mjs';
import { SIM_FRANCHISES } from '../../src/data/sim_franchises.js';
const tools = loadTools();
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

async function site(browser, { theme = 'light', width = 1440, height = 1000, pictures = true, down = [], before = null } = {}) {
  const L = simLeague(), answer = L.answer, sums = { targets: 60, receptions: 40, rec_yds: 500, rush_att: 90, rush_yds: 400, rush_tds: 3, pass_att: 200, pass_cmp: 120, pass_yds: 1500, def_tackles_total: 40 };
  L.snapshot.playerScores.rows.forEach((r, i) => { const got = (r.weeks = r.weeks.map((v) => (v === null ? null : v + (i % 7)))).filter((v) => v !== null); if (got.length) { r.points = got.reduce((a, b) => a + b, 0); r.ppg = r.points / got.length; } });   // so that somebody scores more than somebody else
  L.answer = (method, u, body) => {
    const id = u.searchParams.get('mfl_id'), only = u.searchParams.get('PLAYERS'), at = u.searchParams.get('TYPE') === 'players' && only ? 'bio' : u.pathname; if (down.includes(at)) return Promise.resolve([500, { ok: false }]);
    if (at === 'bio') return Promise.resolve([200, { players: { player: only.split(',').map((id_) => ({ id: id_, name: 'Last, First', position: 'RB', team: 'SEA', jersey: '7', birthdate: '915148800', height: '72', weight: '210', college: 'Made Up', draft_year: '2021', draft_round: '2', draft_pick: '5', espn_id: '4242' })) } }]);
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
    await to('front-office/roster'); const names = page.locator('.rp-results [data-player]'); await names.first().click(); await quick.waitFor();
    assert.equal(await page.getByRole('dialog').count(), 0, 'not a window: the page beside it stays usable'); assert.equal(await chosen(), 'Contract'); const first = await names.nth(0).innerText(), second = await names.nth(1).innerText();
    assert.equal(await focus(), first); assert.equal(await page.locator('.rp-results tr.is-shown').count(), 1); assert.ok(await dockWidth() >= 560); await clean();
    // the salary and the name stay on the page; anything hidden to make room is named
    assert.ok(await page.locator('.rp-results thead th[data-column="name"]').isVisible());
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
      const cuts = page.waitForResponse(/cut-window/);   // the page draws once more when it learns whether cuts are open: measure after that, not during it
      await to(`player/${star.playerId}/overview`); await full.locator('.pp-hero h1').waitFor(); await full.getByText('NFL draft: 2021, round 2, pick 5').waitFor(); await full.locator('.pp-ch').waitFor();
      assert.equal(await full.locator('h1').count(), 1); assert.match(await full.locator('.pp-hero').innerText(), /#7/);
      await (await cuts).finished(); await page.waitForTimeout(200);
      if (width >= 375) assert.deepEqual(await full.getByRole('tab').evaluateAll((l) => l.filter((n) => { const r = n.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1 || document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('[role=tab]') !== n; }).map((n) => n.textContent)), [], 'every section shows and can be pressed'); await page.waitForFunction(() => document.querySelector('.pp-hero .pp-shot img:not(.is-waiting)')); await clean();
      for (const mode of ['Finish', 'UPS team', 'Points']) { await full.getByRole('radio', { name: mode, exact: true }).evaluate((n) => n.scrollIntoView({ block: 'center' })); await choose(full, mode); assert.match(await full.locator('.pp-ch').getAttribute('aria-label'), new RegExp('^' + mode)); }
      for (const [tab, words] of [['Performance', /Statistics[\s\S]*UPS seasons[\s\S]*2025\s+16\s+160\.0\s+RB12\s+10\.0/], ['Game log', /Week by week[\s\S]*UPS team/], ['Contract', /Terms[\s\S]*Contracts from earlier seasons aren’t in this version of the site/], ['Schedule', /Season schedule/], ['History', /One season has no record/]]) {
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
    await full.getByRole('tab', { name: 'Overview' }).click(); await full.locator('.pp-shot .pp-num:not([hidden])').waitFor(); assert.equal(await full.locator('.pp-shot .pp-num').innerText(), '7'); await full.locator('.pp-shot img').waitFor({ state: 'detached' }); await clean(); await done();
  } finally { await browser.close(); }
});
/** The private build's own names for past seasons, made up here. 2023's is one it holds back, and 2022 has none. */
const pastNames = (page) => page.route('**/js/data/draft_book.js', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const DRAFT_BOOK={season:2026,through:2025,teams:{2025:{'0002':['Old Team Name','a']},2024:{'0002':['Older Team Name','a']},2023:{'0002':['Former name under review','a']}},picks:[],trades:{through:0,rows:[]},former:{},rookies:null};" }));
test('Player page: the depth chart, and the trade block from the Actions menu', { skip: !tools }, async () => {
  const browser = await tools.pw.chromium.launch();
  try {
    await Promise.all([['light', 1440], ['dark', 375], ['light', 320]].map(async ([theme, width]) => {
const { L, page, full, to, clean, done } = await site(browser, { theme, width, before: pastNames }), star = L.snapshot.rosters.rows.find((p) => p.franchiseId === ME && p.position === 'RB'), mate = L.snapshot.rosters.rows.find((p) => p.franchiseId !== ME && p.position === 'RB'); L.market = true;
      L.depth = [{ side: 'offense', label: 'Offense', rows: [{ slot: 'RB', pos: 'RB', players: [{ name: mate.name, mfl: mate.playerId, injury: '' }, { name: star.name, mfl: star.playerId, injury: '' }, { name: 'Not Listed Here', mfl: '', injury: 'Out' }] }] }];
      await to(`player/${star.playerId}/contract`); await full.locator('h1').waitFor();
      await full.getByRole('tab', { name: 'Overview', exact: true }).click(); await full.getByText('(Out)').waitFor(); assert.match(await full.innerText(), /1\. .*, 2\. .*, 3\. Not Listed Here \(Out\)/); await clean();
      await full.getByRole('button', { name: 'Actions', exact: true }).click(); await clean(); await full.getByRole('button', { name: /^Put on the trade block/ }).click(); await page.locator('#market-panel').getByRole('button', { name: `Undo ${star.name}`, exact: true }).waitFor(); await clean(); await done();
    }));
  } finally { await browser.close(); }
});
test('Player page: a long name and a long injury never push the buttons off the page, and a figure is whole or not there', { skip: !tools }, async () => {
  const browser = await tools.pw.chromium.launch();
  try {
    const { L, page, full, to, done } = await site(browser, { theme: 'light', width: 1440 }), star = L.snapshot.rosters.rows.find((p) => p.franchiseId === ME && p.position === 'RB'); await to(`player/${star.playerId}/history`); await full.locator('.pp-con').waitFor();
    for (const width of [1440, 1280, 1201, 1024, 820, 768, 375, 320]) {   // one page, made narrower: the long words go in and are measured in the same step, so no redraw comes between
      await page.setViewportSize({ width, height: 900 }); await page.waitForFunction((w) => innerWidth === w && document.documentElement.scrollWidth <= innerWidth, width);   // the site's top bar fits itself a moment after a resize
      const seen = await page.evaluate(() => {
        const e = document.querySelector('.pp-full .pp-con'), r = (x) => x.getBoundingClientRect(); e.querySelector('.pp-nm').firstChild.textContent = 'Bartholomew Longname-Worthington'; for (const x of e.querySelectorAll('.pp-inj')) x.textContent = 'Injured reserve · Lower leg';
        const own = e.querySelector('.pp-f'), all = own.parentElement; e.querySelectorAll('.pp-f.is-extra').forEach((n) => n.remove()); for (const [b, s] of [['QB32', '154.6 PTS'], ['$38,000', 'in 2026, $62,000, $86,000'], ['vs CLE', 'Week 16']]) { const n = own.cloneNode(true); n.className = 'pp-f is-extra'; n.replaceChildren(Object.assign(document.createElement('b'), { textContent: b }), Object.assign(document.createElement('small'), { textContent: s })); all.append(n); }   // as many figures as a real player has
        const fs = e.querySelector('.pp-fs'), box = fs && r(fs); return { over: document.documentElement.scrollWidth - innerWidth, last: Math.max(...[...e.querySelectorAll('.pp-z button')].map((b) => r(b).right)) - innerWidth, wide: innerWidth, cut: fs && getComputedStyle(fs).display === 'flex' ? [...e.querySelectorAll('.pp-f')].filter((f) => r(f).top < box.bottom - 2 && r(f).top >= box.top - 2 && r(f).right > box.right + 1).length : 0 };
      });
      assert.equal(seen.wide, width); assert.ok(seen.over <= 0 && seen.last <= 0, `${width}: ${JSON.stringify(seen)}`); assert.equal(seen.cut, 0, `no figure cut at ${width}`);
    }
    await done();
  } finally { await browser.close(); }
});
test('Player page: a contract with a correction nobody has approved says so, and names the approved history; one without says nothing', { skip: !tools }, async () => {
  const browser = await tools.pw.chromium.launch();
  try {
    const newer = (t) => t.replace('\\"first\\":2011', '\\"baseline\\":\\"3.2-made-up\\",\\"first\\":2011'), marked = (t) => newer(t).replace('\\"k\\":\\"202309200900-CLM\\"', '\\"v\\":1,\\"k\\":\\"202309200900-CLM\\"');
    for (const [change, want] of [[marked, true], [newer, false]]) {
      const star = { id: null }, { page, full, to, done } = await site(browser, { theme: 'light', width: 1280, before: async (p, L) => { star.id = L?.snapshot?.rosters?.rows?.find((x) => x.franchiseId === ME && x.position === 'RB')?.playerId; await withHistory({ 501: star.id }, change)(p); } });
      await to(`player/${star.id}/history`); await full.locator('.pk-list, .pk-career').first().waitFor(); const text = (await full.locator('.pp-waiting').allInnerTexts()).join('');
      if (want) assert.match(text, /^Not approved yet: 1 of the 5 reviewed contracts has a proposed correction \(2023\)\. This page shows history .+; the approved one is 3\.2-made-up\.$/); else assert.equal(text, '');
      await done(); await page.close().catch(() => {});
    }
  } finally { await browser.close(); }
});
test('Market: any list with an age column reads the ages of the players it shows', { skip: !tools }, async () => {
  const browser = await tools.pw.chromium.launch();
  try {
    const { page, to, done } = await site(browser, { theme: 'light', width: 1280 }); await to('market'); await page.locator('.mk-asks button', { hasText: 'Low-cost MYM' }).click(); await page.locator('.mk-more > summary').click(); await page.locator('#market-who').selectOption('all'); await page.keyboard.press('Escape');
    const ages = page.locator('.market-ledger tbody td[data-column="age"]'); await ages.first().waitFor(); await page.waitForFunction(() => { const t = [...document.querySelectorAll('.market-ledger tbody td[data-column="age"]')].map((n) => n.innerText.trim()); return t.length > 0 && t.every((v) => /^\d+$/.test(v)); }); await done();
  } finally { await browser.close(); }
});
/** Opens everything on the player page in one step on the live page. Through a locator the section can be redrawn between finding it and opening it, and then a copy nobody sees is opened. The page itself keeps what is open. */
const unfold = (page) => page.evaluate(() => { for (const d of document.querySelectorAll('.pp-full details')) d.open = true; });
const NAMES_THEN = "export const DRAFT_BOOK={season:2026,through:2025,teams:Object.fromEntries(Array.from({length:15},(_,i)=>[2011+i,Object.fromEntries(Array.from({length:12},(_,t)=>[String(t+1).padStart(4,'0'),['Team '+(t+1)+(i<8?' Then':''),'a']]))])),picks:[],trades:{through:0,rows:[]},former:{},rookies:null};";
const withHistory = (ids, change = (t) => t) => async (p) => { await p.route('**/js/data/draft_book.js', (r) => r.fulfill({ contentType: 'text/javascript', body: NAMES_THEN })); await p.route('**/js/data/contract_history_book.js', (r) => r.fulfill({ contentType: 'text/javascript', body: change(madeUpModule(ids)) })); };
test('Player page: his UPS career, contract by contract, with what isn’t confirmed said beside it, at every width', { skip: !tools }, async () => {
  const browser = await tools.pw.chromium.launch(), rows = simLeague().snapshot.rosters.rows.filter((p) => p.franchiseId === ME && p.position === 'RB'), [a, b, c, d] = rows.map((p) => p.playerId), mine = SIM_FRANCHISES.find((f) => (f.franchiseId ?? f.id) === ME).name;
  try {
    await Promise.all([['light', 1440], ['dark', 1100], ['light', 900], ['dark', 768], ['hc', 375], ['light', 320]].map(async ([theme, width]) => {
      const { page, full, to, clean, done } = await site(browser, { theme, width, before: withHistory({ 501: a, 502: b, 503: c, 506: d }, (t) => t.replace('n\\":[2,2027]', `n\\":[${Number(ME)},2026]`)) }), box = full.locator('section.pp-s', { has: page.getByRole('heading', { name: 'Contract history', exact: true }) }), said = async () => (await box.innerText()).replace(/\s+/g, ' ');
      for (const tab of ['history', 'contract']) {
        await to(`player/${a}/${tab}`); await box.waitFor(); assert.match(await said(), /5 contracts with 6 UPS teams, 2019 to 2026\./); assert.equal(await box.locator('.pk-now').count(), 1); assert.equal(await box.locator('.pk-card').count(), 3, 'two contracts, and two short stays together'); assert.equal(await box.locator('.pk-card[open]').count(), 0, 'closed to start with');
        // the contract he has now: the price he was won for, then the agreement with its own structure and yearly pay, then each change with the full pay from then on
        await box.getByText('How it got here').click(); const now = (await box.locator('.pk-now').innerText()).replace(/\s+/g, ' '); assert.match(now, /Won in the Free Agent Auction for \$10,000 by Team 2 Jul 25, 2025 Contract agreement Jul 26, 2025 by Team 2 2 years, front-loaded, through 2026 2025 \$15,000 2026 \$5,000 Reconstructed Extended through 2027, then flipped Sep 1, 2025, 10:52 p\.m\. ET by Team 2 Both were asked for together, on one form\. The extension 2025 \$15,000 2026 \$5,000 2027 \$20,000 Reconstructed Final terms, flipped 2025 \$15,000 2026 \$20,000 2027 \$5,000/); assert.equal(await box.locator('.pk-now .pk-behind[open]').count(), 0, 'the evidence is folded away'); await box.locator('.pk-now').getByText('Where each step comes from').click(); assert.match((await box.locator('.pk-now .pk-behind').innerText()).replace(/\s+/g, ' '), /From the league’s contract forms\. Filed Sep 1, 2025, 10:52 p\.m\. ET\. 2025: the team’s filing\. 2026: the commissioner’s reply\. 2027: worked out from other records\. The final terms add up to \$25,000.* = \$25,000\. .*Final terms: MFL charged \$16,000 in 2025\./); assert.equal(now.match(/From MFL, today$|From MFL, today /g)?.length, 1); assert.equal(await box.locator('.pk-now tbody tr').filter({ hasText: /^\s*2026/ }).count(), 1, 'this season is there once');
        const first = box.locator('.pk-card').last(); await first.locator('summary').focus(); await page.keyboard.press('Enter'); const old = (await first.innerText()).replace(/\s+/g, ' ');
        assert.match(old, /Commissioner ruling\. The commissioner let this contract stand as filed\./); assert.match(old, /Drafted in the UPS Rookie Draft by Team 2 Jun 2, 2019 3 years, flat, through 2021 2019 \$5,000 2020 \$5,000 2021 \$5,000 T3 Traded to Team 3 Nov 10, 2020 From Team 2\. Extended through 2022/); assert.match(old, /Extended through 2022 Between Nov 10, 2020 and Nov 20, 2020, while with Team 3 2020 \$5,000 2021 Not on record 2022 \$12,000 Reconstructed/); assert.match(old, /Restructured Aug 1, 2021 by Team 3 2021 \$8,000 2022 \$12,000 Requested The request is on file/);
        assert.match(old, /2021 salary, disputed: \$8,000 is used here\. MFL’s record says \$10,000\./); assert.match(old, /2022 contract length, disputed: through 2023 is used here\. Another record says through 2022\./); assert.doesNotMatch(old, /same franchise/);
        await box.getByRole('button', { name: 'Oldest first' }).click(); assert.match(await box.locator('.pk-card').first().innerText(), /2019–22/); await box.getByRole('button', { name: 'Newest first' }).click();
        await unfold(page); assert.doesNotMatch(await said(), /undefined|null|NaN|DR-MADEUP|0002|\bOI-/); assert.deepEqual(await box.evaluate((e) => [...e.querySelectorAll('.pp-scroll,.pk-pay-by')].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => [x.scrollWidth, x.clientWidth, x.innerText.replace(/\s+/g, ' ').slice(0, 160)])), [], `no sideways scroll at ${width} on ${tab}`); await clean();
      }
      await to(`player/${b}/history`); await box.getByText('Placed on Team 8 Then’s roster by the commissioner').waitFor({ state: 'attached' }); await unfold(page); let t = await said();
      assert.match(t, /2012 .*Team 8 Then Unknown Unknown Unknown Unknown/); assert.match(t, /Its length and salary aren’t on record/); assert.match(t, /2012, Weeks 4–6: \$2,000 or \$9,000\. The day it changed isn’t on record/); assert.match(t, /His 2012 salary went from \$2,000 to \$9,000\./); assert.match(t, /One year is what a contract gets by rule/); assert.match(t, /2011 and 2012 are the thinnest/); assert.doesNotMatch(t, /\$0/); await clean();
      await to(`player/${d}/history`); await box.locator('.pk-now').waitFor(); await unfold(page); t = await said(); assert.match(t, /^Contract history 1 contract with 4 UPS teams/); assert.match(t, new RegExp(`Current contract ${mine}`)); assert.match(t, /Team 4 became Pure Greatness in 2026\. It is the same franchise, so that wasn’t a trade\./, 'a new name between his last reviewed season and a trade is said'); assert.equal(t.match(/same franchise/g).length, 1, 'a trade is never called a new name'); assert.doesNotMatch(t, new RegExp(`became ${mine}`)); await clean();
      // tagged, then won by another team: two contracts, each telling its own story. Then years added with a trade, and a salary the commissioner set
      await to(`player/${c}/history`); await box.getByText('Lost in tag auction').waitFor(); await unfold(page); t = await said(); assert.match(t, /Tagged for 2013 Jun 1, 2013 by Team 1 Then It opened at \$35,000\. \S* ?Contract ended\. Another team won him in the tag auction 2013 tag auction/); assert.doesNotMatch(t, /Next:|Tag price|in the tag auction Jun 10, 2013|Jun 10, 2013 Contract ended/);
      assert.match(t, /Extended through 2014 Jun 20, 2013, as part of the trade by Team 7 Then 2013 \$40,000 2014 \$60,000/); assert.match(t, /From the league’s forum\. 2013: MFL’s record\. 2014: the team’s filing\. MFL’s record shows the same for 2014\. The trade offer’s own message asks for it\. The exact time it was agreed isn’t on record\. The league got the paperwork Jun 20, 2013, 7:12 p\.m\. ET\./); assert.match(t, /Traded to Team 1 Then Jun 20, 2013, 8:06 a\.m\. ET/); assert.match(t, /\$60,000 Commissioner resolved MFL recorded \$45,000/); assert.match(t, /1 commissioner resolved/); assert.doesNotMatch(t, /Every reviewed season is confirmed/);
      await clean(); await done();
    }));
  } finally { await browser.close(); }
});
test('League › History › Tags: every tag with its outcome, counted by tag and by player, and narrowed by every choice, at every width', { skip: !tools }, async () => {
  const browser = await tools.pw.chromium.launch();
  try {
    await Promise.all([['light', 1440], ['dark', 768], ['hc', 375], ['light', 320]].map(async ([theme, width]) => {
      const { page, to, clean, done } = await site(browser, { theme, width, before: withHistory({}) }), box = page.locator('.tg'), said = async () => (await box.innerText()).replace(/\s+/g, ' '), rows = box.locator('.tg-table tbody tr');
      await to('league/history/tags'); await box.waitFor(); assert.equal(await rows.count(), 4); const phone = width < 600; if (phone) { const top = (await rows.first().boundingBox()).y; assert.ok(top <= 480, `the first tag starts ${top} down the page`); assert.match(await said(), /Totals: 4 carried out, 2 kept/); await box.getByText('Filters', { exact: true }).click(); await box.getByText(/^Totals:/).click(); } let t = await said(); assert.match(t, /Tags carried out 4 3 different players/); assert.match(t, /In back-to-back seasons 1/); assert.doesNotMatch(t, /not carried out|taken back|not valid/i); assert.doesNotMatch(t, /undefined|null|NaN|\b000\d\b/);
      assert.match(t, /Won by another team By .{2,40}, for \$40,000, Jun 10, 2013/); assert.match(t, /Given up before the auction A made-up note\./); assert.match(t, /2 seasons in a row/); await clean();
      const only = async (id, value, n) => { await page.selectOption(id, value); assert.equal(await rows.count(), n, `${id} ${value}`); await page.selectOption(id, 'all'); };
      if (phone) { await page.selectOption('#tg-season', '2021'); assert.match(await said(), /Filters \(1 chosen\)/); await page.selectOption('#tg-season', 'all'); } await only('#tg-season', '2021', 1); await only('#tg-team', '0007', 1); await page.selectOption('#tg-team', '0007'); assert.match(await said(), /0 tagged by this team, 1 won from other teams\. The totals count only its own\./); await page.selectOption('#tg-team', '0001'); assert.doesNotMatch(await said(), /won from other teams/); await page.selectOption('#tg-team', 'all'); await only('#tg-type', 'franchise', 2); await only('#tg-price', 'mid', 1); await only('#tg-out', 'kept', 2); await only('#tg-out', 'row', 1); await only('#tg-out', 'lost', 1);
      await box.locator('#tg-who').fill('504'); assert.equal(await rows.count(), 2); await page.selectOption('#tg-season', '2013'); assert.match(await said(), /Nothing on record fits these choices/); await box.getByRole('button', { name: 'Clear choices' }).click(); assert.equal(await rows.count(), 4); assert.equal(await box.getByRole('button', { name: 'Clear choices' }).isVisible(), false);
      if (!phone) await box.getByText('How they came out').click(); await box.getByText('How tagging has worked').click(); assert.match(await said(), /by choice, not because time ran out/); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `no sideways scroll at ${width}`); await clean(); await done();
    }));
    const { page, to, done } = await site(browser, { width: 1440 }); await to('league/history/champions'); await page.getByRole('heading', { name: 'League', exact: true }).waitFor(); assert.equal(await page.getByRole('button', { name: 'Tags', exact: true }).count(), 0, 'a build with no history doesn’t offer it'); await done();
  } finally { await browser.close(); }
});
test('someone who isn’t in MFL’s list any more: found by name in search, his own page with his career and nothing about today; an ID nobody has is still not found', { skip: !tools }, async () => {
  const browser = await tools.pw.chromium.launch();
  try {
    await Promise.all([['light', 1440], ['dark', 375], ['hc', 320]].map(async ([theme, width]) => {
      const { page, full, to, clean, done } = await site(browser, { theme, width, before: withHistory({ 501: '88501', 502: '88502', 503: '88503', 504: '88504', 505: '88505', 506: '88506' }, (t) => { const at = '[{\\"e\\":\\"G\\",\\"d\\":20130601'; assert.ok(t.includes(at)); return t.replace(at, '[{\\"e\\":\\"A\\",\\"d\\":2011,\\"t\\":1,\\"y\\":2012,\\"l\\":\\"f\\",\\"s\\":[[2011,1],[2012,1]]},' + at.slice(1)); }) });   // an agreement whose day nobody recorded
      await page.keyboard.press('/'); await page.locator('#srch-q').fill('503'); const group = page.locator('.srch-res section', { hasText: 'Earlier players' }); await group.getByRole('link', { name: /503 Sample/ }).click(); await full.waitFor(); assert.match(page.url(), /#\/player\/88503\/history$/);
      assert.equal(await full.locator('h1').innerText(), '503 Sample'); const t = (await full.innerText()).replace(/\s+/g, ' '); assert.match(t, /RB · Not in MFL’s current player list/); assert.match(t, /2 contracts with 2 UPS teams, 2011 to 2014/); assert.match(t, /2011–12 Lost in tag auction .*Through 2012/); assert.doesNotMatch(t, /to now|From MFL, today|undefined|null|Watch|Compare/); await clean();
      await unfold(page); const undated = (await full.innerText()).replace(/\s+/g, ' '); assert.match(undated, /Contract agreement 2011 by [^.]+\. The day isn’t on record\. 2 years, flat, through 2012/, 'the team first, then what isn’t known'); assert.doesNotMatch(undated, /on record by/);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `fits ${width}`);
      await to('player/88501/contract'); await full.getByRole('heading', { name: '501 Sample' }).waitFor(); assert.match(await full.innerText(), /5 contracts with 5 UPS teams, 2019 to 2025/); await clean();
      await to('player/88504/history'); await full.getByRole('heading', { name: '504 Sample' }).waitFor(); await unfold(page); assert.equal(await full.locator('.pp-table.is-career').evaluateAll((l) => l.filter((n) => n.scrollWidth > n.parentElement.clientWidth + 1).length), 0, `a season’s labels stay inside the card at ${width}`); const tags = (await full.innerText()).replace(/\s+/g, ' '); assert.match(tags, /Years added before the season, through 2027 Aug 11, 2025 by Team 9 2025 \$4,000 2026 \$4,000 2027 \$13,000/); assert.match(tags, /Mid-Year Multi through 2027 Oct 22, 2025 by Team 7 Flat His 2025 salary went from \$4,000 to \$6,000\. 2025 \$6,000 2026 \$6,000 2027 \$6,000/);
      // a tag his team kept is a step on the contract he had, with how it came out. Where he went next is his next contract’s to say.
      assert.match(tags, /Transition tag for 2021 May 1, 2021 by Team 1 It opened at \$38,000\. Tag price \$41,000\. His team kept him\. 2021 \$41,000 Requested The request is on file/); assert.doesNotMatch(tags, /not carried out|taken back/); assert.match(tags, /Tagged by Team 1, then won in the tag auction for \$61,000 by Team 8/); assert.match(tags, /No removal is logged, so the day isn’t on record/);
      assert.match(tags, /Drafted in the UPS Rookie Draft by Team 6 Jun 28, 2023 3 years, through 2025 2023 \$2,000 2024 Not on record 2025 Not on record/); assert.match(tags, /Cut, no games/); assert.doesNotMatch(tags, /before Week 1|undefined|null/); await clean();
      // the season being played: its salary is shown and labeled, and it is never called a disagreement. Two steps on one day carry their times
      await to('player/88505/history'); await full.getByRole('heading', { name: '505 Sample' }).waitFor(); await unfold(page); const live = (await full.innerText()).replace(/\s+/g, ' ');
      assert.match(live, /4 contracts with 5 UPS teams, 2024 to 2026/); assert.match(live, /2026 Not yet reviewed .*\$6,000 2026 2026 isn’t reviewed yet\. This is what the contract called for, until it ended Oct 11, 2026\./); assert.doesNotMatch(live, /Where the records differ/); assert.match(live, /Oct 29, 2026, 9:10 a\.m\. ET From .+ Mid-Year Multi through 2027 Oct 29, 2026, 6:05 p\.m\. ET by .+ 2026 \$27,000 2027 \$27,000/); assert.match(live, /He was still under this contract on Dec 26, 2026, when this history was last checked\. MFL’s copy here doesn’t have him on a team/); assert.doesNotMatch(live, /\.\.|no games|undefined|null/); assert.match(live, /Contracts that began after 2025 haven’t been reviewed yet/); await clean();
      await to('player/99999999/history'); await page.getByText('That player isn’t in the league data.').waitFor(); await done();
    }));
  } finally { await browser.close(); }
});
test('today’s figures don’t change with the history there, missing, altered or broken: cap, contracts, cut prices, tags, trades and the player’s own terms', { skip: !tools }, async () => {
  const browser = await tools.pw.chromium.launch(), [a, b, c] = simLeague().snapshot.rosters.rows.filter((p) => p.franchiseId === ME && p.position === 'RB').map((p) => p.playerId), ids = { 501: a, 502: b, 503: c }, seen = [];
  const PAGES = ['front-office/roster', 'front-office/decisions-and-cap-plan', 'players/contracts', 'front-office/adjustments-and-penalties', 'rookie-draft/all-picks', 'front-office/activity-and-history', 'market/trade-war-room', 'market/free-agents', 'league/franchises'];
  try {
    for (const change of [(t) => t, () => 'export const CONTRACT_HISTORY_TEXT = null;', (t) => t.replace(/\b(?:5|8|12|15|20)\b(?=[,\]])/g, '99').replaceAll('2027', '2029'), () => 'export const CONTRACT_HISTORY_TEXT = "not a history";']) {
      const { page, full, to, done } = await site(browser, { before: withHistory(ids, change) }), got = [];
      for (const at of PAGES) { await to(at); await page.waitForTimeout(250); assert.ok(page.url().endsWith('#/' + at), page.url()); got.push((await page.locator('main').innerText()).replace(/\s+/g, ' ').replace(/\bas of (9:59|10:00) AM ET/, 'as of 10:00 AM ET')); }   // the made-up clock starts on the hour, so a page may be read a moment either side of it
      for (const id of [a, b, c]) { await to(`player/${id}/contract`); await full.locator('h1').waitFor(); await page.waitForTimeout(150); got.push(await page.evaluate(() => [...document.querySelectorAll('.pp-full section.pp-s')].filter((s) => !/^Contract history/.test(s.innerText)).map((s) => s.innerText.replace(/\s+/g, ' ')).join(' | '))); }
      seen.push(got); await done();
    }
    assert.ok(seen[0].every((t) => t.length > 200), 'every page drew'); assert.equal(new Set(seen[0]).size, seen[0].length, 'each page is its own'); assert.ok(seen[0].some((t) => /\$\d/.test(t))); for (const other of seen.slice(1)) assert.deepEqual(other, seen[0]);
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
      await page.waitForFunction(() => { const past = document.querySelector('.pp-hero').getBoundingClientRect().bottom; if (past > -1) scrollBy(0, past + 40); return past <= -1 && document.querySelector('.pp-full .pp-bar .pp-nm').checkVisibility({ visibilityProperty: true }); }); assert.equal(await row.locator('.pp-nm').isVisible(), true);   // the large header grows when his records arrive, so scroll until it is really gone await full.getByRole('heading', { name: 'Where he stands' }).waitFor();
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
