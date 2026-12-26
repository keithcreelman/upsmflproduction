// Where next year's picks can still land, and what they would cost. Pure data. The places come from the Playoffs tab's own rules: the last playoff
// games set Rounds 1 to 5, the same order every round. Nothing here is the official order: that is MFL's list, once the commissioner sets it.
import {PICKS} from '../../data/playoffs_rules.js';
import {KEYS,inGame,currentView,firstRoundPlaces} from '../game_day/playoffs/model.js';
import {ROOKIE_SCHEDULE,rookieSalary,rookieSalaryRange} from '../../format/index.js';
/** Rounds whose order the playoffs set. Round 6 has its own random draw. */
export const PLAYOFF_ROUNDS=Object.freeze([1,2,3,4,5]);
const GAMES=['g1','g2','placement','g4','g3','final','third'];
/** Plays a bracket to the end. A game with a winner keeps it; choose({game,a,b,high}) names the winner of any other. -> Map id -> first-round place */
export function playOut(side,choose){
 const {seeds,games}=side,at=id=>seeds.indexOf(id),out=new Map();
 const won=(id,a,b)=>{const g=games[id];return g.winner&&inGame(g,a)&&inGame(g,b)?g.winner:choose({game:id,a,b,high:at(a)<at(b)?a:b});};
 const last=(id,a,b)=>{const w=won(id,a,b);out.set(w,PICKS[side.key][id][0]);out.set(w===a?b:a,PICKS[side.key][id][1]);};
 const w1=won('g1',seeds[2],seeds[5]),w2=won('g2',seeds[3],seeds[4]);
 last('placement',w1===seeds[2]?seeds[5]:seeds[2],w2===seeds[3]?seeds[4]:seeds[3]);
 let [low,other]=[w1,w2].sort((a,b)=>at(b)-at(a));if(side.offRule)[low,other]=[other,low];   // Round 2 is reseeded: the top seed plays the lowest seed left
 const x=won('g4',seeds[0],low),y=won('g3',seeds[1],other);
 last('final',x,y);last('third',x===low?seeds[0]:low,y===other?seeds[1]:other);
 return out;
}
/** Every way a bracket can still end, each once. */
export function allEndings(side){
 const out=new Map();
 for(let n=0;n<2**GAMES.length;n++){const end=playOut(side,({game,a,b})=>n>>GAMES.indexOf(game)&1?a:b);out.set([...end].sort().join(),end);}
 return [...out.values()];
}
/** One full first round, team by place 1 to 12. choose picks the winners of unplayed games. null before the playoff teams are set. */
export function oneOrder(view,choose){
 if(!view.sides)return null;
 const at=new Map(KEYS.flatMap(k=>[...playOut(view.sides[k],choose)].map(([id,place])=>[place,id])));
 return Array.from({length:ROOKIE_SCHEDULE.picksPerRound},(_,i)=>at.get(i+1));
}
/** Every first round that can still happen, for the cap planner: one list for each bracket, each entry {team id: place}. The two brackets don't affect
 *  each other. null until the playoff teams are set, and when the bracket can't be read. */
export function firstEndings(snapshot,now){
 if(snapshot?.seeds?.rows?.length!==12||!snapshot.postseason||!snapshot.rows)return null;
 const view=currentView(snapshot,null,now);
 return view.sides?KEYS.map(k=>allEndings(view.sides[k]).map(end=>Object.fromEntries(end))):null;
}
/** The lowest and highest salary a set of first-round picks can come to together. Two picks never land on the same place. */
export function firstRoundCost(view,originals){
 const total=list=>list.reduce((n,slot)=>n+rookieSalary({round:1,pick:slot}),0);
 if(!originals.length)return {min:0,max:0};
 if(!view.sides){const n=originals.length,all=Array.from({length:ROOKIE_SCHEDULE.picksPerRound},(_,i)=>i+1);return {min:total(all.slice(-n)),max:total(all.slice(0,n))};}
 let min=0,max=0;
 for(const key of KEYS){const side=view.sides[key],mine=originals.filter(id=>side.seeds.includes(id));if(!mine.length)continue;
  const sums=allEndings(side).map(end=>total(mine.map(id=>end.get(id))));min+=Math.min(...sums);max+=Math.max(...sums);}
 return {min,max};
}
/** What one pick can cost, from the places still open to the team that earned it. */
export function pickRange(round,places){
 if(round!==1||!places)return rookieSalaryRange(round);
 const all=places.map(n=>rookieSalary({round,pick:n}));return {min:Math.min(...all),max:Math.max(...all)};
}
/** The picks a team holds next year, each with who earned it, where it can land and what it can cost. Its own Round 6 pick is last: it can't be traded.
 *  {year, rows, traded, min, max, top (Round 1 alone), later (Rounds 2 to 6)}. Totals are for one season. */
export function draftPlan(snapshot,franchiseId,now=Date.now()/1000){
 const view=currentView(snapshot,franchiseId,now),places=firstRoundPlaces(view),year=snapshot.season+1,all=snapshot.draft.inventory.filter(p=>p.year===year),last=ROOKIE_SCHEDULE.rounds;
 const row=p=>{const at=places.get(p.originalFranchiseId)??{places:null,state:'unknown'};return {...p,own:p.originalFranchiseId===franchiseId,...at,range:pickRange(p.round,at.places),tradeable:true};};
 const order=(a,b)=>a.round-b.round||(a.places?.[0]??99)-(b.places?.[0]??99)||a.originalFranchiseId.localeCompare(b.originalFranchiseId);
 const held=all.filter(p=>p.holderFranchiseId===franchiseId).map(row).sort(order),traded=all.filter(p=>p.originalFranchiseId===franchiseId&&p.holderFranchiseId!==franchiseId).map(row).sort(order);
 const six={year,round:last,originalFranchiseId:franchiseId,holderFranchiseId:franchiseId,own:true,places:null,state:'draw',range:rookieSalaryRange(last),tradeable:false};
 const top=firstRoundCost(view,held.filter(p=>p.round===1).map(p=>p.originalFranchiseId)),later=[...held,six].filter(p=>p.round>1).reduce((n,p)=>n+p.range.min,0);
 return {view,year,rows:[...held,six],traded,top,later,min:top.min+later,max:top.max+later};
}
/** Every team's place for next year's draft, best pick first, and who holds each of its picks. */
export function orderBoard(snapshot,now=Date.now()/1000){
 const view=currentView(snapshot,null,now),places=firstRoundPlaces(view),year=snapshot.season+1,holder=new Map(snapshot.draft.inventory.filter(p=>p.year===year).map(p=>[p.originalFranchiseId+':'+p.round,p.holderFranchiseId]));
 const rows=[...places].map(([id,at],i)=>({franchiseId:id,...at,i,cells:PLAYOFF_ROUNDS.map(round=>({round,holder:holder.get(id+':'+round)??null}))}));
 return {view,year,rows:rows.sort((a,b)=>(a.places?.[0]??99)-(b.places?.[0]??99)||(a.places&&b.places?a.places.length-b.places.length:a.i-b.i)||a.i-b.i)};
}
/** A team's own picks two years out. Every team has all six until trading for that draft opens, so they are known by rule. Costs are the round's. */
export const laterPicks=season=>Array.from({length:ROOKIE_SCHEDULE.rounds},(_,i)=>({year:season+2,round:i+1,range:rookieSalaryRange(i+1),tradeable:i+1<ROOKIE_SCHEDULE.rounds}));
