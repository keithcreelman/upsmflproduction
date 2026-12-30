// Small pieces the commissioner's pages share: the form, the last step, and how an answer that isn't here yet is said.
import {h} from '../../lib/dom.js';
import {openAction,LiveNotice} from '../kit/kit.js';
import {canSend} from '../kit/act.js';
import {StatePanel} from '../state/state.js';
import {NotConnected} from '../rules/help_more.js';
import {isCommissioner,windowFor,forgetWith} from './access.js';
import {answer,ANSWERS} from './answers.js';
import {TEAMS,nameOf} from './model.js';
export const teamOptions=(first='Choose a team')=>[['',first],...TEAMS.map(id=>[id,nameOf(id)])];
/** note: a few quiet words after the heading. */
export const H=(text,id=null,note=null)=>h('h2',{class:'cm-h',id},text,note?h('small',null,' ',note):null);
export const lines=list=>h('ul',{class:'ut-lines'},list.map(x=>h('li',null,x)));
export const mark=(state,word)=>h('span',{class:'state '+({over:'error',unknown:'not-verified',ok:'confirmed',off:'not-verified',wait:'provisional'}[state]??'')},word);
/** The forms that change something on MFL. The others change the league's own site. */
const ON_MFL=['contract','charge','retired'];
/** Review, one press, a receipt. mfl: whether it goes to MFL. The last step sends nothing in this version, and it asks again who is signed in before it says so. */
export const lastStep=({title,confirm,opener,review,mfl=false})=>windowFor(()=>openAction({title,confirm,opener,
 review:[h('ul',{class:'kit-lines'},review.filter(Boolean).map(t=>h('li',null,t))),mfl?LiveNotice(canSend()):canSend()?null:h('p',{class:'muted'},'Sending is off, so the last step changes nothing.')].filter(Boolean),
 run:async()=>!isCommissioner()?{outcome:'refused',message:'You’re not signed in as the commissioner.'}:canSend()?{outcome:'refused',message:'This isn’t connected to the league yet.'}:{outcome:'sending_off'}}));
/** What was typed, for this visit and this sign-in only. It is never stored. */
const typed=new Map();forgetWith(()=>typed.clear());
export const typedIn=id=>typed.get(id)??{};
/**
 * fields: [{key, label, options? [[value, words]] or (values) => those, rows?, type?, max?, hint?}]. check(values) -> what is wrong, or null.
 * review(values) -> {title, confirm, lines}. again: redraws the page when a choice changes what the other fields offer. submit: instead of the last step.
 */
export function Form({id,fields,label,check,review,again=null,submit=null}){
 if(!typed.has(id))typed.set(id,{});const v=typed.get(id),error=h('p',{role:'alert',class:'cm-error'});
 const nodes=fields.map(f=>{
  const at='cm-'+id+'-'+f.key,options=typeof f.options==='function'?f.options(v):f.options;let el;
  if(options){if(!options.some(o=>o[0]===(v[f.key]??'')))v[f.key]=options[0]?.[0]??'';el=h('select',{id:at,class:'field'},options.map(([value,words])=>h('option',{value,selected:value===v[f.key]},words)));}
  else el=f.rows?h('textarea',{id:at,class:'ufield-input',rows:String(f.rows),maxlength:String(f.max??2000)}):h('input',{id:at,class:'ufield-input',type:f.type??'text',inputmode:f.numeric?'numeric':null,maxlength:f.type?null:String(f.max??120),autocomplete:'off'});
  if(!options)el.value=v[f.key]??'';el.dataset.noRecord='';el.addEventListener(options?'change':'input',()=>{v[f.key]=el.value;error.textContent='';if(options&&f.redraw)again?.();});
  return h('label',{class:'ufield',for:at},f.label,el,f.hint?h('small',{class:'muted cap'},f.hint):null);
 });
 const now=()=>Object.fromEntries(fields.map(f=>[f.key,String(v[f.key]??'').trim()]));
 return h('div',{class:'cm-form',role:'group','aria-label':label},nodes,error,h('div',{class:'filters'},h('button',{type:'button',class:'ubtn pri','data-fk':'cm-go:'+id,on:{click:e=>{
  const values=now(),wrong=check(values);if(wrong){error.textContent=wrong;return;}error.textContent='';
  if(submit)return submit(values,()=>{typed.delete(id);},error);const r=review(values);lastStep({title:r.title,confirm:r.confirm,review:r.lines,mfl:ON_MFL.includes(id),opener:e.currentTarget});}}},label),
  h('button',{type:'button',class:'ubtn','data-fk':'cm-clear:'+id,on:{click:()=>{typed.delete(id);again?.();}}},'Clear')));
}
/** An answer from the league server: drawn when it is here, and said plainly when it isn't. An incomplete list never reads as an empty one. */
export function From(name,draw,what=ANSWERS[name].what){
 const a=answer(name);
 if(a.state==='not_connected')return NotConnected('This site can’t read '+what+' yet. Use the current site for now.');
 if(a.state==='loading')return StatePanel({kind:'loading',title:'Loading '+what+'…'});
 if(a.state!=='ready')return StatePanel({kind:'error',title:a.state==='refused'?'The league server didn’t accept your sign-in for '+what+'.':'Couldn’t load '+what+'.',body:'This doesn’t mean there are none.'});
 return h('div',null,a.whole?null:StatePanel({kind:'stale',title:'This list isn’t complete',body:'Part of it couldn’t be read. Something may be missing.'}),draw(a.data,a.whole));
}
export const nothing=(whole,text)=>whole?h('p',{class:'muted'},text):h('p',{class:'muted'},'Nothing in the part that could be read.');
