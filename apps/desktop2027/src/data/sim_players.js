// Deterministic sample research universe: the selected franchise's existing roster and invented free agents.
// It is not a league-wide player census. All rankings use the entire declared sample population.
import { sampleRoster, YEARS } from './sim_roster.js';
import { POSITIONS } from '../format/index.js';
export const SAMPLE_WEEKS=Object.freeze(Array.from({length:14},(_,i)=>i+1));
export const PPG_MINIMUM=7;
const TEAMS=['BUF','NE','KC','DET','PHI','SEA','BAL','DAL','SF','MIN','NYJ','ATL'];
export function samplePlayers(franchiseId){
  const own=sampleRoster(franchiseId).map(r=>({...r,key:'roster-'+r.id,ownership:'My roster'}));
  const free=POSITIONS.map((pos,i)=>({key:'free-'+i,name:'Sample Free Agent '+String.fromCharCode(65+i),pos,ownership:'Free agent',salaries:YEARS.map(()=>null),end:null,tag:false}));
  return [...own,...free].map((r,i)=>{
    const weeks=SAMPLE_WEEKS.map((w,j)=>i===38||((i%7===0)&&j>=6)||((i+j)%11===0)?null:((i*31+j*17)%241)/10);
    const played=weeks.filter(Number.isFinite);
    const points=played.length?Math.round(played.reduce((a,b)=>a+b,0)*10)/10:null;
    const injury=i===25?'Questionable':i===33?'Out':i===36?'Injured reserve':null;
    return {...r,team:TEAMS[i%TEAMS.length],weeks,points,games:played.length,ppg:played.length?points/played.length:null,injury,
      returnEstimate:i===36?'Through season end':null,returnSource:i===36?'Sample MFL date Feb 15, 2027':null};
  });
}
export function rankSamplePlayers(players,minimum=PPG_MINIMUM){
  const out=players.map(p=>({...p}));
  for(const pos of POSITIONS){
    const group=out.filter(p=>p.pos===pos);
    for(const [metric,rank,denom,predicate] of [
      ['points','pointsRank','pointsDenom',p=>Number.isFinite(p.points)],
      ['ppg','ppgRank','ppgDenom',p=>Number.isFinite(p.ppg)&&p.games>=minimum]
    ]){
      const eligible=group.filter(predicate).sort((a,b)=>b[metric]-a[metric]);
      for(const row of group){
        row[rank]=predicate(row)?1+eligible.filter(x=>x[metric]>row[metric]).length:null;
        row[denom]=eligible.length;
      }
    }
  }
  return out;
}
export function filterPlayers(players,{query='',position='all',ownership='all',injury='all'}={}){
  return players.filter(p=>p.name.toLowerCase().includes(query.trim().toLowerCase())&&
    (position==='all'||position===p.pos)&&(ownership==='all'||ownership===p.ownership)&&
    (injury==='all'||injury===p.injury));
}
export function rankText(rank,denom){return Number.isInteger(rank)?rank+' of '+denom:'Not available';}

// Last four scored games, not the last four NFL calendar weeks.
// Genuine zero scores count; absent games do not.
export function lastFourScoredPPG(player){
  const scores=player.weeks.filter(Number.isFinite).slice(-4);
  return scores.length?scores.reduce((sum,score)=>sum+score,0)/scores.length:null;
}
