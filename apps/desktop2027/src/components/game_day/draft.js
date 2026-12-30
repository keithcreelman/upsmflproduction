// The one lineup draft every Game Day view shares. It lives here for the visit: switching tabs, pages or a live update never drops it, and closing the
// site while changes wait asks first. Nothing here sends anything. Every rule comes from rules.js.
import {lockTime} from '../../live/league_clock.js';
import * as R from './rules.js';
import {placed,finishTotal} from './week_model.js';
import {contextOf} from './lineup_state.js';
import {canStart,session} from '../kit/act.js';
import {onOutcome} from '../kit/outcome_news.js';
// A draft belongs to whoever wrote it. Another owner who signs in on this browser never sees it, a sign-out hides it, and it is there again when its owner is back.
// Changes made before signing in go to the owner of that team, and to nobody else, when they sign in.
const books=new Map(),book=who=>{if(!books.has(who))books.set(who,R.createDrafts());return books.get(who);};
const writer=()=>{const s=session();return s.signedIn?s.fid:'';};
const mine=()=>{const who=writer();if(who)for(const d of book('').all())if(d.franchiseId===who){if(!book(who).get(who,d.week))book(who).set(d);book('').drop(who,d.week);}return book(who);};
const drafts=Object.freeze({get:(id,week)=>mine().get(id,week),set:d=>mine().set(d),drop:(id,week)=>mine().drop(id,week)});
export const unsavedDrafts=()=>mine().unsaved();
/** The weeks this team has unsaved changes for. */
export const unsavedWeeks=id=>unsavedDrafts().filter(d=>d.franchiseId===id).map(d=>d.week).sort((a,b)=>a-b);
/** Who a copy of another week's lineup left out, kept beside the draft it made until that copy is undone or the draft is gone. */
const copies=new Map(),COPY='Copy of Week ';
/** How many players an owner has changed for one week and not saved. */
export const changesFor=(id,week)=>{const d=drafts.get(id,week);return d?R.countChanges(d):0;};
if(typeof window!=='undefined')window.addEventListener('beforeunload',e=>{if([...books.values()].some(b=>b.unsaved().length))e.preventDefault();});
export {contextOf};
/** What was sent for a team and week on this visit, and how it ended. A lineup is never held back by an unclear send, but the page says it is still waiting. */
const sends=new Map();let trying=null;
export const sendingLineup=(id,week,starters)=>{trying={id,week,title:'Week '+week+' lineup',mark:[...starters].sort().join()};};
onOutcome(({title,outcome,at})=>{if(trying&&title===trying.title&&['confirmed','not_confirmed'].includes(outcome))sends.set(trying.id+':'+trying.week,{outcome,at,mark:trying.mark});});
/** confirmed: MFL showed exactly these starters. not_confirmed: they were sent and MFL hasn't shown them. null: nothing sent, or the lineup has changed since. */
const sentFor=(id,week,ids)=>{const s=sends.get(id+':'+week);return s&&s.mark===[...ids].sort().join()?s:null;};
/** A send for this week that MFL hasn't confirmed, whatever the owner has changed since. It ends when MFL shows that lineup or a later send takes its place. */
const waitingFor=(id,week,submitted)=>{const key=id+':'+week,s=sends.get(key);if(s?.outcome!=='not_confirmed')return null;if(s.mark===[...submitted].sort().join()){sends.delete(key);return null;}return s;};
const idsOf=slots=>Object.values(slots).filter(Boolean);
/**
 * The lineup being worked on for one team and week, with everything a view shows about it; null when it can't be edited here (why says so).
 * may: the owner of this team is looking, and kickoff times are known. In a week that hasn't come nobody has started, so there it takes canSetLater instead: MFL's own
 * lineup for that week was read, and the league server says it takes lineups for later weeks. Each week has its own draft.
 */
