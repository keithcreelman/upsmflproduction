// Above or below MFL's projection from before kickoff, and the words for starters without a projection. Every row is made up here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {pregameOf,overProjection} from '../src/data/pregame.js';
import {kindsText,leftOutText} from '../src/components/game_day/week_model.js';
const kickoff=1000000,row=(playerId,points,readAt=kickoff-1)=>({playerId,points,readAt,kickoff}),kept=rows=>pregameOf({pregameProjections:[{week:15,rows}]},15);
test('nothing kept is said as nothing kept, never as a projection of 0',()=>{
 assert.equal(pregameOf({},15),null);assert.equal(pregameOf({pregameProjections:[{week:14,rows:[row('1',5)]}]},15),null,'another week’s');assert.equal(kept([]),null);
 assert.equal(overProjection({id:'1',points:12,state:'final'},null),null);assert.equal(overProjection({id:'2',points:12,state:'final'},kept([row('1',5)])),null,'a player nobody projected');
});
test('a projection read at or after kickoff, or without a time, doesn’t count',()=>{
 assert.equal(kept([row('1',5,kickoff),row('2',5,kickoff+1),row('3',5,null),{playerId:'4',points:5,readAt:1,kickoff:null},row('5',null)]),null);
 assert.deepEqual([...kept([row('1',5,kickoff),row('2',0)])],[['2',0]],'a projection of 0 is a projection');
});
test('only a finished score is above or below, to a tenth',()=>{
 const k=kept([row('1',12.14)]);
 assert.deepEqual(overProjection({id:'1',points:16.3,state:'final'},k),{d:4.2,projected:12.14});assert.equal(overProjection({id:'1',points:0,state:'over'},k).d,-12.1);assert.equal(overProjection({id:'1',points:12.1,state:'final'},k).d,0);
 for(const state of ['playing','notStarted','unknown','ended','noGame'])assert.equal(overProjection({id:'1',points:16.3,state},k),null,state);assert.equal(overProjection({id:'1',points:null,state:'final'},k),null);
});
test('starters without a projection are named by kind: kickers, punters and defenders as groups',()=>{
 assert.equal(kindsText(['LB','PK','DB','DL']),'1 kicker, 3 defenders');assert.equal(kindsText(['PN','PN','RB']),'2 punters, 1 RB');
 const f={unprojected:['1','2'],unprojectedAt:['PN','DB'],unknown:[],out:[],bye:[]};assert.equal(leftOutText(f),'2 starters have no projection (1 punter, 1 defender)');
});
