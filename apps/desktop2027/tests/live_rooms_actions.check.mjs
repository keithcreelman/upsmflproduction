// Money and spots, one request from press to answer, and practice bids. The lineup answer is checked against a separate brute-force count; money against the
// league's rules worked by hand; practice against how all 196 real 2026 auctions ended.
import test from 'node:test';
import assert from 'node:assert/strict';
import {APP} from './lib/files.mjs';
import {readRooms} from '../scripts/lib/live_rooms_snapshot.mjs';
import {lineupNeeds,rosterFacts,standing,mostFor,needsText} from '../src/live_rooms/money.js';
import {createDesk,STEPS,WORDS} from '../src/live_rooms/requests.js';
import {willing,playOut,withPractice,practiceDesk} from '../src/live_rooms/practice.js';
import {readAuction,statusFor} from '../src/live_rooms/auction_engine.js';
import {auctionEvent} from '../src/live_rooms/replay.js';
import {SENDS_ENABLED} from '../src/live/actions.js';
const ROOMS=readRooms(APP);

// The league's 18 starting spots, each with who may fill it (league_context_v1 section B4).
const SPOTS=['QB','RB','RB','WR','WR','TE','PK','PN','DL','DL','LB','LB','DB','DB'].map(p=>[p]).concat([['RB','WR','TE'],['RB','WR','TE'],['QB','RB','WR','TE'],['DL','LB','DB']]);
/** The most spots these players can fill at once, by matching; what is left empty is what the team still needs. */
function emptySpots(counts){
 const players=Object.entries(counts).flatMap(([p,n])=>Array(n).fill(p)),filled=Array(SPOTS.length).fill(-1);
 const place=(i,seen)=>SPOTS.some((s,j)=>{if(!s.includes(players[i])||seen.has(j))return false;seen.add(j);if(filled[j]<0||place(filled[j],seen)){filled[j]=i;return true;}return false;});
 let n=0;players.forEach((_,i)=>{if(place(i,new Set()))n++;});return SPOTS.length-n;
}
test('spots still needed for a legal lineup match a brute-force count on 4,000 made-up rosters',()=>{
 let seed=7;const rnd=n=>(seed=(seed*1103515245+12345)%2147483648)%n;
 for(let i=0;i<4000;i++){const c={QB:rnd(4),RB:rnd(7),WR:rnd(7),TE:rnd(4),PK:rnd(3),PN:rnd(3),DL:rnd(5),LB:rnd(5),DB:rnd(5)};assert.equal(lineupNeeds(c).total,emptySpots(c),JSON.stringify(c));}
 assert.equal(lineupNeeds({}).total,18);assert.deepEqual(needsText(lineupNeeds({QB:2,RB:4,WR:2,TE:1,PK:1,DL:3,LB:2,DB:2}).needs),['1 PN']);
});
const P=(pos,salary,status='ROSTER')=>({pos,salary,status}),many=(n,pos,salary)=>Array.from({length:n},()=>P(pos,salary));
// 16 players, $150,000, everything but a punter: QB 2, RB 3, WR 3, TE 1, PK 1, DL 3, LB 2, DB 1
const TEAM=[...many(2,'QB',20000),...many(3,'RB',20000),...many(3,'WR',15000),...many(1,'TE',1000),...many(1,'PK',1000),...many(3,'DL',500),...many(2,'LB',500),...many(1,'DB',500),P('RB',9000,'TAXI_SQUAD')];
test('the most a team can bid: room, less its leading bids, less $1,000 for every spot it must still fill',()=>{
 const facts=rosterFacts(TEAM);assert.deepEqual([facts.size,facts.taxi,facts.salary],[16,1,150000]);
 const t=standing({roster:TEAM,adjustments:10000,leading:[]});assert.deepEqual([t.spent,t.available,t.openSpots,t.floorLeft],[160000,140000,19,100000]);
 // After a WR he has 17. Ten more to reach 27: $10,000 kept. 140 - 10 = 130.
 const wr=mostFor(t,{pos:'WR'});assert.deepEqual([wr.most,wr.keep,wr.reserve],[130000,10,10000]);
 // 35 is only a what-if: eighteen more, $18,000 kept.
 assert.equal(mostFor(t,{pos:'WR',to:35}).most,122000);
 // Leading on a punter at $3,000: $137,000 free. A WR makes 18 with him, so nine more, $9,000 kept.
 const led=standing({roster:TEAM,adjustments:10000,leading:[{playerId:'1',price:3000,pos:'PN'}]});assert.equal(led.available,137000);assert.equal(mostFor(led,{pos:'WR'}).most,128000);
 // His own maximum on the punter is $8,000: it counts in full, and raising it replaces it, never both.
 const own=standing({roster:TEAM,adjustments:10000,leading:[{playerId:'1',price:3000,max:8000,pos:'PN'}]});assert.equal(own.available,132000);
 assert.equal(mostFor(own,{pos:'PN',leads:true,current:8000}).most,140000-10000);
});
test('injured reserve counts half; one missing part means no figure, never a smaller one',()=>{
 assert.equal(rosterFacts([P('QB',20000,'INJURED_RESERVE')]).salary,10000);assert.equal(rosterFacts([P('QB',20000,'INJURED_RESERVE')]).size,0);
 for(const t of [standing({roster:TEAM}),standing({roster:[...TEAM,P('WR',null)],adjustments:0}),standing({roster:TEAM,adjustments:0,leading:[{pos:'WR'}]})]){assert.equal(t.available,null);const m=mostFor(t,{pos:'WR'});assert.equal(m.known,false);assert.equal(m.most,undefined);}
 assert.equal(mostFor(standing({roster:TEAM,adjustments:0}),{pos:null}).known,false);
});
test('a full roster and spots that are spoken for are refused on the roster alone; leading bids only warn',()=>{
 const full=standing({roster:[...TEAM,...many(19,'WR',1000)],adjustments:0});assert.equal(full.size,35);assert.equal(mostFor(full,{pos:'QB'}).code,'roster_full');
 // 34 players, one spot, still no punter: a QB can't be added, a punter can.
 const one=standing({roster:[...TEAM,...many(17,'WR',1000),P('DB',1000)],adjustments:0});assert.deepEqual([one.size,mostFor(one,{pos:'QB'}).code,mostFor(one,{pos:'PN'}).code],[34,'spots_needed',null]);assert.match(mostFor(one,{pos:'QB'}).why,/1 PN/);
 const leads=standing({roster:TEAM,adjustments:0,leading:Array.from({length:19},()=>({price:1000,pos:'WR'}))}),m=mostFor(leads,{pos:'PN'});assert.equal(m.code,null);assert.match(m.warn,/you’d have 36 players/);
});

