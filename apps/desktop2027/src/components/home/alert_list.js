// Alerts, in its two places: the top of Home (board f07) and the panel under the header (board f04). Both read the same items, so one event is one item and is
// counted once. What a team has to do comes first and is the only thing counted. Updates are below it, are never counted, and can be dismissed on this device.
// A check that couldn't run is named, and then neither "No alerts" nor "No actions required" is said. No alert is made here that the rules don't already make.
import {h} from '../../lib/dom.js';
import {icon} from '../icons.js';
import {countdown,dateTimeLabel,plural,snapshotDateLabel} from '../../format/index.js';
import {leagueAlerts} from '../../data/alerts_league.js';
import {session,heldRead} from '../kit/act.js';
import {currentWeek} from '../league/season_model.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {openPlayerProfile} from '../player/profile.js';
import {playerName} from '../../data/player_index.js';
import {listingText} from '../game_day/rules.js';
import {lineupToFix} from '../game_day/lineup_state.js';
import {whenLabel} from '../standings/calendar_verified.js';
import {leagueNow} from '../../live/league_clock.js';
import {weekFor,firstLock} from './season_view.js';
const HOUR=3600000,NO_MORE=new Set();
/** The five words of the urgency key (board 13) in three treatments. No known time, no word: a date nobody has confirmed never escalates. */
export function levelOf(ms){
 if(typeof ms!=='number'||!Number.isFinite(ms))return null;
 return ms<=0?{word:'Now',tone:'bad'}:ms<=2*HOUR?{word:'Urgent',tone:'bad'}:ms<=24*HOUR?{word:'High',tone:'warn'}:ms<=72*HOUR?{word:'Approaching',tone:''}:{word:'Upcoming',tone:''};
}
const reads=snapshot=>({rosters:heldRead('rosters',{})?.data??null,games:heldRead('games',{week:currentWeek(snapshot)})?.data??null});
/** Only the signed-in owner's own team has alerts; looking at another team, or signed out, shows public updates alone. */
export const alertsFor=(snapshot,id)=>session().signedIn&&session().fid===id?leagueAlerts(snapshot,id,reads(snapshot)):null;
/** Says plainly which alerts exist. Injury updates need no sign-in; the others are private to the team. */
export const alertsNote=()=>session().signedIn?'Your bids and trade offers show on Home. They don’t raise an alert yet.':'Sign in to see lineup, roster and deadline alerts for your team.';
/** 'required' | 'unchecked' | 'noactions' | 'noalerts' (NV1-T): which of the four things the list may say. */
export const summaryOf=({required,failed,updates})=>required.length?'required':failed.length?'unchecked':updates.length?'noactions':'noalerts';
const andKey=xs=>xs.map(p=>p.id+'='+p.injury.status).sort().join(',');
/** Everything either place shows: {required, failed, checks, updates, hidden, summary, checkedAt, injuries}. facts: homeFacts for the same team. */
export function alertItems(snapshot,facts,id,{dismissed=NO_MORE}={}){
 const view=alertsFor(snapshot,id),week=facts.week,lock=view&&facts.playing?firstLock(weekFor(snapshot,week),id)?.at??null:null;
 const required=(view?.required??[]).map(a=>({...a,due:/^(lineup|out):/.test(a.key)?lock:null}));
 // a starter already in a required item isn't said again as an update
 const said=new Set(view&&facts.playing?(lineupToFix(snapshot,id,week,reads(snapshot))?.out??[]).map(p=>p.id):[]),hurt=facts.hurtStarters?.filter(p=>!(said.has(p.id)&&required.some(a=>a.key.startsWith('out:'))))??null;
 const updates=(view?.deadlines??[]).map(d=>({key:'date:'+id+':'+d.key,kind:'Deadline',title:d.title+(d.expected?' expected ':' ')+(d.left===0?'today':d.left===1?'tomorrow':'in '+d.left+' days'),text:whenLabel(d.row)+(d.expected?'. By league rule; the commissioner has not confirmed it.':''),link:d.link}));
 if(hurt?.length)updates.push({key:'injury:'+id+':'+snapshot.season+':'+facts.starterWeek+':'+andKey(hurt),kind:'Injury update',title:plural(hurt.length,'starter')+' on the injury list',players:hurt,text:(facts.starterWeek===week?'':'From '+(facts.mine?'your':'this team’s')+' Week '+facts.starterWeek+' lineup; Week '+week+'’s couldn’t be read. ')+'MFL injury list, '+snapshotDateLabel(snapshot.injuries.snapshotDate),link:[facts.mine?'Review lineup':'See lineup','game-day/lineup']});
 const shown=updates.filter(u=>!dismissed.has(u.key)),all={required,failed:view?.failed??[],checks:view?.checks??[],updates:shown,hidden:updates.length-shown.length};
 return {...all,mine:view!==null,summary:view?summaryOf(all):null,checkedAt:Number.isFinite(snapshot.live?.teams)?snapshot.live.teams:null,asOf:snapshot.snapshotDate,hurt,facts,snapshot};
}
const checkedText=v=>v.checkedAt?'Checked '+dateTimeLabel(v.checkedAt):'As of '+snapshotDateLabel(v.asOf);
const button=([label,route],first)=>h('a',{class:'ubtn'+(first?' pri':''),href:'#/'+route},label);
const go=([label,route])=>h('a',{class:'ulink',href:'#/'+route},label,' ',icon('arrow-right'));
const playerLink=p=>h('button',{type:'button',class:'btnlink hplayer',on:{click:e=>openPlayerProfile(p.id,e.currentTarget)}},playerName(p));
const playerNames=u=>u.players.flatMap((p,i)=>[i?', ':null,h('span',null,playerLink(p),' ('+listingText(p.injury.status)+')')]);
const dueText=(a,now)=>typeof a.due==='number'?a.due>now?'first lineup lock in '+countdown(a.due-now):'the first lineup lock has passed':null;
/** The word for how close it is, with the time left always written beside it. */
function Due(a,now){const l=typeof a.due==='number'?levelOf(a.due-now):null;return l?h('span',{class:'hdue is-'+l.tone},h('small',null,l.word),a.due>now?h('b',{class:'num'},countdown(a.due-now)):null):null;}
const dismissed=(v,onRestore)=>v.hidden?h('p',{class:'muted cap'},plural(v.hidden,'update')+' dismissed on this device. ',onRestore?h('button',{type:'button',class:'btnlink','data-fk':'alerts-restore',on:{click:onRestore}},'Show again'):null):null;
/** No update to list: the injury check still says what it found. */
function quiet({facts,hurt,snapshot,hidden}){
 const who=facts.mine?'your':'this team’s';
 if(hidden||!facts.playing)return hidden?null:'No week is being played, so no lineup is due.';
 if(hurt?.length===0)return facts.hurtStarters.length?null:'None of '+who+' Week '+facts.starterWeek+' starters are on MFL’s injury list from '+snapshotDateLabel(snapshot.injuries.snapshotDate)+'.';
 if(facts.noLineup&&facts.hurt)return (facts.mine?'Your':'This team’s')+' Week '+facts.starterWeek+' lineup isn’t set on MFL or couldn’t be read, so starters can’t be checked. '+plural(facts.hurt.length,'player')+' on '+(facts.mine?'your':'this')+' team '+(facts.hurt.length===1?'is':'are')+' on MFL’s injury list from '+snapshotDateLabel(snapshot.injuries.snapshotDate)+'.';
 return 'The injury list isn’t available.';
}
const homeUpdate=(u,{onDismiss})=>h('div',{class:'hupdate'},h('div',null,h('div',{class:'hupdate-h'},h('span',{class:'htag'},u.kind),h('b',null,u.title)),u.players?h('p',{class:'muted cap'},playerNames(u)):null,h('p',{class:'muted cap'},u.text)),
 h('div',{class:'hupdate-a'},button(u.link),onDismiss?h('button',{type:'button',class:'ubtn is-quiet','aria-label':'Dismiss: '+u.title,on:{click:()=>onDismiss(u.key)}},'Dismiss'):null));
