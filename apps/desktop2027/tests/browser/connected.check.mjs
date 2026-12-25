// The connected site in a real browser: the real page, the real relay code and a made-up league server on this computer. Proves the whole path: sign-in,
// live updates, a review of every kind of action, and that nothing but a permitted read ever reaches the league.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { loadTools, runAxe } from './harness.mjs';
import { season } from './sample_league.mjs';
import { createLocalPreview } from '../../scripts/preview_standings.mjs';
import { HOSTED_HEADERS, PICTURE_HOSTS } from '../../scripts/lib/dist_config.mjs';
import relay from '../../hosted-live/read_relay.js';
import { DESK } from '../lib/desktop_answers.mjs';
const tools = loadTools(), SIGN_IN = 'made+up/value==', ME = '0008', STAMP = "window.__UPS_BUILD__=Object.freeze({buildId:'t1c-test',tier:'hosted-snapshot-candidate',network:'read-only',artwork:'none',builtDate:'2026-12-23'});";

/** The made-up league as the league server would answer it. One of my players now costs $9,000 and is questionable; the saved copy says $5,000 and healthy. */
function leagueServer(s) {
  const log = [], down = new Set(), cost = (p) => (p === star ? 9 : 5), mine = s.rosters.rows.filter((p) => p.franchiseId === ME), star = mine.find((p) => p.position === 'RB');
  const contract = (p) => ({ salary: String(cost(p) * 1000), contractYear: '1', contractStatus: 'Vet-WW', contractInfo: `CL 1| TCV ${cost(p)}K| AAV ${cost(p)}K` });
  const mfl = {
    league: () => ({ league: { salaryCapAmount: '300000', rosterSize: '30', injuredReserve: '6', taxiSquad: '10', lastRegularSeasonWeek: '14', starters: { count: '18' }, franchises: { franchise: s.rows.map((r) => ({ id: r.franchiseId, name: 'Team ' + r.franchiseId, owner_name: 'Private Person', email: 'p@example.com' })) } } }),
    rosters: () => ({ rosters: { franchise: s.rows.map((r) => ({ id: r.franchiseId, player: s.rosters.rows.filter((p) => p.franchiseId === r.franchiseId).map((p) => ({ id: p.playerId, status: p.rosterStatus, ...contract(p) })) })) } }),
    players: () => ({ players: { player: s.rosters.rows.map((p) => ({ id: p.playerId, name: p.name.replace(/^(\S+) (.+)$/, '$2, $1'), position: p.position, team: p.nflTeam })) } }),
    salaryAdjustments: () => ({ salaryAdjustments: { salaryAdjustment: [{ id: '1', franchise_id: ME, amount: '2000', timestamp: '1784395866', description: `UPS drop penalty Some Name 2000 id:${mine[0].playerId}_1784395782` }] } }),
    nflByeWeeks: () => ({ nflByeWeeks: { team: [{ id: 'NEP', bye_week: '14' }] } }),
    liveScoring: (q) => ({ liveScoring: { week: q.get('W'), matchup: s.postseason.upcoming.map((g) => ({ franchise: [g.franchiseA, g.franchiseB].map((id) => ({ id, score: id === ME ? '33.5' : '0', gameSecondsRemaining: id === ME ? '9000' : '64800', playersCurrentlyPlaying: id === ME ? '2' : '0', playersYetToPlay: '9', players: { player: [] } })) })) } }),
    freeAgents: () => ({ freeAgents: { leagueUnit: { player: [{ id: '9001' }] } } }),
    weeklyResults: (q) => ({ weeklyResults: { week: q.get('W'), matchup: s.postseason.upcoming.map((g) => ({ franchise: [g.franchiseA, g.franchiseB].map((id) => ({ id, score: '0', starters: '', player: [] })) })) } }),
  };
  const route = {
    '/api/me': (q) => (q.get('MFL_USER_ID') === SIGN_IN ? { ok: true, configured: true, franchise_id: ME, franchise_name: 'Mine' } : { ok: true, configured: false }),
    '/api/current-lineup-week': () => ({ ok: true, week: 16, source: 'live_scoring', now_unix: Math.floor(Date.now() / 1000) }),
    '/api/player-status': () => ({ ok: true, season: 2026, players: Object.fromEntries(s.rosters.rows.map((p) => [p.playerId, p === star ? { mfl: { status: 'Questionable', details: 'Made-up knee' } } : { roster: { status: '' } }])), mapped_mfl_ids: [], report_feed: { ok: true }, roster_feed: { ok: true }, mfl_feed: { ok: true } }),
    '/api/lineup-matchups': (q) => ({ ok: true, week: Number(q.get('W')), season: { latestFinalWeek: 15, lastCompleteWeek: 15 }, matchups: { NEP: { opp: 'SEA', isHome: true, kickoff: Math.floor(Date.now() / 1000) + 86400, status: 'scheduled' } } }),
    '/api/league-events': () => ({ ok: true, events: [], trade_lock: { state: 'none' } }),
    '/api/waivers/pending': () => ({ ok: true, known: true, rounds: [{ round: 1, picks: [{ add_pid: '9001', bid_dollars: 3000, drop_pid: '' }] }] }),
  };
  const real = globalThis.fetch;
  globalThis.fetch = async (address, opts = {}) => {
    const u = new URL(address), type = u.searchParams.get('TYPE'), what = type || u.pathname; log.push({ method: opts.method || 'GET', what, signIn: u.searchParams.has('MFL_USER_ID') });
    if (down.has(what)) throw Error('no answer');
    const make = type ? mfl[type] : route[u.pathname]; return new Response(JSON.stringify(make ? make(u.searchParams) : { ok: false }), { status: make ? 200 : 404, headers: { 'content-type': 'application/json' } });
  };
  return { log, down, star, stop: () => { globalThis.fetch = real; } };
}
/** The private site: the built page with the hosted headers, and /live/ answered by the shipped relay. */
function site(snapshot) {
  const pages = createLocalPreview(snapshot, { reviewZip: null });
  return http.createServer(async (req, res) => {
    if (req.url.startsWith('/live/')) {
      const h = new Headers(); for (const [k, v] of Object.entries(req.headers)) h.set(k, String(v));
      const r = await relay.fetch(new Request('http://' + req.headers.host + req.url, { method: req.method, headers: h })); res.writeHead(r.status, Object.fromEntries(r.headers)); return res.end(Buffer.from(await r.arrayBuffer()));
    }
    const head = res.writeHead.bind(res); res.writeHead = (status, headers) => head(status, { ...headers, ...HOSTED_HEADERS });
    if (req.url.split('?')[0] === '/js/data/welcome.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end('export const WELCOME_ON = false;'); }
    if (req.url.split('?')[0] === '/build-info.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(STAMP); }
    return pages.emit('request', req, res);
  });
}
test('Connected site: sign in, live updates, reviewed actions, and nothing but permitted reads reaches the league', { skip: !tools }, async () => {
  const { s } = season(); s.calendar.rows.push({ season: 2026, key: 'freeAgentAuction', basis: 'recorded', start: '2026-07-25', end: '2026-08-02', time: null });   // it decides which season a cut is charged to
  s.market = { ...s.market, rows: [{ playerId: '9001', name: 'Sample Free Agent', position: 'TE', nameSource: 'MFL rosters', locked: false, scoredWeeks: 3, ppg: 5, recentWeeks: 2, recentPPG: 6 }], identified: 1 };
  s.playerScores.lineups.find((l) => l.week === 13).players.push({ playerId: '9001', points: 6, status: 'nonstarter' });   // a free agent's scores come from the lineups he was in
  const league = leagueServer(s), server = site(s); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port; let browser; const errors = [];
  try {
    browser = await tools.pw.chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } }), asked = []; page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => errors.push(e.stack.slice(0, 400))); page.on('request', (r) => asked.push([r.method(), r.url()]));
    const ribbon = page.locator('#ups-ribbon'), dialog = page.locator('.udlg'), to = (route) => page.evaluate((r) => { location.hash = '#/' + r; }, route), axe = async () => assert.deepEqual(await runAxe(page, tools.axeSource), []);
    const finish = async () => { await dialog.getByRole('button', { name: 'Close', exact: true }).last().click(); await dialog.waitFor({ state: 'detached' }); };

    // signed out: the pages are live, private things ask for a sign-in
    await page.goto(base + '/'); await page.waitForFunction(() => /updated \d/.test(document.querySelector('#ups-ribbon').textContent));
    await to('market/my-bids'); await page.locator('#market-panel').getByText('Sign in to see your bids').waitFor(); await axe();
    await page.locator('#market-panel').getByRole('button', { name: 'Sign in with MFL' }).click(); await dialog.waitFor(); await axe(); await page.keyboard.press('Escape');

    // signed in from the bookmark: the value leaves the address at once and never appears on the page
    await page.goto('about:blank'); await page.goto(base + '/#MFL_USER_ID=' + encodeURIComponent(SIGN_IN)); await page.waitForFunction(() => /updated \d/.test(document.querySelector('#ups-ribbon').textContent));
    assert.ok(!page.url().includes('MFL_USER_ID')); assert.ok(!(await page.content()).includes(SIGN_IN)); assert.ok(!asked.some(([, u]) => u.includes('MFL_USER_ID') || u.includes(encodeURIComponent(SIGN_IN)) ));

    // the live answer replaced the saved copy everywhere
    assert.match(await page.locator('#home-snapshot').innerText(), /\$204,000 room/, 'limit 300 less 94 in salaries less 2 in adjustments'); assert.match(await page.locator('#spotlight').innerText(), /33\.5/); await page.locator('#home-market').getByText('1 bid in 1 group').waitFor(); /* bids moved from My snapshot to the Market section (R02-3, board f02) */ await axe();
    await to('front-office/roster-and-contracts'); assert.match(await page.locator('.fo-head').innerText(), /\$204,000\s*2026 room/); assert.match(await page.locator('.fo-page').innerText(), /\$9K/); await axe();
    await to('front-office/adjustments-and-penalties'); assert.match(await page.locator('.fo-page').innerText(), /Cut penalty[\s\S]*\$2,000/); assert.doesNotMatch(await page.locator('.fo-page').innerText(), /Some Name/);

    // a cut: checked, reviewed, and stopped at the send
    await to('front-office/contract-actions/by-player'); await page.locator('#fo-action-player').selectOption(league.star.playerId); await page.locator('.fo-one').getByRole('button', { name: 'Cut', exact: true }).click();
    await dialog.getByText('Worked out here').waitFor(); await axe(); await dialog.getByRole('button', { name: 'Cut', exact: true }).click(); await dialog.getByText('Nothing was sent').waitFor(); await finish();

    // a bid: each mistake is named, then reviewed, then stopped
    await to('market/free-agents'); await page.getByRole('button', { name: 'Every free agent' }).click(); await page.getByRole('button', { name: 'Bid on Sample Free Agent' }).click(); await page.locator('#bid-amount').fill('1500'); await axe();
    await dialog.getByRole('button', { name: 'Review bid' }).click(); assert.match(await dialog.innerText(), /whole thousands/); await page.locator('#bid-amount').fill('4000'); await dialog.getByRole('button', { name: 'Review bid' }).click(); assert.match(await dialog.innerText(), /already in that group/);
    await page.locator('#bid-group').selectOption('2'); await dialog.getByRole('button', { name: 'Review bid' }).click(); await dialog.getByText('1. Sample Free Agent, $4,000').waitFor(); await dialog.getByRole('button', { name: 'Submit bids' }).click(); await dialog.getByText('Nothing was sent').waitFor(); await finish();
    await to('market/free-agents'); await page.getByRole('button', { name: 'Every free agent' }).click(); await page.getByRole('button', { name: 'Bid on Sample Free Agent' }).click(); await page.locator('#bid-group').selectOption('2'); await page.locator('#bid-amount').fill('250000');
    await dialog.getByRole('button', { name: 'Review bid' }).click(); assert.match(await dialog.innerText(), /The most you can bid is \$204,000/, 'a bid the cap can’t hold never reaches review'); await page.locator('#bid-drop').selectOption(league.star.playerId);
    await dialog.getByRole('button', { name: 'Review bid' }).click(); assert.match(await dialog.innerText(), /The most you can bid with this drop is \$213,000/, 'the $9,000 he frees counts'); await page.keyboard.press('Escape');
    await page.locator('[data-key="alerts"]').click(); assert.match(await page.locator('.upop, .upn').first().innerText(), /injury list|starter/i, 'the menu says what Home says'); await page.keyboard.press('Escape');
    await to('market/my-bids'); await page.getByRole('button', { name: 'Remove Sample Free Agent' }).click(); await page.getByRole('button', { name: 'Undo changes' }).click(); await page.getByRole('button', { name: 'Cancel group' }).click(); await dialog.getByText('Every bid in this group comes off MFL.').waitFor(); await page.keyboard.press('Escape'); await axe();

    // another team: nothing can be started for it
    await page.evaluate(() => { location.hash = '#/home'; });
    // the league stops answering: the last good copy stays and the page says so
    for (const w of ['rosters', 'players']) league.down.add(w);
    await ribbon.getByRole('button', { name: 'Refresh' }).click(); await page.waitForFunction(() => /couldn’t|earlier|last/i.test(document.querySelector('#ups-ribbon').textContent)); assert.match(await page.locator('#home-snapshot').innerText(), /\$204,000 room/); await axe();

    // the site's own door refuses anything else, whatever the page asks
    await assert.rejects(page.evaluate(() => fetch('/live/api/me', { method: 'POST' })), /refused/, 'the page itself has no open way to ask');
    const refused = []; for (const [method, u] of [['POST', '/live/api/me'], ['PUT', '/live/api/waivers/pending?L=74598&YEAR=2026'], ['GET', '/live/roster-workbench?L=74598&YEAR=2026'], ['GET', '/live/api/mfl-export?L=74598&YEAR=2026&TYPE=import'], ['GET', '/live/api/mfl-export?L=1&YEAR=2026&TYPE=rosters'], ['GET', '/live/admin/anything']]) refused.push((await page.request.fetch(base + u, { method })).status());
    assert.ok(refused.every((n) => n === 403 || n === 405 || n === 404), refused.join());
    assert.ok(league.log.every((x) => x.method === 'GET')); assert.ok(league.log.length > 10); assert.ok(!league.log.some((x) => /workbench|import|admin/.test(x.what)));
    const held = [...new Set(league.log.filter((x) => x.signIn).map((x) => x.what))]; assert.deepEqual(held.filter((x) => !DESK.includes(x)).sort(), ['/api/me', '/api/waivers/pending'], 'the sign-in goes with the owner’s own reads and nowhere else'); assert.ok(held.some((x) => DESK.includes(x)));
    assert.ok(league.log.filter((x) => DESK.includes(x.what)).every((x) => x.signIn));
    assert.ok(asked.filter(([m]) => m !== 'GET').every(([, u]) => u.startsWith(base + '/live/'))); assert.ok(asked.every(([, u]) => u.startsWith(base) || u === 'about:blank' || PICTURE_HOSTS.some((x) => u.startsWith(x + '/'))));
    assert.deepEqual(errors, []);
  } catch (e) { const p = browser?.contexts()[0]?.pages()[0]; if (p) console.log('# on failure:', errors, p.url(), await p.locator('#ups-ribbon').innerText().catch(() => ''), await p.evaluate(async () => { const { LEAGUE } = await import('/js/data/league_now.js'); return [LEAGUE.live, LEAGUE.notUpdated]; }).catch(String), [...new Set(league.log.map((x) => x.what))].join(), (await p.locator('.udlg').innerText({ timeout: 200 }).catch(() => '')) || (await p.locator('#ups-main').innerText()).slice(0, 1500)); throw e;
  } finally { await browser?.close(); await new Promise((r) => server.close(r)); league.stop(); }
});
