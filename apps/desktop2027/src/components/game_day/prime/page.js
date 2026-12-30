// Prime Time: the whole league's week in one place. The big spot, every scoring moment, the six matchups, the high-score race, All-Play and the NFL games.
// It draws a world (src/plays/world.js) and doesn't know whether that is this week from MFL or a finished week played back.
// Each part is drawn again only when what it shows has changed, so a list someone is reading or a menu they opened stays put.
import {h} from '../../../lib/dom.js';
import {Segmented} from '../../controls/controls.js';
import {keepPlace} from '../../../lib/keep_place.js';
import {featured,weigh} from '../../../plays/moments.js';
import {openWindow} from '../window.js';
import {isCommissioner} from '../../commissioner/access.js';
import {Stage,Details,heading,situation,gameName} from './moment.js';
import {Feed,FeedTools,shown,PAGE} from './feed.js';
import {Matchups,PairOpen,Race,Games,ScoringChecks} from './sides.js';
/** What an owner has picked, kept for the visit. */
export const freshUi=()=>({filter:'all',big:false,bench:false,game:null,pair:null,year:false,games:'all',open:new Set(),wide:new Set(),held:null,more:PAGE,tab:'plays',stage:null});
const DWELL=7000,TABS=[['plays','Plays'],['matchups','Matchups'],['race','All-Play'],['games','NFL games']];
/**
 * PrimePage({ui, id, snapshot, bios, onPoints, onBox, quiet, empty}) → {node, show(world)}. Call show each time the world has moved on.
 *   bios(ids) → id → photo and number   onPoints(playerId, opener)   onBox(game, opener) or null   quiet(world): the big spot's words when there is nothing to feature
 */
export function PrimePage({ui,id,snapshot,bios=()=>()=>null,onPoints,onBox=null,quiet,empty}){
 let world=null;const parts=new Map(),part=(name,cls='')=>{const node=h('div',{class:('pt-part pt-p-'+name+' '+cls).trim()});parts.set(name,{node,mark:null});return node;};
 const node=h('div',{class:'pt-page','data-tab':ui.tab},part('mine'),part('stage'),part('tabs'),part('strip'),h('div',{class:'pt-cols'},h('section',{class:'pt-main','aria-labelledby':'pt-h-feed'},h('h3',{id:'pt-h-feed'},'Play by play'),part('tools'),part('feed')),h('div',{class:'pt-rail'},part('race'),part('games'),part('checks'))));
 const paint=(name,mark,build)=>{const p=parts.get(name);if(p.mark===mark)return;p.mark=mark;keepPlace(p.node,null,()=>p.node.replaceChildren(...[build()].flat().filter(Boolean)),()=>p.node);};
 // someone has read down the list: what is new waits behind Catch Up
 const reading=()=>{const top=parts.get('feed').node.getBoundingClientRect();return node.isConnected&&parts.get('feed').mark!==null&&top.height>0&&top.top<0;};
 const set=(change,focus=null)=>{const {top,...rest}=change;Object.assign(ui,rest);if(['filter','big','bench','game','pair'].some(k=>k in rest))Object.assign(ui,{more:PAGE,held:null});node.dataset.tab=ui.tab;const f=parts.get('feed').node;if(top)f.scrollIntoView({block:'start',behavior:'instant'});draw();
  if(focus)node.querySelector('[data-fk="'+CSS.escape(focus)+'"]')?.focus({preventScroll:true});if(top&&!f.contains(document.activeElement))f.querySelector('button')?.focus({preventScroll:true});};
 const details=item=>openWindow({title:heading(item),returnFocus:document.activeElement,body:h('div',{class:'gd-dialog pt-window'},h('p',{class:'gd-soft'},[gameName(world,item.game),situation(item)].filter(Boolean).join(' · ')),Details({world,item,mine:id,bench:true,onPoints}))});
 /** The big spot keeps a moment long enough to read, unless one that matters far more comes along. */
 function pick(){
  const best=featured(world.items(),world.at(),[id]),now=ui.stage?world.item(ui.stage.key):null;if(!best||best===now)return now??best;
  if(now&&now.at<=world.at()&&performance.now()-ui.stage.since<DWELL&&(ui.stage.asked||weigh(best)<now.weight+3))return now;ui.stage={key:best.key,since:performance.now()};return best;
 }
 function draw(){
  const table=world.table(),line=JSON.stringify(table),games=world.games().map(g=>[g.state,g.q,g.clock,g.words,g.awayScore,g.homeScore]).join('|'),mine={world,ui,id,set,onPoints},item=pick(),bio=bios(item?[...(item.what??item.credits)].filter(c=>c.starter).slice(0,1).map(c=>c.id):[]),pic=item?bio((item.what??item.credits).find(c=>c.starter)?.id):null;
  paint('stage',item?item.key+'|'+item.credits.length+'|'+JSON.stringify(pic):'-'+quiet(world),()=>Stage({world,item,mine:id,bio,onDetails:details,quiet:quiet(world)}));
  paint('mine',line,()=>Matchups({...mine,only:true}));
  paint('tabs',ui.tab,()=>Segmented({name:'pt-tab',label:'Show',options:TABS.map(([v,label])=>({id:v,label})),value:ui.tab,onChange:v=>set({tab:v},'pt-tab:'+v)}));
  paint('strip',line+ui.pair+(ui.pair?world.at():''),()=>[Matchups(mine),PairOpen(mine)]);
  if(ui.held===null&&reading())ui.held=parts.get('feed').at;
  const list=shown(world,ui,id),told=ui.held===null?list[0]?.at:ui.held;parts.get('feed').at=told??world.at();
  paint('tools',[ui.filter,ui.big,ui.bench,ui.game,ui.pair,world.games().length].join(),()=>FeedTools(mine));
  paint('feed',[list.length,list[0]?.key,list[0]?.credits.length,ui.held,ui.more,ui.filter,ui.big,ui.bench,ui.game,ui.pair,[...ui.open].join()].join('|'),()=>Feed({...mine,list,empty:empty(world,ui)}));
  paint('race',line+ui.year,()=>Race({...mine,snapshot}));
  paint('games',games+line+ui.games+ui.game+[...ui.wide].join(),()=>Games({...mine,onBox}));
  paint('checks',isCommissioner()&&world.checked?JSON.stringify(world.exceptions()):'',()=>isCommissioner()&&world.checked?ScoringChecks(mine):null);
 }
 return {node,show(w){world=w;draw();}};
}
