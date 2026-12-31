// The small pieces every Game Day view shares, so a score, a projection and a missing answer look and read the same everywhere:
//   points       large and solid                     projected    smaller, in the estimate color, with its own label
//   not known    words, never a number                out of date  the last good score, marked with its time
import {h} from '../../lib/dom.js';
import {Identity} from '../identity/identity.js';
import {openPlayerProfile} from '../player/profile.js';
import {PointsButton} from '../player/points_earned.js';
import {Face} from '../player/portrait.js';
import {lockIcon} from '../icons.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {store} from '../../core/store.js';
import {personal} from '../../core/whose.js';
import {nflTeam} from '../../format/index.js';
import {fname} from '../league/season_model.js';
import {GAME_OVER,overWord} from '../league/result_label.js';
import {kickoffText} from './week_model.js';
import {overProjection} from '../../data/pregame.js';
import {halfUpText} from '../../data/half_up.js';
export const one=n=>halfUpText(n);
export const signed=n=>(n>0?'+':n<0?'−':'')+halfUpText(Math.abs(n));
export const plural=(n,word,many=word+'s')=>n+' '+(n===1?word:many);
export const ordinal=n=>n+(n%100>10&&n%100<14?'th':['th','st','nd','rd'][n%10]??'th');
export const tone=d=>d>0?'gd-up':d<0?'gd-down':null;
export const Mark=(id,slot='tableCell')=>Identity({franchise:franchiseById(id),slot});
export const Team=(id,slot)=>h('span',{class:'gd-team-name'},Mark(id,slot),h('b',null,fname(id)));
export const none=words=>h('span',{class:'gd-none'},h('span',{'aria-hidden':'true'},'–'),h('span',{class:'sr-only'},words));
const own=personal(store);
/** Whether the optional Projected remaining column is on. Off until the owner turns it on; remembered in this browser like the table photos. */
export const remaining={get on(){return own.get('gameday.remaining',false)===true;},set on(v){own.set('gameday.remaining',v===true);}};

/** Headshots beside the names on Game Day: on wherever there is room for them, until the owner hides them. Remembered in this browser, apart from the other tables' photos. */
export const headshots={get on(){const v=own.get('gameday.headshots',null);return v===null?(globalThis.innerWidth??1440)>=700:v===true;},set on(v){own.set('gameday.headshots',v===true);}};
export const HeadshotsOption=redraw=>h('label',{class:'fo-display-option'},h('input',{type:'checkbox',id:'gd-headshots',checked:headshots.on,on:{change:e=>{headshots.on=e.target.checked;redraw();}}}),'Headshots');
/** A lock, and the reason in words for whoever can't see it. */
export const Lock=(words='Locked')=>h('span',{class:'gd-lock is-icon',title:words},lockIcon(),h('span',{class:'sr-only'},words));

