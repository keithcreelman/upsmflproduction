import test from 'node:test';
import assert from 'node:assert/strict';
import {DRAFT_STATES,sampleProspects,makeMock,currentPick,draftStatus,selectMock,projectedPickCosts,contractForPick,ROUND_SIX} from '../src/data/sim_rookie.js';
import {sampleOfficeRecords} from '../src/data/sim_front_office.js';
test('draft: complete sample order and approved salaries, Front Office pick records reused',()=>{
 const m=makeMock('0008');
 assert.equal(m.order.length,72);assert.equal(new Set(m.order.map(p=>p.slot)).size,72);
 assert.equal(contractForPick('1.04').salary,12000);assert.equal(contractForPick('1.04').option.salary,17000);
 const c=projectedPickCosts('0008');
 assert.equal(c.rows.length,sampleOfficeRecords('0008').picks.filter(p=>p.year===2027).length);
 assert.equal(c.rows.find(p=>p.status==='Forfeited').range,null);assert.equal(c.min,21000);assert.equal(c.max,31000);
});
test('draft: mock rejects duplicates and stale confirmations and room cannot submit',()=>{
 const m=makeMock('0008'),p=sampleProspects()[0],slot=currentPick(m).slot;
 assert.ok(selectMock(m,p.id,slot));assert.equal(selectMock(m,p.id,slot),null);
 assert.equal(selectMock(m,p.id,currentPick(m).slot),null);
 assert.equal(draftStatus(p,m),'Selected');
 const room=makeMock('0008',{room:true});
 assert.equal(selectMock(room,20,currentPick(room).slot),null);
});
test('draft: Round 6 includes defense, kickers, punters; all six states represented',()=>{
 const m=makeMock('0008',{round:6}),players=sampleProspects();
 assert.deepEqual(new Set(players.map(p=>draftStatus(p,m))),new Set(DRAFT_STATES));
 for(const p of players.filter(p=>draftStatus(p,m)==='Available'))assert.ok(ROUND_SIX.includes(p.pos));
 for(const pos of ROUND_SIX)assert.ok(players.some(p=>p.pos===pos&&draftStatus(p,m)==='Available'));
 const bad=players.find(p=>draftStatus(p,m)==='Restricted');assert.equal(selectMock(m,bad.id,currentPick(m).slot),null);
});
// ---------- with league data ----------
import {teamPicks,ownership,seasonLines,latestResults,draftPosition,ROUND_SIX_POSITIONS} from '../src/components/draft/draft_model.js';
const inventory=[1,2,3,4,5].flatMap(round=>['0001','0002'].map(id=>({year:2027,round,originalFranchiseId:id,holderFranchiseId:round===2&&id==='0002'?'0001':id})));
test('draft with league data: held picks carry the rule’s salary range, Round 6 is always the team’s own, and no slot is invented',()=>{
 const one=teamPicks({inventory},'0001'),two=teamPicks({inventory},'0002');
 assert.deepEqual(one.rows.map(p=>[p.round,p.own,p.tradeable]),[[1,true,true],[2,true,true],[2,false,true],[3,true,true],[4,true,true],[5,true,true],[6,true,false]]);
 assert.deepEqual([one.rows[0].range.min,one.rows[0].range.max],[5000,15000]);
 assert.deepEqual(two.traded.map(p=>[p.round,p.holderFranchiseId]),[[2,'0001']]);
 assert.ok([...one.rows,...two.rows].every(p=>!('slot' in p)));
 assert.deepEqual([...ROUND_SIX_POSITIONS],['DL','LB','DB','PK','PN']);
});
test('draft with league data: ownership counts picks held elsewhere and leaves an unlisted holder unknown',()=>{
 const board=ownership({inventory},['0001','0002','0003']);
 assert.equal(board.total,10);assert.equal(board.away,1);
 assert.equal(board.rows[1].cells[1].holder,'0001');assert.equal(board.rows[2].cells[0].holder,null);
});
test('draft history: missing picks, unmatched teams and unknown positions are counted, never filled in',()=>{
 const full=Array.from({length:12},(_,i)=>({year:2018,round:1,slot:i+1,franchiseId:'0001',playerId:String(i),name:'A, B',position:'RB'}));
 full.splice(3,1);full[0]={...full[0],franchiseId:null,position:''};full[1]={...full[1],position:'DT+DE'};
 const [line]=seasonLines(full);
 assert.deepEqual([line.picks,line.missing,line.offense,line.defense,line.unknown,line.unmatched],[11,['1.04'],9,1,1,1]);
 assert.equal(draftPosition('CB+S'),'DB');assert.equal(draftPosition('QB+RB'),null);assert.equal(draftPosition(null),null);
});
test('draft results: rookie deal comes from the slot, and a traded pick names the team it came from',()=>{
 const draft={history:[{year:2026,round:1,slot:4,franchiseId:'0003',playerId:'9',name:'Price, J',position:'RB'},{year:2025,round:1,slot:1,franchiseId:'0001',playerId:'8',name:'X, Y',position:'QB'}]};
 const {year,rows}=latestResults(draft,{byId:new Map()},[{ref:'d2026-1-04',year:2026,start:'0008',moves:[{at:1,to:'0005'},{at:2,to:'0003'}]}]);
 assert.equal(year,2026);assert.equal(rows.length,1);
 assert.deepEqual([rows[0].label,rows[0].from,rows[0].deal.salary,rows[0].deal.option.salary,rows[0].player],['1.04','0005',12000,17000,null]);
});
test('draft with no recorded history: no season lines and no results, so the page can say so',()=>{
 assert.deepEqual(seasonLines([]),[]);assert.deepEqual(latestResults({history:[]},{byId:new Map()},[]).rows,[]);
});