// ---------- one request ----------
const REQ={id:'request-0001',kind:'bid',team:'0001',target:'99',amount:7000};
test('sending is off in this build, and the request code itself has no way to reach a network',async()=>{
 assert.equal(SENDS_ENABLED,false);const {readFileSync,readdirSync}=await import('node:fs');
 for(const f of readdirSync(APP+'/src/live_rooms').filter(f=>f.endsWith('.js')))assert.doesNotMatch(readFileSync(APP+'/src/live_rooms/'+f,'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm,''),/fetch\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|https?:/,f);
});
test('the same request ID is sent once and gets its first answer again, even when pressed twice at once',async()=>{
 let sent=0;const desk=createDesk({check:()=>({ok:true}),send:()=>{sent++;return {};},readBack:()=>({state:'made',status:'Leading'})});
 const [a,b]=await Promise.all([desk.submit(REQ),desk.submit(REQ)]);const c=await desk.submit({...REQ,amount:9000});
 assert.equal(sent,1);assert.equal(a,b);assert.equal(a,c);assert.deepEqual([a.step,a.word,a.status],['confirmed','Confirmed','Leading']);
});
test('confirmed only after MFL shows it: a timeout, an error or an unreadable answer is Not confirmed and is never sent again by itself',async()=>{
 for(const [send,readBack] of [[()=>{throw Error('timeout');},()=>({state:'unknown'})],[()=>({ok:true}),()=>{throw Error('down');}],[()=>({ok:true,message:'success'}),()=>({state:'not_made'})],[()=>({ok:true}),()=>undefined]]){
  let sent=0;const desk=createDesk({check:()=>({ok:true}),send:r=>{sent++;return send(r);},readBack}),r=await desk.submit(REQ);
  assert.equal(r.step,'not_confirmed');assert.equal(r.word,'Not confirmed');assert.equal(sent,1);assert.equal(desk.moneyKnown('0001'),false);assert.equal(desk.moneyKnown('0002'),true);
  const next=await desk.submit({...REQ,id:'request-0002'});assert.equal(next.step,'refused');assert.match(next.why,/isn’t confirmed yet/);assert.equal(sent,1,'nothing more goes out while one is unsettled');
 }
});
test('checking later settles it from MFL’s list, without sending: made, or not made',async()=>{
 for(const [truth,step] of [['made','confirmed'],['not_made','not_made'],['unknown','not_confirmed']]){
  let sent=0,answer={state:'unknown'};const desk=createDesk({check:()=>({ok:true}),send:()=>{sent++;},readBack:()=>answer});await desk.submit(REQ);answer={state:truth};
  const r=await desk.recheck(REQ.id);assert.equal(r.step,step);assert.equal(sent,1);assert.equal(desk.moneyKnown('0001'),truth!=='unknown');
 }
});
test('a rule or MFL saying no is a refusal with the reason, and a check that can’t be made refuses too',async()=>{
 let sent=0;const make=(check,send=()=>{sent++;return {};})=>createDesk({check,send,readBack:()=>({state:'made'})});
 const a=await make(()=>({ok:false,why:'Your roster is full.'})).submit(REQ);assert.deepEqual([a.step,a.why],['refused','Your roster is full.']);
 const b=await make(()=>{throw Error();}).submit(REQ);assert.equal(b.step,'refused');assert.match(b.why,/Nothing was sent/);assert.equal(sent,0);
 const c=await make(()=>({ok:true}),()=>({refused:true,why:'Bid too low'})).submit(REQ);assert.deepEqual([c.step,c.why],['refused','Bid too low']);
 for(const bad of [{...REQ,id:'x'},{...REQ,kind:'trade'},{...REQ,target:null}])assert.equal((await make(()=>({ok:true})).submit(bad)).step,'refused');assert.equal(sent,0);
});
test('a private maximum never leaves the request: not in the answer, not in the history, not in what a server keeps',async()=>{
 const seen=[],desk=createDesk({check:()=>({ok:true}),send:()=>({}),readBack:()=>({state:'unknown'})});desk.watch(v=>seen.push(v));
 const r=await desk.submit({...REQ,amount:76543});assert.doesNotMatch(JSON.stringify([r,seen,desk.record(REQ.id),desk.waiting('0001')]),/76543|amount/);
});
test('every step has a word an owner can read, and a finished request can’t move',()=>{
 for(const s of Object.keys(STEPS))assert.ok(WORDS[s]);for(const s of ['confirmed','refused','not_made'])assert.deepEqual(STEPS[s],[]);assert.ok(!STEPS.not_confirmed.includes('sending'));
});

// ---------- practice ----------
test('the stand-in for MFL plays out all 196 real auctions of 2026 to the same winner at the same price',()=>{
 let n=0;for(const id of ['era','faa']){const event=auctionEvent(ROOMS,id);
  for(const w of ROOMS.events[id].rows.filter(r=>r[1]==='W')){const mine=ROOMS.events[id].rows.filter(r=>r[3]===w[3]),end=playOut(willing(mine),{playerId:w[3],event,until:Infinity}).rows.at(-1);assert.deepEqual(end.slice(1,5),w.slice(1,5));n++;}}
 assert.equal(n,196);
});
const t=ROOMS.events.faa.opensAt,EV=auctionEvent(ROOMS,'faa'),H=3600;
test('proxy rules: pay just enough to lead, an equal bid doesn’t take the lead, a raise costs nothing now, and only a new leader restarts the clock',()=>{
 const run=(list,until)=>playOut(list.map(([at,team,max])=>({at:t+at*H,team,max})),{playerId:'1',event:EV,until:t+until*H}),last=r=>r.rows.at(-1).slice(1);
 assert.deepEqual(last(run([[0,'0001',9000]],1)),['N','0001','1',1000,null]);
 assert.deepEqual(last(run([[0,'0001',9000],[1,'0002',5000]],2)),['B','0001','1',5000,'0002']);
 assert.deepEqual(last(run([[0,'0001',9000],[1,'0002',9000]],2)),['B','0001','1',9000,'0002']);
 assert.deepEqual(last(run([[0,'0001',9000],[1,'0002',20000]],2)),['B','0002','1',10000,null]);
 assert.equal(run([[0,'0001',9000],[1,'0001',30000]],2).rows.length,1);
 assert.equal(run([[0,'0001',9000],[20,'0002',5000]],30).closes,t+24*H,'a pushed price leaves the clock alone');
 assert.deepEqual(last(run([[0,'0001',9000],[20,'0002',12000]],44)),['W','0002','1',10000,null]);
 assert.equal(run([[0,'0001',9000],[25,'0002',12000]],99).leader,'0001','too late');
});
test('a practice bid changes only that player; everyone else’s history stays exactly as MFL has it',()=>{
 // 14802 opened early on July 25; every team's real bids still count against the practice bid.
 const rows=ROOMS.events.faa.rows,id='13593',win=rows.find(r=>r[1]==='W'&&r[3]===id),me='0001',at=t+H,now=(win[0]+48*H)*1000;
 const none=withPractice(rows,{team:me,bids:[],event:EV,now});assert.equal(none.touched.size,0);
 const low=withPractice(rows,{team:me,bids:[{at,playerId:id,max:40000}],event:EV,now}),high=withPractice(rows,{team:me,bids:[{at,playerId:id,max:99000}],event:EV,now});
 for(const p of [low,high])assert.deepEqual(p.records.filter(r=>r[3]!==id),none.records.filter(r=>r[3]!==id));
 const end=p=>{const b=readAuction(p.records,{event:EV,now}).byPlayer.get(id);return [b.wonBy===me,statusFor(b,me)];};assert.deepEqual(end(low),[false,'Not won']);assert.deepEqual(end(high),[true,'Won']);
 const b=readAuction(high.records,{event:EV,now});assert.equal(b.byPlayer.get(id).amount,win[4],'the 2026 winner’s price is as far as anyone went, and an equal push doesn’t win');assert.deepEqual(b.problems,[]);
});
test('the practice desk shows each way it can go, and a silent answer is settled by checking',async()=>{
 const make=how=>{const placed=[];return {placed,desk:practiceDesk({now:()=>1,check:()=>({ok:true}),answer:()=>how,place:r=>placed.push(r.target)})};};
 for(const [how,first,then,count] of [['normal','confirmed','confirmed',1],['refused','refused','refused',0],['silent','not_confirmed','confirmed',1],['lost','not_confirmed','not_made',0]]){
  const {desk,placed}=make(how);assert.equal((await desk.submit(REQ)).step,first,how);assert.equal((await desk.recheck(REQ.id)).step,then,how);assert.equal(placed.length,count,how);}
});

// ---------- the draft, years on a win, and who may be available ----------
const {withPracticePicks,practicePickWhy}=await import('../src/live_rooms/practice.js'),{readDraft}=await import('../src/live_rooms/draft_engine.js'),{names}=await import('../src/live_rooms/replay.js');
const {yearsOnWin,flat}=await import('../src/live_rooms/win_years.js'),{goesTo,endingContracts,spotsNextSeason}=await import('../src/live_rooms/coming_up.js'),{readPinnedProjection}=await import('../scripts/lib/hosted_snapshot.mjs');
const DR=ROOMS.draft,WHO=names(ROOMS),LEAGUE=readPinnedProjection(APP);
test('a practice pick changes that slot; a team that took him later gets the player passed on; everyone else keeps their 2026 pick',()=>{
 assert.deepEqual(withPracticePicks(DR,new Map()).picks,DR.picks);
 // 1.04 takes the player who really went at 2.01.
 const at=i=>DR.picks[i],mine=new Map([['1.04',{playerId:at(12)[3],at:at(3)[4]-1}]]),{picks,trades,swapped}=withPracticePicks(DR,mine);
 assert.equal(picks[3][3],at(12)[3]);assert.equal(picks[12][3],at(3)[3]);assert.deepEqual([...swapped.keys()],['2.01']);assert.deepEqual(picks.filter((_,i)=>i!==3&&i!==12),DR.picks.filter((_,i)=>i!==3&&i!==12));
 const d=readDraft({order:DR.order,picks,trades});assert.deepEqual(d.problems,[]);assert.equal(d.done,true);assert.equal(new Set(picks.map(p=>p[3])).size,72);
 // Someone nobody took: no other slot moves.
 const free=DR.prospects.find(id=>!DR.picks.some(p=>p[3]===id));assert.equal(withPracticePicks(DR,new Map([['1.04',{playerId:free,at:at(3)[4]}]])).swapped.size,0);
});
test('using a pick that was traded later in 2026 stops that trade: you keep the pick, and the picks that came back stay where they were',()=>{
 // 3.08 belonged to L.A. Looks until it went to HammerTime for 4.08, 5.01 and a 2027 pick, right before it was used.
 const free=DR.prospects.find(id=>!DR.picks.some(p=>p[3]===id)),before=DR.picks.find(p=>p[0]===3&&p[1]===7)[4],{picks,trades}=withPracticePicks(DR,new Map([['3.08',{playerId:free,at:before}]]));
 assert.equal(DR.picks.find(p=>p[0]===3&&p[1]===8)[2],'0005');assert.equal(picks.find(p=>p[0]===3&&p[1]===8)[2],'0001');assert.equal(trades.length,DR.trades.length-1);
 const d=readDraft({order:DR.order,picks,trades});assert.deepEqual(d.problems,[]);assert.equal(d.done,true);assert.equal(d.slots.find(s=>s.label==='4.08').holder,'0005');assert.equal(d.slots.find(s=>s.label==='5.01').holder,'0005');
});
test('practice can’t hand a Round 6 team a player Round 6 doesn’t accept',()=>{
 const six=DR.picks.find(p=>p[0]===6),one=DR.picks[0];assert.ok(['QB','RB','WR','TE'].includes(WHO.get(one[3]).pos));assert.ok(['DL','LB','DB','PK','PN'].includes(WHO.get(six[3]).pos));
 assert.match(practicePickWhy(DR,new Map(),'1.01',six[3],WHO),/Round 6/);assert.equal(practicePickWhy(DR,new Map(),'1.01',DR.picks[1][3],WHO),null);
});
test('years on a win: total is the winning bid times the years, first year at least 20%, limits of five loaded and six three-year',()=>{
 const y=(price,schedule,held=null,taxi)=>yearsOnWin({price,schedule,held,taxi});
 assert.deepEqual([y(7000,[12000,1000,8000]).ok,y(7000,[12000,1000,8000]).kind,y(7000,[12000,1000,8000]).total],[true,'front',21000]);
 assert.equal(y(7000,flat(7000,3)).kind,'flat');assert.equal(y(10000,[6000,14000]).kind,'back');assert.equal(y(5000,[5000]).ok,true);
 assert.match(y(10000,[3000,17000]).why,/\$4,000/);assert.equal(y(10000,[4000,16000]).ok,true);assert.match(y(10000,[10000,9000]).why,/\$20,000.*\$19,000/);
 for(const bad of [[],[1,2],[20500,-500],[10000,10000,10000,10000],[0,20000]])assert.equal(y(10000,bad).ok,false);assert.equal(y(null,[1000]).ok,false);
 const full={loaded:5,three:6};assert.match(y(7000,[8000,6000],full).why,/5 loaded/);assert.match(y(7000,flat(7000,3),full).why,/6 three-year/);assert.equal(y(7000,flat(7000,2),full).ok,true);assert.equal(y(7000,[8000,6000],{loaded:4,three:6}).ok,true);
 assert.equal(y(7000,[8000,6000],null,true).ok,false);assert.deepEqual(y(7000,[12000,1000,8000]).unchecked,['loaded contracts','three-year contracts']);
});
test('every 2026 auction win that became a longer contract has the total this rule gives',()=>{
 const by=new Map(LEAGUE.contracts.rows.map(r=>[r.playerId,r]));let n=0;
 for(const id of ['faa','era'])for(const w of ROOMS.events[id].rows.filter(r=>r[1]==='W')){const c=by.get(w[3]);if(!c||!c.contractStatus.startsWith('Vet-'+id.toUpperCase())||c.term===1)continue;assert.equal(c.tcv,w[4]*c.term,w[3]);n++;}
 assert.equal(n,48);
});
test('who may be available: every contract that ends this season once, rookie contracts to the expired rookie auction, the rest to the free agent auction',()=>{
 assert.deepEqual(['Rookie-Draft','Rookie-WW','Rookie-MYM','Vet-FAA','Vet-Ext2-BL','Tag','Rookie-FAA'].map(goesTo),['era','era','era','faa','faa','faa',null]);
 const list=endingContracts(LEAGUE),ends=LEAGUE.contracts.rows.filter(r=>r.remainingYears===1);assert.equal(list.length,ends.length);assert.equal(new Set(list.map(c=>c.playerId)).size,ends.length);
 for(const t of ['0001','0008']){const n=spotsNextSeason(LEAGUE,t);assert.ok(n.total>=0&&n.total<=18);}assert.equal(spotsNextSeason({season:2026},'0001'),null);
});
