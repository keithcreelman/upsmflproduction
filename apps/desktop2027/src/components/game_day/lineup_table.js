// The lineup itself: one team or two, spot by spot, wide, narrow or phone sized. It only draws; editing comes in through `edit` (editor.js).
import {h} from '../../lib/dom.js';
import {nflTeam} from '../../format/index.js';
import {fname} from '../league/season_model.js';
import {GROUPS,sums,placed,placedByScore,finishTotal} from './week_model.js';
import {Who,noFinish,weekPlace,GameLine,Points,Finish,Left,gameText,one,none,ordinal,remaining,Beat,under} from './bits.js';
const Num=v=>v==null?none('Not available'):one(v);
/** What the opponent's defense allows to his position, as a plain place: 1st gives up the most. */
export const allowsOf=(p,allowed)=>p?.game&&p.pos?allowed?.teams?.[nflTeam(p.game.opp)]?.[p.pos]??null:null;
export const Empty=allowed=>h('span',{class:'gd-player'},h('span',{class:'gd-who'},h('b',{class:'gd-empty'},'Empty spot'),h('small',null,allowed.join(', '))));
export const pickLabel=(s,p)=>p?'Change '+p.name:'Choose a player for '+s.slot;
/** The rows of a lineup: spots, the two teams' players, what changed. */
export function lineupRows(model,mine,theirs,edit){
 const place=model.final?placedByScore:placed,a=edit?.slots?{slots:placed(mine,[]).slots.map(s=>({...s,line:mine.lines.get(edit.slots[s.key])??null})),others:[]}:mine.known?place(mine):null,b=theirs?.known?place(theirs):null,shape=a??b;if(!shape)return null;
 const rows=shape.slots.map((s,i)=>({...s,a:a?.slots[i].line??null,b:b?.slots[i].line??null,changed:Boolean(edit?.changes&&a?.slots[i].line&&edit.change.start.includes(a.slots[i].line.id))}));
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
 *   order: 'spot' or 'points'     size: 'wide' | 'compact' | 'phone'     edit: from editing() in draft.js     onPick(slot, line, button): the Change control     show: phone only, 'mine' or 'both'
 *   A table of its own: the approved ledger sums a group's points in its heading row, and shares one heading row between both teams.
 */
export function Lineup({model,mine,theirs=null,edit=null,pos='All',size='wide',order='spot',allowed=null,folded,show='mine',onPick}){
 const all=lineupRows(model,mine,theirs,edit);if(!all)return null;const kept=all.filter(r=>shows(r,pos)),rows=order==='points'?ranked(kept):kept;
 if(!rows.length)return h('p',{class:'gd-soft'},'No '+pos+' in '+(theirs?'either lineup':'this lineup')+'.');
 if(size==='phone')return PhoneLineup({model,mine,theirs:show==='both'||!mine.known?theirs:null,edit,rows,onPick});
 const wide=size==='wide',before=model.state==='before'||model.state==='later',final=model.final,rest=remaining.on&&!final&&!before,solo=!theirs,left={left:true},num={};
 const who=(p,r,own)=>p?Who(p,{under:under(wide?final&&solo?weekPlace(p,model.week):null:final?null:GameLine(p),Beat(p,model.pregame))}):own?Empty(r.allowed):h('span',{class:'gd-none'},'Empty spot');
 const col=(key,label,render,more=num)=>({key,label,render,...more});
 const side=(k,own)=>{const get=r=>r[k],name=[col(k,solo?'Player':fname(own?mine.id:theirs.id),r=>who(get(r),r,own),left),wide?col(k+'g','Game',r=>get(r)?GameLine(get(r)):null,left):null].filter(Boolean);
  const nums=[before?null:col(k+'p','Points',r=>get(r)?Points(get(r)):null),rest?col(k+'l','Projected remaining',r=>get(r)?Left(get(r)):null):null,final?null:col(k+'f',before?'Projection':'Projected finish',r=>get(r)?Finish(get(r)):null)].filter(Boolean);
  return own?[...name,...nums]:[...nums.reverse(),...name];};
 const form=solo&&!final?[col('avg','Average',r=>r.a?Num(r.a.who?.ppg):null),col('last','Last 4',r=>r.a?Num(r.a.who?.lastFour):null),...(wide?[col('rank','Position rank',r=>r.a?r.a.who?.pointsRank?r.a.pos+' '+r.a.who.pointsRank.rank:none('Not ranked'):null),
  col('allows','Opponent allows',r=>{const x=allowsOf(r.a,allowed);return r.a?x?h('span',{title:one(x.perGame)+' a game to '+r.a.pos},ordinal(x.rank)):none('Not available'):null;})]:[])]:[];
 const change=onPick?[col('change',h('span',{class:'sr-only'},'Change'),r=>PickCell(r,edit,onPick))]:[];
 const columns=[col('slot','Spot',null,left),...side('a',true),...form,...change,...(theirs?side('b',false):[])],lead=columns.findIndex(c=>!c.left);
 const caption='Week '+model.week+' starters'+(theirs?', '+fname(mine.id)+' and '+fname(theirs.id):''),part=c=>c.key.length===2&&'ab'.includes(c.key[0])?[c.key[0],c.key[1]]:[null,null];
 const sumOf=(c,list)=>{const [k,what]=part(c),v=k&&'pfl'.includes(what)?sums(list.map(r=>r[k]))[{p:'points',f:'finish',l:'left'}[what]]:null;return v===null?k&&'pfl'.includes(what)&&!before&&!final?none('Not available'):null:one(v);};
 // a heading row's empty cells after the numbers belong to a name, so they run together
 const groups=[ALL,...GROUPS,'Other starters'].map(g=>[g,rows.filter(r=>r.group===g)]).filter(([,l])=>l.length);
 const cell=(c,r)=>h('td',{'data-column':c.key,class:[c.left?'gd-left':null,c.key[0]==='b'?'gd-theirs':null].filter(Boolean).join(' ')||null},c.render(r));
 const body=([g,list])=>{const shut=folded.has(g),flip=e=>{if(shut)folded.delete(g);else folded.add(g);const t=e.currentTarget.closest('tbody'),next=body([g,list]);t.replaceWith(next);next.querySelector('.gd-group-name').focus();};
  return h('tbody',{class:shut?'is-shut':null},h('tr',{class:'gd-group-row'},h('th',{scope:'colgroup',colspan:lead,class:'gd-left'},h('button',{type:'button',class:'gd-group-name','data-fk':'gd-group:'+g,'aria-expanded':String(!shut),on:{click:flip}},g)),columns.slice(lead).map(c=>h('td',{class:c.key[0]==='b'?'gd-theirs':null},sumOf(c,list)))),
   shut?null:list.map(r=>h('tr',{class:[r.first?'is-first':null,r.changed?'is-changed':null,!r.a&&edit&&!unset(edit)?'is-empty':null,!final&&edit&&isLocked(edit,r.a)?'is-locked':null].filter(Boolean).join(' ')||null},h('th',{scope:'row',class:'gd-left gd-spot-cell','data-column':'slot'},SpotName(r)),columns.slice(1).map(c=>cell(c,r)))));};
 // beside an opponent the band above has both totals; on its own the lineup adds itself up
 const finish=edit?.finish??(final?null:finishTotal(mine,mine.starterIds)),total=c=>{const what=part(c)[1];return what==='p'?mine.points===null?h('span',{class:'gd-none'},'Not available'):h('span',{class:'gd-pts'},one(mine.points)):what==='f'?finish?.total==null?h('span',{class:'gd-none'},'Not available'):h('span',{class:'gd-proj'},one(finish.total)):what==='l'?finish?.left==null?h('span',{class:'gd-none'},'Not available'):h('span',{class:'gd-proj'},one(finish.left)):null;};
 return h('div',{class:'gd-slots-box'},h('table',{class:['gd-slots',final?'':'gd-now',solo?'gd-solo':'gd-two-teams',onPick||edit?.slots&&solo?'gd-edit':'','is-'+size].filter(Boolean).join(' ')},h('caption',{class:'sr-only'},caption),
  h('thead',null,h('tr',null,columns.map(c=>h('th',{scope:'col',class:[c.left?'gd-left':null,c.key[0]==='b'?'gd-theirs':null].filter(Boolean).join(' ')||null},c.label)))),groups.map(body),
  solo&&!before?h('tfoot',null,h('tr',null,h('th',{scope:'row',colspan:lead,class:'gd-left'},'Total'),columns.slice(lead).map(c=>h('td',null,total(c))))):null));
}
const isLocked=(edit,p)=>Boolean(p)&&edit.lock(p.id).state==='locked';
/** A later week nobody has set anything in yet: empty is where it starts, not something to fix. */
const unset=edit=>Boolean(edit.later)&&!edit.ids.length;
const SpotName=r=>h('span',{class:'gd-spot'},r.slot);
/** Change or Choose while he can still be moved; otherwise why not, in one word. */
function PickCell(r,edit,onPick){
 if(r.group==='Other starters')return null;const lock=r.a?edit.lock(r.a.id):null;
 if(lock&&!['open','bye'].includes(lock.state))return h('span',{class:'gd-lock',title:lock.text},lock.state==='locked'?'Locked':'Can’t confirm');
 if(!edit.may)return null;
 return h('button',{type:'button',class:'ubtn sm gd-pick',id:'gd-slot-'+r.key,'aria-label':pickLabel(r,r.a),on:{click:e=>onPick(r,r.a,e.currentTarget)}},r.a?'Change':'Choose');
}
const initials=n=>{const [a,...rest]=n.split(' ');return rest.length?a[0]+'. '+rest.join(' '):n;};
/** Phone: one team as rows with everything on two lines, or both teams facing each other across the spot. */
function PhoneLineup({model,mine,theirs,edit,rows,onPick}){
 const final=model.final,before=model.state==='before'||model.state==='later',groups=[ALL,...GROUPS,'Other starters'].map(g=>[g,rows.filter(r=>r.group===g)]).filter(([,l])=>l.length),proj=v=>['proj ',h('span',{class:'gd-proj'},one(v))];
 const told=s=>[s.points!==null&&!before?one(s.points):null,s.points!==null&&!before&&!final&&s.finish!==null?' · ':null,final||s.finish===null?null:h('small',null,proj(s.finish))];
 const small=p=>final||p.state==='noGame'?null:h('small',null,p.finish===null?p.proj===null&&!p.injury?'No proj.':noFinish(p):['Proj ',h('span',{class:'gd-proj'},one(p.finish))]);
 if(!theirs)return h('div',{class:'gd-phone'},groups.map(([g,list])=>[h('div',{class:'gd-group'},h('h4',null,g),h('span',null,told(sums(list.map(r=>r.a))))),h('ul',{class:'gd-rows'+(edit?' gd-edit':'')},list.map(r=>h('li',{class:[r.changed?'is-changed':null,!r.a&&edit&&!unset(edit)?'is-empty':null,!final&&edit&&isLocked(edit,r.a)?'is-locked':null].filter(Boolean).join(' ')||null},
  h('span',{class:'gd-spot'},r.slot==='Superflex'?['Super',h('wbr'),'flex']:r.slot,r.a?h('small',null,[r.slot===r.a.pos?null:r.a.pos,r.a.team].filter(Boolean).join(' ')):null),
  r.a?Who(r.a,{pos:false,team:false,under:under(final?weekPlace(r.a,model.week):GameLine(r.a),Beat(r.a,model.pregame))}):Empty(r.allowed),h('span',{class:'gd-num'},r.a?[before||r.a.points===null&&r.a.state!=='final'?null:Points(r.a),small(r.a)]:null),onPick?h('span',{class:'gd-act'},PickCell(r,edit,onPick)):null)))]));
 const half=(p,right)=>h('div',{class:right?'is-right':null},p?[Who({...p,name:initials(p.name)},{pos:false,team:false}),final?null:h('small',{class:'gd-game'+(p.state==='playing'?' is-on':'')},gameText({...p,game:null,ball:null})),h('span',{class:'gd-num'},p.points!==null&&!before?Points(p):p.state==='noGame'?null:p.finish!==null?h('small',null,proj(p.finish)):h('small',null,noFinish(p)))]:h('span',{class:'gd-none'},'Empty'));
 return h('div',{class:'gd-phone gd-facing'},h('div',{class:'gd-facing-h'},h('b',null,fname(mine.id)),h('b',null,fname(theirs.id))),groups.map(([g,list])=>{const a=sums(list.map(r=>r.a)),b=sums(list.map(r=>r.b)),n=s=>before?s.finish===null?null:h('small',null,proj(s.finish)):s.points===null?null:one(s.points);
  return [h('div',{class:'gd-group is-both'},h('span',null,n(a)),h('h4',null,g),h('span',null,n(b))),h('ul',{class:'gd-rows'},list.map(r=>h('li',null,half(r.a,false),h('span',{class:'gd-spot'},r.slot),half(r.b,true))))];}));
}
