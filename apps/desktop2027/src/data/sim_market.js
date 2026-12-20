// Simulated Market read model. Statuses demonstrate the approved vocabulary, not real eligibility.
import { samplePlayers, rankSamplePlayers } from './sim_players.js';
import { researchRow } from './sim_statistics.js';
import { sampleRoster, YEARS } from './sim_roster.js';
import { homeFixtures, simAt } from './sim_scenarios.js';
import { SIM_FRANCHISES } from './sim_franchises.js';

export const MARKET_STATES=Object.freeze(['Bid','Add','Locked','Restricted','On a UPS roster','May enter auction','In auction pool','Not verified']);
export const MARKET_REASONS=Object.freeze({
  'Bid':'Sample blind-bid window response', 'Add':'Sample first-come window response',
  'Locked':'Sample recently released player; wait for the next eligible run',
  'Restricted':'Sample eligibility rule response: configured position limit blocks the acquisition',
  'On a UPS roster':'Roster ownership only; not an acquisition offer',
  'May enter auction':'Example not yet in the auction pool',
  'In auction pool':'Example nomination pool; use Auctions',
  'Not verified':'Eligibility cannot be established without the Market server'
});
export const MARKET_PRESETS=Object.freeze([
  ['recent','Highest recent points per game'],['opportunity','Largest opportunity increase'],['lb','Linebackers, last 4 weeks'],
  ['specialists','Kickers and punters'],['released','Recently released'],['watch','Watchlist'],['all','All players']
]);
export function marketModel(franchiseId, window='blind'){
  const home=homeFixtures(franchiseId).snapshot;
  const pool=rankSamplePlayers(samplePlayers(franchiseId)).map(researchRow);
  const freeStates=[window==='first-come'?'Add':'Bid',window==='first-come'?'Add':'Bid','Locked','Restricted','May enter auction','In auction pool','Not verified','Locked','Not verified'];
  const players=pool.map(p=>{
    const slot=p.ownership==='Free agent'?Number(p.key.split('-')[1]):-1;
    const state=slot<0?'On a UPS roster':freeStates[slot];
    const release=state==='Locked'?{from:SIM_FRANCHISES[(slot+1)%SIM_FRANCHISES.length].id,when:simAt(-12*3600000),eligible:simAt(home.market.nextRunMs),salary:null}:null;
    return {...p,state,reason:MARKET_REASONS[state],release};
  });
  const roster=sampleRoster(franchiseId);
  const bidPlayers=players.filter(p=>['Bid','Add'].includes(p.state)).slice(0,home.market.pendingBids);
  const drop=roster.at(-1);
  const submitted={id:'sample-group-1',title:'Sample priority group',status:'Submitted',entries:bidPlayers.map((p,i)=>({key:p.key,amount:i===0?2000:1000,drop:drop.id}))};
  return {players,roster,home,submitted,season:YEARS[0],window,capRoom:null,projectedRoom:null,dropPenalty:null,nextRun:simAt(home.market.nextRunMs)};
}
export function filterMarket(rows,{preset='recent',position='all',query='',scope='free',watched=new Set()}={}){
  let items=rows.filter(p=>(scope==='all'||p.ownership==='Free agent')&&(position==='all'||p.pos===position)&&p.name.toLowerCase().includes(query.trim().toLowerCase()));
  if(preset==='recent')items=items.filter(p=>p.recentGames>=2);
  if(preset==='lb')items=items.filter(p=>p.pos==='LB');
  if(preset==='specialists')items=items.filter(p=>['PK','PN'].includes(p.pos));
  if(preset==='released')items=items.filter(p=>p.release);
  if(preset==='watch')items=items.filter(p=>watched.has(p.key));
  return items;
}
// A rehearsal only. The user may prepare alternatives, but the actual submit control never becomes enabled.
export function validateSampleDraft({player,amount,drop,model}){
  const errors=[];
  if(!player||!['Bid','Add'].includes(player.state))errors.push('Sample eligibility does not permit this action.');
  if(!Number.isSafeInteger(amount)||amount<=0)errors.push('Enter a positive whole-dollar sample amount.');
  if(model.home.market.roster.have>=model.home.market.roster.max&&!model.roster.some(p=>String(p.id)===String(drop)))errors.push('Select a replacement drop for the full sample roster.');
  return {canPrepare:!errors.length,canSubmit:false,errors,capRoom:model.capRoom,dropPenalty:model.dropPenalty};
}
