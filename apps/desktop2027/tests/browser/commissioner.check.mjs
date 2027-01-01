// The commissioner's workspace in a real browser. The league here is made up (sim_league.mjs) and says who is the commissioner the way the real one does.
// What is asked for: nobody else can see or reach any part of it, by address, by looking at another team or after a sign-out; what other owners keep
// privately in this browser is never on the commissioner's page; and nothing is ever sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { loadTools, runAxe } from './harness.mjs';
import { simLeague, simSite, signInAs } from './sim_league.mjs';
import { MADE_UP_REVIEW } from '../fixtures/contract_history_made_up.mjs';
import { HISTORY_VERSION } from '../../src/data/contract_history.js';
const tools = loadTools(), SHOTS = process.env.UPS_COMMISSIONER_SHOTS, CM = 'commish/value==', OWNER = 'owner/value==', LIAR = 'liar/value==';
const SECTIONS = ['overview', 'league-administration', 'transactions-and-repairs', 'seasonal-events', 'rules-and-compliance', 'communications', 'system-health', 'audit-history', 'contract-history-review'];
const NAMES = { overview: 'Overview', 'league-administration': 'League administration', 'transactions-and-repairs': 'Transactions and repairs', 'seasonal-events': 'Seasonal events', 'rules-and-compliance': 'Rules and compliance', communications: 'Communications', 'system-health': 'System health', 'audit-history': 'Audit history', 'contract-history-review': 'Contract history review' };
const SECRET = ['Secret plan one', 'Secret note two', 'Secret reason three', 'Secret report four', 'Secret proposal five', '77123'];

