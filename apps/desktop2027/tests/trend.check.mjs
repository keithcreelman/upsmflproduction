// The standard change (M-4, approved December 31, 2026), against the check values the reporting session worked out on its own, and against sums made here from the weekly scores.
import test from 'node:test';
import assert from 'node:assert/strict';
import {PERCENT_LEAST,TREND_LEAST,percentText,pointsTrend,trendGames,trendOf,trendSpan,trendWeeks} from '../src/data/trend.js';
import {RISING,FLOORS,changeLines,least,windows} from '../src/data/stat_trends.js';
import {indexForWeeks,playerIndex} from '../src/data/player_index.js';
import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';
import {readStatistics} from '../scripts/lib/statistics_snapshot.mjs';
import {APP} from './lib/files.mjs';
const index=playerIndex(readPinnedProjection(APP)),book=JSON.parse(JSON.stringify(readStatistics(APP))),regular=indexForWeeks(index,1,14),weeks=trendWeeks(regular);
test('the two stretches: the last four weeks the report covers, and every week before, never the same week twice',()=>{
 assert.deepEqual(weeks,{recent:[11,14],before:[1,10]});assert.equal(trendSpan(weeks),'Wks 11–14 vs. 1–10');
 assert.deepEqual(trendWeeks(indexForWeeks(index,13,16)),{recent:[13,16],before:[1,12]});assert.deepEqual(trendWeeks(indexForWeeks(index,15,16)),{recent:[15,16],before:[1,14]},'the UPS playoffs hold two weeks');
 assert.equal(trendWeeks(regular,4),null);assert.equal(trendWeeks(regular,0),null);assert.deepEqual(trendWeeks(regular,7),{recent:[4,7],before:[1,3]});
});
test('games it takes, small samples, percentages, and a change that adds up from what is shown',()=>{
 const t=(games,now=10,before=8,percentFrom=5)=>trendOf({now,before,games,percentFrom});assert.deepEqual([...TREND_LEAST],[2,3]);
 assert.equal(t([1,9]),null);assert.equal(t([4,2]),null);assert.equal(t([2,3]).small,true);assert.equal(t([2,9]).small,true);assert.equal(t([3,6]).small,true);assert.equal(t([3,7]).small,false);
 assert.equal(t([3,7],null),null,'a missing figure is never a zero');assert.equal(t([3,7],0).by,-8,'a real zero stays');
 assert.deepEqual([t([3,7]).percent,t([3,7],10,4.9).percent,t([3,7],10,0,0).percent===Infinity,t([3,7],10,8,null).percent],[25,null,false,null]);
 assert.equal(t([3,7],8.06,3.14).by,5,'8.1 less 3.1, as shown');assert.equal(trendGames(t([2,9])),'2 vs. 9 games, small sample');assert.equal(percentText(t([3,7],6,12)),'−50%');assert.equal(percentText(null),null);
});
test('the reporting session’s check values, points and volume, and every player’s points against sums made here',()=>{
 const lines=new Map(changeLines({index:regular,book,players:regular.players,windows:weeks}).map(r=>[r.p.name,r])),of=(n,k)=>{const t=lines.get(n).trend[k];return t&&[t.now.toFixed(1),t.before.toFixed(1),t.by,t.percent,...t.games,t.small];};
 assert.deepEqual(of('Trevor Lawrence','ppg'),['15.3','25.9',-10.6,-41,4,9,false]);assert.deepEqual(of('CeeDee Lamb','ppg'),['26.8','24.3',2.5,10,3,10,false]);assert.deepEqual(of('Bijan Robinson','ppg'),['19.6','20.7',-1.1,-5,3,10,false]);
 assert.deepEqual(of('CeeDee Lamb','use').slice(2),[-2,-16,3,10,false]);assert.deepEqual(of('Bijan Robinson','use').slice(2),[-0.7,-3,3,10,false]);assert.deepEqual(of('Trevor Lawrence','use').slice(2),[8.7,28,4,9,false]);
 const e=lines.get('Travis Etienne');assert.deepEqual([e.trend.ppg.by,e.trend.ppg.percent,e.trend.ppg.small,e.trend.use.by,e.trend.use.percent],[3.3,36,true,2.5,18]);assert.deepEqual([lines.get('Puka Nacua').trend.ppg,lines.get('Puka Nacua').trend.use],[null,null]);
 let n=0,small=0;for(const p of regular.players){if(!['QB','RB','WR','TE'].includes(p.pos))continue;const get=(a,b)=>p.allWeeks.slice(a-1,b).filter(v=>v!==null).map(v=>Math.round(v*10)),late=get(11,14),early=get(1,10),t=pointsTrend(p,weeks);
  if(late.length<2||early.length<3){assert.equal(t,null,p.name);continue;}n++;small+=t.small;const mean=a=>a.reduce((x,y)=>x+y,0)/a.length/10;assert.ok(Math.abs(t.exact-(mean(late)-mean(early)))<1e-9,p.name);}
 assert.deepEqual([n,small],[399,121]);
});
test('a game with missing statistics leaves the volume side, and its points stay',()=>{
 const p=regular.players.find(x=>x.name==='Bijan Robinson'),cut={...book,seasons:{...book.seasons,2026:{...book.seasons[2026],players:book.seasons[2026].players.map(([id,w])=>[id,String(id)===p.id?w.filter(x=>x[0]!==p.allWeeks.findIndex((v,i)=>i>=10&&v!==null)+1):w])}}},r=changeLines({index:regular,book:cut,players:[p],windows:weeks})[0];
 assert.deepEqual([...r.trend.use.games],[2,10]);assert.deepEqual([...r.trend.ppg.games],[3,10]);
});
test('the waiver rule and the floors are as they were',()=>{assert.deepEqual(least(4,10),[3,4]);assert.deepEqual({...RISING},{share:0.25,least:3,positions:RISING.positions});assert.deepEqual({...FLOORS},{QB:15,RB:6,WR:3,TE:3,PK:2,PN:2});assert.deepEqual(windows(14),weeks);assert.equal(PERCENT_LEAST.LB,undefined);});
