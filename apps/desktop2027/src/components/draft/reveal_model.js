// The Round 6 Order Reveal: what the show may say at each step. No page code, so the live event and the rehearsal can use the same rules.
/** order: the twelve teams, first pick first. open: how many are revealed, counted from the last pick. Nothing about a hidden spot leaves this function. */
export function revealAt(order,open){
 const size=order.length,shown=Math.min(Math.max(open,0),size),spots=Array.from({length:size},(_,i)=>{const pick=size-i;return i<shown?{pick,state:'shown',team:order[pick-1]}:{pick,state:i===shown?'next':'later',team:null};});
 // still to be placed, by team number: their order on the screen must not hint at the draw
 return {spots,shown,size,done:shown===size,next:shown<size?size-shown:null,left:order.slice(0,size-shown).sort()};
}
