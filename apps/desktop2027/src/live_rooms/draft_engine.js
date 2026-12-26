// The draft board. Plain code: the order, MFL's selections and the draft-day trades go in; the board, the team on the clock and what may be taken come out.
// The draft moves on only when MFL shows a selection. There is no countdown and nothing picks for anyone: the room shows time passed, never time left.
import {rookieContract} from '../format/index.js';
import {ROUND_SIX_POSITIONS} from '../components/draft/draft_model.js';
export const ROUND_SIX_TEXT='Round 6 takes '+ROUND_SIX_POSITIONS.slice(0,-1).join(', ')+' and '+ROUND_SIX_POSITIONS.at(-1)+' only.';
export const slotName=(round,pick)=>round+'.'+String(pick).padStart(2,'0');
/**
 * order: [round, pick, franchise] as MFL has it when the draft opens, in order.
 * picks: [round, pick, franchise, player, at (seconds), byCommissioner]        trades: [at (seconds), team A, team B, A gave [...], B gave [...]]
 * A Round 6 pick can't be traded (league_context_v1 section A1). If MFL shows one that was, MFL's record still says who holds it, and the slot is flagged.
 * → {slots, current, made, next, clockFrom, trades, problems, taken}   current is null before the draft opens and after the last selection.
 */
export function readDraft({order,picks=[],trades=[],opensAt=null},now=Infinity){
 const problems=[],until=now/1000,odd=(what,why)=>problems.push(Object.freeze({what,why}));
 const slots=order.map(([round,pick,team],i)=>({index:i,round,pick,label:slotName(round,pick),original:team,holder:team,playerId:null,at:null,byCommissioner:false,owners:[team],sixTraded:false})),bySlot=new Map(slots.map(s=>[s.label,s]));
 const events=[...trades.map((t,i)=>({at:t[0],order:i,trade:t})),...picks.map((p,i)=>({at:p[4],order:trades.length+i,pick:p}))].filter(e=>e.at<=until).sort((a,b)=>a.at-b.at||a.order-b.order);
 const six=slots.filter(s=>s.round===6).map(s=>s.original);for(const f of new Set(six.filter((f,i)=>six.indexOf(f)!==i)))odd(f,'a team holds more than one Round 6 pick');
 const taken=new Map(),log=[];
 for(const e of events){
  if(e.trade){
   const [at,a,b,gaveA,gaveB]=e.trade;
   for(const [from,to,assets] of [[a,b,gaveA],[b,a,gaveB]])for(const ref of assets){
    if(/^[df]\d{4}-6-/.test(ref))odd(ref,'a Round 6 pick can’t be traded');
    const m=/^d\d{4}-(\d)-(\d\d)$/.exec(ref);if(!m)continue;const s=bySlot.get(m[1]+'.'+m[2]);
    if(!s){odd(ref,'a traded pick that isn’t in the order');continue;}
    if(s.playerId!==null)odd(ref,'a pick traded after it was used');
    else if(s.holder!==from)odd(ref,'a pick traded by a team that didn’t hold it');
    s.holder=to;s.owners.push(to);if(s.round===6)s.sixTraded=true;
   }
   log.push({at:at*1000,a,b,gaveA,gaveB});continue;
  }
  const [round,pick,team,playerId,at,byCommissioner]=e.pick,s=bySlot.get(slotName(round,pick)),up=slots.find(x=>x.playerId===null);
  if(!s){odd(e.pick,'a selection outside the order');continue;}
  if(s.playerId!==null){if(s.playerId!==playerId)odd(e.pick,'a second selection for the same pick');continue;}
  if(s!==up)odd(e.pick,'a selection out of turn');
  if(s.holder!==team)odd(e.pick,'a selection by a team that doesn’t hold the pick');
  if(taken.has(playerId))odd(e.pick,'a player selected twice');
  Object.assign(s,{playerId,at:at*1000,byCommissioner:!!byCommissioner,holder:team});taken.set(playerId,s);
 }
 const open=opensAt===null||now>=opensAt,left=slots.filter(s=>s.playerId===null),made=slots.filter(s=>s.playerId!==null),last=made.reduce((a,s)=>!a||s.at>a.at?s:a,null);
 return {slots,made,taken,trades:log.reverse(),problems,current:open&&left.length?left[0]:null,next:open?left.slice(1):left,done:left.length===0,last,clockFrom:open&&left.length?(last?.at??opensAt):null};
}
/** Whether a player can be taken with this pick. status is one of the approved words. facts: {pos, held, known} */
export function eligible(slot,{pos,takenBy=null,held=null}){
 if(takenBy)return {ok:false,status:'Selected',why:'Taken at '+takenBy.label+'.'};
 if(held)return {ok:false,status:'On a UPS roster',why:'This player is already on a UPS roster.'};
 if(slot&&slot.round===6){
  if(!pos)return {ok:false,status:'Not verified',why:'No position is listed, so Round 6 can’t accept this player.'};
  if(!ROUND_SIX_POSITIONS.includes(pos))return {ok:false,status:'Restricted',why:ROUND_SIX_TEXT};
 }
 return {ok:true,status:'Available',why:null};
}
/** What the league rule pays for this pick. A fact about the pick, not proof that MFL has written the contract. */
export const contractFor=slot=>rookieContract({round:slot.round,pick:slot.pick});
/** How many selections come before this team's next pick: 0 when it's on the clock, null when it has none left. */
export function untilNext(draft,team){
 const left=draft.current?[draft.current,...draft.next]:draft.next,i=left.findIndex(s=>s.holder===team);
 return i<0?null:{picks:i,slot:left[i]};
}
/** A read draft’s picks and trades, the newest first. MFL gives times to the second, so two picks can share one: then the later pick is the newer, and a trade came before the pick it was made for. */
export const newestFirst=({made,trades})=>[...trades.slice().reverse().map(t=>({at:t.at,t})),...made.slice().sort((a,b)=>a.index-b.index).map(s=>({at:s.at,s}))].map((x,i)=>[x,i]).sort(([a,i],[b,j])=>b.at-a.at||j-i).map(([x])=>x);
