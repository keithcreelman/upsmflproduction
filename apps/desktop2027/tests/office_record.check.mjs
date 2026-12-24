// What is on record: contract moves, rulings, owed picks and byes, and where every team's money is. Small made-up leagues, with the answer worked out by hand in each test.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {logRows,packRow,unpackRow,nowDiffers} from '../src/data/contract_log.js';
import {CONTRACT_LOG} from '../src/data/contract_log_2026.js';
import {ownPicks} from '../src/components/front_office/rulings.js';
import {byeWeeks} from '../src/components/front_office/byes.js';
import {spendingByPosition,contractLengths} from '../src/components/front_office/team_spread.js';

const entry=(more={})=>({submitted_at_utc:'2026-08-01 12:00:00',franchise_id:'0003',player_id:'501',kind:'extension',voided_at_utc:null,prior:{contract_status:'Vet-FAA',contract_year:1,salary:5000,contract_info:'CL 1| Y1-5K'},new:{contract_status:'Vet-Ext1',contract_year:2,salary:5000,contract_info:'CL 2| Y1-5K, Y2-15K'},...more});
const read=(...list)=>logRows({season:2026,submissions:list});
test('a contract move keeps the terms before and after, newest first',()=>{
 const [b,a]=read(entry(),entry({submitted_at_utc:'2026-09-01 12:00:00',player_id:'502',kind:'mym'}));
 assert.deepEqual([b.player,a.player],['502','501']);assert.deepEqual(a.was,{type:'Vet-FAA',years:[5000]});assert.deepEqual(a.now,{type:'Vet-Ext1',years:[5000,15000]});assert.equal(a.at,Date.UTC(2026,7,1,12)/1000);
 assert.deepEqual(unpackRow(JSON.parse(JSON.stringify(packRow(a)))),a,'the kept copy says the same');
});
test('only the years still left count as the terms before, and terms nobody recorded are null',()=>{
 const later=entry({prior:{contract_status:'Vet-FAA',contract_year:1,salary:9000,contract_info:'CL 3| Y1-7K, Y2-8K, Y3-9K'}});assert.deepEqual(read(later)[0].was.years,[9000]);
 assert.equal(read(entry({prior:null}))[0].was,null);assert.equal(read(entry({prior:{contract_status:'Vet-FAA',contract_year:2,salary:9000,contract_info:''}}))[0].was,null,'two years left and one salary: the other year isn’t known');
});
test('practice entries are left out, one taken back is marked, and an unknown kind stops the page',()=>{
 assert.equal(read(entry({franchise_id:'0008',submitted_at_utc:'2026-05-20 12:00:00'})).length,0);assert.equal(read(entry({franchise_id:'0008'})).length,1);
 assert.equal(read(entry({voided_at_utc:'2026-08-02 12:00:00'}))[0].void,true);assert.throws(()=>read(entry({kind:'surprise'})),/refused/);assert.throws(()=>logRows({season:2026}),/refused/);
});
test('MFL showing other salaries for the same contract is said; a new contract or a new team isn’t compared',()=>{
 const rows=read(entry()),now=(more)=>({franchiseId:'0003',contractStatus:'Vet-Ext1',remainingYears:2,salarySchedule:[5000,15000],...more});
 assert.equal(nowDiffers(rows[0],rows,now()),'');assert.equal(nowDiffers(rows[0],rows,now({salarySchedule:[7000,13000]})),'different');
 assert.equal(nowDiffers(rows[0],rows,now({salarySchedule:[7000,13000],franchiseId:'0004'})),'');assert.equal(nowDiffers(rows[0],rows,now({salarySchedule:[1000],remainingYears:1,contractStatus:'Vet-WW'})),'');
});
// The league's log began in mid-May 2026 and never caught up with what the commissioner had already ruled (2026-11-22 and 2026-12-08).
const mahomes=(info='CL 3| TCV 144K| AAV 48K| Y1-58K, Y2-58K, Y3-28K| GTD: 108K| Restructured 2026',salary=58000)=>entry({submitted_at_utc:'2026-07-27T15:11:42.907Z',player_id:'13116',kind:'restructure',prior:{contract_status:'Vet-FAA',contract_year:3,salary:48000,contract_info:'CL 3|Y1-48K, Y2-48K, Y3-48K'},new:{contract_status:'Vet-FAA-FL',contract_year:3,salary,contract_info:info}});
test('deals made before the log began are added, and the one the league corrected shows its final years',()=>{
 const rows=read(mahomes()),of=(id,kind='extension')=>rows.find(r=>r.player===id&&r.kind===kind);
 assert.deepEqual([of('16150').team,of('16150').now.years,of('16150').was],['0005',[22000],null]);assert.equal(of('16150').more.noTime,true);
 assert.deepEqual([of('14071').team,of('14071').now.years,of('14071').was.years],['0005',[12000,30000],[12000]]);
 assert.deepEqual([of('16188').team,of('16188').now.years,of('16188').at],['0004',[18000],1778117113],'extended by the team that traded him');
 const m=of('13116','restructure');assert.deepEqual([m.now.type,m.now.years,m.more.first],['Vet-FAA-BL',[28000,58000,58000],[58000,58000,28000]]);
 assert.equal(nowDiffers(m,rows,{franchiseId:'0003',contractStatus:'Vet-FAA-BL',remainingYears:3,salarySchedule:[28000,58000,58000]}),'','MFL and the record agree');
 for(const r of rows)assert.deepEqual(unpackRow(JSON.parse(JSON.stringify(packRow(r)))),r);
});
test('a correction gives way to the log once the log has caught up, and never reaches another log',()=>{
 const fixed=read(mahomes('CL 3| Y1-28K, Y2-58K, Y3-58K',28000)).find(r=>r.player==='13116');assert.deepEqual([fixed.now.years,fixed.more],[[28000,58000,58000],undefined]);
 assert.equal(read(mahomes(),entry({player_id:'16150',franchise_id:'0005'})).filter(r=>r.player==='16150').length,1);
 assert.equal(read(entry()).length,1);assert.equal(logRows({season:2027,submissions:[mahomes()]}).length,1);
});
test('the kept record: the corrections are in it, and a tag that never happened isn’t',()=>{
 const rows=CONTRACT_LOG.rows.map(unpackRow);assert.equal(rows.length,137);for(const id of ['16150','14071','16188'])assert.equal(rows.filter(r=>r.player===id&&r.kind==='extension').length,1,id);
 // both entries of that tag were tests (DR-MAHOMES-02, 2026-11-22); MFL never showed it
 assert.equal(rows.some(r=>r.player==='13116'&&r.kind==='tag'),false);
});
test('the kept record holds ids, dates and terms only',()=>{
 const text=readFileSync(new URL('../src/data/contract_log_2026.js',import.meta.url),'utf8');assert.doesNotMatch(text,/@|note|owner|email/i);
 const rows=CONTRACT_LOG.rows.map(unpackRow);assert.equal(rows.every(r=>/^\d{4}$/.test(r.team)&&r.now.years.every(v=>Number.isInteger(v)&&v>=0)),true);assert.equal(rows.some(r=>r.team==='0008'&&r.at<Date.UTC(2026,5,6)/1000),false);
});
test('own picks: kept, traded, or not in the list, never guessed',()=>{
 const p=(round,holder,original='0001',year=2027)=>({year,round,originalFranchiseId:original,holderFranchiseId:holder}),list=[p(1,'0001'),p(2,'0004'),p(3,'0001'),p(5,'0001'),p(4,'0001','0002'),p(4,'0001','0001',2026)];
 assert.deepEqual(ownPicks(list,'0001',2027),{kept:[1,3,5],away:[{round:2,holder:'0004'}],missing:[4]});assert.equal(ownPicks(null,'0001',2027),null);
});
test('the forgiven $10,000 charge is on no page',()=>{for(const f of ['rulings','adjustments_tab','contract_log_view'])assert.doesNotMatch(readFileSync(new URL(`../src/components/front_office/${f}.js`,import.meta.url),'utf8'),/forgiven|waived|10,?000/i);});

