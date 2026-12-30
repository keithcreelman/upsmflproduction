// Setting a later week's lineup, under Weeks Ahead. It starts from what MFL lists for that week, and from nothing when MFL lists none: this week's lineup is copied only when the owner asks.
// The editor, the rules and the review are the same as this week's; the draft is that week's own.
import {h} from '../../lib/dom.js';
import {Button} from '../controls/controls.js';
import {openWindow} from './window.js';
import {FromRead} from '../kit/kit.js';
import {session} from '../kit/act.js';
import {announce,releaseAnnouncement} from '../../core/announcer.js';
import {weekModel} from './week_model.js';
import {editing,changesFor,unsavedWeeks} from './draft.js';
import {Lineup} from './lineup_table.js';
import {Tools,Callouts,NotStarting} from './editor.js';
import {PickDialog} from './picker.js';
import {Section,plural} from './bits.js';
const said=text=>h('p',{class:'gd-soft'},text),warn=(...body)=>h('div',{class:'gd-callout is-warn',role:'status'},...body);
/** The reads one later week needs. Only the signed-in owner's own team is asked for. */
export const laterNeeds=(id,week)=>mine(id)?[['laterLineups',{week}],['games',{week}],['projections',{week}]]:[];
const mine=id=>session().signedIn&&session().fid===id;
/** answers: {laterLineups, games, projections} for that week. MFL's own list for the week has to be a good answer: one that failed or is still out turns changes off. */
export function laterEdit({snapshot,id,week,rosters,answers}){
 const list=answers.laterLineups,ok=mine(id)&&list?.state==='ready'&&Boolean(list.data);if(!mine(id)||!list?.data||!rosters)return {model:null,edit:null};
 const model=weekModel({snapshot,week,rosters,games:answers.games?.data??null,ahead:{id,starters:list.data.teams[id]??[],projections:answers.projections?.data??null}});
 return model.later?{model,edit:editing(model,id,{canSetLater:ok&&rosters.laterWeeks===true})}:{model:null,edit:null};
}
/** Changes waiting for another week than the one on screen, with the way there. Nothing unsaved is ever out of sight. */
export function OtherWeeks({id,shown,go}){
 const list=unsavedWeeks(id).filter(w=>w!==shown);
 return list.length?warn(h('p',null,h('b',null,'Not saved yet: '),list.map(w=>'Week '+w+', '+plural(changesFor(id,w),'change')).join('; ')+'.'),h('div',{class:'gd-callout-do'},list.map(w=>h('button',{type:'button',class:'ubtn sm','data-fk':'gd-open-week:'+w,on:{click:()=>go(w)}},'Open Week '+w)))):null;
}
export function LaterWeek({id,week,model,edit,rosters,answers,pos,filter,size,allowed,folds,folded,redraw,retry}){
 const from=rosters?.week,list=answers.laterLineups,title='Week '+week+' lineup',kept=()=>{const n=edit?0:changesFor(id,week);return n?warn(h('p',null,h('b',null,plural(n,'unsaved change')+' kept.'),' They can’t be shown or checked until your lineup loads.')):null;};
 const only=(...body)=>[Section({id:'later',title},kept(),body)];
 if(!session().signedIn)return only(said('Sign in to set your lineup ahead.'));
 if(!mine(id))return only(said('Only your own team’s lineup can be set ahead.'));
 if(!list?.data)return only(FromRead({read:list??{state:'loading'},what:'MFL’s Week '+week+' lineup',onRetry:retry}),list&&list.state!=='loading'?said('Changes are off until it can be read.'):null);
 if(!edit)return only(said('Your roster isn’t available right now, so this lineup can’t be shown.'));
 if(edit.stuck){const names=edit.gone.map(x=>model.index?.byId.get(x)?.name??'MFL player '+x);return only(warn(h('p',null,h('b',null,'This week can’t be set here. '),names.length?'MFL’s Week '+week+' lineup has '+names.join(', ')+', who '+(names.length===1?'isn’t':'aren’t')+' on your roster anymore.':'MFL’s Week '+week+' lineup couldn’t be matched to its spots.',' Set it on MFL.')));}
 const none=!edit.ctx.submitted.length,mineNow=rosters.teams?.find(t=>t.id===id)?.starters??null,say=text=>{releaseAnnouncement('gd-draft');announce('gd-draft',text);};
 const copy=opener=>{const r=edit.copy(from,mineNow);
  if(!r.n){openWindow({title:'Nobody to copy',returnFocus:opener,body:h('p',null,'Nobody in your Week '+from+' lineup can start in Week '+week+'.')});return;}
  say('Week '+from+' lineup copied to your Week '+week+' draft.'+(r.left.length?' Left out: '+r.left.map(x=>x.text).join('; ')+'.':'')+' Nothing is sent.');redraw('gd-copy');};
 const off=!rosters.laterWeeks?'Later weeks can’t be set here right now.':list.state!=='ready'?'MFL’s Week '+week+' lineup couldn’t be read again, so changes are off.':null;
 const pick=edit.may?(s,line,opener)=>PickDialog({model,edit,slot:s,line,opener,allowed,notes:null,redraw}):null;
 const top=[off?warn(h('p',null,off),list.state!=='ready'?Button({id:'gd-later-again',label:'Try again',variant:'sm',onClick:retry}):null):null,
  edit.may||edit.ctx.submitted.length?null:said('MFL shows no Week '+week+' lineup from you.'),
  edit.may?h('div',{class:'gd-callout gd-copy'},h('p',null,none?h('b',null,'MFL shows no Week '+week+' lineup from you, so it starts empty.'):'This is the Week '+week+' lineup MFL has.',mineNow?.length?' A copy uses the Week '+from+' lineup MFL has, and leaves out anyone who can’t start.':' Your Week '+from+' lineup isn’t set or couldn’t be read, so there is nothing to copy.'),
   mineNow?.length?Button({id:'gd-copy',label:'Copy my Week '+from+' lineup',variant:'pri',onClick:e=>copy(e.currentTarget)}):null):null,
  edit.copied?.left.length?warn(h('p',null,h('b',null,'Left out of the copy: '),edit.copied.left.map(x=>x.text).join('; ')+'.')):null];
 if(!edit.may&&!edit.ctx.submitted.length)return [Section({id:'later',title},top)];
 return [h('div',{class:'gd-split'},Section({id:'later',title,note:'Its own draft. Injury codes are today’s'},top,[Tools({model,edit,redraw}),Callouts({model,id,edit,redraw,retry}),filter,
   Lineup({model,mine:edit.team,edit,pos,size,allowed,folded,onPick:pick,redraw})]),NotStarting({model,team:edit.team,edit,pos,folds,allowed,notes:null,redraw}))];
}
