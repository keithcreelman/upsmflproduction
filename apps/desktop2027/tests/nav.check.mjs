// The menus' own list of pages (src/data/nav.js) against the pages that exist.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NAV, NAV_GROUPS, BAR } from '../src/data/nav.js';
import { leadersOf } from '../src/components/player/leaders.js';

const src = (p) => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8');
const all = NAV_GROUPS.flatMap(([, list]) => list);

test('every main page is in one group, and the phone bar holds four of them', () => {
  assert.equal(new Set(all).size, all.length); assert.equal(BAR.length, 4); assert.ok(BAR.every((n) => all.includes(n)));
  assert.deepEqual(Object.keys(NAV).filter((n) => !all.includes(n)), []);
});
test('every page a menu names is a real tab of that page', () => {
  const where = { 'Front Office': ['components/front_office/office.js', 'screens/front_office.js', 'components/front_office/desk.js'], 'Game Day': ['components/standings/game_day_verified.js'], Players: ['screens/players.js'], Market: ['screens/market.js'], 'Rookie Draft': ['components/draft/league_draft.js', 'screens/rookie_draft.js'], Auctions: ['screens/auctions.js', 'components/auction/auction_head.js', 'components/auction/auctions.js'], Statistics: ['screens/statistics.js', 'components/statistics/ui.js', 'components/statistics/state.js'], League: ['screens/league.js'] };
  const read = (p) => { try { return src(p); } catch { return ''; } };
  for (const [name, a] of Object.entries(NAV)) { const text = where[name].map(read).join('\n'); for (const [page, words] of a.pages) { assert.ok(text.includes(`'${page}'`), `${name}: no tab named ${page}`); assert.ok(words.length > 3 && words.length < 60, `${name}, ${page}: ${words}`); } }
});
test('where the work goes next names a page that exists', () => {
  const byId = Object.fromEntries(Object.values(NAV).map((a) => [a.id, a]));
  for (const [name, a] of Object.entries(NAV)) for (const [words, id, page] of a.goes) { assert.ok(byId[id], `${name}: ${words}`); if (page) assert.ok(byId[id].pages.some(([p]) => p === page), `${name}: ${words} goes to ${page}, which ${id} doesn’t list`); }
});
test('position leaders follow the points rank and never count an unranked player', () => {
  const p = (id, pos, rank) => ({ id: String(id), name: `P${id}, A`, pos, points: 100 - rank, pointsRank: rank ? { rank, of: 9 } : null });
  const list = [p(1, 'RB', 2), p(2, 'RB', 1), p(3, 'RB', null), p(4, 'WR', 1), p(5, 'RB', 6), p(6, 'RB', 3)];
  assert.deepEqual(leadersOf(list, 'RB', ['RB', 'WR']).map((x) => x.id), ['2', '1', '6']);
  assert.deepEqual(leadersOf(list, 'all', ['WR', 'RB', 'TE']).map((x) => x.id), ['4', '2']);
});
test('no menu line says plays arrive live while no play feed is connected', async () => {
  const words = JSON.stringify(NAV), { provider } = await import('../src/plays/provider.js');
  assert.equal(provider(), null); assert.match(words, /MFL’s scores in every game/); assert.doesNotMatch(words, /as it happens|live plays|play-by-play/i);
});
