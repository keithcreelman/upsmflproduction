// A tag that is chosen but not locked. It is this owner's own, on this device, and nobody else's page can show it or count it. The league doesn't have it yet, so
// nothing locks by itself at the deadline: every screen that shows a choice says so. One for each side. Pure apart from the store it is given.
import {placeFor} from '../core/whose.js';
export const SIDES=Object.freeze(['offense','defense']);
const good=v=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(SIDES.filter(s=>/^\d+$/.test(v[s]?.id??'')).map(s=>[s,{id:v[s].id,at:Number.isFinite(v[s].at)?v[s].at:null}])):{};
/** What is chosen by one owner for one team and season. rows: the players that team can tag now; a choice that isn't among them any more is dropped and said. */
export function tagChoices(store,franchiseId,season,now=Date.now){
 const place=placeFor(store,franchiseId),key=place.key('plan.'+franchiseId+'.tags-'+season),read=()=>good(place.store.get(key,null)),write=v=>place.store.set(key,v);
 return {kept:!place.away,
  get:read,
  /** Puts one player on his side. -> the id that was there before, or null. */
  choose(side,id){if(!SIDES.includes(side))return null;const v=read(),had=v[side]?.id??null;v[side]={id:String(id),at:now()};write(v);return had===String(id)?null:had;},
  clear(side){const v=read();delete v[side];write(v);},
  /** -> {chosen: {side: row}, dropped: [id]}. Takes out a choice for a player who can't be tagged by this team any more. unsure: rows the league can't judge today; a choice of one is kept and not counted. */
  settle(rows,unsure=[]){
   const v=read(),chosen={},dropped=[];
   for(const s of SIDES){if(!v[s])continue;const row=rows.find(r=>r.id===v[s].id&&r.tag?.side===s);if(row)chosen[s]=row;else if(!unsure.some(r=>r.id===v[s].id)){dropped.push(v[s].id);delete v[s];}}
   if(dropped.length)write(v);return {chosen,dropped};
  }};
}
