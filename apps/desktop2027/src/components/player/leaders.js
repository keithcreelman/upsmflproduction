// Who leads the position being looked at: one closed line above a list. It follows the position and the period in use, opens only when the owner opens it,
// and stays that way next time. It never filters, sorts or ranks anything itself: the order is the list's own points rank.
import {h} from '../../lib/dom.js';
import {playerName} from '../../data/player_index.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {POSITION_WORDS} from '../../data/player_stats.js';
import {Tile} from './portrait.js';

/** The leaders to show: the first five at one position, or the first at each of `order` when no position is chosen. A tie keeps everyone tied. */
export function leadersOf(players,pos,order,most=5){
 const at=p=>p.pointsRank?.rank??null,inOrder=(a,b)=>at(a)-at(b)||playerName(a).localeCompare(playerName(b));
 return pos==='all'?order.flatMap(x=>players.filter(p=>p.pos===x&&at(p)===1).sort(inOrder).slice(0,1)):players.filter(p=>p.pos===pos&&at(p)!==null&&at(p)<=most).sort(inOrder).slice(0,most);
}
/** open: whether the owner left it open. onToggle(open) keeps it. period: the words of the period in use. */
export function Leaders({players,pos,order,period,open,onToggle,onOpen}){
 const list=leadersOf(players,pos,order);if(!list.length)return null;
 const title=pos==='all'?'Leader at each position':POSITION_WORDS[pos][0].toUpperCase()+POSITION_WORDS[pos].slice(1)+': top '+list.length,pts=p=>p.points.toFixed(1);
 const node=h('details',{class:'pl-leaders',open},h('summary',{'data-fk':'leaders'},h('b',null,title),h('span',{class:'muted'},pos==='all'?'by points':playerName(list[0])+' leads, '+pts(list[0])+' points')),
  h('ul',{role:'list'}),h('p',{class:'muted cap'},period+' · points under UPS scoring'));
 const tiles=()=>list.map(p=>h('li',null,Tile(p,null,{onOpen,under:p.franchiseId?franchiseById(p.franchiseId).name:'Free agent',end:[h('b',null,pts(p)),h('small',null,p.pos+' '+p.pointsRank.rank)]})));
 // drawn only while it is open, so nothing behind a closed line loads a photo or holds a player's button
 const fill=()=>node.querySelector('ul').replaceChildren(...(node.open?tiles():[]));fill();
 node.addEventListener('toggle',()=>{fill();onToggle(node.open);});return node;
}
