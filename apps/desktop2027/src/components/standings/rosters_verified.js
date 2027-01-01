import { Identity } from '../identity/identity.js';
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {FranchiseCell,PositionChip} from '../cell/cell.js';
import {SIM_FRANCHISES,franchiseById} from '../../data/sim_franchises.js';
import {nflTeam,position} from '../../format/index.js';
import {Note} from '../../screens/shared.js';
import {TIERS} from '../../core/tier.js';

const statusNames={ROSTER:'Roster',INJURED_RESERVE:'Injured reserve',TAXI_SQUAD:'Taxi squad'};
export function VerifiedRosters(snapshot,franchiseId,status,onChange){
  const roster=snapshot.rows.filter(p=>p.franchiseId===franchiseId);
  const rows=roster.filter(p=>status==='all'||p.rosterStatus===status);
  const franchise=franchiseById(franchiseId);
  return h('section',{class:'fo-panel','aria-labelledby':'verified-rosters-title',dataset:{tier:TIERS.verified.id}},
    h('h3',{id:'verified-rosters-title'},'Franchise rosters · ',TIERS.verified.label),
    Note(snapshot.season+' · roster snapshot Week '+snapshot.week+' · '+snapshot.snapshotDate+' (UTC date)'),
    h('div',{class:'fo-controls'},
      h('label',{for:'lg-verified-franchise'},'Franchise'),
      h('select',{class:'field',id:'lg-verified-franchise',on:{change:e=>onChange(e.target.value,'all','lg-verified-franchise')}},
        SIM_FRANCHISES.map(f=>h('option',{value:f.id,selected:f.id===franchiseId},f.name))),
      h('label',{for:'lg-roster-status'},'Roster status'),
      h('select',{class:'field',id:'lg-roster-status',on:{change:e=>onChange(franchiseId,e.target.value,'lg-roster-status')}},
        [['all','All players'],...Object.entries(statusNames)].map(([value,label])=>h('option',{value,selected:value===status},label)))),
    h('h4',null,FranchiseCell({franchise,slot:'standingsMark'})),Identity({franchise,slot:'franchiseBanner',optional:true}),
    h('div',{class:'lg-summary'},[['Total',roster.length],...Object.entries(statusNames).map(([s,label])=>[label,roster.filter(p=>p.rosterStatus===s).length])]
      .map(([label,n])=>h('div',null,h('small',{class:'muted'},label),h('strong',null,n)))),
    DataTable({caption:franchise.name+' · roster players',rows,columns:[
      {key:'name',label:'Player',id0:true,sortable:true},
      {key:'position',label:'Position',sortable:true,render:p=>position(p.position)?h('span',null,PositionChip(p.position),position(p.position)!==p.position?h('small',{class:'muted'},' '+p.position):null):h('span',null,'Not verified ('+p.position+')')},
      {key:'nflTeam',label:'NFL team',sortable:true,render:p=>nflTeam(p.nflTeam)},
      {key:'rosterStatus',label:'Roster status',sortable:true,render:p=>statusNames[p.rosterStatus]}
    ]}),
    rows.length===0?Note('No players in this roster status.'):null,
    Note('Roster assignment and status agree across both exports. Names, positions and NFL team codes come from the franchise-assets snapshot; not live injury or lineup eligibility. Salaries, contract actions and cap figures are not included.'),
    h('details',null,h('summary',null,'Source and verification'),
      Note(snapshot.rows.length+' matched player IDs across 12 franchises. MFL roster revision '+snapshot.rosterCommit.slice(0,8)+'; franchise-assets revision '+snapshot.assetsCommit.slice(0,8)+' generated '+snapshot.assetsAt+'. Local snapshot only.')));
}
