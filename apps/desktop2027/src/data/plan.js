// Several moves tried together, worked out in order against the season being planned. Pure data: a plan lives in this browser only and is never sent.
//
// A move is {id, kind:'cut'} · {id, kind:'extend', years:1|2, first?} · {id, kind:'tag'} · {id, kind:'restructure', to:[dollars, one per year left]}.
// One move per player. An amount nobody knows leaves the room unknown from there on; it never counts as $0.
import {commitments} from './cap_adjustments.js';
import {extensionPrice,loadedPrice,RULES} from './cap_team.js';
import {restructure,loadedKind,LIMITS} from './restructure.js';
export const KINDS=Object.freeze({cut:'Cut',extend:'Extend',tag:'Tag',restructure:'Restructure'});
const MOST=40,key=(franchiseId,season)=>'plan.'+franchiseId+'.'+season;
const whole=v=>Number.isInteger(v)&&v>=0&&v<=1e6;
const good=m=>!!m&&/^\d{1,7}$/.test(m.id)&&Object.hasOwn(KINDS,m.kind)&&(m.kind!=='extend'||[1,2].includes(m.years)&&(m.first===undefined||m.years===2&&whole(m.first)))&&(m.kind!=='restructure'||Array.isArray(m.to)&&[2,3].includes(m.to.length)&&m.to.every(whole));
/** Saved per franchise and season with the site's own browser storage. Anything that doesn't read as a move is dropped. */
export function planStore(store,franchiseId,season){
 const k=key(franchiseId,season),read=()=>{const v=store.get(k,[]),seen=new Set();return Array.isArray(v)?v.filter(m=>good(m)&&!seen.has(m.id)&&seen.add(m.id)).slice(0,MOST):[];};
 return {all:read,
  /** Adds a move, or replaces the one this player already has. false: it couldn't be kept past this visit. */
  put:m=>{if(!good(m))return false;const list=read(),i=list.findIndex(x=>x.id===m.id);if(i<0)list.push(m);else list[i]=m;return store.set(k,list.slice(0,MOST));},
  remove:id=>{const list=read().filter(m=>m.id!==id);if(list.length)store.set(k,list);else store.remove(k);},clear:()=>store.remove(k)};
}
const dollars=n=>(n<0?'−':'')+'$'+Math.abs(n).toLocaleString('en-US');
const words={FL:'front-loaded',BL:'back-loaded'};
/** What one move does to one player: {ok, reason} or {ok, years (from this season on), penalty, loaded, text}. */
export function moveEffect(team,row,m){
 const no=reason=>({ok:false,reason}),{season}=team,{ahead,season:target}=team.off;
 if(!row)return no('He isn’t on your roster anymore.');
 if(!row.contract)return no('No contract is recorded for him.');
 const has=(...keys)=>row.actions.some(a=>keys.includes(a.key)),past=row.years.slice(0,ahead),kind=loadedKind(row.contract),now=row.nextYears.length?kind:'';
 if(m.kind==='cut')return {ok:true,years:[],loaded:'',penalty:{amount:row.cut.cost,season:row.chargeSeason},text:row.cut.cost===null?'Penalty not known. '+row.cut.why:row.cut.cost?dollars(row.cut.cost)+' penalty'+(row.chargeSeason?' on '+row.chargeSeason:'')+'.':'No penalty.'};
 if(m.kind==='extend'){
  if(!has('extend','extendLater'))return no(row.kind==='Tag'?'A tagged player can’t be extended.':row.contract.remainingYears>2?'Only a player in his last contract year can be extended. His is '+row.end+'.':'His extension window has closed.');
  const p=m.first===undefined?extensionPrice(row,m.years,season):loadedPrice(row,m.first,season);
  if(!p.ok)return no(p.reason);
  const added=p.added??Array(p.years).fill(p.next);
  return {ok:true,years:[...row.years,...added],loaded:p.loaded??'',price:p,text:added.map((v,i)=>dollars(v)+' in '+(p.from+i)).join(', ')+(p.loaded?', '+words[p.loaded]:'')+'.'};
 }
 if(m.kind==='tag'){
  if(!has('tag')||ahead!==1)return no(row.kind==='Tag'?'He was tagged last time, so he goes to the auction.':'Only a player whose contract is ending can be tagged.');
  const t=row.tag,price=t.ok&&!t.atLeast?t.price:null;
  return {ok:true,years:[...row.years,price],loaded:'',side:t.side,text:t.ok?(t.atLeast?'At least ':'')+dollars(t.price)+' in '+target+', an estimate. '+[t.why,...t.notes].join(' '):t.why};
 }
 if(!has('restructure'))return no(/^Rookie/.test(row.contract.contractStatus)?'Rookie contracts aren’t restructured here.':row.nextYears.length<2?'He needs at least two years left in '+target+'.':'There is nothing to move on his contract.');
 const r=restructure({contractStatus:row.contract.contractStatus,from:row.nextYears,to:m.to});
 return r.ok?{ok:true,years:[...past,...r.schedule],loaded:shapeKind(row.contract,r),was:now,restructure:r,text:r.schedule.map((v,i)=>dollars(v)+' in '+(target+i)).join(', ')+(r.moved?', '+words[r.moved]:'')+'.'}:no(r.reason);
}
/** Whether the contract counts as loaded after a restructure: by its new label, or by its shape when the first year didn't move. */
export const shapeKind=(c,r)=>loadedKind({contractStatus:r.status,term:r.schedule.length,remainingYears:r.schedule.length,tcv:r.total,salarySchedule:r.schedule,aavSegments:c.aavSegments});
/** charges: {total, complete} already on the planned season's cap, or null when nobody knows. */
export function evaluatePlan(team,moves,{charges=null}={}){
 const {ahead,season:target}=team.off,players=new Map(team.rows.map(r=>[r.id,{id:r.id,status:r.status,years:r.years}])),kinds=new Map(team.rows.filter(r=>r.contract&&r.nextYears.length).map(r=>[r.id,loadedKind(r.contract)]));
 const span=ahead+3,sums=()=>commitments([...players.values()],team.season,[],span).slice(ahead),first=sums(),base=team.plan[ahead]?.room??null,known=Number.isFinite(charges?.total)?charges.total:null;
 const start=base===null||known===null?base:base-known,penalties=Array(3).fill(0),salary=y=>y.missing?null:y.salary;
 const room=now=>[start,salary(first[0]),salary(now[0]),penalties[0]].includes(null)?null:start+salary(first[0])-salary(now[0])-penalties[0];
 const items=moves.map(m=>{
  const row=team.rows.find(r=>r.id===m.id)??null,e=moveEffect(team,row,m);
  if(e.ok){
   if(m.kind==='cut'){players.delete(m.id);kinds.delete(m.id);if(e.penalty.amount!==0&&e.penalty.season===null)penalties.fill(null);else{const k=e.penalty.season-target;if(k>=0&&k<3)penalties[k]=e.penalty.amount===null||penalties[k]===null?null:penalties[k]+e.penalty.amount;}}
   else{players.set(m.id,{...players.get(m.id),years:e.years});kinds.set(m.id,e.loaded);}
  }
  return {move:m,row,...e,room:room(sums())};
 });
 const after=sums(),list=[...kinds.values()],loaded={before:team.loaded.count,after:list.filter(Boolean).length,limit:LIMITS.loaded,unknown:list.filter(k=>k===null).length+team.rows.filter(r=>!r.contract).length};
 const done=items.filter(i=>i.ok),restructures=done.filter(i=>i.move.kind==='restructure').length,tags={offense:0,defense:0};
 for(const i of done)if(i.side)tags[i.side]++;
 const added=done.some(i=>i.loaded&&!(i.was)),problems=[];
 if(loaded.after>loaded.limit&&added)problems.push('This makes '+loaded.after+' loaded contracts. The most allowed is '+loaded.limit+'.');
 if(restructures>LIMITS.restructures)problems.push('This has '+restructures+' restructures. The most allowed is '+LIMITS.restructures+' a season.');
 for(const [side,n] of Object.entries(tags))if(n>1)problems.push('This uses '+n+' '+side+' tags. You get one.');
 return {season:target,items,start,problems,loaded,restructures,tags,charges:known,chargesComplete:known!==null&&charges.complete===true,roster:{before:first[0].count,after:after[0].count,min:RULES.rosterMin,max:RULES.rosterMax},
  years:after.map((a,k)=>({year:target+k,salaryBefore:salary(first[k]),salaryAfter:salary(a),penalty:penalties[k],roomBefore:k?null:start,roomAfter:k?null:room(after),players:a.count}))};
}
