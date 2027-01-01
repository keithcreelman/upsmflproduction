// The money on a contract, against amounts worked out by hand from docs/league_context_v1.md. No expected number here was read from the app, and none is computed
// in this file: when one of these fails, the app is wrong, or the league changed the rule. Every sum is written beside its answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';
import {parseContract} from '../scripts/lib/contracts_snapshot.mjs';
import {recordedAav,thenPays} from '../src/data/contract_text.js';
import {priceExtension,loadExtension} from '../src/data/cap_extension.js';
import {officeTeam,extensionPrice} from '../src/data/cap_team.js';
import {cutCost} from '../src/data/cap_cut.js';
import {loadedKind,restructure} from '../src/data/restructure.js';
import {setLeagueAnswers} from '../src/data/league_answers.js';
import {capRoom} from '../src/data/cap_room.js';
import {plannerInputs} from '../src/data/planner_inputs.js';
import {make} from '../src/data/planner.js';
import {newDraft,effects} from '../src/data/trade_core.js';
import {rookieCap} from '../src/components/draft/picks_page.js';
import {rookieSalary} from '../src/format/index.js';
const APP=fileURLToPath(new URL('..',import.meta.url)),pinned=readPinnedProjection(APP);
const price=(position,salary,averages,years,more={})=>priceExtension({position,remainingYears:1,salary,averages,years,...more});
const same=(p,next,schedule,tcv,guaranteed,why)=>assert.deepEqual([p.next,p.schedule,p.tcv,p.guaranteed],[next,schedule,tcv,guaranteed],why);
/** One rostered player through the whole chain: MFL's text, the league data, the team's page. */
const player=id=>{const c=pinned.contracts.rows.find(r=>r.playerId===id);return officeTeam(pinned,c.franchiseId).rows.find(r=>r.id===id);};

