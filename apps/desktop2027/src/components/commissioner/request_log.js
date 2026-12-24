// The off-season request log: what an owner asked for, what was decided, and whether it was entered on MFL. The same record serves the owner's receipt, the
// commissioner's queue and the history. Pure code, no storage and no network.
//   received is not accepted, accepted is not entered, and entered isn't done until MFL was checked
//   a line is never edited or removed: a change is a new line with its own time
//   the earlier request is always looked at first
export const STEPS=Object.freeze({received:['accepted','declined','withdrawn'],accepted:['entered','withdrawn'],entered:['checked','not_confirmed'],not_confirmed:['checked','not_made'],not_made:['entered','withdrawn'],declined:[],withdrawn:[],checked:[]});
export const STEP_WORDS=Object.freeze({received:'Received',accepted:'Accepted',declined:'Declined',withdrawn:'Withdrawn',entered:'Entered on MFL, not checked',not_confirmed:'Not confirmed',not_made:'Not on MFL',checked:'Done. MFL shows it'});
export const HOW=Object.freeze(['UPS site','League message','Discord message','Email','Text','In person or by phone']);
const words=v=>typeof v==='string'?v.trim():'';
export function createLog({now=Date.now,first=1}={}){
 const lines=[];let next=first;
 const latest=number=>lines.filter(l=>l.number===number).at(-1)??null;
 const refuse=why=>({ok:false,why});
 return {
  /** {receivedAt, team, playerId?, player, type, terms, how, replaces?} -> {ok, number} or {ok:false, why} */
  receive(r){
   if(!/^\d{4}$/.test(r.team??''))return refuse('Choose the team.');if(!words(r.player))return refuse('Name the player.');if(!words(r.type))return refuse('Choose the kind of request.');if(!words(r.terms))return refuse('Write the terms in full.');
   if(!HOW.includes(r.how))return refuse('Say how it arrived.');if(!Number.isFinite(r.receivedAt)||r.receivedAt>now())return refuse('Give the time it arrived. It can’t be later than now.');
   if(r.replaces!=null){const old=latest(r.replaces);if(!old||old.team!==r.team)return refuse('The request it replaces isn’t one of this team’s.');if(!STEPS[old.step].includes('withdrawn'))return refuse('That request can’t be replaced now: '+STEP_WORDS[old.step]+'.');this.move(r.replaces,'withdrawn',{reason:'Replaced by request '+next});}
   const number=next++;lines.push(Object.freeze({number,step:'received',at:now(),receivedAt:r.receivedAt,team:r.team,playerId:r.playerId??null,player:words(r.player),type:words(r.type),terms:words(r.terms),how:r.how,replaces:r.replaces??null,reason:null}));return {ok:true,number};
  },
  move(number,step,{reason=''}={}){
   const old=latest(number);if(!old)return refuse('There is no request with that number.');if(!STEPS[old.step].includes(step))return refuse('It can’t go from “'+STEP_WORDS[old.step]+'” to “'+STEP_WORDS[step]+'”.');
   if(['declined','withdrawn'].includes(step)&&!words(reason))return refuse('Give a reason.');
   lines.push(Object.freeze({...old,step,at:now(),reason:words(reason)||null}));return {ok:true,number};
  },
  /** Each request as it stands, the earliest received first. */
  open:()=>[...new Set(lines.map(l=>l.number))].map(latest).filter(l=>STEPS[l.step].length).sort((a,b)=>a.receivedAt-b.receivedAt||a.number-b.number),
  closed:()=>[...new Set(lines.map(l=>l.number))].map(latest).filter(l=>!STEPS[l.step].length).sort((a,b)=>b.at-a.at),
  lines:number=>lines.filter(l=>number===undefined||l.number===number),
  /** Other open requests about the same player that came in before this one. */
  earlier(number){const me=latest(number);return me?this.open().filter(l=>l.number!==number&&l.player===me.player&&(l.receivedAt<me.receivedAt||l.receivedAt===me.receivedAt&&l.number<me.number)):[];}
 };
}
