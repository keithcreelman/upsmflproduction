// Two pieces the auction-contract page is built from: a salary box and the list of checks. The rules live in src/data; nothing here decides one.
import {h} from '../../lib/dom.js';
import {LIMITS} from '../../data/restructure.js';
export {typeWords} from './starts.js';
/** A salary box. onInput gets whole dollars, or null while what is typed isn't a number. */
export const salaryBox=(id,label,value,onInput,describedBy)=>h('label',{class:'fo-field',for:id},label,h('input',{id,class:'field num',type:'number',inputmode:'numeric',min:LIMITS.step,step:LIMITS.step,value,'aria-describedby':describedBy||null,on:{input:e=>{const t=e.target.value.trim();onInput(/^\d+$/.test(t)?Number(t):null);}}}));
/** checks: [ok (true, false, or null for not known), words]. The result is in words, never color alone. */
export const Checks=(checks,id)=>h('ul',{class:'fo-checks',id,'aria-live':'polite'},checks.filter(Boolean).map(([ok,text])=>h('li',{class:ok===true?'ok':ok===false?'no':'open'},h('strong',null,ok===true?'OK':ok===false?'Fix this':'Not known'),' ',text)));
