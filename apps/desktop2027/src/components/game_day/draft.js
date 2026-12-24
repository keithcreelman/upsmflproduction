// The one lineup draft My Matchups and Lineup share. It lives here for the visit: switching tabs, pages or a live update never drops it, and closing the
// site while changes wait asks first. Nothing here sends anything. Every rule comes from rules.js.
import * as R from './rules.js';
import {placed,finishTotal} from './week_model.js';
import {canStart} from '../kit/act.js';
const drafts=R.createDrafts();
export const unsavedDrafts=()=>drafts.unsaved();
/** How many players an owner has changed for one week and not saved. */
export const changesFor=(id,week)=>{const d=drafts.get(id,week);return d?R.countChanges(d):0;};
if(typeof window!=='undefined')window.addEventListener('beforeunload',e=>{if(unsavedDrafts().length)e.preventDefault();});
/** What the rules need to know about this team this week, from the page's live reads. null when its roster or lineup didn't load. */
export function contextOf(model,id){
 const t=model.read?.teams?.find(t=>t.id===id),team=model.team(id);if(!t?.players||!t.starters||!team)return null;
 return {players:t.players.map(p=>({id:p.id,name:team.lines.get(p.id)?.name??p.name,pos:team.lines.get(p.id)?.pos??p.position,status:p.status,nflTeam:p.nflTeam,bye:p.bye})),games:model.games,week:model.week,currentWeek:model.read.week,now:model.now,submitted:t.starters.slice(),
  projected:x=>team.lines.get(x)?.proj??null,injury:x=>team.lines.get(x)?.injury??null,injuriesKnown:model.injuriesKnown};
}
const idsOf=slots=>Object.values(slots).filter(Boolean);
/**
 * The lineup being worked on for one team and week, with everything a view shows about it; null when it can't be edited here (why says so).
 * may: the owner of this team is looking, and kickoff times are known.
 */
export function editing(model,id){
 const ctx=contextOf(model,id),team=model.team(id);if(!ctx)return null;
 const seats=placed(team);if(seats.others.length)return {ctx,team,stuck:true,may:false,slots:null,ids:team.starterIds,changes:0,finish:team.finish};
 const base=Object.fromEntries(seats.slots.map(s=>[s.key,s.line?.id??null])),week=model.week;let draft=drafts.get(id,week);
 if(draft&&!R.countChanges(draft)&&!R.canUndo(draft)){drafts.drop(id,week);draft=null;}
 // MFL has exactly this lineup now, sent from here or anywhere else: nothing is left to save
 if(draft&&idsOf(draft.slots).sort().join()===[...ctx.submitted].sort().join()){drafts.drop(id,week);draft=null;}
 const news=draft?R.revalidate(draft,ctx):null;
 if(draft&&news.submittedChanged&&!R.countChanges(draft)){drafts.drop(id,week);draft=null;}
 const slots=draft?draft.slots:base,ids=idsOf(slots),change=draft?R.compareDraft(draft):{start:[],sit:[],moved:[],changed:false},n=draft?R.countChanges(draft):0;
 const put=(next,label)=>drafts.set(R.stage(drafts.get(id,week)??R.startDraft({franchiseId:id,week,slots:base}),next,label));
 return {ctx,team,stuck:false,may:canStart(id)&&Boolean(model.games),draft,base,slots,ids,change,changes:n,news:n?news:null,check:R.checkLineup(slots,ctx),
  finish:finishTotal(team,ids),before:finishTotal(team,idsOf(base)),lock:x=>R.playerLock(ctx.players.find(p=>p.id===x),ctx),line:x=>team.lines.get(x)??null,
  stage:put,clear:()=>put(R.clearUnlocked(slots,ctx),'Clear Unlocked'),undo:()=>drafts.set(R.undo(draft)),discard:()=>drafts.drop(id,week),canUndo:Boolean(draft)&&R.canUndo(draft),
  choices:key=>R.choicesForSlot(slots,key,ctx),put:(key,playerId)=>R.putPlayer(slots,key,playerId,ctx),
  /** Carries the changes onto the lineup MFL has now. */
  rebase(){const r=R.rebase(draft,base,ctx);drafts.set(r.draft);return r;},
  best:()=>R.optimalLineup(slots,ctx),suggest:best=>R.suggestionChanges(slots,best.slots,ctx),apply:(list,ids)=>R.applyChanges(slots,list,ids,ctx),ready:(times,fresh=ctx)=>R.readyToSend(draft,fresh,times)};
}
