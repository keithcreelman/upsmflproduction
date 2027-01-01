// Alerts, in its two places: the top of Home (board f07) and the panel under the header (board f04). Both read the same items, so one event is one item and is
// counted once. Three kinds of thing never share a box (approved Dec 29, 2026): what a team has to do, which is the only thing counted and the only red one; contract
// decisions it may make; and trade offers waiting for its answer. Updates are below them, are never counted, and can be dismissed on this device.
// A check that couldn't run is named, and then neither "No alerts" nor "No actions required" is said. No alert is made here that the rules don't already make.
import {h} from '../../lib/dom.js';
import {icon} from '../icons.js';
import {countdown,dateTimeLabel,plural,snapshotDateLabel} from '../../format/index.js';
import {leagueAlerts,copyGap} from '../../data/alerts_league.js';
import {session,heldRead,liveRead} from '../kit/act.js';
import {currentWeek} from '../league/season_model.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {openPlayerProfile} from '../player/profile.js';
import {playerName} from '../../data/player_index.js';
import {listingText} from '../game_day/rules.js';
import {lineupToFix} from '../game_day/lineup_state.js';
import {leagueNow} from '../../live/league_clock.js';
import {weekFor,firstLock} from './season_view.js';
import {phaseOf,homeNow} from './phase.js';
const HOUR=3600000,NO_MORE=new Set(),OWN_CHOICE='Answering is your choice.';   // the box on Home already says so beside its name
/** The five words of the urgency key (board 13) in three treatments. No known time, no word: a date nobody has confirmed never escalates. */
export function levelOf(ms){
 if(typeof ms!=='number'||!Number.isFinite(ms))return null;
 return ms<=0?{word:'Now',tone:'bad'}:ms<=2*HOUR?{word:'Urgent',tone:'bad'}:ms<=24*HOUR?{word:'High',tone:'warn'}:ms<=72*HOUR?{word:'Approaching',tone:''}:{word:'Upcoming',tone:''};
}
const reads=snapshot=>({rosters:heldRead('rosters',{})?.data??null,games:heldRead('games',{week:currentWeek(snapshot)})?.data??null});
/** Only the signed-in owner's own team has alerts; looking at another team, or signed out, shows public updates alone. */
export const alertsFor=(snapshot,id)=>session().signedIn&&session().fid===id?leagueAlerts(snapshot,id,reads(snapshot)):null;
/** Says plainly which alerts exist. Injury updates need no sign-in; the others are private to the team. */
export const alertsNote=()=>session().signedIn?'Trade offers have their own place because answering one is your choice. Outbid notices and draft turns don’t reach this site yet; MFL has them.':'Sign in to see lineup, roster and deadline alerts for your team.';
/** 'required' | 'unchecked' | 'noactions' | 'noalerts' (NV1-T): which of the four things the list may say. offers: an update that couldn't be read isn't "none". */
export const summaryOf=({required,failed,updates,offers=null})=>required.length?'required':failed.length?'unchecked':updates.length||offers&&offers!=='read'?'noactions':'noalerts';
/** Offers waiting for this owner's answer, from the owner's own read: {state: 'reading'|'failed'|'read', waiting, unread, key}. */
export function offersOn(read){
 if(!Array.isArray(read?.data?.offers))return {state:!read||read.state==='loading'?'reading':'failed',waiting:0,unread:0,key:''};
 const waiting=read.data.offers.filter(o=>o.incoming);return {state:'read',waiting:waiting.length,unread:read.data.unread,key:waiting.map(o=>o.id??o.team+':'+o.at).sort().join(',')};
}
/** When a required item was first seen: the league reading that had it first, on this visit. A dated copy has no such moment. */
const firstSeen=new Map();
function foundAt(id,keys,at){
 for(const k of [...firstSeen.keys()])if(k.startsWith(id+' ')&&!keys.includes(k.slice(id.length+1)))firstSeen.delete(k);   // fixed: if it comes back it is new
 for(const k of keys)if(at!==null&&!firstSeen.has(id+' '+k))firstSeen.set(id+' '+k,at);
 return k=>firstSeen.get(id+' '+k)??null;
}
const andKey=xs=>xs.map(p=>p.id+'='+p.injury.status).sort().join(',');
/** Everything either place shows: {required, failed, checks, offered, updates, hidden, summary, checkedAt, injuries}. facts: homeFacts for the same team. */
export function alertItems(snapshot,facts,id,{dismissed=NO_MORE}={}){
 const view=alertsFor(snapshot,id),week=facts.week,lock=view&&facts.playing?firstLock(weekFor(snapshot,week),id)?.at??null:null;
 const checkedAt=Number.isFinite(snapshot.live?.teams)?snapshot.live.teams:null,found=view?foundAt(id,view.required.map(a=>a.key),checkedAt):null;
 const required=(view?.required??[]).map(a=>({...a,due:/^(lineup|out):/.test(a.key)?lock:null,found:found(a.key)})),offers=view?offersOn(heldRead('myOffers',{})):null;
 // a starter already in a required item or a warning isn't said again as an injury update
 const said=new Set([...(view&&facts.playing&&required.some(a=>a.key.startsWith('out:'))?(lineupToFix(snapshot,id,week,reads(snapshot))?.out??[]).map(p=>p.id):[]),...(view?.warnings??[]).flatMap(w=>w.players??[])]),hurt=facts.hurtStarters?.filter(p=>!said.has(p.id))??null;
 const updates=(view?.deadlines??[]).map(d=>({key:'date:'+id+':'+d.key,kind:'Deadline',title:d.title+(d.expected?' expected ':' ')+(d.left===0?'today':d.left===1?'tomorrow':'in '+d.left+' days'),text:d.when+(d.expected?'. By league rule; the commissioner has not confirmed it.':''),link:d.link}));
 const offered=!offers?.waiting&&!offers?.unread?[]:[{key:'offers:'+id+':'+offers.key+':'+offers.unread,kind:'Trade offer',title:offers.waiting?plural(offers.waiting,'offer')+' waiting for your answer':plural(offers.unread,'offer')+' couldn’t be read',text:offers.unread?(offers.waiting?plural(offers.unread,'more offer')+' couldn’t be read. ':'')+'Check MFL.':OWN_CHOICE,link:['Open trades','market/trade-war-room']}];
 updates.unshift(...(view?.warnings??[]).map(({players,...w})=>({...w,key:w.key+':'+id+(players?':'+[...players].sort().join(','):''),kind:'Lineup warning',warn:true})));   // someone new on it is a new warning
 if(hurt?.length)updates.push({key:'injury:'+id+':'+snapshot.season+':'+facts.starterWeek+':'+andKey(hurt),kind:'Injury update',title:plural(hurt.length,'starter')+' on the injury list',players:hurt,text:(facts.starterWeek===week?'':'From '+(facts.mine?'your':'this team’s')+' Week '+facts.starterWeek+' lineup; Week '+week+'’s couldn’t be read. ')+'MFL injury list, '+snapshotDateLabel(snapshot.injuries.snapshotDate),link:[facts.mine?'Review lineup':'See lineup','game-day/my-matchup']});
 const stays=u=>!dismissed.has(u.key),shown=updates.filter(stays),waiting=offered.filter(stays),all={required,failed:view?.failed??[],checks:view?.checks??[],offered:waiting,updates:shown,hidden:updates.length-shown.length+offered.length-waiting.length,offers:offers?.state??null};
 return {...all,mine:view!==null,summary:view?summaryOf({...all,updates:[...waiting,...shown]}):null,checkedAt,asOf:snapshot.snapshotDate,hurt,facts,snapshot};
}
const foundText=(a,v)=>a.found===null?'As of '+snapshotDateLabel(v.asOf):'Found '+dateTimeLabel(a.found);
const checkedText=v=>v.checkedAt?'Checked '+dateTimeLabel(v.checkedAt):'As of '+snapshotDateLabel(v.asOf);
/** Which checks ran. One that doesn't apply at this time of year didn't run, and isn't said to have. */
const ranText=v=>v.checks.some(c=>c.state==='off')?'every check that applies now ran':'every check ran';
/** The same in one sentence for Home and the panel, naming trade offers when they couldn't be read. */
const ranLine=v=>v.offers==='failed'?'Your trade offers couldn’t be read. Every other check'+(v.checks.some(c=>c.state==='off')?' that applies now':'')+' ran':ranText(v)[0].toUpperCase()+ranText(v).slice(1);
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
 const gap=copyGap(snapshot);if(gap&&!hidden&&(!facts.playing||hurt===null))return gap;
 const who=facts.mine?'your':'this team’s';
 if(hidden||!facts.playing)return hidden?null:snapshot.calendar&&phaseOf(snapshot,homeNow(snapshot)).id==='unknown'?'It isn’t clear which week is being played, so starters can’t be checked.':'No week is being played, so no lineup is due.';
 if(hurt?.length===0)return facts.hurtStarters.length?null:'None of '+who+' Week '+facts.starterWeek+' starters are on MFL’s injury list from '+snapshotDateLabel(snapshot.injuries.snapshotDate)+'.';
 if(facts.noLineup&&facts.hurt)return (facts.notSet?'No lineup set yet for Week '+facts.starterWeek+'. ':(facts.mine?'Your':'This team’s')+' Week '+facts.starterWeek+' lineup couldn’t be read, so starters can’t be checked. ')+plural(facts.hurt.length,'player')+' on '+(facts.mine?'your':'this')+' team '+(facts.hurt.length===1?'is':'are')+' on MFL’s injury list from '+snapshotDateLabel(snapshot.injuries.snapshotDate)+'.';
 return 'The injury list isn’t available.';
}
const homeUpdate=(u,{onDismiss})=>h('div',{class:'hupdate'+(u.warn?' is-warning':'')},h('div',null,h('div',{class:'hupdate-h'},h('span',{class:'htag'},u.kind),h('b',null,u.title)),u.players?h('p',{class:'muted cap'},playerNames(u)):null,h('p',{class:'muted cap'},u.text)),
 h('div',{class:'hupdate-a'},button(u.link),onDismiss?h('button',{type:'button',class:'ubtn is-quiet','aria-label':'Dismiss: '+u.title,on:{click:()=>onDismiss(u.key)}},'Dismiss'):null));