test('evenly paid: canon’s own worked extensions (C4, and the 2027 example)',()=>{
 same(price('WR',17000,[17000],1),27000,[17000,27000],44000,33000,'17 + 10 = 27. 17 + 27 = 44. 75% of 44 = 33');
 same(price('RB',30000,[30000],2),50000,[30000,50000,50000],130000,97500,'30 + 20 = 50. 30 + 50 + 50 = 130. 75% = 97.5');
 same(price('QB',25000,[25000],2),45000,[25000,45000,45000],115000,86250,'25 + 20 = 45. 25 + 45 + 45 = 115');
 same(price('DE',1000,[1000],1),4000,[1000,4000],5000,3750,'defense: 1 + 3 = 4');
 same(price('LB',4000,[4000],2),9000,[4000,9000,9000],22000,16500,'defense: 4 + 5 = 9');
});
test('front-loaded: the last year is low, and the price still starts from the average annual value on record',()=>{
 // Paid $51,000 then $11,000 on a $31,000 AAV. 31 + 10 = 41; 11 + 41 = 52. 31 + 20 = 51; 11 + 51 + 51 = 113.
 const r=player('15754');
 assert.deepEqual([r.years,r.contract.aavSegments,r.contract.tcv],[[11000],[31000],62000]);
 same(extensionPrice(r,1,2026),41000,[11000,41000],52000,39000);same(extensionPrice(r,2,2026),51000,[11000,51000,51000],113000,84750);
});
test('back-loaded: the last year is high, and the price still starts from the average annual value on record',()=>{
 // Paid $25,000 then $71,000 on a $48,000 AAV. 48 + 10 = 58; 71 + 58 = 129. 48 + 20 = 68; 71 + 68 + 68 = 207.
 const r=player('14836');
 same(extensionPrice(r,1,2026),58000,[71000,58000],129000,96750);same(extensionPrice(r,2,2026),68000,[71000,68000,68000],207000,155250);
});
test('a two-year extension split 10/40 or 40/10 keeps its $50,000 (C4)',()=>{
 const two=price('TE',5000,[5000],2),back=loadExtension(two,10000),front=loadExtension(two,40000);
 assert.deepEqual([two.next,back.schedule,back.loaded,back.tcv],[25000,[5000,10000,40000],'BL',55000]);assert.deepEqual([front.schedule,front.loaded,front.tcv],[[5000,40000,10000],'FL',55000]);
});
test('extended early: Cousins is paid $5,000 in 2026 and $15,000 in 2027, and no page may say $10,000',()=>{
 const r=player('10700'),c=r.contract;
 assert.deepEqual(r.years,[5000,15000]);assert.deepEqual([c.tcv,c.recordedGuarantee],[20000,15000],'5 + 15 = 20. 75% of 20 = 15');
 assert.deepEqual(recordedAav(c,2026),[{amount:5000,when:'for 2026'},{amount:15000,when:'from 2027'}]);
 // Extended in 2027, his last year: 15 + 10 = 25; 15 + 25 = 40. 15 + 20 = 35; 15 + 35 + 35 = 85.
 same(extensionPrice(r,1,2026),25000,[15000,25000],40000,30000);same(extensionPrice(r,2,2026),35000,[15000,35000,35000],85000,63750);
 assert.equal(extensionPrice(r,1,2026).from,2028);assert.equal(r.counts,5000,'what counts this season is this season’s salary');
});
test('a salary is never written as running through a season that pays something else',()=>{
 const usd=v=>'$'+v/1000+'K',c=(remainingYears,...salarySchedule)=>({remainingYears,salarySchedule});
 assert.equal(thenPays(player('10700').contract,2026,usd),' in 2026, then $15K');assert.equal(thenPays(c(3,38000,62000,86000),2026,usd),' in 2026, then $62K, $86K');
 for(const x of [c(3,8000,8000,8000),c(1,24000,null,null),c(2,5000,null,null),null])assert.equal(thenPays(x,2026,usd),'');
});
test('extended early and then restructured: the two amounts stay as they were, whatever the salaries became (C5.1)',()=>{
 // [player, salaries, AAV on record, next price for one year, new total]. Next price = second amount + 10.
 for(const [id,years,aav,next,tcv] of [['14783',[47000,72000],[42000,52000],62000,134000],['15751',[33000,62000],[33000,43000],53000,115000],['14071',[12000,30000],[20000,30000],40000,70000]]){
  const r=player(id),p=extensionPrice(r,1,2026);
  assert.deepEqual([r.years,r.contract.aavSegments,p.next,p.tcv],[years,aav,next,tcv],id);
 }
});
test('restructured to even years: the $47,000 on record is the price’s start, not the $24,000 salary',()=>{
 // 27, extended to 37, extended to 47, then restructured to 24 and 24. 47 + 10 = 57; 24 + 57 = 81. 47 + 20 = 67; 24 + 67 + 67 = 158.
 const r=player('14835');assert.deepEqual([r.years,r.contract.aavSegments],[[24000],[47000]]);
 same(extensionPrice(r,1,2026),57000,[24000,57000],81000,60750);same(extensionPrice(r,2,2026),67000,[24000,67000,67000],158000,118500);
 const stale=structuredClone(r);stale.contract.aavSegments=[7000];assert.equal(extensionPrice(stale,1,2026).ok,false,'an AAV below the salary is last year’s, so no price');
});
test('a tagged player has no extension price at all (C8)',()=>{
 const tagged=pinned.contracts.rows.filter(c=>c.contractStatus==='Tag');assert.equal(tagged.length,5);
 for(const c of tagged)for(const years of [1,2])assert.equal(extensionPrice(player(c.playerId),years,2026).ok,false,c.playerId);
});
test('how real extensions were priced in 2026: the average on record plus the raise, never the salary',()=>{
 same(price('RB',12000,[20000],1),30000,[12000,30000],42000,31500,'28/12 front-loaded, $20,000 AAV: extended at $30,000');
 same(price('QB',5000,[5000],1),15000,[5000,15000],20000,15000,'Cousins');same(price('WR',12000,[12000],1),22000,[12000,22000],34000,25500);
});
test('front- or back-loaded is the direction the money moved, not the shape that is left (C5.1)',()=>{
 const go=(status,from,to)=>restructure({contractStatus:status,from,to}).status;
 assert.equal(go('Vet-Ext1',[67000,52000],[47000,72000]),'Vet-Ext1-BL');assert.equal(go('Vet-Ext2',[4000,24000,24000],[14000,14000,24000]),'Vet-Ext2-FL');
 assert.equal(go('Vet-Ext1',[52000,43000],[20000,75000]),'Vet-Ext1-BL');assert.equal(go('Vet-Ext1',[27000,37000],[14000,50000]),'Vet-Ext1-BL');assert.equal(go('Vet-FAA',[19000,19000],[8000,30000]),'Vet-FAA-BL');
 for(const [id,kind] of [['15751','FL'],['15972','FL'],['16185','FL'],['14783','BL']])assert.equal(loadedKind(player(id).contract),kind,id);
});
test('release penalty: 75% of the whole contract less what was actually paid (D1, C3, C4)',()=>{
 const c=(term,remainingYears,salarySchedule,tcv,contractStatus='Vet-FAA')=>({contractStatus,term,remainingYears,tcv,currentSalary:salarySchedule[0],salarySchedule}),cost=(x,completedWeeks,startWeek)=>Math.round(cutCost(x,{completedWeeks,startWeek,taxi:false}).cost);
 assert.equal(cost(c(3,2,[30000,30000],90000),0),37500,'C4.1: 67.5 − 30');
 assert.equal(cost(c(3,2,[30000,20000],90000,'Vet-FAA-FL'),0),27500,'C4.3: 67.5 − 40, the salary paid and not the $30,000 average');
 assert.equal(cost(c(2,1,[35000],60000,'Vet-Ext1'),0),20000,'C4.6: 45 − 25');
 assert.equal(cost(c(3,3,[40000,30000,20000],90000,'Vet-FAA-FL'),5),55735,'67.5 − 5/17 of 40, which is 11,765');
 assert.equal(cost(c(1,1,[25000],25000,'Vet-WW'),8,5),11058,'C4.7: picked up in Week 5, 4 of 13 weeks: 18.75 − 7.692');
});
test('a franchise’s 2027 room and its rookies, from the salary list up',()=>{
 const id='0008',team=officeTeam(pinned,id),later=team.rows.filter(r=>r.status!=='taxi'&&r.years.length>1).map(r=>r.years[1]).sort((a,b)=>b-a);
 assert.deepEqual(later,[56000,22000,15000,12000,8000,3000,2000,2000,2000,1000,1000,1000,1000,1000,1000],'fifteen contracts; the taxi squad doesn’t count (B2)');
 // They add up to 128. The ten penalties already charged to 2027 are 10,316: seven at 1,000, and 1,441, 875 and 1,000. 300,000 − 128,000 − 10,316 = 161,684.
 setLeagueAnswers(n=>n==='nextSeason'?{franchiseId:id,season:2027,teams:[{id,total:10316,complete:true,waiting:false,unpriced:[],held:[],rows:[]}]}:null);
 try{
  const cap=capRoom({snapshot:pinned,franchiseId:id,season:2027});assert.deepEqual([cap.used,cap.beforePenalties,cap.room],[128000,172000,161684]);
  // Slots 1.01 to 1.04 pay 15, 14, 13 and 12 (A1), and Round 1 can't go on the taxi squad. Round 6 pays 1, and counts only on the active roster.
  assert.deepEqual([1,2,3,4,11,12].map(pick=>rookieSalary({round:1,pick})),[15000,14000,13000,12000,5000,5000]);assert.deepEqual([2,3,5,6].map(round=>rookieSalary({round,pick:1})),[5000,2000,2000,1000]);
  assert.deepEqual(rookieCap(pinned,id),{min:12000,max:14000},'his Round 1 pick came from a team that plays for 1.03 or 1.04: 12 with Round 6 on the taxi squad, 13 + 1 without');
  assert.deepEqual([cap.room-14000,cap.room-12000],[147684,149684]);
  const D=plannerInputs(pinned,{franchiseId:id,now:Math.round(team.asOf*1000)});assert.deepEqual(make(D).evaluate({moves:[]},{f:id}).after[1],[147684,149684],'Cap Plan');
  assert.equal(effects(pinned,newDraft([id,'0001']),{ahead:1,money:0})[id].years[1].roomBefore,161684,'Trade war room');
 }finally{setLeagueAnswers(null);}
});
test('no file works out an average annual value from a total or from salaries',()=>{
 const files=d=>readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(join(d,e.name)):e.name.endsWith('.js')?[join(d,e.name)]:[]),bad=[];
 // Two places divide a total by its years, and both are about a new auction price, where the total is that price times the years (C2).
 for(const f of files(join(APP,'src')))for(const line of readFileSync(f,'utf8').split('\n'))if(/tcv\s*\/\s*\w*\.?(term|years|remainingYears)\b|averagePay/.test(line)&&!/C2 only|i\.tcv>0&&i\.term>0/.test(line))bad.push(f.slice(APP.length)+': '+line.trim().slice(0,90));
 assert.deepEqual(bad,[]);
});
test('MFL’s own text for each kind reads into the same five amounts, kept apart',()=>{
 const read=(status,salary,years,info)=>{const c=parseContract({contractStatus:status,salary:String(salary),contractYear:String(years),contractInfo:info},2026);return [c.salarySchedule.slice(0,c.remainingYears),c.tcv,c.aavSegments,c.recordedGuarantee];};
 assert.deepEqual(read('Vet-Ext1',5000,2,'CL 2|TCV 20K|AAV 5K, 15K|Y1-5K, Y2-15K|GTD: 15K'),[[5000,15000],20000,[5000,15000],15000]);
 assert.deepEqual(read('Vet-Ext1-BL',47000,2,'CL 2|TCV 119K|AAV 42K, 52K|Y1-47K, Y2-72K|GTD: 89.3K|Restructured 2026'),[[47000,72000],119000,[42000,52000],89300]);
 assert.deepEqual(read('Vet-FAA-FL',22000,2,'CL 3| TCV 84K| AAV 28K| Y1-40K, Y2-22K, Y3-22K| GTD: 63K'),[[22000,22000],84000,[28000],63000]);
});
