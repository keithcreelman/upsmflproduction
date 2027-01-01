// Cap adjustments: what each MFL entry is, and the plan-year totals. Pure functions, no page code.
//
// Copied from apps/mobile2027/src/lib/adjust.js at commit 6180ab9d (classify, detailOf, etDate, parseTeamRows and commitments).
// tests/front_office_real.check.mjs runs the original beside this copy.
// A category needs an exact match of a machine-written entry. Anything else with a good amount and team is "Other". An entry that can't be read is
// counted as unverified: never $0 and never "Other". A player is named only by his own ID or by the reviewed list, never from the text.
import {reviewedName} from './cap_reviewed_names.js';
export const CATEGORIES=Object.freeze(['Cut Penalty','Traded Salary','FA Auction Fine','Rounding','Other']);
const P_TRADE=/^UPS traded salary settlement \(([A-Za-z0-9_. -]{1,60})\): net [+-]?\d+(?:\.\d+)?K$/;
const P_ROUND=/^UPS drop penalty rounding (.+) -?\d+(?:\.\d+)? id:ups_drop_rounding_\d{4}_\d{4}$/;
const P_RULE2=/^UPS RULE 2 missed nomination (\d{4}-\d{2}-\d{2}) offense (\d+)(?: id:\S+)?$/;
const P_CUT=/^UPS drop penalty (.+) -?\d+(?:\.\d+)? id:(\S+)$/;
const K_PLAYER=/^(\d{1,9})_(\d{10})$/,K_ADDDROP=/^adddrop\d{4}_\d+\.\d+$/;
export function amountOf(v){
 if(typeof v==='number')return Number.isFinite(v)?v:null;
 return typeof v==='string'&&/^-?\d+(?:\.\d+)?$/.test(v.trim())?Number(v.trim()):null;
}
export function classify(text){
 const s=typeof text==='string'?text.trim():'';
 if(!s)return null;
 if(P_TRADE.test(s))return {category:'Traded Salary',idForm:null,playerId:null};
 if(P_ROUND.test(s))return {category:'Rounding',idForm:null,playerId:null};
 if(P_RULE2.test(s))return {category:'FA Auction Fine',idForm:null,playerId:null};
 const m=P_CUT.exec(s);
 if(m){
  const p=K_PLAYER.exec(m[2]);
  if(p)return {category:'Cut Penalty',idForm:'player',playerId:p[1],key:m[2]};
  if(K_ADDDROP.test(m[2]))return {category:'Cut Penalty',idForm:'adddrop',playerId:null,key:m[2]};
 }
 return null;
}
export function detailOf(text,category){
 const s=typeof text==='string'?text.trim():'';
 let m;
 if(category==='FA Auction Fine'&&(m=P_RULE2.exec(s)))return {kind:'rule2_missed_nomination',date:m[1],nth:Number(m[2])};
 if(category==='Traded Salary'&&(m=P_TRADE.exec(s)))return {kind:/^3-way /.test(m[1])?'three_team':'trade'};
 return null;
}
const DAY=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
/** Unix time -> the Eastern calendar day, or null when it isn't a plausible time. */
export function etDate(v){
 const n=typeof v==='number'?v:typeof v==='string'&&/^\d{10,13}$/.test(v.trim())?Number(v.trim()):NaN;
 if(!Number.isInteger(n))return null;
 const sec=n>=1e11?n/1000:n;
 if(!(sec>=1500000000&&sec<=2000000000))return null;
 const p=Object.fromEntries(DAY.formatToParts(new Date(Math.floor(sec)*1000)).map(x=>[x.type,x.value]));
 return p.year+'-'+p.month+'-'+p.day;
}
const pad4=v=>{const d=String(v??'').trim();return /^\d{1,4}$/.test(d)?d.padStart(4,'0'):'';};
/** One team's entries. rows: [{amount, franchise_id, explanation, posted?}]; o: {fid, season, total, resolveName(id)}. */
export function parseTeamRows(rows,o){
 const res={season:o.season,items:[],unverified:0,duplicates:0,byCategory:Object.fromEntries(CATEGORIES.map(c=>[c,0])),total:0,reconciled:false,mismatch:null},seen=new Set();
 if(!Array.isArray(rows))return {...res,mismatch:'no adjustment rows were read',unavailable:true};
 for(const r of rows){
  const amount=amountOf(r?.amount);
  if(amount===null||pad4(r?.franchise_id)!==o.fid||!(o.season>=2000)){res.unverified++;continue;}
  const text=typeof r.explanation==='string'?r.explanation.trim():'',c=classify(text),token=c?.key??(/ id:(\S+)/.exec(text)||[])[1]??null;
  if(token){const k=token+'|'+amount;if(seen.has(k)){res.duplicates++;continue;}seen.add(k);}   // the same machine-written entry twice is one entry
  const item={category:c?c.category:'Other',amount,season:o.season,playerId:null,playerName:null,nameSource:null,cutDate:null,detail:c?detailOf(text,c.category):null};
  if(c?.idForm==='player'){
   item.playerId=c.playerId;
   const name=o.resolveName?.(c.playerId);
   if(name){item.playerName=name;item.nameSource='direct';}
   item.cutDate=etDate(Number(K_PLAYER.exec(c.key)[2]));
  }else if(c?.idForm==='adddrop'){
   const known=reviewedName(c.key,o.fid,o.season,amount);
   if(known)Object.assign(item,{playerId:known.id,playerName:known.name,nameSource:'reviewed_mapping',cutDate:known.cutDate});
  }
  if(r.posted!==undefined)item.posted=etDate(r.posted);
  res.items.push(item);
 }
 for(const it of res.items){res.byCategory[it.category]+=it.amount;res.total+=it.amount;}
 const expected=amountOf(o.total);
 if(expected===null)res.mismatch='no total to reconcile to';
 else if(res.unverified)res.mismatch=res.unverified+' record'+(res.unverified===1?'':'s')+' could not be verified';
 else if(Math.abs(res.total-expected)>0.5)res.mismatch='the items do not add up to the total';
 else res.reconciled=true;
 return res;
}
/**
 * What the contracts count for each season: active in full, taxi $0, injured reserve half this season and in full later.
 * A season with an amount that isn't recorded is incomplete, never counted as $0. adjustments: [this season, next season], null when unknown.
 */
export function commitments(players,season,adjustments=[],years=3){
 return Array.from({length:years},(_,k)=>{
  let salary=0,missing=0,count=0;
  for(const p of players){
   if(!p.years?.length){missing++;continue;}
   if(k>=p.years.length)continue;
   if(!Number.isFinite(p.years[k])){missing++;continue;}
   if(p.status==='taxi')continue;
   salary+=p.status==='ir'&&k===0?p.years[k]/2:p.years[k];count++;
  }
  const adjustment=Number.isFinite(adjustments[k])?adjustments[k]:null;
  return {year:season+k,salary,missing,count,adjustment,total:missing===0&&adjustment!==null?salary+adjustment:null};
 });
}
