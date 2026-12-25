// The rooms' connection to the room server: what is asked and how often, what is private, and what a request is called. No network: the answers are written here.
// Whole practice events against the real server code are in tests/rehearsal/.
import test,{mock} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {APP} from './lib/files.mjs';
import {createFeed,waitFor,LOST,GONE_AFTER} from '../src/live_rooms/server_feed.js';
import {ROOMS_SERVER} from '../src/live_rooms/connection.js';
import {auctionFrom,mostOn,whyNotBid,whyNotNominate,noticesBetween} from '../src/live_rooms/auction_model.js';
import {LEADS_COUNT_TOWARD_LIMIT} from '../src/live_rooms/rules.js';
import {SENDS_ENABLED} from '../src/live/actions.js';
import relay from '../hosted-live/read_relay.js';
const ET=t=>Date.parse(t+':00-04:00'),NOON=ET('2027-08-01T12:00'),MIN=60000,settle=()=>new Promise(r=>setImmediate(r)),idle=async()=>{for(let i=0;i<12;i++)await settle();};
const EVENT={id:'faa',opensAt:ET('2027-07-31T12:00'),lastNominationDay:'2027-08-09',contractDeadline:ET('2027-09-05T23:59'),until:ET('2027-08-11T12:00')};
const TEAMS=Array.from({length:12},(_,i)=>String(i+1).padStart(4,'0'));
const teamRow=(team,more={})=>({team,roomAtMost:200000,size:14,taxi:0,ir:0,unknownPositions:0,counts:{QB:1,RB:3,WR:3,TE:1,PK:1,PN:1,DL:1,LB:2,DB:1},salary:90000,adjustments:0,...more});
const nominated=(player,team,at=NOON-60*MIN)=>[at/1000,'N',team,player,1000,null];
/** A server made of answers. now moves with the test's own clock. */
function pretend({records=[nominated('90001','0002')],mine={},board=true}={}){
 const s={now:NOON,asked:[],posts:[],version:1,records,mine:{team:'0001',actions:{on:true,why:null},waiting:[],maximumsRead:true,maximums:{},yourPushes:[],...mine},onPost:null,onReceipt:null,extra:{},again:()=>({in:42000,sooner:22000,soonerFor:{teams:[],players:[]}}),down:false,teams:TEAMS.map(t=>teamRow(t))};
 s.receipt=(b,more)=>({id:b.id,event:'faa',kind:b.kind,team:s.mine.team,target:b.pick??b.player,player:b.player,step:'confirmed',word:'x',why:null,code:null,done:true,madeAt:s.now,sentAt:s.now,doneAt:s.now,byCommissioner:false,...more});
 s.ask=async(method,where,body)=>{s.asked.push([method,where]);if(s.down)throw Error('down');
  if(where.startsWith('faa/board')||where.startsWith('draft/board')){const since=Number(/since=(\d+)/.exec(where)?.[1]??0);return {status:200,body:!board?{ok:true,status:'no_board',message:'Not open yet.',asOf:s.now,readAgain:s.again()}:{ok:true,status:since===s.version?'no_change':'ok',version:s.version,asOf:s.now,mflReadAt:s.now,behind:false,readAgain:s.again(),...(since===s.version?{}:{board:{event:EVENT,records:s.records,teams:s.teams,teamsReadAt:s.now}}),...s.extra}};}
  if(where.endsWith('/mine'))return s.mine===null?{status:401,body:{ok:false,status:'refused',reason:'unauthenticated',message:'Sign in to MFL to see this.'}}:{status:200,body:{ok:true,status:'ok',event:'faa',asOf:s.now,...s.mine}};
  if(where.endsWith('/requests')){s.posts.push(body);return s.onPost(body);}
  return s.onReceipt(where,body,method);};
 return s;
}
const feedOf=(server,more={})=>createFeed({server,id:'faa',real:()=>server.now,...more});
const REQ=(n,more={})=>({id:'request-000'+n,kind:'bid',team:'0001',target:'90001',amount:7000,...more});

test('every build has no room server, and sending is off',()=>{assert.equal(ROOMS_SERVER,null);assert.equal(SENDS_ENABLED,false);
 const file=fs.readFileSync(path.join(APP,'src/live_rooms/connection.js'),'utf8').replace(/^\s*\/\/.*$/gm,'').trim();assert.equal(file,'export const ROOMS_SERVER = null;');});
