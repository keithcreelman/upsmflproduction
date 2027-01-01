// Offline T1 preparation only. This deliberately does NOT read a source, contact a service,
// authorize a tier, render in a screen, or declare any source verified.
import { SIM_FRANCHISES } from '../../src/data/sim_franchises.js';

const IDS = new Set(SIM_FRANCHISES.map(f => f.id));
const META_KEYS = ['schema','season','throughWeek','asOfUtc','sourceSha256','rows'];
const ROW_KEYS = ['franchiseId','wins','losses','ties','pointsFor','pointsAgainst'];

function exactKeys(obj, keys, label) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj) ||
      Object.keys(obj).length !== keys.length || keys.some(k => !Object.hasOwn(obj,k)))
    throw new Error(label + ': unexpected or missing field');
}
function integer(value, label, minimum=0) {
  if (!Number.isSafeInteger(value) || value < minimum) throw new Error(label + ': invalid integer');
}
function nullablePoints(value, label) {
  if (value !== null && (typeof value !== 'number' || !Number.isFinite(value))) throw new Error(label + ': invalid points');
}

/** Strict data-minimization boundary for a normalized current-season candidate.
 *  Null denotes unavailable; zero remains zero. No seed, rank, owner or financial
 *  information is inferred or carried. Matching schema is NOT proof of accuracy.
 */
export function validateStandingsCandidate(value) {
  exactKeys(value,META_KEYS,'snapshot');
  if(value.schema !== 'ups-standings-candidate-v1')throw new Error('snapshot: invalid schema');
  integer(value.season,'season',2010);
  integer(value.throughWeek,'throughWeek');
  if(typeof value.asOfUtc !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value.asOfUtc) ||
    !Number.isFinite(Date.parse(value.asOfUtc)) ||
    new Date(value.asOfUtc).toISOString() !== value.asOfUtc.replace(/Z$/,value.asOfUtc.includes('.')?'Z':'.000Z'))
    throw new Error('snapshot: invalid UTC timestamp');
  if(typeof value.sourceSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(value.sourceSha256))throw new Error('snapshot: invalid source digest');
  if(!Array.isArray(value.rows)||value.rows.length!==IDS.size)throw new Error('snapshot: expected exactly twelve current franchises');
  const seen = new Set();
  const rows = value.rows.map(r => {
    exactKeys(r,ROW_KEYS,'row');
    if(!IDS.has(r.franchiseId)||seen.has(r.franchiseId))throw new Error('row: unknown or duplicate franchise ID');
    seen.add(r.franchiseId);
    const rec=[r.wins,r.losses,r.ties];
    if(!rec.every(v=>v===null))rec.forEach((v,i)=>integer(v,['wins','losses','ties'][i]));
    nullablePoints(r.pointsFor,'pointsFor');nullablePoints(r.pointsAgainst,'pointsAgainst');
    return Object.freeze(Object.fromEntries(ROW_KEYS.map(k=>[k,r[k]])));
  });
  return Object.freeze({schema:value.schema,season:value.season,throughWeek:value.throughWeek,asOfUtc:value.asOfUtc,sourceSha256:value.sourceSha256,rows:Object.freeze(rows)});
}

/** Field-by-field parity, not an authorization or a claim that either input is authoritative.
 *  Independent reference must use the same season, through-week and source units.
 */
export function compareStandingsCandidates(candidate,reference) {
  const a=validateStandingsCandidate(candidate),b=validateStandingsCandidate(reference);
  if(a.season!==b.season||a.throughWeek!==b.throughWeek)throw new Error('comparison: incompatible season or week');
  const byId=new Map(b.rows.map(r=>[r.franchiseId,r]));
  const differences=[];
  for(const row of a.rows)for(const field of ROW_KEYS.slice(1)){
    const expected=byId.get(row.franchiseId)[field];
    if(row[field]!==expected)differences.push(Object.freeze({franchiseId:row.franchiseId,field,candidate:row[field],reference:expected}));
  }
  return Object.freeze({matched:differences.length===0,comparedFields:a.rows.length*(ROW_KEYS.length-1),differences:Object.freeze(differences)});
}
