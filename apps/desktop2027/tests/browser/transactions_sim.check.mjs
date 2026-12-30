// Every league action, clicked through to the end against a made-up league that changes (sim_league.mjs): what stops it, the review, the send, a refusal,
// no answer, a double click, the receipt, and the roster and cap on the pages afterward. Sending is on only in the copy this test serves.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { everyFreeAgent, loadTools, runAxe, THEMES } from './harness.mjs';
import { simLeague, simSite, SIGN_IN, ME, OTHER, signInAs } from './sim_league.mjs';
/** Next season's room is said once, in the plan's own figures, and is "At most" while any charge on it is still unknown. */
const sameRoom = async (p) => { const t = (await p.locator('.sc-fig.is-main').innerText()).replace(/\s+/g, ' '); assert.match(t, /2027 cap room At most \$\d{1,3}(?:,\d{3})*/i); assert.equal(await p.locator('.fo-head').getByText(/2027 room/i).count(), 0, 'not said a second time above it'); };
const THIRD = '0003', tools = loadTools(), ACTION = '/roster-workbench/action';
let browser;

async function open(change = () => {}) {
  const L = simLeague(); change(L);
  const server = simSite(L); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`;
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } }), page = await context.newPage(), errors = [], outside = [];
  page.setDefaultTimeout(6000); await page.clock.setSystemTime(L.now);
  page.on('pageerror', (e) => errors.push(e.stack.slice(0, 400))); page.on('request', (r) => { if (!r.url().startsWith(base) && !/^(about|data|blob):/.test(r.url()) && !(r.resourceType() === 'image' && PICTURES.test(r.url()))) outside.push(r.url()); }); await context.route(PICTURES, (r) => r.abort());   // player photos and club logos: the two approved hosts, never really asked here
  await signInAs(page, base, SIGN_IN); await page.waitForFunction(() => /updated \d/.test(document.querySelector('#ups-ribbon')?.textContent));
  const box = page.locator('.udlg:not(:has(.dc-window))'), choices = page.locator('.udlg', { has: page.locator('.dc-window') });   // a contract choice opens in a window of its own, and the review opens over it
  const at = {
    L, page, box, errors,
    /** Closes the window of contract choices, if one is open. */
    async shut() { if (await choices.count()) { await choices.getByRole('button', { name: 'Close', exact: true }).last().click(); await choices.waitFor({ state: 'detached' }); } },
    async to(route) { await at.shut(); await page.evaluate((r) => { location.hash = `#/${r}`; }, route); },
    /** Opens one choice of one player on Decisions & Cap Plan, where he stands: 'cut', 'ext1', 'mym2', 'tag', 'rs', 'up'. -> { card, go, plan } */
    async choice(id, key) {
      await at.to('front-office/decisions-and-cap-plan'); const chip = page.locator(`[data-fk="pb-${id}"]`), one = choices; await chip.click(); await one.waitFor(); await one.locator(`[data-fk="dc-${id}-${key}-more"]`).click(); await one.locator('.dc-card').first().waitFor(); assert.equal(await one.locator('.dc-card').count(), 1, 'the action that was pressed, and nothing else');
      return { row: one, chip, card: one.locator('.dc-card').filter({ has: page.locator(`[data-fk="dc-${id}-${key}-go"]`) }), go: one.locator(`[data-fk="dc-${id}-${key}-go"]`), plan: one.locator(`[data-fk="dc-${id}-${key}-plan"]`) };
    },
    /** Presses Execute for one choice. Injured reserve and the taxi squad change no contract, so those moves are on the player's own page. */
    async pick(id, key) { if (/^(toir|activate|totaxi)$/.test(key)) { await at.to(`player/${id}/contract`); await page.locator(`[data-fk="dc-mv-${id}-${key}"]`).click(); return; } await (await at.choice(id, key)).go.click(); },
    says: (text) => box.getByText(text).first().waitFor(),
    /** Presses the confirming button twice in one go, as an impatient double click would, and returns the receipt. */
    async send(label) { await box.getByRole('button', { name: label, exact: true }).evaluate((b) => { b.click(); b.click(); }); await box.getByRole('button', { name: 'Close', exact: true }).last().waitFor(); await page.waitForFunction(() => !/Sending…/.test(document.querySelector('.udlg')?.textContent ?? '')); return box.innerText(); },
    async close() { await box.getByRole('button', { name: 'Close', exact: true }).last().click(); await box.waitFor({ state: 'detached' }); },
    async room() { await at.to('front-office/roster'); return page.locator('.fo-head').innerText(); },
    mine: (id) => L.teams[ME].find((p) => p.id === id),
  };
  at.end = async () => { assert.deepEqual(errors, []); assert.deepEqual(outside, [], 'nothing leaves this computer'); };
  at.stop = async (failed) => { if (failed) console.log('# on failure:', page.url(), errors, (await page.locator(await box.count() ? '.udlg' : 'main').innerText().catch(() => '')).slice(0, 900).replace(/\n+/g, ' | ')); await context.close(); await new Promise((r) => { server.close(r); server.closeAllConnections(); }); };
  return at;
}
const addFrom = async (p, slot, id) => { await p.locator(`#trade-${slot}`).click(); await (id ? p.locator(`#trade-${slot}-roster [data-add="${id}"]`) : p.locator(`#trade-${slot}-roster [data-add]`).first()).click(); };   // the trade builder: a player is added from the team's roster
const options = async (p) => { const b = p.locator('[data-fk="fo-manage"]'); if (await b.getAttribute('aria-expanded') !== 'true') await b.click(); };   // saving, copying and naming a plan are behind its name
const PICTURES = /^https:\/\/(a\.espncdn\.com|www48\.myfantasyleague\.com)\//;
const HELD = { state: 'locked', season: '2026', franchise_id: OTHER, reason: "He was tagged for 2026, so he can't be tagged again, extended, or given a Mid-Year Multi or a preseason multi-year deal until he has gone through the Free Agent Auction. A trade, a cut or a new pickup doesn't change that (§C8)." };
/** Clears the pending sends this browser keeps, as if the commissioner had settled them. */
const forget = (a) => a.page.evaluate(async (me) => { const { store } = await import('/js/core/store.js'), { placeFor } = await import('/js/core/whose.js'), p = placeFor(store, me); p.store.set(p.key(`sends.${me}`), []); }, ME);
const flows = {
  'tag limits: a player the league holds, or can’t judge, is offered nothing on any page, and the page says so once when it can’t ask': async (a) => {
    const main = a.page.locator('#ups-main'), read = async (route, wait) => { await a.to(route); if (wait) await main.getByText(wait).first().waitFor(); return (await main.innerText()).replace(/\s+/g, ' '); }, sideways = () => a.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const keep = ['dc', 'pb'].flatMap((x) => ['ext', 'mym', 'tag'].map((k) => `[data-fk^="${x}-ID-${k}"]`)).join(), offers = (id) => main.locator(keep.replaceAll('ID', id)).count();
    await a.to('player/502/contract'); const one = main.locator('.fo-choices'); await one.getByText(/He was tagged for 2026, so he can’t be tagged again/).first().waitFor(); assert.equal(await offers('502'), 0); assert.doesNotMatch(await one.innerText(), /§|can't/);
    await a.to('player/504/contract'); await one.getByText(/Needs a commissioner check/).first().waitFor(); assert.equal(await offers('504'), 0);
    await a.to('front-office/decisions-and-cap-plan'); await main.locator('[data-fk^="pb-505-mym"]').first().waitFor(); assert.deepEqual([await offers('502'), await offers('504')], [0, 0], 'nor on the decisions page');
    await a.to('front-office/decisions-and-cap-plan/tags'); await main.locator('.dc-board').waitFor(); assert.deepEqual([await offers('502'), await offers('504')], [0, 0]); assert.deepEqual(await runAxe(a.page, tools.axeSource), []);
    assert.match(await read('front-office/roster', 'Needs a commissioner check'), /Auction only/); assert.match(await read('player/502/contract', 'Auction only'), /He was tagged for 2026/); assert.match(await read('player/504/contract', 'Needs a commissioner check'), /can’t tell whether his tag limits still apply/);
    const PLACES = ['front-office/decisions-and-cap-plan/tags', 'front-office/decisions-and-cap-plan', 'front-office/roster', 'player/504/contract'];
    for (const width of [375, 320]) { await a.page.setViewportSize({ width, height: 800 }); for (const route of PLACES) { await a.to(route); await a.page.waitForTimeout(150); assert.ok(await sideways() <= 0, `${route} ${width}`); if (process.env.SHOT) await a.page.screenshot({ path: `${process.env.SHOT}${route.replaceAll('/', '_')}_${width}.png`, fullPage: true }); } }
    await a.page.setViewportSize({ width: 1440, height: 1000 }); assert.doesNotMatch(await read('front-office/decisions-and-cap-plan'), /Tag limits couldn’t be checked/);
  },
  'tag limits: a league that can’t say is said once, and nothing is sent until it can': async (a) => {
    const said = a.page.getByText(/Tag limits couldn’t be checked/); for (const route of ['front-office/decisions-and-cap-plan', 'front-office/decisions-and-cap-plan/tags', 'front-office/roster', 'player/502/contract', 'market/free-agents']) { await a.to(route); if (/^market/.test(route)) { const b = a.page.getByRole('button', { name: 'Low-cost MYM' }).first(); await b.waitFor(); await b.click(); } await said.first().waitFor(); assert.equal(await said.count(), 1, route); if (process.env.SHOT) await a.page.screenshot({ path: `${process.env.SHOT}none_${route.replaceAll('/', '_')}.png` }); }
    for (const route of ['front-office/adjustments-and-penalties', 'home']) { await a.to(route); await a.page.waitForTimeout(150); assert.equal(await said.count(), 0, route); }
    await a.pick('502', 'mym2'); await a.says(/his tag limits couldn’t be checked/); assert.equal(await a.box.getByRole('button', { name: 'Make the contract' }).count(), 0, 'and there is nothing to press'); await a.page.keyboard.press('Escape');
  },
  'cut: refused, no answer, then done once with the new cap room': async (a) => {
    await a.pick('502', 'cut'); await a.says('Cap charge: $1,500, 2027 season.'); await a.says('Can’t be undone.'); a.L.mode[ACTION] = 'refuse';
    assert.match(await a.send('Drop'), /Made-up league says no|Nothing changed|refused/i); assert.ok(a.mine('502')); await a.close();
    a.L.mode[ACTION] = 'lost'; await a.pick('502', 'cut'); assert.match(await a.send('Drop'), /Not confirmed|Check MFL/i); assert.ok(a.mine('502')); await a.close();
    delete a.L.mode[ACTION]; const before = a.L.count(ACTION);
    // nobody knows whether it went through, so the same cut isn't sent again until MFL, read twice well apart, shows it didn't happen. Nobody can clear it by saying so
    { const c = await a.choice('502', 'cut'); assert.ok(await c.go.isDisabled()); assert.match(await c.row.innerText(), /is pending\. MFL has to show how it ended first/); assert.equal(a.L.count(ACTION), before); await a.shut(); }
    await a.to('front-office/decisions-and-cap-plan/moves'); const look = a.page.getByRole('button', { name: /^Check MFL again: / }), sent = a.L.now, later = (min) => { a.L.now = sent + min * 60e3; return a.page.clock.setSystemTime(a.L.now); }; await look.click(); await a.says(/doesn’t show how it ended\. That doesn’t mean it failed/); await a.close(); await later(11); await look.click(); await a.says(/doesn’t show how it ended/); await a.close(); await later(17); await look.click(); await a.page.waitForFunction(() => !document.querySelector('.pl-state.is-pending')); assert.match(await a.page.locator('.pl-state.is-failed').last().innerText(), /Didn’t happen/); assert.equal(a.L.count(ACTION), before, 'looking sends nothing');
    await a.pick('502', 'cut'); const r = await a.send('Drop');
    assert.match(r, /Completed/); assert.match(r, /Cap room: \$[\d,]+ before, \$[\d,]+ now/); assert.match(r, /Active roster: \d+ before, \d+ now/); assert.equal(a.L.count(ACTION), before + 1, 'a double click sends once'); assert.equal(a.mine('502'), undefined);
    await a.close(); await a.to('front-office/roster'); await a.page.waitForFunction(() => !/Sample Extra 502/.test(document.querySelector('.fo-page').innerText));
    // Activity & History lists the three as they ended, newest first, and says what isn't known about held moves
    await a.to('front-office/activity-and-history'); const list = a.page.locator('#fo-outcomes'), rows = (await list.locator('li').first().waitFor(), await list.locator('li > :first-child').allInnerTexts()).slice(0, 3); assert.deepEqual(rows, ['Completed', 'Didn’t happen', 'Failed']); assert.ok(await list.evaluate((n) => n.open)); assert.match(await list.innerText(), /MFL still showed it as it was at two later checks, so it can be sent again/); assert.match(await list.innerText(), /It doesn’t mean nothing is held/);
    await list.getByText('Receipt', { exact: true }).click(); assert.match(await list.innerText(), /Cap room: \$[\d,]+ before, \$[\d,]+ now/);
  },
  'cut: done by the league but the answer is lost': async (a) => {
    a.L.mode[ACTION] = 'silent'; await a.pick('502', 'cut'); const r = await a.send('Drop'); assert.equal(a.mine('502'), undefined); assert.match(r, /Active roster: \d+ before, \d+ now/, 'the receipt shows what really changed'); await a.close();
  },
  'injured reserve and back': async (a) => {
    await a.pick('503', 'toir'); await a.says('50% of his salary counts while on injured reserve.'); let r = await a.send('Move to IR'); assert.match(r, /Completed/); assert.match(r, /Cap room: \$[\d,]+ before, \$[\d,]+ now/); assert.match(r, /Injured reserve: 1 before, 2 now/); if (process.env.SIM_SHOT) await a.page.screenshot({ path: process.env.SIM_SHOT }); await a.close();
    await a.page.locator('[data-fk="dc-mv-503-activate"]').waitFor();   // the page that was behind the receipt is redrawn, without leaving it
    await a.pick('503', 'activate'); r = await a.send('Activate from IR'); assert.match(r, /Injured reserve: 2 before, 1 now/); await a.close(); assert.equal(a.L.count(ACTION), 2);
    await a.to('player/502/contract'); await a.page.locator('.fo-choices .dc').waitFor(); assert.equal(await a.page.locator('[data-fk="dc-mv-502-toir"]').count(), 0, 'a healthy player isn’t offered');
  },
  'extension: one year': async (a) => {
    await a.pick('500', 'ext1'); const r = await a.send('Extend him'); assert.match(r, /Completed/); assert.equal(a.L.count('/api/contracts/extension'), 1); assert.equal(a.mine('500').contractYear, '2'); await a.close();
  },
  'extension: the price changed after the review, so both prices are shown and the new one is reviewed before anything is sent': async (a) => {
    const PATH = '/api/contracts/extension', cells = () => a.box.locator('.kit-terms tbody tr').evaluateAll((trs) => trs.map((tr) => [...tr.children].map((c) => `${c.querySelector('strong') ? '*' : ''}${c.textContent.trim()}`)));
    await a.pick('500', 'ext1'); await a.says('This is a live transaction and will be submitted to MFL.'); const pays = async () => (await a.box.locator('.fo-eff tbody tr').nth(1).innerText()).replace(/\s+/g, ' '), room = async () => (await a.box.locator('.fo-eff tbody tr').nth(3).innerText()).replace(/\s+/g, ' '); assert.match(await pays(), /^Contract after \$5,000 \$15,000$/); assert.match(await room(), /At most \$275,000$/); const was = await a.box.locator('.kit-lines li').allInnerTexts(); a.L.mode[PATH] = 'terms'; assert.match(await a.send('Extend him'), /The price changed[\s\S]*What is different is in bold\. Nothing was changed\./); assert.equal(a.mine('500').contractYear, '1');
    const rows = await cells(), year = rows.find(([x]) => /2027:/.test(x)), same = rows.find(([x]) => /2026:/.test(x)); assert.deepEqual(rows.map(([x]) => x.replace('*', '')), ['2026: $5,000', '2027: $15,000', ...was], 'the terms that were reviewed, line for line: each year is in the table, the rest in the list'); assert.match(year.join(' | '), /^\*2027: \$([\d,]+) \| \*2027: \$([\d,]+)$/); const [x, y] = year.map((t) => Number(t.replace(/^.*\$|,/g, ''))); assert.equal(y - x, 5000); assert.equal(same[0], same[1]); assert.doesNotMatch(same[0], /\*/);
    if (process.env.SIM_SHOT) await a.page.screenshot({ path: process.env.SIM_SHOT });
    delete a.L.mode[PATH]; const n = a.L.count(PATH); await a.box.getByRole('button', { name: 'Review the new terms' }).click(); await a.says(/2027 is \$20,000, the league’s price\. This site had worked out \$15,000\./); assert.match(await pays(), /^Contract after \$5,000 \$20,000$/, 'the confirmation shows the price that will be charged'); assert.match(await room(), /At most \$270,000$/, 'and the room that leaves'); assert.equal(await a.box.count(), 1); assert.equal(a.L.count(PATH), n, 'nothing goes until the new terms are confirmed');
    assert.match(await a.send('Extend him'), /Completed/); assert.equal(a.L.count(PATH), n + 1); await a.close();
    a.L.mode['/api/contracts/mym'] = 'refuse'; await a.pick('502', 'mym2'); await a.send('Make the contract'); assert.equal(await a.box.locator('.kit-terms').count(), 0, 'a refusal with the same terms shows no comparison'); await a.close();
  },
  'over the cap next season: the choice shows what is left by season as the amount is typed, and it can still be reviewed': async (a) => {
    // The league hasn't ruled whether UPS refuses here, so this stays a warning.
    const p = a.page, { row } = await a.choice('500', 'ext2'); await row.locator('[data-fk="dc-500-split"]').click(); const { card, go } = await a.choice('500', 'ext2'), type = async (n) => { await row.locator('[data-fk="dc-500-ext2-y0"]').fill(String(n)); await p.waitForTimeout(150); };
    const left = async () => { const t = (await card.innerText()).replace(/\s+/g, ' '), m = /2027 (?:–|\$[\d,]+) \$[\d,]+ [+−]\$[\d,]+ (?:At (?:most|least) )?\$([\d,]+)( over)?/.exec(t) ?? assert.fail(t); return (m[2] ? -1 : 1) * Number(m[1].replace(/,/g, '')); };
    await type(40000); const first = await left(); assert.ok(first < 0, `over the limit: ${first}`); await type(39000); assert.equal(await left() - first, 1000, 'it follows the terms');
    assert.equal(await go.isDisabled(), false, 'a warning, not a refusal'); await go.click(); await a.says('This is a live transaction and will be submitted to MFL.'); assert.match(await a.box.locator('.fo-eff').innerText(), /\$39,000/); await a.box.locator('.fo-effect .fo-warn').waitFor(); assert.match(await a.box.locator('.fo-effect .fo-warn').innerText(), /2027.*over/); assert.equal(await a.box.getByRole('button', { name: 'Extend him' }).isDisabled(), false); assert.equal(a.L.posts.length, 0);
    await a.box.getByRole('button', { name: 'Cancel' }).click(); await type(10000); assert.ok(await left() > first);
  },
  'MYM: two years': async (a) => {
    await a.pick('502', 'mym2'); const r = await a.send('Make the contract'); assert.match(r, /Completed/); assert.equal(a.L.count('/api/contracts/mym'), 1); assert.equal(a.mine('502').contractStatus, 'Vet-MYM'); await a.close();
  },
  'blind bid: placed, then withdrawn': async (a) => {
    const p = a.page; await a.to('market/free-agents'); await everyFreeAgent(p); await p.getByRole('button', { name: 'Bid on Sample Free Agent 1' }).click(); await p.locator('#bid-amount').fill('4000'); await a.box.getByRole('button', { name: 'Review bid' }).click(); await a.says('1. Sample Free Agent 1, $4,000');
    assert.match(await a.send('Submit bids'), /Completed[\s\S]*MFL shows these bids/); assert.equal(a.L.count('/api/waivers/bbid-plan'), 1); assert.equal(a.L.bids.length, 1); await a.close();
    await a.to('market/my-bids'); await p.getByRole('button', { name: 'Cancel group' }).click(); assert.match(await a.send('Cancel these bids'), /Completed/); assert.equal(a.L.bids.length, 0); await a.close();
  },
  'first-come add with a drop': async (a) => {
    const p = a.page; await a.to('market/free-agents'); await everyFreeAgent(p); await p.getByRole('button', { name: 'Add Sample Free Agent 1' }).click(); await a.box.waitFor(); await a.says('29 → 30 of 30 · uses an open spot'); await a.says('$152,500 Actual'); await a.says('$151,500 Calculated');
    await a.box.locator('select').first().selectOption('502'); await a.box.getByRole('button', { name: /Review/ }).click(); const r = await a.send(/^Confirm add/); assert.match(r, /Completed\. MFL shows the add/); assert.match(r, /Cap room: \$152,500 before, \$156,500 now/, '$5,000 leaves and $1,000 arrives'); assert.ok(a.mine('9001')); assert.equal(a.mine('502'), undefined); await a.close();
  },
  'lineup: change one starter': async (a) => {
    const p = a.page; await a.to('game-day/my-matchup'); const was = a.L.starters.slice(), changed = () => a.L.starters.filter((x) => !was.includes(x)).length; assert.match(await p.locator('.gd-tools').innerText(), /18 of 18 set/); await p.locator('.gd-pick').first().click(); await a.box.locator('.gd-opt').first().click();await a.box.getByRole('button',{name:'Apply to my draft'}).click();
    const review = async () => { await p.locator('#gd-review').click(); await a.box.getByRole('button', { name: /^Continue/ }).click(); };
    await review(); a.L.mode['/api/submit-lineup'] = 'wrong'; assert.match(await a.send('Submit lineup'), /Pending\. It was sent, but MFL hasn’t confirmed it/, 'a yes from the league that didn’t take is caught'); await a.close();
    assert.equal(changed(), 0); delete a.L.mode['/api/submit-lineup']; await review(); assert.match(await a.send('Submit lineup'), /Completed/); assert.equal(changed(), 1); assert.equal(a.L.starters.length, 18); await a.close();
    await p.locator('.gd-staged').waitFor({ state: 'detached' }); assert.doesNotMatch(await p.locator('main').innerText(), /changed since you started/, 'what was sent is no longer waiting');
  },
  'trade: offered, then canceled': async (a) => {
    const p = a.page; await a.to('market/trade-war-room'); await p.locator('#trade-partner').selectOption(OTHER); await addFrom(p, 'mine', '502'); await addFrom(p, 'theirs');
    await p.getByRole('button', { name: 'Review offer' }).click(); assert.match(await a.send('Send offer'), /Completed[\s\S]*MFL shows your offer/); assert.equal(a.L.count('/api/trades/proposals'), 1); assert.equal(a.L.offers.outgoing.length, 1); await a.close();
    await a.to('market/trade-war-room/offers'); await p.getByRole('button', { name: /Cancel/ }).first().click(); await a.box.waitFor(); await a.send(await a.box.locator('.pri').last().innerText()); assert.equal(a.L.offers.outgoing.length, 0); await a.close();
  },
  'trade: an offer to me, accepted': async (a) => {
    const p = a.page; await a.to('market/trade-war-room/offers'); await p.getByRole('button', { name: /Accept/ }).first().click(); await a.box.waitFor(); const r = await a.send(await a.box.locator('.pri').last().innerText()); assert.match(r, /Completed/); assert.equal(a.mine('502'), undefined); await a.close();
  },
  'trade: an offer to me, rejected': async (a) => {
    await a.to('market/trade-war-room/offers'); await a.page.getByRole('button', { name: /Reject/ }).first().click(); await a.box.waitFor(); const r = await a.send(await a.box.locator('.pri, .danger').last().innerText()); assert.match(r, /Completed/); assert.equal(a.L.offers.incoming.length, 0); assert.ok(a.mine('502')); assert.doesNotMatch(r, /before,/, 'nothing changed, so nothing is listed'); await a.close();
  },
  'trade: an offer to me, countered': async (a) => {
    await a.to('market/trade-war-room/offers'); await a.page.getByRole('button', { name: /Counter/ }).first().click(); await a.page.locator('#trade-counter').waitFor(); await addFrom(a.page, 'mine', '504'); await a.page.getByRole('button', { name: 'Review counter' }).click();
    assert.match(await a.send('Send counter'), /Completed/); assert.equal(a.L.offers.incoming.length, 0); assert.equal(a.L.offers.outgoing.length, 1); await a.close();
  },
  'taxi call-up': async (a) => {
    const id = a.L.teams[ME].find((p) => p.status === 'TAXI_SQUAD').id; await a.pick(id, 'up'); const r = await a.send('Promote from taxi'); assert.match(r, /Completed/); assert.match(r, /Cap room: \$152,500 before, \$147,500 now/); assert.match(r, /Taxi squad: 1 before, 0 now/); await a.close();
  },
  'full roster: no one can be activated, called up or added without a drop': async (a) => {
    await a.pick('500', 'activate'); await a.says(/roster full/i); assert.equal(a.L.posts.length, 0); await a.box.getByRole('button').last().click(); await a.box.waitFor({ state: 'detached' });
    const id = a.L.teams[ME].find((p) => p.status === 'TAXI_SQUAD').id; await a.pick(id, 'up'); await a.says(/roster full/i); await a.box.getByRole('button').last().click(); await a.box.waitFor({ state: 'detached' });
    await a.to('market/free-agents'); await everyFreeAgent(a.page); await a.page.getByRole('button', { name: 'Add Sample Free Agent 1' }).click(); await a.box.getByRole('button', { name: /Review/ }).click(); await a.says(/full/i); assert.equal(a.L.posts.length, 0);
  },
  'restructure: refused, no answer, then done once, and the cap moves': async (a) => {
    const PATH = '/commish-contract-update', review = async () => { await a.to('home'); const c = await a.choice('503', 'rs'); await c.row.locator('[data-fk="dc-503-rs-y0"]').fill('10000'); await c.go.click(); };
    a.L.mode[PATH] = 'refuse'; await review(); await a.says('2026: $10,000, was $20,000'); await a.says('2027: $30,000, was $20,000'); await a.says('This is a live transaction and will be submitted to MFL.'); assert.match(await a.send('Restructure him'), /says no/i); assert.equal(a.mine('503').salary, '20000'); await a.close();
    for (const how of ['lost', 'wrong']) {
      a.L.mode[PATH] = how; await review(); const said = await a.send('Restructure him'); assert.doesNotMatch(said, /^Completed/m, 'a yes that didn’t take is caught'); await a.close();
      // pending: it says so in the plan, and nothing more can be sent for his contract until it is settled
      await a.to('home'); const c = await a.choice('503', 'rs'); assert.ok(await c.go.isDisabled(), `${how}: not twice while it is pending. ${said}`); assert.match(await c.card.innerText(), /“Restructure Sample Extra 503” is pending\. MFL has to show how it ended first/); await a.to('front-office/decisions-and-cap-plan/moves'); await a.page.locator('.pl-state.is-pending').getByText(/MFL hasn’t confirmed it/).waitFor();
      await forget(a);
    }
    delete a.L.mode[PATH]; const n = a.L.count(PATH); await review(); const r = await a.send('Restructure him'); assert.match(r, /Completed/); const [, was, now] = /Cap room: \$([\d,]+) before, \$([\d,]+) now/.exec(r); const v = (x) => Number(x.replace(/,/g, '')); assert.equal(v(now) - v(was), 10000);
    assert.equal(a.L.count(PATH), n + 1, 'a double click sends once'); assert.equal(a.mine('503').contractStatus, 'Vet-FAA-BL'); assert.equal(a.mine('503').contractInfo, 'CL 2| TCV 40K| AAV 20K| Y1-10K, Y2-30K| GTD: 30K| Restructured 2026'); await a.close();
  },
  'what was typed for a restructure or an extension is still there after Refresh and after another page, for that player only': async (a) => {
    const p = a.page, again = async () => { await a.shut(); await p.locator('#ups-ribbon').getByRole('button', { name: 'Refresh' }).click(); await p.waitForTimeout(800); };
    const rs = await a.choice('503', 'rs'), year = rs.row.locator('[data-fk="dc-503-rs-y0"]'); await year.fill('12000'); await again(); await a.choice('503', 'rs'); assert.equal(await year.inputValue(), '12000', 'after Refresh');
    await a.to('home'); await a.choice('503', 'rs'); assert.equal(await year.inputValue(), '12000', 'after another page');
    await year.fill('3000'); await rs.card.getByText(/at least/).last().waitFor(); assert.ok(await rs.go.isDisabled()); assert.ok(await rs.plan.isDisabled(), 'a rule that isn’t met can’t be planned either'); await year.fill(''); await rs.card.getByText('Use whole thousands, $1,000 or more.').waitFor(); assert.doesNotMatch(await rs.card.innerText(), /NaN|null/);
    await year.fill('12000'); await rs.plan.click(); await a.to('home'); await a.choice('503', 'rs'); assert.equal(await year.inputValue(), '12000', 'and once it is in the plan');
    const ext = await a.choice('500', 'ext2'), first = ext.row.locator('[data-fk="dc-500-ext2-y0"]'); await ext.row.locator('[data-fk="dc-500-split"]').click(); await first.fill('15000'); await again(); await a.choice('500', 'ext2'); assert.equal(await first.inputValue(), '15000', 'the loaded choice and the amount after Refresh');
    await ext.plan.click(); await a.to('home'); await a.choice('500', 'ext2'); assert.equal(await first.inputValue(), '15000'); assert.equal(a.L.posts.length, 0);
  },
  'loaded extension: refused, no answer, then done once with both years': async (a) => {
    const PATH = '/api/contracts/extension', split = async (n) => { await a.to('home'); const { row, card, go } = await a.choice('500', 'ext2'), first = row.locator('[data-fk="dc-500-ext2-y0"]'); if (!await first.count()) await row.locator('[data-fk="dc-500-split"]').click(); if (await first.inputValue() !== String(n)) await first.fill(String(n)); return { card, go }; };
    const low = await split(9000); await low.card.getByText(/at least \$10,000/).first().waitFor(); assert.ok(await low.go.isDisabled());
    for (const how of ['refuse', 'lost']) {
      a.L.mode[PATH] = how; await (await split(15000)).go.click(); await a.says('This is a live transaction and will be submitted to MFL.'); assert.match(await a.box.locator('.fo-eff').innerText(), /\$15,000\s+\$35,000/); assert.doesNotMatch(await a.send('Extend him'), /^Completed/m, how); assert.equal(a.mine('500').contractYear, '1'); await a.close();
      const after = await split(15000); if (how === 'refuse') assert.equal(await after.go.isDisabled(), false, 'refused: nothing is waiting'); else { assert.ok(await after.go.isDisabled(), 'no answer: it is pending, and can’t be sent twice'); assert.match(await after.card.innerText(), /is pending\. MFL has to show how it ended first/); await a.to('front-office/decisions-and-cap-plan/moves'); await a.page.locator('.is-pending').getByText(/hasn’t confirmed it/).first().waitFor(); }
    }
    // MFL shows the contract after all: Completed, and nothing was sent a second time
    delete a.L.mode[PATH]; const n = a.L.count(PATH); a.L.mine2('500'); await a.to('front-office/decisions-and-cap-plan/moves'); await a.page.locator('#ups-ribbon').getByRole('button', { name: 'Refresh' }).click(); await a.page.locator('.pl-state.is-completed').getByText(/Completed/).first().waitFor(); assert.equal(a.L.count(PATH), n);
  },
  'loaded extension: done once with both years': async (a) => {
    const PATH = '/api/contracts/extension', { row } = await a.choice('500', 'ext2'); await row.locator('[data-fk="dc-500-split"]').click(); await row.locator('[data-fk="dc-500-ext2-y0"]').fill('15000'); await (await a.choice('500', 'ext2')).go.click();
    assert.match(await a.send('Extend him'), /Completed/); assert.equal(a.L.count(PATH), 1); assert.equal(a.mine('500').contractStatus, 'Vet-Ext2-BL'); assert.match(a.mine('500').contractInfo, /Y2-15K, Y3-35K/); await a.close();
  },
  'tag: refused, no answer, then done once at the price worked out here': async (a) => {
    // MFL's season has rolled over for this one: his contract is over. The page can't list such players yet, so the same review is started directly.
    const PATH = '/commish-contract-update', review = () => a.page.evaluate(() => { import('/js/components/kit/act.js').then((m) => m.startAction({ id: 'tag', args: { playerId: '504', season: 2026 }, opener: document.body })); });   // not waited for: under load Chrome can drop the step it was asked to wait for ("Promise was collected"), which reads as a page reload. An error in it still fails the test, as a page error
    for (const how of ['refuse', 'lost']) { a.L.mode[PATH] = how; await review(); await a.says('This is a live transaction and will be submitted to MFL.'); await a.says('Uses your defense tag for 2026.'); assert.doesNotMatch(await a.send('Tag him'), /^Completed/m, how); assert.equal(a.mine('504').contractYear, '0'); await a.close(); }
    await review(); await a.says('Pending: “Tag Sample Extra 504” was sent and MFL hasn’t confirmed it, so it may have gone through.'); await a.box.getByRole('button').last().click(); await a.box.waitFor({ state: 'detached' }); await forget(a);
    delete a.L.mode[PATH]; const n = a.L.count(PATH); await review(); const r = await a.send('Tag him'); assert.match(r, /Completed/); assert.match(r, /Cap room: not available before, \$[\d,]+ now/, 'a contract that ended has no salary to count'); assert.equal(a.L.count(PATH), n + 1); assert.deepEqual([a.mine('504').contractStatus, a.mine('504').salary, a.mine('504').contractYear], ['Tag', '6000', '1']); await a.close();
  },
  'January 9: nothing the commissioner hasn’t turned on can be executed, and each choice says so, while planning stays open': async (a) => {
    const main = a.page.locator('.fo-body'), SAID = /The 2027 offseason is open/;
    for (const [id, key] of [['503', 'rs'], ['502', 'tag'], ['505', 'ext1']]) { const { row, card, go, plan } = await a.choice(id, key); if (key === 'rs') await row.locator('[data-fk="dc-503-rs-y0"]').fill('10000'); assert.ok(await go.isDisabled(), key); assert.match(await card.innerText(), SAID, key); assert.equal(await plan.isEnabled(), true, `${key}: a private choice needs nothing turned on`); }
    assert.equal(await main.locator('.dc-set.at-open').filter({ hasText: /Tag|Restructure/ }).count(), 0); assert.equal(a.L.posts.length, 0);
  },
  'January 9: a restructure, a tag and an extension can be reviewed once each is turned on, and nothing goes out': async (a) => {
    const p = a.page, cannot = 'This site can’t send 2027 moves yet. MFL shows them after it opens its 2027 season.';
    const check = async (label) => { await a.says(cannot); assert.doesNotMatch(await a.box.innerText(), /will be (held|saved|kept)|in line|when MFL opens we/i); assert.doesNotMatch(await a.send(label), /^Completed/m); await a.close(); };
    const rs = await a.choice('503', 'rs'); await rs.row.locator('[data-fk="dc-503-rs-y0"]').fill('10000'); await rs.go.click(); await a.says('2027: $10,000, was $20,000'); await check('Restructure him');
    await a.pick('502', 'tag'); await a.says(/^2027: (at least )?\$[\d,]+$/); await check('Tag him');
    await a.pick('505', 'ext1'); await check('Extend him');
    assert.equal(a.L.posts.length, 0, 'nothing was sent');
  },
  'the plan: several moves, still there after a reload, undone, taken out, and never sent': async (a) => {
    const p = a.page, head = p.locator('.sc-main'), room = async () => (await head.innerText()).replace(/\s+/g, ' '), moves = p.locator('.fo-mine .pl-list > li'), list = async () => { await a.to('front-office/decisions-and-cap-plan/moves'); await p.locator('.fo-mine').waitFor(); }; await a.to('front-office/decisions-and-cap-plan'); await head.waitFor();
    const add = async (id, key) => { const c = await a.choice(id, key); await c.plan.click(); await c.row.locator(`[data-fk="dc-${id}-${key}-plan"][aria-pressed="true"]`).waitFor(); await a.shut(); };
    const start = await room(); await add('503', 'cut'); await add('502', 'tag'); await add('505', 'ext1'); assert.notEqual(await room(), start); assert.equal(await p.locator('.pb-p.is-planned').count(), 1, 'only the plan keeps the tagged one, so he is boxed'); assert.match(await p.locator('.pb-p[data-row="505"]').innerText(), /Planned: extend one year/, 'under contract already, with what is planned'); assert.match(await p.locator('.pb-p[data-row="503"]').innerText(), /Planned\s+cut now/); await list(); assert.equal(await moves.count(), 3);
    const kept = await room(); await p.reload(); await moves.first().waitFor(); assert.equal(await moves.count(), 3); assert.equal(await room(), kept);
    await p.getByRole('button', { name: /^Remove from “.*”: Sample Extra 502/ }).click(); assert.equal(await moves.count(), 2); await p.getByRole('button', { name: 'Undo', exact: true }).click(); assert.equal(await moves.count(), 3); assert.equal(await room(), kept);
    for (let i = 3; i; i--) await p.getByRole('button', { name: /^Remove from “/ }).first().click(); assert.equal(await moves.count(), 0); assert.equal(await room(), start); assert.equal(a.L.posts.length, 0);
  },
  'the plan: what a change replaced or left out is said on the page, and a damaged plan opens and says what is missing': async (a) => {
    const p = a.page, main = p.locator('#ups-main'), KEY = `ups2.f0.plans.${ME}.2027`, said = p.locator('.fo-say'), text = (l) => l.innerText().then((t) => t.replace(/\s+/g, ' ')), shots = process.env.UPS_SHOTS;
    const seen = async (name, sel) => { for (const width of [1280, 375, 320]) { await p.setViewportSize({ width, height: 900 }); await p.locator(sel).first().waitFor(); await p.waitForFunction((q) => { const n = document.querySelector(q); n?.scrollIntoView({ block: 'center' }); return !!n; }, sel); // the plan panel is drawn again just after the window changes size
      await p.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth, null, { timeout: 3000 }).catch(async () => assert.fail(`${name} at ${width}: ${await p.evaluate(() => [document.documentElement.scrollWidth, ...[...document.querySelectorAll('#ups-main *')].filter((n) => n.getBoundingClientRect().right > innerWidth + 1 && !n.closest('table')).slice(0, 4).map((n) => `${n.tagName}.${n.className}`)].join(' '))}`));
       assert.doesNotMatch(await main.innerText(), /undefined|NaN|\[object/); if (shots) await p.screenshot({ path: `${shots}/${name}_${width}.png` }); } await p.setViewportSize({ width: 1440, height: 1000 }); };
    const stored = (fn, arg) => p.evaluate(`(() => { const k = ${JSON.stringify(KEY)}, b = JSON.parse(localStorage.getItem(k)); (${fn})(b, ${JSON.stringify(arg ?? null)}); localStorage.setItem(k, JSON.stringify(b)); })()`), again = async (route) => { await p.reload(); await p.waitForFunction(() => /updated \d/.test(document.querySelector('#ups-ribbon')?.textContent)); await a.to(route); };
    // Add to Plan: new, then a second one in its place
    const list = () => a.to('front-office/decisions-and-cap-plan/moves'), mine = main.locator('.fo-mine .pl-list > li').filter({ hasText: 'Sample Extra 502' }), one = await a.choice('502', 'ext1'); await one.plan.click(); await one.row.locator('.dc-said').getByText(/^In “My plan”\. 2027 cap room: /).waitFor(); await a.shut(); await list(); await mine.filter({ hasText: /one year|1 year/ }).waitFor();
    const two = await a.choice('502', 'ext2'); await two.plan.click(); await a.shut(); await list(); await mine.filter({ hasText: /two years|2 years/ }).waitFor(); assert.equal(await mine.count(), 1, 'in place of the first, not beside it'); await seen('1_add_to_plan', '.fo-mine');
    // a restructure that needs the extension; without it the page says which move stopped counting
    const rs = await a.choice('502', 'rs'); await rs.row.locator('[data-fk="dc-502-rs-y0"]').fill('8000'); await rs.plan.click(); await a.shut(); await list(); await mine.nth(1).waitFor(); const off = () => main.locator('.fo-mine .pl-state.is-out li').allInnerTexts(), moves = main.locator('.fo-mine .pl-list > li'); assert.equal((await off()).join(), '');
    await main.locator('.fo-mine').getByRole('button', { name: /^Remove from “.*”: Sample Extra 502.*Extend/i }).first().click(); await said.getByText(/no longer counts/).waitFor(); assert.match(await text(said), /^Taken out\. .*Restructure.* no longer counts\. /); assert.equal((await off()).length, 1); await seen('2_no_longer_counts', '.fo-say');
    await main.getByRole('button', { name: 'Undo', exact: true }).first().click(); await p.waitForFunction(() => !document.querySelector('.pl-state.is-out')); assert.equal((await off()).join(), '');
    // a trade kept from before plans left trades out: it isn't counted, and the page says so
    const before = await text(main.locator('.sc-main')); await stored((b, other) => { b.list[0].moves.push({ k: 'trade', tid: 't', fid: other, out: ['505'], in: [], po: [], pi: [`2027-2-${other}`], cs: 0, cg: 0 }); }, OTHER); await again('front-office/decisions-and-cap-plan/moves'); await main.getByText('Trades you put together here').waitFor(); assert.match(await text(main.locator('.fo-oldtrades')), /Not counted: nobody has accepted them\. .* You send Sample Extra 505\. You get /); assert.equal(await text(main.locator('.sc-main')), before);
    // a plan saved, checked, then damaged in the browser
    await options(p); await main.getByRole('button', { name: /^Save a version/ }).click(); await main.getByRole('button', { name: 'Save it' }).click(); await stored((b) => { delete b.saved[0].snap.lim.loaded; b.saved[0].snap.room = 1000; }); await again('front-office/decisions-and-cap-plan/saved');
    // on the list and when open it says its date and that it isn't a current plan; its moves go back only from the comparison with today
    const row = await text(main.locator('.fo-saved li').first()); assert.match(row, /Saved .* ET.*Not a current plan\./); await seen('8_saved_whole', '.fo-saved'); await main.locator('.fo-saved .fo-nm').click(); await main.getByText('Against today', { exact: true }).waitFor(); assert.match(await text(main), /Not a current plan: every number below is from the day it was saved/); assert.match(await text(main), /2026 room was \$1,000\. Now \$/); assert.match(await text(main), /The same moves leave/); await seen('9_open_scenario', '.fo-check');
    const plans = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)).list.length, KEY), live = main.getByRole('button', { name: 'Start a plan from it' }), had = await plans(); assert.equal(await live.count(), 1); await live.click(); await said.getByText(/^A new plan with the same moves, at today’s prices\. \d+ things? changed since it was saved\./).waitFor(); assert.equal(await plans(), had + 1); await seen('10_live_from_saved', '.fo-say');
    await main.getByRole('button', { name: 'Undo', exact: true }).click(); assert.equal(await plans(), had); await again('front-office/decisions-and-cap-plan/saved');
    await main.getByRole('button', { name: /^Check against today/ }).click(); await main.getByText('The loaded contract limit on that day wasn’t kept, so it can’t be compared.', { exact: true }).waitFor(); assert.match(await text(main.locator('.fo-checked')), /2026 room was \$1,000\. Now \$/); await seen('3_checked', '.fo-checked');
    await stored((b) => { const s = b.saved[0]; delete s.snap.team; delete s.snap.lim; delete s.at; b.checks = []; }); await again('front-office/decisions-and-cap-plan/saved'); await main.getByText('Part of it is missing').waitFor(); await seen('4_saved_list', '.fo-saved');
    await main.getByRole('button', { name: /^See what’s missing/ }).click(); await main.getByText('This version can’t be compared with today').waitFor(); assert.match(await text(main.locator('.fo-check.is-bad')), /the roster it was made for the limits then/); assert.equal(await main.getByRole('button', { name: 'Start a plan from it' }).count(), 0); assert.match(await text(main), /its moves can’t go into a plan/); await seen('5_damaged', '.fo-check.is-bad');
    await a.to('front-office/decisions-and-cap-plan/compare'); await main.getByText(/can’t be compared, because part of what was saved is missing or it is from another season/).waitFor(); await seen('6_compare', '#ups-main p.fo-warn');
    // what the browser kept, partly unreadable
    await stored((b) => { b.list[0].moves.push({ k: 'ext', id: '1', years: 9 }); b.list[0].buys.push({ id: 'b', pos: 'WR', amt: 5000, years: 4 }); }); await again('front-office/decisions-and-cap-plan'); const lost = main.locator('.fo-lost'); await lost.waitFor(); assert.match(await text(lost), /“My plan”: 1 move couldn’t be kept and was left out\..*\$5,000 had no length that can be used, so it now counts as one year/); await seen('7_not_kept', '.fo-lost');
    await lost.getByRole('button', { name: 'Got it' }).click(); await lost.waitFor({ state: 'detached' }); await again('front-office/decisions-and-cap-plan/moves'); await moves.first().waitFor(); assert.equal(await lost.count(), 0);
    assert.equal(a.L.posts.length, 0);
  },
  'the plan: the taxi defender, picks not placed, and a double press': async (a) => {
    const p = a.page, main = p.locator('#ups-main'), KEY = `ups2.f0.plans.${ME}.2027`, said = p.locator('.fo-say'), text = (l) => l.innerText().then((t) => t.replace(/\s+/g, ' ')), shots = process.env.UPS_SHOTS;
    const seen = async (name, sel) => { for (const width of [1280, 375, 320]) { await p.setViewportSize({ width, height: 900 }); await p.waitForFunction((q) => { const n = document.querySelector(q); n?.scrollIntoView({ block: 'center' }); return !!n && document.documentElement.scrollWidth <= innerWidth; }, sel); assert.doesNotMatch(await main.innerText(), /undefined|NaN|\[object/); if (shots) await p.screenshot({ path: `${shots}/${name}_${width}.png` }); } await p.setViewportSize({ width: 1440, height: 1000 }); };
    // the plan's own list of limits, and picks nobody has placed
    await a.to('front-office/decisions-and-cap-plan'); const limits = main.locator('.fo-lims'); await main.locator('summary').filter({ hasText: 'Every limit' }).click(); await limits.waitFor(); assert.match(await text(limits), /at least 1 Defenders on taxi, 2026/i); assert.match(await text(limits), /Defenders on taxi, 2027/i); assert.match(await text(limits), /Players for 2027[^0-9]*(was \d+ )?\d+ picks? not placed/i); await a.to('front-office/decisions-and-cap-plan/moves'); await main.locator('[data-fk="dc-picks"]').click(); assert.match(await text(main.locator('.fo-picks')), /\d+ picks? not placed, so not in the roster or taxi count/i); await seen('11_picks', '.fo-picks'); await a.to('front-office/decisions-and-cap-plan'); await seen('11_limits', '.fo-lims');
    // two presses in one go, with the page drawn again in between, make one plan; and a plan saved under other rules says so
    await options(p); await main.getByRole('button', { name: /^Save a version/ }).click(); await main.getByRole('button', { name: 'Save it' }).click(); await p.evaluate((k) => { const b = JSON.parse(localStorage.getItem(k)); b.saved[0].snap.rules = 'UPS rules read Dec 1, 2026'; localStorage.setItem(k, JSON.stringify(b)); }, KEY); await p.reload(); await p.waitForFunction(() => /updated \d/.test(document.querySelector('#ups-ribbon')?.textContent));
    await a.to('front-office/decisions-and-cap-plan/saved'); await main.locator('.fo-saved .fo-nm').click(); await main.getByText(/^It was saved under “UPS rules read Dec 1, 2026”\. Plans now use “/).first().waitFor(); await seen('14_other_rules', '.fo-check');
    const plans = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)).list.length, KEY), had = await plans(); await p.evaluate(() => { const b = () => [...document.querySelectorAll('#ups-main button')].find((n) => n.textContent === 'Start a plan from it'), first = b(); first.click(); b()?.click(); first.click(); }); await said.getByText(/^A new plan with the same moves/).waitFor(); assert.equal(await plans(), had + 1); assert.equal(a.L.posts.length, 0);
  },
  'the league’s own answers: its prices, limits, charges and dates on the pages, and a note only as text': async (a) => {
    const p = a.page, words = (l) => l.innerText().then((t) => t.replace(/\s+/g, ' ')), cut = await a.choice('502', 'cut'); await cut.card.getByText('$1,500', { exact: true }).waitFor(); assert.match(await words((await a.choice('502', 'mym2')).card), /MYMs, 2026 1 → to 2 of 4/);
    await (await a.choice('502', 'cut')).go.click(); await a.says('Cap charge: $1,500, 2027 season.'); await a.says('This site had worked out $2,083. The league’s price is the one used.'); await a.box.getByRole('button', { name: 'Cancel' }).click();
    await (await a.choice('500', 'ext1')).card.getByText('$15,000').first().waitFor();
    await a.to('front-office/adjustments-and-penalties'); await p.locator('#fo-adj-season').selectOption('2027'); for (const x of [/^P201$/, /First missed nomination/, 'Not priced yet, so not in this total: P204.']) await p.locator('#ups-main').getByText(x).first().waitFor();
    await a.to('league/calendar/my-calendar'); for (const x of ['2026 contract deadlines', 'First used in 2027, by the 2025 class.']) await p.locator('#ups-main').getByText(x, typeof x === 'string' ? { exact: true } : {}).first().waitFor();
    await a.to('market/trade-war-room/offers'); await p.locator('.market-offer-note').waitFor(); assert.equal(await p.locator('.market-offer-note').innerText(), 'Note: Deal? <b>now</b>'); assert.equal(await p.locator('.market-offer-note b').count(), 0);
    assert.equal(a.L.posts.length, 0);
  },
  'charges on record but not counted: named with their amount and reason, and the total is only so far': async (a) => {
    const p = a.page, main = p.locator('#ups-main');
    {
      await a.to('front-office/adjustments-and-penalties'); await p.locator('#fo-adj-season').selectOption('2027'); const row = main.getByRole('row').filter({ hasText: 'P205' }); await row.waitFor(); assert.match(await row.innerText(), /Waiting for a decision[\s\S]*2,000/);
      await main.getByText('Not priced yet, so not in this total: P204.').first().waitFor(); assert.match(await main.getByRole('row').filter({ hasText: 'Total on the 2027 cap' }).innerText(), /7,000 so far/);
    }
    await a.to('league/calendar/my-calendar'); await main.getByRole('row').filter({ hasText: 'Extending a rookie in his last year' }).getByText('Thu May 27, 2027').waitFor(); assert.equal(a.L.posts.length, 0);
  },
  'before the league server has the answers: every page as it was, each address asked once, and no review pretends': async (a) => {
    const p = a.page, main = p.locator('#ups-main'), read = () => main.innerText();
    for (let i = 0; i < 2; i++) {
      const mym = await a.choice('502', 'mym2'); assert.match((await mym.card.innerText()).replace(/\s+/g, ' '), /MYMs, 2026 not known → to at least 1 of 4/); await sameRoom(p);
      await (await a.choice('502', 'cut')).go.click(); await a.says(/can’t be done here yet: the cut price can’t be read safely|This site’s own|Worked out here/); await a.box.getByRole('button').last().click(); await a.box.waitFor({ state: 'detached' });
      await a.to('league/calendar/my-calendar'); await p.locator('#ups-main table').first().waitFor(); assert.doesNotMatch(await read(), /Already charged|2026 contract deadlines/); await a.to('front-office/adjustments-and-penalties'); await p.locator('#fo-adj-season').selectOption('2027'); await main.getByText(/Traded salary and fines for 2027 aren’t available here yet/).waitFor();
      await a.to('market/free-agents'); await main.getByText('Whether first-come adds are open can’t be checked here yet. If they are, add the player on MFL.').waitFor(); await everyFreeAgent(p); await p.getByRole('button', { name: 'Bid on Sample Free Agent 1' }).waitFor();
      await a.to('market/trade-war-room/offers'); await main.getByText('Your offers can’t be listed here yet').waitFor(); await a.choice('500', 'ext1'); assert.doesNotMatch(await read(), /league’s price\./);
    }
    const asked = a.L.asked.map((x) => x.split('?')[0]).filter((x) => x.startsWith('/api/read/')); assert.ok(asked.length >= 6); assert.equal(new Set(asked).size, asked.length, asked.join()); assert.equal(a.L.posts.length, 0);
  },
  'an answer that fails: this site’s own figure stays, and a review says it didn’t load': async (a) => {
    const p = a.page, cut = await a.choice('502', 'cut'); await cut.card.getByText('$2,083', { exact: true }).waitFor(); await p.waitForTimeout(300); assert.doesNotMatch(await cut.card.innerText(), /league’s price|2027\s[^\n]*\s\$0\s/);
    await cut.go.click(); await a.says('The cut price didn’t load. Try again.'); await a.box.getByRole('button').last().click(); await a.box.waitFor({ state: 'detached' });
    a.L.down.clear(); await cut.go.click(); await a.says('Cap charge: $1,500, 2027 season.'); assert.equal(a.L.posts.length, 0);
  },
  'every other send: refused, then no answer, and nothing is called done': async (a) => {
    const p = a.page, review = {
      '/api/contracts/extension': async () => { await a.pick('500', 'ext1'); return 'Extend him'; }, '/api/contracts/mym': async () => { await a.pick('502', 'mym2'); return 'Make the contract'; },
      '/api/waivers/bbid-plan': async () => { await a.to('home'); await a.to('market/free-agents'); await everyFreeAgent(p); await p.getByRole('button', { name: 'Bid on Sample Free Agent 1' }).click(); await p.locator('#bid-amount').fill('4000'); await a.box.getByRole('button', { name: 'Review bid' }).click(); return 'Submit bids'; },
      '/api/trades/proposals': async () => { await a.to('home'); await a.to('market/trade-war-room'); await p.locator('#trade-partner').selectOption(OTHER); if (!(await p.locator('.market-trade-table').count())) { await addFrom(p, 'mine', '504'); await addFrom(p, 'theirs'); } else await addFrom(p, 'theirs'); await p.getByRole('button', { name: 'Review offer' }).click(); return 'Send offer'; },
    };
    const books = JSON.stringify([a.L.teams, a.L.bids, a.L.offers]);
    for (const [path, go] of Object.entries(review)) for (const how of ['refuse', 'lost']) {
      a.L.mode[path] = how; const label = await go(), n = a.L.count(path), r = await a.send(label); assert.doesNotMatch(r, /^Completed/m, `${path} ${how}`); assert.match(r, how === 'refuse' ? /Not done|refused|Nothing|says no/i : /Not confirmed|Check|couldn’t|didn’t answer/i, `${path} ${how}`); assert.equal(a.L.count(path), n + 1, `${path} ${how}: sent once`); await a.close();
    }
    assert.equal(JSON.stringify([a.L.teams, a.L.bids, a.L.offers]), books, 'the league is unchanged');
  },
};
const offered = (L) => { L.offers.incoming.push({ trade_id: '3', from_franchise_id: OTHER, to_franchise_id: ME, will_give_up: L.teams[OTHER][0].id, will_receive: '502' }); };
const OPEN = { '/js/live/phone.js': [['contractWrites: false', 'contractWrites: true']] };   // in this copy only: contract sends unlocked
/** In this copy only: the date alone decides that the deadline has passed. The made-up league has finished weeks, which prove it by themselves. */
const BEFORE_DEADLINE = { '/js/data/league_season.js': [['confirmed===results&&snapshot.throughWeek>=1||', '']] };
const TWO = { salary: '20000', contractYear: '2', contractInfo: 'CL 2| TCV 40K| AAV 20K| Y1-20K, Y2-20K' }, THREE = { salary: '20000', contractYear: '3', contractInfo: 'CL 3| TCV 60K| AAV 20K| Y1-20K, Y2-20K, Y3-20K' };
const january = (L) => { L.now = Date.parse('2027-01-09T15:00:00Z'); L.sign('503', THREE); L.sign('505', { contractYear: '2', contractInfo: 'CL 2| TCV 10K| AAV 5K| Y1-5K, Y2-5K' }); };
/** Five loaded contracts and an even one on one team, a loaded one on a third. L.chain names them. */
const chained = (L) => { const of = (fid, n) => L.teams[fid].filter((q) => q.status === 'ROSTER').slice(0, n), theirs = of(OTHER, 6), [other] = of(THIRD, 1), LOADED = { salary: '8000', contractYear: '2', contractStatus: 'Vet-FAA-BL', contractInfo: 'CL 2| TCV 20K| AAV 10K| Y1-8K, Y2-12K' };
  L.sign('503', TWO); for (const q of [...theirs.slice(0, 5), other]) Object.assign(q, LOADED); Object.assign(theirs[5], { contractStatus: 'Vet-FAA', ...TWO }); L.chain = [...theirs, other].map((q) => q.id); };