// eighteen starters who fill the lineup exactly: 1 QB and a second for the superflex, 2 RB, 2 WR, 1 TE and two flex, 2 each of DL, LB, DB and one more, a kicker and a punter
const FULL=['QB','QB','RB','RB','RB','WR','WR','WR','TE','DL','DL','DL','LB','LB','DB','DB','PK','PN'];
function desk(week,change=()=>{}){
 const rows=FULL.map((pos,i)=>({id:String(i),name:'P'+i,pos,status:'active',player:{bye:9,team:'AAA',noTeam:false}}));change(rows);
 const snapshot={rosters:{week},throughWeek:week-1,injuries:{rows:[]},franchises:[],matchups:[{week:14}]};
 return {team:{rows,season:2026},index:{byId:new Map()},snapshot};
}
test('byes: a week the roster can’t fill is short, a covered one is covered, and a week gone by gets no verdict',()=>{
 const run=(week,change)=>{const d=desk(week,change);return byeWeeks({...d,snapshot:{...d.snapshot,postseason:undefined}});};
 const a=run(8,r=>{r[16].player.bye=10;for(const x of r)if(x!==r[16])x.player.bye=5;}),at=w=>a.weeks.find(x=>x.week===w);
 assert.equal(at(5).cover,null,'over');assert.equal(at(5).out.length,17);assert.equal(at(10).cover.state,'short');assert.deepEqual(at(10).cover.certainlyShort.map(s=>s.slot),['PK']);assert.equal(at(11).cover.state,'covered');assert.deepEqual(at(11).out,[]);
 const b=run(8,r=>{r[0].player.bye=null;});assert.deepEqual(b.unknown.map(r=>r.id),['0']);
});
test('spending counts what the cap counts, and ties share a place',()=>{
 const t=(id,rows)=>({franchiseId:id,rows}),r=(pos,counts,status='active',left=1,salary=counts)=>({pos,counts,status,contract:counts===null?null:{remainingYears:left,currentSalary:salary}});
 const [a,b,c]=spendingByPosition([t('1',[r('QB',10000),r('QB',4000,'ir',2,8000),r('RB',0,'taxi',3,5000)]),t('2',[r('QB',14000),r('RB',null)]),t('3',[r('QB',1000),r('RB',2000)])]);
 assert.deepEqual([a.spent.QB,a.spent.RB,a.total],[14000,0,14000]);assert.deepEqual([a.rank.QB,b.rank.QB,c.rank.QB],[1,1,3]);assert.equal(b.unknown,1);
 assert.deepEqual(contractLengths([t('1',[r('QB',10000),r('QB',4000,'ir',2,8000),r('RB',0,'taxi',3,5000),r('WR',null)])])[0],{id:'1',by:[{count:1,salary:10000},{count:1,salary:8000},{count:1,salary:5000}],none:1});
});
