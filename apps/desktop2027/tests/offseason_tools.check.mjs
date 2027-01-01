// Restructures, loaded extensions, the saved plan and the off-season dates. The worked examples are the league's own (docs/league_context_v1.md, C2, C4,
// C5.1, C8). The loaded rule runs beside the league's own code on every real contract. No network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';
import {PINS} from '../scripts/lib/source_pins.mjs';
import {parseContract} from '../src/data/contract_text.js';
import {restructure,restructuredText,loadedKind,firstYearLeast,guaranteeOf,canMove,LIMITS} from '../src/data/restructure.js';
import {priceExtension,loadExtension,loadedLeast} from '../src/data/cap_extension.js';
import {contractView} from '../src/data/league_season.js';
import {offseasonOf,weeksFinished,notOpenYet,cutsAhead,kindOpen,KINDS_ON,OPENINGS} from '../src/data/cap_season.js';
import {officeTeam,openingNote,offseason,easternDay} from '../src/data/cap_team.js';
import {make as makePlanner} from '../src/data/planner.js';
import {plannerInputs} from '../src/data/planner_inputs.js';
import {evaluatePlan,moveEffect} from '../src/data/plan.js';
const APP=join(dirname(fileURLToPath(import.meta.url)),'..');
const git=spec=>execFileSync('git',['show',spec],{cwd:APP,maxBuffer:32*1024*1024,encoding:'utf8',stdio:['ignore','pipe','pipe']});
const pinned=readPinnedProjection(APP);
/** The pinned league data as it would read on another day. */
const on=(day,change=()=>{})=>{const s=structuredClone(pinned);s.snapshotDate=day;s.sourceCommitUtc=day+'T17:00:00Z';delete s.live;change(s);return s;};
const JAN='2027-01-09',TEAMS=[...new Set(pinned.rosters.rows.map(r=>r.franchiseId))].sort();

