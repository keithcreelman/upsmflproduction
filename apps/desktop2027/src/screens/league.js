import {viewState,followState} from '../core/view_state.js';
import { Identity } from '../components/identity/identity.js';
import {h,append} from '../lib/dom.js';
import {LEAGUE as LOCAL_STANDINGS} from '../data/league_now.js';
import {VerifiedStandings,ColumnChoice,STANDINGS_VIEWS} from '../components/standings/standings_verified.js';
import {WeeklyModes,WEEKLY_MODES} from '../components/standings/weekly_trends.js';
import {etClock} from '../live/when.js';
import {VerifiedScores} from '../components/standings/scores_verified.js';
import {standingsLine,gamesLine} from '../components/standings/as_of.js';
import {ERAS} from '../components/league/history_model.js';
import {LeagueHistory,ForecastHistory,LeagueTrackers,historyViews,EraSwitch,headline} from '../components/league/history.js';
import {LeagueCalendar,CalendarFeeds,CALENDAR_VIEWS} from '../components/league/calendar.js';
import {OffseasonDates} from '../components/front_office/guide_view.js';
import {ViewBar,Views} from '../components/league/parts.js';
import {FinalStandings} from '../components/league/final_standings.js';
import {isUnofficial} from '../components/league/result_label.js';
import {pastSeasons} from '../components/league/preview.js';
import {FranchiseProfile,FranchiseList,profileView} from '../components/league/franchise.js';
import {currentWeek,hasSchedule,lastWeek,isFinal,weekState} from '../components/league/season_model.js';
import {tabFor} from '../components/kit/own.js';
import {PageHead,SectionTabs,sectionFrom,sectionHref,sectionSlug,viewParts,keepView} from '../components/kit/kit.js';
import {VerifiedMoves,VerifiedTradedPicks} from '../components/standings/transactions_verified.js';
import {IssueArchive,PreviewList,issueTitle} from '../components/standings/center_verified.js';
import {FrontPage,ArchiveStrip,SearchArchive,AboutCenter,Coverage,Masthead,edition,published,LAST_WEEK} from '../components/standings/center_front.js';
import {changedSince} from '../components/standings/center_corrections.js';
import {IssueReader,hasArticle,articleFor,issueAt} from '../components/standings/center_reader.js';
import {defineScreen} from '../core/tier.js';
import {PageTitle,Note} from './shared.js';
import {DataTable} from '../components/table/table.js';
import {Button} from '../components/controls/controls.js';
import {FranchiseCell} from '../components/cell/cell.js';
import {Money} from '../components/money/money.js';
import {openDialog} from '../components/dialog/dialog.js';
import {dateTimeLabel,record,orNotAvailable,snapshotDateLabel} from '../format/index.js';
import {franchiseById} from '../data/sim_franchises.js';
import {simAt} from '../data/sim_scenarios.js';
import {SEASON,WEEKS,DIVISIONS,REPORTS,REPORT_CATEGORIES,seasonReplay,sampleBracket,samplePulse,sampleIssue} from '../data/sim_league.js';
import { halfUpText } from '../data/half_up.js';
const groups=['Standings','Scores & Schedule','Franchises','Transactions','History','Calendar'];
const standingTabs=['Overall','Divisions','All-Play','Weekly','Trends','Playoff picture','Brackets','Forecast history'];
const moveTabs=['Moves','Traded picks'];
const historyTabs=['Champions','Owner careers','Records','Rivalries','Division cycles','Season archive','Reports Library'];
const franchiseTabs=['All franchises','League trackers','Pending and compliance','Compare teams'];
const fmt=n=>orNotAvailable(n,v=>halfUpText(v));
const team=(id,slot)=>id?FranchiseCell({franchise:franchiseById(id),slot}):'To be determined';
const facts=rows=>h('dl',{class:'ukv'},rows.flatMap(([k,v])=>[h('dt',null,k),h('dd',null,v)]));
// An address can name a view inside a section, such as #/league/standings/divisions.
const viewFrom=(views,hash=location.hash)=>{const slug=/^#\/[a-z0-9-]+\/[a-z0-9-]+\/([a-z0-9-]+)/i.exec(hash||'')?.[1]?.toLowerCase();return views.find(v=>sectionSlug(v)===slug)??views[0]??'';};
const link=(label,route)=>h('a',{class:'ulink',href:'#/'+route},label);
const sampleRecord=r=>record(r.w,r.l,r.t);
const subnav=(items,selected,fn,label)=>h('div',{class:'research-presets',role:'group','aria-label':label},items.map(v=>h('button',{type:'button',class:'ubtn sm','aria-pressed':String(selected===v),on:{click:()=>fn(v)}},v)));
function scheduleNotice(level='h3'){return h('div',{class:'rd-two'},h('div',null,h(level,null,'League calendar'),Note('No verified event dates are configured in this test build.'),h('ul',{class:'ulist'},['Rookie Draft','Expired Rookie Auction','Free Agent Auction','Trade deadline','Contract deadlines'].map(v=>h('li',null,h('span',null,v),h('small',null,'Not verified'))))),h('aside',{class:'rd-side'},h(level,null,'Calendar subscription'),Note('Calendar feeds, reminders and real deadlines require verified configuration.'),Button({label:'Subscribe',disabled:true})));}
export const calendarScreen=defineScreen({id:'calendar',title:'Calendar',destination:null,tier: 'simulated',render:({franchise})=>LOCAL_STANDINGS?.calendar?calendarPage(LOCAL_STANDINGS,franchise.id):h('div',{class:'pg research-page'},PageTitle('Calendar','Sample'),scheduleNotice('h2'),link('League','league'))});
// The Calendar button in the header opens the same calendar as League › Calendar, on a page of its own.
function calendarPage(snapshot,me){
 const kept=viewState('calendar:page',{view:'League Calendar'}),state={},panel=h('div',{class:'fo-panel'});let {view}=kept.now;
 const draw=focus=>{kept.put({view});panel.replaceChildren();append(panel,[ViewBar(Views({label:'Calendar views',views:CALENDAR_VIEWS,value:view,id:'lg-view-',words:tabFor(me),onPick:(v,id)=>{view=v;draw(id);}}),CalendarFeeds()),LeagueCalendar({snapshot,me,view,state,level:'h2'}),view==='My Calendar'?OffseasonDates(snapshot,me):null].filter(Boolean));if(focus)panel.querySelector('#'+focus)?.focus();};
 draw();return h('div',{class:'pg research-page lg-page'},PageHead({title:'Calendar',stamp:'One calendar for UPS'}),panel);
}
// League from recorded data. Views with no data behind them are left out rather than filled with samples.
const franchiseViews=['All franchises','League trackers'];
const chosen=followState('league',new Map());        // week, franchise and column choices for this visit, by the franchise being viewed
function recordedLeague(snapshot,franchise){
 const id=franchise.id,source=snapshot.observedLeague||snapshot,sections=groups.filter(g=>({Standings:true,'Scores & Schedule':true,Franchises:Boolean(snapshot.rosters&&snapshot.contracts&&snapshot.draft),Transactions:Boolean(snapshot.transactions),History:true,Calendar:Boolean(snapshot.calendar)})[g]);
 const active=sectionFrom(sections),past=pastSeasons(),forecasts=past.forecasts?.season===snapshot.season?past.forecasts:null,playoffs=Boolean(snapshot.postseason&&snapshot.seeds);
 const subviews=active==='Standings'?[...STANDINGS_VIEWS.filter(v=>v==='Playoff picture'?playoffs||hasSchedule(snapshot):v!=='Brackets'||playoffs),...(playoffs?['Final standings']:[]),...(forecasts?['Forecast history']:[])]:active==='Transactions'?moveTabs:active==='Franchises'?franchiseViews:active==='History'?historyViews():active==='Calendar'?CALENDAR_VIEWS:[];
 const state={mode:WEEKLY_MODES[0],columns:false,week:snapshot.observedLeague?source.throughWeek:currentWeek(snapshot),more:false,era:ERAS[0],team:null,teamView:'Overview',...chosen.get(id)};
 state.view=viewFrom(active==='Calendar'?['League Calendar',...subviews]:subviews);
 const [asked,askedView]=viewParts();
 if(active==='Franchises'){const own=asked==='performance';state.team=own?id:snapshot.rows.some(r=>r.franchiseId===asked)?asked:null;state.teamView=profileView(own?asked:askedView);}
 if(active==='Franchises'&&!state.team)state.view=franchiseViews.find(v=>sectionSlug(v)===asked)??franchiseViews[0];
 if(active==='History'&&asked==='owner-careers'&&/^o\d+$/.test(askedView??''))state.owner=askedView;
 if(active==='History')state.season=/^\d{4}$/.test(askedView??'')?Number(askedView):state.season;
 if(active==='Scores & Schedule'&&/^week-\d+$/.test(asked??''))state.week=Math.min(Math.max(1,Number(asked.slice(5))),lastWeek(snapshot));
 const teamHref=id=>sectionHref('league','Franchises')+'/'+id;
 const heading=h('h2',{id:'lg-heading',tabindex:'-1',class:'sr-only'},active),panel=h('section',{class:'fo-panel','aria-labelledby':'lg-heading'});
 const set=(change,focus)=>{Object.assign(state,change);const {view,...kept}=state;chosen.set(id,kept);draw();if(focus)panel.querySelector('#'+focus)?.focus();};
 const showView=(v,focus)=>{keepView('league',active,sectionSlug(v),v==='Season archive'&&state.season?String(state.season):null);set({view:v},focus);};
 const tabs=()=>subviews.length&&!(active==='Franchises'&&state.team)?Views({label:active+' views',views:subviews,value:state.view,id:'lg-view-',onPick:showView}):null;
 const standingTools=()=>state.view==='Overall'?ColumnChoice({more:state.more,open:state.columns,onOpen:columns=>{state.columns=columns;},onMore:more=>set({more,columns:true},'lg-morecols')}):state.view==='Weekly'?WeeklyModes(state.mode,(mode,focus)=>set({mode},focus)):['Playoff picture','Brackets'].includes(state.view)?h('a',{class:'lg-go',href:'#/game-day/playoffs'},'Same brackets appear in Game Day › Playoffs',h('span',{'aria-hidden':'true'},' ›')):null;
 const tools=()=>active==='Standings'?standingTools():active==='History'?EraSwitch({view:state.view,state,set}):active==='Calendar'?CalendarFeeds():null;
 // The season being played has no champion yet: say where it stands, never who.
 const week=currentWeek(snapshot),unfinished=isFinal(snapshot,17)?'Season finished · the champion is added when the season is recorded here':'In progress · '+(playoffs?(['Round 1','Semifinals','Finals'][week-snapshot.throughWeek-1]??'Playoffs')+', ':'')+'Week '+week+' of 17 · decided Week 17';
 const body={
  Standings:()=>state.view==='Final standings'?FinalStandings(snapshot,id):state.view==='Forecast history'?ForecastHistory({forecasts,state,set,me:id,seeds:snapshot.seeds?.rows??null}):VerifiedStandings(['Playoff picture','Brackets'].includes(state.view)?snapshot:source,id,{view:state.view,more:state.more,mode:state.mode,forecasts}),
  'Scores & Schedule':()=>VerifiedScores(source,id,state.week,week=>{keepView('league',active,'week-'+week);set({week},'lg-verified-week');}),
  Franchises:()=>state.team?[h('button',{type:'button',class:'ubtn sm',on:{click:()=>{location.hash=sectionHref('league','Franchises');}}},'‹ All franchises'),FranchiseProfile(snapshot,state.team,state.teamView,(c,focus)=>{if(c.id&&c.id!==state.team){location.hash=teamHref(c.id)+'/'+sectionSlug(c.view);return;}keepView('league','Franchises',state.team,sectionSlug(c.view));set({teamView:c.view},focus);},{me:id,forecasts,history:past})]:state.view==='League trackers'?LeagueTrackers():FranchiseList(snapshot,id,t=>{location.hash=teamHref(t);}),
  Transactions:()=>state.view==='Traded picks'?VerifiedTradedPicks(snapshot,id):VerifiedMoves(snapshot,id,{history:past}),
  History:()=>LeagueHistory({history:past,snapshot,view:state.view,me:id,state,next:unfinished,set:(change,focus)=>{if(change.season)keepView('league',active,'season-archive',String(change.season));set(change,focus);}}),
  Calendar:()=>[LeagueCalendar({snapshot,me:id,view:state.view,state}),state.view==='My Calendar'?OffseasonDates(snapshot,id):null].filter(Boolean)};
 const stamp=h('span'),dated=()=>active==='History'?headline(state.view,past):active==='Calendar'?'One calendar for UPS · the same dates feed Alerts and reminders':active==='Standings'&&state.view==='Forecast history'?'Saved forecasts, not current':active==='Transactions'&&snapshot.live?.moves?'Live · as of '+etClock(snapshot.live.moves):active==='Scores & Schedule'||active==='Standings'&&['Playoff picture','Brackets','Final standings'].includes(state.view)?gamesLine(snapshot):active==='Standings'&&snapshot.live?.standings?standingsLine(snapshot):active==='Franchises'&&snapshot.live?.teams?'Rosters and contracts as of '+etClock(snapshot.live.teams):'Updated '+snapshotDateLabel((active==='Franchises'?snapshot.rosters:snapshot).snapshotDate);
 function draw(){stamp.textContent=dated();panel.replaceChildren();append(panel,[heading,ViewBar(tabs(),tools()),body[active]()]);}
 draw();
 // An earlier season opens in History, where every one of them has its own page.
 const years=[snapshot.season,...past.seasons.map(s=>s.season).filter(y=>y<snapshot.season).sort((a,b)=>b-a)],season=['Standings','Scores & Schedule'].includes(active)?h('select',{class:'field lg-year','aria-label':'Season',on:{change:e=>{const y=Number(e.target.value);if(y!==snapshot.season)location.hash=sectionHref('league','History')+'/season-archive/'+y;}}},years.map(y=>h('option',{value:y,selected:y===snapshot.season},y+' season'))):null;
 return h('div',{class:'pg research-page lg-page'},PageHead({title:'League',stamp,right:season}),SectionTabs({area:'league',label:'League sections',sections,active}),panel);
}
export const leagueScreen=defineScreen({id:'league',title:'League',destination:'League',tier: 'simulated',render:({franchise})=>{
 if(LOCAL_STANDINGS)return recordedLeague(LOCAL_STANDINGS,franchise);
 const {rows,games}=seasonReplay(),id=franchise.id,active=sectionFrom(groups);
 let sub=viewFrom({Standings:standingTabs,Franchises:franchiseTabs,History:historyTabs}[active]??[]),optional=false,week=WEEKS,query='',category='All',franchiseId=id;
 const heading=h('h2',{id:'lg-heading',tabindex:'-1'}),panel=h('section',{class:'fo-panel','aria-labelledby':'lg-heading'});
 // Another section, or a view inside it, is an address: the router redraws the page there.
 function go(v,view){const to=sectionHref('league',v)+(view?'/'+sectionSlug(view):'');if(location.hash===to)choose(view??sub);else location.hash=to;}
 function choose(s){sub=s;draw();heading.focus();}
 function profile(r,opener){openDialog({title:franchiseById(r.id).name,returnFocus:opener,size:'large',body:[Identity({franchise:franchiseById(r.id),slot:'franchiseBanner',optional:true}),team(r.id,'standingsMark'),facts([['Division',r.division],['Sample playoff seed',r.seed],['Record rank',r.recordRank],['All-Play rank',r.allRank],['Record',sampleRecord(r)],['Points scored',fmt(r.pf)],['Average opponent per matchup',fmt(r.avgOpp)],['Owner name and tenure','Withheld · ownership not verified'],['Cap room','Not verified']]),Note('Completed-season rehearsal. No actual financial or ownership data.')],actions:[{label:'Close'},{label:'Open franchise page',keepOpen:true,onClick:api=>{api.close();franchiseId=r.id;go('Franchises','All franchises');}}]});}
 const identityCol={key:'id',label:'Franchise',id0:true,render:r=>h('button',{type:'button',class:'ubtn fo-player',on:{click:e=>profile(r,e.currentTarget)}},team(r.id,'standingsMark'))};
 function table(data,caption){const cols=[{key:'seed',label:'Seed · Sample'},{key:'recordRank',label:'Record rank',num:true,sortable:true},{key:'allRank',label:'All-Play rank',num:true,sortable:true},identityCol,{key:'division',label:'Division'},{key:'w',label:'Record',render:sampleRecord},{key:'dw',label:'Div. record',render:r=>record(r.dw,r.dl,r.dt)},{key:'aw',label:'All-Play',render:r=>record(r.aw,r.al,r.at)},{key:'allPct',label:'All-Play %',num:true,sortable:true,render:r=>(r.allPct*100).toFixed(1)+'%'},{key:'pf',label:'Points scored',num:true,sortable:true,render:r=>fmt(r.pf)},{key:'ppw',label:'Pts / week',num:true,render:r=>fmt(r.ppw)},{key:'avgOpp',label:'Avg opponent / matchup',num:true,render:r=>fmt(r.avgOpp)},...(optional?[{key:'pa',label:'Total points against',num:true,render:r=>fmt(r.pa)},{key:'diff',label:'Avg differential / matchup',num:true,render:r=>fmt(r.avgDiff)}]:[]),{key:'status',label:'Status'}];return DataTable({caption,rows:data,columns:cols,mineKey:r=>r.id===id});}
 function brackets(){return h('div',{class:'lg-brackets'},[false,true].map(p=>h('section',null,h('h3',null,p?'Hawktuah Bowl · placement bracket':'UPS Championship'),h('div',{class:'lg-rounds'},sampleBracket(rows,p).map(round=>h('div',{class:'lg-round'},h('h4',null,round.round),round.matches.map((match,i)=>h('div',{class:'lg-match'},h('small',{class:'muted'},'Match '+(i+1)),match.map(r=>h('div',null,r?h('span',null,r.seed,' ',team(r.id,'standingsMark')):'To be determined'))))))),Note(p?'Placement game draft stakes are Projected; actual pick slots not verified.':'Sample bracket only. No winner or official advancement inferred.'))));}
 function standings(){
  if(sub==='Forecast history')return [h('h3',null,'Forecast snapshots'),Note('Not current · Week 11 forecast archive requires its original snapshot. No accuracy or probabilities are invented.'),Button({label:'Open Reports Library',onClick:()=>go('History','Reports Library')})];
  if(sub==='Brackets'||sub==='Playoff picture')return [h('div',{class:'lg-summary'},[['Championship field','Six sample seeds'],['Placement field','Six sample seeds'],['Official bracket','Not verified'],['Draft implications','Projected']].map(([k,v])=>h('div',null,h('small',{class:'muted'},k),h('strong',null,v)))),brackets(),Note('The standings use an illustrative bracket order, never a substitute for MFL seeding.')];
  if(sub==='Weekly'||sub==='Trends')return [Note('Weekly points counted once even in multi-opponent weeks.'),DataTable({caption:'Sample weekly scores',rows,columns:[identityCol,...Array.from({length:WEEKS},(_,i)=>({key:'w'+i,label:'W'+(i+1),num:true,render:r=>fmt(r.weekly[i])})),{key:'pf',label:'Total',num:true,render:r=>fmt(r.pf)}],mineKey:r=>r.id===id})];
  const show=h('input',{id:'lg-morecols',type:'checkbox',checked:optional,on:{change:e=>{optional=e.target.checked;draw();panel.querySelector('#lg-morecols')?.focus();}}});
  const byAll=[...rows].sort((a,b)=>a.allRank-b.allRank);
  return [h('div',{class:'fo-controls'},h('span',{class:'muted'},'Three separate orders · sample bracket, calculated record, calculated All-Play'),h('label',{for:'lg-morecols'},show,' Optional columns')),sub==='Divisions'?DIVISIONS.map(d=>h('section',null,h('h3',null,d),table(rows.filter(r=>r.division===d),d+' sample standings'))):sub==='All-Play'?table(byAll,'Sample All-Play standings'):[h('h3',null,'UPS Championship'),table(rows.slice(0,6),'Sample championship standings'),h('h3',null,'Hawktuah Bowl'),table(rows.slice(6),'Sample placement standings')],
   h('div',{class:'lg-explain'},h('section',null,h('h3',null,'Why this order'),Note('Sample bracket order keeps division winners eligible for the championship even when record rank differs. Production must use MFL’s official seeds; the rehearsal does not decide tiebreakers.')),h('section',null,h('h3',null,'How these are calculated'),Note('Points scored: one score per week. Average opponent: total opponent scores divided by all scheduled matchups, including multi-opponent weeks. All-Play compares each franchise with every other franchise once per week.')),h('section',null,h('h3',null,'Division winners'),h('ul',{class:'ulist'},rows.filter(r=>r.divWinner).map(r=>h('li',null,team(r.id),h('small',null,r.division)))) ) )];
 }
 function scores(){const list=games.filter(g=>g.week===week);return [h('div',{class:'fo-controls'},h('label',{for:'lg-week'},'Week'),h('select',{class:'field',id:'lg-week',on:{change:e=>{week=Number(e.target.value);draw();panel.querySelector('#lg-week')?.focus();}}},Array.from({length:WEEKS},(_,i)=>h('option',{value:i+1,selected:week===i+1},'Week '+(i+1))))),h('div',{class:'lg-scores'},list.filter(g=>g.a===id||g.b===id).map(g=>h('div',{class:'gd-score'},h('div',{class:'gd-team'},team(g.a),h('strong',{class:'gd-points'},fmt(g.x))),h('div',{class:'gd-team'},team(g.b),h('strong',{class:'gd-points'},fmt(g.y)))))),DataTable({caption:'Week '+week+' sample results',rows:list,columns:[{key:'a',label:'Franchise',id0:true,render:g=>team(g.a)},{key:'x',label:'Points',num:true,render:g=>fmt(g.x)},{key:'b',label:'Opponent',render:g=>team(g.b)},{key:'y',label:'Points',num:true,render:g=>fmt(g.y)},{key:'status',label:'Status',render:()=> 'Sample final'}]}),link('Open current matchup rehearsal','game-day')];}
 function franchises(){
  if(sub==='League trackers')return [DataTable({caption:'League trackers',rows:[['Franchise tags','Front Office'],['Contract extensions','Front Office'],['Draft picks','Rookie Draft'],['Auction nominations','Auctions'],['Stat corrections','Statistics']].map(([name,area])=>({name,area})),columns:[{key:'name',label:'Tracker',id0:true},{key:'area',label:'Destination'},{key:'status',label:'Status',render:()=> 'Not verified'}]}),link('Rules & Help','rules-help')];
  if(sub==='Pending and compliance')return [Note('Formal findings and compliance records require commissioner-approved source data. No franchise is marked in violation.')];
  if(sub==='Compare teams')return [table(rows,'Sample franchise comparison')];
  const r=rows.find(x=>x.id===franchiseId);
  return [h('div',{class:'fo-controls'},h('label',{for:'lg-franchise'},'Franchise'),h('select',{id:'lg-franchise',class:'field',on:{change:e=>{franchiseId=e.target.value;draw();panel.querySelector('#lg-franchise')?.focus();}}},rows.map(x=>h('option',{value:x.id,selected:x.id===franchiseId},franchiseById(x.id).name)))),h('h3',null,team(r.id,'standingsMark')),Identity({franchise:franchiseById(r.id),slot:'franchiseBanner',optional:true}),h('div',{class:'lg-summary'},[['Seed',r.seed],['Record',sampleRecord(r)],['All-Play rank',r.allRank],['Points scored',fmt(r.pf)]].map(([k,v])=>h('div',null,h('small',{class:'muted'},k),h('strong',null,v)))),h('div',{class:'rd-two'},h('section',null,h('h3',null,'Season record'),facts([['Division',r.division],['Record rank',r.recordRank],['All-Play rank',r.allRank],['Owner and tenure','Withheld · not verified'],['Cap room','Not verified']]),h('h3',null,'Weekly results'),DataTable({caption:'Franchise sample weekly scoring',rows:r.weekly.map((pts,i)=>({week:i+1,pts})),columns:[{key:'week',label:'Week',id0:true},{key:'pts',label:'Points',num:true,render:v=>fmt(v.pts)}]})),h('aside',{class:'rd-side'},h('h3',null,'Franchise research'),link('Players','players'),h('p',null,link('Front Office','front-office')),Note('Links open your simulated franchise context, not a private view of this franchise.')) )];
 }
 function reports(){
  const results=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'muted'});
  const q=h('input',{type:'search',class:'field','aria-label':'Search Reports Library',placeholder:'Search reports',value:query,on:{input:e=>{query=e.target.value;refresh();}}});
  const cat=h('select',{id:'lg-cat',class:'field',on:{change:e=>{category=e.target.value;refresh();}}},['All',...REPORT_CATEGORIES].map(v=>h('option',{value:v,selected:v===category},v)));
  function refresh(){const found=REPORTS.filter(r=>(category==='All'||r.category===category)&&[r.name,r.category,r.destination].some(v=>v.toLowerCase().includes(query.trim().toLowerCase())));count.textContent=found.length+' reports';results.replaceChildren(found.length?DataTable({caption:'Reports Library',rows:found,columns:[{key:'name',label:'Report',id0:true},{key:'category',label:'Category'},{key:'coverage',label:'Coverage'},{key:'status',label:'Availability'},{key:'destination',label:'Destination',render:r=>r.name==='Stat Corrections'?link('Statistics','statistics'):r.destination}]}):Note('No reports match this search.'));}
  refresh();return [h('div',{class:'fo-controls'},q,h('label',{for:'lg-cat'},'Category'),cat),count,results,Note('Report destinations are specified; actual reports and historical coverage are not connected.')];
 }
 function history(){
  if(sub==='Reports Library')return reports();
  if(sub==='Champions')return [h('div',{class:'lg-summary'},h('div',null,h('small',{class:'muted'},'Inaugural season'),h('strong',null,'2010')),h('div',null,h('small',{class:'muted'},'Championship history'),h('strong',null,'Redraft auction and dynasty'))),h('h3',null,'Champions by era'),Note('2010 is recognized as the inaugural UPS redraft auction season and its championship counts in official league history. Dynasty-era history is distinct.'),Note('The verified championship roll has not been imported. No champions or titles are invented.')];
  if(sub==='Owner careers')return [h('h3',null,'Owner careers across renamed franchises'),Note('Careers belong to owners, not franchise names. Renames stay with the same owner; different owners remain separate. The ownership register has not been verified.'),h('p',null,'Former franchise A · Name pending review'),Note('Historical display names remain withheld pending commissioner approval.')];
  if(sub==='Season archive')return [h('h3',null,'Season archive'),Note('2025 official bracket and seeds: Not verified.'),Note('Historical seasons require source records. Current sample replay is not a historical record.'),Button({label:'Return to sample standings',onClick:()=>go('Standings','Overall')})];
  return [Note(sub+' · verified historical results not available. Sample current-season scoring is not used to create historical records or rivalries.')];
 }
 function transactions(){const pulse=samplePulse(id);return [Note('Sample league pulse · same illustrative transactions as Home, not official transaction history.'),DataTable({caption:'Sample league transactions',rows:pulse,columns:[{key:'atMs',label:'When',render:r=>dateTimeLabel(simAt(r.atMs))},{key:'franchiseId',label:'Franchise',id0:true,render:r=>team(r.franchiseId)},{key:'text',label:'Transaction'},{key:'amount',label:'Recorded amount',num:true,render:r=>Money({value:r.amount})}]}),h('h3',null,'Traded pick history'),Note('Original pick, successive owners, compensation and actual selected player require verified records. No missing money or players are invented.')];}
 function draw(){heading.textContent=active;panel.replaceChildren(heading);
 if(active==='Standings')append(panel,[subnav(standingTabs,sub,choose,'Standings views'),standings()]);
 else if(active==='Scores & Schedule')panel.append(...scores());
 else if(active==='Franchises')append(panel,[subnav(franchiseTabs,sub,choose,'Franchise views'),franchises()]);
 else if(active==='Transactions')panel.append(...transactions());
 else if(active==='History')append(panel,[subnav(historyTabs,sub,choose,'History views'),history()]);
 else panel.append(scheduleNotice());}
 draw();return h('div',{class:'pg research-page lg-page'},PageTitle('League',SEASON+' · Sample completed-season replay'),Note('Independent fictional replay of Weeks 1–14, not the Week 13 Home/Game Day rehearsal.'),SectionTabs({area:'league',label:'League sections',sections:groups,active}),panel);
}});
function publishedCenter(snapshot,me){
 const {center}=snapshot,issue=issueAt(location.hash,center.issues),page=(where,active,body)=>h('div',{class:'pg research-page center-page'},Masthead(where,active),body);
 if(hasArticle(issue)){
  const weekly=issue.kind==='weekly',group=center.issues.filter(i=>(i.kind==='weekly')===weekly&&(i.kind==='feature')===(issue.kind==='feature')),at=group.indexOf(issue),step=n=>group[at+n]??null,season=issue.id.slice(0,4);
  return page(['Archive',season,weekly?'Week '+issue.week:issueTitle(issue)].join(' › '),'Archive',IssueReader({issue,title:articleFor(issue).headline??'UPS Center: '+issueTitle(issue),dates:published(issue),older:step(weekly?1:-1),newer:step(weekly?-1:1),
   league:{lastWeek:LAST_WEEK,state:week=>isUnofficial(snapshot,week)?'unofficial':weekState(snapshot,week),brackets:Boolean(snapshot.seeds),changed:body=>changedSince(body,snapshot)}}));
 }
 const VIEWS={'':['Front page','Front page',()=>FrontPage(center,me)],archive:['Every published issue','Archive',()=>h('div',{class:'cf'},ArchiveStrip(center),h('section',null,h('h3',null,'Weekly issues'),IssueArchive(center)))],search:['Search the archive','Archive',()=>SearchArchive(center)],
  coverage:['UPS Wire coverage','UPS Wire coverage',()=>h('div',{class:'cf'},Coverage(center),h('section',null,h('h3',null,'Preseason previews'),PreviewList(center)))],about:['About UPS Center','About UPS Center',AboutCenter]};
 VIEWS.previews=VIEWS.coverage;                    // its earlier address
 const asked=(location.hash.split('/')[2]??'').toLowerCase(),[title,active,draw]=VIEWS[Object.hasOwn(VIEWS,asked)?asked:''];
 return page(edition(snapshot),active,h('section',{'aria-labelledby':'center-heading'},h('h2',{id:'center-heading',tabindex:'-1',class:title==='Search the archive'?null:'sr-only'},title),draw()));
}
export const upsCenterScreen=defineScreen({id:'ups-center',title:'UPS Center',destination:null,tier: 'simulated',render:({franchise})=>{
 if(LOCAL_STANDINGS?.center)return publishedCenter(LOCAL_STANDINGS,franchise.id);
 const issue=sampleIssue(franchise.id);let section=location.hash==='#/ups-center/read'?'Read issue':location.hash==='#/ups-center/archive'?'Earlier issues':'Front page';
 const heading=h('h2',{id:'center-heading',tabindex:'-1'}),panel=h('section',{'aria-labelledby':'center-heading',class:'fo-panel'});
 const tabs=['Front page','Read issue','Earlier issues','UPS Wire coverage'];
 function show(v){section=v;draw();heading.focus();}
 function contents(){return h('ol',{class:'hcontents'},issue.more.map(m=>h('li',null,h('b',null,m.headline),h('small',{class:'muted'},m.section))));}
 function draw(){heading.textContent=section;panel.replaceChildren(heading,subnav(tabs,section,show,'UPS Center views'));
 if(section==='Front page')panel.append(h('div',{class:'lg-editorial'},h('article',{class:'hlead'},h('p',{class:'muted cap'},issue.lead.section+' · Sample editorial · '+dateTimeLabel(issue.lead.issued)),h('h3',{class:'lg-headline'},issue.lead.headline),h('p',{class:'reading center-dek'},issue.lead.dek),h('p',{class:'muted cap'},issue.lead.read+' · not published'),Button({label:'Read sample issue',variant:'pri',onClick:()=>show('Read issue')})),h('aside',null,h('h3',null,'In this issue'),contents())),h('h3',null,'Archive'),Note('Published issues not imported.'),Button({label:'Browse earlier issues',onClick:()=>show('Earlier issues')}));
 else if(section==='Read issue')panel.append(h('article',{class:'lg-reader'},h('p',{class:'muted cap'},'Sample editorial preview · not published'),h('h3',{class:'lg-headline'},issue.lead.headline),h('p',{class:'center-dek'},issue.lead.dek),h('p',{class:'muted cap'},dateTimeLabel(issue.lead.issued)+' · '+issue.lead.read),h('h4',null,'In this issue'),contents(),Note('Full published article text is not available. No unpublished text is presented as reporting.')));
 else if(section==='Earlier issues')panel.append(Note('Published issue archive not imported. Historical links and original issue dates require verification.'));
 else panel.append(h('div',{class:'lg-explain'},['Previews','The Week','Trade Desk','Dispatches'].map(v=>h('section',null,h('h3',null,v),Note('Published coverage not imported.')))));
 }
 draw();return h('div',{class:'pg research-page center-page'},PageTitle('UPS Center','Read-only · Sample'),panel,Note('The reader never publishes articles or posts to Discord.'));
}});
