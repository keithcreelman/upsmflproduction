// Prime Time: the whole league's week in one place. The big spot, every scoring moment, the six matchups, the high-score race, All-Play and the NFL games.
// It draws a world (src/plays/world.js) and doesn't know whether that is this week from MFL or a finished week played back.
// Each part is drawn again only when what it shows has changed, so a list someone is reading or a menu they opened stays put.
import {h} from '../../../lib/dom.js';
import {Segmented} from '../../controls/controls.js';
import {keepPlace} from '../../../lib/keep_place.js';
import {featured,weigh} from '../../../plays/moments.js';
import {openWindow} from '../window.js';
import {isCommissioner} from '../../commissioner/access.js';
import {Away,AWAY,look} from './away.js';
import {Stage,StageTools,Details,heading,situation,gameName} from './moment.js';
import {Feed,FeedTools,shown,PAGE} from './feed.js';
import {Matchups,PairOpen,Race,Games,ScoringChecks} from './sides.js';
import {sectionHref} from '../../kit/kit.js';
/** What an owner has picked, kept for the visit. */
export const freshUi=()=>({filter:'all',big:false,bench:false,game:null,pair:null,year:false,games:'all',open:new Set(),wide:new Set(),held:null,more:PAGE,tab:'plays',stage:null,hold:null,away:null});
const DWELL=7000,TABS=[['plays','Plays'],['matchups','Matchups'],['race','All-Play'],['games','NFL games']];
/**
 * PrimePage({ui, id, snapshot, bios, onPoints, onBox, quiet, empty}) → {node, show(world, given)}. Call show each time the world has moved on; given: newer versions of what it was made with.
 * Keep the same page while the same thing is on screen, so a reader's place, an open menu and Catch Up survive the site drawing itself again.
 *   visit {get, set}: where this owner's last look is kept, so a page opened later can say what he missed   links: whether the league's other Game Day pages show this same week
 *   bios(ids) → id → photo and number   onPoints(playerId, opener)   onBox(game, opener) or null   quiet(world): the big spot's words when there is nothing to feature
 */
