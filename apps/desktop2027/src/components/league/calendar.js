// League › Calendar: the league's month, the same month from one owner's side, and a year at a time. Every date is a recorded one:
// the league's own calendar, a game MFL has paired, or a move MFL recorded. A date nobody has set says so; nothing here estimates one.
import {viewState} from '../../core/view_state.js';
import {h} from '../../lib/dom.js';
import {todayOr} from '../../data/today.js';
import {TIERS} from '../../core/tier.js';
import {openDialog} from '../dialog/dialog.js';
import {snapshotDateLabel,weekdayDateLabel,easternTimeLabel,etParts,timeLabel,DAYS} from '../../format/index.js';
import {EVENT_NAMES,calendarGroups,monthGrid,whenLabel} from '../standings/calendar_verified.js';
import {allGames,has,otherTeam,isFinal,bracketGame,resultOf,fname,bothSides,picksDecided} from './season_model.js';
import {moveTitle,seenBy} from '../standings/transactions_verified.js';
import {Mark,Panel} from './parts.js';
import {OPENINGS} from '../../data/cap_season.js';
import {unsetRows} from '../../data/league_days.js';
import {NFL_WINDOWS} from '../../data/nfl_windows.js';
export const CALENDAR_VIEWS=Object.freeze(['My Calendar','League Calendar','Year Overview']);
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'],pad=n=>String(n).padStart(2,'0'),iso=(y,m,d)=>new Date(Date.UTC(y,m,d)).toISOString().slice(0,10);
const WEEK_OF={playoffs1:1,playoffs2:2,finals:3},HOURS_48=48*36e5;
const SOURCE={tagDeadline:'League calendar',rookieDraft:'League calendar',playoffs1:'League calendar and MFL’s bracket',playoffs2:'League calendar and MFL’s bracket',finals:'League calendar and MFL’s bracket'};
const LONG={offseasonOpens:'Offseason opens',playoffs1:'Round 1 begins (Week 15)',playoffs2:'Semifinals and 5th-place games (Week 16)',finals:'Finals and 3rd-place games (Week 17)'};
const shared=k=>EVENT_NAMES[k].split(' · ')[0],PLAYOFF_EVENT={playoffs1:'Round 1',playoffs2:shared('playoffs2'),finals:shared('finals')};
/** The offseason openings the league has set, as calendar rows. Opening the offseason opens no kind of move by itself. */
export const openings=calendar=>Object.entries(OPENINGS).filter(([y])=>calendar.rows.some(r=>r.season===Number(y))).map(([y,o])=>({season:Number(y),key:'offseasonOpens',basis:'set',start:o.day,end:null,time:o.time}));
/** The Round 6 Order Reveal comes before the next Rookie Draft, as an event of its own. Nothing records its date yet, so it has none here; a row that has one takes this one's place. */
export const orderReveal=calendar=>{const next=calendar.rows.filter(r=>r.key==='rookieDraft').map(r=>r.season).sort((a,b)=>b-a)[0];return next&&!calendar.rows.some(r=>r.key==='orderReveal'&&r.season===next)?[{season:next,key:'orderReveal',basis:'unset',start:null,end:null,time:null}]:[];};
/** Every date still to be set: the reveal, then the ones Home and the header count. */
const notSet=(calendar,today)=>[...orderReveal(calendar),...unsetRows(calendar,today)];
const HREF={orderReveal:'draft-night/round-6-order'},linked=(r,name)=>HREF[r.key]?h('a',{href:'#/'+HREF[r.key]},name):name;
const longName=r=>r.key==='offseasonOpens'?r.season+' offseason opens':LONG[r.key]??EVENT_NAMES[r.key];
const OPENS_NOTE='Each kind of move opens when the commissioner turns it on';
/** The placement games MFL has paired for a playoff week, with the picks each is for. Null until MFL pairs them. */
export function placementNote(s,r){
 const week=WEEK_OF[r.key]&&r.season===s.season?s.throughWeek+WEEK_OF[r.key]:null;if(!week||!s.postseason)return null;
 const games=bothSides(s).flatMap(side=>side.placement.filter(g=>g.week===week&&g.recorded).map(g=>{const p=picksDecided(side,g);return side.name+' '+g.title+': '+g.slots.map(x=>fname(x.franchiseId)).join(' v ')+', for picks '+[p.winner,p.loser].sort().join(' and ');}));
 return games.length?games.join('. ')+'.':null;
}
/** The last NFL kickoff of each UPS playoff week, from MFL's NFL schedule. */
export const weekEnds=season=>Object.entries(NFL_WINDOWS[season]??{}).map(([week,w])=>({week:Number(week),start:w.last[0],time:w.last[1],final:Number(week)===17}));
const clock=r=>Date.UTC(...r.start.split('-').map((n,i)=>i===1?n-1:Number(n)),...(r.time??'0:0').split(':').map(Number));
/** Where a date comes from, in a few words. The cut deadline is named as 48 hours before the auction only when the two recorded times say so. */
export function dateSource(r,rows){
 if(r.key==='offseasonOpens')return OPENS_NOTE;
 if(r.key==='cutDeadline'){const faa=rows.find(x=>x.key==='freeAgentAuction'&&x.season===r.season);if(r.time&&faa?.time&&clock(faa)-clock(r)===HOURS_48)return '48 hours before the Free Agent Auction';}
 return r.basis==='rule'?'By league rule; the commissioner hasn’t confirmed it':r.basis==='recorded'?'As MFL recorded it':SOURCE[r.key]??'League calendar';
}
const chip=r=>!r.start?Mark('notSet','Not configured'):r.basis==='rule'?Mark('provisional'):Mark('official');
const dayOf=seconds=>{const p=etParts(new Date(seconds*1000));return iso(p.y,p.m-1,p.day);};
/** The moments blind bids ran, one for each day and time, from the winning bids MFL recorded. */
export const bidRuns=s=>[...new Set((s.transactions?.rows??[]).filter(r=>r.kind==='blindBid').map(r=>r.at))].map(at=>({start:dayOf(at),clock:timeLabel(at*1000).replace(/ ET$/,''),name:'Blind bids',kind:'ran'}));
/** One owner's side of the calendar: games already paired for the weeks the calendar dates, and the moves MFL recorded for that team. */
export function ownEvents(s,me){
 const starts=new Map(s.calendar.rows.filter(r=>r.season===s.season&&WEEK_OF[r.key]&&r.start).map(r=>[s.throughWeek+WEEK_OF[r.key],r.start])),games=s.postseason?[...starts].flatMap(([week,start])=>allGames(s).filter(g=>g.week===week&&has(g,me)).map(g=>{const other=otherTeam(g,me),found=bracketGame(s,week,me,other),result=resultOf(g,me);return {start,week,kind:isFinal(s,week)?'done':'mine',name:(result?{W:'Beat ',L:'Lost to ',T:'Tied '}[result]:'You play ')+fname(other),note:(found?.name??'Week '+week)+' · Week '+week,href:'game-day'};})):[];
 const moves=(s.transactions?.rows??[]).filter(r=>r.kind!=='commissioner'&&(r.franchiseId===me||r.partnerId===me)).map(r=>({start:dayOf(r.at),clock:timeLabel(r.at*1000),kind:'done',name:moveTitle(seenBy(r,me)),href:'league/transactions'}));
 return {games,moves};
}
const event=r=>{const week=PLAYOFF_EVENT[r.key]?14+WEEK_OF[r.key]:null,first=week&&NFL_WINDOWS[r.season]?.[week]?.first,time=r.time??(first?.[0]===r.start?first[1]:null);
 return {start:r.start,end:r.end,href:HREF[r.key],clock:time?easternTimeLabel(time):null,kind:r.basis==='rule'?'expected':'set',name:first?PLAYOFF_EVENT[r.key]+' · Week '+week+' kicks off':longName(r)};};
