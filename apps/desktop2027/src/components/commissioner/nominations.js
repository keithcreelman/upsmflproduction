// Nomination days for the commissioner, in the three approved groups: verified, potential and unresolved. The sorting is the auction's own
// (src/live_rooms/nomination_days.js). A count is never a verdict: this page names what the record shows and why it needs a decision, and it has no amounts.
// Fines are a separate step and a separate list. A day that isn't over is never called short.
import {h} from '../../lib/dom.js';
import {StackTable,team} from '../draft/bits.js';
import {sectionHref,viewParts,keepView} from '../kit/kit.js';
import {auctionHref} from '../auction/auction_head.js';
import {ROOMS_REPLAY} from '../../data/live_rooms_replay.js';
import {names,auctionEvent} from '../../live_rooms/replay.js';
import {replayNominationDays,DAY_GROUPS} from '../../live_rooms/nomination_days.js';
import {pick,when,dayJumps} from '../../live_rooms/room_kit.js';
import {easternTime,nextDay} from '../../live_rooms/rules.js';
import {weekdayDateLabel,snapshotDateLabel,moneyExact,plural} from '../../format/index.js';
import {TEAMS,nameOf} from './model.js';
import {answer} from './answers.js';
import {H,From,mark,nothing,lastStep} from './parts.js';
export const GROUP_WORDS=Object.freeze({verified:'Verified',potential:'Potential: needs your decision',unresolved:'Unresolved'});
const NONE={verified:'No day is settled yet.',potential:'None. No closed day needs a decision.',unresolved:'None. Every day so far is over, and the record covers it.'};
const weekday=day=>weekdayDateLabel(day).replace(/, \d{4}$/,''),byDay=rows=>{const days=new Map();for(const r of rows)days.set(r.day,[...(days.get(r.day)??[]),r]);return [...days];};
/** "All 12 made 2 of 2." or "10 made 2 of 2, 2 not required, 1 excused." */
export function verifiedLine(rows){
 const n=code=>rows.filter(r=>r.code===code).length,made=n('made');
 return [made===TEAMS.length?'All '+made+' made '+rows[0].needed+' of '+rows[0].needed:made?made+' made '+rows[0].needed+' of '+rows[0].needed:null,n('optional')?n('optional')+' not required, the lineup could be filled':null,n('excused')?n('excused')+' excused':null].filter(Boolean).join(', ')+'.';
}
const Group=(name,rows)=>h('section',{class:'cm-group is-'+name,'aria-label':GROUP_WORDS[name]},h('h3',null,GROUP_WORDS[name],' ',h('span',{class:'cm-n'},plural(rows.length,'team day'))),!rows.length?h('p',{class:'muted'},NONE[name])
 :name==='verified'?h('dl',{class:'ukv'},byDay(rows).flatMap(([day,list])=>[h('dt',null,weekday(day)),h('dd',null,verifiedLine(list))])):h('ul',{class:'ut-lines'},rows.map(r=>h('li',null,h('b',null,nameOf(r.team)+', '+weekday(r.day)),h('span',null,r.why)))));
