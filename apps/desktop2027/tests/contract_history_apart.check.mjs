// History can't touch today's figures. Only the player page's own history section reads it: nothing that works out cap room, a trade, a penalty, a tag, an
// extension or any contract action can reach it, by any chain of imports. The commissioner's review can't be reached by any page file either.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { APP } from './lib/files.mjs';
const SRC = path.join(APP, 'src'), HISTORY = 'data/contract_history.js', BOOK = 'data/contract_history_book.js', PAGE = 'components/player/contract_past.js', TAGS = 'components/league/tag_past.js';
const files = fs.readdirSync(SRC, { recursive: true }).map(String).filter((f) => f.endsWith('.js')).map((f) => f.split(path.sep).join('/')), text = new Map(files.map((f) => [f, fs.readFileSync(path.join(SRC, f), 'utf8')]));
const uses = new Map(files.map((f) => [f, [...text.get(f).matchAll(/(?:\bfrom|\bimport)\s*['"](\.[^'"]+)['"]/g)].map((m) => path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1])))]));
const reach = (from) => { const seen = new Set(), go = (f) => { if (seen.has(f)) return; seen.add(f); (uses.get(f) ?? []).forEach(go); }; go(from); return seen; };
const readersOf = (f) => files.filter((x) => uses.get(x).includes(f));

test('the book is read by the history alone, the history by its own section, the league’s list of past tags and two that only look up a name, the section by the player page', () => {
  assert.deepEqual(readersOf(BOOK), [HISTORY]); assert.deepEqual(readersOf(HISTORY), ['components/header/site_search.js', TAGS, PAGE, 'components/player/profile.js'], 'the career, and finding someone by name');
  for (const f of ['components/header/site_search.js', 'components/player/profile.js']) assert.match(text.get(f), /import \{ ?(?:everyoneInHistory|inHistory) ?\} from '[./]+data\/contract_history\.js'/, `${f} takes names only`); assert.deepEqual(readersOf(PAGE), ['components/player/sections.js']); assert.deepEqual(readersOf(TAGS), ['components/league/history.js'], 'the past tags are read by League › History alone');
  for (const f of files) if (f !== BOOK && f !== HISTORY) assert.ok(!text.get(f).includes('CONTRACT_HISTORY_TEXT'), f);
});
test('nothing in the league’s figures, live reads or actions can reach it', () => {
  const figures = files.filter((f) => /^(?:data|live|format|core)\//.test(f) && f !== HISTORY && f !== BOOK); assert.ok(figures.length > 100, String(figures.length));
  for (const must of ['data/cap_cut.js', 'data/cap_team.js', 'data/planner.js', 'data/planner_inputs.js', 'data/trade_core.js', 'data/contract_facts.js', 'live/actions.js', 'live/overlay.js', 'live/phone/contract.js', 'live/phone/ownerext.js', 'live/phone/trades.js']) assert.ok(figures.includes(must), must);
  for (const f of figures) { const all = reach(f); assert.ok(!all.has(HISTORY) && !all.has(BOOK) && !all.has(PAGE) && !all.has(TAGS), f); }
});
test('the section gives nothing back: it exports only what is drawn, and takes no part in an action', () => {
  assert.deepEqual([...text.get(PAGE).matchAll(/^export (?:const|function) (\w+)/gm)].map((m) => m[1]), ['ContractHistory']);
  assert.deepEqual([...text.get(TAGS).matchAll(/^export (?:const|function) (\w+)/gm)].map((m) => m[1]), ['hasTagHistory', 'OUTCOMES', 'tagsFor', 'tagCounts', 'TagsPast']); assert.ok(!uses.get(TAGS).some((f) => /kit\/act|live\/|cap_|planner|trade|tag_choice|tag_history/.test(f)), 'no tag price or choice for this season comes from it');
  const direct = uses.get(PAGE); assert.deepEqual(direct.filter((f) => /kit\/act|live\/|cap_|planner|trade/.test(f)), []);
});
