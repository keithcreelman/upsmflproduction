import { h } from '../lib/dom.js';
import { defineScreen } from '../core/tier.js';
import { store } from '../core/store.js';
import { Page, PageTitle, Note } from './shared.js';
import { DataTable } from '../components/table/table.js';
import { PlayerCell } from '../components/cell/cell.js';
import { Money } from '../components/money/money.js';
import { Button } from '../components/controls/controls.js';
import { openDialog } from '../components/dialog/dialog.js';
import { POSITIONS, orNotAvailable } from '../format/index.js';
import { YEARS } from '../data/sim_roster.js';
import { samplePlayers, rankSamplePlayers, filterPlayers, rankText, PPG_MINIMUM, SAMPLE_WEEKS } from '../data/sim_players.js';
const sections=['Browse','Compare','Watchlist','Injuries'];
const views=new Map();
export function openSampleCompare(franchiseId){views.set(franchiseId,'Compare');location.hash='#/players';}
const fmt=v=>orNotAvailable(v,n=>n.toFixed(1));
const field=(label,id,options,onChange)=>h('label',{class:'fo-field',for:id},label,h('select',{id,class:'field',on:{change:e=>onChange(e.target.value)}},options.map(([v,t])=>h('option',{value:v},t))));
const money=value=>Money({value});
const rank=(p,k)=>rankText(p[k+'Rank'],p[k+'Denom']);
const rowName=p=>PlayerCell({name:p.name,pos:p.pos,team:p.team});
const status=p=>p.injury||'No sample injury listed';
const facts=(entries)=>h('dl',{class:'player-facts'},entries.map(([k,v])=>[h('dt',null,k),h('dd',null,v)]));
function gameLog(p){
  return DataTable({caption:'Sample weekly scores for '+p.name,columns:[
    {key:'week',label:'Week',id0:true,num:true,sortable:true},
    {key:'points',label:'Fantasy points',num:true,sortable:true,render:r=>fmt(r.points)},
    {key:'state',label:'Score status',render:r=>r.points===null?'No score recorded':'Sample'}
  ],rows:SAMPLE_WEEKS.map((week,i)=>({week,points:p.weeks[i]})),sort:{key:'week',dir:'desc'}});
}
export function sampleWatchlist(franchiseId,players){
  const key='sampleWatchlist.'+franchiseId;
  const watch=()=>{const value=store.get(key,[]);return new Set(Array.isArray(value)?value.filter(k=>players.some(p=>p.key===k)):[]);};
  const toggle=p=>{const list=watch();if(list.has(p.key))list.delete(p.key);else list.add(p.key);store.set(key,[...list]);return list.has(p.key);};
  return {watch,toggle};
}
export function openSamplePlayerProfile({player:p,opener,watch,toggle,onClose}){
    const tabs=['Contract','Overview','Performance','Game log','History'];
    let detail=p.ownership==='My roster'?'Contract':'Overview';
    const body=h('div',{class:'player-profile'});
    const detailPanel=h('section',{'aria-labelledby':'player-detail-heading'});
    const watchBtn=Button({label:watch().has(p.key)?'Remove from watchlist':'Add to watchlist',onClick:()=>{
      const added=toggle(p);watchBtn.textContent=added?'Remove from watchlist':'Add to watchlist';notice.textContent=added?'Saved in this browser.':'Removed from this browser.';
    }});
    const notice=h('p',{role:'status',class:'muted'});
    const profileTabs=tabs.map(tab=>h('button',{class:'ubtn',type:'button','aria-current':tab===detail?'page':null,on:{click:()=>{detail=tab;profileTabs.forEach((b,i)=>tabs[i]===detail?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));renderDetail();}}},tab));
    function renderDetail(){
      let content;
      if(detail==='Contract'){
        content=p.ownership==='Free agent'?[Note('No sample UPS contract. Acquisition eligibility has not been checked with Market.'),h('p',{class:'state not-available'},'Eligibility not verified · Market connection not available')]:
          [Note('Sample Front Office contract. Not an actual MFL contract.'),DataTable({caption:'Sample salary schedule',columns:[{key:'year',label:'Season',id0:true},{key:'salary',label:'Salary',num:true,render:r=>r.salary===null?'No contract':money(r.salary)}],rows:YEARS.map((year,i)=>({year,salary:p.salaries[i]}))}),facts([['Final contract year',p.end],['If cut now',money(null)]])];
      } else if(detail==='Overview'){
        content=[facts([['Roster status',p.ownership],['Injury',status(p)],['Expected return',p.returnEstimate? p.returnEstimate+' · '+p.returnSource:'Not available'],['Lineup eligibility','Not verified'],['Practice reports','Not available']]),Note('Player photos, injury source and live lineup eligibility are not connected.')];
      } else if(detail==='Performance'){
        content=[facts([['Fantasy points',fmt(p.points)],['Points rank',rank(p,'points')],['Points per game',fmt(p.ppg)],['PPG rank',rank(p,'ppg')],['Games with score',p.games],['Expected points','Not available'],['Snap share','Source review']]),Note('Rankings are limited to this simulated position group. PPG ranking minimum: '+PPG_MINIMUM+' scored games.')];
      } else if(detail==='Game log') content=[gameLog(p),Note('Missing MFL scores remain missing. Sample scores carry no confirmed correction history.')];
      else content=[Note('No verified player history or scoring correction record is loaded. No history is invented.')];
      detailPanel.replaceChildren(h('h3',{id:'player-detail-heading'},detail),...content);
    }
    body.append(h('div',{class:'fo-controls'},rowName(p),h('span',{class:'state sample'},'Sample'),watchBtn),notice,
      h('nav',{class:'fo-nav','aria-label':'Player profile sections'},profileTabs),detailPanel);
    renderDetail();
    openDialog({title:p.name,returnFocus:opener,size:'large',body,actions:[{label:'Close',variant:'pri'}],
      onClose});
}
export const playersScreen=defineScreen({id:'players',title:'Players',destination:'Players',tier: 'simulated',render:({franchise})=>{
  const players=rankSamplePlayers(samplePlayers(franchise.id));
  const {watch,toggle}=sampleWatchlist(franchise.id,players);
  let active=views.get(franchise.id)||sections[0];
  let compareKeys=[players[0].key,players[1].key];
  const region=h('section',{id:'players-region',class:'fo-panel','aria-labelledby':'players-heading'});
  const tabButtons=sections.map(section=>h('button',{type:'button',class:'ubtn','aria-current':section===active?'page':null,on:{click:()=>{active=section;views.set(franchise.id,section);tabButtons.forEach((b,i)=>sections[i]===active?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));draw();}}},section));
  const nav=h('nav',{class:'fo-nav','aria-label':'Players sections'},tabButtons);
  const showProfile=(p,opener)=>openSamplePlayerProfile({player:p,opener,watch,toggle,onClose:()=>{if(active==='Watchlist'){draw();region.querySelector('#players-heading')?.focus();}}});
  function browse(mode){
    const filters={query:'',position:'all',ownership:'all',injury:'all'};
    let sort={key:'points',dir:'desc'};
    const result=h('div',{class:'fo-results'});
    const summary=h('p',{role:'status',class:'muted'});
    function refresh(){
      const source=mode==='Watchlist'?players.filter(p=>watch().has(p.key)):mode==='Injuries'?players.filter(p=>p.injury):players;
      const visible=filterPlayers(source,filters);
      summary.textContent=visible.length+' of '+source.length+' sample players';
      const cols=[
        {key:'name',label:'Player',id0:true,sortable:true,render:p=>h('button',{type:'button',class:'ubtn fo-player',on:{click:e=>showProfile(p,e.currentTarget)}},rowName(p))},
        {key:'ownership',label:'Roster status',sortable:true},
        {key:'points',label:'Fantasy points',num:true,sortable:true,render:p=>fmt(p.points)},
        {key:'pointsRank',label:'Points rank',num:true,sortable:true,render:p=>rank(p,'points')},
        {key:'ppg',label:'PPG',num:true,sortable:true,render:p=>fmt(p.ppg)},
        {key:'ppgRank',label:'PPG rank',num:true,sortable:true,render:p=>rank(p,'ppg')},
        {key:'games',label:'Scored games',num:true,sortable:true},
        {key:'injury',label:'Injury status',sortable:true,render:p=>status(p)},
        ...(mode==='Injuries'?[{key:'returnEstimate',label:'Return estimate',render:p=>p.returnEstimate?p.returnEstimate+' · '+p.returnSource:'Not available'},{key:'eligibility',label:'Lineup eligibility',render:()=> 'Not verified'}]:[]),
        {key:'salary',label:'Current salary',num:true,sortable:true,sortValue:p=>p.salaries[0],render:p=>p.ownership==='Free agent'?'No contract':money(p.salaries[0])}
      ];
      result.replaceChildren(visible.length?DataTable({caption:mode+' sample players',columns:cols,rows:visible,sort,onSort:s=>{sort=s;}}):Note(mode==='Watchlist'?'No matching saved players. Open a profile in Browse to add a player.':'No sample players match.'));
    }
    const query=h('input',{id:'players-search',class:'field',type:'search',placeholder:'Search sample players',on:{input:e=>{filters.query=e.target.value;refresh();}}});
    const controls=h('div',{class:'fo-controls'},h('label',{class:'fo-field',for:'players-search'},'Player search',query),
      field('Position','players-pos',[['all','All positions'],...POSITIONS.map(x=>[x,x])],v=>{filters.position=v;refresh();}),
      field('Acquisition','players-ownership',[['all','All players'],['My roster','My roster'],['Free agent','Free agents']],v=>{filters.ownership=v;refresh();}),
      ...(mode==='Injuries'?[field('Injury scope','players-injury',[['all','All injuries'],...['Questionable','Out','Injured reserve'].map(x=>[x,x])],v=>{filters.injury=v;refresh();})]:[]),
      Button({label:'Reset filters',onClick:()=>{query.value='';for(const id of ['players-pos','players-ownership','players-injury']){const node=document.getElementById(id);if(node)node.value='all';}Object.assign(filters,{query:'',position:'all',ownership:'all',injury:'all'});refresh();}}));
    refresh();
    return [Note(mode==='Watchlist'?'Kept in this browser for the selected sample franchise only. No account synchronization.':mode==='Injuries'?'Sample injury statuses and estimates only. A season-end estimate does not confirm a return.':'Sample roster and free-agent pool; not a league-wide census. Filters never recalculate ranks.'),controls,summary,result];
  }
  function compare(){
    const output=h('div',{class:'fo-results'});
    const options=players.map(p=>[p.key,p.name+' · '+p.pos]);
    const selects=compareKeys.map((k,i)=>field('Player '+(i+1),'compare-player-'+i,options,v=>{compareKeys[i]=v;refresh();}));
    selects.forEach((l,i)=>{l.querySelector('select').value=compareKeys[i];});
    function refresh(){
      if(new Set(compareKeys).size!==compareKeys.length){output.replaceChildren(Note('Choose two different players.'));return;}
      const selected=compareKeys.map(k=>players.find(p=>p.key===k));
      output.replaceChildren(DataTable({caption:'Compare sample players',columns:[
        {key:'metric',label:'Metric',id0:true},...selected.map((p,i)=>({key:'v'+i,label:p.name,render:r=>r.values[i]}))
      ],rows:[
        {metric:'Position',values:selected.map(p=>p.pos)},
        {metric:'Fantasy points',values:selected.map(p=>fmt(p.points))},
        {metric:'Points rank',values:selected.map(p=>rank(p,'points'))},
        {metric:'Points per game',values:selected.map(p=>fmt(p.ppg))},
        {metric:'PPG rank',values:selected.map(p=>rank(p,'ppg'))},
        {metric:'Scored games',values:selected.map(p=>p.games)},
        {metric:'Current salary',values:selected.map(p=>p.ownership==='Free agent'?'No contract':money(p.salaries[0]))},
        {metric:'Injury',values:selected.map(status)}
      ]}));
    }
    refresh();return [Note('Ranks are by position within the sample population.'),h('div',{class:'fo-controls'},selects),output];
  }
  function draw(){region.replaceChildren(h('h2',{id:'players-heading',tabindex:'-1'},active),...(active==='Compare'?compare():browse(active)));}
  draw();
  return Page(PageTitle('Players',franchise.name+' · Sample'),nav,region);
}});
