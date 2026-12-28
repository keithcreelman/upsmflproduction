// The tag rules as ruled 2026-12-28: what the rulebook says clears a tag's limits, in every place it says it.
//   node tests/canon_tag_limits.test.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
const read=(p)=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const canon=read('docs/league_context_v1.md'), topics=JSON.parse(read('docs/rulebook_topics.json')).topics.find((t)=>t.key==='tags');
const served=JSON.stringify(JSON.parse(read('site/m/data/rules.json')));

test('completing the FA Auction clears the limits, sold or unsold, and nothing else does',()=>{
  assert.match(canon,/completing the FA Auction, and nothing else\. It doesn't matter whether anyone buys him/);
  assert.match(canon,/a player who goes unsold is cleared too/);
  for(const old of [/if cut \*\*before FA Auction starts\*\*, normal rules resume/,/claimed on waivers stays limited, whenever the drop happened/,/mid-season drop doesn't reset\)/,/NOT tagged in the prior season/,/tag nullified/,/Franchise tag; cannot be extended/]) assert.doesNotMatch(canon,old);
});
test('the preseason multi-year deal is limited like a tag, an extension and a MYM',()=>{
  assert.ok((canon.match(/preseason multi-year deal/g)||[]).length>=4);
  assert.ok(topics.today.some((l)=>/tagged again, extended, or given a MYM or a preseason multi-year deal/.test(l)));
});
test("no owner topic still uses the old wording",()=>{
  for(const old of [/nullifies the tag/,/Franchise tag\. Cannot/,/can never be extended by the team that acquires/]) assert.doesNotMatch(read('docs/rulebook_topics.json'),old);
});
test('the three tag systems are told apart, and bidding ends in 2025',()=>{
  for(const row of [/\| 2012–2017 \| Franchise and Transition/,/\| 2018–2019 \| Franchise and Transition/,/\| 2020 \| Franchise and Transition/,/\| 2021–2024 \| Position tiers[^|]*\| Yes/,/\| 2025 on \| Position tiers[^|]*\| \*\*No\.\*\*/]) assert.match(canon,row);
  assert.equal(topics.era_notes.filter((l)=>/^(2012 to 2020|2021 to 2024|Since 2025)/.test(l)).length,3);
});
test("the owners' copy carries both 2026-12-28 changes: the penalty examples and the tag rules",()=>{
  for(const s of ['$9,135','A calculated penalty is not a charge','completing the FA Auction, and nothing else','2021 to 2024: one offense']) assert.ok(served.includes(s),s);
});
