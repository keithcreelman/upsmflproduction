// The league year turning, on the league's real contracts (tests/lib/rolled_league.mjs): MFL opens the next season, the contracts roll over, and later that season's own
// contract deadline passes. Every team, every step. Nothing is asked of MFL: its new-season lists are made here from this season's saved ones.
import test from 'node:test';
import assert from 'node:assert/strict';
import {S,IDS,SEASON,NEXT,MARCH,CHARGES,at,rolled,turned,newSeason,teamIn,playerIn,addMove,move} from './lib/rolled_league.mjs';
import {onPage,read} from './lib/planner_page.mjs';
import {seasonState,contractSeason,lastConfirmed} from '../src/data/league_season.js';
import {plannerInputs} from '../src/data/planner_inputs.js';
import {make} from '../src/data/planner.js';
import {officeTeam} from '../src/data/cap_team.js';
import {newDraft} from '../src/data/trade_core.js';
import {playerIndex} from '../src/data/player_index.js';
import {Outcome,Always} from '../src/components/market/trade_pick.js';
import {Seasons} from '../src/components/market/trade_looks.js';
import {capRoom} from '../src/data/cap_room.js';
import {planBook} from '../src/data/plans.js';
import {homeFacts} from '../src/components/home/home_league.js';
import {phaseOf} from '../src/components/home/phase.js';
import {EarlyOffseason,OffseasonHome} from '../src/components/home/offseason_view.js';
const said={season:NEXT,teams:IDS.map(id=>({id,total:CHARGES[id],complete:true,waiting:0}))};   // what the league had already charged to the new season
const D=(s,id,now=MARCH)=>plannerInputs(s,{franchiseId:id,now,charges:said,answers:{}}),none=d=>make(d).evaluate({moves:[]});
const stage=(s,today)=>{const x=seasonState(s,today);return [x.confirmed,x.planning,x.stage];},spring=NEXT+'-03-20',deadline=S.calendar.rows.find(r=>r.season===NEXT&&r.key==='contractDeadline').start;
const before=await turned(rolled(),{active:SEASON}),after=await turned(rolled({ended:'zero'}));
const onRoster=(d,id)=>d.players.filter(p=>p.fid===id),yearsOf=(d,p)=>(d.x[p.id]?.y??[]).slice(1);
const held=async(m,o)=>{const s=await turned(m,o);assert.equal(contractSeason(s),SEASON,'the season doesn’t move');assert.deepEqual(stage(s,spring),[SEASON,NEXT,'opened']);return s;};
/** The league moves on, only these teams are held, and nothing about any other team is different from a season that rolled over without a difference. */
const apart=async(m,ids,o)=>{const s=await turned(m,o);assert.deepEqual(stage(s,spring),[NEXT,NEXT,'rolled']);assert.deepEqual([...s.leagueYear.held],ids);
 for(const id of IDS){const cap=capRoom({snapshot:s,franchiseId:id});if(ids.includes(id)){assert.equal(cap.room,null,id+': no room is claimed');assert.equal(D(s,id).room[id],null);assert.ok(D(s,id).missing.some(t=>/differ from the last ones confirmed/.test(t)));}
  else{assert.equal(cap.room,capRoom({snapshot:after,franchiseId:id}).room,id+': not held up');same(none(D(s,id)).room,none(D(after,id)).room);assert.ok(!D(s,id).missing.some(t=>/differ from the last/.test(t)));}}return s;};
/** Everything the planner works from, for every team, apart from the words about the step it is in. */
const figures=s=>IDS.map(id=>{const {stage:_,...d}=D(s,id);return [d,none(D(s,id)).room,officeTeam(s,id).plan.map(y=>y.room)];});
const same=(a,b)=>assert.equal(JSON.stringify(a),JSON.stringify(b));

test('before the league opens the new season, this one is confirmed and the next is planned',()=>{assert.equal(IDS.length,12);assert.deepEqual(stage(before,spring),[SEASON,NEXT,'playing']);assert.equal(before.notUpdated.leagueYear,undefined);});

