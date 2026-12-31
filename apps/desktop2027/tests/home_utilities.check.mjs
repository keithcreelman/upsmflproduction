// Home's dates, starters and news parts, the lead rule on league data, and the utility pages that aren't connected.
import test from 'node:test';
import assert from 'node:assert/strict';
import {APP,srcFiles,read as readFile} from './lib/files.mjs';
import {readPinnedProjection,readPinnedArticles} from '../scripts/lib/hosted_snapshot.mjs';
import {onPage,read} from './lib/planner_page.mjs';
import {upcoming,daysLeft,myStarters,mentions,leadFacts} from '../src/components/home/home_more.js';
import {leadRuleHolds} from '../src/screens/home_order.js';
import {classicFor,proposalText,messageText,GUIDES,ALERT_KINDS,Propose,Messages,OnMfl} from '../src/components/rules/help_more.js';
import {helpPlace,HELP_TABS} from '../src/components/rules/rulebook.js';
import {sitePages} from '../src/data/site_pages.js';
const S=readPinnedProjection(APP),A=readPinnedArticles(APP,S);
test('league dates: soonest first, days counted by the calendar, expected dates marked, unset dates named and never guessed',()=>{
 // the league's own dates, typed in; days are counted here from whole days, not with the page's code. The copy's date moves every time it is refreshed
 const at=S.calendar.snapshotDate,days=d=>Math.round((Date.UTC(...d.split('-').map((n,i)=>i===1?n-1:+n))-Date.UTC(...at.split('-').map((n,i)=>i===1?n-1:+n)))/864e5);
 assert.equal(Date.UTC(2027,4,27)-Date.UTC(2026,11,22),156*864e5,'9+31+28+31+30+27');
 const {rows,unset}=upcoming(S.calendar),due=[['playoffs2','2026-12-24',false],['finals','2026-12-31',false],['offseasonOpens','2027-01-08',false],['tagDeadline','2027-05-27',false],['rookieDraft','2027-05-30',false],['expiredRookieAuction','2027-05-31',false],['cutDeadline','2027-07-29',false]];
 assert.deepEqual(rows.map(r=>[r.key,r.left,r.expected]),due.filter(([,d])=>d>=at).slice(0,4).map(([k,d,e])=>[k,days(d),e]));
 const guess=upcoming({snapshotDate:at,rows:[{season:2028,key:'rookieDraft',basis:'rule',start:'2028-05-28',end:null,time:null}]});assert.equal(guess.rows[0].expected,true,'a date from the rule alone is marked expected');
 assert.deepEqual(unset,['2027 Preseason MYM deadline','2027 Preseason extension deadline','2027 Trade deadline']);assert.deepEqual([0,1,5].map(daysLeft),['Today','Tomorrow','In 5 days']);
 const opens=rows.find(r=>r.key==='offseasonOpens');assert.deepEqual([opens.name,opens.when],['2027 offseason opens','Fri, Jan 8, 2027 · 8:00 PM ET']);assert.doesNotMatch(JSON.stringify(rows),/tags? (is|are|window|open)/i,'the offseason opening says nothing about tags');
 const run=upcoming({snapshotDate:'2026-07-27',rows:[{season:2026,key:'freeAgentAuction',basis:'recorded',start:'2026-07-25',end:'2026-08-04',time:null}]});assert.equal(run.rows[0].text,'Under way');
});
const before=week=>({...S,postseason:{currentWeek:week,completed:S.postseason.completed.filter(g=>g.week<week),upcoming:S.postseason.completed.filter(g=>g.week===week).map(({week,franchiseA,franchiseB})=>({week,franchiseA,franchiseB}))}});
test('my starters: 18 with this week’s points while games are on, else the newest finished week; a missing score stays missing',()=>{
 // changed December 25, 2026: once a week has begun, it is this week's starters, with or without a score; last week's only until then
 const eve=before(16),day=d=>({...eve,snapshotDate:d,liveWeek:undefined}),now=myStarters({...day('2026-12-24'),liveLineups:{week:16,rows:[{franchiseId:'0008',starters:['1','2']}]}},'0008',16);assert.deepEqual([now.week,now.live,now.rows.map(p=>[p.id,p.points])],[16,true,[['1',null],['2',null]]]);
 assert.deepEqual([myStarters({...day('2026-12-24'),live:{teams:1},liveLineups:undefined},'0008',16)].map(x=>[x.week,x.rows]),[[16,null]],'a lineup that couldn’t be read is said, never last week’s in its place');
 const copy=myStarters({...day('2026-12-24'),live:undefined,liveLineups:undefined},'0008',16);assert.deepEqual([copy.week,copy.missing],[15,16],'a dated copy says which week it is missing');
 const last=myStarters(day('2026-12-23'),'0008',16);assert.equal(last.week,15);assert.equal(last.live,false);assert.equal(last.rows.length,18);
 const total=S.postseason.completed.find(g=>g.week===15&&[g.franchiseA,g.franchiseB].includes('0008')),own=total.franchiseA==='0008'?total.pointsA:total.pointsB;
 assert.ok(Math.abs(last.rows.reduce((t,p)=>t+p.points,0)-own)<0.051,'the starters add up to the team’s score');
 const live={...eve,liveWeek:{week:16,readAt:1,teams:[{franchiseId:'0008',started:true,playing:1,players:[{playerId:'1',points:7.5,state:'playing'},{playerId:'2',points:null,state:'set'}]}]}};
 assert.deepEqual(myStarters(live,'0008',16).rows.map(p=>p.points),[7.5,null]);
});
test('UPS Center mentions name only sections that really hold the team or its players',()=>{
 const list=mentions(S,'0005',A);assert.ok(list.length);for(const m of list)assert.ok(JSON.stringify(A.issues.find(a=>a.id===m.issue.id).sections.find(s=>s.title===m.section)).includes(m.names[0].split(' ').at(-1)));
});
test('a new issue leads Home only when it is fresh, nothing is due within a day and no game could be on',()=>{
 const on=(publishedOn,day,open=true)=>({snapshotDate:day,calendar:{snapshotDate:day,rows:[{season:2027,key:'rookieDraft',basis:'rule',start:'2027-05-30',end:null,time:null}]},center:{snapshotDate:day,issues:[{id:'2026-wk14-ups-center',kind:'weekly',week:14,publishedOn,sections:[]}]}}),holds=(s,open=true)=>leadRuleHolds(leadFacts(s,{week:15,open}));
 assert.equal(holds(on('2026-12-15','2026-12-15')),true);      // Tuesday, the day it came out
 assert.equal(holds(on('2026-12-15','2026-12-17')),false);     // two days old
 assert.equal(holds(on('2026-12-10','2026-12-10')),false);     // Thursday of an open week: games may be on
 assert.equal(holds(on('2026-12-10','2026-12-10'),false),true);// the same day with no week open
 const due=on('2026-12-15','2026-12-15');due.calendar.rows[0].start='2026-12-16';assert.equal(holds(due),false);
});
test('pages that need the league server say so, and nothing in them can send',()=>{
 onPage(()=>{assert.match(read(Propose()),/Votes aren’t connected here/);assert.match(read(Propose()),/Not connected/);assert.match(read(Messages()),/It isn’t saved or sent/);assert.match(read(OnMfl()),/MFL may ask you to sign in/);});
 const code=srcFiles('.js').filter(f=>/help_more\.js$|home_more\.js$|center_front\.js$/.test(String(f)));assert.equal(code.length,3);for(const f of code)assert.doesNotMatch(readFile(f),/fetch\(|XMLHttpRequest|sendBeacon|WebSocket/);
 assert.equal(proposalText({title:'T',change:'C',why:''}),'Rule proposal: T\n\nWhat would change:\nC');assert.equal(messageText({to:'Whole league',text:'Hi'}),'To: Whole league\n\nHi');
 assert.deepEqual(ALERT_KINDS.map(k=>k[1]),['Transactions','Draft activity','Auction notices','Player news','League activity','UPS Center']);
});
test('trade offers on Home: only offers made to me are counted, and one that can’t be read is never “none”',async()=>{
 const {offersText}=await import('../src/components/home/rail.js'),of=(offers,unread=0)=>offersText({state:'ready',data:{offers,unread}}),to={incoming:true},from={incoming:false};
 assert.equal(of([to,from]),'1 offer waiting for your answer');assert.equal(of([from]),'None waiting');assert.equal(of([],1),'1 offer couldn’t be read. Check MFL');assert.equal(of([to,to],1),'2 offers waiting for your answer, and 1 offer couldn’t be read. Check MFL');
 for(const r of [null,{state:'unavailable',data:null},{state:'failed'}])assert.equal(offersText(r),'Not available');
});
test('the footer offers the MFL page for the same job, and guides open pages that exist',()=>{
 for(const [hash,page] of [['#/game-day/my-matchup','lineup'],['#/market/free-agents','add_drop'],['#/market/trade-war-room','MODULE=MESSAGE6'],['#/auctions/prepare','O=43'],['#/calendar','O=123']])assert.ok(classicFor(hash).href.includes(page),hash);
 assert.equal(classicFor('#/home'),null);
 const pages=new Set(sitePages([]).map(p=>p.href));for(const [job,,[,href]] of GUIDES)assert.ok(pages.has(href),job);
 assert.equal(helpPlace('#/rules-help/rule-changes').tab,'Proposals and changes');for(const t of HELP_TABS)assert.equal(helpPlace('#/rules-help/'+t.toLowerCase().replace(/[^a-z]+/g,'-').replace(/-$/,'')).tab,t);
});
test('news and depth charts use the league server’s real answer, match by MFL id only, and say when they aren’t connected',async()=>{
 const {normalizeNews,normalizeDepth}=await import('../../../worker/src/nfl_research.js'),{storiesAbout,depthPlaces,Stories}=await import('../src/components/home/home_more.js');
 const mine=S.rosters.rows.filter(r=>r.franchiseId==='0008').slice(0,2).map(r=>r.playerId),map={11:mine[0],22:mine[1]};
 const art=(id,day,athlete,href)=>({id,type:'HeadlineNews',headline:'Story '+id,published:'2026-12-'+day+'T10:00:00Z',links:{web:{href}},categories:[{type:'athlete',athleteId:athlete,description:'Someone'}]});
 const items=normalizeNews({articles:[art(1,20,11,'https://www.espn.com/nfl/story/_/id/1'),art(2,22,22,'https://www.espn.com/nfl/story/_/id/2'),art(3,23,99,'https://www.espn.com/nfl/story/_/id/3')]},map),news={ok:true,source:'espn',items};
 assert.ok(items.length>=2,'the server’s own reducer kept them');
 assert.deepEqual(storiesAbout(news,mine).map(s=>s.headline),['Story 2','Story 1']);assert.deepEqual(storiesAbout({ok:true,items:[{...items[0],link:'https://evil.example/x',athletes:[{mfl:mine[0]}]}]},mine).map(s=>s.href),[null]);
 for(const bad of [null,{ok:false},{ok:true}])assert.equal(storiesAbout(bad,mine),null);
 const groups=normalizeDepth({depthchart:[{name:'Offense',positions:{rb:{position:{abbreviation:'RB'},athletes:[{id:99,displayName:'A'},{id:11,displayName:'B'}]}}}]},map).groups;
 assert.deepEqual([...depthPlaces({ok:true,teams:{AAA:groups}},mine)],[[mine[0],{slot:'RB',place:2}]]);assert.equal(depthPlaces(null,mine),null);
 // a row without a list of players, or a team without charts, is passed over and the rest still counts
 assert.deepEqual([...depthPlaces({ok:true,teams:{AAA:[{rows:[{slot:'QB'},{slot:'WR',players:null},null]},null,...groups],BBB:null,CCC:{}}},mine)],[[mine[0],{slot:'RB',place:2}]]);
 onPage(()=>{const bad=read(Stories(S,'0008',{depthState:'failed'}));assert.match(bad,/Depth charts couldn’t be read/);assert.doesNotMatch(bad,/Depth charts don’t reach this site/);assert.match(read(Stories(S,'0008',{depthState:'loading'})),/Reading the depth charts/);
  assert.match(read(Stories(S,'0008',{depth:{ok:true,at:Date.parse('2026-12-24T19:26:00Z'),teams:{AAA:groups}}})),/as of Thu Dec 24, 2:26 PM ET/);});
 onPage(()=>{assert.match(read(Stories(S,'0008')),/Not connected.*News stories.*Not connected.*Depth charts/s);assert.match(read(Stories(S,'0008',{news:{ok:true,items:[]}})),/No recent story names one of your players/);});
});
