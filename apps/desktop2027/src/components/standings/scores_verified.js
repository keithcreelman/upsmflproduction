// Every recorded matchup of the season, by week, with the bracket game named in the postseason. A game not yet played has no score.
import { h } from '../../lib/dom.js';
import { DataTable } from '../table/table.js';
import { FranchiseCell } from '../cell/cell.js';
import { franchiseById } from '../../data/sim_franchises.js';
import { TIERS } from '../../core/tier.js';
import { EN_DASH } from '../../format/index.js';
import { sectionHref } from '../kit/kit.js';
import { resultsLine, liveWeekLine } from './as_of.js';
import { has, otherTeam, pointsOf, resultOf, allGames, lastWeek, isFinal, scoreSoFar, weekName, weekState, isPostseason, bracketGame, fname } from '../league/season_model.js';
import { Unofficial } from '../league/result_label.js';
import { halfUpText } from '../../data/half_up.js';
const team=id=>FranchiseCell({franchise:franchiseById(id)});
const points=n=>n==null?EN_DASH:halfUpText(n);
const chip=r=>r?h('span',{class:'gd-chip gd-'+r.toLowerCase()},{W:'Won',L:'Lost',T:'Tied'}[r]):'Not played yet';
/** Where a matchup opens, everywhere on the site: the team being viewed gets its own matchup page with that opponent chosen, any other game is found and marked on
 *  that week's scoreboard. Played, being played or still to come, the address is the same. */
export const matchupHref=(g,me)=>has(g,me)?sectionHref('game-day','My Matchups')+'/week-'+g.week+'/vs-'+otherTeam(g,me):sectionHref('game-day','Scoreboard')+'/week-'+g.week+'/game-'+g.franchiseA+'-'+g.franchiseB;
const Open=(g,me)=>h('a',{class:'ulink sc-open',href:matchupHref(g,me),'aria-label':'Open Week '+g.week+', '+fname(g.franchiseA)+' and '+fname(g.franchiseB)+', in Game Day'},'Game Day');
export function VerifiedScores(snapshot,viewingId,selectedWeek,onWeek){
  const last=lastWeek(snapshot),week=Math.min(Math.max(1,selectedWeek),last),post=isPostseason(snapshot,week),final=isFinal(snapshot,week);
  // While a week is on, a team that has started shows its score so far; nobody has won yet.
  const on=g=>weekState(snapshot,g.week)==='on',score=(g,id)=>on(g)?scoreSoFar(snapshot,g.week,id).points?.toFixed(1)??h('span',{class:'muted'},scoreSoFar(snapshot,g.week,id).words):points(pointsOf(g,id));
  const open=g=>!on(g)?'Not played yet':[g.franchiseA,g.franchiseB].some(id=>scoreSoFar(snapshot,g.week,id).started)?'In progress':'Not started',standing=w=>({final:'',on:' · in progress',open:' · not played yet'})[weekState(snapshot,w)];
  const games=allGames(snapshot).filter(g=>g.week===week).sort((a,b)=>Number(has(b,viewingId))-Number(has(a,viewingId)));
  const season=allGames(snapshot).filter(g=>has(g,viewingId)).sort((a,b)=>a.week-b.week);
  const round=g=>{const f=bracketGame(snapshot,g.week,g.franchiseA,g.franchiseB);return f?f.side.name+' · '+f.name:'Postseason';};
  return h('section',{class:'lg-real','aria-labelledby':'verified-scores-title',dataset:{tier:TIERS.verified.id}},
    snapshot.observedAtUtc?h('p',{class:'muted reading'},snapshot.season+' regular season · through Week '+snapshot.throughWeek+' · observed from MFL '+snapshot.observedAtUtc+' · source update time unknown. Not continuously refreshed.'):null,
    h('div',{class:'gd-weekbar'},h('label',{for:'lg-verified-week',class:'sr-only'},'Week'),
      h('select',{class:'field',id:'lg-verified-week',on:{change:e=>onWeek(Number(e.target.value))}},Array.from({length:last},(_,i)=>h('option',{value:i+1,selected:week===i+1},'Week '+(i+1)+(isPostseason(snapshot,i+1)?' · '+weekName(snapshot,i+1):'')+standing(i+1))))),
    h('div',{class:'lg-two'},
      h('section',null,h('h3',{id:'verified-scores-title'},'Week '+week+' matchups ',Unofficial(snapshot,week)),games.length?DataTable({caption:'Week '+week+' teams and scores',tableClass:'lg-scoretable',rows:games,mineKey:g=>has(g,viewingId),columns:[
        ...(post?[{key:'round',label:'Game',render:round}]:[]),
        {key:'franchiseA',label:'Team',id0:true,render:g=>team(g.franchiseA)},{key:'pointsA',label:'Score',num:true,render:g=>score(g,g.franchiseA)},
        {key:'pointsB',label:'Score',num:true,render:g=>score(g,g.franchiseB)},{key:'franchiseB',label:'Opponent',render:g=>team(g.franchiseB)},
        {key:'winner',label:'Winner',render:g=>!final?open(g):g.resultA==='T'?'Tie':fname(g.resultA==='W'?g.franchiseA:g.franchiseB)},{key:'open',label:'Opens in',render:g=>Open(g,viewingId)}]}):h('p',{class:'muted'},'No matchups are recorded for this week.'),
        h('p',{class:'muted cap'},post?'Teams with no matchup listed had a bye or no game.':'Most teams play two or three opponents a week. One score counts against each of them.')),
      h('section',null,h('h3',null,fname(viewingId)+' this season'),DataTable({caption:fname(viewingId)+' schedule and results',tableClass:'lg-season',rows:season,mineKey:g=>g.week===week,columns:[
        {key:'week',label:'Week',num:true},{key:'opponent',label:'Opponent',id0:true,render:g=>team(otherTeam(g,viewingId))},{key:'result',label:'Result',render:g=>on(g)?open(g):[chip(resultOf(g,viewingId)),' ',Unofficial(snapshot,g.week)]},
        {key:'score',label:'Score',num:true,render:g=>on(g)?[score(g,viewingId),' to ',score(g,otherTeam(g,viewingId))]:pointsOf(g,viewingId)==null?EN_DASH:points(pointsOf(g,viewingId))+' to '+points(pointsOf(g,otherTeam(g,viewingId)))},{key:'open',label:'Opens in',render:g=>Open(g,viewingId)}]}))),
    snapshot.observedAtUtc?null:h('p',{class:'muted cap'},[resultsLine(snapshot),liveWeekLine(snapshot)].filter(Boolean).join(' · ')));
}
