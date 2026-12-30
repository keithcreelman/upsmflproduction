// What the player page says from the statistics saved with the app, a contract in full, a whole trade, and finding a statistic by name. Made-up rows only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {savedBox,savedPool,savedGames,careerOf,pointsByTeam,playoffsNow} from '../src/data/profile_saved.js';
import {wholeContract,guaranteeYears,changesThisSeason} from '../src/data/contract_facts.js';
import {wholeTrade} from '../src/data/whole_trade.js';
import {findStatistics,askStatistics,takeStatisticsAsk} from '../src/data/statistics_ask.js';
import {viewColumns,statNames} from '../src/data/player_stats.js';
import {returnWords,injuryLine,cutWords,sharesName} from '../src/components/player/sections.js';
import {playerStories} from '../src/components/standings/center_mentions.js';
import {cutCost} from '../src/data/cap_cut.js';

const book={season:2026,fields:{RB:['rush_yds','rush_att','rush_tds']},seasons:{2026:{regular:14,end:17,through:2,players:[['1',[[1,'ATL',80,20,1],[2,'ATL',5]]],['2',[[1,'DAL',60,10]]]],games:[[1,'NEP','SEA',10,13],[2,'SEA','ATL',7,7],[3,'ATL','NEP']]}}};
const index={season:2026,through:2,regularThrough:2,byId:new Map([['1',{id:'1',pos:'RB'}],['2',{id:'2',pos:'RB'}]])},p={id:'1',pos:'RB'};
test('saved weeks: a place past the end of a line is a recorded zero, a week with no line has no box, and an unknown season gives nothing',()=>{
 assert.deepEqual(savedBox(book,index,p),{through:2,weeks:[{week:1,box:{team:'ATL',rush_yds:80,rush_att:20,rush_tds:1}},{week:2,box:{team:'ATL',rush_yds:5,rush_att:0,rush_tds:0}}]});
 assert.equal(savedBox(book,index,{id:'1',pos:'PN'}),null);assert.equal(savedBox(null,index,p),null);assert.equal(savedBox(book,{...index,season:2027},p),null);
 assert.equal(savedPool(book,index,'RB',2).players.find(q=>q.mfl_id==='1').s.rush_yds,85);
});
test('saved games: both teams see the same game from their own side, a tie keeps its score, and a game not played has none',()=>{
 const g=savedGames(book,index).byTeam;
 assert.deepEqual({...g.SEA[0]},{week:1,opponent:'NEP',home:true,kickoff:null,us:13,them:10,final:true});assert.deepEqual([g.NEP[0].us,g.NEP[0].them,g.NEP[0].home],[10,13,false]);
 assert.deepEqual([g.ATL[0].us,g.ATL[0].them,g.ATL[0].final],[7,7,true]);assert.deepEqual([g.ATL[1].us,g.ATL[1].final],[null,false]);
});
test('all seasons together: playoffs apart, best season needs half the weeks, and one season is no total',()=>{
 const rows=[{season:2026,games:10,points:100,weeks:14,playoffs:null},{season:2025,games:2,points:60,weeks:14,playoffs:{games:2,points:30.5}},{season:2024,games:14,points:210,weeks:14,playoffs:null}],all=careerOf(rows);
 assert.deepEqual([all.seasons,all.games,all.points,all.best.season,all.playoffs],[3,26,370,2024,{games:2,points:30.5}]);assert.equal(careerOf(rows.slice(0,1)),null);
 assert.equal(playoffsNow({weeks:[1,2],allWeeks:[1,2]},{regularThrough:2,through:2}),null);
});
test('points for UPS teams: a benched week counts on the roster only, a week off a roster counts for nobody',()=>{
 const got=pointsByTeam({finishes:[{points:10},{points:5.5},{points:null},{points:8},{points:1}],lineups:[{franchiseId:'0001',started:true},{franchiseId:'0001',started:false},{franchiseId:'0001',started:true},null,{franchiseId:'0002',started:true}]});
 assert.deepEqual(got,[{franchiseId:'0001',weeks:3,points:15.5,started:2,inLineup:10},{franchiseId:'0002',weeks:1,points:1,started:1,inLineup:1}]);
});
const deal=(tcv,term,left)=>({playerId:'7',tcv,term,remainingYears:left.length,salarySchedule:[...left,null,null].slice(0,3)});
test('a contract in full: one paid year is worked out, two are known only together, and what doesn’t add up stays unknown',()=>{
 assert.deepEqual(wholeContract(deal(60000,3,[20000,25000]),2026).years,[{season:2025,salary:15000,paid:true},{season:2026,salary:20000,paid:false},{season:2027,salary:25000,paid:false}]);
 const two=wholeContract(deal(60000,3,[25000]),2026);assert.equal(two.paidTogether,35000);assert.deepEqual(two.years.map(y=>y.salary),[null,null,25000]);
 const off=wholeContract(deal(20000,2,[20000]),2026);assert.equal(off.years[0].salary,null);assert.equal(off.fits,false);
});
test('the guarantee by year ends with the whole contract earned, and the week it is earned agrees with the cut rule',()=>{
 const c=deal(70000,2,[14000,56000]),g=guaranteeYears(c,{rule:'guarantee',guaranteed:52500,earned:0},2026,[]);
 assert.deepEqual(g.rows,[{season:2026,salary:14000,earned:14000,left:38500},{season:2027,salary:56000,earned:70000,left:0}]);assert.deepEqual(g.earnedBy,{season:2027,week:12});assert.equal(g.done,false);
 assert.ok(14000+Math.round(11/17*56000)<52500&&14000+Math.round(12/17*56000)>=52500);
 assert.equal(guaranteeYears(c,{rule:'none',guaranteed:0},2026,[]),null);assert.equal(typeof cutCost,'function');
});
test('changes to a contract: newest first, undone ones left out',()=>{
 const rows=[{player:'7',at:2,void:false},{player:'7',at:1,void:true},{player:'8',at:0,void:false}];assert.deepEqual(changesThisSeason('7',rows).map(r=>r.at),[2]);
});
test('a whole trade lists both sides, and anything else is no trade',()=>{
 const log={players:[{playerId:'7',name:'Sample One',position:'RB'}],rows:[{at:9,kind:'trade',franchiseId:'0001',partnerId:'0002',added:['p7'],removed:['m2000','p8'],byCommissioner:false}]};
 const t=wholeTrade(log,'7',{kind:'trade',at:9});assert.deepEqual(t.sides.map(s=>[s.franchiseId,s.got.length]),[['0001',1],['0002',2]]);assert.equal(t.sides[0].got[0].text,'Sample One');assert.match(t.sides[1].got[0].text,/2,000 in traded salary/);assert.equal(t.sides[1].got[1].text,'Name not listed');
 assert.equal(wholeTrade(log,'7',{kind:'freeAgent',at:9}),null);
});
test('a statistic is found by its name, and a request to Statistics is taken once',()=>{
 assert.ok(findStatistics('yards per carry').some(x=>x.label==='Yards per carry'&&x.positions.includes('RB')));assert.deepEqual(findStatistics('zzqq'),[]);assert.deepEqual(findStatistics('y'),[]);
 askStatistics({pos:'RB',query:'Sample'});assert.deepEqual({...takeStatisticsAsk()},{pos:'RB',query:'Sample'});assert.equal(takeStatisticsAsk(),null);
});
test('game log views: defenders have no usage view, a missing figure is not a zero, and punters have no net average',()=>{
 assert.equal(viewColumns('Usage','LB'),null);const tgt=viewColumns('Usage','WR').find(([l])=>l==='Targets')[1];assert.equal(tgt({}),null);assert.equal(tgt({targets:0}),0);
 assert.ok(!statNames("PN").some(x=>/net/i.test(x.label)));
});
test('a return date that has gone by never reads as healthy',()=>{
 const late={status:'Out',detail:'Knee',expectedReturn:'Dec 1, 2026'},says=returnWords(late,'2026-12-20');assert.match(says,/has passed and his return isn’t confirmed/);assert.doesNotMatch(says,/healthy|expected back/i);
 assert.match(injuryLine({injury:{...late,expectedReturn:'Dec 27, 2026'}},'2026-12-20'),/Dec 27, 2026, not confirmed/);
});
test('a cut with no price says which kind of no, and only a confirmed zero is free',()=>{
 const row=(cost,why='Because.')=>({id:'1',franchiseId:'0001',cut:{cost,why}});
 assert.equal(cutWords(row(0),'0001'),'No penalty to cut him today');assert.equal(cutWords({...row(6176),chargeSeason:2027},'0001'),'$6,176 penalty to cut him today, on the 2027 cap');
 for(const none of [row(null),row(undefined),null,{id:'1'}])assert.equal(cutWords(none,'0001'),'Cut penalty not available');
 assert.equal(cutWords(row(null),'0002'),'Cut penalty not available','another team’s player: the league answers owners only');
});
test('a name two players share is never matched to a story, with or without a suffix',()=>{
 const list=[{id:'1',name:'Same, Sam'},{id:'2',name:'Same, Sam'},{id:'3',name:'Junior, Jo Jr.'},{id:'4',name:'Junior, Jo'},{id:'5',name:'Only, Al'},{id:'6',name:'Ivy, Vi'}],index={players:list};
 assert.deepEqual(list.map(p=>sharesName(index,p)),[true,true,true,true,false,false]);
});
test('stories: one line an issue, newest first, only where the whole name is written, and none without the issues’ text',()=>{
 const issue=(id,publishedOn)=>({id,publishedOn,kind:'weekly',week:1}),body=t=>[['p',null,t]];
 const center={issues:[issue('old','2026-09-20'),issue('new','2026-10-20'),issue('other','2026-10-27')]},text={issues:[{id:'old',sections:[{title:'One',body:body('Sam Sample ran for 90.')}]},
  {id:'new',sections:[{title:'First',body:body('SAM SAMPLE again.')},{title:'Second',body:body('Sam Sample once more.')}]},{id:'other',sections:[{title:'Third',body:body('Sam Sampleson and Sam alone.')}]}]};
 assert.deepEqual(playerStories(center,'Sample, Sam',text).map(x=>[x.issue.id,x.section]),[['new','First'],['old','One']]);assert.deepEqual(playerStories(center,'Sample, Sam',null),[]);
});
