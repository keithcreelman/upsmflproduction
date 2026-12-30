// The cap planner's rules (src/data/planner.js) and what it works from (src/data/planner_inputs.js). Every player and amount here is made up.
// The rules are in docs/league_context_v1.md. No network, no league data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {make,words,known,lo,hi,add,sub,neg,usd,LIM,CAP,pickCost,firstLeast,pickKey,goodBuy,when,day} from '../src/data/planner.js';
import {plannerInputs} from '../src/data/planner_inputs.js';

const at=text=>Date.parse(text),NOW=at('2026-12-15T12:00:00-05:00'),CLOSES=at('2026-12-20T09:00:00-05:00'),EXTEND_BY=at('2027-01-03T09:00:00-05:00');
const OPENS=at('2027-01-08T20:00:00-05:00'),MINE='0001',OTHER='0002';
/** One made-up contract. Without anything said it is a plain veteran, level, free to cut. */
const deal=(y,o={})=>({y,ld:0,rk:0,term:y.length,cut:0,end:0,cs:'Vet-FAA',...o});
const ROOKIE={rk:1,term:3,cs:'Rookie-Draft'};
/** 28 active players at $2,000 for this season only, then whatever a test adds: [id, contract, {fid, st, pos, win}]. */
function world(extra=[],o={}){
 const players=[],x={},put=(id,contract,p={})=>{x[id]=contract;players.push({id,n:'Player '+id,pos:'WR',st:'ROSTER',fid:MINE,win:[],...p});};
 for(let i=1;i<=(o.filler??28);i++)put('f'+i,deal([2000]),{pos:['QB','RB','WR','TE','PK','PN','DL','LB','DB'][i%9]});
 extra.forEach(e=>put(...e));
 return {season:2026,plan:2027,fid:MINE,now:NOW,asOf:NOW,players,x,booked:{[MINE]:0,[OTHER]:0},picks:[],used:{mym:{[MINE]:0},rsNext:{[MINE]:0}},cal:{tagDeadline:'2027-05-20',contractDeadline:'2027-09-01',freeAgentAuction:'2027-07-20'},
  opens:{at:OPENS},names:{[MINE]:'Home Team',[OTHER]:'Away Team'},room:{[MINE]:200000,[OTHER]:50000},...o.D};
}
const plan=(extra,moves,o={})=>make(world(extra,o)).evaluate({moves,...o.plan},{now:o.now??NOW});
const last=r=>r.items.at(-1),refused=(r,pattern,kind)=>{assert.equal(last(r).ok,false,'it should be left out');assert.match(last(r).why,pattern);if(kind)assert.equal(last(r).kind,kind);};
const says=(list,pattern)=>list.filter(t=>pattern.test(t)).length;
const cut=(id,when='now')=>({k:'cut',id,at:when}),ext=(id,years=1,first)=>({k:'ext',id,years,...(first?{first}:{})}),mym=(id,years=3)=>({k:'mym',id,years}),rs=(id,...to)=>({k:'rs',id,to}),swap=o=>({k:'trade',tid:'t',fid:OTHER,out:[],in:[],po:[],pi:[],cs:0,cg:0,...o});
const PICKUP=['new',deal([5000],{cs:'Vet-WW',mym:1,e1:9000,e2:12000}),{win:[['mym',CLOSES,null],['extend',EXTEND_BY,'Sun, Dec 20, 9:00 AM']]}];
const threes=n=>Array.from({length:n},(_,i)=>['t'+i,deal([1000,1000,1000])]),loaded=n=>Array.from({length:n},(_,i)=>['l'+i,deal([3000,2000],{ld:1})]);
const pick=(r,o=MINE,h=o)=>({y:2027,r,o,h});

// ---- amounts ----
test('amounts: unknown is a range with an open side, never $0',()=>{
 assert.deepEqual(add([0,null],5000),[5000,null]);assert.deepEqual(sub(10000,[0,null]),[null,10000]);assert.deepEqual(neg([1000,3000]),[-3000,-1000]);assert.equal(add([1000,2000],[1000,0]),2000);
 assert.deepEqual([words(5000),words([5000,15000]),words([5000,null]),words([null,5000]),words([null,null]),usd(-1200)],['$5,000','$5,000 to $15,000','At least $5,000','At most $5,000','Not known','−$1,200']);
 assert.deepEqual([known(0),known(null),known([1,2]),lo([1,2]),hi([1,2]),lo(7)],[true,false,false,1,2,7]);
 assert.deepEqual([firstLeast(95000),firstLeast(96000),firstLeast(2000)],[19000,20000,1000]);
});
test('dates, picks and the seasons',()=>{
 assert.equal(when(NOW),'Tue, Dec 15, 12:00 PM ET');assert.equal(day('2027-05-20'),'May 20, 2027');assert.deepEqual([make(world()).base,make(world()).planned],[2026,2027]);assert.equal(pickKey(pick(1,OTHER)),'2027-1-0002');
 assert.deepEqual([pickCost(1),pickCost(1,1),pickCost(1,4),pickCost(1,12),pickCost(2),pickCost(3),pickCost(5),pickCost(6)],[[5000,15000],15000,12000,5000,5000,2000,2000,1000]);
 assert.deepEqual([{amt:1000},{amt:1500},{amt:0},{amt:5000,years:3},{amt:5000,years:4}].map(goodBuy),[true,false,false,true,false]);
});
test('the starting point: this season’s room is the league’s, later seasons are the limit less what is signed',()=>{
 const r=plan([['a',deal([20000,20000,20000])],['ir',deal([10000,10000]),{st:'INJURED_RESERVE'}],['taxi',deal([2000,2000],ROOKIE),{st:'TAXI_SQUAD'}]],[],{D:{booked:{[MINE]:4000}}});
 assert.deepEqual(r.room,[200000,CAP-30000-4000,CAP-20000,CAP]);assert.equal(r.base[0],56000+20000+5000,'half of injured reserve, none of taxi');assert.deepEqual([r.items,r.stop.filter(t=>/three|loaded|tag/.test(t))],[[],[]]);
 assert.equal(plan([],[],{plan:{cap:{2028:310000}}}).room[2],310000,'the assumed limit can be changed');
});