export function editing(model,id,{canSetLater=false}={}){
 const ctx=contextOf(model,id),team=model.team(id);if(!ctx)return null;
 const seats=placed(team),gone=model.later?team.starterIds.filter(x=>!team.lines.has(x)):[];if(seats.others.length||gone.length)return {ctx,team,stuck:true,gone,may:false,slots:null,ids:team.starterIds,changes:0,finish:team.finish};
 // a starter with no game this week adds nothing: that is known, so a change that replaces him has a known gain. No projection for anyone else stays not known
 const own=ctx.projected;ctx.projected=x=>{const p=team.lines.get(x);return p?.state==='noGame'&&(p.bye||p.noTeam)?0:own(x);};
 const base=Object.fromEntries(seats.slots.map(s=>[s.key,s.line?.id??null])),week=model.week;let draft=drafts.get(id,week);
 if(draft&&!R.countChanges(draft)&&!R.canUndo(draft)){drafts.drop(id,week);draft=null;}
 // MFL has exactly this lineup now, sent from here or anywhere else: nothing is left to save
 if(draft&&idsOf(draft.slots).sort().join()===[...ctx.submitted].sort().join()){drafts.drop(id,week);draft=null;}
 const news=draft?R.revalidate(draft,ctx):null;
 if(draft&&news.submittedChanged&&!R.countChanges(draft)){drafts.drop(id,week);draft=null;}
 const slots=draft?draft.slots:base,ids=idsOf(slots),change=draft?R.compareDraft(draft):{start:[],sit:[],moved:[],changed:false},n=draft?R.countChanges(draft):0;
 const key=writer()+':'+id+':'+week;if(!draft)copies.delete(key);const put=(next,label)=>drafts.set(R.stage(drafts.get(id,week)??R.startDraft({franchiseId:id,week,slots:base}),next,label));
 return {ctx,team,stuck:false,may:canStart(id)&&(model.later?canSetLater:Boolean(model.games)),later:model.later,draft,base,slots,ids,change,changes:n,news:n?news:null,check:R.checkLineup(slots,ctx),
  finish:finishTotal(team,ids),before:finishTotal(team,idsOf(base)),lock:x=>R.playerLock(ctx.players.find(p=>p.id===x),ctx),lockNow:x=>R.playerLock(ctx.players.find(p=>p.id===x),{...ctx,now:lockTime()}),line:x=>team.lines.get(x)??null,
  stage:put,clear:()=>put(R.clearUnlocked(slots,ctx),'Clear Unlocked'),undo:()=>{if(draft.history.at(-1)?.label.startsWith(COPY))copies.delete(key);drafts.set(R.undo(draft));},discard:()=>drafts.drop(id,week),canUndo:Boolean(draft)&&R.canUndo(draft),
  choices:key=>R.choicesForSlot(slots,key,ctx),swaps:key=>R.swapsForSlot(slots,key,ctx),held:key=>R.heldFromSlot(slots,key,ctx),differs:next=>R.slotChanges(slots,next),
  /** The changes one at a time, and one of them taken back with the others kept. */
  pairs:n?R.changePairs(draft,ctx):[],undoOne:pair=>R.undoChange(slots,pair,ctx),waiting:waitingFor(id,week,ctx.submitted),sent:sentFor(id,week,ids),asOf:null,
  put:(key,playerId)=>R.putPlayer(slots,key,playerId,ctx),
  /** Puts another week's starters in this week's draft, only when the owner asks. Whoever can't start this week is left out and named. */
  copy(from,starters){const r=R.copyLineup(starters,ctx),n=idsOf(r.slots).length;if(n){put(r.slots,COPY+from);copies.set(key,{from,left:r.left});}return {...r,n};},
  copied:copies.get(key)?{from:copies.get(key).from,left:copies.get(key).left.filter(x=>!ids.includes(x.playerId))}:null,
  /** Carries the changes onto the lineup MFL has now. */
  rebase(){const r=R.rebase(draft,base,ctx);drafts.set(r.draft);return r;},
  best:()=>R.optimalLineup(slots,ctx),suggest:best=>R.suggestionChanges(slots,best.slots,ctx),apply:(list,ids)=>R.applyChanges(slots,list,ids,ctx),ready:(times,fresh=ctx)=>R.readyToSend(draft,fresh,times)};
}
