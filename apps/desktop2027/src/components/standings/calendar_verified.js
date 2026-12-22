// The league calendar from recorded dates. A date nobody has set is said to be not set; it is never estimated.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {TIERS} from '../../core/tier.js';
import {Note} from '../../screens/shared.js';
import {snapshotDateLabel,weekdayDateLabel,easternTimeLabel} from '../../format/index.js';
export const EVENT_NAMES=Object.freeze({tagDeadline:'Tag and rookie extension deadline',rookieDraft:'Rookie Draft',expiredRookieAuction:'Expired Rookie Auction',freeAgentAuction:'Free Agent Auction',contractDeadline:'Contract deadline',mymDeadline:'Preseason MYM deadline',extensionDeadline:'Preseason extension deadline',tradeDeadline:'Trade deadline',playoffs1:'Playoffs, round 1 · Week 15 begins',playoffs2:'Playoffs, round 2 · Week 16 begins',finals:'Bracket finals · Week 17 begins'});
const BASIS={recorded:'MFL record',set:'League calendar',rule:'Expected by league rule'};
const RULES={expiredRookieAuction:'Around Memorial Day weekend',freeAgentAuction:'Usually the last weekend of July',contractDeadline:'Last Sunday before NFL Week 1',tradeDeadline:'Set on the MFL league calendar'};
export function whenLabel(r){
 if(!r.start)return 'Not set';
 return r.end?weekdayDateLabel(r.start)+' to '+weekdayDateLabel(r.end):weekdayDateLabel(r.start)+(r.time?' · '+easternTimeLabel(r.time):'');
}
/** Compared with the snapshot date, not the reader's clock: this page does not update itself. */
export function calendarGroups({snapshotDate,rows}){
 const over=r=>(r.end??r.start)<snapshotDate;
 return {next:rows.filter(r=>r.start&&!over(r)),unset:rows.filter(r=>!r.start),past:rows.filter(r=>r.start&&over(r)).reverse()};
}
export function nextLeagueDate(calendar){const r=calendar&&calendarGroups(calendar).next[0];return r?EVENT_NAMES[r.key]+' · '+whenLabel(r):null;}
export function VerifiedCalendar(calendar,level='h3'){
 const {next,unset,past}=calendarGroups(calendar),name={key:'key',label:'Event',id0:true,render:r=>EVENT_NAMES[r.key]};
 const dated=[name,{key:'start',label:'Date',render:whenLabel},{key:'basis',label:'Based on',render:r=>BASIS[r.basis]}];
 const part=(title,rows,columns,note)=>rows.length?h('section',null,h(level==='h2'?'h3':'h4',null,title),DataTable({caption:title,tableClass:'dt-text',rows,columns}),note?Note(note):null):null;
 return h('div',{class:'cal-verified',dataset:{tier:TIERS.verified.id}},h(level,null,'League calendar · '+TIERS.verified.label),Note('Dates as of '+snapshotDateLabel(calendar.snapshotDate)+'. This page does not update on its own.'),
  part('Coming up',next,dated,next.some(r=>r.basis==='rule')?'Expected dates follow the league rules. The commissioner has not confirmed them.':null),
  part('Not set yet',unset,[{...name,render:r=>EVENT_NAMES[r.key]+' '+r.season},{key:'rule',label:'Usual timing',render:r=>RULES[r.key]}]),
  part('Already happened',past,dated));
}
