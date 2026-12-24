// Prime Time: the same week as one team against another, large. A view of My Matchups, not a page of its own: it uses the same scores and the same words.
import {h} from '../../lib/dom.js';
import {Tile} from '../player/portrait.js';
import {openPlayerProfile} from '../player/profile.js';
import {fname} from '../league/season_model.js';
import {byUnit,placedByScore,placed,kickoffText,round} from './week_model.js';
import {Mark,Score,counts,one,signed,tone,none,marginText,minutesLeft} from './bits.js';
import {StillToPlay,lead} from './around.js';
import {oldScore} from './score_band.js';
const HEAD={live:'On the field now',before:'Highest projected',final:'Top scorers'};
export function PrimeTime({model,id,opponent,onOpponent}){
 const me=model.team(id),them=opponent?model.team(opponent):null,opponents=model.opponents(id),sides=[me,them].filter(Boolean),before=model.state!=='live'&&!model.final;
 const f=me.finish?.total,g=them?.finish?.total,ahead=f!=null&&g!=null?round(f-g):null,now=marginText(model,me,them);
 const side=(t,right)=>h('div',{class:'gd-face'+(right?' is-right':'')},h('span',{class:'gd-vs'},Mark(t.id,'homeSpotlight'),h('b',null,fname(t.id))),Score(model,t,'is-prime'),h('span',{class:'gd-count'},counts(model,t)),oldScore(model),!model.final&&t.finish?.total!=null?h('span',{class:'gd-pf'},'Projected finish ',h('b',{class:'gd-projected'},one(t.finish.total))):null);
 const under=p=>model.final?null:p.state==='playing'?p.secondsLeft<3600?minutesLeft(p.secondsLeft):'Started':p.state==='over'?'Clock at 0:00':p.state==='notStarted'&&p.kickoff!==null?kickoffText(p.kickoff):null;
 const tile=p=>h('li',null,Tile({...(p.who??{id:p.id,name:p.name,pos:p.pos,team:p.team}),injury:p.injury?p.who?.injury??null:null},null,{onOpen:(x,o)=>openPlayerProfile(x.id,o),under:under(p),end:before?[h('b',null,one(p.finish)),h('small',null,'projected')]:h('b',null,p.points===null?'–':one(p.points))}));
 const list=t=>{const l=lead(model,t);return h('div',null,h('h4',null,fname(t.id)),!t.known?h('p',{class:'gd-soft'},'This lineup isn’t available right now.'):l.length?h('ul',{class:'gd-tiles'},l.map(tile)):h('p',{class:'gd-soft'},model.state==='live'?'No one is playing right now.':before?'No projections yet.':'No scores recorded.'));};
 const units=[me,...opponents.map(o=>model.team(o))].filter(t=>t?.known).map(t=>({t,u:byUnit(t,model.final?placedByScore:placed)})),what=before?'finish':'points',still=StillToPlay(model,sides.map(t=>t.id));
 return h('div',{class:'gd-prime-view ondark',id:'gd-band'},
  opponents.length>1?h('div',{class:'gd-prime-pick',role:'group','aria-label':'Opponent'},opponents.map(o=>{const t=model.team(o),m=marginText(model,me,t);return h('button',{type:'button',id:'gd-opponent-'+o,'aria-pressed':String(o===opponent),on:{click:()=>onOpponent(o,'gd-opponent-'+o)}},Mark(o),h('span',null,fname(o)),t.points!==null?h('b',null,one(t.points)):t.finish?.total!=null?[h('small',null,'projected'),h('b',{class:'gd-proj'},one(t.finish.total))]:null,m?h('span',{class:tone(m.d)},signed(m.d)):null);})):null,
  h('div',{class:'gd-faceoff'},side(me,false),h('div',{class:'gd-between'},now?[h('b',{class:tone(now.d)},signed(now.d)),h('span',null,model.final?'Final':'now')]:null,!model.final&&ahead!==null?now?h('span',null,signed(ahead)+' projected'):[h('b',{class:tone(ahead)},signed(ahead)),h('span',null,'projected')]:null,!now&&ahead===null?h('span',null,'vs'):h('small',null,fname(id))),them?side(them,true):h('div',{class:'gd-face is-right'},h('span',{class:'gd-waiting'},'No game'))),
  h('h3',null,HEAD[model.final?'final':model.state]??HEAD.before),h('div',{class:'gd-pair'},sides.map(list)),still?[h('h3',null,'Still to play'),still]:null,
  units.length?[h('h3',null,before?'Projected by unit':'Points by unit'),h('div',{class:'gd-units-scroll',role:'region',tabindex:'0','aria-label':'Points by unit'},h('table',{class:'gd-units'},h('caption',{class:'sr-only'},before?'Projected points by unit':'Points by unit'),h('thead',null,h('tr',null,h('th',{scope:'col'},'Unit'),units.map(x=>h('th',{scope:'col'},h('span',{class:'gd-unit-team'},Mark(x.t.id),h('span',null,fname(x.t.id))))))),
   h('tbody',null,units[0].u.map((r,i)=>h('tr',null,h('th',{scope:'row'},r.group),units.map(x=>h('td',null,x.u[i][what]===null?none('Not available'):one(x.u[i][what]))))),h('tr',{class:'is-total'},h('th',{scope:'row'},'Total'),units.map(x=>{const v=before?x.t.finish?.total??null:x.t.points;return h('td',null,v===null?none('Not available'):one(v));})))))]:null);
}
