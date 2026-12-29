// Points against, Schedule and Pace: one row for each NFL team. Everything here says what has happened. Nothing calls a game easy or hard.
import {followState} from '../../core/view_state.js';
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {PlayerButton} from '../player/parts.js';
import {openPlayerProfile} from '../player/profile.js';
import {weeksText} from '../standings/as_of.js';
import {AGAINST_PERIODS,againstWeeks,pointsAgainst,againstGames,scheduleFor,paceRows} from '../../data/statistics_model.js';
import {FULL_POSITIONS,POSITION_NAMES,none,note,ranked,pick,seasonPick,positionPick,boxSource,archiveSource,notHere} from './parts.js';
import {halfUpText} from '../../data/half_up.js';
const view={season:null,kind:'regular',pos:'all',team:null,ahead:'QB',paceSeason:null,paceKind:'regular'},sorts=followState('statistics:team-order',new Map());followState('statistics:teams',view);
const one=v=>v===null||v===undefined?null:halfUpText(v);
const IDP=['DL','LB','DB'];
/** A table that keeps its order while the owner changes season, weeks or position. */
function Teams({name,first,narrow=false,...table}){
 const kept=sorts.get(name),sort=kept&&table.columns.some(c=>c.key===kept.key)?kept:first;
 return DataTable({...table,sort,onSort:s=>sorts.set(name,s),tableClass:'st-ledger st-teams'+(narrow?' is-narrow':'')});
}
const teamColumn={key:'team',label:'NFL team',id0:true,sortable:true,render:r=>h('b',null,r.team)};
const weeksOf=(book,season,kind)=>{const w=againstWeeks(book,season,kind);return w?weeksText(w.from,w.to):'not played yet';};
const periods=(book,season,only)=>AGAINST_PERIODS.filter(([k])=>(!only||only.includes(k))&&againstWeeks(book,season,k)).map(([k,t])=>[k,t+' · '+weeksOf(book,season,k)]);