/** A section: one heavy rule, its title, and a short note at the right. */
export const Section=({id,title,note=null,className=''},...body)=>h('section',{class:('gd-sec '+className).trim(),'aria-labelledby':'gd-h-'+id},h('div',{class:'gd-sec-h'},h('h3',{id:'gd-h-'+id},title),note?h('span',{class:'gd-sec-note'},note):null),body);
/** A block that folds, remembering its state in `folds`. */
export function Fold({id,title,count,folds,start=true},...body){
 const node=h('details',{class:'gd-fold',id:'gd-fold-'+id,open:folds[id]??start},h('summary',{'data-fk':'gd-fold:'+id},h('b',null,title),count==null?null:h('span',{class:'gd-soft'},' ',count)),body);
 node.addEventListener('toggle',()=>{folds[id]=node.open;});return node;
}
const SHORT={Questionable:'Q'};
/** His MFL listing and his bye, as the marks beside his name. A listing is written out unless it is Questionable. */
export const Listing=status=>h('span',{class:'pp-code'+(/^(IR|Out|Suspend|PUP|Doubt)/i.test(status)?' is-out':''),title:status+'. MFL can leave a listing up after the game it was for.'},SHORT[status]?[h('span',{'aria-hidden':'true'},SHORT[status]),h('span',{class:'sr-only'},' '+status)]:status);
export const Marks=p=>[p.injury??p.today?Listing(p.injury??p.today):null,p.state==='noGame'&&!p.noTeam?h('span',{class:'pp-code is-out'},'Bye'):null];
export const minutesLeft=s=>Math.ceil(s/60)+' min left';
const against=p=>p.game?(p.game.isHome?'vs ':'at ')+nflTeam(p.game.opp):null;
/** His NFL game in one line: who, and where it stands. A clock at zero is only called over once the game surely is. */
export function gameText(p){
 if(p.noTeam)return 'No NFL team';if(p.state==='noGame')return 'No game';
 const at=/^Final/.test(p.clock??'')?GAME_OVER:p.clock??{playing:p.secondsLeft<3600?minutesLeft(p.secondsLeft):'Started',over:'Clock at 0:00',final:p.points===null?'No score':GAME_OVER,ended:GAME_OVER,notStarted:p.kickoff===null?(p.game?'time not set':p.later?'Game not known':'Not started'):kickoffText(p.kickoff),unknown:p.started?'Started':p.game?'Not known':'Game not known'}[p.state];
 return [against(p),at,p.ball].filter(Boolean).join(' · ');
}
export const GameLine=p=>h('span',{class:'gd-game'+(p.state==='playing'?' is-on':'')},gameText(p).split(' · ').flatMap((part,i,all)=>i?[h('span',{class:i===1&&/^(vs|at) /.test(all[0])?'gd-where':null},' · '),h('span',null,part)]:[h('span',{class:/^(vs|at) /.test(part)&&all.length>1?'gd-where':null},part)]));
/** How much of his game has been played, while it is on. */
export const Progress=p=>p.state==='playing'&&Number.isFinite(p.secondsLeft)?h('progress',{class:'gd-progress',max:'60',value:String(60-Math.ceil(p.secondsLeft/60)),'aria-label':minutesLeft(p.secondsLeft)}):null;
/** His name (always the same button as everywhere else), his injury code and one line under it. */
export function Who(p,{under=null,pos=true,team=true}={}){
 const small=pos||team&&p.team?[pos?h('b',{class:'gd-ps'},p.pos??'No position'):null,pos&&team&&p.team?' ':null,team?p.team:null]:null;
 return h('span',{class:'gd-player'},headshots.on&&p.who?Face(p.who):null,h('span',{class:'gd-who'},h('span',{class:'gd-nm'},p.who?h('button',{type:'button',class:'ubtn fo-player','data-player':p.id,on:{click:e=>openPlayerProfile(p.id,e.currentTarget)}},p.name):h('span',{class:'gd-plain'},p.name),
   Marks(p)),under||small?h('small',null,small,under?[small?' · ':null,under]:null):null));
}
/** 'RB 4 that week', once every player's scores for the week are here. */
export const weekPlace=(p,week)=>{const f=p.who?.finishes?.find(x=>x.week===week);return f?.place?h('span',{class:'gd-game'},h('span',null,p.pos+' '+f.place+' that week')):null;};
/** '4.2 above projection', against MFL's projection from before his kickoff. Nothing when that wasn't kept. */
export const Beat=(p,kept)=>{const x=overProjection(p,kept);return x?h('span',{class:['gd-beat',tone(x.d)].filter(Boolean).join(' '),title:'Projected '+one(x.projected)+' before kickoff'},x.d?one(Math.abs(x.d))+(x.d>0?' above':' below')+' projection':'Met his projection'):null;};
/** The small line under a name, from the parts there are. */
export const under=(...parts)=>{const list=parts.filter(Boolean);return list.length?list.flatMap((x,i)=>i?[' · ',x]:[x]):null;};
/** Points scored, which open how they were earned. Words or a dash when there are none yet; never a 0 he hasn't earned. */
export function Points(p){
 if(p.points!==null)return PointsButton({playerId:p.id,name:p.name,week:p.week,official:p.points,live:['playing','over'].includes(p.state),pos:p.pos,className:'gd-pts'},one(p.points));
 return {notStarted:()=>none('Not started'),noGame:()=>none('Bye'),final:()=>none('No score recorded')}[p.state]?.()??none('Not available');
}
/** Why there is no projected finish for him, in words. */
export const noFinish=p=>p.state==='noGame'?'Bye':p.state==='unknown'||p.state==='ended'||p.state==='playing'&&p.points===null?'Not available':p.proj===null?'No projection':/^ir\b/i.test(p.injury??'')?'Injured reserve':'Listed out';
/** What he is on course for. Before his game it is his projection; once it is over it is what he scored. */
export const Finish=p=>p.finish!==null?h('span',{class:'gd-proj'+(['over','final'].includes(p.state)?' is-done':'')},one(p.finish)):none(noFinish(p));
export const Left=p=>p.left!==null?h('span',{class:'gd-proj'},one(p.left)):['over','final'].includes(p.state)?h('span',{class:'gd-none'},'Done'):none(noFinish(p));
/** A team's big number, or where its week stands in words. */
export function Score(model,t,className=''){
 const n=t?.points;
 if(n!=null)return h('span',{class:('gd-points '+className).trim()},one(n));
 return h('span',{class:('gd-waiting '+className).trim()},model.final?'No score':t?.started||model.scores.state==='none'?'Not available':!t?.asked&&!t?.known?'Not played yet':'Not started');
}
/** "7 playing · 7 to play", then "Final" or "Unofficial" by the shared rule once the week is over. */
export function counts(model,t){
 if(!t)return '';if(model.final)return t.points===null?'':overWord(model.snapshot,model.week);
 const out=[t.playing?t.playing+' playing':null,t.toPlay?t.toPlay+' to play':null].filter(Boolean).join(' · ');
 return out||(t.started&&t.playing===0&&t.toPlay===0?'All starters done':'');
}
/** Leads / trails / level now, won / lost / tied once final. */
export function marginText(model,a,b){
 if(a?.points==null||b?.points==null)return null;const d=Math.round((a.points-b.points)*10)/10,by=halfUpText(Math.abs(d));
 return {d,text:model.final?fname(a.id)+(d>0?' won by '+by:d<0?' lost by '+by:' tied'):fname(a.id)+(d>0?' leads by '+by:d<0?' trails by '+by:' is level')};
}
export const chip=(d,final)=>h('span',{class:'gd-chip '+(d>0?'gd-w':d<0?'gd-l':'gd-t')+(final?' is-final':'')},final?(d>0?'W':d<0?'L':'T'):d>0?'Leads':d<0?'Trails':'Level');
