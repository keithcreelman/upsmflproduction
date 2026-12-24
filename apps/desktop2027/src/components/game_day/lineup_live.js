// This week's lineups, read from the league while the page is open, and the owner's own lineup editor.
// A change is only staged here: startAction checks it against the league's rules, shows the review and is the one place anything is sent.
// Nothing unknown is treated as open: without game times, or once his game has started, a player can't be moved.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {Button} from '../controls/controls.js';
import {FromRead} from '../kit/kit.js';
import {liveRead,startAction,actionNote,canStart,connected} from '../kit/act.js';
import {playerIndex} from '../../data/player_index.js';
import {dateTimeLabel,nflTeam,plural} from '../../format/index.js';
import {arrangeStarters,SLOT_GROUPS,fname} from '../league/season_model.js';
import {PlayerCellOf,slotCell} from './matchup.js';
import {InjuryTag,projectedCell,projectedText,projectedNote,projectedTotal,totalText} from '../player/parts.js';
import {confirmedFinal} from '../../live/live_points.js';
import {weeksText} from '../standings/as_of.js';
import {bestLineup} from './best_lineup.js';
const GROUP={DE:'DL',DT:'DL',CB:'DB',S:'DB'};
const drafts=new Map();                             // staged lineups, by franchise and week; dropped when MFL's own lineup changes
const HAS_BYE='Bye this week';
/** Where a player's NFL game stands. open: he can still be moved. */
export function gameOf(p,games,week,now=Date.now()){
 const g=p.nflTeam?games?.[p.nflTeam]:null;
 if(p.nflTeam==='FA')return {open:false,text:'No NFL team'};
 if(p.bye!=null&&p.bye===week)return {open:true,text:HAS_BYE};
 if(!g)return {open:false,text:'Game not known'};
 const who=(g.isHome?'vs ':'at ')+nflTeam(g.opp),at=Number.isFinite(g.kickoff)&&g.kickoff>0?g.kickoff*1000:null;
 if(g.status==='final')return {open:false,text:who+(confirmedFinal(g,now)?' · Final':' · Clock at 0:00')};   // the clock alone doesn't say it's over: overtime looks the same
 if(g.status!=='scheduled'||(at!==null&&at<=now))return {open:false,text:who+' · Started'};
 return {open:true,text:who+' · '+(at===null?'time not set':dateTimeLabel(at).replace(/^(\w{3}) \w{3} \d+, /,(_,day)=>day+' '))};
}
/** One team's active players with the week's starters marked; null when MFL has no lineup or roster for it. */
export function teamPlayers(read,id){
 const t=read.teams?.find(t=>t.id===id);if(!t?.players||!t.starters)return null;
 const start=new Set(t.starters);
 const players=t.players.filter(p=>p.status==='active').map(p=>({...p,playerId:p.id,pos:GROUP[p.position]??p.position,points:null,starting:start.has(p.id)}));
 return start.size===players.filter(p=>p.starting).length?players:null;
}
/** Starters in slot order as {slot key: player id}; null when they can't be matched to the league's slots. */
export function slotsOf(players){
 const {slots,others}=arrangeStarters(players.filter(p=>p.starting));
 return others.length?null:Object.fromEntries(slots.map(s=>[s.key,s.player?.id??null]));
}
export const SLOTS=arrangeStarters([]).slots.map(({key,group,slot,allowed,note})=>({key,group,slot,allowed,note}));
/** Who could go in a slot now: active, eligible, not already in this lineup, and his game hasn't started. */
export const choicesFor=(slot,draft,players,games,week,now)=>players.filter(p=>slot.allowed.includes(p.pos)&&!Object.values(draft).includes(p.id)&&gameOf(p,games,week,now).open);
const same=(a,b)=>[...a].sort().join()===[...b].sort().join();
const filled=d=>Object.values(d).filter(Boolean);
const said=(text,attrs={})=>h('p',{class:'muted reading',...attrs},text);

