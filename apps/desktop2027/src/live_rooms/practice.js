// Practice bids inside the 2026 replay. Nothing here reaches MFL: it is a small stand-in for MFL's auction that runs in the page.
// The other teams bid as far as they really went in 2026, no further: a team's most is the highest price it held or pushed to. Your practice bid is played
// against that under the same proxy rules. Players you haven't touched keep their recorded history exactly.
import {inOrder} from './auction_engine.js';
import {AUCTION_RULES} from './rules.js';
import {createDesk} from './requests.js';
import {eligible,slotName} from './draft_engine.js';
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
/**
 * The draft with this team's practice picks in it. mine: Map of pick label → {playerId, at (seconds)}. If another team took that player later in 2026, it gets the
 * player you passed on, so the rest of the draft can go on. A 2026 trade that needs a pick you used, or one its team no longer has, doesn't happen.
 */
export function withPracticePicks({order,picks,trades},mine){
 if(!mine.size)return {picks,trades,swapped:new Map()};
 const out=picks.map(p=>[...p]),swapped=new Map(),label=p=>slotName(p[0],p[1]);
 for(const slot of out){
  const mineNow=mine.get(label(slot));if(!mineNow)continue;
  const other=out.find(p=>p[3]===mineNow.playerId&&p!==slot);if(other){other[3]=slot[3];swapped.set(label(other),slot[3]);}
  slot[3]=mineNow.playerId;slot[4]=mineNow.at;slot[5]=false;
 }
 const holder=new Map(order.map(([round,pick,team])=>[slotName(round,pick),team])),used=new Set(),kept=[];
 const events=[...out.map((pick,i)=>({at:pick[4],order:i,pick})),...trades.map((trade,i)=>({at:trade[0],order:out.length+i,trade}))].sort((a,b)=>a.at-b.at||a.order-b.order);
 for(const {pick,trade} of events){
  if(pick){pick[2]=holder.get(label(pick));used.add(label(pick));continue;}
  const [,a,b,gaveA,gaveB]=trade,sides=[[a,b,gaveA],[b,a,gaveB]].map(([from,to,list])=>[from,to,list.map(ref=>/^d\d{4}-(\d)-(\d\d)$/.exec(ref)).filter(Boolean).map(m=>m[1]+'.'+m[2])]);
  if(!sides.every(([from,,list])=>list.every(l=>holder.get(l)===from&&!used.has(l))))continue;
  for(const [,to,list] of sides)for(const l of list)holder.set(l,to);kept.push(trade);
 }
 return {picks:out,trades:kept,swapped};
}
/** The picks practice changed, by label: yours, a team that got the player you passed on, and a pick whose holder differs because a trade didn't happen.
 *  draft and real: the board with and without practice, at the same moment. */
export function practiceSlots(draft,real,{mine,swapped}){
 return new Set(draft.slots.filter((s,i)=>s.playerId!==real.slots[i].playerId||s.holder!==real.slots[i].holder||s.playerId!==null&&(mine.has(s.label)||swapped.has(s.label))).map(s=>s.label));
}
/** Whether the stand-in can go on after this practice pick: a Round 6 team can't be handed a player Round 6 doesn't accept. Returns the reason, or null. */
export function practicePickWhy(draft,mine,label,playerId,who){
 const at=draft.picks.find(p=>slotName(p[0],p[1])===label)?.[4]??null,next=withPracticePicks(draft,new Map([...mine,[label,{playerId,at}]]));
 return next.picks.every(p=>!next.swapped.has(slotName(p[0],p[1]))||eligible({round:p[0]},{pos:who.get(p[3])?.pos??null}).ok)?null:'In this practice, a Round 6 team needs him. Pick someone else.';
}
/** What can go wrong, to see how the room answers. */
export const ANSWERS=Object.freeze([['normal','MFL answers'],['silent','It goes through, but MFL doesn’t answer'],['lost','It never arrives, and MFL doesn’t answer'],['stuck','It gets stuck on the way'],['refused','MFL says no']]);
/**
 * The same desk a live bid would use, pointed at the stand-in. world: {bids: [], answer(): one of ANSWERS, now(): ms, check(request)}.
 * A stuck one never ends until it is stopped. After a silent answer the next check of MFL finds the truth, as it would live.
 */
export function practiceDesk(world){
 const silent=new Set();
 return createDesk({now:world.now,...(world.real?{real:world.real}:{}),check:world.check,sendMs:world.sendMs??1500,
  send:(r,{signal})=>{
   const how=world.answer();if(how==='refused')return {refused:true,why:'MFL didn’t accept it.'};
   if(how==='stuck')return new Promise((_,end)=>signal.addEventListener('abort',()=>end(Error('stopped'))));
   if(how!=='normal')silent.add(r.id);
   if(how!=='lost'){r.placed=true;world.place(r);}
   return {ok:true};
  },
  readBack:r=>{if(silent.delete(r.id))return {state:'unknown'};return r.placed?{state:'made',status:world.statusOf?.(r)??null}:{state:'not_made'};}});
}
