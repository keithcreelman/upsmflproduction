// What Alerts may say, on made-up league data: no git, no files, no network. The first rule is that an old copy never says all is well.
import test from 'node:test';
import {h} from '../src/lib/dom.js';
import assert from 'node:assert/strict';
import {leagueAlerts,leagueCount,playingNow,copyGap,STARTERS,DEADLINE_HOURS} from '../src/data/alerts_league.js';
import {calendarGap,unsetDates,deadlineWhen,tooOld,OLDEST_COPY_DAYS} from '../src/data/league_days.js';
import {calendarGroups} from '../src/components/standings/calendar_verified.js';
import {createLiveCalendar,laidOver,tradeRow,hourIn} from '../src/data/live_calendar.js';
import {alertItems,sameReason,summaryOf,offersOn,HomeAlerts,AlertsPanel} from '../src/components/home/alert_list.js';
import {homeFacts,lineupGap} from '../src/components/home/home_league.js';
import {phaseOf} from '../src/components/home/phase.js';
import {stripOf} from '../src/components/home/season_view.js';
import {byRecord} from '../src/components/home/signed_out.js';
import {leagueMarkers} from '../src/components/header/league_markers.js';
import {destinationLabel} from '../src/components/marker/marker.js';
import {setLive} from '../src/components/kit/act.js';
import {clearLeagueClock,syncLeagueClock} from '../src/live/league_clock.js';
import {onPage,read} from './lib/planner_page.mjs';
import {unsetLine} from '../src/components/home/home_more.js';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {LEAGUE_LINKS,MFL_PAGES,MFL} from '../src/data/league_links.js';
const ME='0008',OTHER='0003',ids=Array.from({length:12},(_,i)=>String(i+1).padStart(4,'0')),ms=t=>Date.parse(t);
const row=(season,key,start,time=null,basis='set')=>({season,key,basis:start?basis:'unset',start,end:null,time});
/** 2026 finished, and 2027 as it stands: the preseason deadlines and the trade deadline have no date yet. */
const Y2026=[row(2026,'freeAgentAuction','2026-07-25'),row(2026,'contractDeadline','2026-09-06','23:59'),row(2026,'tradeDeadline','2026-11-25','20:00'),row(2026,'playoffs1','2026-12-17'),row(2026,'playoffs2','2026-12-24'),row(2026,'finals','2026-12-31')];
const Y2027=[row(2027,'tagDeadline','2027-05-27'),row(2027,'rookieDraft','2027-05-30'),row(2027,'expiredRookieAuction','2027-05-31','06:00'),row(2027,'cutDeadline','2027-07-29','12:00'),row(2027,'freeAgentAuction','2027-07-31','12:00'),row(2027,'contractDeadline','2027-09-05'),row(2027,'tradeDeadline',null)];
const REST=[row(2027,'mymDeadline','2027-09-23','20:20'),row(2027,'extensionDeadline','2027-10-07','20:15'),row(2027,'finals','2027-12-30')];
/** A copy read at `at`, in Week 16 unless told otherwise. */
function league(at,{rows=[...Y2026,...Y2027],starters=STARTERS,active=30,over={}}={}){
 const day=new Date(ms(at)-5*3600000).toISOString().slice(0,10);
 return {season:2026,throughWeek:15,snapshotDate:day,rows:ids.map(franchiseId=>({franchiseId,wins:8,losses:7,ties:0,pointsFor:2000})),matchups:[{week:16,franchiseA:ME,franchiseB:OTHER}],postseason:{currentWeek:16,completed:[],upcoming:[]},
  rosters:{week:16,snapshotDate:day,rows:Array.from({length:active},(_,i)=>({playerId:String(i+1),franchiseId:ME,rosterStatus:'ROSTER',name:'Player '+(i+1),position:'WR',nflTeam:'BUF'}))},injuries:{snapshotDate:day,rows:[]},
  calendar:{snapshotDate:day,rows},live:{teams:ms(at)},notUpdated:{},liveLineups:{week:16,readAt:ms(at),rows:[{franchiseId:OTHER,starters:Array.from({length:18},(_,i)=>'9'+i)},...(starters?[{franchiseId:ME,starters:Array.from({length:starters},(_,i)=>String(i+1))}]:[])]},...over};
}
const DEC22='2026-12-22T17:00:00Z',state=(v,key)=>v.checks.find(c=>c.key===key)?.state,check=(v,key)=>v.checks.find(c=>c.key===key);
/** The connected build with the clock at `now`: whatever the copy says, today is today. */
function at(now,fn,{offers={offers:[],unread:0},offersState='ready'}={}){
 const was=globalThis.__UPS_BUILD__;globalThis.__UPS_BUILD__={network:'read-only'};syncLeagueClock(ms(now)/1000);
 const me={state:'signed_in',signedIn:true,fid:ME,why:''},snap=(name)=>name==='myOffers'?{state:offersState,data:offersState==='ready'?offers:null}:{state:'error',data:null};
 setLive({connected:true,session:{current:()=>me,subscribe:()=>{}},reads:{snapshot:snap,load:(name)=>Promise.resolve(snap(name))}});
 try{return fn();}finally{setLive(null);clearLeagueClock();if(was===undefined)delete globalThis.__UPS_BUILD__;else globalThis.__UPS_BUILD__=was;}
}
/** What Home and the panel each say, as text. */
const said=(s,opts={})=>onPage(()=>[HomeAlerts(s,homeFacts(s,ME),ME,opts),AlertsPanel(s,homeFacts(s,ME),ME,opts)].map(n=>read([n]).replace(/\s+/g,' ')));

