// Results and trade History with a league that answers. The league is made up and runs on this computer (sim_league.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools } from './harness.mjs';
import { connectedMarket } from './connected_market.mjs';
import { ME, OTHER } from './sim_league.mjs';

const tools = loadTools(), RUN = Date.parse('2026-12-17T14:00:00Z') / 1000;
async function each(run) { const browser = await tools.pw.chromium.launch(); try { for (const [theme, width] of [['light', 1440], ['dark', 375], ['light', 320]]) await run(browser, { theme, width }); } finally { await browser.close(); } }
/** Wins of mine in two runs, one of another team's, an add, and two trades, one with traded salary: in the saved copy and, in MFL's own words, in its log. */
const log = (L) => {
  const row = (at, kind, franchiseId, added, removed = [], amount = null, partnerId = null) => ({ at, kind, franchiseId, partnerId, added, removed, amount, byCommissioner: false }), t = L.snapshot.transactions, ids = (refs) => refs.map((x) => `${x.slice(1)},`).join('');
  const mfl = (x) => (x[0] === 'm' ? `BB_${x.slice(1)}` : x[0] === 'f' ? `FP_${x.split('-')[2]}_${x.slice(1, 5)}_${x.split('-')[1]}` : x.slice(1));
  const made = [row(RUN, 'blindBid', ME, ['p9001'], ['p504'], 4000), row(RUN, 'blindBid', ME, ['p9002'], [], 3000), row(RUN, 'blindBid', OTHER, ['p9003'], [], 9000), ...['p500', 'p501', 'p502', 'p503'].map((p) => row(RUN - 86400, 'blindBid', ME, [p], [], 1000)), row(RUN - 90000, 'freeAgent', OTHER, ['p504']),
    row(RUN - 900000, 'trade', ME, ['p502', `f2027-1-${OTHER}`], ['p501', 'm15000'], null, OTHER), row(RUN - 990000, 'trade', OTHER, ['p503'], ['p500'], null, ME)];
  t.rows = [...t.rows, ...made].sort((a, b) => b.at - a.at);
  L.log.push(...made.map((r) => ({ timestamp: String(r.at), franchise: r.franchiseId, ...(r.kind === 'trade' ? { type: 'TRADE', franchise2: r.partnerId, franchise1_gave_up: r.removed.map((x) => `${mfl(x)},`).join(''), franchise2_gave_up: r.added.map((x) => `${mfl(x)},`).join('') }
    : r.kind === 'blindBid' ? { type: 'BBID_WAIVER', transaction: `${ids(r.added)}|${r.amount}|${ids(r.removed)}` } : { type: 'FREE_AGENT', transaction: `${ids(r.added)}|${ids(r.removed)}` }) })));
};
test('My results: the latest five, the drop beside its win with no price made up, and a lost bid only from this browser', { skip: !tools }, () => each(async (browser, at) => {
  const a = await connectedMarket(browser, { ...at, before: log }), { panel, page, L, clean } = a; await a.to('market/results'); const wins = panel.getByRole('table', { name: 'Your winning bids' }); await wins.waitFor();
  assert.equal(await wins.locator('tbody tr').count(), 5); const first = await wins.locator('tbody tr').first().innerText(); assert.match(first, /Thu Dec 17, 9 AM\s+Won/); assert.match(first, /\$4,000[\s\S]*Sample Extra 504[\s\S]*Not verified[\s\S]*Confirmed/, 'the league hasn’t priced that drop, so no amount'); assert.match(await wins.locator('tbody tr').nth(1).innerText(), /None \(open spot\)/);
  assert.match(first, /Salary not verified/, 'he was never this team’s add'); assert.match(await panel.innerText(), /Thu Dec 17 run: 2 won, \$7,000 in bids\. The salary of 1 dropped player isn’t verified\. Confirmed 2026 room now: \$/); await clean(); await panel.getByRole('button', { name: 'Show all 2026' }).click(); assert.equal(await wins.locator('tbody tr').count(), 6);
  assert.match(await panel.innerText(), /so this reads\s*Not verified/); const [won, lost] = ['9001', '9003'];
  await page.evaluate(([me, w, l, run]) => localStorage.setItem(`ups2.f0.market.bids.past.${me}.by.${me}`, JSON.stringify([{ run, seen: run - 60, groups: [{ group: 1, picks: [{ add: w, amount: 4000, drop: '504' }, { add: l, amount: 2000, drop: '' }] }, { group: 2, picks: [{ add: l, amount: 1500, drop: '' }] }] }])), [ME, won, lost, RUN]);
  await a.to('market/free-agents'); await a.to('market/results'); const panelLost = panel.locator('section[aria-labelledby="mk-lost"]'); await panelLost.getByText('you already won a player in this group').waitFor(); const said = await panelLost.innerText(); assert.match(said, /\$2,000 · group 1[\s\S]*Inferred/); assert.match(said, /\$1,500 · group 2[\s\S]*Unknown/); assert.doesNotMatch(said, /\$9,000/, 'the bid that beat it is never tied to it'); await clean();
  assert.deepEqual(L.posts, []); await a.done();
}));
test('League results: the last run first, first-come adds, one team, another run and a file', { skip: !tools }, () => each(async (browser, at) => {
  const a = await connectedMarket(browser, { ...at, before: log }), { panel, page, clean } = a, rows = panel.getByRole('table', { name: 'Completed bids and adds' }).locator('tbody tr'); await a.to('market/results'); await panel.getByRole('button', { name: 'League results' }).click();
  await panel.getByRole('heading', { name: '3 players won by 2 franchises' }).waitFor(); assert.equal(await rows.count(), 3); await clean(); await panel.locator('#market-results-team').selectOption(OTHER); assert.equal(await rows.count(), 1); assert.match(await rows.first().innerText(), /\$9,000[\s\S]*Blind bid/);
  await panel.getByRole('button', { name: 'First-come', exact: true }).click(); assert.equal(await rows.count(), 1); assert.match(await rows.first().innerText(), /No bid[\s\S]*First-come/); await panel.locator('#market-results-team').selectOption(''); await panel.getByRole('button', { name: /^4 winning bids, Wed Dec 16/ }).click(); assert.equal(await rows.count(), 4); assert.equal(await panel.getByRole('button', { name: 'Blind bid', exact: true }).getAttribute('aria-pressed'), 'true');
  const [file] = await Promise.all([page.waitForEvent('download'), panel.getByRole('button', { name: 'Export' }).click()]); assert.match(file.suggestedFilename(), /^ups-results-2026-.*\.csv$/); assert.match(await panel.innerText(), /7 winning blind bids in 2 runs/); await clean(); await a.done();
}));
test('History: what each side gave, traded salary with how sure it is, and one team’s side first', { skip: !tools }, () => each(async (browser, at) => {
  const a = await connectedMarket(browser, { ...at, before: log }), { panel, clean } = a, rows = panel.getByRole('table', { name: 'Completed trades' }).locator('tbody tr'); await a.to('market/trade-war-room/history'); await panel.getByRole('heading', { name: /^2 completed trades/ }).waitFor(); assert.equal(await rows.count(), 2);
  const said = await rows.first().innerText(); assert.match(said, /Traded salary \$15,000\s*Verified amount/); assert.match(said, /2027 Round 1 pick \(originally /); assert.match(said, /Completed/); await clean();
  await panel.locator('#trade-history-kind').selectOption('m'); assert.equal(await rows.count(), 1); await panel.locator('#trade-history-kind').selectOption(''); await panel.locator('#trade-history-team').selectOption(OTHER); assert.match(await rows.first().innerText(), /Sample Extra 502[\s\S]*Sample Extra 501[\s\S]*Traded salary/, 'what that team gave comes first'); await clean(); await a.done();
}));