test('(a) opened: the league as a whole can’t be checked. No figure changes for any team',async()=>{
 const m=rolled();m.league.league.salaryCapAmount='310000';const s=await held(m);same(figures(s),figures(before));const {notice,exceptions}=seasonState(s,spring);assert.match(notice,new RegExp('^MFL has opened its '+NEXT+' season'));assert.equal(exceptions[0].franchiseId,null);
});
test('(a) half the teams with a difference of their own is a league that hasn’t rolled over: nobody moves',async()=>{
 const m=rolled(),wrong=n=>{for(const id of IDS.slice(0,n)){const p=teamIn(m,id).player.find(x=>Number(x.contractYear)>=1&&x.salary);p.salary=String(Number(p.salary)+1000);}};
 wrong(5);await apart(m,IDS.slice(0,5));const more=rolled();for(const id of IDS.slice(0,6)){const p=teamIn(more,id).player.find(x=>Number(x.contractYear)>=1&&x.salary);p.salary=String(Number(p.salary)+1000);}same(figures(await held(more)),figures(before));
});
test('(a) one contract isn’t right: its team’s room isn’t claimed, the difference is listed, and the other eleven move on with their own figures',async()=>{
 const m=rolled(),p=playerIn(m,'17144');p.salary='9000';const s=await apart(m,['0001']);
 const row=officeTeam(s,'0001').rows.find(r=>r.id==='17144');assert.equal(row.contract,null,'neither contract is used');assert.ok(D(s,'0001').missing.some(t=>/isn’t used here, for/.test(t)));assert.deepEqual([...s.leagueYear.disputed],['17144']);
 const {notice,exceptions}=seasonState(s,spring);assert.equal(notice,null);assert.equal(exceptions.length,1);
 assert.equal(exceptions[0].playerId,'17144');assert.equal(exceptions[0].franchiseId,'0001');assert.ok(exceptions[0].player);assert.match(exceptions[0].expected,/\$1,000 in 2027/);assert.ok(exceptions[0].shows);
});

test('(b) rolled: each of the 12 teams has the room it was projected to have, plus half the salary of anyone still on injured reserve',async()=>{
 assert.deepEqual(stage(after,spring),[NEXT,NEXT,'rolled']);const rows=[];
 for(const id of IDS){
  const a=D(before,id),b=D(after,id),x=none(a),y=none(b),ir=onRoster(a,id).filter(p=>p.st==='INJURED_RESERVE').reduce((n,p)=>n+(a.x[p.id].y[1]??0)/2,0);
  // what every contract still pays, player by player and year by year. MFL halves a salary on injured reserve only in the season it is confirmed for
  for(const p of onRoster(a,id))assert.deepEqual(yearsOf(b,p),yearsOf(a,p),p.n);
  assert.equal(b.booked[id],CHARGES[id]);assert.equal(y.room[1],x.room[1]+ir,id);assert.deepEqual(y.room.slice(2),x.room.slice(2),id);assert.equal(y.n,x.n,id);assert.equal(y.need,x.need,id);
  assert.equal(capRoom({snapshot:after,franchiseId:id}).room,y.room[1],id+': Front Office says the same');rows.push([id,x.room[1],ir,y.room[1]]);
 }
 assert.ok(rows.some(r=>r[2]>0)&&rows.some(r=>r[2]===0)&&rows.some(r=>r[1]<0),'teams with and without injured reserve, and one over the cap');
});
test('(b) however MFL shows a contract that has ended, the roll is the same',async()=>{for(const ended of ['gone','blank']){const s=await turned(rolled({ended}));assert.equal(contractSeason(s),NEXT,ended);for(const id of IDS)assert.deepEqual(none(D(s,id)).room,none(D(after,id)).room,ended+' '+id);}});

