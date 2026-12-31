import test from 'node:test';
import {withChances} from './lib/chances.mjs';
import assert from 'node:assert/strict';
import {samplePlayers,rankSamplePlayers} from '../src/data/sim_players.js';
import {statisticsPopulation,weeklyFinish,scoreWindow,researchRow,displayStatistics} from '../src/data/sim_statistics.js';
import {SIM_FRANCHISES} from '../src/data/sim_franchises.js';
import {percentiles} from '../src/components/statistics/lines.js';
import {boxTotals,recordedGuarantee} from '../src/data/statistics_model.js';
import {auctionOutcomes,tradeOutcomes,weekStarts,careerRecords,positionEras,ERAS} from '../src/data/value_outcomes.js';
test('Statistics and Players share exact scores, ranks and denominators for every sample franchise',()=>{
  for(const f of SIM_FRANCHISES){
    const source=statisticsPopulation(f.id);
    assert.deepEqual(source,rankSamplePlayers(samplePlayers(f.id)));
    const filtered=displayStatistics(source,{position:'QB',minimum:true});
    assert.ok(filtered.every(p=>p.pos==='QB'&&p.games>=7));
    assert.deepEqual(filtered,source.filter(p=>p.pos==='QB'&&p.games>=7));
  }
});
test('weekly finishes use competition rank and preserve true zero and missing scores',()=>{
  const pop=[{pos:'QB',weeks:[10]},{pos:'QB',weeks:[10]},{pos:'QB',weeks:[0]},{pos:'QB',weeks:[null]},{pos:'RB',weeks:[20]}];
  assert.deepEqual(pop.map(p=>weeklyFinish(pop,p,0)),[{rank:1,denom:3},{rank:1,denom:3},{rank:3,denom:3},{rank:null,denom:3},{rank:1,denom:1}]);
});
test('research windows and value never fabricate missing scores or salaries',()=>{
  assert.deepEqual(scoreWindow({weeks:[0,null,10]},0,3),{games:2,total:10,ppg:5});
  assert.deepEqual(scoreWindow({weeks:[null]},0,1),{games:0,total:null,ppg:null});
  const row=researchRow({weeks:Array(14).fill(null),points:null,salaries:[null,null],end:null});
  for(const k of ['prior','recent','move','low','high','value','escalation'])assert.equal(row[k],null);
  for(const p of statisticsPopulation('0008').map(researchRow)){
    if(p.ownership==='Free agent'){assert.equal(p.value,null);assert.equal(p.escalation,null);}
  }
});
// ---------- with league data ----------
import {statLine,bestWeeks,teamBests,sortLines,STATS_SECTIONS,MORE_SECTIONS} from '../src/screens/statistics.js';
const player=(id,weeks,over={})=>({id,name:'P'+id,pos:'RB',franchiseId:'0001',weeks,games:weeks.filter(v=>v!==null).length,points:weeks.reduce((a,v)=>v===null?a:a+v,0),ppg:null,pointsRank:null,ppgRank:null,
 lineups:weeks.map((v,i)=>v===null?null:{franchiseId:'0001',started:i%2===0}),finishes:weeks.map((points,i)=>({week:i+1,points,place:points===null?null:points>10?1:30,of:30,bye:false})),...over});
