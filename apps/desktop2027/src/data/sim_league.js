// Independent, completed-season replay. No actual historical standings, transactions, bracket or owner records.
import {SIM_FRANCHISES} from './sim_franchises.js';
import {homeFixtures} from './sim_scenarios.js';
export const DIVISIONS=Object.freeze(['Division A','Division B','Division C','Division D']);
export const SEASON=2026, WEEKS=14;
export const REPORT_CATEGORIES=Object.freeze(['League and owner history','Rivalries and competitive performance','Rookie Draft','Auctions','Trades','Financials','Statistics & Methods']);
export const REPORTS=Object.freeze([
 ['Championships and finishes',0,'History › Champions'],['Season archive and brackets',0,'History › Season archive'],['Owner careers and records',0,'History › Owner careers'],['Division cycles',0,'History › Season archive'],
 ['Head-to-head and rivalries',1,'History › Rivalries'],['All-Play',1,'Standings › All-Play'],['Roster scoring by position',1,'Statistics'],
 ['Draft history',2,'Rookie Draft › History'],['Owner draft tendencies',2,'Rookie Draft › History'],['Free Agent Auction results',3,'Auctions › Results'],['Market index and auction history',3,'Auctions › History'],
 ['Trade history and partners',4,'League › Transactions'],['Trade results',4,'League › Transactions'],['Contract ledger',5,'Front Office'],['Salary adjustments',5,'Front Office'],['Commitments',5,'Front Office'],
 ['Stat Corrections',6,'Statistics'],['Forecast history',6,'Standings › Forecast history'],['Forecast method and replay',6,'Standings › Forecast history'],['Advanced analytics',6,'Statistics']
].map(([name,category,destination])=>({name,category:REPORT_CATEGORIES[category],destination,coverage:null,status:'Not available in this build'})));
const ids=SIM_FRANCHISES.map(f=>f.id);
const division=id=>DIVISIONS[Math.floor(ids.indexOf(id)/3)];
function pairRound(n){const ring=ids.slice(1),shift=n%ring.length,order=[ids[0],...ring.slice(shift),...ring.slice(0,shift)];return Array.from({length:6},(_,i)=>[order[i],order[order.length-1-i]]);}
export function seasonReplay(){
 const rows=ids.map((id,i)=>({id,division:division(id),w:0,l:0,t:0,dw:0,dl:0,dt:0,aw:0,al:0,at:0,pf:0,pa:0,matchPoints:0,weekly:[],index:i}));
 const games=[];
 const byId=id=>rows.find(r=>r.id===id);
 function outcome(a,b,prefix,x,y){const k=x>y?'w':x<y?'l':'t',j=x>y?'l':x<y?'w':'t';a[prefix+k]++;b[prefix+j]++;}
 for(let week=1;week<=WEEKS;week++){
  const points=Object.fromEntries(ids.map((id,i)=>[id,140+((i*137+week*97+i*week*19)%170)+i/10]));
  for(const r of rows){r.weekly.push(points[r.id]);r.pf+=points[r.id];}
  for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++)outcome(byId(ids[i]),byId(ids[j]),'a',points[ids[i]],points[ids[j]]);
  for(let k=0;k<(week<=9?3:2);k++)for(const [a,b] of pairRound((week*3+k)%11)){
   const ra=byId(a),rb=byId(b),x=points[a],y=points[b];outcome(ra,rb,'',x,y);if(ra.division===rb.division)outcome(ra,rb,'d',x,y);ra.pa+=y;rb.pa+=x;ra.matchPoints+=x;rb.matchPoints+=y;games.push({week,a,b,x,y});
  }
 }
 const compareRecord=(a,b)=>b.w-a.w||b.t-a.t||b.pf-a.pf;
 const compareAll=(a,b)=>b.aw-a.aw||b.at-a.at||b.pf-a.pf;
 const byRecord=[...rows].sort(compareRecord),byAll=[...rows].sort(compareAll);
 const winners=DIVISIONS.map(d=>byRecord.find(r=>r.division===d)).sort(compareAll);
 const wild=byAll.filter(r=>!winners.includes(r)).slice(0,2);
 const bracket=[...winners.slice(0,2),...[...winners.slice(2),...wild].sort(compareAll)];
 const rest=byAll.filter(r=>!bracket.includes(r));
 [...bracket,...rest].forEach((r,i)=>{r.seed=i<6?String(i+1):'H'+(i-5);r.seedOrder=i+1;r.divWinner=winners.includes(r);r.recordRank=byRecord.indexOf(r)+1;r.allRank=byAll.indexOf(r)+1;r.status=i<2?'Division winner · bye':i<6?(r.divWinner?'Division winner':'Wild card'):i<8?'Round 1 bye':'Round 1';r.allPct=(r.aw+r.at/2)/(r.aw+r.al+r.at);r.ppw=r.pf/WEEKS;r.avgOpp=r.pa/(r.w+r.l+r.t);r.avgDiff=(r.matchPoints-r.pa)/(r.w+r.l+r.t);});
 return {rows:[...bracket,...rest],games};
}
export function sampleBracket(rows,placement=false){
 const group=rows.slice(placement?6:0,placement?12:6);
 return [{round:'Round 1',matches:[[group[2],group[5]],[group[3],group[4]]]}, {round:'Semifinals',matches:[[group[0],null],[group[1],null]]},{round:'Final',matches:[[null,null]]}];
}
export function samplePulse(id){return homeFixtures(id).pulse;}
export function sampleIssue(id){return homeFixtures(id).center;}