/** One plan for a team, made of moves that count today: a cut, a restructure and a tag when there is one. */
function planFor(d,id){
 const mine=onRoster(d,id).filter(p=>d.x[p.id]),x=p=>d.x[p.id],E=make(d),good=m=>E.evaluate({moves:[m]}).items[0].ok,out=[];
 const put=ms=>{const m=ms.find(good);if(m)out.push(m);};
 put(mine.filter(p=>x(p).y.length>1&&x(p).cut!==null&&p.st==='ROSTER').map(p=>({k:'cut',id:p.id})));put(mine.filter(p=>x(p).tg?.p).map(p=>({k:'tag',id:p.id})));
 put(mine.filter(p=>x(p).rk&&x(p).e1&&x(p).y.length===1&&!out.some(m=>m.id===p.id)).map(p=>({k:'ext',id:p.id,years:1})));return out;
}
test('(b) a saved plan is the same plan, and does the same to the cap',()=>{
 // One rule makes a difference of its own: under $5,000 in all, a cut costs a year's minimum with two years left and nothing in the last one (league_context_v1.md §1.D1)
 const cheaper=(id,m)=>{if(m.k!=='cut')return 0;const c=before.contracts.rows.find(r=>r.playerId===m.id),off=D(before,id).x[m.id].cut-D(after,id).x[m.id].cut;if(off)assert.ok(c.tcv<5000&&c.remainingYears===2,m.id+' '+off);return off;};
 let tags=0,cuts=0,exts=0;const kept=new Map(),browser={get:k=>kept.has(k)?JSON.parse(kept.get(k)):null,set:(k,v)=>{kept.set(k,JSON.stringify(v));return true;},keys:()=>[...kept.keys()]};
 for(const id of IDS){
  const a=make(D(before,id)),b=make(D(after,id));assert.equal(a.planned,NEXT);assert.equal(b.planned,NEXT);
  const book=planBook(browser,id,a.planned),moves=planFor(D(before,id),id);book.setMoves(moves);assert.equal(planBook(browser,id,b.planned),book,'one book, for the season it plans');
  const x=a.evaluate(book.plan),y=b.evaluate(book.plan),x0=a.evaluate({moves:[]}),y0=b.evaluate({moves:[]});
  for(const [i,r] of y.items.entries())assert.equal(r.ok,x.items[i].ok,id+' '+JSON.stringify(r.m)+' '+r.why);
  const ir=new Map(onRoster(D(before,id),id).map(p=>[p.id,p.st]));if(moves.every(m=>ir.get(m.id)!=='INJURED_RESERVE'))for(const k of [1,2])same(diff(diff(y.room[k],y0.room[k]),k===1?moves.reduce((n,m)=>n+cheaper(id,m),0):0),diff(x.room[k],x0.room[k]));
  for(const m of moves){tags+=m.k==='tag';cuts+=m.k==='cut';exts+=m.k==='ext';}
 }
 assert.ok(tags>=8&&cuts>=8&&exts>=3,JSON.stringify({tags,cuts,exts}));
});
const diff=(p,q)=>Array.isArray(p)||Array.isArray(q)?[0,1].map(i=>{const v=z=>Array.isArray(z)?z[i]:z;return v(p)===null||v(q)===null?null:v(p)-v(q);}):p-q;   // a range keeps its ends apart

test('(c) one wrong salary or one year that didn’t change holds that team, by name; a team that can’t be read keeps all twelve on this season',async()=>{
 const year=rolled(),p=playerIn(year,'13592');Object.assign(p,{contractYear:'2',salary:'30000'});let s=await apart(year,['0001']);assert.deepEqual(s.leagueYear.exceptions.map(e=>[e.franchiseId,e.playerId]),[['0001','13592']]);
 const salary=rolled(),q=playerIn(salary,'13592');q.salary='17000';q.contractInfo=q.contractInfo.replace(/16K/g,'17K');s=await apart(salary,['0001']);assert.equal(s.leagueYear.exceptions[0].playerId,'13592');
 const team=rolled();teamIn(team,'0007').player=[];s=await turned(team);assert.equal(contractSeason(s),SEASON);for(const id of IDS)same(D(s,id).x,D(before,id).x);
 const gone=rolled();gone.rosters.rosters.franchise=gone.rosters.rosters.franchise.filter(t=>t.id!=='0007');s=await turned(gone);assert.equal(contractSeason(s),SEASON);
 for(const l of [team,gone]){const x=await turned(l),st=seasonState(x,spring);assert.ok(st.exceptions.length||x.notUpdated.leagueYear,'and it says so');}
 for(const down of ['rosters','league','players','salaryAdjustments','transactions']){s=await turned(rolled(),{down:[down]});assert.equal(contractSeason(s),SEASON,down);same(figures(s),figures(before));}
});

