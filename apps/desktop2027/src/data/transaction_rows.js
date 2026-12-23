// One record of MFL's transaction log, read strictly. The build (scripts/lib/transactions_snapshot.mjs) and the live update (src/live/overlay.js) both use this,
// so a move means the same thing in both. A record that isn't understood throws; nothing is guessed.
export const MOVE_KINDS=Object.freeze(['trade','blindBid','freeAgent','freeAgentAuction','expiredRookieAuction','draft','ir','taxi','commissioner']);
/** p<player> · f<year>-<round>-<original franchise> future pick · d<year>-<round>-<slot> official pick · m<dollars> traded salary */
export const REF=/^(?:p\d{1,10}|f20\d\d-[1-6]-00(?:0[1-9]|1[0-2])|d20\d\d-[1-6]-(?:0[1-9]|1[0-2])|m[1-9]\d{0,6})$/;
const refuse=why=>{throw Error('Transaction record refused: '+why);};
const SILENT=new Set(['LOCK_ALL_PLAYERS','UNLOCK_ALL_PLAYERS','BBID_AUTO_PROCESS_WAIVERS']);
const items=(text,why)=>{if(typeof text!=='string'||(text!==''&&!/^(?:[A-Z0-9_]+,)+$/.test(text)))refuse(why);return text.split(',').filter(Boolean);};
const players=(text,why)=>items(text,why).map(x=>/^\d{1,10}$/.test(x)?'p'+x:refuse(why));
const dollars=v=>/^[1-9]\d{0,6}$/.test(v)?Number(v):refuse('amount');
export function tradeAsset(token,season){
 let m;
 if(/^\d{1,10}$/.test(token))return 'p'+token;
 if((m=/^BB_(\d+)$/.exec(token)))return 'm'+dollars(m[1]);
 // MFL counts a current-year pick's round and slot from zero: DP_0_3 is pick 1.04.
 if((m=/^DP_(\d)_(\d{1,2})$/.exec(token))){const r='d'+season+'-'+(Number(m[1])+1)+'-'+String(Number(m[2])+1).padStart(2,'0');if(REF.test(r))return r;}
 if((m=/^FP_(\d{4})_(\d{4})_(\d)$/.exec(token))){const r='f'+m[2]+'-'+m[3]+'-'+m[1];if(REF.test(r))return r;}
 return refuse('unknown trade asset');
}
/** null: nothing to show · 'bid': an open-auction bid, counted but never shown · otherwise the move. winKind(at): which auction was on then. */
export function moveOf(t,{ids,season,winKind}){
 if(SILENT.has(t.type)){if(t.franchise!=='')refuse('league-wide record names a franchise');return null;}
 const at=/^\d{10}$/.test(t.timestamp)?Number(t.timestamp):refuse('time');
 if(!ids.has(t.franchise))refuse('unknown franchise');
 if(t.by_commish!==undefined&&t.by_commish!=='1')refuse('commissioner marker');
 const row={at,kind:null,franchiseId:t.franchise,partnerId:null,added:[],removed:[],amount:null,byCommissioner:t.by_commish==='1'};
 const parts=typeof t.transaction==='string'?t.transaction.split('|'):[];
 const shape=n=>{if(parts.length!==n)refuse('record shape: '+t.type);};
 if(t.type==='AUCTION_BID'||t.type==='AUCTION_INIT')return 'bid';
 if(t.type==='TRADE'){
  // A side that sent nothing is a lone comma. The commissioner's three-team trades are logged as two-team records, some one-sided.
  if(!ids.has(t.franchise2)||t.franchise2===t.franchise)refuse('trade partner');
  const side=s=>s===','?[]:items(s,'trade assets').map(x=>tradeAsset(x,season));
  Object.assign(row,{kind:'trade',partnerId:t.franchise2,removed:side(t.franchise1_gave_up),added:side(t.franchise2_gave_up)});
 }else if(t.type==='BBID_WAIVER'){shape(3);Object.assign(row,{kind:'blindBid',added:players(parts[0],'blind bid'),amount:dollars(parts[1]),removed:players(parts[2],'blind bid')});if(row.added.length!==1)refuse('blind bid');}
 else if(t.type==='FREE_AGENT'||t.type==='LOAD_ROSTERS'){shape(2);Object.assign(row,{kind:t.type==='FREE_AGENT'?'freeAgent':'commissioner',added:players(parts[0],'roster move'),removed:players(parts[1],'roster move')});if(row.kind==='commissioner'&&!row.byCommissioner)refuse('roster load without the commissioner marker');}
 else if(t.type==='AUCTION_WON'){shape(3);Object.assign(row,{kind:winKind(at),added:players(parts[0]+',','auction win'),amount:dollars(parts[1])});}
 // added = moved onto the list (IR or taxi squad); removed = moved back to the active roster
 else if(t.type==='IR')Object.assign(row,{kind:'ir',added:players(t.deactivated,'IR move'),removed:players(t.activated,'IR move')});
 else if(t.type==='TAXI')Object.assign(row,{kind:'taxi',added:players(t.demoted,'taxi move'),removed:players(t.promoted,'taxi move')});
 else refuse('unknown record type');
 if(!row.added.length&&!row.removed.length)refuse('empty move');
 return row;
}
