// A tagged player's limits on every page that offers or prices a contract move, against made-up answers in the league server's own shape (GET /api/tag-locks).
// The rule (league_context_v1.md C8): not tagged again, not extended, no MYM and no preseason multi-year deal until he has gone through the Free Agent Auction.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {APP} from './lib/files.mjs';
import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';
import {setLeagueAnswers} from '../src/data/league_answers.js';
import {readTagLocks,heldBy,limitFrom,tagLimit,CHECK} from '../src/data/tag_limits.js';
import {officeTeam,extensionPrice,canTag,whatIf} from '../src/data/cap_team.js';
import {moveEffect} from '../src/data/plan.js';
import {extensionOf} from '../src/data/trade_core.js';
import {plannerInputs} from '../src/data/planner_inputs.js';
import {make} from '../src/data/planner.js';
import {trackerRows} from '../src/data/tag_tracker.js';
import {tagStatus} from '../src/data/tag_status.js';
import {acquisitionOf} from '../src/data/browse_model.js';
import {auctionContracts} from '../src/data/auction_contracts.js';
import {tagChoices} from '../src/data/tag_choice.js';
import {CONTRACT_LOG} from '../src/data/contract_log_2026.js';
import {unpackRow} from '../src/data/contract_log.js';
import {playerIndex} from '../src/data/player_index.js';
import {openSession} from '../src/live/session.js';
import {createReads} from '../src/live/reads.js';
import {askTagLimits,tagLimitsNote,setLive} from '../src/components/kit/act.js';
import {ask} from '../src/components/player/facts.js';
const real=readPinnedProjection(APP),HE="He was tagged for 2026, so he can't be tagged again, extended, or given a Mid-Year Multi or a preseason multi-year deal until he has gone through the Free Agent Auction. A trade, a cut or a new pickup doesn't change that (§C8).";
const WHY='He was tagged for 2026, so he can’t be tagged again, extended, or given an MYM or a preseason multi-year deal until he has gone through the Free Agent Auction. A trade, a cut or a new pickup doesn’t change that.';
const said=players=>({ok:true,season:2026,players,tags_not_recorded:['only for the commissioner']}),entry=(state,reason=HE)=>({state,rule:'',reason,season:'2026',franchise_id:'0003'});
/** What the league said, kept as the page keeps it. null: the address isn't there, or failed. */
const league=players=>{const d=players&&readTagLocks(said(players),2026);setLeagueAnswers(name=>name==='tagLocks'?d:null);};
/** One team of a made-up league: the pinned league with three of its players given made-up contracts and moves this season. */
const ME='0001',at=Date.UTC(2026,11,20)/1000,spare=real.rosters.rows.filter(r=>r.franchiseId===ME&&r.rosterStatus==='ROSTER'&&['WR','RB','TE','QB'].includes(r.position)).map(r=>r.playerId),[CLAIMED,TRADED,PLAIN]=spare;
function world(change={}){
 const s=structuredClone(real);s.sourceCommitUtc='2026-12-24T12:00:00Z';s.snapshotDate='2026-12-24';delete s.live;
 for(const id of [CLAIMED,TRADED,PLAIN])Object.assign(s.contracts.rows.find(r=>r.playerId===id),{contractStatus:id===CLAIMED?'WW':'Vet',term:1,remainingYears:1,currentSalary:7000,salarySchedule:[7000],aavSegments:[7000],tcv:7000,endSeason:2026,...change[id]});
 const move=(kind,id,more)=>({id:'t'+kind+id,kind,at,franchiseId:ME,added:['p'+id],removed:[],...more});
 s.transactions={...s.transactions,rows:[...s.transactions.rows.filter(m=>![CLAIMED,TRADED,PLAIN].some(id=>[...m.added,...m.removed].includes('p'+id))),move('blindBid',CLAIMED),move('trade',TRADED,{partnerId:'0003'}),move('blindBid',PLAIN)].sort((a,b)=>b.at-a.at)};
 return s;
}
const keys=r=>r.actions.filter(a=>a.state!=='closed').map(a=>a.key),OFFERED=['mym','extend','extendLater','tag'],offered=r=>keys(r).filter(k=>OFFERED.includes(k));
const rowOf=(s,id)=>officeTeam(s,ME).rows.find(r=>r.id===id);
test.afterEach(()=>setLeagueAnswers(null));