/** The three groups, side by side. */
export const GroupCards=x=>h('div',{class:'cm-groups'},DAY_GROUPS.map(g=>Group(g,x[g])));
/** The three groups at one moment of the saved 2026 auction. excused: Map('team:day' → reason). */
export function DayGroups({replay,now,who,excused}){
 const x=replayNominationDays(replay,{now,who,teams:TEAMS,excused});if(!x)return h('p',null,'Nominating is optional in the Expired Rookie Auction, so there’s nothing to sort.');
 const all=DAY_GROUPS.flatMap(g=>x[g].map(r=>({...r,group:g}))),days=[...new Set(all.map(r=>r.day))].sort(),at=(t,d)=>all.find(r=>r.team===t&&r.day===d);
 return h('div',null,h('p',null,'A count isn’t a verdict, and nothing is judged before its midnight ET deadline.'),GroupCards(x),
  days.length?h('details',{class:'cm-more'},h('summary',null,'Every team, day by day'),StackTable({caption:'Nominations made, by team and day',tableClass:'ut-table',rows:TEAMS.map(t=>({team:t})),columns:[{key:'team',label:'Team',id0:true,render:r=>team(r.team)},
   ...days.map(d=>({key:d,label:weekday(d),render:r=>{const c=at(r.team,d);return c.group==='verified'?String(c.made):h('span',null,c.made+' ',mark('wait',c.group==='potential'?'Decide':c.closed?'Unresolved':'Not over'));}}))]})):null);
}
const WHO=ROOMS_REPLAY?names(ROOMS_REPLAY):new Map(),momentNow=()=>{const m=viewParts().find(p=>/^\d{13}$/.test(p));return m?Number(m):null;};
/** What the league server's answer calls one day. Before midnight ET it is only "not over yet", and a day nobody has ruled on is the commissioner's to decide. */
export const dayRuling=(r,now)=>r.excused?'Excused'+(r.reason?': '+r.reason:''):!/^\d{4}-\d\d-\d\d$/.test(r.day??'')?'Unresolved, the day isn’t known':now<easternTime(nextDay(r.day))?'Not over yet':r.fines.length?'Counted':'Needs your decision';
const signed=v=>v===null?'Not available':(v<0?'−':'')+moneyExact(Math.abs(v));
export function NominationDays({now,redraw}){
 const server=answer('nominations'),excused=new Map((server.data?.days??[]).filter(d=>d.excused&&d.day).map(d=>[d.key,d.reason||''])),out=[H('Nomination days','cm-nominations','each team’s days in the Free Agent Auction')];
 if(ROOMS_REPLAY){
  const event=auctionEvent(ROOMS_REPLAY,'faa'),end=ROOMS_REPLAY.events.faa.rows.at(-1)[0]*1000+60000,asked=momentNow(),at=asked!==null&&asked>=event.opensAt&&asked<=end?asked:end,days=dayJumps(event.opensAt,end);
  const go=v=>{keepView('commissioner','Rules and compliance',v);redraw();};
  out.push(h('p',null,h('b',{class:'lr-badge'},'2026 record'),' Free Agent Auction, as it stood '+when(at)+'.'),h('div',{class:'filters'},pick('cm-nom-when','Moment',[...days.map(d=>[d.at,d.label]),...(days.some(d=>d.at===at)?[]:[[at,when(at)]])],at,go),h('a',{class:'ulink',href:auctionHref('Room','faa',at)},'See the auction at this moment')),
   DayGroups({replay:ROOMS_REPLAY,now:at,who:WHO,excused}));
 }else out.push(h('p',{class:'muted'},'No auction is saved in this copy.'));
 const excuse=r=>h('button',{type:'button',class:'ubtn','aria-label':(r.excused?'Take back the excuse: ':'Excuse: ')+nameOf(r.team)+', '+r.day,'data-fk':'cm-nom:'+r.key,on:{click:e=>lastStep({title:r.excused?'Take back this excuse':'Excuse this day',confirm:r.excused?'Take it back':'Excuse it',opener:e.currentTarget,
  review:[nameOf(r.team)+', '+snapshotDateLabel(r.day),r.excused?'The day needs your decision again.':'The day won’t count toward later fines.',r.fines.some(f=>f.posted)?'A fine is already on MFL. Taking it back is a separate credit.':null]})}},r.excused?'Take back':'Excuse');
 return [...out,H('Your rulings'),From('nominations',(d,whole)=>d.days.length?StackTable({caption:'Nomination days on the league server',tableClass:'ut-table',rows:d.days,columns:[{key:'team',label:'Team',id0:true,render:r=>team(r.team)},{key:'day',label:'Day',render:r=>r.day?snapshotDateLabel(r.day):'Not available'},{key:'made',label:'Made',render:r=>(r.made??'?')+' of '+(r.needed??'?')},{key:'ruling',label:'Ruling',render:r=>dayRuling(r,now)},{key:'do',label:'',bare:true,render:excuse}]}):nothing(whole,'No day is waiting.')),
  H('Nomination fines'),h('p',null,'A separate step. A fine exists only after you decide that a day counts.'),server.state==='ready'?From('nominations',(d,whole)=>{const rows=d.days.flatMap(r=>r.fines.map((f,i)=>({...f,key:r.key+':'+i,team:r.team,day:r.day})));
   return [h('p',null,'Fines are '+(d.fines===null?'not known to be on or off':d.fines)+' on the league server.'),rows.length?StackTable({caption:'Nomination fines',tableClass:'ut-table',rows,columns:[{key:'team',label:'Team',id0:true,render:r=>team(r.team)},{key:'day',label:'Day',render:r=>r.day?snapshotDateLabel(r.day):'Not available'},{key:'amount',label:'Fine',num:true,render:r=>signed(r.amount)},{key:'season',label:'Season',render:r=>r.season??'Not available'},{key:'posted',label:'On MFL',render:r=>r.posted?'Posted':'Not posted'}]}):nothing(whole,'None.')];}):h('p',{class:'muted'},'Not available until this site can read the league server.')];
}
