// The lineup itself: one team or two, spot by spot, wide, narrow or phone sized. It only draws; editing comes in through `edit` (editor.js).
import {h} from '../../lib/dom.js';
import {nflTeam} from '../../format/index.js';
import {fname} from '../league/season_model.js';
import {icon,lockIcon} from '../icons.js';
import {Chip,givesUp} from '../front_office/matchup_view.js';
import {changeLine,undoButton} from './editor.js';
import {isShut} from './picker.js';
import {GROUPS,sums,placed,placedByScore,finishTotal} from './week_model.js';
import {Who,noFinish,weekPlace,GameLine,Progress,Points,Finish,Left,one,none,ordinal,remaining,Beat,under} from './bits.js';
const Num=v=>v==null?none('Not available'):one(v);
/** What the opponent's defense allows to his position, as a plain place: 1st gives up the most. */
export const allowsOf=(p,allowed)=>p?.game&&p.pos?allowed?.teams?.[nflTeam(p.game.opp)]?.[p.pos]??null:null;
/** The same place, allowing for who that defense has faced. */
export const adjustedOf=(p,adjusted)=>p?.game&&p.pos?adjusted?.teams?.[nflTeam(p.game.opp)]?.[p.pos]??null:null;
/** How strong his opponent is against his position: the plain place, and the one adjusted for that defense's schedule. */
export function Strength(p,allowed,adjusted){
 const raw=allowsOf(p,allowed),adj=adjustedOf(p,adjusted);if(!raw&&!adj)return none('Not available');
 return h('span',{class:'gd-strength'},raw?Chip(raw,one(raw.perGame)+' per game to '+p.pos):none('Not available'),adj?h('small',{title:'Adjusted for who that defense has faced: '+ordinal(adj.rank)+' most of '+adj.of},'Adj. '+givesUp(adj)):null);
}
export const Empty=allowed=>h('span',{class:'gd-player'},h('span',{class:'gd-who'},h('b',{class:'gd-empty'},'Empty spot'),h('small',null,allowed.join(', '))));
export const pickLabel=(s,p,shut=null)=>shut?s.slot+': '+p.name+', '+(shut==='locked'?'locked':'can’t be confirmed')+'. See why':p?s.slot+': change '+p.name:'Choose a player for '+s.slot;
/** The spot itself: a button that opens who can go there; a lock once its player has started, which opens why. Plain words where nothing can be changed. */
function SpotCell(r,edit,onPick,words=r.slot,quiet=false){
 const plain=h('span',{class:'gd-spot'},words);if(!edit?.slots||!onPick||r.group==='Other starters')return plain;
 const shut=isShut(edit,r.a)?edit.lock(r.a.id).state:null;if(!shut&&!edit.may)return plain;
 return h('button',{type:'button',class:'gd-spot-btn '+(shut?'gd-locked':'gd-pick')+(!r.a?' is-open':''),id:quiet?null:'gd-slot-'+r.key,'aria-label':pickLabel(r,r.a,shut),title:shut?edit.lock(r.a.id).text:null,on:{click:e=>onPick(r,r.a,e.currentTarget)}},h('span',null,words),shut==='locked'?lockIcon():shut?h('span',{'aria-hidden':'true'},'?'):icon('chevron-down'));
}
/** Under a changed spot: who he came in for, and the way to take back just that. */
function ChangeNote(r,edit,redraw){const c=redraw&&r.pair;return c?h('span',{class:'gd-change-note'},c.in&&c.out?['In for '+(edit.line(c.out)?.name??'a player no longer here'),' ']:c.in?'New starter ':[changeLine(edit,{...c,key:null}),' '],undoButton(edit,c,()=>redraw('gd-slot-'+r.key))):null;}
/** The rows of a lineup: spots, the two teams' players, what changed. */
export function lineupRows(model,mine,theirs,edit){
 const place=model.final?placedByScore:placed,a=edit?.slots?{slots:placed(mine,[]).slots.map(s=>({...s,line:mine.lines.get(edit.slots[s.key])??null})),others:[]}:mine.known?place(mine):null,b=theirs?.known?place(theirs):null,shape=a??b;if(!shape)return null;
 const rows=shape.slots.map((s,i)=>({...s,a:a?.slots[i].line??null,b:b?.slots[i].line??null,pair:edit?.pairs?.find(c=>c.in&&c.in===a?.slots[i].line?.id)??null}));
 // someone benched with nobody in for him: said on the spot he left, or on the first empty one
 for(const c of edit?.pairs?.filter(c=>!c.in)??[]){const free=rows.filter(r=>!r.a&&!r.pair);const at=free.find(r=>edit.base[r.key]===c.out)??free[0];if(at)at.pair=c;}
 for(const r of rows)r.changed=Boolean(r.pair);
 for(let i=0;i<Math.max((a?.others??[]).length,(b?.others??[]).length);i++)rows.push({key:'o'+i,group:'Other starters',slot:'Starter',note:null,allowed:[],a:a?.others[i]??null,b:b?.others[i]??null,changed:false});
 return rows.map((r,i)=>({...r,first:i>0&&rows[i-1].group===r.group&&rows[i-1].slot!==r.slot}));
}
const ALL='Starters, highest first';
const shows=(r,pos)=>pos==='All'||r.a?.pos===pos||r.b?.pos===pos||(!r.a&&r.allowed.includes(pos));
const best=p=>p?.points??-Infinity,later=p=>p?.finish??-Infinity,byBest=(x,y)=>best(y)-best(x)||later(y)-later(x);
/** The same starters with the highest scores first, each team in its own order. Your spot stays beside your player, so changing him still works. */
function ranked(rows){
 const b=rows.map(r=>r.b).sort(byBest);
 return [...rows].sort((x,y)=>byBest(x.a,y.a)).map((r,i)=>({...r,b:b[i]??null,group:ALL,first:false}));
}
/**
 * Lineup({model, mine, theirs?, edit?, pos, size, allowed?, folded, show, onPick})
 *   allowed, adjusted: points given up to each position, plain and allowing for each defense's schedule   order: 'spot' or 'points'     size: 'wide' | 'compact' | 'phone'     edit: from editing() in draft.js     onPick(slot, line, button): a press on a spot     show: phone only, 'both' has the opponent beside each spot     redraw: draws the page again after one change is taken back
 *   A table of its own: the approved ledger sums a group's points in its heading row, and shares one heading row between both teams.
 */