const endEvent=w=>({start:w.start,clock:w.final?null:'Last kickoff '+easternTimeLabel(w.time),kind:'set',name:'Week '+w.week+' ends'+(w.final?' · season complete':'')});
const CLASS={expected:' cal-expected',mine:' cal-mine',done:' cal-done',ran:' cal-ran',set:''};
const item=(when,name,mark,note)=>h('li',null,h('span',{class:'cal-when'},when),h('div',null,h('b',null,name),' ',mark,note?h('small',{class:'muted'},note):null));

function subscribeHelp(opener){
 const ways=[['Apple Calendar','File, then New Calendar Subscription, on a Mac. On an iPhone: Settings, Calendar, Accounts, Add Subscribed Calendar.'],['Google Calendar','On the web: Other calendars, then From URL.'],['Outlook','Add calendar, then Subscribe from web.']];
 openDialog({title:'Subscribe to the UPS calendar',returnFocus:opener,size:'large',body:[h('p',null,h('b',null,'Not available yet.'),' The league feed has no address yet, so there is nothing to paste into your calendar app. Nothing has been turned on.'),h('p',null,'Once it’s published, one address will work in all three:'),h('ul',{class:'cal-list cal-apps'},ways.map(([app,how])=>h('li',null,h('b',null,app),h('span',null,how)))),h('p',{class:'muted'},'The league feed will carry league dates only. A personal feed with your own games and deadlines waits for sign-in protections, and you’ll be able to turn it off.')],actions:[{label:'Close'}]});
}
/** What sits at the right of the row of views: both feeds, switched off. */
export const CalendarFeeds=()=>[h('button',{type:'button',class:'ubtn sm cal-sub',id:'cal-subscribe','aria-haspopup':'dialog',on:{click:e=>subscribeHelp(e.currentTarget)}},'Subscribe · Apple, Google, Outlook ',h('small',null,'Not available yet')),h('span',{class:'cal-feed'},'My personal feed · after sign-in protections')];

