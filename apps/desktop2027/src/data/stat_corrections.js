// The one record of weekly scores MFL changed after they were first published, and what each change did. Every page that marks a changed score reads this.
// The list is a comparison of saved MFL scores: the same week read on two dates. Only what those two reads show is recorded. MFL is the authority for UPS scoring,
// so a changed MFL score is never called an official NFL correction unless that was confirmed separately. Pure data: no page code and no reads.
import {ranks} from './statistics_model.js';
import {figures} from './player_index.js';
/** The four types, in the words every page uses. */
export const CHANGE_TYPES=Object.freeze([
 ['Official scoring correction','An official stat correction, independently confirmed.'],['MFL score updated','An existing MFL score changed.'],
 ['MFL score added','A previously missing MFL score appeared.'],['UPS data correction','A UPS calculation or data issue was corrected.']]);
// [season, week, first read, later read, [player number, original score or null, revised score]..., players whose original has only one saved source]
// MFL's own weekly results from the first read cover the players on a UPS roster that week, and each of those originals matches them. The rest come from one saved comparison and nothing else confirms them. Week 15's originals are all in the saved December 23 read of every player.
const READS=[
 [2026,14,'2026-12-15','2026-12-18',[['15484',8.5,7.5],['17822',2.6,2.1],['16667',8,7.5],['15875',7.4,6.6],['14467',14,13],['10816',5.5,6],['16018',13.8,13],['15742',9,9.2],['16266',10.5,12],['16485',3,3.5],['17560',14,14.5],['17844',null,1.5],['16152',34.4,34.6],['14253',null,0.5],['14412',11.5,12],['17621',4.5,5],['15436',null,2.9],['17843',null,1]],['15484','17822','14467','10816','16018','16485','17844','14253','17621','15436','17843']],
 [2026,15,'2026-12-23','2026-12-24',[['12988',3.6,4.4],['16284',5,5.5],['16664',13.5,13],['17851',null,3.5],['17852',null,0.8],['17853',null,1.5]],[]],
];
/** The first read anything was compared with. Changes before it were never looked for. */
export const COMPARED_SINCE=READS[0][2];
/** Every change: {id, season, week, original, revised, first, found, type, checked}. checked: a saved MFL read shows the original. */
export const CHANGES=Object.freeze(READS.flatMap(([season,week,first,found,list,alone])=>list.map(([id,original,revised])=>Object.freeze({id,season,week,original,revised,first,found,type:original===null?'MFL score added':'MFL score updated',checked:!alone.includes(id)}))));
/** The changes inside the weeks an index covers, by player, and only where the page's score still is the revised one: Map(id → [change]). */
export function changesFor(index){
 const out=new Map();
 for(const c of CHANGES)if(c.season===index.season&&c.week>=(index.from??1)&&c.week<=(index.to??index.regularThrough)&&index.byId.get(c.id)?.allWeeks[c.week-1]===c.revised)out.set(c.id,[...(out.get(c.id)??[]),c]);
 return out;
}
const tied=(all,r)=>r?(all.filter(x=>x?.rank===r.rank).length>1?'T-':'')+r.rank:null;
/** Games, points, PPG and both places at the position over the regular season, from any set of weeks. */
function season(index,pos,weeksOf){
 const group=index.players.filter(p=>p.pos===pos),list=group.map(p=>figures(weeksOf(p).slice(0,index.regularThrough))),byPoints=ranks(list.map(f=>f.points)),byAverage=ranks(list.map(f=>f.games>=index.ppgMinimum?f.ppg:null));
 return new Map(group.map((p,i)=>[p.id,{games:list[i].games,ppg:list[i].ppg,pointsRank:tied(byPoints,byPoints[i]),ppgRank:tied(byAverage,byAverage[i])}]));
}
/** How many points a change moved a score by. A score MFL added had none before it, so all of its points are new. */
export const moveOf=c=>c.original===null?c.revised:c.revised-c.original;
/** What a week's changes did to a team's score, in tenths. A team none of them touched moved by nothing. */
const movedBy=(net,id)=>net.has(id)?net.get(id):0;
/**
 * Whether a set of regular-season changes could have moved a playoff seed. net: tenths of a point, by team. Seeds come from results, All-Play and points for, so when every result, every
 * week-long comparison between two teams and the season's order by points for are the same with and without the changes, no seed moved, whichever tiebreaker applied. True, or null when that can't be shown.
 */
