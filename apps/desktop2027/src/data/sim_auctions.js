// Standalone fictional auction rehearsal, not a current league auction, cap or transaction.
import {samplePlayers} from './sim_players.js';
import {SIM_FRANCHISES} from './sim_franchises.js';
export const AUCTION_EVENTS=Object.freeze(['Free Agent Auction','Expired Rookie Auction']);
export const AUCTION_OUTCOMES=Object.freeze(['Nominated','Leading','Outbid','Won','Lost']);
export const BID_RECEIPTS=Object.freeze(['Bid placed','Rejected','Not confirmed']);
export const INCREMENT=1000;
export function makeAuction(id,event=AUCTION_EVENTS[0]){
 const pool=samplePlayers(id).filter(p=>p.ownership==='Free agent');
 const rows=pool.slice(0,5).map((p,i)=>({...p,bid:(i+2)*INCREMENT,leader:i===0?id:SIM_FRANCHISES.find(f=>f.id!==id).id,bids:i+2,closes:i+1}));
 return {id,event,rows,pool,won:[{...pool[5],bid:3000,leader:id}],nominations:0,budget:40000,reserve:5000,maxima:new Map([[rows[0].key,5000]]),receipts:new Map(),pending:null};
}
export function spending(m){
 const wins=m.won.filter(r=>r.leader===m.id).reduce((s,r)=>s+r.bid,0);
 const committed=[...m.maxima.values()].reduce((s,v)=>s+v,0);
 return {wins,committed,available:m.pending?null:m.budget-m.reserve-wins-committed};
}
export function myStatus(m,row){
 if(m.receipts.get(row.key)==='Bid placed'&&row.leader!==m.id)return 'Outbid';
 return row.leader===m.id?'Leading':'Nominated';
}
export function priorCommitment(m,key){return m.maxima.has(key)?m.maxima.get(key):0;}
export function validateBid(m,key,amount){
 const r=m.rows.find(x=>x.key===key),old=priorCommitment(m,key);
 if(m.pending)return 'An earlier bid is not confirmed. Check status first.';
 if(!r)return 'This sample auction is closed or unavailable.';
 if(!Number.isSafeInteger(amount)||amount%INCREMENT!==0||amount<Math.max(r.bid+INCREMENT,old+INCREMENT))return 'Enter a higher whole increment.';
 if(amount>spending(m).available+old)return 'Exceeds the available rehearsal budget.';
 return null;
}
function applyBid(m,row,amount,outcome){
 m.receipts.set(row.key,'Bid placed');row.bids++;
 if(outcome==='outbid'){
  row.bid=amount+INCREMENT;row.leader=SIM_FRANCHISES.find(f=>f.id!==m.id).id;m.maxima.delete(row.key);
 }else{
  // A private raise while already leading changes only the private maximum.
  if(row.leader!==m.id)row.bid+=INCREMENT;
  row.leader=m.id;m.maxima.set(row.key,amount);
 }
}
export function rehearseBid(m,key,amount,outcome='leading'){
 const error=validateBid(m,key,amount);if(error)return {receipt:'Rejected',error};
 const row=m.rows.find(r=>r.key===key);
 if(outcome==='unconfirmed'){m.pending={key,amount};m.receipts.set(key,'Not confirmed');return {receipt:'Not confirmed'};}
 if(outcome==='rejected'){m.receipts.set(key,'Rejected');return {receipt:'Rejected',error:'Sample rule check rejected the request.'};}
 applyBid(m,row,amount,outcome);return {receipt:'Bid placed'};
}
export function checkBid(m,applied){
 if(!m.pending)return false;
 const {key,amount}=m.pending;m.pending=null;
 if(applied)applyBid(m,m.rows.find(r=>r.key===key),amount,'leading');
 else m.receipts.delete(key);
 return true;
}
export function availableNominations(m){return m.pool.filter(p=>!m.rows.some(r=>r.key===p.key)&&!m.won.some(r=>r.key===p.key));}
export function nominate(m,key){
 const p=availableNominations(m).find(x=>x.key===key);
 if(m.pending||!p||m.nominations>=2||spending(m).available<INCREMENT)return false;
 m.rows.push({...p,bid:INCREMENT,leader:m.id,bids:1,closes:24});
 m.maxima.set(key,INCREMENT);m.nominations++;return true;
}
export function franchiseTracker(m){
 return SIM_FRANCHISES.map(f=>({id:f.id,nominations:f.id===m.id?m.nominations:null,remaining:f.id===m.id?2-m.nominations:null,wins:m.won.filter(r=>r.leader===f.id).length,total:m.won.filter(r=>r.leader===f.id).reduce((s,r)=>s+r.bid,0)}));
}
