// The lineup itself: one team or two, spot by spot, wide, narrow or phone sized. It only draws; editing comes in through `edit` (editor.js).
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {nflTeam} from '../../format/index.js';
import {fname} from '../league/season_model.js';
import {GROUPS,sums,placed,placedByScore,finishTotal} from './week_model.js';
import {Who,noFinish,weekPlace,GameLine,Points,Finish,Left,gameText,one,none,ordinal,remaining} from './bits.js';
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
 */
export function Lineup({model,mine,theirs=null,edit=null,pos='All',size='wide',order='spot',allowed=null,folded,show='mine',onPick}){
 const all=lineupRows(model,mine,theirs,edit);if(!all)return null;const kept=all.filter(r=>shows(r,pos)),rows=order==='points'?ranked(kept):kept;
 if(!rows.length)return h('p',{class:'gd-soft'},'No '+pos+' in '+(theirs?'either lineup':'this lineup')+'.');
 if(size==='phone')return PhoneLineup({model,mine,theirs:show==='both'||!mine.known?theirs:null,edit,rows,onPick});
 const wide=size==='wide',before=model.state==='before'||model.state==='later',final=model.final,rest=remaining.on&&!final&&!before,solo=!theirs;
 const who=(p,r,own)=>p?Who(p,{under:final?weekPlace(p,model.week):wide?null:GameLine(p)}):own?Empty(r.allowed):h('span',{class:'gd-none'},'Empty spot');
 const col=(key,label,render,more={})=>({key,label,render,...more}),num={num:true};
 const side=(k,own)=>{const get=r=>r[k];
  const cols=[col(k,fname(own?mine.id:theirs.id),r=>who(get(r),r,own)),wide&&!final?col(k+'g','Game',r=>get(r)?GameLine(get(r)):' '):null,before?null:col(k+'p',final?'Scored':'Points',r=>get(r)?Points(get(r)):' ',num),
   rest?col(k+'l','Projected remaining',r=>get(r)?Left(get(r)):' ',num):null,final?null:col(k+'f',before?'Projected':'Projected finish',r=>get(r)?Finish(get(r)):' ',num)].filter(Boolean);
  return own?cols:[...cols.slice(cols[1]?.key===k+'g'?2:1).reverse(),cols[0],...(cols[1]?.key===k+'g'?[cols[1]]:[])];};
 const form=solo&&!final?[col('avg','Average',r=>r.a?Num(r.a.who?.ppg):' ',num),col('last','Last 4',r=>r.a?Num(r.a.who?.lastFour):' ',num),...(wide?[col('rank','Position rank',r=>r.a?r.a.who?.pointsRank?r.a.pos+' '+r.a.who.pointsRank.rank:none('Not ranked'):' ',num),
  col('allows','Opponent allows',r=>{const x=allowsOf(r.a,allowed);return r.a?x?h('span',{title:one(x.perGame)+' a game to '+r.a.pos},ordinal(x.rank)):none('Not available'):' ';},num)]:[])]:[];
 const change=onPick?[col('change',h('span',{class:'sr-only'},'Change'),r=>PickCell(r,edit,onPick))]:[];
 const columns=[col('slot','Spot',SpotName,{id0:true}),...side('a',true),...form,...change,...(theirs?side('b',false):[])],firstNum=columns.find(c=>c.num).key;
 const team=(k)=>k==='a'?edit?.finish??(final?null:finishTotal(mine,mine.starterIds)):theirs?.finish??null;
 const total=c=>{const [k,what]=[c.key[0],c.key[1]];if(c.key.length!==2||!'ab'.includes(k))return null;const t=k==='a'?mine:theirs,f=team(k);return what==='p'?t.points===null?h('span',{class:'gd-none'},'Not available'):h('span',{class:'gd-pts'},one(t.points)):what==='f'?f?.total==null?h('span',{class:'gd-none'},'Not available'):h('span',{class:'gd-proj'},one(f.total)):what==='l'?f?.left==null?h('span',{class:'gd-none'},'Not available'):h('span',{class:'gd-proj'},one(f.left)):null;};
 return DataTable({caption:'Week '+model.week+' starters'+(theirs?', '+fname(mine.id)+' and '+fname(theirs.id):''),tableClass:['gd-slots',final?'':'gd-now',solo?'gd-solo':'gd-two-teams',onPick||edit?.slots&&solo?'gd-edit':'','is-'+size].filter(Boolean).join(' '),columns,rows,
  rowClass:r=>[r.first?'is-first':null,r.changed?'is-changed':null,!r.a&&edit&&!unset(edit)?'is-empty':null].filter(Boolean).join(' ')||null,
  grouping:{groups:[ALL,...GROUPS,'Other starters'],key:r=>r.group,collapsed:folded,summaryFrom:firstNum,summary:(c,members)=>{const [k,what]=[c.key[0],c.key[1]];if(c.key.length!==2||!'ab'.includes(k)||!'pfl'.includes(what))return null;const v=sums(members.map(r=>r[k]))[{p:'points',f:'finish',l:'left'}[what]];return v===null?null:h('span',{class:what==='p'?'gd-pts':'gd-proj'},one(v));}},
  foot:{slot:'Total',a:h('b',null,fname(mine.id)),...(theirs?{b:h('b',null,fname(theirs.id))}:{}),...Object.fromEntries(columns.map(c=>[c.key,total(c)]).filter(([,v])=>v))}});
}
/** A later week nobody has set anything in yet: empty is where it starts, not something to fix. */
const unset=edit=>Boolean(edit.later)&&!edit.ids.length;
const SpotName=r=>h('span',{class:'gd-spot'},r.slot,r.note?h('small',null,r.note):null);
/** Change or Choose while he can still be moved; otherwise why not, in one word. */
function PickCell(r,edit,onPick){
 if(r.group==='Other starters')return ' ';const lock=r.a?edit.lock(r.a.id):null;
 if(lock&&!['open','bye'].includes(lock.state))return h('span',{class:'gd-lock',title:lock.text},lock.state==='locked'?'Locked':'Can’t confirm');
 if(!edit.may)return ' ';
 return h('button',{type:'button',class:'ubtn sm gd-pick',id:'gd-slot-'+r.key,'aria-label':pickLabel(r,r.a),on:{click:e=>onPick(r,r.a,e.currentTarget)}},r.a?'Change':'Choose');
}
/** Phone: one team as rows with everything on two lines, or both teams facing each other across the spot. */
function PhoneLineup({model,mine,theirs,edit,rows,onPick}){
 const final=model.final,before=model.state==='before'||model.state==='later',groups=[ALL,...GROUPS,'Other starters'].map(g=>[g,rows.filter(r=>r.group===g)]).filter(([,l])=>l.length),told=s=>s.points!==null&&!before?one(s.points):s.finish!==null?h('span',{class:'gd-proj'},one(s.finish)):'';
 const small=p=>final||p.state==='noGame'?null:h('small',null,p.finish===null?noFinish(p):[before?null:'Finish ',h('span',{class:'gd-proj'},one(p.finish))]);
 if(!theirs)return h('div',{class:'gd-phone'},groups.map(([g,list])=>[h('div',{class:'gd-group'},h('h4',null,g),h('span',null,told(sums(list.map(r=>r.a))))),h('ul',{class:'gd-rows'+(edit?' gd-edit':'')},list.map(r=>h('li',{class:[r.changed?'is-changed':null,!r.a&&edit&&!unset(edit)?'is-empty':null].filter(Boolean).join(' ')||null},h('span',{class:'gd-spot'},r.slot),
  r.a?Who(r.a,{pos:r.slot!==r.a.pos,under:final?weekPlace(r.a,model.week):GameLine(r.a)}):Empty(r.allowed),h('span',{class:'gd-num'},r.a?[before?null:Points(r.a),small(r.a)]:null),onPick?h('span',{class:'gd-act'},PickCell(r,edit,onPick)):null)))]));
 const half=(p,right)=>h('div',{class:right?'is-right':null},p?[Who(p,{pos:false}),h('small',{class:'gd-game'+(p.state==='playing'?' is-on':'')},final?p.pos:gameText(p)),h('span',{class:'gd-num'},before?Finish(p):Points(p))]:h('span',{class:'gd-none'},'Empty spot'));
 return h('div',{class:'gd-phone gd-facing'},h('div',{class:'gd-facing-h'},h('b',null,fname(mine.id)),h('b',null,fname(theirs.id))),groups.map(([g,list])=>[h('div',{class:'gd-group is-both'},h('span',null,told(sums(list.map(r=>r.a)))),h('h4',null,g),h('span',null,told(sums(list.map(r=>r.b))))),h('ul',{class:'gd-rows'},list.map(r=>h('li',null,half(r.a,false),h('span',{class:'gd-spot'},r.slot),half(r.b,true))))]));
}
