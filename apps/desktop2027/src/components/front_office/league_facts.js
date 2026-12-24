// What only the league can say for the signed-in owner's own team: charges already on next season's cap, and this season's contract deadlines.
// Each part draws nothing until the league has answered, so a copy that can't ask shows exactly what it did before.
import {leagueNow} from '../../live/league_clock.js';
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {dayLabel,easternDay} from '../../data/cap_team.js';
import {timeLabel,plural} from '../../format/index.js';
import {signed,money,block} from './parts.js';
import {askLeague} from '../kit/act.js';
import {leagueAnswer} from '../../data/league_answers.js';
export const WORDS={'Cut Penalty':'Cut penalty','Traded Salary':'Traded salary','FA Auction Fine':'Auction fine',Rounding:'Rounding',Other:'Other'};
export const NTH=['','First','Second','Third','Fourth','Fifth'];
const day=x=>{if(!x)return null;const at=Date.parse(x);return Number.isNaN(at)?null:dayLabel(x.length===10?x:easternDay(at/1000));};
const what=x=>[x.playerName??(x.kind==='FA Auction Fine'?(x.nth?(NTH[x.nth]??x.nth+'th')+' missed nomination':'Missed nomination'):x.label||null),day(x.date)&&(x.kind==='Cut Penalty'?'cut ':'')+day(x.date)].filter(Boolean).join(' · ');
/** This team's own entry in the nextSeason read, for the season being asked about, or null. */
export const chargesFor=(franchiseId,season)=>{const d=leagueAnswer(franchiseId,'nextSeason');return d?.season===season?d.teams.find(t=>t.id===franchiseId)??null:null;};
/** The charges by name, and what still has no amount. */
export function chargeList(mine,next){
 const open=mine.waiting||!mine.complete,known=Number.isFinite(mine.total),names=mine.unpriced??[],held=mine.held??[];
 return [mine.rows?.length?DataTable({caption:next+' cap charges so far',tableClass:'dt-text fo-wide',rows:mine.rows,foot:known?{category:'Total so far',amount:signed(mine.total)}:undefined,columns:[{key:'category',label:'Type',render:x=>WORDS[x.kind]??'Other'},{key:'what',label:'Detail',render:x=>h('span',null,what(x)||h('span',{class:'muted'},'Not recorded'),x.open?h('small',{class:'muted gd-block'},x.open):null)},{key:'amount',label:'Amount',num:true,render:x=>signed(x.amount)}]})
   :h('p',null,known&&!open?'Nothing is charged to '+next+' yet.':'Total not known.'),
  held.length?DataTable({caption:'On record for '+next+', not in this total',tableClass:'dt-text fo-wide',rows:held,columns:[{key:'label',label:'Charge',id0:true,render:x=>x.label||h('span',{class:'muted'},'Not recorded')},{key:'why',label:'Why it isn’t counted',render:x=>x.why?x.why[0].toUpperCase()+x.why.slice(1):'Not checked yet'},{key:'amount',label:'Amount',num:true,render:x=>signed(x.amount)}]}):null,
  (open&&(names.length||!held.length))||!known?h('p',{class:'muted cap'},names.length?'Not priced yet, so not in this total: '+names.join(', ')+'.':'More may be added: not every charge has been worked out.'):null].filter(Boolean);
}
/** Cap Plan: what is already on next season's cap, and the room that leaves. */
export function ChargesAhead(team){
 const next=team.season+1,box=h('div',{hidden:true}),room=team.plan[1]?.room??null;
 const draw=()=>{const mine=chargesFor(team.franchiseId,next);
  if(!mine)return;box.hidden=false;
  box.replaceChildren(block('Already charged to '+next,chargeList(mine,next),room!==null&&Number.isFinite(mine.total)?h('p',null,next+' room after these charges: ',h('strong',null,money(room-mine.total)),mine.complete&&!mine.waiting?'.':' so far.'):null));};
 draw();askLeague(team.franchiseId,'nextSeason',{},draw);
 return box;
}
const ROWS=[['tag','Tags'],['rookieExtension','Extending a rookie whose contract ended'],['extension','Extending a player in his last year'],['rookieLastYear','Extending a rookie in his last year'],['restructure','Restructures'],['option','Rookie options']];
/** The league's own contract deadlines for the season MFL has open. */
export function Deadlines(team){
 const box=h('div',{hidden:true}),draw=()=>{const d=leagueAnswer(team.franchiseId,'deadlines');
  if(d?.season!==team.season)return;box.hidden=false;
  box.replaceChildren(block(team.season+' contract deadlines',DataTable({caption:'The league’s '+team.season+' contract deadlines',tableClass:'dt-text fo-wide',rows:ROWS.map(([key,label])=>({label,...(d[key]??{}),note:key==='option'?d.optionNote:d.notes?.[key]??''})),columns:[
   {key:'label',label:'What',id0:true,render:r=>h('strong',null,r.label)},
   {key:'day',label:'Last day',render:r=>r.day?h('span',null,dayLabel(r.day),r.timed?h('small',{class:'muted gd-block'},'until '+timeLabel(r.at*1000)):null):h('span',{class:'muted'},r.note||'Date not set')},
   {key:'passed',label:'Now',render:r=>r.day?r.at*1000<leagueNow()||r.passed?h('span',{class:'muted'},'Passed'):'Open':h('span',{class:'muted'},'–')}]})));};
 draw();askLeague(team.franchiseId,'deadlines',{},draw);
 return box;
}
