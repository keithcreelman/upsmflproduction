// Choosing who goes in a spot, who comes out for him, and why a spot can't change. Picking someone only shows what it would do, spot by spot; Apply puts it in the draft.
// Who may go where comes from the lineup rules alone (rules.js), the same ones the phone app uses. Nothing here is sent.
import {h} from '../../lib/dom.js';
import {openWindow} from './window.js';
import {openPlayerProfile} from '../player/profile.js';
import {openPointsEarned} from '../player/points_earned.js';
import {connected} from '../kit/act.js';
import {sectionHref} from '../kit/kit.js';
import {Segmented} from '../controls/controls.js';
import {Chip} from '../front_office/matchup_view.js';
import {nflTeam} from '../../format/index.js';
import {SPOTS,finishTotal,projectedPlace,round} from './week_model.js';
import {Marks,gameText,one,signed,tone,plural,ordinal} from './bits.js';
import {allowsOf} from './lineup_table.js';
import {say,spotName,nameOf,names,nextLock,kickText,unsureOf} from './edit_words.js';

let sortBy='proj';   // kept for the visit
const order=(x,y)=>x<y?-1:x>y?1:0,down=(get)=>(a,b)=>order(get(b)??-Infinity,get(a)??-Infinity),up=(get)=>(a,b)=>order(get(a)??Infinity,get(b)??Infinity),byName=(a,b)=>a.name<b.name?-1:a.name>b.name?1:0;
const lateIn=(edit,slots)=>[...new Set(edit.differs(slots).flatMap(d=>[d.from,d.to]).filter(id=>id&&edit.lock(id).state==='open'&&edit.lockNow(id).state!=='open'))],lateWords=(edit,late)=>[h('b',null,'Nothing was changed. '),'A game has started since you opened this: '+names(edit,late)+'.'];   // a game may start while a window is open
export const byProjection=(a,b)=>(b.proj??-1)-(a.proj??-1)||a.name.localeCompare(b.name);
const sorter=allowed=>({proj:down(p=>p.proj),ppg:down(p=>p.who?.ppg),matchup:up(p=>allowsOf(p,allowed)?.rank),kickoff:up(p=>p.kickoff)});
/** The orders of a list of players. The matchup order puts the defense that has given up the most to his position first. */
export const sorted=(list,by,allowed)=>[...list].sort((a,b)=>sorter(allowed)[by](a,b)||byProjection(a,b)||byName(a,b));
/** What isn't a number in the columns: his last four, his place, the betting lines and the weather. */
const extra=(p,notes)=>{
 const who=p.who,n=notes?.teams?.[p.team]??null,line=[who?.lastFour==null?null:'Last 4: '+one(who.lastFour),who?.pointsRank?p.pos+' '+who.pointsRank.rank+' this season':null,
  n?.spread==null||n.spread===0?null:n.spread<0?'favored by '+Math.abs(n.spread):'underdog by '+n.spread,n?.total==null?null:'game total '+n.total,n?.total==null||n?.spread==null?null:'implied points '+one((n.total-n.spread)/2),n?.sky??null].filter(Boolean);
 return line.length?h('small',{class:'gd-opt-more'},line.join(' · ')):null;
};
const figure=(label,value,title=null)=>h('span',{class:'gd-opt-n',title},h('small',null,label),value);
function Figures({model,p,allowed,adjusted}){
 const a=allowsOf(p,allowed),b=p.game&&p.pos?adjusted?.teams?.[nflTeam(p.game.opp)]?.[p.pos]??null:null,place=projectedPlace(model,p);
 return [figure('Projected',p.proj===null?h('span',{class:'gd-none'},'None'):h('b',{class:'gd-proj'},one(p.proj)),place?p.pos+' '+place+' this week':null),figure('PPG',p.who?.ppg==null?'–':one(p.who.ppg)),
  figure('Opponent allows',a?Chip(a,one(a.perGame)+' a game to '+p.pos):p.game?'–':'No game',b?'Adjusted for who that defense has faced: '+ordinal(b.rank)+' most of '+b.of:null)];
}
/** A list to pick one from, what the pick would do, and one button that puts it in the draft. groups(): [{title, rows: [{p, small?, r, label}]}], r: what putPlayer answered. */
function chooser({model,edit,title,lead,groups,opener,allowed,adjusted,notes,redraw,after=null,actions=[],sort=true,none:nobody}){
 let on=null;const name='gd-pick-'+Math.random().toString(36).slice(2,7),lists=h('div',{class:'gd-opts'}),effect=h('div',{class:'gd-effect',role:'status'}),problem=h('p',{class:'gd-callout is-bad',hidden:true});
 const rows=()=>groups.flatMap(g=>g.rows),apply=()=>dlg.dialog.querySelector('.udlg-f .pri');
 const show=()=>{const x=rows().find(x=>x.p.id===on),b=apply();if(b)b.disabled=!x;effect.hidden=!x;problem.hidden=true;if(x)effect.replaceChildren(...Effect(edit,x.r.slots));};
 const draw=()=>{lists.replaceChildren(...groups.filter(g=>g.rows.length).flatMap(g=>[g.title?h('h3',null,g.title):null,h('ul',{class:'gd-options'},[...g.rows].sort((a,b)=>sort?(sorter(allowed)[sortBy](a.p,b.p)||byProjection(a.p,b.p)):0).map(x=>h('li',null,h('label',{class:'gd-opt'},
   h('input',{type:'radio',name,value:x.p.id,checked:on===x.p.id,'aria-label':x.label,on:{change:()=>{on=x.p.id;show();}}}),h('span',{class:'gd-opt-who'},h('b',null,x.p.name),Marks(x.p),h('small',null,h('b',{class:'gd-ps'},x.p.pos??'No position'),' '+[x.p.team,gameText(x.p)].filter(Boolean).join(' · ')),x.small?h('small',null,x.small):null,extra(x.p,notes)),Figures({model,p:x.p,allowed,adjusted})))))].filter(Boolean)));};
 const dlg=openWindow({title,returnFocus:opener,body:h('div',{class:'gd-dialog gd-chooser'},lead?h('p',{class:'gd-foot'},lead):null,
   sort&&rows().length>1?Segmented({name:'gd-sort',label:'Order',options:[['proj','Projection'],['ppg','PPG'],['matchup','Matchup'],['kickoff','Kickoff']].map(([id,label])=>({id,label})),value:sortBy,onChange:v=>{sortBy=v;draw();}}):null,
   rows().length?lists:h('p',{class:'gd-soft'},nobody),after),
  actions:[...actions(()=>dlg),...(rows().length?[{label:'Apply to my draft',variant:'pri',keepOpen:true,onClick:()=>{
   const x=rows().find(x=>x.p.id===on);if(!x)return;
   const late=lateIn(edit,x.r.slots);if(late.length)return dlg.late(late);
   dlg.close('pick');x.done(x);}}]:[])]});
 dlg.late=late=>{problem.hidden=false;problem.replaceChildren(...lateWords(edit,late));};dlg.dialog.classList.add('is-wide');dlg.dialog.querySelector('.udlg-b').after(h('div',{class:'gd-effect-box'},effect,problem));draw();show();
 return dlg;
}
/** What a pick does to every spot it touches, before it is applied, and to the projected finish. */
export function Effect(edit,next){
 const now=new Set(edit.ids),then=Object.values(next).filter(Boolean),out=edit.ids.filter(x=>!then.includes(x)),inn=then.filter(x=>!now.has(x)),rows=edit.differs(next);
 const who=id=>id?[nameOf(edit,id),edit.line(id)?.proj==null?null:h('small',null,' '+one(edit.line(id).proj))]:'Empty',total=finishTotal(edit.team,then),d=edit.finish?.total!=null&&total?.total!=null&&!unsureOf([...inn,...out],edit.finish,total)?round(total.total-edit.finish.total):null;
 return [h('ul',{class:'gd-effect-rows'},rows.map(r=>h('li',null,h('span',{class:'gd-spot'},spotName(r.key)),h('span',null,who(r.from)),h('span',{class:'gd-to','aria-hidden':'true'},'→'),h('span',{class:'sr-only'},' becomes '),h('b',null,who(r.to))))),
  !inn.length&&!out.length?h('p',null,'The same players start, so nothing changes at MFL. It only changes the spots shown here.')
   :h('p',null,out.length?names(edit,out)+(out.length===1?' goes':' go')+' to the bench. ':null,d===null?'The change in your projected finish isn’t known: a projection is missing.':['Projected finish ',one(edit.finish.total),' → ',h('b',null,one(total.total)),' (',h('b',{class:tone(d)},signed(d)),').'])];
}
const HELD={taxi:'On the taxi squad. Promote him in Front Office first.',ir:'On injured reserve. Activate him in Front Office first.'};
/** Everyone who plays the position and can't go in now, folded, each with the reason. */
function Held(edit,key,open){
 const list=edit.held(key).map(x=>({...x,p:edit.line(x.playerId)})).filter(x=>x.p).sort((a,b)=>byProjection(a.p,b.p));if(!list.length)return null;
 return h('details',{class:'gd-held',open},h('summary',null,'Can’t go here now ',h('span',{class:'gd-soft'},String(list.length))),h('ul',null,list.map(x=>h('li',null,h('span',null,h('b',null,x.p.name),' ',h('small',null,[x.p.pos,x.p.team].filter(Boolean).join(' '))),h('span',null,HELD[x.code]??x.why+(x.code==='kicked_off'&&x.p.kickoff?', '+kickText(edit,x.p.kickoff):'')+'.')))));
}
/** A spot's own window: who can go in, from the bench or from another spot, and who can't. A spot whose player has started opens the reason instead. */
export function PickDialog({model,edit,slot,line,opener,allowed,adjusted=null,notes,redraw}){
 if(isShut(edit,line))return LockDialog({model,edit,slot,line,opener});
 const done=(label,words)=>x=>{edit.stage(x.r.slots,label(x));say(words(x));redraw('gd-slot-'+slot.key);},row=(id,more)=>({p:edit.line(id),r:edit.put(slot.key,id),...more});
 const bench=edit.choices(slot.key).map(c=>row(c.playerId,{label:'Start '+nameOf(edit,c.playerId)+' at '+slot.slot,small:c.shifts.length?names(edit,c.shifts)+' would be shown in another spot.':null,done:done(x=>'Start '+x.p.name,x=>x.p.name+' is in your draft. Nothing is sent.')})).filter(x=>x.p);
 const swaps=edit.swaps(slot.key).map(c=>row(c.playerId,{label:'Swap '+nameOf(edit,c.playerId)+' into '+slot.slot,small:'Now at '+spotName(c.from),done:done(x=>'Swap '+x.p.name,x=>x.p.name+' is now shown at '+slot.slot+'. The same players start.')})).filter(x=>x.p);
 return chooser({model,edit,title:line?slot.slot+': '+line.name:'Fill '+slot.slot,opener,allowed,adjusted,notes,redraw,groups:[{title:swaps.length?'From your bench':null,rows:bench},{title:'Swap with another starter',rows:swaps}],
  lead:line?[line.proj===null?'No projection':'Projected '+one(line.proj),line.state==='noGame'?'On his bye':gameText(line)].join(' · ')+'. This spot takes '+slot.allowed.join(', ')+'.':'This spot takes '+slot.allowed.join(', ')+'.',
  none:'Nobody fits here and can still be moved.',after:Held(edit,slot.key,!bench.length&&!swaps.length),
  actions:dlg=>line?[{label:'Leave this spot empty',keepOpen:true,onClick:()=>{const r=edit.put(slot.key,null);if(!r.ok)return;const late=lateIn(edit,r.slots);if(late.length)return dlg().late(late);dlg().close('empty');edit.stage(r.slots,'Bench '+line.name);say(slot.slot+' is empty. Nothing is sent.');redraw('gd-slot-'+slot.key);}}]:[]});
}
/** Start on a bench row: straight into an empty spot that takes him, otherwise "who comes out?" */
export function StartDialog({model,edit,line,opener,allowed,adjusted=null,notes,redraw}){
 const spots=SPOTS.map(s=>({s,now:edit.line(edit.slots[s.key])??null,r:edit.put(s.key,line.id)})).filter(x=>x.r.ok),done=x=>{edit.stage(x.r.slots,'Start '+line.name);say(line.name+' is in your draft. Nothing is sent.');redraw('gd-slot-'+(Object.keys(x.r.slots).find(k=>x.r.slots[k]===line.id)??x.s.key));};
 const free=spots.find(x=>!x.now);if(free)return done(free);
 // the player who leaves is the one missing afterward: a started player keeps his place and is only shown elsewhere
 const seen=new Set(),unknownLast=(a,b)=>(a.proj===null)-(b.proj===null)||byProjection(b,a),out=spots.map(x=>({...x,p:edit.line(edit.ids.find(id=>!Object.values(x.r.slots).includes(id)))})).filter(x=>x.p&&!seen.has(x.p.id)&&seen.add(x.p.id)).sort((a,b)=>unknownLast(a.p,b.p));   // the lowest projection first; someone without one can't be called the lowest
 return chooser({model,edit,title:'Start '+line.name,opener,allowed,adjusted,notes,redraw,sort:false,groups:[{title:null,rows:out.map(x=>({...x,label:'Bench '+x.p.name,done}))}],lead:[line.proj===null?'No projection':'Projected '+one(line.proj),gameText(line)].join(' · ')+'. Who comes out?',none:'Every starter who could make room is locked.',actions:()=>[]});
}
/** Whether a spot's player can't be moved: his game has started, or it can't be confirmed that it hasn't. */
export const isShut=(edit,line)=>{if(!line)return false;const lock=edit.lock(line.id);return !['open','bye'].includes(lock.state)&&lock.code!=='no_nfl_team';};
/** Why a spot can't change: his own game, never a league deadline. What is still open, and the way to his scoring and his page. */
export function LockDialog({model,edit,slot,line,opener}){
 const lock=edit.lock(line.id),sure=lock.state==='locked',open=edit.ids.filter(id=>edit.lock(id).state==='open').length+edit.check.empty.length,next=nextLock(edit),n=line.points;
 return openWindow({title:slot.slot+': '+line.name,returnFocus:opener,body:h('div',{class:'gd-dialog'},
   h('p',{class:'gd-lead'},h('b',null,sure?'Locked. ':'Can’t be confirmed. '),sure?(lock.code==='final'?'His game is over':'His game has started')+(line.kickoff?', '+kickText(edit,line.kickoff):'')+'.':lock.text+', so he is treated as one who can’t be moved.'),
   h('p',null,sure?'Each player locks at his own kickoff. He stays in your Week '+model.week+' lineup, and nobody can take his place.':'It opens again as soon as his game time is known.'),
   h('p',null,open?plural(open,'other spot')+(open===1?' is':' are')+' still open.'+(next?' The next one locks '+kickText(edit,next)+'.':''):'Every other spot is locked too.'),
   h('p',{class:'gd-soft'},'This is only about this week’s lineup. Contract, roster and trade deadlines are separate: ',h('a',{class:'ulink',href:sectionHref('league','Calendar')},'league calendar'),'.')),
  actions:[...(n!==null&&connected()?[{label:'How he scored',keepOpen:true,onClick:()=>openPointsEarned({playerId:line.id,name:line.name,week:line.week,official:n,live:['playing','over'].includes(line.state),pos:line.pos})}]:[]),...(line.who?[{label:'Open his profile',variant:'pri',keepOpen:true,onClick:w=>{w.close('go');openPlayerProfile(line.id,opener);}}]:[])]});
}
