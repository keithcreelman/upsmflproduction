// Small pieces every Rookie Draft page shares.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {FranchiseCell} from '../cell/cell.js';
import {Money} from '../money/money.js';
import {openPlayerProfile} from '../player/profile.js';
import {franchiseById,SIM_FRANCHISES} from '../../data/sim_franchises.js';
import {searchKey} from '../../data/player_index.js';
import {snapshotDateLabel} from '../../format/index.js';
import {placesText} from '../game_day/playoffs/words.js';
export const team=id=>FranchiseCell({franchise:franchiseById(id)}),fname=id=>franchiseById(id).name;
export const range=r=>r.min===r.max?Money({value:r.min}):h('span',{class:'dr-range'},Money({value:r.min}),' to ',Money({value:r.max}));
export const fact=(label,value,note)=>h('div',null,h('dt',null,label),h('dd',null,value),note?h('dd',{class:'muted cap'},note):null);
/** Older lists wrote names last name first. */
export const spoken=name=>{const [last,first]=String(name).split(', ');return first?first+' '+last:name;};
export const select=(id,label,options,value,change)=>h('label',{class:'fo-field',for:id},label,h('select',{id,class:'field',on:{change:e=>change(e.target.value)}},options.map(([v,t])=>h('option',{value:v,selected:String(v)===String(value)},t))));
export const search=(id,label,change,value='',inside=false)=>h('label',{class:'fo-field',for:id},inside?h('span',{class:'sr-only'},label):label,h('input',{id,type:'search',class:'field',value,placeholder:inside?label:null,on:{input:e=>change(searchKey(e.target.value))}}));
export const heading=(text,id)=>h('h2',{class:'dr-h',id:id??null,tabindex:id?'-1':null},text);
/** A block's title with where it came from and when it was read, beside it. */
export const sourced=(text,source,id)=>h('div',{class:'dr-head'},heading(text,id),h('p',{class:'dr-src'},source));
export const readOn=date=>date?'read '+snapshotDateLabel(date):'date not recorded';
/** Label and value lines, as the boards draw them. */
export const lines=rows=>h('dl',{class:'dr-lines'},rows.filter(Boolean).map(([k,v,cls])=>h('div',null,h('dt',null,k),h('dd',{class:cls??null},v))));
export const quiet=text=>h('span',{class:'muted'},text);
export const button=(label,onClick,{pri,disabled,name,fk}={})=>h('button',{type:'button',class:'ubtn'+(pri?' pri':''),disabled:disabled?true:null,'aria-label':name??null,'data-fk':fk??null,on:{click:onClick}},label);
export const teams=SIM_FRANCHISES.map(f=>[f.id,f.name]);
/** A DataTable that becomes a list of labeled lines on a phone, so nothing is hidden and nothing scrolls sideways. */
export const StackTable=({columns,tableClass='',...rest})=>DataTable({...rest,tableClass:'dt-text dr-wide dr-stack '+tableClass,columns:columns.map(c=>{const draw=c.render??(r=>r[c.key]);return c.id0||c.bare?c:{...c,render:r=>{const v=draw(r);return v==null||v===''?v:[h('span',{class:'dr-lab','aria-hidden':'true'},c.label),h('span',{class:'dr-val'},v)];}};})});
/** Where a pick can land, in words, and how sure that is. */
export const STATE_WORDS=Object.freeze({open:'Depends on games still to play',provisional:'Scores can still be corrected',settled:'Settled by the playoffs',tied:'A tied game has to be settled',unknown:'Set by the playoffs',draw:'Random draw before the draft'});
export const spot=p=>h('span',{class:'dr-spot',dataset:{state:p.state}},h('b',null,p.places?placesText(p.places,p.round??1):p.state==='draw'?'Not drawn yet':'Not known yet'),h('small',{class:'muted'},STATE_WORDS[p.state]));
/** A player's name: a button when his profile is here, plain text when it isn't. */
export const playerName=(id,name,snapshot,index)=>index?.byId.has(id)?h('button',{type:'button',class:'ubtn fo-player',on:{click:e=>openPlayerProfile(id,e.currentTarget,{snapshot})}},index.byId.get(id).name??spoken(name)):spoken(name);
/** Whose pick it was: the team name used then, and what that owner's team is called now. */
export function madeByCell(p){
 if(!p.franchiseId)return quiet('Team not matched');
 const now=p.owner&&p.owner[0]!=='x'?fname(p.owner):null;
 return p.teamName===now?team(p.owner):h('span',{class:'dr-from'},p.teamName,h('small',{class:'muted'},now?'now '+now:'owner no longer in UPS'));
}
export const ownerName=(row)=>row.former?row.label:fname(row.owner);
export function saveFile(name,text,type='text/csv;charset=utf-8'){
 const url=URL.createObjectURL(new Blob([text],{type})),a=h('a',{href:url,download:name,hidden:true});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
/** Redraws a part of the page and puts the keyboard back where it was, by data-fk. */
export function redraw(node,parts,fallback){
 const key=node.contains(document.activeElement)?document.activeElement.getAttribute('data-fk'):null,had=node.contains(document.activeElement);
 node.replaceChildren(...parts.flat(Infinity).filter(Boolean));
 if(!had)return;const next=key&&node.querySelector('[data-fk="'+CSS.escape(key)+'"]:not([disabled])');(next||fallback?.())?.focus({preventScroll:true});
}
