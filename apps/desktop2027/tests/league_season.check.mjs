// Which season is confirmed and which is being planned (src/data/league_season.js), and the check that lets the first turn happen.
import test from 'node:test';
import assert from 'node:assert/strict';
import {STAGES,activeSeasonOf,contractSeason,seasonState,contractView,lastConfirmed,movesOf,checkRollover} from '../src/data/league_season.js';
const day=(season,key,start)=>({season,key,start,end:null}),N=2030;   // no real season: nothing here may lean on this year's
const league=(o={})=>({season:N,throughWeek:14,contracts:{season:N,rows:[],summaries:[]},rosters:{rows:[],week:16},calendar:{rows:[day(N,'contractDeadline',N+'-09-07'),day(N+1,'contractDeadline',(N+1)+'-09-06')]},...o});
const state=(o,today)=>{const s=seasonState(league(o),today);return [s.confirmed,s.planning,s.stage];};
const rolled={contracts:{season:N+1,rows:[],summaries:[]},leagueYear:{active:N+1,exceptions:[]}};

test('the league year turns in two steps, in order',()=>{
 assert.deepEqual([...STAGES],['playing','opened','rolled','next']);
 assert.deepEqual(state({},(N)+'-12-29'),[N,N+1,'playing']);
 assert.deepEqual(state({leagueYear:{active:N+1,exceptions:[{player:'A'}]}},(N+1)+'-03-01'),[N,N+1,'opened']);
 assert.deepEqual(state(rolled,(N+1)+'-03-01'),[N+1,N+1,'rolled']);
 assert.deepEqual(state(rolled,(N+1)+'-09-06'),[N+1,N+1,'rolled'],'the deadline day itself still counts');
 assert.deepEqual(state(rolled,(N+1)+'-09-07'),[N+1,N+2,'next']);
});
test('a date alone never confirms a season, and with no deadline on record the second step waits',()=>{
 for(const today of [(N+1)+'-03-01',(N+1)+'-09-30',(N+3)+'-01-01'])assert.deepEqual(state({},today),[N,N+1,'playing'],today);
 const undated={...rolled,calendar:{rows:[day(N,'contractDeadline',N+'-09-07'),day(N+1,'contractDeadline',null)]}};
 for(const today of [(N+1)+'-09-30',(N+2)+'-02-01'])assert.deepEqual(state(undated,today),[N+1,N+1,'rolled'],today);
 assert.deepEqual(state({...rolled,calendar:undefined},(N+1)+'-12-01'),[N+1,N+1,'rolled']);
 assert.deepEqual(state({calendar:undefined},(N+1)+'-01-01'),[N,N+1,'playing'],'a finished week proves the season’s own deadline has passed');
 assert.deepEqual(state({calendar:undefined,throughWeek:0},N+'-08-01'),[N,N,'rolled'],'before any week is played, and with no date, the season itself is still planned');
});
test('the notice is only for the wait, and the differences travel with it',()=>{
 const s=seasonState(league({leagueYear:{active:N+1,exceptions:[{player:'A'}]}}),(N+1)+'-03-01');assert.match(s.notice,/^MFL has opened its 2031 season\. Contracts here stay on 2030 until /);assert.equal(s.exceptions.length,1);assert.ok(Object.isFrozen(s)&&Object.isFrozen(s.exceptions));
 for(const o of [{},rolled])assert.equal(seasonState(league(o),(N+1)+'-03-01').notice,null);
});
test('only the league server’s own plain answer names a season',()=>{
 assert.equal(activeSeasonOf({ok:true,season:'2031'}),2031);assert.equal(activeSeasonOf({ok:true,season:2031}),2031);
 for(const bad of [null,{},{ok:false,season:'2031'},{season:'2031'},{ok:true},{ok:true,season:'31'},{ok:true,season:'2031; DROP'},{ok:true,season:null}])assert.equal(activeSeasonOf(bad),null);
});
test('the contracts’ view keeps last season’s scores out, and leads back to them',()=>{
 const s=league({...rolled,transactions:{rows:[{at:1}]},leagueYear:{active:N+1,exceptions:[],before:{season:N},transactions:{rows:[{at:9}]}}}),v=contractView(s);
 assert.equal(contractView(league()).season,N);assert.equal(v,contractView(s));assert.equal(v.season,N+1);assert.equal(v.throughWeek,0);assert.equal(v.results,s);assert.equal(v.rosters.week,null);assert.deepEqual(v.playerScores.rows,[]);
 assert.equal(contractSeason(s),N+1);assert.equal(lastConfirmed(s).season,N);assert.equal(lastConfirmed(league()),null);assert.deepEqual(movesOf(s).map(m=>m.at),[9,1]);
 assert.deepEqual(seasonState(v,(N+1)+'-09-07'),seasonState(s,(N+1)+'-09-07'),'the same answer from either');
});

