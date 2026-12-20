import {h} from '../lib/dom.js';
import {defineScreen} from '../core/tier.js';
import {store} from '../core/store.js';
import {Page,PageTitle,Note} from './shared.js';
import {DataTable} from '../components/table/table.js';
import {PlayerCell} from '../components/cell/cell.js';
import {Button,Checkbox} from '../components/controls/controls.js';
import {Money} from '../components/money/money.js';
import {POSITIONS,orNotAvailable} from '../format/index.js';
import {rankText,PPG_MINIMUM,SAMPLE_WEEKS} from '../data/sim_players.js';
import {YEARS} from '../data/sim_roster.js';
import {STAT_SECTIONS,statisticsPopulation,weeklyFinish,researchRow,displayStatistics} from '../data/sim_statistics.js';
import {openSamplePlayerProfile,sampleWatchlist,openSampleCompare} from './players.js';

const views=new Map();
const fmt=v=>orNotAvailable(v,n=>n.toFixed(1));
const rank=(p,k)=>rankText(p[k+'Rank'],p[k+'Denom']);
const field=(label,id,options,change)=>h('label',{class:'fo-field',for:id},label,h('select',{id,class:'field',on:{change:e=>change(e.target.value)}},options.map(([v,t])=>h('option',{value:v},t))));
const researchNotes={
  Movers:'Change in average scored points between the preceding four weeks and the latest four weeks. These are scoring signals, not causes.',
  Waiver:'Free-agent sample only. Not on a roster does not mean eligible to acquire. Market must establish eligibility.',
  Escalation:'Sample salary commitments from Front Office. A missing next-year contract is not a zero salary.',
  Value:'Sample fantasy points per thousand dollars of current salary. This descriptive calculation is not an approved valuation tier or trade grade.',
  Consistency:'Lowest and highest recorded weekly scores, with scored-game counts. Missing weeks are excluded.',
  Records:'Highest recorded week in this sample only. Official league records remain unavailable.'
};
export const statisticsScreen=defineScreen({id:'statistics',title:'Statistics',destination:'Statistics',tier: 'simulated',render:({franchise})=>{
  const population=statisticsPopulation(franchise.id),{watch,toggle}=sampleWatchlist(franchise.id,population);
  const research=population.map(researchRow);
  const defaults={position:'all',query:'',mine:'all',minimum:false};
  const key='sampleStatisticsView.'+franchise.id;
  let active=views.get(franchise.id)||STAT_SECTIONS[0];
  const region=h('section',{id:'stats-region','aria-labelledby':'stats-heading',class:'fo-panel'});
  const navButtons=STAT_SECTIONS.map(s=>h('button',{type:'button',class:'ubtn','aria-current':active===s?'page':null,on:{click:()=>{active=s;views.set(franchise.id,s);navButtons.forEach((b,i)=>STAT_SECTIONS[i]===s?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));draw();}}},s));
  const nav=h('nav',{class:'fo-nav','aria-label':'Statistics sections'},navButtons);
  const playerColumn={key:'name',label:'Player',id0:true,sortable:true,render:p=>h('button',{type:'button',class:'ubtn fo-player',on:{click:e=>openSamplePlayerProfile({player:p,opener:e.currentTarget,watch,toggle})}},PlayerCell({name:p.name,pos:p.pos,team:p.team}))};
  const baseCols=[playerColumn,{key:'ownership',label:'Roster status',sortable:true}];
  const pointsCols=[
    {key:'points',label:'Fantasy points',num:true,sortable:true,render:p=>fmt(p.points)},
    {key:'pointsRank',label:'Points rank',num:true,sortable:true,render:p=>rank(p,'points')},
    {key:'ppg',label:'PPG',num:true,sortable:true,render:p=>fmt(p.ppg)},
    {key:'ppgRank',label:'PPG rank',num:true,sortable:true,render:p=>rank(p,'ppg')},
    {key:'games',label:'Scored games',num:true,sortable:true}
  ];
  function methods(){
    return [Note('This build uses simulated data only. There are no live MFL, nflverse or historical reads.'),
      DataTable({caption:'Source and method states',columns:[{key:'metric',label:'Measure',id0:true},{key:'state',label:'State'},{key:'method',label:'Method or dependency'}],rows:[
        {metric:'Fantasy points',state:'Sample',method:'Sum of recorded weekly scores; missing scores excluded, genuine zero retained.'},
        {metric:'Points rank',state:'Sample',method:'Competition rank within position, before display filters.'},
        {metric:'PPG rank',state:'Sample',method:'Recorded points divided by scored games; minimum '+PPG_MINIMUM+' scored games; unrounded ranks.'},
        {metric:'Weekly finish',state:'Sample',method:'Competition rank within position for the selected week.'},
        {metric:'Opportunity / snaps',state:'Source review',method:'Awaiting source approval.'},
        {metric:'Expected points',state:'Not available',method:'Model approval required.'},
        {metric:'Performance tiers',state:'Not available',method:'Tier thresholds are not approved for publication.'},
        {metric:'Official scoring corrections',state:'Not available',method:'Independent confirmation required. MFL score updated, MFL score added and UPS data correction remain distinct.'}
      ]}),Note('Not available, stale and empty source states must not be reported as zero. No verified source refresh occurred in this build.')];
  }
  function tableView(section){
    const filters={...defaults};
    let sort={key:section==='Movers'?'move':section==='Value'?'value':section==='Records'?'high':'points',dir:'desc'};
    let week=SAMPLE_WEEKS[SAMPLE_WEEKS.length-1];
    let showStrip=false;
    const result=h('div',{class:'fo-results'});
    const message=h('p',{role:'status',class:'muted'});
    const saveStatus=h('p',{role:'status',class:'muted'});
    const input=h('input',{id:'stats-search',class:'field',type:'search',placeholder:'Search sample players',on:{input:e=>{filters.query=e.target.value;refresh();}}});
    const pos=field('Position','stats-pos',[['all','All positions'],...POSITIONS.map(p=>[p,p])],v=>{filters.position=v;refresh();});
    const mine=field('Roster status','stats-mine',[['all','All players'],['My roster','My roster'],['Free agent','Free agents']],v=>{filters.mine=v;refresh();});
    const minimum=Checkbox({label:'Only players with '+PPG_MINIMUM+' scored games',checked:false,onChange:v=>{filters.minimum=v;refresh();}});
    const valueCol=(key,label)=>({key,label,num:true,sortable:true,render:r=>fmt(r[key])});
    const moneyCol=(key,label,access)=>({key,label,num:true,sortable:true,sortValue:access,render:r=>Money({value:access(r)})});
    function refresh(){
      const source=section==='Waiver'?research.filter(p=>p.ownership==='Free agent'):research;
      let rows=displayStatistics(source,filters);
      let cols;
      if(section==='Weekly finishes'){
        const index=SAMPLE_WEEKS.indexOf(week);
        rows=rows.map(p=>{const finish=weeklyFinish(population,p,index);return {...p,weekPoints:p.weeks[index],finishRank:finish.rank,finishDenom:finish.denom};});
        cols=[...baseCols,valueCol('weekPoints','Week '+week+' points'),{key:'finishRank',label:'Position finish',num:true,sortable:true,render:p=>rankText(p.finishRank,p.finishDenom)}];
        if(showStrip)cols.push(...SAMPLE_WEEKS.map((w,i)=>({key:'w'+w,label:'W'+w+' finish',num:true,render:p=>{const r=weeklyFinish(population,p,i);return rankText(r.rank,r.denom);}})));
      }else if(section==='Movers')cols=[...baseCols,valueCol('prior','Prior 4 PPG'),{key:'priorGames',label:'Prior scores',num:true},valueCol('recent','Latest 4 PPG'),{key:'recentGames',label:'Latest scores',num:true},valueCol('move','Change')];
      else if(section==='Escalation')cols=[...baseCols,moneyCol('salary','Current salary',p=>p.salaries[0]),moneyCol('next','Next salary',p=>p.salaries[1]),moneyCol('escalation','Salary change',p=>p.escalation),{key:'finalYear',label:'Final year',sortable:true,render:r=>r.end===null?'No contract':r.finalYear?'Yes':'No'}];
      else if(section==='Value')cols=[...baseCols,...pointsCols,moneyCol('salary','Salary',p=>p.salaries[0]),valueCol('value','Points per thousand dollars')];
      else if(section==='Consistency'||section==='Records')cols=[...baseCols,...pointsCols,valueCol('low','Lowest scored week'),valueCol('high','Highest scored week')];
      else if(section==='Waiver')cols=[...baseCols,...pointsCols,{key:'eligibility',label:'Acquisition eligibility',render:()=> 'Not verified'}];
      else cols=[...baseCols,...pointsCols];
      const chosenSort=cols.some(c=>c.key===sort.key&&c.sortable)?sort:undefined;
      message.textContent=rows.length+' of '+source.length+' sample players';
      result.replaceChildren(rows.length?DataTable({caption:section+' sample statistics',columns:cols,rows,sort:chosenSort,onSort:s=>{sort=s;}}):Note('No sample players match these filters.'));
    }
    function applyFilters(v){
      const candidate=v&&typeof v==='object'?v:{};
      filters.position=POSITIONS.includes(candidate.position)?candidate.position:'all';
      filters.query=typeof candidate.query==='string'?candidate.query:'';
      filters.mine=['My roster','Free agent'].includes(candidate.mine)?candidate.mine:'all';
      filters.minimum=candidate.minimum===true;
      input.value=filters.query;pos.querySelector('select').value=filters.position;mine.querySelector('select').value=filters.mine;minimum.querySelector('input').checked=filters.minimum;
      refresh();
    }
    const controls=h('div',{class:'fo-controls'},h('label',{class:'fo-field',for:'stats-search'},'Search',input),pos,mine,minimum,
      Button({label:'Reset filters',onClick:()=>applyFilters(defaults)}),Button({label:'Compare players',onClick:()=>openSampleCompare(franchise.id)}));
    if(section==='Weekly finishes'){
      const weekControl=field('Week','stats-week',SAMPLE_WEEKS.map(w=>[String(w),'Week '+w]),v=>{week=Number(v);refresh();});
      weekControl.querySelector('select').value=String(week);
      controls.append(weekControl,Checkbox({label:'Show week-by-week finishes',checked:false,onChange:v=>{showStrip=v;refresh();}}));
      sort={key:'weekPoints',dir:'desc'};
    }
    const saveControls=h('div',{class:'fo-controls'},Button({label:'Save view on this device',onClick:()=>{const saved=store.set(key,{...filters});saveStatus.textContent=saved?'Filters saved in this browser.':'Filters saved for this session only.';}}),
      Button({label:'Load saved view',onClick:()=>{const saved=store.get(key);if(saved){applyFilters(saved);saveStatus.textContent='Saved filters loaded.';}else saveStatus.textContent='No saved view on this device.';}}));
    refresh();
    return [Note(researchNotes[section]||'2026 sample season · points and PPG position ranks use the full sample population. Display filters do not change ranks.'),controls,saveControls,saveStatus,message,result];
  }
  function draw(){
    const content=active==='Methods'?methods():active==='Opportunity'?[h('p',{class:'state not-available'},'Source review'),Note('Snap share and defensive opportunity remain unavailable until the source review clears. Expected points and performance tiers are also withheld.')]:tableView(active);
    region.replaceChildren(h('h2',{id:'stats-heading'},active),...content);
  }
  draw();return Page(PageTitle('Statistics',franchise.name+' · Sample'),nav,region);
}});
