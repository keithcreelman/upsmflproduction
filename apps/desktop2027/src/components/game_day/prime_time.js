// Prime Time: the same week as one team against another, large. A view of My Matchups, not a page of its own: it uses the same scores and the same words.
import {h} from '../../lib/dom.js';
import {Tile} from '../player/portrait.js';
import {openPlayerProfile} from '../player/profile.js';
import {fname} from '../league/season_model.js';
import {GAME_OVER,overWord} from '../league/result_label.js';
import {byUnit,placedByScore,placed,kickoffText,round} from './week_model.js';
import {Mark,Score,one,signed,tone,none,marginText,minutesLeft} from './bits.js';
import {StillToPlay,lead} from './around.js';
import {oldScore} from './score_band.js';
const HEAD={live:'On the field now',before:'Highest projected',final:'Top scorers'},UNIT={'Kicker and punter':'PK, PN'};
/** bios(ids): a way to look up a player's jersey number, once it has been read. */
export function PrimeTime({model,id,opponent,onOpponent,bios=()=>()=>null}){
 const me=model.team(id),them=opponent?model.team(opponent):null,opponents=model.opponents(id),sides=[me,them].filter(Boolean),before=model.state!=='live'&&!model.final;
 const f=me.finish?.total,g=them?.finish?.total,ahead=f!=null&&g!=null?round(f-g):null,now=marginText(model,me,them),lost=model.scores.state==='none';
 const side=(t,right)=>h('div',{class:'gd-face'+(right?' is-right':'')},h('span',{class:'gd-vs'},Mark(t.id,'matchupBand'),h('b',null,fname(t.id))),Score(model,t,'is-prime'),oldScore(model));
 const under=p=>p.state==='final'||model.final?p.points===null?'No score':GAME_OVER:p.state==='playing'?p.clock??(p.secondsLeft<3600?minutesLeft(p.secondsLeft):'Started'):p.state==='over'?'Clock at 0:00':p.state==='notStarted'&&p.kickoff!==null?kickoffText(p.kickoff):null;
 const picks=new Map(sides.map(t=>[t.id,t.known?lead(model,t):[]])),bio=bios([...picks.values()].flat().map(p=>p.id));
 const tile=p=>h('li',null,Tile({...(p.who??{id:p.id,name:p.name,pos:p.pos,team:p.team}),injury:p.injury?p.who?.injury??null:null},bio(p.id),{onOpen:(x,o)=>openPlayerProfile(x.id,o),under:under(p),end:before?h('b',null,h('small',null,'proj'),' ',one(p.finish)):h('b',null,p.points===null?'–':one(p.points))}));
 const list=t=>{const l=picks.get(t.id);return h('div',null,h('h4',null,fname(t.id)),!t.known?h('p',{class:'gd-soft'},'This lineup isn’t available right now.'):l.length?h('ul',{class:'gd-tiles'},l.map(tile)):h('p',{class:'gd-soft'},model.state==='live'?'No one is playing right now.':before?'No projections yet.':'No scores recorded.'));};
 const units=[me,...opponents.map(o=>model.team(o))].filter(t=>t?.known).map(t=>({t,u:byUnit(t,model.final?placedByScore:placed)})),what=before?'finish':'points',still=StillToPlay(model,sides.map(t=>t.id));
 return h('div',{class:'gd-prime-view ondark',id:'gd-band'},
  opponents.length>1?h('div',{class:'gd-prime-pick',role:'group','aria-label':'Opponent'},opponents.map(o=>{const t=model.team(o),m=marginText(model,me,t);return h('button',{type:'button',id:'gd-opponent-'+o,'aria-pressed':String(o===opponent),on:{click:()=>onOpponent(o,'gd-opponent-'+o)}},h('span',{class:'gd-pick-name'},fname(o)),t.points!==null?h('b',null,one(t.points)):t.finish?.total!=null?h('b',null,h('small',null,'proj'),' ',one(t.finish.total)):h('b',null,'–'),m?h('span',{class:tone(m.d)},signed(m.d)):null);})):null,
  h('div',{class:'gd-faceoff'},side(me,false),h('div',{class:'gd-between'},now?[h('b',{class:tone(now.d)},signed(now.d)),h('span',null,model.final?overWord(model.snapshot,model.week):'now'),!model.final&&ahead!==null?h('span',null,signed(ahead)+' projected'):null]:!model.final&&ahead!==null?[h('b',{class:tone(ahead)},signed(ahead)),h('span',null,'projected')]:h('span',null,'vs'),h('small',null,fname(id))),them?side(them,true):h('div',{class:'gd-face is-right'},h('span',{class:'gd-waiting'},'No game'))),
  lost?h('p',{class:'gd-prime-off'},'Player scores aren’t available right now. This view fills in when MFL answers.'):[h('h3',null,HEAD[model.final?'final':model.state]??HEAD.before),h('div',{class:'gd-pair'},sides.map(list))],still?[h('h3',null,'Still to play'),still]:null,
  units.length?[h('h3',null,before?'Projected by unit':'By unit'),h('table',{class:'gd-units'},h('caption',{class:'sr-only'},before?'Projected points by unit':'Points by unit'),h('thead',null,h('tr',null,h('th',{scope:'col'},'Unit'),units.map(x=>h('th',{scope:'col'},h('span',{class:'gd-unit-name'},fname(x.t.id)),h('span',{class:'gd-unit-code'},Mark(x.t.id)))))),
   h('tbody',null,units[0].u.map((r,i)=>h('tr',null,h('th',{scope:'row'},UNIT[r.group]??r.group),units.map(x=>h('td',null,x.u[i][what]===null?none('Not available'):one(x.u[i][what]))))),h('tr',{class:'is-total'},h('th',{scope:'row'},'Total'),units.map(x=>{const v=before?x.t.finish?.total??null:x.t.points;return h('td',null,v===null?none('Not available'):one(v));}))))]:null);
}
