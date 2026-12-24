// Roster & Contracts: the whole roster by position group, with contracts, points and what each player needs.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {Button} from '../controls/controls.js';
import {POSITIONS,moneyCompact} from '../../format/index.js';
import {GROUPS,RULES} from '../../data/cap_team.js';
import {matchesPlayer} from '../../data/player_index.js';
import {commitments} from '../../data/cap_adjustments.js';
import {money,shortMoney,none,Name,Chip,field} from './parts.js';
import {NEXT_SEASON_LEAVES_OUT} from '../../data/cap_room.js';
import {askLeague} from '../kit/act.js';
import {PhotosOption} from '../player/browse.js';
const remembered=new Map();   // collapsed groups and the chosen display, kept for this visit
export function RosterTab(team,{openActions}){
 const {season,plan}=team,order=r=>POSITIONS.indexOf(r.pos)+1||POSITIONS.length+1,rows=team.rows.slice().sort((a,b)=>order(a)-order(b)||(a.rank?.rank??Infinity)-(b.rank?.rank??Infinity)||a.name.localeCompare(b.name)),all=rows.length,has=key=>r=>r.actions.some(a=>a.key===key&&(key!=='extend'||a.state==='now'));
 if(!remembered.has(team.franchiseId))remembered.set(team.franchiseId,{collapsed:new Set(),cut:false,sort:null});
 const view=remembered.get(team.franchiseId),filters={preset:'all',query:'',pos:'all',status:'all'};
 const presets=[['all','All',()=>true],['ending','Ending after '+season,r=>r.finalYear],['off','IR & taxi',r=>r.status!=='active'],['extend','Can extend now',has('extend')],['tag','Can be tagged',has('tag')],
  ['cheap','Cut cost under '+moneyCompact(RULES.smallCut),r=>r.cut.cost!==null&&r.cut.cost<RULES.smallCut]];
 const results=h('div',{class:'fo-results fo-roster'}),count=h('p',{role:'status',class:'sr-only'});
 const yearKey=i=>'y'+i,sumOf=(members,i)=>{const y=commitments(members.filter(r=>r.status!=='taxi'),season,[],plan.length)[i];return y.missing?null:y.salary;};   // the same rule as the cap total
 const weeks='Weeks 1–'+team.regularThrough,blank=(r,what)=>none(r.player?.fullSeason?'No score in '+weeks:'No '+what+' on an active UPS roster in '+weeks);
 const rank=r=>r.rank?r.pos+r.rank.rank:null;
 function draw(){
  const test=presets.find(p=>p[0]===filters.preset)[2];
  const shown=rows.filter(r=>test(r)&&(filters.pos==='all'||r.pos===filters.pos)&&(filters.status==='all'||r.status===filters.status)&&(!filters.query||(r.player&&matchesPlayer(r.player,filters.query))));
  count.textContent=shown.length+' of '+all+' players shown';
  const columns=[
   {key:'name',label:'Player',id0:true,sortable:true,sortValue:r=>r.name,render:r=>Name(r,{pos:true})},
   {key:'status',label:'Status',render:r=>r.status==='active'?h('span',{class:'sr-only'},'Active'):Chip(r.status==='ir'?'IR':'Taxi',r.status)},
   {fit:4,key:'points',label:'Points',num:true,sortable:true,render:r=>r.points===null?blank(r,'points'):r.points.toFixed(1)},
   {fit:3,key:'ppg',label:'Per game',num:true,sortable:true,render:r=>r.ppg===null?blank(r,'games'):r.ppg.toFixed(1)},
   {fit:5,key:'rank',label:'Pos rank',num:true,sortable:true,sortValue:r=>r.rank?.rank??null,render:r=>rank(r)??none('Not ranked')},
   {fit:1,key:'end',label:'Contract',sortable:true,render:r=>r.contract?h('span',{class:'fo-contract'+(r.finalYear?' is-final':'')},r.words+' · ends after '+r.end):money(null)},
   ...plan.map((y,i)=>({fit:i>1?1+i*3:0,key:yearKey(i),label:String(y.year),num:true,sortable:true,sortValue:r=>r.years[i]??null,render:r=>!r.contract?money(null):i<r.years.length?shortMoney(r.years[i]):none('No contract')})),
   ...(view.cut?[{key:'cut',label:'If cut now',num:true,sortable:true,sortValue:r=>r.cut.cost,render:r=>money(r.cut.cost)}]:[]),
   {fit:2,key:'todo',label:'To do',render:r=>!r.todo?h('span',{class:'sr-only'},'Nothing'):r.todo.tone==='quiet'?h('span',{class:'muted'},r.todo.text):h('button',{type:'button',class:'ubtn sm fo-todo '+r.todo.tone,'aria-label':r.todo.text+': '+r.name,on:{click:()=>openActions(r.id)}},r.todo.text)}
  ];
  results.replaceChildren(shown.length?DataTable({caption:'Roster and contracts',region:'Roster and contracts, scrolls sideways',columns,rows:shown,sort:view.sort,onSort:s=>{view.sort=s;},tableClass:'fo-wide',
   grouping:{groups:GROUPS,key:r=>r.group,collapsed:view.collapsed,summaryFrom:'y0',summary:(c,members)=>c.key[0]==='y'?shortMoney(sumOf(members,Number(c.key.slice(1)))):c.key==='todo'?h('span',{class:'muted'},'without taxi'+(members.some(r=>r.status==='ir')?', IR at half in '+season:'')):''}})
   :h('p',{class:'muted'},'No players match. ',Button({label:'Show all',variant:'sm',onClick:()=>{reset();}})));
 }
 const buttons=presets.map(([key,label,test])=>h('button',{type:'button',class:'ubtn','aria-pressed':String(key==='all'),on:{click:()=>{filters.preset=key;sync();draw();}}},label+' · '+rows.filter(test).length));
 const sync=()=>buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(presets[i][0]===filters.preset)));
 const search=h('input',{id:'fo-search',type:'search',class:'field',placeholder:'Search','aria-label':'Search this roster',on:{input:e=>{filters.query=e.target.value;draw();}}});
 const pos=field('Position','fo-pos',[['all','All positions'],...POSITIONS.filter(p=>rows.some(r=>r.pos===p)).map(p=>[p,p])],'all',v=>{filters.pos=v;draw();}),status=field('Roster spot','fo-status',[['all','All'],['active','Active'],['ir','Injured reserve'],['taxi','Taxi squad']],'all',v=>{filters.status=v;draw();});
 const reset=()=>{Object.assign(filters,{preset:'all',query:'',pos:'all',status:'all'});search.value='';for(const f of [pos,status])f.querySelector('select').value='all';sync();draw();};
 const menu=(label,...content)=>h('details',{class:'fo-menu'},h('summary',{class:'ubtn'},label),h('div',{class:'fo-menu-box'},content));
 // asked only while cut prices are on the page
 const prices=()=>{if(view.cut)askLeague(team.franchiseId,'cutPrices',{},()=>draw());};
 draw();prices();
 return [h('div',{class:'fo-tools'},h('div',{class:'fo-presets',role:'group','aria-label':'Quick filters'},buttons),
   h('div',{class:'fo-tools-end'},search,menu('Filters',pos,status,Button({label:'Clear filters',variant:'sm',onClick:reset})),
    Button({label:'Expand all',onClick:()=>{view.collapsed.clear();draw();}}),Button({label:'Collapse all',onClick:()=>{GROUPS.forEach(g=>view.collapsed.add(g));draw();}}),
    menu('Display',h('label',{class:'fo-display-option'},h('input',{type:'checkbox',id:'fo-display-cut',checked:view.cut,on:{change:e=>{view.cut=e.target.checked;draw();prices();}}}),'Show cost if cut now'),PhotosOption(draw)))),
  count,results,Reconcile(team),
  h('p',{class:'muted cap'},'Points, per game and position ranks are the regular season, '+weeks+'. '+(rows.some(r=>r.player?.fullSeason)?'Points count every week MFL scored a player, whoever had him. Ranks compare every player at his position.':'Points count only weeks a player was on a UPS active roster, so a total can be lower than his full season. Ranks compare those points.'))];
}
/** How this team's number is built, season by season. */
function Reconcile(team){
 const {plan,season}=team,row=(item,pick,strong)=>({item,strong,...Object.fromEntries(plan.map((y,i)=>['y'+i,pick(y,i)]))});
 const rows=[row('Active salaries',y=>y.active),row('Injured reserve',y=>y.ir),row('Taxi squad',()=>0),row('Adjustments',y=>y.adjustments),row('Counted',(y,i)=>i?null:y.used,true),row('Cap room',(y,i)=>y.room,true)];
 const blank=(r,i)=>i>0&&(r.item==='Counted'||r.item==='Adjustments')?'Not known yet':i>1&&r.item==='Cap room'?'Not known yet':money(null);
 return h('section',{class:'fo-block',id:'fo-reconciliation',tabindex:'-1','aria-labelledby':'fo-reconcile-title'},h('h3',{id:'fo-reconcile-title'},'How the cap is counted'),
  DataTable({caption:'Cap by part and season',tableClass:'fo-sums',rows,columns:[{key:'item',label:'Part',id0:true,render:r=>r.strong?h('strong',null,r.item):r.item},
   ...plan.map((y,i)=>({key:'y'+i,label:String(y.year)+(y.projected&&i===1?' so far':''),num:true,render:r=>r['y'+i]===null?h('span',{class:'muted'},blank(r,i)):r.strong?h('strong',null,money(r['y'+i])):money(r['y'+i])}))]}),
  h('p',{class:'muted cap'},'Adjustments are cut penalties, traded salary and fines. Injured reserve counts at half in '+season+' and in full after that. Taxi players don’t count until they are called up. '+(season+1)+' uses this season’s limit. '+NEXT_SEASON_LEAVES_OUT));
}
