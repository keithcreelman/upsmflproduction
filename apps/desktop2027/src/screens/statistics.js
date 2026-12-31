import {h} from '../lib/dom.js';
import {Identity} from '../components/identity/identity.js';
import {defineScreen} from '../core/tier.js';
import {store} from '../core/store.js';
import {LEAGUE as LOCAL_STANDINGS} from '../data/league_now.js';
import {Page,PageTitle,Note} from './shared.js';
import {DataTable} from '../components/table/table.js';
import {PlayerCell} from '../components/cell/cell.js';
import {Button,Checkbox} from '../components/controls/controls.js';
import {Money} from '../components/money/money.js';
import {POSITIONS,orNotAvailable,snapshotDateLabel} from '../format/index.js';
import {rankText,PPG_MINIMUM,SAMPLE_WEEKS} from '../data/sim_players.js';
import {YEARS} from '../data/sim_roster.js';
import {STAT_SECTIONS,statisticsPopulation,weeklyFinish,researchRow,displayStatistics} from '../data/sim_statistics.js';
import {openSamplePlayerProfile,sampleWatchlist,openSampleCompare,WeeklyStrip,weeklyLegend,compareSelection,compareControl,compareTray,syncCompareControls} from './players.js';
import {PageHead,SectionTabs,sectionFrom,sectionHref} from '../components/kit/kit.js';
import {SavedLine} from '../components/kit/saved.js';
import {StatePanel} from '../components/state/state.js';
import {resultsLine,scoresLine} from '../components/standings/as_of.js';
import {etClock} from '../live/when.js';
import {playerIndex,indexForWeeks} from '../data/player_index.js';
import {statisticsBook,bookSeasons,pastIndex,recentIndex} from '../data/statistics_model.js';
import {PointsAgainst,Schedule,Pace} from '../components/statistics/team_views.js';
import {DraftPrices,BettingLines} from '../components/statistics/draft_prices.js';
import {Value} from '../components/statistics/value.js';
import {Eras} from '../components/statistics/eras.js';
import {Records} from '../components/statistics/records.js';
import {Methods} from '../components/statistics/methods.js';
import {Corrections} from '../components/statistics/corrections.js';
import {Compare} from '../components/statistics/compare.js';
import {takeStatisticsAsk} from '../data/statistics_ask.js';
import {statNames} from '../data/player_stats.js';
import {addPageFile} from '../components/statistics/page_file.js';
import {Trends,openLens,LENSES} from '../components/statistics/trends.js';
import {PlayerStats,configOf,setConfig,showConsistency,showStandard,captured,describeView} from '../components/statistics/player_table.js';
import {ByWeek} from '../components/statistics/by_week.js';
import {SameWeeks} from '../components/statistics/same_weeks.js';
import {menu} from '../components/statistics/ui.js';
import {SavedMenu,savedViews,saveView,csvCell,csvText,exportRows} from '../components/statistics/saved.js';
import {statLine,sortLines,bestWeeks,teamBests,TREND_WEEKS,TREND_MINIMUM} from '../components/statistics/lines.js';
import {filters,POSITION_FILTERS,inPosition,periodWeeks,periodLabel} from '../components/statistics/state.js';
import {halfUpText} from '../data/half_up.js';
export {POSITION_FILTERS,inPosition,periodWeeks,periodLabel,statLine,sortLines,bestWeeks,teamBests,TREND_WEEKS,TREND_MINIMUM,LENSES,savedViews,saveView,csvCell,csvText,exportRows};

