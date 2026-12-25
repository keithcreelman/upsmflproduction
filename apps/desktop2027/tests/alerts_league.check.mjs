// Alerts from league data: required actions are counted, updates never are, and a check that couldn't run never reads as clear.
import test from 'node:test';
import assert from 'node:assert/strict';
import {leagueAlerts,leagueCount,STARTERS} from '../src/data/alerts_league.js';
import {sectionHref} from '../src/components/kit/kit.js';
import {gameDayWeek} from './browser/game_day_week.mjs';
import {overlay} from '../src/live/overlay.js';
import {weekModel} from '../src/components/game_day/week_model.js';
import {contextOf,lineupAttention,nextWeekGap} from '../src/components/game_day/lineup_state.js';
const ME='0008',ids=Array.from({length:12},(_,i)=>String(i+1).padStart(4,'0'));
/** The league's own dates for the two seasons, all set. Whether a check applies now comes from these, so a copy without them can't say. */
const dated=(season,key,start,time=null,basis='set')=>({season,key,basis,start,end:null,time});
const DATES=[dated(2026,'freeAgentAuction','2026-07-25'),dated(2026,'contractDeadline','2026-09-06','23:59'),dated(2026,'tradeDeadline','2026-11-25','20:00'),dated(2026,'finals','2026-12-31'),
 dated(2027,'tagDeadline','2027-05-27'),dated(2027,'rookieDraft','2027-05-30'),dated(2027,'expiredRookieAuction','2027-05-31','06:00'),dated(2027,'cutDeadline','2027-07-29','12:00'),dated(2027,'freeAgentAuction','2027-07-31','12:00'),dated(2027,'contractDeadline','2027-09-05'),
 dated(2027,'mymDeadline','2027-09-23'),dated(2027,'extensionDeadline','2027-10-07'),dated(2027,'tradeDeadline','2027-11-23','12:00')];
