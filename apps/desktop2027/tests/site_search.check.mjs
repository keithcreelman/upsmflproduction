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
