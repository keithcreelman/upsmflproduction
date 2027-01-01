// Front Office with league data. The money rules are copies, so each one runs beside the league's own code at commit 6180ab9d on every real contract
// in the pinned snapshot. The rest is made up on purpose. Reads git history only; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync,readFileSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';
import {reconcileAdjustments} from '../scripts/lib/contracts_snapshot.mjs';
import {PINS} from '../scripts/lib/source_pins.mjs';
import {SIM_FRANCHISES} from '../src/data/sim_franchises.js';
import {cutCost,contractStartWeeks,weekOneDay,weekOf,taxiEligible,cutChargeSeason} from '../src/data/cap_cut.js';
import {priceExtension} from '../src/data/cap_extension.js';
import {parseTeamRows,classify,detailOf,etDate,commitments} from '../src/data/cap_adjustments.js';
import {capRoom,ceilingApplies} from '../src/data/cap_room.js';
import {officeTeam,whatIf,extensionPrice,offseason} from '../src/data/cap_team.js';
const APP=join(dirname(fileURLToPath(import.meta.url)),'..'),ORIGINAL='6180ab9d';
const git=spec=>execFileSync('git',['show',spec],{cwd:APP,maxBuffer:32*1024*1024,encoding:'utf8',stdio:['ignore','pipe','pipe']});
const snapshot=readPinnedProjection(APP),raw=name=>JSON.parse(git(PINS.commit+':'+PINS.folder+'/'+name+'.json'));
const temp=mkdtempSync(join(tmpdir(),'ups-fo-'));
test.after(()=>rmSync(temp,{recursive:true,force:true}));
const original=async name=>{const f=join(temp,name+'.mjs');writeFileSync(f,git(ORIGINAL+':worker/src/'+name+'.js'));return import(pathToFileURL(f));};
const fcfs=await original('fcfs_contract'),taxiRule=await original('taxi_rule'),pricing=await original('extension_pricing');
const between=(text,from,to)=>{const a=text.indexOf(from),b=text.indexOf(to,a);assert.ok(a>=0&&b>a,'the original code moved: '+from);return text.slice(a,b);};
const worker=(()=>{
 const code=git(ORIGINAL+':worker/src/index.js');
 const body=['const _s = (v) => String(v == null ? "" : v).trim();',between(code,'const _NFL_WEEK1_OVERRIDE_ISO =','// ── FIRST kickoff'),between(code,'const _nflWeekForUnix = (','// player_id -> most-recent'),
  between(code,'const _acquisitionWeekMapFromTxs = (','// The acquisition week of the contract a player HELD'),between(code,'const _parseContractData = (','// ── WHICH CAP YEAR a drop penalty'),
  'return {week1:_nflWeek1Iso,week:_nflWeekForUnix,starts:_acquisitionWeekMapFromTxs,cut:_computeDropPenalty};'].join('\n');
 return new Function('applyFullYearRule','classifyWwEarnedNa','isSubFiveKMultiYearFlat','WW_EARNED_NA_BASIS','taxiCutVerdict',body)(fcfs.applyFullYearRule,fcfs.classifyWwEarnedNa,fcfs.isSubFiveKMultiYearFlat,fcfs.WW_EARNED_NA_BASIS,taxiRule.taxiCutVerdict);
})();
const phone=(()=>{
 for(const f of ['format','contract','reviewed_names','reviewed_extensions','adjust'])writeFileSync(join(temp,f+'.js'),git(ORIGINAL+':apps/mobile2027/src/lib/'+f+'.js'));
 writeFileSync(join(temp,'package.json'),'{"type":"commonjs"}');
 return createRequire(join(temp,'x.js'))('./adjust.js');
})();
const rosters=raw('rosters').rosters.franchise.flatMap(f=>f.player.map(p=>({...p,fid:f.id}))),contracts=new Map(snapshot.contracts.rows.map(r=>[r.playerId,r])),season=snapshot.season;

