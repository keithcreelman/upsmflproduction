// The matchup views: one score per franchise, one card per opponent, then both lineups slot by slot. Recorded results only.
import {h} from '../../lib/dom.js';
import {Identity} from '../identity/identity.js';
import {DataTable} from '../table/table.js';
import {FranchiseCell,PositionChip} from '../cell/cell.js';
import {PlayerButton,projectedTotal,totalText,projectedNote} from '../player/parts.js';
import {openPlayerProfile} from '../player/profile.js';
import {playerIndex} from '../../data/player_index.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {record,EN_DASH,timeLabel} from '../../format/index.js';
import {has,otherTeam,pointsOf,resultOf,allGames,isFinal,weekName,lineupsOf,seasonRows,bracketGame,pathOf,stakes,arrangeStarters,meetings,rankLabel,SLOT_GROUPS,fname,liveTeam,weekState,isPostseason} from '../league/season_model.js';
const score=n=>n==null?EN_DASH:n.toFixed(1);
const WORD={W:'Won',L:'Lost',T:'Tied'},CHIP={W:'W',L:'L',T:'T'};
const margin=(g,id)=>Math.abs(Math.round((pointsOf(g,id)-pointsOf(g,otherTeam(g,id)))*10)/10).toFixed(1);
export const resultChip=r=>r?h('span',{class:'gd-chip gd-'+r.toLowerCase(),'aria-label':WORD[r]},CHIP[r]):null;
export const gamesIn=(s,week)=>allGames(s).filter(g=>g.week===week);
export const seedLabel=(rows,id)=>rows.find(r=>r.franchiseId===id)?.seed??null;
const says=(g,id)=>resultOf(g,id)==='T'?fname(id)+' tied':fname(id)+(resultOf(g,id)==='W'?' won by ':' lost by ')+margin(g,id);