async function site(steps) {
  const L = simLeague(), who = (franchise_id, is_commish) => ({ ok: true, configured: true, franchise_id, franchise_name: 'x', is_commish }), asked = [], errors = []; let browser; L.off = true; L.dates = { 2027: { season: '2027', events: [{ event: 'ups_rookie_draft', date: '2027-06-06', description: 'Rookie draft' }] } };   // the send switch as it is shipped
  // LIAR: an owner whose answer says commissioner although the team isn't the commissioner's
  L.people = { [CM]: who('0008', true), [OWNER]: who('0002', false), [LIAR]: who('0002', true) };
  const was = L.answer; L.review = () => [200, MADE_UP_REVIEW]; L.reviewed = []; L.answer = async (m, u, b) => (u.pathname === '/commissioner/contract-history' ? (L.reviewed.push(u.searchParams.get('MFL_USER_ID')), L.review()) : was(m, u, b));
  const server = simSite(L); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const open = async ({ width = 1440, height = 1000, colorScheme = 'light', at = '', signIn = '' } = {}) => {
    const page = await (await browser.newContext({ viewport: { width, height }, colorScheme })).newPage(); page.setDefaultTimeout(25000); page.on('pageerror', (e) => errors.push(e.message)); page.on('request', (r) => asked.push([r.method(), new URL(r.url()).pathname])); await page.clock.install({ time: L.now });
    const D = { page, main: page.locator('main'), dialog: page.locator('.udlg'), h1: () => page.locator('#ups-h1').innerText(),
      to: async (route) => { await page.evaluate((r) => { location.hash = '#/' + r; }, route); await page.waitForTimeout(120); },
      signIn: async (value) => { await signInAs(page, base, value); await page.evaluate(() => { location.hash = ''; }); await page.waitForFunction(() => window.__upsReady); await page.waitForTimeout(400); },
      signOut: async () => { await page.locator('.ush-acct').click(); await page.locator('.acm').getByRole('button', { name: 'Sign out' }).click(); await page.waitForTimeout(200); },
      shot: async (name) => { if (SHOTS) await page.evaluate(() => scrollTo(0, 0)); if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: true }); } };
    if (signIn) await D.signIn(signIn); else { await page.goto(base + '/' + at); await page.waitForFunction(() => window.__upsReady); await page.waitForTimeout(400); }
    return D;
  };
  /** Nothing of it anywhere in the page: not the words, not the button, not the title. */
  const closed = async (D, why) => { assert.equal(await D.h1(), 'Page not found', why); assert.match(await D.page.title(), /^Page not found/, why); const r = await D.page.evaluate(() => [document.querySelectorAll('.ush-cm,.cm-page,.cm-form').length, document.documentElement.outerHTML.match(/#\/commissioner|Commissioner sections|commissioner rehearsal/gi)]); assert.deepEqual(r, [0, null], why); };
  try { browser = await tools.pw.chromium.launch(); await steps({ L, open, closed, asked }); assert.deepEqual(errors, []); assert.deepEqual(L.posts, [], 'nothing reached the league'); assert.deepEqual(asked.filter(([m, p]) => (m !== 'GET' && `${m} ${p}` !== 'POST /live/session/end') || /\/admin|\/commish/.test(p)), [], 'but for signing out, nothing was sent and no commissioner address was asked'); } finally { await browser?.close(); await new Promise((r) => server.close(r)); }
}

test('nobody but the commissioner can see or reach it: by address, by looking at the commissioner’s team, or with an answer that doesn’t add up', { skip: !tools }, () => site(async ({ L, open, closed }) => {
  const none = await open({ at: '#/commissioner' }); await closed(none, 'not signed in');
  for (const s of SECTIONS) { await none.to('commissioner/' + s); await closed(none, s); }
  for (const [name, value] of [['an owner', OWNER], ['an owner the answer calls commissioner', LIAR]]) {
    const D = await open({ signIn: value });
    for (const s of ['', ...SECTIONS.map((x) => '/' + x)]) { await D.to('commissioner' + s); await closed(D, name + s); }
    await D.page.evaluate(async () => (await import('/js/core/app_state.js')).setFranchise('0008')); await D.page.waitForTimeout(150); assert.match(await D.page.locator('.ush-acct').innerText(), /./); await closed(D, name + ', looking at the commissioner’s team');
    await D.page.locator('.ush-acct').click(); assert.doesNotMatch(await D.page.locator('.upn').first().innerText(), /^Commissioner$/m); await D.page.keyboard.press('Escape');
    await D.page.keyboard.press('/'); const q = D.page.locator('#srch-q'); await q.fill('commissioner'); await D.page.waitForTimeout(150); assert.equal(await D.page.locator('.srch a[href*="#/commissioner"]').count(), 0, 'search doesn’t lead there'); await D.page.keyboard.press('Escape');
    // the page's own code asked directly gives nothing either
    assert.deepEqual(await D.page.evaluate(async () => { const w = await import('/js/components/commissioner/workspace.js'), a = await import('/js/components/commissioner/access.js'); return [w.CommissionerPage(), w.itemsNow(), a.windowFor(() => { throw Error('opened'); })]; }), [null, [], null]);
  }
  L.people[CM] = { ...L.people[CM], configured: false }; const odd = await open({ signIn: CM }); await odd.to('commissioner'); await closed(odd, 'an answer that isn’t set up');
  assert.deepEqual(L.reviewed, [], 'nobody else’s page even asks for the contract review');
}));

test('the commissioner: every section draws at three widths, light and dark, with no other owner’s private work in it, whoever is being looked at', { skip: !tools }, () => site(async ({ open }) => {
  for (const [width, colorScheme] of [[1440, 'light'], [1440, 'dark'], [375, 'light'], [320, 'dark']]) {
    const D = await open({ width, height: width < 500 ? 812 : 1000, colorScheme });
    // what other owners who used this browser left in it, each in its real place
    await D.page.evaluate(([plan, note, reason, report, proposal, price]) => { const put = (k, v) => localStorage.setItem('ups2.f0.' + k, JSON.stringify(v)); put('plans.0002.2027', { v: 2, list: [{ id: 'a', n: plan, moves: [] }], saved: [], checks: [], cur: 'a' }); put('auctionplan.0002', { 101: { target: Number(price), note } }); put('draftboard.0002.2027', { notes: { 101: reason }, queue: ['101'] }); put('reports.by.0002', [{ at: '2026-12-01T00:00:00Z', area: 'Home', note: report, status: 'saved' }]); put('ruleProposal.by.0002', { title: proposal, change: proposal }); }, SECRET);
    await D.signIn(CM); assert.equal(await D.page.locator('.ush-cm').count(), 1);
    for (const viewing of ['0008', '0002']) { await D.page.evaluate(async (id) => (await import('/js/core/app_state.js')).setFranchise(id), viewing);
      for (const s of SECTIONS) {
        await D.to('commissioner/' + s); assert.equal(await D.h1(), NAMES[s], s); assert.match(await D.page.locator('.cm-band').innerText(), /Commissioner workspace[\s\S]*authority verified[\s\S]*nothing here is sent or recorded yet[\s\S]*Back to my franchise/); assert.equal(await D.page.locator('.cm-rail [aria-current="page"]').getAttribute('href'), '#/commissioner/' + s); const html = await D.page.evaluate(() => document.documentElement.outerHTML); for (const x of SECRET) assert.ok(!html.includes(x), `${x} on ${s}, viewing ${viewing}`);
        if (viewing === '0002') continue; await D.shot(`${s}-${width}-${colorScheme}`);
        await D.page.evaluate(() => document.querySelectorAll('main details').forEach((d) => { d.open = true; }));
        const [over, small, low] = await D.page.evaluate((phone) => { const seen = [...document.querySelectorAll('main *')].filter((n) => n.offsetParent), words = seen.filter((n) => !n.closest('.u-ident,[aria-hidden=true]') && [...n.childNodes].some((c) => c.nodeType === 3 && c.data.trim())); return [document.documentElement.scrollWidth - innerWidth, words.filter((n) => parseFloat(getComputedStyle(n).fontSize) < 12).map((n) => n.className + ':' + n.textContent.slice(0, 20)), phone ? seen.filter((n) => n.matches('button,a.ubtn,select,input:not([type=radio]),textarea,summary') && n.getBoundingClientRect().height < 43.5).map((n) => n.outerHTML.slice(0, 90)) : []]; }, width < 500);
        assert.deepEqual([over, small, low], [0, [], []], `${s} at ${width}`); if (width !== 375) assert.deepEqual(await runAxe(D.page, tools.axeSource), [], `${s} ${colorScheme}`);
      } }
    await D.to('reports'); assert.doesNotMatch(await D.main.innerText(), /Secret/); await D.to('rules-help/proposals-and-changes'); assert.ok(!(await D.page.evaluate(() => [...document.querySelectorAll('input,textarea')].map((n) => n.value).join())).includes('Secret'));
  }
}));

test('leaving it: a sign-out, or one in another tab with a window open, takes everything away and it doesn’t come back with the next sign-in', { skip: !tools }, () => site(async ({ open, closed }) => {
  const D = await open({ signIn: CM }); await D.to('commissioner/communications'); await D.page.locator('#cm-post-subject').fill('Dues are late'); await D.page.locator('#cm-post-body').fill('Words only I should see'); await D.main.getByRole('button', { name: 'Preview the message' }).click(); assert.match(await D.dialog.innerText(), /Words only I should see/);
  // another tab signs out
  await signInAs(D.page, new URL(D.page.url()).origin, ''); await D.page.waitForTimeout(250);
  assert.equal(await D.dialog.count(), 0); await closed(D, 'signed out in another tab'); assert.ok(!(await D.page.evaluate(() => document.documentElement.outerHTML)).includes('Words only I should see'));
  await D.signIn(CM); await D.to('commissioner/communications'); assert.equal(await D.page.locator('#cm-post-subject').inputValue(), '', 'what was typed is gone');
  await D.to('commissioner/transactions-and-repairs'); await D.signOut(); await closed(D, 'signed out here'); await D.page.goBack(); await D.page.waitForTimeout(200); await closed(D, 'the Back button');
  await D.signIn(OWNER); await D.to('commissioner'); await closed(D, 'the next person on this browser');
  // the report window's list of what was just done doesn't tell the next person where the commissioner was
  await D.to('home'); await D.page.getByRole('button', { name: 'Report an issue' }).click(); assert.doesNotMatch(await D.page.locator('#rep-doing').inputValue(), /Commissioner|Preview the message/);
}));

test('the auction being watched: its address opens it at that moment, a change keeps the address, and the way back is to where the commissioner came from', { skip: !tools }, () => site(async ({ open }) => {
  const D = await open({ signIn: CM }), P = D.page, at = Date.parse('2026-07-30T00:00:00Z'), hash = () => P.evaluate(() => location.hash), back = D.main.locator('[data-fk="cm-back-auction"]');
  await D.to('commissioner/seasonal-events/free-agent-auction/' + at); assert.match(await D.main.innerText(), /Jul 29.*8:00 PM ET/); assert.match(await back.innerText(), /Back to the Free Agent Auction.*Jul 29/); assert.equal(await back.getAttribute('href'), '#/auctions/room/free-agent-auction/' + at); await D.shot('watching-1440');
  await D.main.getByRole('button', { name: 'One hour later' }).click(); assert.equal(await hash(), '#/commissioner/seasonal-events/free-agent-auction/' + (at + 3600000)); assert.equal(await back.getAttribute('href'), '#/auctions/room/free-agent-auction/' + at, 'still where they came from');
  await D.main.getByRole('link', { name: /^Nomination days at this moment/ }).click(); await P.waitForTimeout(150); assert.match(await D.main.innerText(), /as it stood .*Jul 29.*9:00 PM ET/); assert.match(await D.main.locator('.cm-group.is-potential').innerText(), /Hawks/);
  await P.locator('#cm-nom-when').selectOption({ label: 'The end' }); assert.match(await D.main.locator('.cm-group.is-unresolved').innerText(), /None/); assert.doesNotMatch(await D.main.innerText(), /missed/i);
  await D.to('commissioner/seasonal-events/expired-rookie-auction'); assert.equal(await P.locator('#cm-event').inputValue(), 'era'); assert.match(await back.innerText(), /Back to the Expired Rookie Auction/); await P.reload(); await P.waitForFunction(() => window.__upsReady); await P.waitForTimeout(500); assert.equal(await P.locator('#cm-event').inputValue(), 'era', 'a reload stays on it');
  await D.to('commissioner/seasonal-events/free-agent-auction/1111111111111'); assert.equal(await P.locator('#cm-event').inputValue(), 'faa', 'a moment outside the auction is ignored');
}));

test('every kind of change ends at a last step that sends nothing', { skip: !tools }, () => site(async ({ open }) => {
  const D = await open({ signIn: CM }), P = D.page, off = async (press) => { await D.dialog.getByRole('button', { name: press, exact: true }).click(); await D.dialog.getByText('Sending is turned off in this version. Nothing was sent.').waitFor(); await D.dialog.getByRole('button', { name: 'Close' }).click(); };
  await D.to('commissioner/league-administration'); await D.main.getByText('From the league calendar just now.').waitFor(); assert.match(await D.main.locator('table').first().innerText(), /Jun 6, 2027/, 'the connected calendar’s own day'); await P.locator('#cm-date-id').selectOption('ups_contract_deadline'); await P.locator('#cm-date-day').fill('2027-09-06'); await D.main.getByRole('button', { name: 'Review the change' }).click(); assert.match(await D.main.locator('.cm-error').first().innerText(), /Give a reason/); await P.locator('#cm-date-why').fill('Holiday'); await D.main.getByRole('button', { name: 'Review the change' }).click(); assert.match(await D.dialog.innerText(), /Sep 6, 2027[\s\S]*closes contract moves for every owner/); await off('Save the date');
  await P.locator('#cm-open-team').selectOption('0002'); await D.main.getByRole('button', { name: 'Review', exact: true }).click(); assert.match(await D.main.innerText(), /Choose a reason/); await P.locator('#cm-open-why').selectOption({ index: 1 }); await D.main.getByRole('button', { name: 'Review', exact: true }).click(); await off('Record it and open'); assert.equal(await D.h1(), 'League administration', 'the owner’s view didn’t open');

  await D.to('commissioner/transactions-and-repairs'); await P.getByText('Add or reverse a charge').click(); for (const [id, v] of [['team', '0002'], ['way', 'credit'], ['season', '2027']]) await P.locator('#cm-charge-' + id).selectOption(v); await P.locator('#cm-charge-amount').fill('3,000'); await P.locator('#cm-charge-why').fill('Made-up reason'); await D.main.getByRole('button', { name: 'Review the charge' }).click(); assert.match(await D.dialog.innerText(), /Credit: \$3,000/); await off('Post it');
  // a request written down: received, then accepted, and never called done
  await P.locator('#cm-log-team').selectOption('0002'); await P.locator('#cm-log-player').selectOption({ index: 1 }); await P.locator('#cm-log-type').selectOption('Franchise tag'); await P.locator('#cm-log-terms').fill('One year'); await P.locator('#cm-log-how').selectOption('Email'); await P.locator('#cm-log-at').fill('2026-12-20T10:00'); await D.main.getByRole('button', { name: 'Add to the list' }).click(); assert.match(await D.main.locator('.cm-req').innerText(), /Request 1: Franchise tag[\s\S]*Received/);
  await D.main.getByRole('button', { name: 'Accept: request 1' }).click(); assert.match(await D.main.locator('.cm-req').innerText(), /Accepted/); assert.doesNotMatch(await D.main.locator('.cm-req').innerText(), /Done/); await D.shot('request-list-1440');

  // the draft: a pick goes in, one that isn't confirmed can't be sent again, and a check settles it
  await D.to('commissioner/seasonal-events'); const enter = async () => { await P.locator('#cm-prospect').selectOption({ index: 1 }); await D.main.getByRole('button', { name: 'Enter the pick' }).click(); await D.dialog.getByRole('button', { name: 'Enter the pick' }).click(); };
  await enter(); await D.dialog.getByText(/Practice: /).first().waitFor(); await D.dialog.getByRole('button', { name: 'Close' }).click(); assert.match(await D.main.locator('.cm-clock').innerText(), /1\.02/);
  await P.locator('#cm-answer').selectOption('silent'); await enter(); await D.dialog.getByText('Practice: not confirmed').waitFor(); await D.dialog.getByRole('button', { name: 'Close' }).click(); assert.ok(await D.main.getByRole('button', { name: 'Enter the pick' }).isDisabled()); assert.match(await D.main.locator('.cm-clock').innerText(), /1\.02/, 'the board stays as it was last confirmed'); await D.shot('draft-not-confirmed-1440'); await D.main.getByRole('button', { name: 'Check MFL again' }).click(); await D.main.getByText('Pick 1.02: confirmed. MFL has it.').waitFor(); assert.match(await D.main.locator('.cm-clock').innerText(), /1\.03/);
  await P.locator('#cm-answer').selectOption('normal'); await D.main.getByRole('button', { name: 'Undo pick 1.02' }).click(); await D.dialog.getByRole('button', { name: 'Undo the pick' }).click(); await D.dialog.getByText(/Practice: /).first().waitFor(); await D.dialog.getByRole('button', { name: 'Close' }).click(); assert.match(await D.main.locator('.cm-clock').innerText(), /1\.02/);
  await D.main.getByRole('button', { name: 'Round 6 drawing' }).click(); await D.main.getByRole('button', { name: 'Draw a practice order' }).click(); assert.equal(await D.main.locator('.cm-order li').count(), 12); await D.main.getByRole('button', { name: 'Use this order' }).click(); await off('Save the order');
  await D.main.getByRole('button', { name: 'Auctions', exact: true }).click(); await D.main.getByText('Open now').waitFor(); assert.doesNotMatch(await D.main.innerText(), /pushed|maximum of/i); await D.shot('auctions-1440');

  await D.to('commissioner/rules-and-compliance'); await P.getByText('Record a result').click(); await P.locator('#cm-result-title').fill('Sample'); for (const [k, v] of [['yes', '7'], ['no', '2'], ['none', '2']]) await P.locator('#cm-result-' + k).fill(v); await P.locator('#cm-result-result').selectOption('Passed'); await D.main.getByRole('button', { name: 'Review the result' }).click(); assert.match(await D.main.innerText(), /add up to 12 teams/); await P.locator('#cm-result-none').fill('3'); await D.main.getByRole('button', { name: 'Review the result' }).click(); await off('Record it');
}));

test('the workspace as approved: its numbered sections, one count for each thing, what isn’t connected said so, and exceptional access that opens nothing', { skip: !tools }, () => site(async ({ open }) => {
  const D = await open({ signIn: CM }), P = D.page, count = async (s) => Number((await P.locator(`.cm-rail a[href="#/commissioner/${s}"] .cm-count`).innerText().catch(() => '0')).replace(/\D/g, '')); P.setDefaultTimeout(1500);
  await D.to('commissioner'); assert.deepEqual((await P.locator('.cm-rail nav > ol > li > a').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').replace(/ ?, ?\d+ to handle| \d+$/g, '').trim()), Object.values(NAMES).map((n, i) => `${i + 1} ${n}`));
  // each thing is counted once: the rail's counts add up to the list, and Overview has none of its own
  const listed = await D.main.locator('.cm-lines').first().locator('.state.provisional').count(); let sum = 0; for (const s of SECTIONS) sum += await count(s); assert.equal(sum, listed); assert.equal(await count('overview'), 0);
  const text = await D.main.innerText(); for (const w of ['League phase', 'None live', 'Not verified', 'Needs action', 'For information', 'Coming up', 'Awaiting a league vote', 'Shortcuts', 'Where everything lives', 'Steps with no screen today']) assert.ok(text.includes(w), w); assert.match(text, /Two separate counts, never added together/);
  P.setDefaultTimeout(25000);
  await D.to('commissioner/league-administration'); await P.locator('.cm-rail-parts').getByRole('button', { name: 'Exceptional access' }).click(); assert.equal(await P.evaluate(() => document.activeElement.id), 'cm-exception'); assert.match(await D.main.innerText(), /Permission[\s\S]*hasn’t been decided[\s\S]*A record[\s\S]*Word to the owner[\s\S]*Not built/);
  await P.getByText('Ask for exceptional access').click(); await P.locator('#cm-exception-team').selectOption('0002'); await P.locator('#cm-exception-problem').fill('One bid'); await P.locator('#cm-exception-tried').fill('Nothing else'); await D.main.getByRole('button', { name: 'Review the request' }).click(); assert.match(await D.dialog.innerText(), /None of them is built, so nothing can be opened/); await D.dialog.getByRole('button', { name: 'Ask for it', exact: true }).click(); await D.dialog.getByText('Sending is turned off in this version. Nothing was sent.').waitFor(); await D.dialog.getByRole('button', { name: 'Close' }).click();
  await D.to('commissioner/transactions-and-repairs'); assert.match(await D.main.innerText(), /That doesn’t mean there are none/); assert.match(await D.main.innerText(), /You don’t approve trades/);
  await D.to('commissioner/communications'); const weekly = await D.main.innerText(); assert.match(weekly, /#ups-wire, and no other[\s\S]*Can’t be posted/); assert.equal(await D.main.getByRole('button', { name: /ups-wire|announcement/i }).filter({ visible: true }).evaluateAll((n) => n.filter((x) => !x.closest('.cm-rail')).length), 0, 'nothing on the page posts it');
  // looking at another team: the ways in, and still no record, message or alert
  await P.evaluate(async () => (await import('/js/core/app_state.js')).setFranchise('0002')); await D.to('front-office'); const before = await P.evaluate(() => JSON.stringify(localStorage)); await P.getByText('Commissioner actions').click(); assert.match(await P.locator('.cm-tools').innerText(), /Correct a contract[\s\S]*Post a ruling or penalty[\s\S]*None of these acts as/); assert.deepEqual(await runAxe(P, tools.axeSource), []); await D.to('league/standings'); await D.to('statistics'); assert.equal(await P.evaluate(() => JSON.stringify(localStorage)), before, 'looking leaves nothing behind');
}));

test('for every owner: the vote screen, a post, a message and alert choices; nothing is sent, and a draft leaves with the person who wrote it', { skip: !tools }, () => site(async ({ open }) => {
  const D = await open({ signIn: OWNER, width: 375, height: 812 }), P = D.page, off = async (press) => { await D.dialog.getByRole('button', { name: press, exact: true }).click(); await D.dialog.getByText('Sending is turned off in this version. Nothing was sent.').waitFor(); await D.dialog.getByRole('button', { name: 'Close' }).click(); };
  await D.to('rules-help/proposals-and-changes'); await P.getByText('Try the vote screen').click(); await D.main.getByRole('button', { name: 'Review my vote' }).click(); assert.match(await D.main.innerText(), /Choose an answer/); await P.getByLabel('Yes', { exact: true }).check(); assert.ok(await P.evaluate(() => [...document.querySelectorAll('.ut-ballot .uradio')].every((n) => n.getBoundingClientRect().height >= 43.5)), 'each answer is tall enough for a finger'); await D.shot('vote-375'); await D.main.getByRole('button', { name: 'Review my vote' }).click(); assert.match(await D.dialog.innerText(), /Your vote: Yes/); await D.shot('vote-review-375'); await off('Send my vote'); assert.deepEqual(await runAxe(P, tools.axeSource), []);
  await P.locator('#prop-title').fill('A private idea'); await P.locator('#prop-change').fill('Words of mine');
  await D.to('rules-help/messages-and-polls'); assert.doesNotMatch(await D.main.innerText(), /Vote for the/); await P.locator('#board-subject').fill('Hello'); await P.locator('#board-text').fill('A post'); await D.main.getByRole('button', { name: 'Review the post' }).click(); await off('Post it'); assert.equal(await P.locator('#board-text').inputValue(), 'A post', 'the words stay');
  await P.locator('#msg-subject').fill('Trade?'); await P.locator('#msg-text').fill('A message'); assert.ok(await D.main.getByRole('button', { name: 'Review the message' }).isDisabled(), 'nobody is chosen for you'); await P.locator('#msg-to').selectOption({ index: 2 }); await D.main.getByRole('button', { name: 'Review the message' }).click(); assert.match(await D.dialog.innerText(), /Only that owner gets it/); await off('Send it'); await D.shot('messages-375'); assert.deepEqual(await runAxe(P, tools.axeSource), []); assert.equal(await P.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  await D.to('settings/notifications'); await D.main.getByRole('switch', { name: /^Player news/ }).click(); await D.signOut();
  assert.equal(await D.main.getByLabel(/^Player news/).getAttribute('aria-checked').then((v) => v ?? 'none') !== 'false', true); await D.to('rules-help/messages-and-polls'); assert.equal(await P.locator('#board-text').inputValue(), ''); await D.to('rules-help/proposals-and-changes'); assert.equal(await P.locator('#prop-title').inputValue(), '');
  await D.signIn(OWNER); await D.to('rules-help/proposals-and-changes'); assert.equal(await P.locator('#prop-title').inputValue(), 'A private idea', 'it’s there again for the person who wrote it');
}));

test('[privacy] two owners, one browser, saving off: stars, saved views and drafts are gone after a sign-out, never the next owner’s to see or clear, and back for the one who made them', { skip: !tools }, () => site(async ({ L, open }) => {
  const D = await open({ signIn: OWNER }), P = D.page, kept = () => P.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage[k]])));
  // what a browser may still hold from before owners were kept apart: under each team's bare name, naming nobody
  await P.evaluate(() => { for (const t of ['0002', '0008']) { localStorage.setItem('ups2.f0.watchlist.' + t, JSON.stringify(['old1'])); localStorage.setItem('ups2.f0.statsViews.' + t, JSON.stringify([{ name: 'Old view', section: 'Player stats', pos: 'all', team: 'all', minimum: false, period: { kind: 'regular' }, hidden: [], sort: { key: 'points', dir: 'desc' } }])); } });
  const view = async (id) => { await P.evaluate(async (t) => (await import('/js/core/app_state.js')).setFranchise(t), id); await P.waitForTimeout(100); };
  const stars = async () => { await D.to('home'); await D.to('players'); await P.locator('.research-star').first().waitFor(); return P.locator('.research-star[aria-pressed=true]').count(); };
  const views = async () => { await D.to('statistics'); await P.locator('#stats-views').click(); const t = await P.locator('.fo-menu-box:visible').innerText(); await P.locator('#stats-views').click(); return t; };
  const list = async () => { await D.to('settings/privacy-and-data'); return P.locator('#set-local').innerText(); };
  await view('0002'); assert.equal(await stars(), 0); await P.locator('.research-star').first().click(); await D.to('statistics'); await P.locator('#stats-views').click(); await P.locator('#stats-view-name').fill('Mine alone'); await P.getByRole('button', { name: 'Save this view' }).click(); await P.locator('#stats-views').click(); assert.equal(await stars(), 1); assert.match(await views(), /Mine alone/); assert.doesNotMatch(await views(), /Old view/);
  await D.to('rules-help/proposals-and-changes'); await P.locator('#prop-title').fill('Draft words'); assert.match(await list(), /Watchlist[\s\S]*don’t say who made them/);
  // signed out, on the same team
  await D.signOut(); assert.equal(await stars(), 0, 'signed out'); assert.doesNotMatch(await views(), /Mine alone|Old view/); const gone = await list(); assert.doesNotMatch(gone, /Watchlist|views|rule change/); assert.match(gone, /Sign in to see/);
  // the next owner, looking at that same team, clears everything they can
  await D.signIn(CM); for (const t of ['0002', '0008']) { await view(t); assert.equal(await stars(), 0, 'next owner, viewing ' + t); assert.doesNotMatch(await views(), /Mine alone|Old view/); }
  await stars(); await P.locator('.research-star').first().click(); assert.doesNotMatch(await list(), /views|rule change|0002/); const before = await kept();
  await P.getByRole('button', { name: 'Clear everything kept here' }).click(); assert.match(await D.dialog.innerText(), /What another owner keeps here stays/); await D.dialog.getByRole('button', { name: 'Clear everything' }).click(); await P.waitForTimeout(700); await P.waitForFunction(() => window.__upsReady);
  const after = await kept(); for (const [k, v] of Object.entries(before)) if (/\.by\.0002$|^ups2\.f0\.(watchlist|statsViews)\.000[28]$/.test(k)) assert.equal(after[k], v, k); assert.ok(!Object.keys(after).some((k) => /\.by\.0008$/.test(k))); assert.ok(Object.keys(after).filter((k) => /\.by\.0002$/.test(k)).length >= 3);
  await D.signIn(OWNER); await view('0002'); assert.equal(await stars(), 1, 'back for the one who made it'); assert.match(await views(), /Mine alone/); await D.to('rules-help/proposals-and-changes'); assert.equal(await P.locator('#prop-title').inputValue(), 'Draft words');
  // a slow answer about who this is: what is starred meanwhile shows, is written nowhere, and isn't there for whoever it turns out to be
  let answer; const wait = new Promise((r) => { answer = r; }), real = L.answer; L.answer = async (m, u, b) => { if (u.pathname === '/api/me') await wait; return real(m, u, b); }; const was = await kept(); await P.reload(); await P.waitForFunction(() => window.__upsReady); assert.equal(await stars(), 0, 'not known yet'); await P.locator('.research-star').nth(3).click(); assert.equal(await stars(), 1); const mid = await kept(); assert.deepEqual(Object.keys(mid).filter((k) => /watch/.test(k)).sort(), Object.keys(was).filter((k) => /watch/.test(k)).sort()); for (const k of Object.keys(was)) if (/watch/.test(k)) assert.equal(mid[k], was[k]);
  answer(); await P.waitForTimeout(500); assert.equal(await stars(), 1); assert.equal(JSON.parse((await kept())['ups2.f0.watchlist.0002.by.0002']).length, 1, 'only the one star they made signed in');
}));

test('the contract history review is a queue: his decisions first, every other kind in its own list, filters that work together, proposed corrections with both values, and nothing left after a sign-out', { skip: !tools }, () => site(async ({ L, open, closed }) => {
  const D = await open({ signIn: CM }), ids = () => D.main.locator('.cm-case > summary > span:first-child b').allInnerTexts(), pick = (label, value) => D.main.getByLabel(label, { exact: true }).selectOption(value), body = async () => (await D.main.innerText()).replace(/\s+/g, ' '), go = (name) => D.main.locator('.cm-kinds').getByRole('button', { name }).click();
  await D.to('commissioner/contract-history-review'); await D.main.getByRole('heading', { name: 'Your decision', exact: true }).first().waitFor(); assert.deepEqual(L.reviewed, [CM]); assert.deepEqual(await ids(), ['OI-901']);
  assert.deepEqual((await D.main.locator('.cm-kinds button').allInnerTexts()).map((s) => s.replace(/\s+/g, ' ')), ['Your decision 1', 'More research 0', 'No record found 1', 'Money and penalties 1', 'Corrections 1', 'Resolved 1', 'Tags not carried out 1', 'Our calculation errors 1']);
  assert.match(await body(), new RegExp(`History version ${HISTORY_VERSION.replaceAll('.', '\\.')}, proposed\\. 3\\.2 is the approved version`));
  await D.main.locator('#case-OI-901 summary').click(); const one = (await D.main.locator('#case-OI-901').innerText()).replace(/\s+/g, ' ');
  assert.match(one, /Your decision Which record is right about the salary in 2025\? What we found A made-up finding about both records\. Copy for my ruling/); assert.match(one, /Conflicting information.*2025.*Salary.*\$15,000.*\$10,000/); assert.match(one, /Evidence.*Agreed terms.*Aug 1, 2025.*Through 2026, \$15,000.*Forum t1 post 1/); assert.match(one, /Commissioner ruling DR-MADEUP-01 .*The filed length stands\./); assert.match(one, /Related case CRR-901 Open his UPS contract history Contract 501-202507251200-AUC/);
  assert.doesNotMatch(await body(), /\$3,150|EE-901|UC-900/, 'one kind at a time');
  // the filters, together, and typing keeps its place
  await D.main.getByLabel('Player or item', { exact: true }).fill('two'); assert.deepEqual(await ids(), []); assert.match(await body(), /Nothing matches these filters/); assert.equal(await D.page.evaluate(() => document.activeElement.id), 'cm-f-player'); await D.main.getByRole('button', { name: 'Clear filters' }).click(); assert.deepEqual(await ids(), ['OI-901']);
  await pick('Franchise', '2'); assert.deepEqual(await ids(), ['OI-901']); await pick('Franchise', '8'); assert.deepEqual(await ids(), []); await D.main.getByRole('button', { name: 'Clear filters' }).click();
  await go(/^No record found/); assert.deepEqual(await ids(), ['OI-902']); await pick('Season', '2020'); assert.deepEqual(await ids(), ['OI-902']); await go(/^More research/); assert.match(await body(), /Nothing is needed from you\..*Nothing here\./); await go(/^Resolved/); assert.deepEqual(await ids(), ['CRR-901']); assert.match(await body(), /Settled by ruling/);
  await go(/^Money and penalties/); assert.deepEqual(await ids(), ['OI-903']); assert.match(await body(), /Kept apart from the contracts on purpose\. No amount here is a confirmed debt, a confirmed violation or part of any cap figure\./);
  // a correction shows both values, its proof, what isn't proved and that nobody has approved it; a withdrawn one stays on the list
  await go(/^Corrections/); assert.deepEqual(await ids(), ['UC-9001', 'UC-9002']); assert.match(await body(), /Each line says whether it is approved\. The approved version is still 3\.2\./); await D.main.locator('#case-UC-9001 summary').click(); const c = (await D.main.locator('#case-UC-9001').innerText()).replace(/\s+/g, ' ');
  assert.match(c, /Proposed.*Before \$15,000 in 2025, blank in 2026 Now \$15,000 in 2025, \$5,000 in 2026.*about agreed terms/); assert.match(c, /What isn’t proved No MFL record gives 2026\./); assert.match(c, /OI-901 asks you: Which record/); await pick('Status', 'Withdrawn'); assert.deepEqual(await ids(), ['UC-9002']);
  await go(/^Tags not carried out/); assert.match(await body(), /Only you see these\. They count in no tag total and changed no contract\..*Sample, Four RB.*2022.*Offense tag, \$12,000 May 1, 2022.*Withdrawn.*A made-up reason: (?!team 0001).* chose someone else\. A made-up form/); await pick('Status', '').catch(() => {});
  await go(/^Our calculation errors/); assert.match(await body(), /A made-up sentence about one corrected team-week.*EE-901.*2019, Week 6.*\$7,000/);
  // gone with the sign-in, and no other owner's page has it afterwards
  await D.signOut(); await closed(D, 'signed out'); assert.doesNotMatch(await D.page.evaluate(() => document.documentElement.outerHTML), /OI-90|UC-900|MADEUP/); await D.signIn(OWNER); await D.to('commissioner/contract-history-review'); await closed(D, 'the next person'); assert.equal(L.reviewed.length, 1);
  // refusals and a short answer are said, never shown as an empty list
  for (const [answer, words] of [[[403, { ok: false }], /didn’t accept your sign-in/], [[404, { ok: false }], /doesn’t hold the review/], [[503, {}], /Couldn’t load the review\..*This doesn’t mean there are no open items/], [[200, { ...MADE_UP_REVIEW, items: undefined }], /Couldn’t load the review/], [[200, { ...MADE_UP_REVIEW, corrections: undefined }], /Couldn’t load the review/]]) { L.review = () => answer; await D.signOut().catch(() => {}); await D.signIn(CM); await D.to('commissioner/contract-history-review'); await D.main.getByText(words).first().waitFor().catch(() => {}); assert.match(await body(), words); assert.deepEqual(await ids(), []); }
}));

test('scoring accuracy: the commissioner sees it by season, position, size and reason; an owner can’t reach it', { skip: !tools }, () => site(async ({ open, closed }) => {
  const other = await open({ signIn: OWNER }); await other.to('commissioner/system-health/scoring'); await closed(other, 'an owner');
  const D = await open({ signIn: CM }); await D.to('commissioner/system-health/scoring'); await D.page.waitForFunction(() => document.activeElement?.id === 'cm-scoring');
  const text = async () => (await D.main.innerText()).replace(/\s+/g, ' '); assert.match(await text(), /Showing MFL’s number never counts as a match here\./); assert.match(await text(), /Not counting\. No live play feed is connected/);
  await D.page.locator('#cm-sc-season').focus(); await D.page.locator('#cm-sc-season').selectOption('2025'); assert.match(await text(), /had never read this season before the check/); assert.equal(await D.page.evaluate(() => document.activeElement.id), 'cm-sc-season');
  const rows = () => D.main.getByRole('table', { name: /^Player weeks that differ/ }).locator('tbody tr'), all = await D.main.getByRole('button', { name: /^Show all 160$/ }); assert.equal(await rows().count(), 12); await all.click(); assert.equal(await rows().count(), 160);
  await D.page.locator('#cm-sc-pos').selectOption('QB'); await D.page.locator('#cm-sc-why').selectOption('mfl'); const list = await rows().allInnerTexts(); assert.ok(list.length > 0 && list.length < 20); assert.ok(list.every((t) => /QB · Week/.test(t) && /official play record gives our number too/.test(t)));
  await D.main.getByRole('button', { name: /^Show all \d+$/ }).first().click(); assert.ok(await D.main.getByRole('table', { name: /^Kinds of scoring/ }).locator('tbody tr').count() > 30);
}));