// ---- every kind of move ----
test('cut: now, after the season, and what each leaves',()=>{
 const me=[['a',deal([20000,20000],{cut:12000,end:9000})]];
 let r=plan(me,[cut('a')]);assert.deepEqual(last(r).d,[20000,20000-12000,0,0]);assert.deepEqual(r.room.slice(0,2),[220000,CAP-12000]);assert.equal(r.pen[1],12000);
 r=plan(me,[cut('a','end')]);assert.deepEqual(r.room.slice(0,2),[200000,CAP-9000]);assert.equal(r.lim[0].players,29,'here until the season is over');assert.match(last(r).later,/roll over to 2027/);
 refused(plan(me,[cut('f1','end')]),/nothing left to cut/);refused(plan(me,[cut('a')],{now:at('2027-07-22T12:00:00-04:00')}),/after the auction starts/,'unknown');
});
test('extension: added years start after the contract, and the league’s price is the only price',()=>{
 let r=plan([PICKUP],[ext('new',2)]);assert.deepEqual(r.room.slice(1),[CAP-12000,CAP-12000,CAP]);assert.deepEqual([last(r).by,last(r).later],[EXTEND_BY,'Opens Sun, Dec 20, 9:00 AM ET']);
 r=plan([PICKUP],[ext('new',2,5000)]);assert.deepEqual(r.room.slice(1,3),[CAP-5000,CAP-19000]);assert.equal(r.lim[1].loaded,1);refused(plan([PICKUP],[ext('new',2,4000)]),/at least \$5,000, 20% of the \$24,000/);refused(plan([PICKUP],[ext('new',1,5000)]),/Only a two-year extension/);
 refused(plan([['a',deal([5000,5000,5000],{e1:9000})]],[ext('a')]),/runs through 2028/);refused(plan([['a',deal([5000],{cs:'Tag',e1:9000})]],[ext('a')]),/tagged player/);refused(plan([['a',deal([5000,5000])]],[ext('a')]),/price for this isn’t known/,'unknown');
 r=plan([['a',deal([5000,5000],{e1:9000})]],[ext('a')]);assert.equal(r.room[2],CAP-9000);assert.match(last(r).later,/In 2027/);
});
test('extension of a rookie runs to the tag deadline; on taxi the season before it is a range and the note stays',()=>{
 const me=[['r',deal([4000],{...ROOKIE,e1:8000,e2:9000})]];assert.equal(last(plan(me,[ext('r')])).by,'2027-05-20');refused(plan(me,[ext('r')],{now:at('2027-05-21T12:00:00-04:00')}),/Rookie extensions closed May 20, 2027/,'closed');
 const r=plan([['r',deal([4000,4000],{...ROOKIE,e1:8000}),{st:'TAXI_SQUAD'}]],[ext('r')]);assert.deepEqual(r.room[1],[CAP-4000,CAP]);assert.equal(r.room[2],CAP-8000);assert.equal(says(r.asks,/extending a taxi player/),1);
});
test('tag: one season at the tag price, one a side, kickers with the defense',()=>{
 const tagged=(id,pos,price,more={})=>[id,deal([5000],{tg:{p:price,al:0,s:null,...more}}),{pos}],r=plan([tagged('a','WR',30000)],[{k:'tag',id:'a'}]);
 assert.deepEqual(r.room.slice(1,3),[CAP-30000,CAP]);assert.deepEqual(r.tags,{offense:1,defense:0});assert.equal(says(r.stop,/tags/),0);
 assert.equal(says(plan([tagged('a','WR',9000),tagged('b','TE',9000)],[{k:'tag',id:'a'},{k:'tag',id:'b'}]).stop,/2 offense tags/),1);assert.equal(says(plan([tagged('a','WR',9000),tagged('b','PK',9000)],[{k:'tag',id:'a'},{k:'tag',id:'b'}]).stop,/tags/),0);
 refused(plan([['a',deal([5000],{cs:'Tag'})]],[{k:'tag',id:'a'}]),/Free Agent Auction comes next/);refused(plan([['a',deal([5000,5000])]],[{k:'tag',id:'a'}]),/runs through 2027/);refused(plan([tagged('a','WR',9000)],[{k:'tag',id:'a'}],{now:at('2027-05-21T00:00:01-04:00')}),/Tags closed May 20, 2027/,'closed');
 assert.equal(last(plan([tagged('a','WR',9000)],[{k:'tag',id:'a'}],{now:at('2027-05-20T23:59:00-04:00')})).ok,true,'the last day counts to its end');
});
test('MYM: the same salary for two or three years, only while the window is open',()=>{
 const r=plan([PICKUP],[mym('new')]);assert.deepEqual(r.room,[200000,CAP-5000,CAP-5000,CAP]);assert.deepEqual([r.mym,last(r).by,r.lim.map(l=>l.three)],[1,CLOSES,[1,0,0]]);assert.equal(plan([PICKUP],[mym('new',2)]).lim[0].three,0);
 refused(plan([PICKUP],[mym('new',4)]),/two or three/);refused(plan([PICKUP],[mym('f1')]),/picked up in the last 14 days/);
 assert.equal(last(plan([PICKUP],[mym('new')],{now:CLOSES-1})).ok,true);refused(plan([PICKUP],[mym('new')],{now:CLOSES}),/mid-year window closed Sun, Dec 20, 9:00 AM ET/,'closed');
});
test('option, call-up and restructure',()=>{
 let r=plan([['r',deal([9000,9000],{...ROOKIE,op:14000})]],[{k:'opt',id:'r'}]);assert.equal(r.room[2],CAP-14000);assert.match(last(r).later,/by the 2027 contract deadline/);refused(plan([],[{k:'opt',id:'f1'}]),/first-round pick from 2025/);refused(plan([['r',deal([9000,9000],{...ROOKIE,op:14000})]],[{k:'opt',id:'r'}],{now:at('2027-09-02T12:00:00-04:00')}),/option deadline has passed/,'closed');
 r=plan([['r',deal([3000,3000],ROOKIE),{st:'TAXI_SQUAD'}]],[{k:'up',id:'r'}]);assert.deepEqual(r.room.slice(0,2),[197000,CAP-3000]);refused(plan([],[{k:'up',id:'f1'}]),/Already on the active roster/);
 const v=[['v',deal([10000,10000,20000])]];r=plan(v,[rs('v',20000,10000)]);assert.deepEqual(r.room.slice(0,3),[200000,CAP-20000,CAP-10000]);assert.deepEqual([r.rs,r.lim[0].loaded,r.lim[1].loaded],[1,0,1]);assert.equal(says(r.asks,/when off-season restructures open/),1);
 refused(plan(v,[rs('v',5000,25000)]),/2027 must be at least \$6,000/);refused(plan(v,[rs('v',10000,21000)]),/still add up to \$30,000/);refused(plan(v,[rs('v',10500,19500)]),/whole thousands/);refused(plan(v,[rs('v',10000,20000)]),/contract now/);refused(plan(v,[rs('v',30000,0)]),/at least \$1,000/);
 refused(plan([['r',deal([3000,3000,3000],ROOKIE)]],[rs('r',2000,4000)]),/don’t say whether a rookie contract/,'unclear');refused(plan([['w',deal([3000,3000])]],[rs('w',3000)]),/two years left/);refused(plan(v,[rs('v',20000,10000)],{now:at('2027-09-02T12:00:00-04:00')}),/contract deadline/,'closed');
 assert.equal(plan(v,[rs('v',15000,15000)]).lim[1].unknown,1,'whether an even contract is still loaded isn’t settled');
 refused(plan([],[{k:'swim',id:'f1'}]),/isn’t one the planner knows/);refused(plan([],[cut('nobody')]),/Not on your roster anymore/,'gone');
});

