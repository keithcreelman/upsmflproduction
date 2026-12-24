// The matchup views: one score per franchise, one card per opponent, then both lineups slot by slot. Recorded results only.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {projectedTotal} from '../player/parts.js';
import {playerIndex} from '../../data/player_index.js';
import {record,EN_DASH} from '../../format/index.js';
import {has,otherTeam,pointsOf,resultOf,allGames,isFinal,weekName,lineupsOf,seasonRows,bracketGame,pathOf,stakes,meetings,rankLabel,fname,weekState,isPostseason} from '../league/season_model.js';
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
/** A team's projected total for a week still to be played, from the starters MFL has for it. Null when either isn't known. It never stands in for a score. */
export function projectedFor(snapshot,week,id){
 const index=playerIndex(snapshot),line=snapshot.liveLineups?.week===week?snapshot.liveLineups.rows.find(r=>r.franchiseId===id):null;
 if(!line||index.projections?.week!==week||isFinal(snapshot,week))return null;
 const sum=projectedTotal(line.starters.map(x=>index.byId.get(x)??null));return sum.total===null?null:sum;
}
const STATE={final:'final',on:'in progress',open:'not played yet'};
/** started: this week's games have begun, even when no score can be read. */
export function WeekPicker(snapshot,week,last,onWeek,started=false){
 const step=(n,label)=>h('button',{type:'button',class:'ubtn sm',id:'gd-week-'+(n<0?'back':'next'),disabled:week+n<1||week+n>last,'aria-label':label,on:{click:()=>onWeek(week+n,'gd-week-'+(n<0?'back':'next'))}},n<0?'‹':'›');
 return h('div',{class:'gd-weekbar'},step(-1,'Previous week'),h('label',{for:'gd-week',class:'sr-only'},'Week'),
  h('select',{id:'gd-week',class:'field',on:{change:e=>onWeek(Number(e.target.value),'gd-week')}},Array.from({length:last},(_,i)=>h('option',{value:i+1,selected:week===i+1},'Week '+(i+1)+(isPostseason(snapshot,i+1)?' · '+weekName(snapshot,i+1):'')+(isFinal(snapshot,i+1)?'':' · '+STATE[started&&i+1===week?'on':weekState(snapshot,i+1)])))),step(1,'Next week'));
}
export function Stakes(snapshot,id,games,week){
 const found=games.map(g=>bracketGame(snapshot,week,id,otherTeam(g,id))).find(Boolean);
 return found?h('p',{class:'gd-stake'},h('strong',null,'What’s at stake'),' ',stakes(found)):null;
}
/** Before a game is played: how the two teams compare on the season, and their earlier meetings. */
export function HeadToHead(snapshot,id,other,extra=null){
 const rows=seasonRows(snapshot),me=rows.find(r=>r.franchiseId===id),them=rows.find(r=>r.franchiseId===other),past=meetings(snapshot,id,other),prior=snapshot.throughWeek+1;
 const last=t=>score(teamWeek(snapshot,t.franchiseId,prior).points),pct=r=>r.allPlayPct==null?'Not available':(r.allPlayPct*100).toFixed(1)+'%';
 const facts=[...(me.seed||them.seed?[['Seed',r=>r.seed??'Not available']]:[]),['Record',r=>record(r.wins,r.losses,r.ties)],['Record rank',r=>rankLabel(rows,'recordRank',r)],['All-Play',r=>record(r.allPlayWins,r.allPlayLosses,r.allPlayTies)+' · '+pct(r)],['Points a week, regular season',r=>score(r.perWeek)],
  ...(isFinal(snapshot,prior)&&snapshot.postseason?[['Week '+prior+' score',last]]:[])];
 return h('div',{class:'gd-two'},h('section',null,h('h4',null,'This season'),DataTable({caption:fname(id)+' and '+fname(other)+' this season',tableClass:'gd-compare',rows:facts.map(([label,get])=>({label,a:get(me),b:get(them)})),columns:[{key:'label',label:snapshot.season+' season',id0:true},{key:'a',label:fname(id),num:true},{key:'b',label:fname(other),num:true}]})),
  h('section',null,h('h4',null,'Earlier meetings this season'),past.length?h('ul',{class:'gd-meet'},past.map(g=>h('li',null,h('span',null,'Week '+g.week),resultChip(resultOf(g,id)),h('span',null,says(g,id)),h('span',{class:'num muted'},score(pointsOf(g,id))+' to '+score(pointsOf(g,other)))))):h('p',{class:'muted'},'These teams have not played each other this season.'),extra));
}
