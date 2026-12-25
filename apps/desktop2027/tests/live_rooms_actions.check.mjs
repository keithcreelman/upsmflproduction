// Money and spots, one request from press to answer, and practice bids. The lineup answer is checked against a separate brute-force count; money against the
// league's rules worked by hand; practice against how all 196 real 2026 auctions ended.
import test from 'node:test';
import assert from 'node:assert/strict';
import {APP} from './lib/files.mjs';
import {readRooms} from '../scripts/lib/live_rooms_snapshot.mjs';
import {lineupNeeds,rosterFacts,standing,mostFor,needsText,overCap} from '../src/live_rooms/money.js';
import {createDesk,STEPS,WORDS,AFTER_SEND} from '../src/live_rooms/requests.js';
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
 // Leading on a punter at $3,000: $137,000 free. A WR makes 17, so ten more, $10,000 kept. If the commissioner rules that players you lead count, 18, and $9,000.
 const led=standing({roster:TEAM,adjustments:10000,leading:[{playerId:'1',price:3000,pos:'PN'}]});assert.equal(led.available,137000);assert.deepEqual([undefined,false,true].map(ruling=>mostFor(led,{pos:'WR',ruling}).most),[127000,127000,128000]);
 // His own maximum on the punter is $8,000: it counts in full, and raising it replaces it, never both.
 const own=standing({roster:TEAM,adjustments:10000,leading:[{playerId:'1',price:3000,max:8000,pos:'PN'}]});assert.equal(own.available,132000);
 assert.equal(mostFor(own,{pos:'PN',leads:true,current:8000}).most,140000-10000);
});
test('injured reserve counts half; one missing part means no figure, never a smaller one',()=>{
 assert.equal(rosterFacts([P('QB',20000,'INJURED_RESERVE')]).salary,10000);assert.equal(rosterFacts([P('QB',20000,'INJURED_RESERVE')]).size,0);
 for(const t of [standing({roster:TEAM}),standing({roster:[...TEAM,P('WR',null)],adjustments:0}),standing({roster:TEAM,adjustments:0,leading:[{pos:'WR'}]})]){assert.equal(t.available,null);const m=mostFor(t,{pos:'WR'});assert.equal(m.known,false);assert.equal(m.most,undefined);}
 assert.equal(mostFor(standing({roster:TEAM,adjustments:0}),{pos:null}).known,false);
});
test('a full roster, spots that are spoken for, and a bid that could make 36 players are refused',()=>{
 const full=standing({roster:[...TEAM,...many(19,'WR',1000)],adjustments:0});assert.equal(full.size,35);assert.equal(mostFor(full,{pos:'QB'}).code,'roster_full');
 // 34 players, one spot, still no punter: a QB can't be added, a punter can.
 const one=standing({roster:[...TEAM,...many(17,'WR',1000),P('DB',1000)],adjustments:0});assert.deepEqual([one.size,mostFor(one,{pos:'QB'}).code,mostFor(one,{pos:'PN'}).code],[34,'spots_needed',null]);assert.match(mostFor(one,{pos:'QB'}).why,/1 PN/);
 // 16 players and 18 leads make 34: one more is allowed, a 36th isn't. Raising a player he already leads adds nobody.
 const leading=n=>standing({roster:TEAM,adjustments:0,leading:[{price:1000,pos:'PN'},...Array.from({length:n-1},()=>({price:1000,pos:'WR'}))]});
 assert.equal(mostFor(leading(18),{pos:'DB'}).code,null);const m=mostFor(leading(19),{pos:'DB'});assert.deepEqual([m.code,m.most],['over_if_all_won',0]);assert.match(m.why,/you’d have 36 players\. The most is 35/);assert.equal(mostFor(leading(19),{pos:'WR',leads:true,current:1000}).code,null);
});
test('the lineup check counts everyone a team leads, as the 35 does: 30 players, no quarterback, leading on 4 receivers, and a 5th bid is refused',()=>{
 // 30 players with every spot but a quarterback's: RB 6, WR 6, TE 3, PK 1, PN 1, DL 5, LB 4, DB 4. A lineup needs one QB
 const thirty=[...many(6,'RB',1000),...many(6,'WR',1000),...many(3,'TE',1000),P('PK',1000),P('PN',1000),...many(5,'DL',1000),...many(4,'LB',1000),...many(4,'DB',1000)],leads=n=>standing({roster:thirty,adjustments:0,leading:Array.from({length:n},()=>({price:1000,pos:'WR'}))});
 assert.equal(leads(4).size,30);const no=mostFor(leads(4),{pos:'WR'});assert.deepEqual([no.code,no.most],['spots_needed',0]);assert.match(no.why,/everyone you lead.*no room left under 35 players for 1 QB/);
 assert.equal(mostFor(leads(4),{pos:'QB'}).code,null,'the quarterback himself is allowed');assert.equal(mostFor(leads(3),{pos:'WR'}).code,null,'with 3 there is still a spot for him');assert.equal(mostFor(leads(4),{pos:'WR',leads:true,current:1000}).code,null,'a raise adds nobody');
 const has=standing({roster:thirty,adjustments:0,leading:[{price:1000,pos:'QB'},...Array.from({length:3},()=>({price:1000,pos:'WR'}))]});assert.equal(mostFor(has,{pos:'WR'}).code,null,'a quarterback it leads for fills the spot');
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
  let sent=0,answer={state:'unknown'},clock=0;const desk=createDesk({real:()=>clock,check:()=>({ok:true}),send:()=>{sent++;},readBack:()=>answer});await desk.submit(REQ);answer={state:truth};clock+=AFTER_SEND;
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
 let clock=0;const make=how=>{const placed=[];return {placed,desk:practiceDesk({now:()=>1,real:()=>clock,check:()=>({ok:true}),answer:()=>how,place:r=>placed.push(r.target)})};};
 for(const [how,first,then,count] of [['normal','confirmed','confirmed',1],['refused','refused','refused',0],['silent','not_confirmed','confirmed',1],['lost','not_confirmed','not_made',0]]){
  const {desk,placed}=make(how);assert.equal((await desk.submit(REQ)).step,first,how);
  if(how==='lost')assert.equal((await desk.recheck(REQ.id)).step,'not_confirmed','too soon to say it never arrived');clock+=AFTER_SEND;assert.equal((await desk.recheck(REQ.id)).step,then,how);assert.equal(placed.length,count,how);}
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

// ---------- found in the December 24 review ----------
const {auctionAt,whyNotBid,whyNotNominate,whyNotYears,mostOn}=await import('../src/live_rooms/auction_model.js'),{practiceSlots}=await import('../src/live_rooms/practice.js');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
test('past 35 in 2026: no roster ever was, and the one nomination that counted 36 leaned on a player MFL dropped',()=>{
 const over=[];for(const r of ROOMS.events.faa.rows){const m=auctionAt({replay:ROOMS,id:'faa',team:r[2],now:r[0]*1000,who:WHO});assert.ok(m.teams.every(t=>t.stand.size<=35));assert.equal(m.past.size,0);if(r[1]!=='W'&&m.me.stand.withLeads>35)over.push([r[2],r[3],m.me.leading.map(p=>p.playerId).filter(id=>id!==r[3])]);}
 assert.deepEqual(over,[['0006','13968',['16649']]]);
 const end=readAuction(ROOMS.events.faa.rows,{event:EV});assert.deepEqual(end.noResult.map(p=>p.playerId),['16649']);
});
/** A made-up auction: one team with `size` players on $1,000 each, `spare` dollars left, and players anyone may bid on. */
function small({size=26,spare=10000,open=['1','2','3','4','5','6','7','8'],rows=[]}={}){
 const lineup=['QB','QB','RB','RB','RB','WR','WR','WR','WR','TE','PK','PN','DL','DL','DL','LB','LB','DB','DB'],pos=i=>lineup[i]??'WR',P={WR:'WR',RB:'RB',QB:'QB',TE:'TE',PK:'PK',PN:'PN',DL:'DE',LB:'LB',DB:'CB'};
 const ids=Array.from({length:size},(_,i)=>String(500+i));
 return {season:2027,players:[...ids.map((id,i)=>[id,'Player '+id,P[pos(i)],null]),...[...open,'90','91','92'].map(id=>[id,'Player '+id,'WR',null])],era:{pool:[]},draft:{picks:[]},
  events:{faa:{opensAt:t,lastNominationDay:'2026-08-03',windows:null,rows:[...open.map((id,i)=>[t+i,'N','0002',id,1000,null]),...rows]},era:{opensAt:t,rows:[]}},
  faa:{opening:ids.map(id=>['0001',id,'ROSTER',1000,1]),openingAdjustments:Object.fromEntries(Array.from({length:12},(_,i)=>[String(i+1).padStart(4,'0'),i?0:300000-size*1000-spare])),moves:[],statuses:[],salaries:[],adjustments:[],free:['90','91','92'],cuts:[]}};
}
/** The desk against a slow stand-in for MFL. Bids land in `placed`; how(n) says what happens to the nth one that is sent. */
function slowDesk(replay,{how=()=>'made',now=(t+100)*1000}={}){
 const people=names(replay),placed=[],truth=new Map();let sent=0,most=0,busy=0;
 const at=(holds=[])=>auctionAt({replay,id:'faa',team:'0001',now,who:people,bids:placed.slice(),holds});
 const desk=createDesk({now:()=>now,
  check:async(r,{holds})=>{busy++;most=Math.max(most,busy);await wait(Math.random()*4);const m=at(holds),x={replay,player:r.target,amount:r.amount,who:people},why=r.kind==='nominate'?whyNotNominate(m,x):whyNotBid(m,x);await wait(Math.random()*4);busy--;return why?{ok:false,why:typeof why==='string'?why:why.why}:{ok:true};},
  send:async r=>{const h=how(sent++);truth.set(r.id,h);await wait(Math.random()*6);if(h==='refused')return {refused:true};if(h!=='lost')placed.push({at:t+99,playerId:r.target,max:r.amount});return {};},
  readBack:async r=>{await wait(Math.random()*4);const h=truth.get(r.id);return h==='made'||h==='checked'?{state:'made'}:{state:'unknown'};}});
 return {desk,placed,at,settle(){for(const [id,h] of truth)truth.set(id,h==='silent'?'checked':h);},get sent(){return sent;},get together(){return most;}};
}
const bid=(id,target,amount,kind='bid')=>({id:'request-'+String(id).padStart(4,'0'),kind,team:'0001',target,amount});
test('two bids pressed at once can’t both use the same money: $8,000 and $8,000 with $10,000 to spend',async()=>{
 for(let i=0;i<10;i++){const w=slowDesk(small()),[a,b]=await Promise.all([w.desk.submit(bid(1,'1',8000)),w.desk.submit(bid(2,'2',8000))]);
  assert.deepEqual([a.step,b.step],['confirmed','refused']);assert.match(b.why,/more than you can bid/);assert.equal(w.sent,1);}
 // Money that is really there is still usable at once.
 const w=slowDesk(small()),both=await Promise.all([w.desk.submit(bid(1,'1',6000)),w.desk.submit(bid(2,'2',4000))]);assert.deepEqual(both.map(r=>r.step),['confirmed','confirmed']);
});
test('while an answer isn’t confirmed its money and spot stay held, and come back only when MFL is checked',async()=>{
 const w=slowDesk(small(),{how:n=>n===0?'lost':'made'}),first=await w.desk.submit(bid(1,'1',8000));assert.equal(first.step,'not_confirmed');assert.deepEqual(w.desk.holds('0001').map(x=>[x.playerId,x.amount]),[['1',8000]]);assert.deepEqual(w.desk.holds('0002'),[]);
 assert.equal((await w.desk.submit(bid(2,'2',3000))).step,'refused');assert.equal((await w.desk.submit(bid(3,'2',2000))).step,'confirmed');
 // A bid that did arrive counts once, not twice: it is on the board and held at the same time.
 const s=slowDesk(small(),{how:()=>'silent'});await s.desk.submit(bid(1,'1',8000));assert.equal(s.at(s.desk.holds('0001')).me.stand.committed,8000);s.settle();assert.equal((await s.desk.recheck('request-0001')).step,'confirmed');assert.deepEqual(s.desk.holds('0001'),[]);assert.equal(s.at().me.stand.committed,8000);
 // Raising a maximum holds the higher of the two.
 const u=slowDesk(small(),{how:n=>n?'lost':'made'});await u.desk.submit(bid(1,'1',3000));await u.desk.submit(bid(2,'1',7000));assert.equal(u.at(u.desk.holds('0001')).me.stand.committed,7000);
 // Checking twice at once settles it once.
 const v=slowDesk(small(),{how:()=>'silent'});await v.desk.submit(bid(1,'1',8000));v.settle();assert.deepEqual((await Promise.all([v.desk.recheck('request-0001'),v.desk.recheck('request-0001')])).map(r=>r.step),['confirmed','confirmed']);
});
test('forty requests at once, with every kind of answer: never more money than the team has, never a 36th player',async()=>{
 let seed=11;const rnd=n=>(seed=(seed*1103515245+12345)%2147483648)%n,open=Array.from({length:40},(_,i)=>String(i+1));
 for(let round=0;round<12;round++){
  const size=round%2?26:31,spare=round%2?15000:90000,replay=small({size,spare,open}),answers=['made','made','silent','lost','refused'],w=slowDesk(replay,{how:()=>answers[rnd(5)]}),asked=open.map((id,i)=>bid(i+1,id,(2+rnd(7))*1000));
  const out=await Promise.all(asked.map(r=>w.desk.submit(r))),counted=out.map((r,i)=>[r,asked[i]]).filter(([r])=>['confirmed','not_confirmed'].includes(r.step)).map(([,a])=>a);
  // Worked out here from the requests themselves: every bid that was made, or may have been, at its full amount.
  const spent=counted.reduce((n,a)=>n+a.amount,0),players=size+counted.length,keep=Math.max(0,27-players)*1000;
  assert.ok(spent+keep<=spare,'round '+round+': '+spent+' of '+spare);assert.ok(players<=35,'round '+round+': '+players+' players');assert.ok(counted.length>1);assert.equal(w.together,1,'one rules check at a time for a team');assert.equal(w.sent,out.filter(r=>r.step!=='refused').length+out.filter(r=>r.step==='refused'&&/MFL/.test(r.why)).length);
  if(size===31)assert.equal(players,35,'and every spot that is free can be used');
 }
});
test('one team’s line never holds up another, and a check that fails lets the next one through',async()=>{
 let free;const stuck=new Promise(r=>free=r),desk=createDesk({check:r=>r.team==='0001'?stuck:{ok:true},send:()=>({}),readBack:()=>({state:'made'})}),slow=desk.submit({...REQ,id:'request-slow'});
 assert.equal((await desk.submit({...REQ,id:'request-fast',team:'0002'})).step,'confirmed');free({ok:true});assert.equal((await slow).step,'confirmed');
 let n=0;const bad=createDesk({check:()=>{if(!n++)throw Error('down');return {ok:true};},send:()=>({}),readBack:()=>({state:'made'})});assert.deepEqual((await Promise.all([bad.submit(REQ),bad.submit({...REQ,id:'request-next',target:'98'})])).map(r=>r.step),['refused','confirmed']);
});
test('nominations at once: only two a day, a lost one still uses its turn until it is checked, and money is shared with bids',async()=>{
 const w=slowDesk(small({open:['1']}),{how:n=>n===0?'lost':'made'}),out=await Promise.all(['90','91','92'].map((id,i)=>w.desk.submit(bid(i+1,id,1000,'nominate'))));assert.deepEqual(out.map(r=>r.step),['not_confirmed','confirmed','refused']);assert.match(out[2].why,/two nominations/);
 const m=slowDesk(small({open:['1']})),pair=await Promise.all([m.desk.submit(bid(1,'90',8000,'nominate')),m.desk.submit(bid(2,'1',8000))]);assert.deepEqual(pair.map(r=>r.step),['confirmed','refused']);
});
test('a held amount nobody can read makes the room unknown, and nothing goes through',()=>{
 const replay=small(),people=names(replay),m=auctionAt({replay,id:'faa',team:'0001',now:(t+100)*1000,who:people,holds:[{kind:'bid',playerId:'1',at:(t+99)*1000}]});assert.equal(m.me.stand.available,null);assert.match(whyNotBid(m,{replay,player:'2',amount:2000,who:people}),/can’t be confirmed/);
});
test('years on a win share the same money: more in the first year than the team has left is refused, and held while unsettled',()=>{
 const win=[t+90000,'W','0001','1',2000,null],replay=small({size:27,spare:9000,open:['1','2'],rows:[[t+50,'B','0001','1',2000,null],win]}),people=names(replay),now=(t+90001)*1000,at=holds=>auctionAt({replay,id:'faa',team:'0001',now,who:people,holds});
 assert.equal(at([]).me.stand.available,7000);assert.equal(whyNotYears(at([]),{player:'1',schedule:[9000,1000]}),null);assert.match(whyNotYears(at([]),{player:'1',schedule:[10000,1000]}),/more than your room/);
 assert.match(whyNotYears(at([]),{player:'2',schedule:[1000]}),/haven’t won/);assert.equal(at([{kind:'years',playerId:'1',schedule:[6000,1000],at:now}]).me.stand.available,3000);
 assert.equal(at([{kind:'years',playerId:'1',schedule:[1000,3000],at:now}]).me.stand.available,7000,'a lower first year frees nothing until it is confirmed');
});
test('a win that makes 36 players is never shown as won, and its team is marked over the limit',()=>{
 const rows=['1','2'].flatMap((id,i)=>[[t+50+i,'B','0001',id,2000,null],[t+90000+i,'W','0001',id,2000,null]]),replay=small({size:34,spare:90000,open:['1','2','3'],rows}),m=auctionAt({replay,id:'faa',team:'0001',now:(t+90010)*1000,who:names(replay)});
 assert.deepEqual([...m.past],['2']);assert.equal(m.status(m.board.byPlayer.get('1')),'Won');assert.equal(m.status(m.board.byPlayer.get('2')),'Not valid');assert.deepEqual([m.me.stand.size,m.me.won.map(p=>p.playerId).sort(),m.me.wonFor,m.me.past.length],[36,['1','2'],4000,1]);
 // One rule for the money and the Won total: MFL's record stands until the commissioner settles it, so both count him, marked not valid.
 const before=auctionAt({replay,id:'faa',team:'0001',now:(t+40)*1000,who:names(replay)});assert.equal(before.me.stand.available-m.me.stand.available,m.me.wonFor);
 assert.match(whyNotYears(m,{player:'2',schedule:[2000]}),/isn’t valid/);
});
test('practice is told apart from 2026: every player it touched and every team whose numbers it moved, and nothing when it is off',()=>{
 const id='13593',win=ROOMS.events.faa.rows.find(r=>r[1]==='W'&&r[3]===id),me='0001',now=(win[0]+48*H)*1000,args={replay:ROOMS,id:'faa',team:me,now,who:WHO};
 const off=auctionAt(args);assert.equal(off.practiced.players.size,0);assert.equal(off.practiced.teams.size,0);
 const on=auctionAt({...args,bids:[{at:t+H,playerId:id,max:99000}]});assert.deepEqual([...on.practiced.players],[id]);assert.deepEqual([...on.practiced.teams].sort(),[me,win[2]].sort());
 // Years set in practice on a real 2026 win mark the player and the team too.
 const own=ROOMS.events.faa.rows.find(r=>r[1]==='W'&&r[2]===me),y=auctionAt({...args,years:new Map([[own[3],[own[4]+1000,own[4]-1000]]])});assert.deepEqual([...y.practiced.players],[own[3]]);assert.ok(y.practiced.teams.has(me));
});
test('practice picks are told apart from 2026: your pick, the team that got the player passed on, and picks a stopped trade left in place',()=>{
 const at=i=>DR.picks[i],real=readDraft(DR),marked=mine=>{const {picks,trades,swapped}=withPracticePicks(DR,mine);return practiceSlots(readDraft({order:DR.order,picks,trades}),real,{mine,swapped});};
 assert.equal(marked(new Map()).size,0);assert.deepEqual([...marked(new Map([['1.04',{playerId:at(12)[3],at:at(3)[4]-1}]]))],['1.04','2.01']);
 assert.deepEqual([...marked(new Map([['1.04',{playerId:at(3)[3],at:at(3)[4]-1}]]))],['1.04'],'the same player as in 2026 is still a practice pick');
 const free=DR.prospects.find(id=>!DR.picks.some(p=>p[3]===id));assert.deepEqual([...marked(new Map([['3.08',{playerId:free,at:DR.picks.find(p=>p[0]===3&&p[1]===7)[4]}]]))],['3.08','4.08','5.01']);
});
test('a real 2026 win that only practice pushed past 35 says Practice too',()=>{
 const rows=[[t+50,'B','0001','2',2000,null],[t+90000,'W','0001','2',2000,null]],replay=small({size:34,spare:90000,open:['1','2'],rows}),args={replay,id:'faa',team:'0001',now:(t+90010)*1000,who:names(replay)};
 assert.equal(auctionAt(args).past.size,0);const m=auctionAt({...args,bids:[{at:t+40,playerId:'1',max:5000}]});
 assert.deepEqual([m.board.byPlayer.get('1').wonBy,[...m.past]],['0001',['2']]);assert.deepEqual([...m.practiced.players].sort(),['1','2']);
});

// ---------- found in the second review ----------
const SOON={checkMs:25,sendMs:25,readMs:25,stopMs:25},never=()=>new Promise(()=>{});
test('an error anywhere in one request never blocks that team’s next one, and a request that broke before sending sent nothing',async()=>{
 // A watcher on the page that throws, at every step.
 let sent=0;const loud=createDesk({check:()=>({ok:true}),send:()=>{sent++;return {};},readBack:()=>({state:'made'})});loud.watch(()=>{throw Error('page');});
 assert.deepEqual((await Promise.all(['1','2','3'].map((x,i)=>loud.submit({...REQ,id:'request-loud'+i,target:x})))).map(r=>r.step),['confirmed','confirmed','confirmed']);assert.equal(sent,3);assert.deepEqual(loud.holds('0001'),[]);
 // A clock that fails once, in the middle of the check.
 let bad=false,out=0;const clock=createDesk({now:()=>{if(bad){bad=false;throw Error('clock');}return 5;},check:r=>{bad=r.target==='1';return {ok:true};},send:()=>{out++;return {};},readBack:()=>({state:'made'})});
 const [a,b]=await Promise.all(['1','2'].map((x,i)=>clock.submit({...REQ,id:'request-clock'+i,target:x})));assert.ok(['confirmed','refused'].includes(a.step));assert.equal(b.step,'confirmed');assert.equal(out,a.step==='confirmed'?2:1);assert.deepEqual(clock.waiting('0001'),[]);
});
test('a check that never answers is refused with nothing sent, its late answer changes nothing, and the next request goes on',async()=>{
 const sent=[];let late;const desk=createDesk({...SOON,check:r=>r.target==='1'?new Promise(r=>late=r):{ok:true},send:r=>{sent.push(r.target);return {};},readBack:()=>({state:'made'})});
 const [a,b]=await Promise.all([desk.submit({...REQ,target:'1'}),desk.submit({...REQ,id:'request-after',target:'2'})]);assert.equal(a.step,'refused');assert.match(a.why,/too long.*Nothing was sent/);assert.equal(b.step,'confirmed');
 late({ok:true});await wait(40);assert.deepEqual(sent,['2']);assert.equal(desk.get(REQ.id).step,'refused');assert.deepEqual(desk.holds('0001'),[]);
});
test('a send that never answers is Not confirmed and keeps its hold: MFL not having it yet isn’t proof while it may still arrive',async()=>{
 let seen={state:'unknown'},sent=0,finish,clock=0;const desk=createDesk({...SOON,real:()=>clock,check:()=>({ok:true}),send:()=>{sent++;return new Promise(r=>finish=r);},readBack:()=>seen});
 const r=await desk.submit(REQ);assert.equal(r.step,'not_confirmed');assert.equal(desk.holds('0001')[0].amount,REQ.amount);
 seen={state:'not_made'};assert.equal((await desk.recheck(REQ.id)).step,'not_confirmed');assert.equal(desk.holds('0001').length,1);
 // Once the send itself has ended, and the wait after it, MFL's list settles it.
 finish({});await wait(1);assert.equal((await desk.recheck(REQ.id)).step,'not_confirmed');assert.equal(desk.holds('0001').length,1);clock+=AFTER_SEND;assert.equal((await desk.recheck(REQ.id)).step,'not_made');assert.deepEqual(desk.holds('0001'),[]);assert.equal(sent,1);
 // It did arrive: confirmed, even though the send never answered.
 seen={state:'unknown'};await desk.submit({...REQ,id:'request-again'});seen={state:'made'};assert.equal((await desk.recheck('request-again')).step,'confirmed');
 // Reading back that never answers is no answer either.
 const slow=createDesk({...SOON,check:()=>({ok:true}),send:()=>({}),readBack:never});assert.equal((await slow.submit(REQ)).step,'not_confirmed');assert.equal((await slow.recheck(REQ.id)).step,'not_confirmed');assert.equal(slow.holds('0001').length,1);
});
test('MFL’s list saying no after the wait is final: refused, and the money and spot come back',async()=>{
 let seen={state:'unknown'},sent=0,clock=0;const desk=createDesk({real:()=>clock,check:()=>({ok:true}),send:()=>{sent++;return {};},readBack:()=>seen});await desk.submit(REQ);assert.equal(desk.holds('0001').length,1);
 seen={state:'refused',why:'Bid too low'};clock+=AFTER_SEND;const r=await desk.recheck(REQ.id);assert.deepEqual([r.step,r.why,r.done],['refused','Bid too low',true]);assert.deepEqual(desk.holds('0001'),[]);assert.equal(desk.moneyKnown('0001'),true);
 seen={state:'made'};assert.equal((await desk.submit({...REQ,id:'request-new1'})).step,'confirmed');assert.equal(sent,2);
});
test('a practice request that never arrives still marks its team and player: the money, spots and nominations it holds aren’t 2026’s',()=>{
 const now=(t+30*H)*1000,args={replay:ROOMS,id:'faa',team:'0001',now,who:WHO},plain=auctionAt(args),open=plain.board.open.find(p=>p.leader!=='0001').playerId,free=ROOMS.faa.free.find(id=>!plain.board.byPlayer.has(id));
 for(const kind of ['bid','nominate']){const id=kind==='bid'?open:free,m=auctionAt({...args,holds:[{kind,playerId:id,amount:4000,at:now}]});
  assert.equal(plain.me.stand.available-m.me.stand.available,4000);assert.deepEqual([...m.practiced.teams],['0001'],kind);assert.deepEqual([...m.practiced.players],[id],kind);}
 assert.equal(plain.practiced.teams.size,0);
});
test('rewinding: a later real win that practice takes to 36 is Practice and Not valid, and is simply Won with practice off',()=>{
 const rows=[[t+50,'B','0001','2',2000,null],[t+90000,'W','0001','2',2000,null]],replay=small({size:34,spare:90000,open:['1','2'],rows}),bids=[{at:t+40,playerId:'1',max:5000}],at=(s,b)=>auctionAt({replay,id:'faa',team:'0001',now:(t+s)*1000,who:names(replay),bids:b});
 assert.equal(at(60,bids).past.size,0);const m=at(90010,bids);assert.equal(m.status(m.board.byPlayer.get('2')),'Not valid');assert.ok(m.practiced.players.has('2'));
 const off=at(90010,[]);assert.equal(off.status(off.board.byPlayer.get('2')),'Won');assert.equal(off.practiced.players.size,0);
});

// ---------- found in the third review ----------
/** A send that hangs. stop: whether it ends when it is told to stop. finish() ends it as if it had answered. */
function hung({stop=true}={}){
 const w={seen:{state:'unknown'},sent:0,reads:0,finish:null,clock:1000};
 w.desk=createDesk({...SOON,real:()=>w.clock,check:()=>({ok:true}),send:(r,{signal})=>{w.sent++;return new Promise((ok,no)=>{w.finish=ok;if(stop)signal.addEventListener('abort',()=>no(Error('stopped')));});},readBack:()=>{w.reads++;return typeof w.seen==='function'?w.seen():w.seen;}});return w;
}
test('while a send may still arrive nothing gives its money back: not a refusal, not a list without it',async()=>{
 for(const state of ['refused','not_made']){
  const w=hung();w.seen={state};assert.equal((await w.desk.submit(REQ)).step,'not_confirmed',state+' at the first read');assert.equal((await w.desk.recheck(REQ.id)).step,'not_confirmed',state);assert.equal(w.desk.holds('0001').length,1);
  w.finish({});await wait(1);w.clock+=AFTER_SEND;assert.equal((await w.desk.recheck(REQ.id)).step,state);assert.deepEqual(w.desk.holds('0001'),[]);assert.equal(w.sent,1);
 }
});
test('a list that was asked for before the send ended proves nothing, even if it comes back after',async()=>{
 for(const state of ['refused','not_made']){
  const w=hung();await w.desk.submit(REQ);w.seen=async()=>{w.finish({});await wait(5);return {state};};assert.equal((await w.desk.recheck(REQ.id)).step,'not_confirmed',state);assert.equal(w.desk.holds('0001').length,1);
  w.seen={state};w.clock+=AFTER_SEND;assert.equal((await w.desk.recheck(REQ.id)).step,state);
 }
});
test('a stuck send has a way out: stop it, wait, then MFL’s list decides. It never sends again and time alone never settles it',async()=>{
 for(const [state,step] of [['not_made','not_made'],['refused','refused'],['made','confirmed'],['unknown','not_confirmed']]){
  const w=hung();assert.equal((await w.desk.submit(REQ)).stuck,true);await wait(60);assert.equal(w.desk.holds('0001').length,1,'time passing releases nothing');w.seen={state};const first=await w.desk.stopAndSettle(REQ.id);
  // stopping ends only this side of it. A list read right after can't say MFL won't still take it; one that shows it can
  assert.deepEqual([first.step,first.stuck],[state==='made'?'confirmed':'not_confirmed',false],state);assert.equal(w.desk.holds('0001').length,state==='made'?0:1);if(state==='made')continue;
  if(state!=='unknown')assert.match(first.why,/stopped.*MFL may still take it.*stays held/);assert.equal(first.checkAfter,w.clock+AFTER_SEND);
  w.clock+=AFTER_SEND-1;const reads=w.reads;assert.equal((await w.desk.recheck(REQ.id)).step,'not_confirmed','too soon');assert.equal(w.reads,reads+1);
  w.clock+=60*AFTER_SEND;await wait(5);assert.equal(w.desk.holds('0001').length,1,'the wait being over releases nothing without a new list');
  const r=await w.desk.recheck(REQ.id);assert.equal(r.step,step,state);assert.equal(w.desk.holds('0001').length,step==='not_confirmed'?1:0);assert.equal((await w.desk.stopAndSettle(REQ.id)).step,step,'pressing again changes nothing');assert.equal(w.sent,1);
 }
 assert.equal(await hung().desk.stopAndSettle('request-none'),null);
});
test('a send that won’t stop is settled only when MFL’s list shows it, or shows it is too late for it to count',async()=>{
 const w=hung({stop:false});await w.desk.submit(REQ);w.seen={state:'not_made'};const r=await w.desk.stopAndSettle(REQ.id);assert.deepEqual([r.step,r.stuck],['not_confirmed',true]);assert.match(r.why,/may still arrive/);assert.equal(w.desk.holds('0001').length,1);
 w.seen={state:'unknown',closed:true};assert.equal((await w.desk.stopAndSettle(REQ.id)).step,'not_confirmed','an unread list closes nothing');
 w.seen={state:'not_made',closed:true};assert.equal((await w.desk.stopAndSettle(REQ.id)).step,'not_made');assert.deepEqual(w.desk.holds('0001'),[]);assert.equal(w.sent,1);
});
test('the bid lands just after it was stopped, and after a list without it was read: the hold is still there, and the later list confirms it',async()=>{
 const w=hung();await w.desk.submit(REQ);w.seen={state:'not_made'};assert.equal((await w.desk.stopAndSettle(REQ.id)).step,'not_confirmed');assert.equal(w.desk.holds('0001')[0].amount,REQ.amount);assert.equal(w.desk.moneyKnown('0001'),false);
 assert.equal((await w.desk.submit({...REQ,id:'request-after'})).step,'refused','nothing more on him meanwhile');
 w.seen={state:'made'};assert.equal((await w.desk.recheck(REQ.id)).step,'confirmed');assert.equal(w.sent,1);
});
test('a list asked for before the wait was over doesn’t count, even if it comes back after; pressing Stop again starts no new wait',async()=>{
 const w=hung();await w.desk.submit(REQ);w.seen={state:'not_made'};const until=(await w.desk.stopAndSettle(REQ.id)).checkAfter;w.clock+=1000;assert.equal((await w.desk.stopAndSettle(REQ.id)).checkAfter,until);
 w.clock=until-1;w.seen=()=>{w.clock=until+5000;return {state:'not_made'};};assert.equal((await w.desk.recheck(REQ.id)).step,'not_confirmed');w.seen={state:'not_made'};assert.equal((await w.desk.recheck(REQ.id)).step,'not_made');
});
test('practice can show a stuck send: held until it is stopped, then settled from the list',async()=>{
 let clock=5000;const placed=[],desk=practiceDesk({now:()=>1,real:()=>clock,check:()=>({ok:true}),answer:()=>'stuck',place:r=>placed.push(r.target),sendMs:20}),r=await desk.submit(REQ);assert.deepEqual([r.step,r.stuck],['not_confirmed',true]);
 assert.equal((await desk.recheck(REQ.id)).step,'not_confirmed');assert.equal((await desk.stopAndSettle(REQ.id)).step,'not_confirmed');clock+=AFTER_SEND;assert.equal((await desk.recheck(REQ.id)).step,'not_made');assert.deepEqual([placed,desk.holds('0001')],[[],[]]);
});
test('a team over the cap is told by how much, and is Not valid only when it already is; exactly at the limit is fine',()=>{
 // TEAM is $150,000 with 16 players
 const at=(adjustments,leading=[])=>standing({roster:TEAM,adjustments,leading});
 assert.equal(overCap(at(149999)),null);assert.equal(overCap(at(150000)),null);assert.deepEqual(overCap(at(150001)),{by:1,already:true});assert.deepEqual(overCap(at(162500)),{by:12500,already:true});
 // $290,000 spent and leading for $14,000: over only if it wins him, and a leading bid can still be lost
 const maybe=at(140000,[{playerId:'1',price:14000,pos:'PN'}]);assert.deepEqual(overCap(maybe),{by:4000,already:false});
 assert.equal(overCap(standing({roster:TEAM})),null,'a missing figure isn’t over, it isn’t known');assert.equal(overCap(null),null);
 const no=mostFor(at(162500),{pos:'WR'});assert.deepEqual([no.code,no.most],['over_cap',0]);assert.match(no.why,/^You’re over the cap by \$12,500\.$/);assert.match(mostFor(maybe,{pos:'WR'}).why,/by \$4,000 if you win everyone you lead/);
});
test('no answer, a network error, or an answer that isn’t a refusal: “not changed” only from a list asked for after the wait, and the hold stays until then',async()=>{
 for(const [how,send] of [['a network error',()=>{throw Error('reset');}],['a late network error',async()=>{await wait(2);throw Error('reset');}],['nothing',()=>undefined],['OK, and the list lacks it',()=>({ok:true})]]){
  let clock=1000,seen={state:'not_made'},sent=0,reads=0;const desk=createDesk({real:()=>clock,check:()=>({ok:true}),send:r=>{sent++;return send(r);},readBack:()=>{reads++;return seen;}});
  const r=await desk.submit(REQ);assert.equal(r.step,'not_confirmed',how);assert.equal(r.checkAfter,1000+AFTER_SEND);
  const soon=await desk.recheck(REQ.id);assert.equal(soon.step,'not_confirmed',how);assert.match(soon.why,/MFL may already have it.*stays held/);assert.equal(desk.holds('0001')[0].amount,REQ.amount);
  clock+=AFTER_SEND-1;assert.equal((await desk.recheck(REQ.id)).step,'not_confirmed');clock+=5*AFTER_SEND;await wait(3);assert.equal(desk.get(REQ.id).step,'not_confirmed','the wait being over settles nothing');
  const before=reads;assert.equal((await desk.recheck(REQ.id)).step,'not_made',how);assert.equal(reads,before+1);assert.deepEqual(desk.holds('0001'),[]);assert.equal(sent,1);
  // MFL had it all along: its list says so at any time, with no wait
  seen={state:'not_made'};await desk.submit({...REQ,id:'request-more'});seen={state:'made'};assert.equal((await desk.recheck('request-more')).step,'confirmed',how);
 }
});
test('only a refusal from MFL itself skips the wait: at once, or when it comes late',async()=>{
 const at=createDesk({real:()=>0,check:()=>({ok:true}),send:()=>({refused:true,why:'Bid too low'}),readBack:()=>({state:'unknown'})}),r=await at.submit(REQ);assert.deepEqual([r.step,r.why],['refused','Bid too low']);assert.deepEqual(at.holds('0001'),[]);
 const w=hung();w.seen={state:'not_made'};assert.equal((await w.desk.submit(REQ)).step,'not_confirmed');w.finish({refused:true,why:'Bid too low'});await wait(1);assert.notEqual((await w.desk.recheck(REQ.id)).step,'not_confirmed');assert.deepEqual(w.desk.holds('0001'),[]);assert.equal(w.sent,1);
});
test('an unclear refusal, a clock that fails and an end nobody timed never free the hold early',async()=>{
 for(const refused of ['false','no','maybe',1,{},[]]){
  let clock=1000;const desk=createDesk({real:()=>clock,check:()=>({ok:true}),send:()=>({refused}),readBack:()=>({state:'not_made'})}),r=await desk.submit(REQ);
  assert.equal(r.step,'not_confirmed',JSON.stringify(refused));assert.equal(desk.holds('0001').length,1);clock+=AFTER_SEND-1;assert.equal((await desk.recheck(REQ.id)).step,'not_confirmed');clock+=1;assert.equal((await desk.recheck(REQ.id)).step,'not_made');
 }
 let clock=1000,broken=true;const desk=createDesk({real:()=>{if(broken)throw Error('no clock');return clock;},check:()=>({ok:true}),send:()=>({ok:true}),readBack:()=>({state:'not_made'})});
 assert.equal((await desk.submit(REQ)).step,'not_confirmed');assert.equal((await desk.recheck(REQ.id)).step,'not_confirmed','a clock that throws breaks nothing');clock+=9*AFTER_SEND;
 broken=false;assert.equal((await desk.recheck(REQ.id)).step,'not_confirmed','the wait starts at the first good reading');clock+=AFTER_SEND-1;assert.equal((await desk.recheck(REQ.id)).step,'not_confirmed');clock+=1;assert.equal((await desk.recheck(REQ.id)).step,'not_made');assert.deepEqual(desk.holds('0001'),[]);
});