// ---- trades ----
const DEAL=[['a',deal([20000,20000])],['b',deal([12000,12000,12000]),{fid:OTHER}],['x',deal([8000]),{fid:OTHER}],['tx',deal([6000,6000],ROOKIE),{fid:OTHER,st:'TAXI_SQUAD'}]];
test('trade: every season’s salary changes hands, and traded salary counts in the season that is ending, until contracts roll over',()=>{
 const r=plan(DEAL,[swap({out:['a'],in:['b'],cs:4000})]);assert.deepEqual(r.room,[200000+20000-12000-4000,CAP-12000,CAP-12000,CAP]);assert.deepEqual([r.cash,r.lim[0].players,r.cashSeason],[[4000,0,0,0],29,0]);assert.equal(last(r).later,'When trades reopen after the season');assert.deepEqual(last(r).note,[]);
 assert.deepEqual(plan(DEAL,[swap({out:['a'],in:['b'],cg:5000})]).room.slice(0,2),[200000+20000-12000+5000,CAP-12000]);
 refused(plan(DEAL,[swap({out:['a']})]),/you get/);refused(plan(DEAL,[swap({in:['b']})]),/you send/);refused(plan(DEAL,[swap({out:['f1'],in:['b']})]),/can’t be traded after this season unless an extension or tag/);refused(plan(DEAL,[swap({out:['a'],in:['x']})]),/can’t be traded after this season/);refused(plan(DEAL,[swap({out:['a'],in:['f2']})]),/isn’t with Away Team anymore/,'gone');
});
test('trade: with the setting on next season, this season stays as it is and the traded salary waits',()=>{
 const o={D:{afterSeason:{counts:'next'}}},r=plan(DEAL,[swap({out:['a'],in:['b'],cs:4000})],o);assert.deepEqual(r.room,[200000,CAP-12000-4000,CAP-12000,CAP]);assert.deepEqual([r.cash,r.lim[0].players,r.cashSeason],[[0,4000,0,0],29,1]);assert.match(last(r).later,/new league year/);assert.match(last(r).note.join(),/uses 2027 salaries/);
 assert.equal(plan(DEAL,[swap({out:['a'],in:['b'],cg:5000})],o).room[1],CAP-12000+5000);assert.throws(()=>plan(DEAL,[],{D:{afterSeason:{counts:'maybe'}}}),/counts/);
});
test('trade: the most traded salary is half of the salaries in the season it counts in',()=>{
 const step=[['a',deal([30000,8000])],['b',deal([12000,12000]),{fid:OTHER}]],go=(cs,o)=>plan(step,[swap({out:['a'],in:['b'],cs})],o),next={D:{afterSeason:{counts:'next'}}};
 assert.equal(last(go(15000)).ok,true);refused(go(16000),/you can send is \$15,000, half the 2026 salary/);assert.equal(last(go(4000,next)).ok,true);refused(go(5000,next),/you can send is \$4,000, half the 2027 salary/);
 // by the next auction contracts have rolled over, so either way it is 2027
 refused(go(5000,{now:at('2027-07-22T12:00:00-04:00')}),/half the 2027 salary/);
});
test('trade: traded salary is at most half, in whole thousands, and taxi salary doesn’t count toward it',()=>{
 refused(plan(DEAL,[swap({out:['a'],in:['b'],cs:11000})]),/most traded salary you can send is \$10,000/);refused(plan(DEAL,[swap({out:['a'],in:['b'],cg:7000})]),/they can send is \$6,000/);refused(plan(DEAL,[swap({out:['a'],in:['b'],cs:500})]),/whole thousands/);
 refused(plan(DEAL,[swap({out:['a'],in:['tx'],cg:2000})]),/taxi salary doesn’t count/);assert.equal(last(plan(DEAL,[swap({out:['a'],in:['b'],cs:10000})])).ok,true);
});
test('trade: picks move with their cost, round 6 can’t, and a pick you don’t hold can’t',()=>{
 const o={D:{picks:[pick(1),pick(2),pick(1,OTHER),pick(3,OTHER)]}},go=m=>plan(DEAL,[swap(m)],o),none=plan(DEAL,[],o);
 assert.deepEqual(none.rook,[5000,15000+5000+1000]);const r=go({po:['2027-1-0001'],pi:['2027-3-0002'],out:['a'],in:['b']});assert.deepEqual(r.rook,[0,5000+2000+1000]);assert.equal(r.picks.find(p=>p.r===3).via,OTHER);
 refused(go({po:['2027-6-0001'],in:['b']}),/Round 6/);refused(go({po:['2027-3-0001'],in:['b']}),/You don’t hold/,'gone');refused(go({out:['a'],pi:['2027-2-0002']}),/Away Team doesn’t hold/,'gone');
 assert.equal(plan(DEAL,[],{...o,plan:{pk:{'2027-1-0001':{slot:4},'2027-2-0001':{taxi:true},'2027-6-0001':{taxi:false}}}}).rook,13000);
});