/** Asks once for what isn't here yet (this owner's trade offers) and draws the list again when it arrives, unless someone is using it. */
function whenOffersCome(v,node,draw){
 if(v.offers==='reading')liveRead('myOffers',{}).then(r=>{if(r&&r.state!=='loading'&&node.isConnected&&!node.contains(document.activeElement))node.replaceWith(draw());});
 return node;
}
const OFFERS={reading:'Your trade offers are still being read.',failed:'Your trade offers couldn’t be read. Check MFL.'};
/** Not one check could run: its reason is said once, with the checks. */
const noneRan=v=>v.mine&&v.checks.length>0&&v.failed.length===v.checks.length;
/** Checks that couldn't run for one and the same reason are one line on Home, with every check named: [{names, text, link}]. The same reason is the same words, or the
 *  same `why`. Checks with different reasons stay apart, and none is ever left out. A button only when they share it. */
export function sameReason(failed){
 const by=new Map();for(const c of failed){const k=c.why?'why:'+c.why:c.text;by.set(k,[...(by.get(k)??[]),c]);}
 return [...by.values()].map(list=>{
  const names=list.map(c=>c.name),links=new Map(list.filter(c=>c.link).map(c=>[c.link[1],c.link])),shared=links.size===1&&list.every(c=>c.link),one=list.length===1,why=list[0].why;
  if(why==='unset'){const all=list.flatMap(c=>c.dates),rest=all.length-2;return {names,text:'No date set yet: '+(rest>0?all.slice(0,2).join(', ')+' and '+rest+' more':all.join(' and '))+'.',link:list[0].link};}
  if(one||!why)return {names,text:list[0].text,link:one||shared?[...links.values()][0]??null:null};
  return {names,text:'Your team couldn’t be read. Make sure your lineup is set.',link:[...links.values()][0]??null};
 });
}
/** Something that can be opened, closed until somebody does. */
const More=(key,summary,...body)=>h('details',{class:'h-more','data-more':key},h('summary',null,summary),h('div',{class:'h-more-b'},body));
/** The phone's Updates: open, with what each one is about. One the reader shut stays shut. */
let updatesShut=false;
/** Trade offers, by themselves: never red and never counted, because answering one is a choice. An offer list that couldn't be read says so. */
function Offers(v,opts){
 const u=v.offered[0];if(!u&&v.offers!=='failed')return null;
 return h('section',{class:'hgroup is-offers','aria-labelledby':'home-offers-h'},h('div',{class:'hgroup-h'},h('h3',{id:'home-offers-h'},'Trade offers'),h('span',{class:'muted cap'},'Your choice')),
  h('div',{class:'hgroup-b'},h('p',null,h('b',null,u?u.title:'Couldn’t be read')),u&&u.text===OWN_CHOICE?null:h('p',{class:'muted cap'},u?u.text:'Check MFL for offers.')),
  h('div',{class:'hgroup-a'},h('a',{class:'ulink',href:'#/market/trade-war-room'},'Open trades ',icon('arrow-right'))),u&&opts.onDismiss?h('button',{type:'button',class:'btnlink hgroup-d','aria-label':'Dismiss: '+u.title,on:{click:()=>opts.onDismiss(u.key)}},'Dismiss'):null);
}
/** The updates, folded under one line that names them all. Nothing here has to be done. */
function Updates(v,opts){
 const list=v.updates.filter(u=>!u.warn),titles=list.map(u=>u.title);
 if(!titles.length)return null;
 const box=More('updates',[h('b',null,'Updates'),' ',opts.phone?null:h('span',{class:'muted'},titles.join(' · '))],list.map(u=>homeUpdate(u,v.mine?opts:{})),dismissed(v,opts.onRestore));
 if(opts.phone){box.classList.add('h-updates');box.open=!updatesShut;box.addEventListener('toggle',()=>{if(box.isConnected)updatesShut=!box.open;});delete box.dataset.more;}
 return box;
}
/** Alerts at the top of Home, by exception (Dec 27, 2026): what has to be done, with the link that does it; what couldn't be checked; or "No actions required." and nothing
 *  else. Contract decisions and trade offers each have a place of their own, updates are one line, and what was looked at is there to open. It can't be collapsed. */
