// The week's NFL games, and one game's box score with UPS points beside it. Scores, records, clocks and who has the ball come from ESPN; UPS points come from MFL.
// Without ESPN's games the page falls back to what MFL's kickoff list says, and never fills in a score.
import {h} from '../../lib/dom.js';
import {openWindow} from './window.js';
import {StatePanel} from '../state/state.js';
import {FromRead} from '../kit/kit.js';
import {liveRead} from '../kit/act.js';
import {MFL_PAGES} from '../../data/league_links.js';
import {gameStands,ballTag,oldGame} from '../../data/nfl_board.js';
import {etClock} from '../../live/when.js';
import {fname} from '../league/season_model.js';
import {nflGames,kickoffText} from './week_model.js';
import {Section,Points,Mark,minutesLeft,none} from './bits.js';
const startersIn=(model,id,codes)=>{const t=model.team(id);return (t?.starterIds??[]).map(x=>t.lines.get(x)).filter(p=>p&&codes.includes(p.team)).sort((a,b)=>(b.points??-Infinity)-(a.points??-Infinity));};
const asOf=at=>at===null?'an earlier score, time not known':'as of '+etClock(at);
/** Whose starters are in a game, counted: "2 mine · 1" and the opponent's mark. Yours are named for a screen reader; their points are in the box score. */
function Who_(model,ids,codes){
 const [mine,...others]=ids.map(id=>({id,list:startersIn(model,id,codes)}));if(model.final||!mine)return null;
 return h('small',{class:'gd-nfl-who'},h('span',{title:mine.list.map(p=>p.name).join(', ')||null},mine.list.length+' mine',mine.list.length?h('span',{class:'sr-only'},': '+mine.list.map(p=>p.name).join(', ')):null),others.map(o=>[' · '+o.list.length+' ',Mark(o.id)]));
}
/** ids: your team, then the opponent. board: the ESPN read. results: the NFL schedule read, for a final score when ESPN isn't here. */
export function NflGames({model,ids,board=null,results=null,all,onAll}){
 const data=board?.data?.week===model.week?board.data:null,fallback=data||model.final?null:nflGames(model,ids,{all});if(!data&&!fallback)return null;
 const every=all||model.final,codes=g=>[g.away.code,g.home.code],has=g=>ids.some(id=>startersIn(model,id,codes(g)).length);
 const side=(g,t)=>h('div',null,h('b',null,t.code),t.record?h('small',null,t.record):null,ballTag(data,{team:t.code,pos:'QB'},model.now)==='has ball'?h('span',{class:'gd-ball'},'has ball'):null,t.score===null||g.state==='pre'?null:h('b',{class:'num'},String(t.score)));
 const card=g=>{const s=gameStands(g),begun=s.state==='final'||s.state==='on';return h('li',{'data-game':g.id},side(g,g.away),side(g,g.home),h('span',{class:'gd-game'+(s.state==='on'?' is-on':'')},[s.words??(g.kickoff===null?'Time not set':kickoffText(g.kickoff)),s.state==='final'?null:g.network,oldGame(data,g,model.now)?asOf(data.readAt):null].filter(Boolean).join(' · ')),
  Who_(model,ids,codes(g)),begun?h('button',{type:'button',class:'gd-link','data-fk':'gd-box:'+g.id,'aria-label':'Box score, '+g.away.code+' at '+g.home.code,on:{click:e=>openBox({model,ids,game:g,opener:e.currentTarget})}},'Box score'):null);};
 const plain=g=>{const r=results?.byTeam?.[g.home]?.find(x=>x.week===model.week)??null,end=r?.final&&r.us!=null&&r.them!=null?r:null;
  return h('li',null,h('div',null,h('b',null,g.away),end?h('b',{class:'num'},String(end.them)):null),h('div',null,h('b',null,g.home),end?h('b',{class:'num'},String(end.us)):null),
   h('span',{class:g.state==='started'?'gd-game is-on':'gd-game'},end||g.state==='final'?'Final':g.state==='over'?'Clock at 0:00':g.state==='started'?g.secondsLeft===null?'Started':minutesLeft(g.secondsLeft):g.kickoff===null?'Time not set':kickoffText(g.kickoff)),Who_(model,ids,[g.away,g.home]));};
 const list=data?data.games.filter(g=>every||has(g)).sort((a,b)=>(a.kickoff??Infinity)-(b.kickoff??Infinity)||(a.away.code<b.away.code?-1:1)):fallback;
 return Section({id:'nfl',title:'NFL games',note:model.final?'Week '+model.week:h('button',{type:'button',class:'gd-link','data-fk':'gd-nfl-all',on:{click:onAll}},all?'Only our starters’ games':'Show all '+(data?data.games.length:nflGames(model,ids,{all:true}).length)+' games')},
  list.length?h('ul',{class:'gd-nfl'},list.map(data?card:plain)):h('p',{class:'gd-soft'},'No starters in this week’s NFL games.'),
  h('p',{class:'gd-soft'},data?'NFL scores, clocks and records: ESPN'+(data.readAt?', read at '+etClock(data.readAt):'')+(board.state==='stale'?'. They couldn’t be refreshed':'')+'. ':'ESPN’s scores and box scores aren’t available right now. ',h('a',{href:MFL_PAGES.scoring.href,target:'_blank',rel:'noopener noreferrer'},'Live scoring on MFL',h('span',{class:'sr-only'},' (opens a new tab)'))));
}
const SPOT={taxi:'Taxi squad',ir:'Injured reserve'};
/** What UPS has for one NFL player that week: his line and team, or for a finished week his score alone. Null when UPS has nothing. */
export function upsLine(model,id){
 for(const t of model.teams){const p=t.lines.get(id);if(p)return {p,teamId:t.id,spot:(t.starterIds??[]).includes(id)?'Starting':model.final?'Not in the lineup':SPOT[p.status]??'Bench'};}
 if(!model.final)return null;const who=model.index?.byId.get(id),points=who?.weeks?.[model.week-1]??null;
 return points===null?null:{p:{id,week:model.week,name:who.name??'MFL player '+id,pos:who.pos,team:who.team,points,state:'final'},teamId:null,spot:'Not in a UPS team’s week'};
}
export function openBox({model,ids,game,opener}){
 const box=h('div',{class:'gd-dialog gd-box'}),codes=[game.away.code,game.home.code];
 const load=async force=>{box.replaceChildren(StatePanel({kind:'loading',title:'Loading the box score…'}));const read=await liveRead('nflGame',{event:game.id},force?{force:true}:undefined);if(box.isConnected)box.replaceChildren(...[FromRead({read,what:'the box score',onRetry:()=>load(true),ready:draw})].flat(Infinity).filter(Boolean));};
 const draw=data=>{
  const listed=[...new Set(data.teams.flatMap(t=>t.groups.flatMap(g=>g.rows.map(r=>r.id))).filter(Boolean))],lines=new Map(listed.map(x=>[x,upsLine(model,x)]).filter(([,u])=>u));
  if(!model.final)for(const t of model.teams)for(const p of startersIn(model,t.id,codes))if(!lines.has(p.id))lines.set(p.id,upsLine(model,p.id));   // a starter ESPN has nothing for yet is still playing for somebody
  const ups=[...lines.values()].filter(u=>u.teamId).sort((a,b)=>(b.p.points??-Infinity)-(a.p.points??-Infinity)),table=(caption,heads,rows,cls='')=>h('div',{class:'gd-box-scroll',role:'region',tabindex:'0','aria-label':caption},h('table',{class:('gd-box-table '+cls).trim()},h('caption',{class:'sr-only'},caption),h('thead',null,h('tr',null,heads.map(x=>h('th',{scope:'col'},x)))),h('tbody',null,rows)));
  const keys=[...new Set(data.teams.flatMap(t=>t.totals.map(x=>x.key)))],label=k=>data.teams.flatMap(t=>t.totals).find(x=>x.key===k).label,total=(t,k)=>t.totals.find(x=>x.key===k)?.value??none('Not available');
  return [h('dl',{class:'gd-box-score'},data.teams.map(t=>h('div',null,h('dt',null,t.code),h('dd',null,t.score===null?none('Not available'):String(t.score))))),h('p',{class:'gd-soft'},(data.completed?gameStands({...game,completed:true}).words:data.detail??'In progress')+(data.readAt?' · ESPN, read at '+etClock(data.readAt):'')),
   h('h3',null,'UPS players in this game'),ups.length?table('UPS players in this game',['Player','Points','UPS team'],ups.map(({p,teamId,spot})=>h('tr',{class:teamId===ids[0]?'is-mine':null},h('th',{scope:'row'},p.name,h('small',null,[p.pos,p.team].filter(Boolean).join(' · '))),h('td',null,Points(p)),h('td',null,h('span',{class:'gd-team-name'},Mark(teamId),h('span',null,fname(teamId))),h('small',null,spot)))),'is-ups'):h('p',{class:'gd-soft'},model.final?'No UPS team had a player from this game that week.':'No UPS player is listed in this game.'),
   data.teams.map(t=>[h('h3',null,t.code),t.groups.length?t.groups.map(g=>[h('h4',null,g.title),table(t.code+' '+g.title.toLowerCase(),['Player','UPS points',...g.heads],g.rows.map(r=>{const u=r.id?lines.get(r.id):null;return h('tr',{class:u?.teamId===ids[0]?'is-mine':null},h('th',{scope:'row'},r.name,u?.teamId?h('small',null,fname(u.teamId)):null),h('td',null,u?u.p.points===null?none('Not available'):u.p.points.toFixed(1):none('No UPS score here')),r.stats.map(v=>h('td',null,v??none('Not available'))));}))]):h('p',{class:'gd-soft'},'No player statistics yet.')]),
   keys.length?[h('h3',null,'Team totals'),table('Team totals',['Total',...data.teams.map(t=>t.code)],keys.map(k=>h('tr',null,h('th',{scope:'row'},label(k)),data.teams.map(t=>h('td',null,total(t,k))))))]:null];
 };
 openWindow({title:game.away.code+' at '+game.home.code+', Week '+model.week,returnFocus:opener,body:box}).dialog.classList.add('is-wide');load(false);
}
