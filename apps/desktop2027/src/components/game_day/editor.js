// Changing a lineup: the tools above it, the choices, Optimal Lineup, who isn't starting, and the bar that waits at the bottom while changes are unsaved.
// Everything is a draft (draft.js) until the owner reviews it, and the review itself ends before anything is sent.
import {h} from '../../lib/dom.js';
import {Button} from '../controls/controls.js';
import {openWindow} from './window.js';
import {PromoteButton} from './promote.js';
import {StatePanel} from '../state/state.js';
import {actionNote,liveRead,readAgain,startAction} from '../kit/act.js';
import {announce,releaseAnnouncement} from '../../core/announcer.js';
import {InjuryCode} from '../player/portrait.js';
import {fname} from '../league/season_model.js';
import {kickoffText,POSITIONS,SPOTS,leftOutText,finishTotal,projectedPlace,round,weekModel} from './week_model.js';
import {contextOf} from './draft.js';
import {lineupAttention} from './lineup_state.js';
import {dateTimeLabel,nflTeam} from '../../format/index.js';
import {etClock} from '../../live/when.js';
import {Who,Marks,noFinish,weekPlace,GameLine,Points,Section,Fold,gameText,one,signed,tone,plural,ordinal} from './bits.js';
import {allowsOf} from './lineup_table.js';
import {unlikelyToPlay,listedOut,outViolation,listingText,listingRule,noticeOf} from './rules.js';
const say=text=>{releaseAnnouncement('gd-draft');announce('gd-draft',text);};
const spotName=key=>SPOTS.find(s=>s.key===key)?.slot??'';
/** The earliest kickoff among these players that hasn't passed. */
const lockAt=(edit,ids)=>{const t=ids.map(id=>edit.line(id)).filter(p=>p?.kickoff&&edit.lock(p.id).state==='open').map(p=>p.kickoff);return t.length?Math.min(...t):null;};
/** The first few names, and how many more: the review has them all. */
const few=(edit,ids)=>ids.length>6?names(edit,ids.slice(0,4))+' and '+(ids.length-4)+' more':names(edit,ids);
export const nextLock=edit=>lockAt(edit,edit.ids);
/** A kickoff in words. In a later week it carries its date, so it can't be taken for this Sunday. */
const kickText=(edit,at)=>edit.later?dateTimeLabel(at):kickoffText(at);
const names=(edit,ids)=>ids.map(id=>edit.line(id)?.name??edit.ctx.players.find(p=>p.id===id)?.name??'MFL player '+id).join(', ');