/** Everything one franchise's week needs: its games in a steady order, its score, and whether it had a bye. */
export function teamWeek(snapshot,id,week){
 const games=gamesIn(snapshot,week).filter(g=>has(g,id)),line=lineupsOf(snapshot,week).find(r=>r.franchiseId===id)??null,final=isFinal(snapshot,week);
 return {week,final,games,lineup:line,points:final?line?.points??(games.length?pointsOf(games[0],id):null):null,
  record:['W','L','T'].map(x=>games.filter(g=>resultOf(g,id)===x).length),bye:!games.length&&week>snapshot.throughWeek&&Boolean(pathOf(snapshot,id))&&week===snapshot.throughWeek+1};
}
const STATE={final:'final',on:'in progress',open:'not played yet'};
function weekLine(snapshot,week){return 'Week '+week+' · '+weekName(snapshot,week)+' · '+STATE[weekState(snapshot,week)];}
/** The score, or where the week stands in words: never a big dash, and never a zero for a team that hasn't started. */
const waiting=t=>!t?'Not played yet':t.started?'Score not available':'Not started';
function big(snapshot,week,id,points){
 const live=liveTeam(snapshot,week,id),n=points??(live?.started?live.points:null);
 return n!=null?h('span',{class:'gd-points'},score(n)):h('span',{class:'gd-waiting'},isFinal(snapshot,week)?'No score':waiting(live));
}
const left=t=>t?[t.playing?t.playing+' playing':null,t.toPlay?t.toPlay+' yet to play':null].filter(Boolean).join(' · '):'';
/** Who is ahead now, only once both teams have a score. */
function standing(snapshot,week,id,o){
 const a=liveTeam(snapshot,week,id),b=liveTeam(snapshot,week,o);if(!a?.started||!b?.started||a.points==null||b.points==null)return null;
 const by=Math.round((a.points-b.points)*10)/10;return fname(id)+(by===0?' is level':(by>0?' leads by ':' trails by ')+Math.abs(by).toFixed(1));
}
/** A team's projected total for a week still to be played, from the starters MFL has for it. Null when either isn't known. It never stands in for a score. */
export function projectedFor(snapshot,week,id){
 const index=playerIndex(snapshot),line=snapshot.liveLineups?.week===week?snapshot.liveLineups.rows.find(r=>r.franchiseId===id):null;
 if(!line||index.projections?.week!==week||isFinal(snapshot,week))return null;
 const sum=projectedTotal(line.starters.map(x=>index.byId.get(x)??null));return sum.total===null?null:sum;
}
const projectedLine=(snapshot,week,id)=>{const t=projectedFor(snapshot,week,id);return t?h('span',{class:'gd-projected'},'Projected ',h('b',null,totalText(t))):null;};
export const projectedWhen=(snapshot,week,ids)=>ids.some(id=>projectedFor(snapshot,week,id))?projectedNote(playerIndex(snapshot)):null;
export function WeekPicker(snapshot,week,last,onWeek){
 const step=(n,label)=>h('button',{type:'button',class:'ubtn sm',id:'gd-week-'+(n<0?'back':'next'),disabled:week+n<1||week+n>last,'aria-label':label,on:{click:()=>onWeek(week+n,'gd-week-'+(n<0?'back':'next'))}},n<0?'‹':'›');
 return h('div',{class:'gd-weekbar'},step(-1,'Previous week'),h('label',{for:'gd-week',class:'sr-only'},'Week'),
  h('select',{id:'gd-week',class:'field',on:{change:e=>onWeek(Number(e.target.value),'gd-week')}},Array.from({length:last},(_,i)=>h('option',{value:i+1,selected:week===i+1},'Week '+(i+1)+(isPostseason(snapshot,i+1)?' · '+weekName(snapshot,i+1):'')+(isFinal(snapshot,i+1)?'':' · '+STATE[weekState(snapshot,i+1)])))),step(1,'Next week'));
}
export function ScoreBand(snapshot,id,mine,selected,onOpponent){
 const {week,games,final}=mine,[w,l,t]=mine.record,rows=seasonRows(snapshot);
 const card=(g,i)=>{
  const o=otherTeam(g,id),found=bracketGame(snapshot,week,id,o),pressed=games.length>1&&o===selected;
  const body=[h('span',{class:'gd-game-no'},games.length>1?'Game '+(i+1)+' of '+games.length:found?found.side.name+' · '+found.name:'Your game'),
   h('span',{class:'gd-vs'},Identity({franchise:franchiseById(o),slot:'tableCell'}),h('b',null,'vs '+fname(o))),
   big(snapshot,week,o,final?pointsOf(g,o):null),projectedLine(snapshot,week,o),
   final?h('span',{class:'gd-margin'},resultChip(resultOf(g,id)),' ',says(g,id)):standing(snapshot,week,id,o)?h('span',{class:'gd-margin'},standing(snapshot,week,id,o)):null,
   left(liveTeam(snapshot,week,o))?h('span',{class:'muted cap'},left(liveTeam(snapshot,week,o))):null];
  // More than one opponent this week: each card picks whose lineup is shown beside yours.
  return games.length>1?h('button',{type:'button',class:'gd-card',id:'gd-opponent-'+o,'aria-pressed':String(pressed),on:{click:()=>onOpponent(o,'gd-opponent-'+o)}},body):h('div',{class:'gd-card'},body);
 };
 const seed=seedLabel(rows,id);
 return h('div',{class:'gd-band',role:'group','aria-label':'Week '+week+' scores'},
  h('div',{class:'gd-card gd-you'},h('span',{class:'gd-game-no'},weekLine(snapshot,week)),h('span',{class:'gd-vs'},Identity({franchise:franchiseById(id),slot:'tableCell'}),h('b',null,fname(id))),
   mine.points==null&&!games.length?null:big(snapshot,week,id,mine.points),projectedLine(snapshot,week,id),
   mine.bye||final?h('span',{class:'gd-margin'},mine.bye?'Round 1 bye':games.length?record(w,l,t)+' this week':'No game this week'):null,left(liveTeam(snapshot,week,id))?h('span',{class:'muted cap'},left(liveTeam(snapshot,week,id))):null,seed?h('span',{class:'muted cap'},'Seed '+seed):null),
  games.map(card),
  mine.bye?h('div',{class:'gd-card'},h('span',{class:'gd-game-no'},'Round 1'),h('span',{class:'gd-vs'},h('b',null,'Bye')),h('p',{class:'muted'},'Seeds 1 and 2 on each side skip Round 1 and play in Week '+(week+1)+'.')):null);
}
export function Stakes(snapshot,id,games,week){
 const found=games.map(g=>bracketGame(snapshot,week,id,otherTeam(g,id))).find(Boolean);
 return found?h('p',{class:'gd-stake'},h('strong',null,'What’s at stake'),' ',stakes(found)):null;
}
// Today's injury listing is left off: these are past weeks. His NFL team is the current one, shown only for players on a UPS roster now.
export const PlayerCellOf=p=>cell(p);
const cell=p=>p?h('span',{class:'gd-player'},PositionChip(p.pos),p.known?PlayerButton({...p,injury:null,bye:null},(x,opener)=>openPlayerProfile(x.id,opener)):p.name):h('span',{class:'muted'},'Empty');
const named=(snapshot,row)=>{const index=playerIndex(snapshot);return row.players.map(p=>{const who=index.byId.get(p.playerId);return {...(who??{id:p.playerId,name:'MFL player '+p.playerId,pos:null,rawPos:null,team:null}),known:Boolean(who),points:p.points,status:p.status};});};
export const slotCell=r=>h('span',null,r.slot,r.note?h('small',{class:'gd-slot-note'},r.note):null);
/** Both starting lineups side by side; with one lineup it is that lineup alone. */
export function SlotTable(snapshot,mine,theirs){
 const sides=[mine,theirs].filter(Boolean).map(row=>({row,...arrangeStarters(named(snapshot,row).filter(p=>p.status==='starter'))}));
 const rows=sides[0].slots.map((s,i)=>({...s,a:s.player,b:sides[1]?.slots[i].player??null})),extra=Math.max(...sides.map(s=>s.others.length));
 for(let i=0;i<extra;i++)rows.push({key:'o'+i,group:'Other starters',slot:'Starter',note:null,a:sides[0].others[i]??null,b:sides[1]?.others[i]??null});
 const columns=[{key:'slot',label:'Slot',id0:true,render:slotCell},{key:'a',label:fname(mine.franchiseId),render:r=>cell(r.a)},{key:'ap',label:'Scored',num:true,render:r=>score(r.a?.points)},
  ...(theirs?[{key:'b',label:fname(theirs.franchiseId),render:r=>cell(r.b)},{key:'bp',label:'Scored',num:true,render:r=>score(r.b?.points)}]:[])];
 return DataTable({caption:'Week '+mine.week+' starters'+(theirs?', '+fname(mine.franchiseId)+' and '+fname(theirs.franchiseId):''),tableClass:'gd-slots'+(theirs?'':' gd-solo'),columns,rows,
  grouping:{groups:[...SLOT_GROUPS,'Other starters'],key:r=>r.group,collapsed:new Set()},foot:{slot:'Total',a:fname(mine.franchiseId),ap:score(mine.points),b:theirs?fname(theirs.franchiseId):null,bp:theirs?score(theirs.points):null}});
}
export function Bench(snapshot,rows){
 return h('div',{class:'gd-benches'},rows.filter(Boolean).map(row=>{const list=named(snapshot,row).filter(p=>p.status==='nonstarter').sort((a,b)=>(b.points??-Infinity)-(a.points??-Infinity));
  return h('section',null,h('h3',null,'Bench · '+fname(row.franchiseId)),list.length?DataTable({caption:fname(row.franchiseId)+' bench, Week '+row.week,tableClass:'gd-bench-list',rows:list,columns:[{key:'name',label:'Player',render:cell},{key:'points',label:'Scored',num:true,sortable:true,render:p=>score(p.points)}]}):h('p',{class:'muted'},'No bench players recorded.'));}));
}
/** Before a game is played: how the two teams compare on the season, and their earlier meetings. */
export function HeadToHead(snapshot,id,other){
 const rows=seasonRows(snapshot),me=rows.find(r=>r.franchiseId===id),them=rows.find(r=>r.franchiseId===other),past=meetings(snapshot,id,other),prior=snapshot.throughWeek+1;
 const last=t=>score(teamWeek(snapshot,t.franchiseId,prior).points),pct=r=>r.allPlayPct==null?'Not available':(r.allPlayPct*100).toFixed(1)+'%';
 const facts=[['Seed',r=>r.seed??'Not available'],['Record',r=>record(r.wins,r.losses,r.ties)],['Record rank',r=>rankLabel(rows,'recordRank',r)],['All-Play',r=>record(r.allPlayWins,r.allPlayLosses,r.allPlayTies)+' · '+pct(r)],['Points a week, regular season',r=>score(r.perWeek)],
  ...(isFinal(snapshot,prior)&&snapshot.postseason?[['Week '+prior+' score',last]]:[])];
 return h('div',{class:'gd-two'},h('section',null,h('h3',null,'How the teams compare'),DataTable({caption:fname(id)+' and '+fname(other)+' this season',tableClass:'gd-compare',rows:facts.map(([label,get])=>({label,a:get(me),b:get(them)})),columns:[{key:'label',label:snapshot.season+' season',id0:true},{key:'a',label:fname(id),num:true},{key:'b',label:fname(other),num:true}]})),
  h('section',null,h('h3',null,'Earlier meetings this season'),past.length?h('ul',{class:'gd-meet'},past.map(g=>h('li',null,h('span',null,'Week '+g.week),resultChip(resultOf(g,id)),h('span',null,says(g,id)),h('span',{class:'num muted'},score(pointsOf(g,id))+' to '+score(pointsOf(g,other)))))):h('p',{class:'muted'},'These teams have not played each other this season.')));
}
const teamCell=id=>FranchiseCell({franchise:franchiseById(id)});
export function Scoreboard(snapshot,id,week,view,onView){
 const rows=seasonRows(snapshot),games=gamesIn(snapshot,week),final=isFinal(snapshot,week);
 const toggle=h('div',{class:'research-presets',role:'group','aria-label':'Scoreboard view'},['All teams','By game'].map((v,i)=>h('button',{type:'button',class:'ubtn sm',id:'gd-view-'+i,'aria-pressed':String(v===view),on:{click:()=>onView(v,'gd-view-'+i)}},v)));
 const opponents=r=>{const t=teamWeek(snapshot,r.franchiseId,week);return t.games.length?h('ul',{class:'gd-opps'},t.games.map(g=>h('li',null,resultChip(resultOf(g,r.franchiseId)),h('span',null,(final?'':'vs ')+fname(otherTeam(g,r.franchiseId)))))):t.bye?'Bye':'No game';};
 const table=()=>DataTable({caption:'Week '+week+' scoreboard',tableClass:'gd-board',rows:rows.map(r=>({...r,live:liveTeam(snapshot,week,r.franchiseId)})).map(r=>({...r,score:final?teamWeek(snapshot,r.franchiseId,week).points:r.live?.started?r.live.points:null})),mineKey:r=>r.franchiseId===id,columns:[
  {key:'franchiseId',label:'Team',id0:true,render:r=>teamCell(r.franchiseId)},...(rows[0].seed?[{key:'order',label:'Seed',sortable:true,render:r=>r.seed}]:[]),
  {key:'score',label:'Score',num:true,sortable:true,render:r=>r.score==null?h('span',{class:'sr-only'},'No score yet'):score(r.score)},{key:'opponents',label:'This week',render:opponents},
  {key:'status',label:'Status',render:r=>final?'Final':r.live?.started?left(r.live)||'Started':waiting(r.live)},{key:'recordPct',label:'Record',sortable:true,render:r=>record(r.wins,r.losses,r.ties)},{key:'allPlayPct',label:'All-Play',sortable:true,render:r=>record(r.allPlayWins,r.allPlayLosses,r.allPlayTies)}]});
 const cards=()=>h('div',{class:'gd-by-game'},[...games].map(g=>({g,found:bracketGame(snapshot,week,g.franchiseA,g.franchiseB)})).sort((a,b)=>Number(has(b.g,id))-Number(has(a.g,id))).map(({g,found})=>h('section',{class:'gd-game-pair'+(has(g,id)?' gd-mine':''),'aria-label':fname(g.franchiseA)+' and '+fname(g.franchiseB)},
  h('strong',null,found?found.side.name+' · '+found.name:'Week '+week),[g.franchiseA,g.franchiseB].map(t=>h('div',null,teamCell(t),h('span',{class:'num'},resultChip(resultOf(g,t)),' ',final?h('b',null,score(pointsOf(g,t))):liveTeam(snapshot,week,t)?.points!=null?h('b',null,score(liveTeam(snapshot,week,t).points)):h('span',{class:'muted cap'},liveTeam(snapshot,week,t)?waiting(liveTeam(snapshot,week,t)):'')))),final?null:standing(snapshot,week,g.franchiseA,g.franchiseB)?h('small',{class:'muted'},standing(snapshot,week,g.franchiseA,g.franchiseB)):snapshot.liveWeek?.week===week?null:h('small',{class:'muted'},'Not played yet'))));
 return [h('div',{class:'gd-board-tools'},toggle,h('span',{class:'muted cap'},weekLine(snapshot,week)+(snapshot.liveWeek?.week===week&&!final?' · scores read at '+timeLabel(snapshot.liveWeek.readAt):''))),games.length?(view==='By game'?cards():table()):h('p',{class:'muted'},'No games recorded for this week.')];
}
