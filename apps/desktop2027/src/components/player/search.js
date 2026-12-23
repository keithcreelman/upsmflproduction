// Player search for the header and for "add a player" boxes. The matching itself is searchPlayers() in src/data/player_index.js.
//   openSiteSearch({ opener, pages })          the header's Search dialog: players first, then pages. pages: [{label, href}]
//   PlayerPicker({ id, label, onPick, exclude }) a search box with a results list, used by Compare and Trade war room
// Keyboard: type, Down/Up moves through the results, Enter opens one (or the first result from the box), Escape closes the dialog.
import {h} from '../../lib/dom.js';
import {openDialog} from '../dialog/dialog.js';
import {LEAGUE as LOCAL_STANDINGS} from '../../data/league_now.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {playerIndex,searchPlayers,searchKey,playerName} from '../../data/player_index.js';
import {InjuryTag} from './parts.js';
import {openPlayerProfile} from './profile.js';

const MINIMUM=2;
const describe=p=>[p.pos??p.rawPos,p.team,p.franchiseId?franchiseById(p.franchiseId)?.name:'Free agent'].filter(Boolean).join(' · ');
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
export function openSiteSearch({opener,pages=[],snapshot=LOCAL_STANDINGS}){
 const index=playerIndex(snapshot);let dialog;
 const input=h('input',{type:'search',class:'ufield-input',id:'srch-q','aria-label':index?'Search players and pages':'Search pages','data-no-record':'',autocomplete:'off',placeholder:index?'Player, NFL team, UPS franchise or page':'Page'});
 const results=h('div',{id:'srch-res',class:'player-results'}),count=h('p',{role:'status',class:'muted cap'});
 const group=(title,items)=>items.length?[h('h3',{class:'player-h'},title),h('ul',{class:'uscrim-list'},items.map(x=>h('li',null,x)))]:[];
 function draw(){
  const q=input.value.trim(),key=searchKey(q),found=searchPlayers(index,q,12);
  const hits=pages.filter(x=>!key||searchKey(x.label).includes(key));
  count.textContent=!q?(index?'Type at least '+MINIMUM+' letters to find a player.':''):index&&key.length<MINIMUM?'Keep typing to find a player.':
   (index?found.total+(found.total===1?' player':' players')+(found.total>found.players.length?', first '+found.players.length+' shown':'')+' · ':'')+hits.length+(hits.length===1?' page':' pages');
  results.replaceChildren(...group('Players',found.players.map(p=>PlayerHit(p,x=>{dialog.close('go');openPlayerProfile(x.id,opener,{snapshot});}))),
   ...group('Pages',hits.map(x=>h('a',{class:'usearch-hit',href:x.href,on:{click:()=>dialog.close('go')}},x.label))));
 }
 input.addEventListener('input',draw);draw();wireResultKeys(input,results);
 dialog=openDialog({title:'Search',returnFocus:opener,initial:'#srch-q',body:[input,count,results],actions:[{label:'Close'}]});
 return dialog;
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
