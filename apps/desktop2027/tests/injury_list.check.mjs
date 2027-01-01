// Players › Injuries: the kinds of return date, the six groups, what changed, and what is never claimed. Every player here is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as m from '../src/data/injury_list.js';
const today='2026-12-24',season=2026,back=expectedReturn=>m.returnOf({expectedReturn},{season,today});
const player=(id,o={})=>({id,name:'Player '+id,pos:'WR',franchiseId:null,rosterStatus:null,points:null,...o});
const make=(rows,o={})=>({season,injuries:{snapshotDate:today,rows:rows.map(([playerId,status,detail=null,expectedReturn=null])=>({playerId,status,detail,expectedReturn}))},rosters:{rows:[{playerId:'1'},{playerId:'2'},{playerId:'3'}]},market:{rows:[{playerId:'4'},{playerId:'5'}]},...o});
const index=(...p)=>({byId:new Map(p.map(x=>[x.id,x]))}),five=index(player('1',{franchiseId:'0008',rosterStatus:'ROSTER',points:9}),player('2',{franchiseId:'0001',rosterStatus:'INJURED_RESERVE',points:20}),player('3',{franchiseId:'0001',rosterStatus:'TAXI_SQUAD'}),player('4',{points:30}),player('5'));

test('a return date is only ever MFL’s: the season’s own end is an estimate, any other is unconfirmed, and none is not available',()=>{
 assert.deepEqual(back('Feb 15, 2027'),{kind:'seasonEnd',date:'Feb 15, 2027',passed:false});assert.deepEqual(back('Dec 27, 2026'),{kind:'unconfirmed',date:'Dec 27, 2026',passed:false});assert.deepEqual(back(null),{kind:'none',date:null,passed:false});
 assert.equal(m.returnOf({expectedReturn:'Feb 15, 2027'},{season:2027,today}).kind,'unconfirmed','another season’s end is not this one’s');assert.equal(m.returnOf({expectedReturn:'Feb 15, 2028'},{season:2027,today}).kind,'unconfirmed','a season with no end date on file');
 assert.deepEqual(m.RETURN_KINDS.map(k=>k[1]),['Confirmed return date','Estimate','Through season end','Unconfirmed MFL date','Not available']);
});
test('a passed date is marked as passed and changes nothing else; today’s has not passed, and a date that can’t be read is never compared',()=>{
 assert.equal(back('Dec 23, 2026').passed,true);assert.equal(back('Dec 24, 2026').passed,false);assert.equal(back('soon').passed,false);assert.equal(m.dayOf('Dec 5, 2026'),'2026-12-05');assert.equal(m.dayOf('anF 5, 2026'),null);
 const [row]=m.injuryList(make([['1','Out','Knee','Dec 1, 2026']]),five,null).rows;assert.equal(row.status,'Out','still listed');assert.equal(row.returns.passed,true);
});
test('six groups; retired players are counted apart and are in none of them',()=>{
 const list=m.injuryList(make([['1','Questionable'],['2','IR'],['3','Out'],['4','Doubtful'],['5','RETIRED']]),five,null),at=scope=>list.rows.filter(r=>m.inScope(r,scope,{franchiseId:'0008',watched:new Set(['4'])})).map(r=>r.id);
 assert.deepEqual(m.SCOPES.map(s=>s[1]),['All players','UPS rostered','My roster','Free agents','Watchlist','Recently changed']);
 assert.deepEqual([at('all'),at('rostered'),at('mine'),at('free'),at('watch'),at('changed')],[['1','2','3','4'],['1','2','3'],['1'],['4'],['4'],[]]);assert.equal(list.retired,1);assert.equal(m.listingText('RETIRED'),'Retired');
 assert.deepEqual(m.designationCounts(list.rows),[['Questionable',1],['Doubtful',1],['Out',1],['IR',1]]);assert.deepEqual(m.sortInjuries(list.rows,'points').map(r=>r.id),['4','2','1','3'],'no score goes last, never as 0');
});
test('lineup eligibility comes from the roster place alone, and an unknown place is unknown',()=>{
 const at=id=>m.lineupPlace(five.byId.get(id));assert.deepEqual([at('1').value,at('2'),at('3').why,at('4').value],[true,{value:false,why:'IR slot'},'taxi squad',null]);assert.equal(m.lineupPlace({franchiseId:'0001',rosterStatus:'?'}).value,null);
});
test('Recently changed needs an earlier read; without one nothing is called changed, and leaving the list is not being healthy',()=>{
 const before=make([['1','Questionable','Knee'],['2','IR'],['4','Out']]),now=make([['1','Out','Knee'],['2','IR'],['3','Doubtful'],['5','RETIRED']],{live:{injuries:1}});
 assert.equal(m.injuryList(before,five,before).compared,false);assert.equal(m.changesSince({...now,live:{}},before),null,'not read since');assert.equal(m.changesSince({...now,notUpdated:{injuries:'x'}},before),null);
 const list=m.injuryList(now,five,before),changed=list.rows.filter(r=>m.inScope(r,'changed',{watched:new Set()}));assert.deepEqual(changed.map(r=>[r.id,r.status,r.change.was]),[['1','Out','Questionable'],['3','Doubtful',null],['4',null,'Out']]);
 assert.deepEqual(list.rows.filter(r=>m.inScope(r,'all',{watched:new Set()})).map(r=>r.id),['1','2','3'],'the one who left is in no other group');
 assert.equal(m.changesSince(now,{...before,rosters:{rows:[]},market:{rows:[]}}).size,0,'someone the earlier read didn’t cover is not called new');
});
test('the NFL’s own report is shown only when there is one for him',()=>{
 assert.equal(m.gameStatus(null,'1'),null);assert.equal(m.gameStatus({players:{1:{}}},'1'),null);assert.deepEqual(m.gameStatus({players:{1:{report:{status:null,practice:'Full'}}}},'1'),{status:null,practice:'Full',injury:null});
});
