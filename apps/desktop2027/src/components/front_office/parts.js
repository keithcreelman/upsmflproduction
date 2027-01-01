// Pieces the Front Office tabs share. Player names always open the shared profile; money always comes from the data modules.
import {h} from '../../lib/dom.js';
import {Money} from '../money/money.js';
import {PlayerButton} from '../player/parts.js';
import {openPlayerProfile} from '../player/profile.js';
import {EN_DASH,moneyExact} from '../../format/index.js';
export const money=(value,compact=false)=>Money({value,compact});
/** Whole thousands read "$44K". Anything else is written out, so $13,500 never becomes "$14K". */
export const shortMoney=value=>Money({value,compact:Number.isFinite(value)&&value%1000===0});
export const none=words=>h('span',{class:'muted'},h('span',{'aria-hidden':'true'},EN_DASH),h('span',{class:'sr-only'},words));
export const Name=(row,opts)=>PlayerButton(row.player,(p,opener)=>openPlayerProfile(p.id,opener),opts);
export const Chip=(text,tone)=>h('span',{class:'fo-chip'+(tone?' '+tone:'')},text);
/** A signed amount with the sign in words for a screen reader: a credit gives room back. */
export const signed=value=>Number.isFinite(value)?h('span',{class:'num'},(value>0?'+':'')+moneyExact(value)):money(null);
export const field=(label,id,options,selected,onChange)=>h('label',{class:'fo-field',for:id},label,h('select',{id,class:'field',on:{change:e=>onChange(e.target.value)}},options.map(([value,text])=>h('option',{value,selected:value===selected},text))));
export const block=(title,...children)=>h('section',{class:'fo-block'},h('h3',null,title),children);
export const facts=pairs=>h('dl',{class:'fo-facts'},pairs.filter(Boolean).map(([label,value,note])=>h('div',null,h('dt',null,label),h('dd',null,value,note?h('small',{class:'muted'},note):null))));
