// What happens to a bid, a nomination or a pick from the moment it is pressed. Plain code, no network: `ask` is whatever talks to MFL, given from outside.
// The rules it holds to, whatever the network does:
//   one request, one ID: the same ID never does anything twice, it gets the first answer again
//   sent once: never tried again by itself, not after an error and not after a timeout
//   "confirmed" only when MFL was read back and shows it; refused only when MFL or a rule said no; everything else is "Not confirmed"
//   while something is not confirmed, that team can send nothing more on the same player or pick, and its money can't be confirmed
//   one team's rules checks run one at a time, and what a request will use is held for that team from its check to its final answer, "Not confirmed" included
//
// THE HOLD, in full, because a server has to do the same thing:
//   1. A team has one line. A request's check starts when the check before it, from the same team, has ended. Other teams never wait. Only checks queue: sending
//      and reading back can overlap.
//   2. When its turn comes, first take the team's holds, then read MFL fresh. In that order: a request that becomes final in between is then in both, never in neither.
//   3. Merge by player, never by adding: a player the team leads and also holds is one spot and the higher amount (teamAt in replay.js). A recorded win ends his hold.
//   4. If the rules pass, the hold is placed in the same step that ends the turn, before anything is sent. If they don't, or the check fails, nothing is held.
//   5. The hold ends only with a final answer: confirmed, refused or not made. A timeout, an error or a "Not confirmed" keeps it. Nothing releases it by age.
//   6. A bid or nomination holds its full maximum and one roster spot; a nomination also holds one of the day's nominations; years on a win hold the higher
//      first-year salary. An amount that can't be read makes the team's room unknown, and every new request is refused until that one is settled.
//   7. The line always moves on. A check that fails, or takes longer than checkMs, is refused with nothing sent, and its late answer is ignored. A send or a read
//      that takes too long is "Not confirmed" and keeps its hold. While that send has not ended it may yet arrive, so MFL not having it, or
//      refusing it, releases nothing. Only a list asked for at least AFTER_SEND after the send ended counts, or one that shows
//      it is too late to count (closed). A send can end on our side and still land, so this holds after a network error and after no answer too.
//   8. A send that never ends has a way out: stopAndSettle. A person asks for it. It stops our side of the send, which doesn't stop MFL: the bid can still land a
//      moment later. So the hold stays until MFL's list has been asked for again at least AFTER_SEND after our side ended. A list that shows the request settles it
//      at any time. The wait being over settles nothing by itself, and it never sends again.
//   an amount lives in memory until the answer is back. record() is what a server may keep, and an amount is never in it
export const STEPS=Object.freeze({
 checking:['refused','sending'],sending:['confirmed','refused','not_confirmed'],not_confirmed:['confirmed','refused','not_made','not_confirmed'],confirmed:[],refused:[],not_made:[]});
export const DONE=Object.freeze(['confirmed','refused','not_made']);
export const WORDS=Object.freeze({checking:'Checking',sending:'Sending',confirmed:'Confirmed',refused:'Not changed',not_confirmed:'Not confirmed',not_made:'Not changed'});
/**
 * How long after a send ended without a refusal MFL could still have it, or still take it: stopped, a network error, no answer, or an answer that says nothing.
 * A list asked for sooner can't say that it won't. Only a refusal from MFL itself needs no wait.
 * TO BE MEASURED in the test league. Until then this is the room server's own wait before it calls anything "not made". This is the only place it is set.
 */
export const AFTER_SEND=120000;
const KINDS=Object.freeze(['bid','nominate','pick','years']);
/** The answer, or `late` when it doesn't come in time. A failure stays a failure. */
const within=(answer,ms,late)=>{let timer;return Promise.race([answer,new Promise(done=>{timer=setTimeout(()=>done(late),ms);})]).finally(()=>clearTimeout(timer));};
const LATE=Object.freeze({late:true});
/**
 * check(request, {holds}) → {ok, why}   the rules, read fresh, with what this team's other requests hold: [{id, kind, playerId, amount, schedule, at}]
 * send(request, {signal}) → anything   goes to MFL once, and ends when signal says stop; what it answers is never taken as proof
 * readBack(request) → {state:'made'|'not_made'|'refused'|'unknown', why?, status?, closed?}   MFL's own list after the send. closed: true only when that list
 *                                   shows this request can't count any more: the player was won, the pick was used, the window is over
 * real() → ms that only ever move forward, for the wait after a send. A replay's own clock can be paused or moved, so it is never used for that.
 * checkMs, sendMs, readMs, stopMs: how long each may take before it counts as no answer
 */
