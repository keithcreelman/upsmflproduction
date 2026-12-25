import {h} from '../lib/dom.js';
import {Identity} from '../components/identity/identity.js';
import {defineScreen} from '../core/tier.js';
import {LEAGUE as LOCAL_STANDINGS} from '../data/league_now.js';
import {store} from '../core/store.js';
import {ownPlace} from '../core/whose.js';
import {SavedLine} from '../components/kit/saved.js';
import {Page,PageTitle,Note} from './shared.js';
import {DataTable} from '../components/table/table.js';
import {PlayerCell} from '../components/cell/cell.js';
import {Button,Checkbox} from '../components/controls/controls.js';
import {Money} from '../components/money/money.js';
import {POSITIONS,orNotAvailable,plural,snapshotDateLabel,moneyExact} from '../format/index.js';
import {rankText,PPG_MINIMUM,SAMPLE_WEEKS} from '../data/sim_players.js';
import {YEARS} from '../data/sim_roster.js';
import {STAT_SECTIONS,statisticsPopulation,weeklyFinish,researchRow,displayStatistics} from '../data/sim_statistics.js';
import {openSamplePlayerProfile,sampleWatchlist,openSampleCompare,WeeklyStrip,weeklyLegend,compareSelection,compareControl,compareTray,syncCompareControls} from './players.js';
import {PageHead,SectionTabs,sectionFrom,sectionHref} from '../components/kit/kit.js';
import {StatePanel} from '../components/state/state.js';
import {toggles,PAGE_SIZE,rankNote} from '../components/player/browse.js';
import {resultsLine,scoresLine,weeksText} from '../components/standings/as_of.js';
import {etClock} from '../live/when.js';
import {announce} from '../core/announcer.js';
import {openPlayerProfile} from '../components/player/profile.js';
import {PlayerButton,TeamMark,TeamName,WeekStrip,WeekLegend,freeAgentScores,points,rankText as placeText,comparison,COMPARE_LIMIT} from '../components/player/parts.js';
import {playerIndex,indexForWeeks,matchesPlayer,playerName,positionText,contractText} from '../data/player_index.js';
import {SIM_FRANCHISES,franchiseById} from '../data/sim_franchises.js';
import {statisticsBook,bookSeasons,pastIndex,boxTotals,statColumns,statReader,opportunities} from '../data/statistics_model.js';
import {ranked,seasonPick,boxSource,archiveSource} from '../components/statistics/parts.js';
import {PointsAgainst,Schedule,Pace} from '../components/statistics/team_views.js';
import {DraftPrices,BettingLines} from '../components/statistics/draft_prices.js';
import {Value} from '../components/statistics/value.js';
import {AllTime} from '../components/statistics/records.js';
import {Sources} from '../components/statistics/sources.js';
import {takeStatisticsAsk} from '../data/statistics_ask.js';

