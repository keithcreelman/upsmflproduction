// The Calendar panel (shell board 6; R01 N6, LG9, UT11): the next 30 days, under the header's Calendar button or from More when Calendar is folded away.
// Mine adds what each date means for the signed-in owner; League shows the events alone. Every date says how sure it is, and one nobody has set is named, never guessed.
import {h} from '../../lib/dom.js';
import {icon} from '../icons.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {todayOr} from '../../data/today.js';
import {snapshotDateLabel} from '../../format/index.js';
import {EVENT_NAMES,whenLabel} from '../standings/calendar_verified.js';
import {daysAhead,dayName,deadlineWhen,unsetDates,calendarGap,OPENS} from '../../data/league_days.js';
import {daysBetween,phaseOf,homeNow,PLAYING} from '../home/phase.js';
import {nextDay} from '../home/season_view.js';
import {daysLeft} from '../home/home_more.js';
import {alertsFor} from '../home/alert_list.js';
import {weekName,gamesOf,isPostseason} from '../league/season_model.js';
export const SPAN=30,WEEK=7;
const DEADLINES=new Set(['tagDeadline','cutDeadline','contractDeadline','mymDeadline','extensionDeadline','tradeDeadline']),WEEKS=new Set(['playoffs1','playoffs2','finals']);
const CONTRACT=['Contract Actions','front-office/contract-actions'],BRACKET=[null,'Playoffs','game-day/playoffs'];
/** What each date is for an owner, and where it is done: [Required | Optional | Automatic, page, address]. The same words as Home's offseason checklist. */
const FOR_ME=Object.freeze({tagDeadline:['Optional',...CONTRACT],rookieDraft:['Automatic','Rookie Draft','rookie-draft'],expiredRookieAuction:['Optional','Auctions','auctions'],cutDeadline:['Optional','Roster & Contracts','front-office/roster-and-contracts'],
 freeAgentAuction:['Required','Auctions','auctions'],contractDeadline:['Required',...CONTRACT],mymDeadline:['Optional',...CONTRACT],extensionDeadline:['Optional',...CONTRACT],tradeDeadline:['Optional','Trade war room','market/trade-war-room'],
 playoffs1:BRACKET,playoffs2:BRACKET,finals:BRACKET,[OPENS]:[null,'Front Office','front-office']});