// ---- two moves on one player ----
test('conflicts: the later move is left out, says why, and changes nothing',()=>{
 const tag=['a',deal([5000],{tg:{p:9000,al:0}})],both=(me,...m)=>plan(me,m);
 for(const [r,why] of [[both([PICKUP],mym('new',2),ext('new')),/Already getting an MYM/],[both([PICKUP],ext('new'),cut('new')),/can’t price a cut after being extended/],[both([PICKUP],ext('new'),ext('new')),/extended twice/],[both([tag],{k:'tag',id:'a'},{k:'tag',id:'a'}),/Already being tagged/],
  [both([['a',deal([9000,9000])]],cut('a'),cut('a')),/Already being cut/],[both([['r',deal([9000,9000],{...ROOKIE,op:14000,e1:20000})]],{k:'opt',id:'r'},ext('r')),/both start in 2028/],[both(DEAL,swap({out:['a'],in:['b']}),cut('a')),/Already being traded away/],[both(DEAL,cut('a'),swap({out:['a'],in:['b']})),/already being cut/],
  [both([...DEAL,['c',deal([5000,5000])]],swap({out:['a'],in:['b']}),swap({out:['c'],in:['b']})),/already coming in another trade/]]){refused(r,why,'conflict');assert.deepEqual(last(r).room,r.items[0].room);assert.equal(r.blocked.length,1);}
});
test('moves that do go together: call up then extend, tag then trade, extend then restructure, get then cut',()=>{
 assert.equal(plan([['r',deal([4000],{...ROOKIE,e1:8000}),{st:'TAXI_SQUAD'}]],[{k:'up',id:'r'},ext('r')]).blocked.length,0);
 const r=plan([...DEAL,['a2',deal([5000],{tg:{p:9000,al:0}})]],[{k:'tag',id:'a2'},swap({out:['a2'],in:['b']})]);assert.equal(r.blocked.length,0);assert.equal(says(r.warn,/after the tag is locked/),1);
 assert.equal(plan([PICKUP],[ext('new',2),rs('new',10000,14000)]).blocked.length,0);assert.equal(plan(DEAL,[swap({out:['a'],in:['b']}),cut('b')]).room[1],CAP);
});