test('(d) a cut, a pickup and a trade logged after the roll are not differences',async()=>{
 const m=rolled(),when=NEXT+'-03-10T15:00:00Z',lam=teamIn(m,'0001'),other=teamIn(m,'0002'),cut=lam.player.find(p=>p.contractStatus!=='Rookie-Draft'&&p.status==='ROSTER'),deal=[lam.player.find(p=>p!==cut&&p.status==='ROSTER'),other.player.find(p=>p.status==='ROSTER')];
 const free='99';m.players.players.player.push({id:free,name:'Player, New',position:'WR',team:'FA'});
 lam.player=lam.player.filter(p=>p!==cut&&p!==deal[0]).concat(deal[1],{id:free,status:'ROSTER',salary:'1000',contractYear:'1',contractStatus:'Vet-WW',contractInfo:'CL 1| TCV 1K| AAV 1K'});other.player=other.player.filter(p=>p!==deal[1]).concat(deal[0]);
 addMove(m,move('TRADE','0001',when,{franchise1_gave_up:deal[0].id+',',franchise2:'0002',franchise2_gave_up:deal[1].id+',',expires:''}),move('FREE_AGENT','0001',NEXT+'-03-09T15:00:00Z',{transaction:free+',|'+cut.id+','}));
 m.salaryAdjustments.salaryAdjustments.salaryAdjustment.push({franchise_id:'0001',amount:'5000',description:'A cut',timestamp:String(at(when)/1000)});
 const s=await turned(m);assert.deepEqual(s.leagueYear.exceptions.map(e=>({...e})),[]);assert.deepEqual(stage(s,spring),[NEXT,NEXT,'rolled']);
 const d=D(s,'0001');assert.equal(d.booked['0001'],CHARGES['0001']+5000);assert.equal(d.x[cut.id],undefined,'the cut player is off the team');assert.equal(d.players.find(p=>p.id===deal[1].id).fid,'0001');
 // MFL can take a while to fill a new contract in: the player is named, the team's total isn't known, and neither is put at $0
 const wait=structuredClone(m);Object.assign(playerIn(wait,free),{salary:'',contractYear:'',contractStatus:'',contractInfo:''});const w=await turned(wait),e=D(w,'0001');assert.equal(contractSeason(w),NEXT);
 assert.ok(e.missing.some(t=>/No contract is recorded for/.test(t)&&/New/.test(t)));assert.equal(e.booked['0001'],null);assert.equal(none(e).room[1][0],null);
 // the same rosters with nothing logged: every one of them is a difference
 m.transactions.transactions={};const bare=await turned(m);assert.equal(contractSeason(bare),NEXT);assert.deepEqual([...bare.leagueYear.held],['0001','0002'],'both sides of the trade, and nobody else');for(const id of ['0001','0002'])assert.equal(capRoom({snapshot:bare,franchiseId:id}).room,null);assert.ok(Number.isFinite(capRoom({snapshot:bare,franchiseId:'0003'}).room));assert.ok([cut.id,deal[0].id,deal[1].id,free].every(id=>bare.leagueYear.exceptions.some(e=>e.playerId===id)));
});