export function createDesk({check,send,readBack,now=Date.now,checkMs=15000,sendMs=30000,readMs=15000,stopMs=5000,real=()=>performance.now()}){
 const byId=new Map(),watchers=new Set(),lines=new Map();
 // Neither a clock nor a page that listens may break a request halfway.
 const time=()=>{try{return now();}catch{return null;}},tick=()=>{try{return real();}catch{return NaN;}},tell=r=>watchers.forEach(fn=>{try{fn(view(r));}catch{/* the page's own error */}});
 const move=(r,step,more={})=>{if(!STEPS[r.step].includes(step))throw Error('a request can’t go from '+r.step+' to '+step);r.step=step;Object.assign(r,more);r.history.push({at:time(),step});tell(r);return r;};
 const view=r=>Object.freeze({id:r.id,kind:r.kind,team:r.team,target:r.target,step:r.step,word:WORDS[r.step],why:r.why??null,status:r.status??null,at:r.at,history:r.history.slice(),done:DONE.includes(r.step),stuck:r.step==='not_confirmed'&&!!r.going,checkAfter:r.step==='not_confirmed'?clearFrom(r):null});
 /** The moment from which a list without it counts. null while the send is still going, and when MFL itself refused it: then there is nothing to wait for. */
 const clearFrom=r=>r.going||r.saidNo||!Number.isFinite(r.endedAt)?null:r.endedAt+AFTER_SEND;
 const open=(team,target=null)=>[...byId.values()].filter(r=>r.team===team&&!DONE.includes(r.step)&&(target===null||r.target===target));
 // What a team's requests hold right now. It carries private amounts: for the rules check of that same team only, never for an answer, a log or another team.
 const holds=team=>open(team).filter(r=>r.step!=='checking').map(r=>Object.freeze({id:r.id,kind:r.kind,playerId:r.target,amount:r.amount,schedule:r.schedule,at:r.at}));
 /** Runs one team's checks one after another. The next turn starts however this one ended. */
 const inLine=(team,work)=>{const turn=(lines.get(team)??Promise.resolve()).then(work);lines.set(team,turn.then(()=>{},()=>{}));return turn;};
 async function settle(r){
  // before the list is asked for: a list older than the end of the send proves nothing, and neither does one asked for too soon after it
  if(!r.going&&!r.saidNo&&!Number.isFinite(r.endedAt))r.endedAt=tick();   // when it ended isn't known: the wait starts now
  const from=clearFrom(r),ended=!r.going&&(r.saidNo===true||(from!==null&&tick()>=from));
  let seen;try{seen=await within(Promise.resolve(readBack(r)),readMs,{state:'unknown'});}catch{seen={state:'unknown'};}
  if(DONE.includes(r.step))return r;   // another check of the same request settled it first
  const why=seen?.why??null,status=seen?.status??null,final=ended||seen?.closed===true;
  if(seen?.state==='made'){r.amount=undefined;return move(r,'confirmed',{why,status});}
  if(seen?.state==='refused'&&final){r.amount=undefined;return move(r,'refused',{why:why??'MFL didn’t accept it.'});}
  // MFL's list came back and it isn't there. Right after a send that is still not proof, because MFL can be slow; the owner's own later check is.
  if(seen?.state==='not_made'&&r.step==='not_confirmed'&&final){r.amount=undefined;return move(r,'not_made',{why:why??'MFL doesn’t have it. Nothing was changed.'});}
  if(!final&&['refused','not_made'].includes(seen?.state))return move(r,'not_confirmed',{why:r.going?'It may still arrive at MFL, so what it uses stays held.':(r.stopped?'It’s stopped here, but MFL may still take it.':'MFL may already have it.')+' What it uses stays held until MFL’s list is checked again, '+AFTER_SEND/60000+' minutes after '+(r.stopped?'the stop.':'you sent it.')});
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
   const at=time(),r={...request,step:'checking',at,history:[{at,step:'checking'}]};byId.set(id,r);
   r.answer=(async()=>{
    const passed=await inLine(team,async()=>{
     let ok;try{ok=await within(Promise.resolve(check(r,{holds:holds(team)})),checkMs,LATE);if(ok===LATE)ok={ok:false,why:'Checking the league’s rules took too long. Nothing was sent.'};}catch{ok={ok:false,why:'The league’s rules couldn’t be checked. Nothing was sent.'};}
     if(!ok?.ok){r.amount=undefined;move(r,'refused',{why:ok?.why??'This can’t be done now.'});return false;}
     move(r,'sending');return true;
    });
    if(!passed)return view(r);
    let sent;r.going=true;r.stop=new AbortController();
    try{const answer=Promise.resolve(send(r,{signal:r.stop.signal})).finally(()=>{r.going=false;r.endedAt=tick();});r.ended=answer.then(a=>{r.saidNo=a?.refused===true;},()=>{});sent=await within(answer,sendMs,null);}catch{r.going=false;r.endedAt??=tick();sent=null;}
    if(sent?.refused===true){   // only MFL's own clear no; anything else is no answer
     r.amount=undefined;return view(move(r,'refused',{why:sent.why??'MFL didn’t accept it.'}));}
    return view(await settle(r));
   })();
   return r.answer;
  },
  /** The owner's own check of something that isn't confirmed: reads MFL again and never sends. */
  async recheck(id){const r=byId.get(id);if(!r)return null;if(r.step!=='not_confirmed')return view(r);return view(await settle(r));},
  /** The way out for a send that never ended, when the owner asks: stop it, then let MFL's list decide, once enough time has gone by. Never sends. */
  async stopAndSettle(id){
   const r=byId.get(id);if(!r)return null;if(r.step!=='not_confirmed')return view(r);
   if(r.going){r.stopped=true;r.stop.abort();}await within(Promise.resolve(r.ended),stopMs,null);return view(await settle(r));
  },
  get:id=>{const r=byId.get(id);return r?view(r):null;},
  waiting:team=>open(team).map(view),
  holds,
  /** Whether this team's money can be stated: not while something it sent is unsettled. */
  moneyKnown:team=>!open(team).some(r=>r.kind==='bid'||r.kind==='nominate'),
  record:id=>{const r=byId.get(id);return r?{id:r.id,kind:r.kind,team:r.team,target:r.target,step:r.step,at:r.at,history:r.history.slice()}:null;},
  watch(fn){watchers.add(fn);return ()=>watchers.delete(fn);}
 };
}
