// Home by time of year: which view each date gives, one line for one blind-bid run, and an owner's own order. The league dates are typed in here, not read from the page's code.
import test from 'node:test';
import assert from 'node:assert/strict';
import {APP} from './lib/files.mjs';
import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';
import {league as playoffs} from './lib/playoffs_league.mjs';
import {league as regular} from './lib/regular_league.mjs';
import {phaseOf,championOf,PLAYING} from '../src/components/home/phase.js';
import {lastBidDay,upcoming} from '../src/components/home/home_more.js';
import {pulseItems} from '../src/components/home/pulse.js';
import {nextRival} from '../src/components/home/home_league.js';
import {backText,bidResults,draftCapital,newsOrder,offersText} from '../src/components/home/rail.js';
import {bothSides,bracketGames} from '../src/components/league/season_model.js';
import {playingNow} from '../src/data/alerts_league.js';
import {alertItems,levelOf,summaryOf} from '../src/components/home/alert_list.js';
import {officialStatus,RaceLine,Strip,weekBegun,firstLock} from '../src/components/home/season_view.js';
import {homeFacts} from '../src/components/home/home_league.js';
import {suggestionFor} from '../src/components/header/season_line.js';
import {onPage,read} from './lib/planner_page.mjs';
import {homeOrder} from '../src/screens/home_order.js';
const S=readPinnedProjection(APP),ms=t=>Date.parse(t);
const row=(season,key,start,time=null,end=null)=>({season,key,basis:'recorded',start,end,time});
const DATES=[row(2026,'contractDeadline','2026-09-06'),row(2026,'tradeDeadline','2026-11-25','20:00'),row(2026,'playoffs1','2026-12-17'),row(2026,'playoffs2','2026-12-24'),row(2026,'finals','2026-12-31'),
 row(2027,'tagDeadline','2027-05-27'),row(2027,'rookieDraft','2027-05-30'),row(2027,'expiredRookieAuction','2027-05-31','06:00'),row(2027,'cutDeadline','2027-07-29','12:00'),row(2027,'freeAgentAuction','2027-07-31','12:00'),row(2027,'contractDeadline','2027-09-05')];
// Christmas Eve, before Week 16 was played, from today's copy: its scores and lineups taken out, its games still to come
const eve=s=>({...s,snapshotDate:'2026-12-23',calendar:{...s.calendar,snapshotDate:'2026-12-23'},postseason:{currentWeek:16,completed:s.postseason.completed.filter(g=>g.week<16),upcoming:s.postseason.completed.filter(g=>g.week===16).map(({week,franchiseA,franchiseB})=>({week,franchiseA,franchiseB}))},postseasonLineups:Array.isArray(s.postseasonLineups)?s.postseasonLineups.filter(l=>l.week<16):{...s.postseasonLineups,weeks:s.postseasonLineups?.weeks?.filter?.(w=>w.week<16)}});
const dated=(s,rows=DATES)=>({...s,calendar:{...s.calendar,rows}}),on=(t,s=dated(S))=>phaseOf(s,ms(t));

