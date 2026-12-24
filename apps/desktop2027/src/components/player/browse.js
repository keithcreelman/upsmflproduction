// Players page with league data: Browse and Watchlist (one table, different starting sets) and Compare.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {Button} from '../controls/controls.js';
import {SIM_FRANCHISES,franchiseById} from '../../data/sim_franchises.js';
import {playerIndex,playerName,matchesPlayer} from '../../data/player_index.js';
import {POSITIONS,snapshotDateLabel} from '../../format/index.js';
import {Note} from '../../screens/shared.js';
import {SavedLine} from '../kit/saved.js';
import {openPlayerProfile} from './profile.js';
import {scoresLine,weeksText} from '../standings/as_of.js';
import {tablePhotos} from './portrait.js';
import {PlayerButton,StarButton,TeamMark,WeekStrip,WeekLegend,SalaryCell,salaryOf,contractOf,points,freeAgentScores,hasScore,rankText,watchlist,comparison,COMPARE_LIMIT} from './parts.js';

export const PAGE_SIZE=50;
/** Who is ranked, in one sentence, for every page that shows a rank. */
export const rankNote=index=>index.basis==='everyone'?'Ranks are by position among every player with a score.':'Ranks are by position among players on UPS active rosters.';
const RECENT_MINIMUM=3;
export const PRESETS=Object.freeze([['all','All'],['free','Free agents'],['expiring','Expiring'],['recent','Recent performers'],['injured','Injured'],['mine','My roster'],['watch','Watchlist']]);
/** Which players a preset keeps. Pure, so the counts can be tested without a page. */
export const inPreset=(p,preset,{franchiseId,season,watched=new Set()}={})=>preset==='free'?!p.franchiseId:preset==='expiring'?p.contract?.endSeason===season:
 preset==='recent'?p.recentGames>=RECENT_MINIMUM:preset==='injured'?p.injury!==null:preset==='mine'?p.franchiseId===franchiseId:preset==='watch'?watched.has(p.id):true;
const VALUE=Object.freeze({pointsRank:p=>p.pointsRank?.rank??null,ppgRank:p=>p.ppgRank?.rank??null,name:p=>p.name,franchiseId:p=>p.franchiseId?franchiseById(p.franchiseId).name:null,games:p=>p.games||null,
 points:p=>p.points,ppg:p=>p.ppg,lastFour:p=>p.lastFour,recentPPG:p=>p.recentPPG??null,projected:p=>p.projected??null,salary:salaryOf,contract:p=>p.contract?.remainingYears??null});
