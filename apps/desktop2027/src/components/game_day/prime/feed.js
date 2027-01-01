// Every moment of the week, newest first. One NFL play is one entry, whoever it scored for. New entries never move what an owner is reading: they wait behind Catch Up.
import {h} from '../../../lib/dom.js';
import {Segmented} from '../../controls/controls.js';
import {fname} from '../../league/season_model.js';
import {etDayClock} from '../../../live/when.js';
import {Mark,signed,tone} from '../bits.js';
import {Details,NameButton,Change,Pic,heading,effects,gameName,reached,pts} from './moment.js';
/** 'Sun 3:56 PM' */
const clockAt=s=>etDayClock(s*1000).replace(/ ET$/,'');
export const PAGE=40,FILTERS=Object.freeze([['all','All'],['mine','My franchise'],['match','My matchup']]);
const people=(i,bench)=>(i.kind==='correction'?i.what:i.credits).filter(c=>c.starter||bench);
/** The entries this owner asked for, newest first. pair: one UPS matchup picked on the page, in place of the filter. */
export function shown(world,ui,id){
 const foe=world.pairs.filter(p=>p.a===id||p.b===id).flatMap(p=>[p.a,p.b]),want=ui.pair?ui.pair.split('-'):ui.filter==='mine'?[id]:ui.filter==='match'?(foe.length?foe:[id]):null,out=[];
 const items=world.items();for(let k=items.length-1;k>=0;k--){const i=items[k],who=people(i,ui.bench);if(!who.length||ui.big&&!i.significant||ui.game&&i.game!==ui.game||want&&!who.some(c=>want.includes(c.franchise)))continue;out.push(i);}return out;
}
function Entry({world,item:i,ui,id,set,onPoints,delay}){
 const who=people(i,ui.bench),open=ui.open.has(i.key),news=effects(i,id).filter(n=>n.big),g=gameName(world,i.game),title=heading(i);
 return h('li',{class:['pt-entry',i.significant?'is-big':null,who.some(c=>c.franchise===id&&c.starter)?'is-mine':null].filter(Boolean).join(' '),'data-key':i.key},
  h('div',{class:'pt-when'},h('b',null,clockAt(i.happened&&i.kind==='play'?i.happened:i.at)),h('small',null,g?g.replace(' at ','–'):null),i.q||i.clock?h('small',null,i.q?(i.q>4?'OT':'Q'+i.q)+(i.clock?' '+i.clock:''):i.clock):null,
   h('button',{type:'button',class:'gd-link pt-more','data-fk':'pt-entry:'+i.key,'aria-expanded':String(open),'aria-label':(open?'Hide':'Show')+' details, '+who.map(c=>world.people[c.id].name).join(', ')+', '+clockAt(i.at),on:{click:()=>{open?ui.open.delete(i.key):ui.open.add(i.key);set({},'pt-entry:'+i.key);}}},open?'Hide details':'Details')),
  h('div',{class:'pt-what'},i.significant||i.kind==='correction'?h('strong',{class:'pt-tag'},title):null,
   h('ul',null,who.map(c=>h('li',{class:c.starter?null:'is-bench'},Mark(c.franchise),Pic(world,c.id),h('span',null,NameButton(world,c.id),h('small',null,c.say+reached(i,c.id)+(c.starter?'':' · bench, doesn’t count')),i.kind==='correction'?Change(c):null),h('b',{class:['pt-pts',tone(i.kind==='correction'?c.total:c.points)==='gd-down'?'gd-down':null].filter(Boolean).join(' ')},i.kind==='correction'?signed(c.total):pts(c.points))))),
   i.changed?h('p',{class:'pt-tags'},h('span',null,'Scored differently later: see the correction at '+clockAt(i.changed))):null,
   i.explained?.length?h('p',{class:'pt-tags'},h('span',null,'Explained since by the play at '+clockAt(world.item(i.explained[0].by)?.happened??i.explained[0].at))):null,
   news.length?h('p',{class:'pt-tags'},news.map(n=>h('span',null,n.text))):null,
   open?Details({world,item:i,mine:id,bench:ui.bench,onPoints,delay:i.happened&&i.kind==='play'?i.at-i.happened:null}):null));
}
/** The filters, fixed in place while the list under them changes. */
export function FeedTools({world,ui,id,set}){
 const foe=world.pairs.some(p=>p.a===id||p.b===id),check=(key,label,fk)=>h('label',{class:'fo-display-option'},h('input',{type:'checkbox','data-fk':fk,id:fk,checked:ui[key],on:{change:e=>set({[key]:e.target.checked},fk)}}),label);
 return h('div',{class:'pt-tools'},ui.pair?h('p',{class:'pt-picked'},h('b',null,ui.pair.split('-').map(fname).join(' and ')),' ',h('button',{type:'button',class:'gd-link','data-fk':'pt-pair-off',on:{click:()=>set({pair:null},'pt-filter:all')}},'Show everyone')):Segmented({name:'pt-filter',label:'Whose plays',options:FILTERS.filter(([v])=>foe||v!=='match').map(([v,label])=>({id:v,label})),value:ui.filter,onChange:v=>set({filter:v},'pt-filter:'+v)}),
  h('select',{'aria-label':'NFL game',id:'pt-game','data-fk':'pt-game',on:{change:e=>set({game:e.target.value||null},'pt-game')}},h('option',{value:'',selected:!ui.game},'All NFL games'),world.games().map(g=>h('option',{value:g.id,selected:ui.game===g.id},g.away+' at '+g.home))),check('big','Big moments only','pt-big'),check('bench','Include bench','pt-bench'));
}
/** list: from shown(). held: the newest entry that may be on screen; anything newer waits. */
/** left: when this owner last looked, so the list can say where he left off. */
export function Feed({world,list,ui,id,set,onPoints,empty,left=null}){
 const cut=ui.held===null?0:list.findIndex(i=>i.at<=ui.held),waiting=cut<0?list.length:cut,here=list.slice(waiting,waiting+ui.more),mark=left===null?-1:here.findIndex(i=>i.at<=left);
 return h('div',{class:'pt-feed'},waiting?h('div',{class:'pt-catch-row'},h('button',{type:'button',class:'ubtn pri pt-catch','data-fk':'pt-catch',on:{click:()=>set({held:null,top:true},'pt-catch')}},'Catch Up: '+waiting+' new')):null,
  here.length?h('ol',{class:'pt-list'},here.flatMap((i,k)=>[k&&k===mark?h('li',{class:'pt-left-off'},'You left off here, '+clockAt(left)):null,Entry({world,item:i,ui,id,set,onPoints})])):h('p',{class:'gd-soft'},empty),list.length>waiting+ui.more?h('button',{type:'button',class:'ubtn','data-fk':'pt-older',on:{click:()=>set({more:ui.more+PAGE},'pt-older')}},'Show earlier plays'):null);
}
