// The header search: every page section it lists exists, and the words owners type find something.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sitePages } from '../src/data/site_pages.js';
import { sectionSlug, sectionFrom, viewParts } from '../src/components/kit/kit.js';
import { SECTIONS } from '../src/components/front_office/office.js';
import { GAME_DAY_SECTIONS } from '../src/components/standings/game_day_verified.js';
import { DRAFT_SECTIONS } from '../src/components/draft/league_draft.js';
import { AUCTION_SECTIONS } from '../src/components/auction/league_auctions.js';
import { searchRules } from '../src/components/rules/rulebook.js';
const pages = sitePages([]), inArea = (a) => pages.filter((p) => p.label.endsWith(` · ${a}`)).map((p) => p.name);
test('search lists exactly the sections each page has', () => {
  assert.deepEqual(inArea('Front Office'), [...SECTIONS]); assert.deepEqual(inArea('Game Day'), [...GAME_DAY_SECTIONS]); assert.deepEqual(inArea('Rookie Draft'), [...DRAFT_SECTIONS]); assert.deepEqual(inArea('Auctions'), [...AUCTION_SECTIONS]);
  assert.equal(inArea('Franchise').length, 12); assert.equal(new Set(pages.map((p) => p.href)).size, pages.length);
});
test('the words Fable tried now find a page or a rule', () => {
  const find = (q) => pages.filter((p) => q.split(' ').every((w) => `${p.label} ${p.also}`.toLowerCase().includes(w)));
  for (const q of ['standings', 'champion', 'hawks', 'trade']) assert.ok(find(q).length, q); assert.ok(searchRules('franchise tag').length || searchRules('tag').length);
});
test('an address may name a view, and a shortened section name still opens the right page', () => {
  assert.deepEqual(viewParts('#/game-day/scoreboard/week-15'), ['week-15']); assert.equal(sectionFrom(SECTIONS, '#/front-office/activity'), 'Activity & History'); assert.equal(sectionFrom(SECTIONS, '#/front-office/nothing'), SECTIONS[0]);
  assert.equal(sectionFrom(['My bids', 'My results'], '#/x/my'), 'My bids', 'an unclear one opens the first'); assert.equal(sectionSlug('What if'), 'what-if');
});
// ---------- what comes first ----------
import { findAll } from '../src/components/header/site_search.js';
import { SEARCH_ACTIONS, searchActions, seasonAsked } from '../src/data/search_actions.js';
import { playerIndex, matchesPlayer } from '../src/data/player_index.js';
import { PAST_SEASONS } from '../src/data/past_seasons.js';
import { SIM_FRANCHISES } from '../src/data/sim_franchises.js';
import { codeFor } from '../src/components/identity/identity.js';
const NAMES = ['Christian McSample', 'J.J. Sample', 'Bernard Prdson', 'Jordan Addsample', 'Rex Doe', 'Tagg Sample', 'Pgor Tester'], TEAMS = ['0008', '0004'];
const world = { season: 2026, throughWeek: 14, snapshotDate: '2026-12-20', rosters: { rows: NAMES.map((name, i) => ({ playerId: String(i + 1), franchiseId: TEAMS[i % 2], rosterStatus: 'ROSTER', name, position: 'WR', nflTeam: 'DAL' })) }, playerScores: { throughWeek: 14, rows: [] }, contracts: { snapshotDate: '2026-12-20', rows: [] } };
const index = playerIndex(world), search = (q) => findAll(q, { snapshot: world, index, pages, me: '0008' }).filter((g) => g.rows.length), first = (q) => search(q)[0], keys = (q) => search(q).map((g) => g.key);
test('a word for a move finds the tool first, then the rules about it', () => {
  const lead = { restructure: 'restructure', release: 'cut', cut: 'cut', drop: 'cut', extend: 'extend', tag: 'tag', MYM: 'mym', 'rookie option': 'option', IR: 'ir', taxi: 'taxi', 'call up': 'taxi', 'set lineup': 'lineup', 'add player': 'add', waiver: 'bids', bid: 'bids', 'my bids': 'bids', trade: 'trade', offer: 'offers', 'cap room': 'cap', 'cap plan': 'cap', 'how do I restructure a player': 'restructure' };
  for (const [q, id] of Object.entries(lead)) {
    const g = first(q); assert.equal(g.key, 'actions', q); assert.ok(g.rows.some((a) => a.id === id), `${q} -> ${g.rows.map((a) => a.id)}`);
    const k = keys(q); if (k.includes('rules')) assert.equal(k[1], 'rules', `${q}: the rules come right after the tool`);
  }
  assert.ok(keys('restructure').includes('rules')); assert.ok(first('waiver').rows.some((a) => a.id === 'add')); assert.ok(!keys('zzzz').length);
});
test('every tool opens a page that exists, by a plain address: nothing about a player, and nothing filled in', () => {
  const places = new Set([...pages.map((p) => p.href), '#/front-office/contract-actions/all-actions', '#/front-office/contract-actions/by-player', ...['restructure', 'extend', 'tags', 'rookie-options'].map((v) => `#/front-office/contract-actions/${v}`), '#/market/trade-war-room/offers']);
  for (const a of SEARCH_ACTIONS) { assert.ok(places.has(a.href), a.href); assert.doesNotMatch(a.href, /\d|\?/); assert.ok(a.title && a.where && a.line && a.words.length); }
  assert.equal(new Set(SEARCH_ACTIONS.map((a) => a.id)).size, SEARCH_ACTIONS.length);
  assert.deepEqual(searchActions('a'), { rows: [], sure: false }); assert.deepEqual(searchActions('nobody').rows, []);
});
test('an exact name comes before a tool, and the start of a word gives way to a player whose name starts with it', () => {
  assert.equal(first('Rex Doe').key, 'players'); assert.equal(first('tagg').key, 'players'); assert.equal(first('tag').key, 'actions'); assert.equal(first('adds').key, 'players');
});
test('a franchise is found by its name and its short code, and the code no longer matches letters inside names or everyone on the team', () => {
  for (const f of SIM_FRANCHISES) for (const q of [f.name, codeFor(f.name)]) { const g = first(q); assert.equal(g.key, 'franchises', q); assert.ok(g.rows[0].href.endsWith(`/${f.id}`), q); }
  assert.equal(first('RD').rows[0].name, 'Real Deal Creel'); const of = (q) => search(q).find((g) => g.key === 'players')?.rows.map((p) => p.name) ?? [];
  assert.deepEqual(of('RD'), ['Rex Doe'], 'initials, not the r and d inside Prdson'); assert.deepEqual(of('PG'), ['Pgor Tester']);
  assert.ok(matchesPlayer(index.byId.get('1'), 'RD'), 'the filters on other pages still take a franchise’s initials');
});
test('a player is found by initials', () => { assert.equal(first('CMS').rows[0].name, 'Christian McSample'); assert.equal(first('jjs').rows[0].name, 'J.J. Sample'); });
test('a season opens its own page, with its champion; a season nobody has isn’t offered', () => {
  assert.equal(seasonAsked('2019'), 2019); assert.equal(seasonAsked('2014 champion'), 2014); assert.equal(seasonAsked('who won 2014'), 2014); for (const q of ['2014 2015', 'champion', '1999', '2019 tag', '12014']) assert.equal(seasonAsked(q), null, q);
  for (const q of ['2019', '2014 champion', 'champion 2014']) { const g = first(q); assert.equal(g.key, 'seasons', q); assert.equal(g.rows[0].href, `#/league/history/season-archive/${/\d+/.exec(q)[0]}`); }
  const s = PAST_SEASONS.seasons.find((x) => x.season === 2014), won = s.rows.find((r) => r.finish === 1); if (won.team) assert.ok(first('2014').rows[0].note.includes(won.team));
  assert.equal(first('2026').rows[0].href, '#/league/standings'); assert.ok(!keys('2009').includes('seasons')); assert.ok(!keys('2031').includes('seasons'));
});