test('league statistics: a missing week is never a game, a real zero is, and a trend needs enough games both times',()=>{
 const zero=statLine(player('0',[0,20]));assert.deepEqual([zero.games,zero.low],[2,0]);
 const b=statLine(player('2',[5,5,null,null,null,null,9,9]));
 assert.equal(b.change,null);
 const none=statLine(player('3',[null,null]));
 assert.deepEqual([none.low,none.high,none.median,none.spread,none.top24],[null,null,null,null,0]);
});
test('league statistics: unknown values sort last both ways, and best weeks keep the team that had him',()=>{
 const lines=[statLine(player('1',[1,2])),statLine(player('2',[null,null],{points:null})),statLine(player('3',[9,30]))];
 assert.deepEqual(sortLines(lines,{key:'high',dir:'desc'}).map(r=>r.p.id),['3','1','2']);
 assert.deepEqual(sortLines(lines,{key:'high',dir:'asc'}).map(r=>r.p.id),['1','3','2']);
 const top=bestWeeks(lines.map(l=>l.p),2);assert.deepEqual(top.map(r=>[r.p.id,r.week,r.points]),[['3',2,30],['3',1,9]]);
 const [mine,other]=teamBests(lines.map(l=>l.p),['0001','0002']);
 assert.equal(mine.started.points,9);assert.equal(mine.benched.points,30);assert.equal(other.started,null);
 // The approved five (SV1). Week by week and Consistency now open inside Player stats, and How it works is Methods; the old addresses still open them (browser check).
 assert.deepEqual([...STATS_SECTIONS],['Player stats','Trends','Value','Records','Methods']);
 assert.deepEqual([...MORE_SECTIONS],['Points against','Schedule','Pace','Draft prices','Betting lines','Positions by era']);
});
// ---------- trends, salaries, changed scores and columns ----------
import {windows,least,changeLines,rising,nextSalary,FLOORS} from '../src/data/stat_trends.js';
import {ordered} from '../src/components/statistics/listing.js';
import {halfUp,halfUpText,changeText} from '../src/data/half_up.js';
import {CHANGES,CHANGE_TYPES,changeEffects,changesFor,seedsUnmoved,moveOf} from '../src/data/stat_corrections.js';
import {USE,WAITING,filterChoices,withheldFilters} from '../src/data/statistics_columns.js';
import {sameRules} from '../src/data/statistics_model.js';
import {playerIndex} from '../src/data/player_index.js';
import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';
import {readStatistics} from '../scripts/lib/statistics_snapshot.mjs';
import {APP} from './lib/files.mjs';
const snapshot=readPinnedProjection(APP),index=playerIndex(snapshot),book=JSON.parse(JSON.stringify(readStatistics(APP))),by=name=>index.players.find(p=>p.name===name);
test('Trends: two stretches of weeks, with enough scored weeks in both or no figure',()=>{
 assert.deepEqual(windows(14),{recent:[11,14],before:[1,10]});assert.deepEqual(windows(14,4,'same'),{recent:[11,14],before:[7,10]});assert.equal(windows(5),null);
 assert.deepEqual(least(4,10),[3,4]);assert.deepEqual(least(4,4),[3,3]);
 const lines=changeLines({index,book,players:index.players.filter(p=>p.pos==='RB'),windows:windows(14)}),corum=lines.find(r=>r.p.name==='Blake Corum'),short=lines.find(r=>r.recent.weeks<3);
 // the approved picture's own first row
 assert.deepEqual([corum.before.use.toFixed(1),corum.recent.use.toFixed(1),corum.use.toFixed(1),corum.before.weeks,corum.recent.weeks,corum.before.ppg.toFixed(1),corum.recent.ppg.toFixed(1),corum.driver],['12.4','22.7','10.3',10,3,'12.2','19.6','usage']);
 assert.equal(short.enough,false);assert.equal(changeLines({index,book:null,players:[by('Blake Corum')],windows:windows(14)})[0].use,null,'no box scores, no figure');
 assert.ok(changeLines({index,book,players:index.players.filter(p=>p.pos==='LB'),windows:windows(14)}).every(r=>r.use===null),'defenders would need snaps');
 for(const r of rising(lines))assert.ok(!r.p.franchiseId&&r.recent.use>=3&&(!r.before.use||r.recent.use>=r.before.use*1.25));assert.equal(FLOORS.RB,6);
});
test('Next season’s salary: up, down, flat, or the contract ends; an unread contract is none of them',()=>{
 const c=(currentSalary,next,remainingYears=2)=>({currentSalary,remainingYears,salarySchedule:[currentSalary,next]});
 assert.deepEqual([nextSalary(c(1000,3000)).kind,nextSalary(c(3000,1000)).change,nextSalary(c(5,5)).kind,nextSalary(c(5,null,1)).kind,nextSalary(c(5,null)),nextSalary(null)],['up',-2000,'flat','end',null,null]);
 const kinds={};for(const p of index.players.filter(p=>p.franchiseId)){const k=nextSalary(p.contract)?.kind??'unread';kinds[k]=(kinds[k]??0)+1;}
 assert.equal(Object.values(kinds).reduce((a,b)=>a+b,0),index.players.filter(p=>p.franchiseId).length,'every rostered player is counted once');
});
test('Stat corrections: every change is what MFL has now, and what it did is worked out both ways',()=>{
 assert.deepEqual(CHANGE_TYPES.map(t=>t[0]),['Official scoring correction','MFL score updated','MFL score added','UPS data correction']);
 const effects=changeEffects(index,snapshot),find=name=>effects.find(c=>c.p.name===name&&c.week===14);
 for(const c of effects){assert.equal(c.p.allWeeks[c.week-1],c.revised);assert.equal(c.type,c.original===null?'MFL score added':'MFL score updated','never called an official correction');}
 assert.equal(CHANGES.filter(c=>c.week===14).length,18);
 const t=find('Tuli Tuipulotu');assert.deepEqual([t.before.ppg.toFixed(2),t.after.ppg.toFixed(2),t.before.ppgRank,t.after.ppgRank,t.before.pointsRank,t.after.pointsRank],['6.54','6.65','32','T-29','30','T-27']);
 const b=find('Dane Belton');assert.equal(b.line.started,true);assert.deepEqual([b.games[0].before,b.games[0].after,b.games.map(g=>g.result+' '+g.against+' '+g.changed).sort()],[247.3,247,['W 193.9 false','W 211.4 false']]);
 const added=find('Shaun Wade');assert.deepEqual([added.original,added.before.games,added.before.ppg,added.after.games],[null,0,null,1],'no score is not a zero');
 assert.ok(effects.filter(c=>c.week>index.regularThrough).every(c=>c.before===null&&c.after===null),'a playoff week never moves a regular-season figure');
 assert.ok(changesFor(index).has(by('Jaylen Warren').id));
});
test('Rounding: an exact half goes away from zero, up or down, once, from the full figures: every player against whole-number arithmetic',()=>{
 assert.deepEqual([19.6-12.15,-(19.6-12.15),3.15,1.45,-1.85,0.04,-0.04].map(v=>changeText(v)),['+7.5','−7.5','+3.2','+1.5','−1.9','0.0','0.0']);
 assert.deepEqual([halfUpText(7),halfUpText(6.6538,2),halfUp(-0.04)],['7.0','6.65',0]);assert.equal(changeText(12.347222),'+12.3','not 33.33 less 20.98, which is rounded twice');
 // points are whole tenths, so a change is a whole number over (weeks × weeks): round that exactly and compare
 const tenthsIn=(p,[a,z])=>{const got=p.allWeeks.slice(a-1,z).filter(v=>v!==null);return [got.reduce((n,v)=>n+Math.round(v*10),0),got.length];},exact=(n,d)=>Math.sign(n)*Math.floor((2*Math.abs(n)+d)/(2*d));
 const span=windows(14),lines=changeLines({index,book,players:index.players,windows:span}).filter(r=>r.before.weeks&&r.recent.weeks);assert.ok(lines.length>1300);let halves=0,falls=0;
 for(const r of lines){const [a,x]=tenthsIn(r.p,span.before),[b,y]=tenthsIn(r.p,span.recent),n=b*x-a*y,d=x*y;assert.equal(Math.round(halfUp(r.ppg)*10)+0,exact(n,d)+0,r.p.name);if(2*Math.abs(n)%(2*d)===d){halves++;if(n<0)falls++;}}
 assert.ok(halves>50&&falls>20,'the exact halves are really tested, both ways');
});
test('Unknown is never a zero: a sum with a missing part, a player the box scores never list, and a score that was added',()=>{
 const yards=USE.RB.find(c=>c.key==='u:yds'),carries=USE.RB.find(c=>c.key==='u:car');
 const box=(t,games)=>({totals:t,counted:t,games});assert.equal(yards.value(box({rush_yds:40,rec_yds:0},2)),40,'a recorded zero counts');assert.equal(yards.value(box({rush_yds:40},2)),null);assert.equal(carries.value(box({},2)),null);assert.equal(carries.value(box({rush_att:8},0)),null);assert.equal(carries.value(box({rush_att:8},2)),4);
 const back=index.players.find(p=>p.pos==='RB'&&p.games>=10),weeks={recent:[11,14],before:[1,10]},without={...book,seasons:{...book.seasons,[book.season]:{...book.seasons[book.season],players:book.seasons[book.season].players.filter(p=>String(p[0])!==back.id)}}};
 const line=b=>changeLines({index,book:b,players:[back],windows:weeks})[0];assert.ok(Number.isFinite(line(book).recent.use));assert.deepEqual([line(without).before.use,line(without).recent.use,line(without).use],[null,null,null]);assert.ok(Number.isFinite(line(without).recent.ppg),'his points are still known');
 assert.deepEqual([moveOf({original:null,revised:2.9}),moveOf({original:8,revised:7.5})],[2.9,-0.5]);
 const order=ordered([{n:1,t:null},{n:1,t:3},{n:1,t:5}],[{key:'n',value:r=>r.n}],{key:'n',dir:'desc'},r=>r.t).map(r=>r.t);assert.deepEqual(order,[5,3,null],'an unknown tie goes last');
});
test('Stat corrections: no seed moved is worked out from results, All-Play and points for, and falls back to not verified',()=>{
 const effects=changeEffects(index,snapshot),week14=effects.filter(c=>c.week===14),started=week14.filter(c=>c.line?.started);
 assert.equal(started.length,4);assert.ok(started.every(c=>c.seedsSame===true&&c.games.every(g=>!g.changed)));
 const nudged=change=>changeEffects(index,{...snapshot,...change}).filter(c=>c.week===14).map(c=>c.seedsSame);
 // one other team's week moved to 230.4 falls between Gride's 230.2 and 230.7, so an All-Play comparison changes
 const team='0006',moved=snapshot.matchups.map(m=>m.week!==14?m:{...m,pointsA:m.franchiseA===team?230.4:m.pointsA,pointsB:m.franchiseB===team?230.4:m.pointsB});assert.ok(nudged({matchups:moved}).every(v=>v===null),'an All-Play change isn’t called unmoved');
 // points for that close: Gride's half point would pass the next team
 const gride=snapshot.rows.find(r=>r.franchiseId==='0003').pointsFor;assert.ok(nudged({rows:snapshot.rows.map(r=>r.franchiseId===team?{...r,pointsFor:gride-0.2}:r)}).every(v=>v===null),'nor a change in the order by points for');
 assert.ok(nudged({matchups:snapshot.matchups.filter(m=>!(m.week===14&&[m.franchiseA,m.franchiseB].includes(team)))}).every(v=>v===null),'nor a week with a team missing');
 assert.ok(effects.filter(c=>c.week>index.regularThrough).every(c=>c.seedsSame===null));
 assert.equal(seedsUnmoved({net:new Map(),matches:[],rows:null,teams:undefined}),null);
});
test('Stat corrections: an original only one saved source shows is marked, and those are the players on no UPS roster that week',()=>{
 const week14=changeEffects(index,snapshot).filter(c=>c.week===14);assert.equal(week14.filter(c=>!c.checked).length,11);
 for(const c of week14)assert.equal(c.checked,Boolean(c.line?.franchiseId),c.p.name);
 assert.ok(CHANGES.filter(c=>c.week===15).every(c=>c.checked));
});
test('Columns: every position opens with football figures, and what isn’t cleared has a place, a reason and no value',()=>{
 for(const pos of ['QB','RB','WR','TE','PK','PN','DL','LB','DB'])assert.ok(USE[pos].length>=4,pos);
 for(const w of Object.values(WAITING)){assert.ok(w.why&&w.state);assert.equal(w.value,undefined);}
 assert.ok(withheldFilters('DL').includes('Snap % ≥'));assert.ok(!filterChoices('DL').some(([,n])=>/snap/i.test(n)));
 assert.equal(sameRules(2025,2026),sameRules(2026,2025));assert.ok(sameRules(2025,2026));assert.equal(sameRules(2012,2026),null,'a pair nobody compared isn’t called the same');
});
test('Auction purchases and trades: what each player did, split at the trade, for the team that got the player, and never a verdict',()=>{
 const bought=auctionOutcomes(snapshot,index),count=k=>snapshot.transactions.rows.filter(r=>r.kind===k).length;
 assert.equal(bought.length,count('freeAgentAuction')+count('expiredRookieAuction'));assert.ok(bought.every(r=>r.bid>0&&r.p));
 const dak=bought.find(r=>r.name==='Dak Prescott');assert.deepEqual([dak.bid,dak.franchiseId,dak.season.points,dak.season.games,dak.team.starts,dak.team.points,dak.now],[63000,'0008',361.2,13,11,319.8,'0004'],'traded in November: only the buyer’s own starts count for the buyer');
 const starts=weekStarts(snapshot,index);assert.deepEqual([starts[0],starts[13]],['2026-09-10','2026-12-10']);
 const moved=tradeOutcomes(snapshot,index),lamb=moved.find(r=>r.name==='CeeDee Lamb');
 assert.equal(moved.length,snapshot.transactions.rows.filter(r=>r.kind==='trade').flatMap(r=>[...r.added,...r.removed]).filter(x=>x[0]==='p').length);
 assert.deepEqual([lamb.from,lamb.to,lamb.week,lamb.before.games,lamb.before.ppg.toFixed(1),lamb.after.games,lamb.after.ppg.toFixed(1),lamb.team.starts],['0011','0008',10,9,'24.6',4,'25.3',4]);
 // MFL's weekly lineups agree with the week the trade is counted from, and the two sides add up to the season
 for(const r of moved){if(r.week>1&&r.p){const l=r.p.lineups[r.week-2];assert.notEqual(l?.franchiseId===r.to&&r.p.lineups[r.week-3]?.franchiseId===r.to,true,r.name);assert.equal(r.before.games+r.after.games,r.p.games,r.name);}if(r.week===1)assert.equal(r.before,null);}
 assert.equal(tradeOutcomes({...snapshot,calendar:{rows:[]}},index),null,'no week dates, no split');
 for(const r of [...bought,...moved])for(const k of Object.keys(r))assert.doesNotMatch(k,/grade|verdict|winner|value|score/i);
});
test('Careers add up the loaded seasons, and each position’s scoring is grouped by the rules it was scored under',()=>{
 const top=careerRecords(book,index);assert.deepEqual([top[0].name,top[0].points,top[0].seasons,top[0].best.season],['Aaron Rodgers',3976.6,16,2011]);
 assert.ok(top.every((r,i)=>!i||r.points<=top[i-1].points)&&top.length>=15);assert.ok(careerRecords(book,index,{positions:['PK']}).every(r=>r.pos==='PK'));
 // the eras cover every loaded season once
 assert.deepEqual(ERAS.flatMap(e=>Array.from({length:e.to-e.from+1},(_,i)=>e.from+i)),Object.keys(book.seasons).map(Number));
 const {columns,rows}=positionEras(book,index),at=(pos,i)=>rows.find(r=>r.pos===pos).values[i].toFixed(1);assert.equal(columns.length,ERAS.length);
 assert.deepEqual([at('PN',0),at('PN',1),at('TE',4),at('TE',5),at('DB',2),at('DB',3)],['16.9','9.2','12.8','15.8','7.7','11.2']);
 const each=positionEras(book,index,'top12','season'),now=pos=>each.rows.find(r=>r.pos===pos).values.at(-1).toFixed(2);assert.deepEqual([now('QB'),now('RB'),now('PK')],['25.78','20.76','10.76'],'the December study’s own figures, for positions where no scored zero is involved: the study left those weeks out and the league counts them');
 assert.equal(positionEras({...book,seasons:Object.fromEntries(Object.entries(book.seasons).map(([y,s])=>[y,{...s,players:s.players.slice(0,5)}]))},{...index},'36').rows[0].values[0],null,'too few players is not a figure');
});
test('A second column settles equal values, and unknown values stay last in both',()=>{
 const line=(id,ppg,top12)=>({p:{id,name:'N'+id,ppg},top12}),rows=[line('1',10,2),line('2',10,5),line('3',12,0),line('4',null,9),line('5',10,null)],ids=s=>sortLines(rows,s).map(r=>r.p.id).join('');
 assert.equal(ids({key:'ppg',dir:'desc',then:{key:'top12',dir:'desc'}}),'32154');assert.equal(ids({key:'ppg',dir:'desc',then:{key:'top12',dir:'asc'}}),'31254');assert.equal(ids({key:'ppg',dir:'desc'}),'31254');
});
test('Percentile is the share of the group with that figure or less, as the scoring report defines it',()=>{
 assert.deepEqual(percentiles([4,1,2,2,null]),[100,25,75,75,null]);assert.deepEqual(percentiles([]),[]);assert.deepEqual(percentiles([null]),[null]);
});
test('Football figures a week at a time: no game is absent, a game with none is a zero, and a past season has none',()=>{
 const book=withChances({season:2026,fields:{RB:['rush_att','targets']},groups:['RB'],seasons:{2026:{through:4,players:[[7,[[1,'DET',12,3],[3,'DET',9]]]]},2025:{regular:14,players:[]}}},{teams:['DET','GB']}),index={season:2026,byId:new Map([['7',{id:'7',pos:'RB',weeks:[15,null,9,0]}]])},at=w=>boxTotals(book,index,w,w).byId.get('7');
 assert.deepEqual(at(1).totals,{rush_att:12,targets:3,share_targets:10,share_rush_att:48});assert.equal(at(2),undefined);assert.equal(at(3).totals.targets,0);assert.deepEqual([at(4).totals.targets,at(4).games,at(4).lines],[0,1,0]);assert.equal(boxTotals(book,{...index,season:2025},3,3),null);
});
test('Statistics: a guarantee MFL rounded to the nearest hundred is given exactly, and one on a small contract as recorded',()=>{
 assert.deepEqual(recordedGuarantee({tcv:51000,recordedGuarantee:38300}),{amount:38250,share:true});
 assert.deepEqual(recordedGuarantee({tcv:3000,recordedGuarantee:2000}),{amount:2000,share:false});
 assert.equal(recordedGuarantee({tcv:2000,recordedGuarantee:null}),null);assert.equal(recordedGuarantee(null),null);
 // every larger contract in the saved copy that records a guarantee records 75%
 const large=playerIndex(readPinnedProjection(APP)).players.filter(p=>p.franchiseId&&p.contract?.tcv>4000&&p.contract.recordedGuarantee!==null&&p.contract.recordedGuarantee!==undefined);
 assert.ok(large.length>200);assert.deepEqual(large.filter(p=>!recordedGuarantee(p.contract).share).map(p=>p.name),[]);
});
