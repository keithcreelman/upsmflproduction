// Ages for a list of players, from MFL's birth dates. Asked for 80 at a time, one request after another, and only for the players a page needs.
import {liveRead,connected} from '../kit/act.js';
import {bioOf} from '../../data/player_stats.js';
import {leagueNow} from '../../live/league_clock.js';
const BATCH=80,AGAIN_MS=60000,known=new Map(),drafted=new Map(),queue=[],told=new Set();let busy=false,failed=false,quietUntil=0;
/** Whether this copy can ask MFL for birth dates at all. */
export const canAskAges=()=>connected();
/** His age today; null when MFL has no birth date; undefined while it hasn't been asked or read. */
export const ageOf=id=>known.get(id);
/** When and where the NFL drafted him, from the same answer: {year, words}; null when MFL doesn't say; undefined while it hasn't been read. */
export const draftOf=id=>drafted.get(id);
export const agesFailed=()=>failed;
async function run(){
 if(busy)return;busy=true;
 while(queue.length){
  const ids=queue.splice(0,BATCH),r=await liveRead('playerBios',{ids:ids.join(',')});
  if(r?.data?.players){failed=false;for(const id of ids){const row=r.data.players[id];const bio=row?bioOf(row,leagueNow()):null;known.set(id,bio?.age??null);drafted.set(id,bio?{year:bio.draftYear,words:bio.draft}:null);}}
  else{failed=true;quietUntil=Date.now()+AGAIN_MS;queue.length=0;}   // the page draws again when told, and would ask again at once: wait a minute
  for(const fn of [...told])if(fn()===false)told.delete(fn);
 }
 busy=false;
}
/** Asks for the ages that aren't here yet. news() runs after every answer until it returns false (its page is gone). */
export function askAges(ids,news){
 if(!connected()||Date.now()<quietUntil)return;
 told.add(news);const waiting=new Set(queue),more=ids.filter(id=>/^\d+$/.test(id)&&!known.has(id)&&!waiting.has(id));
 if(more.length){queue.push(...more);run();}
}