test('(e) the second turn comes only after the contract deadline of the season already confirmed',()=>{
 assert.deepEqual(stage(after,deadline),[NEXT,NEXT,'rolled']);const later=new Date(Date.parse(deadline)+864e5).toISOString().slice(0,10);
 assert.deepEqual(stage(after,later),[NEXT,NEXT+1,'next']);assert.deepEqual(stage(before,later),[SEASON,NEXT,'playing'],'contracts that never rolled don’t turn');
 const undated={...after,calendar:{...after.calendar,rows:after.calendar.rows.map(r=>r.season===NEXT&&r.key==='contractDeadline'?{...r,start:null}:r)}};assert.deepEqual(stage(undated,later),[NEXT,NEXT,'rolled']);
 const noon=at(later+'T16:00:00Z');for(const id of IDS){
  const d=plannerInputs(after,{franchiseId:id,now:noon}),E=make(d),x=E.evaluate({moves:[]});assert.equal(E.planned,NEXT+1);assert.equal(E.cur,0);
  for(const p of onRoster(d,id))if(d.x[p.id]&&!(after.contracts.ended??[]).includes(p.id))assert.deepEqual(d.x[p.id].y,yearsOf(D(after,id),p),'the finished season’s years drop off '+p.n);
  assert.equal(x.room[0],none(D(after,id)).room[1],id+': '+NEXT+' room is now this season’s');
 }
 const browser={get:()=>null,set:()=>true,keys:()=>[]};assert.notEqual(planBook(browser,'0001',NEXT),planBook(browser,'0001',NEXT+1));
});

test('(f) nothing that isn’t known is shown as zero',()=>{
 for(const id of IDS){
  const x=none(D(after,id));assert.deepEqual(x.room[0],[null,null],'the finished season has no room to show');
  const old=capRoom({snapshot:after,franchiseId:id,season:SEASON});assert.equal(old.room,null);assert.equal(old.active,null);assert.ok(old.missing.length);const home=homeFacts(after,id);assert.equal(home.cap.season,NEXT,'Home’s own room follows the contracts, with their season');assert.equal(home.cap.room,capRoom({snapshot:after,franchiseId:id}).room);assert.equal(home.capNext.season,NEXT+1);
 }
 const blind=plannerInputs(before,{franchiseId:'0001',now:MARCH,charges:null,answers:{}});assert.equal(blind.booked['0001'],null);assert.ok(Array.isArray(none(blind).room[1]),'unknown charges make a range, not a figure');
});

test('(g) no date turns anything by itself, and nor does a server that can’t say',async()=>{
 for(const today of [NEXT+'-02-15',spring,NEXT+'-08-01',NEXT+'-09-30',(NEXT+2)+'-01-01'])assert.deepEqual(stage(before,today),[SEASON,NEXT,'playing'],today);
 for(const active of [null,SEASON,NEXT+1,SEASON-1]){const asked=[],s=await turned(rolled(),{active,asked});assert.equal(contractSeason(s),SEASON,String(active));assert.deepEqual(asked.map(a=>a[0]),['/api/active-season'],'and MFL isn’t asked for a season nobody has opened');}
 const asked=[];await newSeason(rolled(),{asked});assert.deepEqual([...new Set(asked.slice(1).map(a=>a[2]))],[String(NEXT)]);assert.deepEqual(asked.slice(1).map(a=>a[1]).sort(),['draftResults','league','players','rosters','salaryAdjustments','transactions']);
});