/** The line above the lineup: how many spots are set, what it adds up to, the next lock, and the two whole-lineup tools. */
export function Tools({model,edit,redraw}){
 const {check}=edit,next=nextLock(edit),open=edit.ids.some(id=>['open','bye'].includes(edit.lock(id).state)),best=edit.may&&model.projections?edit.best():null,unsure=vague(edit);
 const facts=[h('b',null,check.filled+' of '+check.of+' set'),edit.later&&!best&&edit.may&&!model.projections?h('span',null,'Week '+model.week+' projections aren’t available, so Optimal Lineup is off'):edit.before.total===null?edit.later?null:h('span',null,model.projections?'Projected total not available':'Projections not available'):h('span',null,'Projected ',h('span',{class:'gd-projected'},one(edit.before.total)),
   edit.changes&&edit.finish.total!==null?[' · ',h('b',{class:'gd-if-saved'},'if saved '+one(edit.finish.total)),unsure?'. The change isn’t known: a projection is missing':null]:null),next?h('span',null,(edit.later?'First lock ':'Next lock ')+kickText(edit,next)):model.games&&!check.empty.length?h('span',null,'All starters locked'):null];
 return h('div',{class:'gd-tools'},h('div',{class:'gd-tool-facts'},facts),edit.may?h('div',{class:'gd-tool-buttons'},
  Button({id:'gd-optimal',label:'Optimal Lineup',variant:'pri',disabled:!best,onClick:e=>OptimalDialog({model,edit,opener:e.currentTarget,redraw})}),
  Button({id:'gd-clear',label:'Clear Unlocked',disabled:!open,onClick:()=>{edit.clear();say('Unlocked spots cleared. Undo brings them back. Nothing is sent.');redraw('gd-undo');}})):null);
}
/** A change brings in or takes out someone without a projection or a live score, so what it adds isn't known. */
const unsureOf=(ids,...finishes)=>{const seen=new Set(finishes.flatMap(f=>f?[...f.unprojected,...f.unknown]:[]));return ids.some(x=>seen.has(x));},vague=edit=>unsureOf([...edit.change.start,...edit.change.sit],edit.before,edit.finish);
/** No injury list, no suggestions, as with kickoff times. */
function InjuriesHeld(model){
 const again=async e=>{const b=e.currentTarget;b.disabled=true;say('Reading MFL’s injury list again…');await readAgain();const now=document.getElementById('gd-injuries');if(now){now.disabled=false;say('MFL’s injury list still couldn’t be read.');}};
 return h('div',{class:'gd-callout is-warn',role:'status'},h('p',null,h('b',null,'Injuries not checked.'),' MFL’s injury list couldn’t be read'+(model.injuriesKnown?', so any listing shown here is an earlier one':'')+'. Optimal Lineup is off until it is.'),Button({id:'gd-injuries',label:'Try again',variant:'sm',onClick:again}));
}
/** What has to be fixed, what to watch, and why editing is off when it is. */
export function Callouts({model,id,edit,retry,redraw}){
 // empty spots, byes, and starters listed out or doubtful come from the one place Home's alerts ask too
 const {check,news}=edit,look=lineupAttention(edit.ids,edit.ctx),fix=[...check.problems.filter(p=>p.code!=='bye'&&(p.code!=='too_few'||check.empty.length===0)).map(p=>p.text),...look.bye.map(p=>p.name+' is on his bye.')],empty=look.empty;
 const watch=edit.ids.map(x=>edit.line(x)).filter(p=>p?.injury&&!unlikelyToPlay(p.injury)&&['open'].includes(edit.lock(p.id).state)),changed=news?.submittedChanged,late=news?.flags.filter(f=>f.staged&&f.code!=='doubtful'&&!fix.includes(f.text)).map(f=>f.text)??[];
 const none=edit.ctx.submitted.length===0&&!edit.later;
 const bad=[none?'MFL shows no lineup from you for Week '+model.week+'.':null,...late,...fix,...look.out.map(p=>p.name+' is listed '+p.listed+'.'+p.rule),empty&&!edit.later?(empty===1?spotName(check.empty[0])+' is empty.':plural(empty,'spot')+' are empty.'):null].filter(Boolean);
 return [changed?h('div',{class:'gd-callout is-warn',role:'status'},h('p',null,h('b',null,'MFL’s lineup changed since you started.'),' Your changes are still here, on the earlier lineup.'),h('div',{class:'gd-callout-do'},
   Button({id:'gd-rebase',label:'Move my changes to the new lineup',variant:'sm',onClick:()=>{const r=edit.rebase();say(r.lost.length?'Moved, except: '+r.lost.map(x=>x.text).join(' '):'Your changes are on the new lineup.');redraw('gd-review');}}),Button({id:'gd-drop',label:'Discard my changes',variant:'sm',onClick:e=>DiscardDialog({edit,opener:e.currentTarget,redraw})}))):null,
  model.games||edit.later?null:h('div',{class:'gd-callout is-warn',role:'status'},h('p',null,h('b',null,'Game times didn’t load,'),' so changes are off.'),Button({id:'gd-times',label:'Try again',variant:'sm',onClick:retry})),
  bad.length&&!edit.stuck?h('p',{class:'gd-callout is-bad'},h('b',null,'Fix before kickoff'),' '+bad.join(' ')):null,
  look.doubtful.length?h('p',{class:'gd-callout is-warn is-strong'},h('b',null,'Doubtful starter'+(look.doubtful.length===1?'':'s')),' '+look.doubtful.map(p=>p.name+' is listed '+p.listed+'.'+p.rule).join(' ')):null,
  watch.length?h('p',{class:'gd-callout is-warn'},h('b',null,'Watch'),' '+watch.map(p=>p.name+(/^q/i.test(p.injury)?' is ':' is listed ')+listingText(p.injury)).join(', ')+'.'):null,
  model.injuriesRead?null:edit.may?InjuriesHeld(model):h('p',{class:'gd-callout is-warn'},h('b',null,'Injuries not checked.'),' MFL’s injury list isn’t available here.'),
  edit.may||edit.later?null:h('p',{class:'gd-soft',id:'gd-lineup-note'},actionNote(id))];
}