test('nobody is held: the pickup can have an MYM, the traded player an extension, and all three a tag',()=>{
 league({});const s=world();assert.deepEqual([CLAIMED,TRADED,PLAIN].map(id=>offered(rowOf(s,id))),[['mym','extend','tag'],['extend','tag'],['mym','extend','tag']]);
});
for(const [name,id] of [['cut and then claimed',CLAIMED],['traded',TRADED]])test('locked after he was '+name+': every page says no, with the server’s reason, and the player beside him is untouched',()=>{
 league({[id]:entry('locked')});const s=world(),team=officeTeam(s,ME),row=rowOf(s,id),other=rowOf(s,PLAIN);
 assert.notEqual(row.kind,'Tag','his contract doesn’t say it');assert.deepEqual(offered(row),[]);assert.deepEqual(offered(other),['mym','extend','tag']);
 assert.equal(row.actions.find(a=>a.key==='auction').detail,WHY+' He goes to the 2027 auction.');assert.deepEqual(row.todo,{tone:'warn',text:'Auction only'});
 assert.equal(canTag(row),false);assert.deepEqual([row.tag.ok,row.tag.price],[false,null]);assert.equal(tagStatus(team).sides.some(x=>x.can.includes(row)),false);
 for(const years of [1,2]){assert.deepEqual(extensionPrice(row,years,2026),{ok:false,reason:WHY});assert.equal(whatIf(team,row,{kind:'extend',years}).reason,WHY);assert.equal(moveEffect(team,row,{kind:'extend',years}).reason,WHY);}
 assert.equal(moveEffect(team,row,{kind:'tag'}).reason,WHY);assert.deepEqual(extensionOf(s,ME,id),{ok:false,why:WHY,options:[]});assert.equal(extensionOf(s,ME,PLAIN).why===WHY,false);
 const mark=trackerRows([team]).find(r=>r.row.id===id);assert.deepEqual([mark.state,mark.price,mark.why],['no',null,WHY]);
 // the Cap Plan, for this team and for one that would trade for him
 const D=plannerInputs(s,{franchiseId:ME}),x=D.x[id],E=make(D);assert.deepEqual([x.e1,x.e2,x.tg,x.mym],[undefined,undefined,undefined,undefined]);assert.deepEqual(D.players.find(p=>p.id===id).win,[]);
 for(const m of [{k:'ext',id,years:1},{k:'tag',id},{k:'mym',id,years:2}]){const it=E.evaluate({moves:[m]}).items[0];assert.equal(it.ok,false,m.k);assert.match(it.reason??it.why,/^The player was tagged for 2026/,m.k);}
 const free=E.evaluate({moves:[{k:'mym',id:PLAIN,years:2}]}).items[0];assert.equal(free.ok,true,free.reason??free.why);
 assert.equal(acquisitionOf({id,franchiseId:ME,contract:row.contract},{season:2026}).why,'Final contract year. He was tagged, so he can’t be extended or tagged again.');
});
test('a trade doesn’t change it for the team that gets him: the limit is his, not the team’s',()=>{
 league({[TRADED]:entry('locked')});const s=world(),to='0002';for(const list of [s.rosters.rows,s.contracts.rows])list.find(r=>r.playerId===TRADED).franchiseId=to;s.transactions.rows.find(m=>m.id==='ttrade'+TRADED).franchiseId=to;
 const row=officeTeam(s,to).rows.find(r=>r.id===TRADED);assert.deepEqual(offered(row),[]);assert.equal(extensionOf(s,to,TRADED).why,WHY);
});
for(const state of ['unclear','unreadable'])test(state+': nothing is offered, and it says a commissioner has to look',()=>{
 league({[CLAIMED]:entry(state,'The server’s own words')});const row=rowOf(world(),CLAIMED);assert.deepEqual(offered(row),[]);
 const a=row.actions.find(x=>x.key==='tagLimit');assert.deepEqual([a.state,a.say],['closed',CHECK]);assert.match(a.detail,/^Needs a commissioner check\. /);assert.deepEqual(row.todo,{tone:'quiet',text:CHECK});assert.match(extensionPrice(row,1,2026).reason,/^Needs a commissioner check/);
 assert.equal(row.actions.some(x=>x.key==='auction'),false,'not said to be going to the auction either');
});
test('two years left and held: next year’s extension isn’t offered',()=>{
 const s=world({[CLAIMED]:{term:2,remainingYears:2,salarySchedule:[7000,7000],tcv:14000,endSeason:2027}});league({});assert.deepEqual(offered(rowOf(s,CLAIMED)),['extendLater']);league({[CLAIMED]:entry('unclear')});assert.deepEqual(offered(rowOf(s,CLAIMED)),[]);
});
test('after the rollover: last season’s tag still holds until the auction is over, and only an answer about the season on screen counts',()=>{
 const lock={season:2027,players:readTagLocks(said({[CLAIMED]:entry('locked')}),2026).players};setLeagueAnswers(n=>n==='tagLocks'?lock:null);
 assert.equal(tagLimit(CLAIMED,'Vet',2027).state,'locked');assert.equal(tagLimit(CLAIMED,'Vet',2026),null,'another season’s answer isn’t used');assert.equal(tagLimit(PLAIN,'Tag',2027).tagged,true,'an old contract that still says "Tag" is held too');
 const s=world();s.season=2027;s.contracts={...s.contracts,season:2027};s.sourceCommitUtc='2027-06-01T12:00:00Z';s.snapshotDate='2027-06-01';Object.assign(s.contracts.rows.find(r=>r.playerId===CLAIMED),{endSeason:2027});assert.deepEqual(offered(rowOf(s,CLAIMED)),[]);
});
test('through the auction, won or unsold and then claimed: the server no longer lists him, and he is like anyone else',()=>{
 league({[TRADED]:entry('locked')});const s=world({[CLAIMED]:{contractStatus:'Vet-FAA'}});assert.equal(limitFrom(readTagLocks(said({}),2026),CLAIMED,'Vet-FAA'),null);assert.ok(offered(rowOf(s,CLAIMED)).includes('tag'));
 const t=world();assert.deepEqual(offered(rowOf(t,CLAIMED)),['mym','extend','tag'],'unsold, then claimed in the season');
});
test('no answer: a contract that says "Tag" is still held, everyone else is as before, and an answer that comes later is used at once',()=>{
 league(null);const s=world({[TRADED]:{contractStatus:'Tag'}});assert.deepEqual(offered(rowOf(s,TRADED)),[]);assert.equal(extensionPrice(rowOf(s,TRADED),1,2026).reason,'A tagged player can’t be extended.');assert.equal(moveEffect(officeTeam(s,ME),rowOf(s,TRADED),{kind:'tag'}).reason,'He was tagged last time, so he goes to the auction.');
 assert.deepEqual(offered(rowOf(s,CLAIMED)),['mym','extend','tag']);league({[CLAIMED]:entry('locked')});assert.deepEqual(offered(rowOf(s,CLAIMED)),[]);
});
test('an answer is used only when all of it reads as it should, and leading zeros don’t hide a player',()=>{
 for(const bad of [null,{},{ok:false},said(null),{...said({}),season:2025},said({5:{state:'clear'}}),said({5:null}),said({x:entry('locked')})])assert.throws(()=>readTagLocks(bad,2026));
 const d=readTagLocks(said({'0531':entry('locked')}),2026);assert.equal(limitFrom(d,'531',null).state,'locked');assert.equal(limitFrom(d,'0531',null).state,'locked');assert.equal(JSON.stringify(d).includes('commissioner'),false,'which tags were never recorded isn’t kept');
});
test('the preseason multi-year deal: a held player claimed in August has no years to set, in the contract window',()=>{
 const s=world({[CLAIMED]:{contractStatus:'Vet-WW'}});s.sourceCommitUtc='2026-08-25T12:00:00Z';s.snapshotDate='2026-08-25';s.transactions.rows=s.transactions.rows.filter(m=>m.at*1000<Date.UTC(2026,7,25)&&!m.added.includes('p'+CLAIMED));s.transactions.rows.unshift({id:'aug',kind:'blindBid',at:Date.UTC(2026,7,20)/1000,franchiseId:ME,added:['p'+CLAIMED],removed:[]});
 const win=()=>auctionContracts(s,officeTeam(s,ME)).wins.find(w=>w.row.id===CLAIMED);league({});assert.equal(win().state,'open');
 league({[CLAIMED]:entry('locked')});assert.deepEqual([win().state,win().why],['closed',WHY]);league({[CLAIMED]:entry('unreadable')});assert.equal(win().state,'closed');assert.match(win().why,/^Needs a commissioner check/);
});
test('an owner’s tag choice: an unsure answer sets it aside and keeps it, a locked one takes it out and says so',()=>{
 const kept=new Map(),store={get:(k,d)=>kept.has(k)?structuredClone(kept.get(k)):d,set:(k,v)=>kept.set(k,structuredClone(v)),remove:k=>kept.delete(k)},s=world(),k=tagChoices(store,ME,2027),settle=()=>{const {rows}=officeTeam(s,ME);const r=k.settle(rows.filter(canTag),rows.filter(x=>x.tagLimit?.state==='check'));return [Object.values(r.chosen).map(x=>x.id),r.dropped];};
 league({});k.choose(rowOf(s,PLAIN).tag.side,PLAIN);assert.deepEqual(settle(),[[PLAIN],[]]);league({[PLAIN]:entry('unreadable')});assert.deepEqual(settle(),[[],[]]);league({});assert.deepEqual(settle(),[[PLAIN],[]],'still his choice');league({[PLAIN]:entry('locked')});assert.deepEqual(settle(),[[],[PLAIN]]);
});
test('trading a held player whose contract is ending: the plan gives the reason and never says to extend or tag him first',()=>{
 league({[PLAIN]:entry('locked')});const s=world({[TRADED]:{contractStatus:'Tag'}}),D=plannerInputs(s,{franchiseId:ME}),E=make(D),get=[...E.start('0002').values()].find(r=>r.y.length>2&&!r.taxi).id;
 for(const id of [PLAIN,TRADED]){const it=E.evaluate({moves:[{k:'trade',fid:'0002',out:[id],in:[get],po:[],pi:[],cs:0,cg:0}]}).items[0],why=it.reason??it.why;assert.equal(it.ok,false);assert.doesNotMatch(why,/Extend or tag first/);assert.match(why,id===PLAIN?/until the player has gone through|was tagged for 2026/:/can’t be extended or tagged again/);}
});
test('the note that limits couldn’t be read stays through every new try, goes when they can, and one page’s trouble doesn’t keep an answer from another',async()=>{
 const real=Date.now,address=new URL('https://site.example/'),kept=new Map();let ahead=0,status=404;Date.now=()=>real()+ahead;const quiet=console.error;console.error=()=>{};
 try{
  const env={location:{get href(){return address.href;}},history:{replaceState(){}},crypto:globalThis.crypto,localStorage:{getItem:k=>kept.get(k)??null,setItem:(k,v)=>kept.set(k,v),removeItem:k=>kept.delete(k)},addEventListener(){}};
  const connect=async()=>{await new Promise(r=>setTimeout(r,3));return {ok:status<300,status,headers:{get:()=>null},text:async()=>JSON.stringify(status<300?said({}):{ok:false})};};
  const session=openSession({env,config:{workerBase:'https://league.example',leagueId:'74598',season:'2026'},connect});setLive({connected:true,session,reads:createReads({phone:session.phone}),actions:{sending:()=>false}});
  let drawn=0;const look=async()=>{askTagLimits(()=>{drawn++;});const first=tagLimitsNote();await new Promise(r=>setTimeout(r,40));return [Boolean(first),Boolean(tagLimitsNote())];};
  assert.deepEqual(await look(),[false,true]);for(let i=0;i<3;i++){ahead+=3e5;assert.deepEqual(await look(),[true,true],'try '+(i+2));}status=200;ahead+=3e5;assert.deepEqual(await look(),[true,false],'read again: the note goes');
  assert.equal(drawn,1,'no page is drawn again for a try that failed; one is when who is held changes');ahead+=3e5;await look();assert.equal(drawn,1,'nor for the same answer again');
  let heard=0;ask('schedule',{},()=>{throw new Error('made up');});ask('schedule',{},()=>{heard++;});await new Promise(r=>setTimeout(r,40));assert.equal(heard,1);
 }finally{Date.now=real;console.error=quiet;setLive(null);}
});
const DAY=d=>Date.parse(d+'T16:00:00Z')/1000,TAGGED=[...new Set(CONTRACT_LOG.rows.map(unpackRow).filter(r=>r.kind==='tag'&&!r.void).map(r=>r.player))];
/** A made-up league copy: MFL's log for one player, the auction's days, and the day the log was read. */
const copy=(id,moves,{season=2026,read='2026-12-24',opens='2026-07-25',ends='2026-08-04',deadline='2026-09-06',held=true,team=[]}={})=>({season,snapshotDate:'2030-01-01',calendar:{rows:[{season,key:'freeAgentAuction',start:opens,end:ends},{season,key:'contractDeadline',start:deadline,end:null}]},
 rosters:team&&{rows:team.map(playerId=>({playerId}))},transactions:{snapshotDate:read,rows:[...(held&&opens?[['on','freeAgentAuction',opens,'99999']]:[]),...moves].map(([side,kind,at,who=id])=>({kind,at:typeof at==='number'?at:DAY(at),added:side==='on'?['p'+who]:[],removed:side==='off'?['p'+who]:[]}))}});
