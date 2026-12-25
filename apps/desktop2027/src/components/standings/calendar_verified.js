// The league calendar from recorded dates: a month at a time, with what is coming up beside it. A date nobody has set is said to be not set; it is never estimated.
import {h} from '../../lib/dom.js';
import {todayOr,nowOr} from '../../data/today.js';
import {easternTime} from '../../live_rooms/rules.js';
import {unsetDates} from '../../data/league_days.js';
import {TIERS} from '../../core/tier.js';
import {snapshotDateLabel,weekdayDateLabel,easternTimeLabel,etParts,DAYS} from '../../format/index.js';
export const EVENT_NAMES=Object.freeze({tagDeadline:'Tag and rookie extension deadline',rookieDraft:'Rookie Draft',expiredRookieAuction:'Expired Rookie Auction',cutDeadline:'Last cuts before the Free Agent Auction',freeAgentAuction:'Free Agent Auction',contractDeadline:'Contract deadline',mymDeadline:'Preseason MYM deadline',extensionDeadline:'Preseason extension deadline',tradeDeadline:'Trade deadline',playoffs1:'Playoffs, round 1 · Week 15 begins',playoffs2:'Playoffs, round 2 · Week 16 begins',finals:'Bracket finals · Week 17 begins'});
const RULES={expiredRookieAuction:'Around Memorial Day weekend',freeAgentAuction:'Usually the last weekend of July',contractDeadline:'Last Sunday before NFL Week 1',tradeDeadline:'Set on the MFL league calendar'};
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
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const iso=(y,m,d)=>new Date(Date.UTC(y,m,d)).toISOString().slice(0,10);
const SHORT={playoffs1:'Playoffs, round 1 · Week 15 begins',playoffs2:'Playoffs, round 2 · Week 16 begins',finals:'Bracket finals · Week 17 begins'};
/** Weeks of a month, Sunday first, each day with the events on it. A run of days (an auction) is on every one of them. */
export function monthGrid(rows,year,month){
 const lead=new Date(Date.UTC(year,month,1)).getUTCDay(),days=new Date(Date.UTC(year,month+1,0)).getUTCDate(),weeks=[];
 for(let at=1-lead;at<=days;at+=7)weeks.push(Array.from({length:7},(_,i)=>{const day=iso(year,month,at+i);return {day,number:Number(day.slice(8)),inside:at+i>=1&&at+i<=days,events:rows.filter(r=>r.start&&r.start<=day&&(r.end??r.start)>=day)};}));
 return weeks;
}
const chip=r=>r.basis==='rule'?h('span',{class:'state projected'},'Expected'):r.start?h('span',{class:'state actual'},'Set'):h('span',{class:'state not-verified'},'Not set');
const item=(r,when)=>h('li',null,h('span',{class:'cal-when'},when),h('div',null,h('b',null,EVENT_NAMES[r.key]),' ',chip(r),!r.start&&RULES[r.key]?h('small',{class:'muted'},RULES[r.key]):r.basis==='rule'?h('small',{class:'muted'},'By league rule. The commissioner has not confirmed it.'):null));
export function VerifiedCalendar(calendar,level='h3'){
 // the dates nobody has set are the same list Home and the header count, so a date with no row at all is named here too
 const {next,past}=calendarGroups(calendar),unset=unsetDates(calendar,todayOr(calendar.snapshotDate)).map(u=>({season:u.season,key:u.key,basis:'unset',start:null,end:null,time:null})),sub=level==='h2'?'h3':'h4',dated=calendar.rows.filter(r=>r.start);
 let [year,month]=(next[0]?.start??todayOr(calendar.snapshotDate)).split('-').map(Number);month--;
 const first=dated.reduce((a,r)=>r.start<a?r.start:a,'9999'),end=dated.reduce((a,r)=>(r.end??r.start)>a?(r.end??r.start):a,''),now=etParts(new Date()),today=now?iso(now.y,now.m-1,now.day):null;
 const title=h(level,{id:'cal-month','aria-live':'polite'}),grid=h('div',{class:'cal-grid',role:'region',tabindex:'0','aria-labelledby':'cal-month'});
 const step=(n,label,text)=>h('button',{type:'button',class:'ubtn sm','aria-label':label,on:{click:()=>{const d=new Date(Date.UTC(year,month+n,1));year=d.getUTCFullYear();month=d.getUTCMonth();draw();}}},text);
 const back=step(-1,'Previous month','‹'),forward=step(1,'Next month','›');
 function draw(){
  title.textContent=MONTHS[month]+' '+year;
  back.setAttribute('aria-disabled',String(iso(year,month,1)<=first));forward.setAttribute('aria-disabled',String(iso(year,month+1,1)>end));
  back.disabled=iso(year,month,1)<=first&&document.activeElement!==back;forward.disabled=iso(year,month+1,1)>end&&document.activeElement!==forward;
  grid.replaceChildren(h('table',{class:'cal-month'},h('caption',{class:'sr-only'},'League dates in '+MONTHS[month]+' '+year),h('thead',null,h('tr',null,DAYS.map(d=>h('th',{scope:'col'},d)))),
   h('tbody',null,monthGrid(dated,year,month).map(week=>h('tr',null,week.map(c=>h('td',{class:[c.inside?'':'cal-out',c.day===today?'cal-today':''].join(' ').trim()||null,'aria-current':c.day===today?'date':null},h('span',{class:'cal-day'},c.inside?c.number:MONTHS[Number(c.day.slice(5,7))-1].slice(0,3)+' '+c.number),
    c.events.map(r=>h('span',{class:'cal-event'+(r.basis==='rule'?' cal-expected':'')},SHORT[r.key]??EVENT_NAMES[r.key],r.time?h('small',null,easternTimeLabel(r.time)):null)))))))));
 }
 draw();
 return h('div',{class:'cal-verified',dataset:{tier:TIERS.verified.id}},
  h('div',{class:'cal-two'},h('div',null,h('div',{class:'cal-bar'},back,title,forward),grid,h('p',{class:'cal-legend muted cap'},h('span',{class:'cal-event'},'Set'),h('span',{class:'cal-event cal-expected'},'Expected by league rule'),h('span',null,'All times Eastern'))),
   h('aside',null,h(sub,null,'Coming up'),h('ul',{class:'cal-list'},next.map(r=>item(r,whenLabel(r))),unset.map(r=>item(r,'Not set for '+r.season))),
    past.length?h('details',null,h('summary',null,'Already happened this season'),h('ul',{class:'cal-list'},past.map(r=>h('li',null,h('span',{class:'cal-when'},whenLabel(r)),h('b',null,EVENT_NAMES[r.key]))))):null)),
  h('p',{class:'muted cap'},'Dates as of '+snapshotDateLabel(calendar.snapshotDate)+'.'));
}