// ---- restructures ----
test('restructure: the league’s five worked examples',()=>{
 for(const [name,status,from,to,want] of [['Hurts','Vet-Ext1',[67,52],[47,72],'Vet-Ext1-BL'],['Mason','Vet-FAA-BL',[4,24,24],[14,14,24],'Vet-FAA-FL'],['London','Vet-Ext1',[52,43],[20,75],'Vet-Ext1-BL'],['Cook','Vet-Ext2-FL',[27,37],[14,50],'Vet-Ext2-BL'],['McLaurin','Vet-FAA',[19,19],[8,30],'Vet-FAA-BL']]){
  const k=a=>a.map(v=>v*1000),r=restructure({contractStatus:status,from:k(from),to:k(to)});
  assert.equal(r.ok,true,name+': '+r.reason);assert.equal(r.status,want,name);assert.equal(r.total,from.reduce((a,b)=>a+b)*1000);
 }
});
test('restructure: MFL’s text matches the Hurts record; both averages and the extension note are kept word for word',()=>{
 const r=restructure({contractStatus:'Vet-Ext1',from:[67000,52000],to:[47000,72000]});
 assert.equal(restructuredText('CL 3| TCV 161K| AAV 42K, 52K| Y1-42K, Y2-67K, Y3-52K| GTD: 120.8K| Ext: Someone',r,2026),'CL 2| TCV 119K| AAV 42K, 52K| Y1-47K, Y2-72K| GTD: 89.3K| Ext: Someone| Restructured 2026');
 assert.equal(restructuredText('CL 2| TCV 119K',r,2026),null,'no average is never made up');
});
test('restructure: total kept, first year at least 20%, every year at least $1,000, whole thousands, two years or more',()=>{
 const go=(from,to)=>restructure({contractStatus:'Vet-FAA',from,to});
 assert.equal(firstYearLeast(95000),19000);assert.equal(firstYearLeast(96000),20000);assert.equal(go([48000,47000],[19000,76000]).ok,true);
 assert.match(go([48000,47000],[18000,77000]).reason,/at least \$19,000/);assert.match(go([48000,47000],[20000,76000]).reason,/add up to \$95,000/);assert.match(go([48000,47000],[20500,74500]).reason,/whole thousands/);
 assert.match(go([4000,1000],[5000,0]).reason,/at least \$1,000/);assert.match(go([5000],[5000]).reason,/two years/);assert.match(go([5000,5000],[5000,5000]).reason,/his contract now/);assert.equal(go([5000,null],[4000,1000]).ok,false);
 assert.equal(go([5000,5000,5000],[5000,4000,6000]).moved,'','the first year didn’t move');assert.deepEqual([canMove([1000,1000]),canMove([1000,2000]),canMove([5000])],[false,true,false]);
 assert.deepEqual([guaranteeOf(119000,47000),guaranteeOf(4000,1000),guaranteeOf(4000,4000)],[89250,3000,0]);assert.deepEqual([LIMITS.loaded,LIMITS.restructures],[5,3]);
});
test('loaded or not: the same answer as the league’s own code on every real contract',async()=>{
 const temp=mkdtempSync(join(tmpdir(),'ups-loaded-'));
 try{
  const f=join(temp,'contract_classification.mjs');writeFileSync(f,git('6180ab9d:worker/src/contract_classification.js'));const T=await import(pathToFileURL(f));
  const raw=JSON.parse(git(PINS.commit+':'+PINS.folder+'/rosters.json')).rosters.franchise.flatMap(t=>t.player),n={FL:0,BL:0,'':0,none:0},wrong=[];
  for(const p of raw){let c;try{c=parseContract(p,2026);}catch{continue;}
   const mine=loadedKind(c),r=T.resolveLoadedStatus(p.contractStatus,p.contractInfo),theirs=r.resolved?r.loaded:null;
   n[mine===null?'none':mine]++;assert.equal(mine===null?null:!!mine,theirs===null?null:!!theirs,p.id+' counts or not');if(mine!==theirs)wrong.push([p.id,p.contractStatus,mine,theirs]);}
  // Whether a contract counts is the same for all of them. For these three the league's code judges the direction from the shape of the years. Canon C5.1 doesn't:
  // FL is on record because the money moved forward, so that is what it is here.
  assert.deepEqual(wrong.sort(),[['15751','Vet-Ext1-FL','FL','BL'],['15972','Vet-Ext2-FL','FL','BL'],['16185','Vet-Ext2-FL','FL','BL']]);assert.ok(n.FL+n.BL>10&&n['']>300,JSON.stringify(n));
 }finally{rmSync(temp,{recursive:true,force:true});}
});

// ---- extensions ----
test('loaded extension: the league’s worked example ($50,000 as 10/40 or 40/10), and equal years are the even one',()=>{
 const p=priceExtension({position:'TE',remainingYears:1,salary:5000,averages:[5000],tcv:5000,term:1,years:2});assert.equal(p.next,25000);assert.equal(loadedLeast(p),10000);
 const back=loadExtension(p,10000),front=loadExtension(p,40000);assert.deepEqual([back.ok,back.loaded,back.added,back.tcv],[true,'BL',[10000,40000],55000]);assert.deepEqual([front.loaded,front.schedule],['FL',[5000,40000,10000]]);
 assert.match(loadExtension(p,25000).reason,/even two-year/);assert.match(loadExtension(p,9000).reason,/at least \$10,000/);assert.match(loadExtension(p,41000).reason,/at least \$10,000/);assert.match(loadExtension(p,10500).reason,/whole thousands/);
 assert.equal(loadExtension(priceExtension({position:'TE',remainingYears:1,salary:5000,averages:[5000],tcv:5000,term:1,years:1}),10000).ok,false,'one added year can’t be loaded');
});

