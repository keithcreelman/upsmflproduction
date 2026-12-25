// League › History › Reports Library: every league report once, what it answers, how far back it goes, whether it can be opened, and its one home.
import {h} from '../../lib/dom.js';
import {TIERS} from '../../core/tier.js';
import {StatePanel} from '../state/state.js';
import {EN_DASH,plural} from '../../format/index.js';
import {LEAGUE_REPORTS,REPORT_GROUPS,REPORT_STATES} from '../../data/reports.js';
import {Panel,pairs,Ruled} from './parts.js';
const CLASS={ready:'ok2',partly:'dv',building:'dv',later:'na'};
/** The reports whose name, description, coverage, category or home has the words; group narrows to one category. */
export function findReports(text='',group=null){
 const words=text.trim().toLowerCase();
 return LEAGUE_REPORTS.filter(r=>(!group||r.category===group)&&[r.name,r.answers,r.category,r.covers??'',r.home?.label??r.planned??''].some(v=>v.toLowerCase().includes(words)));
}
function marked(text,words){const i=words?text.toLowerCase().indexOf(words):-1;return i<0?text:[text.slice(0,i),h('mark',null,text.slice(i,i+words.length)),text.slice(i+words.length)];}
const opens=r=>r.home?h('a',{class:'lg-go',href:'#/'+r.home.href},r.home.label,h('span',{'aria-hidden':'true'},' ›')):h('span',{class:'muted'},r.planned??EN_DASH);
export function ReportsLibrary(state={}){
 const results=h('div'),rail=h('div'),count=h('p',{role:'status',class:'sr-only'}),q=h('input',{type:'search',class:'field',id:'hs-report',value:state.report??'',placeholder:'Search names, descriptions and coverage','aria-label':'Search reports',on:{input:e=>{state.report=e.target.value;fill();}}});
 const chips=h('div',{class:'rl-chips',role:'group','aria-label':'Category'},REPORT_GROUPS.map((g,i)=>h('button',{type:'button',class:'ubtn sm',id:'hs-group-'+i,on:{click:()=>{state.group=state.group===g?null:g;fill();}}},g+' ',h('small',null,LEAGUE_REPORTS.filter(r=>r.category===g).length))));
 function fill(){
  if(!REPORT_GROUPS.includes(state.group))state.group=null;
  chips.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(REPORT_GROUPS[i]===state.group)));
  const words=(state.report??'').trim().toLowerCase(),found=findReports(state.report??'',state.group),rows=[];
  for(const g of REPORT_GROUPS){const list=found.filter(r=>r.category===g);if(list.length)rows.push({group:g},...list.map(r=>({cls:words?'is-hit':null,cells:[{node:[h('b',null,marked(r.name,words)),h('small',null,marked(r.answers,words))],head:true},r.covers??EN_DASH,h('span',{class:CLASS[r.state]},REPORT_STATES[r.state]),opens(r)]})));}
  count.textContent=plural(found.length,'report');
  results.replaceChildren(rows.length?Ruled({caption:'Reports Library',className:'rl',head:[{label:'Report',sub:'what it answers'},'Coverage','Availability',{label:'Opens in',sub:'its one home'}],rows}):StatePanel({kind:'empty',title:'No reports match this search'}));
  rail.replaceChildren(...(words?[Panel(['Search results · “'+(state.report??'').trim()+'” ',h('small',null,plural(found.length,'report'))],found.slice(0,6).map(r=>h('div',{class:'rl-hit'},h('b',null,marked(r.name,words)),h('small',null,r.category+' · '+(r.home?.label??r.planned??'')),h('p',null,r.answers+'.'))),found.length>6?h('p',{class:'muted cap'},(found.length-6)+' more in the list.'):null)]:[]));
 }
 fill();
 const none=what=>[h('b',null,'Not available'),h('small',null,what)];
 return h('div',{dataset:{tier:TIERS.verified.id}},h('div',{class:'rl-find'},q,chips),count,h('div',{class:'lg-cols'},h('div',null,results,h('p',{class:'hs-note'},'Player research and records live in Statistics; this library links to them rather than copying them.')),
  h('aside',{class:'hs-side rl-side'},rail,Panel(['Stat Corrections ',h('small',null,'one shared record')],pairs([['Official scoring correction',none('independently confirmed')],['MFL score updated',none('an existing MFL score changed')],['MFL score added',none('a missing score appeared')],['UPS data correction',none('an internal fix')]]),
    h('p',null,'The record of changed scores isn’t connected yet, so there are no counts to show. Unknown isn’t zero.'),h('p',null,h('b',null,'Also shown in context: '),'Players, Game Day and League History will each link back to this one record.'),h('button',{type:'button',class:'ubtn sm',disabled:true},'Open Stat Corrections')))));
}
