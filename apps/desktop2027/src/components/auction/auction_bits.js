// Small pieces the Prepare, Results and History pages share.
import {h} from '../../lib/dom.js';
import {FranchiseCell} from '../cell/cell.js';
import {openPlayerProfile} from '../player/profile.js';
import {sectionHref} from '../kit/kit.js';
import {franchiseById} from '../../data/sim_franchises.js';
export {SectionHead} from '../../live_rooms/auction_parts.js';
export const fname=id=>franchiseById(id).name;
/** The team's name opens its own page. */
export const teamLink=id=>FranchiseCell({franchise:franchiseById(id),href:sectionHref('league','Franchises')+'/'+id});
export const quiet=text=>h('span',{class:'muted'},text);
/** A dash on screen and words for a screen reader: there is nothing to give, and here is why. */
export const dash=why=>h('span',{class:'muted'},h('span',{'aria-hidden':'true'},'–'),h('span',{class:'sr-only'},why));
export const link=(text,href)=>h('a',{class:'ulink',href},text);
export const kv=rows=>h('dl',{class:'ar-kv'},rows.filter(Boolean).map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,v))));
/** His name, which opens his profile, with his position and NFL team after it. A player this copy has no page for is plain text. */
export const playerCell=(r,snapshot,{place=true}={})=>h('span',{class:'dr-player ar-name'},r.player?h('button',{type:'button',class:'ubtn fo-player','data-fk':'p:'+r.playerId,on:{click:e=>openPlayerProfile(r.playerId,e.currentTarget,{snapshot})}},r.name??'Name not listed'):h('b',null,r.name??'Name not listed'),place?h('span',{class:'ar-ps'},[r.pos??'Position not listed',r.player?.team].filter(Boolean).join(' · ')):null);
export const pill=(key,text,on,press)=>h('button',{type:'button',class:'ubtn sm','data-fk':key,'aria-pressed':String(on),on:{click:press}},text);
/** One bar for each row, all on one scale from zero. The number is beside its bar, so the drawing is hidden from screen readers. rows: [{label, value, text, mine}] */
export function Bars(rows,name){
 const NS='http://www.w3.org/2000/svg',top=Math.max(0,...rows.map(r=>r.value).filter(Number.isFinite));
 return h('ul',{class:'ar-bars','aria-label':name},rows.map(r=>{
  const svg=document.createElementNS(NS,'svg'),bar=document.createElementNS(NS,'rect');svg.setAttribute('aria-hidden','true');svg.setAttribute('width','100%');bar.setAttribute('height','100%');bar.setAttribute('width',(top&&Number.isFinite(r.value)?r.value/top*100:0)+'%');svg.append(bar);
  return h('li',{class:r.mine?'is-mine':null},h('span',null,r.label),svg,h('b',null,r.text));}));
}
/** rows in the order asked for. value: {key: row → word, number or null}. What isn't known goes last either way; a tie keeps the order of `then`. */
export function inOrder(rows,{key,dir},value,then=()=>0){
 const v=value[key],sign=dir==='desc'?-1:1;
 return rows.slice().sort((a,b)=>{const x=v(a),y=v(b);return x===y?then(a,b):x===null||x===undefined?1:y===null||y===undefined?-1:(typeof x==='string'?x.localeCompare(y):x-y)*sign;});
}