// ---- limits ----
test('three-year contracts: six at most, counted only with three years left, season by season',()=>{
 assert.equal(says(plan([...threes(5),PICKUP],[mym('new')]).stop,/three-year/),0);assert.equal(says(plan([...threes(6),PICKUP],[mym('new')]).stop,/three-year/),1);assert.equal(says(plan([...threes(6),PICKUP],[mym('new',2)]).stop,/three-year/),0);
 const r=plan([...threes(6),['old',deal([1000,1000],{term:3})],PICKUP],[cut('old'),mym('new')]);assert.equal(r.lim[0].three,7,'a contract down to two years frees nothing');assert.deepEqual(plan(threes(6),[]).lim.map(l=>l.three),[6,0,0]);
 const early=plan([...threes(6),PICKUP],[mym('new'),cut('t0')]),fine=plan([...threes(6),PICKUP],[cut('t0'),mym('new')]);assert.equal(says(early.stop,/three-year contract number 7 when it’s signed/),1,'the order matters');assert.equal(says(fine.stop,/three-year/),0);
});
test('three-year contracts: a two-year extension in the final season counts at once; a one-year extension never does',()=>{
 const r=plan([...threes(6),PICKUP],[ext('new',2)]);assert.deepEqual(r.lim.map(l=>l.three),[7,0,0]);assert.equal(says(r.stop,/7 three-year contracts in 2026/),1);assert.equal(says(plan([...threes(6),PICKUP],[ext('new',1)]).stop,/three-year/),0);assert.equal(says(plan([...threes(5),PICKUP],[ext('new',2)]).stop,/three-year/),0);
});
test('three-year contracts: a rookie contract from the NFL rookie season is exempt however the player was acquired, until it is extended',()=>{
 const rook=cs=>['r',deal([1000],{cs,mym:1,e1:9000,e2:9000}),{win:PICKUP[2].win}];
 for(const cs of ['Rookie-WW','Rookie-FAA','Rookie-MYM']){assert.deepEqual(plan([...threes(6),['r',deal([1000,1000,1000],{cs})]],[]).lim[0].three,6,cs);const r=plan([...threes(6),rook(cs)],[mym('r')]);assert.equal(r.lim[0].three,6,cs);assert.equal(says([...r.stop,...r.asks],/three-year/),0,cs);}
 assert.equal(plan([['r',deal([1000,1000,1000],ROOKIE)]],[]).lim[0].three,0);assert.equal(says(plan([...threes(6),rook('Rookie-WW')],[ext('r',2)]).stop,/7 three-year/),1);
});
test('loaded contracts, restructures and MYMs: at most five, three and four',()=>{
 const v=n=>Array.from({length:n},(_,i)=>['v'+i,deal([4000,4000,4000])]),re=n=>v(n).map(e=>rs(e[0],5000,3000));
 assert.equal(says(plan([...loaded(4),...v(1)],re(1)).stop,/loaded/),0);assert.equal(says(plan([...loaded(5),...v(1)],re(1)).stop,/6 loaded contracts in 2027/),1);assert.equal(says(plan(v(3),re(3)).stop,/restructures/),0);assert.equal(says(plan(v(4),re(4)).stop,/4 restructures/),1);
 const p=n=>Array.from({length:n},(_,i)=>['p'+i,PICKUP[1],PICKUP[2]]),go=n=>says(plan(p(n),p(n).map(e=>mym(e[0],2)),{D:{used:{mym:{[MINE]:3},rsNext:{[MINE]:0}}}}).stop,/MYMs/);assert.deepEqual([go(1),go(2)],[0,1]);
 const trade=plan([...loaded(5),['a',deal([5000,5000])],['b',deal([5000,4000],{ld:1}),{fid:OTHER}]],[swap({out:['a'],in:['b']})]);assert.equal(says(trade.stop,/loaded/),0,'a trade has 24 hours');assert.equal(says(trade.warn,/24 hours/),1);
 assert.equal(says(plan([...loaded(5),['u',deal([4000,4000],{ld:null})]],[cut('f1')]).warn,/can’t be read as loaded/),1);
});
test('roster: 27 to 30 active this season, 30 signed next season, ten on taxi, five quarterbacks',()=>{
 assert.equal(says(plan([],[cut('f1')]).stop,/A team needs 27/),0);assert.equal(says(plan([],[cut('f1'),cut('f2')]).stop,/That leaves 26/),1);assert.equal(says(plan([],[cut('f1'),cut('f2')],{now:OPENS+1}).stop,/A team needs 27/),0,'the season is over');
 const taxi=n=>Array.from({length:n},(_,i)=>['x'+i,deal([1000,1000],ROOKIE),{st:'TAXI_SQUAD'}]);assert.equal(says(plan(taxi(3),['x0','x1'].map(id=>({k:'up',id}))).stop,/active roster this season/),0);assert.equal(says(plan(taxi(3),['x0','x1','x2'].map(id=>({k:'up',id}))).stop,/31 on the active roster/),1);
 assert.equal(says(plan(taxi(11),[]).stop,/11 on the taxi squad/),1);const signed=n=>Array.from({length:n},(_,i)=>['s'+i,deal([1000,1000]),{pos:'QB'}]);assert.equal(says(plan(signed(30),[]).stop,/players for 2027/),0);assert.equal(says(plan(signed(31),[]).stop,/31 players for 2027/),1);assert.deepEqual([says(plan(signed(5),[]).warn,/quarterbacks/),says(plan(signed(6),[]).warn,/6 quarterbacks/)],[0,1]);
});
test('cap: over next season, over this season, and too little left to fill the roster',()=>{
 const big=[['a',deal([1000,301000])]];assert.equal(says(plan(big,[]).stop,/2027 is \$1,000 over the cap/),1);assert.equal(says(plan([['a',deal([1000,290000])]],[]).stop,/Reaching 27 players takes at least \$26,000, and this leaves \$9,000/),1);
 const up=plan([['r',deal([3000,3000],ROOKIE),{st:'TAXI_SQUAD'}]],[{k:'up',id:'r'}],{D:{room:{[MINE]:1000}}});assert.equal(says(up.stop,/2026 is \$2,000 over the cap after Player r/),1);
 assert.equal(says(plan([['a',deal([1000,290000])]],[],{D:{picks:[pick(1)]}}).warn,/could be \$6,000 over the cap/),1);
});
test('the cap: a season already over before the plan is said that way, and no player is blamed for it',()=>{
 const team=[['1',deal([5000,5000],{cut:0,end:3000})],['r',deal([3000,3000],ROOKIE),{st:'TAXI_SQUAD'}]],over={D:{room:{[MINE]:-1000}}},said=(moves,o=over)=>plan(team,moves,o).stop.filter(s=>/2026 (is|was)/.test(s));
 assert.deepEqual(said([{k:'cut',id:'1',at:'end'}]),['2026 was already $1,000 over the cap before this scenario.']);
 assert.deepEqual(said([{k:'up',id:'r'}]),['2026 was already $1,000 over the cap before this scenario. With it, 2026 is $4,000 over.']);
 assert.deepEqual(said([{k:'cut',id:'1',at:'now'}]),[],'a cut now brings it back under');
 assert.deepEqual(said([{k:'cut',id:'1',at:'now'},{k:'up',id:'r'}],{D:{room:{[MINE]:-4000}}}),['2026 is $2,000 over the cap after Player r.'],'under first, then over because of the move');
});
test('the cap: where the rules don’t say whether a taxi salary counts at once, 2026 is only ever “could be” over',()=>{
 const taxi=[['r',deal([4000],{...ROOKIE,e1:14000,e2:24000}),{st:'TAXI_SQUAD'}]],go=(room,years=1)=>plan(taxi,[{k:'ext',id:'r',years}],{D:{room:{[MINE]:room}}});
 const close=go(1000);assert.deepEqual(close.room[0],[-3000,1000]);assert.ok(!close.stop.some(s=>/2026/.test(s)));assert.equal(says(close.warn,/2026 could be \$3,000 over the cap after Player r, if/),1);assert.equal(says(close.asks,/The rules don’t say whether extending a taxi player/),1);
 const fine=go(4000);assert.ok(![...fine.stop,...fine.warn].some(s=>/2026/.test(s)),'4,000 covers it either way');
 const sure=go(-500);assert.equal(says(sure.stop,/2026 was already \$500 over the cap before this scenario/),1);assert.ok(![...sure.stop,...sure.warn].some(s=>/\$4,500/.test(s)),'the unclear part is not added as a fact');
});
test('auction buys: counted for each season they last, never when the amount can’t be bid',()=>{
 const r=plan([],[],{plan:{buys:[{amt:10000,years:3,pos:'RB'},{amt:5000,pos:'QB'},{amt:1500,pos:'WR'}]}});assert.deepEqual(r.buy,[0,15000,10000,10000]);assert.deepEqual(r.after[1],[CAP-15000-1000,CAP-15000],'the round 6 pick may go to taxi');assert.deepEqual([r.n,r.lim[1].three,r.lineup.n],[2,1,{RB:1,QB:1}]);assert.equal(says(r.warn,/isn’t counted/),1);
});