test('one request, one POST: the same press again gives the same answer, and a lost answer is asked about, never sent again',async()=>{
 const s=pretend(),f=feedOf(s);await f.look();s.onPost=b=>({status:200,body:{ok:true,status:'ok',request:s.receipt(b)}});s.mine.maximums={90001:7000};
 const [a,b]=await Promise.all([f.desk.submit(REQ(1)),f.desk.submit(REQ(1))]);assert.equal(s.posts.length,1);assert.deepEqual([a.step,a.status,b.step],['confirmed','Leading','confirmed']);
 s.onPost=()=>{throw Error('lost');};s.onReceipt=where=>({status:200,body:{ok:true,request:s.receipt({id:where.split('/')[1],kind:'bid',player:'90001'})}});
 const c=await f.desk.submit(REQ(2));assert.equal(c.step,'confirmed');assert.equal(s.posts.length,2);assert.equal(s.asked.filter(x=>x[1]==='requests/request-0002').length,1);
});
test('no trace on the server: not confirmed for a minute, then never sent. The clock starts when the press ended',async()=>{
 const s=pretend(),f=feedOf(s);await f.look();s.onPost=()=>{throw Error('lost');};s.onReceipt=()=>({status:404,body:{ok:false,status:'refused',reason:'no_request',message:'No such request.'}});
 const r=await f.desk.submit(REQ(1));assert.equal(r.step,'not_confirmed');assert.equal(f.desk.moneyKnown('0001'),false);
 const again=await f.desk.submit(REQ(2));assert.equal(again.step,'refused');assert.match(again.why,/isn’t settled/);assert.equal(s.posts.length,1);
 s.now+=GONE_AFTER-1000;assert.equal((await f.desk.recheck('request-0001')).step,'not_confirmed');s.now+=2000;const end=await f.desk.recheck('request-0001');assert.equal(end.step,'not_made');assert.match(end.why,/never reached the server/);assert.equal(s.posts.length,1);
});
test('an answer that isn’t the server’s own is no answer: a web page, a server error or a 200 for another request never settles anything',async()=>{
 for(const odd of [{status:200,body:null},{status:502,body:'<html>'},{status:503,body:{ok:false,status:'unavailable',message:'x'}},{status:200,body:{ok:true,request:{id:'somebody-else',step:'confirmed'}}},{status:200,body:{ok:true,request:{id:'request-0001',step:'something new',why:null,code:null}}}]){
  const s=pretend(),f=feedOf(s);await f.look();s.onPost=()=>odd;s.onReceipt=()=>odd;const r=await f.desk.submit(REQ(1));assert.equal(r.step,'not_confirmed',JSON.stringify(odd));assert.equal(s.posts.length,1);}
});
test('a bid of the team’s that can’t be told apart from this one ends as “on MFL”, never Confirmed, and lets the next one go',async()=>{
 for(const [i,kind] of [[1,'bid'],[2,'nominate']]){const s=pretend(),f=feedOf(s);await f.look();s.mine.maximums={90001:7000};s.onPost=b=>({status:200,body:{ok:true,request:s.receipt(b,{step:'on_mfl',code:'team_bid_seen'})}});
  const r=await f.desk.submit(REQ(i,{kind}));assert.deepEqual([r.word,r.notMatched,r.status,r.done],['A bid by your team is on MFL',true,null,true]);assert.match(r.why,/can’t tell whether it’s this one/);assert.doesNotMatch(r.word+r.why,/confirm/i);assert.deepEqual(f.desk.waiting('0001'),[]);assert.equal(f.desk.moneyKnown('0001'),true);}
});
test('a bid whose answer was lost: still being checked, then settled by the server’s own times with no press, and never sent again',async()=>{
 mock.timers.enable({apis:['setInterval','setTimeout']});
 try{const s=pretend(),f=feedOf(s);s.onReceipt=()=>({status:404,body:null});f.watch(()=>true);await idle();
  const open=more=>s.receipt({id:'request-0001',kind:'bid',player:'90001'},{step:'not_confirmed',code:'unclear',why:'MFL hasn’t confirmed this. Check before you try again.',done:false,...more});
  s.onPost=()=>{s.mine.waiting=[open()];s.mine.readAgain={in:10000,id:'request-0001',check:false};return {status:200,body:{ok:true,readAgain:{in:10000,id:'request-0001',check:false},request:open()}};};
  const r=await f.desk.submit(REQ(1));assert.deepEqual([r.step,r.done,r.fromServer],['not_confirmed',false,true]);assert.doesNotMatch(r.why,/fail|try again/i);
  const from=s.asked.length,at=[];s.onReceipt=(where,body,method)=>{const age=s.now-NOON;at.push([method,where,Math.round(age/1000),body]);
   if(age<120000)return {status:200,body:{ok:true,readAgain:{in:10000,id:'request-0001',check:age>=110000},request:open({code:'team_bid_seen'})}};
   s.mine.waiting=[];s.mine.readAgain=null;return {status:200,body:{ok:true,readAgain:null,request:open({step:'on_mfl',code:'team_bid_seen',done:true})}};};
  for(let i=0;i<150;i++){s.now+=1000;mock.timers.tick(1000);await settle();await settle();await settle();}
  assert.ok(at.length>=11&&at.length<=13,'every ten seconds, as the server said: '+at.length);assert.deepEqual([...new Set(at.slice(0,-1).map(x=>x[0]))],['GET']);assert.deepEqual(at.at(-1).slice(0,2),['POST','requests/request-0001/check']);assert.ok(at.every(x=>x[3]===undefined),'nothing goes with a check');
  assert.deepEqual(f.news().map(x=>[x.id,x.step]),[['request-0001','on_mfl']]);assert.equal(s.posts.length,1);assert.deepEqual(f.desk.waiting('0001'),[]);assert.ok(from<s.asked.length);f.stop();
 }finally{mock.timers.reset();}
});
test('a player this team released, with no contract on record: the page says to ask the commissioner, never that he was under contract',async()=>{
 const s=pretend(),f=feedOf(s);await f.look();s.onPost=b=>({status:200,body:{ok:true,request:s.receipt(b,{step:'refused',code:'own_cut_unknown',why:'You released him this offseason and his contract then isn’t on record. Ask the commissioner first.'})}});
 const r=await f.desk.submit(REQ(1));assert.equal(r.done,true);assert.match(r.why,/Ask the commissioner/);assert.doesNotMatch(r.why,/under contract/);assert.notEqual(r.status,'Leading');
});
test('a busy room doesn’t put off the check of a request that isn’t settled: the own view is read again and again, and the check still comes when it was due',async()=>{
 mock.timers.enable({apis:['setInterval','setTimeout']});
 try{const s=pretend(),f=feedOf(s),open=s.receipt({id:'request-0001',kind:'bid',player:'90001'},{step:'not_confirmed',code:'unclear',why:'x',done:false}),checks=[];
  s.mine.waiting=[open];s.mine.readAgain={in:60000,id:'request-0001',check:true};s.onReceipt=(where,body,method)=>{checks.push([method,(s.now-NOON)/1000]);s.mine.waiting=[];s.mine.readAgain=null;return {status:200,body:{ok:true,readAgain:null,request:{...open,step:'not_made',code:'not_made',why:'MFL doesn’t have it. Nothing was changed.',done:true}}};};
  f.watch(()=>true);await idle();for(let i=0;i<200;i++){s.now+=1000;mock.timers.tick(1000);if(i%20===0){s.version++;f.look();}await settle();await settle();await settle();}
  assert.deepEqual(checks.map(x=>x[0]),['POST']);assert.ok(checks[0][1]>=60&&checks[0][1]<=62,'due after 60 seconds, asked after '+checks[0][1]);f.stop();
 }finally{mock.timers.reset();}
});
test('a pick names the team that had it when the window opened and its spot; each refusal says what to do in plain words',async()=>{
 for(const [code,words] of [['not_your_pick',/isn’t yours any more.*Nothing was sent.*open the pick again/],['pick_moved',/doesn’t have this pick any more.*Nothing was sent/],['not_this_pick',/isn’t the pick on the clock any more.*Nothing was sent/]]){
  const s=pretend(),f=feedOf(s,{id:'draft'});await f.look();s.onPost=b=>({status:200,body:{ok:true,request:s.receipt(b,{step:'refused',code,why:'server words'})}});
  const r=await f.desk.submit({id:'request-0001',kind:'pick',team:'0001',target:'2.07',player:'90050'});assert.deepEqual(s.posts,[{id:'request-0001',kind:'pick',team:'0001',player:'90050',pick:'2.07'}]);assert.equal(r.step,'refused');assert.match(r.why,words);}
 const s=pretend(),f=feedOf(s,{id:'draft'});await f.look();s.onPost=()=>({status:400,body:{ok:false,status:'refused',reason:'team_missing',message:'Say which team this pick is for. Nothing was sent.'}});const r=await f.desk.submit({id:'request-0002',kind:'pick',team:'0001',target:'2.07',player:'90050'});assert.equal(r.step,'refused');assert.match(r.why,/didn’t say whose pick it was.*Nothing was sent/);
});
test('the commissioner’s page never holds another team’s request, only how many need attention: no team, player or kind',async()=>{
 const theirs={id:'request-9999',kind:'bid',team:'0005',target:'90077',player:'90077',step:'not_confirmed',why:'x',code:'unclear',done:false,madeAt:NOON,byCommissioner:false};
 const s=pretend({mine:{team:'0008',waiting:[theirs],commissioner:{problems:['p'],notConfirmedCount:2,notConfirmed:[{team:'0005',player:'90077',kind:'bid',sentAt:NOON}]}}}),f=feedOf(s);await f.look();
 assert.deepEqual(f.desk.waiting('0008'),[]);assert.deepEqual(f.desk.holds('0008'),[]);assert.equal(f.desk.moneyKnown('0008'),true);assert.doesNotMatch(JSON.stringify(f.own('0008')),/90077|0005|commissioner|problems/);assert.equal(f.own('0008').othersUnsettled,2);
 s.mine.commissioner={problems:[],notConfirmedCount:0,notConfirmed:null};await f.readOwn();assert.equal(f.own('0008').othersUnsettled,0);s.mine.commissioner={problems:[],notConfirmedCount:null,notConfirmed:null};await f.readOwn();assert.equal(f.own('0008').othersUnsettled,null,'an open auction has no count, and that is never 0');delete s.mine.commissioner;await f.readOwn();assert.equal(f.own('0008').othersUnsettled,null);
});
test('an end that “not changed” would tell wrongly has its own words: another selection at that pick, and a raise nobody can tell about',async()=>{
 for(const step of ['refused','not_made']){const s=pretend(),f=feedOf(s,{id:'draft'});await f.look();s.onPost=b=>({status:200,body:{ok:true,request:s.receipt(b,{step,code:'other_pick',why:'MFL recorded another selection at that pick, so this one wasn’t made. Look at the board.'})}});
  const r=await f.desk.submit({id:'request-0001',kind:'pick',team:'0001',target:'2.07',player:'90050'});assert.deepEqual([r.word,r.named,r.done],['Another selection recorded',true,true]);assert.match(r.why,/another selection at that pick/);assert.doesNotMatch(r.word+r.why,/not changed/i);assert.deepEqual(f.desk.ahead('0001'),[]);}
 const s=pretend(),f=feedOf(s);await f.look();s.onPost=b=>({status:200,body:{ok:true,request:s.receipt(b,{step:'not_made',code:'raise_moot',why:'x'})}});const r=await f.desk.submit(REQ(1));assert.equal(r.word,'That raise no longer matters');assert.match(r.why,/can’t tell whether MFL took it/);assert.doesNotMatch(r.word+r.why,/not changed|confirmed/i);
 const plain=pretend(),g=feedOf(plain);await g.look();plain.onPost=b=>({status:200,body:{ok:true,request:plain.receipt(b,{step:'refused',code:'mfl_refused',why:'MFL didn’t accept it.'})}});assert.deepEqual([(await g.desk.submit(REQ(1))).word,(await g.desk.submit(REQ(2))).named],['Not changed',false]);
});
test('after the owner acts only the own view is read: the board keeps its own time, and what is in but not on it yet is known until it is',async()=>{
 mock.timers.enable({apis:['setInterval','setTimeout']});
 try{const s=pretend(),f=feedOf(s),boards=()=>s.asked.filter(x=>/board/.test(x[1])).length,own=()=>s.asked.filter(x=>/mine/.test(x[1])).length,run=async sec=>{for(let i=0;i<sec;i++){s.now+=1000;mock.timers.tick(1000);await settle();await settle();}};
  f.watch(()=>true);await idle();await run(10);const [b,o]=[boards(),own()];s.onPost=x=>({status:200,body:{ok:true,request:s.receipt(x)}});s.mine.maximums={90001:7000};
  const r=await f.desk.submit(REQ(1));assert.deepEqual([r.step,r.status],['confirmed','Leading']);assert.deepEqual([boards()-b,own()-o],[0,1]);assert.deepEqual(f.desk.ahead('0001').map(x=>[x.kind,x.target]),[['bid','90001']]);assert.deepEqual(f.desk.ahead('0002'),[]);
  await run(31);assert.equal(boards(),b,'not a second before its own time');await run(2);assert.equal(boards(),b+1);assert.deepEqual(f.desk.ahead('0001'),[],'the board has been read since');f.stop();
 }finally{mock.timers.reset();}
});
test('the board’s own look at the same moment as a press: the receipt waits for the newest own view, never “Outbid” from the old one',async()=>{
 const s=pretend(),f=feedOf(s);await f.look();const real=s.ask,held=[];let n=0;s.ask=async(...x)=>{if(!/mine$/.test(x[1]))return real(...x);const turn=++n,a=structuredClone(await real(...x));await new Promise(ok=>held.push([turn,ok]));return a;};
 s.onPost=b=>{s.mine.maximums={90001:7000};return {status:200,body:{ok:true,request:s.receipt(b)}};};const press=f.desk.submit(REQ(1));await idle();const second=f.readOwn();await idle();assert.equal(held.length,2);
 held[0][1]();await idle();let done=false;press.then(()=>{done=true;});await idle();assert.equal(done,false,'the first answer was overtaken');held[1][1]();await second;assert.equal((await press).status,'Leading');
});
test('a bid the board hasn’t caught up with: the owner sees where the team stands, the money is held, and the nomination is used',()=>{
 const who=new Map(['90001','90002','90003','90004'].map(id=>[id,{name:'P',pos:'WR'}])),board={event:EVENT,records:[nominated('90001','0002'),nominated('90002','0003'),nominated('90004','0001')],teams:TEAMS.map(t=>teamRow(t)),teamsReadAt:NOON};
 const at=(maximums,more={})=>auctionFrom({board,own:{team:'0001',maximumsRead:true,maximums,yourPushes:[]},team:'0001',now:NOON,who,...more}),st=(r,id)=>r.status(r.board.byPlayer.get(id));
 const bid=at({90001:7000,90004:2000});assert.equal(st(bid,'90001'),'Leading');assert.equal(bid.early.get('90001').kind,'bid');assert.equal(bid.me.stand.available,300000-90000-9000);assert.equal(whyNotBid(bid,{replay:{faa:{cuts:[]}},player:'90001',amount:7000,who}).least,8000,'a raise goes from the own maximum, not from the old price');
 const lost=at({90004:2000},{ahead:[{kind:'bid',target:'90001',at:NOON}]});assert.equal(st(lost,'90001'),'Outbid');assert.equal(lost.me.stand.available,300000-90000-2000);
 const named=at({90003:5000,90004:2000}),before=at({90004:2000});assert.equal(named.me.used,before.me.used+1);assert.equal(named.early.get('90003').kind,'nominate');assert.match(whyNotNominate({...named,me:{...named.me,left:1}},{replay:{faa:{cuts:[]}},player:'90003',who}),/hasn’t caught up/);
 assert.equal(at({90003:5000,90004:2000},{ahead:[{kind:'nominate',target:'90003',at:NOON}]}).me.used,before.me.used+1,'counted once');
 // the own page has lost a player the board still gives this team: known only when the page is the newer of the two
 const older=at({});assert.equal(older.me.stand.available,null);const newer=at({},{newer:true});assert.equal(newer.me.stand.available,300000-90000);assert.equal(st(newer,'90004'),'Outbid');assert.equal(at({},{newer:true,own:{team:'0001',maximumsRead:false,maximums:null,yourPushes:[]}}).me.stand.available,null);
 assert.equal(auctionFrom({board,own:null,team:'0002',now:NOON,who}).early.size,0);
});
test('a private view shows only on its own team’s page, and is gone when the sign-in is',async()=>{
 const s=pretend({mine:{maximums:{90001:25000}}}),f=feedOf(s);await f.look();assert.equal(f.own('0001').maximums[90001],25000);assert.equal(f.own('0002'),null);
 const r=await f.desk.submit(REQ(1,{team:'0002'}));assert.equal(r.step,'refused');assert.equal(s.posts.length,0);
 s.mine=null;await f.readOwn();assert.equal(f.own('0001'),null);assert.equal((await f.desk.submit(REQ(2))).step,'refused');assert.equal(s.posts.length,0);
});
test('no amount is ever kept in the browser, only the numbers of requests that have no end yet',async()=>{
 const kept=new Map(),keepIn=t=>({get:()=>kept.get(t)??[],set:v=>kept.set(t,v)}),s=pretend(),f=feedOf(s,{keepIn});await f.look();s.onPost=()=>{throw Error('lost');};s.onReceipt=()=>{throw Error('down');};
 await f.desk.submit(REQ(1,{amount:123000}));assert.deepEqual(kept.get('0001').map(x=>x.id),['request-0001']);assert.doesNotMatch(JSON.stringify([...kept]),/123000|amount/);
 // the page is opened again, and the server has settled it meanwhile
 s.onReceipt=()=>({status:200,body:{ok:true,request:s.receipt({id:'request-0001',kind:'bid',player:'90001'})}});const g=feedOf(s,{keepIn});await g.look();assert.deepEqual(g.news().map(x=>[x.id,x.step]),[['request-0001','confirmed']]);assert.deepEqual(kept.get('0001'),[]);assert.deepEqual(g.news(),[]);
});
test('the server says when to ask again: its usual time, or sooner for a page with something close, and never a time of the page’s own',async()=>{
 const t={in:38200,sooner:18200,soonerFor:{teams:['0003'],players:['14085']}};assert.equal(waitFor({readAgain:t}),38200);assert.equal(waitFor({readAgain:t,close:c=>c.teams.includes('0003')}),18200);
 assert.deepEqual([1,2,3,4,5,9].map(failed=>waitFor({failed})/1000),[40,80,160,300,300,300]);assert.equal(LOST.most,300000);
 // each thing that counts as close, through a page that is open: how long until its second look at the board
 const second=async(over,act=()=>{})=>{mock.timers.enable({apis:['setInterval','setTimeout']});try{const s=pretend(over);s.again=()=>t;s.onReceipt=()=>({status:404,body:null});const f=feedOf(s);await act(f,s);f.watch(()=>true);await idle();const n=()=>s.asked.filter(x=>/board/.test(x[1])).length;let sec=0;while(n()<2&&sec<100){sec++;s.now+=1000;mock.timers.tick(1000);await settle();await settle();}f.stop();return sec;}finally{mock.timers.reset();}};
 assert.equal(await second(),39);assert.equal(await second({mine:{team:'0003'}}),19);assert.equal(await second({mine:{yourPushes:['1|B|0002|14085|5000']}}),19);assert.equal(await second({mine:{yourPushes:['1|B|0002|99999|5000']}}),39);
 assert.equal(await second({},f=>f.watching('14085')),19);assert.equal(await second({mine:{waiting:[{id:'request-0009',kind:'bid',team:'0001',target:'90001',step:'not_confirmed',done:false}]}}),39,'an open request is no reason to ask for the board sooner');
});
test('no answer: 40 seconds, then 80, 160 and 5 minutes; back on the server’s own time at the first good one, with the last board kept',async()=>{
 mock.timers.enable({apis:['setInterval','setTimeout']});
 try{const s=pretend(),f=feedOf(s);f.watch(()=>true);await idle();s.down=true;const at=[];let seen=s.asked.length;const run=async(sec)=>{for(let i=0;i<sec;i++){s.now+=1000;mock.timers.tick(1000);await settle();await settle();if(s.asked.length>seen){seen=s.asked.length;at.push(s.now);}}};
  await run(1000);const gaps=at.slice(1).map((x,i)=>(x-at[i])/1000);assert.deepEqual(gaps.slice(0,4),[40,80,160,300]);assert.ok(f.lostAt!==null&&f.board!==null);s.down=false;at.length=0;await run(400);assert.equal(f.lostAt,null);assert.equal((at[1]-at[0])/1000,42);f.stop();
 }finally{mock.timers.reset();}
});
test('the owner’s own view: on opening, when shown again, after acting and when the board changed, and on no timer',async()=>{
 mock.timers.enable({apis:['setInterval','setTimeout']});
 try{const s=pretend(),f=feedOf(s),own=()=>s.asked.filter(x=>/mine/.test(x[1])).length;f.watch(()=>true);await idle();assert.equal(own(),1);
  const run=async sec=>{for(let i=0;i<sec;i++){s.now+=1000;mock.timers.tick(1000);await settle();await settle();}};await run(600);assert.equal(own(),1);s.version++;await run(60);assert.equal(own(),2);await f.look({own:true});assert.equal(own(),3);
  const [a,b]=[f.look(),f.look({own:true})];await Promise.all([a,b]);assert.equal(own(),4,'asked for while a look was already on its way');f.stop();
 }finally{mock.timers.reset();}
});
/** One page left open for a whole day on a made-up clock: how many questions it asks. */
async function aDay({hiddenFrom=Infinity,change=null}={}){
 mock.timers.enable({apis:['setInterval','setTimeout']});
 try{const s=pretend();s.now=ET('2027-08-05T00:00');const start=s.now;let f;s.records=[];for(let h=0;h<24;h++)s.records.push(nominated(String(91000+h),'0002',start-24*60*MIN+h*60*MIN+30*MIN));
  // the server's own times (its section 5): 40 to 45 seconds by day, 20 to 25 with something close, 5 minutes before 8. A player ends every hour, and this team is in on half of them
  let turn=0;s.again=()=>{const day=new Date(s.now-4*3600000),late=(turn=(turn+1)%5)*1000,close=day.getUTCMinutes()>=20&&day.getUTCMinutes()<=40&&day.getUTCHours()%2===0;return day.getUTCHours()<8?{in:300000+late,sooner:300000+late,soonerFor:{teams:[],players:[]}}:{in:40000+late,sooner:20000+late,soonerFor:{teams:close?['0001']:[],players:[]}};};
  f=feedOf(s,{hidden:()=>s.now>=hiddenFrom});f.watch(()=>true);await idle();
  for(let i=0;i<24*60*12;i++){s.now+=5000;if(change&&i%change===0)s.version++;mock.timers.tick(1000);await settle();await settle();await settle();}
  f.stop();return s.asked;
 }finally{mock.timers.reset();}
}
test('24 pages open all day ask fewer than 50,000 questions, with a player finishing every hour and 300 changes',async t=>{
 const asked=await aDay({change:57}),boards=asked.filter(a=>/board/.test(a[1])).length,own=asked.filter(a=>/mine/.test(a[1])).length;
 assert.ok(boards>900,'it does keep looking: '+boards);assert.ok(own>=200,'the owner’s view follows the changes: '+own);t.diagnostic(boards+' board and '+own+' private questions a page, '+asked.length*24+' in all');assert.ok(asked.length*24<50000,asked.length+' each, '+asked.length*24+' in all');
});
test('no board yet: the server’s time is followed, and the page says so in words',async()=>{
 mock.timers.enable({apis:['setInterval','setTimeout']});
 try{const s=pretend({board:false});s.again=()=>({in:5000,sooner:5000,soonerFor:{teams:[],players:[]}});const f=feedOf(s);f.watch(()=>true);await idle();assert.equal(f.note,'Not open yet.');for(let i=0;i<20;i++){s.now+=1000;mock.timers.tick(1000);await settle();await settle();}assert.equal(s.asked.filter(x=>/board/.test(x[1])).length,5);f.stop();
  const off=pretend();off.ask=async()=>({status:404,body:{ok:false,status:'refused',reason:'not_found',message:'Not found.'}});const g=feedOf(off);await g.look();assert.equal(g.note,'This room isn’t open.');
 }finally{mock.timers.reset();}
});
test('a page nobody is looking at asks nothing',async()=>{
 const seen=await aDay({hiddenFrom:ET('2027-08-05T00:00')});assert.equal(seen.length,0);
 const half=await aDay({hiddenFrom:ET('2027-08-05T12:00')}),whole=await aDay();assert.ok(half.length<whole.length*.45,half.length+' of '+whole.length);
});
test('leading bids count toward the 35: the refusal is on screen in words, a raise is still allowed, and the money comes from the team’s own maximums',()=>{
 assert.equal(LEADS_COUNT_TOWARD_LIMIT,true);const who=new Map(Array.from({length:30},(_,i)=>[String(90001+i),{name:'P',pos:'WR'}])),leads=Array.from({length:15},(_,i)=>nominated(String(90001+i),'0001'));
 const size=n=>({event:EVENT,records:[...leads,nominated('90020','0002')],teams:TEAMS.map(t=>teamRow(t,t==='0001'?{size:n,counts:{QB:2,RB:4,WR:n-19,TE:2,PK:1,PN:1,DL:3,LB:3,DB:3}}:{})),teamsReadAt:NOON});
 const own={team:'0001',maximumsRead:true,maximums:Object.fromEntries(leads.map(r=>[r[3],2000])),yourPushes:[]},room=n=>auctionFrom({board:size(n),own,team:'0001',now:NOON,who});
 const ok=mostOn(room(19),'90020',who);assert.equal(ok.code,null);assert.equal(room(19).me.stand.available,300000-90000-15*2000);
 const no=mostOn(room(20),'90020',who);assert.equal(no.code,'over_if_all_won');assert.match(no.why,/everyone you lead.*36 players\. The most is 35/);assert.equal(mostOn(room(20),'90001',who).code,null);
 // its own maximums couldn't be read: the money isn't known, and another team's page never has them
 const blind=auctionFrom({board:size(19),own:{...own,maximumsRead:false,maximums:null},team:'0001',now:NOON,who});assert.equal(blind.me.stand.available,null);
 const other=auctionFrom({board:size(19),own:null,team:'0002',now:NOON,who});assert.equal(other.teams.find(t=>t.team==='0001').stand.available,300000-90000-15*1000);
});
test('outbid before the board ever listed the bid: the owner is told, once, and never by a board that is only behind',()=>{
 const who=new Map([['90001',{name:'P',pos:'WR'}]]),B=(player,team,price,at)=>[at/1000,'B',team,player,price,null],at=(records,maximums)=>auctionFrom({board:{event:EVENT,records,teams:TEAMS.map(t=>teamRow(t)),teamsReadAt:NOON},own:{team:'0001',maximumsRead:true,maximums,yourPushes:[]},team:'0001',now:NOON,who});
 const say=(a,b)=>noticesBetween(a.board,b.board,'0001',{told:a.early,telling:b.early}).map(n=>[n.kind,n.playerId]),mineIs=nominated('90001','0001',NOON-60000),theirs=B('90001','0002',3000,NOON-30000);
 // told "Leading" by the receipt, then outbid; the board brings both at once
 const told=at([],{90001:2000}),both=at([mineIs,theirs],{});assert.equal(both.status(both.board.byPlayer.get('90001')),'Outbid');assert.deepEqual(say(told,both),[['outbid','90001']]);assert.deepEqual(say(both,both),[]);
 // the new board is here and the own view isn't read again yet: nothing is said until it is, and then once
 const between=at([mineIs,theirs],{90001:2000});assert.deepEqual([say(told,between),say(between,both)],[[],[['outbid','90001']]]);
});
test('the private site’s relay passes no room route on, whatever is asked and however',async()=>{
 const real=globalThis.fetch,out=[];globalThis.fetch=async u=>{out.push(String(u));return new Response('{}');};
 try{for(const at of ['faa/board','faa/board?since=3','era/mine','draft/board','faa/requests','requests/request-0001','requests/request-0001/check','switch'])for(const base of ['/live/api/rooms/','/api/rooms/','/live/API/rooms/','/live/api//rooms/','/live/api/%72ooms/'])for(const method of ['GET','POST','PUT','DELETE']){
  const r=await relay.fetch(new Request('https://private.example'+base+at,{method,...(method==='POST'||method==='PUT'?{body:'{}',headers:{'content-type':'application/json'}}:{})}));assert.ok(r.status>=400,method+' '+base+at+' '+r.status);}
 }finally{globalThis.fetch=real;}
 assert.deepEqual(out,[]);
});
