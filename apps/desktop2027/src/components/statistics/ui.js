// The Statistics section's own pieces, in the approved shape: position chips, a control line of small labeled choices, the line that says who is counted,
// a short help note, a boxed table, a state in words, and the line that says how fresh each source is. No reads and no rules here.
import {h} from '../../lib/dom.js';
import {STATE,snapshotDateLabel} from '../../format/index.js';
import {sectionHref} from '../kit/kit.js';
import {LEAGUE} from '../../data/league_now.js';
import {pendingScores} from '../standings/as_of.js';
import {POSITION_FILTERS} from './state.js';

const press=(value,options,change,cls)=>options.map(([v,t,off])=>h('button',{type:'button',class:'ubtn sm '+cls,'aria-pressed':String(v===value),disabled:Boolean(off),title:off||null,dataset:{value:v},on:{click:()=>change(v)}},t));
/** The approved position row: offense, kicking, defense, each set apart. `flex` leaves the two groups out where a view needs one position. */
export function positionBar(value,change,{flex=true,all=false,held=false}={}){
 const names=v=>v.replace('Flex-O','Flex·O').replace('Flex-IDP','Flex·IDP'),part=list=>press(value,list.filter(p=>flex||!p.startsWith('Flex')).map(p=>[p,names(p)]),change,'st-chip');
 const at=p=>POSITION_FILTERS.indexOf(p),gap=()=>h('span',{class:'st-gap','aria-hidden':'true'});
 return h('div',{class:'st-positions'+(held?' is-held':''),role:'group','aria-label':'Position'},part(POSITION_FILTERS.slice(0,at('PK'))),gap(),part(POSITION_FILTERS.slice(at('PK'),at('DL'))),gap(),h('span',{class:'st-defense'},part(POSITION_FILTERS.slice(at('DL')))),all?[gap(),press(value,[['all','All']],change,'st-chip')]:null);
}
/** A labeled choice: the small label and the value on one line, as one control. */
export const choice=(id,label,options,value,change)=>h('label',{class:'st-choice',for:id},h('small',null,label),h('select',{id,on:{change:e=>change(e.target.value)}},options.map(([v,t,off])=>h('option',{value:v,selected:String(v)===String(value),disabled:Boolean(off)},t))));
/** A label and a value in the same shape, for something this view doesn't let anyone change. */
export const fixed=(label,value)=>h('span',{class:'st-choice is-fixed'},h('small',null,label),h('span',null,value));
/** Words beside a box's title. */
export const sub=(...words)=>h('p',{class:'st-boxnote st-sub'},words);
/** Two or three choices side by side, one of them on. */
export const segment=(label,options,value,change)=>h('div',{class:'st-segment',role:'group','aria-label':label},h('small',{'aria-hidden':'true'},label),press(value,options,change,'st-part'));
/** A menu's own button text: the small label, then what is chosen. */
export const labeled=(label,value)=>[h('small',null,label),h('span',{class:'st-chosen'},value)];
export const controls=(...items)=>h('div',{class:'st-line'},items);
export const spring=()=>h('span',{class:'st-spring','aria-hidden':'true'});
/** A menu that opens under its own button, with Escape to close it. One that would run off the right side lines up with the button's right edge instead. */
export function menu(label,...content){
 const box=h('div',{class:'fo-menu-box'},content),m=h('details',{class:'fo-menu st-menu',on:{keydown:e=>{if(e.key==='Escape'&&m.open){e.stopPropagation();m.open=false;m.querySelector('summary').focus();}}}},h('summary',{class:'ubtn sm'},label),box);
 // Its size changes when it opens and when a list inside it grows, so its place is worked out each time.
 new ResizeObserver(()=>{m.classList.remove('is-end');if(m.open&&box.getBoundingClientRect().right>document.documentElement.clientWidth)m.classList.add('is-end');}).observe(box);
 return m;
}
/** "Money measures", "How ranks work": the explanation stays closed until it is asked for. rows: [[term, words]]. */
export const help=(label,rows,more='Methods')=>{const m=menu(label,h('dl',{class:'st-help'},rows.map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,v)))),more?h('a',{class:'ulink',href:sectionHref('statistics',more)},'All methods'):null);m.classList.add('st-helper');return m;};
/** Who is counted. Facts on one line, the help at the end. */
export const about=(...items)=>h('div',{class:'st-about'},items.filter(Boolean).map(x=>x instanceof Node&&x.classList.contains('st-helper')?x:h('span',null,x)));
export const box=(title,...content)=>h('section',{class:'st-box'},h('h2',null,title),content);
const STATES={na:['not-available',STATE.NOT_AVAILABLE],review:['estimate st-review','Source review'],held:['provisional','Held'],stored:['not-available','Not stored'],verify:['not-verified','Not verified'],dev:['provisional','In development'],prov:['provisional','Provisional'],susp:['not-verified','Suspended'],withheld:['error st-withheld-word','Withheld'],shown:['actual','Shown'],partly:['provisional','Incomplete']};
/** A state in words: never a zero and never an empty cell. */
export const stateWord=(kind,text)=>h('span',{class:'state '+STATES[kind][0]},text??STATES[kind][1]);
/** A column we have a place for and no figures: a dash with the reason said aloud. */
export const noFigure=(why='Not available')=>h('span',{class:'muted'},h('span',{'aria-hidden':'true'},'—'),h('span',{class:'sr-only'},why));
const day=at=>snapshotDateLabel(at.slice(0,10));
/** How fresh each source is, and who it comes from. The scores are called final only when every week of them was read after its corrections closed. */
export function freshness(index,book,s=LEAGUE){
 const reads=index.everyoneReads,last=reads?.at(-1),through=index.everyoneThrough??index.through,open=index.past||s?.season!==index.season?[]:pendingScores(s,through),dot=()=>h('i',{class:'st-dot-ok','aria-hidden':'true'});
 return h('div',{class:'st-fresh'},h('span',null,open.length?null:dot(),(last?'As of '+snapshotDateLabel(last.day)+' · ':'')+'MFL weekly scores through Week '+through+(open.length?' · '+open.join(' · '):index.missing?'':' (final)')),
  book?h('span',null,dot(),'As of '+day(book.read.box)+' · nflverse NFL box scores through Week '+book.seasons[book.season].through):null,
  h('span',{class:'st-credit'},book?'Data: nflverse (CC BY 4.0) · UPS scoring from MFL':'UPS scoring from MFL'));
}