/** One team's games: what it gave up to the position each week and who scored it. */
function Games({book,index,snapshot,redraw}){
 const open=(p,opener)=>openPlayerProfile(p.id,opener,{snapshot}),off=IDP.includes(view.pos),weeks=againstWeeks(book,book.season,view.kind),rows=againstGames(book,index,view.team,view.pos).filter(g=>g.week>=weeks.from&&g.week<=weeks.to);
 return h('section',{class:'st-games','aria-label':view.team+' game by game'},h('div',{class:'st-bar'},h('h2',{class:'dr-h',id:'stats-games',tabindex:'-1'},view.team+' against '+POSITION_NAMES[view.pos]+', game by game'),h('button',{type:'button',class:'ubtn sm',on:{click:()=>{const was=view.team;view.team=null;redraw('stats-team-'+was);}}},'Close')),
  DataTable({caption:view.team+' against '+POSITION_NAMES[view.pos]+', game by game',tableClass:'dt-text dr-wide st-gamelist',rows,columns:[{key:'week',label:'Week',num:true},{key:'opponent',label:off?'Against':'Opponent',id0:true,render:g=>(g.home?'vs ':'at ')+g.opponent},{key:'total',label:'Given up',num:true,render:g=>one(g.total)},
   {key:'players',label:'Who scored',render:g=>h('span',{class:'st-scored'},g.players.filter(x=>x.points!==0).map(x=>h('span',null,PlayerButton({...x.p,bye:null,injury:null,team:null,noTeam:false},open),' ',h('b',null,one(x.points)))))}]}));
}
export function PointsAgainst({book,index,snapshot,redraw}){
 if(!book)return notHere('Points against');
 view.season??=book.season;if(!againstWeeks(book,view.season,view.kind))view.kind='regular';
 const rows=pointsAgainst(book,view.season,view.kind),all=view.pos==='all',shown=all?FULL_POSITIONS:[view.pos],recent=!all&&view.season===book.season&&view.kind!=='last4'?new Map((pointsAgainst(book,view.season,'last4')??[]).map(r=>[r.team,r.by[view.pos]])):null;
 const cell=pos=>({key:pos,label:all?pos:'Per game',num:true,sortable:true,sortValue:r=>r.by[pos].perGame,render:r=>ranked(one(r.by[pos].perGame),r.by[pos].rank)});
 if(all||view.season!==book.season)view.team=null;
 const pickTeam={...teamColumn,render:r=>h('button',{type:'button',class:'ubtn fo-player',id:'stats-team-'+r.team,'aria-label':r.team+', game by game',on:{click:()=>{view.team=r.team;redraw('stats-games');}}},r.team)};
 const columns=all?[teamColumn,...shown.map(cell),{key:'games',label:'G',num:true,sortable:true}]
  :[view.season===book.season?pickTeam:teamColumn,cell(view.pos),{key:'total',label:'Total',num:true,sortable:true,sortValue:r=>r.by[view.pos].total,render:r=>one(r.by[view.pos].total)},{key:'games',label:'G',num:true,sortable:true},
   ...(recent?.size?[{key:'recent',label:'Last 4 weeks',num:true,sortable:true,sortValue:r=>recent.get(r.team).perGame,render:r=>ranked(one(recent.get(r.team).perGame),recent.get(r.team).rank)}]:[])];
 return [h('div',{class:'st-bar'},positionPick(view.pos,v=>{view.pos=v;redraw();},{all:true})),
  h('div',{class:'fo-controls st-controls'},seasonPick(book,view.season,v=>{view.season=v;redraw('stats-season');}),pick('stats-against-weeks','Weeks',periods(book,view.season),view.kind,v=>{view.kind=v;redraw('stats-against-weeks');})),
  h('h2',{class:'dr-h'},all?'UPS points allowed per game':'UPS points allowed per game to '+POSITION_NAMES[view.pos]),
  Teams({name:all?'against':'against-one',narrow:!all,caption:'UPS points allowed per game, '+view.season+', '+weeksOf(book,view.season,view.kind),columns,rows,first:{key:all?'QB':view.pos,dir:'desc'},mineKey:r=>r.team===view.team}),
  view.team?Games({book,index,snapshot,redraw}):!all&&view.season===book.season?note('Choose a team to see its games one by one and who scored.'):null,
  note('All UPS points scored against each team by the position, divided by the games it played. #1 gave up the most.',!all&&!IDP.includes(view.pos)?null:' For DL, LB and DB, this is what an offense gave up to the defenders it faced.'),
  note('This is what happened, not a forecast. It isn’t adjusted for who each team played. A player’s points count against the team faced that day.'),
  note('UPS points from MFL. ',boxSource(book),view.season===book.season?null:' '+archiveSource(book)+' Each season uses its own scoring rules.')].filter(Boolean);
}

