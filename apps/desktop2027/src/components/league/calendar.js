// League › Calendar: the league's month, the same month from one owner's side, and a year at a time. Every date is a recorded one:
// the league's own calendar, a game MFL has paired, or a move MFL recorded. A date nobody has set says so; nothing here estimates one.
import {h} from '../../lib/dom.js';
import {todayOr} from '../../data/today.js';
import {TIERS} from '../../core/tier.js';
import {openDialog} from '../dialog/dialog.js';
import {snapshotDateLabel,weekdayDateLabel,easternTimeLabel,etParts,timeLabel,DAYS} from '../../format/index.js';
import {EVENT_NAMES,calendarGroups,monthGrid,whenLabel} from '../standings/calendar_verified.js';
import {allGames,has,otherTeam,isFinal,bracketGame,resultOf,fname} from './season_model.js';
import {moveTitle,seenBy} from '../standings/transactions_verified.js';
import {Mark,Panel} from './parts.js';
export const CALENDAR_VIEWS=Object.freeze(['My Calendar','League Calendar','Year Overview']);
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'],pad=n=>String(n).padStart(2,'0'),iso=(y,m,d)=>new Date(Date.UTC(y,m,d)).toISOString().slice(0,10);
const WEEK_OF={playoffs1:1,playoffs2:2,finals:3},HOURS_48=48*36e5;
const SOURCE={tagDeadline:'League calendar',rookieDraft:'League calendar',playoffs1:'League calendar and MFL’s bracket',playoffs2:'League calendar and MFL’s bracket',finals:'League calendar and MFL’s bracket'};
const LONG={playoffs1:'Round 1 begins (Week 15)',playoffs2:'Semifinals and the 5th-place games (Week 16)',finals:'Finals and 3rd-place games (Week 17)'};
const clock=r=>Date.UTC(...r.start.split('-').map((n,i)=>i===1?n-1:Number(n)),...(r.time??'0:0').split(':').map(Number));
/** Where a date comes from, in a few words. The cut deadline is named as 48 hours before the auction only when the two recorded times say so. */
export function dateSource(r,rows){
 if(r.key==='cutDeadline'){const faa=rows.find(x=>x.key==='freeAgentAuction'&&x.season===r.season);if(r.time&&faa?.time&&clock(faa)-clock(r)===HOURS_48)return '48 hours before the Free Agent Auction';}
 return r.basis==='rule'?'By league rule; the commissioner hasn’t confirmed it':r.basis==='recorded'?'As MFL recorded it':SOURCE[r.key]??'League calendar';
}
const chip=r=>!r.start?Mark('notSet','Not configured'):r.basis==='rule'?Mark('provisional'):Mark('official');
const dayOf=seconds=>{const p=etParts(new Date(seconds*1000));return iso(p.y,p.m-1,p.day);};
/** The moments blind bids ran, one for each day and time, from the winning bids MFL recorded. */
export const bidRuns=s=>[...new Set((s.transactions?.rows??[]).filter(r=>r.kind==='blindBid').map(r=>r.at))].map(at=>({start:dayOf(at),clock:timeLabel(at*1000),name:'Blind bids ran',kind:'done'}));
/** One owner's side of the calendar: games already paired for the weeks the calendar dates, and the moves MFL recorded for that team. */
export function ownEvents(s,me){
 const starts=new Map(s.calendar.rows.filter(r=>r.season===s.season&&WEEK_OF[r.key]&&r.start).map(r=>[s.throughWeek+WEEK_OF[r.key],r.start])),games=s.postseason?[...starts].flatMap(([week,start])=>allGames(s).filter(g=>g.week===week&&has(g,me)).map(g=>{const other=otherTeam(g,me),found=bracketGame(s,week,me,other),result=resultOf(g,me);return {start,week,kind:isFinal(s,week)?'done':'mine',name:(result?{W:'Beat ',L:'Lost to ',T:'Tied '}[result]:'You play ')+fname(other),note:(found?.name??'Week '+week)+' · Week '+week,href:'game-day'};})):[];
 const moves=(s.transactions?.rows??[]).filter(r=>r.kind!=='commissioner'&&(r.franchiseId===me||r.partnerId===me)).map(r=>({start:dayOf(r.at),clock:timeLabel(r.at*1000),kind:'done',name:moveTitle(seenBy(r,me)),href:'league/transactions'}));
 return {games,moves};
}
const event=(r,short=false)=>({start:r.start,end:r.end,clock:r.time?easternTimeLabel(r.time):null,kind:r.basis==='rule'?'expected':'set',name:short?EVENT_NAMES[r.key].replace(' and rookie extension deadline',' deadline').replace('Last cuts before the Free Agent Auction','Last cuts'):LONG[r.key]??EVENT_NAMES[r.key]});
const CLASS={expected:' cal-expected',mine:' cal-mine',done:' cal-done',set:''};
const item=(when,name,mark,note)=>h('li',null,h('span',{class:'cal-when'},when),h('div',null,h('b',null,name),' ',mark,note?h('small',{class:'muted'},note):null));

