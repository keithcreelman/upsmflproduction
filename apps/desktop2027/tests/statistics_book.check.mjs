// The Statistics section's saved copy and what it works out from it. Expected answers come from three places outside this code: a small made-up season worked out by
// hand, the raw weekly files the copy was built from (summed separately), and one public answer of today's site about points given up (Dec 24, 2026).
import {withChances} from './lib/chances.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';
import {readStatistics,statisticsModule} from '../scripts/lib/statistics_snapshot.mjs';
import {playerIndex,indexForWeeks,withMinimum} from '../src/data/player_index.js';
import {STATISTICS_TEXT} from '../src/data/statistics_book.js';
import {moneyFor,mergePoints,MONEY_MEASURES,ranks,bookSeasons,pastIndex,boxTotals,statColumns,statReader,opportunities,againstWeeks,pointsAgainst,againstGames,scheduleFor,paceRows,draftRows,weekRecords,seasonRecords,valueRows,statisticsBook} from '../src/data/statistics_model.js';
import {APP} from './lib/files.mjs';
import {execFileSync} from 'node:child_process';
import {REGISTER_PIN} from '../scripts/lib/ownership_register.mjs';
const real=readStatistics(APP),index=playerIndex(readPinnedProjection(APP)),positionOf=id=>index.byId.get(id)?.pos,named=n=>index.players.find(p=>p.name===n);
const near=(a,b,at)=>assert.ok(Math.abs(a-b)<0.051,`${at}: ${a} is not ${b}`);

// Two teams, AAA and BBB, and CCC. 2026 has 3 weeks played of 4 (regular season 2). WR 1 plays for AAA, WR 2 for BBB. Groups: WR only.
const book=withChances({schema:1,first:2025,season:2026,groups:['WR'],fields:{WR:['targets','rec','rec_yds']},names:{1:'One Player',2:'Two Player',3:'Gone Player'},
 seasons:{2026:{regular:2,end:4,through:3,players:[[1,[[1,'AAA',8,5,70],[2,'AAA',4]]],[2,[[1,'BBB',10,10,100],[3,'BBB',2,1,9]]]],
   // points given up to WR in each week: [games, WR]
   allowed:{AAA:[[1,20],[0,0],[1,4]],BBB:[[1,12],[1,8],[0,0]],CCC:[[0,0],[1,30],[1,6]]},
   pace:[[1,'AAA','BBB',60,30],[1,'BBB','AAA',70,42],[2,'AAA','CCC',50,20],[2,'CCC','AAA',64,32]],
   games:[[1,'AAA','BBB',10,7],[2,'CCC','BBB',3,6],[3,'CCC','AAA',3,6],[4,'BBB','AAA']]},
  2025:{regular:3,end:4,through:4,players:[[1,0,'AAA',[10,null,14,9],[2,12,8,90]],[3,0,'CCC',[10,20,30],[3,30]],[4,0,null,[5],0]],allowed:{AAA:[[3,60],[1,10]],BBB:[[2,50],[1,40]]},pace:[['AAA',2,120,60],['AAA',2,100,40],['BBB',2,110,66],['BBB',2,130,65]],foes:{AAA:['BBB',null,'BBB'],BBB:['AAA',null,'AAA']}}},
 adp:{2025:{drafts:50,period:'AUG1',rows:[[3,4.5,50,1,9],[1,2.5,48,1,7],[9,8,20,3,30]]}},records:{weeks:[],seasons:[]},teams:{}},{teams:['AAA','BBB','CCC']});
const now={season:2026,byId:new Map([['1',{id:'1',name:'One Player',pos:'WR',franchiseId:'0001'}]]),players:[]};

