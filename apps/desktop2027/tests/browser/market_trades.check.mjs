// Trade war room with a league that answers: an extension that goes with a player, three teams, the trade block, saved drafts, history, and the way to the
// Front Office plan and back. The league is made up and runs on this computer (sim_league.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools } from './harness.mjs';
import { connectedMarket } from './connected_market.mjs';
import { ME, OTHER } from './sim_league.mjs';

const tools = loadTools(), TRADES = 'market/trade-war-room', THIRD = '0005', DAY = 864e5;
const sent = (L) => L.posts.map((p) => p.path).filter((p) => p !== '/api/trades/compliance-preview');
/** The build that owners see: the send switch stays off. The other half of these tests turns it on inside the made-up site only. */
async function each(run) { const browser = await tools.pw.chromium.launch(); try { for (const [theme, width] of [['light', 1440], ['dark', 375], ['light', 320]]) await run(browser, { theme, width }); } finally { await browser.close(); } }
const setup = async (browser, at, change = () => {}) => {
  const a = await connectedMarket(browser, at), { page, panel, box, L } = a; L.market = true; change(L);
  const press = (name, from = panel) => from.getByRole('button', { name, exact: true }).click(), look = (name) => panel.locator('.mk-p4').getByRole('region', { name, exact: true }).waitFor(), cash = (side) => panel.locator(`#trade-${side}-cash`).click();   // the approved builder shows all four perspectives at once, so nothing is pressed to see one
  return { ...a, press, look, cash, pick: (id, v) => panel.locator(id).selectOption(v), text: () => panel.innerText(), id: (team, n = 0) => L.teams[team].filter((p) => p.status === 'ROSTER')[n].id, close: async () => { await box.getByRole('button', { name: /^(Cancel|Close)$/ }).last().click(); await box.waitFor({ state: 'detached' }); } };
};