// ---- what nobody knows ----
test('unknown amounts leave “at most”, are named, and stay unknown through later moves',()=>{
 let r=plan([['a',deal([20000,20000],{cut:null})],['b',deal([6000,6000])]],[cut('a'),cut('b')]);assert.deepEqual(r.room[1],[null,CAP]);assert.equal(words(r.room[1]),'At most $300,000');assert.equal(says(r.warn,/penalty for cutting Player a isn’t known/),1);
 r=plan([['a',deal([5000],{tg:{p:null,s:'offense'}})]],[{k:'tag',id:'a'}]);assert.deepEqual(r.room[1],[null,CAP]);assert.equal(says(r.warn,/tag price isn’t known/),1);r=plan([['a',deal([5000],{tg:{p:9000,al:1,s:'offense'}})]],[{k:'tag',id:'a'}]);assert.deepEqual(r.room[1],[null,CAP-9000]);
 assert.deepEqual(plan([],[],{D:{booked:{}}}).room[1],[null,CAP]);assert.deepEqual(plan([],[],{D:{booked:{[MINE]:[5000,null]}}}).room[1],[null,CAP-5000]);assert.deepEqual(plan([],[],{D:{room:{}}}).room[0],[null,null]);
 r=plan([],[],{D:{picks:null}});assert.equal(hi(r.rook),null);assert.equal(lo(r.after[1]),null);refused(plan(DEAL,[swap({out:['a'],pi:['2027-1-0002']})],{D:{picks:null}}),/Who holds each pick/,'unknown');
 r=plan([PICKUP],[mym('new',2)],{D:{used:{}}});assert.deepEqual(r.mym,[1,null]);assert.equal(says(r.warn,/already used isn’t known/),1);assert.equal(says(plan([],[],{D:{used:{}}}).warn,/isn’t known/),0,'only when the plan uses one');
});
test('a player with no contract on record is never free: later seasons have no known room, and the spot still counts',()=>{
 const D=world([]);D.players.push({id:'blank',n:'Player blank',pos:'WR',st:'ROSTER',fid:MINE,win:[]});const r=make(D).evaluate({moves:[cut('blank')]});
 refused(r,/No contract is recorded/,'unknown');assert.deepEqual([r.room[1],r.room[2]],[[null,CAP],[null,CAP]]);assert.equal(r.room[0],200000);assert.equal(r.lim[0].players,29);assert.equal(says(r.warn,/No contract is recorded for Player blank/),1);
});

