// What one recorded move is called, whichever page it is on: a pick's name, a move's title and lines, and a trade read from either side.
import {franchiseById} from '../../data/sim_franchises.js';
import {amountOrUnknown} from '../../format/index.js';
const fname=id=>franchiseById(id).name;
export function pickLabel(ref){
 const [year,round,rest]=ref.slice(1).split('-');
 return ref[0]==='d'?year+' pick '+round+'.'+rest:year+' Round '+round+' pick ('+fname(rest)+')';
}
export function moveTitle(row){
 const {kind,added,removed}=row,money=row.amount===null?'':' · '+amountOrUnknown(row.amount);
 if(kind==='trade')return 'Trade with '+fname(row.partnerId);
 if(kind==='blindBid')return 'Blind bid won'+money;
 if(kind==='freeAgentAuction')return 'Free Agent Auction win'+money;
 if(kind==='expiredRookieAuction')return 'Expired Rookie Auction win'+money;
 if(kind==='draft')return 'Rookie Draft · '+pickLabel(removed[0]);
 if(kind==='ir')return 'Injured reserve';
 if(kind==='taxi')return 'Taxi squad';
 if(kind==='commissioner')return 'Commissioner roster entry';
 return added.length&&removed.length?'Free agent added, player released':added.length?'Free agent added':'Player released';
}
/** [label, refs] pairs. An empty trade side is said to be empty, never guessed. */
export function moveLines(row){
 const words={trade:['Received','Sent'],draft:['Selected',null],ir:['Placed on IR','Activated'],taxi:['Moved to taxi','Promoted']}[row.kind]??['Added',row.kind==='commissioner'?'Removed':'Released'];
 return [[words[0],row.added],[words[1],row.removed]].filter(([label,refs])=>label&&(refs.length||row.kind==='trade'));
}
/** The same trade read from the other side, so a franchise's own list always says what it sent and received. */
export const seenBy=(row,id)=>row.kind==='trade'&&row.partnerId===id?{...row,franchiseId:id,partnerId:row.franchiseId,added:row.removed,removed:row.added}:row;
const SIGNED=['blindBid','freeAgent','freeAgentAuction','expiredRookieAuction','draft'];
/** Players this move signed who are on that team now with no contract on record. Their terms are never worked out from anything else. */
export const unknownContracts=(row,known)=>SIGNED.includes(row.kind)?row.added.filter(x=>x[0]==='p').map(x=>known.get(x.slice(1))).filter(p=>p&&p.franchiseId===row.franchiseId&&!p.contract):[];