/** How sure a date is, or how an owner's own item stands. */
const MARKS=Object.freeze({official:['Official','actual'],provisional:['Provisional','projected'],unset:['Not configured','not-verified'],changed:['Changed','stale'],done:['Done','confirmed'],todo:['To do','error'],unknown:['Couldn’t check','not-verified']});
const rival=(g,id)=>franchiseById(g.franchiseA===id?g.franchiseB:g.franchiseA)?.name??'Not available';
/** This week's own items: the games, and whether the lineup is set. Only for a signed-in owner. */
function myWeek(snapshot,id,phase){
 if(!PLAYING.includes(phase.id)||!Number.isInteger(phase.week))return [];
 const week=phase.week,rivals=[...new Set(gamesOf(snapshot,week).filter(g=>g.franchiseA===id||g.franchiseB===id).map(g=>rival(g,id)))],out=[],view=alertsFor(snapshot,id),check=view?.checks.find(c=>c.key==='lineup');
 if(rivals.length)out.push({name:'Week '+week+(rivals.length===1?': '+franchiseById(id)?.name+' and '+rivals[0]:': '+rivals.length+' matchups'),text:rivals.length===1?weekName(snapshot,week):rivals.join(', '),state:'official',link:['Game Day','game-day']});
 if(check&&check.state!=='off'){const todo=view.required.find(a=>/^(lineup|out):/.test(a.key));out.push({name:'Week '+week+' lineup',text:'Required · '+(todo?todo.title:check.text),state:check.state==='failed'?'unknown':todo?'todo':'done',link:['Lineup','game-day/lineup']});}
 return out;
}
/** Everything the panel says: {gap, today, asOf, week, soon, after, unset, moved}. Pure, so a test can prove it. */
export function monthAhead(snapshot,{id=null,mine=true}={}){
 const calendar=snapshot?.calendar;if(!calendar)return null;
 const today=todayOr(calendar.snapshotDate),phase=phaseOf(snapshot,homeNow(snapshot)),first=nextDay(snapshot,phase),all=daysAhead(calendar).next,at=first?all.findIndex(r=>r.season===first.season&&r.key===first.key):all.length;
 const row=r=>{const [kind,...link]=FOR_ME[r.key]??[null],rule=r.basis==='rule';return {name:dayName(r),left:daysBetween(today,r.start),state:rule?'provisional':'official',link:link.length&&(mine||WEEKS.has(r.key))?link:null,
  text:[DEADLINES.has(r.key)?deadlineWhen(r):whenLabel(r),r.start>today?daysLeft(daysBetween(today,r.start)):r.start<today||r.end?'Under way':'Today',mine?kind:null,rule?'by league rule; the commissioner has not confirmed it':null].filter(Boolean).join(' · ')};};
 const rows=all.slice(at<0?0:at).map(row),inside=rows.filter(r=>r.left<=SPAN),moved=(calendar.moved??[]).map(m=>({name:m.season+' '+EVENT_NAMES[m.key],text:'Was '+whenLabel({start:m.was,end:null,time:m.wasTime})+', now '+whenLabel({start:m.start,end:null,time:m.time}),state:'changed',link:null}));
 return {gap:calendarGap(calendar,today),today,asOf:calendar.snapshotDate,week:[...(mine&&id?myWeek(snapshot,id,phase):[]),...inside.filter(r=>r.left<WEEK)],soon:inside.filter(r=>r.left>=WEEK),after:rows.find(r=>r.left>SPAN)??null,
  unset:unsetDates(calendar,today).map(u=>u.season+' '+EVENT_NAMES[u.key]),moved,movedSince:calendar.movedSince??null};
}
const mark=state=>{const [text,tone]=MARKS[state];return h('span',{class:'state '+tone},text);};
const arrow=(text,href,onGo,cls='ulink')=>h('a',{class:cls,href,on:{click:onGo}},text,' ',icon('arrow-right'));
/** id: the signed-in owner's own team, or null. mine: which of the two views is open. onView(mine) redraws it. onGo closes the panel. */
export function CalendarPanel(snapshot,{id=null,mine=Boolean(id),onView=()=>{},onGo=()=>{}}={}){
 const own=mine&&Boolean(id),v=monthAhead(snapshot,{id,mine:own});
 const item=r=>h('li',{class:'upn-it'},h('div',null,h('b',null,r.name),h('small',null,r.text)),h('div',{class:'acts'},mark(r.state),r.link?arrow(r.link[0],'#/'+r.link[1],onGo):null));
 const group=(title,rows,empty=null)=>rows.length||empty?h('section',{class:'cal-p-g'},h('h3',{class:'upn-g upn-t'},title),rows.length?h('ul',{class:'cal-p-list',role:'list'},rows.map(item)):h('p',{class:'upn-msg muted'},empty)):null;
 const tab=(label,on)=>h('button',{type:'button',class:'ubtn sm cal-p-tab','aria-pressed':String(on),disabled:label==='Mine'&&!id,'data-view':label.toLowerCase(),on:{click:()=>onView(label==='Mine')}},label);
 return h('div',{class:'upn cal-p',role:'dialog','aria-label':'Calendar'},
  h('div',{class:'upn-h'},h('h2',{class:'upn-t'},h('b',null,'Calendar')),h('div',{class:'cal-p-tabs',role:'group','aria-label':'Whose dates'},tab('Mine',own),tab('League',!own)),h('span',{class:'r'},'Next '+SPAN+' days')),
  id?null:h('p',{class:'upn-msg muted'},'Sign in to see what each date means for your team.'),
  v?.gap?h('p',{class:'upn-msg cal-p-gap',role:'note'},h('b',null,'These dates may be out of date. '),v.gap):null,
  v===null?h('p',{class:'upn-msg'},'The league calendar isn’t available.'):[
   group('This week',v.week,'Nothing on the league calendar this week.'),
   group('Coming up',v.soon,'Nothing else in the next '+SPAN+' days.'+(v.after?' Next: '+v.after.name+', '+v.after.text+'.':'')),
   v.unset.length?group('Not set yet',[{name:v.unset.join(', '),text:'No date is set. It is never guessed.',state:'unset',link:null}]):null,
   group('Recently changed',v.moved,v.movedSince?'No date has changed since '+snapshotDateLabel(v.movedSince)+'.':'Not available: this copy doesn’t record changes to dates.')],
  h('div',{class:'upn-ft cal-p-ft'},h('span',null,arrow('League › Calendar','#/league/calendar',onGo),' for the full year',v?' · dates read '+snapshotDateLabel(v.asOf):'',' · League feed: not available yet · your personal feed arrives once sign-in is verified')));
}
