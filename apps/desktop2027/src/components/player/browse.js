// Players › Browse with league data: the approved dense table, its eight starting lists, nine positions, filters, column sets, periods, saved views and export.
// What a list keeps, how a rank reads and what each acquisition word means are in src/data/browse_model.js; this file only draws them.
import {followState} from '../../core/view_state.js';
import {h,uid} from '../../lib/dom.js';
import {keepPlace} from '../../lib/keep_place.js';
import {store} from '../../core/store.js';
import {ownThings} from '../../core/whose.js';
import {franchise as viewingFranchise} from '../../core/app_state.js';
import {DataTable} from '../table/table.js';
import {Button} from '../controls/controls.js';
import {Label} from '../label/label.js';
import {Money} from '../money/money.js';
import {SIM_FRANCHISES,franchiseById} from '../../data/sim_franchises.js';
import {playerIndex,playerName,contractText} from '../../data/player_index.js';
import {statRows,nextGames,opponentText,POSITION_WORDS} from '../../data/player_stats.js';
import {statisticsBook,boxTotals,boxesFromSums} from '../../data/statistics_model.js';
import * as model from '../../data/browse_model.js';
import {csvText} from '../../data/table_file.js';
import {POSITIONS,snapshotDateLabel,moneyExact} from '../../format/index.js';
import {Note} from '../../screens/shared.js';
import {SavedLine} from '../kit/saved.js';
import {session} from '../kit/act.js';
import {watchAdds} from '../market/add.js';
import {ask,dataOf} from './facts.js';
import {openPlayerProfile} from './profile.js';
import {scoresLine,weeksText} from '../standings/as_of.js';
import {tablePhotos} from './portrait.js';
import {icon} from '../icons.js';
import {XFP_GROUP,expectedColumns} from '../kit/expected.js';
import {XFP_MEANS,XFP_POSITIONS,XFP_KEYS,expectedBook,expectedNotes,expectedReader} from '../../data/expected_points.js';
import {Menu} from './menu.js';
import {Leaders} from './leaders.js';
import {ageOf,askAges,agesFailed,canAskAges} from './ages.js';
import {reviewReason} from '../../data/contract_review.js';
import {leftFor} from '../../data/expiring.js';
import {markRows,onResearch} from './research.js';
import {PlayerButton,StarButton,TeamMark,WeekStrip,WeekLegend,SalaryCell,salaryOf,contractOf,freeAgentScores,hasScore,watchlist,comparison,COMPARE_LIMIT} from './parts.js';
import {changeText,halfUpText} from '../../data/half_up.js';
import {percentText,pointsTrend,trendGames,trendSpan,trendWeeks} from '../../data/trend.js';
const stripWords=index=>index.through<1?'Weekly finish':weeksText(1,index.through)+' (weekly finish)';

export const PAGE_SIZE=50;
/** The positions in the order of the approved position row. */
export const POSITION_ORDER=Object.freeze(['QB','RB','WR','TE','PK','PN','DL','LB','DB']);
/** Who is ranked, in one sentence, for every page that shows a rank. */
export const rankNote=index=>index.basis==='everyone'?'Ranks are by position among every player with a score.':'Ranks are by position among players on UPS active rosters.';
export const PRESETS=Object.freeze([['all','All'],['free','Free agents'],['expiring','Expiring'],['young','Young talent'],['recent','Recent performers'],['injured','Injured'],['mine','My roster'],['watch','Watchlist']]);
/** Which players a preset keeps. Pure, so the counts can be tested without a page. */
export const inPreset=(p,preset,{franchiseId,season,watched=new Set(),ageOf:age}={})=>model.fits(p,{...model.NO_FILTERS,...model.presetRules(preset,{franchiseId})},{season,watched,ageOf:age});
const type=p=>contractText(p.contract)?.split(' · ').slice(1).join(' · ')||null,year=(p,i)=>p.contract?.salarySchedule?.[i]??null;
const VALUE=Object.freeze({pointsRank:p=>p.pointsRank?.rank??null,ppgRank:p=>p.ppgRank?.rank??null,name:p=>p.name,franchiseId:p=>p.franchiseId?franchiseById(p.franchiseId).name:null,games:p=>p.games||null,
 points:p=>p.points,ppg:p=>p.ppg,lastFour:p=>p.lastFour??null,recentPPG:p=>p.recentPPG??null,lastWeeks:p=>p.recentPPG??null,projected:p=>p.projected??null,salary:salaryOf,contract:p=>p.contract?.remainingYears??null,
 age:p=>ageOf(p.id)??null,salaryNext:p=>year(p,1),salaryLater:p=>year(p,2),years:p=>p.contract?.remainingYears??null,contractType:type,tcv:p=>p.contract?.tcv??null,guarantee:p=>p.contract?.recordedGuarantee??null,signed:p=>p.contract?.endSeason??null,bye:p=>p.bye??null});
