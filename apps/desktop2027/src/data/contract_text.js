// How a contract is read from MFL's own text. Used by the build (scripts/lib/contracts_snapshot.mjs) and by the live update (src/live/overlay.js), so both read it alike.
const fail=why=>{throw Error('Contract refused: '+why);};
export const wholeDollars=v=>{if(!/^\d+$/.test(String(v))||!Number.isSafeInteger(Number(v)))fail('invalid amount');return Number(v);};
const k=v=>{if(!/^\d+(?:\.\d{1,3})?$/.test(v))fail('invalid contract money');return Math.round(Number(v)*1000);};
const codes=new Set('Rookie-Draft Vet-Ext2-FL Vet-WW-BL Vet-Ext1-FL Vet-Ext1 Vet-FAA-FL Vet-FAA Vet-WW Vet-ERA Rookie-WW Vet-MYM Vet-Ext1-BL Vet-Ext2-BL Vet-Ext2 Vet-FAA-BL Tag Rookie-FAA Rookie-MYM Vet-ERA-BL'.split(' '));
/** One player's contract as MFL records it, read strictly: anything that doesn't add up is refused, never guessed. */
/** What a contract pays a year on average, over the years on record. A contract extended early lists two AAV amounts, this year's and the extension's
 *  (league_context_v1.md, extensions: the higher AAV applies forward only): neither is the average of the whole, so that one is worked out from its years.
 *  null when it can't be. */
export function averagePay(c){
 if(!c?.aavSegments?.length)return null;if(c.aavSegments.length===1)return c.aavSegments[0];
 const left=(c.salarySchedule??[]).slice(0,c.remainingYears);
 return left.length&&left.length===c.remainingYears&&left.every(v=>typeof v==='number')?left.reduce((a,b)=>a+b,0)/left.length:null;
}
export function parseContract(p,season){
 const salary=wholeDollars(p.salary),remainingYears=wholeDollars(p.contractYear),info=p.contractInfo;
 if(typeof info!=='string'||!codes.has(p.contractStatus))fail('unknown contract status or missing info');
 const parts=info.split('|').map(s=>s.trim());
 const get=(re)=>{const found=parts.filter(s=>re.test(s));if(found.length!==1)fail('missing or duplicate contract field');return found[0].match(re);};
 const term=Number(get(/^CL\s+([123])$/i)[1]);
 const tcv=k(get(/^TCV\s+(\d+(?:\.\d+)?)K?$/i)[1]);
 const aavSegments=get(/^AAV\s+(\d+(?:\.\d+)?K?(?:,\s*\d+(?:\.\d+)?K?)*)$/i)[1].split(',').map(v=>k(v.trim().replace(/K$/i,'')));
 if(remainingYears<1||remainingYears>term)fail('remaining years exceed term');
 const schedule=[...info.matchAll(/\bY([123])\s*[-:]\s*(\d+(?:\.\d+)?)\s*K?/gi)];
 let values;
 if(schedule.length){
  if(schedule.length!==term||schedule.some((m,i)=>Number(m[1])!==i+1))fail('invalid explicit schedule');
  values=schedule.map(m=>k(m[2]));
 }else if(term===1){values=[salary];}else fail('missing multiyear schedule');
 if(values.reduce((a,b)=>a+b,0)!==tcv||values[term-remainingYears]!==salary)fail('schedule disagrees with recorded salary or total');
 const g=parts.filter(s=>/^GTD:/i.test(s));
 const guarantees=g.map(v=>v.match(/^GTD:\s*(\d+(?:\.\d+)?)(K?)$/i));
 const guarantee=g.length===1?guarantees[0]:null;
 if(guarantees.some(v=>!v))fail('invalid guarantee');
 return {currentSalary:salary,remainingYears,term,contractStatus:p.contractStatus,tcv,aavSegments,recordedGuarantee:guarantee?(guarantee[2]?k(guarantee[1]):wholeDollars(guarantee[1])):null,
  guaranteeAmbiguous:g.length>1,explicitSchedule:!!schedule.length,salarySchedule:Array.from({length:3},(_,i)=>i<remainingYears?values[term-remainingYears+i]:null),endSeason:season+remainingYears-1};
}