test('contract start weeks match the league’s own reading of every move',()=>{
 for(const y of [2024,2025,2026,2027])assert.equal(weekOneDay(y),worker.week1(y));
 for(let at=1788000000;at<1800000000;at+=43200)assert.equal(weekOf(at,2026),worker.week(at,2026));
 const mine=contractStartWeeks(snapshot.transactions.rows,season),theirs=worker.starts(raw('transactions').transactions.transaction,season);
 assert.ok(mine.size>100);assert.deepEqual(Object.fromEntries([...mine].sort()),Object.fromEntries(Object.entries(theirs).sort()));
});
test('cut cost matches the league’s calculator for every rostered contract, at four points of the season',()=>{
 const starts=contractStartWeeks(snapshot.transactions.rows,season);let compared=0,charged=0;
 for(const completed of [0,7,15,17])for(const p of rosters){
  const c=contracts.get(p.id),week=starts.get(p.id),entry=/^rookie(-draft)?$/i.test(p.contractStatus);
  // Told he can't go back to taxi, both price the contract; told he can, both say it is free.
  for(const taxi of entry?[false,true]:[false]){
   const cut=entry?{season,upsRound:taxi?2:1,upsYear:season,draftKnown:true,used:0,pending:0,permanent:false,legacy2025:false}:null;
   const theirs=worker.cut({contractStatus:p.contractStatus,salary:p.salary,contractInfo:p.contractInfo,contractYear:p.contractYear,isTaxi:false,taxiCut:cut},{season:String(season),dropDateIso:'2026-12-22',completedPayableWeeks:completed,acquisitionWeek:week});
   const mine=cutCost(c,{completedWeeks:completed,startWeek:week,taxi});
   assert.equal(mine.cost,theirs.penalty,p.name+' '+p.id+' '+p.contractStatus+' '+p.contractInfo+' after '+completed);
   compared++;if(mine.cost)charged++;
  }
 }
 assert.ok(compared>1900&&charged>200,compared+' compared, '+charged+' with a penalty');
});
test('a cut that can’t be priced says so and is never $0',()=>{
 const c={contractStatus:'Vet-FAA',currentSalary:20000,tcv:60000,term:3,remainingYears:3,salarySchedule:[20000,20000,20000]};
 for(const [row,o] of [[null,{}],[{...c,currentSalary:null},{completedWeeks:5}],[c,{}],[{...c,contractStatus:'Rookie-Draft'},{completedWeeks:5,taxi:null}]]){const r=cutCost(row,o);assert.equal(r.cost,null);assert.ok(r.why);}
 assert.equal(taxiEligible({contractStatus:'Rookie-Draft',season,draftYear:season,draftRound:1}),false);
 assert.equal(taxiEligible({contractStatus:'Rookie-Draft',season,draftYear:season-1,draftRound:3,onTaxi:true,weeksActive:0}),null);
 assert.equal(cutChargeSeason(2026,'2026-12-22','2026-07-25'),2027);assert.equal(cutChargeSeason(2026,'2026-05-01','2026-07-25'),2026);assert.equal(cutChargeSeason(2026,'2026-12-22',null),null);
});
test('extension prices match the league’s pricing for every final-year contract and next year’s',()=>{
 let n=0;
 for(const p of rosters){
  const c=contracts.get(p.id),position=snapshot.rosters.rows.find(r=>r.playerId===p.id).position;
  for(const years of [1,2])for(const next of c.remainingYears===2?[false,true]:[false]){
   const input=next?{salary:c.salarySchedule[1],cy:1,prior:{years:'2',info:p.contractInfo}}:{salary:c.currentSalary,cy:c.remainingYears,prior:null};
   const theirs=pricing.priceExtension({position,yearsRemaining:input.cy,salary:input.salary,contractInfo:p.contractInfo,prior:input.prior,term:years+'YR',loaded:'NONE'});
   const mine=priceExtension({position,remainingYears:input.cy,salary:input.salary,averages:c.aavSegments,priorAverages:next?c.aavSegments:null,tcv:c.tcv,term:c.term,years});
   assert.equal(mine.ok,theirs.ok,p.name);
   if(!mine.ok)continue;
   assert.deepEqual([mine.next,mine.tcv,mine.guaranteed,mine.schedule],[theirs.terms.aav_future,theirs.terms.tcv,theirs.terms.gtd,Object.values(theirs.terms.salary_by_year)],p.name+' '+years);n++;
  }
 }
 assert.ok(n>400,n+' prices compared');
});
// Made-up entries in the real wording. Player ids and amounts are invented.
const ENTRIES=[['UPS drop penalty Sample, Pat 2000 id:99991_1791000000','2000'],['UPS traded salary settlement (trade_1): net -20K','-20000'],['UPS traded salary settlement (3-way sample): net +5K','5000'],
 ['UPS RULE 2 missed nomination 2026-07-26 offense 2 id:rule2_x','3000'],['UPS drop penalty rounding Sample Team -200 id:ups_drop_rounding_2026_0001','-200'],['Something else','700'],['','10']];
