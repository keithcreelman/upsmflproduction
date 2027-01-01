// Whether a player's NFL team had a game in a finished week. His team today isn't proof: he may have been on another one. Made-up players and a made-up schedule.
import test from 'node:test';
import assert from 'node:assert/strict';
import {hadGame} from '../src/components/game_day/that_week.js';
import {hindsight} from '../src/live/lineup_rules.js';
// Buffalo is off in Week 7, Denver in Week 9, Miami in Week 7; everyone else plays every week
const OFF={BUF:7,DEN:9,MIA:7,DAL:11},schedule={byTeam:Object.fromEntries(Object.entries(OFF).map(([t,w])=>[t,Array.from({length:18},(_,i)=>({week:i+1})).filter(g=>g.week!==w)]))};
const box=(...weeks)=>({through:14,weeks:weeks.map(([week,team])=>({week,box:team?{team}:null}))}),said=(week,b,now,more={})=>hadGame({week,box:b,now,schedule,...more});
test('a player who changed NFL teams midseason: the bye is the one of the team he was on that week',()=>{
 // Buffalo through Week 8, then Denver. Today he is a Bronco, and the Broncos' bye was Week 9
 const moved=box([5,'BUF'],[6,'BUF'],[8,'BUF'],[10,'DEN'],[12,'DEN']);
 assert.equal(said(7,moved,'DEN'),false,'off with Buffalo, though Denver played');
 assert.equal(said(11,moved,'DEN'),true,'hurt with Denver, who played');
 // the other way round: his team today was off in a week he can't have been on a bye
 assert.equal(said(7,box([5,'DEN'],[6,'DEN'],[8,'DEN'],[10,'BUF']),'BUF'),true,'Buffalo was off, but he was in Denver, who played');
 // he moved between two games: Buffalo played in Week 9, Denver was off, and nobody here knows which he was on
 assert.equal(said(9,moved,'DEN'),null);
 // both teams were off, or both played: either way the answer is the same
 assert.equal(said(7,box([6,'BUF'],[8,'MIA']),'MIA'),false);assert.equal(said(10,box([8,'BUF'],[11,'DEN']),'DEN'),true);
});
test('a score or statistics that week mean he played, whatever any team’s bye says',()=>{
 assert.equal(said(7,null,'BUF',{score:0}),true);assert.equal(said(7,null,'BUF',{score:-1.5}),true);assert.equal(said(7,box([7,'DEN']),'BUF'),true);assert.equal(said(7,box([7,null]),'BUF'),null,'a week with nothing in it proves nothing');
});
test('what can’t be settled stays unknown',()=>{
 assert.equal(said(7,null,'BUF'),null,'his statistics weren’t read');assert.equal(said(7,box(),'BUF'),null,'he never played');assert.equal(said(7,box([10,'BUF']),'BUF'),null,'nothing says where he was before');
 assert.equal(said(7,box([5,'BUF']),'DEN'),null,'he hasn’t played since, and he is somewhere else now');assert.equal(said(7,box([5,'BUF']),'FA'),null);assert.equal(said(7,box([5,'BUF']),null),null);assert.equal(said(7,box([5,'BUF']),'BUF'),false,'the same team before and today');
 assert.equal(hadGame({week:7,box:box([5,'BUF'],[8,'BUF']),now:'BUF'}),null,'no schedule and no byes');assert.equal(said(7,box([5,'XYZ'],[8,'XYZ']),'XYZ'),null,'a team the schedule doesn’t have');
 // the league's list of byes stands in when the schedule wasn't read
 assert.equal(hadGame({week:7,box:box([5,'BUF'],[8,'BUF']),byes:OFF}),false);assert.equal(hadGame({week:8,box:box([5,'DEN'],[9,'DEN']),byes:OFF}),true);
});
test('hindsight takes that answer over the bye of today’s team, and names whoever it can’t settle',()=>{
 // a full lineup whose kicker scored below zero, and another kicker on the bench without a score
 const POS=['QB','RB','RB','WR','WR','TE','RB','WR','QB','PK','PN','DL','DL','LB','LB','DB','DB','DL'],row=(more)=>hindsight({season:2026,week:7,final:true,source:'weekly_results',roster:[...POS.map((pos,i)=>({id:String(i),pos,points:pos==='PK'?-2:10,starter:true})),{id:'k2',pos:'PK',points:null,starter:false,bye:7,...more}]});
 // 17 starters at 10 points; the best lineup keeps the kicker at -2 when the other had no game, and is 2 better with one who played and has no score
 assert.equal(row({hadGame:false}).best.total,168);const on=row({hadGame:true});assert.equal(on.best.total,170);assert.deepEqual(on.onBye,[]);
 const open=row({hadGame:null});assert.deepEqual([open.ok,open.code,open.unsure],[false,'bye_unknown',['k2']]);
 assert.equal(row({}).best.total,168,'without it, the bye given decides as before');
 // the same points either way, but whether a spot could be filled depends on him: he is named too
 const short=hindsight({season:2026,week:7,final:true,source:'weekly_results',roster:[...POS.map((pos,i)=>({id:String(i),pos,points:10,starter:true})).filter(p=>p.pos!=='PK'),{id:'k2',pos:'PK',points:null,starter:false,hadGame:null}]});
 assert.deepEqual([short.ok,short.unsure,short.empty],[true,['k2'],1]);
});
