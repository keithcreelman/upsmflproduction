import { h } from '../lib/dom.js';
import { defineScreen, TIERS } from '../core/tier.js';
import {VerifiedInjuries} from '../components/standings/injuries_verified.js';
import {PageHead,SectionTabs,sectionFrom,sectionHref} from '../components/kit/kit.js';
import {LEAGUE as LOCAL_STANDINGS} from '../data/league_now.js';
import {WatchlistPage} from '../components/player/watchlist_page.js';
import {PlayerTable,playersStamp} from '../components/player/browse.js';
import {PlayerCompare} from '../components/player/compare.js';
import {BuyLow} from '../components/player/buy_low.js';
import {LeagueContracts} from '../components/front_office/league_contracts.js';
import {countTabs} from '../components/player/research.js';
import { store } from '../core/store.js';
import { Page, PageTitle, Note } from './shared.js';
import { DataTable } from '../components/table/table.js';
import { PlayerCell } from '../components/cell/cell.js';
import { Money } from '../components/money/money.js';
import { Button } from '../components/controls/controls.js';
import { openDialog } from '../components/dialog/dialog.js';
import { POSITIONS, orNotAvailable } from '../format/index.js';
import { Identity } from '../components/identity/identity.js';
import { initialsOf } from '../format/index.js';
import { weeklyFinish } from '../data/sim_statistics.js';
import { YEARS } from '../data/sim_roster.js';
import { samplePlayers, rankSamplePlayers, filterPlayers, rankText, PPG_MINIMUM, SAMPLE_WEEKS, lastFourScoredPPG } from '../data/sim_players.js';
import { halfUpText } from '../data/half_up.js';
const sections=['Browse','Watchlist','Compare','Injuries'],real=['Browse','Watchlist','Compare','Contracts','Injuries','Buy low'];   // Contracts and Buy low need league data
const compareByFranchise=new Map();
export function compareSelection(franchiseId){let keys=compareByFranchise.get(franchiseId);if(!keys){keys=new Set();compareByFranchise.set(franchiseId,keys);}return keys;}
const goTo=section=>{location.hash=sectionHref('players',section);};
export function openSampleCompare(){goTo('Compare');}
export function WeeklyStrip(population,p,{bars=false}={}){
  const cells=SAMPLE_WEEKS.map((week,i)=>{
    const score=p.weeks[i], {rank,denom}=weeklyFinish(population,p,i);
    const missing=rank==null, zero=score===0, negative=Number.isFinite(score)&&score<0;
    const tone=missing?'missing':zero?'zero':negative?'negative':rank<=12?'top':rank<=24?'middle':'lower';
    return {text:missing?'—':zero?'0':negative?'−':String(rank),tone,desc:'Week '+week+': '+(missing?'No MFL score':(zero?'Scored zero, ':negative?'Negative score, ':'')+rank+' of '+denom)};
  });
  return h('span',{class:'research-strip'+(bars?' bars':''),role:'img','aria-label':cells.map(x=>x.desc).join('; ')},cells.map(c=>h('span',{class:'research-week '+c.tone,title:c.desc,'aria-hidden':'true'},bars&&['top','middle','lower'].includes(c.tone)?'':c.text)));
}
export const weeklyLegend=()=>h('p',{class:'research-legend muted cap'},h('b',null,'Weekly finish: '),'Top 12 · 13–24 · Below 24 · 0 scored zero · − negative · — no recorded score. Sample position ranks.');
export function compareControl(selection,p,refresh){
  return h('input',{type:'checkbox','data-compare':p.key,'aria-label':'Compare '+p.name,checked:selection.has(p.key),disabled:selection.size>=4&&!selection.has(p.key),on:{change:e=>{if(e.target.checked&&selection.size<4)selection.add(p.key);else selection.delete(p.key);refresh();}}});
}
export function compareTray(selection,players,onOpen,onClear){
  const tray=h('div',{class:'research-tray',role:'group','aria-label':'Player comparison'});
  const update=()=>{tray.replaceChildren(h('strong',{role:'status'},'Compare ('+selection.size+' of 4)'),h('span',{class:'muted'},players.filter(p=>selection.has(p.key)).map(p=>p.name).join(' · ')),Button({label:'Open Compare',variant:'pri',disabled:selection.size<2,onClick:onOpen}),Button({label:'Clear selection',disabled:!selection.size,onClick:onClear}));};
  update();return {tray,update};
}
export function syncCompareControls(host,selection){
  host.querySelectorAll('[data-compare]').forEach(c=>{c.checked=selection.has(c.dataset.compare);c.disabled=selection.size>=4&&!c.checked;});
}

