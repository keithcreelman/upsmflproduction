// "If the season ended today": who would be seeded where before the last regular week is final, and what is already certain. Pure, no page code.
// Order, by the league's rules: a division goes by record, division record, the games between the teams that are level, Points For, then All-Play. The four winners
// are in, and the best two by All-Play take their byes. Two wild cards go by All-Play, Points For, then the games between two teams that are level. Seeds 3 to 6,
// and the six teams outside, go by All-Play, then Points For. A tie the rules don't settle is named and never decided here.
// What is certain holds in every finish that is still possible. Teams' remaining games are taken one team at a time and every tie as open, so a place can be
// called certain late, never wrongly. tests/playoffs_today.check.mjs holds it against the released site's own clinching rules.
import {formatOf} from '../../../data/playoffs_rules.js';
import {seasonRows,scheduledGames,has,resultOf,otherTeam} from '../../league/season_model.js';
const share=(w,l,t)=>w+l+t?(w+t/2)/(w+l+t):0,near=(a,b)=>Math.abs(a-b)<1e-9,PLACES=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
/** Best first by the steps given. Teams the steps leave level are reported in open, as one group. */
function ranked(rows,steps,open){
 const by=(a,b)=>{for(const f of steps){const d=f(b,rows)-f(a,rows);if(!near(d,0))return d;}return 0;},out=[...rows].sort((a,b)=>by(a,b)||(a.franchiseId<b.franchiseId?-1:1));
 for(let i=0;i+1<out.length;i++)if(by(out[i],out[i+1])===0)open.push([i,out[i].franchiseId,out[i+1].franchiseId]);
 return out;
}
/** divisions: {franchiseId: name}. null when this copy can't say: no finished week, seeds already set, or a division missing. */
export function ifToday(s,divisions){
 // the last regular week is the league's own for that season: a copy without the schedule must not read as if no week were left
 const through=s.throughWeek,format=formatOf(s.season),last=format?format.firstWeek-1:null;if(!through||s.seeds||last===null||through>last)return null;
 const rows=seasonRows(s),by=new Map(rows.map(r=>[r.franchiseId,r])),names=[...new Set(rows.map(r=>divisions?.[r.franchiseId]))];
 if(rows.length!==12||names.length!==4||names.some(n=>!n||rows.filter(r=>divisions[r.franchiseId]===n).length!==3)||rows.some(r=>r.allPlayPct===null))return null;
 const games=s.matchups,met=(a,list)=>{let w=0,l=0,t=0;for(const g of games)if(has(g,a)&&list(otherTeam(g,a))){const r=resultOf(g,a);if(r==='W')w++;else if(r==='L')l++;else t++;}return share(w,l,t);};
 const record=r=>share(r.wins,r.losses,r.ties),ap=r=>r.allPlayPct,points=r=>Math.round(r.pointsFor*10),open=[];
 const winners=names.map(n=>{
  const own=rows.filter(r=>divisions[r.franchiseId]===n),div=r=>met(r.franchiseId,o=>divisions[o]===n),best=Math.max(...own.map(record)),level=own.filter(r=>near(record(r),best)),top=Math.max(...level.map(div)),two=level.filter(r=>near(div(r),top));
  // How games between three level teams count isn't settled by any league record.
  if(two.length===3){open.push({kind:'division',ids:two.map(r=>r.franchiseId)});return two.sort((a,b)=>ap(b)-ap(a)||points(b)-points(a))[0];}
  const left=[],sorted=ranked(two,[(r,all)=>met(r.franchiseId,o=>all.some(x=>x.franchiseId===o&&o!==r.franchiseId)),points,ap],left);
  if(left.some(([i])=>i===0))open.push({kind:'division',ids:two.map(r=>r.franchiseId)});return sorted[0];
 });
 const tie=(kind,list,test=()=>true)=>{for(const [i,a,b] of list)if(test(i))open.push({kind,ids:[a,b]});};
 const bye=[],byes=ranked(winners,[ap],bye);tie('bye',bye,i=>i<=1);
 const wild=[],pool=ranked(rows.filter(r=>!winners.includes(r)),[ap,points,(r,all)=>{const same=all.filter(x=>near(ap(x),ap(r))&&points(x)===points(r));return same.length===2?met(r.franchiseId,o=>same.some(x=>x.franchiseId===o&&o!==r.franchiseId)):0;}],wild);tie('wild card',wild,i=>i===1);
 const mid=[],rest=ranked([...byes.slice(2),...pool.slice(0,2)],[ap,points],mid);tie('seed',mid);
 const low=[],out=ranked(pool.slice(2),[ap,points],low);tie('seed',low);
 const seeds={championship:[...byes.slice(0,2),...rest].map(r=>r.franchiseId),hawktuah:out.map(r=>r.franchiseId)};
 return {through,last,weeksLeft:last-through,seeds,open,sure:certain(s,rows,by,divisions,seeds,last)};
}
/** Map id -> {x: in the playoffs, z: a bye, e: outside them, low: a bye on the other side, y: division won, reach: a finish that puts the team in exists}. */
function certain(s,rows,by,divisions,seeds,last){
 const weeks=PLACES(s.throughWeek+1,last),left=11*weeks.length,known=weeks.every(w=>scheduledGames(s,w).length);
 const T=rows.map(r=>{const more=known?weeks.reduce((n,w)=>n+scheduledGames(s,w).filter(g=>has(g,r.franchiseId)).length,0):0,played=r.wins+r.losses+r.ties;
  return {id:r.franchiseId,div:divisions[r.franchiseId],lo:2*r.allPlayWins+r.allPlayTies,hi:2*r.allPlayWins+r.allPlayTies+2*left,games:played+more,won:2*r.wins+r.ties,most:2*r.wins+r.ties+2*more};});
 const divs=[...new Set(T.map(t=>t.div))],mates=t=>T.filter(o=>o.div===t.div&&o!==t),beats=(a,b)=>known&&a.won*b.games>b.most*a.games;
 const can=t=>!known||!mates(t).some(o=>beats(o,t)),sureWin=t=>known&&mates(t).every(o=>beats(t,o)),could=d=>T.filter(t=>t.div===d&&can(t));
 const out=new Map();
 for(const t of T){
  const y=sureWin(t),threat=divs.filter(d=>d!==t.div&&could(d).some(o=>o.hi>=t.lo)).length;
  let above=0,below=0;
  for(const d of divs){
   const near=T.filter(o=>o.div===d&&o!==t&&o.hi>=t.lo),others=could(d).filter(o=>o!==t);if(near.length)above+=near.length-(others.length&&others.every(o=>near.includes(o))?1:0);
   const ahead=T.filter(o=>o.div===d&&o!==t&&o.lo>t.hi);if(ahead.length)below+=ahead.length-(could(d).some(o=>ahead.includes(o))?1:0);
  }
  out.set(t.id,{y,z:y&&threat<=1,x:y||above<=1,e:!can(t)&&below>=2,low:false,reach:false});
 }
 for(const t of T){const mine=out.get(t.id);
  // Outside for sure, with four others outside for sure and behind it whatever happens.
  mine.low=mine.e&&T.filter(o=>o!==t&&out.get(o.id).e&&o.hi<t.lo).length>=4;
  // One finish that puts it in on All-Play alone: it wins every game left, one other team keeps the other wild card,
  // and the rest score lowest each week, the strongest of them lowest of all.
  if(!mine.x&&!mine.e&&!seeds.championship.includes(t.id)){const winners=new Set(seeds.championship.filter(id=>out.get(id).y)),rivals=T.filter(o=>o!==t&&!winners.has(o.id)).sort((a,b)=>b.lo-a.lo).slice(1);
   mine.reach=winners.size===4&&rivals.every((o,i)=>o.lo+2*i*weeks.length<t.hi);}
 }
 return out;
}
/** First-round places a team can still land on, or null when it could be on either side. */
export const placesToday=(today,id)=>{const c=today.sure.get(id);return c.z?PLACES(9,12):c.x?PLACES(7,12):c.low?PLACES(1,4):c.e?PLACES(1,6):null;};
/** What is certain about a team, in the page's words. */
export function standsToday(today,id){
 const c=today.sure.get(id),inside=today.seeds.championship.includes(id),spots=6-[...today.sure.values()].filter(v=>v.x).length;
 return c.z?'Clinched a bye':c.x?'In the playoffs, seed can change':c.low?'Clinched a bye here':c.e?'Seed can change':inside?'Not clinched':c.reach?(spots===1?'Can still take the last playoff spot':'Can still make the playoffs'):'Not ruled out yet';
}
