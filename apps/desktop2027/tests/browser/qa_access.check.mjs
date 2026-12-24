// Independent check: two owners, one browser. What one team keeps to itself (bids, offers, a trade being written, saved plans, an unsaved lineup, its own
// price answers) must never appear while another team is signed in, whichever team that person is looking at. The real page, the real sign-in code and a
// made-up league on this computer that answers each sign-in with that team's own data.
// { todo } marks a known defect: the case is right and the site fails it. Take the mark off when it is fixed. See section_reviews/12_qa/QA_REPORT.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools } from './harness.mjs';
import { simLeague, simSite, SIGN_IN, ME, OTHER } from './sim_league.mjs';
import { deskFrom, DESK } from '../lib/desktop_answers.mjs';
const tools = loadTools(), SECOND = 'made+up/second==';

function twoOwners() {
  const L = simLeague(), answer = L.answer, theirs = L.snapshot.rosters.rows.filter((p) => p.franchiseId === OTHER);
  L.bids = [{ round: 1, picks: [{ add_pid: '9001', bid_dollars: 47000, drop_pid: '' }] }];
  L.offers.outgoing.push({ trade_id: '901', from_franchise_id: ME, to_franchise_id: '0005', will_give_up: '502', will_receive: 'FP_0005_2027_1', message: 'A private word' });
  const desk = deskFrom({ fid: OTHER, mine: () => L.teams[OTHER].map((p) => p.id), offers: () => ({ incoming: [], outgoing: [] }), used: L.used,
    ask: (path) => (path === '/api/cap-penalty/preview' ? { charge: { applies_to_season: 2027 }, players: Object.fromEntries(theirs.map((p) => [p.playerId, { penalty: 2500 }])) } : path === '/api/waivers/state' ? { window: { mode: L.window } } : { next_run_unix: 0, players: {} }) });
  L.asWhom = [];
  L.answer = async (method, u, body) => {
    const who = u.searchParams.get('MFL_USER_ID'); if (who) L.asWhom.push([who, u.pathname]);
    if (method !== 'GET' || who !== SECOND) return answer(method, u, body);
    if (u.pathname === '/api/me') return [200, { ok: true, configured: true, franchise_id: OTHER, franchise_name: 'Theirs' }];
    if (u.pathname === '/api/waivers/pending') return [200, { ok: true, known: true, rounds: [] }];
    if (DESK.includes(u.pathname) && u.pathname !== '/api/read/extension' && u.pathname !== '/api/read/mid-year') return [200, desk[u.pathname](u.searchParams)];
    return u.pathname.startsWith('/api/read/') ? [404, { ok: false, error: 'not_found' }] : answer(method, u, body);
  };
  return L;
}
/** Runs steps on a page with the first owner signed in. Every page of one browser shares what it keeps, as a family's computer does. */
async function household(steps) {
  const L = twoOwners(), server = simSite(L); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port; let browser;
  try {
    browser = await tools.pw.chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 } })).newPage(), errors = []; page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(e.message));
    await page.clock.install({ time: L.now });
    const ready = () => page.waitForFunction(() => /updated \d/.test(document.querySelector('#ups-ribbon')?.textContent));
    const to = async (route) => { await page.evaluate((r) => { location.hash = '#/' + r; }, route); await page.waitForTimeout(350); return page.locator('main').innerText(); };
    /** The way it really happens: the other person follows their own sign-in link while the page is open. */
    const signIn = async (value, fid) => { await page.evaluate((v) => { location.hash = '#MFL_USER_ID=' + encodeURIComponent(v); }, value); await page.waitForFunction(async (id) => (await import('/js/components/kit/act.js')).session().fid === id, fid); await page.waitForTimeout(300); };
    const signOut = async () => { await page.locator('[data-key="account"], [data-key="acct"]').first().click(); await page.getByRole('menuitem', { name: /^Signed in as/ }).or(page.getByRole('button', { name: /^Signed in as/ })).first().click(); await page.locator('.udlg').getByRole('button', { name: 'Sign out' }).click(); await page.waitForTimeout(200); await page.keyboard.press('Escape'); };
    /** "View another team", from the menu's own list. */
    const view = (id) => page.evaluate(async (fid) => { (await import('/js/core/app_state.js')).setFranchise(fid); }, id);
    await page.goto(base + '/#MFL_USER_ID=' + encodeURIComponent(SIGN_IN)); await ready();
    await steps({ L, page, base, to, signIn, signOut, view, ready }); assert.deepEqual(errors, []);
  } finally { await browser?.close(); await new Promise((r) => server.close(r)); }
}
const cutOne = async ({ page, to }) => {   // the first owner's plan: cut one player, under a name nobody else should read
  await to('front-office/cap-plan');
  await page.evaluate(async (fid) => { const [{ planBook }, { store }] = await Promise.all([import('/js/data/plans.js'), import('/js/core/store.js')]); const book = planBook(store, fid, 2027); book.rename('Secret rebuild'); book.setMoves([{ k: 'cut', id: '502' }]); }, ME);
  assert.match(await to('front-office/cap-plan'), /Secret rebuild/, 'the owner’s own plan is on their own page');
};
const stageOne = async ({ page, to }) => {
  await to('game-day/lineup'); await page.locator('.gd-edit').waitFor();
  await page.getByRole('button', { name: /^Change / }).first().click(); const box = page.getByRole('dialog'); await box.getByRole('button', { name: /^(Start|Leave|Empty|Take)/ }).first().click(); await page.waitForTimeout(150);
  assert.ok(await page.locator('.gd-staged').count(), 'a change is waiting, not saved');
};