// ---------- one change ----------
const facts=(model,p,allowed,notes)=>{
 const who=p.who,a=allowsOf(p,allowed),n=notes?.teams?.[p.team]??null,num=v=>v==null?'–':one(v);
 const line=[n?.spread==null||n.spread===0?null:n.spread<0?'favored by '+Math.abs(n.spread):'underdog by '+n.spread,n?.total==null?null:'game total '+n.total,n?.total==null||n?.spread==null?null:'implied points '+one((n.total-n.spread)/2),n?.sky??null].filter(Boolean).join(' · ');
 return [h('small',null,'Average '+num(who?.ppg)+' · last 4 '+num(who?.lastFour)+' · '+(who?.pointsRank?p.pos+' '+who.pointsRank.rank:'not ranked')+(a?' · '+nflTeam(p.game.opp)+' allows '+ordinal(a.rank)+' most':'')),line?h('small',null,line[0].toUpperCase()+line.slice(1)):null];
};
const Option=({model,p,base,allowed,notes,label,shifts=null,onPick})=>{const d=p.proj!==null&&base!=null?round(p.proj-base):null;return h('li',null,h('div',{class:'gd-option-who'},h('b',null,p.name),Marks(p),h('small',null,h('b',{class:'gd-ps'},p.pos??'No position'),' '+[p.team,gameText(p)].filter(Boolean).join(' · ')),facts(model,p,allowed,notes),shifts),
  h('div',{class:'gd-num'},p.proj===null?h('small',null,'No projection'):[h('b',{class:'gd-proj'},one(p.proj)),h('small',{title:'Projected '+p.pos+' '+projectedPlace(model,p)+' this week'},'projected')],d===null?null:h('small',{class:tone(d)},signed(d))),
  h('button',{type:'button',class:'ubtn pri',on:{click:onPick},'aria-label':label+' '+p.name},label));};
