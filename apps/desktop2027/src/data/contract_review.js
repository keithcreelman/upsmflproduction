// "Contract under review": when the word MFL recorded for a contract can't be right under the league's own rule. The record itself is never changed.
// After a restructure the word follows the direction the money moved: this year's salary raised is front-loaded, lowered is back-loaded, the same is neither.
// It says nothing about the shape of the years that are left, so a rising schedule marked front-loaded can be right. For a new deal the word follows the years
// themselves. Where the log doesn't hold the contract's own move, nothing can be judged and nothing is flagged.
import {CONTRACT_LOG} from './contract_log_2026.js';
import {unpackRow,nowDiffers} from './contract_log.js';

/** Contracts the league sent to its contract review, exactly as MFL recorded them. The flag goes as soon as the record is different. */
const SENT=Object.freeze([{player:'16185',type:'Vet-Ext2-FL',term:3,years:[1000,55000],why:'MFL records a front-loaded extension, but its years ($14,000, $1,000, $55,000) are not front-loaded.'}]);
const money=v=>'$'+v.toLocaleString('en-US');
const loadOf=type=>/-(FL|BL)$/i.exec(type??'')?.[1].toUpperCase()??null,WORD={FL:'front-loaded',BL:'back-loaded',null:'neither front-loaded nor back-loaded'};
const leftOf=c=>(c?.salarySchedule??[]).filter(v=>v!==null),same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]),mean=y=>y.reduce((a,b)=>a+b,0)/y.length;
/** What the word should be after one entry of the log, or undefined when the rule has no answer for it. */
export function expectedLoad(row){
 const y=row.now.years;if(!y?.length)return undefined;
 if(y.every(v=>v===y[0]))return null;   // loaded means uneven years, so level ones are neither, however they got there
 if(row.kind==='restructure')return !row.was?.years?.length?undefined:y[0]>row.was.years[0]?'FL':y[0]<row.was.years[0]?'BL':null;
 if(row.kind==='myac')return y.length<2?null:y[0]>mean(y)?'FL':y[0]<mean(y)?'BL':null;
 if(row.kind==='extension'&&/ext2/i.test(row.now.type??'')&&y.length>=2){const [a,b]=y.slice(-2);return a>b?'FL':a<b?'BL':null;}
 return undefined;
}
let kept=null;const log=()=>kept??=CONTRACT_LOG.rows.map(unpackRow);
/** Why this contract is under review, in one sentence, or null. rows: the season's contract log, newest first. */
export function reviewReason(c,rows=log()){
 if(!c||c.explicitSchedule===false)return null;const years=leftOf(c);
 const sent=SENT.find(s=>s.player===c.playerId&&s.type===c.contractStatus&&s.term===c.term&&same(s.years,years));if(sent)return sent.why;
 const row=rows.find(r=>r.player===c.playerId&&!r.void);if(!row||row.team!==c.franchiseId)return null;
 if(nowDiffers(row,rows,{...c,remainingYears:years.length})==='different')return 'The league’s contract log has '+row.now.years.map(money).join(', ')+' a year for this deal; MFL’s record has '+years.map(money).join(', ')+'.';
 if(!same(row.now.years,years))return null;
 const want=expectedLoad(row),said=loadOf(c.contractStatus);if(want===undefined||want===said)return null;
 return 'MFL’s record reads '+WORD[said]+', but '+(row.kind==='restructure'?'the restructure '+(want==='FL'?'raised':want==='BL'?'lowered':'did not change')+' this year’s salary, which makes it ':'its years make it ')+WORD[want]+'.';
}