// ---------- with league data ----------
// Everything here comes from the weekly UPS scores on this site. A missing week is never a zero and never counts as a game.
export const TREND_WEEKS=4,TREND_MINIMUM=3;
const mean=list=>list.length?list.reduce((a,b)=>a+b,0)/list.length:null;
const median=list=>{if(!list.length)return null;const s=[...list].sort((a,b)=>a-b),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2;};
const scored=(p,from,to)=>p.weeks.slice(from,to).filter(v=>v!==null);
/** The measures behind the Statistics tables for one player. Finishes are ranks among the players who had a UPS score that week. */
export function statLine(p){
 const got=scored(p),places=p.finishes.filter(f=>f.place!==null).map(f=>f.place),ranked=!p.pos||places.length===got.length,avg=mean(got),n=p.weeks.length;
 const last=scored(p,n-TREND_WEEKS,n),before=scored(p,Math.max(0,n-2*TREND_WEEKS),n-TREND_WEEKS),ok=last.length>=TREND_MINIMUM&&before.length>=TREND_MINIMUM;
 return {p,games:p.games,
  // A free agent's weeks off a UPS roster have no finish, so counting his finishes would undercount him.
  top12:ranked?places.filter(x=>x<=12).length:null,top24:ranked?places.filter(x=>x<=24).length:null,median:ranked?median(places):null,low:got.length?Math.min(...got):null,high:got.length?Math.max(...got):null,
  spread:got.length>1?Math.sqrt(got.reduce((a,v)=>a+(v-avg)**2,0)/got.length):null,recent:ok?mean(last):null,before:ok?mean(before):null,change:ok?mean(last)-mean(before):null};
}
/** The highest single weeks: player, week, points, and the team that had the player and whether it started them. */
export function bestWeeks(players,limit){
 return players.flatMap(p=>p.finishes.filter(f=>f.points!==null).map(f=>({p,week:f.week,points:f.points,place:f.place,line:p.lineups[f.week-1]}))).sort((a,b)=>b.points-a.points||a.week-b.week||a.p.id.localeCompare(b.p.id)).slice(0,limit);
}
/** Best started and best benched week for every team. */
export function teamBests(players,teams){
 const all=bestWeeks(players,Infinity);
 return teams.map(id=>({franchiseId:id,started:all.find(r=>r.line?.franchiseId===id&&r.line.started)??null,benched:all.find(r=>r.line?.franchiseId===id&&!r.line.started)??null}));
}
export const STATS_SECTIONS=Object.freeze(['Player stats','Week by week','Consistency','Trends','Value','Records','How it works']);
/** The approved second group, kept in one menu so the main sections stay on one line. */
export const MORE_SECTIONS=Object.freeze(['Points against','Schedule','Pace','Draft prices','Betting lines']);
const none=(text='None')=>h('span',{class:'muted'},text);
const one=v=>v===null?none():v.toFixed(1);
const signed=v=>v===null?none():h('span',{class:'st-change '+(v>0?'up':v<0?'down':'')},(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(1));
const place=r=>r?placeText(r):none();
// Filters shared by every section, so moving between them keeps the same players in view. Columns and order are kept for each section.
// season null: the one being played. set: which columns Player stats shows. each: season totals or per game. lens: what Trends compares.
const filters={pos:'all',team:'all',query:'',minimum:true,period:{kind:'regular'},season:null,set:'points',each:'total',lens:'points'},choices=new Map();
const choiceOf=(section,sort=LEDGERS[section].sort)=>{if(!choices.has(section))choices.set(section,{hidden:new Set(),sort:{key:sort,dir:'desc'}});return choices.get(section);};
// Positions in lineup order, with the two flex spots as groups. A group only filters: ranks stay by position.
const FLEX=Object.freeze({'Flex-O':['RB','WR','TE'],'Flex-IDP':['DL','LB','DB']});
export const POSITION_FILTERS=Object.freeze(['QB','RB','WR','TE','Flex-O','PK','PN','DL','LB','DB','Flex-IDP']);
const positionsOf=filter=>FLEX[filter]??(filter==='all'?[]:[filter]);
export const inPosition=(pos,filter)=>filter==='all'||pos===filter||Boolean(FLEX[filter]?.includes(pos));
const positionToggles=(value,change)=>toggles('Position',[['all','All'],...POSITION_FILTERS.map(p=>[p,p])],value,change);
/** The weeks a period covers here, or null when none of them have been played. Season figures are the regular season unless another period is chosen. */
export function periodWeeks(index,{kind,from,to}){
 const {through,regularThrough:last}=index;
 if(kind==='regular')return last>0?{from:1,to:last}:null;
 if(kind==='last4')return through<1?null:{from:Math.max(1,through-3),to:through};
 if(kind==='playoffs')return through>last?{from:last+1,to:through}:null;
 if(kind==='all')return through>last?{from:1,to:through}:null;
 return Number.isInteger(from)&&Number.isInteger(to)&&from>=1&&from<=to&&to<=through?{from,to}:null;
}
const PERIODS=Object.freeze([['regular','Regular season'],['last4','Last 4 weeks'],['playoffs','Playoffs'],['all','All weeks'],['range','Choose weeks']]);
/** "Regular season · Weeks 1–14". Every label says which weeks it covers. */
export const periodLabel=(index,period)=>{const w=periodWeeks(index,period);return (period.kind==='range'?'':PERIODS.find(p=>p[0]===period.kind)[1]+' · ')+(w?weeksText(w.from,w.to):'not played yet');};
function PeriodPicker(index,onChange){
 const now=filters.period,range=now.kind==='range',weeks=periodWeeks(index,now),set=(period,focus)=>{filters.period=period;onChange(focus);};
 const choose=h('select',{id:'stats-period',class:'field',on:{change:e=>{const kind=e.target.value;set(kind==='range'?{kind,...weeks}:{kind},'stats-period');}}},
  PERIODS.filter(([kind])=>kind==='range'||periodWeeks(index,{kind})).map(([kind,name])=>h('option',{value:kind,selected:kind===now.kind},kind==='range'?name:periodLabel(index,{kind}))));
 const week=(id,label,value,change)=>h('label',{class:'fo-field',for:id},label,h('select',{id,class:'field',on:{change:e=>change(Number(e.target.value))}},Array.from({length:index.through},(_,i)=>h('option',{value:i+1,selected:i+1===value},'Week '+(i+1)))));
 return [h('label',{class:'fo-field',for:'stats-period'},'Weeks',choose),
  range?week('stats-from','From',now.from,v=>set({kind:'range',from:v,to:Math.max(v,now.to)},'stats-from')):null,range?week('stats-to','To',now.to,v=>set({kind:'range',from:Math.min(v,now.from),to:v},'stats-to')):null];
}
// ---- saved views: kept in this browser only
const VIEW_LIMIT=20,viewKey=id=>'statsViews.'+id;
const isView=v=>v&&typeof v.name==='string'&&v.name&&Object.hasOwn(LEDGERS,v.section)&&(v.pos==='all'||POSITION_FILTERS.includes(v.pos))&&(['all','free'].includes(v.team)||SIM_FRANCHISES.some(f=>f.id===v.team))&&typeof v.minimum==='boolean'
 &&PERIODS.some(p=>p[0]===v.period?.kind)&&Array.isArray(v.hidden)&&typeof v.sort?.key==='string'&&['asc','desc'].includes(v.sort.dir)
 &&(v.season==null||Number.isInteger(v.season))&&(v.set===undefined||typeof v.set==='string')&&(v.each===undefined||['total','game'].includes(v.each));   // views saved before these existed don't have them
/** Saved views for one franchise. Anything unreadable in storage is skipped, never guessed. */
const viewPlace=(id,from)=>{if(from)return {store:from,key:viewKey(id)};const p=ownPlace(store);return {store:p.store,key:p.key(viewKey(id))};};
export const savedViews=(id,from)=>{const p=viewPlace(id,from),v=p.store.get(p.key,[]);return Array.isArray(v)?v.filter(isView):[];};
/** Saves a view under its name. The same name replaces the earlier one; returns false when the list is full. */
export function saveView(id,view,to){const rest=savedViews(id,to).filter(v=>v.name!==view.name);if(rest.length>=VIEW_LIMIT)return false;const p=viewPlace(id,to);p.store.set(p.key,[...rest,view]);return true;}
const removeView=(id,name)=>{const p=viewPlace(id);p.store.set(p.key,savedViews(id).filter(v=>v.name!==name));};
// ---- export
/** One CSV field. Text a spreadsheet could run as a formula is made plain text. */
export const csvCell=v=>{if(v===null||v===undefined)return '';if(typeof v==='number')return String(v);const t=/^[=+\-@\t\r]/.test(v)?"'"+v:v;return /[",\r\n]/.test(t)?'"'+t.replaceAll('"','""')+'"':t;};
export const csvText=rows=>'\ufeff'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n';
const tenths=v=>v===null||v===undefined?null:Math.round(v*10)/10;
/** The table as rows of text: its as-of lines, its headings, then every matching player in the order shown. */
export function exportRows({title,asOf,columns,rows,about='UPS scoring only. A blank is no score or no rank, never a zero.'}){
 const shown=columns.filter(c=>c.csv||c.csvColumns),cells=c=>c.csvColumns??[[c.label,c.csv]];
 return [[title],[asOf],[about],[],shown.flatMap(c=>cells(c).map(x=>x[0])),...rows.map(r=>shown.flatMap(c=>cells(c).map(x=>x[1](r))))];
}
function download(name,text){
 const a=h('a',{href:URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'})),download:name,hidden:true});
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
const menu=(label,...content)=>h('details',{class:'fo-menu st-menu',on:{keydown:e=>{if(e.key==='Escape'&&e.currentTarget.open){e.currentTarget.open=false;e.currentTarget.querySelector('summary').focus();}}}},h('summary',{class:'ubtn'},label),h('div',{class:'fo-menu-box'},content));
const VALUE={pointsRank:r=>r.p.pointsRank?.rank??null,ppgRank:r=>r.p.ppgRank?.rank??null,name:r=>r.p.name,team:r=>r.p.franchiseId?franchiseById(r.p.franchiseId).name:null,games:r=>r.games||null,points:r=>r.p.points,ppg:r=>r.p.ppg};
const valueOf=key=>VALUE[key]??(key.startsWith('s:')?r=>r.stat?.(key)??null:/^w\d+$/.test(key)?r=>r.p.finishes.find(f=>f.week===Number(key.slice(1)))?.points??null:r=>r[key]);
/** Unknown values go last either way; ties fall back to the name, then the player number. */
export function sortLines(lines,{key,dir}){
 const v=valueOf(key),sign=dir==='desc'?-1:1;
 return lines.slice().sort((a,b)=>{const x=v(a),y=v(b);
  if(x===null||y===null){if(x!==y)return x===null?1:-1;}else if(x!==y)return (typeof x==='string'?x.localeCompare(y):x-y)*sign;
  return (a.p.name??'').localeCompare(b.p.name??'')||a.p.id.localeCompare(b.p.id,'en',{numeric:true});});
}
function weekCell(f){
 if(f.bye)return h('span',{class:'st-week missing'},h('b',null,'Bye'));
 if(f.points===null)return h('span',{class:'st-week missing'},h('span',{'aria-hidden':'true'},'–'),h('span',{class:'sr-only'},'No score'));
 const tone=f.points===0?'zero':f.points<0?'negative':f.place===null?'lower':f.place<=12?'top':f.place<=24?'middle':'lower';
 return h('span',{class:'st-week '+tone},h('b',null,f.points.toFixed(1)),f.place===null?null:h('small',null,h('span',{class:'sr-only'},'finished '),'#'+f.place));
}
const weeksOf=index=>Array.from({length:index.to-index.from+1},(_,i)=>index.from+i),finishIn=(r,week)=>r.p.finishes.find(f=>f.week===week);
const finishText=f=>f.bye?'Bye':f.place;
const LEDGERS={
 'Player stats':{sort:'points',minimum:true,columns:index=>[{key:'high',label:'High',csv:r=>tenths(r.high),num:true,sortable:true,render:r=>one(r.high)},{key:'low',label:'Low',csv:r=>tenths(r.low),num:true,sortable:true,render:r=>one(r.low)},{key:'top12',label:'Top 12',csv:r=>r.top12,num:true,sortable:true,render:r=>r.top12===null?none():String(r.top12)},{key:'top24',label:'Top 24',csv:r=>r.top24,num:true,sortable:true,render:r=>r.top24===null?none():String(r.top24)},{key:'strip',label:'Weekly finish',csvColumns:weeksOf(index).map(w=>['W'+w+' finish',r=>finishText(finishIn(r,w))]),render:r=>r.games?WeekStrip(r.p):none('No scores in these weeks')}],legend:true},
 'Week by week':{sort:'points',minimum:true,columns:index=>weeksOf(index).map(w=>({key:'w'+w,label:'W'+w,csvColumns:[['W'+w+' points',r=>finishIn(r,w).points],['W'+w+' finish',r=>finishText(finishIn(r,w))]],num:true,sortable:true,render:r=>weekCell(finishIn(r,w))})),
  note:'Each box is the points that week, with the finish at the position under it. Shaded boxes are top-12 weeks and outlined boxes are 13th to 24th.'},
 Consistency:{sort:'top12',minimum:true,columns:()=>[{key:'top12',label:'Top-12 weeks',csv:r=>r.top12,num:true,sortable:true,render:r=>r.top12===null?none('Not ranked'):r.top12+' of '+r.games},{key:'top24',label:'Top-24 weeks',csv:r=>r.top24,num:true,sortable:true,render:r=>r.top24===null?none('Not ranked'):r.top24+' of '+r.games},{key:'median',label:'Middle finish',csv:r=>r.median,num:true,sortable:true,render:r=>one(r.median)},{key:'low',label:'Low',csv:r=>tenths(r.low),num:true,sortable:true,render:r=>one(r.low)},{key:'high',label:'High',csv:r=>tenths(r.high),num:true,sortable:true,render:r=>one(r.high)},{key:'spread',label:'Week-to-week swing',csv:r=>tenths(r.spread),num:true,sortable:true,render:r=>one(r.spread)}],
  note:'Middle finish is a typical week: half were better, half were worse. Swing is the standard deviation of the weekly points, so a smaller number means steadier scoring.'},
 Trends:{sort:'change',ownWeeks:true,keep:r=>r.change!==null,columns:index=>[{key:'before',label:'Weeks '+(index.through-2*TREND_WEEKS+1)+'–'+(index.through-TREND_WEEKS),csv:r=>tenths(r.before),num:true,sortable:true,render:r=>one(r.before)},{key:'recent',label:'Weeks '+(index.through-TREND_WEEKS+1)+'–'+index.through,csv:r=>tenths(r.recent),num:true,sortable:true,render:r=>one(r.recent)},{key:'change',label:'Change',csv:r=>tenths(r.change),num:true,sortable:true,render:r=>signed(r.change)}],
  note:'Points per game in each four-week stretch. A player needs '+TREND_MINIMUM+' scored games in both. This shows what changed, not why.'},
};
const money=v=>v===null||v===undefined?none('–'):Money({value:v}),numeric=(key,label,render,csv=r=>r[key]??null,sub=null)=>({key,label,sub,csv,num:true,sortable:true,render});
const dealText=r=>contractText(r.p.contract);
/** What Trends can compare. Every one is a fact about the players shown; none says why something changed or what a player will do. */
export const LENSES=Object.freeze({
 points:{name:'Points',...LEDGERS.Trends},
 use:{name:'Opportunities',needsBook:true,ownWeeks:true,sort:'useChange',keep:r=>r.useChange!==null,
  columns:({use})=>[numeric('useBefore',weeksText(use.before[0],use.before.at(-1)),r=>one(r.useBefore),r=>tenths(r.useBefore)),numeric('useRecent',weeksText(use.recent[0],use.recent.at(-1)),r=>one(r.useRecent),r=>tenths(r.useRecent)),numeric('useChange','Change',r=>signed(r.useChange),r=>tenths(r.useChange)),numeric('change','Points change',r=>signed(r.change),r=>tenths(r.change),'a game')],
  note:'Chances per scored week: carries and targets for RB, WR and TE, passes and carries for QB, kicks tried for PK and punts for PN. A player needs '+TREND_MINIMUM+' scored weeks in both stretches. DL, LB and DB aren’t here, because theirs would need snap counts. More chances don’t always mean more points.'},
 salary:{name:'Next season’s salary',ownWeeks:true,sort:'raise',keep:r=>r.raise!==null,
  columns:({season})=>[numeric('pay',String(season),r=>money(r.pay)),numeric('payNext',String(season+1),r=>money(r.payNext)),numeric('raise','Change',r=>r.raise===0?'No change':h('span',{class:'st-change'},(r.raise>0?'+':'−')+moneyExact(Math.abs(r.raise)))),{key:'deal',label:'Contract',csv:dealText,render:dealText}],
  note:'Salaries already in each player’s contract. Players whose contracts end this season are left out.'},
 ending:{name:'Contracts ending',ownWeeks:true,sort:'ppg',keep:r=>r.ends,
  columns:({season})=>[numeric('pay',season+' salary',r=>money(r.pay)),{key:'deal',label:'Contract',csv:dealText,render:dealText}],
  note:'The contract ends after this season. That doesn’t mean he goes to the auction: an extension or a tag may still be open to his team. Front Office shows what each team can do.'},
});
/** Adds what the chosen comparison needs to each player's line. */
function lensLines(lines,lens,index,book){
 if(lens==='use'){
  const last=Math.min(index.through,book.seasons[book.season].through),span=(from,to)=>Array.from({length:Math.max(0,to-from+1)},(_,i)=>from+i).filter(w=>w>0),use={before:span(last-2*TREND_WEEKS+1,last-TREND_WEEKS),recent:span(last-TREND_WEEKS+1,last)};
  const positionOf=id=>index.byId.get(id)?.pos,box=new Map([...use.before,...use.recent].map(w=>[w,boxTotals(book,book.season,w,w,positionOf)]));
  // A scored week with no box score is a week he was active and had no chances.
  const rate=(p,weeks)=>{const got=weeks.filter(w=>p.weeks[w-1]!==null);if(got.length<TREND_MINIMUM||opportunities(p.pos,Object.fromEntries((book.fields[p.pos]??[]).map(k=>[k,0])))===null)return null;return mean(got.map(w=>{const b=box.get(w)?.byId.get(p.id);return b?opportunities(p.pos,b.totals):0;}));};
  return {use,lines:use.before.length<TREND_WEEKS?[]:lines.map(r=>{const useBefore=rate(r.p,use.before),useRecent=rate(r.p,use.recent);return {...r,useBefore,useRecent,useChange:useBefore===null||useRecent===null||!(useBefore||useRecent)?null:useRecent-useBefore};})};
 }
 if(lens==='points')return {lines};
 return {lines:lines.map(r=>{const c=r.p.franchiseId?r.p.contract:null,pay=c?.currentSalary??null,payNext=c?.salarySchedule?.[1]??null;return {...r,pay,payNext,raise:pay===null||payNext===null?null:payNext-pay,ends:c?.endSeason===index.season};})};
}
/** The football columns for the chosen position, or null when points are shown. */
function footballSet(book,index,section){
 const positions=positionsOf(filters.pos);if(!book||section!=='Player stats'||!positions.length)return null;
 const every=statColumns(positions,book),groups=[...new Set(every.map(c=>c.group))];
 if(filters.set==='points')return {groups};
 if(filters.set!=='every'&&!groups.includes(filters.set))filters.set=groups[0];
 const positionOf=id=>index.byId.get(id)?.pos,box=boxTotals(book,index.season,index.from,index.to,positionOf);
 return {groups,box,reader:box?statReader({box,each:filters.each,positionOf}):null,columns:every.filter(c=>filters.set==='every'||c.group===filters.set)};
}
/** A figure as the player page writes it: whole numbers for totals, one decimal for rates and per-game figures. */
const statText=(v,label)=>v===null?null:(filters.each==='game'||/rate|per |Average/i.test(label)||!Number.isInteger(v)?v.toFixed(1):v.toLocaleString('en-US'));
function Ledger({snapshot,index,lines,franchiseId,section,stamp,period,redraw,book,football,lens,use}){
 const shows=football?.reader?football:null,base=section==='Trends'?LENSES[lens]:LEDGERS[section],view=shows?{...base,sort:shows.columns[0].key,legend:false}:base,past=index.past===true;
 const choice=choiceOf(shows?[section,filters.pos,filters.set].join('|'):section==='Trends'&&lens!=='points'?section+'|'+lens:section,view.sort);let shown=PAGE_SIZE,matching=[];
 if(shows)lines=lines.map(r=>({...r,stat:key=>shows.reader.value(r.p.id,key),nfl:shows.reader.games(r.p.id)}));
 const out=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'muted cap',tabindex:'-1'}),more=h('div',{class:'player-more'});
 const picks=comparison(franchiseId),tray=h('div',{class:'research-tray',role:'group','aria-label':'Player comparison'});
 function sync(){
  out.querySelectorAll('[data-pick]').forEach(c=>{c.checked=picks.has(c.dataset.pick);c.disabled=picks.full&&!c.checked;});
  tray.hidden=!picks.size;
  tray.replaceChildren(h('strong',{role:'status'},'Compare ('+picks.size+' of '+COMPARE_LIMIT+')'),h('span',{class:'muted'},picks.ids().map(id=>index.byId.get(id)).filter(Boolean).map(playerName).join(' · ')),
   picks.size>1?h('a',{class:'ubtn pri',href:sectionHref('players','Compare')},'Open Compare'):h('span',{class:'muted'},'Pick one more to compare.'),h('button',{type:'button',class:'ubtn',on:{click:()=>{picks.clear();sync();count.focus();}}},'Clear'));
 }
 const pick=r=>r.p.known===false?null:h('input',{type:'checkbox','data-pick':r.p.id,'aria-label':'Compare '+playerName(r.p),on:{change:e=>{if(e.target.checked)picks.add(r.p.id);else picks.remove(r.p.id);sync();}}});
 // The profile can change the picks too, so the boxes are refreshed when it closes.
 const open=(p,opener)=>openPlayerProfile(p.id,opener,{snapshot,onClose:sync});
 const nameCell=r=>r.p.known===false?h('span',{class:'player-name'},h('b',null,playerName(r.p)),h('span',{class:'player-sub'},[POSITIONS.includes(filters.pos)?null:r.p.pos,r.p.team].filter(Boolean).join(' · '))):PlayerButton(r.p,open,{pos:!POSITIONS.includes(filters.pos)});
 const lead=()=>[{key:'compare',label:'Cmp',render:r=>pick(r)??h('span',{class:'muted'},'–')},{key:'pointsRank',label:'Pts rk',csv:r=>r.p.pointsRank?.rank??null,num:true,sortable:true,render:r=>place(r.p.pointsRank)},{key:'ppgRank',label:'PPG rk',csv:r=>r.p.ppgRank?.rank??null,num:true,sortable:true,render:r=>place(r.p.ppgRank)},{key:'name',label:'Player',csvColumns:[['Player',r=>playerName(r.p)],['Pos',r=>positionText(r.p)],['NFL team',r=>r.p.team??(r.p.noTeam?'No NFL team':null)]],id0:true,sortable:true,render:nameCell},{key:'team',label:past?'UPS now':'UPS',csv:r=>r.p.franchiseId?franchiseById(r.p.franchiseId).name:r.p.known===false?null:'Free agent',sortable:true,render:r=>r.p.known===false?none('–'):TeamMark(r.p)},
  {key:'games',label:'G',csv:r=>r.games,num:true,sortable:true,render:r=>String(r.games)},{key:'points',label:'Pts',csv:r=>r.p.points,num:true,sortable:true,render:r=>points(r.p.points)},{key:'ppg',label:'PPG',csv:r=>tenths(r.p.ppg),num:true,sortable:true,render:r=>r.p.ppg===null?none():points(r.p.ppg)}];
 const statColumn=c=>({key:c.key,label:c.label,sub:filters.set==='every'?c.group:null,num:true,sortable:true,csvColumns:[[c.group+': '+c.label,r=>{const v=r.stat(c.key);return v===null?null:Math.round(v*100)/100;}],[c.group+': '+c.label+' rank',r=>shows.reader.rank(r.p.id,c.key)?.rank??null]],render:r=>ranked(statText(r.stat(c.key),c.label),shows.reader.rank(r.p.id,c.key))});
 const some=keys=>lead().filter(c=>keys.includes(c.key)),nflGames={key:'nfl',label:'NFL G',csv:r=>r.nfl,num:true,sortable:true,render:r=>r.nfl===null?none('–'):String(r.nfl)};
 const columns=(shows?[...some(['compare','name','team','points']),nflGames,...shows.columns.map(statColumn)]:[...lead(),...view.columns(section==='Trends'?{...index,use}:index)]).map(c=>c.sortable?{...c,sortValue:()=>0}:c); // Rows arrive sorted across every player, not only the ones on screen.
 const visible=()=>columns.filter(c=>!choice.hidden.has(c.key));
 function draw(){
  const list=matching=sortLines(lines.filter(r=>r.games&&(!view.keep||view.keep(r))&&(!view.minimum||!filters.minimum||r.games>=index.ppgMinimum)&&inPosition(r.p.pos,filters.pos)&&(filters.team==='all'||(filters.team==='free'?!r.p.franchiseId&&r.p.known!==false:r.p.franchiseId===filters.team))&&matchesPlayer(r.p,filters.query)),choice.sort);
  const rows=list.slice(0,shown);
  count.textContent=list.length?list.length.toLocaleString('en-US')+(list.length===1?' player':' players')+(list.length>rows.length?' · first '+rows.length+' shown':''):'No players match.';
  out.replaceChildren(...(rows.length?[DataTable({caption:section,tableClass:'st-ledger'+(section==='Week by week'?' st-weeks':''),columns:visible(),rows,sort:choice.sort,onSort:s=>{choice.sort=s;shown=PAGE_SIZE;draw();out.querySelector('.sortbtn[data-k="'+s.key+'"]')?.focus();},mineKey:r=>r.p.franchiseId===franchiseId})]:[]));
  more.replaceChildren(...(list.length>rows.length?[h('button',{type:'button',class:'ubtn',on:{click:()=>{const from=shown;shown+=PAGE_SIZE;draw();out.querySelectorAll('tbody tr')[from]?.querySelector('.fo-player')?.focus();}}},'Show '+Math.min(PAGE_SIZE,list.length-rows.length)+' more')]:[]));
  sync();
 }
 const set=fn=>v=>{fn(v);shown=PAGE_SIZE;draw();};
 const position=positionToggles(filters.pos,v=>{if(football||book&&section==='Player stats'){filters.pos=v;redraw();}else set(x=>{filters.pos=x;})(v);});
 const enough=lines.filter(r=>r.games>=index.ppgMinimum).length,any=lines.filter(r=>r.games).length;
 const show=view.minimum?toggles('Show',[['yes','At least '+plural(index.ppgMinimum,'game')+' ('+enough+')'],['no','Everyone with a score ('+any+')']],filters.minimum?'yes':'no',set(v=>{filters.minimum=v==='yes';})):null;
 const query=h('input',{id:'stats-search',class:'field',type:'search',value:filters.query,on:{input:e=>set(v=>{filters.query=v;})(e.target.value)}});
 const team=h('select',{id:'stats-team',class:'field',on:{change:e=>set(v=>{filters.team=v;})(e.target.value)}},[['all','All teams'],...SIM_FRANCHISES.map(f=>[f.id,f.name]),['free','Free agents']].map(([v,t])=>h('option',{value:v,selected:v===filters.team},t)));
 const columnMenu=()=>{
  const label=()=>'Columns'+(choice.hidden.size?' · '+choice.hidden.size+' hidden':''),box=menu(label(),h('div',{class:'st-checks',role:'group','aria-label':'Columns to show'},columns.filter(c=>!['compare','name'].includes(c.key)).map(c=>h('label',{class:'fo-display-option'},h('input',{type:'checkbox',checked:!choice.hidden.has(c.key),on:{change:e=>{
   if(e.target.checked)choice.hidden.delete(c.key);else choice.hidden.add(c.key);
   if(choice.hidden.has(choice.sort.key))choice.sort=choice.hidden.has(view.sort)?{key:'name',dir:'asc'}:{key:view.sort,dir:'desc'};   // never ordered by a column nobody can see
   box.querySelector('summary').textContent=label();draw();
  }}}),c.label))));return box;};
 const viewMenu=()=>{
  const name=h('input',{id:'stats-view-name',class:'field',type:'text',maxlength:'40',autocomplete:'off'}),said=h('p',{class:'muted cap',role:'status'}),list=h('ul',{class:'st-views'}),box=menu('Saved views');
  const use=v=>{Object.assign(filters,{pos:v.pos,team:v.team,minimum:v.minimum,query:'',season:v.season!=null&&v.season!==book?.season&&book?.seasons[v.season]?v.season:null,set:v.set??'points',each:v.each??'total',period:periodWeeks(index,v.period)?{...v.period}:{kind:'regular'}});choices.set((v.set??'points')==='points'||v.section!=='Player stats'?v.section:[v.section,v.pos,v.set].join('|'),{hidden:new Set(v.hidden),sort:{...v.sort}});if(v.section===section)redraw('stats-views');else location.hash=sectionHref('statistics',v.section);};
  const fill=()=>{const saved=savedViews(franchiseId);list.replaceChildren(...(saved.length?saved.map(v=>h('li',null,h('button',{type:'button',class:'linklike',on:{click:()=>use(v)}},v.name),h('small',{class:'muted'},[v.season??null,v.section,periodLabel(index,v.period)].filter(Boolean).join(' · ')),h('button',{type:'button',class:'ubtn sm','aria-label':'Delete saved view '+v.name,on:{click:()=>{removeView(franchiseId,v.name);fill();said.textContent=v.name+' deleted.';name.focus();}}},'Delete'))):[h('li',{class:'muted'},'None saved yet.')]));};
  const save=()=>{const title=name.value.trim();if(!title){said.textContent='Give the view a name first.';name.focus();return;}
   if(!saveView(franchiseId,{name:title,section,pos:filters.pos,team:filters.team,minimum:filters.minimum,period:filters.period,season:filters.season,set:filters.set,each:filters.each,hidden:[...choice.hidden],sort:choice.sort})){said.textContent='You have '+VIEW_LIMIT+' saved views. Delete one first.';return;}
   name.value='';fill();said.textContent=title+(store.persistent?' saved.':' saved until you close this page.');};
  name.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();save();}});
  fill();box.querySelector('summary').id='stats-views';box.querySelector('.fo-menu-box').append(list,h('label',{class:'fo-field',for:'stats-view-name'},'Name this view',name),h('button',{type:'button',class:'ubtn',on:{click:save}},'Save this view'),said,h('p',{class:'muted cap'},SavedLine('Kept in this browser only.',u=>u.kind==='columns'),' Saves the weeks, position, team, columns and order.'));return box;};
 const save=h('button',{type:'button',class:'ubtn',id:'stats-export',on:{click:()=>{
  const covers=view.ownWeeks?'Season figures '+periodLabel(index,{kind:'regular'}):periodLabel(index,period);
  const filtered=[filters.pos==='all'?null:filters.pos,filters.team==='all'?null:filters.team==='free'?'Free agents':franchiseById(filters.team).name,filters.query?'Search: '+filters.query:null,view.minimum&&filters.minimum?'At least '+plural(index.ppgMinimum,'game'):null].filter(Boolean);
  download('ups-statistics-'+(past?index.season+'-':'')+section.toLowerCase().replaceAll(' ','-')+'-weeks-'+index.from+'-'+index.to+'.csv',csvText(exportRows({title:['UPS Statistics',section,index.season,covers,shows?(filters.set==='every'?'All football stats':filters.set):null,...filtered].filter(Boolean).join(' · '),asOf:past?archiveSource(book):[stamp,freeAgentScores(index)].filter(Boolean).join(' · '),columns:visible(),rows:matching,...(shows?{about:'UPS points from MFL. '+boxSource(book)+' '+(filters.each==='game'?'Football stats are per NFL game. ':'')+'A blank is no score, no stat or no rank, never a zero.'}:{})})));
  announce('stats-export:'+Date.now(),'Exported '+plural(matching.length,'player')+'.');
 }}},'Export CSV');
 draw();
 const again=fn=>v=>{fn(v);redraw();};
 const sets=football?toggles('Stats',[['points','UPS scoring'],...football.groups.map(g=>[g,g]),['every','All football stats']],filters.set,again(v=>{filters.set=v;})).node:book&&section==='Player stats'?h('p',{class:'muted cap'},'Pick a position to see its football stats: targets, carries, tackles and more.'):null;
 const each=shows?toggles('Show as',[['total','Totals'],['game','Per NFL game']],filters.each,again(v=>{filters.each=v;})).node:null;
 const lenses=section==='Trends'?toggles('Compare',Object.entries(LENSES).filter(([,l])=>book||!l.needsBook).map(([k,l])=>[k,l.name]),lens,again(v=>{filters.lens=v;})).node:null;
 const footballNotes=football&&filters.set!=='points'?[!football.box?Note('Football stats for '+index.season+' cover its whole regular season only. Choose Regular season to see them.'):football.box.through<index.to?Note('Football stats run through Week '+football.box.through+'. Points here run through Week '+index.to+'.'):null,
  shows?Note('The small number is the rank at the position. '+(filters.each==='game'?'Per-game ranks need a game in at least half the weeks.':'Rates need enough attempts to be ranked.')+(positionsOf(filters.pos).length>1?' Each player is ranked at his own position.':'')):null,Note(boxSource(book))]:[];
 return [h('div',{class:'st-bar'},position.node,show?.node),sets||each||lenses?h('div',{class:'st-bar'},sets,each,lenses):null,h('div',{class:'fo-controls st-controls'},book&&!view.ownWeeks?seasonPick(book,index.season,v=>{filters.season=v===book.season?null:v;redraw('stats-season');}):null,view.ownWeeks?null:PeriodPicker(index,redraw),h('label',{class:'fo-field player-search',for:'stats-search'},'Player',query),h('label',{class:'fo-field',for:'stats-team'},'UPS team',team),h('div',{class:'st-tools'},columnMenu(),viewMenu(),save)),count,out,more,tray,view.legend?WeekLegend():null,h('div',{class:'st-notes'},view.note?Note(view.note):null,...footballNotes,past?Note(archiveSource(book)+' Teams are the ones that have each player now. '+index.season+' used that season’s scoring rules. A dash means MFL doesn’t list the player today.'):null,view.ownWeeks?Note('Ranks, G, Pts and PPG are the regular season, '+weeksText(1,index.regularThrough)+'.'):null,Note([rankNote(index),freeAgentScores(index)].filter(Boolean).join(' ')))].filter(Boolean);
}
const HIGHS=15;
/** The same player with only his weeks on a UPS active roster: these lists are the league's own weeks. */
const onRoster=p=>p.fullSeason?{...p,finishes:p.finishes.filter(f=>p.lineups[f.week-1])}:p;
function Highs({snapshot,index,franchiseId,period,redraw}){
 const covers=weeksText(index.from,index.to);const host=h('div',{class:'st-two'});
 const open=(p,opener)=>openPlayerProfile(p.id,opener,{snapshot}),who=r=>PlayerButton(r.p??r,open,{pos:true}),held=l=>l?.franchiseId?h('span',{class:'dr-from'},TeamName(l.franchiseId),h('small',{class:'muted'},l.started?'started':'not started')):none('Not recorded');
 function draw(){
  const pool=index.players.filter(p=>inPosition(p.pos,filters.pos)),season=pool.filter(p=>p.points!==null).sort((a,b)=>b.points-a.points||a.id.localeCompare(b.id)).slice(0,HIGHS);
  host.replaceChildren(h('section',null,h('h2',{class:'dr-h'},'Best single weeks'),DataTable({caption:'Best single weeks',tableClass:'dt-text dr-wide',rows:bestWeeks(pool.map(onRoster),HIGHS),mineKey:r=>r.line?.franchiseId===franchiseId,columns:[{key:'who',label:'Player',id0:true,render:who},{key:'points',label:'Points',num:true,render:r=>r.points.toFixed(1)},{key:'week',label:'Week',num:true},{key:'line',label:'On the roster of',render:r=>held(r.line)}]})),
   h('section',null,h('h2',{class:'dr-h'},'Most points, '+covers),DataTable({caption:'Most points, '+covers,tableClass:'dt-text dr-wide',rows:season,mineKey:p=>p.franchiseId===franchiseId,columns:[{key:'who',label:'Player',id0:true,render:who},{key:'points',label:'Points',num:true,render:p=>p.points.toFixed(1)},{key:'games',label:'G',num:true},{key:'team',label:'UPS team now',render:p=>p.franchiseId?TeamName(p.franchiseId):none('Free agent')}]})),
   h('section',{class:'st-span'},h('h2',{class:'dr-h'},'Each team’s best week from a player'),DataTable({caption:'Each team’s best started and unstarted week',tableClass:'dt-text dr-wide',rows:teamBests(pool.map(onRoster),SIM_FRANCHISES.map(f=>f.id)),mineKey:r=>r.franchiseId===franchiseId,columns:[{key:'team',label:'Team',id0:true,render:r=>TeamName(r.franchiseId)},...[['started','Best starter'],['benched','Best on the bench']].map(([k,label])=>({key:k,label,render:r=>r[k]?h('span',{class:'dr-from'},h('span',null,r[k].p.name+' · '+r[k].points.toFixed(1)),h('small',{class:'muted'},'Week '+r[k].week)):none()}))]})));
 }
 const position=positionToggles(filters.pos,v=>{filters.pos=v;draw();});draw();
 return [position.node,h('div',{class:'fo-controls st-controls'},PeriodPicker(index,redraw)),host,Note(periodLabel(index,period)+'. Best weeks come from players on a UPS active roster that week. These aren’t all-time league records.'),freeAgentScores(index)?Note(freeAgentScores(index)):null].filter(Boolean);
}
const Method=index=>[h('h2',{class:'dr-h'},'How these numbers work'),h('dl',{class:'ut-glossary'},[
  ['Points','UPS scoring, as MFL recorded it, for the weeks named above the table. Season figures are the regular season, '+weeksText(1,index.regularThrough)+'. UPS playoff weeks count only when you choose Last 4 weeks, Playoffs, All weeks or your own weeks.'],
  ['Which weeks count',index.basis==='everyone'?'Every week MFL scored a player counts, whoever had him that week. A week with no score stays blank. '+freeAgentScores(index):'For a player on a UPS roster, only weeks on an active roster count. Weeks as a free agent, on the taxi squad or on injured reserve have none, so his total can be lower than his full season.'+(freeAgentScores(index)?' '+freeAgentScores(index):'')],
  ['Games (G)','Weeks with a score. A real zero counts as a game. A missing week doesn’t.'],
  ['Points per game (PPG)','Points divided by games. A PPG rank needs a score in at least half of the chosen weeks: '+index.ppgMinimum+' games for the regular season.'],
  ['Ranks and finishes',rankNote(index)+' '+(freeAgentScores(index)&&index.basis!=='everyone'?'A free agent’s weeks off UPS rosters aren’t ranked and change nobody’s rank. ':'')+'Ties share a place. Choosing other weeks ranks those weeks again. Filters never change a rank.'],
  ['Flex-O and Flex-IDP','Running backs, wide receivers and tight ends together, and defensive linemen, linebackers and defensive backs together. Ranks are still by position.'],
  ['Score changes','MFL can correct a score after a game. The top of the page says when each week’s scores were read.']].map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,v)))),
];
export function statisticsStamp(snapshot){
 const live=snapshot.live,index=playerIndex(snapshot);
 return (index.everyoneReads?scoresLine(index):resultsLine(snapshot,'Scores'))+(live?.teams?' · rosters '+etClock(live.teams):live?' · rosters from '+snapshotDateLabel(snapshot.snapshotDate):'');
}
const highs={since:false};
function Records(args){
 if(!args.book)return Highs(args);
 const which=toggles('Records',[['season','This season'],['since','Since '+args.book.first]],highs.since?'since':'season',v=>{highs.since=v==='since';args.redraw();}).node;
 return [which,...(highs.since?AllTime({...args,index:args.full}):Highs(args))];
}
const VIEWS={Value,'Points against':PointsAgainst,Schedule,Pace,'Draft prices':DraftPrices,'Betting lines':BettingLines};
/** The main sections as tabs, and the second group in one menu that names the open one. */
function StatsTabs(active){
 const tabs=SectionTabs({area:'statistics',label:'Statistics sections',sections:STATS_SECTIONS,active}),here=MORE_SECTIONS.includes(active);
 const box=menu(here?'More views: '+active:'More views',h('ul',{class:'st-morelist'},MORE_SECTIONS.map(s=>h('li',null,h('a',{class:'ulink',href:sectionHref('statistics',s),'aria-current':s===active?'page':null},s)))));
 box.classList.add('st-more');if(here)box.classList.add('is-here');tabs.append(box);return tabs;
}
export function LeagueStatistics({snapshot,franchise}){
 const section=sectionFrom([...STATS_SECTIONS,...MORE_SECTIONS]),full=playerIndex(snapshot),stamp=statisticsStamp(snapshot),host=h('div',{class:'dr-view'}),book=statisticsBook(),asked=takeStatisticsAsk();
 if(asked)Object.assign(filters,{pos:asked.pos??'all',query:asked.query??'',set:asked.set??filters.set,team:'all',season:null,minimum:!asked.query});   // opened from a player’s page or the search
 function draw(focus){
  const on=host.contains(document.activeElement)?document.activeElement:null,group=on?.closest('[role="group"][aria-label]');
  const back=focus?'#'+focus:on?.id?'#'+CSS.escape(on.id):on?.dataset.value&&group?'[aria-label="'+CSS.escape(group.getAttribute('aria-label'))+'"] [data-value="'+CSS.escape(on.dataset.value)+'"]':null;
  const own=LEDGERS[section]?.ownWeeks,ready=full?.players.some(p=>p.games),seasons=LEDGERS[section]&&!own;
  const whole=ready&&seasons&&book&&filters.season!==null&&bookSeasons(book).includes(filters.season)?pastIndex(book,filters.season,full)??full:full;
  if(ready&&!periodWeeks(whole,filters.period))filters.period={kind:'regular'};   // a saved choice of weeks this copy or season doesn't have
  const {from,to}=ready?own?{from:1,to:full.regularThrough}:periodWeeks(whole,filters.period):{};
  const index=!ready?null:own?{...full,from,to}:indexForWeeks(whole,from,to),args={snapshot,index,full,book,franchiseId:franchise.id,section,stamp,period:filters.period,redraw:draw};
  const ledger=()=>{const lens=section==='Trends'&&LENSES[filters.lens].needsBook&&!book?'points':filters.lens,lines=index.players.map(statLine);return Ledger({...args,football:footballSet(book,index,section),lens,...(section==='Trends'?lensLines(lines,lens,index,book):{lines})});};
  host.replaceChildren(...[!ready?[StatePanel({kind:'unavailable',title:'Player scores aren’t available right now'})]:section==='Records'?Records(args):section==='How it works'?[...Method(full),...Sources(book)]:VIEWS[section]?VIEWS[section]({...args,index:full}):ledger()].flat().filter(Boolean));
  if(back)host.querySelector(back)?.focus();
  requestAnimationFrame(()=>{for(const n of host.querySelectorAll('.research-presets')){const chosen=n.querySelector('[aria-pressed="true"]');if(chosen)n.scrollLeft+=Math.max(0,chosen.getBoundingClientRect().right-n.getBoundingClientRect().right+chosen.offsetWidth);}});   // on a phone the choice made stays in sight
 }
 draw();
 return h('div',{class:'pg research-page statistics-page dr-page st-page'},PageHead({title:'Statistics',stamp}),StatsTabs(section),host);
}

// ---------- sample build ----------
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