export function HomeAlerts(snapshot,facts,id,opts={}){
 // on a phone a list of required actions is its own heading; "Alerts" is still said to a screen reader
 const v=alertItems(snapshot,facts,id,opts),now=leagueNow(),head=(right=null)=>h('div',{class:'hsec-h'+(opts.phone&&v.required.length?' sr-only':'')},h('h2',{id:'home-alerts-h'},'Alerts'),right),none=noneRan(v)||v.updates.some(u=>u.kind==='Injury update')?null:quiet(v);
 const wrap=(...body)=>whenOffersCome(v,h('section',{class:'hsec',id:'home-alerts','aria-labelledby':'home-alerts-h'},body),()=>HomeAlerts(snapshot,facts,id,opts));
 if(!v.mine)return wrap(head(),h('div',{class:'halerts'},v.updates.map(u=>homeUpdate(u,{})),!v.updates.length&&none?h('p',null,none):null,
  session().signedIn?h('p',{class:'muted cap'},'What '+(franchiseById(id)?.name??'this team')+' has to do is private to its owner'+(opts.phone?'.':', so it isn’t shown here. Your own alerts are in the header.'))
   :opts.onSignIn?h('p',null,h('button',{type:'button',class:'btnlink ulink',on:{click:e=>opts.onSignIn(e.currentTarget)}},'Sign in to see required actions'))
   :h('p',{class:'muted cap'},alertsNote())));
 const n=v.required.length,warned=v.updates.filter(u=>u.warn),updates=Updates(v,opts);
 const act=n?h('div',{class:'halerts h-act is-required'},h('h3',{class:'hlabel'},'Action required ',h('span',{class:'num'},n)),
   v.required.map(a=>{const l=typeof a.due==='number'?levelOf(a.due-now):null;return h('div',{class:'hupdate is-required'+(l?.tone==='bad'?' is-bad':'')},h('div',null,h('div',{class:'hupdate-h'},h('b',null,a.title)),h('p',{class:'muted cap'},[a.text.replace(/\.$/,''),dueText(a,now)].filter(Boolean).join(' · '))),h('div',{class:'hupdate-a'},Due(a,now),button(a.link,true)));})):null;
 // a check that couldn't run, and a starter to look at, are not orders: they stand beside the red box and never in it
 const look=v.failed.length||warned.length?h('div',{class:'halerts h-act'},
   sameReason(v.failed).map(({names,text,link})=>h('div',{class:'hupdate halert-failed'},h('p',null,h('strong',null,'Couldn’t check: '+names.join(', ')+'.'),' '+text),link?h('div',{class:'hupdate-a'},button(link)):null)),
   warned.map(u=>homeUpdate(u,opts))):null;
 const choice=opts.closing?.()??null,offers=Offers(v,opts);
 // "No actions required." is said only when every check that applies ran
 return wrap(head(),v.summary==='noactions'||v.summary==='noalerts'?h('p',{class:'h-clear'},'No actions required.'):null,act,look,choice||offers?h('div',{class:'hgroups'},choice,offers):null,updates,
  More('checked',[h('b',null,'What was checked'),' ',h('span',{class:'muted'},v.failed.length?plural(v.failed.length,'check')+' couldn’t run':ranLine(v)+' · '+checkedText(v))],
   h('ul',{class:'h-checks'},v.checks.map(c=>h('li',null,h('b',null,c.name+': '),c.text))),v.required.filter(a=>a.found!==null).map(a=>h('p',null,(v.required.length>1?a.title+': ':'')+foundText(a,v)+'.')),none?h('p',null,none):null,h('p',{class:'muted cap'},alertsNote()),updates?null:dismissed(v,opts.onRestore)));
}
const chip=(text,tone='')=>h('span',{class:'hchip'+(tone?' is-'+tone:'')},text);
const row=(cls,main,acts)=>h('div',{class:'upn-it'+cls},h('div',null,main),h('div',{class:'acts'},acts));
/** The panel under the header. onDismiss, onConfigure, onRestore, onClose: what its buttons do. onGo: a link or a player was chosen. */
export function AlertsPanel(snapshot,facts,id,{onConfigure,onClose,onGo,...opts}={}){
 const v=alertItems(snapshot,facts,id,opts),now=leagueNow(),n=v.required.length,group=(name,note,right=null,more='')=>h('div',{class:'upn-g'+more},h('h3',{class:'upn-t'},name),note?h('span',null,'· '+note):null,right);
 const checks=v.checks.filter(c=>c.state!=='failed').map(c=>row('',[c.name,h('small',null,c.text)],c.state==='off'?chip('Doesn’t apply now'):c.mark?chip(c.mark):c.text==='Needs a change.'?chip('See above'):chip('Clear','good')));
 const node=h('div',{class:'upn',role:'dialog','aria-label':'Alerts',on:{click:e=>{if(e.target.closest('a,.hplayer'))onGo?.();}}},h('div',{class:'upn-h'},h('b',null,'Alerts'+(n?' · '+plural(n,'action')+' required':'')),h('span',{class:'r'},v.failed.length&&!n?plural(v.failed.length,'check')+' couldn’t run':checkedText(v))));
 if(!v.mine)node.append(h('div',{class:'upn-msg'},alertsNote()));
 if(n)node.append(group('Action required','counted'),...v.required.map(a=>row(' is-sel',[h('b',null,a.title),h('small',null,[a.text.replace(/\.$/,''),foundText(a,v),dueText(a,now),'also on Home and Game Day, counted once'].filter(Boolean).join(' · '))],[a.due&&levelOf(a.due-now)?chip(levelOf(a.due-now).word+(a.due>now?' · '+countdown(a.due-now):''),levelOf(a.due-now).tone):null,go(a.link)])));
 if(v.failed.length)node.append(h('div',{class:'upn-msg is-stack'},h('b',null,'Not confirmed: '+plural(v.failed.length,'check')+' couldn’t run'),h('small',{class:'muted'},'So this never says “No alerts” or “No actions required”, and nothing is marked complete.')),group('Couldn’t check',''),...v.failed.map(c=>row('',[c.name,h('small',null,c.text)],[h('span',{class:'state not-verified'},'Couldn’t check'),c.link?go(c.link):null])));
 if(v.summary==='noactions')node.append(group('Action required','counted'),h('div',{class:'upn-msg is-stack'},h('b',{class:'h-clear-check'},'✓ No actions required'),h('small',{class:'muted'},ranLine(v)+(v.updates.length||v.offered.length?'. What is below stays until dismissed.':'.'))));
 if(v.summary==='noalerts')node.append(h('div',{class:'upn-msg is-stack'},h('b',{class:'h-clear-check'},'✓ No alerts'),h('small',{class:'muted'},'No action required, no updates, and '+ranText(v)+'.')));
 if(checks.length&&(v.summary==='noalerts'||v.failed.length))node.append(group(v.failed.length?'Checks that ran':'Checks',''),...checks);
 node.append(...(opts.closing?.(true)??[]));
 if(v.offered.length||OFFERS[v.offers])node.append(group('Trade offers','not counted · your choice',null,' upn-dv'),...v.offered.map(u=>row('',[u.title,h('small',null,u.text)],[opts.onDismiss?h('button',{type:'button',class:'ubtn sm','aria-label':'Dismiss: '+u.title,on:{click:()=>opts.onDismiss(u.key)}},'Dismiss'):null,go(u.link)])));
 if(OFFERS[v.offers])node.append(h('div',{class:'upn-msg'},h('small',null,OFFERS[v.offers])));
 node.append(group('Updates','not counted · dismiss any of these',onConfigure?h('span',{class:'r'},h('button',{type:'button',class:'btnlink ulink',on:{click:onConfigure}},'Configure')):null,' upn-dv'));
 if(v.updates.length)node.append(...v.updates.map(u=>row('',[u.kind+': '+u.title,h('small',null,u.players?[playerNames(u),' · ']:null,u.text+(u.warn?'':' · a fact, not an obligation'))],[opts.onDismiss?h('button',{type:'button',class:'ubtn sm','aria-label':'Dismiss: '+u.title,on:{click:()=>opts.onDismiss(u.key)}},'Dismiss'):null,go(u.link)])));
 else node.append(h('div',{class:'upn-msg'},h('small',{class:'muted'},noneRan(v)?'No check could run, so there is nothing to list.':quiet(v)??'None right now.')));
 const back=dismissed(v,opts.onRestore);if(back)node.append(h('div',{class:'upn-msg'},back));
 node.append(h('div',{class:'upn-ft'},h('span',null,'Facts only, never advice. Required items can’t be turned off. ',v.mine?alertsNote():null),onClose?h('button',{type:'button',class:'ubtn sm',on:{click:onClose}},'Close'):null));
 return whenOffersCome(v,node,()=>AlertsPanel(snapshot,facts,id,{onConfigure,onClose,onGo,...opts}));
}