const setup = { 'tag limits: a player the league holds, or can’t judge, is offered nothing on any page, and the page says so once when it can’t ask': (L) => { const row = L.snapshot.transactions.rows[0]; for (const id of ['504', '505']) { L.snapshot.transactions.players.push({ playerId: id, name: `Sample Extra ${id}`, position: 'WR' }); L.snapshot.transactions.rows.unshift({ ...row, added: [`p${id}`] }); L.log.unshift({ ...L.log[0], transaction: `${id},|` }); } /* all three were picked up the same day */ L.locks = { 502: HELD, 504: { state: 'unclear', season: '2026', franchise_id: ME, reason: 'x' } }; },
  'tag limits: a league that can’t say is said once, and nothing is sent until it can': (L) => { L.down.add('/api/tag-locks'); },
  'over the cap next season: the choice shows what is left by season as the amount is typed, and it can still be reviewed': (L) => { L.twoYears = true; L.sign('503', { salary: '20000', contractYear: '2', contractInfo: 'CL 2| TCV 290K| AAV 145K| Y1-20K, Y2-270K' }); },
  'the plan: the taxi defender, picks not placed, and a double press': chained, 'charges on record but not counted: named with their amount and reason, and the total is only so far': (L) => { L.used.charges = 'next_season_held'; },
  'restructure: refused, no answer, then done once, and the cap moves': (L) => { L.deadline('2026-12-30'); L.sign('503', TWO); L.patch = { ...OPEN, ...BEFORE_DEADLINE }; }, 'loaded extension: refused, no answer, then done once with both years': (L) => { L.twoYears = true; L.mine2 = (id) => Object.assign(L.teams[ME].find((p) => p.id === id), { contractYear: '3', contractStatus: 'Vet-Ext2-BL', contractInfo: 'CL 3|TCV 55K|AAV 5K, 25K|Y1-5K, Y2-15K, Y3-35K|GTD: 41.3K' }); }, 'loaded extension: done once with both years': (L) => { L.twoYears = true; },
  'what was typed for a restructure or an extension is still there after Refresh and after another page, for that player only': (L) => { L.sign('503', THREE); L.twoYears = true; },
  'tag: refused, no answer, then done once at the price worked out here': (L) => { L.deadline('2026-12-30'); L.asKicker('504'); L.sign('504', { contractYear: '0' }); L.patch = { ...OPEN, ...BEFORE_DEADLINE, '/js/data/tag_baseline_2026.js': [['season:2026,', 'season:2025,'], ["'10266:DT", "'504:PK:5000:v 10266:DT"]] }; },
  'January 9: a restructure, a tag and an extension can be reviewed once each is turned on, and nothing goes out': (L) => { january(L); L.patch = { '/js/data/cap_season.js': [['2027:Object.freeze([])', "2027:Object.freeze(['restructure','tag','extension'])"]] }; }, 'January 9: nothing the commissioner hasn’t turned on can be executed, and each choice says so, while planning stays open': january, 'the plan: several moves, still there after a reload, undone, taken out, and never sent': january, 'the plan: what a change replaced or left out is said on the page, and a damaged plan opens and says what is missing': january,
  'the league’s own answers: its prices, limits, charges and dates on the pages, and a note only as text': (L) => { L.deadline('2026-12-30'); L.sign('503', TWO); offered(L); L.offers.incoming[0].comment = 'Deal? <b>now</b> [UPS_TWB_META:abc_-9]'; },
  'before the league server has the answers: every page as it was, each address asked once, and no review pretends': (L) => { L.released = false; }, 'an answer that fails: this site’s own figure stays, and a review says it didn’t load': (L) => { L.down.add('/api/read/cut-prices'); },
  'first-come add with a drop': (L) => { L.window = 'fcfs'; }, 'trade: an offer to me, accepted': offered, 'trade: an offer to me, rejected': offered, 'trade: an offer to me, countered': offered,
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

test('Off-season views on January 9: accessible in every theme, no sideways scroll on a phone, and nothing unknown shown as a number', { skip: !tools || !!only, timeout: 110000 }, async () => {
  const L = simLeague(); january(L); const server = simSite(L); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`, found = []; const b = await tools.pw.chromium.launch();
  try {
    await Promise.all([...THEMES.map((t) => [t, 1280]), ['light', 375], ['dark', 320]].map(async ([theme, width]) => {
      const page = await (await b.newContext({ viewport: { width, height: 900 } })).newPage(), say = (x) => found.push(`${theme} ${width} ${x}`); page.setDefaultTimeout(8000); await page.clock.setSystemTime(L.now); page.on('pageerror', (e) => say(e.message));
      await page.addInitScript((t) => localStorage.setItem('ups2.f0.prefs', JSON.stringify({ theme: t, pos: 'vibrant', density: 'comfortable', motion: 'system' })), theme);
      await signInAs(page, base, SIGN_IN); await page.waitForFunction(() => /updated \d/.test(document.querySelector('#ups-ribbon')?.textContent));
      const base_ = 'decisions-and-cap-plan', openRow = async (id, key) => { await page.locator(`[data-fk="pb-${id}"],.dc-cuts [data-player="${id}"]`).first().click(); await page.locator('.dc-window').waitFor(); if (key) await page.locator(`[data-fk="dc-${id}-${key}-more"]`).click(); };
      for (const [route, ready, act] of [[`${base_}/restructure`, '.dc-board', async () => { await openRow('503', 'rs'); await page.locator('[data-fk="dc-503-rs-y0"]').fill('10000'); }], [`${base_}/tags`, '.dc-board', async () => { await openRow('502', 'tag'); }],
        [`${base_}/extend`, '.dc-board', async () => { await openRow('505', 'ext2'); await page.locator('[data-fk="dc-505-split"]').click(); }], [base_, '.dc-board', async () => { await openRow('503'); await page.locator('[data-fk="dc-503-cutend-plan"]').or(page.locator('[data-fk="dc-503-cut-plan"]')).first().click(); await page.locator('.dc-window [aria-pressed="true"]').first().waitFor(); }], ...['moves', 'compare', 'saved', 'auction-contracts', 'by-deadline', 'roster', 'cut'].map((x) => [`${base_}/${x}`, '.fo-body', async () => {}]), ['roster', '.fo-body table', async () => {}], ['activity-and-history', '.fo-real', async () => {}], ['adjustments-and-penalties', '.fo-real', async () => {}]]) {
        if (await page.locator('.dc-window').count()) { await page.keyboard.press('Escape'); await page.locator('.dc-window').waitFor({ state: 'detached' }); } await page.evaluate((r) => { location.hash = `#/front-office/${r}`; }, route); await page.locator(ready).first().waitFor(); await act();
        // the contracts table picks its columns in the frame it first appears in, so what is measured is what is on screen after that frame
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = () => done(); c.port2.postMessage(0); })));
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), text = await page.locator('#ups-main').innerText(); if (wide > 0) say(`${route}: ${wide}px sideways, ${await page.evaluate(() => [...document.querySelectorAll('body *')].filter((n) => n.getBoundingClientRect().right > innerWidth && !n.closest('table,.dt-wrap')).slice(0, 3).map((n) => `${n.tagName}.${n.className} ${n.getBoundingClientRect().right}`).join(', '))}`); if (/NaN|undefined|null\b|Vet-|\bTCV\b|\bAAV\b/.test(text)) say(`${route}: a code or a broken value`);
        // from the top: part-way down, a row that happens to sit under the fixed team bar reads as covered
        await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
        for (const v of await runAxe(page, tools.axeSource)) say(`${route}: ${v.id} ${v.nodes[0]}`);
      }
      await page.close();
    }));
  } finally { await b.close(); await new Promise((r) => { server.close(r); server.closeAllConnections(); }); }
  assert.deepEqual([...new Set(found)], []);
});