/** Alerts at the top of Home. It can't be collapsed. */
export function HomeAlerts(snapshot,facts,id,opts={}){
 const v=alertItems(snapshot,facts,id,opts),now=leagueNow(),head=(right=null)=>h('div',{class:'hsec-h'},h('h2',{id:'home-alerts-h'},'Alerts'),right);
 const none=quiet(v),updates=h('div',{class:'halerts'},h('h3',{class:'hlabel'},'Updates'),v.updates.map(u=>homeUpdate(u,v.mine?opts:{})),!v.updates.length&&none?h('p',null,none):null,dismissed(v,opts.onRestore),
  h('p',{class:'muted cap'},v.mine||!session().signedIn?alertsNote():'What '+(franchiseById(id)?.name??'this team')+' has to do is private to its owner, so it isn’t shown here. Your own alerts are in the header.'));
 const wrap=(...body)=>h('section',{class:'hsec',id:'home-alerts','aria-labelledby':'home-alerts-h'},body);
 if(!v.mine)return wrap(head(),updates);
 const what=h('span',{class:'muted cap'},v.checks.map(c=>c.name+': '+c.text).join(' '));
 if(v.summary==='noalerts')return wrap(head(),h('p',{class:'h-clear'},h('strong',{class:'h-clear-check'},'✓ No alerts'),h('span',{class:'muted'},' · every check ran · '+checkedText(v))),h('p',{class:'h-clear'},what),dismissed(v,opts.onRestore));
 const n=v.required.length;
 return wrap(head(h('span',{class:'muted cap'},checkedText(v))),h('div',{class:'halerts'},h('h3',{class:'hlabel'},'Action required',n?[' ',h('span',{class:'num'},n)]:null),
   v.required.map(a=>{const l=typeof a.due==='number'?levelOf(a.due-now):null;return h('div',{class:'hupdate is-required'+(l?.tone==='bad'?' is-bad':'')},h('div',null,h('div',{class:'hupdate-h'},h('span',{class:'htag is-required'},'Required'),h('b',null,a.title)),h('p',{class:'muted cap'},[a.text,dueText(a,now)].filter(Boolean).join(' · '))),h('div',{class:'hupdate-a'},Due(a,now),button(a.link,true)));}),
   v.failed.map(c=>h('div',{class:'hupdate halert-failed'},h('p',null,h('strong',null,'Couldn’t check: '+c.name+'.'),' '+c.text),c.link?button(c.link):null)),
   v.summary==='noactions'?h('p',{class:'h-clear'},h('strong',{class:'h-clear-check'},'✓ No actions required'),h('span',null,' · '),what):null),updates);
}
const chip=(text,tone='')=>h('span',{class:'hchip'+(tone?' is-'+tone:'')},text);
const row=(cls,main,acts)=>h('div',{class:'upn-it'+cls},h('div',null,main),h('div',{class:'acts'},acts));
/** The panel under the header. onDismiss, onConfigure, onRestore, onClose: what its buttons do. onGo: a link or a player was chosen. */
export function AlertsPanel(snapshot,facts,id,{onConfigure,onClose,onGo,...opts}={}){
 const v=alertItems(snapshot,facts,id,opts),now=leagueNow(),n=v.required.length,group=(name,note,right=null,more='')=>h('div',{class:'upn-g'+more},h('h3',{class:'upn-t'},name),note?h('span',null,'· '+note):null,right);
 const checks=v.checks.filter(c=>c.state!=='failed').map(c=>row('',[c.name,h('small',null,c.text)],c.state==='off'?chip('Not in season'):c.text==='Needs a change.'?chip('See above'):chip('Clear','good')));
 const node=h('div',{class:'upn',role:'dialog','aria-label':'Alerts',on:{click:e=>{if(e.target.closest('a,.hplayer'))onGo?.();}}},h('div',{class:'upn-h'},h('b',null,'Alerts'+(n?' · '+plural(n,'action')+' required':'')),h('span',{class:'r'},v.failed.length&&!n?plural(v.failed.length,'check')+' couldn’t run':checkedText(v))));
 if(!v.mine)node.append(h('div',{class:'upn-msg'},alertsNote()));
 if(n)node.append(group('Action required','counted'),...v.required.map(a=>row(' is-sel',[h('b',null,a.title),h('small',null,[a.text,dueText(a,now),'also on Home and Game Day, counted once'].filter(Boolean).join(' · '))],[a.due&&levelOf(a.due-now)?chip(levelOf(a.due-now).word+(a.due>now?' · '+countdown(a.due-now):''),levelOf(a.due-now).tone):null,go(a.link)])));
 if(v.failed.length)node.append(h('div',{class:'upn-msg is-stack'},h('b',null,'Not confirmed: '+plural(v.failed.length,'check')+' couldn’t run'),h('small',{class:'muted'},'So this never says “No alerts” or “No actions required”, and nothing is marked complete.')),group('Couldn’t check',''),...v.failed.map(c=>row('',[c.name,h('small',null,c.text)],[h('span',{class:'state not-verified'},'Couldn’t check'),c.link?go(c.link):null])));
 if(v.summary==='noactions')node.append(group('Action required','counted'),h('div',{class:'upn-msg is-stack'},h('b',{class:'h-clear-check'},'✓ No actions required'),h('small',{class:'muted'},'Every check ran. The updates below stay until dismissed.')));
 if(v.summary==='noalerts')node.append(h('div',{class:'upn-msg is-stack'},h('b',{class:'h-clear-check'},'✓ No alerts'),h('small',{class:'muted'},'No action required, no updates, and every check ran.')));
 if(checks.length&&(v.summary==='noalerts'||v.failed.length))node.append(group('Checks that ran',''),...checks);
 node.append(group('Updates','not counted · dismiss any of these',onConfigure?h('span',{class:'r'},h('button',{type:'button',class:'btnlink ulink',on:{click:onConfigure}},'Configure')):null,' upn-dv'));
 if(v.updates.length)node.append(...v.updates.map(u=>row('',[u.kind+': '+u.title,h('small',null,u.players?[playerNames(u),' · ']:null,u.text+' · a fact, not an obligation')],[opts.onDismiss?h('button',{type:'button',class:'ubtn sm','aria-label':'Dismiss: '+u.title,on:{click:()=>opts.onDismiss(u.key)}},'Dismiss'):null,go(u.link)])));
 else node.append(h('div',{class:'upn-msg'},h('small',{class:'muted'},quiet(v)??'None right now.')));
 const back=dismissed(v,opts.onRestore);if(back)node.append(h('div',{class:'upn-msg'},back));
 node.append(h('div',{class:'upn-ft'},h('span',null,'Facts only, never advice. Required items can’t be turned off. ',v.mine?alertsNote():null),onClose?h('button',{type:'button',class:'ubtn sm',on:{click:onClose}},'Close'):null));
 return node;
}
