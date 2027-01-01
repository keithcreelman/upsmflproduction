// H1 to H6, the six teams outside the playoff field: All-Play %, then points scored. The commissioner's ruling of December 10, 2026
// (DR-SEEDING-TIEBREAK-01). Overall record is not a step. Teams level on both have no rule, so the order is refused, not guessed.
const refuse=why=>{throw Error('Seeds snapshot refused: '+why);};
/** ids: the six; weekly: Map 'week|id' -> {team_score}, for all twelve teams. -> {order, steps: Map id -> the step that put it below the team above}. */
export function hawktuahOrder(ids,weekly,through){
 const all=[...new Set([...weekly.keys()].map(k=>k.split('|')[1]))],score=(w,id)=>weekly.get(w+'|'+id).team_score,weeks=Array.from({length:through},(_,i)=>i+1);
 const of=new Map(ids.map(id=>[id,{allPlay:weeks.reduce((n,w)=>n+all.reduce((m,o)=>o===id?m:m+(score(w,id)>score(w,o)?2:score(w,id)===score(w,o)?1:0),0),0),points:weeks.reduce((n,w)=>n+Math.round(score(w,id)*100),0)}]));
 const order=[...ids].sort((a,b)=>of.get(b).allPlay-of.get(a).allPlay||of.get(b).points-of.get(a).points),steps=new Map();
 order.forEach((id,i)=>{if(!i)return;const up=of.get(order[i-1]),me=of.get(id);if(up.allPlay===me.allPlay&&up.points===me.points)refuse('a tie no rule settles for H'+i+' and H'+(i+1));steps.set(id,up.allPlay===me.allPlay?'points_for':'all_play');});
 return {order,steps};
}
