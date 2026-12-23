// Players page with league data: Browse and Watchlist (one table, different starting sets) and Compare.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {Button} from '../controls/controls.js';
import {SIM_FRANCHISES,franchiseById} from '../../data/sim_franchises.js';
import {playerIndex,playerName,matchesPlayer,positionText} from '../../data/player_index.js';
import {POSITIONS,snapshotDateLabel} from '../../format/index.js';
import {Note} from '../../screens/shared.js';
import {openPlayerProfile} from './profile.js';
import {PlayerPicker} from './search.js';
import {scoresLine} from '../standings/as_of.js';
import {PlayerButton,StarButton,TeamMark,WeekStrip,WeekLegend,SalaryCell,salaryOf,contractOf,points,projectedCell,projectedNote,periodNote,freeAgentScores,hasScore,rankText,rankOf,watchlist,comparison,COMPARE_LIMIT} from './parts.js';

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
  {key:'name',label:'Player',id0:true,sortable:true,render:p=>PlayerButton(p,open,{pos:filters.pos==='all'})},{key:'franchiseId',label:'UPS',sortable:true,render:TeamMark},
  {key:'games',label:'G',num:true,sortable:true,render:p=>String(p.games)},{key:'points',label:'Pts',num:true,sortable:true,render:p=>points(p.points)},{key:'ppg',label:'PPG',num:true,sortable:true,render:p=>p.ppg===null?h('span',{class:'muted'},'None'):points(p.ppg)},
  {key:'lastFour',label:'Last 4 G',sub:'scored games',num:true,sortable:true,render:p=>p.lastFour===null?h('span',{class:'muted'},'None'):points(p.lastFour)},{key:'salary',label:index.season+' salary',num:true,sortable:true,render:p=>SalaryCell(p)},
  {key:'contract',label:'Contract',sortable:true,render:contractOf},{key:'weeks',label:'Weeks 1–'+index.through+' (weekly finish)',render:p=>hasScore(p)?WeekStrip(p):h('span',{class:'muted'},p.fullSeason?'No scores':'No UPS scores')}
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
  h('div',{class:'fo-controls player-controls'},h('label',{class:'fo-field player-search',for:'players-search'},'Player search',query),h('label',{class:'fo-field',for:'players-team'},'UPS franchise',team),reset),
  h('p',{class:'research-context'},'Regular season '+index.season+' · Weeks 1–'+index.regularThrough+' · UPS playoff weeks not included'+(index.through>index.regularThrough?', except in Last 4 G and weekly finishes':''),h('span',{class:'muted'},rankNote(index)+' PPG rank needs '+index.ppgMinimum+' games.')),
  count,result,more,tray,WeekLegend(),
  h('details',{class:'player-how'},h('summary',null,'How ranks and games work'),Note(index.basis==='everyone'?'G counts weeks with a score. Every week MFL scored a player counts, whoever had him that week. A week with no score stays blank.':'G counts weeks with a score. For a player on a UPS roster, only weeks on an active roster count, so weeks as a free agent, on the taxi squad or on injured reserve have none and his total can be lower than his full season.'),
   freeAgentScores(index)?Note(freeAgentScores(index)+(index.basis==='everyone'?'':' Those extra weeks don’t change anyone’s rank, so most free agents show none.')):null,
   Note('Last 4 G is the average of his last four scored games. Recent performers scored in at least '+RECENT_MINIMUM+' of the last four weeks. Filters never change a rank.'),Note('Your watchlist stays in this browser. Compare picks last for this visit.'))].filter(Boolean);
}
export function PlayerCompare({snapshot,franchiseId}){
 const index=playerIndex(snapshot),picks=comparison(franchiseId),host=h('div',{class:'player-compare'});
 function draw(focus){
  const list=picks.ids().map(id=>index.byId.get(id)).filter(Boolean);
  const row=(metric,cell)=>({metric,values:list.map(cell)});
  const now=index.projections,rows=[row('UPS team',p=>p.franchiseId?franchiseById(p.franchiseId).name:'Free agent'),row('Position',positionText),row('NFL team',p=>p.team??h('span',{class:'muted'},p.noTeam?'No NFL team':'Not listed')),now?row('Projected, Week '+now.week,p=>projectedCell(p.projected)):null,row(index.season+' points',p=>points(p.points)),row('Points rank',p=>rankOf(p.pointsRank,p.pos)),
   row('Points per game',p=>points(p.ppg)),row('PPG rank',p=>rankOf(p.ppgRank,p.pos)),row('Games',p=>String(p.games)),row('Last 4 games',p=>points(p.lastFour)),row(index.season+' salary',p=>SalaryCell(p,false)),row('Contract',contractOf),
   row('Injury',p=>p.injury?p.injury.status:p.injuryRead?'Not listed':h('span',{class:'muted'},p.injuryRead===null?'Not available':'Not recorded')),row('Weekly finish',p=>hasScore(p)?WeekStrip(p):h('span',{class:'muted'},p.fullSeason?'No scores':'No UPS scores'))].filter(Boolean);
  const add=PlayerPicker({id:'compare-add',label:'Add a player',index,exclude:p=>picks.has(p.id),onPick:p=>{picks.add(p.id);draw(true);}});
  host.replaceChildren(...[picks.full?Note('Compare holds '+COMPARE_LIMIT+' players. Remove one to add another.'):add,
   list.length?h('div',{class:'fo-results'},DataTable({caption:'Player comparison',tableClass:'player-compare-table',columns:[{key:'metric',label:'',id0:true},...list.map((p,i)=>({key:'p'+i,render:r=>r.values[i],
    label:h('span',{class:'player-compare-head'},h('button',{type:'button',class:'ubtn fo-player',on:{click:e=>openPlayerProfile(p.id,e.currentTarget,{snapshot,onClose:()=>draw()})}},playerName(p)),h('button',{type:'button',class:'ubtn sm','aria-label':'Remove '+playerName(p),on:{click:()=>{picks.remove(p.id);draw(true);}}},'Remove'))}))].map(c=>c.key==='metric'?{...c,label:h('span',{class:'sr-only'},'Measure')}:c),rows})):Note('Nobody picked yet. Add players here, or tick Cmp beside players in Browse.'),
   list.length===1?Note('Add one more player to compare.'):null,Note(rankNote(index)+' '+periodNote(index)),list.length&&now?Note(projectedNote(index)):null,list.some(p=>p.fullSeason)?Note(freeAgentScores(index)):null].filter(Boolean));
  if(focus)(host.querySelector('#compare-add')||host.querySelector('button'))?.focus();
 }
 draw();return [host];
}
export const playersStamp=snapshot=>{const i=playerIndex(snapshot);return (i.injuriesDate?'Rosters and injuries ':'Rosters ')+snapshotDateLabel(i.snapshotDate)+' · '+scoresLine(i,'scores');};
