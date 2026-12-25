// What stands in the way of a lineup, worked out once for every page that says it. Game Day and Home's alerts both ask here, so they can't disagree. Pure: nothing is asked or drawn.
import {weekModel} from './week_model.js';
import {nflTeam} from '../../format/index.js';
import {SEASON_LIMIT} from '../../data/roster_limit.js';
import {weeksAhead,CURRENT_RULES,playerLock,unlikelyToPlay,listedOut,listingText,listingRule,noticeOf} from './rules.js';
/** What the lineup rules need to know about this team this week, from the page's live reads. null when its roster or lineup didn't load. */
export function contextOf(model,id){
 const t=model.read?.teams?.find(t=>t.id===id),team=model.team(id),starters=model.later?team?.starterIds:t?.starters;if(!t?.players||!starters||!team)return null;
 return {players:t.players.map(p=>({id:p.id,name:team.lines.get(p.id)?.name??p.name,pos:team.lines.get(p.id)?.pos??p.position,status:p.status,nflTeam:p.nflTeam,bye:p.bye})),games:model.games,week:model.week,currentWeek:model.read.week,now:model.lockNow,submitted:starters.slice(),
  begun:x=>['playing','over','ended','final'].includes(team.lines.get(x)?.state),projected:x=>team.lines.get(x)?.proj??null,injury:x=>team.lines.get(x)?.injury??null,injuriesKnown:model.injuriesRead,injuriesAt:model.injuriesRead?model.snapshot.live.injuries:null};   // a list that came with the saved copy says nothing about today
}
/** What an owner has to fix: spots with nobody in them, starters on a bye, and starters listed out whose game hasn't started. doubtful: starters listed doubtful, kept apart.
 *  A doubtful listing breaks no rule by itself (it is a violation only if he then doesn't play), so it is a strong warning and never a required action. ids: who starts. */
export function lineupAttention(ids,ctx){
 const byId=new Map(ctx.players.map(p=>[p.id,p])),lock=id=>playerLock(byId.get(id),ctx).state,name=id=>byId.get(id)?.name??'MFL player '+id;
 const bye=ids.filter(id=>lock(id)==='bye'),hurt=ids.filter(id=>!['bye','locked'].includes(lock(id))&&!ctx.begun(id)&&unlikelyToPlay(ctx.injury(id))),told=id=>({id,name:name(id),listed:listingText(ctx.injury(id)),rule:listingRule(ctx.injury(id),noticeOf(byId.get(id),ctx))});
 return {empty:Math.max(0,CURRENT_RULES.count-ids.length),bye:bye.map(id=>({id,name:name(id)})),out:hurt.filter(id=>listedOut(ctx.injury(id))).map(told),doubtful:hurt.filter(id=>!listedOut(ctx.injury(id))).map(told)};
}
const STATUS={ROSTER:'active',INJURED_RESERVE:'ir',TAXI_SQUAD:'taxi'};
/** The rosters read as the league data holds it, for a page drawn without the read itself. */
const rostersIn=(s,week,byes)=>({week,teams:(s.liveLineups?.rows??[]).map(l=>({id:l.franchiseId,starters:l.starters,players:(s.rosters?.rows??[]).filter(r=>r.franchiseId===l.franchiseId).map(r=>({id:r.playerId,name:r.name,position:r.position,nflTeam:r.nflTeam??null,status:STATUS[r.rosterStatus]??null,bye:byes(r)}))}))});
/** This week's model for a page that may or may not have the live reads. */
function modelFor(snapshot,id,week,{rosters=null,games=null,now=null}={}){
 const seen=weekModel({snapshot,week,now}),read=rosters?.week===week&&rosters.teams?.some(t=>t.id===id&&t.starters&&t.players)?rosters:rostersIn(snapshot,week,r=>(r.nflTeam&&r.nflTeam!=='FA'?snapshot.rosters.byes?.[nflTeam(r.nflTeam)]:null)??seen.index?.byId.get(r.playerId)?.bye??null);
 return weekModel({snapshot,week,rosters:read,games,now});
}
/** The lineup MFL has for this team this week, looked at the same way. rosters, games: the live reads' data, when the page has them. null when the lineup isn't known. */
export function lineupToFix(snapshot,id,week,reads){const ctx=contextOf(modelFor(snapshot,id,week,reads),id);return ctx&&lineupAttention(ctx.submitted,ctx);}
/** The spots next week's lineup is certain to lack with the roster as it stands, byes and listings counted: [{slot, spots}], or null when there is none or it isn't certain. */
export function nextWeekGap(snapshot,id,week,reads){
 const model=modelFor(snapshot,id,week,reads),t=model.read?.teams?.find(t=>t.id===id),team=model.team(id);if(!t?.players||!team||!model.injuriesRead)return null;
 const line=x=>team.lines.get(x),players=t.players.map(p=>({id:p.id,pos:line(p.id)?.pos??p.position,status:p.status,nflTeam:p.nflTeam,bye:p.bye}));
 const [next]=weeksAhead({players,fromWeek:week+1,toWeek:week+1,currentWeek:week,injury:x=>line(x)?.injury??null,injuriesKnown:model.injuriesRead,activeLimit:SEASON_LIMIT});
 return next?.state==='short'&&next.certainlyShort.length?next.certainlyShort.map(s=>({slot:s.slot,spots:s.spots})):null;
}
