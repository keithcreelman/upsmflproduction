// Saved views (kept in this browser only, for one franchise) and the file a table can be saved as.
import {h} from '../../lib/dom.js';
import {store} from '../../core/store.js';
import {ownPlace} from '../../core/whose.js';
import {SIM_FRANCHISES} from '../../data/sim_franchises.js';
import {SavedLine} from '../kit/saved.js';
import {PERIODS,POSITION_FILTERS} from './state.js';
import {RATE_PARTS} from '../../data/minimums.js';
import {menu,labeled} from './ui.js';
export const VIEW_LIMIT=20;
const viewKey=id=>'statsViews.'+id,SAVED_IN=['Player stats','Week by week','Consistency','Trends'],words=v=>v===undefined||Array.isArray(v)&&v.every(x=>typeof x==='string');
const isView=v=>v&&typeof v.name==='string'&&v.name&&SAVED_IN.includes(v.section)&&(v.pos==='all'||POSITION_FILTERS.includes(v.pos))&&(['all','free'].includes(v.team)||SIM_FRANCHISES.some(f=>f.id===v.team))&&typeof v.minimum==='boolean'
 &&PERIODS.some(p=>p[0]===v.period?.kind)&&Array.isArray(v.hidden)&&typeof v.sort?.key==='string'&&['asc','desc'].includes(v.sort.dir)&&(v.sort.then===undefined||typeof v.sort.then?.key==='string'&&['asc','desc'].includes(v.sort.then.dir))
 // views saved before these existed don't have them
 &&(v.under===undefined||typeof v.under==='boolean')&&(v.least==null||Number.isInteger(v.least.n)&&Number.isInteger(v.least.of)&&v.least.n>0&&v.least.n<=v.least.of)&&(v.part===undefined||RATE_PARTS.includes(v.part))&&(v.season==null||Number.isInteger(v.season))&&(v.vs==null||Number.isInteger(v.vs))&&(v.set===undefined||typeof v.set==='string')&&(v.listed===undefined||['all','DE','DT','LB','CB','S'].includes(v.listed))&&(v.each===undefined||['total','game'].includes(v.each))&&words(v.groups)&&(v.where===undefined||Array.isArray(v.where)&&v.where.every(w=>typeof w?.key==='string'&&Number.isFinite(w.least)));
/** Saved views for one franchise. Anything unreadable in storage is skipped, never guessed. */
const viewPlace=(id,from)=>{if(from)return {store:from,key:viewKey(id)};const p=ownPlace(store);return {store:p.store,key:p.key(viewKey(id))};};
export const savedViews=(id,from)=>{const p=viewPlace(id,from),v=p.store.get(p.key,[]);return Array.isArray(v)?v.filter(isView):[];};
/** Saves a view under its name. The same name replaces the earlier one; returns false when the list is full. */
export function saveView(id,view,to){const rest=savedViews(id,to).filter(v=>v.name!==view.name);if(rest.length>=VIEW_LIMIT)return false;const p=viewPlace(id,to);p.store.set(p.key,[...rest,view]);return true;}
const removeView=(id,name)=>{const p=viewPlace(id);p.store.set(p.key,savedViews(id).filter(v=>v.name!==name));};
/** The "Saved view" menu: the standard view, the owner's own, and a name for a new one. current: what the button says. describe(view): one short line. */
export function SavedMenu({franchiseId,current,standard,use,capture,describe}){
 const name=h('input',{id:'stats-view-name',class:'field',type:'text',maxlength:'40',autocomplete:'off'}),said=h('p',{class:'muted cap',role:'status'}),list=h('ul',{class:'st-views'}),box=menu(labeled('Saved view',current));
 const fill=()=>{const saved=savedViews(franchiseId);list.replaceChildren(h('li',null,h('button',{type:'button',class:'linklike',on:{click:standard}},'Standard'),h('small',{class:'muted'},'The columns this position opens with')),
  ...(saved.length?saved.map(v=>h('li',null,h('button',{type:'button',class:'linklike',on:{click:()=>use(v)}},v.name),h('small',{class:'muted'},describe(v)),h('button',{type:'button',class:'ubtn sm','aria-label':'Delete saved view '+v.name,on:{click:()=>{removeView(franchiseId,v.name);fill();said.textContent=v.name+' deleted.';name.focus();}}},'Delete'))):[h('li',{class:'muted'},'None of your own yet.')]));};
 const save=()=>{const title=name.value.trim();if(!title){said.textContent='Give the view a name first.';name.focus();return;}
  if(!saveView(franchiseId,{name:title,...capture()})){said.textContent='You have '+VIEW_LIMIT+' saved views. Delete one first.';return;}
  name.value='';fill();said.textContent=title+(store.persistent?' saved.':' saved until you close this page.');};
 name.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();save();}});
 fill();box.classList.add('st-ownviews');box.querySelector('summary').id='stats-views';box.querySelector('.fo-menu-box').append(list,h('label',{class:'fo-field',for:'stats-view-name'},'Name this view',name),h('button',{type:'button',class:'ubtn',on:{click:save}},'Save this view'),said,h('p',{class:'muted cap'},SavedLine('Kept in this browser only.',u=>u.kind==='columns'),' Saves the weeks, position, team, filters, columns and order.'));
 // "Save" in the column menu opens this one with the name ready to type.
 box.ask=()=>{box.open=true;name.focus();};return box;
}
// ---- the file
/** One CSV field. Text a spreadsheet could run as a formula is made plain text. */
export const csvCell=v=>{if(v===null||v===undefined)return '';if(typeof v==='number')return String(v);const t=/^[=+\-@\t\r]/.test(v)?"'"+v:v;return /[",\r\n]/.test(t)?'"'+t.replaceAll('"','""')+'"':t;};
export const csvText=rows=>'\ufeff'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n';
/** The table as rows of text: its as-of lines, its headings, then every matching player in the order shown. A column with no permission or no figures has no `csv`, so it is never in the file. */
export function exportRows({title,asOf,columns,rows,about='UPS scoring only. A blank is no score or no rank, never a zero.'}){
 const shown=columns.filter(c=>c.csv||c.csvColumns),cells=c=>c.csvColumns??[[c.label,c.csv]];
 return [[title],[asOf],[about],[],shown.flatMap(c=>cells(c).map(x=>x[0])),...rows.map(r=>shown.flatMap(c=>cells(c).map(x=>x[1](r))))];
}
export function download(name,text){
 const a=h('a',{href:URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'})),download:name,hidden:true});
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
/** The Export menu. make() writes the file; left: names of the columns on screen that stay out of it, or null when the file is the page's tables as shown. */
export function ExportMenu(make,left=()=>[]){
 const said=h('p',{class:'muted cap'},left?null:'The tables on this page, as they are shown.'),box=menu('Export',h('button',{type:'button',class:'ubtn',id:'stats-export',on:{click:()=>{make();box.open=false;box.querySelector('summary').focus();}}},'Table as a CSV file'),said);
 box.addEventListener('toggle',()=>{if(box.open&&left){const out=left();said.textContent='Every player that matches, in this order.'+(out.length?' Left out because they aren’t cleared or have no figures: '+out.join(', ')+'.':' Every column shown is cleared for the file.');}});
 box.classList.add('st-right');return box;
}
