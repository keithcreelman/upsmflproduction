// Fictional records for a single viewing franchise. No real trades, penalties or transactions.
// Missing ledger values remain null; sample rows are not a complete league ledger.
import { YEARS } from './sim_roster.js';
import { SIM_FRANCHISES } from './sim_franchises.js';
export const ACTION_TYPES = Object.freeze(['Extension','Midyear multi','Multi-year auction contract','Restructure','Tag','Rookie option','Release','Taxi squad']);
export const REHEARSAL_CASES = Object.freeze([
  { id:'confirmed', label:'Confirmed response', initial:'Applied', resolved:'Applied' },
  { id:'unconfirmed', label:'Response not confirmed', initial:'Not confirmed', resolved:'Applied' },
  { id:'rejected', label:'Rejected response', initial:'Not changed', resolved:'Not changed' }
]);
export function sampleOfficeRecords(id) {
  const own = SIM_FRANCHISES.find(f=>f.id===id);
  if (!own) return { picks:[], adjustments:[], activity:[] };
  const other = SIM_FRANCHISES.find(f=>f.id!==id);
  const picks = YEARS.slice(1).flatMap(year=>Array.from({length:6},(_,i)=>({
    year, round:i+1, original:own.name, status:year===YEARS[1]&&i===5?'Forfeited':'Owned',
    slot:null, detail:year===YEARS[1]&&i===5?'Sample ruling R-S1; pick unavailable.':'Sample original pick; draft order not determined.'
  })));
  picks.push({year:YEARS[1],round:2,original:other.name,status:'Acquired',slot:null,detail:'Sample trade T-S1; draft order not determined.'});
  return { picks, adjustments:[
    {year:YEARS[0], type:'Salary adjustment', player:'Sample former player', amount:2000, state:'Applied', detail:'Illustrative ledger entry; not a real charge.'},
    {year:YEARS[1], type:'Dead money', player:'Sample former player', amount:null, state:'Not verified', detail:'The source amount is unavailable.'}
  ], activity:[
    {id:'T-S1', category:'Trades', text:'Acquired a sample second-round pick', year:YEARS[1], state:'Recorded', detail:'Fictional trade; see Draft Picks.'},
    {id:'R-S1', category:'Rulings', text:'Sample sixth-round pick forfeiture', year:YEARS[1], state:'Applied', detail:'Illustrative ruling only; no real penalty or Discord post.'},
    {id:'A-S1', category:'Contracts', text:'Sample salary adjustment', year:YEARS[0], state:'Applied', detail:'See Adjustments & Penalties; sample ledger only.'}
  ] };
}
export function filterOfficeRecords(rows, key, value) { return value==='all'?rows:rows.filter(r=>String(r[key])===String(value)); }
export function sampleSubtotal(rows) {
  const known=rows.filter(r=>Number.isFinite(r.amount));
  return { total:known.length?known.reduce((sum,r)=>sum+r.amount,0):null, known:known.length, count:rows.length };
}
// Mock response seam only, separate from roster. Duplicate submits and premature status checks are ignored.
export function createRehearsal(caseId) {
  const scenario=REHEARSAL_CASES.find(c=>c.id===caseId);
  if(!scenario) throw new Error('Unknown rehearsal case');
  let status='Ready', submissions=0;
  return {
    submit(){if(status==='Ready'){submissions++;status=scenario.initial;}return status;},
    check(){if(status==='Not confirmed')status=scenario.resolved;return status;},
    get status(){return status;},get submissions(){return submissions;}
  };
}
