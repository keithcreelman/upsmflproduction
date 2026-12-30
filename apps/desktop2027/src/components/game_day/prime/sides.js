// Beside the feed: the six matchups, the race for the week's high score with All-Play, who is still to play, and the NFL games with every UPS starter in them.
import {h} from '../../../lib/dom.js';
import {Segmented} from '../../controls/controls.js';
import {NflLogo} from '../../player/portrait.js';
import {fname} from '../../league/season_model.js';
import {seasonAllPlay} from '../season_all_play.js';
import {kickoffText,round} from '../week_model.js';
import {Mark,one,plural,signed} from '../bits.js';
import {NameButton} from './moment.js';
const score=n=>n===null?h('span',{class:'gd-none'},h('span',{'aria-hidden':'true'},'–'),h('span',{class:'sr-only'},'Score not known')):one(n),wl=r=>r?r.w+'–'+r.l+(r.t?'–'+r.t:''):'–',still=r=>[r.playing?r.playing+' playing':null,r.toPlay?r.toPlay+' to play':null].filter(Boolean).join(', ')||'All done';
/** only: just this team's own matchup, for the top of a phone. */
export function Matchups({world,ui,id,set,only=false}){
 const rows=new Map(world.table().map(r=>[r.id,r])),pairs=world.pairs.filter(p=>!only||p.a===id||p.b===id).sort((a,b)=>Number([b.a,b.b].includes(id))-Number([a.a,a.b].includes(id))),alone=[...rows.values()].filter(r=>(!only||r.id===id)&&!world.pairs.some(p=>p.a===r.id||p.b===r.id));
 const side=(r,o)=>h('span',{class:'pt-side'+(r.points!==null&&o.points!==null&&r.points>o.points?' is-ahead':'')},Mark(r.id),h('span',{class:'fname'},fname(r.id)),h('b',null,score(r.points)));
 return h('ul',{class:'pt-matchups'},pairs.map(p=>{const a=rows.get(p.a),b=rows.get(p.b),key=p.a+'-'+p.b,d=a.points===null||b.points===null?null:round(a.points-b.points),on=ui.pair===key;
  return h('li',null,h('button',{type:'button',class:'pt-match'+([p.a,p.b].includes(id)?' is-mine':''),'data-fk':(only?'pt-own:':'pt-match:')+key,'aria-pressed':String(on),on:{click:()=>set({pair:on?null:key},(only?'pt-own:':'pt-match:')+key)}},p.label?h('small',null,p.label):null,side(a,b),side(b,a),h('small',null,(d===null?'Score not known':d?'By '+one(Math.abs(d)):'Level')+' · '+still({playing:a.playing+b.playing,toPlay:a.toPlay+b.toPlay}))));}),
  alone.map(r=>h('li',null,h('div',{class:'pt-match'+(r.id===id?' is-mine':'')},h('small',null,'No opponent this week'),side(r,{points:Infinity}),h('small',null,still(r))))));
}
/** The two lineups of the matchup that was picked, best scorers first. */
export function PairOpen({world,ui,onPoints}){
 if(!ui.pair)return null;return h('div',{class:'pt-pair'},ui.pair.split('-').map(t=>h('section',null,h('strong',null,Mark(t),' ',fname(t)),h('ul',null,[...world.startersOf(t)].sort((a,b)=>(world.points(b)??-1)-(world.points(a)??-1)).map(x=>Starter(world,x,onPoints))))));
}
const Starter=(world,x,onPoints,{mark=false,mine=null}={})=>{const p=world.people[x],v=world.points(x);return h('li',{class:p.franchise===mine?'is-mine':null},mark?Mark(p.franchise):null,h('span',null,NameButton(world,x),h('small',null,[p.pos,mark?null:p.team].filter(Boolean).join(' '))),v===null?h('span',{class:'gd-none'},'–'):h('button',{type:'button',class:'pe-open pt-pts','data-fk':'pt-g:'+x,'aria-label':one(v)+' points for '+p.name+': how they were earned',on:{click:e=>onPoints(x,e.currentTarget)}},one(v)));};
export function Race({world,ui,id,set,snapshot}){
 const rows=world.table(),top=rows[0]?.points,season=ui.year?seasonAllPlay({snapshot,week:world.week,teams:rows.map(r=>({id:r.id,points:r.points}))}):null;
 return h('section',{class:'pt-race','aria-labelledby':'pt-h-race'},h('h3',{id:'pt-h-race'},'High score and All-Play'),Segmented({name:'pt-year',label:'All-Play for',options:[{id:'week',label:'This week'},{id:'year',label:'Season'}],value:ui.year?'year':'week',onChange:v=>set({year:v==='year'},'pt-year:'+v)}),
  h('table',null,h('caption',{class:'sr-only'},'Every team’s score this week and its All-Play record'),h('thead',null,h('tr',null,h('th',{scope:'col'},h('span',{class:'sr-only'},'Place')),h('th',{scope:'col'},'Team'),h('th',{scope:'col'},'Score'),ui.year?[h('th',{scope:'col'},season.through?'Weeks 1–'+season.through:'Before'),h('th',{scope:'col'},'With this week')]:[h('th',{scope:'col'},'Behind'),h('th',{scope:'col'},'All-Play')])),
   h('tbody',null,rows.map(r=>{const y=season?.teams.get(r.id);return h('tr',{class:r.id===id?'is-mine':null},h('td',null,r.rank===null?'–':String(r.rank)),h('th',{scope:'row'},Mark(r.id),h('span',{class:'fname'},fname(r.id)),h('small',null,still(r))),h('td',null,h('b',null,score(r.points)),r.gain?h('small',{class:r.gain>0?'gd-up':'gd-down',title:'In the last 10 minutes'},signed(r.gain),r.climb?h('span',null,r.climb>0?' ▲':' ▼',h('span',{class:'sr-only'},(r.climb>0?' up ':' down ')+plural(Math.abs(r.climb),'place'))):null):null),ui.year?[h('td',null,wl(y?.done)),h('td',null,h('b',null,wl(y?.now)))]:[h('td',null,r.points===null?'–':r.points===top?'High':one(top-r.points)),h('td',null,wl(r.allPlay))]);}))),
  ui.year?h('p',{class:'gd-soft'},'The last column counts this week as it stands.'):null);
}
const STATES=[['all','All'],['on','On now'],['pre','To come'],['final','Final']];
export function Games({world,ui,id,set,onPoints,onBox=null}){
 const by=new Map();for(const t of world.teams)for(const x of world.startersOf(t)){const g=world.gameOf(x);if(!by.has(g))by.set(g,[]);by.get(g).push(x);}const order={on:0,pre:1,final:2},all=world.games(),want=STATES.filter(([k])=>k==='all'||all.some(g=>g.state===k)),now=want.some(([k])=>k===ui.games)?ui.games:'all';
 const list=all.filter(g=>now==='all'||g.state===now).sort((a,b)=>order[a.state]-order[b.state]||(a.kickoff??Infinity)-(b.kickoff??Infinity));
 return h('section',{class:'pt-games','aria-labelledby':'pt-h-games'},h('h3',{id:'pt-h-games'},'NFL games'),Segmented({name:'pt-games',label:'Which games',options:want.map(([v,label])=>({id:v,label})),value:now,onChange:v=>set({games:v},'pt-games:'+v)}),
  h('ul',{class:'pt-gamelist'},list.map(g=>{const who=(by.get(g.id)??[]).sort((a,b)=>Number(world.people[b].franchise===id)-Number(world.people[a].franchise===id)||(world.points(b)??-1)-(world.points(a)??-1)),open=ui.wide.has(g.id),on=ui.game===g.id,side=(c,n)=>h('span',null,NflLogo(c),h('b',null,c),n===null||g.state==='pre'?null:h('b',{class:'pt-nfl-n'},String(n)));
   return h('li',{class:'is-'+g.state},h('button',{type:'button',class:'pt-game','data-fk':'pt-gm:'+g.id,'aria-pressed':String(on),'aria-label':g.away+' at '+g.home+': show only this game’s plays',on:{click:()=>set({game:on?null:g.id},'pt-gm:'+g.id)}},side(g.away,g.awayScore),side(g.home,g.homeScore),h('small',null,g.words??(g.state==='final'?'Final':g.state==='on'?(g.q?(g.q>4?'OT':'Q'+g.q)+' '+(g.clock??''):'Playing'):g.kickoff?kickoffText(g.kickoff*1000):'Time not set'))),
    who.length?h('ul',{class:'pt-starters'},(open?who:who.slice(0,4)).map(x=>Starter(world,x,onPoints,{mark:true,mine:id}))):h('p',{class:'gd-soft'},'No UPS starters'),h('p',{class:'pt-gfoot'},who.length>4?h('button',{type:'button',class:'gd-link','data-fk':'pt-wide:'+g.id,'aria-expanded':String(open),on:{click:()=>{open?ui.wide.delete(g.id):ui.wide.add(g.id);set({},'pt-wide:'+g.id);}}},open?'Show fewer':'All '+who.length+' UPS starters'):null,onBox&&g.state!=='pre'?h('button',{type:'button',class:'gd-link','data-fk':'pt-box:'+g.id,on:{click:e=>onBox(g,e.currentTarget)}},'Box score'):null));})));
}
/** What our count and MFL's still disagree on, for the commissioner. Owners never see this list. */
export function ScoringChecks({world,onPoints}){
 const list=world.exceptions(),WORDS={late:e=>'MFL hasn’t shown '+one(Math.abs(e.by))+' of his points',different:e=>'MFL has '+one(e.official)+' and our count is '+one(e.ours),review:e=>e.official===null?'Final: MFL shows no score and our count is '+one(e.ours):'Final: MFL has '+one(e.official)+' and our count is '+one(e.ours)};
 return h('section',{class:'pt-checks','aria-labelledby':'pt-h-checks'},h('h3',{id:'pt-h-checks'},'Scoring checks'),list.length?h('ul',null,list.map(e=>h('li',null,h('span',null,NameButton(world,e.id),h('small',null,WORDS[e.kind](e))),h('button',{type:'button',class:'gd-link','data-fk':'pt-chk:'+e.id,on:{click:ev=>onPoints(e.id,ev.currentTarget)}},'Compare')))):h('p',{class:'gd-soft'},'Our count and MFL’s agree for every player. A difference that lasts shows up here.'));
}