// ---- when ----
test('the off-season opens Friday, January 8 at 8:00 PM Eastern, for 2027; other years aren’t guessed',()=>{
 const at=iso=>offseasonOf(pinned,iso.slice(0,10),Date.parse(iso)/1000);
 assert.equal(new Date(OPENINGS[2027].at).toISOString(),'2027-01-09T01:00:00.000Z');
 assert.equal(offseasonOf(pinned,'2027-01-08',Date.parse('2027-01-09T00:59:59Z')/1000).open,false);const open=offseasonOf(pinned,'2027-01-08',Date.parse('2027-01-09T01:00:00Z')/1000);assert.deepEqual([open.open,open.season,open.ahead],[true,2027,1]);
 const later=contractView({...pinned,contracts:{...pinned.contracts,season:2027}});assert.deepEqual([offseasonOf(later,'2027-03-20',0).season,offseasonOf(later,'2027-03-20',0).ahead,offseasonOf(later,'2027-03-20',0).open],[2027,0,true],'MFL has opened 2027');
 assert.equal(offseasonOf(later,'2027-12-30',Date.parse('2027-12-30')/1000).open,null,'2028 isn’t set');assert.equal(at('2027-01-20T12:00:00Z').open,true);
 assert.equal(weeksFinished(2026,'2026-12-22',15),15);assert.equal(weeksFinished(2026,JAN,16),17);assert.match(notOpenYet(2027),/can’t send 2027 moves yet\. MFL shows them after it opens its 2027 season/);
});
test('January 9: nothing dated is made up, days are counted, and next season’s years are the ones used',()=>{
 const s=on(JAN,s=>{s.kindsOn={2027:['restructure','tag','extension','option']};});let restructures=0,tags=0;
 for(const id of TEAMS){
  const t=officeTeam(s,id),rows=offseason(s,t);
  for(const r of rows)assert.equal(r.days,r.day?Math.round((Date.parse(r.day)-Date.parse(JAN))/864e5):null,r.key);
  assert.equal(rows.find(r=>r.key==='rollForward').day,null);assert.equal(rows.find(r=>r.key==='contractDeadline').day,'2027-09-05','on the league calendar');assert.equal(rows.find(r=>r.key==='opens').days,-1);
  for(const r of t.rows){
   const has=k=>r.actions.find(a=>a.key===k);
   if(has('restructure')){restructures++;assert.equal(has('restructure').state,'now');assert.deepEqual(r.nextYears,r.years.slice(1));assert.ok(r.nextYears.length>=2&&r.status!=='taxi');assert.doesNotMatch(r.contract.contractStatus,/^(Rookie|Tag)/);}
   if(has('tag')){tags++;assert.equal(r.years.length,1,'only a contract that is ending');assert.notEqual(r.status,'taxi');assert.notEqual(r.kind,'Tag');}
   if(r.kind==='Tag'){assert.ok(!has('tag')&&!has('extend')&&!has('extendLater')&&!has('restructure'),r.name+' was tagged');}
  }
 }
 assert.ok(restructures>20&&tags>100,restructures+' '+tags);
});
test('January 8 turns nothing on: each kind stays off until the commissioner turns that one on, and turning on one opens no other',()=>{
 assert.deepEqual(KINDS_ON[2027],[],'none is on in this build');const states=s=>{const seen={};for(const id of TEAMS)for(const r of officeTeam(s,id).rows)for(const a of r.actions)if(['tag','restructure','extendLater'].includes(a.key))(seen[a.key]??=new Set()).add(a.state);return Object.fromEntries(Object.entries(seen).map(([k,v])=>[k,[...v].join()]));};
 assert.deepEqual(states(on(JAN)),{extendLater:'later',restructure:'later',tag:'later'});assert.deepEqual(states(on(JAN,s=>{s.kindsOn={2027:['tag']};})),{extendLater:'later',restructure:'later',tag:'now'});
 const off=offseasonOf(pinned,JAN,Date.parse(JAN+'T17:00:00Z')/1000);assert.deepEqual([off.open,kindOpen(off,'tag')],[true,false]);assert.equal(kindOpen(offseasonOf(pinned,'2026-12-22',Date.parse('2026-12-22T17:00:00Z')/1000),'tag'),false);
 const said=openingNote(officeTeam(on('2026-12-22'),TEAMS[0]).off);assert.equal(said,'The 2027 offseason opens Fri Jan 8, 8:00 PM ET. Each kind of move opens when the commissioner turns it on.');assert.equal(openingNote(off),'The 2027 offseason is open. Each kind of move opens when the commissioner turns it on.');
});
test('before the opening everything can be planned and nothing is called open',()=>{
 for(const id of TEAMS)for(const r of officeTeam(on('2026-12-22'),id).rows)for(const a of r.actions)if(['tag','restructure','extendLater'].includes(a.key))assert.equal(a.state,'later',r.name+' '+a.key);
});
test('cuts headed to next season are listed by name; the amount is never filled in',()=>{
 const list=TEAMS.flatMap(id=>cutsAhead(pinned,id,easternDay));assert.ok(list.length>50);for(const c of list){assert.ok(c.day>='2026-07-25'&&c.id);assert.equal('amount' in c,false);}
 assert.equal(cutsAhead(on(JAN,s=>{delete s.transactions;}),TEAMS[0],easternDay),null,'not known isn’t none');
});

