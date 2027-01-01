// The Period menu, as approved: fixed periods and rolling ones kept apart, any season since the first one kept, the same weeks in two seasons, and what isn't complete.
import {h} from '../../lib/dom.js';
import {weeksText} from '../standings/as_of.js';
import {bookSeasons,RECENT_GAMES} from '../../data/statistics_model.js';
import {menu,labeled,stateWord} from './ui.js';
import {filters,periodWeeks,periodLabel} from './state.js';
const LAST=17;
/** What the button says: "Regular season 2026 · Weeks 1–14". */
export function periodTitle(index,{byWeek=false,vs=null}={}){
 const now=filters.period,span=periodWeeks(index,now),name={regular:'Regular season',playoffs:'UPS playoffs',all:'Full UPS season',games:'Last '+RECENT_GAMES+' games',last4:'Last 4 NFL weeks',range:'Weeks'}[now.kind];
 if(vs)return name+' · '+index.season+' and '+vs+', same weeks';
 return name+' '+index.season+' · '+(byWeek?'by week':now.kind==='games'?'latest scored weeks':weeksText(span.from,span.to));
}
/** index: the season chosen. change(focus?): after filters.period, season, vs or byWeek changed. byWeek: false leaves the week-by-week choice out. */
export function PeriodMenu({index,book,change,byWeek=true}){
 const now=filters.period,past=index.past===true,span=k=>periodWeeks(index,{kind:k}),regular=span('regular'),post=span('playoffs'),done=index.through>=LAST;
 const set=(period,focus='stats-period')=>{filters.period=period;change(focus);};
 const choose=(kind,title,sub,chip=null,off=false)=>h('button',{type:'button',class:'st-option','aria-pressed':String(now.kind===kind),disabled:off,dataset:{value:kind},on:{click:()=>set({kind})}},h('span',null,h('b',null,title),h('small',null,sub)),chip);
 const y=index.season,at=(id,label,value)=>h('label',{class:'st-choice',for:id},h('small',null,label),h('select',{id,on:{change:e=>{const v=Number(e.target.value),r=now.kind==='range'?now:{from:regular.from,to:regular.to};set(label==='From'?{kind:'range',from:v,to:Math.max(v,r.to)}:{kind:'range',from:Math.min(v,r.from),to:v},id);}}},Array.from({length:index.through},(_,i)=>h('option',{value:i+1,selected:i+1===value},'Week '+(i+1)))));
 const chosen=now.kind==='range'?now:regular,seasons=book?bookSeasons(book):[y],check=(id,title,sub,on,turn,off=false)=>h('label',{class:'st-option',for:id},h('span',null,h('b',null,title),h('small',null,sub)),h('input',{id,type:'checkbox',checked:on,disabled:off,on:{change:turn}}));
 const other=seasons.filter(s=>s!==y),flex=(id,label,value,list,turn)=>h('label',{class:'st-choice',for:id},h('small',null,label),h('select',{id,on:{change:e=>turn(e.target.value)}},list.map(s=>h('option',{value:s,selected:s===value},s===book?.season?s+' (this season)':s))));
 const box=menu(labeled('Period',periodTitle(index,{byWeek:filters.byWeek&&byWeek,vs:filters.vs})),h('p',{class:'st-menu-h'},h('b',null,'Period'),h('small',null,'boundaries come from each season’s record')),
  h('div',{role:'group','aria-label':'Weeks'},
   regular?choose('regular','Regular season',y+': '+weeksText(regular.from,regular.to)+' (Weeks 1–14 since 2021, Weeks 1–13 through 2020)',stateWord('shown','Default')):null,
   choose('playoffs','UPS playoffs',post?y+': '+(past?weeksText(post.from,post.to):'Weeks '+(index.regularThrough+1)+'–'+LAST+' · '+weeksText(post.from,post.to)+' in so far'):'No scores yet',past?stateWord('partly'):post&&!done?stateWord('partly','In progress'):null,!post),
   choose('all','Full UPS season',post?y+': '+(past?weeksText(1,index.through):'Weeks 1–'+LAST+(done?'':' · not complete until Week '+LAST+' is final')):'The regular season is all there is so far',past||!done?stateWord('partly'):null,!post),
   choose('games','Recent games','Each player’s last '+RECENT_GAMES+' MFL score weeks · the weeks are shown beside them'),
   choose('last4','Recent NFL weeks','The last 4 NFL weeks ('+span('last4').from+'–'+span('last4').to+') · games shown inside'),
   h('div',{class:'st-option is-range'+(now.kind==='range'?' is-on':'')},h('span',null,h('b',null,'Custom weeks'),h('span',{class:'st-line'},at('stats-from','From',chosen.from),at('stats-to','To',chosen.to))))),
  byWeek?[h('p',{class:'st-menu-g'},'Layout'),check('stats-by-week','Show week by week','One box a week instead of season columns',filters.byWeek,e=>{filters.byWeek=e.target.checked;if(filters.byWeek)filters.vs=null;change('stats-period');})]:null,
  book?[h('p',{class:'st-menu-g'},'Seasons'),h('div',{class:'st-option is-range'},h('span',null,h('b',null,'Season'),h('small',null,'Any season back to '+book.first),flex('stats-season','Season',y,seasons,v=>{filters.season=Number(v)===book.season?null:Number(v);if(filters.vs===Number(v))filters.vs=null;change('stats-period');}))),
   check('stats-same','Compare the same weeks across seasons','Each season uses its own scoring rules',filters.vs!==null,e=>{filters.vs=e.target.checked?other.find(s=>s<y)??other[0]:null;if(filters.vs)filters.byWeek=false;if(filters.vs&&['games','last4'].includes(filters.period.kind))filters.period={kind:'regular'};change('stats-period');},!byWeek),
   filters.vs!==null?h('div',{class:'st-option is-range'},flex('stats-vs','Compared with',filters.vs,other,v=>{filters.vs=Number(v);change('stats-period');})):null,
   h('p',{class:'st-menu-g'},'Playoff weeks, '+book.first+'–'+(book.season-1)),h('div',{class:'st-option is-range'},h('span',null,h('b',null,'Marked incomplete, never totaled as complete'),h('small',null,'Until the playoff weeks are checked season by season')),stateWord('partly'))]:null);
 box.classList.add('st-periods');box.querySelector('summary').id='stats-period';return box;
}
export {periodLabel};
