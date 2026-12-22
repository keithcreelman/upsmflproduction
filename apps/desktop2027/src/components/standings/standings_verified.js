import { h } from '../../lib/dom.js';
import { DataTable } from '../table/table.js';
import { FranchiseCell } from '../cell/cell.js';
import { franchiseById } from '../../data/sim_franchises.js';
import { record } from '../../format/index.js';
import { Note } from '../../screens/shared.js';
import { TIERS } from '../../core/tier.js';
const points=n=>n==null?'Not available':n.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:2});
// Seeds come with the snapshot (scripts/lib/seeds_snapshot.mjs). Without them the rows keep franchise-ID order and claim no ranking.
export function standingsRows(snapshot){
  const seeds=snapshot.seeds;
  if(!seeds)return snapshot.rows;
  const byId=new Map(snapshot.rows.map(r=>[r.franchiseId,r]));
  return seeds.rows.map(s=>({...byId.get(s.franchiseId),...s}));
}
export function VerifiedStandings(snapshot, viewingId){
  const t=TIERS.verified,ranked=Boolean(snapshot.seeds);
  return h('section',{class:'fo-panel','aria-labelledby':'verified-standings-title',dataset:{tier:t.id}},
    h('h3',{id:'verified-standings-title'},'Overall standings · ',t.label),
    Note(snapshot.observedAtUtc? snapshot.season+' regular season · through Week '+snapshot.throughWeek+' · observed from MFL '+snapshot.observedAtUtc+' · source update time unknown. Not continuously refreshed.':snapshot.season+' regular season · through Week '+snapshot.throughWeek+' · snapshot '+snapshot.snapshotDate+' (UTC date)'),
    DataTable({caption:'Verified regular-season overall standings',rows:standingsRows(snapshot),mineKey:r=>r.franchiseId===viewingId,
      columns:[
        ...(ranked?[{key:'order',label:'Seed',sortable:true,render:r=>r.seed}]:[]),
        {key:'franchiseId',label:'Franchise',id0:true,render:r=>FranchiseCell({franchise:franchiseById(r.franchiseId),slot:'standingsMark'})},
        {key:'wins',label:'Record (W-L-T)',render:r=>record(r.wins,r.losses,r.ties)},
        ...(ranked?[{key:'allPlayWins',label:'All-Play (W-L-T)',num:true,sortable:true,render:r=>record(r.allPlayWins,r.allPlayLosses,r.allPlayTies)}]:[]),
        {key:'pointsFor',label:'Points scored · season total',num:true,sortable:true,render:r=>points(r.pointsFor)},
        {key:'pointsAgainst',label:'Avg opponent / matchup',num:true,sortable:true,render:r=>points(r.pointsAgainst)}
      ]}),
    Note('Points scored counts each weekly score once. Average opponent points counts every regular-season matchup. '+(ranked?'Final regular-season seeds: 1–6 are the championship field, H1–H6 the placement side. The field is seeded by All-Play, not by record.':'Franchise ID order is not a playoff ranking.')),
    h('details',null,h('summary',null,'Source and verification'),
      Note(snapshot.observedAtUtc?'MFL schedule, weekly results and standings reconciled during this local one-time observation. Other views retain the recorded snapshot. Source update time unknown; no automatic refresh, current playoff scores or live-worker parity claim.':'Recorded MFL standings, schedule and weekly results; 12 franchises, 222 matchups. Two exports reconciled; no current live feed. '+(ranked?'Seeds use the league’s published seeding rules and match MFL’s own pairings for '+snapshot.seeds.pairingWeeksChecked+' postseason weeks. ':'')+'Git revision '+snapshot.sourceCommit.slice(0,8)+', committed '+snapshot.sourceCommitUtc+'. Capture time was not recorded. Local review only.')));
}