// ---------- with league data ----------
// Everything here comes from the weekly UPS scores on this site. A missing week is never a zero and never counts as a game.
/** The approved sections, in order. */
export const STATS_SECTIONS=Object.freeze(['Player stats','Trends','Value','Records','Methods']);
/** The approved second group, kept in one menu so the main sections stay on one line. */
export const MORE_SECTIONS=Object.freeze(['Points against','Schedule','Pace','Draft prices','Betting lines','Positions by era']);
/** Views inside a section, and names earlier links and saved views still use: [name in the address, the tab it belongs to]. */
export const INNER_SECTIONS=Object.freeze([['Compare','Player stats'],['Stat corrections','Methods'],['Week by week','Player stats'],['By week','Player stats'],['Consistency','Player stats'],['How it works','Methods'],['Season highs','Records']]);
export function statisticsStamp(snapshot){
 const live=snapshot.live,index=playerIndex(snapshot);
 return (index.everyoneReads?scoresLine(index,'Scores',snapshot):resultsLine(snapshot,'Scores'))+(live?.teams?' · rosters '+etClock(live.teams):live?' · rosters from '+snapshotDateLabel(snapshot.snapshotDate):'');
}
const VIEWS={Trends,Value,Records,Methods,Compare,'Stat corrections':Corrections,'Points against':PointsAgainst,Schedule,Pace,'Draft prices':DraftPrices,'Betting lines':BettingLines,'Positions by era':Eras};
/** The main sections as tabs, and the second group in one menu that names the open one. */
function StatsTabs(active){
 const tabs=SectionTabs({area:'statistics',label:'Statistics sections',sections:STATS_SECTIONS,active}),here=MORE_SECTIONS.includes(active);
 const box=menu(here?'More views: '+active:'More views',h('ul',{class:'st-morelist'},MORE_SECTIONS.map(s=>h('li',null,h('a',{class:'ulink',href:sectionHref('statistics',s),'aria-current':s===active?'page':null},s)))));
 box.classList.add('st-more');if(here)box.classList.add('is-here');tabs.append(box,h('span',{class:'st-saved'},SavedLine('Saved views are kept in this browser only',u=>u.kind==='columns')));return tabs;
}
/** Opens a saved view, whichever version of the page saved it. */
function applySaved(v,{book,redraw,section}){
 const one=v.section==='Trends';
 Object.assign(filters,{pos:v.pos,team:v.team,minimum:v.minimum,under:v.under===true&&!v.minimum,least:v.least??null,part:v.part??1,query:'',season:v.season!=null&&v.season!==book?.season&&book?.seasons[v.season]?v.season:null,vs:v.vs!=null&&book?.seasons[v.vs]?v.vs:null,byWeek:v.byWeek===true||v.section==='Week by week',each:v.each??'total',listed:v.listed??'all',period:{...v.period}});
 if(one)openLens(v);
 else if(v.section==='Consistency')showConsistency();
 else{
  // Views saved before column groups existed named one set of figures and listed single columns.
  const groups=v.groups??(!v.set||v.set==='points'?['ups','range','weekly']:['ups',...(v.set==='every'?['use']:['box:'+v.set])]);
  setConfig(v.pos,{name:v.name,groups:[...groups],hidden:new Set(v.hidden),sort:{...v.sort},where:(v.where??[]).map(w=>({...w}))});
 }
 const to=one?'Trends':'Player stats';if(to===section)redraw('stats-views');else location.hash=sectionHref('statistics',to);
}
/** Opened from a player's page or the search: {pos?, query?, set?}. set: a group of football figures by name, or 'every' for all the position has. */
function openAsked(ask){
 const pos=ask.pos??'all',groups=ask.set&&pos!=='all'?[...new Set(statNames(pos).map(s=>s.group))].filter(g=>ask.set==='every'||g===ask.set).map(g=>'box:'+g):[];
 Object.assign(filters,{pos,query:ask.query??'',team:'all',listed:'all',season:null,vs:null,byWeek:false,minimum:!ask.query,under:false,least:null,part:1});
 showStandard();if(groups.length)setConfig(pos,{...configOf(pos),name:'Changed',groups:['ups',...groups]});
}
export function LeagueStatistics({snapshot,franchise}){
 const ask=takeStatisticsAsk();if(ask)openAsked(ask);
 const asked=sectionFrom([...STATS_SECTIONS,...MORE_SECTIONS,...INNER_SECTIONS.map(s=>s[0])]),tab=INNER_SECTIONS.find(s=>s[0]===asked)?.[1]??asked,section=VIEWS[asked]?asked:tab;
 const full=playerIndex(snapshot),stamp=statisticsStamp(snapshot),host=h('div',{class:'dr-view'}),book=statisticsBook();
 // An earlier address opens the same content where it lives now.
 if(asked==='Consistency')showConsistency();
 if(['Week by week','By week'].includes(asked)){filters.byWeek=true;filters.vs=null;}else if(section==='Player stats')filters.byWeek=false;
 function draw(focus){
  const on=host.contains(document.activeElement)?document.activeElement:null,group=on?.closest('[role="group"][aria-label]');
  const back=focus?'#'+focus:on?.id?'#'+CSS.escape(on.id):on?.dataset.value&&group?'[aria-label="'+CSS.escape(group.getAttribute('aria-label'))+'"] [data-value="'+CSS.escape(on.dataset.value)+'"]':null,opened=on?.closest('.st-periods')||focus&&host.querySelector('#'+CSS.escape(focus))?.closest('.st-menu')?.open?back:null;
  const ready=full?.players.some(p=>p.games),args={snapshot,full,index:full,book,franchiseId:franchise.id,section,stamp,redraw:draw,applyView:v=>applySaved(v,{book,redraw:draw,section})};
  host.replaceChildren(...[!ready?[StatePanel({kind:'unavailable',title:'Player scores aren’t available right now'})]:section==='Player stats'?players(args):VIEWS[section](args)].flat().filter(Boolean));
  if(ready&&section!=='Methods')addPageFile(host,{title:section,stamp});
  const at=back?host.querySelector(back):null,within=at?.closest('.st-menu');
  // A choice made inside a menu keeps the menu open, on the same choice.
  if(within&&opened&&!at.matches('#stats-views'))within.open=true;
  (at?.checkVisibility()?at:within?.querySelector('summary'))?.focus();
  requestAnimationFrame(()=>{for(const n of host.querySelectorAll('.st-positions,.research-presets')){const chosen=n.querySelector('[aria-pressed="true"]');if(chosen)n.scrollLeft+=Math.max(0,chosen.getBoundingClientRect().right-n.getBoundingClientRect().right+chosen.offsetWidth);}});   // on a phone the choice made stays in sight
 }
 /** The research table, the same weeks in two seasons, or the week-by-week map: one place, one set of choices. */
 function players(args){
  const past=book&&filters.season!==null&&bookSeasons(book).includes(filters.season)?pastIndex(book,filters.season,full):null,whole=past??full;
  if(!periodWeeks(whole,filters.period))filters.period={kind:'regular'};   // a saved choice of weeks this copy or season doesn't have
  let {from,to}=periodWeeks(whole,filters.period);
  if(filters.vs!==null&&book&&filters.vs!==whole.season&&bookSeasons(book).includes(filters.vs)){
   const second=filters.vs===full.season?full:pastIndex(book,filters.vs,full),last=filters.period.kind==='regular'?second.regularThrough:second.through;to=Math.min(to,last);
   if(from<=to){const saved=SavedMenu({franchiseId:franchise.id,current:'Same weeks',standard:()=>{filters.vs=null;showStandard();draw('stats-views');},use:args.applyView,capture:()=>({section:'Player stats',...captured(),groups:[...configOf(filters.pos).groups],hidden:[],sort:{key:'points',dir:'desc'}}),describe:describeView(full)});
    return SameWeeks({...args,index:indexForWeeks(whole,from,to),other:indexForWeeks(second,from,to),saved});}
  }
  filters.vs=null;
  if(filters.byWeek)return ByWeek({...args,index:indexForWeeks(whole,from,to),table:()=>{filters.byWeek=false;draw('stats-period');}});
  return PlayerStats({...args,index:filters.period.kind==='games'?recentIndex(whole):indexForWeeks(whole,from,to)});
 }
 draw();
 return h('div',{class:'pg research-page statistics-page dr-page st-page'},PageHead({title:'Statistics',stamp:'Research across every player, period and season',right:h('span',{class:'st-asof'},stamp)}),StatsTabs(tab),host);
}