test('no answer: everyone tagged this season is held, unless MFL’s log shows he went through the Free Agent Auction after his tag, sold or unsold; an answer always decides',()=>{
 assert.equal(TAGGED.length,10,'all ten 2026 tags');setLeagueAnswers(null);const id=TAGGED[0],state=(moves,o,type='WW')=>tagLimit(id,type,2026,copy(id,moves,o))?.state??'clear';
 const pool=['off','freeAgent','2026-07-20'],yes={
  'won there':[pool,['on','freeAgentAuction','2026-07-27']],'won there, then cut':[pool,['on','freeAgentAuction','2026-07-27'],['off','freeAgent','2026-10-01']],
  'cut before it, never bid on':[pool],'cut before it, unsold, picked up in September':[pool,['on','blindBid','2026-09-10']],'picked up and cut again before it, unsold':[['off','freeAgent','2026-06-20'],['on','freeAgent','2026-06-25'],pool]};
 const no={
  'never moved':[],'cut during the season':[['off','blindBid','2026-11-05']],'cut and picked up again before it':[['off','freeAgent','2026-06-20'],['on','freeAgent','2026-06-25']],'traded before it':[['off','trade','2026-07-20']],
  'off and on in one second':[['off','commissioner','2026-07-20'],['on','commissioner','2026-07-20']],'cut on its first day, no hour kept':[['off','freeAgent','2026-07-25']],'on its first day, cut before and picked up':[pool,['on','freeAgent','2026-07-25']],
  'moved only before his tag':[['off','freeAgent',1000],['on','freeAgentAuction',2000]],'injured reserve':[['off','ir','2026-07-20']],'won in the other auction':[['on','expiredRookieAuction','2026-05-27']],
  'added while it ran, no win':[pool,['on','freeAgent','2026-07-30']],'added on its last day':[pool,['on','freeAgent','2026-08-04']],'cut after it, so he was on a team':[pool,['off','freeAgent','2026-08-20']],'traded after it':[pool,['on','trade','2026-08-20']],'put on injured reserve after it':[pool,['on','ir','2026-08-20']]};
 for(const [name,moves] of Object.entries(yes))assert.equal(state(moves),'clear',name);for(const [name,moves] of Object.entries(no))assert.equal(state(moves),'check',name);
 // what can't be told is held: the auction still running, no dates, dates out of order, no log
 assert.equal(state([pool],{read:'2026-08-04'}),'check');assert.equal(state([pool],{opens:null}),'check');assert.equal(state([pool],{ends:null}),'clear','the contract deadline comes after it');assert.equal(state([pool],{ends:null,deadline:null}),'check');assert.equal(state([pool],{ends:'2026-07-01'}),'check');assert.equal(state([pool],{read:null}),'check');
 // nothing shows it was held, he is on a team the log never put him on, or the rosters aren't there
 assert.equal(state([pool],{held:false}),'check');assert.equal(state([pool],{team:[id]}),'check');assert.equal(state([pool,['on','blindBid','2026-09-10']],{team:[id]}),'clear');assert.equal(state([pool],{team:null}),'check');
 assert.equal(tagLimit(id,'WW',2026,null).state,'check');assert.equal(tagLimit(id,'Vet-FAA',2026,copy(id,[])).state,'check','the word on a contract isn’t a win on record');assert.equal(tagLimit(id,'Vet-Tag',2026,copy(id,[])).state,'locked');assert.equal(tagLimit(id,'Tag',2026,copy(id,[pool,['on','freeAgentAuction','2026-07-27']])).state,'locked');
 // the next season's copy: its auction's date going by, or the word "FAA", says nothing about him; his own moves do
 const next={season:2027,opens:'2027-07-31',ends:'2027-08-10',deadline:'2027-09-05'},then=(moves,read,type='WW')=>tagLimit(id,type,2027,copy(id,moves,{...next,read}))?.state??'clear';
 for(const [read,type] of [['2027-03-01','WW'],['2027-03-01','Vet-FAA'],['2027-12-01','WW'],['2027-12-01','Vet-FAA']])assert.equal(then([],read,type),'check',read+type);
 assert.equal(then([['off','freeAgent','2027-07-20']],'2027-08-11'),'clear','unsold');assert.equal(then([['off','freeAgent','2027-07-20']],'2027-08-10'),'check','still running');assert.equal(then([['on','freeAgentAuction','2027-08-02']],'2027-08-03'),'clear','won');assert.equal(then([['off','freeAgent','2027-09-20']],'2027-12-01'),'check','cut after it');
 assert.match(tagLimit(id,'WW',2026,copy(id,[])).why,/^Needs a commissioner check/);assert.equal(tagLimit(id.padStart(6,'0'),'WW',2026,copy(id,[])).state,'check');assert.equal(tagLimit(PLAIN,'WW',2026,copy(PLAIN,[])),null);
 league({});for(const x of TAGGED)assert.equal(tagLimit(x,'WW',2026),null,'the league says he is clear');league({[id]:entry('locked')});assert.equal(state(yes['won there']),'locked');setLeagueAnswers(null);
});
test('no answer: the ten real 2026 tags against the pinned league copy',()=>{
 setLeagueAnswers(null);const x=playerIndex(real),of=id=>tagLimit(id,x.byId.get(id)?.contract?.contractStatus,2026,real)?.state??'clear',by=w=>TAGGED.filter(id=>of(id)===w).sort();
 assert.deepEqual(by('locked'),['13198','15237','15253','15256','15287']);assert.deepEqual(by('check'),['15001','16241'],'cut during the season, so not through it yet');assert.deepEqual(by('clear'),['12616','13130','15762'],'won there');
});
test('past contracts never decide a limit, and nobody else decides one by the word on a contract',()=>{
 assert.doesNotMatch(fs.readFileSync(path.join(APP,'src/data/tag_limits.js'),'utf8'),/import[^;]*contract_history|tag_past/);
 const files=['data/plan.js','data/trade_core.js','data/cap_team.js','data/browse_model.js','data/tag_tracker.js','components/player/watchlist_page.js','components/market/finds.js'];for(const f of files)assert.match(fs.readFileSync(path.join(APP,'src',f),'utf8'),/tag_limits\.js|tagLimit|s\.limit/,f);
});