const entries=ENTRIES.map(([description,amount],i)=>({id:String(i),franchise_id:'0001',timestamp:'1791000000',description,amount}));
test('adjustment entries are read the way the phone reads them',()=>{
 for(const [text] of ENTRIES){const a=classify(text),b=phone.classify(text);assert.equal(a?.category,b?.category,text);assert.equal(a?.playerId,b?.playerId);if(a)assert.deepEqual(detailOf(text,a.category),phone.detailOf(text,b.category));}
 for(const at of ['1791000000',1791000000,1791000000000,'x',null,12])assert.equal(etDate(at),phone.etDate(at));
 const total=ENTRIES.reduce((n,[,a])=>n+Number(a),0),rows=entries.map(e=>({amount:e.amount,franchise_id:'0001',explanation:e.description}));
 for(const o of [{fid:'0001',season:2026,total,resolveName:id=>id==='99991'?'Pat Sample':null},{fid:'0001',season:2026,total:total+1,resolveName:()=>null},{fid:'0002',season:2026,total,resolveName:()=>null}]){
  const a=parseTeamRows(rows,o),b=phone.parseTeamRows(rows,o);
  assert.deepEqual([a.total,a.byCategory,a.reconciled,a.unverified,a.duplicates,a.items.map(i=>[i.category,i.amount,i.playerId,i.playerName,i.cutDate])],[b.total,b.byCategory,b.reconciled,b.unverified,b.duplicates,b.items.map(i=>[i.category,i.amount,i.playerId,i.playerName,i.cutDate])]);
 }
});
test('salary by season matches the phone for all twelve teams',()=>{
 const spot={ROSTER:'active',INJURED_RESERVE:'ir',TAXI_SQUAD:'taxi'},known=total=>({known:true,total,state:'ready'});
 for(const f of SIM_FRANCHISES){
  const own=snapshot.contracts.rows.filter(r=>r.franchiseId===f.id),mine=commitments(own.map(r=>({status:spot[r.rosterStatus],years:r.salarySchedule.slice(0,r.remainingYears)})),season,[1000,null]);
  const theirs=phone.commitments({players:rosters.filter(p=>p.fid===f.id).map(p=>({status:spot[p.status],salary:Number(p.salary),years:Number(p.contractYear),special:p.contractInfo}))},season,known(1000),null,3);
  assert.deepEqual(mine.map(y=>[y.year,y.salary,y.missing,y.total]),theirs.map(y=>[y.year,y.hits,y.unknownCount,y.total]),f.id);
 }
 assert.equal(commitments([{status:'active',years:[null]}],season,[0])[0].total,null,'an amount that isn’t recorded is not $0');
});
const fixture=()=>{
 const row=(playerId,rosterStatus,currentSalary)=>({playerId,franchiseId:'0001',rosterStatus,currentSalary,remainingYears:2,salarySchedule:[currentSalary,currentSalary,null]});
 return {season:2026,snapshotDate:'2026-12-22',calendar:{rows:[{season:2026,key:'freeAgentAuction',start:'2026-07-25',end:'2026-08-04'},{season:2026,key:'finals',start:'2026-12-31'}]},
  contracts:{season:2026,snapshotDate:'2026-12-22',irPercent:50,rows:[row('1','ROSTER',100000),row('2','INJURED_RESERVE',20000),row('3','TAXI_SQUAD',5000)],
   summaries:[{franchiseId:'0001',reportedSalary:101500,capSetting:300000,subtotals:[['ROSTER',100000],['INJURED_RESERVE',20000],['TAXI_SQUAD',5000]].map(([status,a])=>({status,amounts:[a,a,0]}))}]}};
};
test('the cap answer: limit less active, half of injured reserve and adjustments; taxi counts $0',()=>{
 const r=capRoom({snapshot:fixture(),franchiseId:'0001',season:2026});
 assert.deepEqual(r,{season:2026,limit:300000,active:100000,ir:10000,adjustments:-8500,used:101500,room:198500,ceilingApplies:true,projected:false,missing:[]});
 const next=capRoom({snapshot:fixture(),franchiseId:'0001',season:2027});
 assert.deepEqual([next.ir,next.used,next.room,next.adjustments,next.projected,next.ceilingApplies],[20000,120000,180000,null,true,false]);
 assert.equal(capRoom({snapshot:fixture(),franchiseId:'0001',season:2028}).room,null);
});
test('a missing input leaves no cap room and is named; it is never $0',()=>{
 const broken=[s=>{s.contracts.summaries[0].reportedSalary=null;},s=>{s.contracts.summaries[0].capSetting=null;},s=>{s.contracts.rows[0].salarySchedule=[null,null,null];},s=>{s.contracts.rows=[];},s=>{delete s.contracts;},s=>{s.contracts.summaries=[];},s=>{s.adjustments={teams:[{franchiseId:'0001',total:1}]};}];
 for(const change of broken){const s=fixture();change(s);const r=capRoom({snapshot:s,franchiseId:'0001',season:2026});assert.equal(r.room,null,String(change));assert.ok(r.missing.length,String(change));}
 assert.equal(capRoom({snapshot:null,franchiseId:'0001'}).room,null);
 const s=fixture();s.calendar.rows=[];assert.equal(ceilingApplies(s,2026),null,'an unknown date is not a yes or a no');
});
test('all twelve teams add up to MFL’s own total, and no contract code reaches the screen',()=>{
 for(const f of SIM_FRANCHISES){
  const t=officeTeam(snapshot,f.id),c=t.cap,sum=snapshot.contracts.summaries.find(s=>s.franchiseId===f.id);
  assert.equal(c.active+c.ir+c.adjustments,sum.reportedSalary);assert.equal(c.room,sum.capSetting-sum.reportedSalary);assert.deepEqual(c.missing,[]);
  assert.equal(t.rows.length,snapshot.rosters.rows.filter(r=>r.franchiseId===f.id).length);assert.deepEqual(offseason(snapshot,t).map(r=>r.key).sort(),['contractDeadline','cutDeadline','expiredRookieAuction','freeAgentAuction','opens','rollForward','rookieDraft','tagDeadline']);
  for(const r of t.rows){
   assert.ok(r.player&&r.contract&&r.words,r.name);assert.ok(r.actions.some(a=>a.key==='cut'));
   for(const a of r.actions)assert.doesNotMatch([a.label,a.when,a.detail].join(' '),/undefined|NaN|null|Vet-|-FL|-BL|\bTCV\b|\bAAV\b|snapshot|this build/,r.name);
  }
 }
});
test('what if: a cut frees his salary and charges its season; an extension adds his new years; nothing else moves',()=>{
 let cuts=0,extended=0;
 for(const f of SIM_FRANCHISES){
  const t=officeTeam(snapshot,f.id);
  for(const r of t.rows){
   const w=whatIf(t,r,{kind:'cut'});assert.equal(w.ok,true);
   if(r.cut.cost===null){assert.ok(w.years.some(y=>y.roomAfter===null));}
   else for(const [k,y] of w.years.slice(0,2).entries()){assert.equal(y.roomAfter-y.roomBefore,(k===0?r.counts:r.status==='taxi'?0:r.years[k]??0)-(r.chargeSeason===y.year?r.cut.cost:0),r.name);cuts++;}
   for(const years of [1,2]){
    const e=whatIf(t,r,{kind:'extend',years}),open=r.actions.some(a=>['extend','extendLater'].includes(a.key));
    if(!open){assert.equal(e.ok,false,r.name);assert.ok(e.reason);continue;}
    const price=extensionPrice(r,years,season);assert.equal(e.ok,price.ok);
    if(!e.ok)continue;
    extended++;
    for(const y of e.years)assert.equal(y.salaryAfter-y.salaryBefore,r.status==='taxi'||y.year<price.from||y.year>=price.from+years?0:price.next,r.name+' '+y.year);
   }
  }
 }
 assert.ok(cuts>500&&extended>50,cuts+' '+extended);
});
test('the adjustments list: reads MFL’s export, keeps none of its raw text, and refuses a total that doesn’t match',()=>{
 const s=fixture(),total=ENTRIES.reduce((n,[,a])=>n+Number(a),0),export_=list=>({salaryAdjustments:{salaryAdjustment:list}});
 s.contracts.summaries[0].reportedSalary=110000+total;
 const out=reconcileAdjustments(export_(entries),s.contracts,new Map([['99991','Sample, Pat']]));
 assert.equal(out.teams[0].total,total);assert.equal(out.teams[0].items.length,ENTRIES.length);assert.equal(out.teams[0].items[0].playerName,'Pat Sample');assert.equal(out.teams[0].items[0].posted,etDate('1791000000'));
 assert.doesNotMatch(JSON.stringify(out),/id:|settlement|trade_1|UPS /);
 s.adjustments=out;assert.equal(capRoom({snapshot:s,franchiseId:'0001'}).adjustments,total);
 const bad=[export_(entries.slice(1)),export_([{...entries[0],franchise_id:'0099'}]),export_([{...entries[0],amount:'x'}]),export_([{...entries[0],timestamp:''}]),{},export_([...entries,entries[0]])];
 for(const b of bad)assert.throws(()=>reconcileAdjustments(b,s.contracts),/Contract snapshot refused/);
});
test('Front Office code has no way to send and no build words',()=>{
 const dir=join(APP,'src/components/front_office');
  // "sample" here means made-up data; "small sample" is the approved name for a figure from few plays
 for(const f of readdirSync(dir)){
  const text=readFileSync(join(dir,f),'utf8');
  assert.doesNotMatch(text,/\bfetch\(|XMLHttpRequest|sendBeacon|api\/mfl|import\?TYPE/,f);
  for(const [,quoted] of text.replace(/\bsmall samples?\b/gi,'few plays').matchAll(/'([^'\n]{12,})'/g))assert.doesNotMatch(quoted,/\bsnapshot\b|\bverified\b|\btier\b|\bsample\b|#\d{3,}/i,f+': '+quoted);
 }
});