test('saved copy: ranks share places, and an unknown value has none',()=>{
 assert.deepEqual(ranks([5,9,null,9,1]),[{rank:3,of:4},{rank:1,of:4},null,{rank:1,of:4},{rank:4,of:4}]);
});
test('past season: totals stop at that season’s own regular season, and a missing week is not a zero',()=>{
 const p=pastIndex(book,2025,now),one=p.byId.get('1'),gone=p.byId.get('3');
 assert.deepEqual([one.points,one.games,one.ppg],[24,2,12],'10 and 14; Week 4 is a playoff week');
 assert.deepEqual([gone.points,gone.pointsRank,gone.ppgRank],[60,{rank:1,of:3},{rank:1,of:2}]);
 assert.equal(p.byId.get('4').ppgRank,null,'one game of three is under the minimum of two');
 assert.deepEqual([one.franchiseId,gone.franchiseId,gone.known],['0001',null,false]);
 assert.equal(one.weeks[1],null);assert.equal(one.contract,null);
 assert.equal(pastIndex(book,2026,now),null);assert.equal(pastIndex(book,2010,now),null);
 const late=indexForWeeks(p,4,4);assert.equal(late.byId?.get?.('1')?.points??late.players.find(x=>x.id==='1').points,9);
});
// MFL's scores for the made-up season: 1 was scored all three weeks, the last 0.0 with no box score; 2 had no score in Week 2.
const scored=(season,rows)=>({season,byId:new Map(rows.map(([id,...weeks])=>[id,{id,pos:'WR',weeks}]))}),played=scored(2026,[['1',12,4,0],['2',20,null,3]]),earlier=pastIndex(book,2025,now);
test('football stats: weeks add up, a week with no MFL score isn’t a game, and past seasons don’t guess at part of a season',()=>{
 const both=boxTotals(book,played,1,2),totals={targets:12,rec:5,rec_yds:70};
 assert.deepEqual(both.byId.get('1'),{lines:2,games:2,zero:0,missing:0,unscored:0,team:'AAA',totals:{...totals,share_targets:20},counted:{...totals,share_targets:20},chances:{targets:{his:12,team:60,share:20}},cover:null},'12 of his team’s 60: a share stands beside his sums');
 assert.deepEqual(both.byId.get('2').totals,{targets:10,rec:10,rec_yds:100,share_targets:100/3});
 assert.equal(boxTotals(book,played,2,2).byId.has('2'),false);
 assert.equal(boxTotals(book,played,4,4),null);
 assert.deepEqual([boxTotals(book,played,2,4).through,boxTotals(book,played,2,4).weeks],[3,2]);
 const old=boxTotals(book,earlier,1,3);assert.deepEqual(old.byId.get('3').totals,{targets:30,rec:0,rec_yds:0},'zeros left off the end of a line are zeros');assert.deepEqual([old.byId.has('4'),old.missing.get('4')],[false,1],'points and no box score: his statistics are missing');
 assert.equal(boxTotals(book,earlier,1,2),null);assert.equal(boxTotals(book,earlier,1,4),null);
});
test('football stats: per-game figures divide by weeks with an MFL score, and their ranks need half the weeks',()=>{
 const box=boxTotals(book,played,1,3),key=statColumns(['WR'],book).find(c=>c.label==='Targets').key,total=statReader({box,positionOf:()=>'WR'}),game=statReader({box,each:'game',positionOf:()=>'WR'});
 assert.deepEqual([total.value('1',key),total.value('2',key)],[12,12]);
 assert.deepEqual([game.value('1',key),game.value('2',key)],[4,6],'the same 12 targets, over three scored weeks and over two');
 assert.equal(total.rank('1',key).rank,1);assert.equal(total.rank('2',key).rank,1);assert.deepEqual([game.rank('1',key).rank,game.rank('2',key).rank],[2,1]);
 assert.equal(total.value('77',key),null);assert.equal(total.rank('77',key),null);
 const one=boxTotals(book,played,1,3),fifty={targets:50,rec:1,rec_yds:1};one.byId.set('5',{...one.byId.get('1'),lines:1,games:1,team:'CCC',totals:fifty,counted:fifty});
 const r=statReader({box:one,each:'game',positionOf:()=>'WR'});assert.equal(r.value('5',key),50);assert.equal(r.rank('5',key),null);assert.equal(r.rank('2',key).rank,1,'a player under the minimum doesn’t push anyone down');
});
test('another minimum moves the PPG ranks and nothing else, and the app’s own index is left as it was',()=>{
 const p=pastIndex(book,2025,now),three=withMinimum(p,3),one=withMinimum(p,1);assert.equal(withMinimum(p,2),p,'the usual one is the index itself');
 assert.deepEqual([p.byId.get('1').ppgRank,three.byId.get('1').ppgRank,three.byId.get('3').ppgRank],[{rank:2,of:2},null,{rank:1,of:1}]);assert.deepEqual([one.byId.get('4').ppgRank.of,three.ppgMinimum,three.usualMinimum],[3,3,2]);
 for(const q of p.players){const t=three.byId.get(q.id);assert.deepEqual([t.points,t.games,t.ppg,t.pointsRank,t.weeks],[q.points,q.games,q.ppg,q.pointsRank,q.weeks]);}assert.equal(p.byId.get('4').ppgRank,null);assert.equal(p.usualMinimum,undefined);
 const box=boxTotals(book,played,1,3),key=statColumns(['WR'],book).find(c=>c.label==='Targets').key,r=statReader({box,each:'game',positionOf:()=>'WR',least:3});assert.equal(r.rank('2',key),null,'two games, three asked for');assert.equal(r.rank('1',key).rank,1);assert.equal(r.value('2',key),6,'his figure stays');
});
test('opportunities: what counts for each position, and nothing for defenders',()=>{
 const t={pass_att:30,rush_att:5,targets:7,fg_att:2,xp_att:3,punts:6};
 assert.deepEqual(['QB','RB','WR','TE','PK','PN','DL','LB','DB'].map(p=>opportunities(p,t)),[35,12,12,12,5,6,null,null,null]);
 assert.equal(opportunities('RB',{rush_att:5}),null,'an unknown part makes the sum unknown');
});
test('points given up: chosen weeks, per game, and games on a bye don’t count',()=>{
 const by=k=>Object.fromEntries(pointsAgainst(book,2026,k).map(r=>[r.team,[r.games,r.by.WR.total,r.by.WR.perGame,r.by.WR.rank?.rank??null]]));
 assert.deepEqual(by('regular'),{AAA:[1,20,20,2],BBB:[2,20,10,3],CCC:[1,30,30,1]});
 assert.deepEqual(by('playoffs'),{AAA:[1,4,4,2],BBB:[0,0,null,null],CCC:[1,6,6,1]});
 assert.deepEqual(by('all'),{AAA:[2,24,12,2],BBB:[2,20,10,3],CCC:[2,36,18,1]});
 assert.equal(pointsAgainst(book,2026,'last4'),null,'three weeks played');
 assert.deepEqual(pointsAgainst(book,2025,'all').map(r=>r.by.WR.perGame),[17.5,30]);
 assert.deepEqual(againstWeeks(book,2025,'playoffs'),{from:4,to:4});
});
test('schedule: games ahead carry what the opponent has given up, finished games carry only that day',()=>{
 const s=scheduleFor(book,'WR',3),row=t=>s.rows.find(r=>r.team===t);
 assert.deepEqual([s.left,s.played],[[4],[1,2,3]]);
 assert.deepEqual(row('AAA').games[1],{opponent:'BBB',home:false,done:true,points:12,allows:null});
 assert.deepEqual([row('AAA').games[4].opponent,row('AAA').games[4].home,row('AAA').games[4].points,row('AAA').games[4].allows.perGame],['BBB',true,null,10]);
 assert.equal(row('AAA').games[2],undefined,'a bye');
 assert.deepEqual([row('BBB').ahead.average,row('BBB').ahead.rank.rank,row('AAA').ahead.rank.rank,row('CCC').ahead],[20,1,2,{games:0,average:null,rank:null}]);
 const later=scheduleFor(book,'WR',4);assert.deepEqual([later.left,later.rows.find(r=>r.team==='AAA').games[4].done],[[],false],'played, but its figures aren’t in the copy');
});
test('pace: plays a game, share of passes, and the average of the teams faced',()=>{
 const r=Object.fromEntries(paceRows(book,2026).map(x=>[x.team,x]));
 assert.deepEqual([r.AAA.run.plays,r.AAA.faced.plays,r.AAA.opponents],[55,67,67]);near(r.AAA.run.passShare,100*50/110,'pass share');
 assert.deepEqual([r.BBB.runRank.rank,r.CCC.runRank.rank,r.AAA.runRank.rank],[1,2,3]);
 const old=Object.fromEntries(paceRows(book,2025).map(x=>[x.team,x]));assert.deepEqual([old.AAA.run.plays,old.AAA.faced.plays,old.AAA.opponents],[60,50,55]);
 assert.equal(paceRows(book,2025,'all'),null);
});
test('draft positions: place at the position against the finish, and nobody finishes who never scored',()=>{
 const d=draftRows(book,2025,pastIndex(book,2025,now));
 assert.deepEqual(d.rows.map(r=>[r.id,r.overall,r.place,r.finish?.rank??null,r.gap]),[['1',1,1,2,-1],['3',2,2,1,1],['9',3,null,null,null]]);
});

