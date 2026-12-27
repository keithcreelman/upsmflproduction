// Moving salary between the years left on a contract. Pure arithmetic: no page code, nothing is sent anywhere.
// Rules: docs/league_context_v1.md, C2 (loading), C5 and C5.1 (restructures). The contract text it builds matches site/m/front_office_restructure_submit.js.
export const LIMITS=Object.freeze({loaded:5,restructures:3,firstShare:0.2,step:1000});
const K=n=>String(Math.round(n/100)/10)+'K';
const SUFFIX=/-(FL|BL)$/;
export const baseStatus=status=>String(status??'').replace(SUFFIX,'');
/** The least the first year may be: 20% of the total, up to the next $1,000. */
export const firstYearLeast=total=>Math.max(LIMITS.step,Math.ceil(Math.round(total*20/100)/LIMITS.step)*LIMITS.step);
/** The guarantee on a new total: 75%, or for $4,000 and under whatever is past the first year. */
export const guaranteeOf=(total,first)=>total>4000?Math.round(total*0.75):Math.max(0,total-first);
/**
 * Whether a contract counts as loaded: 'FL', 'BL', '' or null when it can't be told.
 * c: {contractStatus, term, tcv, remainingYears, salarySchedule, aavSegments}. Ported from resolveLoadedStatus in worker/src/contract_classification.js:
 * a plain one-year extension never counts and a plain two-year one is judged on its two new years. FL or BL on record is the direction the money moved, set when the
 * contract was signed or restructured, so it is never judged again from the salaries (C5.1: “not a Y1 vs AAV test”). What is left is a contract signed with its years
 * uneven and no word for it: the first year against the price a year (C2).
 */
export function loadedKind(c){
 if(!c||c.term===1)return '';
 const suffix=SUFFIX.exec(c.contractStatus)?.[1]??'',left=c.salarySchedule.slice(0,c.remainingYears),gone=c.term-c.remainingYears;
 const sum=left.reduce((a,b)=>a+b,0),average=c.tcv/c.term;   // C2 only: a new contract's total is its price a year times its years. Never an AAV.
 if(!suffix&&/-Ext1$/.test(c.contractStatus))return '';
 if(!suffix&&/-Ext2$/.test(c.contractStatus)){
  const last=left.length>=2?left.slice(-2):c.aavSegments?.length?[c.aavSegments.at(-1)*2-left.at(-1),left.at(-1)]:null;
  return !last?null:last[0]===last[1]?'':last[0]>last[1]?'FL':'BL';
 }
 if(c.remainingYears===c.term||gone===1){
  const first=gone===1?c.tcv-sum:left[0],all=gone===1?[first,...left]:left;
  if(all.every(v=>v===all[0]))return '';
  if(suffix)return suffix;
  return first>average?'FL':first<average?'BL':null;
 }
 return c.tcv===left[0]*c.term&&!suffix?'':suffix||null;
}
/**
 * from: the salaries for the years left, starting with the season it applies to. to: the same years, moved around.
 * -> {ok, reason, total, least, schedule, moved:'FL'|'BL'|'', status, guaranteed}
 */
export function restructure({contractStatus,from,to}){
 const total=from.reduce((a,b)=>a+b,0),least=firstYearLeast(total),no=reason=>({ok:false,reason,total,least});
 if(from.length<2)return no('He needs at least two years left.');
 if(from.some(v=>!(v>0)))return no('His salary isn’t recorded for every year.');
 if(to.length!==from.length||to.some(v=>!Number.isInteger(v)||v%LIMITS.step))return no('Use whole thousands for every year.');
 if(to.some(v=>v<LIMITS.step))return no('Every year must be at least $1,000.');
 const sum=to.reduce((a,b)=>a+b,0);
 if(sum!==total)return no('The years must still add up to '+dollars(total)+'. They add up to '+dollars(sum)+'.');
 if(to[0]<least)return no('The first year must be at least '+dollars(least)+', 20% of the total.');
 if(to.every((v,i)=>v===from[i]))return no('That is his contract now.');
 const moved=to[0]<from[0]?'BL':to[0]>from[0]?'FL':'';
 return {ok:true,total,least,schedule:to.slice(),moved,status:baseStatus(contractStatus)+(moved?'-'+moved:''),guaranteed:guaranteeOf(total,to[0])};
}
const dollars=n=>(n<0?'−':'')+'$'+Math.abs(n).toLocaleString('en-US');
/** Can anything be moved at all? Every year needs $1,000 and the first needs 20%, so a $1,000-a-year contract can't change. */
export const canMove=from=>{const total=from.reduce((a,b)=>a+b,0);return from.length>=2&&from.every(v=>v>0)&&total-Math.max(firstYearLeast(total),LIMITS.step)>=LIMITS.step*(from.length-1)&&total>LIMITS.step*from.length;};
/** MFL's contract text after a restructure. The average and every note it doesn't own are kept word for word. null when there is no average to keep. */
export function restructuredText(text,r,season){
 const parts=String(text??'').split('|').map(s=>s.trim()).filter(Boolean),average=parts.map(p=>/^AAV\s+(.+)$/i.exec(p)?.[1]).find(Boolean);
 if(!average)return null;
 const kept=parts.filter(p=>!/^(CL\b|TCV\b|AAV\b|Y\d+\s*-|GTD\b|restructur)/i.test(p));
 return ['CL '+r.schedule.length,'TCV '+K(r.total),'AAV '+average.replace(/\s*\bY\d+\s*-.*$/i,''),r.schedule.map((v,i)=>'Y'+(i+1)+'-'+K(v)).join(', '),'GTD: '+K(r.guaranteed),...kept,'Restructured '+season].join('| ');
}