export function PrimePage({ui,id,...first}){
 let world=null,o={bios:()=>()=>null,onBox:null,visit:null,links:true,...first};const onPoints=(...a)=>o.onPoints(...a),onBox=(...a)=>o.onBox?.(...a);
 const parts=new Map(),part=(name,cls='')=>{const node=h('div',{class:('pt-part pt-p-'+name+' '+cls).trim()});parts.set(name,{node,mark:null});return node;};
 const node=h('div',{class:'pt-page','data-tab':ui.tab},part('mine'),part('away'),h('div',{class:'pt-cols'},h('div',{class:'pt-lead'},h('div',{class:'pt-spot'},part('stage'),part('steps')),part('tabs'),part('pair'),h('section',{class:'pt-main','aria-labelledby':'pt-h-feed'},h('h3',{id:'pt-h-feed'},'Play by play'),part('tools'),part('feed'))),h('div',{class:'pt-rail'},part('strip'),part('race'),part('games'),part('checks'))));
 /** The lineups of the matchup that was picked stand over its plays, or on a phone under the matchup itself. */
 const seatPair=()=>{const pair=parts.get('pair').node,strip=parts.get('strip').node,phone=node.closest('[data-size]')?.dataset.size==='phone';if(phone===(pair.previousSibling===strip))return;if(phone)strip.after(pair);else parts.get('tabs').node.after(pair);};
 const paint=(name,mark,build)=>{const p=parts.get(name);if(p.mark===mark)return;p.mark=mark;keepPlace(p.node,null,()=>p.node.replaceChildren(...[build()].flat().filter(Boolean)),()=>p.node);};
 // someone has read down the list: what is new waits behind Catch Up
 const reading=()=>{const top=parts.get('feed').node.getBoundingClientRect();return !node.isConnected||parts.get('feed').mark===null||!top.height?null:top.top<0;};   // null: the list isn't on screen, so nothing can be said
 const set=(change,focus=null)=>{const {top,...rest}=change;Object.assign(ui,rest);if(['filter','big','bench','game','pair'].some(k=>k in rest))Object.assign(ui,{more:PAGE,held:null});node.dataset.tab=ui.tab;const f=parts.get('feed').node;if(top)f.scrollIntoView({block:'start',behavior:'instant'});draw();
  if(focus)node.querySelector('[data-fk="'+CSS.escape(focus)+'"]')?.focus({preventScroll:true});if(top&&!f.contains(document.activeElement))f.querySelector('button')?.focus({preventScroll:true});};
 const details=item=>openWindow({title:heading(item),returnFocus:document.activeElement,body:h('div',{class:'gd-dialog pt-window'},h('p',{class:'gd-soft'},[gameName(world,item.game),situation(item)].filter(Boolean).join(' · ')),Details({world,item,mine:id,bench:true,onPoints}))});
 /** The big spot keeps a moment long enough to read, unless one that matters far more comes along. */
 /** The big moments, and the one on screen whatever it is: an alert or an entry can be opened without being one. */
 const bigs=(on=ui.stage?.key)=>world.items().filter(i=>(i.key===on||i.significant&&!i.changed)&&i.at<=world.at());
 const step=way=>{const list=bigs(),k=list.findIndex(i=>i.key===ui.stage?.key),next=list[k<0?list.length-1:k+way];if(!next)return;Object.assign(ui,{hold:next.key,stage:{key:next.key,since:performance.now()}});};
 function pick(){
  const held=ui.hold&&world.item(ui.hold);if(held&&held.at<=world.at()){ui.stage={key:held.key,since:performance.now()};return held;}ui.hold=null;const best=featured(world.items(),world.at(),[id]),now=ui.stage?world.item(ui.stage.key):null;if(!best||best===now)return now??best;
  if(now&&now.at<=world.at()&&performance.now()-ui.stage.since<DWELL&&(ui.stage.asked||!now.changed&&weigh(best)<now.weight+3))return now;ui.stage={key:best.key,since:performance.now()};return best;
 }
 /** Away a while and back: what was missed, once, until it is put away. Every look is noted while the page can be seen. */
 function noteVisit(){
  if(!o.visit||globalThis.document?.visibilityState==='hidden')return;const last=o.visit.get(),at=world.at();if(!at)return;if(last?.week===world.week&&last.at<=at){if(at-last.at>=AWAY)ui.away={at:last.at,points:last.points};else if(at===last.at)return;}else if(last?.week!==world.week)ui.away=null;o.visit.set(look(world));
 }
 function draw(){
  noteVisit();seatPair();const table=world.table(),line=JSON.stringify(table),games=world.games().map(g=>[g.state,g.q,g.clock,g.words,g.awayScore,g.homeScore]).join('|'),mine={world,ui,id,set,onPoints},item=pick(),bio=o.bios(item?[...(item.what??item.credits)].filter(c=>c.starter).slice(0,1).map(c=>c.id):[]),pic=item?bio((item.what??item.credits).find(c=>c.starter)?.id):null;
  paint('stage',item?item.key+'|'+item.credits.length+'|'+(item.changed??'')+'|'+JSON.stringify(pic):'-'+o.quiet(world),()=>Stage({world,item,mine:id,bio,quiet:o.quiet(world)}));
  const list0=item?bigs(item.key):[],at0=item?list0.findIndex(i=>i.key===item.key):-1,held=Boolean(ui.hold),newer=at0<0?0:list0.length-1-at0;
  paint('steps',item?[item.key,held,at0>0,newer].join():'',()=>item?StageTools({item,held,older:at0>0,newer,onDetails:details,onHold:()=>set({hold:held?null:item.key,...(held?{stage:null}:{})},'pt-hold'),onStep:way=>{step(way);set({},way>0?'pt-step-on':'pt-step-back');}}):null);
  paint('away',ui.away?[ui.away.at,world.items().length].join():'',()=>ui.away?Away({world,id,from:ui.away,gap:o.visit?.live&&world.began()>ui.away.at?world.began():null,onDetails:details,onClose:()=>set({away:null},'pt-open')}):null);
  paint('mine',line,()=>Matchups({...mine,only:true}));
  paint('tabs',ui.tab,()=>Segmented({name:'pt-tab',label:'Show',options:TABS.map(([v,label])=>({id:v,label})),value:ui.tab,onChange:v=>set({tab:v},'pt-tab:'+v)}));
  paint('strip',line+ui.pair,()=>h('section',{class:'pt-board','aria-labelledby':'pt-h-board'},h('div',{class:'pt-board-h'},h('h3',{id:'pt-h-board'},'Scoreboard'),o.links?h('a',{class:'gd-link',href:sectionHref('game-day','Scoreboard')+'/week-'+world.week},'Full scoreboard'):null),Matchups(mine)));
  paint('pair',ui.pair?line+ui.pair+world.at():'',()=>PairOpen({...mine,links:o.links}));
  const down=reading();if(ui.held===null&&down)ui.held=parts.get('feed').at;else if(ui.held!==null&&down===false)ui.held=null;   // back at the top, the newest shows by itself
  const list=shown(world,ui,id),told=ui.held===null?list[0]?.at:ui.held;parts.get('feed').at=told??world.at();
  paint('tools',[ui.filter,ui.big,ui.bench,ui.game,ui.pair,world.games().length].join(),()=>FeedTools(mine));
  paint('feed',[list.length,list[0]?.key,list[0]?.credits.length,list.map(i=>i.changed??'').join(''),ui.held,ui.more,ui.filter,ui.big,ui.bench,ui.game,ui.pair,ui.away?.at,list.filter(i=>i.explained?.length).length,[...ui.open].join()].join('|'),()=>Feed({...mine,list,empty:o.empty(world,ui),left:ui.away?.at??null}));
  paint('race',line+ui.year,()=>Race({...mine,snapshot:o.snapshot,links:o.links}));
  paint('games',games+line+ui.games+ui.game+[...ui.wide].join()+Boolean(o.onBox),()=>Games({...mine,onBox:o.onBox?onBox:null}));
  paint('checks',isCommissioner()&&world.checked?JSON.stringify(world.exceptions()):'',()=>isCommissioner()&&world.checked?ScoringChecks(mine):null);
 }
 return {node,show(w,given={}){if(w!==world)for(const p of parts.values())p.mark=null;world=w;Object.assign(o,given);draw();}};
}