test('Two owners: bids, offers and the league’s own answers go with the sign-in, on every team that can be looked at', { skip: !tools }, () => household(async (p) => {
  const secret = /47,000|\$47K/, note = /A private word/;
  assert.match(await p.to('market/my-bids'), secret); assert.match(await p.to('market/trade-war-room/offers'), /Your trade offers/);
  await p.page.waitForTimeout(300); assert.match(await p.page.locator('main').innerText(), note);
  await p.signIn(SECOND, OTHER);
  for (const team of [OTHER, ME]) { await p.view(team);
    for (const route of ['home', 'market', 'market/my-bids', 'market/trade-war-room/offers', 'market/trade-war-room', 'front-office', 'front-office/contract-actions']) { const text = await p.to(route); assert.doesNotMatch(text, secret, team + ' ' + route); assert.doesNotMatch(text, note, team + ' ' + route); }
    assert.equal(await p.page.evaluate(async (id) => (await import('/js/data/league_answers.js')).leagueAnswer(id, 'cutPrices')?.players?.['502']?.price ?? null, ME), null, 'the first team’s own price answers are gone');
  }
  const later = p.L.asWhom.slice(p.L.asWhom.findIndex(([who]) => who === SECOND)); assert.ok(later.length && later.every(([who]) => who === SECOND), 'nothing is asked with the first sign-in again');
}));
test('Two owners: a trade being written, and its note, are not there for the next person', { skip: !tools }, () => household(async (p) => {
  await p.to('market/trade-war-room'); await p.page.locator('#trade-note').fill('Between us only'); await p.page.locator('#trade-mine').selectOption('502');
  await p.signIn(SECOND, OTHER); await p.view(ME); await p.to('home'); const text = await p.to('market/trade-war-room');
  assert.notEqual(await p.page.locator('#trade-note').inputValue(), 'Between us only'); assert.doesNotMatch(text, /Remove[\s\S]*Sample Extra 502|Sample Extra 502[\s\S]*Remove/);
}));
test('Two owners: a saved plan is not shown to another signed-in team', { skip: !tools, todo: 'defect A1: plans are kept by team, never by who is signed in' }, () => household(async (p) => {
  await cutOne(p); await p.signIn(SECOND, OTHER); assert.doesNotMatch(await p.to('front-office/cap-plan'), /Secret rebuild/); await p.view(ME);
  for (const route of ['front-office/cap-plan', 'front-office/cap-plan/compare', 'front-office/roster-and-contracts']) assert.doesNotMatch(await p.to(route), /Secret rebuild/, route);
}));
test('Two owners: an unsaved lineup is not shown to another signed-in team', { skip: !tools, todo: 'defect A2: lineup drafts are kept by team, never by who is signed in' }, () => household(async (p) => {
  await stageOne(p); await p.signIn(SECOND, OTHER); await p.view(ME); await p.to('home'); await p.to('game-day/lineup');
  assert.equal(await p.page.locator('.gd-staged').count(), 0, 'the first team’s unsaved change is on the second team’s screen');
}));
test('Two owners: nothing private is left on the screen after a sign-out', { skip: !tools, todo: 'question A3: the ruling names another signed-in team, so whether a signed-out browser may still show these is open' }, () => household(async (p) => {
  await cutOne(p); await stageOne(p); await p.page.evaluate(() => { location.hash = '#/home'; }); await p.signOut();
  assert.doesNotMatch(await p.to('market/my-bids'), /47,000/); assert.doesNotMatch(await p.to('front-office/cap-plan'), /Secret rebuild/, 'the plan stays'); await p.to('game-day/lineup'); assert.equal(await p.page.locator('.gd-staged').count(), 0, 'the lineup stays');
}));