test('real copy: this season’s football stats equal the raw weekly files, summed apart from this code',()=>{
 const box=boxTotals(real,index,1,14),of=n=>box.byId.get(named(n).id);
 const gibbs=of('Jahmyr Gibbs'),lamb=of('CeeDee Lamb'),mahomes=of('Patrick Mahomes');
 assert.deepEqual([gibbs.lines,gibbs.totals.rush_att,gibbs.totals.rush_yds,gibbs.totals.targets,gibbs.totals.rec_yds],[12,260,1337,68,542]);
 assert.deepEqual([lamb.lines,lamb.totals.targets,lamb.totals.rec_yds],[13,152,1341]);
 assert.deepEqual([mahomes.lines,mahomes.totals.pass_att,mahomes.totals.pass_yds,mahomes.totals.pass_tds],[13,443,3441,24]);
});
test('real copy: points given up agree with today’s site for the same weeks',()=>{
 const dal=pointsAgainst(real,2026,'regular').find(r=>r.team==='DAL');
 assert.equal(dal.games,13);for(const [pos,total] of [['QB',336.5],['RB',375.9],['WR',569.4],['TE',200],['DL',400.5]])near(dal.by[pos].total,total,'DAL '+pos);
});
test('real copy: every score is given up by exactly one team, and every game has two sides',()=>{
 for(const pos of real.groups){
  const scored=index.players.filter(p=>p.pos===pos).reduce((n,p)=>n+p.weeks.slice(0,14).reduce((a,b)=>a+(b??0),0),0),given=pointsAgainst(real,2026,'regular').reduce((n,r)=>n+r.by[pos].total,0);
  assert.ok(Math.abs(scored-given)<=30,pos+': '+scored+' scored, '+given+' given up');   // the few scores with no game to put them in: How it works says so
 }
 for(const y of bookSeasons(real)){const s=real.seasons[y];assert.equal(Object.keys(s.allowed).length,32,String(y));}
 for(let w=1;w<=17;w++){const teams=real.seasons[2026].games.filter(g=>g[0]===w).flatMap(g=>[g[1],g[2]]);assert.equal(new Set(teams).size,teams.length,'Week '+w);assert.ok(teams.length>=26&&teams.length<=32);}
});
test('real copy: a team’s games one by one add up to its season, and name the players who faced it',()=>{
 for(const [team,pos] of [['DAL','QB'],['BAL','WR'],['CHI','LB']]){const games=againstGames(real,index,team,pos).filter(g=>g.week<=14);
  assert.equal(games.length,13);near(games.reduce((n,g)=>n+g.total,0),pointsAgainst(real,2026,'regular').find(r=>r.team===team).by[pos].total,team+' '+pos);
  for(const g of games)near(g.players.reduce((n,x)=>n+x.points,0),g.total,team+' '+pos+' Week '+g.week);}
});
test('real copy: records name the team of that season and the team its owner has today, sorted, with ties kept',()=>{
 const weeks=weekRecords(real,index),seasons=seasonRecords(real,index);
 for(const list of [weeks,seasons])assert.ok(list.length>=15&&list.every((r,i)=>!i||list[i-1].points>=r.points));
 for(const r of weeks){if(!r.held)continue;const [team,today]=real.teams[r.season][r.held.franchiseId];assert.deepEqual([r.held.team,r.held.now],[team,today&&real.teams[real.season][today][0]]);}
 assert.ok(weekRecords(real,index,{playoffs:true}).every(r=>r.week>(r.season>=2021?14:13)));assert.ok(weeks.every(r=>r.week<=(r.season>=2021?14:13)));
 assert.ok(weekRecords(real,index,{positions:['PK']}).every(r=>r.pos==='PK'));
 // the team names of a past season are that season's: one franchise id has had more than one name and owner since 2011
 assert.ok(Object.keys(real.teams[2026]).some(id=>new Set(Object.values(real.teams).map(t=>t[id][1])).size>1&&new Set(Object.values(real.teams).map(t=>t[id][0])).size>1));
});
test('real copy: past seasons rank everyone who scored, 13 weeks through 2020 and 14 since',()=>{
 for(const [y,end] of [[2011,13],[2020,13],[2021,14],[2025,14]]){const p=pastIndex(real,y,index);assert.equal(p.regularThrough,end);
  for(const pos of ['QB','LB']){const all=p.players.filter(x=>x.pos===pos&&x.points!==null);assert.equal(all[0].pointsRank.of,all.length);assert.equal(all.filter(x=>x.pointsRank.rank===1).length>=1,true);}}
});
test('salary beside points: rostered players with the minimum games, and points per $1,000 from the two facts',()=>{
 const v=valueRows(index,['WR']);assert.ok(v.rows.length>50&&v.rows.every(r=>r.p.franchiseId&&r.p.games>=7));
 const lamb=v.rows.find(r=>r.p.name==='CeeDee Lamb');near(lamb.perThousand,323.1/64,'points per $1,000');
 const s=v.rows.map(r=>r.salary).sort((a,b)=>a-b);assert.equal(v.salary,s[(s.length-1)/2]??(s[s.length/2-1]+s[s.length/2])/2);
});
test('one money measure at a time: each has its own meaning, and what isn’t recorded leaves the player out',()=>{
 const c={currentSalary:22000,aavSegments:[18000],salarySchedule:[22000,30000,null],remainingYears:2},p=(rosterStatus,contract=c)=>({rosterStatus,contract}),of=(m,x)=>moneyFor(x,m,50);
 assert.deepEqual(['salary','counted','average','remaining'].map(m=>of(m,p('INJURED_RESERVE'))),[22000,11000,18000,52000]);
 assert.equal(of('counted',p('TAXI_SQUAD')),0);assert.equal(of('counted',p('ROSTER')),22000);assert.equal(moneyFor(p('INJURED_RESERVE'),'counted',null),null,'without the league’s own share there is no figure');
 assert.equal(of('remaining',p('ROSTER',{...c,salarySchedule:[22000,null]})),null,'a missing year is never $0');assert.equal(of('salary',{contract:null}),null);
 assert.deepEqual(MONEY_MEASURES.map(m=>m[0]),['salary','counted','average','remaining']);
});
test('dots closer than six points become one, the owner’s players never do, and nothing is moved',()=>{
 const at=(id,x,y)=>({row:{id},x,y}),got=mergePoints([at('a',10,10),at('b',13,12),at('me',11,11),at('c',30,30)],6,r=>r.id==='me');
 assert.deepEqual(got.map(s=>[s.x,s.y,s.list.map(r=>r.id).join('')]),[[10,10,'ab'],[11,11,'me'],[30,30,'c']]);
});
test('the saved copy stays out of the source: null in the app, and only the private build writes it',()=>{
 assert.equal(STATISTICS_TEXT,null);assert.equal(statisticsBook(),null);
 assert.match(statisticsModule(book),/^\/\/|^export const STATISTICS_TEXT = /m);
 const held=JSON.stringify([real.fields,Object.keys(real),Object.values(real.seasons).map(x=>Object.keys(x))]);assert.doesNotMatch(held,/snap|spread|moneyline|over_under|epa|ngs|pff/i,'nothing from a source still being checked');
});
test('real copy: no past or present owner is named anywhere in it',()=>{
 const register=JSON.parse(execFileSync('git',['cat-file','blob',REGISTER_PIN.blob],{cwd:APP,maxBuffer:1<<24})),people=[...new Set(register.rows.map(r=>r.owner))],text=statisticsModule(real).toLowerCase();
 assert.ok(people.length>12);assert.deepEqual(people.filter(n=>text.includes(n.toLowerCase())),[]);
 // an owner who has left is said to have left, and a season whose owner is still here points at that owner's team today
 const values=Object.values(real.teams).flatMap(t=>Object.values(t).map(x=>x[1]));assert.ok(values.includes(null));assert.ok(values.every(v=>v===null||/^00(0[1-9]|1[0-2])$/.test(v)));
});
