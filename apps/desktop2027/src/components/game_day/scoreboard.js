// All twelve teams this week: as a table with All-Play, game by game, or by division. Score now or projected finish; opening a team shows its starters.
import {h} from '../../lib/dom.js';
import {Segmented} from '../controls/controls.js';
import {DataTable} from '../table/table.js';
import {record} from '../../format/index.js';
import {fname,otherTeam,has,seasonRows,bracketGame,gamesOf} from '../league/season_model.js';
import {allPlay,against,divisions,placed,placedByScore,leftOutText,valueOf,round} from './week_model.js';
import {Mark,Who,GameLine,Points,Section,chip,counts,one,ordinal,none} from './bits.js';
import {etClock} from '../../live/when.js';
import {halfUpText} from '../../data/half_up.js';
export const BOARD_VIEWS=Object.freeze(['All teams','By game','By division']);
const wl=r=>r?record(r.w,r.l,r.t):null;
const val=n=>n==null?none('Not available'):one(n);
/** One team's starters under its row: who, where his game stands, and whether he is locked. */
function Starters(model,t){
 if(!t.known)return h('p',{class:'gd-soft'},'This lineup isn’t available right now.');
 const seats=(model.final?placedByScore:placed)(t),lines=[...seats.slots,...seats.others.map((line,i)=>({key:'o'+i,slot:'Starter',line}))],locked=lines.filter(s=>s.line?.started).length;
 return h('div',{class:'gd-open'},h('p',{class:'gd-foot'},(model.final?seats.slots.length+' of '+seats.slots.length+' starters locked.':model.games?locked+' of '+seats.slots.length+' starters locked.':'Kickoff times aren’t available, so locks aren’t shown.')+(!model.final&&leftOutText(t.finish)?' '+leftOutText(t.finish)+'.':'')),
  h('ul',{class:'gd-rows gd-starter-list'},lines.map(s=>h('li',null,h('span',{class:'gd-spot'},s.slot),s.line?Who(s.line,{under:model.final?null:[GameLine(s.line),s.line.started?h('span',{class:'gd-lock'},' · Locked'):null]}):h('b',{class:'gd-empty'},'Empty spot'),
   h('span',{class:'gd-num'},!s.line?null:s.line.points!==null?Points(s.line):s.line.finish!==null?[h('small',null,'proj '),h('span',{class:'gd-proj'},one(s.line.finish))]:Points(s.line))))));
}
export function Scoreboard({model,id,ui,set,size,league,notice=null}){
 const {snapshot,week}=model,view=BOARD_VIEWS.includes(ui.view)?ui.view:BOARD_VIEWS[0],rows=seasonRows(snapshot),season=new Map(rows.map(r=>[r.franchiseId,r])),before=!model.final&&model.state!=='live',projected=model.teams.some(t=>t.finish?.total!=null);
 const key=before?'finish':model.final||!projected?'points':ui.sort==='finish'?'finish':'points',plays=allPlay(model.teams,key),teams=[...model.teams].sort((a,b)=>(valueOf(b,key)??-Infinity)-(valueOf(a,key)??-Infinity)||(a.id<b.id?-1:1)),mine=plays.get(id);
 const seg=(name,label,options,value,change)=>Segmented({name,label,options,value,onChange:v=>{if(v!==value)change(v);}});
 const tools=h('div',{class:'gd-top'},seg('gd-board','Scoreboard view',BOARD_VIEWS.map(v=>({id:v,label:v})),view,v=>set({view:v},'gd-board:'+v)),!before&&!model.final&&projected&&view==='All teams'?seg('gd-order','Order by',[{id:'points',label:'Score now'},{id:'finish',label:'Projected final'}],key,v=>set({sort:v},'gd-order:'+v)):null);
 const versus=t=>{const opp=model.opponents(t.id);return opp.length?h('ul',{class:'gd-opps'},opp.map(o=>{const a=valueOf(t,key),b=valueOf(model.team(o),key);return h('li',null,a===null||b===null||before?h('span',{class:'gd-soft'},'vs'):chip(round(a-b),model.final),' ',fname(o));})):h('span',{class:'gd-soft'},snapshot.postseason?'Bye':'No game');};
 const toggle=t=>()=>set({open:ui.open===t.id?null:t.id},'gd-team:'+t.id),more=t=>ui.open===t.id?Starters(model,t):null;
 const teamButton=t=>h('button',{type:'button',class:'ubtn gd-open-team','data-fk':'gd-team:'+t.id,'aria-expanded':String(ui.open===t.id),on:{click:toggle(t)}},Mark(t.id),h('span',{class:'fname'},fname(t.id)));
 const rank=t=>{const p=plays.get(t.id);return p?(p.shared?'T-':'')+p.rank:none('Not ranked');};
 const table=()=>DataTable({caption:'Every team in Week '+week,tableClass:'gd-board',rows:teams,mineKey:t=>t.id===id,expand:more,columns:[
  {key:'rank',label:'Rank',num:true,render:rank},{key:'team',label:'Team',id0:true,render:teamButton},
  ...(before?[]:[{key:'score',label:'Score',num:true,render:t=>t.points===null?h('span',{class:'gd-none'},t.started||model.scores.state==='none'?'Not available':'Not started'):h('span',{class:'gd-pts'},one(t.points))}]),
  ...(model.final?[]:[{key:'finish',label:'Projected final',num:true,render:t=>h('span',{class:'gd-proj'},val(t.finish?.total))}]),...(before||model.final?[]:[{key:'playing',label:'Playing',num:true,render:t=>t.playing??none('Not available')},{key:'toPlay',label:'To play',num:true,render:t=>t.toPlay??none('Not available')}]),
  {key:'opponents',label:'This week',render:versus},{key:'allPlay',label:'All-Play this week',num:true,render:t=>wl(plays.get(t.id))??none('Not available')},...(size==='wide'?[{key:'seed',label:'Seed',render:t=>season.get(t.id)?.seed??none('Not set')}]:[]).filter(c=>c.key!=='seed'||rows[0].seed),{key:'season',label:'Season',num:true,render:t=>{const r=season.get(t.id);return record(r.wins,r.losses,r.ties);}}]});
 const phone=()=>h('ol',{class:'gd-board-list'},teams.map(t=>h('li',{class:t.id===id?'is-mine':null},h('button',{type:'button','data-fk':'gd-team:'+t.id,'aria-expanded':String(ui.open===t.id),on:{click:toggle(t)}},h('span',{class:'gd-rank'},rank(t)),h('span',{class:'gd-who'},h('b',null,fname(t.id)),h('small',null,[counts(model,t)||null,plays.get(t.id)?'All-Play '+wl(plays.get(t.id)):null].filter(Boolean).join(' · '))),
   h('span',{class:'gd-num'},t.points!==null?h('span',{class:'gd-pts'},one(t.points)):before?null:h('span',{class:'gd-none'},'Not started'),!model.final&&t.finish?.total!=null?h('small',null,'proj ',h('span',{class:'gd-proj'},one(t.finish.total))):null)),ui.open===t.id?h('div',null,versus(t),Starters(model,t)):null)));
 const line=(t,other)=>{const a=valueOf(t,key),b=valueOf(other,key);return h('div',{class:a!==null&&b!==null&&a>b?'is-ahead':null},h('span',{class:'gd-team-name'},Mark(t.id),h('b',null,fname(t.id))),h('small',null,model.final?null:counts(model,t)),t.points!==null?h('span',{class:'gd-pts'},one(t.points)):t.finish?.total!=null?h('span',null,h('small',null,'proj '),h('span',{class:'gd-proj'},one(t.finish.total))):none(t.started||model.scores.state==='none'?'Not available':'Not started'));};
 const games=gamesOf(snapshot,week),cards=()=>h('ul',{class:'gd-by-game'},[...games].sort((a,b)=>Number(has(b,id))-Number(has(a,id))).map(g=>{const [a,b]=has(g,id)?[id,otherTeam(g,id)]:[g.franchiseA,g.franchiseB],x=model.team(a),y=model.team(b),found=bracketGame(snapshot,week,a,b),p=valueOf(x,key),q=valueOf(y,key),by=p===null||q===null?null:round(p-q);
  const asked=ui.game?.every(t=>has(g,t));return h('li',{class:'gd-game-pair'+(has(g,id)?' gd-mine':'')+(asked?' is-asked':''),'data-pair':a+'-'+b,'aria-current':asked?'true':null},found?h('strong',null,found.side.name+' · '+found.name):null,line(x,y),line(y,x),by===null||before?null:h('small',{class:'sr-only'},by===0?(model.final?'Tied':'Level'):fname(by>0?a:b)+(model.final?' won by ':' leads by ')+halfUpText(Math.abs(by))));}));
 const parts=view==='By division'?divisions(snapshot,league):null,side=()=>!parts?h('p',{class:'gd-soft'},'Divisions aren’t available here yet.'):h('div',{class:'gd-divisions'},parts.map(d=>{const list=teams.filter(t=>d.ids.includes(t.id)),r=list.map(t=>against(model,t.id,key)).filter(Boolean).reduce((n,x)=>({w:n.w+x.w,l:n.l+x.l,t:n.t+x.t}),{w:0,l:0,t:0});
  return h('section',{'aria-label':d.name},h('div',{class:'gd-group'},h('h4',null,d.name),h('span',null,before||!(r.w+r.l+r.t)?'':wl(r)+(model.final?' this week':' right now'))),h('ul',{class:'gd-rows'},list.map(t=>h('li',{class:t.id===id?'is-mine':null},h('span',{class:'gd-team-name'},Mark(t.id),h('b',null,fname(t.id))),h('span',{class:'gd-num'},t.points!==null?h('span',{class:'gd-pts'},one(t.points)):t.finish?.total!=null?[h('small',null,'proj '),h('span',{class:'gd-proj'},one(t.finish.total))]:none(t.started||model.scores.state==='none'?'Not available':'Not started'))))));}));
 return Section({id:'board',title:'Week '+week+' scoreboard',note:model.scores.state==='old'?'Scores read at '+etClock(model.scores.readAt):null},notice,tools,
  view==='All teams'&&mine?h('p',{class:'gd-lead'},fname(id)+': ',h('b',null,(mine.shared?'tied for ':'')+ordinal(mine.rank)+' of '+mine.of),', '+wl(mine)+' against everyone'+(key==='finish'?', projected':model.final?'':', right now')):null,
  !games.length&&!before?h('p',{class:'gd-soft'},'No games recorded for this week.'):view==='By game'?cards():view==='By division'?side():size==='phone'?phone():table(),
  view==='All teams'?h('p',{class:'gd-foot'},'Open a team to see its starters. All-Play compares one week’s score with '+(mine?.of===model.teams.length||!mine?'all '+(model.teams.length-1)+' other teams.':'every other team that has one.')):null);
}
