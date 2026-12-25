// The league calendar's recorded dates, and the words for them. A date nobody has set is said to be not set; it is never estimated. The page is league/calendar.js.
import {todayOr,nowOr} from '../../data/today.js';
import {easternTime} from '../../live_rooms/rules.js';
import {weekdayDateLabel,easternTimeLabel} from '../../format/index.js';
export const EVENT_NAMES=Object.freeze({tagDeadline:'Tag and rookie extension deadline',orderReveal:'Round 6 Order Reveal',rookieDraft:'Rookie Draft',expiredRookieAuction:'Expired Rookie Auction',cutDeadline:'Last cuts before the Free Agent Auction',freeAgentAuction:'Free Agent Auction',contractDeadline:'Contract deadline',mymDeadline:'Preseason MYM deadline',extensionDeadline:'Preseason extension deadline',tradeDeadline:'Trade deadline',playoffs1:'Playoffs, round 1 · Week 15 begins',playoffs2:'Semifinals and 5th-place games · Week 16 begins',finals:'Finals and 3rd-place games · Week 17 begins'});
export function whenLabel(r){
 if(!r.start)return 'Not set';
 return r.end?weekdayDateLabel(r.start)+' to '+weekdayDateLabel(r.end):weekdayDateLabel(r.start)+(r.time?' · '+easternTimeLabel(r.time):'');
}
const CLOSES=new Set(['tagDeadline','cutDeadline','contractDeadline','mymDeadline','extensionDeadline','tradeDeadline']);
/** Compared with today on the connected site, and with the copy's own date everywhere else. A deadline with a known hour is over at that hour; without one, once its day is. */
export function calendarGroups({snapshotDate,rows}){
 const today=todayOr(snapshotDate),now=nowOr(easternTime(snapshotDate)),over=r=>(r.end??r.start)<today||CLOSES.has(r.key)&&r.time&&r.start===today&&now>=easternTime(r.start,r.time);
 return {next:rows.filter(r=>r.start&&!over(r)),unset:rows.filter(r=>!r.start),past:rows.filter(r=>r.start&&over(r)).reverse()};
}
export function nextLeagueDate(calendar){const r=calendar&&calendarGroups(calendar).next[0];return r?EVENT_NAMES[r.key]+' · '+whenLabel(r):null;}
const iso=(y,m,d)=>new Date(Date.UTC(y,m,d)).toISOString().slice(0,10);
/** Weeks of a month, Sunday first, each day with the events on it. A run of days (an auction) is on every one of them. */
export function monthGrid(rows,year,month){
 const lead=new Date(Date.UTC(year,month,1)).getUTCDay(),days=new Date(Date.UTC(year,month+1,0)).getUTCDate(),weeks=[];
 for(let at=1-lead;at<=days;at+=7)weeks.push(Array.from({length:7},(_,i)=>{const day=iso(year,month,at+i);return {day,number:Number(day.slice(8)),inside:at+i>=1&&at+i<=days,events:rows.filter(r=>r.start&&r.start<=day&&(r.end??r.start)>=day)};}));
 return weeks;
}
