// Small pieces League, UPS Center and the rulebook share: the approved labels, a ruled table, a two-way switch and the row of views.
import {h} from '../../lib/dom.js';
import {snapshotDateLabel} from '../../format/index.js';
// The words are always there. The border is the second cue: solid is a fact, dashed is not settled, dotted is a different kind of thing.
const MARKS=Object.freeze({official:['is-official','Official'],calculated:['is-calculated','Calculated'],simulated:['is-simulated','Simulated'],projected:['is-projected','Projected'],provisional:['is-provisional','Provisional'],notSet:['is-provisional','Not set'],
 editorial:['is-other','Editorial'],redraft:['is-other','Redraft auction'],old:['is-other','Past forecast'],explanation:['is-calculated','Explanation'],example:['is-calculated','Example'],rule:['is-official','Official rule'],earlier:['is-other','Earlier version'],changed:['is-provisional','What changed'],record:['is-other','Decision record'],proposed:['is-simulated','Proposed amendments'],none:['is-other','Not available']});
export const Mark=(kind,text)=>{const m=MARKS[kind];if(!m)throw Error('Unknown label '+kind);return h('span',{class:'lk '+m[0]},text??m[1]);};
/** Ruled({caption, head, rows, className}): a table of words on the page itself. head: [label | {label, sub, num}]; rows: {cells: [node | {span, node, num, head}], cls} */
export function Ruled({caption,head,rows,className,numeric=[]}){
 const num=(c,i)=>numeric.includes(i)||c?.num;
 return h('div',{class:'dt-scroll rt-scroll',role:'region',tabindex:'0','aria-label':caption},h('table',{class:'rt'+(className?' '+className:'')},h('caption',{class:'sr-only'},caption),
  head?h('thead',null,h('tr',null,head.map(c=>typeof c==='object'&&!c.nodeType?c:{label:c}).map((c,i)=>h('th',{scope:'col',class:num(c,i)?'num':null},c.label,c.sub?h('small',null,c.sub):null)))):null,
  h('tbody',null,rows.map(r=>r.group?h('tr',{class:'rt-group'},h('th',{scope:'rowgroup',colspan:head.length},r.group)):h('tr',{class:r.cls??null},r.cells.map((c,i)=>{const cell=c&&typeof c==='object'&&!c.nodeType&&!Array.isArray(c)?c:{node:c};return h(cell.head?'th':'td',{scope:cell.head?'row':null,colspan:cell.span??null,class:num(cell,i)?'num':null},cell.node);}))))));
}
/** Two or three choices side by side; the chosen one is filled. */
export const Seg=({label,options,value,id,onChange})=>h('div',{class:'lg-seg',role:'group','aria-label':label},options.map((o,i)=>h('button',{type:'button',class:'ubtn sm',id:id+i,'aria-pressed':String(o===value),on:{click:()=>onChange(o,id+i)}},o)));
/** The row under the section tabs: views on the left, a page's own tools on the right. */
export const ViewBar=(views,tools)=>views||tools?h('div',{class:'lg-viewbar'},views,tools?h('div',{class:'lg-tools'},tools):null):null;
export const Views=({label,views,value,id,onPick,words=s=>s})=>h('div',{class:'research-presets lg-views is-slide',role:'group','aria-label':label},views.map((v,i)=>h('button',{type:'button',class:'ubtn sm',id:id+i,'aria-pressed':String(v===value),on:{click:()=>onPick(v,id+i)}},words(v))));
/** A heading with a rule above it, and what belongs under it. */
export const Panel=(title,...body)=>h('section',{class:'hp'},h('h3',null,title),body);
export const pairs=rows=>h('dl',{class:'lg-facts'},rows.filter(Boolean).map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,v))));
export const go=(text,route)=>h('a',{class:'lg-go',href:'#/'+route},text,h('span',{'aria-hidden':'true'},' ›'));
/** The one list of scores MFL changed after the games. Statistics keeps it. */
export const CORRECTIONS='#/statistics/stat-corrections';
export const Callout=(kind,...body)=>h('p',{class:'lg-call is-'+kind},...body);
export const asOfDay=d=>snapshotDateLabel(d);
