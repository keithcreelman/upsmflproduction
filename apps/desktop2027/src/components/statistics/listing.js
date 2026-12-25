// A sortable list with its own footer: which rows are shown out of how many, and a button for the rest. Every list in Trends, Compare's sources, Records and Stat corrections is this one.
import {h} from '../../lib/dom.js';
import {Grid} from './grid.js';
export const PAGE=25;
/** Unknown values go last, whichever way the column is sorted. ties: a second value, highest first and unknown last. */
export function ordered(rows,columns,{key,dir},ties=null){
 const value=columns.find(c=>c.key===key)?.value;if(!value)return rows;
 const sign=dir==='desc'?-1:1;
 return [...rows].sort((a,b)=>{const x=value(a)??null,y=value(b)??null;if(x===null||y===null){if(x!==y)return x===null?1:-1;}else if(x!==y)return (typeof x==='string'?x.localeCompare(y):x-y)*sign;if(!ties)return 0;const p=ties(a)??null,q=ties(b)??null;return p===null||q===null?(p===q?0:p===null?1:-1):q-p;});
}
/** columns: DataTable columns, plus value(row) where it can be sorted. place: a record that keeps {sort} while the page is open. extra: facts after the count. */
export function Listing({caption,columns,rows,place,mine,page=PAGE,ties=null,tableClass='',empty='Nothing matches these choices.',extra=[],noun='rows'}){
 const out=h('div',{class:'fo-results'}),foot=h('p',{class:'st-foot',role:'status'}),more=h('div',{class:'player-more'});let shown=page;
 const cols=columns.map(c=>c.value?{...c,sortable:true,sortValue:()=>0}:c);
 function draw(focus){
  const list=ordered(rows,columns,place.sort,ties),part=list.slice(0,shown);
  out.replaceChildren(part.length?Grid({caption,tableClass:'st-ledger '+tableClass,columns:cols,rows:part,sort:place.sort,mineKey:mine??(()=>false),onSort:s=>{place.sort=s;draw(s.key);}}):h('p',{class:'muted'},empty));
  foot.replaceChildren(h('span',null,h('b',null,part.length?'Rows 1–'+part.length+' of '+list.length+' shown':'No '+noun)),...extra.filter(Boolean).map(x=>h('span',null,x)));
  more.replaceChildren(...(list.length>part.length?[h('button',{type:'button',class:'ubtn sm',on:{click:()=>{shown+=page;draw();}}},'Show '+Math.min(page,list.length-part.length)+' more')]:[]));
  if(focus)out.querySelector('.sortbtn[data-k="'+focus+'"]')?.focus();
 }
 draw();return h('div',{class:'st-listing'},out,h('div',{class:'st-about st-count'},foot,more));
}