export function Lineup({model,mine,theirs=null,edit=null,pos='All',size='wide',order='spot',allowed=null,adjusted=null,folded,show='both',onPick,redraw=null}){
 const all=lineupRows(model,mine,theirs,edit);if(!all)return null;const kept=all.filter(r=>shows(r,pos)),rows=order==='points'?ranked(kept):kept;
 if(!rows.length)return h('p',{class:'gd-soft'},'No '+pos+' in '+(theirs?'either lineup':'this lineup')+'.');
 if(size==='phone')return PhoneLineup({model,mine,theirs:show==='both'?theirs:null,edit,rows,onPick,redraw});
 const wide=size==='wide',before=model.state==='before'||model.state==='later',final=model.final,rest=remaining.on&&!final&&!before,solo=!theirs,left={left:true},num={};
 const chooseHere=(r,own)=>own&&onPick&&edit?.may?EmptyButton(r,onPick):Empty(r.allowed),done=p=>['over','final'].includes(p.state)&&p.points!==null?h('span',{class:'gd-none'},'Done'):Finish(p);
 const who=(p,r,own)=>p?Who(p,{under:under(wide?final&&solo?weekPlace(p,model.week):null:final?null:GameLine(p),Beat(p,model.pregame))}):own?chooseHere(r,own):h('span',{class:'gd-none'},'Empty spot');
 const col=(key,label,render,more=num)=>({key,label,render,...more});
 const side=(k,own)=>{const get=r=>r[k],name=[col(k,solo?'Player':fname(own?mine.id:theirs.id),r=>own?[who(get(r),r,own),ChangeNote(r,edit,redraw)]:who(get(r),r,own),left),wide?col(k+'g','Game',r=>get(r)?[GameLine(get(r)),Progress(get(r))]:null,left):null].filter(Boolean);
  const nums=[before?null:col(k+'p','Points',r=>get(r)?Points(get(r)):null),rest?col(k+'l','Projected remaining',r=>get(r)?Left(get(r)):null):null,final?null:col(k+'f',before?'Projection':'Projected finish',r=>get(r)?done(get(r)):null)].filter(Boolean);
  return own?[...name,...nums]:[...nums.reverse(),...name];};
 const allows=col('allows','Opponent allows',r=>r.a?Strength(r.a,allowed,adjusted):null),ppg=col('avg','PPG',r=>r.a?Num(r.a.who?.ppg):null);
 const form=!solo&&before&&wide&&edit?[ppg,allows]:solo&&!final?[ppg,col('last','Last 4 weeks',r=>r.a?Num(r.a.who?.recentPPG):null),...(wide?[col('rank','Position rank',r=>r.a?r.a.who?.pointsRank?r.a.pos+' '+r.a.who.pointsRank.rank:none('Not ranked'):null),
  allows]:[])]:[];
 const columns=[col('slot','Spot',null,left),...side('a',true),...form,...(theirs?side('b',false):[])],lead=columns.findIndex(c=>!c.left);
 const caption='Week '+model.week+' starters'+(theirs?', '+fname(mine.id)+' and '+fname(theirs.id):''),part=c=>c.key.length===2&&'ab'.includes(c.key[0])?[c.key[0],c.key[1]]:[null,null];
 const sumOf=(c,list)=>{const [k,what]=part(c),v=k&&'pfl'.includes(what)?sums(list.map(r=>r[k]))[{p:'points',f:'finish',l:'left'}[what]]:null;return v===null?k&&'pfl'.includes(what)&&!before&&!final?none('Not available'):null:one(v);};
 // a heading row's empty cells after the numbers belong to a name, so they run together
 const groups=[ALL,...GROUPS,'Other starters'].map(g=>[g,rows.filter(r=>r.group===g)]).filter(([,l])=>l.length);
 const cell=(c,r)=>h('td',{'data-column':c.key,class:[c.left?'gd-left':null,c.key[0]==='b'?'gd-theirs':null].filter(Boolean).join(' ')||null},c.render(r));
 const body=([g,list])=>{const shut=folded.has(g),flip=e=>{if(shut)folded.delete(g);else folded.add(g);const t=e.currentTarget.closest('tbody'),next=body([g,list]);t.replaceWith(next);next.querySelector('.gd-group-name').focus();};
  return h('tbody',{class:shut?'is-shut':null},h('tr',{class:'gd-group-row'},h('th',{scope:'colgroup',colspan:lead,class:'gd-left'},h('button',{type:'button',class:'gd-group-name','data-fk':'gd-group:'+g,'aria-expanded':String(!shut),on:{click:flip}},g)),columns.slice(lead).map(c=>h('td',{class:c.key[0]==='b'?'gd-theirs':null},sumOf(c,list)))),
   shut?null:list.map(r=>h('tr',{class:[r.first?'is-first':null,r.changed?'is-changed':null,!r.a&&edit&&!unset(edit)?'is-empty':null,!final&&edit&&isLocked(edit,r.a)?'is-locked':null].filter(Boolean).join(' ')||null},h('th',{scope:'row',class:'gd-left gd-spot-cell','data-column':'slot'},SpotCell(r,edit,onPick)),columns.slice(1).map(c=>cell(c,r)))));};
 // beside an opponent the band above has both totals; on its own the lineup adds itself up
 const finish=edit?.finish??(final?null:finishTotal(mine,mine.starterIds)),total=c=>{const what=part(c)[1];return what==='p'?mine.points===null?h('span',{class:'gd-none'},'Not available'):h('span',{class:'gd-pts'},one(mine.points)):what==='f'?finish?.total==null?h('span',{class:'gd-none'},'Not available'):h('span',{class:'gd-proj'},one(finish.total)):what==='l'?finish?.left==null?h('span',{class:'gd-none'},'Not available'):h('span',{class:'gd-proj'},one(finish.left)):null;};
 return h('div',{class:'gd-slots-box'},h('table',{class:['gd-slots',final?'':'gd-now',solo?'gd-solo':'gd-two-teams',onPick||edit?.slots&&solo?'gd-edit':'','is-'+size].filter(Boolean).join(' ')},h('caption',{class:'sr-only'},caption),
  h('thead',null,h('tr',null,columns.map(c=>h('th',{scope:'col',class:[c.left?'gd-left':null,c.key[0]==='b'?'gd-theirs':null].filter(Boolean).join(' ')||null},c.label)))),groups.map(body),
  solo&&!before?h('tfoot',null,h('tr',null,h('th',{scope:'row',colspan:lead,class:'gd-left'},'Total'),columns.slice(lead).map(c=>h('td',null,total(c))))):null));
}
const isLocked=(edit,p)=>Boolean(p)&&edit.lock(p.id).state==='locked';
/** A later week nobody has set anything in yet: empty is where it starts, not something to fix. */
const unset=edit=>Boolean(edit.later)&&!edit.ids.length;
/** An empty spot is the plainest thing on the page to press. */
const EmptyButton=(r,onPick)=>h('button',{type:'button',class:'gd-fill',tabindex:'-1','aria-hidden':'true',on:{click:e=>onPick(r,null,e.currentTarget.closest('tr,li').querySelector('.gd-spot-btn'))}},h('b',null,'Empty: choose a player'),h('small',null,r.allowed.join(', ')));
const initials=n=>{const [a,...rest]=n.split(' ');return rest.length?a[0]+'. '+rest.join(' '):n;};
/** Phone: your lineup as rows, each spot a button; the opponent's player and points stand at the right of the same spot unless they are put away. */
function PhoneLineup({model,mine,theirs,edit,rows,onPick,redraw}){
 const final=model.final,before=model.state==='before'||model.state==='later',groups=[ALL,...GROUPS,'Other starters'].map(g=>[g,rows.filter(r=>r.group===g)]).filter(([,l])=>l.length),proj=v=>['proj ',h('span',{class:'gd-proj'},one(v))];
 const told=s=>[s.points!==null&&!before?one(s.points):null,s.points!==null&&!before&&!final&&s.finish!==null?' · ':null,final||s.finish===null?null:h('small',null,proj(s.finish))],short=s=>before?s.finish===null?null:h('span',{class:'gd-proj'},one(s.finish)):s.points===null?null:one(s.points);
 const ended=p=>['over','final'].includes(p.state)&&p.points!==null,small=p=>final||p.state==='noGame'||ended(p)?null:h('small',null,p.finish===null?p.proj===null&&!p.injury?'No proj.':noFinish(p):['Proj ',h('span',{class:'gd-proj'},one(p.finish))]);
 const foe=p=>h('span',{class:'gd-foe'},p?[before||p.points===null&&p.state!=='final'?p.finish===null?h('small',null,noFinish(p)):before?h('span',{class:'gd-proj'},one(p.finish)):h('span',null,h('small',null,'Proj '),h('span',{class:'gd-proj'},one(p.finish))):Points(p),h('small',{class:p.state==='playing'?'is-on':null},initials(p.name))]:h('small',null,'Empty'));
 return h('div',{class:'gd-phone'+(theirs?' has-foe':'')},theirs?h('div',{class:'gd-facing-h'},h('b',null,fname(mine.id)),h('b',null,fname(theirs.id))):null,groups.map(([g,list])=>[h('div',{class:'gd-group'},h('h4',null,g),h('span',null,(theirs?short:told)(sums(list.map(r=>r.a)))),theirs?h('span',{class:'gd-foe'},short(sums(list.map(r=>r.b)))):null),h('ul',{class:'gd-rows'+(edit?' gd-edit':'')},list.map(r=>h('li',{class:[r.changed?'is-changed':null,!r.a&&edit&&!unset(edit)?'is-empty':null,!final&&edit&&isLocked(edit,r.a)?'is-locked':null].filter(Boolean).join(' ')||null},
  SpotCell(r,edit,onPick,SHORT[r.slot]??r.slot),
  h('div',{class:'gd-cell'},r.a?Who(r.a,{pos:r.slot!==r.a.pos,under:under(final?weekPlace(r.a,model.week):GameLine(r.a),Beat(r.a,model.pregame))}):onPick&&edit?.may?EmptyButton(r,onPick):Empty(r.allowed),ChangeNote(r,edit,redraw)),h('span',{class:'gd-num'},r.a?[before||r.a.points===null&&r.a.state!=='final'?null:Points(r.a),small(r.a)]:null),theirs?foe(r.b):null)))]));
}
const SHORT={Superflex:'SFlex','Def flex':'DFlex'};