// ---- saved scenarios ----
const SAVED=()=>[['11',deal([20000,20000],{cut:12000,end:9000,e1:30000})],['13',deal([12000,12000,12000]),{fid:OTHER}],['12',...PICKUP.slice(1)]];
test('nothing a plan is given is changed, and the same plan always gives the same answer',()=>{
 const D=world(SAVED()),before=structuredClone(D),p={moves:[mym('12'),cut('11')],pk:{},buys:[{amt:1000,years:1}],cap:{}},kept=structuredClone(p),E=make(D),one=E.evaluate(p),two=E.evaluate(p);
 assert.deepEqual(D,before);assert.deepEqual(p,kept);assert.deepEqual(one,two);assert.deepEqual(E.one(cut('11')).room,E.evaluate({moves:[cut('11')]}).items[0].room);
});
test('a saved scenario is plain data that never changes: not when the plan, the data or the clock does, and not when it is rechecked',()=>{
 const D=world(SAVED()),p={moves:[mym('12'),cut('11')],pk:{},buys:[],cap:{}},s=make(D).capture(p),kept=JSON.stringify(s);assert.deepEqual(JSON.parse(kept),s);assert.equal(s.res.room[1],CAP-5000-12000);
 p.moves.pop();p.moves[0].years=2;D.x['11'].y[1]=99000;D.booked[MINE]=5000;assert.equal(JSON.stringify(s),kept);
 make(D).recheck(s,{now:CLOSES+1});assert.equal(JSON.stringify(s),kept);
});
test('recheck: nothing found when nothing changed; otherwise each change once, in words',()=>{
 const s=make(world(SAVED())).capture({moves:[mym('12'),cut('11')]}),find=(D,now=NOW)=>make(D).recheck(s,{now}).found;assert.deepEqual(find(world(SAVED())),[]);
 assert.deepEqual(find(world(SAVED()),CLOSES),[{t:'window',x:'Player 12: The mid-year window closed Sun, Dec 20, 9:00 AM ET.'}]);
 let D=world(SAVED());D.x['11'].cut=null;D.x['11'].end=1000;D.x['11'].e1=1000;assert.deepEqual(find(D),[{t:'price',x:'Player 11: The cost of a cut now was $12,000. Now not known.'}],'only prices the plan uses');
 D=world(SAVED());D.players.find(p=>p.id==='11').fid=OTHER;assert.deepEqual(find(D).map(f=>f.t),['roster','roster']);assert.match(find(D)[1].x,/Player 11 is no longer on your roster. Now with Away Team/);
 D=world(SAVED());D.x['11'].y[1]=25000;D.booked[MINE]=3000;D.picks=[pick(2)];D.players.find(p=>p.id==='12').st='INJURED_RESERVE';const all=find(D).map(f=>f.x).join('|');
 for(const w of [/contract changed. Then: \$20,000 in 2026, \$20,000 in 2027. Now: \$20,000 in 2026, \$25,000 in 2027/,/already charged to 2027 were \$0. Now \$3,000/,/1 more 2027 pick\b/,/moved from the active roster to injured reserve/])assert.match(all,w);
 const old=structuredClone(s);old.lim.three=5;assert.deepEqual(make(world(SAVED())).recheck(old).found,[{t:'rule',x:'The three-year contract limit was 5. Now 6.'}]);assert.equal(make(world(SAVED())).recheck(s).res.room[1],s.res.room[1]);
});

