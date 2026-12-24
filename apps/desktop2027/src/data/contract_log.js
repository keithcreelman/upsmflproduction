// The league's record of contract moves this season: extensions, restructures, tags, mid-year deals and the years put on auction contracts. One shape for the
// copy kept with this build (contract_log_2026.js) and for a live answer, read from the league's own contract log rows. Pure.
export const KINDS=Object.freeze({extension:'Extension',restructure:'Restructure',tag:'Tag',mym:'Mid-year deal',myac:'Auction contract'});
export const CONTRACT_SEASON=2026;   // the first season whose log was checked; earlier ones aren't shown
// Every entry for this team before this moment was a test of the new system, not a contract. Nothing in it reached a real contract.
const TESTS={season:2026,franchiseId:'0008',before:Date.parse('2026-06-06T00:00:00Z')/1000};
const refuse=why=>{throw Error('Contract log refused: '+why);};
const dollars=v=>Number.isInteger(v)&&v>=0?v:null;
const instant=v=>{const at=Date.parse(String(v??'').replace(' ','T').replace(/([0-9])$/,'$1Z'));return Number.isNaN(at)?refuse('a date'):Math.round(at/1000);};
/** The yearly salaries of one recorded contract, from the season it was recorded in. null when they aren't written. */
function salaries(c,remaining){
 const all=[...String(c?.contract_info??'').matchAll(/\bY[1-9]\s*[-:]\s*(\d+(?:\.\d+)?)/g)].map(m=>Math.round(Number(m[1])*1000));
 if(all.length)return remaining?all.slice(-remaining):all;
 const one=dollars(c?.salary);return one===null||c.contract_year>1?null:[one];
}
const typeOf=v=>{const t=String(v??'').trim();return !t||t==='-'?null:t;};
/** answer: {season, submissions:[...]} as the league's log gives it -> rows, newest first: {id, at, team, player, kind, void, was, now}. was and now: {type, years}. */
export function logRows(answer){
 const season=Number(answer?.season);if(!Number.isInteger(season)||!Array.isArray(answer.submissions))refuse('the answer');
 const rows=answer.submissions.map(x=>{
  const at=instant(x.submitted_at_utc),team=String(x.franchise_id),player=String(x.player_id);
  if(!/^00(0[1-9]|1[0-2])$/.test(team)||!/^\d{1,7}$/.test(player))refuse('a row');
  if(season===TESTS.season&&team===TESTS.franchiseId&&at<TESTS.before)return null;
  // A tag taken back, or a contract put back by the league, undoes the entry before it. None is on record once the tests are left out, so a new one is refused rather than guessed.
  if(!Object.hasOwn(KINDS,x.kind)||/revert/.test(x.source??''))refuse('an entry of a kind this page doesn’t know');
  const now=salaries(x.new,null);if(!now)refuse('a contract without salaries');
  const prior=x.prior,before=prior?salaries(prior,dollars(prior.contract_year)||1):null;
  return {id:x.kind+'-'+at+'-'+player,at,team,player,kind:x.kind,void:Boolean(x.voided_at_utc),was:before?{type:typeOf(prior.contract_status),years:before}:null,now:{type:typeOf(x.new.contract_status),years:now}};
 }).filter(Boolean);
 return rows.sort((a,b)=>b.at-a.at||a.player.localeCompare(b.player));
}
/** Compact text for the kept copy, and back. */
export const packRow=r=>[r.at,r.team,r.player,r.kind,r.void?1:0,r.was&&[r.was.type,r.was.years],[r.now.type,r.now.years]];
export const unpackRow=([at,team,player,kind,gone,was,now])=>({id:kind+'-'+at+'-'+player,at,team,player,kind,void:Boolean(gone),was:was&&{type:was[0],years:was[1]},now:{type:now[0],years:now[1]}});
/**
 * Whether MFL shows something else for him now, though the contract is still the same deal: 'different', or '' (the same, or he has moved on).
 * Only the newest entry for a player is compared, and only on the team that made it.
 */
export function nowDiffers(row,rows,contract){
 if(row.void||!contract||contract.franchiseId!==row.team||rows.find(r=>r.player===row.player&&!r.void)!==row)return '';
 const base=t=>String(t??'').toLowerCase().replace(/^vet-/,'').replace(/-(fl|bl)$/,'');
 if(base(contract.contractStatus)!==base(row.now.type))return '';
 const left=contract.salarySchedule.slice(0,contract.remainingYears);return left.length===row.now.years.length&&left.some((v,i)=>v!==row.now.years[i])?'different':'';
}