const byProjection=(a,b)=>(b.proj??-1)-(a.proj??-1)||a.name.localeCompare(b.name);
/** "Replace …" or "Fill …": everyone on the bench who can go in this spot now, best projection first. */
export function PickDialog({model,edit,slot,line,opener,allowed,notes,redraw}){
 const list=edit.choices(slot.key).map(c=>({...c,line:edit.line(c.playerId)})).filter(c=>c.line).sort((a,b)=>byProjection(a.line,b.line)),base=line?.proj??null;
 const use=c=>{const r=edit.put(slot.key,c.playerId);if(!r.ok)return;dlg.close('pick');edit.stage(r.slots,'Start '+c.line.name);say(c.line.name+' is in your draft. Nothing is sent.');redraw('gd-slot-'+slot.key);};
 const dlg=openWindow({title:line?'Replace '+line.name:'Fill '+slot.slot,returnFocus:opener,body:h('div',{class:'gd-dialog'},line?h('p',{class:'gd-foot'},[line.proj===null?'No projection':'Projected '+one(line.proj),line.state==='noGame'?'On his bye':gameText(line)].join(' · ')):h('p',{class:'gd-foot'},'This spot takes '+slot.allowed.join(', ')+'.'),
   list.length?h('ul',{class:'gd-options'},list.map(c=>Option({model,p:c.line,base,allowed,notes,label:'Start',onPick:()=>use(c),shifts:c.shifts.length?h('small',null,names(edit,c.shifts)+' would be shown in another spot.'):null}))):h('p',{class:'gd-soft'},'Nobody on your bench fits here and can still be moved.')),
  actions:[...(line?[{label:'Leave this spot empty',keepOpen:true,onClick:()=>{const r=edit.put(slot.key,null);if(!r.ok)return;dlg.close('empty');edit.stage(r.slots,'Bench '+line.name);say(slot.slot+' is empty. Nothing is sent.');redraw('gd-slot-'+slot.key);}}]:[])]});
 return dlg;
}
/** Start on a bench row: straight into an empty spot that takes him, otherwise "who comes out?" */
export function StartDialog({model,edit,line,opener,allowed,notes,redraw}){
 const spots=SPOTS.map(s=>({s,now:edit.line(edit.slots[s.key])??null,r:edit.put(s.key,line.id)})).filter(x=>x.r.ok),done=(x,label)=>{edit.stage(x.r.slots,label);say(line.name+' is in your draft. Nothing is sent.');redraw('gd-slot-'+(Object.keys(x.r.slots).find(k=>x.r.slots[k]===line.id)??x.s.key));};
 const free=spots.find(x=>!x.now);if(free)return done(free,'Start '+line.name);
 // the player who leaves is the one missing afterward: a started player keeps his place and is only shown elsewhere
 const seen=new Set(),unknownLast=(a,b)=>(a.proj===null)-(b.proj===null)||byProjection(b,a),out=spots.map(x=>({...x,gone:edit.line(edit.ids.find(id=>!Object.values(x.r.slots).includes(id)))})).filter(x=>x.gone&&!seen.has(x.gone.id)&&seen.add(x.gone.id)).sort((a,b)=>unknownLast(a.gone,b.gone));   // the lowest projection first; someone without one can't be called the lowest
 const dlg=openWindow({title:'Start '+line.name,returnFocus:opener,body:h('div',{class:'gd-dialog'},h('p',{class:'gd-foot'},[line.proj===null?'No projection':'Projected '+one(line.proj),gameText(line)].join(' · ')+'. Who comes out?'),
  out.length?h('ul',{class:'gd-options'},out.map(x=>Option({model,p:x.gone,base:null,allowed,notes,label:'Bench',onPick:()=>{dlg.close('pick');done(x,'Start '+line.name);}}))):h('p',{class:'gd-soft'},'Every starter who could make room is locked.'))});
 return dlg;
}

