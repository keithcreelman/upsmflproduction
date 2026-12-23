// Every league action, clicked through to the end against a made-up league that changes (sim_league.mjs): what stops it, the review, the send, a refusal,
// no answer, a double click, the receipt, and the roster and cap on the pages afterward. Sending is on only in the copy this test serves.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadTools } from './harness.mjs';
import { simLeague, simSite, SIGN_IN, NOW, ME, OTHER } from './sim_league.mjs';
const tools = loadTools(), ACTION = '/roster-workbench/action';
let browser;

async function open(change = () => {}) {
  const L = simLeague(); change(L);
  const server = simSite(L); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`;
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } }), page = await context.newPage(), errors = [], outside = [];
  page.setDefaultTimeout(6000); await page.clock.setSystemTime(NOW);
  page.on('pageerror', (e) => errors.push(e.stack.slice(0, 400))); page.on('request', (r) => { if (!r.url().startsWith(base) && !/^(about|data|blob):/.test(r.url())) outside.push(r.url()); });
  await page.goto(`${base}/#MFL_USER_ID=${encodeURIComponent(SIGN_IN)}`); await page.waitForFunction(() => /updated \d/.test(document.querySelector('#ups-ribbon')?.textContent));
  const box = page.locator('.udlg');
  const at = {
    L, page, box, errors,
    to: (route) => page.evaluate((r) => { location.hash = `#/${r}`; }, route),
    async pick(id, name) { await at.to('front-office/contract-actions'); await page.locator('#fo-action-player').selectOption(id); if (name) await page.locator('.fo-one').getByRole('button', { name, exact: true }).click(); },
    says: (text) => box.getByText(text).first().waitFor(),
    /** Presses the confirming button twice in one go, as an impatient double click would, and returns the receipt. */
    async send(label) { await box.getByRole('button', { name: label, exact: true }).evaluate((b) => { b.click(); b.click(); }); await box.getByRole('button', { name: 'Close', exact: true }).last().waitFor(); await page.waitForFunction(() => !/Sending…/.test(document.querySelector('.udlg')?.textContent ?? '')); return box.innerText(); },
    async close() { await box.getByRole('button', { name: 'Close', exact: true }).last().click(); await box.waitFor({ state: 'detached' }); },
    async room() { await at.to('front-office/roster-and-contracts'); return page.locator('.kit-cap').innerText(); },
    mine: (id) => L.teams[ME].find((p) => p.id === id),
  };
  at.end = async () => { assert.deepEqual(errors, []); assert.deepEqual(outside, [], 'nothing leaves this computer'); };
  at.stop = async (failed) => { if (failed) console.log('# on failure:', page.url(), errors, (await page.locator(await box.count() ? '.udlg' : 'main').innerText().catch(() => '')).slice(0, 900).replace(/\n+/g, ' | ')); await context.close(); await new Promise((r) => { server.close(r); server.closeAllConnections(); }); };
  return at;
}
const flows = {
  'cut: refused, no answer, then done once with the new cap room': async (a) => {
    await a.pick('502', 'Cut'); await a.says('Cap charge: $1,500, 2027 season.'); await a.says('Can’t be undone.'); a.L.mode[ACTION] = 'refuse';
    assert.match(await a.send('Drop'), /Made-up league says no|Nothing changed|refused/i); assert.ok(a.mine('502')); await a.close();
    a.L.mode[ACTION] = 'lost'; await a.pick('502', 'Cut'); assert.match(await a.send('Drop'), /Not confirmed|Check MFL/i); assert.ok(a.mine('502')); await a.close();
    delete a.L.mode[ACTION]; const before = a.L.count(ACTION); await a.pick('502', 'Cut'); const r = await a.send('Drop');
    assert.match(r, /Done/); assert.match(r, /Cap room: \$[\d,]+ before, \$[\d,]+ now/); assert.match(r, /Active roster: \d+ before, \d+ now/); assert.equal(a.L.count(ACTION), before + 1, 'a double click sends once'); assert.equal(a.mine('502'), undefined);
    await a.close(); await a.to('front-office/roster-and-contracts'); await a.page.waitForFunction(() => !/Sample Extra 502/.test(document.querySelector('.fo-page').innerText));
  },
  'cut: done by the league but the answer is lost': async (a) => {
    a.L.mode[ACTION] = 'silent'; await a.pick('502', 'Cut'); const r = await a.send('Drop'); assert.equal(a.mine('502'), undefined); assert.match(r, /Active roster: \d+ before, \d+ now/, 'the receipt shows what really changed'); await a.close();
  },
  'injured reserve and back': async (a) => {
    await a.pick('503', 'Place on IR'); await a.says('50% of his salary counts while on injured reserve.'); let r = await a.send('Move to IR'); assert.match(r, /Done/); assert.match(r, /Cap room: \$[\d,]+ before, \$[\d,]+ now/); assert.match(r, /Injured reserve: 1 before, 2 now/); if (process.env.SIM_SHOT) await a.page.screenshot({ path: process.env.SIM_SHOT }); await a.close();
    await a.page.locator('.kit-cap').getByText('IR 2').waitFor();   // the page that was behind the receipt is redrawn, without leaving it
    await a.pick('503', 'Activate'); r = await a.send('Activate from IR'); assert.match(r, /Injured reserve: 2 before, 1 now/); await a.close(); assert.equal(a.L.count(ACTION), 2);
    await a.pick('502'); assert.equal(await a.page.locator('.fo-one').getByRole('button', { name: 'Place on IR' }).count(), 0, 'a healthy player isn’t offered');
  },
  'extension: one year': async (a) => {
    await a.pick('500', '1 year'); const r = await a.send('Extend him'); assert.match(r, /Done/); assert.equal(a.L.count('/api/contracts/extension'), 1); assert.equal(a.mine('500').contractYear, '2'); await a.close();
  },
  'mid-year deal: two years': async (a) => {
    await a.pick('502', '2 years'); const r = await a.send('Make the contract'); assert.match(r, /Done/); assert.equal(a.L.count('/api/contracts/mym'), 1); assert.equal(a.mine('502').contractStatus, 'Vet-MYM'); await a.close();
  },
  'blind bid: placed, then withdrawn': async (a) => {
    const p = a.page; await a.to('market/free-agents'); await p.getByRole('button', { name: 'Bid on Sample Free Agent 1' }).click(); await p.locator('#bid-amount').fill('4000'); await a.box.getByRole('button', { name: 'Review bid' }).click(); await a.says('1. Sample Free Agent 1, $4,000');
    assert.match(await a.send('Submit bids'), /Done[\s\S]*MFL shows these bids/); assert.equal(a.L.count('/api/waivers/bbid-plan'), 1); assert.equal(a.L.bids.length, 1); await a.close();
    await a.to('market/my-bids'); await p.getByRole('button', { name: 'Withdraw group' }).click(); assert.match(await a.send('Withdraw bids'), /Done/); assert.equal(a.L.bids.length, 0); await a.close();
  },
  'first-come add with a drop': async (a) => {
    const p = a.page; await a.to('market/free-agents'); await p.getByRole('button', { name: 'Add Sample Free Agent 1' }).click(); await a.box.waitFor(); await a.says('Cap room $152,500 · active roster 29 of 30');
    await a.box.locator('select').first().selectOption('502'); await a.box.getByRole('button', { name: /Review/ }).click(); const r = await a.send('Add player'); assert.match(r, /Done/); assert.match(r, /Cap room: \$152,500 before, \$156,500 now/, '$5,000 leaves and $1,000 arrives'); assert.ok(a.mine('9001')); assert.equal(a.mine('502'), undefined); await a.close();
  },
  'lineup: change one starter': async (a) => {
    const p = a.page; await a.to('game-day/lineup'); const change = p.locator('main table select').first(); await change.waitFor(); const was = a.L.starters.slice(); await change.selectOption({ index: 1 });
    await p.getByRole('button', { name: /Review/ }).first().click(); a.L.mode['/api/submit-lineup'] = 'wrong'; assert.match(await a.send('Submit lineup'), /Not confirmed|doesn’t show/i, 'a yes from the league that didn’t take is caught'); await a.close();
    delete a.L.mode['/api/submit-lineup']; await p.getByRole('button', { name: /Review/ }).first().click(); assert.match(await a.send('Submit lineup'), /Done/); assert.notDeepEqual(a.L.starters.slice().sort(), was.sort()); await a.close();
  },
  'trade: offered, then canceled': async (a) => {
    const p = a.page; await a.to('market/trade-war-room'); await p.locator('#trade-partner').selectOption(OTHER); await p.locator('#trade-mine').selectOption('502'); await p.locator('#trade-theirs').selectOption({ index: 1 });
    await p.getByRole('button', { name: 'Review offer' }).click(); assert.match(await a.send('Send offer'), /Done[\s\S]*MFL shows your offer/); assert.equal(a.L.count('/api/trades/proposals'), 1); assert.equal(a.L.offers.outgoing.length, 1); await a.close();
    await a.to('market/trade-war-room/offers'); await p.getByRole('button', { name: /Cancel/ }).first().click(); await a.box.waitFor(); await a.send(await a.box.locator('.pri').last().innerText()); assert.equal(a.L.offers.outgoing.length, 0); await a.close();
  },
  'trade: an offer to me, accepted': async (a) => {
    const p = a.page; await a.to('market/trade-war-room/offers'); await p.getByRole('button', { name: /Accept/ }).first().click(); await a.box.waitFor(); const r = await a.send(await a.box.locator('.pri').last().innerText()); assert.match(r, /Done/); assert.equal(a.mine('502'), undefined); await a.close();
  },
  'trade: an offer to me, declined': async (a) => {
    await a.to('market/trade-war-room/offers'); await a.page.getByRole('button', { name: /Decline/ }).first().click(); await a.box.waitFor(); const r = await a.send(await a.box.locator('.pri, .danger').last().innerText()); assert.match(r, /Done/); assert.equal(a.L.offers.incoming.length, 0); assert.ok(a.mine('502')); assert.doesNotMatch(r, /before,/, 'nothing changed, so nothing is listed'); await a.close();
  },
  'trade: an offer to me, countered': async (a) => {
    await a.to('market/trade-war-room/offers'); await a.page.getByRole('button', { name: /Counter/ }).first().click(); await a.page.locator('#trade-counter').waitFor(); await a.page.locator('#trade-mine').selectOption('504'); await a.page.getByRole('button', { name: 'Review counter' }).click();
    assert.match(await a.send('Send counter'), /Done/); assert.equal(a.L.offers.incoming.length, 0); assert.equal(a.L.offers.outgoing.length, 1); await a.close();
  },
  'taxi call-up': async (a) => {
    const id = a.L.teams[ME].find((p) => p.status === 'TAXI_SQUAD').id; await a.pick(id, 'Call up'); const r = await a.send('Promote from taxi'); assert.match(r, /Done/); assert.match(r, /Cap room: \$152,500 before, \$147,500 now/); assert.match(r, /Taxi squad: 1 before, 0 now/); await a.close();
  },
  'full roster: no one can be activated, called up or added without a drop': async (a) => {
    await a.pick('500', 'Activate'); await a.says(/roster full/i); assert.equal(a.L.posts.length, 0); await a.box.getByRole('button').last().click(); await a.box.waitFor({ state: 'detached' });
    const id = a.L.teams[ME].find((p) => p.status === 'TAXI_SQUAD').id; await a.pick(id, 'Call up'); await a.says(/roster full/i); await a.box.getByRole('button').last().click(); await a.box.waitFor({ state: 'detached' });
    await a.to('market/free-agents'); await a.page.getByRole('button', { name: 'Add Sample Free Agent 1' }).click(); await a.box.getByRole('button', { name: /Review/ }).click(); await a.says(/full/i); assert.equal(a.L.posts.length, 0);
  },
  'every other send: refused, then no answer, and nothing is called done': async (a) => {
    const p = a.page, review = {
      '/api/contracts/extension': async () => { await a.pick('500', '1 year'); return 'Extend him'; }, '/api/contracts/mym': async () => { await a.pick('502', '2 years'); return 'Make the contract'; },
      '/api/waivers/bbid-plan': async () => { await a.to('home'); await a.to('market/free-agents'); await p.getByRole('button', { name: 'Bid on Sample Free Agent 1' }).click(); await p.locator('#bid-amount').fill('4000'); await a.box.getByRole('button', { name: 'Review bid' }).click(); return 'Submit bids'; },
      '/api/trades/proposals': async () => { await a.to('home'); await a.to('market/trade-war-room'); await p.locator('#trade-partner').selectOption(OTHER); if (!(await p.locator('.market-trade-table').count())) { await p.locator('#trade-mine').selectOption('504'); await p.locator('#trade-theirs').selectOption({ index: 1 }); } else await p.locator('#trade-theirs').selectOption({ index: 1 }); await p.getByRole('button', { name: 'Review offer' }).click(); return 'Send offer'; },
    };
    const books = JSON.stringify([a.L.teams, a.L.bids, a.L.offers]);
    for (const [path, go] of Object.entries(review)) for (const how of ['refuse', 'lost']) {
      a.L.mode[path] = how; const label = await go(), n = a.L.count(path), r = await a.send(label); assert.doesNotMatch(r, /^Done/m, `${path} ${how}`); assert.match(r, how === 'refuse' ? /Not done|refused|Nothing|says no/i : /Not confirmed|Check|couldn’t|didn’t answer/i, `${path} ${how}`); assert.equal(a.L.count(path), n + 1, `${path} ${how}: sent once`); await a.close();
    }
    assert.equal(JSON.stringify([a.L.teams, a.L.bids, a.L.offers]), books, 'the league is unchanged');
  },
};
const offered = (L) => { L.offers.incoming.push({ trade_id: '3', from_franchise_id: OTHER, to_franchise_id: ME, will_give_up: L.teams[OTHER][0].id, will_receive: '502' }); };
const setup = { 'first-come add with a drop': (L) => { L.window = 'fcfs'; }, 'trade: an offer to me, accepted': offered, 'trade: an offer to me, declined': offered, 'trade: an offer to me, countered': offered,
  'full roster: no one can be activated, called up or added without a drop': (L) => { L.window = 'fcfs'; L.addMine('ROSTER'); } };
const only = process.env.SIM_ONLY;
test('Simulated transactions, start to finish', { skip: !tools, concurrency: 4 }, async (t) => {
  browser = await tools.pw.chromium.launch();
  try {
    await Promise.all(Object.entries(flows).filter(([n]) => !only || n.includes(only)).map(([name, run]) => t.test(name, async () => {
      const a = await open(setup[name]); let failed = true;
      try { await run(a); await a.end(); failed = false; } finally { await a.stop(failed); }
    })));
    const shipped = fs.readFileSync(new URL('../../src/live/actions.js', import.meta.url), 'utf8'); assert.match(shipped, /export const SENDS_ENABLED = false;/, 'the shipped switch is off');
  } finally { await browser.close(); }
});