function Month({snapshot,me,mine,level}){
 const calendar={...snapshot.calendar,rows:[...snapshot.calendar.rows,...openings(snapshot.calendar)]},ends=weekEnds(snapshot.season),{next}=calendarGroups(calendar),league=calendar.rows.filter(r=>r.start),own=mine?ownEvents(snapshot,me):null,extra=mine?[...own.games,...own.moves]:bidRuns(snapshot),all=[...league.map(event),...ends.map(endEvent),...extra];
 const [thisYear,thisMonth]=todayOr(calendar.snapshotDate).split('-').map(Number),kept=viewState('calendar:month:'+(mine?'mine':'league'),{year:thisYear,month:thisMonth-1});let {year,month}=kept.now;
 const first=all.reduce((a,r)=>r.start<a?r.start:a,'9999'),end=all.reduce((a,r)=>(r.end??r.start)>a?(r.end??r.start):a,''),now=etParts(new Date()),today=now?iso(now.y,now.m-1,now.day):null;
 const title=h(level,{id:'cal-month','aria-live':'polite'}),grid=h('div',{class:'cal-grid',role:'region',tabindex:'0','aria-labelledby':'cal-month'}),agenda=h('ol',{class:'cal-agenda','aria-labelledby':'cal-month'});
 const step=(n,label,text)=>h('button',{type:'button',class:'ubtn sm','aria-label':label,on:{click:()=>{const d=new Date(Date.UTC(year,month+n,1));year=d.getUTCFullYear();month=d.getUTCMonth();draw();}}},text),back=step(-1,'Previous month','‹'),forward=step(1,'Next month','›');
 const box=e=>{const inside=[h('span',null,e.name),e.clock?h('small',null,e.clock):null,e.note?h('small',null,e.note):null],cls='cal-event'+CLASS[e.kind];return e.href?h('a',{class:cls,href:'#/'+e.href},inside):h('span',{class:cls},inside);};
 function draw(){
  kept.put({year,month});
  title.textContent=MONTHS[month]+' '+year;
  for(const [b,stop] of [[back,iso(year,month,1)<=first],[forward,iso(year,month+1,1)>end]]){b.setAttribute('aria-disabled',String(stop));b.disabled=stop&&document.activeElement!==b;}
  const weeks=monthGrid(all,year,month),after=monthGrid(all,year,month+1).find(w=>w[0].day>weeks.at(-1)[6].day);
  // The week after the month is shown too when the league has a date in it, so the last days of a season aren't a page away.
  if(after?.some(c=>c.events.some(e=>e.kind!=='ran')))weeks.push(after.map(c=>({...c,inside:false,next:true})));
  const many=c=>{const seen=new Map();for(const e of c.events){const k=e.name;if(!seen.has(k))seen.set(k,{...e,n:0});seen.get(k).n++;}return [...seen.values()].map(e=>e.n>1?{...e,name:e.name+' ×'+e.n,clock:null}:e);};
  grid.replaceChildren(h('table',{class:'cal-month'},h('caption',{class:'sr-only'},(mine?'Your dates in ':'League dates in ')+MONTHS[month]+' '+year),h('thead',null,h('tr',null,DAYS.map(d=>h('th',{scope:'col'},d)))),
   h('tbody',null,weeks.map(week=>h('tr',null,week.map(c=>h('td',{class:[c.inside?'':'cal-out',c.day===today?'cal-today':''].join(' ').trim()||null,'aria-current':c.day===today?'date':null},h('span',{class:'cal-day'},c.inside&&c.number>1?c.number:MONTHS[Number(c.day.slice(5,7))-1].slice(0,3)+' '+c.number),many(c).map(box))))))));
  const loud=c=>c.events.some(e=>e.kind!=='ran'),days=weeks.flat().filter(c=>(c.inside||c.next)&&loud(c)),ran=weeks.flat().filter(c=>c.inside&&!loud(c)&&c.events.length).length;
  agenda.replaceChildren(...(days.length?days.map(c=>h('li',{class:c.day===today?'cal-today':null},h('b',{class:'cal-when'},weekdayDateLabel(c.day).replace(/, \d{4}$/,'')),h('div',null,many(c).map(box)))):[h('li',null,'No '+(mine?'dates':'league dates')+' this month.')]),...(ran?[h('li',{class:'muted cal-rest'},'Blind bids also ran on '+ran+' other '+(ran===1?'day':'days')+' this month.')]:[]));
 }
 draw();
 const coming=mine?[...own.games.filter(g=>g.kind==='mine').map(g=>({at:g.start,node:item(weekdayDateLabel(g.start),g.name,Mark('official'),g.note+' · begins that day')})),...next.map(r=>({at:r.start,node:item(whenLabel(r),linked(r,longName(r)),chip(r),dateSource(r,calendar.rows))}))]:next.map(r=>({at:r.start,node:item(whenLabel(r),linked(r,longName(r)),chip(r),placementNote(snapshot,r)??dateSource(r,calendar.rows))}));
 const {past}=calendarGroups(calendar),unset=notSet(calendar,todayOr(calendar.snapshotDate)),finals=next.find(r=>r.key==='finals'),order=!mine&&finals?{at:(ends.at(-1)?.start??finals.start)+'~',node:item('After Week '+(snapshot.throughWeek+3),(snapshot.season+1)+' Rookie Draft order (rounds 1–5)',Mark('calculated'),'From the final brackets; official once MFL records it')}:null;
 const todayIs=todayOr(calendar.snapshotDate),endings=ends.filter(w=>w.start>=todayIs).map(w=>({at:w.start,node:item(weekdayDateLabel(w.start),'Week '+w.week+' ends'+(w.final?' · season complete':''),Mark('official'),'Last NFL kickoff '+easternTimeLabel(w.time)+', from MFL’s NFL schedule')}));
 const pages=[...coming,...endings,...(order?[order]:[])].sort((a,b)=>a.at<b.at?-1:a.at>b.at?1:0).map(x=>x.node),none=unset.map(r=>item('Not set',linked(r,r.season+' '+EVENT_NAMES[r.key].replace(/^T/,'t')),chip(r),'Added when the commissioner sets it'));
 return [h('div',{class:'cal-two'},h('div',null,h('div',{class:'cal-bar'},title,back,forward),grid,agenda,h('p',{class:'cal-legend muted cap'},mine?h('span',{class:'cal-event cal-mine'},'your games'):null,h('span',{class:'cal-event'},'official'),h('span',{class:'cal-event cal-expected'},'provisional'),mine?h('span',{class:'cal-event cal-done'},'your recorded moves'):h('span',{class:'cal-event cal-ran'},'blind bids already run'),h('span',null,'ET throughout'))),
   h('aside',{class:'hs-side'},Panel(mine?'Coming up for you':'Coming up',h('ul',{class:'cal-list'},pages,none)),
    Panel('Recently changed',h('p',null,'When a league date changes, it will show here with the old and new date. Nothing is listed yet: the change history starts when this calendar goes live.')),
    past.length?h('details',{class:'po-how'},h('summary',null,'Already happened this season'),h('ul',{class:'cal-list'},past.map(r=>h('li',null,h('span',{class:'cal-when'},whenLabel(r)),h('b',null,longName(r)))))):null)),
  mine?h('p',{class:'muted cap'},'Your view of the league calendar for '+fname(me)+'. League dates are the same ones everyone sees; your games and moves come from MFL. A playoff week shows the day it begins, not a kickoff time.'):null];
}
function YearView({calendar:saved,state,level}){
 const calendar={...saved,rows:[...saved.rows,...openings(saved)]};
 const years=[...new Set(calendar.rows.filter(r=>r.start).map(r=>Number(r.start.slice(0,4))))].sort(),today=todayOr(calendar.snapshotDate),holder=h('div'),unset=notSet(calendar,today);
 let year=years.includes(state.calendarYear)?state.calendarYear:Number(today.slice(0,4));
 function draw(focus){state.calendarYear=year;
  holder.replaceChildren(h('div',{class:'cal-bar'},h(level,{id:'cal-month'},year+' at a glance'),years.map(y=>h('button',{type:'button',class:'ubtn sm',id:'cal-year-'+y,'aria-pressed':String(y===year),on:{click:()=>{year=y;draw('cal-year-'+y);}}},y))),
   h('ol',{class:'cal-year'},MONTHS.map((name,m)=>{const from=iso(year,m,1),to=iso(year,m+1,0),rows=calendar.rows.filter(r=>r.start&&r.start<=to&&(r.end??r.start)>=from).sort((a,b)=>a.start<b.start?-1:1),now=today.slice(0,7)===year+'-'+pad(m+1);
    return h('li',{class:now?'cal-today':null,'aria-current':now?'date':null},h('h4',null,name),rows.length?h('ul',null,rows.map(r=>h('li',{class:'cal-event'+(r.basis==='rule'?' cal-expected':'')+((r.end??r.start)<today?' cal-done':'')},h('b',null,whenLabel(r).replaceAll(', '+year,'')),h('span',null,longName(r)),r.basis==='rule'?Mark('provisional'):null))):h('p',{class:'muted cap'},'No league dates'));})),
   ...(unset.some(r=>r.season===year)?[h('ul',{class:'cal-list'},unset.filter(r=>r.season===year).map(r=>item('Not set',linked(r,EVENT_NAMES[r.key]),chip(r),'Added when the commissioner sets it')))]:[]));
  if(focus)holder.querySelector('#'+focus)?.focus();}
 draw();return [holder,h('p',{class:'cal-legend muted cap'},h('span',{class:'cal-event'},'official'),h('span',{class:'cal-event cal-expected'},'provisional'),h('span',{class:'cal-event cal-done'},'already happened'),h('span',null,'ET throughout'))];
}
/** view: one of CALENDAR_VIEWS. state keeps the year chosen on this visit. */
export function LeagueCalendar({snapshot,me,view='League Calendar',state={},level='h3'}){
 return h('div',{class:'cal-verified',dataset:{tier:TIERS.verified.id}},view==='Year Overview'?YearView({calendar:snapshot.calendar,state,level}):Month({snapshot,me,mine:view==='My Calendar',level}),h('p',{class:'muted cap'},'Dates as of '+snapshotDateLabel(snapshot.calendar.snapshotDate)+'.'));
}
