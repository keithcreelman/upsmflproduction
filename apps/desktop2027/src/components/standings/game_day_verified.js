// Game Day from the recorded season: the week's score band, both lineups slot by slot, the scoreboard and the brackets.
import {h} from '../../lib/dom.js';
import {TIERS} from '../../core/tier.js';
import {snapshotDateLabel,timeLabel} from '../../format/index.js';
import {weekReadDay} from './as_of.js';
import {LiveLineup} from '../game_day/lineup_live.js';
import {otherTeam,currentWeek,lastWeek,isFinal,lineupsOf,fname} from '../league/season_model.js';
import {Brackets} from '../league/brackets.js';
import {teamWeek,WeekPicker,ScoreBand,Stakes,SlotTable,Bench,HeadToHead,Scoreboard} from '../game_day/matchup.js';
export {currentWeek};
export const GAME_DAY_SECTIONS=Object.freeze(['My Matchups','Lineup','Scoreboard','Playoffs']);
const said=text=>h('p',{class:'muted reading'},text);
/** state: {week, opponent, view}. set(change, focusId) redraws the page with the change. */
export function VerifiedGameDay(snapshot,id,area,state,set){
 const last=lastWeek(snapshot),week=Math.min(Math.max(1,state.week??currentWeek(snapshot)),last),mine=teamWeek(snapshot,id,week);
 const opponents=mine.games.map(g=>otherTeam(g,id)),opponent=opponents.includes(state.opponent)?state.opponent:opponents[0]??null;
 const theirs=opponent?lineupsOf(snapshot,week).find(r=>r.franchiseId===opponent)??null:null;
 const picker=WeekPicker(snapshot,week,last,(w,focus)=>set({week:w,opponent:null},focus));
 const lastPlayed=[...Array(last)].map((_,i)=>last-i).find(w=>lineupsOf(snapshot,w).some(r=>r.franchiseId===id));
 const go=lastPlayed&&lastPlayed!==week?h('button',{type:'button',class:'ubtn',on:{click:()=>set({week:lastPlayed,opponent:null},'gd-week')}},'See your Week '+lastPlayed+' lineup'):null;
 const content=[];
 if(area==='Playoffs')content.push(Brackets(snapshot,id));
 else if(area==='Scoreboard')content.push(picker,...Scoreboard(snapshot,id,week,state.view??'All teams',(view,focus)=>set({view},focus)));
 else if(area==='Lineup'){
  content.push(picker);
  if(mine.lineup)content.push(h('h3',null,'Week '+week+' lineup · '+mine.points.toFixed(1)),h('div',{class:'gd-workspace gd-lineup'},SlotTable(snapshot,mine.lineup,null),Bench(snapshot,[mine.lineup])));
  else if(isFinal(snapshot,week))content.push(said('No lineup is recorded for Week '+week+'.'),go);
  else content.push(h('h3',null,'Week '+week+' lineup'),LiveLineup({snapshot,ids:[id],week,edit:true,fallback:[said('Your Week '+week+' lineup isn’t available here yet. Set it on the MFL site.'),go]}));
 }else{
  content.push(picker,ScoreBand(snapshot,id,mine,opponent,(o,focus)=>set({opponent:o},focus)),Stakes(snapshot,id,mine.games,week));
  if(mine.lineup&&(theirs||!opponent))content.push(opponents.length>1?h('h3',null,'Lineups · '+fname(id)+' and '+fname(opponent)):h('h3',null,opponent?'Lineups':'Your lineup'),SlotTable(snapshot,mine.lineup,theirs),Bench(snapshot,[mine.lineup,theirs]));
  else if(opponent&&!isFinal(snapshot,week))content.push(HeadToHead(snapshot,id,opponent),h('h3',null,'Week '+week+' lineups'),LiveLineup({snapshot,ids:[id,opponent],week,fallback:[said('Lineups and kickoff times for Week '+week+' aren’t available here yet.'),go]}));
  else if(opponent)content.push(HeadToHead(snapshot,id,opponent),go);
  else content.push(said('No matchup is recorded for your team in Week '+week+'.'),go);
 }
 return h('div',{class:'gd-verified',dataset:{tier:TIERS.verified.id}},content,
  h('details',{class:'gd-about'},h('summary',null,'About these numbers'),said('Scores, results and starters are the ones MFL recorded'+(isFinal(snapshot,week)?'. Week '+week+' was read '+snapshotDateLabel(weekReadDay(snapshot,week)):'')+'.'+(snapshot.liveWeek?.week===week&&!isFinal(snapshot,week)?' This week’s scores were read at '+timeLabel(snapshot.liveWeek.readAt)+'.':snapshot.live?'':' This page does not update on its own.')),
   area==='My Matchups'||area==='Lineup'?said('MFL records who started, not which slot each player filled. UPS arranges starters into slots, best scores first, for reading. A dash means MFL recorded no score.'):null));
}