// ---- the plan ----
const jan=on(JAN),teams=TEAMS.map(id=>officeTeam(jan,id)),pickOf=(t,key)=>t.rows.find(r=>r.actions.some(a=>a.key===key));
test('plan: moves add up, in order, on next season’s room and roster count',()=>{
 let tried=0;
 for(const t of teams){
  const tag=t.rows.find(r=>r.actions.some(a=>a.key==='tag')&&r.tag.ok&&!r.tag.atLeast),deal=pickOf(t,'restructure'),cut=t.rows.find(r=>r.contract&&r.status==='active'&&r.nextYears.length&&r!==deal&&r.cut.cost!==null&&r.chargeSeason===2027);
  if(!tag||!deal||!cut)continue;
  const to=deal.nextYears.slice(),step=to[0]-1000>=firstYearLeast(to.reduce((a,b)=>a+b))?-1000:to.at(-1)>1000?1000:null;if(step===null)continue;to[0]+=step;to[to.length-1]-=step;
  const p=evaluatePlan(t,[{id:tag.id,kind:'tag'},{id:deal.id,kind:'restructure',to},{id:cut.id,kind:'cut'}]);tried++;
  assert.deepEqual(p.items.map(i=>i.ok),[true,true,true],p.items.map(i=>i.reason).join());const start=p.years[0].roomBefore;assert.equal(start,t.plan[1].room);
  assert.equal(p.items[0].room,start-tag.tag.price);assert.equal(p.items[1].room,start-tag.tag.price-(deal.status==='taxi'?0:step));assert.equal(p.items[2].room,p.items[1].room+cut.nextYears[0]-cut.cut.cost);
  assert.equal(p.years[0].roomAfter,p.items[2].room);assert.equal(p.years[0].salaryAfter-p.years[0].salaryBefore,tag.tag.price+step-cut.nextYears[0]);assert.equal(p.roster.after,p.roster.before);assert.equal(p.years[1].roomAfter,null,'a later limit isn’t set');
 }
 assert.ok(tried>=6,String(tried));
});
test('plan: what isn’t known stays unknown, never $0',()=>{
 const t=teams[0],row=t.rows.find(r=>r.contract&&r.status==='active'&&r.nextYears.length),odd={...t,rows:t.rows.map(r=>r===row?{...r,cut:{cost:null,why:'Made up.'}}:r)};
 const p=evaluatePlan(odd,[{id:row.id,kind:'cut'}]);assert.equal(p.items[0].room,null);assert.equal(p.years[0].roomAfter,null);assert.match(p.items[0].text,/not known/);
 const rookie=teams.flatMap(x=>x.rows.map(r=>[x,r])).find(([,r])=>r.actions.some(a=>a.key==='tag')&&!r.tag.ok);const q=evaluatePlan(rookie[0],[{id:rookie[1].id,kind:'tag'}]);assert.equal(q.years[0].roomAfter,null);assert.equal(q.items[0].ok,true);
 const base=evaluatePlan(t,[]);assert.equal(base.charges,null);assert.equal(evaluatePlan(t,[],{charges:{total:7000,complete:false}}).years[0].roomBefore,base.years[0].roomBefore-7000);assert.equal(evaluatePlan(t,[],{charges:{total:null}}).years[0].roomBefore,base.years[0].roomBefore);
});
test('plan: one tag a side, three restructures, five loaded contracts, and a move that no longer fits is left out',()=>{
 const t=teams.find(x=>x.rows.filter(r=>r.actions.some(a=>a.key==='tag')&&r.tag.side==='offense').length>1),two=t.rows.filter(r=>r.actions.some(a=>a.key==='tag')&&r.tag.side==='offense').slice(0,2);
 assert.match(evaluatePlan(t,two.map(r=>({id:r.id,kind:'tag'}))).problems.join(),/2 offense tags/);assert.deepEqual(evaluatePlan(t,[{id:two[0].id,kind:'tag'}]).problems,[]);
 const made=(n,status='Vet-FAA')=>({id:'8'+n,name:'M'+n,rawPos:'WR',pos:'WR',status:'active',kind:'Auction',years:[10000,10000,10000],nextYears:[10000,10000],actions:[{key:'restructure'}],contract:{contractStatus:status,term:3,remainingYears:3,tcv:30000,salarySchedule:[10000,10000,10000],aavSegments:[10000],currentSalary:10000},cut:{cost:0},chargeSeason:2027});
 const six={...t,rows:[1,2,3,4,5,6].map(n=>made(n)),loaded:{count:0,unknown:0,limit:5}},all=six.rows.map(r=>({id:r.id,kind:'restructure',to:[8000,12000]})),p=evaluatePlan(six,all);
 assert.equal(p.loaded.after,6);assert.match(p.problems.join(' '),/6 loaded contracts.*most allowed is 5/);assert.match(p.problems.join(' '),/6 restructures.*most allowed is 3/);assert.deepEqual(evaluatePlan(six,all.slice(0,3)).problems,[]);
 const gone=evaluatePlan(t,[{id:'1234567',kind:'cut'}]);assert.equal(gone.items[0].ok,false);assert.match(gone.items[0].reason,/isn’t on your roster/);assert.equal(gone.years[0].roomAfter,gone.years[0].roomBefore);
 const rookie=teams.flatMap(x=>x.rows.map(r=>[x,r])).find(([,r])=>/^Rookie/.test(r.contract?.contractStatus)&&r.nextYears.length>1);assert.match(moveEffect(rookie[0],rookie[1],{kind:'restructure',to:rookie[1].nextYears}).reason,/Rookie contracts/);
});
test('plan: a loaded extension uses its own two years',()=>{
 for(const t of teams)for(const r of t.rows.filter(x=>x.actions.some(a=>a.key==='extendLater'))){
  const flat=moveEffect(t,r,{kind:'extend',years:2});if(!flat.ok)continue;const first=loadedLeast(flat.price),e=moveEffect(t,r,{kind:'extend',years:2,first});
  assert.equal(e.ok,true,r.name);assert.equal(e.loaded,'BL');assert.equal(e.years.length,4);assert.equal(e.years[2]+e.years[3],flat.years[2]+flat.years[3]);
 }
});
test('one answer for one move: the Restructure, Extend and Tags pages and My plan agree on every contract of every team, a taxi player’s extension included',()=>{
 let compared=0,taxi=0;const differ=[];
 for(const id of TEAMS){
  const t=officeTeam(pinned,id),planner=makePlanner(plannerInputs(pinned,t)),now=Date.parse(pinned.sourceCommitUtc);
  for(const r of t.rows)for(const [old,move] of [[{kind:'cut'},{k:'cut'}],[{kind:'tag'},{k:'tag'}],[{kind:'extend',years:1},{k:'ext',years:1}],[{kind:'extend',years:2},{k:'ext',years:2}]]){
   const a=evaluatePlan(t,[{id:r.id,...old}]),b=planner.evaluate({moves:[{id:r.id,...move}],pk:{},buys:[],cap:{}},{f:id,now}).items[0];if(!a.items[0].ok||!b.ok)continue;
   const first=a.years[0];if(first.roomAfter===null||first.roomBefore===null||Array.isArray(b.d[1]))continue;
   compared++;if(r.status==='taxi'&&old.kind==='extend')taxi++;if(first.roomAfter-first.roomBefore!==b.d[1])differ.push([id,r.id,old.kind,old.years,first.roomAfter-first.roomBefore,b.d[1]]);
  }
 }
 assert.deepEqual(differ,[]);assert.ok(compared>900&&taxi>10,compared+' '+taxi);
});