// ---------- sample build ----------
const views=new Map();
const fmt=v=>orNotAvailable(v,n=>halfUpText(n));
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
  if(LOCAL_STANDINGS?.playerScores)return LeagueStatistics({snapshot:LOCAL_STANDINGS,franchise});
  const population=statisticsPopulation(franchise.id),{watch,toggle}=sampleWatchlist(franchise.id,population);
  const research=population.map(researchRow);
  const selection=compareSelection(franchise.id);
  const key='sampleStatisticsView.'+franchise.id;
  let active=views.get(franchise.id)||STAT_SECTIONS[0];
  const region=h('section',{id:'stats-region','aria-labelledby':'stats-heading',class:'fo-panel'});
  const navButtons=STAT_SECTIONS.map(s=>h('button',{type:'button',class:'ubtn','aria-current':active===s?'page':null,on:{click:()=>{active=s;views.set(franchise.id,s);navButtons.forEach((b,i)=>STAT_SECTIONS[i]===s?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));draw();}}},s));
  const nav=h('nav',{class:'fo-nav','aria-label':'Statistics sections'},navButtons);
  const playerColumn={key:'name',label:'Player',id0:true,sortable:true,render:p=>h('button',{type:'button',class:'ubtn fo-player',on:{click:e=>openSamplePlayerProfile({player:p,opener:e.currentTarget,watch,toggle})}},PlayerCell({name:p.name,pos:p.pos,team:p.team}))};
  const baseCols=[playerColumn,{key:'ownership',label:'UPS team / status',sortable:true,render:p=>p.ownership==='My roster'?h('span',{class:'research-owner'},Identity({franchise,slot:'tableCell'}),'My roster'):p.ownership}];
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
    const defaults={position:'all',query:'',mine:'all',minimum:section==='Player stats'};
    const filters={...defaults};
    let sort={key:section==='Movers'?'move':section==='Value'?'value':section==='Records'?'high':'points',dir:'desc'};
    let week=SAMPLE_WEEKS[SAMPLE_WEEKS.length-1];
    let showStrip=false, numericStrip=false;
    const result=h('div',{class:'fo-results'});
    const message=h('p',{role:'status',class:'muted cap'});
    const tray=compareTray(selection,population,()=>openSampleCompare(franchise.id),()=>{selection.clear();syncSelected();result.querySelector('input[data-compare]')?.focus();});
    function syncSelected(){syncCompareControls(result,selection);tray.update();}
    const saveStatus=h('p',{role:'status',class:'muted'});
    const input=h('input',{id:'stats-search',class:'field',type:'search',placeholder:'Search sample players',on:{input:e=>{filters.query=e.target.value;refresh();}}});
    const pos=field('Position','stats-pos',[['all','All positions'],...POSITIONS.map(p=>[p,p])],v=>{filters.position=v;markPositions();refresh();});
    const mine=field('Roster status','stats-mine',[['all','All players'],['My roster','My roster'],['Free agent','Free agents']],v=>{filters.mine=v;refresh();});
    const minimum=Checkbox({label:'Only players with '+PPG_MINIMUM+' scored games',checked:defaults.minimum,onChange:v=>{filters.minimum=v;refresh();}});
    const valueCol=(key,label)=>({key,label,num:true,sortable:true,render:r=>fmt(r[key])});
    const moneyCol=(key,label,access)=>({key,label,num:true,sortable:true,sortValue:access,render:r=>Money({value:access(r)})});
    function refresh(){
      const source=section==='Waiver'?research.filter(p=>p.ownership==='Free agent'):section==='Player stats'?research.filter(p=>Number.isFinite(p.points)):research;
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
      if(section==='Player stats')cols=[
        {key:'compare',label:'Cmp',render:p=>compareControl(selection,p,syncSelected)},
        pointsCols[1],pointsCols[3],...baseCols,pointsCols[4],pointsCols[0],{...pointsCols[2],label:'Actual PPG'},
        {key:'weekstrip',label:'Weeks 1–14 · weekly finish',render:p=>WeeklyStrip(population,p,{bars:!numericStrip})},
        {key:'top12',label:'Top 12',num:true,render:p=>SAMPLE_WEEKS.filter((w,i)=>{const r=weeklyFinish(population,p,i).rank;return r!=null&&r<=12;}).length},
        {key:'top24',label:'Top 24',num:true,render:p=>SAMPLE_WEEKS.filter((w,i)=>{const r=weeklyFinish(population,p,i).rank;return r!=null&&r<=24;}).length},
        {key:'xfp',label:'xFP PPG',render:()=> 'Not available'},{key:'overExpected',label:'Over expectations',render:()=> 'Not available'}
      ];
      const chosenSort=cols.some(c=>c.key===sort.key&&c.sortable)?sort:undefined;
      message.textContent=rows.length+' of '+source.length+' sample players'+(section==='Player stats'?' with a recorded score · position ranks use the full sample population':'');
      result.replaceChildren(rows.length?DataTable({caption:section+' sample statistics',tableClass:section==='Player stats'?'research-ledger stats-ledger':undefined,columns:cols,rows,sort:chosenSort,onSort:s=>{sort=s;},mineKey:p=>p.ownership==='My roster'}):Note('No sample players match these filters.'));
      syncSelected();
    }
    function applyFilters(v){
      const candidate=v&&typeof v==='object'?v:{};
      filters.position=POSITIONS.includes(candidate.position)?candidate.position:'all';
      filters.query=typeof candidate.query==='string'?candidate.query:'';
      filters.mine=['My roster','Free agent'].includes(candidate.mine)?candidate.mine:'all';
      filters.minimum=candidate.minimum===true;
      input.value=filters.query;pos.querySelector('select').value=filters.position;mine.querySelector('select').value=filters.mine;minimum.querySelector('input').checked=filters.minimum;
      markPositions();refresh();
    }
    const positionBar=h('div',{class:'research-presets',role:'group','aria-label':'Position shortcuts'},h('span',{class:'research-filter-label'},'Position'),['all',...POSITIONS].map(v=>h('button',{type:'button',class:'ubtn sm',dataset:{pos:v},'aria-pressed':String(v==='all'),on:{click:()=>{filters.position=v;pos.querySelector('select').value=v;markPositions();refresh();}}},v==='all'?'All positions':v)));
    function markPositions(){positionBar.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pos===filters.position)));}
    const controls=h('div',{class:'fo-controls'},h('label',{class:'fo-field',for:'stats-search'},'Search',input),pos,mine,minimum,
      Button({label:'Reset filters',onClick:()=>applyFilters(defaults)}),Button({label:'Compare players',onClick:()=>openSampleCompare(franchise.id)}));
    if(section==='Player stats') controls.append(Checkbox({label:'View weekly finishes as numbers',checked:false,onChange:v=>{numericStrip=v;refresh();}}));
    if(section==='Weekly finishes'){
      const weekControl=field('Week','stats-week',SAMPLE_WEEKS.map(w=>[String(w),'Week '+w]),v=>{week=Number(v);refresh();});
      weekControl.querySelector('select').value=String(week);
      controls.append(weekControl,Checkbox({label:'Show week-by-week finishes',checked:false,onChange:v=>{showStrip=v;refresh();}}));
      sort={key:'weekPoints',dir:'desc'};
    }
    const saveControls=h('div',{class:'fo-controls'},Button({label:'Save view on this device',onClick:()=>{const saved=store.set(key,{...filters});saveStatus.textContent=saved?'Filters saved in this browser.':'Filters saved for this session only.';}}),
      Button({label:'Load saved view',onClick:()=>{const saved=store.get(key);if(saved){applyFilters(saved);saveStatus.textContent='Saved filters loaded.';}else saveStatus.textContent='No saved view on this device.';}}));
    refresh();
    return [positionBar,controls,h('div',{class:'research-context'},'Regular season '+YEARS[0]+' · Weeks 1–14 · Sample'),message,result,...(section==='Player stats'?[weeklyLegend(),tray.tray]:[]),h('div',{class:'research-saved'},saveControls,saveStatus),Note(researchNotes[section]||'Points and PPG position ranks use the full sample population. Display filters do not change ranks. Usage and snap sources remain under review.')];
  }
  function draw(){
    const content=active==='Methods'?methods():active==='Opportunity'?[h('p',{class:'state not-available'},'Source review'),Note('Snap share and defensive opportunity remain unavailable until the source review clears. Expected points and performance tiers are also withheld.')]:tableView(active);
    region.replaceChildren(h('h2',{id:'stats-heading',class:active==='Player stats'?'research-section-heading':null},active),...content);
  }
  draw();const page=Page(PageTitle('Statistics','Research across the sample player population · '+franchise.name),nav,region);page.classList.add('research-page','statistics-page');return page;
}});
