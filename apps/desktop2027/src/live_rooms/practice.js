// Practice bids inside the 2026 replay. Nothing here reaches MFL: it is a small stand-in for MFL's auction that runs in the page.
// The other teams bid as far as they really went in 2026, no further: a team's most is the highest price it held or pushed to. Your practice bid is played
// against that under the same proxy rules. Players you haven't touched keep their recorded history exactly.
import {inOrder} from './auction_engine.js';
import {AUCTION_RULES} from './rules.js';
import {createDesk} from './requests.js';
/** What each team was willing to pay on one player, read from the record: [{at, team, max}]. A lead's most is the highest price it was held at, or one step under
 *  the price that took the lead away. A winner's own maximum is never known: only what it paid. */
export function willing(rows,step=AUCTION_RULES.faa.increment){
 const out=[];let spell=null;
 for(const [at,kind,team,,amount,pushedBy] of rows){
  if(kind==='W')continue;
  if(kind==='N'&&spell)spell=null;
  if(!spell||spell.team!==team){if(spell)spell.max=Math.max(spell.max,amount-step);spell={at,team,max:amount,nominated:kind==='N'};out.push(spell);continue;}
  spell.max=Math.max(spell.max,amount);if(pushedBy)out.push({at,team:pushedBy,max:amount,pushed:true});
 }
 return out.sort((a,b)=>a.at-b.at);
}
/** Plays bids against each other the way MFL does: the leader pays just enough to stay ahead, an equal bid doesn't take the lead, and only a new leader restarts the clock. */
export function playOut(inputs,{playerId,event,until}){
 const {clock,increment,opening}=AUCTION_RULES[event.id],rows=[];let lead=null,price=0,most=0,since=null;
 const close=()=>since+clock/1000;
 for(const b of inputs){
  if(b.at>until)break;
  if(lead!==null&&b.at>=close())break;
  if(lead===null){lead=b.team;price=opening;most=Math.max(opening,b.max);since=b.at;rows.push([b.at,'N',lead,playerId,price,null]);continue;}
  if(b.team===lead){most=Math.max(most,b.max);continue;}
  if(b.max>most){price=Math.min(b.max,most+increment);lead=b.team;most=b.max;since=b.at;rows.push([b.at,'B',lead,playerId,price,null]);}
  else if(b.max>price){price=b.max;rows.push([b.at,'B',lead,playerId,price,b.team]);}
 }
 if(lead!==null&&close()<=until)rows.push([close(),'W',lead,playerId,price,null]);
 return {rows,leader:lead,price,most,closes:lead===null?null:close()};
}
/**
 * The records with this team's practice bids played in. bids: [{at (seconds), playerId, max}] in the order they were made.
 * A player with a practice bid is replayed from the start: your own real 2026 bids on him after your first practice bid are left out.
 */
export function withPractice(records,{team,bids,event,now}){
 if(!bids.length)return {records:inOrder(records).filter(r=>r[0]*1000<=now),touched:new Set(),mine:new Map()};
 const touched=new Set(bids.map(b=>b.playerId)),all=inOrder(records),until=now/1000,rows=all.filter(r=>!touched.has(r[3])&&r[0]<=until),mine=new Map();
 for(const id of touched){
  const own=bids.filter(b=>b.playerId===id),first=own[0].at,recorded=willing(all.filter(r=>r[3]===id)).filter(b=>b.team!==team||b.at<first);
  const inputs=[...recorded,...own.map(b=>({at:b.at,team,max:b.max}))].sort((a,b)=>a.at-b.at),out=playOut(inputs,{playerId:id,event,until});
  rows.push(...out.rows);const placed=own.filter(b=>b.at<=until);
  if(placed.length)mine.set(id,{max:Math.max(...placed.map(b=>b.max)),leading:out.leader===team&&!out.rows.some(r=>r[1]==='W')});
 }
 return {records:inOrder(rows),touched,mine};
}
/** What can go wrong, to see how the room answers. */
export const ANSWERS=Object.freeze([['normal','MFL answers'],['silent','It goes through, but MFL doesn’t answer'],['lost','It never arrives, and MFL doesn’t answer'],['refused','MFL says no']]);
/**
 * The same desk a live bid would use, pointed at the stand-in. world: {bids: [], answer(): one of ANSWERS, now(): ms, check(request)}.
 * After a silent answer the next check of MFL finds the truth, as it would live.
 */
export function practiceDesk(world){
 const silent=new Set();
 return createDesk({now:world.now,check:world.check,
  send:r=>{
   const how=world.answer();if(how==='refused')return {refused:true,why:'MFL didn’t accept it.'};
   if(how!=='normal')silent.add(r.id);
   if(how!=='lost'){r.placed=true;world.place(r);}
   return {ok:true};
  },
  readBack:r=>{if(silent.delete(r.id))return {state:'unknown'};return r.placed?{state:'made',status:world.statusOf?.(r)??null}:{state:'not_made'};}});
}