// ---------- the check, on two made-up teams ----------
const years=(...k)=>k.map(v=>v*1000),text=(k)=>`CL ${k.length}| TCV ${k.reduce((a,b)=>a+b,0)}K| AAV ${k[0]}K| ${k.map((v,i)=>`Y${i+1}-${v}K`).join(', ')}`;
/** paid: every year of the contract, in thousands. left: how many are still to come. */
const was=(id,f,paid,left)=>({row:{playerId:id,franchiseId:f,name:'Player '+id,rosterStatus:'ROSTER'},c:{playerId:id,franchiseId:f,term:paid.length,tcv:years(paid.reduce((a,b)=>a+b,0))[0],remainingYears:left,salarySchedule:years(...paid.slice(paid.length-left))}});
const MFL=(id,paid,left,more={})=>({id,name:'Player '+id,status:'ROSTER',salary:paid[paid.length-left]*1000,years:left,type:'Vet-FAA',terms:text(paid),...more});
const all=[was('1','0001',[10,12,14],3),was('2','0001',[5,5],1),was('3','0002',[20,25],2)];
const before={season:N,rosters:{rows:all.map(x=>x.row)},contracts:{rows:all.map(x=>x.c),summaries:[{capSetting:300000}]}},zero=()=>({total:0,items:[]});
const books=(a=[MFL('1',[10,12,14],2)],b=[MFL('3',[20,25],1)],o={})=>({season:N+1,salaryCap:300000,teams:[{id:'0001',adjustments:zero(),players:a},{id:'0002',adjustments:zero(),players:b}],...o});
const check=(b=books(),o={})=>checkRollover({before,books:b,moves:[],...o}),one=r=>{assert.equal(r.ok,false);assert.equal(r.exceptions.length,1,JSON.stringify(r.exceptions));return r.exceptions[0];};

