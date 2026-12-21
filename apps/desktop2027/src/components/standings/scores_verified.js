import { h } from '../../lib/dom.js';
import { DataTable } from '../table/table.js';
import { FranchiseCell } from '../cell/cell.js';
import { franchiseById } from '../../data/sim_franchises.js';
import { Note } from '../../screens/shared.js';
import { TIERS } from '../../core/tier.js';

const team=id=>FranchiseCell({franchise:franchiseById(id)});
const points=n=>n.toFixed(1);
const result=r=>({W:'Win',L:'Loss',T:'Tie'})[r];
const mine=(g,id)=>g.franchiseA===id||g.franchiseB===id;

export function VerifiedScores(snapshot,viewingId,selectedWeek,onWeek){
  const week=Math.min(Math.max(1,selectedWeek),snapshot.throughWeek);
  const games=snapshot.matchups.filter(g=>g.week===week);
  const own=games.filter(g=>mine(g,viewingId));
  return h('section',{class:'fo-panel','aria-labelledby':'verified-scores-title',dataset:{tier:TIERS.verified.id}},
    h('h3',{id:'verified-scores-title'},'Scores & Schedule · ',TIERS.verified.label),
    Note(snapshot.observedAtUtc? snapshot.season+' regular season · through Week '+snapshot.throughWeek+' · observed from MFL '+snapshot.observedAtUtc+' · source update time unknown. Not continuously refreshed.':snapshot.season+' regular season · verified through Week '+snapshot.throughWeek+' · snapshot '+snapshot.snapshotDate+' (UTC date)'),
    h('div',{class:'fo-controls'},
      h('label',{for:'lg-verified-week'},'Week'),
      h('select',{class:'field',id:'lg-verified-week',on:{change:e=>onWeek(Number(e.target.value))}},
        Array.from({length:snapshot.throughWeek},(_,i)=>h('option',{value:i+1,selected:week===i+1},'Week '+(i+1))))),
    h('h4',null,'Your franchise · Week '+week),
    h('div',{class:'lg-scores'},own.map(g=>h('div',{class:'gd-score'},
      h('div',{class:'gd-team'},team(g.franchiseA),h('strong',{class:'gd-points'},points(g.pointsA))),
      h('div',{class:'gd-team'},team(g.franchiseB),h('strong',{class:'gd-points'},points(g.pointsB))),
      h('small',{class:'muted'},'Your result: '+result(g.franchiseA===viewingId?g.resultA:g.resultB))))),
    h('h4',null,'All matchups · Week '+week),
    DataTable({caption:'Week '+week+' verified regular-season results',rows:games,mineKey:g=>mine(g,viewingId),columns:[
      {key:'franchiseA',label:'Franchise A',id0:true,render:g=>team(g.franchiseA)},
      {key:'pointsA',label:'Points',num:true,render:g=>points(g.pointsA)},
      {key:'resultA',label:'Result A',render:g=>result(g.resultA)},
      {key:'franchiseB',label:'Franchise B',render:g=>team(g.franchiseB)},
      {key:'pointsB',label:'Points',num:true,render:g=>points(g.pointsB)},
      {key:'resultB',label:'Result B',render:g=>result(g.resultB)}
    ]}),
    Note('Every row is a completed matchup, including multiple opponents in the same week. A/B ordering is by franchise ID, not home/away. Playoff and future-week scores are not verified in this preview.'),
    h('details',null,h('summary',null,'Source and verification'),
      Note(snapshot.observedAtUtc?'Schedule and weekly results agree on all 222 regular-season matchups in the local MFL observation. Not in-game live scoring or an automatic refresh. Other views retain their recorded snapshot dates.':'Schedule and weekly results agree on all 222 regular-season matchups. Git revision '+snapshot.sourceCommit.slice(0,8)+'; committed '+snapshot.sourceCommitUtc+'. This is a recorded snapshot, not live scoring.')));
}
