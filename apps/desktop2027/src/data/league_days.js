// The league's dates as rows: the calendar's own, and the moment the league set for each offseason to open (OPENINGS in cap_season.js, the only place that
// date is written). Opening the offseason opens no kind of move by itself, so nothing here says that tags, extensions or anything else is open.
import {OPENINGS} from './cap_season.js';
import {weekOneDay} from './cap_cut.js';
import {snapshotDateLabel} from '../format/index.js';
import {EVENT_NAMES,calendarGroups,whenLabel} from '../components/standings/calendar_verified.js';
export const OPENS='offseasonOpens';
/** One row for each offseason opening the league has set, in the calendar's own form. */
export const openings=calendar=>Object.entries(OPENINGS).filter(([y])=>calendar.rows.some(r=>r.season===Number(y))).map(([y,o])=>({season:Number(y),key:OPENS,basis:'set',start:o.day,end:null,time:o.time}));
/** The calendar with those rows in it. A calendar that already carries them is left alone. */
export const withOpenings=calendar=>!calendar||calendar.rows.some(r=>r.key===OPENS)?calendar:{...calendar,rows:[...calendar.rows,...openings(calendar)]};
export const dayName=r=>r.key===OPENS?r.season+' offseason opens':EVENT_NAMES[r.key];
/** What is still to come, soonest first, and what has no date: {next, unset}. */
export function daysAhead(calendar){const {next,unset}=calendarGroups(withOpenings(calendar));return {next:[...next].sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0),unset};}
export const dayLine=r=>dayName(r)+' · '+whenLabel(r);
// ---------- can the calendar be trusted for a check, and what is still missing from it ----------
const DAY_MS=86400000,between=(from,to)=>Math.round((Date.parse(to)-Date.parse(from))/DAY_MS);
/** How many days old the league copy or its calendar may be before no check is made from it. A display safeguard, not a league rule. */
export const OLDEST_COPY_DAYS=7;
export const tooOld=(day,today)=>!day||between(day,today)>OLDEST_COPY_DAYS;
/** Why the calendar can't say what applies today, or null when it can: it has to be recent, and it has to reach today. */
export function calendarGap(calendar,today){
 if(!calendar)return 'The league calendar isn’t available.';
 const last=calendar.rows.reduce((a,r)=>r.start&&(r.end??r.start)>a?r.end??r.start:a,'');
 return last<today?(last?'The league calendar here ends '+snapshotDateLabel(last)+'.':'The league calendar here has no dates.'):tooOld(calendar.snapshotDate,today)?'The league calendar here was read '+snapshotDateLabel(calendar.snapshotDate)+', too long ago to check from.':null;
}
/** The dates the league needs every year, in the order the year runs. */
export const YEAR_ORDER=Object.freeze(['tagDeadline','rookieDraft','expiredRookieAuction','cutDeadline','freeAgentAuction','contractDeadline','mymDeadline','extensionDeadline','tradeDeadline']);
/** Dates still ahead that nobody has set: [{season, key, due}]. A key with no row at all counts as not set. due: the date before it in the league's year has come,
 *  so it could be any day now and "nothing soon" can't be said; until then it can't be next. */
/** The Thursday a season's week starts on. */
const thursday=(season,week)=>{const one=weekOneDay(season);return new Date(Date.parse(one)+((11-new Date(one+'T00:00:00Z').getUTCDay())%7+7*(week-1))*DAY_MS).toISOString().slice(0,10);};
/** Has this date passed by league rule, set or not? Rosters and contracts are settled before Week 1; preseason mid-year deals close as Week 3 starts and preseason
 *  extensions as Week 5 starts (league_context_v1.md, "MYM + extension deadline timing"). */
const passed=(s,key,today)=>today>s+'-12-31'||(key==='mymDeadline'?thursday(s,3)<today:key==='extensionDeadline'?thursday(s,5)<today:key!=='tradeDeadline'&&weekOneDay(s)<=today);
export function unsetDates(calendar,today){
 const row=(s,k)=>calendar.rows.find(r=>r.season===s&&r.key===k&&r.start)??null,out=[];
 for(const s of [...new Set(calendar.rows.map(r=>r.season))].sort())YEAR_ORDER.forEach((key,i)=>{
  if(passed(s,key,today))return;
  if(row(s,key)||[...YEAR_ORDER.slice(i+1),'playoffs1','finals'].some(k=>row(s,k)?.start<=today))return;
  const before=YEAR_ORDER.slice(0,i).reverse().map(k=>row(s,k)).find(Boolean);out.push({season:s,key,due:before?before.start<=today:today>=s+'-01-01'});
 });
 return out;
}
/** The same dates as calendar rows, so the calendar names exactly the ones Home and the header count. */
export const unsetRows=(calendar,today)=>unsetDates(calendar,today).map(u=>({season:u.season,key:u.key,basis:'unset',start:null,end:null,time:null}));
/** When a deadline falls, in words that say so when its hour isn't set. Tags close at midnight Eastern at the end of the day (league_context_v1.md, tag deadline). */
export const deadlineWhen=r=>whenLabel(r)+(r.time?'':r.key==='tagDeadline'?' · closes at midnight ET, the end of that day':' · the time isn’t set');