test('a clean roll passes, whether MFL still lists an ended contract or not',()=>{
 assert.equal(check().ok,true);
 for(const over of [{salary:5000,years:0,type:'Vet-FAA',terms:text([5,5])},{salary:null,years:null,type:null,terms:null}]){const r=check(books([MFL('1',[10,12,14],2),{id:'2',name:'Player 2',status:'ROSTER',...over}]));assert.equal(r.ok,true,JSON.stringify(r.exceptions));assert.deepEqual([...r.ended],['2']);}
});
test('each kind of difference is named: the player, the team, what was expected and what MFL shows',()=>{
 assert.deepEqual(one(check(books([MFL('1',[10,12,14],3)]))),{franchiseId:'0001',playerId:'1',player:'Player 1',expected:'$12,000 in 2031, $14,000 in 2032',shows:'$10,000 in 2031, $12,000 in 2032, $14,000 in 2033'});
 assert.match(one(check(books([MFL('1',[10,13,13],2)]))).shows,/\$13,000 in 2031/);
 assert.match(one(check(books([MFL('1',[10,12,14],2,{terms:'unreadable'})]))).shows,/can’t be read/);
 assert.match(one(check(books([MFL('1',[10,12,14],2,{salary:null,years:null,type:null,terms:null})]))).shows,/blank contract/i);
 assert.match(one(check(books([MFL('1',[10,12,14],2),MFL('2',[5,5],1)]))).expected,/ended with 2030/);
 assert.equal(one(check(books([MFL('1',[10,12,14],2)],[MFL('3',[20,25],1),MFL('9',[1],1)]))).playerId,'9');
 assert.match(one(check(books([],[MFL('3',[20,25],1)]))).shows,/can’t be read/,'an empty roster is unread, not twelve cuts');
 assert.match(one(check(books(undefined,[MFL('3',[20,25],1),MFL('1',[10,12,14],2)]))).expected,/On one team/);
 assert.match(one(check(books([MFL('1',[10,12,14],2,{status:'TAXI_SQUAD'})],undefined),{moves:[{at:5,kind:'ir',franchiseId:'0001',added:['p1'],removed:[]}]})).shows,/taxi/);
});
test('anything that can’t be read keeps the season where it is, and none of it is taken as zero',()=>{
 const t=books();t.teams[1].adjustments=null;assert.match(one(check(t)).shows,/can’t be read/);
 assert.match(one(check(books(),{moves:null})).shows,/can’t be read/);assert.match(one(check(books(undefined,undefined,{salaryCap:null}))).shows,/No cap limit/);assert.match(one(check(books(undefined,undefined,{salaryCap:310000}))).shows,/310,000/);
 assert.match(one(check(books(undefined,undefined,{season:N}))).shows,/2030/);assert.equal(check(null).ok,false);assert.equal(check({season:N+1,salaryCap:300000,teams:[]}).ok,false);
 assert.match(one(check(books(),{uncharged:{'0001':{cut:3,sure:[]}}})).shows,/No 2031 cut penalty for any team/);
 const some=books();some.teams[0].adjustments={total:2000,items:[{amount:2000,playerId:'7',cut:true}]};const due=u=>check(some,{uncharged:{'0001':{cut:1,sure:['7']},'0002':u}});
 assert.equal(one(due({cut:2,sure:['8']})).franchiseId,'0002');const maybe=due({cut:2,sure:[]});assert.equal(maybe.ok,true);assert.deepEqual([...maybe.unsure],['0002']);assert.deepEqual([...due({cut:0,sure:[]}).unsure],[]);
 const fined=books();for(const t of fined.teams)t.adjustments={total:1000,items:[{amount:1000,playerId:null,cut:false}]};assert.match(one(check(fined,{uncharged:{'0001':{cut:3,sure:[]}}})).shows,/No 2031 cut penalty/,'a fine isn’t a cut penalty');
 const short=check(some,{uncharged:{'0001':{cut:2,sure:['7','8']}}});assert.equal(short.ok,true);assert.deepEqual([short.review.map(r=>r.playerId),[...short.unsure]],[['8'],['0001']]);
});
test('a new contract that fits last season’s is listed, not blocked; its own numbers have to say so',()=>{
 const seen=b=>{const r=check(b);assert.equal(r.ok,true,JSON.stringify(r.exceptions));assert.equal(r.review.length,1);return r.review[0].playerId;};
 assert.equal(seen(books([MFL('1',[10,12,14],2),MFL('2',[40],1,{type:'Tag'})])),'2');assert.equal(seen(books([MFL('1',[10,12,14],2),MFL('2',[5,5,15],1,{type:'Vet-Ext1'})])),'2');
 assert.equal(seen(books(undefined,[MFL('3',[20,25,35],2,{type:'Vet-Ext1'})])),'3');assert.equal(seen(books([MFL('1',[16,10],2,{type:'Vet-FAA'})])),'1','the same money over the same years, moved');
 // MFL's word for it is never enough: the wrong length, another year's pay changed, more money, or a line that never moved
 for(const p of [MFL('1',[10,12,14,20],2,{type:'Vet-Ext2'}),MFL('1',[10,13,14,20],3,{type:'Vet-Ext1'}),MFL('1',[17,10],2),MFL('1',[10,12,14],3,{type:'Vet-Ext1'})])assert.equal(check(books([p])).ok,false,p.terms);
 assert.equal(check(books([MFL('1',[10,12,14],2),MFL('2',[5,5],1,{type:'Vet-Ext1'})])).ok,false);
});
test('a tag at a price no tag can have, and a restructure of any veteran contract',()=>{
 const b={...before,contracts:{...before.contracts,rows:before.contracts.rows.map(c=>c.playerId==='2'?{...c,aavSegments:[20000]}:c)}},tag=p=>checkRollover({before:b,books:books([MFL('1',[10,12,14],2),MFL('2',[p],1,{type:'Tag'})]),moves:[]}).ok;assert.equal(tag(22),true);assert.equal(tag(1),false);
 b.contracts.rows=b.contracts.rows.map(c=>c.playerId==='2'?{...c,contractStatus:'Vet-WW'}:c);assert.equal(tag(11),true,'no such floor for a pickup made after the deadline');
 for(const type of ['Vet-MYM-FL','Vet-MYM-BL','Vet-ERA-FL','Vet-WW-FL'])assert.equal(check(books([MFL('1',[16,10],2,{type})])).ok,true,type);
});
test('a charge the league had already put on the new season has to be there',()=>{
 const charges={'0002':[{amount:4000,playerId:'7',label:'Player 7'}]};assert.deepEqual(one(check(books(),{charges})),{charge:true,franchiseId:'0002',playerId:'7',player:'Player 7',expected:'$4,000 charged to 2031 for Player 7',shows:'No charge for that amount'});
 const t=books();t.teams[1].adjustments={total:4000,items:[{amount:4000,playerId:null}]};assert.equal(check(t,{charges}).ok,true);
});
test('a logged move, or a contract on the league’s record, explains its own difference and nobody else’s',()=>{
 const cut={at:5,kind:'freeAgent',franchiseId:'0002',added:[],removed:['p3']},sign={at:6,kind:'freeAgent',franchiseId:'0002',added:['p8'],removed:[]},gone=books(undefined,[MFL('8',[1],1)]);
 assert.equal(check(gone,{moves:[cut,sign]}).ok,true);assert.equal(one(check(gone,{moves:[sign]})).playerId,'3');
 const deal={at:5,kind:'trade',franchiseId:'0001',partnerId:'0002',removed:['p1'],added:['p3']};
 assert.equal(check(books([MFL('3',[20,25],1)],[MFL('1',[10,12,14],2)]),{moves:[deal]}).ok,true);assert.equal(check(books([MFL('3',[20,25],1)],[MFL('1',[10,12,14],2)])).ok,false);
 const longer=books(undefined,[MFL('3',[25,35],2)]),log=[{player:'3',void:false,now:{years:[25000,35000]}}];assert.equal(check(longer,{log}).ok,true);assert.equal(check(longer,{log:[{...log[0],void:true}]}).ok,false,'a voided record explains nothing');assert.equal(check(longer,{log:[{...log[0],player:'1'}]}).ok,false);
});