test('each time of year gives its own Home, on the league’s own dates',()=>{
 for(const [when,want] of [['2026-12-24T13:00:00-05:00','playoffs'],['2027-03-10T12:00:00-05:00','offseason'],['2027-05-27T12:00:00-04:00','offseason'],['2027-05-30T14:00:00-04:00','draft'],['2027-05-31T05:30:00-04:00','era'],['2027-06-01T19:30:00-04:00','era'],['2027-06-20T12:00:00-04:00','offseason'],
  ['2027-07-31T09:00:00-04:00','faa'],['2027-08-02T19:30:00-04:00','faa'],['2027-08-20T19:30:00-04:00','preseason']]){const got=on(when);assert.equal(got.id,want,when);}
 assert.equal(on('2027-03-10T12:00:00-05:00').next.key,'tagDeadline');assert.equal(on('2027-01-07T12:00:00-05:00').next.key,'offseasonOpens');assert.equal(on('2027-01-08T19:00:00-05:00').next.key,'offseasonOpens');assert.equal(on('2027-01-08T21:00:00-05:00').next.key,'tagDeadline');
 assert.equal(on('2027-03-10T12:00:00-05:00').unrecorded,true,'a final nobody recorded is said to be unrecorded; no champion is guessed');
});
test('the trade deadline takes over Home only on its own day, and closes at the league’s hour',()=>{
 const s=dated(regular(11),[row(2027,'tradeDeadline','2027-11-24','20:00'),row(2027,'finals','2027-12-30')]);
 assert.equal(phaseOf(s,ms('2027-11-23T19:59:00-05:00')).id,'regular');
 const before=phaseOf(s,ms('2027-11-24T19:59:00-05:00')),after=phaseOf(s,ms('2027-11-24T20:00:00-05:00'));
 assert.deepEqual([before.id,before.closed,after.id,after.closed],['deadline',false,'deadline',true]);
 assert.equal(phaseOf(s,ms('2027-11-25T09:00:00-05:00')).id,'regular');
 const noHour=phaseOf(dated(regular(11),[row(2027,'tradeDeadline','2027-11-24')]),ms('2027-11-24T22:00:00-05:00'));
 assert.deepEqual([noHour.id,noHour.closes,noHour.closed],['deadline',null,null],'a deadline with no hour is never called open or closed');
 assert.notEqual(phaseOf(dated(regular(11),[row(2027,'tradeDeadline',null)]),ms('2027-11-24T19:00:00-05:00')).id,'deadline','no date, no deadline day');
});
test('auction windows count from the opening hour: none before it, six of twelve hours for the Expired Rookie Auction',()=>{
 assert.equal(on('2027-05-31T05:59:00-04:00').auction.opened,false);
 const two=on('2027-05-31T18:00:00-04:00');assert.equal(two.auction.opened,true);
 const windows=['2027-05-31T06:00:00-04:00','2027-05-31T18:00:00-04:00','2027-06-02T18:00:00-04:00'].map(t=>on(t).auction.window.number);
 assert.deepEqual(windows,[1,2,6]);
 const noHour=phaseOf(dated(S,DATES.map(r=>r.key==='expiredRookieAuction'?{...r,time:null}:r)),ms('2027-05-31T12:00:00-04:00'));
 assert.equal(noHour.auction.window,null,'without an opening hour there is no window to name');
});
test('the champion is shown only from a recorded final, for a set time',()=>{
 for(const through of [14,15,16])assert.equal(championOf(playoffs({through}).s),null,'through Week '+through);
 const {s,ids}=playoffs({through:17}),c=championOf(s),final=bracketGames(bothSides(s).find(b=>b.key==='championship')).find(g=>g.id==='final');
 assert.equal(c.winner.franchiseId,final.slots.find(x=>x.result==='W').franchiseId);assert.ok(ids.slice(0,6).includes(c.winner.franchiseId));assert.ok(ids.slice(6).includes(c.hawktuah.franchiseId));
 const cal=dated(s,DATES.map(r=>({...r,season:r.season-2026+s.season})));
 assert.equal(phaseOf(cal,ms('2027-01-05T12:00:00-05:00')).id,'champion');assert.equal(phaseOf(cal,ms('2027-03-05T12:00:00-05:00')).id,'offseason');
 assert.equal(phaseOf(cal,ms('2027-03-05T12:00:00-05:00')).unrecorded,false);
});
test('no lineup is asked for when no week is being played',()=>{
 const live=t=>({...dated(S),live:{teams:ms(t)}});
 assert.equal(playingNow(live('2026-12-24T18:00:00Z')),true);assert.equal(playingNow(live('2027-03-10T18:00:00Z')),false);
 assert.equal(playingNow({...S,calendar:null}),true,'without dates the check still runs: it is never dropped on a guess');
 assert.deepEqual([...PLAYING],['regular','playoffs','deadline']);
});
test('League pulse: one blind-bid run is one item, routine moves are left out, and nothing else is merged',()=>{
 const r=(at,kind,franchiseId)=>({at,kind,franchiseId,partnerId:null,added:[],removed:[],amount:kind==='blindBid'?1000:null});
 const rows=[r(9000,'ir','0001'),r(8000,'blindBid','0002'),r(7990,'taxi','0004'),r(7980,'blindBid','0003'),r(7000,'blindBid','0002'),r(6000,'freeAgent','0005'),r(5990,'freeAgent','0005'),r(5000,'trade','0006'),r(4000,'commissioner','0001'),r(3000,'freeAgent','0009')];
 const items=pulseItems(rows);assert.deepEqual(items.map(i=>[i.kind,i.rows.length]),[['blindBid',2],['blindBid',1],['freeAgent',1],['freeAgent',1],['trade',1]]);
 const real=pulseItems(S.transactions.rows);assert.equal(real.length,5);for(const i of real)assert.ok(!['ir','taxi','commissioner'].includes(i.kind));
 assert.deepEqual(pulseItems(null),[]);
});
test('my path names a semifinal opponent only when the bracket rule already settles it',()=>{
 const side=s=>bothSides(s).find(b=>b.key==='championship'),games=s=>bracketGames(side(s)),{s}=playoffs({through:14}),g=games(s);
 // seeds 3 v 6 and 4 v 5: the 3 seed always outranks the other winner and the 6 seed never does; a 4 or a 5 depends on the other game
 const by=n=>side(s).seeds[n-1],own=n=>g.find(x=>['g1','g2'].includes(x.id)&&x.slots.some(t=>t.franchiseId===by(n)));
 assert.deepEqual([3,6,4,5].map(n=>nextRival(side(s),own(n),by(n))?.seed??null),[2,1,null,null]);
});
test('the rail: own wins only from the newest day, picks counted by round, and an unread offer is never none',()=>{
 const t={players:[{playerId:'1',name:'A One',position:'WR'},{playerId:'2',name:'B Two',position:'TE'}],rows:[{at:1766600000,kind:'blindBid',franchiseId:'0001',added:['p1'],removed:[],amount:5000},{at:1766600000,kind:'blindBid',franchiseId:'0002',added:['p2'],removed:[],amount:9000},{at:1766000000,kind:'blindBid',franchiseId:'0001',added:['p2'],removed:[],amount:1000}]};
 assert.match(bidResults({transactions:t},'0001').text,/^Won A One WR \$5K$/);assert.equal(bidResults({transactions:t},'0003').text,null);assert.equal(bidResults({},'0001'),null);
 const pick=(round,holderFranchiseId,year=2027)=>({year,round,holderFranchiseId}),inv={draft:{inventory:[pick(1,'0001'),pick(1,'0001'),pick(3,'0001'),pick(6,'0002'),pick(2,'0001',2028)]}};
 assert.equal(draftCapital(inv,'0001',2027),'2 × 1st, 3rd (rounds 1 to 6)');assert.equal(draftCapital(inv,'0005',2027),'No picks (rounds 1 to 6)');assert.equal(draftCapital(inv,'0001',2030),null);
 const sick=status=>({name:status,injury:{status}});assert.deepEqual(['IR','Questionable','IR-R','Out'].map(sick).sort(newsOrder).map(p=>p.injury.status),['IR-R','Out','Questionable','IR']);
 const p=(name,status,ppg,rosterStatus='ROSTER')=>({name,injury:{status},ppg,rosterStatus}),order=[p('Stash','IR-R',9,'INJURED_RESERVE'),p('Backup','Out',null),p('Long gone','IR',20),p('Star','Questionable',22),p('Regular','Out',11)].sort(newsOrder).map(x=>x.name);
 assert.deepEqual(order,['Star','Regular','Backup','Long gone','Stash'],'the players who matter most lead; one parked on injured reserve is last');
 assert.deepEqual(['Dec 27, 2026','Dec 29, 2026','Jan 10, 2027','Feb 15, 2027',null].map(d=>backText({expectedReturn:d},{season:2026,today:'2026-12-29'})),['',', expected back Dec 29, 2026',', expected back Jan 10, 2027',', through season end',''],'a return date that has passed is not shown');
 assert.equal(offersText({data:{offers:[],unread:0}}),'None waiting');assert.doesNotMatch(offersText({data:{offers:[],unread:1}}),/None/);assert.equal(offersText(null),'Not available');
});
test('an owner may put one section first; Alerts stays first and the spotlight stays near the top',()=>{
 for(const pinned of [null,'center','snapshot','news','market','pulse']){const o=homeOrder({pinned});assert.equal(o[0],'alerts');assert.equal(o[1],'spotlight');if(pinned)assert.equal(o[2],pinned);assert.equal(new Set(o).size,o.length);}
 assert.deepEqual(homeOrder({pinned:'alerts'}),homeOrder({}));
});
test('Dec 29: a team still playing sees its game first; one that is done sees UPS Center right after Alerts',()=>{
 const lead={issueAgeHours:2,featuredAgeDays:null,nextDueHours:null,liveWithinHours:null};
 const game=homeOrder({lead,stage:'game'}),done=homeOrder({lead:null,stage:'done'});
 assert.deepEqual(game.slice(0,2),['alerts','spotlight'],'even when a new issue is out');assert.ok(game.indexOf('center')>1);assert.deepEqual(done.slice(0,2),['alerts','center']);assert.ok(done.indexOf('spotlight')>1);
 for(const pinned of ['news','market','pulse','dates'])assert.equal(homeOrder({pinned,stage:'done'})[1],pinned);assert.deepEqual([...game].sort(),[...done].sort());
});
test('urgency is a word with the time left, in three treatments; a time nobody knows has no word',()=>{
 const H=3600000;assert.deepEqual([73,72,24.1,24,2.1,2,1.5,0].map(n=>levelOf(n*H).word),['Upcoming','Approaching','Approaching','High','High','Urgent','Urgent','Now']);
 assert.equal(new Set([73,72,24,2,0].map(n=>levelOf(n*H).tone)).size,3);for(const v of [null,undefined,NaN,Infinity])assert.equal(levelOf(v),null);
});
test('“No alerts” needs both lists empty and every check run; a check that didn’t run is never called clear',()=>{
 const v=(required,failed,updates)=>summaryOf({required,failed,updates});
 assert.deepEqual([v([],[],[]),v([],[],[1]),v([],[1],[]),v([],[1],[1]),v([1],[1],[1])],['noalerts','noactions','unchecked','unchecked','required']);
});
test('the strip names MFL’s home team second, the way the bracket cards do, for every playoff game on the schedule',()=>{
 // [visitor, home] from the league schedule MFL published for Weeks 15 and 16 of 2026, typed in
 const MFL={15:[['0012','0010'],['0008','0004'],['0006','0001'],['0003','0007']],16:[['0010','0005'],['0004','0009'],['0001','0011'],['0003','0002'],['0012','0008'],['0006','0007']]},games=bothSides(S).flatMap(bracketGames);
 for(const [week,pairs] of Object.entries(MFL))for(const [visitor,home] of pairs){const g=games.find(g=>g.week===Number(week)&&g.recorded&&g.slots.some(s=>s.franchiseId===home));assert.deepEqual(g.slots.map(s=>s.franchiseId),[visitor,home],week+' '+home);}
 const s=dated(eve(S)),phase=phaseOf(s,ms('2026-12-24T12:00:00-05:00'));
 for(const id of ['0008','0012'])assert.match(onPage(()=>read(Strip(s,phase,{facts:homeFacts(s,id),id}))),/No\. 6 [^·]+ at No\. 5 /,id);
});
test('the strip’s right side: a week being played shows the first lineup lock or that it isn’t known; between weeks, the next league date',()=>{
 const s=dated(eve(S)),say=t=>onPage(()=>read(Strip(s,phaseOf(s,ms(t)),{facts:homeFacts(s,'0008'),id:'0008'})));
 assert.match(say('2026-12-24T12:00:00-05:00'),/First lineup lock: Not available/);assert.doesNotMatch(say('2026-12-24T12:00:00-05:00'),/Week 16 begins/);
 assert.match(say('2026-12-22T12:00:00-05:00'),/Next .*Week 16 begins/);
 assert.deepEqual([['2026-12-23',16],['2026-12-24',16],['2026-09-08',1],['2026-09-09',1],['2026-09-16',2],['2026-09-17',2]].map(([d,w])=>weekBegun(2026,w,d)),[false,true,false,true,false,true]);
});
test('the first lineup lock is the earliest kickoff among starters still to play; one unknown kickoff means it isn’t known',()=>{
 const now=1e12,p=(kickoff,started=false)=>({kickoff,started,state:'set'}),m=list=>({now,games:{},team:()=>({starterIds:list.map((_,i)=>String(i)),lines:new Map(list.map((x,i)=>[String(i),x]))})}),H=3600000;
 assert.deepEqual(firstLock(m([p(now+50*H),p(now+47*H),p(now-H,true)]),'x'),{at:now+47*H});assert.deepEqual(firstLock(m([p(now-H,true)]),'x'),{none:true});assert.equal(firstLock(m([p(now+H),p(null)]),'x'),null);assert.equal(firstLock({...m([p(now+H)]),games:null},'x'),null);
});
test('an injury update taken from an earlier lineup says which one and why',()=>{
 const f=homeFacts(S,'0008');const last=Math.max(...S.postseason.completed.map(g=>g.week));assert.equal(f.starterWeek,last);const u=onPage(()=>alertItems(S,f,'0008')).updates.find(u=>u.kind==='Injury update');
 assert.doesNotMatch(u.title,/Week/);assert.ok(u.text.startsWith(`From this team’s Week ${last} lineup; Week ${last+1}’s couldn’t be read.`),u.text);
});
test('Home follows only the league’s own clinched and eliminated list: without it nobody is labeled',()=>{
 const s=regular(12),id='0003',say=status=>onPage(()=>read(RaceLine(status?{...s,playoffStatus:{asOf:'2027-12-07',rows:[{franchiseId:id,status}]}}:s,homeFacts(s,id),id)));
 assert.equal(officialStatus(s,id),null);assert.match(say(null),/Not available/);assert.doesNotMatch(say(null),/Clinched a|Eliminated from|In the race/);
 assert.equal(officialStatus({playoffStatus:{rows:[{franchiseId:id,status:'rebuilding'}]}},id),null,'a word the league list doesn’t use is not shown');
 assert.match(say('race'),/In the race/);assert.match(say('clinched'),/Clinched a playoff place.*Seeding/);assert.match(say('eliminated'),/Eliminated from the UPS Championship race.*first-round pick.*Rookie Draft/);
});
test('the season line points to one page while its event is on, and to nothing the rest of the year; in the playoffs the Playoffs tab is already beside it',()=>{
 const to=t=>{const x=suggestionFor(on(t));return x&&x.area+'/'+x.section;};
 assert.deepEqual(['2027-05-30T14:00:00-04:00','2027-05-31T05:30:00-04:00','2027-06-01T12:00:00-04:00','2027-08-02T12:00:00-04:00','2026-12-24T13:00:00-05:00','2027-03-10T12:00:00-05:00','2027-08-20T12:00:00-04:00'].map(to),['rookie-draft/Draft Room',null,'auctions/Room','auctions/Room',null,null,null]);
});
test('Dec 29: the last day for bids and adds is among the next dates, once, and only while it is ahead',()=>{
 const cal=day=>({snapshotDate:day,rows:[{season:2026,key:'finals',basis:'recorded',start:'2026-12-31',end:null,time:null},{season:2027,key:'offseasonOpens',basis:'recorded',start:'2027-01-08',end:null,time:'20:00'}]}),at=(day,season=2026)=>upcoming(cal(day),4,lastBidDay(season)).rows;
 assert.deepEqual(at('2026-12-29').map(r=>[r.key,r.left]),[['finals',2],['bidsStop',6],['offseasonOpens',10]]);
 assert.deepEqual([at('2026-12-29')[1].name,at('2026-12-29')[1].when],['Last day for bids and adds','Mon, Jan 4, 2027 · 9:00 PM ET']);
 assert.deepEqual(at('2027-01-05').map(r=>r.key),['offseasonOpens'],'gone once it has passed');assert.deepEqual(lastBidDay(2031),[],'a season with no time on record shows none, never a guess');
});
