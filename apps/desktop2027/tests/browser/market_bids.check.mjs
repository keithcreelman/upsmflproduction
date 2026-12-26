// My bids, the bidding window and results with a league that answers. The league is made up and runs on this computer (sim_league.mjs). Amounts are worked
// out here from the made-up rosters and the league's rules (docs/league_context_v1.md §A4, §A5), not from the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools } from './harness.mjs';
import { connectedMarket } from './connected_market.mjs';
import { ME, NOW } from './sim_league.mjs';

const tools = loadTools(), usd = (n) => `$${n.toLocaleString('en-US')}`;
async function each(run) { const browser = await tools.pw.chromium.launch(); try { for (const [theme, width] of [['light', 1440], ['dark', 375], ['light', 320]]) await run(browser, { theme, width }); } finally { await browser.close(); } }
const sent = (L) => L.posts.map((p) => p.path);
const setup = async (browser, at, bids) => {
  const a = await connectedMarket(browser, at), { panel, L, box } = a, free = L.snapshot.market.rows.slice(0, 3).map((p) => [p.playerId, p.name]);
  L.bids = bids(free.map((f) => f[0])).map(([round, ...picks]) => ({ round, picks: picks.map(([add_pid, bid_dollars, drop_pid = '']) => ({ add_pid, bid_dollars, drop_pid })) }));
  // cap room by the rules: $300,000 less active salaries and half of injured reserve; the taxi squad is free
  const weight = { ROSTER: 1, INJURED_RESERVE: 0.5, TAXI_SQUAD: 0 }, room = 300000 - L.teams[ME].reduce((n, p) => n + weight[p.status] * Number(p.salary), 0), active = L.teams[ME].filter((p) => p.status === 'ROSTER').length;
  const press = (name) => panel.getByRole('button', { name, exact: true }).click(), mine = async () => { await a.to('market/my-bids'); await press('Read my bids again'); };   // Home has read them once already
  return { ...a, free, room, active, press, mine, row: (what) => panel.locator('.bid-outlook tbody tr').filter({ hasText: what }).innerText(), shut: async () => { await box.getByRole('button', { name: /^(Cancel|Close)$/ }).last().click(); await box.waitFor({ state: 'detached' }); } };
};
test('a bid already made: the amount and the drop change, the order moves both ways, and MFL keeps the old bids until it is sent', { skip: !tools }, () => each(async (browser, at) => {
  const a = await setup(browser, at, ([x, y]) => [[1, [x, 4000], [y, 2000]]]), { panel, box, L, free, press, clean } = a, [[x, X], [y, Y]] = free; await a.mine(); await panel.getByRole('heading', { name: 'Group 1 Submitted' }).waitFor(); await clean();
  await press(`Edit the bid on ${X}`); await box.locator('#bid-amount').fill('4500'); await box.getByRole('button', { name: 'Keep this change' }).click(); assert.match(await box.innerText(), /whole thousands/); await clean();
  await box.locator('#bid-amount').fill('6000'); await box.locator('#bid-drop').selectOption('504'); await box.getByRole('button', { name: 'Keep this change' }).click(); await box.waitFor({ state: 'detached' });
  const said = await panel.innerText(); assert.match(said, /Changes not sent/); assert.match(said, /\$6,000,?\s*was \$4,000/); assert.match(said, /Sample Extra 504,?\s*was No one/); assert.match(said, /MFL keeps the bids it has now/);
  await press(`Move down ${X}`); assert.equal(await panel.getByRole('button', { name: `Move down ${X}` }).isDisabled(), true); assert.ok((await panel.locator('.bid-group tbody tr').first().innerText()).includes(Y)); await clean();
  await press('Review changes'); await box.getByText(`1. ${Y}, $2,000`).waitFor(); assert.ok((await box.innerText()).includes(`${X}, $6,000, dropping Sample Extra 504`));
  if (at.width === 1440) { await box.getByRole('button', { name: 'Submit bids' }).click(); await box.getByText(/MFL shows these bids/).waitFor(); assert.deepEqual(L.bids[0].picks.map((p) => [p.add_pid, Number(p.bid_dollars), p.drop_pid || '']), [[y, 2000, ''], [x, 6000, '504']]); }
  else { await a.shut(); assert.deepEqual([sent(L), L.bids[0].picks[0].bid_dollars], [[], 4000]); }
  await a.done();
}));
test('bids changed on MFL meanwhile: the old list is never sent over the new one', { skip: !tools }, () => each(async (browser, at) => {
  const a = await setup(browser, at, ([x]) => [[1, [x, 4000]]]), { panel, box, L, free, press } = a, X = free[0][1]; await a.mine(); await press(`Edit the bid on ${X}`); await box.locator('#bid-amount').fill('5000'); await box.getByRole('button', { name: 'Keep this change' }).click(); await box.waitFor({ state: 'detached' });
  L.bids[0].picks[0].bid_dollars = 7000; await press('Review changes'); await box.getByText(/changed on MFL since you opened this page/).waitFor(); await a.shut(); assert.deepEqual([sent(L), L.bids[0].picks[0].bid_dollars], [[], 7000]);
  await press('Read my bids again'); await panel.locator('.bid-group').getByText('$7,000').waitFor(); await a.done();
}));
test('what the bids can do: the least and most cap room, the same drop counted once, and a result picked by hand', { skip: !tools }, () => each(async (browser, at) => {
  const a = await setup(browser, at, ([x, y, z]) => [[1, [x, 9000], [y, 3000]], [2, [z, 7000]]]), { panel, free, room, active, clean } = a, [[x, X], , [z, Z]] = free; await a.mine(); await panel.getByRole('heading', { name: 'What your bids can do' }).waitFor();
  const least = await a.row('Least cap room'); assert.ok(least.includes(usd(room - 16000)), `${room} less 9,000 and 7,000: ${least}`); assert.ok(least.includes(`${active + 2} of 30`)); const most = await a.row('Most cap room'); assert.ok(most.includes('Nobody') && most.includes(usd(room)));
  await panel.locator('#bid-pick-1').selectOption(x); const mine = await a.row('The result you pick'); assert.ok(mine.includes(X) && !mine.includes(Z) && mine.includes(usd(room - 9000))); await clean();
  a.L.bids = a.L.bids.map((g) => ({ ...g, picks: g.picks.map((p) => ({ ...p, drop_pid: '504' })) })); await a.press('Read my bids again'); await panel.getByText(/A player can be dropped only once, so when one of these wins/).waitFor(); await panel.locator('#bid-pick-1').selectOption(x); await panel.locator('#bid-pick-2').selectOption(z); assert.match(await panel.locator('.bid-outlook').innerText(), /Sample Extra 504 can be dropped only once, so only one of these bids can win/);
  await clean(); assert.deepEqual(sent(a.L), []); await a.done();
}));
test('the bidding window and each player’s button come from the league: next run, locked with the reason, not verified, first-come', { skip: !tools }, () => each(async (browser, at) => {
  const a = await setup(browser, at, ([x]) => [[1, [x, 4000]]]), { panel, page, L, free, clean } = a; L.window = 'bbid'; L.held = { [free[1][0]]: { code: 'waivers_later', badge: 'Sun', headline: 'Waivers — eligible for Sunday’s run' }, [free[2][0]]: { code: 'unknown', badge: 'Can’t confirm', headline: 'Availability could not be confirmed' } };
  await page.clock.setSystemTime(NOW + 61000);   // Home's Market box already read who can be added, and that answer is used for a minute; what the league changed since shows once the minute is over
  await a.mine(); await panel.locator('.bid-group').first().waitFor(); await a.to('market/free-agents'); await panel.getByRole('button', { name: 'Every free agent' }).click(); await panel.getByRole('button', { name: `Locked: ${free[1][1]}` }).first().waitFor(); assert.match(await panel.innerText(), /eligible for Sunday’s run/); assert.equal(await panel.getByRole('button', { name: `Not verified: ${free[2][1]}` }).first().isDisabled(), true); assert.equal(await panel.getByRole('button', { name: `Bid on ${free[0][1]}` }).first().isEnabled(), true);
  const words = await page.locator('.market-summary').innerText(); assert.match(words, /Blind bids open/); assert.match(words, /Next run \w{3} \w{3} \d+, .*ET\./); assert.match(words, /1 bid in 1 group/); await clean(); await a.done();
  const b = await setup(browser, at, () => []); b.L.window = 'fcfs'; await b.to('market/free-agents'); await b.panel.getByRole('button', { name: 'Every free agent' }).click(); await b.panel.getByRole('button', { name: `Add ${free[0][1]}` }).first().waitFor(); assert.match(await b.page.locator('.market-summary').innerText(), /First-come adds open/); await b.done();
}));
test('a group begun here: kept in this browser through a reload, a total over the cap warns but can be reviewed, and nothing is sent', { skip: !tools }, () => each(async (browser, at) => {
  const a = await setup(browser, at, ([x]) => [[1, [x, 4000]]]), { panel, page, box, L, free, room, press, clean } = a, [[x, X], [y, Y]] = free; L.window = 'bbid'; await a.mine(); await panel.getByRole('heading', { name: 'Group 1 Submitted' }).waitFor(); assert.doesNotMatch(await panel.innerText(), /Example plan/);
  await press('+ New group'); await box.locator('#bid-find').fill(Y); await clean(); await box.getByRole('button', { name: Y, exact: true }).click();
  const most = Math.floor(room / 1000) * 1000; await box.locator('#bid-amount').fill(String(most)); await box.locator('#bid-drop').selectOption('504'); await box.getByRole('button', { name: 'Add to the group' }).click(); await box.waitFor({ state: 'detached' });
  await panel.getByRole('heading', { name: 'Group 2 Draft' }).waitFor(); assert.match(await panel.innerText(), /in this browser · not sent/); await clean(); assert.deepEqual(sent(L), []);
  const freed = L.teams[ME].find((p) => p.id === '504'), over = most + 4000 - room - Number(freed.salary); if (over > 0) assert.ok((await panel.innerText()).includes(`Together these bids can come to ${usd(over)} more than your cap room.`)); assert.equal(await panel.getByRole('button', { name: 'Submit group 2' }).isEnabled(), true, 'MFL decides at the run, so it is a warning');
  await page.reload(); await a.to('market/my-bids'); await panel.getByRole('heading', { name: 'Group 2 Draft' }).waitFor(); assert.ok((await panel.innerText()).includes(Y)); assert.equal(L.bids.length, 1, 'MFL has only what was sent');
  await press(`Edit the bid on ${Y}`); await box.locator('#bid-amount').fill('1000'); await box.getByRole('button', { name: 'Keep this change' }).click(); await box.waitFor({ state: 'detached' }); await press('Submit group 2'); await box.getByText(`1. ${Y}, $1,000`).waitFor(); await a.shut(); await press('Delete draft'); assert.equal(await panel.getByRole('heading', { name: 'Group 2 Draft' }).count(), 0); assert.ok((await panel.innerText()).includes(X)); assert.deepEqual(sent(L), []); await a.done(); assert.equal(x !== y, true);
}));
test('past bids stay in this browser: what was waiting before a run is shown after it, not known until MFL’s moves reach past the run, and can be cleared', { skip: !tools }, () => each(async (browser, at) => {
  const a = await setup(browser, at, ([x]) => [[1, [x, 4000]]]), { panel, page, box, L, free, press, clean } = a; await a.mine(); await panel.getByText('No past bids are kept in this browser yet.').waitFor();
  const kept = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('market.bids.past'))); assert.equal(kept.length, 1); assert.ok(kept[0].endsWith(`.by.${ME}`), 'under the owner who made them');
  // the same entry, with its run a week earlier
  await page.evaluate((k) => { const v = JSON.parse(localStorage.getItem(k)); v[0].run -= 7 * 86400; localStorage.setItem(k, JSON.stringify(v)); }, kept[0]); await page.reload(); await a.to('market/my-bids');
  const past = panel.locator('.bid-past'); await past.getByText(`Group 1: ${free[0][1]} $4,000`).waitFor(); assert.match(await past.innerText(), /Not won|Not known yet/); assert.match(await past.innerText(), /never on a server/); await clean();
  await press('Clear past bids'); await box.getByRole('button', { name: 'Clear past bids' }).click(); await past.getByText('No past bids are kept in this browser yet.').waitFor(); assert.equal(L.bids.length, 1); assert.deepEqual(sent(L), []); await a.done();
}));