/** Anyone whose contract ended, put back on his team's roster with the line MFL would show. */
const signed=(m,p,line)=>teamIn(m,p.franchiseId).player.push({id:p.playerId,status:'ROSTER',...line}),over=S.contracts.rows.filter(c=>c.remainingYears===1&&c.rosterStatus==='ROSTER'&&/^Vet/.test(c.contractStatus));
test('(d) after the roll, a tag, an extension or a drafted rookie doesn’t send a new visit back to last season, and what isn’t on a record is listed',async()=>{
 const tag=over[0],m=rolled();signed(m,tag,{salary:'40000',contractYear:'1',contractStatus:'Tag',contractInfo:'CL 1| TCV 40K| AAV 40K| Y1-40K'});
 let s=await turned(m);assert.equal(contractSeason(s),NEXT);assert.deepEqual(seasonState(s,spring).review.map(e=>e.playerId),[tag.playerId]);assert.equal(seasonState(s,spring).exceptions.length,0);
 const bad=rolled();signed(bad,tag,{salary:String(tag.currentSalary),contractYear:'1',contractStatus:tag.contractStatus,contractInfo:`CL 1| TCV ${tag.currentSalary/1000}K| AAV ${tag.currentSalary/1000}K| Y1-${tag.currentSalary/1000}K`});await apart(bad,[tag.franchiseId]);
 const pick=rolled();pick.players.players.player.push({id:'99901',name:'Rookie, New',position:'WR',team:'FA'});teamIn(pick,'0003').player.push({id:'99901',status:'ROSTER',salary:'5000',contractYear:'3',contractStatus:'Rookie-Draft',contractInfo:'CL 3| TCV 15K| AAV 5K| Y1-5K, Y2-5K, Y3-5K'});
 assert.deepEqual([...(await apart(pick,['0003'])).leagueYear.disputed],['99901'],'nothing says where he came from');
 pick.draftResults={draftResults:{draftUnit:{draftPick:[{round:'01',pick:'03',franchise:'0003',player:'99901',timestamp:String(at(NEXT+'-05-23T20:00:00Z')/1000)},{round:'01',pick:'04',franchise:'0004',player:'',timestamp:''}]}}};
 s=await turned(pick);assert.equal(contractSeason(s),NEXT);assert.equal(seasonState(s,spring).review.length,0);
});
test('(d) every tag this site would price, on all 12 teams at once, passes the check and is listed',async()=>{
 const m=rolled(),want=[];for(const id of IDS){const d=D(before,id);for(const p of onRoster(d,id)){const k=d.x[p.id]?.tg?.p;if(typeof k!=='number'||d.x[p.id].y.length>1)continue;want.push(p.id);teamIn(m,id).player.push({id:p.id,status:p.st,salary:String(k),contractYear:'1',contractStatus:'Tag',contractInfo:`CL 1| TCV ${k/1000}K| AAV ${k/1000}K| Y1-${k/1000}K`});}}
 const s=await turned(m);assert.ok(want.length>150,want.length+' tags');assert.deepEqual(s.leagueYear.exceptions.map(e=>[e.player,e.shows]),[]);assert.equal(contractSeason(s),NEXT);assert.deepEqual(s.leagueYear.review.map(e=>e.playerId).sort(),want.sort());
});
test('(f) a team that owes a charge and has none in MFL is held by itself; one whose cuts may have been free turns, and its room is at most',async()=>{
 const bare=id=>{const m=rolled();m.salaryAdjustments.salaryAdjustments.salaryAdjustment=m.salaryAdjustments.salaryAdjustments.salaryAdjustment.filter(a=>a.franchise_id!==id);return m;};let held_=0,most=0;
 for(const id of IDS){const s=await turned(bare(id));if(s.leagueYear.held.length){held_++;assert.deepEqual(s.leagueYear.exceptions.map(e=>e.franchiseId),[id]);await apart(bare(id),[id]);assert.equal(s.leagueYear.unsettled.length,0,'its contracts are still used: only the charge is in question');}
  else{most++;assert.deepEqual([...s.leagueYear.unsure],[id]);const o=IDS.find(x=>x!==id),draft=newDraft([id,o]),index=playerIndex(s);onPage(()=>{for(const part of [Outcome({snapshot:s,index,draft,list:[],me:id,steps:[]}),Always({snapshot:s,index,draft,list:[],me:id,onReview(){}}),Seasons({snapshot:s,draft})])assert.match(read(part),/at (most|least) \$/,id+': a trade says it too');});assert.equal(capRoom({snapshot:s,franchiseId:id}).atMost,true);assert.ok(D(s,id).missing.some(t=>/shows no .* charge/.test(t)),id);assert.ok(Array.isArray(none(D(s,id)).room[1]),'a range, never one settled figure');}}
 assert.ok(held_>=1&&most>=1,held_+' held, '+most+' at most');
});