/** Unknown values go last in either direction; ties fall back to the name, then the player number, so an order never changes by chance. */
export function sortPlayers(players,{key,dir},value=VALUE[key]??VALUE.points){
 const sign=dir==='desc'?-1:1;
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
/** A dash is "nothing recorded"; a screen reader hears what is missing. Never a zero. */
export const dash=(words='None')=>h('span',{class:'muted'},h('span',{'aria-hidden':'true'},'—'),h('span',{class:'sr-only'},words));
export function saveFile(name,text,kind='text/csv;charset=utf-8'){
 const a=h('a',{href:URL.createObjectURL(new Blob([text],{type:kind})),download:name,hidden:true});
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
/** The eight approved acquisition words, and what the two that act mean. */
export const AcquisitionLegend=team=>h('div',{class:'pl-aq-legend cap'},h('strong',null,'Acquisition'),...['bid','add','locked','restricted','rostered','mayEnter','pool','notVerified'].map(value=>Label({family:'acquisition',value})),
 h('p',null,'Bid and Add appear only when Market answers for '+team+'; until then a row reads Not verified. On a UPS roster says who has him, not whether a trade is possible.'));
export const ReviewTag=why=>h('span',{class:'player-tag pl-review',title:why},'Contract under review');
const PRESET_WORDS={free:'not on any UPS roster, with an NFL team',expiring:'final contract year (not the same as reaching the auction)',recent:'scored in at least '+model.RECENT_MINIMUM+' of the last 4 weeks, best last 4 games first',injured:'on MFL’s injury list',mine:'on your active roster, injured reserve or taxi squad',watch:'the players you starred'};
const CHOOSE=[['franchiseId','UPS team'],['acquisition','Acquisition'],['age','Age'],['bye','Bye'],['games','G'],['nflGames','Stat wks'],['points','Pts'],['ppg','PPG'],['lastFour','Last 4 G'],['lastWeeks','Last 4 NFL weeks'],['change','Change in PPG, last 4 weeks'],['salary','Salary'],['salaryNext','Next season’s salary'],['salaryLater','Salary in two seasons'],['contract','Contract'],['years','Years left'],['contractType','Contract type'],['tcv','Contract total'],['guarantee','Guarantee'],['signed','Signed through'],['weeks','Weekly finishes'],['@xfp',XFP_GROUP],['@stats','The position’s statistics'],['@next','Next games']];
const remembered=followState('players',new Map());   // what each team's owner last chose, kept for this visit, so a player's page or another tab and back changes nothing
const places=()=>{const own=ownThings(store),list=name=>{const v=own.get(name,[]);return Array.isArray(v)?v.filter(x=>x&&typeof x.name==='string'&&x.name):[];};return {own,presets:()=>list('players.presets'),views:()=>list('players.views')};};

export function PlayerTable({snapshot,franchiseId,mode='Browse',onCompare}){
 const now=playerIndex(snapshot),book=statisticsBook(),watch=watchlist(franchiseId),picks=comparison(franchiseId),kept=places(),team=franchiseById(franchiseId)?.name??'your team';
 const memory=franchiseId+mode;if(!remembered.has(memory))remembered.set(memory,{filters:{...model.NO_FILTERS,watched:mode==='Watchlist'},sort:{key:'points',dir:'desc'},set:'balanced',custom:kept.own.get('players.columns',null)??['franchiseId','games','points','ppg','lastFour','salary','contract'],period:'regular',shown:PAGE_SIZE,youngAge:model.YOUNG_AGE,preset:'all',view:null});
 const v=remembered.get(memory),periods=model.periodChoices(now,book);
 const period=()=>periods.find(x=>x[0]===v.period)??periods[0],past=()=>/^\d+$/.test(period()[0]);
 let index=model.periodIndex(now,book,period()),adds=null,asked=false,editing=false;
 const root=h('div',{class:'pl-browse'}),leaders=h('div',{hidden:true}),result=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'muted cap',tabindex:'-1'}),more=h('div',{class:'player-more'}),tray=h('div',{class:'research-tray',role:'group','aria-label':'Player comparison'}),below=h('div'),context=h('div',{class:'pl-context'}),rules=h('div'),chips=h('div',{class:'pl-chips',role:'group','aria-label':'Filters in use'}),panel=h('section',{class:'pl-filters','aria-label':'Filters',hidden:true}),cue=h('p',{class:'pl-more-cue cap',hidden:true},'More columns to the right › Scroll sideways; the Player column stays frozen');
 const alive=()=>root.isConnected,later=()=>{if(!alive())return false;keepPlace(root,result.querySelector('.dt-scroll'),refresh);return true;};

 // ---------- what the box scores and the schedule say ----------
 function boxes(){
  const [,,from,to]=period(),saved=book?boxTotals(book,index,from,to):null;if(saved&&(past()||saved.through>=to))return saved;
  if(from===1&&v.filters.pos!=='all'&&!past()){const got=dataOf(ask('positionPool',{group:v.filters.pos,through:to},later));if(got?.players?.length)return boxesFromSums(got.players,index,to);}
  return saved;
 }
 let box=null,lines=new Map(),ahead=null;
 const lineOf=p=>{if(!lines.has(p.id)){const b=box?.byId.get(p.id);lines.set(p.id,b?new Map(statRows(p.pos,b.totals,null,weeksHere()).map(r=>[r.label,r]).reverse()):null);}return lines.get(p.id);};
 const weeksHere=()=>{const [,,from,to]=period();return to-from+1;},few=r=>Boolean(r?.sample&&r.sample.had!==null&&r.sample.had<r.sample.least);   // too few throws, rushes or targets for a rate to be ranked: the minimums every page uses (minimums.js)
 const nflGames=p=>box?.byId.get(p.id)?.lines??null;
 function schedule(){
  const games=dataOf(ask('nflGames',{},later)),allowed=dataOf(ask('allowed',{week:Math.min(17,now.through+1)},later));
  return games?{games,allowed}:model.savedSchedule(book);
 }
 const nextOf=(p,week)=>ahead?nextGames(p,ahead.games,ahead.allowed,week-1).find(g=>g.game.week===week)??null:null;
 const signedIn=()=>session().signedIn&&session().fid===franchiseId&&viewingFranchise().id===franchiseId;
 const stateOf=p=>model.acquisitionOf(p,{season:now.contractSeason,read:adds,signedIn:signedIn(),left:leftFor(snapshot,p)});

 // ---------- columns ----------
 const none=(words='None')=>dash(words),number=(value,digits=1,words)=>value===null||value===undefined?none(words):halfUpText(value,digits),money=value=>typeof value==='number'?Money({value,compact:true}):none('Not recorded');
 const open=(p,opener)=>openPlayerProfile(p.id,opener,{snapshot,onClose:()=>{
  // The profile can change stars and picks. Refresh the marks in place so focus can return to the row it came from.
  result.querySelectorAll('[data-star]').forEach(b=>{const on=watch.has(b.dataset.star);b.textContent=on?'★':'☆';b.setAttribute('aria-pressed',String(on));});syncPicks();
 }});
 const pick=p=>h('input',{type:'checkbox','data-pick':p.id,'aria-label':'Compare '+playerName(p),on:{change:e=>{if(e.target.checked)picks.add(p.id);else picks.remove(p.id);syncPicks();}}});
 const Contract=p=>{const text=contractOf(p);return text===null?none('Not recorded'):reviewReason(p.contract)?h('span',{class:'pl-contract'},text,' ',ReviewTag(reviewReason(p.contract))):text;};
 const Acquire=p=>{const s=stateOf(p);return h('span',{class:'pl-aq'},s.value==='checking'?h('span',{class:'muted'},'Checking…'):Label({family:'acquisition',value:s.value}),s.why&&signedIn()?h('small',null,s.why):p.franchiseId?h('small',null,franchiseById(p.franchiseId).name):null);};
 // [heading, second line, what a row shows, how it saves to a file, options]
 /** The standard change in PPG over the weeks this list covers (trend.js). */
 const changeOf=p=>pointsTrend(p,trendWeeks(index)),changeSpan=()=>{const w=trendWeeks(index);return w?trendSpan(w):'needs earlier weeks';};
 const DEF={
  franchiseId:['UPS',null,TeamMark,VALUE.franchiseId,{fit:3}],acquisition:['Acquisition','answered by Market',Acquire,p=>stateOf(p).value==='checking'?'':Label({family:'acquisition',value:stateOf(p).value}).textContent,{plain:true}],
  age:['Age',null,p=>{const a=ageOf(p.id);return a===undefined?h('span',{class:'muted'},agesFailed()?'—':'…'):a===null?none('MFL has no birth date'):String(a);},VALUE.age,{num:true,fit:6}],bye:['Bye',null,p=>p.bye?String(p.bye):none('No bye listed'),VALUE.bye,{num:true}],
  games:['G',null,p=>hasGames(p)?String(p.games):h('span',{class:'muted'},'0 wks'),VALUE.games,{num:true,fit:6}],nflGames:['Stat wks','with an NFL statistic',p=>nflGames(p)===null?none('No NFL box score'):String(nflGames(p)),nflGames,{num:true,fit:7}],
  points:['Pts',null,p=>number(p.points,1,'No score'),VALUE.points,{num:true}],ppg:['PPG',null,p=>number(p.ppg,1,'No score'),VALUE.ppg,{num:true}],lastFour:['Last 4 G','scored games',p=>number(p.lastFour,1,'No score'),VALUE.lastFour,{num:true,fit:5}],
  lastWeeks:['Last 4 NFL weeks','PPG · games',p=>p.recentPPG==null?none('No score'):h('span',null,halfUpText(p.recentPPG),h('small',{class:'muted'},' · '+p.recentGames+(p.recentGames===1?' game':' games'))),VALUE.lastWeeks,{num:true}],
  change:['Change in PPG',null,p=>{const t=changeOf(p);return t?h('span',{title:halfUpText(t.now)+' a game, was '+halfUpText(t.before)+'. It isn’t a forecast.'},changeText(t.by)+(percentText(t)?', '+percentText(t):''),h('small',{class:'muted'},' · '+trendGames(t))):h('span',{class:'muted'},'Too few games');},p=>changeOf(p)?.exact??null,{num:true,files:[['Change in PPG, last 4 weeks',p=>changeOf(p)?.by],['Percent change',p=>changeOf(p)?.percent],['Games, last 4 weeks',p=>changeOf(p)?.games[0]],['Games before',p=>changeOf(p)?.games[1]]]}],
  salary:[now.contractSeason+' salary',null,p=>SalaryCell(p),VALUE.salary,{num:true,fit:1}],salaryNext:[(now.contractSeason+1)+' salary',null,p=>money(year(p,1)),VALUE.salaryNext,{num:true,fit:4}],salaryLater:[(now.contractSeason+2)+' salary',null,p=>money(year(p,2)),VALUE.salaryLater,{num:true,fit:5}],
  contract:['Contract',null,Contract,p=>contractOf(p),{fit:2}],years:['Years left',null,p=>p.contract?String(p.contract.remainingYears):none('No contract'),VALUE.years,{num:true}],contractType:['Type',null,p=>type(p)?reviewReason(p.contract)?h('span',{class:'pl-contract'},type(p),' ',ReviewTag(reviewReason(p.contract))):type(p):none('No contract'),type,{}],
  tcv:['Contract total',null,p=>money(p.contract?.tcv),VALUE.tcv,{num:true,fit:3}],guarantee:['Guarantee','as MFL records it',p=>p.contract?.guaranteeAmbiguous?h('span',{class:'muted'},'Not clear'):money(p.contract?.recordedGuarantee),VALUE.guarantee,{num:true,fit:4}],signed:['Signed through',null,p=>p.contract?.endSeason?String(p.contract.endSeason):none('No contract'),VALUE.signed,{num:true,fit:5}],
  weeks:[stripWords(index),null,p=>hasScore(p)?WeekStrip(p):h('span',{class:'muted'},p.fullSeason?'No scores':'No UPS scores'),p=>p.finishes.map(f=>f.points===null?'–':f.place??'·').join(' '),{plain:true,fit:7}]};
 const hasGames=p=>p.games>0;
 const weeksLeft=()=>Array.from({length:Math.max(0,17-now.through)},(_,i)=>now.through+1+i);
 /** The columns to draw, and in one line what this copy can't fill. A column nobody has a figure for is left out, never drawn empty. */
 function columnsNow(){
  const free=v.filters.roster==='none',missing=[],out=[];
  for(const key of model.setColumns(v.set,{custom:v.custom,free})){
   if(key==='@stats'){if(!box){missing.push('NFL statistics');continue;}
    for(const [label,head,sub] of model.PRODUCTION[v.filters.pos])out.push({key:'s:'+label,label:head,sub,num:true,sortable:true,name:label,render:p=>{const r=lineOf(p)?.get(label);return few(r)&&r.text!=null?h('span',{class:'mx-proj muted'},h('span',null,r.text),h('small',null,r.sample.had.toLocaleString('en-US')+' of '+r.sample.least.toLocaleString('en-US'))):r?.text??none(r?'None':'No NFL box score');},few:p=>few(lineOf(p)?.get(label)),value:p=>lineOf(p)?.get(label)?.value??null});continue;}
   if(key==='@next'){if(!ahead||past()){missing.push('the weeks ahead');continue;}
    for(const w of weeksLeft())out.push({key:'n:'+w,label:'Week '+w,sub:w>now.regularThrough?'UPS playoffs':'points allowed per game',num:true,sortable:true,render:p=>{const g=nextOf(p,w);return !p.team?none('No NFL team'):!g?h('span',{class:'muted'},p.bye===w?'Bye':'No game'):h('span',{class:'pl-next'},opponentText(g.game),g.allows?h('small',null,halfUpText(g.allows.perGame)+' · '+g.allows.rank+' of '+g.allows.of):null);},value:p=>nextOf(p,w)?.allows?.perGame??null,csv:p=>{const g=nextOf(p,w);return g?opponentText(g.game):null;}});continue;}
   if(key==='@xfp'){if(v.filters.pos!=='all'&&!XFP_POSITIONS.includes(v.filters.pos))continue;if(!expectedBook())continue;if(!expectedReader(index).here){missing.push('expected points');continue;}
    for(const [k,c] of Object.entries(expectedColumns(index,undefined,{pos:v.filters.pos})))out.push({key:k,label:c.label,sub:c.sub,num:true,sortable:true,name:c.label,set:c.set,phoneNote:c.phoneNote,render:c.render,value:c.sortValue,files:c.csv});continue;}
   const d=DEF[key];if(!d||past()&&(key==='bye'||key==='acquisition'))continue;
   if(key==='age'&&!canAskAges()){missing.push('Age');continue;}if(key==='nflGames'&&!box){missing.push('Stat wks');continue;}if(/^salary|contract|tcv|guarantee|signed|years/.test(key)&&!snapshot.contracts){missing.push('contracts');continue;}
   if(key==='salaryLater'&&!now.players.some(p=>year(p,2)))continue;
   if(key==='guarantee'&&!now.players.some(p=>typeof p.contract?.recordedGuarantee==='number')){missing.push('guarantees');continue;}
   const {num=false,fit=null,plain=false,files=null}=d[4];out.push({key,label:d[0],sub:key==='change'?changeSpan():d[1],...(files?{files}:{}),num,fit,sortable:!plain,render:d[2],value:d[3]});
  }
  return {list:out,missing:[...new Set(missing)]};
 }
 const rank=field=>p=>{const text=model.rankLabel(index,p,field);return text??none('Not ranked');};
 const lead=[{key:'compare',label:'Cmp',render:pick},{key:'watch',label:h('span',{role:'img','aria-label':'Watchlist'},'☆'),render:p=>StarButton(p,watch,()=>{if(v.filters.watched){refresh();count.focus();}})},
  {key:'pointsRank',label:'Pts rk',sortable:true,render:rank('pointsRank')},{key:'ppgRank',label:'PPG rk',sortable:true,render:rank('ppgRank')},{key:'name',label:'Player',id0:true,sortable:true,render:p=>PlayerButton(p,open,{pos:v.filters.pos==='all'})}];

 // ---------- the table ----------
 function syncPicks(){
  result.querySelectorAll('[data-pick]').forEach(c=>{c.checked=picks.has(c.dataset.pick);c.disabled=picks.full&&!c.checked;});
  tray.hidden=!picks.size;
  tray.replaceChildren(h('strong',{role:'status'},'Compare ('+picks.size+' of '+COMPARE_LIMIT+')'),h('span',{class:'muted'},picks.ids().map(id=>now.byId.get(id)).filter(Boolean).map(playerName).join(' · ')),
   Button({label:'Open Compare',variant:'pri',disabled:picks.size<2,onClick:onCompare}),Button({label:'Clear',onClick:()=>{picks.clear();syncPicks();count.focus();}}));
 }
 onResearch(root,()=>{markRows(result,picks,watch);syncPicks();});   // the profile over this page can star him or put him in Compare
 const ctx=()=>({season:now.season,watched:watch.ids(),ageOf});
 let list=[],columns=[],unlisted=0;
 function refresh(){
  box=boxes();lines=new Map();ahead=v.set==='schedule'||v.set==='custom'&&v.custom.includes('@next')?schedule():null;
  const c=columnsNow(),f=v.filters;columns=[...lead,...c.list];
  if(!columns.some(x=>x.key===v.sort.key)&&!VALUE[v.sort.key])v.sort={key:'points',dir:'desc'};
  const sorter=c.list.find(x=>x.key===v.sort.key)?.value??VALUE[v.sort.key];
  const fit=index.players.filter(p=>model.fits(p,f,ctx()));list=sortPlayers(past()?fit:fit.filter(p=>!model.withoutTeam(p,f)),v.sort,sorter);const thin=c.list.find(x=>x.key===v.sort.key)?.few;if(thin){const has=p=>sorter(p)!==null;list=[...list.filter(p=>has(p)&&!thin(p)),...list.filter(p=>has(p)&&thin(p)),...list.filter(p=>!has(p))];}unlisted=fit.length-list.length;
  const rows=list.slice(0,v.shown),scored=list.filter(hasGames).length,firstWithout=rows.findIndex(p=>!hasGames(p)),split=firstWithout>0&&rows.slice(firstWithout).every(p=>!hasGames(p))?rows[firstWithout-1]:null;
  if(!asked&&signedIn()&&c.list.some(x=>x.key==='acquisition')){asked=true;watchAdds(r=>{adds=r;later();});}
  const young=model.byAge(f)?model.ageCandidates(index.players.filter(p=>p.games>0||p.franchiseId),f,ctx()):[],waiting=young.filter(p=>ageOf(p.id)===undefined).length;
  if(canAskAges()){if(waiting)askAges(young.map(p=>p.id),later);else if(c.list.some(x=>x.key==='age'))askAges(rows.map(p=>p.id),later);}
  const where=f.pos==='all'?'players':(list.length===1?f.pos:f.pos+'s');
  count.textContent=waiting&&agesFailed()?'MFL’s birth dates didn’t load, so ages can’t be checked right now.':waiting?'Checking ages: '+(young.length-waiting).toLocaleString('en-US')+' of '+young.length.toLocaleString('en-US')+' read.':
   list.length?'Showing 1–'+rows.length.toLocaleString('en-US')+' of '+list.length.toLocaleString('en-US')+' '+where+(scored<list.length?' ('+(scored?scored.toLocaleString('en-US')+' with an MFL score; the rest are listed after them with “—”, never 0':'none with an MFL score')+')':'')+(unlisted?' · '+unlisted.toLocaleString('en-US')+' more '+(unlisted===1?'has':'have')+' no NFL team: search for one by name, or choose “No NFL team” in Filters':''):'';
  const PHONE={watch:'lead',compare:'lead',name:'name',franchiseId:'figure',points:'figure',ppg:'figure',contract:'under',salary:'under'};
  const shown=columns.map(x=>({...x,phone:PHONE[x.key],...(x.key==='franchiseId'?{phoneLabel:'UPS'}:null),...(VALUE[x.key]||x.value?{sortValue:()=>0}:null)}));   // rows arrive already sorted across every player, not only the ones on screen
  result.replaceChildren(rows.length?DataTable({caption:'Player list',tableClass:'research-ledger players-ledger is-'+v.set,columns:shown,rows,sort:shown.some(x=>x.key===v.sort.key)?v.sort:undefined,onSort:s=>{v.sort=s;v.shown=PAGE_SIZE;refresh();const heading=result.querySelector('.sortbtn[data-k="'+s.key+'"]');(heading?.offsetWidth?heading:result.querySelector('.dt-order select'))?.focus();},mineKey:p=>p.franchiseId===franchiseId,
   expand:p=>p===split?h('p',{class:'pl-split'},'Listed with no MFL score ('+(list.length-scored).toLocaleString('en-US')+' in all). Shown, not counted as 0.'):null}):nobody(waiting));
  more.replaceChildren(...(list.length>rows.length?[Button({label:'Show '+Math.min(PAGE_SIZE,list.length-rows.length)+' more',onClick:()=>{const from=v.shown;v.shown+=PAGE_SIZE;refresh();result.querySelectorAll('tbody tr:not(.dt-more)')[from]?.querySelector('.fo-player')?.focus();}})]:[]));
  below.replaceChildren(...[c.list.some(x=>x.key==='weeks')?WeekLegend():null,c.list.some(x=>x.key==='acquisition')?AcquisitionLegend(team):null,c.list.some(x=>x.key==='xfp')?h('p',{class:'muted cap'},XFP_MEANS.map(([k,t])=>[h('b',null,k+': '),t,' ']),expectedNotes(XFP_POSITIONS.includes(v.filters.pos)?[v.filters.pos]:XFP_POSITIONS,index).join(' ')):null,
   c.missing.length?h('p',{class:'muted cap'},sentence(c.missing)+(c.missing.length===1&&!/s$/.test(c.missing[0])?' isn’t':' aren’t')+' in this copy.'):null].filter(Boolean));
  drawLeaders();drawContext(list,scored);drawChips();drawRules();mark();syncPicks();requestAnimationFrame(showCue);
 }
 const sentence=parts=>{const t=parts.length>1?parts.slice(0,-1).join(', ')+' and '+parts.at(-1):parts[0];return t[0].toUpperCase()+t.slice(1);};
 /** The table takes the height the window has left, in whole steps, and never less than 17 rows. Its header and the Player column stay in view inside it. */
 const TALL=[17,20,24,28,32,36,40,50];
 function fitHeight(s){
  const row=s.querySelector('tbody tr')?.offsetHeight;if(!row)return;
  const under=[...root.children].slice([...root.children].indexOf(result)+1).filter(n=>n!==tray&&n.offsetHeight).reduce((sum,n)=>sum+n.offsetHeight,0),top=s.getBoundingClientRect().top+scrollY,room=Math.floor((innerHeight-top-under)/row);
  s.dataset.rows=String(TALL.filter(n=>n<=room).at(-1)??TALL[0]);
 }
 const showCue=()=>{const s=result.querySelector('.dt-scroll');if(s)fitHeight(s);cue.hidden=!s||s.scrollWidth<=s.clientWidth+1;};
 /** Nobody matches: say what was asked, and offer the closest names. The list never switches by itself. */
 function nobody(waiting){
  const f=v.filters;if(waiting)return Note(agesFailed()?'Try again in a few minutes.':'Players appear here as their ages are read.');
  if(f.query){const near=model.didYouMean(index.players,f.query),others=!near.length?[]:near.flatMap((p,i)=>[i?i===near.length-1?' or ':', ':null,h('button',{type:'button',class:'ulink pl-near',on:{click:()=>{query.value=playerName(p);query.focus();change(()=>{f.query=playerName(p);})();}}},playerName(p)),h('span',{class:'muted'},' ('+[p.pos,p.team??(p.noTeam?'no NFL team':null),p.franchiseId?franchiseById(p.franchiseId).name:'free agent'].filter(Boolean).join(', ')+')')]);
   const hidden=index.players.filter(p=>model.fits(p,{...model.NO_FILTERS,query:f.query},ctx())).length;
   return h('div',{class:'pl-empty'},h('p',null,h('strong',null,'No player matches “'+f.query.trim()+'”'+(hidden?' with these filters':'')+'.')),hidden?h('p',null,hidden+(hidden===1?' player matches':' players match')+' without them. ',h('button',{type:'button',class:'ulink',on:{click:()=>change(()=>{Object.assign(f,model.NO_FILTERS,{query:f.query});v.preset='all';})()}},'Remove the filters')):
    near.length?h('p',null,'Did you mean: ',others,'? Choose one; the list never switches on its own.'):null);}
  return Note(f.watched&&!watch.ids().size?'No players saved yet. Use the star next to a player to keep him here.':'No players match these filters.');
 }

 // ---------- the lines above the table ----------
 function drawContext(rows,scored){
  const f=v.filters,ranked=model.rankedCounts(index,f.pos),many=f.pos==='all'?'players':f.pos+'s',words=f.pos==='all'?null:POSITION_WORDS[f.pos],free=f.roster==='none',here=period(),regular=here[0]==='regular',label=PRESETS.find(p=>p[0]===v.preset)?.[1]??v.preset;
  const head=v.preset!=='all'?[label,words,here[1][0].toLowerCase()+here[1].slice(1)].filter(Boolean).join(' · '):here[1];
  howWords.textContent=free?'Free agent ≠ can be added':'How ranks and games work';
  const filtered=model.chipsOf(f).some(x=>!('pos' in x.clear));
  context.replaceChildren(h('p',{class:'research-context'},head+(regular&&now.through>now.regularThrough?' · UPS playoff weeks not included, except in Last 4 G and weekly finishes':regular||past()?' · UPS playoff weeks not included':''),
    h('span',{class:'muted'},here[3]<here[2]?'Ranks start when Week '+here[2]+' is final':(filtered?'Ranks stay over all ':'Ranks over all ')+ranked.scored.toLocaleString('en-US')+' '+many+(index.basis==='everyone'?' with an MFL score':' with a score on a UPS active roster')+(f.pos==='all'?', by position':'')+(filtered?': filters hide rows, never re-rank':'')+(index.ppgMinimum>0?'; PPG rank needs '+index.ppgMinimum+' of '+(here[3]-here[2]+1)+' weeks ('+ranked.qualified.toLocaleString('en-US')+' qualify)':'')+' · T- = exact tie')),
   h('p',{class:'pl-keys cap'},h('span',null,'G = MFL score weeks',box?' · Stat wks = weeks with an NFL statistic'+(box.through<here[3]?', through Week '+box.through:''):''),snapshot.contracts&&columns.some(c=>/^(salary|contract|years|tcv|guarantee|signed)/.test(c.key))?h('span',null,'Salary and contract: ',h('a',{href:'#/players/contracts'},'Every contract')):null,
    past()?h('span',null,'Points, ranks and NFL teams are '+here[0]+'’s. UPS teams, contracts and injuries are today’s.'):null,h('span',{class:'pl-stamp'},'List updated '+snapshotDateLabel(now.snapshotDate))),
   free&&f.nfl==='team'&&!f.query?h('p',{class:'pl-keys cap'},rows.length.toLocaleString('en-US')+' '+many+' with an NFL team are not on a UPS roster: '+scored.toLocaleString('en-US')+' with an MFL score, '+(rows.length-scored).toLocaleString('en-US')+' without (listed, never 0)'):'');
 }
 /** Out of the way while the owner is after particular players: a search, a preset or any other filter puts it away. */
 let led='';   // what the strip shows now: the list is drawn again often, and the strip only when its players could differ
 function drawLeaders(){
  const plainList=!v.filters.query&&model.sameRules(model.rulesOf(v.filters),model.NO_RULES),key=plainList?v.filters.pos+'|'+v.period+'|'+now.snapshotDate+'|'+now.through:'';if(key===led)return;led=key;
  const node=plainList?Leaders({players:index.players,pos:v.filters.pos,order:POSITION_ORDER,period:period()[1],open:kept.own.get('players.leaders',false)===true,onToggle:on=>kept.own.set('players.leaders',on),onOpen:open}):null;
  leaders.replaceChildren(...(node?[node]:[]));leaders.hidden=!node;
 }
 function drawChips(){
  const every=model.chipsOf(v.filters,moneyExact),list=every.length===1&&'pos' in every[0].clear?[]:every;   // the position button already says it when it is the only one
  chips.replaceChildren(...list.map(c=>h('button',{type:'button',class:'pl-chip','data-fk':'chip:'+Object.keys(c.clear)[0],'aria-label':'Remove filter: '+c.text,on:{click:()=>{change(()=>{Object.assign(v.filters,c.clear);matchPreset();})();(chips.querySelector('button')??filterButton).focus();}}},c.text,h('span',{'aria-hidden':'true'},'×'))));
  chips.hidden=!list.length;
 }
 const ageField=()=>h('input',{class:'field pl-age',type:'number',inputmode:'numeric',min:'18',max:'45','aria-label':'Young talent: oldest age',value:String(v.youngAge),on:{change:e=>{const n=Number(e.target.value);if(!Number.isInteger(n)||n<18||n>45){e.target.value=String(v.youngAge);return;}v.youngAge=n;if(v.preset==='young'){v.filters.ageMax=n;v.shown=PAGE_SIZE;keepPlace(root,null,refresh);}}}});
 function drawRules(){
  const own=kept.presets().find(p=>p.name===v.preset),at=v.preset;rules.className='pl-rules';rules.hidden=at==='all';if(at==='all'){rules.replaceChildren();return;}
  const line=(key,name,text)=>[h('strong',null,name),' = ',text],young=()=>line('young','Young talent',['age ≤ ',ageField(),' today, from MFL birth dates, with an MFL score']),said={free:line('free','Free agents',PRESET_WORDS.free+' (MFL rosters · as of '+snapshotDateLabel(now.snapshotDate)+') · all nine positions · injured players included'),young:young(),...Object.fromEntries(['expiring','recent','injured','mine','watch'].map(k=>[k,line(k,PRESETS.find(p=>p[0]===k)[1],PRESET_WORDS[k])]))};
  const first=own?[h('strong',null,own.name),' = ',model.chipsOf({...model.NO_FILTERS,...own.rules},moneyExact).map(c=>c.text).join(' · ')||'every player']:said[at],others=['young','recent','expiring'].filter(k=>k!==at);
  rules.replaceChildren(h('strong',null,'Preset rules'),h('div',null,h('p',null,first,'. Edit any rule or save a copy as your own preset.'),h('p',null,others.flatMap((k,i)=>[i?' · ':null,said[k]]))),
   h('div',{class:'pl-rules-do'},Button({label:'Edit rules',variant:'sm',onClick:()=>showFilters(true)}),own?Button({label:'Delete preset',variant:'sm',onClick:()=>{kept.own.set('players.presets',kept.presets().filter(p=>p.name!==own.name));choose('all');drawPresets();}}):null));
 }

 // ---------- the controls ----------
 const change=fn=>x=>{fn(x);v.shown=PAGE_SIZE;v.view=null;refresh();};
 const presetBar=h('div',{class:'research-presets is-slide',role:'group','aria-label':'Preset'});
 const presetsNow=()=>[...PRESETS,...kept.presets().map(p=>[p.name,p.name])];
 const rulesFor=key=>{const own=kept.presets().find(p=>p.name===key);return own?model.readRules(own.rules):model.presetRules(key,{franchiseId,youngAge:v.youngAge});};
 const matchPreset=()=>{const r=model.rulesOf(v.filters);v.preset=presetsNow().find(([k])=>model.sameRules(r,rulesFor(k)))?.[0]??'all';};
 function choose(key){Object.assign(v.filters,rulesFor(key));v.preset=key;if(key==='recent')v.sort={key:'lastFour',dir:'desc'};change(()=>{})();if(editing)drawFilters();}
 function drawPresets(){presetBar.replaceChildren(h('span',{class:'research-filter-label'},'Preset'),...presetsNow().map(([k,t])=>h('button',{type:'button',class:'ubtn sm',dataset:{value:k},'aria-pressed':'false',on:{click:()=>choose(k)}},t)));}
 const position=h('div',{class:'research-presets is-slide',role:'group','aria-label':'Position'},h('span',{class:'research-filter-label'},'Position'),POSITION_ORDER.map(p=>h('button',{type:'button',class:'ubtn sm',dataset:{value:p},'aria-pressed':'false',on:{click:()=>change(()=>{v.filters.pos=v.filters.pos===p?'all':p;if(v.sort.key.startsWith('s:'))v.sort={key:'points',dir:'desc'};})()}},p)));
 /** The buttons say what is on. A preset is pressed only while its rules are exactly the ones in use. */
 function mark(){
  const same=model.sameRules(model.rulesOf(v.filters),rulesFor(v.preset));presetBar.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(same&&b.dataset.value===v.preset)));
  position.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.value===v.filters.pos)));
  periodMenu.set(period()[1]);columnMenu.set(model.COLUMN_SETS.find(s=>s[0]===v.set)[1]+(v.set==='production'&&v.filters.pos!=='all'?' · '+v.filters.pos:''));viewMenu.set(v.view??(usual()?'Standard':'Not saved'));
 }
 const usual=()=>v.set==='balanced'&&v.period==='regular'&&v.sort.key==='points'&&v.sort.dir==='desc',plain=()=>usual()&&v.filters.pos==='all'&&!v.filters.query&&model.sameRules(model.rulesOf(v.filters),model.NO_RULES);
 const query=h('input',{id:'players-search',class:'field',type:'search',placeholder:'Search player, NFL team, UPS franchise or alias','aria-label':'Player search',value:v.filters.query,on:{input:e=>change(()=>{v.filters.query=e.target.value;})()}});
 const setPeriod=key=>change(()=>{v.period=key;index=model.periodIndex(now,book,period());DEF.weeks[0]=stripWords(index);})();
 const periodMenu=Menu({label:'Period',value:'',items:()=>[...periods.filter(p=>!/^\d+$/.test(p[0])),...(periods.some(p=>/^\d+$/.test(p[0]))?['Earlier seasons',...periods.filter(p=>/^\d+$/.test(p[0]))]:[])].map(p=>typeof p==='string'?p:{text:p[1],on:p[0]===period()[0],pick:()=>setPeriod(p[0])})});
 const columnMenu=Menu({label:'Columns',value:'',items:()=>[...model.COLUMN_SETS.map(([k,t])=>({text:t,note:{balanced:'Points, salary, contract and weeks',production:'NFL statistics for the position',contract:'Salaries, years, total and guarantee',recent:'Last 4 games, last 4 NFL weeks, and the change',schedule:'Bye and the games ahead',custom:'Choose your own'}[k],on:v.set===k,stay:k==='custom',pick:()=>change(()=>{v.set=k;})()})),
  ...(v.set==='custom'?['Your columns',h('div',{class:'pl-columns'},CHOOSE.filter(([k])=>k!=='@xfp'||expectedBook()).map(([k,t])=>h('label',null,h('input',{type:'checkbox',checked:v.custom.includes(k),on:{change:e=>{const on=new Set(v.custom);if(e.target.checked)on.add(k);else on.delete(k);v.custom=CHOOSE.map(x=>x[0]).filter(x=>on.has(x));kept.own.set('players.columns',v.custom);change(()=>{})();}}}),t)))]:[])]});
 const nameField=(id,label,save)=>{const box=h('input',{id,class:'field',type:'text',maxlength:'40',autocomplete:'off'}),said=h('span',{role:'alert',class:'cap'});const go=()=>{const name=box.value.trim();if(!name){said.textContent='Type a name first.';box.focus();return;}said.textContent=save(name)??'';};
  return h('div',{class:'pl-name'},h('label',{class:'fo-field',for:id},label,box),Button({label:'Save',variant:'sm',onClick:go}),said);};
 const useView=x=>{const rules=model.readRules(x.rules)??{};v.set=model.COLUMN_SETS.some(s=>s[0]===x.set)?x.set:'balanced';if(Array.isArray(x.custom))v.custom=CHOOSE.map(c=>c[0]).filter(k=>x.custom.includes(k));v.period=periods.some(p=>p[0]===x.period)?x.period:'regular';index=model.periodIndex(now,book,period());DEF.weeks[0]=stripWords(index);
  v.sort=x.sort&&typeof x.sort.key==='string'&&(VALUE[x.sort.key]||x.sort.key==='change'||XFP_KEYS.includes(x.sort.key)||/^[sn]:/.test(x.sort.key))?{key:x.sort.key,dir:x.sort.dir==='asc'?'asc':'desc'}:{key:'points',dir:'desc'};Object.assign(v.filters,model.NO_FILTERS,rules,{pos:model.readPosition(x.pos)});query.value='';matchPreset();v.shown=PAGE_SIZE;v.view=x.name??null;refresh();if(editing)drawFilters();};
 const viewMenu=Menu({label:'Saved view',value:'',items:()=>[{text:'Standard',note:'Balanced columns, every player',on:v.view===null&&plain(),pick:()=>useView({})},...kept.views().map(x=>({text:x.name,on:v.view===x.name,pick:()=>useView(x)})),
  ...(v.view?[{text:'Delete “'+v.view+'”',pick:()=>{kept.own.set('players.views',kept.views().filter(x=>x.name!==v.view));v.view=null;mark();}}]:[]),'Save this view',
  nameField('players-view-name','Name',name=>{if(name==='Standard')return 'Choose another name.';kept.own.set('players.views',[...kept.views().filter(x=>x.name!==name),{name,rules:model.rulesOf(v.filters),pos:v.filters.pos,set:v.set,custom:v.custom,period:v.period,sort:v.sort}]);v.view=name;mark();viewMenu.close();})]});
 const fileRows=rows=>[['UPS Players',period()[1]],['List updated '+snapshotDateLabel(now.snapshotDate),model.chipsOf(v.filters,moneyExact).map(c=>c.text).join(' · ')],['A blank is nothing recorded, never a zero. Salaries are in dollars.'],[],
  ['MFL player ID','Player','Position','NFL team',...columns.slice(2).filter(c=>c.key!=='name').flatMap(c=>c.files?c.files.map(f=>f[0]):[c.name??[c.label,c.sub].filter(Boolean).join(', ')])],
  ...rows.map(p=>[p.id,playerName(p),p.pos??'',p.team??'',...columns.slice(2).filter(c=>c.key!=='name').flatMap(c=>(c.files?c.files.map(f=>f[1](p)):[/Rank$/.test(c.key)?model.rankLabel(index,p,c.key):(c.csv??c.value??VALUE[c.key])?.(p)]).map(x=>typeof x==='number'?Math.round(x*100)/100:x??''))])];
 const save=(rows,part)=>saveFile('ups-players-'+part+'-'+now.snapshotDate+'.csv',csvText(fileRows(rows)));
 const exportMenu=Menu({label:'Export',items:()=>[{text:'Every player in this list',note:list.length.toLocaleString('en-US')+(list.length===1?' row':' rows')+' · CSV',pick:()=>save(list,'list')},{text:'Only the rows shown',note:Math.min(v.shown,list.length).toLocaleString('en-US')+' rows · CSV',pick:()=>save(list.slice(0,v.shown),'shown')}]});
 const howId=uid('pl-how'),how=h('details',{class:'player-how',id:howId},h('summary',null,'How ranks and games work'),
  Note(now.basis==='everyone'?'G counts weeks with a score. Every week MFL scored a player counts, whoever had him that week. A week with no score stays blank.':'G counts weeks with a score. For a player on a UPS roster, only weeks on an active roster count, so weeks as a free agent, on the taxi squad or on injured reserve have none and his total can be lower than his full season.'),
  freeAgentScores(now)?Note(freeAgentScores(now)+(now.basis==='everyone'?'':' Those extra weeks don’t change anyone’s rank, so most free agents show none.')):null,
  Note('Last 4 G is the average of his last four scored games. Last 4 NFL weeks is its own column in Recent Form: only games in those four weeks. Change in PPG sets the last four weeks of the period against every earlier week of that season, never the same week twice. It takes two games lately and three before, and a small sample is said: only two lately, or fewer than seven before. Filters never change a rank.'),
  Note('A free agent isn’t always someone you can add. MFL’s own rules decide, and only Market’s answer says Bid or Add.'),Note([SavedLine('Your watchlist, presets, views and columns stay in this browser.',u=>u.kind==='watchlist'),' Compare picks last for this visit.']));
 const howWords=h('span',null,'How ranks and games work');
 const howLink=h('button',{type:'button',class:'ulink pl-how-link',on:{click:()=>{how.open=true;how.scrollIntoView({block:'center'});how.querySelector('summary').focus();}}},h('span',{class:'pl-q','aria-hidden':'true'},'?'),howWords,h('span',{'aria-hidden':'true'},' ›'));
 // ---------- the filter panel ----------
 const filterButton=Button({label:'Filters',onClick:()=>showFilters(!editing)});filterButton.setAttribute('aria-expanded','false');filterButton.classList.add('pl-filter-button');
 function showFilters(on){editing=on;panel.hidden=!on;filterButton.setAttribute('aria-expanded',String(on));if(on){drawFilters();panel.querySelector('select,input')?.focus();}}
 function drawFilters(){
  const f=v.filters,set=(k,x)=>{f[k]=x;matchPreset();change(()=>{})();};
  const pick=(label,key,options)=>{const id='players-f-'+key;return h('label',{class:'fo-field',for:id},label,h('select',{id,class:'field',on:{change:e=>set(key,e.target.value)}},options.map(([x,t])=>h('option',{value:x,selected:x===f[key]},t))));};
  const whole=(label,key,step='1')=>{const id='players-f-'+key;return h('label',{class:'fo-field',for:id},label,h('input',{id,class:'field pl-num',type:'number',inputmode:'numeric',min:'0',step,value:f[key]===null?'':String(f[key]),on:{change:e=>{const n=e.target.value===''?null:Number(e.target.value);if(n!==null&&(!Number.isInteger(n)||n<0)){e.target.value=f[key]??'';return;}set(key,n);}}}));};
  panel.replaceChildren(h('div',{class:'fo-controls'},pick('UPS franchise','team',[['all','All franchises'],...SIM_FRANCHISES.map(t=>[t.id,t.name])]),pick('UPS roster','roster',model.ROSTER_CHOICES),pick('Contract','contract',model.CONTRACT_CHOICES),pick('Injury','injury',model.INJURY_CHOICES),pick('NFL team','nfl',model.NFL_CHOICES),pick('MFL score','score',model.SCORE_CHOICES),
    ...(canAskAges()?[whole('Youngest age','ageMin'),whole('Oldest age','ageMax')]:[]),whole('Lowest salary','salaryMin'),whole('Highest salary','salaryMax')),
   h('div',{class:'fo-controls'},nameField('players-preset-name','Save these filters as your own preset',name=>{if(PRESETS.some(p=>p[1]===name||p[0]===name))return 'Choose another name.';kept.own.set('players.presets',[...kept.presets().filter(p=>p.name!==name),{name,rules:model.rulesOf(f)}]);v.preset=name;drawPresets();refresh();return 'Saved.';}),PhotosOption(refresh),Button({label:'Done',onClick:()=>{showFilters(false);filterButton.focus();}})));
 }
 const reset=Button({label:'Reset',onClick:()=>{query.value='';useView({});}});
 // On a phone the period, columns, saved view, export and the small print wait behind one button, so the players start near the top of the screen.
 const optionsButton=Button({label:'View options',onClick:()=>{const on=root.classList.toggle('is-open');optionsButton.setAttribute('aria-expanded',String(on));}});optionsButton.setAttribute('aria-expanded','false');optionsButton.classList.add('pl-options-button');
 drawPresets();if(period()[0]!==v.period)v.period='regular';refresh();
 addEventListener('resize',function fit(){if(!alive())return removeEventListener('resize',fit);showCue();});
 root.append(presetBar,position,h('div',{class:'pl-bar'},h('span',{class:'pl-search'},icon('search'),query),chips,filterButton,optionsButton,periodMenu.node,columnMenu.node,viewMenu.node,reset,h('div',{class:'pl-bar-end'},exportMenu.node,howLink)),panel,leaders,context,rules,result,cue,below,h('div',{class:'pl-foot'},count,h('p',{class:'muted cap'},'Last 4 G = last four games played; “Last 4 NFL weeks” is its own column in Recent Form')),more,tray,how);
 return [root];
}
export const playersStamp=snapshot=>{const i=playerIndex(snapshot);return (i.injuriesDate?'Rosters and injuries ':'Rosters ')+snapshotDateLabel(i.snapshotDate)+' · '+scoresLine(i,'scores',snapshot);};
