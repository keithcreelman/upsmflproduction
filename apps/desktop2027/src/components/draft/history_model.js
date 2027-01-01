// How past Rookie Drafts turned out: counts and recorded points only. No rating, grade, hit rate or expected value, because none has been checked.
// A season that hasn't been played or isn't on record is null, never 0. A past pick belongs to the owner who made it, whatever the team is called today.
import {ROOKIE_SCHEDULE} from '../../format/index.js';
import {draftPosition,slotLabel} from './draft_model.js';
export const GROUP=Object.freeze({QB:'QB',RB:'RB',WR:'WR',TE:'TE',DL:'DL',LB:'LB',DB:'DB',PK:'PK and PN',PN:'PK and PN'});
export const GROUPS=Object.freeze(['QB','RB','WR','TE','DL','LB','DB','PK and PN']);
const keyOf=p=>p.year+'-'+p.round+'-'+p.slot;
/** The team that earned a pick, under the name it had in the season that earned it: the one before the draft. null when the record can't say. */
export const earnedName=(book,p)=>p.earnedBy?book?.teams?.[p.year-1]?.[p.earnedBy]?.[0]??null:null;
/** {name, kept}: that name, and whether the same owner still had the team at the draft, told by owner and never by comparing names. null when either season isn't on record. */
export function earnerOf(book,p){
 const name=earnedName(book,p),was=book?.teams?.[p.year-1]?.[p.earnedBy]?.[1],then=book?.teams?.[p.year]?.[p.earnedBy]?.[1];
 return name&&was&&then?{name,kept:was===then}:null;
}
/** The name after "via", everywhere it is shown: the franchise a pick belonged to before any trade, never the last one that sold it. It is the name that team had
 *  then when its owner has changed since. null when the team that has the pick now is the one it started with. slot: {season, round, pick, holder}. nameOf: a team's
 *  name today. original: who held it when the draft opened, for a draft the record doesn't cover. Round 6 is drawn, so nobody earned those. No page code here. */
export function firstOwner(book,{season,round,pick,holder,original=null},nameOf){
 const p=(book?.picks??[]).find(p=>p.year===season&&p.round===round&&p.slot===pick&&p.earnedBy)??null,id=p?.earnedBy??original;if(!id||id===holder)return null;
 const was=p&&earnerOf(book,p);return was&&!was.kept?was.name:nameOf(id);
}
/** The league's recorded picks, each with its owner and its seasons from the longer record. seasons: [[points, weeks scored, weeks started, position finish] | null, x3].
 *  untraced: the trades on record don't lead from the team that earned it to the team that used it. ownerChanged: the same team used it, under a new owner.
 *  due: how many of its three rookie seasons are over. total: three-season points, only when all three are on record. */