test('(f) a cut player the league’s record shows signed past last season, with no charge in MFL: listed, and that team’s room is at most',async()=>{
 const id='0010',m=S.transactions.rows.filter(r=>r.franchiseId===id&&['freeAgent','blindBid'].includes(r.kind)&&r.removed.some(x=>x[0]==='p')).sort((a,b)=>b.at-a.at)[0],player=m.removed.find(x=>x[0]==='p').slice(1),row={player,team:id,at:m.at-86400,kind:'mym',void:false,was:null,now:{type:'Vet-MYM',years:[1000,1000]}};
 const say=async log=>{const s=await turned(rolled(),{log});assert.equal(contractSeason(s),NEXT);return [[...(s.leagueYear.unsure??[])].includes(id),s.leagueYear.review.some(e=>e.playerId===player),capRoom({snapshot:s,franchiseId:id}).atMost===true];};
 assert.deepEqual(await say([row]),[true,true,true]);for(const off of [{void:true},{team:'0011'},{at:m.at+86400},{now:{type:'Vet-MYM',years:[1000]}}])assert.deepEqual(await say([{...row,...off}]),[false,false,false],JSON.stringify(off));
});
test('a turn proven once in a visit isn’t taken back by a later read, and a difference found later holds only its own team',async()=>{
 const memory={},first=await turned(rolled(),{memory});assert.equal(contractSeason(first),NEXT);
 const m=rolled();playerIn(m,'13592').salary='17000';const second=await turned(m,{memory});assert.equal(contractSeason(second),NEXT);assert.equal(second.leagueYear.exceptions[0].playerId,'13592');assert.deepEqual([...second.leagueYear.held],['0001']);
 const w=rolled();w.league.league.salaryCapAmount='310000';const third=await turned(w,{memory});assert.equal(contractSeason(third),NEXT);assert.ok(third.notUpdated.leagueYear);
 assert.equal(contractSeason(await turned(w,{memory:{}})),SEASON,'a new visit starts from what can be proven');
});

test('after the roll: a cut lands on the new season at once, and the last year of a contract can still be extended later',()=>{
 let cuts=0,ext=0;
 for(const id of IDS){
  const d=D(after,id),E=make(d),x0=none(d);
  for(const p of onRoster(d,id).filter(p=>p.st==='ROSTER'&&d.x[p.id]&&Number.isFinite(d.x[p.id].cut)&&d.x[p.id].y[1]!==undefined&&!(after.contracts.ended??[]).includes(p.id)).slice(0,4)){
   const x=E.evaluate({moves:[{k:'cut',id:p.id}]}),t=d.x[p.id];assert.ok(x.items[0].ok,p.n+' '+x.items[0].why);assert.equal(x.room[1]-x0.room[1],t.y[1]-t.cut,p.n);assert.equal(x.room[2]-x0.room[2],t.y[2]??0,p.n);cuts++;
  }
  for(const row of officeTeam(after,id).rows.filter(r=>r.contract?.remainingYears===1&&r.contract.term>1&&!/^Rookie|Tag/.test(r.contract.contractStatus)&&!r.tagLimit).slice(0,3)){
   const t=d.x[row.id],was=D(before,id).x[row.id];assert.equal(t.y.length,2);assert.deepEqual(t.y,[was.y[0],was.y[1]]);if(!Number.isFinite(t.e1))continue;
   const x=E.evaluate({moves:[{k:'ext',id:row.id,years:1}]});assert.ok(x.items[0].ok,row.name+' '+x.items[0].why);assert.equal(x0.room[2]-x.room[2],t.e1,row.name+': the added year');assert.equal(x.room[1],x0.room[1],row.name+': this year’s salary stays');ext++;
  }
 }
 assert.ok(cuts>=30&&ext>=10,cuts+' cuts and '+ext+' extensions checked');
});

test('Home works in every step, and keeps its list of dates only when the season can’t be told',()=>onPage(()=>{
 const phase=phaseOf(after,MARCH);
 for(const id of IDS){
  const a=read(EarlyOffseason(before,homeFacts(before,id),id,phase)),b=read(EarlyOffseason(after,homeFacts(after,id),id,phase)),ending=t=>/Contracts ending(\d+)after (\d+)/.exec(t).slice(1),tagged=t=>/(\d+) players? can be tagged/.exec(t)?.[1];
  assert.deepEqual(ending(b),ending(a),id);assert.equal(ending(a)[1],String(SEASON));assert.equal(tagged(b),tagged(a),id);assert.doesNotMatch(b,/NaN|undefined|null/);assert.ok(b.includes('Signed for '+NEXT));
 }
 assert.equal(OffseasonHome({...before,season:NEXT},homeFacts(before,'0001'),'0001',phase),null);assert.ok(lastConfirmed(after));
}));
