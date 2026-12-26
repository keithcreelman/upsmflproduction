// Which team earned each pick of one round. A team's finish sets its place in the order, the same in Rounds 1 to 5. Twice the league's own draft didn't
// follow that order: 2015 Rounds 2 to 5 had places 3 and 4 the other way round, and 2018 Round 4 had only 11 picks. So the order is checked against the
// dated trades. Where they contradict it, another order counts only when it is the one order every trade fits. When several fit, nobody is named.
// When none fits, a trade is missing from the record: the finish still names the earner, and the pick is marked untraced.
import {trailOf} from '../../src/data/playoffs_picks.js';
export const pickRefs=(year,round,slot,earner)=>['f'+year+'-'+round+'-'+earner,'d'+year+'-'+round+'-'+String(slot).padStart(2,'0')];
function arrangements(list){return list.length<2?[list]:list.flatMap((x,i)=>arrangements([...list.slice(0,i),...list.slice(i+1)]).map(rest=>[x,...rest]));}
/** order: the 12 teams by finish, first pick first. picks: [{slot, usedBy}]. trades: every pick move, oldest first: [at, ref, from, to]. -> Map of slot to team, null where the record can't say. */
export function earnersOf({year,round,order,picks,trades}){
 const fits=(team,p)=>trailOf({earnedBy:team,refs:pickRefs(year,round,p.slot,team),usedBy:p.usedBy,trades})!==null,list=[...picks].sort((a,b)=>a.slot-b.slot);
 const usual=new Map(list.map(p=>[p.slot,order[p.slot-1]??null])),open=list.filter(p=>p.usedBy&&!fits(usual.get(p.slot),p));
 if(!open.length)return usual;
 const nobody=()=>new Map([...usual].map(([slot,team])=>[slot,open.some(p=>p.slot===slot)?null:team]));
 if(list.length<order.length){
  // Too few picks, numbered without a gap: the teams after the missing one moved up, still in order.
  if(list.length!==order.length-1||list.some((p,i)=>p.slot!==i+1))return nobody();
  const fit=order.map(gone=>order.filter(team=>team!==gone)).filter(teams=>list.every((p,i)=>!p.usedBy||fits(teams[i],p)));
  return fit.length===1?new Map(list.map((p,i)=>[p.slot,fit[0][i]])):nobody();
 }
 // More than six picks don't fit: too many orders to try, and too many gaps for one to prove anything. The finish stands and those picks are marked untraced.
 if(open.length>6)return usual;
 const teams=open.map(p=>usual.get(p.slot)),fit=arrangements(teams).filter(a=>a.every((team,i)=>fits(team,open[i])));
 // None fits: a trade is missing from the record, and the finish still says who earned the pick.
 return fit.length===0?usual:fit.length===1?new Map([...usual,...open.map((p,i)=>[p.slot,fit[0][i]])]):nobody();
}
