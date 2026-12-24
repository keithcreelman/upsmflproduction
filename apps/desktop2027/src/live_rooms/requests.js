// What happens to a bid, a nomination or a pick from the moment it is pressed. Plain code, no network: `ask` is whatever talks to MFL, given from outside.
// The rules it holds to, whatever the network does:
//   one request, one ID: the same ID never does anything twice, it gets the first answer again
//   sent once: never tried again by itself, not after an error and not after a timeout
//   "confirmed" only when MFL was read back and shows it; refused only when MFL or a rule said no; everything else is "Not confirmed"
//   while something is not confirmed, that team can send nothing more on the same player or pick, and its money can't be confirmed
//   an amount lives in memory until the answer is back. record() is what a server may keep, and an amount is never in it
export const STEPS=Object.freeze({
 checking:['refused','sending'],sending:['confirmed','refused','not_confirmed'],not_confirmed:['confirmed','not_made','not_confirmed'],confirmed:[],refused:[],not_made:[]});
export const DONE=Object.freeze(['confirmed','refused','not_made']);
export const WORDS=Object.freeze({checking:'Checking',sending:'Sending',confirmed:'Confirmed',refused:'Not changed',not_confirmed:'Not confirmed',not_made:'Not changed'});
const KINDS=Object.freeze(['bid','nominate','pick','years']);
/**
 * check(request) → {ok, why}        the rules, read fresh
 * send(request) → anything          goes to MFL once; what it answers is never taken as proof
 * readBack(request) → {state:'made'|'not_made'|'refused'|'unknown', why?, status?}   MFL's own list after the send
 */
export function createDesk({check,send,readBack,now=Date.now}){
 const byId=new Map(),watchers=new Set();
 const move=(r,step,more={})=>{if(!STEPS[r.step].includes(step))throw Error('a request can’t go from '+r.step+' to '+step);r.step=step;Object.assign(r,more);r.history.push({at:now(),step});watchers.forEach(fn=>fn(view(r)));return r;};
 const view=r=>Object.freeze({id:r.id,kind:r.kind,team:r.team,target:r.target,step:r.step,word:WORDS[r.step],why:r.why??null,status:r.status??null,at:r.at,history:r.history.slice(),done:DONE.includes(r.step)});
 const open=(team,target=null)=>[...byId.values()].filter(r=>r.team===team&&!DONE.includes(r.step)&&(target===null||r.target===target));
 async function settle(r){
  let seen;try{seen=await readBack(r);}catch{seen={state:'unknown'};}
  const why=seen?.why??null,status=seen?.status??null;
  if(seen?.state==='made'){r.amount=undefined;return move(r,'confirmed',{why,status});}
  if(seen?.state==='refused'&&r.step==='sending'){r.amount=undefined;return move(r,'refused',{why:why??'MFL didn’t accept it.'});}
  // MFL's list came back and it isn't there. Right after a send that is still not proof, because MFL can be slow; the owner's own later check is.
  if(seen?.state==='not_made'&&r.step==='not_confirmed'){r.amount=undefined;return move(r,'not_made',{why:why??'MFL doesn’t have it. Nothing was changed.'});}
  return move(r,'not_confirmed',{why:why??'MFL hasn’t confirmed this. Check before you try again.'});
 }
 return {
  /** request: {id, kind, team, target: the player, or for a draft pick its number, amount?, player?}. Resolves with the first answer for that ID, however often it is asked. */
  submit(request){
   const {id,kind,team,target}=request;
   if(typeof id!=='string'||id.length<8||!KINDS.includes(kind)||!team||!target)return Promise.resolve(Object.freeze({id,step:'refused',word:WORDS.refused,why:'That request isn’t complete.',done:true}));
   const first=byId.get(id);if(first)return first.answer;
   const busy=open(team,target)[0];
   if(busy)return Promise.resolve(Object.freeze({id,kind,team,target,step:'refused',word:WORDS.refused,why:busy.step==='not_confirmed'?'Your last one for this isn’t confirmed yet. Check it first.':'Your last one for this is still going through.',done:true}));
   const r={...request,step:'checking',at:now(),history:[{at:now(),step:'checking'}]};byId.set(id,r);
   r.answer=(async()=>{
    let ok;try{ok=await check(r);}catch{ok={ok:false,why:'The league’s rules couldn’t be checked. Nothing was sent.'};}
    if(!ok?.ok){r.amount=undefined;return view(move(r,'refused',{why:ok?.why??'This can’t be done now.'}));}
    move(r,'sending');
    let sent;try{sent=await send(r);}catch{sent=null;}
    if(sent?.refused){r.amount=undefined;return view(move(r,'refused',{why:sent.why??'MFL didn’t accept it.'}));}
    return view(await settle(r));
   })();
   return r.answer;
  },
  /** The owner's own check of something that isn't confirmed: reads MFL again and never sends. */
  async recheck(id){const r=byId.get(id);if(!r)return null;if(r.step!=='not_confirmed')return view(r);return view(await settle(r));},
  get:id=>{const r=byId.get(id);return r?view(r):null;},
  waiting:team=>open(team).map(view),
  /** Whether this team's money can be stated: not while something it sent is unsettled. */
  moneyKnown:team=>!open(team).some(r=>r.kind==='bid'||r.kind==='nominate'),
  record:id=>{const r=byId.get(id);return r?{id:r.id,kind:r.kind,team:r.team,target:r.target,step:r.step,at:r.at,history:r.history.slice()}:null;},
  watch(fn){watchers.add(fn);return ()=>watchers.delete(fn);}
 };
}