// ---------- Optimal Lineup ----------
const WHY={empty:'Fills an empty spot',bye:'Replaces a starter on a bye',ineligible:'Replaces a player who can’t start',no_team:'Replaces a player with no NFL team'};
/** His MFL listing beside his name, wherever Optimal Lineup names him. */
const status=p=>p?.injury??p?.today??null;
/** What the rules say about starting him, to follow his listing inside a longer line. */
const sentence=(edit,p)=>{const t=listingRule(p?.injury,noticeOf(edit.ctx.players.find(x=>x.id===p?.id),edit.ctx));return t?'.'+t.replace(/\.$/,''):'';};
const named=(edit,ids)=>ids.flatMap((id,i)=>{const p=edit.line(id),s=status(p);return [i?', ':null,names(edit,[id]),s?[' ',InjuryCode({injury:p.who?.injury??{status:s}})]:null];});
const changeText=(edit,c)=>{const inn=named(edit,c.in),out=named(edit,c.out);return c.in.length&&c.out.length?[h('b',null,inn),' for ',out]:c.in.length?[h('b',null,inn),' into an empty spot']:[h('b',null,out),' to the bench'];};
export function OptimalDialog({model,edit,opener,redraw}){
 const best=edit.best();if(!best)return null;const list=(best.better?edit.suggest(best):[]).map((c,i)=>({c,i,by:lockAt(edit,[...c.out,...c.in])??Infinity})).sort((a,b)=>a.by-b.by||a.i-b.i).map(x=>x.c),   // the first one to save comes first
  on=new Set(list.map(c=>c.id)),body=h('div',{class:'gd-dialog'});
 const unprojected=edit.ctx.players.filter(p=>p.status==='active'&&['open'].includes(edit.lock(p.id).state)&&edit.line(p.id)?.proj===null&&!edit.ids.includes(p.id)).map(p=>p.id),base=edit.finish.total;
 const helps=best.needsMove.map(m=>edit.line(m.playerId)?.name+' ('+(m.status==='taxi'?'taxi squad':'injured reserve')+')');
 const blank=on=>list.filter(c=>on.has(c.id)).flatMap(c=>[...c.out,...c.in]).filter(x=>(edit.line(x)?.proj??null)===null&&edit.line(x)?.state!=='noGame');
 let result=null;const finish=h('p',{class:'gd-hind'}),total=h('p',{class:'gd-sum',role:'status'}),problem=h('p',{class:'gd-callout is-bad',hidden:true});
 const work=()=>{
  result=edit.apply(list,[...on]);const change=result.gain,bad=result.check.state==='illegal',button=dlg?.dialog.querySelector('.udlg-f .pri');
  total.classList.toggle('sr-only',change!==null&&base!==null);total.replaceChildren(...(change===null?[on.size+' of '+plural(list.length,'change')+' picked. What '+(on.size===1?'it adds':'they add')+' can’t be worked out: MFL has no projection for '+names(edit,blank(on))+'.']:[h('b',{class:tone(change)},signed(change)),' projected with '+on.size+' of '+plural(list.length,'change')]));
  // the finish counts injury listings the way the live scores do, so it can move by a different amount; then both are said
  const then=round(finishGain());finish.replaceChildren(...(base===null||change===null?[]:[h('b',null,one(base)),' now ',h('b',null,one(round(base+then))),' with '+on.size+' of '+plural(list.length,'change'),change!==null&&Math.abs(then-change)>=.05?'. It counts a player listed out at nothing, so it moves by a different amount.':'']));
  problem.hidden=!bad;if(bad){const more=list.filter(c=>result.needs?.includes(c.id));problem.replaceChildren(h('b',null,'These don’t make a legal lineup on their own. '),more.length?'Also take: '+more.map(c=>names(edit,c.in.length?c.in:c.out)).join('; ')+'.':result.check.problems.map(p=>p.text).join(' '));}
  if(button){button.disabled=bad||!on.size;button.textContent='Add '+plural(on.size,'change')+' to my draft';}
 };
 // the projected finish, from the same lines the page uses, so the dialog and the page never disagree
 const finishGain=()=>{const now=new Set(edit.ids),next=new Set(result.starters),add=ids=>ids.map(x=>edit.line(x)?.left).filter(Number.isFinite).reduce((n,v)=>n+v,0);return add([...next].filter(x=>!now.has(x)))-add([...now].filter(x=>!next.has(x)));};
 const rows=list.map(c=>{const by=lockAt(edit,[...c.out,...c.in]),alert=c.in.map(x=>edit.line(x)).filter(status).map(p=>p.name+' is listed '+listingText(status(p))+sentence(edit,p));
  return h('li',null,h('label',null,h('input',{type:'checkbox',checked:true,on:{change:e=>{if(e.target.checked)on.add(c.id);else on.delete(c.id);work();}}}),h('span',null,h('span',null,changeText(edit,c)),h('small',null,[c.why==='out'?'Replaces a starter listed '+listingText(c.out.map(x=>edit.line(x)?.injury).find(listedOut)??'out'):WHY[c.why],by?'Save before '+kickText(edit,by):null,c.moves.length>1?'These go together':null,c.gain===null&&c.in.length&&c.out.length?'No projection for '+names(edit,[...c.out,...c.in].filter(x=>(edit.line(x)?.proj??null)===null&&edit.line(x)?.state!=='noGame'))+', so no gain is shown':null,...alert].filter(Boolean).join(' · '))),h('b',{class:['gd-num',tone(c.gain)].filter(Boolean).join(' ')},c.gain===null?null:signed(c.gain))));});
 // everyone else the lineup starts who can still be moved and is listed, and anyone MFL projects who is left out because he is listed out
 const inn=new Set(list.flatMap(c=>c.in)),stays=best.starters.filter(x=>!inn.has(x)&&edit.lock(x).state==='open'&&status(edit.line(x))&&!listedOut(edit.line(x).injury)),
  leftOut=edit.ctx.players.filter(p=>p.status==='active'&&edit.lock(p.id).state==='open'&&!best.starters.includes(p.id)&&!best.sit.includes(p.id)&&listedOut(edit.line(p.id)?.injury)&&edit.line(p.id).proj>0).map(p=>p.id);
 const keeps=best.starters.filter(x=>edit.ids.includes(x)&&edit.lock(x).state==='open'&&edit.line(x)?.proj===null&&!listedOut(edit.line(x).injury));   // nobody is put in place of a starter MFL has no projection for
 const left=best.unfixed.map(u=>u.code==='empty'?spotName(u.slot)+' stays empty':edit.line(u.playerId)?.name+' stays, listed '+listingText(edit.line(u.playerId)?.injury??'out')+sentence(edit,edit.line(u.playerId)));
 body.append(...[h('p',{class:'gd-foot'},'The highest-projected legal lineup from available MFL'+(edit.later?' Week '+model.week:'')+' projections. '+(edit.later?'':'Locked players stay. An injury listing is shown and never lowers a projection. ')+'Nothing is sent.'),
  list.length?h('ul',{class:'gd-suggest'},rows):h('p',{class:'gd-lead'},left.length?'No change would help.':keeps.length?'No change to suggest among the players MFL has a projection for.':'Your lineup already has the highest projection.'),list.length?total:null,list.length?finish:null,problem,
  left.length?h('p',{class:'gd-callout is-warn'},h('b',null,'Nobody can fix this: '),left.join('; ')+'.'):null,
  stays.length?h('p',{class:'gd-soft'},'Staying in this lineup: ',stays.map((x,i)=>[i?', ':null,names(edit,[x]),' listed '+listingText(status(edit.line(x)))]),'.'):null,
  leftOut.length?h('p',{class:'gd-soft'},'Not suggested: ',leftOut.map((x,i)=>[i?', ':null,names(edit,[x]),' listed '+listingText(status(edit.line(x)))+', projected '+one(edit.line(x).proj)]),'.'+(leftOut.some(x=>outViolation(status(edit.line(x))))?' Starting a player listed out or on injured reserve can be a lineup violation.':'')):null,
  model.injuriesAt?h('p',{class:'gd-soft'},'Injury list as of '+etClock(model.injuriesAt)+'. It couldn’t be read again since.'):null,
  keeps.length?h('p',{class:'gd-soft'},'MFL has no projection for '+names(edit,keeps)+', so nobody is suggested in '+(keeps.length===1?'his place.':'their places.')):null,
  unprojected.length?h('p',{class:'gd-soft'},'No projection for '+names(edit,unprojected)+'. '+(unprojected.length===1?'That counts':'They count')+' as not known, not as 0.'):null,
  helps.length?h('p',{class:'gd-soft'},'Would help after a roster move in Front Office: '+helps.join(', ')+'.'):null].filter(Boolean));
 const dlg=openWindow({title:'Optimal Lineup',returnFocus:opener,body,actions:[...(list.length?[{label:'Add to my draft',variant:'pri',keepOpen:true,onClick:()=>{if(!on.size||result.check.state==='illegal')return;
  // a game may have started while this was open: then nothing is added, and it says so here
  const late=list.filter(c=>on.has(c.id)).flatMap(c=>[...c.out,...c.in]).filter(x=>edit.lock(x).state==='open'&&edit.lockNow(x).state!=='open');
  if(late.length){problem.hidden=false;problem.replaceChildren(h('b',null,'Nothing was added. '),'A game has started since you opened this: '+names(edit,late)+'. Close it and open Optimal Lineup again.');return;}
  const n=on.size,next=result.slots;dlg.close('take');edit.stage(next,'Optimal Lineup');say(plural(n,'change')+' added to your draft. Nothing is sent.');redraw('gd-review');}}]:[])]});
 if(list.length)work();return dlg;
}