test('H1: a 2026 copy on September 12, 2027, with every read failed, never says all is well',()=>{
 // every read failed: nothing live in it at all, only the saved copy, which was in Week 16
 const s=league(DEC22,{over:{live:undefined,liveLineups:undefined}});
 at('2027-09-12T17:00:00Z',()=>{
  const v=leagueAlerts(s,ME);assert.ok(v.checks.length>=5);for(const c of v.checks)assert.equal(c.state,'failed',c.key);assert.equal(v.clear,false);assert.deepEqual(v.required,[]);
  assert.deepEqual(sameReason(v.failed).map(g=>g.names),[['Lineup','Roster size','Contract deadlines','Draft and auctions','Trade deadline']],'one reason, said once');
  assert.equal(leagueCount(v).state,'unchecked');for(const text of said(s)){assert.doesNotMatch(text,/✓|every check ran|every check that applies|No week is being played/);assert.match(text,/Couldn’t check/);}
 });
});
test('H1: the same for data 76 days old in March, and for a copy just past the age limit',()=>{
 const s=league(DEC22);
 at('2027-03-10T17:00:00Z',()=>{assert.ok(leagueAlerts(s,ME).checks.every(c=>c.state==='failed'));for(const text of said(s)){assert.doesNotMatch(text,/✓/);assert.match(text,/Dec 22, 2026, too long ago to check from/);}});
 assert.equal(OLDEST_COPY_DAYS,7);assert.equal(tooOld('2026-12-22','2026-12-29'),false);assert.equal(tooOld('2026-12-22','2026-12-30'),true);assert.equal(tooOld(null,'2026-12-22'),true);
 at('2026-12-29T17:00:00Z',()=>assert.equal(copyGap(s),null));at('2026-12-30T17:00:00Z',()=>assert.match(copyGap(s),/too long ago/));
});
test('H1: a fresh read on a calendar that ended says it couldn’t check, never "doesn’t apply"',()=>{
 const s=league(DEC22,{over:{live:{teams:ms('2027-09-12T16:00:00Z')}}});s.calendar.snapshotDate='2027-09-12';
 at('2027-09-12T17:00:00Z',()=>{const v=leagueAlerts(s,ME);assert.ok(!v.checks.some(c=>c.state==='off'));for(const k of ['contracts','events','trades'])assert.equal(state(v,k),'failed',k);assert.match(check(v,'contracts').text,/ends Sep 5, 2027/);assert.ok(said(s).every(t=>!t.includes('✓')));
  const p=phaseOf(s,ms('2027-09-12T17:00:00Z'));assert.deepEqual([p.id,p.ends],['unknown','2027-09-05']);assert.equal(playingNow(s),false);assert.match(stripOf(s,p).line,/can’t say what time of year/);});
 assert.equal(calendarGap({snapshotDate:'2027-09-05',rows:Y2027},'2027-09-05'),null,'the last day itself is covered');assert.match(calendarGap(null,'2027-01-01'),/isn’t available/);assert.match(calendarGap({snapshotDate:'2027-01-01',rows:[]},'2027-01-01'),/no dates/);
});
test('in the season with no open week in the copy, the checks couldn’t run; it is never called the offseason',()=>{
 const s=league('2026-11-18T17:00:00Z');s.throughWeek=10;delete s.postseason;s.matchups=[];
 at('2026-11-18T17:00:00Z',()=>{const p=phaseOf(s,ms('2026-11-18T17:00:00Z'));assert.deepEqual([p.id,p.ends],['unknown',null]);assert.match(stripOf(s,p).line,/season is under way/);assert.equal(state(leagueAlerts(s,ME),'lineup'),'failed');
  for(const text of said(s)){assert.doesNotMatch(text,/✓|No week is being played/);assert.match(text,/which week is being played/);}});
});
test('"doesn’t apply" comes only from a recent calendar that reaches today; then the offseason can be clear',()=>{
 const s=league('2027-03-10T15:00:00Z');s.postseason={currentWeek:17,finalThrough:17,completed:[],upcoming:[]};
 at('2027-03-10T17:00:00Z',()=>{const v=leagueAlerts(s,ME);assert.deepEqual([state(v,'lineup'),state(v,'roster')],['off','off']);assert.deepEqual(v.failed,[]);
  const [home,panel]=said(s);assert.match(home,/^Alerts ?No actions required\./);assert.match(home,/Every check that applies now ran/);assert.doesNotMatch(home+panel,/every check ran/i);assert.match(panel,/Doesn’t apply now/);assert.match(panel,/Date not set/);});
});
test('M1: a deadline with no date is named, is never "Clear", and stops the check once it could be any day',()=>{
 const find=(day,rows=[...Y2026,...Y2027])=>unsetDates({snapshotDate:day,rows},day).map(u=>[u.key,u.due]);
 assert.deepEqual(find('2026-12-22'),[['mymDeadline',false],['extensionDeadline',false],['tradeDeadline',false]]);assert.deepEqual(find('2027-09-05'),[['mymDeadline',true],['extensionDeadline',true],['tradeDeadline',true]]);
 assert.deepEqual(find('2027-10-08',[...Y2026,...Y2027,...REST]),[['tradeDeadline',true]]);assert.deepEqual(find('2027-12-30',[...Y2026,...Y2027,...REST]),[],'past the finals it can’t still be ahead');
 const early=leagueAlerts(league(DEC22),ME);for(const k of ['contracts','trades']){assert.equal(state(early,k),'ran');assert.equal(check(early,k).mark,'Date not set',k);}
 assert.match(check(early,'contracts').text,/2027 Preseason MYM deadline and Preseason extension deadline: date not set\./);assert.match(check(early,'trades').text,/2027 .*: not set on MFL yet\./i);
 const s=league('2027-09-05T17:00:00Z');at('2027-09-05T18:00:00Z',()=>{const v=leagueAlerts(s,ME);assert.equal(state(v,'contracts'),'failed');assert.equal(state(v,'trades'),'failed');assert.equal(v.clear,false);assert.ok(said(s).every(t=>!t.includes('✓')));});
});
test('M2: last cuts reach Alerts, in the board’s two checks and its 72 hours',()=>{
 assert.equal(DEADLINE_HOURS,72);const on=t=>leagueAlerts(league(t),ME);
 const near=on('2027-07-26T17:00:00Z'),far=on('2027-07-26T15:00:00Z');   // noon ET on July 29 is 71 and 73 hours away
 assert.deepEqual(near.deadlines.map(d=>[d.key,d.link[1]]),[['cutDeadline:2027-07-29','front-office/roster-and-contracts']]);assert.deepEqual(far.deadlines,[]);assert.match(check(far,'contracts').text,/^None in the next 72 hours\./);assert.equal(check(near,'contracts').mark,'Coming up');
 assert.deepEqual(near.checks.map(c=>c.name).slice(-3),['Contract deadlines','Draft and auctions','Trade deadline']);assert.match(check(on('2027-05-28T17:00:00Z'),'events').text,/Rookie Draft/);assert.match(check(on('2026-12-22T17:00:00Z'),'events').text,/^No event in the next 72 hours\.$/);
});
test('M3: while an auction or the draft is on, what this site can’t see is a failed check',()=>{
 const on=t=>{const v=leagueAlerts(league(t),ME);return v.failed.map(c=>c.key);};
 assert.deepEqual(on('2027-08-01T16:00:00Z'),['roster','nominations','outbid'],'whether the limits are back during the auction isn’t settled');assert.deepEqual(on('2027-05-30T16:00:00Z'),['draft']);assert.deepEqual(on('2027-06-01T16:00:00Z'),['outbid'],'nominating is optional in the Expired Rookie Auction');
 assert.deepEqual(on('2027-07-31T15:00:00Z'),['roster'],'an hour before it opens: the limits are answered by the day');assert.deepEqual(on('2027-03-10T16:00:00Z'),[]);
 for(const t of ['2027-08-01T16:00:00Z','2027-05-30T16:00:00Z'])at(t,()=>assert.ok(said(league(t)).every(x=>!x.includes('✓')&&/Couldn’t check/.test(x)),t));
});
test('M3: a week is being played only by the calendar',()=>{
 for(const [t,want] of [['2026-10-01T16:00:00Z',true],[DEC22,true],['2027-03-10T16:00:00Z',false],['2027-05-30T16:00:00Z',false],['2027-09-12T16:00:00Z',false]])assert.equal(playingNow(league(t)),want,t);assert.equal(playingNow({}),true,'no calendar at all');
});
test('the roster limits are checked from the Free Agent Auction on, not only once a week is played',()=>{
 const s=(t,n,over=true)=>{const l=league(t,{active:n});l.season=2027;l.throughWeek=0;l.postseason={currentWeek:1,completed:[],upcoming:[]};l.matchups=[];l.calendar.rows=[...Y2027,...REST].map(r=>r.key==='freeAgentAuction'&&over?{...r,end:'2027-08-08'}:r);return leagueAlerts(l,ME);};
 assert.equal(state(s('2027-07-20T16:00:00Z',40),'roster'),'off');assert.equal(s('2027-08-20T16:00:00Z',36).required[0].title,'1 player over the active roster limit');assert.equal(s('2027-08-20T16:00:00Z',26).required[0].title,'1 player short on your active roster');
 const noFinals=league(DEC22,{active:31,rows:Y2026.filter(r=>r.key!=='finals').concat(Y2027)});assert.equal(leagueAlerts(noFinals,ME).required[0].title,'1 player over the active roster limit','a week being played is enough, whatever date is missing');
 assert.deepEqual(s('2027-08-02T16:00:00Z',20).required,[],'while the auction is on a roster may be short');
 for(const l of [s('2027-08-02T16:00:00Z',40),s('2027-08-20T16:00:00Z',40,false)]){assert.deepEqual(l.required,[],'until the auction is known to be over nothing is required');assert.equal(state(l,'roster'),'failed');}
});
test('M3: which of the four things the list may say',()=>{
 const none={required:[],failed:[],updates:[]};assert.equal(summaryOf({...none,required:[1],failed:[1],updates:[1]}),'required');assert.equal(summaryOf({...none,failed:[1],updates:[1]}),'unchecked');assert.equal(summaryOf({...none,updates:[1]}),'noactions');assert.equal(summaryOf(none),'noalerts');
 assert.equal(summaryOf({...none,offers:'read'}),'noalerts');for(const o of ['reading','failed'])assert.equal(summaryOf({...none,offers:o}),'noactions',o);
});
test('M3: the items: when each was found, offers waiting, and nothing twice',()=>{
 const offers={offers:[{id:'7',incoming:true,team:OTHER,give:[],get:[],unread:0,at:1},{id:'8',incoming:false,team:OTHER,give:[],get:[],unread:0,at:1}],unread:0};
 at(DEC22,()=>{const s=league(DEC22,{starters:16}),v=alertItems(s,homeFacts(s,ME),ME);assert.deepEqual(v.required.map(a=>[a.key,a.found]),[['lineup:16',ms(DEC22)]]);assert.deepEqual(v.updates,[]);assert.deepEqual(v.offered.map(u=>[u.kind,u.title]),[['Trade offer','1 offer waiting for your answer']]);assert.equal(leagueCount(leagueAlerts(s,ME)).n,1,'an offer isn’t counted');
  const later=league('2026-12-22T19:00:00Z',{starters:16});assert.equal(alertItems(later,homeFacts(later,ME),ME).required[0].found,ms(DEC22),'found when it was first read');
  for(const text of said(s)){assert.match(text,/Found .*Dec 22.*12:00 PM ET/);assert.match(text,/1 offer waiting for your answer/);assert.equal(text.match(/2 empty lineup spots/g).length,1);}
  const key=v.offered[0].key;assert.deepEqual(alertItems(s,homeFacts(s,ME),ME,{dismissed:new Set([key])}).offered,[]);},{offers});
 at(DEC22,()=>{const s=league(DEC22),[home,panel]=said(s);assert.doesNotMatch(home+panel,/No alerts/);assert.match(home,/trade offers couldn’t be read/);assert.doesNotMatch(home+panel,/Every check ran/);assert.match(home,/^Alerts ?No actions required\./);},{offersState:'error'});
 assert.deepEqual(offersOn(null).state,'reading');assert.equal(offersOn({state:'error',data:null}).state,'failed');
});
test('Dec 29: what is required, contract decisions and trade offers never share a box, and only the first is red',()=>{
 const offers={offers:[{id:'7',incoming:true,team:OTHER,give:[],get:[],unread:0,at:1}],unread:0};
 at(DEC22,()=>onPage(()=>{const s=league(DEC22,{starters:16}),choice=()=>h('section',{class:'hgroup is-choices'},'Contract decisions'),box=HomeAlerts(s,homeFacts(s,ME),ME,{closing:choice}),has=c=>e=>String(e.className??e.attrs?.class??'').split(' ').includes(c);
  const red=box.all(e=>has('halerts')(e)&&has('is-required')(e)),offer=box.all(has('is-offers')),decide=box.all(has('is-choices'));for(const x of [red,offer,decide])assert.equal(x.length,1);
  assert.match(read([red[0]]),/2 empty lineup spots/);assert.doesNotMatch(read([red[0]]),/offer|Contract decisions/);assert.match(read([offer[0]]),/1 offer waiting for your answer/);assert.equal(red[0].all(has('hgroup')).length,0,'nothing optional inside the red box');}),{offers});
});
test('M3: Home and the panel say the same thing, and only to the team’s own owner',()=>{
 at(DEC22,()=>{const s=league(DEC22),[home,panel]=said(s);assert.match(home,/^Alerts ?No actions required\. ?What was checked/,'nothing to do is one short line');assert.match(panel,/✓ No alerts/);assert.match(panel,/Contract deadlines.*Date not set/);
  const other=onPage(()=>read([HomeAlerts(s,homeFacts(s,OTHER),OTHER,{})]));assert.doesNotMatch(other,/Action required|No alerts|✓/);assert.match(other,/private to its owner/);});
 const out=onPage(()=>read([HomeAlerts(league(DEC22),homeFacts(league(DEC22),ME),ME,{})]));assert.doesNotMatch(out,/Action required|✓/);
});
test('Dec 27: Home alerts are by exception: only the problem and its link, choices apart from it, the rest folded',()=>{
 const parts=(s,opts={})=>onPage(()=>{const n=HomeAlerts(s,homeFacts(s,ME),ME,opts),kids=n.children.flat(Infinity).filter(Boolean);return {kids,shown:kids.filter(k=>k.tagName!=='DETAILS').map(k=>read([k])).join(' '),folded:kids.filter(k=>k.tagName==='DETAILS').map(k=>read([k]))};});
 at(DEC22,()=>{
  const fine=parts(league(DEC22));assert.match(fine.shown,/No actions required\./);assert.doesNotMatch(fine.shown,/spots filled|active players|72 hours|Checked/,'what was looked at is not on show');assert.match(fine.folded.at(-1),/All 18 spots filled/);
  const short=parts(league(DEC22,{starters:16}));assert.match(short.shown,/Action required.*2 empty lineup spots/);assert.doesNotMatch(short.shown,/No actions required/);
  const gap=parts(league(DEC22,{over:{liveLineups:{week:16,rows:[]}}}));assert.match(gap.shown,/Couldn’t check/);assert.doesNotMatch(gap.shown,/No actions required/,'a check that didn’t run is never "nothing to do"');
 });
});
test('a lineup nobody has set is said to be unset, a short one says how many, and one that couldn’t be read is neither',()=>{
 const none=league(DEC22,{starters:0}),v=leagueAlerts(none,ME);assert.equal(v.required[0].title,'No lineup set yet for Week 16');assert.equal(state(v,'lineup'),'ran');assert.equal(lineupGap(none,16,ME),'No lineup set yet');assert.equal(homeFacts(none,ME).notSet,true);
 assert.equal(lineupGap(league(DEC22,{starters:15}),16,ME),'3 starters missing');assert.equal(lineupGap(league(DEC22),16,ME),null);
 for(const over of [{liveLineups:{week:16,rows:[]}},{notUpdated:{lineups:'not read'}}]){const s=league(DEC22,{starters:0,over});assert.equal(lineupGap(s,16,ME),null);assert.equal(state(leagueAlerts(s,ME),'lineup'),'failed');assert.equal(homeFacts(s,ME).notSet,false);}
});
test('L1: a deadline with an hour is over at that hour; one without says the time isn’t set',()=>{
 const cal=(time)=>({snapshotDate:'2027-09-05',rows:[row(2027,'contractDeadline','2027-09-05',time)]}),left=(c,now)=>at(now,()=>calendarGroups(c).next.length);
 assert.equal(left(cal('18:00'),'2027-09-05T21:59:00Z'),1);assert.equal(left(cal('18:00'),'2027-09-05T22:00:00Z'),0);assert.equal(left(cal(null),'2027-09-06T03:00:00Z'),1);assert.equal(left(cal(null),'2027-09-06T04:30:00Z'),0);
 assert.match(deadlineWhen(row(2027,'contractDeadline','2027-09-05')),/Sep 5, 2027 · the time isn’t set$/);assert.match(deadlineWhen(row(2027,'cutDeadline','2027-07-29','12:00')),/12:00 PM ET$/);assert.match(deadlineWhen(row(2027,'tagDeadline','2027-05-27')),/closes at midnight ET/);
 // an auction that opened this morning is still on: only a deadline ends at its hour
 at('2027-07-31T20:00:00Z',()=>assert.equal(calendarGroups({snapshotDate:'2027-07-31',rows:[row(2027,'freeAgentAuction','2027-07-31','12:00')]}).next.length,1));
});
test('L2: the trade deadline is MFL’s own lock, and "not set" only when MFL says it has none',()=>{
 assert.deepEqual(tradeRow({state:'upcoming',date_et:'2027-11-24',time_et:'20:00'},2027),row(2027,'tradeDeadline','2027-11-24','20:00'));assert.equal(tradeRow({state:'none',reason:'no_trade_event_on_mfl_calendar'},2027).start,null);
 for(const lock of [null,{state:'unresolved',date_et:''},{state:'none',reason:'every_trade_event_has_ended'},{state:'upcoming',date_et:'soon'}])assert.equal(tradeRow(lock,2027),null);
 const cal={snapshotDate:'2026-12-22',rows:[...Y2026,...Y2027]},find=(c,s,k)=>c.rows.find(r=>r.season===s&&r.key===k);
 const body={ok:true,season:'2027',events:[{event:'ups_contract_deadline',date:'2027-09-05',description:'Contracts close at 11:59 PM ET'},{event:'ups_fa_auction_start',date:'2027-07-31',description:'x'},{event:'nothing_known',date:'2027-01-01'}],trade_lock:{state:'upcoming',date_et:'2027-11-24',time_et:'20:00'}};
 const next=laidOver(cal,body,2027);assert.equal(find(next,2027,'tradeDeadline').start,'2027-11-24');assert.equal(find(next,2027,'contractDeadline').time,'23:59');assert.equal(find(next,2027,'freeAgentAuction').time,'12:00','the known hour of the same day is kept');assert.equal(next.rows.length,cal.rows.length);
 assert.equal(laidOver(cal,{...body,trade_lock:{state:'unresolved'}},2027).rows.find(r=>r.season===2027&&r.key==='tradeDeadline').start,null);for(const bad of [null,{ok:false},{...body,season:'2026'},{...body,events:[]}])assert.equal(laidOver(cal,bad,2027),cal);
 assert.equal(hourIn('closes 12:05 AM ET'),'00:05');assert.equal(hourIn('noon'),null);
 const kept={rows:[{season:2026,key:'rookieDraft',basis:'recorded',start:'2026-05-24',end:null,time:null}]};assert.equal(laidOver(kept,{ok:true,season:'2026',events:[{event:'ups_rookie_draft',date:'2026-05-23'}]},2026).rows[0].start,'2026-05-24','what was recorded stays');
});
test('L2: the calendar is fresh only when both seasons were read, and is asked for at most hourly',async()=>{
 let now=ms('2027-01-04T17:00:00Z'),asks=0,down=false,news=0;const s=league(DEC22),answer=y=>({ok:true,season:String(y),events:[{event:'ups_contract_deadline',date:y+'-09-05'}],trade_lock:{state:'none',reason:'no_trade_event_on_mfl_calendar'}});
 const cal=createLiveCalendar({now:()=>now,onNew:()=>news++,read:async y=>{asks++;if(down&&y===2027)throw Error('down');return answer(y);}});
 assert.equal(cal.on(s),s);down=true;await cal.ask(2026);assert.equal(cal.on(s).calendar.snapshotDate,'2026-12-22','half an answer isn’t a fresh calendar');await cal.ask(2026);assert.equal(asks,2);
 now+=61*60000;down=false;await cal.ask(2026);assert.equal(cal.on(s).calendar.snapshotDate,'2027-01-04');assert.equal(news,2);assert.equal(await createLiveCalendar({read:null}).ask(2026),false);
});
test('L3: signed out, the records are by record, with points between equal ones',()=>{
 const r=(franchiseId,wins,losses,ties,pointsFor)=>({franchiseId,wins,losses,ties,pointsFor});
 assert.deepEqual(byRecord([r('a',19,18,0,1),r('b',20,17,0,1),r('c',19,18,0,9),r('d',19,17,1,0)]).map(x=>x.franchiseId),['b','d','c','a']);
});
test('a doubtful starter is one warning, not also an injury update; dismissed for these players only, so someone new shows again',()=>{
 const hurt=(...list)=>league(DEC22,{over:{injuries:{snapshotDate:'2026-12-22',rows:list.map(([playerId,status])=>({playerId,status,detail:null,expectedReturn:null}))}}}),items=(s,dismissed)=>alertItems(s,homeFacts(s,ME),ME,dismissed?{dismissed:new Set(dismissed)}:{});
 at(DEC22,()=>{
  const one=hurt(['1','Doubtful']),v=items(one),warn=v.updates.filter(u=>u.kind==='Lineup warning');assert.equal(warn.length,1);assert.equal(v.updates.filter(u=>u.kind==='Injury update').length,0,'said once');assert.equal(v.required.length,0);
  assert.equal(items(one,[warn[0].key]).updates.length,0);assert.equal(items(hurt(['1','Doubtful'],['2','Doubtful']),[warn[0].key]).updates.filter(u=>u.kind==='Lineup warning').length,1,'a second doubtful starter is news');
  const both=items(hurt(['1','Doubtful'],['3','Questionable'])).updates;assert.deepEqual(both.map(u=>u.kind),['Lineup warning','Injury update']);assert.deepEqual(both[1].players.map(p=>p.id),['3']);
 });
});
test('Home: checks that failed for one reason share a card, different reasons stay apart, and every check is still named',()=>{
 at(DEC22,()=>{
  const cards=over=>{const v=leagueAlerts(league(DEC22,{over}),ME),g=sameReason(v.failed);assert.deepEqual(g.flatMap(x=>x.names).sort(),v.failed.map(c=>c.name).sort(),'none is dropped');return g.map(x=>[x.names,x.text,x.link?.[0]??null]);};
  assert.deepEqual(cards({live:null}),[[['Week 16 lineup','Roster size'],'Your team couldn’t be read. Make sure your lineup is set.','Open lineup']]);
  // the teams were read and only the lineups weren't: that is one check with its own reason
  assert.deepEqual(cards({liveLineups:{week:15,readAt:1,rows:[]}}),[[['Week 16 lineup'],'The lineups couldn’t be read. Make sure yours is set.','Open lineup']]);
 });
 const s=league('2027-09-05T17:00:00Z');at('2027-09-05T18:00:00Z',()=>{const g=sameReason(leagueAlerts(s,ME).failed).find(x=>x.names.includes('Trade deadline'));
  assert.deepEqual([g.names,g.text,g.link[0]],[['Contract deadlines','Trade deadline'],'No date set yet: 2027 Preseason MYM deadline, 2027 Preseason extension deadline and 1 more.','Open the calendar']);});
});
test('dates nobody set: two by name and the rest as a count that opens the Calendar; none from a season that is over or, once its games begin, from before Week 1',()=>{
 const bare=[row(2026,'tradeDeadline','2026-11-25','20:00'),row(2027,'rookieDraft',null)],names=day=>unsetDates({snapshotDate:day,rows:bare},day).map(u=>u.season+' '+u.key);
 assert.ok(names('2026-08-01').includes('2026 contractDeadline'));const left=day=>names(day).filter(n=>n.startsWith('2026'));assert.deepEqual([left('2026-09-24'),left('2026-09-25'),left('2026-10-08'),left('2026-10-09')],[['2026 mymDeadline','2026 extensionDeadline'],['2026 extensionDeadline'],['2026 extensionDeadline'],[]]);assert.deepEqual(names('2027-01-02').filter(n=>n.startsWith('2026')),[]);
 const says=list=>onPage(()=>read([unsetLine(list)]).replace(/\s+/g,' ').trim());
 assert.equal(says(['A','B','C','D','E']),'No date set yet: A, B and 3 more in the Calendar.');assert.equal(says(['A','B']),'No date set yet: A and B.');assert.equal(says(['A']),'No date set yet: A.');assert.equal(unsetLine([]),null);
});
test('every league address takes its season from the league data, 2026 or 2027, and its host and league number from one place',()=>{
 const pages={lite:'home/74598?ups_barebones=1',classic:'home/74598',site:'home/74598',lineup:'lineup?L=74598',addDrop:'add_drop?L=74598',trades:'home/74598?MODULE=MESSAGE6=N',auction:'options?L=74598&O=43',scoring:'ajax_ls?L=74598',standings:'standings?L=74598',rosters:'options?L=74598&O=07',moves:'options?L=74598&O=03',news:'news_articles?L=74598&P=*',calendar:'options?L=74598&O=123',signIn:'login?L=74598',board:'options?L=74598&O=28',polls:'options?L=74598&O=69',franchise:'options?L=74598&O=01',reports:'all_reports?L=74598'};
 const {discord,mobile,...home}=LEAGUE_LINKS,all={...home,...MFL_PAGES};assert.deepEqual(Object.keys(all),Object.keys(pages));
 for(const season of [2026,2027]){
  // a page of its own for each season, reading league data of that season
  const run=spawnSync(process.execPath,['--input-type=module','-e',`import {registerHooks} from 'node:module';
registerHooks({load:(url,c,next)=>url.endsWith('/data/standings_local.js')?{format:'module',shortCircuit:true,source:'export const LOCAL_STANDINGS={season:${season}};'}:next(url,c)});
const l=await import(${JSON.stringify(new URL('../src/data/league_links.js',import.meta.url).href)}),n=await import(${JSON.stringify(new URL('../src/data/league_now.js',import.meta.url).href)});
const read=()=>[...Object.values({...l.LEAGUE_LINKS,...l.MFL_PAGES}).filter(p=>p.at).map(p=>p.href),l.leaguePlayerNews('16207')];const first=read();n.setLeague({season:${season+1}});console.log(JSON.stringify([first,read()]));`],{encoding:'utf8'});
  assert.equal(run.status,0,run.stderr);const want=y=>[...Object.values(pages),'news_articles?L=74598&PLAYERS=16207'].map(p=>MFL+'/'+y+'/'+p),[first,later]=JSON.parse(run.stdout);
  assert.deepEqual(first,want(season));assert.deepEqual(later,want(season+1),'the links move when the data does, without a reload');
 }
 const src=readFileSync(new URL('../src/data/league_links.js',import.meta.url),'utf8');assert.equal(src.split('myfantasyleague.com').length,2,'the host is written once');assert.doesNotMatch(src,/74598/);assert.doesNotMatch(src,/\/20\d\d\//);
 assert.doesNotMatch(LEAGUE_LINKS.classic.href,/barebones/,'an "Open MFL" button on another page never changes someone’s MFL setting');
});
test('header markers: only what holds now, for the owner’s own team, and gone once it passes',()=>{
 const on=(t,o)=>leagueMarkers(league(t,o),ME),playing=(t,readAt,n=1)=>league(t,{over:{liveWeek:{week:16,readAt:ms(readAt),teams:[{franchiseId:OTHER,playing:n},{franchiseId:'0001',playing:3}]}}});
 assert.deepEqual(on(DEC22),{});assert.deepEqual(on('2026-11-25T17:00:00Z'),{Market:['dl']});at('2026-11-26T01:30:00Z',()=>assert.deepEqual(on('2026-11-26T01:30:00Z'),{},'8:30 PM ET, after it closed'));assert.deepEqual(on('2027-08-01T16:00:00Z'),{Auctions:['open']});
 const tags=on('2027-05-27T16:00:00Z');assert.deepEqual(tags['Front Office'],['dl']);assert.equal(destinationLabel('Market',tags.Market),'Market, Deadline today for trading expired rookies');assert.equal(destinationLabel('Market',['dl']),'Market, Deadline today');
 at('2026-12-22T17:05:00Z',()=>{assert.deepEqual(leagueMarkers(playing(DEC22,DEC22),ME),{'Game Day':['live']});assert.deepEqual(leagueMarkers(playing(DEC22,DEC22,0),ME),{},'someone else’s game isn’t yours');assert.deepEqual(leagueMarkers(playing(DEC22,DEC22),null),{});});
 at('2026-12-22T17:11:00Z',()=>assert.deepEqual(leagueMarkers(playing(DEC22,DEC22),ME),{},'eleven minutes old says nothing about now'));
 at('2027-05-27T16:00:00Z',()=>assert.deepEqual(leagueMarkers(league(DEC22),ME),{},'an old copy marks nothing'));
});
