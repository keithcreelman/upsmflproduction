// The optional sections of Home and the panel that arranges them (R02-1; board f07). Alerts is always first and the spotlight is always shown; the rest can be
// collapsed, and one can be put first. A collapsed section says who collapsed it and opens where it is.
import {h} from '../../lib/dom.js';
import {openDialog} from '../dialog/dialog.js';
export const SECTIONS=Object.freeze([['center','UPS Center'],['news','My team news'],['dates','Coming up'],['snapshot','My team'],['market','Market'],['pulse','UPS Wire']]);
/** right: a link beside the title. first: the owner put this section first. */
export function Section({key,title,right=null,level='h2',collapsed=false,first=false,onOpen,children,head=null}){
 const id='home-'+key,name=id+'-h';
 return h('section',{class:'hsec hopt'+(collapsed?' is-collapsed':'')+(first?' is-first':''),id,'aria-labelledby':name},
  collapsed?h('div',null,h(level,{id:name,class:'hopt-t'},title),h('button',{type:'button',class:'btnlink hopen','data-fk':id+'-open',on:{click:onOpen}},'Collapsed by you · tap to open',h('span',{class:'sr-only'},' '+title)))
  :[head??h('div',{class:'hsec-h'},h(level,{id:name,class:'hopt-t'},title,first?[' ',h('span',{class:'hchip is-info'},'Prioritized by you')]:null),right),h('div',{class:'hopt-b'},children)]);
}
/** The Edit Home panel. away: sections this time of year leaves out unless the owner puts one first. get: the layout now. set: change it. titles: this page's own section names. kept: where the choice is stored, in words. */
export function openEditHome({opener,get,set,reset,titles={},kept,away=[]}){
 const body=h('div',{class:'hedit'}),name=k=>titles[k]??SECTIONS.find(([x])=>x===k)[1];
 const draw=focus=>{
  const {collapsed,pinned}=get();
  const show=([key])=>{const on=!collapsed.includes(key),b=h('button',{type:'button',class:'hswitch',role:'switch','aria-checked':String(on),id:'he-'+key,on:{click:()=>{set({collapsed:on?[...collapsed,key]:collapsed.filter(x=>x!==key)});draw('he-'+key);}}},h('span',{class:'hswitch-t'},name(key)),h('span',{class:'hswitch-w'},away.includes(key)?'Shown in the season, or when it’s first':on?'Open':'Collapsed'),h('span',{class:'hswitch-i','aria-hidden':'true'}));return h('li',null,b);};
  const first=([key,label])=>{const input=h('input',{type:'radio',name:'home-first',id:'hf-'+(key??'none'),'data-no-record':'',on:{change:()=>{set({pinned:key});draw('hf-'+(key??'none'));}}});input.checked=(pinned??null)===key;return h('li',null,h('label',{class:'uradio',for:'hf-'+(key??'none')},input,h('span',null,label)));};
  body.replaceChildren(h('ul',{class:'hedit-list'},h('li',{class:'hedit-fixed'},h('span',null,'Alerts'),h('span',{class:'muted cap'},'Always first · can’t be hidden')),h('li',{class:'hedit-fixed'},h('span',null,'Spotlight'),h('span',{class:'muted cap'},'Always shown, near the top')),SECTIONS.map(show)),
   h('fieldset',{class:'ufieldset'},h('legend',null,'Prioritize one section'),h('ul',{class:'hedit-first',role:'none'},[[null,'None'],...SECTIONS.map(([k])=>[k,name(k)])].map(first))),
   h('div',{class:'hedit-foot'},h('span',{class:'muted cap'},kept),h('button',{type:'button',class:'ubtn',id:'he-reset',on:{click:()=>{reset();draw('he-reset');}}},'Reset to default layout')));
  if(focus)body.querySelector('#'+focus)?.focus();
 };
 draw();
 return openDialog({title:'Edit Home',returnFocus:opener,body,actions:[{label:'Done',variant:'pri'}],onClose:()=>setTimeout(()=>{if(!opener?.isConnected)document.querySelector('[data-fk="home-edit"]')?.focus();})});
}
