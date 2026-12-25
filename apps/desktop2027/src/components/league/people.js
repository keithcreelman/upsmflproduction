// What to call the owner of a past season. A copy with names says the name. A copy without them says which team that owner has now, or when they played.
// The numbers behind it are the same either way: a season belongs to whoever owned the team that year.
import {fname} from './season_model.js';
import {careers} from './history_model.js';
import {EN_DASH} from '../../format/index.js';
/** What a season says while the commissioner settles who owned the team. */
export const UNSETTLED_OWNER='Owner being confirmed';
const span=(a,b)=>a===b?String(a):a+EN_DASH+b,known=new WeakMap();
/** Map id -> {id, name, now, from, to, last, today, title, full}. full is different for every owner, so it can stand alone in a list. */
export function people(history){
 if(!known.has(history))known.set(history,new Map(careers(history).map(c=>{
  const {owner}=c,last=c.names.at(-1).label,today=owner.now?'Now '+fname(owner.now):'Former owner ('+span(c.from,c.to)+')',title=owner.name??(owner.now?fname(owner.now):last);
  return [owner.id,{...owner,from:c.from,to:c.to,last,today,title,full:owner.name??(owner.now?title+' today':last+', '+span(c.from,c.to))}];
 })));
 for(const o of history.owners)if(o.unsettled&&!known.get(history).has(o.id)){
  const rows=history.seasons.flatMap(s=>s.rows.filter(r=>r.owner===o.id).map(r=>({season:s.season,label:r.team??''}))),from=rows[0].season,to=rows.at(-1).season,last=rows.at(-1).label;
  known.get(history).set(o.id,{...o,name:UNSETTLED_OWNER,from,to,last,today:UNSETTLED_OWNER,title:last,full:last+', '+span(from,to)+', '+UNSETTLED_OWNER.toLowerCase()});
 }
 return known.get(history);
}
/** Whether this copy may show people's names. */
export const hasNames=history=>history.owners.every(o=>o.unsettled||Boolean(o.name));
