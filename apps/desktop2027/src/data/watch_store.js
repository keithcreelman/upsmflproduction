// One owner's watchlist for one team, in this browser. `watchlist.<team>` is the list itself, in the owner's own order; `watchlist.<team>.details` holds
// the tags and notes beside it. Both are kept under the signed-in owner's name (src/core/whose.js), and nobody else is ever shown or sent either.
// An owner looking at another team, and a commissioner acting as one, has no watchlist there: nothing is shown and nothing can be changed.
import {store} from '../core/store.js';
import {ownPlace,whose} from '../core/whose.js';
import {etDay} from '../live/when.js';
import {leagueNow} from '../live/league_clock.js';
import {LEAGUE} from './league_now.js';
import {playerIndex} from './player_index.js';
import {readDetails,noDetail,factsOf,moveTo} from './watchlist_model.js';
import {researchChanged} from './research_event.js';

export const AWAY='Not available while acting as another franchise';
const today=()=>etDay(leagueNow()),factsFor=id=>{const i=LEAGUE?.rosters?playerIndex(LEAGUE):null;return factsOf(i?.byId.get(id),i?.season);};
const removed=new Map();   // tags and notes of a player just taken off, for this visit, so putting him back brings them back
export function watchlist(franchiseId){
 const at=name=>{const p=ownPlace(store);return {store:p.store,key:p.key('watchlist.'+franchiseId+name)};};
 const locked=()=>Boolean(whose())&&whose()!==franchiseId;
 const list=()=>{if(locked())return [];const p=at(''),v=p.store.get(p.key,[]);return Array.isArray(v)?[...new Set(v.filter(x=>typeof x==='string'))]:[];};
 const details=()=>{if(locked())return readDetails(null);const p=at('.details');return readDetails(p.store.get(p.key,null));};
 const keep=(ids,d)=>{if(locked())return false;if(ids){const p=at('');p.store.set(p.key,ids);}if(d){const p=at('.details');p.store.set(p.key,{v:1,own:d.own,players:d.players});}if(ids)researchChanged();return true;};
 const undoKey=id=>at('').key+' '+id;
 return {ids:()=>new Set(list()),list,details,has:id=>list().includes(id),get locked(){return locked();},get away(){return ownPlace(store).away;},
  detail:id=>details().players[id]??noDetail,
  /** Adds him at the end of the list, or takes him off. true when he is on it afterwards. */
  toggle(id){
   if(locked())return false;const ids=list(),d=details(),on=!ids.includes(id);
   if(on){d.players[id]=removed.get(undoKey(id))??{tags:[],note:'',added:today(),edited:today(),since:today(),then:factsFor(id)};removed.delete(undoKey(id));keep([...ids,id],d);}
   else{if(d.players[id])removed.set(undoKey(id),d.players[id]);delete d.players[id];keep(ids.filter(x=>x!==id),d);}
   return on;
  },
  /** His tags or note. */
  write(id,change){if(!list().includes(id))return false;const d=details(),was=d.players[id]??{...noDetail,since:today(),then:factsFor(id)};d.players[id]={...was,...change,edited:today()};return keep(null,d);},
  /** Someone starred before anything else was kept about him: what is known today is what later changes are told from. */
  begin(){const d=details(),ids=list().filter(id=>!d.players[id]?.then&&factsFor(id));if(!ids.length)return;for(const id of ids)d.players[id]={...(d.players[id]??noDetail),since:today(),then:factsFor(id)};keep(null,d);},
  move(id,place){return keep(moveTo(list(),id,place),null);},
  own(names){const d=details();d.own=names;for(const p of Object.values(d.players))p.tags=p.tags.filter(t=>/^(fa|era|draft|trade|waivers|monitor)$/.test(t)||names.includes(t));return keep(null,d);},
  put(ids,d){return keep(ids,d);},
  clear(){if(locked())return false;for(const name of ['','.details']){const p=at(name);p.store.remove(p.key);}removed.clear();researchChanged();return true;},
  today,factsFor};
}
