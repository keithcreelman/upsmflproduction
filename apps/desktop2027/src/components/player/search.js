// Player search for "add a player" boxes. The matching itself is searchPlayers() in src/data/player_index.js; the header's own Search is header/site_search.js.
//   PlayerPicker({ id, label, onPick, exclude }) a search box with a results list, used by Compare and Trade war room
// Keyboard: type, Down/Up moves through the results, Enter opens one (or the first result from the box).
import {h} from '../../lib/dom.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {searchPlayers,searchKey,playerName,positionText} from '../../data/player_index.js';
import {InjuryTag} from './parts.js';

const MINIMUM=2;
const describe=p=>[positionText(p),p.team??(p.noTeam?'No NFL team':null),p.franchiseId?franchiseById(p.franchiseId)?.name:'Free agent'].filter(Boolean).join(' · ');
export const PlayerHit=(p,onPick)=>h('button',{type:'button',class:'player-hit','data-hit':p.id,on:{click:()=>onPick(p)}},h('b',null,playerName(p)),h('span',{class:'muted'},describe(p)),InjuryTag(p));
/** Arrow keys between a search box and the results under it. */
export function wireResultKeys(input,results){
 const hits=()=>[...results.querySelectorAll('button,a')];
 input.addEventListener('keydown',e=>{const list=hits();if(!list.length||e.isComposing)return;if(e.key==='ArrowDown'){e.preventDefault();list[0].focus();}else if(e.key==='Enter'){e.preventDefault();list[0].click();}});
 results.addEventListener('keydown',e=>{
  if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
  const list=hits(),i=list.indexOf(document.activeElement);if(i<0)return;
  e.preventDefault();
  (e.key==='ArrowUp'&&i===0?input:list[Math.min(list.length-1,i+(e.key==='ArrowDown'?1:-1))]).focus();
 });
}
export function PlayerPicker({id,label,index,onPick,exclude=()=>false}){
 const input=h('input',{id,type:'search',class:'field',autocomplete:'off',placeholder:'Type a name'});
 const results=h('ul',{class:'player-picker-list'}),count=h('span',{role:'status',class:'sr-only'});
 function draw(){
  const found=searchPlayers(index,input.value,20).players.filter(p=>!exclude(p)).slice(0,6);
  count.textContent=searchKey(input.value).length<MINIMUM?'':found.length+(found.length===1?' player found':' players found');
  results.replaceChildren(...found.map(p=>h('li',null,PlayerHit(p,x=>{input.value='';draw();onPick(x);}))));
 }
 input.addEventListener('input',draw);wireResultKeys(input,results);
 return h('div',{class:'player-picker'},h('label',{class:'fo-field',for:id},label,input),results,count);
}
