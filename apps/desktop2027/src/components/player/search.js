// Player search for the header and for "add a player" boxes. The matching itself is searchPlayers() in src/data/player_index.js.
//   openSiteSearch({ opener, pages })          the header's Search dialog: players first, then pages. pages: [{label, href}]
//   PlayerPicker({ id, label, onPick, exclude }) a search box with a results list, used by Compare and Trade war room
// Keyboard: type, Down/Up moves through the results, Enter opens one (or the first result from the box), Escape closes the dialog.
import {h} from '../../lib/dom.js';
import {openDialog} from '../dialog/dialog.js';
import {LEAGUE as LOCAL_STANDINGS} from '../../data/league_now.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {playerIndex,searchPlayers,searchKey,playerName,positionText} from '../../data/player_index.js';
import {InjuryTag} from './parts.js';
import {openPlayerProfile} from './profile.js';
import {searchRules,topicHref} from '../rules/rulebook.js';
import {askStatistics,findStatistics} from '../../data/statistics_ask.js';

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
export function openSiteSearch({opener,pages=[],snapshot=LOCAL_STANDINGS}){
 const index=playerIndex(snapshot);let dialog;
 const input=h('input',{type:'search',class:'ufield-input',id:'srch-q','aria-label':index?'Search players, teams, pages, statistics and rules':'Search pages','data-no-record':'',autocomplete:'off',placeholder:index?'Player, team, page, statistic or rule':'Page'});
 const results=h('div',{id:'srch-res',class:'player-results'}),count=h('p',{role:'status',class:'muted cap'});
 const group=(title,items)=>items.length?[h('h3',{class:'player-h'},title),h('ul',{class:'uscrim-list'},items.map(x=>h('li',null,x)))]:[];
 function draw(){
  const q=input.value.trim(),key=searchKey(q),found=searchPlayers(index,q,12);
  // every word typed has to be in the page's name or its other names; with nothing typed, only the main pages show
  const words=q.split(/\s+/).map(searchKey).filter(Boolean),hits=pages.filter(x=>words.length?words.every(w=>searchKey(x.label+' '+(x.also??'')).includes(w)):!x.deep).slice(0,14);
  const rules=key.length>=MINIMUM?searchRules(q).slice(0,6):[];
  count.textContent=!q?(index?'Type at least '+MINIMUM+' letters to find a player.':''):index&&key.length<MINIMUM?'Keep typing to find a player.':
   (index?found.total+(found.total===1?' player':' players')+(found.total>found.players.length?', first '+found.players.length+' shown':'')+' · ':'')+hits.length+(hits.length===1?' page':' pages')+(rules.length?' · '+rules.length+(rules.length===1?' rule':' rules'):'');
  const stats=index&&key.length>=MINIMUM?findStatistics(q):[],about=x=>x.group+' · '+(x.positions.length>4?'every position it applies to':x.positions.join(', '));
  const statistics=group('Statistics',stats.map(x=>h('a',{class:'usearch-hit',href:'#/statistics',on:{click:()=>{askStatistics({pos:x.positions[0],set:x.group});dialog.close('go');if(location.hash==='#/statistics')dispatchEvent(new HashChangeEvent('hashchange'));}}},x.label,h('small',{class:'muted'},' '+about(x)))));
  const site=group('Pages',hits.map(x=>h('a',{class:'usearch-hit',href:x.href,on:{click:()=>dialog.close('go')}},x.label))),people=group('Players',found.players.map(p=>PlayerHit(p,x=>{dialog.close('go');openPlayerProfile(x.id,opener,{snapshot});})));
  // a team or page that starts with what was typed comes before the players
  const direct=key&&hits.some(x=>searchKey(x.name??x.label).startsWith(key));
  results.replaceChildren(...(direct?[...site,...people]:[...people,...site]),...statistics,...group('Rules',rules.map(({topic,line})=>h('a',{class:'usearch-hit',href:topicHref(topic.id),on:{click:()=>dialog.close('go')}},topic.title,line&&line!==topic.title?h('small',{class:'muted srch-line'},line.length>110?line.slice(0,107)+'…':line):null))));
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
