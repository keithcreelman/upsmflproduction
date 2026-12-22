import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {PlayerCell,FranchiseCell} from '../cell/cell.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {TIERS} from '../../core/tier.js';
import {Note} from '../../screens/shared.js';
const score=n=>n==null?'Not recorded':n.toFixed(1);
const result=r=>({W:'Win',L:'Loss',T:'Tie'})[r];
const team=(id,slot)=>FranchiseCell({franchise:franchiseById(id),slot});
const contains=(g,id)=>g.franchiseA===id||g.franchiseB===id;
const other=(g,id)=>g.franchiseA===id?g.franchiseB:g.franchiseA;
const outcome=(g,id)=>g.franchiseA===id?g.resultA:g.resultB;
export function VerifiedGameDay(snapshot,id,area,selectedWeek,onWeek){
 const week=selectedWeek,stats=snapshot.playerScores,all=stats.lineups.filter(r=>r.week===week);
 const games=snapshot.matchups.filter(g=>g.week===week),ownGames=games.filter(g=>contains(g,id));
 const directory=new Map(snapshot.rosters.rows.map(p=>[p.playerId,p]));
 const own=all.find(r=>r.franchiseId===id);
 const content=h('div',{class:'fo-results'});
 function lineup(record){
  const players=record.players.map(p=>({...p,name:directory.get(p.playerId)?.name??'MFL player '+p.playerId}));
  const columns=[
   {key:'name',label:'Player',id0:true,sortable:true,render:p=>{const d=directory.get(p.playerId);return d?PlayerCell({name:d.name,pos:d.position,team:d.nflTeam}):h('span',null,p.name,h('small',{class:'muted gd-block'},'Name not in current roster directory'));}},
   {key:'points',label:'Recorded points',num:true,sortable:true,render:p=>score(p.points)}
  ];
  return h('section',{class:'gd-ledger','aria-label':franchiseById(record.franchiseId).name+' recorded lineup'},
   h('h4',null,team(record.franchiseId),' · ',score(record.points)),
   h('h5',null,'Recorded starters'),
   DataTable({caption:franchiseById(record.franchiseId).name+' starters',rows:players.filter(p=>p.status==='starter'),columns}),
   h('h5',null,'Recorded nonstarters'),
   DataTable({caption:franchiseById(record.franchiseId).name+' nonstarters',rows:players.filter(p=>p.status==='nonstarter'),columns}));
 }
 function matchupCards(){
  return h('div',{class:'gd-matches'},ownGames.map(g=>h('section',{class:'gd-match','aria-label':'Recorded matchup against '+franchiseById(other(g,id)).name},
   h('div',{class:'gd-match-context'},h('strong',null,'Week '+week),h('span',null,result(outcome(g,id)))),
   h('div',{class:'gd-score'},[[id,g.franchiseA===id?g.pointsA:g.pointsB],[other(g,id),g.franchiseA===id?g.pointsB:g.pointsA]].map(([f,p])=>h('div',{class:'gd-team'},team(f,'matchupBand'),h('strong',{class:'gd-points'},score(p)),h('span',{class:'muted gd-score-label'},'Recorded final')))))));
 }
 if(area==='My Matchups'){
  const opponents=ownGames.map(g=>other(g,id));
  const comparison=h('div',{class:'gd-verified-comparison'});
  function draw(opponent){comparison.replaceChildren(lineup(own),lineup(all.find(r=>r.franchiseId===opponent)));}
  draw(opponents[0]);
  content.append(matchupCards(),h('div',{class:'fo-controls'},h('label',{for:'gd-verified-opponent'},'Compare lineups against'),h('select',{id:'gd-verified-opponent',class:'field',on:{change:e=>draw(e.target.value)}},opponents.map(f=>h('option',{value:f},franchiseById(f).name)))),comparison);
 }else if(area==='Lineup'){
  content.append(lineup(own));
 }else{
  content.append(DataTable({caption:'Week '+week+' recorded scoreboard',rows:all,mineKey:r=>r.franchiseId===id,columns:[
   {key:'franchiseId',label:'Franchise',id0:true,render:r=>team(r.franchiseId)},
   {key:'points',label:'Recorded score',num:true,sortable:true,render:r=>score(r.points)},
   {key:'opponents',label:'Opponents and results',render:r=>h('span',null,games.filter(g=>contains(g,r.franchiseId)).map(g=>h('span',{class:'gd-block'},franchiseById(other(g,r.franchiseId)).name+' · '+result(outcome(g,r.franchiseId)))))}
  ]}),Note('One score per franchise; each opponent’s result is shown independently.'));
 }
 return h('section',{class:'fo-panel',dataset:{tier:TIERS.verified.id},'aria-labelledby':'gd-verified-title'},
  h('h3',{id:'gd-verified-title'},area+' · '+TIERS.verified.label),
  Note(snapshot.season+' completed regular season · snapshot '+snapshot.snapshotDate+' (UTC date)'),
  h('div',{class:'fo-controls'},h('label',{for:'gd-verified-week'},'Week'),h('select',{id:'gd-verified-week',class:'field',on:{change:e=>onWeek(Number(e.target.value))}},Array.from({length:snapshot.throughWeek},(_,i)=>h('option',{value:i+1,selected:week===i+1},'Week '+(i+1))))),
  content,
  Note('Historical starter and nonstarter lists, not current roster eligibility or slot order. Names, positions and NFL teams are from the current snapshot directory; other players retain their MFL IDs. Missing individual scores are not zero. No live scores, kickoffs or projections are shown here. Postseason results are in League › Scores & Schedule.'),
  h('details',null,h('summary',null,'Source and verification'),Note(stats.teamWeeks+' unique franchise-week lists; starter totals reconcile to recorded scores. Git revision '+stats.sourceCommit.slice(0,8)+'. Local read-only review.')));
}