const NOW=Date.parse('2026-12-22T17:00:00Z');
const league=({active=30,starters=STARTERS,calendar=DATES,over={}}={})=>({season:2026,throughWeek:14,snapshotDate:'2026-12-22',rows:ids.map(franchiseId=>({franchiseId})),matchups:[],
 postseason:{currentWeek:16,completed:[],upcoming:[]},rosters:{week:16,rows:Array.from({length:active},(_,i)=>({playerId:String(i+1),franchiseId:ME,rosterStatus:'ROSTER',name:'Player '+(i+1),position:'WR',nflTeam:'BUF'}))},
 injuries:{snapshotDate:'2026-12-22',rows:[]},calendar:{snapshotDate:'2026-12-22',rows:calendar},live:{teams:NOW},notUpdated:{},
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
const hurt=(...rows)=>({injuries:{snapshotDate:'2026-12-22',rows:rows.map(([playerId,status])=>({playerId,status,detail:'',expectedReturn:null}))}});
// GV1-Q1: Doubtful gets a strong warning, and counts only when a league rule needs a change. No rule needs one until he misses the game (canon G3), so he is never counted.
test('a starter listed Out is required, by name; a doubtful one is a strong warning and never counted; questionable ones and bench players are neither',()=>{
 const v=leagueAlerts(league({over:hurt(['3','Out'],['5','Doubtful'],['7','Questionable'],['25','Out'])}),ME);
 assert.deepEqual(v.required.map(a=>[a.key,a.title,a.text]),[['out:16','1 starter listed out in Week 16','Player 3 (out).']]);assert.deepEqual(v.warnings.map(a=>[a.key,a.title]),[['doubtful:16','1 starter listed doubtful in Week 16']]);assert.match(v.warnings[0].text,/^Player 5\. .*allowed.*violation/);
 const only=leagueAlerts(league({over:hurt(['5','Doubtful'])}),ME);assert.deepEqual([only.required,only.warnings.length,only.clear,leagueCount(only).state],[[],1,true,'none']);assert.equal(v.clear,false);assert.equal(leagueCount(v).n,1);for(const x of [v.required[0],v.warnings[0]])assert.equal('#/'+x.link[1],sectionHref('game-day','Lineup')+'/fix','it goes to the spot that needs fixing');
 // injured reserve is the same as Out; a holdout counts, so he isn't something to fix
 const ir=leagueAlerts(league({over:hurt(['3','IR'],['5','IR-R'],['7','Holdout'])}),ME);assert.deepEqual(ir.required.map(a=>[a.title,a.text]),[['2 starters listed on injured reserve in Week 16','Player 3 (on injured reserve), Player 5 (on injured reserve).']]);
 assert.equal(leagueAlerts(league({over:hurt(['7','Holdout'])}),ME).required.length,0);
 // once his game has started there is nothing left to change
 const games=status=>({week:16,teams:{BUF:{opp:'NEP',isHome:true,kickoff:1000,status}}}),at=t=>leagueAlerts(league({over:hurt(['3','Out'])}),ME,{games:games('scheduled'),now:t}).required.length;assert.deepEqual([at(999000),at(1001000)],[1,0]);
});
test('an injury list that is missing or old is a failed check, never clear',()=>{
 for(const over of [{injuries:undefined},{...hurt(),notUpdated:{injuries:'not read'}}]){const v=leagueAlerts(league({over}),ME);assert.equal(state(v,'injuries'),'failed');assert.equal(v.clear,false);assert.deepEqual(v.required,[]);assert.equal(leagueCount(v).state,'unchecked');}
});
test('Home and Game Day name the same empty spots, byes and starters listed out, at any point of a week',()=>{
 const ready=(data,readAt)=>({state:'ready',data,readAt}),seen=new Set();
 for(const stage of ['before','live','final'])for(const drop of [0,2])for(const onBye of [false,true])for(const word of ['Out','Doubtful','Questionable']){
  const w=gameDayWeek({stage}),team=w.reads.rosters.teams.find(t=>t.id===w.me),hurtOnes=[w.starters[1],w.starters[6],w.starters[12],w.all[20]];
  team.starters=team.starters.slice(0,18-drop);if(onBye)team.starters[7]=w.all[20].id;   // he is on a bye
  const players=Object.fromEntries([...Array.from({length:120},(_,i)=>['x'+i,{}]),...hurtOnes.map(p=>[p.id,{mfl:{status:word}}])]),s=overlay(w.s,{rosters:undefined,liveScores:w.liveRead,games:ready(w.reads.games,w.now),injuries:ready({players},w.now)});
  const snapshot={...s,live:{...s.live,teams:w.now},notUpdated:{},liveLineups:{week:w.week,rows:w.reads.rosters.teams.map(t=>({franchiseId:t.id,starters:t.starters}))}},read={rosters:w.reads.rosters,games:w.reads.games,now:w.now};
  const model=weekModel({snapshot,week:w.week,...read}),page=lineupAttention(model.team(w.me).starterIds,contextOf(model,w.me)),home=leagueAlerts(snapshot,w.me,read);
  // the answer by hand: listed Out or Doubtful, starting, and his game hasn't kicked off
  const waiting=hurtOnes.slice(0,3).filter(p=>team.starters.includes(p.id)&&w.reads.games.teams[p.nflTeam].status==='scheduled'),out=word==='Out'?waiting:[],maybe=word==='Doubtful'?waiting:[],at=[stage,drop,onBye,word].join();
  assert.deepEqual(page.out.map(p=>p.id).sort(),out.map(p=>p.id).sort(),at);assert.deepEqual(page.doubtful.map(p=>p.id).sort(),maybe.map(p=>p.id).sort(),at);assert.deepEqual(home.warnings.map(a=>a.text.split('. ')[0]),maybe.length?[page.doubtful.map(p=>p.name).join(', ')]:[],at);assert.equal(page.empty,drop,at);assert.deepEqual(page.bye.map(p=>p.id),onBye?[w.all[20].id]:[],at);
  const text=k=>home.required.find(a=>a.key===k+':'+w.week);assert.equal(text('out')?.text??null,out.length?page.out.map(p=>p.name+' ('+p.listed+')').join(', ')+'.':null,at);assert.equal(text('lineup')?.title??null,drop?drop+' empty lineup spots in Week '+w.week:null,at);assert.equal(text('bye')?.title??null,onBye?'1 starter on a bye in Week '+w.week:null,at);
  for(const k of ['out','bye','lineup'])if(text(k))seen.add(k);
  // and the same without the page's own reads, from the league data alone, as long as nobody's kickoff is needed
  if(stage==='before')assert.deepEqual(leagueAlerts(snapshot,w.me,{now:w.now}).required.map(a=>a.title),home.required.map(a=>a.title),at);
 }
 assert.equal(seen.size,3,'each kind came up');
});
test('next week’s certain gap is found; one that depends on something, or is further off, isn’t',()=>{
 const ready=(data,readAt)=>({state:'ready',data,readAt}),gap=change=>{
  const w=gameDayWeek({stage:'before',playoffs:false}),team=w.reads.rosters.teams.find(t=>t.id===w.me);change(team.players,w.week,w);
  const s=overlay(w.s,{rosters:undefined,liveScores:w.liveRead,games:ready(w.reads.games,w.now),injuries:ready({players:Object.fromEntries(Array.from({length:120},(_,i)=>['x'+i,{}]))},w.now)});
  return nextWeekGap({...s,live:{...s.live,teams:w.now},notUpdated:{},liveLineups:{week:w.week,rows:w.reads.rosters.teams.map(t=>({franchiseId:t.id,starters:t.starters}))}},w.me,w.week,{rosters:w.reads.rosters,games:w.reads.games,now:w.now});
 };
 const kickers=(list,bye)=>{for(const p of list)if(p.position==='PK')p.bye=bye;};
 assert.equal(gap((l,week)=>kickers(l,week+4)),null);assert.deepEqual(gap((l,week)=>kickers(l,week+1)),[{slot:'PK',spots:1}]);assert.equal(gap((l,week)=>kickers(l,week+2)),null,'two weeks off stays in Weeks Ahead');
 assert.equal(gap((l,week,w)=>{kickers(l,week+1);const t=l.find(p=>p.status==='taxi');t.position=w.s.rosters.rows.find(r=>r.playerId===t.id).position='PK';t.bye=week+3;}),null,'a promotion could fill it, so it isn’t certain');
});
test('next week’s certain gap is a warning kept apart from this week’s, and never counted; one that depends on something, or is further off, isn’t raised',()=>{
 const ready=(data,readAt)=>({state:'ready',data,readAt}),alerts=change=>{
  const w=gameDayWeek({stage:'before',playoffs:false}),team=w.reads.rosters.teams.find(t=>t.id===w.me);change(team.players,w.week,w);
  const s=overlay(w.s,{rosters:undefined,liveScores:w.liveRead,games:ready(w.reads.games,w.now),injuries:ready({players:Object.fromEntries(Array.from({length:120},(_,i)=>['x'+i,{}]))},w.now)});
  return leagueAlerts({...s,live:{...s.live,teams:w.now},notUpdated:{},liveLineups:{week:w.week,rows:w.reads.rosters.teams.map(t=>({franchiseId:t.id,starters:t.starters}))}},w.me,{rosters:w.reads.rosters,games:w.reads.games,now:w.now});
 };
 const kickers=(list,bye)=>{for(const p of list)if(p.position==='PK')p.bye=bye;},of=v=>v.warnings.filter(a=>a.key.startsWith('next:')),base=alerts((l,week)=>kickers(l,week+4));assert.deepEqual(of(base),[],'no gap, no warning');
 const gap=alerts((l,week)=>kickers(l,week+1)),[one]=of(gap);assert.equal(of(gap).length,1);assert.equal(one.title,'Week 12 lineup is short 1 PK');assert.match(one.text,/^Next week, not this one\./);assert.equal(one.link[1],'game-day/lineup/ahead');assert.equal(gap.required.length,base.required.length,'not counted');assert.ok(!gap.required.some(a=>/12/.test(a.key)));
 assert.deepEqual(of(alerts((l,week)=>kickers(l,week+2))),[],'two weeks off stays in Weeks Ahead');
 assert.deepEqual(of(alerts((l,week,w)=>{kickers(l,week+1);const t=l.find(p=>p.status==='taxi');t.position=w.s.rosters.rows.find(r=>r.playerId===t.id).position='PK';t.bye=week+3;})),[],'a promotion could fill it, so it isn’t certain');
});
test('a lineup or roster that wasn’t read just now is a failed check, never clear',()=>{
 for(const over of [{live:undefined},{liveLineups:{week:16,rows:[]}},{liveLineups:{week:15,rows:[{franchiseId:ME,starters:['1']}]}},{notUpdated:{lineups:'not read'}}]){
  const v=leagueAlerts(league({over}),ME);assert.equal(state(v,'lineup'),'failed');assert.equal(v.clear,false);assert.equal(leagueCount(v).state,'unchecked');assert.match(leagueCount(v).label,/couldn’t run$/);assert.ok(!v.required.some(a=>/lineup/.test(a.key)));
 }
 const v=leagueAlerts(league({active:31,over:{notUpdated:{teams:'not read'}}}),ME);assert.equal(state(v,'roster'),'failed');assert.deepEqual(v.required,[]);
 assert.equal(state(leagueAlerts(league({over:{calendar:undefined}}),ME),'contracts'),'failed');
});
test('once the season is final the weekly checks no longer apply, and that isn’t a failure',()=>{
 const s=league({active:35,starters:3});s.postseason={currentWeek:17,finalThrough:17,completed:[],upcoming:[]};s.live.teams=Date.parse('2027-01-10T17:00:00Z');s.calendar.snapshotDate='2027-01-10';
 const v=leagueAlerts(s,ME);assert.deepEqual([state(v,'lineup'),state(v,'roster')],['off','off']);assert.deepEqual([v.required,v.failed],[[],[]]);
});
test('a set date, or one expected by league rule and marked so, is listed within 72 hours; it is never counted',()=>{
 const at=(key,start,time=null,basis='set')=>dated(2027,key,start,time,basis),rest=DATES.filter(r=>r.season===2026);
 const v=leagueAlerts(league({calendar:[...rest,at('tagDeadline','2026-12-25'),at('cutDeadline','2026-12-24','12:00'),at('contractDeadline','2026-12-26'),at('mymDeadline','2026-12-24',null,'rule'),at('extensionDeadline',null,null,'unset'),at('tradeDeadline','2026-12-21')]}),ME);
 // Dec 22 at noon ET: Dec 25 at midnight is 60 hours away, Dec 26 is 84
 assert.deepEqual(v.deadlines.map(d=>[d.key,d.left,d.expected]).sort(),[['cutDeadline:2026-12-24',2,false],['mymDeadline:2026-12-24',2,true],['tagDeadline:2026-12-25',3,false]]);assert.deepEqual(v.required,[]);assert.equal(leagueCount(v).n,0);
});
test('nobody signed in: no count at all',()=>assert.deepEqual(leagueCount(null),{state:'none',n:0,label:'Alerts'}));
