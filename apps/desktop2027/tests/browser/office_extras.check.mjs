// The newest Front Office pieces in a real browser: sending a player to the taxi squad up to the switched-off send, the rookie option, spending by position,
// rulings, byes, and every wide table at 320 pixels with each column's name still beside its value. Made-up league; the sign-in is a stand-in that can't send.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools, runAxe } from './harness.mjs';
import { createLocalPreview } from '../../scripts/preview_standings.mjs';
import { season } from './sample_league.mjs';
const tools = loadTools(), ME = '0001';

test('Front Office extras: taxi review, rookie option, league tables and a phone without sideways scrolling', { skip: !tools, timeout: 110000 }, async () => {
  const { s } = season(), mine = s.rosters.rows.filter((p) => p.franchiseId === ME), rookie = mine.find((p) => p.position === 'LB'), first = mine.find((p) => p.position === 'WR'), moved = mine.find((p) => ['CB', 'S'].includes(p.position));
  s.contracts.rows = s.contracts.rows.map((c) => ([rookie.playerId, moved.playerId].includes(c.playerId) ? { ...c, contractStatus: 'Rookie-Draft', remainingYears: 3, term: 3, salarySchedule: [2000, 2000, 2000], currentSalary: 2000, tcv: 6000 } : c.playerId === first.playerId ? { ...c, contractStatus: 'Rookie-Draft', remainingYears: 2, term: 3, salarySchedule: [11000, 11000], currentSalary: 11000, tcv: 33000 } : c));
  s.draft.history = [[rookie, 2026, 3], [first, 2025, 1], [moved, 2026, 4]].map(([p, year, round]) => ({ year, round, slot: 1, playerId: p.playerId, name: p.name, position: p.position, franchiseId: ME, teamName: 'Sample Team' }));
  // ten more on the active roster: a team can't go below 27, so with 18 he would have to stay
  const like = s.contracts.rows.find((c) => c.playerId === mine[0].playerId);
  for (let i = 0; i < 10; i++) { s.rosters.rows.push({ ...mine[0], playerId: `9${i}00`, name: `Sample Extra ${i}` }); s.contracts.rows.push({ ...like, playerId: `9${i}00` }); }
  // he was active for two weeks only, so two of his three call-ups are used
  for (const l of [...s.playerScores.lineups, ...s.postseasonLineups.rows]) if (l.week > 2) l.players = l.players.filter((p) => p.playerId !== rookie.playerId);
  // the other was active once, for no points, in a week his team today was off
  moved.nflTeam = 'DEN'; for (const l of [...s.playerScores.lineups, ...s.postseasonLineups.rows]) l.players = l.players.filter((p) => p.playerId !== moved.playerId).concat(l.week === 10 && l.franchiseId === ME ? [{ playerId: moved.playerId, points: 0, status: 'nonstarter' }] : []);
  const server = createLocalPreview(s, { reviewZip: null }); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port, errors = [], asked = []; let browser;
  try {
    browser = await tools.pw.chromium.launch();
    const open = async (width) => {
      const page = await browser.newPage({ viewport: { width, height: 900 } }); page.on('pageerror', (e) => errors.push(e.message)); page.on('request', (r) => { if (!r.url().startsWith(base + '/') || r.method() !== 'GET') asked.push(r.url()); });
      await page.addInitScript((f) => localStorage.setItem('ups2.f0.viewingAs', JSON.stringify(f)), ME); await page.goto(base + '/'); await page.waitForFunction(() => window.__upsReady === true);
      const to = async (at) => { await page.evaluate((r) => { location.hash = '#/' + (r.startsWith('players/') ? r : 'front-office/' + r); }, at); await page.waitForFunction((r) => location.hash === '#/' + (r.startsWith('players/') ? r : 'front-office/' + r) && document.querySelector('.fo-body'), at); };
      return { page, to, office: page.locator('.fo-real'), axe: async () => assert.deepEqual(await runAxe(page, tools.axeSource), []) };
    };
    const { page, to, office, axe } = await open(1280);
    await to('decisions-and-cap-plan/rookie-options'); await office.locator('.dc-row .dc-chip').first().click(); const option = page.locator('.dc-window .dc-card', { hasText: 'Rookie option' }); await option.waitFor(); const text = await option.innerText();
    assert.match(text, /2028\s+–\s+\$16,000/, '$11,000 plus $5,000'); assert.match(text, /2027 contract deadline|Not open yet/); assert.ok(await option.getByRole('button', { name: /^Execute/ }).isDisabled(), 'decided in 2027'); await axe();
    await option.getByRole('button', { name: /^Add to “/ }).click(); await option.getByRole('button', { name: /^Remove from “/ }).click(); await option.getByRole('button', { name: /^Add to “/ }).waitFor(); await page.keyboard.press('Escape');

    // what the shared actions answer today for a move to taxi, with a signed-in owner and sending off
    await page.evaluate(async (fid) => { const { setLive } = await import('/js/components/kit/act.js'); const none = { state: 'unavailable', data: null };
      setLive({ connected: true, session: { current: () => ({ signedIn: true, fid, why: '', state: 'signed_in' }), check: async () => ({ signedIn: true, fid }), subscribe: () => () => {} }, reads: { snapshot: () => none, load: async () => none, subscribe: () => () => {} },
        actions: { sending: () => false, prepare: async () => ({ ok: false, why: 'This can’t be done here yet: his taxi eligibility can’t be read safely.' }), send: async () => ({ outcome: 'sending_off' }) } }); }, ME);
    const window_ = async (id) => { await to('roster'); await page.evaluate(async ([fid, pid]) => { const [{ openDecision }, { LEAGUE }] = await Promise.all([import('/js/components/front_office/decision.js'), import('/js/data/league_now.js')]); openDecision(LEAGUE, fid, pid, document.querySelector('.fo-contracts button')); }, [ME, id]); await page.locator('.dc-window').waitFor(); }; await window_(rookie.playerId); const row = page.locator('.dc-moves > div', { hasText: 'Send to taxi squad' }); assert.match(await row.innerText(), /\$2,000 stops counting against the cap[\s\S]*2 of 3 call-ups used/);
    await row.getByRole('button', { name: /^Execute/ }).click(); const dialog = page.locator('.udlg').last(); await dialog.waitFor(); assert.match(await dialog.innerText(), /2 of 3 call-ups used/); await axe();
    await dialog.getByRole('button', { name: 'Send to taxi', exact: true }).click(); await dialog.getByText('Nothing was sent').waitFor(); await page.keyboard.press('Escape'); if (await page.locator('.dc-window').count()) await page.keyboard.press('Escape');

    await to('players/contracts/teams'); await office.getByRole('button', { name: 'By position' }).click(); const spend = office.getByRole('region', { name: /^Spending by position/ }); assert.equal(await spend.locator('tbody tr').count(), 12); await axe();
    await office.getByRole('button', { name: 'By contract length' }).click(); assert.equal(await office.getByRole('region', { name: /^Contracts by when they end/ }).locator('tbody tr').count(), 12);
    await to('adjustments-and-penalties'); assert.match(await office.innerText(), /MFL lists all 5 picks you started with for 2027/); assert.match(await office.innerText(), /can’t say that nothing is owed/);
    // the same page once the league has the answer: a posted ruling and its held pick, and only that
    await page.evaluate(async (fid) => { const { setLive } = await import('/js/components/kit/act.js'); const none = { state: 'unavailable', data: null }, data = { franchiseId: fid, season: 2026, rulings: [{ week: 3, upheld: true, offense: 1, applied: false, day: '2026-10-03T13:00:00Z' }], picks: [{ week: 3, year: 2027, round: 3, from: fid, state: 'reserved' }] }, got = { state: 'ready', data }; let read = false;
      setLive({ connected: true, session: { current: () => ({ signedIn: true, fid, why: '', state: 'signed_in' }), check: async () => ({ signedIn: true, fid }), subscribe: () => () => {} }, reads: { snapshot: (n) => (read && n === 'lineupRulings' ? got : none), load: async (n) => { if (n !== 'lineupRulings') return none; read = true; return got; }, subscribe: () => () => {} }, actions: { sending: () => false } }); }, ME);
    await to('roster'); await to('adjustments-and-penalties'); await office.getByText(/Week 3: lineup violation, the first this season/).waitFor(); assert.match(await office.innerText(), /Your 2027 Round 3 pick, for Week 3\. Held for the penalty/); assert.doesNotMatch(await office.innerText(), /nothing is owed/); await axe();
    await page.setViewportSize({ width: 320, height: 700 }); await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth, null, { timeout: 3000 }); if (process.env.SHOT) await office.locator('.fo-lineup-rulings').screenshot({ path: process.env.SHOT }); await page.setViewportSize({ width: 1280, height: 900 });
    // which NFL team he was on that week isn't known until his weekly statistics are read: asked for him alone, then the open page draws again
    await page.evaluate(async ({ fid, id }) => { const { setLive } = await import('/js/components/kit/act.js'); const none = { state: 'unavailable', data: null }, got = { state: 'ready', data: { through: 14, weeks: [9, 11].map((week) => ({ week, box: { team: 'KC' } })) } }; let read = false; window.__boxes = [];
      setLive({ connected: true, session: { current: () => ({ signedIn: true, fid, why: '', state: 'signed_in' }), check: async () => ({ signedIn: true, fid }), subscribe: () => () => {} }, reads: { snapshot: (n, a) => (read && n === 'playerBox' && a.playerId === id ? got : none), load: async (n, a) => { if (n !== 'playerBox') return none; window.__boxes.push(a.playerId); await new Promise((r) => { window.__answer = r; }); read = true; return got; }, subscribe: () => () => {} }, actions: { sending: () => false } }); }, { fid: ME, id: moved.playerId });
    await window_(moved.playerId); const window2 = page.locator('.dc-window'); await window2.getByText(/He was active in Week 10 with no points, and which NFL team he was on then isn’t on record here/).first().waitFor(); assert.deepEqual(await page.evaluate(() => [...new Set(window.__boxes)]), [moved.playerId], 'asked for him alone; the page and the window share one read');
    await page.evaluate(() => window.__answer()); await window2.getByText(/1 of 3 call-ups used \(Week 10\)/).first().waitFor(); await page.keyboard.press('Escape');
    await to('activity-and-history'); assert.match(await office.innerText(), /contract record isn’t available here/, 'the kept record is another league’s'); await to('roster'); assert.match(await page.locator('#fo-byes').innerText(), /Byes/);
    await page.close();

    const phone = await open(320);
    for (const [at, press] of [['players/contracts/teams'], ['players/contracts/teams', 'By position'], ['players/contracts/teams', 'By contract length'], ['players/contracts/deadlines'], ['players/contracts/limits'], ['adjustments-and-penalties', 'Whole league'], ['roster'], ['decisions-and-cap-plan'], ['decisions-and-cap-plan/rookie-options'], ['decisions-and-cap-plan/roster'], ['activity-and-history']]) {
      await phone.to(at); if (press) await phone.office.getByRole('button', { name: press, exact: true }).click();
      // The contracts table picks its columns when it is first laid out, in the same frame it appears in, so nobody sees it wide. Measured before that frame is
      // done it reads 272 too wide, so measure what is on screen: a message sent from the frame's own step arrives after layout and drawing.
      await phone.page.evaluate(() => new Promise((done) => requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = () => done(); c.port2.postMessage(0); })));
      const seen = await phone.page.evaluate(() => ({ page: document.documentElement.scrollWidth - innerWidth, boxes: [...document.querySelectorAll('.fo-body *')].filter((e) => ['auto', 'scroll'].includes(getComputedStyle(e).overflowX) && e.clientWidth > 1 && e.scrollWidth > e.clientWidth + 1).map((e) => e.getAttribute('aria-label') ?? e.className),
        unnamed: [...document.querySelectorAll('.fo-aslist')].flatMap((t) => { const heads = [...t.querySelectorAll('thead th')].map((x) => x.textContent); return [...t.querySelectorAll('tbody tr')].flatMap((r) => [...r.children].slice(1).filter((c, i) => c.textContent.trim() && heads[i + 1] !== '' && c.dataset.label !== undefined && c.dataset.label !== heads[i + 1]).map((c) => c.textContent)); }) }));
      assert.deepEqual(seen, { page: 0, boxes: [], unnamed: [] }, `${at} ${press ?? ''}`);
    }
    await phone.axe(); assert.deepEqual(errors, []); assert.deepEqual(asked, []);
  } finally { await browser?.close(); await new Promise((r) => server.close(r)); }
});
