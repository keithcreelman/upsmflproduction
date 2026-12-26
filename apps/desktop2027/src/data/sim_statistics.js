// Research calculations over the exact Players sample universe, never over filtered display rows.
import { samplePlayers, rankSamplePlayers, PPG_MINIMUM, SAMPLE_WEEKS } from './sim_players.js';
import { YEARS } from './sim_roster.js';
export const STAT_SECTIONS=Object.freeze(['Player stats','Weekly finishes','Movers','Opportunity','Waiver','Escalation','Value','Consistency','Records','Methods']);
export function statisticsPopulation(franchiseId){return rankSamplePlayers(samplePlayers(franchiseId));}
export function weeklyFinish(population,player,index){
  const score=player.weeks[index];
  if(!Number.isFinite(score))return {rank:null,denom:population.filter(p=>p.pos===player.pos&&Number.isFinite(p.weeks[index])).length};
  const scores=population.filter(p=>p.pos===player.pos&&Number.isFinite(p.weeks[index])).map(p=>p.weeks[index]);
  return {rank:1+scores.filter(s=>s>score).length,denom:scores.length};
}
export function scoreWindow(player,start,end){
  const scored=player.weeks.slice(start,end).filter(Number.isFinite);
  const total=scored.length?Math.round(scored.reduce((a,b)=>a+b,0)*10)/10:null;
  return {games:scored.length,total,ppg:scored.length?total/scored.length:null};
}
export function researchRow(p){
  const scored=p.weeks.filter(Number.isFinite);
  const prior=scoreWindow(p,SAMPLE_WEEKS.length-8,SAMPLE_WEEKS.length-4);
  const recent=scoreWindow(p,SAMPLE_WEEKS.length-4,SAMPLE_WEEKS.length);
  return {...p,prior:prior.ppg,recent:recent.ppg,priorGames:prior.games,recentGames:recent.games,
    move:Number.isFinite(prior.ppg)&&Number.isFinite(recent.ppg)?recent.ppg-prior.ppg:null,
    low:scored.length?Math.min(...scored):null,high:scored.length?Math.max(...scored):null,
    value:Number.isFinite(p.points)&&Number.isFinite(p.salaries[0])&&p.salaries[0]>0?p.points/(p.salaries[0]/1000):null,
    escalation:Number.isFinite(p.salaries[0])&&Number.isFinite(p.salaries[1])?p.salaries[1]-p.salaries[0]:null,
    finalYear:p.end===YEARS[0]};
}
export function displayStatistics(population,{position='all',query='',mine='all',minimum=false}={}){
  return population.filter(p=>(position==='all'||p.pos===position)&&p.name.toLowerCase().includes(query.trim().toLowerCase())&&
    (mine==='all'||p.ownership===mine)&&(!minimum||p.games>=PPG_MINIMUM));
}
