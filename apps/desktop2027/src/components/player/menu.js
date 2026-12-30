// A button that names a setting and its value ("Period  Regular season ▾") and opens a short list under it. Escape, a click elsewhere or a choice closes it.
import {h,uid} from '../../lib/dom.js';
let open=null;
const shut=(focus=false)=>{const m=open;if(!m)return;open=null;m.panel.hidden=true;m.button.setAttribute('aria-expanded','false');if(focus)m.button.focus();};
globalThis.document?.addEventListener('keydown',e=>{if(e.key!=='Escape'||!open)return;e.stopImmediatePropagation();e.preventDefault();shut(true);},true);
globalThis.document?.addEventListener('click',e=>{if(open&&!e.composedPath().includes(open.node))shut();});
/**
 * Menu({label, value, items}) → {node, set(value), close()}
 *   items(): what is in the list, drawn each time it opens: {text, on?, pick()} is a choice, a string is a small heading, and a node is put in as it is.
 *   key: names the button, so a page drawn again puts the keyboard back on it.
 *   value null: the button shows its label alone (Export).
 */
export function Menu({label,value=null,items,name=label,key=null}){
 const id=uid('pl-menu'),shown=h('strong',null,value??''),panel=h('div',{id,class:'pl-menu-list',role:'group','aria-label':name,hidden:true});
 const button=h('button',{type:'button',class:'pl-menu-button',id:key,'data-fk':key,'aria-expanded':'false','aria-controls':id,on:{click:()=>{const was=open?.node===node;shut();if(was)return;draw();panel.hidden=false;button.setAttribute('aria-expanded','true');open={node,panel,button};
  panel.classList.toggle('is-end',panel.getBoundingClientRect().right>innerWidth);}}},value===null?h('strong',null,label):[h('span',null,label),' ',shown],h('span',{class:'pl-caret','aria-hidden':'true'},'▾'));
 const node=h('div',{class:'pl-menu'},button,panel);
 const draw=()=>panel.replaceChildren(...items().filter(Boolean).map(x=>typeof x==='string'?h('p',{class:'pl-menu-head'},x):x.nodeType?x:
  h('button',{type:'button',class:'pl-menu-item','aria-pressed':x.on===undefined?null:String(x.on),on:{click:()=>{if(!x.stay)shut(true);x.pick();if(x.stay)draw();}}},x.text,x.note?h('small',null,x.note):null)));
 return {node,button,set:v=>{shown.textContent=v;},close:()=>{if(open?.node===node)shut(true);},redraw:draw};
}