function subscribeHelp(opener){
 const ways=[['Apple Calendar','File, then New Calendar Subscription, on a Mac. On an iPhone: Settings, Calendar, Accounts, Add Subscribed Calendar.'],['Google Calendar','On the web: Other calendars, then From URL.'],['Outlook','Add calendar, then Subscribe from web.']];
 openDialog({title:'Subscribe to the UPS calendar',returnFocus:opener,size:'large',body:[h('p',null,h('b',null,'Not available yet.'),' The league feed has no address yet, so there is nothing to paste into your calendar app. Nothing has been turned on.'),h('p',null,'Once it’s published, one address will work in all three:'),h('ul',{class:'cal-list cal-apps'},ways.map(([app,how])=>h('li',null,h('b',null,app),h('span',null,how)))),h('p',{class:'muted'},'The league feed will carry league dates only. A personal feed with your own games and deadlines waits for sign-in protections, and you’ll be able to turn it off.')],actions:[{label:'Close'}]});
}
/** What sits at the right of the row of views: both feeds, switched off. */
export const CalendarFeeds=()=>[h('button',{type:'button',class:'ubtn sm cal-sub',id:'cal-subscribe','aria-haspopup':'dialog',on:{click:e=>subscribeHelp(e.currentTarget)}},'Subscribe · Apple, Google, Outlook ',h('small',null,'Not available yet')),h('span',{class:'cal-feed'},'My personal feed · after sign-in protections')];