export function seedsUnmoved({net,matches,rows,teams}){
 const now=new Map(matches.flatMap(m=>[[m.franchiseA,m.pointsA],[m.franchiseB,m.pointsB]])),season=new Map((rows??[]).map(r=>[r.franchiseId,r.pointsFor])),tenths=v=>Math.round(10*v),was=(m,id)=>tenths(m.get(id))-movedBy(net,id);
 if(!teams||[now,season].some(m=>m.size!==teams||[...m.values()].some(v=>!Number.isFinite(v))))return null;
 const ids=[...now.keys()],same=m=>ids.every(a=>ids.every(b=>Math.sign(tenths(m.get(a))-tenths(m.get(b)))===Math.sign(was(m,a)-was(m,b))));
 return same(now)&&same(season)?true:null;
}
/** Every change with what it did: {...change, p, before, after, finish, line, games: [{opponent, before, after, against, result, changed}], net, seedsSame}. seedsSame: true when no seed moved, null when that isn't known. before and after are the regular season; null for a playoff week, which it never counts. */
export function changeEffects(index,snapshot){
 const list=CHANGES.filter(c=>c.season===index.season&&index.byId.get(c.id)?.allWeeks[c.week-1]===c.revised),groups=new Map(),out=[];
 for(const c of list){const key=c.week+'|'+c.found;groups.set(key,[...(groups.get(key)??[]),c]);}
 for(const batch of groups.values()){
  const {week}=batch[0],was=new Map(batch.map(c=>[c.id,c.original])),old=p=>was.has(p.id)?p.allWeeks.map((v,i)=>i===week-1?was.get(p.id):v):p.allWeeks,regular=week<=index.regularThrough,memo=new Map();
  const both=pos=>{if(!memo.has(pos))memo.set(pos,[season(index,pos,old),season(index,pos,p=>p.allWeeks)]);return memo.get(pos);};
  // Every started change moves its team's score. All of the week's changes were found together, so a team's earlier score is today's without any of them.
  const net=new Map();for(const c of batch){const l=index.byId.get(c.id).lineups[week-1];if(l?.started)net.set(l.franchiseId,movedBy(net,l.franchiseId)+Math.round(10*moveOf(c)));}
  const matches=[...(snapshot.matchups??[]),...(snapshot.postseason?.completed??[])].filter(m=>m.week===week),result=(a,b)=>a>b?'W':a<b?'L':'T',seedsSame=regular?seedsUnmoved({net,matches,rows:snapshot.rows,teams:snapshot.rows?.length}):null;
  for(const c of batch){
   const p=index.byId.get(c.id),line=p.lineups[week-1]??null,[before,after]=regular?both(p.pos).map(m=>m.get(c.id)):[null,null],moved=line?.started?net.get(line.franchiseId)/10:null;
   const games=line?.started?matches.filter(m=>m.franchiseA===line.franchiseId||m.franchiseB===line.franchiseId).map(m=>{const home=m.franchiseA===line.franchiseId,now=home?m.pointsA:m.pointsB,against=home?m.pointsB:m.pointsA,opponent=home?m.franchiseB:m.franchiseA,then=Math.round(10*now-10*moved)/10,theirs=Math.round(10*against-movedBy(net,opponent))/10;
    return {opponent,before:then,after:now,against,result:result(now,against),changed:result(now,against)!==result(then,theirs)};}):[];
   const finish=p.finishes[week-1];out.push(Object.freeze({...c,p,before,after,finish:finish.place,line,games,net:moved,seedsSame}));
  }
 }
 return out.sort((a,b)=>b.week-a.week||Math.abs(moveOf(b))-Math.abs(moveOf(a))||(a.p.name??'').localeCompare(b.p.name??''));
}
