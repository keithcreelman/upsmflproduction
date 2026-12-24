// A made-up league at any point of its playoffs, for the Playoffs tests and pictures. play: the winning seed of each finished game, by seed number
// {championship:{g1,g2,g3,g4,placement,third,final}, hawktuah:{…}}. Every pairing here is worked out on its own, not by the code under test.
import {season} from '../browser/sample_league.mjs';
export const GAMES=['g1','g2','g3','g4','placement','third','final'],WEEK={g1:15,g2:15,g3:16,g4:16,placement:16,third:17,final:17};
/** One side played out by hand from seven winners' choices (0 = the better seed wins): {pairs, winners, losers, order}. */
export function playOut(bits){
 const pairs={g1:[3,6],g2:[4,5]},winners={},losers={},go=(g,i)=>{const [a,b]=[...pairs[g]].sort((x,y)=>x-y);winners[g]=bits[i]?b:a;losers[g]=bits[i]?a:b;};
 go('g1',0);go('g2',1);
 const left=[winners.g1,winners.g2].sort((x,y)=>x-y);
 pairs.g4=[1,left[1]];pairs.g3=[2,left[0]];pairs.placement=[losers.g1,losers.g2];go('g3',2);go('g4',3);go('placement',4);
 pairs.third=[losers.g3,losers.g4];pairs.final=[winners.g3,winners.g4];go('third',5);go('final',6);
 return {pairs,winners,losers};
}
/** through: the last final week (14, 15, 16 or 17). bits: {championship, hawktuah}, seven choices each. change(s, ids) edits the copy before it is frozen. */
export function league({through=15,bits={championship:[0,0,0,0,0,0,0],hawktuah:[0,0,0,0,0,0,0]},scores=(week,seed,won)=>won?100+seed:90+seed,change=null}={}){
 const {s,ids}=season(),post={currentWeek:Math.min(17,through+1),completed:[],upcoming:[],...(through===17?{finalThrough:17}:{})};
 const side={championship:playOut(bits.championship),hawktuah:playOut(bits.hawktuah)},lineups=[];
 for(const [k,base] of [['championship',0],['hawktuah',6]])for(const g of GAMES){
  const week=WEEK[g];if(week>through+1)continue;
  const teams=side[k].pairs[g].map(n=>({n,id:ids[base+n-1]})).sort((a,b)=>a.id<b.id?-1:1),win=side[k].winners[g];
  if(week>through){post.upcoming.push({week,franchiseA:teams[0].id,franchiseB:teams[1].id});continue;}
  const pts=teams.map(t=>scores(week,t.n+base,t.n===win,g)),r=(x,y)=>x>y?'W':x<y?'L':'T';
  post.completed.push({week,franchiseA:teams[0].id,franchiseB:teams[1].id,pointsA:pts[0],pointsB:pts[1],resultA:r(pts[0],pts[1]),resultB:r(pts[1],pts[0])});
 }
 for(let week=15;week<=through;week++)ids.forEach(franchiseId=>{const g=post.completed.find(g=>g.week===week&&[g.franchiseA,g.franchiseB].includes(franchiseId));lineups.push({week,franchiseId,points:g?(g.franchiseA===franchiseId?g.pointsA:g.pointsB):80,players:[]});});
 const next={...s,postseason:post,postseasonLineups:{rows:lineups}};change?.(next,ids);
 return {s:next,ids};
}
/** This week's scores while games are on: points by franchise id; a team left out hasn't started. */
export const liveWeek=(ids,week,points)=>({week,readAt:0,teams:ids.map(franchiseId=>({franchiseId,started:franchiseId in points,points:points[franchiseId]??null,playing:2,toPlay:5,players:[]}))});
