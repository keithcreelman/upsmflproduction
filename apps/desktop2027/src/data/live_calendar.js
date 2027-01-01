// The league's own dates as the league server gives them now, laid over the saved calendar on the connected site. The trade deadline is MFL's own trade lock
// (the first "No Trades Allowed" event still ahead on MFL's calendar) and nothing else: when MFL has none for a season, that season's row says it isn't set.
// An answer that can't be used changes nothing, and the saved calendar keeps its own date, so an old one can be told from a fresh one.
import {etDay} from '../live/when.js';
import {leagueNow} from '../live/league_clock.js';
const DAY=/^\d{4}-\d\d-\d\d$/,CLOCK=/^\d\d:\d\d$/,AGAIN_MS=60*60000;
const KEYS=Object.freeze({ups_tag_deadline:'tagDeadline',ups_rookie_draft:'rookieDraft',ups_expired_rookie_auction_start:'expiredRookieAuction',ups_last_day_for_cuts:'cutDeadline',ups_fa_auction_start:'freeAgentAuction',
 ups_contract_deadline:'contractDeadline',preseason_mymdeadline:'mymDeadline',preseason_extensiondeadline:'extensionDeadline'});
/** "6:00 AM ET" in the server's own description, as "06:00". null when it names no hour. */
export function hourIn(text){const m=/\b(\d{1,2}):(\d\d) ([AP])M ET\b/.exec(text??'');return m?String(Number(m[1])%12+(m[3]==='P'?12:0)).padStart(2,'0')+':'+m[2]:null;}
const usable=(body,season)=>body?.ok===true&&String(body.season)===String(season)&&Array.isArray(body.events)&&body.events.some(e=>KEYS[e?.event]&&DAY.test(e.date??''));
/** The trade lock as a row: a row with its day and time, a row with no date when MFL has no such event, or null when the answer can't say. */
export function tradeRow(lock,season){
 const row=(start,time)=>({season,key:'tradeDeadline',basis:start?'set':'unset',start,end:null,time});
 if(['upcoming','closed'].includes(lock?.state)&&DAY.test(lock.date_et??''))return row(lock.date_et,CLOCK.test(lock.time_et??'')?lock.time_et:null);
 return lock?.state==='none'&&lock.reason==='no_trade_event_on_mfl_calendar'?row(null,null):null;
}
/** calendar with one season's answer laid over it. What MFL's log recorded (an auction's real days, the draft) is never replaced. */
export function laidOver(calendar,body,season){
 if(!usable(body,season))return calendar;
 const rows=[...calendar.rows],put=r=>{const at=rows.findIndex(x=>x.season===season&&x.key===r.key);if(at<0)rows.push(r);else if(rows[at].basis!=='recorded')rows[at]=r;};
 for(const e of body.events){const key=KEYS[e?.event];if(!key||!DAY.test(e.date??''))continue;const old=rows.find(x=>x.season===season&&x.key===key);put({season,key,basis:'set',start:e.date,end:null,time:hourIn(e.description)??(old?.start===e.date?old.time??null:null)});}
 const trade=tradeRow(body.trade_lock,season);if(trade)put(trade);
 return {...calendar,rows:rows.map((r,i)=>[r,i]).sort(([a,i],[b,j])=>a.season-b.season||(a.start&&b.start?a.start<b.start?-1:a.start>b.start?1:i-j:a.start?-1:b.start?1:i-j)).map(([r])=>r)};
}
/** Dates the league had set that are different now: [{season, key, was, wasTime, start, time}]. One set for the first time, or confirmed on its expected day, hasn't moved. */
export const movedDates=(before,now)=>now.flatMap(r=>{const old=before.find(x=>x.season===r.season&&x.key===r.key);return old?.start&&old.basis!=='rule'&&r.start&&(old.start!==r.start||old.time&&r.time&&old.time!==r.time)?[{season:r.season,key:r.key,was:old.start,wasTime:old.time??null,start:r.start,time:r.time??null}]:[];});
/** read(season) → Promise of the league calendar's answer, or null when this copy can't ask. onNew() after an answer that can be used. */
export function createLiveCalendar({read=null,onNew=()=>{},now=leagueNow}){
 const answers=new Map();let asked=-Infinity;
 return {
  /** The snapshot with the newest dates. The calendar is as fresh as its older answer, and only when both seasons were read. */
  on(snapshot){
   if(!snapshot?.calendar||!answers.size)return snapshot;const seasons=[snapshot.season,snapshot.season+1];let calendar=snapshot.calendar;
   for(const s of seasons){const a=answers.get(s);if(a)calendar=laidOver(calendar,a.body,s);}
   if(seasons.every(s=>answers.has(s))){const readAt=Math.min(...seasons.map(s=>answers.get(s).readAt));calendar={...calendar,snapshotDate:etDay(readAt),readAt,moved:movedDates(snapshot.calendar.rows,calendar.rows),movedSince:snapshot.calendar.snapshotDate};}
   return {...snapshot,calendar};
  },
  /** Asks for this season and the next, at most once an hour. */
  async ask(season){
   if(!read||now()-asked<AGAIN_MS)return false;asked=now();
   const got=await Promise.all([season,season+1].map(async s=>{let body=null;try{body=await read(s);}catch{/* the saved dates stay */}if(!usable(body,s))return false;answers.set(s,{body,readAt:now()});return true;}));
   if(got.some(Boolean))onNew();return got.every(Boolean);
  }};
}
