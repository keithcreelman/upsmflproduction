import test from 'node:test';import assert from 'node:assert/strict';
import {leaders,kindOf,shift,firstFocus,difference,readOpen,layoutOf,LAYOUTS,GROUPS} from '../src/data/compare_model.js';
import {sameScoring,changesBetween,scoringYears,scoringText,formatText} from '../src/data/scoring_seasons.js';
import {recentWeeks} from '../src/data/browse_model.js';
const rb=(id,season=2026)=>({id,season,pos:'RB'});
test('Highest: only with two or more known figures that differ, ties share it, a zero is a figure and an unknown is not',()=>{
 assert.deepEqual([...leaders([1,3,2])],[1]);assert.deepEqual([...leaders([3,3,1])],[0,1]);assert.deepEqual([...leaders([0,null,-1])],[0]);
 for(const none of [[4],[4,null],[4,4],[null,undefined],[]])assert.equal(leaders(none).size,0,JSON.stringify(none));
});
test('What may be called highest: one season and one position; two seasons or two positions never',()=>{
 assert.equal(kindOf([rb('1'),rb('2')]).highlights,true);assert.equal(kindOf([rb('1'),{id:'2',season:2026,pos:'WR'}]).highlights,false);
 const years=kindOf([rb('1',2026),rb('1',2024)]);assert.equal(years.highlights,false);assert.equal(years.onePlayer,true);assert.deepEqual(years.changes.map(c=>c.season),[2025]);
 assert.equal(kindOf([rb('1',2024),rb('1',2025)]).sameRules,false);assert.equal(kindOf([rb('1',2019),rb('1',2023)]).sameRules,true);
});
test('Scoring rules by season: the years that shared rules, what changed, and nothing for a season before the dynasty league',()=>{
 assert.deepEqual([2011,2012,2015,2016,2017,2018,2024,2025,2026].map(y=>{const r=scoringYears(y);return r.from+'-'+r.to;}),['2011-2011','2012-2015','2012-2015','2016-2017','2016-2017','2018-2024','2018-2024','2025-null','2025-null']);
 assert.equal(sameScoring(2025,2026),true);assert.equal(sameScoring(2026,2024),false);assert.deepEqual(changesBetween(2026,2011).map(c=>c.season),[2012,2016,2018,2025]);assert.deepEqual(changesBetween(2020,2020),[]);
 assert.equal(scoringText(2011),'Scoring rules of 2011');assert.equal(scoringText(2020),'Scoring rules of 2018 to 2024');assert.equal(scoringText(2026),'Scoring rules since 2025');assert.equal(scoringText(2010),'Scoring rules not recorded');
 assert.deepEqual([2021,2022,2025].map(formatText),['One quarterback','Superflex','Superflex + TE premium']);
});
test('Order, focus and the difference',()=>{
 assert.deepEqual(shift(['a','b','c'],'c',-1),['a','c','b']);assert.deepEqual(shift(['a','b'],'a',-1),['a','b']);assert.deepEqual(shift(['a','b'],'x',1),['a','b']);
 assert.deepEqual(firstFocus(['a','b','c'],2025,()=>[]),[{id:'a',season:2025},{id:'b',season:2025}]);assert.deepEqual(firstFocus(['a'],2026,()=>[2026,2025]),[{id:'a',season:2026},{id:'a',season:2025}]);assert.equal(firstFocus([],2026,()=>[]),null);
 assert.deepEqual(firstFocus(['a'],2026,()=>[2026]),[{id:'a',season:2026},{id:'a',season:2026}],'one season: the same twice, never an invented one');
 assert.equal(difference(20.4,21.4),-1);assert.equal(difference(null,3),null);assert.equal(difference(0,0),0);
});
test('Open groups come back from storage; anything unusable opens the balanced ones',()=>{
 assert.deepEqual(readOpen(null),LAYOUTS[0][2]);assert.deepEqual(readOpen(['value','value','nope']),['value']);assert.deepEqual(readOpen([]),[]);
 assert.equal(layoutOf(readOpen(null)),'balanced');assert.equal(layoutOf(GROUPS.map(g=>g[0])),'all');assert.equal(layoutOf(['value']),null);
});

test('“Last 4 NFL weeks” names the weeks its average is made of, playoff weeks included',()=>{
 assert.deepEqual(recentWeeks({through:16,regularThrough:14}),[13,16]);assert.deepEqual(recentWeeks({past:true,through:17,regularThrough:14}),[11,14]);assert.deepEqual(recentWeeks({through:2,regularThrough:2}),[1,2]);
});
