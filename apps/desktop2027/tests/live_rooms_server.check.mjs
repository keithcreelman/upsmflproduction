// The rooms' connection to the room server: what is asked and how often, what is private, and what a request is called. No network: the answers are written here.
// Whole practice events against the real server code are in tests/rehearsal/.
import test,{mock} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {APP} from './lib/files.mjs';
import {createFeed,waitFor,READS,NOT_MATCHED,GONE_AFTER} from '../src/live_rooms/server_feed.js';
import {ROOMS_SERVER} from '../src/live_rooms/connection.js';
import {auctionFrom,mostOn} from '../src/live_rooms/auction_model.js';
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
 const s={now:NOON,asked:[],posts:[],version:1,records,mine:{team:'0001',actions:{on:true,why:null},waiting:[],maximumsRead:true,maximums:{},yourPushes:[],...mine},onPost:null,onReceipt:null,extra:{},down:false,teams:TEAMS.map(t=>teamRow(t))};
 s.receipt=(b,more)=>({id:b.id,event:'faa',kind:b.kind,team:s.mine.team,target:b.pick??b.player,player:b.player,step:'confirmed',word:'x',why:null,code:null,done:true,madeAt:s.now,sentAt:s.now,doneAt:s.now,byCommissioner:false,...more});
 s.ask=async(method,where,body)=>{s.asked.push([method,where]);if(s.down)throw Error('down');
  if(where.startsWith('faa/board')||where.startsWith('draft/board')){const since=Number(/since=(\d+)/.exec(where)?.[1]??0);return {status:200,body:!board?{ok:true,status:'no_board',message:'Not open yet.',asOf:s.now}:{ok:true,status:since===s.version?'no_change':'ok',version:s.version,asOf:s.now,mflReadAt:s.now,behind:false,...(since===s.version?{}:{board:{event:EVENT,records:s.records,teams:s.teams,teamsReadAt:s.now}}),...s.extra}};}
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
test('a bid on MFL that can’t be matched is told as that, never as Confirmed',async()=>{
 const s=pretend(),f=feedOf(s);await f.look();s.mine.maximums={90001:7000};
 for(const [i,kind,word] of [[1,'bid','A bid by your team is on MFL'],[2,'nominate','A nomination by your team is on MFL']]){s.onPost=b=>({status:200,body:{ok:true,request:s.receipt(b,{code:NOT_MATCHED[0]})}});const r=await f.desk.submit(REQ(i,{kind}));assert.deepEqual([r.word,r.notMatched,r.status],[word,true,null]);assert.doesNotMatch(r.word,/confirm/i);}
});
test('the commissioner’s page never holds another team’s request: no team, player or kind',async()=>{
 const theirs={id:'request-9999',kind:'bid',team:'0005',target:'90077',player:'90077',step:'not_confirmed',why:'x',code:'unclear',done:false,madeAt:NOON,byCommissioner:false};
 const s=pretend({mine:{team:'0008',waiting:[theirs],commissioner:{problems:['p'],notConfirmed:[{team:'0005',player:'90077',kind:'bid',sentAt:NOON}]}}}),f=feedOf(s);await f.look();
 assert.deepEqual(f.desk.waiting('0008'),[]);assert.deepEqual(f.desk.holds('0008'),[]);assert.equal(f.desk.moneyKnown('0008'),true);assert.doesNotMatch(JSON.stringify(f.own('0008')),/90077|0005|commissioner|problems/);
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
test('one answer can carry the owner’s own view, and the server’s time to read again is followed',async()=>{
 const s=pretend({mine:{maximums:{90001:9000}}}),view={ok:true,...s.mine};s.extra={mine:view,readAgainAt:NOON+3*MIN};const f=feedOf(s);await f.look();assert.equal(f.own('0001').maximums[90001],9000);assert.deepEqual(s.asked.map(a=>a[1]),['faa/board']);
 assert.equal(waitFor({id:'faa',now:NOON,readAgainAt:NOON+3*MIN}),3*MIN);assert.equal(waitFor({id:'faa',now:NOON,readAgainAt:NOON-MIN}),READS.least);assert.equal(waitFor({id:'faa',now:NOON,readAgainAt:NOON+99*MIN}),READS.most);
 assert.equal(waitFor({id:'faa',now:NOON}),READS.usual);assert.equal(waitFor({id:'draft',now:NOON}),READS.draft);assert.equal(waitFor({id:'faa',now:NOON,endsAt:NOON+4*MIN}),READS.near);assert.equal(waitFor({id:'faa',now:ET('2027-08-01T03:00'),endsAt:NOON}),READS.night);
});
/** One page left open for a whole day on a made-up clock: how many questions it asks. */
async function aDay({hiddenFrom=Infinity,change=null}={}){
 mock.timers.enable({apis:['setInterval','setTimeout']});
 try{const s=pretend();s.now=ET('2027-08-05T00:00');const start=s.now;let f;s.records=[];for(let h=0;h<24;h++)s.records.push(nominated(String(91000+h),'0002',start-24*60*MIN+h*60*MIN+30*MIN));
  f=feedOf(s,{hidden:()=>s.now>=hiddenFrom});f.watch(()=>true);await idle();
  for(let i=0;i<24*60*4;i++){s.now+=15000;if(change&&i%change===0)s.version++;mock.timers.tick(1000);await settle();await settle();await settle();}
  f.stop();return s.asked;
 }finally{mock.timers.reset();}
}
test('24 pages open all day ask fewer than 50,000 questions, with a player finishing every hour and 300 changes',async t=>{
 const asked=await aDay({change:19}),boards=asked.filter(a=>/board/.test(a[1])).length,own=asked.filter(a=>/mine/.test(a[1])).length;
 assert.ok(boards>900,'it does keep looking: '+boards);assert.ok(own>=200,'the owner’s view follows the changes: '+own);t.diagnostic(boards+' board and '+own+' private questions a page, '+asked.length*24+' in all');assert.ok(asked.length*24<50000,asked.length+' each, '+asked.length*24+' in all');
});
test('a page opened before there is a board asks again soon, at night too, and slows down if there still is none',async()=>{
 mock.timers.enable({apis:['setInterval','setTimeout']});
 try{const s=pretend({board:false});s.now=ET('2027-05-31T06:05');const f=feedOf(s);f.watch(()=>true);await idle();const start=s.asked.filter(x=>/board/.test(x[1])).length;
  const run=async sec=>{for(let i=0;i<sec;i++){s.now+=1000;mock.timers.tick(1000);await settle();await settle();}return s.asked.filter(x=>/board/.test(x[1])).length;};
  const first=await run(60);assert.ok(first-start>=3,'four times a minute at first: '+(first-start));const hour=await run(3600);assert.ok(hour-first<=65,'then once a minute: '+(hour-first));f.stop();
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
test('the private site’s relay passes no room route on, whatever is asked and however',async()=>{
 const real=globalThis.fetch,out=[];globalThis.fetch=async u=>{out.push(String(u));return new Response('{}');};
 try{for(const at of ['faa/board','faa/board?since=3','era/mine','draft/board','faa/requests','requests/request-0001','requests/request-0001/check','switch'])for(const base of ['/live/api/rooms/','/api/rooms/','/live/API/rooms/','/live/api//rooms/','/live/api/%72ooms/'])for(const method of ['GET','POST','PUT','DELETE']){
  const r=await relay.fetch(new Request('https://private.example'+base+at,{method,...(method==='POST'||method==='PUT'?{body:'{}',headers:{'content-type':'application/json'}}:{})}));assert.ok(r.status>=400,method+' '+base+at+' '+r.status);}
 }finally{globalThis.fetch=real;}
 assert.deepEqual(out,[]);
});
