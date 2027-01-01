// How many chances a rate needs, in one place, and the same on every page (approved December 30, 2026, provisional).
import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import test from 'node:test';
import {APP,walk} from './lib/files.mjs';import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';import {readStatistics} from '../scripts/lib/statistics_snapshot.mjs';
import {RATE_PARTS,rateLeast} from '../src/data/minimums.js';import {playerIndex} from '../src/data/player_index.js';import {statRows} from '../src/data/player_stats.js';import {boxTotals,statColumns,statReader} from '../src/data/statistics_model.js';
const book=readStatistics(APP),index=playerIndex(readPinnedProjection(APP)),posOf=id=>index.byId.get(id)?.pos,four=['QB','RB','WR','TE'];
test('so many a week, up to a ceiling, rounded up to a whole chance; other positions have none here',()=>{
 for(const [weeks,want] of [[1,[15,7,4,3]],[4,[60,28,14,10]],[14,[210,98,49,35]],[17,[210,98,49,35]]])assert.deepEqual(four.map(p=>rateLeast(p,weeks)),want,weeks+' weeks');
 assert.deepEqual(RATE_PARTS.map(part=>rateLeast('WR',14,part)),[49,37,25,13,0]);assert.deepEqual(['PK','PN','DL','LB','DB'].map(p=>rateLeast(p,14)),[null,null,null,null,null]);
});
test('a rate at the least is ranked, one under it is not, and it says how many he had',()=>{
 const pool=[{receptions:30,targets:49},{receptions:40,targets:48},{receptions:20,targets:60}],rate=(o,part)=>statRows('WR',o,pool,14,part).find(r=>r.label==='Catch rate');
 assert.deepEqual([rate(pool[0]).rank.rank,rate(pool[0]).rank.of],[1,2]);assert.equal(rate(pool[1]).rank,null);assert.deepEqual(rate(pool[1]).sample,{had:48,least:49,field:'targets'});assert.ok(rate(pool[1]).value>80,'his figure stays');
 assert.deepEqual([rate(pool[1],.5).rank.rank,rate(pool[1],.5).rank.of],[1,3],'an owner’s lower minimum ranks him');assert.equal(statRows('WR',pool[1],pool,14).find(r=>r.label==='Targets').sample,null,'an amount needs no least');
});
test('a back’s targets, field goals and punts keep the minimums they had',()=>{
 const needs=(pos,label,o)=>statRows(pos,o,[o],14).find(r=>r.label===label).sample.least;assert.deepEqual([needs('RB','Catch rate',{receptions:1,targets:2}),needs('PK','Field goal rate',{fg_made:1,fg_att:2}),needs('PN','Average, yards',{punts:2,punt_yds:80})],[21,14,28]);
});
test('Total and Per game rank a rate the same way, by his chances over all the weeks',()=>{
 const box=boxTotals(book,index,1,index.regularThrough),plain={...box,byId:new Map([...box.byId].filter(([,b])=>!b.unscored&&b.games))};let ranked=0,under=0;
 for(const [pos,label] of [['QB','Completion rate'],['RB','Yards per carry'],['WR','Yards per target'],['TE','Catch rate']]){const key=statColumns([pos],book).find(c=>c.label===label).key,[all,each]=['total','game'].map(each=>statReader({box:plain,each,positionOf:posOf}));
  for(const id of plain.byId.keys()){if(posOf(id)!==pos)continue;assert.deepEqual(each.rank(id,key),all.rank(id,key),id);assert.deepEqual(each.sample(id,key),all.sample(id,key),id);assert.equal(each.enough(id,key),all.enough(id,key));if(all.value(id,key)===null)assert.equal(all.enough(id,key),false,'no figure comes last');if(all.rank(id,key))ranked++;else if(all.value(id,key)!==null&&!all.enough(id,key))under++;}}
 assert.ok(ranked>120&&under>100,ranked+' ranked, '+under+' under');
});
test('the numbers are in minimums.js and nowhere else',()=>{
 const files=walk(path.join(APP,'src')).filter(f=>f.endsWith('.js')&&!f.endsWith('minimums.js')).map(f=>[path.relative(APP,f),fs.readFileSync(f,'utf8')]);
 assert.deepEqual(files.filter(([,t])=>/\['(?:pass_att|rush_att)', ?\d|\b(?:QB|RB): ?(?:100|210|98)\b/.test(t)).map(([f])=>f),[]);
});
