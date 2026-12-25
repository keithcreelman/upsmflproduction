// What to call the owner of a past season. A copy with names says the name. A copy without them says which team that owner has now, or when they played.
// The numbers behind it are the same either way: a season belongs to whoever owned the team that year.
import {fname} from './season_model.js';
import {careers} from './history_model.js';
import {EN_DASH} from '../../format/index.js';
const span=(a,b)=>a===b?String(a):a+EN_DASH+b,known=new WeakMap();
/** Map id -> {id, name, now, from, to, last, today, title, full}. full is different for every owner, so it can stand alone in a list. */
export function people(history){
 if(!known.has(history))known.set(history,new Map(careers(history).map(c=>{
  const {owner}=c,last=c.names.at(-1).label,today=owner.now?'Now '+fname(owner.now):(owner.joint?'Joint owners (':'Former owner (')+span(c.from,c.to)+')',title=owner.name??(owner.now?fname(owner.now):last);
  return [owner.id,{...owner,from:c.from,to:c.to,last,today,title,full:owner.name??(owner.now?title+' today':last+', '+span(c.from,c.to))}];
 })));
 return known.get(history);
}
/** Whether this copy may show people's names. */
export const hasNames=history=>history.owners.every(o=>Boolean(o.name));
