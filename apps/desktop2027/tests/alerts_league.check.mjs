// Alerts from league data: required actions are counted, updates never are, and a check that couldn't run never reads as clear.
import test from 'node:test';
import assert from 'node:assert/strict';
import {leagueAlerts,leagueCount,STARTERS} from '../src/data/alerts_league.js';
import {sectionHref} from '../src/components/kit/kit.js';
const ME='0008',ids=Array.from({length:12},(_,i)=>String(i+1).padStart(4,'0'));
const league=({active=30,starters=STARTERS,calendar=[],over={}}={})=>({season:2026,throughWeek:14,snapshotDate:'2026-12-22',rows:ids.map(franchiseId=>({franchiseId})),matchups:[],
 postseason:{currentWeek:16,completed:[],upcoming:[]},rosters:{week:16,rows:Array.from({length:active},(_,i)=>({playerId:String(i+1),franchiseId:ME,rosterStatus:'ROSTER',name:'Player '+(i+1),position:'WR',nflTeam:'BUF'}))},
 calendar:{snapshotDate:'2026-12-22',rows:calendar},live:{teams:1},notUpdated:{},
 liveLineups:{week:16,readAt:1,rows:[{franchiseId:ME,starters:Array.from({length:starters},(_,i)=>String(i+1))}]},...over});
const state=(v,key)=>v.checks.find(c=>c.key===key).state;
test('a full lineup and a legal roster: nothing required, and every check says it ran',()=>{
 const v=leagueAlerts(league(),ME);assert.deepEqual([v.required,v.failed,v.clear],[[],[],true]);assert.ok(v.checks.every(c=>c.state==='ran'));
 assert.deepEqual(leagueCount(v),{state:'none',n:0,label:'Alerts, no actions required'});
});
test('empty spots and roster size are required and counted, at the exact limits',()=>{
 const short=leagueAlerts(league({starters:16}),ME);assert.equal(short.required[0].title,'2 empty lineup spots in Week 16');assert.equal(short.clear,false);assert.deepEqual(leagueCount(short),{state:'count',n:1,show:'1',label:'Alerts, 1 action required'});
 for(const [active,title] of [[30,null],[31,'1 player over the active roster limit'],[27,null],[26,'1 player short on your active roster']])assert.equal(leagueAlerts(league({active}),ME).required[0]?.title??null,title,String(active));
 assert.equal('#/'+leagueAlerts(league({active:31}),ME).required[0].link[1],sectionHref('front-office','Roster & Contracts'));
});
test('a lineup or roster that wasn’t read just now is a failed check, never clear',()=>{
 for(const over of [{live:undefined},{liveLineups:{week:16,rows:[]}},{liveLineups:{week:15,rows:[{franchiseId:ME,starters:['1']}]}},{notUpdated:{lineups:'not read'}}]){
  const v=leagueAlerts(league({over}),ME);assert.equal(state(v,'lineup'),'failed');assert.equal(v.clear,false);assert.equal(leagueCount(v).state,'unchecked');assert.match(leagueCount(v).label,/couldn’t run$/);assert.ok(!v.required.some(a=>/lineup/.test(a.key)));
 }
 const v=leagueAlerts(league({active:31,over:{notUpdated:{teams:'not read'}}}),ME);assert.equal(state(v,'roster'),'failed');assert.deepEqual(v.required,[]);
 assert.equal(state(leagueAlerts(league({over:{calendar:undefined}}),ME),'deadlines'),'failed');
});
test('once the season is final the weekly checks no longer apply, and that isn’t a failure',()=>{
 const s=league({active:35,starters:3});s.postseason={currentWeek:17,finalThrough:17,completed:[],upcoming:[]};
 const v=leagueAlerts(s,ME);assert.deepEqual([state(v,'lineup'),state(v,'roster')],['off','off']);assert.deepEqual([v.required,v.failed],[[],[]]);
});
test('a set date, or one expected by league rule and marked so, is listed within a week; it is never counted',()=>{
 const row=(key,start,basis='set')=>({season:2027,key,basis,start,end:null,time:null});
 const v=leagueAlerts(league({calendar:[row('tagDeadline','2026-12-29'),row('contractDeadline','2026-12-30'),row('mymDeadline','2026-12-24','rule'),row('extensionDeadline',null,'unset'),row('tradeDeadline','2026-12-21'),row('rookieDraft','2026-12-23')]}),ME);
 assert.deepEqual(v.deadlines.map(d=>[d.key,d.left,d.expected]).sort(),[['mymDeadline:2026-12-24',2,true],['tagDeadline:2026-12-29',7,false]]);assert.deepEqual(v.required,[]);assert.equal(leagueCount(v).n,0);
});
test('nobody signed in: no count at all',()=>assert.deepEqual(leagueCount(null),{state:'none',n:0,label:'Alerts'}));