export function pastPicks(history,book){
 const more=new Map((book?.picks??[]).map(p=>[keyOf(p),p]));
 return history.map(p=>{
  const m=more.get(keyOf(p)),seasons=m?.seasons??[null,null,null],due=book?Math.max(0,Math.min(3,book.through-p.year+1)):0;
  return {...p,label:slotLabel(p),pos:draftPosition(p.position),franchiseId:p.franchiseId??m?.franchiseId??null,teamName:p.teamName??(m?.franchiseId?book.teams[p.year]?.[m.franchiseId]?.[0]??null:null),owner:m?.owner??p.todaysTeamId??null,
   earnedBy:m?.earnedBy??null,moves:m?.moves??null,untraced:Boolean(m?.untraced),ownerChanged:Boolean(m?.earnedBy)&&m.earnedBy===m.franchiseId&&earnerOf(book,m)?.kept===false,seasons,due,total:seasons.every(Boolean)?Math.round(seasons.reduce((n,s)=>n+s[0],0)*10)/10:null};
 });
}
export function median(list){if(!list.length)return null;const s=[...list].sort((a,b)=>a-b),m=s.length>>1;return s.length%2?s[m]:Math.round((s[m-1]+s[m])*5)/10;}
/** One line for each group of picks that have three recorded seasons: how many, the middle total, how many never scored, and the best. */
function line(picks){
 const known=picks.filter(p=>p.total!==null),best=known.reduce((a,p)=>!a||p.total>a.total?p:a,null);
 return {picks:picks.length,known:known.length,middle:median(known.map(p=>p.total)),none:known.filter(p=>p.seasons.every(s=>s[1]===0)).length,best};
}
export const byRound=picks=>Array.from({length:ROOKIE_SCHEDULE.rounds},(_,i)=>({round:i+1,...line(picks.filter(p=>p.round===i+1))})).filter(r=>r.picks);
export const bySlot=(picks,round)=>Array.from({length:ROOKIE_SCHEDULE.picksPerRound},(_,i)=>({round,slot:i+1,label:slotLabel({round,slot:i+1}),...line(picks.filter(p=>p.round===round&&p.slot===i+1))})).filter(r=>r.picks);
export function groupCounts(picks){const out=Object.fromEntries(GROUPS.map(g=>[g,0]));let unknown=0;for(const p of picks)if(p.pos)out[GROUP[p.pos]]++;else unknown++;return {...out,unknown};}
/** The seasons and team names behind an owner who has left: "The Bash Bros, 2018 to 2022". */
export function formerLabel(teams,picks){
 const own=teams.filter(([y])=>picks.some(p=>p.year===y)),used=own.length?own:teams,names=[...new Set(used.map(t=>t[2]))],[a,z]=[used[0][0],used.at(-1)[0]];
 return names.at(-1)+(names.length>1?' (also '+names.slice(0,-1).join(', ')+')':'')+', '+(a===z?a:a+' to '+z);
}
/** Who drafted what, one row per owner: today's teams first, then owners who have left, by most picks. first: positions of first-round picks. */
export function ownerRows(picks,book){
 const by=new Map();for(const p of picks)if(p.owner)(by.get(p.owner)??by.set(p.owner,[]).get(p.owner)).push(p);
 return [...by].map(([owner,list])=>({owner,former:owner[0]==='x',label:owner[0]==='x'?formerLabel(book.former[owner],list):null,drafts:new Set(list.map(p=>p.year)).size,picks:list.length,first:list.filter(p=>p.round===1).length,
  byTrade:list.filter(p=>p.earnedBy&&p.earnedBy!==p.franchiseId).length,traceable:list.filter(p=>p.earnedBy).length,groups:groupCounts(list),middle:line(list).middle,known:line(list).known,list})).sort((a,b)=>a.former-b.former||b.picks-a.picks||a.owner.localeCompare(b.owner));
}
/** One owner beside the whole league, round by round, as counts: {round, picks, mine:{QB:n}, league:{QB:n}, leaguePicks}. */
export const ownerByRound=(picks,owner)=>Array.from({length:ROOKIE_SCHEDULE.rounds},(_,i)=>{const all=picks.filter(p=>p.round===i+1),mine=all.filter(p=>p.owner===owner);return {round:i+1,picks:mine.length,mine:groupCounts(mine),league:groupCounts(all),leaguePicks:all.length};}).filter(r=>r.leaguePicks);
/** Who picked where in Round 6, one row a season, newest first. Round 6 began in 2018. */
export function sixOrders(picks){
 return [...new Set(picks.filter(p=>p.round===6).map(p=>p.year))].sort((a,b)=>b-a).map(year=>({year,slots:Array.from({length:ROOKIE_SCHEDULE.picksPerRound},(_,i)=>picks.find(p=>p.year===year&&p.round===6&&p.slot===i+1)??null)}));
}
/** Whether an order is just the teams' MFL numbers, 1 to 12. That is a fact about how it came out, and the page says so. */
export const matchesTeamNumbers=o=>o.slots.every((p,i)=>p?.franchiseId===String(i+1).padStart(4,'0'));
/** Where one team has landed in the Round 6 order: [[year, slot]]. */
export const sixPlaces=(picks,owner)=>picks.filter(p=>p.round===6&&p.owner===owner).map(p=>[p.year,p.slot]).sort((a,b)=>b[0]-a[0]);
/** Who had a franchise at a moment: the seasons whose owner it could have been. Two only when the day of a change of owner isn't on record. */
export function seasonsAt(book,id,at,date){
 const year=+date.slice(0,4);
 for(const [first,when,sure] of book.changes?.[id]??[]){
  if(when===null){if(year===first&&date<sure)return [first-1,first];}
  else if(at>=when&&year===first-1)return [first];else if(at<when&&year===first)return [first-1];
 }
 return [year];
}
/** {name, owner} of a franchise at a moment. Both names and no owner when the record can't say which. */
export function heldAt(book,id,at,date){
 const had=seasonsAt(book,id,at,date).map(y=>book.teams[y]?.[id]??null);
 return had.some(x=>!x)?{name:null,owner:null}:had.length===1?{name:had[0][0],owner:had[0][1]}:{name:had.map(x=>x[0]).join(' or '),owner:null};
}
/** Every recorded trade that moved a pick, newest first: {at, year, draftDay, sides:[{id, name, owner, gave:[item]}]}. Each side is the owner on that day. item: {kind:'future'|'pick'|'player'|'money', ...} */
export function pickTrades(book){
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}),used=new Map(book.picks.map(p=>[keyOf(p),p]));
 const item=(x,at,date)=>{
  if(x[0]==='f'){const [,y,r,id]=/^f(\d+)-(\d)-(\d+)$/.exec(x);return {kind:'future',year:+y,round:+r,original:id,originalName:heldAt(book,id,at,date).name};}
  if(x[0]==='d'){const [,y,r,s]=/^d(\d+)-(\d)-(\d+)$/.exec(x);return {kind:'pick',year:+y,round:+r,slot:+s,made:used.get(+y+'-'+r+'-'+ +s)??null};}
  if(x[0]==='m')return {kind:'money',amount:+x.slice(1)};
  const p=book.trades.players[x.slice(1)];return {kind:'player',id:x.slice(1),name:p?.[0]??null,position:p?.[1]??null};
 };
 return book.trades.rows.map(([at,a,b,gave,got])=>{const date=day.format(new Date(at*1000)),year=+date.slice(0,4),who=(id,list)=>({id,...heldAt(book,id,at,date),gave:list.map(x=>item(x,at,date))});
  return {at,date,year,draftDay:book.days[year]===date,sides:[who(a,gave),who(b,got)]};}).reverse();
}
/** The drafts a trade's picks belong to. */
export const draftsIn=t=>[...new Set(t.sides.flatMap(s=>s.gave).filter(i=>i.year).map(i=>i.year))].sort();
