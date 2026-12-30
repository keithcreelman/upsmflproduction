// The league as MFL would show it after it opens the next season, made from this season's real, saved contracts: every player with a year left moves up one year, everyone
// else's contract ends. Nothing here is asked of MFL; each answer goes through the page's own reader (src/live/reads.js), so a change of shape there shows up here.
import {execFileSync} from 'node:child_process';
import {APP} from './files.mjs';
import {PINS} from '../../scripts/lib/source_pins.mjs';
import {readPinnedProjection} from '../../scripts/lib/hosted_snapshot.mjs';
import {createReads} from '../../src/live/reads.js';
import {overlay} from '../../src/live/overlay.js';
import {parseContract} from '../../src/data/contract_text.js';
import {chargesDue} from '../../src/data/cap_season.js';
import {easternDay} from '../../src/data/cap_team.js';
const raw=name=>JSON.parse(execFileSync('git',['show',PINS.commit+':'+PINS.folder+'/'+name+'.json'],{cwd:APP,encoding:'utf8',maxBuffer:1<<28}));
export const S=readPinnedProjection(APP),IDS=[...new Set(S.rosters.rows.map(r=>r.franchiseId))].sort(),SEASON=S.season,NEXT=SEASON+1;
const ROSTERS=raw('rosters').rosters.franchise,arr=x=>x==null?[]:Array.isArray(x)?x:[x];
export const at=text=>Date.parse(text);
/** Late in March: MFL has opened the new season and the contracts have rolled over. */
export const MARCH=at(NEXT+'-03-20T16:00:00Z');
const STATUS={ROSTER:'active',INJURED_RESERVE:'ir',TAXI_SQUAD:'taxi'},ready=(data,readAt)=>({state:'ready',data,readAt,why:''});
/** This season's own answers, unchanged since the saved copy. */
export function nowReads(readAt=MARCH){
 const named=new Map(S.rosters.rows.map(r=>[r.playerId,r])),sums=new Map(S.contracts.summaries.map(c=>[c.franchiseId,c]));
 return {rosters:ready({week:null,teams:ROSTERS.map(t=>({id:t.id,starters:null,players:t.player.map(p=>({id:p.id,name:named.get(p.id).name,position:named.get(p.id).position,nflTeam:named.get(p.id).nflTeam,status:STATUS[p.status]}))}))},readAt),
  contracts:ready({salaryCap:sums.get(IDS[0]).capSetting,teams:ROSTERS.map(t=>({id:t.id,salaryTotal:sums.get(t.id).reportedSalary,salariesAgree:true,salariesMissing:0,players:t.player.map(p=>({id:p.id,salary:Number(p.salary),years:Number(p.contractYear),type:p.contractStatus,terms:p.contractInfo}))}))},readAt)};
}
/** Each team's charges for the new season: made up, a different amount for each, and one team with a credit. */
export const CHARGES=Object.fromEntries(IDS.map((id,i)=>[id,i===3?-2000:1500*(i+1)]));
/** Someone each team cut whose penalty is certain, if there is one: its charge is for him. */
const OWED=Object.fromEntries(IDS.map(id=>[id,chargesDue(S,id,easternDay).sure[0]]));
/** MFL's four lists for the new season. ended: how it shows a contract that is over: 'gone', 'zero' (no years left) or 'blank'. */
export function rolled({ended='gone'}={}){
 const over=p=>ended==='zero'?{...p,contractYear:'0'}:{id:p.id,status:p.status,salary:'',contractYear:'',contractStatus:'',contractInfo:''};
 const teams=ROSTERS.map(t=>({id:t.id,player:t.player.flatMap(p=>{
  const c=parseContract(p,SEASON);if(c.remainingYears===1)return ended==='gone'?[]:[over(p)];
  // an average written for two seasons keeps only the one still to come
  return [{...p,contractYear:String(c.remainingYears-1),salary:String(c.salarySchedule[1]),contractInfo:p.contractInfo.replace(/AAV\s+[^|]*,\s*([^|,]+)/i,'AAV $1')}];
 })}));
 return structuredClone({league:{league:{salaryCapAmount:'300000',franchises:{franchise:IDS.map(id=>({id}))}}},rosters:{rosters:{franchise:teams}},
  players:{players:{player:S.rosters.rows.map(r=>({id:r.playerId,name:r.name,position:r.position,team:r.nflTeam??'FA'}))}},
  salaryAdjustments:{salaryAdjustments:{salaryAdjustment:IDS.map((id,i)=>({franchise_id:id,amount:String(CHARGES[id]),description:`UPS drop penalty Player ${i} ${CHARGES[id]} id:${OWED[id]??900000+i}_1790000000`,timestamp:String(MARCH/1000-86400)}))}},transactions:{transactions:{}}});
}
export const teamIn=(m,id)=>m.rosters.rosters.franchise.find(t=>t.id===id);
export const playerIn=(m,id)=>m.rosters.rosters.franchise.flatMap(t=>t.player).find(p=>p.id===id);
export const addMove=(m,...rows)=>{m.transactions.transactions={transaction:[...rows,...arr(m.transactions.transactions.transaction)]};return m;};
/** One of MFL's own records. */
export const move=(type,franchise,when,rest)=>({type,franchise,timestamp:String(at(when)/1000),...rest});
/** What the page's own reader makes of the league server's answers. active: the season the server says is open, or null when it can't say. down: lists that don't load. */
export async function newSeason(m,{active=NEXT,down=[],now=MARCH,asked=[]}={}){
 const phone={connected:true,cfg:{season:String(SEASON),leagueId:'74598'},U:{submit:{token:()=>''}},loader:{urls:{}},notOffered:()=>false,standing:()=>'out',answers:{},
  read:async(path,fields={})=>{asked.push([path,fields.TYPE??null,fields.YEAR??null]);if(path==='/api/active-season')return active===null?{status:503,body:{ok:false,error:'season_unresolved'}}:{status:200,body:{ok:true,season:String(active)}};return down.includes(fields.TYPE)?{status:502,body:null}:{status:200,body:structuredClone(m[fields.TYPE])};}};
 return createReads({phone,now:()=>now}).load('newSeason');
}
/** The league data the pages would have. more: what overlay() takes. */
export const turned=async(m,o={})=>overlay(S,{...nowReads(o.now),newSeason:await newSeason(m,o)},{memory:o.memory??{},contractLog:o.log??null,charges:o.charges??null});