/** Unknown values go last in either direction; ties fall back to the name, then the player number, so an order never changes by chance. */
export function sortPlayers(players,{key,dir}){
 const value=VALUE[key],sign=dir==='desc'?-1:1;
 return players.slice().sort((a,b)=>{
  const x=value(a),y=value(b);
  if(x===null||y===null){if(x!==y)return x===null?1:-1;}
  else if(x!==y)return (typeof x==='string'?x.localeCompare(y):x-y)*sign;
  return (a.name??'￿').localeCompare(b.name??'￿')||a.id.localeCompare(b.id,'en',{numeric:true});
 });
}
export const toggles=(label,options,value,change)=>{
 const buttons=options.map(([v,t])=>h('button',{type:'button',class:'ubtn sm','aria-pressed':String(v===value),dataset:{value:v},on:{click:()=>{set(v);change(v);}}},t));
 const set=v=>buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.value===v)));
 return {node:h('div',{class:'research-presets',role:'group','aria-label':label},h('span',{class:'research-filter-label'},label),buttons),set};
};
/** The one setting for small photos beside names in every table. Off until the owner turns it on. */
export const PhotosOption=redraw=>h('label',{class:'fo-display-option'},h('input',{type:'checkbox',checked:tablePhotos.on,on:{change:e=>{tablePhotos.on=e.target.checked;redraw();}}}),'Photos');
export function PlayerTable({snapshot,franchiseId,mode='Browse',onCompare}){
 const index=playerIndex(snapshot),watch=watchlist(franchiseId),picks=comparison(franchiseId),saved=mode==='Watchlist';
 const filters={preset:'all',pos:'all',query:'',team:'all'};let sort={key:'points',dir:'desc'},shown=PAGE_SIZE;
 const result=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'muted cap',tabindex:'-1'}),more=h('div',{class:'player-more'}),tray=h('div',{class:'research-tray',role:'group','aria-label':'Player comparison'});
 const open=(p,opener)=>openPlayerProfile(p.id,opener,{snapshot,onClose:()=>{
  // The profile can change stars and picks. Refresh the marks in place so focus can return to the row it came from.
  result.querySelectorAll('[data-star]').forEach(b=>{const on=watch.has(b.dataset.star);b.textContent=on?'★':'☆';b.setAttribute('aria-pressed',String(on));});syncPicks();
 }});
 function syncPicks(){
  result.querySelectorAll('[data-pick]').forEach(c=>{c.checked=picks.has(c.dataset.pick);c.disabled=picks.full&&!c.checked;});
  tray.hidden=!picks.size;
  tray.replaceChildren(h('strong',{role:'status'},'Compare ('+picks.size+' of '+COMPARE_LIMIT+')'),h('span',{class:'muted'},picks.ids().map(id=>index.byId.get(id)).filter(Boolean).map(playerName).join(' · ')),
   Button({label:'Open Compare',variant:'pri',disabled:picks.size<2,onClick:onCompare}),Button({label:'Clear',onClick:()=>{picks.clear();syncPicks();count.focus();}}));
 }
 const pick=p=>h('input',{type:'checkbox','data-pick':p.id,'aria-label':'Compare '+playerName(p),on:{change:e=>{if(e.target.checked)picks.add(p.id);else picks.remove(p.id);syncPicks();}}});
 const columns=[{key:'compare',label:'Cmp',render:pick},{key:'watch',label:h('span',{role:'img','aria-label':'Watchlist'},'☆'),render:p=>StarButton(p,watch,()=>{if(saved||filters.preset==='watch'){refresh();count.focus();}})},
  {key:'pointsRank',label:'Pts rk',sortable:true,render:p=>p.pointsRank?rankText(p.pointsRank):h('span',{class:'muted'},'None')},{key:'ppgRank',label:'PPG rk',sortable:true,render:p=>p.ppgRank?rankText(p.ppgRank):h('span',{class:'muted'},'None')},
  {key:'name',label:'Player',id0:true,sortable:true,render:p=>PlayerButton(p,open,{pos:filters.pos==='all'})},{fit:3,key:'franchiseId',label:'UPS',sortable:true,render:TeamMark},
  {fit:6,key:'games',label:'G',num:true,sortable:true,render:p=>String(p.games)},{key:'points',label:'Pts',num:true,sortable:true,render:p=>points(p.points)},{key:'ppg',label:'PPG',num:true,sortable:true,render:p=>p.ppg===null?h('span',{class:'muted'},'None'):points(p.ppg)},
  {fit:5,key:'lastFour',label:'Last 4 G',sub:'scored games',num:true,sortable:true,render:p=>p.lastFour===null?h('span',{class:'muted'},'None'):points(p.lastFour)},{fit:1,key:'salary',label:index.season+' salary',num:true,sortable:true,render:p=>SalaryCell(p)},
  {fit:2,key:'contract',label:'Contract',sortable:true,render:contractOf},{fit:7,key:'weeks',label:weeksText(1,index.through)+' (weekly finish)',render:p=>hasScore(p)?WeekStrip(p):h('span',{class:'muted'},p.fullSeason?'No scores':'No UPS scores')}
 ].map(c=>VALUE[c.key]?{...c,sortValue:()=>0}:c); // Rows arrive already sorted across every player, not only the ones on screen.
 function refresh(){
  const watched=watch.ids(),base=saved?index.players.filter(p=>watched.has(p.id)):index.players;
  const list=sortPlayers(base.filter(p=>inPreset(p,filters.preset,{franchiseId,season:index.season,watched})&&(filters.pos==='all'||p.pos===filters.pos)&&(filters.team==='all'||(filters.team==='free'?!p.franchiseId:p.franchiseId===filters.team))&&matchesPlayer(p,filters.query)),sort);
  const rows=list.slice(0,shown);
  count.textContent=list.length?list.length.toLocaleString('en-US')+(list.length===1?' player':' players')+(list.length>rows.length?' · first '+rows.length+' shown':''):'';
  result.replaceChildren(rows.length?DataTable({caption:saved?'Watchlist players':'Player list',tableClass:'research-ledger players-ledger',columns,rows,sort,onSort:s=>{sort=s;shown=PAGE_SIZE;refresh();result.querySelector('.sortbtn[data-k="'+s.key+'"]')?.focus();},mineKey:p=>p.franchiseId===franchiseId}):
   Note(saved&&!watched.size?'No players saved yet. Use the star next to a player to keep him here.':'No players match these filters.'));
  more.replaceChildren(...(list.length>rows.length?[Button({label:'Show '+Math.min(PAGE_SIZE,list.length-rows.length)+' more',onClick:()=>{const from=shown;shown+=PAGE_SIZE;refresh();result.querySelectorAll('tbody tr')[from]?.querySelector('.fo-player')?.focus();}})]:[]));
  syncPicks();
 }
 const change=fn=>v=>{fn(v);shown=PAGE_SIZE;refresh();};
 const presets=toggles('Preset',PRESETS,'all',change(v=>{filters.preset=v;if(v==='recent')sort={key:'lastFour',dir:'desc'};}));
 const position=toggles('Position',[['all','All'],...POSITIONS.map(p=>[p,p])],'all',change(v=>{filters.pos=v;}));
 const query=h('input',{id:'players-search',class:'field',type:'search',placeholder:'Player, NFL team or UPS franchise',on:{input:e=>change(v=>{filters.query=v;})(e.target.value)}});
 const team=h('select',{id:'players-team',class:'field',on:{change:e=>change(v=>{filters.team=v;})(e.target.value)}},[['all','All franchises'],...SIM_FRANCHISES.map(f=>[f.id,f.name]),['free','Free agents']].map(([v,t])=>h('option',{value:v},t)));
 const reset=Button({label:'Reset',onClick:()=>{Object.assign(filters,{preset:'all',pos:'all',query:'',team:'all'});sort={key:'points',dir:'desc'};query.value='';team.value='all';presets.set('all');position.set('all');change(()=>{})();}});
 refresh();
 return [saved?null:presets.node,position.node,
  h('div',{class:'fo-controls player-controls'},h('label',{class:'fo-field player-search',for:'players-search'},'Player search',query),h('label',{class:'fo-field',for:'players-team'},'UPS franchise',team),reset,PhotosOption(refresh)),
  h('p',{class:'research-context'},'Regular season '+index.season+' · '+weeksText(1,index.regularThrough)+' · UPS playoff weeks not included'+(index.through>index.regularThrough?', except in Last 4 G and weekly finishes':''),h('span',{class:'muted'},rankNote(index)+(index.ppgMinimum>0?' PPG rank needs '+index.ppgMinimum+' games.':'')),snapshot.contracts?h('a',{href:'#/front-office/cap-plan/contracts'},'Every contract'):null),
  count,result,more,tray,WeekLegend(),
  h('details',{class:'player-how'},h('summary',null,'How ranks and games work'),Note(index.basis==='everyone'?'G counts weeks with a score. Every week MFL scored a player counts, whoever had him that week. A week with no score stays blank.':'G counts weeks with a score. For a player on a UPS roster, only weeks on an active roster count, so weeks as a free agent, on the taxi squad or on injured reserve have none and his total can be lower than his full season.'),
   freeAgentScores(index)?Note(freeAgentScores(index)+(index.basis==='everyone'?'':' Those extra weeks don’t change anyone’s rank, so most free agents show none.')):null,
   Note('Last 4 G is the average of his last four scored games. Recent performers scored in at least '+RECENT_MINIMUM+' of the last four weeks. Filters never change a rank.'),Note([SavedLine('Your watchlist stays in this browser.',u=>u.kind==='watchlist'),' Compare picks last for this visit.']))].filter(Boolean);
}
export const playersStamp=snapshot=>{const i=playerIndex(snapshot);return (i.injuriesDate?'Rosters and injuries ':'Rosters ')+snapshotDateLabel(i.snapshotDate)+' · '+scoresLine(i,'scores');};
