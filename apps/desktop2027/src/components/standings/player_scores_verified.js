import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {PlayerCell,FranchiseCell} from '../cell/cell.js';
import {SIM_FRANCHISES,franchiseById} from '../../data/sim_franchises.js';
import {POSITIONS,position} from '../../format/index.js';
import {openDialog} from '../dialog/dialog.js';
import {TIERS} from '../../core/tier.js';
import {Note} from '../../screens/shared.js';

const fmt=n=>n===null?'Not available':n.toFixed(1);
const statusNames={ROSTER:'Roster',INJURED_RESERVE:'Injured reserve',TAXI_SQUAD:'Taxi squad'};
export function VerifiedPlayerScores(snapshot,viewingId){
  const stats=snapshot.playerScores,byId=new Map(stats.rows.map(p=>[p.playerId,p]));
  const rows=snapshot.rosters.rows.map(p=>({...p,...byId.get(p.playerId)}));
  let query='',pos='all',franchise='all',minimum='all';
  const result=h('div',{class:'fo-results'}),summary=h('p',{role:'status',class:'muted'});
  function playerLog(p,opener){
    openDialog({title:p.name,returnFocus:opener,size:'large',body:[
      Note('Recorded MFL score weeks only · '+p.scoredWeeks+' scored weeks · actual PPG '+fmt(p.ppg)),
      DataTable({caption:'Recorded weekly fantasy points for '+p.name,rows:p.weeks.map((points,i)=>({week:i+1,points})),columns:[
        {key:'week',label:'Week',id0:true,num:true},{key:'points',label:'Actual points',num:true,render:r=>fmt(r.points)},
        {key:'status',label:'Score status',render:r=>r.points===null?'No recorded score':'Recorded score'}
      ]}),Note('No score recorded does not mean zero or an NFL game missed. Projections and xFP are not available.')
    ],actions:[{label:'Close',variant:'pri'}]});
  }
  const columns=[
    {key:'name',label:'Player',id0:true,sortable:true,render:p=>h('button',{class:'ubtn fo-player',type:'button',on:{click:e=>playerLog(p,e.currentTarget)}},PlayerCell({name:p.name,pos:p.position,team:p.nflTeam}),!position(p.position)?h('small',{class:'muted'},' ('+p.position+')'):null)},
    {key:'franchiseId',label:'UPS franchise',sortable:true,render:p=>FranchiseCell({franchise:franchiseById(p.franchiseId)})},
    {key:'rosterStatus',label:'Roster status',sortable:true,render:p=>statusNames[p.rosterStatus]},
    {key:'scoredWeeks',label:'Scored weeks',num:true,sortable:true},
    {key:'points',label:'Recorded points',num:true,sortable:true,render:p=>fmt(p.points)},
    {key:'ppg',label:'Actual PPG',num:true,sortable:true,render:p=>fmt(p.ppg)},
    {key:'xfp',label:'xFP PPG',render:()=> 'Not available'},
    {key:'over',label:'Over expectations',render:()=> 'Not available'}
  ];
  function refresh(){
    const subset=rows.filter(p=>(!query||p.name.toLowerCase().includes(query.toLowerCase()))&&(pos==='all'||(pos==='unknown'?!position(p.position):position(p.position)===pos))&&(franchise==='all'||p.franchiseId===franchise)&&(minimum==='all'||p.scoredWeeks>=Number(minimum)));
    summary.textContent=subset.length+' of '+rows.length+' current roster players';
    result.replaceChildren(DataTable({caption:'Verified recorded player statistics',rows:subset,columns,sort:{key:'points',dir:'desc'},mineKey:p=>p.franchiseId===viewingId}));
  }
  const field=(id,label,options,onChange)=>h('label',{class:'fo-field',for:id},label,h('select',{id,class:'field',on:{change:e=>{onChange(e.target.value);refresh();}}},options.map(([v,t])=>h('option',{value:v},t))));
  refresh();
  return h('section',{class:'fo-panel','aria-labelledby':'verified-player-stats-title',dataset:{tier:TIERS.verified.id}},
    h('h3',{id:'verified-player-stats-title'},'Player research · ',TIERS.verified.label),
    Note(stats.season+' · Weeks 1–'+stats.throughWeek+' · current roster population as of '+stats.snapshotDate+' (UTC date)'),
    h('div',{class:'fo-controls'},
      h('label',{for:'verified-player-search',class:'fo-field'},'Player search',h('input',{id:'verified-player-search',type:'search',class:'field',on:{input:e=>{query=e.target.value.trim();refresh();}}})),
      field('verified-player-pos','Position',[['all','All positions'],...POSITIONS.map(p=>[p,p]),['unknown','Not verified']],v=>{pos=v;}),
      field('verified-player-team','UPS franchise',[['all','All franchises'],...SIM_FRANCHISES.map(f=>[f.id,f.name])],v=>{franchise=v;}),
      field('verified-player-min','Coverage',[['all','All players'],['1','At least 1 scored week'],['4','At least 4 scored weeks']],v=>{minimum=v;})),
    summary,result,
    Note('Actual PPG here means recorded points divided by scored weeks; not NFL games played. A recorded zero counts; missing scores stay missing. Not a complete NFL player population, so league-wide ranks, xFP, projections, and over expectations are unavailable. Select a player to see the game log.'),
    h('details',null,h('summary',null,'Source and verification'),
      Note(stats.uniquePlayerWeeks+' distinct player-week records; '+stats.teamWeeks+' team-week lists reconciled against verified team scores. Git revision '+stats.sourceCommit.slice(0,8)+'. No live feed, salary or acquisition eligibility.')));
}