// ---------- unsaved changes ----------
function DiscardDialog({edit,opener,redraw}){
 return openWindow({title:'Discard '+plural(edit.changes,'change')+'?',returnFocus:opener,body:h('p',null,edit.later&&!edit.ctx.submitted.length?'MFL has no lineup from you for that week, so it goes back to empty. This can’t be undone.':'Your draft goes back to the lineup MFL has now. This can’t be undone.'),actions:[{label:'Keep my changes',reason:'cancel'},{label:'Discard',variant:'pri',onClick:()=>{edit.discard();say('Back to the lineup MFL has.');redraw('gd-optimal');}}]});
}
export function UnsavedBar({model,id,edit,redraw}){
 if(!edit?.changes)return null;const d=edit.finish.total!==null&&edit.before.total!==null&&!edit.news?.submittedChanged&&!vague(edit)?round(edit.finish.total-edit.before.total):null,by=lockAt(edit,[...edit.change.start,...edit.change.sit]);
 return h('div',{class:'gd-unsaved ondark',role:'region','aria-label':'Changes not saved'},h('div',{class:'gd-staged',role:'status'},h('b',null,(edit.later?'Week '+model.week+': ':'')+plural(edit.changes,'change')+' not saved'),' ',h('span',{class:'sr-only'},[edit.change.start.length?'In: '+few(edit,edit.change.start)+'.':null,edit.change.sit.length?'Out: '+few(edit,edit.change.sit)+'.':null].filter(Boolean).join(' ')),' ',
   h('span',null,['Nothing is sent.',d===null?null:'If saved '+one(edit.finish.total)+' ('+signed(d)+').',by?'Save before '+kickText(edit,by)+'.':null].filter(Boolean).join(' '))),
  h('div',{class:'gd-actions'},Button({id:'gd-undo',label:'Undo',disabled:!edit.canUndo,onClick:()=>{edit.undo();say('Undone.');redraw('gd-undo');}}),Button({id:'gd-discard',label:'Discard',onClick:e=>DiscardDialog({edit,opener:e.currentTarget,redraw})}),Button({id:'gd-review',label:'Review',variant:'pri',onClick:e=>ReviewDialog({model,id,edit,opener:e.currentTarget})})));
}
/** The review reads rosters and kickoffs again, checks the draft against them, and says exactly what would change. Its last step is the site's one send step, which is off. */
async function ReviewDialog({model,id,edit,opener}){
 const wait=openWindow({title:'Review Week '+model.week+' lineup',returnFocus:opener,body:StatePanel({kind:'loading',title:'Checking rosters and kickoffs again…'}),actions:[{label:'Cancel',reason:'cancel'}]});
 const {later}=edit,[rosters,games,theirs]=await Promise.all([liveRead('rosters',{},{force:true}),liveRead('games',{week:model.week},{force:true}),later?liveRead('laterLineups',{week:model.week},{force:true}):null]);if(!wait.dialog.isConnected)return null;wait.close('go');
 // a later week is looked at again as one: MFL may have moved on to it, and the lineup it lists for it may have changed
 const held=!later?null:!rosters?.data?null:rosters.data.week>=model.week?'MFL is on Week '+rosters.data.week+' now, so Week '+model.week+' isn’t a later week anymore. Your changes are kept.':rosters.data.laterWeeks!==true?'Later weeks can’t be set here right now.':theirs?.state!=='ready'?'MFL’s Week '+model.week+' lineup couldn’t be read again.':null;
 const fresh=held?null:weekModel({snapshot:model.snapshot,week:model.week,rosters:rosters?.data??null,games:games?.data??null,ahead:later?{...model.ahead,starters:theirs?.data?.teams[id]??[]}:null}),ctx=fresh&&contextOf(fresh,id),r=ctx?edit.ready({rosterReadAt:rosters.readAt,gamesReadAt:games?.readAt??null},ctx):null;
 const list=(title,rows,kind)=>rows.length?h('div',{class:'gd-callout '+kind},h('b',null,title),h('ul',null,rows.map(t=>h('li',null,t)))):null;
 const reasons=held?[held]:r?[...new Set(r.reasons.map(x=>x.text))]:['Your roster or lineup didn’t load, so nothing could be checked.'],ok=r?.result==='pass',empty=edit.check.empty.length;
 // what would really change: this draft against the lineup MFL has at this moment
 const has=ctx?ctx.submitted:edit.ctx.submitted,inn=edit.ids.filter(x=>!has.includes(x)),out=has.filter(x=>!edit.ids.includes(x)),team=ctx?fresh.team(id):edit.team,was=finishTotal(team,has),then=finishTotal(team,edit.ids);
 return openWindow({title:'Review Week '+model.week+' lineup',returnFocus:opener,body:h('div',{class:'gd-dialog'},
   h('ul',{class:'gd-suggest'},[['Starting',inn],['To the bench',out]].filter(([,l])=>l.length).map(([t,l])=>h('li',null,h('span',null,h('b',null,t+': '),names(edit,l))))),
   was?.total!=null&&then?.total!=null?h('p',{class:'gd-hind'},h('b',null,one(was.total)),' submitted ',h('b',null,one(then.total)),' if saved',unsureOf([...inn,...out],was,then)?'. The change isn’t known: a projection is missing':null):null,
   list(r?.result==='unconfirmed'?'Can’t be confirmed yet':'Can’t be saved as it is',ok?[]:reasons,'is-bad'),list('Check these first',r?[...new Set(r.confirm.map(x=>x.text))]:[],'is-warn'),
   h('h3',null,'Order when saved'),h('p',{class:'gd-soft'},SPOTS.map(s=>s.slot+' '+(edit.line(edit.slots[s.key])?.name??'empty')).join(' · ')),h('p',{class:'gd-soft'},'Nothing has been sent.')),
  actions:[{label:'Keep editing',reason:'cancel'},...(ok?[{label:empty?'Continue with '+plural(empty,'empty spot'):'Continue',variant:'pri',onClick:()=>startAction({id:'lineup',args:{starters:r.starters,week:model.week},opener})}]:[])]});
}

