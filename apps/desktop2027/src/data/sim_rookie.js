// Fictional rookie prospects and isolated mock draft. Not a league draft order, eligibility service or transaction.
import {ROOKIE_SCHEDULE,rookieSlotLabel,rookieContract,rookieSalaryRange} from '../format/index.js';
import {SIM_FRANCHISES} from './sim_franchises.js';
import {sampleOfficeRecords} from './sim_front_office.js';
import {YEARS} from './sim_roster.js';
export const DRAFT_STATES=Object.freeze(['Available','Selected','Selection pending','On a UPS roster','Restricted','Not verified']);
export const DRAFT_REASONS=Object.freeze(['Eligible in this sample','A selection is confirmed in this sample','Awaiting confirmation in this sample','Already rostered in this sample','Not permitted for this pick','Insufficient source data']);
const POS=['QB','RB','WR','TE','DL','LB','DB','PK','PN'];
const TEAMS=['BUF','NE','KC','DET','PHI','SEA','BAL','DAL','SF','MIN','NYJ','ATL'];
export const DRAFT_YEAR=YEARS[1];
export const ROUND_SIX=Object.freeze(['DL','LB','DB','PK','PN']);
export function sampleProspects(){
 return Array.from({length:90},(_,i)=>({id:i+1,name:'Sample Prospect '+String(i+1).padStart(2,'0'),pos:i===87?null:POS[i%POS.length],team:TEAMS[i%TEAMS.length],college:'Sample College '+String(i%12+1),nflSlot:i<72?rookieSlotLabel({round:Math.floor(i/12)+1,pick:i%12+1}):null,rostered:i===88,pending:i===89}));
}
export function sampleOrder(viewingId){
 const index=SIM_FRANCHISES.findIndex(f=>f.id===viewingId);
 const ordered=SIM_FRANCHISES.slice(index).concat(SIM_FRANCHISES.slice(0,index));
 return Array.from({length:ROOKIE_SCHEDULE.rounds*ROOKIE_SCHEDULE.picksPerRound},(_,i)=>{
  const round=Math.floor(i/12)+1,pick=i%12+1;
  return {slot:rookieSlotLabel({round,pick}),round,pick,franchiseId:ordered[i%12].id};
 });
}
export function makeMock(viewingId,{room=false,round=1}={}){
 const order=sampleOrder(viewingId),players=sampleProspects(),picks=[];
 const start=room?12:(round-1)*12;
 // Room and Round 6 rehearsal use hypothetical earlier selections, not actual league records.
 for(let i=0;i<start;i++)picks.push({...order[i],playerId:players[i].id});
 return {order,picks,room};
}
export function currentPick(mock){return mock.order[mock.picks.length]??null;}
export function draftStatus(p,mock){
 if(mock.picks.some(s=>s.playerId===p.id))return 'Selected';
 if(p.rostered)return 'On a UPS roster';
 if(p.pending)return 'Selection pending';
 if(!p.pos)return 'Not verified';
 if(currentPick(mock)?.round===6&&!ROUND_SIX.includes(p.pos))return 'Restricted';
 return 'Available';
}
export function selectMock(mock,playerId,expectedSlot){
 const pick=currentPick(mock),p=sampleProspects().find(x=>x.id===playerId);
 if(mock.room||!pick||pick.slot!==expectedSlot||!p||draftStatus(p,mock)!=='Available')return null;
 const entry={...pick,playerId};
 mock.picks.push(entry);
 return entry;
}
export function projectedPickCosts(id){
 const picks=sampleOfficeRecords(id).picks.filter(p=>p.year===DRAFT_YEAR);
 const rows=picks.map(p=>({...p,range:p.status==='Forfeited'?null:rookieSalaryRange(p.round)}));
 const used=rows.filter(p=>p.range);
 return {rows,min:used.reduce((s,p)=>s+p.range.min,0),max:used.reduce((s,p)=>s+p.range.max,0),count:used.length};
}
export function contractForPick(slot){return rookieContract(slot);}
