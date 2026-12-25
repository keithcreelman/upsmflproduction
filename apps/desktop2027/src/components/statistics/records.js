// Records, as approved: the highest single games and regular seasons in the scores that are loaded, credited to whoever ran the team THEN, with rostered and
// started weeks kept apart. Owner names stay off this build; the team name that year is shown, and whether that owner is still here.
import {h} from '../../lib/dom.js';
import {TeamName,TeamMark} from '../player/parts.js';
import {plural,snapshotDateLabel} from '../../format/index.js';
import {weeksText} from '../standings/as_of.js';
import {sectionHref} from '../kit/kit.js';
import {SIM_FRANCHISES,franchiseById} from '../../data/sim_franchises.js';
import {indexForWeeks} from '../../data/player_index.js';
import {weekRecords,seasonRecords} from '../../data/statistics_model.js';
import {FULL_POSITIONS,none,note,playerIn} from './parts.js';
import {filters,periodWeeks,periodLabel} from './state.js';
import {choice,sub,fixed,controls,spring,help,about,box,stateWord,noFigure,freshness} from './ui.js';
import {PeriodMenu} from './period.js';
import {Listing} from './listing.js';
import {bestWeeks,teamBests} from './lines.js';
const view={record:'both',scope:'regular',pos:'all',seasons:'since',owner:null,games:{sort:{key:'points',dir:'desc'}},totals:{sort:{key:'points',dir:'desc'}},teams:{sort:{key:'started',dir:'desc'}}},TOP=10,TOTALS=25;
const place=list=>list.map(r=>({...r,place:1+list.filter(x=>x.points>r.points).length}));
const credit=x=>h('span',null,x.now?'Same owner as today’s '+x.now:'An owner no longer in UPS');
const totalsOf=(p,{from,to})=>{let had=0,started=0;p.lineups.forEach((l,i)=>{if(!l?.franchiseId||i+1<from||i+1>to)return;const v=p.allWeeks[i]??0;had+=v;if(l.started)started+=v;});return {had,started};};
export function Records({full:index,book,snapshot,franchiseId,redraw}){
 const season=view.seasons==='season'||!book;if(!periodWeeks(index,filters.period)||filters.period.kind==='games')filters.period={kind:'regular'};
 const positions=view.pos==='all'?FULL_POSITIONS:[view.pos],who=playerIn(snapshot,index),again=key=>v=>{view[key]=v;redraw('stats-record-'+key);},playoffs=!season&&view.scope==='playoffs';
 const span=periodWeeks(index,filters.period),part=season?indexForWeeks(index,span.from,span.to):index,pool=part.players.filter(p=>positions.includes(p.pos));
 const now=id=>({franchiseId:id,team:franchiseById(id).name,now:franchiseById(id).name});
 const games=place(season?bestWeeks(pool.map(p=>({...p,finishes:p.finishes.filter(f=>f.points!==null)})),TOTALS).map(r=>({season:index.season,week:r.week,id:r.p.id,name:r.p.name,pos:r.p.pos,points:r.points,held:r.line?.franchiseId?{...now(r.line.franchiseId),started:r.line.started}:null})):weekRecords(book,index,{positions,playoffs}));
 const totals=place(season?pool.filter(p=>p.points!==null).sort((a,b)=>b.points-a.points).slice(0,TOTALS).map(p=>{const by=new Map();p.lineups.forEach((l,i)=>{if(!l?.franchiseId||i+1<span.from||i+1>span.to)return;const v=by.get(l.franchiseId)??{weeks:0,starts:0};by.set(l.franchiseId,{weeks:v.weeks+1,starts:v.starts+(l.started?1:0)});});
  return {season:index.season,id:p.id,name:p.name,pos:p.pos,points:p.points,games:p.games,held:[...by].map(([id,v])=>({...now(id),...v}))};}):seasonRecords(book,index,{positions}));
 const place_={key:'place',label:'#',num:true},points={key:'points',label:'UPS pts',num:true,value:r=>r.points,render:r=>h('b',null,r.points.toFixed(1))},name={key:'who',label:'Player',id0:true,value:r=>r.name??'',render:who},mine=r=>r.season===index.season&&[r.held].flat().some(x=>x?.franchiseId===franchiseId);
 const when=season?periodLabel(index,filters.period):(playoffs?'UPS playoffs':'regular season')+', '+book.first+'–'+book.season;
 const gameBox=box('Highest single-game scores',sub(when),Listing({caption:'Highest single-game scores, '+when,rows:games,place:view.games,mine,page:TOP,noun:'scores',columns:[place_,points,name,{key:'when',label:'Season · week',value:r=>r.season*100+r.week,render:r=>r.season+' · Wk '+r.week},
  {key:'use',label:'That week in UPS',edge:true,render:r=>r.held?r.held.started?'Started':'On the bench':none('Not on an active UPS roster')},{key:'team',label:'Franchise name that year',value:r=>r.held?.team??null,render:r=>r.held?.team??noFigure('No UPS team')},{key:'owner',label:'Owner credited (at the time)',render:r=>r.held?credit(r.held):noFigure('No UPS team')}]}));
 const points2=(r,key)=>{const p=r.season===index.season?index.byId.get(r.id):null,v=p?totalsOf(p,season?span:{from:1,to:index.regularThrough})[key]:null,n=r.held.reduce((a,x)=>a+x[key==='had'?'weeks':'starts'],0),words=plural(n,key==='had'?'week':'start');return v===null?h('span',{class:'muted'},'Not stored · '+words):h('span',null,v.toFixed(1),' ',h('small',{class:'muted'},words));};
 const seasonBox=box('Highest '+(season&&filters.period.kind!=='regular'?'':'regular-season ')+'totals',sub((season?periodLabel(index,filters.period):book.first+'–'+book.season)+' · while rostered and while started are separate'),Listing({caption:'Highest totals, '+when,rows:totals,place:view.totals,mine,page:TOP,noun:'seasons',columns:[place_,points,name,{key:'season',label:'Season',value:r=>r.season,render:r=>r.season+(r.season===index.season&&!season?' so far':'')},{key:'games',label:'G',sub:'MFL wks',num:true,value:r=>r.games,render:r=>String(r.games)},
  {key:'had',label:'While rostered',num:true,edge:true,render:r=>r.held.length?points2(r,'had'):none('Never')},{key:'started',label:'While started',num:true,render:r=>r.held.length?points2(r,'started'):none('Never')},
  {key:'teams',label:'Franchise name(s) that year',edge:true,render:r=>r.held.length?r.held.map(x=>x.team).join(' → '):none('Not on an active UPS roster')},{key:'owner',label:'Owner(s) credited',render:r=>r.held.length?h('span',{class:'st-answers'},r.held.map(credit)):noFigure('No UPS team')}]}),
  about('While rostered and started: from MFL weekly results (starter or bench that week). For seasons before '+index.season+' this copy has the weeks and not the points','Two names with an arrow: he was on more than one team that season'));
 const bests=season?box('Each team’s best week from a player',Listing({caption:'Each team’s best started and unstarted week',rows:teamBests(pool,SIM_FRANCHISES.map(f=>f.id)),place:view.teams,page:SIM_FRANCHISES.length,mine:r=>r.franchiseId===franchiseId,noun:'teams',columns:[{key:'team',label:'Team',id0:true,value:r=>franchiseById(r.franchiseId).name,render:r=>TeamName(r.franchiseId)},...[['started','Best starter'],['benched','Best on the bench']].map(([k,label])=>({key:k,label,value:r=>r[k]?.points??null,render:r=>r[k]?h('span',{class:'dr-from'},h('span',null,r[k].p.name+' · '+r[k].points.toFixed(1)),h('small',{class:'muted'},'Wk '+r[k].week)):none()}))]})):null;
 const post=index.through>index.regularThrough,state=(kind,text)=>stateWord(kind,text),cover=box('Coverage behind these records',h('dl',{class:'st-facts'},[
  ...(book?[['2010',[state('stored','Not loaded'),' its saved scores leave most players out']],[book.first+'–'+(book.season-1)+' regular seasons',[state('shown','Complete'),' the league’s saved MFL scores, copied '+snapshotDateLabel(book.read.archive.slice(0,10))]]]:[]),
  [index.season+' regular season ('+weeksText(1,index.regularThrough)+')',[state('shown','Complete'),' with the score changes MFL has made since']],...(book?[['UPS playoff weeks, '+book.first+'–'+(book.season-1),[state('partly'),' until they are checked season by season']]]:[]),
  [index.season+' UPS playoffs',post?[state('partly','In progress'),' '+weeksText(index.regularThrough+1,index.through)+' so far']:[state('na'),' not started']],['Ownership register',[state('na','Names withheld'),' credit follows the register; owner names aren’t in this build']]].map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,v)))),
  h('p',{class:'st-boxnote'},'With seasons missing, these are the highest loaded scores, not all-time records. Team and owner records are in ',h('a',{class:'ulink',href:sectionHref('league','History')+'/records'},'League › History'),'.'));
 return [controls(choice('stats-record-record','Record',[['both','Single games · Seasons'],['games','Single games'],['totals','Seasons']],view.record,again('record')),
   season?PeriodMenu({index,book:null,change:redraw,byWeek:false}):choice('stats-record-scope','Scope',[['regular','Regular season'],['playoffs','UPS playoffs']],view.scope,again('scope')),
   choice('stats-record-pos','Positions',[['all','All nine'],...FULL_POSITIONS.map(p=>[p,p])],view.pos,again('pos')),book?choice('stats-record-seasons','Seasons',[['since',book.first+'–'+book.season+' (loaded)'],['season',index.season+' only']],season?'season':view.seasons,again('seasons')):null,fixed('Credit','Owner at the time'),spring(),h('a',{class:'ubtn sm',href:sectionHref('league','History')+'/reports-library'},'Also in the Reports Library →')),
  about('Player records in UPS points under each season’s own scoring rules','Credit goes to the owner responsible at the time, with the franchise name used that year','Owner names aren’t shown in this build',help('Coverage and evidence',[['What is counted','Every week MFL scored a player, whoever had him. The regular season was 13 weeks through 2020 and has been 14 since.'],['Who is credited','The team that had him that week, under the name it used that season, and the owner who ran it then. Weeks on injured reserve or the taxi squad aren’t credited.'],['Former name under review','Two earlier team names aren’t shown while they are reviewed. The record still belongs to that owner.']])),
  view.record==='totals'?null:gameBox,playoffs||view.record==='games'?playoffs&&view.record!=='games'?note('Totals are kept for regular seasons only.'):null:seasonBox,bests,h('div',{class:'st-cols is-even'},book?Career():null,cover),freshness(index,book)].filter(Boolean);
 /** One owner's history, named by today's team. The person stays with their seasons, not with the franchise. */
 function Career(){
  const id=view.owner??franchiseId,seasons=Object.keys(book.teams).map(Number).sort((a,b)=>a-b),own=seasons.flatMap(y=>Object.entries(book.teams[y]).filter(([,[,today]])=>today===id).map(([f,[team]])=>({y,f,team})));
  const names=[];for(const r of own){const last=names.at(-1);if(last?.team===r.team)last.to=r.y;else names.push({team:r.team,from:r.y,to:r.y});}
  const best=weekRecords(book,index,{positions:FULL_POSITIONS}).filter(r=>r.held?.now===franchiseById(id).name),years=seasonRecords(book,index,{positions:FULL_POSITIONS}).filter(r=>r.held.some(x=>x.now===franchiseById(id).name)),range=r=>r.from===r.to?String(r.from):r.from+'–'+r.to;
  return box('Owner career',sub('how one owner’s history reads'),h('div',{class:'st-line'},choice('stats-record-owner','Owner of today’s',SIM_FRANCHISES.map(f=>[f.id,f.name]),id,again('owner'))),h('dl',{class:'st-facts'},[['Owner',[TeamMark({franchiseId:id}),' ',stateWord('na','Name not shown in this build')]],['Franchise names used since '+book.first,names.map(n=>n.team+' ('+range(n)+')').join(' · ')||'None recorded'],['Seasons as owner since '+book.first,plural(new Set(own.map(r=>r.y)).size,'season')],
   ['Records above credited to this owner',plural(best.length,'single game')+' and '+plural(years.length,'season')+' in the loaded regular-season lists, all positions'],['Regular-season record and titles',h('a',{class:'ulink',href:sectionHref('league','History')+'/owner-careers'},'League › Owner careers')]].map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,v)))),
   h('p',{class:'st-boxnote'},'A former owner’s history stays with that owner, separate from later owners of the same franchise.'));
 }
}
