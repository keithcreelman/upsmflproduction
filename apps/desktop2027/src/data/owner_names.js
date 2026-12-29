// Owners' names, for a signed-in league member. No file of this site holds them: past_seasons.js knows an owner only as a number, and this site's own server
// gives the names to a signed-in league member (hosted-live/read_relay.js). They are put onto those numbers here, in memory, and dropped with the sign-in.
// Nobody signed in, no answer, or an answer that doesn't fit the seasons this copy has: no names at all, and every page reads as it did without them.
import {PAST_SEASONS} from './past_seasons.js';
let source=null,held=null,asking=null,done=false,tell=()=>{},merged=null;
const text=v=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=80&&!/[<>\x00-\x1f\x7f]/.test(v);
/** The server's answer as Map id -> {name, search}, or null. It has to name every owner this copy has, once each, with exactly the seasons this copy gives them. */
export function readOwnerNames(r,history=PAST_SEASONS){
 const b=r?.status===200?r.body:null;if(b?.version!==1||b.through!==history.through||b.season!==history.season||!Array.isArray(b.owners)||b.owners.length!==history.owners.length)return null;
 const own=new Map(history.owners.map(o=>[o.id,[]])),out=new Map();for(const s of history.seasons)for(const t of s.rows)own.get(t.owner)?.push(s.season+'|'+t.id);
 for(const o of b.owners){
  if(!own.has(o?.id)||out.has(o.id)||!text(o.name)||!Array.isArray(o.search)||!o.search.length||!o.search.every(text)||!Array.isArray(o.seasons))return null;
  if(o.seasons.map(s=>Array.isArray(s)?s.join('|'):'').sort().join()!==own.get(o.id).sort().join())return null;
  out.set(o.id,{name:o.name,search:o.search});
 }
 return new Set([...out.values()].map(o=>o.name)).size===out.size?out:null;
}
/** f() -> Promise of {status, body}, or null in a copy that can't ask. onChange: told when names arrive or go. */
export function useOwnerNames(f,onChange=()=>{}){source=f;tell=onChange;forgetOwnerNames();}
/** Asks once for this sign-in. A server that has none isn't asked again; one that didn't answer is, the next time the page asks. */
export async function askOwnerNames(){
 if(!source||held||asking||done)return;const mine=asking={};let r=null;try{r=await source();}catch{/* no names */}
 if(mine!==asking)return;asking=null;   // signed out meanwhile: whatever came back is dropped
 if(r?.status===404||r?.status===200)done=true;held=readOwnerNames(r);if(held)tell();
}
/** Signed out, or somebody else: the names go now, and an answer still on its way is thrown away. -> whether there were any. */
export function forgetOwnerNames(){const had=held!==null;held=null;asking=null;done=false;merged=null;return had;}
/** The name of whoever had a franchise in one past season, by that season's own record; null while no names are held. */
export function ownerNameThen(season,id){const o=held&&PAST_SEASONS.seasons.find(s=>s.season===season)?.rows.find(r=>r.id===id)?.owner;return o?held.get(o)?.name??null:null;}
/** Past seasons with the names on them while they are held, else exactly what was given. The same object every time, until the names change. */
export function withOwnerNames(history=PAST_SEASONS){
 if(!held||history!==PAST_SEASONS)return history;
 return merged??=Object.freeze({...history,owners:history.owners.map(o=>Object.freeze({...o,...held.get(o.id)}))});
}