// ---------- not starting ----------
/** The bench by position, then taxi and injured reserve. who can still go in has Start; a promotion is a Front Office move. */
export function NotStarting({model,team,edit,pos,folds,allowed,notes,redraw,theirs=false,extra=null}){
 const now=new Set(edit?.ids??team.starterIds??[]),order=p=>POSITIONS.indexOf(p.pos)<0?POSITIONS.length:POSITIONS.indexOf(p.pos),best=model.final?p=>p.points??-1:p=>p.proj??-1;
 const all=team.members.filter(p=>!now.has(p.id)&&(pos==='All'||p.pos===pos)).sort((a,b)=>order(a)-order(b)||best(b)-best(a)||a.name.localeCompare(b.name)),bench=all.filter(p=>p.status==='active'),away=all.filter(p=>p.status!=='active');
 const control=p=>{
  if(model.final||!edit)return null;if(p.status==='taxi')return PromoteButton({model,id:team.id,line:p});if(p.status!=='active')return h('span',{class:'gd-lock'},'IR');
  const lock=edit.lock(p.id);if(lock.state!=='open')return h('span',{class:'gd-lock',title:lock.text},{locked:'Locked',bye:'Bye'}[lock.state]??'Can’t confirm');
  return edit.may?h('button',{type:'button',class:'ubtn sm','data-fk':'gd-start:'+p.id,'aria-label':'Start '+p.name,on:{click:e=>StartDialog({model,edit,line:p,opener:e.currentTarget,allowed,notes,redraw})}},'Start'):null;};
 const row=(p,i,list)=>h('li',{class:i>0&&list[i-1].pos!==p.pos?'is-first':null},Who(p,{under:model.final?weekPlace(p,model.week):GameLine(p)}),h('span',{class:'gd-num'},p.points!==null||model.final&&p.state!=='noGame'?Points(p):null,model.final||['noGame','final'].includes(p.state)||p.finish===null&&p.points!==null?null:h('small',null,p.finish===null?p.proj===null&&!p.injury?'No proj.':noFinish(p):['Proj ',h('span',{class:'gd-proj'},one(p.finish))])),h('span',{class:'gd-act'},control(p)));
 const list=l=>l.length?h('ul',{class:'gd-rows gd-bench-rows'},l.map(row)):h('p',{class:'gd-soft'},pos==='All'?'Nobody.':'No '+pos+' here.');
 return theirs?Fold({id:'their-bench',title:fname(team.id)+' bench',count:bench.length,folds,start:false},list(bench)):Section({id:'bench',title:'Not starting',note:model.final?fname(team.id):null,className:'gd-bench'},Fold({id:'bench',title:'Bench',count:bench.length,folds},list(bench)),extra,model.final?null:[['taxi','Taxi squad'],['ir','Injured reserve']].map(([st,title])=>{const l=away.filter(p=>p.status===st);return Fold({id:st,title,count:l.length,folds,start:false},list(l));}));
}
export {leftOutText};
