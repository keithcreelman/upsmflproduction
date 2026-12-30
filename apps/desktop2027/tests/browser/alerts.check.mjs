// Alerts in the page: the count beside Alerts, the menu and Home always say the same thing, and only the signed-in owner's own team has any.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools, runAxe, THEMES } from './harness.mjs';
import { simLeague, simSite, SIGN_IN, ME, signInAs } from './sim_league.mjs';
const tools = loadTools(), START = 18;
const open = new Set();   // whatever a failed case leaves behind is closed at the end
/** MFL lists a team's players with who is starting. The other tests don't need that, so it is added here. */
const listed = (L) => {
  const answer = L.answer; L.answer = (method, u, body) => (method === 'GET' && u.searchParams.get('TYPE') === 'weeklyResults'
    ? Promise.resolve([200, { weeklyResults: { week: u.searchParams.get('W'), matchup: [{ franchise: [{ id: ME, score: '0', player: own(L).map((id) => ({ id, score: '', status: L.starters.includes(id) ? 'starter' : 'nonstarter' })) }] }] } }])
    : L.hurt && u.pathname === '/api/player-status' ? Promise.resolve(answer(method, u, body)).then(([code, said]) => [code, { ...said, players: { ...said.players, ...Object.fromEntries(Object.entries(L.hurt).map(([id, status]) => [id, { mfl: { status, details: 'Made-up' } }])) } }]) : answer(method, u, body));
};
async function visit(browser, { change = () => {}, signIn = true, theme = 'dark', width = 1440 }) {
  const L = simLeague(); change(L); listed(L); const server = simSite(L); await new Promise((r) => server.listen(0, '127.0.0.1', r)); open.add(server); const base = `http://127.0.0.1:${server.address().port}`;
  const page = await browser.newPage({ viewport: { width, height: 900 } }), errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.setDefaultTimeout(6000); await page.clock.setSystemTime(L.now);
  await page.addInitScript((t) => localStorage.setItem('ups2.f0.prefs', JSON.stringify({ theme: t, pos: 'vibrant', density: 'comfortable', motion: 'system' })), theme);
  if (signIn) await signInAs(page, base, SIGN_IN); else await page.goto(base + '/'); await page.waitForFunction(() => /updated \d/.test(document.querySelector('#ups-ribbon')?.textContent));
  await page.evaluate(() => { location.hash = '#/home'; }); await page.locator(signIn ? '#home-alerts' : '#home-week').waitFor();
  return { L, page, home: () => page.locator('#home-alerts').innerText(), button: page.locator('[data-key="alerts"]'), end: async () => { assert.deepEqual(errors, []); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll'); await page.close(); } };
}
const own = (L) => L.teams[ME].filter((p) => p.status === 'ROSTER').map((p) => p.id);
/** A legal team: 28 active players, 18 of them starting. */
const legal = (L) => { const who = L.teams[ME].find((p) => p.status === 'ROSTER'), spare = Object.entries(L.teams).filter(([id]) => id !== ME).flatMap(([, list]) => list); while (own(L).length < 28) { const p = spare.pop(); for (const list of Object.values(L.teams)) if (list.includes(p)) list.splice(list.indexOf(p), 1); L.teams[ME].push({ ...who, id: p.id }); } L.starters = own(L).slice(0, START); };
const cases = {
  'nothing to do': async (b) => {
    for (const theme of THEMES) { const a = await visit(b, { change: legal, theme }); await a.page.getByText('No actions required.').first().waitFor(); /* no date falls in the next 72 hours, so there is no update either */ assert.equal(await a.button.getAttribute('aria-label'), 'Alerts, no actions required'); assert.deepEqual(await runAxe(a.page, tools.axeSource), []); await a.end(); }
  },
  'two empty spots: counted once, the same in the header, the menu and Home, with a way to fix it': async (b) => {
    for (const theme of THEMES) {
      const a = await visit(b, { change: (L) => { legal(L); L.starters = L.starters.slice(0, START - 2); }, theme, width: theme === 'light' ? 375 : 1440 });
      assert.match(await a.home(), /2 empty lineup spots in Week 16/); assert.doesNotMatch(await a.home(), /No actions required/);
      if (await a.button.isVisible()) { assert.equal(await a.button.getAttribute('aria-label'), 'Alerts, 1 action required'); await a.button.click(); const menu = a.page.getByRole('dialog', { name: 'Alerts' }); assert.match(await menu.innerText(), /2 empty lineup spots in Week 16/); assert.deepEqual(await runAxe(a.page, tools.axeSource), []); await menu.getByRole('link', { name: 'Set lineup' }).click(); await a.page.waitForFunction(() => location.hash === '#/game-day/my-matchup'); }
      else assert.deepEqual(await runAxe(a.page, tools.axeSource), []);
      await a.page.evaluate(() => { location.hash = '#/home'; }); await a.page.locator('#home-alerts').waitFor(); await a.end();
    }
  },
  // GV1-Q1 (December 18): Doubtful is a strong warning, counted only when a league rule needs a change. None does until he misses the game.
  'starters listed Out and Doubtful: the same people on Home, in the header’s count and on Game Day, and only Out is counted': async (b) => {
    for (const width of [1440, 375, 320]) {
      const a = await visit(b, { change: (L) => { legal(L); L.hurt = { [L.starters[2]]: 'Out', [L.starters[5]]: 'Doubtful', [L.starters[7]]: 'Questionable' }; }, width, theme: width === 375 ? 'light' : 'dark' }), home = await a.home();
      const card = await a.page.locator('.hupdate.is-required').innerText(); assert.match(card, /1 starter listed out in Week 16/); const out = /([^,\n]+?) \(out\)/.exec(card)[1].trim();
      const warn = await a.page.locator('.hupdate.is-warning').innerText(); assert.match(warn, /1 starter listed doubtful in Week 16/); const maybe = /\n([^\n]+?)\. Starting a doubtful player is allowed/.exec(warn)[1].trim(); assert.doesNotMatch(home, /No actions required/);
      if (await a.button.isVisible()) assert.equal(await a.button.getAttribute('aria-label'), 'Alerts, 1 action required'); assert.deepEqual(await runAxe(a.page, tools.axeSource), []);
      if (process.env.ALERT_SHOTS) await a.page.screenshot({ path: `${process.env.ALERT_SHOTS}/home_out_${width}.png` });
      await a.page.locator('.hupdate.is-required').getByRole('link', { name: 'Set lineup' }).click(); await a.page.locator('.gd-callout.is-bad').waitFor(); const bad = await a.page.locator('.gd-callout.is-bad').innerText(), strong = await a.page.locator('.gd-callout.is-strong').innerText();
      assert.ok(bad.includes(`${out} is listed out.`), bad); assert.doesNotMatch(bad, /doubtful\./); assert.ok(strong.includes(`${maybe} is listed doubtful.`), strong);
      await a.page.evaluate(() => { location.hash = '#/home'; }); await a.page.locator('#home-alerts').waitFor(); await a.end();
    }
  },
  'a lineup that can’t be read is said, never clear': async (b) => {
    const a = await visit(b, { change: (L) => { legal(L); L.starters = []; } }); assert.match(await a.home(), /Couldn’t check: Week 16 lineup/); assert.doesNotMatch(await a.home(), /No actions required/); assert.match(await a.button.getAttribute('aria-label'), /1 check couldn’t run/); await a.end();
  },
  // the approved signed-out Home (board f08) has no Alerts at all: neither the header's button nor the section
  'signed out: no Alerts anywhere, nothing about the team’s obligations, and a word on why': async (b) => {
    const a = await visit(b, { change: (L) => { legal(L); L.starters = L.starters.slice(0, 3); }, signIn: false }), text = await a.page.locator('#ups-main').innerText(); assert.doesNotMatch(text, /Action required|empty lineup|No actions/); assert.match(text, /Never shown signed out: Alerts/); assert.match(text, /Sign in to see your team/); assert.equal(await a.button.count(), 0); assert.equal(await a.page.locator('#home-alerts').count(), 0); await a.end();
  },
};
test('Alerts on Home and in the header', { skip: !tools, concurrency: 4 }, async (t) => {
  const browser = await tools.pw.chromium.launch(); try { await Promise.all(Object.entries(cases).map(([name, run]) => t.test(name, () => run(browser)))); } finally { await browser.close(); for (const s of open) { s.close(); s.closeAllConnections(); } }
});