// ---- what the planner works from ----
/** A small made-up league: one team, contracts as MFL's text reads once parsed, and the moves behind the windows. */
function league(){
 const contracts=[],rows=[],one=(id,position,contractStatus,schedule,o={})=>{
  const term=o.term??schedule.length;rows.push({franchiseId:MINE,playerId:id,name:'Player '+id,position,nflTeam:null,rosterStatus:o.st??'ROSTER'});
  if(o.blank)return;
  contracts.push({playerId:id,franchiseId:MINE,rosterStatus:o.st??'ROSTER',contractStatus,currentSalary:schedule[0],remainingYears:schedule.length,term,tcv:o.tcv??schedule[0]*term,aavSegments:[schedule[0]],salarySchedule:schedule,endSeason:2025+schedule.length});};
 one('1','WR','Vet-FAA',[20000,20000]);one('2','RB','Vet-WW',[5000]);one('3','LB','Vet-WW',[1000]);one('4','QB','Rookie-Draft',[10000,10000],{term:3});one('5','DE','Tag',[9000]);
 return {season:2026,snapshotDate:'2026-12-15',sourceCommitUtc:'2026-12-15T17:00:00Z',throughWeek:14,rosters:{week:15,rows},contracts:{rows:contracts,summaries:[{franchiseId:MINE,reportedSalary:47000,capSetting:300000}]},
  draft:{inventory:[{year:2027,round:1,originalFranchiseId:OTHER,holderFranchiseId:MINE}],history:[{year:2025,round:1,slot:7,franchiseId:MINE,playerId:'4'}]},
  calendar:{rows:[{season:2026,key:'freeAgentAuction',start:'2026-07-20'},{season:2026,key:'contractDeadline',start:'2026-09-06'},{season:2027,key:'tagDeadline',start:'2027-05-27'},{season:2027,key:'freeAgentAuction',start:null}]},
  transactions:{rows:[{at:at('2026-12-09T09:00:00-05:00')/1000,kind:'blindBid',franchiseId:MINE,partnerId:null,added:['p2'],removed:[],amount:5000},{at:at('2026-11-20T12:00:00-05:00')/1000,kind:'trade',franchiseId:MINE,partnerId:OTHER,added:['p3'],removed:[],amount:null}]}};
}
const told={charges:{season:2027,teams:[{id:MINE,total:3000,complete:true,waiting:0}]},answers:{midYear:{limit:{used:2}}}};
test('inputs: contracts, prices, windows, picks and dates as the planner reads them',()=>{
 const D=plannerInputs(league(),{franchiseId:MINE,now:NOW,...told}),win=id=>D.players.find(p=>p.id===id).win;
 assert.deepEqual([D.x[1].y,D.x[1].ld,D.x[1].rk,D.x[1].term,D.x[1].cs],[[20000,20000],0,0,2,'Vet-FAA']);assert.equal(D.x[1].end,10000,'75% of $40,000 less one season');assert.ok(D.x[1].cut>D.x[1].end,'fewer weeks earned today');assert.ok(D.x[1].e1>0&&D.x[1].e2>0);
 assert.deepEqual([D.x[2].mym,D.x[4].rk,D.x[4].op,D.x[5].tg],[1,1,15000,undefined]);
 assert.deepEqual(win('2'),[['mym',at('2026-12-23T09:00:00-05:00'),null],['extend',at('2027-01-06T09:00:00-05:00'),'Wed, Dec 23, 9:00 AM']]);assert.deepEqual(win('3'),[['extend',at('2026-12-18T12:00:00-05:00'),null]]);assert.deepEqual([win('1'),win('5')],[[],[]]);
 assert.deepEqual(D.picks,[{y:2027,r:1,o:OTHER,h:MINE}]);assert.deepEqual([D.booked[MINE],D.used.mym[MINE],D.used.rsNext[MINE],D.room[MINE]],[3000,2,0,253000]);assert.deepEqual(D.cal,{tagDeadline:'2027-05-27',freeAgentAuction:null});
 const r=make(D).evaluate({moves:[mym('2'),{k:'opt',id:'4'}]});assert.equal(r.blocked.length,0);assert.equal(r.mym,3);assert.equal(r.room[1],CAP-20000-10000-5000-3000);
});
test('inputs: what the data can’t say stays unknown and is listed in a plain sentence',()=>{
 const D=plannerInputs(league(),{franchiseId:MINE,now:NOW,charges:null,answers:null}),said=D.missing.join(' ');assert.equal(D.booked[MINE],null);assert.equal(D.used.mym[MINE],undefined);assert.match(said,/Penalties already charged to 2027 aren’t known/);assert.match(said,/MYMs this team has used this season isn’t known/);assert.match(said,/dates not set yet: the Free Agent Auction and the contract deadline/);
 assert.equal(hi(make(D).evaluate({moves:[]}).room[1]),CAP-30000);assert.equal(lo(make(D).evaluate({moves:[]}).room[1]),null);
 const partly=plannerInputs(league(),{franchiseId:MINE,now:NOW,charges:{...told.charges,teams:[{id:MINE,total:3000,complete:false,waiting:1}]}});assert.deepEqual(partly.booked[MINE],[3000,null]);assert.match(partly.missing.join(' '),/Not every penalty headed to 2027 has been priced/);assert.equal(plannerInputs(league(),{franchiseId:MINE,now:NOW,charges:{...told.charges,season:2026}}).booked[MINE],null,'another season’s charges');assert.equal(plannerInputs(league(),{franchiseId:MINE,now:NOW,charges:{...told.charges,teams:[{id:MINE,total:null,complete:true}]}}).booked[MINE],null,'a total nobody could work out is not nothing');
 const s=league();delete s.transactions;delete s.draft;delete s.calendar;s.contracts.rows.shift();const bare=plannerInputs(s,{franchiseId:MINE,now:NOW,...told}),words=bare.missing.join(' ');assert.equal(bare.picks,null);assert.equal(bare.x[1],undefined);
 for(const w of [/Who holds each 2027 pick isn’t known/,/moves aren’t available/,/Which season a cut is charged to isn’t known/,/No contract is recorded for Player 1\./])assert.match(words,w);for(const id of [2,3,4,5])assert.equal(bare.x[id].cut,null);
 assert.equal(plannerInputs(league(),{franchiseId:MINE,now:OPENS+1,...told}).used.rsNext[MINE],undefined,'after the off-season opens nobody here can count restructures');
 const next=plannerInputs({...league(),season:2027},{franchiseId:MINE,now:NOW});assert.deepEqual([next.season,next.plan,make(next).base,next.x['1'].y.length],[2027,2028,2027,league().contracts.rows.find(r=>r.playerId==='1').remainingYears],'the season being planned comes from the data, never from here');
});
test('inputs: the league data is only read',()=>{const s=league(),before=structuredClone(s);plannerInputs(s,{franchiseId:MINE,now:NOW,...told});assert.deepEqual(s,before);});

test('limits: this season, a player on injured reserve is not on the active roster; next season he is counted again',()=>{
 const w=world([['hurt',deal([4000,4000]),{st:'INJURED_RESERVE'}],['kid',deal([1000,1000]),{st:'TAXI_SQUAD'}],['stays',deal([1000,1000]),{st:'TAXI_SQUAD',pos:'LB'}]],{filler:29}),none=make(w).evaluate({moves:[]},{now:NOW});
 assert.equal(none.lim[0].players,29,'29 active, one on injured reserve, two on taxi');assert.equal(none.lim[1].players,1);
 const up=make(w).evaluate({moves:[{k:'up',id:'kid'}]},{now:NOW});assert.equal(up.items[0].ok,true,'a thirtieth active player fits');assert.equal(up.lim[0].players,30);assert.deepEqual(up.stop,[]);
 const cut=make(world([['hurt',deal([4000,4000]),{st:'INJURED_RESERVE'}]],{filler:27})).evaluate({moves:[{k:'cut',id:'f1'}]},{now:NOW}),said=[...cut.stop,...cut.warn,...cut.items.map(i=>i.why??'')].join(' ');
 assert.match(said,/27/,'26 active is short of 27, whoever is on injured reserve');
});