const lineOf=(snapshot,p)=>{const who=playerIndex(snapshot).byId.get(p.id);return {...(who??{id:p.id,name:p.name??'MFL player '+p.id,pos:p.pos,rawPos:p.position,team:p.nflTeam&&p.nflTeam!=='FA'?nflTeam(p.nflTeam):null,noTeam:p.nflTeam==='FA'}),known:Boolean(who)};};
/** MFL's projections, only when this copy has them for this very week. */
const projections=(snapshot,week)=>{const index=playerIndex(snapshot);return index.projections?.week===week?{note:projectedNote(index),of:id=>index.byId.get(id)?.projected??null}:null;};
/** Season and last-four averages: what he has scored in UPS, not a projection. */
const avg=v=>v==null?'–':v.toFixed(1);
const form=snapshot=>p=>{const l=lineOf(snapshot,p);return {ppg:l.ppg??null,last:l.lastFour??null,injury:l.injury??null};};
/** What the PPG and Last 4 columns cover. */
const formNote=snapshot=>{const i=playerIndex(snapshot);return i.through<1?'PPG and Last 4 fill in once a week is final.':'PPG is the regular season, '+weeksText(1,i.regularThrough)+'. Last 4 is his last four scored games, through Week '+i.through+'.';};
const starterCell=(snapshot,p)=>{const l=lineOf(snapshot,p);return h('span',null,PlayerCellOf(l),l.injury?[' ',InjuryTag(l)]:null);};
/** Both teams' lineups for a week that isn't final: who starts and when he plays. */
function Lineups({snapshot,ids,read,games,week}){
 const teams=ids.map(id=>({id,players:teamPlayers(read,id)})),sides=teams.map(t=>t.players?arrangeStarters(t.players.filter(p=>p.starting)):null);
 if(sides.every(s=>!s))return [said('Week '+week+' lineups for '+ids.map(fname).join(' and ')+' aren’t available right now.')];
 const who=p=>p?PlayerCellOf(lineOf(snapshot,p)):h('span',{class:'muted'},'Empty'),when=p=>p?games?gameOf(p,games,week).text:'Not available':null;
 const rows=SLOTS.map((s,i)=>({...s,p:sides.map(x=>x?.slots[i].player??null)})),shown=teams.map((t,i)=>({...t,i})).filter(t=>t.players);
 const extra=Math.max(...sides.map(s=>s?s.others.length:0));
 for(let i=0;i<extra;i++)rows.push({key:'o'+i,group:'Other starters',slot:'Starter',note:null,p:sides.map(s=>s?.others[i]??null)});
 const proj=projections(snapshot,week),sum=t=>totalText(projectedTotal(t.players.filter(p=>p.starting).map(p=>({projected:proj.of(p.id)}))));
 return [DataTable({caption:'Week '+week+' lineups, '+shown.map(t=>fname(t.id)).join(' and '),tableClass:'gd-slots gd-now'+(shown.length>1?'':' gd-solo'),rows,grouping:{groups:[...SLOT_GROUPS,'Other starters'],key:r=>r.group,collapsed:new Set()},
   columns:[{key:'slot',label:'Slot',id0:true,render:slotCell},...shown.flatMap((t,n)=>[{key:n?'b':'a',label:fname(t.id),render:r=>who(r.p[t.i])},{key:n?'bg':'ag',label:'Game',render:r=>when(r.p[t.i])},...(proj?[{key:n?'bp':'ap',label:'Projected',num:true,render:r=>r.p[t.i]?projectedCell(proj.of(r.p[t.i].id)):null}]:[])])],
   ...(proj?{foot:{slot:'Projected',...Object.fromEntries(shown.flatMap((t,n)=>[[n?'b':'a',fname(t.id)],[n?'bp':'ap',sum(t)]]))}}:{})}),proj?said(proj.note):null,
  ...teams.filter(t=>!t.players).map(t=>said('The Week '+week+' lineup for '+fname(t.id)+' isn’t available right now.'))];
}
/** The owner's own lineup, slot by slot, with a choice for each slot that is still open. */
function Editor({snapshot,id,read,games,week,redraw,retry}){
 const players=teamPlayers(read,id);if(!players)return [said('The Week '+week+' lineup for '+fname(id)+' isn’t available right now.')];
 const base=slotsOf(players);if(!base)return [...Lineups({snapshot,ids:[id],read,games,week}),said('This lineup couldn’t be matched to its slots, so it can’t be changed here. Set it on MFL.')];
 const key=id+':'+week,kept=drafts.get(key),moved=kept&&!same(kept.from,filled(base));
 if(moved)drafts.delete(key);
 const draft=kept&&!moved?{...kept.slots}:{...base},byId=new Map(players.map(p=>[p.id,p])),was=new Set(filled(base)),now=new Set(filled(draft));
 const into=[...now].filter(x=>!was.has(x)),out=[...was].filter(x=>!now.has(x)),may=canStart(id)&&Boolean(games);
 const put=(slot,playerId)=>{const next={...draft,[slot.key]:playerId||null};if(same(filled(next),filled(base)))drafts.delete(key);else drafts.set(key,{from:filled(base),slots:next});redraw('gd-slot-'+slot.key);};
 const choice=s=>{
  const p=byId.get(draft[s.key])??null;
  if(!may)return null;
  if(p&&!gameOf(p,games,week).open)return h('span',{class:'muted'},'Locked');
  const list=choicesFor(s,draft,players,games,week);if(!list.length)return h('span',{class:'muted'},'No one else to start');
  return h('select',{class:'field sm',id:'gd-slot-'+s.key,'aria-label':'Change '+s.slot+(p?', now '+p.name:', now empty'),on:{change:e=>put(s,e.target.value)}},h('option',{value:p?.id??'',selected:true},p?'Change…':'Choose…'),list.map(x=>{const f=form(snapshot)(x);return h('option',{value:x.id},[x.name,x.pos,f.injury?.status,f.ppg==null?null:avg(f.ppg)+' PPG',proj?.of(x.id)==null?null:'projected '+projectedText(proj.of(x.id)),gameOf(x,games,week).text].filter(Boolean).join(' · '));}));
 };
 const rows=SLOTS.map(s=>({...s,p:byId.get(draft[s.key])??null})),bench=players.filter(p=>!now.has(p.id));
 const names=list=>list.map(x=>byId.get(x)?.name).join(', '),scored=form(snapshot),proj=projections(snapshot,week),num=(key,label,k)=>({key,label,num:true,render:r=>{const p=r.key?r.p:r;return p?avg(scored(p)[k]):null;}});
 const projCol=proj?[{key:'proj',label:'Projected',num:true,render:r=>{const p=r.key?r.p:r;return p?projectedCell(proj.of(p.id)):null;}}]:[],total=proj?totalText(projectedTotal(filled(draft).map(x=>({projected:proj.of(x)})))):null;
 const best=proj&&may?bestLineup({slots:SLOTS,draft,players,games,week,projected:proj.of,injury:id=>form(snapshot)(byId.get(id)).injury?.status??null}):null;
 const named=list=>list.map(x=>[byId.get(x)?.name,' (',[projectedText(proj.of(x)),form(snapshot)(byId.get(x)).injury?.status].filter(Boolean).join(', '),')'].join('')).join(', ');
 const suggestion=!proj||!may?null:h('div',{class:'gd-best'},h('h3',null,'Highest projected lineup'),
  best?[h('p',null,h('b',null,best.total.toFixed(1)),best.gain===null?' projected.':best.gain>0?' projected, '+best.gain.toFixed(1)+' more than this lineup.':' projected.'),
   best.fills>0||best.safer>0?h('p',null,[best.fills>0?'Fills '+plural(best.fills,'empty spot')+'.':null,best.safer>0?'Replaces '+plural(best.safer,'starter')+' listed out or doubtful, or on a bye.':null].filter(Boolean).join(' ')):null,h('p',null,h('b',null,'Start: '),named(best.start)),best.sit.length?h('p',null,h('b',null,'Bench: '),named(best.sit)):null,
   Button({id:'gd-best',label:'Put this in my lineup',variant:'sm',onClick:()=>{if(same(filled(best.slots),filled(base)))drafts.delete(key);else drafts.set(key,{from:filled(base),slots:best.slots});redraw('gd-review');}}),h('p',{class:'muted'},'A suggestion from MFL’s projections. '+(snapshot.injuries?.rows?'It never starts a player listed out or doubtful. Check late injury news yourself.':'MFL’s injury list isn’t available here, so check injuries yourself.')+' Nothing is sent until you review it.')]
   :h('p',null,'No change to your open slots would raise the projected total.'));
 const note=h('p',{class:'muted',id:'gd-lineup-note'},actionNote(id));
 return [moved?said('MFL’s lineup changed since you started, so your earlier changes were cleared.',{role:'status'}):null,
  games?null:h('p',{class:'reading'},'Game times didn’t load, so changes are off. ',Button({label:'Try again',variant:'sm',onClick:retry})),
  h('div',{class:'gd-workspace gd-lineup'},
   DataTable({caption:'Week '+week+' lineup',tableClass:'gd-slots gd-edit',rows,mineKey:r=>into.includes(draft[r.key]),grouping:{groups:SLOT_GROUPS,key:r=>r.group,collapsed:new Set()},columns:[{key:'slot',label:'Slot',id0:true,render:slotCell},{key:'p',label:'Starter',render:r=>r.p?starterCell(snapshot,r.p):h('span',{class:'muted'},'Empty')},...projCol,num('ppg','PPG','ppg'),num('last','Last 4','last'),
     {key:'game',label:'Game',render:r=>r.p?games?gameOf(r.p,games,week).text:'Not available':null},...(may?[{key:'change',label:'Change',render:choice}]:[])],...(proj?{foot:{slot:'Projected',p:'Total of starters',proj:total}}:{})}),
   h('section',null,h('div',{class:'gd-staged',role:'status'},h('h3',null,into.length||out.length?'Your changes':'No changes yet'),into.length?h('p',null,h('b',null,'Starting: '),names(into)):null,out.length?h('p',null,h('b',null,'To the bench: '),names(out)):null),
    into.length||out.length?h('div',{class:'gd-actions'},Button({id:'gd-review',label:'Review lineup',variant:'pri',disabled:!may,describedBy:'gd-lineup-note',onClick:e=>startAction({id:'lineup',args:{starters:filled(draft)},opener:e.currentTarget})}),Button({label:'Undo changes',onClick:()=>{drafts.delete(key);redraw('gd-week');}})):null,note,suggestion,
    h('h3',null,'Bench · '+bench.length),DataTable({caption:'Bench, Week '+week,tableClass:'gd-bench-list',rows:bench,columns:[{key:'name',label:'Player',render:p=>starterCell(snapshot,p)},...projCol,num('ppg','PPG','ppg'),num('last','Last 4','last'),{key:'game',label:'Game',render:p=>games?gameOf(p,games,week).text:'Not available'}]}))),said(formNote(snapshot)),proj?said(proj.note):null];
}
/** A place in the page that fills itself once the league answers. fallback: what this page shows when it isn't connected. */
export function LiveLineup({snapshot,ids,week,edit=false,fallback}){
 const host=h('div',{class:'gd-live'});let last=null;
 const fill=(...nodes)=>host.replaceChildren(...nodes.flat(Infinity).filter(Boolean));
 const show=focus=>{
  const [read,games]=last;
  if(!read||read.state==='not_connected')return fill(fallback);
  fill(FromRead({read,what:edit?'your lineup':'this week’s lineups',onRetry:()=>ask(true),ready:data=>!Number.isInteger(data.week)?[said('MFL’s current week couldn’t be confirmed, so no lineup is shown.',{role:'status'}),Button({label:'Try again',variant:'sm',onClick:()=>ask(true)})]:data.week!==week?[said('MFL hasn’t opened Week '+week+' lineups yet.')]
   :edit?Editor({snapshot,id:ids[0],read:data,games:games?.data?.teams??null,week,redraw:show,retry:()=>ask(true)}):Lineups({snapshot,ids,read:data,games:games?.data?.teams??null,week})}));
  if(focus)(host.querySelector('#'+focus)??document.getElementById('gd-week'))?.focus();
 };
 const ask=force=>Promise.all([liveRead('rosters',{},{force}),liveRead('games',{week},{force})]).then(r=>{last=r;show();});
 fill(connected()?FromRead({read:{state:'loading'},what:edit?'your lineup':'this week’s lineups'}):fallback);ask(false);
 return host;
}