function Month({snapshot,me,mine,level}){
 const calendar=snapshot.calendar,{next}=calendarGroups(calendar),league=calendar.rows.filter(r=>r.start),own=mine?ownEvents(snapshot,me):null,extra=mine?[...own.games,...own.moves]:bidRuns(snapshot),all=[...league.map(r=>event(r)),...extra];
 let [year,month]=todayOr(calendar.snapshotDate).split('-').map(Number);month--;
 const first=all.reduce((a,r)=>r.start<a?r.start:a,'9999'),end=all.reduce((a,r)=>(r.end??r.start)>a?(r.end??r.start):a,''),now=etParts(new Date()),today=now?iso(now.y,now.m-1,now.day):null;
 const title=h(level,{id:'cal-month','aria-live':'polite'}),grid=h('div',{class:'cal-grid',role:'region',tabindex:'0','aria-labelledby':'cal-month'}),agenda=h('ol',{class:'cal-agenda','aria-labelledby':'cal-month'});
 const step=(n,label,text)=>h('button',{type:'button',class:'ubtn sm','aria-label':label,on:{click:()=>{const d=new Date(Date.UTC(year,month+n,1));year=d.getUTCFullYear();month=d.getUTCMonth();draw();}}},text),back=step(-1,'Previous month','‹'),forward=step(1,'Next month','›');
 const box=e=>{const inside=[h('span',null,e.name),e.clock?h('small',null,e.clock):null,e.note?h('small',null,e.note):null],cls='cal-event'+CLASS[e.kind];return e.href?h('a',{class:cls,href:'#/'+e.href},inside):h('span',{class:cls},inside);};
 function draw(){
  title.textContent=MONTHS[month]+' '+year;
  for(const [b,stop] of [[back,iso(year,month,1)<=first],[forward,iso(year,month+1,1)>end]]){b.setAttribute('aria-disabled',String(stop));b.disabled=stop&&document.activeElement!==b;}
  const weeks=monthGrid(all,year,month),many=c=>{const seen=new Map();for(const e of c.events){const k=e.name;if(!seen.has(k))seen.set(k,{...e,n:0});seen.get(k).n++;}return [...seen.values()].map(e=>e.n>1?{...e,name:e.name+' ×'+e.n,clock:null}:e);};
  grid.replaceChildren(h('table',{class:'cal-month'},h('caption',{class:'sr-only'},(mine?'Your dates in ':'League dates in ')+MONTHS[month]+' '+year),h('thead',null,h('tr',null,DAYS.map(d=>h('th',{scope:'col'},d)))),
   h('tbody',null,weeks.map(week=>h('tr',null,week.map(c=>h('td',{class:[c.inside?'':'cal-out',c.day===today?'cal-today':''].join(' ').trim()||null,'aria-current':c.day===today?'date':null},h('span',{class:'cal-day'},c.inside&&c.number>1?c.number:MONTHS[Number(c.day.slice(5,7))-1].slice(0,3)+' '+c.number),many(c).map(box))))))));
  const days=weeks.flat().filter(c=>c.inside&&c.events.length);
  agenda.replaceChildren(...(days.length?days.map(c=>h('li',{class:c.day===today?'cal-today':null},h('b',{class:'cal-when'},weekdayDateLabel(c.day).replace(/, \d{4}$/,'')),h('div',null,many(c).map(box)))):[h('li',null,'No '+(mine?'dates':'league dates')+' this month.')]));
 }
 draw();
 const coming=mine?[...own.games.filter(g=>g.kind==='mine').map(g=>({at:g.start,node:item(weekdayDateLabel(g.start),g.name,Mark('official'),g.note+' · begins that day')})),...next.map(r=>({at:r.start,node:item(whenLabel(r),LONG[r.key]??EVENT_NAMES[r.key],chip(r),dateSource(r,calendar.rows))}))]:next.map(r=>({at:r.start,node:item(whenLabel(r),LONG[r.key]??EVENT_NAMES[r.key],chip(r),dateSource(r,calendar.rows))}));
 const {unset,past}=calendarGroups(calendar),finals=next.find(r=>r.key==='finals'),order=!mine&&finals?{at:finals.start+'~',node:item('After Week '+(snapshot.throughWeek+3),(snapshot.season+1)+' Rookie Draft order (rounds 1–5)',Mark('calculated'),'From the final brackets; official once MFL records it')}:null;
 const pages=[...coming,...(order?[order]:[])].sort((a,b)=>a.at<b.at?-1:a.at>b.at?1:0).map(x=>x.node),none=[...(mine?[]:[item('Not set','Round 6 Order Reveal',Mark('notSet','Not configured'),'Added when the commissioner sets it')]),...unset.map(r=>item('Not set',r.season+' '+EVENT_NAMES[r.key].replace(/^T/,'t'),chip(r),'Added when the commissioner sets it'))];
 return [h('div',{class:'cal-two'},h('div',null,h('div',{class:'cal-bar'},title,back,forward),grid,agenda,h('p',{class:'cal-legend muted cap'},mine?h('span',{class:'cal-event cal-mine'},'your games'):null,h('span',{class:'cal-event'},'official'),h('span',{class:'cal-event cal-expected'},'provisional'),h('span',{class:'cal-event cal-done'},mine?'your recorded moves':'already ran'),h('span',null,'ET throughout'))),
   h('aside',{class:'hs-side'},Panel(mine?'Coming up for you':'Coming up',h('ul',{class:'cal-list'},pages,none)),
    Panel('Recently changed',h('p',null,'When a league date changes, it will show here with the old and new date. Nothing is listed yet: the change history starts when this calendar goes live.')),
    past.length?h('details',{class:'po-how'},h('summary',null,'Already happened this season'),h('ul',{class:'cal-list'},past.map(r=>h('li',null,h('span',{class:'cal-when'},whenLabel(r)),h('b',null,EVENT_NAMES[r.key]))))):null)),
  mine?h('p',{class:'muted cap'},'Your view of the league calendar for '+fname(me)+'. League dates are the same ones everyone sees; your games and moves come from MFL. A playoff week shows the day it begins, not a kickoff time.'):null];
}
function YearView({calendar,state,level}){
 const years=[...new Set(calendar.rows.filter(r=>r.start).map(r=>Number(r.start.slice(0,4))))].sort(),today=todayOr(calendar.snapshotDate),holder=h('div'),{unset}=calendarGroups(calendar);
 let year=years.includes(state.calendarYear)?state.calendarYear:Number(today.slice(0,4));
 function draw(focus){state.calendarYear=year;
  holder.replaceChildren(h('div',{class:'cal-bar'},h(level,{id:'cal-month'},year+' at a glance'),years.map(y=>h('button',{type:'button',class:'ubtn sm',id:'cal-year-'+y,'aria-pressed':String(y===year),on:{click:()=>{year=y;draw('cal-year-'+y);}}},y))),
   h('ol',{class:'cal-year'},MONTHS.map((name,m)=>{const from=iso(year,m,1),to=iso(year,m+1,0),rows=calendar.rows.filter(r=>r.start&&r.start<=to&&(r.end??r.start)>=from).sort((a,b)=>a.start<b.start?-1:1),now=today.slice(0,7)===year+'-'+pad(m+1);
    return h('li',{class:now?'cal-today':null,'aria-current':now?'date':null},h('h4',null,name),rows.length?h('ul',null,rows.map(r=>h('li',{class:'cal-event'+(r.basis==='rule'?' cal-expected':'')+((r.end??r.start)<today?' cal-done':'')},h('b',null,whenLabel(r).replaceAll(', '+year,'')),h('span',null,LONG[r.key]??EVENT_NAMES[r.key]),r.basis==='rule'?Mark('provisional'):null))):h('p',{class:'muted cap'},'No league dates'));})),
   ...(unset.some(r=>r.season===year)?[h('ul',{class:'cal-list'},unset.filter(r=>r.season===year).map(r=>item('Not set',EVENT_NAMES[r.key],chip(r),'Added when the commissioner sets it')))]:[]));
  if(focus)holder.querySelector('#'+focus)?.focus();}
 draw();return [holder,h('p',{class:'cal-legend muted cap'},h('span',{class:'cal-event'},'official'),h('span',{class:'cal-event cal-expected'},'provisional'),h('span',{class:'cal-event cal-done'},'already happened'),h('span',null,'ET throughout'))];
}
/** view: one of CALENDAR_VIEWS. state keeps the year chosen on this visit. */
export function LeagueCalendar({snapshot,me,view='League Calendar',state={},level='h3'}){
 return h('div',{class:'cal-verified',dataset:{tier:TIERS.verified.id}},view==='Year Overview'?YearView({calendar:snapshot.calendar,state,level}):Month({snapshot,me,mine:view==='My Calendar',level}),h('p',{class:'muted cap'},'Dates as of '+snapshotDateLabel(snapshot.calendar.snapshotDate)+'.'));
}
