// What stays around every commissioner page (commissioner boards f11 to f17; VD2, UV1): the amber band under the header, and the numbered rail of nine sections.
// The band never says an action is recorded: the record isn't built. The rail counts each thing once, on the section that owns it.
import {h} from '../../lib/dom.js';
import {icon} from '../icons.js';
import {sectionHref,sectionSlug} from '../kit/kit.js';
import {isCommissioner} from './access.js';
import {SECTIONS,countIn} from './model.js';
const AREA='commissioner';
/** What the open section holds, in its own order: [words, the heading's id]. */
export const PARTS=Object.freeze({
 'League administration':[['League dates','cm-dates'],['A team’s own view','cm-open'],['Exceptional access','cm-exception'],['MFL settings and season limits','cm-limits']],
 'Transactions and repairs':[['New league year','cm-season'],['Off-season requests','cm-requests'],['Unconfirmed transactions','cm-unconfirmed'],['Contract corrections','cm-fix'],['Trade exceptions','cm-trades']],
 'Seasonal events':[['Event calendar','cm-events'],['Rookie Draft console','cm-draft'],['Auctions workspace','cm-auctions']],
 'Rules and compliance':[['Limits','cm-checks'],['Nomination days','cm-nominations'],['Rulings and penalties','cm-rulings'],['Lineup cases','cm-lineups'],['Rule proposals','cm-votes'],['Review requests','cm-reviews']],
 Communications:[['Announcements','cm-announce'],['Weekly UPS Center announcement','cm-weekly'],['Discord routing','cm-discord']],
 'System health':[['Data health','cm-health'],['Safety switches','cm-switches'],['Usage','cm-usage'],['Scoring accuracy','cm-scoring']],
 'Audit history':[['Moves on MFL','cm-moves'],['Checks passed over','cm-passed'],['Visits and exceptional access','cm-visits']],
 'Contract history review':[['Questions and cases','cm-cases'],['Corrected calculations','cm-errors']]});
export function CommissionerBand({name}){
 if(!isCommissioner())return null;
 return h('div',{class:'cm-band',role:'region','aria-label':'Commissioner workspace'},h('b',null,'Commissioner workspace'),h('span',{class:'cm-ok'},icon('check'),'Commissioner authority verified'),h('span',null,'Signed in as '+name+' · nothing here is sent or recorded yet'),
  h('span',{class:'sp'}),h('a',{class:'ubtn sm',href:'#/home','data-key':'cm-back'},'Back to my franchise'));
}
export function goTo(id){const t=document.getElementById(id);if(!t)return;for(let d=t.closest('details');d;d=d.parentElement?.closest('details'))d.open=true;t.tabIndex=-1;t.scrollIntoView({block:'start'});t.focus({preventScroll:true});}
export function Rail({active,items}){
 return h('div',{class:'cm-rail'},h('nav',{'aria-label':'Commissioner sections','data-rail':''},h('ol',{role:'list'},SECTIONS.map((s,i)=>{const n=countIn(items,s);
   return h('li',null,h('a',{href:sectionHref(AREA,s),'aria-current':s===active?'page':null,'data-fk':'tab:'+sectionSlug(s)},h('span',{class:'cm-rail-n','aria-hidden':'true'},String(i+1)),h('span',null,s),n?h('span',{class:'cm-count'},h('span',{class:'sr-only'},', '),String(n),h('span',{class:'sr-only'},' to handle')):null),
    s===active&&PARTS[s]?h('ul',{role:'list',class:'cm-rail-parts'},PARTS[s].map(([words,id])=>h('li',null,h('button',{type:'button','data-fk':'part:'+id,on:{click:()=>goTo(id)}},words)))):null);}))),
  h('p',{class:'muted cap'},'Reserved: the Commissioner Desk appears here once its own release is approved.'));
}
/** On another team's pages: the ways into the workspace. Each opens a review there. None of them acts as that owner. */
export function TeamTools({franchise,opened=()=>{}}){
 if(!isCommissioner())return null;const go=(words,section,note)=>h('li',null,h('a',{class:'ulink',href:sectionHref(AREA,section),on:{click:opened}},words),note?h('small',null,note):null);
 return h('details',{class:'uvab-hidden cm-tools'},h('summary',null,'Commissioner actions'),h('div',null,h('ul',{role:'list'},go('Correct a contract','Transactions and repairs','Reason required'),go('Post a ruling or penalty','Rules and compliance','Reason required'),go('Open '+franchise.name+'’s entries in Audit history','Audit history')),h('p',null,'Each opens in the Commissioner workspace with a review first. None of these acts as '+franchise.name+'.')));
}