test('a trade with an extension: the price shows in the numbers and the rules, and the request goes with the offer', { skip: !tools }, () => each(async (browser, at) => {
  const a = await setup(browser, at), { panel, box, L, pick, press, look, clean } = a; await a.to(TRADES); await pick('#trade-partner', OTHER); await pick('#trade-mine', '501'); await pick('#trade-theirs', a.theirs[3]);
  // $5,000 now, a WR: one more year is +$10,000 and two are +$20,000 (league rules §C4), so $15,000 in 2027 or $25,000 in each of two
  const ext = panel.locator('#trade-ext-501'); assert.match(await ext.locator('option').nth(1).innerText(), /One more year, \$15,000/); assert.match(await ext.locator('option').nth(2).innerText(), /Two more years, \$25,000 each/); await ext.selectOption('1');
  const row = panel.locator('.market-trade-table > li').filter({ hasText: 'Sample Extra 501' }).first(); assert.match(await row.innerText(), /Extended through 2027[\s\S]*\$5,000[\s\S]*\$15,000/);
  await look('Can it be sent?'); assert.match(await a.text(), /Sample Extra 501: one more year at \$15,000/); await look('Dynasty'); assert.match(await a.text(), /Through 2027, with the extension/); await clean(); await look('Financial'); await clean();
  await press('Review offer'); await box.getByText('You extend').waitFor(); assert.match(await box.innerText(), /You extend Sample Extra 501 one year first/); await clean();
  if (at.width === 1440) { await box.getByRole('button', { name: 'Send offer' }).click(); await box.getByText(/Done|MFL shows/).first().waitFor(); const x = L.lastOffer.payload.extension_requests; assert.equal(x.length, 1); assert.deepEqual([x[0].player_id, x[0].from_franchise_id, x[0].to_franchise_id, x[0].extension_term, x[0].loaded_indicator], ['501', ME, OTHER, '1YR', 'NONE']); }
  else { await a.close(); assert.deepEqual(sent(L), []); }
  await a.done();
}));
test('three teams: each player and pick has a destination, every team’s numbers show, and the league gets who sends what to whom', { skip: !tools }, () => each(async (browser, at) => {
  const a = await setup(browser, at), { panel, box, L, pick, press, look, clean } = a; await a.to(TRADES); await pick('#trade-partner', OTHER); await press('Three-team'); await pick('#trade-third-team', THIRD);
  const theirs = a.id(OTHER), last = a.id(THIRD); await pick('#trade-mine', '502'); await pick('#trade-theirs', theirs); await pick('#trade-third', last); await press('Review offer'); assert.match(await panel.locator('#trade-error').innerText(), /Nothing goes to Team|Nothing goes to /, 'everyone has to get something');
  await pick(`#trade-to-${theirs}`, THIRD); assert.equal(await panel.locator('.market-trade-sums').count(), 3); await a.cash('mine'); await panel.locator('#trade-mine-salary').fill('3000'); await press('Review offer'); assert.match(await panel.locator('#trade-error').innerText(), /is \$2,000, half the salary/); await panel.locator('#trade-mine-salary').fill('2000');
  for (const v of ['Can it be sent?', 'Competitive', 'Dynasty', 'Financial']) { await look(v); await clean(); }
  await press('Review offer'); await box.getByText('Both other teams have to accept').waitFor(); const said = await box.innerText(); assert.match(said, /You send .*\$2,000 of cap/); assert.match(said, /sends you:/); await clean();
  if (at.width !== 1440) { await a.close(); assert.deepEqual(sent(L), []); return a.done(); }
  await box.getByRole('button', { name: 'Send to both teams' }).click(); await box.getByText(/asking both teams/).waitFor(); const body = L.posts.find((p) => p.path === '/api/trades/3way').body;
  assert.deepEqual(body.movements.map((m) => [m.from, m.to, m.asset_tokens, m.cap_k]).sort(), [[ME, OTHER, ['P_502'], 2], [OTHER, THIRD, [`P_${theirs}`], 0], [THIRD, ME, [`P_${last}`], 0]].sort());
  await a.close(); await a.to(`${TRADES}/offers`); await panel.getByRole('heading', { name: 'Three-team trades (1)' }).waitFor(); assert.match(await a.text(), /Awaiting acceptance/); await clean();
  L.three[0].team_b_state = 'accepted'; await a.to(`${TRADES}/history`); await a.to(`${TRADES}/offers`); await press('Call it off, this three-team trade'); await box.getByText('All three teams are told').waitFor(); await box.getByRole('button', { name: 'Call it off' }).click(); await box.getByText('It’s off.').waitFor(); assert.equal(L.three[0].status, 'cancelled'); await a.close(); await a.done();
}));
test('trade block: everyone’s list, a trade proposed from it, and my own list changed with its public notice', { skip: !tools }, () => each(async (browser, at) => {
  const when = String(Math.floor(Date.parse('2026-12-20T15:00:00Z') / 1000)), a = await setup(browser, at, (L) => { const his = L.teams[OTHER].map((p) => p.id); L.block = [{ franchise_id: OTHER, willGiveUp: `${his[1]},503,FP_${OTHER}_2027_2`, inExchangeFor: `A safety · Doe, Jo: <b>Fast</b>`, timestamp: when }, { franchise_id: ME, willGiveUp: '503', inExchangeFor: 'Picks', timestamp: when }]; L.blockNotes = [{ franchise_id: OTHER, player_id: his[1], note: '<b>Fast</b>' }]; });
  const { panel, box, L, pick, press, clean, page } = a, his = a.theirs[1]; await a.to(`${TRADES}/block`); await panel.getByRole('heading', { name: 'Around the league' }).waitFor(); const words = await a.text();
  assert.match(words, /Looking for: A safety\n/); assert.match(words, /<b>Fast<\/b>/, 'an owner’s note is only ever text'); assert.match(words, /No longer on this team/); assert.match(words, /2027 Round 2 pick/); await clean();
  await press('Edit your trade block'); assert.ok(await panel.locator('#trade-block-review').isDisabled(), 'nothing to review yet'); await pick('#trade-block-player', '504'); await panel.locator('#trade-block-note-504').fill('Buy low'); await press('Take off Sample Extra 503'); assert.match(await a.text(), /Your trade block is public/); await clean();
  await press('Review changes'); await box.getByText('Going on: Sample Extra 504').waitFor(); assert.match(await box.innerText(), /Coming off: Sample Extra 503[\s\S]*posts it in Discord/); await clean(); await box.getByRole('button', { name: 'Save my trade block' }).click(); await box.getByText(/can’t be saved from this site yet/).waitFor(); assert.deepEqual(sent(L), []); await a.close();
  // MFL changed meanwhile: the review stops
  L.block[1].inExchangeFor = 'Someone else edited this'; await press('Review changes'); await box.getByText(/changed on MFL since you started/).waitFor(); await a.close();
  await panel.getByRole('link', { name: /^Propose trade for/ }).first().click(); await panel.locator('.market-trade-table').waitFor(); assert.equal(await panel.locator('#trade-partner').inputValue(), OTHER); assert.equal(new URL(page.url()).hash, `#/${TRADES}/${OTHER}/${his}`); await a.done();
  // as the site is today: its door doesn't pass this read
  const b = await connectedMarket(browser, at); await b.to(`${TRADES}/block`); await b.panel.getByText('The trade block isn’t connected here yet').waitFor(); assert.equal(await b.panel.getByRole('link', { name: /^Open MFL/ }).count(), 1); await b.clean(); await b.done();
}));
test('a draft is saved in this browser, says what changed since, and goes to the Front Office plan and back; history shows completed trades', { skip: !tools }, () => each(async (browser, at) => {
  const a = await setup(browser, at), { panel, pick, press, clean, page, L } = a; await a.to(TRADES); await pick('#trade-partner', OTHER); await pick('#trade-mine', '502'); await pick('#trade-theirs', a.theirs[3]); await panel.locator('#trade-note').fill('Hello'); await press('Save draft'); await press('Clear trade'); assert.equal(await panel.locator('.market-trade-table').count(), 0);
  // the saved copy says the salary was different, and that another player was still there
  await page.evaluate((me) => { const k = `ups2.f0.market.trades.${me}.by.${me}`, v = JSON.parse(localStorage.getItem(k)); v[0].was.p502.pay = 4000; localStorage.setItem(k, JSON.stringify(v)); }, ME); await a.to('market/results'); await a.to(TRADES);
  await panel.getByText('Saved drafts (1)').click(); assert.match(await a.text(), /Changed since: Sample Extra 502’s salary changed/); await clean(); await panel.getByRole('button', { name: /^Open the draft with/ }).click(); assert.equal(await panel.locator('#trade-note').inputValue(), 'Hello'); assert.equal(await panel.locator('.market-trade-table').count(), 2);
  await press('Add to my plan'); await page.locator('#fo-trade-with').waitFor(); assert.equal(await page.locator('#fo-trade-with').inputValue(), OTHER); assert.match(await page.locator('main').innerText(), /Sample Extra 502/); await page.getByRole('link', { name: 'Open this trade in Market to offer it' }).click(); await panel.locator('.market-trade-table').first().waitFor(); assert.equal(await panel.locator('.market-trade-table').count(), 2);
  await a.to(`${TRADES}/history`); await panel.getByText(/completed trade/).first().waitFor(); await clean(); assert.deepEqual(sent(L), []); await a.done();
}));
test('an empty builder shows an example from the league’s own rosters, a plan goes out as a link after a warning, and a link opened never touches a draft', { skip: !tools }, () => each(async (browser, at) => {
  const a = await setup(browser, at), { panel, box, press, pick, clean, page, L } = a; await a.to(TRADES); await panel.locator('#trade-use-sample').waitFor(); assert.match(await a.text(), /Sample Example built from both teams’ real rosters[\s\S]*It isn’t an offer/); await clean();
  for (const name of ['Competitive', 'Financial', 'Dynasty', 'Can it be sent?']) await a.look(name);
  assert.equal(await panel.locator('.market-trade-table').count(), 0, 'the example is not a draft'); assert.ok(await panel.getByRole('button', { name: 'Review offer' }).isDisabled(), 'and can’t be reviewed'); assert.equal(await panel.locator('#trade-save').count(), 0);
  // wide pages show the four side by side; narrow ones stack them, in the same order
  const tops = await panel.locator('.mk-p4 > section').evaluateAll((list) => list.map((x) => Math.round(x.getBoundingClientRect().top))); assert.equal(new Set(tops).size, at.width === 1440 ? 1 : 4);
  await press('start from this example'); assert.equal(await panel.locator('.market-trade-table').count(), 2); assert.equal(await panel.getByText('It isn’t an offer').count(), 0); await clean(); await press('Clear trade'); await panel.locator('#trade-use-sample').waitFor();
  await pick('#trade-partner', OTHER); await pick('#trade-mine', '502'); await pick('#trade-theirs', a.theirs[3]); await panel.locator('#trade-note').fill('Between us only'); await press('Copy link…'); await box.getByText(/Anyone who has the link can see/).waitFor(); await clean(); const link = await box.getByLabel('Link to this plan').inputValue(); assert.doesNotMatch(link, /Between/); await a.close();
  await press('Clear trade'); await a.to(link.split('#/')[1]); await panel.getByText('Someone sent you this link').waitFor(); assert.equal(await panel.locator('.market-trade-table').count(), 0); assert.match(await a.text(), /Sample Extra 502/); await clean(); await press('Use it as my draft'); assert.equal(await panel.locator('.market-trade-table').count(), 2); assert.equal(await panel.locator('#trade-note').inputValue(), ''); assert.equal(new URL(page.url()).hash, `#/${TRADES}`);
  // a plan between teams this owner's draft doesn't hold is still shown, and can only be looked at
  await a.to(`${TRADES}/shared/${OTHER}.${THIRD}~${OTHER}.${THIRD}.p${a.theirs[3]}`); await panel.getByText('Someone sent you this link').waitFor(); assert.equal(await panel.getByRole('button', { name: 'Use it as my draft' }).count(), 0); assert.ok(await panel.getByRole('button', { name: 'Review offer' }).isDisabled()); await clean();
  await a.to(`${TRADES}/shared/not-a-plan`); assert.equal(await panel.getByText('Someone sent you this link').count(), 0); assert.deepEqual(sent(L), []); await a.done();
}));
