// The commissioner's three groups of nomination days: from the 2026 record, and the rules one at a time.
import test from 'node:test';
import assert from 'node:assert/strict';
import {APP} from './lib/files.mjs';
import {readRooms} from '../scripts/lib/live_rooms_snapshot.mjs';
import {names} from '../src/live_rooms/replay.js';
import {sortNominationDays,replayNominationDays} from '../src/live_rooms/nomination_days.js';
const ROOMS=readRooms(APP),WHO=names(ROOMS),TEAMS=Array.from({length:12},(_,i)=>String(i+1).padStart(4,'0')),at=(t,more)=>replayNominationDays(ROOMS,{now:Date.parse(t),who:WHO,teams:TEAMS,...more}),brief=l=>l.map(r=>[r.team,r.day,r.made,r.code]);
test('Wednesday, July 29, 2026, 8 PM: the approved three groups. Every closed day is 2 of 2 but one, and today isn’t judged',()=>{
 const x=at('2026-07-30T00:00:00Z');assert.deepEqual(brief(x.potential),[['0012','2026-07-28',0,'back_in']]);assert.deepEqual(brief(x.unresolved),[['0001','2026-07-29',1,'open'],['0003','2026-07-29',1,'open']]);
 for(const d of ['2026-07-25','2026-07-26','2026-07-27'])assert.equal(x.verified.filter(r=>r.day===d&&r.code==='made').length,12,d);assert.equal(x.verified.length+3,60,'each team’s day is in exactly one group');
 for(const r of [...x.potential,...x.unresolved])assert.doesNotMatch(r.why,/violation|fine|\$/i,'no verdict and no amount');
 const night=at('2026-07-29T03:59:00Z');assert.deepEqual(brief(night.unresolved).filter(r=>r[0]==='0012'),[['0012','2026-07-28',0,'open']]);assert.equal(night.potential.length,0,'one minute before midnight nothing is a miss');
 assert.deepEqual(at('2026-07-30T00:00:00Z',{excused:new Map([['0012:2026-07-28','told the league ahead']])}).potential,[]);
});
test('each reason, and what it never does',()=>{
 const T=s=>Date.parse(s)/1000,event={id:'faa',opensAt:Date.parse('2027-07-31T16:00:00Z'),lastNominationDay:'2027-08-02'},N=(team,player,t)=>[T(t),'N',team,player,1000,null],go=(records,now,legal)=>sortNominationDays({event,records,teams:['0001'],now:Date.parse(now),legal:()=>legal}),codes=x=>Object.entries(x).flatMap(([g,l])=>l.map(r=>g+' '+r.day.slice(5)+' '+r.code));
 const two=[N('0001','a','2027-07-31T17:00:00Z'),N('0001','b','2027-07-31T17:01:00Z')];
 assert.deepEqual(codes(go(two,'2027-08-01T05:00:00Z',true)),['verified 07-31 made','unresolved 08-01 open']);
 assert.deepEqual(codes(go([],'2027-08-01T05:00:00Z',true)),['verified 07-31 optional','unresolved 08-01 open']);
 assert.deepEqual(codes(go([],'2027-08-01T05:00:00Z',false)),['potential 07-31 short','unresolved 08-01 open']);
 assert.deepEqual(codes(go([],'2027-08-01T05:00:00Z',null)),['unresolved 07-31 lineup_unknown','unresolved 08-01 open']);
 assert.deepEqual(codes(go([[T('2027-08-01T04:30:00Z'),'B','0001','z',2000,null]],'2027-08-01T05:00:00Z',true)),['potential 07-31 back_in','unresolved 08-01 open']);
 assert.deepEqual(codes(go([...two,N('0001','c','2027-07-31T18:00:00Z')],'2027-07-31T19:00:00Z',true)),['potential 07-31 extra']);
 assert.deepEqual(codes(go([...two,N('0001','c','2027-07-31T18:00:00Z'),N('0002','c','2027-07-31T18:30:00Z')],'2027-07-31T19:00:00Z',true)),['verified 07-31 made'],'one taken back doesn’t count');
 const last=['a','b','c','d'].map((p,i)=>N('0001',p,'2027-08-02T1'+i+':00:00Z'));assert.ok(codes(go(last,'2027-08-20T00:00:00Z',true)).includes('verified 08-02 made'),'the last day has no most');assert.equal(codes(go(last,'2027-08-20T00:00:00Z',true)).length,3,'no day after the last nomination day');
 assert.deepEqual(go([],'2027-07-31T15:00:00Z',true),{verified:[],potential:[],unresolved:[]});assert.equal(sortNominationDays({event:{...event,id:'era'},records:[],teams:['0001'],now:0,legal:()=>null}),null,'nominating in the Expired Rookie Auction is optional');
});
