// What stands in the way of a lineup, worked out once for every page that says it. Game Day and Home's alerts both ask here, so they can't disagree. Pure: nothing is asked or drawn.
import {weekModel} from './week_model.js';
import {nflTeam} from '../../format/index.js';
import {CURRENT_RULES,playerLock,unlikelyToPlay,listingText,listingRule,noticeOf} from './rules.js';
/** What the lineup rules need to know about this team this week, from the page's live reads. null when its roster or lineup didn't load. */
export function contextOf(model,id){
 const t=model.read?.teams?.find(t=>t.id===id),team=model.team(id),starters=model.later?team?.starterIds:t?.starters;if(!t?.players||!starters||!team)return null;
 return {players:t.players.map(p=>({id:p.id,name:team.lines.get(p.id)?.name??p.name,pos:team.lines.get(p.id)?.pos??p.position,status:p.status,nflTeam:p.nflTeam,bye:p.bye})),games:model.games,week:model.week,currentWeek:model.read.week,now:model.lockNow,submitted:starters.slice(),
  begun:x=>['playing','over','ended','final'].includes(team.lines.get(x)?.state),projected:x=>team.lines.get(x)?.proj??null,injury:x=>team.lines.get(x)?.injury??null,injuriesKnown:model.injuriesRead,injuriesAt:model.injuriesRead?model.snapshot.live.injuries:null};   // a list that came with the saved copy says nothing about today
}
/** The three things an owner has to look at: spots with nobody in them, starters on a bye, and starters listed out or doubtful whose game hasn't started. ids: who starts. */
export function lineupAttention(ids,ctx){
 const byId=new Map(ctx.players.map(p=>[p.id,p])),lock=id=>playerLock(byId.get(id),ctx).state,name=id=>byId.get(id)?.name??'MFL player '+id;
 const bye=ids.filter(id=>lock(id)==='bye'),out=ids.filter(id=>!['bye','locked'].includes(lock(id))&&!ctx.begun(id)&&unlikelyToPlay(ctx.injury(id)));
 return {empty:Math.max(0,CURRENT_RULES.count-ids.length),bye:bye.map(id=>({id,name:name(id)})),out:out.map(id=>({id,name:name(id),listed:listingText(ctx.injury(id)),rule:listingRule(ctx.injury(id),noticeOf(byId.get(id),ctx))}))};
}
const STATUS={ROSTER:'active',INJURED_RESERVE:'ir',TAXI_SQUAD:'taxi'};
/** The rosters read as the league data holds it, for a page drawn without the read itself. */
const rostersIn=(s,week,byes)=>({week,teams:(s.liveLineups?.rows??[]).map(l=>({id:l.franchiseId,starters:l.starters,players:(s.rosters?.rows??[]).filter(r=>r.franchiseId===l.franchiseId).map(r=>({id:r.playerId,name:r.name,position:r.position,nflTeam:r.nflTeam??null,status:STATUS[r.rosterStatus]??null,bye:byes(r)}))}))});
/** The lineup MFL has for this team this week, looked at the same way. rosters, games: the live reads' data, when the page has them. null when the lineup isn't known. */
export function lineupToFix(snapshot,id,week,{rosters=null,games=null,now=null}={}){
 const seen=weekModel({snapshot,week,now}),read=rosters?.week===week&&rosters.teams?.some(t=>t.id===id&&t.starters&&t.players)?rosters:rostersIn(snapshot,week,r=>(r.nflTeam&&r.nflTeam!=='FA'?snapshot.rosters.byes?.[nflTeam(r.nflTeam)]:null)??seen.index?.byId.get(r.playerId)?.bye??null);
 const model=weekModel({snapshot,week,rosters:read,games,now}),ctx=contextOf(model,id);return ctx&&lineupAttention(ctx.submitted,ctx);
}