const fmt=v=>orNotAvailable(v,n=>halfUpText(n));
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
    body.append(h('div',{class:'player-profile-head'},h('span',{class:'player-avatar',role:'img','aria-label':'Player initials'},initialsOf(p.name)),h('div',{class:'player-profile-context'},rowName(p),h('p',{class:'muted cap'},p.ownership,' · Sample')),watchBtn),
      h('div',{class:'player-metrics'},...[[fmt(p.points),'Fantasy points'],[fmt(p.ppg),'Points per game'],[rank(p,'points'),'Position points rank']].map(([value,label])=>h('div',null,h('strong',null,value),h('small',{class:'muted'},label)))),notice,
      h('nav',{class:'fo-nav','aria-label':'Player profile sections'},profileTabs),detailPanel);
    renderDetail();
    const sheet=openDialog({title:p.name,returnFocus:opener,size:'large',body,actions:[{label:'Close',variant:'pri'}],onClose});
    sheet.layer.classList.add('player-sheet-layer');
}
// With league data every section is real; the sample version below is only for a build without it. The two are never mixed on a page.
function leaguePlayers(franchise,snapshot){
  const active=sectionFrom(real);
  const region=h('section',{id:'players-region',class:'fo-panel','aria-labelledby':'players-heading',dataset:{tier:TIERS.verified.id}});
  const toCompare=()=>goTo('Compare');
  const build={Browse:()=>PlayerTable({snapshot,franchiseId:franchise.id,onCompare:toCompare}),Watchlist:()=>WatchlistPage({snapshot,franchiseId:franchise.id}),
    'Buy low':()=>BuyLow({snapshot,franchiseId:franchise.id}),
    Contracts:()=>[snapshot.contracts?LeagueContracts(snapshot,franchise.id):Note('Contracts aren’t available in this build.')],
    Compare:()=>PlayerCompare({snapshot,franchiseId:franchise.id}),Injuries:()=>snapshot.injuries?[VerifiedInjuries(snapshot,franchise.id)]:[Note('No injury list in this build.')]};
  region.append(h('h2',{id:'players-heading',tabindex:'-1',class:'research-section-heading'},active),...build[active]());
  const page=Page(PageHead({title:'Players',stamp:playersStamp(snapshot)}),countTabs(SectionTabs({area:'players',label:'Players sections',sections:real,active}),franchise.id),region);
  page.classList.add('research-page','players-page','players-real');page.dataset.section=active.toLowerCase();return page;
}
export const playersScreen=defineScreen({id:'players',title:'Players',destination:'Players',tier: 'simulated',render:({franchise})=>{
  if(LOCAL_STANDINGS?.playerScores)return leaguePlayers(franchise,LOCAL_STANDINGS);
  const players=rankSamplePlayers(samplePlayers(franchise.id));
  const {watch,toggle}=sampleWatchlist(franchise.id,players);
  const active=sectionFrom(sections);
  const selected=compareSelection(franchise.id);
  let compareKeys=selected.size>=2?[...selected]:[players[0].key,players[1].key];
  const region=h('section',{id:'players-region',class:'fo-panel','aria-labelledby':'players-heading'});
  const nav=SectionTabs({area:'players',label:'Players sections',sections,active});
  const showProfile=(p,opener)=>openSamplePlayerProfile({player:p,opener,watch,toggle,onClose:()=>{if(active==='Watchlist'){draw();region.querySelector('#players-heading')?.focus();}else{const b=[...region.querySelectorAll('.research-star')].find(x=>x.getAttribute('aria-label')==='Watchlist: '+p.name);if(b){b.setAttribute('aria-pressed',String(watch().has(p.key)));b.textContent=watch().has(p.key)?'★':'☆';}}}});
  function browse(mode){
    const filters={query:'',position:'all',ownership:'all',injury:'all'};
    let sort={key:'points',dir:'desc'},preset='all',columnSet='balanced';
    const result=h('div',{class:'fo-results'});
    const summary=h('p',{role:'status',class:'muted cap'});
    const tray=compareTray(selected,players,()=>{goTo('Compare');},()=>{selected.clear();syncSelected();region.querySelector('input[data-compare]')?.focus();});
    function syncSelected(){syncCompareControls(result,selected);tray.update();}
    function watchButton(p){const b=h('button',{type:'button',class:'research-star','aria-label':'Watchlist: '+p.name,'aria-pressed':String(watch().has(p.key)),on:{click:()=>{const added=toggle(p);b.setAttribute('aria-pressed',String(added));b.textContent=added?'★':'☆';if(mode==='Watchlist'||preset==='watch'){refresh();summary.focus();}}}},watch().has(p.key)?'★':'☆');return b;}
    summary.tabIndex=-1;
    function refresh(){
      const source=mode==='Watchlist'?players.filter(p=>watch().has(p.key)):mode==='Injuries'?players.filter(p=>p.injury):players;
      const visible=filterPlayers(source,filters).filter(p=>preset==='expiring'?p.end===YEARS[0]:preset==='injured'?!!p.injury:preset==='watch'?watch().has(p.key):true);
      summary.textContent=visible.length+' of '+source.length+' sample players';
      const cols=[
        {key:'compare',label:'Cmp',render:p=>compareControl(selected,p,syncSelected)},
        {key:'watch',label:'Watch',render:watchButton},
        {key:'pointsRank',label:'Pts rank',num:true,sortable:true,render:p=>rank(p,'points')},
        {key:'ppgRank',label:'PPG rank',num:true,sortable:true,render:p=>rank(p,'ppg')},
        {key:'name',label:'Player',id0:true,sortable:true,render:p=>h('button',{type:'button',class:'ubtn fo-player',on:{click:e=>showProfile(p,e.currentTarget)}},rowName(p))},
        {key:'ownership',label:'UPS team / status',sortable:true,render:p=>p.ownership==='My roster'?h('span',{class:'research-owner'},Identity({franchise,slot:'tableCell'}),'My roster'):p.ownership},
        {key:'games',label:'G',num:true,sortable:true},{key:'nflGames',label:'Stat wks',render:()=> 'Not available'},
        {key:'points',label:'Fantasy points',num:true,sortable:true,render:p=>fmt(p.points)},
        {key:'ppg',label:'PPG',num:true,sortable:true,render:p=>fmt(p.ppg)},{key:'lastFour',label:'Last 4 G · PPG',num:true,sortable:true,sortValue:lastFourScoredPPG,render:p=>fmt(lastFourScoredPPG(p))},
        {key:'injury',label:'Injury status',sortable:true,render:p=>status(p)},
        ...(mode==='Injuries'?[{key:'returnEstimate',label:'Return estimate',render:p=>p.returnEstimate?p.returnEstimate+' · '+p.returnSource:'Not available'},{key:'eligibility',label:'Lineup eligibility',render:()=> 'Not verified'}]:[]),
        {key:'salary',label:String(YEARS[0])+' salary',num:true,sortable:true,sortValue:p=>p.salaries[0],render:p=>p.ownership==='Free agent'?'No contract':money(p.salaries[0])},
        {key:'end',label:'Contract',sortable:true,render:p=>p.end==null?'No contract':p.end===YEARS[0]?'Final year':'Ends after '+p.end},
        {key:'eligibilityState',label:'Acquisition · Market',render:p=>h('span',{class:'state '+(p.ownership==='My roster'?'replay':'not-verified')},p.ownership==='My roster'?'On a UPS roster':'Not verified')},
        ...(columnSet==='balanced'?[{key:'weekstrip',label:'Weeks 1–14 · weekly finish',render:p=>WeeklyStrip(players,p)}]:[])
      ];
      result.replaceChildren(visible.length?DataTable({caption:mode+' sample players',tableClass:'research-ledger players-ledger',columns:cols,rows:visible,sort,onSort:s=>{sort=s;},mineKey:p=>p.ownership==='My roster'}):Note(mode==='Watchlist'?'No matching saved players. Open a profile in Browse to add a player.':'No sample players match.'));
      syncSelected();
    }
    const query=h('input',{id:'players-search',class:'field',type:'search',placeholder:'Search sample players',on:{input:e=>{filters.query=e.target.value;refresh();}}});
    const presetList=[['all','All'],['Free agent','Free agents'],['expiring','Expiring'],['young','Young talent'],['recent','Recent performers'],['injured','Injured'],['My roster','My roster'],['watch','Watchlist']];
    const presets=h('div',{class:'research-presets',role:'group','aria-label':'Player presets'},h('span',{class:'research-filter-label'},'Preset'));
    const setPreset=v=>{preset=v;filters.ownership=['Free agent','My roster'].includes(v)?v:'all';document.getElementById('players-ownership').value=filters.ownership;markPresets();refresh();};
    const markPresets=()=>presets.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.preset===preset)));
    presetList.forEach(([v,label])=>presets.append(h('button',{type:'button',class:'ubtn sm','aria-label':'Preset: '+label,'aria-pressed':String(v===preset),dataset:{preset:v},disabled:['young','recent'].includes(v),title:['young','recent'].includes(v)?'Source or preset definition not available':null,on:{click:()=>setPreset(v)}},label)));
    const positionBar=h('div',{class:'research-presets',role:'group','aria-label':'Position shortcuts'},h('span',{class:'research-filter-label'},'Position'),['all',...POSITIONS].map(v=>h('button',{type:'button',class:'ubtn sm','aria-pressed':String(v==='all'),dataset:{pos:v},on:{click:()=>{filters.position=v;document.getElementById('players-pos').value=v;markPositions();refresh();}}},v==='all'?'All positions':v)));
    function markPositions(){positionBar.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pos===filters.position)));}
    const controls=h('div',{class:'fo-controls'},h('label',{class:'fo-field',for:'players-search'},'Player search',query),
      field('Position','players-pos',[['all','All positions'],...POSITIONS.map(x=>[x,x])],v=>{filters.position=v;markPositions();refresh();}),
      field('Acquisition','players-ownership',[['all','All players'],['My roster','My roster'],['Free agent','Free agents']],v=>{filters.ownership=v;preset=v==='all'?'all':v;markPresets();refresh();}),
      field('Columns','players-columns',[['balanced','Balanced'],['compact','Compact']],v=>{columnSet=v;refresh();}),
      ...(mode==='Injuries'?[field('Injury scope','players-injury',[['all','All injuries'],...['Questionable','Out','Injured reserve'].map(x=>[x,x])],v=>{filters.injury=v;refresh();})]:[]),
      Button({label:'Reset filters',onClick:()=>{query.value='';for(const id of ['players-pos','players-ownership','players-injury']){const node=document.getElementById(id);if(node)node.value='all';}Object.assign(filters,{query:'',position:'all',ownership:'all',injury:'all'});preset='all';markPresets();markPositions();refresh();}}));
    refresh();
    return [...(mode==='Browse'?[presets]:[]),positionBar,controls,h('div',{class:'research-context'},'Regular season '+YEARS[0]+' · Weeks 1–14 · Sample'),summary,result,weeklyLegend(),tray.tray,Note(mode==='Watchlist'?'Kept in this browser for the selected sample franchise only. No account synchronization.':mode==='Injuries'?'Sample injury statuses and estimates only. A season-end estimate does not confirm a return.':'G = recorded MFL score weeks; weeks with an NFL statistic are unavailable. Last 4 G = last four scored games, not the last four calendar weeks. Salary and contract: from simulated Front Office. Acquisition requires a Market answer; roster ownership is not trade eligibility. Filters never recalculate ranks.')];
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
    refresh();return [Note('Ranks are by position within the sample population.'),h('div',{class:'fo-controls'},selects,Button({label:'Add player',disabled:compareKeys.length>=4,onClick:()=>{compareKeys.push(players.find(p=>!compareKeys.includes(p.key)).key);draw();region.querySelector('#players-heading')?.focus();}}),Button({label:'Remove last player',disabled:compareKeys.length<=2,onClick:()=>{compareKeys.pop();draw();region.querySelector('#players-heading')?.focus();}})),output];
  }
  function draw(){region.replaceChildren(h('h2',{id:'players-heading',tabindex:'-1',class:active==='Browse'?'research-section-heading':null},active),...(active==='Compare'?compare():browse(active)));}
  draw();
  const page=Page(PageTitle('Players','Scouting across the sample player population · '+franchise.name),nav,region);page.classList.add('research-page','players-page');return page;
}});