export function Schedule({book,index,snapshot,franchiseId,redraw}){
 if(!book)return notHere('Schedules');
 const s=scheduleFor(book,view.ahead,index.through),mine=new Map(),open=(p,opener)=>openPlayerProfile(p.id,opener,{snapshot});
 for(const p of index.players)if(p.franchiseId===franchiseId&&p.pos===view.ahead&&p.team)mine.set(p.team,[...(mine.get(p.team)??[]),p]);
 const where=g=>(g.home?'vs ':'at ')+g.opponent,game=(r,w)=>r.games[w],bye=()=>none('Bye');
 const ahead=w=>({key:'w'+w,label:'Week '+w,num:true,sortable:true,sortValue:r=>game(r,w)?.allows?.perGame??null,render:r=>{const g=game(r,w);return !g?bye():h('span',{class:'st-game'},h('span',null,where(g)),g.allows?h('small',null,one(g.allows.perGame)+' · ',h('span',{class:'sr-only'},'rank '),'#'+g.allows.rank.rank):null);}});
 const past=w=>({key:'p'+w,label:'W'+w,num:true,sortable:true,sortValue:r=>game(r,w)?.points??null,render:r=>{const g=game(r,w);return !g?bye():h('span',{class:'st-game'},h('span',null,where(g)),h('small',null,g.done?one(g.points):'Not in yet'));}});
 const rows=[...s.rows].sort((a,b)=>(mine.has(b.team)?1:0)-(mine.has(a.team)?1:0)),who=r=>mine.has(r.team)?h('span',{class:'st-mine'},mine.get(r.team).map(p=>PlayerButton({...p,bye:null,injury:null,team:null},open))):none('–');
 return [h('div',{class:'st-bar'},positionPick(view.ahead,v=>{view.ahead=v;redraw();})),
  h('h2',{class:'dr-h'},'Games left: '+(s.left.length?weeksText(s.left[0],s.left.at(-1)):'none')),
  s.left.length?Teams({name:'ahead',narrow:true,caption:'Games left for each NFL team, for '+POSITION_NAMES[view.ahead],rows,mineKey:r=>mine.has(r.team),first:{key:'average',dir:'desc'},
   columns:[teamColumn,...s.left.map(ahead),{key:'average',label:'Opponents’ average',num:true,sortable:true,sortValue:r=>r.ahead.average,render:r=>ranked(one(r.ahead.average),r.ahead.rank)},{key:'mine',label:'Your players',render:who}]}):note('The UPS season is over.'),
  note('Under each opponent: UPS points per game it has allowed to '+POSITION_NAMES[view.ahead]+' in '+weeksText(1,s.through)+', and its rank. #1 has given up the most. The average is for the games left through Week '+book.seasons[book.season].end+'. Your players are listed beside their team.'),
  h('h2',{class:'dr-h'},'Games played'),
  Teams({name:'played',caption:'Games played by each NFL team, for '+POSITION_NAMES[view.ahead],rows,mineKey:r=>mine.has(r.team),first:{key:'team',dir:'asc'},columns:[teamColumn,...s.played.map(past)]}),
  note('Under each opponent: all the UPS points this team’s '+POSITION_NAMES[view.ahead]+' scored that day.'),note('This is what happened, not a forecast. ',boxSource(book))];
}

export function Pace({book,redraw}){
 if(!book)return notHere('Pace figures');
 view.paceSeason??=book.season;const now=view.paceSeason===book.season;if(!now||!againstWeeks(book,view.paceSeason,view.paceKind))view.paceKind='regular';
 const rows=paceRows(book,view.paceSeason,view.paceKind),share=v=>v===null?none('–'):v.toFixed(0)+'%';
 const col=(key,label,sub,value,render)=>({key,label,sub,num:true,sortable:true,sortValue:value,render});
 return [h('div',{class:'fo-controls st-controls'},seasonPick(book,view.paceSeason,v=>{view.paceSeason=v;redraw('stats-pace-season');},{id:'stats-pace-season'}),pick('stats-pace-weeks','Weeks',periods(book,view.paceSeason,now?null:['regular']),view.paceKind,v=>{view.paceKind=v;redraw('stats-pace-weeks');})),
  Teams({name:'pace',narrow:true,caption:'Plays per game for each NFL team, '+view.paceSeason+', '+weeksOf(book,view.paceSeason,view.paceKind),rows,first:{key:'run',dir:'desc'},columns:[teamColumn,col('run','Plays run','per game',r=>r.run.plays,r=>ranked(one(r.run.plays),r.runRank)),col('pass','Passes','of its plays',r=>r.run.passShare,r=>share(r.run.passShare)),
   col('faced','Plays faced','a game',r=>r.faced.plays,r=>ranked(one(r.faced.plays),r.facedRank)),col('facedPass','Passes','of plays faced',r=>r.faced.passShare,r=>share(r.faced.passShare)),col('opponents','Opponents run','per game',r=>r.opponents,r=>ranked(one(r.opponents),r.opponentsRank)),{key:'games',label:'G',num:true,sortable:true,sortValue:r=>r.run.games,render:r=>String(r.run.games)}]}),
  note('Plays are runs and passes, sacks included. Kneel-downs, spikes and kicks are left out. #1 has the most plays. Opponents run is the average for the teams on its schedule in these weeks.'),
  note('Data: nflverse play-by-play (CC BY 4.0). ',boxSource(book).split('. ').slice(1).join('. '))];
}
